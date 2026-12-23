// Journal of Delights' service worker, scoped to /journal-of-delights-react.html: the shared
// offline half (public/shared-sw-core.js; the entries themselves are in localStorage,
// offlineClient.js) and the evening reminders, by Periodic Background Sync on the shared
// foundation (see NOTIFICATIONS.md).
importScripts('/shared-sw-core.js', '/shared-notify-idb.js', '/journal-reminders-core.js');

var DB = 'jod-reminders', STORE = 'kv', APP = '/journal-of-delights-react.html';
self.sharedSwCore({
  cache: 'journal-shell-v2',
  prefix: 'journal-shell-',
  precache: [APP, '/journal-of-delights.webmanifest', '/journal-icon.svg'],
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
