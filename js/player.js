/* May phat: uu tien phat truc tiep luong YouTube (<video> hoac AVPlay), tu quay ve <iframe> player.html (YouTube IFrame API) neu loi. */
(function () {
  'use strict';
  var K = window.K;

  var QMAP = { 360: 'medium', 480: 'large', 720: 'hd720', 1080: 'hd1080' };
  var QTAG = { tiny: '144p', small: '240p', medium: '360p', large: '480p', hd720: '720p', hd1080: '1080p', hd1440: '1440p', hd2160: '2160p', highres: '4K' };

  var P = K.player = {
    iframe: null,
    box: null,
    ready: false,
    queue: [],
    onEvent: null,          // function(kind, key, a, b)
    quality: '',
    lastPosAt: 0,
    failTimer: null,
    apiState: 'idle',       // idle | loading | ready | fail
    url: '',
    mode: null,             // dang dung: 'video' | 'avplay' | 'iframe'
    seq: 0
  };
  var ev = null, av = null, timers = {};
  var SLOW_MS = 7000;      // direct chua co link sau 7 giay -> mo IFrame (da nap san) phat luon, direct co link sau thi dung lam du phong
  var START_MS = 10000;    // moi engine direct phai len hinh trong 10 giay, khong thi chuyen engine khac / IFrame
  var STALL_MS = 15000;    // dang phat ma dung hinh 15 giay -> coi la loi giua chung

  P.pageUrl = function () {
    var u = K.settings.playerUrl;
    if (!u && K.settings.relayUrl) u = K.settings.relayUrl.replace(/\/+$/, '') + '/player.html';   // relay Vercel chua san trang phat https
    if (K.Relays) return K.Relays.pageUrl(u, P.url);          // relay mac dinh: 3 may chu, het luot tu doi may (js/relays.js); dia chi nguoi dung tu nhap thi giu nguyen
    if (u && /^https?:\/\//i.test(u) && !/\.html?(\?|#|$)/i.test(u)) u = u.replace(/\/+$/, '') + '/player.html';   // quen /player.html -> tu bo sung
    // ban v2 (ep chat luong 1080p) nam canh player.html tren relay; neu chua co file thi tu quay ve player.html
    if (u && !P.v2Failed && /\/player\.html$/i.test(u) && u.indexOf('https://relay1-xi.vercel.app/') === 0) u = u.replace(/player\.html$/i, 'player2.html');
    return u ? u : 'player.html';
  };

  /** Chuoi chan doan ngan: ly do phat truc tiep that bai + ma loi IFrame (hien tren man hinh khi loi). */
  P.diag = function () {
    var dead = P.directDeadUntil && Date.now() < P.directDeadUntil;
    var d = dead ? 'bi chan 403 (bo qua)' : ((K.direct && K.direct.trace && K.direct.trace.length) ? K.direct.trace.join(' | ') : (P.lastError || ''));
    var u = P.pageUrl(); if (u.length > 46) u = u.slice(0, 46) + '..';
    var c = 'IFrame: ' + u + ' | api=' + P.apiState + ' | st=' + (P.lastSt || '-') + ' | loi=' + (P.iframeCode || 0);
    var hint = '';
    if (/^(150|101|152|153)$/.test(String(P.iframeCode))) hint = ' (video chan nhung / thieu https)';
    if (P.apiState === 'fail' || P.iframeCode === 'api') hint = ' (khong tai duoc trang phat hoac iframe_api)';
    return 'Direct: ' + d + '\n' + c + hint;
  };

  P.init = function (box) {
    P.box = box;
    window.addEventListener('message', function (e) {
      var m = e.data;
      if (!m || m.src !== 'kplayer') return;
      if (P.iframe && e.source !== P.iframe.contentWindow) return;
      switch (m.ev) {
        case 'api':
          P.apiState = 'ready'; P.ready = true; P.fit();
          clearTimeout(P.failTimer); P.pageTries = 0;
          if (K.Relays) K.Relays.pageOk(P.url);
          var q = P.queue; P.queue = [];
          q.forEach(function (c) { P._send(c); });
          if (K.ui && K.ui.onPlayerState) K.ui.onPlayerState('ready');
          break;
        case 'api-fail':
          if (P.silent) { P.apiState = 'idle'; break; }          // nap san luc roi (chua ai can) bi loi: khong bao loi len man hinh
          var L0 = P._L;
          if (L0 && L0.took && !L0.direct && !L0.failed) { if (L0.resolved) L0.run(); else L0.ifErrored = true; }
          P.apiState = 'fail'; P.iframeCode = 'api';
          if (K.ui && K.ui.onPlayerState) K.ui.onPlayerState('fail');
          break;
        case 'state': P.lastSt = m.st; if (P.onEvent) P.onEvent('ready', m.key, 0, 0, m.st); break;
        case 'ended': if (P.onEvent) P.onEvent('ended', m.key, 0, 0); break;
        case 'error':
          P.iframeCode = m.a || 0;
          if (/^(101|150|152|153)$/.test(String(m.a)) && P.directDeadUntil && P._v && P._v[1] === m.key && P._retry !== m.key) {
            P._retry = m.key; P.directDeadUntil = 0; P.load(P._v[0], m.key, P._v[2]); break;
          }
          var L = P._L;
          if (L && L.took && !L.direct && L.key === m.key && !L.failed) {      // IFrame chen vao luc direct cham nhung bi loi (vd chan nhung): thu lai bang direct thay vi bo bai
            if (L.resolved) L.run(); else L.ifErrored = true;
            break;
          }
          if (P.onEvent) P.onEvent('error', m.key, m.a || 0, 0);
          break;
        case 'pos':
          P.lastPosAt = Date.now(); P.lastSt = m.st; P.lastPos = m.a || 0;
          if (m.q && m.q !== 'unknown') P.quality = QTAG[m.q] || '';
          if (P.onEvent) P.onEvent('pos', m.key, m.a || 0, m.b || 0, m.st);
          break;
      }
    });
  };

  /** Thu/phong khung iframe (luon 1920x1080 ben trong) cho vua khung video -> chat luong khong tut khi thu nho. */
  P.fit = function () {
    if (!P.box) return;
    var crop = (K.settings && K.settings.capCrop) || 0, k = crop > 0 ? 1 / (1 - crop / 100) : 1;
    if (ev) { ev.style.transformOrigin = '50% 0'; ev.style.transform = k > 1 ? 'scale(' + k + ')' : 'none'; }
    if (!P.iframe) return;
    var w = P.box.clientWidth, h = P.box.clientHeight;
    if (!w || !h) return;
    // phong them k lan quanh mep tren-giua: phan day (va chut hai ben) bi cat ra ngoai khung -> che phu de
    P.iframe.style.transform = 'translate(' + (-(k - 1) * w / 2) + 'px,0) scale(' + (w / 1920 * k) + ',' + (h / 1080 * k) + ')';
  };

  function armFail() {
    clearTimeout(P.failTimer);
    P.failTimer = setTimeout(function () {
      if (P.ready) return;
      // chua co player2.html -> player.html cung may chu; may chu het luot / loi -> doi sang may chu ke tiep (toi da 4 lan)
      var nx = (K.Relays && (P.pageTries || 0) < 4) ? K.Relays.pageFailed(P.url) : '';
      if (nx) { P.pageTries = (P.pageTries || 0) + 1; P.url = nx; P.apiState = 'loading'; try { P.iframe.src = nx; } catch (e) { } armFail(); return; }
      failNow();
    }, 9000);
  }
  function failNow() {
    if (P.silent) { P.apiState = 'idle'; return; }
    P.apiState = 'fail'; if (K.ui && K.ui.onPlayerState) K.ui.onPlayerState('fail');
  }

  /** silent = nap san trang phat luc ranh (de IFrame du phong san sang, khoi cho 3-6 giay khi can) - loi thi im lang. */
  P._ensure = function (silent) {
    if (P.iframe) {
      var want = P.pageUrl();
      if (want !== P.url) { P.iframe.src = want; P.url = want; P.ready = false; P.apiState = 'loading'; P.silent = !!silent; armFail(); }
      else if (!silent && P.silent) {                          // trang da nap san: tu gio theo doi loi nhu binh thuong
        P.silent = false;
        if (!P.ready) { if (P.apiState !== 'loading') { try { P.iframe.src = P.url; } catch (e) { } P.apiState = 'loading'; } armFail(); }
      }
      return;
    }
    var f = document.createElement('iframe');
    f.setAttribute('allow', 'autoplay; encrypted-media; fullscreen');
    f.setAttribute('allowfullscreen', '');
    f.setAttribute('tabindex', '-1');
    f.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px;border:0;background:#000;transform-origin:0 0' + (silent ? ';visibility:hidden' : '');   // giu 1920x1080 de YouTube luon chon 1080p, thu nho bang transform
    P.url = P.pageUrl();
    f.src = P.url;
    P.box.insertBefore(f, P.box.firstChild);
    P.iframe = f;
    P.silent = !!silent;
    P.fit();
    P.apiState = 'loading';
    armFail();
  };
  P.warm = function () { if (!P.iframe && P.box) P._ensure(true); };

  P._send = function (obj) {
    obj.dst = 'kplayer';
    try { P.iframe.contentWindow.postMessage(obj, '*'); } catch (e) { /* chua san sang */ }
  };

  P._cmd = function (obj, queueIfNotReady) {
    P._ensure();
    if (!P.ready) { if (queueIfNotReady) { P.queue = P.queue.filter(function (c) { return c.cmd !== obj.cmd; }); P.queue.push(obj); } return; }
    P._send(obj);
  };

  /* ---------------------------------------------------------------- phat truc tiep */
  var NW = function () { return window.NetWatch || null; };
  var OC = function () { return window.OffCache || null; };
  var NEAR_END_MS = 25000, neKey = '';
  function offNow() { var n = NW(); try { return !!(n && n.isOffline()); } catch (e) { return false; } }
  /** Mat mang ma bai sap het (con <= 25 giay): bao ro de nguoi hat biet bai ke tiep chua phat duoc ngay. */
  function nearEnd(key, a, b) {
    if (!b || b < 40000 || b - a > NEAR_END_MS || neKey === key || !offNow()) return;
    neKey = key;
    var n = NW(); if (n) n.toast('⚠ SẮP HẾT BÀI — TV ĐANG MẤT MẠNG\nBài kế tiếp sẽ tự phát ngay khi có mạng lại', 'warn', 14000);
  }
  function emit(kind, key, a, b, st) { if (kind === 'pos') { P.lastPosMs = a; nearEnd(key, a, b); } if (P.onEvent) P.onEvent(kind, key, a, b, st); }
  P.curId = '';
  // Chu them tren dai do khi mat mang luc dang hat
  try { if (window.NetWatch) window.NetWatch.hooks.note = function () {
    var o = OC(), id = P.curId; if (!id || !o) return '';
    if (o.uri(id)) return 'bài này đã tải sẵn, vẫn hát hết bài';
    var pc = o.percent(id); return pc >= 0 ? 'bài này mới tải ' + pc + '%, tạm chờ mạng' : '';
  }; } catch (e) { }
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

  function stopDirect() {
    clearT();
    if (ev) { ev.onplaying = ev.onended = ev.onerror = ev.onloadedmetadata = null; try { ev.pause(); ev.removeAttribute('src'); ev.load(); } catch (e) { } ev.style.display = 'none'; }
    if (av) { try { av.stop(); } catch (e) { } try { av.close(); } catch (e2) { } av = null; }
    if (P.box) P.box.classList.remove('avp');
  }

  /** Mot "dong co" phat: start(r, key, startSec, onStarted, onFail) */
  function videoEngine(r, key, startSec, started, fail) {
    var v = ensureVideo(); P.fit();
    v.style.display = 'block'; if (P.iframe) P.iframe.style.visibility = 'hidden';
    function noSub() { try { var tt = v.textTracks || []; for (var i = 0; i < tt.length; i++) tt[i].mode = 'disabled'; } catch (e) { } }
    v.onloadedmetadata = function () { noSub(); if (startSec > 0) { try { v.currentTime = startSec; } catch (e) { } } };
    var live = false, lastT = -1, lastMove = Date.now(), stalled = false;
    v.preload = 'auto';
    v.onplaying = function () { noSub(); live = true; lastMove = Date.now(); P.quality = (v.videoHeight || r.height) ? (v.videoHeight || r.height) + 'p' : ''; started(); };
    v.onended = function () { emit('ended', key, 0, 0); };
    v.onerror = function () { fail('video error ' + (v.error ? v.error.code : '')); };
    v.src = r.url;
    v.volume = K.clamp((P.vol == null ? 100 : P.vol) / 100, 0, 1);
    var pr = v.play(); if (pr && pr.catch) pr.catch(function () { /* se bao loi qua onerror / timeout */ });
    timers.pos = setInterval(function () {
      var d = v.duration, ct = v.currentTime;
      if (ct !== lastT || v.paused) { lastT = ct; lastMove = Date.now(); }
      else if (live && !stalled && Date.now() - lastMove > STALL_MS) {      // dang phat ma dung hinh qua lau -> chuyen engine khac / IFrame tai cho cu
        if (offNow() && !(OC() && OC().uri(P.curId))) { lastMove = Date.now() - STALL_MS + 3000; }      // mat mang + chua tai du: cho tiep, dung bo bai
        else { stalled = true; fail('stall'); return; }
      }
      emit('pos', key, Math.round(v.currentTime * 1000), isFinite(d) ? Math.round(d * 1000) : 0, v.paused ? 2 : (v.readyState < 3 ? 3 : 1));
    }, 500);
    P._eng = { pause: function () { v.pause(); }, play: function () { var p = v.play(); if (p && p.catch) p.catch(function () { }); }, seek: function (ms) { try { v.currentTime = ms / 1000; } catch (e) { } },
      vol: function (x) { v.volume = K.clamp(x / 100, 0, 1); }, layout: function () { } };
  }

  function avplayEngine(r, key, startSec, started, fail) {
    var a = window.webapis.avplay, pos = 0, ok = false;
    av = a;
    try { a.stop(); a.close(); } catch (e) { }
    P.box.classList.add('avp'); if (ev) ev.style.display = 'none'; if (P.iframe) P.iframe.style.visibility = 'hidden';
    function rect() {
      var b = P.box.getBoundingClientRect(), ratio = 1920 / (window.innerWidth || 1920);
      try { a.setDisplayRect(Math.round(b.left * ratio), Math.round(b.top * ratio), Math.round(b.width * ratio), Math.round(b.height * ratio)); } catch (e) { }
    }
    var lastP = -1, lastMove = Date.now(), stalled = false;
    try {
      a.open(r.url);
      try { a.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', 2); a.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', 4); } catch (eb) { }   // bat dau phat khi co 2 giay du lieu (mac dinh doi nhieu hon)
      rect();
      a.setListener({
        onbufferingcomplete: function () { },
        oncurrentplaytime: function (ms) { pos = ms; if (!ok && ms >= 0) { ok = true; P.quality = r.height ? r.height + 'p' : ''; started(); } },
        onstreamcompleted: function () { emit('ended', key, 0, 0); },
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
      var st = 1, d = 0, gs = '';
      try { gs = a.getState(); st = gs === 'PAUSED' ? 2 : 1; d = a.getDuration(); } catch (e) { }
      if (pos !== lastP || gs !== 'PLAYING') { lastP = pos; lastMove = Date.now(); }
      else if (ok && !stalled && Date.now() - lastMove > STALL_MS) {
        if (offNow() && !(OC() && OC().uri(P.curId))) { lastMove = Date.now() - STALL_MS + 3000; }
        else { stalled = true; fail('stall'); return; }
      }
      emit('pos', key, pos, d || 0, st);
    }, 500);
    P._eng = { pause: function () { try { a.pause(); } catch (e) { } }, play: function () { try { a.play(); } catch (e) { } },
      seek: function (ms) { try { a.seekTo(Math.max(0, ms)); } catch (e) { } }, vol: function () { }, layout: rect };
  }

  P.relayout = function () { P.fit(); if (P._eng && P._eng.layout) P._eng.layout(); };

  function loadIframe(videoId, key, startSec, why) {
    P._v = [videoId, key, startSec];
    stopDirect(); P._eng = null; P.mode = 'iframe'; P.lastError = why || ''; P.iframeCode = 0; P.lastSt = '';
    P._ensure();
    if (P.iframe) P.iframe.style.visibility = 'visible';
    P._cmd({ cmd: 'load', id: videoId, key: key, start: startSec || 0, q: QMAP[K.settings.maxHeight] || 'hd720' }, true);
  }

  function wantList(pref) {
    var want = [], canAv = K.direct.hasAvplay(), canVid = K.direct.hasVideo();
    if (pref === 'avplay') { if (canAv) want.push('avplay'); if (canVid) want.push('video'); }
    else if (pref === 'video') { if (canVid) want.push('video'); }
    else { if (canAv) want.push('avplay'); if (canVid) want.push('video'); }
    return want;
  }

  /** Lay san link phat cua bai sap phat (bai ke tiep trong hang doi, the dang chon...) vao bo nho tam -> den luot la phat ngay. */
  P.prefetch = function (videoId) {
    try {
      if (!K.ID_RE.test(videoId) || (K.local && (K.local.urlFor(videoId) || K.local.isLocal(videoId)))) return;
      var pref = K.settings.backend;
      if (pref === 'iframe' || (P.directDeadUntil && Date.now() < P.directDeadUntil)) return;
      var w = wantList(pref); if (!w.length) return;
      K.direct.resolve(videoId, K.settings.maxHeight, w[0] === 'video', true).then(function () { }, function () { });
    } catch (e) { }
  };

  /** opts.iframeOnly: bo qua direct, vao thang IFrame (dung khi thu lai bai bi loi). */
  P.load = function (videoId, key, startSec, opts) {
    if (!K.ID_RE.test(videoId)) return;
    opts = opts || {};
    var seq = ++P.seq;
    P.quality = ''; P._L = null; P.curId = videoId;
    stopDirect(); P._eng = null;
    try { if (OC()) OC().use(videoId); } catch (e) { }
    if (P.iframe && P.ready) P._send({ cmd: 'stop' });
    var pref = K.settings.backend, localUrl = K.local ? K.local.urlFor(videoId) : null;
    function giveUp(why, at) {
      if (K.local && K.local.isLocal(videoId)) { emit('error', key, 0, 0); return; }          // file USB: khong co ban thay the
      if (localUrl) { K.local.forgetDownload(videoId); P.load(videoId, key, at); return; }    // ban tai bi hong -> phat truc tuyen
      var cu = OC() ? OC().uri(videoId) : '';
      if (cu && L && !L.cacheUsed) {          // mat mang / dung hinh ma bai da tai xong -> hat tiep tu ban tai san, dung cho dang do
        L.cacheUsed = true; L.direct = true;
        stopDirect(); P._eng = null;
        runDirect({ url: cu, height: 0, hls: false, local: true }, at);
        return;
      }
      var n = NW();
      if (!n) { loadIframe(videoId, key, at, why); return; }
      n.probeNow(function (off) {             // kiem tra that: dang mat mang thi bao loi de controller CHO co mang roi phat lai (khong nhay sang IFrame / bo bai)
        if (seq !== P.seq) return;
        if (off) { P.lastError = 'mat mang'; emit('error', key, 0, 0); } else loadIframe(videoId, key, at, why);
      });
    }
    if ((pref === 'iframe' || opts.iframeOnly) && !localUrl) { loadIframe(videoId, key, startSec, opts.iframeOnly ? 'thu lai bang IFrame' : ''); return; }
    // YouTube chan truc tiep (tat ca client 403) -> 10 phut tiep theo bo qua, vao thang IFrame cho nhanh
    if (!localUrl && P.directDeadUntil && Date.now() < P.directDeadUntil) { loadIframe(videoId, key, startSec, 'direct bi chan (403)'); return; }
    var want = wantList(pref);
    if (!want.length) { giveUp('khong co dong co', startSec); return; }
    var maxH = K.settings.maxHeight, wantProg = want[0] === 'video';
    var L = P._L = { key: key, took: false, direct: false, ifErrored: false, resolved: null, failed: false, run: null, cacheUsed: false }, slowT = null;

    function runDirect(r, from) {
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
          if (seq !== P.seq || begun) return; begun = true; clearTimeout(timers.start); emit('ready', key, 0, 0, 1);
          try { if (!r.local && !r.hls && OC()) OC().begin(videoId, r.url); } catch (e) { }      // bat dau tai not phan con lai cua bai (nen)
        }
        function fail(msg) {
          if (seq !== P.seq) return;
          if (begun) { giveUp(msg, Math.floor(P.lastPosMs / 1000)); return; }       // dang phat bi loi giua chung
          clearTimeout(timers.start); tryNext(msg);
        }
        timers.start = setTimeout(function () { fail('qua thoi gian cho'); }, START_MS);
        if (name === 'avplay') avplayEngine(r, key, from, started, fail); else videoEngine(r, key, from, started, fail);
      })('');
    }
    L.run = function () {
      if (seq !== P.seq || L.direct) return;
      L.direct = true; L.took = false;
      if (P.iframe && P.ready) P._send({ cmd: 'stop' });
      runDirect(L.resolved);
    };

    // Dang mat mang ma bai nay con ban da tai san (vua bi ngat giua chung): phat thang tu file
    if (!localUrl && OC() && OC().uri(videoId) && offNow()) {
      L.cacheUsed = true; L.direct = true;
      runDirect({ url: OC().uri(videoId), height: 0, hls: false, local: true }, startSec);
      return;
    }

    // Link chua co san va qua cham -> khong bat nguoi xem cho: mo IFrame (nap san) phat ngay
    if (!localUrl && !K.direct.peek(videoId, maxH, wantProg)) {
      slowT = setTimeout(function () {
        if (seq !== P.seq || L.direct || !P.ready) return;       // IFrame chua san sang thi khong chen vao, cu cho direct
        L.took = true; loadIframe(videoId, key, startSec, 'direct cham');
      }, SLOW_MS);
    }
    (localUrl ? Promise.resolve({ url: localUrl, height: 0, hls: false, local: true }) : K.direct.resolve(videoId, maxH, wantProg)).then(function (r) {
      clearTimeout(slowT);
      if (seq !== P.seq) return;
      if (L.took) { L.resolved = r; if (L.ifErrored) L.run(); return; }      // IFrame dang phat: giu lai link lam du phong neu IFrame bao loi
      L.direct = true; runDirect(r);
    }, function (e) {
      clearTimeout(slowT);
      if (seq !== P.seq) return;
      var tr = (K.direct && K.direct.trace) || [];
      if (tr.length >= 3 && tr.every(function (t) { return /HTTP 403/.test(t); })) P.directDeadUntil = Date.now() + 10 * 60 * 1000;
      if (L.took) { L.failed = true; if (L.ifErrored) emit('error', key, 0, 0); return; }
      giveUp('resolve: ' + (e && e.message), startSec);
    });
  };
  P.pause = function () { if (P.mode === 'iframe') P._cmd({ cmd: 'pause' }, true); else if (P._eng) P._eng.pause(); };
  P.resume = function () { if (P.mode === 'iframe') P._cmd({ cmd: 'play' }, true); else if (P._eng) P._eng.play(); };
  P.seek = function (ms) { if (P.mode === 'iframe') P._cmd({ cmd: 'seek', sec: ms / 1000 }, false); else if (P._eng) P._eng.seek(ms); };
  P.vol = 100;
  P.setVolume = function (v) {
    P.vol = v;
    if (P._eng) P._eng.vol(v);
    if (P.iframe) P._cmd({ cmd: 'vol', v: v }, true);
  };
  P.setQuality = function (h) { if (P.mode === 'iframe') P._cmd({ cmd: 'quality', q: QMAP[h] || 'hd720' }, false); };
  P.stop = function () {
    P.queue = []; P.seq++; P._L = null; P.curId = '';
    try { if (OC()) OC().clear(); } catch (e) { }
    stopDirect(); P._eng = null;
    if (P.iframe && P.ready) P._send({ cmd: 'stop' });
  };
})();
