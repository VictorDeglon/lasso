// Long-running arena watch: three live arenas run headless the way the game runs them (bots respawn under
// new names once there is open ground, the bot count is topped up every few seconds, a round ends at 100%
// and a new map starts), while a stand-in player keeps dropping into a random arena, playing on bot
// brains for a while and leaving. Every tick is checked with tools/checks.mjs.
//
//   node tools/arenasoak.mjs [sim-minutes=10] [seed]
//
// Prints one line per arena round and every distinct problem; exits 1 if it found any.
import { World, Bots, Maps, MAPS, C, RNG, BOT_NAMES, PALETTE, TYPE_ORDER, botConfig } from './sim-shim.mjs';
import { watch, scan } from './checks.mjs';

const mins = Number(process.argv[2] || 10);
const seed = Number(process.argv[3] || (Math.random() * 1e9) >>> 0);
const rng = new RNG(seed);
const TIERS = ['rookie', 'pro', 'pro', 'elite', 'warlord'];
const PERS = ['balanced', 'greedy', 'hunter', 'turtle', 'chaotic'];
const cfg = botConfig({ difficulty: 'normal', botAggro: 'normal' });
let nameSeq = 0;
const factory = () => ({ name: `${rng.pick(BOT_NAMES)}-${++nameSeq}`, color: rng.pick(PALETTE), tier: rng.pick(TIERS), personality: rng.pick(PERS) });

const problems = new Map(); // kind -> {n, first}
const note = (a, list) => {
  for (const m of list) {
    const k = m.replace(/[\d.,]+/g, '#').replace(/\S+-#/g, 'X');
    const p = problems.get(k);
    if (p) p.n++; else { problems.set(k, { n: 1, first: `${m} [arena ${a.slot + 1}, round ${a.round}, ${a.def.id}/${a.def.type}, t=${a.world.time.toFixed(1)}s]` }); console.log(`  ! ${m} [arena ${a.slot + 1} ${a.def.id}/${a.def.type} t=${a.world.time.toFixed(1)}s]`); }
  }
};

function newArena(slot, round) {
  const base = rng.pick(MAPS);
  const type = base.type || (rng.chance(0.3) ? rng.pick(TYPE_ORDER.filter(t => t !== 'standard')) : 'standard');
  const def = { ...base, type, seed: rng.int(1, 1e9), size: C.MAP_SIZE };
  const map = Maps.build(def);
  const world = new World({ map, mode: 'arena', seed: rng.int(1, 1e9), botCfg: cfg, botFactory: () => factory() });
  const a = { slot, round, def, world, wt: watch(world), want: map.type === 'mega' ? 21 : 14, fillT: 0, deaths: 0, rooms: 0, islands: 0, nibbles: 0, loops: 0 };
  fill(a);
  return a;
}
function fill(a) {
  const w = a.world, bots = w.players.filter(p => p && !p.gone && p.isBot);
  for (let i = bots.length; i < a.want; i++) { const p = w.addPlayer({ ...factory(), isBot: true }); if (p) p.deathFx = 'pop'; }
}

const arenas = [0, 1, 2].map(s => newArena(s, 1));
let me = null, meArena = null, meLeaveT = 0, joins = 0, joinWaits = 0;
const ticks = Math.round(mins * 60 / C.TICK);
const t0 = performance.now();
let worst = 0;
for (let t = 0; t < ticks; t++) {
  // the stand-in player: join a random open arena, stay 20-90 s (or until cut), leave, come back later
  if (!me && t % 600 === 300) {
    const open = arenas.filter(a => !a.world.over);
    if (open.length) {
      meArena = rng.pick(open);
      me = meArena.world.addPlayer({ name: 'You', color: '#ff5a6e', team: -1 });
      joins++;
      if (me && !me.alive) joinWaits++;
      meLeaveT = meArena.world.time + rng.range(20, 90);
    }
  }
  for (const a of arenas) {
    const w = a.world;
    if (w.over) continue;
    if ((a.fillT += C.TICK) > 6) { a.fillT = 0; fill(a); }
    if (me && meArena === a && me.alive) Bots.think(w, me, C.TICK); // play on a bot brain
    const s0 = performance.now();
    w.step();
    const d = performance.now() - s0; if (d > worst) worst = d;
    for (const e of w.events) {
      if (e.type === 'death') a.deaths++;
      else if (e.type === 'made-room') a.rooms++;
      else if (e.type === 'island') a.islands++;
      else if (e.type === 'capture') e.small ? a.nibbles++ : a.loops++;
    }
    a.wt.events();
    if (a.wt.probs.length) { note(a, a.wt.probs); a.wt.probs.length = 0; }
    if (w.tick % 120 === 0) note(a, scan(w));
    w.events.length = 0; w.changes.length = 0; w.dirty.clear();
    if (me && meArena === a && (w.time > meLeaveT || (!me.alive && me.respawnT < 0))) { w.removePlayer(me); me = null; meArena = null; }
  }
  // a finished round: report it and start a new map in that slot, as the game does after its 4 s pause
  for (let k = 0; k < 3; k++) {
    const a = arenas[k];
    if (!a.world.over) continue;
    note(a, scan(a.world));
    const r = a.world.result || {}, win = a.world.players[(r.winner || 1) - 1];
    console.log(`arena ${k + 1} round ${a.round} ${a.def.id}/${a.def.type}: over (${r.reason || '?'}) at ${a.world.time.toFixed(0)}s, winner ${win ? win.name : '-'} | loops ${a.loops} nibbles ${a.nibbles} islands ${a.islands} deaths ${a.deaths} made-room ${a.rooms}`);
    if (meArena === a) { me = null; meArena = null; }
    arenas[k] = newArena(k, a.round + 1);
  }
}
for (const a of arenas) {
  note(a, scan(a.world));
  const alive = a.world.players.filter(p => p && !p.gone && p.alive).length, waiting = a.world.players.filter(p => p && !p.gone && !p.alive && p.respawnT >= 0).length;
  const top = a.world.ranking()[0];
  console.log(`arena ${a.slot + 1} round ${a.round} ${a.def.id}/${a.def.type}: running ${a.world.time.toFixed(0)}s, leader ${top ? top.name + ' ' + (top.pct * 100).toFixed(1) + '%' : '-'}, ${alive} in play, ${waiting} waiting for room | loops ${a.loops} nibbles ${a.nibbles} islands ${a.islands} made-room ${a.rooms}`);
}
console.log(`seed ${seed}: ${mins} sim-min in ${((performance.now() - t0) / 1000).toFixed(1)}s, worst tick ${worst.toFixed(1)}ms, player joins ${joins} (${joinWaits} had to wait)`);
if (problems.size) {
  console.log(`PROBLEMS (${problems.size} kinds):`);
  for (const [, p] of problems) console.log(`  ${p.n}x  ${p.first}`);
  process.exit(1);
}
console.log('clean');
