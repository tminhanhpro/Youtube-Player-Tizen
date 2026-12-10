/* Client relay tren TV: hoi lenh tu dien thoai qua may chu relay (Vercel), chay bang K.api.handle(), gui tra loi ve. */
(function () {
  'use strict';
  var K = window.K, S = K.settings;
  var running = false, gen = 0, fails = 0, online = false, lastOk = 0, timer = null;
  var R = K.relay = { onStatus: null };

  function base() { return String(S.relayUrl || '').replace(/\/+$/, ''); }
  function auth(tok) { return { Authorization: 'Bearer ' + tok, 'Content-Type': 'application/json' }; }
  function setOnline(v) { if (online !== v) { online = v; if (R.onStatus) R.onStatus(v); } }

  R.pairUrl = function () { var b = base(); return b ? b + '/?token=' + encodeURIComponent(S.token) : ''; };
  R.status = function () { return !base() ? 'none' : online ? 'online' : 'offline'; };

  function answer(b, tok, id, res) {
    return K.http('POST', b + '/api/_tv/answer', { headers: auth(tok), body: JSON.stringify({ id: id, status: res.status, json: res.json }), timeout: 10000 })
      .catch(function () { /* mat goi: dien thoai se tu thu lai */ });
  }
  function serve(b, tok, req) {
    if (Date.now() - (req.t || 0) > 13000) return;              // dien thoai da bo cuoc
    K.api.handle({ method: req.method, path: req.path, query: req.query, headers: req.headers, body: req.body })
      .then(function (res) { return answer(b, tok, req.id, res); });
  }

  function next(ms, g) { clearTimeout(timer); timer = setTimeout(function () { loop(g); }, ms); }

  function loop(g) {
    if (!running || g !== gen) return;
    var b = base();
    if (!b) { setOnline(false); next(3000, g); return; }
    var tok = S.token, quick = !online;
    K.http('POST', b + '/api/_tv/poll', { headers: auth(tok), body: quick ? '{"quick":true}' : '{}', timeout: 20000 }).then(function (r) {
      if (g !== gen) return;
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var j = JSON.parse(r.text);
      fails = 0; lastOk = Date.now(); setOnline(true);
      (j.reqs || []).forEach(function (q) { serve(b, tok, q); });
      next((j.reqs || []).length ? 0 : 50, g);
    }).then(null, function () {
      if (g !== gen) return;
      fails++; setOnline(false);
      next(Math.min(1000 * fails, 10000), g);
    });
  }

  R.start = function () { running = true; gen++; fails = 0; loop(gen); };
  R.restart = function () { R.start(); if (R.onStatus) R.onStatus(online); };
  R.onTokenReset = function () { /* vong hoi dang chay se doc token moi o lan sau; phan hoi lan nay van dung token cu */ };

  /** Ve noi dung hop thoai QR vao phan tu `area`. */
  R.renderQr = function (area) {
    area.innerHTML = '';
    var url = R.pairUrl();
    if (!url) {
      area.innerHTML = '<div class="muted" style="font-size:22px;margin-top:16px;line-height:1.45">Chưa có máy chủ remote.<br>Vào <b>Cài đặt → Máy chủ remote điện thoại</b> và nhập địa chỉ relay (Vercel) của bạn.<br>Xem hướng dẫn trong file HUONG_DAN_PHAN2.md.</div>';
      return;
    }
    var c = document.createElement('canvas'); c.style.marginTop = '12px'; c.style.borderRadius = '12px';
    try { K.qrDraw(c, url, 360); } catch (e) { area.innerHTML = '<div class="muted">Địa chỉ quá dài để tạo mã QR</div>'; return; }
    area.appendChild(c);
    var st = document.createElement('div'); st.className = 'muted'; st.style.marginTop = '10px'; st.style.fontSize = '22px';
    function upd() { st.innerHTML = online ? '<span style="color:#3ddc84">● Relay đã kết nối</span>' : '<span style="color:#ff8a65">● Relay chưa kết nối — kiểm tra mạng / địa chỉ</span>'; }
    upd(); R.onStatus = function () { if (st.parentNode) upd(); };
    area.appendChild(st);
    var tip = document.createElement('div'); tip.className = 'muted'; tip.style.cssText = 'font-size:20px;margin-top:6px;word-break:break-all';
    tip.textContent = 'Mở camera điện thoại, quét mã. (Cùng mạng không bắt buộc)';
    area.appendChild(tip);
  };
})();
