// Loom service worker: network-first navigations, cache-first hashed assets,
// scoped to the Loom page. Same shape as Law of the Day's sw.js (caching only,
// no notifications). Enables PWA installability and offline use after first visit.
const CACHE = 'loom-cache-v1';
// Cache Storage is origin-wide and every app here shares one origin: activate only
// ever deletes this worker's own older caches, never another app's.
const CACHE_PREFIX = 'loom-cache-';
// Every deploy brings new hashed filenames; without a cap the old ones would pile
// up for ever. Keys come back in insertion order, so trimming from the front drops
// the oldest copies first.
const MAX_ENTRIES = 80;
function trim(cache) {
  return cache.keys().then(function (keys) {
    var extra = keys.length - MAX_ENTRIES;
    return Promise.all(keys.slice(0, Math.max(0, extra)).map(function (k) { return cache.delete(k); }));
  });
}

self.addEventListener('install', function () {
  self.skipWaiting();
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  // The manifest always comes from the network (the stored copy only when offline), so a
  // changed icon or name reaches Chrome's install and update checks at once instead of a
  // cached copy (CLAUDE.md, "PWA icon"). Checked by scripts/pwa-scope.test.js.
  if (new URL(e.request.url).pathname.endsWith('.webmanifest')) {
    e.respondWith(fetch(e.request).catch(function () { return caches.match(e.request); }));
    return;
  }
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  // Asked for fresh on purpose (is there a newer version?): straight to the network, never the cache.
  if (req.cache === 'no-store') return;

  // Navigations network-first so a fresh deploy shows immediately; cache fallback offline.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (cache) { cache.put(req, copy); });
        }
        return res;
      }).catch(function () { return caches.match(req); })
    );
    return;
  }

  // Hashed assets (immutable by filename) — cache-first with background refresh.
  e.respondWith(
    caches.open(CACHE).then(function (cache) {
      return cache.match(req).then(function (cached) {
        var network = fetch(req).then(function (res) {
          if (res && res.status === 200 && res.type === 'basic') cache.put(req, res.clone()).then(function () { return trim(cache); });
          return res;
        }).catch(function () { return cached; });
        return cached || network;
      });
    })
  );
});
