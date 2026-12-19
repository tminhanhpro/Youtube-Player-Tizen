/* Tim kiem / playlist / kenh cua YouTube qua API noi bo (InnerTube) - thay NewPipe Extractor + YtScrape cua ban Android. */
(function () {
  'use strict';
  var K = window.K;

  var CLIENT_VER = '2.20260805.01.00';
  var API = 'https://www.youtube.com/youtubei/v1/';
  /* "params" cua tab Video trong trang kenh */
  var CH_VIDEOS_PARAMS = 'EgZ2aWRlb3PyBgQKAjoA';

  function ctx() {
    return { client: { clientName: 'WEB', clientVersion: CLIENT_VER, hl: 'vi', gl: 'VN' } };
  }

  var relayFirst = false;   // TV bi chan POST truc tiep -> lan sau di thang qua relay
  function post(endpoint, extra) {
    var body = { context: ctx() };
    for (var k in extra) body[k] = extra[k];
    var bodyStr = JSON.stringify(body);
    function parse(r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      try { return JSON.parse(r.text); } catch (e) { throw new Error('Phan hoi khong hop le'); }
    }
    function viaDirect() {
      return K.http('POST', API + endpoint + '?prettyPrint=false', {
        headers: { 'Content-Type': 'application/json', 'X-YouTube-Client-Name': '1', 'X-YouTube-Client-Version': CLIENT_VER },
        body: bodyStr
      }).then(parse);
    }
    function viaRelay() {
      var rb = String(K.settings.relayUrl || '').replace(/\/+$/, '');
      return K.http('POST', rb + '/api/yt?e=' + endpoint, {
        headers: { Authorization: 'Bearer ' + K.settings.token, 'Content-Type': 'application/json' },
        body: bodyStr, timeout: 20000
      }).then(parse);
    }
    var hasRelay = !!(K.settings.relayUrl && K.settings.token);
    if (!hasRelay && K.Relays) return K.Relays.attempt(function (base) {
      return K.http('POST', base + '/api/yt?e=' + endpoint, { headers: { Authorization: 'Bearer streamtube-tv-builtin-token', 'Content-Type': 'application/json' }, body: bodyStr, timeout: 20000 });
    }).then(parse).then(function (j) { K.ytDiag = ''; return j; }, function (e2) {
      return viaDirect().then(function (j) { K.ytDiag = ''; return j; }, function (e1) { K.ytDiag = 'relay: ' + e2.message + ' | TV: ' + e1.message; throw e1; });
    });
    if (!hasRelay) return viaDirect().then(function (j) { K.ytDiag = ''; return j; }, function (e) { K.ytDiag = 'TV: ' + e.message + ' (chua noi relay)'; throw e; });
    if (relayFirst) return viaRelay().then(function (j) { K.ytDiag = ''; return j; }, function (e2) {
      return viaDirect().then(function (j) { K.ytDiag = ''; return j; }, function (e1) { K.ytDiag = 'relay: ' + e2.message + ' | TV: ' + e1.message; throw e1; });
    });
    return viaDirect().then(function (j) { K.ytDiag = ''; return j; }, function (e1) {
      return viaRelay().then(function (j) { relayFirst = true; K.ytDiag = ''; return j; }, function (e2) { K.ytDiag = 'TV: ' + e1.message + ' | relay: ' + e2.message; throw e2; });
    });
  }

  /* ---------------------------------------------------------------- doc JSON */

  function textOf(o) {
    if (!o) return '';
    if (typeof o === 'string') return o;
    if (o.simpleText) return o.simpleText;
    if (o.runs && o.runs.length) return o.runs.map(function (r) { return r.text || ''; }).join('');
    if (o.content) return o.content;
    return '';
  }

  function parseDur(t) {
    if (!t) return -1;
    var total = 0, parts = String(t).split(':');
    for (var i = 0; i < parts.length; i++) {
      var n = parseInt(parts[i].trim(), 10);
      if (isNaN(n)) return -1;
      total = total * 60 + n;
    }
    return total;
  }

  var DUR_RE = /^\d+(:\d{1,2})+$/;

  /** Tim sau trong doi tuong: chuoi thoi luong dang 12:34 (nhan tren anh bia). */
  function findDurText(o, depth) {
    if (!o || typeof o !== 'object' || depth > 8) return '';
    if (typeof o.text === 'string' && DUR_RE.test(o.text.trim())) return o.text.trim();
    if (o.text && typeof o.text === 'object') {
      var t = textOf(o.text);
      if (DUR_RE.test(t.trim())) return t.trim();
    }
    for (var k in o) {
      var v = o[k];
      if (v && typeof v === 'object') {
        var r = findDurText(v, depth + 1);
        if (r) return r;
      }
    }
    return '';
  }

  function lastThumb(arr) {
    if (!arr || !arr.length) return '';
    var u = (arr[arr.length - 1] || {}).url || '';
    if (u.indexOf('//') === 0) u = 'https:' + u;
    return u;
  }

  function isLive(v) {
    var b = v.badges || [];
    for (var i = 0; i < b.length; i++) {
      var s = (b[i].metadataBadgeRenderer || {}).style || '';
      if (s.indexOf('LIVE') >= 0) return true;
    }
    if (v.upcomingEventData) return true;
    var ov = v.thumbnailOverlays || [];
    for (var j = 0; j < ov.length; j++) {
      var st = (ov[j].thumbnailOverlayTimeStatusRenderer || {}).style || '';
      if (st === 'LIVE' || st === 'UPCOMING') return true;
    }
    return false;
  }

  function isUpcoming(v) {
    if (v.upcomingEventData) return true;
    var ov = v.thumbnailOverlays || [];
    for (var j = 0; j < ov.length; j++) {
      if (((ov[j].thumbnailOverlayTimeStatusRenderer || {}).style || '') === 'UPCOMING') return true;
    }
    return false;
  }

  function runsText(x) { return textOf(x).replace(/\s+/g, ' ').trim(); }

  /** Nhan, avatar, mo ta, luot xem... nhu trang ket qua tim kiem cua youtube.com */
  function extras(v) {
    var o = { views: '', ago: '', desc: '', avatar: '', badges: [], live: false, verified: false };
    o.views = textOf(v.shortViewCountText) || textOf(v.viewCountText);
    o.ago = textOf(v.publishedTimeText);
    try { o.desc = runsText(v.detailedMetadataSnippets[0].snippetText); } catch (e) { o.desc = ''; }
    if (!o.desc && v.descriptionSnippet) o.desc = runsText(v.descriptionSnippet);
    try { o.avatar = lastThumb([v.channelThumbnailSupportedRenderers.channelThumbnailWithLinkRenderer.thumbnail.thumbnails[0]]); } catch (e2) { o.avatar = ''; }
    var b = v.badges || [];
    for (var i = 0; i < b.length; i++) {
      var m = b[i].metadataBadgeRenderer || {};
      if ((m.style || '').indexOf('LIVE') >= 0) o.live = true;
      else if (m.label && o.badges.length < 3) o.badges.push(m.label);
    }
    var ob = v.ownerBadges || [];
    for (var k = 0; k < ob.length; k++) { if (((ob[k].metadataBadgeRenderer || {}).style || '').indexOf('VERIFIED') >= 0) o.verified = true; }
    return o;
  }

  function videoHit(v, o) {
    var id = v.videoId;
    if (!K.ID_RE.test(id || '')) return null;
    var dur = parseDur(textOf(v.lengthText));
    if (dur < 0 && v.lengthSeconds) dur = parseInt(v.lengthSeconds, 10);
    if (dur == null || isNaN(dur)) dur = -1;
    if (dur < 0) dur = parseDur(findDurText(v.thumbnailOverlays, 0));
    if (isUpcoming(v)) return null;
    var live = isLive(v);
    if (!live && dur >= 0 && dur <= 60) return null;            // shorts
    if (!live && dur < 0 && !o.allowUnknown) return null;
    var ch = textOf(v.ownerText) || textOf(v.shortBylineText) || textOf(v.longBylineText) || o.defChannel || '';
    var h = { videoId: id, title: textOf(v.title), channel: ch, durationSec: Math.max(0, dur), kind: 'video', thumb: '', count: 0 };
    var e = extras(v);
    for (var k in e) h[k] = e[k];
    if (live) { h.live = true; h.durationSec = 0; }
    return h;
  }

  /** NewPipe: badgeStyle LIVE trong thumbnailOverlayBadgeViewModel / thumbnailBottomOverlayViewModel (hoac icon LIVE). */
  function lockupLive(o) {
    var f = false;
    (function rec(x, d) {
      if (f || !x || typeof x !== 'object' || d > 12) return;
      if (x.badgeStyle === 'THUMBNAIL_OVERLAY_BADGE_STYLE_LIVE') { f = true; return; }
      if (x.clientResource && x.clientResource.imageName === 'LIVE') { f = true; return; }
      for (var k in x) if (x[k] && typeof x[k] === 'object') rec(x[k], d + 1);
    })(o, 0);
    return f;
  }

  function lockupHit(v, o) {
    var type = v.contentType, id = v.contentId;
    if (!id) {   /* NewPipe: contentId rong -> lay tu rendererContext (watchEndpoint) */
      try { var ep = v.rendererContext.commandContext.onTap.innertubeCommand.watchEndpoint; id = ep.videoId || ep.playlistId; } catch (e0) { id = ''; }
    }
    var md = (v.metadata || {}).lockupMetadataViewModel || {};
    var title = textOf(md.title);
    if (type === 'LOCKUP_CONTENT_TYPE_PLAYLIST' || type === 'LOCKUP_CONTENT_TYPE_ALBUM' || type === 'LOCKUP_CONTENT_TYPE_PODCAST') {
      if (!id || id.indexOf('RD') === 0 || !title) return null;
      var cnt = 0;
      var badge = findDurText2(v.contentImage);
      var m = /(\d[\d.,]*)/.exec(badge || '');
      if (m) cnt = parseInt(m[1].replace(/[.,]/g, ''), 10) || 0;
      var th = '';
      try {
        th = lastThumb(v.contentImage.collectionThumbnailViewModel.primaryThumbnail.thumbnailViewModel.image.sources);
      } catch (e) { th = ''; }
      return { videoId: id, title: title, channel: '', durationSec: 0, kind: 'playlist', thumb: th, count: cnt };
    }
    if (type === 'LOCKUP_CONTENT_TYPE_VIDEO') {
      if (!K.ID_RE.test(id || '')) return null;
      if (title === '[Private video]' || title === '[Deleted video]') return null;
      var live = lockupLive(v.contentImage);
      var dur = live ? -1 : parseDur(findDurText(v.contentImage, 0));
      if (!live && dur >= 0 && dur <= 60) return null;
      if (!live && dur < 0 && !o.allowUnknown) return null;
      var ch = '', views = '', ago = '', avatar = '';
      try {
        var rows = md.metadata.contentMetadataViewModel.metadataRows;
        /* NewPipe: hang 1 = kenh; hang 2 = luot xem + thoi gian (live: "N dang xem") */
        function rowTexts(row) { var a = [], ps = (row && row.metadataParts) || []; for (var q = 0; q < ps.length; q++) { var tx = textOf(ps[q].text); if (tx) a.push(tx); } return a; }
        if (rows.length >= 2) {
          var r0 = rowTexts(rows[0]), r1 = rowTexts(rows[1]);
          ch = r0[0] || ''; views = r1[0] || ''; ago = r1[1] || '';
        } else {
          var texts = rowTexts(rows[0]);
          if (texts.length >= 3) { ch = texts[0]; views = texts[1]; ago = texts[2]; }
          else if (texts.length === 2) { views = texts[0]; ago = texts[1]; }
          else if (texts.length === 1) ch = texts[0];
        }
      } catch (e) { ch = ''; }
      try { avatar = lastThumb(md.image.decoratedAvatarViewModel.avatar.avatarViewModel.image.sources); } catch (e3) { avatar = ''; }
      return { videoId: id, title: title, channel: ch || o.defChannel || '', durationSec: Math.max(0, dur), kind: 'video', thumb: '', count: 0,
        views: views, ago: ago, desc: '', avatar: avatar, badges: [], live: live, verified: false };
    }
    return null;
  }

  /** Nhan dang so luong video tren thumbnail playlist (vd "12 video"). */
  function findDurText2(o) {
    var found = '';
    (function rec(x, d) {
      if (found || !x || typeof x !== 'object' || d > 10) return;
      if (typeof x.text === 'string' && /\d/.test(x.text) && /video/i.test(x.text)) { found = x.text; return; }
      for (var k in x) if (x[k] && typeof x[k] === 'object') rec(x[k], d + 1);
    })(o, 0);
    return found;
  }

  /** Duyet JSON YouTube: gom video + playlist (nhu trang tim kiem) va the "tai tiep" (continuation). */
  function walk(o, out, seen, st, opt) {
    if (!o || typeof o !== 'object') return;
    if (o instanceof Array) {
      for (var i = 0; i < o.length; i++) walk(o[i], out, seen, st, opt);
      return;
    }
    for (var k in o) {
      var v = o[k];
      if (!v || typeof v !== 'object') continue;
      if (k === 'videoRenderer' || k === 'gridVideoRenderer' || k === 'compactVideoRenderer') {
        var h = videoHit(v, opt);
        if (h && !seen[h.videoId]) { seen[h.videoId] = 1; out.push(h); }
      } else if (k === 'playlistVideoRenderer') {
        if (v.isPlayable === false) continue;
        var h2 = videoHit(v, { allowUnknown: true, defChannel: opt.defChannel });
        if (h2 && !seen[h2.videoId]) { seen[h2.videoId] = 1; out.push(h2); }
      } else if (k === 'playlistRenderer' || k === 'gridPlaylistRenderer') {
        var pid = v.playlistId;
        if (pid && pid.indexOf('RD') !== 0 && !seen[pid]) {
          seen[pid] = 1;
          var cnt = parseInt(String(v.videoCount || textOf(v.videoCountShortText) || textOf(v.videoCountText) || '').replace(/\D/g, ''), 10) || 0;
          var th = '';
          try { th = lastThumb(v.thumbnails[0].thumbnails); } catch (e) { th = ''; }
          out.push({ videoId: pid, title: textOf(v.title), channel: textOf(v.shortBylineText), durationSec: 0, kind: 'playlist', thumb: th, count: cnt });
        }
      } else if (k === 'channelRenderer') {
        var cid = v.channelId;
        if (cid && !seen[cid] && opt.channels !== false) {
          seen[cid] = 1;
          var cth = '';
          try { cth = lastThumb(v.thumbnail.thumbnails); } catch (e) { cth = ''; }
          out.push({ videoId: cid, title: textOf(v.title), channel: textOf(v.subscriberCountText) || textOf(v.longBylineText), durationSec: 0, kind: 'channel',
            thumb: cth, count: 0, views: textOf(v.videoCountText), ago: '', desc: runsText(v.descriptionSnippet), avatar: cth, badges: [], live: false,
            verified: !!(v.ownerBadges && v.ownerBadges.length) });
        }
      } else if (k === 'lockupViewModel') {
        var lh = lockupHit(v, opt);
        if (lh && !seen[lh.videoId]) { seen[lh.videoId] = 1; out.push(lh); }
      } else if (k === 'continuationItemRenderer') {
        var t = null;
        try { t = v.continuationEndpoint.continuationCommand.token; } catch (e) { t = null; }
        if (t && !st.token) st.token = t;
      } else {
        walk(v, out, seen, st, opt);
      }
    }
  }

  function parseResp(root, seen, opt) {
    var out = [], st = { token: null };
    walk(root, out, seen, st, opt || {});
    return { list: out, next: st.token };
  }

  /* ---------------------------------------------------------------- nguon danh sach co phan trang */

  /** Moi nguon: fetch(token) -> Promise<{list,next}>. Dung chung cho tim kiem / playlist / kenh. */
  function Session(fetchFn) {
    this.created = Date.now();
    this.fetchFn = fetchFn;
    this.pages = [];
    this.done = false;
    this.next = null;
    this.started = false;
    this.seen = {};
    this.lock = Promise.resolve();
  }

  Session.prototype.page = function (n) {
    var s = this;
    var p = s.lock.then(function loop() {
      if (s.pages.length > n || s.done) return null;
      return s.fetchFn(s.started ? s.next : null, s).then(function (r) {
        s.started = true;
        s.next = r.next;
        if (!r.next) s.done = true;
        if (r.list.length === 0 && !s.done && (s.empties = (s.empties || 0) + 1) < 8) return loop();   // trang rong -> lay tiep, khong bat nguoi dung bam
        s.empties = 0;
        s.pages.push(r.list);
        return loop();
      });
    }).then(function () {
      return { list: s.pages[n] || [], hasMore: s.pages.length > n + 1 || !s.done };
    });
    s.lock = p.then(function () { }, function () { });
    return p;
  };

  var sessions = {};
  var sessionKeys = [];
  var titles = {};
  var MAX_SESSIONS = 30;

  function getSession(key, factory) {
    var s = sessions[key];
    if (!s || Date.now() - s.created > 5 * 60 * 1000) {
      s = sessions[key] = factory();
      var i = sessionKeys.indexOf(key); if (i >= 0) sessionKeys.splice(i, 1);
      sessionKeys.push(key);
      while (sessionKeys.length > MAX_SESSIONS) delete sessions[sessionKeys.shift()];
    }
    return s;
  }

  /* ---------------------------------------------------------------- nguon cu the */

  function htmlSearch(q, seen, sp) {
    var url = 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q) + '&hl=vi&gl=VN' + (sp ? '&sp=' + encodeURIComponent(encodeURIComponent(sp)) : '');
    return K.http('GET', url, { headers: { 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.6' } }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var html = r.text, key = 'ytInitialData = ', i = html.indexOf(key);
      if (i < 0) { key = 'ytInitialData"] = '; i = html.indexOf(key); }
      if (i < 0) throw new Error('ytInitialData not found');
      var start = i + key.length, end = html.indexOf(';</script>', start);
      if (end < 0) throw new Error('bad page');
      return parseResp(JSON.parse(html.substring(start, end)), seen, {});
    });
  }

  /* Khi het trang cua cach sap xep mac dinh, noi tiep sang cac cach sap xep khac (luot xem, ngay dang, danh gia)
   * va bo qua bai da co -> cuon gan nhu vo han. Token gia '@stage:N' danh dau buoc chuyen. */
  /* Tim theo "lan" (lane): moi trang ket qua ghep 1 lan VIDEO (video thuong + MV) voi 1 lan KHAC (playlist / tat ca),
   * nen luon co ca MV lan playlist. Het lan nao thi bo lan do; het tat ca -> them lan tu khoa mo rong (gan nhu vo han). */
  var VID = 'EgIQAQ==', PLS = 'EgIQAw==';
  /* Het ket qua mac dinh -> doc tiep CUNG tu khoa nhung sap xep khac (luot xem / ngay dang / danh gia), video va playlist. Khong them tu khoa. */
  var XV = ['CAMSAhAB', 'CAISAhAB', 'CAESAhAB'], XO = ['CAMSAhAD', 'CAISAhAD', 'CAESAhAD'];

  function mkLane(sfx, p) { return { sfx: sfx, p: p, tok: null, started: false, done: false }; }

  function searchSource(q) {
    var kara = /karaoke/i.test(q);
    return new Session(function (token, s) {
      if (!s.vl) {
        s.vl = [mkLane('', VID)];
        s.ol = [mkLane('', PLS), mkLane('', null)];
        s.vi = 0; s.oi = 0; s.xi = 0;
      }
      function pick(group, key) {
        for (var i = 0; i < group.length; i++) {
          var l = group[(s[key] + i) % group.length];
          if (!l.done) { s[key] = (s[key] + i + 1) % group.length; return l; }
        }
        return null;
      }
      function more() { return s.vl.some(function (l) { return !l.done; }) || s.ol.some(function (l) { return !l.done; }) || s.xi < XV.length; }
      function addExtra() {
        if (s.xi >= XV.length) return false;
        s.vl.push(mkLane('', XV[s.xi])); s.ol.push(mkLane('', XO[s.xi]));
        s.xi++;
        return true;
      }
      function fetchLane(l) {
        var qq = q + l.sfx, cont = l.started && l.tok;
        var req = cont ? { continuation: l.tok } : { query: qq };
        if (!cont && l.p) req.params = l.p;
        function ok(r) { l.started = true; l.tok = r.next; if (!r.next) l.done = true; return r.list; }
        function bad() { l.done = true; return []; }
        return post('search', req).then(function (j) {
          var r = parseResp(j, s.seen, {});
          if (!cont && r.list.length === 0) return htmlSearch(qq, s.seen, l.p).then(ok, bad);
          return ok(r);
        }, function () {
          if (!cont) return htmlSearch(qq, s.seen, l.p).then(ok, bad);
          return bad();
        });
      }
      var lanes = [pick(s.vl, 'vi'), pick(s.ol, 'oi')].filter(Boolean);
      if (!lanes.length && addExtra()) lanes = [pick(s.vl, 'vi'), pick(s.ol, 'oi')].filter(Boolean);
      if (!lanes.length) return { list: [], next: null };
      return Promise.all(lanes.map(fetchLane)).then(function (res) {
        var out = [];
        var m = Math.max(res[0].length, res[1] ? res[1].length : 0);
        for (var i = 0; i < m; i++) res.forEach(function (r) { if (i < r.length) out.push(r[i]); });   // xen ke video / playlist
        return { list: out, next: more() ? 'lane' : null };
      });
    });
  }

  /* Du phong GET trang HTML: POST InnerTube hay bi YouTube chan 403 (ca tu TV lan tu relay Vercel) trong khi GET van chay.
   * Trang dau lay duoc ~30-100 muc; trang tiep theo can POST, neu POST van bi chan thi danh sach dung o day. */
  function htmlData(url) {
    return K.http('GET', url, { headers: { 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.6' }, timeout: 20000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var html = r.text, key = 'ytInitialData = ', i = html.indexOf(key);
      if (i < 0) { key = 'ytInitialData"] = '; i = html.indexOf(key); }
      if (i < 0) throw new Error('ytInitialData not found');
      var start = i + key.length, end = html.indexOf(';</script>', start);
      if (end < 0) throw new Error('bad page');
      return JSON.parse(html.substring(start, end));
    });
  }
  function htmlPlaylist(id) { return htmlData('https://www.youtube.com/playlist?list=' + encodeURIComponent(id) + '&hl=vi&gl=VN'); }
  function htmlChannelPls(id) { return htmlData('https://www.youtube.com/channel/' + encodeURIComponent(id) + '/playlists?hl=vi&gl=VN'); }
  var CH_PLS_PARAMS = 'EglwbGF5bGlzdHPyBgQKAkIA';
  function onlyPls(r) { r.list = r.list.filter(function (h) { return h.kind === 'playlist'; }); return r; }

  /** Chi tim PLAYLIST theo ten (bo loc "Danh sach phat" cua YouTube). */
  function plSearchSource(q) {
    return new Session(function (token, s) {
      if (token != null) return post('search', { continuation: token }).then(function (j) { return onlyPls(parseResp(j, s.seen, {})); }, function () { return { list: [], next: null }; });
      return post('search', { query: q, params: PLS }).then(function (j) {
        var r = onlyPls(parseResp(j, s.seen, {}));
        if (!r.list.length) return htmlSearch(q, s.seen, PLS).then(onlyPls);
        return r;
      }, function () { return htmlSearch(q, s.seen, PLS).then(onlyPls); });
    });
  }
  /** Cac playlist cua 1 kenh (tab Danh sach phat). id = ma kenh UC... */
  function chPlsSource(id) {
    return new Session(function (token, s) {
      if (token != null) return post('browse', { continuation: token }).then(function (j) { return onlyPls(parseResp(j, s.seen, {})); }, function () { return { list: [], next: null }; });
      /* Trang HTML chi co vai hang (moi hang ~10 playlist, khong co trang tiep) -> thieu nhieu.
       * Lay them luoi day du qua browse (co continuation), gop 2 nguon, token lay tu luoi. */
      var viaHtml = htmlChannelPls(id).then(function (j) { return onlyPls(parseResp(j, s.seen, {})); }, function () { return { list: [], next: null }; });
      return viaHtml.then(function (a) {
        return post('browse', { browseId: id, params: CH_PLS_PARAMS }).then(function (j) { return onlyPls(parseResp(j, s.seen, {})); }, function () { return { list: [], next: null }; }).then(function (b) {
          var list = a.list.concat(b.list);
          if (!list.length) throw new Error('empty');
          return { list: list, next: b.next || a.next };
        });
      });
    });
  }

  function htmlChannel(id) { return htmlData('https://www.youtube.com/channel/' + encodeURIComponent(id) + '/videos?hl=vi&gl=VN'); }

  /** Ma + ten kenh cua 1 video: doc tu trang xem video (GET), that bai thi moi thu POST 'next'. */
  function htmlVideoChannel(vid) {
    return K.http('GET', 'https://www.youtube.com/watch?v=' + encodeURIComponent(vid) + '&hl=vi&gl=VN', { headers: { 'Accept-Language': 'vi-VN,vi;q=0.9,en;q=0.6' }, timeout: 20000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var h = r.text, i = h.indexOf('"videoDetails"'); if (i < 0) i = 0;
      var seg = h.substring(i);
      var m = /"channelId":"(UC[A-Za-z0-9_-]{22})"/.exec(seg) || /"externalChannelId":"(UC[A-Za-z0-9_-]{22})"/.exec(h);
      if (!m) throw new Error('khong co kenh');
      var n = /"author":"((?:[^"\\]|\\.)*)"/.exec(seg) || /"ownerChannelName":"((?:[^"\\]|\\.)*)"/.exec(h), name = '';
      if (n) { try { name = JSON.parse('"' + n[1] + '"'); } catch (e) { name = n[1]; } }
      return { id: m[1], name: name };
    });
  }
  function findOwner(j) {
    var id = '', name = '';
    (function find(o, d) {
      if (id || !o || typeof o !== 'object' || d > 14) return;
      if (o.videoOwnerRenderer) {
        var vo = o.videoOwnerRenderer;
        try { id = vo.navigationEndpoint.browseEndpoint.browseId; } catch (e) { id = ''; }
        name = textOf(vo.title);
        if (id) return;
      }
      for (var k in o) if (o[k] && typeof o[k] === 'object') find(o[k], d + 1);
    })(j, 0);
    if (!id) throw new Error('không có kênh');
    return { id: id, name: name };
  }
  function channelOf(vid) {
    return htmlVideoChannel(vid).then(null, function () {
      return post('next', { videoId: vid }).then(findOwner);
    });
  }

  function playlistTitle(j) {
    var t = '';
    try { t = textOf(j.header.playlistHeaderRenderer.title); } catch (e) { t = ''; }
    if (!t) { try { t = j.metadata.playlistMetadataRenderer.title; } catch (e2) { t = ''; } }
    if (!t) { try { t = textOf(j.header.pageHeaderRenderer.pageTitle); } catch (e3) { t = ''; } }
    return t;
  }

  function playlistSource(q, id) {
    return new Session(function (token, s) {
      function finish(j, first) {
        if (first) { var t = playlistTitle(j); if (t) titles[q] = t; }
        var r = parseResp(j, s.seen, { allowUnknown: true });
        r.list = r.list.filter(function (h) { return h.kind === 'video'; });
        return r;
      }
      if (token != null) {
        // trang tiep theo: chi POST duoc. Neu bi chan thi ket thuc danh sach (da co video cua trang dau) thay vi bao loi.
        return post('browse', { continuation: token }).then(function (j) { return finish(j, false); },
          function () { return { list: [], next: null }; });
      }
      return htmlPlaylist(id).then(function (j) {
        var r = finish(j, true);
        if (r.list.length === 0) throw new Error('empty');
        return r;
      }).then(null, function (e1) {
        return post('browse', { browseId: 'VL' + id }).then(function (j) {
          var r = finish(j, true);
          if (r.list.length === 0) throw new Error('Playlist trong hoac rieng tu');
          return r;
        }, function (e2) {
          K.ytDiag = 'playlist: ' + (e1 && e1.message) + ' | ' + (e2 && e2.message);
          throw e2;
        });
      });
    });
  }

  /** "ch:<ma video>": lay kenh cua video do roi tai toan bo video cua kenh (tab Video). */
  function channelSource(q, vid) {
    var chInfo = null;
    return new Session(function (token, s) {
      var getInfo = chInfo ? Promise.resolve(chInfo) : /^UC[A-Za-z0-9_-]{22}$/.test(vid) ? Promise.resolve(chInfo = { id: vid, name: titles[q] || '' }) : channelOf(vid).then(function (info) {
        chInfo = info;
        if (info.name) titles[q] = info.name;
        return info;
      });
      return getInfo.then(function (info) {
        function finish(j, first) {
          if (first && !titles[q]) {
            try { titles[q] = j.metadata.channelMetadataRenderer.title || info.name; } catch (e) { titles[q] = info.name; }
          }
          var r = parseResp(j, s.seen, { allowUnknown: true, defChannel: titles[q] || info.name });
          r.list = r.list.filter(function (h) { return h.kind === 'video'; });
          return r;
        }
        if (token != null) {
          return post('browse', { continuation: token }).then(function (j) { return finish(j, false); },
            function () { return { list: [], next: null }; });
        }
        return htmlChannel(info.id).then(function (j) {
          var r = finish(j, true);
          if (r.list.length === 0) throw new Error('empty');
          return r;
        }).then(null, function (e1) {
          return post('browse', { browseId: info.id, params: CH_VIDEOS_PARAMS }).then(function (j) { return finish(j, true); }, function (e2) {
            K.ytDiag = 'kenh: ' + (e1 && e1.message) + ' | ' + (e2 && e2.message);
            throw e2;
          });
        });
      });
    });
  }

  /* ---------------------------------------------------------------- API cong khai */

  var Search = K.SearchService = {
    isSubQuery: function (q) { return q.indexOf('pl:') === 0 || q.indexOf('ch:') === 0; },

    /** Tu khoa dang "pl:<ma>" - hien ten playlist thay vi ma. */
    displayQuery: function (q) {
      if (q.indexOf('pl:') === 0) return titles[q] || 'Danh sách phát';
      if (q.indexOf('ch:') === 0) return 'Kênh: ' + (titles[q] || '…');
      return q;
    },

    setTitle: function (q, t) { titles[q] = t; },

    /** Tra ve Promise<{list, hasMore}>. Khong gioi han so trang: cuon toi dau tai toi do. */
    search: function (query, page, karaoke, withChannels) {
      var q = String(query || '').trim();
      var low = q.toLowerCase();
      if (!Search.isSubQuery(q) && karaoke && low.indexOf('karaoke') < 0 && low.indexOf('beat') < 0) q += ' karaoke';
      var s;
      try {
        s = getSession(q, function () {
          if (q.indexOf('pl:') === 0) {
            var id = q.substring(3);
            if (!K.PL_RE.test(id)) throw new Error('bad playlist id');
            return playlistSource(q, id);
          }
          if (q.indexOf('ch:') === 0) {
            var vid = q.substring(3);
            if (!K.PL_RE.test(vid)) throw new Error('bad video id');
            return channelSource(q, vid);
          }
          return searchSource(q);
        });
      } catch (e) { return Promise.reject(e); }
      return s.page(page).then(function (r) {
        r.list.forEach(function (h) { if (h.kind === 'playlist') titles['pl:' + h.videoId] = h.title; });
        if (!withChannels) return { list: r.list.filter(function (h) { return h.kind !== 'channel'; }), hasMore: r.hasMore };
        return r;
      });
    },

    /** Bai lien quan cua 1 video (YouTube "Tiep theo"/"Goi y"). Tra ve Promise<[hit video]>; co the rong. */
    related: function (videoId) {
      if (!K.ID_RE.test(videoId || '')) return Promise.resolve([]);
      return post('next', { videoId: videoId }).then(function (j) {
        var r = parseResp(j, {}, { channels: false });
        return r.list.filter(function (h) { return h.kind === 'video'; });
      });
    },

    /** Chi playlist theo ten. Tra ve Promise<{list, hasMore}>. */
    searchPlaylists: function (q, page) {
      q = String(q || '').trim();
      return getSession('plsearch:' + q, function () { return plSearchSource(q); }).page(page || 0);
    },
    /** Playlist cua kenh (ma UC...). Tra ve Promise<{list, hasMore}>. */
    channelPlaylists: function (chId, page) {
      if (!/^UC[A-Za-z0-9_-]{22}$/.test(chId || '')) return Promise.reject(new Error('bad channel'));
      return getSession('chpls:' + chId, function () { return chPlsSource(chId); }).page(page || 0);
    },

    /** Lay toi da [max] video cua mot playlist (de them ca danh sach vao hang doi). */
    playlistVideos: function (id, max) {
      var out = [];
      function step(p) {
        if (out.length >= max || p >= 60) return Promise.resolve(out);
        return Search.search('pl:' + id, p, false).then(function (r) {
          r.list.forEach(function (h) {
            if (h.kind === 'video' && !out.some(function (o) { return o.videoId === h.videoId; })) out.push(h);
          });
          if (!r.hasMore) return out;
          return step(p + 1);
        });
      }
      return step(0).then(function (l) { return l.length > max ? l.slice(0, max) : l; });
    }
  };

  /** Tieu de + kenh qua oEmbed (nhe, on dinh). */
  function oembed(id) {
    return K.http('GET', 'https://www.youtube.com/oembed?format=json&url=' +
      encodeURIComponent('https://www.youtube.com/watch?v=' + id)).then(function (r) {
      if (r.status < 200 || r.status >= 300) return null;
      var j = JSON.parse(r.text);
      return { title: j.title || '', channel: j.author_name || '', durationSec: 0 };
    }).catch(function () { return null; });
  }

  K.Resolver = {
    /** Title/channel/duration (dung cho "Dan link" va bai them chi bang ma). Tra ve null neu loi. */
    meta: function (id) {
      return post('player', { videoId: id, contentCheckOk: true, racyCheckOk: true }).then(function (j) {
        var d = j.videoDetails;
        if (d && d.title) {
          return { title: d.title, channel: d.author || '', durationSec: parseInt(d.lengthSeconds, 10) || 0 };
        }
        return oembed(id);
      }).catch(function () { return oembed(id); });
    },

    /** Ma kenh (UC...) cua video - de mo kenh tren dien thoai. */
    channelOf: function (id) { return channelOf(id).then(null, function () { return null; }); },
    channelUrl: function (id) {
      return channelOf(id).then(function (c) { return 'https://www.youtube.com/channel/' + c.id; }, function () { return null; });
    }
  };

  /* Cho kiem thu */
  K._yt = { parseResp: parseResp, textOf: textOf, parseDur: parseDur };
})();
