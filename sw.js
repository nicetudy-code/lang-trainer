// pages: network first (saved copy after 3 s or when offline). audio: saved copy first; a clip is saved the first time it is played.
// Only this folder is handled: other sites (GitHub sync) and other apps on the same origin are left alone.
const PG='lt-pages-v1',AU='lt-audio-v1',KEEP=6000,SCOPE=self.registration.scope;
const key=u=>{const x=new URL(u);return x.origin+x.pathname.replace(/\/$/,'/index.html')};
// nothing here waits for the network: Safari can stay in "installing" for good when the page is left meanwhile. The pages save themselves (see the page script)
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(Promise.race([Promise.all([self.clients.claim(),migrate()]),new Promise(s=>setTimeout(s,2000))])));
async function migrate(){  // cache of the old version: move our pages, drop the GitHub answers it had stored by mistake
  if(!await caches.has('v1'))return;
  const o=await caches.open('v1'),c=await caches.open(PG);
  for(const r of await o.keys()){
    if(r.url.startsWith(SCOPE)){const k=key(r.url);if(!await c.match(k)){const m=await o.match(r);if(m)await c.put(k,m)}}
    else if(!r.url.startsWith('https://api.github.com/gists')&&!r.url.startsWith('https://gist.githubusercontent.com/'))continue;
    await o.delete(r)}
  if(!(await o.keys()).length)await caches.delete('v1')}
self.addEventListener('fetch',e=>{
  const r=e.request;if(r.method!='GET'||!r.url.startsWith(SCOPE))return;
  if(r.url.includes('/audio/'))return e.respondWith(audio(r).catch(()=>fetch(r)));
  const net=fetch(r,{cache:'no-cache'}).then(async n=>{if(n.status==200){const x=n.clone();await (await caches.open(PG)).put(key(r.url),x).catch(()=>{})}return n});
  e.waitUntil(net.catch(()=>{}));e.respondWith(page(r,net))});
async function page(r,net){
  const old=await caches.open(PG).then(c=>c.match(key(r.url)));
  if(old)return Promise.race([net.then(n=>n.status>=500?old:n,()=>old),new Promise(s=>setTimeout(()=>s(old),3000))]);
  if(r.mode!='navigate')return net;
  return net.catch(()=>new Response('<!DOCTYPE html><html lang=ja><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>オフライン</title><body style="font:16px/1.7 system-ui,sans-serif;padding:24px"><p>いまは電波がなく、この画面はまだ端末に保存されていません。</p><p>電波のある所で一度開くと、次からは電波がなくても開けます。</p><p><a href="index.html">言語の選択へ戻る</a></p>',{headers:{'Content-Type':'text/html; charset=utf-8'}}))}
const busy=new Map();
async function clip(k){
  const c=await caches.open(AU),h=await c.match(k);if(h)return h.arrayBuffer();
  const n=await fetch(k);if(n.status!=200)throw new Error(n.status);
  const b=await n.arrayBuffer();
  await c.put(k,new Response(b,{headers:{'Content-Type':'audio/mpeg','Content-Length':b.byteLength}})).catch(()=>{});
  if(Math.random()<.01){const ks=await c.keys();if(ks.length>KEEP)await Promise.all(ks.slice(0,500).map(x=>c.delete(x)))}
  return b}
async function audio(r){  // Safari asks for byte ranges, so a saved clip is answered in ranges too
  const k=key(r.url);let p=busy.get(k);if(!p){p=clip(k).finally(()=>busy.delete(k));busy.set(k,p)}
  const b=await p,n=b.byteLength,m=/^bytes=(\d*)-(\d*)$/.exec(r.headers.get('range')||''),H={'Content-Type':'audio/mpeg','Accept-Ranges':'bytes'};
  if(!m||m[1]==''&&m[2]=='')return new Response(b.slice(0),{headers:{...H,'Content-Length':n}});
  const s=m[1]==''?Math.max(0,n-m[2]):+m[1],t=m[1]==''||m[2]==''?n-1:Math.min(+m[2],n-1);
  if(s>t)return new Response(null,{status:416,headers:{'Content-Range':`bytes */${n}`}});
  return new Response(b.slice(s,t+1),{status:206,headers:{...H,'Content-Range':`bytes ${s}-${t}/${n}`,'Content-Length':t-s+1}})}
