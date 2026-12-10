/* Phat truc tiep luong YouTube (khong qua IFrame): lay link tu API noi bo roi phat bang <video> hoac AVPlay cua Samsung.
 * Thu lan luot cac "client" (IOS, ANDROID_VR...) de lay HLS / MP4 co ca tieng. Loi -> tu dong quay ve IFrame (player.js). */
(function () {
  'use strict';
  var K = window.K, S = K.settings;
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
    if (c.ua) h['User-Agent'] = c.ua;                      // Chromium co the bo qua header nay, khong sao
    return K.http('POST', API, { headers: h, body: JSON.stringify(body), timeout: 10000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      return JSON.parse(r.text);
    });
  }

  function pickProgressive(sd, maxH) {
    var best = null, fs = (sd && sd.formats) || [];
    for (var i = 0; i < fs.length; i++) {
      var f = fs[i];
      if (!f.url || String(f.mimeType || '').indexOf('video/mp4') !== 0) continue;
      if (String(f.mimeType).indexOf('mp4a') < 0) continue;          // can co tieng
      var h = f.height || 0;
      if (h <= maxH && (!best || h > best.height)) best = { url: f.url, height: h };
    }
    if (!best) for (var j = 0; j < fs.length; j++) if (fs[j].url && (!best || (fs[j].height || 0) < best.height)) best = { url: fs[j].url, height: fs[j].height || 0 };
    return best;
  }

  /** Chon bien the HLS co do phan giai cao nhat khong vuot maxH. */
  function pickHls(master, maxH) {
    return K.http('GET', master, { timeout: 6000 }).then(function (r) {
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
    }).then(null, function () { return { url: master, height: 0 }; });      // khong doc duoc danh sach bien the: dung thang master (AVPlay / video tu chon), khong bo client nay
  }

  /** Mot lan hoi 1 client -> Promise<{url, height, hls}>. Uu tien MP4 co tieng khi no dat dung chat luong mong muon (khoi dong nhanh hon HLS, khoi doc them danh sach bien the). */
  function attempt(videoId, c, maxH, preferProgressive) {
    return ask(videoId, c).then(function (j) {
      var ps = j.playabilityStatus || {};
      if (ps.status && ps.status !== 'OK') throw new Error(ps.status + ' ' + (ps.reason || ''));
      var sd = j.streamingData || {};
      var prog = pickProgressive(sd, maxH);
      if (sd.hlsManifestUrl && !(prog && (preferProgressive || prog.height >= maxH))) {
        return pickHls(sd.hlsManifestUrl, maxH).then(function (h) { h.hls = true; return h; });
      }
      if (prog) { prog.hls = false; return prog; }
      throw new Error('khong co link phat');
    });
  }

  /** Chay cac client "so le": client dau chay ngay, client ke tiep tu chay them sau STAGGER_MS neu chua co ket qua
   *  (hoac ngay khi client truoc that bai). Ai co link truoc thi dung -> khong phai cho het thoi gian cho cua client loi. */
  var STAGGER_MS = 1800;
  function race(videoId, maxH, preferProgressive, trace) {
    return new Promise(function (resolve, reject) {
      var launched = 0, finished = 0, done = false, timer = null, lastErr = 'khong co luong';
      function launch() {
        if (done || launched >= CLIENTS.length) return false;
        var c = CLIENTS[launched++];
        clearTimeout(timer);
        attempt(videoId, c, maxH, preferProgressive).then(function (r) {
          if (done) return;
          done = true; clearTimeout(timer); resolve(r);
        }, function (e) {
          lastErr = (e && e.message) || lastErr; trace.push(c.n + ': ' + lastErr); finished++;
          if (done) return;
          if (!launch() && finished >= launched) { done = true; clearTimeout(timer); reject(new Error(lastErr)); }
        });
        timer = setTimeout(stagger, STAGGER_MS);
        return true;
      }
      function stagger() {            // toi da 2 yeu cau chay cung luc (mang cham thi khong don them)
        if (done) return;
        if (launched - finished < 2) launch(); else timer = setTimeout(stagger, STAGGER_MS);
      }
      launch();
    });
  }

  /* Bo nho tam link da lay (30 phut) + dung chung yeu cau dang chay: phat lai / lap lai / bai da duoc tai truoc thi vao phat ngay, khong hoi YouTube lai. */
  var TTL = 30 * 60 * 1000, CACHE_MAX = 16, cache = {}, inflight = {};
  function ck(id, h, p) { return id + '|' + h + '|' + (p ? 1 : 0); }
  function prune() {
    var ks = Object.keys(cache);
    if (ks.length <= CACHE_MAX) return;
    ks.sort(function (a, b) { return cache[a].at - cache[b].at; });
    for (var i = 0; i < ks.length - CACHE_MAX; i++) delete cache[ks[i]];
  }

  /** -> Promise<{url, height, hls:boolean}>. quiet = tai truoc (khong ghi de D.trace dang hien cho bai dang phat). */
  var D = K.direct = {};
  D.trace = [];
  D.peek = function (videoId, maxH, preferProgressive) {
    var c = cache[ck(videoId, maxH, preferProgressive)];
    return c && Date.now() - c.at < TTL ? c.r : null;
  };
  D.invalidate = function (videoId) {
    Object.keys(cache).forEach(function (k) { if (k.indexOf(videoId + '|') === 0) delete cache[k]; });
    Object.keys(inflight).forEach(function (k) { if (k.indexOf(videoId + '|') === 0) delete inflight[k]; });
  };
  D.resolve = function (videoId, maxH, preferProgressive, quiet) {
    var key = ck(videoId, maxH, preferProgressive), c = cache[key];
    if (c && Date.now() - c.at < TTL) { if (!quiet) D.trace = []; return Promise.resolve(c.r); }
    if (inflight[key]) { if (!quiet) D.trace = inflight[key].trace; return inflight[key].p; }
    var trace = [];
    if (!quiet) D.trace = trace;
    var p = race(videoId, maxH, preferProgressive, trace).then(function (r) {
      if (inflight[key] && inflight[key].p === p) delete inflight[key];
      cache[key] = { r: r, at: Date.now() }; prune();
      return r;
    }, function (e) {
      if (inflight[key] && inflight[key].p === p) delete inflight[key];
      throw e;
    });
    inflight[key] = { p: p, trace: trace };
    return p;
  };

  D.hasAvplay = function () { return !!(window.webapis && window.webapis.avplay); };
  D.hasVideo = function () { var v = document.createElement('video'); return !!(v && v.canPlayType); };
})();
