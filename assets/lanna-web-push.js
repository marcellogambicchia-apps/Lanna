/* OneSignal: conserva impostazioni e worker della release Wallet-PRO 5.0.9 sul suo indirizzo originale. */
(() => {
 'use strict';
 if(location.origin!=='https://marcellogambicchia-apps.github.io'||!location.pathname.startsWith('/Wallet-PRO/'))return;
 window.LannaWalletPushPath=true;
 document.documentElement.classList.add('lanna-web-wallet-push');
 const root=new URL('/Wallet-PRO/',location.origin);
 const include=(url,id)=>new Promise((resolve,reject)=>{
  const sc=document.createElement('script');sc.src=url;if(id)sc.id=id;sc.onload=resolve;sc.onerror=()=>reject(Error('Risorsa non caricata'));document.head.append(sc);
 });
 const ready=()=>include(new URL('assets/onesignal-config-5.0.0.js',root))
  .then(()=>Promise.all([include('https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js','wpOneSignalSDK'),include(new URL('assets/notifiche-locali-5.0.0.js',root))]))
  .then(()=>window.walletProStartNotifications?.())
  .catch(()=>{const e=document.getElementById('wpNotifyStatus');if(e)e.textContent='Notifiche web non disponibili. Riprova online.';});
 if(window.LannaDBPrimary)ready();else document.addEventListener('lanna-web-settings-ready',ready,{once:true});
})();
