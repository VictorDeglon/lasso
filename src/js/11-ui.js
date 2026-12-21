// ---------- DOM UI: menus, HUD, modals ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const k in props) {
    const v = props[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'html') el.innerHTML = v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const c of kids.flat(Infinity)) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c)));
  return el;
}
const INK = '#20123a';
const ICONS = {
  coin: `<circle cx="12" cy="12" r="9.5" fill="#ffc83d" stroke="${INK}" stroke-width="2.5"/><circle cx="12" cy="12" r="5" fill="none" stroke="${INK}" stroke-width="2" opacity=".45"/>`,
  gem: `<path d="M6.5 3.5h11l4 5.5L12 20.5 2.5 9z" fill="#ff5fa2" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M2.5 9h19M9 3.5 12 9l3-5.5M12 9v11.5" fill="none" stroke="${INK}" stroke-width="1.4" opacity=".45"/>`,
  shard: `<path d="M12 2.5 18.5 9 12 21.5 5.5 9z" fill="#7ad7ff" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/><path d="M5.5 9h13" stroke="${INK}" stroke-width="1.4" opacity=".45"/>`,
  capsule: `<rect x="3" y="6" width="18" height="12" rx="6" fill="#ffc83d" stroke="${INK}" stroke-width="2.5"/><path d="M12 6v12" stroke="${INK}" stroke-width="2.5"/><circle cx="12" cy="12" r="2.4" fill="#fff" stroke="${INK}" stroke-width="2"/>`,
  capsule2: `<rect x="3" y="6" width="18" height="12" rx="6" fill="#c26cff" stroke="${INK}" stroke-width="2.5"/><path d="M12 6v12" stroke="${INK}" stroke-width="2.5"/><circle cx="12" cy="12" r="2.4" fill="#ffc83d" stroke="${INK}" stroke-width="2"/>`,
  star: `<path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" fill="#ffc83d" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
  starOff: `<path d="m12 2.8 2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" fill="rgba(255,255,255,.35)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
  play: `<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/>`,
  flag: `<path d="M5 21V4" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><path d="M5 4.5h12l-2.5 4 2.5 4H5" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/>`,
  hanger: `<path d="M12 7.5a2.5 2.5 0 1 1 2.5-2.5M12 7.5v1.2L3 15.5c-.8.6-.4 1.9.6 1.9h16.8c1 0 1.4-1.3.6-1.9L12 8.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  bag: `<path d="M4.5 8h15l-1 12.5h-13z" fill="currentColor" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M8.5 10V6.5a3.5 3.5 0 0 1 7 0V10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
  scroll: `<rect x="5" y="3" width="14" height="18" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M8.5 8.5l1.5 1.5 3-3M8.5 15h7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  gear: `<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/>`,
  pause: `<rect x="6" y="5" width="4" height="14" rx="1.5" fill="currentColor"/><rect x="14" y="5" width="4" height="14" rx="1.5" fill="currentColor"/>`,
  users: `<circle cx="9" cy="8" r="3.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M2.5 20c.5-3.6 3.2-5.5 6.5-5.5s6 1.9 6.5 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/><path d="M15.5 4.8a3.4 3.4 0 0 1 0 6.4M18 14.8c2 .7 3.2 2.4 3.5 5.2" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
  lock: `<rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="#ffc83d" stroke="${INK}" stroke-width="2.4"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" fill="none" stroke="${INK}" stroke-width="2.4"/>`,
  back: `<path d="M14.5 5 7.5 12l7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  next: `<path d="M9.5 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  close: `<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>`,
  dice: `<rect x="3.5" y="3.5" width="17" height="17" rx="4" fill="#fff" stroke="${INK}" stroke-width="2.4"/><circle cx="8.5" cy="8.5" r="1.6" fill="${INK}"/><circle cx="15.5" cy="15.5" r="1.6" fill="${INK}"/><circle cx="12" cy="12" r="1.6" fill="${INK}"/>`,
  flask: `<path d="M9.5 3h5M10.5 3v6l-6 10c-.6 1 .1 2 1.2 2h12.6c1.1 0 1.8-1 1.2-2l-6-10V3" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><path d="M7 15h10" stroke="currentColor" stroke-width="2.4"/>`,
  calendar: `<rect x="3.5" y="5" width="17" height="15.5" rx="3" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
  trophy: `<path d="M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1.5A3.5 3.5 0 0 0 7.5 11M17 6h3v1.5a3.5 3.5 0 0 1-3.5 3.5M12 14v4M8 21h8" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`,
  camera: `<path d="M4 8.5a2 2 0 0 1 2-2h2.2L10 4h4l1.8 2.5H18a2 2 0 0 1 2 2V18a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/><circle cx="12" cy="13" r="3.6" fill="none" stroke="currentColor" stroke-width="2.4"/>`,
  wifi: `<path d="M3 9.5a13 13 0 0 1 18 0M6.2 13a8.5 8.5 0 0 1 11.6 0M9.4 16.4a4 4 0 0 1 5.2 0" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/><circle cx="12" cy="19.6" r="1.6" fill="currentColor"/>`,
  copy: `<rect x="8" y="8" width="12" height="12" rx="2.5" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" fill="none" stroke="currentColor" stroke-width="2.4"/>`,
  download: `<path d="M12 3.5v11M7 10l5 5 5-5M4.5 20h15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  share: `<path d="M12 15V3.5M7.5 8 12 3.5 16.5 8M5 12.5v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  refresh: `<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3M19.5 4v4.5H15" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  crown: `<path d="M3.5 18h17l-1.5-10-4.5 4-2.5-6.5L9.5 12 5 8z" fill="#ffc83d" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
  skull: `<path d="M12 3a8 8 0 0 0-8 8c0 2.6 1.3 4.4 3 5.5V20h10v-3.5c1.7-1.1 3-2.9 3-5.5a8 8 0 0 0-8-8z" fill="#ff5fa2" stroke="${INK}" stroke-width="2.2"/><circle cx="9" cy="11.5" r="1.9" fill="${INK}"/><circle cx="15" cy="11.5" r="1.9" fill="${INK}"/><path d="M10 20v-2M14 20v-2" stroke="${INK}" stroke-width="2"/>`,
  chat: `<path d="M4 5.5h16v10H10l-4.5 4v-4H4z" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round"/>`,
  dash: `<path d="M4 6l6 6-6 6M12 6l6 6-6 6" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`,
  shield: `<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8 7.5 9.5 4.3-1.5 7.5-4.9 7.5-9.5V6z" fill="#7ad7ff" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>`,
  bomb: `<path d="M12 2.5l2 4.5 4.6-1.8-1.8 4.6 4.7 2.2-4.7 2.1 1.8 4.6-4.6-1.8L12 21.5l-2-4.6-4.6 1.8 1.8-4.6L2.5 12l4.7-2.2-1.8-4.6 4.6 1.8z" fill="#ff5fa2" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>`,
  pulse: `<circle cx="12" cy="12" r="3" fill="${INK}"/><circle cx="12" cy="12" r="6.5" fill="none" stroke="${INK}" stroke-width="2.4"/><circle cx="12" cy="12" r="10" fill="none" stroke="${INK}" stroke-width="2.2" opacity=".5"/>`,
  user: `<circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M4 21c.6-4.4 3.8-6.5 8-6.5s7.4 2.1 8 6.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>`,
};
function icon(name, cls = 'ico') { const s = h('span', { class: cls, 'aria-hidden': 'true' }); s.innerHTML = `<svg viewBox="0 0 24 24" width="100%" height="100%">${ICONS[name] || ''}</svg>`; return s; }
const coinPill = (n, cls) => h('span', { class: 'pill' + (cls ? ' ' + cls : '') }, icon('coin'), fmtNum(n));
const gemPill = n => h('span', { class: 'pill' }, icon('gem'), fmtNum(n));

const thumbCache = new Map();
function mapThumb(def, px = 84) {
  const key = [def.shape, def.theme, def.hazard, def.type, def.seed, px].join('|');
  if (thumbCache.has(key)) { const c = thumbCache.get(key); const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.className = 'thumb'; n.getContext('2d').drawImage(c, 0, 0); return n; }
  const m = Maps.build({ ...def, size: 90, lite: true }), th = m.theme;
  const c = document.createElement('canvas'); c.width = c.height = px * 2;
  const g = c.getContext('2d');
  g.fillStyle = th.void; g.fillRect(0, 0, c.width, c.height);
  const s = c.width / m.w;
  for (let y = 0; y < m.h; y++) for (let x = 0; x < m.w; x++) {
    const i = y * m.w + x, so = m.solid[i];
    if (so === SOLID_WALL) {
      const edge = x === 0 || y === 0 || x === m.w - 1 || y === m.h - 1;
      if (edge) continue;
      let border = false;
      for (const j of [i - 1, i + 1, i - m.w, i + m.w]) if (m.solid[j] !== SOLID_WALL) border = true;
      if (!border) continue;
      g.fillStyle = th.wall;
    } else if (so === SOLID_HOLE) g.fillStyle = '#05000f';
    else g.fillStyle = m.floor[i] === FLOOR_ICE ? th.ice : m.floor[i] === FLOOR_MUD ? th.mud : m.floor[i] === FLOOR_BOOST ? th.boost : ((x >> 3) + (y >> 3)) % 2 ? th.floorA : th.floorB;
    g.fillRect(x * s, y * s, s + 0.5, s + 0.5);
  }
  // walls: re-pass to fill interior blocks that are fully enclosed by land (pillars)
  for (const p of m.portals) { g.fillStyle = p.color; for (const [x, y] of [[p.ax, p.ay], [p.bx, p.by]]) { g.beginPath(); g.arc(x * s, y * s, 2.2 * s, 0, TAU); g.fill(); } }
  if (m.gold) { g.fillStyle = '#ffc83d'; for (let i = 0; i < m.gold.length; i++) if (m.gold[i]) g.fillRect((i % m.w) * s - s * 0.4, ((i / m.w) | 0) * s - s * 0.4, s * 1.8, s * 1.8); }
  if (m.wind) { g.fillStyle = 'rgba(255,255,255,0.45)'; for (let i = 0; i < m.wind.length; i++) if (m.wind[i] && (i % 3 === 0)) g.fillRect((i % m.w) * s, ((i / m.w) | 0) * s, s, s); }
  if (m.night) { const gr = g.createRadialGradient(c.width / 2, c.height / 2, c.width * 0.12, c.width / 2, c.height / 2, c.width * 0.6); gr.addColorStop(0, 'rgba(8,4,28,0.1)'); gr.addColorStop(1, 'rgba(8,4,28,0.78)'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); }
  thumbCache.set(key, c);
  const n = document.createElement('canvas'); n.width = c.width; n.height = c.height; n.className = 'thumb'; n.getContext('2d').drawImage(c, 0, 0);
  return n;
}
function levelRing(level, frac, size = 44) {
  const r = 18, C2 = 2 * Math.PI * r;
  const el = h('div', { class: 'lvl', style: { width: size + 'px', height: size + 'px' } });
  el.innerHTML = `<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="#ffc83d" stroke="${INK}" stroke-width="3"/><circle cx="22" cy="22" r="${r}" fill="none" stroke="rgba(32,18,58,.18)" stroke-width="4"/><circle cx="22" cy="22" r="${r}" fill="none" stroke="${INK}" stroke-width="4" stroke-linecap="round" stroke-dasharray="${C2 * frac} ${C2}" transform="rotate(-90 22 22)"/></svg>`;
  el.append(h('b', null, String(level)));
  return el;
}
// a patch of territory in a skin's colour and territory style
function turfPreview(s, px = 64) {
  const c = document.createElement('canvas'); const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr; c.style.width = c.style.height = px + 'px'; c.className = 'fxprev';
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const col = skinColor(s), r = px * 0.22;
  g.beginPath(); g.roundRect(4, 8, px - 8, px - 14, r); g.fillStyle = shade(col, -0.42); g.fill();
  g.beginPath(); g.roundRect(4, 4, px - 8, px - 14, r); g.fillStyle = col; g.fill();
  const pat = g.createPattern(SkinArt.tile(s), 'repeat'); if (pat && pat.setTransform) pat.setTransform(new DOMMatrix([px / 80, 0, 0, px / 80, 0, 0]));
  g.fillStyle = pat; g.fill(); g.lineWidth = 2; g.strokeStyle = s.sig ? shade(s.b, -0.2) : shade(col, -0.55); g.stroke();
  return c;
}
function trailPreview(id, color, px = 64) {
  const c = document.createElement('canvas'); const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr; c.style.width = c.style.height = px + 'px'; c.className = 'fxprev';
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const L = (TRAIL[id] || {}).line;
  g.lineCap = 'round'; g.lineWidth = 7; g.strokeStyle = id === 'rainbow' ? '#ff5a6e' : shade(color, 0.28);
  g.beginPath(); g.moveTo(8, px - 14); g.bezierCurveTo(px * 0.3, px * 0.2, px * 0.7, px * 0.9, px - 10, 14);
  if (L) {
    if (L.glow) { g.save(); g.shadowColor = L.glow; g.shadowBlur = 8; g.strokeStyle = L.glow; g.stroke(); g.restore(); }
    if (L.edge) { g.strokeStyle = L.edge; g.stroke(); }
    if (L.split) { g.save(); g.lineWidth = 4; g.translate(-2, 0); g.strokeStyle = L.split[0]; g.stroke(); g.translate(4, 0); g.strokeStyle = L.split[1]; g.stroke(); g.restore(); }
    g.lineWidth = L.edge ? 4 : 5; g.strokeStyle = L.hue ? '#58ffb0' : L.color; if (L.dash) g.setLineDash(L.dash.map(v => v * 9)); g.stroke();
    if (L.dash2) { g.strokeStyle = L.dash2; g.lineDashOffset = -L.dash[0] * 9; g.stroke(); } g.setLineDash([]);
  } else g.stroke();
  if (id === 'rainbow') { const gr = g.createLinearGradient(0, 0, px, px); for (let k = 0; k < 6; k++) gr.addColorStop(k / 5, hslHex(k * 60, 90, 62)); g.strokeStyle = gr; g.stroke(); }
  const r = new RNG(hash32(id));
  const col = { sparkle: '#ffe066', bubbles: '#7ad7ff', pixels: color, embers: '#ff7a2f', hearts: '#ff5fa2', notes: INK, petals: '#ffc2d8', zap: '#c08cff', stars: '#ffc83d', rainbow: '#ffffff',
    't-comet': '#ffd27a', 't-regal': '#ffd84d', 't-glitch': '#2be0ff', 't-tide': '#e9fbff', 't-inferno': '#ff7a2f', 't-phantom': '#b18cff', 't-cogs': '#e8c27a', 't-aurora': '#58ffb0', 't-blade': '#e0262b', 't-confetti': '#ffe14d' }[id];
  if (col) for (let k = 0; k < 9; k++) {
    const t = r.next(), x = lerp(8, px - 10, t) + r.range(-6, 6), y = lerp(px - 14, 14, t) + r.range(-8, 8);
    g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 2;
    if (id === 'hearts' || id === 'petals') SkinArt.heart(g, x, y, 3.5);
    else if (id === 'stars' || id === 'sparkle') SkinArt.star(g, x, y, 4, 1.7, 5);
    else if (id === 'bubbles') { g.beginPath(); g.arc(x, y, 3.5, 0, TAU); g.stroke(); }
    else if (id === 'pixels') g.fillRect(x - 2.5, y - 2.5, 5, 5);
    else if (id === 'notes') { g.font = `900 12px ${FONT}`; g.fillText('♪', x, y); }
    else { g.beginPath(); g.arc(x, y, 2.6, 0, TAU); g.fill(); }
  }
  return c;
}
function deathPreview(id, px = 64) {
  const c = document.createElement('canvas'); const dpr = Math.min(2, window.devicePixelRatio || 1);
  c.width = c.height = px * dpr; c.style.width = c.style.height = px + 'px'; c.className = 'fxprev';
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const r = new RNG(hash32(id)), cx = px / 2, cy = px / 2;
  for (let k = 0; k < 16; k++) {
    const a = k / 16 * TAU + r.range(-0.2, 0.2), d = r.range(10, px * 0.42), x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d;
    g.fillStyle = id === 'confetti' || id === 'fireworks' ? PALETTE[k % 16] : id === 'vortex' ? (k % 2 ? '#c26cff' : '#5b8cff') : '#ff5a6e';
    if (id === 'shatter') { g.save(); g.translate(x, y); g.rotate(a); g.beginPath(); g.moveTo(0, -5); g.lineTo(4, 4); g.lineTo(-4, 2); g.fill(); g.restore(); }
    else if (id === 'confetti') g.fillRect(x - 3, y - 2, 6, 4);
    else if (id === 'fireworks') SkinArt.star(g, x, y, 4, 1.7, 5);
    else { g.beginPath(); g.arc(x, y, id === 'vortex' ? 2.5 : 3.5, 0, TAU); g.fill(); }
  }
  g.strokeStyle = INK; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 6, 0, TAU); g.stroke();
  return c;
}
function rarityDot(r) { return h('i', { class: 'rar', style: { background: RARITY[r].color } }); }

