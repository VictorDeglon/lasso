// Room checks, headless: every member's copy of the match stays identical to the real one (including a
// member whose link backs up and gets caught up), stepping away and back, freezing with only bots, a dropped
// connection keeping its seat, who may run the room, and junk input.
// Run: node build.mjs && node tools/roomtest.mjs
import { Room, ROOM, ClientWorld, C } from '../build/sim.mjs';

let now = 1000, fails = 0, checks = 0;
const ok = (cond, what) => { checks++; if (!cond) { fails++; console.log('  FAIL ' + what); } };
const P = { v: C.PROTOCOL, skin: 'c-3', trail: 'none', death: 'pop', title: 'rookie', level: 5, asc: 0, verified: true, perks: [], ability: 'dash' };

function makeRoom(o = {}) {
  const io = {
    send: (m, s) => { m.q.push(s); m.bytes += s.length; },
    buffered: m => (m.slow && m.slow()) ? 1e6 : 0,
    close: m => { m.closed = true; },
  };
  return new Room(Object.assign({ code: 'TESTS', io, now: () => now, auto: true, settings: { mode: 'blitz', map: 'random', bots: 8 } }, o));
}
function join(room, id, name, extra = {}) {
  const m = room.addMember(id, { q: [], bytes: 0, cw: null, got: [] });
  room.message(m, JSON.stringify(Object.assign({ t: 'hello', name }, P, extra)));
  return m;
}
// hand each member what the room sent it, in order, the way a client would
function deliver(m) {
  for (const s of m.q.splice(0)) {
    const x = JSON.parse(s);
    m.got.push(x.t);
    if (x.t === 'init') m.cw = new ClientWorld(x);
    else if (x.t === 's' && m.cw) m.cw.applySnap(x, now);
    else if (x.t === 'welcome') m.seat = x.seat;
    else if (x.t === 'pause') m.pause = x;
  }
}
function sameBoard(room, m, label) {
  const w = room.world, cw = m.cw;
  if (!cw) return ok(false, `${label}: no client world`);
  let diff = 0;
  for (let i = 0; i < w.N; i++) if (w.owner[i] !== cw.owner[i]) diff++;
  ok(diff === 0, `${label}: ${diff} cells differ from the real board`);
  let bad = 0;
  for (const p of w.players) {
    if (!p || p.gone) continue;
    const q = cw.players[p.pid - 1];
    if (!q) { bad++; continue; }
    if (q.trailPts.length !== p.trailPts.length) { bad++; continue; }
    for (let i = 0; i < p.trailPts.length; i++) { const a = p.trailPts[i], b = q.trailPts[i]; if (a !== a ? b === b : Math.abs(a - b) > 0.006) { bad++; break; } }
    if (Math.abs(q.x - p.x) > 0.006 || Math.abs(q.y - p.y) > 0.006) bad++;
  }
  ok(bad === 0, `${label}: ${bad} players differ`);
}
function run(room, members, ticks, each) {
  for (let t = 0; t < ticks; t++) {
    now += 1000 / 60;
    for (const m of members) if (m.steer && Math.random() < 0.05) room.message(m, JSON.stringify({ t: 'in', s: ++m.seq, a: Math.random() * 6.28 - 3.14 }));
    room.step();
    for (const m of members) deliver(m);
    if (each) each(t);
  }
}

