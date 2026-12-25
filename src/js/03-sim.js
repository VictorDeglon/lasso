// ---------- authoritative simulation: grid, physics, capture, collisions (no DOM) ----------
// The host (or the single-player game) runs this. Remote clients never run it; they only
// send steering input, so a modified client cannot move faster, claim land or skip deaths.

const Phys = {
  // Shared by the simulation and by client-side prediction.
  move(p, dt, map) {
    const w = map.w;
    let turn = C.TURN * p.kit.turn * (map.turn || 1) * dt;
    if (p.fx.frost > 0) turn *= 0.72;
    p.angle += clamp(angDiff(p.angle, p.target), -turn, turn);
    if (p.angle > Math.PI) p.angle -= TAU; else if (p.angle < -Math.PI) p.angle += TAU;

    const ci = (p.y | 0) * w + (p.x | 0);
    const fl = map.floor[ci];
    let sp = C.SPEED * p.speedMul * (map.speed || 1);
    if (p.fx.surge > 0) sp *= C.SURGE;
    if (p.fx.dash > 0) sp *= C.DASH;
    if (p.fx.frost > 0) sp *= C.FROST;
    if (fl === FLOOR_MUD) sp *= C.MUD;
    if (fl === FLOOR_BOOST) p.fx.boost = C.BOOST_T;
    if (p.fx.boost > 0) sp *= lerp(1, C.BOOST, Math.min(1, p.fx.boost / C.BOOST_T));
    if (!p.outside) sp *= p.kit.speedIn;
    const grip = fl === FLOOR_ICE ? C.ICE_GRIP : C.GRIP;
    const k = 1 - Math.exp(-grip * dt);
    const tvx = Math.cos(p.angle) * sp, tvy = Math.sin(p.angle) * sp;
    p.vx += (tvx - p.vx) * k; p.vy += (tvy - p.vy) * k;
    if (fl === FLOOR_ICE) { // ice keeps momentum but never stalls
      const s = Math.hypot(p.vx, p.vy);
      if (s < sp * 0.85 && s > 0.01) { p.vx *= sp * 0.85 / s; p.vy *= sp * 0.85 / s; }
    }
    for (let i = 0; i < map.holes.length; i++) {
      const hl = map.holes[i], dx = hl.x - p.x, dy = hl.y - p.y, d2 = dx * dx + dy * dy;
      if (d2 < hl.pull * hl.pull && d2 > 0.01) {
        const d = Math.sqrt(d2), f = hl.str * Math.pow(1 - d / hl.pull, 1.4);
        p.ex += (dx / d) * f * dt; p.ey += (dy / d) * f * dt;
      }
    }
    const ed = Math.exp(-2.2 * dt);
    p.ex *= ed; p.ey *= ed;
    let wx = 0, wy = 0;
    if (map.wind && map.wind[ci]) { const d = WIND_DIRS[map.wind[ci]]; wx = d[0] * C.WIND; wy = d[1] * C.WIND; }
    p.px = p.x; p.py = p.y;
    p.x += (p.vx + p.ex + wx) * dt; p.y += (p.vy + p.ey + wy) * dt;
    this.collide(p, map, sp);
    for (const key in p.fx) if (p.fx[key] > 0) p.fx[key] -= dt;
    if (p.portalCd > 0) p.portalCd -= dt;
    // portals
    if (map.portals.length && p.portalCd <= 0) {
      for (const pt of map.portals) {
        let tx = null, ty;
        if (dist2(p.x, p.y, pt.ax, pt.ay) < 1.1) { tx = pt.bx; ty = pt.by; }
        else if (dist2(p.x, p.y, pt.bx, pt.by) < 1.1) { tx = pt.ax; ty = pt.ay; }
        if (tx !== null) {
          const ca = Math.cos(p.angle), sa = Math.sin(p.angle);
          p.x = tx + ca * 1.7; p.y = ty + sa * 1.7; p.px = p.x; p.py = p.y;
          p.portalCd = 0.8;
          this.collide(p, map, sp);
          return true;
        }
      }
    }
    return false;
  },
  // Soft edges: the map's smooth distance field gives a cushion that bends you off the edge before you
  // touch it, then a sliding contact on a curve with no cell corners to snag on.
  collide(p, map, sp) {
    if (!map.field) return this.collideCells(p, map, sp, C.HEAD_R);
    const R = C.HEAD_R, CUSH = C.WALL_CUSHION;
    let f = Maps.field(map, p.x, p.y);
    if (f >= R + CUSH) return;
    const e = 0.2, gx = Maps.field(map, p.x + e, p.y) - Maps.field(map, p.x - e, p.y), gy = Maps.field(map, p.x, p.y + e) - Maps.field(map, p.x, p.y - e);
    const gl = Math.hypot(gx, gy);
    if (gl < 1e-6) return this.collideCells(p, map, sp, 0.3);
    const nx = gx / gl, ny = gy / gl, tx = -ny, ty = nx;
    // cushion: approaching the edge, the inward part of your motion is eased out smoothly
    const k = clamp((R + CUSH - f) / CUSH, 0, 1), vn = p.vx * nx + p.vy * ny;
    if (vn < 0) { const cut = k * k; p.vx -= vn * nx * cut; p.vy -= vn * ny * cut; }
    const en = p.ex * nx + p.ey * ny;
    if (en < 0) { p.ex -= en * nx * k * 1.6; p.ey -= en * ny * k * 1.6; }
    if (f < R) { // contact: slide out along the normal (a couple of steps, the field is not perfectly flat)
      for (let it = 0; it < 3 && f < R; it++) { p.x += nx * (R - f); p.y += ny * (R - f); f = Maps.field(map, p.x, p.y); }
    }
    if (k > 0.2) { // keep gliding along the edge instead of stalling against it
      let vt = p.vx * tx + p.vy * ty;
      const minT = sp * C.WALL_GLIDE * Math.min(1, (k - 0.2) / 0.35);
      if (Math.abs(vt) < minT) {
        const hd = Math.cos(p.angle) * tx + Math.sin(p.angle) * ty;
        const dir = Math.abs(hd) > 0.2 ? Math.sign(hd) : (Math.sign(vt) || Math.sign(hd) || 1); // pushing square on: keep sliding the way you already are
        p.vx += tx * (dir * minT - vt); p.vy += ty * (dir * minT - vt);
      }
    }
    // backstop: the head centre never rests in a wall cell
    const ci = (p.y | 0) * map.w + (p.x | 0);
    if (map.solid[ci] === SOLID_WALL || p.x < 0 || p.y < 0 || p.x >= map.w || p.y >= map.h) this.collideCells(p, map, sp, 0.3);
  },
  collideCells(p, map, sp, r) {
    const w = map.w, h = map.h, solid = map.solid;
    let hit = false, nxs = 0, nys = 0;
    for (let iter = 0; iter < 2; iter++) {
      const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r), y0 = Math.floor(p.y - r), y1 = Math.floor(p.y + r);
      for (let cy = y0; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
        const out = cx < 0 || cy < 0 || cx >= w || cy >= h;
        if (!out && solid[cy * w + cx] !== SOLID_WALL) continue;
        const qx = clamp(p.x, cx, cx + 1), qy = clamp(p.y, cy, cy + 1);
        let dx = p.x - qx, dy = p.y - qy, d2 = dx * dx + dy * dy;
        if (d2 >= r * r) continue;
        let d = Math.sqrt(d2);
        if (d < 1e-5) { // centre inside the block: push out the short way
          const l = p.x - cx, rr = cx + 1 - p.x, t = p.y - cy, b = cy + 1 - p.y, m = Math.min(l, rr, t, b);
          dx = m === l ? -1 : m === rr ? 1 : 0; dy = m === t ? -1 : m === b ? 1 : 0; d = 0;
        } else { dx /= d; dy /= d; }
        const pen = r - d;
        p.x += dx * pen; p.y += dy * pen;
        const vn = p.vx * dx + p.vy * dy;
        if (vn < 0) { p.vx -= vn * dx; p.vy -= vn * dy; }
        const en = p.ex * dx + p.ey * dy;
        if (en < 0) { p.ex -= en * dx * 1.6; p.ey -= en * dy * 1.6; }
        hit = true; nxs += dx; nys += dy;
      }
    }
    if (hit) { // glide along the wall instead of sticking to it
      const nl = Math.hypot(nxs, nys) || 1, nx = nxs / nl, ny = nys / nl;
      const tx = -ny, ty = nx;
      let vt = p.vx * tx + p.vy * ty;
      const minT = sp * C.WALL_GLIDE;
      if (Math.abs(vt) < minT) {
        const hd = Math.cos(p.angle) * tx + Math.sin(p.angle) * ty;
        const dir = Math.abs(hd) > 0.2 ? Math.sign(hd) : (Math.sign(vt) || Math.sign(hd) || 1); // pushing square on: keep sliding the way you already are
        p.vx += tx * (dir * minT - vt); p.vy += ty * (dir * minT - vt);
      }
    }
  },
};

