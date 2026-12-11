// Service worker — makes the site installable and keeps it usable on a weak
// network in the court complex. Pages: network first, cached copy offline.
// Built assets (hashed file names): cache first. Also shows push notifications.
// Registered as /sw.js?dev (the dev server): the notifications only, nothing is saved.
const CACHE = 'dba-v1';
const DEV = new URL(self.location).searchParams.has('dev');
const SHELL = ['/', '/manifest.webmanifest', '/logo.svg', '/icons/icon-192.png'];

self.addEventListener('install', (e) => {
  if (DEV) return e.waitUntil(self.skipWaiting());
  return e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (DEV) return;
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  // Page loads: try the network, fall back to the cached app shell.
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('/', copy)); return res; })
        .catch(() => caches.match('/')),
    );
    return;
  }

  // Hashed build files, fonts and images: cache first.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/images/') || url.pathname.startsWith('/icons/')) {
    e.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
  }
});

// A message from the server through Firebase (backend services/firebase.js), in its `data`: { title, body, url, tag }.
// The same tag replaces the older message.
self.addEventListener('push', (e) => {
  let m = {};
  try { m = e.data.json().data ?? {}; } catch { /* shown without a text */ }
  e.waitUntil(self.registration.showNotification(m.title || 'District Bar Association, SAS Nagar', {
    body: m.body || '', tag: m.tag, icon: '/icons/icon-192.png', data: { url: m.url || '/' },
  }));
});

// A tap opens its page: in a window that already shows it, else a new one, so a form being filled in is never lost.
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const { href } = new URL(e.notification.data?.url || '/', self.location.origin);
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
    const open = windows.find((w) => w.url === href);
    return open ? open.focus() : self.clients.openWindow(href);
  }));
});
