/* Dong bo giua cac TV (Tizen + Android) bang "Ma dong bo" 8 ky tu, qua Supabase (ham RPC sync_get / sync_put + ho so acct_* + doi ma sync_rename_code, xem supabase_sync.sql - 1 file dung chung voi app Android).
 * Ca app Tizen va app Android dung CHUNG 1 dinh dang du lieu (v2) nen dung chung 1 ma la thay chung du lieu:
 *  - Yeu thich: Video (favs), Danh sach phat (favpl), Kenh dang ky (chs).
 *    Moi nhom la 1 "danh sach": ban nao sua SAU CUNG thang (xoa 1 muc cung duoc dong bo). Lan dau nhap ma thi GOP du lieu hai ben.
 *  - Lich su nghe (hist) + Da phat (played): tron theo tung bai (lan nghe cuoi moi nhat, so lan nghe lon nhat).
 *    Xoa lich su / xoa 1 bai khoi lich su cung duoc dong bo (hch/hcp = thoi diem xoa het, rm = bia mo cho tung bai).
 * Ma luu o localStorage (yp_synccode). Tat dong bo = xoa ma tren TV nay (du lieu tren may chu khong bi xoa).
 * Dinh dang v2 (cot data cua bang sync_rooms):
 *  { v:2, t, c:{ favs:{ts,d:[{id,t,c,d}]}, favpl:{ts,d:[{i,n,p,c,th,ts,h,it:[{id,t,c,d}]}]}, chs:{ts,d:[{n,i,v,a,s}]} },
 *    hch, hcp, rm:{"h:<id>":ms,"p:<id>":ms}, hist:[{i,t,c,d,n,m,l,s?}], played:[{i,t,c,d,n,l,s?}] }
 *  n = tong so lan nghe (da gom ca lan nhap tu Takeout), m = phan nhap tu Takeout (chi Android tao ra), s = so lan nghe theo 4 khung gio. */
