const CACHE='tdh-shell-v3';
self.addEventListener('install',event=>{event.waitUntil(caches.open(CACHE).then(c=>c.addAll(['/offline.html','/platform.css','/icon-192.png','/icon-512.png'])))});
self.addEventListener('activate',event=>{event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('tdh-shell-')&&k!==CACHE).map(k=>caches.delete(k)))))});
self.addEventListener('fetch',event=>{const u=new URL(event.request.url);if(event.request.method!=='GET'||u.origin!==location.origin||u.pathname.startsWith('/api/'))return;if(event.request.mode==='navigate'){event.respondWith(fetch(event.request).catch(()=>caches.match('/offline.html')))}else if(['/platform.css','/icon-192.png','/icon-512.png'].includes(u.pathname)){event.respondWith(fetch(event.request).catch(()=>caches.match(event.request)))}});

self.addEventListener('notificationclick',event=>{event.notification.close();event.waitUntil(clients.openWindow('/rental'))});
