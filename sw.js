const CACHE_NAME = 'wordlog-shell-v20';
const APP_SHELL_ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/style.css',
  './js/app.js',
  './js/storage.js',
  './js/version.js',
  './js/dictionary/index.js',
  './js/dictionary/types.js',
  './js/dictionary/providers/ecdictFreeDictionary.js',
  './js/dictionary/providers/freeDictionaryMyMemory.js',
  './js/dictionary/providers/customEndpoint.js',
  './js/sync/index.js',
  './js/sync/types.js',
  './js/sync/config.js',
  './js/sync/providers/googleDrive.js',
  './icons/icon.svg',
  './icons/icon-180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Only cache same-origin app shell assets; let external dictionary APIs go straight to network
  if (url.origin !== self.location.origin) return;

  // Network-first with HTTP revalidation (`cache: 'no-cache'`) so GitHub Pages'
  // 10-minute Cache-Control header never serves stale CSS/JS after a deploy.
  event.respondWith(
    fetch(request, { cache: 'no-cache' })
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => caches.match(request))
  );
});
