// ---------- multiplayer transports: the LASSO server, peer to peer, nearby parties ----------
// Online rooms run on the LASSO server: every browser holds one WebSocket to it (see Online at the end),
// which works on any network that can load a web page. When the server can't be reached, a browser hosts
// the room itself and others find it through public WebTorrent trackers: the room code maps to a swarm,
// the host waits in it, and a joining browser sends WebRTC offers into it. ICE is gathered up front (no
// trickle), so each side sends one message. The same Link works with no internet at all: a nearby party
// swaps offer and answer by QR code.
// Anti-cheat model: whoever runs the Room (server or hosting browser) runs the only simulation. Clients
// send steering angles and an ability press; every profile field they send is validated and rate limited.

const NET = {
  SERVER: 'wss://pw-auto-online.tail2634b0.ts.net/lasso/ws',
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

// One peer-to-peer connection with a single ordered data channel. The Room watches buffered() so a slow
// link waits for one catch-up instead of queueing every snapshot.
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
  buffered() { return this.dc && this.dc.readyState === 'open' ? this.dc.bufferedAmount : 0; }
  close() { try { this.dc.close(); } catch (e) { /* ignore */ } try { this.pc.close(); } catch (e) { /* ignore */ } }
}

// A room this browser hosts peer to peer: online through the trackers when the LASSO server can't be
// reached, or a nearby party with no internet. The match itself runs in the shared Room (04n-room.js).
class Host {
  constructor(game, code) {
    this.game = game; this.code = code; this.local = !code;
    const S = () => Progress.S;
    this.room = new Room({
      code, settings: { mode: 'blitz', map: 'first-loop', bots: 8, fair: true },
      io: { send: (m, s) => m.link && m.link.send(s), buffered: m => m.link ? m.link.buffered() : 0, close: m => m.link && m.link.close() },
      local: {
        profile: () => ({ name: game.playerName(), skin: S().eq.skin, level: S().level, verified: !S().flags.tampered }),
        addTo: world => game.addLocalPlayer(world),
      },
      botCfg: botConfig(S().settings),
      botSpec: (w, rng, forced) => game.botSpec(w, { mp: true }, rng, forced),
      on: {
        change: () => game.onNet('roster', {}),
        left: (name, why) => { if (name) game.onNet('roster', { left: name, why }); },
        emote: (pid, id) => game.onNet('emote', { pid, id }),
        pause: st => game.onNet('pause', st),
      },
    });
    if (this.local) { setTimeout(() => game.onNet('host-open', { code: null, local: true })); return; }
    this.tracker = new Tracker(code, {
      open: () => game.onNet('host-open', { code }),
      error: e => game.onNet('error', { e }),
      closed: () => game.onNet('relay-lost', {}),
      offer: (peer, offerId, sdp, ws) => this.onOffer(peer, offerId, sdp, ws),
    });
  }
  get settings() { return this.room.settings; }
  get state() { return this.room.state; }
  roster() { return this.room.roster(); }
  broadcastLobby() { this.room.broadcastLobby(); }
  kick(id) { const m = this.room.members.get(id); if (m) this.room.kick(m, 'kicked'); }
  // a browser in the swarm wants in: answer through the same tracker it came from
  onOffer(peer, offerId, sdp, ws) {
    if (this.room.members.has(peer) || this.room.full() || this.room.members.size >= 16) return;
    if (!sdp || sdp.type !== 'offer' || typeof sdp.sdp !== 'string' || sdp.sdp.length > 12000) return;
    const m = this.addLink(peer, NET.ICE);
    m.link.acceptOffer(sdp).then(ans => this.tracker.answer(ws, peer, offerId, ans)).catch(() => this.room.drop(m, 'failed'));
    setTimeout(() => { if (this.room.members.get(peer) === m && !m.link.isOpen) this.room.drop(m, 'failed'); }, 20000);
  }
  // Nearby party, captain first: the captain shows a code (an offer made for the next phone), that phone
  // scans it and shows its answer, and the captain scans the answer back. One spare offer is kept ready.
  async localOffer(fresh) {
    const pn = this.pendingNear, R = this.room;
    if (pn && !fresh && R.members.get(pn.m.id) === pn.m && performance.now() - pn.t < 4 * 60 * 1000) return pn.code;
    if (pn) { this.pendingNear = null; R.drop(pn.m, 'expired'); }
    if (R.full()) throw new Error('full');
    const id = 'near-' + Math.random().toString(36).slice(2, 8);
    const m = this.addLink(id, NET.LAN_ICE);
    try {
      const code = Sig.pack(await m.link.makeOffer(1500));
      this.pendingNear = { m, code, t: performance.now() };
      return code;
    } catch (e) { R.drop(m, 'failed'); throw e; }
  }
  async acceptLocalAnswer(text) {
    const d = Sig.unpack(text);
    if (!d || d.type !== 'answer') throw new Error('badcode');
    const pn = this.pendingNear, R = this.room;
    if (!pn || R.members.get(pn.m.id) !== pn.m) throw new Error('gone');
    await pn.m.link.acceptAnswer(d);
    this.pendingNear = null;
    setTimeout(() => { if (R.members.get(pn.m.id) === pn.m && !pn.m.link.isOpen) R.drop(pn.m, 'failed'); }, 30000);
    return pn.m;
  }
  addLink(id, ice) {
    const m = this.room.addMember(id);
    m.link = new Link({
      open: () => { /* wait for hello */ },
      msg: (lk, data) => this.room.message(m, data),
      close: () => this.room.drop(m, 'left'),
      fail: () => this.room.drop(m, 'failed'),
    }, ice);
    return m;
  }
  close() { this.room.close(); if (this.tracker) this.tracker.close(); }
}

