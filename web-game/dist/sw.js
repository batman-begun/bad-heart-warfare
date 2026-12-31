const cacheName='bhw-game-21',assets='shore.webp maneuvers.js plumes.js finish.js index.html game.css game.js sim.js mvp.json motion.js models.js audio.js sfx/warfare.wav world.js overlay.js merge.js three.core.min.js three.module.js vietnamese.woff2 latin-ext.woff2 latin.woff2 title.woff2 icon192.png icon512.png crest.svg cover.webp sky.webp grit.png manifest.webmanifest'.split(' ')
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(cacheName)
 await c.addAll(assets.filter(x=>x!=='index.html').map(path=>new Request(path,{cache:'reload'})))
 const html=await fetch('./',{cache:'reload'})
 if(!html.ok)throw Error('Cannot cache campaign')
 await c.put('index.html',new Response(await html.arrayBuffer(),{headers:{'Content-Type':'text/html; charset=utf-8'}}))
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 await clients.claim()
 for(const k of await caches.keys())if(k.startsWith('bhw-game-')&&k!==cacheName)await caches.delete(k)
})()))
self.addEventListener('fetch',e=>{
 const req=e.request,u=new URL(req.url)
 if(req.method!=='GET'||!u.href.startsWith(self.registration.scope))return
 const file=u.pathname.slice(new URL(self.registration.scope).pathname.length)||'index.html'
 if(!assets.includes(file))return
 if(req.mode==='navigate'){
   e.respondWith(fetch(req).catch(async()=>{
     const cached=await caches.match('index.html',{cacheName}).catch(()=>null)
     return cached||new Response('<a href="/play/">Open Bad Heart online</a>',{headers:{'Content-Type':'text/html'}})
   }))
 }else e.respondWith(caches.match(file,{cacheName}).catch(()=>null).then(r=>r||fetch(req)))
})
