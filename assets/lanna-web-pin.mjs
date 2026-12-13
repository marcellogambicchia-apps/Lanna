import {createPinStore,PIN_KEY} from './lanna-web-pin-core.mjs';
export function pinVisibleBounds(viewport,baseline){
 if(!viewport||Math.abs(viewport.scale-1)>.02||!Number.isFinite(viewport.height)||viewport.height<=0||baseline-viewport.height<72)return null;
 return {top:Math.max(0,Math.floor(viewport.offsetTop||0)),height:Math.floor(viewport.height)};
}
export function pinFocusDelta(panel,field,padding=12){
 if(field.bottom>panel.bottom-padding)return Math.ceil(field.bottom-panel.bottom+padding);
 if(field.top<panel.top+padding)return Math.floor(field.top-panel.top-padding);
 return 0;
}
// StorageEvent carries the actual browser key, not the virtual App Test key.
export function isPinStorageEvent(event,store,isolated){
 if(event.storageArea!==store)return false;
 return event.key===null||event.key===(isolated?'lanna-app-test-v1:':'')+PIN_KEY;
}
if(typeof window!=='undefined'&&!window.Capacitor?.isNativePlatform?.())initialize();
function initialize(){
 const html=document.documentElement;
 const gate=document.querySelector('#lannaWebPinGate');
 if(!gate)return;
 const t=(it,en)=>document.documentElement.lang==='en'?en:it;
 const api=createPinStore({store:{getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)}});
 const lockedClass='lanna-web-pin-locked';
 const setInert=new Set();
 const lockBody=new MutationObserver(()=>{if(html.classList.contains(lockedClass))mask();});
 let lockGeneration=0, settingsHost=null, dialog=null;
 const viewport=window.visualViewport;
 let keyboardFrame=0,baseline=0,lastWidth=0,fieldActive=false,previousPanel=null;
 function pinViewport(){
  keyboardFrame=0;
  const panel=dialog?.open?dialog:html.classList.contains(lockedClass)?gate:null;
  if(previousPanel&&previousPanel!==panel)previousPanel.classList.remove('lwp-keyboard-visible');
  previousPanel=panel;
  if(!panel){fieldActive=false;return;}
  const focus=document.activeElement,active=panel.contains(focus)&&focus?.matches('.lwp-field');
  const layout=Math.max(window.innerHeight,html.clientHeight);
  if(!fieldActive||lastWidth!==window.innerWidth)baseline=layout;
  else baseline=Math.max(baseline,layout);
  lastWidth=window.innerWidth;fieldActive=active;
  const bounds=active?pinVisibleBounds(viewport,baseline):null;
  panel.classList.toggle('lwp-keyboard-visible',!!bounds);
  if(!bounds)return;
  panel.style.setProperty('--lwp-visible-top',bounds.top+'px');
  panel.style.setProperty('--lwp-visible-height',bounds.height+'px');
  const delta=pinFocusDelta(panel.getBoundingClientRect(),focus.getBoundingClientRect());
  if(delta)panel.scrollTop+=delta;
 }
 function queuePinViewport(){if(!keyboardFrame)keyboardFrame=requestAnimationFrame(pinViewport);}
 viewport?.addEventListener('resize',queuePinViewport,{passive:true});
 viewport?.addEventListener('scroll',queuePinViewport,{passive:true});
 window.addEventListener('resize',queuePinViewport,{passive:true});
 document.addEventListener('focusin',queuePinViewport);
 document.addEventListener('focusout',queuePinViewport);
 function el(tag,text,parent,cls){
  const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;if(parent)parent.append(n);return n;
 }
 function btn(name,host,action,cls='primary'){
  const b=el('button',name,host,'lwp-button '+cls);b.type=action?'button':'submit';if(action)b.addEventListener('click',action);return b;
 }
 function field(host,name,label,isPin=false,secret=true){
  const l=el('label',label,host,'lwp-label');const f=el('input',null,l,'lwp-field');f.name=name;
  f.type=secret?'password':'text';f.autocomplete='off';f.spellcheck=false;f.autocapitalize='none';f.required=true;
  f.minLength=isPin?6:1;f.maxLength=isPin?6:secret?200:100;
  if(isPin){f.inputMode='numeric';f.pattern='[0-9]{6}';}
  return f;
 }
 function heading(host,name,copy){el('h2',name,host,'lwp-heading');el('p',copy,host,'lwp-copy');}
 function error(host,text){
  let e=host.querySelector('.lwp-error');if(!e){e=el('p',null,host,'lwp-error');e.setAttribute('role','alert');}e.textContent=text;return e;
 }
 function explain(e){
  if(e?.message==='WAIT'){let sec=0;try{sec=Math.ceil(api.wait()/1000);}catch{}return t('Troppi tentativi. Riprova tra '+sec+' secondi.','Too many attempts. Try again in '+sec+' seconds.');}
  if(e?.message==='PIN_REUSED')return t('Il nuovo PIN deve essere diverso da quello attuale.','The new PIN must differ from the current PIN.');
  if(e?.message==='RECOVERY')return t('Scrivi una domanda tra 4 e 100 caratteri e una risposta di almeno 4 lettere, non inclusa nella domanda.','Use a question of 4–100 characters and an answer of at least 4 letters not included in the question.');
  if(e?.message==='CORRUPT')return t('Impossibile leggere le impostazioni del blocco. I movimenti non sono stati modificati.','Lock settings cannot be read. Your transactions were not changed.');
  return t('Non è stato possibile completare l’operazione. I movimenti non sono stati modificati.','This action could not be completed. Your transactions were not changed.');
 }
 function form(host,fn,invalid){
  const f=el('form',null,host,'lwp-form');
  let busy=false;
  f.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();if(busy)return;busy=true;
   const buttons=[...f.querySelectorAll('button')];buttons.forEach(b=>b.disabled=true);
   try{error(f,'');if(await fn(new FormData(f))===false)error(f,invalid);}
   catch(err){error(f,explain(err));}
   finally{busy=false;buttons.forEach(b=>b.disabled=false);}
  });
  return f;
 }
 function pinPair(f){
  field(f,'pin',t('Nuovo PIN','New PIN'),true);
  field(f,'confirm',t('Conferma nuovo PIN','Confirm new PIN'),true);
 }
 function pair(v){if(v.get('pin')!==v.get('confirm'))throw Error('MISMATCH');return v.get('pin');}
 const pinWrong=()=>t('PIN non corretto.','Incorrect PIN.');
 const ansWrong=()=>t('La risposta non corrisponde. Riprova.','The answer does not match. Try again.');
 function mask(){
  for(const n of document.body.children){
   if(n===gate||['SCRIPT','STYLE','LINK','TEMPLATE'].includes(n.tagName))continue;
   if(!n.inert){n.inert=true;setInert.add(n);}
  }
 }
 function forceLock(){
  let enabled=true;try{enabled=api.enabled();}catch{}
  if(!enabled){if(html.classList.contains(lockedClass))reveal(lockGeneration);return;}
  lockGeneration++;
  html.classList.add(lockedClass);document.activeElement?.blur?.();dialog?.close();
  mask();lockBody.observe(document.body,{childList:true});
  showGate();
 }
 function reveal(gen){
  if(gen!==lockGeneration||document.hidden)return;
  html.classList.remove(lockedClass);lockBody.disconnect();
  for(const n of setInert)n.inert=false;
  setInert.clear();gate.replaceChildren();
  window.dispatchEvent(new Event('lanna:web-pin-unlocked'));
 }
 function showGate(mode='pin',answer=null){
  gate.replaceChildren();
  const gen=lockGeneration;
  const panel=el('section',null,gate,'lwp-panel');
  const img=el('img',null,panel,'lwp-logo');img.src='./apple-touch-icon.png';img.width=60;img.height=60;img.alt='';
  if(mode==='pin'){
   const name=window.LannaWelcomeProfile?.name();
   heading(panel,name?t('Benvenuto, '+name,'Welcome, '+name):t('Sblocca Lanna','Unlock Lanna'),t('Inserisci il PIN per vedere i tuoi dati.','Enter your PIN to view your data.'));
   const f=form(panel,async v=>{if(!await api.unlock(v.get('current')))return false;reveal(gen);},pinWrong());
   field(f,'current','PIN',true);btn(t('Sblocca','Unlock'),f);
   btn(t('Recupera PIN','Recover PIN'),panel,()=>showGate('challenge'),'subtle');
  }else if(mode==='challenge'){
   heading(panel,t('Recupera PIN','Recover PIN'),t('Rispondi alla domanda scelta all’attivazione.','Answer the question you chose when enabling the lock.'));
   try{el('p',api.question(),panel,'lwp-note');}
   catch(e){error(panel,explain(e));return;}
   const f=form(panel,async v=>{const x=v.get('answer');if(!await api.verifyRecovery(x))return false;if(gen===lockGeneration)showGate('new',x);},ansWrong());
   field(f,'answer',t('Risposta segreta','Secret answer'));btn(t('Verifica risposta','Verify answer'),f);
   btn(t('Torna al PIN','Back to PIN'),panel,()=>showGate(),'subtle');
  }else{
   heading(panel,t('Crea un nuovo PIN','Set a new PIN'),t('I tuoi movimenti non cambiano.','Your transactions stay unchanged.'));
   const f=form(panel,async v=>{
    if(v.get('pin')!==v.get('confirm')){error(f,t('I PIN non coincidono.','The PINs do not match.'));return;}
    if(!await api.recover(answer,pair(v)))return false;answer=null;reveal(gen);
   },ansWrong());
   pinPair(f);btn(t('Salva nuovo PIN','Save new PIN'),f);
   btn(t('Torna al PIN','Back to PIN'),panel,()=>{answer=null;showGate();},'subtle');
  }
  if(!document.hidden){panel.tabIndex=-1;panel.focus({preventScroll:true});}
 }
 function edit(mode){
  if(dialog?.open)return;
  const action={enable:t('Imposta PIN','Set PIN'),change:t('Cambia PIN','Change PIN'),question:t('Modifica recupero','Change recovery'),off:t('Disattiva PIN','Turn off PIN')};
  const d=el('dialog',null,document.body,'lwp-settings-dialog');d.dataset.lannaUserText='';dialog=d;d.setAttribute('aria-label',action[mode]);
  heading(d,action[mode], mode==='enable'?t('Scegli un PIN di 6 cifre e come recuperarlo. Il PIN blocca la schermata, ma non cifra i dati salvati nel browser.','Choose a six-digit PIN and how to recover it. The PIN locks the screen but does not encrypt browser data.'):t('Per modificare il blocco serve il PIN attuale.','Enter your current PIN to change the lock.'));
  const f=form(d,async v=>{
   if(['enable','change'].includes(mode)&&v.get('pin')!==v.get('confirm')){error(f,t('I PIN non coincidono.','The PINs do not match.'));return;}
   const current=v.get('current');let ok;
   if(mode==='enable'){await api.enable({pin:pair(v),question:v.get('question'),answer:v.get('answer')});ok=true;}
   if(mode==='change')ok=await api.changePin(current,pair(v));
   if(mode==='question')ok=await api.changeQuestion(current,v.get('question'),v.get('answer'));
   if(mode==='off')ok=await api.disable(current);
   if(!ok)return false;
   d.close();if(settingsHost)mount(settingsHost);if(document.hidden)forceLock();
  },pinWrong());
  if(mode!=='enable')field(f,'current',t('PIN attuale','Current PIN'),true);
  if(['enable','change'].includes(mode))pinPair(f);
  if(['enable','question'].includes(mode)){
   field(f,'question',t('La tua domanda','Your question'),false,false);
   field(f,'answer',t('Risposta segreta','Secret answer'));
   el('p',t('Servono almeno 4 lettere. Scegli una risposta difficile da indovinare e conservala in un posto sicuro.','Use at least 4 letters. Choose a hard-to-guess answer and keep it somewhere safe.'),f,'lwp-copy');
  }
  if(mode==='off')el('p',t('Chi usa il dispositivo sbloccato potrà vedere i dati. I movimenti restano intatti.','Anyone using the unlocked device can see your data. Transactions stay unchanged.'),f,'lwp-note');
  btn(mode==='enable'?t('Attiva PIN','Enable PIN'):mode==='off'?action.off:t('Salva','Save'),f,null,mode==='off'?'danger':'primary');
  btn(t('Annulla','Cancel'),d,()=>d.close(),'subtle');
  d.addEventListener('close',()=>{f.reset();d.remove();if(dialog===d)dialog=null;queuePinViewport();},{once:true});d.showModal();queuePinViewport();
 }
 function mount(host){
  settingsHost=host;host.replaceChildren();
  let active;try{active=api.enabled();}catch(e){error(host,explain(e));return;}
  const card=el('div',null,host,'lwp-status-card');
  el('strong',t('PIN all’apertura','PIN at launch'),card);
  el('p',active?t('Attivo','Enabled'):t('Disattivato','Disabled'),card,'lwp-copy');
  if(!active)btn(t('Imposta PIN','Set PIN'),host,()=>edit('enable'));
  else{
   btn(t('Cambia PIN','Change PIN'),host,()=>edit('change'),'outline');
   btn(t('Modifica domanda e risposta','Change question and answer'),host,()=>edit('question'),'outline');
   btn(t('Disattiva PIN','Turn off PIN'),host,()=>edit('off'),'outline danger-text');
  }
  el('p',t('Il blocco funziona offline e non richiede un account. Non cifra l’archivio.','The lock works offline without an account. It does not encrypt the archive.'),host,'lwp-note');
 }
 window.LannaWebPinUI=Object.freeze({mount});
 const settings=document.getElementById('lannaWebPinSettings');if(settings)mount(settings);
 window.addEventListener('storage',e=>{if(isPinStorageEvent(e,localStorage,window.LannaAppTestIsolated===true)){forceLock();if(settingsHost)mount(settingsHost);}});
 window.addEventListener('pagehide',forceLock);
 window.addEventListener('pageshow',e=>{if(e.persisted)forceLock();});
 document.addEventListener('visibilitychange',()=>{if(document.hidden||html.classList.contains(lockedClass))forceLock();});
 window.addEventListener('keydown',e=>{if(html.classList.contains(lockedClass)&&(!gate.contains(e.target)||e.key==='Escape')){e.preventDefault();e.stopImmediatePropagation();}},true);
 if(html.classList.contains(lockedClass))forceLock();
}
