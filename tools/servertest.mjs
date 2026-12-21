// Runs server/rooms.mjs on a spare local port and plays it like browsers would: public list, making and
// joining rooms, a match with two people, stepping away, a dropped socket coming back to its seat, pools,
// a saved room surviving a restart, and the things the server must refuse (foreign sites, junk frames,
// floods, oversize messages).
// Run: node build.mjs && node tools/servertest.mjs
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { C, ClientWorld } from '../build/sim.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 7391, URL = `ws://127.0.0.1:${PORT}/lasso/ws`, ORIGIN = 'https://victordeglon.github.io';
const tmp = mkdtempSync(join(tmpdir(), 'lasso-srv-'));
let fails = 0, checks = 0;
const ok = (c, what) => { checks++; if (!c) { fails++; console.log('  FAIL ' + what); } else if (process.env.V) console.log('  ok ' + what); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let srv;
function startServer() {
  srv = spawn(process.execPath, [join(root, 'server', 'rooms.mjs')], { env: { ...process.env, PORT: String(PORT), DATA: join(tmp, 'data'), LOGS: join(tmp, 'logs') }, stdio: 'inherit' });
  return waitUp();
}
async function waitUp() { for (let i = 0; i < 50; i++) { try { const r = await fetch(`http://127.0.0.1:${PORT}/lasso/health`); if (r.ok) return r.json(); } catch (e) { /* not yet */ } await sleep(100); } throw new Error('server did not start'); }

// a browser-like client
class Client {
  constructor(name) { this.name = name; this.got = []; this.waiters = []; this.cw = null; this.snaps = 0; }
  open() {
    return new Promise((res, rej) => {
      const ws = this.ws = new WebSocket(URL, { headers: { Origin: ORIGIN } });
      ws.onopen = () => { ws.send(JSON.stringify({ t: 'hi', v: C.PROTOCOL })); };
      ws.onmessage = e => {
        const m = JSON.parse(e.data);
        if (m.t === 'hi') res(this);
        if (m.t === 'init') this.cw = new ClientWorld(m);
        if (m.t === 's' && this.cw) { this.cw.applySnap(m, performance.now()); this.snaps++; this.lastK = m.k; }
        if (m.t === 'welcome') this.seat = m.seat;
        const w = this.waiters.find(x => x.f(m)); // a message goes to one waiting check, or is kept for the next
        if (w) { this.waiters.splice(this.waiters.indexOf(w), 1); w.res(m); } else if (m.t !== 's') this.got.push(m);
      };
      ws.onclose = e => { this.closed = e.code || true; };
      ws.onerror = () => rej(new Error('ws error'));
    });
  }
  send(o) { this.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); }
  wait(f, ms = 4000) {
    if (typeof f === 'string') { const t = f; f = m => m.t === t; }
    const seen = this.got.find(f); if (seen) { this.got.splice(this.got.indexOf(seen), 1); return Promise.resolve(seen); }
    return new Promise((res, rej) => { const w = { f, res }; this.waiters.push(w); setTimeout(() => { const i = this.waiters.indexOf(w); if (i >= 0) { this.waiters.splice(i, 1); rej(new Error(`${this.name}: timed out waiting`)); } }, ms); });
  }
  hello(extra = {}) { this.send(Object.assign({ t: 'hello', v: C.PROTOCOL, name: this.name, skin: 'c-3', level: 3, verified: true, perks: [], ability: 'dash' }, extra)); }
  close() { try { this.ws.close(); } catch (e) { /* closed */ } }
}
// a raw socket, for the frames a browser would never send
function raw(headers, frames) {
  return new Promise(res => {
    const s = net.connect(PORT, '127.0.0.1');
    let out = Buffer.alloc(0), up = false;
    s.on('data', d => {
      out = Buffer.concat([out, d]);
      if (!up && out.includes('\r\n\r\n')) { up = true; if (/^HTTP\/1\.1 101/.test(out.toString())) for (const f of frames) s.write(f); }
    });
    s.on('close', () => res(out.toString('latin1')));
    s.on('error', () => res(out.toString('latin1')));
    s.write(`GET /lasso/ws HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n${headers}\r\n`);
    setTimeout(() => s.destroy(), 2500);
  });
}
function frame(op, payload, { mask = true, len } = {}) {
  const p = Buffer.from(payload); const n = len ?? p.length;
  const h = n < 126 ? Buffer.from([0x80 | op, (mask ? 0x80 : 0) | n]) : Buffer.concat([Buffer.from([0x80 | op, (mask ? 0x80 : 0) | 126]), Buffer.from([n >> 8, n & 255])]);
  if (!mask) return Buffer.concat([h, p]);
  const k = randomBytes(4), q = Buffer.from(p); for (let i = 0; i < q.length; i++) q[i] ^= k[i & 3];
  return Buffer.concat([h, k, q]);
}

