// ---------- canvas renderer: arena, territories, trails, heads, effects ----------
const DECALS = { playmat: 'plus', glacier: 'flake', magma: 'crack', jungle: 'tuft', dunes: 'ripple', synth: 'chip', abyss: 'bubble', cosmos: 'twinkle', sakura: 'petal', candy: 'sprinkle' };
function decal(P, kind, x, y, r) {
  const a = r.range(0, TAU), s = r.range(0.75, 1.25), c = Math.cos(a) * s, n = Math.sin(a) * s;
  const L = (x0, y0, x1, y1) => { P.moveTo(x + x0 * c - y0 * n, y + x0 * n + y0 * c); P.lineTo(x + x1 * c - y1 * n, y + x1 * n + y1 * c); };
  switch (kind) {
    case 'plus': L(-0.25, 0, 0.25, 0); L(0, -0.25, 0, 0.25); break;
    case 'flake': for (let k = 0; k < 3; k++) { const b = k * Math.PI / 3, u = Math.cos(b) * 0.32, v = Math.sin(b) * 0.32; L(-u, -v, u, v); } break;
    case 'crack': P.moveTo(x - 0.6 * c, y - 0.6 * n); P.lineTo(x - 0.15 * c + 0.2 * n, y - 0.15 * n - 0.2 * c); P.lineTo(x + 0.2 * c - 0.15 * n, y + 0.2 * n + 0.15 * c); P.lineTo(x + 0.65 * c + 0.1 * n, y + 0.65 * n - 0.1 * c); break;
    case 'tuft': P.moveTo(x - 0.22, y + 0.2); P.lineTo(x - 0.32, y - 0.18); P.moveTo(x, y + 0.2); P.lineTo(x + 0.02, y - 0.32); P.moveTo(x + 0.22, y + 0.2); P.lineTo(x + 0.34, y - 0.16); break;
    case 'ripple': P.moveTo(x - 0.55, y + 0.1); P.quadraticCurveTo(x, y - 0.3, x + 0.55, y + 0.1); break;
    case 'chip': P.rect(x - 0.18, y - 0.18, 0.36, 0.36); break;
    case 'bubble': { const rr = r.range(0.14, 0.32); P.moveTo(x + rr, y); P.arc(x, y, rr, 0, TAU); break; }
    case 'twinkle': L(-0.18, 0, 0.18, 0); L(0, -0.18, 0, 0.18); break;
    case 'petal': P.moveTo(x + 0.3 * c, y + 0.3 * n); P.ellipse(x, y, 0.3 * s, 0.14 * s, a, 0, TAU); break;
    case 'sprinkle': L(-0.22, 0, 0.22, 0); break;
  }
}

const Contour = {
  // Marching squares over cell centres; returns closed loops of [x,y,...] in cell units,
  // oriented so the filled side is on the right (clockwise on screen).
  trace(w, h, test, x0, y0, x1, y1) {
    const S = (w + 8) * 2 + 16;
    const K = (x2, y2) => (y2 + 8) * S + (x2 + 8);
    const next = new Map();
    const at = (x, y) => (x >= x0 && y >= y0 && x <= x1 && y <= y1 && test(y * w + x)) ? 1 : 0;
    for (let j = y0 - 1; j <= y1; j++) {
      let tl = at(x0 - 1, j), bl = at(x0 - 1, j + 1);
      for (let i = x0 - 1; i <= x1; i++) {
        const tr = at(i + 1, j), br = at(i + 1, j + 1);
        const c = tl * 8 + tr * 4 + br * 2 + bl;
        if (c !== 0 && c !== 15) {
          const T = K(2 * i + 2, 2 * j + 1), R = K(2 * i + 3, 2 * j + 2), B = K(2 * i + 2, 2 * j + 3), L = K(2 * i + 1, 2 * j + 2);
          switch (c) {
            case 1: next.set(L, B); break; case 2: next.set(B, R); break; case 3: next.set(L, R); break;
            case 4: next.set(R, T); break; case 5: next.set(R, T); next.set(L, B); break; case 6: next.set(B, T); break;
            case 7: next.set(L, T); break; case 8: next.set(T, L); break; case 9: next.set(T, B); break;
            case 10: next.set(T, L); next.set(B, R); break; case 11: next.set(T, R); break; case 12: next.set(R, L); break;
            case 13: next.set(R, B); break; case 14: next.set(B, L); break;
          }
        }
        tl = tr; bl = br;
      }
    }
    const loops = [];
    for (const s of Array.from(next.keys())) {
      if (!next.has(s)) continue;
      const pts = [];
      let k = s, guard = 0;
      while (k !== undefined && guard++ < 200000) {
        pts.push((k % S - 8) / 2, (Math.floor(k / S) - 8) / 2);
        const n = next.get(k); next.delete(k); k = n;
        if (k === s) break;
      }
      if (pts.length >= 6) loops.push(pts);
    }
    return loops;
  },
  // Marching squares on a sampled field (K samples per cell) with the crossing interpolated along each
  // edge, so the outline follows the smooth shape rather than cell steps. Returns loops in cell units.
  iso(F, W, H, K, thr) {
    const S = W * 2 + 4, key = (a, b) => b * S + a, next = new Map();
    const inn = (i, j) => (i >= 0 && j >= 0 && i < W && j < H && F[j * W + i] >= thr) ? 1 : 0;
    for (let j = -1; j < H; j++) for (let i = -1; i < W; i++) {
      const tl = inn(i, j), tr = inn(i + 1, j), br = inn(i + 1, j + 1), bl = inn(i, j + 1);
      const c = tl * 8 + tr * 4 + br * 2 + bl;
      if (c === 0 || c === 15) continue;
      const a = 2 * i + 2, b = 2 * j + 2; // offset by 2 so the -1 row/column keys stay positive
      const T = key(a + 1, b), R = key(a + 2, b + 1), B = key(a + 1, b + 2), L = key(a, b + 1);
      switch (c) {
        case 1: next.set(L, B); break; case 2: next.set(B, R); break; case 3: next.set(L, R); break;
        case 4: next.set(R, T); break; case 5: next.set(R, T); next.set(L, B); break; case 6: next.set(B, T); break;
        case 7: next.set(L, T); break; case 8: next.set(T, L); break; case 9: next.set(T, B); break;
        case 10: next.set(T, L); next.set(B, R); break; case 11: next.set(T, R); break; case 12: next.set(R, L); break;
        case 13: next.set(R, B); break; case 14: next.set(B, L); break;
      }
    }
    const val = (i, j) => (i >= 0 && j >= 0 && i < W && j < H) ? F[j * W + i] : -1e3;
    const pos = (k, out) => {
      const a = k % S - 2, b = Math.floor(k / S) - 2; // a,b in half-sample units
      let x0, y0, x1, y1;
      if (a & 1) { x0 = (a - 1) / 2; x1 = x0 + 1; y0 = y1 = b / 2; } else { x0 = x1 = a / 2; y0 = (b - 1) / 2; y1 = y0 + 1; }
      const f0 = val(x0, y0), f1 = val(x1, y1), t = f1 !== f0 ? clamp((thr - f0) / (f1 - f0), 0, 1) : 0.5;
      out.push((x0 + (x1 - x0) * t + 0.5) / K, (y0 + (y1 - y0) * t + 0.5) / K);
    };
    const loops = [];
    for (const s of Array.from(next.keys())) {
      if (!next.has(s)) continue;
      const pts = [];
      let k = s, guard = 0;
      while (k !== undefined && guard++ < 400000) {
        pos(k, pts);
        const n = next.get(k); next.delete(k); k = n;
        if (k === s) break;
      }
      if (pts.length >= 8) loops.push(pts);
    }
    return loops;
  },
  // Outline of one faction's land: sample ownership twice per cell, blur it lightly (about half a cell) and
  // trace the 0.5 level; smooth() then turns that into straight runs and round corners. The blur stays light
  // so a strip one cell wide still shows as one piece (a heavier blur dips it under 0.5 and it vanishes or
  // breaks up). Where two factions touch, their fields add up to 1, so both outlines land on the same line.
  blob(own, w, f, x0, y0, x1, y1) {
    const P = 3, K = 2, bx = x0 - P, by = y0 - P;
    const W = (x1 - x0 + 1 + 2 * P) * K, H = (y1 - y0 + 1 + 2 * P) * K, n = W * H;
    let a = this._a, b = this._b;
    if (!a || a.length < n) { a = this._a = new Float32Array(n); b = this._b = new Float32Array(n); }
    a.fill(0, 0, n);
    for (let cy = y0; cy <= y1; cy++) {
      const row = cy * w, sy = (cy - by) * K;
      for (let cx = x0; cx <= x1; cx++) if (own[row + cx] === f) { const i = sy * W + (cx - bx) * K; a[i] = a[i + 1] = a[i + W] = a[i + W + 1] = 1; }
    }
    // two passes of a 1-4-6-4-1 binomial along each axis (the padding keeps the taps inside the box)
    for (let pass = 0; pass < 1; pass++) {
      for (let y = 0; y < H; y++) {
        const r = y * W;
        b[r] = b[r + 1] = b[r + W - 2] = b[r + W - 1] = 0;
        for (let x = 2; x < W - 2; x++) { const i = r + x; b[i] = (6 * a[i] + 4 * (a[i - 1] + a[i + 1]) + a[i - 2] + a[i + 2]) * 0.0625; }
      }
      for (let x = 0; x < W; x++) { a[x] = a[x + W] = a[n - W + x] = a[n - 2 * W + x] = 0; }
      for (let y = 2; y < H - 2; y++) {
        const r = y * W;
        for (let x = 0; x < W; x++) { const i = r + x; a[i] = (6 * b[i] + 4 * (b[i - W] + b[i + W]) + b[i - 2 * W] + b[i + 2 * W]) * 0.0625; }
      }
    }
    const loops = this.iso(a, W, H, K, 0.5);
    for (const l of loops) for (let i = 0; i < l.length; i += 2) { l[i] += bx; l[i + 1] += by; }
    return loops;
  },
  // Smooth a closed outline by distance along it: resample every `step` cells, then a Gaussian of `sig` cells
  // on x and y. Bumps a few cells long (the stair steps cells leave on slopes) flatten into straight runs and
  // corners turn into round curves, while anything wider than a few sigma keeps its shape. It only looks at
  // the outline near each point, so two neighbours tracing the same border get the same smooth line, except
  // within a few cells of where their border ends. A second pass on the change undoes most of the shrink.
  smooth(l, sig = 1.6, step = 0.25) {
    const n0 = l.length / 2;
    if (n0 < 4) return l;
    // perimeter, and resample at an even spacing
    let L = 0;
    for (let i = 0; i < n0; i++) { const j = (i + 1) % n0; L += Math.hypot(l[j * 2] - l[i * 2], l[j * 2 + 1] - l[i * 2 + 1]); }
    const m = Math.max(8, Math.round(L / step)), ds = L / m;
    const X = new Float32Array(m), Y = new Float32Array(m);
    let seg = 0, segLen = Math.hypot(l[2] - l[0], l[3] - l[1]), acc = 0;
    for (let k = 0; k < m; k++) {
      const d = k * ds;
      while (acc + segLen < d && seg < n0 - 1) { acc += segLen; seg++; const j = (seg + 1) % n0; segLen = Math.hypot(l[j * 2] - l[seg * 2], l[j * 2 + 1] - l[seg * 2 + 1]); }
      const j = (seg + 1) % n0, t = segLen > 1e-9 ? (d - acc) / segLen : 0;
      X[k] = l[seg * 2] + (l[j * 2] - l[seg * 2]) * t; Y[k] = l[seg * 2 + 1] + (l[j * 2 + 1] - l[seg * 2 + 1]) * t;
    }
    // small loops get a smaller sigma so they do not shrink to a dot
    const s = Math.min(sig, L / 14) / ds;
    if (s < 0.6) return l;
    const r = Math.min(Math.ceil(s * 3), (m >> 1) - 1), ker = new Float32Array(r * 2 + 1);
    let ks = 0; for (let i = -r; i <= r; i++) ks += ker[i + r] = Math.exp(-(i * i) / (2 * s * s));
    for (let i = 0; i < ker.length; i++) ker[i] /= ks;
    const conv = (A, B) => { for (let k = 0; k < m; k++) { let v = 0; for (let i = -r; i <= r; i++) v += A[(k + i + m) % m] * ker[i + r]; B[k] = v; } };
    const SX = new Float32Array(m), SY = new Float32Array(m), DX = new Float32Array(m), DY = new Float32Array(m);
    conv(X, SX); conv(Y, SY);
    // put back the part of the change that is broad (the shrink), keep the removal of the bumps
    for (let k = 0; k < m; k++) { DX[k] = X[k] - SX[k]; DY[k] = Y[k] - SY[k]; }
    conv(DX, X); conv(DY, Y);
    const out = new Array(m * 2);
    for (let k = 0; k < m; k++) { out[k * 2] = SX[k] + X[k]; out[k * 2 + 1] = SY[k] + Y[k]; }
    return out;
  },
  area(l) { let a = 0; for (let i = 0, n = l.length; i < n; i += 2) { const j = (i + 2) % n; a += l[i] * l[j + 1] - l[j] * l[i + 1]; } return a / 2; },
  raw(loops) {
    const path = new Path2D();
    for (const l of loops) { path.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) path.lineTo(l[i], l[i + 1]); path.closePath(); }
    return path;
  },
  // Cell-traced shapes (floor patches, blocky walls): the same smoothing as territory, so slopes run straight
  // and corners turn round instead of stepping. `sig` is how far the rounding reaches, in cells.
  path(loops, sig = 1.4) {
    const path = new Path2D();
    for (let l of loops) {
      l = this.smooth(l, sig);
      path.moveTo(l[0], l[1]);
      for (let i = 2; i < l.length; i += 2) path.lineTo(l[i], l[i + 1]);
      path.closePath();
    }
    return path;
  },
};

