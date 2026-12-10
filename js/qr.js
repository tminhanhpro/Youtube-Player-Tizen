/* Bo tao ma QR (byte mode, muc sua loi M, phien ban 1-10) viet tay, khong thu vien. K.qr(text) -> mang 2 chieu bool. */
(function () {
  'use strict';
  var K = window.K;
  // [tong du lieu, ec moi khoi, nhom1 so khoi, nhom1 du lieu, nhom2 so khoi, nhom2 du lieu]
  var VER = [null, [16, 10, 1, 16, 0, 0], [28, 16, 1, 28, 0, 0], [44, 26, 1, 44, 0, 0], [64, 18, 2, 32, 0, 0], [86, 24, 2, 43, 0, 0],
    [108, 16, 4, 27, 0, 0], [124, 18, 4, 31, 0, 0], [154, 22, 2, 38, 2, 39], [182, 22, 3, 36, 2, 37], [216, 26, 4, 43, 1, 44]];
  var ALIGN = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

  var EXP = [], LOG = [];
  (function () { var x = 1; for (var i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; } for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255]; })();
  function gmul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
  function rsGen(n) {
    var g = [1];
    for (var i = 0; i < n; i++) {
      var ng = []; for (var j = 0; j <= g.length; j++) ng[j] = 0;
      for (j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= gmul(g[j], EXP[i]); }
      g = ng;
    }
    return g;
  }
  function rsEnc(data, n) {
    var g = rsGen(n), res = [], i, j;
    for (i = 0; i < n; i++) res[i] = 0;
    for (i = 0; i < data.length; i++) {
      var f = data[i] ^ res[0];
      res.shift(); res.push(0);
      for (j = 0; j < n; j++) res[j] ^= gmul(g[j + 1], f);
    }
    return res;
  }
  function utf8(s) {
    var o = [];
    for (var i = 0; i < s.length; i++) {
      var c = s.charCodeAt(i);
      if (c < 128) o.push(c);
      else if (c < 2048) o.push(192 | c >> 6, 128 | c & 63);
      else o.push(224 | c >> 12, 128 | (c >> 6) & 63, 128 | c & 63);
    }
    return o;
  }
  function bch(v, poly, bits) { // phan du chia da thuc
    var d = v << bits;
    var top = function (x) { var n = 0; while (x) { n++; x >>= 1; } return n; };
    var pl = top(poly);
    while (top(d) >= pl) d ^= poly << (top(d) - pl);
    return d;
  }

  K.qr = function (text) {
    var bytes = utf8(text), ver = 0, i, j;
    for (var v = 1; v <= 10; v++) { if (bytes.length + (v < 10 ? 2 : 3) <= VER[v][0]) { ver = v; break; } }
    if (!ver) throw new Error('QR qua dai');
    var info = VER[ver], total = info[0];
    // bit stream
    var bits = [];
    function put(val, n) { for (var k = n - 1; k >= 0; k--) bits.push((val >> k) & 1); }
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
    for (i = 0; i < bytes.length; i++) put(bytes[i], 8);
    for (i = 0; i < 4 && bits.length < total * 8; i++) bits.push(0);
    while (bits.length % 8) bits.push(0);
    var cw = [];
    for (i = 0; i < bits.length; i += 8) { var b = 0; for (j = 0; j < 8; j++) b = b << 1 | bits[i + j]; cw.push(b); }
    for (var pad = 0; cw.length < total; pad++) cw.push(pad % 2 ? 17 : 236);
    // chia khoi + EC
    var blocks = [], ecs = [], pos = 0;
    var spec = [[info[2], info[3]], [info[4], info[5]]];
    spec.forEach(function (sp) { for (var n = 0; n < sp[0]; n++) { var d = cw.slice(pos, pos + sp[1]); pos += sp[1]; blocks.push(d); ecs.push(rsEnc(d, info[1])); } });
    var fin = [], maxd = Math.max(info[3], info[5]);
    for (i = 0; i < maxd; i++) blocks.forEach(function (bl) { if (i < bl.length) fin.push(bl[i]); });
    for (i = 0; i < info[1]; i++) ecs.forEach(function (e) { fin.push(e[i]); });
    var stream = [];
    fin.forEach(function (c) { for (var k = 7; k >= 0; k--) stream.push((c >> k) & 1); });

    var n = 17 + 4 * ver, M = [], F = [];       // M gia tri, F = o chuc nang
    for (i = 0; i < n; i++) { M[i] = []; F[i] = []; for (j = 0; j < n; j++) { M[i][j] = 0; F[i][j] = false; } }
    function setf(r, c, val) { if (r >= 0 && c >= 0 && r < n && c < n) { M[r][c] = val ? 1 : 0; F[r][c] = true; } }
    function finder(r, c) {
      for (var dr = -1; dr <= 7; dr++) for (var dc = -1; dc <= 7; dc++) {
        var on_ = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6 && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setf(r + dr, c + dc, on_);
      }
    }
    finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
    for (i = 8; i < n - 8; i++) { setf(6, i, i % 2 === 0); setf(i, 6, i % 2 === 0); }
    var ap = ALIGN[ver];
    ap.forEach(function (r) { ap.forEach(function (c) {
      if ((r === 6 && c === 6) || (r === 6 && c === ap[ap.length - 1]) || (c === 6 && r === ap[ap.length - 1])) return;
      for (var dr = -2; dr <= 2; dr++) for (var dc = -2; dc <= 2; dc++) setf(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
    }); });
    setf(n - 8, 8, 1);                                         // o toi co dinh
    function reserve() { for (var k = 0; k < 9; k++) { if (!F[8][k]) setf(8, k, 0); if (!F[k][8]) setf(k, 8, 0); } for (k = 0; k < 8; k++) { if (!F[8][n - 1 - k]) setf(8, n - 1 - k, 0); if (!F[n - 1 - k][8]) setf(n - 1 - k, 8, 0); } }
    reserve();
    if (ver >= 7) {
      var vi = (ver << 12) | bch(ver, 0x1F25, 12);
      for (i = 0; i < 18; i++) { var bit = (vi >> i) & 1; setf(Math.floor(i / 3), n - 11 + i % 3, bit); setf(n - 11 + i % 3, Math.floor(i / 3), bit); }
    }
    // dat du lieu theo ziczac
    var data = [], idx = 0;
    var mc = [function (r, c) { return (r + c) % 2 === 0; }, function (r) { return r % 2 === 0; }, function (r, c) { return c % 3 === 0; },
      function (r, c) { return (r + c) % 3 === 0; }, function (r, c) { return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0; },
      function (r, c) { return (r * c) % 2 + (r * c) % 3 === 0; }, function (r, c) { return ((r * c) % 2 + (r * c) % 3) % 2 === 0; },
      function (r, c) { return ((r + c) % 2 + (r * c) % 3) % 2 === 0; }];
    var cells = [];
    for (var col = n - 1, up = true; col > 0; col -= 2) {
      if (col === 6) col--;
      for (var t = 0; t < n; t++) {
        var r = up ? n - 1 - t : t;
        for (var cc = 0; cc < 2; cc++) { var c = col - cc; if (!F[r][c]) cells.push([r, c]); }
      }
      up = !up;
    }
    function build(mask) {
      var G = M.map(function (row) { return row.slice(); });
      cells.forEach(function (rc, k) { var bitv = k < stream.length ? stream[k] : 0; if (mc[mask](rc[0], rc[1])) bitv ^= 1; G[rc[0]][rc[1]] = bitv; });
      var fmt = (0 << 3 | mask); var f = ((fmt << 10) | bch(fmt, 0x537, 10)) ^ 0x5412;
      for (var k = 0; k < 15; k++) {
        var bt = (f >> k) & 1;
        if (k < 6) G[k][8] = bt; else if (k < 8) G[k + 1][8] = bt; else G[n - 15 + k][8] = bt;
        if (k < 8) G[8][n - 1 - k] = bt; else if (k < 9) G[8][15 - k] = bt; else G[8][14 - k] = bt;
      }
      G[n - 8][8] = 1;
      return G;
    }
    function penalty(G) {
      var p = 0, r, c, run;
      for (var pass = 0; pass < 2; pass++) for (r = 0; r < n; r++) {
        run = 1;
        for (c = 1; c < n; c++) {
          var a = pass ? G[c][r] : G[r][c], b2 = pass ? G[c - 1][r] : G[r][c - 1];
          if (a === b2) { run++; if (run === 5) p += 3; else if (run > 5) p++; } else run = 1;
        }
      }
      for (r = 0; r < n - 1; r++) for (c = 0; c < n - 1; c++) if (G[r][c] === G[r][c + 1] && G[r][c] === G[r + 1][c] && G[r][c] === G[r + 1][c + 1]) p += 3;
      var dark = 0; for (r = 0; r < n; r++) for (c = 0; c < n; c++) dark += G[r][c];
      p += Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
      return p;
    }
    var best = null, bs = 1e9;
    for (var mk = 0; mk < 8; mk++) { var g2 = build(mk), sc = penalty(g2); if (sc < bs) { bs = sc; best = g2; } }
    return best.map(function (row) { return row.map(function (x) { return !!x; }); });
  };

  /** Ve QR len canvas (co vien trang 4 o). */
  K.qrDraw = function (canvas, text, px) {
    var m = K.qr(text), n = m.length, q = 4, cell = Math.floor(px / (n + 2 * q));
    canvas.width = canvas.height = cell * (n + 2 * q);
    var g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
    g.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var c = 0; c < n; c++) if (m[r][c]) g.fillRect((c + q) * cell, (r + q) * cell, cell, cell);
  };
})();
