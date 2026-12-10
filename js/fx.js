/* Hieu ung cam xuc (tha tim, phao hoa...) + tin nhan chu chay tu dien thoai.
 * Port tu ReactionView.kt / MessageView.kt. 76 hieu ung trong ham fire() duoc chuyen tu dong tu ma Kotlin. */
(function () {
  'use strict';
  var K = window.K;

  var IDS = ["heart", "clap", "party", "fire", "star", "laugh", "love", "mic", "rose", "firework", "like", "beer", "crown", "dance", "balloon", "cry", "rainbow", "unicorn", "rocket", "lightning", "snow", "sakura", "butterfly", "diamond", "trophy", "champagne", "cheers", "guitar", "drum", "cool", "partyface", "wow", "kiss", "ghost", "cake", "money", "meteor", "sun", "moon", "whale", "dolphin", "pizza", "icecream", "popcorn", "gift", "sax", "trumpet", "dragon", "catlove", "skull", "ufo", "clover", "firecracker", "bomb", "hundred", "muscle", "volcano", "wave", "galaxy", "sparkler", "lantern", "lixi", "xmas", "tiger", "panda", "frog", "eagle", "burger", "coffee", "sunflower", "ring", "medal", "racecar", "plane", "pray", "mindblow"];
  K.REACT_IDS = {};
  IDS.forEach(function (id) { K.REACT_IDS[id] = 1; });

  var cv = null, ctx = null, W = 1920, H = 1080, d = 1.5;
  var parts = [], pending = [];
  var cache = {};
  var MAX_PARTS = 320;
  var running = false, last = 0;

  var confettiColors = [0xFFFF4D8D, 0xFFFFD43B, 0xFF29D3FF, 0xFFFF9F1C, 0xFF5CE65C, 0xFFB36BFF, 0xFFFF4D4D, 0xFFFFFFFF];
  var fireColors = [0xFFFF5C8A, 0xFFFFD43B, 0xFF4DD2FF, 0xFF7CFF6B, 0xFFFF9F1C, 0xFFC77DFF, 0xFFFFFFFF];

  function rnd(a, b) { return a + Math.random() * (b - a); }
  function pick(a) { return a[Math.floor(Math.random() * a.length)]; }
  function rad(x) { return x * Math.PI / 180; }
  function deg(x) { return x * 180 / Math.PI; }
  function vw() { return W; }
  function vh() { return H; }
  function bigSz() { return Math.min(W, H) * 0.42; }
  function css(n, mulA) {
    var a = ((n >>> 24) & 255) / 255 * (mulA == null ? 1 : mulA);
    return 'rgba(' + ((n >>> 16) & 255) + ',' + ((n >>> 8) & 255) + ',' + (n & 255) + ',' + a.toFixed(3) + ')';
  }

  function Part(kind, o) {
    this.kind = kind;                 // 0 emoji, 1 giay, 3 tia lua, 5 vong song, 6 chop sang
    this.emoji = o.emoji || null;
    this.x = o.x || 0; this.y = o.y || 0;
    this.vx = o.vx || 0; this.vy = o.vy || 0;
    this.g = o.g || 0; this.drag = o.drag || 0;
    this.size = o.size || 0; this.size2 = o.size2 || 0;
    this.rot = o.rot || 0; this.vrot = o.vrot || 0;
    this.life = o.life == null ? 2 : o.life; this.delay = o.delay || 0;
    this.env = o.env || 0;            // 0: mo dan cuoi, 1: pop, 2: khong doi, 3: phong ra roi mo dan
    this.color = o.color == null ? 0xFFFFFFFF : o.color;
    this.sway = o.sway || 0; this.swayS = o.swayS || 0; this.phase = o.phase || 0;
    this.flip = !!o.flip; this.flipS = o.flipS || 0;
    this.wobA = o.wobA || 0; this.wobS = o.wobS || 0;
    this.pulse = o.pulse || 0;
    this.hopH = o.hopH || 0; this.hopS = o.hopS || 0;
    this.mt = o.mt || 0; this.sx = o.sx || 0; this.sy = o.sy || 0; this.tx = o.tx || 0; this.ty = o.ty || 0; this.ease = o.ease || 0;
    this.end = o.end || 0;            // 1: no phao hoa, 2: va cham
    this.age = 0; this.px = 0; this.py = 0;
  }

  function bmp(e) {
    var b = cache[e];
    if (b) return b;
    var s = 192;
    b = document.createElement('canvas');
    b.width = s; b.height = s;
    var c = b.getContext('2d');
    c.font = Math.round(s * 0.78) + 'px sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(e, s / 2, s / 2 + s * 0.04);
    cache[e] = b;
    return b;
  }

  function add(p) { if (parts.length + pending.length < MAX_PARTS) pending.push(p); }

  function ease(kind, u) {
    switch (kind) {
      case 1: {
        var t = u;
        if (t < 1 / 2.75) return 7.5625 * t * t;
        if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
        if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
        t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
      }
      case 2: { var c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); }
      case 3: return u * u;
      case 4: return u;
      default: return 1 - (1 - u) * (1 - u);
    }
  }

  /* ---------------------------------------------------------------- builders */
  function emo(e, x, y, size, o) {
    o = o || {};
    var p = new Part(0, {
      emoji: e, x: x, y: y, vx: o.vx, vy: o.vy, g: o.g, drag: o.drag, size: size,
      life: o.life == null ? 2 : o.life, delay: o.delay, env: o.env,
      sway: o.sway, swayS: rnd(0.8, 2.2), phase: rnd(0, 6.28), rot: o.rot, vrot: o.rotSpeed
    });
    add(p);
    return p;
  }

  function rain(list, count, dpMin, dpMax, spread, vMin, vMax) {
    if (vMin === undefined) vMin = 230; if (vMax === undefined) vMax = 420;
    for (var n = 0; n < count; n++) {
      var sz = rnd(dpMin, dpMax) * d, vy = rnd(vMin, vMax) * d;
      var life = (vh() + sz * 2) / vy;
      emo(pick(list), rnd(0, vw()), -sz, sz, { vy: vy, life: life, delay: rnd(0, spread), env: 2, sway: rnd(10, 40) * d, rotSpeed: rnd(-40, 40) });
    }
  }

  function rise(list, count, dpMin, dpMax, spread, vMin, vMax) {
    if (vMin === undefined) vMin = 200; if (vMax === undefined) vMax = 380;
    for (var n = 0; n < count; n++) {
      var sz = rnd(dpMin, dpMax) * d, vy = -rnd(vMin, vMax) * d;
      var life = (vh() + sz * 2) / -vy;
      emo(pick(list), rnd(0, vw()), vh() + sz, sz, { vy: vy, life: life, delay: rnd(0, spread), env: 2, sway: rnd(12, 50) * d, rotSpeed: rnd(-25, 25) });
    }
  }

  function pop(e, scale, life, o) {
    o = o || {};
    if (scale === undefined) scale = 1; if (life === undefined) life = 2.6;
    var p = new Part(0, {
      emoji: e, x: vw() / 2, y: vh() * (o.cy == null ? 0.5 : o.cy), size: bigSz() * scale, life: life, delay: o.delay || 0, env: 1,
      wobA: o.wobble == null ? 6 : o.wobble, wobS: 7, pulse: o.pulse || 0
    });
    add(p);
    return p;
  }

  function ring(color, delay) {
    add(new Part(5, { x: vw() / 2, y: vh() / 2, size: bigSz() * 0.35, size2: bigSz() * 1.25, life: 0.9, delay: delay || 0, color: color }));
  }

  function flash(color, delay, life) {
    add(new Part(6, { life: life == null ? 0.45 : life, delay: delay || 0, color: color, size: rnd(0, 6.28) }));
  }

  function clink(e) {
    var w = vw(), h = vh(), sz = bigSz() * 0.7, cy = h * 0.5, gap = sz * 0.42;
    var l = emo(e, -sz, cy, sz, { life: 2.6, env: 0 });
    l.mt = 0.55; l.sx = -sz; l.sy = cy; l.tx = w / 2 - gap; l.ty = cy; l.ease = 2; l.rot = 14; l.end = 2;
    var r = emo(e, w + sz, cy, sz, { life: 2.6, env: 0 });
    r.mt = 0.55; r.sx = w + sz; r.sy = cy; r.tx = w / 2 + gap; r.ty = cy; r.ease = 2; r.rot = -14; r.flip = true;
  }

  function dropIn(e, scale, life) {
    if (life === undefined) life = 3.0;
    var w = vw(), h = vh(), sz = bigSz() * scale;
    var c = emo(e, w / 2, -sz, sz, { life: life, env: 0 });
    c.mt = 0.9; c.sx = w / 2; c.sy = -sz; c.tx = w / 2; c.ty = h * 0.5; c.ease = 1;
  }

  function burst(list, x, y, count, dpMin, dpMax, vMin, vMax, delay, gdp, o) {
    if (vMin === undefined) vMin = 350; if (vMax === undefined) vMax = 950;
    if (delay === undefined) delay = 0; if (gdp === undefined) gdp = 380;
    if (o) { if (o.delay != null) delay = o.delay; if (o.gdp != null) gdp = o.gdp; if (o.vMin != null) vMin = o.vMin; if (o.vMax != null) vMax = o.vMax; }
    for (var n = 0; n < count; n++) {
      var a = rnd(0, 6.2832), v = rnd(vMin, vMax) * d, sz = rnd(dpMin, dpMax) * d;
      emo(pick(list), x, y, sz, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: gdp * d, drag: 1.7, life: rnd(1.4, 2.3), delay: delay, env: 3, rotSpeed: rnd(-240, 240) });
    }
  }

  function cannon(fromLeft, count, delay) {
    var ox = fromLeft ? vw() * 0.03 : vw() * 0.97, oy = vh() * 1.02;
    for (var n = 0; n < count; n++) {
      var a = rad(rnd(52, 82)), v = rnd(1000, 2300) * d, dir = fromLeft ? 1 : -1;
      var streamer = Math.random() * 100 < 22;
      add(new Part(1, {
        x: ox, y: oy, vx: Math.cos(a) * v * dir, vy: -Math.sin(a) * v, g: 430 * d, drag: 2.2,
        size: streamer ? rnd(4, 6) * d : rnd(8, 16) * d, size2: streamer ? rnd(26, 44) * d : rnd(5, 10) * d,
        rot: rnd(0, 360), vrot: rnd(-420, 420), life: rnd(3.2, 4.8), delay: delay + rnd(0, 0.25), env: 0,
        color: pick(confettiColors), sway: rnd(10, 30) * d, swayS: rnd(1.5, 4), phase: rnd(0, 6.28), flipS: rnd(6, 14)
      }));
    }
  }

  function rocket(delay) {
    var sx = rnd(vw() * 0.15, vw() * 0.85), ty = rnd(vh() * 0.18, vh() * 0.5), life = rnd(0.75, 1.05);
    add(new Part(3, { x: sx, y: vh(), size: 3.5 * d, life: life, delay: delay, env: 2, color: 0xFFFFFFFF,
      mt: life, sx: sx, sy: vh(), tx: sx + rnd(-60, 60) * d, ty: ty, ease: 0, end: 1 }));
  }

  function explode(x, y, c1) {
    var c2 = pick(fireColors), n = 44;
    for (var i = 0; i < n; i++) {
      var a = 2 * Math.PI * i / n + rnd(-0.08, 0.08), ring2 = i % 2 === 0;
      var v = (ring2 ? rnd(420, 560) : rnd(230, 330)) * d;
      add(new Part(3, { x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 170 * d, drag: 1.6,
        size: rnd(2.8, 4.6) * d, life: rnd(1.2, 1.9), env: 0, color: ring2 ? c1 : c2 }));
    }
    for (var k = 0; k < 8; k++) {
      var a2 = rnd(0, 6.28), v2 = rnd(60, 220) * d;
      add(new Part(3, { x: x, y: y, vx: Math.cos(a2) * v2, vy: Math.sin(a2) * v2, g: 120 * d, drag: 1.2,
        size: rnd(2, 3.4) * d, life: rnd(1.4, 2.2), env: 0, color: 0xFFFFFFFF }));
    }
  }

  function impact(x, y) {
    burst(['✨', '💦', '⭐'], x, y, 16, 34, 70, 300, 800);
    for (var n = 0; n < 26; n++) {
      var a = rnd(0, 6.28), v = rnd(300, 900) * d;
      add(new Part(1, { x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 250 * d, g: 430 * d, drag: 2,
        size: rnd(8, 14) * d, size2: rnd(5, 9) * d, rot: rnd(0, 360), vrot: rnd(-400, 400), life: rnd(1.8, 2.8), env: 0,
        color: pick(confettiColors), flipS: rnd(6, 14) }));
    }
  }

  /* ---------------------------------------------------------------- 76 hieu ung (sinh tu dong tu Kotlin) */
  function fire(id) {
    var w = vw(), h = vh(), big = bigSz();
    switch (id) {
      case 'heart': {
                rain(["❤️", "💖", "💗", "💕", "💝"], 18, 70, 150, 2.0)
                rain(["❤️", "💗"], 16, 28, 56, 2.4, 300, 520)
            
      break; }
      case 'clap': {
                ring(0xFFFFE066)
                pop("👏", 1, 2.8, {wobble: 5, pulse: 0.10})
                burst(["✨", "⭐", "👏"], w / 2, h / 2, 16, 30, 70, undefined, undefined, undefined, undefined, {delay: 0.1})
                cannon(true, 22, 0.25); cannon(false, 22, 0.25)
            
      break; }
      case 'party': {
                cannon(true, 70, 0); cannon(false, 70, 0)
                cannon(true, 40, 0.7); cannon(false, 40, 0.7)
                burst(["🎉", "🎊"], w * 0.05, h * 0.95, 5, 60, 110, 900, 1500, 0, 500)
                burst(["🎉", "🎊"], w * 0.95, h * 0.95, 5, 60, 110, 900, 1500, 0, 500)
            
      break; }
      case 'fire': {
                rise(["🔥", "🔥", "🔥", "🧡"], 26, 70, 170, 1.8, 260, 520)
            
      break; }
      case 'star': {
                ring(0xFFFFF3B0)
                pop("⭐", 0.9, 2.4, {wobble: 12})
                burst(["⭐", "🌟", "✨"], w / 2, h / 2, 34, 36, 96, 450, 1100, 0.05, 300)
            
      break; }
      case 'laugh': {
                pop("😂", 1, 2.6, {wobble: 9, pulse: 0.05})
                burst(["😂", "🤣"], w / 2, h / 2, 14, 50, 100, 500, 1000, 0.1, 450)
                rain(["😂", "🤣"], 10, 50, 100, 1.6)
            
      break; }
      case 'love': {
                ring(0xFFFF8FB5)
                pop("😍", 0.95, 2.6, {wobble: 6, pulse: 0.04})
                rise(["❤️", "😍", "💘", "💖"], 22, 60, 130, 1.8)
            
      break; }
      case 'mic': {
                pop("🎤", 0.85, 2.6, {wobble: 14})
                for (var _r = 0; _r < 22; _r++) {
                    var a = rad(rnd(205, 335))
                    var v = rnd(450, 1000) * d
                    emo(pick(["🎵", "🎶", "🎼"]), w / 2, h * 0.5, rnd(48, 100) * d, {vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260 * d, drag: 1.2, life: rnd(1.8, 2.8), delay: rnd(0.1, 1.0), env: 3, rotSpeed: rnd(-90, 90)})
                }
            
      break; }
      case 'rose': {
                rain(["🌹", "🌹", "🌸", "💮"], 28, 60, 130, 2.2, 190, 340)
            
      break; }
      case 'firework': {
                for (var i = 0; i < 6; i++) rocket(i * 0.45)
            
      break; }
      case 'like': {
                ring(0xFF7CC8FF)
                pop("👍", 1, 2.6, {wobble: 8, pulse: 0.06})
                burst(["✨", "💯", "👍"], w / 2, h / 2, 18, 36, 80, undefined, undefined, undefined, undefined, {delay: 0.1})
                cannon(true, 26, 0.2); cannon(false, 26, 0.2)
            
      break; }
      case 'beer': {
                var sz = big * 0.7
                var cy = h * 0.5
                var gap = sz * 0.42
                var l = emo("🍺", -sz, cy, sz, {life: 2.6, env: 2})
                l.mt = 0.55; l.sx = -sz; l.sy = cy; l.tx = w / 2 - gap; l.ty = cy; l.ease = 2; l.rot = 14; l.end = 2
                var r = emo("🍺", w + sz, cy, sz, {life: 2.6, env: 2})
                r.mt = 0.55; r.sx = w + sz; r.sy = cy; r.tx = w / 2 + gap; r.ty = cy; r.ease = 2; r.rot = -14; r.flip = true
                // lam mo dan o cuoi bang env 0 (ghi de env 2)
                l.env = 0; r.env = 0
            
      break; }
      case 'crown': {
                var sz = big * 0.95
                var c = emo("👑", w / 2, -sz, sz, {life: 3.0, env: 0})
                c.mt = 0.9; c.sx = w / 2; c.sy = -sz; c.tx = w / 2; c.ty = h * 0.5; c.ease = 1
                ring(0xFFFFD43B, 0.7)
                rain(["⭐", "✨", "🌟"], 20, 40, 90, 2.0, 200, 360)
            
      break; }
      case 'dance': {
                var list = ["💃", "🕺"]
                for (var i = 0; i < 5; i++) {
                    var sz = rnd(90, 140) * d
                    var fromLeft = i % 2 == 0
                    var speed = rnd(w * 0.18, w * 0.28)
                    var p = emo(list[i % 2], (fromLeft ? -sz : w + sz), h - sz * 0.7, sz, {vx: (fromLeft ? speed : -speed), life: (w + sz * 2) / speed, delay: i * 0.35, env: 2})
                    p.hopH = rnd(0.35, 0.6) * sz; p.hopS = rnd(6, 9)
                    p.wobA = 12; p.wobS = rnd(6, 9)
                }
                rise(["🎶", "🎵", "✨"], 18, 40, 90, 2.0, 180, 320)
            
      break; }
      case 'balloon': {
                rise(["🎈"], 16, 90, 170, 2.0, 150, 300)
                rise(["🎈", "🎀"], 6, 50, 90, 2.4, 180, 340)
            
      break; }
      case 'cry': {
                pop("😭", 0.95, 2.8, {wobble: 5, pulse: 0.03})
                rain(["💧"], 28, 34, 62, 2.0, 260, 460)
            
      break; }
      case 'rainbow': {
                ring(0xFFFF8A80); ring(0xFFFFEB3B, 0.15); ring(0xFF80D8FF, 0.3)
                pop("🌈", 1.15, 3.0, {wobble: 3, pulse: 0.03})
                rise(["✨", "⭐", "🌟", "💖"], 24, 40, 90, 2.0, 180, 340)
            
      break; }
      case 'unicorn': {
                ring(0xFFE1BEE7)
                pop("🦄", 1, 3.0, {wobble: 8, pulse: 0.04})
                burst(["✨", "💖", "🌈", "⭐"], w / 2, h / 2, 28, 36, 90, 400, 1000, 0.1, 300)
                rise(["✨", "💜", "🌈"], 18, 40, 90, 2.2, 160, 300)
            
      break; }
      case 'rocket': {
                // ten lua bay cheo tu goc duoi trai len, de lai vet lua, roi no phao hoa
                var sz = big * 0.55
                var sx = w * 0.08; var sy = h + sz * 0.6
                var tx = w * 0.55; var ty = h * 0.3
                var mt = 1.0
                var rk = emo("🚀", sx, sy, sz, {life: mt, env: 2})
                rk.mt = mt; rk.sx = sx; rk.sy = sy; rk.tx = tx; rk.ty = ty; rk.ease = 3; rk.end = 1
                rk.rot = (deg(Math.atan2((ty - sy), (tx - sx))) + 45.0)
                for (var i = 0; i < 26; i++) {
                    var u = i / 26
                    var e = u * u
                    emo((i % 3 == 0 ? "✨" : "🔥"), sx + (tx - sx) * e, sy + (ty - sy) * e, rnd(30, 62) * d, {life: 0.7, delay: mt * u, env: 0})
                }
                flash(0x66FFD54F, mt, 0.3)
                burst(["⭐", "✨", "🌟"], tx, ty, 26, 36, 84, 350, 950, mt, 260)
                for (var i = 0; i < 3; i++) rocket(mt + 0.15 + i * 0.35)
            
      break; }
      case 'lightning': {
                flash(0xBBFFFFFF, 0, 0.5); flash(0x99FFF59D, 0.55, 0.4)
                ring(0xFFFFF176)
                pop("⚡", 1.1, 2.4, {wobble: 4, pulse: 0.09})
                burst(["⚡", "✨", "💥"], w / 2, h / 2, 22, 40, 100, 500, 1200, 0.05, 300)
                rain(["⚡"], 10, 50, 100, 1.2, 500, 800)
            
      break; }
      case 'snow': {
                rain(["❄️", "❄️", "❄️", "✨", "⛄"], 46, 30, 84, 3.0, 90, 190)
            
      break; }
      case 'sakura': {
                rain(["🌸", "🌸", "🌸", "💮"], 48, 26, 74, 3.0, 100, 220)
            
      break; }
      case 'butterfly': {
                rise(["🦋"], 22, 56, 120, 2.6, 90, 210)
                rise(["🌸", "✨"], 14, 26, 50, 2.4, 120, 240)
            
      break; }
      case 'diamond': {
                ring(0xFF80DEEA); ring(0xFFE0F7FA, 0.2)
                pop("💎", 1, 2.8, {wobble: 7, pulse: 0.05})
                burst(["💎", "✨", "💠"], w / 2, h / 2, 26, 36, 90, 400, 1050, 0.1, 320)
                rain(["✨", "💎"], 16, 30, 70, 2.0, 200, 340)
            
      break; }
      case 'trophy': {
                dropIn("🏆", 1)
                ring(0xFFFFD43B, 0.7)
                cannon(true, 36, 0.75); cannon(false, 36, 0.75)
                rain(["⭐", "✨", "🌟"], 14, 36, 80, 2.0, 200, 340)
            
      break; }
      case 'champagne': {
                pop("🍾", 0.9, 2.6, {wobble: 14})
                burst(["💦", "✨", "🥂", "⭐"], w / 2, h * 0.34, 30, 34, 80, 500, 1300, 0.25, 420)
                cannon(true, 30, 0.3); cannon(false, 30, 0.3)
                flash(0x55FFFFFF, 0.25, 0.25)
            
      break; }
      case 'cheers': {
                clink("🥂")
                rise(["✨", "🥂", "⭐"], 14, 36, 80, 2.0, 160, 300)
            
      break; }
      case 'guitar': {
                pop("🎸", 0.9, 2.8, {wobble: 16, pulse: 0.03})
                for (var _r = 0; _r < 30; _r++) {
                    var a = rad(rnd(190, 350))
                    var v = rnd(450, 1100) * d
                    emo(pick(["🎵", "🎶", "🎼", "✨"]), w / 2, h * 0.5, rnd(44, 96) * d, {vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 260 * d, drag: 1.2, life: rnd(1.8, 2.8), delay: rnd(0.1, 1.3), env: 3, rotSpeed: rnd(-110, 110)})
                }
            
      break; }
      case 'drum': {
                pop("🥁", 0.95, 2.8, {wobble: 3, pulse: 0.14})
                for (var i = 0; i < 5; i++) ring(confettiColors[i % confettiColors.length], i * 0.28)
                burst(["🎵", "💥", "✨"], w / 2, h / 2, 20, 36, 84, 400, 1000, 0.2, 320)
            
      break; }
      case 'cool': {
                dropIn("😎", 0.95, 2.8)
                ring(0xFF80D8FF, 0.75)
                burst(["💯", "✨", "😎", "🔥"], w / 2, h / 2, 22, 36, 86, 450, 1100, 0.8, 320)
            
      break; }
      case 'partyface': {
                pop("🥳", 1, 2.8, {wobble: 8, pulse: 0.05})
                cannon(true, 50, 0.1); cannon(false, 50, 0.1)
                rise(["🎈", "🎉", "🎊"], 14, 60, 120, 2.0, 180, 340)
            
      break; }
      case 'wow': {
                ring(0xFFFFF3B0); ring(0xFFFFCC80, 0.2)
                pop("🤩", 1, 2.6, {wobble: 6, pulse: 0.09})
                burst(["⭐", "🌟", "✨", "💫"], w / 2, h / 2, 36, 34, 96, 450, 1150, 0.05, 300)
            
      break; }
      case 'kiss': {
                pop("😘", 0.95, 2.6, {wobble: 7, pulse: 0.04})
                rise(["💋", "💕", "❤️", "😘", "💖"], 26, 50, 120, 2.0, 200, 380)
            
      break; }
      case 'ghost': {
                pop("👻", 0.95, 2.8, {wobble: 12, pulse: 0.03})
                rise(["👻", "🎃", "🦇"], 14, 56, 120, 2.4, 120, 240)
                flash(0x33B388FF, 0, 0.5)
            
      break; }
      case 'cake': {
                pop("🎂", 1, 3.0, {wobble: 5, pulse: 0.04})
                cannon(true, 36, 0.15); cannon(false, 36, 0.15)
                rise(["🎈", "🎁", "🎉"], 14, 56, 110, 2.2, 170, 320)
            
      break; }
      case 'money': {
                pop("🤑", 0.85, 2.4, {wobble: 7, pulse: 0.05})
                rain(["💰", "💵", "💎", "💵"], 34, 50, 110, 2.2, 300, 540)
            
      break; }
      case 'meteor': {
                // 3 sao bang rot cheo tu goc tren phai, de lai vet sang, cham dat thi bung no
                for (var i = 0; i < 3; i++) {
                    var sz = big * 0.5
                    var tx = w * (0.28 + 0.22 * i); var ty = h * (0.5 + 0.06 * i)
                    var sy = -sz; var sx = tx + (ty - sy)
                    var mt = 0.85; var dl = i * 0.45
                    var m = emo("☄️", sx, sy, sz, {life: mt, delay: dl, env: 2})
                    m.mt = mt; m.sx = sx; m.sy = sy; m.tx = tx; m.ty = ty; m.ease = 3
                    for (var k = 0; k < 14; k++) {
                        var u = k / 14; var e = u * u
                        emo((k % 3 == 0 ? "✨" : "🔥"), sx + (tx - sx) * e, sy + (ty - sy) * e, rnd(26, 54) * d, {life: 0.6, delay: dl + mt * u, env: 0})
                    }
                    flash(0x55FFB74D, dl + mt, 0.3)
                    burst(["💥", "🔥", "✨", "⭐"], tx, ty, 16, 34, 80, 350, 900, dl + mt, 300)
                }
            
      break; }
      case 'sun': {
                ring(0xFFFFB74D); ring(0xFFFFE082, 0.2); ring(0xFFFFF3B0, 0.4)
                var p = pop("☀️", 1.1, 3.0, {wobble: 2, pulse: 0.04}); p.vrot = 22
                flash(0x44FFE082, 0, 0.5)
                burst(["✨", "🌞", "⭐", "🌟"], w / 2, h / 2, 26, 34, 84, 400, 1000, 0.1, 260)
            
      break; }
      case 'moon': {
                ring(0xFFB3C7FF)
                pop("🌙", 1, 3.2, {wobble: 6, pulse: 0.03})
                rain(["⭐", "✨", "🌟", "💫"], 30, 30, 70, 2.6, 80, 170)
            
      break; }
      case 'whale': {
                var sz = big * 0.85
                var y0 = h * 0.58
                var wh = emo("🐳", -sz, y0, sz, {life: 3.2, env: 2, rot: -4})
                wh.mt = 3.2; wh.sx = -sz; wh.sy = y0; wh.tx = w + sz; wh.ty = y0; wh.ease = 4; wh.wobA = 6; wh.wobS = 2.5
                for (var i = 0; i < 9; i++) {
                    var u = (i + 1) / 10
                    burst(["💦", "💧", "✨"], -sz + (w + 2 * sz) * u, y0 - sz * 0.35, 5, 28, 56, 160, 520, 3.2 * u, 520)
                }
                rise(["💧", "🐟", "💦"], 18, 34, 70, 2.4, 140, 280)
            
      break; }
      case 'dolphin': {
                for (var i = 0; i < 3; i++) {
                    var sz = rnd(100, 150) * d
                    var speed = rnd(w * 0.22, w * 0.3)
                    var p = emo("🐬", -sz, h * (0.78 - i * 0.06), sz, {vx: speed, life: (w + sz * 2) / speed, delay: i * 0.45, env: 2})
                    p.hopH = rnd(0.9, 1.5) * sz * 1.8; p.hopS = rnd(2.2, 3.0); p.flip = true
                }
                rise(["💦", "💧", "🌊", "✨"], 22, 36, 76, 2.2, 150, 300)
            
      break; }
      case 'pizza': {
                rain(["🍕", "🍕", "🍕", "🧀", "🍅"], 30, 56, 120, 2.2, 220, 400)
            
      break; }
      case 'icecream': {
                rain(["🍦", "🍨", "🍧", "🍭", "🍦"], 30, 52, 112, 2.2, 200, 380)
            
      break; }
      case 'popcorn': {
                pop("🍿", 0.85, 2.6, {wobble: 8, pulse: 0.05})
                for (var _r = 0; _r < 40; _r++) {
                    var a = rad(rnd(215, 325))
                    var v = rnd(600, 1500) * d
                    emo(pick(["🍿", "🌽", "✨", "🍿"]), w / 2, h * 0.55, rnd(36, 84) * d, {vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 700 * d, drag: 0.8, life: rnd(1.8, 2.8), delay: rnd(0.1, 1.2), env: 3, rotSpeed: rnd(-200, 200)})
                }
            
      break; }
      case 'gift': {
                dropIn("🎁", 0.95, 3.0)
                ring(0xFFFF8FB5, 0.85)
                flash(0x55FFFFFF, 0.9, 0.3)
                burst(["🎀", "🎉", "✨", "💖", "🎊"], w / 2, h / 2, 28, 36, 90, 450, 1100, 0.9, 320)
                cannon(true, 30, 0.9); cannon(false, 30, 0.9)
            
      break; }
      case 'sax': {
                pop("🎷", 0.9, 2.8, {wobble: 12, pulse: 0.03})
                for (var _r = 0; _r < 32; _r++) {
                    var a = rad(rnd(190, 350))
                    var v = rnd(450, 1100) * d
                    emo(pick(["🎵", "🎶", "🎼", "✨", "🎷"]), w / 2, h * 0.5, rnd(40, 90) * d, {vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: 240 * d, drag: 1.2, life: rnd(1.8, 2.8), delay: rnd(0.1, 1.3), env: 3, rotSpeed: rnd(-100, 100)})
                }
            
      break; }
      case 'trumpet': {
                ring(0xFFFFD43B); ring(0xFFFFF3B0, 0.25)
                pop("🎺", 0.9, 2.6, {wobble: 10, pulse: 0.08})
                cannon(true, 36, 0.2); cannon(false, 36, 0.2)
                burst(["🎶", "🎵", "⭐", "✨"], w / 2, h / 2, 22, 36, 84, 450, 1100, 0.15, 300)
            
      break; }
      case 'dragon': {
                var sz = big * 0.8
                var y0 = h * 0.35; var y1 = h * 0.6
                var dr = emo("🐉", -sz, y0, sz, {life: 2.6, env: 2})
                dr.mt = 2.6; dr.sx = -sz; dr.sy = y0; dr.tx = w + sz; dr.ty = y1; dr.ease = 4; dr.wobA = 5; dr.wobS = 4
                for (var i = 0; i < 34; i++) {
                    var u = i / 34
                    emo((i % 4 == 0 ? "✨" : "🔥"), -sz + (w + 2 * sz) * u - sz * 0.45, y0 + (y1 - y0) * u, rnd(34, 74) * d, {vy: rnd(-60, 60) * d, life: 0.8, delay: 2.6 * u, env: 0})
                }
                flash(0x44FF7043, 0, 0.5)
                rise(["🔥", "✨"], 14, 40, 90, 2.0, 200, 380)
            
      break; }
      case 'catlove': {
                pop("😻", 0.95, 2.8, {wobble: 7, pulse: 0.05})
                rise(["💖", "💕", "🐾", "❤️", "😻"], 26, 46, 110, 2.2, 190, 360)
            
      break; }
      case 'skull': {
                pop("💀", 0.95, 2.6, {wobble: 9, pulse: 0.05})
                rain(["💀", "☠️", "😂", "💀"], 26, 50, 104, 2.0, 260, 460)
                flash(0x33B388FF, 0, 0.4)
            
      break; }
      case 'ufo': {
                var sz = big * 0.6
                var y0 = h * 0.18; var y1 = h * 0.3
                var u0 = emo("🛸", -sz, y0, sz, {life: 2.8, env: 2})
                u0.mt = 2.8; u0.sx = -sz; u0.sy = y0; u0.tx = w + sz; u0.ty = y1; u0.ease = 4; u0.wobA = 8; u0.wobS = 5
                for (var i = 0; i < 26; i++) {
                    var u = i / 26
                    emo((i % 2 == 0 ? "✨" : "💫"), -sz + (w + 2 * sz) * u, y0 + (y1 - y0) * u + sz * 0.4, rnd(28, 60) * d, {vy: rnd(120, 260) * d, life: 1.2, delay: 2.8 * u, env: 0})
                }
                rise(["👽", "✨", "🌟"], 12, 56, 110, 2.4, 150, 280)
            
      break; }
      case 'clover': {
                rain(["🍀", "🍀", "🍀", "✨", "🍃"], 40, 36, 90, 2.8, 110, 240)
            
      break; }
      case 'firecracker': {
                pop("🧨", 0.7, 1.0, {wobble: 12, pulse: 0.1})
                for (var i = 0; i < 8; i++) {
                    var bx = rnd(w * 0.15, w * 0.85); var by = rnd(h * 0.2, h * 0.7)
                    flash(0x55FFCC80, 0.9 + i * 0.14, 0.15)
                    burst(["💥", "✨", "🔥", "⭐"], bx, by, 8, 30, 70, 300, 800, 0.9 + i * 0.14, 260)
                }
                cannon(true, 24, 1.0); cannon(false, 24, 1.0)
                for (var i = 0; i < 3; i++) rocket(1.2 + i * 0.4)
            
      break; }
      case 'bomb': {
                pop("💣", 0.8, 1.2, {wobble: 10, pulse: 0.12})
                flash(0xCCFFFFFF, 1.05, 0.4); flash(0x99FF8A65, 1.45, 0.4)
                ring(0xFFFF8A65, 1.05); ring(0xFFFFD43B, 1.2)
                pop("💥", 1.2, 1.6, {wobble: 4, pulse: 0.08, delay: 1.05})
                burst(["💥", "🔥", "✨", "⭐"], w / 2, h / 2, 34, 36, 96, 500, 1300, 1.05, 320)
            
      break; }
      case 'hundred': {
                ring(0xFFFF5252); ring(0xFFFF8A80, 0.2)
                pop("💯", 1.1, 2.6, {wobble: 6, pulse: 0.1})
                cannon(true, 30, 0.15); cannon(false, 30, 0.15)
                burst(["💯", "🔥", "✨"], w / 2, h / 2, 22, 36, 86, 450, 1100, 0.15, 300)
            
      break; }
      case 'muscle': {
                ring(0xFFFFB74D)
                pop("💪", 1, 2.6, {wobble: 10, pulse: 0.09})
                burst(["💪", "🔥", "✨", "💥"], w / 2, h / 2, 24, 36, 90, 450, 1100, 0.1, 300)
                rise(["🔥", "💪"], 12, 50, 100, 1.8, 220, 400)
            
      break; }
      case 'volcano': {
                flash(0x44FF7043, 0, 0.5)
                pop("🌋", 0.95, 3.2, {wobble: 3, pulse: 0.03, cy: 0.62})
                for (var i = 0; i < 6; i++) {
                    burst(["🔥", "💥", "✨", "🧡"], w / 2, h * 0.42, 14, 34, 84, 400, 1200, 0.2 + i * 0.28, 520)
                    flash(0x33FF8A65, 0.2 + i * 0.28, 0.15)
                }
                rise(["🔥", "✨"], 16, 40, 90, 2.2, 200, 380)
            
      break; }
      case 'wave': {
                var sz = big * 0.8
                for (var i = 0; i < 3; i++) {
                    var y = h * (0.52 + 0.15 * i)
                    var v = emo("🌊", -sz, y, sz, {life: 2.6, delay: i * 0.3, env: 2})
                    v.mt = 2.6; v.sx = -sz; v.sy = y; v.tx = w + sz; v.ty = y; v.ease = 4; v.wobA = 4; v.wobS = 3
                }
                rise(["💦", "💧", "🐚", "🐟"], 22, 34, 74, 2.4, 140, 290)
            
      break; }
      case 'galaxy': {
                ring(0xFFB39DDB); ring(0xFF80DEEA, 0.25)
                flash(0x33B388FF, 0, 0.5)
                pop("🌌", 1.15, 3.4, {wobble: 2, pulse: 0.03})
                rain(["⭐", "✨", "🌟", "💫", "🌠"], 34, 30, 74, 2.8, 80, 180)
            
      break; }
      case 'sparkler': {
                for (var i = 0; i < 10; i++) rocket(i * 0.3)
            
      break; }
      case 'lantern': {
                flash(0x33FFB74D, 0, 0.5)
                rise(["🏮"], 18, 70, 150, 2.6, 100, 220)
                rise(["✨", "🧧", "🌟"], 14, 30, 60, 2.6, 120, 240)
            
      break; }
      case 'lixi': {
                rain(["🧧", "🧧", "💰", "💵", "✨"], 34, 56, 120, 2.4, 220, 400)
            
      break; }
      case 'xmas': {
                ring(0xFF81C784); ring(0xFFE57373, 0.2)
                pop("🎄", 1, 3.0, {wobble: 3, pulse: 0.03})
                rain(["❄️", "🎁", "⭐", "🔔", "❄️"], 36, 34, 84, 2.6, 110, 240)
            
      break; }
      case 'tiger': {
                flash(0x66FFB74D, 0, 0.35)
                ring(0xFFFF9800); ring(0xFFFFE082, 0.2)
                pop("🐯", 1, 2.6, {wobble: 10, pulse: 0.1})
                burst(["💥", "🔥", "🐾", "✨"], w / 2, h / 2, 26, 36, 90, 450, 1200, 0.1, 300)
            
      break; }
      case 'panda': {
                pop("🐼", 0.95, 2.8, {wobble: 8, pulse: 0.04})
                rain(["🎋", "🐼", "🍃", "💚"], 26, 44, 100, 2.2, 150, 300)
            
      break; }
      case 'frog': {
                for (var i = 0; i < 5; i++) {
                    var sz = rnd(80, 130) * d
                    var fromLeft = i % 2 == 0
                    var speed = rnd(w * 0.16, w * 0.24)
                    var p = emo("🐸", (fromLeft ? -sz : w + sz), h - sz * 0.7, sz, {vx: (fromLeft ? speed : -speed), life: (w + sz * 2) / speed, delay: i * 0.35, env: 2})
                    p.hopH = rnd(1.0, 1.8) * sz; p.hopS = rnd(3.5, 5)
                }
                rain(["💧", "🍃"], 16, 30, 60, 2.0, 200, 340)
            
      break; }
      case 'eagle': {
                var sz = big * 0.7
                var y0 = h * 0.2; var y1 = h * 0.38
                var e = emo("🦅", -sz, y0, sz, {life: 2.6, env: 2})
                e.mt = 2.6; e.sx = -sz; e.sy = y0; e.tx = w + sz; e.ty = y1; e.ease = 4; e.wobA = 5; e.wobS = 3; e.flip = true
                for (var i = 0; i < 26; i++) {
                    var u = i / 26
                    emo((i % 2 == 0 ? "✨" : "🍃"), -sz + (w + 2 * sz) * u - sz * 0.4, y0 + (y1 - y0) * u, rnd(28, 60) * d, {vy: rnd(40, 140) * d, life: 1.1, delay: 2.6 * u, env: 0})
                }
                rise(["🍃", "✨", "☁️"], 12, 40, 90, 2.2, 150, 280)
            
      break; }
      case 'burger': {
                rain(["🍔", "🍟", "🍔", "🌭", "🥤"], 32, 56, 120, 2.2, 220, 400)
            
      break; }
      case 'coffee': {
                pop("☕", 0.85, 2.8, {wobble: 5, pulse: 0.03})
                rise(["💨", "☁️", "✨", "🤎"], 22, 40, 90, 2.4, 110, 230)
            
      break; }
      case 'sunflower': {
                flash(0x33FFEB3B, 0, 0.5)
                rain(["🌻", "🌻", "🌼", "🐝"], 34, 50, 112, 2.4, 150, 300)
            
      break; }
      case 'ring': {
                dropIn("💍", 0.85, 3.0)
                ring(0xFFE0F7FA, 0.85); ring(0xFFFFD43B, 1.0)
                flash(0x55FFFFFF, 0.9, 0.3)
                burst(["💎", "✨", "💖", "💍"], w / 2, h / 2, 26, 36, 90, 450, 1100, 0.9, 320)
            
      break; }
      case 'medal': {
                dropIn("🥇", 1)
                ring(0xFFFFD43B, 0.7)
                cannon(true, 34, 0.75); cannon(false, 34, 0.75)
                rain(["⭐", "✨", "🌟", "🏅"], 16, 36, 80, 2.0, 200, 340)
            
      break; }
      case 'racecar': {
                var sz = big * 0.5
                for (var k = 0; k < 2; k++) {
                    var y = h * (0.66 + 0.14 * k)
                    var dl = k * 0.5
                    var mt = 1.5
                    var c = emo("🏎️", -sz, y, sz, {life: mt, delay: dl, env: 2})
                    c.mt = mt; c.sx = -sz; c.sy = y; c.tx = w + sz; c.ty = y; c.ease = 3; c.flip = true
                    for (var i = 0; i < 22; i++) {
                        var u = i / 22; var e = u * u
                        emo((i % 2 == 0 ? "💨" : "✨"), -sz + (w + 2 * sz) * e - sz * 0.5, y + rnd(-10, 10) * d, rnd(28, 56) * d, {life: 0.7, delay: dl + mt * u, env: 0})
                    }
                }
                burst(["🏁", "✨", "🎉"], w * 0.9, h * 0.7, 14, 40, 90, 400, 1000, 1.5, 300)
            
      break; }
      case 'plane': {
                var sz = big * 0.6
                var y0 = h * 0.42; var y1 = h * 0.16
                var pl = emo("✈️", -sz, y0, sz, {life: 2.8, env: 2})
                pl.mt = 2.8; pl.sx = -sz; pl.sy = y0; pl.tx = w + sz; pl.ty = y1; pl.ease = 4
                for (var i = 0; i < 28; i++) {
                    var u = i / 28
                    emo((i % 3 == 0 ? "✨" : "☁️"), -sz + (w + 2 * sz) * u - sz * 0.5, y0 + (y1 - y0) * u + sz * 0.1, rnd(30, 64) * d, {life: 1.2, delay: 2.8 * u, env: 0})
                }
                rise(["☁️", "✨"], 12, 50, 100, 2.4, 120, 240)
            
      break; }
      case 'pray': {
                ring(0xFFFFE082); ring(0xFFFFF3B0, 0.25)
                pop("🙏", 1, 2.8, {wobble: 4, pulse: 0.04})
                rise(["✨", "💖", "🌸", "🙏"], 24, 40, 100, 2.2, 150, 300)
            
      break; }
      case 'mindblow': {
                pop("🤯", 1, 2.6, {wobble: 10, pulse: 0.1})
                flash(0xCCFFFFFF, 0.35, 0.35)
                ring(0xFFFF8A65, 0.35); ring(0xFFFFD43B, 0.5)
                burst(["💥", "🤯", "✨", "⭐"], w / 2, h * 0.34, 34, 36, 96, 500, 1300, 0.35, 320)
            
      break; }
    }
    flush();
  }

  /* ---------------------------------------------------------------- tin nhan chu chay */
  var msgActive = [], msgPending = [], laneTail = [-1e9, -1e9, -1e9], laneY = [0.20, 0.31, 0.42], nextHue = 0;
  var palette = [
    [0xE6E91E63, 0xFFFFB3CF], [0xE6039BE5, 0xFFB3E5FC], [0xE67E57C2, 0xFFD1C4E9], [0xE62E9E4F, 0xFFC8F5D4], [0xE6F57C00, 0xFFFFE0B2]
  ];

  function rrect(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.lineTo(x + w - r, y); c.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
    c.lineTo(x + w, y + h - r); c.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
    c.lineTo(x + r, y + h); c.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
    c.lineTo(x, y + r); c.arc(x + r, y + r, r, Math.PI, Math.PI * 1.5);
    c.closePath();
  }

  function renderMsg(sender, text) {
    var unit = Math.min(W, H), msgSize = unit * 0.062, nameSize = msgSize * 0.5, padX = msgSize * 0.8, padY = msgSize * 0.38;
    var pal = palette[nextHue % palette.length];
    var m = document.createElement('canvas').getContext('2d');
    m.font = 'bold ' + msgSize + 'px sans-serif';
    var mw = m.measureText(text).width;
    var name = String(sender || '').trim();
    m.font = 'bold ' + nameSize + 'px sans-serif';
    var nw = name ? m.measureText(name).width : 0;
    var w = Math.min(Math.ceil(Math.max(mw, nw) + padX * 2), Math.floor(W * 3));
    var nameH = name ? nameSize * 1.25 : 0;
    var hh = Math.ceil(padY * 2 + nameH + msgSize * 1.2);
    var b = document.createElement('canvas');
    b.width = w; b.height = hh;
    var c = b.getContext('2d');
    var rr = hh / 2;
    rrect(c, 3, 3, w - 6, hh - 6, rr - 3);
    c.fillStyle = css(pal[0]); c.fill();
    c.lineWidth = Math.max(3, d * 2); c.strokeStyle = css(pal[1]); c.stroke();
    c.textBaseline = 'alphabetic';
    var y = padY;
    if (name) {
      y += nameSize;
      c.font = 'bold ' + nameSize + 'px sans-serif'; c.fillStyle = css(pal[1]);
      c.fillText(name, padX, y);
      y += nameSize * 0.25;
    }
    y += msgSize * 0.95;
    c.font = 'bold ' + msgSize + 'px sans-serif';
    c.shadowColor = 'rgba(0,0,0,0.6)'; c.shadowBlur = msgSize * 0.06; c.shadowOffsetY = msgSize * 0.04;
    c.fillStyle = '#fff';
    c.fillText(text, padX, y);
    return b;
  }

  function message(sender, text) {
    var t = String(text || '').trim();
    if (!t || !ctx) return;
    var m = { bmp: renderMsg(sender, t), x: 0, lane: 0 };
    nextHue++;
    if (msgPending.length >= 8) msgPending.shift();
    msgPending.push(m);
    kick();
  }

  /* ---------------------------------------------------------------- vong ve */
  function flush() {
    if (pending.length) { parts = parts.concat(pending); pending = []; }
    kick();
  }

  function kick() {
    if (!running && ctx && (parts.length || msgActive.length || msgPending.length)) {
      running = true; last = 0;
      requestAnimationFrame(frame);
    }
  }

  function drawPart(p, a) {
    var u = a / p.life, alpha = 1, sc = 1;
    if (p.env === 0) { if (u > 0.65) alpha = K.clamp((1 - u) / 0.35, 0, 1); }
    else if (p.env === 1) {
      sc = u < 0.14 ? ease(2, u / 0.14) : (u > 0.76 ? 1 - ((u - 0.76) / 0.24) * 0.4 : 1);
      if (u > 0.76) alpha = K.clamp((1 - u) / 0.24, 0, 1);
      if (p.pulse > 0) sc *= 1 + p.pulse * Math.sin(a * 15);
    } else if (p.env === 3) {
      sc = u < 0.12 ? 0.2 + 0.8 * (u / 0.12) : 1;
      if (u > 0.6) alpha = K.clamp((1 - u) / 0.4, 0, 1);
    }
    var dx = p.sway ? Math.sin(a * p.swayS + p.phase) * p.sway : 0;
    var dy = p.hopH > 0 ? -Math.abs(Math.sin(a * p.hopS)) * p.hopH : 0;
    var rot = p.rot + (p.wobA ? Math.sin(a * p.wobS) * p.wobA : 0);
    if (p.kind === 0) {
      var b = bmp(p.emoji), s = p.size * sc / 192;
      ctx.globalAlpha = alpha;
      ctx.save();
      ctx.translate(p.x + dx, p.y + dy);
      ctx.rotate(rot * Math.PI / 180);
      ctx.scale(p.flip ? -s : s, s);
      ctx.drawImage(b, -96, -96);
      ctx.restore();
    } else if (p.kind === 1) {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = css(p.color);
      var f = Math.cos(a * p.flipS + p.phase);
      ctx.save();
      ctx.translate(p.x + dx, p.y);
      ctx.rotate(rot * Math.PI / 180);
      ctx.scale(1, Math.abs(f) < 0.12 ? 0.12 : f);
      ctx.fillRect(-p.size / 2, -p.size2 / 2, p.size, p.size2);
      ctx.restore();
    } else if (p.kind === 3) {
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = css(p.color); ctx.fillStyle = css(p.color);
      ctx.lineWidth = p.size; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(p.px, p.py); ctx.lineTo(p.x, p.y); ctx.stroke();
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * 0.7, 0, 6.2832); ctx.fill();
    } else if (p.kind === 6) {
      var flick = 0.55 + 0.45 * Math.sin(a * 38 + p.size);
      var base = ((p.color >>> 24) & 255) / 255;
      ctx.globalAlpha = K.clamp(base * flick * (1 - u), 0, 1);
      ctx.fillStyle = css(p.color | 0xFF000000 >>> 0, 1).replace(/,[\d.]+\)$/, ',1)');
      ctx.fillRect(0, 0, W, H);
    } else if (p.kind === 5) {
      var r = p.size + (p.size2 - p.size) * ease(0, u);
      ctx.globalAlpha = K.clamp((1 - u) * 200 / 255, 0, 1);
      ctx.strokeStyle = css(p.color, 1).replace(/,[\d.]+\)$/, ',1)');
      ctx.lineWidth = Math.max(2, 14 * d * (1 - u));
      ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(0.1, r), 0, 6.2832); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  function frame(now) {
    if (!ctx) { running = false; return; }
    var dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
    last = now;
    ctx.clearRect(0, 0, W, H);

    var wi = 0, i;
    for (i = 0; i < parts.length; i++) {
      var p = parts[i];
      p.age += dt;
      var a = p.age - p.delay;
      if (a < 0) { parts[wi++] = p; continue; }
      if (a >= p.life) {
        if (p.end === 1) explode(p.x, p.y, pick(fireColors));
        else if (p.end === 2) impact(p.x, p.y);
        continue;
      }
      p.px = p.x; p.py = p.y;
      if (p.mt > 0) {
        var e = ease(p.ease, Math.min(1, a / p.mt));
        p.x = p.sx + (p.tx - p.sx) * e;
        p.y = p.sy + (p.ty - p.sy) * e;
      } else {
        var k = Math.exp(-p.drag * dt);
        p.vx *= k; p.vy = p.vy * k + p.g * dt;
        p.x += p.vx * dt; p.y += p.vy * dt;
      }
      p.rot += p.vrot * dt;
      parts[wi++] = p;
      drawPart(p, a);
    }
    parts.length = wi;
    if (pending.length) { parts = parts.concat(pending); pending = []; }

    /* tin nhan */
    var speed = W * 0.17;
    if (msgPending.length) {
      for (var lane = 0; lane < 3; lane++) {
        if (!msgPending.length) break;
        if (laneTail[lane] < W * 0.88) {
          var m = msgPending.shift();
          m.lane = lane; m.x = W + 10;
          laneTail[lane] = m.x + m.bmp.width;
          msgActive.push(m);
        }
      }
    }
    laneTail[0] = laneTail[1] = laneTail[2] = -1e9;
    var mi = 0;
    for (i = 0; i < msgActive.length; i++) {
      var mm = msgActive[i];
      mm.x -= speed * dt;
      if (mm.x + mm.bmp.width < -20) continue;
      laneTail[mm.lane] = Math.max(laneTail[mm.lane], mm.x + mm.bmp.width);
      msgActive[mi++] = mm;
      ctx.drawImage(mm.bmp, mm.x, H * laneY[mm.lane] - mm.bmp.height / 2);
    }
    msgActive.length = mi;

    if (parts.length || msgActive.length || msgPending.length) requestAnimationFrame(frame);
    else { running = false; last = 0; ctx.clearRect(0, 0, W, H); }
  }

  function resize() {
    if (!cv) return;
    W = window.innerWidth || 1920; H = window.innerHeight || 1080;
    cv.width = W; cv.height = H;
    d = 1.5 * H / 1080;
  }

  K.fx = {
    init: function (canvas) {
      cv = canvas; ctx = cv.getContext('2d');
      resize();
      window.addEventListener('resize', resize);
    },
    fire: function (id) { if (ctx && K.REACT_IDS[id]) fire(id); },
    message: message,
    ids: IDS
  };
})();
