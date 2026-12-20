// ---------- map shapes, themes, hazards and the deterministic map builder (no DOM) ----------
// A map is fully described by a small "def" ({shape, theme, hazard, seed, size}); every
// client rebuilds the same grid from it, so multiplayer only ever sends the def.

const SHAPES = {
  square:   { name: 'Square',   make: () => (u, v) => Math.max(Math.abs(u), Math.abs(v)) <= 0.98 },
  circle:   { name: 'Circle',   make: () => (u, v) => u * u + v * v <= 0.96 },
  hexagon:  { name: 'Hexagon',  make: () => (u, v) => { const x = Math.abs(u), y = Math.abs(v); return y <= 0.85 && x * 0.85 + y * 0.49 <= 0.83; } },
  diamond:  { name: 'Diamond',  make: () => (u, v) => Math.abs(u) + Math.abs(v) <= 0.98 },
  ring:     { name: 'Donut',    make: () => (u, v) => { const r = u * u + v * v; return r <= 0.96 && r >= 0.13; } },
  cross:    { name: 'Cross',    make: () => (u, v) => Math.max(Math.abs(u), Math.abs(v)) <= 0.98 && (Math.abs(u) <= 0.4 || Math.abs(v) <= 0.4) },
  star:     { name: 'Star',     make: () => (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); return r <= 0.56 + 0.42 * Math.pow(0.5 + 0.5 * Math.cos(5 * a + Math.PI / 2), 1.5); } },
  heart:    { name: 'Heart',    make: () => (u, v) => { const x = u * 1.22, y = -v * 1.22 + 0.28; const q = x * x + y * y - 1; return q * q * q - x * x * y * y * y <= 0; } },
  clover:   { name: 'Clover',   make: () => (u, v) => { const c = (x, y, r) => (u - x) ** 2 + (v - y) ** 2 <= r * r; return c(0.47, 0, 0.5) || c(-0.47, 0, 0.5) || c(0, 0.47, 0.5) || c(0, -0.47, 0.5) || c(0, 0, 0.42); } },
  dumbbell: { name: 'Dumbbell', make: () => (u, v) => (u - 0.52) ** 2 + v * v <= 0.21 || (u + 0.52) ** 2 + v * v <= 0.21 || (Math.abs(u) < 0.6 && Math.abs(v) < 0.17) },
  gear:     { name: 'Gear',     make: () => (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); return r <= 0.8 + 0.16 * clamp(Math.sin(9 * a) * 3, -1, 1) && r >= 0.14; } },
  bowtie:   { name: 'Bowtie',   make: () => (u, v) => Math.max(Math.abs(u), Math.abs(v)) <= 0.98 && Math.abs(v) <= Math.abs(u) * 0.95 + 0.22 },
  crescent: { name: 'Crescent', make: () => (u, v) => u * u + v * v <= 0.96 && (u - 0.42) ** 2 + (v + 0.05) ** 2 >= 0.38 },
  islands:  { name: 'Islands',  make: (rng) => {
    const n = rng.int(5, 7), isl = [{ x: 0, y: 0, r: rng.range(0.24, 0.3) }];
    for (let i = 0; i < n; i++) { const a = (i / n) * TAU + rng.range(-0.25, 0.25), d = rng.range(0.6, 0.7); isl.push({ x: Math.cos(a) * d, y: Math.sin(a) * d, r: rng.range(0.2, 0.28) }); }
    const bridges = [];
    for (let i = 1; i <= n; i++) { bridges.push([isl[0], isl[i]]); bridges.push([isl[i], isl[1 + (i % n)]]); }
    const segD2 = (px, py, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / (dx * dx + dy * dy), 0, 1); return (px - a.x - dx * t) ** 2 + (py - a.y - dy * t) ** 2; };
    return (u, v) => isl.some(s => (u - s.x) ** 2 + (v - s.y) ** 2 <= s.r * s.r) || bridges.some(([a, b]) => segD2(u, v, a, b) <= 0.0049);
  } },
  blob:     { name: 'Blob',     make: (rng) => {
    const h = [1, 2, 3, 5].map(k => ({ k, a: rng.range(0.04, 0.1), p: rng.range(0, TAU) }));
    return (u, v) => { const r = Math.hypot(u, v), a = Math.atan2(v, u); let R = 0.78; for (const q of h) R += q.a * Math.sin(q.k * a + q.p); return r <= R; };
  } },
};
const SHAPE_ORDER = Object.keys(SHAPES);

