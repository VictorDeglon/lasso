// ---------- cosmetics catalog + procedural drawing ----------
const RARITY = {
  common:    { name: 'Common',    color: '#a9b0c9', shards: 10, craft: 60 },
  rare:      { name: 'Rare',      color: '#47b0ff', shards: 25, craft: 150 },
  epic:      { name: 'Epic',      color: '#c26cff', shards: 60, craft: 380 },
  legendary: { name: 'Legendary', color: '#ffc83d', shards: 150, craft: 950 },
  mythic:    { name: 'Mythic',    color: '#ff5fa2', shards: 400, craft: 2400 },
};
const RARITY_ORDER = ['common', 'rare', 'epic', 'legendary', 'mythic'];
const COLOR_NAMES = ['Coral', 'Amber', 'Mint', 'Azure', 'Violet', 'Bubblegum', 'Lagoon', 'Lemon', 'Tangerine', 'Clover', 'Indigo', 'Magenta', 'Jade', 'Orchid', 'Salmon', 'Sky'];

// Signature sets: achievement-only skins, each with its own trail and its own territory style.
// Only real players wear them: bots never pick them, and an online host accepts one only from a verified save.
const SIGNATURES = [
  { id: 'x-comet', name: 'Comet', rarity: 'legendary', pat: 'comet', a: '#1b2366', b: '#ffb347', land: '#3a4bd6', trail: 't-comet', turf: 'starfield', ach: 'combo-8' },
  { id: 'x-crown', name: 'Sovereign', rarity: 'mythic', pat: 'sovereign', a: '#5a2a9c', b: '#ffcf4a', land: '#7b3fd1', trail: 't-regal', turf: 'damask', ach: 'domination' },
  { id: 'x-glitch', name: 'Glitch', rarity: 'legendary', pat: 'glitch', a: '#16122e', b: '#2be0ff', land: '#2f3a8f', trail: 't-glitch', turf: 'scanlines', ach: 'cut-100' },
  { id: 'x-tide', name: 'Riptide', rarity: 'legendary', pat: 'riptide', a: '#0fa3c9', b: '#e9fbff', land: '#0fa3c9', trail: 't-tide', turf: 'waves', ach: 'pct-50' },
  { id: 'x-inferno', name: 'Inferno', rarity: 'legendary', pat: 'inferno', a: '#a3180f', b: '#ffb12b', land: '#d8361a', trail: 't-inferno', turf: 'cracks', ach: 'life-300' },
  { id: 'x-phantom', name: 'Phantom', rarity: 'mythic', pat: 'phantom', a: '#120c1f', b: '#b18cff', land: '#4a3380', trail: 't-phantom', turf: 'mist', ach: 'nem-3' },
  { id: 'x-gear', name: 'Clockwork', rarity: 'legendary', pat: 'clockwork', a: '#c08a3e', b: '#6b4320', land: '#b07a32', trail: 't-cogs', turf: 'gears', ach: 'games-200' },
  { id: 'x-aurora', name: 'Aurora', rarity: 'mythic', pat: 'aurora', a: '#0c1a3a', b: '#58ffb0', land: '#1b8f86', trail: 't-aurora', turf: 'aurora', ach: 'stars-30' },
  { id: 'x-ronin', name: 'Ronin', rarity: 'legendary', pat: 'ronin', a: '#f4efe4', b: '#e0262b', land: '#d83a3a', trail: 't-blade', turf: 'brush', ach: 'duel-5' },
  { id: 'x-party', name: 'Party Animal', rarity: 'legendary', pat: 'party', a: '#ff5fa2', b: '#ffe14d', land: '#ff5fa2', trail: 't-confetti', turf: 'confetti', ach: 'mp-25' },
];
for (const x of SIGNATURES) x.how = 'Signature set: earn the matching achievement';