console.log('snapshots: three members, one with a link that backs up');
{
  const room = makeRoom();
  const A = join(room, 'a', 'Ana'), B = join(room, 'b', 'Ben'), Cm = join(room, 'c', 'Cy');
  for (const m of [A, B, Cm]) { m.seq = 0; m.steer = true; deliver(m); }
  ok(room.bossId === 'a', 'first in runs the room');
  room.message(B, JSON.stringify({ t: 'start' }));
  ok(room.state === 'lobby', 'only whoever runs the room can start it');
  room.message(B, JSON.stringify({ t: 'kick', id: 'a' }));
  ok(room.members.has('a'), 'only whoever runs the room can kick');
  room.message(A, JSON.stringify({ t: 'set', s: { mode: 'nope', map: '../../etc', bots: 9999, fair: 'yes' } }));
  ok(room.settings.mode === 'blitz' && room.settings.map === 'random' && room.settings.bots === 8 && room.settings.fair === true, 'bad settings are ignored');
  room.message(A, JSON.stringify({ t: 'set', s: { bots: 12 } }));
  ok(room.settings.bots === 12, 'good settings apply');
  room.message(A, JSON.stringify({ t: 'start' }));
  ok(room.state === 'playing' && room.world, 'match starts');
  deliver(A); deliver(B); deliver(Cm);
  // C's link backs up for a while (short: caught up with deltas), then for longer than the ring (whole board)
  let tick = 0;
  Cm.slow = () => (tick > 300 && tick < 360) || (tick > 900 && tick < 1300);
  let caught = 0, whole = 0;
  const seen = Cm.q;
  run(room, [A, B, Cm], 1800, t => {
    tick = t;
    if (room.world.tick % 3 === 0) {
      for (const m of [A, B, Cm]) if (m.k === room.k && m.cw) sameBoard(room, m, `${m.id} at tick ${room.world.tick}`);
    }
  });
  void seen;
  ok(Cm.got.filter(t => t === 's').length < A.got.filter(t => t === 's').length, 'the slow member was sent fewer snapshots');
  caught = room.ring.length; whole = Cm.cw ? 1 : 0;
  ok(caught > 0 && whole, 'ring and catch-up in use');
  console.log(`  ${A.got.filter(t => t === 's').length} snapshots to A, ${Cm.got.filter(t => t === 's').length} to C; ${(A.bytes / 30 / 1024).toFixed(1)} KB/s to A`);

  console.log('stepping away with other people in the match');
  const pa = room.world.players[A.pid - 1];
  // let A get out of their land first, so there is a trail to drop
  let tries = 0; while (!(pa.alive && pa.outside && pa.trailPts.length > 6) && tries++ < 4000) run(room, [A, B, Cm], 1);
  const start = pa.alive && pa.outside ? { x: pa.trailPts[0], y: pa.trailPts[1] } : { x: pa.x, y: pa.y };
  const tick0 = room.world.tick;
  room.message(A, JSON.stringify({ t: 'pause' })); deliver(A);
  ok(pa.benched && !pa.alive && pa.trailPts.length === 0 && pa.trailCells.length === 0, 'paused player is off the field with no trail');
  ok(A.pause && A.pause.kind === 'bench', 'they are told they are benched, not frozen');
  run(room, [A, B, Cm], 120);
  ok(room.world.tick > tick0 + 100, 'the others keep playing');
  ok(pa.benched && !pa.alive, 'still off the field while away');
  const rk = room.world.ranking().find(r => r.pid === pa.pid);
  ok(rk && rk.away === 1 && (rk.count > 0) === (room.world.factions[pa.fid].count > 0), 'their land stays on the board while away');
  room.message(A, JSON.stringify({ t: 'resume' })); deliver(A);
  ok(pa.alive && !pa.benched, 'back on the field');
  const fid = room.world.owner[Math.floor(pa.y) * room.world.w + Math.floor(pa.x)];
  ok(fid === pa.fid, 'comes back on their own land');
  const d = Math.hypot(pa.x - start.x, pa.y - start.y);
  ok(room.world.owner[Math.floor(start.y) * room.world.w + Math.floor(start.x)] !== pa.fid || d < 1.01, `comes back where the trail started (${d.toFixed(2)} cells away)`);
  ok(pa.fx.aegis > 0, 'with a moment of protection');

  console.log('a dropped connection keeps its seat');
  const pc = room.world.players[Cm.pid - 1], seat = Cm.seat;
  room.drop(Cm, 'lost');
  ok(pc.benched && !pc.gone, 'dropped player is held off the field');
  run(room, [A, B], 60);
  const C2 = room.addMember('c2', { q: [], bytes: 0, cw: null, got: [] });
  room.message(C2, JSON.stringify(Object.assign({ t: 'hello', name: 'Cy', seat }, P)));
  deliver(C2);
  ok(C2.pid === pc.pid && pc.alive && !pc.benched && C2.cw, 'reconnect gets the same player back, on the field');
  run(room, [A, B, C2], 30, () => { if (room.world.tick % 3 === 0 && C2.k === room.k) sameBoard(room, C2, 'rejoined member'); });
  const D = room.addMember('d', { q: [], bytes: 0, got: [] });
  room.message(D, JSON.stringify(Object.assign({ t: 'hello', name: 'Dee', seat: 'not-a-real-seat' }, P)));
  run(room, [A, B, C2, D], 6);
  ok(D.pid && D.pid !== pc.pid, 'a made-up seat token gets a new player, never someone else\'s');
  room.drop(D, 'left');

  console.log('held seats run out');
  const pb = room.world.players[B.pid - 1];
  room.drop(B, 'lost');
  now += (ROOM.HOLD_S + 1) * 1000;
  run(room, [A, C2], 40);
  ok(pb.gone, 'a seat nobody came back for is let go');

  console.log('everyone away: nothing moves');
  room.message(A, JSON.stringify({ t: 'pause' })); room.message(C2, JSON.stringify({ t: 'pause' }));
  const t1 = room.world.tick; run(room, [A, C2], 30);
  ok(room.world.tick === t1, 'the match waits when every person in it has stepped away');
  room.message(C2, JSON.stringify({ t: 'resume' }));
  run(room, [A, C2], 30);
  ok(room.world.tick > t1, 'and goes on once one of them is back');

  console.log('junk');
  let threw = false;
  try {
    for (const junk of ['', 'x', '{', 'null', '[]', '{"t":5}', '{"t":"in","a":"NaN"}', '{"t":"in","a":1e309}', '{"t":"emote","id":-1}', '{"t":"emote","id":99}', '{"t":"kick","id":{"toString":1}}', '{"t":"set","s":null}', '{"t":"hello"}', 'z'.repeat(5000), '{"t":"__proto__"}', '{"t":"pause","x":' + '['.repeat(50) + ']'.repeat(50) + '}']) room.message(C2, junk);
    room.message(C2, 123); room.message(C2, null);
  } catch (e) { threw = e; }
  ok(!threw, 'junk never throws' + (threw ? `: ${threw.message}` : ''));
  ok(Number.isFinite(room.world.players[C2.pid - 1].target), 'steering stays a real number');
  const F = join(room, 'f', 'Flood');
  for (let i = 0; i < 1000; i++) room.message(F, '{"t":"ping","c":1}'); now += 1001;
  for (let k = 0; k < 6; k++) { for (let i = 0; i < 200; i++) room.message(F, '{"t":"ping","c":1}'); now += 1001; }
  await new Promise(r => setTimeout(r, 260));
  ok(!room.members.has('f'), 'a flooder is removed');
}