// ---------- skin showcase stage ----------
// One skin on a little patch of its own land, looping a figure-eight with its trail. It draws in game
// units (1 = one cell) so the real trail styles and trail particles from the renderer are reused as-is.
const STAGE_MOTES = { common: 0, rare: 6, epic: 10, legendary: 14, mythic: 20 };
class SkinStage {
  constructor(canvas) {
    this.c = canvas; this.g = canvas.getContext('2d');
    this.fx = new Particles(); this.t = 0; this.quality = 'high';
    this.skin = null; this.trail = 'none'; this.pop = 1; this.raf = 0; this.last = 0; this.w = 0; this.h = 0;
    const st = Progress.S.settings || {};
    this.still = !!st.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.motes = Array.from({ length: 20 }, (_, i) => ({ x: Math.random(), y: Math.random(), s: 0.04 + Math.random() * 0.08, v: 0.15 + Math.random() * 0.35, ph: i * 1.7 }));
    this.loop = this.loop.bind(this);
  }
  set(s, trail) {
    const changed = !this.skin || this.skin.id !== s.id;
    this.skin = s; this.trail = trail || 'none';
    if (changed && this.w) {
      this.pop = 0; this.fx.list.length = 0;
      const [x, y] = this.pos(this.th());
      this.fx.burst(x, y, RARITY[s.rarity].color, 10 + RARITY_ORDER.indexOf(s.rarity) * 5, 4.5, 'star', 0.13, 0.7);
    }
  }
  start() { if (!this.raf) { this.last = performance.now(); this.raf = requestAnimationFrame(this.loop); } }
  stop() { if (this.raf) cancelAnimationFrame(this.raf); this.raf = 0; }
  loop(now) {
    this.raf = 0;
    if (!this.c.isConnected) return; // the page changed: stop for good
    this.frame(Math.min(0.05, Math.max(0, (now - this.last) / 1000)));
    this.last = now;
    this.raf = requestAnimationFrame(this.loop);
  }
  th() { return this.still ? 2.2 : this.t * 0.95; }
  pos(th) { return [this.A * Math.sin(th), this.B * Math.sin(2 * th) * 0.5 - 0.5]; } // loops out over the floor, above home
  frame(dt) {
    const c = this.c, g = this.g, s = this.skin; if (!s) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1), cw = c.clientWidth, ch = c.clientHeight;
    if (!cw || !ch) return;
    if (cw !== this.w || ch !== this.h || c.width !== Math.round(cw * dpr)) { this.w = cw; this.h = ch; c.width = Math.round(cw * dpr); c.height = Math.round(ch * dpr); }
    this.t += this.still ? 0 : dt; this.pop = Math.min(1, this.pop + dt / 0.38);
    const k = ch / 4.7, W = cw / k, H = ch / k, t = this.t, rar = RARITY[s.rarity], ri = RARITY_ORDER.indexOf(s.rarity);
    this.A = Math.max(1.2, Math.min(2.7, W / 2 - 1.95)); this.B = 1.3; // keep clear of the arrow buttons
    g.setTransform(dpr * k, 0, 0, dpr * k, dpr * cw / 2, dpr * ch / 2);
    // floor: soft checker with a glow in the rarity colour
    g.fillStyle = '#eef1ff'; g.fillRect(-W / 2, -H / 2, W, H);
    g.fillStyle = '#e3e8ff';
    for (let y = Math.floor(-H / 2); y < H / 2; y++) for (let x = Math.floor(-W / 2); x < W / 2; x++) if ((x + y) & 1) g.fillRect(x, y, 1, 1);
    const glow = g.createRadialGradient(0, 0, 0.5, 0, 0, W * 0.6); glow.addColorStop(0, rgba(rar.color, 0.08 + ri * 0.05)); glow.addColorStop(1, rgba(rar.color, 0));
    g.fillStyle = glow; g.fillRect(-W / 2, -H / 2, W, H);
    // background motes drift up, more of them for rarer skins
    const nm = STAGE_MOTES[s.rarity] || 0;
    for (let i = 0; i < nm; i++) {
      const m = this.motes[i], y = ((m.y - t * m.v * 0.12) % 1 + 1) % 1, x = m.x + Math.sin(t * 0.8 + m.ph) * 0.02;
      g.globalAlpha = 0.25 + 0.35 * Math.sin(t * 2 + m.ph) ** 2;
      g.fillStyle = i % 3 ? rar.color : '#ffffff';
      if (ri >= 3 && i % 4 === 0) SkinArt.star(g, (x - 0.5) * W, (y - 0.5) * H, m.s * 2.2, m.s * 0.9, 4);
      else { g.beginPath(); g.arc((x - 0.5) * W, (y - 0.5) * H, m.s, 0, TAU); g.fill(); }
    }
    g.globalAlpha = 1;
    // home: a patch of land in the skin's own territory style along the bottom
    const col = skinColor(s);
    const land = new Path2D(); land.ellipse(0, 1.5, this.A + 1.6, 1.05, 0, 0, TAU);
    g.save(); g.translate(0, 0.42); g.fillStyle = shade(col, -0.42); g.fill(land); g.restore();
    g.fillStyle = col; g.fill(land);
    const pat = g.createPattern(SkinArt.tile(s), 'repeat'), turf = s.sig && SkinArt.TURF[s.sig.turf];
    if (pat && pat.setTransform) {
      const dx = turf ? (t * turf.drift[0]) % 4 : 0, dy = turf ? (t * turf.drift[1]) % 4 : 0;
      pat.setTransform(new DOMMatrix([4 / 48, 0, 0, 4 / 48, dx, dy]));
      g.fillStyle = pat; if (turf && turf.pulse) g.globalAlpha = 0.55 + 0.45 * Math.sin(t * 2.4);
      g.fill(land); g.globalAlpha = 1;
    }
    g.lineWidth = 2 / k; g.strokeStyle = s.sig ? shade(s.b, -0.2) : shade(col, -0.55); g.stroke(land);
    // the trail: the last stretch of the loop, in the real trail style
    const th = this.th(), [hx, hy] = this.pos(th), [nx, ny] = this.pos(th + 0.01), ang = Math.atan2(ny - hy, nx - hx);
    const L = (TRAIL[this.trail] || {}).line;
    g.lineCap = 'round'; g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i <= 44; i++) { const [x, y] = this.pos(th - 2.3 + i * 2.3 / 44); i ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.lineWidth = C.TRAIL_W; g.strokeStyle = rgba(shade(col, -0.5), 0.55);
    g.save(); g.translate(0, 0.16); g.stroke(); g.restore();
    if (L) Renderer.prototype.sigLine.call(this, g, null, L, 0.92);
    else { g.strokeStyle = this.trail === 'rainbow' ? hslHex(t * 140, 90, 62) : shade(col, 0.28); g.globalAlpha = 0.92; g.stroke(); }
    g.globalAlpha = 1;
    // aura behind the head: brighter and busier with rarity
    const r = 0.86, pop = this.pop < 1 ? 1 + Math.sin(this.pop * Math.PI) * 0.35 - (1 - this.pop) * 0.4 : 1;
    if (ri >= 1) {
      const ag = g.createRadialGradient(hx, hy, r * 0.6, hx, hy, r * (2 + ri * 0.25)); ag.addColorStop(0, rgba(rar.color, 0.45 + 0.1 * Math.sin(t * 3))); ag.addColorStop(1, rgba(rar.color, 0));
      g.fillStyle = ag; g.beginPath(); g.arc(hx, hy, r * (2 + ri * 0.25), 0, TAU); g.fill();
    }
    if (ri >= 3) {
      const n = 12, R = r * 2.7;
      for (let i = 0; i < n; i++) {
        const a = t * 0.5 + i / n * TAU, w = 0.11;
        g.fillStyle = ri === 4 ? rgba(hslHex(t * 60 + i * 30, 90, 70), 0.3) : rgba('#ffe08a', 0.3);
        g.beginPath(); g.moveTo(hx, hy); g.lineTo(hx + Math.cos(a - w) * R, hy + Math.sin(a - w) * R); g.lineTo(hx + Math.cos(a + w) * R, hy + Math.sin(a + w) * R); g.fill();
      }
    }
    if (ri === 2 || ri === 4) {
      for (let i = 0; i < 5; i++) {
        const a = t * 1.6 + i / 5 * TAU, R = r * 1.55;
        g.fillStyle = ri === 4 ? hslHex(t * 90 + i * 72, 90, 72) : '#e2c4ff';
        g.beginPath(); g.arc(hx + Math.cos(a) * R, hy + Math.sin(a) * R * 0.75, 0.09 + 0.03 * Math.sin(t * 5 + i), 0, TAU); g.fill();
      }
    }
    if (ri === 4) { g.strokeStyle = rgba(hslHex(t * 120, 90, 75), 0.7); g.lineWidth = 0.06; g.beginPath(); g.arc(hx, hy, r * (1.25 + 0.15 * Math.sin(t * 4)), 0, TAU); g.stroke(); }
    // trail particles come from the game's own emitter; a few rarity sparkles on top
    if (!this.still) {
      const tp = this.tp || (this.tp = { _tfx: 0 });
      tp.trailFx = this.trail; tp.angle = ang; tp.color = col;
      if (this.trail && this.trail !== 'none') Renderer.prototype.trailParticles.call(this, tp, hx, hy, dt);
      this.spark = (this.spark || 0) + dt;
      while (this.spark > 0.05) {
        this.spark -= 0.05;
        if (ri >= 2 && Math.random() < 0.12 * ri) { const a = Math.random() * TAU; this.fx.add({ x: hx + Math.cos(a) * r * 1.3, y: hy + Math.sin(a) * r * 1.3, type: 'star', color: ri === 4 ? hslHex(Math.random() * 360, 90, 75) : '#ffffff', size: 0.09, life: 0.6, max: 0.6, vy: -0.6 }); }
      }
      this.fx.step(dt);
    }
    this.fx.draw(g, k);
    // the head itself, with a pop when the selection changes
    const bob = this.still ? 0 : Math.sin(t * 6) * 0.03;
    SkinArt.drawHead(g, s, hx, hy + bob, r * pop, ang, t, 1 / k, 256);
    g.setTransform(1, 0, 0, 1, 0, 0);
  }
}

// How a skin is unlocked, for the showcase: a headline, the details, progress toward it, and what can be done now.
const ACH_PROGRESS = {
  'combo-8': st => [st.bestCombo, 8, ''], domination: st => [st.dominations, 1, ''], 'cut-100': st => [st.kills, 100, ''],
  'pct-50': st => [Math.floor(st.bestPct * 100), 50, '%'], 'life-300': st => [Math.floor(st.longestLife), 300, 's'],
  'nem-3': st => [st.nemesisKills, 3, ''], 'games-200': st => [st.games, 200, ''], 'stars-30': st => [st.conquestStars, 30, ''],
  'duel-5': st => [st.duelWins, 5, ''], 'mp-25': st => [st.mp, 25, ''],
};
function skinUnlock(s, shop) {
  const S = Progress.S, own = S.owned.skins.includes(s.id);
  if (s.sig) {
    const a = ACHIEVEMENTS.find(q => q.sig === s.sig), p = a && ACH_PROGRESS[a.id] ? ACH_PROGRESS[a.id](S.stats) : null;
    return { own, kind: 'ach', icon: 'trophy', head: `Achievement: ${a ? a.name : s.name}`, how: a ? a.desc : s.earned, prog: p,
      note: `Signature set: comes with the ${TRAIL[s.sig.trail].name} trail and its own land style. Bots never wear it.` };
  }
  const reg = REGIONS.find(r => r.boss.reward === s.id);
  if (reg) {
    let done = 0; for (let i = 0; i < NODES_PER_REGION; i++) if ((S.conquest.stars[reg.id + '-' + i] || 0) > 0) done++;
    return { own, kind: 'boss', icon: 'flag', head: `Beat ${reg.boss.name}`, how: `The boss of ${reg.name} in Conquest. Stages cleared:`, prog: [done, NODES_PER_REGION, ''] };
  }
  if (s.id === 's-season-a' || s.id === 's-season-b') {
    const goal = s.id === 's-season-a' ? 20 : 40, tier = Math.floor(S.season.xp / SEASON_XP);
    return { own, kind: 'season', icon: 'star', head: `Season track, tier ${goal}`, how: tier >= goal ? 'Reached. Claim it on the season track in Quests.' : 'Play to earn season XP, then claim it in Quests. Tier:', prog: [Math.min(tier, goal), goal, ''] };
  }
  if (s.id === 's-ascend') return { own, kind: 'ascend', icon: 'crown', head: 'Ascend once', how: `Reach level ${MAX_LEVEL}, then Ascend from your profile. Level:`, prog: [S.asc > 0 ? MAX_LEVEL : S.level, MAX_LEVEL, ''] };
  const cost = RARITY[s.rarity].craft, deal = shop.find(i => i.kind === 'skin' && i.item.id === s.id && !i.owned);
  return { own, kind: 'loot', icon: deal ? 'bag' : 'capsule', cost, deal,
    head: deal ? 'In today\'s shop' : 'Capsules and the daily shop',
    how: deal ? 'Buy it today, or craft it with shards.' : 'Drops from capsules and the daily shop. Or craft it with shards:',
    prog: deal ? null : [Math.min(S.shards, cost), cost, ''] };
}

