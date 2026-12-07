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
  }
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
  const section=document.createElement('section');section.id='lannaManualWebPush';section.className='row-sub';section.style.marginBlock='12px';
  const heading=document.createElement('strong'),help=document.createElement('p'),status=document.createElement('p'),button=document.createElement('button');
  section.append(heading,help,button,status);card.querySelector('.notify-description-c')?.after(section);
  button.type='button';button.className='action-btn';status.setAttribute('role','status');
  const configured=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(appId)&&appId!==walletId;
  const appleMobile=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const standalone=navigator.standalone===true||matchMedia('(display-mode: standalone)').matches;
  let busy=false,phase='';
  const sub=()=>sdk?.User?.PushSubscription;
  function paint(){
   heading.textContent=t('Notifiche da Lanna','Notifications from Lanna');
   help.textContent=t('Solo messaggi inviati manualmente dal Team Lanna. Nessun movimento o saldo viene inviato a OneSignal.','Only messages sent manually by the Lanna team. No transactions or balances are sent to OneSignal.');
   button.hidden=!configured||(appleMobile&&!standalone)||!window.isSecureContext||!('Notification' in window)||!('PushManager' in window);
   button.disabled=busy||phase==='wallet'||phase==='network';
   button.textContent=!sdk?t('Configura notifiche','Set up notifications'):sub()?.optedIn?t('Disattiva notifiche','Turn off notifications'):t('Attiva notifiche','Turn on notifications');
   if(!configured)status.textContent=t('OneSignal non è ancora configurato per Lanna.','OneSignal is not configured for Lanna yet.');
   else if(appleMobile&&!standalone)status.textContent=t('Aggiungi Lanna alla schermata Home, poi aprila da lì.','Add Lanna to your Home Screen, then open it from there.');
   else if(button.hidden)status.textContent=t('Questo browser non supporta le notifiche web.','This browser does not support web push.');
   else if(phase==='wallet')status.textContent=t('Questo profilo usa già un’altra app OneSignal. Usa un profilo separato per Lanna, senza cancellare i dati.','This profile already uses another OneSignal app. Use a separate profile for Lanna without clearing its data.');
   else if(phase==='network')status.textContent=t('Configurazione non riuscita. Riapri Lanna quando sei online.','Setup failed. Reopen Lanna when online.');
   else if(phase==='offline')status.textContent=t('Serve una connessione Internet.','Connect to the internet first.');
   else if(busy)status.textContent=t('Verifica in corso…','Checking…');
   else if(Notification.permission==='denied')status.textContent=t('Permesso negato. Puoi cambiarlo nelle impostazioni del dispositivo o del sito.','Permission denied. You can change it in device or site settings.');
   else if(phase==='error')status.textContent=t('Operazione non confermata. Riprova.','The change was not confirmed. Try again.');
   else if(sub()?.optedIn&&sub()?.id&&sub()?.token)status.textContent=t('Notifiche attive su questo dispositivo.','Notifications are active on this device.');
   else if(sub()?.optedIn)status.textContent=t('Iscrizione in attesa di conferma.','Waiting for subscription confirmation.');
   else if(sdk)status.textContent=t('Tocca Attiva notifiche per autorizzare il browser.','Tap Turn on notifications to grant browser permission.');
   else status.textContent='';
  }
  button.addEventListener('click',async ()=>{
   if(button.hidden||busy||button.disabled)return;
   if(!navigator.onLine){phase='offline';paint();return;}
   busy=true;phase='';paint();
   try{
    if(!sdk){
     sdk=await start();
     sub()?.addEventListener('change',paint);
    }else if(sub()?.optedIn){
     await sub().optOut();
     if(sub().optedIn)phase='error';
    }else{
     // Call the permission API in the gesture, before any asynchronous work.
     if(Notification.permission!=='granted')await sdk.Notifications.requestPermission();
     if(Notification.permission==='granted')await sub().optIn();
     else phase='error';
    }
   }catch(e){phase=e.message==='wallet'?'wallet':!sdk?'network':'error';}
   finally{busy=false;paint();}
  });
  window.addEventListener('lanna:language-changed',paint);paint();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
