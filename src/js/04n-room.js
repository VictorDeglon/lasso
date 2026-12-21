// ---------- rooms: the authoritative match logic every kind of room shares (no DOM) ----------
// A Room runs one match and the lobby around it. The LASSO server runs public pools and online rooms with
// it; a browser runs one when it hosts peer to peer (when the server can't be reached, and nearby parties).
// The owner supplies the transport: io.send(member, text), io.buffered(member) (bytes still queued on that
// link) and io.close(member). Members only ever send steering, an ability press and a few requests; every
// field is checked here before it touches the world.

const EMOTES = ['GG', 'Nice loop!', 'Oops', 'Come at me', 'Truce?', 'Run!'];
const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'dick', 'pussy', 'cock', 'nazi', 'hitler', 'rape'];
function cleanName(s) {
  let n = String(s || '').replace(/[^\p{L}\p{N} _.\-!?']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const low = n.toLowerCase().replace(/[^a-z]/g, '');
  if (!n || BAD_WORDS.some(w => low.includes(w))) n = 'Player' + Math.floor(Math.random() * 900 + 100);
  return n;
}
// public room names show up on strangers' screens: same filter, a little longer, and no fallback name
function cleanRoomName(s) {
  const n = String(s || '').replace(/[^\p{L}\p{N} _.\-!?'&]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 22);
  const low = n.toLowerCase().replace(/[^a-z]/g, '');
  return !n || BAD_WORDS.some(w => low.includes(w)) ? '' : n;
}

function skinColor(s) {
  if (!s) return PALETTE[0];
  if (s.land) return s.land;
  const [r, g, b] = hexToRgb(s.a), lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.18) return s.b; // very dark skins paint their land in their accent colour
  if (lum > 0.93) return s.b;
  return s.a;
}

// ----- compact encoding shared by every host and client -----
const Wire = {
  FLAG: { alive: 1, outside: 2, aegis: 4, frost: 8, surge: 16, dash: 32, star: 64, boost: 128, storm: 256 },
  flags(p) {
    const F = this.FLAG; let f = 0;
    if (p.alive) f |= F.alive; if (p.outside) f |= F.outside; if (p.fx.aegis > 0) f |= F.aegis; if (p.fx.frost > 0) f |= F.frost;
    if (p.fx.surge > 0) f |= F.surge; if (p.fx.dash > 0) f |= F.dash; if (p.fx.star > 0) f |= F.star; if (p.fx.boost > 0) f |= F.boost; if (p.stormT > 0) f |= F.storm;
    return f;
  },
  pts(arr, from) { const o = []; for (let i = from; i < arr.length; i++) { const v = arr[i]; o.push(v !== v ? -999999 : Math.round(v * 100)); } return o; },
  unpts(o, into) { for (const v of o) into.push(v === -999999 ? NaN : v / 100); },
  runs(world) {
    const ch = world.changes; if (!ch.length) return null;
    const idx = Array.from(new Set(ch)).sort((a, b) => a - b), out = [];
    let s = idx[0], len = 1, o = world.owner[s];
    for (let k = 1; k < idx.length; k++) {
      const i = idx[k], v = world.owner[i];
      if (i === s + len && v === o) len++;
      else { out.push(s, len, o); s = i; len = 1; o = v; }
    }
    out.push(s, len, o);
    return out;
  },
  rle(arr) { const out = []; let v = arr[0], n = 1; for (let i = 1; i < arr.length; i++) { if (arr[i] === v) n++; else { out.push(v, n); v = arr[i]; n = 1; } } out.push(v, n); return out; },
  unrle(r, into) { let k = 0; for (let i = 0; i < r.length; i += 2) { into.fill(r[i], k, k + r[i + 1]); k += r[i + 1]; } },
  ev(e) {
    const o = Object.assign({}, e);
    for (const k of ['x', 'y', 'tx', 'ty']) if (typeof o[k] === 'number') o[k] = Math.round(o[k] * 10) / 10;
    if (typeof o.pct === 'number') o.pct = Math.round(o.pct * 1e4) / 1e4;
    return o;
  },
  pu(world) { return world.powerups.map(u => [u.id, u.type, Math.round(u.x * 10), Math.round(u.y * 10)]); },
  meta(world) {
    return {
      t: 'meta',
      fac: world.factions.slice(1).map(f => [f.fid, f.color, f.name, f.skin]),
      pl: world.players.map(p => p && !p.gone ? [p.pid, p.name, p.color, p.skin, p.trailFx, p.title || '', (p.human ? 1 : 0) | (p.nemesis ? 2 : 0) | (p.benched ? 4 : 0), p.team, p.deathFx || 'pop', p.fid] : null).filter(Boolean),
    };
  },
};

const ROOM = {
  MAX: 8,              // people in one room
  BACKLOG: 48 * 1024,  // bytes waiting on a link before its snapshots hold off and it gets one catch-up instead
  RING: 40,            // snapshot windows (2 s) kept so a member who fell behind can be caught up with deltas
  HOLD_S: 30,          // a dropped connection keeps its seat (off the field) this long
  BOT_STEPS: [0, 4, 8, 12, 16],
};
const MP_TIERS = [['rookie', 2], ['pro', 5], ['elite', 3]];

function randomToken(n = 12) {
  const g = typeof globalThis !== 'undefined' ? globalThis.crypto : null;
  const a = new Uint8Array(n);
  if (g && g.getRandomValues) g.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.random() * 256 | 0;
  return Array.from(a, b => b.toString(16).padStart(2, '0')).join('');
}
function pickTier(rng, weights) { return rng.weighted(weights.map(([k, w]) => ({ k, w }))).k; }

// A bot's look and brain for a given tier. avoidColor keeps it from wearing a colour close to yours.
function botSpecFor(world, rng, tier, forced, avoidColor) {
  if (forced && forced.tier) tier = forced.tier;
  const live = world.players.filter(p => p && !p.gone && p.alive);
  const used = new Set(live.map(p => p.name));
  let name = rng.pick(BOT_NAMES); for (let t = 0; t < 10 && used.has(name); t++) name = rng.pick(BOT_NAMES);
  const rar = { rookie: ['common', 'common', 'rare'], pro: ['common', 'rare', 'rare', 'epic'], elite: ['rare', 'epic', 'epic', 'legendary'], warlord: ['epic', 'legendary', 'mythic'] }[tier] || ['common', 'rare'];
  const r = rng.pick(rar);
  const usedCols = live.map(p => p.color);
  let skin = null;
  for (let t = 0; t < 12; t++) {
    const cand = rng.pick(SKINS.filter(s => s.rarity === r && !s.earned));
    const col = skinColor(cand);
    const close = (c) => { const A = hexToRgb(c), B = hexToRgb(col); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]) < 70; };
    skin = cand;
    if ((!avoidColor || !close(avoidColor)) && !usedCols.some(close)) break;
  }
  const trailFx = tier === 'rookie' ? 'none' : rng.chance(tier === 'pro' ? 0.25 : 0.6) ? rng.pick(TRAILS.filter(t => !t.sig)).id : 'none';
  const abilities = Object.keys(ABILITIES).filter(id => tier !== 'rookie' || id === 'dash');
  const spec = { name, color: skinColor(skin), skin: skin.id, trailFx, tier, personality: rng.pick(Object.keys(PERSONALITIES)), ability: rng.pick(abilities), deathFx: rng.pick(DEATHFX).id, isBot: true };
  return Object.assign(spec, forced || {});
}

// Team bots: every third one is a step up, so even early crews mix rookies with a veteran or two.
function fillTeamBots(world, rng, count, pick, spec) {
  const order = ['rookie', 'pro', 'elite', 'warlord'];
  const tiers = Array.from({ length: count }, (_, i) => { const k = pick(); return i % 3 === 0 ? order[Math.min(order.indexOf(k) + 1, 3)] : k; })
    .sort((a, b) => order.indexOf(b) - order.indexOf(a));
  const roles = ['hunter', 'turtle', 'greedy', 'balanced', 'chaotic'];
  for (let i = 0; i < count; i++) {
    const team = world.smallestTeam();
    const size = world.players.filter(p => p && !p.gone && p.team === team && p.isBot).length;
    world.addPlayer(spec({ team, tier: tiers[i], personality: roles[size % roles.length] }));
  }
}

// What a player's match came to, for the results screen and the progression rewards.
function matchSummary(w, p, extra = {}) {
  const f = w.factions[p.fid], finalPct = p.alive ? f.count / w.claimable : 0;
  const rk = w.ranking(), res = w.result || { reason: 'quit', order: [] };
  let place;
  if (w.mode.teams) place = rk.findIndex(r => r.team === p.team) + 1;
  else if (w.modeId === 'royale') place = (res.order.indexOf(p.pid) + 1) || rk.length;
  else if ((w.modeId === 'classic' || w.mode.persistent) && !p.alive) place = Math.min(p.stats.bestRank, rk.length);
  else place = rk.findIndex(r => r.pid === p.pid) + 1 || rk.length;
  let won = false;
  if (w.result) {
    if (w.mode.persistent) won = res.winner === p.pid;
    else if (w.modeId === 'classic') won = res.reason === 'domination' && p.alive;
    else if (w.modeId === 'royale') won = res.order[0] === p.pid && p.alive;
    else if (w.mode.teams) won = res.winnerTeam === p.team;
    else if (w.modeId === 'duel') won = res.reason === 'last' ? p.alive : place === 1 && finalPct > 0;
    else won = place === 1 && finalPct > 0;
  }
  const st = p.stats;
  return Object.assign({
    mode: w.modeId, theme: w.map.def.theme, mapId: null,
    pct: Math.max(st.maxPct, finalPct), finalPct, gold: st.gold || 0, mapType: w.map.type, kills: st.kills, captures: st.captures, cells: st.cells, powerups: st.powerups, abilities: st.abilities,
    combo: st.bestCombo, life: Math.max(st.longestLife, p.alive ? w.time - st.lifeStart : 0), place, players: rk.length, won, reason: res.reason,
    died: !p.alive, cause: null, killedBy: st.killedBy, duration: p.joinT != null ? w.time - p.joinT : w.time,
    arena: 0, arenaWinner: w.mode.persistent && res.winner && res.winner !== p.pid ? (w.players[res.winner - 1] || {}).name : null, realDuration: w.time,
    multiplayer: true, score: st.score, team: p.team,
  }, extra);
}

class Room {
  // o: { code, io, name, isPublic, pool, settings, local, botCfg, tiers, botSpec, max, now, token, auto, on }
  //   local: the browser hosting it, { profile() -> {name, skin, level, verified}, addTo(world) -> player }
  //   auto:  the room ends and (as a pool) restarts its own rounds; a browser host drives that itself
  //   on:    change(), left(name, why), emote(pid, id), pause(state), kicked(member), ended()
  constructor(o) {
    this.code = o.code || null; this.io = o.io; this.on = o.on || {};
    this.name = o.name || ''; this.isPublic = !!o.isPublic; this.pool = !!o.pool; this.auto = !!o.auto;
    this.local = o.local || null;
    this.settings = Room.cleanSettings(o.settings, { mode: 'blitz', map: 'random', bots: 8, fair: true }, this.pool);
    this.botCfg = o.botCfg || botConfig({});
    this.tiers = o.tiers || MP_TIERS;
    this.botSpec = o.botSpec || ((w, rng, forced) => botSpecFor(w, rng, pickTier(rng, this.tiers), forced));
    this.max = o.max || ROOM.MAX;
    this.now = o.now || (() => performance.now());
    this.token = o.token || randomToken;
    this.members = new Map(); this.held = new Map();
    this.state = 'lobby'; this.world = null; this.paused = null; this.bossId = null; this.round = 0;
    this.k = 0; this.ring = []; this.evq = []; this.sent = new Map(); this.metaVer = 0; this.puKey = ''; this.pendingJoin = [];
    this.overAt = 0; this.restartAt = 0;
  }
  static cleanSettings(s, cur, pool) {
    const o = Object.assign({}, cur);
    if (s && typeof s === 'object') {
      if (typeof s.mode === 'string' && MODES[s.mode] && s.mode !== 'duel' && (pool || s.mode !== 'arena')) o.mode = s.mode;
      if (typeof s.map === 'string' && (s.map === 'random' || MAPS.some(m => m.id === s.map))) o.map = s.map;
      if (pool ? (Number.isInteger(s.bots) && s.bots >= 4 && s.bots <= 24) : ROOM.BOT_STEPS.includes(s.bots)) o.bots = s.bots;
      if (typeof s.fair === 'boolean') o.fair = s.fair;
    }
    if (pool) o.mode = 'arena';
    return o;
  }
  // earned and signature cosmetics are player-only and need a save that passed its signature check
  static profile(m) {
    return {
      name: cleanName(m.name), skin: SKIN[m.skin] && (!SKIN[m.skin].earned || m.verified) ? m.skin : 'c-3',
      trailFx: TRAIL[m.trail] && (!TRAIL[m.trail].sig || m.verified) ? m.trail : 'none', deathFx: DEATH[m.death] ? m.death : 'pop',
      title: TITLE[m.title] ? TITLE[m.title].name : '', level: clamp(m.level | 0, 1, MAX_LEVEL), asc: clamp(m.asc | 0, 0, 10),
      verified: !!m.verified, perks: Array.isArray(m.perks) ? m.perks.filter(p => PERKS[p]).slice(0, 3) : [], ability: ABILITIES[m.ability] ? m.ability : 'dash',
    };
  }

  // ----- members -----
  addMember(id, extra) {
    const m = Object.assign({ id, profile: null, pid: 0, msgs: 0, win: this.now(), strikes: 0, bad: 0, ping: 0, k: -1, metaVer: -1, lastEmote: 0, benched: false, seat: null, joinT: 0 }, extra);
    this.members.set(id, m);
    return m;
  }
  seated() { let n = 0; for (const m of this.members.values()) if (m.profile) n++; return n; }
  humans() { return this.seated() + (this.local ? 1 : 0); }
  full() { return this.humans() >= this.max; }
  isBoss(m) { return !this.local && !this.pool && !!m && m.id === this.bossId; }
  send(m, o) { this.io.send(m, typeof o === 'string' ? o : JSON.stringify(o)); }
  broadcast(o) { const s = typeof o === 'string' ? o : JSON.stringify(o); for (const m of this.members.values()) if (m.profile) this.io.send(m, s); }
  playerOf(m) {
    const w = this.world; if (!w || !m.pid || this.state !== 'playing') return null;
    const p = w.players[m.pid - 1]; return p && p.netId === m.id && !p.gone ? p : null;
  }
  strike(m) { if (++m.bad > 20) this.kick(m, 'flooding'); }

  message(m, data) {
    if (!this.members.has(m.id)) return;
    if (typeof data !== 'string' || data.length > 4096) return this.strike(m);
    const now = this.now();
    if (now - m.win > 1000) { if (m.msgs > 150) m.strikes++; m.msgs = 0; m.win = now; }
    if (++m.msgs > 150) { if (m.strikes > 3) this.kick(m, 'flooding'); return; }
    let x; try { x = JSON.parse(data); } catch (e) { return this.strike(m); }
    if (!x || typeof x !== 'object' || typeof x.t !== 'string') return this.strike(m);
    if (x.t === 'hello') return this.hello(m, x);
    if (!m.profile) return;
    switch (x.t) {
      case 'in': {
        const p = this.playerOf(m); if (!p) return;
        if (typeof x.a === 'number' && isFinite(x.a)) p.target = x.a;
        if (typeof x.s === 'number' && x.s > p.lastSeq) p.lastSeq = x.s;
        break;
      }
      case 'ab': { const p = this.playerOf(m); if (p) p.wantAbility = true; break; }
      case 'emote': {
        const p = this.playerOf(m), id = x.id | 0;
        if (!p || id < 0 || id >= EMOTES.length || now - m.lastEmote < 2500) return;
        m.lastEmote = now;
        this.emote(p.pid, id);
        break;
      }
      case 'ping': this.send(m, { t: 'pong', c: typeof x.c === 'number' && isFinite(x.c) ? x.c : 0 }); break;
      case 'rtt': m.ping = clamp(x.ms | 0, 0, 9999); break;
      case 'pause': this.pause(m); break;
      case 'resume': this.resume(m); break;
      case 'set':
        if (!this.isBoss(m) || this.state !== 'lobby') return;
        this.settings = Room.cleanSettings(x.s, this.settings, this.pool);
        this.broadcastLobby();
        break;
      case 'start': if (this.isBoss(m) && this.state === 'lobby') this.start(); break;
      case 'kick': { if (!this.isBoss(m)) return; const t = this.members.get(String(x.id)); if (t && t !== m) this.kick(t, 'kicked'); break; }
    }
  }
  hello(m, x) {
    if (m.profile) return;
    if (x.v !== C.PROTOCOL) { this.send(m, { t: 'kick', why: 'version' }); setTimeout(() => this.drop(m, 'version'), 300); return; }
    if (this.full()) { this.send(m, { t: 'kick', why: 'full' }); setTimeout(() => this.drop(m, 'full'), 300); return; }
    m.profile = Room.profile(x);
    if (!this.local && !this.pool && !this.bossId) this.bossId = m.id;
    const h = typeof x.seat === 'string' ? this.held.get(x.seat) : null;
    m.seat = this.token(12);
    this.send(m, { t: 'welcome', code: this.code, you: m.id, seat: m.seat, name: this.name, pub: this.isPublic, pool: this.pool });
    if (this.state === 'playing') {
      const p = h ? this.world.players[h.pid - 1] : null;
      if (p && !p.gone && p.human && p.netId === h.netId) { // back from a dropped connection: same player, same land
        this.held.delete(x.seat);
        p.netId = m.id; m.pid = p.pid; m.joinT = h.joinT;
        if (h.benched) m.benched = true; else if (this.world.unbench(p)) this.metaVer++;
        this.sendInit(m);
      } else { if (this.paused) this.thaw(); this.pendingJoin.push(m); }
    } else if (this.pool && this.auto && !this.restartAt) this.restartAt = this.now(); // a sleeping pool wakes up
    this.broadcastLobby();
  }
  kick(m, why) {
    if (!this.members.has(m.id)) return;
    this.send(m, { t: 'kick', why });
    if (why === 'kicked' && this.on.kicked) this.on.kicked(m);
    setTimeout(() => this.drop(m, why), 200);
  }
  // why 'lost' (the connection dropped without a goodbye) holds the seat, off the field, for a while
  drop(m, why) {
    if (!this.members.has(m.id)) return;
    this.members.delete(m.id);
    this.io.close(m);
    const p = this.playerOf(m);
    if (p) {
      if (why === 'lost' && m.seat) { // keep the seat a little while, off the field, for a reconnect
        this.held.set(m.seat, { pid: p.pid, netId: m.id, until: this.now() + ROOM.HOLD_S * 1000, joinT: m.joinT, benched: !!m.benched });
        if (this.world.bench(p)) this.metaVer++;
      } else { this.world.removePlayer(p); this.metaVer++; }
    }
    this.pendingJoin = this.pendingJoin.filter(x => x !== m);
    if (this.paused && this.paused.by === m.id) this.paused = null;
    if (this.bossId === m.id) { this.bossId = null; for (const o of this.members.values()) if (o.profile) { this.bossId = o.id; break; } }
    if (this.on.left) this.on.left(m.profile ? m.profile.name : null, why);
    this.broadcastLobby();
  }
  expireHeld() {
    const now = this.now();
    for (const [seat, h] of this.held) {
      if (now < h.until) continue;
      this.held.delete(seat);
      const p = this.world && this.world.players[h.pid - 1];
      if (p && !p.gone && p.netId === h.netId) { this.world.removePlayer(p); this.metaVer++; }
    }
  }
  emote(pid, id) { this.broadcast({ t: 'emote', pid, id }); if (this.on.emote) this.on.emote(pid, id); }
  roster() {
    const out = [];
    if (this.local) out.push(Object.assign({ host: true, ping: 0 }, this.local.profile()));
    for (const m of this.members.values()) if (m.profile) out.push({ id: m.id, name: m.profile.name, skin: m.profile.skin, level: m.profile.level, verified: m.profile.verified, ping: m.ping, host: m.id === this.bossId && !this.pool, away: !!m.benched });
    return out;
  }
  lobbyInfo() { return { t: 'lobby', code: this.code, name: this.name, pub: this.isPublic, pool: this.pool, players: this.roster(), settings: this.settings, state: this.state, max: this.max }; }
  broadcastLobby() {
    const base = this.lobbyInfo();
    for (const m of this.members.values()) if (m.profile) this.send(m, Object.assign({ boss: m.id === this.bossId && !this.pool }, base));
    if (this.on.change) this.on.change();
  }

  // ----- stepping away -----
  // With other people in the match, pausing takes you off the field (World.bench): they keep playing, your
  // land stays, and you come back where your trail set out from. With nobody but bots for company the match
  // freezes until you are back, like a solo game. Nobody gets kicked and nobody drifts on while away.
  others(m) { let n = this.local && m ? 1 : 0; for (const o of this.members.values()) if (o.profile && o !== m) n++; return n; }
  localPlayer() { const w = this.world; if (!w || !this.local) return null; const p = w.players.find(q => q && q.netId === 'host' && !q.gone); return p || null; }
  pause(m) { // m: a member, or null for the browser that hosts
    if (this.state !== 'playing') return false;
    if (this.others(m) === 0) {
      if (!this.paused) this.paused = { by: m ? m.id : 'host' };
      this.tellPause(m, { on: 1, kind: 'freeze' });
      return true;
    }
    this.benchOne(m, true);
    return true;
  }
  resume(m) {
    if (this.paused && this.paused.by === (m ? m.id : 'host')) { this.paused = null; this.tellPause(m, { on: 0 }); }
    if (m ? m.benched : this.localBenched) { this.benchOne(m, false); this.tellPause(m, { on: 0 }); }
  }
  benchOne(m, on) {
    if (m) m.benched = on; else this.localBenched = on;
    const p = m ? this.playerOf(m) : this.localPlayer();
    if (p && (on ? this.world.bench(p) : this.world.unbench(p))) this.metaVer++;
    if (on) this.tellPause(m, { on: 1, kind: 'bench' });
  }
  tellPause(m, st) { if (m) this.send(m, Object.assign({ t: 'pause' }, st)); else if (this.on.pause) this.on.pause(st); }
  // someone joined a frozen match: the one who paused steps off the field instead, and play goes on
  thaw() {
    const P = this.paused; if (!P) return;
    this.paused = null;
    this.benchOne(P.by === 'host' ? null : this.members.get(P.by) || null, true);
  }
  // every person in the match has stepped away (or dropped): nothing moves until one of them is back
  allAway() {
    if (this.pendingJoin.length) return false; // someone is about to drop in: they get seated on the next window
    const w = this.world; let away = 0;
    for (const p of w.players) if (p && !p.gone && p.human) { if (!p.benched) return false; away++; }
    return away > 0;
  }

  // ----- the match -----
  start() {
    if (this.state === 'playing') return null;
    const s = this.settings, rng = new RNG((Math.random() * 1e9) >>> 0);
    let def = MAPS.find(m => m.id === s.map);
    if (!def) def = { id: 'random', name: 'Random', shape: rng.pick(SHAPE_ORDER), theme: rng.pick(THEME_ORDER), hazard: rng.pick(HAZARD_ORDER), type: rng.chance(0.4) ? rng.pick(TYPE_ORDER) : 'standard' };
    else if (this.pool && !def.type && rng.chance(0.3)) def = { ...def, type: rng.pick(TYPE_ORDER.filter(t => t !== 'standard')) };
    const mode = MODES[s.mode], humans = this.humans();
    const size = this.pool ? C.MAP_SIZE : C.MAP_SIZE * (mode.size || 1) * clamp(Math.sqrt((humans + s.bots) / 14), 0.75, 1.25);
    const map = Maps.build({ ...def, seed: rng.int(1, 1e9), size });
    const world = new World({ map, mode: s.mode, seed: rng.int(1, 1e9), fair: s.fair, humanRespawn: s.mode !== 'royale', timer: s.mode === 'classic' ? 360 : 0, botCfg: this.botCfg, botFactory: w => this.botSpec(w, rng) });
    this.world = world; this.rng = rng; this.round++;
    this.state = 'playing'; this.paused = null; this.localBenched = false; this.k = 0; this.ring = []; this.evq = []; this.sent.clear(); this.held.clear(); this.pendingJoin = [];
    this.overAt = 0; this.restartAt = 0; this.fillT = 0;
    if (this.local) this.local.addTo(world);
    for (const m of this.members.values()) if (m.profile) { m.benched = false; this.addRemote(world, m); }
    let bots = this.pool ? this.poolBots() : s.bots;
    if (map.type === 'mega') bots = Math.min(28 - humans, bots * 2);
    if (mode.teams) {
      while ((humans + bots) % mode.teams || humans + bots < mode.teams * 2) bots++; // even sides: bots fill the gaps
      fillTeamBots(world, rng, bots, () => pickTier(rng, this.tiers), f => this.botSpec(world, rng, f));
    } else for (let i = 0; i < bots; i++) world.addPlayer(this.botSpec(world, rng));
    for (const p of world.players) if (p && p.isBot && !p.deathFx) p.deathFx = 'pop';
    for (const p of world.players) if (p) this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
    this.puKey = world.powerups.map(u => u.id).join(',');
    this.metaVer++;
    for (const m of this.members.values()) if (m.profile) this.sendInit(m);
    this.broadcastLobby();
    return world;
  }
  poolBots() { return clamp(this.settings.bots - Math.max(0, this.humans() - 2), 6, 24); }
  addRemote(world, m) {
    const pr = m.profile;
    const p = world.addPlayer({ name: pr.name, skin: pr.skin, color: SKIN[pr.skin] ? skinColor(SKIN[pr.skin]) : PALETTE[0], trailFx: pr.trailFx, title: pr.title, perks: pr.perks, ability: pr.ability, netId: m.id });
    if (!p) return null;
    p.deathFx = pr.deathFx;
    m.pid = p.pid; m.joinT = world.time;
    this.metaVer++;
    return p;
  }
  pstate(p, full) {
    const s = this.sent.get(p.pid) || { ver: -1, len: 0 };
    const a = [p.pid, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.angle * 1000), Wire.flags(p), Math.round(p.vx * 100), Math.round(p.vy * 100), Math.round(Math.max(0, p.ability.cd) * 10), p.lastSeq | 0];
    if (full || s.ver !== p.trailVer) { a.push(2, ...Wire.pts(p.trailPts, 0)); }
    else if (p.trailPts.length > s.len) { a.push(1, ...Wire.pts(p.trailPts, s.len)); }
    else a.push(0);
    return a;
  }
  initFor(m) {
    const w = this.world;
    return {
      t: 'init', you: m.pid || 0, def: w.map.def, mode: w.modeId, fair: w.fair, tick: w.tick, timeLeft: w.timeLeft, k: this.k,
      meta: Wire.meta(w), owner: Wire.rle(w.owner),
      players: w.players.filter(p => p && !p.gone).map(p => this.pstate(p, true)),
      pu: Wire.pu(w), zone: w.zone ? [w.zone.cx, w.zone.cy, w.zone.r] : null, storm: w.zone ? w.zoneK : 0,
      pub: this.isPublic, pool: this.pool, round: this.round,
      pause: m.benched ? { on: 1, kind: 'bench' } : this.paused && this.paused.by === m.id ? { on: 1, kind: 'freeze' } : null,
    };
  }
  sendInit(m) { this.send(m, this.initFor(m)); m.k = this.k; m.metaVer = this.metaVer; }

  // One simulation tick. Returns the tick's events, or null while paused or between matches.
  step() {
    if (this.auto) this.autoRounds();
    const w = this.world;
    if (!w || this.state !== 'playing') return null;
    if (this.held.size && (this.heldT = (this.heldT || 0) + 1) % 30 === 0) this.expireHeld();
    if (this.paused || this.allAway()) return null;
    w.step();
    const ev = w.events; w.events = [];
    this.afterTick(ev);
    if (w.tick % 60 === 0) this.benchLimit();
    if (this.pool && w.tick % 360 === 0) this.topUp();
    if (this.auto && !this.overAt && w.over) this.overAt = this.now() + 1200;
    return ev;
  }
  autoRounds() {
    const now = this.now();
    if (this.state === 'playing' && this.overAt && now >= this.overAt) { this.end(); if (this.pool) this.restartAt = now + 7000; }
    else if (this.state === 'lobby' && this.restartAt && now >= this.restartAt) { this.restartAt = 0; this.start(); }
  }
  // In a match with no comebacks (royale) someone who stays away for two minutes is counted out, so the
  // others can still finish it.
  benchLimit() {
    const w = this.world; if (w.mode.respawn || w.humanRespawn) return;
    for (const p of w.players) if (p && p.benched && !p.gone && w.time - p.benchT > 120) { p.benched = false; p.alive = true; w.kill(p, null, 'left'); this.metaVer++; }
  }
  // pools keep their bot count up as bots die out; newcomers wait for open ground before they come in
  topUp() {
    const w = this.world; if (!w || w.over) return;
    const bots = w.players.filter(p => p && !p.gone && p.isBot).length;
    for (let i = bots; i < this.poolBots(); i++) { const p = w.addPlayer(this.botSpec(w, this.rng)); if (p) p.deathFx = p.deathFx || 'pop'; }
  }
  // After each tick. Every few ticks closes a snapshot window: members who are keeping up get the shared
  // delta; a member whose link is backed up gets nothing until it drains, then one catch-up message with
  // every land change since its last window and full trails, so a slow phone never falls further behind.
  afterTick(events) {
    const w = this.world;
    for (const e of events) {
      if (e.type === 'pu-gone') continue;
      this.evq.push(Wire.ev(e));
      if (e.type === 'rename' || e.type === 'spawn') this.metaVer++;
    }
    if (w.tick % Math.round(60 / C.NET_HZ) !== 0) return;
    const runs = Wire.runs(w); w.changes.length = 0;
    const k = ++this.k, evs = this.evq; this.evq = [];
    this.ring.push({ k, runs, ev: evs }); if (this.ring.length > ROOM.RING) this.ring.shift();
    const ps = [];
    for (const p of w.players) {
      if (!p || p.gone) continue;
      ps.push(this.pstate(p, false));
      this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
    }
    const key = w.powerups.map(u => u.id).join(','), puNew = key !== this.puKey; this.puKey = key;
    const base = { t: 's', k, tl: Math.round(w.timeLeft * 10) / 10, p: ps };
    if (runs) base.c = runs;
    if (evs.length) base.e = evs;
    if (puNew) base.pu = Wire.pu(w);
    if (w.zone) { base.z = Math.round(w.zone.r * 100) / 100; base.zk = w.zoneK; }
    let plain = null, withMeta = null;
    for (const m of this.members.values()) {
      if (!m.profile || m.k < 0) continue;
      if (this.io.buffered(m) > ROOM.BACKLOG) continue;
      if (m.k === k - 1) {
        if (m.metaVer !== this.metaVer) this.io.send(m, withMeta || (withMeta = JSON.stringify(Object.assign({ meta: Wire.meta(w) }, base))));
        else this.io.send(m, plain || (plain = JSON.stringify(base)));
      } else this.io.send(m, this.catchUp(m, k, base));
      m.k = k; m.metaVer = this.metaVer;
    }
    // late joiners get their full state right after a window closes, so the next delta lines up
    if (this.pendingJoin.length) {
      for (const m of this.pendingJoin) {
        if (!this.members.has(m.id) || !m.profile) continue;
        const p = this.addRemote(w, m);
        if (p) this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
        this.sendInit(m);
      }
      this.pendingJoin = [];
    }
  }
  catchUp(m, k, base) {
    const w = this.world;
    const s = { t: 's', k, tl: base.tl, cu: 1, meta: Wire.meta(w), pu: Wire.pu(w), p: w.players.filter(p => p && !p.gone).map(p => this.pstate(p, true)) };
    if (base.z !== undefined) { s.z = base.z; s.zk = base.zk; }
    const first = this.ring[0];
    if (!first || m.k + 1 < first.k) s.o = Wire.rle(w.owner); // too far behind for the ring: the whole board
    else {
      const c = [], e = [];
      for (const r of this.ring) if (r.k > m.k) { if (r.runs) for (const v of r.runs) c.push(v); for (const x of r.ev) e.push(x); }
      if (c.length) s.c = c;
      if (e.length) s.e = e.slice(-120);
    }
    return JSON.stringify(s);
  }
  end() {
    const w = this.world; if (!w || this.state !== 'playing') return;
    if (!w.result) w.finish('time');
    this.state = 'lobby'; this.paused = null; this.localBenched = false; this.held.clear(); this.pendingJoin = []; this.overAt = 0;
    const rank = w.ranking().slice(0, 12);
    for (const m of this.members.values()) {
      if (!m.profile) continue;
      const p = m.pid ? w.players[m.pid - 1] : null;
      this.send(m, { t: 'end', result: w.result, rank, you: p && p.netId === m.id ? matchSummary(w, p) : null, next: this.pool ? 7 : 0 });
      m.pid = 0; m.k = -1;
    }
    this.broadcastLobby();
    if (this.on.ended) this.on.ended();
  }
  close() {
    this.broadcast({ t: 'bye' });
    for (const m of this.members.values()) this.io.close(m);
    this.members.clear(); this.held.clear(); this.world = null; this.state = 'closed';
  }
}