class Particles {
  constructor() { this.list = []; this.text = []; }
  add(o) { if (this.list.length < 900) this.list.push(Object.assign({ vx: 0, vy: 0, life: 1, max: 1, size: 0.3, color: '#fff', type: 'dot', rot: 0, vr: 0, g: 0, drag: 1.5 }, o)); }
  popup(x, y, str, color, big) { this.text.push({ x, y, str, color, big: !!big, life: big ? 1.6 : 1.1, max: big ? 1.6 : 1.1 }); if (this.text.length > 30) this.text.shift(); }
  burst(x, y, color, n, speed, type = 'dot', size = 0.28, life = 0.8) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, s = speed * (0.35 + Math.random() * 0.8);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, color, type, size: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.6), max: life, rot: Math.random() * TAU, vr: (Math.random() - 0.5) * 8 });
    }
  }
  step(dt) {
    const L = this.list;
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]; p.life -= dt;
      if (p.life <= 0) { L[i] = L[L.length - 1]; L.pop(); continue; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vy += p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.rot += p.vr * dt;
    }
    for (let i = this.text.length - 1; i >= 0; i--) { const t = this.text[i]; t.life -= dt; t.y -= dt * 1.4; if (t.life <= 0) this.text.splice(i, 1); }
  }
  draw(g, k) {
    for (const p of this.list) {
      const a = clamp(p.life / p.max, 0, 1);
      g.globalAlpha = a;
      g.fillStyle = p.color;
      const s = p.size;
      switch (p.type) {
        case 'square': g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.fillRect(-s, -s, s * 2, s * 2); g.restore(); break;
        case 'heart': SkinArt.heart(g, p.x, p.y, s); break;
        case 'star': SkinArt.star(g, p.x, p.y, s * 1.4, s * 0.6, 5); break;
        case 'ring': g.strokeStyle = p.color; g.lineWidth = 0.12; g.beginPath(); g.arc(p.x, p.y, s * (1.6 - a), 0, TAU); g.stroke(); break;
        case 'note': g.font = `900 ${s * 2.6}px ${FONT}`; g.fillText('♪', p.x, p.y); break;
        case 'puff': { const r = s * (1 + (1 - a) * 2.2); g.globalAlpha = a * 0.6; g.beginPath(); g.arc(p.x, p.y, r, 0, TAU); g.fill(); break; }
        case 'gear': SkinArt.gear(g, p.x, p.y, s, 7, p.rot, p.color); break;
        case 'shard': g.save(); g.translate(p.x, p.y); g.rotate(p.rot); g.beginPath(); g.moveTo(0, -s * 1.4); g.lineTo(s, s); g.lineTo(-s, s * 0.6); g.fill(); g.restore(); break;
        default: g.beginPath(); g.arc(p.x, p.y, s * (0.4 + 0.6 * a), 0, TAU); g.fill();
      }
    }
    g.globalAlpha = 1;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const t of this.text) {
      const a = clamp(t.life / t.max * 1.6, 0, 1), pop = 1 + Math.max(0, (t.life - t.max + 0.15) * 4);
      const fs = (t.big ? 1.25 : 0.82) * pop;
      g.globalAlpha = a;
      g.font = `900 ${fs}px ${FONT}`;
      g.lineWidth = fs * 0.24; g.strokeStyle = '#20123a'; g.lineJoin = 'round';
      g.strokeText(t.str, t.x, t.y);
      g.fillStyle = t.color; g.fillText(t.str, t.x, t.y);
    }
    g.globalAlpha = 1;
    void k;
  }
}

const FONT = '"Arial Rounded MT Bold", ui-rounded, "SF Pro Rounded", "Nunito", "Segoe UI", system-ui, sans-serif';

