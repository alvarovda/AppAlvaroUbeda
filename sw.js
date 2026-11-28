// Service worker: guarda los archivos de la app para que abra rápido y sin conexión.
// Los archivos propios se piden primero a internet (así ves siempre la última versión)
// y, si no hay conexión, se usan los guardados. Los datos de Supabase nunca se cachean.
const CACHE = 'agenda-v5';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './js/app.js',
  './js/core.js',
  './js/mas.js',
  './js/utils.js',
  './js/demo.js',
  './js/config.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Librerías del CDN y fuentes: no cambian, así que primero la caché.
  if (url.hostname === 'cdn.jsdelivr.net' || url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok || res.type === 'opaque') { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // Archivos de la propia app: primero internet, si falla la caché.
  // (cache: 'no-cache' obliga a preguntar al servidor si hay versión nueva).
  if (url.origin === self.location.origin) {
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
          return res;
        })
        .catch(() => caches.match(req, { ignoreSearch: true }).then((hit) => hit || caches.match('./index.html'))),
    );
  }
  // Todo lo demás (Supabase) va directo a la red.
});
