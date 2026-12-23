// Silva's service worker, scoped to /silva-react.html: the shared offline half
// (public/shared-sw-core.js) and the share target below. No notifications.
importScripts('/shared-sw-core.js');

// v2: v1 also stored every /api/ answer, each link preview under its full query string.
// The new name let `activate` drop that whole cache once.
var CACHE = 'silva-cache-v2';
self.sharedSwCore({ cache: CACHE, prefix: 'silva-' });

// ── Images shared into Silva ───────────────────────────────────────────
// A share that carries files can only arrive as a POST (Web Share Target,
// silva.webmanifest), and Silva has no server function to take one: the
// serverless budget is full and this is not worth a function. So the POST is
// answered here, on the device. Each image is filed in this worker's own
// cache under /silva-share-inbox/<inbox>-<n>, and the app is opened with
// ?shared-images=<count>&inbox=<inbox> plus whatever text, title and url the
// share also carried — the same query a text share has always arrived with,
// so lib/sharedIntake.ts reads both. The app takes each file out of the cache
// as it reads it. Without this worker (never installed, or site data cleared)
// the POST reaches Vercel, which refuses it: open Silva once and share again.
var SHARE_INBOX = '/silva-share-inbox/';
var MAX_SHARED_IMAGES = 10;

function handleShare(req) {
  return req.formData().then(function (form) {
    var inbox = Date.now().toString(36);
    var files = form.getAll('image').filter(function (f) {
      return f && typeof f === 'object' && f.size > 0 && /^image\//.test(f.type || '');
    }).slice(0, MAX_SHARED_IMAGES);
    return caches.open(CACHE).then(function (cache) {
      return Promise.all(files.map(function (file, n) {
        return cache.put(SHARE_INBOX + inbox + '-' + n, new Response(file, {
          headers: { 'Content-Type': file.type, 'X-Silva-Filename': encodeURIComponent(file.name || ('shared-' + (n + 1))) },
        }));
      }));
    }).then(function () {
      var params = new URLSearchParams();
      ['title', 'text', 'url'].forEach(function (key) {
        var value = form.get(key);
        if (typeof value === 'string' && value.trim()) params.set(key, value);
      });
      if (files.length > 0) {
        params.set('shared-images', String(files.length));
        params.set('inbox', inbox);
      }
      return Response.redirect('/silva-react.html' + (params.toString() ? '?' + params.toString() : ''), 303);
    });
  }).catch(function () {
    return Response.redirect('/silva-react.html', 303);
  });
}

self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'POST') return;
  var url = new URL(e.request.url);
  if (url.pathname === '/silva-react.html' && url.searchParams.has('share-target')) e.respondWith(handleShare(e.request));
});
