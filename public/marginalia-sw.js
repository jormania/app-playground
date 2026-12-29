// Marginalia' service worker. Caching is the shared script's (CLAUDE.md, "Service workers").
importScripts('/shared-sw-core.js')
self.sharedSwCore({ cache: 'marginalia-cache-v1', prefix: 'marginalia-' })
