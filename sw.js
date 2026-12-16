const V = 'tabi-v1';
const FILES = [
  './', 'index.html', 'style.css', 'app.js', 'manifest.webmanifest',
  'assets/bg-home.webp', 'assets/bg-base.webp', 'assets/bg-exp.webp', 'assets/bg-result.webp', 'assets/bg-book.webp', 'assets/bg-goal.webp',
  'assets/bg-m1.webp', 'assets/bg-m2.webp', 'assets/bg-m3.webp', 'assets/bg-m4.webp', 'assets/bg-m5.webp', 'assets/bg-plain.webp',
  'assets/wheel.webp', 'assets/icon-192.png', 'assets/icon-512.png', 'assets/apple-touch-icon.png',
];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.open(V).then(async (c) => {
    const hit = await c.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r && r.ok) c.put(e.request, r.clone()); return r; }).catch(() => null);
    return hit || (await net) || new Response('offline', { status: 503 });
  }));
});
