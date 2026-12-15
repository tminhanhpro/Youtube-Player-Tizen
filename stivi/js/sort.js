/* STivi - popup "Sap xep kenh": chon 1 kenh bat ky trong toan bo danh sach, dung Len/Xuong de doi vi tri, bam LUU de ap dung.
 * Chi dung VIS dong DOM co dinh (tai dung khi cuon) nen vai tram kenh van muot tren TV. Chi dung ES5.
 * ST.sorter.open(channels, startIdx, { defaults():[kenh], onSave(arr, kenhVuaDoi), onClose(daLuu, kenhVuaDoi) }) */
(function (W) {
  'use strict';
  var ST = W.ST = W.ST || {};
  var D = W.document;
  var VIS = 10, PAGE = 10;
  var KEY = { LEFT: 37, UP: 38, RIGHT: 39, DOWN: 40, ENTER: 13, BACK: 10009, ESC: 27, GREEN: 404, CHUP: 427, CHDOWN: 428 };
  var BAR = ['✔ LƯU', '✖ HỦY', '↺ MẶC ĐỊNH'];

  var el = null, shL = null, shR = null, bar = [], rows = [], ft = null, pad = null, backT = 0;
  var S = { open: false, arr: [], orig: [], cur: 0, top: 0, grab: false, bar: -1, cb: null, moved: null, backArm: false, typed: '' };

  function scrollTop(cursor, top, vis, n) {
    if (n <= vis) return 0;
    if (cursor < top) top = cursor; else if (cursor >= top + vis) top = cursor - vis + 1;
    return Math.max(0, Math.min(top, n - vis));
  }
  function centerTop(cursor, vis, n) { return Math.max(0, Math.min(cursor - Math.floor(vis / 2), Math.max(0, n - vis))); }
  function toast(m) { try { ST.app.toast(m); } catch (e) { } }

  function dirty() {
    if (S.arr.length !== S.orig.length) return true;
    for (var i = 0; i < S.arr.length; i++) if (S.arr[i] !== S.orig[i]) return true;
    return false;
  }

  function build() {
    el = D.createElement('div'); el.id = 'sortBox'; el.className = 'hidden';
    var box = D.createElement('div'); box.className = 'sbox'; el.appendChild(box);
    var hd = D.createElement('div'); hd.className = 'shd'; box.appendChild(hd);
    shL = D.createElement('span'); shR = D.createElement('span'); shR.className = 'shr'; hd.appendChild(shL); hd.appendChild(shR);
    var bb = D.createElement('div'); bb.className = 'sbar'; box.appendChild(bb);
    BAR.forEach(function (t, i) {
      var b = D.createElement('div'); b.className = 'sb'; b.textContent = t;
      b.onclick = function () { S.bar = i; barAction(i); };
      bb.appendChild(b); bar.push(b);
    });
    var rw = D.createElement('div'); rw.className = 'srows'; box.appendChild(rw);
    for (var r = 0; r < VIS; r++) {
      (function (r) {
        var d = D.createElement('div'); d.className = 'srow';
        var n = D.createElement('span'); n.className = 'sn';
        var nm = D.createElement('span'); nm.className = 'snm';
        var old = D.createElement('span'); old.className = 'sold';
        var mk = D.createElement('span'); mk.className = 'smk';
        d.appendChild(n); d.appendChild(nm); d.appendChild(old); d.appendChild(mk); rw.appendChild(d);
        d.onclick = function () { var i = S.top + r; if (i >= S.arr.length) return; S.bar = -1; if (i === S.cur) toggleGrab(); else { S.cur = i; paint(); } };
        rows.push({ el: d, n: n, nm: nm, old: old, mk: mk });
      })(r);
    }
    ft = D.createElement('div'); ft.className = 'sft'; box.appendChild(ft);
    D.body.appendChild(el);
    pad = ST.nav.numpad({
      wait: 1500, max: 4,
      onChange: function (b) { S.typed = b; paintHead(); },
      onCommit: function (num) { gotoPos(num); }
    });
  }

  function paintHead() {
    var n = S.arr.length;
    shL.textContent = 'SẮP XẾP KÊNH' + (dirty() ? '  •  đã thay đổi' : '');
    shR.textContent = S.typed ? 'Nhập số: ' + S.typed : (S.cur + 1) + ' / ' + n;
  }

  function paint() {
    var n = S.arr.length, r, i;
    for (i = 0; i < bar.length; i++) bar[i].className = 'sb' + (S.bar === i ? ' sel' : '');
    for (r = 0; r < VIS; r++) {
      var row = rows[r], idx = S.top + r, ch = S.arr[idx];
      if (!ch) { row.el.style.display = 'none'; continue; }
      row.el.style.display = '';
      var grabbed = S.grab && idx === S.cur;
      row.el.className = 'srow' + (idx === S.cur && S.bar < 0 ? ' sel' : '') + (grabbed ? ' grab' : '');
      row.n.textContent = idx + 1;
      row.nm.textContent = ch.name;
      var was = S.orig.indexOf(ch) + 1;
      row.old.textContent = was && was !== idx + 1 ? 'cũ ' + was : '';
      row.mk.textContent = grabbed ? '▲▼' : '';
    }
    ft.textContent = S.bar >= 0 ? 'Trái/Phải: chọn nút · OK: thực hiện · Xuống: về danh sách kênh'
      : S.grab ? 'ĐANG DỜI: Lên/Xuống dời 1 vị trí · CH+/CH-: dời 10 vị trí · Gõ số: dời tới vị trí đó · OK: thả kênh'
      : 'Lên/Xuống: chọn kênh · OK: nhấc kênh lên để dời · Gõ số: nhảy tới số · Xanh lá: LƯU · Back: hủy';
    paintHead();
  }

  function setCur(i, center) {
    var n = S.arr.length; if (!n) return;
    S.cur = Math.max(0, Math.min(n - 1, i));
    S.top = center ? centerTop(S.cur, VIS, n) : scrollTop(S.cur, S.top, VIS, n);
    paint();
  }
  /** Dang nhac kenh: dua kenh toi vi tri moi (0-based), giu nguyen thu tu cac kenh con lai. */
  function moveTo(j) {
    var n = S.arr.length; j = Math.max(0, Math.min(n - 1, j));
    if (j === S.cur) { setCur(j); return; }
    var it = S.arr.splice(S.cur, 1)[0]; S.arr.splice(j, 0, it);
    S.moved = it; setCur(j);
  }
  function gotoPos(num) {
    var n = S.arr.length; if (!n || num < 1) return;
    var j = Math.min(num, n) - 1;
    if (S.grab) moveTo(j); else setCur(j, true);
  }
  function toggleGrab() {
    if (!S.arr.length) return;
    S.grab = !S.grab; if (S.grab) S.moved = S.arr[S.cur];
    paint();
  }

  function close(saved) {
    if (!S.open) return;
    pad.cancel(); clearTimeout(backT);
    S.open = false; el.className = 'hidden';
    var cb = S.cb, last = S.moved; S.cb = null;
    if (cb && cb.onClose) cb.onClose(!!saved, last);
  }
  function save() {
    if (!dirty()) { toast('Chưa thay đổi gì'); close(false); return; }
    var cb = S.cb, last = S.moved;
    if (cb && cb.onSave && cb.onSave(S.arr.slice(), last) === false) return;     // khong luu duoc (danh sach vua doi): giu popup
    close(true);
  }
  function barAction(i) {
    if (i === 0) save();
    else if (i === 1) close(false);
    else if (S.cb && S.cb.defaults) {
      S.arr = S.cb.defaults().slice(); S.grab = false; setCur(S.cur, true);
      toast('Đã về thứ tự mặc định · bấm LƯU để áp dụng');
    }
  }

  function open(channels, startIdx, cb) {
    if (!el) build();
    if (!channels || !channels.length) return;
    S.arr = channels.slice(); S.orig = channels.slice(); S.cb = cb || {};
    S.grab = false; S.bar = -1; S.moved = null; S.backArm = false; S.typed = ''; S.open = true;
    el.className = '';
    setCur(startIdx || 0, true);
  }

  /** Xu ly 1 phim khi popup mo. Tra true neu da xu ly. rep = phim lap (giu phim). */
  function key(k, rep) {
    if (!S.open) return false;
    var n = S.arr.length;
    if ((k >= 48 && k <= 57) || (k >= 96 && k <= 105)) { if (S.bar < 0) pad.digit(k >= 96 ? k - 96 : k - 48); return true; }
    if (k === KEY.ENTER && S.bar < 0 && pad.active()) { pad.commit(); return true; }
    if (k !== KEY.BACK && k !== KEY.ESC) S.backArm = false;
    if (k === KEY.GREEN) { save(); return true; }
    if (S.bar >= 0) {
      if (k === KEY.LEFT) { S.bar = Math.max(0, S.bar - 1); paint(); }
      else if (k === KEY.RIGHT) { S.bar = Math.min(BAR.length - 1, S.bar + 1); paint(); }
      else if (k === KEY.DOWN) { S.bar = -1; paint(); }
      else if (k === KEY.ENTER) { if (!rep) barAction(S.bar); }
      else if (k === KEY.BACK || k === KEY.ESC) { S.bar = -1; paint(); }
      return true;
    }
    if (k === KEY.UP) {
      if (S.grab) moveTo(S.cur - 1);
      else if (S.cur === 0) { S.bar = 0; paint(); }
      else setCur(S.cur - 1);
    }
    else if (k === KEY.DOWN) { if (S.grab) moveTo(S.cur + 1); else setCur(S.cur >= n - 1 ? 0 : S.cur + 1, S.cur >= n - 1); }
    else if (k === KEY.CHDOWN) { if (S.grab) moveTo(S.cur - PAGE); else setCur(S.cur - PAGE); }
    else if (k === KEY.CHUP) { if (S.grab) moveTo(S.cur + PAGE); else setCur(S.cur + PAGE); }
    else if (k === KEY.ENTER) { if (!rep) toggleGrab(); }
    else if (k === KEY.BACK || k === KEY.ESC) {
      if (pad.active()) pad.cancel();
      else if (S.grab) { S.grab = false; paint(); }                         // Back khi dang nhac kenh: tha kenh o vi tri hien tai
      else if (!dirty() || S.backArm) close(false);
      else { S.backArm = true; toast('Bấm Back lần nữa để hủy các thay đổi (hoặc Xanh lá để lưu)'); clearTimeout(backT); backT = setTimeout(function () { S.backArm = false; }, 2500); }
    }
    return true;
  }

  ST.sorter = { open: open, key: key, isOpen: function () { return S.open; }, close: close };
})(typeof window !== 'undefined' ? window : global);
if (typeof module !== 'undefined') module.exports = (typeof window !== 'undefined' ? window : global).ST.sorter;
