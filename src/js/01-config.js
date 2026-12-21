// ---------- game constants & content tables (no DOM) ----------
const C = {
  TICK: 1 / 60,
  SPEED: 10.5,        // cells per second
  TURN: 5.6,          // radians per second at full grip
  HEAD_R: 0.62,       // head collision radius (cells)
  GRIP: 24,           // how fast velocity follows heading
  ICE_GRIP: 1.5,
  MUD: 0.58,
  BOOST: 1.75, BOOST_T: 1.0,
  SURGE: 1.4, FROST: 0.6, DASH: 1.9,
  SPAWN_R: 3.3,
  WALL_GLIDE: 0.5,    // minimum fraction of speed kept while sliding on a wall
  WALL_CUSHION: 0.8,
  MAP_SIZE: 200,      // base arena width in cells before the shape adjustment  // cells before the edge where the soft border starts easing you off it
  SELF_GRACE: 4,      // most recent own trail cells bots treat as safe
  TRAIL_W: 0.95,      // drawn trail width (cells)
  WIND: 5.5,          // jetstream push (cells/second)
  NET_HZ: 20,
  PROTOCOL: 5,
};
const MAX_LEVEL = 60;

const SOLID_WALL = 1, SOLID_HOLE = 2;
const FLOOR_ICE = 1, FLOOR_MUD = 2, FLOOR_BOOST = 3;

const MODES = {
  arena:   { id: 'arena', name: 'Arenas', blurb: 'Three live arenas that never stop. Drop into one, and own 100% to win it.', timer: 0, respawn: false, botRespawn: true, clearOnDeath: true, win: 0.999, persistent: true, players: 14, size: 1 },
  classic: { id: 'classic', name: 'Classic', blurb: 'One life. Grow until you own 90% of the map.', timer: 0, respawn: false, botRespawn: true, clearOnDeath: true, win: 0.9, players: 18, size: 1 },
  blitz:   { id: 'blitz', name: 'Blitz', blurb: '2:30 on the clock. Respawn on death. Most land wins.', timer: 150, respawn: true, botRespawn: true, clearOnDeath: true, players: 16, size: 0.9 },
  royale:  { id: 'royale', name: 'Royale', blurb: 'The storm closes in. No respawns. Be the last loop standing.', timer: 240, respawn: false, botRespawn: false, clearOnDeath: true, zone: true, players: 18, size: 1 },
  teams:   { id: 'teams', name: 'Teams', blurb: 'Two crews share their land. Cut the other side down.', timer: 180, respawn: true, botRespawn: true, clearOnDeath: false, teams: 2, players: 14, size: 1 },
  duel:    { id: 'duel', name: 'Duel', blurb: 'You against one rival on a small map. Two minutes.', timer: 120, respawn: false, botRespawn: false, clearOnDeath: true, players: 2, size: 0.5 },
};
const MODE_ORDER = ['arena', 'classic', 'blitz', 'royale', 'teams', 'duel'];
const TEAM_COLORS = ['#ff5a6e', '#3d8bff', '#3ddc97', '#ffc83d'];
const TEAM_NAMES = ['Crimson', 'Cobalt', 'Mint', 'Gold'];

const POWERUPS = {
  surge: { name: 'Surge', color: '#ffc83d', w: 5, desc: 'Move 40% faster for 4s' },
  aegis: { name: 'Aegis', color: '#7ad7ff', w: 4, desc: 'Your trail cannot be cut for 6s' },
  bomb:  { name: 'Paint bomb', color: '#ff5fa2', w: 4, desc: 'Claim a blob of land where you stand' },
  frost: { name: 'Frost', color: '#b6f0ff', w: 3, desc: 'Slow everyone near you for 3s' },
  star:  { name: 'Star', color: '#ffe066', w: 3, desc: 'Double rewards from captures for 10s' },
  zap:   { name: 'Zap', color: '#c08cff', w: 1.4, desc: 'Lightning cuts the nearest exposed trail' },
};
const ABILITIES = {
  dash:   { name: 'Dash', cd: 8, desc: 'Burst forward at nearly double speed.', unlock: 1 },
  shield: { name: 'Shield', cd: 15, desc: 'Your trail cannot be cut for 2.2s.', unlock: 6 },
  bomb:   { name: 'Splat', cd: 22, desc: 'Claim a small circle of land under you.', unlock: 14 },
  pulse:  { name: 'Pulse', cd: 18, desc: 'Slow every rival within 10 cells for 2s.', unlock: 22 },
};
// Passive perks. Gameplay perks are small on purpose; fair-play rooms switch them all off.
const PERKS = {
  nimble:   { name: 'Nimble', desc: 'Turn 7% faster.', unlock: 4, apply: k => { k.turn *= 1.07; } },
  homefield:{ name: 'Home field', desc: 'Move 6% faster inside your own land.', unlock: 8, apply: k => { k.speedIn *= 1.06; } },
  headstart:{ name: 'Head start', desc: 'Spawn with a larger patch of land.', unlock: 11, apply: k => { k.spawnR += 1.1; } },
  magnet:   { name: 'Magnet', desc: 'Grab power-ups from twice as far.', unlock: 16, apply: k => { k.magnet *= 2; } },
  quick:    { name: 'Quick charge', desc: 'Ability cooldown 15% shorter.', unlock: 20, apply: k => { k.cd *= 0.85; } },
  greedy:   { name: 'Greedy', desc: '+15% coins after every match.', unlock: 5, apply: k => { k.coins *= 1.15; } },
  scholar:  { name: 'Scholar', desc: '+15% XP after every match.', unlock: 9, apply: k => { k.xp *= 1.15; } },
  lucky:    { name: 'Lucky', desc: 'Power-ups last 25% longer.', unlock: 27, apply: k => { k.fxDur *= 1.25; } },
};
function perkKit(ids, fair) {
  const k = { turn: 1, speedIn: 1, spawnR: 0, magnet: 1, cd: 1, coins: 1, xp: 1, fxDur: 1 };
  if (!fair) for (const id of ids || []) if (PERKS[id]) PERKS[id].apply(k);
  return k;
}

