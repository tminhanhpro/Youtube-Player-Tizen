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
  window.YP_NOTE = 'Cập nhật từ GitHub: js, css, app.html, thư mục yt/ (tự áp dụng).\nPhải cài lại bằng Tizen Studio khi sửa: config.xml, shell.js, index.html, icon.png, img/, data/, player.html.';
})();
