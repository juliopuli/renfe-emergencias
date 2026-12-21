const CACHE_NAME = 'renfe-emergencias-v1.5.1';
const APP_SHELL = [
  './',
  './index.html',
  './styles.css',
  './app.js',
  './icons.js',
  './report.js',
  './config.js',
  './manifest.json',
  './icon.svg',
  './icon-180.png',
  './icon-192.png',
  './icon-512.png',
  './vendor/pdf-lib.min.js',
  './plantilla_informe.pdf',
  './pdf_fields.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // Never cache Supabase API calls
  if (url.hostname.endsWith('.supabase.co')) {
    return;
  }

  if (event.request.method !== 'GET') {
    return;
  }

  // Network-first (bypassing stale HTTP cache) with offline fallback
  event.respondWith(
    fetch(event.request, { cache: 'no-cache' })
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return res;
      })
      .catch(() => caches.match(event.request).then((cached) => cached || caches.match('./index.html')))
  );
});