class World {
  constructor(o) {
    this.opts = o;
    this.map = o.map;
    const w = (this.w = o.map.w), h = (this.h = o.map.h), N = (this.N = w * h);
    this.modeId = o.mode;
    this.mode = MODES[o.mode];
    this.rng = new RNG((o.seed || 1) ^ 0x9e3779b9);
    this.owner = new Uint8Array(N);
    this.trail = new Uint8Array(N);
    this.trailIdx = new Int32Array(N);
    this.storm = new Uint8Array(N);
    this.stamp = new Uint32Array(N);
    this.gen = 1;
    this.queue = new Int32Array(N);
    this.splitQ = new Set(); this.holeQ = new Set(); this.tidyRR = 0;
    this.players = [];
    this.factions = [null];
    this.tick = 0; this.time = 0;
    this.events = [];
    this.changes = [];
    this.dirty = new Set();
    this.powerups = []; this.puSeq = 1; this.puTimer = 2.5;
    this.claimable = o.map.claimable;
    this.gold = o.map.gold ? o.map.gold.slice() : null; this.goldLeft = this.gold ? this.gold.reduce((a, b) => a + b, 0) : 0;
    this.timer = o.timer || this.mode.timer || 0;
    this.timeLeft = this.timer;
    this.over = false; this.result = null;
    this.fair = !!o.fair;
    this.humanRespawn = !!o.humanRespawn;
    this.objective = o.objective || null;
    this.botFactory = o.botFactory || null;
    this.botCfg = o.botCfg || null;
    this.deathOrder = [];
    if (this.mode.teams) {
      for (let t = 0; t < this.mode.teams; t++) this.newFaction(TEAM_COLORS[t], TEAM_NAMES[t], 'solid');
    }
    if (this.mode.zone) {
      const m = this.map;
      this.zone = { cx: m.cx, cy: m.cy, r0: m.radius, r: m.radius, rMin: Math.max(7, m.radius * 0.12), t0: 18, t1: 200 };
      const cells = [];
      for (let i = 0; i < N; i++) if (m.solid[i] === 0) cells.push(i);
      const d = new Float32Array(N);
      for (const i of cells) d[i] = dist2(i % w + 0.5, ((i / w) | 0) + 0.5, m.cx, m.cy);
      cells.sort((a, b) => d[b] - d[a]);
      this.zoneCells = Int32Array.from(cells); this.zoneD = d; this.zoneK = 0;
    }
  }

  newFaction(color, name, skin) {
    const f = { fid: this.factions.length, color, name, skin, count: 0, minX: 1e9, minY: 1e9, maxX: -1, maxY: -1, members: 0 };
    this.factions.push(f);
    return f;
  }

  addPlayer(spec) {
    let pid = this.players.findIndex(p => p.gone) + 1;
    if (!pid) pid = this.players.length + 1;
    if (pid > 250) return null;
    const p = {
      pid, fid: 0, name: spec.name || 'Player', color: spec.color || PALETTE[(pid - 1) % PALETTE.length],
      skin: spec.skin || 'solid', trailFx: spec.trailFx || 'none', title: spec.title || '',
      isBot: !!spec.isBot, human: !spec.isBot, netId: spec.netId || null, gone: false,
      tier: spec.tier || null, personality: spec.personality || 'balanced', nemesis: spec.nemesis || null,
      alive: false, x: 0, y: 0, px: 0, py: 0, vx: 0, vy: 0, ex: 0, ey: 0, angle: 0, target: 0, cx: 0, cy: 0,
      outside: false, trailCells: [], trailPts: [], trailVer: 0, lastIn: -1,
      fx: { surge: 0, aegis: 0, frost: 0, star: 0, dash: 0, boost: 0 },
      kit: perkKit(spec.perks, this.fair), speedMul: spec.speedMul || 1,
      ability: { id: this.fair ? 'dash' : (ABILITIES[spec.ability] ? spec.ability : 'dash'), cd: 2 },
      wantAbility: false, portalCd: 0, stormT: 0, respawnT: 0, lastSeq: 0,
      combo: 0, lastCap: -99, team: spec.team ?? -1,
      stats: { gold: 0, kills: 0, captures: 0, cells: 0, stolen: 0, maxPct: 0, bestCombo: 0, powerups: 0, abilities: 0, deaths: 0, score: 0, bestRank: 99, lifeStart: 0, longestLife: 0, killedBy: null, nemesisKills: 0 },
      brain: null,
    };
    if (spec.isBot) { const tt = BOT_TIERS[p.tier] || BOT_TIERS.pro; p.speedMul = tt.speed; }
    if (this.mode.teams) {
      const team = spec.team >= 0 ? spec.team : this.smallestTeam();
      p.team = team; p.fid = team + 1;
      p.color = TEAM_COLORS[team];
    } else {
      const f = this.newFactionFor(p);
      p.fid = f.fid;
    }
    this.factions[p.fid].members++;
    this.players[pid - 1] = p;
    if (!this.spawn(p)) {
      const pos = p.human ? this.makeRoom(p) : null;
      if (!pos || !this.spawn(p, pos)) p.respawnT = p.human ? 0.5 : this.rng.range(1, 2.5); // waits for open ground
    }
    return p;
  }
  newFactionFor(p) {
    // reuse a free faction slot (keeps ids below 255 in long games)
    for (let i = 1; i < this.factions.length; i++) {
      const f = this.factions[i];
      if (f.members === 0 && f.count === 0) { f.color = p.color; f.name = p.name; f.skin = p.skin; return f; }
    }
    return this.newFaction(p.color, p.name, p.skin);
  }
  smallestTeam() {
    const n = new Array(this.mode.teams).fill(0);
    for (const p of this.players) if (p && !p.gone && p.team >= 0) n[p.team]++;
    let best = 0; for (let i = 1; i < n.length; i++) if (n[i] < n[best]) best = i;
    return best;
  }
  removePlayer(p) {
    if (!p || p.gone) return;
    if (p.benched) { p.benched = false; p.alive = true; }
    if (p.alive) this.kill(p, null, 'left');
    p.gone = true; p.alive = false;
    this.factions[p.fid].members--;
    if (!this.mode.teams) this.clearFaction(p.fid);
  }

