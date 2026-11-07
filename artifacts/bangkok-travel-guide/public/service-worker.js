const CACHE_NAME = 'bangkok-transit-guide-shell-v6';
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
  new URL('apple-touch-icon.png', APP_SCOPE).pathname,
]);

async function cacheShellAndEntryAssets() {
  let shellResponse;
  try {
    shellResponse = await fetch(APP_SHELL_URL, { cache: 'reload' });
  } catch {
    return;
  }
  if (!shellResponse.ok) return;

  const cache = await caches.open(CACHE_NAME);
  await cache.put(APP_SHELL_URL, shellResponse.clone());

  const html = await shellResponse.text();
  const assetUrls = new Set(
    [...html.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)]
      .map((match) => {
        try {
          return new URL(match[1], APP_SHELL_URL);
        } catch {
          return null;
        }
      })
      .filter((url) => url?.origin === APP_SCOPE.origin && url.pathname.startsWith(ASSETS_PATH))
      .map((url) => url.href),
  );

  for (const assetPath of PUBLIC_SHELL_ASSETS) {
    assetUrls.add(new URL(assetPath, APP_SCOPE.origin).href);
  }

  await Promise.all([...assetUrls].map(async (assetUrl) => {
    try {
      const response = await fetch(assetUrl, { cache: 'reload' });
      if (response.ok && response.type === 'basic') {
        await cache.put(assetUrl, response.clone());
      }
    } catch {
      // A missing optional asset must not prevent the offline app shell from installing.
    }
  }));
}

self.addEventListener('install', (event) => {
  event.waitUntil(Promise.all([
    cacheShellAndEntryAssets().catch(() => undefined),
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
