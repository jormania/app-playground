// Lexi5's service worker: the shared offline half and nothing else (public/shared-sw-core.js),
// scoped to /lexi5-react.html. The shell is precached so that a player who installs the app and
// opens it offline before any other visit still gets a game.
importScripts('/shared-sw-core.js');
self.sharedSwCore({
  cache: 'lexi5-cache-v4',
  prefix: 'lexi5-',
  precache: ['/lexi5-react.html', '/lexi5.webmanifest', '/lexi5-logo.svg', '/lexi5-icon-192.png', '/lexi5-icon-512.png'],
});
