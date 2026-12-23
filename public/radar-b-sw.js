// Radar-B's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /radar-b-react.html. The last fetch stays readable offline.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'radar-b-cache-v1', prefix: 'radar-b-cache-' });
