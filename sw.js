/* 傷病補助案件管理 離線快取。更新 App（重新打包 app.enc）時，把版本號 C 改掉（例如 wc-v9），使用者下次開啟就會更新。 */
const C='wc-v9';
const A=['./','./index.html','./app.enc','./manifest.json','./icon.svg','./icon-192.png','./icon-512.png'];
const FONT=/^https:\/\/fonts\.(googleapis|gstatic)\.com\//;
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(A)));self.skipWaiting()});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))));self.clients.claim()});
self.addEventListener('fetch',e=>{
  const req=e.request;if(req.method!=='GET')return;
  const url=new URL(req.url),same=url.origin===location.origin;
  if(!same&&!FONT.test(req.url))return;
  // 自家檔案：網路優先（拿到新版就更新快取），離線時用快取；字型：快取優先
  if(same){
    e.respondWith(fetch(req).then(res=>{if(res.ok){const cp=res.clone();caches.open(C).then(c=>c.put(req,cp))}return res})
      .catch(()=>caches.match(req,{ignoreSearch:true}).then(r=>r||caches.match('./index.html'))));
  }else{
    e.respondWith(caches.match(req).then(r=>r||fetch(req).then(res=>{const cp=res.clone();caches.open(C).then(c=>c.put(req,cp));return res})));
  }
});
