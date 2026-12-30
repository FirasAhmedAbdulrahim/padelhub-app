const PREFIX = 'padelhub-play-';
const CACHE = PREFIX + 'ef662dd14513';
const FILES = ["./","icon-180.png","icon-192.png","icon-512.png","manifest.webmanifest","theme-init.js","assets/index-C8qMjVUT.js","assets/Evening-DNNiubL_.js","assets/Night-B8-n9a_y.js","assets/NightSetup-cYPahCZ-.js","assets/index-VdNAeVPE.css","assets/libre-caslon-text-700-HQ46S0NF.woff2"];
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
