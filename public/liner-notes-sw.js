// Liner Notes' service worker. Caching is the shared script's (CLAUDE.md, "Service workers").
importScripts('/shared-sw-core.js')
self.sharedSwCore({ cache: 'liner-notes-cache-v1', prefix: 'liner-notes-' })
