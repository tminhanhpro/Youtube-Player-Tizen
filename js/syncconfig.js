/* Cau hinh Supabase cho "Dong bo" giua cac TV (Tizen + Android). DIEN 2 GIA TRI NAY roi dong goi lai app:
 *  - url: Supabase > Project Settings > API > Project URL (dang https://xxxx.supabase.co)
 *  - anonKey: cung trang do, o "anon public" (hoac "publishable key"). Khoa nay duoc phep de lo trong app:
 *    bang du lieu duoc khoa bang RLS, app chi di qua cac ham RPC trong supabase_sync.sql (1 file dung chung voi app Android).
 * De trong thi muc Dong bo trong Cai dat chi bao "chua cau hinh". Android dung cung 2 gia tri o file SyncConfig.kt. */
(function () {
  'use strict';
  window.K = window.K || {};
  window.K.SyncConfig = {
    url: 'https://zqrovodluqfkljxwjpma.supabase.co',
    anonKey: 'sb_publishable_EMQJvCYMXCJ_qrpNbQuXZA_XsX-PYQF'
  };
})();
