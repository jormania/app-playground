// Daily Stoic's service worker, scoped to /daily-stoic-react.html: the shared offline half
// (public/shared-sw-core.js) and, below, the morning and evening nudges (NOTIFICATIONS.md).
importScripts('/shared-sw-core.js', '/shared-notify-idb.js');
self.sharedSwCore({ cache: 'daily-stoic-cache-v2', prefix: 'daily-stoic-cache-' });

var DB = 'daily-stoic-reminders', STORE = 'kv', APP = '/daily-stoic-react.html';

function get(key) { return self.sharedNotifyIdb.get(DB, STORE, key); }
function set(key, val) { return self.sharedNotifyIdb.set(DB, STORE, key, val); }

function todayKey(d) {
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

function atLocalTime(now, hour, minute) {
  var d = new Date(now);
  d.setHours(hour, minute, 0, 0);
  return d.getTime();
}

function maybeNotify() {
  var now = new Date(), today = todayKey(now), nowMs = now.getTime();
  return Promise.all([get('state'), get('lastMorningNudge'), get('lastEveningNudge')]).then(function (v) {
    var state = v[0], lastMorning = v[1], lastEvening = v[2];
    if (!state || !state.enabled) return;

    var mParts = (state.morningTime || '07:00').split(':');
    var mHour = parseInt(mParts[0], 10) || 7;
    var mMin = parseInt(mParts[1], 10) || 0;

    var eParts = (state.eveningTime || '20:00').split(':');
    var eHour = parseInt(eParts[0], 10) || 20;
    var eMin = parseInt(eParts[1], 10) || 0;

    var promise = Promise.resolve();

    // Lite has no morning step, so Settings writes morningEnabled:false and the
    // morning nudge is skipped. An older state object has no such key at all —
    // undefined must keep firing it, so only an explicit false suppresses it.
    var morningOn = state.morningEnabled !== false;

    if (morningOn && nowMs >= atLocalTime(now, mHour, mMin) && lastMorning !== today) {
      promise = promise.then(function() {
        return self.registration.showNotification('Daily Stoic', {
          body: "Start your day with purpose. Set your morning intentions.",
          tag: 'daily-stoic-morning',
          icon: '/daily-stoic-logo.svg',
          badge: '/daily-stoic-logo.svg'
        }).then(function () { return set('lastMorningNudge', today); });
      });
    }

    // Lite's evening screen isn't the four-step review, so it gets its own
    // wording. An older state object has no `lite` key and keeps the original.
    var eveningBody = state.lite
      ? "The day's maxim, one honest line, your mood."
      : "Take a moment to reflect on today's principle.";

    if (nowMs >= atLocalTime(now, eHour, eMin) && !state.todayLogged && lastEvening !== today) {
      promise = promise.then(function() {
        return self.registration.showNotification('Daily Stoic', {
          body: eveningBody,
          tag: 'daily-stoic-evening',
          icon: '/daily-stoic-logo.svg',
          badge: '/daily-stoic-logo.svg'
        }).then(function () { return set('lastEveningNudge', today); });
      });
    }

    return promise;
  }).catch(function () {});
}

self.addEventListener('periodicsync', function (e) {
  if (e.tag !== 'daily-stoic-reminders') return;
  e.waitUntil(maybeNotify());
});

self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        var c = list[i];
        if (c.url && c.url.indexOf('daily-stoic-react') !== -1) {
          if ('focus' in c) return c.focus();
          return c;
        }
      }
      return self.clients.openWindow(APP);
    })
  );
});

