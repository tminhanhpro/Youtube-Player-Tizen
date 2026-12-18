/* Stream Tube TV - MÁY PHÁT (lấy nguyên cơ chế phát của youtube-player-final29: direct.js + player.js).
 * Thứ tự: lấy link phát trực tiếp (client IOS → ANDROID_VR → nhúng → ANDROID → MWEB) rồi phát bằng AVPlay (Samsung) hoặc <video>.
 * Lỗi / bị YouTube chặn 403 -> tự chuyển sang YouTube IFrame API qua trang player.html đặt trên https.
 * Không dùng ?. ?? hay object spread (Tizen 5.0 = Chromium 56). */
(function () {
  'use strict';

  var DEFAULT_PLAYER_URL = 'https://relay1-xi.vercel.app/player.html';
  var QMAP = { 360: 'medium', 480: 'large', 720: 'hd720', 1080: 'hd1080', 1440: 'hd1440', 2160: 'hd2160' };
  var QTAG = { tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p', hd1440: '1440p', hd2160: '2160p', highres: '4K' };
  var ID_RE = /^[A-Za-z0-9_-]{11}$/;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function http(method, url, opt) {
    opt = opt || {};
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest(), done = false;
      x.open(method, url, true);
      if (opt.headers) for (var k in opt.headers) { try { x.setRequestHeader(k, opt.headers[k]); } catch (e) { } }
      x.timeout = opt.timeout || 15000;
      x.onload = function () { if (done) return; done = true; resolve({ status: x.status, text: x.responseText || '' }); };
      x.onerror = function () { if (done) return; done = true; reject(new Error('Loi mang')); };
      x.ontimeout = function () { if (done) return; done = true; reject(new Error('Het thoi gian cho')); };
      x.send(opt.body == null ? null : opt.body);
    });
  }

  /* ───────────── Lấy link phát trực tiếp (direct.js của final29) ───────────── */
  var API = 'https://www.youtube.com/youtubei/v1/player?prettyPrint=false';
  var CLIENTS = [
    { n: 'IOS', id: '5', v: '20.10.4', extra: { deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' },
      ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)' },
    { n: 'ANDROID_VR', id: '28', v: '1.62.27', extra: { deviceMake: 'Oculus', deviceModel: 'Quest 3', osName: 'Android', osVersion: '12', androidSdkVersion: 32 },
      ua: 'com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12; en_US; Quest 3; Build/SQ3A.220605.009.A1; Cronet/132.0.6808.3)' },
    { n: 'TVHTML5_SIMPLY_EMBEDDED_PLAYER', id: '85', v: '2.0', extra: {}, embed: true, ua: '' },
    { n: 'ANDROID', id: '3', v: '20.10.38', extra: { osName: 'Android', osVersion: '11', androidSdkVersion: 30 },
      ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 11) gzip' },
    { n: 'WEB_EMBEDDED_PLAYER', id: '56', v: '1.20250219.01.00', extra: {}, embed: true, ua: '' },
    { n: 'MWEB', id: '2', v: '2.20250222.10.00', extra: {}, ua: '' }
  ];

  function ask(videoId, c) {
    var client = { clientName: c.n, clientVersion: c.v, hl: 'vi', gl: 'VN' };
    for (var k in c.extra) client[k] = c.extra[k];
    var body = { videoId: videoId, contentCheckOk: true, racyCheckOk: true, context: { client: client },
      playbackContext: { contentPlaybackContext: { html5Preference: 'HTML5_PREF_WANTS' } } };
    if (c.embed) body.context.thirdParty = { embedUrl: 'https://www.youtube.com/' };
    var h = { 'Content-Type': 'application/json', 'X-YouTube-Client-Name': c.id, 'X-YouTube-Client-Version': c.v };
    if (c.ua) h['User-Agent'] = c.ua;
    return http('POST', API, { headers: h, body: JSON.stringify(body), timeout: 7000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      return JSON.parse(r.text);
    });
  }

  function pickProgressive(sd, maxH) {
    var best = null, fs = (sd && sd.formats) || [];
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (!f.url || String(f.mimeType || '').indexOf('video/mp4') !== 0) continue;
      if (String(f.mimeType).indexOf('mp4a') < 0) continue;
      var h = f.height || 0;
      if (h <= maxH && (!best || h > best.height)) best = { url: f.url, height: h };
    }
    if (!best) for (var j = 0; j < fs.length; j++) if (fs[j].url && (!best || (fs[j].height || 0) < best.height)) best = { url: fs[j].url, height: fs[j].height || 0 };
    return best;
  }

  function pickHls(master, maxH) {
    return http('GET', master, { timeout: 4000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var lines = r.text.split(/\r?\n/), best = null, i;
      for (i = 0; i < lines.length; i++) {
        if (lines[i].indexOf('#EXT-X-STREAM-INF') !== 0) continue;
        var m = /RESOLUTION=(\d+)x(\d+)/.exec(lines[i]), bw = /BANDWIDTH=(\d+)/.exec(lines[i]);
        var url = lines[i + 1];
        if (!url || url.charAt(0) === '#') continue;
        var h = m ? parseInt(m[2], 10) : 0, b = bw ? parseInt(bw[1], 10) : 0;
        if (h <= maxH && (!best || h > best.height || (h === best.height && b > best.bw))) best = { url: url, height: h, bw: b };
      }
      if (best && best.url.indexOf('http') !== 0) best = null;
      return best ? { url: best.url, height: best.height } : { url: master, height: 0 };
    }).catch(function () { return { url: master, height: 0 }; });   // không đọc được danh sách chất lượng: đưa thẳng link master cho máy phát
  }

  var D = { trace: [] };
  var rcache = {}, STAGGER = 550;
  try { D.good = localStorage.getItem('st.goodClient') || ''; } catch (e) { D.good = ''; }
  function attempt(videoId, c, maxH, preferProgressive) {
    return ask(videoId, c).then(function (j) {
      var ps = j.playabilityStatus || {};
      if (ps.status && ps.status !== 'OK') throw new Error(ps.status + ' ' + (ps.reason || ''));
      var sd = j.streamingData || {};
      var prog = pickProgressive(sd, maxH);
      if (sd.hlsManifestUrl && !(preferProgressive && prog)) return pickHls(sd.hlsManifestUrl, maxH).then(function (h) { h.hls = true; return h; });
      if (prog) { prog.hls = false; return prog; }
      throw new Error('khong co link phat');
    });
  }
  /** Chạy các client gần như song song (client sau chỉ trễ 0,55 giây nếu client trước chưa trả lời); client nào xong trước và có link thì thắng. Client thắng lần trước được thử đầu tiên. */
  function race(videoId, maxH, preferProgressive) {
    return new Promise(function (resolve, reject) {
      var order = CLIENTS.slice(), i = 0, pending = 0, done = false, lastErr = 'khong co luong', trace = [];
      if (D.good) order.sort(function (a, b) { return (a.n === D.good ? 0 : 1) - (b.n === D.good ? 0 : 1); });
      D.trace = trace;
      function launch() {
        if (done) return;
        if (i >= order.length) { if (pending === 0) { done = true; reject(new Error(lastErr)); } return; }
        var c = order[i++], timer = setTimeout(launch, STAGGER);
        pending++;
        attempt(videoId, c, maxH, preferProgressive).then(function (r) {
          clearTimeout(timer); pending--;
          if (done) return;
          done = true; D.good = c.n; try { localStorage.setItem('st.goodClient', c.n); } catch (e) { }
          resolve(r);
        }, function (e) {
          clearTimeout(timer); pending--;
          lastErr = (e && e.message) || lastErr; trace.push(c.n + ': ' + lastErr);
          launch();
        });
      }
      launch();
    });
  }
  D.resolve = function (videoId, maxH, preferProgressive) {
    var key = videoId + '|' + maxH + '|' + (preferProgressive ? 1 : 0), hit = rcache[key];
    if (hit && Date.now() - hit.at < 20 * 60 * 1000) return hit.p;   // đã lấy sẵn (prefetch) hoặc đang lấy
    var p = race(videoId, maxH, preferProgressive);
    rcache[key] = { at: Date.now(), p: p };
    p.then(null, function () { if (rcache[key] && rcache[key].p === p) delete rcache[key]; });
    return p;
  };
  D.forget = function (videoId) { for (var k in rcache) if (k.indexOf(videoId + '|') === 0) delete rcache[k]; };
  D.hasAvplay = function () { return !!(window.webapis && window.webapis.avplay); };
  D.hasVideo = function () { var v = document.createElement('video'); return !!(v && v.canPlayType); };

  /* ───────────── Máy phát (player.js của final29) ───────────── */
  var P = window.Play = {
    settings: function () { return { backend: 'auto', playerUrl: '', maxHeight: 1080 }; },   // app.js ghi đè
    onEvent: null,          // function(kind, a, b): 'ready' | 'state' | 'pos' | 'ended' | 'error'
    pos: 0, dur: 0, paused: false, buffering: false, started: false, rate: 1, vol: 100,
    quality: '', mode: null,            // 'video' | 'avplay' | 'iframe'
    iframe: null, box: null, ready: false, queue: [], failTimer: null, apiState: 'idle', url: '',
    iframeCode: 0, lastSt: '', lastError: '', seq: 0, curKey: '', directDeadUntil: 0, v2Failed: false
  };
  var ev = null, av = null, timers = {};

  var NW = function () { return window.NetWatch || null; };
  var OC = function () { return window.OffCache || null; };
  var neKey = '';
  function offNow() { var n = NW(); try { return !!(n && n.isOffline()); } catch (e) { return false; } }
  /** Mat mang ma bai sap het (con <= 25 giay): bao ro de nguoi xem biet. */
  function nearEnd(a, b) {
    if (!b || b < 40000 || b - a > 25000 || neKey === P.curKey || !offNow()) return;
    neKey = P.curKey;
    var n = NW(); if (n) n.toast('⚠ SẮP HẾT VIDEO — TV ĐANG MẤT MẠNG\nVideo kế tiếp sẽ tự phát ngay khi có mạng lại', 'warn', 14000);
  }
  function stopWait() { clearInterval(P._waitT); P._waitT = 0; }
  try { if (window.NetWatch) {
    window.NetWatch.hooks.busy = function () { return !!P.curKey; };
    window.NetWatch.hooks.note = function () {
      var o = OC(), id = P.curId; if (!id || !o) return '';
      if (o.uri(id)) return 'video này đã tải sẵn, vẫn xem hết';
      var pc = o.percent(id); return pc >= 0 ? 'video này mới tải ' + pc + '%, tạm chờ mạng' : '';
    };
  } } catch (e) { }

  function emit(kind, a, b, st) {
    if (kind === 'pos') { nearEnd(a || 0, b || 0); }
    if (kind === 'pos') { P.pos = (a || 0) / 1000; P.dur = (b || 0) / 1000; P.paused = st === 2; P.buffering = st === 3; P.lastPosMs = a; }
    else if (kind === 'state') { P.paused = a === 'paused'; P.buffering = a === 'buffering'; }
    else if (kind === 'ready') { P.started = true; }
    if (P.onEvent) P.onEvent(kind, a, b, st);
  }

  P.pageUrl = function () {
    var u = String(P.settings().playerUrl || '').trim() || DEFAULT_PLAYER_URL;
    var R = window.K && window.K.Relays;
    if (R) return R.pageUrl(u, P.url);                 // relay mac dinh: 3 may chu, het luot tu doi may (../js/relays.js); dia chi nguoi dung tu nhap thi giu nguyen
    if (/^https?:\/\//i.test(u) && !/\.html?(\?|#|$)/i.test(u)) u = u.replace(/\/+$/, '') + '/player.html';
    if (!P.v2Failed && /\/player\.html$/i.test(u) && u.indexOf('https://relay1-xi.vercel.app/') === 0) u = u.replace(/player\.html$/i, 'player2.html');
    return u;
  };

  /** Chuỗi chẩn đoán ngắn (hiện trên màn hình khi lỗi). */
  P.diag = function () {
    var dead = P.directDeadUntil && Date.now() < P.directDeadUntil;
    var d = dead ? 'bi chan 403 (bo qua)' : ((D.trace && D.trace.length) ? D.trace.join(' | ') : (P.lastError || ''));
    var u = P.pageUrl(); if (u.length > 46) u = u.slice(0, 46) + '..';
    var hint = '';
    if (/^(150|101|152|153)$/.test(String(P.iframeCode))) hint = ' (video chan nhung / thieu https)';
    if (P.apiState === 'fail' || P.iframeCode === 'api') hint = ' (khong tai duoc trang phat hoac iframe_api)';
    return 'Direct: ' + d + '\nIFrame: ' + u + ' | api=' + P.apiState + ' | st=' + (P.lastSt || '-') + ' | loi=' + (P.iframeCode || 0) + hint;
  };

  P.init = function (box) {
    P.box = box;
    window.addEventListener('message', function (e) {
      var m = e.data;
      if (!m || m.src !== 'kplayer') return;
      if (P.iframe && e.source !== P.iframe.contentWindow) return;
      switch (m.ev) {
        case 'api':
          P.apiState = 'ready'; P.ready = true;
          clearTimeout(P.failTimer); P.pageTries = 0;
          if (window.K && window.K.Relays) window.K.Relays.pageOk(P.url);
          var q = P.queue; P.queue = [];
          q.forEach(function (c) { P._send(c); });
          break;
        case 'api-fail':
          P.apiState = 'fail'; P.iframeCode = 'api';
          if (P.mode === 'iframe') emit('error', 'api-fail');
          break;
        case 'state':
          if (!P.curKey || m.key !== P.curKey) return;
          P.lastSt = m.st;
          if (m.st === 'playing' && !P.started) emit('ready');
          emit('state', m.st);
          break;
        case 'ended': if (P.curKey && m.key === P.curKey) emit('ended'); break;
        case 'error': if (P.curKey && m.key === P.curKey) { P.iframeCode = m.a || 0; emit('error', m.a || 0); } break;
        case 'pos':
          if (!P.curKey || m.key !== P.curKey) return;
          P.lastSt = m.st;
          if (m.q && m.q !== 'unknown') P.quality = QTAG[m.q] || '';
          emit('pos', m.a || 0, m.b || 0, m.st === 3 ? 3 : (m.st === 2 ? 2 : 1));
          break;
      }
    });
  };

  P._ensure = function () {
    if (P.iframe) {
      var want = P.pageUrl();
      if (want !== P.url) { P.iframe.src = want; P.url = want; P.ready = false; P.apiState = 'loading'; armPageFail(); }
      return;
    }
    var f = document.createElement('iframe');
    f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('tabindex', '-1');
    f.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;border:0;background:#000';
    P.url = P.pageUrl();
    f.src = P.url;
    P.box.insertBefore(f, P.box.firstChild);
    P.iframe = f;
    P.apiState = 'loading';
    armPageFail();
  };

  /** Trang phat không lên sau 9 giây: chưa có player2.html -> player.html cùng máy chủ; máy chủ hết lượt / lỗi -> máy chủ kế tiếp (tối đa 4 lần). */
  function armPageFail() {
    clearTimeout(P.failTimer);
    P.failTimer = setTimeout(function () {
      if (P.ready) return;
      var R = window.K && window.K.Relays, nx = (R && (P.pageTries || 0) < 4) ? R.pageFailed(P.url) : '';
      if (nx) { P.pageTries = (P.pageTries || 0) + 1; P.url = nx; P.apiState = 'loading'; try { P.iframe.src = nx; } catch (e) { } armPageFail(); return; }
      P.apiState = 'fail'; if (P.mode === 'iframe') emit('error', 'api-fail');
    }, 9000);
  }

  P._send = function (obj) {
    obj.dst = 'kplayer';
    try { P.iframe.contentWindow.postMessage(obj, '*'); } catch (e) { }
  };

  P._cmd = function (obj, queueIfNotReady) {
    P._ensure();
    if (!P.ready) { if (queueIfNotReady) { P.queue = P.queue.filter(function (c) { return c.cmd !== obj.cmd; }); P.queue.push(obj); } return; }
    P._send(obj);
  };

  /* ---- phát trực tiếp ---- */
  function clearT() { for (var k in timers) { clearTimeout(timers[k]); clearInterval(timers[k]); } timers = {}; }

  function ensureVideo() {
    if (ev) return ev;
    ev = document.createElement('video');
    ev.id = 'kvideo';
    ev.setAttribute('playsinline', ''); ev.setAttribute('tabindex', '-1');
    ev.style.cssText = 'position:absolute;left:0;top:0;width:100%;height:100%;background:#000;display:none';
    P.box.insertBefore(ev, P.box.firstChild);
    return ev;
  }

  function setAvp(on) { try { document.documentElement.classList[on ? 'add' : 'remove']('avp'); } catch (e) { } }

  function stopDirect() {
    clearT();
    if (ev) { ev.onplaying = ev.onended = ev.onerror = ev.onloadedmetadata = null; try { ev.pause(); ev.removeAttribute('src'); ev.load(); } catch (e) { } ev.style.display = 'none'; }
    if (av) { try { av.stop(); } catch (e) { } try { av.close(); } catch (e2) { } av = null; }
    setAvp(false);
  }

  function videoEngine(r, key, startSec, started, fail) {
    var v = ensureVideo();
    v.style.display = 'block'; if (P.iframe) P.iframe.style.visibility = 'hidden';
    function noSub() { try { var tt = v.textTracks || []; for (var i = 0; i < tt.length; i++) tt[i].mode = 'disabled'; } catch (e) { } }
    v.onloadedmetadata = function () { noSub(); if (startSec > 0) { try { v.currentTime = startSec; } catch (e) { } } };
    v.onplaying = function () { noSub(); P.quality = (v.videoHeight || r.height) ? (v.videoHeight || r.height) + 'p' : ''; started(); };
    v.onended = function () { emit('ended'); };
    v.onerror = function () { fail('video error ' + (v.error ? v.error.code : '')); };
    v.src = r.url;
    v.volume = clamp(P.vol / 100, 0, 1);
    try { v.playbackRate = P.rate; } catch (e) { }
    var pr = v.play(); if (pr && pr.catch) pr.catch(function () { });
    timers.pos = setInterval(function () {
      var d = v.duration;
      emit('pos', Math.round(v.currentTime * 1000), isFinite(d) ? Math.round(d * 1000) : 0, v.paused ? 2 : (v.readyState < 3 ? 3 : 1));
    }, 500);
    P._eng = { pause: function () { v.pause(); }, play: function () { var p = v.play(); if (p && p.catch) p.catch(function () { }); },
      seek: function (ms) { try { v.currentTime = ms / 1000; } catch (e) { } }, vol: function (x) { v.volume = clamp(x / 100, 0, 1); },
      rate: function (x) { try { v.playbackRate = x; } catch (e) { } } };
  }

  function avplayEngine(r, key, startSec, started, fail) {
    var a = window.webapis.avplay, pos = 0, ok = false;
    av = a;
    try { a.stop(); a.close(); } catch (e) { }
    setAvp(true); if (ev) ev.style.display = 'none'; if (P.iframe) P.iframe.style.visibility = 'hidden';
    function rect() { try { a.setDisplayRect(0, 0, 1920, 1080); } catch (e) { } }
    try {
      a.open(r.url);
      rect();
      a.setListener({
        onbufferingstart: function () { P.buffering = true; emit('state', 'buffering'); },
        onbufferingcomplete: function () { P.buffering = false; },
        oncurrentplaytime: function (ms) { pos = ms; if (!ok && ms >= 0) { ok = true; P.quality = r.height ? r.height + 'p' : ''; started(); } },
        onstreamcompleted: function () { emit('ended'); },
        onerror: function (e) { fail('avplay ' + e); },
        onevent: function () { }
      });
      try { a.setSilentSubtitle(true); } catch (e0) { }
      a.prepareAsync(function () {
        try { a.setSilentSubtitle(true); } catch (e1) { }
        try {
          if (startSec > 0) a.seekTo(startSec * 1000, function () { a.play(); }, function () { a.play(); }); else a.play();
        } catch (e) { fail('avplay play'); }
      }, function (e) { fail('avplay prepare ' + e); });
    } catch (e2) { fail('avplay open ' + e2); return; }
    timers.pos = setInterval(function () {
      var st = 1, d = 0;
      try { st = a.getState() === 'PAUSED' ? 2 : 1; d = a.getDuration(); } catch (e) { }
      emit('pos', pos, d || 0, st === 1 && P.buffering ? 3 : st);
    }, 500);
    P._eng = { pause: function () { try { a.pause(); } catch (e) { } }, play: function () { try { a.play(); } catch (e) { } },
      seek: function (ms) { try { a.seekTo(Math.max(0, ms)); } catch (e) { } }, vol: function () { },
      rate: function (x) { try { a.setSpeed(x); } catch (e) { } } };
  }

  function loadIframe(videoId, key, startSec, why) {
    stopDirect(); P._eng = null; P.mode = 'iframe'; P.lastError = why || ''; P.iframeCode = 0; P.lastSt = '';
    P._ensure();
    if (P.iframe) P.iframe.style.visibility = 'visible';
    P._cmd({ cmd: 'load', id: videoId, key: key, start: startSec || 0, q: QMAP[P.settings().maxHeight] || 'hd720' }, true);
  }

  /** Phát video id. startSec = giây bắt đầu. */
  P.load = function (videoId, startSec) {
    if (!ID_RE.test(videoId)) { emit('error', 'bad-id'); return; }
    var seq = ++P.seq, key = 'k' + seq, cfg = P.settings();
    stopWait(); P.curId = videoId;
    try { if (OC()) OC().use(videoId); } catch (e) { }
    P.curKey = key; P.started = false; P.buffering = true; P.paused = false; P.pos = startSec || 0; P.dur = 0; P.quality = ''; P.lastError = '';
    stopDirect(); P._eng = null;
    if (P.iframe && P.ready) P._send({ cmd: 'stop' });
    var cacheUsed = false;
    function giveUp(why, at) {
      D.forget(videoId);
      var cu = OC() ? OC().uri(videoId) : '';
      if (cu && !cacheUsed) {            // mat mang / dung hinh ma video da tai xong -> xem tiep tu ban tai san, dung cho dang do
        cacheUsed = true; stopDirect(); P._eng = null;
        runDirect({ url: cu, height: 0, hls: false, local: true }, at); return;
      }
      var n = NW();
      if (!n) { loadIframe(videoId, key, at, why); return; }
      n.probeNow(function (off) {
        if (seq !== P.seq) return;
        if (!off) { loadIframe(videoId, key, at, why); return; }
        // Dang mat mang: giu nguyen, co mang lai thi tu phat tiep tu cho dang do (khong bao loi, khong chuyen video)
        stopDirect(); P._eng = null; P.lastError = 'mat mang';
        stopWait();
        P._waitT = setInterval(function () {
          if (seq !== P.seq) { stopWait(); return; }
          if (offNow()) return;
          stopWait(); P.load(videoId, at);
        }, 3000);
      });
    }
    var pref = cfg.backend;
    if (pref === 'iframe') { loadIframe(videoId, key, startSec); return; }
    // YouTube chặn trực tiếp (mọi client 403) -> 10 phút tiếp theo bỏ qua, vào thẳng IFrame cho nhanh
    if (P.directDeadUntil && Date.now() < P.directDeadUntil) { loadIframe(videoId, key, startSec, 'direct bi chan (403)'); return; }
    var want = [], canAv = D.hasAvplay(), canVid = D.hasVideo();
    if (pref === 'avplay') { if (canAv) want.push('avplay'); if (canVid) want.push('video'); }
    else if (pref === 'video') { if (canVid) want.push('video'); }
    else { if (canAv) want.push('avplay'); if (canVid) want.push('video'); }
    if (!want.length) { giveUp('khong co dong co', startSec); return; }
    var runDirect = function (r, from) {
      var idx = 0;
      if (from == null) from = startSec;
      P.lastPosMs = (from || 0) * 1000;
      (function tryNext(why) {
        if (seq !== P.seq) return;
        if (idx >= want.length) { giveUp(why, Math.floor(P.lastPosMs / 1000)); return; }
        var name = want[idx++], begun = false;
        stopDirect(); P._eng = null;
        P.mode = name;
        function started() {
          if (seq !== P.seq || begun) return; begun = true; clearTimeout(timers.start); emit('ready');
          try { if (!r.local && !r.hls && OC()) OC().begin(videoId, r.url); } catch (e) { }      // tai not phan con lai cua video (nen)
        }
        function fail(msg) {
          if (seq !== P.seq) return;
          if (begun) { giveUp(msg, Math.floor(P.lastPosMs / 1000)); return; }
          clearTimeout(timers.start); tryNext(msg);
        }
        timers.start = setTimeout(function () { fail('qua thoi gian cho'); }, 15000);
        if (name === 'avplay') avplayEngine(r, key, from, started, fail); else videoEngine(r, key, from, started, fail);
      })('');
    };
    if (OC() && OC().uri(videoId) && offNow()) { cacheUsed = true; runDirect({ url: OC().uri(videoId), height: 0, hls: false, local: true }, startSec); return; }
    D.resolve(videoId, cfg.maxHeight, want[0] === 'video').then(function (r) {
      if (seq !== P.seq) return;
      runDirect(r, startSec);
    }, function (e) {
      if (seq !== P.seq) return;
      var tr = D.trace || [];
      if (tr.length >= 3 && tr.every(function (t) { return /HTTP 403/.test(t); })) P.directDeadUntil = Date.now() + 10 * 60 * 1000;
      giveUp('resolve: ' + (e && e.message), startSec);
    });
  };

  /** Lấy sẵn link phát của video kế tiếp để chuyển bài gần như tức thì. */
  P.prefetch = function (videoId) {
    try {
      if (!ID_RE.test(videoId) || (P.directDeadUntil && Date.now() < P.directDeadUntil)) return;
      var cfg = P.settings(); if (cfg.backend === 'iframe') return;
      var canAv = D.hasAvplay(), canVid = D.hasVideo(), first = (cfg.backend === 'video') ? 'video' : (canAv ? 'avplay' : (canVid ? 'video' : ''));
      if (!first) return;
      D.resolve(videoId, cfg.maxHeight, first === 'video').then(null, function () { });
    } catch (e) { }
  };

  P.pause = function () { if (P.mode === 'iframe') P._cmd({ cmd: 'pause' }, true); else if (P._eng) P._eng.pause(); P.paused = true; };
  P.resume = function () { if (P.mode === 'iframe') P._cmd({ cmd: 'play' }, true); else if (P._eng) P._eng.play(); P.paused = false; };
  P.seek = function (sec) {
    P.pos = sec;
    if (P.mode === 'iframe') P._cmd({ cmd: 'seek', sec: sec }, false); else if (P._eng) P._eng.seek(sec * 1000);
  };
  P.setRate = function (x) {
    P.rate = x;
    if (P.mode === 'iframe') P._cmd({ cmd: 'rate', r: x }, false); else if (P._eng) P._eng.rate(x);
  };
  P.setVolume = function (x) {
    P.vol = x;
    if (P._eng) P._eng.vol(x);
    if (P.iframe) P._cmd({ cmd: 'vol', v: x }, true);
  };
  /** Chỉ dùng khi đang ở chế độ IFrame; chế độ trực tiếp thì app tải lại bài với maxHeight mới. */
  P.setQuality = function (h) { if (P.mode === 'iframe') P._cmd({ cmd: 'quality', q: QMAP[h] || 'hd720' }, false); };
  P.stop = function () {
    stopWait(); P.curId = '';
    try { if (OC()) OC().clear(); } catch (e) { }
    P.queue = []; P.seq++; P.curKey = ''; P.started = false;
    stopDirect(); P._eng = null;
    if (P.iframe && P.ready) P._send({ cmd: 'stop' });
  };
})();
