/* Solar CRM: cache public app assets only. Never cache records, uploads or tokens. */
const CACHE = 'solar-crm-public-v1';
const OFFLINE = '/offline.html';
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.add(new Request(OFFLINE, { cache: 'reload' }))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('solar-crm-public-') && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'ACTIVATE_UPDATE') self.skipWaiting();
});
self.addEventListener('fetch', event => {
  const request = event.request, url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      request.headers.has('authorization') || /^\/(api|uploads)(\/|$)/.test(url.pathname)) return;
  if (request.mode === 'navigate') {
    // Always fetch current HTML; offline fallback contains no account information.
    event.respondWith(fetch(request).catch(async () => {
      try { const page = await caches.match(OFFLINE); if (page) return page; } catch { /* Storage may be unavailable. */ }
      return new Response('<h1>You are offline</h1><p>Reconnect and reload to open Solar CRM.</p>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    }));
    return;
  }
  // Vite assets are fingerprinted. Never cache unversioned documents or data.
  if (!/^\/assets\/[^/]+-[A-Za-z0-9_-]{8,}\.(js|css|png|jpe?g|svg|webp|woff2?)$/.test(url.pathname) || url.search) return;
  event.respondWith((async () => {
    let cache, hit;
    try { cache = await caches.open(CACHE); hit = await cache.match(request); } catch { /* Network still works when storage is full. */ }
    if (hit) return hit;
    const response = await fetch(request);
    if (cache && response.ok && response.type === 'basic' && !/no-store|private/i.test(response.headers.get('cache-control') || '')) {
      try {
      await cache.put(request, response.clone());
      const keys = await cache.keys();
      // Bound storage; preserve offline fallback and limit old public bundles.
      const assets = keys.filter(key => new URL(key.url).pathname !== OFFLINE);
      for (const key of assets.slice(0, Math.max(0, assets.length - 120))) await cache.delete(key);
      } catch { /* A quota/cache failure must not break an otherwise successful asset request. */ }
    }
    return response;
  })());
});
