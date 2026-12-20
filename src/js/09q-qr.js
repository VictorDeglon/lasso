// ---------- QR codes: byte-mode encoder + camera-frame decoder (no deps, no DOM at load) ----------
// QR.encode(data, { ecc = 'M' }) -> { version, ecc, mask, size, modules, get(x, y) }
//   data: string (each char code is one byte, 0-255) or Uint8Array. Smallest version 1-40 that fits,
//   lowest-penalty of the 8 masks (or force one with { mask: 0-7 }). modules: Uint8Array(size * size), row-major, 1 = dark; get(x, y) -> 0/1 with
//   x = column, y = row. The quiet zone is not included.
// QR.toCanvas(canvas, qr, { scale, margin = 4, dark, light }) -> canvas, resized to fit.
// QR.decode({ data: RGBA, width, height }) -> { bytes: Uint8Array, text, version, ecc } | null
//   text maps each byte to one char code (the inverse of encode's string handling). Numeric,
//   alphanumeric, byte, ECI and kanji (as raw Shift-JIS bytes) segments are understood.

const QR = {
  // [L, M, Q, H][version]: EC codewords per block, and number of blocks
  _ecw: [
    [0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [0, 13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [0, 17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
  ],
  _nb: [
    [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25],
    [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49],
    [0, 1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68],
    [0, 1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81],
  ],
  _exp: null, _log: null, _tpl: {},

  encode(data, { ecc = 'M', mask = -1 } = {}) {
    qrGF();
    const bytes = qrBytes(data), e = 'LMQH'.indexOf(ecc);
    if (e < 0 || mask > 7) throw new Error('QR: ecc must be L, M, Q or H; mask -1 (auto) or 0-7');
    let ver = 1, cap;
    while ((cap = qrDataCW(ver, e)) * 8 < 4 + (ver < 10 ? 8 : 16) + bytes.length * 8)
      if (++ver > 40) throw new RangeError('QR: data too long');
    const buf = new Uint8Array(cap);
    let bl = 0;
    const put = (v, k) => { while (k--) { if ((v >> k) & 1) buf[bl >> 3] |= 0x80 >> (bl & 7); bl++; } };
    put(4, 4); put(bytes.length, ver < 10 ? 8 : 16);
    for (const b of bytes) put(b, 8);
    bl = (Math.min(bl + 4, cap * 8) + 7) & ~7; // terminator, then pad to a byte boundary
    for (let i = bl >> 3, p = 0xec; i < cap; i++, p ^= 0xfd) buf[i] = p; // 0xEC, 0x11, ...
    const cw = qrInterleave(buf, ver, e), t = qrTemplate(ver), n = t.n, m = t.m.slice();
    for (let k = 0; k < cw.length * 8; k++) m[t.idx[k]] = (cw[k >> 3] >> (7 - (k & 7))) & 1;
    const flip = (k) => { for (const i of t.idx) if (qrMaskBit(k, i % n, (i / n) | 0)) m[i] ^= 1; };
    const fmt = (k) => {
      const f = qrFormatBits(e, k);
      for (const c of qrFormatCoords(n)) c.forEach(([x, y], i) => { m[y * n + x] = (f >> i) & 1; });
    };
    let best = mask, bestP = Infinity;
    for (let k = 0; mask < 0 && k < 8; k++) {
      flip(k); fmt(k);
      const p = qrPenalty(m, n);
      if (p < bestP) { bestP = p; best = k; }
      flip(k);
    }
    flip(best); fmt(best);
    return { version: ver, ecc, mask: best, size: n, modules: m, get: (x, y) => m[y * n + x] };
  },

  toCanvas(canvas, qr, { scale, margin = 4, dark = '#20123a', light = '#ffffff' } = {}) {
    const n = qr.size, s = scale || Math.max(1, Math.floor(320 / (n + 2 * margin))), px = (n + 2 * margin) * s;
    canvas.width = canvas.height = px;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = light; ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = dark;
    for (let y = 0; y < n; y++) for (let x = 0; x < n;) { // one rect per horizontal run
      if (!qr.modules[y * n + x]) { x++; continue; }
      let e = x; while (e < n && qr.modules[y * n + e]) e++;
      ctx.fillRect((x + margin) * s, (y + margin) * s, (e - x) * s, s);
      x = e;
    }
    return canvas;
  },

  decode(img) {
    qrGF();
    const { width: w, height: h, data } = img, g = new Uint8Array(w * h);
    for (let i = 0, j = 0; i < g.length; i++, j += 4) g[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
    const S = qrIntegral(g, w, h), m = Math.min(w, h), tried = [];
    const same = (a, b) => ['tl', 'tr', 'bl'].every((k) => Math.hypot(a[k].x - b[k].x, a[k].y - b[k].y) < Math.max(1.5, a[k].ms / 2));
    // A wide window keeps big finder centres solid; a narrow one keeps blurred thin rings of small codes open.
    for (const r of [Math.max(8, Math.round(m / 16)), Math.max(4, Math.round(m / 60))]) {
      const bin = qrBinarize(g, w, h, S, r), fs = qrFinders(bin, w, h);
      const tris = fs.length < 3 ? [] : qrTriples(fs);
      for (let i = 0; i < tris.length && i < 3; i++) {
        if (tried.some((t) => same(t, tris[i]))) continue;
        tried.push(tris[i]);
        const res = qrTryTriple(g, bin, w, h, tris[i]);
        if (res) return res;
      }
    }
    return null;
  },
};

// ---- GF(256) and Reed-Solomon (generator roots a^0..a^(n-1), as QR uses) ----
function qrGF() {
  if (QR._exp) return;
  const e = new Uint8Array(512), l = new Uint8Array(256);
  for (let i = 0, x = 1; i < 255; i++, x = (x << 1) ^ (x & 128 ? 0x11d : 0)) { e[i] = e[i + 255] = x; l[x] = i; }
  QR._exp = e; QR._log = l;
}
function qrMul(a, b) { return a && b ? QR._exp[QR._log[a] + QR._log[b]] : 0; }
function qrDiv(a, b) { return a ? QR._exp[QR._log[a] + 255 - QR._log[b]] : 0; }

function qrRSEncode(data, n) {
  let g = [1]; // generator, highest degree first
  for (let i = 0; i < n; i++) {
    const ng = new Array(g.length + 1).fill(0);
    for (let j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= qrMul(g[j], QR._exp[i]); }
    g = ng;
  }
  const r = new Uint8Array(n);
  for (const d of data) {
    const f = d ^ r[0];
    r.copyWithin(0, 1); r[n - 1] = 0;
    if (f) for (let j = 0; j < n; j++) r[j] ^= qrMul(g[j + 1], f);
  }
  return r;
}

function qrSyndromes(c, ns) {
  const S = new Uint8Array(ns);
  let any = 0;
  for (let j = 0; j < ns; j++) {
    let s = 0;
    for (let i = 0; i < c.length; i++) s = qrMul(s, QR._exp[j]) ^ c[i];
    S[j] = s; any |= s;
  }
  return any ? S : null;
}

// Corrects block c (data then ns EC codewords) in place: Berlekamp-Massey, Chien search, Forney.
function qrRSDecode(c, ns) {
  const S = qrSyndromes(c, ns), n = c.length, E = QR._exp;
  if (!S) return true;
  let C = new Uint8Array(ns + 1), B = new Uint8Array(ns + 1), L = 0, m = 1, b = 1;
  C[0] = B[0] = 1;
  for (let k = 0; k < ns; k++) {
    let d = S[k];
    for (let i = 1; i <= L; i++) d ^= qrMul(C[i], S[k - i]);
    if (!d) { m++; continue; }
    const coef = qrDiv(d, b), T = 2 * L <= k ? C.slice() : null;
    for (let i = 0; i + m <= ns; i++) C[i + m] ^= qrMul(coef, B[i]);
    if (T) { L = k + 1 - L; B = T; b = d; m = 1; } else m++;
  }
  if (2 * L > ns) return false;
  const pos = []; // Chien: position i has locator X = a^(n-1-i); test C(X^-1) = 0
  for (let i = 0; i < n; i++) {
    const xi = E[(255 - (n - 1 - i) % 255) % 255];
    let v = 0;
    for (let j = L; j >= 0; j--) v = qrMul(v, xi) ^ C[j];
    if (!v) pos.push(i);
  }
  if (pos.length !== L) return false;
  const O = new Uint8Array(ns); // error evaluator S(x)C(x) mod x^ns
  for (let i = 0; i < ns; i++) { let v = 0; for (let j = 0; j <= Math.min(i, L); j++) v ^= qrMul(C[j], S[i - j]); O[i] = v; }
  for (const i of pos) {
    const xe = (n - 1 - i) % 255, X = E[xe], xi = E[(255 - xe) % 255], x2 = qrMul(xi, xi);
    let om = 0, dl = 0, pw = 1;
    for (let j = ns - 1; j >= 0; j--) om = qrMul(om, xi) ^ O[j];
    for (let j = 1; j <= L; j += 2, pw = qrMul(pw, x2)) dl ^= qrMul(C[j], pw); // C'(X^-1)
    if (!dl) return false;
    c[i] ^= qrMul(X, qrDiv(om, dl)); // Forney with first root a^0
  }
  return !qrSyndromes(c, ns);
}

// ---- layout ----
function qrBytes(d) {
  if (d instanceof Uint8Array) return d;
  if (d instanceof ArrayBuffer) return new Uint8Array(d);
  if (ArrayBuffer.isView(d)) return new Uint8Array(d.buffer, d.byteOffset, d.byteLength);
  const s = typeof d === 'string', b = new Uint8Array(d.length);
  for (let i = 0; i < d.length; i++) {
    const c = s ? d.charCodeAt(i) : d[i];
    if (!(c >= 0 && c <= 255)) throw new RangeError('QR: byte out of range at ' + i);
    b[i] = c;
  }
  return b;
}
function qrRawModules(v) {
  let r = (16 * v + 128) * v + 64;
  if (v >= 2) { const k = ((v / 7) | 0) + 2; r -= (25 * k - 10) * k - 55; if (v >= 7) r -= 36; }
  return r;
}
function qrDataCW(v, e) { return (qrRawModules(v) >> 3) - QR._ecw[e][v] * QR._nb[e][v]; }
function qrAlignPos(v) {
  if (v === 1) return [];
  const k = ((v / 7) | 0) + 2, step = Math.floor((v * 8 + k * 3 + 5) / (k * 4 - 4)) * 2, r = [6];
  for (let p = v * 4 + 10; r.length < k; p -= step) r.splice(1, 0, p);
  return r;
}
function qrFormatBits(e, mask) {
  const d = ([1, 0, 3, 2][e] << 3) | mask;
  let r = d;
  for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >> 9) * 0x537);
  return ((d << 10) | r) ^ 0x5412;
}
function qrVersionBits(v) {
  let r = v;
  for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >> 11) * 0x1f25);
  return (v << 12) | r;
}
function qrFormatCoords(n) { // [x, y] of format bit i (LSB first), both copies
  const a = [], b = [];
  for (let i = 0; i < 15; i++) {
    a.push(i < 6 ? [8, i] : i < 8 ? [8, i + 1] : i === 8 ? [7, 8] : [14 - i, 8]);
    b.push(i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i]);
  }
  return [a, b];
}
function qrMaskBit(k, x, y) {
  switch (k) {
    case 0: return (x + y) % 2 === 0;
    case 1: return y % 2 === 0;
    case 2: return x % 3 === 0;
    case 3: return (x + y) % 3 === 0;
    case 4: return (((x / 3) | 0) + (y >> 1)) % 2 === 0;
    case 5: return (x * y) % 2 + (x * y) % 3 === 0;
    case 6: return ((x * y) % 2 + (x * y) % 3) % 2 === 0;
    default: return ((x + y) % 2 + (x * y) % 3) % 2 === 0;
  }
}
// Function patterns (m = colours, fn = 1 where reserved) and the zigzag order of data modules.
function qrTemplate(ver) {
  if (QR._tpl[ver]) return QR._tpl[ver];
  const n = ver * 4 + 17, m = new Uint8Array(n * n), fn = new Uint8Array(n * n);
  const set = (x, y, v) => { m[y * n + x] = v; fn[y * n + x] = 1; };
  for (let i = 0; i < n; i++) { set(6, i, 1 - (i & 1)); set(i, 6, 1 - (i & 1)); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]])
    for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
      const x = cx + dx, y = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
      if (x >= 0 && y >= 0 && x < n && y < n) set(x, y, d !== 2 && d !== 4 ? 1 : 0);
    }
  const al = qrAlignPos(ver), last = al.length - 1;
  al.forEach((ay, j) => al.forEach((ax, i) => {
    if ((!i && !j) || (!i && j === last) || (i === last && !j)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++)
      set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1 ? 1 : 0);
  }));
  for (const c of qrFormatCoords(n)) for (const [x, y] of c) set(x, y, 0);
  set(8, n - 8, 1);
  if (ver >= 7) {
    const v = qrVersionBits(ver);
    for (let i = 0; i < 18; i++) { const b = (v >> i) & 1, p = n - 11 + (i % 3), q = (i / 3) | 0; set(p, q, b); set(q, p, b); }
  }
  const idx = [];
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const up = ((right + 1) & 2) === 0;
    for (let k = 0; k < n; k++) {
      const y = up ? n - 1 - k : k;
      for (let j = 0; j < 2; j++) if (!fn[y * n + right - j]) idx.push(y * n + right - j);
    }
  }
  return (QR._tpl[ver] = { n, m, fn, idx: Int32Array.from(idx) });
}
function qrBlocks(ver, e, raw) { // per-block data length; short blocks come first
  const nb = QR._nb[e][ver], ec = QR._ecw[e][ver], short = nb - (raw % nb), len = ((raw / nb) | 0) - ec;
  return { ec, dl: Array.from({ length: nb }, (_, b) => len + (b < short ? 0 : 1)) };
}
function qrInterleave(data, ver, e) {
  const { ec, dl } = qrBlocks(ver, e, qrRawModules(ver) >> 3), blocks = [], out = [];
  for (let b = 0, k = 0; b < dl.length; k += dl[b++]) {
    const d = data.subarray(k, k + dl[b]);
    blocks.push([d, qrRSEncode(d, ec)]);
  }
  for (let i = 0; i < dl[dl.length - 1]; i++) for (const [d] of blocks) if (i < d.length) out.push(d[i]);
  for (let i = 0; i < ec; i++) for (const [, r] of blocks) out.push(r[i]);
  return out;
}
function qrPenalty(m, n) {
  let p = 0, dark = 0;
  for (let i = 0; i < n * n; i++) dark += m[i];
  for (let y = 0; y < n - 1; y++) for (let x = 0; x < n - 1; x++) {
    const c = m[y * n + x];
    if (c === m[y * n + x + 1] && c === m[(y + 1) * n + x] && c === m[(y + 1) * n + x + 1]) p += 3;
  }
  const L = new Uint8Array(n + 8); // one row/column with 4 light modules of padding each side
  for (let pass = 0; pass < 2; pass++) for (let i = 0; i < n; i++) {
    let run = 0;
    for (let j = 0; j < n; j++) {
      const c = pass ? m[j * n + i] : m[i * n + j];
      L[j + 4] = c;
      if (j && c === L[j + 3]) { if (++run === 5) p += 3; else if (run > 5) p++; } else run = 1;
    }
    for (let j = 4; j + 7 <= n + 4; j++) { // light-bounded 1:1:3:1:1, with 4 light modules on a side
      if (L[j - 1] || !L[j] || L[j + 1] || !(L[j + 2] && L[j + 3] && L[j + 4]) || L[j + 5] || !L[j + 6] || L[j + 7]) continue;
      if (!(L[j - 2] | L[j - 3] | L[j - 4])) p += 40;
      if (!(L[j + 8] | L[j + 9] | L[j + 10])) p += 40;
    }
  }
  return p + (Math.ceil(Math.abs(dark * 20 - n * n * 10) / (n * n)) - 1) * 10;
}

