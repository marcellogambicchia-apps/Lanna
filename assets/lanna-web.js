(() => {
 'use strict';
 const root = new URL('./', location.href);
 if (window.isSecureContext && 'serviceWorker' in navigator) {
   navigator.serviceWorker.register(new URL('sw.js', root), {scope: root.pathname, updateViaCache: 'none'}).catch(error => console.warn('Lanna: offline non ancora disponibile',error));
 }
 const polish=()=>{
   for (const id of (window.LannaWalletPushPath?[]:['wpNotifyTest','lannaWebPushLegacy'])) {const e=document.getElementById(id);if(e)e.hidden=true;}
   const exportBtn=document.querySelector('#btnExportJson');
   if(exportBtn){
     const label=document.createElement('p');label.className='row-sub';label.style.padding='6px 12px';
     label.setAttribute('role','status');
     const button=document.createElement('button');button.type='button';button.className='action-btn';
     const strings=()=>document.documentElement.lang==='en'?['Request persistent storage','Storage persistence granted. Keep a separate backup.','Persistent storage is not granted by this browser. Keep a separate backup.']:['Proteggi l’archivio nel browser','Persistenza concessa. Conserva comunque un backup separato.','Questo browser non ha concesso la persistenza. Conserva un backup separato.'];
     function translate(){button.textContent=strings()[0];}
     translate();window.addEventListener('lanna:language-changed',translate);
     button.addEventListener('click',async()=>{try{const ok=await navigator.storage?.persist?.();label.textContent=strings()[ok?1:2];}catch(_){label.textContent=strings()[2];}});
     exportBtn.before(button,label);
   }
   document.querySelectorAll('.lanna-privacy-text').forEach(el=>{
     const p=document.createElement('p');
     p.textContent=el.lang==='en'?'Web edition: your archive stays in this browser. Optional Web Push uses OneSignal if available on this site and enabled by you; Lanna does not send transaction data to it. Native app features are not included.':'Edizione web: l’archivio resta in questo browser. Le notifiche Web Push, facoltative, usano OneSignal se disponibili su questo sito e attivate da te; Lanna non invia al servizio dati sui movimenti. Le funzioni native dell’app non sono incluse.';
     el.append(p);
   });
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',polish,{once:true});else polish();
})();

(() => {
 'use strict';
 const current=document.querySelector('meta[name="lanna-web-release"]')?.content;
 if(!/^[a-f0-9]{12}$/.test(current??'')||window.Capacitor?.isNativePlatform?.())return;
 const root=new URL('./',location.href), worker=new URL('sw.js',root);
 const demo=false;
 let remote=demo?'preview':'', dismissed='', checking=false, updating=false, failure=false, failureReason='';
 let notes=null;
 function releaseNotes(source){
   const line=source.match(/^\/\/ LANNA_RELEASE_NOTES ([^\r\n]{1,2048})$/m)?.[1];
   if(!line)return null;
   try{
     const p=JSON.parse(line);
     if(typeof p?.version!=='string'||!/^\d+\.\d+\.\d+T?(?: R\d+(?:\.\d+)*)?$/.test(p.version))return null;
     const list=key=>Array.isArray(p[key])?p[key].filter(x=>typeof x==='string'&&x.trim()&&x.length<=160).slice(0,3):[];
     return {version:p.version,it:list('it'),en:list('en')};
   }catch{return null;}
 }
 const banner=document.createElement('aside');
 banner.dataset.testid='lanna-web-update';
 banner.setAttribute('aria-label','Aggiornamento Lanna');
 banner.hidden=true;
 banner.style.cssText='display:none;position:fixed;z-index:1100;top:50%;left:50%;transform:translate(-50%,-50%);width:min(420px,calc(100% - 32px));max-height:calc(100dvh - 32px - env(safe-area-inset-top,0px) - env(safe-area-inset-bottom,0px));overflow:auto;box-sizing:border-box;padding:20px;align-items:stretch;gap:12px;flex-direction:column;border:1px solid var(--border,#b8c5d6);border-radius:26px;background:var(--card,var(--bg,#fff));color:var(--text,#20202a);box-shadow:0 12px 40px #12203d4d';
 const heading=document.createElement('div'), label=document.createElement('span'), message=document.createElement('strong'), improvements=document.createElement('ul'), actions=document.createElement('div');
 heading.style.cssText='display:flex;flex-direction:column;gap:5px';
 label.style.cssText='width:fit-content;padding:4px 10px;border-radius:20px;background:#0756ac;color:#fff;font-size:12px;font-weight:700';
 message.setAttribute('role','status');
 message.style.cssText='font-size:20px;line-height:1.2';
 improvements.style.cssText='margin:0;padding-inline-start:20px;font-size:14px;line-height:1.4';
 actions.style.cssText='display:flex;justify-content:center;flex-wrap:wrap;gap:8px';
 const apply=document.createElement('button'), close=document.createElement('button');
 for(const b of [apply,close]){b.type='button';b.style.cssText='min-height:44px;min-width:44px;border-radius:22px;cursor:pointer;font:inherit;font-weight:700;padding:6px 16px';}
 apply.style.cssText+=';border:0;background:#0756ac;color:#fff';
 close.style.cssText+=';color:inherit;background:transparent;border:1px solid var(--border,#808b9d)';
 heading.append(label,message);
 actions.append(close,apply);
 banner.append(heading,improvements,actions);
 document.body.append(banner);
 function render(){
   const en=document.documentElement.lang==='en';
   label.textContent=demo?(en?'Preview · '+notes.version:'Anteprima · '+notes.version):(notes?(en?'Version ':'Versione ')+notes.version:'Lanna');
   message.textContent=failure?(failureReason==='draft'?(en?'Close editors and send or clear the chat draft before updating.':'Chiudi le schede di modifica e invia o svuota il testo in chat prima di aggiornare.'):(en?'Update not ready. Try again shortly.':'Aggiornamento non pronto. Riprova tra poco.')):(en?'New version available':'Nuova versione disponibile');
   const entries=notes?.[en?'en':'it']??[];
   improvements.replaceChildren(...entries.map(entry=>{const li=document.createElement('li');li.textContent=entry;return li;}));
   improvements.hidden=!entries.length;
   apply.textContent=updating?(en?'Updating…':'Aggiornamento…'):(en?'Update now':'Aggiorna ora');
   close.textContent=en?'Later':'Più tardi';
   apply.disabled=updating;
   close.disabled=updating;
   banner.setAttribute('aria-label',en?'Lanna update':'Aggiornamento Lanna');
   // The loaded build, not a local preference, determines update availability.
   banner.hidden=!remote||remote===dismissed||remote===current;
   banner.style.display=banner.hidden?'none':'flex';
 }
 async function check(){
   if(demo||checking||updating||!navigator.onLine||document.hidden)return;
   checking=true;
   const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),8000);
   try{
     const url=new URL(worker);
     url.searchParams.set('lanna_release',String(Date.now()));
     const response=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
     if(!response.ok)return;
     const source=await response.text();
     const version=source.match(/^const VERSION="([a-f0-9]{12})";$/m)?.[1];
     if(version){if(remote!==version){failure=false;failureReason='';}remote=version;notes=releaseNotes(source);render();}
   }catch{}finally{clearTimeout(timeout);checking=false;}
 }
 function activeVersion(active){
   if(!active)return Promise.resolve('');
   return new Promise(resolve=>{
     const channel=new MessageChannel();
     const done=value=>{clearTimeout(timeout);channel.port1.close();resolve(value);};
     const timeout=setTimeout(()=>done(''),450);
     channel.port1.onmessage=event=>done(event.data);
     try{active.postMessage('lanna-web-version',[channel.port2]);}catch{done('');}
   });
 }
 close.onclick=()=>{dismissed=remote;render();};
 function updateBlockedR7(doc){
   const classes=doc.documentElement.classList;
   return classes.contains('lanna-startup')||classes.contains('lanna-preauth')||classes.contains('lanna-web-pin-locked')||
     !!doc.querySelector('#addModal.open,.modal-backdrop.open,.bank-overlay-c,.w93-editor,.lwp-settings-dialog,.e71-tutorial-layer,#lannaNativeLock.active,#lannaPrimaryFault')||
     !!doc.getElementById('lannaPaInput')?.value?.trim();
 }
 async function waitUpdateR7(reg,service,workerURL,target,versionOf,now=()=>Date.now(),pause=ms=>new Promise(r=>setTimeout(r,ms))){
   const deadline=now()+12000;
   while(now()<deadline){
     const active=reg.active,control=service.controller;
     if(active?.scriptURL===workerURL&&control?.scriptURL===workerURL&&await versionOf(active)===target&&await versionOf(control)===target)return true;
     if(control&&control.scriptURL!==workerURL)throw Error('different controller');
     await pause(200);
   }
   throw Error('version not activated');
 }
 async function boundedUpdateR7(work,ms){let timer;try{return await Promise.race([Promise.resolve().then(work),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('timeout')),ms);})]);}finally{clearTimeout(timer);}}
 apply.onclick=async()=>{
   if(updating||!remote)return;
   if(demo){dismissed=remote;render();return;}
   const target=remote;
   updating=true;failure=false;failureReason='';render();
   try{
     if(updateBlockedR7(document))throw Error('draft');
     if(!navigator.onLine||!navigator.serviceWorker)throw Error('offline');
     const archive=window.LannaDBPrimary;
     if(!archive?.canWrite||typeof archive.flush!=='function'||typeof archive.check!=='function')throw Error('archive unavailable');
     await boundedUpdateR7(()=>archive.flush(),12000);if(!await boundedUpdateR7(()=>archive.check(),12000))throw Error('archive not verified');
     const service=navigator.serviceWorker;
     let reg=await boundedUpdateR7(()=>service.getRegistration(root.href),8000);
     if(!reg)reg=await boundedUpdateR7(()=>service.register(worker,{scope:root.pathname,updateViaCache:'none'}),12000);
     if(reg?.scope!==root.href||![reg.active,reg.waiting,reg.installing].some(s=>s?.scriptURL===worker.href))throw Error('different registration');
     if(service.controller&&service.controller.scriptURL!==worker.href)throw Error('different controller');
     if(await activeVersion(reg.active)!==target)await boundedUpdateR7(()=>reg.update(),12000);
     await waitUpdateR7(reg,service,worker.href,target,activeVersion);
     if(updateBlockedR7(document))throw Error('draft');
     if(!archive.canWrite)throw Error('archive unavailable');
     await boundedUpdateR7(()=>archive.flush(),12000);if(!await boundedUpdateR7(()=>archive.check(),12000))throw Error('archive not verified');
     if(updateBlockedR7(document))throw Error('draft');
     location.reload();
   }catch(error){updating=false;failure=true;failureReason=error?.message==='draft'?'draft':'';render();}
 };
 window.addEventListener('pageshow',check);
 window.addEventListener('online',check);
 window.addEventListener('lanna:language-changed',render);
 document.addEventListener('visibilitychange',check);
 if(demo)render();else check();
})();
