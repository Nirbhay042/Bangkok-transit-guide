const CACHE_NAME = 'bangkok-transit-guide-shell-v8';
const API_CACHE_NAME = 'bangkok-transit-guide-public-api-v1';
const MAX_PUBLIC_API_CACHE_ENTRIES = 300;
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
const offlinePackDownloads = new Map();
const PUBLIC_API_PATHS = new Set([
  '/api/areas',
  '/api/announcements',
  '/api/site-settings',
  '/api/hotel-card-overrides',
  '/api/metro/lines',
  '/api/metro/timetable',
  '/api/maps/places',
  '/api/reviews/summary',
]);

function getAppRelativePath(requestUrl) {
  if (!requestUrl.pathname.startsWith(APP_SCOPE.pathname)) return '';
  return `/${requestUrl.pathname.slice(APP_SCOPE.pathname.length)}`;
}

function isPublicApiRequest(request, requestUrl) {
  if (
    request.method !== 'GET'
    || request.headers.has('range')
  ) {
    return false;
  }

  const appPath = getAppRelativePath(requestUrl);
  if (!appPath.startsWith('/api/')) return false;
  return PUBLIC_API_PATHS.has(appPath)
    || /^\/api\/areas\/[a-z0-9-]+$/i.test(appPath)
    || /^\/api\/content\/[a-z0-9-]+$/i.test(appPath);
}

function publicApiCacheKey(request) {
  // Public API data must not persist a Firebase bearer token or session cookie.
  return new Request(request.url, { method: 'GET', credentials: 'omit' });
}

async function prunePublicApiCache(cache) {
  const keys = await cache.keys();
  while (keys.length > MAX_PUBLIC_API_CACHE_ENTRIES) {
    const oldest = keys.shift();
    if (oldest) await cache.delete(oldest);
  }
}