// The joining side of every room: the LASSO server, a browser hosting online, or a nearby captain.
// kind 'server' talks over the Online socket; 'p2p' finds its host through the trackers; 'near' answers a
// captain's scanned code.
class NetClient {
  constructor(game, code, kind) {
    this.game = game; this.code = code ? NET.cleanCode(code) : null; this.kind = kind;
    this.seq = 0; this.hist = []; this.connected = false; this.ping = 0; this.links = new Map();
    this.seat = null; this.pub = false; this.pool = false; this.name = '';
  }
  // ----- the LASSO server -----
  serverJoin(code) { this.kind = 'server'; this.code = NET.cleanCode(code); Online.room = this; Online.send({ t: 'join', code: this.code }); }
  serverMake(o) { this.kind = 'server'; Online.room = this; Online.send({ t: 'make', name: o.name || '', pub: !!o.pub, settings: o.settings || {}, keep: o.keep || undefined }); }
  onServer(m) {
    if (m.t === 'made') { this.code = m.code; if (m.token) Progress.keepRoom(m.code, m.token, m.name || ''); }
    if (m.t === 'made' || m.t === 'joined') { this.code = m.code; this.onOpen(); return; }
    if (m.t === 'nope') this.game.onNet('nope', { why: m.why, code: this.code });
  }
  // the server socket dropped: try to get back in for a little while, keeping our seat
  onSocketLost() {
    if (this.closed || this.kind !== 'server') return;
    this.connected = false; clearInterval(this.pingTimer);
    if (!this.seat) { this.game.onNet('disconnected', {}); return; }
    this.game.onNet('reconnecting', {});
    const t0 = performance.now();
    const again = async () => {
      if (this.closed || Online.room !== this) return;
      if (await Online.connect()) { Online.send({ t: 'join', code: this.code }); return; }
      if (performance.now() - t0 > 25000) { this.game.onNet('disconnected', {}); return; }
      this.retry = setTimeout(again, 1500);
    };
    this.retry = setTimeout(again, 600);
  }
  // ----- peer to peer, online: find the host through the trackers -----
  dialP2P(wait = 20000) {
    this.kind = 'p2p';
    this.tracker = new Tracker(this.code, {
      open: () => this.dial(),
      error: e => this.game.onNet('error', { e }),
      closed: () => { if (!this.connected) this.game.onNet('error', { e: 'relay' }); },
      answer: (peer, offerId, sdp) => { const lk = this.links.get(offerId); if (lk && !this.connected) lk.acceptAnswer(sdp).catch(() => {}); },
    });
    this.dialTimer = setTimeout(() => { if (!this.connected) this.game.onNet('error', { e: 'noroom' }); }, wait);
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
    this.kind = 'near';
    const old = this.links.get('near'); if (old) old.close();
    const lk = this.makeLink(NET.LAN_ICE);
    this.links.set('near', lk);
    return Sig.pack(await lk.acceptOffer(d, 1500));
  }
  makeLink(ice) {
    const lk = new Link({
      open: () => { if (this.connected) { lk.close(); return; } this.link = lk; clearTimeout(this.dialTimer); for (const other of this.links.values()) if (other !== lk) other.close(); if (this.tracker) setTimeout(() => this.tracker && this.tracker.close(), 1500); this.onOpen(); },
      msg: (l, data) => { const m = l.parse(data); if (m) this.onMsg(m); },
      close: () => { if (this.link === lk) { this.game.onNet('disconnected', {}); this.close(); } },
      fail: () => { if (this.link === lk || !this.link) this.game.onNet('error', { e: 'rtc' }); },
    }, ice);
    return lk;
  }
  // ----- either way -----
  onOpen() {
    this.connected = true;
    const S = Progress.S;
    this.send({ t: 'hello', v: C.PROTOCOL, name: this.game.playerName(), skin: S.eq.skin, trail: S.eq.trail, death: S.eq.death, title: S.eq.title, level: S.level, asc: S.asc, verified: !S.flags.tampered, perks: S.eq.perks, ability: S.eq.ability, seat: this.seat || undefined });
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 2000);
  }
  onMsg(m) {
    if (!m || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'welcome': {
        const back = !!this.seat && this.game.state === 'play';
        this.seat = typeof m.seat === 'string' ? m.seat : null; this.me = m.you; this.pub = !!m.pub; this.pool = !!m.pool; this.name = typeof m.name === 'string' ? m.name : '';
        if (typeof m.code === 'string') this.code = m.code;
        this.game.onNet(back ? 'reconnected' : 'joined', { code: this.code });
        break;
      }
      case 'lobby': this.game.onNet('lobby', m); break;
      case 'init': this.world = new ClientWorld(m); this.you = m.you; this.hist = []; this.game.onNet('init', { world: this.world, you: m.you, pause: m.pause }); break;
      case 's': if (this.world) { const ev = this.world.applySnap(m, performance.now()); this.game.onNet('snap', { events: ev, snap: m }); } break;
      case 'end': this.game.onNet('end', m); break;
      case 'pause': this.game.onNet('pause', m); break;
      case 'note': this.game.onNet('note', m); break;
      case 'emote': this.game.onNet('emote', m); break;
      case 'pong': this.ping = Math.round(performance.now() - m.c); this.send({ t: 'rtt', ms: this.ping }); break;
      case 'kick': this.closed = true; this.game.onNet('kicked', m); break;
      case 'bye': this.closed = true; this.game.onNet('disconnected', {}); break;
    }
  }
  send(o) { if (this.kind === 'server') { if (this.connected) Online.send(o); } else if (this.link) this.link.send(o); }
  input(target) { this.seq++; this.hist.push({ s: this.seq, a: target }); if (this.hist.length > 120) this.hist.shift(); if (this.seq % 2 === 0) this.send({ t: 'in', s: this.seq, a: Math.round(target * 1000) / 1000 }); return this.seq; }
  close() {
    if (this.kind === 'server' && Online.room === this) { Online.send({ t: 'leave' }); Online.room = null; }
    this.closed = true; this.connected = false;
    clearInterval(this.pingTimer); clearTimeout(this.dialTimer); clearTimeout(this.retry);
    if (this.link) this.link.close(); for (const lk of this.links.values()) lk.close();
    if (this.tracker) { this.tracker.close(); this.tracker = null; }
  }
}

