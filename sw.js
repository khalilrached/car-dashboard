const C='cardash-6';
self.addEventListener('install',e=>e.waitUntil(caches.open(C).then(c=>c.addAll(['./','obd.js','three.min.js','scene3d.js','garage.js','cars.js','concept.js','manifest.webmanifest','icon.svg'])).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('cardash-')&&x!==C).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET')return;e.respondWith(fetch(e.request).then(r=>{const k=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(e.request,k)));return r}).catch(()=>caches.match(e.request)))});
