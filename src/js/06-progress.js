// ---------- progression: save file, economy, quests, achievements, season, conquest, nemeses ----------
const SAVE_KEY = 'lasso.save.v1', SAVE_BAK = 'lasso.save.v1.bak';
const SIG_SALT = 'lasso|loop-it|claim-it|4'; // fixed: saves signed under protocol 4 must keep verifying after network changes

const UNLOCKS = {
  modes: { arena: 1, classic: 1, blitz: 1, duel: 2, royale: 3, teams: 5 },
  daily: 3, lab: 8, perkSlots: [4, 12, 25],
};
const LOGIN_REWARDS = [{ coins: 60 }, { coins: 90 }, { basic: 1 }, { coins: 140 }, { gems: 6 }, { coins: 220 }, { deluxe: 1 }];

function xpNeed(L) { return Math.round(120 + 40 * (L - 1) + 6 * Math.pow(L - 1, 1.6)); }

function newSave() {
  const rnd = Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
  return {
    v: 1, id: rnd, created: Date.now(), name: '',
    xp: 0, level: 1, asc: 0,
    coins: 200, gems: 12, shards: 0,
    owned: { skins: ['c-0', 'c-1', 'c-2', 'c-3', 'c-7'], trails: ['none'], deaths: ['pop'], titles: ['rookie'] },
    eq: { skin: 'c-3', trail: 'none', death: 'pop', title: 'rookie', ability: 'dash', perks: [] },
    stats: { games: 0, wins: 0, kills: 0, deaths: 0, time: 0, bestPct: 0, cells: 0, captures: 0, bestCombo: 0, powerups: 0, abilities: 0, coinsEarned: 0, longestLife: 0, nemesisKills: 0, duelWins: 0, royaleWins: 0, dominations: 0, mp: 0, modes: {}, themes: {}, conquestStars: 0, capsules: 0 },
    maps: {}, conquest: { stars: {}, collectedAt: Date.now() },
    quests: { day: '', list: [], rerolls: 1, week: -1, weekly: [] },
    ach: {}, season: { id: -1, xp: 0, claimed: [] }, nemeses: [], streak: { day: '', count: 0 },
    capsules: { basic: 1, deluxe: 0 }, pity: 0,
    daily: { day: '', best: 0, tries: 0 }, shop: { day: '', bought: [] },
    settings: { sfx: 0.8, music: 0.45, musicOn: true, haptics: true, controls: 'float', leftHanded: false, quality: 'auto', stickSize: 1, stickLook: 'faint', difficulty: 'normal', botAggro: 'normal', arenaBots: 14, reducedMotion: false, twoFinger: true },
    lastSeen: Date.now(), flags: {},
    pools: [], myRooms: [], // saved public rooms; rooms you opened (their key lets you open them again)
  };
}

const Store = {
  sign(d) { return cyrb53(SIG_SALT + JSON.stringify(d), 7); },
  read(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const o = JSON.parse(raw);
      if (!o || !o.d) return null;
      return { data: o.d, ok: o.s === this.sign(o.d) };
    } catch (e) { return null; }
  },
  load() {
    const main = this.read(SAVE_KEY), bak = this.read(SAVE_BAK);
    let data, tampered = false;
    if (main && main.ok) data = main.data;
    else if (bak && bak.ok) data = bak.data;
    else if (main) { data = main.data; tampered = true; }
    else data = newSave();
    data = this.migrate(data);
    if (tampered) data.flags.tampered = true;
    return data;
  },
  migrate(d) {
    const base = newSave();
    const fill = (dst, src) => { for (const k in src) { if (dst[k] === undefined) dst[k] = src[k]; else if (src[k] && typeof src[k] === 'object' && !Array.isArray(src[k]) && typeof dst[k] === 'object') fill(dst[k], src[k]); } };
    fill(d, base);
    return d;
  },
  save(d) {
    try {
      const prev = localStorage.getItem(SAVE_KEY);
      const body = JSON.stringify({ d, s: this.sign(d) });
      localStorage.setItem(SAVE_KEY, body);
      if (prev && this.read(SAVE_KEY).ok) localStorage.setItem(SAVE_BAK, prev);
      return true;
    } catch (e) { return false; }
  },
  exportCode(d) {
    const body = JSON.stringify({ d, s: this.sign(d) });
    return 'LASSO1:' + btoa(unescape(encodeURIComponent(body)));
  },
  importCode(code) {
    const s = String(code || '').trim();
    if (!s.startsWith('LASSO1:')) throw new Error('That is not a LASSO save code.');
    const o = JSON.parse(decodeURIComponent(escape(atob(s.slice(7)))));
    if (!o.d || o.s !== this.sign(o.d)) throw new Error('This save code was edited or damaged, so it was not loaded.');
    return this.migrate(o.d);
  },
};

