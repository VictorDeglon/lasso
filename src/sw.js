// LASSO service worker: caches the game so the Pages site also works offline after the first visit.
const CACHE = 'lasso-__VERSION__';
const FILES = ['./', './index.html', './lasso-offline.html', './manifest.webmanifest', './icon-192.png', './icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('lasso-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  // network first for the page itself (so updates land), cache first for everything else
  // (each page is cached under its own address, without ?room= codes, so the offline file never replaces the game)
  if (req.mode === 'navigate') {
    const key = new URL(req.url); key.search = ''; key.hash = '';
    e.respondWith(fetch(req).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(key.href, copy)); } return r; })
      .catch(() => caches.match(key.href).then(hit => hit || caches.match('./index.html'))));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
