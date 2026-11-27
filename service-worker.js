const CACHE = 'german-trainer-86d1770ec7d8eded';
const CORE = [
  "./assets/ad.css",
  "./assets/ad.html",
  "./assets/ad.js",
  "./assets/favicon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/maskable-512.png",
  "./index.html",
  "./js/ads.js",
  "./js/app.js",
  "./js/audio-config.js",
  "./js/core/conjugation.js",
  "./js/core/dictation.js",
  "./js/core/i18n.js",
  "./js/core/icons.js",
  "./js/core/league.js",
  "./js/core/packed-audio.js",
  "./js/core/piper-worker.js",
  "./js/core/piper.js",
  "./js/core/seasonal.js",
  "./js/core/shared-audio.js",
  "./js/core/speech.js",
  "./js/core/state.js",
  "./js/core/translation.js",
  "./js/data.js",
  "./js/data/dictation-audio.json",
  "./js/data/dictation-titles.json",
  "./js/data/dictations-legacy.json",
  "./js/data/dictations.json",
  "./js/data/glosses.json",
  "./js/data/i18n/messages.json",
  "./js/data/i18n/patterns.json",
  "./js/data/readings.json",
  "./js/data/seasonal-events.json",
  "./js/data/teacher-notes.json",
  "./js/data/translations.json",
  "./js/data/verbs-lexicon.json",
  "./js/features/competition.js",
  "./js/features/dashboard.js",
  "./js/features/dictation.js",
  "./js/features/reader.js",
  "./js/features/seasonal.js",
  "./js/features/settings.js",
  "./js/features/skills.js",
  "./js/start.js",
  "./manifest.webmanifest",
  "./styles/base.css",
  "./styles/dashboard.css",
  "./styles/header.css",
  "./styles/notebook.css",
  "./styles/olive.css",
  "./styles/pearl.css",
  "./styles/skills.css",
  "./styles/tokens.css",
  "./styles/verbs.css"
];
const urls = new Set(CORE.map(path=>new URL(path,self.registration.scope).href));
const shell = new URL('./index.html', self.registration.scope).href;
const audioConfig = new URL('./js/audio-config.js', self.registration.scope).href;
const audioRoot = new URL('./assets/audio/', self.registration.scope).href;
const audioCache = 'gt-shared-audio-v2';
// Piper uses OPFS for the model itself. Cache only runtime assets on demand,
// independent of shell releases; no neural-model prefetch at install.
const piperRuntime = 'gt-piper-runtime-v1';
function piperRuntimeAsset(url) {
  return (url.origin === 'https://esm.sh' && /(?:piper-tts-web|onnxruntime-web|onnxruntime-common)/.test(url.pathname)) ||
    (url.origin === 'https://cdn.jsdelivr.net' && /^\/npm\/(?:onnxruntime-web@1\.18\.0\/|@diffusionstudio\/piper-wasm@1\.0\.0\/)/.test(url.pathname)) ||
    (url.origin === 'https://cdnjs.cloudflare.com' && url.pathname.startsWith('/ajax/libs/onnxruntime-web/1.18.0/'));
}
async function cachedPiperRuntime(req) {
  const cache = await caches.open(piperRuntime);
  const hit = await cache.match(req);
  if (hit) return hit;
  const response = await fetch(req);
  if (response.ok && response.type !== 'opaque') try {await cache.put(req,response.clone());}catch{}
  return response;
}
// Keep a bounded cache of recordings already played, rather than download all MP3s at install.
async function sharedRecording(req) {
  const cache=await caches.open(audioCache);
  const key=new Request(req.url);
  let response=await cache.match(key);
  if(!response){
    response=await fetch(key);
    if(!response.ok || response.status!==200 || !/^(audio\/|application\/octet-stream)/i.test(response.headers.get('content-type')||''))return response;
    try{
      await cache.put(key,response.clone());
      const keys=await cache.keys();
      for(const old of keys.slice(0,Math.max(0,keys.length-76)))await cache.delete(old);
    }catch{} // Quota or private browsing: playback still works.
  }
  const range=req.headers.get('range');
  if(!range)return response;
  const data=await response.arrayBuffer(), size=data.byteLength;
  const match=/^bytes=(\d*)-(\d*)$/.exec(range);
  let start=0,end=size-1;
  if(match){
    if(match[1]){start=Number(match[1]);if(match[2])end=Math.min(Number(match[2]),size-1);}
    else if(match[2])start=Math.max(0,size-Number(match[2]));
    else start=size;
  }else start=size;
  if(start>=size || start>end)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${size}`}});
  return new Response(data.slice(start,end+1),{status:206,headers:{'Content-Type':response.headers.get('content-type')||'audio/mpeg','Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':String(end-start+1),'Accept-Ranges':'bytes'}});
}

self.addEventListener('install',event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE);
    await cache.addAll(CORE.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    for(const key of await caches.keys()){
      if(key.startsWith('german-trainer-') && key!==CACHE)await caches.delete(key);
    }
    if(self.registration.navigationPreload)await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const url=new URL(req.url),scope=new URL(self.registration.scope);
  if(piperRuntimeAsset(url)){event.respondWith(cachedPiperRuntime(req).catch(()=>fetch(req)));return;}
  if(url.origin!==scope.origin)return;
  if(url.href.startsWith(audioRoot) && /^(?:[0-9a-f]{8}\.mp3|pack-\d{2}\.bin)$/.test(url.pathname.split('/').at(-1))){
    event.respondWith(sharedRecording(req).catch(()=>fetch(req)));
  }else if(url.href===audioConfig || url.href===new URL('eva-v1/index.json',audioRoot).href){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{const response=await fetch(req,{cache:'no-cache'});if(response.ok){await cache.put(req,response.clone());return response;}}catch{}
      return await cache.match(req)||Response.error();
    })());
  }else if(req.mode==='navigate' && [scope.pathname,new URL(shell).pathname].includes(url.pathname)){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      try{
        const response=await event.preloadResponse || await fetch(req);
        if(response.ok){
          const source=await response.clone().text();
          if(source.includes('name="trainer-release" content="'+CACHE+'"')){
            await cache.put(shell,response.clone());
            return response;
          }
          // A newer shell can depend on files the current worker has not installed.
          const previous=await cache.match(shell);
          self.registration.update().catch(()=>{});
          return previous || response;
        }
      }catch{}
      return await cache.match(shell) || Response.error();
    })());
  }else if(urls.has(url.href)){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE);
      return await cache.match(req) || fetch(req);
    })());
  }
});
