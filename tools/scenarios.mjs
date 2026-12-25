// Hand-built boards for the land rules: islands, holes, spawning only on open ground, and combos.
import { World, Maps, MAPS, C, Bots } from './sim-shim.mjs';
import { scan, watch } from './checks.mjs';

let fails = 0;
const ok = (cond, what) => { console.log(`${cond ? 'pass' : 'FAIL'}  ${what}`); if (!cond) fails++; };

// a small open board with two parked players
function board(mode = 'classic', size = 80) {
  const def = MAPS.find(m => m.id === 'first-loop');
  const map = Maps.build({ ...def, seed: 1, size });
  const w = new World({ map, mode, seed: 1 });
  const a = w.addPlayer({ name: 'A', isBot: true }), b = w.addPlayer({ name: 'B', isBot: true });
  for (const p of [a, b]) { w.clearFaction(p.fid); p.outside = false; }
  return { w, a, b, map };
}
const at = (w, x, y) => y * w.w + x;
const park = (w, p, x, y) => { p.x = p.px = x + 0.5; p.y = p.py = y + 0.5; p.cx = x; p.cy = y; p.lastIn = at(w, x, y); };
const rect = (w, p, x0, y0, x1, y1) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!w.map.solid[at(w, x, y)]) w.setOwner(at(w, x, y), p.fid); };
const owned = (w, p, x0, y0, x1, y1) => { let n = 0; for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (w.owner[at(w, x, y)] === p.fid) n++; return n; };