// The LASSO server (on skywalker, published through Tailscale Funnel): public pools, online rooms that
// run on the server, and the list of public rooms. One WebSocket carries both the lobby and your room, so
// it works on any network that can open a web page. If it can't be reached, rooms fall back to peer to peer.
const Online = {
  ws: null, state: 'idle', room: null, rooms: [], peeks: new Map(), subs: new Set(), why: '',
  url() {
    // @dev-start
    const q = new URLSearchParams(location.search).get('server');
    if (q && /^wss?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\/[\w/]*$/.test(q)) return q;
    // @dev-end
    return NET.SERVER;
  },
  connect() {
    if (this.state === 'open' && this.ws && this.ws.readyState === 1) return Promise.resolve(true);
    if (this.pending) return this.pending;
    if (navigator.onLine === false || typeof WebSocket === 'undefined') { this.state = 'down'; this.why = 'offline'; return Promise.resolve(false); }
    this.state = 'connecting'; this.emit('state');
    this.pending = new Promise(res => {
      let ws, done = false;
      const finish = ok => { if (done) return; done = true; clearTimeout(to); this.pending = null; res(ok); this.emit('state'); };
      try { ws = new WebSocket(this.url()); } catch (e) { this.state = 'down'; this.why = 'blocked'; return finish(false); }
      this.ws = ws;
      const to = setTimeout(() => { if (this.state !== 'open') { this.state = 'down'; this.why = 'timeout'; try { ws.close(); } catch (e) { /* ignore */ } finish(false); } }, 7000);
      ws.onopen = () => ws.send(JSON.stringify({ t: 'hi', v: C.PROTOCOL, app: VERSION }));
      ws.onmessage = e => {
        if (typeof e.data !== 'string' || e.data.length > 2e6) return;
        let m; try { m = JSON.parse(e.data); } catch (err) { return; }
        if (!m || typeof m.t !== 'string') return;
        if (m.t === 'hi') { this.state = 'open'; this.why = ''; this.motd = typeof m.motd === 'string' ? m.motd.slice(0, 200) : ''; finish(true); if (this.watching) this.send({ t: 'watch', on: 1 }); return; }
        if (m.t === 'old') { this.state = 'down'; this.why = 'version'; try { ws.close(); } catch (err) { /* ignore */ } finish(false); return; }
        this.onMsg(m);
      };
      ws.onerror = () => {};
      ws.onclose = () => {
        if (this.ws === ws) this.ws = null;
        const was = this.state;
        if (was !== 'down') { this.state = 'down'; this.why = this.why || 'closed'; }
        finish(false);
        if (was === 'open' && this.room) this.room.onSocketLost();
      };
    });
    return this.pending;
  },
  send(o) { const ws = this.ws; if (!ws || ws.readyState !== 1) return false; ws.send(typeof o === 'string' ? o : JSON.stringify(o)); return true; },
  onMsg(m) {
    switch (m.t) {
      case 'rooms': this.rooms = Array.isArray(m.rooms) ? m.rooms.filter(r => r && typeof r.code === 'string').slice(0, 60) : []; this.emit('rooms'); return;
      case 'peek': if (Array.isArray(m.rooms)) for (const r of m.rooms) if (r && typeof r.code === 'string') this.peeks.set(r.code, r); this.emit('peek'); return;
      case 'made': case 'joined': case 'nope': if (this.room) this.room.onServer(m); return;
      case 'busy': this.emit('busy'); if (this.room && !this.room.connected) this.room.game.onNet('error', { e: 'busy' }); return;
    }
    if (this.room) this.room.onMsg(m);
  },
  // the friends screen subscribes to the public list while it is open
  watch(on) { this.watching = on; if (on) this.connect().then(ok => { if (ok) this.send({ t: 'watch', on: 1 }); }); else this.send({ t: 'watch', on: 0 }); },
  peek(codes) { if (codes.length) this.send({ t: 'peek', codes: codes.slice(0, 20) }); },
  on(fn) { this.subs.add(fn); return () => this.subs.delete(fn); },
  emit(type) { for (const f of this.subs) { try { f(type); } catch (e) { /* a closed screen */ } } },
};