class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.g = canvas.getContext('2d', { alpha: false });
    this.cam = { x: 0, y: 0, z: 14, shake: 0, sx: 0, sy: 0 };
    this.fx = new Particles();
    this.paths = new Map();
    this.world = null;
    this.quality = 'high';
    this.ambient = [];
    this.flash = 0; this.flashColor = '#fff';
    this.t = 0;
    this.resize();
  }
  resize() {
    const dpr = this.quality === 'low' ? 1 : Math.min(window.devicePixelRatio || 1, this.quality === 'mid' ? 1.5 : 2);
    this.dpr = dpr;
    this.vw = window.innerWidth; this.vh = window.innerHeight;
    this.cv.width = Math.round(this.vw * dpr); this.cv.height = Math.round(this.vh * dpr);
    this.cv.style.width = this.vw + 'px'; this.cv.style.height = this.vh + 'px';
    this.baseZ = clamp(Math.sqrt(this.vw * this.vh) / 44, 10, 30);
  }
  setWorld(world) {
    this.world = world;
    this.paths.clear();
    this.fx = new Particles();
    this.buildFloor();
    for (let f = 1; f < world.factions.length; f++) world.dirty.add(f);
    this.ambient = [];
    const p = world.players.find(q => q && q.alive);
    if (p) { this.cam.x = p.x; this.cam.y = p.y; } else { this.cam.x = world.map.cx; this.cam.y = world.map.cy; }
  }
  buildFloor() {
    const m = this.world.map, w = m.w, h = m.h, th = m.theme;
    // void = wall cells reachable from the border; anything else solid is a pillar/wall block
    const vd = new Uint8Array(w * h), q = [];
    for (let x = 0; x < w; x++) { q.push(x, (h - 1) * w + x); }
    for (let y = 0; y < h; y++) { q.push(y * w, y * w + w - 1); }
    for (const i of q) vd[i] = 1;
    while (q.length) {
      const i = q.pop(), x = i % w;
      const nb = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
      for (const j of nb) if (j >= 0 && j < w * h && !vd[j] && m.solid[j] === SOLID_WALL) { vd[j] = 1; q.push(j); }
    }
    this.voidMask = vd;
    // Everything is kept as vector paths and drawn per frame, culled to the view, so it stays sharp at any zoom.
    const F = { depth: 1.1 };
    if (m.field) {
      // Soft outline: the field's zero line. Loops that wind like the biggest one bound land; the rest
      // are holes in it (pillars, maze walls, a donut's middle) and are drawn as raised walls.
      const loops = Contour.iso(m.field, m.fw, m.fh, Maps.FK, 0);
      let big = 0; for (const l of loops) { const a = Contour.area(l); if (Math.abs(a) > Math.abs(big)) big = a; }
      // The field still carries a faint cell staircase, so the rim gets the same smoothing as territory
      // (walls a lighter one: heads slide along the field itself, and the drawing should stay close to it).
      const outer = loops.filter(l => Contour.area(l) * big > 0).map(l => Contour.smooth(l, 1.6));
      const inner = loops.filter(l => Contour.area(l) * big <= 0 && Math.abs(Contour.area(l)) > 0.3).map(l => Contour.smooth(l, 0.9));
      F.land = Contour.raw(outer);
      F.softWalls = inner.length ? Contour.raw(inner) : null;
      // territory may round over the edge a touch, never further
      const lip = Contour.iso(m.field, m.fw, m.fh, Maps.FK, -0.32);
      let big2 = 0; for (const l of lip) { const a = Contour.area(l); if (Math.abs(a) > Math.abs(big2)) big2 = a; }
      F.clip = Contour.raw(lip.filter(l => Contour.area(l) * big2 > 0).map(l => Contour.smooth(l, 1.6)));
    } else F.land = Contour.path(Contour.trace(w, h, i => !vd[i], 0, 0, w - 1, h - 1), 2);
    const ice = Contour.trace(w, h, i => m.floor[i] === FLOOR_ICE, 0, 0, w - 1, h - 1);
    F.ice = ice.length ? Contour.path(ice) : null;
    const mud = Contour.trace(w, h, i => m.floor[i] === FLOOR_MUD, 0, 0, w - 1, h - 1);
    F.mud = mud.length ? Contour.path(mud) : null;
    F.dots = [];
    if (F.mud) { const r = new RNG(m.def.seed); for (let k = 0; k < w * h / 40; k++) { const x = r.next() * w, y = r.next() * h, rad = r.range(0.25, 0.6); if (m.floor[(y | 0) * w + (x | 0)] === FLOOR_MUD) F.dots.push(x, y, rad); } }
    // floor details: small theme marks (tufts, cracks, sprinkles...) in chunks, so only what is on screen is drawn
    F.decals = new Map(); F.decalCS = 32;
    {
      const r = new RNG((m.def.seed || 1) ^ 0x5eed), kind = DECALS[m.def.theme] || 'plus';
      let land = 0; for (let i = 0; i < w * h; i++) if (!m.solid[i]) land++;
      const n = Math.round(land / (m.def.detail ? 13 : 32));
      for (let k = 0, tries = 0; k < n && tries < n * 4; tries++) {
        const x = r.range(1, w - 1), y = r.range(1, h - 1), i = (y | 0) * w + (x | 0);
        if (m.solid[i] || m.floor[i]) continue;
        if (m.field && Maps.field(m, x, y) < 0.8) continue;
        k++;
        const key = ((y / F.decalCS) | 0) * 1000 + ((x / F.decalCS) | 0);
        let path = F.decals.get(key); if (!path) F.decals.set(key, path = new Path2D());
        decal(path, kind, x, y, r);
      }
    }
    if (m.field) F.walls = F.softWalls;
    else {
      const wallLoops = Contour.trace(w, h, i => m.solid[i] === SOLID_WALL && !vd[i], 0, 0, w - 1, h - 1);
      F.walls = wallLoops.length ? Contour.path(wallLoops, 1.1) : null;
    }
    F.c = {
      side: shade(th.floorB, th.dark ? -0.35 : -0.28), side2: shade(th.floorB, th.dark ? -0.2 : -0.14),
      edge: shade(th.floorB, th.dark ? -0.45 : -0.32), mudDot: shade(th.mud, -0.18), wallEdge: shade(th.wall, -0.35),
      decal: th.dark ? shade(th.floorB, 0.22) : shade(th.floorB, -0.09),
    };
    this.floorPaths = F;
  }
  drawFloor(g, world, view, z) {
    const F = this.floorPaths, m = world.map, th = m.theme, w = m.w, h = m.h;
    const x0 = Math.max(0, Math.floor(view.x0)), y0 = Math.max(0, Math.floor(view.y0)), x1 = Math.min(w, Math.ceil(view.x1)), y1 = Math.min(h, Math.ceil(view.y1));
    g.save(); g.translate(0, F.depth); g.fillStyle = F.c.side; g.fill(F.land); g.restore();
    g.save(); g.translate(0, F.depth * 0.45); g.fillStyle = F.c.side2; g.fill(F.land); g.restore();
    g.fillStyle = th.floorA; g.fill(F.land);
    g.save(); g.clip(F.land);
    g.fillStyle = th.floorB;
    for (let y = y0 - (y0 % 4); y < y1; y += 4) for (let x = x0 - (x0 % 8) + ((y / 4) % 2 ? 4 : 0) - 8; x < x1; x += 8) if (x + 4 > x0) g.fillRect(x, y, 4, 4);
    if (z > 7) {
      g.strokeStyle = th.line; g.lineWidth = Math.max(0.05, 1 / z);
      g.beginPath();
      for (let x = x0 - (x0 % 2); x <= x1; x += 2) { g.moveTo(x, y0); g.lineTo(x, y1); }
      for (let y = y0 - (y0 % 2); y <= y1; y += 2) { g.moveTo(x0, y); g.lineTo(x1, y); }
      g.stroke();
    }
    if (F.decals.size) {
      const cs = F.decalCS;
      g.strokeStyle = F.c.decal; g.fillStyle = F.c.decal; g.lineWidth = 0.13; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let cy = Math.floor(y0 / cs); cy <= Math.floor(y1 / cs); cy++) for (let cx = Math.floor(x0 / cs); cx <= Math.floor(x1 / cs); cx++) {
        const p = F.decals.get(cy * 1000 + cx); if (p) g.stroke(p);
      }
    }
    if (F.ice) {
      g.fillStyle = th.ice; g.fill(F.ice);
      g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 0.18; g.stroke(F.ice);
      g.save(); g.clip(F.ice); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.22;
      g.beginPath();
      for (let k = Math.floor((x0 - (y1 - y0) * 0.6) / 5) * 5; k < x1; k += 5) { g.moveTo(k, y0); g.lineTo(k + (y1 - y0) * 0.6, y1); }
      g.stroke(); g.restore();
    }
    if (F.mud) {
      g.fillStyle = th.mud; g.fill(F.mud);
      g.fillStyle = F.c.mudDot; g.beginPath();
      const D = F.dots;
      for (let k = 0; k < D.length; k += 3) { const x = D[k], y = D[k + 1]; if (x < x0 - 1 || x > x1 + 1 || y < y0 - 1 || y > y1 + 1) continue; g.moveTo(x + D[k + 2], y); g.arc(x, y, D[k + 2], 0, TAU); }
      g.fill();
    }
    if (m.lanes.length) this.drawWind(g, world, view);
    g.restore();
    if (m.gold) this.drawGold(g, world, x0, y0, x1, y1);
    if (F.walls) {
      g.save(); g.translate(0, 0.3); g.fillStyle = 'rgba(20,10,38,0.25)'; g.fill(F.walls); g.restore();
      g.fillStyle = th.wall; g.fill(F.walls);
      g.save(); g.translate(0, -0.7); g.fillStyle = th.wallTop; g.fill(F.walls); g.strokeStyle = F.c.wallEdge; g.lineWidth = 0.12; g.stroke(F.walls); g.restore();
    }
    g.strokeStyle = F.c.edge; g.lineWidth = Math.max(0.14, 2 / z); g.stroke(F.land);
  }

  drawWind(g, world, view) {
    const m = world.map, L = m.side * 1.6, t = this.t, dark = m.theme.dark;
    for (const ln of m.lanes) {
      const [dx, dy] = WIND_DIRS[ln.d], nx = -dy, ny = dx;
      g.fillStyle = dark ? 'rgba(255,255,255,0.1)' : 'rgba(79,124,240,0.16)';
      g.beginPath();
      g.moveTo(ln.x - dx * L + nx * 2, ln.y - dy * L + ny * 2); g.lineTo(ln.x + dx * L + nx * 2, ln.y + dy * L + ny * 2);
      g.lineTo(ln.x + dx * L - nx * 2, ln.y + dy * L - ny * 2); g.lineTo(ln.x - dx * L - nx * 2, ln.y - dy * L - ny * 2); g.fill();
      g.strokeStyle = dark ? 'rgba(255,255,255,0.6)' : 'rgba(32,18,58,0.38)'; g.lineWidth = 0.22; g.lineCap = 'round'; g.lineJoin = 'round';
      g.beginPath();
      const off = this.reducedMotion ? 0 : (t * C.WIND) % 3;
      for (let k = -L; k < L; k += 3) {
        const cx = ln.x + dx * (k + off), cy = ln.y + dy * (k + off);
        if (cx < view.x0 - 2 || cx > view.x1 + 2 || cy < view.y0 - 2 || cy > view.y1 + 2) continue;
        for (const o of [-1, 1]) {
          const bx = cx + nx * o * 0.9, by = cy + ny * o * 0.9;
          g.moveTo(bx - dx * 0.5 + nx * 0.45, by - dy * 0.5 + ny * 0.45); g.lineTo(bx, by); g.lineTo(bx - dx * 0.5 - nx * 0.45, by - dy * 0.5 - ny * 0.45);
        }
      }
      g.stroke();
    }
  }
  drawGold(g, world, x0, y0, x1, y1) {
    const G = world.gold, w = world.w, t = this.t;
    g.lineWidth = 0.1; g.strokeStyle = '#7a4a00';
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      if (!G[y * w + x]) continue;
      const cx = x + 0.5, cy = y + 0.5 + Math.sin(t * 2 + x * 0.7 + y) * 0.06;
      g.fillStyle = '#a66a00'; g.beginPath(); g.ellipse(cx, cy + 0.12, 0.36, 0.26, 0, 0, TAU); g.fill();
      g.fillStyle = '#ffc83d'; g.beginPath(); g.ellipse(cx, cy, 0.36, 0.26, 0, 0, TAU); g.fill(); g.stroke();
      g.fillStyle = '#fff3c4'; g.beginPath(); g.ellipse(cx - 0.1, cy - 0.06, 0.12, 0.07, -0.4, 0, TAU); g.fill();
      if (((x * 7 + y * 13) % 9) === 0) { g.globalAlpha = 0.5 + 0.5 * Math.sin(t * 5 + x); g.fillStyle = '#fff'; SkinArt.star(g, cx + 0.28, cy - 0.22, 0.2, 0.07, 4); g.globalAlpha = 1; }
    }
  }
  // night maps: darkness with a pool of light around you; other heads glow so you can spot them
  drawNight(g, world, focus, view) {
    const fx = focus ? (focus.rx ?? focus.x) : this.cam.x, fy = focus ? (focus.ry ?? focus.y) : this.cam.y, R = 11;
    const gr = g.createRadialGradient(fx, fy, R * 0.35, fx, fy, R);
    gr.addColorStop(0, 'rgba(8,4,28,0)'); gr.addColorStop(0.6, 'rgba(8,4,28,0.45)'); gr.addColorStop(1, 'rgba(8,4,28,0.9)');
    g.fillStyle = gr; g.fillRect(view.x0, view.y0, view.x1 - view.x0, view.y1 - view.y0);
    for (const p of world.players) {
      if (!p || !p.alive || p === focus) continue;
      const x = p.rx ?? p.x, y = p.ry ?? p.y;
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1 || dist2(x, y, fx, fy) < R * R * 0.3) continue;
      const hg = g.createRadialGradient(x, y, 0, x, y, 2.4); hg.addColorStop(0, rgba(p.color, 0.9)); hg.addColorStop(0.3, rgba(p.color, 0.45)); hg.addColorStop(1, rgba(p.color, 0));
      g.fillStyle = hg; g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(x, y, 0.32, 0, TAU); g.fill();
    }
  }
  factionPath(f, world) {
    const fa = world.factions[f];
    if (!fa || fa.count <= 0 || fa.maxX < 0) { this.paths.delete(f); return; }
    const own = world.owner;
    const loops = Contour.blob(own, world.w, f, fa.minX, fa.minY, fa.maxX, fa.maxY), path = new Path2D();
    for (let l of loops) {
      l = Contour.smooth(l, 1.6); // stair steps become straight runs, corners round curves
      path.moveTo(l[0], l[1]);
      for (let i = 2; i < l.length; i += 2) path.lineTo(l[i], l[i + 1]);
      path.closePath();
    }
    this.paths.set(f, path);
  }

  onEvents(events, world, meId, audio) {
    const me = world.players[meId - 1];
    for (const e of events) {
      switch (e.type) {
        case 'capture': {
          const p = world.players[e.pid - 1]; if (!p) break;
          const pct = e.n / world.claimable * 100;
          if (e.pid === meId && e.small) { // nipping a few cells off an edge: a quiet sparkle, no fanfare
            this.fx.burst(p.x, p.y, shade(p.color, 0.3), 5, 3, 'square', 0.14, 0.4);
            if (audio) audio.nibble();
          } else if (e.pid === meId) {
            this.fx.popup(e.x, e.y, '+' + pct.toFixed(pct < 1 ? 2 : 1) + '%', '#fff', pct > 2);
            if (e.combo > 1) this.fx.popup(e.x, e.y + 1.4, 'x' + e.combo + ' combo', '#ffc83d', true);
            this.cam.shake = Math.min(1, this.cam.shake + clamp(pct / 6, 0.08, 0.5));
            this.fx.burst(p.x, p.y, shade(p.color, 0.3), 14 + Math.min(40, e.n / 20), 7, 'square', 0.22, 0.7);
            if (audio) audio.capture(pct, e.combo);
          } else if (me && dist2(e.x, e.y, me.x, me.y) < 900) {
            this.fx.burst(p.x, p.y, shade(p.color, 0.3), 8, 5, 'square', 0.18, 0.5);
          }
          break;
        }
        case 'island': {
          if (me && me.alive && e.fid === me.fid) this.fx.popup(me.x, me.y - 1.6, 'Cut off: -' + (e.n / world.claimable * 100).toFixed(1) + '%', '#ff8a9a', true);
          break;
        }
        case 'gold': {
          if (e.pid === meId) {
            this.fx.popup(e.x, e.y - 1.2, '+' + e.n + ' gold', '#ffc83d', e.n >= 5);
            this.fx.burst(e.x, e.y, '#ffc83d', 10 + Math.min(30, e.n * 2), 6, 'star', 0.2, 0.8);
            if (audio && audio.coin) audio.coin();
          }
          break;
        }
        case 'death': {
          const p = world.players[e.pid - 1];
          const near = !me || dist2(e.x, e.y, me.x, me.y) < 1600;
          if (near) this.deathFx(e.x, e.y, e.color, p ? p.deathFx : 'pop');
          if (e.pid === meId) { this.cam.shake = 1; this.flash = 0.5; this.flashColor = '#ff5a6e'; if (audio) audio.death(); }
          else if (e.by === meId) { this.fx.popup(e.x, e.y - 1, 'Cut!', '#ff5fa2', true); this.cam.shake = Math.min(1, this.cam.shake + 0.4); if (audio) audio.kill(); }
          else if (near && audio) audio.distantPop(me ? clamp((e.x - me.x) / 25, -1, 1) : 0);
          break;
        }
        case 'powerup': {
          const col = POWERUPS[e.kind].color;
          this.fx.burst(e.x, e.y, col, 18, 6, 'star', 0.22, 0.7);
          if (e.pid === meId) { this.fx.popup(e.x, e.y - 1.2, POWERUPS[e.kind].name, col, true); if (audio) audio.powerup(); }
          break;
        }
        case 'ability': {
          const p = world.players[e.pid - 1]; if (!p) break;
          if (e.id === 'pulse') for (let k = 0; k < 3; k++) this.fx.add({ x: e.x, y: e.y, type: 'ring', size: 7 + k * 2, life: 0.6 + k * 0.1, max: 0.6 + k * 0.1, color: '#b6f0ff', drag: 0 });
          else if (e.id === 'bomb') this.fx.burst(e.x, e.y, p.color, 30, 9, 'dot', 0.35, 0.6);
          else if (e.id === 'shield') this.fx.add({ x: e.x, y: e.y, type: 'ring', size: 2, life: 0.5, max: 0.5, color: '#7ad7ff', drag: 0 });
          if (e.pid === meId && audio) audio.ability(e.id);
          break;
        }
        case 'zap': this.zaps = (this.zaps || []).concat([{ x: e.x, y: e.y, tx: e.tx, ty: e.ty, life: 0.45 }]); if (audio && (e.pid === meId || e.to === meId)) audio.zap(); break;
        case 'block': this.fx.add({ x: e.x, y: e.y, type: 'ring', size: 1.5, life: 0.4, max: 0.4, color: '#7ad7ff', drag: 0 }); break;
        case 'fizzle': this.fx.burst(e.x, e.y, '#c08cff', 6, 3); break;
      }
    }
  }
  deathFx(x, y, color, kind) {
    const f = this.fx;
    switch (kind) {
      case 'confetti': for (let i = 0; i < 40; i++) f.add({ x, y, vx: (Math.random() - 0.5) * 16, vy: -Math.random() * 12, g: 18, drag: 1, color: PALETTE[i % 16], type: 'square', size: 0.18, life: 1.4, max: 1.4, vr: 10 }); break;
      case 'shatter': f.burst(x, y, color, 26, 11, 'shard', 0.35, 1); f.burst(x, y, '#ffffff', 10, 6, 'shard', 0.2, 0.6); break;
      case 'vortex': for (let i = 0; i < 36; i++) { const a = i / 36 * TAU; f.add({ x: x + Math.cos(a) * 3, y: y + Math.sin(a) * 3, vx: -Math.sin(a) * 9 - Math.cos(a) * 5, vy: Math.cos(a) * 9 - Math.sin(a) * 5, color: i % 2 ? color : '#c26cff', size: 0.22, life: 0.8, max: 0.8, drag: 2 }); } break;
      case 'fireworks': for (let k = 0; k < 3; k++) { const ox = x + (Math.random() - 0.5) * 6, oy = y + (Math.random() - 0.5) * 6; f.burst(ox, oy, PALETTE[(Math.random() * 16) | 0], 22, 10, 'star', 0.2, 1.1); } break;
      default: f.burst(x, y, color, 22, 9, 'dot', 0.4, 0.8); f.add({ x, y, type: 'ring', size: 3, life: 0.5, max: 0.5, color: '#fff', drag: 0 });
    }
  }

  draw(world, focus, dt, opts = {}) {
    this.t += dt;
    const g = this.g, m = world.map, th = m.theme, cam = this.cam;
    if (world.dirty.size) { for (const f of world.dirty) this.factionPath(f, world); world.dirty.clear(); }
    this.fx.step(dt);
    // camera
    let tx = m.cx, ty = m.cy, zoomK = opts.attract ? 0.62 : 1;
    if (focus) {
      tx = focus.rx ?? focus.x; ty = focus.ry ?? focus.y;
      const lead = 1.6; tx += Math.cos(focus.angle) * lead; ty += Math.sin(focus.angle) * lead;
      const f = world.factions[focus.fid];
      if (f) zoomK *= 1 - Math.min(0.22, Math.sqrt(f.count / world.claimable) * 0.32);
      if (focus.fx && (focus.fx.surge > 0 || focus.fx.dash > 0 || focus.fx.boost > 0)) zoomK *= 0.93;
    }
    if (opts.attract) { tx = m.cx + Math.cos(this.t * 0.05) * m.side * 0.18; ty = m.cy + Math.sin(this.t * 0.07) * m.side * 0.14; }
    const follow = 1 - Math.exp(-(opts.attract ? 0.6 : 9) * dt);
    cam.x += (tx - cam.x) * follow; cam.y += (ty - cam.y) * follow;
    const zTarget = this.baseZ * zoomK;
    cam.z += (zTarget - cam.z) * (1 - Math.exp(-3 * dt));
    cam.shake = Math.max(0, cam.shake - dt * 2.2);
    const sh = this.reducedMotion ? 0 : cam.shake * cam.shake * 0.5;
    const sx = (Math.random() - 0.5) * sh, sy = (Math.random() - 0.5) * sh;
    const z = cam.z, dpr = this.dpr, vw = this.vw, vh = this.vh;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = th.void; g.fillRect(0, 0, vw, vh);
    this.drawVoidDecor(g, th, vw, vh);
    // world transform
    const ox = vw / 2 - (cam.x + sx) * z, oy = vh / 2 - (cam.y + sy) * z;
    g.setTransform(dpr * z, 0, 0, dpr * z, dpr * ox, dpr * oy);
    const view = { x0: (0 - ox) / z - 2, y0: (0 - oy) / z - 2, x1: (vw - ox) / z + 2, y1: (vh - oy) / z + 2 };
    this.drawFloor(g, world, view, z);
    this.drawHazards(g, world, view);
    this.drawTerritories(g, world, z);
    this.drawStorm(g, world, view);
    this.drawPowerups(g, world, view);
    this.drawTrails(g, world, view, dt);
    this.drawHeads(g, world, view, focus, opts);
    this.fx.draw(g, z);
    if (this.zaps) {
      for (const zp of this.zaps) { zp.life -= dt; this.bolt(g, zp.x, zp.y, zp.tx, zp.ty, zp.life / 0.45); }
      this.zaps = this.zaps.filter(zp => zp.life > 0);
    }
    if (m.night && !opts.attract) this.drawNight(g, world, focus, view);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.drawAmbient(g, th, vw, vh, dt);
    if (this.flash > 0) { this.flash -= dt; g.fillStyle = rgba(this.flashColor, Math.max(0, this.flash) * 0.5); g.fillRect(0, 0, vw, vh); }
    if (opts.offscreen && focus) this.drawPointers(g, world, focus, ox, oy, z);
    this.view = { ox, oy, z };
  }

  drawVoidDecor(g, th, vw, vh) {
    const gr = g.createRadialGradient(vw / 2, vh / 2, Math.min(vw, vh) * 0.2, vw / 2, vh / 2, Math.max(vw, vh) * 0.8);
    gr.addColorStop(0, 'rgba(255,255,255,0.06)'); gr.addColorStop(1, 'rgba(10,0,30,0.25)');
    g.fillStyle = gr; g.fillRect(0, 0, vw, vh);
    // drifting dot lattice gives the void some depth
    const s = 46, ox = (-this.cam.x * this.cam.z * 0.35) % s, oy = (-this.cam.y * this.cam.z * 0.35) % s;
    g.fillStyle = th.dark ? 'rgba(255,255,255,0.05)' : 'rgba(255,255,255,0.12)';
    for (let y = oy - s; y < vh + s; y += s) for (let x = ox - s; x < vw + s; x += s) g.fillRect(x, y, 3, 3);
  }

  drawHazards(g, world, view) {
    const m = world.map, t = this.t;
    for (const pd of m.pads) {
      if (pd.x < view.x0 || pd.x > view.x1 || pd.y < view.y0 || pd.y > view.y1) continue;
      g.fillStyle = m.theme.boost; g.globalAlpha = 0.9;
      g.beginPath(); g.arc(pd.x, pd.y, 1.55, 0, TAU); g.fill();
      g.globalAlpha = 1; g.lineWidth = 0.16; g.strokeStyle = '#20123a'; g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.22; g.lineCap = 'round'; g.lineJoin = 'round';
      for (let k = 0; k < 2; k++) {
        const o = ((t * 1.8 + k * 0.5) % 1) * 1.1 - 0.55;
        g.globalAlpha = 1 - Math.abs(o) * 1.4;
        g.beginPath(); g.moveTo(pd.x - 0.55, pd.y + o + 0.35); g.lineTo(pd.x, pd.y + o - 0.25); g.lineTo(pd.x + 0.55, pd.y + o + 0.35); g.stroke();
      }
      g.globalAlpha = 1;
    }
    for (const pt of m.portals) {
      for (const [x, y] of [[pt.ax, pt.ay], [pt.bx, pt.by]]) {
        if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
        g.fillStyle = '#20123a'; g.beginPath(); g.arc(x, y, 1.35, 0, TAU); g.fill();
        for (let k = 0; k < 3; k++) {
          g.strokeStyle = pt.color; g.globalAlpha = 0.9 - k * 0.25; g.lineWidth = 0.22;
          g.beginPath(); g.arc(x, y, 0.5 + k * 0.32, t * (2 + k) + k, t * (2 + k) + k + 4.2); g.stroke();
        }
        g.globalAlpha = 1;
      }
    }
    for (const hl of m.holes) {
      if (hl.x < view.x0 - 12 || hl.x > view.x1 + 12 || hl.y < view.y0 - 12 || hl.y > view.y1 + 12) continue;
      const gr = g.createRadialGradient(hl.x, hl.y, 0, hl.x, hl.y, hl.pull);
      gr.addColorStop(0, 'rgba(10,0,30,0.85)'); gr.addColorStop(0.18, 'rgba(60,20,120,0.45)'); gr.addColorStop(0.5, 'rgba(120,60,220,0.12)'); gr.addColorStop(1, 'rgba(120,60,220,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(hl.x, hl.y, hl.pull, 0, TAU); g.fill();
      g.lineWidth = 0.14;
      for (let k = 0; k < 7; k++) {
        const r = hl.core + 0.5 + ((k * 1.3 + t * 1.6) % 9);
        g.strokeStyle = `rgba(200,160,255,${0.45 * (1 - r / 11)})`;
        g.beginPath(); g.arc(hl.x, hl.y, r, -t * 1.5 + k, -t * 1.5 + k + 1.4); g.stroke();
      }
      g.fillStyle = '#05000f'; g.beginPath(); g.arc(hl.x, hl.y, hl.core + 0.1, 0, TAU); g.fill();
      g.strokeStyle = '#c08cff'; g.lineWidth = 0.18; g.stroke();
    }
  }

  drawTerritories(g, world, z) {
    const depth = 0.42, F = this.floorPaths;
    g.save();
    if (F.clip) g.clip(F.clip, 'evenodd');
    g.save(); g.translate(0, depth);
    for (const [f, path] of this.paths) {
      const fa = world.factions[f]; if (!fa) continue;
      g.fillStyle = shade(fa.color, -0.42); g.fill(path);
    }
    g.restore();
    for (const [f, path] of this.paths) {
      const fa = world.factions[f]; if (!fa) continue;
      g.fillStyle = fa.color; g.fill(path);
      const s = SKIN[fa.skin];
      if (s && this.quality !== 'low') {
        const tile = SkinArt.tile(s);
        const pat = g.createPattern(tile, 'repeat');
        const turf = s.sig && SkinArt.TURF[s.sig.turf];
        if (pat && pat.setTransform) {
          const dx = turf && !this.reducedMotion ? (this.t * turf.drift[0]) % 4 : 0, dy = turf && !this.reducedMotion ? (this.t * turf.drift[1]) % 4 : 0;
          pat.setTransform(new DOMMatrix([4 / 48, 0, 0, 4 / 48, dx, dy]));
          g.fillStyle = pat;
          if (turf && turf.pulse && !this.reducedMotion) g.globalAlpha = 0.55 + 0.45 * Math.sin(this.t * 2.4);
          g.fill(path); g.globalAlpha = 1;
        }
      }
      g.lineWidth = Math.max(0.09, 1.6 / z); g.strokeStyle = s && s.sig ? shade(s.b, -0.2) : shade(fa.color, -0.55); g.stroke(path);
    }
    g.restore();
  }

  drawStorm(g, world, view) {
    const z = world.zone; if (!z) return;
    g.save();
    g.beginPath(); g.rect(view.x0 - 5, view.y0 - 5, view.x1 - view.x0 + 10, view.y1 - view.y0 + 10);
    g.arc(z.cx, z.cy, z.r, 0, TAU, true);
    g.fillStyle = 'rgba(70,10,60,0.42)'; g.fill('evenodd');
    g.restore();
    g.lineWidth = 0.35; g.strokeStyle = '#ff5fa2'; g.setLineDash([1.2, 0.8]); g.lineDashOffset = -this.t * 2;
    g.beginPath(); g.arc(z.cx, z.cy, z.r, 0, TAU); g.stroke(); g.setLineDash([]);
  }

  drawPowerups(g, world, view) {
    for (const u of world.powerups) {
      if (u.x < view.x0 || u.x > view.x1 || u.y < view.y0 || u.y > view.y1) continue;
      const bob = Math.sin(this.t * 3 + u.id) * 0.18, col = POWERUPS[u.type].color;
      g.fillStyle = 'rgba(20,10,38,0.22)'; g.beginPath(); g.ellipse(u.x, u.y + 0.55, 0.7, 0.3, 0, 0, TAU); g.fill();
      const y = u.y - 0.25 + bob;
      g.fillStyle = col; g.beginPath(); g.arc(u.x, y, 0.78, 0, TAU); g.fill();
      g.lineWidth = 0.14; g.strokeStyle = '#20123a'; g.stroke();
      this.glyph(g, u.type, u.x, y, 0.5);
    }
  }
  glyph(g, type, x, y, s) {
    g.fillStyle = '#20123a'; g.strokeStyle = '#20123a'; g.lineWidth = s * 0.22; g.lineJoin = 'round'; g.lineCap = 'round';
    g.beginPath();
    switch (type) {
      case 'surge': case 'zap': g.moveTo(x + s * 0.15, y - s); g.lineTo(x - s * 0.5, y + s * 0.1); g.lineTo(x, y + s * 0.1); g.lineTo(x - s * 0.15, y + s); g.lineTo(x + s * 0.5, y - s * 0.15); g.lineTo(x, y - s * 0.15); g.closePath(); g.fill(); if (type === 'zap') { g.beginPath(); g.arc(x, y, s * 1.05, 0, TAU); g.stroke(); } break;
      case 'aegis': g.moveTo(x, y - s * 0.9); g.lineTo(x + s * 0.75, y - s * 0.55); g.quadraticCurveTo(x + s * 0.7, y + s * 0.6, x, y + s * 0.95); g.quadraticCurveTo(x - s * 0.7, y + s * 0.6, x - s * 0.75, y - s * 0.55); g.closePath(); g.fill(); break;
      case 'bomb': for (let k = 0; k < 8; k++) { const a = k / 8 * TAU, r = k % 2 ? s * 0.5 : s * 0.9; g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } g.closePath(); g.fill(); break;
      case 'frost': for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI; g.moveTo(x + Math.cos(a) * s * 0.85, y + Math.sin(a) * s * 0.85); g.lineTo(x - Math.cos(a) * s * 0.85, y - Math.sin(a) * s * 0.85); } g.stroke(); break;
      case 'star': SkinArt.star(g, x, y, s * 0.95, s * 0.42, 5); break;
    }
  }

  drawTrails(g, world, view, dt) {
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const p of world.players) {
      if (!p || !p.alive || !p.outside) continue;
      const tp = p.trailPts; if (tp.length < 2) continue;
      const hx = p.rx ?? p.x, hy = p.ry ?? p.y;
      const build = () => {
        g.beginPath(); let pen = false;
        for (let i = 0; i < tp.length; i += 2) {
          const x = tp[i], y = tp[i + 1];
          if (x !== x) { pen = false; continue; }
          if (!pen) { g.moveTo(x, y); pen = true; } else g.lineTo(x, y);
        }
        if (pen) g.lineTo(hx, hy);
      };
      const col = p.color, L = (TRAIL[p.trailFx] || {}).line;
      build();
      g.lineWidth = C.TRAIL_W; g.strokeStyle = rgba(shade(col, -0.5), 0.55);
      g.save(); g.translate(0, 0.16); g.stroke(); g.restore();
      const baseA = p.fx.aegis > 0 ? 0.55 + 0.25 * Math.sin(this.t * 14) : 0.92;
      if (L) this.sigLine(g, p, L, baseA);
      else {
        g.strokeStyle = p.trailFx === 'rainbow' ? hslHex(this.t * 140, 90, 62) : shade(col, 0.28);
        g.globalAlpha = baseA;
        g.stroke();
      }
      g.globalAlpha = 1;
      if (p.fx.aegis > 0) { g.lineWidth = 0.18; g.strokeStyle = '#ffffff'; g.setLineDash([0.4, 0.5]); g.stroke(); g.setLineDash([]); }
      if (p.trailFx && p.trailFx !== 'none' && this.quality !== 'low' && hx > view.x0 && hx < view.x1 && hy > view.y0 && hy < view.y1) this.trailParticles(p, hx, hy, dt);
    }
  }
  // signature trail lines: the path is already built on g
  sigLine(g, p, L, a) {
    const t = this.t, W = C.TRAIL_W;
    if (L.glow && this.quality === 'high') { g.save(); g.shadowColor = L.glow; g.shadowBlur = 12; g.globalAlpha = a; g.strokeStyle = L.glow; g.lineWidth = W * 0.9; g.stroke(); g.restore(); }
    if (L.edge) { g.globalAlpha = a; g.strokeStyle = L.edge; g.lineWidth = W; g.stroke(); }
    if (L.split) {
      g.save(); g.globalAlpha = a * 0.8; g.lineWidth = W * 0.55;
      const j = 0.12 + 0.08 * Math.sin(t * 23);
      g.translate(-j, 0); g.strokeStyle = L.split[0]; g.stroke(); g.translate(2 * j, 0); g.strokeStyle = L.split[1]; g.stroke(); g.restore();
    }
    g.globalAlpha = L.ghost ? a * (0.55 + 0.25 * Math.sin(t * 5)) : a;
    g.strokeStyle = L.hue ? hslHex(150 + Math.sin(t * 1.5) * 70, 90, 66) : L.color;
    g.lineWidth = L.edge ? W * 0.62 : W * 0.78;
    if (L.dash) { g.setLineDash(L.dash); g.lineDashOffset = -t * 3; }
    g.stroke();
    if (L.dash2) { g.strokeStyle = L.dash2; g.lineDashOffset = -t * 3 - L.dash[0]; g.stroke(); }
    if (L.dash) g.setLineDash([]);
  }
  trailParticles(p, x, y, dt) {
    p._tfx = (p._tfx || 0) + dt;
    const every = 0.035;
    while (p._tfx > every) {
      p._tfx -= every;
      const j = () => (Math.random() - 0.5) * 0.6;
      switch (p.trailFx) {
        case 'sparkle': this.fx.add({ x: x + j(), y: y + j(), type: 'star', color: '#fff6b0', size: 0.16, life: 0.5, max: 0.5 }); break;
        case 'bubbles': this.fx.add({ x: x + j(), y: y + j(), type: 'ring', color: '#bfefff', size: 0.25, life: 0.6, max: 0.6, vy: -0.6, drag: 0 }); break;
        case 'pixels': this.fx.add({ x: x + j(), y: y + j(), type: 'square', color: Math.random() < 0.5 ? p.color : '#fff', size: 0.13, life: 0.5, max: 0.5, vr: 0 }); break;
        case 'embers': this.fx.add({ x: x + j(), y: y + j(), color: Math.random() < 0.5 ? '#ff7a2f' : '#ffc83d', size: 0.17, life: 0.6, max: 0.6, vy: -1.6, drag: 0.5 }); break;
        case 'hearts': if (Math.random() < 0.4) this.fx.add({ x: x + j(), y: y + j(), type: 'heart', color: '#ff5fa2', size: 0.2, life: 0.7, max: 0.7, vy: -0.8 }); break;
        case 'notes': if (Math.random() < 0.3) this.fx.add({ x: x + j(), y: y + j(), type: 'note', color: '#20123a', size: 0.3, life: 0.8, max: 0.8, vy: -1, vx: j() }); break;
        case 'petals': if (Math.random() < 0.5) this.fx.add({ x: x + j(), y: y + j(), type: 'heart', color: '#ffc2d8', size: 0.13, life: 0.9, max: 0.9, vx: j() * 2, vy: 0.4, vr: 3 }); break;
        case 'zap': if (Math.random() < 0.5) { const a = Math.random() * TAU; this.fx.add({ x: x + Math.cos(a) * 0.6, y: y + Math.sin(a) * 0.6, color: '#c08cff', size: 0.12, life: 0.25, max: 0.25 }); } break;
        case 'stars': this.fx.add({ x: x + j() * 1.4, y: y + j() * 1.4, type: 'star', color: hslHex(this.t * 200, 80, 75), size: 0.14, life: 0.6, max: 0.6 }); break;
        case 'rainbow': this.fx.add({ x: x + j(), y: y + j(), color: hslHex(this.t * 300, 90, 65), size: 0.2, life: 0.45, max: 0.45 }); break;
        // signature trails
        case 't-comet': { const bx = -Math.cos(p.angle), by = -Math.sin(p.angle); this.fx.add({ x: x + j() * 0.5, y: y + j() * 0.5, vx: bx * 5 + j() * 2, vy: by * 5 + j() * 2, color: Math.random() < 0.5 ? '#ffd27a' : '#ff8a2b', size: 0.16, life: 0.35, max: 0.35, drag: 3 }); if (Math.random() < 0.2) this.fx.add({ x: x + j() * 2, y: y + j() * 2, type: 'star', color: '#ffffff', size: 0.1, life: 0.6, max: 0.6 }); break; }
        case 't-regal': if (Math.random() < 0.6) this.fx.add({ x: x + j(), y: y + j(), type: Math.random() < 0.3 ? 'star' : 'square', color: Math.random() < 0.7 ? '#ffd84d' : '#ff5fa2', size: 0.11, life: 0.9, max: 0.9, vy: 0.5, vr: 6, drag: 0.5 }); break;
        case 't-glitch': if (Math.random() < 0.7) this.fx.add({ x: x + j() * 1.6, y: y + j() * 1.6, type: 'square', color: ['#ff2f6d', '#2be0ff', '#ffffff'][Math.random() * 3 | 0], size: 0.05 + Math.random() * 0.14, life: 0.22, max: 0.22, vr: 0 }); break;
        case 't-tide': if (Math.random() < 0.5) this.fx.add({ x: x + j(), y: y + j(), type: Math.random() < 0.6 ? 'ring' : 'dot', color: '#e9fbff', size: 0.14 + Math.random() * 0.12, life: 0.8, max: 0.8, vy: -0.7, vx: j(), drag: 0.6 }); break;
        case 't-inferno': this.fx.add({ x: x + j(), y: y + j(), color: Math.random() < 0.5 ? '#ffb12b' : '#ff3b1f', size: 0.22, life: 0.5, max: 0.5, vy: -2.2, vx: j(), drag: 0.8 }); if (Math.random() < 0.15) this.fx.add({ x: x + j(), y: y - 0.4, type: 'puff', color: 'rgba(60,30,30,0.5)', size: 0.3, life: 1, max: 1, vy: -1 }); break;
        case 't-phantom': if (Math.random() < 0.5) this.fx.add({ x: x + j(), y: y + j(), type: 'puff', color: Math.random() < 0.5 ? '#7a4dff' : '#2a1a4a', size: 0.25, life: 0.9, max: 0.9, vx: j(), vy: j(), drag: 1 }); break;
        case 't-cogs': if (Math.random() < 0.25) this.fx.add({ x: x + j(), y: y + j(), type: 'gear', color: Math.random() < 0.5 ? '#e8c27a' : '#a8acb8', size: 0.22, life: 0.8, max: 0.8, vr: 5, vy: 0.6 }); break;
        case 't-aurora': this.fx.add({ x: x + j() * 1.2, y: y + j() * 1.2, color: hslHex(140 + Math.random() * 160, 90, 70), size: 0.14, life: 0.7, max: 0.7, vy: -0.9, drag: 0.4 }); break;
        case 't-blade': if (Math.random() < 0.3) { const a = p.angle + Math.PI / 2 + (Math.random() - 0.5); this.fx.add({ x: x + Math.cos(a) * 0.7, y: y + Math.sin(a) * 0.7, type: 'shard', color: Math.random() < 0.5 ? '#20123a' : '#e0262b', size: 0.14, life: 0.4, max: 0.4, rot: a, vr: 0 }); } break;
        case 't-confetti': this.fx.add({ x: x + j(), y: y + j(), type: 'square', color: ['#ffe14d', '#2be0ff', '#3ddc97', '#ffffff', '#5b5ff5', '#ff5fa2'][Math.random() * 6 | 0], size: 0.09, life: 0.9, max: 0.9, vx: j() * 3, vy: -1.5, g: 3, vr: 9, drag: 0.4 }); break;
      }
    }
  }

  drawHeads(g, world, view, focus, opts) {
    const rk = world._rank || [];
    const leader = rk.length && rk[0].pid ? rk[0].pid : 0;
    const t = this.t;
    for (const p of world.players) {
      if (!p || !p.alive) continue;
      const x = p.rx ?? p.x, y = p.ry ?? p.y;
      if (x < view.x0 || x > view.x1 || y < view.y0 || y > view.y1) continue;
      const r = 0.86;
      if (p.fx.dash > 0 || p.fx.surge > 0 || p.fx.boost > 0) {
        g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.12;
        for (let k = -1; k <= 1; k++) { const a = p.angle + Math.PI, ox = -Math.sin(p.angle) * k * 0.45, oy = Math.cos(p.angle) * k * 0.45; g.beginPath(); g.moveTo(x + Math.cos(a) * 1.1 + ox, y + Math.sin(a) * 1.1 + oy); g.lineTo(x + Math.cos(a) * (1.9 + Math.random()) + ox, y + Math.sin(a) * (1.9 + Math.random()) + oy); g.stroke(); }
      }
      SkinArt.drawHead(g, SKIN[p.skin] || SKIN['c-0'], x, y, r, p.angle, t, 1 / this.cam.z);
      if (p.fx.frost > 0) { g.fillStyle = 'rgba(180,240,255,0.45)'; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); }
      if (p.fx.aegis > 0) {
        g.strokeStyle = 'rgba(122,215,255,0.9)'; g.lineWidth = 0.14;
        g.beginPath(); g.arc(x, y, r + 0.38 + Math.sin(t * 10) * 0.05, 0, TAU); g.stroke();
        g.fillStyle = 'rgba(122,215,255,0.16)'; g.fill();
      }
      if (p.fx.star > 0) { g.fillStyle = '#ffe066'; SkinArt.star(g, x + Math.cos(t * 4) * 1.3, y + Math.sin(t * 4) * 1.3, 0.28, 0.12, 5); }
      if (p.stormT > 0) { g.strokeStyle = `rgba(255,95,162,${0.5 + 0.5 * Math.sin(t * 20)})`; g.lineWidth = 0.2; g.beginPath(); g.arc(x, y, r + 0.2, 0, TAU); g.stroke(); }
      // name tag
      if (!opts.attract || p.human) {
        const me = focus && p.pid === focus.pid;
        const label = p.name;
        g.font = `900 ${me ? 0.78 : 0.68}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
        const ly = y - r - 0.55;
        g.lineJoin = 'round'; g.lineWidth = 0.22; g.strokeStyle = '#20123a'; g.strokeText(label, x, ly);
        g.fillStyle = me ? '#ffc83d' : '#ffffff'; g.fillText(label, x, ly);
        const wdt = g.measureText(label).width;
        let bx = x - wdt / 2 - 0.55;
        if (p.pid === leader && !world.mode.teams) { this.crown(g, x, ly - 0.95, 0.5); }
        if (p.nemesis) { g.fillStyle = '#ff5fa2'; g.beginPath(); g.arc(bx, ly - 0.24, 0.3, 0, TAU); g.fill(); g.lineWidth = 0.08; g.strokeStyle = '#20123a'; g.stroke(); g.fillStyle = '#20123a'; g.font = `900 0.42px ${FONT}`; g.fillText('!', bx, ly - 0.08); }
      }
      const em = opts.emotes && opts.emotes.get(p.pid);
      if (em) this.emoteBubble(g, x, y - r - 2.2, em.text, Math.min(1, em.t * 3, (2.4 - em.t) * 8));
    }
  }
  emoteBubble(g, x, y, text, a) {
    const k = 0.6 + 0.4 * a;
    g.save(); g.globalAlpha = clamp(a, 0, 1); g.translate(x, y); g.scale(k, k);
    g.font = `900 0.8px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const wdt = Math.max(1.6, g.measureText(text).width + 1.1), hgt = 1.45;
    g.fillStyle = '#20123a'; g.beginPath(); g.roundRect(-wdt / 2 + 0.12, -hgt / 2 + 0.16, wdt, hgt, 0.6); g.fill();
    g.fillStyle = '#ffffff'; g.strokeStyle = '#20123a'; g.lineWidth = 0.12;
    g.beginPath(); g.roundRect(-wdt / 2, -hgt / 2, wdt, hgt, 0.6); g.moveTo(-0.3, hgt / 2); g.lineTo(0, hgt / 2 + 0.5); g.lineTo(0.3, hgt / 2); g.fill(); g.stroke();
    g.fillStyle = '#20123a'; g.fillText(text, 0, 0.04);
    g.restore();
  }
  crown(g, x, y, s) {
    g.fillStyle = '#ffc83d'; g.strokeStyle = '#20123a'; g.lineWidth = s * 0.16; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x - s, y + s * 0.5); g.lineTo(x - s, y - s * 0.3); g.lineTo(x - s * 0.5, y + s * 0.1); g.lineTo(x, y - s * 0.55); g.lineTo(x + s * 0.5, y + s * 0.1); g.lineTo(x + s, y - s * 0.3); g.lineTo(x + s, y + s * 0.5); g.closePath(); g.fill(); g.stroke();
  }
  bolt(g, x, y, tx, ty, a) {
    g.strokeStyle = `rgba(220,190,255,${a})`; g.lineWidth = 0.32; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(x, y);
    const n = 9;
    for (let i = 1; i < n; i++) { const t = i / n; g.lineTo(lerp(x, tx, t) + (Math.random() - 0.5) * 1.6, lerp(y, ty, t) + (Math.random() - 0.5) * 1.6); }
    g.lineTo(tx, ty); g.stroke();
    g.strokeStyle = `rgba(255,255,255,${a})`; g.lineWidth = 0.12; g.stroke();
  }
  drawPointers(g, world, focus, ox, oy, z) {
    // arrows at the screen edge toward rivals that are chasing our exposed trail
    if (!focus.outside) return;
    for (const p of world.players) {
      if (!p || !p.alive || p.fid === focus.fid) continue;
      const x = (p.rx ?? p.x) * z + ox, y = (p.ry ?? p.y) * z + oy;
      if (x > 0 && y > 0 && x < this.vw && y < this.vh) continue;
      const d = Math.sqrt(dist2(p.x, p.y, focus.x, focus.y));
      if (d > 34) continue;
      const a = Math.atan2(y - this.vh / 2, x - this.vw / 2);
      const m = 26, ex = clamp(this.vw / 2 + Math.cos(a) * this.vw, m, this.vw - m), ey = clamp(this.vh / 2 + Math.sin(a) * this.vh, m + 60, this.vh - m);
      g.save(); g.translate(ex, ey); g.rotate(a);
      g.globalAlpha = clamp(1.3 - d / 34, 0.3, 1);
      g.fillStyle = p.color; g.strokeStyle = '#20123a'; g.lineWidth = 3;
      g.beginPath(); g.moveTo(12, 0); g.lineTo(-8, -10); g.lineTo(-4, 0); g.lineTo(-8, 10); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.globalAlpha = 1;
  }
  drawAmbient(g, th, vw, vh, dt) {
    if (!th.fx || this.quality === 'low' || this.reducedMotion) return;
    const A = this.ambient, target = Math.round(vw * vh / 26000);
    while (A.length < target) A.push({ x: Math.random() * vw, y: Math.random() * vh, s: Math.random(), p: Math.random() * TAU });
    const cz = this.cam.z, mx = (this.lastCamX ?? this.cam.x) - this.cam.x, my = (this.lastCamY ?? this.cam.y) - this.cam.y;
    this.lastCamX = this.cam.x; this.lastCamY = this.cam.y;
    for (const a of A) {
      a.x += mx * cz * (0.3 + a.s * 0.7); a.y += my * cz * (0.3 + a.s * 0.7);
      a.p += dt;
      switch (th.fx) {
        case 'snow': a.y += dt * (20 + a.s * 30); a.x += Math.sin(a.p) * dt * 12; g.fillStyle = 'rgba(255,255,255,0.8)'; g.beginPath(); g.arc(a.x, a.y, 1.5 + a.s * 2, 0, TAU); g.fill(); break;
        case 'embers': a.y -= dt * (18 + a.s * 30); a.x += Math.sin(a.p * 2) * dt * 10; g.fillStyle = `rgba(255,${120 + a.s * 80},40,${0.4 + 0.4 * Math.sin(a.p * 3)})`; g.fillRect(a.x, a.y, 2 + a.s * 2, 2 + a.s * 2); break;
        case 'bubbles': a.y -= dt * (14 + a.s * 22); g.strokeStyle = 'rgba(160,230,255,0.4)'; g.lineWidth = 1.2; g.beginPath(); g.arc(a.x, a.y, 2 + a.s * 4, 0, TAU); g.stroke(); break;
        case 'stars': g.fillStyle = `rgba(255,255,255,${0.25 + 0.35 * Math.sin(a.p * 2 + a.s * 9)})`; g.fillRect(a.x, a.y, 1.5 + a.s * 1.5, 1.5 + a.s * 1.5); break;
        case 'petals': a.y += dt * (16 + a.s * 18); a.x += Math.sin(a.p) * dt * 24; g.fillStyle = 'rgba(255,190,214,0.85)'; g.beginPath(); g.ellipse(a.x, a.y, 3 + a.s * 2, 1.6 + a.s, a.p, 0, TAU); g.fill(); break;
        case 'leaves': a.y += dt * (12 + a.s * 14); a.x += Math.sin(a.p * 0.7) * dt * 22; g.fillStyle = 'rgba(120,180,80,0.6)'; g.beginPath(); g.ellipse(a.x, a.y, 3.5 + a.s * 2, 1.6, a.p, 0, TAU); g.fill(); break;
        case 'dust': a.x += dt * (20 + a.s * 26); g.fillStyle = 'rgba(255,235,200,0.45)'; g.fillRect(a.x, a.y, 2, 2); break;
        case 'sprinkles': a.y += dt * (14 + a.s * 16); g.fillStyle = PALETTE[Math.floor(a.s * 16)]; g.save(); g.translate(a.x, a.y); g.rotate(a.p); g.fillRect(-3, -1, 6, 2); g.restore(); break;
      }
      if (a.y > vh + 10) a.y = -10; if (a.y < -10) a.y = vh + 10; if (a.x > vw + 10) a.x = -10; if (a.x < -10) a.x = vw + 10;
    }
  }

  // Minimap: 1px per cell, redrawn a few times a second.
  minimap(cv, world, focus) {
    const m = world.map, w = m.w, h = m.h;
    if (!this.mmData || this.mmCv !== cv || this.mmData.width !== w || this.mmData.height !== h) {
      cv.width = w; cv.height = h; this.mmCv = cv;
      this.mmCtx = cv.getContext('2d');
      this.mmData = this.mmCtx.createImageData(w, h);
      this.mmCols = null;
    }
    const cols = [];
    for (let f = 0; f < world.factions.length; f++) cols.push(f ? hexToRgb(world.factions[f].color) : null);
    const land = hexToRgb(m.theme.floorA), wall = hexToRgb(m.theme.wall), d = this.mmData.data, own = world.owner, vd = this.voidMask;
    for (let i = 0, n = w * h; i < n; i++) {
      const o = i * 4;
      if (vd && vd[i]) { d[o + 3] = 0; continue; }
      const c = own[i] ? cols[own[i]] : (m.solid[i] ? wall : land);
      d[o] = c[0]; d[o + 1] = c[1]; d[o + 2] = c[2]; d[o + 3] = world.storm && world.storm[i] ? 120 : 255;
    }
    this.mmCtx.putImageData(this.mmData, 0, 0);
    const g = this.mmCtx;
    for (const p of world.players) {
      if (!p || !p.alive) continue;
      const me = focus && p.pid === focus.pid;
      if (!me && !p.human && !p.nemesis) continue;
      g.fillStyle = me ? '#ffffff' : p.nemesis ? '#ff5fa2' : '#20123a';
      g.beginPath(); g.arc(p.rx ?? p.x, p.ry ?? p.y, me ? 3.2 : 2.4, 0, TAU); g.fill();
      if (me) { g.lineWidth = 1.4; g.strokeStyle = '#20123a'; g.stroke(); }
    }
    if (world.zone) { g.strokeStyle = '#ff5fa2'; g.lineWidth = 1.5; g.beginPath(); g.arc(world.zone.cx, world.zone.cy, world.zone.r, 0, TAU); g.stroke(); }
  }
}