// Bot tiers: all of them use the same physics as the player. Difficulty comes from
// reaction time, aim noise, risk tolerance and how greedy their loops are.
const BOT_TIERS = {
  rookie:  { name: 'Rookie',  react: 0.42, noise: 0.20, safety: 0.95, margin: 0.15, aggro: 0.55, depth: [5, 11],  width: [4, 10],  maxTrail: 70,  aware: 18, ability: 0.15, speed: 1.0,  blunder: 0.035 },
  pro:     { name: 'Pro',     react: 0.27, noise: 0.11, safety: 1.18, margin: 0.40, aggro: 0.85, depth: [6, 16],  width: [5, 14],  maxTrail: 110, aware: 26, ability: 0.45, speed: 1.0,  blunder: 0.012 },
  elite:   { name: 'Elite',   react: 0.17, noise: 0.06, safety: 1.40, margin: 0.55, aggro: 1.05, depth: [8, 22],  width: [6, 18],  maxTrail: 160, aware: 34, ability: 0.8,  speed: 1.0,  blunder: 0.004 },
  warlord: { name: 'Warlord', react: 0.12, noise: 0.04, safety: 1.50, margin: 0.65, aggro: 1.2,  depth: [10, 26], width: [8, 22],  maxTrail: 200, aware: 42, ability: 1.0,  speed: 1.04, blunder: 0.0 },
};
// Settings -> world.botCfg. Difficulty picks the tiers (see Game.tierWeights) and sharpens them;
// aggression decides how readily bots go for cuts and how many may chase one target at once.
const BOT_SKILL = {
  chill:  { react: 1.25, noise: 1.3, blunder: 1.6, aware: 0.85 },
  normal: { react: 1, noise: 1, blunder: 1, aware: 1 },
  spicy:  { react: 0.88, noise: 0.8, blunder: 0.6, aware: 1.1 },
  brutal: { react: 0.75, noise: 0.6, blunder: 0.25, aware: 1.2 },
};
const BOT_AGGRO = {
  calm:   { aggro: 0.7, hunters: 1 },
  normal: { aggro: 1, hunters: 2 },
  fierce: { aggro: 1.3, hunters: 3 },
};
function botConfig(st) {
  const a = BOT_SKILL[st.difficulty] || BOT_SKILL.normal, b = BOT_AGGRO[st.botAggro] || BOT_AGGRO.normal;
  return Object.assign({}, a, b);
}
const PERSONALITIES = {
  balanced: { depth: 1, safety: 1, aggro: 1, noise: 1 },
  greedy:   { depth: 1.4, safety: 0.86, aggro: 0.8, noise: 1 },
  hunter:   { depth: 0.85, safety: 1.05, aggro: 1.4, noise: 1 },
  turtle:   { depth: 0.7, safety: 1.25, aggro: 0.6, noise: 0.9 },
  chaotic:  { depth: 1.15, safety: 0.9, aggro: 1.15, noise: 1.7 },
};

const PALETTE = [
  '#ff5a6e', '#ffb02e', '#3ddc97', '#3d8bff', '#9b5de5', '#ff5fa2', '#00c2e0', '#f7d63c',
  '#ff7a2f', '#6bd66b', '#5b5ff5', '#e0479e', '#18c9a6', '#c26cff', '#ff8f6b', '#47b0ff',
];

const BOT_NAMES = [
  'Mochi', 'Brick', 'Pixel', 'Nova', 'Tofu', 'Ziggy', 'Comet', 'Waffle', 'Juno', 'Rook', 'Peaches', 'Bolt',
  'Scout', 'Echo', 'Fizz', 'Gravy', 'Hex', 'Indigo', 'Jinx', 'Kiwi', 'Lumen', 'Mango', 'Nacho', 'Orbit',
  'Pesto', 'Quill', 'Rumble', 'Sprout', 'Taco', 'Umbra', 'Vex', 'Wisp', 'Yeti', 'Zest', 'Banjo', 'Crumb',
  'Dingo', 'Ember', 'Frodo', 'Gumbo', 'Hopper', 'Inky', 'Jelly', 'Kazoo', 'Loopy', 'Marble', 'Noodle', 'Otter',
  'Pickle', 'Quasar', 'Radish', 'Sushi', 'Turbo', 'Uno', 'Velcro', 'Wombat', 'Xeno', 'Yoyo', 'Zippy', 'Acorn',
  'Biscuit', 'Cactus', 'Dumpling', 'Eclair', 'Fable', 'Goose', 'Hazel', 'Iggy', 'Jasper', 'Koi', 'Lemon', 'Muffin',
];
const BOT_TITLES = ['the Bold', 'the Sly', 'Quickhands', 'the Landlord', 'Loopmaster', 'the Patient', 'Snipper', 'the Greedy', 'Wildcard', 'Stonewall'];
