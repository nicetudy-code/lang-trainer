// pages: network first, cached copy when offline. Audio is not cached (Safari uses range requests).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(clients.claim()));
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method != 'GET' || r.url.includes('/audio/')) return;
  e.respondWith(caches.open('v1').then(async c => {
    try { const n = await fetch(r); if (n.status == 200) c.put(r, n.clone()); return n; }
    catch (_) { return (await c.match(r, {ignoreSearch: true})) || Response.error(); }
  }));
});
