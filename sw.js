// sw.js — service worker for the main Brunahólf hub (brunaholf.netlify.app).
//
// Its ONLY job is ensuring installed-PWA clients always get fresh content.
// We deliberately do NOT cache anything — same reasoning as sw-keepit.js:
// stale-cached assets in an installed PWA mean users see old versions after
// a deploy, with missing buttons and wrong data.
//
// Without this SW the installed PWA relied on the browser's HTTP cache,
// which on Android can serve stale content indefinitely. With it, every
// fetch goes to the network first, and old caches are cleaned up on activate.

const CACHE_VERSION = 'bh-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(names =>
      Promise.all(names.map(n => caches.delete(n)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  // Network-first for navigation requests (HTML pages).
  // All other requests pass through to the network normally.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
    return;
  }
  // Non-navigation: let the browser handle it normally (network passthrough).
});
