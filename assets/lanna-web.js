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
