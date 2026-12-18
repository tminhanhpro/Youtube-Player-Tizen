/* OFFCACHE - tai tron bai DANG PHAT ve bo nho TV (nen, trong luc dang hat) de mat mang van hat het bai.
 *
 *  - Chi co 1 muc: bai dang phat. Doi bai / dung phat -> xoa file tam cua bai cu.
 *  - Tai tung manh (Range) vao file tam trong thu muc YoutubePlayer (tizen.filesystem). May khong co bo nho (test tren PC) -> giu trong RAM (toi da 120 MB).
 *  - Tai xong -> OffCache.uri(id) tra ve duong dan file. Trinh phat chi chuyen sang file nay khi mat mang / bi dung hinh (xem player.js, yt/js/play.js).
 *  - Luong HLS va che do YouTube nhung (IFrame) khong tai truoc duoc.
 *  Doc lap voi K (nap sau netwatch.js, truoc cac file khac). Khong dung ?. ?? hay spread (Tizen 5.0 = Chromium 56). */
(function () {
  'use strict';
  if (window.OffCache) return;
  var W = window;
  var CHUNK = 786432;                    // chia het cho 3 -> ghep base64 khong bi dem
  var MAX_FS = 400 * 1024 * 1024;        // qua 400 MB (phim dai) -> khong tai, chi dung bo dem cua trinh phat
  var MAX_RAM = 120 * 1024 * 1024;
  var PREFIX = '_tmp_';
  var cur = null;                        // { id, url, got, total, done, dead, uri, file, dir, stream, parts, mem }

  function hasFs() { return !!(W.tizen && W.tizen.filesystem); }
  function b64(u8) {
    var s = '', i, n = u8.length;
    for (i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + 8192)));
    return W.btoa(s);
  }
  function range(url, a, b) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true); x.responseType = 'arraybuffer'; x.timeout = 40000;
      x.setRequestHeader('Range', 'bytes=' + a + '-' + b);
      x.onload = function () {
        if (x.status !== 200 && x.status !== 206) { rej(new Error('HTTP ' + x.status)); return; }
        var cr = /\/(\d+)\s*$/.exec(x.getResponseHeader('Content-Range') || '');
        res({ data: new Uint8Array(x.response), total: cr ? parseInt(cr[1], 10) : (x.status === 200 ? x.response.byteLength : 0), status: x.status });
      };
      x.onerror = function () { rej(new Error('net')); };
      x.ontimeout = function () { rej(new Error('timeout')); };
      x.send();
    });
  }
  function openDir(cb, fail) {
    var roots = ['downloads', 'documents', 'wgt-private'], i = 0;
    (function tryRoot() {
      if (i >= roots.length) { fail(); return; }
      W.tizen.filesystem.resolve(roots[i++], function (d) {
        var sub; try { sub = d.resolve('YoutubePlayer'); } catch (e) { try { sub = d.createDirectory('YoutubePlayer'); } catch (e2) { sub = null; } }
        if (sub) cb(sub); else tryRoot();
      }, tryRoot, 'rw');
    })();
  }
  function safeName(id) { return PREFIX + String(id).replace(/[^A-Za-z0-9_-]/g, '') + '.mp4'; }

  /** Xoa file tam cu con sot lai (lan mo app truoc bi tat giua chung). */
  function sweep() {
    if (!hasFs()) return;
    try {
      openDir(function (dir) {
        dir.listFiles(function (files) {
          files.forEach(function (f) {
            if (!f.isDirectory && f.name.indexOf(PREFIX) === 0 && !(cur && cur.file && cur.file.name === f.name)) {
              try { dir.deleteFile(f.fullPath, function () { }, function () { }); } catch (e) { }
            }
          });
        }, function () { });
      }, function () { });
    } catch (e) { }
  }

  function drop(c) {
    if (!c) return;
    c.dead = true;
    try { if (c.stream) c.stream.close(); } catch (e) { }
    c.stream = null;
    if (c.mem && c.uri) { try { W.URL.revokeObjectURL(c.uri); } catch (e) { } }
    if (c.dir && c.file) { try { c.dir.deleteFile(c.file.fullPath, function () { }, function () { }); } catch (e) { } }
    c.parts = null; c.uri = '';
  }

  function finish(c, uri) { if (c.dead) return; c.done = true; c.uri = uri; }

  function pump(c, pos) {
    if (c.dead) return;
    var retries = 0;
    (function next() {
      if (c.dead) return;
      range(c.url, pos, pos + CHUNK - 1).then(function (r) {
        if (c.dead) return;
        retries = 0;
        if (r.status === 200 && pos > 0) throw new Error('khong ho tro Range');
        c.total = r.total || c.total;
        if (c.total && c.total > (c.mem ? MAX_RAM : MAX_FS)) { drop(c); c.tooBig = true; return; }
        if (c.mem) c.parts.push(r.data); else c.stream.writeBase64(b64(r.data));
        pos += r.data.length; c.got = pos;
        var last = r.data.length < CHUNK || (c.total && pos >= c.total) || r.status === 200;
        if (last) {
          if (c.mem) finish(c, W.URL.createObjectURL(new Blob(c.parts, { type: 'video/mp4' })));
          else { try { c.stream.close(); } catch (e) { } c.stream = null; finish(c, c.fileUri); }
          return;
        }
        setTimeout(next, 40);              // nhuong CPU cho phat hinh / tieng
      }).then(null, function (e) {
        if (c.dead) return;
        var msg = (e && e.message) || '';
        if (/Range|HTTP 4/.test(msg) || ++retries > 40) { c.failed = true; return; }       // link het han / bi chan: bo, trinh phat tu xu ly
        setTimeout(next, 3000);            // mat mang giua chung: cho 3 giay roi tai tiep tu cho dang do
      });
    })();
  }

  /** Bat dau tai bai `id` tu link truc tiep `url` (MP4 co tieng). Goi lai cung id = khong lam gi. */
  function begin(id, url) {
    try {
      if (!id || !url || /^(file|blob):/i.test(url) || /\.m3u8(\?|$)/i.test(url)) return;
      if (cur && cur.id === id && !cur.dead) return;
      drop(cur); cur = null;
      var c = cur = { id: id, url: url, got: 0, total: 0, done: false, dead: false, uri: '', failed: false, mem: false };
      if (hasFs()) {
        openDir(function (dir) {
          if (c.dead) return;
          var name = safeName(id), file;
          try { file = dir.createFile(name); } catch (e) { try { file = dir.resolve(name); } catch (e2) { c.failed = true; return; } }
          c.dir = dir; c.file = file;
          file.openStream('w', function (stream) {
            if (c.dead) { try { stream.close(); } catch (e) { } return; }
            c.stream = stream; c.fileUri = file.toURI ? file.toURI() : 'file://' + file.fullPath;
            pump(c, 0);
          }, function () { c.failed = true; }, 'UTF-8');
        }, function () { c.failed = true; });
      } else if (W.Blob && W.URL && W.URL.createObjectURL) {
        c.mem = true; c.parts = [];
        pump(c, 0);
      }
    } catch (e) { }
  }

  W.OffCache = {
    begin: begin,
    /** Duong dan file bai `id` neu da tai xong, nguoc lai ''. */
    uri: function (id) { return (cur && cur.id === id && cur.done && !cur.dead) ? cur.uri : ''; },
    /** 0..100 (dang tai), -1 neu khong co. */
    percent: function (id) { return (cur && cur.id === id && !cur.dead && cur.total) ? Math.min(100, Math.round(cur.got * 100 / cur.total)) : -1; },
    /** Chuyen sang bai `id`: bai khac thi xoa file cu. */
    use: function (id) { if (cur && cur.id !== id) { drop(cur); cur = null; } },
    clear: function () { drop(cur); cur = null; },
    sweep: sweep
  };
  setTimeout(sweep, 6000);
})();
