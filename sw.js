// Nettverk først, slik at alle får siste versjon. Hurtiglageret er bare reserve ved dårlig dekning.
const VERSION = 'julekampen-dev';
const BIG = 'julekampen-ansikt-1'; // de store filene for selfiefiltre endres sjelden
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith('julekampen-') && k !== VERSION && k !== BIG).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const keep = (name) => fetch(e.request).then((r) => { if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(name).then((k) => k.put(e.request, c)).catch(() => {})); } return r; });
  if (u.pathname.includes('/vendor/mediapipe/')) e.respondWith(caches.open(BIG).then((c) => c.match(e.request)).then((r) => r || keep(BIG)));
  else e.respondWith(keep(VERSION).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || Response.error())));
});