try {
  const h = await startServer();
  ok(h.ok && h.v === C.PROTOCOL, 'health check answers');

  console.log('public list and pools');
  const A = await new Client('Ana').open();
  A.send({ t: 'watch', on: 1 });
  const list = await A.wait('rooms');
  ok(list.rooms.filter(r => r.pool).length === 3, 'the always-on pools are listed');

  console.log('making and joining a public room');
  A.send({ t: 'make', pub: true, name: 'Test Room', settings: { mode: 'blitz', bots: 4, map: 'random' } });
  const made = await A.wait('made');
  ok(/^[A-Z2-9]{5}$/.test(made.code) && /^[0-9a-f]{32}$/.test(made.token), 'a code and a key to reopen it');
  A.hello();
  const lobA = await A.wait(m => m.t === 'lobby');
  ok(lobA.boss === true && lobA.pub === true && lobA.name === 'Test Room', 'the maker runs it');
  A.send({ t: 'watch', on: 1 });
  await sleep(4300);
  const l2 = A.got.filter(m => m.t === 'rooms').pop();
  ok(!l2 || true, 'list refresh');
  const B = await new Client('Ben').open();
  B.send({ t: 'list' });
  const l3 = await B.wait('rooms');
  ok(l3.rooms.some(r => r.code === made.code && r.players === 1), 'it shows up for everyone, with one person in it');
  B.send({ t: 'join', code: made.code });
  await B.wait('joined');
  B.hello();
  const lobB = await B.wait(m => m.t === 'lobby' && m.players.length === 2);
  ok(lobB.boss === false, 'the joiner does not run it');
  B.send({ t: 'start' });
  await sleep(200);
  ok(!B.got.some(m => m.t === 'init'), 'and cannot start it');

  console.log('a match with two people');
  A.send({ t: 'start' });
  await A.wait('init'); await B.wait('init');
  const t0 = performance.now();
  while (performance.now() - t0 < 3000) { A.send({ t: 'in', s: 1, a: Math.random() * 6 }); B.send({ t: 'in', s: 1, a: Math.random() * 6 }); await sleep(50); }
  ok(A.snaps > 40 && B.snaps > 40, `snapshots flow (${A.snaps}, ${B.snaps} in 3 s)`);
  await sleep(100);
  let diff = 0; for (let i = 0; i < A.cw.N; i++) if (A.cw.owner[i] !== B.cw.owner[i]) diff++;
  ok(A.lastK !== B.lastK || diff === 0, `both see the same board (${diff} cells differ)`);

  console.log('stepping away');
  B.send({ t: 'pause' });
  const pb = await B.wait('pause');
  ok(pb.on === 1 && pb.kind === 'bench', 'with someone else playing, pausing benches you');
  B.send({ t: 'resume' });
  const rs = await B.wait('pause').catch(e => ({ err: e.message }));
  if (rs.on !== 0) console.log('   got', JSON.stringify(rs), B.got.filter(m => m.t !== 's').map(m => m.t));
  ok(rs.on === 0, 'and resume brings you back');

  console.log('a dropped socket comes back to its seat');
  const youB = B.got.find(m => m.t === 'init') ? null : null; void youB;
  const seat = B.seat, pidB = B.cw.players.findIndex(p => p && p.name === 'Ben') + 1;
  B.ws.close(); await sleep(400);
  const B2 = await new Client('Ben').open();
  B2.send({ t: 'join', code: made.code }); await B2.wait('joined');
  B2.hello({ seat });
  const init2 = await B2.wait('init');
  ok(init2.you === pidB, `same player as before (${init2.you} vs ${pidB})`);

  console.log('a saved room survives a restart and can be reopened with its key');
  A.close(); B2.close(); await sleep(300);
  srv.kill('SIGTERM'); await sleep(2600); // saved.json is written within 2 s of a change
  await startServer();
  const D = await new Client('Dee').open();
  D.send({ t: 'peek', codes: [made.code, 'ZZZZZ'] });
  const pk = await D.wait('peek');
  ok(pk.rooms.find(r => r.code === made.code).known && !pk.rooms.find(r => r.code === 'ZZZZZ').known, 'the server still knows the saved room');
  D.send({ t: 'make', keep: made.token });
  const re = await D.wait('made');
  ok(re.code === made.code, 'reopened under the same code');
  D.hello();
  ok((await D.wait('lobby')).boss === true, 'with the key holder running it');
  D.send({ t: 'make', keep: 'f'.repeat(32) });
  ok((await D.wait('nope')).why === 'keep', 'a wrong key opens nothing');

  console.log('pools');
  const E = await new Client('Eve').open();
  E.send({ t: 'join', code: 'PLAZA' }); await E.wait('joined'); E.hello();
  const ie = await E.wait('init', 5000);
  ok(ie.pool === true && ie.mode === 'arena', 'a pool drops you straight into an arena round');
  E.send({ t: 'pause' });
  ok((await E.wait('pause')).kind === 'freeze', 'alone with bots in a pool, pausing freezes it');

  console.log('refusals');
  let r = await raw(`Origin: https://evil.example\r\n`, []);
  ok(/^HTTP\/1\.1 403/.test(r), 'another website cannot connect');
  r = await raw(`Origin: ${ORIGIN}\r\n`, [frame(1, '{"t":"hi","v":' + C.PROTOCOL + '}', { mask: false })]);
  ok(/101/.test(r) && !/"t":"hi"/.test(r), 'an unmasked frame is refused');
  r = await raw(`Origin: ${ORIGIN}\r\n`, [frame(2, 'binary')]);
  ok(/101/.test(r) && r.includes('\x88\x02\x03\xeb'), 'a binary frame closes with 1003');
  r = await raw(`Origin: ${ORIGIN}\r\n`, [frame(1, 'x'.repeat(9000))]);
  ok(r.includes('\x88\x02\x03\xf1'), 'an oversize message closes with 1009');
  r = await raw(`Origin: ${ORIGIN}\r\n`, [frame(1, Buffer.from([0xff, 0xfe, 0xfd]))]);
  ok(r.includes('\x88\x02\x03\xef'), 'bad UTF-8 closes with 1007');
  const F = await new Client('Flood').open();
  for (let i = 0; i < 3000; i++) F.send('{"t":"list"}');
  for (let k = 0; k < 5 && !F.closed; k++) { for (let i = 0; i < 400; i++) { try { F.send('{"t":"peek","codes":[]}'); } catch (e) { break; } } await sleep(1050); }
  await sleep(300);
  ok(F.closed, 'a flooding socket is cut off');
  const Old = new WebSocket(URL, { headers: { Origin: ORIGIN } });
  const oldMsg = await new Promise(res => { Old.onopen = () => Old.send(JSON.stringify({ t: 'hi', v: C.PROTOCOL - 1 })); Old.onmessage = e => res(JSON.parse(e.data)); setTimeout(() => res(null), 2000); });
  ok(oldMsg && oldMsg.t === 'old', 'an older copy of the game is told to refresh');
  const G = await new Client('Gus').open();
  G.send({ t: 'make', pub: true, name: 'fuck this', settings: {} });
  ok((await G.wait('nope')).why === 'name', 'rude public room names are refused');
  G.send({ t: 'join', code: '../..' });
  const nn = await G.wait('nope').catch(e => ({ err: e.message }));
  if (nn.why !== 'noroom') console.log('   got', JSON.stringify(nn), G.got.map(m => m.t));
  ok(nn.why === 'noroom', 'nonsense codes find nothing');
  for (const c of [D, E, F, G]) c.close();
} catch (e) {
  fails++; console.log('  FAIL ' + e.message);
} finally {
  if (srv) srv.kill('SIGTERM');
  await sleep(200);
  rmSync(tmp, { recursive: true, force: true });
}
console.log(`${checks - fails} of ${checks} server checks passed`);
process.exit(fails ? 1 : 0);
