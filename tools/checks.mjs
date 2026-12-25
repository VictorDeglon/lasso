// Glitch checks for a running World, written apart from the sim's own code so they test it rather than
// repeat it. Used by simtest.mjs (every match) and arenasoak.mjs (the long-running arena watch).
//   watch(world) wraps the world so spawns and capture events are checked as they happen;
//   scan(world) checks the whole board right now. Both return short problem strings.

const SOLID_WALL = 1;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function watch(world) {
  const probs = [];
  const claim = world.claimDisc.bind(world);
  // spawn() claims its disc with quiet=true: every cell it covers must be open ground nobody owns
  // (or, in Teams, the crew's own land) with no trail on it
  world.claimDisc = (p, cx, cy, r, quiet) => {
    if (quiet) {
      const w = world.w;
      for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
        if (x < 0 || y < 0 || x >= w || y >= world.h) continue;
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r) continue;
        const i = y * w + x;
        if (world.map.solid[i] || world.storm[i]) continue;
        const o = world.owner[i];
        if ((o && o !== p.fid) || (o === p.fid && !world.mode.teams)) { probs.push(`spawned ${p.name} on land of faction ${o} at ${x},${y}`); break; }
        if (world.trail[i]) { probs.push(`spawned ${p.name} on a trail at ${x},${y}`); break; }
      }
    }
    return claim(p, cx, cy, r, quiet);
  };
  const last = new Map();
  return {
    probs,
    // call after each step, before the events are cleared
    events() {
      const min = world.comboMin ? world.comboMin() : 0;
      for (const e of world.events) {
        if (e.type === 'capture' && e.combo > 0 && e.n < min) probs.push(`combo x${e.combo} from a ${e.n}-cell nibble (min ${min})`);
      }
      // heads: finite, on the map, not in a wall, and moving
      if (world.tick % 60 === 0) for (const p of world.players) {
        if (!p || !p.alive) { if (p) last.delete(p.pid); continue; }
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) { probs.push(`${p.name} has a broken position`); continue; }
        if (p.x < 0 || p.y < 0 || p.x >= world.w || p.y >= world.h) probs.push(`${p.name} is off the map at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        else if (world.map.solid[Math.floor(p.y) * world.w + Math.floor(p.x)] === SOLID_WALL) probs.push(`${p.name} is inside a wall at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
        const l = last.get(p.pid);
        if (l && l.life === p.stats.lifeStart) {
          const moved = Math.hypot(p.x - l.x, p.y - l.y);
          l.still = moved < 0.05 ? l.still + 1 : 0;
          if (l.still === 3) probs.push(`${p.name} is stuck at ${p.x.toFixed(1)},${p.y.toFixed(1)}`);
          l.x = p.x; l.y = p.y;
        } else last.set(p.pid, { x: p.x, y: p.y, life: p.stats.lifeStart, still: 0 });
      }
    },
  };
}

export function scan(world) {
  const probs = [], w = world.w, h = world.h, N = world.N, own = world.owner, solid = world.map.solid;
  const real = new Map();
  for (let i = 0; i < N; i++) { const o = own[i]; if (!o) continue; real.set(o, (real.get(o) || 0) + 1); if (solid[i]) { probs.push(`land on a wall at ${i % w},${(i / w) | 0}`); break; } }
  for (let f = 1; f < world.factions.length; f++) {
    const fa = world.factions[f];
    if ((real.get(f) || 0) !== fa.count) probs.push(`faction ${f} count ${fa.count} but owns ${real.get(f) || 0}`);
  }
  for (let i = 0; i < N; i++) {
    const t = world.trail[i]; if (!t) continue;
    const p = world.players[t - 1];
    if (!p || !p.alive || !p.outside) { probs.push(`stale trail of ${p ? p.name : '#' + t}`); break; }
  }
  // islands: pieces of each faction's land joined through shared sides; each must hold one of its living players' anchors
  // (where they stand, or the land cell they last left, or if that cell was taken the nearest land to it),
  // or be the only piece if none of them is alive
  const comp = new Int32Array(N).fill(-1), q = new Int32Array(N);
  const pieces = new Map(); // fid -> [{id, n}]
  let next = 0;
  for (let s = 0; s < N; s++) {
    const f = own[s]; if (!f || comp[s] >= 0) continue;
    const id = next++; let qh = 0, qt = 0; comp[s] = id; q[qt++] = s;
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i - x) / w;
      for (const [dx, dy] of SIDES) {
        const xx = x + dx, yy = y + dy; if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx; if (own[j] === f && comp[j] < 0) { comp[j] = id; q[qt++] = j; }
      }
    }
    if (!pieces.has(f)) pieces.set(f, []);
    pieces.get(f).push({ id, n: qt });
  }
  for (const [f, list] of pieces) {
    if (list.length < 2) continue;
    const held = new Set();
    let alive = 0;
    for (const p of world.players) {
      if (!p || p.gone || p.fid !== f || !(p.alive || p.benched)) continue;
      alive++;
      const hi = Math.floor(p.y) * w + Math.floor(p.x), from = p.benched ? p.benchCell : p.lastIn;
      let has = false;
      if (!p.benched && !p.outside && own[hi] === f) { held.add(comp[hi]); has = true; }
      if (from >= 0 && own[from] === f) { held.add(comp[from]); has = true; }
      if (has) continue;
      // the cell they set out from was taken: they hold the piece of their land nearest that spot
      const o = from >= 0 ? from : hi, ox = o % w, oy = (o - ox) / w;
      let bd = Infinity; const near = [];
      for (let i = 0; i < N; i++) {
        if (own[i] !== f) continue;
        const x = i % w, y = (i - x) / w, d = (x - ox) * (x - ox) + (y - oy) * (y - oy);
        if (d < bd) { bd = d; near.length = 0; near.push(i); } else if (d === bd) near.push(i);
      }
      for (const i of near) held.add(comp[i]);
    }
    const loose = list.filter(c => !held.has(c.id));
    if (!alive && list.length > 1) probs.push(`faction ${f} (nobody alive) has ${list.length} pieces`);
    else if (alive && loose.length) probs.push(`faction ${f} has ${loose.length} floating island(s), ${loose.reduce((a, c) => a + c.n, 0)} cells`);
  }
  // holes: open blank cells that only one faction's land rings in, side to side, with no way out
  for (const f of pieces.keys()) {
    const seen = new Uint8Array(N); let qh = 0, qt = 0;
    const push = j => { if (!seen[j] && own[j] !== f) { seen[j] = 1; q[qt++] = j; } };
    for (let x = 0; x < w; x++) { push(x); push((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { push(y * w); push(y * w + w - 1); }
    while (qh < qt) {
      const i = q[qh++], x = i % w;
      if (x > 0) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i + w < N) push(i + w);
    }
    const home = new Set();
    for (const p of world.players) {
      if (!p || !p.alive || p.gone || p.fid === f) continue;
      const hi = Math.floor(p.y) * w + Math.floor(p.x);
      if (!p.outside && own[hi] === p.fid && !seen[hi]) home.add(p.fid);
      if (p.lastIn >= 0 && own[p.lastIn] === p.fid && !seen[p.lastIn]) home.add(p.fid);
    }
    let holes = 0, at = -1;
    for (let i = 0; i < N; i++) if (!seen[i] && own[i] !== f && !home.has(own[i]) && !solid[i] && !world.storm[i]) { holes++; if (at < 0) at = i; }
    if (holes) probs.push(`faction ${f} has ${holes} unfilled cell(s) in a pocket, first at ${at % w},${(at / w) | 0}`);
  }
  return probs;
}