function markCachedApiResponse(response) {
  const headers = new Headers(response.headers);
  headers.set('X-BTG-Offline-Cache', 'stale');
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function fetchPublicApiWithFallback(request) {
  let cache = null;
  let cached = null;
  const cacheKey = publicApiCacheKey(request);
  try {
    cache = await caches.open(API_CACHE_NAME);
    cached = await cache.match(cacheKey, { ignoreVary: true });
  } catch {
    // Local storage trouble must never stop an online API response.
  }

  try {
    const response = await fetch(request);
    if (
      cache
      && response.ok
      && response.headers.get('X-Offline-Cacheable') === 'public'
      && response.headers.get('content-type')?.includes('application/json')
    ) {
      try {
        await cache.put(cacheKey, response.clone());
        await prunePublicApiCache(cache);
      } catch {
        // Keep the successful network response even if browser storage is full.
      }
      return response;
    }

    if (cached && response.status >= 500) return markCachedApiResponse(cached);
    return response;
  } catch (error) {
    if (cached) return markCachedApiResponse(cached);
    throw error;
  }
}

function offlinePackMarkerUrl(revision) {
  const url = new URL('__offline-pack-complete__', APP_SCOPE);
  url.searchParams.set('revision', revision);
  return url;
}

async function hasOfflinePackMarker(cache, revision, totalFiles, totalBytes) {
  if (!revision) return false;
  const marker = await cache.match(offlinePackMarkerUrl(revision));
  if (!marker) return false;

  try {
    const status = await marker.json();
    return status.revision === revision
      && status.totalFiles === totalFiles
      && status.totalBytes === totalBytes;
  } catch {
    return false;
  }
}

async function hasPreviousOfflinePackMarker(cache, revision) {
  if (!revision) return false;
  const markerPath = new URL('__offline-pack-complete__', APP_SCOPE).pathname;
  const keys = await cache.keys();
  return keys.some((key) => {
    const url = new URL(key.url);
    const cachedRevision = url.searchParams.get('revision');
    return url.pathname === markerPath && cachedRevision && cachedRevision !== revision;
  });
}

async function saveOfflinePackMarker(cache, revision, totalFiles, totalBytes) {
  if (!revision) return;
  await cache.put(
    offlinePackMarkerUrl(revision),
    new Response(JSON.stringify({ revision, totalFiles, totalBytes }), {
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
    }),
  );
}

const OFFLINE_NAVIGATION_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f4f6fb">
  <title>Bangkok Transit Guide</title>
  <style>
    :root{color-scheme:light;font-family:system-ui,-apple-system,"Segoe UI",sans-serif;color:#172033;background:#f4f6fb}
    *{box-sizing:border-box}body{min-height:100vh;margin:0;display:grid;place-items:center;padding:20px}
    main{width:min(100%,520px);padding:32px;border:1px solid #dfe5f0;border-radius:20px;background:#fff;box-shadow:0 18px 52px #1f2f8417;text-align:center}
    h1{margin:0;font-size:clamp(1.5rem,5vw,2rem)}p{color:#5b6474;line-height:1.6}
    a{display:inline-flex;min-height:44px;align-items:center;padding:0 18px;border-radius:10px;background:#2457d6;color:#fff;font-weight:700;text-decoration:none}
  </style>
</head>
<body>
  <main>
    <h1>Page unavailable</h1>
    <p>This page is not available right now.</p>
    <a href="${APP_SCOPE.href}">Return to guide</a>
  </main>
</body>
</html>`;

function postMessageSafely(port, message) {
  try {
    port.postMessage(message);
    return true;
  } catch {
    return false;
  }
}

async function loadOfflinePackManifest() {
  const manifestUrl = new URL('offline-assets.json', APP_SCOPE);
  const response = await fetch(manifestUrl, { cache: 'no-store' });
  if (!response.ok) throw new Error(`Offline asset manifest returned ${response.status}.`);

  const manifest = await response.json();
  if (
    manifest.cacheName !== CACHE_NAME
    || !Array.isArray(manifest.assets)
    || typeof manifest.totalBytes !== 'number'
    || (manifest.revision !== undefined && typeof manifest.revision !== 'string')
  ) {
    throw new Error('Offline asset manifest is invalid.');
  }

  const assets = manifest.assets.filter((asset) => {
    if (typeof asset.url !== 'string' || !Number.isFinite(asset.bytes) || asset.bytes < 0) return false;
    const url = new URL(asset.url, APP_SCOPE);
    return url.origin === APP_SCOPE.origin && url.pathname.startsWith(APP_SCOPE.pathname);
  });

  return { assets, totalBytes: manifest.totalBytes, revision: manifest.revision ?? '' };
}

async function getOfflinePackStatus() {
  const { assets, totalBytes, revision } = await loadOfflinePackManifest();
  const cache = await caches.open(CACHE_NAME);
  if (await hasOfflinePackMarker(cache, revision, assets.length, totalBytes)) {
    return {
      cachedFiles: assets.length,
      cachedBytes: totalBytes,
      totalFiles: assets.length,
      totalBytes,
      downloadInProgress: offlinePackDownloads.size > 0,
      updateAvailable: false,
    };
  }

  let cachedFiles = 0;
  let cachedBytes = 0;
  let nextIndex = 0;

  await Promise.all(Array.from({ length: 12 }, async () => {
    while (nextIndex < assets.length) {
      const asset = assets[nextIndex];
      nextIndex += 1;
      if (await cache.match(new URL(asset.url, APP_SCOPE))) {
        cachedFiles += 1;
        cachedBytes += asset.bytes;
      }
    }
  }));

  if (cachedFiles === assets.length) {
    await saveOfflinePackMarker(cache, revision, assets.length, totalBytes).catch(() => undefined);
  }

  const updateAvailable = cachedFiles < assets.length
    && offlinePackDownloads.size === 0
    && await hasPreviousOfflinePackMarker(cache, revision);

  return {
    cachedFiles,
    cachedBytes,
    totalFiles: assets.length,
    totalBytes,
    downloadInProgress: offlinePackDownloads.size > 0,
    updateAvailable,
  };
}

async function downloadOfflinePack(port, operationId) {
  const operation = { cancelled: false, controllers: new Set(), quotaExceeded: false };
  offlinePackDownloads.set(operationId, operation);

  try {
    const { assets, totalBytes, revision } = await loadOfflinePackManifest();
    const cache = await caches.open(CACHE_NAME);
    let nextIndex = 0;
    let completedFiles = 0;
    let completedBytes = 0;
    let failedFiles = 0;
    const sendProgress = () => postMessageSafely(port, {
      type: 'offline-pack-progress',
      completedFiles,
      completedBytes,
      failedFiles,
      totalFiles: assets.length,
      totalBytes,
    });

    await Promise.all(Array.from({ length: 4 }, async () => {
      while (nextIndex < assets.length && !operation.cancelled) {
        const asset = assets[nextIndex];
        nextIndex += 1;
        const assetUrl = new URL(asset.url, APP_SCOPE);
        try {
          if (!await cache.match(assetUrl)) {
            const controller = new AbortController();
            operation.controllers.add(controller);
            let response;
            try {
              response = await fetch(assetUrl, { cache: 'reload', signal: controller.signal });
            } finally {
              operation.controllers.delete(controller);
            }
            if (!response.ok || response.type !== 'basic') {
              throw new Error(`Could not download ${asset.url}.`);
            }
            await cache.put(assetUrl, response.clone());
          }
          completedFiles += 1;
          completedBytes += asset.bytes;
        } catch (error) {
          if (operation.cancelled) break;
          failedFiles += 1;
          if (error?.name === 'QuotaExceededError') {
            operation.quotaExceeded = true;
            operation.cancelled = true;
            for (const controller of operation.controllers) controller.abort();
          }
        }
        sendProgress();
      }
    }));

    if (!operation.cancelled && failedFiles === 0 && completedFiles === assets.length) {
      await saveOfflinePackMarker(cache, revision, assets.length, totalBytes).catch(() => undefined);
    }

    if (operation.quotaExceeded) {
      postMessageSafely(port, { type: 'offline-pack-error', code: 'quota' });
    } else if (operation.cancelled) {
      postMessageSafely(port, { type: 'offline-pack-cancelled', completedFiles, completedBytes, failedFiles, totalFiles: assets.length, totalBytes });
    } else {
      postMessageSafely(port, { type: 'offline-pack-complete', completedFiles, completedBytes, failedFiles, totalFiles: assets.length, totalBytes });
    }
  } catch (error) {
    postMessageSafely(port, {
      type: 'offline-pack-error',
      code: error?.name === 'QuotaExceededError' ? 'quota' : 'download',
    });
  } finally {
    offlinePackDownloads.delete(operationId);
    port.close();
  }
}

async function respondWithCachedRange(response, rangeHeader) {
  const body = await response.arrayBuffer();
  const totalBytes = body.byteLength;
  const range = rangeHeader.match(/^bytes=(\d*)-(\d*)$/);
  if (!range || (!range[1] && !range[2])) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalBytes}` },
    });
  }

  const start = range[1] ? Number(range[1]) : Math.max(0, totalBytes - Number(range[2]));
  const end = range[2] ? Math.min(Number(range[2]), totalBytes - 1) : totalBytes - 1;
  if (start >= totalBytes || start > end) {
    return new Response(null, {
      status: 416,
      headers: { 'Content-Range': `bytes */${totalBytes}` },
    });
  }

  const headers = new Headers(response.headers);
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', `bytes ${start}-${end}/${totalBytes}`);
  headers.set('Content-Length', String(end - start + 1));
  headers.delete('Content-Encoding');
  return new Response(body.slice(start, end + 1), { status: 206, headers });
}

