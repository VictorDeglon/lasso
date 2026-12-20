// ---------- peer-to-peer multiplayer (WebRTC data channels) ----------
// GitHub Pages is static, so a room is hosted in the host's browser. Browsers find each other through
// public WebTorrent trackers: the room code maps to a swarm, the host waits in it, and a joining browser
// sends WebRTC offers into it. The tracker passes the offer and the host's answer along; after that all
// game traffic flows peer-to-peer. ICE is gathered up front (no trickle), so each side sends one message.
// The same Link also works with no internet at all: a local party swaps offer and answer by QR code.
// Anti-cheat model: the host runs the only simulation. Clients send steering angles and an
// ability button press; every profile field they send is validated and rate limited.

const NET = {
  TRACKERS: ['wss://tracker.openwebtorrent.com', 'wss://tracker.webtorrent.dev'],
  ICE: [
    { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' },
  ],
  OFFERS: 4, // a joiner sends a few offers: the tracker hands each to a different peer in the swarm
  CODE_CHARS: 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789',
  makeCode() { let s = ''; for (let i = 0; i < 5; i++) s += this.CODE_CHARS[Math.floor(Math.random() * this.CODE_CHARS.length)]; return s; },
  cleanCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5); },
  swarm(code) { const k = `lasso-v${C.PROTOCOL}:${code}`; return (cyrb53(k, 11).toString(16).padStart(14, '0') + cyrb53(k, 23).toString(16).padStart(14, '0')).slice(0, 20); },
  peerId() { let s = 'LASSO-'; while (s.length < 20) s += 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.random() * 36 | 0]; return s; },
  LAN_ICE: [], // nearby parties: no STUN/TURN, just the phones' own addresses on the shared Wi-Fi or hotspot
};

