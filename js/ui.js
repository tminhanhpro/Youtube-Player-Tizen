/* Giao dien TV (port tu MainActivity.kt): 3 cot [tim kiem + luoi ket qua] [hang doi] [dang phat]. */
(function () {
  'use strict';
  var K = window.K, C = K.ctl, S = K.settings, N = K.nav, P = K.player, I = K.icon;

  var U = K.ui = {};
  function $(id) { return document.getElementById(id); }
  function mk(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function navify(e, long) { e.setAttribute('data-nav', '1'); e.tabIndex = -1; if (long) e.setAttribute('data-long', '1'); return e; }
  function on(e, ev, fn) { e.addEventListener(ev, fn); return e; }
  var esc = K.esc;

  /* ---------------------------------------------------------------- trang thai */
  var cats = [], favs = [], favChans = [], favPls = [], favTab = 0, chFromFav = false;
  var favMode = false, favSearchQuery = '', selCat = -1, plReturn = null, startedSearch = false;
  var homeMode = false, homeQuery = '', favFromHome = false;
  var shownQuery = '', shownCount = 0, shownFirst = null;
  var cardViews = [];
  var lastUi = { state: 'IDLE' };
  var inSession = false, fullscreen = false, lastControlAt = Date.now();
  var savedFocus = null;
  var stack = [];
  var lastQueueSig = '', pendingQFocus = null, skipGridFocus = false;
  var moreView = null;
  var toastTimer = null, volTimer = null;
  var catDialog = null;
  var playerFail = false;

  /* ---------------------------------------------------------------- tien ich giao dien */
  function toast(msg) {
    var t = $('toast');
    t.textContent = msg; t.style.display = 'block';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.style.display = 'none'; }, 2200);
  }
  U.toast = toast;

  function showVolume(v) {
    $('volText').textContent = 'Âm lượng: ' + v + '%';
    $('volFill').style.width = v + '%';
    $('volBox').style.display = 'block';
    clearTimeout(volTimer);
    volTimer = setTimeout(function () { $('volBox').style.display = 'none'; }, 1800);
    setVolSlider(v);
  }
  /* ---- Thanh tien trinh chon duoc bang remote: trai/phai de tua, giu de tua nhanh ---- */
  var scrub = null, scrubTimer = null, seekRep = 0, lastSeekKeyAt = 0;
  function setSeekUi(pos, dur) {
    var pct = dur > 0 ? K.clamp(pos * 100 / dur, 0, 100) : 0;
    $('barFill').style.width = pct + '%';
    var s = $('seekSlider');
    if (s && s.offsetWidth) { var kn = s.querySelector('.sknob'); if (kn) kn.style.left = (12 + (s.offsetWidth - 24) * pct / 100) + 'px'; }
    $('timeL').textContent = K.mmss(pos);
  }
  function applyScrub() {
    clearTimeout(scrubTimer); scrubTimer = null;
    if (scrub == null) return;
    var t = scrub; scrub = null;
    C.seekTo(t, null);
  }
  function seekStep(rep) { return rep < 2 ? 10000 : rep < 6 ? 20000 : rep < 12 ? 40000 : 90000; }   // bam 1 lan = 10s, giu lau = nhay lon dan
  function seekKey(dir) {
    var pg = C.progress(), dur = pg[1];
    if (!(dur > 0) || (lastUi.state !== 'PLAYING' && lastUi.state !== 'PAUSED')) return;
    var now = Date.now();
    seekRep = (now - lastSeekKeyAt < 450) ? seekRep + 1 : 0;
    lastSeekKeyAt = now;
    var base = scrub != null ? scrub : pg[0];
    scrub = K.clamp(base + dir * seekStep(seekRep), 0, Math.max(0, dur - 1500));
    setSeekUi(scrub, dur);
    clearTimeout(scrubTimer); scrubTimer = setTimeout(applyScrub, 350);   // gom nhieu lan bam thanh 1 lenh tua
  }
  function setVolSlider(v) {
    var s = $('volSlider'); if (!s) return;
    s.querySelector('.vfill').style.width = v + '%';
    s.querySelector('.knob').style.left = (12 + (s.offsetWidth - 24) * v / 100) + 'px';
  }

  function sheet(content, opt) {
    opt = opt || {};
    var ov = mk('div', 'overlay' + (opt.drop ? ' drop' : ''));
    var sh = mk('div', 'sheet');
    sh.style.width = (opt.width || 560) + 'px';
    if (opt.drop) { sh.style.position = 'absolute'; sh.style.left = opt.drop.x + 'px'; sh.style.top = opt.drop.y + 'px'; }
    sh.appendChild(content);
    ov.appendChild(sh);
    $('modalRoot').appendChild(ov);
    var entry = { ov: ov, prev: document.activeElement, onClose: opt.onClose };
    stack.push(entry);
    N.scope = ov;
    var api = {
      el: sh, ov: ov,
      close: function () {
        var i = stack.indexOf(entry);
        if (i < 0) return;
        stack.splice(i, 1);
        if (ov.parentNode) ov.parentNode.removeChild(ov);
        N.scope = stack.length ? stack[stack.length - 1].ov : null;
        if (entry.onClose) entry.onClose();
        if (!stack.length || i === stack.length) {
          if (entry.prev && document.body.contains(entry.prev)) N.focus(entry.prev);
          else if (!stack.length) focusMain();
        }
      }
    };
    entry.api = api;
    if (opt.drop) ov._edge = function (dir) { if (dir === 'up') api.close(); };       // bang xo xuong (Danh Muc, Che do): bam LEN o dong tren cung = thoat ra, tro ve nut mo bang
    setTimeout(function () {
      var f = opt.focus ? (typeof opt.focus === 'string' ? sh.querySelector(opt.focus) : opt.focus) : null;
      if (f) N.focus(f); else { var it = N.items(); if (it.length) N.focus(it[0]); }
    }, 30);
    return api;
  }
  function closeAllSheets() { while (stack.length) stack[stack.length - 1].api.close(); }

  function sbtn(text, cls, fn, icon) {
    var b = navify(mk('div', 'sbtn' + (cls ? ' ' + cls : ''), (icon ? I(icon) : '') + '<span>' + esc(text) + '</span>'));
    on(b, 'click', fn);
    return b;
  }

  function focusMain() {
    if (cardViews.length && !fullscreen) N.focus(cardViews[0]);
    else { var f = $('searchEt'); if (f) N.focus($('btnFav')); }
  }

  /* ---------------------------------------------------------------- khung tren / thanh tim kiem / hang doi / dang phat */
  function buildStatic() {
    var tb = $('topbar');
    tb.innerHTML = '';
    var logo = navify(mk('div', 'logo', '<img src="' + ((K.BRAND && K.BRAND.logo) || 'img/logo.png') + '" alt="">')); logo.id = 'btnLogo';
    on(logo, 'click', goHomeScreen);
    tb.appendChild(logo);
    tb.appendChild(mk('div', 'title-col', '<img class="appname" src="' + ((K.BRAND && K.BRAND.name) || 'img/name.png') + '" alt="SPLAYER">'));
    var brEl = mk('div'); brEl.id = 'barRow'; tb.appendChild(brEl);      // thanh tim kiem (ban phim ... Karaoke) nam tren cung, giua tieu de va chip mang
    tb.appendChild(mk('div', 'chip-net', I('wifi') + '<span id="netText"></span>'));
    var pfb = navify(mk('div', 'pfbtn', '')); pfb.id = 'btnProfile'; on(pfb, 'click', showProfileMenu); tb.appendChild(pfb);    // nut Profile nam ngay ben phai nut wifi
    updateProfileBtn();
    tb.appendChild(mk('div', '', '')).id = 'clock';

    /* hang nut tron nam ngay duoi o tim kiem, luon hien o moi trang; ben phai la thanh loc (chi hien khi dang xem ket qua tim kiem) */
    var cr = $('circRow'); cr.innerHTML = '';
    function cbtn(id, icon, bg, fn, extra) {
      var b = navify(mk('div', 'circle-btn', (icon ? I(icon) : '') + (extra || ''))); b.id = id;
      if (bg) b.style.background = bg;
      on(b, 'click', fn); cr.appendChild(b); return b;
    }
    cbtn('btnHome', 'home', '#3949AB', goHomeScreen);
    cbtn('btnFav', 'heart', null, showFavorites);
    cbtn('btnQ', 'queue', '#6A1B9A', toggleQueuePanel);
    cbtn('btnPlayed1', 'history', '#EF6C00', showPlayed);                                                             // ban sao nut Da phat
    cbtn('btnFs1', null, '#00695C', cycleFsSec, '<span class="fsn"></span><span class="fsu"></span>').classList.add('fsb');  // ban sao nut so giay tu phong lon
    cbtn('btnKara1', null, '#8E24AA', toggleKaraokeFromTv, '<span class="kico"></span>').classList.add('kbtn');                                  // Karaoke: bat/tat tu them chu karaoke khi tim
    cbtn('btnRnd1', 'dice', '#00ACC1', playRandom).classList.add('rndbtn');                                          // Phat ngau nhien vo han (giong STUBE Old)
    cbtn('btnOff', 'power', '#455A64', screenOff);
    var fb2 = mk('div'); fb2.id = 'fltBar'; cr.appendChild(fb2);

    /* 3 tab cua trang Yeu thich */
    var ft = $('favTabs'); ft.innerHTML = '';
    [0, 1, 2].forEach(function (ti) {
      var tbn = navify(mk('div', 'ftab nav')); tbn.id = 'favTab' + ti; tbn.setAttribute('data-nav-up', 'btnFav');
      on(tbn, 'click', function () { favTab = ti; renderFavs(0, true); });
      ft.appendChild(tbn);
    });

    /* thanh Backup / Khoi phuc o cuoi trang Yeu thich */
    var fb = $('favBar'); fb.innerHTML = '';
    var bcb = navify(mk('div', 'fbtn bc nav', 'Backup Center')); bcb.id = 'btnFavCenter'; on(bcb, 'click', openBackupCenter);
    var bkb = navify(mk('div', 'fbtn bk nav', 'Sao lưu')); bkb.id = 'btnFavBackup'; on(bkb, 'click', backupFavs);
    var rsb = navify(mk('div', 'fbtn rs nav', 'Khôi phục')); rsb.id = 'btnFavRestore'; on(rsb, 'click', restoreFavs);
    var plb = navify(mk('div', 'fbtn pl nav', 'Dán link playlist')); plb.id = 'btnFavPlLink'; on(plb, 'click', openPlLinkDialog);
    var fbr = mk('div', '', ''); fbr.id = 'favBtns';                 // 4 nut nam tren CUNG 1 HANG NGANG (khong xuong dong du man hinh hep)
    fbr.appendChild(bcb); fbr.appendChild(bkb); fbr.appendChild(rsb); fbr.appendChild(plb);
    fb.appendChild(fbr); fb.appendChild(mk('div', '', '')).id = 'favInfo';

    /* hang tim kiem */
    var br = $('barRow'); br.innerHTML = '';
    var mic = navify(mk('div', 'mic-btn kb-btn', I('keyboard'))); mic.id = 'btnKb'; on(mic, 'click', openPicker);
    br.appendChild(mic);
    var sf = mk('div', ''); sf.id = 'searchField';
    sf.innerHTML = I('search');
    var inp = mk('input'); inp.id = 'searchEt'; inp.type = 'text'; inp.maxLength = 200;
    inp.placeholder = 'Tên bài hát, ca sĩ hoặc link';
    navify(inp);
    on(inp, 'focus', function () { sf.classList.add('focus'); if (sugQuiet) return; sugTyped = false; showSug(); });   // chi can di chuyen toi o tim kiem la bang chu de hien, khong can bam OK
    on(inp, 'blur', function () { sf.classList.remove('focus'); sugCheckHide(); });
    on(inp, 'input', function () { sugTyped = true; showSug(); });
    on(inp, 'keydown', function (e) {       // BAM XUONG tu o tim kiem (ban phim da dong) -> vao thang danh sach goi y, khong nhay xuong the loai
      if (e.keyCode === 40 && inp.readOnly && sugVisible()) {
        var f = sugBox.querySelector(kbOn ? '.kbchip' : (topicsShown() ? '.tpchip' : '.sugrow')) || sugBox.querySelector('.sugrow');
        if (f) { e.preventDefault(); e.stopPropagation(); N.focus(f); }
      }
    });
    on(inp, 'submit-input', function () { doTvSearch(inp.value); inp.blur(); });
    sf.appendChild(inp);
    var clr = navify(mk('div', 'pill clear', 'XOÁ')); on(clr, 'click', function () { inp.value = ''; N.focus(inp); });
    sf.appendChild(clr);
    var go = navify(mk('div', 'pill', 'TÌM')); on(go, 'click', function () { doTvSearch(inp.value); });
    sf.appendChild(go);
    var cb = navify(mk('div', 'pill cat', I('folder') + '<span class="lbl">Danh Mục</span>' + I('chevron', 'chev'))); cb.id = 'btnCat';
    on(cb, 'click', showCatMenu);
    sf.appendChild(cb);
    br.appendChild(sf);
    var kb = navify(mk('div', 'karaoke modebtn', I('mode') + '<span class="lbl">Chế độ</span>' + I('chevron', 'chev'))); kb.id = 'btnMode';
    on(kb, 'click', showModeMenu);
    br.appendChild(kb);

    /* hang doi */
    var q = $('queuePanel');
    q.innerHTML = '<div class="qhead"><div class="t">HÀNG ĐỢI TIẾP THEO</div><div class="cnt" id="queueCount">0 bài</div></div>' +
      '<div id="queueScroll" class="scroll"><div id="queueBox"></div></div>' +
      '<div class="qfoot"><div class="tot" id="queueTotal"></div></div>';
    var clrQ = navify(mk('div', 'paste clr', 'Xoá hết')); clrQ.id = 'btnClearQ'; on(clrQ, 'click', clearQueueAll);
    q.querySelector('.qfoot').appendChild(clrQ);
    var saveQ = navify(mk('div', 'paste save', 'Lưu')); saveQ.id = 'btnSaveQ'; on(saveQ, 'click', saveQueueList);
    q.querySelector('.qfoot').appendChild(saveQ);
    var paste = navify(mk('div', 'paste', 'Dán Link')); paste.id = 'btnPaste'; on(paste, 'click', showPasteLink);
    q.querySelector('.qfoot').appendChild(paste);

    /* dang phat */
    var np = $('nowPanel');
    np.innerHTML = '<div class="nhead">' + I('dot') + '<div class="t">ĐANG PHÁT</div><div class="spacer"></div>' + I('eq', 'eq') + '</div>' +
      '<div id="slot"></div><div id="nowTitle">Chưa có bài hát</div><div id="nowSub"></div>' +
      '<div class="prog"><span class="tm" id="timeL">00:00</span><div id="seekSlider" data-nav="1" tabindex="-1"><div class="strack"><div class="fill" id="barFill"></div></div><div class="sknob"></div></div><span class="tm" id="timeR">00:00</span></div>';
    var ss = $('seekSlider');
    on(ss, 'keydown', function (e) {
      if (e.keyCode === 37 || e.keyCode === 39) { e.stopPropagation(); e.preventDefault(); seekKey(e.keyCode === 39 ? 1 : -1); }
      else if (e.keyCode === 13) { e.stopPropagation(); e.preventDefault(); applyScrub(); }
    });
    on(ss, 'blur', applyScrub);
    on(ss, 'click', function (e) {
      var r = ss.getBoundingClientRect(), dur = C.progress()[1];
      if (e.clientX && dur > 0) { scrub = K.clamp((e.clientX - r.left) / r.width * dur, 0, Math.max(0, dur - 1500)); setSeekUi(scrub, dur); applyScrub(); }
    });
    var ctr = mk('div', 'ctr'), ctr2 = mk('div', 'ctr'), rowTgt = ctr;
    function tbtn(icon, cls, fn, extra) {
      var b = navify(mk('div', 'tbtn ' + (cls || ''), I(icon) + (extra || ''))); on(b, 'click', fn); rowTgt.appendChild(b); return b;
    }
    tbtn('rew', '', function () { C.seekTo(null, -10000); }, '<span class="s10">10</span>');
    var pp = tbtn('pause', 'red', function () { if (lastUi.state === 'PAUSED') C.resume(); else C.pause(); }); pp.id = 'btnPlay';
    tbtn('next', '', function () { C.skip(); });
    tbtn('ff', '', function () { C.seekTo(null, 10000); }, '<span class="s10">10</span>');
    rowTgt = ctr2;   // hang duoi: Yeu thich | Hat lai | Lap lai
    var nf = tbtn('heart', 'fav-off', function () {
      var c = C.currentItem();
      if (!c) { toast('Chưa có bài đang phát'); return; }
      if (isFav(c.videoId)) { askRemoveFav(c, true); return; }
      skipGridFocus = true;
      try { addFav(c); } finally { skipGridFocus = false; }
      renderNowFav();
    }); nf.id = 'btnNowFav';
    tbtn('replay', '', function () { C.restart(); toast('Phát lại từ đầu'); });
    var sh = tbtn('shuffle', 'rep-off', function () {
      var on_ = C.toggleShuffle();
      toast(on_ ? 'Phát NGẪU NHIÊN trong hàng đợi: BẬT' : 'Phát ngẫu nhiên: TẮT (phát theo thứ tự)');
    }); sh.id = 'btnShuffle';
    var rp = tbtn('repeat', 'rep-off', function () {
      var m = C.cycleRepeat();
      toast(m === 1 ? 'Lặp lại: 1 BÀI' : m === 2 ? 'Lặp lại: CẢ HÀNG ĐỢI' : 'Lặp lại: TẮT');
    }); rp.id = 'btnRepeat';
    tbtn('note', 'wide', function () {
      var c = C.currentItem();
      if (!c) { toast('Chưa có bài đang phát'); return; }
      showRelated({ videoId: c.videoId, title: c.title, channel: c.channel });
    }, '<span>Bài giống</span>').id = 'btnSimilar';
    np.appendChild(ctr);
    np.appendChild(ctr2);

    var vr = mk('div', 'volrow');
    function vbtn(up) {
      var b = navify(mk('div', 'vbtn', I(up ? 'vup' : 'vdown')));
      on(b, 'click', function () { C.changeVolume(up ? 5 : -5); });
      return b;
    }
    vr.appendChild(vbtn(false));
    var vs = navify(mk('div', '', '<div class="track"><div class="vfill"></div></div><div class="knob"></div>')); vs.id = 'volSlider';
    on(vs, 'keydown', function (e) {
      if (e.keyCode === 37 || e.keyCode === 39) { e.stopPropagation(); e.preventDefault(); C.changeVolume(e.keyCode === 39 ? 5 : -5); }
    });
    on(vs, 'click', function (e) {
      var r = vs.getBoundingClientRect();
      if (e.clientX) C.setVolumeAbs(((e.clientX - r.left) / r.width) * 100);
    });
    vr.appendChild(vs);
    vr.appendChild(vbtn(true));
    np.appendChild(vr);

    /* Hang nut 1 (to hon): Trang chu | Yeu thich | Da phat | An/hien hang cho | So giay tu phong lon | Tat man hinh.
       Trang chu / Yeu thich / hang cho / tat man hinh la ban sao cua hang nut duoi o tim kiem (cung chuc nang). */
    var br1 = mk('div', 'brow'); br1.id = 'btnRow1';
    function bbtn(row, id, icon, bg, fn, extra, cls) {
      var b = navify(mk('div', 'circle-btn big' + (cls ? ' ' + cls : ''), (icon ? I(icon) : '') + (extra || ''))); b.id = id;
      if (bg) b.style.background = bg;
      on(b, 'click', fn); row.appendChild(b); return b;
    }
    bbtn(br1, 'btnHome2', 'home', '#3949AB', goHomeScreen);
    bbtn(br1, 'btnFav2', 'heart', null, showFavorites);
    bbtn(br1, 'btnPlayed', 'history', '#EF6C00', showPlayed);
    bbtn(br1, 'btnQ2', 'queue', '#6A1B9A', toggleQueuePanel);
    bbtn(br1, 'btnFs', null, '#00695C', cycleFsSec, '<span class="fsn"></span><span class="fsu"></span>', 'fsb');
    bbtn(br1, 'btnOff2', 'power', '#455A64', screenOff);
    np.appendChild(br1);
    renderFsBtn();

    /* Hang nut 2: Nhac trong may | Tai xuong | QR | Cai dat | Giao dien (truoc day o thanh tren cung) */
    var br2 = mk('div', 'brow'); br2.id = 'btnRow2';
    bbtn(br2, 'btnKara2', null, '#8E24AA', toggleKaraokeFromTv, '<span class="kico"></span>', 'kbtn');
    bbtn(br2, 'btnRnd2', 'dice', '#00ACC1', playRandom, '', 'rndbtn');
    bbtn(br2, 'btnLocal', 'folder', '#2E7D32', showLocal);
    bbtn(br2, 'btnDl', 'download', '#00897B', showDownloads, '<span class="badge" id="dlBadge" hidden>0</span>');
    bbtn(br2, 'btnQr', 'qr', '#0277BD', showQr, '', 'sqb');
    bbtn(br2, 'btnGear', 'gear', '#6D4C41', showSettings, '', 'sqb');
    bbtn(br2, 'btnTheme', 'contrast', '#AD1457', toggleTheme, '', 'sqb');
    np.appendChild(br2);
    np.appendChild(mk('div', '')).id = 'qualText';

    /* khung video */
    var vb = $('videoBox');
    vb.innerHTML = '<div id="vidIdle"></div><div id="resTag" class="vtag"></div><div id="nowBadge" class="vtag">ĐANG PHÁT</div><div id="countdown"></div>';
    var fs = navify(mk('div', '', I('fullscreen'))); fs.id = 'fsBtn';
    on(fs, 'click', function () { lastControlAt = Date.now(); enterFullscreen(); });
    vb.appendChild(fs);
    P.init(vb);
    updateFavBtn();
  }

  /* ---------------------------------------------------------------- khung video nho <-> toan man hinh */
  function stageScale() {
    var st = $('stage'); var r = st.getBoundingClientRect();
    return { s: r.width / 1920 || 1, x: r.left, y: r.top };
  }
  function applyVideoBox() {
    var vb = $('videoBox');
    var l = 0, t = 0, w = 1920, h = 1080;
    if (!fullscreen) {
      var slot = $('slot'), r = slot.getBoundingClientRect(), sc = stageScale();
      if (r.width < 2) return;
      l = (r.left - sc.x) / sc.s; t = (r.top - sc.y) / sc.s; w = r.width / sc.s; h = r.height / sc.s;
    }
    var key = [l, t, w, h].map(function (v) { return Math.round(v); }).join(',');
    if (vb._key === key) return;
    vb._key = key;
    vb.style.left = l + 'px'; vb.style.top = t + 'px'; vb.style.width = w + 'px'; vb.style.height = h + 'px';
    setTimeout(function () { P.relayout(); }, 30);
  }
  function enterFullscreen() {
    if (fullscreen) return;
    if (lastUi.state !== 'PLAYING' && lastUi.state !== 'PAUSED') return;
    fullscreen = true;
    $('countdown').style.display = 'none';
    savedFocus = document.activeElement;
    $('dash').classList.add('hidden');
    $('videoBox').classList.add('full');
    try { document.activeElement.blur(); } catch (e) { }
    applyVideoBox();
  }
  function exitFullscreen() {
    if (!fullscreen) return;
    fullscreen = false;
    lastControlAt = Date.now();
    $('dash').classList.remove('hidden');
    $('videoBox').classList.remove('full');
    applyVideoBox();
    var t = savedFocus && document.body.contains(savedFocus) ? savedFocus : (cardViews[0] || $('fsBtn'));
    setTimeout(function () { N.focus(t); }, 20);
  }
  U.fullscreen = function () { return fullscreen; };
  U.exitFullscreen = exitFullscreen;
  U.anyKey = function () {
    lastControlAt = Date.now();
    var c = $('countdown'); if (c.style.display !== 'none') c.style.display = 'none';
  };

  function autoFullscreenCheck() {
    var fsSec = S.fullscreenSec;
    var eligible = fsSec > 0 && !fullscreen && lastUi.state === 'PLAYING' && stack.length === 0 && !screenIsOff && document.activeElement !== $('searchEt');
    var cd = $('countdown');
    if (!eligible) { if (cd.style.display !== 'none') cd.style.display = 'none'; return; }
    var remain = fsSec * 1000 - (Date.now() - lastControlAt);
    if (remain < -300) { cd.style.display = 'none'; enterFullscreen(); }
    else if (remain <= 5000) {
      var n = Math.max(0, Math.floor((remain + 999) / 1000));
      if (cd.textContent !== String(n)) cd.textContent = n;
      cd.style.display = 'block';
    } else if (cd.style.display !== 'none') cd.style.display = 'none';
  }

  /* ---------------------------------------------------------------- hien trang thai phat */
  function renderUi(u) {
    lastUi = u;
    var playing = u.state === 'PLAYING' || u.state === 'PAUSED';
    if (playing) inSession = true; else if (u.state === 'IDLE' || u.state === 'ERROR') inSession = false;
    var msg = null;
    if (u.message === 'net') msg = 'Mất kết nối mạng, đang thử lại…';
    else if (playerFail && !playing) msg = 'Không tải được trang phát YouTube.\nKiểm tra mạng hoặc Cài đặt → Trang phát.';
    else if (u.state === 'ERROR') { msg = 'Không phát được bài này, đang chuyển bài…'; try { var dg = K.player.diag(); if (dg) msg += '\n' + dg; } catch (e) { } }
    else if (u.state === 'IDLE') msg = '';                                  // nen cho mac dinh (hinh wallpaper), khong de chu de len logo
    else if (u.state === 'RESOLVING' && !inSession) msg = 'Đang tải bài hát…';
    var idle = $('vidIdle');
    idle.textContent = msg || '';
    if (msg || (u.state !== 'PLAYING' && u.state !== 'PAUSED')) idle.classList.add('show'); else idle.classList.remove('show');   // chua phat / dang chuyen bai: hien wallpaper thay man hinh den
    $('nowBadge').textContent = u.state === 'PAUSED' ? 'ĐANG TẠM DỪNG' : 'ĐANG PHÁT';
    var pb = $('btnPlay');
    pb.innerHTML = I(u.state === 'PAUSED' ? 'play' : 'pause');
    $('nowTitle').textContent = u.nowTitle || 'Chưa có bài hát';
    var cur = C.currentItem();
    $('nowSub').textContent = cur ? cur.channel : '';
    renderNowFav();
    if (u.state === 'IDLE') exitFullscreen();
    refreshQueue();
  }
  U.onPlayerState = function (st) {
    playerFail = st === 'fail';
    if (playerFail) toast('Không tải được trang phát YouTube');
    renderUi(lastUi);
  };

  function renderNowFav() {
    var b = $('btnNowFav'); if (!b) return;
    var c = C.currentItem();
    b.className = 'tbtn nav ' + (c && isFav(c.videoId) ? 'fav-on' : 'fav-off');
  }
  function renderRepeat(m) {
    var b = $('btnRepeat');
    b.innerHTML = I(m === 1 ? 'repeat1' : 'repeat');
    b.className = 'tbtn nav ' + (m === 0 ? 'rep-off' : 'rep-on');
  }
  function renderShuffle(on_) {
    var l = document.querySelectorAll('#btnShuffle, .shbtn');   // nut o bang Dang phat + nut trong bang vong tron
    for (var i = 0; i < l.length; i++) {
      if (l[i].id === 'btnShuffle') l[i].className = 'tbtn nav ' + (on_ ? 'rep-on' : 'rep-off');
      else l[i].classList.toggle('kon', !!on_);
    }
  }
  function renderKaraokeBtn(on_) {
    var l = document.querySelectorAll('.kbtn');          // cac nut Karaoke (hang tren, hang duoi, bang vong tron): sang do khi dang BAT
    for (var i = 0; i < l.length; i++) l[i].classList.toggle('kon', !!on_);
  }

  /* ---------------------------------------------------------------- hang doi */
  function refreshQueue() {
    var items = C.queueItems();
    var sig = items.map(function (i) { return i.itemId + i.title + (isFav(i.videoId) ? '*' : ''); }).join('|');
    $('queueCount').textContent = items.length + ' bài';
    var totalSec = items.reduce(function (a, b) { return a + b.durationSec; }, 0), m = Math.floor(totalSec / 60);
    $('queueTotal').textContent = !items.length ? 'Hàng đợi trống' : totalSec <= 0 ? 'Tổng thời gian: —' :
      m < 60 ? 'Tổng thời gian: ' + Math.max(1, m) + ' phút' : 'Tổng thời gian: ' + Math.floor(m / 60) + ' giờ ' + (m % 60) + ' phút';
    if (sig === lastQueueSig) return;
    lastQueueSig = sig;
    var box = $('queueBox');
    var fa = document.activeElement, fItem = null, fBtn = 0;
    if (fa && box.contains(fa)) { fItem = fa.getAttribute('data-item'); fBtn = parseInt(fa.getAttribute('data-b') || '0', 10); }
    var want = pendingQFocus; pendingQFocus = null;
    box.innerHTML = '';
    if (!items.length) {
      box.appendChild(mk('div', 'qempty', 'Chưa có bài nào chờ.<br>Chọn bài ở bên trái, dán link hoặc dùng điện thoại để thêm.'));
      if (fItem) N.focus($('btnPaste'));
      return;
    }
    var focusEl = null;
    items.forEach(function (qi, i) {
      var row = mk('div', 'qrow');
      row.appendChild(mk('div', 'num', String(i + 1)));
      row.appendChild(mk('div', 'qth', '<img src="' + K.thumb(qi.videoId) + '" alt="">'));
      var info = mk('div', 'qinfo');
      info.appendChild(mk('div', 'qt', esc(qi.title)));
      info.appendChild(mk('div', 'qs', esc((qi.addedBy ? 'Yêu cầu từ: ' + qi.addedBy : 'Tự động đề xuất') + (qi.durationSec > 0 ? ' · ' + K.mmss(qi.durationSec * 1000) : ''))));
      var bt = mk('div', 'qbtns');
      var defs = [
        ['play', true, true, function () { try { C.playNow(qi.itemId); } catch (e) { toast('Bài này không còn trong hàng đợi'); } }, false, true],
        ['heart', false, true, function () {
          if (isFav(qi.videoId)) { askRemoveFav(qi, true, { id: qi.itemId, b: 1 }); return; }
          pendingQFocus = { id: qi.itemId, b: 1 }; skipGridFocus = true; try { addFav(qi); } finally { skipGridFocus = false; }
        }, isFav(qi.videoId)],
        ['up', false, i > 0, function () { pendingQFocus = { id: qi.itemId, b: 2 }; try { C.reorder(qi.itemId, i - 1); } catch (e) { pendingQFocus = null; } }],
        ['down', false, i < items.length - 1, function () { pendingQFocus = { id: qi.itemId, b: 3 }; try { C.reorder(qi.itemId, i + 1); } catch (e) { pendingQFocus = null; } }]
      ];
      if (i >= 2) defs.push(['top', false, true, function () {                 // tu hang so 3 tro xuong: day bai len dau hang doi (bai se phat tiep theo)
        pendingQFocus = { id: qi.itemId, b: 0 };
        try { C.prioritize(qi.itemId); toast('Đã đưa lên đầu hàng đợi'); } catch (e) { pendingQFocus = null; }
      }]);
      defs.push(['trash', false, true, function () { removeQueueItem(qi); }, false, true]);
      if (defs.length > 5) bt.className += ' q6';
      defs.forEach(function (d, k) {
        var b = navify(mk('div', 'qbtn' + (d[1] ? ' red' : '') + (d[4] ? ' fav' : '') + (d[2] ? '' : ' off'), I(d[0])), !!d[5]);   // Phat / Xoa: giu OK = "Dung goi y bai kieu nay"
        if (d[5]) on(b, 'longpress', function () { askDislike(qi); });
        b.setAttribute('data-item', qi.itemId); b.setAttribute('data-b', k); b.setAttribute('data-qi', '1');
        if (!d[2]) b.setAttribute('data-off', '1');
        on(b, 'click', function () { if (d[2]) d[3](); });
        bt.appendChild(b);
        if (want && want.id === qi.itemId && want.b === k) focusEl = b;
        else if (!want && fItem === qi.itemId && fBtn === k) focusEl = b;
      });
      info.appendChild(bt);
      row.appendChild(info);
      box.appendChild(row);
    });
    if (!focusEl && fItem) {
      var btns = box.querySelectorAll('.qbtn:not(.off)');
      focusEl = btns[Math.min(btns.length - 1, Math.max(0, parseInt(fBtn, 10)))] || null;
    }
    if (focusEl) N.focus(focusEl);
  }
  function removeQueueItem(qi) {
    try { C.remove(qi.itemId); toast('Đã xoá khỏi hàng đợi'); } catch (e) { }
  }

  /* ---------------------------------------------------------------- the bai / luoi ket qua */
  /* Hang cho dang an (nut btnQ) -> luoi ket qua rong ra them 1 the moi hang. Khong luu: mo app luon hien hang cho. */
  var queueHidden = false, holdFocus = false;
  function cols() { return S.gridCols + (queueHidden ? 1 : 0); }
  function cardW() {
    var n = cols(), cw = $('gridScroll').clientWidth - 8;
    return Math.floor((cw - 14 * (n - 1) - (n >= 3 ? 0 : 8)) / n);
  }
  function isFavChan(id) { return favChans.some(function (f) { return f.videoId === id; }); }
  function isFav(id) { return favs.some(function (f) { return f.videoId === id; }); }

  function avatarEl(h, size) {
    var a = mk('div', 'av');
    a.style.width = a.style.height = size + 'px'; a.style.lineHeight = size + 'px'; a.style.fontSize = Math.round(size * 0.5) + 'px';
    var letter = esc((h.channel || h.title || '?').replace(/^[^A-Za-z0-9À-ỹ]+/, '').charAt(0).toUpperCase() || '?');
    a.innerHTML = '<span>' + letter + '</span>' + (h.avatar ? '<img src="' + esc(h.avatar) + '" alt="">' : '');
    return a;
  }
  function metaLine(h) {
    var p = [];
    if (h.views) p.push(h.views);
    if (h.ago) p.push(h.ago);
    return p.join(' · ');
  }
  function chanLine(h) { return esc(h.channel) + (h.verified ? ' <span class="vf">' + I('check') + '</span>' : ''); }

  function makeCard(h, idx, cw, big) {
    var compact = homeMode && cols() <= 2 && !big;      // Trang chu: the nho (anh ben trai, chu ben phai) de thay nhieu muc hon; big = muc Goi y cho ban: the to nhu ket qua tim kiem
    var horiz = cols() === 1 || compact, isPl = h.kind === 'playlist', isCh = h.kind === 'channel';
    var c = navify(mk('div', 'card' + (horiz ? ' horiz' : '') + (compact ? ' comp' : '') + (isCh ? ' chan' : '')), true);
    c.style.width = cw + 'px';
    if (idx < cols() && !homeMode && !qbarOn() && !(sugEl() && sugEl().style.display === 'block')) c.setAttribute('data-nav-up', favMode ? 'favTab' + favTab : (fltShown ? 'flt0' : 'btnHome'));   // hang dau bam LEN -> tab Yeu thich / nut Danh Muc
    c._hit = h; c._idx = idx;
    var th;
    if (isCh) {
      var sz = horiz ? 150 : Math.min(150, cw - 40);
      th = mk('div', 'chth'); th.style.width = th.style.height = sz + 'px';
      th.appendChild(avatarEl(h, sz));
      c.appendChild(mk('div', 'heart' + (isFavChan(h.videoId) ? ' on' : ''), I('heart')));
      if (horiz) th.style.margin = '0 105px 0 105px';
    } else {
      var tw = horiz ? (compact ? 160 : 330) : cw - 16 - 4;
      th = mk('div', 'th'); th.style.width = tw + 'px'; th.style.height = Math.round(tw * 9 / 16) + 'px';
      th.innerHTML = '<img src="' + esc(h.thumb ? h.thumb : K.thumb(h.videoId)) + '" alt="">';
      if (h.live) th.appendChild(mk('div', 'dur live', 'TRỰC TIẾP'));
      else if (h.durationSec > 0 || isPl) th.appendChild(mk('div', 'dur', isPl ? (h.count > 0 ? '☰ ' + h.count + ' video' : '☰ Playlist') : K.mmss(h.durationSec * 1000)));
      th.appendChild(mk('div', 'heart' + (isPl ? ' pl' : '') + ((isPl ? isFavPlYt(h.videoId) : isFav(h.videoId)) ? ' on' : ''), I('heart')));
      if (isPl) th.appendChild(mk('div', 'pl-tag', 'DANH SÁCH PHÁT'));
    }
    c.appendChild(th);
    var body;
    if (horiz) {
      body = mk('div', 'tcol');
      body.appendChild(mk('div', 'ctitle', esc(h.title)));
      if (isCh) {
        body.appendChild(mk('div', 'cmeta', esc(h.channel) + (h.views ? ' · ' + esc(h.views) : '')));
        if (h.desc) body.appendChild(mk('div', 'cdesc', esc(h.desc)));
      } else {
        var ml = metaLine(h);
        if (compact) {
          if (h.channel) body.appendChild(mk('div', 'cch', chanLine(h)));
          if (ml) body.appendChild(mk('div', 'cmeta', esc(ml)));
        } else {
          if (ml) body.appendChild(mk('div', 'cmeta', esc(ml)));
        }
        if (!compact && (!isPl || h.channel)) {
          var cr = mk('div', 'crow');
          if (!isPl) cr.appendChild(avatarEl(h, 32));
          cr.appendChild(mk('div', 'cch', chanLine(h)));
          body.appendChild(cr);
        }
        if (!compact && h.desc) body.appendChild(mk('div', 'cdesc', esc(h.desc)));
        if (!compact && h.badges && h.badges.length) {
          var bd = mk('div', 'cbadges');
          h.badges.forEach(function (b) { bd.appendChild(mk('span', 'cb', esc(b))); });
          body.appendChild(bd);
        }
      }
      c.appendChild(body);
    } else {
      if (isCh) {
        c.appendChild(mk('div', 'ctitle ctr', esc(h.title)));
        c.appendChild(mk('div', 'cch ctr', esc(h.channel)));
      } else {
        body = mk('div', 'gbody');
        if (!isPl) body.appendChild(avatarEl(h, 40));
        var tc = mk('div', 'gtxt');
        tc.appendChild(mk('div', 'ctitle', esc(h.title)));
        tc.appendChild(mk('div', 'cch', chanLine(h)));
        var ml2 = metaLine(h);
        if (ml2) tc.appendChild(mk('div', 'cch', esc(ml2)));
        body.appendChild(tc);
        c.appendChild(body);
      }
    }
    on(c, 'click', function () { if (h.resumeMs != null) resumePlay(h); else if (isPl) openPlaylist(h); else if (isCh) openChannel(h); else addHit(h, false); });
    on(c, 'longpress', function () { if (isPl) showPlaylistMenu(h); else if (isCh) showChanMenu(h); else showCardMenu(h); });
    on(c, 'focus', function () {
      var total = C.search().results.length;
      if (!favMode && !homeMode && idx < 1000 && idx >= total - 4) C.tvLoadMore();
      if (c._sec) sugNearEnd(c);
    });
    return c;
  }

  function buildRows(list, from) {
    var g = $('grid'), n = cols(), cw = cardW();
    var startRow = Math.floor(from / n);
    while (g.children.length > startRow) g.removeChild(g.lastChild);
    cardViews.length = Math.min(cardViews.length, startRow * n);
    for (var i = startRow * n; i < list.length; i += n) {
      var row = mk('div', 'grow');
      for (var k = 0; k < n; k++) {
        if (i + k < list.length) { var cv = makeCard(list[i + k], i + k, cw); row.appendChild(cv); cardViews.push(cv); }
      }
      g.appendChild(row);
    }
  }

  function resetGrid() {
    $('grid').innerHTML = ''; cardViews = []; moreView = null; sugKey = null;
    shownQuery = ''; shownCount = 0; shownFirst = null;
  }

  function renderSearch(sv) {
    if (homeMode) {
      if (sv.source !== 'remote' && sv.query === homeQuery) return;     // Trang chu dang hien: bo qua cap nhat cu
      leaveHomeMode();
    }
    if (favMode) {
      if (sv.query === favSearchQuery) return;
      leaveFavMode();
    }
    updateQbar();                                                   // ket qua tim kiem: hang Mix + Tim nhanh nam tren cung
    var dq = K.SearchService.displayQuery(sv.query);
    var isPlQ = sv.query.indexOf('pl:') === 0, isChQ = sv.query.indexOf('ch:') === 0;
    var st = $('status'), txt;
    if (sv.loading && !sv.results.length) txt = isChQ ? 'Đang tải video của kênh…' : isPlQ ? 'Đang mở danh sách phát…' : 'Đang tìm “' + dq + '”…';
    else if (sv.error && !sv.results.length) txt = 'Không tìm được: ' + sv.error;
    else if (!sv.query) txt = 'Bấm Danh Mục hoặc gõ tên bài hát để tìm';
    else if (!sv.results.length) txt = 'Không có kết quả cho “' + dq + '”';
    else txt = (isChQ ? 'Tất cả video của “' + dq + '” · BACK để quay lại' : isPlQ ? 'Danh sách phát “' + dq + '” · BACK để quay lại' : 'Kết quả cho “' + dq + '”') +
      (sv.source === 'remote' ? ' · từ điện thoại' : '') + (sv.loading ? ' · đang tải thêm…' : '');
    st.textContent = txt;
    updateFlt(sv);
    var inp = $('searchEt');
    if (document.activeElement !== inp && dq !== inp.value) inp.value = dq;
    if (sv.source === 'remote') syncCatToQuery(sv.query);

    keepFocusOnBar();
    var res = sv.results;
    var same = sv.query === shownQuery && res.length === shownCount && (res[0] ? res[0].videoId : null) === shownFirst;
    if (same) { updateMore(sv); maybeAutoLoadMore(sv); return; }
    var footerFocus = moreView && document.activeElement === moreView;
    if (moreView && moreView.parentNode) moreView.parentNode.removeChild(moreView);
    moreView = null;
    var append = sv.query === shownQuery && shownCount > 0 && res.length > shownCount && (res[0] ? res[0].videoId : null) === shownFirst;
    var fa = document.activeElement, fIdx = fa && fa._idx != null && $('grid').contains(fa) ? fa._idx : -1;
    var from = append ? shownCount : 0;
    buildRows(res, from);
    shownQuery = sv.query; shownCount = res.length; shownFirst = res[0] ? res[0].videoId : null;
    updateMore(sv);
    if (footerFocus && from < cardViews.length) N.focus(cardViews[from]);
    else if (fIdx >= 0 && fIdx < cardViews.length) N.focus(cardViews[fIdx]);
    else if ((!document.activeElement || document.activeElement === document.body) && !fullscreen && cardViews.length && !stack.length) N.focus(cardViews[0]);
    maybeAutoLoadMore(sv);
  }

  /** Chip vua bam (o Trang chu) bi xoa khi doi sang ket qua -> con tro roi vao khoang trong, remote khong di len duoc nua.
   *  Dua con tro ve dung chip "Tim nhanh" tuong ung tren hang qbar (hoac Mix cua toi) cho toi khi the ket qua dau tien co mat. */
  function keepFocusOnBar() {
    var a = document.activeElement;
    if (a && a !== document.body && document.body.contains(a)) return;
    if (fullscreen || stack.length || !qbarOn()) return;
    var chips = $('qbar').querySelectorAll('[data-nav]'), pick = null, i;
    for (i = 0; i < chips.length; i++) if (lastQuickName && chips[i].textContent === lastQuickName) { pick = chips[i]; break; }
    if (!pick) pick = chips[0];
    if (pick) N.focus(pick);
  }

  function updateMore(sv) {
    var endMsg = !sv.hasMore && !sv.error && K.ytDiag ? 'Hết kết quả · ' + String(K.ytDiag).substring(0, 90) : '';
    var need = !favMode && sv.results.length && (sv.hasMore || sv.error || endMsg);
    var txt = sv.loading ? 'Đang tải thêm…' : endMsg ? endMsg : sv.error ? '⚠ Lỗi: ' + String(sv.error).substring(0, 60) + ' — bấm OK để thử lại' : '▼  Tải thêm video';
    if (!need) { if (moreView && moreView.parentNode) moreView.parentNode.removeChild(moreView); moreView = null; return; }
    if (moreView && moreView.parentNode) { moreView.textContent = txt; return; }
    var f = navify(mk('div', 'more', esc(txt)));
    on(f, 'click', function () { C.tvLoadMore(true); });
    on(f, 'focus', function () { C.tvLoadMore(); });
    $('grid').appendChild(f);
    moreView = f;
  }

  function maybeAutoLoadMore(sv) {
    if (favMode || sv.loading || !sv.hasMore || sv.error || !sv.query || !sv.results.length) return;
    var fa = document.activeElement, fIdx = fa && fa._idx != null ? fa._idx : -1;
    var near = (moreView && fa === moreView) || (fIdx >= 0 && fIdx >= sv.results.length - 4) || sv.results.length < 12;
    if (near) setTimeout(function () { C.tvLoadMore(); }, 0);
  }

  /* ---------------------------------------------------------------- yeu thich */
  function updateFavBtn() { var c = favMode ? '#FF4D8D' : '#C2185B'; $('btnFav').style.background = c; var b2 = $('btnFav2'); if (b2) b2.style.background = c; }
  function refreshHearts() {
    cardViews.forEach(function (cv) {
      var hh = cv.querySelector('.heart');
      var k_ = cv._hit.kind, on_ = k_ === 'channel' ? isFavChan(cv._hit.videoId) : k_ === 'playlist' ? isFavPlYt(cv._hit.videoId) : isFav(cv._hit.videoId);
      if (hh) { if (on_) hh.classList.add('on'); else hh.classList.remove('on'); }
    });
  }
  function addFav(h) {
    if (isFav(h.videoId)) { toast('Bài này đã có trong Yêu thích'); return; }
    favs.unshift({ videoId: h.videoId, title: h.title, channel: h.channel, durationSec: h.durationSec, kind: 'video', thumb: '', count: 0 });
    K.Favs.save(favs); C.bumpFavVersion(); refreshHearts(); refreshQueue(); renderNowFav();
    if (favMode) renderFavs(0, true);
    toast('❤ Đã thêm vào Yêu thích: ' + h.title);
  }
  function removeFav(h) {
    var pos = -1;
    favs.forEach(function (f, i) { if (f.videoId === h.videoId) pos = i; });
    if (pos < 0) return;
    favs.splice(pos, 1); K.Favs.save(favs); C.bumpFavVersion();
    toast('Đã xoá khỏi Yêu thích');
    if (favMode) renderFavs(pos); else refreshHearts();
    refreshQueue(); renderNowFav();
  }
  function addFavChan(h) {
    if (isFavChan(h.videoId)) { toast('Bạn đã đăng ký kênh này rồi'); return; }
    favChans.unshift({ videoId: h.videoId, title: h.title, channel: h.channel || '', durationSec: 0, kind: 'channel', thumb: h.avatar || h.thumb || '', count: 0,
      views: '', ago: '', desc: '', avatar: h.avatar || h.thumb || '', badges: [], live: false, verified: false });
    K.FavChans.save(favChans); C.bumpFavVersion(); refreshHearts();
    if (favMode) renderFavs(0, true);
    toast('✔ Đã đăng ký kênh: ' + h.title);
  }
  function removeFavChan(h) {
    var pos = -1;
    favChans.forEach(function (f, i) { if (f.videoId === h.videoId) pos = i; });
    if (pos < 0) return;
    favChans.splice(pos, 1); K.FavChans.save(favChans); C.bumpFavVersion();
    toast('Đã bỏ đăng ký kênh');
    if (favMode) renderFavs(pos); else refreshHearts();
  }
  /** Menu giu OK tren the kenh. */
  function showChanMenu(h) {
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(h.title)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    first = item('Xem video của kênh', 'red', 'tv', function () { openChannel(h); });
    var fav = isFavChan(h.videoId);
    item(fav ? 'Bỏ đăng ký kênh' : 'Đăng ký kênh', '', 'heart', function () { if (fav) askRemoveFavChan(h); else addFavChan(h); });
    var pinned = isPinnedSinger(h.videoId);
    item(pinned ? 'Bỏ ghim khỏi Ca sĩ hay nghe' : 'Ghim vào Ca sĩ hay nghe', '', 'plus', function () { if (pinned) unpinSinger(h.videoId); else pinSinger(h.videoId, h.title, h.avatar || '', ''); });
    d = sheet(body, { width: 560, focus: first });
  }
  /** Tu menu bai hat: tim ma kenh cua video roi them vao Yeu thich. */
  function favChanOfVideo(h) {
    if (!h.channel) { toast('Không biết kênh của bài này'); return; }
    toast('Đang tìm kênh…');
    K.Resolver.channelOf(h.videoId).then(function (c) {
      if (!c || !c.id) { toast('Không tìm được kênh của bài này'); return; }
      addFavChan({ videoId: c.id, title: c.name || h.channel, channel: '', avatar: h.avatar || '' });
    });
  }
  function showFavorites() {
    if (!favMode) favFromHome = homeMode;
    if (homeMode) { homeMode = false; homeSecs = {}; }
    favMode = true; favSearchQuery = C.search().query; selCat = -1; updateFavBtn(); renderFavs(0);
  }
  function leaveFavMode() {
    if (!favMode) return;
    favMode = false; updateFavBtn(); resetGrid();
    $('favTabs').style.display = 'none'; $('favBar').style.display = 'none';
  }
  function renderFavs(focusIdx, stayOnTab) {
    updateQbar();
    setFlt(false);
    resetGrid();
    shownQuery = '\u0000fav'; shownCount = -1;
    var ft = $('favTabs'); ft.style.display = 'flex';
    var counts = [favPls.length, favs.length, favChans.length];
    ['Danh Sách Phát', 'Video', 'Kênh đăng ký'].forEach(function (nm, i) {
      var b = ft.children[i];
      b.textContent = nm + ' (' + counts[i] + ')';
      b.className = 'ftab nav' + (i === favTab ? ' on' : '');
    });
    var st = $('status');
    if (favTab === 0) {
      st.textContent = !favPls.length ? 'Chưa có danh sách phát. Bấm “Lưu” ở hàng đợi, hoặc giữ OK trên một playlist khi tìm kiếm để thêm vào đây.' :
        '☰ Danh sách phát · ' + favPls.length + ' danh sách · OK: phát ngay (thay hàng đợi) · Giữ OK: menu';
      buildPlRows();
    } else if (favTab === 1) {
      st.textContent = !favs.length ? 'Chưa có video yêu thích. Khi tìm kiếm, giữ phím OK trên bài hát để thêm vào đây.' :
        '❤ Video · ' + favs.length + ' bài · OK: thêm vào hàng đợi · Giữ OK: menu';
      buildRows(favs, 0);
    } else {
      st.textContent = !favChans.length ? 'Chưa đăng ký kênh nào. Giữ OK trên một kênh, hoặc chọn “Đăng ký kênh này” trong menu bài hát.' :
        '✔ Kênh đăng ký · ' + favChans.length + ' kênh · OK: mở kênh · Giữ OK: menu';
      buildRows(favChans, 0);
    }
    $('favBar').style.display = 'flex'; updateFavInfo();
    var nC = cardViews.length, per = favTab === 0 ? 1 : cols(), lastCard = nC ? cardViews[nC - 1] : null;
    for (var li = Math.floor((nC - 1) / per) * per; nC && li < nC; li++) cardViews[li].setAttribute('data-nav-down', 'btnFavCenter');
    if (lastCard) lastCard.id = 'favLastCard';
    ['btnFavCenter', 'btnFavBackup', 'btnFavRestore', 'btnFavPlLink'].forEach(function (bid) { var be = $(bid); if (lastCard) be.setAttribute('data-nav-up', 'favLastCard'); else be.removeAttribute('data-nav-up'); });
    if (skipGridFocus || stayOnTab) { }
    else if (cardViews.length && !fullscreen) { var t = cardViews[K.clamp(focusIdx, 0, cardViews.length - 1)]; setTimeout(function () { N.focus(t); }, 10); }
    else if (!cardViews.length) N.focus($('favTab' + favTab));
  }

  /* ---------------------------------------------------------------- tab Danh Sach Phat */
  function isFavPlYt(ytId) { return favPls.some(function (e) { return e.kind === 'yt' && e.ytId === ytId; }); }
  function findFavPlYt(ytId) { for (var i = 0; i < favPls.length; i++) if (favPls[i].kind === 'yt' && favPls[i].ytId === ytId) return favPls[i]; return null; }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateName(withSec) {
    var d = new Date();
    return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + (withSec ? ':' + pad2(d.getSeconds()) : '');
  }
  function plMeta(e) {
    if (e.kind === 'yt') {
      var p = [];
      if (e.count > 0) p.push(e.count + ' video');
      if (e.channel) p.push(e.channel);
      return p.length ? p.join(' · ') : 'Danh sách phát YouTube';
    }
    var total = 0;
    e.items.forEach(function (h) { total += h.durationSec || 0; });
    return e.items.length + ' bài' + (total > 0 ? ' · ' + K.mmss(total * 1000) : '');
  }
  function buildPlRows() {
    var g = $('grid');
    favPls.forEach(function (e, i) {
      var row = mk('div', 'grow');
      var pr = makePlRow(e, i);
      row.appendChild(pr); cardViews.push(pr); g.appendChild(row);
    });
  }
  function makePlRow(e, i) {
    var r = navify(mk('div', 'plrow'), true);
    r._hit = { kind: 'favpl', videoId: e.id }; r._idx = i; r._pl = e;
    if (i === 0) r.setAttribute('data-nav-up', 'favTab' + favTab);
    var th = mk('div', 'pth');
    var tu = e.thumb || (e.items && e.items[0] ? K.thumb(e.items[0].videoId) : '');
    if (tu) th.innerHTML = '<img src="' + esc(tu) + '" alt="">';
    r.appendChild(th);
    var col = mk('div', 'pcol');
    col.appendChild(mk('div', 'pname', esc(e.name)));
    col.appendChild(mk('div', 'pmeta', esc(plMeta(e))));
    r.appendChild(col);
    r.appendChild(mk('div', 'ptag' + (e.kind === 'list' ? ' saved' : ''), e.kind === 'list' ? 'ĐÃ LƯU' : 'YOUTUBE'));
    on(r, 'click', function () { playFavPl(e); });
    on(r, 'longpress', function () { showFavPlMenu(e); });
    return r;
  }

  /** Danh sach da luu / playlist yeu thich -> thay hang doi va phat bai dau ngay. */
  function playYtPlaylist(ytId, name) { confirmReplace(name, function () { playYtNow(ytId, name); }); }
  function playYtNow(ytId, name) {
    toast('Đang mở danh sách phát…');
    K.SearchService.playlistVideos(ytId, 1000).then(function (hits) {
      var n = C.replaceQueue(hits, 'TV');
      toast(n > 0 ? '▶ Đang phát “' + name + '” · ' + n + ' bài' : 'Danh sách phát này không có video nào phát được');
    }, function () { toast('Không mở được danh sách phát'); });
  }
  function playFavPl(e) {
    if (e.kind === 'yt') { playYtPlaylist(e.ytId, e.name); return; }
    confirmReplace(e.name, function () {
      var n = C.replaceQueue(e.items, 'TV');
      toast(n > 0 ? '▶ Đang phát “' + e.name + '” · ' + n + ' bài' : 'Danh sách này trống');
    });
  }
  function showFavPlMenu(e) {
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(e.name)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    first = item('Phát ngay (thay hàng đợi)', 'red', 'play', function () { playFavPl(e); });
    item('Thêm vào hàng đợi', '', 'plus', function () {
      if (e.kind === 'yt') { addPlaylist({ videoId: e.ytId }); return; }
      var n = C.addMany(e.items, 'TV');
      toast(n > 0 ? 'Đã thêm ' + n + ' bài vào hàng đợi' : 'Không thêm được bài nào (đã có trong hàng đợi?)');
    });
    item('Xem các bài bên trong', '', 'queue', function () { showFavPlSongs(e); });
    item('Đổi tên danh sách phát', '', 'keyboard', function () {
      askText('Đổi tên danh sách phát', e.name, 'Nhập tên mới rồi bấm Lưu.', function (v) {
        v = String(v || '').replace(/\s+/g, ' ').trim().substring(0, 80);
        if (!v) { toast('Tên không được để trống'); return; }
        e.name = v; K.FavPls.save(favPls);
        if (favMode && favTab === 0) renderFavs(Math.max(0, favPls.indexOf(e)), true);
        toast('Đã đổi tên: ' + v);
      });
    });
    if (e.kind === 'yt') item('Mở trang danh sách (như kết quả tìm kiếm)', '', 'tv', function () { openPlaylist({ videoId: e.ytId }); });
    item('Xoá khỏi Yêu thích', '', 'trash', function () { askRemoveFavPl(e); });
    d = sheet(body, { width: 560, focus: first });
  }
  /** Phat 1 bai ngay (khong thay hang doi): chen len dau hang doi roi phat. */
  function playHitNow(h) {
    try { var q = C.add(h.videoId, h.title, h.channel, h.durationSec, 'TV', 'next', true); C.playNow(q.itemId); toast('Đang phát: ' + h.title); }
    catch (x) { addHit(h, true); }
  }
  /** Danh sach cac bai ben trong 1 danh sach phat yeu thich. Moi bai 4 nut icon: Phat ngay · Them hang doi · Yeu thich · Xoa (xoa chi voi danh sach da luu). */
  function showFavPlSongs(e) {
    var body = mk('div'); body.appendChild(mk('h2', '', esc(e.name)));
    var info = mk('div', 'muted'); body.appendChild(info);
    var sc = mk('div', 'scroll'); sc.style.height = '560px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var row = mk('div', 'row2'); body.appendChild(row);
    var changed = false;
    var d = sheet(body, { width: 1100, onClose: function () { if (changed && favMode && favTab === 0) { try { renderFavs(Math.max(0, favPls.indexOf(e)), true); } catch (x) { } } } });
    var editable = e.kind === 'list', songs = editable ? e.items : [];
    function render(fi, fb) {
      list.innerHTML = '';
      info.textContent = songs.length ? songs.length + ' bài · các nút: Phát ngay · Thêm hàng đợi · Yêu thích' + (editable ? ' · Xoá' : '') : (e.kind === 'yt' && !loaded ? 'Đang tải danh sách…' : 'Danh sách này không có bài nào.');
      songs.forEach(function (h, i) {
        var r = mk('div', 'prow');
        var sub = (h.channel ? h.channel + ' · ' : '') + (h.durationSec > 0 ? K.mmss(h.durationSec * 1000) : '');
        r.appendChild(mk('div', 'pinfo', '<div class="pt">' + esc((i + 1) + '. ' + (h.title || h.videoId)) + '</div><div class="ps">' + esc(sub) + '</div>'));
        var bt = mk('div', 'pbtns');
        bt.appendChild(sbtn('', 'ico red', function () { playHitNow(h); }, 'play'));
        bt.appendChild(sbtn('', 'ico', function () { addHit(h, false); }, 'queue'));
        var fv = isFav(h.videoId);
        bt.appendChild(sbtn('', 'ico' + (fv ? ' fav' : ''), function () {
          if (fv) { confirmRemove('BỎ YÊU THÍCH VIDEO NÀY?', h.title, 'Video sẽ bị xoá khỏi mục Video trong Yêu thích.', function () { removeFav(h); render(i, 2); }); }
          else { addFav(h); render(i, 2); }
        }, 'heart'));
        if (editable) bt.appendChild(sbtn('', 'ico del', function () {
          confirmRemove('XOÁ BÀI NÀY KHỎI DANH SÁCH?', h.title, 'Bài chỉ bị xoá khỏi danh sách “' + e.name + '”, không ảnh hưởng Yêu thích hay hàng đợi.', function () {
            var p = e.items.indexOf(h); if (p >= 0) e.items.splice(p, 1);
            e.count = e.items.length; K.FavPls.save(favPls); changed = true; toast('Đã xoá khỏi danh sách'); songs = e.items; render(i, 3);
          });
        }, 'trash'));
        r.appendChild(bt); list.appendChild(r);
      });
      var rows = list.querySelectorAll('.prow');
      if (rows.length) {
        var ri = Math.min(Math.max(fi || 0, 0), rows.length - 1), bs = rows[ri].querySelectorAll('[data-nav]');
        N.focus(bs[Math.min(fb == null ? 0 : fb, bs.length - 1)]);
      } else { var c = d.el.querySelector('[data-nav]'); if (c) N.focus(c); }
    }
    var loaded = editable;
    /* Bang chon bai de them vao danh sach: hits = mang bai, more() (tuy chon) tra ve Promise<{list, hasMore}> de tai them */
    function showSongPicker(title, hits, more) {
      var pb = mk('div'); pb.appendChild(mk('h2', '', esc(title)));
      var pinfo = mk('div', 'muted', 'OK trên dấu + để thêm bài vào “' + esc(e.name) + '”'); pb.appendChild(pinfo);
      var psc = mk('div', 'scroll'); psc.style.height = '560px'; psc.style.padding = '4px'; var plist = mk('div'); psc.appendChild(plist); pb.appendChild(psc);
      var prow = mk('div', 'row2'); pb.appendChild(prow);
      var pd = sheet(pb, { width: 1100, onClose: function () { render(); } });
      var shown = {};
      function addRows(arr) {
        arr.forEach(function (h) {
          if (!h || (h.kind && h.kind !== 'video') || !K.ID_RE.test(h.videoId || '') || shown[h.videoId]) return;
          shown[h.videoId] = 1;
          var r = mk('div', 'prow');
          var sub = (h.channel ? h.channel + ' · ' : '') + (h.durationSec > 0 ? K.mmss(h.durationSec * 1000) : '');
          r.appendChild(mk('div', 'pinfo', '<div class="pt">' + esc(h.title || h.videoId) + '</div><div class="ps">' + esc(sub) + '</div>'));
          var bt = mk('div', 'pbtns');
          function has() { return e.items.some(function (x) { return x.videoId === h.videoId; }); }
          var b = sbtn('', 'ico' + (has() ? ' fav' : ''), function () {
            if (has()) { toast('Bài này đã có trong danh sách'); return; }
            e.items.push({ videoId: h.videoId, title: h.title || '', channel: h.channel || '', durationSec: h.durationSec || 0 });
            e.count = e.items.length; K.FavPls.save(favPls); changed = true;
            b.className = 'sbtn ico fav'; b.innerHTML = I('check') + '<span></span>';
            toast('Đã thêm (' + e.items.length + ' bài): ' + (h.title || ''));
          }, has() ? 'check' : 'plus');
          bt.appendChild(b); r.appendChild(bt); plist.appendChild(r);
        });
      }
      addRows(hits);
      if (!plist.children.length) pinfo.textContent = 'Không có bài nào để chọn.';
      var moreBtn = null;
      if (more) {
        moreBtn = sbtn('Tải thêm', '', function () {
          pinfo.textContent = 'Đang tải…';
          more().then(function (r) { addRows(r.list || []); pinfo.textContent = 'OK trên dấu + để thêm bài vào “' + e.name + '”'; if (!r.hasMore) { moreBtn.style.display = 'none'; N.focus(prow.querySelector('[data-nav]:last-child')); } },
            function () { pinfo.textContent = 'Không tải thêm được (kiểm tra mạng)'; });
        });
        prow.appendChild(moreBtn);
      }
      prow.appendChild(sbtn('Xong', 'red', function () { pd.close(); }));
      var f0 = plist.querySelector('[data-nav]'); if (f0) N.focus(f0);
    }
    if (editable) {
      row.appendChild(sbtn('Thêm từ Yêu thích', '', function () {
        if (!favs.length) { toast('Chưa có video nào trong Yêu thích'); return; }
        showSongPicker('Thêm bài từ Yêu thích', favs.map(function (f) { return { videoId: f.videoId, title: f.title, channel: f.channel, durationSec: f.durationSec, kind: 'video' }; }));
      }, 'heart'));
      row.appendChild(sbtn('Thêm từ tìm kiếm', '', function () {
        askText('Tìm bài để thêm vào danh sách', '', 'Nhập tên bài hát / ca sĩ rồi bấm Lưu.', function (v) {
          var q = String(v || '').trim(); if (!q) return;
          toast('Đang tìm…');
          var page = 0;
          K.SearchService.search(q, page, false, false).then(function (r) {
            showSongPicker('Kết quả: ' + q, r.list || [], r.hasMore ? function () { page++; return K.SearchService.search(q, page, false, false); } : null);
          }, function () { toast('Không tìm được (kiểm tra mạng)'); });
        });
      }, 'search'));
    }
    row.appendChild(sbtn('Đóng', 'red', function () { d.close(); }));
    render();
    if (!editable) {
      K.SearchService.playlistVideos(e.ytId, 1000).then(function (hits) {
        loaded = true;
        songs = (hits || []).filter(function (h) { return !h.kind || h.kind === 'video'; });
        render();
      }, function () { loaded = true; info.textContent = 'Không tải được danh sách (kiểm tra mạng)'; });
    }
  }
  /** Menu giu OK tren the playlist trong ket qua tim kiem. */
  function showPlaylistMenu(h) {
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(h.title)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    var fav = isFavPlYt(h.videoId);
    first = item(fav ? 'Bỏ yêu thích danh sách phát' : 'Yêu thích danh sách phát', '', 'heart', function () {
      if (fav) { var ex = findFavPlYt(h.videoId); if (ex) askRemoveFavPl(ex); } else addFavPl(h);
    });
    item('Mở danh sách (xem các video)', 'red', 'tv', function () { openPlaylist(h); });
    item('Phát ngay (thay hàng đợi)', '', 'play', function () { playYtPlaylist(h.videoId, h.title); });
    item('Thêm cả danh sách vào hàng đợi', '', 'plus', function () { addPlaylist(h); });
    d = sheet(body, { width: 560, focus: first });
  }
  function addFavPl(h) {
    if (isFavPlYt(h.videoId)) { toast('Danh sách phát này đã có trong Yêu thích'); return; }
    if (favPls.length >= K.FavPls.MAX) { toast('Mục Danh Sách Phát đã đầy (' + K.FavPls.MAX + ') — hãy xoá bớt'); return; }
    favPls.unshift({ id: 'yt:' + h.videoId, kind: 'yt', name: h.title || 'Danh sách phát', ytId: h.videoId, channel: h.channel || '', count: h.count || 0, thumb: h.thumb || '', savedAt: Date.now(), items: [] });
    K.FavPls.save(favPls); refreshHearts();
    if (favMode) renderFavs(0, true);
    toast('❤ Đã thêm vào Yêu thích → Danh Sách Phát: ' + (h.title || ''));
  }

  /* ---------------------------------------------------------------- Dan link playlist (TV go ma / dien thoai quet QR gui link) */
  /** Lay ma playlist tu: link playlist, link watch?...&list=..., link youtu.be/...?list=..., hoac chi ma (phan sau list=). */
  function plIdFromAny(raw) {
    var s = String(raw || '').replace(/\s+/g, '');
    if (!s) return null;
    var id = K.parsePlaylistId(s);
    if (id) return id;
    var m = /[?&#]list=([A-Za-z0-9_-]{2,64})/.exec(s);
    if (m) return m[1];
    if (/^list=/i.test(s)) s = s.substring(5);
    if (/^[A-Za-z0-9_-]{12,64}$/.test(s)) return s;          // go tay ma (vd PLxxxx); 11 ky tu la ma video -> khong nhan
    return null;
  }
  var plLinkDlg = null;
  /** Them playlist vao Yeu thich > Danh Sach Phat. Tra ve Promise<{name,count,dup}>; loi: Error('BAD'|'FULL'|'EMPTY'). */
  function addFavPlLink(raw, name) {
    var id = plIdFromAny(raw);
    if (!id) return Promise.reject(new Error('BAD'));
    var ex = findFavPlYt(id);
    if (ex) return Promise.resolve({ dup: true, name: ex.name, count: ex.count || 0 });
    if (favPls.length >= K.FavPls.MAX) return Promise.reject(new Error('FULL'));
    toast('Đang đọc danh sách phát…');
    return K.SearchService.search('pl:' + id, 0, false).then(function (r) {
      var vids = (r.list || []).filter(function (h) { return h.kind === 'video'; });
      if (!vids.length) throw new Error('EMPTY');
      var title = String(name || '').trim() || K.SearchService.displayQuery('pl:' + id);
      if (isFavPlYt(id)) return { dup: true, name: title, count: 0 };
      addFavPl({ videoId: id, title: title, channel: '', count: r.hasMore ? 0 : vids.length, thumb: K.thumb(vids[0].videoId) });
      if (plLinkDlg) { var d = plLinkDlg; plLinkDlg = null; d.close(); }
      if (favMode) { favTab = 0; renderFavs(0, true); }
      return { dup: false, name: title, count: r.hasMore ? 0 : vids.length };
    }, function (e) {
      if (e && (e.message === 'BAD' || e.message === 'FULL' || e.message === 'EMPTY')) throw e;
      throw new Error('EMPTY');
    });
  }
  function plLinkErr(e) {
    var m = e && e.message;
    return m === 'BAD' ? 'Không nhận ra link playlist. Link phải có chữ list=… hoặc là mã bắt đầu bằng PL…' :
      m === 'FULL' ? 'Mục Danh Sách Phát đã đầy (' + K.FavPls.MAX + ') — hãy xoá bớt' :
      'Không đọc được danh sách phát này (riêng tư, đã xoá, hoặc mất mạng)';
  }
  U.addFavPlLink = addFavPlLink;
  U.plLinkErr = plLinkErr;

  /** Bang chon playlist (ket qua tim theo ten / playlist cua kenh). loader(page) -> Promise<{list, hasMore}>.
   *  OK tren 1 dong = luu vao Yeu thich > Danh Sach Phat (bang van mo de luu tiep nhieu cai). */
  function showPlPicker(title, loader) {
    var body = mk('div'); body.appendChild(mk('h2', '', esc(title)));
    var info = mk('div', 'muted', 'Đang tải…'); body.appendChild(info);
    var sc = mk('div', 'scroll'); sc.style.height = '600px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var row = mk('div', 'row2'); body.appendChild(row);
    var added = 0, page = 0, shown = {}, autoMore = true;
    var d = sheet(body, { width: 1180, onClose: function () { if (added && favMode) { favTab = 0; renderFavs(0, true); } } });
    var HINT = 'OK: lưu vào Yêu thích → Danh Sách Phát (lưu được nhiều cái) · BACK: đóng';
    function addRows(arr) {
      var first = null;
      arr.forEach(function (h) {
        if (!h || h.kind !== 'playlist' || shown[h.videoId]) return;
        shown[h.videoId] = 1;
        var r = navify(mk('div', 'plrow')); r.style.marginBottom = '10px';
        var th = mk('div', 'pth'); if (h.thumb) th.innerHTML = '<img src="' + esc(h.thumb) + '" alt="">'; r.appendChild(th);
        var col = mk('div', 'pcol');
        col.appendChild(mk('div', 'pname', esc(h.title || 'Danh sách phát')));
        col.appendChild(mk('div', 'pmeta', esc('☰ ' + (h.count > 0 ? h.count + ' video' : 'Danh sách phát') + (h.channel ? ' · ' + h.channel : ''))));
        r.appendChild(col);
        var tag = mk('div', 'ptag saved', 'Đã lưu'); r.appendChild(tag);
        function mark() { tag.style.display = isFavPlYt(h.videoId) ? '' : 'none'; }
        mark();
        on(r, 'click', function () {
          if (isFavPlYt(h.videoId)) { toast('Danh sách này đã có trong Yêu thích'); return; }
          addFavPl(h); if (isFavPlYt(h.videoId)) added++; mark();
        });
        list.appendChild(r); if (!first) first = r;
      });
      return first;
    }
    var moreBtn = sbtn('Tải thêm', '', function () { load(false); });
    moreBtn.style.display = 'none'; row.appendChild(moreBtn);
    row.appendChild(sbtn('Xong', 'red', function () { d.close(); }));
    function load(initial) {
      info.textContent = 'Đang tải…';
      loader(page).then(function (r) {
        page++;
        var f = addRows(r.list || []);
        moreBtn.style.display = r.hasMore ? '' : 'none';
        if (r.hasMore && autoMore && page < 40 && list.children.length) {      // tu tai het cac trang (khong buoc bam \"Tai them\"), giu nguyen con tro
          info.textContent = 'Đã có ' + list.children.length + ' playlist · đang tải tiếp…';
          if (initial) N.focus(list.firstChild);
          loadQuiet(); return;
        }
        if (!list.children.length) {
          if (r.hasMore && page < 4) { load(initial); return; }      // trang rong -> lay tiep vai trang
          info.textContent = 'Không tìm thấy playlist nào.'; N.focus(row.querySelector('.sbtn.red')); return;
        }
        info.textContent = HINT;
        if (initial || !f) { if (initial) N.focus(list.firstChild); else if (!r.hasMore) N.focus(row.querySelector('.sbtn.red')); }
        else N.focus(f);
      }, function () {
        info.textContent = 'Không tải được (kiểm tra mạng rồi thử lại).';
        N.focus(row.querySelector('.sbtn.red'));
      });
    }
    function loadQuiet() {
      loader(page).then(function (r) {
        page++;
        addRows(r.list || []);
        moreBtn.style.display = r.hasMore ? '' : 'none';
        if (r.hasMore && page < 40) { info.textContent = 'Đã có ' + list.children.length + ' playlist · đang tải tiếp…'; loadQuiet(); }
        else info.textContent = HINT + ' · ' + list.children.length + ' playlist';
      }, function () { info.textContent = HINT + ' · (dừng tải: lỗi mạng, bấm “Tải thêm”)'; moreBtn.style.display = ''; autoMore = false; });
    }
    load(true);
  }
  /** Chon 1 kenh da dang ky -> hien cac playlist cua kenh do. Khong can go chu. */
  function showChanPicker() {
    if (!favChans.length) { toast('Chưa đăng ký kênh nào. Giữ OK trên một video hoặc kênh → Đăng ký kênh.'); return; }
    var body = mk('div'); body.appendChild(mk('h2', '', 'CHỌN KÊNH ĐÃ ĐĂNG KÝ'));
    body.appendChild(mk('div', 'muted', 'OK trên một kênh để xem các playlist của kênh đó'));
    var sc = mk('div', 'scroll'); sc.style.height = '600px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var row = mk('div', 'row2'); body.appendChild(row);
    var first = null;
    favChans.forEach(function (c) {
      var r = navify(mk('div', 'plrow')); r.style.marginBottom = '10px';
      var th = mk('div', 'pth'); th.style.cssText = 'width:90px;height:90px;border-radius:50%';
      if (c.thumb) th.innerHTML = '<img src="' + esc(c.thumb) + '" alt="">';
      r.appendChild(th);
      var col = mk('div', 'pcol'); col.appendChild(mk('div', 'pname', esc(c.title || 'Kênh'))); r.appendChild(col);
      on(r, 'click', function () {
        showPlPicker('Playlist của kênh: ' + (c.title || ''), function (pg) { return K.SearchService.channelPlaylists(c.videoId, pg); });
      });
      list.appendChild(r); if (!first) first = r;
    });
    row.appendChild(sbtn('Đóng', 'red', function () { d.close(); }));
    var d = sheet(body, { width: 1000, focus: first });
  }

  /** Hop thoai nut "Dan link playlist": QR cho dien thoai (cach nhanh) + go ma tren TV (cach du phong). */
  function openPlLinkDialog() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'DÁN LINK PLAYLIST VÀO YÊU THÍCH'));
    var wrap = mk('div'); wrap.style.cssText = 'display:flex;align-items:flex-start;margin-top:8px';
    body.appendChild(wrap);

    var left = mk('div', 'center'); left.style.cssText = 'flex:0 0 400px;margin-right:28px';
    left.appendChild(mk('div', '', '<b style="font-size:26px;color:#3ddc84">CÁCH NHANH: DÙNG ĐIỆN THOẠI</b>'));
    var qa = mk('div'); left.appendChild(qa);
    var url = K.relay && K.relay.pairUrl ? K.relay.pairUrl() : '';
    if (!url) {
      qa.innerHTML = '<div class="muted" style="font-size:21px;margin-top:14px;line-height:1.45">Chưa có máy chủ remote.<br>Vào <b>Cài đặt → Máy chủ remote điện thoại</b> để bật, rồi mở lại nút này.<br>Trong lúc đó dùng cách gõ mã bên phải.</div>';
    } else {
      var c = document.createElement('canvas'); c.style.cssText = 'margin-top:12px;border-radius:12px';
      try { K.qrDraw(c, url + '&do=pl', 340); qa.appendChild(c); }
      catch (x) { qa.innerHTML = '<div class="muted">Không tạo được mã QR</div>'; }
      var st = mk('div', 'muted'); st.style.cssText = 'margin-top:8px;font-size:20px';
      st.innerHTML = K.relay.status() === 'online' ? '<span style="color:#3ddc84">● Đang chờ link từ điện thoại…</span>' : '<span style="color:#ff8a65">● Relay chưa kết nối — kiểm tra mạng</span>';
      qa.appendChild(st);
    }

    var right = mk('div'); right.style.cssText = 'flex:1 1 auto;font-size:22px;line-height:1.5';
    right.appendChild(mk('div', '', '<b>Trên điện thoại:</b><br>1. Mở app YouTube → mở playlist muốn lưu.<br>2. Bấm <b>Chia sẻ</b> → <b>Sao chép đường liên kết</b>.<br>3. Quét mã QR bên trái bằng camera.<br>4. Bấm <b>Dán</b> → <b>Lưu vào Yêu thích</b>. Xong!'));
    right.appendChild(mk('div', 'muted', '<br><b>Không dùng điện thoại?</b> Tìm theo tên (gõ 2–3 chữ), chọn từ kênh đã đăng ký (không gõ gì), hoặc gõ mã sau chữ <b>list=</b>.'));
    var findBtn = sbtn('Tìm playlist theo tên', 'red', function () {
      askText('Tìm playlist theo tên', '', 'Gõ vài chữ trong tên playlist (vd: bolero, nhạc vàng…) rồi bấm Lưu.', function (v) {
        var q = String(v || '').replace(/\s+/g, ' ').trim(); if (!q) return;
        showPlPicker('Playlist: “' + q + '”', function (pg) { return K.SearchService.searchPlaylists(q, pg); });
      });
    }, 'search');
    findBtn.style.marginTop = '14px'; right.appendChild(findBtn);
    var chBtn = sbtn('Chọn từ kênh đã đăng ký', '', showChanPicker, 'heart');
    right.appendChild(chBtn);
    var typeBtn = sbtn('Gõ mã playlist trên TV', '', function () {
      askText('Mã hoặc link playlist', '', 'Ví dụ link ...playlist?list=PLabc123 thì chỉ gõ: PLabc123 (phân biệt chữ HOA / thường).', function (v) {
        addFavPlLink(v).then(function (r) { if (r.dup) toast('Danh sách này đã có trong Yêu thích: ' + r.name); }, function (e) { toast(plLinkErr(e)); });
      });
    }, 'keyboard');
    right.appendChild(typeBtn);
    wrap.appendChild(left); wrap.appendChild(right);

    var row = mk('div', 'row2'); row.style.marginTop = '14px';
    row.appendChild(sbtn('ĐÓNG', 'red', function () { d.close(); }));
    body.appendChild(row);
    var d = sheet(body, { width: 1180, focus: findBtn, onClose: function () { if (plLinkDlg === d) plLinkDlg = null; } });
    plLinkDlg = d;
  }
  function removeFavPl(e) {
    var pos = favPls.indexOf(e);
    if (pos < 0) return;
    favPls.splice(pos, 1); K.FavPls.save(favPls);
    toast('Đã xoá khỏi Yêu thích');
    if (favMode) renderFavs(pos); else refreshHearts();
  }
  /** Bai dang phat (neu co) + hang doi, khong trung bai. */
  function unsavedItems() {
    var out = [], seen = {}, cur = C.currentItem();
    var all = (cur && cur.source !== 'SEED' ? [cur] : []).concat(C.queueItems());
    all.forEach(function (q) { if (q && !seen[q.videoId]) { seen[q.videoId] = 1; out.push(q); } });
    return out;
  }
  /** Phat danh sach khac se thay hang doi: neu dang co bai chua luu thi phai xac nhan. */
  function confirmReplace(name, go0) {
    var go = function () { if (radio.on) { radio.on = false; renderRadioBtn(); } go0(); };     // thay hang doi bang thu khac -> radio tu tat
    var items = unsavedItems();
    var sig = items.map(function (q) { return q.videoId; }).join(',');
    var saved = favPls.some(function (e) { return e.kind === 'list' && e.items.map(function (h) { return h.videoId; }).join(',') === sig; });
    if (!items.length) { go(); return; }                      // hang doi trong: khong can canh bao
    confirmRemove('THAY HÀNG ĐỢI HIỆN TẠI?', '“' + name + '”',      // luon canh bao khi doi sang danh sach khac
      saved ? 'Hàng đợi hiện tại (' + items.length + ' bài, gồm bài đang phát) sẽ bị THAY bằng danh sách này. Hàng đợi hiện tại đã được lưu nên không bị mất.'
            : 'Hàng đợi hiện tại (' + items.length + ' bài, gồm bài đang phát) chưa được lưu sẽ MẤT. Muốn giữ lại hãy bấm GIỮ LẠI rồi bấm Lưu trước.', go, 'PHÁT & THAY');
  }
  /** Bam "Luu" o hang doi: luu nguyen hang doi thanh 1 danh sach moi, ten theo ngay gio. */
  function clearQueueAll() {
    var n = C.queueItems().length;
    if (!n) { toast('Hàng đợi đang trống'); return; }
    confirmRemove('XOÁ HẾT HÀNG ĐỢI?', n + ' bài trong hàng đợi', 'Bài đang phát vẫn phát tiếp. Danh sách đã lưu trong Yêu thích không bị ảnh hưởng.',
      function () { var k = C.clearQueue(); refreshQueue(); toast('Đã xoá hết ' + k + ' bài khỏi hàng đợi'); }, 'XOÁ HẾT');
  }
  function saveQueueList() {
    var items = unsavedItems();
    if (!items.length) { toast('Chưa có bài nào đang phát hoặc trong hàng đợi để lưu'); return; }
    var sig = items.map(function (q) { return q.videoId; }).join(',');
    var same = null;
    favPls.forEach(function (e) { if (!same && e.kind === 'list' && e.items.map(function (h) { return h.videoId; }).join(',') === sig) same = e; });
    if (same) { toast('Danh sách này đã được lưu: ' + same.name); return; }
    if (favPls.length >= K.FavPls.MAX) { toast('Mục Danh Sách Phát đã đầy (' + K.FavPls.MAX + ') — hãy xoá bớt'); return; }
    var name = dateName(false);
    if (favPls.some(function (e) { return e.name === name; })) name = dateName(true);
    var now = Date.now();
    favPls.unshift({
      id: 'l' + now, kind: 'list', name: name, ytId: '', channel: '', count: items.length, thumb: '', savedAt: now,
      items: items.map(function (q) { return { videoId: q.videoId, title: q.title, channel: q.channel, durationSec: q.durationSec || 0 }; })
    });
    K.FavPls.save(favPls);
    if (favMode) renderFavs(0, true);
    toast('Đã lưu ' + items.length + ' bài vào Yêu thích → Danh Sách Phát: ' + name);
  }

  /* ---------------------------------------------------------------- Backup / Backup Center / Khoi phuc 3 tab Yeu thich */
  var bcSheet = null;
  function fmtTs(t) { var d = new Date(t); return pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1) + '/' + d.getFullYear() + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function favSummary(c) { return c.pls + ' danh sách phát · ' + c.vids + ' video · ' + c.chans + ' kênh'; }
  function updateFavInfo() {
    var l = K.FavBackup.list(), el = $('favInfo'); if (!el) return;
    el.textContent = (l.length ? l.length + ' bản backup · gần nhất ' + fmtTs(l[0].t) + ' · ' + favSummary(K.FavBackup.summary(l[0])) : 'Chưa có backup. Bấm Sao lưu để lưu lại 3 tab Yêu thích.') + (extText() ? '\n' + extText() : '');
  }
  /** Trang thai ban sao NGOAI app (song sot khi go app). */
  function extText() {
    var e = K.FavBackup.ext;
    if (!e) return '';
    if (e.none) return '⚠ TV không cho ghi file ngoài app: backup sẽ MẤT nếu gỡ app';
    if (e.ok.length) return 'Bản sao ngoài app: ' + e.ok.join(', ') + ' ✓ (còn khi gỡ app)';
    return '⚠ Chưa có bản sao ngoài app: backup sẽ MẤT nếu gỡ app';
  }
  /** Hop thong bao to, do, giua man hinh (1 nut). */
  function bigNotice(title, name, note) {
    var body = mk('div');
    body.innerHTML = '<div class="ct">' + esc(title) + '</div><div class="cn">' + esc(name) + '</div><div class="cs">' + esc(note) + '</div>';
    var d, ok;
    var row = mk('div', 'row2');
    ok = sbtn('ĐÃ HIỂU', 'red', function () { d.close(); });
    row.appendChild(ok); body.appendChild(row);
    d = sheet(body, { width: 900, focus: ok });
    d.el.classList.add('cdel');
  }
  function backupFavs() {
    var cur = K.FavBackup.counts();
    if (!(cur.pls + cur.vids + cur.chans)) { toast('Yêu thích đang trống, chưa có gì để backup'); return; }
    var l = K.FavBackup.list();
    if (K.FavBackup.isDup()) { toast('Chưa có thay đổi so với bản backup gần nhất (' + fmtTs(l[0].t) + ')'); return; }
    function go() {
      toast('Đang backup…');
      K.FavBackup.make(function (r) {
        updateFavInfo();
        if (!r.ok) { toast('Không lưu được backup (bộ nhớ đầy). Hãy xoá bớt bản cũ trong Backup Center.'); return; }
        var outside = r.ext && r.ext.ok && r.ext.ok.length;
        toast('Đã backup ' + fmtTs(r.entry.t) + ': ' + favSummary(cur) + (outside ? ' · đã chép ra ngoài app (' + r.ext.ok.join(', ') + ') ✓' : ''));
        if (!outside) bigNotice('CHƯA CHÉP ĐƯỢC RA NGOÀI APP!', 'Backup này chỉ nằm trong app',
          'Nếu gỡ app thì backup sẽ MẤT. TV không cho ghi file ra thư mục ngoài app. Hãy cắm USB vào TV rồi bấm Sao lưu lại, hoặc bấm Kiểm tra trong Backup Center.');
      });
    }
    if (l.length >= K.FavBackup.MAX) {
      confirmRemove('ĐÃ ĐỦ ' + K.FavBackup.MAX + ' BẢN BACKUP', 'Bản cũ nhất sẽ bị xoá: ' + fmtTs(l[l.length - 1].t),
        'Để lấy chỗ cho bản mới, bản cũ nhất sẽ bị xoá và không lấy lại được. Muốn giữ bản đó hãy bấm GIỮ LẠI rồi xoá bản khác trong Backup Center.', go, 'BACKUP');
    } else go();
  }
  /** Nut "Khoi phuc": 0 ban -> bao; 1 ban -> hoi xac nhan luon; nhieu ban -> mo Backup Center de chon. */
  function restoreFavs() {
    var l = K.FavBackup.list();
    if (!l.length) { toast('Chưa có bản backup nào. Hãy bấm Sao lưu trước.'); return; }
    if (l.length === 1) { askRestoreBackup(l[0]); return; }
    openBackupCenter();
    toast('Chọn bản backup muốn khôi phục');
  }
  function askRestoreBackup(b) {
    var cur = K.FavBackup.counts();
    confirmRemove('KHÔI PHỤC BẢN BACKUP NÀY?', fmtTs(b.t) + ' · ' + favSummary(K.FavBackup.summary(b)),
      'Yêu thích hiện tại (' + favSummary(cur) + ') sẽ bị thay bằng bản backup này. Muốn giữ bản hiện tại, hãy bấm GIỮ LẠI rồi bấm Sao lưu trước.',
      function () { doRestoreBackup(b); }, 'KHÔI PHỤC');
  }
  function doRestoreBackup(b) {
    if (bcSheet) { bcSheet.close(); bcSheet = null; }
    if (!K.FavBackup.restore(b.id)) { toast('Không tìm thấy bản backup này'); return; }
    favs = K.Favs.load(); favChans = K.FavChans.load(); favPls = K.FavPls.load();
    C.bumpFavVersion(); refreshHearts(); refreshQueue(); renderNowFav();
    if (favMode) renderFavs(0, true);
    toast('Đã khôi phục bản ' + fmtTs(b.t) + ': ' + favSummary(K.FavBackup.summary(b)));
  }
  function askRemoveBackup(b) {
    confirmRemove('XOÁ BẢN BACKUP NÀY?', fmtTs(b.t) + ' · ' + favSummary(K.FavBackup.summary(b)),
      'Bản backup sẽ bị xoá hẳn, không lấy lại được. Yêu thích hiện tại không bị ảnh hưởng.',
      function () { K.FavBackup.remove(b.id); updateFavInfo(); toast('Đã xoá bản backup ' + fmtTs(b.t)); openBackupCenter(); }, 'XOÁ');
  }
  /** Popup xem cac ban backup theo ngay: moi ban 1 hang, co nut Khoi phuc va Xoa. */
  function openBackupCenter() {
    if (bcSheet) { bcSheet.close(); bcSheet = null; }
    var l = K.FavBackup.list();
    var body = mk('div');
    body.appendChild(mk('h2', '', 'Backup Center'));
    body.appendChild(mk('div', 'muted', l.length ? l.length + ' bản backup · mới nhất ở trên · tối đa ' + K.FavBackup.MAX + ' bản' : 'Chưa có bản backup nào. Đóng popup này và bấm nút Sao lưu để tạo.'));
    var extEl = mk('div', 'muted', esc(extText() || 'Bản sao ngoài app (còn khi gỡ app): chưa kiểm tra. Bấm “Kiểm tra bản sao ngoài app” bên dưới.'));
    body.appendChild(extEl);
    var box = mk('div', 'bcbox'), first = null;
    l.forEach(function (b, i) {
      var row = mk('div', 'bkrow'), inf = mk('div', 'bkinf');
      inf.appendChild(mk('div', 'bkd', esc(fmtTs(b.t)) + (i === 0 ? ' · mới nhất' : '')));
      inf.appendChild(mk('div', 'bkc', esc(favSummary(K.FavBackup.summary(b)))));
      row.appendChild(inf);
      var rs = sbtn('Khôi phục', '', function () { askRestoreBackup(b); });
      var dl = sbtn('Xoá', 'red', function () { askRemoveBackup(b); });
      row.appendChild(rs); row.appendChild(dl);
      if (!first) first = rs;
      box.appendChild(row);
    });
    if (l.length) body.appendChild(box);
    var ck = sbtn('Kiểm tra bản sao ngoài app', '', function () {
      extEl.textContent = 'Đang kiểm tra…';
      K.FavBackup.check(function (rs) {
        extEl.textContent = rs.length ? 'Ngoài app → ' + rs.map(function (r) { return r.label + ': ' + (r.n ? r.n + ' bản (mới nhất ' + fmtTs(r.t) + ')' : 'không có'); }).join(' · ') : 'TV không cho truy cập thư mục ngoài app: backup sẽ MẤT nếu gỡ app';
        updateFavInfo();
      });
    });
    body.appendChild(ck);
    var cl = sbtn('Đóng', '', function () { if (bcSheet) { bcSheet.close(); bcSheet = null; } });
    body.appendChild(cl);
    bcSheet = sheet(body, { width: 900, focus: first || cl, onClose: function () { bcSheet = null; } });
  }

  /* ---------------------------------------------------------------- xac nhan xoa (to, do, giua man hinh) */
  function confirmRemove(title, name, note, yes, yesLabel, onCancel) {
    var body = mk('div');
    body.innerHTML = '<div class="ct">' + esc(title) + '</div><div class="cn">' + esc(name) + '</div><div class="cs">' + esc(note) + '</div>';
    var d, keep;
    var row = mk('div', 'row2');
    row.appendChild(sbtn(yesLabel || 'XOÁ', 'red', function () { d.close(); yes(); }));
    keep = sbtn('GIỮ LẠI', '', function () { d.close(); if (onCancel) onCancel(); });
    row.appendChild(keep);
    body.appendChild(row);
    d = sheet(body, { width: 900, focus: keep });
    d.el.classList.add('cdel');
  }
  function askRemoveFav(h, keepFocus, qFocus) {
    confirmRemove('BỎ YÊU THÍCH VIDEO NÀY?', h.title, 'Video sẽ bị xoá khỏi mục Video trong Yêu thích.', function () {
      if (qFocus) pendingQFocus = qFocus;
      if (keepFocus) skipGridFocus = true;
      try { removeFav(h); } finally { skipGridFocus = false; }
    });
  }
  function askRemoveFavChan(h) { confirmRemove('BỎ ĐĂNG KÝ KÊNH NÀY?', h.title, 'Kênh sẽ bị xoá khỏi mục Kênh đăng ký (trong Yêu thích).', function () { removeFavChan(h); }); }
  function askRemoveFavPl(e) {
    confirmRemove('XOÁ DANH SÁCH PHÁT NÀY?', e.name, e.kind === 'list' ? 'Danh sách đã lưu (' + e.items.length + ' bài) sẽ bị xoá hẳn.' : 'Playlist sẽ bị xoá khỏi tab Danh Sách Phát trong Yêu thích.', function () { removeFavPl(e); });
  }

  function addHit(h, priority) {
    var r = C.addFromTv(h.videoId, h.title, h.channel, h.durationSec, priority);
    toast(r === 0 ? 'Đang phát: ' + h.title : r === 1 ? (priority ? 'Đã thêm lên đầu hàng đợi' : 'Đã thêm vào hàng đợi') : r === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đã đầy');
  }

  function doTvSearch(raw) {
    var q = String(raw || '').trim();
    if (!q) return;
    hideSug();
    if (q.indexOf('youtu') >= 0 && K.parseVideoId(q)) { addFromLink(q); return; }
    var plId = K.parsePlaylistId(q);   // link playlist hoac ma playlist (phan sau list=) -> mo danh sach
    if (plId) { openPlaylist({ videoId: plId }); return; }
    K.SearchHist.add(q);
    syncCatToQuery(q);
    noteGenre(q);
    tvSearch(q);
  }

  /* ---------------------------------------------------------------- goi y khi go + lich su tim kiem */
  var sugBox = null, sugKb = null, sugRows = null, sugTok = 0, sugTimer = null, sugHideTimer = null;
  var kbOn = false, kbStack = [];                       // kbOn: dang mo bo chon cum tu (khong can ban phim TV)
  /* Thanh chu de xo xuong cung o nhap chu (khi ban phim TV hien): bam la tim/mo ngay. Chu de nao bo di duoc thi sua danh sach nay. */
  var TOPICS = [
    { n: 'Gợi ý cho bạn', sug: true },
    { n: 'Âm nhạc', q: 'nhạc hot hôm nay' }, { n: 'Game', q: 'game hay nhất gameplay' }, { n: 'Tin tức', q: 'tin tức mới nhất hôm nay' },
    { n: 'Thể thao', q: 'thể thao bóng đá mới nhất' }, { n: 'Trực tiếp', q: 'trực tiếp live' }, { n: 'Làm đẹp', q: 'làm đẹp trang điểm skincare' },
    { n: 'Học tập', q: 'học tập bài giảng' }, { n: 'Phim', q: 'phim hay mới nhất' }, { n: 'Hài', q: 'hài hước giải trí' },
    { n: 'Nấu ăn', q: 'nấu ăn món ngon' }, { n: 'Du lịch', q: 'du lịch khám phá' }, { n: 'Công nghệ', q: 'công nghệ review' },
    { n: 'Thiếu nhi', q: 'thiếu nhi hoạt hình' }
  ];
  var sugTopics = null, sugTyped = false, sugQuiet = false;                 // sugTyped: da go chu -> an thanh chu de de nhuong cho goi y
  /* ---- Khi KARAOKE dang BAT: tro vao o tim kiem -> hien hang chip the loai karaoke thay cho thanh chu de thuong.
        Chon chip = tim "<chu dang go> + the loai" (vd "cong tuan" + Tone Nam); Tat ca = bo the loai, chi con chu dang go; Da hat = mo danh sach bai da phat.
        Muon them / bo the loai: sua danh sach nay (q = cum chen them vao cau tim). ---- */
  var KARA_CHIPS = [
    { n: 'Tất cả', all: true }, { n: 'Đã hát', played: true },
    { n: 'Tone Nam', q: 'tone nam' }, { n: 'Tone Nữ', q: 'tone nữ' }, { n: 'Song ca', q: 'song ca' }, { n: 'Bolero', q: 'bolero' },
    { n: 'Remix', q: 'remix' }, { n: 'Nhạc trẻ', q: 'nhạc trẻ' }, { n: 'Tiền chiến', q: 'tiền chiến' }, { n: 'Dân ca', q: 'dân ca' },
    { n: 'Thánh ca', q: 'thánh ca' }, { n: 'Mùa xuân', q: 'mùa xuân' },
    { n: 'Nhạc vàng', q: 'nhạc vàng' }, { n: 'Trữ tình', q: 'trữ tình' }, { n: 'Quê hương', q: 'quê hương' }, { n: 'Nhạc Trịnh', q: 'nhạc trịnh' },
    { n: 'Nhạc đỏ', q: 'nhạc đỏ' }, { n: 'Cải lương', q: 'cải lương' }, { n: 'Nhạc Hoa', q: 'nhạc hoa' }, { n: 'Thiếu nhi', q: 'thiếu nhi' },
    { n: 'Giáng sinh', q: 'giáng sinh' }, { n: 'Beat chuẩn', q: 'beat chuẩn' }
  ];
  var topicsSig = '';
  /** Tach cau dang co trong o tim kiem thanh {chu goc, the loai karaoke o cuoi cau (neu co)}. */
  function karaSplit() {
    var w = $('searchEt').value.trim().split(/\s+/).filter(Boolean);
    for (var i = 0; i < KARA_CHIPS.length; i++) {
      var t = KARA_CHIPS[i]; if (!t.q) continue;
      var k = t.q.split(' ').length;
      if (w.length >= k && K.norm(w.slice(-k).join(' ')) === K.norm(t.q)) return { base: w.slice(0, w.length - k).join(' '), chip: i };
    }
    return { base: w.join(' '), chip: -1 };
  }
  function pickKaraChip(t) {
    hideSug(); try { $('searchEt').blur(); } catch (e) { }
    if (t.played) { showPlayed(); return; }
    var base = karaSplit().base, q = t.all ? (base || 'karaoke') : (base ? base + ' ' + t.q : t.q);
    $('searchEt').value = t.all ? base : q;
    syncCatToQuery(q); tvSearch(q);
  }
  /** Ve lai hang chip chu de (thuong / karaoke). Chi ve lai khi doi che do hoac doi chip dang chon; dang tro vao 1 chip thi khong ve de khoi mat con tro. */
  function buildTopics() {
    if (!sugTopics) return;
    var kara = C.karaoke(), act = kara ? karaSplit().chip : -1;
    if (kara && act < 0) act = 0;                                  // chua chon the loai nao = Tat ca
    var sig = (kara ? 'k' : 'n') + act;
    if (sig === topicsSig && sugTopics.firstChild) return;
    var a = document.activeElement; if (a && sugTopics.contains(a)) return;
    topicsSig = sig; sugTopics.innerHTML = '';
    if (kara) {
      KARA_CHIPS.forEach(function (t, i) {
        var c = navify(mk('div', 'tpchip kara' + (i === act ? ' on' : ''), esc(t.n))); on(c, 'click', function () { pickKaraChip(t); }); sugTopics.appendChild(c);
      });
    } else {
      TOPICS.forEach(function (t) {
        var c = navify(mk('div', 'tpchip' + (t.sug ? ' sug' : ''), esc(t.n))); on(c, 'click', function () { pickTopic(t); }); sugTopics.appendChild(c);
      });
    }
  }
  function topicsShown() { return !!sugTopics && sugTopics.style.display === 'flex'; }
  function pickTopic(t) {
    hideSug(); try { $('searchEt').blur(); } catch (e) { }
    if (t.sug) { showSuggestHome(); return; }
    $('searchEt').value = t.q; syncCatToQuery(t.q); noteGenre(t.q); tvSearch(t.q);
  }
  var KB_PHRASES = ['nhạc', 'remix', 'karaoke', 'lyrics', 'live', 'hay nhất', 'không lời', 'mới nhất'];
  function sugVisible() { return !!sugBox && sugBox.style.display === 'block'; }
  function hideSug() { sugTok++; clearTimeout(sugTimer); kbOn = false; kbStack = []; if (sugBox) sugBox.style.display = 'none'; }
  function sugCheckHide() {
    clearTimeout(sugHideTimer);
    sugHideTimer = setTimeout(function () {
      var a = document.activeElement;
      if (a === $('searchEt') || (sugBox && sugBox.contains(a))) return;
      hideSug();
    }, 150);
  }
  function pickSugText(t) {
    $('searchEt').value = t; hideSug(); doTvSearch(t);
  }
  function ensureSug() {
    if (sugBox) return;
    sugBox = mk('div'); sugBox.id = 'sugBox'; sugBox.setAttribute('data-nav-trap', '1');
    on(sugBox, 'focusout', sugCheckHide);
    sugKb = mk('div'); sugKb.id = 'sugKb';
    sugTopics = mk('div'); sugTopics.id = 'sugTopics';
    sugRows = mk('div'); sugRows.id = 'sugRows';
    sugBox.appendChild(sugKb); sugBox.appendChild(sugTopics); sugBox.appendChild(sugRows);
    $('stage').appendChild(sugBox);
    buildTopics();
  }
  function renderSug(q, rows) {
    ensureSug();
    if (!kbOn && !sugTyped) buildTopics();
    var showTp = !kbOn && !sugTyped;
    if (!rows.length && !kbOn && !showTp) { sugBox.style.display = 'none'; return; }
    var sf = $('searchField'), r = sf.getBoundingClientRect(), s = stageScale();
    sugBox.style.left = Math.round((r.left - s.x) / s.s + 20) + 'px';
    sugBox.style.top = Math.round((r.bottom - s.y) / s.s + 14) + 'px';
    sugBox.style.width = Math.round(r.width / s.s - 40) + 'px';
    sugKb.style.display = kbOn ? 'flex' : 'none';
    sugTopics.style.display = showTp ? 'flex' : 'none';
    sugRows.innerHTML = '';
    rows.forEach(function (o, i) {
      var row, tx, icon, tag = '';
      if (o.hit) { icon = o.hit.fav ? 'heart' : 'note'; tx = o.hit.title; tag = '<span class="sg">' + (o.hit.fav ? 'Yêu thích' : 'Đã nghe') + '</span>'; }
      else { icon = o.hist ? 'replay' : 'search'; tx = o.text; if (o.habit) tag = '<span class="sg">' + esc(o.habit) + '</span>'; if (o.hist) tag = '<span class="sg sg1">Đã tìm</span><span class="sg sg2">Giữ OK: ghim</span>'; }
      row = navify(mk('div', 'sugrow' + (o.hit ? ' hit' : ''), I(icon) + '<span class="st">' + esc(tx) + '</span>' + tag), !!o.hist);
      if (i === 0 && !kbOn && !showTp) row.setAttribute('data-nav-up', 'searchEt');
      on(row, 'click', function () {
        if (o.hit) { hideSug(); addHit(o.hit, false); } else pickSugText(o.text);
      });
      if (o.hist) on(row, 'longpress', function () { showSugMenu(o.text); });      // giu OK tren cum da tim -> ghim thanh the loai
      sugRows.appendChild(row);
    });
    sugBox.style.display = 'block';
    if (kbOn) markKbTop();
    if (showTp) markTopicsTop();
  }
  /** Hang chip tren cung cua bo chon: bam LEN quay ve o tim kiem. */
  function markKbTop() {
    var chips = sugKb.querySelectorAll('.kbchip'), top = 1e9, i;
    for (i = 0; i < chips.length; i++) top = Math.min(top, chips[i].offsetTop);
    for (i = 0; i < chips.length; i++) {
      if (chips[i].offsetTop === top) chips[i].setAttribute('data-nav-up', 'searchEt'); else chips[i].removeAttribute('data-nav-up');
    }
  }
  /** Hang chu de tren cung: bam LEN quay ve o tim kiem. */
  function markTopicsTop() {
    var chips = sugTopics.querySelectorAll('.tpchip'), top = 1e9, i;
    for (i = 0; i < chips.length; i++) top = Math.min(top, chips[i].offsetTop);
    for (i = 0; i < chips.length; i++) {
      if (chips[i].offsetTop === top) chips[i].setAttribute('data-nav-up', 'searchEt'); else chips[i].removeAttribute('data-nav-up');
    }
  }
  /** Ten ca si/kenh nguoi dung hay gap: vua phat (Da phat) + hay nghe + hop khung gio nay, khong trung, bo kenh da chan. */
  function habitChannels() {
    var out = [], seen = {};
    function add(n, tag) { var k = K.norm(n || '').trim(); if (!k || seen[k] || K.Dislike.blockedName(n)) return; seen[k] = 1; out.push({ name: n, tag: tag }); }
    try {
      K.Played.channels(2).forEach(function (n) { add(n, 'Vừa nghe'); });
      var by = {}, slot = K.History.slotNow();
      K.History.forSlot(slot, 8).forEach(function (e) { if (e.c) by[e.c] = (by[e.c] || 0) + e.s[slot]; });
      Object.keys(by).sort(function (x, y) { return by[y] - by[x]; }).slice(0, 2).forEach(function (n) { add(n, 'Hợp giờ này'); });
      K.History.topChannels(6).forEach(function (c) { if (c.plays >= 2) add(c.name, 'Ca sĩ hay nghe'); });
    } catch (e) { }
    return out;
  }
  /** Gợi ý theo thói quen khi vừa mở bàn phím (chưa gõ gì), tối đa 6 dòng, mỗi dòng có nhãn lý do:
   *  hợp giờ này · hay tìm · vừa nghe · ca sĩ hay nghe · ghép ca sĩ + từ hay thêm (vd "Sơn Tùng remix"). */
  function habitSearches(recent) {
    var out = [], used = {}, MAXH = 6;
    (recent || []).forEach(function (t) { used[K.norm(t).trim()] = 1; });
    function add(t, tag) { t = K.clean(t, 60); var k = K.norm(t).trim(); if (!t || !k || used[k] || out.length >= MAXH) return; used[k] = 1; out.push({ t: t, tag: tag }); }
    try {
      var slot = K.History.slotNow(), cnt = K.store.get('shcnt', {}) || {};
      K.SearchHist.slotTop(slot, 2).forEach(function (t) { add(t, 'Hợp giờ này'); });
      var chans = habitChannels();
      chans.filter(function (c) { return c.tag === 'Hợp giờ này'; }).slice(0, 1).forEach(function (c) { add(c.name, c.tag); });
      K.SearchHist.list().filter(function (t) { return (cnt[K.norm(t).trim()] || 0) >= 2; })
        .sort(function (a, b) { return (cnt[K.norm(b).trim()] || 0) - (cnt[K.norm(a).trim()] || 0); }).slice(0, 2).forEach(function (t) { add(t, 'Hay tìm'); });
      chans.filter(function (c) { return c.tag === 'Vừa nghe'; }).slice(0, 1).forEach(function (c) { add(c.name, c.tag); });
      var mods = K.SearchHist.mods(3), lead = chans[0];
      if (lead && mods.length) {
        var nl = K.norm(lead.name);
        for (var i = 0; i < mods.length; i++) if (nl.indexOf(K.norm(mods[i])) < 0) { add(lead.name + ' ' + mods[i], 'Ghép theo thói quen'); break; }
      }
      var qo = quickOrder(); if (qo.pushed) qo.list.filter(function (o) { return o.top; }).slice(0, 1).forEach(function (o) { add(o.c.q, 'Thể loại hợp giờ'); });
      chans.forEach(function (c) { add(c.name, c.tag); });
    } catch (e) { }
    return out;
  }
  /** Đã gõ vài chữ: thêm ca sĩ quen khớp chữ đang gõ + ghép chữ đang gõ với từ người dùng hay thêm (tối đa 3 dòng). */
  function typedHabit(q, taken) {
    var out = [], nq = K.norm(q).trim(), used = {};
    (taken || []).forEach(function (t) { used[K.norm(t).trim()] = 1; });
    if (!nq) return out;
    used[nq] = 1;
    function add(t, tag) { var k = K.norm(t).trim(); if (!k || used[k] || out.length >= 3) return; used[k] = 1; out.push({ t: K.clean(t, 80), tag: tag }); }
    try {
      habitChannels().forEach(function (c) { if (K.norm(c.name).indexOf(nq) >= 0) add(c.name, c.tag === 'Vừa nghe' ? 'Vừa nghe' : 'Ca sĩ hay nghe'); });
      if (nq.length >= 2) K.SearchHist.mods(3).forEach(function (m) { if (nq.split(' ').indexOf(K.norm(m)) < 0) add(q.trim() + ' ' + m, 'Bạn hay thêm “' + m + '”'); });
    } catch (e) { }
    return out;
  }
  /** Go chu -> hien ngay bai khop + cum da tim, roi them goi y cua YouTube khi mang tra loi. Rong -> cac cum tim gan day. */
  function showSug() {
    if (stack.length || fullscreen) { hideSug(); return; }
    var inp = $('searchEt'), q = inp.value.trim(), tok = ++sugTok;
    clearTimeout(sugTimer);
    var panel = !kbOn && !sugTyped;                      // bang chip vua hien (chua go chu): hien cac tim kiem gan nhat ngay duoi bang, chon duoc bang remote
    var hits = panel ? [] : K.Suggest.local(q, favs, kbOn ? 2 : 3);
    var hist = panel ? K.SearchHist.list().slice(0, 4) : K.SearchHist.match(q, q ? 2 : (kbOn ? 4 : 8));
    var habit = panel ? habitSearches(hist) : (q && !kbOn ? typedHabit(q, hist) : []);
    function build(sugs) {
      var rows = [], seen = {};
      hits.forEach(function (h) { rows.push({ hit: h }); });
      hist.forEach(function (t) { seen[t.toLowerCase()] = 1; rows.push({ text: t, hist: true }); });
      habit.forEach(function (o) { if (!seen[o.t.toLowerCase()]) { seen[o.t.toLowerCase()] = 1; rows.push({ text: o.t, habit: o.tag }); } });
      (sugs || []).forEach(function (t) { if (!seen[t.toLowerCase()] && t.toLowerCase() !== q.toLowerCase()) { seen[t.toLowerCase()] = 1; rows.push({ text: t }); } });
      renderSug(q, rows.slice(0, kbOn ? 5 : 10));
    }
    build(null);
    if (q.length < 2 || panel) return;
    sugTimer = setTimeout(function () {
      K.Suggest.fetch(q).then(function (sugs) {
        if (tok !== sugTok || (sugRows && sugRows.contains(document.activeElement))) return;     // da go tiep / dang chon thi khong ve lai
        build(sugs);
      }, function () { });
    }, 250);
  }

  /* ---- Bo chon cum tu: nut ban phim canh o tim kiem. Chon ca si + cum hay dung, khong can mo ban phim TV. */
  function buildKb() {
    sugKb.innerHTML = '';
    function chip(text, cls, fn) {
      var c = navify(mk('div', 'kbchip' + (cls ? ' ' + cls : ''), esc(text))); on(c, 'click', fn); sugKb.appendChild(c); return c;
    }
    var shown = {};
    habitChannels().slice(0, 6).forEach(function (c) { shown[K.norm(c.name)] = 1; chip(c.name, 'sing', function () { kbAdd(c.name); }); });   // ca si/kenh: vua nghe, hop gio nay, hay nghe (tu hoc)
    var phr = K.SearchHist.mods(4).concat(KB_PHRASES), pseen = {};
    phr.forEach(function (p) { var k = K.norm(p); if (pseen[k]) return; pseen[k] = 1; chip(p, '', function () { kbAdd(p); }); });   // tu hay them len truoc, roi cac tu mac dinh
    chip('⌫ Xoá chữ', 'ctl', kbBack);
    chip('XOÁ HẾT', 'ctl', kbClear);
    chip('TÌM', 'go', function () {
      var v = $('searchEt').value.trim();
      if (!v) { toast('Chọn vài từ trước đã'); return; }
      doTvSearch(v);
    });
  }
  function kbAdd(p) {
    var inp = $('searchEt'), v = inp.value.trim();
    if (v && (' ' + K.norm(v) + ' ').indexOf(' ' + K.norm(p) + ' ') >= 0) { toast('Đã có “' + p + '”'); return; }
    inp.value = v ? v + ' ' + p : p; kbStack.push(p);
    showSug();
  }
  function kbBack() {
    var inp = $('searchEt'), v = inp.value.trim(), p = kbStack.pop();
    if (p && v.slice(-p.length) === p) v = v.slice(0, v.length - p.length).trim();
    else v = v.replace(/\s*\S+$/, '');
    inp.value = v; showSug();
  }
  function kbClear() { $('searchEt').value = ''; kbStack = []; showSug(); }
  function openPicker() {
    if (stack.length || fullscreen) return;
    ensureSug();
    kbOn = true; kbStack = [];
    buildKb(); showSug();
    var f = sugKb.querySelector('.kbchip'); if (f) N.focus(f);
  }

  /* ---- Giu OK tren cum da tim: ghim thanh the loai (nam san trong Danh Muc va Trang chu) */
  function pinCat(t) {
    var name = K.clean(t, 40), low = name.toLowerCase();
    if (!name) return;
    if (cats.some(function (c) { return c.q.toLowerCase() === low || c.name.toLowerCase() === low; })) { toast('“' + name + '” đã có trong Danh Mục'); return; }
    cats.unshift({ name: name, q: t, custom: true }); K.Cats.save(cats);
    if (selCat >= 0) selCat++;
    toast('Đã ghim “' + name + '” vào Danh Mục — bấm là tìm ngay');
    if (homeMode) renderHome();
  }
  function unpinCat(t) {
    var low = String(t).toLowerCase(), idx = -1;
    cats.forEach(function (c, i) { if (idx < 0 && c.custom && c.q.toLowerCase() === low) idx = i; });
    if (idx < 0) return;
    cats.splice(idx, 1); K.Cats.save(cats);
    selCat = selCat === idx ? -1 : selCat > idx ? selCat - 1 : selCat;
    toast('Đã bỏ ghim “' + t + '”');
    if (homeMode) renderHome();
  }
  function showSugMenu(t) {
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(t)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    var low = t.toLowerCase(), pinned = cats.some(function (c) { return c.q.toLowerCase() === low; });
    first = pinned ? item('Bỏ ghim khỏi Danh Mục', '', 'trash', function () { unpinCat(t); })
                   : item('Ghim thành thể loại', 'red', 'plus', function () { pinCat(t); });
    item('Tìm ngay', '', 'search', function () { pickSugText(t); });
    item('Xoá khỏi lịch sử tìm', '', 'close', function () { K.SearchHist.remove(t); toast('Đã xoá khỏi lịch sử tìm'); });
    d = sheet(body, { width: 560, focus: first });
  }
  function tvSearch(q) { if (q.indexOf('ch:') !== 0) chFromFav = false; leaveFavMode(); leaveHomeMode(); C.tvSearch(q); }

  function toggleKaraokeFromTv() {
    var on_ = !C.karaoke();
    C.setKaraoke(on_);
    toast(on_ ? 'Karaoke: BẬT — mọi tìm kiếm tự thêm chữ karaoke' : 'Karaoke: TẮT');
    var q = C.search().query.trim();
    if (q) tvSearch(q);
  }

  function openPlaylist(h) {
    var cur = C.search().query;
    if (!K.SearchService.isSubQuery(cur)) plReturn = cur || null;
    tvSearch('pl:' + h.videoId);
  }
  function openChannel(h) {
    var cur = C.search().query;
    chFromFav = favMode;
    if (!K.SearchService.isSubQuery(cur)) plReturn = cur || null;
    tvSearch('ch:' + h.videoId);
  }
  function addPlaylist(h) {
    toast('Đang thêm danh sách phát…');
    K.SearchService.playlistVideos(h.videoId, 1000).then(function (hits) {
      var n = C.addMany(hits, 'TV');
      toast(n > 0 ? 'Đã thêm ' + n + ' bài vào hàng đợi' : 'Không thêm được bài nào (đã có trong hàng đợi?)');
    }, function () { toast('Không mở được danh sách phát'); });
  }
  function goHome() {
    closeAllSheets();
    var sv = C.search();
    if (favMode) {
      leaveFavMode();
      if (favFromHome) { favFromHome = false; showHome(); return; }
      syncCatToQuery(sv.query); renderSearch(sv);
    }
    else if (chFromFav && K.SearchService.isSubQuery(sv.query)) { chFromFav = false; showFavorites(); }
    else if (K.SearchService.isSubQuery(sv.query) && plReturn) { var b = plReturn; plReturn = null; tvSearch(b); }
    if (cardViews.length && !fullscreen) setTimeout(function () { N.focus(cardViews[0]); }, 10);
  }

  /* ---------------------------------------------------------------- Trang chu tu hoc */
  /* Khong can dang nhap YouTube: app nho bai ban nghe tren TV (K.History) roi hien san o day -> it phai go phim.
     Cac muc: the loai/Yeu thich (chip) · Nghe gan day · Nghe nhieu nhat · Bai moi tu kenh yeu thich · Goi y cho ban. */
  var homeSecs = {}, homeFocusSug = false;
  /** Chip "Goi y cho ban" o o tim kiem: ve Trang chu va dua con tro toi muc Goi y cho ban. */
  function showSuggestHome() { homeFocusSug = true; goHomeScreen(); }
  function homeCount() { var n = cols(); return n === 1 ? 5 : n * 3; }
  function hasHomeData() { return K.History.count() > 0 || favs.length > 0 || favChans.length > 0 || favPls.length > 0; }

  function goHomeScreen() {
    closeAllSheets();
    if (favMode) { leaveFavMode(); favFromHome = false; }
    chFromFav = false;
    showHome();
  }
  function showHome() {
    if (favMode) leaveFavMode();
    homeMode = true; homeQuery = C.search().query;
    renderHome();
  }
  function leaveHomeMode() {
    if (!homeMode) return;
    homeMode = false; homeSecs = {}; resetGrid();
  }
  function reindexHome() {
    cardViews = [].slice.call($('grid').querySelectorAll('.card'));
    cardViews.forEach(function (cv, i) { cv._idx = i; });
  }
  function fillSection(sec, hits) {
    var body = sec.querySelector('.hbody');
    var lost = body.contains(document.activeElement);
    body.innerHTML = '';
    var n = cols(), cw = cardW(), list = hits.slice(0, homeCount());
    for (var i = 0; i < list.length; i += n) {
      var row = mk('div', 'grow');
      for (var k = 0; k < n && i + k < list.length; k++) row.appendChild(makeCard(list[i + k], 1000 + i + k, cw));
      body.appendChild(row);
    }
    reindexHome();
    if (lost && !fullscreen && !stack.length) { var f = body.querySelector('.card'); if (f) N.focus(f); }
  }
  function addSection(key, title, sub, hits) {
    var sec = mk('div', 'hsec');
    sec.appendChild(mk('div', 'hhead', '<span class="ht">' + esc(title) + '</span>' + (sub ? '<span class="hs">' + esc(sub) + '</span>' : '')));
    sec.appendChild(mk('div', 'hbody'));
    $('grid').appendChild(sec);
    homeSecs[key] = sec;
    if (hits) fillSection(sec, hits);
    else sec.querySelector('.hbody').appendChild(mk('div', 'hnote', 'Đang tải…'));
    return sec;
  }
  /** Muc "Goi y cho ban" DUNG CHUNG cho Trang chu va dau ket qua tim kiem (mot cach tai, mot kieu the, tai them khong gioi han).
   *  opts.rows: so hang hien luc dau (0 = hien het, dung cho Trang chu); opts.live(): false thi bo qua ket qua (da roi trang do);
   *  opts.focus: tai xong thi dua con tro vao the dau. Danh sach chi dai them o cuoi nen chi them the moi, khong ve lai -> khong mat con tro. */
  function mountSug(host, opts) {
    var sec = mk('div', 'hsec sugsec');
    sec.appendChild(mk('div', 'hhead', '<span class="ht">Gợi ý cho bạn</span><span class="hs">đang hot + bài giống bài bạn hay nghe</span>'));
    var body = mk('div', 'hbody'); body.appendChild(mk('div', 'hnote', 'Đang tải gợi ý…')); sec.appendChild(body);
    var mb = navify(mk('div', 'more', '')); mb.style.display = 'none'; sec.appendChild(mb);
    sec._more = mb; sec._items = []; sec._built = 0; sec._rows = opts.rows || 0; sec._opts = opts; sec._want = !!opts.focus;
    on(mb, 'click', function () { sugMore(sec, true); });
    on(mb, 'focus', function () { if (!sec._rows) sugMore(sec, false); });       // Trang chu: keo xuong toi nut la tu tai them
    host.appendChild(sec);
    if (!opts.rows) homeSecs.sug = sec;
    K.Home.load('sug', favChans, favs, function (items, st) {
      if (!sec.parentNode || (opts.live && !opts.live())) return;
      if (items && items.length) setSugItems(sec, items);
      else if (!sec._items.length) {
        if (opts.onEmpty) opts.onEmpty(sec);
        else body.innerHTML = '<div class="hnote">Chưa tải được gợi ý — kiểm tra mạng rồi bấm nút “Gợi ý cho bạn” để thử lại</div>';
      }
    });
    return sec;
  }
  /** Dua danh sach moi vao muc: neu chi dai them o cuoi thi them the moi, con lai ve lai (giu con tro o cung vi tri). */
  function setSugItems(sec, items) {
    var old = sec._items, same = old.length <= items.length && old.every(function (h, i) { return h.videoId === items[i].videoId; });
    var fa = document.activeElement, fi = fa && fa._sec === sec ? fa._sidx : -1;
    var body = sec.querySelector('.hbody');
    if (!same || !sec._built) { body.innerHTML = ''; sec._built = 0; }
    sec._items = items.slice();
    sugBuild(sec);
    if (fi >= 0 && !same) { var cs = body.querySelectorAll('.card'); if (cs.length && !stack.length && !fullscreen) N.focus(cs[Math.min(fi, cs.length - 1)]); }
    if (sec._want && !stack.length && !fullscreen) { sec._want = false; var f0 = body.querySelector('.card'); if (f0) { N.focus(f0); scrollToTop(sec); } }
  }
  /** Ve them the cho phan chua ve (toi da _rows hang neu co gioi han), roi cap nhat nut "tai them". */
  function sugBuild(sec) {
    var body = sec.querySelector('.hbody'), n = cols(), cw = cardW(), items = sec._items;
    var target = sec._rows ? Math.min(items.length, sec._rows * n) : items.length;
    if (sec._built < target && sec._built === 0) body.innerHTML = '';
    var row = body.lastChild && body.lastChild.className === 'grow' ? body.lastChild : null;
    for (var i = sec._built; i < target; i++) {
      if (!row || row.children.length >= n) { row = mk('div', 'grow'); body.appendChild(row); }
      var cv = makeCard(items[i], (sec._opts.base || 1000) + i, cw, true); cv._sec = sec; cv._sidx = i; row.appendChild(cv);
    }
    sec._built = target;
    if (homeMode) reindexHome();
    var mb = sec._more;
    mb.style.display = 'block';
    mb.textContent = sec._moreBusy ? 'Đang tải thêm…' : sec._built < items.length ? '▼  Xem thêm gợi ý' : '▼  Tải thêm gợi ý';
    if (sec._opts.rows === undefined || sec._opts.rows) { var sp = sec.parentNode; if (sp && sp.id === 'sugSec') sp.style.display = 'block'; }
    if (sugEl() && sugEl() === sec.parentNode) cardViews.slice(0, n).forEach(function (c) { c.removeAttribute('data-nav-up'); });   // bam LEN tu hang ket qua dau -> vao hang goi y
  }
  /** Cuon toi cuoi danh sach (gan het 2 hang) thi tu tai them. */
  function sugNearEnd(c) {
    var sec = c._sec;
    if (sec._rows || !sec.parentNode) return;
    if (c._sidx >= sec._items.length - cols() * 2) sugMore(sec, false);
  }
  /** Nut "Xem them / Tai them goi y": con bai da tai nhung chua hien thi thi hien them, het roi moi tai tu mang (hien dan theo tung dot ve). */
  function sugMore(sec, manual) {
    if (!sec.parentNode || sec._moreBusy) return;
    var n = cols();
    if (sec._rows && sec._built < sec._items.length) {            // dau ket qua tim kiem: mo rong them 2 hang
      sec._rows += 2; var wasMore = document.activeElement === sec._more; sugBuild(sec);
      if (wasMore) { var nx = sec.querySelectorAll('.card')[sec._built - 1]; if (nx) N.focus(nx); }
      return;
    }
    if (!manual && sec._doneAt && Date.now() - sec._doneAt < 15000) return;      // vua khong co gi moi: dung tai lien tuc khi chua den luc thu lai
    sec._moreBusy = true; sec._more.textContent = 'Đang tải thêm…';
    var got = 0, focusFirst = document.activeElement === sec._more;
    function add(batch) {
      if (!sec.parentNode || !batch.length) return;
      var first = sec._built;
      sec._items = sec._items.concat(batch); got += batch.length;
      if (sec._rows) sec._rows = Math.ceil(sec._items.length / n);
      sugBuild(sec);
      if (focusFirst && sec._built > first) { focusFirst = false; var cs = sec.querySelectorAll('.card'); if (cs[first]) N.focus(cs[first]); }   // dang o nut cuoi -> nhay xuong bai moi de cuon tiep
    }
    K.Home.more(sec._items, favs, add).then(function () { fin(null); }, function () { fin(true); });
    function fin(err) {
      sec._moreBusy = false; if (!sec.parentNode) return;
      sec._doneAt = got ? 0 : Date.now();
      var mb = sec._more;
      mb.textContent = got ? '▼  Tải thêm gợi ý' : err ? '⚠ Không tải được — bấm OK để thử lại' : 'Chưa có gợi ý mới — bấm OK để thử lại';
    }
  }
  function scrollToTop(el) {
    var gs = $('gridScroll'); if (!gs || !el) return;
    var r = el.getBoundingClientRect(), s = gs.getBoundingClientRect(), k = (s.height / gs.offsetHeight) || 1;
    gs.scrollTop += (r.top - s.top - 6) / k;
  }
  /** Nut "Goi y cho ban" canh nut Mix: nhay toi muc goi y ngay trong trang dang xem (Trang chu / dau ket qua tim kiem); khong co thi ve Trang chu. */
  function jumpSug() {
    var sec = homeMode ? homeSecs.sug : (sugEl() ? sugEl().querySelector('.sugsec') : null);
    if (!sec) { showSuggestHome(); return; }                           // trang nay chua co muc goi y (vd. Yeu thich) -> ve Trang chu, nhay toi muc do
    var c = sec.querySelector('.card');
    if (c) { N.focus(c); scrollToTop(sec); return; }
    sec._want = true; toast('Đang tải gợi ý…');                         // dang tai: xong se tu nhay toi
  }
  /** Muc can tai tu mang (Video moi tu kenh dang ky): hien ngay ban luu tam (neu co), tai xong thi thay bang ban moi. Loi va khong co gi de hien -> bo muc. */
  function loadHomeSection(kind, sec) {
    K.Home.load(kind, favChans, favs, function (items) {
      if (!homeMode || !sec.parentNode) return;
      if (items && items.length) { sec.setAttribute('data-ok', '1'); fillSection(sec, items); }
      else if (!sec.getAttribute('data-ok')) { sec.parentNode.removeChild(sec); delete homeSecs['new']; reindexHome(); }
    });
  }

  /** Mix cua toi: 1 bam la phat ngau nhien cac bai hay nghe + Yeu thich (thay hang doi, hoi xac nhan neu hang doi chua luu). */
  function playMyMix() {
    var list = K.Home.mix(favs, 40);
    if (!list.length) { toast('Chưa có bài nào để trộn. Hãy nghe vài bài hoặc thêm Yêu thích trước.'); return; }
    confirmReplace('Mix của tôi', function () {
      var n = C.replaceQueue(list, 'TV');
      toast(n > 0 ? '▶ Mix của tôi · ' + n + ' bài trộn từ bài bạn hay nghe' : 'Không tạo được Mix');
    });
  }

  /** Phat NGAU NHIEN (nut RND, giong STUBE Old): tron bai hay nghe + Yeu thich, phat vo han (het thi tu tron them). */
  function randomMix(have) {
    var skip = {}; (have || []).forEach(function (i) { skip[i] = 1; });
    var all = K.Home.mix(favs, 400), fresh = all.filter(function (h) { return !skip[h.videoId]; });
    return fresh.length ? fresh : all;
  }
  function playRandom() {
    var list = randomMix().slice(0, 60);
    if (!list.length) { toast('Chưa có bài nào để phát ngẫu nhiên. Hãy nghe vài bài hoặc thêm Yêu thích trước.', 4000); return; }
    var n = C.randomPlay(list);      // phat nhu STUBE Old: khong tao hang doi, bai da phat van vao "Da phat" / Lich su
    toast(n > 0 ? '🎲 Phát ngẫu nhiên (không vào hàng đợi) · tự trộn thêm khi hết' : 'Không tạo được danh sách ngẫu nhiên');
  }
  var randMoreBusy = false;
  /** Con it bai (kho nghe < 40): tai them bai MOI tuong tu thoi quen nghe (goi y theo bai hay nghe + Yeu thich), phat xen vao, khong lap lai bai da phat. */
  C.onRandRefill = function () {
    var all = K.Home.mix(favs, 400);
    if (all.length < 40 && !randMoreBusy) {
      randMoreBusy = true;
      K.Home.more(all.slice(0, 80), favs).then(function (l) { randMoreBusy = false; C.randAppend(l); }, function () { randMoreBusy = false; });
    }
    return all.slice(0, 40);
  };
  function renderRandom(on_) {
    var l = document.querySelectorAll('.rndbtn');
    for (var i = 0; i < l.length; i++) l[i].classList.toggle('kon', !!on_);
  }

  /** Hang "Mix cua toi" + "Tim nhanh": nam tren cung Trang chu va cung hien tren dau ket qua tim kiem de bam LEN la toi (khong phai ve Trang chu). */
  var qbarSig = '', lastQuickName = '';
  function buildQuickBar(c) {
    var chips = mk('div', 'hchips');
    var mx = navify(mk('div', 'hchip mix', I('play') + '<span>Mix của tôi</span>')); on(mx, 'click', playMyMix); chips.appendChild(mx);
    var sb = navify(mk('div', 'hchip sugbtn', I('note') + '<span>Gợi ý cho bạn</span>')); on(sb, 'click', jumpSug); chips.appendChild(sb);
    c.appendChild(chips);
    var qo = quickOrder();
    var qrow = mk('div', 'hchips hquick');
    qrow.appendChild(mk('span', 'hlab', 'Tìm nhanh' + (qo.pushed ? ' · hợp ' + K.History.SLOT_NAMES[qo.slot] : '')));
    qo.list.forEach(function (o) {
      var qc = o.c, qi = o.i;
      var q = navify(mk('div', 'hchip q', I('search') + '<span>' + esc(qc.n) + '</span>'), true);
      on(q, 'click', function () { runQuick(qc); });
      on(q, 'longpress', function () { showQuickMenu(qi); });
      qrow.appendChild(q);
    });
    var qadd = navify(mk('div', 'hchip q add', I('plus'))); on(qadd, 'click', function () { quickDialog(-1); }); qrow.appendChild(qadd);
    c.appendChild(qrow);
    return mx;
  }
  function qbarOn() { var el = $('qbar'); return !!el && el.style.display === 'block'; }
  function updateQbar() {
    var el = $('qbar'); if (!el) return;
    if (homeMode || favMode) { el.style.display = 'none'; return; }
    var qo = quickOrder(), sig = qo.list.map(function (o) { return o.c.n + '|' + o.c.q; }).join('~') + '#' + (qo.pushed ? qo.slot : -1);
    el.style.display = 'block';
    if (sig === qbarSig && el.firstChild) return;                  // khong doi thi giu nguyen (khong lam mat con tro)
    qbarSig = sig; el.innerHTML = ''; buildQuickBar(el);
  }
  function refreshQuick() { if (homeMode) renderHome(); else { qbarSig = ''; updateQbar(); } }

  function renderHome() {
    setFlt(false);
    resetGrid(); updateQbar();
    shownQuery = '\u0000home'; shownCount = -1;
    $('favTabs').style.display = 'none'; $('favBar').style.display = 'none';
    updateFavBtn();
    homeSecs = {};
    $('status').textContent = 'Trang chủ · chọn thẳng một mục, không cần gõ';
    var g = $('grid');

    var mx = buildQuickBar(g);
    var again = K.SearchHist.again(5);
    if (again.length) {
      var arow = mk('div', 'hchips hquick');
      arow.appendChild(mk('span', 'hlab', 'Tìm lại'));
      again.forEach(function (t) {
        var c = navify(mk('div', 'hchip q', I('search') + '<span>' + esc(t) + '</span>'));
        on(c, 'click', function () { K.SearchHist.add(t); $('searchEt').value = t; syncCatToQuery(t); noteGenre(t); tvSearch(t); });
        arow.appendChild(c);
      });
      g.appendChild(arow);
    }
    var rsm = K.store.get('resume', null), cu = C.currentItem();
    if (rsm && rsm.id && K.ID_RE.test(rsm.id) && !(cu && cu.videoId === rsm.id && lastUi.state !== 'IDLE' && lastUi.state !== 'ERROR')) {
      var rh = K.History.toHit({ id: rsm.id, t: rsm.t, c: rsm.c, d: rsm.d, n: 0, l: rsm.at });
      rh.resumeMs = rsm.p; rh.ago = 'Dừng ở ' + K.mmss(rsm.p) + ' · ' + K.History.agoText(rsm.at);
      addSection('resume', 'Nghe tiếp', 'bài đang nghe dở · bấm OK để phát từ chỗ dừng', [rh]);
    }
    var singers = singersRow(); if (singers) g.appendChild(singers);

    var cnt = homeCount(), any = false;
    var recent = K.History.recent(cnt), skip = {};
    recent.forEach(function (e) { skip[e.id] = 1; });
    var slot = K.History.slotNow(), slotList = K.History.forSlot(slot, cnt, skip);
    slotList.forEach(function (e) { skip[e.id] = 1; });
    var tops = K.History.top(cnt, skip).filter(function (e) { return e.n >= 2; });
    if (slotList.length >= 2) {
      any = true;
      addSection('slot', 'Hợp giờ này', 'bạn hay nghe vào ' + K.History.SLOT_NAMES[slot], slotList.map(function (e) { var h = K.History.toHit(e); h.views = 'Hay nghe ' + K.History.SLOT_NAMES[slot]; return h; }));
    }
    if (recent.length) { any = true; addSection('recent', 'Nghe gần đây', '', recent.map(function (e) { return K.History.toHit(e, 'recent'); })); }
    if (tops.length) { any = true; addSection('top', 'Nghe nhiều nhất', 'bài bạn nghe từ 2 lần trở lên', tops.map(function (e) { return K.History.toHit(e, 'top'); })); }
    if (K.Home.can('new', favChans, favs)) { any = true; loadHomeSection('new', addSection('new', 'Video mới từ kênh đăng ký', 'kênh bạn đăng ký và kênh bạn hay nghe', null)); }
    var sugFocus = homeFocusSug; homeFocusSug = false;
    if (K.Home.can('sug', favChans, favs)) { any = true; mountSug(g, { rows: 0, base: 1000, focus: sugFocus && !fullscreen && !stack.length, live: function () { return homeMode; }, onEmpty: function (sec) { sec.querySelector('.hbody').innerHTML = '<div class="hnote">Chưa tải được gợi ý — kiểm tra mạng rồi bấm “Gợi ý cho bạn” để thử lại</div>'; } }); }
    if (!any) g.appendChild(mk('div', 'hnote big', 'Chưa có gì để gợi ý. Hãy nghe vài bài, app sẽ tự nhớ và hiện ở đây: nghe gần đây, nghe nhiều nhất, bài mới từ kênh bạn thích.<br>Bấm “Danh Mục” hoặc ô tìm kiếm để chọn chủ đề, không cần gõ.'));

    reindexHome();
    if (!fullscreen && !stack.length && !holdFocus && !sugFocus) {
      var t = mx;                                                   // mo Trang chu: con tro vao "Mix cua toi" (vao tu chip Goi y: con tro nhay toi muc goi y khi tai xong)
      setTimeout(function () { if (homeMode) N.focus(t); }, 10);
    }
  }

  /* ---------------------------------------------------------------- Tim nhanh / Ca si / Bai giong */
  function runQuick(c) { lastQuickName = c.n; $('searchEt').value = c.q; syncCatToQuery(c.q); noteGenre(c.q); tvSearch(c.q); }
  function showQuickMenu(i) {
    var list = K.Quick.load(), cur = list[i];
    if (!cur) return;
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(cur.n)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    first = item('Tìm ngay', 'red', 'search', function () { runQuick(cur); });
    item('Sửa nút này', '', 'note', function () { quickDialog(i); });
    item('Xoá nút này', '', 'trash', function () { list.splice(i, 1); K.Quick.save(list); toast('Đã xoá nút “' + cur.n + '”'); refreshQuick(); });
    item('Thêm nút mới', '', 'plus', function () { quickDialog(-1); });
    item('Khôi phục nút mặc định', '', 'replay', function () { K.Quick.save(K.Quick.defaults()); toast('Đã khôi phục các nút tìm nhanh'); refreshQuick(); });
    d = sheet(body, { width: 560, focus: first });
  }
  function quickDialog(i) {
    var list = K.Quick.load(), cur = i >= 0 ? list[i] : null;
    var body = mk('div'); body.appendChild(mk('h2', '', cur ? 'Sửa nút tìm nhanh' : 'Thêm nút tìm nhanh'));
    body.appendChild(mk('div', 'muted', 'Từ khoá để trống thì dùng luôn tên nút'));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.maxLength = 30; et.placeholder = 'Tên nút. Ví dụ: Nhạc vàng';
    var eq = navify(mk('input', 'field')); eq.type = 'text'; eq.maxLength = 80; eq.placeholder = 'Từ khoá tìm (không bắt buộc)'; eq.style.marginTop = '12px';
    if (cur) { et.value = cur.n; if (cur.q !== cur.n) eq.value = cur.q; }
    body.appendChild(et); body.appendChild(eq);
    var d;
    function save() {
      var n = K.clean(et.value, 30), q = K.clean(eq.value, 80) || n;
      if (!n) { toast('Hãy nhập tên nút'); return; }
      if (cur) { cur.n = n; cur.q = q; }
      else { if (list.length >= 12) { toast('Tối đa 12 nút'); return; } list.push({ n: n, q: q }); }
      K.Quick.save(list); d.close();
      refreshQuick();
    }
    on(et, 'submit-input', function () { N.focus(eq); });
    on(eq, 'submit-input', save);
    var row = mk('div', 'row2');
    row.appendChild(sbtn('Lưu', 'red', save));
    row.appendChild(sbtn('Hủy', '', function () { d.close(); }));
    body.appendChild(row);
    d = sheet(body, { width: 700, focus: et });
  }

  /* ---- Ca si / kenh: ghim (do ban chon) + tu hoc (tu lich su nghe) */
  function loadPins() { var l = K.store.get('pinsing', []); return Array.isArray(l) ? l.filter(function (x) { return x && x.id && x.name; }) : []; }
  function isPinnedSinger(id) { return loadPins().some(function (p) { return p.id === id; }); }
  function pinSinger(id, name, avatar, vid) {
    var l = loadPins().filter(function (p) { return p.id !== id; });
    l.unshift({ id: id, name: name, a: avatar || '', v: vid || '' });
    K.store.set('pinsing', l.slice(0, 12));
    toast('Đã ghim “' + name + '” vào Ca sĩ hay nghe');
    if (homeMode) renderHome();
  }
  function unpinSinger(id) {
    K.store.set('pinsing', loadPins().filter(function (p) { return p.id !== id; }));
    toast('Đã bỏ ghim');
    if (homeMode) renderHome();
  }
  function pinSingerOfVideo(h) {
    toast('Đang tìm kênh…');
    K.Resolver.channelOf(h.videoId).then(function (c) {
      if (!c || !c.id) { toast('Không tìm được kênh của bài này'); return; }
      pinSinger(c.id, c.name || h.channel, h.avatar || '', h.videoId);
    });
  }
  function histHit(id, fallbackTitle) {
    var e = null; K.History.all().forEach(function (x) { if (x.id === id) e = x; });
    return e ? K.History.toHit(e) : { videoId: id, title: fallbackTitle || 'YouTube · ' + id, channel: '', durationSec: 0, kind: 'video' };
  }

  /** Hang "Ca si / kenh ban hay nghe": o tron, OK mo tat ca video cua kenh, giu OK: menu (radio, ghim). */
  function singersRow() {
    var n = cols() === 1 ? 4 : 6, items = [], seen = {};
    loadPins().forEach(function (p) { if (items.length < n) { seen[K.norm(p.name)] = 1; items.push({ name: p.name, id: p.id, avatar: p.a, vid: p.v, pin: true }); } });
    K.History.topChannels(n + 4).forEach(function (c) { if (items.length < n && !seen[K.norm(c.name)]) { seen[K.norm(c.name)] = 1; items.push({ name: c.name, vid: c.vid }); } });
    if (!items.length) return null;
    var sec = mk('div', 'hsec');
    sec.appendChild(mk('div', 'hhead', '<span class="ht">Ca sĩ / kênh bạn hay nghe</span><span class="hs">OK: xem tất cả video · giữ OK: radio, ghim</span>'));
    var row = mk('div', 'hsing');
    items.forEach(function (c) {
      var letter = esc((c.name || '?').replace(/^[^A-Za-z0-9À-ỹ]+/, '').charAt(0).toUpperCase() || '?');
      var img = c.avatar || (c.vid ? K.thumb(c.vid) : '');
      var b = navify(mk('div', 'sing', '<div class="sav"><span>' + letter + '</span>' + (img ? '<img src="' + esc(img) + '" alt="">' : '') + (c.pin ? '<div class="pin">★</div>' : '') + '</div><div class="sn">' + esc(c.name) + '</div>'), true);
      on(b, 'click', function () { openSinger(c); });
      on(b, 'longpress', function () { showSingerMenu(c); });
      row.appendChild(b);
    });
    sec.appendChild(row);
    return sec;
  }
  /** Ma kenh cua o ca si: co san (da ghim) / nho tu truoc / tra cuu qua bai nghe nhieu nhat. cb(id, name) hoac cb(null). */
  function singerId(c, cb) {
    if (c.id) { cb(c.id, c.name); return; }
    var k = K.norm(c.name), map = K.store.get('chmap', {}) || {}, hit = map[k];
    if (hit && hit.id) { cb(hit.id, hit.name || c.name); return; }
    K.Resolver.channelOf(c.vid).then(function (r) {
      if (!r || !r.id) { cb(null); return; }
      map[k] = { id: r.id, name: r.name || c.name }; K.store.set('chmap', map);
      cb(r.id, r.name || c.name);
    });
  }
  function openSinger(c) {
    toast('Đang mở kênh “' + c.name + '”…');
    singerId(c, function (id, name) {
      if (!id) { toast('Chưa mở được kênh, đang tìm theo tên'); $('searchEt').value = c.name; tvSearch(c.name); return; }
      K.SearchService.setTitle('ch:' + id, name); openChannel({ videoId: id });
    });
  }
  function showSingerMenu(c) {
    var body = mk('div'); body.appendChild(mk('div', 'muted', esc(c.name)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    first = item('Xem tất cả video', 'red', 'tv', function () { openSinger(c); });
    if (c.vid || c.id) item('Phát radio ca sĩ này', '', 'play', function () {
      var seed = c.vid ? histHit(c.vid) : { videoId: '', title: c.name, channel: c.name, kind: 'video' };
      if (!seed.videoId) { openSinger(c); return; }
      seed.channel = seed.channel || c.name; startRadio(seed);
    });
    if (c.pin) item('Bỏ ghim', '', 'trash', function () { unpinSinger(c.id); });
    else item('Ghim ca sĩ này', '', 'plus', function () {
      toast('Đang ghim…');
      singerId(c, function (id, name) { if (!id) { toast('Chưa ghim được, thử lại sau'); return; } pinSinger(id, name, '', c.vid); });
    });
    d = sheet(body, { width: 560, focus: first });
  }

  /* ---- Thanh loc nhanh (ben phai hang nut tron, chi hien khi dang xem ket qua tim kiem).
     Chip = goi y THAT cua YouTube cho cum dang tim (OK = thu hep ket qua, khong can go) + "Cung ca si" + chip "quay lai".
     Mang loi / khong co goi y -> dung 4 tu co dinh (live, lyrics, remix, hay nhat) nhu truoc. */
  var FLT_WORDS = ['live', 'lyrics', 'remix', 'hay nhất'], fltShown = false;
  var fltKey = null, fltSugs = null, fltTok = 0, fltFrom = null, fltTarget = null;
  function wordsIn(q) { return String(q).trim().split(/\s+/).filter(Boolean); }
  function findSeq(tokens, w) {
    var wt = wordsIn(w).map(K.norm), nt = tokens.map(K.norm);
    for (var i = 0; i + wt.length <= nt.length; i++) {
      var ok = true;
      for (var j = 0; j < wt.length; j++) if (nt[i + j] !== wt[j]) { ok = false; break; }
      if (ok) return i;
    }
    return -1;
  }
  function setFlt(show) {
    fltShown = show;
    var bar = $('fltBar'); if (!bar) return;
    bar.style.display = show ? 'block' : 'none';
    if (!show) { fltKey = null; hideSugRow(); }
  }
  function firstVideoOf(sv) {
    for (var i = 0; i < sv.results.length; i++) { var h = sv.results[i]; if (h && h.kind === 'video' && h.videoId) return h; }
    return null;
  }
  /** Chi lay goi y that su mo rong cum dang tim (cung tu khoa goc), bo trung. */
  function pickSugs(q, sugs) {
    var nq = K.norm(q).trim(), toks = nq.split(/\s+/).filter(Boolean), out = [], seen = {};
    (sugs || []).forEach(function (t) {
      var n = K.norm(t).trim();
      if (!n || n === nq || seen[n] || n.length <= nq.length) return;
      for (var i = 0; i < toks.length; i++) if (n.indexOf(toks[i]) < 0) return;
      seen[n] = 1; out.push(String(t));
    });
    return out.slice(0, 8);
  }
  function fltGo(t) {
    fltFrom = C.search().query; fltTarget = t;
    $('searchEt').value = t; syncCatToQuery(t); noteGenre(t); tvSearch(t);
  }
  function drawFlt(sv, sugs) {
    var bar = $('fltBar'); if (!bar) return;
    var fa = document.activeElement, keepTxt = fa && bar.contains(fa) ? fa.getAttribute('data-t') : null, keepEl = null;
    bar.innerHTML = '';
    var tokens = wordsIn(sv.query), n = 0;
    function chip(cls, label, fn, key) {
      var c = navify(mk('div', 'fchip ' + cls, esc(label))); c.id = 'flt' + (n++); c.setAttribute('data-t', key || label);
      on(c, 'click', fn); bar.appendChild(c);
      if (keepTxt != null && c.getAttribute('data-t') === keepTxt) keepEl = c;
      return c;
    }
    if (fltFrom) chip('back', '↩ ' + fltFrom, function () {
      var f = fltFrom; fltFrom = null; fltTarget = null;
      $('searchEt').value = f; syncCatToQuery(f); tvSearch(f);
    }, 'back');
    var fv = firstVideoOf(sv);
    if (fv) chip('same', 'Cùng ca sĩ', function () { toast('Video của kênh “' + (fv.channel || 'ca sĩ này') + '”'); openChannel(fv); }, 'same');
    if (fv) chip('same', 'Đăng ký kênh', function () { favChanOfVideo(fv); }, 'sub');
    pickSugs(sv.query, sugs).forEach(function (t) { chip('sug', t, function () { fltGo(t); }, 's:' + t); });
    FLT_WORDS.forEach(function (w) { chip(findSeq(tokens, w) >= 0 ? 'on' : '', w, function () { toggleFlt(w); }, 'w:' + w); });
    fitFlt();
    if (keepTxt != null) { var t = keepEl && keepEl.style.display !== 'none' ? keepEl : bar.querySelector('.fchip'); if (t) N.focus(t); }
  }
  /** Chip nao khong con vua hang thi an di (khong cho xuong dong). */
  function fitFlt() {
    var bar = $('fltBar'), chips = bar ? bar.querySelectorAll('.fchip') : [], maxW = bar ? bar.clientWidth : 0, over = false;
    if (maxW < 50) return;
    for (var i = 0; i < chips.length; i++) {
      var c = chips[i];
      if (over || c.offsetLeft + c.offsetWidth + 8 > maxW) { over = true; if (i > 0) c.style.display = 'none'; }
    }
  }
  function updateFlt(sv) {
    var show = !favMode && !homeMode && !!sv.query && !K.SearchService.isSubQuery(sv.query) && sv.results.length > 0;
    setFlt(show);
    if (!show) return;
    updateSugRow(sv);
    if (fltTarget !== null && sv.query !== fltTarget) { fltFrom = null; fltTarget = null; }       // tim bang cach khac -> bo chip quay lai
    var fv = firstVideoOf(sv), key = sv.query + '\u0000' + (fv ? fv.videoId : '');
    if (key === fltKey) return;                                  // dang hien dung cho ket qua nay: khong ve lai (tranh mat tieu diem)
    fltKey = key;
    var tok = ++fltTok, q = sv.query;
    fltSugs = K.Suggest.peek(q);
    drawFlt(sv, fltSugs);
    if (!fltSugs) K.Suggest.fetch(q).then(function (a) {
      if (tok !== fltTok || !fltShown) return;
      fltSugs = a; drawFlt(sv, a);
    }, function () { });
  }
  function toggleFlt(w) {
    var q = C.search().query, tokens = wordsIn(q), at = findSeq(tokens, w);
    if (at >= 0) tokens.splice(at, wordsIn(w).length); else tokens.push(w);
    var nq = tokens.join(' ').trim();
    if (!nq) { toast('Cần giữ lại ít nhất một từ khoá'); return; }
    $('searchEt').value = nq; syncCatToQuery(nq); tvSearch(nq);
  }

  /* ---- Hang "Goi y cho ban" tren dau ket qua tim kiem: bai dang hot + bai giong bai ban hay nghe (dung chung voi Trang chu) */
  var sugKey = null;
  function sugEl() { return $('sugSec'); }
  function hideSugRow() {
    var el = $('sugSec'); if (!el) return;
    sugKey = null; el.style.display = 'none'; el.innerHTML = '';
  }
  function updateSugRow(sv) {
    var el = $('sugSec'); if (!el) return;
    if (sugKey === sv.query) return;
    sugKey = sv.query;
    var key = sv.query;
    el.innerHTML = ''; el.style.display = 'none';
    mountSug(el, { rows: 1, base: 2000, live: function () { return sugKey === key && !homeMode && !favMode; }, onEmpty: function (sec) { if (sec.parentNode) sec.parentNode.removeChild(sec); el.style.display = 'none'; } });
  }

  /* ---- Nho the loai hay tim theo khung gio (sang / trua-chieu / toi / khuya) de day chip Tim nhanh dung gio len dau */
  function noteGenre(q) {
    q = String(q || '').trim();
    if (!q || K.SearchService.isSubQuery(q)) return;
    var nq = K.norm(q), list = K.Quick.load(), hit = -1;
    list.forEach(function (c, i) {
      if (hit >= 0) return;
      var a = K.norm(c.q), b = K.norm(c.n);
      if (nq === a || nq === b || (b.length >= 4 && nq.indexOf(b) >= 0) || (a.length >= 4 && nq.indexOf(a) >= 0)) hit = i;
    });
    if (hit < 0) return;
    var key = K.norm(list[hit].q), m = K.store.get('qslot', {}) || {}, a2 = m[key] || [0, 0, 0, 0];
    a2[K.History.slotNow()]++; m[key] = a2; K.store.set('qslot', m);
  }
  /** Chip Tim nhanh: the loai hay tim vao khung gio nay (tu 2 lan, chiem >= 40%) len dau; con lai giu nguyen thu tu. */
  function quickOrder() {
    var m = K.store.get('qslot', {}) || {}, slot = K.History.slotNow(), pushed = false;
    var list = K.Quick.load().map(function (c, i) {
      var a = m[K.norm(c.q)], tot = a ? a[0] + a[1] + a[2] + a[3] : 0, sc = a ? a[slot] : 0;
      var top = sc >= 2 && tot > 0 && sc / tot >= 0.4;
      if (top) pushed = true;
      return { c: c, i: i, sc: sc, top: top };
    });
    list.sort(function (x, y) { if (x.top !== y.top) return x.top ? -1 : 1; return x.top ? (y.sc - x.sc || x.i - y.i) : x.i - y.i; });
    return { list: list, pushed: pushed, slot: slot };
  }

  /* ---- CH+ / CH-: lan luot the loai + nut tim nhanh, giong doi kenh TV */
  function cycleCat(dir) {
    if (fullscreen) return;
    var all = [], seenQ = {};
    cats.forEach(function (c) { var k = c.q.toLowerCase(); if (!seenQ[k]) { seenQ[k] = 1; all.push({ n: c.name, q: c.q }); } });
    K.Quick.load().forEach(function (c) { var k = c.q.toLowerCase(); if (!seenQ[k]) { seenQ[k] = 1; all.push({ n: c.n, q: c.q }); } });
    if (!all.length) return;
    var cur = homeMode ? '' : C.search().query.trim().toLowerCase(), idx = -1;
    all.forEach(function (c, i) { if (idx < 0 && c.q.toLowerCase() === cur) idx = i; });
    var ni = idx < 0 ? (dir > 0 ? 0 : all.length - 1) : (idx + dir + all.length) % all.length;
    var t = all[ni];
    toast('CH' + (dir > 0 ? '+' : '−') + '  ' + (ni + 1) + '/' + all.length + ' · ' + t.n);
    $('searchEt').value = t.q; syncCatToQuery(t.q); tvSearch(t.q);
  }

  /* ---- Nghe tiep: nho vi tri bai dang nghe do */
  var resumeAt = 0;
  function resumeTick(pg) {
    var cur = C.currentItem();
    if (lastUi.state !== 'PLAYING' || !cur || cur.source === 'SEED' || !K.ID_RE.test(cur.videoId || '') || pg[1] < 60000) return;
    if (pg[1] - pg[0] < 15000) {                                   // sap het bai -> khong con dang do
      var r = K.store.get('resume', null);
      if (r && r.id === cur.videoId) K.store.remove('resume');
    } else if (pg[0] >= 20000 && Date.now() - resumeAt >= 5000) {
      resumeAt = Date.now();
      K.store.set('resume', { id: cur.videoId, t: cur.title, c: cur.channel, d: Math.round(pg[1] / 1000), p: pg[0], at: Date.now() });
    }
  }
  function resumePlay(h) {
    C.playFrom(h.videoId, h.title, h.channel, h.durationSec, h.resumeMs);
    toast('Nghe tiếp từ ' + K.mmss(h.resumeMs));
  }

  /* ---- Radio: tu noi tiep bai giong bai dang phat, khong can chon them */
  var radio = { on: false, seen: {}, busy: false, fails: 0 };
  function renderRadioBtn() {
    var b = $('btnSimilar'); if (!b) return;
    b.className = 'tbtn wide' + (radio.on ? ' radio-on' : '');
    var sp = b.querySelector('span'); if (sp) sp.textContent = radio.on ? 'Radio: BẬT' : 'Bài giống';
  }
  function relatedList(h) {
    function clean(l) {
      var seen = {}, out = [];
      (l || []).forEach(function (x) {
        if (x && x.kind === 'video' && !x.live && x.videoId !== h.videoId && !seen[x.videoId] && out.length < 20 && !K.Dislike.blocked(x) &&
          (!x.durationSec || (x.durationSec >= 90 && x.durationSec <= 1800))) { seen[x.videoId] = 1; out.push(x); }
      });
      return out;
    }
    function fallback() {
      var q = h.channel || h.title;
      if (!q) return Promise.resolve([]);
      return K.SearchService.search(q, 0, false).then(function (r) { return clean(r.list); }, function () { return []; });
    }
    return K.SearchService.related(h.videoId).then(function (l) { var c = clean(l); return c.length ? c : fallback(); }, fallback);
  }
  function startRadio(h) {
    h = { videoId: h.videoId, title: h.title, channel: h.channel, durationSec: h.durationSec || 0, kind: 'video' };
    toast('Đang tạo radio…');
    relatedList(h).then(function (items) {
      if (!items.length) { toast('Chưa tạo được radio cho bài này'); return; }
      confirmReplace('Radio: ' + h.title, function () {
        var n = C.replaceQueue([h].concat(items.slice(0, 12)), 'TV');
        if (!n) { toast('Không tạo được radio'); return; }
        radio = { on: true, seen: {}, busy: false, fails: 0 };
        radio.seen[h.videoId] = 1; items.forEach(function (x) { radio.seen[x.videoId] = 1; });
        renderRadioBtn();
        toast('Radio BẬT · tự nối tiếp bài giống “' + h.title + '”');
      });
    });
  }
  function stopRadio() { radio.on = false; renderRadioBtn(); toast('Đã tắt radio'); }
  function radioTick() {
    if (!radio.on || radio.busy) return;
    var cur = C.currentItem();
    if (!cur || C.queueItems().length >= 3) return;
    radio.busy = true;
    relatedList({ videoId: cur.videoId, title: cur.title, channel: cur.channel }).then(function (items) {
      var fresh = items.filter(function (x) { return !radio.seen[x.videoId] && !K.History.isHeard(x.videoId); });
      if (fresh.length < 3) fresh = items.filter(function (x) { return !radio.seen[x.videoId]; });
      fresh = fresh.slice(0, 8);
      var n = fresh.length ? C.addMany(fresh, 'Radio') : 0;
      fresh.forEach(function (x) { radio.seen[x.videoId] = 1; });
      radio.fails = n > 0 ? 0 : radio.fails + 1;
      if (radio.fails >= 3) { radio.on = false; renderRadioBtn(); toast('Radio hết gợi ý nên đã tắt'); }
      radio.busy = false;
    }, function () { radio.fails++; radio.busy = false; if (radio.fails >= 3) { radio.on = false; renderRadioBtn(); } });
  }

  /** "Bai giong bai nay": danh sach bai lien quan de chon tiep (OK: them vao hang doi, giu OK: phat ngay). */
  function showRelated(h) {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Bài giống bài này'));
    var info = mk('div', 'muted', 'Đang tìm bài giống “' + esc(h.title) + '”…'); body.appendChild(info);
    var bar = mk('div', 'row2'); body.appendChild(bar);
    var sc = mk('div', 'scroll'); sc.style.height = '520px'; sc.style.padding = '4px';
    var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var d = sheet(body, { width: 1000 }), cur = [];
    if (radio.on) bar.appendChild(sbtn('Tắt radio', 'red', function () { d.close(); stopRadio(); }));
    else bar.appendChild(sbtn('Phát radio', 'red', function () { d.close(); startRadio(h); }));
    bar.appendChild(sbtn('Thêm tất cả', '', function () {
      if (!cur.length) return;
      var n = C.addMany(cur, 'TV');
      toast(n > 0 ? 'Đã thêm ' + n + ' bài vào hàng đợi' : 'Các bài này đã có trong hàng đợi');
    }));
    bar.appendChild(sbtn('Đóng', '', function () { d.close(); }));
    function render(items) {
      cur = items;
      list.innerHTML = '';
      items.forEach(function (x) {
        var sub = [x.channel, x.durationSec > 0 ? K.mmss(x.durationSec * 1000) : ''].filter(Boolean).join(' · ');
        var r = navify(mk('div', 'setrow', '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(x.title) + '</span><span class="v">' + esc(sub) + '</span>'), true);
        on(r, 'click', function () { addHit(x, false); });
        on(r, 'longpress', function () {
          try { var q = C.add(x.videoId, x.title, x.channel, x.durationSec, 'TV', 'next', true); try { C.playNow(q.itemId); } catch (e) { } d.close(); } catch (e2) { toast('Không phát được bài này'); }
        });
        list.appendChild(r);
      });
      info.textContent = items.length + ' bài gợi ý · OK: thêm vào hàng đợi · Giữ OK: phát ngay';
    }
    relatedList(h).then(function (items) {
      if (!d.ov.parentNode) return;
      if (!items.length) { info.textContent = 'Chưa tìm được bài giống. Thử lại sau hoặc dùng “Xem video kênh này”.'; return; }
      render(items);
    });
  }

  /* ---------------------------------------------------------------- the loai */
  function syncCatToQuery(q) {
    var idx = -1, t = String(q).trim().toLowerCase();
    cats.forEach(function (c, i) { if (idx < 0 && c.q.toLowerCase() === t) idx = i; });
    if (idx !== selCat) { selCat = idx; if (catDialog) renderCats(); }
  }
  function selectCat(i) {
    var ct = cats[i]; if (!ct) return;
    if (catDialog) catDialog.close();
    selCat = i;
    $('searchEt').value = ct.q;
    noteGenre(ct.q);
    tvSearch(ct.q);
  }
  function renderCats() {
    if (!catDialog) return;
    var box = catDialog.el.querySelector('#catBox');
    var fa = document.activeElement, fIdx = -1;
    if (fa && box.contains(fa)) fIdx = parseInt(fa.getAttribute('data-ci') || '-1', 10);
    var isDel = fa && fa.classList.contains('catdel');
    box.innerHTML = '';
    cats.forEach(function (ct, i) {
      var sel = i === selCat;
      var row = navify(mk('div', 'catrow' + (sel ? ' sel' : ''), I('note') + '<div class="n">' + esc(ct.name) + '</div>'), true);
      row.setAttribute('data-ci', i);
      on(row, 'click', function () { selectCat(i); });
      on(row, 'longpress', function () { confirmDeleteCat(i); });
      var del = navify(mk('div', 'catdel', 'Xoá')); del.setAttribute('data-ci', i);
      on(del, 'click', function () { confirmDeleteCat(i); });
      on(row, 'keydown', function (e) { if (e.keyCode === 39) { e.preventDefault(); e.stopPropagation(); N.focus(del); } });
      on(del, 'keydown', function (e) {
        if (e.keyCode === 37) { e.preventDefault(); e.stopPropagation(); N.focus(row); }
        else if (e.keyCode === 38 || e.keyCode === 40) {
          var nx = box.children[i + (e.keyCode === 38 ? -1 : 1)];
          if (nx) { e.preventDefault(); e.stopPropagation(); N.focus(nx.querySelector('.catdel')); }
        }
      });
      row.appendChild(del);
      box.appendChild(row);
    });
    if (fIdx >= 0 && box.children.length) {
      var rr = box.children[Math.min(fIdx, box.children.length - 1)];
      N.focus(isDel ? rr.querySelector('.catdel') : rr);
    }
  }
  /* ---- Nut CHE DO: xo xuong giong nut Danh Muc. MUSIC, KARAOKE = giao dien nay; STUBE = giao dien Stream Tube (thu muc yt/). Nho lua chon. ---- */
  function showModeMenu() {
    var body = mk('div');
    body.appendChild(mk('div', 'sec', 'CHẾ ĐỘ'));
    var d, first;
    [['music', 'MUSIC, KARAOKE', 'note'], ['youtube', 'STUBE', 'play'], ['stivi', 'STIVI', 'tv']].forEach(function (m) {
      var sel = m[0] === 'music';                                  // dang o giao dien MUSIC, KARAOKE
      var row = navify(mk('div', 'catrow' + (sel ? ' sel' : ''), I(m[2]) + '<div class="n">' + m[1] + '</div>' + (sel ? I('check') : '')));
      on(row, 'click', function () {
        if (sel) { d.close(); return; }
        K.mode.set(m[0]); d.close(); toast('Đang chuyển sang chế độ ' + m[1] + '…');
        setTimeout(function () { K.mode.go(m[0]); }, 250);
      });
      if (sel) first = row;
      body.appendChild(row);
    });
    var r = $('btnMode').getBoundingClientRect(), s = stageScale();
    var x = Math.max(0, (r.right - s.x) / s.s - 400), y = (r.bottom - s.y) / s.s + 8;
    d = sheet(body, { width: 400, drop: { x: x, y: y }, focus: first });
  }
  function showCatMenu() {
    var body = mk('div');
    var kar = navify(mk('div', 'addcat karacat', '<span class="kico"></span><span class="kl">Karaoke</span><span class="ks"></span>'));   // Karaoke nam tren dau menu Danh Muc
    function paintKar() { var on_ = C.karaoke(); kar.classList.toggle('kon', on_); kar.querySelector('.ks').textContent = on_ ? 'BẬT' : 'TẮT'; }
    paintKar();
    on(kar, 'click', function () {                     // chi doi cong tac (menu van mo) - chon the loai ngay sau do se tim kem chu karaoke
      var on_ = !C.karaoke(); C.setKaraoke(on_); paintKar();
      toast(on_ ? 'Karaoke: BẬT — mọi tìm kiếm tự thêm chữ karaoke' : 'Karaoke: TẮT');
    });
    body.appendChild(kar);
    var add = navify(mk('div', 'addcat', I('plus') + '<span>Tạo Thể Loại Mới</span>'));
    add.style.marginTop = '8px';
    on(add, 'click', function () { catDialog.close(); createCategoryDialog(); });
    body.appendChild(add);
    body.appendChild(mk('div', 'sec', 'DANH MỤC ÂM NHẠC'));
    var sc = mk('div', 'scroll'); sc.style.height = '430px'; sc.style.padding = '4px';
    var cb = mk('div'); cb.id = 'catBox'; sc.appendChild(cb);
    body.appendChild(sc);
    var r = $('btnCat').getBoundingClientRect(), s = stageScale();
    var x = Math.max(0, (r.right - s.x) / s.s - 560), y = (r.bottom - s.y) / s.s + 8;
    var d = sheet(body, { width: 560, drop: { x: x, y: y }, onClose: function () { catDialog = null; } });
    catDialog = d;
    renderCats();
    var tgt = cb.children[K.clamp(selCat, 0, Math.max(0, cb.children.length - 1))];
    setTimeout(function () { N.focus(tgt || add); }, 40);
  }
  function createCategoryDialog() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Tạo thể loại mới'));
    body.appendChild(mk('div', 'muted', 'Tên thể loại cũng là từ khoá tìm kiếm'));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.maxLength = 40; et.placeholder = 'Ví dụ: Nhạc không lời';
    body.appendChild(et);
    var d;
    function create() {
      var n = K.clean(et.value, 40);
      if (!n) return;
      if (cats.some(function (c) { return c.name.toLowerCase() === n.toLowerCase(); })) { toast('Thể loại đã có'); return; }
      cats.push({ name: n, q: n, custom: true }); K.Cats.save(cats);
      d.close(); selectCat(cats.length - 1);
    }
    on(et, 'submit-input', create);
    var row = mk('div', 'row2');
    row.appendChild(sbtn('Tạo', 'red', create));
    row.appendChild(sbtn('Hủy', '', function () { d.close(); }));
    body.appendChild(row);
    d = sheet(body, { width: 700, focus: et });
  }
  function confirmDeleteCat(i) {
    var ct = cats[i]; if (!ct) return;
    var body = mk('div', 'center');
    body.innerHTML = '<h2>Xoá thể loại này?</h2><div style="font-size:30px;font-weight:700;color:#FF1744;margin-top:14px">“' + esc(ct.name) + '”</div>' +
      '<div class="muted" style="font-size:22px;margin-top:12px">Thể loại sẽ bị xoá khỏi danh mục.<br>Có thể tạo lại hoặc khôi phục trong Cài đặt.</div>';
    var d, keep;
    var row = mk('div', 'row2'); row.style.justifyContent = 'center';
    row.appendChild(sbtn('XOÁ', 'red', function () {
      var idx = cats.indexOf(ct);
      if (idx >= 0) {
        cats.splice(idx, 1); K.Cats.save(cats);
        selCat = selCat === idx ? -1 : selCat > idx ? selCat - 1 : selCat;
        toast('Đã xoá thể loại “' + ct.name + '”');
      }
      d.close(); renderCats();
    }));
    keep = sbtn('GIỮ LẠI', '', function () { d.close(); });
    row.appendChild(keep);
    body.appendChild(row);
    d = sheet(body, { width: 640, focus: keep, onClose: renderCats });
  }

  /* ---------------------------------------------------------------- menu bai / dan link */
  function showCardMenu(h) {
    var body = mk('div');
    body.appendChild(mk('div', 'muted', esc(h.title)));
    var d, first;
    function item(text, cls, icon, fn) {
      var b = sbtn(text, cls, function () { d.close(); fn(); }, icon); b.style.height = '56px'; body.appendChild(b); return b;
    }
    var fav = isFav(h.videoId);
    first = item(fav ? 'Xoá khỏi Yêu thích' : 'Thêm Yêu thích', '', 'heart', function () { if (fav) askRemoveFav(h); else addFav(h); });
    item('Phát ngay', 'red', 'play', function () {
      try { var q = C.add(h.videoId, h.title, h.channel, h.durationSec, 'TV', 'next', true); try { C.playNow(q.itemId); } catch (e) { } } catch (e2) { toast('Không thêm được bài này'); }
    });
    item('Thêm vào hàng đợi', '', 'plus', function () { addHit(h, false); });
    item('Phát radio theo bài này', '', 'play', function () { startRadio(h); });
    item('Bài giống bài này', '', 'note', function () { showRelated(h); });
    item('Đừng gợi ý bài kiểu này', '', 'trash', function () { askDislike(h); });
    item('Xem video kênh này', '', 'tv', function () { openChannel(h); });
    if (h.channel) item('Đăng ký kênh này', '', 'heart', function () { favChanOfVideo(h); });
    if (h.channel) item('Ghim ca sĩ này', '', 'plus', function () { pinSingerOfVideo(h); });
    if (!h.live) item('Tải về máy (xem offline)', '', 'download', function () { downloadHit(h); });
    if (homeMode && K.History.has(h.videoId)) item('Xoá khỏi lịch sử nghe', '', 'trash', function () {
      K.History.remove(h.videoId); toast('Đã xoá khỏi lịch sử nghe'); renderHome();
    });
    d = sheet(body, { width: 560, focus: first });
  }
  /** "Dung goi y bai kieu nay": chon tranh ca kenh hoac chi bai nay. Radio, Bai giong va Goi y cho ban se bo qua. */
  function askDislike(h) {
    if (!h || !h.videoId) return;
    var body = mk('div'); body.appendChild(mk('h2', '', 'Đừng gợi ý bài kiểu này'));
    body.appendChild(mk('div', 'muted', esc(h.title || '')));
    var d, first;
    function item(text, cls, fn) { var b = sbtn(text, cls, function () { d.close(); fn(); }); b.style.height = '56px'; body.appendChild(b); return b; }
    function done(msg) { K.Home.clearCache(); toast(msg); if (homeMode) renderHome(); }
    if (h.channel) first = item('Tránh cả kênh “' + h.channel + '”', 'red', function () { K.Dislike.addChannel(h.channel); done('Radio và Gợi ý sẽ tránh kênh “' + h.channel + '”'); });
    var b2 = item('Chỉ tránh bài này', first ? '' : 'red', function () { K.Dislike.addVideo(h.videoId, h.title); done('Radio và Gợi ý sẽ tránh bài này'); });
    item('Hủy', '', function () { });
    d = sheet(body, { width: 640, focus: first || b2 });
  }
  /** Danh sach da chan: OK tren muc de bo chan. */
  function showBlocked() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Đã chặn khỏi gợi ý'));
    var info = mk('div', 'muted', 'OK trên một mục để bỏ chặn'); body.appendChild(info);
    var sc = mk('div', 'scroll'); sc.style.height = '460px'; sc.style.padding = '4px';
    var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var bar = mk('div', 'row2'); body.appendChild(bar);
    var d = sheet(body, { width: 900 });
    function render() {
      var items = K.Dislike.list(); list.innerHTML = '';
      info.textContent = items.length ? items.length + ' mục · OK trên một mục để bỏ chặn' : 'Chưa chặn bài hay kênh nào';
      items.forEach(function (it) {
        var r = navify(mk('div', 'setrow', '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(it.label) + '</span><span class="v">Bỏ chặn</span>'));
        on(r, 'click', function () {
          var rows = [].slice.call(list.querySelectorAll('.setrow')), ix = rows.indexOf(r);
          K.Dislike.remove(it.kind, it.key); K.Home.clearCache(); render();
          var nr = list.querySelectorAll('.setrow'); if (nr.length) N.focus(nr[Math.min(ix, nr.length - 1)]); else N.focus(bar.firstChild);
        });
        list.appendChild(r);
      });
    }
    bar.appendChild(sbtn('Đóng', 'red', function () { d.close(); }));
    render();
    setTimeout(function () { var f = list.querySelector('.setrow'); if (f) N.focus(f); }, 40);
  }
  function showPasteLink() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Dán link YouTube'));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.placeholder = 'Link video, 11 ký tự cuối, hoặc mã playlist';
    body.appendChild(et);
    var d;
    function ok() { var v = et.value; d.close(); addFromLink(v); }
    on(et, 'submit-input', ok);
    var row = mk('div', 'row2');
    row.appendChild(sbtn('Thêm', 'red', ok)); row.appendChild(sbtn('Hủy', '', function () { d.close(); }));
    body.appendChild(row);
    d = sheet(body, { width: 760, focus: et });
  }
  function addFromLink(raw) {
    var q = String(raw || '').trim();
    var plId = K.parsePlaylistId(q);   // dan link/ma playlist -> them ca danh sach vao hang doi
    if (plId) { addPlaylist({ videoId: plId }); return; }
    var id = K.parseVideoId(q);
    if (!id && q.length >= 11) { var tail = q.slice(-11); if (K.ID_RE.test(tail)) id = tail; }   // nhan 11 ky tu cuoi cua link (ma video)
    if (!id) { toast('Link YouTube không hợp lệ'); return; }
    K.Resolver.meta(id).then(function (m) {
      C.addFromTv(id, m && m.title ? m.title : 'YouTube · ' + id, m ? m.channel : '', m ? m.durationSec : 0, false);
      toast('Đã thêm bài từ link');
    });
  }

  /* ---------------------------------------------------------------- QR / cai dat / thoat */
  function showQr() {
    var body = mk('div');
    body.innerHTML = '<h2>QUÉT KẾT NỐI REMOTE</h2>';
    var area = mk('div', 'center'); body.appendChild(area);
    if (K.relay && K.relay.renderQr) K.relay.renderQr(area);
    else area.innerHTML = '<div class="muted" style="font-size:22px;margin-top:16px;line-height:1.4">Điều khiển bằng điện thoại (quét mã QR) sẽ được bật ở <b>Phần 2</b>.<br>Hiện tại dùng remote Samsung để điều khiển.</div>';
    var rs = mk('div', 'remote-st', I('dot') + '<span>Chờ điện thoại kết nối</span>'); rs.id = 'remoteSt';
    rs.style.cssText = 'margin:14px 0 4px 0;justify-content:center'; body.appendChild(rs);
    updateRemoteSt();
    var d = sheet(body, { width: 520 });
    d.el.appendChild(sbtn('ĐÓNG', 'red', function () { d.close(); }));
  }
  function updateRemoteSt() {
    var connected = Date.now() - C.lastRemoteSeen < 8000, who = C.lastActorName();
    var q = $('btnQr'); if (q) q.className = 'circle-btn big sqb' + (connected ? ' on' : '');           // nut QR sang xanh khi co dien thoai ket noi
    var rs = $('remoteSt'); if (!rs) return;
    rs.className = 'remote-st' + (connected ? ' on' : '');
    rs.querySelector('span').textContent = connected ? 'Remote Đã Kết Nối' + (who ? ' (' + who + ')' : '') : 'Chờ điện thoại kết nối';
  }

  /* ---- Tat man hinh gia: man den tuyet doi che toan bo, nhac van phat; bam phim remote bat ky de hien lai */
  var screenIsOff = false;
  function screenOff() {
    screenIsOff = true;
    $('blackout').style.display = 'block';
    document.body.classList.add('bo');
  }
  U.blackout = function () { return screenIsOff; };
  U.wake = function () {
    if (!screenIsOff) return;
    screenIsOff = false; lastControlAt = Date.now();
    $('blackout').style.display = 'none';
    document.body.classList.remove('bo');
  };
  /* ---------------------------------------------------------------- nhac trong may / tai ve */
  function downloadHit(h) {
    var r = K.dl.add(h);
    toast(r === 'ok' ? 'Đã thêm vào hàng chờ tải: ' + h.title : r === 'dup' ? 'Bài này đang được tải' : r === 'done' ? 'Bài này đã tải về máy' : 'Tải về chỉ dùng được trên TV Samsung');
  }
  function updateDlBadge() {
    var n = K.dl.active(), b = $('dlBadge');
    if (!b) return;
    b.hidden = n === 0; b.textContent = n;
  }
  function fmtSize(b) { return b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB'; }

  function showLocal() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Nhạc & video trong máy'));
    var info = mk('div', 'muted', 'Đang quét USB…'); body.appendChild(info);
    var bar = mk('div', 'row2'); body.appendChild(bar);
    var sc = mk('div', 'scroll'); sc.style.height = '520px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var d = sheet(body, { width: 1000 }), items = [];
    function entries() {
      var out = [];
      Object.keys(K.local.dl).forEach(function (vid) { var x = K.local.dl[vid]; out.push({ id: vid, title: x.title, sub: 'Đã tải về · ' + fmtSize(x.size || 0), yt: true }); });
      items.forEach(function (f) { out.push({ id: K.local.register(f.path, f.url, f.name), title: f.name, sub: 'USB · ' + (f.folder || '/') + (f.size ? ' · ' + fmtSize(f.size) : '') }); });
      return out;
    }
    function render(list_) {
      list.innerHTML = '';
      if (!list_.length) { list.appendChild(mk('div', 'muted', 'Chưa có nhạc/video nào. Cắm USB vào TV rồi bấm Quét lại.')); }
      list_.forEach(function (e) {
        var r = navify(mk('div', 'setrow', '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(e.title) + '</span><span class="v">' + esc(e.sub) + '</span>'), true);
        on(r, 'click', function () { var res = C.addFromTv(e.id, e.title, e.yt ? '' : 'Trong máy', 0, false); toast(res === 0 ? 'Đang phát: ' + e.title : res === 1 ? 'Đã thêm vào hàng đợi' : res === 2 ? 'Bài này đã có trong hàng đợi' : 'Hàng đợi đã đầy'); });
        on(r, 'longpress', function () { try { var q = C.add(e.id, e.title, '', 0, 'TV', 'next', true); C.playNow(q.itemId); d.close(); } catch (x) { toast('Không phát được'); } });
        list.appendChild(r);
      });
      return list_;
    }
    var cur = [];
    function scan() {
      info.textContent = 'Đang quét USB…';
      K.local.scan(function (err, found) {
        if (!d.ov.parentNode) return;
        items = found || [];
        cur = render(entries());
        info.textContent = err ? err : (items.length + ' tệp trong USB · ' + Object.keys(K.local.dl).length + ' bài đã tải · OK: thêm vào hàng đợi · Giữ OK: phát ngay');
        var f = list.querySelector('[data-nav]'); if (f) N.focus(f);
      });
    }
    bar.appendChild(sbtn('Quét lại', '', scan));
    bar.appendChild(sbtn('Thêm tất cả', 'red', function () {
      var n = 0; cur.forEach(function (e) { try { C.add(e.id, e.title, e.yt ? '' : 'Trong máy', 0, 'TV', 'end', false); n++; } catch (x) { } });
      toast('Đã thêm ' + n + ' mục vào hàng đợi');
    }));
    bar.appendChild(sbtn('Đóng', '', function () { d.close(); }));
    cur = render(entries());
    scan();
  }

  function showDownloads() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Tải về máy'));
    body.appendChild(mk('div', 'muted', 'Bài tải xong phát được không cần mạng. OK: thêm vào hàng đợi · Thử lại nếu lỗi.'));
    var sc = mk('div', 'scroll'); sc.style.height = '460px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var row = mk('div', 'row2'); body.appendChild(row);
    var d = sheet(body, { width: 960, onClose: function () { K.dl.onChange = null; } });
    function render() {
      var fi = null, fa = document.activeElement;
      var jobs = K.dl.jobs;
      list.innerHTML = '';
      if (!jobs.length) list.appendChild(mk('div', 'muted', 'Chưa có bài nào. Chọn bài, giữ OK → "Tải về máy".'));
      jobs.forEach(function (j) {
        var st = j.status === 'done' ? 'Đã tải xong' : j.status === 'wait' ? 'Đang chờ' : j.status === 'err' ? 'Lỗi: ' + j.msg : (j.msg || (j.total ? Math.floor(j.got * 100 / j.total) + '% · ' + fmtSize(j.got) : fmtSize(j.got)));
        var r = navify(mk('div', 'setrow', '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(j.title) + '</span><span class="v">' + esc(st) + '</span>'));
        on(r, 'click', function () {
          if (j.status === 'done') { var x = C.addFromTv(j.vid, j.title, '', 0, false); toast(x === 0 ? 'Đang phát (bản đã tải)' : 'Đã thêm vào hàng đợi'); }
          else if (j.status === 'err') K.dl.retry(j);
        });
        list.appendChild(r);
      });
      if (fa && !fa.parentNode) { var f = list.querySelector('[data-nav]'); if (f) N.focus(f); }
    }
    row.appendChild(sbtn('Dọn danh sách', '', function () { K.dl.clearFinished(); }));
    row.appendChild(sbtn('Đóng', 'red', function () { d.close(); }));
    K.dl.onChange = render;
    render();
    var first = list.querySelector('[data-nav]'); if (first) setTimeout(function () { N.focus(first); }, 40);
  }

  function notYet(name) {
    var body = mk('div');
    body.innerHTML = '<h2>' + esc(name) + '</h2><div class="muted" style="font-size:22px;margin-top:12px;line-height:1.4">Chức năng này phụ thuộc bộ nhớ/USB của TV Samsung nên sẽ làm riêng ở phần sau.</div>';
    var d = sheet(body, { width: 760 });
    d.el.appendChild(sbtn('ĐÓNG', 'red', function () { d.close(); }));
  }
  function askText(title, value, hint, cb, onCancel) {
    var body = mk('div'); body.appendChild(mk('h2', '', esc(title)));
    if (hint) body.appendChild(mk('div', 'muted', esc(hint)));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.value = value || '';
    body.appendChild(et);
    var d;
    function ok() { var v = et.value; d.close(); cb(v); }
    on(et, 'submit-input', ok);
    var row = mk('div', 'row2');
    row.appendChild(sbtn('Lưu', 'red', ok)); row.appendChild(sbtn('Hủy', '', function () { d.close(); if (onCancel) onCancel(); }));
    body.appendChild(row);
    d = sheet(body, { width: 900, focus: et, drop: { x: 510, y: 40 } });      // sat mep tren: ban phim tren man hinh khong che o nhap
  }

  /* ---------------------------------------------------------------- Profile */
  function pfIcon(idx, cls) {
    var ic = K.Profiles.ICONS[idx] || K.Profiles.ICONS[0], e = mk('span', 'pficon' + (cls ? ' ' + cls : ''), ic[0]);
    e.style.background = ic[1];
    return e;
  }
  function updateProfileBtn() {
    var b = $('btnProfile'); if (!b) return;
    var p = K.Profiles.active(); b.innerHTML = '';
    if (p) { b.appendChild(pfIcon(p.icon)); b.appendChild(mk('span', 'pfn', esc(p.name))); }
    else { var g = mk('span', 'pficon', '👤'); g.style.background = '#546E7A'; b.appendChild(g); b.appendChild(mk('span', 'pfn', 'User')); }
  }
  U.refreshProfile = updateProfileBtn;
  /** Con tro dung yen o nut tai khoan (khong nhay sang Yeu thich / Trang chu sau khi tao / doi tai khoan / dong popup). */
  function keepOnProfileBtn() {
    [60, 400, 1200].forEach(function (ms) {
      setTimeout(function () {
        var b = $('btnProfile'), a = document.activeElement;
        if (!b || stack.length || fullscreen || (a && a.tagName === 'INPUT' && !a.readOnly)) return;
        if (Date.now() - lastKeyAt < ms - 20 && ms > 60) return;     // nguoi dung vua tu bam phim di cho khac: khong gianh lai con tro
        N.focus(b);
      }, ms);
    });
  }
  var lastKeyAt = 0;
  document.addEventListener('keydown', function () { lastKeyAt = Date.now(); }, true);
  U.keepOnProfileBtn = keepOnProfileBtn;

  function switchProfile(p) {
    toast('Đang chuyển sang profile “' + p.name + '”…');
    if (K.Profiles.switchTo(p.id)) K.Profiles.reloadApp(); else { toast('Không đổi được profile (bộ nhớ TV có thể đã đầy)'); keepOnProfileBtn(); }
  }

  /** Bam nut Profile: chua co profile -> popup tao; da co -> xo xuong danh sach profile + nut tao moi + Dong bo / Sua. */
  function showProfileMenu() {
    var P = K.Profiles, list = P.list(), act = P.active();
    var body = mk('div'); if (list.length) body.appendChild(mk('div', 'sec', 'CHỌN PROFILE'));
    var d, focusRow = null, box = body;
    if (list.length > 6) { box = mk('div', 'scroll'); box.style.height = '390px'; box.style.padding = '4px'; body.appendChild(box); }
    list.forEach(function (p) {
      var sel = act && p.id === act.id;
      var row = navify(mk('div', 'catrow' + (sel ? ' sel' : ''), ''));
      row.appendChild(pfIcon(p.icon)); row.appendChild(mk('div', 'n', esc(p.name)));
      if (sel) row.insertAdjacentHTML('beforeend', I('check'));
      on(row, 'click', function () { d.close(); if (!sel) switchProfile(p); });
      if (sel) focusRow = row;
      box.appendChild(row);
    });
    var add = navify(mk('div', 'addcat', I('plus') + '<span>Tạo tài khoản mới</span>')); add.style.marginTop = '8px';
    on(add, 'click', function () { d.close(); showProfileCreate(); });
    body.appendChild(add);
    body.appendChild(mk('div', 'sec', 'PROFILE ĐANG DÙNG'));
    var r0 = navify(mk('div', 'catrow', '<span class="pfem">🔑</span><div class="n">Đăng nhập hồ sơ khác</div>'));
    on(r0, 'click', function () { d.close(); showLogin(); });
    body.insertBefore(r0, add.nextSibling);
    var r1 = navify(mk('div', 'catrow', '<span class="pfem">☁</span><div class="n">Mã khôi phục &amp; đồng bộ</div>'));
    on(r1, 'click', function () { d.close(); showSync(); });
    body.appendChild(r1);
    if (K.Sync.code()) {
      var r3 = navify(mk('div', 'catrow', '<span class="pfem">🔒</span><div class="n">Đổi mật khẩu</div>'));
      on(r3, 'click', function () {
        d.close();
        askText('Đổi mật khẩu', '', 'Gõ mật khẩu mới (3–40 ký tự, đơn giản). Từ nay đăng nhập ở TV khác bằng mật khẩu mới.', function (pw) {
          toast('Đang đổi mật khẩu…');
          K.Sync.acctSetPass(K.Sync.code(), pw, function (e, ok) { toast(e ? 'Không đổi được: ' + (e.message || 'kiểm tra mạng') : ok ? '✔ Đã đổi mật khẩu' : 'Không đổi được mật khẩu'); });
        });
      });
      body.appendChild(r3);
    }
    if (act) {
      var r2 = navify(mk('div', 'catrow', '<span class="pfem">✎</span><div class="n">Sửa tên / biểu tượng / xoá</div>'));
      on(r2, 'click', function () { d.close(); showProfileCreate(act); });
      body.appendChild(r2);
    }
    var r = $('btnProfile').getBoundingClientRect(), s2 = stageScale();
    var x = Math.max(0, (r.right - s2.x) / s2.s - 480), y = (r.bottom - s2.y) / s2.s + 8;
    d = sheet(body, { width: 480, drop: { x: x, y: y }, focus: focusRow || add });
  }

  /** Popup tao profile (edit = sua profile dang dung): ten + mat khau + 1 trong 10 bieu tuong. */
  function showProfileCreate(edit) {
    var P = K.Profiles, SY = K.Sync, cloud = SY.configured(), sel = edit ? edit.icon : (P.count() % P.ICONS.length);
    var body = mk('div'); body.appendChild(mk('h2', '', edit ? 'SỬA PROFILE' : 'TẠO TÀI KHOẢN'));
    body.appendChild(mk('div', 'muted', edit
      ? 'Đổi tên hoặc biểu tượng. Mật khẩu giữ nguyên.'
      : 'Mỗi tài khoản có Yêu thích, Kênh đăng ký, Lịch sử nghe riêng.' + (cloud ? ' Tên + mật khẩu dùng để đăng nhập lại ở TV khác (tên không được trùng ai). Mật khẩu chỉ để tránh trùng hồ sơ nên cứ đặt đơn giản.' : '') +
        (!P.count() ? ' Dữ liệu đang có trên TV sẽ thuộc về tài khoản đầu tiên này (không mất gì).' : '')));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.maxLength = 20; et.value = edit ? edit.name : '';
    et.placeholder = edit ? 'Gõ tên (VD: Ông Ba, Cô Lan, Phòng khách)' : 'Gõ tên tài khoản (VD: Ông Ba, Cô Lan, Phòng khách)';
    body.appendChild(et);
    var pw = null;
    if (cloud && !edit) {
      pw = navify(mk('input', 'field')); pw.type = 'text'; pw.maxLength = 40; pw.placeholder = 'Gõ mật khẩu (3–40 ký tự, đơn giản)';
      pw.style.marginTop = '10px'; body.appendChild(pw);
    }
    body.appendChild(mk('div', 'sec', 'CHỌN BIỂU TƯỢNG'));
    var grid = mk('div', 'pfgrid'), cells = [];
    P.ICONS.forEach(function (ic, i) {
      var c = navify(mk('div', 'pfcell' + (i === sel ? ' sel' : ''), ic[0])); c.style.background = ic[1];
      on(c, 'click', function () { sel = i; cells.forEach(function (x, j) { x.classList.toggle('sel', j === sel); }); });
      cells.push(c); grid.appendChild(c);
    });
    body.appendChild(grid);
    var d, row = mk('div', 'row2'), busy = false;
    function ok() {
      if (busy) return;
      var nm = et.value.replace(/\s+/g, ' ').replace(/^ | $/g, '');
      if (!nm || (cloud && !SY.validName(nm))) { toast('Hãy gõ tên tài khoản (chữ hoặc số, tối đa 20 ký tự)'); return; }
      if (edit) {
        var same = SY.nkey(nm) === SY.nkey(edit.name);
        function fin() { d.close(); P.update(edit.id, nm, sel); updateProfileBtn(); SY.schedule(); toast('Đã lưu profile “' + nm + '”'); }
        if (P.findByName(nm) && P.findByName(nm).id !== edit.id) { toast('Trên TV này đã có profile tên “' + nm + '”'); return; }
        if (same || !SY.code()) { fin(); return; }
        busy = true; toast('Đang đổi tên…');
        SY.acctRename(SY.code(), nm, function (e, done) {
          busy = false;
          if (e) toast('Không đổi được tên: ' + (e.message || 'kiểm tra mạng'));
          else if (!done) toast('Tên “' + nm + '” đã có người dùng, hãy chọn tên khác');
          else fin();
        });
        return;
      }
      if (P.findByName(nm)) { toast('Trên TV này đã có profile tên “' + nm + '”'); return; }
      function created(code) {
        d.close();
        var r = P.create(nm, sel);
        if (!r) { toast('Không tạo được tài khoản (bộ nhớ TV có thể đã đầy)'); return; }
        if (r.reload) { if (code) P.setPendingJoin(code); toast('Đã tạo tài khoản “' + nm + '”, đang chuyển sang…'); P.reloadApp(); return; }
        updateProfileBtn(); keepOnProfileBtn(); toast('Đã tạo tài khoản “' + nm + '”');
        if (code) SY.join(code, function (e) { toast(e ? 'Chưa bật được đồng bộ: ' + (e.message || 'kiểm tra mạng') : '✔ Đã bật đồng bộ cho “' + nm + '”'); });
      }
      if (!cloud) { created(null); return; }
      busy = true; toast('Đang tạo tài khoản…');
      SY.registerAccount(nm, pw.value, function (e, code) {
        busy = false;
        if (e) toast('Không tạo được tài khoản: ' + (e.message || 'kiểm tra mạng'));
        else if (!code) toast('Tên “' + nm + '” đã có người dùng. Hãy chọn tên khác, hoặc bấm Đăng nhập nếu đó là tài khoản của bạn');
        else created(code);
      });
    }
    on(et, 'submit-input', function () { if (pw) N.focus(pw); else ok(); });
    if (pw) on(pw, 'submit-input', ok);
    row.appendChild(sbtn(edit ? 'Lưu' : 'Tạo tài khoản', 'red', ok));
    if (!edit) {
      row.appendChild(sbtn('Đăng nhập', '', function () { d.close(); showLogin(); }));
      if (!P.count()) row.appendChild(sbtn('Nhập mã khôi phục', '', function () { d.close(); profileJoinFlow(); }));
    }
    if (edit) row.appendChild(sbtn('Xoá profile này', '', function () {
      d.close();
      confirmRemove('XOÁ PROFILE NÀY?', edit.name, 'Yêu thích, Kênh đăng ký, Lịch sử của profile này sẽ bị xoá khỏi TV này. Hồ sơ trên đám mây vẫn còn, đăng nhập lại bất cứ lúc nào để lấy về.',
        function () { P.remove(edit.id); toast('Đã xoá profile'); P.reloadApp(); }, 'XOÁ PROFILE');
    }));
    row.appendChild(sbtn('Hủy', '', function () { d.close(); }));
    body.appendChild(row);
    d = sheet(body, { width: 1100, focus: et, drop: { x: 410, y: 30 } });
  }

  /** Vao hop ho so (tu dang nhap / ma khoi phuc): da co tren TV nay thi chuyen sang, chua co thi tao profile cung ten roi dong bo. */
  function enterAccount(name, code, icon) {
    var P = K.Profiles, SY = K.Sync, ex = P.findByName(name), act = P.active();
    function joined(e) { toast(e ? 'Không đồng bộ được: ' + (e.message || 'kiểm tra mạng') : '✔ Đã vào hồ sơ “' + name + '” và đồng bộ'); updateProfileBtn(); keepOnProfileBtn(); }
    if (ex) {
      if (act && act.id === ex.id) { toast('Đang đồng bộ…'); SY.join(code, joined); return; }
      if (P.switchTo(ex.id)) { P.setPendingJoin(code); toast('Đang chuyển sang hồ sơ “' + ex.name + '”…'); P.reloadApp(); }
      else toast('Không đổi được profile (bộ nhớ TV có thể đã đầy)');
      return;
    }
    var r = P.create(name, icon);
    if (!r) { toast('Không tạo được profile (bộ nhớ TV có thể đã đầy)'); return; }
    if (r.reload) { P.setPendingJoin(code); toast('Đã tạo tài khoản “' + name + '”, đang chuyển sang…'); P.reloadApp(); return; }
    updateProfileBtn(); keepOnProfileBtn(); toast('Đã tạo tài khoản “' + name + '”, đang đồng bộ…'); SY.join(code, joined);
  }

  /** Dang nhap bang ten + mat khau (TV cu hay TV moi deu duoc): vao dung ho so cua tai khoan do. */
  function showLogin() {
    var SY = K.Sync;
    if (!SY.configured()) { toast('Chưa cấu hình Supabase: điền url và anonKey trong file js/syncconfig.js rồi đóng gói lại app'); return; }
    var body = mk('div'); body.appendChild(mk('h2', '', 'ĐĂNG NHẬP HỒ SƠ'));
    body.appendChild(mk('div', 'muted', 'Gõ tên và mật khẩu đã đặt khi tạo profile (ở TV này hoặc TV khác). Có mã khôi phục thì không cần tên và mật khẩu: dùng “Nhập mã khôi phục”.'));
    var et = navify(mk('input', 'field')); et.type = 'text'; et.maxLength = 20; et.placeholder = 'Tên profile';
    var pw = navify(mk('input', 'field')); pw.type = 'text'; pw.maxLength = 40; pw.placeholder = 'Mật khẩu'; pw.style.marginTop = '10px';
    body.appendChild(et); body.appendChild(pw);
    var d, busy = false;
    function go() {
      if (busy) return;
      if (!SY.validName(et.value) || !pw.value) { toast('Hãy gõ cả tên và mật khẩu'); return; }
      busy = true; toast('Đang đăng nhập…');
      SY.acctLogin(et.value, pw.value, function (e, acc) {
        busy = false;
        if (e) { toast('Không đăng nhập được: ' + (e.message || 'kiểm tra mạng')); return; }
        if (!acc) { toast('Sai tên hoặc mật khẩu, thử lại'); return; }
        d.close();
        SY.peek(acc.code, function (e2, info) { enterAccount(acc.name, acc.code, info ? info.icon : 0); });
      });
    }
    on(et, 'submit-input', function () { N.focus(pw); });
    on(pw, 'submit-input', go);
    var row = mk('div', 'row2');
    row.appendChild(sbtn('Đăng nhập', 'red', go)); row.appendChild(sbtn('Hủy', '', function () { d.close(); }));
    body.appendChild(row);
    d = sheet(body, { width: 900, focus: et, drop: { x: 510, y: 40 } });
  }

  /** Nhap ma khoi phuc tu TV khac: TU DONG vao ho so cua ma do (khong can ten + mat khau). */
  function profileJoinFlow() {
    var SY = K.Sync, P = K.Profiles;
    if (!SY.configured()) { toast('Chưa cấu hình Supabase: điền url và anonKey trong file js/syncconfig.js rồi đóng gói lại app'); return; }
    askText('Nhập mã khôi phục', '', 'Gõ mã khôi phục đang hiện trên TV khác (không cần dấu gạch, chữ hoa/thường đều được).', function (v) {
      if (!SY.validCode(v)) { toast('Mã gồm 6–20 ký tự chữ hoặc số, kiểm tra lại'); profileJoinFlow(); return; }
      toast('Đang kiểm tra mã…');
      SY.peek(v, function (e, info) {
        if (e) { toast('Không kiểm tra được mã: ' + (e.message || 'kiểm tra mạng')); return; }
        if (!info) { toast('Mã này không tồn tại, kiểm tra lại'); return; }
        enterAccount(info.name || ('Profile ' + (P.count() + 1)), info.code || v.toUpperCase().replace(/[^A-Z0-9]/g, ''), info.icon);
      });
    });
  }

  /** Bat dong bo cho profile chua co ho so tren may chu: dat mat khau -> tao ho so + ma khoi phuc. */
  function enableCloudFor(pf) {
    var SY = K.Sync;
    askText('Đặt mật khẩu cho “' + pf.name + '”', '', 'Mật khẩu đơn giản 3–40 ký tự, dùng khi đăng nhập hồ sơ này ở TV khác.', function (pass) {
      toast('Đang bật đồng bộ…');
      SY.registerAccount(pf.name, pass, function (e, code) {
        if (e) { toast('Không bật được: ' + (e.message || 'kiểm tra mạng')); showSync(); return; }
        if (!code) { toast('Tên “' + pf.name + '” đã có người dùng. Hãy đổi tên profile (Sửa) hoặc Đăng nhập nếu đó là hồ sơ của bạn'); showSync(); return; }
        SY.join(code, function (e2) { toast(e2 ? 'Không đồng bộ được: ' + (e2.message || 'kiểm tra mạng') : '✔ Đã bật đồng bộ'); showSync(); });
      });
    });
  }

  /** Thong bao giua man hinh, dung yen cho toi khi bam OK (hoac Back). kind: 'ok' | 'bad'. big = dong chu lon (vd ma moi). */
  function notice(title, msg, hint, kind, after, big) {
    var body = mk('div', 'center'), good = kind === 'ok';
    var h = mk('h2', '', (good ? '✔ ' : '⚠ ') + esc(title)); h.style.color = good ? '#4CAF50' : '#FF5252'; body.appendChild(h);
    var m = mk('div', 'muted', esc(msg)); m.style.cssText = 'font-size:26px;line-height:1.4;margin-top:14px;color:#fff'; body.appendChild(m);
    if (big) { var b = mk('div', '', esc(big)); b.style.cssText = 'font-size:56px;font-weight:700;letter-spacing:5px;margin:16px 0;color:#fff;word-break:break-all'; body.appendChild(b); }
    if (hint) { var t = mk('div', 'muted', esc(hint)); t.style.cssText = 'font-size:23px;line-height:1.5;margin-top:12px'; body.appendChild(t); }
    var row = mk('div', 'row2'); row.style.justifyContent = 'center';
    var d, okb = sbtn('OK', 'red', function () { d.close(); });
    row.appendChild(okb); body.appendChild(row);
    d = sheet(body, { width: 1000, focus: okb, onClose: function () { if (after) setTimeout(after, 0); } });
  }
  /** Doi loi ky thuat cua S.recode thanh: vi sao loi + lam gi tiep. */
  function recodeWhy(e) {
    var m = String((e && e.message) || ''), L = m.toLowerCase();
    if (e && e.taken) return { why: 'Mã này đã có người khác đang dùng.', fix: 'Hãy chọn một mã khác, ví dụ thêm vài chữ số vào cuối (NHACBA2024 → NHACBA20241). Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('6–20') >= 0) return { why: 'Mã chưa đúng định dạng.', fix: 'Mã phải dài từ 6 đến 20 ký tự, chỉ gồm chữ không dấu và số (không có khoảng trắng hay ký hiệu). Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('hiện tại') >= 0) return { why: 'Mã bạn gõ trùng với mã đang dùng.', fix: 'Hãy gõ một mã khác với mã hiện tại.' };
    if (L.indexOf('chưa bật đồng bộ') >= 0) return { why: 'Tài khoản này chưa bật đồng bộ nên chưa có mã để đổi.', fix: 'Vào Mã khôi phục & đồng bộ, bấm “Đặt mật khẩu & bật đồng bộ” trước, rồi đổi mã.' };
    if (L.indexOf('supabase_sync') >= 0 || L.indexOf('chưa hỗ trợ') >= 0) return { why: 'Máy chủ đồng bộ chưa được cập nhật chức năng đổi mã.', fix: 'Mở Supabase → SQL Editor, dán toàn bộ file supabase_sync.sql mới trong gói app rồi bấm Run (chạy lại không mất dữ liệu). Sau đó đổi mã lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('không tìm thấy') >= 0) return { why: 'Máy chủ chưa tìm thấy mã hiện tại của bạn.', fix: 'Bấm Đồng bộ ngay một lần để đẩy dữ liệu lên máy chủ, rồi đổi mã lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('chưa thành công') >= 0) return { why: 'Máy chủ không xác nhận được mã mới nên app giữ nguyên mã cũ để bạn không bị mất đồng bộ.', fix: 'Kiểm tra mạng của TV rồi thử đổi lại. Mã cũ của bạn vẫn dùng bình thường.' };
    if (L.indexOf('khóa supabase') >= 0) return { why: 'Khóa Supabase trong app không đúng.', fix: 'Kiểm tra url và anonKey trong js/syncconfig.js rồi đóng gói lại app.' };
    return { why: 'Không kết nối được máy chủ đồng bộ' + (m ? ' (' + m + ')' : '') + '.', fix: 'Kiểm tra TV có đang kết nối mạng không, đợi vài giây rồi thử lại. Mã cũ của bạn vẫn dùng bình thường.' };
  }

  /** Mã khôi phục + đồng bộ của profile đang dùng. */
  function showSync() {
    var SY = K.Sync, pf = K.Profiles.active();
    if (!SY.configured()) { toast('Chưa cấu hình Supabase: điền url và anonKey trong file js/syncconfig.js rồi đóng gói lại app'); return; }
    if (!pf) { showProfileCreate(); return; }
    var body = mk('div'); body.appendChild(mk('h2', '', 'MÃ KHÔI PHỤC · ' + esc(pf.name.toUpperCase())));
    var info = mk('div', 'muted'); info.style.cssText = 'font-size:22px;line-height:1.5;margin-bottom:10px'; body.appendChild(info);
    var codeBox = mk('div'); codeBox.style.cssText = 'font-size:64px;font-weight:700;letter-spacing:6px;text-align:center;margin:14px 0;color:#fff;word-break:break-all'; body.appendChild(codeBox);
    var st = mk('div', 'muted'); st.style.cssText = 'font-size:21px;text-align:center;margin-bottom:8px'; body.appendChild(st);
    var row = mk('div', 'row2'); body.appendChild(row);
    var d = null;
    function stText() {
      if (!SY.code()) { st.textContent = ''; return; }
      st.textContent = SY.err ? '⚠ Chưa đồng bộ được (' + SY.err + ') — kiểm tra mạng / máy chủ' : SY.last ? '✔ Đã đồng bộ lúc ' + new Date(SY.last).toLocaleTimeString() : 'Đang đồng bộ…';
    }
    function build() {
      row.innerHTML = '';
      var has = !!SY.code();
      codeBox.textContent = has ? SY.prettyCode() : '';
      codeBox.style.fontSize = (has && SY.code().length > 10) ? '44px' : '64px';
      codeBox.style.display = has ? '' : 'none';
      info.innerHTML = has
        ? 'Trên TV khác: bấm nút <b>Profile</b> (cạnh biểu tượng wifi) → <b>Nhập mã khôi phục</b> và gõ mã này là tự vào đúng hồ sơ, không cần tên và mật khẩu. Hoặc <b>Đăng nhập</b> bằng tên + mật khẩu. Yêu thích, kênh đăng ký, danh sách phát, lịch sử và mục Đã phát giống nhau trên mọi TV. Tự động đồng bộ mỗi ' + SY.everyText() + ' (chỉnh trong Cài đặt). Bấm <b>Tùy chỉnh mã</b> để đổi sang mã dễ nhớ.'
        : 'Profile này chưa bật đồng bộ. Đặt mật khẩu để bật: dữ liệu được lưu trên đám mây và đăng nhập lại được ở TV khác.';
      stText();
      var first;
      if (!has) {
        first = sbtn('Đặt mật khẩu & bật đồng bộ', 'red', function () { d.close(); enableCloudFor(pf); });
        row.appendChild(first);
        row.appendChild(sbtn('Nhập mã khôi phục', '', function () { d.close(); profileJoinFlow(); }));
      } else {
        first = sbtn('Đồng bộ ngay', 'red', function () {
          st.textContent = 'Đang đồng bộ…';
          SY.now(function (e, r) { if (e && e.message !== 'busy') toast('Chưa đồng bộ được: ' + (e.message || 'lỗi mạng')); else toast(r && r.pulled ? 'Đã cập nhật dữ liệu từ TV khác' : 'Đã đồng bộ'); stText(); });
        });
        row.appendChild(first);
        row.appendChild(sbtn('Tùy chỉnh mã', '', function () {
          d.close();
          askText('Tùy chỉnh mã khôi phục', SY.code(), 'Đặt mã dễ nhớ: 6–20 ký tự chữ hoặc số, không dấu (VD: NHACBA2024). Mã mới thay hẳn mã cũ: dữ liệu giữ nguyên, các TV đang dùng mã cũ sẽ tự chuyển theo.', function (v) {
            toast('Đang đổi mã…');
            var typed = String(v || '').replace(/\s+/g, '').toUpperCase();
            SY.recode(v, function (e) {
              if (e) { var x = recodeWhy(e); notice('KHÔNG ĐỔI ĐƯỢC MÃ', x.why, x.fix, 'bad', showSync); return; }
              var nc = SY.code(), cut = typed && typed !== nc;
              notice('ĐỔI MÃ THÀNH CÔNG', 'Mã khôi phục mới của bạn là:', 'Dùng mã mới này để nhập trên TV khác. Dữ liệu vẫn giữ nguyên; TV nào còn dùng mã cũ sẽ tự chuyển sang mã mới ở lần đồng bộ kế tiếp.' +
                (cut ? ' Lưu ý: chữ có dấu và ký hiệu đã được bỏ đi, chỉ giữ chữ không dấu và số.' : ''), 'ok', showSync, SY.prettyCode());
            });
          }, function () { showSync(); });
        }));
        row.appendChild(sbtn('Nhập mã khác', '', function () { d.close(); profileJoinFlow(); }));
        row.appendChild(sbtn('Tắt đồng bộ', '', function () {
          d.close();
          confirmRemove('TẮT ĐỒNG BỘ?', SY.prettyCode(), 'TV này ngừng đồng bộ profile này. Dữ liệu trên TV vẫn giữ nguyên; hồ sơ trên đám mây không bị xoá, nhập lại mã hoặc đăng nhập bất cứ lúc nào để tiếp tục.',
            function () { SY.off(); toast('Đã tắt đồng bộ'); }, 'TẮT');
        }));
      }
      row.appendChild(sbtn('Đóng', '', function () { d.close(); }));
      return first;
    }
    var f = build();
    SY.onStatus = function () { if (body.parentNode) stText(); };
    /* TV khac doi ma khoi phuc -> TV nay tu chuyen theo: cap nhat ma dang hien tren man hinh ngay (khong lam mat vi tri nut dang chon) */
    var prevOnCode = SY.onCode;
    SY.onCode = function (nc) {
      if (!body.parentNode) { if (prevOnCode) prevOnCode(nc); return; }
      codeBox.textContent = SY.prettyCode(); codeBox.style.fontSize = SY.code().length > 10 ? '44px' : '64px';
      toast('Mã khôi phục đã được đổi sang ' + SY.prettyCode());
    };
    d = sheet(body, { width: 1100, focus: f });
    if (SY.code()) SY.now(function () { });             // mo man hinh nay la kiem tra ngay xem ma co bi doi o TV khac khong
  }

  function showSettings(keepIdx) {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Cài đặt SPLAYER'));
    var gb = navify(mk('div', 'setrow guidebtn', '<span>Hướng Dẫn Sử Dụng</span><span class="v">MUSIC · KARAOKE · STUBE</span>'));   // nut xanh la tren cung (nam ngoai danh sach de khong lech so thu tu dong)
    on(gb, 'click', function () { d.close(); showGuide(0, true); });
    body.appendChild(gb);
    var list = mk('div', 'setlist'); body.appendChild(list);
    var d = null;
    function row(label, val, fn) {
      var r = navify(mk('div', 'setrow', '<span>' + esc(label) + '</span><span class="v">' + esc(val == null ? '' : val) + '</span>'));
      on(r, 'click', function () { fn(); });
      list.appendChild(r); return r;
    }
    function redo(idx) {
      var fa = document.activeElement, rows = list.querySelectorAll('.setrow'), ix = idx;
      if (ix == null) for (var i = 0; i < rows.length; i++) if (rows[i] === fa) ix = i;
      list.innerHTML = ''; build();
      rows = list.querySelectorAll('.setrow');
      if (rows[ix || 0]) N.focus(rows[ix || 0]);
    }
    function build() {
      row('Trang phát (để tránh lỗi 153)', S.playerUrl ? S.playerUrl : 'Tích hợp sẵn', function () {
        d.close();
        askText('Địa chỉ trang phát (player.html)', S.playerUrl, 'Dán địa chỉ https của player.html bạn đã đưa lên mạng. Để trống = dùng bản trong app.', function (v) {
          S.playerUrl = v; P.iframe && P._ensure(); toast(v ? 'Đã lưu. Phát lại bài để áp dụng.' : 'Dùng trang phát tích hợp sẵn'); showSettings(0);
        });
      });
      if (K.Relays) row('Máy chủ relay mặc định (tự đổi khi hết lượt)', K.Relays.shortName(K.Relays.current()), function () {
        K.Relays.reset(); toast('Đã đặt lại thứ tự relay. ' + K.Relays.describe()); redo();
      });
      row('Làm mới app (F5)', 'Nhanh khi mạng vừa có lại', function () { toast('Đang làm mới…'); try { if (window.NetWatch) window.NetWatch.refresh(); else window.location.reload(); } catch (e) { } });
      row('Kiểm tra kết nối mạng', window.NetWatch && window.NetWatch.isDown() ? 'ĐANG MẤT MẠNG' : 'Bấm để kiểm tra ngay', function () { if (window.NetWatch) { toast('Đang kiểm tra mạng…'); window.NetWatch.check(); } });
      (function () {          // Cập nhật ứng dụng (app vỏ index.html + shell.js tải code từ GitHub)
        var Y = window.YPShell;
        if (!Y) {
          row('Cập nhật ứng dụng', 'Đang dùng bản trong gói cài đặt', function () {
            try { localStorage.removeItem('yp_shell_chk'); localStorage.removeItem('yp_shell_off'); } catch (e) { }
            toast('Đang mở lại để kiểm tra cập nhật…'); window.location.href = 'index.html';
          });
          return;
        }
        row('Ghi chú cập nhật', 'Khi nào cần Tizen Studio', function () { window.ypBox('Ghi chú cập nhật', window.YP_NOTE); });
        row('Kiểm tra cập nhật ngay', 'Bản ' + Y.short + (Y.pending ? ' → đã tải ' + Y.pending : ''), function () {
          toast('Đang kiểm tra…');
          Y.check(function (e, r) {
            if (e) toast('Không kiểm tra được: ' + (e.message || 'lỗi mạng'));
            else if (r.state === 'new') window.ypBox('Đã tải bản mới ' + r.short, 'Bấm “Khởi động lại” để áp dụng bản mới.', function () { Y.restart(); });
            else toast(r.state === 'bad' ? 'Bản mới nhất từng bị lỗi trên TV này, chờ bản sửa' : 'Đang dùng bản mới nhất');
            redo();
          });
        });
        if (Y.pending) row('Khởi động lại để dùng bản mới', Y.pending, function () { Y.restart(); });
        if (Y.diag) row('Nhật ký cập nhật', 'Xem để biết vì sao chưa lên bản mới', function () { Y.diag(function (t) { window.ypBox('Nhật ký cập nhật', t); }); });
        row('Tự cập nhật từ GitHub', Y.enabled() ? 'BẬT' : 'TẮT', function () { Y.setEnabled(!Y.enabled()); toast(Y.enabled() ? 'Đã bật. Áp dụng từ lần mở sau' : 'Đã tắt: lần mở sau dùng bản trong gói cài đặt'); redo(); });
      })();
      row('Trình phát video', { auto: 'Tự động (trực tiếp)', video: 'Trực tiếp (video)', avplay: 'Trực tiếp (AVPlay)', iframe: 'YouTube nhúng' }[S.backend], function () {
        var o = ['auto', 'video', 'avplay', 'iframe']; S.backend = o[(o.indexOf(S.backend) + 1) % o.length]; toast('Áp dụng từ bài tiếp theo'); redo();
      });
      row('Độ phân giải tối đa', S.maxHeight + 'p', function () {
        C.setMaxHeight(S.maxHeight === 360 ? 480 : S.maxHeight === 480 ? 720 : S.maxHeight === 720 ? 1080 : 360); redo();
      });
      row('Tự phát bài gợi ý khi hàng đợi trống', S.seedAutoplay ? 'BẬT' : 'TẮT', function () { S.seedAutoplay = !S.seedAutoplay; redo(); });
      row('Số bài mỗi hàng kết quả', String(S.gridCols), function () {
        S.gridCols = S.gridCols === 1 ? 2 : S.gridCols === 2 ? 3 : S.gridCols === 3 ? 4 : 1; applyGridCols(); redo();
      });
      row('Tự phóng lớn video sau', S.fullscreenSec === 0 ? 'TẮT' : S.fullscreenSec + ' giây', function () {
        var o = [3, 5, 10, 15, 30, 60, 0], c = o.indexOf(S.fullscreenSec);
        S.fullscreenSec = o[(c + 1) % o.length]; lastControlAt = Date.now(); renderFsBtn(); redo();
      });
      row('Che phụ đề / chữ cứng (cắt đáy video)', S.capCrop ? S.capCrop + '%' : 'TẮT', function () {
        S.capCrop = S.capCrop === 0 ? 8 : S.capCrop === 8 ? 14 : 0;
        try { P.fit(); } catch (e) { }
        redo();
      });
      row('Khôi phục 5 thể loại mặc định', '', function () {
        var have = cats.map(function (c) { return c.name; });
        K.Cats.defaults().filter(function (c) { return have.indexOf(c.name) < 0; }).reverse().forEach(function (c) { cats.unshift(c); });
        K.Cats.save(cats); selCat = -1; toast('Đã khôi phục các thể loại mặc định');
      });
      row('Máy chủ remote điện thoại', S.relayUrl ? S.relayUrl : 'Chưa cài', function () {
        d.close();
        askText('Địa chỉ máy chủ remote', S.relayUrl, 'Dùng cho điều khiển bằng điện thoại (Phần 2).', function (v) { S.relayUrl = v; if (K.relay && K.relay.restart) K.relay.restart(); showSettings(8); });
      });
      row('Đặt lại ghép nối (ngắt mọi điện thoại)', '', function () {
        d.close();
        var b = mk('div'); b.innerHTML = '<h2>Đặt lại ghép nối?</h2><div class="muted" style="font-size:22px">Tất cả điện thoại đã kết nối sẽ bị ngắt. Quét lại mã QR để kết nối.</div>';
        var r = mk('div', 'row2');
        var dd;
        r.appendChild(sbtn('Đặt lại', 'red', function () { S.token = K.newToken(); if (K.relay && K.relay.onTokenReset) K.relay.onTokenReset(); dd.close(); toast('Đã đặt lại ghép nối'); }));
        var cancel = sbtn('Hủy', '', function () { dd.close(); }); r.appendChild(cancel);
        b.appendChild(r); dd = sheet(b, { width: 700, focus: cancel });
      });
      row('Ghi nhớ bài đã nghe (Trang chủ tự học)', S.historyOn ? 'BẬT' : 'TẮT', function () { S.historyOn = !S.historyOn; toast(S.historyOn ? 'Đã bật: app sẽ nhớ bài bạn nghe' : 'Đã tắt: không ghi nhớ thêm (lịch sử cũ vẫn giữ)'); redo(); });
      row('Xoá lịch sử nghe', K.History.count() + ' bài', function () {
        if (!K.History.count()) { toast('Chưa có lịch sử nghe'); return; }
        d.close();
        confirmRemove('XOÁ LỊCH SỬ NGHE?', K.History.count() + ' bài đã nghe', 'Trang chủ sẽ hết mục “Nghe gần đây / Nghe nhiều nhất” cho đến khi bạn nghe lại. Yêu thích không bị ảnh hưởng.',
          function () { K.History.clear(); K.Home.clearCache(); toast('Đã xoá lịch sử nghe'); if (homeMode) renderHome(); }, 'XOÁ', function () { showSettings(); });
      });
      row('Bài / kênh đã chặn khỏi gợi ý', K.Dislike.count() + ' mục', function () { d.close(); showBlocked(); });
      row('Xoá lịch sử tìm kiếm', K.SearchHist.count() + ' cụm', function () { K.SearchHist.clear(); toast('Đã xoá lịch sử tìm kiếm'); redo(); });
      row('Tự động đồng bộ tài khoản mỗi', K.Sync.everyText(), function () {
        var o = K.Sync.EVERY, c = o.indexOf(K.Sync.every());
        K.Sync.setEvery(o[(c + 1) % o.length]);
        toast('Đồng bộ tự động mỗi ' + K.Sync.everyText()); redo();
      });
      row('Xong', '', function () { d.close(); });
    }
    build();
    d = sheet(body, { width: 1480, focus: keepIdx != null ? list.querySelectorAll('.setrow')[keepIdx] : null });
  }

  /* ---- Huong Dan Su Dung (noi dung o js/guide.js): 3 tab MUSIC / KARAOKE / STUBE; moi muc la 1 dong, cuon bang mui ten len / xuong ---- */
  function showGuide(startTab, backToSettings) {
    var G = K.GUIDE || [];
    var body = mk('div'); body.appendChild(mk('h2', '', 'Hướng Dẫn Sử Dụng'));
    var bar = mk('div', 'row2 gtabs'); body.appendChild(bar);
    var intro = mk('div', 'muted gintro'); body.appendChild(intro);
    var sc = mk('div', 'scroll gscroll'); body.appendChild(sc);
    var d, tabs = [];
    function render(i) {
      tabs.forEach(function (t, j) { t.classList.toggle('on', j === i); });
      intro.textContent = G[i] ? G[i].intro : '';
      sc.innerHTML = ''; sc.scrollTop = 0;
      ((G[i] && G[i].blocks) || []).forEach(function (b) {
        sc.appendChild(mk('div', 'ghead' + (b.steps ? ' gk' : ''), esc(b.h)));
        var anyIc = (b.rows || []).some(function (r) { return !!K.guideIcons(G[i].id, r[0]); });
        (b.rows || []).forEach(function (r) { var ic = K.guideIcons(G[i].id, r[0]) || (anyIc ? '<span class="gicos"></span>' : ''); sc.appendChild(navify(mk('div', 'grow' + (ic ? ' hasic' : ''), ic + '<div class="gtx"><b>' + esc(r[0]) + '</b><span>' + esc(r[1]) + '</span></div>'))); });
        (b.steps || []).forEach(function (t, n) { sc.appendChild(navify(mk('div', 'grow gstep', '<i>' + (n + 1) + '</i><span>' + esc(t) + '</span>'))); });
      });
    }
    G.forEach(function (g, i) { tabs.push(sbtn(g.title, '', function () { render(i); })); bar.appendChild(tabs[i]); });
    bar.appendChild(sbtn('ĐÓNG', 'red', function () { d.close(); }));
    render(startTab || 0);
    d = sheet(body, { width: 1500, focus: tabs[startTab || 0], onClose: function () { if (backToSettings) setTimeout(function () { showSettings(0); }, 0); } });
  }

  function confirmExit() {
    if (stack.length) return;
    if (window.ypExitBox) { window.ypExitBox(); return; }      // hộp đỏ to giữa màn hình (js/updatebox.js)
    var body = mk('div', 'center'); body.innerHTML = '<h2>Thoát SPLAYER?</h2>';
    var d, stay;
    var row = mk('div', 'row2'); row.style.justifyContent = 'center';
    stay = sbtn('Ở lại', 'red', function () { d.close(); });
    row.appendChild(stay);
    row.appendChild(sbtn('Thoát', '', function () {
      try { if (window.tizen && tizen.application) tizen.application.getCurrentApplication().exit(); else window.close(); } catch (e) { }
    }));
    body.appendChild(row);
    d = sheet(body, { width: 560, focus: stay });
  }

  /* ---- Nut so giay tu phong lon (hang nut duoi thanh am luong): bam = doi sang moc ke tiep, so giay hien ngay trong nut */
  var FS_OPTS = [3, 5, 10, 15, 30, 60, 0];
  function renderFsBtn() {
    var v = S.fullscreenSec;
    ['btnFs', 'btnFs1'].forEach(function (id) {
      var b = $(id); if (!b) return;
      b.querySelector('.fsn').textContent = v === 0 ? 'TẮT' : String(v);
      b.querySelector('.fsu').textContent = v === 0 ? 'phóng lớn' : 'giây';
      b.classList.toggle('off', v === 0);
    });
  }
  function cycleFsSec() {
    var c = FS_OPTS.indexOf(S.fullscreenSec);
    S.fullscreenSec = FS_OPTS[(c + 1) % FS_OPTS.length];
    lastControlAt = Date.now();
    renderFsBtn();
  }

  /* ---- Nut "Da phat": moi bai da phat, moi nhat truoc. OK = them vao hang doi (dang rong thi phat luon), giu OK = phat ngay */
  function showPlayed() {
    var body = mk('div'); body.appendChild(mk('h2', '', 'Bài đã phát'));
    var info = mk('div', 'muted'); body.appendChild(info);
    var sc = mk('div', 'scroll'); sc.style.height = '560px'; sc.style.padding = '4px'; var list = mk('div'); sc.appendChild(list); body.appendChild(sc);
    var row = mk('div', 'row2'); body.appendChild(row);
    var d = sheet(body, { width: 1100 });
    function hitOf(e) { var h = K.History.toHit({ id: e.id, t: e.t, c: e.c, d: e.d, n: 0, l: e.l }); return h; }
    function playNowHit(h) {
      try { var q = C.add(h.videoId, h.title, h.channel, h.durationSec, 'TV', 'next', true); C.playNow(q.itemId); toast('Đang phát: ' + h.title); }
      catch (x) { addHit(h, true); }
    }
    function render(fi, fb) {
      var items = K.Played.all();
      list.innerHTML = '';
      info.textContent = items.length ? items.length + ' bài · mỗi bài có 4 nút: Thêm hàng đợi · Phát ngay · Yêu thích · Xoá' : 'Chưa có bài nào. Bài nào đã phát sẽ được lưu ở đây.';
      items.forEach(function (e, i) {
        var h = hitOf(e), sub = (e.c ? e.c + ' · ' : '') + K.History.agoText(e.l) + (e.n > 1 ? ' · ' + e.n + ' lần' : '');
        var r = mk('div', 'prow');
        r.appendChild(mk('div', 'pinfo', '<div class="pt">' + esc(h.title) + '</div><div class="ps">' + esc(sub) + '</div>'));
        var bt = mk('div', 'pbtns');
        var b0 = sbtn('', 'ico', function () { addHit(h, false); }, 'queue');          // Thêm hàng đợi
        var b1 = sbtn('', 'ico red', function () { playNowHit(h); }, 'play');           // Phát ngay
        var fv = isFav(h.videoId);
        var bf = sbtn('', 'ico' + (fv ? ' fav' : ''), function () {                     // Yêu thích (bật/tắt)
          if (fv) { confirmRemove('BỎ YÊU THÍCH VIDEO NÀY?', h.title, 'Video sẽ bị xoá khỏi mục Video trong Yêu thích.', function () { removeFav(h); render(i, 2); }); }
          else { addFav(h); render(i, 2); }
        }, 'heart');
        var b2 = sbtn('', 'ico del', function () {                                      // Xoá khỏi đã phát
          confirmRemove('XOÁ BÀI NÀY KHỎI DANH SÁCH ĐÃ PHÁT?', h.title, 'Bài chỉ bị xoá khỏi danh sách “Bài đã phát”, không ảnh hưởng Yêu thích hay hàng đợi.', function () {
            K.Played.remove(e.id); toast('Đã xoá khỏi danh sách đã phát'); render(i, 3);
          });
        }, 'trash');
        bt.appendChild(b0); bt.appendChild(b1); bt.appendChild(bf); bt.appendChild(b2); r.appendChild(bt);
        list.appendChild(r);
      });
      var rows = list.querySelectorAll('.prow');
      if (rows.length) {
        var ri = Math.min(Math.max(fi || 0, 0), rows.length - 1), bs = rows[ri].querySelectorAll('[data-nav]');
        N.focus(bs[Math.min(fb == null ? 1 : fb, bs.length - 1)]);          // mo ra: con tro o nut Phat cua bai moi nhat
      } else { var c = d.el.querySelector('[data-nav]'); if (c) N.focus(c); }
    }
    row.appendChild(sbtn('Xoá tất cả', '', function () {
      if (!K.Played.count()) return;
      confirmRemove('XOÁ TOÀN BỘ DANH SÁCH ĐÃ PHÁT?', K.Played.count() + ' bài', 'Toàn bộ danh sách “Bài đã phát” sẽ bị xoá hẳn. Yêu thích và hàng đợi không bị ảnh hưởng.', function () { K.Played.clear(); render(); toast('Đã xoá toàn bộ danh sách đã phát'); });
    }, 'trash'));
    row.appendChild(sbtn('Đóng', 'red', function () { d.close(); }));
    render();
  }

  function toggleTheme() {
    S.darkUi = !S.darkUi;
    document.body.className = S.darkUi ? 'dark' : 'light';
  }
  function toggleQueuePanel() {
    queueHidden = !queueHidden;
    document.body.classList.toggle('noq', queueHidden);
    var b = $('btnQ'), b2 = $('btnQ2'), fa0 = document.activeElement;
    if (b) b.classList.toggle('on', queueHidden);
    if (b2) b2.classList.toggle('on', queueHidden);
    if (fa0 === b2) b = b2;
    holdFocus = true; skipGridFocus = true;           // ve lai luoi nhung KHONG day con tro xuong bai hat
    try { var gs = $('gridScroll'); if (gs) gs.scrollTop = 0; applyGridCols(); } finally { holdFocus = false; skipGridFocus = false; }
    if (b) N.focus(b);                                // con tro dung yen tren nut, de bam lai de hien hang cho
    toast(queueHidden ? 'Đã ẩn hàng chờ' : 'Đã hiện hàng chờ');
  }
  function applyGridCols() { resetGrid(); if (homeMode) renderHome(); else if (favMode) renderFavs(0); else renderSearch(C.search()); }

  /* ---------------------------------------------------------------- phim remote */
  N.onBack = function () {
    if (stack.length) { stack[stack.length - 1].api.close(); return; }
    if (sugVisible()) { hideSug(); sugQuiet = true; try { N.focus($('searchEt')); } finally { sugQuiet = false; } return; }   // BACK: dong bang, khong mo lai
    var q = C.search().query;
    if (K.SearchService.isSubQuery(q) && plReturn) { var b = plReturn; plReturn = null; tvSearch(b); return; }
    if (favMode) { goHome(); return; }
    if (chFromFav && K.SearchService.isSubQuery(q)) { goHome(); return; }
    if (!homeMode) { showHome(); return; }        // BACK tu ket qua tim kiem -> Trang chu; BACK lan nua moi hoi thoat
    confirmExit();
  };
  U.onMenu = function (cur) {
    if (stack.length) return;
    if (cur && cur._pl) showFavPlMenu(cur._pl);
    else if (cur && cur._hit) { if (cur._hit.kind === 'playlist') showPlaylistMenu(cur._hit); else if (cur._hit.kind === 'channel') showChanMenu(cur._hit); else showCardMenu(cur._hit); }
    else if (cur && cur.getAttribute && cur.getAttribute('data-qi')) {
      var id = cur.getAttribute('data-item');
      C.queueItems().forEach(function (q) { if (q.itemId === id) removeQueueItem(q); });
    } else showSettings();
  };
  U.onMedia = function (name) {
    switch (name) {
      case 'playpause': if (lastUi.state === 'PAUSED') C.resume(); else C.pause(); return true;
      case 'play': C.resume(); return true;
      case 'pause': C.pause(); return true;
      case 'next': C.skip(); return true;
      case 'ff': C.seekTo(null, 10000); return true;
      case 'rw': C.seekTo(null, -10000); return true;
      case 'chup': case 'chdown': if (stack.length) return true; showQuickBar(); return true;     // phim CH (remote khong co phim mau): mo bang nut nhanh vong tron
      case 'info': case 'yellow':
        if (lastUi.state === 'PLAYING' || lastUi.state === 'PAUSED') enterFullscreen(); else toast('Chưa có video đang phát');
        return true;
      case 'blue': showDownloads(); return true;
      case 'red': showQuickBar(); return true;      // phim DO: bang nut nhanh hien ngay canh o dang chon
    }
    return false;
  };

  /* ---- Bang nut nhanh (phim CH / phim do): 7 nut xep VONG TRON quanh con tro. O giua = Tim kiem (con tro dung san o do);
     6 nut xung quanh: Trang chu, Yeu thich, Da phat, An/hien hang cho, Cai dat, Tat man hinh. Chon xong / BACK / 10 giay thi tu dong, con tro ve cho cu. ---- */
  function showQuickBar() {
    if (stack.length || screenIsOff) return;
    var fa = document.activeElement, s = stageScale(), SZ = 376, R = 146, BS = 84, cx = 960, cy = 540;
    if (fa && fa !== document.body && fa.getBoundingClientRect) {
      var r = fa.getBoundingClientRect();
      cx = (r.left + r.width / 2 - s.x) / s.s; cy = (r.top + r.height / 2 - s.y) / s.s;
    }
    cx = Math.min(Math.max(SZ / 2 + 10, cx), 1920 - SZ / 2 - 10);
    cy = Math.min(Math.max(SZ / 2 + 10, cy), 1080 - SZ / 2 - 10);
    var body = mk('div', 'qrad'); body.style.width = SZ + 'px'; body.style.height = SZ + 'px';
    var d, timer, center;
    function put(icon, bg, deg, fn) {
      var b = navify(mk('div', 'circle-btn qr', icon === 'mic' ? '<span class="kico"></span>' : I(icon)));
      b.style.background = bg; b.style.width = b.style.height = BS + 'px'; b.style.borderRadius = BS / 2 + 'px';
      var rad = deg * Math.PI / 180, dist = deg === null ? 0 : R;
      b.style.left = Math.round(SZ / 2 + (deg === null ? 0 : R * Math.cos(rad)) - BS / 2) + 'px';
      b.style.top = Math.round(SZ / 2 + (deg === null ? 0 : R * Math.sin(rad)) - BS / 2) + 'px';
      on(b, 'click', function () { d.close(); fn(); });
      body.appendChild(b); return b;
    }
    center = put('search', '#0277BD', null, function () { var f = $('searchEt'); if (f) N.focus(f); });          // giua: Tim kiem
    var A = 360 / 10;                                   // 10 nut quanh o giua, deu nhau
    put('home', '#3949AB', -90, goHomeScreen);                       // tren
    put('heart', '#D81B60', -90 + A, showFavorites);
    put('history', '#EF6C00', -90 + 2 * A, showPlayed);
    put('queue', '#6A1B9A', -90 + 3 * A, toggleQueuePanel);
    put('gear', '#6D4C41', -90 + 4 * A, showSettings);
    put('mic', '#8E24AA', -90 + 5 * A, toggleKaraokeFromTv).classList.add('kbtn', 'kon0');   // Karaoke
    put('mode', '#1565C0', -90 + 6 * A, showModeMenu);                // Che do: MUSIC, KARAOKE / STUBE
    put('shuffle', '#00897B', -90 + 7 * A, function () {          // Ngau nhien / xao tron hang doi
      var on_ = C.toggleShuffle();
      toast(on_ ? 'Phát NGẪU NHIÊN trong hàng đợi: BẬT' : 'Phát ngẫu nhiên: TẮT (phát theo thứ tự)');
    }).classList.add('shbtn');
    put('dice', '#00ACC1', -90 + 8 * A, playRandom).classList.add('rndbtn');                 // Phat ngau nhien vo han
    put('power', '#455A64', -90 + 9 * A, screenOff);
    if (C.karaoke()) center.parentNode.querySelector('.kon0').classList.add('kon');
    if (C.shuffle()) center.parentNode.querySelector('.shbtn').classList.add('kon');
    if (C.randomOn()) center.parentNode.querySelector('.rndbtn').classList.add('kon');
    d = sheet(body, { width: SZ, drop: { x: cx - SZ / 2, y: cy - SZ / 2 }, focus: center, onClose: function () { clearTimeout(timer); } });
    d.el.className += ' qradsheet';
    timer = setTimeout(function () { d.close(); }, 10000);
  }

  /* ---------------------------------------------------------------- nhip 1 giay */
  /* ---- Dong chu chay o dau man hinh: ten bai tiep theo khi gan het bai ---- */
  var nbText = null;
  var NB_SHOW_SEC = 20;
  /* ---- O "Bai tiep theo" noi o goc PHAI DUOI khung video dang phat (giong YouTube): thumbnail nho + ten bai + ten kenh + dem nguoc.
        Nam trong #videoBox nen di theo video ca khi video nho lan toan man hinh. ---- */
  var ncKey = '';
  function updateNextCard(n, rem) {
    var vb = $('videoBox'); if (!vb) return;
    var el = $('nextCard');
    if (!n) { if (el && el.style.display !== 'none') { el.style.display = 'none'; ncKey = ''; } return; }
    if (!el) {
      el = mk('div'); el.id = 'nextCard'; el.style.display = 'none';
      el.innerHTML = '<div class=\"nct\"><img alt=\"\"></div><div class=\"ncx\"><div class=\"ncl\"></div><div class=\"nctt\"></div><div class=\"ncch\"></div></div>';
      vb.appendChild(el);
    }
    var key = (n.videoId || '') + '|' + n.title;
    if (key !== ncKey) {
      ncKey = key;
      var img = el.querySelector('img');
      if (n.videoId && K.ID_RE.test(n.videoId)) { img.style.display = ''; img.onerror = function () { this.style.display = 'none'; }; img.src = K.thumb(n.videoId); }
      else { img.onerror = null; img.removeAttribute('src'); img.style.display = 'none'; }
      el.querySelector('.nctt').textContent = n.title || '';
      el.querySelector('.ncch').textContent = n.channel || '';
    }
    el.querySelector('.ncl').textContent = 'BÀI TIẾP THEO · ' + Math.max(1, Math.ceil(rem)) + 's';
    if (el.style.display !== 'flex') el.style.display = 'flex';
  }
  function updateNextBanner(pg) {
    var el = $('nextBanner');
    if (!el) {
      el = mk('div'); el.id = 'nextBanner'; el.style.display = 'none';
      el.appendChild(mk('span', 'mq'));
      $('stage').appendChild(el);
    }
    var dur = pg[1], rem = dur > 0 ? (dur - pg[0]) / 1000 : 9999;
    var playing = lastUi.state === 'PLAYING' || lastUi.state === 'PAUSED';
    if (playing && dur >= 40000 && rem <= 35) { try { C.prefetchNext(); } catch (e) { } }
    var n = (playing && dur >= 40000 && rem <= NB_SHOW_SEC && rem > 0) ? C.peekNext() : null;
    updateNextCard(n, rem);                                              // o thumbnail nho + ten bai o goc phai duoi (noi tren video dang phat)
    if (!n) { if (el.style.display !== 'none') { el.style.display = 'none'; nbText = null; } return; }
    var text = '▶  Bài tiếp theo:  ' + n.title + (n.channel ? '  ·  ' + n.channel : '');
    var mq = el.firstChild;
    if (text !== nbText) {
      nbText = text;
      mq.textContent = text;
      var secs = Math.max(10, Math.round((1920 + text.length * 19) / 170));
      mq.style.animation = 'none'; void mq.offsetWidth;                 // chay lai tu dau khi doi chu
      mq.style.animation = 'nbScroll ' + secs + 's linear infinite';
    }
    if (el.style.display === 'none') el.style.display = 'block';
  }

  function tick() {
    var d = new Date();
    $('clock').textContent = K.pad2(d.getHours()) + ':' + K.pad2(d.getMinutes());
    updateRemoteSt();
    updateDlBadge();
    $('netText').textContent = navigator.onLine === false ? 'Offline' : 'Có mạng';
    $('qualText').textContent = 'Tối đa ' + S.maxHeight + 'p · YouTube';
    $('resTag').textContent = P.quality || '';
    var pg = C.progress();
    updateNextBanner(pg);
    resumeTick(pg);
    radioTick();
    $('timeR').textContent = K.mmss(pg[1]);
    setSeekUi(scrub != null ? scrub : pg[0], pg[1]);
    setVolSlider(C.currentVolume());
    applyVideoBox();
  }

  /* ---------------------------------------------------------------- khoi dong */
  U.init = function () {
    document.body.className = S.darkUi ? 'dark' : 'light';
    cats = K.Cats.load(); favs = K.Favs.load(); favChans = K.FavChans.load(); favPls = K.FavPls.load();
    K.FavBackup.recover(function (r) {
      if (r.live) {
        favs = K.Favs.load(); favChans = K.FavChans.load(); favPls = K.FavPls.load();
        refreshHearts(); refreshQueue(); renderNowFav(); if (favMode) renderFavs(0, true);
        toast('Đã tự khôi phục Yêu thích từ bản sao lưu trong máy');
      } else if (r.backups) toast('Tìm thấy các bản backup Yêu thích cũ trong máy. Vào Yêu thích > Backup Center để xem.');
      if (favMode) updateFavInfo();
      K.FavBackup.mirrorLive();
      K.FavBackup.check(function () { if (favMode) updateFavInfo(); });
    });
    buildStatic();
    renderRepeat(0); renderShuffle(C.shuffle()); renderKaraokeBtn(C.karaoke()); renderRandom(C.randomOn());
    C.ev.on('ui', renderUi);
    C.ev.on('search', renderSearch);
    C.ev.on('karaoke', renderKaraokeBtn);
    C.ev.on('karaoke', function () {                   // bat/tat Karaoke (TV hoac dien thoai): dong bang chip dang mo va ve lai bo chip theo che do moi (tat -> chip mac dinh)
      var a = document.activeElement, was = sugVisible() && a && sugTopics && sugTopics.contains(a), inSearch = sugVisible() && a === $('searchEt');
      topicsSig = '';
      if (sugVisible() && !kbOn) { hideSug(); if (was) { sugQuiet = true; try { N.focus($('searchEt')); } finally { sugQuiet = false; } } }
      if (sugTopics) { if (a && sugTopics.contains(a)) { try { a.blur(); } catch (e) { } } buildTopics(); }
      if (inSearch) showSug();                         // dang tro o o tim kiem: hien lai bang theo che do moi
    });
    C.ev.on('repeat', renderRepeat);
    C.ev.on('shuffle', renderShuffle);
    C.ev.on('rand', renderRandom);
    C.ev.on('reaction', function (id) { K.fx.fire(id); });
    C.ev.on('message', function (m) { K.fx.message(m.sender, m.text); });
    C.ev.on('volume', showVolume);
    C.ev.on('volumeQuiet', function (v) { setVolSlider(v); });
    C.ev.on('favs', function () { favs = K.Favs.load(); favChans = K.FavChans.load(); favPls = K.FavPls.load(); if (favMode) { var fa0 = document.activeElement; renderFavs(0, stack.length > 0 || !(fa0 && $('grid').contains(fa0))); } else refreshHearts(); refreshQueue(); renderNowFav(); });   // dang mo popup / con tro ngoai luoi (vd nut tai khoan): ve lai danh sach nhung KHONG keo con tro sang the dau
    C.ev.on('cats', function () {
      var curQ = cats[selCat] ? cats[selCat].q : null;
      cats = K.Cats.load();
      selCat = curQ == null ? -1 : (function () { var r = -1; cats.forEach(function (c, i) { if (c.q === curQ && r < 0) r = i; }); return r; })();
      renderCats();
    });
    on($('blackout'), 'mousedown', function () { U.wake(); });
    setInterval(autoFullscreenCheck, 200);
    setInterval(tick, 1000);
    window.addEventListener('resize', function () { applyVideoBox(); });
    tick();
    renderUi({ state: 'IDLE', nowTitle: null, message: null });
    setTimeout(function () {
      applyVideoBox();
      if (!startedSearch && !C.search().query) {
        startedSearch = true;
        if (hasHomeData() || !cats.length) showHome(); else selectCat(0);     // co lich su/yeu thich -> mo Trang chu; may moi -> the loai dau nhu cu
      }
    }, 50);
    if (K.Profiles.takeFocusFlag()) setTimeout(keepOnProfileBtn, 150);     // vua doi / tao tai khoan: con tro o lai nut tai khoan, khong nhay sang Yeu thich
  };
  U._state = function () { return { favMode: favMode, selCat: selCat, cats: cats, favs: favs, stack: stack.length, fullscreen: fullscreen }; };
})();
