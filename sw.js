// Offline shell for Desk Tutor.
// Pages: try the network first (so updates arrive), fall back to the cache when offline or slow.
// Other files: serve from the cache, refresh it in the background.
const V = 'desk-tutor-v2';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'icon-180.png', 'icon-192.png', 'icon-512.png',
  'fonts/hg-400.woff2', 'fonts/hg-500.woff2', 'fonts/hg-600.woff2'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== V).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))]);

self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET') return;
  const u = new URL(r.url);
  if (u.origin !== location.origin) return; // never touch calls to the Claude API
  e.respondWith((async () => {
    const c = await caches.open(V);
    const net = fetch(r, r.mode === 'navigate' ? { cache: 'no-cache' } : undefined)
      .then(res => { if (res && res.ok) c.put(r.mode === 'navigate' ? 'index.html' : r, res.clone()); return res; })
      .catch(() => null);
    e.waitUntil(net);
    if (r.mode === 'navigate') {
      const fresh = await timeout(net, 3000);
      return fresh || (await c.match('index.html')) || (await c.match('./')) || new Response('Offline and not cached yet', { status: 503 });
    }
    const hit = await c.match(r, { ignoreSearch: true });
    return hit || (await net) || new Response('Offline and not cached yet', { status: 503 });
  })());
});
