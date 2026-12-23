// Loom's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /loom-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'loom-cache-v1', prefix: 'loom-cache-' });
