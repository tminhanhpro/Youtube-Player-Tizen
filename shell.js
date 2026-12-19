/* APP VO (shell) - tu cap nhat tu GitHub, khong can cai lai bang Tizen Studio.
 *
 * Cach hoat dong:
 *  1. index.html (file nay) la trang khoi dong co dinh cua app tren TV.
 *  2. Chay ban da luu ngay. ~5 giay sau khi mo va moi 10 phut, js/updatebox.js goi YPShell.check() hoi GitHub; co ban moi -> tai (js, css, html), cat o cho CHO (IndexedDB 'pending'), hien hop DO 'CAP NHAT / BO QUA'. Chi khi bam CAP NHAT moi doi sang ban moi; BO QUA thi lan mo app sau hop do hien lai.
 *  3. Chay giao dien that (app.html = MUSIC/KARAOKE hoac yt/index.html = STUBE) tu cac file da luu.
 *  4. Mat mang / GitHub loi / chua tai duoc -> chay ban da luu; chua co ban luu -> chay thang ban co san trong goi cai dat.
 *  5. Ban moi loi ngay luc khoi dong -> tu bo ban do, quay ve ban trong goi, khong thu lai cho den khi co ban moi hon.
 * Chi cap nhat duoc code (js, css, html). Doi config.xml / icon / anh trong img/ thi van phai cai lai bang Tizen Studio. */
