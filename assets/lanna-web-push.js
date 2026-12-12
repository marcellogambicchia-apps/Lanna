/* Lanna Web: ricezione facoltativa. Nessuna API di invio, nessuna notifica al deploy. */
(() => {
 'use strict';
 const root=new URL('/Lanna/',location.origin);
 if(location.origin!=='https://marcellogambicchia-apps.github.io'||!['/Lanna/','/Lanna/index.html'].includes(location.pathname))return;
 const t=(it,en)=>window.LannaLocale?.language()==='en'?en:it;
 const path=root.pathname+'push/onesignal/';
 const database='ONE_SIGNAL_SDK_DB';
 const sdkUrl='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
 const walletId='c3c2efd9-1d3c-4806-aacc-8486e777c0c7';
 const appId=String(window.LannaOneSignalAppId??'').trim().toLowerCase();
 let sdk=null,ready=null;
 function guardedRead(){
  return new Promise((resolve,reject)=>{
   const open=indexedDB.open(database);
   open.onupgradeneeded=()=>open.transaction.abort();
   open.onerror=()=>reject(Error('storage'));
   open.onblocked=()=>reject(Error('storage'));
   open.onsuccess=()=>{
    const db=open.result;
    try{
     if(!db.objectStoreNames.contains('Ids')){db.close();reject(Error('storage'));return;}
     const tx=db.transaction('Ids','readonly');
     const req=tx.objectStore('Ids').get('appId');
     tx.oncomplete=()=>{db.close();resolve(req.result?.id??null);};
     tx.onabort=tx.onerror=()=>{db.close();reject(Error('storage'));};
    }catch(_){db.close();reject(Error('storage'));}
   };
  });
 }
 async function ensureIndependent(){
  if(!navigator.serviceWorker||!indexedDB.databases)throw Error('storage');
  const regs=await navigator.serviceWorker.getRegistrations();
  if(regs.some(r=>[r.active,r.waiting,r.installing].some(w=>w&&new URL(w.scriptURL).pathname.startsWith('/Wallet-PRO/')&&/OneSignal/i.test(w.scriptURL))))throw Error('wallet');
  if((await indexedDB.databases()).some(x=>x.name===database)){
   const existing=await guardedRead();
   if(existing&&existing!==appId)throw Error('wallet');
   return existing===appId;
  }
  return false;
 }
 function start(){
  if(!ready)ready=(async()=>{
   await ensureIndependent();
   const initialized=new Promise((resolve,reject)=>{
    const queue=window.OneSignalDeferred=window.OneSignalDeferred||[];
    queue.push(async os=>{
     try{
      await os.init({appId,
       serviceWorkerPath:path+'OneSignalSDKWorker.js',serviceWorkerParam:{scope:path},
       autoResubscribe:false,notifyButton:{enable:false},
       welcomeNotification:{disable:true},promptOptions:{autoPrompt:false,slidedown:{prompts:[]}}});
      resolve(os);
     }catch(e){reject(e);}
    });
    const sc=document.createElement('script');sc.src=sdkUrl;sc.async=true;
    sc.onerror=()=>reject(Error('network'));document.head.append(sc);
   });
   let timer;
   try{return await Promise.race([initialized,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('network')),14000);})]);}
   finally{clearTimeout(timer);}
  })();
  return ready;
 }
 function mount(){
  const card=document.getElementById('lannaNotificationsCardC');if(!card||card.querySelector('#lannaManualWebPush'))return;
  const section=document.createElement('section');section.id='lannaManualWebPush';section.className='row-sub';section.style.marginBlock='8px';
  const label=document.createElement('label'),caption=document.createElement('span'),toggle=document.createElement('input');
  label.className='wp-notify-line';toggle.type='checkbox';toggle.id='lannaOneSignalToggle';
  toggle.setAttribute('aria-describedby','lannaOneSignalStatus');
  label.append(caption,toggle);
  const help=document.createElement('p'),status=document.createElement('p');
  help.style.margin='0 0 6px';status.style.margin='0';
  section.append(label,help,status);card.querySelector('.notify-description-c')?.after(section);
  status.id='lannaOneSignalStatus';status.setAttribute('role','status');

  const configured=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(appId)&&appId!==walletId;
  const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  const supported=window.isSecureContext&&'Notification' in window&&'PushManager' in window&&!!navigator.serviceWorker;
  const sub=()=>sdk?.User?.PushSubscription;
  const registered=()=>!!(sub()?.optedIn&&sub()?.id&&sub()?.token&&Notification.permission==='granted');
  const boolSubscription=()=>!!(sub()?.id&&sub()?.token);
  const welcomeKey='lanna-web-push-welcome-v1:'+appId;
  let checking=true,busy=false,phase='',hadSubscriptionBefore=false,welcomePending=false,welcomeShown=false,confirmTimer=null;
  try{welcomeShown=localStorage.getItem(welcomeKey)==='1';}catch(_){}
  function paint(){
   caption.textContent=t('Notifiche sul dispositivo','Notifications on this device');
   help.textContent=t('Ricevi i messaggi del Team Lanna. Nessun movimento o saldo viene inviato a OneSignal.','Receive messages from the Lanna team. No transactions or balances are sent to OneSignal.');
   toggle.checked=!!(supported&&registered());
   toggle.disabled=!configured||(appleMobile&&!standalone)||!supported||checking||busy||welcomePending&&!registered()&&phase!=='error'||phase==='wallet'||phase==='network';
   if(!configured)status.textContent=t('OneSignal non è ancora configurato per Lanna.','OneSignal is not configured for Lanna yet.');
   else if(appleMobile&&!standalone)status.textContent=t('Aggiungi Lanna alla schermata Home, poi aprila da lì.','Add Lanna to your Home Screen, then open it from there.');
   else if(!supported)status.textContent=t('Questo browser non supporta le notifiche web.','This browser does not support web push.');
   else if(phase==='wallet')status.textContent=t('Questo profilo usa già un’altra app OneSignal. Usa un profilo separato per Lanna, senza cancellare i dati.','This profile already uses another OneSignal app. Use a separate profile for Lanna without clearing its data.');
   else if(phase==='network')status.textContent=t('Configurazione non riuscita. Riapri Lanna quando sei online.','Setup failed. Reopen Lanna when online.');
   else if(phase==='offline')status.textContent=t('Serve una connessione Internet.','Connect to the internet first.');
   else if(checking||busy)status.textContent=t('Verifica in corso…','Checking…');
   else if(Notification.permission==='denied')status.textContent=t('Permesso negato. Puoi cambiarlo nelle impostazioni del dispositivo o del sito.','Permission denied. You can change it in device or site settings.');
   else if(phase==='error')status.textContent=t('Operazione non confermata. Riprova.','The change was not confirmed. Try again.');
   else if(phase==='welcome-failed')status.textContent=t('Notifiche attive. Il telefono non ha mostrato il messaggio di prova.','Notifications are active. The device did not show the test message.');
   else if(registered())status.textContent=t('Notifiche attive su questo dispositivo.','Notifications are active on this device.');
   else if(sub()?.optedIn||welcomePending)status.textContent=t('Iscrizione in attesa di conferma.','Waiting for subscription confirmation.');
   else status.textContent='';
  }
  async function welcomeIfConfirmed(){
   if(!registered()||!welcomePending)return;
   welcomePending=false;clearTimeout(confirmTimer);
   if(welcomeShown)return;
   // This is a local welcome after a confirmed OneSignal subscription, never a broadcast.
   welcomeShown=true;hadSubscriptionBefore=true;
   try{
    const registration=await navigator.serviceWorker.getRegistration(root.href);
    if(!registration?.active||registration.scope!==root.href||!registered())throw Error('welcome');
    await registration.showNotification('Lanna',{
      body:'Benvenuto in Lanna',icon:new URL('icon-192.png',root).href,tag:'lanna-welcome'
    });
    try{localStorage.setItem(welcomeKey,'1');}catch(_){}
   }catch(_){welcomeShown=false;phase='welcome-failed';}
   finally{paint();}
  }
  function subscriptionChanged(){if(welcomePending&&registered()&&phase==='error')phase='';paint();void welcomeIfConfirmed();}
  async function connect(){
   if(!sdk){sdk=await start();sub()?.addEventListener('change',subscriptionChanged);}
  }
  toggle.addEventListener('change',async ()=>{
   if(toggle.disabled)return;
   const enable=toggle.checked;
   if(!navigator.onLine){phase='offline';paint();return;}
   // iPhone requires the system permission request directly inside the checkbox gesture.
   let permission;
   if(enable&&Notification.permission!=='granted'){
    try{permission=Notification.requestPermission();}catch(_){phase='error';paint();return;}
   }
   phase='';busy=true;paint();
   try{
    if(enable){
     if(permission&&await permission!=='granted')return;
     if(Notification.permission!=='granted')return;
     welcomePending=!welcomeShown&&!hadSubscriptionBefore;
     if(!sdk)await connect();
     // Safari can grant permission and report optedIn before any push token exists.
     // Request actual registration through OneSignal; optIn alone may only set a flag.
     if(!sub()?.token)await sdk.Notifications.requestPermission();
     if(Notification.permission!=='granted'){welcomePending=false;return;}
     if(!registered())await sub().optIn();
     if(welcomePending&&!registered()){
      clearTimeout(confirmTimer);
      confirmTimer=setTimeout(()=>{if(welcomePending&&!registered()){phase='error';paint();}},18000);
     }
     await welcomeIfConfirmed();
    }else{
     welcomePending=false;clearTimeout(confirmTimer);
     await connect();await sub().optOut();
     if(sub().optedIn)phase='error';
    }
   }catch(e){welcomePending=false;phase=e.message==='wallet'?'wallet':!sdk?'network':'error';}
   finally{busy=false;paint();}
  });
  window.addEventListener('lanna:language-changed',paint);
  window.addEventListener('focus',paint);paint();
  // Read settings first; only reconnect automatically to an existing Lanna subscription.
  if(configured&&supported&&(!appleMobile||standalone)){
   (async()=>{
    try{
     const known=await ensureIndependent();
     if(known&&Notification.permission==='granted'){
      try{
       const worker=await navigator.serviceWorker.getRegistration(new URL(path,root).href);
       if(worker?.scope===new URL(path,root).href)hadSubscriptionBefore=!!await worker.pushManager.getSubscription();
      }catch(_){}
      if(navigator.onLine){await connect();hadSubscriptionBefore||=boolSubscription();}
     }
    }
    catch(e){phase=e.message==='wallet'?'wallet':'network';}
    finally{checking=false;paint();}
   })();
  }else{checking=false;paint();}
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