  // Best of several open spots: the one farthest from everyone (humans count as closer than they are, so
  // bots do not pile in around a player). Only ground nobody owns, with a margin, and never a trail:
  // returns null when there is no such spot, and the caller waits or makes room.
  findSpawn(r) {
    const w = this.w, rng = this.rng;
    const spread = (x, y) => {
      let d = 1e9;
      for (const q of this.players) if (q && q.alive) { const e = Math.sqrt(dist2(q.x, q.y, x, y)) * (q.human ? 0.6 : 1); if (e < d) d = e; }
      return d;
    };
    for (let pass = 0; pass < 4; pass++) {
      const minHead = [16, 10, 6, 0][pass];
      let best = null, bestD = -1, found = 0;
      for (let t = 0; t < 110 && found < 12; t++) {
        let x, y;
        if (this.mode.teams && this._spawnTeam !== undefined) {
          const half = this._spawnTeam === 0 ? [0.08, 0.42] : [0.58, 0.92];
          x = rng.range(w * half[0], w * half[1]); y = rng.range(this.h * 0.12, this.h * 0.88);
        } else if (this.zone) {
          const a = rng.range(0, TAU), d = Math.sqrt(rng.next()) * this.zone.r * 0.8;
          x = this.zone.cx + Math.cos(a) * d; y = this.zone.cy + Math.sin(a) * d;
        } else { x = rng.range(3, w - 3); y = rng.range(3, this.h - 3); }
        x = Math.floor(x) + 0.5; y = Math.floor(y) + 0.5;
        if (!this.discOpen(x, y, r + 2 - pass * 0.5, pass < 2)) continue;
        found++;
        const d = spread(x, y);
        if (d > bestD) { bestD = d; best = { x, y }; }
      }
      if (best && (bestD >= minHead || pass === 3)) return best;
    }
    return null;
  }
  // every cell within R of (x,y) is on the map, open, trail-free and unowned (or fid's own), and if asked plain floor
  discOpen(x, y, R, plain, fid = -1) {
    const m = this.map, w = this.w, c = Math.ceil(R);
    for (let dy = -c; dy <= c; dy++) for (let dx = -c; dx <= c; dx++) {
      if (dx * dx + dy * dy > R * R) continue;
      const cx = Math.floor(x + dx), cy = Math.floor(y + dy);
      if (cx < 0 || cy < 0 || cx >= w || cy >= this.h) return false;
      const i = cy * w + cx;
      if (m.solid[i] || this.storm[i] || this.trail[i] || (this.owner[i] && this.owner[i] !== fid) || (plain && m.floor[i])) return false;
    }
    return true;
  }
  // Where p can come in: a teammate inside their crew's own land when it has room, anyone else on open ground.
  spawnPos(p) {
    if (this.mode.teams) {
      const f = this.factions[p.fid];
      if (f.count > 30) {
        for (let t = 0; t < 200; t++) {
          const x = this.rng.int(f.minX, f.maxX), y = this.rng.int(f.minY, f.maxY), i = y * this.w + x;
          if (this.owner[i] !== p.fid || this.trail[i]) continue;
          if (!this.discOpen(x + 0.5, y + 0.5, C.SPAWN_R + p.kit.spawnR + 0.5, false, p.fid)) continue; // the crew's own land only
          let near = false; for (const q of this.players) if (q && q.alive && q.fid !== p.fid && dist2(q.x, q.y, x, y) < 64) near = true;
          if (!near) return { x: x + 0.5, y: y + 0.5 };
        }
      }
      this._spawnTeam = p.team;
    }
    const pos = this.findSpawn(C.SPAWN_R + p.kit.spawnR);
    this._spawnTeam = undefined;
    return pos;
  }
  // A person needs in and the map is full: send a bot or two home to clear some ground. Prefers the
  // smallest bot that still holds a decent patch, so the arena changes as little as possible.
  makeRoom(p) {
    if (this.mode.teams) return null; // a crew's land outlives its bots, so sending one home frees nothing
    const r = C.SPAWN_R + p.kit.spawnR;
    for (let k = 0; k < 4; k++) {
      const bots = this.players.filter(q => q && !q.gone && q.isBot);
      if (!bots.length) break;
      const land = q => this.factions[q.fid] ? this.factions[q.fid].count : 0;
      const big = bots.filter(q => land(q) >= 40).sort((a, b) => land(a) - land(b));
      const v = big[0] || bots.sort((a, b) => land(b) - land(a))[0];
      const f = this.factions[v.fid], box = f && f.maxX >= 0 ? [f.minX, f.minY, f.maxX, f.maxY] : null;
      this.removePlayer(v);
      this.events.push({ type: 'made-room', pid: v.pid, name: v.name });
      const pos = this.findSpawn(r) || (box && this.openSpotIn(box, r));
      if (pos) return pos;
    }
    return this.findSpawn(r);
  }
  openSpotIn(box, r) {
    let best = null, bestD = -1;
    for (let y = box[1]; y <= box[3]; y++) for (let x = box[0]; x <= box[2]; x++) {
      const cx = x + 0.5, cy = y + 0.5;
      if (!this.discOpen(cx, cy, r + 0.5, false)) continue;
      let d = 1e9; for (const q of this.players) if (q && q.alive) d = Math.min(d, dist2(q.x, q.y, cx, cy));
      if (d > bestD) { bestD = d; best = { x: cx, y: cy }; }
    }
    return best;
  }

  spawn(p, at) {
    const r = C.SPAWN_R + p.kit.spawnR;
    const pos = at || this.spawnPos(p);
    if (!pos) return false;
    p.x = p.px = pos.x; p.y = p.py = pos.y;
    p.angle = p.target = this.rng.range(-Math.PI, Math.PI);
    p.vx = Math.cos(p.angle) * C.SPEED * 0.5; p.vy = Math.sin(p.angle) * C.SPEED * 0.5;
    p.ex = p.ey = 0; p.alive = true; p.outside = false; p.stormT = 0;
    p.trailCells.length = 0; p.trailPts.length = 0; p.trailVer++;
    for (const k in p.fx) p.fx[k] = 0;
    p.fx.aegis = 1.2; // brief spawn protection
    p.cx = Math.floor(p.x); p.cy = Math.floor(p.y); p.lastIn = p.cy * this.w + p.cx;
    p.stats.lifeStart = this.time;
    p.brain = null;
    this.claimDisc(p, p.x, p.y, r, true);
    this.events.push({ type: 'spawn', pid: p.pid });
    return true;
  }

