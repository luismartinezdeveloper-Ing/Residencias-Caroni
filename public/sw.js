/* Residencias Caroní - Service Worker for Offline Consultation */
const CACHE_NAME = 'caroni-pwa-v25';
const PRECACHE_ASSETS = [
  '/',
  '/en',
  '/manifest.webmanifest',
  '/icon.svg',
];

// In local or AI Studio dev preview environment, bypass caching entirely and purge stale caches
const isDevHost =
  self.location.hostname === 'localhost' ||
  self.location.hostname === '127.0.0.1' ||
  self.location.hostname === '[::1]' ||
  self.location.hostname.startsWith('ais-dev-');

// Install Event: Pre-cache app shell core assets
self.addEventListener('install', (event) => {
  if (isDevHost) {
    self.skipWaiting();
    return;
  }
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => {
        return cache.addAll(PRECACHE_ASSETS);
      })
      .then(() => {
        return self.skipWaiting();
      })
      .catch((err) => {
        console.warn('[SW] Pre-cache warning:', err);
      })
  );
});

// Activate Event: Clean up old cache versions and claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((cacheNames) => {
        return Promise.all(
          cacheNames
            .filter((name) => isDevHost || name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        );
      })
      .then(() => {
        return self.clients.claim();
      })
  );
});

// Fetch Event: Cache Strategy Router
self.addEventListener('fetch', (event) => {
  // Always bypass in local or dev preview environment
  if (isDevHost) {
    return;
  }

  const { request } = event;
  const url = new URL(request.url);

  // 1. Skip non-GET requests (e.g. POST, PUT)
  if (request.method !== 'GET') {
    return;
  }

  // 2. Ignore browser extension schemes, Vite dev internals, or live WebSockets
  if (
    !url.protocol.startsWith('http') ||
    url.pathname.startsWith('/src/') ||
    url.pathname.startsWith('/@') ||
    url.pathname.startsWith('/node_modules/')
  ) {
    return;
  }

  // 2.5 CRITICAL: Never intercept video streams, media or HTTP Range requests
  // Browsers require native HTTP 206 Partial Content negotiation for video streaming
  if (
    url.pathname.startsWith('/videos/') ||
    request.destination === 'video' ||
    request.destination === 'audio' ||
    request.headers.has('range')
  ) {
    return;
  }

  // 3. API Requests: Network-first, fallback to offline JSON if disconnected
  if (url.pathname.startsWith('/api/')) {
    event.respondWith(
      fetch(request).catch(() => {
        return new Response(
          JSON.stringify({
            offline: true,
            status: 'offline',
            message: 'Estás en modo sin conexión. La consulta de información general del proyecto, planos y especificaciones sigue disponible.',
          }),
          {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      })
    );
    return;
  }

  // 4. Navigation (HTML Pages): Network-first with Cache fallback for offline browsing
  if (request.mode === 'navigate' || request.destination === 'document') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const fallback = await caches.match(url.pathname.startsWith('/en') ? '/en' : '/');
          if (fallback) return fallback;
          return caches.match('/');
        })
    );
    return;
  }

  // 5. Immutable 3D Models, WASM Decoders & Google Fonts: Cache-First
  if (
    url.pathname.startsWith('/models/') ||
    url.pathname.startsWith('/decoders/') ||
    url.hostname.includes('fonts.googleapis.com') ||
    url.hostname.includes('fonts.gstatic.com')
  ) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) {
          return cachedResponse;
        }
        return fetch(request).then((networkResponse) => {
          const contentType = (networkResponse?.headers?.get('content-type') || '').toLowerCase();
          if (networkResponse && networkResponse.status === 200 && !contentType.includes('text/html')) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        });
      })
    );
    return;
  }

  // 6. Static Assets (Scripts, Styles, Images, SVGs, Media): Stale-While-Revalidate
  event.respondWith(
    caches.match(request).then((cachedResponse) => {
      const cachedType = (cachedResponse?.headers?.get('content-type') || '').toLowerCase();
      const validCachedResponse =
        cachedResponse && !cachedType.includes('text/html') ? cachedResponse : undefined;

      const fetchPromise = fetch(request)
        .then((networkResponse) => {
          const contentType = (networkResponse?.headers?.get('content-type') || '').toLowerCase();
          if (networkResponse && networkResponse.status === 200 && !contentType.includes('text/html')) {
            const copy = networkResponse.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return networkResponse;
        })
        .catch(() => {
          // Network failed, return cached response if available or valid 503 Response
          return validCachedResponse || new Response('Offline resource unavailable', { status: 503 });
        });

      return validCachedResponse || fetchPromise;
    })
  );
});

// Listen for message to skip waiting
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
