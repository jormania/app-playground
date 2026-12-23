// Tempo's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /tempo-react.html.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'tempo-cache-v1', prefix: 'tempo-cache-' });
