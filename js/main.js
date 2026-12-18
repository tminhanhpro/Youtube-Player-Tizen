/* Khoi dong app */
window.YP_MODE = 'music';
(function () {
  'use strict';
  var K = window.K;

  var baseW = 0, baseH = 0;   // kich thuoc man hinh that (luc khong co ban phim)
  function fit() {
    var st = document.getElementById('stage');
    var w = window.innerWidth || 1920, h = window.innerHeight || 1080;
    var typing = K.nav && K.nav.editing && K.nav.editing();
    if (typing && baseW && baseH) { w = baseW; h = baseH; }       // ban phim lam cua so thap di -> van dung kich thuoc cu, khong thu nho app
    else { baseW = w; baseH = h; }
    try { window.scrollTo(0, 0); document.body.scrollTop = 0; document.documentElement.scrollTop = 0; } catch (e) { }
    var s = Math.min(w / 1920, h / 1080);
    var ox = (w - 1920 * s) / 2, oy = (h - 1080 * s) / 2;
    if (Math.abs(s - 1) < 0.001 && Math.abs(ox) < 1 && Math.abs(oy) < 1) { st.style.transform = 'none'; st.style.left = '0'; st.style.top = '0'; }
    else { st.style.transform = 'scale(' + s + ')'; st.style.left = ox + 'px'; st.style.top = oy + 'px'; }
  }
  K.fit = fit;

  function start() {
    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('scroll', function () { try { window.scrollTo(0, 0); } catch (e) { } });
    K.nav.register();
    K.fx.init(document.getElementById('fx'));
    K.ui.init();
    K.ctl.start();
    if (K.relay && K.relay.start) K.relay.start();
    if (K.Sync && K.Sync.start) {
    K.Sync.onCode = function (c) { try { K.ui.toast('Mã khôi phục đã được đổi sang ' + K.Sync.prettyCode()); } catch (e) { } };   // TV khac doi ma -> TV nay tu chuyen theo va bao
    K.Sync.start();
  }
    if (K.Profiles && K.Profiles.runPending) K.Profiles.runPending(function (m) { try { K.ui.toast(m); } catch (e) { } });
    setTimeout(function () { try { K.player.warm(); } catch (e) { } }, 2500);      // nap san trang phat IFrame luc ranh: khi can du phong la san sang ngay
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