// ----- quests -----
const QUESTS = [
  { id: 'pct', text: n => `Own ${n}% of a map in one match`, key: 'pct', vals: [6, 12, 20], max: true },
  { id: 'kills', text: n => `Cut ${n} rival trails`, key: 'kills', vals: [2, 4, 7] },
  { id: 'caps', text: n => `Close ${n} loops`, key: 'captures', vals: [15, 30, 55] },
  { id: 'games', text: n => `Play ${n} matches`, key: 'games', vals: [2, 4, 6] },
  { id: 'pu', text: n => `Grab ${n} power-ups`, key: 'powerups', vals: [3, 6, 10] },
  { id: 'life', text: n => `Survive ${n} seconds in one life`, key: 'life', vals: [60, 120, 200], max: true },
  { id: 'combo', text: n => `Hit a x${n} capture combo`, key: 'combo', vals: [3, 5, 7], max: true },
  { id: 'abil', text: n => `Use your ability ${n} times`, key: 'abilities', vals: [5, 10, 18] },
  { id: 'wins', text: n => `Win ${n} match${n > 1 ? 'es' : ''}`, key: 'wins', vals: [1, 2, 3] },
  { id: 'blitz', text: n => `Finish ${n} Blitz match${n > 1 ? 'es' : ''}`, key: 'mode:blitz', vals: [1, 2, 3] },
  { id: 'royale', text: n => `Finish ${n} Royale match${n > 1 ? 'es' : ''}`, key: 'mode:royale', vals: [1, 2, 3], lvl: 3 },
  { id: 'teams', text: n => `Finish ${n} Teams match${n > 1 ? 'es' : ''}`, key: 'mode:teams', vals: [1, 2, 3], lvl: 5 },
  { id: 'cells', text: n => `Claim ${fmtNum(n)} cells in total`, key: 'cells', vals: [1500, 4000, 9000] },
];

const ACHIEVEMENTS = [
  { id: 'first-cap', name: 'First loop', desc: 'Close your first loop', gems: 3, t: s => s.captures >= 1 },
  { id: 'first-cut', name: 'Snip', desc: 'Cut a rival trail', gems: 3, t: s => s.kills >= 1 },
  { id: 'cut-25', name: 'Line cutter', desc: 'Cut 25 trails', gems: 8, title: 'cutter', t: s => s.kills >= 25 },
  { id: 'cut-100', name: 'Hedge trimmer', desc: 'Cut 100 trails', gems: 15, t: s => s.kills >= 100 },
  { id: 'cut-500', name: 'Lawnmower', desc: 'Cut 500 trails', gems: 30, t: s => s.kills >= 500 },
  { id: 'pct-10', name: 'Homesteader', desc: 'Own 10% of a map', gems: 5, t: s => s.bestPct >= 0.1 },
  { id: 'pct-25', name: 'Land baron', desc: 'Own 25% of a map', gems: 10, title: 'baron', t: s => s.bestPct >= 0.25 },
  { id: 'pct-50', name: 'Emperor', desc: 'Own 50% of a map', gems: 20, title: 'emperor', t: s => s.bestPct >= 0.5 },
  { id: 'pct-75', name: 'Continental', desc: 'Own 75% of a map', gems: 35, t: s => s.bestPct >= 0.75 },
  { id: 'domination', name: 'Total domination', desc: 'Win Classic by owning 90%', gems: 60, title: 'deity', t: s => s.dominations >= 1 },
  { id: 'life-300', name: 'Unkillable', desc: 'Survive 5 minutes in one life', gems: 12, title: 'survivor', t: s => s.longestLife >= 300 },
  { id: 'combo-5', name: 'On a roll', desc: 'Hit a x5 combo', gems: 6, t: s => s.bestCombo >= 5 },
  { id: 'combo-8', name: 'Combo fiend', desc: 'Hit a x8 combo', gems: 15, title: 'combo', t: s => s.bestCombo >= 8 },
  { id: 'games-10', name: 'Regular', desc: 'Play 10 matches', gems: 5, t: s => s.games >= 10 },
  { id: 'games-50', name: 'Devoted', desc: 'Play 50 matches', gems: 12, t: s => s.games >= 50 },
  { id: 'games-200', name: 'Lifer', desc: 'Play 200 matches', gems: 30, t: s => s.games >= 200 },
  { id: 'win-1', name: 'Winner', desc: 'Win a match', gems: 5, t: s => s.wins >= 1 },
  { id: 'win-25', name: 'Champion', desc: 'Win 25 matches', gems: 20, t: s => s.wins >= 25 },
  { id: 'royale', name: 'Last loop standing', desc: 'Win a Royale', gems: 12, title: 'royal', t: s => s.royaleWins >= 1 },
  { id: 'duel-5', name: 'Duelist', desc: 'Win 5 Duels', gems: 12, title: 'duelist', t: s => s.duelWins >= 5 },
  { id: 'nem-1', name: 'Payback', desc: 'Defeat a nemesis', gems: 8, t: s => s.nemesisKills >= 1 },
  { id: 'nem-3', name: 'Nemesis slayer', desc: 'Defeat 3 nemeses', gems: 18, title: 'slayer', t: s => s.nemesisKills >= 3 },
  { id: 'pu-50', name: 'Power hungry', desc: 'Grab 50 power-ups', gems: 8, t: s => s.powerups >= 50 },
  { id: 'cells-50k', name: 'Surveyor', desc: 'Claim 50,000 cells in total', gems: 10, t: s => s.cells >= 50000 },
  { id: 'cells-500k', name: 'Cartographer', desc: 'Claim 500,000 cells in total', gems: 30, t: s => s.cells >= 500000 },
  { id: 'coins-50k', name: 'Tycoon', desc: 'Earn 50,000 coins in total', gems: 25, title: 'tycoon', t: s => s.coinsEarned >= 50000 },
  { id: 'themes', name: 'Globetrotter', desc: 'Play on all 10 themes', gems: 15, t: s => Object.keys(s.themes).length >= 10 },
  { id: 'stars-30', name: 'Star collector', desc: 'Earn 30 Conquest stars', gems: 15, t: s => s.conquestStars >= 30 },
  { id: 'stars-all', name: 'Conqueror', desc: 'Earn every Conquest star', gems: 80, title: 'conqueror', t: s => s.conquestStars >= 126 },
  { id: 'mp-1', name: 'Party starter', desc: 'Play a match with friends', gems: 5, t: s => s.mp >= 1 },
  { id: 'mp-25', name: 'Life of the party', desc: 'Play 25 matches with friends', gems: 15, t: s => s.mp >= 25 },
  { id: 'caps-10', name: 'Capsule fan', desc: 'Open 10 capsules', gems: 8, t: s => s.capsules >= 10 },
];

