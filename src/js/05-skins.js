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
const SkinArt = {
  cache: new Map(),
  animated: new Set(['rainbow', 'plasma', 'prism', 'galaxy', 'void', 'solar', 'lava', 'ocean', 'comet', 'sovereign', 'glitch', 'riptide', 'inferno', 'phantom', 'clockwork', 'aurora', 'party']),
  // Draws a skin pattern filling a w×h box at (0,0). `t` animates the living ones.
  paint(g, s, w, h, t = 0) {
    const a = s.a, b = s.b, m = Math.max(w, h);
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    switch (s.pat) {
      case 'stripes': g.fillStyle = b; for (let x = -h; x < w + h; x += m * 0.32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + m * 0.14, 0); g.lineTo(x + m * 0.14 + h, h); g.lineTo(x + h, h); g.fill(); } break;
      case 'dots': g.fillStyle = b; for (let y = 0; y < h + m * 0.2; y += m * 0.26) for (let x = (y / (m * 0.26)) % 2 ? m * 0.13 : 0; x < w + m * 0.2; x += m * 0.26) { g.beginPath(); g.arc(x, y, m * 0.075, 0, TAU); g.fill(); } break;
      case 'checker': g.fillStyle = b; { const c = m * 0.25; for (let y = 0; y < h; y += c) for (let x = 0; x < w; x += c) if (((x / c) + (y / c)) % 2 === 0) g.fillRect(x, y, c, c); } break;
      case 'split': g.fillStyle = b; g.beginPath(); g.moveTo(0, h); g.lineTo(w, 0); g.lineTo(w, h); g.fill(); break;
      case 'swirl': g.strokeStyle = b; g.lineWidth = m * 0.09; g.beginPath(); for (let k = 0; k < 120; k++) { const r = k / 120 * m * 0.62, an = k * 0.21; g.lineTo(w / 2 + Math.cos(an) * r, h / 2 + Math.sin(an) * r); } g.stroke(); break;
      case 'zigzag': g.strokeStyle = b; g.lineWidth = m * 0.1; for (let y = m * 0.15; y < h + m * 0.2; y += m * 0.3) { g.beginPath(); for (let x = 0; x <= w + 1; x += m * 0.15) g.lineTo(x, y + ((x / (m * 0.15)) % 2 ? m * 0.09 : -m * 0.09)); g.stroke(); } break;
      case 'hearts': g.fillStyle = b; for (let y = m * 0.18; y < h + m * 0.2; y += m * 0.34) for (let x = (Math.round(y / (m * 0.34)) % 2) ? m * 0.34 : m * 0.17; x < w + m * 0.2; x += m * 0.34) SkinArt.heart(g, x, y, m * 0.12); break;
      case 'star': g.fillStyle = b; SkinArt.star(g, w / 2, h / 2, m * 0.36, m * 0.15, 5); break;
      case 'camo': { const r = new RNG(hash32(s.id)); g.fillStyle = b; for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(r.next() * w, r.next() * h, m * r.range(0.1, 0.2), m * r.range(0.06, 0.13), r.next() * 3, 0, TAU); g.fill(); } g.fillStyle = shade(a, -0.3); for (let k = 0; k < 5; k++) { g.beginPath(); g.ellipse(r.next() * w, r.next() * h, m * r.range(0.07, 0.14), m * r.range(0.05, 0.1), r.next() * 3, 0, TAU); g.fill(); } break; }
      case 'ring': g.strokeStyle = b; g.lineWidth = m * 0.09; for (let r = m * 0.12; r < m * 0.7; r += m * 0.2) { g.beginPath(); g.arc(w / 2, h / 2, r, 0, TAU); g.stroke(); } break;
      case 'galaxy': case 'void': {
        const gr = g.createRadialGradient(w * 0.5, h * 0.5, 0, w * 0.5, h * 0.5, m * 0.7);
        gr.addColorStop(0, s.pat === 'void' ? '#1a1a3a' : b); gr.addColorStop(0.5, rgba(a, 0.9)); gr.addColorStop(1, a);
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const r = new RNG(hash32(s.id)); g.fillStyle = '#fff';
        for (let k = 0; k < 18; k++) { const x = r.next() * w, y = r.next() * h, tw = 0.5 + 0.5 * Math.sin(t * 3 + k); g.globalAlpha = 0.35 + 0.65 * tw; g.fillRect(x, y, m * 0.035, m * 0.035); }
        g.globalAlpha = 1; break;
      }
      case 'rainbow': case 'prism': {
        const gr = g.createLinearGradient(0, 0, w, h);
        for (let k = 0; k <= 6; k++) gr.addColorStop(k / 6, hslHex(t * 80 + k * 60, s.pat === 'prism' ? 85 : 90, s.pat === 'prism' ? 74 : 62));
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        if (s.pat === 'prism') { g.fillStyle = 'rgba(255,255,255,0.55)'; SkinArt.star(g, w * (0.3 + 0.4 * ((t * 0.4) % 1)), h * 0.3, m * 0.1, m * 0.03, 4); }
        break;
      }
      case 'plasma': {
        const img = g.createLinearGradient(0, 0, w, 0);
        img.addColorStop(0, a); img.addColorStop(0.5 + 0.3 * Math.sin(t * 2), b); img.addColorStop(1, a);
        g.fillStyle = img; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = m * 0.05;
        for (let k = 0; k < 3; k++) { g.beginPath(); for (let x = 0; x <= w; x += m * 0.08) g.lineTo(x, h * (0.3 + k * 0.2) + Math.sin(x / m * 9 + t * 4 + k) * m * 0.06); g.stroke(); }
        break;
      }
      case 'lava': case 'ocean': {
        g.fillStyle = b; g.fillRect(0, 0, w, h);
        const r = new RNG(hash32(s.id));
        for (let k = 0; k < 7; k++) { const x = r.next() * w, y = (r.next() * h + t * m * 0.1 * (s.pat === 'lava' ? -1 : 1) * (1 + k % 3)) % h; g.fillStyle = k % 2 ? a : shade(a, 0.25); g.beginPath(); g.arc(x, (y + h) % h, m * r.range(0.1, 0.22), 0, TAU); g.fill(); }
        break;
      }
      case 'gold': { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#fff3c4'); gr.addColorStop(0.35, a); gr.addColorStop(0.7, b); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h); break; }
      case 'solar': { const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, m * 0.7); gr.addColorStop(0, '#ffffff'); gr.addColorStop(0.35, a); gr.addColorStop(0.75, b); gr.addColorStop(1, shade(b, -0.4)); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = m * 0.04; for (let k = 0; k < 8; k++) { const an = k / 8 * TAU + t; g.beginPath(); g.moveTo(w / 2 + Math.cos(an) * m * 0.2, h / 2 + Math.sin(an) * m * 0.2); g.lineTo(w / 2 + Math.cos(an) * m * 0.5, h / 2 + Math.sin(an) * m * 0.5); g.stroke(); } break; }
      case 'comet': {
        const gr = g.createRadialGradient(w * 0.7, h * 0.3, 0, w / 2, h / 2, m * 0.75); gr.addColorStop(0, '#3c47b8'); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        const r = new RNG(7); g.fillStyle = '#fff'; for (let k = 0; k < 9; k++) { const tw = 0.5 + 0.5 * Math.sin(t * 5 + k); g.globalAlpha = tw; g.fillRect(r.next() * w, r.next() * h, m * 0.025, m * 0.025); } g.globalAlpha = 1;
        const cx = w * 0.62, cy = h * 0.38, tl = g.createLinearGradient(cx, cy, w * 0.05, h * 0.95); tl.addColorStop(0, '#fff3c4'); tl.addColorStop(0.3, b); tl.addColorStop(1, 'rgba(255,90,40,0)');
        g.fillStyle = tl; g.beginPath(); g.moveTo(cx - m * 0.1, cy - m * 0.06); g.lineTo(w * 0.02, h * 0.92); g.lineTo(cx + m * 0.06, cy + m * 0.1); g.fill();
        g.fillStyle = '#fffbe8'; g.beginPath(); g.arc(cx, cy, m * (0.1 + 0.015 * Math.sin(t * 9)), 0, TAU); g.fill(); break;
      }
      case 'sovereign': {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, shade(a, 0.2)); gr.addColorStop(1, shade(a, -0.3)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = b; g.fillRect(0, h * 0.7, w, h * 0.08); g.fillStyle = shade(b, -0.25); g.fillRect(0, h * 0.78, w, h * 0.03);
        g.beginPath(); const cx = w / 2, cy = h * 0.42, s2 = m * 0.26; g.moveTo(cx - s2, cy + s2 * 0.5); g.lineTo(cx - s2, cy - s2 * 0.35); g.lineTo(cx - s2 * 0.5, cy + s2 * 0.05); g.lineTo(cx, cy - s2 * 0.6); g.lineTo(cx + s2 * 0.5, cy + s2 * 0.05); g.lineTo(cx + s2, cy - s2 * 0.35); g.lineTo(cx + s2, cy + s2 * 0.5); g.closePath(); g.fillStyle = b; g.fill();
        g.fillStyle = '#ff5fa2'; g.beginPath(); g.arc(cx, cy + s2 * 0.15, s2 * 0.14, 0, TAU); g.fill();
        g.fillStyle = 'rgba(255,255,255,' + (0.4 + 0.4 * Math.sin(t * 4)) + ')'; SkinArt.star(g, cx + s2 * 0.75, cy - s2 * 0.5, m * 0.05, m * 0.018, 4); break;
      }
      case 'glitch': {
        g.fillStyle = a; g.fillRect(0, 0, w, h);
        const r = new RNG(Math.floor(t * 8) + 3);
        for (let k = 0; k < 7; k++) { const y = r.next() * h, hh = m * r.range(0.04, 0.13), off = (r.next() - 0.5) * m * 0.2; g.fillStyle = ['#ff2f6d', '#2be0ff', '#ffffff', b][k % 4]; g.globalAlpha = 0.85; g.fillRect(off + r.next() * w * 0.4, y, w * r.range(0.25, 0.7), hh); }
        g.globalAlpha = 0.25; g.fillStyle = '#000'; for (let y = 0; y < h; y += m * 0.08) g.fillRect(0, y, w, m * 0.03); g.globalAlpha = 1; break;
      }
      case 'riptide': {
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7fe6ff'); gr.addColorStop(1, shade(a, -0.35)); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.strokeStyle = b; g.lineWidth = m * 0.07; g.lineCap = 'round';
        for (let k = 0; k < 3; k++) { const y0 = h * (0.3 + k * 0.22); g.beginPath(); for (let x = -m * 0.1; x <= w + m * 0.1; x += m * 0.05) g.lineTo(x, y0 + Math.sin(x / m * 9 + t * 3 + k) * m * 0.05); g.stroke(); } break;
      }
      case 'inferno': {
        const gr = g.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, '#ffd34d'); gr.addColorStop(0.45, '#ff5a1f'); gr.addColorStop(1, a); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,240,180,0.7)';
        for (let k = 0; k < 5; k++) { const x = w * (0.12 + k * 0.19), fh = h * (0.35 + 0.12 * Math.sin(t * 7 + k * 2)); g.beginPath(); g.moveTo(x - m * 0.08, h); g.quadraticCurveTo(x - m * 0.06, h - fh * 0.6, x, h - fh); g.quadraticCurveTo(x + m * 0.06, h - fh * 0.6, x + m * 0.08, h); g.fill(); } break;
      }
      case 'phantom': {
        g.fillStyle = a; g.fillRect(0, 0, w, h);
        for (let k = 0; k < 3; k++) { const an = t * 1.3 + k * 2.1, gr = g.createRadialGradient(w / 2 + Math.cos(an) * m * 0.22, h / 2 + Math.sin(an) * m * 0.22, 0, w / 2 + Math.cos(an) * m * 0.22, h / 2 + Math.sin(an) * m * 0.22, m * 0.4); gr.addColorStop(0, rgba(b, 0.75)); gr.addColorStop(1, rgba(b, 0)); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
        break;
      }
      case 'clockwork': {
        const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#f0cf86'); gr.addColorStop(0.5, a); gr.addColorStop(1, b); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        SkinArt.gear(g, w * 0.5, h * 0.55, m * 0.3, 10, t * 0.8, rgba(b, 0.75)); SkinArt.gear(g, w * 0.12, h * 0.15, m * 0.2, 8, -t, rgba('#fff3c4', 0.55)); break;
      }
      case 'aurora': {
        g.fillStyle = a; g.fillRect(0, 0, w, h);
        for (let k = 0; k < 3; k++) { g.strokeStyle = hslHex(140 + k * 60 + Math.sin(t) * 30, 90, 65); g.globalAlpha = 0.7; g.lineWidth = m * 0.14; g.beginPath(); for (let x = 0; x <= w; x += m * 0.05) g.lineTo(x, h * (0.25 + k * 0.2) + Math.sin(x / m * 6 + t * 2 + k) * m * 0.08); g.stroke(); }
        g.globalAlpha = 1; break;
      }
      case 'ronin': {
        g.fillStyle = a; g.fillRect(0, 0, w, h);
        g.fillStyle = b; g.beginPath(); g.arc(w * 0.62, h * 0.4, m * 0.24, 0, TAU); g.fill();
        g.strokeStyle = '#20123a'; g.lineCap = 'round'; g.lineWidth = m * 0.11; g.beginPath(); g.moveTo(w * 0.05, h * 0.85); g.quadraticCurveTo(w * 0.5, h * 0.55, w * 0.98, h * 0.7); g.stroke();
        g.lineWidth = m * 0.04; g.beginPath(); g.moveTo(w * 0.15, h * 0.95); g.lineTo(w * 0.9, h * 0.85); g.stroke(); break;
      }
      case 'party': {
        g.fillStyle = a; g.fillRect(0, 0, w, h);
        const r = new RNG(11); const cols = ['#ffe14d', '#2be0ff', '#3ddc97', '#ffffff', '#5b5ff5'];
        for (let k = 0; k < 16; k++) { g.save(); g.translate(r.next() * w, (r.next() * h + t * m * 0.15 * (1 + k % 3)) % h); g.rotate(r.next() * 6 + t * (k % 2 ? 2 : -2)); g.fillStyle = cols[k % 5]; g.fillRect(-m * 0.04, -m * 0.02, m * 0.08, m * 0.04); g.restore(); }
        break;
      }
      default: break;
    }
  },
  gear(g, x, y, r, teeth, rot, color) {
    g.fillStyle = color; g.beginPath();
    for (let k = 0; k < teeth * 2; k++) { const a0 = rot + k / (teeth * 2) * TAU, rr = k % 2 ? r * 0.78 : r; g.lineTo(x + Math.cos(a0) * rr, y + Math.sin(a0) * rr); g.lineTo(x + Math.cos(a0 + TAU / (teeth * 2)) * rr, y + Math.sin(a0 + TAU / (teeth * 2)) * rr); }
    g.closePath(); g.moveTo(x + r * 0.32, y); g.arc(x, y, r * 0.32, 0, TAU, true); g.fill('evenodd');
  },
  // Signature territory styles: a 48px tile drawn over the faction colour, plus how it drifts (cells/second).
  TURF: {
    starfield: { drift: [0.25, 0.08], paint(g, s) { const r = new RNG(5); g.fillStyle = '#ffffff'; for (let k = 0; k < 14; k++) { g.globalAlpha = r.range(0.3, 0.9); const x = r.next() * 48, y = r.next() * 48; if (k % 4) g.fillRect(x, y, 1.6, 1.6); else SkinArt.star(g, x, y, 3, 1.1, 4); } } },
    damask: { drift: [0, 0], paint(g, s) { g.strokeStyle = s.b; g.globalAlpha = 0.5; g.lineWidth = 1.6; g.beginPath(); g.moveTo(24, 2); g.lineTo(46, 24); g.lineTo(24, 46); g.lineTo(2, 24); g.closePath(); g.stroke(); g.fillStyle = s.b; g.beginPath(); g.arc(24, 24, 3.2, 0, TAU); g.fill(); for (const [x, y] of [[0, 0], [48, 0], [0, 48], [48, 48]]) { g.beginPath(); g.arc(x, y, 2.4, 0, TAU); g.fill(); } } },
    scanlines: { drift: [0, 0.6], paint(g, s) { g.fillStyle = '#000'; g.globalAlpha = 0.18; for (let y = 0; y < 48; y += 4) g.fillRect(0, y, 48, 1.5); g.globalAlpha = 0.5; g.fillStyle = '#ff2f6d'; g.fillRect(6, 14, 14, 3); g.fillStyle = '#2be0ff'; g.fillRect(26, 33, 16, 3); } },
    waves: { drift: [0.7, 0], paint(g, s) { g.strokeStyle = s.b; g.globalAlpha = 0.45; g.lineWidth = 2.2; for (let y = 8; y < 48; y += 16) { g.beginPath(); for (let x = 0; x <= 48; x += 2) g.lineTo(x, y + Math.sin(x / 48 * TAU) * 3.5); g.stroke(); } } },
    cracks: { drift: [0, 0], pulse: true, paint(g, s) { g.strokeStyle = '#ffd34d'; g.globalAlpha = 0.6; g.lineWidth = 1.5; g.beginPath(); g.moveTo(0, 10); g.lineTo(14, 18); g.lineTo(20, 34); g.lineTo(34, 40); g.lineTo(48, 38); g.moveTo(14, 18); g.lineTo(30, 12); g.lineTo(48, 14); g.moveTo(20, 34); g.lineTo(12, 48); g.moveTo(30, 12); g.lineTo(34, 0); g.stroke(); } },
    mist: { drift: [-0.3, -0.2], paint(g, s) { for (const [x, y, r] of [[10, 12, 10], [34, 30, 13], [40, 6, 7], [12, 40, 8]]) { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, rgba(s.b, 0.4)); gr.addColorStop(1, rgba(s.b, 0)); g.fillStyle = gr; g.fillRect(0, 0, 48, 48); } } },
    gears: { drift: [0, 0], paint(g, s) { SkinArt.gear(g, 14, 14, 10, 8, 0.2, rgba(s.b, 0.35)); SkinArt.gear(g, 36, 36, 8, 7, 0.5, rgba('#fff3c4', 0.3)); } },
    aurora: { drift: [0.4, 0.2], paint(g, s) { for (let k = 0; k < 2; k++) { g.strokeStyle = hslHex(150 + k * 120, 90, 70); g.globalAlpha = 0.3; g.lineWidth = 7; g.beginPath(); for (let x = 0; x <= 48; x += 2) g.lineTo(x, 12 + k * 24 + Math.sin(x / 48 * TAU + k) * 4); g.stroke(); } } },
    brush: { drift: [0, 0], paint(g, s) { g.strokeStyle = '#20123a'; g.globalAlpha = 0.22; g.lineCap = 'round'; g.lineWidth = 4; g.beginPath(); g.moveTo(4, 30); g.quadraticCurveTo(22, 18, 44, 24); g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(8, 40); g.lineTo(30, 36); g.stroke(); g.globalAlpha = 0.25; g.fillStyle = '#fff'; g.beginPath(); g.arc(36, 10, 4, 0, TAU); g.fill(); } },
    confetti: { drift: [0.15, 0.45], paint(g, s) { const r = new RNG(9), cols = ['#ffe14d', '#2be0ff', '#3ddc97', '#ffffff', '#5b5ff5']; g.globalAlpha = 0.6; for (let k = 0; k < 9; k++) { g.save(); g.translate(r.next() * 48, r.next() * 48); g.rotate(r.next() * 6); g.fillStyle = cols[k % 5]; g.fillRect(-3, -1.5, 6, 3); g.restore(); } } },
  },
  heart(g, x, y, r) { g.beginPath(); g.moveTo(x, y + r * 0.9); g.bezierCurveTo(x - r * 1.6, y - r * 0.2, x - r * 0.6, y - r * 1.3, x, y - r * 0.4); g.bezierCurveTo(x + r * 0.6, y - r * 1.3, x + r * 1.6, y - r * 0.2, x, y + r * 0.9); g.fill(); },
  star(g, x, y, R, r, n) { g.beginPath(); for (let k = 0; k < n * 2; k++) { const rr = k % 2 ? r : R, an = k / (n * 2) * TAU - Math.PI / 2; g.lineTo(x + Math.cos(an) * rr, y + Math.sin(an) * rr); } g.closePath(); g.fill(); },
  // Cached head texture (square canvas), refreshed ~12fps for animated skins.
  head(s, px, t) {
    const anim = this.animated.has(s.pat);
    const key = s.id + '|' + px + (anim ? '|' + Math.floor(t * 12) : '');
    let c = this.cache.get(key);
    if (c) return c;
    if (this.cache.size > 400) this.cache.clear();
    c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d');
    g.save(); g.beginPath(); g.arc(px / 2, px / 2, px / 2, 0, TAU); g.clip();
    this.paint(g, s, px, px, t);
    g.restore();
    this.cache.set(key, c);
    return c;
  },
  // Territory overlay tile: a soft, low-contrast echo of the skin.
  tile(s) {
    const key = 'tile|' + s.id;
    let c = this.cache.get(key);
    if (c) return c;
    c = document.createElement('canvas'); c.width = c.height = 48;
    const g = c.getContext('2d');
    if (s.sig && this.TURF[s.sig.turf]) { g.save(); this.TURF[s.sig.turf].paint(g, s); g.restore(); }
    else if (s.pat === 'solid') { g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, 0, 24, 24); g.fillRect(24, 24, 24, 24); }
    else { g.globalAlpha = 0.22; this.paint(g, s, 48, 48, 0); }
    this.cache.set(key, c);
    return c;
  },
  // Little preview card for menus.
  preview(s, px, t = 0) {
    const c = document.createElement('canvas');
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = c.height = px * dpr; c.style.width = c.style.height = px + 'px';
    const g = c.getContext('2d'); g.scale(dpr, dpr);
    SkinArt.drawHead(g, s, px / 2, px / 2, px * 0.4, 0.6, t, 1);
    return c;
  },
  // `unit` = how many drawing units one CSS pixel is (1 in menus, 1/zoom in the world)
  drawHead(g, s, x, y, r, ang, t, unit = 1, maxPx = 128) {
    const px = Math.max(16, Math.min(maxPx, Math.ceil(r * 2 / unit * (window.devicePixelRatio || 1))));
    // shadow
    g.fillStyle = 'rgba(20,10,38,0.28)';
    g.beginPath(); g.ellipse(x, y + r * 0.32, r * 1.02, r * 0.95, 0, 0, TAU); g.fill();
    g.drawImage(this.head(s, px, t), x - r, y - r, r * 2, r * 2);
    g.lineWidth = Math.max(unit * 1.5, r * 0.16); g.strokeStyle = '#20123a';
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.stroke();
    // gloss
    g.fillStyle = 'rgba(255,255,255,0.42)';
    g.beginPath(); g.ellipse(x - r * 0.32, y - r * 0.42, r * 0.36, r * 0.2, -0.5, 0, TAU); g.fill();
    // eyes look where we steer
    const ex = Math.cos(ang), ey = Math.sin(ang), side = { x: -ey, y: ex };
    for (const sgn of [-1, 1]) {
      const cx = x + ex * r * 0.34 + side.x * sgn * r * 0.36, cy = y + ey * r * 0.34 + side.y * sgn * r * 0.36;
      g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, r * 0.25, 0, TAU); g.fill();
      g.lineWidth = Math.max(unit, r * 0.07); g.strokeStyle = '#20123a'; g.stroke();
      g.fillStyle = '#20123a'; g.beginPath(); g.arc(cx + ex * r * 0.1, cy + ey * r * 0.1, r * 0.12, 0, TAU); g.fill();
    }
  },
};
