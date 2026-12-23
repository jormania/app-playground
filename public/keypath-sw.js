// KeyPath's service worker, scoped to /keypath-react.html: the shared offline half
// (public/shared-sw-core.js) and the daily reminder's wake and click handlers
// (public/keypath-notify.js, on the shared notifications foundation: NOTIFICATIONS.md).
// Songs, takes and progress live in IndexedDB, never in this cache, so clearing it loses
// nothing but speed.
importScripts('/shared-sw-core.js', '/shared-notify-idb.js', '/keypath-notify.js');
self.sharedSwCore({ cache: 'keypath-cache-v1', prefix: 'keypath-cache-' });