self.addEventListener('message', (event) => {
  const { type, operationId } = event.data ?? {};
  const port = event.ports?.[0];
  if (type === 'CHECK_OFFLINE_PACK' && port) {
    event.waitUntil(
      getOfflinePackStatus()
        .then((status) => postMessageSafely(port, { type: 'offline-pack-status', ...status }))
        .catch(() => postMessageSafely(port, { type: 'offline-pack-error', code: 'manifest' }))
        .finally(() => port.close()),
    );
    return;
  }

  if (type === 'DOWNLOAD_OFFLINE_PACK' && port && typeof operationId === 'string') {
    event.waitUntil(downloadOfflinePack(port, operationId));
    return;
  }

  if (type === 'CANCEL_OFFLINE_PACK') {
    const operations = typeof operationId === 'string'
      ? [offlinePackDownloads.get(operationId)].filter(Boolean)
      : [...offlinePackDownloads.values()];
    for (const operation of operations) {
      operation.cancelled = true;
      for (const controller of operation.controllers) controller.abort();
    }
  }
});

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
          .filter((key) => key.startsWith('bangkok-guide-shell-')
            || key.startsWith('bangkok-transit-guide-shell-')
            || key.startsWith('bangkok-transit-guide-public-api-'))
          .filter((key) => key !== CACHE_NAME && key !== API_CACHE_NAME)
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
  const appPath = getAppRelativePath(requestUrl);
  if (appPath === '/api' || appPath.startsWith('/api/')) {
    if (!isPublicApiRequest(request, requestUrl)) return;
    event.respondWith(fetchPublicApiWithFallback(request));
    return;
  }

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
        return (await caches.match(APP_SHELL_URL)) ?? new Response(OFFLINE_NAVIGATION_HTML, {
          status: 503,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
    })());
    return;
  }

  const isStaticAppFile = /\.(?:avif|css|gif|html|jpe?g|js|json|mp4|png|svg|webm|webmanifest|webp|woff2?)$/i
    .test(requestUrl.pathname);
  const isAppAsset = requestUrl.pathname.startsWith(ASSETS_PATH)
    || PUBLIC_SHELL_ASSETS.has(requestUrl.pathname)
    || isStaticAppFile;
  if (!isAppAsset) return;

  const rangeHeader = request.headers.get('Range');
  if (rangeHeader) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cachedFullResponse = await cache.match(requestUrl.href);
      if (cachedFullResponse) return respondWithCachedRange(cachedFullResponse, rangeHeader);
      return fetch(request);
    })());
    return;
  }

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