const SKINS = (() => {
  const list = [];
  PALETTE.forEach((c, i) => list.push({ id: 'c-' + i, name: COLOR_NAMES[i], rarity: 'common', pat: 'solid', a: c, b: shade(c, -0.25) }));
  const pairs = [[0, 7], [3, 7], [4, 5], [2, 3], [1, 11], [6, 9], [8, 3], [12, 13], [10, 1], [5, 6], [9, 14], [15, 0]];
  const rarePats = ['stripes', 'dots', 'checker', 'split'];
  const rareNames = { stripes: ['Candy Cane', 'Sailor', 'Bumblebee', 'Racer', 'Mint Julep', 'Circus'], dots: ['Freckles', 'Polka', 'Bubbles', 'Ladybug', 'Fizzy', 'Confetti'], checker: ['Picnic', 'Finish Line', 'Gingham', 'Arcade', 'Tartan', 'Mosaic'], split: ['Yin', 'Duet', 'Two Face', 'Eclipse', 'Twilight', 'Half Moon'] };
  pairs.forEach(([x, y], i) => {
    const pat = rarePats[i % 4];
    list.push({ id: 'r-' + i, name: rareNames[pat][Math.floor(i / 4) % 6], rarity: 'rare', pat, a: PALETTE[x], b: PALETTE[y] });
  });
  const epics = [
    ['swirl', 'Whirlpool', '#3d8bff', '#7ad7ff'], ['swirl', 'Lollipop', '#ff5fa2', '#fff2f8'], ['zigzag', 'Thunder', '#f7d63c', '#5b5ff5'],
    ['zigzag', 'Aztec', '#ff7a2f', '#18c9a6'], ['hearts', 'Crush', '#ff5a6e', '#ffd6de'], ['hearts', 'Valentine', '#e0479e', '#ffe0f0'],
    ['star', 'Sheriff', '#ffb02e', '#fff3c4'], ['star', 'Patriot', '#3d8bff', '#ffffff'], ['camo', 'Jungle Camo', '#4b7a43', '#9bc47a'],
    ['camo', 'Arctic Camo', '#b8d4e8', '#ffffff'], ['ring', 'Target', '#ff5a6e', '#ffffff'], ['ring', 'Ripple', '#18c9a6', '#d6fff6'],
  ];
  epics.forEach(([pat, name, a, b], i) => list.push({ id: 'e-' + i, name, rarity: 'epic', pat, a, b }));
  const legs = [
    ['galaxy', 'Galaxy', '#241a5c', '#c26cff'], ['rainbow', 'Spectrum', '#ff5a6e', '#ffc83d'], ['plasma', 'Plasma', '#5b5ff5', '#ff5fa2'],
    ['lava', 'Molten', '#ff7a2f', '#3e1308'], ['gold', 'Midas', '#ffc83d', '#a66a00'], ['ocean', 'Tidal', '#00c2e0', '#04385a'],
  ];
  legs.forEach(([pat, name, a, b], i) => list.push({ id: 'l-' + i, name, rarity: 'legendary', pat, a, b }));
  const myth = [['prism', 'Prism', '#ffffff', '#ff5fa2'], ['void', 'Void Walker', '#05050c', '#7ad7ff'], ['solar', 'Supernova', '#fff3c4', '#ff5a6e']];
  myth.forEach(([pat, name, a, b], i) => list.push({ id: 'm-' + i, name, rarity: 'mythic', pat, a, b }));
  // earned-only skins (conquest bosses, season track, achievements)
  const special = [
    ['s-frost', 'Glacier Queen', 'epic', 'ring', '#7ad7ff', '#ffffff', 'Beat the Glacier boss in Conquest'],
    ['s-magma', 'Forge Lord', 'legendary', 'lava', '#ff5a1f', '#2a0a04', 'Beat the Magma boss in Conquest'],
    ['s-jungle', 'Canopy King', 'epic', 'camo', '#2f7a3a', '#a8e07a', 'Beat the Jungle boss in Conquest'],
    ['s-cosmos', 'Star Eater', 'legendary', 'galaxy', '#0b0b2a', '#7ad7ff', 'Beat the Cosmos boss in Conquest'],
    ['s-synth', 'Neon Tyrant', 'mythic', 'plasma', '#ff2fd0', '#2be0ff', 'Beat the final boss in Conquest'],
    ['s-season-a', 'Season Crest', 'legendary', 'star', '#ffc83d', '#5b5ff5', 'Season track tier 20'],
    ['s-season-b', 'Season Crown', 'mythic', 'prism', '#ffe8a3', '#c26cff', 'Season track tier 40'],
    ['s-ascend', 'Ascendant', 'mythic', 'solar', '#ffffff', '#ffc83d', 'Ascend once'],
  ];
  special.forEach(([id, name, rarity, pat, a, b, how]) => list.push({ id, name, rarity, pat, a, b, earned: how }));
  for (const x of SIGNATURES) list.push({ id: x.id, name: x.name, rarity: x.rarity, pat: x.pat, a: x.a, b: x.b, land: x.land, earned: x.how, sig: x });
  return list;
})();
const SKIN = Object.fromEntries(SKINS.map(s => [s.id, s]));

