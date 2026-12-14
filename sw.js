const VERSION = 'yh-journal-v9';
const PAGE = './index.html';
const EXTRA = ['./', './manifest.webmanifest', './icon-192.png', './icon-512.png', './apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(VERSION)
      // the page itself must be saved; the other files are optional, so one missing icon cannot break the install
      .then((c) => c.add(PAGE).then(() => Promise.all(EXTRA.map((u) => c.add(u).catch(() => {})))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
  if (!sameOrigin && !isFont) return;

  if (req.mode === 'navigate') {
    const saved = () => caches.match(PAGE);
    // Page: network first so updates arrive. A 404 or server error counts as a failure, so the saved copy is used.
    const net = fetch(req, { cache: 'no-cache' }).then((res) => {
      if (!res.ok) throw new Error('bad response');
      const copy = res.clone();
      caches.open(VERSION).then((c) => c.put(PAGE, copy));
      return res;
    });
    // Slow or stuck network: open the saved copy after 3 seconds.
    const slow = new Promise((resolve) => setTimeout(resolve, 3000)).then(saved).then((hit) => hit || net);
    e.respondWith(Promise.race([net, slow]).catch(() => saved().then((hit) => hit || Response.error())));
    e.waitUntil(net.catch(() => {}));
    return;
  }
  // Everything else: saved copy first, refresh it in the background.
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req).then((res) => {
        if (res && (res.ok || res.type === 'opaque')) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
        return res;
      }).catch(() => hit || Response.error());
      return hit || net;
    })
  );
});
