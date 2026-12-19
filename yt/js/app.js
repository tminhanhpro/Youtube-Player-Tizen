/* Stream Tube TV - giao diện + trình phát cho Samsung Tizen (5.0+). Không dùng ?. ?? hay object spread. */
window.YP_MODE = 'youtube';
(function () {
  'use strict';

  // ───────────── Tiện ích ─────────────
  function $(id) { return document.getElementById(id); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
  function z(n) { return n < 10 ? '0' + n : '' + n; }

  var Store = {
    get: function (k, d) { try { var v = localStorage.getItem('st.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem('st.' + k, JSON.stringify(v)); } catch (e) {} }
  };
  var S = Store.get('settings', null) || {};
  var DEF = { region: 'VN', dearrowTitles: false, dearrowThumbs: false, sponsorblock: true, sbCats: ['sponsor', 'selfpromo', 'interaction', 'intro', 'outro'],
    ryd: true, quality: 'auto', speed: 1, autoplay: true, hideShorts: false, searchCols: 0, relay: '', history: true, backend: 'auto', playerUrl: '' };
  for (var dk in DEF) if (S[dk] === undefined) S[dk] = DEF[dk];
  try { S.history = !!window.K.settings.historyOn; } catch (e0) { }   // lịch sử xem: dùng chung 1 công tắc với chế độ MUSIC
  function saveS() { Store.set('settings', S); applyCfg(); }
  function applyCfg() { YT.cfg.gl = S.region; YT.cfg.hl = S.region === 'VN' ? 'vi' : 'en'; YT.cfg.relay = S.relay || ''; }
  applyCfg();

  var toastT;
  function toast(msg, ms) {
    var t = $('toast'); t.textContent = msg; t.className = ''; clearTimeout(toastT);
    toastT = setTimeout(function () { t.className = 'hidden'; }, ms || 2500);
  }

  // ───────────── Thư viện: DÙNG CHUNG với chế độ MUSIC, KARAOKE (../js): cùng tài khoản (profile), cùng Yêu thích / Kênh đăng ký / Lịch sử,
  // cùng mã khôi phục + đồng bộ. Đổi profile hay đồng bộ ở chế độ nào thì chế độ kia thấy ngay. ─────────────
  var K = window.K, KS = K.store, PF = K.Profiles, SY = K.Sync;
  function thumbOf(id) { return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'; }
  function durText(n) { n = Math.round(n || 0); if (n <= 0) return ''; var h = Math.floor(n / 3600), m = Math.floor(n % 3600 / 60), x = n % 60; return h ? h + ':' + z(m) + ':' + z(x) : m + ':' + z(x); }
  function vidOf(id, t, c, d) { return { type: 'video', id: id, title: t || '', channel: c || '', channelId: '', thumb: thumbOf(id), duration: durText(d), secs: d || 0, short: false }; }
  function posMap() { var m = KS.get('ytpos', {}); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; }
  var Lib = {
    _cur: null,
    resetCur: function () { Lib._cur = null; },
    hist: function (most) {
      var pm = posMap(), out = [];
      K.History.all().filter(function (e) { return e.n > 0; }).sort(function (a, b) { return most ? (b.n - a.n) || (b.l - a.l) : b.l - a.l; }).forEach(function (e) {
        var v = vidOf(e.id, e.t || ('YouTube · ' + e.id), e.c, e.d), p = pm[e.id];
        if (p) { v.pos = p.p || 0; v.len = p.l || 0; }
        v.t = e.l; out.push(v);
      });
      return out;
    },
    /** Ghi lịch sử xem (gọi lúc bắt đầu phát rồi mỗi 5 giây): bài tính là "đã nghe" khi xem đủ ~20 giây, y như chế độ MUSIC. */
    addHist: function (v, pos, len) {
      if (!S.history || !K.ID_RE.test(v.id || '')) return;
      var cur = Lib._cur, secs = v.secs || Math.round(len || 0);
      if (!cur || cur.id !== v.id) {
        cur = Lib._cur = { id: v.id, last: -1, item: { videoId: v.id, title: v.title || '', channel: v.channel || '', durationSec: secs, source: 'USER' } };
        K.History.noteStart(cur.item);
      } else {
        if (v.title) cur.item.title = v.title;
        if (v.channel) cur.item.channel = v.channel;
        if (secs) cur.item.durationSec = secs;
        K.History.touchMeta(cur.item);
      }
      pos = pos || 0;
      var dur = (len || 0) * 1000;
      if (cur.last >= 0 && pos > cur.last && pos - cur.last <= 12) for (var q = cur.last + 3; q < pos; q += 3) K.History.notePos(cur.item, q * 1000, dur);   // 5 giây/lần: chia nhỏ để tính đúng thời gian xem thật
      K.History.notePos(cur.item, pos * 1000, dur); cur.last = pos;
      if (len > 0) {
        var m = posMap(); m[v.id] = { p: Math.round(pos), l: Math.round(len), t: Date.now() };
        var ks = Object.keys(m);
        if (ks.length > 300) { ks.sort(function (a, b) { return m[a].t - m[b].t; }); for (var n = 0; n < ks.length - 300; n++) delete m[ks[n]]; }
        KS.set('ytpos', m);
      }
    },
    pos: function (id) { var p = posMap()[id]; return p ? { id: id, pos: p.p || 0, len: p.l || 0 } : null; },
    list: function (k) {
      if (k === 'fav') return K.Favs.load().map(function (o) { return vidOf(o.videoId, o.title, o.channel, o.durationSec); });
      var l = KS.get('ytlater', []); return Array.isArray(l) ? l : [];
    },
    has: function (k, id) { return Lib.list(k).some(function (x) { return x.id === id; }); },
    toggle: function (k, v) {
      var i = -1;
      if (k === 'fav') {
        var fl = K.Favs.load(); fl.forEach(function (x, n) { if (x.videoId === v.id) i = n; });
        if (i >= 0) fl.splice(i, 1); else fl.unshift({ videoId: v.id, title: v.title || '', channel: v.channel || '', durationSec: v.secs || 0, kind: 'video', thumb: '', count: 0 });
        K.Favs.save(fl); return i < 0;
      }
      var l = Lib.list(k); l.forEach(function (x, n) { if (x.id === v.id) i = n; });
      if (i >= 0) l.splice(i, 1); else l.unshift({ id: v.id, title: v.title, channel: v.channel, channelId: v.channelId, thumb: v.thumb, duration: v.duration, secs: v.secs, short: v.short, type: 'video' });
      KS.set('ytlater', l.slice(0, 300)); return i < 0;
    },
    subs: function () { return K.FavChans.load().map(function (o) { return { id: o.videoId, name: o.title, avatar: o.avatar || '' }; }); },
    isSub: function (id) { return Lib.subs().some(function (x) { return x.id === id; }); },
    toggleSub: function (c) {
      var l = K.FavChans.load(), i = -1; l.forEach(function (x, n) { if (x.videoId === c.id) i = n; });
      if (i >= 0) l.splice(i, 1); else l.unshift({ videoId: c.id, title: c.name || '', channel: '', avatar: c.avatar || '', thumb: c.avatar || '', kind: 'channel' });
      K.FavChans.save(l); return i < 0;
    },
    searches: function () { var l = KS.get('shist', []); return Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string' && x; }) : []; },
    addSearch: function (q) { var l = Lib.searches().filter(function (x) { return x !== q; }); l.unshift(q); KS.set('shist', l.slice(0, 30)); Habit.add(q); }
  };

  /** Lần đầu chạy bản mới: gộp dữ liệu cũ của chế độ YouTube (khóa st.*) vào tài khoản đang dùng, rồi thôi (dữ liệu cũ vẫn giữ nguyên). */
  function migrateOld() {
    try {
      if (localStorage.getItem('yp_yt_migrated')) return;
      var oFav = Store.get('fav', []), oSubs = Store.get('subs', []), oHist = Store.get('hist', []), oLater = Store.get('later', []), oSearch = Store.get('searches', []), seen = {}, add = false;
      var fl = K.Favs.load(); fl.forEach(function (x) { seen[x.videoId] = 1; });
      (oFav || []).forEach(function (v) { if (v && K.ID_RE.test(v.id || '') && !seen[v.id]) { seen[v.id] = 1; fl.push({ videoId: v.id, title: v.title || '', channel: v.channel || '', durationSec: v.secs || 0, kind: 'video', thumb: '', count: 0 }); add = true; } });
      if (add) K.Favs.save(fl);
      var cl = K.FavChans.load(), cs = {}, cadd = false; cl.forEach(function (x) { cs[x.videoId] = 1; });
      (oSubs || []).forEach(function (c) { if (c && c.id && !cs[c.id]) { cs[c.id] = 1; cl.push({ videoId: c.id, title: c.name || '', channel: '', avatar: c.avatar || '', thumb: c.avatar || '', kind: 'channel' }); cadd = true; } });
      if (cadd) K.FavChans.save(cl);
      var pm = posMap();
      K.History.importOld((oHist || []).map(function (h) { if (h && h.id && h.len > 0 && !pm[h.id]) pm[h.id] = { p: h.pos || 0, l: h.len, t: h.t || 0 }; return h && { id: h.id, t: h.title, c: h.channel, d: h.secs, l: h.t }; }));
      KS.set('ytpos', pm);
      var lt = Lib.list('later'), ls = {}; lt.forEach(function (x) { ls[x.id] = 1; });
      (oLater || []).forEach(function (v) { if (v && v.id && !ls[v.id]) { ls[v.id] = 1; lt.push(v); } });
      KS.set('ytlater', lt.slice(0, 300));
      var sh = Lib.searches(), ss = {}; sh.forEach(function (t) { ss[t] = 1; });
      (oSearch || []).forEach(function (t) { if (typeof t === 'string' && t && !ss[t]) { ss[t] = 1; sh.push(t); } });
      KS.set('shist', sh.slice(0, 30));
      localStorage.setItem('yp_yt_migrated', '1');
    } catch (e) { }
  }

  // ───────────── Chế độ ứng dụng (dùng chung khoá 'app_mode' với giao diện MUSIC, KARAOKE ở thư mục cha) ─────────────
  var AppMode = {
    set: function (m) { try { localStorage.setItem('app_mode', m === 'youtube' || m === 'stivi' ? m : 'music'); } catch (e) {} },
    go: function (m) { try { K.History.flush(); } catch (e) {} AppMode.set(m); window.location.href = '../index.html'; }
  };
  AppMode.set('youtube');   // đang ở giao diện YouTube -> lần mở sau vào lại đây

  // ───────────── Thói quen tìm kiếm (giống gợi ý thông minh của giao diện chính) ─────────────
  var Habit = (function () {
    var STOP = { cua: 1, va: 1, voi: 1, cho: 1, the: 1, mot: 1, nhung: 1, cac: 1 };
    function norm(x) { var t = String(x || '').toLowerCase(); try { t = t.normalize('NFD'); } catch (e) {} return t.replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd'); }
    function words(n) { return n.split(/[^a-z0-9]+/).filter(Boolean); }
    function slotNow() { return K.History.slotNow(); }
    var NAMES = ['buổi sáng', 'buổi trưa – chiều', 'buổi tối', 'đêm khuya'];
    function key(q) { return K.norm(q).trim(); }
    function add(q) {
      var k = key(q); if (!k) return;
      var cnt = KS.get('shcnt', {}) || {}, sl = KS.get('shslot', {}) || {};
      cnt[k] = (cnt[k] || 0) + 1;
      var a = sl[k] || [0, 0, 0, 0]; a[slotNow()]++; sl[k] = a;
      var ks = Object.keys(cnt);
      if (ks.length > 80) { ks.sort(function (x, y) { return cnt[x] - cnt[y]; }); for (var i = 0; i < ks.length - 80; i++) { delete cnt[ks[i]]; delete sl[ks[i]]; } }
      KS.set('shcnt', cnt); KS.set('shslot', sl);
    }
    function uniq(list, max) { var seen = {}, out = []; list.forEach(function (t) { var k = key(t); if (k && !seen[k] && out.length < max) { seen[k] = 1; out.push(t); } }); return out; }
    return {
      NAMES: NAMES, slotNow: slotNow, norm: norm, add: add,
      /** Cụm hay tìm vào đúng khung giờ này (>= 2 lần, >= 40% số lần tìm cụm đó). */
      slotTop: function (max) {
        var sl = KS.get('shslot', {}) || {}, s = slotNow();
        return Lib.searches().filter(function (t) { var a = sl[key(t)]; if (!a) return false; var tot = a[0] + a[1] + a[2] + a[3]; return a[s] >= 2 && a[s] / tot >= 0.4; })
          .sort(function (x, y) { return sl[key(y)][s] - sl[key(x)][s]; }).slice(0, max || 2);
      },
      /** Cụm tìm nhiều nhất (>= 2 lần). */
      top: function (max) { var cnt = KS.get('shcnt', {}) || {}; return Lib.searches().filter(function (t) { return (cnt[key(t)] || 0) >= 2; }).sort(function (x, y) { return cnt[key(y)] - cnt[key(x)]; }).slice(0, max || 3); },
      /** Hàng "Tìm lại": vài cụm gần đây + cụm tìm nhiều nhất. */
      again: function (max) { var l = Lib.searches(); return uniq(l.slice(0, 3).concat(Habit.top(max || 5)).concat(l), max || 5); },
      /** Từ người dùng hay thêm vào cụm tìm (xuất hiện ở >= 2 cụm): "remix", "karaoke", "lyrics"... */
      mods: function (max) {
        var by = {}, order = [];
        Lib.searches().forEach(function (t) {
          var seen = {};
          String(t).split(/\s+/).forEach(function (w) {
            var n = norm(w).trim();
            if (n.length < 3 || STOP[n] || seen[n] || /^\d+$/.test(n)) return;
            seen[n] = 1; if (!by[n]) { by[n] = { w: w.toLowerCase(), c: 0, i: order.length }; order.push(n); } by[n].c++;
          });
        });
        return order.map(function (n) { return by[n]; }).filter(function (o) { return o.c >= 2; }).sort(function (a, b) { return b.c - a.c || a.i - b.i; }).slice(0, max || 4).map(function (o) { return o.w; });
      },
      /** Cụm đã tìm có chứa q. */
      match: function (q, max) { var nq = key(q); return Lib.searches().filter(function (x) { var n = norm(x); return n.indexOf(nq) >= 0 && n !== nq; }).slice(0, max || 4); },
      /** Video đã xem / yêu thích khớp q (kể cả gõ chữ cái đầu: "ltv" -> "Lạc Trôi - Trúc Vy"). */
      local: function (q, max) {
        var nq = key(q); if (!nq) return [];
        var compact = nq.replace(/\s+/g, ''), out = [], seen = {};
        function test(h) {
          if (!h || !h.id || seen[h.id]) return;
          var nt = norm(h.title), ini = words(nt).map(function (w) { return w.charAt(0); }).join('');
          if (nt.indexOf(nq) >= 0 || norm(h.channel).indexOf(nq) >= 0 || (compact.length >= 2 && ini.indexOf(compact) === 0)) { seen[h.id] = 1; out.push(h); }
        }
        Lib.list('fav').forEach(test); Lib.hist().forEach(test);
        return out.slice(0, max || 3);
      }
    };
  })();

  // ───────────── Điều hướng bằng remote (spatial navigation) ─────────────
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, PLAY: 415, PAUSE: 19, PLAYPAUSE: 10252, STOP: 413, FF: 417, RW: 412,
    CHUP: 427, CHDOWN: 428, RED: 403, GREEN: 404, YELLOW: 405, BLUE: 406, BS: 8 };
  var mode = 'page'; // page | player | panel
  function visible(e) { var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; }
  function focusables(root) {
    var all = root.querySelectorAll('.f'), out = [];
    for (var i = 0; i < all.length; i++) if (visible(all[i])) out.push(all[i]);
    return out;
  }
  function focusEl(e) {
    if (!e) return;
    e.focus();
    var sc = e.closest ? e.closest('.scroll') : null;
    if (sc) {
      var r = e.getBoundingClientRect(), s = sc.getBoundingClientRect();
      if (r.bottom > s.bottom - 40) sc.scrollTop += r.bottom - s.bottom + 80;
      else if (r.top < s.top + 40) sc.scrollTop -= s.top - r.top + 80;
      var hs = e.closest('.hrow');
      if (hs) { var hr = hs.getBoundingClientRect(); if (r.right > hr.right - 40) hs.scrollLeft += r.right - hr.right + 80; else if (r.left < hr.left + 40) hs.scrollLeft -= hr.left - r.left + 80; }
    }
    var tb = e.parentNode;
    if (tb && tb.className === 'tabs') { var q = e.getBoundingClientRect(), w = tb.getBoundingClientRect(); if (q.right > w.right - 20) tb.scrollLeft += q.right - w.right + 60; else if (q.left < w.left + 20) tb.scrollLeft -= w.left - q.left + 60; }
    if (e.onfocusItem) e.onfocusItem();
  }
  function move(root, dir) {
    var cur = document.activeElement, list = focusables(root);
    if (!cur || !cur.classList || !cur.classList.contains('f') || list.indexOf(cur) < 0) { focusEl(list[0]); return; }
    var c = cur.getBoundingClientRect(), best = null, bs = 1e12;
    var cx = c.left + c.width / 2, cy = c.top + c.height / 2;
    if (root === $('nav') || root === pageEl || root === drop) {
      list.forEach(function (e) {
        if (e === cur) return;
        var r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, s;
        if (dir === 'left' || dir === 'right') {
          if (Math.min(r.bottom, c.bottom) - Math.max(r.top, c.top) <= Math.min(r.height, c.height) / 2) return;   // chi trong cung hang
          s = dir === 'left' ? cx - x : x - cx; if (s <= 0) return;
        } else {
          var gap = dir === 'up' ? cy - y : y - cy; if (gap <= Math.min(r.height, c.height) / 2) return;   // hang ke tiep
          s = Math.round(gap / 40) * 10000 + Math.abs(x - cx);
        }
        if (s < bs) { bs = s; best = e; }
      });
      if (best) focusEl(best); else if (dir === 'down' && cur.onEdgeDown) cur.onEdgeDown();
      return;
    }
    list.forEach(function (e) {
      if (e === cur) return;
      var r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, dx = x - cx, dy = y - cy, ok, p, o;
      if (dir === 'left') { ok = r.right <= c.left + 10 || dx < -20; p = -dx; o = Math.abs(dy); }
      else if (dir === 'right') { ok = r.left >= c.right - 10 || dx > 20; p = dx; o = Math.abs(dy); }
      else if (dir === 'up') { ok = r.bottom <= c.top + 10 || dy < -20; p = -dy; o = Math.abs(dx); }
      else { ok = r.top >= c.bottom - 10 || dy > 20; p = dy; o = Math.abs(dx); }
      if (!ok || p <= 0) return;
      var s = p + o * 2.5; if (s < bs) { bs = s; best = e; }
    });
    if (best) focusEl(best);
    else if (dir === 'down' && cur.onEdgeDown) cur.onEdgeDown();
  }

  // ───────────── Khung trang ─────────────
  // ───────────── Chế độ Old + kênh ghim ─────────────
  var Pin = {
    map: function () { var m = KS.get('ytpins', {}); return m && typeof m === 'object' && !Array.isArray(m) ? m : {}; },
    // o = thứ tự do người dùng sắp xếp (chưa có thì theo thời điểm ghim), d = 1 nếu nằm trong thư mục
    list: function () { var m = Pin.map(); return Object.keys(m).filter(function (i) { return !m[i].x; }).map(function (i) { return { id: i, name: m[i].n || 'Kênh', avatar: m[i].a || '', t: m[i].t, o: m[i].o != null ? m[i].o : m[i].t, d: m[i].d ? 1 : 0 }; }).sort(function (a, b) { return a.o - b.o; }); },
    /** Dời kênh id lên/xuống d bước trong nhóm của nó (hàng chip hoặc thư mục). */
    move: function (id, d, inFold) {
      var all = Pin.list(), grp = all.filter(function (c) { return !!c.d === !!inFold; }), i = -1, k;
      for (k = 0; k < grp.length; k++) if (grp[k].id === id) i = k;
      var j = i + d; if (i < 0 || j < 0 || j >= grp.length) return false;
      var pi = all.indexOf(grp[i]), pj = all.indexOf(grp[j]), tmp = all[pi]; all[pi] = all[pj]; all[pj] = tmp;
      var m = Pin.map(), now = Date.now();
      all.forEach(function (c, n) { var e = m[c.id]; if (e && e.o !== n * 10) { e.o = n * 10; e.t = now; } });   // t mới để đồng bộ giữa các máy
      KS.set('ytpins', m); return true;
    },
    folderMeta: function () { var f = Pin.map()._folder || {}; return { n: f.n || 'Thư mục', fo: f.fo | 0 }; },
    setFolderMeta: function (patch) { var m = Pin.map(), f = Pin.folderMeta(); if (patch.n != null) f.n = patch.n; if (patch.fo != null) f.fo = patch.fo; m._folder = { n: f.n, fo: f.fo, t: Date.now(), x: 1 }; KS.set('ytpins', m); },   // x:1 để không bị coi là kênh; vẫn đồng bộ giữa các máy
    moveFolder: function (d) {
      var f = Pin.folderMeta(), cnt = Pin.list().filter(function (c) { return !c.d; }).length, nf = Math.max(0, Math.min(cnt, Math.min(f.fo, cnt) + d));
      if (nf === Math.min(f.fo, cnt)) return false; Pin.setFolderMeta({ fo: nf }); return true;
    },
    setFolder: function (id, on) { var m = Pin.map(); if (!m[id]) return; m[id].d = on ? 1 : 0; m[id].t = Date.now(); KS.set('ytpins', m); },
    has: function (id) { var p = Pin.map()[id]; return !!p && !p.x; },
    set: function (c, on) { var m = Pin.map(), o = m[c.id] || {}; m[c.id] = { n: c.name || o.n || '', a: c.avatar || o.a || '', t: Date.now(), x: on ? 0 : 1, o: o.o, d: o.d }; KS.set('ytpins', m); if (on) Pin.saw(c.id); },
    saw: function (id) { var s = KS.get('ytpinseen', {}) || {}; s[id] = Date.now(); KS.set('ytpinseen', s); }
  };
  var rssC = {};
  function markNew(chip, id) {
    var c = rssC[id];
    if (!c || Date.now() - c.at > 18e5) c = rssC[id] = { at: Date.now(), p: YT.channelRss(id).then(function (r) { return r.items.reduce(function (m, x) { return Math.max(m, x.ts || 0); }, 0); }).catch(function () { return 0; }) };
    c.p.then(function (ts) { if (ts > ((KS.get('ytpinseen', {}) || {})[id] || 0)) chip.classList.add('new'); });
  }
  function isShort(v) { return !!v.short || (v.secs > 0 && v.secs <= 60) || /#shorts/i.test(v.title || ''); }
  function afterPin(msg) {
    toast(msg, 3000);
    var inPage = pageEl.contains(document.activeElement) && document.activeElement !== document.body;
    refreshTabs();
    if (curPage && curPage.name === 'search' && !(curPage.arg && curPage.arg.q)) go('search', null, true);
    else if (!inPage) setTimeout(function () { focusEl(document.querySelector('.tabs .on') || document.querySelector('.tabs .navitem')); }, 50);
  }
  function unpin(c) { Pin.set(c, false); afterPin('Đã bỏ ghim “' + c.name + '”'); }
  function pinVideo(v) {
    toast('Đang lấy thông tin kênh…', 8000);
    YT.watchNext(v.id).then(function (w) { return w.channel; }).catch(function () { return {}; }).then(function (w) {
      var c = { id: v.channelId || w.id, name: v.channel || w.name, avatar: w.avatar };
      if (!c.id) { toast('Chưa lấy được kênh của video này, thử lại sau'); return; }
      if (w.id && w.id !== c.id) c.avatar = '';
      Pin.set(c, true); afterPin('📌 Đã ghim “' + c.name + '”');
    });
  }

  // ───────────── Phát ngẫu nhiên vô hạn: trộn video của các kênh đã ghim + yêu thích ─────────────
  function rndIcon(z) { return '<svg viewBox="0 0 24 24" width="' + (z || 36) + '" height="' + (z || 36) + '" fill="currentColor"><path d="M10.59 9.17L5.41 4 4 5.41l5.17 5.17 1.42-1.41zM14.5 4l2.04 2.04L4 18.59 5.41 20 17.96 7.46 20 9.5V4h-5.5zm.33 9.41l-1.41 1.41 3.13 3.13L14.5 20H20v-5.5l-2.04 2.04-3.13-3.13z"/></svg>'; }
  var Rand = (function () {
    var cache = {}, TTL = 30 * 60 * 1000, token = 0;
    function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
    function okVid(x) { return !!x && x.type === 'video' && K.ID_RE.test(x.id || '') && !x.live && !isShort(x); }
    function lim(p) { return new Promise(function (res) { var t = setTimeout(function () { res([]); }, 9000); p.then(function (l) { clearTimeout(t); res(l); }, function () { clearTimeout(t); res([]); }); }); }
    // Danh sách video của từng kênh được nhớ trên máy: bấm phát ngẫu nhiên là có ngay, không phải chờ mạng
    function loadDisk() { try { return JSON.parse(localStorage.getItem('st.rndcache') || '{}') || {}; } catch (e) { return {}; } }
    function saveDisk(id, items) { try { var d = loadDisk(); d[id] = { at: Date.now(), items: items.slice(0, 40) }; localStorage.setItem('st.rndcache', JSON.stringify(d)); } catch (e) { } }
    function diskItems(d, c) { var e = d[c.id]; return e && e.items && Date.now() - e.at < 14 * 864e5 ? e.items.filter(okVid) : []; }
    function chanList(c) {
      var e = cache[c.id];
      if (e && Date.now() - e.at < TTL) return e.p;
      var p = YT.channel(c.id).then(function (r) { return r.items; })
        .catch(function () { return YT.channelRss(c.id).then(function (r) { return r.items; }); })
        .then(function (l) { l.forEach(function (x) { x.channel = x.channel || c.name; x.channelId = c.id; }); return l.filter(okVid); })
        .then(function (l) { if (l.length) saveDisk(c.id, l); return l; })
        .catch(function () { delete cache[c.id]; return []; });
      cache[c.id] = { at: Date.now(), p: p };
      return p;
    }
    function favList() { return Lib.list('fav').filter(okVid); }
    /** Xen kẽ giữa các nguồn (mỗi kênh ghim + yêu thích là 1 nguồn), mỗi nguồn đã xáo, bỏ video trong skip. */
    function interleave(lists, skip) {
      lists = lists.map(function (l) { return shuffle(l.filter(function (x) { return !skip[x.id]; })); }).filter(function (l) { return l.length; });
      var out = [], seen = {};
      while (lists.length) {
        shuffle(lists);
        lists = lists.filter(function (l) { var x = l.pop(); if (x && !seen[x.id]) { seen[x.id] = 1; out.push(x); } return l.length > 0; });
      }
      return out;
    }
    function mix(skipIds) {
      var skip = {}; skipIds.forEach(function (i) { skip[i] = 1; });
      return Promise.all(Pin.list().map(function (c) { return lim(chanList(c)); })).then(function (ls) {
        ls.push(favList());
        var out = interleave(ls, skip);
        if (!out.length && skipIds.length) out = interleave(ls, {});
        return out;
      });
    }
    /** Lượt kế tiếp cho trình phát (bỏ 40 video gần nhất để không lặp ngay). */
    function more(queue) { return mix(queue.slice(-40).map(function (x) { return x.id; })); }
    function start() {
      var pins = Pin.list(), favs = favList();
      if (!pins.length && !favs.length) { toast('Chưa có kênh ghim hoặc video yêu thích để phát ngẫu nhiên', 4000); return; }
      var my = ++token, sess = { id: my, more: more };
      toast('Đang trộn video…', 9000);
      var jobs = pins.map(function (c) { return lim(chanList(c)); });
      var disk = loadDisk(), local = [favs];
      pins.forEach(function (c) { local.push(diskItems(disk, c)); });
      var qLocal = interleave(local, {});
      var firstP = qLocal.length ? Promise.resolve(null) : new Promise(function (res) {
        var left = jobs.length + (favs.length ? 1 : 0), done = false;
        function got(l) { if (done) return; if (l.length) { done = true; res(l); } else if (--left <= 0) { done = true; res([]); } }
        if (favs.length) got(favs);
        jobs.forEach(function (j) { j.then(got); });
      });
      firstP.then(function (l) {
        if (my !== token) return;
        var q = l ? interleave([l], {}) : qLocal;
        if (!q.length) { toast('Không lấy được video (kiểm tra mạng rồi thử lại)', 4000); return; }
        toast('Phát ngẫu nhiên', 1800);
        Player.open(q[0], q, 0, { rand: sess });
        if (q[1]) Play.prefetch(q[1].id);   // lấy sẵn link bài thứ 2 song song với bài đầu
        Promise.all(jobs).then(function (ls) {   // đủ các kênh rồi thì trộn lại phần phía sau cho đều
          if (my !== token) return;
          ls.push(favList());
          Player.refill(sess, interleave(ls, (function () { var o = {}; o[q[0].id] = 1; return o; })()));
        });
      });
    }
    /** Tất cả video của 1 kênh (trang đầu + tối đa 2 trang tiếp), nhớ 30 phút. */
    var deep = {};
    function chanDeep(c) {
      var e = deep[c.id];
      if (e && Date.now() - e.at < TTL) return e.p;
      var p = YT.channel(c.id).then(function (r) {
        var items = r.items.slice(), tok = r.continuation, n = 0;
        function nextPage() {
          if (!tok || n >= 2) return items;
          n++;
          return YT.browseContinue(tok).then(function (q) { items = items.concat(q.items); tok = q.continuation; return nextPage(); }).catch(function () { return items; });
        }
        return nextPage();
      }).catch(function () { return chanList(c); })
        .then(function (l) { l.forEach(function (x) { x.channel = x.channel || c.name; x.channelId = c.id; }); return l.filter(okVid); })
        .catch(function () { delete deep[c.id]; return []; });
      deep[c.id] = { at: Date.now(), p: p };
      return p;
    }
    function rest(list, first) { var o = {}; o[first.id] = 1; return list.filter(function (x) { return !o[x.id]; }); }

    /** Menu giữ OK -> "Phát ngẫu nhiên": phát chính video này, sau đó phát như nút ngẫu nhiên. */
    function playFrom(v) {
      var my = ++token, sess = { id: my, more: more };
      toast('Phát ngẫu nhiên', 1800);
      Player.open(v, [v], 0, { rand: sess });
      mix([v.id]).then(function (l) { if (my === token) Player.refill(sess, l); });
    }

    /** Menu giữ OK -> "Phát kênh này": chỉ phát video của kênh đó, lặp vô hạn. */
    function playChannel(v) {
      var my = ++token;
      toast('Đang lấy video của kênh…', 9000);
      var cp = v.channelId ? Promise.resolve({ id: v.channelId, name: v.channel }) :
        YT.watchNext(v.id).then(function (w) { return { id: w.channel.id, name: v.channel || w.channel.name }; });
      cp.then(function (c) {
        if (my !== token) return;
        if (!c || !c.id) throw new Error('Chưa lấy được kênh của video này');
        var sess = { id: my, more: function (queue) {
          var skip = {}; queue.slice(-40).forEach(function (x) { skip[x.id] = 1; });
          return lim(chanDeep(c)).then(function (l) { var o = interleave([l], skip); return o.length ? o : interleave([l], {}); });
        } };
        var dl = diskItems(loadDisk(), c);
        return (dl.length ? Promise.resolve(dl) : lim(chanList(c))).then(function (l) {
          if (my !== token) return;
          toast('Phát kênh ' + (c.name || ''), 2500);
          var vv = v; if (!vv.channelId) { vv.channelId = c.id; vv.channel = vv.channel || c.name; }
          Player.open(vv, [vv].concat(interleave([rest(l, vv)], {})), 0, { rand: sess });
          chanDeep(c).then(function (all) { if (my === token) Player.refill(sess, interleave([rest(all, vv)], {})); });
        });
      }).catch(function (e) { toast((e && e.message) || 'Không phát được kênh này', 4000); });
    }
    return { start: start, more: more, playFrom: playFrom, playChannel: playChannel };
  })();

  /** Chế độ Old: thêm 1 lần các kênh sẵn vào lịch sử tìm kiếm (bấm vào là mở kênh). */
  var SEED_BATCHES = [
    ['yp_seed_ch1', ['@Thonnumientrung678', '@beptreninhoi7795', '@Locnongthon', '@Anenkechuyen', '@HươngVịQuêHương', '@utvevuon']],
    ['yp_seed_ch2', ['@AmThucMeLam']]
  ];
  function seedChannels() {
    if (!S.old) return;
    SEED_BATCHES.forEach(function (b) {
      try {
        if (localStorage.getItem(b[0])) return;
        localStorage.setItem(b[0], '1');   // đánh dấu trước: mỗi máy chỉ thêm 1 lần duy nhất cho mỗi đợt
        var cur = Lib.searches(), low = {}; cur.forEach(function (t) { low[t.toLowerCase()] = 1; });
        var add = b[1].filter(function (h) { return !low[h.toLowerCase()]; });
        if (add.length) KS.set('shist', add.concat(cur).slice(0, 30));
      } catch (e) { }
    });
  }
  function holdMenu(title, opts) {
    var root = Ovl.open('holdovl', 0), box = el('div', 'holdbox'); root.appendChild(box); box.appendChild(el('div', 'holdt', title));
    opts.filter(Boolean).concat([['Đóng', function () {}]]).forEach(function (o) { var b = el('div', 'holdrow f', o[0]); b.tabIndex = -1; b._act = pick(o[1]); b.addEventListener('click', b._act); box.appendChild(b); });
    setTimeout(function () { focusEl(focusables(box)[0]); }, 30);
  }
  // ── Sắp xếp kênh ghim + thư mục ──
  var moving = null;   // { id } khi đang dời vị trí 1 chip ở hàng chip
  function chipEl(id) { return document.querySelector('.tabs [data-nav="pin:' + id + '"]'); }
  function folderEl() { return document.querySelector('.tabs [data-nav="folder"]'); }
  function startMovingFolder() { moving = { folder: 1 }; toast('↔ Bấm ◀ ▶ để dời thư mục, OK để xong', 5000); refreshTabs(); focusEl(folderEl()); }
  function renameFolder() {
    popForm({ title: 'Đổi tên thư mục', fields: [{ label: 'Tên thư mục', value: Pin.folderMeta().n, max: 24 }], ok: 'Lưu',
      onOk: function (v) { var n = String(v[0] || '').replace(/^\s+|\s+$/g, '').slice(0, 24) || 'Thư mục'; Pin.setFolderMeta({ n: n }); Ovl.close(); refreshTabs(); focusEl(folderEl()); toast('Đã đổi tên thành “' + n + '”', 2500); } });
  }
  function folderHold() {
    holdMenu('📁 ' + Pin.folderMeta().n, [['Mở thư mục', function () { openFolder(); }], ['✏  Đổi tên', renameFolder], ['↔  Dời vị trí', startMovingFolder],
      ['📤  Đưa tất cả ra hàng chip', function () { Pin.list().forEach(function (c) { if (c.d) Pin.setFolder(c.id, false); }); refreshTabs(); toast('Đã đưa các kênh ra ngoài', 2500); focusEl(document.querySelector('.tabs .navitem.pin') || document.querySelector('.tabs .navitem')); }]]);
  }
  function startMoving(id) { moving = { id: id }; toast('↔ Bấm ◀ ▶ để dời kênh, OK để xong', 5000); refreshTabs(); focusEl(chipEl(id)); }
  function moveKey(e) {
    var k = e.keyCode, fo = !!moving.folder, id = moving.id, d = (k === KEY.LEFT || k === KEY.UP) ? -1 : (k === KEY.RIGHT || k === KEY.DOWN) ? 1 : 0;
    function fx() { return fo ? folderEl() : chipEl(id); }
    if (d) { if (fo ? Pin.moveFolder(d) : Pin.move(id, d, false)) { refreshTabs(); focusEl(fx()); } return; }
    if (k === KEY.ENTER || k === KEY.BACK || k === KEY.ESC || k === KEY.BS) { moving = null; refreshTabs(); focusEl(fx()); toast(fo ? 'Đã lưu vị trí thư mục' : 'Đã lưu vị trí kênh', 1800); }
  }
  function pinHold(c, open) {
    return function () {
      holdMenu(c.name, [['Xem kênh', open], ['↔  Dời vị trí', function () { startMoving(c.id); }],
        ['📁  Cho vào thư mục', function () { Pin.setFolder(c.id, true); refreshTabs(); toast('📁 Đã cho “' + c.name + '” vào thư mục', 2500); focusEl(document.querySelector('.tabs [data-nav="folder"]')); }],
        ['Bỏ ghim kênh này', function () { unpin(c); }]]);
    };
  }
  function openFolder(focusId, movingId) {
    var items = Pin.list().filter(function (c) { return c.d; });
    if (!items.length) return;
    var root = Ovl.open('holdovl', 0), box = el('div', 'holdbox foldbox'), rows = {}; root.appendChild(box);
    box.appendChild(el('div', 'holdt', movingId ? '↕ Bấm ▲ ▼ để dời, OK để xong' : '📁 ' + Pin.folderMeta().n + '  ·  giữ OK để sắp xếp'));
    var list = el('div', 'foldlist'); box.appendChild(list);
    items.forEach(function (c) {
      var b = el('div', 'holdrow f foldrow' + (movingId === c.id ? ' mv' : '')); b.tabIndex = -1; rows[c.id] = b;
      if (c.avatar) { var im = el('img'); im.src = c.avatar; b.appendChild(im); }
      b.appendChild(el('span', 'fn', c.name));
      b._act = function () { if (movingId) { openFolder(c.id); return; } Ovl.close(); stack = []; go('channel', c.id, true); };
      if (!movingId) b._hold = function () {
        holdMenu(c.name, [['Xem kênh', function () { stack = []; go('channel', c.id, true); }],
          ['↕  Dời vị trí', function () { openFolder(c.id, c.id); }],
          ['📤  Đưa ra hàng chip', function () { Pin.setFolder(c.id, false); refreshTabs(); toast('Đã đưa “' + c.name + '” ra ngoài', 2500); if (Pin.list().some(function (x) { return x.d; })) openFolder(); else focusEl(chipEl(c.id)); }],
          ['Bỏ ghim kênh này', function () { unpin(c); }]]);
      };
      b.addEventListener('click', b._act); list.appendChild(b);
    });
    if (movingId) Ovl.hook = function (e) {
      var k = e.keyCode, d = (k === KEY.UP || k === KEY.LEFT) ? -1 : (k === KEY.DOWN || k === KEY.RIGHT) ? 1 : 0;
      if (d) { if (Pin.move(movingId, d, true)) openFolder(movingId, movingId); return true; }
      if (k === KEY.ENTER) { openFolder(movingId); return true; }
      return false;
    };
    setTimeout(function () { focusEl(rows[focusId] || focusables(box)[0]); }, 30);
  }
  function chanHold(c, open) { return function () { holdMenu(c.name, [['Xem kênh', open], ['Bỏ ghim kênh này', function () { unpin(c); }]]); }; }
  function videoHold(v, play) {
    return function () {
      var pinned = v.channelId && Pin.has(v.channelId);
      var isFav = S.old && Lib.has('fav', v.id);
      holdMenu(v.title, [['▶  Phát video', play],
        S.old ? ['📺  Phát kênh này', function () { Rand.playChannel(v); }] : null,
        S.old ? ['🔀  Phát ngẫu nhiên', function () { Rand.playFrom(v); }] : null,
        S.old ? [isFav ? '💔  Bỏ khỏi yêu thích' : '❤  Thêm vào yêu thích', function () {
          var on = Lib.toggle('fav', v); toast(on ? '❤ Đã thêm vào yêu thích' : 'Đã bỏ khỏi yêu thích');
          if (!on && curPage && curPage.name === 'fav') go('fav', null, true);
        }] : null,
        pinned ? ['Bỏ ghim kênh này', function () { unpin({ id: v.channelId, name: v.channel }); }] : ['📌  Ghim kênh này', function () { pinVideo(v); }], ['🔎  Giống video này', function () { go('similar', v); }]]);
    };
  }
  // Nhấn OK: nhả ra = chọn, giữ 0,7 giây = mở menu
  var hold = null, locked = 0;
  function endHold() { if (hold) { clearTimeout(hold.t); hold = null; } }
  document.addEventListener('keyup', function (e) {
    if (e.keyCode !== KEY.ENTER) return;
    locked = 0;
    if (hold) { var a = hold.el; endHold(); if (document.activeElement === a) { if (drop && drop.contains(a)) closeDrop(); a._act(); } }
  });
  document.addEventListener('keydown', function (e) {
    if (e.keyCode !== KEY.ENTER) { locked = 0; endHold(); return; }
    var a = document.activeElement, now = Date.now();
    if (locked && now - locked < 1000) { locked = now; e.preventDefault(); e.stopImmediatePropagation(); return; }
    locked = 0;
    if (moving || mode !== 'page' || (Ovl.isOpen() && !Ovl.has(a)) || !a || !a._hold) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!hold) hold = { el: a, t: setTimeout(function () { hold = null; locked = Date.now(); if (document.activeElement === a) a._hold(); }, 700) };
  }, true);
  function toggleOld() {
    S.old = !S.old; saveS(); document.body.classList.toggle('old', S.old);
    seedChannels(); buildNav(); stack = []; go(S.old ? 'foryou' : 'trend', null, true);
    toast(S.old ? 'Đã bật chế độ Old' : 'Đã tắt chế độ Old');
    if (S.old) setTimeout(function () { Rand.start(); }, 300);   // bật Old: tự phát ngẫu nhiên ngay, toàn màn hình (BACK 1 lần để quay lại)
    else setTimeout(function () { focusEl(document.querySelector('.oldbtn')); }, 90);
  }
  function refreshTabs() {
    var tabs = document.querySelector('#nav .tabs'); if (!tabs) return;
    clear(tabs);
    if (S.old) { var rb = el('div', 'navitem f rndbtn'); rb.tabIndex = -1; rb.setAttribute('data-nav', 'rnd'); rb.innerHTML = rndIcon(38); rb._act = function () { Rand.start(); }; tabs.appendChild(rb); }
    var l = [['home', 'Trang chủ'], ['trend', 'Thịnh hành'], ['foryou', 'Dành cho bạn'], ['fav', 'Yêu thích'], ['music', 'Âm nhạc'], ['cartoon', 'Hoạt hình'], ['game', 'Trò chơi'],
      ['news', 'Tin tức'], ['tech', 'Công nghệ'], ['live', 'Trực tiếp'], ['study', 'Học tập'], ['subs', 'Đăng ký'], ['lib', 'Thư viện'], ['settings', 'Cài đặt']];
    if (S.old) {
      var pl = Pin.list(), fl = pl.filter(function (c) { return c.d; });
      var chips = pl.filter(function (c) { return !c.d; }).map(function (c) { return ['pin:' + c.id, c.name, c]; });
      if (fl.length) chips.splice(Math.min(Pin.folderMeta().fo, chips.length), 0, ['folder', '📁 ' + Pin.folderMeta().n + ' (' + fl.length + ')']);
      l = [l[0], l[2], l[3]].concat(chips, l.slice(11));
    }
    l.forEach(function (n) {
      var c = n[2], b = el('div', 'navitem f pill' + (c ? ' pin' : '') + ((c && moving && moving.id === c.id) || (n[0] === 'folder' && moving && moving.folder) ? ' mv' : ''), c ? '' : n[1]); b.tabIndex = -1; b.setAttribute('data-nav', n[0]);
      var open = function () { if (n[0] === 'folder') { openFolder(); return; } stack = []; if (c) go('channel', c.id, true); else go(n[0], null, true); };
      b._act = open;
      if (c) {
        if (c.avatar) { var im = el('img'); im.src = c.avatar; b.appendChild(im); }
        b.appendChild(el('span', 'pn', c.name)); b.appendChild(el('span', 'nw', 'Mới'));
        b._hold = pinHold(c, open); markNew(b, c.id);
      }
      if (n[0] === 'folder') b._hold = folderHold;
      tabs.appendChild(b);
    });
    if (curPage) setNavActive(curPage.name === 'channel' ? 'pin:' + curPage.arg : curPage.name);
  }

  // Video và kênh KHÁC có nội dung giống video đang chọn
  function similar(v) {
    var q = String(v.title || '').replace(/\(.*?\)|\[.*?\]|#\S+/g, ' ').split(/[|]/)[0].split(/\s+/).filter(Boolean).slice(0, 8).join(' ');
    var none = function () { return []; };
    return Promise.all([
      YT.watchNext(v.id).then(function (w) { return { own: w.channel || {}, items: w.related.items }; }).catch(function () { return { own: {}, items: [] }; }),
      q ? YT.search(q, 'video').then(function (p) { return p.items; }).catch(none) : []
    ]).then(function (r) {
      var ownId = v.channelId || r[0].own.id, ownName = v.channel || r[0].own.name, a = r[0].items, b = r[1], seen = {}, out = [];
      seen[v.id] = 1;
      for (var i = 0; i < Math.max(a.length, b.length); i++) [a[i], b[i]].forEach(function (x) {
        if (!x || x.type !== 'video' || seen[x.id] || isShort(x) || (ownId && x.channelId === ownId) || (ownName && x.channel === ownName)) return;
        seen[x.id] = 1; out.push(x);
      });
      return out.slice(0, 48);
    });
  }

  var NAV = [['home', '⌂', 'Trang chủ'], ['search', '⌕', 'Tìm kiếm'], ['shorts', '▮', 'Shorts'], ['subs', '★', 'Đăng ký'], ['lib', '☰', 'Thư viện'], ['account', '☺', 'Tài khoản'], ['settings', '⚙', 'Cài đặt']];
  var stack = [];
  var pageEl = $('page'), mainEl = $('main');
  mainEl.className = 'scroll';

  var topQ = '';
  function setQ(q) { topQ = q || ''; var e = $('qin'); if (e) e.value = topQ; }
  var drop = null, quiet = false;
  function closeDrop() { if (drop) { document.body.removeChild(drop); drop = null; } }
  function openDrop(q, yt) {
    if (!drop) { drop = el('div', 'sdrop scroll'); document.body.appendChild(drop); }
    var r = $('topq').parentNode.getBoundingClientRect(); drop.style.left = r.left + 'px'; drop.style.top = (r.bottom + 6) + 'px'; drop.style.width = r.width + 'px';
    fillSug(drop, q, yt || [], submitQ);
    if (!drop.firstChild) drop.appendChild(el('div', 'sugh', 'Chưa có gợi ý. Bấm OK để nhập từ khoá.'));
  }
  function typeQ() { var i = $('qin'); openDrop(i.value); i._opened = true; i.focus(); }
  function submitQ(t) { closeDrop(); $('qin').blur(); setQ(t); stack = []; go('search', { q: t }, true); }
  document.addEventListener('focusin', function (e) {
    var t = e.target, sb = $('topq');
    if (quiet || !sb) return;
    if (t === sb) openDrop(topQ);
    else if (!sb.contains(t) && !(drop && drop.contains(t))) closeDrop();
  });
  function buildNav() {
    var nav = $('nav'); clear(nav);
    var top = el('div', 'top'), tabs = el('div', 'tabs'); nav.appendChild(top); nav.appendChild(el('div', 'hint', 'OK: phát video  ·  Giữ OK: ghim kênh  ·  CH+ / CH−: nút nhanh  ·  BACK: quay lại')); nav.appendChild(tabs);
    function item(box, cls, key, text, act) {
      var b = el('div', 'navitem f ' + cls, text); b.tabIndex = -1; if (key) b.setAttribute('data-nav', key);
      b._act = act || function () { stack = []; go(key, null, true); };
      box.appendChild(b); return b;
    }
    var logo = el('div', 'logo'); var li = el('img'); li.src = (window.K && K.BRAND && K.BRAND.logo) || '../img/logo.png'; logo.appendChild(li);
    var name = el('div', null); var ni = el('img', 'nm'); ni.src = (window.K && K.BRAND && K.BRAND.name) || '../img/name.png'; name.appendChild(ni); name.appendChild(el('small', null, 'Chế độ YouTube')); logo.appendChild(name); top.appendChild(logo);
    var sw = el('div', 'swrap'); top.appendChild(sw);
    var sb = item(sw, 'sbox', 'search', '', typeQ); sb.id = 'topq';
    var qin = el('input'); qin.id = 'qin'; qin.type = 'text'; qin.tabIndex = -1; qin.placeholder = '⌕  Tìm video, kênh hoặc dán link'; sb.appendChild(qin);
    var tm;
    qin.addEventListener('input', function () {
      var q = qin.value; topQ = q; openDrop(q); clearTimeout(tm);
      tm = setTimeout(function () { if (q.trim()) YT.suggestions(q).then(function (l) { if (qin.value === q && document.activeElement === qin) openDrop(q, l); }); }, 300);
    });
    qin.addEventListener('keydown', function (e) {
      if (e.keyCode === 65376 || (e.keyCode === KEY.ENTER && qin._opened && qin.value.trim())) { e.preventDefault(); e.stopPropagation(); submitQ(qin.value); }
      else if (e.keyCode === KEY.ENTER) qin._opened = true;
    });
    item(sw, 'sbtn2 xoa', null, 'XOÁ', function () { setQ(''); if (curPage && curPage.name === 'search') curPage.arg = null; $('topq').focus(); });
    item(sw, 'sbtn2', null, 'TÌM', function () { if (topQ.trim()) submitQ(topQ); else typeQ(); });
    setQ(topQ);
    item(top, 'oldbtn' + (S.old ? ' act' : ''), null, 'Old', toggleOld);
    var mb = item(top, 'modeitem', null, '⇄  Chế độ ▾', function () { openModeMenu(mb); });
    var pf = PF.active();
    var ub = item(top, 'pfbtn', 'account', '', function () { openUserMenu(ub); });
    var ic = pf ? (PF.ICONS[pf.icon] || PF.ICONS[0]) : ['👤', '#546E7A'], pi = el('span', 'pficon', ic[0]); pi.style.background = ic[1];
    ub.appendChild(pi); ub.appendChild(el('span', 'pfn', pf ? pf.name : 'User'));
    var ck = el('div', 'clock'); ck.id = 'clock'; top.appendChild(ck); tick();
    refreshTabs();
  }
  function tick() { var c = $('clock'), d = new Date(); if (c) c.textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2); }
  setInterval(tick, 10000);

  // ───────────── Lớp phủ: menu xổ xuống (Chế độ) + bảng nút nhanh vòng tròn (phím CH+ / CH-) ─────────────
  var Ovl = (function () {
    var root = null, timer = null, prev = null;
    function close() {
      if (!root) return;
      clearTimeout(timer); Ovl.hook = null; if (root.parentNode) root.parentNode.removeChild(root); root = null;
      if (prev && document.body.contains(prev)) focusEl(prev); prev = null;
    }
    function open(cls, ms) {
      close(); prev = document.activeElement; root = el('div', 'ovl ' + cls); document.body.appendChild(root);
      root.addEventListener('click', function (e) { if (e.target === root) close(); });
      Ovl.ms = 0; Ovl.touch(ms); return root;
    }
    function touch(ms) { if (ms) Ovl.ms = ms; clearTimeout(timer); if (Ovl.ms) timer = setTimeout(close, Ovl.ms); }
    function key(e) {
      var k = e.keyCode; touch();
      if (Ovl.hook && Ovl.hook(e)) return;
      if (k === KEY.BACK || k === KEY.ESC || k === KEY.BS || k === KEY.CHUP || k === KEY.CHDOWN || k === 33 || k === 34 || k === KEY.RED) { close(); return; }
      var dir = k === KEY.LEFT ? 'left' : k === KEY.RIGHT ? 'right' : k === KEY.UP ? 'up' : k === KEY.DOWN ? 'down' : null;
      if (dir) { move(root, dir); return; }
      if (k === KEY.ENTER) { var a = document.activeElement; if (a && a._act && root.contains(a)) a._act(); }
    }
    return { open: open, close: close, key: key, touch: touch, isOpen: function () { return !!root; }, has: function (n) { return !!root && root.contains(n); }, ms: 0 };
  })();
  function pick(fn) { return function () { Ovl.close(); fn(); }; }

  /** Menu xổ xuống "Chế độ": MUSIC, KARAOKE / STUBE (đang ở STUBE). anchor = nút để căn vị trí. */
  /** Bang xo xuong tai khoan: giong showProfileMenu cua che do MUSIC. */
  function openUserMenu(anchor) {
    var list = PF.list(), act = PF.active();
    var r = anchor.getBoundingClientRect(), root = Ovl.open('pfovl', 0), sheet = el('div', 'pfsheet'); root.appendChild(sheet);
    sheet.style.left = Math.max(0, r.right - 480) + 'px'; sheet.style.top = (r.bottom + 8) + 'px';
    var focus = null;
    function row(box, cls, ico, name, fn) {
      var it = el('div', cls + ' f'); it.tabIndex = -1; if (ico) it.appendChild(ico);
      it.appendChild(el('div', 'n', name)); it._act = pick(fn); it.addEventListener('click', it._act); box.appendChild(it); return it;
    }
    function form(kind) { return function () { openAccForm(kind); }; }
    if (list.length) sheet.appendChild(el('div', 'sec', 'CHỌN PROFILE'));
    var box = el('div', list.length > 6 ? 'pflist scroll' : ''); sheet.appendChild(box);
    list.forEach(function (p) {
      var sel = !!act && p.id === act.id, ic = PF.ICONS[p.icon] || PF.ICONS[0], pi = el('span', 'pficon', ic[0]); pi.style.background = ic[1];
      var it = row(box, 'catrow' + (sel ? ' sel' : ''), pi, p.name, function () { if (sel) return; if (PF.switchTo(p.id)) PF.reloadApp(); else toast('Không đổi được tài khoản'); });
      if (sel) { it.appendChild(el('span', 'ck', '✓')); focus = it; }
    });
    var add = row(sheet, 'addcat', null, '＋  Tạo tài khoản mới', form('create'));
    row(sheet, 'catrow', el('span', 'pfem', '🔑'), 'Đăng nhập hồ sơ khác', form('login'));
    sheet.appendChild(el('div', 'sec', 'PROFILE ĐANG DÙNG'));
    row(sheet, 'catrow', el('span', 'pfem', '☁'), 'Mã khôi phục & đồng bộ', openSync);
    if (SY.code()) row(sheet, 'catrow', el('span', 'pfem', '🔒'), 'Đổi mật khẩu', form('setpass'));
    if (act) row(sheet, 'catrow', el('span', 'pfem', '✎'), 'Sửa tên / biểu tượng / xoá', function () { openAccForm('edit'); });
    setTimeout(function () { focusEl(focus || add); }, 30);
  }
  function openModeMenu(anchor) {
    var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 700, top: 400, right: 700, bottom: 400 };
    var root = Ovl.open('dropovl', 0), box = el('div', 'dropmenu'); root.appendChild(box);
    box.style.left = Math.min(1500, r.right + 14) + 'px'; box.style.top = Math.max(20, Math.min(780, r.top - 8)) + 'px';
    box.appendChild(el('div', 'dh', 'CHẾ ĐỘ'));
    var cur = null;
    [['music', 'MUSIC, KARAOKE', '♫'], ['youtube', 'STUBE', '▶'], ['stivi', 'STIVI', '📺']].forEach(function (m) {
      var sel = m[0] === 'youtube';
      var it = el('div', 'dit f' + (sel ? ' sel' : '')); it.tabIndex = -1;
      it.appendChild(el('span', 'ico', m[2])); it.appendChild(el('span', 'lbl', m[1])); it.appendChild(el('span', 'ck', sel ? '✓' : ''));
      it._act = function () { if (sel) { Ovl.close(); return; } Ovl.close(); toast('Đang chuyển sang chế độ ' + m[1] + '…'); setTimeout(function () { AppMode.go(m[0]); }, 250); };
      it.addEventListener('click', it._act);
      if (sel) cur = it; box.appendChild(it);
    });
    setTimeout(function () { focusEl(cur); }, 30);
  }

  /** Bảng nút nhanh vòng tròn quanh con trỏ (phím CH+ / CH- / đỏ): giữa = Tìm kiếm; quanh = Trang chủ, Yêu thích, Đăng ký, Thư viện, Cài đặt, Chế độ. 10 giây tự đóng. */
  function openQuickBar() {
    var fa = document.activeElement, SZ = 450, R = 168, BS = 104, cx = 960, cy = 540;
    if (fa && fa !== document.body && fa.getBoundingClientRect) { var r = fa.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; }
    cx = Math.min(Math.max(SZ / 2 + 10, cx), 1920 - SZ / 2 - 10); cy = Math.min(Math.max(SZ / 2 + 10, cy), 1080 - SZ / 2 - 10);
    var root = Ovl.open('quickovl', 10000), rad = el('div', 'qrad'); root.appendChild(rad);
    rad.style.left = (cx - SZ / 2) + 'px'; rad.style.top = (cy - SZ / 2) + 'px'; rad.style.width = rad.style.height = SZ + 'px';
    var center = null;
    var N = S.old ? 8 : 7;
    function put(glyph, label, bg, deg, fn) {
      var b = el('div', 'qbtn f'); b.tabIndex = -1; b.style.background = bg; b.style.width = b.style.height = BS + 'px'; b.style.borderRadius = BS / 2 + 'px';
      var qg = el('span', 'qg', glyph); if (glyph === 'RND') { qg.textContent = ''; qg.innerHTML = rndIcon(48); qg.style.lineHeight = '0'; }
      b.appendChild(qg); if (label) b.appendChild(el('span', 'ql', label));
      var a = deg === null ? 0 : deg * Math.PI / 180, d = deg === null ? 0 : R;
      b.style.left = Math.round(SZ / 2 + d * Math.cos(a) - BS / 2) + 'px'; b.style.top = Math.round(SZ / 2 + d * Math.sin(a) - BS / 2) + 'px';
      b._act = pick(fn); b.addEventListener('click', b._act); rad.appendChild(b); return b;
    }
    center = put('⌕', 'Tìm kiếm', '#0277BD', null, function () { stack = []; go('search', null, true); setTimeout(function () { var i = document.querySelector('.searchbar input'); if (i) focusEl(i); }, 120); });
    put('⌂', 'Trang chủ', '#3949AB', -90, function () { stack = []; go('home', null, true); });
    put('♥', 'Yêu thích', '#D81B60', -90 + 360 / N * 1, function () { stack = []; go('lib', { tab: 'fav' }, true); });
    put('★', 'Đăng ký', '#EF6C00', -90 + 360 / N * 2, function () { stack = []; go('subs', null, true); });
    put('☰', 'Thư viện', '#6A1B9A', -90 + 360 / N * 3, function () { stack = []; go('lib', null, true); });
    put('⚙', 'Cài đặt', '#6D4C41', -90 + 360 / N * 4, function () { stack = []; go('settings', null, true); });
    put('👴', S.old ? 'Tắt Old' : 'Old', '#00796B', -90 + 360 / N * 5, toggleOld);
    put('⇄', 'Chế độ', '#1565C0', -90 + 360 / N * 6, function () { openModeMenu(center); });
    if (S.old) put('RND', '', '#00897B', -90 + 360 / N * 7, function () { Rand.start(); });
    setTimeout(function () { focusEl(center); }, 30);
  }
  function setNavActive(k) {
    var items = document.querySelectorAll('.navitem');
    for (var i = 0; i < items.length; i++) items[i].classList.toggle('on', items[i].getAttribute('data-nav') === k);
  }

  var PAGES = {};
  var curPage = null;
  function go(name, arg, replace) {
    if (!replace && curPage) stack.push(curPage);
    curPage = { name: name, arg: arg };
    closeDrop(); clear(pageEl); mainEl.scrollTop = 0;
    setNavActive(name === 'channel' ? 'pin:' + arg : name === 'playlist' ? '' : name);
    var T = { study: 'Học tập', trend: 'Thịnh hành', foryou: 'Dành cho bạn · theo lịch sử và kênh đăng ký', fav: 'Yêu thích · video đã lưu', music: 'Âm nhạc', cartoon: 'Hoạt hình', game: 'Trò chơi', news: 'Tin tức', tech: 'Công nghệ', live: 'Trực tiếp', lib: 'Thư viện' };
    if (T[name]) { var tg = el('div', 'ptag', T[name]); tg.id = 'ptag'; pageEl.appendChild(tg); }
    PAGES[name](pageEl, arg);
    setTimeout(function () { var f = (name === 'search' && !(arg && arg.q)) ? $('topq') : focusables(pageEl)[0] || document.querySelector('.navitem.on') || focusables($('nav'))[0]; focusEl(f); }, 60);
  }
  function back() {
    if (!stack.length) { var root = S.old ? 'foryou' : 'home'; if (curPage && curPage.name !== root) { go(root, null, true); return true; } return false; }
    var p = stack.pop(); curPage = null; go(p.name, p.arg, true); return true;
  }

  // ───────────── Thẻ video ─────────────
  var META = null;
  function infoOf(v) {
    if (!META) { try { META = JSON.parse(localStorage.getItem('yt_meta') || '{}'); } catch (e) { META = {}; } }
    if (v.views || v.published) {
      META[v.id] = [v.views || '', v.published || ''];
      var ks = Object.keys(META); if (ks.length > 500) delete META[ks[0]];
      try { localStorage.setItem('yt_meta', JSON.stringify(META)); } catch (e1) { }
    }
    return META[v.id] || ['', ''];
  }
  function card(v, queue, idx) {
    var c = el('div', 'card f'); c.tabIndex = -1;
    var th = el('div', 'th'), im = el('img'); im.src = v.thumb || YT.defaultThumb(v.id); im.onerror = function () { im.style.display = 'none'; };
    th.appendChild(im);
    if (v.live) th.appendChild(el('span', 'dur live', 'TRỰC TIẾP'));
    else if (v.duration) th.appendChild(el('span', 'dur', v.duration));
    var h = Lib.pos(v.id);
    if (h && h.len > 0 && h.pos > 5) { var pr = el('i', 'prog'); pr.style.width = Math.min(100, (h.pos / h.len) * 100) + '%'; th.appendChild(pr); }
    c.appendChild(th);
    var ti = el('div', 'ti', v.title); c.appendChild(ti);
    var meta = [v.channel].concat(infoOf(v)).filter(Boolean).join(' • ');
    c.appendChild(el('div', 'mt', meta));
    if (S.dearrowTitles || S.dearrowThumbs) {
      YT.dearrow(v.id).then(function (b) {
        if (!b) return;
        if (S.dearrowTitles && b.title) ti.textContent = b.title;
        if (S.dearrowThumbs && b.thumb) im.src = b.thumb;
      });
    }
    c._act = function () { Player.open(v, queue, idx); };
    var pft = 0;   // dừng lại 0,6 giây trên 1 video là lấy sẵn link phát => bấm vào gần như phát ngay
    c.addEventListener('focus', function () { clearTimeout(pft); if (v.id && !v.live) pft = setTimeout(function () { if (document.activeElement === c) Play.prefetch(v.id); }, 600); });
    c.addEventListener('blur', function () { clearTimeout(pft); });
    c._hold = videoHold(v, c._act);
    return c;
  }
  function pcard(p, type) {
    var c = el('div', 'card f' + (type === 'channel' ? ' chan' : '')); c.tabIndex = -1;
    var th = el('div', 'th'), im = el('img'); im.src = p.thumb.indexOf('//') === 0 ? 'https:' + p.thumb : p.thumb; th.appendChild(im);
    if (type === 'playlist' && p.count) th.appendChild(el('span', 'dur', p.count));
    c.appendChild(th); c.appendChild(el('div', 'ti', p.title)); c.appendChild(el('div', 'mt', type === 'channel' ? (p.subs || '') : (p.channel || '')));
    c._act = function () { go(type, p.id); };
    return c;
  }
  function itemsToGrid(grid, items, startIdx, queue) {
    items.forEach(function (it, i) {
      if (it.type === 'video') { if ((S.hideShorts && it.short) || (S.old && isShort(it))) return; grid.appendChild(card(it, queue || items, i)); }
      else if (it.type === 'playlist' || it.type === 'channel') grid.appendChild(pcard(it, it.type));
    });
  }
  function loader(parent) { var l = el('div', 'loading', 'Đang tải…'); parent.appendChild(l); return l; }
  function errBox(parent, e, retry) {
    var b = el('div', 'err'); b.appendChild(el('div', null, 'Lỗi: ' + (e && e.message ? e.message : e)));
    if (retry) { var r = el('div', 'btn f', 'Thử lại'); r.tabIndex = -1; r._act = retry; b.appendChild(r); }
    parent.appendChild(b); setTimeout(function () { focusEl(focusables(b)[0]); }, 50);
  }

  /** Lưới có "tải thêm" tự động khi cuộn tới cuối. */
  function pagedGrid(parent, first, more) {
    var grid = el('div', 'grid'); parent.appendChild(grid);
    var state = { tok: null, busy: false, queue: [] };
    function add(p) {
      state.tok = p.continuation;
      var start = state.queue.length;
      p.items.forEach(function (x) { state.queue.push(x); });
      itemsToGrid(grid, p.items, start, state.queue);
    }
    function next() {
      if (state.busy || !state.tok || !more) return;
      state.busy = true; var l = loader(parent);
      more(state.tok).then(function (p) { parent.removeChild(l); add(p); state.busy = false; }).catch(function () { if (l.parentNode) parent.removeChild(l); state.busy = false; });
    }
    var l0 = loader(parent);
    first().then(function (p) {
      parent.removeChild(l0); add(p);
      if (!p.items.length) parent.appendChild(el('div', 'empty', 'Không có kết quả'));
      grid.addEventListener('focusin', function () { var all = grid.children; if (all.length && document.activeElement && all.length - Array.prototype.indexOf.call(all, document.activeElement) <= 8) next(); });
    }).catch(function (e) { if (l0.parentNode) parent.removeChild(l0); errBox(parent, e, function () { go(curPage.name, curPage.arg, true); }); });
    return grid;
  }

  // ───────────── Các trang ─────────────
  // ───────────── Cac tab chu de ─────────────
  function feed(first, next) { return function (root) { pagedGrid(root, first, next); }; }
  function byId(i) { return feed(function () { return YT.explore(YT.EXPLORE[i][1]); }, YT.browseContinue); }
  function byWord(q) { return feed(function () { return YT.search(q, 'video'); }, YT.continueSearch); }
  PAGES.music = byId(0); PAGES.game = byId(1); PAGES.news = byId(2); PAGES.live = byId(4);
  PAGES.trend = byWord('thịnh hành'); PAGES.cartoon = byWord('hoạt hình'); PAGES.tech = byWord('công nghệ');
  PAGES.foryou = feed(function () { return forYou(); });
  PAGES.fav = function (root) {
    var list = Lib.list('fav');
    if (!list.length) { root.appendChild(el('div', 'empty', 'Chưa có video nào.')); return; }
    var grid = el('div', 'grid'); root.appendChild(grid);
    list.forEach(function (v, i) { grid.appendChild(card(v, list, i)); });
  };

  PAGES.home = function (root, arg) {
    if (S.old) {
      var l = Lib.hist().filter(function (h) { var p = Lib.pos(h.id); return !isShort(h) && p && p.len && p.pos > 10 && p.pos < p.len - 30; }).slice(0, 6);
      if (l.length) { root.appendChild(el('h2', null, 'Xem tiếp')); var g = el('div', 'grid'); root.appendChild(g); l.forEach(function (v, i) { g.appendChild(card(v, l, i)); }); root.appendChild(el('h2', null, 'Dành cho bạn')); }
    }
    PAGES.foryou(root, arg);
  };
  PAGES.study = byId(6);
  PAGES.similar = function (root, v) {
    root.appendChild(el('div', 'ptag', 'Giống video: ' + (v.title || '')));
    var l = loader(root);
    similar(v).then(function (items) {
      if (!l.parentNode || !pageEl.contains(l)) return;
      root.removeChild(l);
      if (!items.length) { root.appendChild(el('div', 'empty', 'Chưa tìm được kênh tương tự. Bấm BACK để quay lại.')); return; }
      var seen = {}, chans = items.filter(function (x) { if (!x.channelId || !x.channel || seen[x.channelId]) return false; seen[x.channelId] = 1; return true; }).slice(0, 10);
      if (chans.length) {
        root.appendChild(el('h2', null, 'Kênh tương tự'));
        var row = el('div', 'chips'); root.appendChild(row);
        chans.forEach(function (x) {
          var c = el('div', 'chip f', x.channel), open = function () { go('channel', x.channelId); }; c.tabIndex = -1; c._act = open;
          c._hold = function () { var p = Pin.has(x.channelId); holdMenu(x.channel, [['Xem kênh', open], [p ? 'Bỏ ghim kênh này' : '📌  Ghim kênh này', function () { if (p) unpin({ id: x.channelId, name: x.channel }); else pinVideo(x); }]]); };
          row.appendChild(c);
        });
        root.appendChild(el('h2', null, 'Video từ kênh khác'));
      }
      var g = el('div', 'grid'); root.appendChild(g); itemsToGrid(g, items, 0, items);
      setTimeout(function () { focusEl(focusables(root)[0]); }, 30);
    });
  };

  /** Gợi ý không cần tài khoản (recommend.rs): video liên quan tới lịch sử + video mới từ kênh đã đăng ký. */
  function forYou() {
    var hist = Lib.hist().filter(function (h) { return !h.short; });
    var watched = {}; Lib.hist().forEach(function (h) { watched[h.id] = 1; });
    var seeds = hist.slice(0, 5).map(function (h) { return h.id; });
    var subs = Lib.subs().slice(0, 12);
    var jobs = [];
    seeds.forEach(function (id) { jobs.push(YT.watchNext(id).then(function (w) { return w.related.items; }).catch(function () { return []; })); });
    subs.forEach(function (s) { jobs.push(YT.channelRss(s.id).then(function (r) { return r.items.slice(0, 3); }).catch(function () { return []; })); });
    Lib.searches().slice(0, 2).forEach(function (q) { jobs.push(YT.search(q, 'video').then(function (p) { return p.items.slice(0, 8); }).catch(function () { return []; })); });
    if (!jobs.length) return YT.explore(YT.EXPLORE[0][1]);
    return Promise.all(jobs).then(function (lists) {
      var out = [], seen = {}, i = 0, more = true;
      while (more) { more = false; lists.forEach(function (l) { if (i < l.length) { more = true; var v = l[i]; if (v.type === 'video' && !seen[v.id] && !watched[v.id]) { seen[v.id] = 1; out.push(v); } } }); i++; }
      return { items: out, continuation: null };
    });
  }

  function fillSug(sug, q, yt, go2) {
    function addRow(txt, fn, cls) { var b = el('div', 'sug f' + (cls ? ' ' + cls : ''), txt); b.tabIndex = -1; b._act = fn; sug.appendChild(b); }
    function head(t) { sug.appendChild(el('div', 'sugh', t)); }
    var DEFMODS = ['nhạc', 'remix', 'karaoke', 'lyrics', 'live', 'hay nhất', 'không lời', 'mới nhất'];
    /** Gợi ý thông minh: ô trống -> theo khung giờ / tìm nhiều / tìm lại; có chữ -> video đã xem + cụm đã tìm + gợi ý YouTube + từ hay thêm. */
    function show() {
      clear(sug); q = (q || '').trim(); var used = {};
      function uq(t) { var k = Habit.norm(t).trim(); if (used[k]) return false; used[k] = 1; return true; }
      var pins = Pin.list().filter(function (c) { return !q || Habit.norm(c.name).indexOf(Habit.norm(q)) >= 0; });
      if (pins.length) { head('Kênh đã ghim'); pins.forEach(function (c) { var open = function () { go('channel', c.id); }; addRow('📌 ' + c.name, open); sug.lastChild._hold = chanHold(c, open); }); }
      if (!q) {
        var sl = Habit.slotTop(4).filter(uq);
        if (sl.length) { head('Hay tìm vào ' + Habit.NAMES[Habit.slotNow()]); sl.forEach(function (t) { addRow('🕘 ' + t, function () { go2(t); }); }); }
        var tp = Habit.top(6).filter(uq);
        if (tp.length) { head('Tìm nhiều nhất'); tp.forEach(function (t) { addRow('★ ' + t, function () { go2(t); }); }); }
        var rc = Lib.searches().filter(uq).slice(0, 8);
        if (rc.length) { head('Tìm gần đây'); rc.forEach(function (t) { addRow((t.charAt(0) === '@' ? '📺 ' : '↺ ') + t, function () { go2(t); }); }); }
        var ch = Lib.subs().slice(0, 6);
        if (ch.length) { head('Kênh đã đăng ký'); ch.forEach(function (c) { addRow('★ ' + c.name, function () { go('channel', c.id); }); }); }
        return;
      }
      var loc = Habit.local(q, 3);
      if (loc.length) { head('Đã xem / yêu thích'); loc.forEach(function (v) { addRow('▶ ' + v.title + (v.channel ? '  ·  ' + v.channel : ''), function () { Player.open(v, loc, loc.indexOf(v)); }); }); }
      var hm = Habit.match(q, 3).filter(uq);
      hm.forEach(function (t) { addRow('↺ ' + t, function () { go2(t); }); });
      (yt || []).filter(uq).slice(0, 6).forEach(function (t) { addRow('⌕ ' + t, function () { go2(t); }); });
      var mods = Habit.mods(4); DEFMODS.forEach(function (m) { if (mods.indexOf(m) < 0) mods.push(m); });
      var row = el('div', 'sugchips'); sug.appendChild(row);
      mods.slice(0, 8).forEach(function (m) { var b = el('div', 'chip f hab', '+ ' + m); b.tabIndex = -1; b._act = function () { go2(q + ' ' + m); }; row.appendChild(b); });
    }
    show();
  }

  PAGES.search = function (root, arg) {
    var box = el('div', 'searchbar'); root.appendChild(box);
    var input = el('input', 'f'); input.type = 'text'; input.placeholder = 'Nhập từ khoá hoặc dán link YouTube…'; input.tabIndex = -1; box.appendChild(input);
    var kinds = [['Tất cả', 'all'], ['Video', 'video'], ['Kênh', 'channel'], ['Playlist', 'playlist'], ['Trực tiếp', 'live']];
    var kind = (arg && arg.kind) || 'all';
    var kr = el('div', 'chips'); root.appendChild(kr);
    var sug = el('div', 'sugs'); root.appendChild(sug);
    var res = el('div'); root.appendChild(res);
    box.style.display = sug.style.display = 'none';   // dung o tim kiem tren thanh dau
    function run(q) {
      q = q.trim(); if (!q) return;
      var u = YT.parseUrl(q);
      if (u && u.type === 'video') { Player.open({ id: u.id, title: '', thumb: YT.defaultThumb(u.id), channel: '', duration: '', secs: 0 }); return; }
      if (u && u.type === 'channel') { go('channel', u.id); return; }
      if (u && u.type === 'playlist') { go('playlist', u.id); return; }
      if (u && u.type === 'handle') {
        clear(sug); clear(res); setQ(q); curPage.arg = { q: q, kind: kind }; var hl = loader(res), me = curPage;
        YT.resolveHandle(u.handle).then(function (id) { if (curPage === me) go('channel', id, true); })
          .catch(function (e) { if (curPage !== me) return; if (hl.parentNode) res.removeChild(hl); errBox(res, e, function () { run(q); }); });
        return;
      }
      Lib.addSearch(q); setQ(q); clear(sug); clear(res); curPage.arg = { q: q, kind: kind };
      var g = pagedGrid(res, function () { return YT.search(q, kind); }, YT.continueSearch);
      if (S.searchCols) g.className += ' cols cols' + S.searchCols;
    }
    kinds.forEach(function (k) {
      var b = el('div', 'chip f' + (k[1] === kind ? ' on' : ''), k[0]); b.tabIndex = -1;
      b._act = function () { kind = k[1]; Array.prototype.forEach.call(kr.children, function (c) { c.classList.remove('on'); }); b.classList.add('on'); if (input.value) run(input.value); };
      kr.appendChild(b);
    });
    function go2(t) { input.value = t; run(t); }
    function showSug(q, yt) { fillSug(sug, q, yt, go2); }
    var tmr;
    input.addEventListener('input', function () { clearTimeout(tmr); var q = input.value; showSug(q, []); tmr = setTimeout(function () { if (q.trim()) YT.suggestions(q).then(function (l) { if (input.value === q) { var f = document.activeElement; var wasIn = f && sug.contains(f); if (!wasIn) showSug(q, l); } }); }, 250); });
    input.addEventListener('keydown', function (e) {
      var k = e.keyCode, opened = input._opened;
      if (k === KEY.ENTER) input._opened = true;
      if (k === 65376 || (k === KEY.ENTER && opened && input.value.trim())) { e.preventDefault(); input._opened = false; run(input.value); input.blur(); setTimeout(function () { focusEl(focusables(res)[0] || input); }, 900); }
    });
    if (arg && arg.q) { input.value = arg.q; run(arg.q); } else showSug('');
  };

  PAGES.channel = function (root, id) {
    var head = el('div', 'chhead'); root.appendChild(head);
    var holder = el('div'); root.appendChild(holder);
    var l = loader(holder);
    YT.channel(id).then(function (p) {
      holder.removeChild(l);
      p.items.forEach(function (x) { if (x.type === 'video') { x.channel = x.channel || p.name; x.channelId = x.channelId || id; } });
      if (Pin.has(id)) { Pin.saw(id); var chip = document.querySelector('[data-nav="pin:' + id + '"]'); if (chip) chip.classList.remove('new'); }
      var av = el('img', 'avatar'); av.src = p.avatar || ''; head.appendChild(av);
      var info = el('div', 'chinfo'); info.appendChild(el('h1', null, p.name)); head.appendChild(info);
      var sub = el('div', 'btn f', Lib.isSub(id) ? '✓ Đã đăng ký' : '+ Đăng ký'); sub.tabIndex = -1;
      sub._act = function () { var on = Lib.toggleSub({ id: p.id || id, name: p.name, avatar: p.avatar }); sub.textContent = on ? '✓ Đã đăng ký' : '+ Đăng ký'; toast(on ? 'Đã đăng ký ' + p.name : 'Đã huỷ đăng ký'); };
      info.appendChild(sub);
      var grid = el('div', 'grid'); holder.appendChild(grid); itemsToGrid(grid, p.items, 0, p.items);
      var tok = p.continuation, busy = false;
      grid.addEventListener('focusin', function () {
        var all = grid.children;
        if (tok && !busy && all.length - Array.prototype.indexOf.call(all, document.activeElement) <= 8) {
          busy = true; YT.browseContinue(tok).then(function (n) { tok = n.continuation; itemsToGrid(grid, n.items, 0, n.items); busy = false; }).catch(function () { busy = false; });
        }
      });
      focusEl(sub);
    }).catch(function (e) { holder.removeChild(l); errBox(holder, e, function () { go('channel', id, true); }); });
  };

  PAGES.playlist = function (root, id) {
    var h = el('h1', 'ptitle', 'Playlist'); root.appendChild(h);
    pagedGrid(root, function () { return YT.playlist(id).then(function (p) { if (p.title) h.textContent = p.title; return p; }); }, YT.browseContinue);
  };

  PAGES.shorts = function (root) {
    root.appendChild(el('div', 'loading', 'Đang mở Shorts…'));
    YT.shortsFeed().then(function (f) {
      Player.open(f.items[0], f.items, 0, { shorts: true, token: f.continuation });
      back();
    }).catch(function (e) { clear(root); errBox(root, e, function () { go('shorts', null, true); }); });
  };

  PAGES.subs = function (root) {
    var subs = Lib.subs();
    root.appendChild(el('h1', 'ptitle', 'Kênh đã đăng ký (' + subs.length + ')'));
    if (!subs.length) { root.appendChild(el('div', 'empty', 'Chưa đăng ký kênh nào. Mở một kênh rồi chọn “+ Đăng ký”. Đăng ký lưu ngay trên TV, không cần tài khoản.')); return; }
    var row = el('div', 'hrow'); root.appendChild(row);
    subs.forEach(function (s) {
      var c = el('div', 'avcard f'); c.tabIndex = -1; var im = el('img'); im.src = s.avatar || ''; c.appendChild(im); c.appendChild(el('div', 'ti', s.name));
      c._act = function () { go('channel', s.id); }; row.appendChild(c);
    });
    root.appendChild(el('h2', null, 'Video mới nhất'));
    var l = loader(root), grid = el('div', 'grid'); root.appendChild(grid);
    Promise.all(subs.map(function (s) { return YT.channelRss(s.id).then(function (r) { return r.items; }).catch(function () { return []; }); })).then(function (lists) {
      root.removeChild(l);
      var all = []; lists.forEach(function (x) { all = all.concat(x); });
      all.sort(function (a, b) { return b.ts - a.ts; });
      all.forEach(function (v) { var d = new Date(v.ts); v.published = d.getDate() + '/' + (d.getMonth() + 1) + '/' + d.getFullYear(); });
      all = all.slice(0, 120); itemsToGrid(grid, all, 0, all);
    });
  };

  PAGES.lib = function (root, arg) {
    var tabs = [['Xem gần đây', 'hist'], ['Xem nhiều nhất', 'most'], ['Yêu thích', 'fav'], ['Xem sau', 'later']];
    var cur = (arg && arg.tab) || 'hist';
    var bar = el('div', 'chips'); root.appendChild(bar);
    var holder = el('div'); root.appendChild(holder);
    function show(k) {
      cur = k; clear(holder);
      Array.prototype.forEach.call(bar.children, function (c, i) { c.classList.toggle('on', tabs[i][1] === k); });
      var tg = $('ptag'); if (tg) tg.textContent = 'Thư viện · ' + { hist: 'video xem gần đây', most: 'video xem nhiều nhất', fav: 'video yêu thích', later: 'video xem sau' }[k];
      var list = k === 'hist' || k === 'most' ? Lib.hist(k === 'most') : Lib.list(k);
      if (!list.length) { holder.appendChild(el('div', 'empty', 'Chưa có video nào.')); return; }
      var grid = el('div', 'grid'); holder.appendChild(grid);
      list.forEach(function (v, i) { grid.appendChild(card(v, list, i)); });
    }
    tabs.forEach(function (t) { var b = el('div', 'chip f', t[0]); b.tabIndex = -1; b._act = function () { show(t[1]); }; bar.appendChild(b); });
    show(cur);
  };

  PAGES.settings = function (root) {
    root.appendChild(el('h1', 'ptitle', 'Cài đặt'));
    var list = el('div', 'slist'); root.appendChild(list);
    var gr = el('div', 'srow f guidebtn'); gr.tabIndex = -1; gr.appendChild(el('span', 'sl', 'Hướng Dẫn Sử Dụng')); gr.appendChild(el('span', 'sv', 'MUSIC · KARAOKE · STUBE'));
    gr._act = function () { showGuide(2); }; list.appendChild(gr);                       // nut xanh la tren cung
    function row(label, val, act) {
      var r = el('div', 'srow f'); r.tabIndex = -1; r.appendChild(el('span', 'sl', label)); var v = el('span', 'sv', val()); r.appendChild(v);
      r._act = function () { act(); saveS(); v.textContent = val(); }; list.appendChild(r);
    }
    function onoff(b) { return b ? 'BẬT' : 'TẮT'; }
    function cycle(arr, cur) { var i = arr.indexOf(cur); return arr[(i + 1) % arr.length]; }
    row('Vùng nội dung', function () { return S.region === 'VN' ? 'Việt Nam' : 'Hoa Kỳ'; }, function () { S.region = S.region === 'VN' ? 'US' : 'VN'; });
    row('Chất lượng mặc định', function () { return S.quality === 'auto' ? 'Tự động' : S.quality + 'p'; }, function () { S.quality = cycle(['auto', '2160', '1440', '1080', '720', '480', '360'], S.quality + ''); });
    row('Tốc độ mặc định', function () { return S.speed + 'x'; }, function () { S.speed = cycle([1, 1.25, 1.5, 2, 0.75, 0.5], S.speed); });
    row('Tự phát video tiếp theo', function () { return onoff(S.autoplay); }, function () { S.autoplay = !S.autoplay; });
    row('Trình phát video', function () { return { auto: 'Tự động (trực tiếp)', video: 'Trực tiếp (video)', avplay: 'Trực tiếp (AVPlay)', iframe: 'YouTube nhúng' }[S.backend] || 'Tự động (trực tiếp)'; }, function () { S.backend = cycle(['auto', 'video', 'avplay', 'iframe'], S.backend); toast('Áp dụng từ video tiếp theo'); });
    var pu = el('div', 'srow'); pu.appendChild(el('span', 'sl', 'Trang phát (player.html trên https, để trống = mặc định)'));
    var pi = el('input', 'f'); pi.type = 'text'; pi.tabIndex = -1; pi.value = S.playerUrl; pi.placeholder = 'https://ten-du-an.vercel.app/player.html';
    pi.addEventListener('change', function () { S.playerUrl = pi.value.trim(); saveS(); toast('Đã lưu. Phát lại video để áp dụng.'); });
    pi.addEventListener('keydown', function (e) { if (e.keyCode === 65376) { pi.blur(); } });
    pu.appendChild(pi); list.appendChild(pu);
    if (K.Relays) row('Máy chủ relay mặc định (tự đổi khi hết lượt)', function () { return K.Relays.shortName(K.Relays.current()); }, function () { K.Relays.reset(); toast('Đã đặt lại thứ tự relay'); });
    row('Làm mới app (F5)', function () { return 'Nhanh khi mạng vừa có lại'; }, function () { toast('Đang làm mới…'); try { if (window.NetWatch) window.NetWatch.refresh(); else window.location.reload(); } catch (e) { } });
    row('Kiểm tra kết nối mạng', function () { return window.NetWatch && window.NetWatch.isDown() ? 'ĐANG MẤT MẠNG' : 'Bấm để kiểm tra ngay'; }, function () { if (window.NetWatch) { toast('Đang kiểm tra mạng…'); window.NetWatch.check(); } });
    (function () {          // Cập nhật ứng dụng (app vỏ index.html + shell.js tải code từ GitHub)
      var Y = window.YPShell;
      if (!Y) {
        row('Cập nhật ứng dụng', function () { return 'Đang dùng bản trong gói cài đặt'; }, function () {
          try { localStorage.removeItem('yp_shell_chk'); localStorage.removeItem('yp_shell_off'); } catch (e) { }
          toast('Đang mở lại để kiểm tra cập nhật…'); window.location.href = '../index.html';
        });
        return;
      }
      row('Ghi chú cập nhật', function () { return 'Khi nào cần Tizen Studio'; }, function () { window.ypBox('Ghi chú cập nhật', window.YP_NOTE); });
      row('Kiểm tra cập nhật ngay', function () { return 'Bản ' + Y.short + (Y.pending ? ' → đã tải ' + Y.pending : ''); }, function () {
        toast('Đang kiểm tra…');
        Y.check(function (e, r) {
          if (e) toast('Không kiểm tra được: ' + (e.message || 'lỗi mạng'));
          else if (r.state === 'new') window.ypBox('Đã tải bản mới ' + r.short, 'Bấm “Khởi động lại” để áp dụng bản mới.', function () { Y.restart(); });
          else toast(r.state === 'bad' ? 'Bản mới nhất từng bị lỗi trên TV này, chờ bản sửa' : 'Đang dùng bản mới nhất');
        });
      });
      row('Khởi động lại để dùng bản mới', function () { return Y.pending || ''; }, function () { if (Y.pending) Y.restart(); else toast('Chưa có bản mới'); });
      if (Y.diag) row('Nhật ký cập nhật', function () { return 'Xem để biết vì sao chưa lên bản mới'; }, function () { Y.diag(function (t) { window.ypBox('Nhật ký cập nhật', t); }); });
      row('Tự cập nhật từ GitHub', function () { return Y.enabled() ? 'BẬT' : 'TẮT'; }, function () { Y.setEnabled(!Y.enabled()); toast(Y.enabled() ? 'Đã bật. Áp dụng từ lần mở sau' : 'Đã tắt: lần mở sau dùng bản trong gói cài đặt'); });
    })();
    row('SponsorBlock (bỏ qua quảng cáo trong video)', function () { return onoff(S.sponsorblock); }, function () { S.sponsorblock = !S.sponsorblock; });
    YT.SB_CATS.forEach(function (c) {
      row('   • ' + c[1], function () { return S.sbCats.indexOf(c[0]) >= 0 ? 'Tự bỏ qua' : 'Tắt'; }, function () {
        var i = S.sbCats.indexOf(c[0]); if (i >= 0) S.sbCats.splice(i, 1); else S.sbCats.push(c[0]); });
    });
    row('DeArrow – tiêu đề trung thực', function () { return onoff(S.dearrowTitles); }, function () { S.dearrowTitles = !S.dearrowTitles; });
    row('DeArrow – ảnh bìa trung thực', function () { return onoff(S.dearrowThumbs); }, function () { S.dearrowThumbs = !S.dearrowThumbs; });
    row('Return YouTube Dislike', function () { return onoff(S.ryd); }, function () { S.ryd = !S.ryd; });
    row('Số video mỗi hàng (kết quả tìm kiếm)', function () { return S.searchCols ? S.searchCols + ' video' : 'Tự động'; }, function () { S.searchCols = cycle([0, 2, 3, 4, 5, 6], S.searchCols); });
    row('Ẩn Shorts trong danh sách', function () { return onoff(S.hideShorts); }, function () { S.hideShorts = !S.hideShorts; });
    row('Lưu lịch sử xem (dùng chung với chế độ MUSIC)', function () { return onoff(S.history); }, function () { S.history = !S.history; K.settings.historyOn = S.history; });
    var rel = el('div', 'srow'); rel.appendChild(el('span', 'sl', 'Relay CORS (tuỳ chọn, ví dụ https://tên.vercel.app/api/relay?u=)'));
    var ri = el('input', 'f'); ri.type = 'text'; ri.tabIndex = -1; ri.value = S.relay; ri.placeholder = 'để trống nếu TV truy cập trực tiếp được';
    ri.addEventListener('change', function () { S.relay = ri.value.trim(); saveS(); });
    ri.addEventListener('keydown', function (e) { if (e.keyCode === 65376) { ri.blur(); } });
    rel.appendChild(ri); list.appendChild(rel);
    row('Xoá lịch sử xem', function () { return ''; }, function () { K.History.clear(); KS.set('ytpos', {}); toast('Đã xoá lịch sử'); });
    row('Xoá lịch sử tìm kiếm', function () { return ''; }, function () { KS.set('shist', []); KS.remove('shcnt'); KS.remove('shslot'); toast('Đã xoá lịch sử tìm kiếm'); });
    root.appendChild(el('div', 'about', 'Stream Tube TV 1.0.2 • bản chuyển thể Tizen của Stream Tube Desktop (MIT). Không quảng cáo, không theo dõi.'));
  };

  // ───────────── Tài khoản (dùng chung với chế độ MUSIC, KARAOKE): đăng nhập, mã khôi phục, đồng bộ ─────────────
  function refreshNav() { buildNav(); setNavActive(curPage ? curPage.name : ''); }
  function toAccount() {          // đóng popup, làm mới nút tài khoản; đang ở trang Tài khoản thì vẽ lại trang (giống MUSIC: không nhảy sang trang khác)
    Ovl.close(); refreshNav();
    if (curPage && curPage.name === 'account') go('account', null, true);
    else setTimeout(function () { focusEl(document.querySelector('.pfbtn')); }, 30);
  }
  function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').replace(/^ | $/g, '').substring(0, 20); }
  function whyErr(e) { return (e && e.message) || 'kiểm tra mạng'; }
  function syncText() {
    if (!SY.code()) return '';
    return SY.err ? '⚠ Chưa đồng bộ được (' + SY.err + ') — kiểm tra mạng / máy chủ' : SY.last ? '✔ Đã đồng bộ lúc ' + z(new Date(SY.last).getHours()) + ':' + z(new Date(SY.last).getMinutes()) : 'Chưa đồng bộ lần nào';
  }
  var accCodeEl = null, accStEl = null;
  SY.onStatus = function () { if (accStEl && accStEl.parentNode) accStEl.textContent = syncText(); };
  /** TV khác đổi mã khôi phục -> TV này đã tự chuyển theo: báo + cập nhật mã đang hiện */
  SY.onCode = function () {
    toast('Mã khôi phục đã được đổi sang ' + SY.prettyCode(), 4000);
    if (accCodeEl && accCodeEl.parentNode) accCodeEl.textContent = SY.prettyCode();
  };

  /** Vào hồ sơ (từ đăng nhập / mã khôi phục): đã có trên TV này thì chuyển sang, chưa có thì tạo cùng tên rồi đồng bộ. */
  function enterAccount(name, code, icon) {
    var ex = PF.findByName(name), act = PF.active();
    function joined(e) { toast(e ? 'Không đồng bộ được: ' + whyErr(e) : '✔ Đã vào hồ sơ “' + name + '” và đồng bộ', 3500); refreshNav(); toAccount(); }
    if (ex) {
      if (act && act.id === ex.id) { toast('Đang đồng bộ…'); SY.join(code, joined); return; }
      if (PF.switchTo(ex.id)) { PF.setPendingJoin(code); toast('Đang chuyển sang hồ sơ “' + ex.name + '”…'); PF.reloadApp(); }
      else toast('Không đổi được tài khoản (bộ nhớ TV có thể đã đầy)');
      return;
    }
    var r = PF.create(name, icon);
    if (!r) { toast('Không tạo được tài khoản (bộ nhớ TV có thể đã đầy)'); return; }
    if (r.reload) { PF.setPendingJoin(code); toast('Đã tạo tài khoản “' + name + '”, đang chuyển sang…'); PF.reloadApp(); return; }
    refreshNav(); toast('Đã tạo tài khoản “' + name + '”, đang đồng bộ…'); SY.join(code, joined);
  }

  /** Popup nhập liệu (giống 100% chế độ MUSIC, KARAOKE: cùng kích cỡ, vị trí sát mép trên để bàn phím TV không che ô gõ). */
  function popForm(o) {
    var root = Ovl.open('popovl', 0), sh = el('div', 'ppsheet'); root.appendChild(sh);
    sh.style.width = (o.width || 900) + 'px'; sh.style.left = (o.x == null ? 510 : o.x) + 'px'; sh.style.top = (o.y == null ? 40 : o.y) + 'px';
    sh.appendChild(el('div', 'pph', o.title));
    if (o.hint) sh.appendChild(el('div', 'ppmuted', o.hint));
    var ins = [], busy = false, ctx = { icon: o.icon || 0 };
    (o.fields || []).forEach(function (f) {
      var i = el('input', 'ppfield f'); i.type = 'text'; i.tabIndex = -1; i.maxLength = f.max || 40; i.value = f.value || ''; i.placeholder = f.label || '';
      i.addEventListener('keydown', function (e) {
        if (e.keyCode === 65376) { i.blur(); var l = focusables(sh), n = l.indexOf(i); focusEl(l[n + 1] || l[0]); }   // gõ xong -> sang ô / nút kế tiếp
      });
      sh.appendChild(i); ins.push(i);
    });
    if (o.icon !== undefined) {
      sh.appendChild(el('div', 'ppsec', 'CHỌN BIỂU TƯỢNG'));
      var grid = el('div', 'pfgrid'), cells = [];
      PF.ICONS.forEach(function (ic, n) {
        var c = el('div', 'pfcell f' + (n === ctx.icon ? ' sel' : ''), ic[0]); c.tabIndex = -1; c.style.background = ic[1];
        c._act = function () { ctx.icon = n; cells.forEach(function (x, j) { x.classList.toggle('sel', j === n); }); };
        c.addEventListener('click', c._act); cells.push(c); grid.appendChild(c);
      });
      sh.appendChild(grid);
    }
    var row = el('div', 'pprow'); sh.appendChild(row);
    function btn(text, cls, fn) {
      var b = el('div', 'ppbtn f' + (cls ? ' ' + cls : ''), text); b.tabIndex = -1; b._act = function () { fn(b); }; b.addEventListener('click', b._act); row.appendChild(b); return b;
    }
    var ok = btn(o.ok || 'Đồng ý', 'red', function () {
      if (busy) return;
      busy = true;
      o.onOk(ins.map(function (i) { return i.value; }), ctx, function () { busy = false; });
    });
    (o.extra || []).forEach(function (x) { btn(x.text, '', x.fn); });
    btn('Hủy', '', function () { Ovl.close(); if (o.onCancel) o.onCancel(); });
    setTimeout(function () { focusEl(ins[0] || ok); }, 30);
  }

  /** Khung popup tự dựng (chế độ MUSIC dùng sheet()): căn giữa màn hình nếu không có pos. Trả về {sh, centre}. */
  function popBox(width, pos, cls) {
    var root = Ovl.open('popovl', 0), sh = el('div', 'ppsheet' + (cls ? ' ' + cls : '')); root.appendChild(sh);
    sh.style.width = width + 'px';
    function centre() { if (pos) { sh.style.left = pos.x + 'px'; sh.style.top = pos.y + 'px'; } else { sh.style.left = Math.round((1920 - width) / 2) + 'px'; sh.style.top = Math.max(10, Math.round((1080 - sh.offsetHeight) / 2)) + 'px'; } }
    centre();
    return { sh: sh, centre: centre };
  }
  function ppBtn(row, text, cls, fn) {
    var b = el('div', 'ppbtn f' + (cls ? ' ' + cls : ''), text); b.tabIndex = -1; b._act = fn; b.addEventListener('click', fn); row.appendChild(b); return b;
  }
  /** Hướng Dẫn Sử Dụng (nội dung ở js/guide.js, dùng chung với MUSIC): 3 tab, mỗi mục là 1 dòng, lên / xuống để cuộn. */
  function showGuide(startTab) {
    var G = window.K && K.GUIDE || [];
    var b = popBox(1500, { x: 210, y: 20 }, 'gsheet'), sh = b.sh;
    sh.appendChild(el('div', 'pph', 'Hướng Dẫn Sử Dụng'));
    var bar = el('div', 'pprow gtabs'); sh.appendChild(bar);
    var intro = el('div', 'ppmuted gintro'); sh.appendChild(intro);
    var sc = el('div', 'scroll gscroll'); sh.appendChild(sc);
    var tabs = [];
    function render(i) {
      tabs.forEach(function (t, j) { t.classList.toggle('on', j === i); });
      intro.textContent = G[i] ? G[i].intro : '';
      clear(sc); sc.scrollTop = 0;
      ((G[i] && G[i].blocks) || []).forEach(function (blk) {
        sc.appendChild(el('div', 'ghead' + (blk.steps ? ' gk' : ''), blk.h));
        function line(cls, html) { var r = el('div', 'grow f ' + cls); r.tabIndex = -1; r.innerHTML = html; r._act = function () {}; sc.appendChild(r); }
        function esc2(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
        var anyIc = K.guideIcons && (blk.rows || []).some(function (r) { return !!K.guideIcons(G[i].id, r[0]); });
        (blk.rows || []).forEach(function (r) { var ic = (K.guideIcons ? K.guideIcons(G[i].id, r[0]) : '') || (anyIc ? '<span class="gicos"></span>' : ''); line(ic ? 'hasic' : '', ic + '<div class="gtx"><b>' + esc2(r[0]) + '</b><span>' + esc2(r[1]) + '</span></div>'); });
        (blk.steps || []).forEach(function (t, n) { line('gstep', '<i>' + (n + 1) + '</i><span>' + esc2(t) + '</span>'); });
      });
    }
    G.forEach(function (g, i) { tabs.push(ppBtn(bar, g.title, '', function () { render(i); })); });
    ppBtn(bar, 'ĐÓNG', 'red', function () { Ovl.close(); });
    render(startTab || 0);
    setTimeout(function () { focusEl(tabs[startTab || 0]); }, 30);
  }
  /** Hỏi 1 dòng chữ (giống askText của MUSIC) */
  function askText(title, value, hint, cb, onCancel) {
    popForm({ title: title, hint: hint, fields: [{ label: '', value: value || '', max: 40 }], ok: 'Lưu', onCancel: onCancel,
      onOk: function (v) { Ovl.close(); cb(v[0]); } });
  }
  /** Thông báo kết quả (giống notice của MUSIC): ✔ xanh / ⚠ đỏ + nút OK */
  function noticeBox(title, msg, hint, kind, after, big) {
    var b = popBox(1000, null, 'center'), sh = b.sh, good = kind === 'ok';
    var h = el('div', 'pph', (good ? '✔ ' : '⚠ ') + title); h.style.color = good ? '#4CAF50' : '#FF5252'; sh.appendChild(h);
    var m = el('div', 'ppmuted', msg); m.style.cssText = 'font-size:26px;line-height:1.4;margin-top:14px;color:#fff'; sh.appendChild(m);
    if (big) { var bg = el('div', '', big); bg.style.cssText = 'font-size:56px;font-weight:700;letter-spacing:5px;margin:16px 0;color:#fff;word-break:break-all'; sh.appendChild(bg); }
    if (hint) { var t = el('div', 'ppmuted', hint); t.style.cssText = 'font-size:23px;line-height:1.5;margin-top:12px'; sh.appendChild(t); }
    var row = el('div', 'pprow'); row.style.justifyContent = 'center'; sh.appendChild(row);
    var ok = ppBtn(row, 'OK', 'red', function () { Ovl.close(); if (after) setTimeout(after, 0); });
    b.centre(); setTimeout(function () { focusEl(ok); }, 30);
  }
  /** Hỏi xác nhận viền đỏ (giống confirmRemove của MUSIC) */
  function confirmBox(title, name, note, yes, yesLabel, onCancel) {
    var b = popBox(900, null, 'cdel'), sh = b.sh;
    sh.appendChild(el('div', 'ct', title)); sh.appendChild(el('div', 'cn', name)); sh.appendChild(el('div', 'cs', note));
    var row = el('div', 'pprow'); row.style.justifyContent = 'center'; sh.appendChild(row);
    ppBtn(row, yesLabel || 'XOÁ', 'red', function () { Ovl.close(); yes(); });
    var keep = ppBtn(row, 'GIỮ LẠI', '', function () { Ovl.close(); if (onCancel) onCancel(); });
    b.centre(); setTimeout(function () { focusEl(keep); }, 30);
  }
  function recodeWhy(e) {
    var m = String((e && e.message) || ''), L = m.toLowerCase();
    if (e && e.taken) return { why: 'Mã này đã có người khác đang dùng.', fix: 'Hãy chọn một mã khác, ví dụ thêm vài chữ số vào cuối (NHACBA2024 → NHACBA20241). Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('6–20') >= 0) return { why: 'Mã chưa đúng định dạng.', fix: 'Mã phải dài từ 6 đến 20 ký tự, chỉ gồm chữ không dấu và số (không có khoảng trắng hay ký hiệu). Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('hiện tại') >= 0) return { why: 'Mã bạn gõ trùng với mã đang dùng.', fix: 'Hãy gõ một mã khác với mã hiện tại.' };
    if (L.indexOf('chưa bật đồng bộ') >= 0) return { why: 'Tài khoản này chưa bật đồng bộ nên chưa có mã để đổi.', fix: 'Vào Mã khôi phục & đồng bộ, bấm “Đặt mật khẩu & bật đồng bộ” trước, rồi đổi mã.' };
    if (L.indexOf('supabase_sync') >= 0 || L.indexOf('chưa hỗ trợ') >= 0) return { why: 'Máy chủ đồng bộ chưa được cập nhật chức năng đổi mã.', fix: 'Mở Supabase → SQL Editor, dán toàn bộ file supabase_sync.sql mới trong gói app rồi bấm Run (chạy lại không mất dữ liệu). Sau đó đổi mã lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('không tìm thấy') >= 0) return { why: 'Máy chủ chưa tìm thấy mã hiện tại của bạn.', fix: 'Bấm Đồng bộ ngay một lần để đẩy dữ liệu lên máy chủ, rồi đổi mã lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('chưa thành công') >= 0) return { why: 'Máy chủ không xác nhận được mã mới nên app giữ nguyên mã cũ để bạn không bị mất đồng bộ.', fix: 'Kiểm tra mạng của TV rồi thử đổi lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('khóa supabase') >= 0) return { why: 'Khóa Supabase trong app không đúng.', fix: 'Kiểm tra url và anonKey trong js/syncconfig.js rồi đóng gói lại app.' };
    return { why: 'Không kết nối được máy chủ đồng bộ' + (m ? ' (' + m + ')' : '') + '.', fix: 'Kiểm tra TV có đang kết nối mạng không, đợi vài giây rồi thử lại. Mã cũ của bạn vẫn dùng bình thường.' };
  }
  function enableCloudFor(pf) {
    askText('Đặt mật khẩu cho “' + pf.name + '”', '', 'Mật khẩu đơn giản 3–40 ký tự, dùng khi đăng nhập hồ sơ này ở TV khác.', function (pass) {
      toast('Đang bật đồng bộ…');
      SY.registerAccount(pf.name, pass, function (e, code) {
        if (e) { toast('Không bật được: ' + whyErr(e)); openSync(); return; }
        if (!code) { toast('Tên “' + pf.name + '” đã có người dùng. Hãy đổi tên profile (Sửa) hoặc Đăng nhập nếu đó là hồ sơ của bạn'); openSync(); return; }
        SY.join(code, function (e2) { toast(e2 ? 'Không đồng bộ được: ' + whyErr(e2) : '✔ Đã bật đồng bộ'); openSync(); });
      });
    });
  }

  /** Popup MÃ KHÔI PHỤC · TÊN (y hệt showSync của chế độ MUSIC, KARAOKE) */
  function openSync() {
    var pf = PF.active();
    if (!SY.configured()) { toast('Chưa cấu hình Supabase: điền url và anonKey trong file js/syncconfig.js rồi đóng gói lại app'); return; }
    if (!pf) { openAccForm('create'); return; }
    var b = popBox(1100), sh = b.sh;
    sh.appendChild(el('div', 'pph', 'MÃ KHÔI PHỤC · ' + pf.name.toUpperCase()));
    var info = el('div', 'ppmuted'); info.style.cssText = 'font-size:22px;line-height:1.5;margin-bottom:10px'; sh.appendChild(info);
    var codeBox = el('div'); codeBox.style.cssText = 'font-size:64px;font-weight:700;letter-spacing:6px;text-align:center;margin:14px 0;color:#fff;word-break:break-all'; sh.appendChild(codeBox);
    var st = el('div', 'ppmuted'); st.style.cssText = 'font-size:21px;text-align:center;margin-bottom:8px'; sh.appendChild(st);
    var row = el('div', 'pprow'); sh.appendChild(row);
    function stText() {
      if (!SY.code()) { st.textContent = ''; return; }
      st.textContent = SY.err ? '⚠ Chưa đồng bộ được (' + SY.err + ') — kiểm tra mạng / máy chủ' : SY.last ? '✔ Đã đồng bộ lúc ' + new Date(SY.last).toLocaleTimeString() : 'Đang đồng bộ…';
    }
    function build() {
      clear(row);
      var has = !!SY.code(), first;
      codeBox.textContent = has ? SY.prettyCode() : '';
      codeBox.style.fontSize = (has && SY.code().length > 10) ? '44px' : '64px';
      codeBox.style.display = has ? '' : 'none';
      info.innerHTML = has
        ? 'Trên TV khác: bấm nút <b>tên tài khoản</b> (góc trên bên phải) → <b>Nhập mã khôi phục</b> và gõ mã này là tự vào đúng hồ sơ, không cần tên và mật khẩu. Hoặc <b>Đăng nhập</b> bằng tên + mật khẩu. Yêu thích, kênh đăng ký, danh sách phát, lịch sử và mục Đã phát giống nhau trên mọi TV. Tự động đồng bộ mỗi ' + SY.everyText() + ' (chỉnh trong Cài đặt). Bấm <b>Tùy chỉnh mã</b> để đổi sang mã dễ nhớ.'
        : 'Profile này chưa bật đồng bộ. Đặt mật khẩu để bật: dữ liệu được lưu trên đám mây và đăng nhập lại được ở TV khác.';
      stText();
      if (!has) {
        first = ppBtn(row, 'Đặt mật khẩu & bật đồng bộ', 'red', function () { Ovl.close(); enableCloudFor(pf); });
        ppBtn(row, 'Nhập mã khôi phục', '', function () { Ovl.close(); openAccForm('join'); });
      } else {
        first = ppBtn(row, 'Đồng bộ ngay', 'red', function () {
          st.textContent = 'Đang đồng bộ…';
          SY.now(function (e, r) { if (e && e.message !== 'busy') toast('Chưa đồng bộ được: ' + (e.message || 'lỗi mạng')); else toast(r && r.pulled ? 'Đã cập nhật dữ liệu từ TV khác' : 'Đã đồng bộ'); stText(); });
        });
        ppBtn(row, 'Tùy chỉnh mã', '', function () {
          Ovl.close();
          askText('Tùy chỉnh mã khôi phục', SY.code(), 'Đặt mã dễ nhớ: 6–20 ký tự chữ hoặc số, không dấu (VD: NHACBA2024). Mã mới thay hẳn mã cũ: dữ liệu giữ nguyên, các TV đang dùng mã cũ sẽ tự chuyển theo.', function (v) {
            toast('Đang đổi mã…');
            var typed = String(v || '').replace(/\s+/g, '').toUpperCase();
            SY.recode(v, function (e) {
              if (e) { var x = recodeWhy(e); noticeBox('KHÔNG ĐỔI ĐƯỢC MÃ', x.why, x.fix, 'bad', openSync); return; }
              var nc = SY.code(), cut = typed && typed !== nc;
              noticeBox('ĐỔI MÃ THÀNH CÔNG', 'Mã khôi phục mới của bạn là:', 'Dùng mã mới này để nhập trên TV khác. Dữ liệu vẫn giữ nguyên; TV nào còn dùng mã cũ sẽ tự chuyển sang mã mới ở lần đồng bộ kế tiếp.' +
                (cut ? ' Lưu ý: chữ có dấu và ký hiệu đã được bỏ đi, chỉ giữ chữ không dấu và số.' : ''), 'ok', openSync, SY.prettyCode());
            });
          }, function () { openSync(); });
        });
        ppBtn(row, 'Nhập mã khác', '', function () { Ovl.close(); openAccForm('join'); });
        ppBtn(row, 'Tắt đồng bộ', '', function () {
          Ovl.close();
          confirmBox('TẮT ĐỒNG BỘ?', SY.prettyCode(), 'TV này ngừng đồng bộ profile này. Dữ liệu trên TV vẫn giữ nguyên; hồ sơ trên đám mây không bị xoá, nhập lại mã hoặc đăng nhập bất cứ lúc nào để tiếp tục.',
            function () { SY.off(); toast('Đã tắt đồng bộ'); }, 'TẮT');
        });
      }
      ppBtn(row, 'Đóng', '', function () { Ovl.close(); });
      b.centre();
      return first;
    }
    var f = build();
    var prevSt = SY.onStatus, prevCode = SY.onCode;
    SY.onStatus = function () { if (sh.parentNode) stText(); if (prevSt) prevSt(); };
    SY.onCode = function (nc) {
      if (!sh.parentNode) { if (prevCode) prevCode(nc); return; }
      codeBox.textContent = SY.prettyCode(); codeBox.style.fontSize = SY.code().length > 10 ? '44px' : '64px';
      toast('Mã khôi phục đã được đổi sang ' + SY.prettyCode());
    };
    setTimeout(function () { focusEl(f); }, 30);
    if (SY.code()) SY.now(function () { });          // mở popup là kiểm tra ngay xem mã có bị đổi ở TV khác không
  }

  function openAccForm(kind) {
    var cloud = SY.configured(), act = PF.active();
    if (kind === 'create') {
      popForm({
        title: 'TẠO TÀI KHOẢN', width: 1100, x: 410, y: 30,
        hint: 'Mỗi tài khoản có Yêu thích, Kênh đăng ký, Lịch sử riêng (dùng chung cho cả chế độ MUSIC, KARAOKE và STUBE).' + (cloud ? ' Tên + mật khẩu dùng để đăng nhập lại ở TV khác. Mật khẩu chỉ để tránh trùng hồ sơ nên cứ đặt đơn giản.' : '') + (!PF.count() ? ' Dữ liệu đang có trên TV sẽ thuộc về tài khoản đầu tiên này (không mất gì).' : ''),
        fields: [{ label: 'Gõ tên tài khoản (VD: Ông Ba, Cô Lan, Phòng khách)', max: 20 }].concat(cloud ? [{ label: 'Gõ mật khẩu (3–40 ký tự, đơn giản)', max: 40 }] : []),
        icon: PF.count() % PF.ICONS.length, ok: 'Tạo tài khoản',
        extra: [{ text: 'Đăng nhập', fn: function () { Ovl.close(); openAccForm('login'); } }].concat(!PF.count() ? [{ text: 'Nhập mã khôi phục', fn: function () { Ovl.close(); openAccForm('join'); } }] : []),
        onOk: function (v, ctx, done) {
          var nm = cleanName(v[0]);
          if (!nm || (cloud && !SY.validName(nm))) { toast('Hãy gõ tên tài khoản (chữ hoặc số, tối đa 20 ký tự)'); done(); return; }
          if (PF.findByName(nm)) { toast('Trên TV này đã có tài khoản tên “' + nm + '”'); done(); return; }
          function created(code) {
            var r = PF.create(nm, ctx.icon);
            if (!r) { toast('Không tạo được tài khoản (bộ nhớ TV có thể đã đầy)'); done(); return; }
            if (r.reload) { if (code) PF.setPendingJoin(code); toast('Đã tạo tài khoản “' + nm + '”, đang chuyển sang…'); PF.reloadApp(); return; }
            refreshNav(); toast('Đã tạo tài khoản “' + nm + '”');
            if (code) SY.join(code, function (e) { toast(e ? 'Chưa bật được đồng bộ: ' + whyErr(e) : '✔ Đã bật đồng bộ cho “' + nm + '”', 3500); toAccount(); }); else toAccount();
          }
          if (!cloud) { created(null); return; }
          toast('Đang tạo tài khoản…');
          SY.registerAccount(nm, v[1], function (e, code) {
            if (e) { toast('Không tạo được tài khoản: ' + whyErr(e)); done(); }
            else if (!code) { toast('Tên “' + nm + '” đã có người dùng. Hãy chọn tên khác, hoặc chọn Đăng nhập nếu đó là tài khoản của bạn', 4500); done(); }
            else created(code);
          });
        }
      });
    } else if (kind === 'login') {
      popForm({
        title: 'ĐĂNG NHẬP HỒ SƠ',
        hint: 'Gõ tên và mật khẩu đã đặt khi tạo tài khoản (ở TV này hoặc TV khác). Có mã khôi phục thì không cần tên và mật khẩu: dùng “Nhập mã khôi phục”.',
        fields: [{ label: 'Tên profile', max: 20 }, { label: 'Mật khẩu', max: 40 }], ok: 'Đăng nhập',
        onOk: function (v, ctx, done) {
          if (!SY.configured()) { toast('Chưa cấu hình Supabase (file js/syncconfig.js)'); done(); return; }
          if (!SY.validName(v[0]) || !v[1]) { toast('Hãy gõ cả tên và mật khẩu'); done(); return; }
          toast('Đang đăng nhập…');
          SY.acctLogin(v[0], v[1], function (e, acc) {
            if (e) { toast('Không đăng nhập được: ' + whyErr(e)); done(); return; }
            if (!acc) { toast('Sai tên hoặc mật khẩu, thử lại'); done(); return; }
            SY.peek(acc.code, function (e2, info) { enterAccount(acc.name, acc.code, info ? info.icon : 0); });
          });
        }
      });
    } else if (kind === 'join') {
      popForm({
        title: 'Nhập mã khôi phục',
        hint: 'Gõ mã khôi phục đang hiện trên TV khác (không cần dấu gạch, chữ hoa/thường đều được).',
        fields: [{ label: '', max: 24 }], ok: 'Lưu',
        onOk: function (v, ctx, done) {
          if (!SY.configured()) { toast('Chưa cấu hình Supabase (file js/syncconfig.js)'); done(); return; }
          if (!SY.validCode(v[0])) { toast('Mã gồm 6–20 ký tự chữ hoặc số, kiểm tra lại'); done(); return; }
          toast('Đang kiểm tra mã…');
          SY.peek(v[0], function (e, info) {
            if (e) { toast('Không kiểm tra được mã: ' + whyErr(e)); done(); return; }
            if (!info) { toast('Mã này không tồn tại, kiểm tra lại'); done(); return; }
            enterAccount(info.name || ('Tài khoản ' + (PF.count() + 1)), info.code || v[0].toUpperCase().replace(/[^A-Z0-9]/g, ''), info.icon);
          });
        }
      });
    } else if (kind === 'recode') {
      popForm({
        title: 'Tuỳ chỉnh mã khôi phục',
        hint: 'Đổi mã tự tạo thành mã dễ nhớ: 6–20 chữ hoặc số, không dấu, không được trùng người khác (VD: NHACBA2024). Dữ liệu và tài khoản chuyển sang mã mới; mã cũ và các TV khác tự chuyển theo, không mất gì.',
        fields: [{ label: 'Mã mới (hiện tại: ' + SY.prettyCode() + ')', max: 20 }], ok: 'Đổi mã',
        onOk: function (v, ctx, done) {
          var nc = String(v[0] || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
          if (!SY.validCode(nc)) { toast('Mã gồm 6–20 ký tự chữ hoặc số, không dấu'); done(); return; }
          toast('Đang đổi mã…');
          SY.recode(nc, function (e) {
            if (e) { toast(e.taken ? 'Mã này đã có người dùng, hãy chọn mã khác' : 'Không đổi được mã: ' + whyErr(e), 4500); done(); return; }
            toast('✔ Đã đổi mã khôi phục sang ' + SY.prettyCode(), 4500); toAccount();
          });
        }
      });
    } else if (kind === 'setpass') {
      popForm({
        title: 'Đổi mật khẩu', hint: 'Gõ mật khẩu mới (3–40 ký tự, đơn giản). Từ nay đăng nhập ở TV khác bằng mật khẩu mới.',
        fields: [{ label: 'Mật khẩu mới', max: 40 }], ok: 'Đổi mật khẩu',
        onOk: function (v, ctx, done) {
          toast('Đang đổi mật khẩu…');
          SY.acctSetPass(SY.code(), v[0], function (e, ok) {
            if (e || !ok) { toast(e ? 'Không đổi được: ' + whyErr(e) : 'Không đổi được mật khẩu'); done(); return; }
            toast('✔ Đã đổi mật khẩu'); toAccount();
          });
        }
      });
    } else if (kind === 'enable' && act) {
      popForm({
        title: 'Bật đồng bộ cho “' + act.name + '”', hint: 'Đặt mật khẩu đơn giản 3–40 ký tự, dùng khi đăng nhập tài khoản này ở TV khác. Dữ liệu được lưu trên đám mây và có mã khôi phục.',
        fields: [{ label: 'Mật khẩu', max: 40 }], ok: 'Bật đồng bộ',
        onOk: function (v, ctx, done) {
          toast('Đang bật đồng bộ…');
          SY.registerAccount(act.name, v[0], function (e, code) {
            if (e) { toast('Không bật được: ' + whyErr(e)); done(); return; }
            if (!code) { toast('Tên “' + act.name + '” đã có người dùng. Hãy đổi tên tài khoản (Sửa) hoặc Đăng nhập nếu đó là hồ sơ của bạn', 5000); done(); return; }
            SY.join(code, function (e2) { toast(e2 ? 'Không đồng bộ được: ' + whyErr(e2) : '✔ Đã bật đồng bộ', 3500); toAccount(); });
          });
        }
      });
    } else if (kind === 'edit' && act) {
      popForm({
        title: 'SỬA PROFILE', width: 1100, x: 410, y: 30, hint: 'Đổi tên hoặc biểu tượng. Mật khẩu giữ nguyên.',
        fields: [{ label: 'Gõ tên (VD: Ông Ba, Cô Lan, Phòng khách)', max: 20, value: act.name }], icon: act.icon, ok: 'Lưu',
        extra: [{ text: 'Xoá profile này', fn: function (b) { if (!b._sure) { b._sure = true; b.textContent = 'Bấm OK lần nữa để xoá'; return; } PF.remove(act.id); toast('Đã xoá profile'); PF.reloadApp(); } }],
        onOk: function (v, ctx, done) {
          var nm = cleanName(v[0]);
          if (!nm || (cloud && !SY.validName(nm))) { toast('Hãy gõ tên tài khoản (chữ hoặc số, tối đa 20 ký tự)'); done(); return; }
          var other = PF.findByName(nm);
          if (other && other.id !== act.id) { toast('Trên TV này đã có tài khoản tên “' + nm + '”'); done(); return; }
          function fin() { PF.update(act.id, nm, ctx.icon); SY.schedule(); refreshNav(); toast('Đã lưu “' + nm + '”'); toAccount(); }
          if (SY.nkey(nm) === SY.nkey(act.name) || !SY.code()) { fin(); return; }
          toast('Đang đổi tên…');
          SY.acctRename(SY.code(), nm, function (e, ok) {
            if (e) { toast('Không đổi được tên: ' + whyErr(e)); done(); }
            else if (!ok) { toast('Tên “' + nm + '” đã có người dùng, hãy chọn tên khác'); done(); }
            else fin();
          });
        }
      });
    }
  }

  PAGES.account = function (root) {
    var act = PF.active(), code = SY.code(), cloud = SY.configured();
    root.appendChild(el('h1', 'ptitle', 'Tài khoản'));
    var card = el('div', 'acc'); root.appendChild(card);
    accCodeEl = accStEl = null;
    if (act) {
      var top = el('div', 'acctop'); card.appendChild(top);
      var em = el('span', 'accem', (PF.ICONS[act.icon] || PF.ICONS[0])[0]); em.style.background = (PF.ICONS[act.icon] || PF.ICONS[0])[1]; top.appendChild(em);
      top.appendChild(el('span', 'accname', act.name));
      if (code) {
        card.appendChild(el('div', 'acclbl', 'MÃ KHÔI PHỤC'));
        accCodeEl = el('div', 'acccode', SY.prettyCode()); card.appendChild(accCodeEl);
        accStEl = el('div', 'accst', syncText()); card.appendChild(accStEl);
        card.appendChild(el('div', 'acchint', 'Ở TV khác (hoặc chế độ MUSIC, KARAOKE): vào Tài khoản → Nhập mã khôi phục và gõ mã này là tự vào đúng hồ sơ, không cần tên và mật khẩu. Yêu thích, Kênh đăng ký, Lịch sử dùng chung cho cả 2 chế độ.'));
      } else card.appendChild(el('div', 'acchint', 'Tài khoản này chưa bật đồng bộ' + (cloud ? '. Bật đồng bộ để lưu dữ liệu trên đám mây và đăng nhập lại được ở TV khác.' : ' (chưa cấu hình máy chủ Supabase).') + ' Yêu thích, Kênh đăng ký, Lịch sử đang lưu trên TV này và dùng chung cho cả 2 chế độ.'));
    } else {
      card.appendChild(el('div', 'accname', 'Chưa có tài khoản'));
      card.appendChild(el('div', 'acchint', 'Tạo tài khoản để mỗi người có Yêu thích, Kênh đăng ký, Lịch sử riêng và đồng bộ giữa các TV. Dữ liệu đang có trên TV sẽ thuộc về tài khoản đầu tiên (không mất gì).'));
    }
    var list = el('div', 'slist'); root.appendChild(list);
    function row(label, val, fn) {
      var r = el('div', 'srow f'); r.tabIndex = -1; r.appendChild(el('span', 'sl', label)); r.appendChild(el('span', 'sv', val || '')); r._act = fn; list.appendChild(r); return r;
    }
    function form(kind) { return function () { openAccForm(kind); }; }
    if (act && code) {
      row('Đồng bộ ngay', '', function () { toast('Đang đồng bộ…'); SY.now(function (e) { toast(e ? 'Không đồng bộ được: ' + whyErr(e) : '✔ Đã đồng bộ', 3000); if (accStEl && accStEl.parentNode) accStEl.textContent = syncText(); }); });
      row('Tuỳ chỉnh mã khôi phục', 'đổi thành mã dễ nhớ', form('recode'));
      row('Đổi mật khẩu', '', form('setpass'));
    }
    if (act && !code && cloud) row('Bật đồng bộ (đặt mật khẩu)', '', form('enable'));
    if (act) row('Sửa tên / biểu tượng', '', form('edit'));
    PF.list().forEach(function (p) {
      if (act && p.id === act.id) return;
      row('⇄ Chuyển sang: ' + (PF.ICONS[p.icon] || PF.ICONS[0])[0] + ' ' + p.name, '', function () {
        toast('Đang chuyển sang tài khoản “' + p.name + '”…');
        if (PF.switchTo(p.id)) PF.reloadApp(); else toast('Không đổi được tài khoản (bộ nhớ TV có thể đã đầy)');
      });
    });
    row('Tạo tài khoản mới', '', form('create'));
    if (cloud) { row('Đăng nhập (tên + mật khẩu)', '', form('login')); row('Nhập mã khôi phục', '', form('join')); }
    else list.appendChild(el('div', 'empty', 'Chưa cấu hình Supabase: điền url và anonKey trong file js/syncconfig.js để đăng nhập và đồng bộ giữa các TV.'));
  };

  // ───────────── Trình phát (cơ chế phát lấy từ youtube-player-final29: js/play.js) ─────────────
  var Player = (function () {
    var root = $('player'), osd = $('osd'), panel = $('panel');
    var st = null, osdT = null, lastSave = 0, seekAcc = 0, seekT = null;
    var sb = [], sbSkipped = {}, sbDrawn = false;

    // "v" giữ nguyên giao diện của thẻ <video> (currentTime, duration, paused, playbackRate, play, pause) nhưng chạy qua Play
    var v = {
      play: function () { Play.resume(); },
      pause: function () { Play.pause(); }
    };
    Object.defineProperty(v, 'currentTime', { get: function () { return Play.pos || 0; }, set: function (x) { Play.seek(x); } });
    Object.defineProperty(v, 'duration', { get: function () { return Play.dur || 0; } });
    Object.defineProperty(v, 'paused', { get: function () { return !!Play.paused; } });
    Object.defineProperty(v, 'playbackRate', { get: function () { return Play.rate; }, set: function (x) { Play.setRate(x); } });

    Play.settings = function () { return { backend: S.backend || 'auto', playerUrl: S.playerUrl || '', maxHeight: S.quality === 'auto' ? 1080 : (parseInt(S.quality, 10) || 1080) }; };
    Play.init($('pbox'));

    function show(sel, on) { $(sel).className = on ? '' : 'hidden'; }
    function info(msg) { var t = $('osd-toast'); t.textContent = msg; t.className = ''; clearTimeout(info.t); info.t = setTimeout(function () { t.className = 'hidden'; }, 1800); }

    function keepAwake(on) { try { if (window.tizen && tizen.power) { if (on) tizen.power.request('SCREEN', 'SCREEN_NORMAL'); else tizen.power.release('SCREEN'); } } catch (e) {} }
    try { if (window.tizen && tizen.tvinputdevice) ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaFastForward', 'MediaRewind', 'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue', 'ChannelUp', 'ChannelDown'].forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) {} }); } catch (e) {}

    function open(item, queue, idx, opts) {
      opts = opts || {};
      st = { item: item, queue: queue || [item], idx: idx || 0, shorts: !!opts.shorts, token: opts.token || null, rand: opts.rand || null, rerr: 0, data: null, streams: null, w: null, retry: 0, seekTo: 0 };
      root.className = ''; mode = 'player'; panel.className = 'hidden'; osd.className = 'hidden';
      $('osd-spin').className = ''; sb = []; sbSkipped = {}; sbDrawn = false;
      document.body.classList.add('playing');
      load(item);
    }

    function histSave(pos, len) { var it = st.item; Lib.addHist({ id: it.id, title: it.title, channel: it.channel, channelId: it.channelId, thumb: it.thumb, duration: it.duration, secs: it.secs, short: it.short }, pos, len); }

    function load(item) {
      st.item = item; st.w = null; st.ryd = null; sb = []; sbSkipped = {}; sbDrawn = false; lastSave = Date.now();
      upHide();
      $('osd-title').textContent = item.title || '…'; $('osd-spin').className = '';
      $('osd-pos').style.width = '0'; $('osd-buf').style.width = '0'; clear($('osd-sb'));
      var prev = Lib.pos(item.id); st.seekTo = (prev && prev.pos > 10 && prev.len && prev.pos < prev.len - 30) ? prev.pos : 0;
      Play.load(item.id, st.seekTo);
      pinNext();
      Lib.resetCur(); histSave(st.seekTo, 0); randTop();
      setTimeout(function () { if (st && st.item === item) { var nx = peekNext(); if (nx) Play.prefetch(nx.id); } }, 1200);   // lấy sẵn link bài kế tiếp
      if (S.sponsorblock) YT.sponsorSegments(item.id, S.sbCats).then(function (l) { if (st && st.item.id === item.id) { sb = l; sbDrawn = false; } }).catch(function () {});
      // Thông tin / video liên quan: nếu không tải được thì chỉ mất phần thông tin, video vẫn phát
      YT.watchNext(item.id).then(function (w) {
        if (!st || st.item.id !== item.id) return;
        st.w = w;
        if (!item.title && w.title) { item.title = w.title; $('osd-title').textContent = w.title; }
        if (!item.channel && w.channel) { item.channel = w.channel.name; item.channelId = w.channel.id; }
        if (S.ryd) YT.ryd(item.id).then(function (r) { if (st && st.item.id === item.id) st.ryd = r; }).catch(function () {});
      }).catch(function () {});
    }

    // ── sự kiện từ máy phát ──
    Play.onEvent = function (kind, a, b) {
      if (!st) return;
      if (kind === 'ready') {
        st.rerr = 0; $('osd-spin').className = 'hidden'; keepAwake(true);
        if (S.speed && S.speed !== 1) Play.setRate(S.speed);
      } else if (kind === 'state') {
        if (a === 'buffering') $('osd-spin').className = '';
        else if (a === 'playing') { st.rerr = 0; $('osd-spin').className = 'hidden'; keepAwake(true); }
        else if (a === 'paused') osdShow(true);
      } else if (kind === 'pos') {
        onTime();
      } else if (kind === 'ended') {
        if (S.autoplay || st.shorts || st.rand) next(); else osdShow(true);
      } else if (kind === 'error') {
        $('osd-spin').className = 'hidden';
        info('Không phát được video này'); osdShow(true);
        if (st.rand) {   // phát ngẫu nhiên: lỗi thì tự qua video khác (dừng nếu lỗi liên tiếp > 5 lần)
          if (++st.rerr <= 5) { var s0 = st, id0 = st.item.id; setTimeout(function () { if (st === s0 && st.item.id === id0 && mode === 'player') next(); }, 2500); }
          else info('Nhiều video lỗi liên tiếp, đã dừng phát ngẫu nhiên');
        }
        try { console.log(Play.diag()); } catch (e) {}
        var dg = $('osd-diag'); if (dg) { dg.textContent = Play.diag(); dg.className = ''; clearTimeout(dg._t); dg._t = setTimeout(function () { dg.className = 'hidden'; }, 12000); }
      }
    };

    function onTime() {
      var t = v.currentTime, d = v.duration;
      if (Play.started) $('osd-spin').className = Play.buffering ? '' : 'hidden';
      if (d > 0) {
        $('osd-pos').style.width = Math.min(100, t / d * 100) + '%';
        if (!sbDrawn && sb.length) { sbDrawn = true; drawSB(); }
      }
      $('osd-time').textContent = YT.fmtDuration(t) + ' / ' + (d > 0 ? YT.fmtDuration(d) : 'TRỰC TIẾP');
      upTick(t, d);
      for (var i = 0; i < sb.length; i++) {
        var s = sb[i];
        if (t >= s.start && t < s.end - 0.3 && !sbSkipped[s.uuid]) {
          if (s.action === 'skip') { sbSkipped[s.uuid] = 1; v.currentTime = s.end; info('Bỏ qua: ' + catName(s.category)); }
        }
      }
      if (Date.now() - lastSave > 5000 && d > 0) { lastSave = Date.now(); histSave(t, d); }
    }
    function catName(c) { for (var i = 0; i < YT.SB_CATS.length; i++) if (YT.SB_CATS[i][0] === c) return YT.SB_CATS[i][1]; return c; }
    function drawSB() {
      var bar = $('osd-sb'); clear(bar); var d = v.duration || 0; if (!d) return;
      sb.forEach(function (s) {
        var c = '#0f0'; YT.SB_CATS.forEach(function (x) { if (x[0] === s.category) c = x[2]; });
        var seg = el('i'); seg.style.left = (s.start / d * 100) + '%'; seg.style.width = Math.max(0.3, (s.end - s.start) / d * 100) + '%'; seg.style.background = c; bar.appendChild(seg);
      });
    }

    function osdShow(keep) {
      osd.className = ''; clearTimeout(osdT);
      var onBtn = document.activeElement && document.activeElement.classList && document.activeElement.classList.contains('obtn');   // đang chọn nút dưới thanh thời gian: không tự ẩn
      if (!keep && !onBtn && !v.paused) osdT = setTimeout(function () { if (mode === 'player') osd.className = 'hidden'; }, 4000);
    }
    function toggle() { if (v.paused) v.play(); else v.pause(); osdShow(); }
    function seekBy(sec) {
      seekAcc += sec; clearTimeout(seekT);
      var d = v.duration || 0; var target = Math.max(0, Math.min(d || 1e9, v.currentTime + sec));
      v.currentTime = target; info((sec > 0 ? '⏩ +' : '⏪ ') + sec + 's'); osdShow();
    }
    /* ---- Sap het video: dong chu chay o dau man hinh + o thumbnail nho (goc phai duoi) cho video ke tiep, giong che do MUSIC / YouTube ---- */
    var UP_SEC = 20, upKey = '', upBanner = null, upCard = null;
    var pinV = {};
    function pinId() { var i = st.item.channelId || (st.w && st.w.channel && st.w.channel.id); return S.old && i && Pin.has(i) ? i : ''; }
    function pinNext() {
      if (st && st.rand) return null;   // phát ngẫu nhiên: không tự nối tiếp theo kênh
      var id = pinId(); if (!id) return null;
      var c = pinV[id];
      if (!c) { c = pinV[id] = { items: [] }; YT.channel(id).then(function (p) { p.items.forEach(function (x) { x.channel = x.channel || p.name; x.channelId = id; }); c.items = p.items; }).catch(function () { delete pinV[id]; }); }
      var l = c.items.filter(function (x) { return x.type === 'video' && !x.live && !isShort(x); }), at = -1;
      l.forEach(function (x, i) { if (x.id === st.item.id) at = i; });
      var done = st.done || {}, rest = l.slice(at + 1).concat(l.slice(0, at + 1));
      return rest.filter(function (x) { return x.id !== st.item.id && !done[x.id]; })[0] || null;
    }
    function peekNext() {
      if (!st || st.shorts) return null;
      if (st.rand) { var rc = st.queue[st.idx + 1]; return rc && rc.type === 'video' ? rc : null; }
      var same = pinNext(); if (same) return same;
      var cand = st.queue[st.idx + 1];
      if (cand && cand.type === 'video') return cand;
      if (st.w && st.w.related && st.w.related.items.length) {
        var seen = {}; Lib.hist().slice(0, 50).forEach(function (h) { seen[h.id] = 1; });
        return st.w.related.items.filter(function (x) { return x.type === 'video' && !seen[x.id]; })[0] || st.w.related.items.filter(function (x) { return x.type === 'video'; })[0] || null;
      }
      return null;
    }
    function upHide() {
      if (upBanner) upBanner.className = 'hidden';
      if (upCard) upCard.className = 'hidden';
      upKey = '';
    }
    function upTick(t, d) {
      var rem = d - t, n = (S.autoplay && d >= 40 && rem > 0 && rem <= UP_SEC && mode !== 'panel') ? peekNext() : null;
      if (!n) { if (upKey) upHide(); return; }
      if (!upBanner) {
        upBanner = el('div', 'hidden'); upBanner.id = 'up-banner'; upBanner.appendChild(el('span', 'mq'));
        upCard = el('div', 'hidden'); upCard.id = 'up-card';
        var th = el('div', 'uth'); th.appendChild(el('img')); upCard.appendChild(th);
        var tx = el('div', 'utx'); tx.appendChild(el('div', 'ul')); tx.appendChild(el('div', 'ut')); tx.appendChild(el('div', 'uc')); upCard.appendChild(tx);
        root.appendChild(upBanner); root.appendChild(upCard);
      }
      var key = n.id + '|' + n.title;
      if (key !== upKey) {
        upKey = key;
        var text = '▶  Video tiếp theo:  ' + (n.title || '') + (n.channel ? '  ·  ' + n.channel : '');
        var mq = upBanner.firstChild; mq.textContent = text;
        var secs = Math.max(10, Math.round((1920 + text.length * 19) / 170));
        mq.style.animation = 'none'; void mq.offsetWidth; mq.style.animation = 'upScroll ' + secs + 's linear infinite';
        var im = upCard.querySelector('img'); im.style.display = ''; im.onerror = function () { this.style.display = 'none'; };
        im.src = n.thumb || YT.defaultThumb(n.id);
        upCard.querySelector('.ut').textContent = n.title || '';
        upCard.querySelector('.uc').textContent = n.channel || '';
      }
      upCard.querySelector('.ul').textContent = 'VIDEO TIẾP THEO · ' + Math.max(1, Math.ceil(rem)) + 's';
      if (upBanner.className) upBanner.className = '';
      if (upCard.className) upCard.className = '';
    }

    function next() {
      if (st.shorts) {
        if (st.idx + 1 >= st.queue.length - 2 && st.token) { YT.shortsFeed(st.token).then(function (f) { st.queue = st.queue.concat(f.items); st.token = f.continuation; }); }
        if (st.idx + 1 < st.queue.length) { st.idx++; st.retry = 0; load(st.queue[st.idx]); } return;
      }
      if (st.rand) {
        var rn = st.queue[st.idx + 1];
        if (rn && rn.type === 'video') { st.idx++; st.retry = 0; load(rn); return; }
        var s1 = st; $('osd-spin').className = '';
        s1.rand.more(s1.queue).then(function (l) {
          if (st !== s1) return;
          if (!l.length) { $('osd-spin').className = 'hidden'; info('Không lấy được video để phát tiếp'); return; }
          s1.queue = s1.queue.concat(l); next();
        }).catch(function () { if (st === s1) { $('osd-spin').className = 'hidden'; info('Không lấy được video để phát tiếp'); } });
        return;
      }
      var same = pinNext();
      if (same) { st.done = st.done || {}; st.done[st.item.id] = 1; st.queue = st.queue.slice(0, st.idx + 1).concat([same]); st.idx++; st.retry = 0; load(same); return; }
      var cand = st.queue[st.idx + 1];
      if (cand && cand.type === 'video') { st.idx++; st.retry = 0; load(cand); return; }
      if (st.w && st.w.related.items.length) {
        var seen = {}; Lib.hist().slice(0, 50).forEach(function (h) { seen[h.id] = 1; });
        var r = st.w.related.items.filter(function (x) { return x.type === 'video' && !seen[x.id]; })[0] || st.w.related.items[0];
        if (r && r.type === 'video') { st.queue = [r]; st.idx = 0; st.retry = 0; load(r); return; }
      }
      info('Hết danh sách phát');
    }
    /** Phát ngẫu nhiên: còn < 4 video phía sau thì nối thêm 1 lượt trộn mới (vô hạn). */
    function randTop() {
      if (!st || !st.rand || st.randBusy || st.queue.length - st.idx - 1 >= 4) return;
      var s = st; s.randBusy = true;
      s.rand.more(s.queue).then(function (l) { if (st === s) s.queue = s.queue.concat(l); }).catch(function () { }).then(function () { s.randBusy = false; });
    }
    function refill(sess, list) {
      if (!st || st.rand !== sess || !list.length) return;
      var keep = st.queue.slice(0, st.idx + 2), seen = {};   // giữ nguyên bài kế tiếp (đã lấy sẵn link), chỉ trộn lại phần sau nó
      keep.forEach(function (x) { seen[x.id] = 1; });
      st.queue = keep.concat(list.filter(function (x) { return !seen[x.id]; }));
    }
    function prev() { if (v.currentTime > 5) { v.currentTime = 0; return; } if (st.idx > 0) { st.idx--; st.retry = 0; load(st.queue[st.idx]); } }
    function close() {
      Play.stop(); var dg = $('osd-diag'); if (dg) dg.className = 'hidden'; upHide();
      root.className = 'hidden'; panel.className = 'hidden'; document.body.classList.remove('playing'); mode = 'page'; keepAwake(false); st = null;
      setTimeout(function () { focusEl(document.activeElement && document.activeElement.classList.contains('f') ? document.activeElement : focusables(pageEl)[0]); }, 30);
    }

    // ── menu & panel ──
    function openMenu(title, opts, pick) {
      clear(panel); panel.className = 'menu'; mode = 'panel';
      panel.appendChild(el('h2', null, title));
      var box = el('div', 'mlist scroll'); panel.appendChild(box);
      opts.forEach(function (o) { var b = el('div', 'mitem f' + (o.on ? ' on' : ''), (o.on ? '✓ ' : '') + o.label); b.tabIndex = -1; b._act = function () { closePanel(); pick(o.value); }; box.appendChild(b); });
      setTimeout(function () { focusEl(focusables(panel)[0]); }, 30);
    }
    function closePanel() { panel.className = 'hidden'; mode = 'player'; try { document.activeElement.blur(); } catch (e) {} osdShow(); }

    function qualityMenu() {
      if (!st) return;
      var cur = S.quality, o = [{ label: 'Tự động (tối đa 1080p)', value: 'auto', on: cur === 'auto' }];
      ['1080', '720', '480', '360'].forEach(function (h) { o.push({ label: h + 'p', value: h, on: cur === h }); });
      openMenu('Chất lượng' + (Play.quality ? ' (đang phát ' + Play.quality + ')' : ''), o, function (val) {
        S.quality = val; saveS(); info('Chất lượng: ' + (val === 'auto' ? 'Tự động' : val + 'p'));
        if (Play.mode === 'iframe') Play.setQuality(val === 'auto' ? 1080 : parseInt(val, 10));
        else { var pos = v.currentTime; Play.load(st.item.id, pos > 3 ? pos : 0); $('osd-spin').className = ''; }
      });
    }
    function speedMenu() {
      var o = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2].map(function (s) { return { label: s + 'x', value: s, on: v.playbackRate === s }; });
      openMenu('Tốc độ phát', o, function (s) { v.playbackRate = s; info('Tốc độ ' + s + 'x' + (Play.mode === 'iframe' ? ' (cần player.html bản mới để áp dụng trong YouTube nhúng)' : '')); });
    }
    function infoPanel() {
      if (!st) return; clear(panel); panel.className = 'info'; mode = 'panel';
      var it = st.item, w = st.w;
      var head = el('div', 'ihead'); head.appendChild(el('h1', null, it.title));
      var sub = [it.channel || (st.streams && st.streams.author), w && w.views, w && w.date].filter(Boolean).join(' • ');
      head.appendChild(el('div', 'mt', sub));
      if (st.ryd) head.appendChild(el('div', 'mt', '👍 ' + YT.compact(st.ryd.likes) + '   👎 ' + YT.compact(st.ryd.dislikes) + '   ★ ' + st.ryd.rating.toFixed(2) + ' (Return YouTube Dislike)'));
      var acts = el('div', 'acts'); head.appendChild(acts);
      function act(label, fn) { var b = el('div', 'btn f', label); b.tabIndex = -1; b._act = fn; acts.appendChild(b); return b; }
      var cid = it.channelId || (st.streams && st.streams.channelId) || (w && w.channel.id);
      if (cid) {
        act('Mở kênh', function () { close(); go('channel', cid); });
        var sbtn = act(Lib.isSub(cid) ? '✓ Đã đăng ký' : '+ Đăng ký', function () { var on = Lib.toggleSub({ id: cid, name: it.channel || (w && w.channel.name) || '', avatar: w && w.channel.avatar }); sbtn.textContent = on ? '✓ Đã đăng ký' : '+ Đăng ký'; });
      }
      var fav = act(Lib.has('fav', it.id) ? '♥ Đã thích' : '♡ Yêu thích', function () { var on = Lib.toggle('fav', it); fav.textContent = on ? '♥ Đã thích' : '♡ Yêu thích'; });
      var lat = act(Lib.has('later', it.id) ? '✓ Trong “Xem sau”' : '+ Xem sau', function () { var on = Lib.toggle('later', it); lat.textContent = on ? '✓ Trong “Xem sau”' : '+ Xem sau'; });
      panel.appendChild(head);
      var body = el('div', 'ibody scroll'); panel.appendChild(body);
      var desc = el('div', 'desc f', (w && w.description) || (st.streams && st.streams.description) || ''); desc.tabIndex = -1; desc.setAttribute('data-scroll', '1'); body.appendChild(desc);
      // chương
      var ch = chapters((w && w.description) || (st.streams && st.streams.description) || '');
      if (ch.length) {
        body.appendChild(el('h2', null, 'Chương'));
        var cr = el('div', 'hrow'); body.appendChild(cr);
        ch.forEach(function (c) { var b = el('div', 'chip f', YT.fmtDuration(c.t) + '  ' + c.title); b.tabIndex = -1; b._act = function () { v.currentTime = c.t; closePanel(); }; cr.appendChild(b); });
      }
      body.appendChild(el('h2', null, 'Video liên quan'));
      var rr = el('div', 'hrow'); body.appendChild(rr);
      if (w) { var rel = w.related.items.filter(function (x) { return x.type === 'video'; }); rel.forEach(function (x, i) { var c = card(x, rel, i); c._act = function () { st.queue = rel; st.idx = i; st.retry = 0; closePanel(); load(x); }; rr.appendChild(c); }); }
      else rr.appendChild(el('div', 'loading', 'Đang tải…'));
      // bình luận
      if (w && w.commentsToken) {
        body.appendChild(el('h2', null, 'Bình luận'));
        var cl = el('div', 'comments'); body.appendChild(cl);
        var tok = w.commentsToken;
        var more = el('div', 'btn f', 'Tải bình luận'); more.tabIndex = -1; cl.appendChild(more);
        more._act = function () {
          if (!tok) return; more.textContent = 'Đang tải…';
          YT.comments(tok).then(function (p) {
            tok = p.continuation; cl.removeChild(more);
            p.items.forEach(function (c) { var d = el('div', 'cm f'); d.tabIndex = -1; d.appendChild(el('b', null, c.author + '  ')); d.appendChild(el('span', 'mt', c.when + (c.likes ? '  👍 ' + c.likes : ''))); d.appendChild(el('div', null, c.text)); cl.appendChild(d); });
            if (tok) { more.textContent = 'Tải thêm'; cl.appendChild(more); }
          }).catch(function () { more.textContent = 'Không tải được – thử lại'; });
        };
      }
      setTimeout(function () { focusEl(focusables(panel)[0]); }, 30);
    }
    function chapters(d) {
      var out = [], re = /^\s*(?:\d+[.)]\s*)?((?:\d{1,2}:)?\d{1,2}:\d{2})\s*[-–—:]?\s*(.+)$/;
      (d || '').split('\n').forEach(function (l) { var m = re.exec(l); if (m) out.push({ t: YT_dur(m[1]), title: m[2].trim() }); });
      return out.length >= 2 && out[0].t === 0 ? out : [];
    }
    function YT_dur(s) { var p = s.split(':'), t = 0; p.forEach(function (x) { t = t * 60 + parseInt(x, 10); }); return t; }

    function osdButtons() {
      var box = $('osd-btns'); clear(box);
      function b(label, fn) { var e = el('div', 'obtn f', label); e.tabIndex = -1; e._act = fn; box.appendChild(e); }
      b('⏮', prev); b('⏪ 10s', function () { seekBy(-10); }); b('⏯', toggle); b('10s ⏩', function () { seekBy(10); }); b('⏭', next);
      b('Chất lượng', qualityMenu); b('Tốc độ', speedMenu); b('Thông tin ▾', infoPanel);
    }
    osdButtons();

    function key(e) {
      var k = e.keyCode;
      if (mode === 'panel') {
        if (k === KEY.BACK || k === KEY.ESC || k === KEY.BS) { closePanel(); return true; }
        var dir = k === KEY.LEFT ? 'left' : k === KEY.RIGHT ? 'right' : k === KEY.UP ? 'up' : k === KEY.DOWN ? 'down' : null;
        if (dir) {
          var cur = document.activeElement;
          if (cur && cur.getAttribute && cur.getAttribute('data-scroll') && (dir === 'up' || dir === 'down')) {
            var sc = cur; var before = sc.scrollTop; sc.scrollTop += dir === 'down' ? 120 : -120;
            if (sc.scrollTop === before) move(panel, dir);
            return true;
          }
          move(panel, dir); return true;
        }
        if (k === KEY.ENTER) { var a = document.activeElement; if (a && a._act) a._act(); return true; }
        return true;
      }
      var inOsd = document.activeElement && document.activeElement.classList.contains('obtn');
      switch (k) {
        case KEY.BACK: case KEY.ESC: case KEY.BS:
          if (inOsd) { try { document.activeElement.blur(); } catch (x) {} osdShow(); return true; }
          if (!osd.classList.contains('hidden') && !v.paused && false) return true;
          close(); return true;
        case KEY.STOP: close(); return true;
        case KEY.PLAY: v.play(); osdShow(); return true;
        case KEY.PAUSE: v.pause(); return true;
        case KEY.PLAYPAUSE: toggle(); return true;
        case KEY.FF: seekBy(30); return true;
        case KEY.RW: seekBy(-30); return true;
        case KEY.CHUP: next(); return true;
        case KEY.CHDOWN: prev(); return true;
        case KEY.GREEN: speedMenu(); return true;
        case KEY.YELLOW: qualityMenu(); return true;
        case KEY.BLUE: infoPanel(); return true;
        case KEY.ENTER:
          if (inOsd) { document.activeElement._act(); return true; }
          toggle(); return true;
        case KEY.LEFT: case KEY.RIGHT:
          if (inOsd) { move(osd, k === KEY.LEFT ? 'left' : 'right'); osdShow(true); return true; }
          seekBy((k === KEY.LEFT ? -1 : 1) * (e.repeat ? 30 : 10)); return true;
        case KEY.UP:
          if (st && st.shorts) { prev(); return true; }
          if (inOsd) { try { document.activeElement.blur(); } catch (x) {} osdShow(); return true; }   // LÊN lần nữa: thoát khỏi hàng nút, về tua video
          osdShow(true); focusEl(focusables(osd)[2]); return true;
        case KEY.DOWN:
          if (st && st.shorts) { next(); return true; }
          if (inOsd) { infoPanel(); return true; }
          if (osd.classList.contains('hidden')) { osdShow(true); focusEl(focusables(osd)[2]); return true; }   // XUỐNG: hiện thanh và vào hàng nút (Chất lượng, Tốc độ, Thông tin…)
          osdShow(true); focusEl(focusables(osd)[2]); return true;
      }
      return false;
    }
    return { open: open, refill: refill, key: key, close: close, active: function () { return mode !== 'page'; } };
  })();

  // ───────────── Phím toàn cục ─────────────
  document.addEventListener('keydown', function (e) {
    var k = e.keyCode;
    if (Ovl.isOpen()) {
      var oa = document.activeElement;
      if (oa && oa.tagName === 'INPUT' && Ovl.has(oa) && !(k === KEY.LEFT || k === KEY.RIGHT || k === KEY.UP || k === KEY.DOWN || k === KEY.BACK || k === KEY.ESC || k === KEY.CHUP || k === KEY.CHDOWN || k === 33 || k === 34 || k === KEY.RED)) return;   // đang gõ trong popup: để IME / bàn phím của TV xử lý
      e.preventDefault(); Ovl.key(e); return;
    }
    if (mode !== 'page') { if (Player.key(e)) { e.preventDefault(); } return; }
    if (moving) { e.preventDefault(); moveKey(e); return; }
    var a = document.activeElement;
    if (k === KEY.CHUP || k === KEY.CHDOWN || k === KEY.RED || k === 33 || k === 34) { e.preventDefault(); if (a && a.tagName === 'INPUT') { try { a.blur(); } catch (x) {} } openQuickBar(); return; }
    if (drop) {
      var sbx = $('topq'), inDrop = drop.contains(a), inSearch = sbx.contains(a);
      if (k === KEY.BACK || k === KEY.ESC) { e.preventDefault(); closeDrop(); quiet = true; sbx.focus(); quiet = false; return; }
      if (a === $('qin') && (k === KEY.LEFT || k === KEY.RIGHT)) return;
      if (inSearch && k === KEY.DOWN && focusables(drop)[0]) { e.preventDefault(); focusEl(focusables(drop)[0]); return; }
      if (inDrop && (k === KEY.UP || k === KEY.DOWN || k === KEY.LEFT || k === KEY.RIGHT)) {
        e.preventDefault(); move(drop, k === KEY.UP ? 'up' : k === KEY.DOWN ? 'down' : k === KEY.LEFT ? 'left' : 'right');
        if (k === KEY.UP && document.activeElement === a) sbx.focus();
        return;
      }
      if (inDrop && k === KEY.ENTER && a._act) { e.preventDefault(); closeDrop(); a._act(); return; }
    }
    if (a && a.tagName === 'INPUT') {
      if (k === KEY.ENTER || k === KEY.BS) return; // để IME của TV xử lý
      if (k === KEY.BACK || k === KEY.ESC) { a.blur(); e.preventDefault(); return; }
    }
    var dir = k === KEY.LEFT ? 'left' : k === KEY.RIGHT ? 'right' : k === KEY.UP ? 'up' : k === KEY.DOWN ? 'down' : null;
    if (dir) {
      e.preventDefault();
      var inNav = a && a.closest && a.closest('#nav');
      var before = document.activeElement;
      if (inNav) {
        move($('nav'), dir);
        if (dir === 'down' && document.activeElement === before) focusEl(focusables(pageEl)[0]);
        return;
      }
      move(pageEl, dir);
      if (dir === 'up' && document.activeElement === before) focusEl(document.querySelector('.navitem.on') || focusables($('nav'))[0]);
      return;
    }
    if (k === KEY.ENTER) { if (a && a._act) { e.preventDefault(); a._act(); } return; }
    if (k === KEY.BACK || k === KEY.ESC || k === KEY.BS) {
      e.preventDefault();
      if (!back()) {
        if (window.ypExitBox) window.ypExitBox();      // hỏi Ở LẠI / ĐÓNG bằng hộp đỏ to giữa màn hình
        else { try { if (window.tizen) tizen.application.getCurrentApplication().exit(); } catch (x) {} }
      }
    }
  });

  // ───────────── Khởi động: nối với tài khoản + đồng bộ của chế độ MUSIC, KARAOKE ─────────────
  migrateOld();
  function flushAll() { try { K.History.flush(); } catch (e) { } }
  window.addEventListener('pagehide', flushAll);
  document.addEventListener('visibilitychange', function () { if (document.hidden) flushAll(); });
  K.ytLib = Lib;
  buildNav();
  var afterReload = false; try { afterReload = PF.takeFocusFlag(); } catch (e1) { }
  document.body.classList.toggle('old', !!S.old);
  K.onPins = function () { if (mode === 'page' && !Ovl.isOpen() && !drop && !document.querySelector('.tabs :focus')) refreshTabs(); };
  seedChannels();
  go(afterReload ? 'account' : S.old ? 'foryou' : 'trend', null, true);
  if (S.old && !afterReload) setTimeout(function () { Rand.start(); }, 700);   // mở app khi Old đã bật: phát ngẫu nhiên ngay   // mở chế độ YouTube: mặc định chip Thịnh hành
  try { PF.runPending(function (m) { toast(m, 4000); refreshNav(); }); } catch (e2) { }   // vừa đổi tài khoản / nhập mã xong -> làm nốt việc nhập mã đang chờ
  try { SY.start(); } catch (e3) { }
})();
