const CACHE_NAME = 'miczthemike-v27';
const PRECACHE_ASSETS = [
    '/',
    '/index.html',
    '/taxman/',
    '/bugbugan.html',
    '/herzrace.html',
    '/spinthewheel.html',
    '/sudoku-for-kids.html',
    '/custom-timer/',
    '/custom-timer/app.js',
    '/custom-timer/styles.css',
    '/custom-timer/icon.svg',
    '/manifest.json',
    '/miczthemike.ico',
    '/micz-corner-wheel-logo.webp',
    '/apple-touch-icon.png',
    '/icon-192.png',
    '/icon-maskable-192.png',
    '/icon-512.png',
    '/icon-maskable-512.png',
    '/I2CS__1_.png',
    '/PROXYPlus.png',
    '/photo_2026-05-30_19-18-49.jpg'
];

self.addEventListener('install', (event) => {
    self.skipWaiting();
    event.waitUntil(
        caches.open(CACHE_NAME).then((cache) => {
            return cache.addAll(PRECACHE_ASSETS).catch((err) => {
                console.warn('[SW] Precache non-critical issue:', err);
            });
        })
    );
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys().then((keys) => {
            return Promise.all(
                keys.map((key) => {
                    if (key !== CACHE_NAME) {
                        return caches.delete(key);
                    }
                })
            );
        }).then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (event) => {
    const request = event.request;

    if (request.method !== 'GET' || !request.url.startsWith('http')) {
        return;
    }

    if (request.mode === 'navigate') {
        event.respondWith(
            fetch(request)
                .then((networkResponse) => {
                    if (networkResponse && networkResponse.ok) {
                        const copy = networkResponse.clone();
                        caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                    }
                    return networkResponse;
                })
                .catch(async () => {
                    const cached = await caches.match(request);
                    if (cached) return cached;
                    const indexFallback = await caches.match('/index.html');
                    if (indexFallback) return indexFallback;
                    const rootFallback = await caches.match('/');
                    if (rootFallback) return rootFallback;
                    return new Response('Offline - miczthemike Portfolio', {
                        headers: { 'Content-Type': 'text/html' }
                    });
                })
        );
        return;
    }

    event.respondWith(
        caches.match(request).then((cachedResponse) => {
            if (cachedResponse) {

                if (request.url.startsWith(self.location.origin)) {
                    fetch(request).then((networkResponse) => {
                        if (networkResponse && networkResponse.ok) {
                            caches.open(CACHE_NAME).then((cache) => cache.put(request, networkResponse));
                        }
                    }).catch(() => {});
                }
                return cachedResponse;
            }

            return fetch(request).then((networkResponse) => {
                if (networkResponse && networkResponse.ok && request.url.startsWith(self.location.origin)) {
                    const copy = networkResponse.clone();
                    caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
                }
                return networkResponse;
            });
        })
    );
});
