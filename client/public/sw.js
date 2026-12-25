const CACHE_NAME = 'krikbuzz-live-v12';
const STATIC_ASSETS = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.pathname.startsWith('/ws')) return;

  // Network-first for scorecard/match APIs so offline PWA always shows last cached scorecard
  if (url.pathname.startsWith('/api/matches')) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  // Skip caching other API requests
  if (url.pathname.startsWith('/api/')) return;

  // App shell: network-first with cache fallback
  event.respondWith(
    fetch(request)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return res;
      })
      .catch(() => caches.match(request).then((cached) => cached || caches.match('/index.html')))
  );
});

// Handle notification click to focus match centre
self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clients) => {
      if (clients.length > 0) return clients[0].focus();
      return self.clients.openWindow('/');
    })
  );
});

// Handle server-sent Web Push payloads (if configured)
self.addEventListener('push', (event) => {
  let payload = { title: 'Krikbuzz Live', body: 'Live match update!' };
  try {
    if (event.data) payload = event.data.json();
  } catch {
    // keep default
  }
  event.waitUntil(
    self.registration.showNotification(payload.title || 'WICKET! Krikbuzz Live', {
      body: payload.body || 'Check the live scoreboard.',
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: payload.tag || 'krikbuzz-wicket',
      renotify: true,
    })
  );
});
