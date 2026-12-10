/* RELAY MAC DINH: 3 may chu Vercel giong nhau (trang phat player2.html / player.html + /api/yt).
 * May nao het luot (cham tran), bi tam dung (402/429), loi mang hoac loi 5xx -> TU DOI sang may ke tiep; may loi nghi mot luc roi duoc thu lai.
 * Dung chung cho che do MUSIC, KARAOKE va YOUTUBE (cung localStorage, cung 1 bang trang thai).
 * Chi ap dung cho relay mac dinh: neu nguoi dung tu nhap trang phat / relay rieng thi giu nguyen, khong tu doi. */
(function () {
  'use strict';
  var K = window.K = window.K || {};

  // Thu tu uu tien khi chua co may nao "dang tot". Sua danh sach nay o day (file duoc tu cap nhat tu GitHub).
  var HOSTS = [
    'https://relay1-xi.vercel.app',
    'https://2-relay-vercel.vercel.app',
    'https://3-relay-vercel.vercel.app'
  ];
  var KEY = 'yp_relays';
  var COOL = [10 * 60 * 1000, 60 * 60 * 1000, 6 * 60 * 60 * 1000];   // loi lien tiep lan 1 / 2 / 3+ -> nghi 10 phut / 1 gio / 6 gio
  var V2_RETRY = 7 * 24 * 3600 * 1000;                               // may chu chua co player2.html: 7 ngay sau thu lai

  /** "https://3-relay-vercel.vercel.app//player.html" -> "https://3-relay-vercel.vercel.app" ; khong phai http(s) -> '' */
  function originOf(u) {
    var m = /^(https?:\/\/[^\/?#]+)/i.exec(String(u || '').trim());
    return m ? m[1].toLowerCase() : '';
  }
  function isBuiltin(u) { return HOSTS.indexOf(originOf(u)) >= 0; }
  function shortName(h) { return String(h || '').replace(/^https?:\/\//, '').replace(/\.vercel\.app$/, ''); }

  function load() {
    var s = null;
    try { s = JSON.parse(window.localStorage.getItem(KEY) || 'null'); } catch (e) { s = null; }
    if (!s || typeof s !== 'object') s = {};
    if (!s.h || typeof s.h !== 'object') s.h = {};
    if (HOSTS.indexOf(s.last) < 0) s.last = HOSTS[Math.floor(Math.random() * HOSTS.length)];   // moi TV bat dau o 1 may chu ngau nhien -> chia deu luot dung
    return s;
  }
  function save(s) { try { window.localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { } }

  /** May chu tot truoc: bat dau tu may dung lan gan nhat, may dang nghi (loi) xep cuoi, may nghi sap het xep truoc. */
  function order() {
    var s = load(), now = Date.now(), i0 = Math.max(0, HOSTS.indexOf(s.last)), ok = [], cool = [];
    for (var k = 0; k < HOSTS.length; k++) {
      var h = HOSTS[(i0 + k) % HOSTS.length], e = s.h[h];
      if (e && e.until > now) cool.push(h); else ok.push(h);
    }
    cool.sort(function (a, b) { return s.h[a].until - s.h[b].until; });
    return ok.concat(cool);
  }

  function markOk(host) {
    var s = load(), e = s.h[host], ch = false;
    if (e && (e.until || e.n)) { delete e.until; delete e.n; ch = true; }
    if (s.last !== host) { s.last = host; ch = true; }
    if (ch) save(s);
  }
  function markFail(host) {
    if (HOSTS.indexOf(host) < 0) return;
    var s = load(), e = s.h[host] || (s.h[host] = {}), n = e.n || 0;
    e.n = n + 1; e.until = Date.now() + COOL[Math.min(n, COOL.length - 1)];
    save(s);
  }
  /** Tat ca cung loi trong 1 luot = nhieu kha nang TV mat mang: khong phat may nao (xoa lenh nghi vua dat). */
  function forgive(hosts) {
    var s = load();
    (hosts || []).forEach(function (h) { var e = s.h[h]; if (e) { delete e.until; delete e.n; } });
    save(s);
  }

  /** Phan hoi nao coi la "may chu relay loi / het luot" (khac voi YouTube tra loi loi). */
  function badStatus(status, text) {
    status = +status || 0;
    if (status === 0 || status === 402 || status === 404 || status === 429) return true;
    if (status >= 500) return !/^\s*\{\s*"error"/.test(String(text || ''));    // relay minh tra JSON {"error":..} la loi tu YouTube, khong phai het luot
    return false;
  }

  /** Goi API qua relay co du phong: fn(base) -> Promise<{status,text}>; may loi thi thu may ke tiep (toi da 3 may). */
  function attempt(fn) {
    var hosts = order(), i = 0, errs = [], tried = [];
    function next() {
      if (i >= hosts.length) {
        forgive(tried);
        return Promise.reject(new Error('Relay: ' + (errs.join(' | ') || 'khong ket noi duoc')));
      }
      var h = hosts[i++];
      return fn(h).then(function (r) {
        if (r && typeof r.status === 'number' && badStatus(r.status, r.text)) { var e = new Error('HTTP ' + r.status); e.hostFail = true; throw e; }
        markOk(h);
        return r;
      }).then(null, function (e) {
        markFail(h); tried.push(h);
        errs.push(shortName(h) + ': ' + ((e && e.message) || 'loi'));
        return next();
      });
    }
    return next();
  }

  /** Trang phat: nguoi dung tu nhap dia chi rieng (khong thuoc 3 may mac dinh) thi giu nguyen. */
  /** May chu co player2.html khong: true / false (da biet) / undefined (chua biet hoac da qua 7 ngay -> thu lai). */
  function v2of(e) {
    if (!e) return undefined;
    if (e.v2 === true) return true;
    if (e.v2 === false && Date.now() - (e.v2At || 0) < V2_RETRY) return false;
    return undefined;
  }
  function pageFile(host) { return v2of(load().h[host]) === false ? 'player.html' : 'player2.html'; }
  function fixUserUrl(u) {
    u = String(u || '').trim();
    if (/^https?:\/\//i.test(u) && !/\.html?(\?|#|$)/i.test(u)) u = u.replace(/\/+$/, '') + '/player.html';
    return u;
  }
  /** userUrl: dia chi trang phat nguoi dung dat ('' = mac dinh). cur: trang dang nap trong iframe (de giu nguyen neu may do con tot). */
  function pageUrl(userUrl, cur) {
    var u = fixUserUrl(userUrl);
    if (u && !isBuiltin(u)) return u;
    var c = originOf(cur);
    if (c && HOSTS.indexOf(c) >= 0) { var e = load().h[c]; if (!(e && e.until > Date.now())) return String(cur); }
    var h = order()[0];
    return h + '/' + pageFile(h);
  }
  /** Trang phat khong len (het gio cho): tra ve dia chi thu tiep theo, '' = het cach. */
  function pageFailed(url) {
    var host = originOf(url);
    if (HOSTS.indexOf(host) < 0) return '';
    var s = load(), e = s.h[host] || (s.h[host] = {});
    if (/player2\.html/i.test(url) && v2of(e) === undefined) { e.p2f = Date.now(); save(s); return host + '/player.html'; }   // chua biet may chu co player2.html khong -> thu player.html cung may chu (da tung chay player2 roi ma van loi = may chu hong, khong thu nua)
    delete e.p2f; save(s);
    markFail(host);
    var nx = order()[0];
    if (nx === host) { reset(); return ''; }          // khong con may nao khac (nhieu kha nang mat mang): khong phat may nao
    return nx + '/' + pageFile(nx);
  }
  /** Trang phat len duoc. */
  function pageOk(url) {
    var host = originOf(url);
    if (HOSTS.indexOf(host) < 0) return;
    var s = load(), e = s.h[host] || (s.h[host] = {});
    if (/player2\.html/i.test(url)) { e.v2 = true; }
    else if (e.p2f && Date.now() - e.p2f < 120000) { e.v2 = false; e.v2At = Date.now(); }      // player2 khong len ma player.html len -> may chu chua co player2.html
    delete e.p2f; save(s);
    markOk(host);
  }

  function describe() {
    var s = load(), now = Date.now();
    return HOSTS.map(function (h) {
      var e = s.h[h], t = shortName(h);
      if (e && e.until > now) return t + ' nghi ' + Math.ceil((e.until - now) / 60000) + 'p';
      return t + (s.last === h ? ' (dang dung)' : '');
    }).join(' | ');
  }
  function reset() { var s = load(); s.h = {}; save(s); }

  K.Relays = {
    hosts: HOSTS.slice(),
    isBuiltin: isBuiltin,
    current: function () { return order()[0]; },
    order: order,
    attempt: attempt,
    badStatus: badStatus,
    pageUrl: pageUrl,
    pageFailed: pageFailed,
    pageOk: pageOk,
    describe: describe,
    reset: reset,
    shortName: shortName
  };
})();