// Nearby parties pass the WebRTC handshake phone to phone as a QR code (or a short text), so it has to be small.
// pack() keeps only what a data-channel-only session needs; unpack() rebuilds a full description from it.
// The text comes from another device, so every field is checked against a strict pattern before it goes
// anywhere near an SDP line.
const Sig = {
  V: 'L1',
  pack(desc) {
    const s = desc.sdp, get = re => (s.match(re) || [])[1];
    const ufrag = get(/a=ice-ufrag:(\S+)/), pwd = get(/a=ice-pwd:(\S+)/), fp = get(/a=fingerprint:sha-256 (\S+)/i), setup = get(/a=setup:(\S+)/);
    if (!ufrag || !pwd || !fp) throw new Error('sdp');
    const fpb = btoa(String.fromCharCode(...fp.split(':').map(x => parseInt(x, 16))));
    const cands = [];
    for (const m of s.matchAll(/a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (host|srflx)/gi)) { const c = m[1] + ',' + m[2]; if (!cands.includes(c)) cands.push(c); }
    if (!cands.length) throw new Error('nocand');
    return [this.V, desc.type === 'offer' ? 'o' : 'a', { actpass: 'p', active: 'a', passive: 's' }[setup] || 'p', ufrag, pwd, fpb, ...cands.slice(0, 6)].join('~');
  },
  unpack(text) {
    const p = String(text || '').trim().split('~');
    if (p.length < 7 || p.length > 12 || p[0] !== this.V) return null;
    const [, kind, setupK, ufrag, pwd, fpb, ...cands] = p;
    const setup = { p: 'actpass', a: 'active', s: 'passive' }[setupK];
    if (!/^[oa]$/.test(kind) || !setup || !/^[A-Za-z0-9+/]{4,64}$/.test(ufrag) || !/^[A-Za-z0-9+/]{22,128}$/.test(pwd) || !/^[A-Za-z0-9+/]{43}=$/.test(fpb)) return null;
    let bytes; try { bytes = atob(fpb); } catch (e) { return null; }
    if (bytes.length !== 32) return null;
    const fp = [...bytes].map(c => c.charCodeAt(0).toString(16).padStart(2, '0').toUpperCase()).join(':');
    const lines = ['v=0', `o=- ${Date.now()}${Math.floor(Math.random() * 1e6)} 2 IN IP4 127.0.0.1`, 's=-', 't=0 0', 'a=group:BUNDLE 0', 'a=msid-semantic: WMS',
      'm=application 9 UDP/DTLS/SCTP webrtc-datachannel', 'c=IN IP4 0.0.0.0', `a=ice-ufrag:${ufrag}`, `a=ice-pwd:${pwd}`, 'a=ice-options:trickle',
      `a=fingerprint:sha-256 ${fp}`, `a=setup:${setup}`, 'a=mid:0', 'a=sctp-port:5000', 'a=max-message-size:262144'];
    let n = 0;
    for (const c of cands) {
      const m = c.match(/^([0-9A-Za-z.:-]{3,64}),(\d{1,5})$/);
      if (!m || +m[2] < 1 || +m[2] > 65535) continue;
      lines.push(`a=candidate:${++n} 1 udp ${2122260223 - n} ${m[1]} ${m[2]} typ host generation 0`);
    }
    if (!n) return null;
    lines.push('a=end-of-candidates');
    return { type: kind === 'o' ? 'offer' : 'answer', sdp: lines.join('\r\n') + '\r\n' };
  },
};
const EMOTES = ['GG', 'Nice loop!', 'Oops', 'Come at me', 'Truce?', 'Run!'];
const BAD_WORDS = ['fuck', 'shit', 'bitch', 'cunt', 'nigg', 'fag', 'retard', 'whore', 'slut', 'dick', 'pussy', 'cock'];
function cleanName(s) {
  let n = String(s || '').replace(/[^\p{L}\p{N} _.\-!?']/gu, '').replace(/\s+/g, ' ').trim().slice(0, 14);
  const low = n.toLowerCase().replace(/[^a-z]/g, '');
  if (!n || BAD_WORDS.some(w => low.includes(w))) n = 'Player' + Math.floor(Math.random() * 900 + 100);
  return n;
}

// Talks to every tracker at once. Events: open (first tracker ready), offer, answer, error (none reachable).
class Tracker {
  constructor(code, h) {
    this.hash = NET.swarm(code); this.id = NET.peerId(); this.h = h;
    this.socks = []; this.open = false; this.closed = false; this.failed = 0; this.offers = [];
    for (const url of NET.TRACKERS) this.connect(url);
    this.to = setTimeout(() => { if (!this.open && !this.closed) { this.h.error && this.h.error(navigator.onLine === false ? 'offline' : 'relay'); } }, 9000);
  }
  connect(url) {
    let ws;
    try { ws = new WebSocket(url); } catch (e) { this.fail(); return; }
    this.socks.push(ws);
    ws.onopen = () => {
      if (this.closed) return ws.close();
      this.announce(ws, { event: 'started' });
      if (this.offers.length) this.announce(ws, { offers: this.offers, numwant: this.offers.length });
      if (!this.open) { this.open = true; clearTimeout(this.to); this.h.open && this.h.open(); }
    };
    ws.onmessage = ev => {
      let m; try { m = JSON.parse(ev.data); } catch (e) { return; }
      if (!m || m.info_hash !== this.hash || m.peer_id === this.id) return;
      if (m.interval && !ws.beat) ws.beat = setInterval(() => this.announce(ws, {}), clamp(m.interval, 20, 120) * 1000);
      if (m.offer && m.offer_id && m.peer_id) this.h.offer && this.h.offer(m.peer_id, m.offer_id, m.offer, ws);
      if (m.answer && m.offer_id && m.peer_id) this.h.answer && this.h.answer(m.peer_id, m.offer_id, m.answer);
    };
    ws.onerror = () => {};
    ws.onclose = () => { clearInterval(ws.beat); if (!this.closed) this.fail(); };
  }
  fail() { if (++this.failed >= NET.TRACKERS.length && !this.closed) { this.h.closed && this.h.closed(); if (!this.open) { clearTimeout(this.to); this.h.error && this.h.error(navigator.onLine === false ? 'offline' : 'relay'); } } }
  announce(ws, extra) {
    if (ws.readyState !== 1) return;
    ws.send(JSON.stringify(Object.assign({ action: 'announce', info_hash: this.hash, peer_id: this.id, numwant: 0, uploaded: 0, downloaded: 0, offers: [] }, extra)));
  }
  sendOffers(offers) { this.offers = offers; for (const ws of this.socks) this.announce(ws, { offers, numwant: offers.length }); }
  answer(ws, to, offerId, sdp) { this.announce(ws, { to_peer_id: to, offer_id: offerId, answer: sdp }); }
  close() {
    if (this.closed) return; this.closed = true; clearTimeout(this.to);
    for (const ws of this.socks) { clearInterval(ws.beat); try { this.announce(ws, { event: 'stopped' }); ws.close(); } catch (e) { /* ignore */ } }
  }
}

// One peer-to-peer connection with a single ordered data channel.
class Link {
  constructor(handlers, ice = NET.ICE) {
    this.h = handlers; this.isOpen = false;
    this.pc = new RTCPeerConnection({ iceServers: ice });
    this.dc = this.pc.createDataChannel('lasso', { negotiated: true, id: 0, ordered: true });
    this.dc.onopen = () => { this.isOpen = true; this.h.open && this.h.open(this); };
    this.dc.onclose = () => { if (this.isOpen) { this.isOpen = false; this.h.close && this.h.close(this); } };
    this.dc.onmessage = e => this.h.msg && this.h.msg(this, e.data);
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState;
      if (s === 'failed' || s === 'closed') { if (!this.isOpen) this.h.fail && this.h.fail(this); else { this.isOpen = false; this.h.close && this.h.close(this); } }
    };
    this.parts = new Map();
  }
  // wait until ICE gathering is done (or good enough) so the description carries its candidates
  gathered(ms = 3000) {
    const pc = this.pc;
    return new Promise(res => {
      if (pc.iceGatheringState === 'complete') return res();
      const done = () => { clearTimeout(t); pc.removeEventListener('icegatheringstatechange', chk); res(); };
      const chk = () => { if (pc.iceGatheringState === 'complete') done(); };
      const t = setTimeout(done, ms);
      pc.addEventListener('icegatheringstatechange', chk);
    }).then(() => { const d = pc.localDescription; return { type: d.type, sdp: d.sdp }; });
  }
  async makeOffer(ms) { await this.pc.setLocalDescription(await this.pc.createOffer()); return this.gathered(ms); }
  async acceptOffer(sdp, ms) { await this.pc.setRemoteDescription(sdp); await this.pc.setLocalDescription(await this.pc.createAnswer()); return this.gathered(ms); }
  async acceptAnswer(sdp) { if (this.pc.signalingState !== 'have-local-offer') return; await this.pc.setRemoteDescription(sdp); }
  send(o) {
    if (!this.isOpen || this.dc.readyState !== 'open') return;
    const s = typeof o === 'string' ? o : JSON.stringify(o);
    if (s.length <= 60000) { this.dc.send(s); return; }
    const id = Math.random().toString(36).slice(2, 8), n = Math.ceil(s.length / 60000);
    for (let i = 0; i < n; i++) this.dc.send(JSON.stringify({ t: 'part', id, i, n, d: s.slice(i * 60000, (i + 1) * 60000) }));
  }
  // returns the parsed message, or null while a chunked message is still arriving
  parse(data) {
    let m; try { m = JSON.parse(data); } catch (e) { return null; }
    if (m && m.t === 'part') {
      let p = this.parts.get(m.id); if (!p) { p = []; this.parts.set(m.id, p); }
      p[m.i] = m.d;
      if (p.filter(x => x !== undefined).length === m.n) { this.parts.delete(m.id); try { return JSON.parse(p.join('')); } catch (e) { return null; } }
      return null;
    }
    return m;
  }
  close() { try { this.dc.close(); } catch (e) { /* ignore */ } try { this.pc.close(); } catch (e) { /* ignore */ } }
}

// ----- compact encoding shared by host and client -----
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
  meta(world) {
    return {
      t: 'meta',
      fac: world.factions.slice(1).map(f => [f.fid, f.color, f.name, f.skin]),
      pl: world.players.map(p => p && !p.gone ? [p.pid, p.name, p.color, p.skin, p.trailFx, p.title || '', (p.human ? 1 : 0) | (p.nemesis ? 2 : 0), p.team, p.deathFx || 'pop', p.fid] : null).filter(Boolean),
    };
  },
};

