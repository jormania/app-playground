// Kettlebell Training's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /kettlebell-training-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'kettlebell-cache-v1', prefix: 'kettlebell-cache-' });
