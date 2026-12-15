/* Che do ung dung: 'music' (MUSIC, KARAOKE - giao dien nay), 'youtube' (giao dien Stream Tube trong thu muc yt/) hoac 'stivi' (truyen hinh truc tuyen, thu muc stivi/).
 * Lua chon luu o localStorage khoa 'app_mode' (dung chung voi yt/ vi cung nguon goc) -> mo lai app se vao dung che do da chon. */
(function () {
  'use strict';
  var K = window.K;
  K.mode = {
    get: function () { try { var m = window.localStorage.getItem('app_mode'); return m === 'youtube' || m === 'stivi' ? m : 'music'; } catch (e) { return 'music'; } },
    set: function (m) { try { window.localStorage.setItem('app_mode', m === 'youtube' || m === 'stivi' ? m : 'music'); } catch (e) { } },
    go: function (m) { try { if (K.ctl && K.ctl.saveResume) K.ctl.saveResume(); } catch (e) { } window.location.href = 'index.html'; }   // index.html = app vo: doc app_mode roi vao dung giao dien (co tu cap nhat)
  };
})();
