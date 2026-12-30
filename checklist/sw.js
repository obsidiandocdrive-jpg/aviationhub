const C='launch-v1';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['launch.html','hub-192.png','manifest.json']))));
self.addEventListener('fetch',e=>{if(e.request.mode==='navigate')e.respondWith(fetch(e.request).catch(()=>caches.match('launch.html')));else if(e.request.url.endsWith('.png'))e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request)))});
