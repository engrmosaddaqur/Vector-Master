const CACHE_NAME = 'vector-master-offline-v12';

// Core startup fonts are precached immediately; all secondary and italic fonts
// in /fonts/*.ttf are cached on first use by the same-origin cache-first handler below.
const PRECACHE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.svg',
  './favicon.ico',
  './icons/icon-64.png',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/foreground-512.png',
  './fonts/NotoSans-Regular.ttf',
  './fonts/NotoSans-Bold.ttf',
  './fonts/NotoSansBengali-Regular.ttf',
  './fonts/NotoSansBengali-Bold.ttf',
  './fonts/PlusJakartaSans-Regular.ttf',
  './fonts/PlusJakartaSans-Bold.ttf',
  './fonts/DMSans-Regular.ttf',
  './fonts/DMSans-Bold.ttf',
  './fonts/JetBrainsMono-Regular.ttf',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS).catch(() => undefined))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.pathname.startsWith('/api/')) return;
  if (
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/node_modules/') ||
    url.pathname.startsWith('/@vite/') ||
    url.pathname.startsWith('/@fs/') ||
    url.pathname.startsWith('/@react-refresh') ||
    url.searchParams.has('v') ||
    url.searchParams.has('t')
  ) {
    return;
  }

  // Cache-first for fonts, icons, and static assets (same-origin)
  if (
    url.origin === self.location.origin &&
    /\.(ttf|woff2?|png|svg|ico|css|js|wasm|webmanifest)$/i.test(url.pathname)
  ) {
    event.respondWith(
      caches.match(req).then(
        (cached) =>
          cached ||
          fetch(req).then((res) => {
            if (res && res.status === 200) {
              const copy = res.clone();
              caches.open(CACHE_NAME).then((c) => c.put(req, copy));
            }
            return res;
          })
      )
    );
    return;
  }

  // Network-first with offline cache fallback for navigation requests
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match('./index.html').then((m) => m || Response.error()))
    );
  }
});