// Client-side mirror of the world: enough state to render and run the HUD, nothing authoritative.
class ClientWorld {
  constructor(init) {
    const def = init.def;
    this.map = Maps.build(def);
    this.w = this.map.w; this.h = this.map.h; this.N = this.w * this.h;
    this.modeId = init.mode; this.mode = MODES[init.mode]; this.fair = init.fair;
    this.owner = new Uint8Array(this.N); this.storm = new Uint8Array(this.N);
    this.factions = [null]; this.players = []; this.powerups = [];
    this.dirty = new Set(); this.changes = [];
    this.claimable = this.map.claimable; this.tick = init.tick; this.timeLeft = init.timeLeft;
    this.over = false; this.result = null; this.time = 0;
    this.off = null; this.lateAvg = 0; this.lateDev = 0; this.delay = 110; this.lastT = 0;
    this.gold = this.map.gold ? this.map.gold.slice() : null;
    this.applyMeta(init.meta);
    Wire.unrle(init.owner, this.owner);
    if (this.gold) for (let i = 0; i < this.N; i++) if (this.owner[i]) this.gold[i] = 0;
    this.recount();
    if (init.zone) {
      const m = this.map, cells = [], d = new Float32Array(this.N);
      for (let i = 0; i < this.N; i++) if (m.solid[i] === 0) { cells.push(i); d[i] = dist2(i % this.w + 0.5, ((i / this.w) | 0) + 0.5, m.cx, m.cy); }
      cells.sort((a, b) => d[b] - d[a]);
      this.zoneCells = cells; this.zoneK = 0;
      this.zone = { cx: init.zone[0], cy: init.zone[1], r: init.zone[2] };
      this.advanceStorm(init.storm || 0);
    }
    const t0 = this.stamp(init.k || 0, performance.now());
    for (const a of init.players) this.applyPlayer(a, t0);
    this.applyPu(init.pu);
  }
  // Samples are placed on a timeline built from the window number the host stamped on them, not from when
  // they happened to arrive, so a bumpy connection doesn't make everyone else stutter. The render delay
  // follows how late snapshots have been arriving: it grows quickly when the line gets bumpy and eases back
  // down slowly once it settles.
  stamp(k, now) {
    const T = 1000 / C.NET_HZ, base = k * T, est = now - base;
    if (this.off === null || est - this.off > 1500) { // first sample, or back after a pause: start the clock over
      this.off = est; this.lateAvg = 0; this.lateDev = 0; this.lastT = 0;
      for (const p of this.players) if (p) p.buf = [];
    } else if (est < this.off) this.off = est;
    else this.off += (est - this.off) * 0.01;
    const late = est - this.off;
    this.lateAvg = lerp(this.lateAvg, late, 0.1); this.lateDev = lerp(this.lateDev, Math.abs(late - this.lateAvg), 0.1);
    const want = clamp(T + this.lateAvg + 2.5 * this.lateDev + 15, 70, 320);
    this.delay = lerp(this.delay, want, want > this.delay ? 0.3 : 0.03);
    const t = Math.max(base + this.off, this.lastT + 1);
    this.lastT = t;
    return t;
  }
  applyMeta(meta) {
    for (const [fid, color, name, skin] of meta.fac) {
      let f = this.factions[fid];
      if (!f) { f = this.factions[fid] = { fid, color, name, skin, count: 0, minX: 1e9, minY: 1e9, maxX: -1, maxY: -1 }; }
      if (f.color !== color || f.skin !== skin) this.dirty.add(fid);
      f.color = color; f.name = name; f.skin = skin;
    }
    for (let i = 1; i < this.factions.length; i++) if (!this.factions[i]) this.factions[i] = { fid: i, color: '#888', name: '', skin: 'solid', count: 0, minX: 1e9, minY: 1e9, maxX: -1, maxY: -1 };
    const seen = new Set();
    for (const [pid, name, color, skin, trailFx, title, fl, team, deathFx, fid] of meta.pl) {
      seen.add(pid);
      let p = this.players[pid - 1];
      if (!p) p = this.players[pid - 1] = this.blank(pid);
      Object.assign(p, { name, color, skin, trailFx, title, human: !!(fl & 1), isBot: !(fl & 1), nemesis: fl & 2 ? 1 : null, away: !!(fl & 4), benched: !!(fl & 4), team, deathFx, fid, gone: false });
    }
    for (const p of this.players) if (p && !seen.has(p.pid)) { p.gone = true; p.alive = false; }
  }
  blank(pid) {
    return { pid, fid: pid, name: '', color: '#888', skin: 'c-0', alive: false, outside: false, x: 0, y: 0, rx: 0, ry: 0, angle: 0, vx: 0, vy: 0, trailPts: [], fx: { aegis: 0, frost: 0, surge: 0, dash: 0, star: 0, boost: 0 }, stormT: 0, buf: [], cd: 0, ack: 0, kit: perkKit([], true), speedMul: 1, ex: 0, ey: 0, target: 0, portalCd: 0, ability: { id: 'dash', cd: 0 } };
  }
  recount() {
    for (let f = 1; f < this.factions.length; f++) { const fa = this.factions[f]; fa.count = 0; fa.minX = fa.minY = 1e9; fa.maxX = fa.maxY = -1; }
    const w = this.w;
    for (let i = 0; i < this.N; i++) {
      const o = this.owner[i]; if (!o) continue;
      const fa = this.factions[o] || (this.factions[o] = { fid: o, color: '#888', name: '', skin: 'solid', count: 0, minX: 1e9, minY: 1e9, maxX: -1, maxY: -1 });
      fa.count++; const x = i % w, y = (i - x) / w;
      if (x < fa.minX) fa.minX = x; if (x > fa.maxX) fa.maxX = x; if (y < fa.minY) fa.minY = y; if (y > fa.maxY) fa.maxY = y;
    }
    for (let f = 1; f < this.factions.length; f++) this.dirty.add(f);
  }
  setOwner(i, f) {
    const o = this.owner[i]; if (o === f) return;
    if (f && this.gold) this.gold[i] = 0;
    if (o && this.factions[o]) { this.factions[o].count--; this.dirty.add(o); }
    this.owner[i] = f;
    if (f) {
      const fa = this.factions[f] || (this.factions[f] = { fid: f, color: '#888', name: '', skin: 'solid', count: 0, minX: 1e9, minY: 1e9, maxX: -1, maxY: -1 });
      fa.count++; this.dirty.add(f);
      const x = i % this.w, y = (i - x) / this.w;
      if (x < fa.minX) fa.minX = x; if (x > fa.maxX) fa.maxX = x; if (y < fa.minY) fa.minY = y; if (y > fa.maxY) fa.maxY = y;
    }
  }
  advanceStorm(k) { while (this.zoneK < k && this.zoneK < this.zoneCells.length) this.storm[this.zoneCells[this.zoneK++]] = 1; }
  applyPlayer(a, now) {
    const pid = a[0];
    let p = this.players[pid - 1]; if (!p) p = this.players[pid - 1] = this.blank(pid);
    const F = Wire.FLAG, fl = a[4];
    const wasAlive = p.alive;
    p.x = a[1] / 100; p.y = a[2] / 100; p.angle = a[3] / 1000; p.vx = a[5] / 100; p.vy = a[6] / 100; p.cd = a[7] / 10; p.ack = a[8];
    p.alive = !!(fl & F.alive); p.outside = !!(fl & F.outside);
    p.fx.aegis = fl & F.aegis ? 1 : 0; p.fx.frost = fl & F.frost ? 1 : 0; p.fx.surge = fl & F.surge ? 1 : 0; p.fx.dash = fl & F.dash ? 1 : 0; p.fx.star = fl & F.star ? 1 : 0; p.fx.boost = fl & F.boost ? 1 : 0;
    p.stormT = fl & F.storm ? 1 : 0;
    p.ability.cd = p.cd;
    const mode = a[9];
    if (mode === 2) { p.trailPts = []; Wire.unpts(a.slice(10), p.trailPts); }
    else if (mode === 1) Wire.unpts(a.slice(10), p.trailPts);
    if (!p.alive || !wasAlive) { p.buf = []; p.rx = p.x; p.ry = p.y; }
    p.buf.push({ t: now, x: p.x, y: p.y, a: p.angle });
    if (p.buf.length > 12) p.buf.shift();
  }
  applyPu(list) { if (!list) return; this.powerups = list.map(([id, type, x, y]) => ({ id, type, x: x / 10, y: y / 10 })); }
  applySnap(s, now) {
    const t = this.stamp(s.k, now);
    this.tick = s.k; this.timeLeft = s.tl;
    if (s.meta) this.applyMeta(s.meta);
    if (s.o) { // caught up from too far behind: the whole board at once
      const all = new Uint8Array(this.N); Wire.unrle(s.o, all);
      for (let i = 0; i < this.N; i++) if (all[i] !== this.owner[i]) this.setOwner(i, all[i]);
    }
    if (s.c) { const c = s.c; for (let k = 0; k < c.length; k += 3) { const st = c[k], n = c[k + 1], o = c[k + 2]; for (let i = st; i < st + n; i++) this.setOwner(i, o); } }
    for (const a of s.p) this.applyPlayer(a, t);
    if (s.pu) this.applyPu(s.pu);
    if (s.z !== undefined && this.zone) { this.zone.r = s.z; this.advanceStorm(s.zk); }
    this._rank = this.ranking();
    return s.e || [];
  }
  // smooth remote players a little in the past (see stamp)
  interpolate(now, skipPid) {
    const rt = now - this.delay;
    for (const p of this.players) {
      if (!p || !p.alive || p.pid === skipPid) continue;
      const b = p.buf; if (!b.length) continue;
      let i = b.length - 1;
      while (i > 0 && b[i - 1].t > rt) i--;
      const A = b[Math.max(0, i - 1)], B = b[i];
      if (!A || A === B || rt >= B.t) {
        // extrapolate a little past the newest sample
        const dt = clamp((rt - B.t) / 1000, 0, 0.12);
        p.rx = B.x + p.vx * dt; p.ry = B.y + p.vy * dt; p.angle = B.a;
      } else {
        const t = clamp((rt - A.t) / (B.t - A.t), 0, 1);
        p.rx = lerp(A.x, B.x, t); p.ry = lerp(A.y, B.y, t); p.angle = A.a + angDiff(A.a, B.a) * t;
      }
    }
  }
}
ClientWorld.prototype.ranking = World.prototype.ranking;
