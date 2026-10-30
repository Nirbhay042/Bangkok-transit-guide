const CACHE_NAME = 'bangkok-transit-guide-shell-v4';
const APP_SCOPE = new URL(self.registration.scope);
const APP_SHELL_URL = new URL('index.html', APP_SCOPE).href;
const ASSETS_PATH = new URL('assets/', APP_SCOPE).pathname;
const PUBLIC_SHELL_ASSETS = new Set([
  new URL('favicon.svg', APP_SCOPE).pathname,
  new URL('logo.svg', APP_SCOPE).pathname,
  new URL('auth-brand.svg', APP_SCOPE).pathname,
  new URL('pwa-icon.svg', APP_SCOPE).pathname,
  new URL('bangkok-transit-guide-logo.png', APP_SCOPE).pathname,
  new URL('bangkok-transit-guide-symbol.png', APP_SCOPE).pathname,
  new URL('bangkok-transit-guide-app-icon.png', APP_SCOPE).pathname,
  new URL('pwa-192.png', APP_SCOPE).pathname,
  new URL('pwa-512.png', APP_SCOPE).pathname,
  new URL('pwa-maskable-512.png', APP_SCOPE).pathname,
  new URL('apple-touch-icon.png', APP_SCOPE).pathname,
]);

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([
    caches.open(CACHE_NAME)
      .then((cache) => cache.add(APP_SHELL_URL))
      .catch(() => undefined),
    self.skipWaiting(),
  ]));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith('bangkok-guide-shell-') || key.startsWith('bangkok-transit-guide-shell-'))
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const requestUrl = new URL(request.url);
  if (requestUrl.origin !== APP_SCOPE.origin || !requestUrl.pathname.startsWith(APP_SCOPE.pathname)) return;
  if (/(^|\/)api(?:\/|$)/i.test(requestUrl.pathname)) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        if (response.ok && response.headers.get('content-type')?.includes('text/html')) {
          const cache = await caches.open(CACHE_NAME);
          await cache.put(APP_SHELL_URL, response.clone());
        }
        return response;
      } catch {
        return (await caches.match(APP_SHELL_URL)) ?? Response.error();
      }
    })());
    return;
  }

  const isAppAsset = requestUrl.pathname.startsWith(ASSETS_PATH)
    || PUBLIC_SHELL_ASSETS.has(requestUrl.pathname);
  if (!isAppAsset) return;

  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok && response.type === 'basic') {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
