const cacheName='heimdall-shell-13', base=self.registration.scope;
const core=['./','app.js','uppsetning.js','gogn.js','drive.js','bokhald.js','seljendur.js','samanburdur.js','samanburdur.css','style.css','icons.js','reader.js','bifrost.webp','icon-192.png','icon-512.png','app.webmanifest','vendor/ui.woff2','vendor/title.woff2','vendor/tesseract.min.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(core)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const k of await caches.keys()) if(k.startsWith('heimdall-shell-')&&k!==cacheName)await caches.delete(k);
 await self.clients.claim();
})()));
async function receive(req){
 const files=(await req.formData()).getAll('documents');
 if(!files.length||files.length>30||files.some(f=>!(f instanceof File)||!f.size||f.size>25*1024*1024))return Response.redirect(base+'?invalid=1',303);
 const id=crypto.randomUUID(), db=await caches.open('heimdall-incoming');
 for(const [i,f] of files.entries())await db.put(base+'incoming/'+id+'/'+i,new Response(f,{headers:{'x-file':encodeURIComponent(f.name)}}));
 return Response.redirect(base+'?share='+id,303);
}
self.addEventListener('fetch',e=>{
 const r=e.request;
 if(r.method==='POST'&&r.url===base+'share'){e.respondWith(receive(r));return}
 if(r.method!=='GET'||!r.url.startsWith(base))return;
 const path=r.url.slice(base.length).split('?')[0];
 if(!core.includes(path)&&path!==''&&!path.startsWith('vendor/'))return;
 const key=base+path;
 e.respondWith((async()=>{const c=await caches.open(cacheName);const stored=await c.match(key);
 if(stored&&path.startsWith('vendor/'))return stored;
 try{const res=await fetch(r);if(res.ok&&!res.redirected)await c.put(key,res.clone());return res}
 catch{ return stored||Response.error() }})());
});
