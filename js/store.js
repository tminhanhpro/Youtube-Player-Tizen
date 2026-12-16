/* Luu tru (thay SharedPreferences): Settings, Cats, Favs. Dung localStorage, co du phong bo nho. */
(function () {
  'use strict';
  var K = window.K;
  var mem = {};

  var store = K.store = {
    get: function (key, def) {
      try {
        var v = window.localStorage.getItem('yp_' + key);
        if (v === null) return (key in mem) ? mem[key] : def;
        return JSON.parse(v);
      } catch (e) { return (key in mem) ? mem[key] : def; }
    },
    set: function (key, val) {
      if (K.switching) return;      // dang doi tai khoan: khong ghi them gi (tranh du lieu tai khoan cu tran sang tai khoan moi)
      mem[key] = val;
      try { window.localStorage.setItem('yp_' + key, JSON.stringify(val)); } catch (e) { /* day bo nho */ }
    },
    remove: function (key) {
      delete mem[key];
      try { window.localStorage.removeItem('yp_' + key); } catch (e) { }
    }
  };

  /* ---------------------------------------------------------------- Settings */
  function prop(name, def, norm) {
    return {
      get: function () { var v = store.get(name, def); return norm ? norm(v) : v; },
      set: function (v) { store.set(name, norm ? norm(v) : v); },
      enumerable: true
    };
  }

  var S = K.settings = {};
  Object.defineProperty(S, 'maxHeight', prop('maxHeight', 720, function (v) {
    v = Number(v) || 720; return v <= 360 ? 360 : v <= 480 ? 480 : v <= 720 ? 720 : 1080;
  }));
  Object.defineProperty(S, 'backend', prop('backend', 'auto', function (v) { return ['auto', 'video', 'avplay', 'iframe'].indexOf(v) >= 0 ? v : 'auto'; }));
  Object.defineProperty(S, 'seedAutoplay', prop('seedAutoplay', true, Boolean));
  Object.defineProperty(S, 'restoreQueue', prop('restoreQueue', true, Boolean));
  Object.defineProperty(S, 'gridCols', prop('gridCols', 2, function (v) { return K.clamp(Number(v) || 2, 1, 4); }));
  Object.defineProperty(S, 'fullscreenSec', prop('fullscreenSec', 10, function (v) { v = Number(v); return isNaN(v) ? 10 : K.clamp(v, 0, 120); }));
  /* Cat day video (% chieu cao) de che phu de/chu cung o day khung hinh: 0 = tat */
  Object.defineProperty(S, 'capCrop', prop('capCrop', 0, function (v) { v = Number(v); return [0, 8, 14].indexOf(v) >= 0 ? v : 0; }));
  Object.defineProperty(S, 'qrHidden', prop('qrHidden', false, Boolean));
  /* Ghi nho bai da nghe de lam Trang chu tu hoc (khong dang nhap YouTube) */
  Object.defineProperty(S, 'historyOn', prop('historyOn', true, Boolean));
  Object.defineProperty(S, 'darkUi', prop('darkUi', true, Boolean));
  /* Dia chi trang phat (player.html host tren https, tranh loi 153 cua YouTube). Rong = dung ban trong goi app. */
  var DEFAULT_PLAYER_URL = 'https://relay1-xi.vercel.app/player.html';   // mac dinh: trang phat https tren Vercel (het loi 153); de trong = dung mac dinh
  Object.defineProperty(S, 'playerUrl', prop('playerUrl', DEFAULT_PLAYER_URL, function (v) { return String(v || '').trim() || DEFAULT_PLAYER_URL; }));
  /* May chu remote (relay) - dung o Phan 2 */
  Object.defineProperty(S, 'relayUrl', prop('relayUrl', '', function (v) { return String(v || '').trim().replace(/\/+$/, ''); }));
  Object.defineProperty(S, 'tvLang', prop('tvLang', 'vi'));
  Object.defineProperty(S, 'token', {
    get: function () {
      var t = store.get('token', null);
      if (t) return t;
      t = K.newToken(); store.set('token', t); return t;
    },
    set: function (v) { store.set('token', v); },
    enumerable: true
  });
  /* Ma phong (room) cua TV tren relay: co dinh moi TV */
  Object.defineProperty(S, 'room', {
    get: function () {
      var t = store.get('room', null);
      if (t) return t;
      t = K.newToken(); store.set('room', t); return t;
    },
    enumerable: true
  });

  /* ---------------------------------------------------------------- Quick (nut tim nhanh tren Trang chu) */
  var DEFAULT_QUICK = [
    { n: 'Nhạc vàng', q: 'nhạc vàng' },
    { n: 'Bolero', q: 'nhạc bolero trữ tình' },
    { n: 'Remix mới', q: 'nhạc remix mới nhất' },
    { n: 'Nhạc không lời', q: 'nhạc không lời hòa tấu' },
    { n: 'Thiền / ngủ', q: 'nhạc thiền ngủ ngon' }
  ];
  K.Quick = {
    defaults: function () { return DEFAULT_QUICK.map(function (c) { return { n: c.n, q: c.q }; }); },
    load: function () {
      var raw = store.get('quick1', null);
      if (!raw || raw.length === undefined) return K.Quick.defaults();
      var out = [];
      raw.forEach(function (o) { if (o && String(o.n || '').trim() && String(o.q || '').trim()) out.push({ n: String(o.n), q: String(o.q) }); });
      return out;
    },
    save: function (list) { store.set('quick1', list.slice(0, 12).map(function (c) { return { n: c.n, q: c.q }; })); }
  };


  /* ---------------------------------------------------------------- Dislike ("Dung goi y bai kieu nay": Radio, Bai giong va Goi y cho ban se tranh) */
  var dlCache = null;
  function dlLoad() {
    if (dlCache) return dlCache;
    var o = store.get('dislike1', null);
    dlCache = { ch: [], ids: [] };
    if (o && o.ch && o.ch.length !== undefined) o.ch.forEach(function (c) { if (c && c.k) dlCache.ch.push({ k: String(c.k), n: String(c.n || c.k) }); });
    if (o && o.ids && o.ids.length !== undefined) o.ids.forEach(function (c) { if (c && c.i) dlCache.ids.push({ i: String(c.i), t: String(c.t || '') }); });
    return dlCache;
  }
  function dlSave() { store.set('dislike1', dlCache); }
  K.Dislike = {
    count: function () { var d = dlLoad(); return d.ch.length + d.ids.length; },
    /** h: {videoId, channel}. true neu bai hoac kenh nay da bi chan goi y. */
    blocked: function (h) {
      if (!h) return false;
      var d = dlLoad();
      if (!d.ch.length && !d.ids.length) return false;
      if (h.videoId && d.ids.some(function (x) { return x.i === h.videoId; })) return true;
      return K.Dislike.blockedName(h.channel);
    },
    blockedName: function (name) {
      var k = name ? K.norm(name).trim() : '';
      return !!k && dlLoad().ch.some(function (c) { return c.k === k; });
    },
    addChannel: function (name) {
      var k = K.norm(name || '').trim(); if (!k) return false;
      var d = dlLoad();
      if (!d.ch.some(function (c) { return c.k === k; })) { d.ch.unshift({ k: k, n: String(name).substring(0, 80) }); d.ch = d.ch.slice(0, 100); dlSave(); }
      return true;
    },
    addVideo: function (id, title) {
      if (!id) return false;
      var d = dlLoad();
      if (!d.ids.some(function (x) { return x.i === id; })) { d.ids.unshift({ i: id, t: String(title || '').substring(0, 120) }); d.ids = d.ids.slice(0, 200); dlSave(); }
      return true;
    },
    /** [{kind: 'ch'|'id', key, label}] - kenh truoc, bai sau. */
    list: function () {
      var d = dlLoad(), out = [];
      d.ch.forEach(function (c) { out.push({ kind: 'ch', key: c.k, label: 'Kênh: ' + c.n }); });
      d.ids.forEach(function (x) { out.push({ kind: 'id', key: x.i, label: 'Bài: ' + (x.t || x.i) }); });
      return out;
    },
    remove: function (kind, key) {
      var d = dlLoad();
      if (kind === 'ch') d.ch = d.ch.filter(function (c) { return c.k !== key; }); else d.ids = d.ids.filter(function (x) { return x.i !== key; });
      dlSave();
    },
    clear: function () { dlCache = { ch: [], ids: [] }; dlSave(); }
  };

  /* ---------------------------------------------------------------- Cats */
  var DEFAULT_CATS = [
    { name: 'Nhạc Trẻ & EDM', q: 'nhạc trẻ edm remix', custom: false },
    { name: 'Acoustic & Hòa Tấu', q: 'nhạc acoustic hòa tấu', custom: false },
    { name: 'Saxophone Jazz', q: 'saxophone jazz thư giãn', custom: false },
    { name: 'Chill & Lofi Beats', q: 'chill lofi beats', custom: false },
    { name: 'Trữ Tình Quê Hương', q: 'nhạc trữ tình quê hương', custom: false }
  ];

  K.Cats = {
    defaults: function () { return DEFAULT_CATS.map(function (c) { return { name: c.name, q: c.q, custom: false }; }); },
    load: function () {
      var raw = store.get('cats2', null);
      if (raw && raw.length !== undefined) {
        var out = [];
        raw.forEach(function (o) {
          if (o && String(o.n || '').trim() && String(o.q || '').trim()) out.push({ name: o.n, q: o.q, custom: o.c !== false });
        });
        if (!store.get('catsEdmFirst', false)) {       // chuyen 1 lan: dua Nhac Tre & EDM len dau danh sach da luu
          store.set('catsEdmFirst', true);
          for (var i = 0; i < out.length; i++) {
            if (!out[i].custom && out[i].q === 'nhạc trẻ edm remix') { out.unshift(out.splice(i, 1)[0]); K.Cats.save(out); break; }
          }
        }
        return out;
      }
      store.set('catsEdmFirst', true);
      return K.Cats.defaults();
    },
    save: function (list) {
      store.set('cats2', list.map(function (c) { return { n: c.name, q: c.q, c: !!c.custom }; }));
    },
    toJson: function (list) {
      return list.map(function (c, i) { return { index: i, name: c.name, q: c.q, custom: !!c.custom }; });
    }
  };

  /* ---------------------------------------------------------------- Favs */
  var FAV_MAX = 300;
  K.Favs = {
    /** Moi muc: {videoId,title,channel,durationSec} */
    load: function () {
      var raw = store.get('favs', []);
      var out = [], seen = {};
      (raw || []).forEach(function (o) {
        if (o && o.id && !seen[o.id]) {
          seen[o.id] = 1;
          out.push({ videoId: o.id, title: o.t || '', channel: o.c || '', durationSec: o.d || 0, kind: 'video', thumb: '', count: 0 });
        }
      });
      return out;
    },
    save: function (list) {
      store.set('favs', list.slice(0, FAV_MAX).map(function (h) {
        return { id: h.videoId, t: h.title, c: h.channel, d: h.durationSec || 0 };
      }));
      liveChanged();
    },
    MAX: FAV_MAX
  };

  /* Kenh yeu thich. Moi muc: {videoId: ma kenh UC..., title: ten kenh, channel: so nguoi dang ky, avatar, kind:'channel'} */
  var FCH_MAX = 800;   // = gioi han cua app Android (de dong bo 2 chieu khong cat bot kenh)
  K.FavChans = {
    load: function () {
      var raw = store.get('favchans', []);
      var out = [], seen = {};
      (raw || []).forEach(function (o) {
        if (o && o.id && !seen[o.id]) {
          seen[o.id] = 1;
          out.push({ videoId: o.id, title: o.t || '', channel: o.s || '', durationSec: 0, kind: 'channel', thumb: o.a || '', count: 0,
            views: '', ago: '', desc: '', avatar: o.a || '', badges: [], live: false, verified: false });
        }
      });
      return out;
    },
    save: function (list) {
      store.set('favchans', list.slice(0, FCH_MAX).map(function (h) {
        return { id: h.videoId, t: h.title, s: h.channel || '', a: h.avatar || h.thumb || '' };
      }));
      liveChanged();
    },
    MAX: FCH_MAX
  };

  /* Danh sach phat yeu thich. Moi muc: {id, kind:'list' (hang doi da luu, co items) | 'yt' (playlist YouTube, chi luu ma ytId), name, ytId, channel, count, thumb, savedAt, items:[{videoId,title,channel,durationSec}]} */
  var FPL_MAX = 300;
  K.FavPls = {
    load: function () {
      var raw = store.get('favpls', []);
      var out = [], seen = {};
      (raw || []).forEach(function (o) {
        if (!o || !o.i || seen[o.i]) return;
        seen[o.i] = 1;
        var items = [];
        (o.v || []).forEach(function (a) { if (a && a[0]) items.push({ videoId: a[0], title: a[1] || '', channel: a[2] || '', durationSec: a[3] || 0 }); });
        out.push({ id: o.i, kind: o.k === 'yt' ? 'yt' : 'list', name: o.n || '', ytId: o.y || '', channel: o.h || '', count: o.c || items.length, thumb: o.a || '', savedAt: o.s || 0, items: items });
      });
      return out;
    },
    save: function (list) {
      store.set('favpls', list.slice(0, FPL_MAX).map(function (e) {
        return { i: e.id, k: e.kind, n: e.name, y: e.ytId || '', h: e.channel || '', c: e.count || 0, a: e.thumb || '', s: e.savedAt || 0,
          v: e.kind === 'list' ? e.items.map(function (h) { return [h.videoId, h.title, h.channel, h.durationSec || 0]; }) : [] };
      }));
      liveChanged();
    },
    MAX: FPL_MAX
  };

  /* ---------------------------------------------------------------- Backup 3 tab Yeu thich (nhieu ban, theo ngay)
     - Khoa 'favbackups' = danh sach ban backup (moi nhat truoc), toi da BK_MAX ban. Ban backup cu (khoa 'favbackup') duoc chuyen sang danh sach, KHONG bi xoa.
     - SONG SOT KHI GO APP: moi lan backup/xoa, danh sach duoc chep ra file o NHIEU NOI NGOAI app: Documents, Downloads va USB (neu dang cam),
       roi doc lai de kiem chung. Yeu thich dang dung cung duoc chep tu dong ra cac noi do khi co thay doi.
     - Khi mo app ma bo nho trong app bi mat het (cai lai/go roi cai) -> tu nap lai tu cac file ngoai app (chon ban moi nhat).
     - Cac khoa yp_favs / yp_favchans / yp_favpls / yp_favbackups KHONG bao gio bi xoa khi cap nhat app. */
  var BK_MAX = 10;
  var F_BACKUPS = 'yp_fav_backups.json', F_BACKUP_OLD = 'yp_fav_backup.json', F_LIVE = 'yp_fav_live.json';
  function copy(x) { return JSON.parse(JSON.stringify(x)); }
  function arr(x) { return Array.isArray(x) ? x : []; }
  function hasFs() { try { return !!(window.tizen && window.tizen.filesystem); } catch (e) { return false; } }
  function rootLabel(r) { return r === 'documents' ? 'Documents' : r === 'downloads' ? 'Downloads' : 'USB'; }

  /** Danh sach noi luu ngoai app: Documents, Downloads + o USB/the nho dang cam (neu co). */
  function roots(cb) {
    var base = ['documents', 'downloads'];
    try {
      if (hasFs() && window.tizen.filesystem.listStorages) {
        window.tizen.filesystem.listStorages(function (ss) {
          arr(ss).forEach(function (st) { if (st && st.type === 'EXTERNAL' && st.state === 'MOUNTED' && base.indexOf(st.label) < 0) base.push(st.label); });
          cb(base);
        }, function () { cb(base); });
        return;
      }
    } catch (e) { }
    cb(base);
  }
  /** Chay fn(done) voi gioi han thoi gian, bao dam cb goi dung 1 lan. */
  function guarded(fn, cb, ms) {
    var fin = false, t = setTimeout(function () { if (!fin) { fin = true; cb(null); } }, ms || 6000);
    function done(v) { if (fin) return; fin = true; clearTimeout(t); cb(v); }
    try { fn(done); } catch (e) { done(null); }
  }
  function readFrom(root, name, cb) {
    guarded(function (done) {
      window.tizen.filesystem.resolve(root, function (dir) {
        try {
          var f = dir.resolve(name);
          f.openStream('r', function (st) { var t = null; try { t = st.read(f.fileSize); } catch (e) { } try { st.close(); } catch (e) { } done(t); }, function () { done(null); }, 'UTF-8');
        } catch (e) { done(null); }
      }, function () { done(null); }, 'r');
    }, cb);
  }
  /** Ghi roi doc lai de kiem chung. cb(true/false). */
  function writeTo(root, name, text, cb) {
    guarded(function (done) {
      window.tizen.filesystem.resolve(root, function (dir) {
        try {
          var f; try { f = dir.resolve(name); } catch (e) { f = dir.createFile(name); }
          f.openStream('w', function (st) {
            try { st.write(text); } catch (e) { done(false); return; }
            try { st.close(); } catch (e) { }
            readFrom(root, name, function (back) { done(back === text); });
          }, function () { done(false); }, 'UTF-8');
        } catch (e) { done(false); }
      }, function () { done(false); }, 'rw');
    }, function (v) { cb(v === true); });
  }
  /** Ghi vao moi noi. cb({ok:[nhan], fail:[nhan], none:true neu TV khong co he thong file}). */
  function writeAll(name, text, cb) {
    if (!hasFs()) { cb && cb({ ok: [], fail: [], none: true }); return; }
    roots(function (list) {
      var res = { ok: [], fail: [] }, left = list.length;
      list.forEach(function (r) {
        writeTo(r, name, text, function (ok) {
          (ok ? res.ok : res.fail).push(rootLabel(r));
          if (--left === 0 && cb) cb(res);
        });
      });
    });
  }
  /** Doc file o moi noi: cb([{label, obj}]) (obj = JSON hop le hoac null). */
  function readAll(name, cb) {
    if (!hasFs()) { cb([]); return; }
    roots(function (list) {
      var out = [], left = list.length;
      list.forEach(function (r) {
        readFrom(r, name, function (t) {
          var o = null; try { o = t ? JSON.parse(t) : null; } catch (e) { }
          out.push({ label: rootLabel(r), obj: o });
          if (--left === 0) cb(out);
        });
      });
    });
  }
  function validEntry(b) { return b && b.t && Array.isArray(b.favs) && Array.isArray(b.favchans) && Array.isArray(b.favpls); }
  function rawAbsent(k) { try { return window.localStorage.getItem('yp_' + k) === null; } catch (e) { return false; } }
  function newestT(list) { var m = 0; arr(list).forEach(function (b) { if (b && b.t > m) m = b.t; }); return m; }

  var liveTimer = null;
  function curPid() { try { var a = K.Profiles && K.Profiles.active ? K.Profiles.active() : null; return a ? a.id : ''; } catch (e) { return ''; } }
  function mirrorLiveNow() {
    if (K.switching) return;
    writeAll(F_LIVE, JSON.stringify({ t: Date.now(), p: curPid(), favs: arr(store.get('favs', [])), favchans: arr(store.get('favchans', [])), favpls: arr(store.get('favpls', [])) }));
  }
  function liveChanged() {
    if (liveTimer) clearTimeout(liveTimer);
    liveTimer = setTimeout(function () { liveTimer = null; mirrorLiveNow(); }, 800);
  }

  function loadBackups() {
    var raw = store.get('favbackups', null);
    if (raw === null) {   // lan dau: chuyen ban backup don cua phien ban truoc (neu co)
      var old = store.get('favbackup', null);
      raw = validEntry(old) ? [{ id: 'b' + old.t, t: old.t, favs: old.favs, favchans: old.favchans, favpls: old.favpls }] : [];
      if (raw.length) store.set('favbackups', raw);
    }
    return arr(raw).filter(validEntry).sort(function (a, b) { return b.t - a.t; });
  }
  /** Luu trong app (that bai -> false, giu nguyen du lieu cu) roi chep ra ngoai app. cb(ketQuaNgoaiApp). */
  function saveBackups(list, cb) {
    var json = JSON.stringify(list);
    try { window.localStorage.setItem('yp_favbackups', json); } catch (e) { return false; }
    store.set('favbackups', list);
    writeAll(F_BACKUPS, JSON.stringify({ v: 2, list: list }), function (res) { K.FavBackup.ext = res; if (cb) cb(res); });
    return true;
  }
  function liveSig() { return JSON.stringify([arr(store.get('favs', [])), arr(store.get('favchans', [])), arr(store.get('favpls', []))]); }

  K.FavBackup = {
    MAX: BK_MAX,
    /** Ket qua lan chep/kiem tra ngoai app gan nhat: {ok:[nhan], fail:[nhan], none?} hoac undefined (chua biet). */
    ext: undefined,
    list: loadBackups,
    summary: function (b) { return { vids: arr(b.favs).length, chans: arr(b.favchans).length, pls: arr(b.favpls).length }; },
    /** So muc hien tai trong 3 tab. */
    counts: function () { return { vids: arr(store.get('favs', [])).length, chans: arr(store.get('favchans', [])).length, pls: arr(store.get('favpls', [])).length }; },
    /** Giong het ban backup moi nhat? */
    isDup: function () { var l = loadBackups(); return !!l.length && JSON.stringify([l[0].favs, l[0].favchans, l[0].favpls]) === liveSig(); },
    /** Tao ban backup moi (khong ghi de ban cu; qua BK_MAX thi bo ban cu nhat). cb({ok, entry, ext}) goi sau khi da chep + kiem chung ngoai app. */
    make: function (cb) {
      var l = loadBackups(), now = Date.now();
      var e = { id: 'b' + now + Math.floor(Math.random() * 1000), t: now, favs: copy(arr(store.get('favs', []))), favchans: copy(arr(store.get('favchans', []))), favpls: copy(arr(store.get('favpls', []))) };
      l.unshift(e);
      var ok = saveBackups(l.slice(0, BK_MAX), function (ext) { if (cb) cb({ ok: true, entry: e, ext: ext }); });
      if (!ok && cb) cb({ ok: false, entry: e, ext: null });
      return { ok: ok, entry: e };
    },
    remove: function (id, cb) { return saveBackups(loadBackups().filter(function (b) { return b.id !== id; }), cb); },
    restore: function (id) {
      var b = null; loadBackups().forEach(function (x) { if (x.id === id) b = x; });
      if (!b) return false;
      store.set('favs', copy(b.favs)); store.set('favchans', copy(b.favchans)); store.set('favpls', copy(b.favpls));
      mirrorLiveNow();
      return true;
    },
    mirrorLive: mirrorLiveNow,
    /** Kiem tra cac ban sao ngoai app: cb([{label, n, t}]) n = so ban backup doc duoc (0 = khong co). Cap nhat K.FavBackup.ext. */
    check: function (cb) {
      readAll(F_BACKUPS, function (rs) {
        var out = [], ok = [], fail = [];
        rs.forEach(function (r) {
          var l = r.obj && r.obj.list ? arr(r.obj.list).filter(validEntry) : [];
          out.push({ label: r.label, n: l.length, t: newestT(l) });
          (l.length ? ok : fail).push(r.label);
        });
        K.FavBackup.ext = { ok: ok, fail: fail, none: !hasFs() };
        cb(out);
      });
    },
    /** Goi luc khoi dong. done({live, backups}).
        live: bo nho trong app bi mat het (vd. cai lai) -> nap lai 3 tab tu ban sao luu tu dong ngoai app (ban moi nhat).
        backups: danh sach backup trong app dang trong -> nap lai tu cac file ngoai app (ban moi nhat). */
    recover: function (done) {
      var res = { live: false, backups: false };
      function stepBackups() {
        if (loadBackups().length) { done(res); return; }
        readAll(F_BACKUPS, function (rs) {
          var best = [], bt = -1;
          rs.forEach(function (r) {
            var l = r.obj && r.obj.list ? arr(r.obj.list).filter(validEntry) : [];
            var t = newestT(l);
            if (l.length && (t > bt || (t === bt && l.length > best.length))) { best = l; bt = t; }
          });
          if (best.length) { saveBackups(best); res.backups = true; done(res); return; }
          readAll(F_BACKUP_OLD, function (os) {
            var old = null;
            os.forEach(function (r) { if (validEntry(r.obj) && (!old || r.obj.t > old.t)) old = r.obj; });
            if (old) { saveBackups([{ id: 'b' + old.t, t: old.t, favs: old.favs, favchans: old.favchans, favpls: old.favpls }]); res.backups = true; }
            done(res);
          });
        });
      }
      if (rawAbsent('favs') && rawAbsent('favchans') && rawAbsent('favpls')) {
        readAll(F_LIVE, function (rs) {
          var best = null;
          rs.forEach(function (r) {
            var o = r.obj;
            if (o && (o.p || '') === curPid() && Array.isArray(o.favs) && Array.isArray(o.favchans) && Array.isArray(o.favpls) && (o.favs.length + o.favchans.length + o.favpls.length) && (!best || o.t > best.t)) best = o;
          });
          if (best) { store.set('favs', best.favs); store.set('favchans', best.favchans); store.set('favpls', best.favpls); res.live = true; }
          stepBackups();
        });
      } else stepBackups();
    }
  };
})();
