/* Phan 2: goi y khi go + lich su tim kiem (giam go phim tren TV).
 * - K.SearchHist: cac cum da tim (toi da 30), luu localStorage (khoa yp_shist).
 * - K.Suggest.fetch(q): goi y cua YouTube (GET truc tiep, loi CORS thi thu JSONP). Co cache.
 * - K.Suggest.local(q, favs): bai trong Yeu thich / da nghe khop theo chu cai dau (ltv -> "Lac Troi ...") hoac mot phan ten. */
(function () {
  'use strict';
  var K = window.K, store = K.store;

  var SH_MAX = 30;
  var SH = K.SearchHist = {
    list: function () { var l = store.get('shist', []); return Array.isArray(l) ? l.filter(function (x) { return typeof x === 'string' && x; }) : []; },
    add: function (q) {
      q = K.clean(q, 100);
      if (!q || /^(pl|ch):/.test(q) || q.indexOf('youtu') >= 0) return;
      var l = SH.list().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
      l.unshift(q);
      store.set('shist', l.slice(0, SH_MAX));
      var cnt = store.get('shcnt', {}) || {}, k = K.norm(q).trim();        // dem so lan tim de biet cum nao tim nhieu nhat
      cnt[k] = (cnt[k] || 0) + 1;
      var ks = Object.keys(cnt);
      if (ks.length > 80) { ks.sort(function (a, b) { return cnt[a] - cnt[b]; }); for (var i = 0; i < ks.length - 80; i++) delete cnt[ks[i]]; }
      store.set('shcnt', cnt);
      try {                                                                   // nho khung gio (sang / trua-chieu / toi / khuya) cua tung cum tim
        var ss = store.get('shslot', {}) || {}, a = ss[k] || [0, 0, 0, 0];
        a[K.History.slotNow()]++; ss[k] = a;
        Object.keys(ss).forEach(function (x) { if (!(x in cnt)) delete ss[x]; });
        store.set('shslot', ss);
      } catch (e) { }
    },
    /** Cum hay tim vao dung khung gio slot (it nhat 2 lan, chiem >= 40% so lan tim cum do). */
    slotTop: function (slot, max) {
      var ss = store.get('shslot', {}) || {};
      return SH.list().filter(function (t) {
        var a = ss[K.norm(t).trim()]; if (!a) return false;
        var tot = a[0] + a[1] + a[2] + a[3];
        return a[slot] >= 2 && a[slot] / tot >= 0.4;
      }).sort(function (x, y) { return ss[K.norm(y).trim()][slot] - ss[K.norm(x).trim()][slot]; }).slice(0, max || 2);
    },
    /** Tu nguoi dung hay them vao cum tim (xuat hien o >= 2 cum khac nhau): "remix", "karaoke", "lyrics"... Moi nhat truoc khi bang nhau. */
    mods: function (max) {
      var stop = { cua: 1, va: 1, voi: 1, cho: 1, the: 1, mot: 1, nhung: 1, cac: 1 }, by = {}, order = [];
      SH.list().forEach(function (t) {
        var seen = {};
        String(t).split(/\s+/).forEach(function (w) {
          var n = K.norm(w).trim();
          if (n.length < 3 || stop[n] || seen[n] || /^\d+$/.test(n)) return;
          seen[n] = 1;
          if (!by[n]) { by[n] = { w: w.toLowerCase(), c: 0, i: order.length }; order.push(n); }
          by[n].c++;
        });
      });
      return order.map(function (n) { return by[n]; }).filter(function (o) { return o.c >= 2; })
        .sort(function (a, b) { return b.c - a.c || a.i - b.i; }).slice(0, max || 4).map(function (o) { return o.w; });
    },
    /** Hang "Tim lai" tren Trang chu: vai cum tim gan day + cum tim nhieu nhat (tu 2 lan), toi da max. */
    again: function (max) {
      max = max || 5;
      var l = SH.list(), cnt = store.get('shcnt', {}) || {}, out = [], used = {};
      function push(t) { var k = K.norm(t).trim(); if (!k || used[k] || out.length >= max) return; used[k] = 1; out.push(t); }
      l.slice(0, 3).forEach(push);
      l.slice().sort(function (a, b) { return (cnt[K.norm(b).trim()] || 0) - (cnt[K.norm(a).trim()] || 0); })
        .forEach(function (t) { if ((cnt[K.norm(t).trim()] || 0) >= 2) push(t); });
      l.forEach(push);
      return out;
    },
    clear: function () { store.set('shist', []); store.remove('shcnt'); store.remove('shslot'); },
    remove: function (q) { var t = String(q).toLowerCase(); store.set('shist', SH.list().filter(function (x) { return x.toLowerCase() !== t; })); },
    count: function () { return SH.list().length; },
    /** Cum da tim bat dau bang / chua q (bo dau). q rong -> cac cum moi nhat. */
    match: function (q, max) {
      var nq = K.norm(q).trim(), l = SH.list();
      if (nq) l = l.filter(function (x) { var n = K.norm(x); return n.indexOf(nq) >= 0 && n !== nq; });
      return l.slice(0, max || 5);
    }
  };

  var cache = {}, cacheKeys = [], jsonpN = 0;
  function remember(q, arr) { cache[q] = arr; cacheKeys.push(q); if (cacheKeys.length > 60) delete cache[cacheKeys.shift()]; }

  function viaXhr(q) {
    return K.http('GET', 'https://suggestqueries.google.com/complete/search?client=firefox&ds=yt&hl=vi&q=' + encodeURIComponent(q), { timeout: 4000 }).then(function (r) {
      if (r.status < 200 || r.status >= 300) throw new Error('HTTP ' + r.status);
      var j = JSON.parse(r.text);
      return (j[1] || []).map(String);
    });
  }
  function viaJsonp(q) {
    return new Promise(function (resolve, reject) {
      var name = '__ytSug' + (++jsonpN), s = document.createElement('script'), done = false;
      function fin(v, err) {
        if (done) return; done = true;
        try { delete window[name]; } catch (e) { window[name] = undefined; }
        if (s.parentNode) s.parentNode.removeChild(s);
        if (err) reject(err); else resolve(v);
      }
      window[name] = function (j) {
        var out = [];
        try { (j[1] || []).forEach(function (x) { out.push(String(Array.isArray(x) ? x[0] : x)); }); } catch (e) { }
        fin(out);
      };
      s.onerror = function () { fin(null, new Error('jsonp')); };
      setTimeout(function () { fin(null, new Error('timeout')); }, 4000);
      s.src = 'https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=vi&q=' + encodeURIComponent(q) + '&jsonp=' + name;
      document.head.appendChild(s);
    });
  }

  function words(n) { return n.split(/[^a-z0-9]+/).filter(Boolean); }

  K.Suggest = {
    /** Goi y da co san trong bo nho (khong goi mang). null neu chua co. */
    peek: function (q) { return cache[K.clean(q, 100)] || null; },
    fetch: function (q) {
      q = K.clean(q, 100);
      if (!q) return Promise.resolve([]);
      if (cache[q]) return Promise.resolve(cache[q]);
      return viaXhr(q).then(null, function () { return viaJsonp(q); }).then(function (a) { remember(q, a); return a; });
    },

    /** Bai khop q: Yeu thich truoc, roi bai da nghe. Chu cai dau: "ltv" khop "Lac Troi - Truc Vy...". */
    local: function (q, favs, max) {
      var nq = K.norm(q).trim();
      if (!nq) return [];
      var compact = nq.replace(/\s+/g, ''), out = [], seen = {};
      function test(h) {
        if (!h || seen[h.videoId]) return;
        var nt = K.norm(h.title), ini = words(nt).map(function (w) { return w.charAt(0); }).join('');
        var ok = nt.indexOf(nq) >= 0 || K.norm(h.channel).indexOf(nq) >= 0 || (compact.length >= 2 && ini.indexOf(compact) === 0);
        if (ok) { seen[h.videoId] = 1; out.push(h); }
      }
      (favs || []).forEach(function (f) { var h = { videoId: f.videoId, title: f.title, channel: f.channel, durationSec: f.durationSec, kind: 'video', fav: true }; test(h); });
      K.History.all().sort(function (a, b) { return b.n - a.n || b.l - a.l; }).forEach(function (e) { test(K.History.toHit(e)); });
      return out.slice(0, max || 3);
    }
  };
})();
