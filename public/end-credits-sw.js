// End Credits' service worker. Caching is the shared script's (CLAUDE.md, "Service workers").
importScripts('/shared-sw-core.js')
self.sharedSwCore({ cache: 'end-credits-cache-v1', prefix: 'end-credits-' })
