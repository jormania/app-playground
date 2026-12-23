// Wanderlist's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /wanderlist-react.html. No notifications: reminders are email, sent by the daily cron.
importScripts('/shared-sw-core.js');
self.sharedSwCore({
  cache: 'wanderlist-shell-v1',
  prefix: 'wanderlist-shell-',
  precache: ['/wanderlist-react.html', '/wanderlist.webmanifest', '/wanderlist-icon.svg'],
});
