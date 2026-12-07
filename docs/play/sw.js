/* sw.js — the cache that makes a first visit enough.
 *
 * Phase 7. The page makes no network request of its own, so it already works offline once
 * it is loaded — but a *reload* with no network needs the files to come from somewhere.
 * That is all this worker does: keep the app's own files, serve them when the network is
 * gone, and never touch anything else.
 *
 * What it does not do: cache a single byte of the user's files. Files are read into memory,
 * processed, and written back to the downloads folder. Nothing about them reaches this
 * cache, and there is no fetch in the app for them to reach.
 *
 * Strategy:
 *   - precache the app on install;
 *   - cache-first for the app's own files, with a background refresh so an update lands on
 *     the next visit rather than the next release;
 *   - never cache a cross-origin request: there are none, and there must not be.
 */

'use strict';

// Bumped with the app version. `test-node.js` asserts it matches VERSION, because a cache
// name that never changes is a cache that never invalidates on a version bump.
const VERSION = 'a2z-v2.33.0';
const APP = [
  './',
  'index.html',
  'styles/app.css',
  'theme.css',
  'app.js',
  'compression.js',
  'dr-inspect.js',
  'engine.js',
  'worker.js',
  'i18n.js',
  'vendor/fflate.min.js',
  'vendor/export-kit.js',
  'vendor/pdf-lib.min.js',
  'assets/fonts/dm-sans-var.woff2',
  'assets/fonts/manrope-var.woff2',
  'assets/icon.svg',
  '404.html'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(VERSION)
      // A file that fails to cache must not stop the install: `addAll` is all-or-nothing,
      // and one missing icon would leave the app with no offline copy at all.
      .then(cache => Promise.all(APP.map(path =>
        cache.add(new Request(path, { cache: 'reload' })).catch(() => undefined)
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== VERSION).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // Same origin only. Anything else is left alone — and in this app there is nothing else.
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then(cached => {
      const network = fetch(request).then(response => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(VERSION).then(cache => cache.put(request, copy)).catch(() => undefined);
        }
        return response;
      }).catch(() => {
        // Only a navigation may fall back to the page. Answering a failed *asset* request
        // with index.html hands the browser an HTML file where it asked for JavaScript —
        // a MIME error that looks like a broken app. An asset that is not cached and
        // cannot be fetched is an error, and says so.
        if (request.mode === 'navigate') return caches.match('index.html');
        return Response.error();
      });
      // Cache-first, refreshed in the background: the page opens instantly and updates on
      // the visit after the one that fetched it.
      return cached || network;
    })
  );
});
