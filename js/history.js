/* Lich su nghe tu hoc (khong can dang nhap YouTube): ghi nho bai da nghe tren TV de lam Trang chu.
 * Moi muc: {id, t: tieu de, c: kenh, d: thoi luong (giay), n: so lan nghe (>= 20 giay moi tinh), l: lan nghe gan nhat (ms)}.
 * Luu trong localStorage (khoa yp_hist) nen KHONG mat khi cap nhat app, giong Yeu thich. */
(function () {
  'use strict';
  var K = window.K, store = K.store;

  var MAX = 400;                 // toi da bai nho
  var MIN_MS = 20000;            // nghe it nhat 20 giay (hoac 40% bai ngan) moi tinh la 1 lan nghe
  var list = null;               // cache trong bo nho
  var saveTimer = null;

  function slotOf(ts) { var h = new Date(ts).getHours(); return h >= 5 && h < 11 ? 0 : h >= 11 && h < 17 ? 1 : h >= 17 && h < 22 ? 2 : 3; }
  function load() {
    if (list) return list;
    var raw = store.get('hist', []), seen = {};
    list = [];
    (raw || []).forEach(function (o) {
      if (o && K.ID_RE.test(o.i || '') && !seen[o.i]) {
        seen[o.i] = 1;
        var sl = [0, 0, 0, 0];
        if (o.s && o.s.length === 4) sl = o.s.map(function (x) { return +x || 0; });
        else if ((o.n || 0) > 0 && o.l) sl[slotOf(o.l)] = 1;          // du lieu cu chua co khung gio: tam lay gio nghe gan nhat
        list.push({ id: o.i, t: o.t || '', c: o.c || '', d: o.d || 0, n: o.n || 0, l: o.l || 0, s: sl, m: o.m || 0 });
      }
    });
    return list;
  }

  function saveNow() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    store.set('hist', load().map(function (e) { return { i: e.id, t: e.t, c: e.c, d: e.d, n: e.n, l: e.l, s: e.s, m: e.m || 0 }; }));   // m = so lan nhap tu Takeout (app Android tao ra, da nam trong n) - giu nguyen de dong bo
  }
  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 1500);        // gom nhieu thay doi, tranh ghi lien tuc
  }

  function find(id) {
    var l = load();
    for (var i = 0; i < l.length; i++) if (l[i].id === id) return l[i];
    return null;
  }

  /** Qua MAX bai: bo bai nghe it va cu truoc (bai nghe tu 2 lan tro len duoc giu lai lau hon). */
  function prune() {
    var l = load();
    if (l.length <= MAX) return;
    l.sort(function (a, b) {
      var ka = a.n >= 2 ? 1 : 0, kb = b.n >= 2 ? 1 : 0;
      if (ka !== kb) return ka - kb;
      return a.l - b.l;
    });
    l.splice(0, l.length - MAX);
  }

  function enabled() { return K.settings.historyOn; }

  var H = K.History = {
    MAX: MAX,
    MIN_MS: MIN_MS,

    /** Bai vua bat dau phat that su (do nguoi dung chon; bai goi y tu dong 'SEED' va file USB khong ghi). */
    noteStart: function (item) {
      if (!item) return;
      try { K.Played.add(item); } catch (e) { }               // nut "Đã phát": ghi MỌI bài đã phát (kể cả bài tự đề xuất)
      item._pt = 0; item._lp = -1; item._hc = false;       // dem lai thoi gian nghe cho lan phat nay
      if (!enabled() || item.source === 'SEED' || !K.ID_RE.test(item.videoId || '')) return;
      var e = find(item.videoId);
      if (!e) { e = { id: item.videoId, t: '', c: '', d: 0, n: 0, l: 0, s: [0, 0, 0, 0], m: 0 }; load().push(e); }
      if (item.title && item.title.indexOf('YouTube · ') !== 0) e.t = item.title;
      if (item.channel) e.c = item.channel;
      if (item.durationSec) e.d = item.durationSec;
      e.l = Date.now();
      prune(); save();
    },

    /** Goi moi khi co vi tri phat moi (moi 0,5 giay). Cong don thoi gian nghe THAT (tua khong tinh). */
    notePos: function (item, posMs, durMs) {
      if (!item || item._hc || !enabled() || item.source === 'SEED') return;
      var e = find(item.videoId);
      if (!e) return;
      if (item._lp >= 0) {
        var dt = posMs - item._lp;
        if (dt > 0 && dt <= 4000) item._pt += dt;
      }
      item._lp = posMs;
      var need = durMs > 0 ? Math.min(MIN_MS, durMs * 0.4) : MIN_MS;
      if (item._pt >= need) {
        item._hc = true; e.n++; e.l = Date.now(); if (!e.s) e.s = [0, 0, 0, 0]; e.s[slotOf(e.l)]++;
        save();
        if (item.title && item.title.indexOf('YouTube · ') !== 0 && !e.t) e.t = item.title;
      }
    },

    SLOT_NAMES: ['buổi sáng', 'buổi trưa – chiều', 'buổi tối', 'đêm khuya'],
    slotNow: function () { return slotOf(Date.now()); },
    /** Bai hay nghe dung vao khung gio nay (sang / trua-chieu / toi / khuya). skip: {id:1}. */
    forSlot: function (slot, max, skip) {
      skip = skip || {};
      return load().filter(function (e) {
        if (e.n < 1 || skip[e.id] || !e.s || e.s[slot] < 1) return false;
        var tot = e.s[0] + e.s[1] + e.s[2] + e.s[3];
        return tot > 0 && e.s[slot] / tot >= 0.4;
      }).sort(function (a, b) { return b.s[slot] - a.s[slot] || b.n - a.n || b.l - a.l; }).slice(0, max || 6);
    },
    all: function () { return load().slice(); },

    /** Cap nhat ten / kenh / thoi luong cua bai da co (che do YOUTUBE biet ten bai muon hon luc bat dau phat). */
    touchMeta: function (item) {
      var e = item && find(item.videoId);
      if (!e) return;
      var ch = false;
      if (item.title && item.title.indexOf('YouTube · ') !== 0 && e.t !== item.title) { e.t = item.title; ch = true; }
      if (item.channel && e.c !== item.channel) { e.c = item.channel; ch = true; }
      if (item.durationSec && e.d !== item.durationSec) { e.d = item.durationSec; ch = true; }
      if (ch) save();
    },
    /** Nhap lich su cu (che do YOUTUBE ban truoc): [{id, t, c, d, l}] -> moi bai tinh la da nghe 1 lan, bo qua bai da co. */
    importOld: function (arr) {
      var added = 0;
      (arr || []).forEach(function (o) {
        if (!o || !K.ID_RE.test(o.id || '') || find(o.id)) return;
        var l = +o.l || Date.now(), s = [0, 0, 0, 0]; s[slotOf(l)] = 1;
        load().push({ id: o.id, t: o.t || '', c: o.c || '', d: +o.d || 0, n: 1, l: l, s: s, m: 0 });
        added++;
      });
      if (added) { prune(); saveNow(); }
      return added;
    },
    count: function () { return load().length; },
    has: function (id) { return !!find(id); },
    plays: function (id) { var e = find(id); return e ? e.n : 0; },
    isHeard: function (id) { var e = find(id); return !!e && e.n > 0; },

    remove: function (id) {
      var l = load();
      for (var i = 0; i < l.length; i++) if (l[i].id === id) { l.splice(i, 1); saveNow(); return true; }
      return false;
    },
    clear: function () { list = []; saveNow(); },

    /** Chuyen 1 muc thanh "hit" de ve bang the bai nhu ket qua tim kiem. */
    toHit: function (e, mode) {
      var h = { videoId: e.id, title: e.t || 'YouTube · ' + e.id, channel: e.c, durationSec: e.d || 0, kind: 'video', thumb: '', count: 0,
        views: '', ago: '', desc: '', avatar: '', badges: [], live: false, verified: false };
      if (mode === 'recent') h.ago = H.agoText(e.l);
      else if (mode === 'top') h.views = 'Đã nghe ' + e.n + ' lần';
      return h;
    },

    /** Nghe gan day nhat truoc. Chi tinh bai da nghe that (n >= 1). */
    recent: function (max) {
      return load().filter(function (e) { return e.n > 0; }).sort(function (a, b) { return b.l - a.l; }).slice(0, max || 12);
    },
    /** Nghe nhieu nhat (n giam dan; bang nhau thi bai moi hon truoc). skip: {id:1} cac bai bo qua. */
    top: function (max, skip) {
      skip = skip || {};
      return load().filter(function (e) { return e.n > 0 && !skip[e.id]; })
        .sort(function (a, b) { return b.n - a.n || b.l - a.l; }).slice(0, max || 12);
    },
    /** Kenh nghe nhieu nhat: [{name, plays, vid (bai nghe nhieu nhat cua kenh)}] - de tu hoc kenh yeu thich. */
    topChannels: function (max) {
      var by = {};
      load().forEach(function (e) {
        if (!e.c || e.n < 1) return;
        var k = K.norm(e.c);
        var o = by[k] || (by[k] = { name: e.c, plays: 0, vid: e.id, vn: -1 });
        o.plays += e.n;
        if (e.n > o.vn) { o.vn = e.n; o.vid = e.id; }
      });
      return Object.keys(by).map(function (k) { return by[k]; })
        .sort(function (a, b) { return b.plays - a.plays; }).slice(0, max || 5);
    },

    /** "5 phut truoc", "2 gio truoc", "3 ngay truoc"... */
    agoText: function (ts) {
      if (!ts) return '';
      var m = Math.floor((Date.now() - ts) / 60000);
      if (m < 1) return 'Vừa xong';
      if (m < 60) return m + ' phút trước';
      var h = Math.floor(m / 60);
      if (h < 24) return h + ' giờ trước';
      var d = Math.floor(h / 24);
      if (d < 30) return d + ' ngày trước';
      var mo = Math.floor(d / 30);
      return mo < 12 ? mo + ' tháng trước' : Math.floor(mo / 12) + ' năm trước';
    },

    flush: saveNow,
    /** Doc lai tu bo nho may (sau khi dong bo ve du lieu moi). */
    reload: function () { if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; } list = null; plist = null; }
  };

  /* Nhat ky "Da phat": moi bai YouTube da bat dau phat (khong loc thoi gian nghe), moi nhat truoc, toi da 300 bai.
   * Phat lai bai cu thi bai do len dau va tang dem. Luu localStorage (khoa yp_played), ton tai qua cac lan cap nhat app. */
  var PL_MAX = 300, plist = null;
  function plLoad() {
    if (plist) return plist;
    var raw = store.get('played', []), seen = {};
    plist = [];
    (Array.isArray(raw) ? raw : []).forEach(function (o) {
      if (o && K.ID_RE.test(o.i || '') && !seen[o.i]) { seen[o.i] = 1; plist.push({ id: o.i, t: o.t || '', c: o.c || '', d: o.d || 0, l: o.l || 0, n: o.n || 1, s: (o.s && o.s.length === 4) ? o.s : null }); }
    });
    return plist;
  }
  function plSave() { store.set('played', plLoad().map(function (e) { var o = { i: e.id, t: e.t, c: e.c, d: e.d, l: e.l, n: e.n }; if (e.s) o.s = e.s; return o; })); }   // s = khung gio (app Android ghi), giu nguyen de dong bo
  K.Played = {
    add: function (item) {
      if (!item || !K.settings.historyOn || !K.ID_RE.test(item.videoId || '')) return;
      var l = plLoad(), e = null, i;
      for (i = 0; i < l.length; i++) if (l[i].id === item.videoId) { e = l.splice(i, 1)[0]; break; }
      if (!e) e = { id: item.videoId, t: '', c: '', d: 0, l: 0, n: 0, s: null };
      if (item.title && item.title.indexOf('YouTube · ') !== 0) e.t = item.title;
      if (item.channel) e.c = item.channel;
      if (item.durationSec) e.d = item.durationSec;
      e.l = Date.now(); e.n++;
      l.unshift(e);
      if (l.length > PL_MAX) l.length = PL_MAX;
      plSave();
    },
    all: function () { return plLoad().slice(); },
    /** Ten kenh/ca si cua cac bai vua phat (moi nhat truoc, khong trung), toi da max. */
    channels: function (max) {
      var out = [], seen = {}, l = plLoad();
      for (var i = 0; i < l.length && out.length < (max || 3); i++) {
        var k = K.norm(l[i].c || '').trim();
        if (k && !seen[k]) { seen[k] = 1; out.push(l[i].c); }
      }
      return out;
    },
    count: function () { return plLoad().length; },
    remove: function (id) { var l = plLoad(); for (var i = 0; i < l.length; i++) if (l[i].id === id) { l.splice(i, 1); plSave(); return true; } return false; },
    clear: function () { plist = []; plSave(); }
  };

  /** Doi "2 gio truoc" / "3 days ago" cua YouTube ra so phut (de sap xep bai moi). Khong hieu -> 1e9 (xuong cuoi). */
  K.agoMinutes = function (t) {
    var s = K.norm(t || ''), m = /(\d+)/.exec(s);
    if (!m) return /vua xong|just now|streamed|truc tiep/.test(s) ? 0 : 1e9;
    var n = parseInt(m[1], 10), u = 1e9;
    if (/giay|second/.test(s)) u = 1 / 60;
    else if (/phut|minute/.test(s)) u = 1;
    else if (/gio|hour/.test(s)) u = 60;
    else if (/ngay|day/.test(s)) u = 1440;
    else if (/tuan|week/.test(s)) u = 10080;
    else if (/thang|month/.test(s)) u = 43200;
    else if (/nam|year/.test(s)) u = 525600;
    return u >= 1e9 ? 1e9 : n * u;
  };
})();
