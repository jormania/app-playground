// The offline half of every hand-written service worker here, loaded with importScripts() (a
// worker can't `import` an ES module). A worker says which cache is its own and adds whatever
// only it does (reminders, a share target):
//
//   importScripts('/shared-sw-core.js');
//   self.sharedSwCore({ cache: 'loom-cache-v1', prefix: 'loom-cache-' });
//
// Optional: `precache`, files worth having before the first visit has fetched them.
//
// What it does, checked for every worker by scripts/sw-core.test.js:
// - Pages come from the network, so a deploy shows at once, and from the cache offline.
// - Everything else comes from the cache first and is refreshed behind it: build files are
//   immutable by name, and the rest is one visit old at most.
// - Never answers for another origin, /api/ (live data; the apps keep their own copies, with
//   their own lifetimes) or a `no-store` request (UpdateNotice asking whether there is a newer
//   version; from the cache it would only ever find the build already running).
// - Never touches another app's cache. Cache Storage is origin-wide and every app shares one origin.
//
// Don't rename a cache lightly: a new name drops the offline copy of everyone who has one.
// Registration is production only, in src/shared/startApp.tsx.

// Every release brings files with new names, so without a bound a cache grows for good. A file in
// use is put back on each visit online, which moves it to the end, so trimming from the front lets
// go of old releases' files first. A release is a few dozen files: this keeps several.
var SHARED_SW_MAX_ENTRIES = 200;

self.sharedSwCore = function (options) {
  var CACHE = options.cache;
  var CACHE_PREFIX = options.prefix;
  var precache = options.precache || [];

  function trim(cache) {
    return cache.keys().then(function (keys) {
      var extra = keys.length - SHARED_SW_MAX_ENTRIES;
      return Promise.all(keys.slice(0, Math.max(0, extra)).map(function (k) { return cache.delete(k); }));
    });
  }

  // A full disk or a cleared cache must not cost the page its answer.
  function store(req, res) {
    if (!res || res.status !== 200 || res.type !== 'basic') return;
    var copy = res.clone();
    caches.open(CACHE).then(function (cache) {
      return cache.put(req, copy).then(function () { return trim(cache); });
    }).catch(function () {});
  }

  // This app's own copy before any other cache's: Touch Grass's worker holds the root, so it can
  // hold an old copy of a page from before that page had a worker of its own.
  function cached(req, how) {
    return caches.open(CACHE).then(function (cache) { return cache.match(req, how); })
      .then(function (hit) { return hit || caches.match(req, how); });
  }

  // `cached`, or the network's own refusal when there is nothing to show instead.
  function orFail(hit, error) {
    if (hit) return hit;
    throw error;
  }

  self.addEventListener('install', function (e) {
    self.skipWaiting();
    if (!precache.length) return;
    // One by one, not addAll: that is all-or-nothing, and one missing file would leave the app
    // with no worker at all.
    e.waitUntil(caches.open(CACHE).then(function (cache) {
      return Promise.all(precache.map(function (url) { return cache.add(url).catch(function () {}); }));
    }).catch(function () {}));
  });

  self.addEventListener('activate', function (e) {
    e.waitUntil(
      caches.keys().then(function (keys) {
        return Promise.all(
          keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE; })
            .map(function (k) { return caches.delete(k); })
        );
      }).then(function () { return self.clients.claim(); })
    );
  });

  self.addEventListener('fetch', function (e) {
    var req = e.request;
    var url = new URL(req.url);
    if (req.method !== 'GET' || url.origin !== self.location.origin) return;
    if (req.cache === 'no-store') return;
    if (url.pathname.indexOf('/api/') === 0) return;

    // The manifest always comes from the network (the stored copy only when offline), so a changed
    // icon or name reaches Chrome's install and update checks at once (CLAUDE.md, "PWA icon").
    if (url.pathname.endsWith('.webmanifest')) {
      e.respondWith(fetch(req).catch(function (err) {
        return cached(req).then(function (hit) { return orFail(hit, err); });
      }));
      return;
    }

    if (req.mode === 'navigate') {
      e.respondWith(
        fetch(req).then(function (res) {
          // A page opened with a query (a share, a sign-in coming back with its code) is the same
          // page, so it is never stored: each would be one more copy, and a code must not be kept.
          if (!url.search) store(req, res);
          return res;
        }).catch(function (err) {
          // Offline, the plain page answers for it: the app still reads its query from the address.
          return cached(url.pathname)
            .then(function (hit) { return hit || cached(req, { ignoreSearch: true }); })
            .then(function (hit) { return orFail(hit, err); });
        })
      );
      return;
    }

    e.respondWith(
      caches.open(CACHE).then(function (cache) { return cache.match(req); }).then(function (hit) {
        var network = fetch(req).then(function (res) {
          store(req, res);
          return res;
        }).catch(function (err) { return orFail(hit, err); });
        return hit || network;
      })
    );
  });
};