const TRAILS = [
  { id: 'none', name: 'Clean line', rarity: 'common' },
  { id: 'sparkle', name: 'Sparkle', rarity: 'rare' },
  { id: 'bubbles', name: 'Bubbles', rarity: 'rare' },
  { id: 'pixels', name: '8-bit', rarity: 'rare' },
  { id: 'embers', name: 'Embers', rarity: 'epic' },
  { id: 'hearts', name: 'Lovestruck', rarity: 'epic' },
  { id: 'notes', name: 'Melody', rarity: 'epic' },
  { id: 'petals', name: 'Petals', rarity: 'epic' },
  { id: 'zap', name: 'Live wire', rarity: 'legendary' },
  { id: 'stars', name: 'Stardust', rarity: 'legendary' },
  { id: 'rainbow', name: 'Rainbow road', rarity: 'mythic' },
  // signature trails: come with their skin, never sold or dropped
  { id: 't-comet', name: 'Comet tail', rarity: 'legendary', sig: 'x-comet', line: { color: '#ffd27a', glow: '#ff8a2b' } },
  { id: 't-regal', name: 'Royal procession', rarity: 'mythic', sig: 'x-crown', line: { color: '#ffd84d', edge: '#7a4a00' } },
  { id: 't-glitch', name: 'Corrupted', rarity: 'legendary', sig: 'x-glitch', line: { color: '#ffffff', split: ['#ff2f6d', '#2be0ff'] } },
  { id: 't-tide', name: 'Undertow', rarity: 'legendary', sig: 'x-tide', line: { color: '#e9fbff', glow: '#3fd0ff', dash: [1.1, 0.5] } },
  { id: 't-inferno', name: 'Wildfire', rarity: 'legendary', sig: 'x-inferno', line: { color: '#ffb12b', glow: '#ff3b1f' } },
  { id: 't-phantom', name: 'Ectoplasm', rarity: 'mythic', sig: 'x-phantom', line: { color: '#d9c7ff', glow: '#7a4dff', ghost: true } },
  { id: 't-cogs', name: 'Gearworks', rarity: 'legendary', sig: 'x-gear', line: { color: '#e8c27a', edge: '#5a3714', dash: [0.35, 0.25] } },
  { id: 't-aurora', name: 'Northern lights', rarity: 'mythic', sig: 'x-aurora', line: { hue: true, glow: '#58ffb0' } },
  { id: 't-blade', name: 'Ink slash', rarity: 'legendary', sig: 'x-ronin', line: { color: '#20123a', edge: '#e0262b' } },
  { id: 't-confetti', name: 'Parade', rarity: 'legendary', sig: 'x-party', line: { color: '#ffe14d', dash: [0.6, 0.35], dash2: '#2be0ff' } },
];
const TRAIL = Object.fromEntries(TRAILS.map(t => [t.id, t]));
const DEATHFX = [
  { id: 'pop', name: 'Pop', rarity: 'common' },
  { id: 'confetti', name: 'Confetti', rarity: 'rare' },
  { id: 'shatter', name: 'Shatter', rarity: 'epic' },
  { id: 'vortex', name: 'Vortex', rarity: 'legendary' },
  { id: 'fireworks', name: 'Fireworks', rarity: 'mythic' },
];
const DEATH = Object.fromEntries(DEATHFX.map(t => [t.id, t]));
const TITLES = [
  { id: 'rookie', name: 'Fresh Loop', how: 'Starting title' },
  { id: 'cutter', name: 'Line Cutter', how: 'Cut 25 trails' },
  { id: 'baron', name: 'Land Baron', how: 'Own 25% of a map' },
  { id: 'emperor', name: 'Emperor', how: 'Own 50% of a map' },
  { id: 'deity', name: 'Cartographer God', how: 'Win by domination' },
  { id: 'survivor', name: 'Unkillable', how: 'Survive 5 minutes in one life' },
  { id: 'slayer', name: 'Nemesis Slayer', how: 'Defeat 3 nemeses' },
  { id: 'combo', name: 'Combo Fiend', how: 'Hit a x8 capture combo' },
  { id: 'royal', name: 'Last Loop Standing', how: 'Win a Royale' },
  { id: 'duelist', name: 'Duelist', how: 'Win 5 Duels' },
  { id: 'conqueror', name: 'Conqueror', how: 'Clear the whole Conquest map' },
  { id: 'ascended', name: 'Ascended', how: 'Ascend once' },
  { id: 'tycoon', name: 'Tycoon', how: 'Earn 50,000 coins in total' },
  { id: 'collector', name: 'Collector', how: 'Own 40 skins' },
];
const TITLE = Object.fromEntries(TITLES.map(t => [t.id, t]));

// ----- procedural skin drawing -----
