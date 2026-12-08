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
 const seenKey='lanna-web:accepted-release:'+root.pathname;
 let seen, remote='', dismissed='', checking=false, updating=false, failure=false;
 try{seen=localStorage.getItem(seenKey);if(!seen){seen=current;localStorage.setItem(seenKey,current);}}catch{seen=current;}
 const banner=document.createElement('aside');
 banner.dataset.testid='lanna-web-update';
 banner.hidden=true;
 banner.style.cssText='position:fixed;z-index:1100;top:calc(env(safe-area-inset-top,0px) + 10px);inset-inline:12px;max-width:730px;margin-inline:auto;box-sizing:border-box;padding:12px;align-items:center;gap:10px;border:1px solid var(--border,#777);border-radius:16px;background:var(--card,var(--bg,#fff));color:var(--text,#20202a);box-shadow:0 6px 24px #0003';
 const message=document.createElement('strong');
 message.setAttribute('role','status');
 message.style.cssText='flex:1;font-size:14px';
 const apply=document.createElement('button'), close=document.createElement('button');
 for(const b of [apply,close]){b.type='button';b.style.cssText='min-height:44px;min-width:44px;border-radius:12px;cursor:pointer';}
 apply.style.cssText+=';padding:6px 12px;border:0;background:#0756ac;color:#fff;font-weight:700';
 close.textContent='×';
 close.style.cssText+=';color:inherit;background:transparent;border:0;font-size:25px';
 banner.append(message,apply,close);
 document.body.append(banner);
 function render(){
   const en=document.documentElement.lang==='en';
   message.textContent=failure?(en?'Update not ready. Try again shortly.':'Aggiornamento non pronto. Riprova tra poco.'):(en?'New version available':'Nuova versione disponibile');
   apply.textContent=updating?(en?'Updating…':'Aggiornamento…'):(en?'Update now':'Aggiorna ora');
   apply.disabled=updating;
   close.disabled=updating;
   close.setAttribute('aria-label',en?'Dismiss update notice':'Chiudi avviso aggiornamento');
   banner.hidden=!remote||remote===dismissed||(remote===seen&&remote===current);
   banner.style.display=banner.hidden?'none':'flex';
 }
 async function check(){
   if(checking||updating||!navigator.onLine||document.hidden)return;
   checking=true;
   const controller=new AbortController(), timeout=setTimeout(()=>controller.abort(),8000);
   try{
     const url=new URL(worker);
     url.searchParams.set('lanna_release',String(Date.now()));
     const response=await fetch(url,{cache:'no-store',credentials:'same-origin',redirect:'error',signal:controller.signal});
     if(!response.ok)return;
     const version=(await response.text()).match(/^const VERSION="([a-f0-9]{12})";$/m)?.[1];
     if(version){if(remote!==version)failure=false;remote=version;render();}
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
 apply.onclick=async()=>{
   if(updating||!remote)return;
   const target=remote;
   updating=true;failure=false;render();
   try{
     if(!navigator.onLine)throw Error('offline');
     const reg=await navigator.serviceWorker?.getRegistration(root.href);
     if(reg?.scope===root.href&&[reg.active,reg.waiting,reg.installing].some(s=>s?.scriptURL===worker.href)){
       if(await activeVersion(reg.active)!==target){
         await Promise.race([reg.update(),new Promise((_,no)=>setTimeout(()=>no(Error('timeout')),12000))]);
         const deadline=Date.now()+10000;
         for(;;){
           if(await activeVersion(reg.active)===target)break;
           if(Date.now()>deadline)throw Error('version not activated');
           await new Promise(resolve=>setTimeout(resolve,200));
         }
       }
       if(navigator.serviceWorker.controller&&await activeVersion(navigator.serviceWorker.controller)!==target)throw Error('controller not ready');
     }else if(navigator.serviceWorker?.controller){throw Error('different controller');}
     try{localStorage.setItem(seenKey,target);}catch{}
     // Same URL, origin and app scope; no clearing of transactions or settings.
     location.reload();
   }catch{updating=false;failure=true;render();}
 };
 window.addEventListener('pageshow',check);
 window.addEventListener('online',check);
 window.addEventListener('lanna:language-changed',render);
 document.addEventListener('visibilitychange',check);
 check();
})();
