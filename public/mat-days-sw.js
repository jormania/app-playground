// Mat Days's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /mat-days-react.html. The library, favourites and history live in IndexedDB; YouTube's
// thumbnails and videos are cross-origin and deliberately not cached.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'mat-days-cache-v6', prefix: 'mat-days-' });
