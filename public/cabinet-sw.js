// The Cabinet's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /cabinet.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'cabinet-cache-v1', prefix: 'cabinet-cache-' });