const THEMES = {
  playmat: { name: 'Playmat',   void: '#4f7cf0', floorA: '#eef0fa', floorB: '#e5e9f7', line: 'rgba(50,60,140,0.06)', wall: '#6b77c4', wallTop: '#a7b1ec', ice: '#c9ecff', mud: '#bda07f', boost: '#ffc83d', fx: null, dark: false },
  glacier: { name: 'Glacier',   void: '#1d4f86', floorA: '#e9f7fd', floorB: '#dcf0f9', line: 'rgba(30,90,140,0.07)', wall: '#6aa5cf', wallTop: '#c4e5f7', ice: '#b5e6ff', mud: '#8fa6b8', boost: '#5ce1ff', fx: 'snow', dark: false },
  magma:   { name: 'Magma',     void: '#1c0a0f', floorA: '#3e2b31', floorB: '#36252b', line: 'rgba(255,120,60,0.07)', wall: '#5e261d', wallTop: '#9a4128', ice: '#7c5a66', mud: '#6b3b24', boost: '#ff7a2f', fx: 'embers', dark: true },
  jungle:  { name: 'Jungle',    void: '#1d5a3b', floorA: '#e4f0d3', floorB: '#d9e8c6', line: 'rgba(30,80,30,0.07)', wall: '#4b7a43', wallTop: '#7db26a', ice: '#c4ecdf', mud: '#9a7452', boost: '#f7d63c', fx: 'leaves', dark: false },
  dunes:   { name: 'Dunes',     void: '#c17a3d', floorA: '#f7e9cd', floorB: '#f1e0bf', line: 'rgba(120,70,20,0.07)', wall: '#c38f58', wallTop: '#ebbf86', ice: '#d8efe9', mud: '#b08455', boost: '#ff8f6b', fx: 'dust', dark: false },
  synth:   { name: 'Synthwave', void: '#120a2a', floorA: '#2b1e54', floorB: '#25194b', line: 'rgba(255,80,200,0.13)', wall: '#4a2a8e', wallTop: '#7f52e6', ice: '#4b5fae', mud: '#4a2b55', boost: '#ff5fa2', fx: 'stars', dark: true },
  abyss:   { name: 'Abyss',     void: '#04182a', floorA: '#133b57', floorB: '#10354f', line: 'rgba(120,220,255,0.06)', wall: '#1b5870', wallTop: '#2f8ba6', ice: '#2a6f8f', mud: '#2a4a4f', boost: '#18c9a6', fx: 'bubbles', dark: true },
  cosmos:  { name: 'Cosmos',    void: '#06061a', floorA: '#1d1e38', floorB: '#1a1b33', line: 'rgba(160,170,255,0.06)', wall: '#393b6e', wallTop: '#5c60a8', ice: '#3a4f88', mud: '#3a3050', boost: '#c26cff', fx: 'stars', dark: true },
  sakura:  { name: 'Sakura',    void: '#b9588d', floorA: '#fdf0f4', floorB: '#f9e4ec', line: 'rgba(150,50,90,0.06)', wall: '#d688ad', wallTop: '#f3bdd3', ice: '#dcecff', mud: '#c69a8f', boost: '#ff5fa2', fx: 'petals', dark: false },
  candy:   { name: 'Candy',     void: '#ff86b0', floorA: '#fff5e1', floorB: '#ffedd0', line: 'rgba(200,90,60,0.06)', wall: '#ef9f55', wallTop: '#ffd18c', ice: '#d1f3ff', mud: '#c99a74', boost: '#3ddc97', fx: 'sprinkles', dark: false },
};
const THEME_ORDER = Object.keys(THEMES);

const HAZARDS = {
  none:    { name: 'Open field' },
  pillars: { name: 'Pillars' },
  maze:    { name: 'Walls' },
  ice:     { name: 'Ice' },
  mud:     { name: 'Mud' },
  boost:   { name: 'Boost pads' },
  portals: { name: 'Portals' },
  holes:   { name: 'Black holes' },
  chaos:   { name: 'Everything' },
};
const HAZARD_ORDER = Object.keys(HAZARDS);