class Host {
  constructor(game, code) {
    this.game = game; this.code = code;
    this.clients = new Map();
    this.settings = { mode: 'blitz', map: 'first-loop', bots: 8, fair: true };
    this.state = 'lobby';
    this.sent = new Map(); // pid -> {ver, len}
    this.metaVer = 0; this.metaSent = -1; this.puKey = '';
    this.local = !code;
    if (this.local) { setTimeout(() => game.onNet('host-open', { code: null, local: true })); return; } // nearby party: phones join by QR
    this.tracker = new Tracker(code, {
      open: () => game.onNet('host-open', { code }),
      error: e => game.onNet('error', { e }),
      closed: () => game.onNet('relay-lost', {}),
      offer: (peer, offerId, sdp, ws) => this.onOffer(peer, offerId, sdp, ws),
    });
  }
  // a browser in the swarm wants in: answer through the same tracker it came from
  onOffer(peer, offerId, sdp, ws) {
    if (this.clients.has(peer)) return; // duplicate offer from the same browser (another tracker or pool slot)
    if ([...this.clients.values()].filter(c => c.profile).length >= 7) return;
    if (!sdp || sdp.type !== 'offer' || typeof sdp.sdp !== 'string' || sdp.sdp.length > 12000) return;
    const cl = this.addLink(peer, NET.ICE);
    cl.link.acceptOffer(sdp).then(ans => this.tracker.answer(ws, peer, offerId, ans)).catch(() => this.drop(cl, 'failed'));
    setTimeout(() => { if (this.clients.get(peer) === cl && !cl.link.isOpen) this.drop(cl, 'failed'); }, 20000);
  }
  // Nearby party, captain first: the captain shows a code (an offer made for the next phone), that phone
  // scans it and shows its answer, and the captain scans the answer back. One spare offer is kept ready.
  async localOffer(fresh) {
    const pn = this.pendingNear;
    if (pn && !fresh && this.clients.get(pn.cl.id) === pn.cl && performance.now() - pn.t < 4 * 60 * 1000) return pn.code;
    if (pn) { this.pendingNear = null; this.drop(pn.cl, 'expired'); }
    if ([...this.clients.values()].filter(c => c.profile).length >= 7) throw new Error('full');
    const id = 'near-' + Math.random().toString(36).slice(2, 8);
    const cl = this.addLink(id, NET.LAN_ICE);
    try {
      const code = Sig.pack(await cl.link.makeOffer(1500));
      this.pendingNear = { cl, code, t: performance.now() };
      return code;
    } catch (e) { this.drop(cl, 'failed'); throw e; }
  }
  async acceptLocalAnswer(text) {
    const d = Sig.unpack(text);
    if (!d || d.type !== 'answer') throw new Error('badcode');
    const pn = this.pendingNear;
    if (!pn || this.clients.get(pn.cl.id) !== pn.cl) throw new Error('gone');
    await pn.cl.link.acceptAnswer(d);
    this.pendingNear = null;
    setTimeout(() => { if (this.clients.get(pn.cl.id) === pn.cl && !pn.cl.link.isOpen) this.drop(pn.cl, 'failed'); }, 30000);
    return pn.cl;
  }
  // also used by nearby parties, where the offer arrives by QR code instead of a tracker
  addLink(id, ice) {
    const cl = { id, link: null, profile: null, pid: 0, msgs: 0, win: performance.now(), strikes: 0, ping: 0 };
    cl.link = new Link({
      open: () => { /* wait for hello */ },
      msg: (lk, data) => this.onMsg(cl, data),
      close: () => this.drop(cl, 'left'),
      fail: () => this.drop(cl, 'failed'),
    }, ice);
    this.clients.set(id, cl);
    return cl;
  }
  onMsg(cl, data) {
    if (typeof data !== 'string' || data.length > 4096) return;
    const now = performance.now();
    if (now - cl.win > 1000) { if (cl.msgs > 150) cl.strikes++; cl.msgs = 0; cl.win = now; }
    if (++cl.msgs > 150) { if (cl.strikes > 3) this.kick(cl, 'flooding'); return; }
    let m; try { m = JSON.parse(data); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'hello': {
        if (cl.profile) return;
        if (m.v !== C.PROTOCOL) { cl.link.send({ t: 'kick', why: 'version' }); setTimeout(() => this.drop(cl, 'version'), 300); return; }
        cl.profile = {
          // earned and signature cosmetics are player-only and need a save that passed its signature check
          name: cleanName(m.name), skin: SKIN[m.skin] && (!SKIN[m.skin].earned || m.verified) ? m.skin : 'c-3',
          trailFx: TRAIL[m.trail] && (!TRAIL[m.trail].sig || m.verified) ? m.trail : 'none', deathFx: DEATH[m.death] ? m.death : 'pop',
          title: TITLE[m.title] ? TITLE[m.title].name : '', level: clamp(m.level | 0, 1, MAX_LEVEL), asc: clamp(m.asc | 0, 0, 10),
          verified: !!m.verified, perks: Array.isArray(m.perks) ? m.perks.filter(p => PERKS[p]).slice(0, 3) : [], ability: ABILITIES[m.ability] ? m.ability : 'dash',
        };
        cl.link.send({ t: 'welcome', code: this.code });
        this.game.onNet('roster', {});
        this.broadcastLobby();
        if (this.state === 'playing') this.pendingJoin = (this.pendingJoin || []).concat([cl]);
        break;
      }
      case 'in': {
        const p = this.playerOf(cl); if (!p) return;
        if (typeof m.a === 'number' && isFinite(m.a)) p.target = m.a;
        if (typeof m.s === 'number' && m.s > p.lastSeq) p.lastSeq = m.s;
        break;
      }
      case 'ab': { const p = this.playerOf(cl); if (p) p.wantAbility = true; break; }
      case 'emote': {
        const p = this.playerOf(cl); const id = m.id | 0;
        if (!p || id < 0 || id >= EMOTES.length || now - (cl.lastEmote || 0) < 2500) return;
        cl.lastEmote = now;
        this.broadcast({ t: 'emote', pid: p.pid, id }); this.game.onNet('emote', { pid: p.pid, id });
        break;
      }
      case 'ping': cl.link.send({ t: 'pong', c: m.c }); break;
      case 'rtt': cl.ping = clamp(m.ms | 0, 0, 9999); break;
    }
  }
  playerOf(cl) { const w = this.game.world; if (!w || !cl.pid || this.state !== 'playing') return null; const p = w.players[cl.pid - 1]; return p && p.netId === cl.id && !p.gone ? p : null; }
  kick(cl, why) { cl.link.send({ t: 'kick', why }); setTimeout(() => this.drop(cl, why), 200); }
  drop(cl, why) {
    if (!this.clients.has(cl.id)) return;
    this.clients.delete(cl.id);
    cl.link.close();
    const p = this.playerOf(cl);
    if (p) { this.game.world.removePlayer(p); this.metaVer++; }
    this.game.onNet('roster', { left: cl.profile ? cl.profile.name : null, why });
    this.broadcastLobby();
  }
  roster() {
    const S = Progress.S;
    const me = { name: this.game.playerName(), skin: S.eq.skin, level: S.level, verified: !S.flags.tampered, host: true, ping: 0 };
    return [me].concat([...this.clients.values()].filter(c => c.profile).map(c => ({ id: c.id, name: c.profile.name, skin: c.profile.skin, level: c.profile.level, verified: c.profile.verified, ping: c.ping })));
  }
  broadcastLobby() { this.broadcast({ t: 'lobby', players: this.roster(), settings: this.settings, state: this.state }); }
  broadcast(o) { const s = JSON.stringify(o); for (const c of this.clients.values()) if (c.profile) c.link.send(s); }
  // world has just been created by Game.startHosted; add remote players into it
  addRemotes(world) {
    for (const c of this.clients.values()) if (c.profile) this.addRemote(world, c);
  }
  addRemote(world, c) {
    const pr = c.profile;
    const p = world.addPlayer({ name: pr.name, skin: pr.skin, color: SKIN[pr.skin] ? skinColor(SKIN[pr.skin]) : PALETTE[0], trailFx: pr.trailFx, title: pr.title, perks: pr.perks, ability: pr.ability, netId: c.id });
    if (!p) return;
    p.deathFx = pr.deathFx;
    c.pid = p.pid;
    this.metaVer++;
  }
  initFor(world, c) {
    const st = this.state;
    void st;
    return {
      t: 'init', you: c ? c.pid : 0, def: world.map.def, mode: world.modeId, fair: world.fair, tick: world.tick, timeLeft: world.timeLeft,
      meta: Wire.meta(world), owner: Wire.rle(world.owner),
      players: world.players.filter(p => p && !p.gone).map(p => this.pstate(p, true)),
      pu: world.powerups.map(u => [u.id, u.type, Math.round(u.x * 10), Math.round(u.y * 10)]),
      zone: world.zone ? [world.zone.cx, world.zone.cy, world.zone.r] : null,
      storm: world.zone ? world.zoneK : 0,
    };
  }
  pstate(p, full) {
    const s = this.sent.get(p.pid) || { ver: -1, len: 0 };
    const a = [p.pid, Math.round(p.x * 100), Math.round(p.y * 100), Math.round(p.angle * 1000), Wire.flags(p), Math.round(p.vx * 100), Math.round(p.vy * 100), Math.round(Math.max(0, p.ability.cd) * 10), p.lastSeq | 0];
    if (full || s.ver !== p.trailVer) { a.push(2, ...Wire.pts(p.trailPts, 0)); }
    else if (p.trailPts.length > s.len) { a.push(1, ...Wire.pts(p.trailPts, s.len)); }
    else a.push(0);
    return a;
  }
  start(world) {
    this.state = 'playing';
    this.sent.clear(); this.metaVer++;
    this.addRemotes(world);
    world.changes.length = 0;
    for (const p of world.players) if (p) this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
    for (const c of this.clients.values()) if (c.profile && c.pid) c.link.send(this.initFor(world, c));
    this.metaSent = this.metaVer;
    this.broadcastLobby();
  }
  // Called after each simulation tick by Game.
  afterTick(world, events) {
    this.evq = (this.evq || []).concat(events.filter(e => e.type !== 'pu-gone').map(e => Wire.ev(e)));
    if (world.tick % Math.round(60 / C.NET_HZ) !== 0) return;
    const snap = { t: 's', k: world.tick, tl: Math.round(world.timeLeft * 10) / 10, p: [] };
    if (events.some(e => e.type === 'rename' || e.type === 'spawn')) this.metaVer++;
    if (this.metaVer !== this.metaSent) { snap.meta = Wire.meta(world); this.metaSent = this.metaVer; }
    for (const p of world.players) {
      if (!p || p.gone) continue;
      snap.p.push(this.pstate(p, false));
      this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
    }
    const runs = Wire.runs(world); if (runs) snap.c = runs;
    world.changes.length = 0;
    if (this.evq.length) { snap.e = this.evq; this.evq = []; }
    const key = world.powerups.map(u => u.id).join(',');
    if (key !== this.puKey) { this.puKey = key; snap.pu = world.powerups.map(u => [u.id, u.type, Math.round(u.x * 10), Math.round(u.y * 10)]); }
    if (world.zone) { snap.z = Math.round(world.zone.r * 100) / 100; snap.zk = world.zoneK; }
    this.broadcast(snap);
    // late joiners get their full state right after a broadcast, so deltas line up
    if (this.pendingJoin && this.pendingJoin.length) {
      for (const c of this.pendingJoin) {
        if (!this.clients.has(c.id)) continue;
        this.addRemote(world, c);
        const p = world.players[c.pid - 1]; if (p) this.sent.set(p.pid, { ver: p.trailVer, len: p.trailPts.length });
        world.changes.length = 0;
        c.link.send(this.initFor(world, c));
      }
      this.pendingJoin = [];
      this.metaSent = -2;
    }
  }
  end(world, summaryFor) {
    this.state = 'lobby';
    for (const c of this.clients.values()) {
      if (!c.profile) continue;
      const p = c.pid ? world.players[c.pid - 1] : null;
      c.link.send({ t: 'end', result: world.result, rank: world.ranking().slice(0, 12), you: p ? summaryFor(p) : null });
      c.pid = 0;
    }
    this.broadcastLobby();
  }
  close() { this.broadcast({ t: 'bye' }); for (const c of this.clients.values()) c.link.close(); this.clients.clear(); if (this.tracker) this.tracker.close(); }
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
    for (const a of init.players) this.applyPlayer(a, performance.now());
    this.applyPu(init.pu);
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
      Object.assign(p, { name, color, skin, trailFx, title, human: !!(fl & 1), isBot: !(fl & 1), nemesis: fl & 2 ? 1 : null, team, deathFx, fid, gone: false });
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
    this.tick = s.k; this.timeLeft = s.tl;
    if (s.meta) this.applyMeta(s.meta);
    if (s.c) { const c = s.c; for (let k = 0; k < c.length; k += 3) { const st = c[k], n = c[k + 1], o = c[k + 2]; for (let i = st; i < st + n; i++) this.setOwner(i, o); } }
    for (const a of s.p) this.applyPlayer(a, now);
    if (s.pu) this.applyPu(s.pu);
    if (s.z !== undefined && this.zone) { this.zone.r = s.z; this.advanceStorm(s.zk); }
    this._rank = this.ranking();
    return s.e || [];
  }
  // smooth remote players ~100ms in the past
  interpolate(now, skipPid) {
    const rt = now - 110;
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

class NetClient {
  // code: a 5-letter room code (online), or null for a local party where the caller supplies the link
  constructor(game, code) {
    this.game = game; this.code = code ? NET.cleanCode(code) : null;
    this.seq = 0; this.hist = []; this.connected = false; this.ping = 0; this.links = new Map();
    if (!this.code) return;
    this.tracker = new Tracker(this.code, {
      open: () => this.dial(),
      error: e => game.onNet('error', { e }),
      closed: () => { if (!this.connected) game.onNet('error', { e: 'relay' }); },
      answer: (peer, offerId, sdp) => { const lk = this.links.get(offerId); if (lk && !this.connected) lk.acceptAnswer(sdp).catch(() => {}); },
    });
    this.dialTimer = setTimeout(() => { if (!this.connected) game.onNet('error', { e: 'noroom' }); }, 20000);
  }
  async dial() {
    if (this.dialing) return; this.dialing = true;
    const offers = [];
    await Promise.all(Array.from({ length: NET.OFFERS }, async () => {
      const lk = this.makeLink();
      try { const sdp = await lk.makeOffer(2500); const id = NET.peerId(); this.links.set(id, lk); offers.push({ offer_id: id, offer: sdp }); } catch (e) { lk.close(); }
    }));
    if (!offers.length) return this.game.onNet('error', { e: 'rtc' });
    if (this.tracker) this.tracker.sendOffers(offers);
  }
  // nearby party: answer the captain's scanned code; returns our answer packed for a QR code
  async localJoin(text) {
    const d = Sig.unpack(text);
    if (!d || d.type !== 'offer') throw new Error('badcode');
    const old = this.links.get('near'); if (old) old.close();
    const lk = this.makeLink(NET.LAN_ICE);
    this.links.set('near', lk);
    return Sig.pack(await lk.acceptOffer(d, 1500));
  }
  makeLink(ice) {
    const lk = new Link({
      open: () => this.onOpen(lk),
      msg: (l, data) => { const m = l.parse(data); if (m) this.onMsg(m); },
      close: () => { if (this.link === lk) { this.game.onNet('disconnected', {}); this.close(); } },
      fail: () => { if (this.link === lk) this.game.onNet('error', { e: 'rtc' }); },
    }, ice);
    return lk;
  }
  onOpen(lk) {
    if (this.connected) { lk.close(); return; }
    this.connected = true; this.link = lk; clearTimeout(this.dialTimer);
    for (const other of this.links.values()) if (other !== lk) other.close();
    if (this.tracker) setTimeout(() => this.tracker && this.tracker.close(), 1500); // signalling is done
    const S = Progress.S;
    this.send({ t: 'hello', v: C.PROTOCOL, name: this.game.playerName(), skin: S.eq.skin, trail: S.eq.trail, death: S.eq.death, title: S.eq.title, level: S.level, asc: S.asc, verified: !S.flags.tampered, perks: S.eq.perks, ability: S.eq.ability });
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
  }
  onMsg(m) {
    switch (m.t) {
      case 'welcome': this.game.onNet('joined', { code: m.code }); break;
      case 'lobby': this.game.onNet('lobby', m); break;
      case 'init': this.world = new ClientWorld(m); this.you = m.you; this.hist = []; this.game.onNet('init', { world: this.world, you: m.you }); break;
      case 's': if (this.world) { const ev = this.world.applySnap(m, performance.now()); this.game.onNet('snap', { events: ev, snap: m }); } break;
      case 'end': this.game.onNet('end', m); break;
      case 'emote': this.game.onNet('emote', m); break;
      case 'pong': this.ping = Math.round(performance.now() - m.c); this.send({ t: 'rtt', ms: this.ping }); break;
      case 'kick': this.game.onNet('kicked', m); break;
      case 'bye': this.game.onNet('disconnected', {}); break;
    }
  }
  send(o) { if (this.link) this.link.send(o); }
  input(target) { this.seq++; this.hist.push({ s: this.seq, a: target }); if (this.hist.length > 120) this.hist.shift(); if (this.seq % 2 === 0) this.send({ t: 'in', s: this.seq, a: Math.round(target * 1000) / 1000 }); return this.seq; }
  close() { clearInterval(this.pingTimer); clearTimeout(this.dialTimer); if (this.link) this.link.close(); for (const lk of this.links.values()) lk.close(); if (this.tracker) { this.tracker.close(); this.tracker = null; } }
}
