// Lets the web version work without internet. Always tries for the newest
// files first, and falls back to the saved copy when offline.
const SAVED = 'maverick';
const FILES = ['./', 'index.html', 'style.css', 'icon.png', 'manifest.webmanifest', 'lib/three.min.js',
  'fonts/bungee-latin-400-normal.woff2', 'fonts/lexend-latin-500-normal.woff2', 'fonts/lexend-latin-700-normal.woff2',
  ...['version', 'planes', 'world', 'sim', 'coach', 'models', 'scenery', 'cockpit', 'audio', 'input', 'main'].map(f => `js/${f}.js`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(SAVED).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))); });
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(SAVED).then(async c => {
    try {
      const r = await fetch(e.request.url, { cache: 'no-cache' });
      if (r.ok) { c.put(e.request.url, r.clone()); return r; }
      return (await c.match(e.request.url)) || r;
    } catch (err) {
      const r = await c.match(e.request.url, { ignoreSearch: true }); if (r) return r; throw err;
    }
  }));
});
