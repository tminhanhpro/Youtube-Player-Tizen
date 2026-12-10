/* Nhac/video trong may (USB) va tai ve may, dung tizen.filesystem. Muc trong may duoc gan "videoId" gia (11 ky tu, bat dau bang L)
 * de dung chung hang doi; trinh phat doi ra duong dan file (file://...). */
(function () {
  'use strict';
  var K = window.K;
  var EXT = /\.(mp3|m4a|aac|flac|wav|ogg|opus|wma|mp4|m4v|mkv|avi|webm|mov|ts|mpg|mpeg)$/i;
  var L = K.local = { map: K.store.get('localmap', {}) || {}, dl: K.store.get('dlmap', {}) || {} };

  function hash(str, seed) { var h = seed; for (var i = 0; i < str.length; i++) h = (Math.imul ? Math.imul(h ^ str.charCodeAt(i), 16777619) : (h ^ str.charCodeAt(i)) * 16777619) >>> 0; return h; }
  function b36(n, len) { var s = n.toString(36); while (s.length < len) s = '0' + s; return s.slice(-len); }
  L.idFor = function (path) { return 'L' + b36(hash(path, 2166136261), 5) + b36(hash(path, 5381), 5); };
  L.isLocal = function (id) { return !!L.map[id]; };
  /** Link phat cho ma: file USB, hoac ban da tai cua video YouTube */
  L.urlFor = function (id) { if (L.map[id]) return L.map[id].url; if (L.dl[id]) return L.dl[id].uri; return null; };
  L.register = function (path, url, title) {
    var id = L.idFor(path);
    L.map[id] = { url: url, title: title };
    var keys = Object.keys(L.map);
    if (keys.length > 800) delete L.map[keys[0]];
    K.store.set('localmap', L.map);
    return id;
  };
  L.forgetDownload = function (vid) { delete L.dl[vid]; K.store.set('dlmap', L.dl); };
  L.hasFs = function () { return !!(window.tizen && tizen.filesystem); };

  /* ---------------------------------------------------------------- quet USB / thu muc */
  function walk(label, dir, depth, out, done) {
    var pending = 1, finished = false;
    function fin() { if (--pending === 0 && !finished) { finished = true; done(); } }
    function rec(d, dep, pathPrefix) {
      pending++;
      d.listFiles(function (files) {
        files.forEach(function (f) {
          if (out.length >= 3000 || f.name.charAt(0) === '.') return;
          if (f.isDirectory) { if (dep < 5) rec(f, dep + 1, pathPrefix + f.name + '/'); }
          else if (EXT.test(f.name)) {
            var uri = f.toURI ? f.toURI() : ('file://' + f.fullPath);
            out.push({ path: label + ':' + pathPrefix + f.name, url: uri, name: f.name.replace(/\.[^.]+$/, ''), folder: pathPrefix, size: f.fileSize || 0 });
          }
        });
        fin();
      }, function () { fin(); });
    }
    rec(dir, depth, '');
    fin();
  }

  /** cb(err, {usb:[...], dl:[...]}). */
  L.scan = function (cb) {
    if (!L.hasFs()) { cb('Thiết bị này không hỗ trợ đọc bộ nhớ (chỉ có trên TV Samsung).'); return; }
    var out = [], labels = [];
    tizen.filesystem.listStorages(function (st) {
      st.forEach(function (s) { if (s.type === 'EXTERNAL' && s.state !== 'UNMOUNTED') labels.push(s.label); });
      if (!labels.length) { cb(null, []); return; }
      var left = labels.length;
      labels.forEach(function (lb) {
        tizen.filesystem.resolve(lb, function (dir) {
          walk(lb, dir, 0, out, function () { if (--left === 0) cb(null, out); });
        }, function () { if (--left === 0) cb(null, out); }, 'r');
      });
    }, function (e) { cb('Không đọc được USB: ' + (e && e.message)); });
  };

  /* ---------------------------------------------------------------- tai ve */
  var D = K.dl = { jobs: [], onChange: null, running: false };
  var CHUNK = 786432;               // chia het cho 3 -> ghep base64 khong bi dem
  function changed() { if (D.onChange) D.onChange(); }
  function clean(n) { return String(n).replace(/[\\\/:*?"<>|\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().substring(0, 80) || 'video'; }

  function b64(u8) {
    var s = '', i, n = u8.length;
    for (i = 0; i < n; i += 8192) s += String.fromCharCode.apply(null, u8.subarray(i, Math.min(n, i + 8192)));
    return btoa(s);
  }
  function range(url, a, b) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true); x.responseType = 'arraybuffer'; x.timeout = 40000;
      x.setRequestHeader('Range', 'bytes=' + a + '-' + b);
      x.onload = function () {
        if (x.status !== 200 && x.status !== 206) { rej(new Error('HTTP ' + x.status)); return; }
        var cr = /\/(\d+)\s*$/.exec(x.getResponseHeader('Content-Range') || '');
        res({ data: new Uint8Array(x.response), total: cr ? parseInt(cr[1], 10) : (x.status === 200 ? x.response.byteLength : 0) });
      };
      x.onerror = function () { rej(new Error('Lỗi mạng')); };
      x.ontimeout = function () { rej(new Error('Hết thời gian chờ')); };
      x.send();
    });
  }
  function openDir(cb, fail) {
    var roots = ['downloads', 'documents', 'wgt-private'], i = 0;
    (function tryRoot() {
      if (i >= roots.length) { fail('Không mở được thư mục lưu'); return; }
      tizen.filesystem.resolve(roots[i++], function (d) {
        var sub; try { sub = d.resolve('YoutubePlayer'); } catch (e) { try { sub = d.createDirectory('YoutubePlayer'); } catch (e2) { sub = null; } }
        if (sub) cb(sub); else tryRoot();
      }, tryRoot, 'rw');
    })();
  }

  function run(job) {
    job.status = 'run'; job.msg = 'Đang lấy link…'; changed();
    return K.direct.resolve(job.vid, 720, true).then(function (r) {
      if (r.hls) throw new Error('Video này chỉ có luồng HLS, chưa hỗ trợ tải');
      job.msg = ''; job.url = r.url;
      return new Promise(function (resolve, reject) {
        openDir(function (dir) {
          var name = clean(job.title) + ' [' + job.vid + '].mp4', file;
          try { file = dir.createFile(name); } catch (e) { try { file = dir.resolve(name); } catch (e2) { reject(new Error('Không tạo được file')); return; } }
          file.openStream('w', function (stream) {
            var pos = 0;
            (function next() {
              range(job.url, pos, pos + CHUNK - 1).then(function (r2) {
                job.total = r2.total || job.total;
                stream.writeBase64(b64(r2.data));
                pos += r2.data.length; job.got = pos; changed();
                if (r2.data.length < CHUNK || (job.total && pos >= job.total)) { stream.close(); resolve({ uri: file.toURI ? file.toURI() : 'file://' + file.fullPath, size: pos }); }
                else next();
              }).then(null, function (e) { try { stream.close(); } catch (x) { } reject(e); });
            })();
          }, function (e) { reject(new Error('Không ghi được file: ' + (e && e.message))); }, 'UTF-8');
        }, function (m) { reject(new Error(m)); });
      });
    }).then(function (res) {
      L.dl[job.vid] = { uri: res.uri, title: job.title, size: res.size };
      K.store.set('dlmap', L.dl);
      job.status = 'done'; job.msg = ''; changed();
    }, function (e) {
      job.status = 'err'; job.msg = (e && e.message) || 'Lỗi';
      var tr = (K.direct && K.direct.trace) || [];              // ly do tung client (IOS, ANDROID_VR...) de biet chinh xac bi chan o dau
      if (tr.length && /HTTP|khong co|LOGIN|UNPLAYABLE/i.test(job.msg)) job.msg += '  [' + tr.map(function (t) { return t.replace('TVHTML5_SIMPLY_EMBEDDED_PLAYER', 'TV_EMBED').replace('WEB_EMBEDDED_PLAYER', 'WEB_EMBED'); }).join(' | ') + ']';
      changed();
    });
  }

  function pump() {
    if (D.running) return;
    var j = null;
    D.jobs.forEach(function (x) { if (!j && x.status === 'wait') j = x; });
    if (!j) return;
    D.running = true;
    run(j).then(function () { D.running = false; pump(); });
  }

  /** Them 1 video vao hang cho tai. Tra ve 'ok' | 'dup' | 'done' | 'nofs'. */
  D.add = function (h) {
    if (!L.hasFs()) return 'nofs';
    if (L.dl[h.videoId]) return 'done';
    var dup = D.jobs.some(function (x) { return x.vid === h.videoId && (x.status === 'wait' || x.status === 'run'); });
    if (dup) return 'dup';
    D.jobs = D.jobs.filter(function (x) { return x.vid !== h.videoId; });
    D.jobs.push({ vid: h.videoId, title: h.title, status: 'wait', got: 0, total: 0, msg: '' });
    changed(); pump();
    return 'ok';
  };
  D.active = function () { return D.jobs.filter(function (x) { return x.status === 'wait' || x.status === 'run'; }).length; };
  D.clearFinished = function () { D.jobs = D.jobs.filter(function (x) { return x.status === 'wait' || x.status === 'run'; }); changed(); };
  D.retry = function (job) { job.status = 'wait'; job.msg = ''; changed(); pump(); };
})();