  claimDisc(p, cx, cy, r, quiet) {
    const w = this.w, m = this.map, lost = new Set();
    for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
      if (x < 0 || y < 0 || x >= w || y >= this.h) continue;
      if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 > r * r) continue;
      const i = y * w + x;
      if (m.solid[i] || this.storm[i]) continue;
      const o = this.owner[i];
      if (o && o !== p.fid) lost.add(o);
      this.setOwner(i, p.fid);
    }
    this.splitQ.add(p.fid); // a blast across a wall can land in two pieces
    this.holeQ.add(p.fid); // and can close a gap in their land into a pocket
    if (!quiet) this.afterClaim(p, lost);
  }

  setOwner(i, f) {
    const o = this.owner[i];
    if (o === f) return;
    if (f && this.gold && this.gold[i]) { this.gold[i] = 0; this.goldLeft--; } // land always covers gold
    if (o) { this.factions[o].count--; this.dirty.add(o); this.splitQ.add(o); }
    this.owner[i] = f;
    if (!f) { // a cell went blank: whoever is around it may now have a hole to fill
      const w = this.w, x = i % w, own = this.owner;
      if (x > 0 && own[i - 1]) this.holeQ.add(own[i - 1]);
      if (x < w - 1 && own[i + 1]) this.holeQ.add(own[i + 1]);
      if (i >= w && own[i - w]) this.holeQ.add(own[i - w]);
      if (i + w < this.N && own[i + w]) this.holeQ.add(own[i + w]);
    }
    if (f) {
      const fa = this.factions[f]; fa.count++; this.dirty.add(f);
      const x = i % this.w, y = (i - x) / this.w;
      if (x < fa.minX) fa.minX = x; if (x > fa.maxX) fa.maxX = x;
      if (y < fa.minY) fa.minY = y; if (y > fa.maxY) fa.maxY = y;
    }
    this.changes.push(i);
  }

  clearFaction(fid) {
    const f = this.factions[fid];
    if (!f || f.maxX < 0) return;
    const w = this.w;
    for (let y = f.minY; y <= f.maxY; y++) for (let x = f.minX; x <= f.maxX; x++) {
      const i = y * w + x; if (this.owner[i] === fid) this.setOwner(i, 0);
    }
    f.count = 0; f.minX = f.minY = 1e9; f.maxX = f.maxY = -1;
  }

  addTrail(p, i) {
    this.trail[i] = p.pid;
    this.trailIdx[i] = p.trailCells.length;
    p.trailCells.push(i);
  }

  enterCell(p, cx, cy) {
    const i = cy * this.w + cx;
    p.cx = cx; p.cy = cy;
    const s = this.map.solid[i];
    if (s === SOLID_HOLE) { this.kill(p, null, 'hole'); return; }
    if (s === SOLID_WALL) return;
    // Cuts are decided geometrically in trailHits(); the grid only records which cells a trail covers.
    const t = this.trail[i];
    if (t === p.pid && p.outside) return;
    if (this.owner[i] === p.fid) {
      p.lastIn = i;
      if (p.outside) this.capture(p);
    } else {
      if (!p.outside) {
        p.outside = true;
        p.trailPts.length = 0; p.trailPts.push(p.px, p.py);
        p.trailVer++;
      }
      if (!t) this.addTrail(p, i);
      else if (t !== p.pid) p.trailCells.push(i); // crossing someone's line without touching it: keep their mark
    }
  }
  // A trail is only cut when someone else's head runs right through it: the centre of their head has to
  // cross the line this tick. Brushing alongside it, or touching it with the edge of a head, is not enough.
  // Crossing your own trail is harmless.
  trailHits() {
    const ps = this.players;
    for (const v of ps) {
      if (!v || !v.alive || !v.outside) continue;
      const tp = v.trailPts; let x0 = v.x, y0 = v.y, x1 = v.x, y1 = v.y;
      for (let k = 0; k < tp.length; k += 2) { const x = tp[k], y = tp[k + 1]; if (x !== x) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      v.tb = [x0 - 0.5, y0 - 0.5, x1 + 0.5, y1 + 0.5];
    }
    for (const p of ps) {
      if (!p || !p.alive) continue;
      const sx = p.px, sy = p.py, x = p.x, y = p.y, mv = dist2(sx, sy, x, y);
      if (!(mv > 1e-8) || mv > 4) continue; // no step, or a jump (portal, respawn)
      const bx0 = Math.min(sx, x), by0 = Math.min(sy, y), bx1 = Math.max(sx, x), by1 = Math.max(sy, y);
      for (const v of ps) {
        if (!p.alive) break;
        if (!v || v === p || !v.alive || !v.outside || v.trailPts.length < 2) continue;
        if (v.fid === p.fid) continue; // teammates share land and never cut each other
        const b = v.tb; if (bx1 < b[0] || bx0 > b[2] || by1 < b[1] || by0 > b[3]) continue;
        if (!this.crossesTrail(v, sx, sy, x, y)) continue;
        if (v.fx.aegis > 0) {
          if ((v.blockT || 0) < this.time) { v.blockT = this.time + 0.6; this.events.push({ type: 'block', pid: v.pid, by: p.pid, x, y }); }
        } else this.kill(v, p, 'cut');
      }
    }
  }
  // does the step (sx,sy)->(x,y) cross v's trail, including the live stretch up to v's head?
  crossesTrail(v, sx, sy, x, y) {
    const tp = v.trailPts, n = tp.length;
    for (let k = 0; k + 3 < n; k += 2) {
      const ax = tp[k], ay = tp[k + 1], bx = tp[k + 2], by = tp[k + 3];
      if (ax !== ax || bx !== bx) continue;
      if (segCross(sx, sy, x, y, ax, ay, bx, by)) return true;
    }
    const ax = tp[n - 2], ay = tp[n - 1];
    return ax === ax && segCross(sx, sy, x, y, ax, ay, v.x, v.y);
  }

  capture(p) {
    const fid = p.fid, f = this.factions[fid], w = this.w, own = this.owner, solid = this.map.solid;
    let minX = f.minX, minY = f.minY, maxX = f.maxX, maxY = f.maxY;
    const lost = new Set();
    const before = f.count, G = this.gold;
    let gold = 0, gx = 0, gy = 0;
    const claim = i => {
      if (G && G[i]) { gold++; gx += i % w; gy += (i / w) | 0; }
      this.setOwner(i, fid);
    };
    for (const i of p.trailCells) {
      const x = i % w, y = (i - x) / w;
      if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y;
      if (this.trail[i] === p.pid) this.trail[i] = 0;
      if (this.storm[i]) continue;
      const o = own[i]; if (o && o !== fid) lost.add(o);
      claim(i);
    }
    p.trailCells.length = 0; p.trailPts.length = 0; p.trailVer++;
    p.outside = false;
    this.splitQ.add(fid); // a loop that ran through storm leaves gaps the storm will not give up
    minX = Math.max(0, minX - 1); minY = Math.max(0, minY - 1); maxX = Math.min(w - 1, maxX + 1); maxY = Math.min(this.h - 1, maxY + 1);
    if (++this.gen > 4e9) { this.stamp.fill(0); this.gen = 1; }
    const gen = this.gen, st = this.stamp, q = this.queue;
    let qh = 0, qt = 0;
    const seed = i => { if (own[i] !== fid && st[i] !== gen) { st[i] = gen; q[qt++] = i; } };
    for (let x = minX; x <= maxX; x++) { seed(minY * w + x); seed(maxY * w + x); }
    for (let y = minY + 1; y < maxY; y++) { seed(y * w + minX); seed(y * w + maxX); }
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i - x) / w;
      let j;
      if (x > minX) { j = i - 1; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (x < maxX) { j = i + 1; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (y > minY) { j = i - w; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (y < maxY) { j = i + w; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
    }
    let sx = 0, sy = 0, n = 0;
    for (let y = minY; y <= maxY; y++) {
      const row = y * w;
      for (let x = minX; x <= maxX; x++) {
        const i = row + x;
        if (own[i] === fid || st[i] === gen || solid[i] || this.storm[i]) continue;
        const o = own[i]; if (o) lost.add(o);
        claim(i); sx += x; sy += y; n++;
      }
    }
    const gained = f.count - before;
    if (gold) {
      p.stats.gold += gold;
      this.events.push({ type: 'gold', pid: p.pid, n: gold, x: gx / gold + 0.5, y: gy / gold + 0.5 });
    }
    if (gained > 0) {
      const mult = p.fx.star > 0 ? 2 : 1;
      p.stats.cells += gained; p.stats.score += gained * mult;
      // Only a real loop counts as a capture and builds a combo. Skimming a bumpy edge nips off a few cells
      // at a time; those still land, but quietly, and they neither raise nor extend a combo.
      const real = gained >= this.comboMin();
      if (real) {
        p.stats.captures++;
        p.combo = this.time - p.lastCap < 3.5 ? p.combo + 1 : 1;
        p.lastCap = this.time;
        if (p.combo > p.stats.bestCombo) p.stats.bestCombo = p.combo;
      }
      this.events.push({ type: 'capture', pid: p.pid, n: gained, x: n ? sx / n + 0.5 : p.x, y: n ? sy / n + 0.5 : p.y, combo: real ? p.combo : 0, small: !real, star: mult > 1 });
    }
    this.afterClaim(p, lost);
  }

  comboMin() { return Math.max(14, Math.round(this.claimable * 0.0007)); }

  afterClaim(p, lost) {
    for (const fo of lost) {
      const fa = this.factions[fo];
      if (fa && fa.count <= 0) {
        for (const q of this.players) if (q && q.alive && q.fid === fo) this.kill(q, p, 'swallowed');
      }
    }
    // anyone standing on land that is no longer theirs is now outside
    for (const q of this.players) {
      if (!q || !q.alive || q.outside || q === p) continue;
      const i = q.cy * this.w + q.cx;
      if (this.owner[i] !== q.fid) {
        q.outside = true; q.trailPts.length = 0; q.trailPts.push(q.x, q.y); q.trailVer++;
        this.addTrail(q, i);
      }
    }
    if (p.outside && this.owner[p.cy * this.w + p.cx] === p.fid) this.capture(p);
  }

  // Land stays in one piece per player and has no pockets. Once a tick: a faction that lost cells keeps only
  // the pieces its players stand in or set out from (the rest goes blank), and pockets ringed all the way
  // round by one faction become theirs. Land is joined only through shared sides (a corner touch draws as a
  // pinch, so it does not count), while a pocket is closed even by a corner touch, as in capture(). Changes
  // queue the factions they touch; on top of that, every third tick one faction in turn gets both checks.
  tidyLand() {
    const nf = this.factions.length - 1;
    if (nf > 0 && this.tick % 3 === 0) {
      const f = 1 + (this.tidyRR++ % nf), fa = this.factions[f];
      if (fa && fa.count > 0) { this.splitQ.add(f); this.holeQ.add(f); }
    }
    for (let pass = 0; pass < 4 && (this.splitQ.size || this.holeQ.size); pass++) {
      const sq = [...this.splitQ]; this.splitQ.clear();
      for (const fid of sq) this.dropIslands(fid);
      const hq = [...this.holeQ]; this.holeQ.clear();
      for (const fid of hq) this.fillHoles(fid);
    }
    this.splitQ.clear(); this.holeQ.clear();
  }
  // the land cell p is attached to: where they stand, or where they last left their land
  anchorOf(p) {
    const w = this.w, own = this.owner, hi = p.cy * w + p.cx;
    if (p.benched) { const b = p.benchCell; return b >= 0 && own[b] === p.fid ? b : this.nearestOwn(p.fid, b >= 0 ? b : hi); }
    if (!p.outside && own[hi] === p.fid) return hi;
    if (p.lastIn >= 0 && own[p.lastIn] === p.fid) return p.lastIn;
    return this.nearestOwn(p.fid, p.lastIn >= 0 ? p.lastIn : hi);
  }
  nearestOwn(fid, i) {
    const f = this.factions[fid], w = this.w, own = this.owner, x0 = i % w, y0 = (i - x0) / w;
    let best = -1, bd = 1e18;
    for (let y = f.minY; y <= f.maxY; y++) for (let x = f.minX; x <= f.maxX; x++) {
      const j = y * w + x; if (own[j] !== fid) continue;
      const d = (x - x0) * (x - x0) + (y - y0) * (y - y0); if (d < bd) { bd = d; best = j; }
    }
    return best;
  }
  // flood fid's land from the given cells through shared sides; returns how many cells it reached
  floodLand(fid, starts, gen) {
    const w = this.w, N = this.N, own = this.owner, st = this.stamp, q = this.queue;
    let qh = 0, qt = 0;
    for (const a of starts) if (a >= 0 && own[a] === fid && st[a] !== gen) { st[a] = gen; q[qt++] = a; }
    while (qh < qt) {
      const i = q[qh++], x = i % w;
      let j;
      if (x > 0) { j = i - 1; if (own[j] === fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (x < w - 1) { j = i + 1; if (own[j] === fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (i >= w) { j = i - w; if (own[j] === fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (i + w < N) { j = i + w; if (own[j] === fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
    }
    return qt;
  }
  nextGen() { if (++this.gen > 4e9) { this.stamp.fill(0); this.gen = 1; } return this.gen; }
  dropIslands(fid) {
    const f = this.factions[fid];
    if (!f || f.count <= 0 || f.maxX < 0) return;
    const w = this.w, own = this.owner, st = this.stamp;
    const anchors = [];
    for (const p of this.players) if (p && (p.alive || p.benched) && !p.gone && p.fid === fid) anchors.push(this.anchorOf(p));
    let gen = this.nextGen();
    if (!anchors.some(a => a >= 0)) {
      // nobody on this land right now (a crew between lives): keep its biggest piece
      let best = -1, bestN = 0;
      for (let y = f.minY; y <= f.maxY; y++) for (let x = f.minX; x <= f.maxX; x++) {
        const i = y * w + x; if (own[i] !== fid || st[i] === gen) continue;
        const n = this.floodLand(fid, [i], gen); if (n > bestN) { bestN = n; best = i; }
      }
      if (bestN === f.count) return;
      anchors.length = 0; anchors.push(best); gen = this.nextGen();
    }
    if (this.floodLand(fid, anchors, gen) === f.count) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1, y1 = -1, dropped = 0;
    for (let y = f.minY; y <= f.maxY; y++) for (let x = f.minX; x <= f.maxX; x++) {
      const i = y * w + x; if (own[i] !== fid) continue;
      if (st[i] !== gen) { this.setOwner(i, 0); dropped++; continue; }
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    f.minX = x0; f.minY = y0; f.maxX = x1; f.maxY = y1;
    if (dropped) this.events.push({ type: 'island', fid, n: dropped });
  }
  fillHoles(fid) {
    const f = this.factions[fid];
    if (!f || f.count <= 0 || f.maxX < 0) return;
    const w = this.w, own = this.owner, st = this.stamp, q = this.queue, solid = this.map.solid, storm = this.storm;
    const minX = Math.max(0, f.minX - 1), minY = Math.max(0, f.minY - 1), maxX = Math.min(w - 1, f.maxX + 1), maxY = Math.min(this.h - 1, f.maxY + 1);
    const gen = this.nextGen();
    let qh = 0, qt = 0;
    const seed = i => { if (own[i] !== fid && st[i] !== gen) { st[i] = gen; q[qt++] = i; } };
    for (let x = minX; x <= maxX; x++) { seed(minY * w + x); seed(maxY * w + x); }
    for (let y = minY + 1; y < maxY; y++) { seed(y * w + minX); seed(y * w + maxX); }
    while (qh < qt) {
      const i = q[qh++], x = i % w, y = (i - x) / w;
      let j;
      if (x > minX) { j = i - 1; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (x < maxX) { j = i + 1; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (y > minY) { j = i - w; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
      if (y < maxY) { j = i + w; if (own[j] !== fid && st[j] !== gen) { st[j] = gen; q[qt++] = j; } }
    }
    // Inside the ring: blank cells fill; so does anyone else's land there, unless one of its players is
    // standing in it (or set out from it), since that is their home, not a scrap.
    const home = new Set();
    for (const p of this.players) {
      if (!p || !(p.alive || p.benched) || p.gone || p.fid === fid) continue;
      const a = this.anchorOf(p);
      if (a >= 0 && st[a] !== gen) { const ax = a % w, ay = (a - ax) / w; if (ax > minX && ax < maxX && ay > minY && ay < maxY) home.add(own[a]); }
    }
    let filled = 0;
    const lost = new Set();
    for (let y = minY + 1; y < maxY; y++) for (let x = minX + 1; x < maxX; x++) {
      const i = y * w + x, o = own[i];
      if (o === fid || st[i] === gen || solid[i] || storm[i]) continue;
      if (o) { if (home.has(o)) continue; lost.add(o); }
      this.setOwner(i, fid); filled++;
    }
    if (!filled) return;
    for (const o of lost) this.splitQ.add(o);
    // someone of this faction standing in the pocket is now home: close their loop
    for (const p of this.players) if (p && p.alive && p.outside && p.fid === fid && own[p.cy * w + p.cx] === fid) this.capture(p);
    // anyone else standing on what just filled is now out on this faction's land
    for (const q of this.players) {
      if (!q || !q.alive || q.outside || q.fid === fid) continue;
      const i = q.cy * w + q.cx;
      if (own[i] === fid) { q.outside = true; q.trailPts.length = 0; q.trailPts.push(q.x, q.y); q.trailVer++; this.addTrail(q, i); }
    }
  }

  // Stepping away from a match with other people in it: the player and their trail leave the field (no
  // death, the land stays), and they come back where that trail set out from: the edge of their land.
  bench(p) {
    if (!p || p.gone || p.benched) return false;
    p.benched = true; p.benchT = this.time;
    if (p.alive) {
      const bx = p.outside && p.trailPts.length >= 2 ? p.trailPts[0] : p.x, by = p.outside && p.trailPts.length >= 2 ? p.trailPts[1] : p.y;
      const cx = clamp(Math.floor(bx), 0, this.w - 1), cy = clamp(Math.floor(by), 0, this.h - 1);
      p.benchCell = cy * this.w + cx; p.benchXY = { x: bx, y: by };
      for (const i of p.trailCells) if (this.trail[i] === p.pid) this.trail[i] = 0;
      p.trailCells.length = 0; p.trailPts.length = 0; p.trailVer++; p.outside = false;
      p.alive = false; p.benchRespawn = 0;
      this.events.push({ type: 'bench', pid: p.pid, x: p.x, y: p.y, color: p.color });
    } else { p.benchCell = -1; p.benchXY = null; p.benchRespawn = p.respawnT; }
    p.respawnT = -1;
    return true;
  }
  unbench(p) {
    if (!p || p.gone || !p.benched) return false;
    p.benched = false;
    const back = p.benchXY ? this.returnSpot(p) : null;
    if (back) this.place(p, back);
    else p.respawnT = p.benchRespawn < 0 ? -1 : Math.max(0.05, p.benchRespawn); // was between lives, or lost all their land: a normal spawn
    p.benchXY = null; p.benchCell = -1;
    return true;
  }
  // where a benched player comes back: the spot their trail left from if it is still theirs, else the
  // nearest cell of their land; null when they have none left
  returnSpot(p) {
    const w = this.w, own = this.owner, b = p.benchCell;
    if (b >= 0 && own[b] === p.fid) return { x: clamp(p.benchXY.x, b % w + 0.05, b % w + 0.95), y: clamp(p.benchXY.y, ((b / w) | 0) + 0.05, ((b / w) | 0) + 0.95) };
    const f = this.factions[p.fid]; if (!f || f.count <= 0) return null;
    const j = this.nearestOwn(p.fid, b >= 0 ? b : 0);
    return j >= 0 ? { x: j % w + 0.5, y: ((j / w) | 0) + 0.5 } : null;
  }
  // back on the field without claiming anything, facing into their land, with a moment of protection
  place(p, pos) {
    const f = this.factions[p.fid];
    const ang = f && f.maxX >= 0 ? Math.atan2((f.minY + f.maxY + 1) / 2 - pos.y, (f.minX + f.maxX + 1) / 2 - pos.x) : this.rng.range(-Math.PI, Math.PI);
    p.x = p.px = pos.x; p.y = p.py = pos.y;
    p.angle = p.target = isFinite(ang) ? ang : 0;
    p.vx = Math.cos(p.angle) * C.SPEED * 0.5; p.vy = Math.sin(p.angle) * C.SPEED * 0.5;
    p.ex = p.ey = 0; p.alive = true; p.outside = false; p.stormT = 0; p.respawnT = 0;
    p.trailCells.length = 0; p.trailPts.length = 0; p.trailVer++;
    for (const k in p.fx) p.fx[k] = 0;
    p.fx.aegis = 1.5;
    p.cx = Math.floor(p.x); p.cy = Math.floor(p.y); p.lastIn = p.cy * this.w + p.cx;
    p.brain = null;
    this.events.push({ type: 'spawn', pid: p.pid, back: 1 });
  }

  kill(v, killer, cause) {
    if (!v.alive) return;
    v.alive = false;
    v.stats.deaths++;
    const life = this.time - v.stats.lifeStart;
    if (life > v.stats.longestLife) v.stats.longestLife = life;
    for (const i of v.trailCells) if (this.trail[i] === v.pid) this.trail[i] = 0;
    v.trailCells.length = 0; v.trailPts.length = 0; v.trailVer++;
    v.outside = false;
    const f = this.factions[v.fid];
    const pct = f.count / this.claimable;
    if (this.mode.clearOnDeath && !this.mode.teams) this.clearFaction(v.fid);
    if (killer && killer !== v) {
      killer.stats.kills++;
      if (v.nemesis && killer.human) killer.stats.nemesisKills++;
    }
    v.stats.killedBy = killer && killer !== v ? { name: killer.name, pid: killer.pid, isBot: killer.isBot, nemesis: killer.nemesis, color: killer.color, tier: killer.tier, skin: killer.skin } : null;
    this.deathOrder.push(v.pid);
    this.events.push({ type: 'death', pid: v.pid, by: killer ? killer.pid : 0, cause, x: v.x, y: v.y, color: v.color, pct });
    const m = this.mode;
    if (v.isBot) v.respawnT = m.botRespawn ? (m.respawn || this.mode.teams ? 2.2 : this.rng.range(1.5, 4)) : -1;
    else v.respawnT = (m.respawn || this.humanRespawn) ? 3 : -1;
  }

  activateAbility(p) {
    const ab = p.ability, def = ABILITIES[ab.id];
    if (!def || ab.cd > 0 || !p.alive) return false;
    ab.cd = def.cd * p.kit.cd;
    p.stats.abilities++;
    const dur = p.kit.fxDur;
    if (ab.id === 'dash') p.fx.dash = 0.55;
    else if (ab.id === 'shield') p.fx.aegis = Math.max(p.fx.aegis, 2.2);
    else if (ab.id === 'bomb') this.claimDisc(p, p.x, p.y, 3.3);
    else if (ab.id === 'pulse') this.slowAround(p, 10, 2);
    this.events.push({ type: 'ability', pid: p.pid, id: ab.id, x: p.x, y: p.y });
    void dur;
    return true;
  }
  slowAround(p, r, t) {
    for (const q of this.players) if (q && q.alive && q.fid !== p.fid && dist2(q.x, q.y, p.x, p.y) < r * r) q.fx.frost = Math.max(q.fx.frost, t);
  }

  applyPowerup(p, pu) {
    const d = p.kit.fxDur;
    p.stats.powerups++;
    switch (pu.type) {
      case 'surge': p.fx.surge = 4 * d; break;
      case 'aegis': p.fx.aegis = Math.max(p.fx.aegis, 6 * d); break;
      case 'bomb': this.claimDisc(p, p.x, p.y, 4.6); break;
      case 'frost': this.slowAround(p, 13, 3 * d); break;
      case 'star': p.fx.star = 10 * d; break;
      case 'zap': {
        let best = null, bd = 22 * 22;
        for (const q of this.players) {
          if (!q || !q.alive || q.fid === p.fid || !q.outside || q.trailCells.length < 3 || q.fx.aegis > 0) continue;
          const d2 = dist2(q.x, q.y, p.x, p.y); if (d2 < bd) { bd = d2; best = q; }
        }
        if (best) { this.events.push({ type: 'zap', pid: p.pid, to: best.pid, x: p.x, y: p.y, tx: best.x, ty: best.y }); this.kill(best, p, 'zap'); }
        else this.events.push({ type: 'fizzle', pid: p.pid, x: p.x, y: p.y });
        break;
      }
    }
    this.events.push({ type: 'powerup', pid: p.pid, kind: pu.type, x: pu.x, y: pu.y });
  }

  spawnPowerup() {
    const m = this.map, max = clamp(Math.round(this.claimable / 2000 * (m.puRate > 1 ? 2.2 : 1)), 3, 26);
    if (this.powerups.length >= max) return;
    for (let t = 0; t < 40; t++) {
      const i = this.rng.int(0, this.N - 1);
      if (m.solid[i] || this.storm[i] || m.floor[i] === FLOOR_BOOST) continue;
      if (t < 30 && this.owner[i]) continue;
      const x = i % this.w + 0.5, y = ((i / this.w) | 0) + 0.5;
      if (this.powerups.some(u => dist2(u.x, u.y, x, y) < 100)) continue;
      const type = this.rng.weighted(Object.entries(POWERUPS).map(([k, v]) => ({ k, w: v.w }))).k;
      this.powerups.push({ id: this.puSeq++, type, x, y, born: this.time });
      return;
    }
  }

  ranking() {
    const out = [];
    if (this.mode.teams) {
      for (let t = 0; t < this.mode.teams; t++) { const f = this.factions[t + 1]; out.push({ fid: f.fid, team: t, name: f.name, color: f.color, count: f.count, pct: f.count / this.claimable, alive: true }); }
    } else {
      for (const p of this.players) {
        if (!p || p.gone) continue;
        const f = this.factions[p.fid];
        const up = p.alive || p.benched;
        out.push({ pid: p.pid, fid: p.fid, name: p.name, color: p.color, count: up ? f.count : 0, pct: up ? f.count / this.claimable : 0, alive: up, human: p.human, nemesis: p.nemesis, away: p.benched ? 1 : 0 });
      }
    }
    out.sort((a, b) => b.count - a.count || (b.alive - a.alive));
    return out;
  }

  step() {
    const dt = C.TICK;
    this.tick++; this.time += dt;
    const ps = this.players;
    if (typeof Bots !== 'undefined') for (const p of ps) if (p && p.alive && p.isBot) Bots.think(this, p, dt);
    for (const p of ps) {
      if (!p || !p.alive) continue;
      if (p.ability.cd > 0) p.ability.cd -= dt;
      if (p.wantAbility) { p.wantAbility = false; this.activateAbility(p); }
      const tele = Phys.move(p, dt, this.map);
      if (tele) {
        if (p.outside) p.trailPts.push(NaN, NaN, p.x, p.y);
        this.enterCell(p, Math.floor(p.x), Math.floor(p.y));
      } else this.walkCells(p);
      if (p.alive && p.outside) {
        const tp = p.trailPts, n = tp.length;
        if (n < 2 || dist2(tp[n - 2], tp[n - 1], p.x, p.y) > 0.2) tp.push(p.x, p.y);
      }
    }
    this.trailHits();
    this.headCollisions();
    // power-ups
    this.puTimer -= dt;
    if (this.puTimer <= 0) { this.puTimer = this.rng.range(3, 5.5) / (this.map.puRate || 1); this.spawnPowerup(); }
    for (let k = this.powerups.length - 1; k >= 0; k--) {
      const u = this.powerups[k];
      if (this.time - u.born > 45) { this.powerups.splice(k, 1); this.events.push({ type: 'pu-gone', id: u.id }); continue; }
      for (const p of ps) {
        if (!p || !p.alive) continue;
        const r = C.HEAD_R + 0.75 * p.kit.magnet;
        if (dist2(p.x, p.y, u.x, u.y) < r * r) { this.powerups.splice(k, 1); this.applyPowerup(p, u); break; }
      }
    }
    if (this.zone) this.stepZone(dt);
    // respawns
    for (const p of ps) {
      if (!p || p.alive || p.gone || p.respawnT < 0) continue;
      p.respawnT -= dt;
      if (p.respawnT <= 0) {
        // Nobody comes back inside someone's land: bots wait for open ground, people get room made for them.
        let pos = this.spawnPos(p);
        if (!pos && p.human) pos = this.makeRoom(p);
        if (!pos) { p.respawnT = this.rng.range(1, 2); continue; }
        if (p.isBot && (this.modeId === 'classic' || this.mode.persistent) && this.botFactory) {
          const spec = this.botFactory(this, p);
          if (spec) Object.assign(p, { name: spec.name, color: spec.color, skin: spec.skin, trailFx: spec.trailFx, tier: spec.tier, personality: spec.personality, nemesis: spec.nemesis || null, speedMul: (BOT_TIERS[spec.tier] || BOT_TIERS.pro).speed, title: spec.title || '' });
          p.ability.id = spec && spec.ability ? spec.ability : p.ability.id;
          const f = this.factions[p.fid]; f.color = p.color; f.name = p.name; f.skin = p.skin;
          p.stats = { kills: 0, captures: 0, cells: 0, stolen: 0, maxPct: 0, bestCombo: 0, powerups: 0, abilities: 0, deaths: 0, score: 0, bestRank: 99, lifeStart: 0, longestLife: 0, killedBy: null, nemesisKills: 0 };
          this.events.push({ type: 'rename', pid: p.pid });
        }
        this.spawn(p, pos);
      }
    }
    this.tidyLand();
    // stats
    if (this.tick % 15 === 0) {
      const rk = this.ranking();
      rk.forEach((r, idx) => { if (r.pid) { const p = ps[r.pid - 1]; if (p.alive) { if (r.pct > p.stats.maxPct) p.stats.maxPct = r.pct; if (idx + 1 < p.stats.bestRank) p.stats.bestRank = idx + 1; } } });
      if (this.mode.teams) for (const p of ps) if (p && p.alive) { const pct = this.factions[p.fid].count / this.claimable; if (pct > p.stats.maxPct) p.stats.maxPct = pct; }
      this._rank = rk;
    }
    this.checkEnd(dt);
  }

  walkCells(p) {
    const tx = Math.floor(p.x), ty = Math.floor(p.y);
    let cx = p.cx, cy = p.cy, guard = 0;
    if (Math.abs(tx - cx) + Math.abs(ty - cy) > 6) { this.enterCell(p, tx, ty); return; }
    while ((cx !== tx || cy !== ty) && guard++ < 12) {
      const dx = tx - cx, dy = ty - cy;
      if (dx !== 0 && dy !== 0) {
        const bx = dx > 0 ? cx + 1 : cx, by = dy > 0 ? cy + 1 : cy;
        const mx = p.x - p.px, my = p.y - p.py;
        const tX = mx !== 0 ? (bx - p.px) / mx : Infinity, tY = my !== 0 ? (by - p.py) / my : Infinity;
        if (tX < tY) cx += Math.sign(dx); else cy += Math.sign(dy);
      } else if (dx !== 0) cx += Math.sign(dx); else cy += Math.sign(dy);
      this.enterCell(p, cx, cy);
      if (!p.alive) return;
    }
  }

  headCollisions() {
    const ps = this.players, R = C.HEAD_R * 2;
    for (let a = 0; a < ps.length; a++) {
      const A = ps[a]; if (!A || !A.alive) continue;
      for (let b = a + 1; b < ps.length; b++) {
        const B = ps[b]; if (!B || !B.alive) continue;
        const d2 = dist2(A.x, A.y, B.x, B.y);
        if (d2 >= R * R) continue;
        const d = Math.sqrt(d2) || 0.001, nx = (B.x - A.x) / d, ny = (B.y - A.y) / d, pen = (R - d) / 2;
        const bump = () => {
          A.x -= nx * pen; A.y -= ny * pen; B.x += nx * pen; B.y += ny * pen;
          const rv = (B.vx - A.vx) * nx + (B.vy - A.vy) * ny;
          if (rv < 0) { A.vx += rv * nx * 0.6; A.vy += rv * ny * 0.6; B.vx -= rv * nx * 0.6; B.vy -= rv * ny * 0.6; }
        };
        if (A.fid === B.fid) { bump(); continue; }
        const aIn = !A.outside, bIn = !B.outside;
        if (aIn && bIn) { bump(); continue; }
        if (aIn) { if (B.fx.aegis > 0) bump(); else this.kill(B, A, 'clash'); continue; }
        if (bIn) { if (A.fx.aegis > 0) bump(); else this.kill(A, B, 'clash'); continue; }
        const sa = A.fx.aegis > 0, sb = B.fx.aegis > 0;
        if (sa && sb) { bump(); continue; }
        if (sa) { this.kill(B, A, 'clash'); continue; }
        if (sb) { this.kill(A, B, 'clash'); continue; }
        const ca = this.factions[A.fid].count, cb = this.factions[B.fid].count;
        if (ca > cb) this.kill(B, A, 'clash');
        else if (cb > ca) this.kill(A, B, 'clash');
        else { this.kill(A, B, 'clash'); this.kill(B, A, 'clash'); }
      }
    }
  }

  stepZone(dt) {
    const z = this.zone;
    const t = clamp((this.time - z.t0) / (z.t1 - z.t0), 0, 1);
    const e = t * t * (3 - 2 * t);
    z.r = lerp(z.r0, z.rMin, e);
    const r2 = z.r * z.r;
    while (this.zoneK < this.zoneCells.length && this.zoneD[this.zoneCells[this.zoneK]] > r2) {
      const i = this.zoneCells[this.zoneK++];
      this.storm[i] = 1;
      if (this.owner[i]) this.setOwner(i, 0);
    }
    for (const p of this.players) {
      if (!p || !p.alive) continue;
      if (dist2(p.x, p.y, z.cx, z.cy) > r2) { p.stormT += dt; if (p.stormT > 1.4) this.kill(p, null, 'storm'); }
      else p.stormT = Math.max(0, p.stormT - dt * 2);
    }
    // swallowed by the storm
    for (const p of this.players) if (p && p.alive && this.factions[p.fid].count <= 0) this.kill(p, null, 'storm');
    // stepped away and the storm took every cell they had: they are out like anyone else
    for (const p of this.players) if (p && p.benched && !p.gone && this.factions[p.fid].count <= 0) { p.benched = false; p.alive = true; this.kill(p, null, 'storm'); }
  }

  checkEnd(dt) {
    if (this.over) return;
    const m = this.mode, ps = this.players.filter(p => p && !p.gone);
    const humans = ps.filter(p => p.human);
    let end = null;
    if (this.timer) {
      this.timeLeft -= dt;
      if (this.timeLeft <= 0) end = 'time';
    }
    if (m.persistent) { // anyone, bot or player, who owns the whole arena wins it; nothing else ends it
      for (const p of ps) if (p.alive && this.factions[p.fid].count / this.claimable >= m.win) { end = 'domination'; this.winner = p.pid; break; }
      if (end) this.finish(end);
      return;
    }
    if (m.win && !this.humanRespawn) {
      for (const p of humans) if (p.alive && this.factions[p.fid].count / this.claimable >= m.win) end = 'domination';
    }
    if (this.objective && this.objective.check) { const r = this.objective.check(this); if (r) end = r; }
    if (!end && humans.length && !this.humanRespawn && !m.respawn) {
      if (humans.every(p => !p.alive && !p.benched && p.respawnT < 0)) end = 'dead';
    }
    if (!end && (m.id === 'royale' || m.id === 'duel')) {
      const alive = ps.filter(p => p.alive || p.benched);
      if (alive.length <= 1 && ps.length > 1) end = 'last';
    }
    if (end) this.finish(end);
  }

  finish(reason) {
    if (this.over) return;
    this.over = true;
    const rk = this.ranking();
    let order;
    if (this.mode.id === 'royale') {
      const alive = this.players.filter(p => p && !p.gone && (p.alive || p.benched)).sort((a, b) => this.factions[b.fid].count - this.factions[a.fid].count).map(p => p.pid);
      order = alive.concat(this.deathOrder.slice().reverse().filter((v, i, a) => a.indexOf(v) === i && !alive.includes(v)));
    } else order = rk.filter(r => r.pid).map(r => r.pid);
    this.result = { reason, ranking: rk, order, winnerTeam: this.mode.teams ? rk[0].team : -1, winner: this.winner || 0 };
    this.events.push({ type: 'over', reason });
  }
}