(function () {
  'use strict';
  var K = window.K, store = K.store;

  var COLLS = ['favs', 'favpl', 'chs'];
  var RAWKEY = { favs: 'favs', favpl: 'favpls', chs: 'favchans' };     // nhom -> khoa trong localStorage (yp_<khoa>)
  var CAP = { favs: 300, favpl: 300, chs: 800 };                       // = gioi han cua app Android
  var ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';                      // bo ky tu de nham I O 0 1 (giong Android)
  var HIST_CLOUD = 1500, PLAYED_CLOUD = 600, HIST_LOCAL = 400, PLAYED_LOCAL = 300;
  var RM_TTL = 120 * 86400000;
  var UC_RE = /^UC[A-Za-z0-9_-]{22}$/;

  var applying = false, busy = false, pushTimer = null, loopTimer = null, again = false;
  var S = K.Sync = { onStatus: null, onCode: null, last: 0, err: '' };   // onCode(maMoi): goi khi TV khac doi ma va TV nay tu chuyen theo

  function arr(x) { return Array.isArray(x) ? x : []; }
  function num(x) { x = +x; return x > 0 ? x : 0; }
  function str(x) { return x == null ? '' : String(x); }
  function norm(c) { return String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); }
  function pretty(c) { c = norm(c); return c.length === 8 ? c.substring(0, 4) + '-' + c.substring(4) : c; }   // ma tu dat (6-20 ky tu) hien nguyen
  /* Khoa so khop ten kenh: giong TextNorm.norm cua app Android (bo dau, chu thuong, chi con chu + so) */
  function nkey(s) { return K.norm(s).replace(/[^a-z0-9]+/g, ' ').replace(/^ +| +$/g, ''); }

  /* ---------------------------------------------------------------- Cau hinh + ma */
  function cfg() { var c = K.SyncConfig || {}; return { url: str(c.url).replace(/\/+$/, '').replace(/\/rest\/v1$/, ''), key: str(c.anonKey) }; }   // chap nhan ca URL dan thieu/thua duoi /rest/v1
  S.configured = function () { var c = cfg(); return /^https?:\/\//i.test(c.url) && c.key.length > 0; };
  S.code = function () { var c = norm(store.get('synccode', '')); return c.length >= 6 && c.length <= 20 ? c : ''; };
  S.prettyCode = function () { return pretty(S.code()); };
  S.enabled = function () { return S.configured() && !!S.code(); };
  S.newCode = function () {
    var out = '', b;
    try { b = new Uint8Array(8); (window.crypto || window.msCrypto).getRandomValues(b); } catch (e) { b = null; }
    for (var i = 0; i < 8; i++) out += ALPHA.charAt((b ? b[i] : Math.floor(Math.random() * 256)) % ALPHA.length);
    return out;
  };
  /** Ma hop le: 6-20 ky tu chu A-Z / so 0-9 (ma tu dat tuy y; ma app tu tao luon 8 ky tu). Ma cang ngan / de doan cang de bi nguoi la nhap trung. */
  S.validCode = function (c) { c = norm(c); return c.length >= 6 && c.length <= 20; };

  /* ---------------------------------------------------------------- Trang thai dong bo (thoi diem sua tung nhom, thoi diem xoa lich su, bia mo) */
  var rawSet = store.set;
  function ts() {
    var t = store.get('sync_ts', {}) || {};
    if (!store.get('sync_v2', false)) {            // chuyen ten khoa cu (favchans/favpls) sang ten nhom moi
      var o = { favs: num(t.favs), favpl: num(t.favpls || t.favpl), chs: num(t.favchans || t.chs) };
      rawSet.call(store, 'sync_ts', o); rawSet.call(store, 'sync_v2', true);
      return o;
    }
    return t;
  }
  function setTs(k, v) { var t = ts(); t[k] = v; rawSet.call(store, 'sync_ts', t); }

  store.set = function (key, val) {
    rawSet.call(store, key, val);
    if (applying) return;
    for (var c in RAWKEY) if (RAWKEY[c] === key) { setTs(c, Date.now()); S.schedule(); return; }
    if (key === 'hist' || key === 'played' || key === 'ytpins') S.schedule();
  };
  function wrapClear(obj, key) {
    var o = obj && obj.clear; if (!o) return;
    obj.clear = function () { var r = o.apply(obj, arguments); if (!applying) { rawSet.call(store, key, Date.now()); S.schedule(); } return r; };
  }
  function wrapRemove(obj, prefix) {
    var o = obj && obj.remove; if (!o) return;
    obj.remove = function (id) {
      var r = o.apply(obj, arguments);
      if (!applying && r) { var rm = store.get('sync_rm', {}) || {}; rm[prefix + id] = Date.now(); rawSet.call(store, 'sync_rm', rm); S.schedule(); }
      return r;
    };
  }
  wrapClear(K.History, 'sync_hch'); wrapClear(K.Played, 'sync_hcp');
  wrapRemove(K.History, 'h:'); wrapRemove(K.Played, 'p:');

  /* ---- Chu ky tu dong dong bo (mac dinh 1 phut, chinh trong Cai dat). Luu chung cho ca TV, khong theo profile. ---- */
  var EVERY = [30, 60, 120, 300, 600, 1800];
  S.EVERY = EVERY;
  S.every = function () { var v = num(store.get('sync_every', 60)); return EVERY.indexOf(v) >= 0 ? v : 60; };
  S.setEvery = function (sec) { rawSet.call(store, 'sync_every', EVERY.indexOf(sec) >= 0 ? sec : 60); S.start(); };
  S.everyText = function (sec) { sec = sec || S.every(); return sec < 60 ? sec + ' giây' : sec / 60 + ' phút'; };

  S.schedule = function () {
    if (!S.enabled()) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { S.now(); }, 6000);
  };

  /* ---------------------------------------------------------------- Chuyen doi du lieu may <-> dinh dang chung */
  function toCanon(k, raw) {
    var out = [];
    arr(raw).forEach(function (o) {
      if (!o) return;
      if (k === 'favs') {
        if (o.id) out.push({ id: str(o.id), t: str(o.t), c: str(o.c), d: num(o.d) });
      } else if (k === 'favpl') {
        if (!o.i) return;
        var yt = o.k === 'yt', it = [];
        if (!yt) arr(o.v).forEach(function (a) { if (a && a[0]) it.push({ id: str(a[0]), t: str(a[1]), c: str(a[2]), d: num(a[3]) }); });
        out.push({ i: str(o.i), n: str(o.n), p: yt ? str(o.y) : '', c: num(o.c) || it.length, th: str(o.a), ts: num(o.s), h: str(o.h), it: it });
      } else {
        if (!o.id) return;
        var uc = UC_RE.test(str(o.id));
        out.push({ n: str(o.t), i: uc ? str(o.id) : '', v: uc ? '' : str(o.id), a: str(o.a), s: str(o.s) });
      }
    });
    return out;
  }
  function fromCanon(k, list) {
    var out = [];
    arr(list).forEach(function (o) {
      if (!o) return;
      if (k === 'favs') {
        if (o.id) out.push({ id: str(o.id), t: str(o.t), c: str(o.c), d: num(o.d) });
      } else if (k === 'favpl') {
        if (!o.i) return;
        var yt = !!o.p, v = [];
        if (!yt) arr(o.it).forEach(function (x) { if (x && x.id) v.push([str(x.id), str(x.t), str(x.c), num(x.d)]); });
        if (!yt && !v.length) return;
        out.push({ i: str(o.i), k: yt ? 'yt' : 'list', n: str(o.n), y: yt ? str(o.p) : '', h: str(o.h), c: num(o.c) || v.length, a: str(o.th), s: num(o.ts), v: v });
      } else {
        var id = str(o.i) || str(o.v);
        if (id) out.push({ id: id, t: str(o.n), s: str(o.s), a: str(o.a) });
      }
    });
    return out.slice(0, CAP[k]);
  }
  function keyOf(k, o) {
    if (k === 'favs') return str(o.id);
    if (k === 'favpl') return o.p ? 'p:' + o.p : 'i:' + o.i;
    return nkey(o.n) || str(o.i) || str(o.v);
  }
  function slotsOf(s) { return arr(s).length === 4 ? [num(s[0]), num(s[1]), num(s[2]), num(s[3])] : null; }
  function histOf(o) {
    var e = { i: str(o.i), t: str(o.t), c: str(o.c), d: num(o.d), n: num(o.n), m: num(o.m), l: num(o.l) };
    var s = slotsOf(o.s); if (s) e.s = s;
    return e;
  }
  function playedOf(o) {
    var e = { i: str(o.i), t: str(o.t), c: str(o.c), d: num(o.d), n: num(o.n) || 1, l: num(o.l) };
    var s = slotsOf(o.s); if (s) e.s = s;
    return e;
  }

  function localBlob() {
    var t = ts(), c = {}, hist = [], played = [];
    COLLS.forEach(function (k) { c[k] = { ts: num(t[k]), d: toCanon(k, store.get(RAWKEY[k], [])) }; });
    arr(store.get('hist', [])).forEach(function (o) { if (o && K.ID_RE.test(str(o.i)) && num(o.n) > 0) hist.push(histOf(o)); });    // bai moi bat dau phat (n = 0) chua tinh la da nghe -> chua dong bo
    arr(store.get('played', [])).forEach(function (o) { if (o && K.ID_RE.test(str(o.i))) played.push(playedOf(o)); });
    return { v: 2, t: Date.now(), pins: store.get('ytpins', {}) || {}, c: c, hch: num(store.get('sync_hch', 0)), hcp: num(store.get('sync_hcp', 0)), rm: store.get('sync_rm', {}) || {}, hist: hist, played: played };
  }

  /** Doc + lam sach ban tren may chu. Khong phai dinh dang v2 -> null (coi nhu chua co du lieu). */
  function cleanRemote(j) {
    if (!j || j.v !== 2 || !j.c) return null;
    var c = {};
    COLLS.forEach(function (k) { if (j.c[k]) c[k] = { ts: num(j.c[k].ts), d: arr(j.c[k].d) }; });
    var hist = [], played = [];
    arr(j.hist).forEach(function (o) { if (o && o.i) hist.push(histOf(o)); });
    arr(j.played).forEach(function (o) { if (o && o.i) played.push(playedOf(o)); });
    return { v: 2, t: num(j.t), pins: j.pins || {}, c: c, hch: num(j.hch), hcp: num(j.hcp), rm: j.rm || {}, hist: hist, played: played };
  }

  /* ---------------------------------------------------------------- Gop */
  function unionList(k, a, b) {
    var seen = {}, out = [];
    arr(a).concat(arr(b)).forEach(function (e) {
      if (!e) return;
      var key = keyOf(k, e); if (!key) return;
      var x = seen[key];
      if (!x) { seen[key] = e = JSON.parse(JSON.stringify(e)); out.push(e); return; }
      for (var f in e) if (!Array.isArray(e[f]) && (x[f] === undefined || x[f] === '' || x[f] === 0) && e[f]) x[f] = e[f];   // muc trung: dien not o trong
    });
    return out;
  }
  /** Ban local thang: giu danh sach local, nhung bo sung thong tin (ma kenh, avatar...) ma ban kia co. */
  function enrich(k, ld, rd) {
    if (k !== 'chs') return ld;
    var by = {};
    arr(rd).forEach(function (e) { var key = keyOf(k, e); if (key) by[key] = e; });
    return arr(ld).map(function (e) {
      var r = by[keyOf(k, e)], o = JSON.parse(JSON.stringify(e));
      if (r) for (var f in r) if (!o[f] && r[f]) o[f] = r[f];
      return o;
    });
  }
  function good(t) { return !!t && String(t).indexOf('YouTube · ') !== 0; }
  function mergeEntry(x, y) {
    var nw = x.l >= y.l ? x : y, old = nw === x ? y : x, o = {};
    o.i = nw.i;
    o.t = good(nw.t) ? nw.t : good(old.t) ? old.t : (nw.t || old.t || '');
    o.c = nw.c || old.c || '';
    o.d = nw.d || old.d || 0;
    o.n = Math.max(x.n, y.n); o.l = Math.max(x.l, y.l);
    if (x.m !== undefined || y.m !== undefined) o.m = Math.max(x.m || 0, y.m || 0);
    if (x.s && y.s) o.s = [0, 1, 2, 3].map(function (q) { return Math.max(x.s[q], y.s[q]); });
    else if (x.s || y.s) o.s = x.s || y.s;
    return o;
  }
  function alive(e, hc, rm, pre) {
    if (hc > 0 && e.l <= hc) return false;
    var r = num(rm[pre + e.i]);
    return !(r && e.l <= r);
  }
  /** Gop theo tung bai, bo bai da xoa. Tra ve danh sach DAY DU, da xep (moi nhat / nghe nhieu truoc). */
  function mergeList(a, b, pre, hc, rm, byCount) {
    var map = {}, out = [];
    arr(a).concat(arr(b)).forEach(function (e) {
      if (!e || !e.i || !alive(e, hc, rm, pre)) return;
      map[e.i] = map[e.i] ? mergeEntry(map[e.i], e) : e;
    });
    for (var id in map) out.push(map[id]);
    out.sort(function (x, y) {
      if (byCount) { var kx = x.n >= 2 ? 1 : 0, ky = y.n >= 2 ? 1 : 0; if (kx !== ky) return ky - kx; }
      return (y.l - x.l) || (x.i < y.i ? -1 : x.i > y.i ? 1 : 0);
    });
    return out;
  }
  function sameList(a, b) {
    a = arr(a); b = arr(b);
    if (a.length !== b.length) return false;
    var m = {}, i;
    for (i = 0; i < a.length; i++) m[a[i].i] = a[i];
    for (i = 0; i < b.length; i++) { var x = m[b[i].i], e = b[i]; if (!x || x.n !== e.n || (x.m || 0) !== (e.m || 0) || x.l !== e.l) return false; }
    return true;
  }
  function sameRm(a, b) {
    a = a || {}; b = b || {};
    var ka = Object.keys(a), kb = Object.keys(b);
    if (ka.length !== kb.length) return false;
    for (var i = 0; i < ka.length; i++) if (num(a[ka[i]]) !== num(b[ka[i]])) return false;
    return true;
  }
  function js(x) { return JSON.stringify(x); }

  /** Gop ban local L voi ban may chu R (co the null). first = lan dau nhap ma. Tra ve { blob: ban moi, plan: can ghi gi o dau } */
  function merge(L, R, first, now) {
    var plan = { push: false, apply: {}, hist: false, played: false, pulled: false };
    var M = { v: 2, t: now, c: {}, hch: Math.max(L.hch, R ? R.hch : 0), hcp: Math.max(L.hcp, R ? R.hcp : 0), rm: {}, hist: [], played: [] };
    [L.rm, R ? R.rm : null].forEach(function (src) {
      for (var k in (src || {})) { var v = num(src[k]); if (v && now - v < RM_TTL) M.rm[k] = Math.max(M.rm[k] || 0, v); }
    });
    COLLS.forEach(function (k) {
      var l = L.c[k], r = R && R.c[k] ? R.c[k] : null;
      if (!r) { M.c[k] = { ts: l.ts || now, d: l.d }; plan.push = true; }
      else if (first) {
        var u = unionList(k, l.d, r.d);
        M.c[k] = { ts: now, d: u }; plan.push = true;
        if (js(u) !== js(l.d)) plan.apply[k] = true;
      } else if (r.ts > l.ts) {
        M.c[k] = { ts: r.ts, d: r.d };
        if (js(fromCanon(k, r.d)) !== js(fromCanon(k, l.d))) plan.apply[k] = true;
      } else if (l.ts > r.ts) {
        M.c[k] = { ts: l.ts, d: enrich(k, l.d, r.d) }; plan.push = true;
      } else {
        M.c[k] = { ts: r.ts, d: r.d };
      }
    });
    var pins = {}, lp = L.pins || {}, rpn = (R && R.pins) || {};   // kênh ghim STube: gộp từng kênh, lần sửa mới hơn thắng
    [lp, rpn].forEach(function (src) { for (var id in src) if (!pins[id] || num(src[id].t) > num(pins[id].t)) pins[id] = src[id]; });
    var sig = function (m) { return Object.keys(m).sort().map(function (i) { return i + ':' + num(m[i].t) + ':' + (m[i].x ? 1 : 0); }).join(); };
    M.pins = pins; plan.pins = sig(pins) !== sig(lp); if (sig(pins) !== sig(rpn)) plan.push = true;
    var rh = R ? R.hist : [], rp = R ? R.played : [];
    var hAll = mergeList(L.hist, rh, 'h:', M.hch, M.rm, true), pAll = mergeList(L.played, rp, 'p:', M.hcp, M.rm, false);
    M.hist = hAll.slice(0, HIST_CLOUD); M.played = pAll.slice(0, PLAYED_CLOUD);
    if (!R || !sameList(M.hist, rh) || !sameList(M.played, rp) || M.hch !== R.hch || M.hcp !== R.hcp || !sameRm(M.rm, R.rm)) plan.push = true;
    plan.histLocal = hAll.slice(0, HIST_LOCAL); plan.playedLocal = pAll.slice(0, PLAYED_LOCAL);
    plan.hist = !sameList(plan.histLocal, L.hist);
    plan.played = !sameList(plan.playedLocal, L.played);
    plan.pulled = plan.pins || plan.hist || plan.played || COLLS.some(function (k) { return plan.apply[k]; });
    return { blob: M, plan: plan };
  }
  S._merge = merge; S._cleanRemote = cleanRemote; S._toCanon = toCanon; S._fromCanon = fromCanon; S._localBlob = localBlob;   // de kiem thu

  /* ---------------------------------------------------------------- Ghi du lieu da gop vao may nay */
  function apply(res) {
    var M = res.blob, plan = res.plan;
    applying = true;
    try {
      COLLS.forEach(function (k) { if (plan.apply[k]) rawSet.call(store, RAWKEY[k], fromCanon(k, M.c[k].d)); });
      var t = {}; COLLS.forEach(function (k) { t[k] = M.c[k].ts; });
      rawSet.call(store, 'sync_ts', t);
      rawSet.call(store, 'sync_hch', M.hch); rawSet.call(store, 'sync_hcp', M.hcp); rawSet.call(store, 'sync_rm', M.rm);
      if (plan.pins) rawSet.call(store, 'ytpins', M.pins);
      if (plan.hist) {
        var keep = [], have = {};
        plan.histLocal.forEach(function (e) { have[e.i] = 1; });
        arr(store.get('hist', [])).forEach(function (o) { if (o && K.ID_RE.test(str(o.i)) && !num(o.n) && !have[o.i]) keep.push(o); });   // bai dang phat, chua du 20 giay: giu lai
        rawSet.call(store, 'hist', plan.histLocal.map(function (e) {
          var o = { i: e.i, t: e.t, c: e.c, d: e.d, n: e.n, m: e.m || 0, l: e.l };
          if (e.s) o.s = e.s;
          return o;
        }).concat(keep));
      }
      if (plan.played) {
        rawSet.call(store, 'played', plan.playedLocal.map(function (e) {
          var o = { i: e.i, t: e.t, c: e.c, d: e.d, l: e.l, n: e.n };
          if (e.s) o.s = e.s;
          return o;
        }));
      }
      try {                                                    // cap nhat ban sao Yeu thich ngoai app (Documents/Downloads/USB) cho khop du lieu moi
        if (plan.apply.favs) K.Favs.save(K.Favs.load());
        if (plan.apply.chs) K.FavChans.save(K.FavChans.load());
        if (plan.apply.favpl) K.FavPls.save(K.FavPls.load());
      } catch (e0) { }
    } finally { applying = false; }
    try { K.History.reload(); } catch (e) { }
    try { if (plan.pins && K.onPins) K.onPins(); } catch (e4) { }
    if (!plan.pulled) return;                             // khong co gi moi tu TV khac: khong ve lai giao dien (tranh keo con tro)
    try { K.Home.clearCache(); } catch (e2) { }
    try { if (K.ctl && K.ctl.ev) K.ctl.ev.emit('favs'); } catch (e3) { }
  }

  /* ---------------------------------------------------------------- Mang */
  function httpMsg(st) {
    if (st === 404) return 'chưa chạy supabase_sync.sql';
    if (st === 401 || st === 403) return 'sai khóa Supabase';
    if (st === 400) return 'dữ liệu bị từ chối';
    return 'HTTP ' + st;
  }
  function rpc(fn, body) {
    var c = cfg(), h = { apikey: c.key, 'Content-Type': 'application/json' };
    if (c.key.indexOf('eyJ') === 0) h.Authorization = 'Bearer ' + c.key;     // khoa kieu moi (sb_publishable_...) khong phai JWT thi chi gui o apikey
    return K.http('POST', c.url + '/rest/v1/rpc/' + fn, { headers: h, body: JSON.stringify(body), timeout: 30000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) {
        var he = new Error(httpMsg(r.status));
        if (r.status === 400 && /code moved/.test(String(r.text || ''))) { he.message = 'mã vừa được đổi, đang chuyển sang mã mới'; he.moved = true; }
        throw he;
      }
      var t = String(r.text || '').replace(/^\s+|\s+$/g, '');
      if (!t || t === 'null') return null;
      try { return JSON.parse(t); } catch (e) { throw new Error('dữ liệu đồng bộ bị lỗi'); }
    });
  }

  function status(ok, msg) { S.err = ok ? '' : (msg || 'lỗi'); if (ok) S.last = Date.now(); if (S.onStatus) S.onStatus(); }

  /** Doc ban tren may chu -> gop -> ghi lai may nay -> (neu co gi moi) day len. cb(err, {pulled, pushed}) */
  S.now = function (cb, first, hops) {
    if (!S.enabled()) { if (cb) cb(new Error('off')); return; }
    if (busy) { again = true; if (cb) cb(new Error('busy')); return; }
    busy = true; clearTimeout(pushTimer);
    try { K.History.flush(); } catch (e0) { }       // ghi not thay doi lich su dang cho vao bo nho truoc khi gop
    var code = S.code();
    rpc('sync_get', { p_code: code }).then(function (j) {
      /* Ma nay da duoc doi sang ma moi (tu TV khac): tu dong chuyen theo ma moi, khong mat dong bo. */
      if (j && typeof j === 'object' && j.moved_to && norm(j.moved_to) !== code && S.validCode(j.moved_to) && (hops || 0) < 3) {
        rawSet.call(store, 'synccode', norm(j.moved_to));
        if (S.onCode) { try { S.onCode(norm(j.moved_to)); } catch (e2) { } }
        return { moved: true };
      }
      try { K.History.flush(); } catch (e1) { }     // nghe them bai trong luc cho mang -> ghi not lan nua
      var R = cleanRemote(j), now = Date.now();
      var res = merge(localBlob(), R, !!first, now);
      apply(res);
      var out = { pulled: res.plan.pulled, pushed: false };
      /* Ten + bieu tuong profile di kem ma: TV khac nhap ma nay se tu tao profile cung ten. Giu ten cua TV tao ma; chi ghi de khi nguoi dung doi ten profile. */
      var pf = K.Profiles && K.Profiles.active ? K.Profiles.active() : null, cur = pf ? pf.name + '|' + pf.icon : '';
      var lastPn = str(store.get('sync_pn', ''));
      if (pf && !lastPn && j && j.pn) { lastPn = cur; rawSet.call(store, 'sync_pn', cur); }          // moi nhap ma co san: giu ten goc tren may chu
      var writeName = !!pf && (!(j && j.pn) || cur !== lastPn);
      if (!res.plan.push && !writeName) return out;
      res.blob.t = now;
      if (writeName) { res.blob.pn = pf.name; res.blob.pi = pf.icon; }
      else if (j && j.pn) { res.blob.pn = j.pn; res.blob.pi = j.pi || 0; }
      return rpc('sync_put', { p_code: code, p_data: res.blob }).then(function () { if (writeName) rawSet.call(store, 'sync_pn', cur); out.pushed = true; return out; });
    }).then(function (r) {
      busy = false;
      if (r && r.moved) { if (S.onStatus) S.onStatus(); S.now(cb, first, (hops || 0) + 1); return; }
      status(true); if (cb) cb(null, r);
      if (again) { again = false; S.schedule(); }
    }, function (e) {
      busy = false;
      if (e && e.moved && (hops || 0) < 3) { S.now(cb, first, (hops || 0) + 1); return; }
      status(false, e && e.message); if (cb) cb(e || new Error('fail'));
    });
  };

  /** Bat dong bo voi ma nay (ma moi hoac ma nhap tu TV khac): lan dau gop du lieu hai ben. */
  S.join = function (code, cb) {
    rawSet.call(store, 'synccode', norm(code));
    S.now(function (e, r) { if (e) { rawSet.call(store, 'synccode', ''); } else S.start(); if (cb) cb(e, r); }, true);
  };
  /** Tao ma moi (kiem tra chua ai dung) roi bat dong bo. */
  S.create = function (cb) {
    var tries = 0;
    (function attempt() {
      var c = S.newCode();
      rpc('sync_get', { p_code: c }).then(function (j) {
        if (j && typeof j === 'object' && Object.keys(j).length) { if (++tries < 5) { attempt(); return; } throw new Error('trùng mã, thử lại'); }
        S.join(c, cb);
      }).then(null, function (e) { status(false, e && e.message); if (cb) cb(e || new Error('fail')); });
    })();
  };
  /** Tu dat ten ma: chi dung neu ma chua ai dung (da co thi bao loi, de khong vo tinh nhap vao du lieu cua nguoi khac). */
  S.createCustom = function (code, cb) {
    code = norm(code);
    if (!S.validCode(code)) { cb(new Error('mã gồm 6–20 ký tự chữ hoặc số, không dấu')); return; }
    rpc('sync_get', { p_code: code }).then(function (j) {
      if (j && typeof j === 'object' && Object.keys(j).length) { var e = new Error('mã này đã có người dùng — nếu là mã của bạn hãy chọn “Nhập mã”'); e.taken = true; throw e; }
      S.join(code, cb);
    }).then(null, function (e) { status(false, e && e.message); if (cb) cb(e || new Error('fail')); });
  };
  /** Doi ma khoi phuc cua profile dang dung sang ma tu dat. May chu doi that (du lieu + ho so + de lai ban chuyen huong cho TV khac),
   *  roi kiem tra lai bang ma moi truoc khi nhan; sai o dau cung giu nguyen ma cu. cb(err) */
  S.recode = function (newCode, cb) {
    var nc = norm(newCode);
    if (!S.enabled()) { cb(new Error('chưa bật đồng bộ')); return; }
    if (!S.validCode(nc)) { cb(new Error('mã gồm 6–20 ký tự chữ hoặc số, không dấu')); return; }
    if (nc === S.code()) { cb(new Error('đây đang là mã hiện tại')); return; }
    S.now(function (e0) {                                 // day du lieu moi nhat len truoc de ma moi co day du (S.now cung tu chuyen sang ma that neu ma nay da bi doi)
      if (e0 && e0.message !== 'busy') { cb(e0); return; }
      var old = S.code();
      if (nc === old) { cb(new Error('đây đang là mã hiện tại')); return; }
      rpc('sync_rename_code', { p_old: old, p_new: nc }).then(function (r) {
        if (r === 'taken') { var e = new Error('mã này đã có người dùng, hãy chọn mã khác'); e.taken = true; throw e; }
        if (r === 'same') throw new Error('đây đang là mã hiện tại');
        if (r === 'notfound') throw new Error('không tìm thấy mã hiện tại trên máy chủ, bấm Đồng bộ ngay rồi thử lại');
        if (r !== 'ok') throw new Error('máy chủ chưa hỗ trợ đổi mã: chạy lại file supabase_sync.sql');
        return rpc('sync_get', { p_code: nc });
      }).then(function (j) {
        if (!j || typeof j !== 'object' || !Object.keys(j).length || j.moved_to) throw new Error('đổi mã chưa thành công, vẫn dùng mã cũ');
        rawSet.call(store, 'synccode', nc);               // chi doi o may nay khi may chu da xac nhan ma moi dung duoc
        S.start(); if (S.onStatus) S.onStatus();
        cb(null);
      }).then(null, function (e) { cb(e || new Error('fail')); });
    });
  };
  /* ---- Ho so (tai khoan) tren may chu: ten + mat khau -> ma khoi phuc. Ten khong trung nhau; mat khau chi de tranh trung ho so. ---- */
  S.nkey = nkey;
  S.validName = function (n) { n = String(n || '').replace(/^\s+|\s+$/g, ''); return n.length > 0 && n.length <= 20 && nkey(n).length > 0; };
  function acct(fn, body, done, cb) {
    if (!S.configured()) { cb(new Error('chưa cấu hình Supabase')); return; }
    rpc(fn, body).then(function (j) { done(j); }, function (e) {
      cb(e && e.message === 'dữ liệu bị từ chối' ? new Error('tên hoặc mật khẩu không hợp lệ (mật khẩu 3–40 ký tự)') : (e || new Error('fail')));
    });
  }
  /** Tao ho so: cb(err, true) tao duoc; cb(null, false) ten da co nguoi dung. */
  S.acctCreate = function (name, pass, code, cb) {
    acct('acct_create', { p_name: String(name).replace(/^\s+|\s+$/g, ''), p_key: nkey(name), p_pass: pass, p_code: norm(code) }, function (j) { cb(null, j === true); }, cb);
  };
  /** Dang nhap: cb(err, null) sai ten / mat khau; cb(null, {name, code}) dung. */
  S.acctLogin = function (name, pass, cb) {
    acct('acct_login', { p_key: nkey(name), p_pass: pass }, function (j) { cb(null, j && j.code ? { name: str(j.name), code: norm(j.code) } : null); }, cb);
  };
  /** Doi ten ho so tren may chu: cb(err, true) doi duoc; cb(null, false) ten moi da co nguoi dung. */
  S.acctRename = function (code, name, cb) {
    acct('acct_rename', { p_code: norm(code), p_name: String(name).replace(/^\s+|\s+$/g, ''), p_key: nkey(name) }, function (j) { cb(null, j === true); }, cb);
  };
  /** Doi mat khau cua ho so dang dung (can ma khoi phuc cua ho so): cb(err, true). */
  S.acctSetPass = function (code, pass, cb) {
    if (String(pass || '').length < 3 || String(pass).length > 40) { cb(new Error('mật khẩu 3–40 ký tự')); return; }
    acct('acct_setpass', { p_code: norm(code), p_pass: pass }, function (j) { cb(null, j === true); }, cb);
  };
  /** Dang ky ho so moi voi ma khoi phuc tu dong: cb(err, code) hoac cb(null, null) neu ten da co nguoi dung. */
  S.registerAccount = function (name, pass, cb) {
    if (!S.validName(name)) { cb(new Error('tên không hợp lệ')); return; }
    if (String(pass || '').length < 3 || String(pass).length > 40) { cb(new Error('mật khẩu 3–40 ký tự')); return; }
    var code = S.newCode();
    S.acctCreate(name, pass, code, function (e, ok) { if (e) cb(e); else cb(null, ok ? code : null); });
  };

  /** Xem truoc 1 ma: cb(err, null) = ma khong ton tai; cb(null, {name, icon, code}) = co (name rong neu may chu chua luu ten). Ma da doi -> tra ve ma moi (code). */
  S.peek = function (code, cb) {
    code = norm(code);
    if (!S.configured()) { cb(new Error('chưa cấu hình Supabase')); return; }
    if (!S.validCode(code)) { cb(new Error('mã gồm 6–20 ký tự chữ hoặc số')); return; }
    (function look(c, hop) {
      rpc('sync_get', { p_code: c }).then(function (j) {
        if (j && typeof j === 'object' && j.moved_to && norm(j.moved_to) !== c && hop < 4) { look(norm(j.moved_to), hop + 1); return; }
        if (!j || typeof j !== 'object' || !Object.keys(j).length || j.moved_to) { cb(null, null); return; }
        cb(null, { name: str(j.pn).substring(0, 20), icon: num(j.pi), code: c });
      }).then(null, function (e) { cb(e || new Error('fail')); });
    })(code, 0);
  };
  S.off = function () { rawSet.call(store, 'synccode', ''); clearTimeout(pushTimer); clearTimeout(loopTimer); if (S.onStatus) S.onStatus(); };

  /** Goi luc khoi dong: dong bo ngay + dinh ky theo S.every() (mac dinh 1 phut) de TV kia cap nhat thi TV nay thay. */
  S.start = function () {
    clearTimeout(loopTimer);
    if (!S.enabled()) return;
    (function tick(first) { loopTimer = setTimeout(function () { S.now(); tick(false); }, first ? 2000 : S.every() * 1000); })(true);
  };
})();
