/* Stream Tube TV - port của src/api/*.rs sang JavaScript (tương thích Tizen 5 / Chromium 56+). */
(function (g) {
  'use strict';

  var WEB_VERSION = '2.20260805.01.00';
  var BASE = 'https://www.youtube.com/youtubei/v1';
  var cfg = { hl: 'vi', gl: 'VN', relay: '', sbServer: 'https://sponsor.ajay.app' };

  var AD = ['adSlotRenderer', 'inFeedAdLayoutRenderer', 'adSlotAndLayoutMetadata', 'promotedVideoRenderer',
    'compactPromotedVideoRenderer', 'promotedSparklesWebRenderer', 'promotedSparklesTextSearchRenderer',
    'searchPyvRenderer', 'bannerPromoRenderer', 'statementBannerRenderer', 'brandVideoShelfRenderer',
    'brandVideoSingletonRenderer', 'displayAdRenderer', 'actionCompanionAdRenderer'];

  // ───────────── HTTP ─────────────
  function wrap(url) { return cfg.relay ? cfg.relay + encodeURIComponent(url) : url; }

  function req(method, url, body, headers, timeout) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, wrap(url), true);
      x.timeout = timeout || 30000;
      if (headers) for (var k in headers) { try { x.setRequestHeader(k, headers[k]); } catch (e) {} }
      x.onload = function () { resolve({ status: x.status, text: x.responseText }); };
      x.onerror = function () { reject(new Error('Lỗi mạng: ' + url.slice(0, 60))); };
      x.ontimeout = function () { reject(new Error('Hết thời gian chờ')); };
      x.send(body || null);
    });
  }
  function getText(url) { return req('GET', url).then(function (r) { return r.text; }); }
  function getJson(url) { return req('GET', url).then(function (r) { return { status: r.status, json: safeJson(r.text) }; }); }
  function safeJson(t) { try { return JSON.parse(t); } catch (e) { return null; } }
  // Relay dựng sẵn (cùng relay của youtube-player-final29): TV bị YouTube chặn POST trực tiếp (403) nên search/browse/next đi vòng qua Vercel.
  // /api/yt chỉ kiểm tra độ dài mã (16-128 ký tự), không cần ghép QR.
  var RELAY_BASE = 'https://relay1-xi.vercel.app';
  var RELAY_TOKEN = 'streamtube-tv-builtin-token';
  var relayFirst = true, relayDiag = '';
  function reqRaw(method, url, body, headers, timeout) {
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      x.open(method, url, true);
      x.timeout = timeout || 20000;
      if (headers) for (var k in headers) { try { x.setRequestHeader(k, headers[k]); } catch (e) {} }
      x.onload = function () { resolve({ status: x.status, text: x.responseText }); };
      x.onerror = function () { reject(new Error('Lỗi mạng (relay)')); };
      x.ontimeout = function () { reject(new Error('Hết thời gian chờ (relay)')); };
      x.send(body || null);
    });
  }
  function postJson(url, body, headers) {
    var h = { 'Content-Type': 'application/json' };
    for (var k in (headers || {})) h[k] = headers[k];
    var str = JSON.stringify(body);
    function parse(r) {
      var j = safeJson(r.text);
      if (!j || (r.status >= 400 && !j.contents && !j.responseContext)) throw new Error('Phản hồi không hợp lệ (' + r.status + ')');
      return j;
    }
    function direct() { return req('POST', url, str, h).then(parse); }
    var m = /\/youtubei\/v1\/(search|browse|next)\?/.exec(url);
    if (!m || cfg.relay) return direct();
    function viaRelay() {
      var hd = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + RELAY_TOKEN };
      var R = g.K && g.K.Relays;     // 3 relay mac dinh: may nao het luot / loi thi tu doi may ke tiep (../js/relays.js)
      if (!R) return reqRaw('POST', RELAY_BASE + '/api/yt?e=' + m[1], str, hd).then(parse);
      return R.attempt(function (base) { return reqRaw('POST', base + '/api/yt?e=' + m[1], str, hd); }).then(parse);
    }
    if (relayFirst) return viaRelay().catch(function (e1) { return direct().catch(function (e2) { throw new Error(e1.message + ' | ' + e2.message); }); });
    return direct().catch(function () { return viaRelay(); });
  }

  // ───────────── SHA-256 (cho SponsorBlock / DeArrow) ─────────────
  function sha256hex(str) {
    var K = [], H = [], i, j;
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var primes = [], c = 2;
    while (primes.length < 64) { var ok = true; for (j = 0; j < primes.length; j++) if (c % primes[j] === 0) { ok = false; break; } if (ok) primes.push(c); c++; }
    for (i = 0; i < 64; i++) { K[i] = (Math.pow(primes[i], 1 / 3) * 4294967296) | 0; if (i < 8) H[i] = (Math.pow(primes[i], 1 / 2) * 4294967296) | 0; }
    var utf = unescape(encodeURIComponent(str)), bytes = [];
    for (i = 0; i < utf.length; i++) bytes.push(utf.charCodeAt(i));
    var bitLen = bytes.length * 8;
    bytes.push(0x80);
    while (bytes.length % 64 !== 56) bytes.push(0);
    for (i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 255);
    for (var o = 0; o < bytes.length; o += 64) {
      var w = [];
      for (i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
      for (i = 16; i < 64; i++) {
        var s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        var s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], cc = H[2], d = H[3], e = H[4], f = H[5], gg = H[6], h = H[7];
      for (i = 0; i < 64; i++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25), ch = (e & f) ^ (~e & gg);
        var t1 = (h + S1 + ch + K[i] + w[i]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22), mj = (a & b) ^ (a & cc) ^ (b & cc);
        var t2 = (S0 + mj) | 0;
        h = gg; gg = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0;
      H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + gg) | 0; H[7] = (H[7] + h) | 0;
    }
    var out = '';
    for (i = 0; i < 8; i++) { var hx = (H[i] >>> 0).toString(16); out += ('00000000' + hx).slice(-8); }
    return out;
  }
  function shaPrefix(id) { return sha256hex(id).slice(0, 4); }

  // ───────────── JSON helpers (json.rs) ─────────────
  function text(v) {
    if (v == null) return '';
    if (typeof v === 'string') return v;
    if (typeof v.simpleText === 'string') return v.simpleText;
    if (v.runs) return v.runs.map(function (r) { return r.text || ''; }).join('');
    if (typeof v.content === 'string') return v.content;
    return '';
  }
  function optText(v) { var t = text(v); return t ? t : null; }
  function pick(o, path) {
    var p = path.split('/'), cur = o;
    for (var i = 0; i < p.length; i++) { if (cur == null) return undefined; if (p[i] === '') continue; cur = cur[p[i]]; }
    return cur;
  }
  function findKey(o, key) {
    if (o == null || typeof o !== 'object') return null;
    if (o[key] !== undefined) return o[key];
    for (var k in o) { var r = findKey(o[k], key); if (r) return r; }
    return null;
  }
  function findAll(o, key, out) {
    if (o == null || typeof o !== 'object') return out;
    for (var k in o) {
      if (k === key) out.push(o[k]);
      findAll(o[k], key, out);
    }
    return out;
  }
  function bestThumb(t) {
    if (!t) return null;
    var a = t.thumbnails || t.sources;
    if (!a || !a.length) return null;
    var best = null;
    for (var i = 0; i < a.length; i++) { if ((a[i].width || 0) >= 320) { best = a[i]; break; } }
    best = best || a[a.length - 1];
    var u = best.url || '';
    return u.indexOf('//') === 0 ? 'https:' + u : u;
  }
  function parseDuration(s) {
    if (!s) return 0;
    var p = s.trim().split(':'), t = 0;
    for (var i = 0; i < p.length; i++) { var n = parseInt(p[i], 10); if (isNaN(n)) return 0; t = t * 60 + n; }
    return t;
  }
  function fmtDuration(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    function z(n) { return n < 10 ? '0' + n : '' + n; }
    return h ? h + ':' + z(m) + ':' + z(s) : m + ':' + z(s);
  }
  function defaultThumb(id) { return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'; }

  // ───────────── Innertube (innertube.rs) ─────────────
  function webContext() { return { client: { clientName: 'WEB', clientVersion: WEB_VERSION, hl: cfg.hl, gl: cfg.gl } }; }
  function call(endpoint, body) {
    body.context = webContext();
    return postJson(BASE + '/' + endpoint + '?prettyPrint=false', body, {
      'X-YouTube-Client-Name': '1', 'X-YouTube-Client-Version': WEB_VERSION
    });
  }

  function parseVideoRenderer(r) {
    if (!r.videoId) return null;
    var id = r.videoId;
    var owner = r.ownerText || r.longBylineText || r.shortBylineText;
    var dur = optText(r.lengthText);
    if (!dur) { var ov = findAll(r, 'thumbnailOverlayTimeStatusRenderer', []); if (ov[0]) dur = optText(ov[0].text); }
    var badges = JSON.stringify(r.badges || '');
    var live = badges.indexOf('LIVE_NOW') >= 0 || badges.indexOf('"LIVE"') >= 0 || (dur && dur.toLowerCase() === 'live');
    return {
      type: 'video', id: id,
      title: optText(r.title) || optText(r.headline) || '',
      channel: owner ? text(owner) : '',
      channelId: pick(owner, 'runs/0/navigationEndpoint/browseEndpoint/browseId') || null,
      thumb: bestThumb(r.thumbnail) || defaultThumb(id),
      duration: dur || '', secs: parseDuration(dur),
      views: optText(r.shortViewCountText) || optText(r.viewCountText) || '',
      published: optText(r.publishedTimeText) || '',
      live: !!live, short: !!pick(r, 'navigationEndpoint/reelWatchEndpoint')
    };
  }
  function parseReel(r) {
    if (!r.videoId) return null;
    return { type: 'video', id: r.videoId, title: optText(r.headline) || '', channel: '', thumb: bestThumb(r.thumbnail) || defaultThumb(r.videoId),
      duration: '', secs: 0, views: optText(r.viewCountText) || '', published: '', live: false, short: true };
  }
  function parseShortsLockup(l) {
    var id = pick(l, 'onTap/innertubeCommand/reelWatchEndpoint/videoId') || pick(l, 'inlinePlayerData/onVisible/innertubeCommand/watchEndpoint/videoId');
    if (!id) return null;
    return { type: 'video', id: id, title: pick(l, 'overlayMetadata/primaryText/content') || '', channel: '',
      thumb: bestThumb(pick(l, 'thumbnail')) || defaultThumb(id), duration: '', secs: 0,
      views: pick(l, 'overlayMetadata/secondaryText/content') || '', published: '', live: false, short: true };
  }
  function parseLockup(l) {
    var id = l.contentId, ct = l.contentType || '';
    var meta = pick(l, 'metadata/lockupMetadataViewModel');
    if (!id || !meta) return null;
    var title = pick(meta, 'title/content') || '';
    var tvm = pick(l, 'contentImage/thumbnailViewModel') || pick(l, 'contentImage/collectionThumbnailViewModel/primaryThumbnail/thumbnailViewModel');
    var thumb = tvm ? bestThumb(tvm.image) : null;
    var badges = [];
    if (tvm) findAll(tvm, 'thumbnailBadgeViewModel', []).forEach(function (b) { if (b.text) badges.push(b.text); });
    var channel = '', channelId = null, views = '', published = '';
    var rows = pick(meta, 'metadata/contentMetadataViewModel/metadataRows') || [];
    rows.forEach(function (row) {
      (row.metadataParts || []).forEach(function (part) {
        var tx = pick(part, 'text/content'); if (!tx) return;
        var br = findKey(part, 'browseEndpoint'); var bid = br && br.browseId;
        var low = tx.toLowerCase();
        if (bid && bid.indexOf('UC') === 0) { channel = tx; channelId = bid; }
        else if (/view|watching|waiting|lượt xem|người xem/.test(low)) views = tx;
        else if (/ago|streamed|premiere|scheduled|trước/.test(low)) published = tx;
      });
    });
    if (ct.indexOf('VIDEO') >= 0 || ct === 'LOCKUP_CONTENT_TYPE_VIDEO') {
      var dur = '';
      for (var i = 0; i < badges.length; i++) if (/^\d+:\d+/.test(badges[i])) dur = badges[i];
      return { type: 'video', id: id, title: title, channel: channel, channelId: channelId, thumb: thumb || defaultThumb(id),
        duration: dur, secs: parseDuration(dur), views: views, published: published, live: badges.join(' ').toLowerCase().indexOf('live') >= 0, short: false };
    }
    if (ct.indexOf('PLAYLIST') >= 0 || ct.indexOf('PODCAST') >= 0) {
      return { type: 'playlist', id: id, title: title, channel: channel, thumb: thumb || '', count: badges.join(' ') };
    }
    return null;
  }
  function parseChannelRenderer(c) {
    if (!c.channelId) return null;
    return { type: 'channel', id: c.channelId, title: optText(c.title) || '', thumb: bestThumb(c.thumbnail) || '',
      subs: optText(c.videoCountText) || optText(c.subscriberCountText) || '' };
  }
  function parseTile(t) {
    var id = pick(t, 'onSelectCommand/watchEndpoint/videoId') || t.contentId; if (!id) return null;
    return { type: 'video', id: id, title: pick(t, 'metadata/tileMetadataRenderer/title/simpleText') || '', channel: '',
      thumb: defaultThumb(id), duration: '', secs: 0, views: '', published: '', live: false, short: false };
  }

  function walk(v, page) {
    if (v == null || typeof v !== 'object') return;
    if (Array.isArray(v)) { for (var i = 0; i < v.length; i++) walk(v[i], page); return; }
    for (var k in v) {
      if (AD.indexOf(k) >= 0) continue;
      var c = v[k], it = null;
      switch (k) {
        case 'videoRenderer': case 'compactVideoRenderer': case 'gridVideoRenderer':
        case 'playlistVideoRenderer': case 'playlistPanelVideoRenderer': case 'videoWithContextRenderer':
          it = parseVideoRenderer(c); break;
        case 'reelItemRenderer': it = parseReel(c); break;
        case 'shortsLockupViewModel': it = parseShortsLockup(c); break;
        case 'tileRenderer': it = parseTile(c); break;
        case 'lockupViewModel': it = parseLockup(c); break;
        case 'channelRenderer': case 'gridChannelRenderer': it = parseChannelRenderer(c); break;
        case 'nextContinuationData': if (c && c.continuation) page.continuation = c.continuation; break;
        case 'continuationCommand': if (c && c.token) page.continuation = c.token; break;
      }
      if (it) { if (!page.seen[it.type + it.id]) { page.seen[it.type + it.id] = 1; page.items.push(it); } continue; }
      if (c && typeof c === 'object' && k !== 'continuation') walk(c, page);
    }
  }
  function collect(r) { var p = { items: [], continuation: null, seen: {} }; walk(r, p); delete p.seen; return p; }

  // bộ lọc tìm kiếm: protobuf { 1: sort, 2: { 2: duration?, 1: type... } } - bản rút gọn cho TV
  var SEARCH_TYPE = { all: '', video: 'EgIQAQ==', channel: 'EgIQAg==', playlist: 'EgIQAw==', live: 'EgJAAQ==' };
  function search(q, kind) {
    var b = { query: q }; if (SEARCH_TYPE[kind || 'all']) b.params = SEARCH_TYPE[kind];
    return call('search', b).then(collect);
  }
  function continueSearch(tok) {
    return call('search', { continuation: tok }).then(function (r) {
      var p = collect(r);
      return p;
    });
  }
  function browse(id, params) { var b = { browseId: id }; if (params) b.params = params; return call('browse', b); }
  function browseContinue(tok) { return call('browse', { continuation: tok }).then(collect); }
  function explore(id) { return browse(id).then(collect); }
  function playlist(id) { return browse(id.indexOf('VL') === 0 ? id : 'VL' + id).then(function (r) {
    var p = collect(r); p.title = optText(pick(r, 'header/playlistHeaderRenderer/title')) || text(findKey(r, 'title')) || ''; return p; }); }

  function channel(id, tabParams) {
    return browse(id, tabParams || 'EgZ2aWRlb3PyBgQKAjoA').then(function (r) {
      var md = pick(r, 'metadata/channelMetadataRenderer') || {};
      var ph = pick(r, 'header/pageHeaderRenderer/content/pageHeaderViewModel');
      var p = collect(r);
      p.name = md.title || (ph && pick(ph, 'title/dynamicTextViewModel/text/content')) || '';
      p.avatar = bestThumb(md.avatar) || (ph && bestThumb(pick(ph, 'image/decoratedAvatarViewModel/avatar/avatarViewModel/image'))) || '';
      p.description = md.description || '';
      p.id = md.externalId || id;
      p.items = p.items.filter(function (x) { return x.type !== 'channel'; });
      return p;
    });
  }

  function suggestions(q) {
    var u = 'https://suggestqueries-clients6.youtube.com/complete/search?client=youtube&ds=yt&hl=' + cfg.hl + '&gl=' + cfg.gl + '&q=' + encodeURIComponent(q);
    return getText(u).then(function (t) {
      var s = t.indexOf('(') + 1, e = t.lastIndexOf(')');
      var v = safeJson(t.slice(s, e));
      if (!v || !v[1]) return [];
      return v[1].map(function (x) { return Array.isArray(x) ? x[0] : x; });
    }).catch(function () { return []; });
  }

  function shortsFeed(token, seed) {
    function seq(t) {
      return call('reel/reel_watch_sequence', { sequenceParams: t }).then(function (s) {
        var ids = [];
        (s.entries || []).forEach(function (e) { var id = pick(e, 'command/reelWatchEndpoint/videoId'); if (id && ids.indexOf(id) < 0) ids.push(id); });
        return { items: ids.map(shortItem), continuation: pick(s, 'continuationEndpoint/continuationCommand/token') || null };
      });
    }
    function shortItem(id) { return { type: 'video', id: id, title: '', channel: '', thumb: defaultThumb(id), duration: '', secs: 0, views: '', published: '', live: false, short: true }; }
    if (token) return seq(token);
    return call('reel/reel_item_watch', { params: 'CA8%3D', disablePlayerResponse: true, inputType: 'REEL_WATCH_INPUT_TYPE_SEEDLESS' }).then(function (r) {
      var t = r.sequenceContinuation; if (!t) throw new Error('Không có feed Shorts');
      var first = pick(r, 'replacementEndpoint/reelWatchEndpoint/videoId');
      if (first) return { items: [shortItem(first)], continuation: t };
      return seq(t);
    });
  }

  function watchNext(id, listId) {
    var b = { videoId: id, contentCheckOk: true, racyCheckOk: true }; if (listId) b.playlistId = listId;
    return call('next', b).then(function (r) {
      var res = pick(r, 'contents/twoColumnWatchNextResults') || {};
      var prim = findKey(res, 'videoPrimaryInfoRenderer') || {};
      var sec = findKey(res, 'videoSecondaryInfoRenderer') || {};
      var owner = pick(sec, 'owner/videoOwnerRenderer') || {};
      var related = collect(pick(res, 'secondaryResults') || {});
      var comments = null;
      var cont = findAll(r, 'itemSectionRenderer', []).filter(function (s) { return s.sectionIdentifier === 'comment-item-section'; })[0];
      if (cont) { var t = findKey(cont, 'token'); if (t) comments = t; }
      return {
        id: id, title: optText(prim.title) || '',
        views: text(pick(prim, 'viewCount/videoViewCountRenderer/viewCount')),
        date: optText(prim.dateText) || '',
        description: text(pick(sec, 'attributedDescription')) || text(pick(sec, 'description')),
        channel: { name: text(owner.title), id: pick(owner, 'navigationEndpoint/browseEndpoint/browseId') || '', avatar: bestThumb(owner.thumbnail), subs: optText(owner.subscriberCountText) || '' },
        related: related, commentsToken: comments
      };
    });
  }

  function comments(token) {
    return call('next', { continuation: token }).then(function (r) {
      var out = [], muts = pick(r, 'frameworkUpdates/entityBatchUpdate/mutations') || [];
      muts.forEach(function (m) {
        var c = pick(m, 'payload/commentEntityPayload');
        if (c) out.push({ author: pick(c, 'author/displayName') || '', text: pick(c, 'properties/content/content') || '',
          likes: pick(c, 'toolbar/likeCountNotliked') || '', when: pick(c, 'properties/publishedTime') || '' });
      });
      var cont = findAll(r, 'continuationItemRenderer', []).map(function (c) { return findKey(c, 'token'); }).filter(Boolean).pop() || null;
      return { items: out, continuation: cont };
    });
  }

  function parseUrl(input) {
    var m = /(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/|\/live\/)([A-Za-z0-9_-]{11})/.exec(input);
    if (m) return { type: 'video', id: m[1] };
    if (/^[A-Za-z0-9_-]{11}$/.test(input.trim())) return { type: 'video', id: input.trim() };
    m = /[?&]list=([A-Za-z0-9_-]+)/.exec(input); if (m) return { type: 'playlist', id: m[1] };
    m = /\/channel\/(UC[A-Za-z0-9_-]+)/.exec(input); if (m) return { type: 'channel', id: m[1] };
    m = /youtube\.com\/(@[^\/?#\s]+)/i.exec(input) || /^\s*(@[^\/?#\s]{2,})\s*$/.exec(input);
    if (m) { var hd = m[1]; try { hd = decodeURIComponent(hd); } catch (e) { } return { type: 'handle', handle: hd }; }
    return null;
  }

  /** @tên-kênh -> mã kênh UC... : đọc trang kênh (GET), không được thì tìm kênh qua relay. Kết quả chắc chắn được nhớ lại. */
  function resolveHandle(handle) {
    var h = handle.charAt(0) === '@' ? handle : '@' + handle, key = h.toLowerCase(), cache = {};
    try { cache = JSON.parse(localStorage.getItem('st.handles') || '{}') || {}; } catch (e) { cache = {}; }
    if (cache[key]) return Promise.resolve(cache[key]);
    function save(id) { cache[key] = id; try { localStorage.setItem('st.handles', JSON.stringify(cache)); } catch (e) { } return id; }
    return getText('https://www.youtube.com/' + encodeURI(h)).then(function (t) {
      var m = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/.exec(t) || /"externalId":"(UC[\w-]{22})"/.exec(t) || /"channelId":"(UC[\w-]{22})"/.exec(t) || /channel_id=(UC[\w-]{22})/.exec(t);
      if (!m) throw new Error('khong doc duoc trang kenh');
      return save(m[1]);
    }).catch(function () {
      return search(h, 'channel').then(function (p) {
        var ch = p.items.filter(function (x) { return x.type === 'channel'; });
        var exact = ch.filter(function (x) { return (x.subs || '').toLowerCase().indexOf(key) >= 0; })[0];
        if (exact) return save(exact.id);
        if (ch[0]) return ch[0].id;
        throw new Error('Không tìm thấy kênh ' + h);
      });
    });
  }

  // ───────────── Streams (streams.rs: visionOS -> iOS, lấy HLS) ─────────────
  var VISION = { name: 'visionOS', id: '101', version: '1.02', visitor: true,
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 15_7_3) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
    client: { clientName: 'VISIONOS', clientVersion: '1.02', deviceMake: 'Apple', deviceModel: 'RealityDevice17,1', osName: 'visionOS', osVersion: '26.5.23O471' } };
  var IOS = { name: 'iOS', id: '5', version: '20.10.4', visitor: false,
    ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_2 like Mac OS X;)',
    client: { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.2.22D82' } };

  var visitorCache = null;
  function visitorData() {
    if (visitorCache && Date.now() - visitorCache.t < 6 * 3600 * 1000) return Promise.resolve(visitorCache.v);
    return postJson(BASE + '/visitor_id?prettyPrint=false', { context: { client: { clientName: 'WEB', clientVersion: WEB_VERSION, hl: 'en', gl: 'US' } } })
      .then(function (r) { var v = pick(r, 'responseContext/visitorData') || ''; visitorCache = { v: v, t: Date.now() }; return v; })
      .catch(function () { return ''; });
  }

  function playerCall(videoId, c, vd) {
    var client = {}; for (var k in c.client) client[k] = c.client[k];
    client.userAgent = c.ua; client.hl = cfg.hl; client.gl = cfg.gl;
    if (vd) client.visitorData = vd;
    var headers = { 'X-YouTube-Client-Name': c.id, 'X-YouTube-Client-Version': c.version };
    if (vd) headers['X-Goog-Visitor-Id'] = vd;
    return postJson(BASE + '/player?prettyPrint=false', { videoId: videoId, contentCheckOk: true, racyCheckOk: true, context: { client: client } }, headers)
      .then(function (r) {
        var st = pick(r, 'playabilityStatus/status');
        if (st && st !== 'OK' && st !== 'LIVE_STREAM_OFFLINE') {
          var reason = pick(r, 'playabilityStatus/reason') || st;
          throw new Error(c.name + ': ' + reason);
        }
        return r;
      });
  }

  function parseMaster(masterText) {
    var lines = masterText.split(/\r?\n/), variants = [], audio = [], i;
    function attr(l, k) {
      var m = new RegExp('(?:^|[,:])' + k + '=("([^"]*)"|[^,]*)').exec(l);
      return m ? (m[2] !== undefined ? m[2] : m[1]) : null;
    }
    for (i = 0; i < lines.length; i++) {
      var l = lines[i];
      if (l.indexOf('#EXT-X-MEDIA') === 0 && l.indexOf('TYPE=AUDIO') >= 0) audio.push({ line: l, name: attr(l, 'NAME') || '', lang: attr(l, 'LANGUAGE') || '' });
      else if (l.indexOf('#EXT-X-STREAM-INF') === 0) {
        var res = (attr(l, 'RESOLUTION') || '0x0').split('x');
        variants.push({ line: l, url: lines[i + 1], w: +res[0], h: +res[1], fps: Math.round(parseFloat(attr(l, 'FRAME-RATE') || '0')),
          bw: +(attr(l, 'BANDWIDTH') || 0), codecs: attr(l, 'CODECS') || '' });
      }
    }
    // mỗi độ phân giải/fps giữ 1 biến thể, ưu tiên SDR và bitrate cao
    var best = {};
    variants.forEach(function (v) {
      var key = Math.min(v.w, v.h) + 'p' + (v.fps > 30 ? v.fps : '');
      v.label = key;
      var hdr = /vp09\.02|av01\.0\.\d+M\.10|dvh1|hvc1\.2/.test(v.codecs);
      var score = (hdr ? 0 : 1e12) + v.bw;
      if (!best[key] || score > best[key].score) { v.score = score; best[key] = v; }
    });
    var list = Object.keys(best).map(function (k) { return best[k]; }).filter(function (v) { return v.h > 0; }).sort(function (a, b) { return b.h - a.h || b.fps - a.fps; });
    return { header: lines.filter(function (x) { return x.indexOf('#EXTM3U') === 0 || x.indexOf('#EXT-X-VERSION') === 0 || x.indexOf('#EXT-X-INDEPENDENT-SEGMENTS') === 0; }),
      variants: list, all: variants, audio: audio };
  }

  function resolveWith(c, videoId) {
    return (c.visitor ? visitorData() : Promise.resolve('')).then(function (vd) { return playerCall(videoId, c, vd); }).then(function (r) {
      var hls = pick(r, 'streamingData/hlsManifestUrl');
      if (!hls) throw new Error(c.name + ': không có HLS');
      var vdet = r.videoDetails || {};
      var info = {
        id: videoId, title: vdet.title || '', author: vdet.author || '', channelId: vdet.channelId || '',
        length: parseInt(vdet.lengthSeconds || '0', 10), isLive: !!vdet.isLive, description: vdet.shortDescription || '',
        hls: hls, source: c.name, captions: [], storyboard: null
      };
      (pick(r, 'captions/playerCaptionsTracklistRenderer/captionTracks') || []).forEach(function (t) {
        if (!t.baseUrl) return;
        info.captions.push({ lang: t.languageCode, name: text(t.name), auto: t.kind === 'asr', url: t.baseUrl.replace('&fmt=srv3', '') + '&fmt=vtt' });
      });
      return getText(hls).then(function (m) { info.master = m; info.parsed = parseMaster(m); return info; });
    });
  }

  var streamCache = {};
  function getStreams(videoId, preferIos) {
    var hit = streamCache[videoId];
    if (hit && !preferIos && Date.now() - hit.t < 3 * 3600 * 1000) return Promise.resolve(hit.v);
    var p = preferIos ? resolveWith(IOS, videoId).catch(function (e1) { return resolveWith(VISION, videoId); })
      : resolveWith(VISION, videoId).catch(function (e1) { return resolveWith(IOS, videoId).catch(function (e2) { throw new Error(e1.message + '\n' + e2.message); }); });
    return p.then(function (v) { streamCache[videoId] = { v: v, t: Date.now() }; return v; });
  }

  /** Tạo master playlist chỉ với 1 chất lượng (giữ nguyên các audio rendition). Trả về blob: URL. */
  function masterForQuality(info, variant) {
    var p = info.parsed, out = p.header.slice();
    p.audio.forEach(function (a) { out.push(a.line); });
    out.push(variant.line); out.push(variant.url);
    return URL.createObjectURL(new Blob([out.join('\n') + '\n'], { type: 'application/vnd.apple.mpegurl' }));
  }

  // ───────────── Dịch vụ phụ (services.rs) ─────────────
  var SB_CATS = [
    ['sponsor', 'Sponsor', '#00d400'], ['selfpromo', 'Tự quảng cáo', '#ffff00'], ['interaction', 'Nhắc tương tác', '#cc00ff'],
    ['intro', 'Intro', '#00ffff'], ['outro', 'Outro / Credits', '#0202ed'], ['preview', 'Preview / Recap', '#008fd6'],
    ['hook', 'Hook', '#395699'], ['music_offtopic', 'Ngoài nhạc', '#ff9900'], ['filler', 'Lan man', '#7300ff']
  ];
  function sponsorSegments(videoId, cats) {
    if (!cats || !cats.length) return Promise.resolve([]);
    var u = cfg.sbServer.replace(/\/$/, '') + '/api/skipSegments/' + shaPrefix(videoId) + '?categories=' +
      encodeURIComponent(JSON.stringify(cats)) + '&actionTypes=%5B%22skip%22,%22mute%22%5D';
    return getJson(u).then(function (r) {
      if (r.status !== 200 || !Array.isArray(r.json)) return [];
      var out = [];
      r.json.forEach(function (e) {
        if (e.videoID !== videoId) return;
        (e.segments || []).forEach(function (s) {
          out.push({ category: s.category, action: s.actionType || 'skip', start: s.segment[0], end: s.segment[1], uuid: s.UUID });
        });
      });
      out.sort(function (a, b) { return a.start - b.start; });
      return out;
    }).catch(function () { return []; });
  }

  var brandCache = {};
  function dearrow(videoId) {
    if (brandCache[videoId] !== undefined) return Promise.resolve(brandCache[videoId]);
    return getJson('https://sponsor.ajay.app/api/branding/' + shaPrefix(videoId)).then(function (r) {
      var e = r.json && r.json[videoId], res = null;
      if (e) {
        var t = (e.titles || []).filter(function (x) { return !x.original && (x.locked || (x.votes || 0) >= 0); })[0];
        var th = (e.thumbnails || []).filter(function (x) { return !x.original; })[0];
        res = { title: t ? t.title.replace(/>/g, '').trim() : null,
          thumb: th && th.timestamp != null ? 'https://dearrow-thumb.ajay.app/api/v1/getThumbnail?videoID=' + videoId + '&time=' + th.timestamp : null };
      }
      brandCache[videoId] = res; return res;
    }).catch(function () { brandCache[videoId] = null; return null; });
  }

  function ryd(videoId) {
    return getJson('https://returnyoutubedislikeapi.com/votes?videoId=' + videoId).then(function (r) {
      var v = r.json; if (!v || (!v.likes && !v.dislikes && !v.viewCount)) return null;
      return { likes: v.likes || 0, dislikes: v.dislikes || 0, rating: v.rating || 0 };
    }).catch(function () { return null; });
  }

  function channelRss(channelId) {
    return getText('https://www.youtube.com/feeds/videos.xml?channel_id=' + channelId).then(function (xml) {
      var doc = new DOMParser().parseFromString(xml, 'text/xml'), out = [];
      var author = (doc.querySelector('feed > author > name') || {}).textContent || '';
      var entries = doc.getElementsByTagName('entry');
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i], id = (e.getElementsByTagName('yt:videoId')[0] || {}).textContent;
        if (!id) continue;
        out.push({ type: 'video', id: id, title: (e.getElementsByTagName('title')[0] || {}).textContent || '', channel: author, channelId: channelId,
          thumb: 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg', duration: '', secs: 0, views: '', live: false, short: false,
          ts: Date.parse((e.getElementsByTagName('published')[0] || {}).textContent || '') || 0 });
      }
      return { name: author, items: out };
    });
  }

  function compact(n) {
    n = +n || 0;
    if (n >= 1e9) return (n / 1e9).toFixed(1).replace('.0', '') + 'B';
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace('.0', '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace('.0', '') + 'K';
    return '' + n;
  }

  var EXPLORE = [['Âm nhạc', 'UC-9-kyTW8ZkZNDHQJ6FgpwQ'], ['Game', 'UCOpNcN46UbXVtpKMrmU4Abg'], ['Tin tức', 'UCYfdidRxbB8Qhf0Nx7ioOYw'],
    ['Thể thao', 'UCEgdi0XIXXZ-qJOFPf4JSKw'], ['Trực tiếp', 'UC4R8DWoMoI7CAwX8_LjQHig'], ['Làm đẹp', 'UCrpQ4p1Ql_hG8rKXIKM1MOQ'], ['Học tập', 'UCtFRv9O2AHqOZjjynzrv-xg']];

  g.YT = {
    cfg: cfg, search: search, continueSearch: continueSearch, browseContinue: browseContinue, explore: explore, playlist: playlist,
    channel: channel, suggestions: suggestions, shortsFeed: shortsFeed, watchNext: watchNext, comments: comments, parseUrl: parseUrl,
    getStreams: getStreams, masterForQuality: masterForQuality, getText: getText, sponsorSegments: sponsorSegments, dearrow: dearrow, ryd: ryd,
    resolveHandle: resolveHandle, channelRss: channelRss, fmtDuration: fmtDuration, compact: compact, SB_CATS: SB_CATS, EXPLORE: EXPLORE, defaultThumb: defaultThumb, sha256hex: sha256hex
  };
})(window);
