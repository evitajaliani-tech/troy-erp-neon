/* TROY ERP: allow installation, never persist ERP records or authenticated pages. */
const CACHE='troy-erp-offline-v1';
const OFFLINE='/offline.html';
self.addEventListener('install',event=>{
 event.waitUntil(caches.open(CACHE).then(cache=>cache.add(OFFLINE)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
 event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('troy-erp-offline-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
 const request=event.request;
 if(request.method!=='GET'||request.mode!=='navigate')return;
 const url=new URL(request.url);
 if(url.origin!==self.location.origin||url.pathname.startsWith('/api/'))return;
 event.respondWith(fetch(request,{cache:'no-store'}).catch(async()=> (await caches.match(OFFLINE))||new Response('TROY ERP membutuhkan koneksi internet.',{status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}})));
});
