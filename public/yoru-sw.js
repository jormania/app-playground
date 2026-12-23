// Yoru's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /yoru-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'yoru-cache-v1', prefix: 'yoru-cache-' });
