// Fit Check's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /fit-check-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'fitcheck-cache-v1', prefix: 'fitcheck-' });
