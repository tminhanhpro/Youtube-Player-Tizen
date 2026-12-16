/* Profile (ho so nguoi dung) tren TV: moi profile co rieng Yeu thich, Kenh dang ky, Danh sach phat, Lich su, Da phat, goi y tim kiem,
 * the loai, chip Tim nhanh, muc chan goi y va MA DONG BO. Cai dat chung cua TV (chat luong, giao dien, relay...) khong doi theo profile.
 *
 * Cach lam: du lieu cua profile DANG DUNG nam o cac khoa localStorage binh thuong (yp_favs, yp_hist...), nen toan bo app khong phai sua.
 * Khi doi profile: chep du lieu profile cu vao "ngan" rieng (yp_pstash_<id>), xoa du lieu dang dung, nap du lieu profile moi, roi nap lai app.
 * Profile dau tien duoc tao se NHAN LUON du lieu dang co tren TV (khong mat gi). Danh sach profile: yp_profiles, profile dang dung: yp_profile_active. */
(function () {
  'use strict';
  var K = window.K, LS = window.localStorage;

  /* 10 bieu tuong lam san: [bieu tuong, mau nen] */
  var ICONS = [
    ['🎤', '#E53935'], ['🎸', '#FB8C00'], ['🎧', '#3949AB'], ['🎵', '#8E24AA'], ['❤️', '#D81B60'],
    ['⭐', '#F9A825'], ['🌸', '#EC407A'], ['🐱', '#00897B'], ['🚀', '#1E88E5'], ['👑', '#6D4C41']
  ];
  /* Khoa (khong co tien to yp_) thuoc ve tung profile */
  var FIXED = ['favs', 'favchans', 'favpls', 'hist', 'played', 'shist', 'shcnt', 'shslot', 'qslot', 'quick1', 'dislike1', 'cats2', 'catsEdmFirst',
    'queue', 'resume', 'home_sug', 'ytlater', 'ytpos', 'ytpins', 'ytpinseen', 'synccode', 'sync_ts', 'sync_v2', 'sync_hch', 'sync_hcp', 'sync_rm', 'sync_pn'];
  var PREFIX = ['home_'];
  var REG = 'yp_profiles', ACT = 'yp_profile_active', PEND = 'yp_pending_join';

  function scoped(k) {
    if (FIXED.indexOf(k) >= 0) return true;
    for (var i = 0; i < PREFIX.length; i++) if (k.indexOf(PREFIX[i]) === 0) return true;
    return false;
  }
  function liveKeys() {
    var out = [], i, k;
    try { for (i = 0; i < LS.length; i++) { k = LS.key(i); if (k && k.indexOf('yp_') === 0 && scoped(k.substring(3))) out.push(k); } } catch (e) { }
    return out;
  }
  function jget(k, def) { try { var v = LS.getItem(k); return v === null ? def : JSON.parse(v); } catch (e) { return def; } }
  function jset(k, v) { try { LS.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function reg() { var r = jget(REG, []); return Array.isArray(r) ? r.filter(function (p) { return p && p.id; }) : []; }
  function activeId() { var a = jget(ACT, ''); return typeof a === 'string' ? a : ''; }
  function stashKey(id) { return 'yp_pstash_' + id; }

  /** Chup du lieu dang dung -> ngan cua profile id. Chi tra true khi DA DOC LAI va khop (de khong xoa du lieu khi chua cat duoc). */
  function stash(id) {
    var o = {}, keys = liveKeys();
    keys.forEach(function (k) { o[k] = LS.getItem(k); });
    if (!jset(stashKey(id), o)) return false;
    try { return LS.getItem(stashKey(id)) === JSON.stringify(o); } catch (e) { return false; }
  }
  function wipe() { liveKeys().forEach(function (k) { try { LS.removeItem(k); } catch (e) { } }); }
  /** Nap du lieu o (cac khoa yp_*) vao vung dang dung. Tra true chi khi MOI khoa deu ghi duoc va doc lai khop. */
  function applyData(o) {
    var ok = true, k;
    if (o) for (k in o) {
      if (o[k] === null) continue;
      try { LS.setItem(k, o[k]); if (LS.getItem(k) !== o[k]) ok = false; } catch (e) { ok = false; }
    }
    ['favs', 'favchans', 'favpls'].forEach(function (n) {   // co khoa rong de app khong tu "khoi phuc" Yeu thich cua profile khac
      try { if (LS.getItem('yp_' + n) === null) LS.setItem('yp_' + n, '[]'); } catch (e) { ok = false; }
    });
    return ok;
  }
  /** Truoc khi doi tai khoan: ghi not moi thu dang cho (lich su, hang doi) vao dung tai khoan dang dung. */
  function prepare() {
    try { K.History.flush(); } catch (e) { }
    try { if (K.ctl && K.ctl.persistNow) K.ctl.persistNow(); } catch (e2) { }
  }
  /** Xoa vung dang dung roi nap du lieu cua profile id (tu ngan). That bai thi tra false va KHONG de lai du lieu do dang. */
  function loadProfile(id) {
    var o = jget(stashKey(id), null);
    wipe();
    if (applyData(o)) return true;
    wipe();                                         // day bo nho: tam bo ngan cua chinh no de lay cho, roi thu lai (du lieu van con trong bien o)
    try { LS.removeItem(stashKey(id)); } catch (e) { }
    if (applyData(o)) return true;
    wipe();
    if (o) jset(stashKey(id), o);                   // that bai han: tra lai ngan nhu cu
    return false;
  }
  function newId() { return 'p' + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36); }
  function cleanName(n) { return String(n || '').replace(/\s+/g, ' ').replace(/^ | $/g, '').substring(0, 20); }
  function cleanIcon(i) { i = parseInt(i, 10); return i >= 0 && i < ICONS.length ? i : 0; }

  var P = K.Profiles = {
    ICONS: ICONS,
    list: function () { return reg(); },
    count: function () { return reg().length; },
    active: function () { var a = activeId(), r = reg(); for (var i = 0; i < r.length; i++) if (r[i].id === a) return r[i]; return null; },

    /** Tao profile. Profile dau tien nhan du lieu dang co (tra reload=false). Profile tiep theo: de du lieu cu vao ngan, bat dau trong, doi sang profile moi (reload=true). */
    create: function (name, icon) {
      name = cleanName(name); icon = cleanIcon(icon);
      if (!name) return null;
      var r = reg(), id = newId(), entry = { id: id, name: name, icon: icon, t: Date.now() };
      if (!r.length) { r.push(entry); jset(REG, r); jset(ACT, id); return { id: id, reload: false }; }
      prepare();
      var cur = activeId();
      if (cur && !stash(cur)) return null;               // khong du cho luu -> khong lam gi, tranh mat du lieu
      K.switching = true;                                // tu day khong ghi them gi tu tai khoan cu sang tai khoan moi
      wipe();
      if (!applyData(null)) { wipe(); if (cur) applyData(jget(stashKey(cur), null)); K.switching = false; return null; }
      r.push(entry); jset(REG, r); jset(ACT, id);
      return { id: id, reload: true };
    },

    switchTo: function (id) {
      var r = reg(), cur = activeId(), ok = false;
      r.forEach(function (p) { if (p.id === id) ok = true; });
      if (!ok || id === cur) return false;
      prepare();
      if (cur && !stash(cur)) return false;
      K.switching = true;                                // hang doi, lich su... cua tai khoan cu khong duoc ghi sang tai khoan moi
      if (!loadProfile(id)) {                            // khong nap duoc: quay lai tai khoan cu, khong mat gi
        wipe(); if (cur) applyData(jget(stashKey(cur), null));
        K.switching = false;
        return false;
      }
      jset(ACT, id);
      return true;
    },

    findByName: function (name) {
      var k = K.Sync && K.Sync.nkey ? K.Sync.nkey(name) : String(name).toLowerCase(), r = reg();
      for (var i = 0; i < r.length; i++) if ((K.Sync && K.Sync.nkey ? K.Sync.nkey(r[i].name) : r[i].name.toLowerCase()) === k) return r[i];
      return null;
    },

    update: function (id, name, icon) {
      name = cleanName(name); icon = cleanIcon(icon);
      if (!name) return false;
      var r = reg();
      r.forEach(function (p) { if (p.id === id) { p.name = name; p.icon = icon; } });
      jset(REG, r);
      return true;
    },

    /** Xoa profile va TOAN BO du lieu cua no. Xoa profile dang dung thi chuyen sang profile con lai (hoac ve trang thai chua co profile). */
    remove: function (id) {
      var cur = activeId();
      if (id === cur) prepare();
      var r = reg().filter(function (p) { return p.id !== id; });
      try { LS.removeItem(stashKey(id)); } catch (e) { }
      jset(REG, r);
      if (id === cur) {
        K.switching = true;
        if (r.length) {
          if (loadProfile(r[0].id)) { try { LS.removeItem(stashKey(r[0].id)); } catch (e2) { } }
          jset(ACT, r[0].id);
        } else { wipe(); try { LS.removeItem(ACT); } catch (e3) { } }
      }
      return true;
    },

    /** Dat viec "nhap ma" de lam sau khi nap lai app (sau khi doi profile). */
    setPendingJoin: function (code) { try { LS.setItem(PEND, code); } catch (e) { } },
    /** Goi luc khoi dong: neu co viec nhap ma dang cho thi lam ngay tren profile dang dung. */
    runPending: function (toast) {
      var code = null;
      try { code = LS.getItem(PEND); LS.removeItem(PEND); } catch (e) { }
      if (!code || !K.Sync) return;
      K.Sync.join(code, function (e) {
        if (toast) toast(e ? 'Không nhập được mã: ' + (e.message || 'kiểm tra mạng') : 'Đã bật đồng bộ và gộp dữ liệu từ TV kia');
        try { K.ui.refreshProfile(); } catch (x) { }
      });
    },
    reloadApp: function () { try { LS.setItem('yp_focus_pf', '1'); } catch (e2) { } setTimeout(function () { window.location.reload(); }, 350); },
    /** Sau khi nap lai app: co co dau thi tra ve true (1 lan) de giu con tro o nut tai khoan. */
    takeFocusFlag: function () { var f = false; try { f = LS.getItem('yp_focus_pf') === '1'; LS.removeItem('yp_focus_pf'); } catch (e) { } return f; }
  };
})();