// Map types change the rules of an arena, on top of its shape, theme and hazard.
const MAP_TYPES = {
  standard: { name: 'Standard', blurb: 'The usual rules.' },
  night:    { name: 'Night', blurb: 'Lights out. You only see what is near you, and rivals glow in the dark.' },
  gold:     { name: 'Gold Rush', blurb: 'Gold nuggets lie around the map. Loop them into your land for bonus coins.' },
  wind:     { name: 'Jetstream', blurb: 'Wind lanes cross the arena and carry you along. Ride them or fight them.' },
  turbo:    { name: 'Turbo', blurb: 'Everyone is 30% faster and turns sharper.' },
  arcade:   { name: 'Arcade', blurb: 'Power-ups rain down three times as often.' },
  mega:     { name: 'Mega', blurb: 'A huge arena with twice the rivals.' },
};
const TYPE_ORDER = Object.keys(MAP_TYPES);
const WIND_DIRS = [null, [1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];

// Curated maps. `lvl` is the player level that unlocks it.
const MAPS = [
  { id: 'first-loop',   name: 'First Loop',    shape: 'square',   theme: 'playmat', hazard: 'none',    lvl: 1 },
  { id: 'round-table',  name: 'Round Table',   shape: 'circle',   theme: 'playmat', hazard: 'none',    rocks: 5, detail: true, lvl: 1 },
  { id: 'honeycomb',    name: 'Honeycomb',     shape: 'hexagon',  theme: 'dunes',   hazard: 'none',    extra: ['mud'], rocks: 4, detail: true, lvl: 2 },
  { id: 'frostbite',    name: 'Frostbite',     shape: 'circle',   theme: 'glacier', hazard: 'ice',     extra: ['pillars'], rocks: 3, detail: true, lvl: 3 },
  { id: 'mudslide',     name: 'Mudslide',      shape: 'blob',     theme: 'jungle',  hazard: 'mud',     extra: ['boost'], rocks: 6, detail: true, lvl: 4 },
  { id: 'the-donut',    name: 'The Donut',     shape: 'ring',     theme: 'candy',   hazard: 'none',    lvl: 5 },
  { id: 'crossroads',   name: 'Crossroads',    shape: 'cross',    theme: 'playmat', hazard: 'boost',   lvl: 6 },
  { id: 'sweetheart',   name: 'Sweetheart',    shape: 'heart',    theme: 'sakura',  hazard: 'none',    extra: ['ice'], rocks: 2, detail: true, lvl: 7 },
  { id: 'wormhole',     name: 'Wormhole',      shape: 'square',   theme: 'synth',   hazard: 'portals', lvl: 8 },
  { id: 'event-horizon',name: 'Event Horizon', shape: 'circle',   theme: 'cosmos',  hazard: 'holes',   lvl: 10 },
  { id: 'forge',        name: 'The Forge',     shape: 'diamond',  theme: 'magma',   hazard: 'pillars', extra: ['mud'], rocks: 4, detail: true, lvl: 11 },
  { id: 'archipelago',  name: 'Archipelago',   shape: 'islands',  theme: 'abyss',   hazard: 'none',    rocks: 5, detail: true, lvl: 12 },
  { id: 'clockwork',    name: 'Clockwork',     shape: 'gear',     theme: 'dunes',   hazard: 'pillars', extra: ['boost'], detail: true, lvl: 13 },
  { id: 'four-leaf',    name: 'Four Leaf',     shape: 'clover',   theme: 'jungle',  hazard: 'boost',   extra: ['mud', 'ice'], rocks: 3, detail: true, lvl: 14 },
  { id: 'dumbbell',     name: 'Tug of War',    shape: 'dumbbell', theme: 'candy',   hazard: 'none',    lvl: 15 },
  { id: 'starfall',     name: 'Starfall',      shape: 'star',     theme: 'cosmos',  hazard: 'portals', extra: ['ice'], detail: true, lvl: 17 },
  { id: 'black-ice',    name: 'Black Ice',     shape: 'square',   theme: 'glacier', hazard: 'chaos',   lvl: 18 },
  { id: 'bowtie',       name: 'Bowtie',        shape: 'bowtie',   theme: 'synth',   hazard: 'boost',   lvl: 20 },
  { id: 'crescent',     name: 'Night Tide',    shape: 'crescent', theme: 'abyss',   hazard: 'holes',   lvl: 22 },
  { id: 'pinball',      name: 'Pinball',       shape: 'circle',   theme: 'candy',   hazard: 'pillars', extra: ['boost'], detail: true, lvl: 24 },
  { id: 'labyrinth',    name: 'Labyrinth',     shape: 'square',   theme: 'dunes',   hazard: 'maze',    lvl: 26 },
  { id: 'singularity',  name: 'Singularity',   shape: 'ring',     theme: 'cosmos',  hazard: 'holes',   lvl: 28 },
  { id: 'cinder-maze',  name: 'Cinder Maze',   shape: 'hexagon',  theme: 'magma',   hazard: 'maze',    lvl: 30 },
  { id: 'chaos-engine', name: 'Chaos Engine',  shape: 'blob',     theme: 'synth',   hazard: 'chaos',   lvl: 32 },
  // map types
  { id: 'gold-coast',   name: 'Gold Coast',    shape: 'blob',     theme: 'dunes',   hazard: 'none',    type: 'gold',   rocks: 6, detail: true, lvl: 4 },
  { id: 'lights-out',   name: 'Lights Out',    shape: 'circle',   theme: 'abyss',   hazard: 'none',    type: 'night',  lvl: 6 },
  { id: 'tailwind',     name: 'Tailwind',      shape: 'square',   theme: 'glacier', hazard: 'none',    type: 'wind',   rocks: 4, detail: true, lvl: 9 },
  { id: 'nitro',        name: 'Nitro',         shape: 'ring',     theme: 'synth',   hazard: 'boost',   type: 'turbo',  lvl: 11 },
  { id: 'pinata',       name: 'Pinata',        shape: 'heart',    theme: 'candy',   hazard: 'none',    type: 'arcade', lvl: 13 },
  { id: 'continent',    name: 'The Continent', shape: 'clover',   theme: 'jungle',  hazard: 'mud',     type: 'mega',   extra: ['ice', 'pillars'], rocks: 8, detail: true, lvl: 16 },
  { id: 'haunted',      name: 'Haunted Maze',  shape: 'square',   theme: 'cosmos',  hazard: 'maze',    type: 'night',  lvl: 19 },
  { id: 'monsoon',      name: 'Monsoon',       shape: 'hexagon',  theme: 'jungle',  hazard: 'holes',   type: 'wind',   extra: ['mud'], detail: true, lvl: 21 },
  { id: 'el-dorado',    name: 'El Dorado',     shape: 'star',     theme: 'magma',   hazard: 'pillars', type: 'gold',   lvl: 23 },
  { id: 'hyperloop',    name: 'Hyperloop',     shape: 'dumbbell', theme: 'synth',   hazard: 'portals', type: 'turbo',  lvl: 25 },
  { id: 'carnival',     name: 'Carnival',      shape: 'gear',     theme: 'candy',   hazard: 'boost',   type: 'arcade', lvl: 27 },
  { id: 'pangaea',      name: 'Pangaea',       shape: 'islands',  theme: 'dunes',   hazard: 'none',    type: 'mega',   extra: ['mud', 'boost'], rocks: 8, detail: true, lvl: 29 },
];

function dailyDef(d = new Date()) {
  const n = dayNumber(d), rng = new RNG(n * 7919 + 17);
  return {
    id: 'daily-' + n, name: 'Daily ' + dayKey(d).slice(5),
    shape: rng.pick(SHAPE_ORDER), theme: rng.pick(THEME_ORDER), hazard: rng.pick(HAZARD_ORDER),
    type: rng.chance(0.6) ? rng.pick(TYPE_ORDER.filter(t => t !== 'standard' && t !== 'mega')) : 'standard',
    seed: n * 131 + 7, mode: rng.pick(['classic', 'blitz', 'royale']),
  };
}

// Squared Euclidean distance transform (Felzenszwalb & Huttenlocher), one dimension at a time.
function edt1d(f, n, d, v, z) {
  let k = 0; v[0] = 0; z[0] = -1e20; z[1] = 1e20;
  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) { k--; s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); }
    k++; v[k] = q; z[k] = s; z[k + 1] = 1e20;
  }
  k = 0;
  for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; d[q] = (q - v[k]) * (q - v[k]) + f[v[k]]; }
}
// grid: 0 on feature samples, 1e20 elsewhere; returns squared distances to the nearest feature
function edt2d(grid, W, H) {
  const n = Math.max(W, H), f = new Float64Array(n), d = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  for (let x = 0; x < W; x++) { for (let y = 0; y < H; y++) f[y] = grid[y * W + x]; edt1d(f, H, d, v, z); for (let y = 0; y < H; y++) grid[y * W + x] = d[y]; }
  for (let y = 0; y < H; y++) { for (let x = 0; x < W; x++) f[x] = grid[y * W + x]; edt1d(f, W, d, v, z); for (let x = 0; x < W; x++) grid[y * W + x] = d[x]; }
  return grid;
}