const UI = {
  sel: { mode: 'arena', mapIdx: 0, kind: 'map', lab: { shape: 'circle', theme: 'glacier', hazard: 'ice' } },
  tab: 'play',
  init() {
    this.root = document.getElementById('ui');
    this.modalEl = document.getElementById('modal');
    this.toastsEl = document.getElementById('toasts');
    this.modalEl.addEventListener('pointerdown', e => { if (e.target === this.modalEl && this.modalDismiss) this.closeModal(); });
    document.addEventListener('pointerdown', e => { const b = e.target.closest && e.target.closest('.btn,.chip,.tab,.item,.card--btn,.hex,.tier'); if (b && !b.disabled) { Sound.init(); Sound.click(); Haptics.buzz(6); } }, true);
    const saved = Progress.S.ui || {};
    if (saved.mode && MODES[saved.mode] && saved.arenas) this.sel.mode = saved.mode; // the live arenas are the default once
    if (typeof saved.mapIdx === 'number') this.sel.mapIdx = saved.mapIdx;
    if (saved.kind) this.sel.kind = saved.kind;
    if (saved.lab) this.sel.lab = saved.lab;
  },
  remember() { Progress.S.ui = { mode: this.sel.mode, mapIdx: this.sel.mapIdx, kind: this.sel.kind, lab: this.sel.lab, arenas: true }; Progress.save(); },
  clear() { this.root.innerHTML = ''; },
  mount(el) { this.clear(); this.root.append(el); this.current = el; return el; },
  // Toasts never show during a match: they wait until it ends, unless the match itself is affected (urgent).
  toast(text, kind = '', iconName, urgent = false) {
    if (!urgent && typeof Game !== 'undefined' && (Game.state === 'play' || Game.state === 'paused')) { (this.toastQ = this.toastQ || []).push([text, kind, iconName]); return; }
    const t = h('div', { class: 'toast' + (kind ? ' toast--' + kind : '') }, iconName ? icon(iconName) : null, text); this.toastsEl.append(t); setTimeout(() => t.remove(), 3300);
  },
  flushToasts() { const q = this.toastQ || []; this.toastQ = []; q.forEach(([a, b, c], i) => setTimeout(() => this.toast(a, b, c), 600 + i * 900)); },
  modal(content, dismiss = true) {
    this.stopScan();
    this.modalEl.innerHTML = '';
    this.modalEl.append(h('div', { class: 'sheet panel', role: 'dialog', 'aria-modal': 'true' }, content));
    this.modalEl.hidden = false; this.modalDismiss = dismiss;
  },
  closeModal() { this.stopScan(); this.modalEl.hidden = true; this.modalEl.innerHTML = ''; if (this.onModalClose) { const f = this.onModalClose; this.onModalClose = null; f(); } },

  // ---------- chrome ----------
  topbar(extra) {
    const S = Progress.S;
    const me = h('button', { class: 'me-chip', onclick: () => this.go('profile'), 'aria-label': 'Profile' },
      levelRing(S.level, S.level >= MAX_LEVEL ? 1 : S.xp / xpNeed(S.level)),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 'nm' }, Game.playerName()), h('div', { class: 'tt' }, S.asc ? `Ascension ${S.asc}` : (TITLE[S.eq.title] || TITLE.rookie).name)));
    return h('div', { class: 'topbar' }, me, h('div', { class: 'grow' }), extra || null,
      coinPill(S.coins), gemPill(S.gems),
      h('button', { class: 'btn btn--icon btn--small', 'aria-label': 'Settings', onclick: () => this.settings() }, icon('gear')));
  },
  tabs() {
    const S = Progress.S;
    const claimQ = S.quests.list.concat(S.quests.weekly).some(q => q.done && !q.claimed) || this.seasonClaimable() > 0;
    const caps = S.capsules.basic + S.capsules.deluxe > 0;
    const idle = Progress.idlePending() >= 20;
    const t = (id, label, ic, dot) => h('button', { class: 'tab', role: 'tab', 'aria-selected': String(this.tab === id), onclick: () => this.go(id) }, icon(ic), label, dot ? h('i', { class: 'dot' }) : null);
    return h('nav', { class: 'tabs', role: 'tablist' }, t('play', 'Play', 'play'), t('conquest', 'Conquest', 'flag', idle), t('locker', 'Locker', 'hanger'), t('shop', 'Shop', 'bag', caps), t('quests', 'Quests', 'scroll', claimQ));
  },
  seasonClaimable() { const S = Progress.S, got = Math.floor(S.season.xp / SEASON_XP); let n = 0; for (let t = 1; t <= got; t++) if (!S.season.claimed.includes(t)) n++; return n; },
  go(tab) { this.tab = tab; this.render(); },
  render() {
    Game.setMenu(true);
    const map = { play: () => this.home(), conquest: () => this.conquest(), locker: () => this.locker(), shop: () => this.shop(), quests: () => this.quests(), profile: () => this.profile(), friends: () => this.friends() };
    (map[this.tab] || map.play)();
  },
  page(title, body, opts = {}) {
    const scr = h('div', { class: 'screen' }, h('div', { class: 'veil' }), this.topbar(),
      h('div', { class: 'scroll' }, h('div', { class: 'col' }, title ? h('h1', { class: 'h2 sticker' }, title) : null, body)),
      opts.noTabs ? null : this.tabs());
    return this.mount(scr);
  },

  // ---------- home / play ----------
  mapChoices() {
    const S = Progress.S, list = [];
    for (const m of MAPS) list.push({ kind: 'map', def: m, locked: !Progress.mapUnlocked(m) });
    return list;
  },
  currentDef() {
    if (this.sel.kind === 'lab') return { id: 'lab', name: 'Map Lab', ...this.sel.lab, seed: 777 };
    if (this.sel.kind === 'random') return { id: 'random', name: 'Random map', shape: 'blob', theme: 'playmat', hazard: 'none', seed: 1 };
    const ch = this.mapChoices(), c = ch[clamp(this.sel.mapIdx, 0, ch.length - 1)];
    return c.def;
  },
  home() {
    const S = Progress.S, sel = this.sel;
    if (!Progress.modeUnlocked(sel.mode)) sel.mode = 'arena';
    const logo = h('div');
    logo.innerHTML = `<svg class="logo${this.introDone ? '' : ' is-intro'}" viewBox="0 0 364 150" role="img" aria-label="LASSO">
      <ellipse class="claim" cx="182" cy="72" rx="160" ry="54" opacity=".95"/>
      <path class="rope" pathLength="1" d="M10 142 C 34 132, 56 124, 84 118 A 168 60 0 1 1 116 126"/>
      <path class="rope-hi" pathLength="1" d="M10 142 C 34 132, 56 124, 84 118 A 168 60 0 1 1 116 126"/>
      <text class="word" x="182" y="104" text-anchor="middle">LASSO</text>
    </svg>`;
    this.introDone = true;
    const modes = h('div', { class: 'modes', role: 'radiogroup', 'aria-label': 'Mode' }, MODE_ORDER.map(id => {
      const ok = Progress.modeUnlocked(id);
      return h('button', { class: 'chip' + (ok ? '' : ' is-locked'), 'aria-pressed': String(sel.mode === id), onclick: () => {
        if (!ok) { this.toast(`${MODES[id].name} unlocks at level ${UNLOCKS.modes[id]}`, '', 'lock'); return; }
        sel.mode = id; this.remember(); this.home();
      } }, ok ? null : icon('lock'), MODES[id].name);
    }));
    const def = this.currentDef();
    const choices = this.mapChoices();
    const cur = choices[clamp(sel.mapIdx, 0, choices.length - 1)];
    const locked = sel.kind === 'map' && cur.locked;
    const cycle = d => {
      const kinds = ['map', 'random'].concat(Progress.S.level >= UNLOCKS.lab || S.asc ? ['lab'] : []);
      if (sel.kind === 'map') {
        let i = sel.mapIdx + d;
        if (i < 0) { sel.kind = kinds[kinds.length - 1]; }
        else if (i >= choices.length) { sel.kind = 'random'; }
        else sel.mapIdx = i;
      } else if (sel.kind === 'random') { if (d > 0) sel.kind = kinds.includes('lab') ? 'lab' : 'map', sel.mapIdx = sel.kind === 'map' ? 0 : sel.mapIdx; else { sel.kind = 'map'; sel.mapIdx = choices.length - 1; } }
      else { if (d > 0) { sel.kind = 'map'; sel.mapIdx = 0; } else sel.kind = 'random'; }
      this.remember(); this.home();
    };
    const thumb = sel.kind === 'random' ? h('div', { class: 'thumb', style: { display: 'grid', placeItems: 'center', background: '#fff' } }, icon('dice', 'ico ico--lg')) : mapThumb(def);
    const tags = sel.kind === 'random' ? [h('span', { class: 'tag' }, 'New every match')] : [def.type && def.type !== 'standard' ? h('span', { class: 'tag tag--type' }, MAP_TYPES[def.type].name) : null, h('span', { class: 'tag' }, SHAPES[def.shape].name), h('span', { class: 'tag' }, THEMES[def.theme].name), def.hazard !== 'none' ? h('span', { class: 'tag' }, HAZARDS[def.hazard].name) : null];
    const best = S.maps[def.id] ? S.maps[def.id].best : 0;
    const mapcard = h('div', { class: 'panel mapcard' },
      h('button', { class: 'btn btn--icon btn--small', 'aria-label': 'Previous map', onclick: () => cycle(-1) }, icon('back')),
      h('div', { class: 'mid' }, thumb, h('div', { style: { minWidth: 0 } },
        h('div', { class: 'nm' }, sel.kind === 'lab' ? 'Map Lab' : def.name),
        h('div', { class: 'tags' }, tags),
        locked ? h('div', { class: 't2 muted', style: { fontSize: '13px', marginTop: '6px' } }, `Unlocks at level ${cur.def.lvl}`) : best ? h('div', { class: 'muted', style: { fontSize: '13px', marginTop: '6px' } }, `Your best: ${fmtPct(best)}`) : null,
        sel.kind === 'lab' ? h('button', { class: 'btn btn--small', style: { marginTop: '8px' }, onclick: () => this.labModal() }, icon('flask'), 'Edit map') : null)),
      h('button', { class: 'btn btn--icon btn--small', 'aria-label': 'Next map', onclick: () => cycle(1) }, icon('next')));
    const arenaMode = sel.mode === 'arena';
    const play = h('button', { class: 'btn btn--sun btn--play sticker--none', disabled: locked && !arenaMode, onclick: () => this.startSelected() }, icon('play', 'ico ico--lg'), arenaMode ? 'Drop in' : 'Play');
    const dailyOk = S.level >= UNLOCKS.daily || S.asc;
    const dd = dailyDef();
    const row = h('div', { class: 'row' },
      h('button', { class: 'btn btn--sky', onclick: () => this.go('friends') }, icon('users'), 'Friends'),
      h('button', { class: 'btn', onclick: () => { if (!dailyOk) return this.toast(`Daily challenge unlocks at level ${UNLOCKS.daily}`, '', 'lock'); this.dailyModal(dd); } }, dailyOk ? icon('calendar') : icon('lock'), 'Daily'));
    const extra = [];
    if (location.protocol.startsWith('http')) extra.push(h('a', { class: 'btn btn--ghost btn--small', href: 'lasso-offline.html', download: 'lasso.html', style: { textDecoration: 'none', alignSelf: 'center' } }, icon('download'), 'Download to play offline'));
    const scr = h('div', { class: 'screen home' }, h('div', { class: 'veil', style: { background: 'linear-gradient(180deg, rgba(79,124,240,.55) 0%, rgba(79,124,240,.15) 40%, rgba(79,124,240,.78) 75%)' } }), this.topbar(),
      h('div', { class: 'scroll', style: { display: 'flex', flexDirection: 'column', justifyContent: 'center' } }, h('div', { class: 'col' }, logo, modes, h('p', { class: 'mode-blurb' }, MODES[sel.mode].blurb), arenaMode ? this.arenaPanel() : mapcard, play, row, extra)),
      this.tabs());
    this.mount(scr);
  },
  // live status of the three arenas, refreshed while the home screen is up
  arenaPanel() {
    const box = h('div', { class: 'panel arenas', 'aria-live': 'off' });
    const fill = () => {
      const A = Game.arenas || [];
      box.replaceChildren(...[0, 1, 2].map(i => {
        const a = A.find(x => x.slot === i);
        if (!a) return h('div', { class: 'arena' }, h('b', { class: 'n' }, `${i + 1}`), h('div', { class: 'grow' }, h('div', { class: 't1' }, 'Getting ready'), h('div', { class: 't2' }, 'Bots are taking their places')));
        const w = a.world, rk = w._rank || w.ranking(), top = rk[0], n = w.players.filter(p => p && !p.gone).length, alive = w.players.filter(p => p && !p.gone && p.alive).length;
        const t = MAP_TYPES[w.map.type] && w.map.type !== 'standard' ? ` (${MAP_TYPES[w.map.type].name})` : '';
        return h('div', { class: 'arena' + (Game.world === w ? ' is-shown' : '') },
          h('b', { class: 'n' }, `${i + 1}`),
          h('div', { class: 'grow' }, h('div', { class: 't1' }, w.map.def.name + t), h('div', { class: 't2' }, w.over ? 'Round over, starting a new one' : `${alive} of ${n} players in, round ${a.round}`)),
          top && !w.over ? h('div', { class: 'lead-pct' }, h('i', { style: { background: top.color } }), h('span', null, top.name), h('b', null, fmtPct(top.pct))) : null);
      }));
    };
    fill();
    const iv = setInterval(() => { if (!box.isConnected) return clearInterval(iv); fill(); }, 1000);
    return box;
  },
  startSelected() {
    const sel = this.sel;
    if (sel.mode === 'arena') return Game.playArena();
    let def = this.currentDef();
    if (sel.kind === 'random') { const r = new RNG(Date.now() >>> 0); def = { id: 'random', name: 'Random', shape: r.pick(SHAPE_ORDER), theme: r.pick(THEME_ORDER), hazard: r.pick(HAZARD_ORDER), type: r.chance(0.4) ? r.pick(TYPE_ORDER) : 'standard' }; }
    Game.startSolo({ mode: sel.mode, def: { ...def, seed: (Math.random() * 1e9) >>> 0 }, mapId: sel.kind === 'map' ? def.id : null });
  },
  labModal() {
    const L = this.sel.lab;
    const segOf = (label, keys, names, key) => h('div', { class: 'field' }, label, h('div', { class: 'seg' }, keys.map(k => h('button', { class: 'chip', 'aria-pressed': String(L[key] === k), onclick: () => { L[key] = k; this.remember(); this.labModal(); this.home(); } }, names[k].name))));
    if (!L.type) L.type = 'standard';
    this.modal([h('h2', null, 'Map Lab'), h('p', { class: 'muted' }, `Mix any shape, theme, hazard and rules. That is ${fmtNum(SHAPE_ORDER.length * THEME_ORDER.length * HAZARD_ORDER.length * TYPE_ORDER.length)} different arenas.`),
      h('div', { style: { display: 'flex', justifyContent: 'center' } }, mapThumb({ ...L, seed: 777 }, 120)),
      segOf('Rules', TYPE_ORDER, MAP_TYPES, 'type'), h('p', { class: 'muted', style: { margin: '-4px 0 0', fontSize: '14px' } }, MAP_TYPES[L.type].blurb),
      segOf('Shape', SHAPE_ORDER, SHAPES, 'shape'), segOf('Theme', THEME_ORDER, THEMES, 'theme'), segOf('Hazard', HAZARD_ORDER, HAZARDS, 'hazard'),
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => this.closeModal() }, 'Done')]);
  },
  dailyModal(dd) {
    const S = Progress.S, today = dayKey(), best = S.daily.day === today ? S.daily.best : 0;
    this.modal([h('h2', null, 'Daily challenge'), h('p', null, `Everyone gets the same map today. ${MODES[dd.mode].name} on a ${THEMES[dd.theme].name.toLowerCase()} ${SHAPES[dd.shape].name.toLowerCase()} with ${HAZARDS[dd.hazard].name.toLowerCase()}.${dd.type !== 'standard' ? ` Rules: ${MAP_TYPES[dd.type].name}. ${MAP_TYPES[dd.type].blurb}` : ''}`),
      h('div', { style: { display: 'flex', justifyContent: 'center' } }, mapThumb(dd, 120)),
      h('p', { class: 'muted' }, best ? `Your best today: ${fmtPct(best)}. Beat it to set a new record.` : 'Your first finish today earns 5 gems.'),
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => { this.closeModal(); Game.startSolo({ mode: dd.mode, def: dd, mapId: null, daily: true }); } }, icon('play'), 'Play daily'),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Not now')]);
  },

  // ---------- conquest ----------
  conquest() {
    const S = Progress.S;
    const pend = Progress.idlePending();
    const idle = h('div', { class: 'card idle' }, icon('coin', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Your land earns ${Progress.idleRate()} coins an hour`), h('div', { class: 't2' }, Progress.idleRate() ? `${fmtNum(pend)} waiting. Storage fills after 12 hours.` : 'Earn stars on the map below to start earning coins while you are away.')),
      h('button', { class: 'btn btn--sun btn--small', disabled: pend <= 0, onclick: () => { const n = Progress.collectIdle(); if (n) { Sound.coin(); this.toast(`Collected ${n} coins`, 'sun', 'coin'); } this.conquest(); } }, 'Collect'));
    const regions = REGIONS.map((R, ri) => {
      const th = THEMES[R.theme];
      const nodes = CONQUEST.filter(n => n.region === ri);
      const unlocked = Progress.nodeUnlocked(nodes[0]);
      const stars = nodes.reduce((a, n) => a + (S.conquest.stars[n.id] || 0), 0);
      return h('section', { class: 'cq-region', style: { background: th.void, color: th.dark ? '#fff' : '#fff' } },
        h('h3', { class: 'sticker sticker--thin' }, R.name),
        h('div', { class: 'sub' }, unlocked ? `${stars} of ${nodes.length * 3} stars. Boss: ${R.boss.name}` : `Beat ${REGIONS[ri - 1].boss.name} to open this region`),
        h('div', { class: 'hexes' }, nodes.map(n => this.hex(n, th))));
    });
    this.page('Conquest', [h('p', { class: 'lead' }, 'Claim the world one arena at a time. Each node has three stars to win. Bosses guard the way to the next region and drop their own skin.'), idle, regions]);
  },
  hex(n, th) {
    const S = Progress.S, st = S.conquest.stars[n.id] || 0, ok = Progress.nodeUnlocked(n);
    const fill = st ? Progress.S && SKIN[S.eq.skin] ? SKIN[S.eq.skin].a : '#ffc83d' : ok ? th.floorA : 'rgba(255,255,255,.18)';
    const b = h('button', { class: 'hex', disabled: !ok, 'aria-label': n.name, onclick: () => this.nodeModal(n) });
    b.innerHTML = `<svg viewBox="0 0 100 105"><path d="M50 4 93 28v49L50 101 7 77V28z" fill="${fill}" stroke="${INK}" stroke-width="6" stroke-linejoin="round"/>${n.boss ? `<path d="M50 4 93 28v49L50 101 7 77V28z" fill="none" stroke="#ff5fa2" stroke-width="3" stroke-dasharray="6 5" transform="translate(50 52.5) scale(.82) translate(-50 -52.5)"/>` : ''}</svg>`;
    const lbl = h('div', { class: 'lbl' }, ok ? (n.boss ? icon('skull') : h('span', null, String(n.index + 1))) : icon('lock'), ok ? h('div', { class: 'stars' }, [0, 1, 2].map(k => icon(k < st ? 'star' : 'starOff', 'ico'))) : null);
    b.append(lbl);
    return b;
  },
  nodeModal(n) {
    const S = Progress.S, st = S.conquest.stars[n.id] || 0;
    const R = REGIONS[n.region];
    this.modal([h('h2', null, n.boss ? R.boss.name : `${R.name}: ${n.name}`),
      h('div', { style: { display: 'flex', gap: '12px', alignItems: 'center' } }, mapThumb(n.map, 90), h('div', null,
        h('div', { class: 't1', style: { fontWeight: 900 } }, MODES[n.mode].name + (n.boss ? ' against the boss' : '')),
        h('div', { class: 'tags', style: { display: 'flex', gap: '5px', flexWrap: 'wrap', marginTop: '6px' } }, n.map.type !== 'standard' ? h('span', { class: 'tag tag--type' }, MAP_TYPES[n.map.type].name) : null, h('span', { class: 'tag' }, SHAPES[n.map.shape].name), h('span', { class: 'tag' }, HAZARDS[n.map.hazard].name), h('span', { class: 'tag' }, BOT_TIERS[n.tiers[1]].name + ' bots')))),
      h('p', null, objectiveText(n)),
      h('div', { style: { display: 'flex', gap: '6px', justifyContent: 'center' } }, [0, 1, 2].map(k => icon(k < st ? 'star' : 'starOff', 'ico ico--lg'))),
      h('p', { class: 'muted' }, st ? 'Replay to earn more stars. More stars means more coins per hour.' : `First clear: ${n.reward.coins} coins${n.reward.gems ? ` and ${n.reward.gems} gems` : ''}${n.boss && R.boss.reward ? ', plus the ' + SKIN[R.boss.reward].name + ' skin' : ''}.`),
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => { this.closeModal(); Game.startSolo({ mode: n.mode, def: { ...n.map, name: n.name }, conquest: n.id }); } }, icon('play'), 'Play'),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Back')]);
  },

  // ---------- locker ----------
  lockerTab: 'skins',
  locker() {
    const S = Progress.S, T = this.lockerTab;
    const seg = h('div', { class: 'seg' }, [['skins', 'Skins'], ['trails', 'Trails'], ['deaths', 'Pops'], ['titles', 'Titles'], ['loadout', 'Loadout']].map(([k, l]) => h('button', { class: 'chip', 'aria-pressed': String(T === k), onclick: () => { this.lockerTab = k; this.locker(); } }, l)));
    let body;
    if (T === 'skins') {
      body = this.skinShowcase();
    } else if (T === 'trails') {
      const col = skinColor(SKIN[S.eq.skin] || SKIN['c-3']);
      const tile = t => this.itemTile('trail', t, trailPreview(t.id, col, 60), S.owned.trails.includes(t.id), S.eq.trail === t.id);
      body = h('div', { class: 'col', style: { gap: '10px', padding: 0 } },
        h('h3', { class: 'h3' }, 'Signature trails'), h('div', { class: 'grid' }, TRAILS.filter(t => t.sig).map(tile)),
        h('h3', { class: 'h3' }, 'Trails'), h('div', { class: 'grid' }, TRAILS.filter(t => !t.sig).map(tile)));
    } else if (T === 'deaths') {
      body = h('div', { class: 'grid' }, DEATHFX.map(t => this.itemTile('death', t, deathPreview(t.id, 60), S.owned.deaths.includes(t.id), S.eq.death === t.id)));
    } else if (T === 'titles') {
      body = h('div', { class: 'news' }, TITLES.map(t => {
        const own = S.owned.titles.includes(t.id), on = S.eq.title === t.id;
        return h('button', { class: 'card card--btn', style: on ? { background: 'var(--sun)' } : null, onclick: () => { if (!own) return this.toast(t.how, '', 'lock'); S.eq.title = t.id; Progress.save(); this.locker(); } },
          own ? icon(on ? 'check' : 'trophy') : icon('lock'), h('div', { class: 'grow' }, h('div', { class: 't1' }, t.name), h('div', { class: 't2' }, own ? (on ? 'Showing on your profile' : 'Tap to wear') : t.how)));
      }));
    } else body = this.loadout();
    this.page('Locker', [seg, T === 'skins' ? null : h('div', { class: 'card' }, SkinArt.preview(SKIN[S.eq.skin] || SKIN['c-3'], 54), h('div', { class: 'grow' }, h('div', { class: 't1' }, (SKIN[S.eq.skin] || SKIN['c-3']).name), h('div', { class: 't2' }, `${TRAIL[S.eq.trail].name} trail, ${DEATH[S.eq.death].name} pop`)), h('span', { class: 'pill' }, icon('shard'), fmtNum(S.shards))), body]);
  },
  // Locker > Skins: a swipeable strip of every skin. The one in the middle plays on the stage above,
  // with how to unlock it, progress toward that, and a button to equip, buy or craft it.
  skinShowcase() {
    const S = Progress.S, owns = s => S.owned.skins.includes(s.id);
    const groups = [['common', 'Common'], ['rare', 'Rare'], ['epic', 'Epic'], ['legendary', 'Legendary'], ['mythic', 'Mythic'], ['earned', 'Earned'], ['sig', 'Signature']];
    const groupOf = s => s.sig ? 'sig' : s.earned ? 'earned' : s.rarity;
    const list = groups.flatMap(([gk]) => SKINS.filter(s => groupOf(s) === gk));
    const shop = Progress.shopToday();
    const cv = h('canvas', { 'aria-hidden': 'true' }), stage = this.scStage = new SkinStage(cv);
    const rarTag = h('div', { class: 'sc-rar' }), lockTag = h('div', { class: 'sc-lock' }, icon('lock'), 'Locked');
    let cur = -1, rafId = 0, ready = false;
    const go = (i, smooth = true) => {
      i = clamp(i, 0, list.length - 1);
      const c = cards[i];
      strip.scrollTo({ left: c.offsetLeft + c.offsetWidth / 2 - strip.clientWidth / 2, behavior: smooth && !stage.still ? 'smooth' : 'auto' });
      if (!smooth) update();
    };
    const stageEl = h('div', { class: 'sc-stage' }, cv, rarTag, lockTag,
      h('button', { class: 'sc-nav sc-nav--l', 'aria-label': 'Previous skin', onclick: () => go(cur - 1) }, icon('back')),
      h('button', { class: 'sc-nav sc-nav--r', 'aria-label': 'Next skin', onclick: () => go(cur + 1) }, icon('next')));
    // swipe the stage itself too
    let sx = 0, sy = 0, down = false;
    stageEl.addEventListener('pointerdown', e => { down = true; sx = e.clientX; sy = e.clientY; });
    stageEl.addEventListener('pointerup', e => {
      if (!down) return; down = false;
      const dx = e.clientX - sx, dy = e.clientY - sy;
      if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy) * 1.3) go(cur + (dx < 0 ? 1 : -1));
    });
    stageEl.addEventListener('pointercancel', () => { down = false; });
    const chips = groups.map(([gk, label]) => {
      const items = list.filter(s => groupOf(s) === gk);
      return h('button', { class: 'chip', 'data-g': gk, onclick: () => go(list.indexOf(items[0])) }, `${label} ${items.filter(owns).length}/${items.length}`);
    });
    const cards = list.map((s, i) => {
      const own = owns(s), on = S.eq.skin === s.id;
      return h('button', { class: 'sc-card' + (own ? '' : ' is-locked'), role: 'option', 'aria-label': `${s.name}, ${RARITY[s.rarity].name}${own ? (on ? ', equipped' : '') : ', locked'}`,
        onclick: () => { if (i !== cur) go(i); else if (own) equip(s); } },
        h('i', { class: 'sc-bar', style: { background: RARITY[s.rarity].color } }), SkinArt.preview(s, 50), h('span', { class: 'nm' }, s.name),
        own ? (on ? h('span', { class: 'sc-badge' }, icon('check')) : null) : h('span', { class: 'sc-padlock' }, icon('lock')));
    });
    const strip = h('div', { class: 'sc-strip', role: 'listbox', 'aria-label': 'Skins' }, cards);
    const info = h('div', { class: 'card sc-info' });
    const refresh = id => { this.scSkin = id; this.locker(); };
    const equip = s => { S.eq.skin = s.id; Progress.save(); Sound.tick(); Haptics.buzz(12); this.toast(`${s.name} equipped`, 'sun', 'check'); refresh(s.id); };
    const showInfo = () => {
      const s = list[cur], u = skinUnlock(s, shop), on = S.eq.skin === s.id, rar = RARITY[s.rarity];
      rarTag.textContent = rar.name; rarTag.style.background = rar.color;
      stageEl.classList.toggle('is-locked', !u.own); lockTag.hidden = u.own;
      chips.forEach(c => c.setAttribute('aria-pressed', String(c.dataset.g === groupOf(s))));
      cards.forEach((c, i) => c.classList.toggle('is-center', i === cur));
      let how;
      if (u.own) how = h('div', { class: 'sc-how' }, h('span', { class: 'sc-ok' }, icon('check')), h('div', { class: 'grow' }, h('div', { class: 't1' }, on ? 'Equipped' : 'Unlocked'), h('div', { class: 't2' }, s.sig ? u.note : on ? 'This is the skin you play as.' : 'Yours to wear. Tap Equip, or tap the card in the middle.')));
      else {
        const [n, goal, unit] = u.prog || [0, 1, ''];
        how = h('div', { class: 'sc-how' }, icon(u.icon, 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, u.head), h('div', { class: 't2' }, u.how),
          u.prog ? [h('div', { class: 'bar bar--sun' }, h('i', { style: { width: clamp(n / goal * 100, 0, 100) + '%' } })), h('div', { class: 'sc-num' }, `${fmtNum(n)}${unit} / ${fmtNum(goal)}${unit}`)] : null));
      }
      let act = null;
      if (u.own) act = h('button', { class: 'btn btn--sun btn--wide', disabled: on, onclick: () => equip(s) }, icon('check'), on ? 'Equipped' : 'Equip');
      else if (u.deal) {
        const p = u.deal.price, cost = p.gems ? `${fmtNum(p.gems)} gems` : `${fmtNum(p.coins)} coins`, can = p.gems ? S.gems >= p.gems : S.coins >= p.coins;
        act = h('div', { class: 'row' }, h('button', { class: 'btn btn--sun', style: { flex: 1 }, disabled: !can, onclick: () => { if (Progress.buyShop(u.deal)) { Sound.reveal(s.rarity); this.toast(`${s.name} is yours`, 'sun', 'check'); refresh(s.id); } } }, icon(p.gems ? 'gem' : 'coin'), `Buy for ${cost}`),
          h('button', { class: 'btn', disabled: S.shards < u.cost, onclick: () => craft(s) }, icon('shard'), fmtNum(u.cost)));
      } else if (u.kind === 'loot') act = h('button', { class: 'btn btn--wide', disabled: S.shards < u.cost, onclick: () => craft(s) }, icon('shard'), `Craft for ${fmtNum(u.cost)} shards`);
      info.replaceChildren(...[h('div', { class: 'sc-top' }, h('div', { class: 'sc-name' }, s.name), h('div', { class: 'sc-count' }, `${cur + 1} of ${list.length}`)),
        how, !u.own && u.note ? h('p', { class: 'sc-note' }, u.note) : null, act].filter(Boolean));
      stage.set(s, s.sig ? s.sig.trail : S.eq.trail);
    };
    const craft = s => { if (Progress.craft('skin', s.id)) { Sound.reveal(s.rarity); this.toast(`Crafted ${s.name}`, 'sun', 'check'); refresh(s.id); } };
    // scale cards by their distance from the middle; whichever is closest is the one on stage
    const update = () => {
      rafId = 0;
      const mid = strip.scrollLeft + strip.clientWidth / 2;
      let best = 0, bd = Infinity;
      for (let i = 0; i < cards.length; i++) {
        const c = cards[i], d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid), n = Math.min(1.6, d / (c.offsetWidth + 10));
        if (d < bd) { bd = d; best = i; }
        c.style.transform = `scale(${(1.14 - n * 0.2).toFixed(3)})`; c.style.opacity = (1 - n * 0.28).toFixed(2);
      }
      if (best !== cur) { cur = best; this.scSkin = list[cur].id; showInfo(); if (ready) Sound.tick(); }
    };
    strip.addEventListener('scroll', () => { if (!rafId) rafId = requestAnimationFrame(update); }, { passive: true });
    const onKey = e => {
      if (!strip.isConnected) { document.removeEventListener('keydown', onKey); return; }
      if (!this.modalEl.hidden || (e.target && e.target.closest && e.target.closest('input, textarea')) || this.tab !== 'locker') return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); go(cur + (e.key === 'ArrowLeft' ? -1 : 1)); }
    };
    document.addEventListener('keydown', onKey);
    setTimeout(() => {
      if (!strip.isConnected) return;
      go(Math.max(0, list.findIndex(s => s.id === (this.scSkin || S.eq.skin))), false);
      ready = true; stage.start();
    }, 0);
    return h('div', { class: 'showcase' }, stageEl, strip, info, h('div', { class: 'sc-jump', 'aria-label': 'Jump to a group' }, chips));
  },
  itemTile(kind, it, art, owned, on) {
    const t = h('button', { class: 'item' + (owned ? '' : ' is-locked') + (on ? ' is-on' : ''), 'aria-label': it.name, onclick: () => {
      const S = Progress.S;
      if (owned) {
        if (kind === 'skin') S.eq.skin = it.id; else if (kind === 'trail') S.eq.trail = it.id; else S.eq.death = it.id;
        Progress.save(); Sound.tick(); this.locker(); return;
      }
      this.itemModal(kind, it);
    } }, rarityDot(it.rarity), art, h('div', { class: 'nm' }, it.name));
    if (!owned) t.append(h('span', { class: 'lock' }, icon('lock')));
    return t;
  },
  itemModal(kind, it) {
    const S = Progress.S, cost = RARITY[it.rarity].craft;
    const sig = kind === 'skin' ? it.sig : kind === 'trail' && it.sig ? SKIN[it.sig].sig : null;
    const art = kind === 'skin' ? SkinArt.preview(it, 110) : kind === 'trail' ? trailPreview(it.id, sig ? sig.land : skinColor(SKIN[S.eq.skin] || SKIN['c-3']), 110) : deathPreview(it.id, 110);
    const set = sig ? h('div', { class: 'card' }, SkinArt.preview(SKIN[sig.id], 54), turfPreview(SKIN[sig.id], 54), trailPreview(sig.trail, sig.land, 54),
      h('div', { class: 'grow' }, h('div', { class: 't1' }, `${sig.name} signature set`), h('div', { class: 't2' }, `Skin, ${TRAIL[sig.trail].name} trail and its own territory style. Players only.`))) : null;
    this.modal([h('div', { style: { display: 'flex', justifyContent: 'center' } }, art), h('h2', { style: { textAlign: 'center' } }, it.name),
      h('p', { style: { textAlign: 'center', color: RARITY[it.rarity].color, fontWeight: 900, WebkitTextStroke: '0' } }, RARITY[it.rarity].name), set,
      it.earned || it.sig ? h('p', { style: { textAlign: 'center' } }, `How to get it: ${it.earned || SKIN[it.sig].earned}.`) : h('p', { style: { textAlign: 'center' } }, `Find it in capsules or the daily shop, or craft it with ${fmtNum(cost)} shards. You have ${fmtNum(S.shards)}.`),
      it.earned || it.sig ? null : h('button', { class: 'btn btn--sun btn--wide', disabled: S.shards < cost, onclick: () => { if (Progress.craft(kind, it.id)) { Sound.reveal(it.rarity); this.toast(`Crafted ${it.name}`, 'sun', 'check'); this.closeModal(); this.locker(); } } }, icon('shard'), `Craft for ${fmtNum(cost)}`),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Close')]);
  },
  loadout() {
    const S = Progress.S, slots = Progress.perkSlots();
    const ab = h('div', { class: 'news' }, Object.entries(ABILITIES).map(([id, a]) => {
      const ok = Progress.abilityUnlocked(id), on = S.eq.ability === id;
      return h('button', { class: 'card card--btn', style: on ? { background: 'var(--sun)' } : null, onclick: () => { if (!ok) return this.toast(`${a.name} unlocks at level ${a.unlock}`, '', 'lock'); S.eq.ability = id; Progress.save(); this.locker(); } },
        icon(ok ? id : 'lock', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, a.name, h('span', { class: 'muted', style: { fontSize: '13px', marginLeft: '8px' } }, `${a.cd}s cooldown`)), h('div', { class: 't2' }, ok ? a.desc : `Unlocks at level ${a.unlock}`)));
    }));
    const perks = h('div', { class: 'news' }, Object.entries(PERKS).map(([id, p]) => {
      const ok = Progress.perkUnlocked(id), on = S.eq.perks.includes(id);
      return h('button', { class: 'card card--btn', style: on ? { background: 'var(--mint)' } : null, onclick: () => {
        if (!ok) return this.toast(`${p.name} unlocks at level ${p.unlock}`, '', 'lock');
        if (on) S.eq.perks = S.eq.perks.filter(x => x !== id);
        else { if (!slots) return this.toast(`Your first perk slot opens at level ${UNLOCKS.perkSlots[0]}`, '', 'lock'); if (S.eq.perks.length >= slots) S.eq.perks.shift(); S.eq.perks.push(id); }
        Progress.save(); this.locker();
      } }, ok ? icon(on ? 'check' : 'star') : icon('lock'), h('div', { class: 'grow' }, h('div', { class: 't1' }, p.name), h('div', { class: 't2' }, ok ? p.desc : `Unlocks at level ${p.unlock}`)));
    }));
    return [h('h2', { class: 'h3' }, 'Ability'), h('p', { class: 'lead' }, 'One active move on the big round button, or Space on a keyboard.'), ab,
      h('h2', { class: 'h3' }, `Perks (${S.eq.perks.length} of ${slots} slots)`), h('p', { class: 'lead' }, slots < 3 ? `More slots open at levels ${UNLOCKS.perkSlots.filter(l => l > S.level).join(' and ')}. Rooms with fair play on switch perks off.` : 'Rooms with fair play on switch perks off.'), perks];
  },

  // ---------- shop ----------
  shop() {
    const S = Progress.S;
    const cap = (type, name, desc, price, ic) => h('div', { class: 'card' }, icon(ic, 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, name), h('div', { class: 't2' }, desc)),
      h('div', { style: { display: 'flex', flexDirection: 'column', gap: '6px' } },
        h('button', { class: 'btn btn--small', onclick: () => { if (Progress.buyCapsule(type)) { Sound.coin(); this.shop(); } else this.toast(type === 'basic' ? 'Not enough coins yet' : 'Not enough gems yet'); } }, price),
        h('button', { class: 'btn btn--sun btn--small', disabled: S.capsules[type] <= 0, onclick: () => this.openCapsule(type) }, `Open (${S.capsules[type]})`)));
    const deals = Progress.shopToday().map(it => {
      const art = it.kind === 'skin' ? SkinArt.preview(it.item, 54) : it.kind === 'trail' ? trailPreview(it.item.id, (SKIN[S.eq.skin] || SKIN['c-3']).a, 54) : deathPreview(it.item.id, 54);
      return h('div', { class: 'card' }, art, h('div', { class: 'grow' }, h('div', { class: 't1' }, it.item.name), h('div', { class: 't2', style: { color: RARITY[it.item.rarity].color } }, RARITY[it.item.rarity].name + ' ' + (it.kind === 'death' ? 'pop' : it.kind))),
        it.owned ? h('span', { class: 'tag' }, 'Owned') : h('button', { class: 'btn btn--small', onclick: () => { if (Progress.buyShop(it)) { Sound.reveal(it.item.rarity); this.toast(`${it.item.name} is yours`, 'sun', 'check'); this.shop(); } else this.toast('Not enough to buy that yet'); } }, it.price.gems ? icon('gem') : icon('coin'), fmtNum(it.price.gems || it.price.coins)));
    });
    this.page('Shop', [
      cap('basic', 'Capsule', 'Any skin, trail or pop. Every 10th capsule is Epic or better.', [icon('coin'), '300'], 'capsule'),
      cap('deluxe', 'Deluxe capsule', 'Rare or better, with a 15% shot at Legendary or Mythic.', [icon('gem'), '40'], 'capsule2'),
      h('h2', { class: 'h3' }, 'Today only'), h('p', { class: 'lead' }, 'New picks every day at midnight.'), deals,
      h('div', { class: 'card' }, icon('shard', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `${fmtNum(S.shards)} shards`), h('div', { class: 't2' }, 'Duplicates turn into shards. Spend them in the Locker to craft the exact item you want.'))),
    ]);
  },
  openCapsule(type) {
    const r = Progress.openCapsule(type);
    if (!r) return;
    const col = RARITY[r.rarity].color;
    const art = r.kind === 'skin' ? SkinArt.preview(r.item, 120) : r.kind === 'trail' ? trailPreview(r.item.id, (SKIN[Progress.S.eq.skin] || SKIN['c-3']).a, 120) : deathPreview(r.item.id, 120);
    Sound.reveal(r.rarity); Haptics.buzz([20, 40, 30]);
    this.modal([h('div', { class: 'capsule-stage' },
      h('div', { class: 'glow', style: { background: `radial-gradient(circle, ${rgba(col, 0.55)} 0%, ${rgba(col, 0)} 70%)` } }, art),
      h('h2', null, r.item.name), h('p', { style: { color: col, fontWeight: 900 } }, `${RARITY[r.rarity].name} ${r.kind === 'death' ? 'pop' : r.kind}`),
      h('p', { class: 'muted' }, r.dupe ? `Already yours, so it became ${r.shards} shards.` : 'New! Equip it from the Locker.')),
      h('div', { class: 'row' }, !r.dupe ? h('button', { class: 'btn btn--sun', onclick: () => { const S = Progress.S; if (r.kind === 'skin') S.eq.skin = r.item.id; else if (r.kind === 'trail') S.eq.trail = r.item.id; else S.eq.death = r.item.id; Progress.save(); this.closeModal(); this.toast('Equipped', 'sun', 'check'); } }, 'Equip') : null,
        Progress.S.capsules[type] > 0 ? h('button', { class: 'btn', onclick: () => this.openCapsule(type) }, `Open another (${Progress.S.capsules[type]})`) : h('button', { class: 'btn', onclick: () => this.closeModal() }, 'Done'))]);
    this.onModalClose = () => { if (this.tab === 'shop') this.shop(); };
  },

  // ---------- quests / season / achievements ----------
  quests() {
    const S = Progress.S;
    Progress.refreshDaily();
    const qcard = (q, list, i) => h('div', { class: 'card' }, icon(q.claimed ? 'check' : q.done ? 'star' : 'scroll', 'ico ico--lg'),
      h('div', { class: 'grow' }, h('div', { class: 't1' }, Progress.questText(q)), h('div', { class: 't2' }, `${fmtNum(q.prog)} / ${fmtNum(q.n)}. Reward: ${q.coins} coins${q.gems ? `, ${q.gems} gems` : ''}, ${q.sxp} season XP`), h('div', { class: 'bar' }, h('i', { style: { width: (q.prog / q.n * 100) + '%' } }))),
      q.done && !q.claimed ? h('button', { class: 'btn btn--sun btn--small', onclick: () => { const r = Progress.claimQuest(list, i); if (r) { Sound.coin(); this.toast(`+${r.coins} coins`, 'sun', 'coin'); } this.quests(); } }, 'Claim')
        : list === 'list' && !q.done && S.quests.rerolls > 0 ? h('button', { class: 'btn btn--icon btn--small', 'aria-label': 'Swap quest', onclick: () => { Progress.reroll(i); this.quests(); } }, icon('refresh')) : null);
    const got = Math.floor(S.season.xp / SEASON_XP);
    const track = h('div', { class: 'track' }, Array.from({ length: SEASON_TIERS }, (_, k) => {
      const t = k + 1, r = seasonReward(t), claimed = S.season.claimed.includes(t), ready = t <= got && !claimed;
      const label = r.skin ? SKIN[r.skin].name : r.deluxe ? 'Deluxe capsule' : r.basic ? 'Capsule' : r.gems ? `${r.gems} gems` : `${r.coins} coins`;
      const art = r.skin ? SkinArt.preview(SKIN[r.skin], 40) : icon(r.deluxe ? 'capsule2' : r.basic ? 'capsule' : r.gems ? 'gem' : 'coin', 'ico ico--lg');
      return h('button', { class: 'tier' + (ready ? ' is-ready' : claimed ? ' is-claimed' : t > got ? ' is-locked' : ''), onclick: () => { if (!ready) return; Progress.claimSeason(t); Sound.coin(); this.toast(`Claimed ${label}`, 'sun', 'check'); this.quests(); } }, h('span', { class: 'n' }, 'Tier ' + t), art, label);
    }));
    const achDone = ACHIEVEMENTS.filter(a => S.ach[a.id]).length;
    const streak = S.streak.count;
    this.page('Quests', [
      h('div', { class: 'card' }, icon('calendar', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `${streak}-day login streak`), h('div', { class: 't2' }, 'Come back each day. Day 7 drops a Deluxe capsule, then the cycle restarts.')),
        h('div', { style: { display: 'flex', gap: '3px' } }, Array.from({ length: 7 }, (_, k) => h('i', { style: { width: '10px', height: '22px', borderRadius: '4px', border: '2px solid ' + INK, background: k < ((streak - 1) % 7) + 1 ? 'var(--mint)' : 'var(--lilac)' } })))),
      h('h2', { class: 'h3' }, 'Daily quests'), S.quests.list.map((q, i) => qcard(q, 'list', i)),
      h('h2', { class: 'h3' }, 'Weekly quests'), S.quests.weekly.map((q, i) => qcard(q, 'weekly', i)),
      h('h2', { class: 'h3' }, `Season track: ${got} of ${SEASON_TIERS} tiers`), h('p', { class: 'lead' }, `Every match and quest earns season XP. This season ends in ${seasonEnds()} days. Tier 20 and tier 40 are skins you can only get here.`),
      h('div', { class: 'bar bar--sun' }, h('i', { style: { width: (S.season.xp % SEASON_XP) / SEASON_XP * 100 + '%' } })), track,
      h('h2', { class: 'h3' }, `Achievements: ${achDone} of ${ACHIEVEMENTS.length}`),
      ACHIEVEMENTS.map(a => h('div', { class: 'card', style: S.ach[a.id] ? null : { opacity: 0.72 } }, icon(S.ach[a.id] ? 'trophy' : 'lock', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, a.name), h('div', { class: 't2' }, [a.desc].concat(a.sig ? [`Unlocks the ${a.sig.name} signature set`] : [], a.title ? [`Unlocks the "${TITLE[a.title].name}" title`] : []).join('. ') + '.')), h('span', { class: 'pill' }, icon('gem'), a.gems))),
    ]);
  },

  // ---------- profile ----------
  profile() {
    const S = Progress.S, st = S.stats;
    const stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
    const nem = S.nemeses.length ? S.nemeses.map(n => h('div', { class: 'card' }, SkinArt.preview(SKIN[n.skin] || SKIN['c-0'], 46), h('div', { class: 'grow' }, h('div', { class: 't1' }, `${n.name} ${n.title}`), h('div', { class: 't2' }, `${BOT_TIERS[n.tier].name}. Has cut you ${n.wins} time${n.wins > 1 ? 's' : ''}. Bounty: ${8 * n.rank} gems.`)), h('div', { style: { display: 'flex' } }, Array.from({ length: n.rank }, () => icon('skull')))))
      : [h('p', { class: 'lead' }, 'Bots that cut you can become nemeses. They come back stronger and hunt you, with a gem bounty on their head.')];
    const asc = Progress.canAscend()
      ? h('div', { class: 'card', style: { background: 'var(--sun)' } }, icon('crown', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, 'Ascend'), h('div', { class: 't2' }, 'Reset to level 1 and keep everything else. You get +10% XP and coins for good, 50 gems, the Ascendant skin and a new title.')), h('button', { class: 'btn btn--small', onclick: () => this.confirm('Ascend now?', 'Your level goes back to 1. Unlocks, skins, coins and stars stay.', 'Ascend', () => { Progress.ascend(); Sound.levelUp(); this.profile(); }) }, 'Ascend'))
      : h('div', { class: 'card' }, icon('crown', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, S.asc ? `Ascension ${S.asc}` : 'Ascension'), h('div', { class: 't2' }, `At level ${MAX_LEVEL} you can ascend for a permanent bonus. ${S.asc ? `Current bonus: +${S.asc * 10}%.` : ''}`)));
    this.page('Profile', [
      h('div', { class: 'card' }, SkinArt.preview(SKIN[S.eq.skin] || SKIN['c-3'], 64), h('div', { class: 'grow' }, h('div', { class: 't1', style: { fontSize: '20px' } }, Game.playerName()), h('div', { class: 't2' }, `Level ${S.level}${S.level < MAX_LEVEL ? `, ${fmtNum(S.xp)} / ${fmtNum(xpNeed(S.level))} XP` : ''}`), h('div', { class: 'bar bar--sun' }, h('i', { style: { width: (S.level >= MAX_LEVEL ? 100 : S.xp / xpNeed(S.level) * 100) + '%' } }))),
        h('button', { class: 'btn btn--small', onclick: () => this.nameModal() }, 'Rename')),
      S.flags.tampered ? h('div', { class: 'card', style: { background: 'var(--gum)', color: '#fff' } }, h('div', { class: 'grow' }, h('div', { class: 't1' }, 'This save failed its integrity check'), h('div', { class: 't2', style: { color: '#fff' } }, 'It was edited outside the game, so rewards are halved and friends see it as unverified.'))) : null,
      asc,
      h('h2', { class: 'h3' }, 'Stats'),
      h('div', { class: 'stat-grid' }, stat(fmtNum(st.games), 'Matches'), stat(fmtNum(st.wins), 'Wins'), stat(fmtPct(st.bestPct), 'Best land'), stat(fmtNum(st.kills), 'Trails cut'), stat(fmtNum(st.captures), 'Loops closed'), stat(fmtNum(st.cells), 'Cells claimed'), stat('x' + st.bestCombo, 'Best combo'), stat(fmtTime(st.longestLife), 'Longest life'), stat(fmtTime(st.time), 'Time played'), stat(String(Progress.totalStars()), 'Conquest stars'), stat(fmtNum(st.coinsEarned), 'Coins earned'), stat(String(st.nemesisKills), 'Nemeses beaten')),
      h('h2', { class: 'h3' }, 'Nemeses'), nem,
      h('h2', { class: 'h3' }, 'Your save'),
      h('p', { class: 'lead' }, 'Progress lives on this device. Copy a save code to move it between the website, the offline file and other devices.'),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => this.exportModal() }, icon('copy'), 'Save code'), h('button', { class: 'btn', onclick: () => this.importModal() }, icon('download'), 'Load code')),
      h('button', { class: 'btn btn--gum', onclick: () => this.confirm('Erase all progress?', 'This deletes your level, coins, skins and stars on this device. It cannot be undone.', 'Erase everything', () => { Progress.reset(); this.go('play'); }) }, 'Erase progress'),
      h('p', { class: 'lead', style: { opacity: 0.8, fontSize: '13px' } }, `LASSO v${VERSION}`),
    ]);
  },
  nameModal(first) {
    const S = Progress.S;
    const inp = h('input', { type: 'text', maxlength: '14', value: S.name || '', placeholder: 'Your name', 'aria-label': 'Name', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false' });
    const done = () => { S.name = cleanName(inp.value || ('Player' + Math.floor(Math.random() * 900 + 100))); Progress.save(); this.closeModal(); this.render(); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') done(); });
    this.modal([h('h2', null, first ? 'Welcome to LASSO' : 'Your name'),
      first ? h('p', null, 'Leave your land to draw a trail. Come back to claim everything inside the loop. If a rival runs right through your trail before you get home, you pop. Crossing your own trail is fine.') : null,
      h('label', { class: 'field' }, 'Name shown above your head', inp),
      h('button', { class: 'btn btn--sun btn--wide', onclick: done }, first ? "Let's go" : 'Save')], !first);
    setTimeout(() => inp.focus(), 50);
  },
  exportModal() {
    const code = Store.exportCode(Progress.S);
    const ta = h('textarea', { readonly: true, 'aria-label': 'Save code' }); ta.value = code;
    this.modal([h('h2', null, 'Save code'), h('p', null, 'Paste this into Load code on another device or in the offline file.'), h('label', { class: 'field' }, ta),
      h('button', { class: 'btn btn--sun btn--wide', onclick: async () => { try { await navigator.clipboard.writeText(code); this.toast('Save code copied', 'sun', 'check'); } catch (e) { ta.select(); document.execCommand('copy'); this.toast('Save code copied', 'sun', 'check'); } } }, icon('copy'), 'Copy'),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Close')]);
  },
  importModal() {
    const ta = h('textarea', { 'aria-label': 'Save code', placeholder: 'LASSO1:...' });
    const err = h('p', { style: { color: '#d63a7a', fontWeight: 900 } });
    this.modal([h('h2', null, 'Load a save code'), h('p', null, 'This replaces the progress on this device with the progress in the code.'), h('label', { class: 'field' }, ta), err,
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => { try { const d = Store.importCode(ta.value); Progress.replace(d); this.closeModal(); this.toast('Save loaded', 'sun', 'check'); this.go('play'); } catch (e) { err.textContent = e.message || 'That code could not be read.'; } } }, 'Load'),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Cancel')]);
  },
  confirm(title, text, yes, fn) {
    this.modal([h('h2', null, title), h('p', null, text), h('button', { class: 'btn btn--gum btn--wide', onclick: () => { this.closeModal(); fn(); } }, yes), h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Cancel')]);
  },

  // ---------- settings ----------
  settings() {
    const st = Progress.S.settings;
    const save = () => { Progress.save(); Game.applySettings(); };
    const toggle = (label, key) => { const t = h('input', { type: 'checkbox', class: 'toggle', 'aria-label': label }); t.checked = !!st[key]; t.addEventListener('change', () => { st[key] = t.checked; save(); }); return h('label', { class: 'set-row' }, label, t); };
    const range = (label, key, min, max, step) => { const r = h('input', { type: 'range', min, max, step, 'aria-label': label }); r.value = st[key]; r.addEventListener('input', () => { st[key] = Number(r.value); save(); }); return h('label', { class: 'set-row' }, label, r); };
    const seg = (label, key, opts) => h('div', { class: 'field' }, label, h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: 'chip', 'aria-pressed': String(st[key] === v), onclick: () => { st[key] = v; save(); this.settings(); } }, l))));
    this.modal([h('h2', null, 'Settings'),
      range('Sound effects', 'sfx', 0, 1, 0.05), toggle('Music', 'musicOn'), range('Music volume', 'music', 0, 1, 0.05), toggle('Vibration', 'haptics'),
      seg('Touch steering', 'controls', [['float', 'Drag anywhere'], ['fixed', 'Fixed stick'], ['tap', 'Tap sides']]),
      range('Stick size', 'stickSize', 0.7, 1.5, 0.05), seg('Stick look', 'stickLook', [['faint', 'Faint'], ['bold', 'Bold'], ['hidden', 'Hidden']]), toggle('Left-handed buttons', 'leftHanded'), toggle('Second finger uses ability', 'twoFinger'),
      seg('Bot difficulty', 'difficulty', [['chill', 'Chill'], ['normal', 'Normal'], ['spicy', 'Spicy'], ['brutal', 'Brutal']]),
      seg('Bot aggression', 'botAggro', [['calm', 'Calm'], ['normal', 'Normal'], ['fierce', 'Fierce']]),
      seg('Bots per arena', 'arenaBots', [[8, '8'], [14, '14'], [20, '20'], [26, '26']]),
      h('p', { class: 'muted', style: { fontSize: '13px', margin: '-4px 0 0' } }, 'Calm: one bot at a time may chase you. Fierce: up to three, and they go for cuts more often.'),
      seg('Graphics', 'quality', [['auto', 'Auto'], ['high', 'High'], ['mid', 'Medium'], ['low', 'Low']]),
      toggle('Reduce motion', 'reducedMotion'),
      h('p', { class: 'muted', style: { fontSize: '13px' } }, 'Keyboard: arrows or WASD to steer, Space for your ability, Esc to pause. With a mouse, the head follows the pointer and a click uses your ability.'),
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => this.closeModal() }, 'Done')]);
  },

  // ---------- friends / lobby ----------
  friends() {
    const S = Progress.S;
    const codeIn = h('input', { type: 'text', class: 'code-input', maxlength: '5', placeholder: 'CODE', 'aria-label': 'Room code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
    const join = () => { const c = NET.cleanCode(codeIn.value); if (c.length !== 5) return this.toast('Room codes have 5 letters'); Game.joinRoom(c); };
    codeIn.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
    const offline = navigator.onLine === false;
    const status = h('div');
    const list = h('div', { class: 'panel arenas pools', 'aria-live': 'off' });
    const saved = h('div');
    const modeName = id => MODES[id] ? MODES[id].name : '';
    const mapName = id => id === 'random' ? 'a random map' : (MAPS.find(m => m.id === id) || { name: 'a mystery map' }).name;
    const star = (code, name) => {
      const on = Progress.isSaved(code);
      return h('button', { class: 'pool-star', 'aria-pressed': String(on), 'aria-label': on ? `Remove ${name} from saved rooms` : `Save ${name}`, onclick: e => { e.stopPropagation(); Progress.saveRoom(code, name, !Progress.S.pools.some(p => p.code === code)); draw(); } }, icon(on ? 'star' : 'starOff'));
    };
    const row = r => h('div', { class: 'arena pool' },
      star(r.code, r.name),
      h('div', { class: 'grow' }, h('div', { class: 't1' }, r.name || `Room ${r.code}`, r.pool ? h('span', { class: 'tag', style: { marginLeft: '8px' } }, 'Always on') : null),
        h('div', { class: 't2' }, r.pool ? (r.players ? `Arena rounds, back to back. ${r.players} of ${r.max || 8} people, bots in the other seats.` : 'Nobody in yet. Join and the bots start up around you.')
          : `${modeName(r.mode)} on ${mapName(r.map)}. ${r.players} of ${r.max || 8} people${r.bots ? ' plus bots' : ''}, ${r.state === 'playing' ? 'playing now' : 'in the lobby'}.`)),
      h('button', { class: 'btn btn--small btn--sun', disabled: r.players >= (r.max || 8), onclick: () => Game.joinRoom(r.code) }, r.players >= (r.max || 8) ? 'Full' : 'Join'));
    const draw = () => {
      if (!list.isConnected && list.dataset.drawn) return;
      list.dataset.drawn = '1';
      const st = Online.state;
      status.replaceChildren(st === 'open' || st === 'connecting' || st === 'idle' ? '' : h('div', { class: 'card', style: { background: 'var(--sun)' } }, icon('wifi', 'ico ico--lg'), h('div', { class: 'grow' },
        h('div', { class: 't1' }, offline ? 'You are offline' : Online.why === 'version' ? 'This copy of LASSO is out of date' : 'The LASSO server is out of reach'),
        h('div', { class: 't2' }, offline ? 'Phones next to you can still play together with a nearby party. Create room starts a match with bots in every seat.'
          : Online.why === 'version' ? 'Refresh the page (or download the offline file again) to play in online rooms. Until then, rooms are hosted on your device.'
            : 'Rooms are hosted on your device instead, peer to peer, and public rooms are off until the server is back.')),
        offline ? null : h('button', { class: 'btn btn--small', onclick: () => { Online.why = ''; Online.connect().then(() => Online.watch(true)); draw(); } }, icon('refresh'), 'Retry')));
      const rooms = Online.rooms;
      if (st === 'open') list.replaceChildren(...(rooms.length ? rooms.map(row) : [h('div', { class: 'arena' }, h('b', { class: 'n' }, icon('users')), h('div', { class: 'grow' }, h('div', { class: 't1' }, 'No public rooms right now'), h('div', { class: 't2' }, 'Host one below and switch it to Public.')))]));
      else list.replaceChildren(h('div', { class: 'arena' }, h('b', { class: 'n' }, icon('wifi')), h('div', { class: 'grow' }, h('div', { class: 't1' }, st === 'connecting' || st === 'idle' ? 'Looking for public rooms...' : 'Public rooms are unavailable'), h('div', { class: 't2' }, st === 'connecting' || st === 'idle' ? 'Reaching the LASSO server' : 'They need the LASSO server.'))));
      // saved rooms: the ones you starred and the ones you opened yourself
      const mine = S.myRooms.map(r => ({ code: r.code, name: r.name, mine: r.token })), starred = S.pools.filter(p => !mine.some(m => m.code === p.code)).map(p => ({ code: p.code, name: p.name }));
      const all = mine.concat(starred);
      saved.replaceChildren(...(all.length ? [h('h2', { class: 'h3' }, 'Saved rooms'), h('div', { class: 'panel arenas pools' }, all.map(r => {
        const pk = Online.peeks.get(r.code), live = pk && pk.open;
        return h('div', { class: 'arena pool' },
          r.mine ? h('b', { class: 'n' }, icon('crown')) : star(r.code, r.name),
          h('div', { class: 'grow' }, h('div', { class: 't1' }, r.name || `Room ${r.code}`, h('span', { class: 'tag', style: { marginLeft: '8px' } }, r.code)),
            h('div', { class: 't2' }, st !== 'open' ? 'Needs the LASSO server' : !pk ? 'Checking...' : live ? `Open now: ${pk.players} of ${pk.max || 8} people` : pk.known ? (r.mine ? 'Asleep. Opening it wakes it up with you in charge.' : 'Asleep. Joining wakes it up.') : 'This room is gone')),
          st !== 'open' || (pk && !pk.known && !live) ? h('button', { class: 'btn btn--small', onclick: () => { Progress.forgetRoom(r.code); draw(); } }, 'Forget')
            : h('button', { class: 'btn btn--small btn--sun', onclick: () => r.mine ? Game.hostRoom({ keep: r.mine, pub: true, name: r.name }) : Game.joinRoom(r.code) }, r.mine ? 'Open' : 'Join'));
      }))] : []));
    };
    // host a room: private (code only) or public (listed for everyone)
    const hostOpt = { pub: false };
    const nameIn = h('input', { type: 'text', maxlength: '22', placeholder: `${Game.playerName()}'s room`, 'aria-label': 'Room name', autocomplete: 'off', spellcheck: 'false' });
    const nameField = h('label', { class: 'field', hidden: true }, 'Room name (everyone sees it)', nameIn);
    const vis = h('div', { class: 'seg' });
    const drawVis = () => vis.replaceChildren(...[[false, 'Private: code only'], [true, 'Public: listed']].map(([v, l]) => h('button', { class: 'chip', 'aria-pressed': String(hostOpt.pub === v), onclick: () => { hostOpt.pub = v; nameField.hidden = !v; drawVis(); } }, l)));
    drawVis();
    const create = () => {
      let name = '';
      if (hostOpt.pub) { name = cleanRoomName(nameIn.value || `${Game.playerName()}'s room`); if (!name) return this.toast('Pick a different room name'); }
      Game.hostRoom({ pub: hostOpt.pub, name });
    };
    const nearby = h('div', { class: 'panel', style: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' } }, h('h2', { style: { margin: 0, fontSize: '20px' } }, 'Nearby party'),
      h('p', { class: 'muted', style: { margin: 0 } }, 'No internet needed, even in airplane mode. Keep Wi-Fi on and share one Wi-Fi network or a phone hotspot. The captain shows a code, each friend scans it and shows a reply, the captain scans that, and bots fill the empty seats.'),
      h('div', { class: 'row' }, h('button', { class: 'btn btn--sun', onclick: () => Game.partyCaptain() }, icon('crown'), 'Be the captain'), h('button', { class: 'btn', onclick: () => this.partyJoinModal() }, icon('camera'), 'Join a captain')));
    const scr = this.page('Play with friends', [h('p', { class: 'lead' }, 'Rooms run on the LASSO server, so friends can join from any network: the website, a phone, or the offline file. Public rooms show up here for everyone.'), status,
      h('div', { class: 'panel', style: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' } }, h('h2', { style: { margin: 0, fontSize: '20px' } }, 'Join with a code'), h('label', { class: 'field' }, codeIn), h('button', { class: 'btn btn--sun btn--wide', onclick: join }, 'Join')),
      h('h2', { class: 'h3' }, 'Public rooms'), list, saved,
      h('div', { class: 'panel', style: { padding: '16px', display: 'flex', flexDirection: 'column', gap: '10px' } }, h('h2', { style: { margin: 0, fontSize: '20px' } }, 'Host a room'), h('p', { class: 'muted', style: { margin: 0 } }, 'Up to 8 people plus bots. You pick the game and start it.'), vis, nameField, h('button', { class: 'btn btn--sky btn--wide', onclick: create }, icon('users'), 'Create room')),
      nearby,
    ]);
    draw();
    // live list while this screen is open
    const off = Online.on(type => { if (!list.isConnected) { off(); Online.watch(false); return; } if (type === 'state' && Online.state === 'open') Online.peek(S.myRooms.map(r => r.code).concat(S.pools.map(p => p.code))); draw(); });
    if (!offline) Online.watch(true);
    const iv = setInterval(() => { if (!list.isConnected) { clearInterval(iv); off(); Online.watch(false); return; } if (Online.state === 'open') Online.peek(S.myRooms.map(r => r.code).concat(S.pools.map(p => p.code))); }, 8000);
    if (Online.state === 'open') Online.peek(S.myRooms.map(r => r.code).concat(S.pools.map(p => p.code)));
    return scr;
  },
  lobby() {
    const L = Game.roomInfo();
    if (!L) return this.go('friends');
    const boss = !!L.boss, near = !!L.near, settings = L.settings || {}, players = L.players || [], code = L.code || '';
    const meId = Game.client ? Game.client.me : null;
    const link = code && !near && location.protocol.startsWith('http') ? `${location.origin}${location.pathname}?room=${code}` : '';
    const share = async () => {
      const text = `Join my LASSO room: ${code}`;
      if (navigator.share && link) { try { await navigator.share({ title: 'LASSO', text, url: link }); return; } catch (e) { /* cancelled */ } }
      try { await navigator.clipboard.writeText(link || code); this.toast(link ? 'Invite link copied' : 'Room code copied', 'sun', 'check'); } catch (e) { this.toast(code); }
    };
    const bossWord = near ? 'Captain' : 'Host';
    const plist = h('div', { class: 'plist' }, players.map(p => h('div', { class: 'card' }, SkinArt.preview(SKIN[p.skin] || SKIN['c-0'], 40),
      h('div', { class: 'grow' }, h('div', { class: 't1' }, p.name, p.host ? h('span', { class: 'tag', style: { marginLeft: '8px' } }, bossWord) : null, p.id && p.id === meId ? h('span', { class: 'tag', style: { marginLeft: '8px', background: 'var(--sun)' } }, 'You') : null),
        h('div', { class: 't2' }, `Level ${p.level}${p.verified ? '' : ', unverified save'}${p.ping ? `, ${p.ping} ms` : ''}${p.away ? ', stepped away' : ''}`)),
      boss && !p.host && p.id && p.id !== meId ? h('button', { class: 'btn btn--small', onclick: () => Game.roomKick(p.id) }, 'Kick') : null)));
    const set = [];
    if (boss && !L.pool) {
      const s = settings;
      const seg = (label, key, opts) => h('div', { class: 'field' }, label, h('div', { class: 'seg' }, opts.map(([v, l]) => h('button', { class: 'chip', 'aria-pressed': String(s[key] === v), onclick: () => Game.roomSet(key, v) }, l))));
      set.push(seg('Mode', 'mode', MODE_ORDER.filter(m => m !== 'duel' && m !== 'arena').map(m => [m, MODES[m].name])),
        seg('Map', 'map', MAPS.filter(m => Progress.mapUnlocked(m)).map(m => [m.id, m.name]).concat([['random', 'Random']])),
        seg('Bots', 'bots', [[0, 'None'], [4, '4'], [8, '8'], [12, '12'], [16, '16']]),
        seg('Fair play', 'fair', [[true, 'On: no perks, everyone dashes'], [false, 'Off: perks and abilities']]));
    }
    const what = `${MODES[settings.mode] ? MODES[settings.mode].name : ''} on ${(MAPS.find(m => m.id === settings.map) || { name: 'a random map' }).name}`;
    const status = boss && !L.pool ? null : h('p', { class: 'lead' }, L.pool ? `${what}. Rounds start by themselves, and you drop straight in.` : L.state === 'playing' ? 'A match is running. You will drop in on the next tick.' : `Waiting for the ${bossWord.toLowerCase()}. ${what}, ${settings.bots || 0} bots.`);
    const where = near ? null : h('p', { class: 'muted lobby-where' }, L.p2p ? `Hosted on ${boss ? 'this device' : 'the host\'s device'}, peer to peer.${boss ? ' Keep LASSO open in front while you host.' : ''}` : `${L.pub ? 'Public room: listed for everyone.' : 'Private room: only people with the code can join.'} Runs on the LASSO server.`);
    const head = near ? [h('h1', { class: 'lobby-code sticker', style: { fontSize: '34px' } }, 'Nearby party'),
      h('p', { class: 'lead', style: { textAlign: 'center' } }, boss ? 'You are the captain. Add phones, pick the game, and everyone plays what you choose.' : 'Connected to the captain. They pick the game.'),
      boss ? h('button', { class: 'btn btn--sun btn--wide', onclick: () => this.partyAddModal() }, icon('camera'), 'Add a phone') : null]
      : [L.name ? h('p', { class: 'lead', style: { textAlign: 'center' } }, L.name) : h('p', { class: 'lead', style: { textAlign: 'center' } }, 'Room code'), h('h1', { class: 'lobby-code sticker' }, code), where,
        h('div', { class: 'row' }, h('button', { class: 'btn btn--sun', onclick: share }, icon('share'), link ? 'Share invite' : 'Copy code'),
          (L.pub || L.pool) && !L.p2p ? (Progress.S.myRooms.some(r => r.code === code) ? h('button', { class: 'btn', disabled: true }, icon('crown'), 'Your saved room')
            : h('button', { class: 'btn', 'aria-pressed': String(Progress.isSaved(code)), onclick: () => { Progress.saveRoom(code, L.name, !Progress.isSaved(code)); this.lobby(); } }, icon(Progress.isSaved(code) ? 'star' : 'starOff'), Progress.isSaved(code) ? 'Saved' : 'Save room')) : null)];
    this.page(null, [...head,
      status, h('h2', { class: 'h3' }, `Players (${players.length} of ${L.max || 8})`), plist, set,
      boss && !L.pool ? h('button', { class: 'btn btn--sun btn--play', disabled: L.state === 'playing', onclick: () => Game.roomStart() }, icon('play', 'ico ico--lg'), L.state === 'playing' ? 'Match running' : 'Start') : null,
      h('button', { class: 'btn btn--wide', onclick: () => { Game.leaveRoom(); this.go('friends'); } }, boss ? (near ? 'End party' : L.p2p ? 'Close room' : 'Leave room') : (near ? 'Leave party' : 'Leave room'))], { noTabs: true });
  },

  // ---------- nearby party (phone to phone) ----------
  codeBox(code) {
    const c = document.createElement('canvas'); c.className = 'qr';
    let ok = false;
    if (typeof QR !== 'undefined') { try { QR.toCanvas(c, QR.encode(code, { ecc: 'L' }), { scale: 6, margin: 3, dark: INK, light: '#ffffff' }); ok = true; } catch (e) { /* too long or no encoder: text only */ } }
    const send = async () => {
      if (navigator.share) { try { await navigator.share({ text: code }); return; } catch (e) { /* cancelled */ } }
      try { await navigator.clipboard.writeText(code); this.toast('Code copied', 'sun', 'check'); } catch (e) { this.toast('Select the code and copy it'); }
    };
    return h('div', { class: 'codebox' }, ok ? c : null, h('code', { class: 'sigtext' }, code),
      h('button', { class: 'btn btn--small', onclick: send }, icon(navigator.share ? 'share' : 'copy'), navigator.share ? 'Send as text' : 'Copy as text'));
  },
  pasteField(label, onText) {
    const ta = h('textarea', { class: 'sigpaste', rows: '2', placeholder: 'L1~...', 'aria-label': label, spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off' });
    return h('details', { class: 'paste' }, h('summary', null, label), ta, h('button', { class: 'btn btn--small', onclick: () => onText(ta.value.trim()) }, 'Use this code'));
  },
  stopScan() { if (this.scanStop) { const f = this.scanStop; this.scanStop = null; f(); } },
  // Live camera scanning: BarcodeDetector where the browser has it, our own decoder everywhere else.
  // Resolves to 'ok', 'denied' or 'nocam'.
  async scanInto(box, onText) {
    this.stopScan();
    let stream;
    try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }); }
    catch (e) {
      if (e && (e.name === 'NotAllowedError' || e.name === 'SecurityError')) return 'denied';
      try { stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); } catch (e2) { return e2 && e2.name === 'NotAllowedError' ? 'denied' : 'nocam'; }
    }
    if (!box.isConnected) { stream.getTracks().forEach(t => t.stop()); return 'ok'; }
    let live = true;
    const stop = () => { live = false; stream.getTracks().forEach(t => t.stop()); };
    this.scanStop = stop;
    const v = h('video', { playsinline: '', muted: '', class: 'scanvid' }); v.muted = true; v.playsInline = true; v.srcObject = stream;
    box.replaceChildren(v, h('div', { class: 'scanframe' }));
    try { await v.play(); } catch (e) { /* autoplay quirks: frames still arrive */ }
    let det = null;
    try { if ('BarcodeDetector' in window && (await BarcodeDetector.getSupportedFormats()).includes('qr_code')) det = new BarcodeDetector({ formats: ['qr_code'] }); } catch (e) { det = null; }
    const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
    const tick = async () => {
      if (!live) return;
      if (!box.isConnected) return stop();
      let txt = null;
      try {
        if (det) { const r = await det.detect(v); if (r.length) txt = r[0].rawValue; }
        else if (typeof QR !== 'undefined' && v.videoWidth) {
          const w = Math.min(720, v.videoWidth), hh = Math.round(v.videoHeight * w / v.videoWidth);
          cv.width = w; cv.height = hh; g.drawImage(v, 0, 0, w, hh);
          const r = QR.decode(g.getImageData(0, 0, w, hh)); if (r) txt = r.text;
        }
      } catch (e) { /* keep scanning */ }
      if (txt && txt.startsWith(Sig.V + '~')) { Haptics.buzz(20); this.stopScan(); onText(txt); return; }
      setTimeout(tick, det ? 120 : 180);
    };
    tick();
    return 'ok';
  },
  // read a QR code from a photo (the fallback when the page cannot open the camera itself)
  async decodePhoto(file) {
    let img = null;
    try { img = await createImageBitmap(file); } catch (e) {
      img = await new Promise(res => { const u = URL.createObjectURL(file), im = new Image(); im.onload = () => { URL.revokeObjectURL(u); res(im); }; im.onerror = () => res(null); im.src = u; });
    }
    if (!img) return null;
    try { if ('BarcodeDetector' in window) { const r = await new BarcodeDetector({ formats: ['qr_code'] }).detect(img); if (r.length) return r[0].rawValue; } } catch (e) { /* fall through */ }
    if (typeof QR === 'undefined') return null;
    const W = img.width, H = img.height;
    for (const side of [1000, 1400, 700]) {
      const k = Math.min(1, side / Math.max(W, H)), w = Math.round(W * k), hh = Math.round(H * k);
      const cv = document.createElement('canvas'); cv.width = w; cv.height = hh;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, hh);
      try { const r = QR.decode(g.getImageData(0, 0, w, hh)); if (r) return r.text; } catch (e) { /* try another size */ }
    }
    return null;
  },
  // A scanner block: asks for the camera plainly before the browser's prompt, starts right away when the
  // camera is already allowed, and always offers a photo or pasted text instead.
  scanner(onText, pasteLabel) {
    const box = h('div', { class: 'scanbox' }), note = h('p', { class: 'muted scanmsg' }, '');
    const gate = (msg, btn) => box.replaceChildren(h('div', { class: 'camgate' }, icon('camera', 'ico ico--lg'), h('p', null, msg), btn || null));
    const photoIn = h('input', { type: 'file', accept: 'image/*', capture: 'environment', hidden: '' });
    photoIn.addEventListener('change', async () => {
      const f = photoIn.files && photoIn.files[0]; photoIn.value = '';
      if (!f) return;
      note.textContent = 'Reading the photo...';
      const txt = await this.decodePhoto(f);
      if (txt && txt.startsWith(Sig.V + '~')) { note.textContent = ''; Haptics.buzz(20); onText(txt); }
      else note.textContent = 'No LASSO code in that photo. Get closer so the code fills most of the picture, and try again.';
    });
    const canLive = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && window.isSecureContext !== false;
    const start = async () => {
      gate('Starting the camera...');
      const r = await this.scanInto(box, onText);
      if (r === 'denied') gate('The camera is blocked for this page. Allow it in your browser\'s settings for this site, or take a photo of the code below.', h('button', { class: 'btn btn--small', onclick: start }, 'Try again'));
      else if (r === 'nocam') gate('No camera found. Take a photo or paste the code instead.');
    };
    if (!canLive) gate('This page cannot run the camera live (browsers often block it for a downloaded file). Take a photo of the code instead: it works the same.');
    else {
      gate('Scanning uses your camera. The picture stays on this phone: nothing is recorded or sent.', h('button', { class: 'btn btn--sun', onclick: start }, icon('camera'), 'Allow camera'));
      if (navigator.permissions && navigator.permissions.query) navigator.permissions.query({ name: 'camera' }).then(p => { if (p.state === 'granted' && box.isConnected && !this.scanStop) start(); }).catch(() => { /* not supported: keep the button */ });
    }
    return h('div', { class: 'scanner' }, box,
      h('button', { class: 'btn btn--small', style: { alignSelf: 'center' }, onclick: () => photoIn.click() }, icon('camera'), canLive ? 'Take a photo instead' : 'Take a photo of the code'),
      photoIn, note, this.pasteField(pasteLabel, t => onText(t)));
  },
  // Safari only shares a phone's local network address with a page that has camera access; a quick
  // camera grant fixes "no address" without keeping the camera on.
  async unlockLocal() {
    try { const st = await navigator.mediaDevices.getUserMedia({ video: true, audio: false }); st.getTracks().forEach(t => t.stop()); return true; } catch (e) { return false; }
  },
  netHint(e) {
    const m = e && e.message;
    if (m === 'nocand') return 'This phone has no local network. Turn Wi-Fi on (airplane mode is fine) and join the same Wi-Fi or phone hotspot as everyone else.';
    if (m === 'rtc') return 'This browser cannot connect phone to phone. Try Chrome or Safari.';
    if (m === 'full') return 'The party is full (8 players).';
    return null;
  },
  // joiner: scan the captain's code, then show your reply for the captain to scan
  partyJoinModal(msg) {
    const status = h('p', { class: 'muted', style: { textAlign: 'center', margin: 0 } }, msg || '');
    const cancel = h('button', { class: 'btn btn--wide', onclick: () => { Game.leaveNet(); this.closeModal(); } }, 'Cancel');
    const got = async txt => {
      status.textContent = 'Making your reply...';
      let code;
      try { code = await Game.partyJoin(txt); }
      catch (e) {
        if (e && e.message === 'nocand' && await this.unlockLocal()) { try { code = await Game.partyJoin(txt); } catch (e2) { e = e2; } }
        if (!code) return this.partyJoinModal(this.netHint(e) || 'That is not a captain code. On the captain\'s phone, tap Add a phone and scan the code it shows.');
      }
      this.stopScan();
      const wait = h('p', { class: 'muted', style: { textAlign: 'center', margin: 0 } }, 'Waiting for the captain to scan it...');
      this.modal([h('h2', null, 'Show the captain'), h('p', { class: 'lead' }, 'Step 2: hold this up so the captain can scan it.'), this.codeBox(code), wait, cancel], false);
      const c0 = Game.client;
      setTimeout(() => { if (Game.client === c0 && c0 && !c0.connected && wait.isConnected) wait.textContent = 'Not connected yet. Both phones need the same Wi-Fi or hotspot (no internet needed). If the captain already scanned this, cancel and start over.'; }, 40000);
    };
    this.modal([h('h2', null, 'Join a captain'), h('p', { class: 'lead' }, 'Step 1: scan the code on the captain\'s screen.'), this.scanner(got, 'Or paste the captain\'s code'), status, cancel], false);
  },
  // captain: show a code, then scan the reply from the phone that scanned it
  async partyAddModal(fresh) {
    this.modal([h('h2', null, 'Add a phone'), h('p', null, 'Making your code...')], false);
    let code;
    try { code = await Game.partyCode(fresh); }
    catch (e) {
      if (e && e.message === 'nocand' && await this.unlockLocal()) { try { code = await Game.partyCode(true); } catch (e2) { e = e2; } }
      if (!code) { this.modal([h('h2', null, 'Add a phone'), h('p', null, this.netHint(e) || 'Could not make a code. Try again.'), h('button', { class: 'btn btn--sun btn--wide', onclick: () => this.partyAddModal(true) }, 'Try again'), h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Close')]); return; }
    }
    const show = () => { this.stopScan(); this.modal([h('h2', null, 'Add a phone'),
      h('p', { class: 'lead' }, 'Step 1: on their phone, open Friends, tap Join a captain and scan this.'), this.codeBox(code),
      h('button', { class: 'btn btn--sun btn--wide', onclick: () => scanStep() }, icon('camera'), 'Step 2: scan their reply'),
      h('button', { class: 'btn btn--wide', onclick: () => this.closeModal() }, 'Close')]); };
    const scanStep = msg => {
      const status = h('p', { class: 'muted', style: { textAlign: 'center', margin: 0 } }, msg || '');
      const accept = async txt => {
        let cl;
        try { cl = await Game.partyAdd(txt); }
        catch (e) { return scanStep(e && e.message === 'gone' ? 'That reply belongs to an older code. Go back, let them scan your code again, then scan their new reply.' : 'That is not a reply code. Their phone shows it after scanning your code.'); }
        status.textContent = 'Connecting...';
        const iv = setInterval(() => {
          if (!Game.host || !Game.host.room.members.has(cl.id)) { clearInterval(iv); if (status.isConnected) status.textContent = 'That phone could not connect. Check you are on the same Wi-Fi or hotspot, then add it again.'; return; }
          if (cl.profile) {
            clearInterval(iv); if (status.isConnected) this.closeModal();
            this.toast(`${cl.profile.name} joined the party`, 'sun', 'check', true);
            if (Game.state !== 'play') this.lobby();
            Game.partyCode(true).catch(() => {}); // a fresh code ready for the next phone
          }
        }, 300);
      };
      this.modal([h('h2', null, 'Scan their reply'), h('p', { class: 'lead' }, 'Their phone now shows a code. Scan it to let them in.'), this.scanner(accept, 'Or paste their reply'), status,
        h('button', { class: 'btn btn--wide', onclick: show }, 'Back to my code')], false);
    };
    show();
  },

  // ---------- results ----------
  results(sum, rep, again) {
    const S = Progress.S;
    let head = sum.won ? (sum.reason === 'domination' ? 'Total domination!' : 'Victory!') : sum.place === 1 ? 'Top of the board' : sum.died && sum.killedBy ? `Cut by ${sum.killedBy.name}` : sum.died ? 'Popped!' : `${ordinal(sum.place)} place`;
    if (sum.mode === 'teams') head = sum.won ? 'Your team wins!' : 'Your team lost';
    if (sum.mode === 'arena') head = sum.won ? `You own Arena ${sum.arena}!` : sum.arenaWinner ? `${sum.arenaWinner} won the arena` : head;
    const sub = sum.mode === 'teams' ? `${TEAM_NAMES[sum.team] || ''} crew` : sum.died && sum.cause ? ({ self: 'You crossed your own trail.', hole: 'A black hole ate you.', storm: 'The storm caught you.', clash: 'Head-on crash.', swallowed: 'Your land was swallowed.', cut: 'A rival ran through your trail before you got home.', zap: 'Zapped by lightning.' }[sum.cause] || '') : `Finished ${ordinal(sum.place)} of ${sum.players}`;
    const stat = (v, l) => h('div', { class: 'stat' }, h('b', null, v), h('span', null, l));
    const news = [];
    for (const u of rep.levelUps) news.push(h('div', { class: 'card', style: { background: 'var(--sun)' } }, levelRing(u.level, 1), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Level ${u.level}!`), h('div', { class: 't2' }, [u.reward.coins ? `${u.reward.coins} coins` : null, u.reward.basic ? 'a capsule' : null, u.reward.deluxe ? 'a deluxe capsule' : null, u.reward.gems ? `${u.reward.gems} gems` : null].filter(Boolean).join(', ') + (u.unlocks.length ? `. Unlocked: ${u.unlocks.join(', ')}.` : '.')))));
    if (rep.conquest) news.push(h('div', { class: 'card' }, h('div', { style: { display: 'flex' } }, [0, 1, 2].map(k => icon(k < rep.conquest.stars ? 'star' : 'starOff', 'ico ico--lg'))), h('div', { class: 'grow' }, h('div', { class: 't1' }, rep.conquest.stars > rep.conquest.prev ? `${rep.conquest.stars} star${rep.conquest.stars > 1 ? 's' : ''}! New record` : rep.conquest.stars ? `${rep.conquest.stars} star${rep.conquest.stars > 1 ? 's' : ''}` : 'No stars this time'), h('div', { class: 't2' }, objectiveText(rep.conquest.node)))));
    if (rep.nemesis) {
      const n = rep.nemesis.nemesis;
      if (rep.nemesis.defeated) news.push(h('div', { class: 'card', style: { background: 'var(--mint)' } }, icon('skull', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `You beat your nemesis ${n.name} ${n.title}`), h('div', { class: 't2' }, `Bounty paid: ${rep.nemesis.reward.gems} gems and ${rep.nemesis.reward.coins} coins.`))));
      else news.push(h('div', { class: 'card', style: { background: 'var(--gum)', color: '#fff' } }, icon('skull', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, rep.nemesis.promoted ? `${n.name} ${n.title} grows stronger` : `${n.name} is now your nemesis`), h('div', { class: 't2', style: { color: '#fff' } }, `They will hunt you in future matches as a ${BOT_TIERS[n.tier].name} bot. Cut them to collect the bounty.`))));
    }
    if (rep.dailyBest) news.push(h('div', { class: 'card' }, icon('calendar', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, 'New daily best'), h('div', { class: 't2' }, `${fmtPct(sum.pct)} on today's map.`))));
    for (const q of rep.quests) news.push(h('div', { class: 'card' }, icon('scroll', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, (q.weekly ? 'Weekly quest done: ' : 'Quest done: ') + q.text), h('div', { class: 't2' }, 'Claim it in Quests.'))));
    for (const a of rep.achievements) news.push(h('div', { class: 'card' }, icon('trophy', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Achievement: ${a.name}`), h('div', { class: 't2' }, a.desc + (a.title ? `. New title: ${TITLE[a.title].name}.` : '.'))), h('span', { class: 'pill' }, icon('gem'), a.gems)));
    if (rep.seasonTiers.length) news.push(h('div', { class: 'card' }, icon('star', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Season tier ${rep.seasonTiers[rep.seasonTiers.length - 1]} reached`), h('div', { class: 't2' }, 'Claim your rewards in Quests.'))));
    for (const u of rep.unlocks) news.push(h('div', { class: 'card', style: { background: 'var(--sun)' } }, icon('star', 'ico ico--lg'), h('div', { class: 'grow' }, h('div', { class: 't1' }, `Unlocked: ${u}`))));
    const xpbar = h('i', { style: { width: '0%' } });
    const scr = h('div', { class: 'screen results' }, h('div', { class: 'veil', style: { background: 'rgba(79,124,240,.88)' } }),
      h('div', { class: 'scroll' }, h('div', { class: 'col' },
        h('h1', { class: 'res-head sticker' }, head), h('p', { class: 'res-sub' }, sub),
        h('div', { class: 'stat-grid' }, stat(fmtPct(sum.pct), 'Most land'), stat(String(sum.kills), 'Trails cut'), stat(String(sum.captures), 'Loops closed'), stat(fmtTime(sum.life), 'Longest life'), stat('x' + sum.combo, 'Best combo'), stat(fmtNum(sum.cells), 'Cells claimed')),
        h('div', { class: 'panel', style: { padding: '14px' } }, h('div', { style: { display: 'flex', justifyContent: 'space-between', fontWeight: 900 } }, h('span', null, `Level ${S.level}`), h('span', null, `+${rep.xp} XP`)), h('div', { class: 'bar bar--sun' }, xpbar)),
        h('div', { class: 'reward-row' }, coinPill('+' + rep.coins), rep.gems ? gemPill('+' + rep.gems) : null, rep.gold ? h('span', { class: 'pill' }, icon('star'), `${rep.gold} gold looped`) : null),
        h('div', { class: 'news' }, news),
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { this.tab = rep.conquest ? 'conquest' : 'play'; this.render(); } }, rep.conquest ? 'Map' : 'Home'), again ? h('button', { class: 'btn btn--sun', onclick: again }, icon('refresh'), 'Play again') : null))));
    this.mount(scr);
    requestAnimationFrame(() => requestAnimationFrame(() => { xpbar.style.width = (S.level >= MAX_LEVEL ? 100 : S.xp / xpNeed(S.level) * 100) + '%'; }));
    if (rep.levelUps.length) setTimeout(() => Sound.levelUp(), 350); else Sound.coin();
  },
  mpResults(m, again) {
    const rk = m.rank || [];
    const scr = h('div', { class: 'screen results' }, h('div', { class: 'veil', style: { background: 'rgba(79,124,240,.88)' } }),
      h('div', { class: 'scroll' }, h('div', { class: 'col' }, h('h1', { class: 'res-head sticker' }, 'Round over'),
        h('div', { class: 'news' }, rk.map((r, i) => h('div', { class: 'card' }, h('b', { style: { width: '26px', fontSize: '20px' } }, String(i + 1)), h('i', { style: { width: '18px', height: '18px', borderRadius: '5px', border: '3px solid ' + INK, background: r.color } }), h('div', { class: 'grow' }, h('div', { class: 't1' }, r.name)), h('b', null, fmtPct(r.pct))))),
        again)));
    return scr;
  },
};

// ---------- in-match HUD ----------
const HUD = {
  build(game) {
    const el = document.getElementById('hud');
    el.innerHTML = ''; el.hidden = false;
    this.bannerGen++; this.bannerQ = []; this.bannerOn = false;
    const S = Progress.S;
    el.classList.toggle('lefty', !!S.settings.leftHanded);
    this.board = h('button', { class: 'board', 'aria-label': 'Leaderboard, tap to show everyone', 'aria-expanded': 'false' });
    this.boardOpen = false;
    this.board.addEventListener('pointerdown', e => e.stopPropagation());
    this.board.addEventListener('click', () => { this.boardOpen = !this.boardOpen; this.board.setAttribute('aria-expanded', String(this.boardOpen)); this.board.classList.toggle('is-open', this.boardOpen); this.t = 0; });
    this.pct = h('div', { class: 'pct sticker' }, '0%');
    this.sub = h('div', { class: 'sub' }, '');
    this.clock = h('div', { class: 'clock sticker sticker--thin' }, '');
    this.obj = h('div', { class: 'obj' });
    this.mini = h('canvas', { class: 'mini', width: 96, height: 96, 'aria-hidden': 'true' });
    this.feedEl = h('div', { class: 'feed', 'aria-live': 'polite' });
    const pause = h('button', { class: 'btn btn--icon btn--small', 'aria-label': 'Pause', onclick: () => game.pause() }, icon('pause'));
    el.append(h('div', { class: 'hud-top' }, this.board, h('div', { class: 'meter' }, this.pct, this.sub, this.clock, this.obj), h('div', { class: 'hud-right' }, pause, this.mini, this.feedEl)));
    const ab = game.me ? game.me.ability.id : 'dash';
    const C2 = 2 * Math.PI * 48;
    this.ring = h('span'); this.ring.innerHTML = `<svg class="ring" viewBox="0 0 102 102"><circle cx="51" cy="51" r="48" fill="none" stroke="rgba(32,18,58,.25)" stroke-width="6"/><circle class="arc" cx="51" cy="51" r="48" fill="none" stroke="${INK}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${C2} ${C2}"/></svg>`;
    this.ringArc = this.ring.querySelector('.arc'); this.ringC = C2;
    this.abil = h('button', { class: 'btn abil', 'aria-label': ABILITIES[ab].name }, this.ring.firstChild, icon(ab), h('small', null, ABILITIES[ab].name));
    this.abil.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); game.input.ability = true; Haptics.buzz(12); });
    el.append(this.abil);
    if (game.net) {
      this.emoteOpen = false;
      const box = h('div', { class: 'emotes', hidden: true }, EMOTES.map((t, i) => h('button', { class: 'btn btn--small', onclick: () => { game.sendEmote(i); box.hidden = true; } }, t)));
      el.append(h('button', { class: 'btn btn--icon emote-btn', 'aria-label': 'Quick chat', onclick: () => { box.hidden = !box.hidden; } }, icon('chat')), box);
    }
    this.center = h('div', { class: 'center-msg sticker' });
    el.append(this.center);
    this.hint = null;
    if (S.stats.games < 2 && !game.net) {
      const touch = matchMedia('(pointer: coarse)').matches;
      this.hint = h('div', { class: 'hint' }, touch ? 'Drag anywhere to steer. Leave your land and loop back to claim it.' : 'Steer with the mouse or WASD. Leave your land and loop back to claim it.');
      el.append(this.hint);
    }
    this.t = 0; this.mt = 0; this.feedItems = [];
    this.objDone = -1;
  },
  hide() { const el = document.getElementById('hud'); el.hidden = true; el.innerHTML = ''; },
  say(text, sub, ms = 1400) {
    this.center.innerHTML = ''; this.center.append(text); if (sub) this.center.append(h('small', null, sub));
    this.center.classList.remove('is-pop'); void this.center.offsetWidth; this.center.classList.add('is-pop');
    clearTimeout(this.sayT); if (ms) this.sayT = setTimeout(() => { this.center.innerHTML = ''; }, ms);
  },
  // One banner at a time: later ones wait their turn. `delay` lets match-start banners line up without timers
  // leaking into the next match (the queue is cleared when the HUD is rebuilt).
  bannerQ: [], bannerOn: false, bannerGen: 0,
  banner(text, ms = 2600, delay = 0) {
    const gen = this.bannerGen;
    if (delay) { setTimeout(() => { if (gen === this.bannerGen) this.banner(text, ms); }, delay); return; }
    this.bannerQ.push([text, ms]);
    if (!this.bannerOn) this.nextBanner();
  },
  nextBanner() {
    const n = this.bannerQ.shift(); if (!n) { this.bannerOn = false; return; }
    this.bannerOn = true;
    const gen = this.bannerGen, b = h('div', { class: 'banner' }, n[0]);
    document.getElementById('hud').append(b);
    setTimeout(() => { b.remove(); if (gen === this.bannerGen) this.nextBanner(); }, n[1]);
  },
  feed(html) {
    const d = h('div', { html });
    this.feedEl.prepend(d);
    while (this.feedEl.children.length > 4) this.feedEl.lastChild.remove();
    setTimeout(() => d.remove(), 4500);
  },
  esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  update(game, dt) {
    this.t -= dt; this.mt -= dt;
    const w = game.world, me = game.me;
    if (!w) return;
    if (this.abil && me) {
      const cd = Math.max(0, me.ability.cd), max = ABILITIES[me.ability.id].cd * (me.kit ? me.kit.cd : 1);
      const f = cd > 0 ? 1 - cd / max : 1;
      this.ringArc.setAttribute('stroke-dasharray', `${this.ringC * f} ${this.ringC}`);
      this.abil.classList.toggle('is-cd', cd > 0);
    }
    if (this.t > 0) return;
    this.t = 0.12;
    const rk = w._rank || w.ranking();
    const mine = w.mode.teams ? r => me && r.team === me.team : r => me && r.pid === me.pid;
    // Tap the board to open the full ranking; it grows with every player who joins.
    const mi = rk.findIndex(mine), open = this.boardOpen && rk.length > 5;
    const rows = open ? rk.slice() : rk.slice(0, 5);
    if (!open && mi >= 5) rows.push(rk[mi]);
    this.board.innerHTML = '';
    if (rk.length > 5 || w.mode.persistent) this.board.append(h('div', { class: 'bh' }, h('span', null, w.mode.persistent && game.client && game.client.name ? game.client.name : w.mode.persistent && game.ctx && Number.isFinite(game.ctx.arena) ? `Arena ${game.ctx.arena + 1}` : 'Ranking'), h('span', null, `${rk.length} ${w.mode.teams ? 'crews' : 'players'}`)));
    const list = h('div', { class: 'rows' });
    rows.forEach(r => {
      const idx = rk.indexOf(r) + 1;
      list.append(h('div', { class: 'r' + (mine(r) ? ' me' : '') + (r.nemesis ? ' nem' : '') + (r.alive === false ? ' out' : '') }, h('b', null, idx), h('i', { style: { background: r.color } }), h('span', null, r.name), h('b', null, fmtPct(r.pct))));
    });
    this.board.append(list);
    if (rk.length > 5) this.board.append(h('div', { class: 'more' }, open ? 'Show less' : `Show all ${rk.length}`));
    const myPct = me ? (w.factions[me.fid] ? w.factions[me.fid].count / w.claimable : 0) : 0;
    this.pct.textContent = (me && me.alive ? (myPct * 100).toFixed(myPct < 0.1 ? 2 : 1) : '0') + '%';
    const alive = w.players.filter(p => p && !p.gone && p.alive).length;
    if (w.mode.teams) this.sub.textContent = me ? `${TEAM_NAMES[me.team]} crew, #${mi + 1}` : '';
    else if (w.modeId === 'royale') this.sub.textContent = `${alive} left`;
    else this.sub.textContent = mi >= 0 ? `#${mi + 1} of ${rk.length}` : '';
    if (w.timer || w.mode.timer || (game.net && w.timeLeft > 0)) { this.clock.textContent = fmtTime(w.timeLeft); this.clock.classList.toggle('is-low', w.timeLeft < 15); } else this.clock.textContent = '';
    if (game.ctx && game.ctx.conquest && me) {
      const n = CQ[game.ctx.conquest];
      const sum = game.liveSummary();
      const stars = objectiveStars(n, sum);
      if (stars !== this.objDone) {
        if (this.objDone >= 0 && stars > this.objDone) { this.banner(`Star ${stars} earned!`); Sound.levelUp(); }
        this.objDone = stars;
        const lbl = k => n.kind === 'claim' ? n.goal[k] + '%' : n.kind === 'survive' ? n.goal[k] + 's' : n.kind === 'cuts' ? n.goal[k] + ' cuts' : n.kind === 'place' ? ['Top 3', 'Top 2', '1st'][k] : ['Win', '20%', '35%'][k];
        this.obj.innerHTML = '';
        for (let k = 0; k < 3; k++) { const s = h('span', { class: k < stars ? 'is-done' : '' }); s.innerHTML = `<svg viewBox="0 0 24 24">${k < stars ? ICONS.star : ICONS.starOff}</svg>`; s.append(lbl(k)); this.obj.append(s); }
      }
    }
    if (this.mt <= 0) { this.mt = 0.3; game.renderer.minimap(this.mini, w, me); }
    if (this.hint && ((me && me.stats && me.stats.captures >= 2) || w.time > 9)) { this.hint.remove(); this.hint = null; }
  },
};
