const version = 'rainletter-v1';
const files = [
  './', './index.html', './404.html', './style.css', './icon.svg', './envelope.svg',
  './src/app.js', './src/art.js', './src/english.js', './src/letter.js',
  './src/missing.js', './src/sky.js', './src/weather.js',
];
const assets = new Set(files.map(path => new URL(path, self.location.href).href));
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(version);
    await cache.addAll(files.map(path => new Request(path, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('rainletter-') && key !== version) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  url.search = '';
  url.hash = '';
  if (assets.has(url.href)) {
    event.respondWith(caches.match(url.href, { cacheName: version }).then(hit => hit || fetch(event.request)));
  } else if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('./404.html', { cacheName: version })));
  }
});
