// Headless soak test: bots-only matches on several maps/modes; checks invariants and speed.
import { World, MODES, MAPS, Maps, BOT_TIERS, PALETTE, BOT_NAMES } from './sim-shim.mjs';

const args = process.argv.slice(2);
const secs = Number(args[0] || 120);
const only = args[1];
const cases = [
  { map: 'first-loop', mode: 'classic' },
  { map: 'frostbite', mode: 'blitz' },
  { map: 'event-horizon', mode: 'classic' },
  { map: 'wormhole', mode: 'teams' },
  { map: 'labyrinth', mode: 'royale' },
  { map: 'archipelago', mode: 'classic' },
  { map: 'chaos-engine', mode: 'blitz' },
  { map: 'round-table', mode: 'duel' },
  { map: 'gold-coast', mode: 'classic' },
  { map: 'lights-out', mode: 'blitz' },
  { map: 'tailwind', mode: 'classic' },
  { map: 'monsoon', mode: 'teams' },
  { map: 'nitro', mode: 'royale' },
  { map: 'pinata', mode: 'blitz' },
  { map: 'continent', mode: 'classic' },
].filter(c => !only || c.map === only || c.mode === only);

let failures = 0;
for (const c of cases) {
  const def = MAPS.find(m => m.id === c.map);
  const mode = MODES[c.mode];
  const t0 = performance.now();
  const map = Maps.build({ ...def, seed: 12345, size: 200 * (mode.size || 1) });
  const nPlayers = map.type === 'mega' ? Math.min(32, Math.round(mode.players * 1.8)) : mode.players;
  const tb = performance.now() - t0;
  const tiers = ['rookie', 'pro', 'elite', 'pro', 'rookie', 'elite', 'warlord'];
  let k = 0;
  const factory = () => ({ name: BOT_NAMES[k++ % BOT_NAMES.length], color: PALETTE[k % PALETTE.length], tier: tiers[k % tiers.length], personality: ['balanced', 'greedy', 'hunter', 'turtle', 'chaotic'][k % 5] });
  const world = new World({ map, mode: c.mode, seed: 99, botFactory: factory });
  for (let i = 0; i < nPlayers; i++) { const s = factory(); world.addPlayer({ ...s, isBot: true }); }
  const counts = { capture: 0, death: 0, cut: 0, self: 0, clash: 0, swallowed: 0, hole: 0, storm: 0, zap: 0, powerup: 0, ability: 0 };
  let worst = 0, total = 0, ticks = 0;
  const steps = secs * 60;
  for (let s = 0; s < steps && !world.over; s++) {
    const a = performance.now();
    world.step();
    const d = performance.now() - a; total += d; ticks++; if (d > worst) worst = d;
    for (const e of world.events) {
      if (e.type === 'capture') counts.capture++;
      if (e.type === 'death') { counts.death++; counts[e.cause] = (counts[e.cause] || 0) + 1; }
      if (e.type === 'powerup') counts.powerup++;
      if (e.type === 'ability') counts.ability++;
      if (e.type === 'gold') counts.gold = (counts.gold || 0) + e.n;
    }
    world.events.length = 0; world.changes.length = 0; world.dirty.clear();
  }
  // invariants
  const real = new Map();
  for (let i = 0; i < world.N; i++) { const o = world.owner[i]; if (o) real.set(o, (real.get(o) || 0) + 1); if (o && map.solid[i]) { console.log('  owned solid cell!'); failures++; break; } }
  for (let f = 1; f < world.factions.length; f++) {
    const fa = world.factions[f];
    if ((real.get(f) || 0) !== fa.count) { console.log(`  faction ${f} count mismatch ${fa.count} vs ${real.get(f) || 0}`); failures++; }
  }
  for (let i = 0; i < world.N; i++) { const t = world.trail[i]; if (t) { const p = world.players[t - 1]; if (!p.alive || !p.outside) { console.log(`  stale trail cell for ${p.name} alive=${p.alive} outside=${p.outside}`); failures++; break; } } }
  const rk = world.ranking().slice(0, 4).map(r => `${r.name}:${(r.pct * 100).toFixed(1)}%`).join(' ');
  console.log(`${c.map.padEnd(14)} ${c.mode.padEnd(8)} map ${map.w}x${map.h} built ${tb.toFixed(0)}ms | ${(world.time).toFixed(0)}s ${world.over ? 'over:' + world.result.reason : ''} | tick avg ${(total / ticks).toFixed(3)}ms worst ${worst.toFixed(1)}ms`);
  console.log(`   ${JSON.stringify(counts)}`);
  console.log(`   top: ${rk}`);
  if (world.gold) { let left = 0; for (let i = 0; i < world.N; i++) { if (world.gold[i]) { left++; if (world.owner[i]) { console.log('  gold under land!'); failures++; break; } } } if (left !== world.goldLeft) { console.log(`  gold count mismatch ${left} vs ${world.goldLeft}`); failures++; } }
}
if (failures) { console.log(`FAILURES: ${failures}`); process.exit(1); }
console.log('ok');
