// The Long Listen's service worker, scoped to /long-listen-react.html: the shared offline half
// (public/shared-sw-core.js), so the programme you already have opens offline, and the share
// target below. The curator and Spotify are POSTs or cross-origin, which neither half touches.
importScripts('/shared-sw-core.js');

var CACHE = 'long-listen-cache-v1';
self.sharedSwCore({ cache: CACHE, prefix: 'long-listen-' });

// A concert programme shared to the app from the phone's share sheet arrives
// as a POST of the picture (manifest share_target). It's put in this worker's
// cache under one fixed key, and the app opens on the concert form, which
// reads it, sends it to the curator to read, and deletes it.
var SHARED_IMAGE = '/long-listen-shared-image';

function receiveShare(req) {
  return req.formData().then(function (form) {
    var file = form.get('image');
    if (!file || typeof file === 'string') return null;
    return caches.open(CACHE).then(function (cache) {
      // When it arrived, so the app can let an old one go unread instead of paying to read it weeks later.
      return cache.put(SHARED_IMAGE, new Response(file, { headers: { 'content-type': file.type || 'image/jpeg', 'x-shared-at': String(Date.now()) } }));
    });
  }).catch(function () { return null; }).then(function () {
    return Response.redirect('/long-listen-react.html#/concerts/new', 303);
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'POST') return;
  var url = new URL(e.request.url);
  if (url.origin === self.location.origin && url.pathname === '/long-listen-react.html' && url.searchParams.get('share-target') === 'concert') {
    e.respondWith(receiveShare(e.request));
  }
});
