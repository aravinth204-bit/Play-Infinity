const CACHE_NAME = 'play-infinity-m-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo.png',
];

self.addEventListener('install', (e) => {
  console.log('[ServiceWorker] Install');
  self.skipWaiting();
  e.waitUntil(
    caches.open(CACHE_NAME).then(cache => {
      return cache.addAll(STATIC_ASSETS).catch(() => {});
    })
  );
});

self.addEventListener('activate', (e) => {
  console.log('[ServiceWorker] Activate');
  e.waitUntil(
    caches.keys()
      .then(names => Promise.all(names.filter(n => n !== CACHE_NAME).map(n => caches.delete(n))))
      .then(() => clients.claim())
  );
});

// Only the app's own files are cached. Searches, thumbnails and YouTube go straight to the network.
// shortcut: files of old builds stay until CACHE_NAME changes, bump it if the cache gets big
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.status === 200) {
          const clone = res.clone();
          // Every page address (e.g. /?song=...) is the same app: keep one copy
          const key = e.request.mode === 'navigate' ? '/' : e.request;
          e.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(key, clone)));
        }
        return res;
      })
      .catch(async () =>
        (await caches.match(e.request))
        || (e.request.mode === 'navigate' && await caches.match('/'))
        || new Response('Offline', { status: 503 })
      )
  );
});