{ // a band cut in two: A keeps the side A stands in
  const { w, a, b } = board();
  rect(w, a, 20, 30, 60, 36); park(w, a, 25, 33);
  rect(w, b, 40, 25, 42, 40); park(w, b, 41, 26);
  w.tidyLand();
  ok(owned(w, a, 20, 30, 39, 36) === 20 * 7 && owned(w, a, 43, 30, 60, 36) === 0, 'cut band: the far side goes blank, the side you stand in stays');
  ok(scan(w).length === 0, 'cut band: board scan is clean');
}
{ // out on a trail when the cut lands: A keeps the side A set out from
  const { w, a, b } = board();
  rect(w, a, 20, 30, 60, 36); park(w, a, 58, 33); a.outside = true; a.x = 58.5; a.y = 45.5; a.cx = 58; a.cy = 45;
  rect(w, b, 40, 25, 42, 40); park(w, b, 41, 26);
  w.tidyLand();
  ok(owned(w, a, 43, 30, 60, 36) > 0 && owned(w, a, 20, 30, 39, 36) === 0, 'cut while out: keeps the side you left from');
}
{ // land touching only at a corner is not attached (it draws as a pinch): the far piece goes
  const { w, a } = board();
  rect(w, a, 20, 20, 25, 25); rect(w, a, 26, 26, 30, 30); park(w, a, 22, 22);
  w.splitQ.add(a.fid); w.tidyLand();
  ok(owned(w, a, 26, 26, 30, 30) === 0 && owned(w, a, 20, 20, 25, 25) === 36, 'land touching only at a corner is cut off');
}
{ // a scrap of someone else's land inside your ring fills too, unless they are standing in it
  const { w, a, b } = board();
  rect(w, a, 20, 20, 40, 40); park(w, a, 22, 22);
  for (let y = 26; y <= 34; y++) for (let x = 26; x <= 34; x++) w.setOwner(at(w, x, y), 0);
  rect(w, b, 29, 29, 31, 31); park(w, b, 60, 60); b.alive = false; // B is gone from there
  w.tidyLand();
  ok(owned(w, a, 26, 26, 34, 34) === 81, 'a pocket holding a scrap nobody stands in fills completely');
}
{ // a blank pocket inside A's land fills; one with a gap to the outside does not; one on the map edge does not
  const { w, a } = board();
  rect(w, a, 20, 20, 40, 40); park(w, a, 22, 22);
  for (let y = 28; y <= 32; y++) for (let x = 28; x <= 32; x++) w.setOwner(at(w, x, y), 0);
  w.tidyLand();
  ok(owned(w, a, 28, 28, 32, 32) === 25, 'a hole ringed by your land fills in');
  for (let y = 28; y <= 32; y++) for (let x = 28; x <= 40; x++) w.setOwner(at(w, x, y), 0); // channel out the right side
  w.tidyLand();
  ok(owned(w, a, 28, 28, 32, 32) === 0, 'a pocket with a way out stays blank');
  ok(scan(w).length === 0, 'pockets: board scan is clean');
}
{ // a land grant (bomb power-up, spawn disc) that closes a gap into a pocket fills it at once (arena soak, seed 245561522)
  const { w, a } = board();
  rect(w, a, 20, 20, 40, 30); park(w, a, 22, 22);
  for (let y = 26; y <= 30; y++) w.setOwner(at(w, 30, y), 0); // a slot open to the south
  w.tidyLand();
  ok(owned(w, a, 30, 26, 30, 30) === 0, 'a slot with a way out stays blank');
  w.tick = 1; // not a tick when the round-robin check looks at A
  w.claimDisc(a, 30.5, 33, 2); // covers the slot's mouth, not the slot
  w.tidyLand();
  ok(owned(w, a, 30, 26, 30, 30) === 5, 'a power-up disc that seals a slot fills it the same tick');
  ok(scan(w).length === 0, 'sealed slot: board scan is clean');
}
{ // a pocket that holds someone else's land is not yours: only the blank cells around it fill
  const { w, a, b } = board();
  rect(w, a, 20, 20, 40, 40); park(w, a, 22, 22);
  for (let y = 26; y <= 34; y++) for (let x = 26; x <= 34; x++) w.setOwner(at(w, x, y), 0);
  rect(w, b, 29, 29, 31, 31); park(w, b, 30, 30);
  w.tidyLand();
  ok(owned(w, b, 29, 29, 31, 31) === 9 && owned(w, a, 26, 26, 34, 34) === 81 - 9, 'enclosed rival land is left alone, the blank around it fills');
}
{ // no room: a bot waits, a person gets a bot sent home to make space, and nobody lands on land
  const { w, a, b, map } = board('arena', 70);
  for (const p of [a, b]) w.removePlayer(p);
  const bots = [];
  for (let k = 0; k < 6; k++) bots.push(w.addPlayer({ name: 'Bot' + k, isBot: true }));
  // share the whole board out between the bots
  const cols = Math.ceil(w.w / bots.length);
  for (let i = 0; i < w.N; i++) { if (map.solid[i]) continue; const x = i % w.w, y = (i / w.w) | 0; const p = bots[Math.min(bots.length - 1, Math.floor(x / cols))]; w.setOwner(i, p.fid); }
  for (const p of bots) { const x = Math.min(w.w - 3, Math.floor(w.factions[p.fid].minX + cols / 2)); const y = Math.floor(w.h / 2); park(w, p, x, y); }
  const late = w.addPlayer({ name: 'Late bot', isBot: true });
  ok(late && !late.alive && late.respawnT > 0, 'full board: a new bot waits for open ground');
  const before = bots.filter(p => !p.gone).length;
  const you = w.addPlayer({ name: 'You' });
  const i = at(w, Math.floor(you.x), Math.floor(you.y));
  ok(you.alive && bots.filter(p => !p.gone).length < before, 'full board: a person gets in and a bot is sent home');
  let clean = true; for (let y = -3; y <= 3; y++) for (let x = -3; x <= 3; x++) { const j = i + y * w.w + x; const o = w.owner[j]; if (o && o !== you.fid) clean = false; }
  ok(clean, 'full board: the person lands on ground nobody else owns');
  const wt = watch(w);
  for (let t = 0; t < 5 * 60; t++) { w.step(); wt.events(); w.events.length = 0; }
  ok(late.alive && wt.probs.length === 0, 'full board: the waiting bot comes in once the freed strip is open ground, and not on anyone\'s land');
}
{ // combos: nibbles never raise one
  const { w } = board();
  ok(w.comboMin() >= 14, `combo needs at least ${w.comboMin()} cells on this board`);
}
{ // a bot pinned on a rock with its home straight behind it: it slides off and goes around instead of shaking in place
  // (soak seed 902661762: from a spot just beside a wall every look-ahead read as blocked, so the bot kept aiming
  // into the rock, and a head pushing square into a wall flipped its slide direction every tick)
  const def = MAPS.find(m => m.id === 'four-leaf');
  let tried = 0, moved = 0, still = 0, home = 0; const bad = [];
  for (let seed = 1; seed <= 3; seed++) {
    const map = Maps.build({ ...def, seed, size: C.MAP_SIZE }), W = map.w, H = map.h, solid = map.solid;
    // rocks: wall pieces that do not touch the outer wall
    const seen = new Uint8Array(W * H), rocks = [];
    for (let i = 0; i < W * H; i++) {
      if (!solid[i] || seen[i]) continue;
      const q = [i], cells = []; seen[i] = 1; let edge = false;
      while (q.length) { const c = q.pop(); cells.push(c); const x = c % W, y = (c / W) | 0; if (x === 0 || y === 0 || x === W - 1 || y === H - 1) edge = true;
        for (const j of [x > 0 ? c - 1 : -1, x < W - 1 ? c + 1 : -1, y > 0 ? c - W : -1, y < H - 1 ? c + W : -1]) if (j >= 0 && solid[j] && !seen[j]) { seen[j] = 1; q.push(j); } }
      if (!edge && cells.length >= 12) rocks.push(cells);
    }
    for (const r of rocks) {
      let x0 = 1e9, x1 = -1, y0 = 1e9, y1 = -1;
      for (const c of r) { const x = c % W, y = (c / W) | 0; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      // every column of the rock, from above (home below) and from below (home above), resting on the soft edge
      for (let cx = x0 + 1; cx < x1; cx++) for (const dir of [1, -1]) {
        let edgeY = -1; for (const c of r) if (c % W === cx) { const y = (c / W) | 0; if (edgeY < 0 || (dir > 0 ? y < edgeY : y > edgeY)) edgeY = y; }
        const hy = dir > 0 ? y1 + 3 : y0 - 6; if (hy < 1 || hy + 3 >= H || solid[hy * W + cx] || solid[(hy + 3) * W + cx]) continue;
        let y = dir > 0 ? edgeY - 1.5 : edgeY + 2.5;
        if (Maps.field(map, cx + 0.5, y) <= C.HEAD_R) continue;
        while (Maps.field(map, cx + 0.5, y + dir * 0.02) > C.HEAD_R + 0.001) y += dir * 0.02;
        const w = new World({ map, mode: 'classic', seed });
        const b = w.addPlayer({ name: 'Rocky', isBot: true }); if (!b) continue;
        w.clearFaction(b.fid);
        for (let yy = hy; yy <= hy + 3; yy++) for (let x = cx - 3; x <= cx + 3; x++) if (!solid[yy * W + x]) w.setOwner(yy * W + x, b.fid);
        b.x = b.px = cx + 0.5; b.y = b.py = y; b.cx = cx; b.cy = y | 0; b.lastIn = hy * W + cx;
        b.outside = true; b.angle = b.target = dir * Math.PI / 2; b.vx = 0; b.vy = dir * C.SPEED;
        Bots.think(w, b, C.TICK); b.brain.mode = 'return'; b.brain.goal = { x: cx + 0.5, y: hy + 1.5 };
        tried++;
        const t = watch(w), sx = b.x, sy = b.y; let gone = false, back = false;
        for (let k = 0; k < 60 * 6 && b.alive; k++) {
          w.step(); t.events();
          if (k === 89) gone = Math.hypot(b.x - sx, b.y - sy) > 1.5;
          if (!b.outside) { back = true; if (k < 89) gone = true; break; }
          w.events.length = 0; w.changes.length = 0; w.dirty.clear();
        }
        if (gone) moved++; else bad.push(`seed ${seed} col ${cx} ${dir > 0 ? 'top' : 'bottom'} y ${y.toFixed(2)}`);
        if (back) home++;
        if (t.probs.some(m => m.includes('stuck'))) still++;
      }
    }
  }
  ok(tried >= 20, `rock hug: set up ${tried} bots resting on rocks`);
  ok(moved === tried, `rock hug: ${moved} of ${tried} got off the rock within 1.5 s${bad.length ? ' (not: ' + bad.slice(0, 4).join('; ') + ')' : ''}`);
  ok(still === 0, `rock hug: ${still} stalled against a rock`);
  ok(home >= tried * 0.9, `rock hug: ${home} of ${tried} went around the rock and got home`);
}
if (fails) { console.log(`${fails} scenario(s) failed`); process.exit(1); }
console.log('scenarios ok');
