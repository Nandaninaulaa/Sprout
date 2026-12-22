/* Generated into dist/sw.js by vite.config.js; never edit the generated output. */
/*__CACHE_VERSION__*/
/*__PRECACHE__*/
const CACHE_PREFIX = 'sprout-static-';
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const urlFor = (path) => new URL(path, self.registration.scope).href;
const precacheUrls = PRECACHE.map(urlFor);
const precacheSet = new Set(precacheUrls);

self.addEventListener('install', (event) => {
  // A failed precache leaves the current installed worker untouched.
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) =>
      cache.addAll(precacheUrls.map((url) => new Request(url, { cache: 'reload' })))
    )
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((name) =>
      name.startsWith(CACHE_PREFIX) && name !== CACHE_NAME
    ).map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  // A waiting update activates only after the person chooses "Update now".
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin ||
      !url.href.startsWith(self.registration.scope)) return;

  if (request.mode === 'navigate') {
    // Sprout uses hash routes: every navigation can load the cached app shell.
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(urlFor('index.html'))) || fetch(request);
    })());
    return;
  }

  if (precacheSet.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      return (await cache.match(request)) || fetch(request);
    })());
  }
});