for (const x of SIGNATURES) { const a = ACHIEVEMENTS.find(q => q.id === x.ach); if (a) a.sig = x; x.how = `Achievement: ${a ? a.name : x.ach} (${a ? a.desc.toLowerCase() : ''})`; const sk = SKIN[x.id]; if (sk) sk.earned = x.how; }

// ----- conquest -----
const REGIONS = [
  { id: 'plains', name: 'Playmat Plains', theme: 'playmat', tiers: ['rookie', 'rookie', 'pro'], boss: { name: 'Big Square Barry', skin: 'r-2', color: '#3d8bff' }, hz: ['none', 'boost', 'pillars'] },
  { id: 'glacier', name: 'Glacier Reach', theme: 'glacier', tiers: ['rookie', 'pro', 'pro'], boss: { name: 'The Glacier Queen', skin: 'e-9', color: '#7ad7ff', reward: 's-frost' }, hz: ['ice', 'ice', 'pillars'] },
  { id: 'jungle', name: 'Canopy Wilds', theme: 'jungle', tiers: ['pro', 'pro', 'elite'], boss: { name: 'Canopy King', skin: 'e-8', color: '#3ddc97', reward: 's-jungle' }, hz: ['mud', 'boost', 'maze'] },
  { id: 'forge', name: 'The Forge', theme: 'magma', tiers: ['pro', 'elite', 'elite'], boss: { name: 'Forge Lord', skin: 'l-3', color: '#ff7a2f', reward: 's-magma' }, hz: ['pillars', 'maze', 'holes'] },
  { id: 'rim', name: 'Outer Rim', theme: 'cosmos', tiers: ['elite', 'elite', 'warlord'], boss: { name: 'Star Eater', skin: 'l-0', color: '#c26cff', reward: 's-cosmos' }, hz: ['holes', 'portals', 'chaos'] },
  { id: 'throne', name: 'Neon Throne', theme: 'synth', tiers: ['elite', 'warlord', 'warlord'], boss: { name: 'Neon Tyrant', skin: 'l-2', color: '#ff2fd0', reward: 's-synth' }, hz: ['portals', 'chaos', 'boost'] },
];
const NODES_PER_REGION = 7;
const CONQUEST = (() => {
  const nodes = [];
  REGIONS.forEach((R, ri) => {
    for (let i = 0; i < NODES_PER_REGION; i++) {
      const rng = new RNG(1000 + ri * 97 + i * 13);
      const boss = i === NODES_PER_REGION - 1;
      const kinds = ['claim', 'claim', 'survive', 'cuts', 'claim', 'place'];
      const kind = boss ? 'boss' : kinds[i % kinds.length];
      const mode = boss ? 'duel' : kind === 'place' ? rng.pick(['blitz', 'royale']) : rng.pick(['classic', 'classic', 'blitz']);
      const k = 1 + ri * 0.35 + i * 0.05;
      const goal = {
        claim: [Math.round(5 * k), Math.round(9 * k), Math.round(14 * k)],
        survive: [Math.round(45 + ri * 15), Math.round(90 + ri * 20), Math.round(140 + ri * 25)],
        cuts: [Math.min(6, 1 + Math.floor(ri / 2)), Math.min(9, 2 + Math.floor(ri / 1.5)), Math.min(12, 4 + ri)],
        place: [3, 2, 1],
        boss: [1, 20, 35],
      }[kind];
      if (mode === 'blitz' && kind === 'survive') goal.forEach((v, j) => { goal[j] = Math.min(v, 140); });
      nodes.push({
        id: R.id + '-' + i, region: ri, index: i, kind, mode, goal, boss,
        name: boss ? R.boss.name : ['Outpost', 'Crossing', 'Hollow', 'Ridge', 'Basin', 'Fort'][i] + ' ' + (i + 1),
        map: { shape: boss ? 'circle' : rng.pick(SHAPE_ORDER), theme: R.theme, hazard: boss ? R.hz[2] : rng.pick(R.hz), seed: 5000 + ri * 100 + i, type: nodeType(ri, i, boss, kind) },
        tiers: R.tiers, reward: { coins: 80 + ri * 60 + i * 10, gems: boss ? 15 + ri * 5 : 0 },
      });
    }
  });
  return nodes;
})();
const CQ = Object.fromEntries(CONQUEST.map(n => [n.id, n]));
// Map types in Conquest: a separate RNG so the rest of the campaign stays put. Later regions get more of them.
function nodeType(ri, i, boss, kind) {
  const r = new RNG(9100 + ri * 37 + i);
  if (boss) return ri >= 2 ? ['night', 'wind', 'turbo', 'night', 'gold', 'turbo'][ri % 6] : 'standard';
  if (!r.chance(0.25 + ri * 0.07)) return 'standard';
  return r.pick(kind === 'survive' ? ['night', 'wind', 'arcade'] : ['night', 'gold', 'wind', 'turbo', 'arcade']);
}
function objectiveText(n) {
  const g = n.goal;
  switch (n.kind) {
    case 'claim': return `Own ${g[0]}% / ${g[1]}% / ${g[2]}% of the map`;
    case 'survive': return `Survive ${g[0]}s / ${g[1]}s / ${g[2]}s`;
    case 'cuts': return `Cut ${g[0]} / ${g[1]} / ${g[2]} trails`;
    case 'place': return `Finish top 3 / top 2 / first`;
    case 'boss': return `Beat the boss / with 20% land / with 35% land`;
  }
  return '';
}
function objectiveStars(n, s) {
  const g = n.goal;
  let v = 0;
  if (n.kind === 'claim') { const p = s.pct * 100; v = (p >= g[0]) + (p >= g[1]) + (p >= g[2]); }
  else if (n.kind === 'survive') { v = (s.life >= g[0]) + (s.life >= g[1]) + (s.life >= g[2]); }
  else if (n.kind === 'cuts') { v = (s.kills >= g[0]) + (s.kills >= g[1]) + (s.kills >= g[2]); }
  else if (n.kind === 'place') { v = (s.place <= 3) + (s.place <= 2) + (s.place <= 1); }
  else if (n.kind === 'boss') { if (s.won) v = 1 + (s.finalPct * 100 >= g[1]) + (s.finalPct * 100 >= g[2]); }
  return v;
}

