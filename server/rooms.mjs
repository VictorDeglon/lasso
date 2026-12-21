// LASSO rooms server: public pools, online rooms and the public room list, over one WebSocket per player.
// Matches run here with the very code the browsers run (sim.mjs, built by build.mjs), so whoever is in a
// room gets the same game whether a phone or this server hosts it.
// Listens on 127.0.0.1 only; Tailscale Funnel publishes it at https://<node>.ts.net/lasso.
// No dependencies. Logs carry counts, never addresses or names.
//   node rooms.mjs            PORT (7370), DATA (./data), LOGS (./logs), ORIGINS (extra allowed, comma separated)
import { createServer } from 'node:http';
import { randomBytes, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, renameSync, mkdirSync, appendFileSync, statSync, truncateSync } from 'node:fs';
import { join as pjoin, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { accept, refuse } from './ws.mjs';
import * as L from './sim.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const env = process.env;
const PORT = +env.PORT || 7370, HOST = env.HOST || '127.0.0.1';
const DATA = env.DATA || pjoin(here, 'data'), LOGS = env.LOGS || pjoin(here, 'logs');
mkdirSync(DATA, { recursive: true }); mkdirSync(LOGS, { recursive: true });

const LIM = {
  conns: 300,          // sockets at once
  perAddr: 10,         // sockets from one address (only when the proxy tells us the address)
  rooms: 40,           // rooms awake at once, pools included
  makes: 4,            // rooms one address (or socket) may open per 10 minutes
  saved: 400,          // public rooms remembered while asleep
  savedDays: 30,       // a public room nobody opens for this long is forgotten
  msg: 8192,           // bytes in one message from a player
  rate: 120,           // messages a second from one socket before it is warned off
  outBuf: 2 << 20,     // bytes queued to a socket that has stopped reading: it is cut off
  idleMs: 45000,       // no traffic at all for this long: gone
  emptyMs: 90000,      // a player-made room with nobody in it closes after this
};
const ORIGINS = ['https://victordeglon.github.io', 'null', ...(env.ORIGINS ? env.ORIGINS.split(',') : [])];
const originOk = o => o === undefined ? env.ALLOW_NO_ORIGIN === '1' : ORIGINS.includes(o) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codeOk = c => typeof c === 'string' && c.length === 5 && [...c].every(ch => CODE_CHARS.includes(ch));
const sha = s => createHash('sha256').update(String(s)).digest('hex');
const TICK_MS = 1000 / 60;

// Always-on public pools: arena rounds back to back, bots in every empty seat. They sleep while empty.
const POOLS = [
  { code: 'PLAZA', name: 'The Plaza', settings: { map: 'random', bots: 12 } },
  { code: 'GRAND', name: 'Grand Arena', settings: { map: 'random', bots: 16 } },
  { code: 'RUMBL', name: 'Rumble', settings: { map: 'random', bots: 20 } },
];

// ----- log: a tally every 10 minutes and errors, nothing about who -----
const tally = { conns: 0, peak: 0, matches: 0, made: 0, joins: 0, kicks: 0, refused: 0, cut: 0, slowTicks: 0 };
function log(line) {
  const f = pjoin(LOGS, 'rooms.log');
  try { if (statSync(f).size > 2e6) truncateSync(f, 0); } catch (e) { /* first line */ }
  try { appendFileSync(f, `${new Date().toISOString()} ${line}\n`); } catch (e) { /* disk trouble: keep serving */ }
}

// ----- remembered public rooms -----
const SAVED = pjoin(DATA, 'saved.json');
let saved = {};
try { saved = JSON.parse(readFileSync(SAVED, 'utf8')) || {}; } catch (e) { saved = {}; }
let saveT = null;
function persist() {
  clearTimeout(saveT);
  saveT = setTimeout(() => {
    const cut = Date.now() - LIM.savedDays * 864e5;
    for (const [c, s] of Object.entries(saved)) if (!s || s.last < cut) delete saved[c];
    const list = Object.entries(saved).sort((a, b) => b[1].last - a[1].last).slice(0, LIM.saved);
    saved = Object.fromEntries(list);
    try { writeFileSync(SAVED + '.tmp', JSON.stringify(saved)); renameSync(SAVED + '.tmp', SAVED); } catch (e) { log('save failed: ' + e.message); }
  }, 2000);
}
persist();

// ----- rooms -----
const rooms = new Map(); // code -> { room, pool, made, emptyAt, banned: Map(key -> until) }
function newCode() {
  for (let t = 0; t < 200; t++) {
    let c = ''; const b = randomBytes(5);
    for (let i = 0; i < 5; i++) c += CODE_CHARS[b[i] % CODE_CHARS.length];
    if (!rooms.has(c) && !saved[c] && !POOLS.some(p => p.code === c)) return c;
  }
  return null;
}
function makeRoom(code, o) {
  const R = { code, pool: !!o.pool, made: Date.now(), emptyAt: Date.now(), banned: new Map() };
  R.room = new L.Room({
    code, name: o.name || '', isPublic: !!o.pub, pool: !!o.pool, auto: true, settings: o.settings,
    token: n => randomBytes(n).toString('hex'),
    now: () => performance.now(),
    io: {
      send: (m, s) => { const c = m.conn; if (!c || !c.ws.open) return; if (c.ws.buffered > LIM.outBuf) { tally.cut++; c.ws.terminate(); return; } c.ws.send(s); },
      buffered: m => m.conn && m.conn.ws.open ? m.conn.ws.buffered : 0,
      close: m => { const c = m.conn; if (c && c.member === m) { c.member = null; c.R = null; } },
    },
    on: {
      kicked: m => { tally.kicks++; const c = m.conn; if (c) R.banned.set(c.key, Date.now() + 10 * 60e3); },
    },
  });
  const start = R.room.start.bind(R.room);
  R.room.start = () => { tally.matches++; return start(); };
  rooms.set(code, R);
  return R;
}
// a room that isn't awake yet: an always-on pool, or a public room someone opened before
function wake(code) {
  const p = POOLS.find(x => x.code === code);
  if (p) return makeRoom(code, { name: p.name, pub: true, pool: true, settings: p.settings });
  const s = saved[code];
  if (s) { s.last = Date.now(); persist(); return makeRoom(code, { name: s.name, pub: true, settings: s.settings }); }
  return null;
}
function people(R) { return R.room.seated() + R.room.held.size; }
function listing() {
  const out = [];
  for (const p of POOLS) { const R = rooms.get(p.code); out.push(entry(p.code, R, p)); }
  for (const R of rooms.values()) if (!R.pool && R.room.isPublic) out.push(entry(R.code, R));
  return out.sort((a, b) => (b.pool - a.pool) || (b.players - a.players)).slice(0, 50);
}
function entry(code, R, p) {
  const r = R && R.room, s = r ? r.settings : Object.assign({ mode: 'arena' }, p.settings);
  return { code, name: r ? r.name : p.name, pool: !!(r ? r.pool : true), mode: s.mode, map: s.map, bots: s.bots, players: R ? people(R) : 0, max: r ? r.max : L.ROOM.MAX, state: r ? r.state : 'lobby' };
}

// ----- connections -----
const conns = new Set();
const byAddr = new Map();
const makes = new Map(); // key -> [times]
let nextId = 1;
function onConn(ws, addr) {
  const c = { id: randomBytes(6).toString('hex'), n: nextId++, ws, key: addr ? 'a' + sha(addr).slice(0, 16) : 'c' + nextId, addr: !!addr, hi: false, R: null, member: null, watch: false, win: Date.now(), msgs: 0, strikes: 0 };
  conns.add(c); tally.conns++; tally.peak = Math.max(tally.peak, conns.size);
  if (addr) byAddr.set(c.key, (byAddr.get(c.key) || 0) + 1);
  const say = o => ws.send(JSON.stringify(o));
  ws.onmessage = text => {
    const now = Date.now();
    if (now - c.win > 1000) { if (c.msgs > LIM.rate) c.strikes++; c.msgs = 0; c.win = now; }
    if (++c.msgs > LIM.rate) { if (c.strikes > 3) ws.close(1008); return; }
    let m; try { m = JSON.parse(text); } catch (e) { if (++c.strikes > 20) ws.close(1008); return; }
    if (!m || typeof m !== 'object' || typeof m.t !== 'string') return;
    if (!c.hi) {
      if (m.t !== 'hi') return;
      if (m.v !== L.C.PROTOCOL) { say({ t: 'old', v: L.C.PROTOCOL }); setTimeout(() => ws.close(1000), 500); return; }
      c.hi = true; say({ t: 'hi', v: L.C.PROTOCOL, app: L.VERSION });
      return;
    }
    switch (m.t) {
      case 'watch': c.watch = !!m.on; if (c.watch) say({ t: 'rooms', rooms: listing() }); return;
      case 'list': say({ t: 'rooms', rooms: listing() }); return;
      case 'peek': {
        if (!Array.isArray(m.codes)) return;
        const out = [];
        for (const code of m.codes.slice(0, 20)) {
          if (!codeOk(code)) continue;
          const R = rooms.get(code), s = saved[code], p = POOLS.find(x => x.code === code);
          out.push({ code, open: !!R && people(R) > 0, known: !!(R || s || p), name: R ? R.room.name : s ? s.name : p ? p.name : '', players: R ? people(R) : 0, max: L.ROOM.MAX });
        }
        say({ t: 'peek', rooms: out });
        return;
      }
      case 'make': return make(c, m, say);
      case 'join': return join(c, m.code, say);
      case 'leave': leave(c, 'left'); return;
      default:
        if (c.member && c.R) c.R.room.message(c.member, text);
    }
  };
  ws.onclose = () => {
    conns.delete(c);
    if (c.addr) { const n = (byAddr.get(c.key) || 1) - 1; if (n > 0) byAddr.set(c.key, n); else byAddr.delete(c.key); }
    leave(c, 'lost');
  };
}
function leave(c, why) {
  const R = c.R, m = c.member;
  c.R = null; c.member = null;
  if (R && m) R.room.drop(m, why);
}
function join(c, code, say, made) { // made: { token } when this socket just opened the room
  code = typeof code === 'string' ? code.toUpperCase() : '';
  if (!codeOk(code)) return say({ t: 'nope', why: 'noroom' });
  let R = rooms.get(code);
  if (!R) {
    const awake = [...rooms.values()].length;
    if (awake >= LIM.rooms) return say({ t: 'nope', why: 'busy' });
    R = wake(code);
  }
  if (!R) return say({ t: 'nope', why: 'noroom' });
  const ban = R.banned.get(c.key);
  if (ban && ban > Date.now()) return say({ t: 'nope', why: 'banned' });
  if (R.room.full()) return say({ t: 'nope', why: 'full' });
  if (c.R) leave(c, 'left');
  c.R = R;
  c.member = R.room.addMember(c.id, { conn: c });
  tally.joins++;
  say(made ? { t: 'made', code, name: R.room.name, token: made.token || undefined } : { t: 'joined', code, name: R.room.name });
}
function make(c, m, say) {
  const keep = typeof m.keep === 'string' && /^[0-9a-f]{32}$/.test(m.keep) ? m.keep : null;
  if (keep) { // open a public room you made before, under the same code, with you running it
    const h = sha(keep), code = Object.keys(saved).find(k => saved[k].keep === h);
    if (!code) return say({ t: 'nope', why: 'keep' });
    join(c, code, say, { token: keep });
    const R = rooms.get(code);
    if (R && c.member) { R.room.bossNext = c.id; }
    return;
  }
  const now = Date.now(), recent = (makes.get(c.key) || []).filter(t => now - t < 10 * 60e3);
  if (recent.length >= LIM.makes) return say({ t: 'nope', why: 'many' });
  if (rooms.size >= LIM.rooms) return say({ t: 'nope', why: 'busy' });
  const pub = !!m.pub;
  const name = pub ? L.cleanRoomName(m.name) : '';
  if (pub && !name) return say({ t: 'nope', why: 'name' });
  const code = newCode(); if (!code) return say({ t: 'nope', why: 'busy' });
  const settings = L.Room.cleanSettings(m.settings, { mode: 'blitz', map: 'random', bots: 8, fair: true });
  recent.push(now); makes.set(c.key, recent); tally.made++;
  makeRoom(code, { name, pub, settings });
  let token = null;
  if (pub) { token = randomBytes(16).toString('hex'); saved[code] = { name, settings, keep: sha(token), made: now, last: now }; persist(); }
  join(c, code, say, { token });
}

// ----- the clock: every awake room steps at 60 Hz -----
let last = performance.now(), acc = 0;
setInterval(() => {
  const t = performance.now(); acc += Math.min(250, t - last); last = t;
  let n = 0;
  while (acc >= TICK_MS && n++ < 5) {
    acc -= TICK_MS;
    for (const R of rooms.values()) {
      if (people(R) === 0) continue; // asleep
      try { R.room.step(); } catch (e) { log(`room step failed: ${e.stack}`); closeRoom(R, 'error'); }
    }
  }
  if (acc > TICK_MS * 5) { acc = 0; tally.slowTicks++; }
  const spent = performance.now() - t; if (spent > 12) tally.slowTicks++;
}, 8);
function closeRoom(R) {
  for (const m of [...R.room.members.values()]) { const c = m.conn; if (c) { c.R = null; c.member = null; } }
  R.room.close(); rooms.delete(R.code);
}
// housekeeping: whoever runs a reopened room, empty rooms, dead sockets, the public list
setInterval(() => {
  const now = Date.now();
  for (const R of [...rooms.values()]) {
    const r = R.room;
    if (r.bossNext) { const m = r.members.get(r.bossNext); if (m && m.profile) { r.bossId = m.id; r.bossNext = null; r.broadcastLobby(); } else if (!m) r.bossNext = null; }
    if (people(R) > 0) { R.emptyAt = 0; if (r.isPublic && saved[R.code]) saved[R.code].last = now; continue; }
    if (!R.emptyAt) R.emptyAt = now;
    if (!R.pool && now - R.emptyAt > LIM.emptyMs) closeRoom(R);
    else if (R.pool && now - R.emptyAt > 10 * 60e3) closeRoom(R); // a pool asleep for long gives its memory back; it wakes fresh
  }
  for (const [k, list] of makes) if (!list.some(t => now - t < 10 * 60e3)) makes.delete(k);
}, 1000);
setInterval(() => {
  const now = Date.now(), list = JSON.stringify({ t: 'rooms', rooms: listing() });
  for (const c of conns) {
    if (now - c.ws.lastSeen > LIM.idleMs) { c.ws.terminate(); continue; }
    c.ws.ping();
    if (c.watch && !c.R) c.ws.send(list);
  }
}, 4000);
setInterval(() => {
  const awake = [...rooms.values()].filter(R => people(R) > 0).length;
  log(`conns ${conns.size} peak ${tally.peak} rooms ${rooms.size} awake ${awake} saved ${Object.keys(saved).length} | 10min: new ${tally.conns} joins ${tally.joins} made ${tally.made} matches ${tally.matches} kicks ${tally.kicks} refused ${tally.refused} cut ${tally.cut} slow ${tally.slowTicks} | rss ${(process.memoryUsage().rss / 1e6).toFixed(0)}MB`);
  Object.assign(tally, { conns: 0, peak: conns.size, matches: 0, made: 0, joins: 0, kicks: 0, refused: 0, cut: 0, slowTicks: 0 });
}, 10 * 60e3).unref();

// ----- http: a health check and the socket; nothing else -----
const server = createServer((req, res) => {
  const path = (req.url || '').split('?')[0].replace(/^\/lasso(?=\/|$)/, '') || '/';
  if (req.method === 'GET' && path === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*' });
    res.end(JSON.stringify({ ok: true, v: L.C.PROTOCOL, app: L.VERSION, rooms: rooms.size, people: conns.size }));
    return;
  }
  res.writeHead(404, { 'Content-Type': 'text/plain' }); res.end('not here');
});
server.headersTimeout = 10000; server.requestTimeout = 15000; server.maxHeadersCount = 40;
server.on('upgrade', (req, socket, head) => {
  const path = (req.url || '').split('?')[0].replace(/^\/lasso(?=\/|$)/, '');
  socket.on('error', () => {});
  if (path !== '/ws') { tally.refused++; return refuse(socket, 404, 'Not Found'); }
  if (!originOk(req.headers.origin)) { tally.refused++; return refuse(socket, 403, 'Forbidden'); }
  // behind Funnel every socket comes from the local proxy, which names the real address in X-Forwarded-For;
  // it is only ever kept hashed, in memory, to cap sockets per address
  const remote = socket.remoteAddress || '';
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  const addr = /^(::1|127\.|::ffff:127\.)/.test(remote) ? (fwd && fwd.length < 64 ? fwd : '') : remote;
  const key = addr ? 'a' + sha(addr).slice(0, 16) : null;
  if (conns.size >= LIM.conns || (key && (byAddr.get(key) || 0) >= LIM.perAddr)) { tally.refused++; return refuse(socket, 503, 'Busy'); }
  const ws = accept(req, socket, head, { maxMessage: LIM.msg });
  if (ws) onConn(ws, addr);
});
server.listen(PORT, HOST, () => log(`listening on ${HOST}:${PORT}, protocol ${L.C.PROTOCOL}, app ${L.VERSION}`));
process.on('uncaughtException', e => { log(`crash: ${e.stack}`); process.exit(1); });
process.on('SIGTERM', () => { for (const R of rooms.values()) R.room.close(); process.exit(0); });
