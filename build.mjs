// Build: inlines src/style.css and src/js/*.js into one self-contained HTML file.
// Output: docs/index.html (GitHub Pages) and docs/lasso-offline.html (the download).
import { readFileSync, writeFileSync, readdirSync, mkdirSync, copyFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root, 'src');
const out = join(root, 'docs');
mkdirSync(out, { recursive: true });

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const files = readdirSync(join(src, 'js')).filter(f => f.endsWith('.js')).sort();
const js = files.map(f => `// ---- ${f} ----\n` + readFileSync(join(src, 'js', f), 'utf8')).join('\n');
const css = readFileSync(join(src, 'style.css'), 'utf8');
const tpl = readFileSync(join(src, 'index.html'), 'utf8');

// Blocks between "// @dev-start" and "// @dev-end" are test hooks: kept in build/dev, stripped from docs/.
const page = src => tpl
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => `(() => {\n'use strict';\nconst VERSION = ${JSON.stringify(pkg.version)};\n${src}\n})();`)
  .replaceAll('__VERSION__', pkg.version);
const shipJs = js.replace(/\/\/ @dev-start[\s\S]*?\/\/ @dev-end\n?/g, '');
if (/__lasso/.test(shipJs)) throw new Error('a dev hook leaked into the shipped build');
const html = page(shipJs);
mkdirSync(join(root, 'build', 'dev'), { recursive: true });
writeFileSync(join(root, 'build', 'dev', 'index.html'), page(js));

writeFileSync(join(out, 'index.html'), html);
// The download runs from file://, where the manifest and icon links would only 404.
const offline = html
  .replace(/<link rel="manifest"[^>]*>\n?/, '')
  .replace(/<link rel="apple-touch-icon"[^>]*>\n?/, '');
writeFileSync(join(out, 'lasso-offline.html'), offline);
for (const f of ['sw.js', 'manifest.webmanifest']) {
  if (existsSync(join(src, f))) {
    writeFileSync(join(out, f), readFileSync(join(src, f), 'utf8').replaceAll('__VERSION__', pkg.version));
  }
}
for (const f of ['icon-192.png', 'icon-512.png', 'icon.svg']) {
  if (existsSync(join(src, 'assets', f))) copyFileSync(join(src, 'assets', f), join(out, f));
}
writeFileSync(join(out, '.nojekyll'), '');

// Headless bundle for tools/simtest.mjs: only the DOM-free modules.
// The LASSO server (server/rooms.mjs) runs rooms with the same bundle, so it also carries the room core and
// the cosmetics tables it checks profiles against.
const headless = files.filter(f => /^0[0-4]/.test(f) || f === '05-skins.js');
const sim = `const VERSION = ${JSON.stringify(pkg.version)};\n` +
  headless.map(f => readFileSync(join(src, 'js', f), 'utf8')).join('\n') +
  '\nexport { World, Bots, Maps, MODES, C, RNG, MAPS, THEMES, SHAPES, BOT_TIERS, PALETTE, BOT_NAMES, Phys, TYPE_ORDER, botConfig, Room, ROOM, Wire, ClientWorld, matchSummary, cleanName, cleanRoomName, botSpecFor, pickTier, MP_TIERS, SKIN, MAX_LEVEL, VERSION };\n';
mkdirSync(join(root, 'build'), { recursive: true });
writeFileSync(join(root, 'build', 'sim.mjs'), sim);
writeFileSync(join(root, 'server', 'sim.mjs'), sim); // what server/rooms.mjs runs (not committed; deploy copies it)

console.log(`built v${pkg.version}: ${(html.length / 1024).toFixed(0)} KB, ${files.length} modules`);
