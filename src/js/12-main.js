// ---------- game controller: solo matches, hosting, joining, the frame loop ----------
function skinColor(s) {
  if (!s) return PALETTE[0];
  if (s.land) return s.land;
  const [r, g, b] = hexToRgb(s.a), lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  if (lum < 0.18) return s.b; // very dark skins paint their land in their accent colour
  if (lum > 0.93) return s.b;
  return s.a;
}

const Game = {
  state: 'menu', world: null, me: null, ctx: null, net: null, host: null, client: null,
  acc: 0, last: 0, timeScale: 1, endT: 0, emotes: new Map(), frameAvg: 16, qualityT: 0,

  init() {
    // no selecting, dragging or long-press menus anywhere outside text fields and the copyable code boxes
    const typing = e => e.target && e.target.closest && e.target.closest('input, textarea, [contenteditable], .sigtext');
    for (const ev of ['selectstart', 'dragstart', 'contextmenu']) document.addEventListener(ev, e => { if (!typing(e)) e.preventDefault(); });
    Progress.init();
    this.renderer = new Renderer(document.getElementById('game'));
    this.touch = document.getElementById('touch');
    this.input = new Input(this.touch, Progress.S.settings);
    this.input.onPause = () => { if (this.state === 'play') this.pause(); else if (this.state === 'paused') this.resume(); };
    UI.init();
    this.applySettings();
    window.addEventListener('resize', () => this.renderer.resize());
    document.addEventListener('visibilitychange', () => {
      // Solo matches simply freeze while the tab is hidden and carry on when it comes back: no pause screen.
      if (!document.hidden) this.last = performance.now();
      if (document.hidden && this.net === 'host') this.bgTimer = setInterval(() => this.hostBackgroundStep(), 50);
      else { clearInterval(this.bgTimer); this.bgTimer = null; }
    });
    this.attract();
    UI.render();
    const lr = Progress.loginReward();
    if (lr) setTimeout(() => { const r = lr.reward; UI.toast(`Day ${lr.day} login reward: ${r.coins ? r.coins + ' coins' : r.gems ? r.gems + ' gems' : r.basic ? 'a capsule' : 'a deluxe capsule'}`, 'sun', r.gems ? 'gem' : r.coins ? 'coin' : 'capsule'); }, 900);
    if (!Progress.clockOk) setTimeout(() => UI.toast('Your clock moved backwards, so daily rewards are paused until it catches up.'), 1500);
    const room = new URLSearchParams(location.search).get('room');
    if (!Progress.S.name) UI.nameModal(true);
    if (room) { UI.onModalClose = null; setTimeout(() => { if (!Progress.S.name) { UI.onModalClose = () => this.joinRoom(room); } else this.joinRoom(room); }, 300); }
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) navigator.serviceWorker.register('sw.js').catch(() => {});
    this.last = performance.now();
    requestAnimationFrame(t => this.frame(t));
  },
  playerName() { return Progress.S.name || 'Player'; },
  applySettings() {
    const st = Progress.S.settings;
    Sound.setVolumes(st.sfx, st.music, st.musicOn);
    Haptics.on = !!st.haptics;
    this.input.settings = st;
    const q = st.quality === 'auto' ? (this.autoQuality || 'high') : st.quality;
    if (q !== this.renderer.quality) { this.renderer.quality = q; this.renderer.resize(); }
    this.renderer.reducedMotion = !!st.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    const hud = document.getElementById('hud'); hud.classList.toggle('lefty', !!st.leftHanded);
    this.applyArenaSettings();
  },
  setMenu(on) {
    if (!on) return;
    if (this.state === 'play' || this.state === 'paused') return;
    HUD.hide();
    this.touch.hidden = true; this.input.enabled = false;
    if (!this.world || !this.attractMode) this.attract();
    Sound.intensity = 0;
  },
  // The menu backdrop is one of the live arenas, still running behind the buttons.
  attract() {
    this.ensureArenas();
    const a = this.arenas[this.lastArena || 0] || this.arenas[0];
    this.world = a.world; this.me = null; this.attractMode = true; this.state = 'menu'; this.net = null;
    this.renderer.setWorld(a.world); Sound.setMood(a.world.map.theme.dark);
  },

  // ----- live arenas: three local worlds full of bots that keep playing whatever you are doing -----
  ensureArenas() {
    if (this.arenas) return;
    this.arenas = [this.newArena(0, 60 * 25)];
    // the other two are built a moment later so the first screen comes up quickly
    setTimeout(() => this.arenas.push(this.newArena(1, 60 * 25)), 1200);
    setTimeout(() => this.arenas.push(this.newArena(2, 60 * 25)), 2600);
  },
  newArena(slot, warm, round = 1) {
    const rng = new RNG((Math.random() * 1e9) >>> 0);
    const base = rng.pick(MAPS);
    const type = base.type || (rng.chance(0.3) ? rng.pick(TYPE_ORDER.filter(t => t !== 'standard')) : 'standard');
    const def = { ...base, type, seed: rng.int(1, 1e9), size: C.MAP_SIZE };
    const map = Maps.build(def);
    const ctx = { mode: 'arena', arena: slot };
    const world = new World({ map, mode: 'arena', seed: rng.int(1, 1e9), botCfg: botConfig(Progress.S.settings), botFactory: w => this.botSpec(w, ctx, rng) });
    const a = { slot, world, rng, ctx, warm, acc: 0, overT: 0, round };
    const st = Progress.S.settings; this.arenaKey = `${st.difficulty}|${st.botAggro}|${st.arenaBots}`;
    this.fillArena(a);
    return a;
  },
  arenaBotTarget(a) { return Math.round(clamp(Progress.S.settings.arenaBots || 14, 4, 30) * (a.world.map.type === 'mega' ? 1.5 : 1)); },
  // keep an arena at the bot count from Settings (applies live)
  fillArena(a) {
    const w = a.world, want = this.arenaBotTarget(a);
    const bots = w.players.filter(p => p && !p.gone && p.isBot);
    for (let i = bots.length; i < want; i++) { const p = w.addPlayer(this.botSpec(w, a.ctx, a.rng)); if (p) p.deathFx = 'pop'; }
    for (let i = bots.length - 1; i >= want; i--) w.removePlayer(bots[i]);
  },
  stepArenas(dt) {
    if (!this.arenas) return;
    let budget = 300; // warm-up ticks per frame, shared
    for (const a of this.arenas) {
      const w = a.world;
      // every few seconds, bring the bot count back up: newcomers wait for open ground before they come in
      if ((a.fillT = (a.fillT || 0) + dt) > 6 && !w.over) { a.fillT = 0; this.fillArena(a); }
      if (w === this.world && (this.state === 'play' || this.state === 'paused')) continue; // yours runs in simTick
      if (a.warm > 0) { const k = Math.min(a.warm, budget); budget -= k; a.warm -= k; for (let i = 0; i < k; i++) this.arenaTick(a); continue; }
      a.acc += dt;
      let n = 0;
      while (a.acc >= C.TICK && n++ < 6) { a.acc -= C.TICK; this.arenaTick(a); }
      if (a.acc > C.TICK) a.acc = 0;
      if (w.over) { a.overT += dt; if (a.overT > 4) this.restartArena(a); }
    }
  },
  arenaTick(a) {
    const w = a.world;
    if (w.over) return;
    w.step();
    w.events.length = 0; w.changes.length = 0;
    if (w.over) this.arenaWon(a);
  },
  arenaWon(a) {
    const w = a.world, win = w.players[(w.result && w.result.winner || 1) - 1];
    const who = win ? win.name : 'Someone', txt = `${who} owns all of Arena ${a.slot + 1}. It starts over on a new map.`;
    if (this.state === 'play' && this.world !== w) HUD.feed(`<b>${HUD.esc(who)}</b> won Arena ${a.slot + 1}`);
    else if (this.state === 'menu') UI.toast(txt, 'sun', 'crown');
  },
  restartArena(a) {
    const i = this.arenas.indexOf(a); if (i < 0) return;
    const b = this.newArena(a.slot, 60 * 10, a.round + 1);
    this.arenas[i] = b;
    if (this.state === 'menu' && this.world === a.world) { this.lastArena = a.slot; this.attract(); }
  },
  applyArenaSettings() {
    const st = Progress.S.settings, key = `${st.difficulty}|${st.botAggro}|${st.arenaBots}`;
    if (!this.arenas || key === this.arenaKey) return;
    this.arenaKey = key;
    const cfg = botConfig(st);
    for (const a of this.arenas) { a.world.botCfg = cfg; for (const p of a.world.players) if (p && p.isBot) p.brain = null; this.fillArena(a); }
  },
  playArena() {
    this.leaveNet();
    this.ensureArenas();
    const open = this.arenas.filter(a => !a.world.over);
    if (!open.length) return UI.toast('The arenas are starting a new round. Try again in a moment.');
    const ready = open.filter(a => a.warm <= 0);
    const pool = ready.length ? ready : open;
    const a = pool[(Math.random() * pool.length) | 0];
    a.warm = 0;
    const w = a.world, S = Progress.S, skin = SKIN[S.eq.skin] || SKIN['c-3'];
    const me = w.addPlayer({ name: this.playerName(), skin: skin.id, color: skinColor(skin), trailFx: S.eq.trail, title: TITLE[S.eq.title] ? TITLE[S.eq.title].name : '', perks: S.eq.perks, ability: S.eq.ability, team: -1 });
    if (!me) return UI.toast('That arena is full. Try again.');
    me.deathFx = S.eq.death; me.joinT = w.time;
    this.me = me; this.world = w; this.ctx = { mode: 'arena', arena: a.slot, def: w.map.def }; this.attractMode = false; this.net = null; this.lastArena = a.slot;
    this.begin();
    const n = w.players.filter(p => p && !p.gone).length;
    HUD.banner(`Arena ${a.slot + 1}: ${w.map.def.name}, ${n} players. Own 100% to win it.`, 3200, 300);
  },
  tierWeights(ctx) {
    const S = Progress.S, L = S.level + S.asc * 25, d = S.settings.difficulty;
    if (ctx.attract) return [['rookie', 2], ['pro', 4], ['elite', 3]];
    if (d === 'chill') return [['rookie', 7], ['pro', 3]];
    if (d === 'spicy') return [['pro', 3], ['elite', 5], ['warlord', 2]];
    if (d === 'brutal') return [['elite', 5], ['warlord', 5]];
    if (L < 4) return [['rookie', 7], ['pro', 3]];
    if (L < 12) return [['rookie', 4], ['pro', 5], ['elite', 1]];
    if (L < 25) return [['rookie', 2], ['pro', 5], ['elite', 3]];
    return [['rookie', 1], ['pro', 4], ['elite', 4], ['warlord', 1]];
  },
  botSpec(world, ctx, rng, forced) {
    let tier;
    if (ctx.conquest) tier = rng.pick(CQ[ctx.conquest].tiers);
    else tier = rng.weighted(this.tierWeights(ctx).map(([k, w]) => ({ k, w }))).k;
    if (forced && forced.tier) tier = forced.tier;
    const used = new Set(world.players.filter(p => p && !p.gone && p.alive).map(p => p.name));
    let name = rng.pick(BOT_NAMES); for (let t = 0; t < 10 && used.has(name); t++) name = rng.pick(BOT_NAMES);
    const rar = { rookie: ['common', 'common', 'rare'], pro: ['common', 'rare', 'rare', 'epic'], elite: ['rare', 'epic', 'epic', 'legendary'], warlord: ['epic', 'legendary', 'mythic'] }[tier];
    const r = rng.pick(rar);
    const mine = this.me ? this.me.color : null;
    const usedCols = world.players.filter(p => p && !p.gone && p.alive).map(p => p.color);
    let skin = null;
    for (let t = 0; t < 12; t++) {
      const cand = rng.pick(SKINS.filter(s => s.rarity === r && !s.earned));
      const col = skinColor(cand);
      const close = (c) => { const A = hexToRgb(c), B = hexToRgb(col); return Math.abs(A[0] - B[0]) + Math.abs(A[1] - B[1]) + Math.abs(A[2] - B[2]) < 70; };
      skin = cand;
      if ((!mine || !close(mine)) && !usedCols.some(close)) break;
    }
    const trailFx = tier === 'rookie' ? 'none' : rng.chance(tier === 'pro' ? 0.25 : 0.6) ? rng.pick(TRAILS.filter(t => !t.sig)).id : 'none';
    const abilities = Object.keys(ABILITIES).filter(id => tier !== 'rookie' || id === 'dash');
    const spec = { name, color: skinColor(skin), skin: skin.id, trailFx, tier, personality: rng.pick(Object.keys(PERSONALITIES)), ability: rng.pick(abilities), deathFx: rng.pick(DEATHFX).id, isBot: true };
    return Object.assign(spec, forced || {});
  },

  // ----- solo -----
  startSolo(ctx) {
    this.leaveNet();
    const S = Progress.S, mode = MODES[ctx.mode];
    const rng = new RNG((Math.random() * 1e9) >>> 0);
    const def = { ...ctx.def, seed: ctx.def.seed ?? rng.int(1, 1e9), size: C.MAP_SIZE * (mode.size || 1) };
    const map = Maps.build(def);
    let objective = null;
    if (ctx.conquest) {
      const node = CQ[ctx.conquest];
      if (['claim', 'survive', 'cuts'].includes(node.kind)) objective = { check: w => (w.tick % 30 === 0 && objectiveStars(node, this.liveSummary()) >= 3) ? 'objective' : null };
    }
    const world = new World({ map, mode: ctx.mode, seed: rng.int(1, 1e9), objective, botCfg: botConfig(S.settings), botFactory: w => this.botSpec(w, ctx, rng) });
    const skin = SKIN[S.eq.skin] || SKIN['c-3'];
    const me = world.addPlayer({ name: this.playerName(), skin: skin.id, color: skinColor(skin), trailFx: S.eq.trail, title: TITLE[S.eq.title] ? TITLE[S.eq.title].name : '', perks: S.eq.perks, ability: S.eq.ability, team: mode.teams ? 0 : -1 });
    me.deathFx = S.eq.death;
    this.me = me;
    let nemesis = null;
    if (ctx.conquest && CQ[ctx.conquest].boss) {
      const node = CQ[ctx.conquest], R = REGIONS[node.region];
      world.addPlayer(this.botSpec(world, ctx, rng, { name: R.boss.name, skin: R.boss.skin, color: R.boss.color, tier: node.tiers[2], personality: 'hunter', ability: node.region > 1 ? 'shield' : 'dash', trailFx: 'stars' }));
    } else {
      if (!ctx.conquest && !ctx.daily && ctx.mode !== 'duel') nemesis = Progress.pickNemesis(rng);
      const total = this.playerCount(mode, map);
      if (mode.teams) this.fillTeams(world, ctx, rng, total - 1);
      else for (let i = 1; i < total; i++) {
        const forced = i === 1 && nemesis ? { name: nemesis.name, skin: nemesis.skin, color: skinColor(SKIN[nemesis.skin]), tier: nemesis.tier, nemesis: nemesis.id, personality: 'hunter' } : null;
        world.addPlayer(this.botSpec(world, ctx, rng, forced));
      }
    }
    for (const p of world.players) if (p && p.isBot && !p.deathFx) p.deathFx = 'pop';
    this.world = world; this.ctx = ctx; this.attractMode = false; this.net = null;
    this.begin();
    if (ctx.conquest && CQ[ctx.conquest].boss) HUD.banner(`Boss fight: ${REGIONS[CQ[ctx.conquest].region].boss.name}`, 3000, 500);
    if (nemesis) HUD.banner(`Your nemesis ${nemesis.name} ${nemesis.title} is hunting you`, 3600, 700);
  },
  playerCount(mode, map) { return map.type === 'mega' && mode.players > 2 ? Math.min(32, Math.round(mode.players * 1.8)) : mode.players; },
  // Team bots: tiers dealt like a draft so both sides are even, and every crew gets a raider, a defender and a builder.
  fillTeams(world, ctx, rng, count) {
    const order = ['rookie', 'pro', 'elite', 'warlord'];
    // every third bot is a step up, so even early crews mix rookies with a veteran or two
    const tiers = Array.from({ length: count }, (_, i) => { const k = rng.weighted(this.tierWeights(ctx).map(([k, w]) => ({ k, w }))).k; return i % 3 === 0 ? order[Math.min(order.indexOf(k) + 1, 3)] : k; })
      .sort((a, b) => order.indexOf(b) - order.indexOf(a));
    const roles = ['hunter', 'turtle', 'greedy', 'balanced', 'chaotic'];
    for (let i = 0; i < count; i++) {
      const team = world.smallestTeam();
      const size = world.players.filter(p => p && !p.gone && p.team === team && p.isBot).length;
      world.addPlayer(this.botSpec(world, ctx, rng, { team, tier: tiers[i], personality: roles[size % roles.length] }));
    }
  },
  begin() {
    UI.clear(); UI.closeModal();
    UI.toastsEl.innerHTML = ''; // nothing from the menus lingers over a match
    this.renderer.setWorld(this.world);
    HUD.build(this);
    this.state = 'play'; this.acc = 0; this.timeScale = 1; this.endT = 0; this.deathT = 0;
    this.touch.hidden = false; this.input.enabled = true; this.input.reset();
    this.startReal = performance.now(); this.nemesisDefeated = null; this.myDeath = null;
    Sound.init(); Sound.intensity = 0.4; Sound.setMood(this.world.map.theme.dark);
    const mt = this.world.map.type;
    HUD.say('Go!', this.ctx && this.ctx.conquest ? objectiveText(CQ[this.ctx.conquest]) : MODES[this.world.modeId].blurb, 1500);
    if (mt && mt !== 'standard') HUD.banner(`${MAP_TYPES[mt].name}: ${MAP_TYPES[mt].blurb}`, 3400, 600);
  },
  liveSummary() {
    const w = this.world, p = this.me;
    if (!w || !p) return { pct: 0, life: 0, kills: 0, place: 99, won: false, finalPct: 0 };
    const f = w.factions[p.fid], fin = p.alive ? f.count / w.claimable : 0;
    const rk = w._rank || w.ranking();
    return { pct: Math.max(p.stats.maxPct, fin), finalPct: fin, life: Math.max(p.stats.longestLife, p.alive ? w.time - p.stats.lifeStart : 0), kills: p.stats.kills, place: rk.findIndex(r => r.pid === p.pid) + 1 || 99, won: false };
  },
  summary(w, p, extra = {}) {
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
      mode: w.modeId, theme: w.map.def.theme, mapId: (this.ctx && this.ctx.mapId) || null,
      pct: Math.max(st.maxPct, finalPct), finalPct, gold: st.gold || 0, mapType: w.map.type, kills: st.kills, captures: st.captures, cells: st.cells, powerups: st.powerups, abilities: st.abilities,
      combo: st.bestCombo, life: Math.max(st.longestLife, p.alive ? w.time - st.lifeStart : 0), place, players: rk.length, won, reason: res.reason,
      died: !p.alive, cause: this.myDeath ? this.myDeath.cause : null, killedBy: st.killedBy, duration: p.joinT != null ? w.time - p.joinT : w.time,
      arena: w.mode.persistent ? (this.ctx && this.ctx.arena) + 1 : 0, arenaWinner: w.mode.persistent && res.winner && res.winner !== p.pid ? (w.players[res.winner - 1] || {}).name : null, realDuration: (performance.now() - this.startReal) / 1000,
      nemesisDefeated: this.nemesisDefeated, multiplayer: !!this.net, conquest: this.ctx && this.ctx.conquest, daily: this.ctx && this.ctx.daily, score: st.score, team: p.team,
    }, extra);
  },
  endSolo() {
    const w = this.world, p = this.me;
    const live = w.mode.persistent;
    if (!w.result && !live) w.finish('quit');
    const sum = this.summary(w, p);
    if (live) w.removePlayer(p); // the arena carries on without you
    const rep = Progress.matchEnd(sum);
    this.state = 'results';
    this.touch.hidden = true; this.input.enabled = false;
    HUD.hide();
    const ctx = this.ctx;
    UI.flushToasts();
    UI.results(sum, rep, live ? () => this.playArena() : () => this.startSolo(Object.assign({}, ctx, { def: Object.assign({}, ctx.def, { seed: ctx.conquest || ctx.daily ? ctx.def.seed : undefined }) })));
    Sound.intensity = 0;
  },
  pause() {
    if (this.state !== 'play') return;
    if (this.net) { // online matches keep running; just show the menu
      UI.modal([h('h2', null, 'Menu'), h('p', null, 'The match keeps running while this is open.'), h('button', { class: 'btn btn--sun btn--wide', onclick: () => UI.closeModal() }, 'Back to the match'), h('button', { class: 'btn btn--wide', onclick: () => UI.settings() }, 'Settings'), h('button', { class: 'btn btn--gum btn--wide', onclick: () => { UI.closeModal(); this.leaveRoom(); UI.go('friends'); } }, this.net === 'host' ? 'Close the room' : 'Leave the match')]);
      return;
    }
    this.state = 'paused'; this.input.reset();
    this.pauseMenu();
  },
  // Settings opened from here comes back to this menu: re-calling pause() would bail (already paused)
  // and leave the match frozen with nothing on screen.
  pauseMenu() {
    UI.modal([h('h2', null, 'Paused'), h('button', { class: 'btn btn--sun btn--wide', onclick: () => this.resume() }, icon('play'), 'Resume'),
      h('button', { class: 'btn btn--wide', onclick: () => { UI.settings(); UI.onModalClose = () => { if (this.state === 'paused') this.pauseMenu(); }; } }, 'Settings'),
      h('button', { class: 'btn btn--gum btn--wide', onclick: () => { UI.onModalClose = null; UI.closeModal(); this.state = 'play'; this.endSolo(); } }, this.world && this.world.modeId === 'arena' ? 'Leave the arena' : 'End match')], false);
  },
  resume() {
    if (this.state !== 'paused') return;
    UI.onModalClose = null; UI.closeModal();
    this.state = 'play'; this.last = performance.now(); this.acc = 0; this.input.reset();
  },

  // ----- online -----
  // With no connection (or no peer-to-peer support) a "room" becomes a match where bots take every other seat.
  offlineRoom(settings) {
    const s = settings || (this.host && this.host.settings) || { mode: 'blitz', map: 'first-loop' };
    this.leaveNet(); UI.closeModal();
    const def = MAPS.find(m => m.id === s.map) || MAPS[0];
    this.startSolo({ mode: MODES[s.mode] ? s.mode : 'blitz', def: { ...def }, mapId: def.id, offlineRoom: true });
    HUD.banner('No connection: bots are playing as your friends', 3200, 400);
  },
  hostRoom() {
    if (!window.RTCPeerConnection || !navigator.onLine) return this.offlineRoom();
    this.leaveNet();
    UI.modal([h('h2', null, 'Opening a room'), h('p', null, 'Reaching the matchmaking relay...')], false);
    const code = NET.makeCode();
    this.host = new Host(this, code);
    this.hostTries = (this.hostTries || 0);
  },
  joinRoom(code) {
    code = NET.cleanCode(code);
    if (code.length !== 5) return UI.toast('Room codes have 5 letters');
    if (!window.RTCPeerConnection || !navigator.onLine) return this.offlineRoom();
    this.leaveNet();
    UI.modal([h('h2', null, `Joining ${code}`), h('p', null, 'Finding the host...'), h('button', { class: 'btn btn--wide', onclick: () => { this.leaveNet(); UI.closeModal(); UI.go('friends'); } }, 'Cancel')], false);
    this.client = new NetClient(this, code);
  },
  // ---- nearby party: phones on one Wi-Fi or hotspot, handshake by QR, no internet ----
  partyCaptain() {
    if (!window.RTCPeerConnection) return this.offlineRoom();
    this.leaveNet();
    this.host = new Host(this, null);
  },
  // joiner: scanned the captain's code; returns the reply code to show the captain
  async partyJoin(text) {
    if (!window.RTCPeerConnection) throw new Error('rtc');
    if (!Sig.unpack(text) || Sig.unpack(text).type !== 'offer') throw new Error('badcode');
    if (!this.client || this.client.code) { this.leaveNet(); this.client = new NetClient(this, null); }
    return this.client.localJoin(text);
  },
  partyCode(fresh) { return this.host && this.host.local ? this.host.localOffer(fresh) : Promise.reject(new Error('gone')); },
  partyAdd(text) { return this.host && this.host.local ? this.host.acceptLocalAnswer(text) : Promise.reject(new Error('gone')); },
  leaveNet() {
    if (this.host) { this.host.close(); this.host = null; }
    if (this.client) { this.client.close(); this.client = null; }
    if (this.net) { this.net = null; }
  },
  leaveRoom() {
    this.leaveNet();
    if (this.state === 'play' || this.state === 'paused' || this.state === 'results') { this.state = 'menu'; this.touch.hidden = true; this.input.enabled = false; HUD.hide(); this.attract(); }
    UI.tab = 'friends';
  },
  startHosted() {
    const H = this.host; if (!H) return;
    const s = H.settings, S = Progress.S;
    const rng = new RNG((Math.random() * 1e9) >>> 0);
    let def = MAPS.find(m => m.id === s.map);
    if (!def) def = { id: 'random', name: 'Random', shape: rng.pick(SHAPE_ORDER), theme: rng.pick(THEME_ORDER), hazard: rng.pick(HAZARD_ORDER), type: rng.chance(0.4) ? rng.pick(TYPE_ORDER) : 'standard' };
    const mode = MODES[s.mode];
    const humans = 1 + [...H.clients.values()].filter(c => c.profile).length;
    const size = C.MAP_SIZE * (mode.size || 1) * clamp(Math.sqrt((humans + s.bots) / 14), 0.75, 1.25);
    const map = Maps.build({ ...def, seed: rng.int(1, 1e9), size });
    const world = new World({ map, mode: s.mode, seed: rng.int(1, 1e9), fair: s.fair, humanRespawn: s.mode !== 'royale', timer: s.mode === 'classic' ? 360 : 0, botCfg: botConfig(Progress.S.settings), botFactory: w => this.botSpec(w, { mp: true }, rng) });
    const skin = SKIN[S.eq.skin] || SKIN['c-3'];
    const me = world.addPlayer({ name: this.playerName(), skin: skin.id, color: skinColor(skin), trailFx: S.eq.trail, title: TITLE[S.eq.title] ? TITLE[S.eq.title].name : '', perks: S.eq.perks, ability: S.eq.ability, netId: 'host' });
    me.deathFx = S.eq.death;
    this.me = me;
    this.world = world; this.ctx = { mode: s.mode, def, mp: true }; this.attractMode = false; this.net = 'host';
    H.start(world);
    let bots = s.bots;
    if (map.type === 'mega') bots = Math.min(28 - humans, bots * 2);
    if (mode.teams) {
      while ((humans + bots) % mode.teams || humans + bots < mode.teams * 2) bots++; // even sides: bots fill the gaps
      this.fillTeams(world, { mp: true }, rng, bots);
    } else for (let i = 0; i < bots; i++) world.addPlayer(this.botSpec(world, { mp: true }, rng));
    for (const p of world.players) if (p && p.isBot && !p.deathFx) p.deathFx = 'pop';
    H.metaVer++;
    this.begin();
  },
  hostBackgroundStep() {
    if (this.state !== 'play' || this.net !== 'host') return;
    for (let i = 0; i < 3; i++) this.simTick();
  },
  sendEmote(i) {
    if (this.net === 'host') { this.host.broadcast({ t: 'emote', pid: this.me.pid, id: i }); this.showEmote(this.me.pid, i); }
    else if (this.client) { this.client.send({ t: 'emote', id: i }); }
  },
  showEmote(pid, id) { this.emotes.set(pid, { text: EMOTES[id], t: 2.4 }); },
  onNet(type, d) {
    switch (type) {
      case 'host-open': UI.closeModal(); UI.tab = 'friends'; UI.lobby(); if (d.local && this.host) this.host.localOffer().catch(() => {}); break; // first code ready before Add a phone
      case 'roster': if (this.state !== 'play' && this.host) UI.lobby(); if (d.left && this.state === 'play') HUD.feed(`<b>${HUD.esc(d.left)}</b> left`); break;
      case 'joined': UI.closeModal(); UI.toast('Joined the room', 'sun', 'check'); break;
      case 'lobby': this.lastLobby = d; if (this.state !== 'play' && this.state !== 'results') UI.lobby(d); break;
      case 'init': {
        this.world = d.world; this.attractMode = false; this.net = 'client'; this.ctx = { mode: d.world.modeId, def: d.world.map.def, mp: true };
        this.me = d.world.players[d.you - 1] || null;
        this.pred = this.me ? Object.assign(d.world.blank(d.you), { x: this.me.x, y: this.me.y, angle: this.me.angle, target: this.me.angle, alive: this.me.alive, kit: perkKit(Progress.S.eq.perks, d.world.fair) }) : null;
        this.corr = { x: 0, y: 0 };
        this.begin();
        this.clientStats = { kills: 0, captures: 0, cells: 0, powerups: 0, abilities: 0, combo: 0 };
        break;
      }
      case 'snap': this.onSnap(d.events); break;
      case 'end': {
        if (this.state !== 'play') break;
        this.world.result = d.result;
        const sum = d.you ? Object.assign({}, d.you, { multiplayer: true, realDuration: (performance.now() - this.startReal) / 1000, theme: this.world.map.def.theme, mapId: null }) : null;
        this.state = 'results'; this.touch.hidden = true; this.input.enabled = false; HUD.hide();
        UI.flushToasts();
        if (sum) { const rep = Progress.matchEnd(sum); UI.results(sum, rep, () => UI.lobby(this.lastLobby)); }
        else UI.lobby(this.lastLobby);
        break;
      }
      case 'emote': this.showEmote(d.pid, d.id); break;
      case 'kicked': UI.toast(d.why === 'version' ? 'That room runs a different version of LASSO. Refresh both pages.' : 'You were removed from the room', '', null, true); this.leaveRoom(); UI.go('friends'); break;
      case 'disconnected': if (this.client || this.net === 'client') { UI.toast('Lost the connection to the host', '', null, true); this.leaveRoom(); UI.go('friends'); } break;
      case 'relay-lost': if (this.host && this.state !== 'play') UI.toast('Matchmaking relay dropped. Friends already in the room stay connected.'); break;
      case 'error': {
        const msg = { taken: 'That room code was taken. Try again.', timeout: 'Could not reach the matchmaking relay. Check your connection and try again.', relay: 'Could not reach the matchmaking relay. Check your connection and try again.', offline: 'You are offline. Online rooms need an internet connection.', noroom: 'No room with that code is open. Check the code with your host.', rtc: 'Could not connect to the host directly. One of your networks may block peer-to-peer traffic.' }[d.e] || 'Something went wrong with the connection.';
        if (d.e === 'taken' && this.host && (this.hostTries = (this.hostTries || 0) + 1) < 3) { this.hostRoom(); break; }
        // can't reach the matchmaking relay at all: play the room with bots instead of showing an error
        if ((d.e === 'offline' || d.e === 'timeout' || d.e === 'relay') && this.state !== 'play') { this.offlineRoom(); break; }
        UI.closeModal(); UI.toast(msg, '', null, true); this.leaveNet(); if (this.state !== 'play') UI.go('friends');
        break;
      }
    }
  },
  onSnap(events) {
    const w = this.world, you = this.client ? this.client.you : 0;
    this.renderer.onEvents(events, w, you, Sound);
    this.handleEvents(events);
    const me = w.players[you - 1]; this.me = me;
    if (!me) return;
    const P = this.pred;
    if (!me.alive) { P.alive = false; return; }
    const before = { x: P.x, y: P.y, alive: P.alive };
    P.x = me.x; P.y = me.y; P.vx = me.vx; P.vy = me.vy; P.angle = me.angle; P.outside = me.outside; P.alive = true;
    for (const k of ['surge', 'dash', 'frost', 'boost']) P.fx[k] = me.fx[k] ? 0.25 : 0;
    P.ex = 0; P.ey = 0;
    const hist = this.client.hist;
    for (const hh of hist) if (hh.s > me.ack) { P.target = hh.a; Phys.move(P, C.TICK, w.map); }
    while (hist.length && hist[0].s <= me.ack) hist.shift();
    if (before.alive) {
      this.corr.x += before.x - P.x; this.corr.y += before.y - P.y;
      if (Math.abs(this.corr.x) + Math.abs(this.corr.y) > 4) this.corr.x = this.corr.y = 0;
    } else this.corr.x = this.corr.y = 0;
  },

  // ----- events shared by solo and host -----
  handleEvents(events) {
    const w = this.world, me = this.me;
    for (const e of events) {
      if (e.type === 'death') {
        const v = w.players[e.pid - 1], k = e.by ? w.players[e.by - 1] : null;
        if (!v) continue;
        const nm = p => p === me ? 'You' : HUD.esc(p.name);
        const line = { cut: k ? `<b>${nm(k)}</b> cut ${nm(v)}` : `${nm(v)} was cut`, self: `${nm(v)} crossed ${v === me ? 'your' : 'their'} own trail`, clash: k ? `<b>${nm(k)}</b> rammed ${nm(v)}` : `${nm(v)} crashed`, swallowed: k ? `<b>${nm(k)}</b> swallowed ${nm(v)}` : `${nm(v)} was swallowed`, hole: `${nm(v)} fell into a black hole`, storm: `The storm got ${nm(v)}`, zap: k ? `<b>${nm(k)}</b> zapped ${nm(v)}` : `${nm(v)} was zapped`, left: `${nm(v)} left` }[e.cause] || `${nm(v)} popped`;
        if (me && (e.pid === me.pid || e.by === me.pid || v.nemesis || v.human)) HUD.feed(line);
        if (me && e.pid === me.pid) {
          this.myDeath = e; Haptics.buzz([40, 60, 80]);
          const respawn = this.net || (w.mode && w.mode.respawn);
          HUD.say(k && k !== me ? `Cut by ${k.name}` : 'Popped!', respawn ? 'Back in 3 seconds' : '', respawn ? 2600 : 0);
          if (!this.net && !respawn) this.deathT = 1.1;
        }
        if (me && e.by === me.pid && e.pid !== me.pid) {
          Haptics.buzz(30);
          if (v.nemesis && !this.net) { this.nemesisDefeated = v.nemesis; HUD.banner(`Nemesis ${v.name} defeated!`, 3000); }
        }
      } else if (e.type === 'gold' && me && e.pid === me.pid) { Haptics.buzz(10); if (this.clientStats) this.clientStats.gold = (this.clientStats.gold || 0) + e.n; }
      else if (e.type === 'capture' && me && e.pid === me.pid && !e.small) { Haptics.buzz(e.n > 300 ? 25 : 12); if (this.clientStats) { this.clientStats.captures++; } }
      else if (e.type === 'spawn' && me && e.pid === me.pid && this.state === 'play' && this.world.time > 1) HUD.say('Go!', '', 900);
      else if (e.type === 'over' && this.net !== 'client') this.endT = 1.2;
    }
  },

  simTick() {
    const w = this.world, me = this.me;
    if (me && me.alive) {
      const v = this.renderer.view;
      const head = v ? { x: me.x * v.z + v.ox, y: me.y * v.z + v.oy } : null;
      const inp = this.input.sample(me.angle, head, C.TICK);
      me.target = inp.target; if (inp.ability) me.wantAbility = true;
    } else this.input.sample(0, null, C.TICK);
    w.step();
    const ev = w.events; w.events = [];
    this.renderer.onEvents(ev, w, me ? me.pid : 0, Sound);
    this.handleEvents(ev);
    if (this.net === 'host' && this.host) this.host.afterTick(w, ev);
    else w.changes.length = 0;
  },

  frame(now) {
    requestAnimationFrame(t => this.frame(t));
    let dt = clamp((now - this.last) / 1000, 0, 0.1); // a frame stamped just before a resume would be negative
    this.last = now;
    this.frameAvg = lerp(this.frameAvg, dt * 1000, 0.05);
    this.autoTune(dt);
    this.stepArenas(dt);
    const w = this.world;
    if (!w) return;
    if (this.state === 'menu') {
      if (!this.arenas || !this.arenas.some(a => a.world === w)) { this.acc += dt; while (this.acc >= C.TICK) { this.acc -= C.TICK; w.step(); w.events.length = 0; w.changes.length = 0; } }
      this.renderer.draw(w, null, dt, { attract: true });
      return;
    }
    if (this.state === 'play') {
      if (this.net === 'client') this.clientFrame(dt, now);
      else {
        let scale = 1;
        if (this.deathT > 0) { this.deathT -= dt; scale = 0.3; if (this.deathT <= 0) { this.endSolo(); return; } }
        this.acc += dt * scale;
        let n = 0;
        while (this.acc >= C.TICK && n++ < 8) { this.acc -= C.TICK; this.simTick(); }
        if (this.endT > 0) {
          this.endT -= dt;
          if (this.endT <= 0) {
            if (this.net === 'host') this.endHosted();
            else { this.endSolo(); return; }
          }
        }
        if (this.net === 'host' && this.me && !this.me.alive && this.me.respawnT > 0) HUD.say('Respawning', Math.ceil(this.me.respawnT) + '', 0);
      }
      for (const [pid, e] of this.emotes) { e.t -= dt; if (e.t <= 0) this.emotes.delete(pid); }
      this.renderer.draw(this.world, this.focus(), dt, { offscreen: true, emotes: this.emotes });
      HUD.update(this, dt);
      // the longer your exposed trail, the more the music leans in
      const me = this.me, trail = me ? (me.trailCells ? me.trailCells.length : (me.trailPts ? me.trailPts.length / 3 : 0)) : 0;
      Sound.intensity = me && me.alive && me.outside ? 0.62 + Math.min(0.36, trail / 140) : 0.45;
      return;
    }
    // paused / results: keep drawing the frozen arena
    this.renderer.draw(w, this.focus(), dt, {});
  },
  focus() {
    const w = this.world, me = this.me;
    if (me && me.alive) return me;
    if (me && me.stats && me.stats.killedBy) { const k = w.players[me.stats.killedBy.pid - 1]; if (k && k.alive) return k; }
    if (me && (me.respawnT > 0 || this.net)) return { x: me.x, y: me.y, angle: me.angle, fid: me.fid, rx: me.rx, ry: me.ry };
    return me || null;
  },
  clientFrame(dt, now) {
    const w = this.world, cl = this.client, P = this.pred;
    if (!cl || !w) return;
    this.acc += dt;
    let n = 0;
    while (this.acc >= C.TICK && n++ < 8) {
      this.acc -= C.TICK;
      const v = this.renderer.view;
      const head = v && P ? { x: P.x * v.z + v.ox, y: P.y * v.z + v.oy } : null;
      const inp = this.input.sample(P ? P.angle : 0, head, C.TICK);
      if (P && P.alive) { P.target = inp.target; cl.input(P.target); Phys.move(P, C.TICK, w.map); }
      if (inp.ability) cl.send({ t: 'ab' });
    }
    w.interpolate(now, cl.you);
    const me = w.players[cl.you - 1];
    if (me && P) {
      const k = Math.exp(-10 * dt); this.corr.x *= k; this.corr.y *= k;
      if (me.alive && P.alive) { me.rx = P.x + this.corr.x; me.ry = P.y + this.corr.y; me.angle = P.angle; }
      else { me.rx = me.x; me.ry = me.y; }
    }
  },
  endHosted() {
    const w = this.world, H = this.host;
    if (!w.result) w.finish('time');
    const sumFor = p => this.summary(w, p, { realDuration: w.time, cause: null });
    H.end(w, sumFor);
    const sum = this.summary(w, this.me);
    const rep = Progress.matchEnd(sum);
    this.state = 'results'; this.touch.hidden = true; this.input.enabled = false; HUD.hide();
    UI.flushToasts();
    UI.results(sum, rep, () => { this.state = 'menu'; this.attract(); UI.lobby(); });
  },
  autoTune(dt) {
    if (Progress.S.settings.quality !== 'auto' || this.state !== 'play') return;
    this.qualityT += dt;
    if (this.qualityT < 3) return;
    this.qualityT = 0;
    const q = this.renderer.quality;
    if (this.frameAvg > 26 && q !== 'low') { this.autoQuality = q === 'high' ? 'mid' : 'low'; this.applySettings(); }
  },
};

window.addEventListener('DOMContentLoaded', () => {
  try { Game.init(); }
  catch (e) {
    console.error(e);
    document.body.insertAdjacentHTML('beforeend', `<div style="position:fixed;inset:0;display:grid;place-items:center;background:#4f7cf0;color:#fff;font:900 18px sans-serif;padding:24px;text-align:center;z-index:99">LASSO could not start: ${String(e.message).replace(/</g, '&lt;')}</div>`);
  }
});
// @dev-start (stripped from the shipped build; only build/dev has it)
window.__lasso = { Game, Progress, UI, HUD, Sound };
// @dev-end
