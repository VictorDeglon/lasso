// ---------- bot AI (no DOM) ----------
// Bots steer with the same physics as players. They plan rectangular loops out of their land,
// watch rivals against their own distance home, hunt exposed trails and avoid walls / own trail.
// What keeps them beatable: reaction delay, aim noise, greed and the odd blunder, per tier.

const Bots = {
  brain(world, p) {
    const base = BOT_TIERS[p.tier] || BOT_TIERS.pro;
    const per = PERSONALITIES[p.personality] || PERSONALITIES.balanced;
    const t = Object.assign({}, base);
    t.depth = [base.depth[0] * per.depth, base.depth[1] * per.depth];
    t.width = [base.width[0] * Math.sqrt(per.depth), base.width[1] * Math.sqrt(per.depth)];
    t.safety = base.safety * per.safety; t.aggro = base.aggro * per.aggro; t.noise = base.noise * per.noise;
    if (p.nemesis) { t.safety *= 1.06; t.aggro *= 1.15; t.react *= 0.85; t.noise *= 0.7; }
    const cfg = world.botCfg; // from Settings: difficulty sharpens reactions, aggression sets how often they go for cuts
    if (cfg) { t.react *= cfg.react; t.noise *= cfg.noise; t.blunder *= cfg.blunder; t.aggro *= cfg.aggro; t.aware *= cfg.aware; }
    return { T: t, wpBest: 1e9, wpT: 0, mode: 'plan', wps: [], wi: 0, timer: world.rng.range(0, t.react), goal: null, wob: 0, wobT: 0, blunderT: 0, homeDist: 0, homeAng: 0, steerT: 0, huntPid: 0, stuckT: 0, lastD: 0 };
  },

  think(world, p, dt) {
    if (!p.brain) p.brain = this.brain(world, p);
    const b = p.brain, T = b.T, rng = world.rng;
    b.timer -= dt;
    if (b.blunderT > 0) b.blunderT -= dt;
    else if (rng.chance(T.blunder * dt)) b.blunderT = rng.range(0.6, 1.4);
    if (b.timer <= 0) {
      b.timer = T.react * rng.range(0.8, 1.2);
      this.decide(world, p, b, T);
    }
    // aim wobble: a slowly drifting error, bigger for weaker tiers
    b.wobT -= dt;
    if (b.wobT <= 0) { b.wobT = rng.range(0.25, 0.7); b.wobTarget = rng.range(-1, 1) * T.noise; }
    b.wob = lerp(b.wob, b.wobTarget || 0, 1 - Math.exp(-4 * dt));
    // orbit detector: if we have turned more than ~1.4 laps one way recently, straighten out
    const da = angDiff(b.lastAng ?? p.angle, p.angle); b.lastAng = p.angle;
    b.spin = (b.spin || 0) * Math.exp(-dt / 1.6) + da;
    if (Math.abs(b.spin) > TAU * 0.85 && p.outside) { b.straightT = 0.45; b.spin = 0; }
    b.steerT -= dt;
    if (b.straightT > 0) { b.straightT -= dt; p.target = this.avoid(world, p, p.angle, b); return; }
    if (b.steerT <= 0 && b.goal) {
      b.steerT = 0.05;
      let want = Math.atan2(b.goal.y - p.y, b.goal.x - p.x);
      // A target inside our turning circle can never be reached by turning toward it
      // (that is how you orbit into your own trail). Hold course until it is reachable.
      const turnDir = Math.sign(angDiff(p.angle, want));
      if (turnDir) {
        const r = (C.SPEED * p.speedMul) / (C.TURN * p.kit.turn) * 1.08;
        const ox = p.x + Math.cos(p.angle + turnDir * Math.PI / 2) * r, oy = p.y + Math.sin(p.angle + turnDir * Math.PI / 2) * r;
        if (dist2(ox, oy, b.goal.x, b.goal.y) < r * r * 0.92) want = p.angle;
      }
      p.target = this.avoid(world, p, want + b.wob, b);
    }
  },

  decide(world, p, b, T) {
    const own = world.owner, w = world.w;
    const here = own[p.cy * w + p.cx] === p.fid;
    if (!p.outside && here) {
      if (b.mode !== 'out' || !b.wps.length || b.wi >= b.wps.length) this.plan(world, p, b, T);
      this.follow(p, b);
      return;
    }
    // outside: find the way home first
    const home = this.homeRay(world, p, T);
    b.homeDist = home ? home.d : 60; b.home = home;
    const danger = b.blunderT > 0 ? 0 : this.danger(world, p, b, T);
    const trailLong = p.trailCells.length > T.maxTrail * (1 + Math.min(1.5, world.factions[p.fid].count / 4000));
    if (danger > 0 || trailLong || b.mode === 'return') {
      b.mode = 'return';
      if (home) b.goal = { x: home.x, y: home.y };
      if (danger > 1.6 && p.ability.cd <= 0 && world.rng.chance(T.ability)) {
        if (p.ability.id === 'dash' && b.homeDist < 9) p.wantAbility = true;
        else if (p.ability.id === 'shield' || p.ability.id === 'bomb') p.wantAbility = true;
        else if (p.ability.id === 'pulse') p.wantAbility = true;
      }
      return;
    }
    const hunt = this.findHunt(world, p, b, T);
    if (hunt) {
      b.mode = 'hunt'; b.goal = hunt; b.huntPid = hunt.pid;
      if (p.ability.cd <= 0 && p.ability.id === 'dash' && dist2(p.x, p.y, hunt.x, hunt.y) < 36 && world.rng.chance(T.ability)) p.wantAbility = true;
      return;
    }
    if (b.mode === 'hunt') { b.mode = 'return'; if (home) b.goal = { x: home.x, y: home.y }; return; }
    this.follow(p, b);
    if (b.wi >= b.wps.length) { b.mode = 'return'; if (home) b.goal = { x: home.x, y: home.y }; }
  },

  follow(p, b) {
    while (b.wi < b.wps.length) {
      const wp = b.wps[b.wi], d2 = dist2(p.x, p.y, wp.x, wp.y);
      const behind = Math.cos(p.angle) * (wp.x - p.x) + Math.sin(p.angle) * (wp.y - p.y) < 0;
      if (d2 < 7.5 || (behind && d2 < 20)) { b.wi++; b.wpBest = 1e9; b.wpT = 0; continue; }
      // no closer for a good while (pinned on an edge, or circling it): give up on this one
      if (d2 < (b.wpBest ?? 1e9) - 0.5) { b.wpBest = d2; b.wpT = 0; }
      else if ((b.wpT = (b.wpT || 0) + (b.T ? b.T.react : 0.25)) > 1.4) { b.wi++; b.wpBest = 1e9; b.wpT = 0; continue; }
      break;
    }
    if (b.wi < b.wps.length) b.goal = b.wps[b.wi];
  },
  // keep a waypoint where a head can actually go: slide it in from the soft edge
  inside(world, wp) {
    const m = world.map;
    if (!m.field) return wp;
    for (let k = 0; k < 8; k++) {
      const f = Maps.field(m, wp.x, wp.y);
      if (f >= 1.3) break;
      const e = 0.3, gx = Maps.field(m, wp.x + e, wp.y) - Maps.field(m, wp.x - e, wp.y), gy = Maps.field(m, wp.x, wp.y + e) - Maps.field(m, wp.x, wp.y - e), gl = Math.hypot(gx, gy) || 1;
      wp.x += gx / gl * (1.4 - f); wp.y += gy / gl * (1.4 - f);
    }
    return wp;
  },

  plan(world, p, b, T) {
    const rng = world.rng, f = world.factions[p.fid];
    const size = Math.sqrt(Math.max(30, f.count));
    const grow = clamp(size / 9, 1, 2.4);
    let best = null;
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + rng.range(-0.2, 0.2);
      const ex = this.exitPoint(world, p, a, 40);
      if (!ex) continue;
      const depth = rng.range(T.depth[0], T.depth[1]) * grow, width = rng.range(T.width[0], T.width[1]) * grow;
      const room = this.room(world, p, ex.x, ex.y, a, depth);
      if (room < 1.4) continue; // a shallow strip along the edge is still worth a quick loop
      const side = rng.chance(0.5) ? 1 : -1;
      const pa = a + side * Math.PI / 2;
      let value = 0, threat = 0;
      for (let s = 0; s < 6; s++) {
        const u = (s % 3 + 0.5) / 3, v = (Math.floor(s / 3) + 0.5) / 2;
        const sx = ex.x + Math.cos(a) * Math.min(depth, room) * u + Math.cos(pa) * width * v;
        const sy = ex.y + Math.sin(a) * Math.min(depth, room) * u + Math.sin(pa) * width * v;
        const cx = sx | 0, cy = sy | 0;
        if (cx < 0 || cy < 0 || cx >= world.w || cy >= world.h) continue;
        const i = cy * world.w + cx;
        if (world.map.solid[i]) continue;
        const o = world.owner[i];
        value += o === p.fid ? 0 : o ? 1 + 0.6 * T.aggro : 1;
        if (world.gold && world.gold[i]) value += 1.5;
      }
      for (const q of world.players) {
        if (!q || !q.alive || q.fid === p.fid) continue;
        const d = Math.sqrt(dist2(q.x, q.y, ex.x + Math.cos(a) * depth * 0.5, ex.y + Math.sin(a) * depth * 0.5));
        if (d < T.aware) threat += (T.aware - d) / T.aware;
      }
      for (const u of world.powerups) if (dist2(u.x, u.y, ex.x, ex.y) < 225) value += 1.5;
      const score = value - threat * 2.2 * T.safety - ex.d * 0.12 + rng.range(0, 1.2);
      if (!best || score > best.score) best = { score, a, pa, ex, depth: Math.min(depth, room), width, side };
    }
    b.wi = 0; b.mode = 'out';
    if (!best) { // no clear loop from here: head for the nearest open ground and take a small bite of it
      const t = this.nearestOpen(world, p);
      if (!t) { b.wps = [{ x: world.map.cx + rng.range(-10, 10), y: world.map.cy + rng.range(-10, 10) }]; return; }
      const a = Math.atan2(t.y - p.y, t.x - p.x), side = rng.chance(0.5) ? 1 : -1, pa = a + side * Math.PI / 2;
      b.wps = [{ x: t.x, y: t.y }, { x: t.x + Math.cos(pa) * 3, y: t.y + Math.sin(pa) * 3 }, { x: t.x + Math.cos(pa) * 3 - Math.cos(a) * 3, y: t.y + Math.sin(pa) * 3 - Math.sin(a) * 3 }].map(wp => this.inside(world, wp));
      b.wpBest = 1e9; b.wpT = 0;
      return;
    }
    const { a, pa, ex, depth, width } = best;
    const ca = Math.cos(a), sa = Math.sin(a), cp = Math.cos(pa), sp = Math.sin(pa);
    b.wps = [
      { x: ex.x - ca * 0.5, y: ex.y - sa * 0.5 },
      { x: ex.x + ca * depth, y: ex.y + sa * depth },
      { x: ex.x + ca * depth + cp * width, y: ex.y + sa * depth + sp * width },
      { x: ex.x + cp * width - ca * 2, y: ex.y + sp * width - sa * 2 },
    ].map(wp => this.inside(world, wp));
    b.wpBest = 1e9; b.wpT = 0;
  },

  // breadth-first over the grid for the closest cell nobody on our side owns
  nearestOpen(world, p) {
    const w = world.w, h = world.h, own = world.owner, solid = world.map.solid, start = p.cy * w + p.cx;
    const seen = this._seen && this._seen.length === w * h ? this._seen : (this._seen = new Uint32Array(w * h));
    const stamp = (this._stamp = (this._stamp || 0) + 1);
    const q = this._q || (this._q = new Int32Array(8000));
    let qh = 0, qt = 0; q[qt++] = start; seen[start] = stamp;
    while (qh < qt) {
      const c = q[qh++];
      if (own[c] !== p.fid && !solid[c] && !world.storm[c]) return { x: c % w + 0.5, y: ((c / w) | 0) + 0.5 };
      const x = c % w;
      const nb = [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c >= w ? c - w : -1, c < w * (h - 1) ? c + w : -1];
      for (const j of nb) if (j >= 0 && seen[j] !== stamp && !solid[j] && qt < q.length) { seen[j] = stamp; q[qt++] = j; }
    }
    return null;
  },

  exitPoint(world, p, a, maxD) {
    const ca = Math.cos(a), sa = Math.sin(a), w = world.w;
    for (let d = 0; d < maxD; d += 0.8) {
      const x = p.x + ca * d, y = p.y + sa * d, cx = x | 0, cy = y | 0;
      if (cx < 0 || cy < 0 || cx >= w || cy >= world.h) return null;
      const i = cy * w + cx;
      if (world.map.solid[i]) return null;
      if (world.owner[i] !== p.fid) return { x, y, d };
    }
    return null;
  },

  room(world, p, x0, y0, a, maxD) {
    const ca = Math.cos(a), sa = Math.sin(a), w = world.w;
    for (let d = 0; d < maxD + 3; d += 0.8) {
      const cx = (x0 + ca * d) | 0, cy = (y0 + sa * d) | 0;
      if (cx < 0 || cy < 0 || cx >= w || cy >= world.h) return d - 3;
      const i = cy * w + cx;
      if (world.map.solid[i]) return d - 1.3; // soft edges: we can run right along them
      if (world.storm[i]) return d - 3;
      if (world.map.holes.length) for (const h of world.map.holes) if (dist2(cx, cy, h.x, h.y) < 25) return d - 3;
      if (world.zone && dist2(cx, cy, world.zone.cx, world.zone.cy) > (world.zone.r - 3) ** 2) return d - 3;
    }
    return maxD;
  },

  // Rays toward home (crossing our own trail is harmless, so the shortest clear ray wins).
  homeRay(world, p, T) {
    const w = world.w, own = world.owner, solid = world.map.solid;
    let best = null;
    const n = 24;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * TAU;
      const ca = Math.cos(a), sa = Math.sin(a);
      for (let d = 0.8; d < 70; d += 0.7) {
        const x = p.x + ca * d, y = p.y + sa * d, cx = x | 0, cy = y | 0;
        if (cx < 0 || cy < 0 || cx >= w || cy >= world.h) break;
        const i = cy * w + cx;
        if (solid[i]) break;
        if (own[i] === p.fid) {
          const turn = Math.abs(angDiff(p.angle, a));
          const cost = d + turn * 2.2;
          if (!best || cost < best.cost) best = { x: x + ca * 1.2, y: y + sa * 1.2, d, a, cost };
          break;
        }
      }
    }
    return best;
  },

  danger(world, p, b, T) {
    const sp = C.SPEED * p.speedMul;
    const myTime = (b.homeDist + 1.5) / sp + T.margin * 0.5;
    const pts = p.trailPts, aw = T.aware * (world.map.night ? 0.7 : 1); // night: bots see less too
    let worst = 0;
    for (const q of world.players) {
      if (!q || !q.alive || q.fid === p.fid || q === p) continue;
      const dh = dist2(q.x, q.y, p.x, p.y);
      if (dh > aw * aw * 1.6) continue;
      let dmin = dh;
      for (let i = 0; i < pts.length; i += 6) { if (pts[i] !== pts[i]) continue; const d = dist2(q.x, q.y, pts[i], pts[i + 1]); if (d < dmin) dmin = d; }
      const qs = C.SPEED * q.speedMul * (q.fx.surge > 0 ? C.SURGE : 1);
      const theirTime = Math.sqrt(dmin) / qs;
      if (p.fx.aegis > myTime) continue;
      const ratio = (myTime * T.safety) / Math.max(0.05, theirTime);
      if (ratio > worst) worst = ratio;
    }
    return worst > 1 ? worst : 0;
  },

  findHunt(world, p, b, T) {
    if (T.aggro <= 0) return null;
    const sp = C.SPEED * p.speedMul, cfg = world.botCfg, cap = cfg ? cfg.hunters : 2;
    // how many bots are already chasing each target: nobody gets swarmed by the whole lobby
    const chasing = {};
    for (const o of world.players) if (o && o !== p && o.alive && o.brain && o.brain.mode === 'hunt' && o.brain.huntPid) chasing[o.brain.huntPid] = (chasing[o.brain.huntPid] || 0) + 1;
    let best = null;
    for (const q of world.players) {
      if (!q || !q.alive || q.fid === p.fid || !q.outside || q.trailCells.length < 5 || q.fx.aegis > 0) continue;
      if (!p.nemesis && (chasing[q.pid] || 0) >= (q.human ? cap : cap + 1)) continue;
      if (dist2(q.x, q.y, p.x, p.y) > T.aware * T.aware * (world.map.night ? 1 : 2)) continue;
      const tp = q.trailPts;
      let bi = -1, bd = 1e9;
      for (let i = 0; i < tp.length - 6; i += 2) { if (tp[i] !== tp[i]) continue; const d = dist2(tp[i], tp[i + 1], p.x, p.y); if (d < bd) { bd = d; bi = i; } }
      if (bi < 0) continue;
      const myT = Math.sqrt(bd) / sp;
      const theirHome = Math.min(Math.sqrt(dist2(q.x, q.y, tp[0], tp[1])), q.brain && q.brain.homeDist ? q.brain.homeDist : 99);
      const theirT = theirHome / (C.SPEED * q.speedMul);
      if (myT < theirT * T.aggro && myT < 2.6 + T.aggro && myT + (b.homeDist || 0) / sp * 0.4 < 4.5) {
        // a long trail is a bigger prize; aim a little past the line so the head runs right through it
        const score = theirT - myT + Math.min(1.5, q.trailCells.length / 60) + (p.nemesis && q.human ? 2 : 0);
        const d = Math.sqrt(bd) || 1, ox = (tp[bi] - p.x) / d, oy = (tp[bi + 1] - p.y) / d;
        if (!best || score > best.score) best = { x: tp[bi] + ox * 1.6, y: tp[bi + 1] + oy * 1.6, score, pid: q.pid };
      }
    }
    return best;
  },

  // Pick the heading closest to `want` whose short look-ahead is clear of walls, holes,
  // the storm, our own old trail, and (when outside) rival heads sitting in their land.
  avoid(world, p, want, b) {
    const offs = [0, 0.3, -0.3, 0.6, -0.6, 0.95, -0.95, 1.35, -1.35, 1.8, -1.8, 2.4, -2.4, 3.0];
    const look = 3.2 + C.SPEED * p.speedMul * 0.32;
    // while our trail is out, a rival head sitting safe in its own land is a wall: ramming it pops us
    this._heads = null;
    if (p.outside) for (const q of world.players) {
      if (!q || q === p || !q.alive || q.fid === p.fid || q.outside) continue;
      if (dist2(q.x, q.y, p.x, p.y) < (look + 3) * (look + 3)) (this._heads || (this._heads = [])).push(q.x, q.y);
    }
    for (const o of offs) {
      const a = want + o;
      if (this.clear(world, p, a, look)) return a;
    }
    // nothing is clear: take the side with the most room, nearest the way we want. Measured without the
    // side clearance: right beside a wall that rule blocks every heading, and the tie went into the wall.
    let bestA = want, bestR = -1;
    for (let k = 0; k <= 6; k++) for (const sg of k && k < 6 ? [1, -1] : [1]) {
      const a = want + sg * (k / 12) * TAU, r = this.clearLen(world, p, a, 14, true);
      if (r > bestR + 0.01) { bestR = r; bestA = a; }
    }
    return bestA;
  },
  clear(world, p, a, look) { return this.clearLen(world, p, a, look) >= look; },
  clearLen(world, p, a, look, loose) {
    const w = world.w, ca = Math.cos(a), sa = Math.sin(a), solid = world.map.solid;
    for (let d = 0.7; d <= look; d += 0.55) {
      const x = p.x + ca * d, y = p.y + sa * d, cx = x | 0, cy = y | 0;
      if (cx < 1 || cy < 1 || cx >= w - 1 || cy >= world.h - 1) return d;
      const i = cy * w + cx;
      if (solid[i]) return d;
      // keep a little clearance from walls sideways
      if (!loose && d < 2.5 && (solid[i + 1] === SOLID_WALL || solid[i - 1] === SOLID_WALL || solid[i + w] === SOLID_WALL || solid[i - w] === SOLID_WALL) && d < 1.3) return d;
      for (const h of world.map.holes) if (dist2(x, y, h.x, h.y) < (h.core + 2.4) ** 2) return d;
      const H = this._heads; if (H) for (let k = 0; k < H.length; k += 2) if (dist2(x, y, H[k], H[k + 1]) < 2.6) return d;
      if (world.zone && dist2(x, y, world.zone.cx, world.zone.cy) > (world.zone.r - 1.5) ** 2) return d;
    }
    return look + 1;
  },
};