// ----- season track -----
const SEASON_DAYS = 28, SEASON_TIERS = 40, SEASON_XP = 650;
function seasonId(d = new Date()) { return Math.floor(dayNumber(d) / SEASON_DAYS); }
function seasonEnds(d = new Date()) { return (seasonId(d) + 1) * SEASON_DAYS - dayNumber(d); }
function seasonReward(t) {
  if (t === 20) return { skin: 's-season-a' };
  if (t === 40) return { skin: 's-season-b' };
  if (t % 10 === 0) return { deluxe: 1 };
  if (t % 5 === 0) return { gems: 10 };
  if (t % 3 === 0) return { basic: 1 };
  return { coins: 80 + t * 10 };
}

const Progress = {
  S: null,
  clockOk: true,
  init() {
    this.S = Store.load();
    const now = Date.now();
    if (now < this.S.lastSeen - 10 * 60 * 1000) this.clockOk = false; // device clock moved back
    this.S.lastSeen = Math.max(this.S.lastSeen, now);
    this.refreshDaily();
    this.save();
    return this.S;
  },
  save() { this.S.lastSeen = Math.max(this.S.lastSeen, Date.now()); Store.save(this.S); },
  replace(data) { this.S = data; this.refreshDaily(); this.save(); },
  reset() { this.S = newSave(); this.refreshDaily(); this.save(); },
  ascMult() { return 1 + Math.min(10, this.S.asc) * 0.1; },
  perkSlots() { return UNLOCKS.perkSlots.filter(l => this.S.level >= l || this.S.asc > 0).length; },

  refreshDaily() {
    const S = this.S, today = dayKey();
    if (S.quests.day !== today && this.clockOk) {
      const rng = new RNG(hash32(S.id + today));
      const pool = QUESTS.filter(q => !q.lvl || S.level >= q.lvl);
      rng.shuffle(pool);
      const tier = S.level < 8 ? 0 : S.level < 25 ? 1 : 2;
      S.quests = { day: today, list: pool.slice(0, 3).map(q => this.makeQuest(q, tier, rng, false)), rerolls: 1, week: S.quests.week, weekly: S.quests.weekly };
    }
    const wk = weekNumber();
    if (S.quests.week !== wk && this.clockOk) {
      const rng = new RNG(hash32(S.id + 'w' + wk));
      const pool = QUESTS.filter(q => !q.max && (!q.lvl || S.level >= q.lvl));
      rng.shuffle(pool);
      S.quests.week = wk;
      S.quests.weekly = pool.slice(0, 3).map(q => this.makeQuest(q, 2, rng, true));
    }
    const sid = seasonId();
    if (S.season.id !== sid) S.season = { id: sid, xp: 0, claimed: [] };
  },
  makeQuest(q, tier, rng, weekly) {
    const n = q.vals[tier] * (weekly ? 5 : 1);
    const coins = Math.round((40 + tier * 35) * (weekly ? 3 : 1) * rng.range(0.9, 1.2) / 10) * 10;
    return { id: q.id, n, prog: 0, done: false, claimed: false, coins, gems: weekly ? 8 + tier * 3 : (rng.chance(0.3) ? 2 : 0), sxp: weekly ? 900 : 250 };
  },
  questText(q) { const def = QUESTS.find(d => d.id === q.id); return def ? def.text(q.n) : q.id; },
  reroll(i) {
    const S = this.S; if (S.quests.rerolls <= 0) return false;
    const rng = new RNG(hash32(S.id + Date.now()));
    const used = new Set(S.quests.list.map(q => q.id));
    const pool = QUESTS.filter(q => !used.has(q.id) && (!q.lvl || S.level >= q.lvl));
    if (!pool.length) return false;
    S.quests.list[i] = this.makeQuest(rng.pick(pool), S.level < 8 ? 0 : S.level < 25 ? 1 : 2, rng, false);
    S.quests.rerolls--; this.save(); return true;
  },
  claimQuest(list, i) {
    const q = this.S.quests[list][i];
    if (!q || !q.done || q.claimed) return null;
    q.claimed = true;
    const r = { coins: q.coins, gems: q.gems, sxp: q.sxp };
    this.grant(r);
    this.save();
    return r;
  },

  loginReward() {
    const S = this.S, today = dayKey();
    if (!this.clockOk || S.streak.day === today) return null;
    const y = new Date(); y.setDate(y.getDate() - 1);
    S.streak.count = S.streak.day === dayKey(y) ? S.streak.count + 1 : 1;
    S.streak.day = today;
    const r = LOGIN_REWARDS[(S.streak.count - 1) % 7];
    this.grant(r);
    this.save();
    return { day: S.streak.count, reward: r };
  },

  grant(r) {
    const S = this.S, out = [];
    if (r.coins) { S.coins += r.coins; S.stats.coinsEarned += r.coins; }
    if (r.gems) S.gems += r.gems;
    if (r.basic) S.capsules.basic += r.basic;
    if (r.deluxe) S.capsules.deluxe += r.deluxe;
    if (r.shards) S.shards += r.shards;
    if (r.sxp) out.push(...this.addSeasonXp(r.sxp));
    if (r.skin && !S.owned.skins.includes(r.skin)) S.owned.skins.push(r.skin);
    if (r.trail && !S.owned.trails.includes(r.trail)) S.owned.trails.push(r.trail);
    if (r.title && !S.owned.titles.includes(r.title)) S.owned.titles.push(r.title);
    return out;
  },
  addSeasonXp(n) {
    const S = this.S, before = Math.floor(S.season.xp / SEASON_XP);
    S.season.xp = Math.min(S.season.xp + n, SEASON_XP * SEASON_TIERS);
    const after = Math.floor(S.season.xp / SEASON_XP);
    const tiers = [];
    for (let t = before + 1; t <= after; t++) tiers.push(t);
    return tiers;
  },
  claimSeason(t) {
    const S = this.S;
    if (S.season.claimed.includes(t) || Math.floor(S.season.xp / SEASON_XP) < t) return null;
    S.season.claimed.push(t);
    const r = seasonReward(t);
    this.grant(r); this.save();
    return r;
  },
  addXp(n) {
    const S = this.S, ups = [];
    S.xp += n;
    while (S.level < MAX_LEVEL && S.xp >= xpNeed(S.level)) {
      S.xp -= xpNeed(S.level); S.level++;
      const r = { coins: 40 * S.level };
      if (S.level % 5 === 0) r.basic = 1;
      if (S.level % 10 === 0) { r.deluxe = 1; r.gems = 10; }
      this.grant(r);
      ups.push({ level: S.level, reward: r, unlocks: this.unlocksAt(S.level) });
    }
    if (S.level >= MAX_LEVEL) S.xp = Math.min(S.xp, xpNeed(MAX_LEVEL));
    return ups;
  },
  unlocksAt(L) {
    const u = [];
    for (const [m, l] of Object.entries(UNLOCKS.modes)) if (l === L) u.push(MODES[m].name + ' mode');
    for (const mp of MAPS) if (mp.lvl === L) u.push(mp.name + ' map');
    for (const [k, a] of Object.entries(ABILITIES)) if (a.unlock === L) u.push(a.name + ' ability');
    for (const [k, p] of Object.entries(PERKS)) if (p.unlock === L) u.push(p.name + ' perk');
    if (UNLOCKS.perkSlots.includes(L)) u.push('Perk slot');
    if (UNLOCKS.lab === L) u.push('Map Lab');
    if (UNLOCKS.daily === L) u.push('Daily challenge');
    return u;
  },
  canAscend() { return this.S.level >= MAX_LEVEL; },
  ascend() {
    const S = this.S; if (!this.canAscend()) return false;
    S.asc++; S.level = 1; S.xp = 0;
    this.grant({ gems: 50, skin: 's-ascend', title: 'ascended' });
    this.save(); return true;
  },
  modeUnlocked(m) { return this.S.asc > 0 || this.S.level >= (UNLOCKS.modes[m] || 1); },
  mapUnlocked(mp) { return this.S.asc > 0 || this.S.level >= mp.lvl; },
  // ----- saved rooms -----
  isSaved(code) { return this.S.pools.some(p => p.code === code) || this.S.myRooms.some(p => p.code === code); },
  saveRoom(code, name, on) {
    const S = this.S; S.pools = S.pools.filter(p => p.code !== code);
    if (on) S.pools.unshift({ code, name: String(name || '').slice(0, 22), at: Date.now() });
    S.pools = S.pools.slice(0, 20); this.save();
  },
  keepRoom(code, token, name) {
    if (typeof code !== 'string' || typeof token !== 'string' || !/^[0-9a-f]{16,64}$/.test(token)) return;
    const S = this.S; S.myRooms = S.myRooms.filter(p => p.code !== code);
    S.myRooms.unshift({ code, token, name: String(name || '').slice(0, 22), at: Date.now() });
    S.myRooms = S.myRooms.slice(0, 8); this.save();
  },
  forgetRoom(code) { const S = this.S; S.myRooms = S.myRooms.filter(p => p.code !== code); S.pools = S.pools.filter(p => p.code !== code); this.save(); },
  abilityUnlocked(id) { return this.S.asc > 0 || this.S.level >= ABILITIES[id].unlock; },
  perkUnlocked(id) { return this.S.asc > 0 || this.S.level >= PERKS[id].unlock; },

  // ----- capsules / shop / crafting -----
  lootPool(kind) {
    const S = this.S;
    if (kind === 'skin') return SKINS.filter(s => !s.earned);
    if (kind === 'trail') return TRAILS.filter(t => t.id !== 'none' && !t.sig);
    return DEATHFX.filter(t => t.id !== 'pop');
    void S;
  },
  ownedList(kind) { return this.S.owned[kind === 'skin' ? 'skins' : kind === 'trail' ? 'trails' : 'deaths']; },
  openCapsule(type) {
    const S = this.S;
    if (S.capsules[type] <= 0) return null;
    S.capsules[type]--; S.stats.capsules++;
    const rng = new RNG((Math.random() * 4294967296) >>> 0);
    const table = type === 'deluxe' ? { rare: 50, epic: 35, legendary: 12, mythic: 3 } : { common: 62, rare: 28, epic: 8.5, legendary: 1.4, mythic: 0.1 };
    let rarity = rng.weighted(Object.entries(table).map(([k, w]) => ({ k, w }))).k;
    if (type === 'basic') {
      if (RARITY_ORDER.indexOf(rarity) >= 2) S.pity = 0; else if (++S.pity >= 10) { rarity = 'epic'; S.pity = 0; }
    }
    const kind = rng.weighted([{ k: 'skin', w: 70 }, { k: 'trail', w: 18 }, { k: 'death', w: 12 }]).k;
    let pool = this.lootPool(kind).filter(i => i.rarity === rarity);
    let finalKind = kind;
    if (!pool.length) { pool = this.lootPool('skin').filter(i => i.rarity === rarity); finalKind = 'skin'; }
    const item = rng.pick(pool);
    const owned = this.ownedList(finalKind);
    const dupe = owned.includes(item.id);
    if (dupe) S.shards += RARITY[rarity].shards; else owned.push(item.id);
    this.save();
    return { kind: finalKind, item, rarity, dupe, shards: dupe ? RARITY[rarity].shards : 0 };
  },
  buyCapsule(type) {
    const S = this.S;
    if (type === 'basic') { if (S.coins < 300) return false; S.coins -= 300; }
    else { if (S.gems < 40) return false; S.gems -= 40; }
    S.capsules[type]++; this.save(); return true;
  },
  craft(kind, id) {
    const pool = this.lootPool(kind), item = pool.find(i => i.id === id);
    if (!item) return false;
    const cost = RARITY[item.rarity].craft, owned = this.ownedList(kind);
    if (owned.includes(id) || this.S.shards < cost) return false;
    this.S.shards -= cost; owned.push(id); this.save(); return true;
  },
  shopToday() {
    const S = this.S, today = dayKey();
    if (S.shop.day !== today) S.shop = { day: today, bought: [] };
    const rng = new RNG(hash32('shop' + today + S.id));
    const pick = (kind, n) => { const pool = this.lootPool(kind).filter(i => i.rarity !== 'common' || kind === 'skin'); rng.shuffle(pool); return pool.slice(0, n).map(item => ({ kind, item })); };
    const items = [...pick('skin', 3), ...pick('trail', 1), ...pick('death', 1)];
    for (const it of items) {
      const r = it.item.rarity;
      it.price = r === 'mythic' ? { gems: 90 } : { coins: { common: 250, rare: 600, epic: 1400, legendary: 3200 }[r] };
      it.owned = this.ownedList(it.kind).includes(it.item.id);
    }
    return items;
  },
  buyShop(it) {
    const S = this.S;
    if (it.owned || this.ownedList(it.kind).includes(it.item.id)) return false;
    if (it.price.gems) { if (S.gems < it.price.gems) return false; S.gems -= it.price.gems; }
    else { if (S.coins < it.price.coins) return false; S.coins -= it.price.coins; }
    this.ownedList(it.kind).push(it.item.id); S.shop.bought.push(it.item.id); this.save(); return true;
  },

  // ----- conquest -----
  nodeUnlocked(n) {
    const S = this.S;
    if (n.index === 0) return n.region === 0 || (S.conquest.stars[REGIONS[n.region - 1].id + '-' + (NODES_PER_REGION - 1)] || 0) > 0;
    return (S.conquest.stars[REGIONS[n.region].id + '-' + (n.index - 1)] || 0) > 0;
  },
  totalStars() { return Object.values(this.S.conquest.stars).reduce((a, b) => a + b, 0); },
  idleRate() { return this.totalStars() * 5; }, // coins per hour
  idlePending() {
    if (!this.clockOk) return 0;
    const hrs = clamp((Date.now() - this.S.conquest.collectedAt) / 3600000, 0, 12);
    return Math.floor(hrs * this.idleRate());
  },
  collectIdle() {
    const n = this.idlePending();
    this.S.conquest.collectedAt = Date.now();
    if (n > 0) this.grant({ coins: n });
    this.save();
    return n;
  },

  // ----- nemesis -----
  pickNemesis(rng) {
    const list = this.S.nemeses;
    if (!list.length || !rng.chance(0.4)) return null;
    return list.slice().sort((a, b) => b.rank - a.rank)[0];
  },
  recordDeath(killedBy) {
    if (!killedBy || !killedBy.isBot) return null;
    const S = this.S;
    let n = killedBy.nemesis ? S.nemeses.find(x => x.id === killedBy.nemesis) : null;
    const tiers = ['rookie', 'pro', 'elite', 'warlord'];
    if (n) {
      n.rank = Math.min(3, n.rank + 1); n.wins++;
      n.tier = tiers[Math.min(3, tiers.indexOf(n.tier) + 1)];
      this.save();
      return { nemesis: n, promoted: true };
    }
    if (Math.random() > 0.55) return null;
    n = { id: 'n' + Date.now().toString(36), name: killedBy.name, title: BOT_TITLES[Math.floor(Math.random() * BOT_TITLES.length)], color: killedBy.color, skin: killedBy.skin, tier: tiers[Math.min(3, Math.max(1, tiers.indexOf(killedBy.tier || 'pro') + 1))], rank: 1, wins: 1 };
    S.nemeses.push(n);
    if (S.nemeses.length > 5) { S.nemeses.sort((a, b) => b.rank - a.rank); S.nemeses.length = 5; }
    this.save();
    return { nemesis: n, promoted: false };
  },
  defeatNemesis(id) {
    const S = this.S, i = S.nemeses.findIndex(n => n.id === id);
    if (i < 0) return null;
    const n = S.nemeses[i];
    S.nemeses.splice(i, 1);
    S.stats.nemesisKills++;
    const r = { gems: 8 * n.rank, coins: 150 * n.rank };
    this.grant(r); this.save();
    return { nemesis: n, reward: r };
  },

  // ----- end of match -----
  // `m` is a summary from Game: everything is recomputed from simulation stats and capped
  // against the real wall-clock length of the match, so speeding up timers earns nothing extra.
  matchEnd(m) {
    const S = this.S, st = S.stats, rep = { xp: 0, coins: 0, gems: 0, levelUps: [], quests: [], achievements: [], seasonTiers: [], nemesis: null, conquest: null, unlocks: [] };
    const dur = Math.max(1, Math.min(m.duration, m.realDuration * 1.15 + 3));
    const kit = perkKit(S.eq.perks, false), mult = this.ascMult();
    const pct = clamp(m.pct, 0, 1);
    const players = Math.max(2, m.players);
    const placeBonus = m.won ? 120 : m.place <= 3 ? 70 - m.place * 15 : 0;
    let xp = 25 + pct * 100 * 4.5 + m.kills * 28 + Math.min(dur, 900) * 0.55 + placeBonus + m.combo * 4 + m.score / 400;
    let coins = 12 + pct * 100 * 2.2 + m.kills * 12 + placeBonus * 0.5 + m.score / 800;
    if (m.multiplayer) { xp *= 1.2; coins *= 1.1; }
    xp = Math.min(xp * kit.xp * mult, 40 + dur * 7);
    coins = Math.min(coins * kit.coins * mult, 30 + dur * 3.5);
    coins += Math.min((m.gold || 0) * 2 * mult, 20 + dur * 1.5); // gold rush nuggets
    if (S.flags.tampered) { xp *= 0.5; coins *= 0.5; }
    rep.xp = Math.round(xp); rep.coins = Math.round(coins); rep.gold = m.gold || 0;
    void players;
    // lifetime stats
    st.games++; st.time += dur; st.kills += m.kills; st.deaths += m.died ? 1 : 0; st.cells += m.cells; st.captures += m.captures;
    st.powerups += m.powerups; st.abilities += m.abilities;
    st.bestPct = Math.max(st.bestPct, pct); st.bestCombo = Math.max(st.bestCombo, m.combo); st.longestLife = Math.max(st.longestLife, m.life);
    if (m.won) { st.wins++; if (m.mode === 'duel') st.duelWins++; if (m.mode === 'royale') st.royaleWins++; }
    if (m.reason === 'domination' && m.won) st.dominations++;
    if (m.multiplayer) st.mp++;
    st.modes[m.mode] = (st.modes[m.mode] || 0) + 1;
    st.themes[m.theme] = (st.themes[m.theme] || 0) + 1;
    if (m.mapId) { const mm = S.maps[m.mapId] || (S.maps[m.mapId] = { plays: 0, best: 0 }); mm.plays++; mm.best = Math.max(mm.best, pct); }
    // nemesis
    if (m.nemesisDefeated) rep.nemesis = Object.assign({ defeated: true }, this.defeatNemesis(m.nemesisDefeated));
    else if (m.died && m.killedBy && !m.multiplayer) { const r = this.recordDeath(m.killedBy); if (r) rep.nemesis = r; }
    // conquest
    if (m.conquest) {
      const node = CQ[m.conquest];
      const stars = objectiveStars(node, m);
      const prev = S.conquest.stars[node.id] || 0;
      rep.conquest = { node, stars, prev, first: prev === 0 && stars > 0 };
      if (stars > prev) {
        S.conquest.stars[node.id] = stars;
        if (prev === 0) { const r = { coins: node.reward.coins, gems: node.reward.gems }; this.grant(r); rep.coins += r.coins; rep.gems += r.gems; }
        if (node.boss && prev === 0) { const R = REGIONS[node.region]; if (R.boss.reward) { this.grant({ skin: R.boss.reward }); rep.unlocks.push(SKIN[R.boss.reward].name + ' skin'); } }
      }
      st.conquestStars = this.totalStars();
    }
    // daily challenge
    if (m.daily) {
      const today = dayKey();
      if (S.daily.day !== today) S.daily = { day: today, best: 0, tries: 0 };
      S.daily.tries++;
      if (pct > S.daily.best) { rep.dailyBest = true; if (S.daily.best === 0) { rep.gems += 5; S.gems += 5; } S.daily.best = pct; }
    }
    // quests
    const val = { pct: pct * 100, kills: m.kills, captures: m.captures, games: 1, powerups: m.powerups, life: m.life, combo: m.combo, abilities: m.abilities, wins: m.won ? 1 : 0, cells: m.cells, ['mode:' + m.mode]: 1 };
    for (const list of ['list', 'weekly']) for (const q of S.quests[list]) {
      if (q.done) continue;
      const def = QUESTS.find(d => d.id === q.id); if (!def) continue;
      const v = val[def.key] || 0;
      q.prog = def.max ? Math.max(q.prog, v) : q.prog + v;
      if (q.prog >= q.n) { q.prog = q.n; q.done = true; rep.quests.push({ text: this.questText(q), weekly: list === 'weekly' }); }
    }
    // grant xp/coins/season
    S.coins += rep.coins - (rep.conquest && rep.conquest.first ? rep.conquest.node.reward.coins : 0);
    st.coinsEarned += rep.coins;
    rep.levelUps = this.addXp(rep.xp);
    rep.seasonTiers = this.addSeasonXp(Math.round(rep.xp * 0.7));
    // achievements
    for (const a of ACHIEVEMENTS) {
      if (S.ach[a.id] || !a.t(st)) continue;
      S.ach[a.id] = Date.now();
      this.grant({ gems: a.gems, title: a.title, skin: a.sig && a.sig.id, trail: a.sig && a.sig.trail });
      if (a.sig) rep.unlocks.push(`${a.sig.name} signature set: skin, ${TRAIL[a.sig.trail].name} trail and territory style`);
      rep.gems += a.gems;
      rep.achievements.push(a);
    }
    if (S.owned.skins.length >= 40 && !S.owned.titles.includes('collector')) S.owned.titles.push('collector');
    this.save();
    return rep;
  },
};
