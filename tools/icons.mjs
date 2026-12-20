// Renders the app icons (no dependencies): a sky tile, a pink looped territory with an ink outline,
// a sun-yellow head and a rope tail. Signed-distance shapes with 4x4 supersampling.
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const SKY = hex('#5b8cff'), INK = hex('#20123a'), GUM = hex('#ff5fa2'), SUN = hex('#ffc83d'), SHADE = hex('#e0478a');

function sdEllipse(x, y, cx, cy, rx, ry) { const dx = (x - cx) / rx, dy = (y - cy) / ry; return (Math.hypot(dx, dy) - 1) * Math.min(rx, ry); }
function sdSeg(x, y, ax, ay, bx, by) { const px = x - ax, py = y - ay, dx = bx - ax, dy = by - ay; const t = Math.max(0, Math.min(1, (px * dx + py * dy) / (dx * dx + dy * dy))); return Math.hypot(px - dx * t, py - dy * t); }
function rope(x, y) { // quadratic tail from the loop down-left, sampled as segments
  let d = 1e9, px = 0.27, py = 0.62;
  for (let i = 1; i <= 16; i++) { const t = i / 16, qx = (1 - t) ** 2 * 0.27 + 2 * (1 - t) * t * 0.16 + t * t * 0.13, qy = (1 - t) ** 2 * 0.62 + 2 * (1 - t) * t * 0.76 + t * t * 0.9; d = Math.min(d, sdSeg(x, y, px, py, qx, qy)); px = qx; py = qy; }
  return d;
}
function shade(x, y) {
  // full-bleed tile so it also works as a maskable icon
  let c = SKY;
  const slab = sdEllipse(x, y, 0.53, 0.5, 0.3, 0.22);
  const top = sdEllipse(x, y, 0.53, 0.46, 0.3, 0.22);
  if (Math.min(slab, top) < 0.035) c = INK;
  if (slab < 0) c = SHADE;
  if (top < 0) c = GUM;
  if (rope(x, y) < 0.03) c = INK;
  const head = Math.hypot(x - 0.6, y - 0.44) - 0.085;
  if (head < 0.03) c = INK;
  if (head < 0) c = SUN;
  return c;
}
function png(n) {
  const raw = Buffer.alloc((n * 4 + 1) * n);
  const S = 4;
  for (let y = 0; y < n; y++) {
    raw[y * (n * 4 + 1)] = 0;
    for (let x = 0; x < n; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < S; sy++) for (let sx = 0; sx < S; sx++) { const c = shade((x + (sx + 0.5) / S) / n, (y + (sy + 0.5) / S) / n); r += c[0]; g += c[1]; b += c[2]; }
      const o = y * (n * 4 + 1) + 1 + x * 4;
      raw[o] = r / (S * S); raw[o + 1] = g / (S * S); raw[o + 2] = b / (S * S); raw[o + 3] = 255;
    }
  }
  const crcT = new Int32Array(256).map((_, k) => { let c = k; for (let i = 0; i < 8; i++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = buf => { let c = -1; for (const v of buf) c = crcT[(c ^ v) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const cr = Buffer.alloc(4); cr.writeUInt32BE(crc(td)); return Buffer.concat([len, td, cr]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(n, 0); ihdr.writeUInt32BE(n, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
for (const n of [192, 512]) writeFileSync(new URL(`../src/assets/icon-${n}.png`, import.meta.url), png(n));
console.log('icons written');
