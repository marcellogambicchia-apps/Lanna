/* Lanna Web: precache integrale verificata per scope. Non modifica gli archivi locali. */
const HASH=Object.freeze({
  "./apple-touch-icon.png": "997091af8d81f51c14414f7a4f8ed5b3ca6e493f34c16c07ea1bc01d2aa3e882",
  "./assets/jsqr-1.4.0.js": "bc40c8a15196236b2314db0856f72ca0b49980cd5413b8c852a7349f5fee0859",
  "./assets/jsqr-LICENSE.txt": "c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08",
  "./assets/lanna-device-sync.mjs": "e334acdab9462f5ad6d81d810de46e7e01295d478d3bb90596ccb8e006ecf305",
  "./assets/lanna-sync-review.mjs": "1127b626e866910d685163219fc4f784f6428f117cd52a97dc25dfe30aa6d7a7",
  "./assets/lanna-web-pin-core.mjs": "d9c469345730cb40be364708c23254488b4c45b5262069b9cb0f5134a65e18c7",
  "./assets/lanna-web-pin.css": "68b0ee6551eb383eb5cf00b9046dadd40a8306fae3e158b95eedeaa4d742eeea",
  "./assets/lanna-web-pin.mjs": "e4a0ce8c3d4daeb94f084aef16be6c88ac7cf0a3c941a0074c3eae3efa701967",
  "./assets/lanna-web-push.js": "cefe55e919150647cd875359fc697a455aaf25d27092224847389e74d08d5816",
  "./assets/lanna-web.js": "a412eec12219a2a105d5c73be6a0565061bbf1128d4472b8e7b89ad1076e5212",
  "./assets/lanna-wifi-lab.css": "47ac79841296e4d2eb0579abfa45ba521c59ce803f55b4e3072b56cbe3c419f4",
  "./assets/lanna-wifi-lab.js": "d4aa8b3f859bdbcfa562b7714805ba8a4b15e6ee0eb7012d87846b0d65db2d9a",
  "./assets/lanna-wifi-pages.js": "50228e086a002b571dacd5e72c341ed8fe746031d9d49533d108921c2356f0a5",
  "./assets/qrcode-generator-1.4.4.js": "18ae399f81182bc9de916e9c77b195df20cc58d6f2d55a62b085a299f1bf1780",
  "./assets/qrcode-generator-LICENSE.txt": "40e01104d7c960299753c0599d29547833dc5c8399d4ba976a511ef218878939",
  "./icon-192.png": "268f9be64d348b78bf444765097675b5290a15c163fcf5cdec8f82fcc9a40b81",
  "./icon-512.png": "9adf494fb4c9dee10bbd231b7403d47a8b69cbea7c4a554e3db594e71f6774b4",
  "./index.html": "45c1f3736171d928be4d8cc1c685ebbfb0441e9e6294457ce284957805213e69",
  "./lanna-intro.mp4": "5814e0164ed7cf21575e1673ebbef3438186ca4f5aa0e33aa281ef09cd8a897f",
  "./manifest.webmanifest": "bfd8ebe8a30f328dcd00a2db72c1f9e4e64f2d6d67c13fdd9f7ff6f625353e1d",
  "./push/onesignal/OneSignalSDKWorker.js": "1dce382f0eb1d49cb8d2036e516bce26d7477e0c053bbd5477f1f6ec8b163847",
  "./sounds28/lanna-bell-chat.wav": "055d8eae804188c7ce571e0b84636cb38d0a56f0f676f3ae0eb3a1a4e38b7d3a",
  "./sounds28/lanna-bell-send.wav": "b5feec57a2fe84314aeb5ccb1d173f51f24110b06efb21aa7340ed52c9a55677",
  "./sounds28/lanna-bell.wav": "cca9fb0ca724acb2c00e41b269ba0333a258bdb057d0087368364ec08f005310",
  "./sounds28/lanna-classic.wav": "3ffee309c59766b14920a28e6856a55a30765afb68f0d31aad7823157ecfa308",
  "./sounds28/lanna-crystal-chat.wav": "9f9fcb56783c718261807889ce1c484d62e0db43b02a23f199fad1e573a42a0c",
  "./sounds28/lanna-crystal-send.wav": "9aaff9d99fa27c3f7c5d268e65ee2b8566be9f66c90882c84c1f667029c7f37a",
  "./sounds28/lanna-crystal.wav": "2faa5877aebc289763bf95bb5b1a808286afa7f90ad68c38dfb70ed9107866ad",
  "./sounds28/lanna-drop-chat.wav": "1e19e204e868ab5b9036509ff5e6fd28b68b1449a7f7f2ee36d3d9650bacebf0",
  "./sounds28/lanna-drop-send.wav": "6455908ff7b45d454924cad54f56575cb75b21a63c69ddf74bb894a904d4b8d4",
  "./sounds28/lanna-drop.wav": "91f8dd52fb92b95318be120a0627885703cc6f6bb1767e9fe2c1cc2231d2dd12",
  "./sounds28/lanna-soft-chat.wav": "28c4b093711c8fde140d54d9e97308cfb5648a57026376fb4f84b970506b8c52",
  "./sounds28/lanna-soft-send.wav": "dc951073cd84c13e838832d7c1895db2ff93c7f834ee41f5337bc63b0f84f2cb",
  "./sounds28/lanna-soft.wav": "3b7c60d822ecb0e713a43c280cb331384f83932934207ef63287582bdceb3027",
  "./sounds28/lanna-wood-chat.wav": "492696ed07f444bc792aeb4dae5781f73507e1cf709f463897580aced6ced685",
  "./sounds28/lanna-wood-send.wav": "2af3be85af068014b2688d35d94cee7b8b6f6c0fd998e9687b9c3e661907504d",
  "./sounds28/lanna-wood.wav": "80536382d323d86b07f0406d41ecc8963e6164310eb8fe4d2825a6d52ed4cf02",
  "./vendor/SheetJS-0.20.3-LICENSE": "4d2a38ac35cda06a555c84074a819d413339cd3691b822cae50f8f322fe01f64",
  "./vendor/Tesseract-Core-4.0.4-LICENSE": "c6596eb7be8581c18be736c846fb9173b69eccf6ef94c5135893ec56bd92ba08",
  "./vendor/lang/Tessdata-Fast-COPYRIGHT.txt": "33fb8161898e34fcf5c6b8585d6be97642d7e8f34a922e783c6c5c970d0b09ad",
  "./vendor/lang/eng.traineddata.gz": "75d12471a3f70f776364ddbbeb5032cce3e5457df4e7c3515cf2dfa08cb2e3c5",
  "./vendor/lang/ita.traineddata.gz": "02cdb2adc096f65d5f746a5dd7c909497e113a86ed8a1a0fb19518e0955974a6",
  "./vendor/pdf.mjs": "f1ee2b86d34109a9d3475b23f26882e1c8df38e051a74e4f1e8fd72c9a51885a",
  "./vendor/pdf.worker.mjs": "43710009ea26bfbcb615524946e46e3aaf8ad927514f5e465e8ff6d18044ffe9",
  "./vendor/tesseract-core.wasm": "a26ae92906331aa6303bda75e940ed56ae7d3f80ee60ad4074572405b25a83f7",
  "./vendor/tesseract-core.wasm.js": "c7309ce105c085c6afffc18090d29a271c4991526a179b0a78b61ee708f5a09d",
  "./vendor/tesseract.min.js": "99d4a84071a4d6c084a1a2a32f4df9a2290b2ad7da8270ee5d4fb152333e7440",
  "./vendor/tesseract.min.js.LICENSE.txt": "cdf963ced7d25a0f98901a547647b4d6e2dbe0197fd78c87a059a87b0e542fe2",
  "./vendor/worker.min.js": "c1c22bcc747e414ed95e12c99a2480740bfd6ba038836edc8f28df836825fdcf",
  "./vendor/worker.min.js.LICENSE.txt": "45f54171aeaa1d10c0c1a66f374b7bba1f02472b1487fbe892eec04f840002ac",
  "./vendor/xlsx.full.min.js": "cc015130aa8521e7f088f88898eba949ccdcbfb38df0bd129b44b7273c3a6f41"
});
const VERSION="7337dc04024e";
// LANNA_RELEASE_NOTES {"version":"1.1.3","it":["La nuvoletta scorre al tocco e mantiene le proporzioni del verticale anche ruotando l’iPhone.","Sicurezza: PIN facoltativo e recupero con risposta di almeno quattro lettere.","Sincronizza: Conto condiviso e prova con movimenti fittizi, senza modificare l’archivio."],"en":["The capsule slides on tap and keeps the same proportions when rotating the phone.","Security: optional PIN and recovery answer with at least four letters.","Sync: shared account and a connection test with fictional transactions only."]}
const ROOT=new URL('./',self.registration.scope),PREFIX='lanna-web:'+encodeURIComponent(ROOT.pathname)+':',CACHE=PREFIX+VERSION+":polish-45c1f3736171";
const absolute=p=>new URL(p,ROOT);
const list=new Map(Object.keys(HASH).map(p=>[absolute(p).pathname,p]));
const HOME=absolute('./index.html');
async function load(path) {
 const req=new Request(absolute(path),{cache:'reload',credentials:'same-origin',redirect:'error'}),res=await fetch(req);
 if(!res.ok||res.type==='opaque')throw Error('Risorsa non disponibile: '+path);
 const buf=await res.clone().arrayBuffer();
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),x=>x.toString(16).padStart(2,'0')).join('');
 if(digest!==HASH[path])throw Error('Risorsa non integra: '+path);
 return res;
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
 const cache=await caches.open(CACHE);
 try{const outcomes=await Promise.allSettled(Object.keys(HASH).map(async p=>cache.put(absolute(p),await load(p))));
 const bad=outcomes.find(x=>x.status==='rejected');if(bad)throw bad.reason;
 await self.skipWaiting();}catch(e){await caches.delete(CACHE);throw e;}
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key!==CACHE&&key.startsWith(PREFIX))await caches.delete(key);
 await self.clients.claim();
})()));
async function range(response,value) {
 const m=/^bytes=(\d*)-(\d*)$/.exec(value);if(!m||(!m[1]&&!m[2]))return response;
 const b=await response.arrayBuffer(),n=b.byteLength;
 const suffix=m[1]==='',start=suffix?Math.max(0,n-Number(m[2])):Number(m[1]);
 const end=suffix||m[2]===''?n-1:Math.min(Number(m[2]),n-1);
 if(start>=n||end<start)return new Response(null,{status:416,headers:{'Content-Range':'bytes */'+n}});
 const headers=new Headers(response.headers);headers.delete('Content-Encoding');headers.set('Content-Range','bytes '+start+'-'+end+'/'+n);headers.set('Content-Length',String(end-start+1));headers.set('Accept-Ranges','bytes');
 return new Response(b.slice(start,end+1),{status:206,headers});
}
self.addEventListener('fetch',event=>{
 const req=event.request,u=new URL(req.url);
 if(req.method!=='GET'||u.origin!==ROOT.origin||!u.pathname.startsWith(ROOT.pathname))return;
 if(u.searchParams.has('walletpro_check'))return;
 const p=req.mode==='navigate'&&(u.pathname===ROOT.pathname||u.pathname===HOME.pathname)?'./index.html':list.get(u.pathname);
 if(!p)return;
 event.respondWith((async()=>{
  const cache=await caches.open(CACHE),k=absolute(p);let hit=await cache.match(k);
  if(!hit){try{hit=await load(p);await cache.put(k,hit.clone());}catch{return new Response('Risorsa non disponibile',{status:503});}}
  const r=req.headers.get('Range');return r&&p.endsWith('.mp4')?range(hit,r):hit;
 })());
});

// Handle only Lanna’s local welcome; OneSignal handles its own remote pushes separately.
self.addEventListener('notificationclick',event=>{
 if(event.notification.tag!=='lanna-welcome')return;
 event.notification.close();
 event.waitUntil((async()=>{
  for(const client of await self.clients.matchAll({type:'window',includeUncontrolled:true})){
   const current=new URL(client.url);
   if(current.origin===ROOT.origin&&current.pathname.startsWith(ROOT.pathname)){
    await client.focus();return;
   }
  }
  await self.clients.openWindow(ROOT.href);
 })());
});

self.addEventListener('message',event=>{
 if(event.data==='lanna-web-version'&&event.ports.length===1)event.ports[0].postMessage(VERSION);
});
