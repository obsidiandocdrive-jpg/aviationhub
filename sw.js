// Opens the Hub from this device's copy, then fetches any newer files for the next start.
const CACHE = 'hub-v39';
const FILES = ['./', 'hub-search.js', 'hub-hover.js', 'hub-names.js', 'manifest.json', 'hub-192.png',
  'device.html', 'hub-keys.js', 'hub-save.js', 'hub-zoom.js', 'device-pins.js', 'device-ocr.js', 'device-control.js', 'device-activity.js', 'device-menu.js', 'icon-192.png', 'icon-512.png', 'device-notes.js', 'device-page.js', 'marks-transfer.js', 'hub-device.js',
  // The PDF reader, so documents open without a connection.
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/spark-md5/3.0.2/spark-md5.min.js'];
const urls = FILES.map(f => new URL(f, self.location).href);
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE)
  .then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' }))))
  .then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(keys => Promise.all(keys.filter(k => k.startsWith('hub-') && k !== CACHE).map(k => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Only the files listed above. The online apps inside the Hub come from the network.
  const key = url.origin + url.pathname;
  if (e.request.method !== 'GET' || !urls.includes(key)) return;
  const fresh = fetch(key, { cache: 'no-cache' }).then(async r => {
    if (r.ok && !r.redirected) await (await caches.open(CACHE)).put(key, r.clone());
    return r;
  });
  e.waitUntil(fresh.catch(() => {}));
  e.respondWith(caches.match(key).then(hit => hit || fresh));
});
