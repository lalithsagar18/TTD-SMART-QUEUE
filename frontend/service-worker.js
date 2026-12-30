// Keeps the app itself on the phone, so it opens with no network and can show a saved pass or check
// passes at a gate. Bookings and sign-ins are never cached: everything under /api goes to the server.
// The build fills in the two names below (see vite.config.ts).
const CACHE = 'ttd-__VERSION__';
const SHELL = __SHELL__;

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

const keep = (key, reply) => {
  const copy = reply.clone();
  void caches.open(CACHE).then((cache) => cache.put(key, copy));
};

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;

  if (request.mode === 'navigate') {
    // the newest page while there is a network, the kept one when there is not
    event.respondWith(
      fetch(request)
        .then((reply) => {
          if (reply.ok && reply.headers.get('content-type')?.includes('text/html')) keep('/', reply);
          return reply;
        })
        .catch(() => caches.match('/', { ignoreVary: true }).then((kept) => kept || Response.error())),
    );
    return;
  }

  // built files carry a fingerprint in their name, so a kept copy is always right
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then(
      (kept) =>
        kept ||
        fetch(request).then((reply) => {
          if (reply.ok && url.pathname.startsWith('/assets/')) keep(request, reply);
          return reply;
        }),
    ),
  );
});
