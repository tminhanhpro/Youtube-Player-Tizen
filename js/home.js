/* Du lieu cho Trang chu tu hoc: "Bai moi tu kenh yeu thich" va "Goi y cho ban".
 * Khong can dang nhap: dung kenh trong Yeu thich + kenh nghe nhieu (tu hoc tu lich su) + bai lien quan cua YouTube.
 * Ket qua duoc luu tam (cache) de mo app len la co ngay, mang cham/mat mang van thay noi dung cu. */
(function () {
  'use strict';
  var K = window.K, store = K.store;

  var TTL = { 'new': 3 * 3600 * 1000, sug: 6 * 3600 * 1000 };
  var MAX_FAV_CH = 6;            // toi da kenh yeu thich duoc quet moi lan
  var MAX_AUTO_CH = 3;           // toi da kenh tu hoc (chua yeu thich nhung nghe nhieu)
  var PER_CH = 3;                // moi kenh lay toi da bao nhieu bai moi
  var inflight = {};

  /* ---------------------------------------------------------------- cache */
  function pack(h) { return { i: h.videoId, t: h.title, c: h.channel, d: h.durationSec || 0, a: h.ago || '', v: h.views || '', u: h.avatar || '' }; }
  function unpack(o) {
    return { videoId: o.i, title: o.t || '', channel: o.c || '', durationSec: o.d || 0, kind: 'video', thumb: '', count: 0,
      views: o.v || '', ago: o.a || '', desc: '', avatar: o.u || '', badges: [], live: false, verified: false };
  }
  function cacheGet(kind) {
    var o = store.get('home_' + kind, null);
    if (!o || !o.items || !o.items.length) return null;
    return { t: o.t || 0, sig: o.sig || '', items: o.items.map(unpack) };
  }
  function cachePut(kind, sig, items) { store.set('home_' + kind, { t: Date.now(), sig: sig, items: items.map(pack) }); }

  /* ---------------------------------------------------------------- tien ich */
  function seqMap(arr, fn, conc) {
    var out = new Array(arr.length), next = 0, running = 0;
    return new Promise(function (resolve) {
      if (!arr.length) { resolve(out); return; }
      function pump() {
        while (running < conc && next < arr.length) {
          (function (i) {
            running++;
            var p; try { p = fn(arr[i], i); } catch (e) { p = Promise.reject(e); }
            Promise.resolve(p).then(function (v) { out[i] = v; }, function () { out[i] = null; }).then(function () {
              running--;
              if (next >= arr.length && running === 0) resolve(out); else pump();
            });
          })(next++);
        }
      }
      pump();
    });
  }
  function isMusicish(h) { return h && h.kind === 'video' && !h.live && h.durationSec >= 90 && h.durationSec <= 1500; }

  /* ---------------------------------------------------------------- kenh: yeu thich + tu hoc */
  /** Kenh nghe nhieu nhung chua yeu thich -> doi ten kenh ra ma kenh (UC...), nho lai de khong phai tra cuu nua. */
  function autoChannels(favChans) {
    var favNames = favChans.map(function (f) { return K.norm(f.title); });
    var tops = K.History.topChannels(8).filter(function (c) {
      if (c.plays < 2 || K.Dislike.blockedName(c.name)) return false;
      var n = K.norm(c.name);
      return !favNames.some(function (f) { return f && (f === n || f.indexOf(n) >= 0 || n.indexOf(f) >= 0); });
    }).slice(0, MAX_AUTO_CH);
    var map = store.get('chmap', {}) || {};
    return seqMap(tops, function (c) {
      var k = K.norm(c.name), hit = map[k];
      if (hit && hit.id) return { id: hit.id, name: hit.name || c.name };
      return K.Resolver.channelOf(c.vid).then(function (r) {
        if (!r || !r.id) return null;
        map[k] = { id: r.id, name: r.name || c.name };
        store.set('chmap', map);
        return { id: r.id, name: r.name || c.name };
      });
    }, 2).then(function (res) { return res.filter(Boolean); });
  }

  function sigNew(favChans) {
    return favChans.slice(0, MAX_FAV_CH).map(function (f) { return f.videoId; }).join(',') + '|' +
      K.History.topChannels(MAX_AUTO_CH + 3).filter(function (c) { return c.plays >= 2; }).map(function (c) { return K.norm(c.name); }).join(',');
  }

  function fetchNew(favChans) {
    var favSrc = favChans.slice(0, MAX_FAV_CH).map(function (f) { return { id: f.videoId, name: f.title }; });
    return autoChannels(favChans).then(function (auto) {
      var seen = {}, srcs = [];
      favSrc.concat(auto).forEach(function (s) { if (s.id && !seen[s.id]) { seen[s.id] = 1; srcs.push(s); } });
      if (!srcs.length) return [];
      return seqMap(srcs, function (s) {
        return K.SearchService.search('ch:' + s.id, 0, false).then(function (r) {
          return r.list.filter(function (h) { return h.kind === 'video' && !h.live && !K.History.isHeard(h.videoId); }).slice(0, PER_CH).map(function (h) {
            if (!h.channel) h.channel = s.name; return h;
          });
        });
      }, 2).then(function (lists) {
        var all = [], have = {}, anyOk = false;
        lists.forEach(function (l) { if (l) { anyOk = true; l.forEach(function (h) { if (!have[h.videoId]) { have[h.videoId] = 1; all.push(h); } }); } });
        if (!anyOk) throw new Error('khong tai duoc kenh nao');
        all.sort(function (a, b) { return K.agoMinutes(a.ago) - K.agoMinutes(b.ago); });
        return all;
      });
    });
  }

  /* ---------------------------------------------------------------- goi y theo bai hay nghe */
  function seedsFor(favs) {
    var out = [], used = {};
    function add(id, ch) { if (id && !used[id] && out.length < 5 && !K.Dislike.blocked({ videoId: id, channel: ch })) { used[id] = 1; out.push({ id: id, channel: ch || '' }); } }
    K.History.top(3).forEach(function (e) { add(e.id, e.c); });
    K.History.recent(3).forEach(function (e) { add(e.id, e.c); });
    if (out.length < 2) (favs || []).slice(0, 2).forEach(function (f) { add(f.videoId, f.channel); });
    return out;
  }
  function dayNo() { return Math.floor(Date.now() / 86400000); }
  function sigSug(seeds) { return seeds.map(function (s) { return s.id; }).join(',') + '|' + dayNo(); }       // doi moi ngay: bai hot thay doi

  /* Bai dang hot: tim nhung cum "hot / trending" (xoay theo ngay), khong can dang nhap */
  var HOT_QUERIES = ['nhạc hot nhất hôm nay', 'nhạc trending việt nam', 'top nhạc trẻ hay nhất', 'bài hát thịnh hành', 'nhạc remix hot tiktok'];
  function fetchHot() {
    var d = dayNo(), qs = HOT_QUERIES.slice(d % HOT_QUERIES.length).concat(HOT_QUERIES.slice(0, d % HOT_QUERIES.length));   // du ca cum hot, xoay vong theo ngay
    return seqMap(qs, function (q) {
      return K.SearchService.search(q, 0, false).then(function (r) { return r.list; });
    }, 2).then(function (lists) {
      var out = [], have = {};
      lists.forEach(function (l) { (l || []).forEach(function (h) { if (isMusicish(h) && !have[h.videoId]) { have[h.videoId] = 1; out.push(h); } }); });
      return out;
    }, function () { return []; });
  }

  /** Loc 1 danh sach tho thanh bai co the goi y (nhac, chua nghe, chua chan, chua co trong [have]). */
  function pickFresh(list, have, skipIds) {
    var add = [];
    (list || []).forEach(function (h) {
      if (isMusicish(h) && !have[h.videoId] && !(skipIds && skipIds[h.videoId]) && !K.History.isHeard(h.videoId) && !K.Dislike.blocked(h)) { have[h.videoId] = 1; add.push(h); }
    });
    return add;
  }
  function relatedOrChannel(s) {
    function byChannel() { return s.channel ? K.SearchService.search(s.channel, 0, false).then(function (r) { return r.list; }) : []; }
    return K.SearchService.related(s.id).then(function (l) { return l.length ? l : byChannel(); }, byChannel);
  }
  /** Tat ca yeu cau chay SONG SONG; list nao ve truoc thi hien truoc (emit) - khong cho du ca 5 cum hot + 5 bai goc nhu truoc.
   *  Thu tu ket qua = thu tu ve, nen danh sach chi dai them o cuoi (giao dien chi can them the moi, khong ve lai). */
  function fetchSug(seeds, emit) {
    var seedIds = {}, have = {}, out = [], d = dayNo();
    seeds.forEach(function (s) { seedIds[s.id] = 1; });
    var hot = HOT_QUERIES.slice(d % HOT_QUERIES.length).concat(HOT_QUERIES.slice(0, d % HOT_QUERIES.length));
    function absorb(list) {
      var add = pickFresh(list, have, seedIds);
      if (add.length) { out = out.concat(add); if (emit) emit(out.slice()); }
    }
    function run(jobs) {
      return Promise.all(jobs.map(function (j) { return Promise.resolve().then(j).then(absorb, function () { }); }));
    }
    var wave1 = seeds.map(function (s) { return function () { return relatedOrChannel(s); }; })
      .concat(hot.slice(0, 3).map(function (q) { return function () { return K.SearchService.search(q, 0, false).then(function (r) { return r.list; }); }; }));
    return run(wave1).then(function () {
      if (out.length >= 40) return;
      return run(hot.slice(3).map(function (q) { return function () { return K.SearchService.search(q, 0, false).then(function (r) { return r.list; }); }; }));
    }).then(function () {
      if (!out.length) throw new Error('khong co goi y');
      return out;
    });
  }

  /* ---------------------------------------------------------------- tai them goi y (khong gioi han) */
  var hotPage = {}, moreRound = 0;
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  /** Bai moi: bai lien quan cua vai bai dang hien (chon ngau nhien) + trang ke tiep cua cac cum hot. Bo bai da co / da nghe / da chan.
   *  Moi yeu cau chay song song; cai nao ve truoc thi emit(batch) truoc de the moi hien ngay. */
  function fetchMoreSug(have, att, emit) {
    var seen = {};
    have.forEach(function (h) { seen[h.videoId] = 1; });
    moreRound++;
    var seeds = shuffle(have.slice(-80)).slice(0, 4).map(function (h) { return { id: h.videoId, channel: h.channel }; });
    var d = dayNo(), qs = [HOT_QUERIES[(d + moreRound) % HOT_QUERIES.length], HOT_QUERIES[(d + moreRound + 2) % HOT_QUERIES.length], HOT_QUERIES[(d + moreRound + 4) % HOT_QUERIES.length]];
    var out = [];
    function absorb(list) {
      var add = pickFresh(list, seen);
      if (add.length) { out = out.concat(add); if (emit) emit(add); }
    }
    var jobs = seeds.map(function (s) { return K.SearchService.related(s.id).then(absorb, function () { }); })
      .concat(qs.map(function (q) {
        var pg = hotPage[q] || 1; hotPage[q] = pg + 1;
        return K.SearchService.search(q, pg, false).then(function (r) { absorb(r.list); }, function () { });
      }));
    return Promise.all(jobs).then(function () {
      if (out.length < 4 && att < 2) return fetchMoreSug(have.concat(out), att + 1, emit).then(function (o2) { return out.concat(o2); });
      return out;
    });
  }

  /* ---------------------------------------------------------------- giao dien goi */
  var Home = K.Home = {
    /** Dang chay nen (cung 1 loai): bo qua yeu cau trung. */
    busy: function (kind) { return !!inflight[kind]; },

    /** Co the lam muc nay khong (co du lieu goc)? */
    can: function (kind, favChans, favs) {
      if (kind === 'new') return favChans.length > 0 || K.History.topChannels(8).some(function (c) { return c.plays >= 2; });
      return true;       // luon co goi y: bai hot khong can lich su
    },

    /** cb(items, state): 'cache' (bai luu tam, hien ngay) -> 'partial' (dang tai, danh sach dai dan) -> 'fresh' (xong) | 'stale' / 'fail' (loi).
     *  Nhieu noi (Trang chu, dau ket qua tim kiem) goi cung luc thi dung chung MOT lan tai: noi goi sau duoc phat lai ket qua dang co. */
    load: function (kind, favChans, favs, cb) {
      var sig, run;
      if (kind === 'new') { sig = sigNew(favChans); run = function () { return fetchNew(favChans); }; }
      else { var seeds = seedsFor(favs); sig = sigSug(seeds); run = function (emit) { return fetchSug(seeds, emit); }; }
      var c = cacheGet(kind);
      if (c) {
        // bo bai da nghe roi (co the vua nghe xong tu lan luu truoc)
        c.items = c.items.filter(function (h) { return !K.History.isHeard(h.videoId) && !K.Dislike.blocked(h); });
        if (c.items.length) cb(c.items, 'cache');
        if (c.sig === sig && Date.now() - c.t < TTL[kind] && c.items.length) return;      // con moi: khong goi mang
      }
      var job = inflight[kind];
      if (job) { job.subs.push(cb); if (job.last) cb(job.last, 'partial'); return; }
      job = inflight[kind] = { subs: [cb], last: null };
      var has = !!(c && c.items.length);
      function tell(items, st, e) { job.subs.slice().forEach(function (f) { try { f(items, st, e); } catch (x) { } }); }
      run(function (items) { job.last = items; tell(items, 'partial'); }).then(function (items) {
        inflight[kind] = null;
        cachePut(kind, sig, items);
        tell(items, 'fresh');
      }, function (e) {
        inflight[kind] = null;
        tell(null, has ? 'stale' : 'fail', e);
      });
    },

    /** Tai them goi y moi (khong lap voi [have]); luu them vao ban luu tam. Tra ve Promise<[hit video]> (co the rong). */
    more: function (have, favs, emit) {
      return fetchMoreSug(have || [], 0, emit).then(function (out) {
        if (out.length) {
          var c = store.get('home_sug', null);
          if (c && c.items) { c.items = c.items.concat(out.map(pack)).slice(0, 300); store.set('home_sug', c); }
        }
        return out;
      });
    },

    /** "Mix cua toi": tron ngau nhien bai da nghe (bai nghe nhieu co co hoi cao hon) + bai Yeu thich. Tra ve [hit video], toi da max. */
    mix: function (favs, max) {
      var pool = {}, arr = [];
      K.History.top(400).concat(K.History.recent(400)).forEach(function (e) {
        if (!pool[e.id]) { pool[e.id] = 1; arr.push({ h: K.History.toHit(e), w: e.n + 1 }); }
      });
      (favs || []).forEach(function (f) {
        if (!pool[f.videoId]) { pool[f.videoId] = 1; arr.push({ h: { videoId: f.videoId, title: f.title, channel: f.channel, durationSec: f.durationSec, kind: 'video' }, w: 2 }); }
      });
      arr.forEach(function (o) { o.k = Math.pow(Math.random(), 1 / o.w); });     // xep ngau nhien co trong so
      arr.sort(function (a, b) { return b.k - a.k; });
      return arr.slice(0, max || 40).map(function (o) { return o.h; });
    },

    clearCache: function () { store.remove('home_new'); store.remove('home_sug'); }
  };

  K._homeInternals = { seqMap: seqMap, seedsFor: seedsFor, isMusicish: isMusicish };
})();