// ---- decoder: binarize, find finders, fit a homography, sample, read ----
function qrIntegral(g, w, h) {
  const W = w + 1, S = new Int32Array(W * (h + 1));
  for (let y = 0; y < h; y++) for (let x = 0, row = 0; x < w; x++) { row += g[y * w + x]; S[(y + 1) * W + x + 1] = S[y * W + x + 1] + row; }
  return S;
}
function qrBinarize(g, w, h, S, r) { // 1 = darker than 90% of the mean of a (2r+1)^2 window
  const W = w + 1, out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r) * W, y1 = Math.min(h, y + r + 1) * W, dy = (y1 - y0) / W;
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1);
      const sum = S[y1 + x1] - S[y0 + x1] - S[y1 + x0] + S[y0 + x0];
      out[y * w + x] = g[y * w + x] * (x1 - x0) * dy * 10 < sum * 9 ? 1 : 0;
    }
  }
  return out;
}
function qrRatio(r, o, tol) { // runs r[o..o+4] ~ 1:1:3:1:1
  const t = r[o] + r[o + 1] + r[o + 2] + r[o + 3] + r[o + 4];
  if (t < 7) return false;
  const m = t / 7, v = m * tol;
  return Math.abs(r[o] - m) < v && Math.abs(r[o + 1] - m) < v && Math.abs(r[o + 2] - 3 * m) < 3 * v &&
    Math.abs(r[o + 3] - m) < v && Math.abs(r[o + 4] - m) < v;
}
// Runs dark/light/dark both ways from a dark pixel along (dx, dy); returns the refined centre.
function qrCross(bin, w, h, x, y, dx, dy, max, tol) {
  const px = Math.floor(x), py = Math.floor(y);
  if (px < 0 || py < 0 || px >= w || py >= h || !bin[py * w + px]) return null;
  const r = [0, 0, 1, 0, 0];
  let f = 0;
  for (let dir = 1; dir >= -1; dir -= 2) {
    const end = 2 + 2 * dir;
    for (let s = 2, cx = px + dx * dir, cy = py + dy * dir; ; cx += dx * dir, cy += dy * dir) {
      if (cx < 0 || cy < 0 || cx >= w || cy >= h) { if (s === end) break; return null; }
      if (bin[cy * w + cx] === (s & 1 ? 0 : 1)) { if (++r[s] > max) return null; }
      else if (s === end) break;
      else r[s += dir] = 1;
    }
    if (dir === 1) f = r[2];
  }
  if (!qrRatio(r, 0, tol)) return null;
  const off = (f - 1 - (r[2] - f)) / 2;
  return { x: dx ? px + 0.5 + dx * off : x, y: dy ? py + 0.5 + dy * off : y, t: r[0] + r[1] + r[2] + r[3] + r[4] };
}
function qrFinders(bin, w, h) {
  const found = [], runs = new Int32Array(w + 1), starts = new Int32Array(w + 2);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let n = 0;
    for (let x = 1; x <= w; x++) if (x === w || bin[o + x] !== bin[o + x - 1]) { runs[n] = x - starts[n]; starts[++n] = x; }
    for (let k = bin[o] ? 0 : 1; k + 4 < n; k += 2) {
      if (!qrRatio(runs, k, 0.6)) continue;
      const t = runs[k] + runs[k + 1] + runs[k + 2] + runs[k + 3] + runs[k + 4];
      qrConfirm(bin, w, h, starts[k + 2] + runs[k + 2] / 2, y + 0.5, t, found);
    }
  }
  return found;
}
function qrConfirm(bin, w, h, x, y, t, found) {
  const v = qrCross(bin, w, h, x, y, 0, 1, t, 0.75);
  if (!v) return;
  const hz = qrCross(bin, w, h, x, v.y, 1, 0, t * 1.5, 0.75);
  if (!hz) return;
  const v2 = qrCross(bin, w, h, hz.x, v.y, 0, 1, t * 1.5, 0.75);
  if (!v2 || hz.t > 1.7 * v2.t || v2.t > 1.7 * hz.t) return;
  if (!qrCross(bin, w, h, hz.x, v2.y, 1, 1, t * 1.5, 0.75) && !qrCross(bin, w, h, hz.x, v2.y, 1, -1, t * 1.5, 0.75)) return;
  const cx = hz.x, cy = v2.y, ms = (hz.t + v2.t) / 14;
  for (const f of found) if (Math.abs(f.x - cx) < 2 * ms && Math.abs(f.y - cy) < 2 * ms) {
    const n = f.n + 1;
    f.x = (f.x * f.n + cx) / n; f.y = (f.y * f.n + cy) / n; f.ms = (f.ms * f.n + ms) / n; f.n = n;
    return;
  }
  found.push({ x: cx, y: cy, ms, n: 1 });
}
// Candidate (top-left, top-right, bottom-left) triples, most plausible first.
function qrTriples(fs) {
  const c = fs.sort((a, b) => b.n - a.n).slice(0, 12), out = [], d2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
  for (let i = 0; i < c.length; i++) for (let j = i + 1; j < c.length; j++) for (let k = j + 1; k < c.length; k++) {
    let a = c[i], b = c[j], d = c[k];
    const ab = d2(a, b), ad = d2(a, d), bd = d2(b, d);
    if (ab >= ad && ab >= bd) [a, d] = [d, a]; else if (ad >= ab && ad >= bd) [a, b] = [b, a]; // corner -> a
    const ux = b.x - a.x, uy = b.y - a.y, vx = d.x - a.x, vy = d.y - a.y, lu = Math.hypot(ux, uy), lv = Math.hypot(vx, vy);
    const msMax = Math.max(a.ms, b.ms, d.ms), msMin = Math.min(a.ms, b.ms, d.ms), ms = (a.ms + b.ms + d.ms) / 3;
    const cos = (ux * vx + uy * vy) / (lu * lv), r = Math.max(lu, lv) / Math.min(lu, lv);
    if (msMax > 1.8 * msMin || Math.abs(cos) > 0.45 || r > 1.6 || Math.min(lu, lv) < 8 * ms || Math.max(lu, lv) > 200 * ms) continue;
    const cw = ux * vy - uy * vx > 0;
    out.push({ tl: a, tr: cw ? b : d, bl: cw ? d : b,
      s: Math.abs(cos) + (r - 1) + 0.5 * (msMax / msMin - 1) + 0.5 / Math.min(a.n, b.n, d.n) });
  }
  return out.sort((p, q) => p.s - q.s);
}
// Distance from a finder centre along (ux, uy) to the middle of its outer dark ring (3 modules);
// using the ring's middle cancels edges that blur and thresholding push in or out together.
function qrRun(bin, w, h, x, y, ux, uy, lim) {
  for (let t = 0, s = 0, t2 = 0; t < lim; t += 0.5) {
    const px = Math.floor(x + ux * t), py = Math.floor(y + uy * t);
    if (px < 0 || py < 0 || px >= w || py >= h) return s === 2 ? (t2 + t) / 2 : t;
    if (s === 1 ? bin[py * w + px] : !bin[py * w + px]) { if (++s === 2) t2 = t; else if (s === 3) return (t2 + t) / 2 - 0.25; } // 0.25: half a step
  }
  return lim;
}
// Estimated modules across, from finder spacing over module size. Module size is measured only along
// runs that leave the code (into the quiet zone): inward runs overshoot when blur fills a separator.
function qrEstSize(bin, w, h, t) {
  const { tl, tr, bl } = t, lim = 12 * Math.max(tl.ms, tr.ms, bl.ms);
  const axis = (a, b) => { const L = Math.hypot(b.x - a.x, b.y - a.y); return [(b.x - a.x) / L, (b.y - a.y) / L, L]; };
  const [ux, uy, lu] = axis(tl, tr), [vx, vy, lv] = axis(tl, bl), run = (f, x, y) => qrRun(bin, w, h, f.x, f.y, x, y, lim);
  const mu = (run(tl, -ux, -uy) + run(tr, ux, uy) + run(bl, -ux, -uy)) / 9; // 3 runs of 3 modules
  const mv = (run(tl, -vx, -vy) + run(bl, vx, vy) + run(tr, -vx, -vy)) / 9;
  return (lu / mu + lv / mv) / 2 + 7;
}
function qrHomography(src, dst) { // 4 point pairs -> [a..h] with x = (au+bv+c)/(gu+hv+1), y = (du+ev+f)/(...)
  const A = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = src[i], x = dst[i].x, y = dst[i].y;
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x, x], [0, 0, 0, u, v, 1, -u * y, -v * y, y]);
  }
  for (let c = 0; c < 8; c++) {
    let p = c;
    for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    if (Math.abs(A[c][c]) < 1e-9) return null;
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 9; k++) A[r][k] -= f * A[c][k]; }
  }
  return A.map((r, i) => r[8] / r[i]);
}
function qrMap(H, u, v) { const z = H[6] * u + H[7] * v + 1; return { x: (H[0] * u + H[1] * v + H[2]) / z, y: (H[3] * u + H[4] * v + H[5]) / z }; }
function qrPix(g, w, h, x, y) { // bilinear grey at continuous image coords (pixel i spans [i, i+1))
  x -= 0.5; y -= 0.5;
  if (x < 0) x = 0; else if (x > w - 1.001) x = w - 1.001;
  if (y < 0) y = 0; else if (y > h - 1.001) y = h - 1.001;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * w + x0;
  return (g[i] * (1 - fx) + g[i + 1] * fx) * (1 - fy) + (g[i + w] * (1 - fx) + g[i + w + 1] * fx) * fy;
}
// mean(light) - mean(dark) of a 5x5 alignment pattern centred at module coords (u0, v0); sub = 3x3 samples/module.
function qrAlignScore(g, w, h, H, u0, v0, sub) {
  const [a, b, c, d, e, f, p, q] = H, k = sub ? 3 : 1;
  let dk = 0, lt = 0;
  for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) {
    const ring = Math.max(Math.abs(i), Math.abs(j)) === 1;
    for (let sj = 0; sj < k; sj++) for (let si = 0; si < k; si++) {
      const u = u0 + i + (sub ? (si - 1) / 3 : 0), v = v0 + j + (sub ? (sj - 1) / 3 : 0), z = p * u + q * v + 1;
      const val = qrPix(g, w, h, (a * u + b * v + c) / z, (d * u + e * v + f) / z);
      if (ring) lt += val; else dk += val;
    }
  }
  return lt / (8 * k * k) - dk / (17 * k * k);
}
function qrFinderContrast(g, w, h, H) { // same measure on the top-left finder
  let dk = 0, lt = 0;
  for (let j = -3; j <= 3; j++) for (let i = -3; i <= 3; i++) {
    const p = qrMap(H, 3.5 + i, 3.5 + j), val = qrPix(g, w, h, p.x, p.y);
    if (Math.max(Math.abs(i), Math.abs(j)) === 2) lt += val; else dk += val;
  }
  return lt / 16 - dk / 33;
}
function qrCorners(n) { return [[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], [n - 3.5, n - 3.5]]; }
function qrX3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
// Homography through the three finder centres P, with weight ratios cx, cy along the top and left
// edges (1 = affine). The edges' vanishing points then fix the bottom-right corner.
function qrPerspH(P, n, cx, cy) {
  const [A, B, C] = P, vx = [B.x - cx * A.x, B.y - cx * A.y, 1 - cx], vy = [C.x - cy * A.x, C.y - cy * A.y, 1 - cy];
  const p = qrX3(qrX3([C.x, C.y, 1], vx), qrX3([B.x, B.y, 1], vy));
  return Math.abs(p[2]) < 1e-9 ? null : qrHomography(qrCorners(n), [A, B, C, { x: p[0] / p[2], y: p[1] / p[2] }]);
}
function qrTimingContrast(g, w, h, H, n, axis) { // mean(light) - mean(dark) along the timing row / column
  let lt = 0, dk = 0;
  for (let k = 8; k < n - 8; k++) {
    const p = axis ? qrMap(H, 6.5, k + 0.5) : qrMap(H, k + 0.5, 6.5), v = qrPix(g, w, h, p.x, p.y);
    if (k & 1) lt += v; else dk += v;
  }
  return lt / ((n - 17) / 2) - dk / ((n - 15) / 2);
}
// Perspective from the timing patterns: coordinate ascent on (cx, cy) maximising their contrast.
// The scale ratio between the two ends of an edge is c^2, so c in [0.82, 1.22] spans about 1:1.5.
function qrFitPersp(g, w, h, P, n) {
  const c = [1, 1], s = [0, 0];
  for (let it = 0; it < 4; it++) {
    const ax = it & 1;
    let best = -Infinity, bc = c[ax];
    for (let k = -20; k <= 20; k++) {
      const t = ax ? [c[0], 1.01 ** k] : [1.01 ** k, c[1]], H = qrPerspH(P, n, t[0], t[1]);
      const v = H ? qrTimingContrast(g, w, h, H, n, ax) : -Infinity;
      if (v > best) { best = v; bc = t[ax]; }
    }
    c[ax] = bc; s[ax] = best;
  }
  const H = qrPerspH(P, n, c[0], c[1]);
  return H && { H, s: Math.min(s[0], s[1]) };
}
// Locate the bottom-right alignment pattern by template matching around its predicted spot,
// then refit the homography to it (twice, so the template follows the local perspective).
function qrAlignH(g, w, h, P, H0, n, ref) {
  const c = n - 6.5, R = Math.max(3, Math.min(8, n * 0.12));
  let best = 0, bu = 0, bv = 0;
  for (let ov = -R; ov <= R; ov += 0.34) for (let ou = -R; ou <= R; ou += 0.34) {
    const s = qrAlignScore(g, w, h, H0, c + ou, c + ov, 0) * (1 - 0.25 * Math.hypot(ou, ov) / R);
    if (s > best) { best = s; bu = ou; bv = ov; }
  }
  if (best < 0.25 * ref) return null;
  let H = H0;
  for (let pass = 0; pass < 2; pass++) {
    let s0 = -Infinity, fu = bu, fv = bv;
    for (let dv = -0.5; dv <= 0.51; dv += 0.125) for (let du = -0.5; du <= 0.51; du += 0.125) {
      const s = qrAlignScore(g, w, h, H, c + bu + du, c + bv + dv, 1);
      if (s > s0) { s0 = s; fu = bu + du; fv = bv + dv; }
    }
    H = qrHomography([[3.5, 3.5], [n - 3.5, 3.5], [3.5, n - 3.5], [c, c]], [...P, qrMap(H, c + fu, c + fv)]) || H0;
    bu = bv = 0;
  }
  return H;
}
// No alignment pattern found (or version 1): nudge the bottom-right corner up to 1.5 modules to
// maximise the variance of module-centre samples in the bottom-right half (misaligned samples go grey).
function qrRefineBR(g, w, h, P, H, n) {
  const c = n - 3.5, o = qrMap(H, c, c), ex = qrMap(H, c + 0.25, c), ey = qrMap(H, c, c + 0.25);
  let best = -1, bH = H;
  for (let j = -6; j <= 6; j++) for (let i = -6; i <= 6; i++) {
    const Hc = qrHomography(qrCorners(n), [...P, { x: o.x + i * (ex.x - o.x) + j * (ey.x - o.x), y: o.y + i * (ex.y - o.y) + j * (ey.y - o.y) }]);
    if (!Hc) continue;
    let s1 = 0, s2 = 0, k = 0;
    for (let y = n >> 1; y < n; y++) for (let x = Math.max(n - 1 - y, 0); x < n; x++) {
      const p = qrMap(Hc, x + 0.5, y + 0.5), v = qrPix(g, w, h, p.x, p.y);
      s1 += v; s2 += v * v; k++;
    }
    const s = s2 / k - (s1 / k) ** 2;
    if (s > best) { best = s; bH = Hc; }
  }
  return bH;
}
// Grey value at each module centre, sharpened against its 4 neighbours (undoes much of the blur
// between modules), then thresholded halfway between the light and dark means of a 9x9 window.
function qrSample(g, w, h, H, n) {
  const N = n * n, raw = new Float32Array(N), v = new Float32Array(N), bits = new Uint8Array(N), R = 4;
  const [a, b, c, d, e, f, p, q] = H;
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    const u = x + 0.5, t = y + 0.5, z = p * u + q * t + 1;
    raw[i] = qrPix(g, w, h, (a * u + b * t + c) / z, (d * u + e * t + f) / z);
  }
  for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
    let s = 0, k = 0;
    if (x > 0) { s += raw[i - 1]; k++; }
    if (x < n - 1) { s += raw[i + 1]; k++; }
    if (y > 0) { s += raw[i - n]; k++; }
    if (y < n - 1) { s += raw[i + n]; k++; }
    v[i] = 2 * raw[i] - s / k;
  }
  // window sums via integral images: mean -> provisional class -> mean of each class
  const W = n + 1, Iv = new Float64Array(W * W), Id = new Float64Array(W * W), Idv = new Float64Array(W * W);
  const integ = (I, pass) => {
    for (let y = 0; y < n; y++) for (let x = 0, r = 0; x < n; x++) {
      const i = y * n + x;
      r += pass === 0 ? v[i] : pass === 1 ? bits[i] : bits[i] * v[i];
      I[(y + 1) * W + x + 1] = I[y * W + x + 1] + r;
    }
  };
  const sum = (I, x0, y0, x1, y1) => I[y1 * W + x1] - I[y0 * W + x1] - I[y1 * W + x0] + I[y0 * W + x0];
  integ(Iv, 0);
  for (let pass = 0; pass < 2; pass++) {
    if (pass) { integ(Id, 1); integ(Idv, 2); }
    for (let y = 0, i = 0; y < n; y++) for (let x = 0; x < n; x++, i++) {
      const x0 = Math.max(0, x - R), y0 = Math.max(0, y - R), x1 = Math.min(n, x + R + 1), y1 = Math.min(n, y + R + 1);
      const k = (x1 - x0) * (y1 - y0), s = sum(Iv, x0, y0, x1, y1);
      let t = s / k;
      if (pass) {
        const kd = sum(Id, x0, y0, x1, y1), sd = sum(Idv, x0, y0, x1, y1);
        if (kd && kd < k) t = (sd / kd + (s - sd) / (k - kd)) / 2;
      }
      bits[i] = v[i] < t ? 1 : 0;
    }
  }
  return bits;
}
function qrTiming(bits, n) {
  let ok = 0;
  for (let i = 8; i < n - 8; i++) ok += (bits[6 * n + i] === 1 - (i & 1)) + (bits[i * n + 6] === 1 - (i & 1));
  return ok / (2 * (n - 16));
}
function qrPop(x) { let c = 0; for (; x; x &= x - 1) c++; return c; }
function qrTryTriple(g, bin, w, h, t) {
  const P = [t.tl, t.tr, t.bl], est = qrEstSize(bin, w, h, t);
  if (!(est > 14 && est < 190)) return null;
  const d0 = Math.round((est - 17) / 4) * 4 + 17, seen = new Set();
  const attempt = (n) => {
    if (n < 21 || n > 177 || seen.has(n)) return null;
    seen.add(n);
    const fit = qrFitPersp(g, w, h, P, n), H1 = qrPerspH(P, n, 1, 1);
    if (!fit || !H1) return null;
    const ref = qrFinderContrast(g, w, h, H1);
    if (fit.s < 0.2 * ref) return null; // timing patterns don't alternate: wrong size
    const H4 = n > 21 && qrAlignH(g, w, h, P, fit.H, n, ref), Hs = H4 ? [H4, fit.H] : [qrRefineBR(g, w, h, P, fit.H, n), fit.H];
    for (const H of Hs) {
      const bits = qrSample(g, w, h, H, n);
      if (qrTiming(bits, n) < 0.75) continue;
      const r = qrDecodeGrid(bits, n);
      if (r && r.retry) return attempt(r.retry * 4 + 17);
      if (r) return r;
    }
    return null;
  };
  for (const dd of [0, 4, -4]) { const r = attempt(d0 + dd); if (r) return r; }
  return null;
}
function qrDecodeGrid(bits, n) {
  const fc = qrFormatCoords(n);
  let fe = -1, fm = 0, fd = 4;
  for (const cs of fc) {
    let v = 0;
    cs.forEach(([x, y], i) => { v |= bits[y * n + x] << i; });
    for (let e = 0; e < 4; e++) for (let k = 0; k < 8; k++) {
      const d = qrPop(v ^ qrFormatBits(e, k));
      if (d < fd) { fd = d; fe = e; fm = k; }
    }
  }
  if (fe < 0) return null;
  let ver = (n - 17) >> 2;
  if (ver >= 7) {
    let bv = 0, bd = 4;
    for (let c = 0; c < 2; c++) {
      let v = 0;
      for (let i = 0; i < 18; i++) { const p = n - 11 + (i % 3), q = (i / 3) | 0; v |= bits[c ? p * n + q : q * n + p] << i; }
      for (let k = 7; k <= 40; k++) { const d = qrPop(v ^ qrVersionBits(k)); if (d < bd) { bd = d; bv = k; } }
    }
    if (!bv) return null;
    if (bv !== ver) return { retry: bv };
  }
  const tp = qrTemplate(ver), raw = tp.idx.length >> 3, cw = new Uint8Array(raw);
  for (let k = 0; k < raw * 8; k++) {
    const i = tp.idx[k];
    if (bits[i] ^ qrMaskBit(fm, i % n, (i / n) | 0)) cw[k >> 3] |= 0x80 >> (k & 7);
  }
  const { ec, dl } = qrBlocks(ver, fe, raw), blocks = dl.map((l) => new Uint8Array(l + ec)), data = [];
  let k = 0;
  for (let i = 0; i < dl[dl.length - 1]; i++) for (let b = 0; b < dl.length; b++) if (i < dl[b]) blocks[b][i] = cw[k++];
  for (let i = 0; i < ec; i++) for (let b = 0; b < dl.length; b++) blocks[b][dl[b] + i] = cw[k++];
  for (let b = 0; b < dl.length; b++) {
    if (!qrRSDecode(blocks[b], ec)) return null;
    for (let i = 0; i < dl[b]; i++) data.push(blocks[b][i]);
  }
  const bytes = qrSegments(data, ver);
  if (!bytes) return null;
  let text = '';
  for (let i = 0; i < bytes.length; i += 4096) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 4096));
  return { bytes, text, version: ver, ecc: 'LMQH'[fe] };
}
function qrSegments(d, ver) {
  const L = d.length * 8, out = [], g = ver < 10 ? 0 : ver < 27 ? 1 : 2;
  const AN = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:';
  let p = 0;
  const rd = (k) => {
    if (p + k > L) throw 0;
    let v = 0;
    while (k--) { v = (v << 1) | ((d[p >> 3] >> (7 - (p & 7))) & 1); p++; }
    return v;
  };
  try {
    while (p + 4 <= L) {
      const mode = rd(4);
      if (mode === 0) break;
      if (mode === 4) for (let c = rd(g ? 16 : 8); c--;) out.push(rd(8));
      else if (mode === 1) {
        let c = rd([10, 12, 14][g]);
        for (; c >= 3; c -= 3) { const v = rd(10); out.push(48 + ((v / 100) | 0), 48 + (((v / 10) | 0) % 10), 48 + (v % 10)); }
        if (c === 2) { const v = rd(7); out.push(48 + ((v / 10) | 0), 48 + (v % 10)); } else if (c) out.push(48 + rd(4));
      } else if (mode === 2) {
        let c = rd([9, 11, 13][g]);
        for (; c >= 2; c -= 2) { const v = rd(11); out.push(AN.charCodeAt((v / 45) | 0), AN.charCodeAt(v % 45)); }
        if (c) out.push(AN.charCodeAt(rd(6)));
      } else if (mode === 8) {
        for (let c = rd([8, 10, 12][g]); c--;) {
          const v = rd(13);
          let s = (((v / 0xc0) | 0) << 8) | (v % 0xc0);
          s += s < 0x1f00 ? 0x8140 : 0xc140;
          out.push(s >> 8, s & 255);
        }
      } else if (mode === 7) { const a = rd(8); if ((a & 0xc0) === 0x80) rd(8); else if ((a & 0xe0) === 0xc0) rd(16); }
      else if (mode === 3) rd(16);
      else if (mode === 9) rd(8);
      else if (mode !== 5) return null;
    }
  } catch (_) { return null; }
  return Uint8Array.from(out);
}
