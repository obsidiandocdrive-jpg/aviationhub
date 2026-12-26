// Opens the Hub from this device's copy, then fetches any newer files for the next start.
const CACHE = 'hub-v1';
const FILES = ['./', 'hub-search.js', 'hub-names.js', 'manifest.json', 'hub-192.png'];
const paths = FILES.map(f => new URL(f, self.location).pathname);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
  .then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('hub-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Only the Hub's own files. The apps inside it always come from the network.
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !paths.includes(url.pathname)) return;
  const fresh = fetch(url.pathname, { cache: 'no-cache' }).then(async r => {
    if (r.ok && !r.redirected) await (await caches.open(CACHE)).put(url.pathname, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(url.pathname).then(hit => hit || fresh));
});
