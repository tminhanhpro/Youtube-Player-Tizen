/* Che do ung dung: 'music' (MUSIC, KARAOKE - giao dien nay) hoac 'youtube' (giao dien Stream Tube trong thu muc yt/).
 * Lua chon luu o localStorage khoa 'app_mode' (dung chung voi yt/ vi cung nguon goc) -> mo lai app se vao dung che do da chon. */
(function () {
  'use strict';
  var K = window.K;
  K.mode = {
    get: function () { try { return window.localStorage.getItem('app_mode') === 'youtube' ? 'youtube' : 'music'; } catch (e) { return 'music'; } },
    set: function (m) { try { window.localStorage.setItem('app_mode', m === 'youtube' ? 'youtube' : 'music'); } catch (e) { } },
    go: function (m) { window.location.href = m === 'youtube' ? 'yt/index.html' : 'index.html'; }
  };
})();
