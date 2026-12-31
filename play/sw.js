const PREFIX = 'padelhub-play-';
const CACHE = PREFIX + '7cc8a616140c';
const FILES = ["./","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest","theme-init.js","assets/index-A-r76ZPI.js","assets/Evening-DZntIoVg.js","assets/Night-D9O3XqYI.js","assets/NightSetup-IDNocNV5.js","assets/index-C6Cp1nW4.css","assets/libre-caslon-text-700-HQ46S0NF.woff2"];
self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  );
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((all) => Promise.all(all.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const hit = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(hit)).then((r) => r || fetch(e.request)));
});
