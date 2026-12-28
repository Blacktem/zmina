// Після будь-якої зміни файлів програми збільш VERSION, інакше телефон лишиться на старій версії.
const VERSION = '1.3.0';
const CACHE = `zmina-${VERSION}`;
const FILES = ['./', './index.html', './manifest.webmanifest', './css/app.css', './js/theme.js', './js/core.js', './js/store.js', './js/ui.js', './js/app.js',
  './icons/icon-180.png', './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png'];

self.addEventListener('install', e => {
  // cache: 'reload' обходить HTTP-кеш GitHub Pages, щоб версії файлів не змішалися.
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('zmina-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('message', e => { if (e.data === 'activate') self.skipWaiting(); });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request.mode === 'navigate' ? './index.html' : e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});
