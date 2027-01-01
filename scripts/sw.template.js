// Built from scripts/sw.template.js. It only stores the app's own files, never your documents.
const CACHE = '__CACHE__';
const FILES = ['__FILES__'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(FILES.map((url) => new Request(url, { cache: 'reload' }))))
  );
});

// A new version takes over once every open window is closed, so a document being edited is never disturbed
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('foliofill-') && k !== CACHE).map((k) => caches.delete(k))))
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;

  // Pages: the latest version when online, the saved one when not
  if (request.mode === 'navigate') {
    const saved = ['/privacy.html', '/questions.html'].includes(url.pathname) ? url.pathname : '/';
    event.respondWith(fetch(request).catch(() => caches.open(CACHE).then((cache) => cache.match(saved))));
    return;
  }

  // Everything else: the saved copy first. Character maps and Word fonts are saved the first time a document needs one
  event.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && /^\/assets\/(pdfjs-[^/]+\/cmaps\/|[^/]+\.(ttf|otf)$)/.test(url.pathname)) {
        await cache.put(url.pathname, response.clone());
      }
      return response;
    })
  );
});
