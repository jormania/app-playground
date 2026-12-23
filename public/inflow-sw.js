// InFlow's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /inflow-react.html. Income data lives in IndexedDB (device mode) or Notion, never here.
importScripts('/shared-sw-core.js');
self.sharedSwCore({ cache: 'inflow-cache-v1', prefix: 'inflow-' });
