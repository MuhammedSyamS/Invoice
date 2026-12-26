/* Highphaus Invoicing & Billing SaaS — Production-Safe Service Worker
 *
 * Caching Policy:
 * - NEVER caches /api/* requests or cross-origin backend API responses so
 *   invoices, payments, expenses, auth, and attendance timestamps stay live.
 * - Network-first for HTML navigations with cached app-shell fallback offline.
 * - Stale-while-revalidate for same-origin static assets (JS, CSS, icons, images).
 */

const CACHE_VERSION = 'highphaus-pwa-v3';
const STATIC_CACHE = `${CACHE_VERSION}-static`;
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/manifest.webmanifest',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/apple-touch-icon.png',
  '/favicon.png',
  '/highphaus-wolf-pine.jpg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(() => undefined))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('highphaus-pwa-') && key !== STATIC_CACHE)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Never intercept cross-origin requests (Render API, Google Fonts CDN handled by browser)
  if (url.origin !== self.location.origin) return;

  // Never cache API routes or dynamic backend calls
  if (url.pathname.startsWith('/api/')) return;

  // Never cache the service worker itself
  if (url.pathname === '/sw.js') return;

  // HTML navigations: Network-first with cached app shell fallback when offline
  if (request.mode === 'navigate' || (request.headers.get('accept') || '').includes('text/html')) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put('/index.html', copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches.match('/index.html').then(
            (cached) =>
              cached ||
              new Response(
                '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline - Highphaus</title></head><body style="margin:0;background:#09090b;color:#f4f4f5;font-family:sans-serif;display:flex;align-items:center;justify-content:center;min-height:100vh;text-align:center;padding:24px;"><div><h2>You are offline</h2><p style="color:#a1a1aa">Reconnect to the internet to sync live Highphaus invoices and attendance.</p><button onclick="location.reload()" style="margin-top:12px;padding:10px 18px;border-radius:6px;border:none;background:#6366f1;color:#fff;font-weight:700;cursor:pointer;">Retry</button></div></body></html>',
                { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
              )
          )
        )
    );
    return;
  }

  // Hashed JS/CSS bundles: Network-first so deployed fixes take effect immediately
  const isCodeBundle = /\.(js|mjs|css)(\?|$)/.test(url.pathname);
  if (isCodeBundle) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Same-origin static media/fonts: Stale-while-revalidate
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy)).catch(() => undefined);
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