(function () {
  'use strict';

  var CFG = {
    owner: 'tminhanhpro', repo: 'Youtube-Player-Tizen', branch: 'main',
    docs: { music: 'app.html', youtube: 'yt/index.html', stivi: 'stivi/index.html' },    // 3 giao dien that (ben trong goi cai dat cung co ban du phong y het)
    pkg: 'stivi-13',   // doi chuoi nay moi khi cai goi moi can DE bo ban da luu tu GitHub (ban trong goi duoc dung 1 lan)
    optionalDocs: ['stivi/index.html'],   // chua co tren GitHub (chua day thu muc stivi/ len) thi bo qua, khong lam hong dot cap nhat; che do STIVI se chay ban trong goi
    checkEvery: 15 * 60 * 1000,      // chi dung khi CHUA co ban luu (lan dau / sau khi loi): 15 phut moi thu tai lai
    apiTimeout: 15000, fileTimeout: 20000, totalTimeout: 45000, parallel: 6
  };

  var W = window, D = document;
  function ls(k, v) {
    try { if (v === undefined) return W.localStorage.getItem(k); if (v === null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, String(v)); } catch (e) { }
    return null;
  }
  function $(id) { return D.getElementById(id); }
  function say(m, h) { var a = $('spm'), b = $('sph'); if (a) a.textContent = m || ''; if (b) b.textContent = h || ''; }
  function pkgRoot() { return W.location.href.replace(/[?#].*$/, '').replace(/[^\/]*$/, ''); }
  var ROOT = pkgRoot();      // thu muc cai dat cua app (ghi lai ngay luc khoi dong, truoc khi dat <base> cho giao dien that)
  function go(u) { if (W.__shellNav) { W.__shellNav(u); return; } W.location.replace(/^[a-z][a-z0-9+.-]*:/i.test(u) ? u : ROOT + u); }
  function short(c) { return String(c || '').slice(0, 7); }
  function mode() { var m = ls('app_mode'); return m === 'youtube' || m === 'stivi' ? m : 'music'; }

  /* ───────────── IndexedDB (1 ban ghi "bundle") ───────────── */
  var dbp = null;
  function db() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      var idb = W.indexedDB;
      if (!idb) { rej(new Error('no indexedDB')); return; }
      var r;
      try { r = idb.open('yp_shell', 1); } catch (e) { rej(e); return; }
      r.onupgradeneeded = function () { try { r.result.createObjectStore('kv'); } catch (e) { } };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { rej(r.error || new Error('idb error')); };
      r.onblocked = function () { rej(new Error('idb blocked')); };
    });
    return dbp;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('kv', mode), out;
        try { out = fn(t.objectStore('kv')); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && out.result !== undefined ? out.result : undefined); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('idb tx')); };
      });
    });
  }
  function idbGet(k) { return tx('readonly', function (s) { return s.get(k); }).then(function (v) { return v || null; }); }
  function idbPut(k, v) { return tx('readwrite', function (s) { s.put(v, k); return null; }); }
  function idbDel(k) { return tx('readwrite', function (s) { s.delete(k); return null; }); }
  /** Doi ban CHO thanh ban chinh trong DUNG 1 giao dich (ghi 'bundle' + xoa 'pending' cung luc): khong bao gio de lai 2 ban to cung luc, khong bi nua chung. */
  function idbSwap(nb) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction('kv', 'readwrite'), s = t.objectStore('kv');
        s.put(nb, 'bundle'); s['delete']('pending');
        t.oncomplete = function () { res(); };
        t.onerror = t.onabort = function () { rej(t.error || new Error('idb swap')); };
      });
    });
  }
  function logErr(what) { ls('yp_shell_err', short(ls('yp_shell_bad') || '') + ' | ' + what + ' | ' + new Date().toISOString().slice(0, 16)); }
  function timed(p, ms, what) {
    return new Promise(function (res, rej) {
      var done = false, t = setTimeout(function () { if (!done) { done = true; rej(new Error('het gio cho ' + what)); } }, ms);
      p.then(function (v) { if (!done) { done = true; clearTimeout(t); res(v); } }, function (e) { if (!done) { done = true; clearTimeout(t); rej(e); } });
    });
  }

  /* ───────────── GitHub ───────────── */
  function xhr(url, timeout) {
    return new Promise(function (res, rej) {
      var x = new XMLHttpRequest();
      x.open('GET', url, true);
      x.timeout = timeout || 15000;
      var host = (url.match(/^https?:\/\/([^\/]+)/) || [0, url])[1];
      x.onload = function () { if (x.status >= 200 && x.status < 300) res(x.responseText); else rej(new Error('HTTP ' + x.status + ' ' + host)); };
      x.onerror = function () { rej(new Error('loi mang ' + host)); };
      x.ontimeout = function () { rej(new Error('het gio cho ' + host)); };
      x.send();
    });
  }
  function api(p) { return 'https://api.github.com/repos/' + CFG.owner + '/' + CFG.repo + p; }
  function rawUrl(commit, path) { return 'https://raw.githubusercontent.com/' + CFG.owner + '/' + CFG.repo + '/' + commit + '/' + path.split('/').map(encodeURIComponent).join('/'); }
  function utf8len(s) { try { return unescape(encodeURIComponent(s)).length; } catch (e) { return -1; } }

  /** Ban moi nhat tren GitHub: ma commit + danh sach file (path -> {sha, size}). Tai file theo ma commit nen khong bao gio lech/cu. */
  function fetchRemoteApi() {
    return xhr(api('/commits/' + CFG.branch), CFG.apiTimeout).then(function (t) {
      var j = JSON.parse(t);
      return { commit: j.sha, date: (j.commit && j.commit.committer && j.commit.committer.date) || '', tree: j.commit.tree.sha };
    }).then(function (r) {
      return xhr(api('/git/trees/' + r.tree + '?recursive=1'), CFG.apiTimeout + 6000).then(function (t) {
        var j = JSON.parse(t), m = {};
        (j.tree || []).forEach(function (e) { if (e.type === 'blob') m[e.path] = { sha: e.sha, size: e.size }; });
        r.files = m;
        return r;
      });
    });
  }
  /** Du phong khi api.github.com loi / het luot (403) / bi chan: lay ma commit tu trang atom cua github.com (khong tinh luot API). Khi do khong co danh sach file + kich thuoc nen tai lai tung file theo ma commit. */
  function fetchRemoteAtom() {
    return xhr('https://github.com/' + CFG.owner + '/' + CFG.repo + '/commits/' + CFG.branch + '.atom', CFG.apiTimeout).then(function (t) {
      var m = /Commit\/([0-9a-f]{40})/.exec(t);
      if (!m) throw new Error('khong doc duoc ma commit (atom)');
      var d = /<updated>([^<]+)<\/updated>/.exec(t);
      return { commit: m[1], date: d ? d[1] : '', files: null };
    });
  }
  function fetchRemote() {
    return fetchRemoteApi().then(function (r) { ls('yp_shell_chkerr', null); return r; }, function (e1) {
      return fetchRemoteAtom().then(function (r) { ls('yp_shell_chkerr', 'API: ' + e1.message + ' -> dung du phong'); return r; }, function (e2) {
        var m = 'API: ' + e1.message + ' | atom: ' + e2.message;
        ls('yp_shell_chkerr', m + ' | ' + new Date().toISOString().slice(0, 16));
        throw new Error(m);
      });
    });
  }

  function dirOf(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i + 1); }
  function resolve(dir, src) {
    var parts = (dir + src).split('/'), out = [];
    for (var i = 0; i < parts.length; i++) {
      if (parts[i] === '..') out.pop(); else if (parts[i] !== '.' && parts[i] !== '') out.push(parts[i]);
    }
    return out.join('/');
  }
  function isLocal(src) { return src && !/^(https?:|\/\/|data:|blob:|\$WEBAPIS)/i.test(src); }

  /** Cac file ma 1 trang that can: js + css + chinh trang do. */
  function deps(docPath, text) {
    var pd = new DOMParser().parseFromString(text, 'text/html'), dir = dirOf(docPath), out = [];
    Array.prototype.forEach.call(pd.querySelectorAll('script[src]'), function (s) { var v = s.getAttribute('src'); if (isLocal(v)) out.push(resolve(dir, v)); });
    Array.prototype.forEach.call(pd.querySelectorAll('link[rel="stylesheet"]'), function (l) { var v = l.getAttribute('href'); if (isLocal(v)) out.push(resolve(dir, v)); });
    return out;
  }

  /** Tai ban moi (chi file khac ban dang luu). Du moi file dung kich thuoc moi luu; thieu / loi 1 file thi bo ca lan cap nhat. */
  function download(remote, old, prog) {
    var files = {}, want = [], docPaths = [CFG.docs.music, CFG.docs.youtube], total = 0, done = 0;
    function fetchOne(path) {
      var meta = remote.files ? remote.files[path] : null;
      if (remote.files && !meta) return Promise.reject(new Error('thieu file ' + path + ' tren GitHub'));
      var cached = old && old.files && old.files[path];
      if (meta && cached && cached.sha === meta.sha && typeof cached.text === 'string') { files[path] = cached; return Promise.resolve(cached); }
      return xhr(rawUrl(remote.commit, path), CFG.fileTimeout).then(function (t) {
        if (meta && meta.size >= 0 && utf8len(t) !== meta.size) throw new Error('file ' + path + ' tai ve bi thieu');
        files[path] = { sha: meta ? meta.sha : '', text: t };
        return files[path];
      });
    }
    return Promise.all(docPaths.map(fetchOne)).then(function () {
      return Promise.all(CFG.optionalDocs.map(function (p) { return fetchOne(p).then(function () { docPaths.push(p); }, function () { }); }));
    }).then(function () {
      var seen = {};
      docPaths.forEach(function (p) { seen[p] = 1; deps(p, files[p].text).forEach(function (d) { if (!seen[d]) { seen[d] = 1; want.push(d); } }); });
      total = want.length; done = 0;
      var q = want.slice(), fail = null;
      function worker() {
        if (fail || !q.length) return Promise.resolve();
        var p = q.shift();
        return fetchOne(p).then(function () { done++; if (prog) prog(done, total); return worker(); }, function (e) { fail = fail || e; });
      }
      var ws = []; for (var i = 0; i < CFG.parallel; i++) ws.push(worker());
      return Promise.all(ws).then(function () { if (fail) throw fail; });
    }).then(function () { return { commit: remote.commit, date: remote.date, files: files, at: Date.now() }; });
  }

  /** Gop file cua ban dang chay + ban da tai san (cho cache: file nao khong doi sha thi khong tai lai). */
  function mergeCache(b, pd) {
    var files = {}, k;
    if (b && b.files) for (k in b.files) files[k] = b.files[k];
    if (pd && pd.files) for (k in pd.files) files[k] = pd.files[k];
    return { files: files };
  }

  /** Hoi GitHub; co ban moi thi tai + luu. Tra ve ban dang dung moi nhat ({bundle, changed}).
   *  - Chua co ban luu (lan dau / sau loi): luu thang vao 'bundle' va chay ngay.
   *  - Da co ban dang chay: ban moi chi luu o cho CHO ('pending'), KHONG thay ban dang chay. Chi khi nguoi dung bam CAP NHAT
   *    (YPShell.restart) moi chuyen 'pending' thanh 'bundle'. Bam BO QUA -> lan mo app sau van thay thong bao cap nhat. */
  function update(b, opt) {
    opt = opt || {};
    return fetchRemote().then(function (r) {
      ls('yp_shell_chk', Date.now());
      if (b && b.commit === r.commit) return { bundle: b, changed: false, state: 'same' };
      if (r.commit === ls('yp_shell_bad')) return { bundle: b, changed: false, state: 'bad' };
      return timed(idbGet('pending'), 4000, 'bo nho').then(null, function () { return null; }).then(function (pd) {
        if (pd && pd.commit === r.commit) return { bundle: pd, changed: true, state: 'new' };      // da tai xong tu lan mo truoc (nguoi dung da bo qua): khong tai lai
        return download(r, mergeCache(b, pd), opt.prog).then(function (nb) {
          return idbPut(b ? 'pending' : 'bundle', nb).then(function () { return { bundle: nb, changed: true, state: 'new' }; });
        });
      });
    });
  }

  /* ───────────── Khoi dong giao dien that ───────────── */
  function goPkg(entry) { go(entry + (entry.indexOf('?') < 0 ? '?pkg=1' : '')); }

  function cssFix(text, cssPath) {
    var base = pkgRoot() + cssPath;
    return text.replace(/url\(\s*(['"]?)([^'")]+)\1\s*\)/g, function (m, q, u) {
      if (/^(data:|https?:|\/\/|#|blob:)/i.test(u)) return m;
      try { return 'url("' + new URL(u, base).href + '")'; } catch (e) { return m; }
    });
  }

  function boot(b, entry, how) {
    var doc = b && b.files[entry];
    if (!doc) { goPkg(entry); return; }
    var dir = dirOf(entry), pd = new DOMParser().parseFromString(doc.text, 'text/html');
    var cur = '', fatal = null;
    function onErr(e) { if (cur && !fatal) fatal = { path: cur, msg: (e && e.message) || 'loi' }; }
    W.addEventListener('error', onErr, true);

    // 1) dia chi goc = thu muc cua trang that (de duong dan tuong doi trong code hoat dong y het truoc day)
    var bs = D.createElement('base'); bs.href = pkgRoot() + dir; D.head.insertBefore(bs, D.head.firstChild);
    // 2) tieu de, style, the link
    D.title = pd.title || D.title;
    Array.prototype.forEach.call(pd.head.querySelectorAll('link'), function (l) {
      var rel = (l.getAttribute('rel') || '').toLowerCase(), href = l.getAttribute('href') || '';
      if (rel === 'stylesheet' && isLocal(href)) {
        var p = resolve(dir, href), f = b.files[p];
        if (f) { var st = D.createElement('style'); st.setAttribute('data-src', p); st.appendChild(D.createTextNode(cssFix(f.text, p))); D.head.appendChild(st); }
        else { var ln = D.createElement('link'); ln.rel = 'stylesheet'; ln.href = href; D.head.appendChild(ln); }
      } else { D.head.appendChild(D.importNode(l, false)); }
    });
    // 3) than trang (bo the script, chay rieng theo thu tu)
    var scripts = Array.prototype.slice.call(pd.querySelectorAll('script'));
    Array.prototype.forEach.call(pd.body.querySelectorAll('script'), function (s) { s.parentNode.removeChild(s); });
    D.body.className = pd.body.className || '';
    D.body.innerHTML = pd.body.innerHTML;

    function inject(text, name) { cur = name; var s = D.createElement('script'); s.text = text + '\n//# sourceURL=' + name; D.head.appendChild(s); cur = ''; }
    function loadSrc(src) {
      return new Promise(function (res) {
        var s = D.createElement('script'); s.src = src; s.onload = s.onerror = function () { res(); }; D.head.appendChild(s);
      });
    }
    var i = 0;
    function step() {
      if (fatal) return fail();
      if (i >= scripts.length) return finish();
      var s = scripts[i++], src = s.getAttribute('src');
      if (src) {
        if (/^\$WEBAPIS/i.test(src)) return step();                       // webapis.js da nap o index.html
        if (isLocal(src)) {
          var p = resolve(dir, src), f = b.files[p];
          if (f) { inject(f.text, p); return step(); }
        }
        return loadSrc(src).then(step);                                    // file khong co trong ban tai ve -> dung ban trong goi
      }
      inject(s.text, entry + '#inline' + i);
      return step();
    }
    function fail() {
      W.removeEventListener('error', onErr, true);
      ls('yp_shell_bad', b.commit);
      logErr('ban ' + short(b.commit) + ' loi o ' + (fatal && fatal.path) + ': ' + (fatal && fatal.msg));     // xem trong Cai dat > Nhat ky cap nhat
      idbDel('bundle').then(null, function () { }).then(function () { return idbDel('pending'); }).then(null, function () { }).then(function () { go('index.html?safe=1'); });
    }
    function finish() {
      W.removeEventListener('error', onErr, true);
      ls('yp_shell_ok', b.commit);
      expose(b, how);
    }
    step();
  }

  /* ───────────── Thong tin / dieu khien cho man hinh Cai dat ───────────── */
  var running = null, latest = null;     // running = ban dang chay; latest = ban moi nhat da tai ve (co the moi hon running)
  function toast(msg) {
    try {
      var t = D.createElement('div');
      t.style.cssText = 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:rgba(0,0,0,.88);color:#fff;font:28px Arial,sans-serif;padding:16px 30px;border-radius:12px;z-index:2147483647;border:1px solid #444';
      t.textContent = msg; D.body.appendChild(t); setTimeout(function () { try { t.parentNode.removeChild(t); } catch (e) { } }, 7000);
    } catch (e) { }
  }
  function expose(b, how) {
    running = b;
    var Y = W.YPShell = {
      ready: true, how: how || 'bundle',
      commit: b.commit, short: short(b.commit), date: b.date || '', pending: '',
      enabled: function () { return ls('yp_shell_off') !== '1'; },
      setEnabled: function (on) { ls('yp_shell_off', on ? null : '1'); },
      /** Hoi GitHub ngay va tai ban moi neu co. cb(err, {state:'same'|'new'|'bad', short}). Ban moi dung o lan mo app sau (hoac Y.restart()). */
      check: function (cb) {
        update(latest || running, {}).then(function (r) {
          if (r.changed) { latest = r.bundle; Y.pending = short(r.bundle.commit); }
          var st = r.state, sh = short(r.bundle && r.bundle.commit);
          if (st === 'same' && Y.pending) { st = 'new'; sh = Y.pending; }       // ban moi da tai san tu truoc, chua bam CAP NHAT
          cb(null, { state: st, short: sh, current: Y.short });
        }, function (e) { cb(e); });
      },
      /** Dung ban da tai: chuyen ban CHO thanh ban chinh (1 giao dich), kiem tra lai da luu that, roi mo lai app bang dia chi MOI (khong bao gio la 'cung dia chi' nen chac chan nap lai). */
      restart: function () {
        var nb = latest, again = function () { go('index.html?r=' + Date.now()); };
        var guard = setTimeout(function () { try { W.location.reload(); } catch (e) { } }, 4000);     // neu dieu huong bi bo qua thi nap lai trang
        if (!(nb && nb !== running)) { again(); return; }
        idbSwap(nb).then(function () { return idbGet('bundle'); }).then(function (v) {
          if (!v || v.commit !== nb.commit) { logErr('luu ban ' + short(nb.commit) + ' khong thanh cong (doc lai ra ' + short(v && v.commit) + ')'); toast('Lưu bản mới không thành công. Xem Cài đặt > Nhật ký cập nhật.'); }
          else { Y.pending = ''; latest = null; ls('yp_shell_applied', nb.commit); }
          again();
        }, function (e) { clearTimeout(guard); logErr('loi ghi bo nho: ' + ((e && e.message) || e)); toast('Không ghi được bản mới vào bộ nhớ TV. Xem Cài đặt > Nhật ký cập nhật.'); setTimeout(again, 2500); });
      },
      api: 2,
      /** Thong tin chan doan (cho man hinh Cai dat). cb(text). */
      diag: function (cb) {
        var lines = ['Kiểm tra mạng GitHub: ' + (ls('yp_shell_chkerr') || 'bình thường'), 'Đang chạy: ' + Y.short + ' (' + (Y.how || '') + ')', 'Đã tải sẵn chờ cập nhật: ' + (Y.pending || 'không'), 'Gói cài đặt: ' + CFG.pkg + ' / đã ghi: ' + ls('yp_pkg'), 'Lần áp dụng gần nhất: ' + short(ls('yp_shell_applied') || '') , 'Bản bị đánh dấu lỗi: ' + (short(ls('yp_shell_bad') || '') || 'không'), 'Lỗi gần nhất: ' + (ls('yp_shell_err') || 'không có')];
        Promise.all([timed(idbGet('bundle'), 3000, 'bo nho'), timed(idbGet('pending'), 3000, 'bo nho')]).then(function (v) {
          lines.splice(1, 0, 'Bản lưu trong TV: ' + (v[0] ? short(v[0].commit) : 'chưa có'), 'Bản chờ trong TV: ' + (v[1] ? short(v[1].commit) : 'không'));
          cb(lines.join('\n'));
        }, function () { lines.push('(không đọc được bộ nhớ lưu)'); cb(lines.join('\n')); });
      },
      /** Xoa ban da tai, lan sau dung ban trong goi cai dat. */
      reset: function (cb) { idbDel('bundle').then(function () { return idbDel('pending'); }).then(function () { ls('yp_shell_chk', null); cb && cb(null); }, function (e) { cb && cb(e); }); },
      onPending: null
    };
    // Kiem tra khi mo app (~5 giay) va moi 10 phut do js/updatebox.js dam nhan (tu cap nhat qua GitHub), hien hop thong bao do.
  }

  /* ───────────── Chay ───────────── */
  function main() {
    var entry = CFG.docs[mode()];
    if (/[?&]safe=1/.test(W.location.search) || ls('yp_shell_off') === '1') { goPkg(entry); return; }
    if (!W.indexedDB) { goPkg(entry); return; }                               // may khong co bo nho luu: dung ban trong goi, khong tai gi
    if (ls('yp_pkg') !== CFG.pkg) {            // vua cai goi moi: bo ban cu da luu (khong co STIVI) va chay ban trong goi
      ls('yp_pkg', CFG.pkg); ls('yp_shell_bad', null);
      timed(db().then(function () { return idbDel('bundle'); }).then(function () { return idbDel('pending'); }), 4000, 'bo nho').then(null, function () { }).then(function () { goPkg(entry); });
      return;
    }
    var skipped = false, finished = false;
    function onKey(e) { var k = e.keyCode; if (k === 13 || k === 27 || k === 10009 || k === 8) { skipped = true; say('Bỏ qua cập nhật…'); } }
    D.addEventListener('keydown', onKey, false);
    function run(b) { if (finished) return; finished = true; D.removeEventListener('keydown', onKey, false); boot(b, entry, b && b.commit ? 'bundle' : 'pkg'); }

    timed(db().then(function () { return idbGet('bundle'); }), 5000, 'bo nho').then(function (b) { return b; }, function () { return null; }).then(function (b) {
      if (b) { run(b); return; }                           // co ban luu: vao app ngay; updatebox.js se kiem tra ngam va hoi nguoi dung truoc khi cap nhat
      var due = true;
      if (!b && Date.now() - (+ls('yp_shell_failat') || 0) < CFG.checkEvery) due = false;     // lan truoc chua tai duoc (mat mang / bo qua): 15 phut sau moi thu lai, khoi bat cho
      if (!due) { run(b); return; }
      say(b ? 'Đang kiểm tra cập nhật…' : 'Đang tải ứng dụng lần đầu…', b ? '' : 'Chỉ lần đầu, khoảng vài chục giây. Bấm OK / Quay lại để bỏ qua.');
      var overall = setTimeout(function () { skipped = true; }, CFG.totalTimeout);
      var prog = function (n, t) { say('Đang tải bản mới… ' + n + '/' + t, 'Bấm OK / Quay lại để bỏ qua.'); if (skipped) throw new Error('bo qua'); };
      var p = update(b, { prog: prog });
      // bam bo qua / het gio -> chay ngay ban dang co (viec tai ban bo do)
      var gate = new Promise(function (res) { var iv = setInterval(function () { if (skipped) { clearInterval(iv); res('skip'); } }, 200); p.then(function () { clearInterval(iv); }, function () { clearInterval(iv); }); });
      Promise.race([p.then(function (r) { return r; }, function () { return null; }), gate]).then(function (r) {
        clearTimeout(overall);
        if (r && r !== 'skip' && r.bundle) run(r.bundle);
        else { if (!b) ls('yp_shell_failat', Date.now()); run(b); }                                                       // loi mang / bo qua: ban da luu (hoac ban trong goi neu chua co)
      });
    }).then(null, function () { goPkg(entry); });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', main); else main();
})();
