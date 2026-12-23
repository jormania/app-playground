// Law of the Day's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /law-of-the-day-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'lawofday-cache-v1', prefix: 'lawofday-cache-' });