const Maps = {
  FK: 2, // field samples per cell
  // field value (signed distance to the nearest wall edge, in cells) at a world point, bilinear
  field(map, x, y) {
    const K = this.FK, W = map.fw, H = map.fh, F = map.field;
    let fx = x * K - 0.5, fy = y * K - 0.5;
    if (fx < 0) fx = 0; else if (fx > W - 1.001) fx = W - 1.001;
    if (fy < 0) fy = 0; else if (fy > H - 1.001) fy = H - 1.001;
    const ix = fx | 0, iy = fy | 0, tx = fx - ix, ty = fy - iy, i = iy * W + ix;
    return (F[i] * (1 - tx) + F[i + 1] * tx) * (1 - ty) + (F[i + W] * (1 - tx) + F[i + W + 1] * tx) * ty;
  },
  soften(map, inShape, shapeCell, pillars, cut, innerWall) {
    const K = this.FK, w = map.w, h = map.h, W = w * K, H = h * K, FN = W * H, solid = map.solid;
    const cutSet = cut ? new Set(cut) : null;
    const wall = new Uint8Array(FN);
    const pilCell = new Uint8Array(w * h);
    for (const pl of pillars) for (let y = Math.floor(pl.y - pl.r - 1); y <= pl.y + pl.r + 1; y++) for (let x = Math.floor(pl.x - pl.r - 1); x <= pl.x + pl.r + 1; x++) if (x >= 0 && y >= 0 && x < w && y < h) pilCell[y * w + x] = 1;
    for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
      const i = cy * w + cx;
      // the shape edge: evaluate the real shape per sample only where the cell is next to the edge
      let edge = false;
      for (let dy = -1; dy <= 1 && !edge; dy++) for (let dx = -1; dx <= 1; dx++) { const x = cx + dx, y = cy + dy; if (x < 0 || y < 0 || x >= w || y >= h || shapeCell[y * w + x] !== shapeCell[i]) { edge = true; break; } }
      const inner = innerWall[i] && !pilCell[i]; // maze walls (pillars are drawn as true circles below)
      for (let sy = 0; sy < K; sy++) for (let sx = 0; sx < K; sx++) {
        const px = cx + (sx + 0.5) / K, py = cy + (sy + 0.5) / K, f = (cy * K + sy) * W + cx * K + sx;
        let isWall = edge ? !inShape(px, py) : !shapeCell[i];
        if (!isWall && (inner || (cutSet && cutSet.has(i)))) isWall = true;
        if (!isWall && pilCell[i]) for (const pl of pillars) if ((px - pl.x) ** 2 + (py - pl.y) ** 2 <= pl.r * pl.r) { isWall = true; break; }
        wall[f] = isWall ? 1 : 0;
      }
    }
    // signed distance in cells: positive on land, negative inside walls; the edge sits half a sample off each sample
    const dIn = new Float64Array(FN), dOut = new Float64Array(FN);
    for (let f = 0; f < FN; f++) { dIn[f] = wall[f] ? 0 : 1e20; dOut[f] = wall[f] ? 1e20 : 0; }
    edt2d(dIn, W, H); edt2d(dOut, W, H);
    let F = new Float32Array(FN);
    for (let f = 0; f < FN; f++) F[f] = wall[f] ? -(Math.sqrt(dOut[f]) - 0.5) / K : (Math.sqrt(dIn[f]) - 0.5) / K;
    // two light binomial passes take the half-cell sampling steps out of the curve
    const T = new Float32Array(FN);
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const f = y * W + x, l = x > 0 ? F[f - 1] : F[f], r = x < W - 1 ? F[f + 1] : F[f]; T[f] = (l + 2 * F[f] + r) / 4; }
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const f = y * W + x, u = y > 0 ? T[f - W] : T[f], d = y < H - 1 ? T[f + W] : T[f]; F[f] = (u + 2 * T[f] + d) / 4; }
    }
    map.field = F; map.fw = W; map.fh = H;
    // a cell stays land only if a head centre can get into it; anything the field opens up becomes land
    const R = C.HEAD_R;
    for (let cy = 0; cy < h; cy++) for (let cx = 0; cx < w; cx++) {
      const i = cy * w + cx;
      if (solid[i] === SOLID_HOLE) continue;
      let best = -1e9;
      const c = this.field(map, cx + 0.5, cy + 0.5);
      if (c > R + 0.8) best = c;
      else if (c > -1.2) for (let a = 0; a < 5 && best < R; a++) for (let b = 0; b < 5; b++) { const v = this.field(map, cx + 0.1 + a * 0.2, cy + 0.1 + b * 0.2); if (v > best) best = v; }
      solid[i] = best >= R ? 0 : SOLID_WALL;
      if (solid[i]) map.floor[i] = 0;
    }
  },
  build(def) {
    const seed = def.seed >>> 0;
    const rng = new RNG(seed ^ 0xa5a5);
    const shapeFn = SHAPES[def.shape].make(new RNG(seed ^ 0x51));
    let inside = 0;
    for (let i = 0; i < 48; i++) for (let j = 0; j < 48; j++) if (shapeFn((i + 0.5) / 24 - 1, (j + 0.5) / 24 - 1)) inside++;
    const frac = Math.max(0.15, inside / 2304);
    const type = MAP_TYPES[def.type] ? def.type : 'standard';
    const side = clamp(Math.round((def.size || C.MAP_SIZE) * (type === 'mega' ? 1.45 : 1) / Math.sqrt(frac)), 40, 420);
    const M = 3, w = side + M * 2, h = side + M * 2, N = w * h;
    const solid = new Uint8Array(N).fill(SOLID_WALL), floor = new Uint8Array(N);
    const inShape = (px, py) => px > M && py > M && px < w - M && py < h - M && shapeFn(((px - M) / side) * 2 - 1, ((py - M) / side) * 2 - 1);
    for (let y = M; y < h - M; y++) for (let x = M; x < w - M; x++) if (inShape(x + 0.5, y + 0.5)) solid[y * w + x] = 0;
    const shapeCell = solid.map(v => v ? 0 : 1), pillars = [];
    const map = { def, type, w, h, side, solid, floor, holes: [], portals: [], pads: [], theme: THEMES[def.theme] || THEMES.playmat, name: def.name || '',
      night: type === 'night', speed: type === 'turbo' ? 1.3 : 1, turn: type === 'turbo' ? 1.25 : 1, puRate: type === 'arcade' ? 3 : 1, gold: null, wind: null, lanes: [] };
    const land = (x, y) => x >= 0 && y >= 0 && x < w && y < h && solid[y * w + x] === 0;
    const randLand = (pad = 0, tries = 400) => {
      for (let t = 0; t < tries; t++) {
        const x = rng.int(M, w - M - 1), y = rng.int(M, h - M - 1);
        if (!land(x, y)) continue;
        let ok = true;
        for (let dy = -pad; dy <= pad && ok; dy++) for (let dx = -pad; dx <= pad; dx++) if (!land(x + dx, y + dy)) { ok = false; break; }
        if (ok) return { x, y };
      }
      return null;
    };
    const area = inside / 2304 * side * side;
    const disc = (cx, cy, r, fn) => {
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || y < 0 || x >= w || y >= h) continue;
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) fn(y * w + x, x, y);
      }
    };
    const hz = def.hazard || 'none', chaos = hz === 'chaos', extra = def.extra || [];
    // the main hazard at full strength; "Everything" and a detailed map's extra hazards at a lighter touch
    const has = k => hz === k || chaos || extra.includes(k), amtOf = k => hz === k ? 1 : 0.55, amt = chaos ? 0.55 : 1;
    if (has('pillars')) {
      const sp = hz === 'pillars' ? 22 : 30, off = rng.range(0, sp);
      for (let gy = M + off; gy < h - M; gy += sp) for (let gx = M + off; gx < w - M; gx += sp) {
        const cx = gx + rng.range(-3, 3), cy = gy + rng.range(-3, 3), r = rng.range(1.6, 2.8);
        let ok = true; disc(cx, cy, r + 4, i => { if (solid[i]) ok = false; });
        if (ok) { disc(cx, cy, r, i => { solid[i] = SOLID_WALL; }); pillars.push({ x: cx, y: cy, r }); }
      }
    }
    if (hz === 'maze') {
      const n = Math.round(area / 650);
      for (let k = 0; k < n; k++) {
        const p = randLand(3); if (!p) continue;
        const horiz = rng.chance(0.5), len = rng.int(8, 22);
        for (let s = 0; s < len; s++) for (let t = 0; t < 2; t++) {
          const x = horiz ? p.x + s : p.x + t, y = horiz ? p.y + t : p.y + s;
          if (land(x, y)) solid[y * w + x] = SOLID_WALL;
        }
      }
    }
    // boulders: a few overlapping discs make one rounded rock (the soft field smooths them together)
    for (let k = 0; k < (def.rocks || 0); k++) {
      const p = randLand(7); if (!p) continue;
      const parts = [], n = rng.int(2, 4);
      for (let q = 0; q < n; q++) parts.push({ x: p.x + 0.5 + rng.range(-2.2, 2.2), y: p.y + 0.5 + rng.range(-2.2, 2.2), r: rng.range(1.5, 3) });
      let ok = true; for (const c of parts) disc(c.x, c.y, c.r + 3.5, i => { if (solid[i]) ok = false; });
      if (!ok) continue;
      for (const c of parts) { disc(c.x, c.y, c.r, i => { solid[i] = SOLID_WALL; }); pillars.push(c); }
    }
    if (has('ice')) {
      const n = Math.max(2, Math.round(area / 2200 * amtOf('ice')));
      for (let k = 0; k < n; k++) { const p = randLand(2); if (p) disc(p.x, p.y, rng.range(4, 11), i => { if (!solid[i]) floor[i] = FLOOR_ICE; }); }
    }
    if (has('mud')) {
      const n = Math.max(2, Math.round(area / 2400 * amtOf('mud')));
      for (let k = 0; k < n; k++) { const p = randLand(2); if (p) disc(p.x, p.y, rng.range(3.5, 9), i => { if (!solid[i]) floor[i] = FLOOR_MUD; }); }
    }
    if (has('boost')) {
      const n = Math.max(3, Math.round(area / 1300 * amtOf('boost')));
      for (let k = 0; k < n; k++) {
        const p = randLand(2); if (!p) continue;
        map.pads.push({ x: p.x + 0.5, y: p.y + 0.5 });
        disc(p.x + 0.5, p.y + 0.5, 1.6, i => { if (!solid[i]) floor[i] = FLOOR_BOOST; });
      }
    }
    // Soft edges: a smooth distance field of the real shape decides the drawn outline, wall sliding, and
    // which cells a head can actually reach (only those stay claimable, so 100% is always possible).
    const innerWall = new Uint8Array(N);
    for (let i = 0; i < N; i++) innerWall[i] = shapeCell[i] && solid[i] === SOLID_WALL ? 1 : 0;
    if (!def.lite) Maps.soften(map, inShape, shapeCell, pillars, null, innerWall);
    // Connectivity: keep only the largest connected land region so nobody spawns in a sealed pocket.
    {
      const seen = new Uint8Array(N), q = new Int32Array(N);
      let best = null, bestSize = 0;
      const regions = [];
      for (let i = 0; i < N; i++) {
        if (solid[i] || seen[i]) continue;
        let qh = 0, qt = 0; q[qt++] = i; seen[i] = 1; const cells = [];
        while (qh < qt) {
          const c = q[qh++]; cells.push(c);
          const x = c % w;
          const nb = [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w];
          for (const j of nb) if (j >= 0 && j < N && !solid[j] && !seen[j]) { seen[j] = 1; q[qt++] = j; }
        }
        regions.push(cells);
        if (cells.length > bestSize) { bestSize = cells.length; best = cells; }
      }
      const cut = [];
      for (const r of regions) if (r !== best) for (const c of r) { solid[c] = SOLID_WALL; floor[c] = 0; cut.push(c); }
      if (cut.length && map.field) Maps.soften(map, inShape, shapeCell, pillars, cut, innerWall); // cut-off pockets become wall in the field too
    }
    if (has('portals')) {
      const pairs = chaos ? 2 : 3, cols = ['#00e1ff', '#ff5fa2', '#ffc83d'];
      for (let k = 0; k < pairs; k++) {
        let a = null, b = null;
        for (let t = 0; t < 60 && !b; t++) {
          a = randLand(3); const c = randLand(3);
          if (a && c && dist2(a.x, a.y, c.x, c.y) > (side * 0.38) ** 2 && !map.portals.some(p => dist2(p.ax, p.ay, a.x, a.y) < 400 || dist2(p.bx, p.by, c.x, c.y) < 400)) b = c;
        }
        if (a && b) map.portals.push({ ax: a.x + 0.5, ay: a.y + 0.5, bx: b.x + 0.5, by: b.y + 0.5, color: cols[k] });
      }
    }
    if (has('holes')) {
      const n = chaos ? 1 : clamp(Math.round(area / 9000), 1, 3);
      for (let k = 0; k < n; k++) {
        let p = null;
        for (let t = 0; t < 80; t++) { const c = randLand(9); if (c && !map.holes.some(o => dist2(o.x, o.y, c.x, c.y) < 900)) { p = c; break; } }
        if (!p) continue;
        const hole = { x: p.x + 0.5, y: p.y + 0.5, core: 1.7, pull: 12, str: 15 };
        map.holes.push(hole);
        disc(hole.x, hole.y, hole.core, i => { solid[i] = SOLID_HOLE; floor[i] = 0; });
      }
    }
    // gold rush: clusters of nuggets (consumed when someone loops them into their land)
    if (type === 'gold') {
      map.gold = new Uint8Array(N);
      const n = Math.round(area / 500);
      for (let k = 0; k < n; k++) { const p = randLand(2); if (p) disc(p.x + 0.5, p.y + 0.5, rng.range(0.8, 2.2), i => { if (!solid[i] && !floor[i] && rng.chance(0.7)) map.gold[i] = 1; }); }
    }
    // jetstream: straight wind lanes, 4 cells wide, each with its own direction
    if (type === 'wind') {
      map.wind = new Uint8Array(N);
      const n = clamp(Math.round(side / 40), 2, 6);
      for (let k = 0; k < n; k++) {
        const d = rng.int(1, 8), [dx, dy] = WIND_DIRS[d];
        const c = randLand(4); if (!c) continue;
        const nx = -dy, ny = dx; // lane normal
        for (let i = 0; i < N; i++) {
          if (solid[i]) continue;
          const x = i % w + 0.5 - c.x, y = ((i / w) | 0) + 0.5 - c.y;
          if (Math.abs(x * nx + y * ny) < 2) map.wind[i] = d;
        }
        map.lanes.push({ x: c.x, y: c.y, d });
      }
    }
    let claimable = 0, sx = 0, sy = 0;
    for (let i = 0; i < N; i++) if (solid[i] === 0) { claimable++; sx += i % w; sy += (i / w) | 0; }
    map.claimable = claimable;
    map.cx = sx / claimable + 0.5; map.cy = sy / claimable + 0.5;
    let maxR = 0;
    for (let i = 0; i < N; i++) if (solid[i] === 0) { const d = dist2(i % w + 0.5, ((i / w) | 0) + 0.5, map.cx, map.cy); if (d > maxR) maxR = d; }
    map.radius = Math.sqrt(maxR) + 1;
    return map;
  },
};