console.log('only bots for company: the match freezes');
{
  const room = makeRoom();
  const A = join(room, 'a', 'Ana'); deliver(A);
  room.message(A, JSON.stringify({ t: 'start' })); deliver(A);
  run(room, [A], 120);
  const pa = room.world.players[A.pid - 1];
  let tries = 0; while (!(pa.alive && pa.outside && pa.trailPts.length > 4) && tries++ < 4000) run(room, [A], 1);
  const trail = pa.trailPts.length, x = pa.x;
  room.message(A, JSON.stringify({ t: 'pause' })); deliver(A);
  ok(A.pause && A.pause.kind === 'freeze', 'frozen, not benched');
  const t0 = room.world.tick; run(room, [A], 60);
  ok(room.world.tick === t0 && pa.x === x && pa.trailPts.length === trail && pa.alive, 'nothing moves and the trail is kept');
  // someone joins a frozen match: the one who paused steps off the field instead, and play goes on
  const B = join(room, 'b', 'Ben');
  run(room, [A, B], 30);
  ok(!room.paused && pa.benched && room.world.tick > t0, 'a newcomer thaws it and the pauser is benched');
  ok(A.pause && A.pause.kind === 'bench', 'the pauser is told');
  ok(B.cw, 'the newcomer gets in');
  room.message(A, JSON.stringify({ t: 'resume' }));
  ok(pa.alive, 'and the pauser can come back');
}

console.log('pools: rounds run themselves');
{
  const room = makeRoom({ pool: true, isPublic: true, settings: { map: 'random', bots: 10 } });
  ok(room.settings.mode === 'arena', 'pools play arena');
  const A = join(room, 'a', 'Ana');
  run(room, [A], 5);
  ok(room.state === 'playing' && A.cw, 'a pool wakes when someone joins');
  ok(room.bossId === null, 'nobody runs a pool');
  room.world.finish('domination');
  run(room, [A], 120);
  ok(room.state === 'lobby' && A.got.includes('end'), 'a finished round ends');
  now += 8000; run(room, [A], 2);
  ok(room.state === 'playing' && room.round === 2, 'and the next one starts by itself');
}

console.log(`${checks - fails} of ${checks} checks passed`);
process.exit(fails ? 1 : 0);
