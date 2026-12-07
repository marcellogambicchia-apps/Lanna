/* Wallet-PRO 5.0.7: diagnostic observers only; no financial data or subscription identifiers recorded. */
(function(){'use strict';
 const events=[];let sdk=null,workers=[],probe='non eseguito';
 const root=new URL('./',location.href);
 function clean(v){return String(v??'').replace(/https?:\/\/[^\s)]+/gi,u=>{try{return new URL(u).origin;}catch{return '[URL]';}}).replace(/(?:data|blob):[^\s)]+/gi,'[risorsa locale]').replace(/[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}/gi,'[ID]').replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi,'[email]').slice(0,200);}
 function mark(fase,detail){events.push({ora:new Date().toISOString(),fase,detail:clean(detail)});if(events.length>40)events.shift();}
 function sdkEvent(e){if(e.target?.id==='wpOneSignalSDK')mark(e.type==='load'?'SDK caricato':'SDK non caricato',e.type);}
 document.addEventListener('load',sdkEvent,true);document.addEventListener('error',sdkEvent,true);
 document.addEventListener('securitypolicyviolation',e=>mark('CSP: '+e.violatedDirective,e.blockedURI));
 function snapshot(){const sub=sdk?.User?.PushSubscription;return {versione:'5.0.7',online:navigator.onLine,https:window.isSecureContext,standalone:!!(navigator.standalone||window.matchMedia?.('(display-mode: standalone)').matches),permesso:typeof Notification==='undefined'?'non supportato':Notification.permission,iscrizione:sub?.optedIn??null,idPresente:!!sub?.id,tokenPresente:!!sub?.token,workerHTTP:probe,workers,events:events.slice()};}
 async function bounded(p){let t;try{return await Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('Timeout diagnostica')),6000)})]);}finally{clearTimeout(t);}}
 async function check(){
  if(navigator.serviceWorker)try{const regs=await bounded(navigator.serviceWorker.getRegistrations());workers=regs.filter(r=>r.scope.startsWith(root.href)).map(r=>({scope:new URL(r.scope).pathname,active:r.active?new URL(r.active.scriptURL||r.scope).pathname:null,waiting:!!r.waiting,installing:!!r.installing}));}catch(e){mark('Lettura worker fallita',e.message||e);}
  if(navigator.onLine&&window.fetch)try{const res=await bounded(fetch(new URL('OneSignalSDKWorker.js',root),{cache:'no-store',credentials:'same-origin',redirect:'error'}));const body=await bounded(res.text());probe='HTTP '+res.status+' · '+(res.headers.get('content-type')||'MIME assente')+' · '+(body.trim()==='importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");'?'worker originale':'contenuto diverso');}catch(e){probe='Errore: '+clean(e.message||e);}
  return snapshot();
 }
 window.WalletProPushDiagnostics=Object.freeze({mark,snapshot,check,attach:value=>{sdk=value;}});mark('Configurazione caricata','3.1.0');
})();

window.OneSignalDeferred = window.OneSignalDeferred || [];
window.walletProOneSignalReady = new Promise(function(resolve, reject) {
  window.OneSignalDeferred.push(async function(OneSignal) {
    try {
      window.WalletProPushDiagnostics.mark("OneSignal.init iniziato");
      await OneSignal.init({
        appId: "c3c2efd9-1d3c-4806-aacc-8486e777c0c7",
        serviceWorkerPath: new URL("OneSignalSDKWorker.js", location.href).pathname,
        serviceWorkerParam: {scope: new URL("onesignal/", location.href).pathname},
        notifyButton: {enable: false},
        allowLocalhostAsSecureOrigin: false
      });
      window.WalletProPushDiagnostics.attach(OneSignal);
      window.WalletProPushDiagnostics.mark("OneSignal.init completato");
      resolve(OneSignal);
    } catch(err) { window.WalletProPushDiagnostics.mark("OneSignal.init fallito",err?.message||err); reject(err); }
  });
});

window.walletProOneSignalReady.catch(()=>{});
