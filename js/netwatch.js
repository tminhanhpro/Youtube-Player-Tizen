/* NETWATCH - theo doi ket noi mang, dung chung MUSIC / KARAOKE / STUBE / STIVI.
 *
 *  - Mat mang (Wi-Fi rot, modem mat Internet, khong vao duoc YouTube...) -> hop DO to giua man hinh, noi ro bi gi + dem gio mat mang.
 *  - Co mang lai (cung Wi-Fi hoac doi sang Wi-Fi khac) -> hop XANH "DA CO MANG TRO LAI" + tu lam moi app (F5) sau 5 giay.
 *  - Lam moi nhanh (F5): phim F5 tren ban phim, nut OK trong hop, hoac Back -> hop "THOAT UNG DUNG?" -> LAM MOI, hoac Cai dat -> Lam moi app.
 *  - Nap SOM NHAT co the (truoc cac file khac) de nhan phim truoc khi hop khac / trang giu phim.
 *  Chi kiem tra mang bang anh nho (khong dung XHR) de khong vuong CORS. */
(function () {
  'use strict';
  if (window.NetWatch) return;

  var W = window, D = document;
  var IVL_ON = 7000, IVL_OFF = 3000, PROBE_TO = 6000, AUTO_SEC = 5;
  var NEED_FAIL = 2, NEED_FAIL_YT = 3;           // so lan loi lien tiep moi bao (tranh bao nham khi mang chap chon 1 nhip)
  var PROBE_NET = 'https://www.gstatic.com/images/branding/product/1x/googleg_48dp.png';
  var PROBE_YT = 'https://www.youtube.com/favicon.ico';
  var IS_STIVI = /\/stivi\//.test(W.location.pathname + '') || /stivi/i.test(D.title || '');

  /* hooks (do trinh phat / controller gan): busy() = dang co bai dang phat hoac dang cho mang de phat tiep -> KHONG che man hinh, KHONG tu lam moi (F5) khi co mang lai.
   * note() = doan chu them vao dai do khi dang phat luc mat mang (vi du "bai nay da tai san"). */
  var hooks = { busy: null, note: null };
  function isBusy() { try { return !!(hooks.busy && hooks.busy()); } catch (e) { return false; } }

  var st = {
    down: false, since: 0, code: '', fails: 0, failsYt: 0, timer: 0, busy: false,
    box: null, banner: null, mode: '', minimized: false, auto: 0, autoT: 0, sigBefore: '', sigNow: '', lastRefresh: 0, tick: 0
  };

  /* ───────────── Thong tin mang cua TV ───────────── */
  function wa() { try { return W.webapis && W.webapis.network ? W.webapis.network : null; } catch (e) { return null; } }
  function netType() {        // 0 khong co, 1 Wi-Fi, 2 di dong, 3 day mang, -1 khong biet
    var n = wa(); if (!n) return -1;
    try { return n.getActiveConnectionType(); } catch (e) { return -1; }
  }
  function typeName(t) { return t === 1 ? 'Wi-Fi' : t === 3 ? 'dây mạng (LAN)' : t === 2 ? 'mạng di động' : ''; }
  function ssid() { var n = wa(); try { return (n && n.getWiFiSsid && n.getWiFiSsid()) || ''; } catch (e) { return ''; } }
  function ip() { var n = wa(); try { return (n && n.getIp && n.getIp()) || ''; } catch (e) { return ''; } }
  function gwOk() { var n = wa(); try { return n && n.isConnectedToGateway ? !!n.isConnectedToGateway() : true; } catch (e) { return true; } }
  function signature() { var t = netType(); return (t > 0 ? typeName(t) : '') + '|' + ssid() + '|' + ip(); }
  function where() {
    var t = netType(), s = ssid(), n = typeName(t);
    if (t === 1) return 'Wi-Fi' + (s ? ' “' + s + '”' : '');
    return n || 'mạng';
  }
  /** 'nolink' = TV khong co ket noi nao; 'nogw' = vao Wi-Fi nhung khong toi duoc modem; '' = chua ket luan (can thu bang anh) */
  function linkState() {
    var t = netType();
    if (t === 0) return 'nolink';
    if (t > 0 && !gwOk()) return 'nogw';
    if (t < 0 && W.navigator && W.navigator.onLine === false) return 'nolink';
    return '';
  }

  /* ───────────── Thu ket noi that su (anh nho, khong vuong CORS) ───────────── */
  function img(url, cb) {
    var done = false, im = new Image(), t = setTimeout(function () { fin(false); }, PROBE_TO);
    function fin(ok) { if (done) return; done = true; clearTimeout(t); im.onload = im.onerror = null; cb(ok); }
    im.onload = function () { fin(true); }; im.onerror = function () { fin(false); };
    im.src = url + (url.indexOf('?') < 0 ? '?' : '&') + 'nw=' + Date.now() + Math.floor(Math.random() * 1000);
  }
  /** cb({inet:bool, yt:bool}) - yt chi do o che do co dung YouTube */
  function probe(cb) {
    img(PROBE_NET, function (a) {
      if (!a) {                      // thu them 1 dia chi khac truoc khi ket luan khong co Internet
        img(PROBE_YT, function (b) { cb({ inet: b, yt: b }); });
        return;
      }
      if (IS_STIVI) { cb({ inet: true, yt: true }); return; }
      img(PROBE_YT, function (b) { cb({ inet: true, yt: b }); });
    });
  }

  /* ───────────── Hop thong bao (DO = mat mang, XANH = co mang lai) ───────────── */
  var REASON = {
    nolink: ['TV CHƯA KẾT NỐI WI-FI / DÂY MẠNG', 'TV đang không nối với mạng nào.\nKiểm tra Wi-Fi hoặc dây mạng.\nTrên TV: Home → Cài đặt → Kết nối → Mạng.'],
    nogw: ['TV VÀO WI-FI NHƯNG KHÔNG THẤY MODEM', 'TV chưa liên lạc được với modem / router Wi-Fi.\nModem có thể đang khởi động lại hoặc tín hiệu quá yếu.\nĐợi ít phút hoặc đứng gần modem hơn.'],
    noinet: ['WI-FI CÓ NHƯNG KHÔNG RA ĐƯỢC INTERNET', 'TV vẫn nối Wi-Fi nhưng mạng không ra Internet.\nThường do modem mất mạng hoặc nhà mạng đang sự cố.\nThử khởi động lại modem nếu quá vài phút.'],
    noyt: ['INTERNET VẪN CÓ NHƯNG KHÔNG VÀO ĐƯỢC YOUTUBE', 'Mạng ngoài vẫn chạy nhưng YouTube không trả lời.\nMạng đang chập chờn hoặc YouTube bị chặn tạm thời.\nApp sẽ tự thử lại.']
  };

  function el(tag, css, text) { var e = D.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
  function mmss(ms) { var s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60); s = s % 60; return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s; }

  function closeBox() { if (st.box && st.box.parentNode) st.box.parentNode.removeChild(st.box); st.box = null; st.mode = ''; }
  function closeBanner() { if (st.banner && st.banner.parentNode) st.banner.parentNode.removeChild(st.banner); st.banner = null; }

  /** o = {kind:'red'|'green', title, msg, extra, btns:[[text, fn]...], sel} - ve lai tu dau moi lan (don gian, hiem khi doi) */
  function showBox(o) {
    var prevSel = (st.box && st.box._sel != null && st.mode === o.kind) ? st.box._sel : (o.sel || 0);
    closeBox();
    var green = o.kind === 'green';
    var root = el('div', 'position:fixed;left:0;top:0;width:100%;height:100%;z-index:2147483647;background:rgba(0,0,0,.78);display:flex;align-items:center;justify-content:center;color:#fff;text-align:center;font-family:Arial,Helvetica,sans-serif;outline:none');
    root.tabIndex = -1;
    var box = el('div', 'width:1250px;max-width:95%;padding:50px 50px 46px;border-radius:30px;border:6px solid #fff;' +
      (green ? 'background:linear-gradient(180deg,#14a84a,#0a7a32);box-shadow:0 0 0 12px rgba(20,168,74,.45),0 30px 90px rgba(0,0,0,.8)'
             : 'background:linear-gradient(180deg,#e0102f,#a80a22);box-shadow:0 0 0 12px rgba(224,16,47,.45),0 30px 90px rgba(0,0,0,.8)'));
    box.appendChild(el('div', 'font-size:' + (green ? 66 : 56) + 'px;font-weight:800;letter-spacing:1px;line-height:70px;margin-bottom:20px', o.title));
    var msg = el('div', 'font-size:34px;line-height:50px;margin-bottom:14px;white-space:pre-line', o.msg || ''); box.appendChild(msg);
    var extra = el('div', 'font-size:40px;font-weight:700;line-height:56px;margin:14px 0 30px;color:#fff3b0;white-space:pre-line', o.extra || ''); box.appendChild(extra);
    var row = el('div', 'display:flex;justify-content:center'); box.appendChild(row);
    var btns = [];
    o.btns.forEach(function (b) {
      var d = el('div', 'font-size:42px;font-weight:800;padding:20px 52px;margin:0 28px;border-radius:60px;border:4px solid #fff;cursor:pointer', b[0]);
      d._a = b[1]; d.onclick = function () { b[1](); }; row.appendChild(d); btns.push(d);
    });
    root._sel = Math.min(prevSel, btns.length - 1);
    root._btns = btns; root._msg = msg; root._extra = extra; root._green = green;
    paint(root);
    root.appendChild(box); (D.body || D.documentElement).appendChild(root);
    st.box = root; st.mode = o.kind;
    try { if (D.activeElement && D.activeElement.blur) D.activeElement.blur(); root.focus(); } catch (e) { }
  }
  function paint(root) {
    root._btns.forEach(function (b, n) {
      var on = n === root._sel;
      b.style.background = on ? '#fff' : 'rgba(0,0,0,.35)';
      b.style.color = on ? (root._green ? '#0a7a32' : '#c4082a') : '#fff';
      b.style.transform = on ? 'scale(1.05)' : 'none';
    });
  }

  function showBanner(text) {
    if (!st.banner) {
      st.banner = el('div', 'position:fixed;left:0;top:0;width:100%;z-index:2147483646;background:#d4102c;color:#fff;font:700 32px/56px Arial,Helvetica,sans-serif;text-align:center;pointer-events:none;box-shadow:0 4px 18px rgba(0,0,0,.6)');
      (D.body || D.documentElement).appendChild(st.banner);
    }
    st.banner.textContent = text;
  }

  /** Thong bao nho giua-duoi man hinh, khong chan phim, tu mat sau ms. kind: 'warn' (do cam) | 'ok' (xanh). */
  var toastEl = null, toastT = 0;
  function toast(text, kind, ms) {
    try {
      if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl);
      clearTimeout(toastT);
      var ok = kind === 'ok';
      toastEl = el('div', 'position:fixed;left:50%;bottom:90px;transform:translateX(-50%);max-width:1500px;z-index:2147483645;pointer-events:none;color:#fff;text-align:center;font:800 40px/58px Arial,Helvetica,sans-serif;white-space:pre-line;padding:22px 54px;border-radius:26px;border:5px solid #fff;box-shadow:0 20px 70px rgba(0,0,0,.8);' +
        (ok ? 'background:linear-gradient(180deg,#14a84a,#0a7a32)' : 'background:linear-gradient(180deg,#f0701a,#c43c06)'), text);
      (D.body || D.documentElement).appendChild(toastEl);
      toastT = setTimeout(function () { try { if (toastEl && toastEl.parentNode) toastEl.parentNode.removeChild(toastEl); } catch (e) { } toastEl = null; }, ms || 8000);
    } catch (e) { }
  }

  /* ───────────── Trang thai MAT MANG ───────────── */
  function reasonOf(code) { return REASON[code] || REASON.noinet; }
  function renderDown() {
    var r = reasonOf(st.code), lost = Date.now() - st.since;
    var extra = 'Đã mất mạng: ' + mmss(lost) + '\nTự kiểm tra lại mỗi ' + (IVL_OFF / 1000) + ' giây' + (st.busy ? ' — đang thử…' : '');
    if (st.minimized) {
      var nt = ''; try { nt = (hooks.note && hooks.note()) || ''; } catch (e) { }
      showBanner('⚠ MẤT KẾT NỐI MẠNG (' + mmss(lost) + ')' + (nt ? ' — ' + nt : ' — ' + r[0].toLowerCase()));
      return;
    }
    closeBanner();
    if (st.box && st.mode === 'red') {          // chi cap nhat chu cho do nhay hop
      st.box.firstChild.firstChild.textContent = r[0];
      st.box._msg.textContent = r[1]; st.box._extra.textContent = extra; return;
    }
    showBox({
      kind: 'red', title: '⚠ ' + r[0], msg: r[1], extra: extra,
      btns: [['THỬ LẠI NGAY', function () { checkNow(true); }], ['THU NHỎ', function () { st.minimized = true; renderDown(); }]]
    });
  }
  function goDown(code) {
    if (!st.down) { st.down = true; st.since = Date.now(); st.minimized = isBusy(); st.sigBefore = st.sigNow; closeBox(); }      // dang hat / dang cho phat bai ke -> chi hien dai do mong, khong che man hinh
    st.code = code; renderDown();
    if (!st.tick) st.tick = setInterval(function () { if (st.down) renderDown(); }, 1000);
  }

  /* ───────────── Co mang lai ───────────── */
  function cancelAuto() { clearInterval(st.autoT); st.autoT = 0; st.auto = 0; }
  function goUp() {
    var lost = Date.now() - st.since;
    st.down = false; clearInterval(st.tick); st.tick = 0; closeBanner();
    st.sigNow = signature();
    var now = where(), pa = (st.sigBefore || '').split('|'), pb = st.sigNow.split('|');
    var changed = !!(pa[0] && pb[0] && (pa[0] !== pb[0] || pa[1] !== pb[1]));      // doi Wi-Fi / doi tu Wi-Fi sang day (IP doi thi khong tinh)
    var msg = (changed ? 'Đã chuyển sang ' + now + '.' : 'Đã kết nối lại ' + now + '.') + '\nMạng bị gián đoạn ' + mmss(lost) + '.';
    if (isBusy()) {            // dang hat / dang cho phat tiep: KHONG lam moi app, de bai hat chay tiep binh thuong
      closeBox(); cancelAuto();
      toast('✔ ĐÃ CÓ MẠNG TRỞ LẠI\n' + msg.split('\n')[0] + ' Tiếp tục phát bình thường.', 'ok', 6000);
      return;
    }
    st.auto = AUTO_SEC;
    function body() { return 'Tự làm mới app sau ' + st.auto + ' giây…\n(OK = làm mới ngay · Back = giữ nguyên)'; }
    showBox({
      kind: 'green', title: '✔ ĐÃ CÓ MẠNG TRỞ LẠI', msg: msg, extra: body(),
      btns: [['LÀM MỚI NGAY', function () { refresh(); }], ['GIỮ NGUYÊN', function () { cancelAuto(); closeBox(); }]]
    });
    clearInterval(st.autoT);
    st.autoT = setInterval(function () {
      if (!st.box || st.mode !== 'green') { cancelAuto(); return; }
      st.auto--;
      if (st.auto <= 0) { cancelAuto(); refresh(); return; }
      st.box._extra.textContent = body();
    }, 1000);
  }

  /* ───────────── Vong kiem tra ───────────── */
  function schedule(ms) { clearTimeout(st.timer); st.timer = setTimeout(function () { check(); }, ms); }
  function check(force) {
    if (st.busy) return;
    var ls = linkState();
    if (ls) {                                // TV tu bao khong co mang: bao ngay, khong can doi them lan thu
      st.fails = NEED_FAIL; goDown(ls); schedule(IVL_OFF); return;
    }
    st.busy = true; if (st.down) renderDown();
    probe(function (r) {
      st.busy = false;
      st.fails = r.inet ? 0 : st.fails + 1;
      st.failsYt = (r.inet && !r.yt) ? st.failsYt + 1 : 0;
      if (!r.inet) {                          // khong ra Internet: du NEED_FAIL lan (hoac dang bao roi) thi bao, chua du thi thu lai som
        if (st.fails >= NEED_FAIL || st.down || force) { goDown('noinet'); schedule(IVL_OFF); } else schedule(2500);
        return;
      }
      if (!r.yt) {                            // Internet co nhung YouTube khong tra loi
        if (st.failsYt >= NEED_FAIL_YT || st.down) { goDown('noyt'); schedule(IVL_OFF); } else schedule(2500);
        return;
      }
      if (st.down) goUp(); else st.sigNow = signature();
      schedule(IVL_ON);
    });
  }
  function checkNow(force) { clearTimeout(st.timer); check(force); }

  /* ───────────── Lam moi app (F5) ───────────── */
  function refresh() {
    cancelAuto();
    try { W.localStorage.setItem('nw_refreshed', String(Date.now())); } catch (e) { }
    try { W.location.reload(); } catch (e) { try { W.location.href = W.location.href; } catch (e2) { } }
  }

  /* ───────────── Phim (nap truoc, bat o pha capture) ───────────── */
  function key(e) {
    var k = e.keyCode;
    if (k === 116) { e.preventDefault(); e.stopImmediatePropagation(); refresh(); return; }       // F5 tren ban phim
    var box = st.box; if (!box) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (k === 37) box._sel = Math.max(0, box._sel - 1);
    else if (k === 39) box._sel = Math.min(box._btns.length - 1, box._sel + 1);
    else if (k === 13) { box._btns[box._sel]._a(); return; }
    else if (k === 10009 || k === 27 || k === 8) { box._btns[box._btns.length - 1]._a(); return; }
    else if (k === 403) { refresh(); return; }           // phim DO tren remote = lam moi nhanh khi dang co hop
    paint(box);
  }
  W.addEventListener('keydown', key, true);

  /* ───────────── Tin hieu tu he thong -> kiem tra ngay ───────────── */
  W.addEventListener('offline', function () { checkNow(); }, false);
  W.addEventListener('online', function () { checkNow(); }, false);
  try { var n = wa(); if (n && n.addNetworkStateChangeListener) n.addNetworkStateChangeListener(function () { checkNow(); }); } catch (e) { }
  D.addEventListener('error', function (e) {                 // video / anh loi -> co the do mat mang: kiem tra ngay (khong chan phim)
    var t = e && e.target; if (t && (t.tagName === 'VIDEO' || t.tagName === 'AUDIO')) { if (!st.down) { st.fails = Math.max(st.fails, NEED_FAIL - 1); checkNow(); } }
  }, true);

  /* ───────────── Khoi dong ───────────── */
  function start() {
    st.sigNow = signature();
    try {
      var t = +W.localStorage.getItem('nw_refreshed');
      if (t && Date.now() - t < 20000) {
        W.localStorage.removeItem('nw_refreshed');
        var d = el('div', 'position:fixed;left:50%;bottom:70px;transform:translateX(-50%);background:rgba(10,122,50,.95);color:#fff;font:700 32px Arial,sans-serif;padding:16px 34px;border-radius:14px;z-index:2147483647;border:2px solid #fff', 'Đã làm mới app');
        (D.body || D.documentElement).appendChild(d); setTimeout(function () { try { d.parentNode.removeChild(d); } catch (e) { } }, 3000);
      }
    } catch (e) { }
    schedule(1500);
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();

  /** Dang mat mang ngay luc nay? (da bao mat mang, hoac TV tu bao khong co ket noi) */
  function isOffline() { return st.down || !!linkState(); }
  /** Kiem tra that ngay lap tuc (khong cho vong 7 giay): cb(true) = dang mat mang. Mat mang thi dong thoi bao luon. */
  function probeNow(cb) {
    if (st.down) { cb(true); return; }
    var ls = linkState();
    if (ls) { st.fails = NEED_FAIL; goDown(ls); schedule(IVL_OFF); cb(true); return; }
    probe(function (r) {
      if (r.inet) { st.fails = 0; cb(false); return; }
      st.fails = NEED_FAIL; goDown('noinet'); schedule(IVL_OFF); cb(true);
    });
  }

  W.NetWatch = {
    hooks: hooks,
    isOffline: isOffline,
    probeNow: probeNow,
    toast: toast,
    refresh: refresh,
    check: function () { checkNow(true); },
    isDown: function () { return st.down; },
    info: function () { return { down: st.down, where: where(), ssid: ssid(), ip: ip(), type: typeName(netType()) }; }
  };
})();
