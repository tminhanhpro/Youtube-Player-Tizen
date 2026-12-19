/* GHI CHU: sua config.xml, shell.js, index.html, icon.png, img/, data/, player.html trong goi => PHAI cai lai bang Tizen Studio va PHAI BAO CHU APP.
 * Chi sua js / css / app.html / yt/ => tu cap nhat qua GitHub, khong can bao. */
(function () {
  'use strict';
  window.ypBox = function (title, msg, restart) {
    var prev = document.activeElement, root = document.createElement('div'), btns = [], i = 0;
    root.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:99999;background:rgba(0,0,0,.8);display:flex;align-items:center;justify-content:center;color:#fff;text-align:center';
    var box = document.createElement('div'); box.style.cssText = 'width:1000px;padding:50px;border-radius:24px;background:#1d1a38;border:3px solid #5b2ee5';
    function add(tag, text, css) { var e = document.createElement(tag); e.textContent = text; e.style.cssText = css; box.appendChild(e); return e; }
    add('div', title, 'font-size:44px;font-weight:700;margin-bottom:24px');
    add('div', msg, 'font-size:28px;line-height:42px;margin-bottom:36px;white-space:pre-line');
    function close() { window.removeEventListener('keydown', key, true); document.body.removeChild(root); if (prev && prev.focus) prev.focus(); }
    function paint() { btns.forEach(function (b, n) { b.style.background = n === i ? '#f5144f' : '#34305c'; }); }
    function btn(text, act) { var b = add('span', text, 'display:inline-block;font-size:30px;padding:18px 44px;margin:0 14px;border-radius:40px'); b._a = act; b.onclick = act; btns.push(b); }
    btn('Đóng', close);
    if (restart) { btn('Khởi động lại', restart); i = 1; }
    function key(e) {
      var k = e.keyCode; e.preventDefault(); e.stopImmediatePropagation();
      if (k === 37) i = 0; else if (k === 39) i = btns.length - 1;
      else if (k === 13) return btns[i]._a(); else if (k === 10009 || k === 27 || k === 8) return close();
      paint();
    }
    window.addEventListener('keydown', key, true); root.appendChild(box); document.body.appendChild(root); paint();
  };

  /* ───────────── Thông báo cập nhật (dùng chung MUSIC / KARAOKE / STUBE) ─────────────
   * Mở app ~5 giây sau và cứ 10 phút một lần, hỏi GitHub. Có bản mới (đã tải xong) -> hiện hộp ĐỎ to giữa màn hình:
   * nút CẬP NHẬT nằm đầu (bên trái), nút BỎ QUA bên phải. Bỏ qua = không nhắc lại cho đến lần mở app sau. */
  var CHECK_MS = 10 * 60 * 1000, shown = false, skipped = false, busy = false;

  /** Hộp ĐỎ to giữa màn hình, 2 nút: trái (mặc định chọn trước) và phải. Back / Esc = bấm nút phải nếu escRight, ngược lại nút trái. */
  function redBox(o) {
    var prev = document.activeElement, i = o.sel || 0, btns = [];
    var root = document.createElement('div');
    root.tabIndex = -1;
    root.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;background:rgba(0,0,0,.72);display:flex;align-items:center;justify-content:center;color:#fff;text-align:center;font-family:Arial,Helvetica,sans-serif;outline:none';
    var box = document.createElement('div');
    box.style.cssText = 'width:' + (five ? 1700 : (o.more ? 1500 : 1250)) + 'px;max-width:96%;padding:56px 50px 50px;border-radius:28px;background:linear-gradient(180deg,#e0102f,#a80a22);border:6px solid #fff;box-shadow:0 0 0 12px rgba(224,16,47,.45),0 30px 90px rgba(0,0,0,.8)';
    function add(text, css) { var e = document.createElement('div'); e.textContent = text; e.style.cssText = css; box.appendChild(e); }
    add(o.title, 'font-size:72px;font-weight:800;letter-spacing:2px;margin-bottom:22px');
    if (o.msg) add(o.msg, 'font-size:36px;line-height:54px;margin-bottom:44px;white-space:pre-line');
    else box.firstChild.style.marginBottom = '44px';
    var row = document.createElement('div'); row.style.cssText = 'display:flex;flex-wrap:nowrap;justify-content:center;align-items:center;padding:10px 0'; box.appendChild(row);
    function close() {
      window.removeEventListener('keydown', key, true);
      try { document.body.removeChild(root); } catch (e) { }
      try { if (prev && prev.focus) prev.focus(); } catch (e) { }
      if (o.onClose) o.onClose();
    }
    function paint() {
      btns.forEach(function (b, n) {
        var on = n === i;
        b.style.background = on ? '#fff' : 'rgba(0,0,0,.35)';
        b.style.color = on ? '#c4082a' : '#fff';
        b.style.transform = on ? 'scale(1.05)' : 'none';
        b.style.boxShadow = on ? 'box-shadow:0 0 0 5px #00E5FF,0 0 0 9px rgba(255,255,255,.9),0 0 36px 14px rgba(0,229,255,.65)' : 'none';
        b.style.position = 'relative'; b.style.zIndex = on ? '3' : '1';
      });
    }
    var compact = !!o.more, five = compact && o.more.length + 2 + (o.mid ? 1 : 0) >= 5;          // 4 nut tro len: chu va khoang cach gon lai cho vua hop
    function btn(text, act, wide) {
      var run = function () { close(); act(); };
      var b = document.createElement('div'); b.textContent = text; b._a = run; b.onclick = run;
      b.style.cssText = 'flex:none;white-space:nowrap;margin:0 ' + (five ? 24 : (compact ? 24 : 36)) + 'px;font-size:' + (five ? 36 : (compact ? 40 : 44)) + 'px;font-weight:800;padding:22px ' + (five ? 34 : (compact ? 44 : (wide ? 64 : 56))) + 'px;border-radius:60px;border:4px solid #fff;cursor:pointer;transition:transform .1s';
      row.appendChild(b); btns.push(b);
    }
    btn(o.left[0], o.left[1], true);        // nút bên trái (nằm đầu)
    if (o.mid) btn(o.mid[0], o.mid[1], false);   // nút giữa (tuỳ chọn)
    if (o.more) o.more.forEach(function (m) { btn(m[0], m[1], false); });      // các nút thêm giữa trái và phải (vd STIVI: MUSIC, STUBE)
    btn(o.right[0], o.right[1], false);     // nút bên phải
    function key(e) {
      var k = e.keyCode;
      e.preventDefault(); e.stopImmediatePropagation();
      if (k === 37) i = Math.max(0, i - 1); else if (k === 39) i = Math.min(btns.length - 1, i + 1);
      else if (k === 13) return btns[i]._a();
      else if (k === 10009 || k === 27 || k === 8) return btns[o.escRight ? btns.length - 1 : 0]._a();
      paint();
    }
    window.addEventListener('keydown', key, true);
    root.appendChild(box); document.body.appendChild(root); paint();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); root.focus(); } catch (e) { }   // lấy phím khỏi khung YouTube nhúng
  }

  window.ypRedBox = redBox;          // cho STIVI (thư mục stivi/) dùng chung hộp đỏ

  window.ypUpdateNotice = function (ver, onUpdate) {
    if (shown) return;
    shown = true;
    redBox({
      title: 'CÓ BẢN CẬP NHẬT MỚI',
      msg: 'Đã tải xong bản mới' + (ver ? ' (' + ver + ')' : '') + '.\nBấm CẬP NHẬT để khởi động lại và dùng ngay.\n(Đang phát nhạc / video sẽ bị ngắt khi cập nhật.)',
      left: ['CẬP NHẬT', onUpdate], right: ['BỎ QUA', function () { skipped = true; }],
      escRight: true, onClose: function () { shown = false; }
    });
  };

  var exitOpen = false;
  var MODE_NAME = { music: 'MUSIC', youtube: 'STUBE', stivi: 'STIVI' };
  /** Chế độ đang chạy. Mỗi giao diện tự ghi window.YP_MODE khi nạp (music | youtube | stivi); không có thì lấy khoá app_mode.
   *  (Không đoán theo địa chỉ trang: app vỏ nạp cả 3 giao diện qua index.html nên địa chỉ luôn giống nhau.) */
  function curMode() {
    var m = window.YP_MODE;
    if (!m) { try { m = window.localStorage.getItem('app_mode'); } catch (e) { } }
    return m === 'youtube' || m === 'stivi' ? m : 'music';
  }
  /** 2 nút chuyển sang 2 chế độ còn lại (không có chế độ đang chạy). */
  function otherModes(cur) {
    function go(id) {
      return function () {
        try { window.localStorage.setItem('app_mode', id); } catch (e) { }
        try { if (cur === 'music' && window.K && window.K.ctl && window.K.ctl.saveResume) window.K.ctl.saveResume(); } catch (e) { }
        try { if (cur === 'youtube' && window.K && window.K.History && window.K.History.flush) window.K.History.flush(); } catch (e) { }
        try { if (cur === 'music' && window.K && window.K.player && window.K.player.stop) window.K.player.stop(); } catch (e) { }
        setTimeout(function () { window.location.href = cur === 'music' ? 'index.html' : '../index.html'; }, 150);     // index.html = app vỏ: đọc app_mode rồi vào đúng giao diện
      };
    }
    return ['music', 'youtube', 'stivi'].filter(function (m) { return m !== cur; }).map(function (m) { return [MODE_NAME[m], go(m)]; });
  }
  /** Hộp hỏi thoát app - MỘT hộp dùng chung cả 3 chế độ (MUSIC, KARAOKE · STUBE · STIVI).
   *  Bố cục: logo · tiêu đề · "Đang ở chế độ" · [Ở LẠI][LÀM MỚI] · [chế độ khác 1][chế độ khác 2] · [THOÁT APP].
   *  Nút bo tròn như viên thuốc. Phím: ◀ ▶ đổi nút trong hàng, ▲ ▼ đổi hàng, OK chọn, Back = ở lại.
   *  Không dùng CSS gap (Chromium 56 của Tizen 5.0 không hỗ trợ): khoảng cách bằng margin. */
  window.ypExitBox = function () {
    if (exitOpen) return;
    exitOpen = true;
    var cur = curMode(), prev = document.activeElement;
    var root = document.createElement('div');
    root.tabIndex = -1;
    root.style.cssText = 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;background:rgba(0,0,0,.74);display:flex;align-items:center;justify-content:center;color:#fff;text-align:center;font-family:Arial,Helvetica,sans-serif;outline:none';
    var box = document.createElement('div');
    box.style.cssText = 'width:1700px;max-width:96%;box-sizing:border-box;padding:34px 44px 44px;border-radius:40px;background:linear-gradient(180deg,#8a0b14,#5c050b);border:6px solid #fff;box-shadow:0 0 0 12px rgba(224,16,47,.45),0 30px 90px rgba(0,0,0,.85)';
    function add(tag, css, text) { var e = document.createElement(tag); e.style.cssText = css; if (text != null) e.textContent = text; box.appendChild(e); return e; }

    var logo = add('img', 'display:block;margin:0 auto 6px;height:120px;width:auto');
    var lp = (cur === 'music' ? '' : '../') + 'img/logo.png', tried = 0;
    logo.onerror = function () { if (!tried++) logo.src = (cur === 'music' ? '../' : '') + 'img/logo.png'; else logo.style.display = 'none'; };
    logo.src = lp;
    add('div', 'font-size:64px;font-weight:800;letter-spacing:1px;line-height:80px', 'THOÁT HAY ĐỔI CHẾ ĐỘ?');
    add('div', 'font-size:34px;font-weight:700;line-height:50px;margin:4px 0 22px', 'Đang ở chế độ: ' + MODE_NAME[cur]);

    var rows = [], btns = [];
    var rowEls = [];
    var BASE = 'flex:1 1 0;min-width:0;box-sizing:border-box;margin:12px;height:104px;line-height:96px;border-radius:60px;border:4px solid #fff;font-size:46px;font-weight:800;white-space:nowrap;overflow:hidden;cursor:pointer;transition:transform .08s;';
    var SKIN = {
      stay: 'background:linear-gradient(180deg,#f2641c,#d8300a);color:#fff',
      refresh: 'background:linear-gradient(180deg,#f2641c,#d8300a);color:#fff',
      mode: 'background:linear-gradient(180deg,#2f6bff,#1043c9);color:#fff',
      quit: 'background:linear-gradient(180deg,#f0141e,#c20a12);color:#fff'
    };
    function btn(ri, kind, text, act) {
      var e = document.createElement('div');
      e.textContent = text; e._kind = kind;
      e._a = function () { close(); act(); }; e.onclick = e._a;
      rowEls[ri].appendChild(e); rows[ri].push(e); btns.push(e);
    }
    function newRow(label) {
      if (label) add('div', 'font-size:28px;font-weight:700;line-height:40px;margin:14px 0 2px;letter-spacing:1px', label);
      var r = add('div', 'display:flex;flex-wrap:nowrap;margin:0 -12px;align-items:stretch');
      rowEls.push(r); rows.push([]); return rows.length - 1;
    }
    var r0 = newRow('');
    btn(r0, 'stay', 'Ở LẠI', function () { });
    btn(r0, 'refresh', 'LÀM MỚI (F5)', function () { try { if (window.NetWatch) window.NetWatch.refresh(); else window.location.reload(); } catch (e) { } });
    var r1 = newRow('CHUYỂN SANG CHẾ ĐỘ KHÁC');
    otherModes(cur).forEach(function (m) { btn(r1, 'mode', m[0], m[1]); });
    var r2 = newRow('');
    btn(r2, 'quit', 'THOÁT APP', function () {
      try { if (window.tizen && tizen.application) tizen.application.getCurrentApplication().exit(); else window.close(); } catch (e) { }
    });

    var sr = 0, sc = 0;
    function paint() {
      btns.forEach(function (b) {
        var on = rows[sr][sc] === b;
        b.style.cssText = BASE + SKIN[b._kind] + (on ? ';border-color:#fff;position:relative;z-index:3;transform:scale(1.06);filter:brightness(1.12);box-shadow:0 0 0 5px #00E5FF,0 0 0 9px rgba(255,255,255,.9),0 0 36px 14px rgba(0,229,255,.65)' : '');
      });
    }
    function close() {
      window.removeEventListener('keydown', key, true);
      try { document.body.removeChild(root); } catch (e) { }
      try { if (prev && prev.focus) prev.focus(); } catch (e) { }
      exitOpen = false;
    }
    function key(e) {
      var k = e.keyCode;
      e.preventDefault(); e.stopImmediatePropagation();
      if (k === 37) sc = Math.max(0, sc - 1);
      else if (k === 39) sc = Math.min(rows[sr].length - 1, sc + 1);
      else if (k === 38) { sr = Math.max(0, sr - 1); sc = Math.min(sc, rows[sr].length - 1); }
      else if (k === 40) { sr = Math.min(rows.length - 1, sr + 1); sc = Math.min(sc, rows[sr].length - 1); }
      else if (k === 13) return rows[sr][sc]._a();
      else if (k === 10009 || k === 27 || k === 8) return rows[0][0]._a();       // Back = ở lại
      paint();
    }
    window.addEventListener('keydown', key, true);
    root.appendChild(box); document.body.appendChild(root); paint();
    try { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); root.focus(); } catch (e) { }
  };

  function ls(k, v) { try { if (v === undefined) return window.localStorage.getItem(k); if (v === null) window.localStorage.removeItem(k); else window.localStorage.setItem(k, String(v)); } catch (e) { } return null; }
  /** Chống lặp: đã bấm CẬP NHẬT cho một bản mà lần mở sau vẫn báo đúng bản đó 2 lần -> thôi nhắc, hiện bảng chẩn đoán MỘT lần (bản mới hơn thì nhắc lại bình thường). */
  function stuck(v) {
    var t = (ls('yp_upd_try') || '').split('|');
    return t[0] === v && +t[1] >= 2;
  }
  function tick() {
    var Y = window.YPShell;
    if (!Y || !Y.ready || skipped || shown || busy || !Y.enabled()) return;
    if (Y.pending && Y.pending === Y.short) Y.pending = '';       // bản đã tải chính là bản đang chạy: không còn gì để cập nhật
    function notify(v) {
      if (stuck(v)) {
        if (ls('yp_upd_diag') !== v) {
          ls('yp_upd_diag', v); skipped = true;
          if (Y.diag) Y.diag(function (t) { window.ypBox('Chưa áp dụng được bản ' + v, 'Đã bấm CẬP NHẬT nhiều lần nhưng app vẫn chạy bản cũ. Chụp màn hình này gửi để sửa:\n\n' + t); });
        }
        return;
      }
      window.ypUpdateNotice(v, function () {
        var t = (ls('yp_upd_try') || '').split('|');
        ls('yp_upd_try', v + '|' + (t[0] === v ? (+t[1] || 0) + 1 : 1));
        Y.restart();
      });
    }
    if (Y.pending) { notify(Y.pending); return; }        // đã tải sẵn từ trước
    busy = true;
    Y.check(function (e, r) {
      busy = false;
      if (!e && r && r.state === 'new') notify(r.short);
    });
  }
  setTimeout(tick, 5000);
  setInterval(tick, CHECK_MS);
  window.YP_NOTE = 'Cập nhật từ GitHub: js, css, app.html, thư mục yt/ (tự áp dụng).\nPhải cài lại bằng Tizen Studio khi sửa: config.xml, shell.js, index.html, icon.png, img/, data/, player.html.';
})();
