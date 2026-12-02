// sw.js — PWA installability + cache bust v20261202sw1
//
// Chrome requires a service worker for "Add to Home Screen" to install a real
// app (otherwise it is a Chrome shortcut). This worker does NOT cache app
// code. Every request goes to the network.
//
// Without this SW, the installed PWA on Android (WebAPK) uses the browser's
// default HTTP cache — which can serve stale HTML indefinitely after install,
// with no programmatic way to bust it. That's exactly what happened: Agnar's
// Samsung showed an old version of the Brunakerfis page because the WebAPK
// was serving cached HTML from the install date.
//
// CACHE_NAME is bumped whenever phones/PCs must drop leftover Cache Storage.
// Changing this file's bytes is what makes browsers install a new worker
// (skipWaiting + clients.claim). On activate we delete EVERY Cache Storage
// bucket, including names we never created, so a device that once ran a
// caching worker cannot keep serving stale content forever.
//
// Same pattern as slokkvitaeki/sw.js (proven since 31.08.2026).
const CACHE_NAME = 'bh-sw-v20261202sw1';

self.addEventListener('install', (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (_) { /* Cache Storage unavailable */ }
    try { await self.clients.claim(); } catch (_) { /* ignore */ }
    // Keep CACHE_NAME referenced so the string cannot be tree-shaken out of
    // the file (browsers compare SW bytes; the version must stay in the body).
    void CACHE_NAME;
  })());
});

self.addEventListener('fetch', () => {
  // Network passthrough. Do not call event.respondWith, so the browser uses
  // its normal HTTP cache (the ?v= versioned JS/CSS). Cache Storage is never
  // written. This is intentional: Brunaholf ships as plain HTML/JS with no
  // build step, and stale-cached assets would mean users see old versions
  // after a deploy.
});
