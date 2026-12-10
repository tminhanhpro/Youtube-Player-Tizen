/* Youtube Player cho Samsung Tizen TV - tien ich chung (ES5/ES2015, chay duoc tren Chromium 56 cua Tizen 5.0) */
(function () {
  'use strict';
  var K = window.K = window.K || {};

  K.ID_RE = /^[A-Za-z0-9_-]{11}$/;
  K.PL_RE = /^[A-Za-z0-9_-]{2,64}$/;

  K.thumb = function (id) { return 'https://i.ytimg.com/vi/' + id + '/mqdefault.jpg'; };

  K.now = function () { return Date.now(); };

  K.uuid = function () {
    var s = '';
    for (var i = 0; i < 32; i++) {
      s += Math.floor(Math.random() * 16).toString(16);
      if (i === 7 || i === 11 || i === 15 || i === 19) s += '-';
    }
    return s;
  };

  K.newToken = function () {
    var chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    var s = '';
    for (var i = 0; i < 22; i++) s += chars.charAt(Math.floor(Math.random() * chars.length));
    return s;
  };

  K.pad2 = function (n) { return n < 10 ? '0' + n : '' + n; };

  K.mmss = function (ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    return K.pad2(Math.floor(s / 60)) + ':' + K.pad2(s % 60);
  };

  K.clamp = function (v, a, b) { return v < a ? a : (v > b ? b : v); };

  /** Bo ky tu dieu khien, gop khoang trang, cat do dai (giong Cats.clean). */
  K.clean = function (x, max) {
    return String(x == null ? '' : x)
      .replace(/[\u0000-\u001F\u007F-\u009F​-‏‪-‮]/g, ' ')
      .replace(/\s+/g, ' ').trim().substring(0, max);
  };

  /** Bo dau tieng Viet de so khop ten kenh. */
  K.norm = function (x) {
    var s = String(x || '').toLowerCase();
    try { s = s.normalize('NFD'); } catch (e) { /* khong co normalize */ }
    return s.replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  };

  K.esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  function queryParam(q, key) {
    if (!q) return null;
    var parts = q.replace(/^\?/, '').split('&');
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i], j = p.indexOf('=');
      if (j > 0 && p.substring(0, j) === key) {
        try { return decodeURIComponent(p.substring(j + 1).replace(/\+/g, ' ')); } catch (e) { return null; }
      }
    }
    return null;
  }

  /** Tra ve ma video 11 ky tu hoac null (kiem tra host chinh xac, giong Util.parseVideoId). */
  K.parseVideoId = function (input) {
    var s = String(input || '').trim();
    if (K.ID_RE.test(s)) return s;
    var m = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)?([^\/?#:]+)(?::\d+)?([^?#]*)(\?[^#]*)?/.exec(s);
    if (!m) return null;
    var host = m[1].toLowerCase();
    var okHost = host === 'youtu.be' || host === 'youtube.com' || /\.youtube\.com$/.test(host);
    if (!okHost) return null;
    var segs = (m[2] || '').split('/').filter(function (x) { return x.length > 0; });
    var first = segs[0] || '';
    var cand;
    if (host === 'youtu.be') cand = segs[0];
    else if (first === 'watch') cand = queryParam(m[3], 'v');
    else if (first === 'shorts' || first === 'embed' || first === 'live' || first === 'v') cand = segs[1];
    else cand = queryParam(m[3], 'v');
    return (cand && K.ID_RE.test(cand)) ? cand : null;
  };

  /** Ma playlist (bat dau PL, OLAK5uy_, UU, LL, FL, RD...) hoac link co list=. Link watch?v=...&list=... van tinh la VIDEO (tra ve null). */
  K.PLID_RE = /^(?:PL|OLAK5uy_|UU|LL|FL|RD|UL|PU)[A-Za-z0-9_-]{16,62}$/;
  K.parsePlaylistId = function (input) {
    var s = String(input || '').trim();
    if (K.PLID_RE.test(s)) return s;
    var m = /^(?:[a-zA-Z][a-zA-Z0-9+.-]*:\/\/)?([^\/?#:]+)(?::\d+)?([^?#]*)(\?[^#]*)?/.exec(s);
    if (!m) return null;
    var host = m[1].toLowerCase();
    if (!(host === 'youtu.be' || host === 'youtube.com' || /\.youtube\.com$/.test(host))) return null;
    var list = queryParam(m[3], 'list');
    if (!list || !K.PL_RE.test(list)) return null;
    var first = ((m[2] || '').split('/').filter(function (x) { return x.length > 0; })[0]) || '';
    if (first === 'playlist') return list;
    return K.parseVideoId(s) ? null : list;
  };

  /** Loi API (giong ApiError ben Kotlin). */
  K.ApiError = function (status, code, message) {
    this.status = status; this.code = code; this.message = message || code;
    this.name = 'ApiError';
  };
  K.ApiError.prototype = Object.create(Error.prototype);

  /** Phat su kien don gian. */
  K.Emitter = function () { this._h = {}; };
  K.Emitter.prototype.on = function (ev, fn) { (this._h[ev] = this._h[ev] || []).push(fn); return this; };
  K.Emitter.prototype.off = function (ev, fn) {
    var a = this._h[ev]; if (!a) return;
    var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1);
  };
  K.Emitter.prototype.emit = function (ev, a, b) {
    var arr = this._h[ev]; if (!arr) return;
    arr = arr.slice();
    for (var i = 0; i < arr.length; i++) {
      try { arr[i](a, b); } catch (e) { if (window.console) console.error('[emit ' + ev + ']', e); }
    }
  };

  /** HTTP qua XMLHttpRequest (app Tizen co <access origin="*"> nen khong bi CORS). Tra ve Promise<{status,text}>. */
  K.http = function (method, url, opt) {
    opt = opt || {};
    return new Promise(function (resolve, reject) {
      var x = new XMLHttpRequest();
      var done = false;
      x.open(method, url, true);
      if (opt.headers) for (var k in opt.headers) {
        try { x.setRequestHeader(k, opt.headers[k]); } catch (e) { /* header bi cam */ }
      }
      x.timeout = opt.timeout || 15000;
      x.onload = function () { if (done) return; done = true; resolve({ status: x.status, text: x.responseText || '' }); };
      x.onerror = function () { if (done) return; done = true; reject(new Error('Loi mang')); };
      x.ontimeout = function () { if (done) return; done = true; reject(new Error('Het thoi gian cho')); };
      x.send(opt.body == null ? null : opt.body);
    });
  };

  K.sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

  /** Lay file trong goi app (data/seed.json...). */
  K.loadLocalJson = function (path) {
    return K.http('GET', path, { timeout: 8000 }).then(function (r) {
      if (!r.text) throw new Error('empty');
      return JSON.parse(r.text);
    });
  };
})();
