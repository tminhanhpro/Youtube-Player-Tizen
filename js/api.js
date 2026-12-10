/* "May chu" API cua remote dien thoai - port tu KaraokeServer.kt.
 * TV Samsung khong mo duoc cong mang, nen cac lenh tu dien thoai den qua relay (Phan 2) roi di thang vao ham K.api.handle().
 * Dinh dang yeu cau/tra loi giu nguyen nhu ban Android de giao dien remote (app.js) dung lai 100%. */
(function () {
  'use strict';
  var K = window.K;
  var C = K.ctl;
  var S = K.settings;

  var idem = {};           // Idempotency-Key -> {t, json}
  var reactTimes = [];
  var lastMsgAt = 0;

  function ok(json) { return { status: 200, json: json }; }

  function state() { return C.snapshot(); }
  function reply(item) {
    var o = { state: state() };
    if (item) o.item = item.toJson();
    return ok(o);
  }

  function favsReply() {
    var list = K.Favs.load();
    return ok({
      favs: list.map(function (h) { return { videoId: h.videoId, title: h.title, channel: h.channel, durationSec: h.durationSec }; }),
      ver: C.favVersion()
    });
  }
  function catsReply() { return ok({ cats: K.Cats.toJson(K.Cats.load()) }); }

  function searchByChannel(q, chan, page, karaoke) {
    if (page > 0) return Promise.resolve({ list: [], hasMore: false });
    var tokens = K.norm(chan).split(/\s+/).filter(function (x) { return x.length > 0; });
    var out = [];
    function step(p) {
      if (p >= 5) return Promise.resolve({ list: out, hasMore: false });
      return K.SearchService.search(q, p, karaoke).then(function (r) {
        r.list.forEach(function (h) {
          var c = K.norm(h.channel);
          if (tokens.every(function (t) { return c.indexOf(t) >= 0; }) && !out.some(function (o) { return o.videoId === h.videoId; })) out.push(h);
        });
        if (!r.hasMore || out.length >= 20) return { list: out, hasMore: false };
        return step(p + 1);
      });
    }
    return step(0);
  }

  function search(query) {
    var q = String(query.q || '').trim();
    if (!q || q.length > 200) throw new K.ApiError(400, 'INVALID_QUERY', 'Query must be 1-200 chars');
    var page = K.clamp(parseInt(query.page || '0', 10) || 0, 0, 100000);
    var karaoke = String(query.karaoke || '0') !== '0';
    var chan = String(query.channel || '').trim().substring(0, 100);
    if (page === 0) C.searchBegin(q, 'remote'); else C.searchLoadingMore();
    var p = chan ? searchByChannel(q, chan, page, karaoke) : K.SearchService.search(q, page, karaoke);
    return p.then(function (res) {
      C.searchDone(q, 'remote', page, res.list, res.hasMore);
      var queued = C.pendingVideoIds();
      return ok({
        results: res.list.map(function (h) { return C.hitJson(h, queued); }),
        page: page, hasMore: res.hasMore, title: K.SearchService.displayQuery(q)
      });
    }, function (e) {
      var msg = String((e && e.message) || 'error').substring(0, 120);
      C.searchFail(q, 'remote', msg);
      throw new K.ApiError(502, 'UPSTREAM_FAILED', 'Search failed: ' + String((e && e.message) || 'error').substring(0, 160));
    });
  }

  function catsOp(op, b, dev) {
    C.noteActor(dev);
    var list = K.Cats.load();
    var idx = b.index == null ? -1 : parseInt(b.index, 10);
    function target() {
      var c = list[idx];
      if (!c) throw new K.ApiError(404, 'CAT_NOT_FOUND', 'Category not found');
      if (b.oldName != null && c.name !== String(b.oldName)) throw new K.ApiError(409, 'CAT_CHANGED', 'Category list changed');
      return c;
    }
    function dup(name, except) {
      return list.some(function (x) { return x !== except && x.name.toLowerCase() === name.toLowerCase(); });
    }
    if (op === 'add' || op === 'update') {
      var name = K.clean(b.name, 40);
      if (!name) throw new K.ApiError(400, 'EMPTY_NAME', 'Name required');
      var q = K.clean(b.q, 100) || name;
      if (op === 'add') {
        if (list.length >= 60) throw new K.ApiError(400, 'TOO_MANY', 'Too many categories');
        if (dup(name, null)) throw new K.ApiError(409, 'DUPLICATE', 'Already exists');
        list.push({ name: name, q: q, custom: true });
      } else {
        var c = target();
        if (dup(name, c)) throw new K.ApiError(409, 'DUPLICATE', 'Already exists');
        list[idx] = { name: name, q: q, custom: c.custom };
      }
    } else if (op === 'delete') {
      target(); list.splice(idx, 1);
    } else if (op === 'move') {
      var cc = target();
      var to = K.clamp(b.to == null ? idx : parseInt(b.to, 10), 0, list.length - 1);
      list.splice(idx, 1); list.splice(to, 0, cc);
    } else if (op === 'reset') {
      var have = list.map(function (x) { return x.name; });
      K.Cats.defaults().filter(function (x) { return have.indexOf(x.name) < 0; }).reverse().forEach(function (x) { list.unshift(x); });
    } else throw new K.ApiError(404, 'NOT_FOUND', 'Not found');
    K.Cats.save(list);
    C.catsChanged();
    return catsReply();
  }

  function favsOp(op, b) {
    var list = K.Favs.load();
    function hit(o) {
      var id = K.parseVideoId(String(o.videoId || ''));
      if (!id) return null;
      return { videoId: id, title: K.clean(o.title, 200), channel: K.clean(o.channel, 100), durationSec: Math.max(0, parseInt(o.durationSec || 0, 10) || 0), kind: 'video', thumb: '', count: 0 };
    }
    function has(id) { return list.some(function (x) { return x.videoId === id; }); }
    if (op === 'add') {
      var h = hit(b);
      if (!h) throw new K.ApiError(400, 'INVALID_URL', 'Bad video id');
      if (!has(h.videoId)) list.splice(K.clamp(parseInt(b.index || 0, 10) || 0, 0, list.length), 0, h);
    } else if (op === 'remove') {
      list = list.filter(function (x) { return x.videoId !== String(b.videoId || ''); });
    } else if (op === 'import') {
      var arr = b.items || [];
      for (var i = 0; i < Math.min(arr.length, 300); i++) {
        var hh = hit(arr[i] || {});
        if (hh && !has(hh.videoId)) list.push(hh);
      }
    } else throw new K.ApiError(404, 'NOT_FOUND', 'Not found');
    while (list.length > K.Favs.MAX) list.pop();
    K.Favs.save(list);
    C.noteFavsChangedByRemote();
    return favsReply();
  }

  /** req = {method, path, query, headers, body}. Tra ve Promise<{status, json}>. */
  function handle(req) {
    return new Promise(function (resolve) {
      var out;
      try { out = route(req); } catch (e) { out = e; }
      Promise.resolve(out).then(resolve, function (e) { resolve(e); });
    }).then(function (r) {
      if (r instanceof K.ApiError) return { status: r.status, json: { error: { code: r.code, message: r.message } } };
      if (r && r.status && r.json) return r;
      if (r instanceof Error) return { status: 500, json: { error: { code: 'INTERNAL', message: r.message || 'error' } } };
      return { status: 500, json: { error: { code: 'INTERNAL', message: 'error' } } };
    });
  }

  function route(req) {
    var method = String(req.method || 'GET').toUpperCase();
    var path = String(req.path || '');
    var query = req.query || {};
    var headers = {};
    for (var hk in (req.headers || {})) headers[hk.toLowerCase()] = req.headers[hk];
    var b = req.body && typeof req.body === 'object' ? req.body : {};

    if (path.indexOf('/api/') !== 0) throw new K.ApiError(404, 'NOT_FOUND', 'Not found');
    var dev = null;
    if (headers['x-device']) {
      try { dev = decodeURIComponent(headers['x-device']).substring(0, 40); } catch (e) { dev = null; }
    }
    if (headers['x-remote-heartbeat'] != null || path === '/api/state') C.lastRemoteSeen = Date.now();

    var parts = path.substring(5).split('/').filter(function (x) { return x.length > 0; });
    var p0 = parts[0] || '', p1 = parts[1], p2 = parts[2];

    if (method === 'GET' && p0 === 'state') return reply();
    if (method === 'GET' && p0 === 'search') return search(query);

    if (method === 'GET' && p0 === 'channel-url') {
      var cid = K.parseVideoId(String(query.videoId || ''));
      if (!cid) throw new K.ApiError(400, 'INVALID_URL', 'Bad video id');
      return K.Resolver.channelUrl(cid).then(function (u) { return ok({ url: u || null }); });
    }

    if (method === 'POST' && p0 === 'resolve-url') {
      var id = K.parseVideoId(String(b.url || ''));
      if (!id) throw new K.ApiError(400, 'INVALID_URL', 'Paste a valid YouTube video link');
      return K.Resolver.meta(id).then(function (m) {
        return ok({
          videoId: id,
          title: m && m.title ? m.title : 'YouTube · ' + id,
          channel: m ? m.channel : '',
          thumbnailUrl: K.thumb(id),
          durationSec: m ? m.durationSec : 0
        });
      });
    }

    if (method === 'POST' && p0 === 'queue' && p1 == null) {
      var key = headers['idempotency-key'];
      var now = Date.now();
      if (key) {
        var prev = idem[key];
        if (prev && now - prev.t < 60000) return ok(prev.json);
      }
      var raw = String(b.videoId || '');
      if (!raw) raw = String(b.url || '');
      var vid = K.parseVideoId(raw);
      if (!vid) throw new K.ApiError(400, 'INVALID_URL', 'Paste a valid YouTube video link');
      var title = b.title != null ? String(b.title) : null;
      var channel = b.channel != null ? String(b.channel) : null;
      C.noteActor(dev);
      var item = C.add(vid, title, channel, parseInt(b.durationSec || 0, 10) || 0, b.addedBy != null ? String(b.addedBy) : (dev || ''),
        String(b.position || 'end'), !!b.force);
      var o = { state: state(), item: item.toJson() };
      if (key) {
        idem[key] = { t: now, json: o };
        for (var ik in idem) if (now - idem[ik].t > 60000) delete idem[ik];
      }
      return ok(o);
    }

    if (method === 'POST' && p0 === 'queue' && p1 === 'reorder') {
      C.noteActor(dev); C.reorder(String(b.itemId || ''), parseInt(b.newIndex || 0, 10) || 0);
      return reply();
    }
    if (method === 'DELETE' && p0 === 'queue' && p1 != null) { C.noteActor(dev); C.remove(p1); return reply(); }
    if (method === 'POST' && p0 === 'queue' && p1 != null && p2 === 'prioritize') { C.noteActor(dev); C.prioritize(p1); return reply(); }
    if (method === 'POST' && p0 === 'queue' && p1 != null && p2 === 'play') { C.noteActor(dev); C.playNow(p1); return reply(); }

    if (method === 'POST' && p0 === 'playlist' && p1 === 'add') {
      var pid = String(b.id || '').trim();
      if (!K.PL_RE.test(pid)) throw new K.ApiError(400, 'INVALID_URL', 'Bad playlist id');
      return K.SearchService.playlistVideos(pid, 1000).then(function (hits) {
        var by = String(b.addedBy || '').trim() || null;
        C.noteActor(dev);
        var n = C.addMany(hits, by);
        return ok({ added: n, total: hits.length, state: state() });
      }, function (e) {
        throw new K.ApiError(502, 'UPSTREAM_FAILED', 'Playlist failed: ' + String((e && e.message) || 'error').substring(0, 160));
      });
    }

    if (method === 'POST' && p0 === 'favpl' && p1 === 'add') {      // dien thoai dan link playlist -> Yeu thich > Danh Sach Phat
      if (!K.ui || !K.ui.addFavPlLink) throw new K.ApiError(503, 'NOT_READY', 'TV chưa sẵn sàng');
      C.noteActor(dev);
      return K.ui.addFavPlLink(String(b.url || '').substring(0, 600), K.clean(b.name, 80)).then(function (r) {
        return ok({ ok: true, dup: !!r.dup, name: r.name, count: r.count || 0 });
      }, function (e) {
        var m = e && e.message;
        throw new K.ApiError(m === 'BAD' ? 400 : m === 'FULL' ? 409 : 502, m === 'BAD' ? 'PL_BAD' : m === 'FULL' ? 'PL_FULL' : 'PL_EMPTY', K.ui.plLinkErr(e));
      });
    }

    if (method === 'POST' && p0 === 'player') {
      var vol = null;
      C.noteActor(dev);
      switch (p1) {
        case 'skip': C.skip(); break;
        case 'pause': C.pause(); break;
        case 'resume': C.resume(); break;
        case 'restart': C.restart(); break;
        case 'seek': C.seekTo(b.positionMs != null ? Number(b.positionMs) : null, Number(b.deltaMs || 0)); break;
        case 'volume':
          if (b.level != null) vol = C.setVolumeAbs(Number(b.level));
          else vol = C.changeVolume(K.clamp(parseInt(b.delta || 0, 10) || 0, -100, 100));
          break;
        default: throw new K.ApiError(404, 'NOT_FOUND', 'Not found');
      }
      var po = { state: state() };
      if (vol != null) po.level = vol;
      return ok(po);
    }

    if (method === 'POST' && p0 === 'react') {
      var rid = String(b.id || '');
      if (!K.REACT_IDS || !K.REACT_IDS[rid]) throw new K.ApiError(400, 'INVALID_REACTION', 'Unknown reaction');
      var t = Date.now(), pass = true;
      while (reactTimes.length && t - reactTimes[0] > 1000) reactTimes.shift();
      if (reactTimes.length >= 12) pass = false; else reactTimes.push(t);
      if (pass) C.react(rid);
      return ok({ ok: true, dropped: !pass });
    }

    if (method === 'POST' && p0 === 'message') {
      var text = K.clean(b.text, 80);
      if (!text) throw new K.ApiError(400, 'EMPTY_MESSAGE', 'Empty message');
      var tm = Date.now();
      var pass2 = tm - lastMsgAt >= 1500;
      if (pass2) lastMsgAt = tm;
      if (pass2) C.message(K.clean(dev || '', 24), text);
      return ok({ ok: true, dropped: !pass2 });
    }

    if (method === 'GET' && p0 === 'cats') return catsReply();
    if (method === 'POST' && p0 === 'cats') return catsOp(p1 || 'add', b, dev);
    if (method === 'GET' && p0 === 'favs') return favsReply();
    if (method === 'POST' && p0 === 'favs') return favsOp(p1 || 'add', b);

    if (method === 'POST' && p0 === 'karaoke') { C.setKaraoke(!!b.on); return reply(); }

    if (method === 'POST' && p0 === 'settings') {
      if (b.maxHeight != null) { C.noteActor(dev); C.setMaxHeight(parseInt(b.maxHeight, 10) || 720); }
      return reply();
    }

    if (method === 'POST' && p0 === 'pairing' && p1 === 'reset') {
      S.token = K.newToken();
      if (K.relay && K.relay.onTokenReset) K.relay.onTokenReset();
      return ok({ token: S.token, ok: true });
    }

    throw new K.ApiError(404, 'NOT_FOUND', 'Not found');
  }

  K.api = { handle: handle };
})();
