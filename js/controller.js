/* Bo dieu khien: hang doi + may trang thai phat (port tu Controller.kt). Chay tren luong chinh nen khong can khoa. */
(function () {
  'use strict';
  var K = window.K;
  var P = K.player;
  var S = K.settings;

  var QUEUE_MAX = 1000;
  var ev = new K.Emitter();

  /* ---------------------------------------------------------------- QueueItem */
  function QueueItem(o) {
    this.itemId = o.itemId || K.uuid();
    this.videoId = o.videoId;
    this.title = o.title;
    this.channel = o.channel || '';
    this.durationSec = o.durationSec || 0;
    this.addedBy = o.addedBy == null ? null : o.addedBy;
    this.addedAt = o.addedAt || Date.now();
    this.status = o.status || 'PENDING';
    this.source = o.source || 'USER';
  }
  QueueItem.prototype.toJson = function () {
    return {
      itemId: this.itemId, videoId: this.videoId, title: this.title, channel: this.channel,
      thumbnailUrl: K.thumb(this.videoId), durationSec: this.durationSec,
      addedBy: this.addedBy, addedAtEpochMs: this.addedAt, status: this.status, source: this.source
    };
  };
  K.QueueItem = QueueItem;

  /* ---------------------------------------------------------------- trang thai */
  var queue = [];
  var current = null;
  var state = 'IDLE';            // IDLE | RESOLVING | PLAYING | PAUSED | ERROR
  var queueVersion = 0;
  var seq = 0;
  var volume = 100;
  var halted = false;
  var userPaused = false;
  var autoPaused = false;
  var netWait = false;
  var consecutiveFails = 0;
  var iframePos = 0, iframeDur = 0;
  var startTimer = null, errTimer = null;
  var seedPool = [], seedFilling = false, lastSeedId = null;
  var errorSeq = 0, errCode = '', errMsg = '';
  var lastActor = null, lastActorAt = 0;
  var favVersion = 0;
  var karaoke = false;
  var repeatMode = 0;
  var randOn = false, randPlayed = {};                              // Phat NGAU NHIEN vo han (nut RND): het bai thi tu tron them bai moi
  var shuffleOn = false, shufflePick = null;       // Ngau nhien: bai ke tiep la 1 bai BAT KY trong hang doi (khong theo thu tu)
  var searchReq = 0;
  var lastItemId = null;
  var started = false;

  var searchState = { version: 0, query: '', source: '', results: [], hasMore: false, page: 0, loading: false, error: null };

  var C = K.ctl = {
    ev: ev,
    lastRemoteSeen: 0
  };

  /* ---------------------------------------------------------------- am luong */
  function sysAudio() {
    try { return (window.tizen && window.tizen.tvaudiocontrol) || null; } catch (e) { return null; }
  }
  function sysGet() {
    var a = sysAudio();
    if (!a) return null;
    try { var v = a.getVolume(); return typeof v === 'number' ? K.clamp(v, 0, 100) : null; } catch (e) { return null; }
  }
  function sysSet(target) {
    var a = sysAudio();
    if (!a) return false;
    try {
      if (typeof a.setVolume === 'function') { a.setVolume(target); return true; }
      var cur = a.getVolume(), n = 0;
      while (cur < target && n++ < 100) { a.setVolumeUp(); cur++; }
      while (cur > target && n++ < 100) { a.setVolumeDown(); cur--; }
      return true;
    } catch (e) { return false; }
  }
  var softVol = false;      // true: khong chinh duoc am luong he thong -> chinh am luong trong player

  function applyPlayerVolume() {
    P.setVolume(softVol ? volume : 100);
  }

  C.currentVolume = function () { return volume; };

  C.setVolumeAbs = function (level) {
    var v = K.clamp(Math.round(level), 0, 100);
    if (!softVol && sysAudio()) {
      if (sysSet(v)) { var g = sysGet(); volume = g == null ? v : g; }
      else { softVol = true; volume = v; }
    } else { softVol = true; volume = v; }
    applyPlayerVolume();
    publish();
    ev.emit('volume', volume);
    return volume;
  };

  C.changeVolume = function (delta) {
    return C.setVolumeAbs(volume + delta);
  };

  /** Am luong he thong doi (phim VOL tren remote Samsung) -> cap nhat thanh truot, khong hien them thanh am luong (TV da hien). */
  C.onSystemVolumeChanged = function () {
    if (softVol) return;
    var g = sysGet();
    if (g == null || g === volume) return;
    volume = g;
    publish();
    ev.emit('volumeQuiet', volume);
  };

  /* ---------------------------------------------------------------- tim kiem dung chung TV <-> remote */
  C.search = function () { return searchState; };

  C.searchBegin = function (q, source) {
    searchState = { version: searchState.version + 1, query: q, source: source, results: [], hasMore: false, page: 0, loading: true, error: null };
    ev.emit('search', searchState);
  };
  C.searchLoadingMore = function () {
    var o = searchState;
    searchState = { version: o.version + 1, query: o.query, source: o.source, results: o.results, hasMore: o.hasMore, page: o.page, loading: true, error: null };
    ev.emit('search', searchState);
  };
  C.searchDone = function (q, source, page, hits, hasMore) {
    var o = searchState, list;
    if (page > 0 && o.query === q) {
      var have = {};
      o.results.forEach(function (h) { have[h.videoId] = 1; });
      list = o.results.concat(hits.filter(function (h) { return !have[h.videoId]; }));
    } else list = hits;
    searchState = { version: o.version + 1, query: q, source: source, results: list.slice(0, 5000), hasMore: hasMore, page: page, loading: false, error: null };
    ev.emit('search', searchState);
  };
  C.searchMoreFail = function (q, msg) {
    var o = searchState;
    if (o.query !== q) return;
    searchState = { version: o.version + 1, query: o.query, source: o.source, results: o.results, hasMore: o.hasMore, page: o.page, loading: false, error: msg };
    ev.emit('search', searchState);
  };
  C.searchFail = function (q, source, msg) {
    var o = searchState;
    searchState = { version: o.version + 1, query: q, source: source, results: o.query === q ? o.results : [], hasMore: false, page: o.page, loading: false, error: msg };
    ev.emit('search', searchState);
  };

  /** Tim tren TV (go / chon the loai / bam playlist). Huy ket qua cu neu co tim moi. */
  C.tvSearch = function (q) {
    var req = ++searchReq;
    C.searchBegin(q, 'tv');
    var kara = karaoke;
    return K.SearchService.search(q, 0, kara, true).then(function (r) {
      if (req !== searchReq) return;
      C.searchDone(q, 'tv', 0, r.list, r.hasMore);
    }, function (e) {
      if (req !== searchReq) return;
      C.searchFail(q, 'tv', String((e && e.message) || 'lỗi mạng').substring(0, 100));
    });
  };

  C.tvLoadMore = function (retry) {
    var s = searchState;
    if (s.loading || !s.hasMore || !s.query) return;
    if (s.error && !retry) return;
    var req = ++searchReq, q = s.query, page = s.page + 1, source = s.source;
    C.searchLoadingMore();
    return K.SearchService.search(q, page, karaoke, true).then(function (r) {
      if (req !== searchReq) return;
      C.searchDone(q, source, page, r.list, r.hasMore);
    }, function (e) {
      if (req !== searchReq) return;
      C.searchMoreFail(q, String((e && e.message) || 'lỗi mạng').substring(0, 100));
    });
  };

  /* ---------------------------------------------------------------- karaoke / lap / hieu ung / tin nhan */
  C.karaoke = function () { return karaoke; };
  C.setKaraoke = function (on) { karaoke = !!on; ev.emit('karaoke', karaoke); };
  C.repeatMode = function () { return repeatMode; };
  C.shuffle = function () { return shuffleOn; };
  C.randomOn = function () { return randOn; };
  C.onRandRefill = null;                           // giao dien gan ham tron them bai (khi hang doi con it)
  /** Phat ngau nhien vo han (nut xuc xac, giong STUBE Old): KHONG dua vao hang doi. Bai nam trong "ho chua" noi bo (seedPool, giong bai tu de xuat),
      phat ngay bai dau; bai nao phat cung duoc ghi vao Lich su / "Da phat". Hang doi cua nguoi dung giu nguyen (bai trong hang doi duoc phat truoc). */
  function randItems(hits, loose) {
    var seen = {}; if (current) seen[current.videoId] = 1;
    if (!loose) { for (var k in randPlayed) seen[k] = 1; queue.forEach(function (q) { seen[q.videoId] = 1; }); seedPool.forEach(function (q) { seen[q.videoId] = 1; }); }
    var out = [];
    (hits || []).forEach(function (h) {
      if (!h || (h.kind && h.kind !== 'video') || !K.ID_RE.test(h.videoId || '') || seen[h.videoId]) return;
      seen[h.videoId] = 1;
      out.push(new QueueItem({ videoId: h.videoId, title: h.title && String(h.title).trim() ? String(h.title).substring(0, 500) : 'YouTube · ' + h.videoId, channel: String(h.channel || '').substring(0, 200), durationSec: h.durationSec || 0, addedBy: 'Ngẫu nhiên', source: 'SEED' }));
    });
    return out;
  }
  function randRefill() { if (C.onRandRefill) { try { var h = C.onRandRefill(), l = randItems(h); if (!l.length && !seedPool.length) l = randItems(h, true); seedPool = seedPool.concat(l); } catch (e) { } } }
  C.randomPlay = function (hits) {
    seedPool = []; var list = randItems(hits);
    if (!list.length) return 0;
    seedPool = list; randPlayed = {}; randOn = true; ev.emit('rand', true);
    clearTimers(); if (current) current.status = 'DONE';
    halted = false; consecutiveFails = 0;
    var first = seedPool.shift(); randPlayed[first.videoId] = 1;
    playItem(first);
    if (seedPool.length < 4) randRefill();
    return list.length + 1;
  };
  /** Bai goi y moi (tai tu mang) tuong tu thoi quen nghe: them vao ho chua, bo bai da phat trong luot ngau nhien nay. */
  C.randAppend = function (hits) { if (randOn) seedPool = seedPool.concat(randItems(hits)); };
  C.randomStop = function () { if (randOn) { randOn = false; randPlayed = {}; seedPool = []; ev.emit('rand', false); } };
  C.toggleShuffle = function () { shuffleOn = !shuffleOn; shufflePick = null; ev.emit('shuffle', shuffleOn); return shuffleOn; };
  /** Bai trong hang doi se duoc phat ke tiep: dau hang doi, hoac (khi bat Ngau nhien) 1 bai bat ky da boc san de hien dung ten bai tiep theo. */
  function queuePeek() {
    if (!queue.length) { shufflePick = null; return null; }
    if (!shuffleOn || queue.length === 1) return queue[0];
    if (!shufflePick || queue.indexOf(shufflePick) < 0) shufflePick = queue[Math.floor(Math.random() * queue.length)];
    return shufflePick;
  }
  /** Bai se phat tiep theo (de hien dong chu chay o dau man hinh). null neu chua biet / lap 1 bai. */
  C.peekNext = function () {
    if (repeatMode === 1) return null;
    var n = queuePeek();
    if (!n && repeatMode === 2 && current) n = current;
    if (!n) n = seedPool[0] || null;
    return n ? { title: n.title, channel: n.channel, videoId: n.videoId || '', source: n.source || '' } : null;
  };
  /** Goi som khi sap het bai de co san bai goi y neu hang doi trong. */
  C.prefetchNext = function () {
    if (randOn) { if (seedPool.length < 4) randRefill(); return; }
    if (repeatMode !== 1 && !queue.length && !seedPool.length && S.seedAutoplay) fillSeed();
  };
  C.cycleRepeat = function () { repeatMode = (repeatMode + 1) % 3; ev.emit('repeat', repeatMode); return repeatMode; };
  C.react = function (id) { ev.emit('reaction', id); };
  C.message = function (sender, text) { ev.emit('message', { sender: sender, text: text }); };
  C.favVersion = function () { return favVersion; };
  C.bumpFavVersion = function () { favVersion++; };
  C.noteFavsChangedByRemote = function () { favVersion++; ev.emit('favs'); };
  C.catsChanged = function () { ev.emit('cats'); };

  /* ---------------------------------------------------------------- truy van cho giao dien */
  C.queueItems = function () { return queue.slice(); };
  C.currentItem = function () { return current; };
  C.state = function () { return state; };
  C.lastActorName = function () { return lastActor && String(lastActor).trim() ? String(lastActor).trim() : null; };
  C.noteActor = function (by) { lastActor = by; lastActorAt = Date.now(); };
  C.isHalted = function () { return halted; };

  C.progress = function () {
    var ok = state === 'PLAYING' || state === 'PAUSED';
    var pos = ok ? iframePos : 0, dur = iframeDur;
    if (!dur || dur <= 0) dur = (current ? current.durationSec : 0) * 1000;
    return [pos, dur];
  };

  C.pendingVideoIds = function () {
    var s = {};
    queue.forEach(function (q) { s[q.videoId] = 1; });
    if (current && current.source === 'USER') s[current.videoId] = 1;
    return s;
  };

  /* ---------------------------------------------------------------- lenh */
  function bump() {
    queueVersion++;
    persist();
    publish();
  }

  /** Chon bai tu TV. 0 = phat ngay, 1 = vao hang doi, 2 = da co, 3 = hang doi day. */
  C.addFromTv = function (videoId, title, channel, durationSec, priority) {
    var idle = current == null || current.source === 'SEED';
    try {
      if (idle) {
        C.add(videoId, title, channel, durationSec, 'TV', 'next', true);
        if (current && current.videoId !== videoId) C.skip();
        return 0;
      }
      C.add(videoId, title, channel, durationSec, 'TV', priority ? 'next' : 'end', false);
      return 1;
    } catch (e) {
      if (e instanceof K.ApiError) return e.code === 'QUEUE_FULL' ? 3 : 2;
      throw e;
    }
  };

  C.addMany = function (hits, addedBy) {
    var n = 0;
    for (var i = 0; i < hits.length; i++) {
      var h = hits[i];
      if (h.kind && h.kind !== 'video') continue;
      try {
        C.add(h.videoId, h.title, h.channel, h.durationSec, addedBy, 'end', false);
        n++;
      } catch (e) {
        if (e instanceof K.ApiError && e.code === 'QUEUE_FULL') break;
        if (!(e instanceof K.ApiError)) throw e;
      }
    }
    return n;
  };

  /** Thay ca hang doi bang danh sach moi va phat bai dau ngay lap tuc. Tra ve so bai (0 = khong co bai hop le, hang doi giu nguyen). */
  C.replaceQueue = function (hits, addedBy) {
    C.randomStop();
    var seen = {}, list = [];
    for (var i = 0; i < hits.length && list.length < QUEUE_MAX; i++) {
      var h = hits[i];
      if (!h || (h.kind && h.kind !== 'video') || !K.ID_RE.test(h.videoId || '') || seen[h.videoId]) continue;
      seen[h.videoId] = 1;
      list.push(new QueueItem({
        videoId: h.videoId,
        title: h.title && String(h.title).trim() ? String(h.title).substring(0, 500) : 'YouTube · ' + h.videoId,
        channel: String(h.channel || '').substring(0, 200),
        durationSec: h.durationSec || 0,
        addedBy: addedBy ? String(addedBy).substring(0, 40) : null
      }));
    }
    if (!list.length) return 0;
    queue = list;
    halted = false; consecutiveFails = 0;
    startNext();
    return list.length;
  };

  C.add = function (videoId, title, channel, durationSec, addedBy, position, force) {
    if (queue.length >= QUEUE_MAX) throw new K.ApiError(409, 'QUEUE_FULL', 'Queue is full');
    if (!force && queue.some(function (q) { return q.videoId === videoId; })) {
      throw new K.ApiError(409, 'DUPLICATE_PENDING', 'Already in queue');
    }
    var noTitle = !title || !String(title).trim();
    var item = new QueueItem({
      videoId: videoId,
      title: noTitle ? 'YouTube · ' + videoId : String(title).substring(0, 500),
      channel: String(channel || '').substring(0, 200),
      durationSec: durationSec || 0,
      addedBy: addedBy ? String(addedBy).substring(0, 40) : null
    });
    if (position === 'next') queue.unshift(item); else queue.push(item);
    var wasHalted = halted;
    if (wasHalted) { halted = false; consecutiveFails = 0; }
    bump();
    if (current == null || wasHalted) startNext();
    if (noTitle) {
      K.Resolver.meta(videoId).then(function (m) {
        if (m && m.title) {
          item.title = m.title; item.channel = m.channel; item.durationSec = m.durationSec;
          bump();
        }
      });
    }
    return item;
  };

  function indexOfItem(id) {
    for (var i = 0; i < queue.length; i++) if (queue[i].itemId === id) return i;
    return -1;
  }

  C.remove = function (itemId) {
    if (current && current.itemId === itemId) { C.skip(); return; }
    var i = indexOfItem(itemId);
    if (i < 0) throw new K.ApiError(404, 'ITEM_NOT_FOUND', 'Item not found');
    queue.splice(i, 1);
    bump();
  };

  /** Xoa het hang doi (bai dang phat giu nguyen). Tra ve so bai da xoa. */
  C.clearQueue = function () {
    var n = queue.length;
    if (!n) return 0;
    queue = []; shufflePick = null;
    bump();
    return n;
  };
  /** Ghi hang doi vao bo nho ngay (dung truoc khi doi tai khoan de hang doi duoc cat dung vao tai khoan dang dung). */
  C.persistNow = function () { persist(); };

  C.prioritize = function (itemId) {
    var i = indexOfItem(itemId);
    if (i < 0) throw new K.ApiError(404, 'ITEM_NOT_FOUND', 'Item not found');
    var it = queue.splice(i, 1)[0];
    queue.unshift(it);
    bump();
  };

  C.reorder = function (itemId, newIndex) {
    var i = indexOfItem(itemId);
    if (i < 0) throw new K.ApiError(404, 'ITEM_NOT_FOUND', 'Item not found');
    var it = queue.splice(i, 1)[0];
    queue.splice(K.clamp(newIndex, 0, queue.length), 0, it);
    bump();
  };

  C.playNow = function (itemId) {
    var i = indexOfItem(itemId);
    if (i < 0) throw new K.ApiError(404, 'ITEM_NOT_FOUND', 'Item not found');
    var item = queue.splice(i, 1)[0];
    if (current) current.status = 'DONE';
    halted = false;
    consecutiveFails = 0;
    queueVersion++;
    persist();
    playItem(item);
  };

  /** Phat 1 bai ngay tu vi tri posMs (Nghe tiep). Khong dung toi hang doi dang co. */
  C.playFrom = function (videoId, title, channel, durationSec, posMs) {
    var item = new QueueItem({ videoId: videoId, title: title, channel: channel, durationSec: durationSec, addedBy: 'TV' });
    if (current) current.status = 'DONE';
    halted = false; consecutiveFails = 0; queueVersion++;
    persist();
    playItem(item, Math.max(0, posMs || 0));
  };

  C.skip = function () { halted = false; consecutiveFails = 0; startNext(); };

  C.pause = function () { userPaused = true; autoPaused = false; applyPause(); };
  C.resume = function () { userPaused = false; autoPaused = false; applyResume(); };
  C.restart = function () { P.seek(0); };

  C.setMaxHeight = function (h) {
    var v = h <= 360 ? 360 : h <= 480 ? 480 : h <= 720 ? 720 : 1080;
    if (v === S.maxHeight) return;
    S.maxHeight = v;
    P.setQuality(v);
    publish();
  };

  /** Tua: positionMs = vi tri tuyet doi, hoac deltaMs = tua tuong doi (am = lui). */
  C.seekTo = function (positionMs, deltaMs) {
    if (!current || (state !== 'PLAYING' && state !== 'PAUSED')) return;
    var dur = iframeDur;
    if (!dur || dur <= 0) dur = (current.durationSec || 0) * 1000;
    var target = Math.max(0, positionMs != null ? positionMs : iframePos + (deltaMs || 0));
    if (dur > 0) target = Math.min(target, Math.max(0, dur - 1500));
    P.seek(target);
    iframePos = target;
  };

  C.forceResume = function () {
    userPaused = false; autoPaused = false;
    if (state === 'PAUSED') applyResume();
    else if (state === 'PLAYING') P.resume();
  };
  C.tvBackground = function () { if (state === 'PLAYING') { autoPaused = true; applyPause(); } };
  C.tvForeground = function () { if (autoPaused && !userPaused) { autoPaused = false; applyResume(); } };

  /* ---------------------------------------------------------------- noi bo */
  function applyPause() {
    if (state === 'PLAYING') { P.pause(); state = 'PAUSED'; publish(); }
    else if (state === 'RESOLVING') publish();
  }
  function applyResume() {
    if (state === 'PAUSED') { P.resume(); state = 'PLAYING'; publish(); }
  }

  function publish() {
    seq++;
    var next = queue[0] || null;
    var label = next ? next.title + (next.addedBy ? ' · ' + next.addedBy : '') : null;
    ev.emit('ui', {
      seq: seq, state: state, nowTitle: current ? current.title : null, nextText: label,
      iframe: true, noCurrent: current == null, message: netWait ? 'net' : null
    });
  }
  C.publish = publish;

  function clearTimers() { clearTimeout(startTimer); clearTimeout(errTimer); startTimer = errTimer = null; }

  function startNext() {
    clearTimers();
    if (current) current.status = 'DONE';
    var next = null;
    if (queue.length) { next = queuePeek(); queue.splice(queue.indexOf(next), 1); shufflePick = null; }
    else next = seedNext();
    if (!next) {
      current = null; state = 'IDLE'; iframePos = 0; iframeDur = 0;
      P.stop();
      bump();
      return;
    }
    queueVersion++;
    persist();
    playItem(next);
  }

  function seedNext() {
    if (randOn) { if (seedPool.length < 4) randRefill(); if (!seedPool.length) return null; var rt = seedPool.shift(); randPlayed[rt.videoId] = 1; lastSeedId = rt.videoId; return rt; }
    if (!S.seedAutoplay) return null;
    if (!seedPool.length) { fillSeed(); return null; }
    var it = seedPool.shift();
    lastSeedId = it.videoId;
    return it;
  }

  function fillSeed() {
    if (seedFilling) return;
    seedFilling = true;
    loadSeed().then(function (got) { return got; }, function () { return []; }).then(function (got) {
      seedFilling = false;
      if (got.length) {
        seedPool = seedPool.concat(got);
        if (current == null && queue.length === 0) startNext();
      } else {
        setTimeout(function () { if (current == null && queue.length === 0) startNext(); }, 10000);
      }
    });
  }

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function loadSeed() {
    return K.loadLocalJson('data/seed.json').then(function (root) {
      var out = [];
      (root.videos || []).forEach(function (o) {
        if (K.ID_RE.test(o.videoId || '')) out.push(new QueueItem({ videoId: o.videoId, title: o.title || 'YouTube · ' + o.videoId, source: 'SEED' }));
      });
      var qs = shuffle((root.queries || []).slice()).slice(0, 2);
      var chain = Promise.resolve();
      qs.forEach(function (q) {
        chain = chain.then(function () {
          return K.SearchService.search(q, 0, false).then(function (r) {
            r.list.forEach(function (h) {
              if (h.kind === 'video' && h.durationSec >= 120 && h.durationSec <= 900 && h.videoId !== lastSeedId) {
                out.push(new QueueItem({ videoId: h.videoId, title: h.title, channel: h.channel, durationSec: h.durationSec, source: 'SEED' }));
              }
            });
          }, function () { });
        });
      });
      return chain.then(function () { return shuffle(out); });
    });
  }

  function playItem(item, startPos, opts) {
    clearTimers();
    if (!opts) item._retried = false;
    userPaused = false;                  // bam phat / chuyen bai moi = phat ngay, khong ke thua trang thai "Tam dung" cua bai truoc
    current = item;
    item.status = 'RESOLVING';
    state = 'RESOLVING';
    netWait = false;
    iframePos = 0; iframeDur = 0;
    if (lastItemId !== item.itemId) lastItemId = item.itemId;
    publish();
    P.load(item.videoId, item.itemId, Math.floor((startPos || 0) / 1000), opts);
    applyPlayerVolume();
    // 25 giay khong bat dau phat -> coi la loi (hoac cho mang)
    startTimer = setTimeout(function () {
      if (current && current.itemId === item.itemId && state === 'RESOLVING') {
        if (isOff()) waitNetwork(item);
        else failCurrent(item, 'PLAYBACK_FAILED');
      }
    }, 30000);
  }

  /** Dang mat mang? (navigator + NetWatch cua TV: Wi-Fi co nhung modem mat Internet cung tinh) */
  function isOff() {
    if (navigator.onLine === false) return true;
    try { return !!(window.NetWatch && window.NetWatch.isOffline()); } catch (e) { return false; }
  }
  C.isActive = function () { return !!current && state !== 'ERROR' && !halted; };

  function waitNetwork(item) {
    netWait = true; state = 'RESOLVING'; publish();
    clearTimeout(errTimer);
    (function poll() {
      errTimer = setTimeout(function () {
        if (!current || current.itemId !== item.itemId) return;
        if (isOff()) return poll();
        setTimeout(function () { if (current && current.itemId === item.itemId) playItem(item, iframePos > 3000 ? iframePos : 0); }, 1500);      // co mang lai: phat tiep dung cho dang do
      }, 3000);
    })();
  }

  function trackEnded() {
    consecutiveFails = 0;
    var cur = current;
    if (cur) {
      if (repeatMode === 1) {
        userPaused = false; autoPaused = false;
        playItem(cur);
        return;
      }
      if (repeatMode === 2) {
        queue.push(new QueueItem({ videoId: cur.videoId, title: cur.title, channel: cur.channel, durationSec: cur.durationSec, addedBy: cur.addedBy, source: cur.source }));
        queueVersion++;
        persist();
      }
    }
    startNext();
  }

  var NO_RETRY = { 100: 1, 101: 1, 150: 1, 152: 1, 153: 1 };      // bai bi go / chan nhung: thu lai vo ich
  function failCurrent(item, code, ytCode) {
    if (!current || current.itemId !== item.itemId) return;
    clearTimers();
    if (isOff() && !NO_RETRY[ytCode]) { waitNetwork(item); return; }      // mat mang: cho co mang roi phat tiep, KHONG bo qua bai
    if (!item._retried && !NO_RETRY[ytCode] && navigator.onLine !== false) {       // loi thoang qua (link het han, engine treo...): thu lai 1 lan, doi cach phat so voi lan truoc
      item._retried = true;
      var at = iframePos > 3000 ? iframePos : 0, viaIframe = P.mode !== 'iframe';
      try { K.direct.invalidate(item.videoId); } catch (e) { }
      playItem(item, at, { iframeOnly: viaIframe });
      return;
    }
    item.status = 'UNAVAILABLE';
    consecutiveFails++;
    errorSeq++; errCode = code; errMsg = item.title;
    P.stop();
    state = 'ERROR';
    if (consecutiveFails >= 5) { halted = true; publish(); return; }
    publish();
    errTimer = setTimeout(function () {
      if (current && current.itemId === item.itemId && state === 'ERROR' && !halted) startNext();
    }, 800);
  }

  /** Su kien tu trang phat: ready | ended | error | pos */
  C.iframeEvent = function (kind, key, a, b, st) {
    var item = current;
    if (!item || item.itemId !== key) return;
    if (kind === 'ready' || (kind === 'pos' && st === 1)) {
      if (state === 'RESOLVING') {
        clearTimers();
        item.status = 'PLAYING';
        consecutiveFails = 0;
        state = 'PLAYING';
        if (userPaused || autoPaused) { P.pause(); state = 'PAUSED'; }
        try { K.History.noteStart(item); } catch (e) { }      // Trang chu tu hoc: ghi nho bai dang nghe
        publish();
      }
    }
    if (kind === 'ended') trackEnded();
    else if (kind === 'error') failCurrent(item, 'UNAVAILABLE', a);
    else if (kind === 'pos') {
      iframePos = a; iframeDur = b;
      if (state === 'PLAYING' && a >= 3000) {            // bai nay da chay on dinh: lay san link bai ke tiep -> chuyen bai la phat ngay
        var nx = queuePeek() || (repeatMode === 2 ? null : seedPool[0]);
        if (nx && nx.videoId !== item.videoId && item._pfId !== nx.videoId) { item._pfId = nx.videoId; try { P.prefetch(nx.videoId); } catch (e) { } }
      }
      if (state === 'PLAYING') { try { if (!(item._pt >= 0)) K.History.noteStart(item); K.History.notePos(item, a, b); } catch (e) { } }
    }
  };

  /* ---------------------------------------------------------------- chup trang thai (JSON giong KaraokeServer) */
  C.snapshot = function () {
    var pg = C.progress();
    var ok = state === 'PLAYING' || state === 'PAUSED';
    return {
      version: 1,
      state: state,
      backend: K.player.mode || 'iframe',
      nowPlaying: current ? current.toJson() : null,
      positionMs: ok ? pg[0] : 0,
      durationMs: pg[1],
      queue: queue.map(function (q) { return q.toJson(); }),
      nextUp: queue[0] ? queue[0].toJson() : null,
      volume: volume,
      tvSearch: searchJson(),
      karaoke: karaoke,
      favVer: favVersion,
      queueVersion: queueVersion,
      fallbackHint: false,
      netWait: netWait,
      halted: halted,
      error: { seq: errorSeq, code: errCode, message: errMsg },
      lastChange: { by: lastActor, agoMs: Date.now() - lastActorAt },
      settings: { backend: String(K.player.mode || 'iframe').toUpperCase(), maxHeight: S.maxHeight, tickerMode: 'ALWAYS', seedAutoplay: S.seedAutoplay }
    };
  };

  function hitJson(h, queued) {
    return {
      videoId: h.videoId, title: h.title, channel: h.channel,
      thumbnailUrl: h.thumb ? h.thumb : K.thumb(h.videoId), durationSec: h.durationSec,
      kind: h.kind, count: h.count, alreadyQueued: !!queued[h.videoId]
    };
  }
  C.hitJson = hitJson;

  function searchJson() {
    var sv = searchState;
    var o = {
      version: sv.version, source: sv.source, query: sv.query, loading: sv.loading, page: sv.page,
      hasMore: sv.hasMore, title: K.SearchService.displayQuery(sv.query)
    };
    if (sv.source === 'tv' && !sv.loading) {
      var queued = {};
      queue.forEach(function (q) { queued[q.videoId] = 1; });
      o.results = sv.results.filter(function (h) { return h.kind !== 'channel'; }).slice(0, 400).map(function (h) { return hitJson(h, queued); });
    }
    return o;
  }

  /* ---------------------------------------------------------------- luu / khoi phuc hang doi */
  function persist() {
    if (!S.restoreQueue) return;
    var arr = [];
    if (current && current.source === 'USER') arr.push(current.toJson());
    queue.forEach(function (q) { arr.push(q.toJson()); });
    K.store.set('queue', arr);
  }

  /** Doi che do (MUSIC <-> STUBE) tai lai ca trang: nho bai dang hat + vi tri de lan vao lai tiep tuc dung bai do, khong sang bai moi. */
  C.saveResume = function () {
    if (!current) { K.store.remove('resume'); return; }
    persist();
    K.store.set('resume', { item: current.toJson(), pos: iframePos || 0, paused: !!userPaused, t: Date.now() });
  };
  function takeResume() {
    var r = K.store.get('resume', null);
    K.store.remove('resume');
    if (!r || !r.item || !K.ID_RE.test(r.item.videoId || '') || !r.t || Date.now() - r.t > 30 * 60 * 1000) return null;
    var o = r.item;
    var it = new QueueItem({ itemId: o.itemId, videoId: o.videoId, title: o.title, channel: o.channel, durationSec: o.durationSec,
      addedBy: o.addedBy, addedAt: o.addedAtEpochMs, source: o.source });
    if (queue.length && queue[0].itemId === it.itemId) queue.shift();        // bai dang hat da duoc luu o dau hang doi: bo ra de khong phat lai lan nua
    return { item: it, pos: Math.max(0, Number(r.pos) || 0), paused: !!r.paused };
  }

  function restore() {
    if (!S.restoreQueue) return;
    var arr = K.store.get('queue', []);
    queue = [];
    (arr || []).forEach(function (o) {
      if (o && K.ID_RE.test(o.videoId || '')) {
        queue.push(new QueueItem({
          itemId: o.itemId, videoId: o.videoId, title: o.title, channel: o.channel, durationSec: o.durationSec,
          addedBy: o.addedBy, addedAt: o.addedAtEpochMs, source: o.source
        }));
      }
    });
  }

  /* ---------------------------------------------------------------- khoi dong */
  C.start = function () {
    if (started) return;
    started = true;
    restore();
    var g = sysGet();
    if (g != null) volume = g; else volume = 100;
    P.onEvent = function (kind, key, a, b, st) { C.iframeEvent(kind, key, a, b, st); };
    try { if (window.NetWatch) window.NetWatch.hooks.busy = C.isActive; } catch (e) { }
    setInterval(function () { try { C.onSystemVolumeChanged(); } catch (e) { } }, 1000);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) C.tvBackground(); else C.tvForeground();
    });
    applyPlayerVolume();
    var rs = takeResume();
    if (rs) {
      playItem(rs.item, rs.pos > 3000 ? rs.pos : 0);                         // tiep tuc dung bai dang hat tai vi tri cu
      if (rs.paused) { userPaused = true; }
      queueVersion++; persist();
    } else startNext();
  };
})();
