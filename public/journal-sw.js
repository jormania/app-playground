// Journal of Delights service worker: an offline app shell, and the evening reminders.
//
// Shell: the app's data cache lives in localStorage (offlineClient.js), but until now this
// worker cached nothing, so an installed journal opened offline to the browser's error
// page — the guide's "it opens offline" was not true. Same pattern as wanderlist-sw.js:
// navigations network-first with the cached page as fallback, same-origin assets
// cache-first. Scoped to /journal-of-delights-react.html (see main.jsx), so it never
// touches Touch Grass's root-scope /sw.js, and activate deletes only this worker's caches.
//
// Reminders: Periodic Background Sync, on the shared foundation (see NOTIFICATIONS.md).
importScripts('/shared-notify-idb.js', '/journal-reminders-core.js');

var DB = 'jod-reminders', STORE = 'kv', APP = '/journal-of-delights-react.html';
var CACHE = 'journal-shell-v2'; // v2: drops anything v1 stored outside /assets/ and the shell
// Cache Storage is origin-wide and every app here shares one origin.
var CACHE_PREFIX = 'journal-shell-';
var SHELL = [APP, '/journal-of-delights.webmanifest', '/journal-icon.svg'];

self.addEventListener('install', function (e) {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(SHELL); }).catch(function () {}));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k.indexOf(CACHE_PREFIX) === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener('fetch', function (e) {
  // The manifest always comes from the network (the stored copy only when offline), so a
  // changed icon or name reaches Chrome's install checks at once (CLAUDE.md, "PWA icon").
  if (new URL(e.request.url).pathname.endsWith('.webmanifest')) {
    e.respondWith(fetch(e.request).catch(function () { return caches.match(e.request); }));
    return;
  }
  var req = e.request;
  if (req.method !== 'GET') return;
  // Asked for fresh on purpose (is there a newer version?): straight to the network, never the cache.
  if (req.cache === 'no-store') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Notion's photo hosts, insights: untouched
  if (url.pathname.indexOf('/api/') === 0) return; // live data is the app's business

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then(function (res) {
        // Only a good copy of the app itself replaces the stored shell.
        if (res && res.ok && url.pathname === APP) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(APP, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match(APP).then(function (m) { return m || caches.match(req); });
      })
    );
    return;
  }

  // Cache-first only for what never changes under the same name: Vite's hashed build files
  // and the shell's own files. Anything else (analytics, an unhashed script, a page a dev
  // server answers with its HTML fallback) goes to the network every time, so nothing is
  // frozen at its first copy or stored under the wrong name.
  if (url.pathname.indexOf('/assets/') !== 0 && SHELL.indexOf(url.pathname) === -1) return;

  e.respondWith(
    caches.match(req).then(function (hit) {
      return hit || fetch(req).then(function (res) {
        if (res && res.status === 200 && res.type === 'basic') {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () { return hit; });
    })
  );
});

function get(key) { return self.sharedNotifyIdb.get(DB, STORE, key); }
function set(key, val) { return self.sharedNotifyIdb.set(DB, STORE, key, val); }

function show(body, tag) {
  return self.registration.showNotification('Journal of Delights', {
    body: body, tag: tag, icon: '/journal-icon.svg', badge: '/journal-icon.svg',
  });
}

// Two independent evening checks, each once a day: a 9pm nudge to write today's delight
// (skipped if it's already written), and a 7pm "on this day" note (skipped entirely — no
// notification at all — when no past year shares today's calendar day). The decision is
// /journal-reminders-core.js, shared with the tests.
function maybeNotify() {
  var now = new Date(), today = self.jodRemindersCore.todayKey(now);
  return Promise.all([get('state'), get('lastNudgeSent'), get('lastOnThisDaySent')]).then(function (v) {
    var jobs = self.jodRemindersCore.due(v[0], now, { nudge: v[1], onThisDay: v[2] }).map(function (n) {
      return show(n.body, n.tag).then(function () {
        return set(n.kind === 'nudge' ? 'lastNudgeSent' : 'lastOnThisDaySent', today);
      });
    });
    return Promise.all(jobs);
  }).catch(function () {});
}

self.addEventListener('periodicsync', function (e) {
  if (e.tag !== 'jod-reminders') return;
  e.waitUntil(maybeNotify());
});

// Tapping a reminder focuses the app (or opens it).
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf('journal-of-delights-react') !== -1) return c.focus();
      }
      return self.clients.openWindow(APP);
    })
  );
});
