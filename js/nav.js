/* Dieu huong bang remote Samsung: mui ten (di chuyen theo hinh hoc), OK, giu OK, BACK, phim mau... */
(function () {
  'use strict';
  var K = window.K;

  var KEYS = {
    37: 'left', 38: 'up', 39: 'right', 40: 'down', 13: 'enter', 10009: 'back', 27: 'back', 8: 'back',
    415: 'play', 19: 'pause', 10252: 'playpause', 413: 'stop', 417: 'ff', 412: 'rw',
    10233: 'next', 10232: 'prev', 427: 'chup', 428: 'chdown',
    403: 'red', 404: 'green', 405: 'yellow', 406: 'blue', 457: 'info',
    10133: 'menu', 10135: 'menu', 93: 'menu', 447: 'volup', 448: 'voldown',
    65376: 'imedone', 65385: 'imecancel'
  };
  var REGISTER = ['MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop', 'MediaFastForward', 'MediaRewind',
    'MediaTrackPrevious', 'MediaTrackNext', 'ChannelUp', 'ChannelDown', 'ColorF0Red', 'ColorF1Green',
    'ColorF2Yellow', 'ColorF3Blue', 'Info', 'Menu', 'Tools'];

  var N = K.nav = {
    scope: null,              // phan tu gioi han dieu huong (hop thoai); null = ca man hinh chinh
    onKey: null,              // function(name, event) -> true neu da xu ly (chay truoc)
    onBack: null,
    longMs: 600
  };
  var held = null;            // {el, timer, fired}

  N.register = function () {
    try {
      if (window.tizen && tizen.tvinputdevice) REGISTER.forEach(function (k) { try { tizen.tvinputdevice.registerKey(k); } catch (e) { } });
    } catch (e) { }
  };

  function visible(el) {
    if (el.disabled || el.hasAttribute('data-off')) return false;
    var r = el.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) return false;
    for (var p = el; p && p !== document.body; p = p.parentNode) {
      if (p.nodeType === 1 && p.hidden) return false;
      if (p.nodeType === 1) { var st = window.getComputedStyle(p); if (st.display === 'none' || st.visibility === 'hidden') return false; }
    }
    return true;
  }

  function scrollParent(el) {
    for (var p = el.parentNode; p && p !== document.body; p = p.parentNode) {
      if (p.nodeType === 1 && p.classList.contains('scroll')) return p;
    }
    return null;
  }

  function root() { return N.scope || document.getElementById('stage'); }

  N.items = function () {
    var all = root().querySelectorAll('[data-nav]');
    var out = [];
    for (var i = 0; i < all.length; i++) if (visible(all[i])) out.push(all[i]);
    return out;
  };

  /* O nhap: di chuyen toi chi chon (readonly, khong bat ban phim); bam OK moi mo ban phim; xong/roi o thi khoa lai. */
  N.editing = function () { var a = document.activeElement; return !!(a && a.tagName === 'INPUT' && !a.readOnly); };
  function startEdit(inp) {
    inp.readOnly = false; inp._reopen = true;       // co nay de focusout khong khoa lai o nhap ngay luc dang mo
    try { inp.blur(); } catch (e) { }
    setTimeout(function () {
      inp._reopen = false;
      try { inp.focus(); var n = inp.value.length; inp.setSelectionRange(n, n); } catch (e2) { }
    }, 30);
  }
  document.addEventListener('focusout', function (e) {
    var t = e.target;
    if (t && t.tagName === 'INPUT' && t.hasAttribute('data-nav') && !t._reopen) {
      t.readOnly = true;
      setTimeout(function () { if (window.K && K.fit) K.fit(); }, 60);   // ban phim dong -> bo cuc ve vua man hinh
    }
  }, true);

  N.focus = function (el) {
    if (!el) return;
    if (el.tagName === 'INPUT' && el.hasAttribute('data-nav') && document.activeElement !== el) el.readOnly = true;
    try { el.focus(); } catch (e) { }
    N.ensureVisible(el);
  };

  N.ensureVisible = function (el) {
    var sp = scrollParent(el);
    if (!sp) return;
    var r = el.getBoundingClientRect(), s = sp.getBoundingClientRect();
    var k = (s.height / sp.offsetHeight) || 1;
    var m = 24 * k;
    if (r.top < s.top + m) sp.scrollTop -= (s.top + m - r.top) / k;
    else if (r.bottom > s.bottom - m) sp.scrollTop += (r.bottom - (s.bottom - m)) / k;
  };

  N.focusFirst = function () {
    var it = N.items();
    if (it.length) N.focus(it[0]);
  };

  /* Nho vi tri cua phan tu dang co tieu diem de khoi phuc khi no bi xoa */
  document.addEventListener('focusin', function (e) {
    var t = e.target;
    if (t && t.getBoundingClientRect && t.hasAttribute && t.hasAttribute('data-nav')) { var r = t.getBoundingClientRect(); N.lastPos = { x: (r.left + r.right) / 2, y: (r.top + r.bottom) / 2 }; }
  }, true);
  function nearestTo(pos, items) {
    if (!pos) return null;
    var best = null, bd = 1e18;
    items.forEach(function (c) { var r = c.getBoundingClientRect(), dx = (r.left + r.right) / 2 - pos.x, dy = (r.top + r.bottom) / 2 - pos.y, d = dx * dx + dy * dy; if (d < bd) { bd = d; best = c; } });
    return best;
  }
  function move(dir) {
    var cur = document.activeElement;
    var items = N.items();
    if (!cur || cur === document.body || items.indexOf(cur) < 0) {             // mat tieu diem (the vua bi ve lai...): nhay toi phan tu gan vi tri cu nhat, khong ve dau trang
      if (items.length) N.focus(nearestTo(N.lastPos, items) || items[0]);
      return;
    }
    var trap = cur.closest ? cur.closest('[data-nav-trap]') : null;     // dang o trong bang noi (chip chu de / goi y): chi di chuyen trong bang, khong nhay xuong nut bi bang che
    if (trap) items = items.filter(function (c) { return trap.contains(c); });
    var ov = cur.getAttribute('data-nav-' + dir);
    if (ov) { var t = document.getElementById(ov); if (t) { N.focus(t); return; } }
    var r = cur.getBoundingClientRect();
    var cx = (r.left + r.right) / 2, cy = (r.top + r.bottom) / 2;
    var mySp = scrollParent(cur);
    var best = null, bestScore = 1e18;
    for (var i = 0; i < items.length; i++) {
      var c = items[i];
      if (c === cur) continue;
      var rc = c.getBoundingClientRect();
      var sp = scrollParent(c);
      if (sp && sp !== mySp) {            // chi nhan phan tu dang thay duoc trong khung cuon khac
        var sr = sp.getBoundingClientRect();
        if (rc.bottom < sr.top + 4 || rc.top > sr.bottom - 4) continue;
      }
      var ccx = (rc.left + rc.right) / 2, ccy = (rc.top + rc.bottom) / 2;
      var primary, cross, overlap;
      if (dir === 'right') { if (ccx <= cx + 1) continue; primary = Math.max(0, rc.left - r.right); overlap = !(rc.bottom <= r.top || rc.top >= r.bottom); cross = Math.abs(ccy - cy); }
      else if (dir === 'left') { if (ccx >= cx - 1) continue; primary = Math.max(0, r.left - rc.right); overlap = !(rc.bottom <= r.top || rc.top >= r.bottom); cross = Math.abs(ccy - cy); }
      else if (dir === 'down') { if (ccy <= cy + 1) continue; primary = Math.max(0, rc.top - r.bottom); overlap = !(rc.right <= r.left || rc.left >= r.right); cross = Math.abs(ccx - cx); }
      else { if (ccy >= cy - 1) continue; primary = Math.max(0, r.top - rc.bottom); overlap = !(rc.right <= r.left || rc.left >= r.right); cross = Math.abs(ccx - cx); }
      /* Cung hang (trai/phai) hoac cung cot (len/xuong): tam cua cai nay nam trong be rong cua cai kia -> uu tien tuyet doi, di thang du cach bao xa / co khoang trong. */
      var aligned = (dir === 'left' || dir === 'right') ? ((ccy >= r.top && ccy <= r.bottom) || (cy >= rc.top && cy <= rc.bottom)) : ((ccx >= r.left && ccx <= r.right) || (cx >= rc.left && cx <= rc.right));
      var score = (aligned ? 0 : overlap ? 1e5 : 1e6) + primary + (aligned ? cross * 0.05 : cross * 0.7);
      if (score < bestScore) { bestScore = score; best = c; }
    }
    if (best) N.focus(best);
    else if (N.scope && N.scope._edge) N.scope._edge(dir, cur);      // het duong trong bang noi: cho bang tu xu ly (vd bang xo xuong dong lai khi bam LEN o dong dau)
  }
  N.move = move;

  function fireLong(el) {
    var ev;
    try { ev = new CustomEvent('longpress', { bubbles: false }); } catch (e) { ev = document.createEvent('Event'); ev.initEvent('longpress', false, true); }
    el.dispatchEvent(ev);
  }

  function isInput(el) { return el && el.tagName === 'INPUT'; }

  document.addEventListener('keydown', function (e) {
    var name = KEYS[e.keyCode] || (e.key === 'Backspace' ? 'back' : null);
    if (K.ui && K.ui.blackout && K.ui.blackout()) {              // man hinh den: moi phim (tru am luong) chi de danh thuc, khong bam nham vao nut nao
      if (name === 'volup' || name === 'voldown') return;
      e.preventDefault(); e.stopPropagation(); K.ui.wake(); return;
    }
    if (K.ui && K.ui.anyKey) K.ui.anyKey(name, e);
    if (K.ui && K.ui.fullscreen && K.ui.fullscreen()) {          // dang toan man hinh: moi phim = thu nho
      var media = name === 'play' || name === 'pause' || name === 'playpause' || name === 'next';
      if (name !== 'volup' && name !== 'voldown') {
        K.ui.exitFullscreen();
        if (!media) { e.preventDefault(); return; }
      }
    }
    if (!name) return;
    var cur = document.activeElement;
    var inp = isInput(cur);

    /* Dang go chu trong o nhap: phim Xoa lui (Backspace, ma 8) phai xoa tung ky tu, KHONG phai nut Back (Back that cua remote la 10009 / Esc). */
    if (inp && !cur.readOnly && (e.keyCode === 8 || e.key === 'Backspace')) return;

    if (N.onKey && N.onKey(name, e)) { e.preventDefault(); return; }

    if (inp && cur.readOnly) {                     // dang chi chon o nhap: OK = mo ban phim, phim khac = di chuyen binh thuong
      if (name === 'enter') { e.preventDefault(); if (!e.repeat) startEdit(cur); return; }
    } else if (inp) {
      if (name === 'imedone' || (name === 'enter' && !window.tizen)) { e.preventDefault(); cur.dispatchEvent(new CustomEvent('submit-input')); return; }
      if (name === 'imecancel') { cur.readOnly = true; return; }
      if (name === 'enter') return;                // dang soan: OK de ban phim xu ly
      if (name === 'back') { cur.blur(); e.preventDefault(); return; }
      if (name === 'left' && cur.selectionStart > 0) return;
      if (name === 'right' && cur.selectionEnd < cur.value.length) return;
    }

    switch (name) {
      case 'left': case 'right': case 'up': case 'down': e.preventDefault(); move(name); break;
      case 'enter':
        e.preventDefault();
        if (!cur || cur === document.body || !cur.hasAttribute || !cur.hasAttribute('data-nav')) return;
        if (e.repeat) return;
        if (cur.hasAttribute('data-long')) {
          held = { el: cur, fired: false, timer: setTimeout(function () { if (held) { held.fired = true; fireLong(held.el); } }, N.longMs) };
        } else cur.click();
        break;
      case 'back':
        e.preventDefault();
        if (N.onBack) N.onBack();
        break;
      case 'menu': e.preventDefault(); if (K.ui && K.ui.onMenu) K.ui.onMenu(cur); break;
      default:
        if (K.ui && K.ui.onMedia) { if (K.ui.onMedia(name)) e.preventDefault(); }
    }
  });

  document.addEventListener('keyup', function (e) {
    if (KEYS[e.keyCode] !== 'enter' || !held) return;
    var h = held; held = null;
    clearTimeout(h.timer);
    if (!h.fired && document.activeElement === h.el) h.el.click();
  });
})();
