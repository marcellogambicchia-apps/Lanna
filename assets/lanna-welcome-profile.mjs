/* App Test local presentation profile. Never attach it to the ledger or device sync. */
const KEY='local-lanna-welcome-profile-v1', PORTABLE='lanna_profile_portable_v1', SEEN='local-lanna-welcome-offered-v1', LAST='local-lanna-birthday-seen-v1';
const months=[31,29,31,30,31,30,31,31,30,31,30,31];
function validDate(date){
 if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||date.startsWith('0000-'))return false;
 const d=new Date(date+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===date;
}
function cleanResidence(x){
 const city=typeof x?.name==='string'?x.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').trim():'';
 return city&&city.length<=100&&/^[A-Z]{2}$/.test(x.country)&&Number.isFinite(x.lat)&&Math.abs(x.lat)<=90&&Number.isFinite(x.lng)&&Math.abs(x.lng)<=180&&validDate(x.from)?
  {name:city,country:x.country,lat:x.lat,lng:x.lng,from:x.from}:null;
}
export function cleanProfile(value){
 const name=typeof value?.name==='string'?Array.from(value.name.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/\s+/gu,' ').trim()).slice(0,48).join(''):'';
 const m=Number(value?.birthMonth),d=Number(value?.birthDay);
 const valid=Number.isInteger(m)&&Number.isInteger(d)&&m>=1&&m<=12&&d>=1&&d<=months[m-1];
 const residence=cleanResidence(value?.residence);
 const history=new Map();
 if(residence&&Array.isArray(value.residenceHistory)){
  for(const raw of value.residenceHistory){
   const old=cleanResidence(raw);
   if(old&&old.from<residence.from&&!history.has(old.from))history.set(old.from,old);
  }
 }
 const residenceHistory=[...history.values()].sort((a,b)=>a.from.localeCompare(b.from));
 return {name,birthDay:valid?d:0,birthMonth:valid?m:0,...(residence?{residence}:{}),...(residenceHistory.length?{residenceHistory}:{})};
}
export function residenceFor(value,date){
 const p=cleanProfile(value);
 if(!p.residence||!validDate(date))return null;
 if(date>=p.residence.from)return p.residence;
 return p.residenceHistory?.findLast(r=>date>=r.from)??null;
}
function sameResidence(a,b){
 return !!a&&!!b&&a.country===b.country&&a.name.localeCompare(b.name,undefined,{sensitivity:'base'})===0;
}
function withResidence(next,prior,place,scope,today){
 if(!place)return next;
 if(sameResidence(place,prior.residence))return cleanProfile({...next,residence:prior.residence,residenceHistory:prior.residenceHistory});
 if(scope==='past'||!prior.residence)return cleanProfile({...next,residence:{...place,from:'0001-01-01'}});
 const history=[...(prior.residenceHistory||[]),...(prior.residence?[prior.residence]:[])];
 return cleanProfile({...next,residence:{...place,from:today},residenceHistory:history});
}
export function localDay(date=new Date()){
 return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
export function birthdayDue(p,date=new Date(),{locked=false,last=''}={}){
 const x=cleanProfile(p);
 return !locked&&x.birthDay===date.getDate()&&x.birthMonth===date.getMonth()+1&&last!==localDay(date);
}
export function greetingText(name,locale){
 return locale==='en'?(name?'Hello, '+name+'!':'Hello!')+' I’m Lanna, your personal assistant. How can I help?':
 (name?'Ciao, '+name+'!':'Ciao!')+' Sono Lanna, la tua assistente. Come posso aiutarti?';
}
if(typeof window!=='undefined'&&!window.Capacitor?.isNativePlatform?.())initialize();
function initialize(){
 const html=document.documentElement;
 const language=()=>html.lang.toLowerCase().startsWith('en')?'en':'it';
 const t=(it,en)=>language()==='en'?en:it;
 const ls=(k)=>{try{return localStorage.getItem(k);}catch{return null;}};
 const put=(k,v)=>{try{localStorage.setItem(k,v);return localStorage.getItem(k)===v;}catch{return false;}};
 const locked=()=>html.classList.contains('lanna-web-pin-locked')||html.classList.contains('lanna-preauth');
 const available=()=>!document.hidden&&!locked()&&!html.classList.contains('lanna-startup')&&!document.querySelector('#lannaPrimaryFault,.e71-tutorial-layer');
 const profile=()=>{
  try{
   const portable=ls(PORTABLE);
   const p=cleanProfile(JSON.parse(portable??ls(KEY)));
   if(!p.residence||p.residenceHistory?.length||p.residence.from==='0001-01-01')return p;
   // Legacy first local setup saved today's date without offering a choice.
   // Preserve the effective date for a residence received from another device.
   if(portable!==null){
    let local;
    try{local=cleanProfile(JSON.parse(ls(KEY))).residence;}catch{}
    if(!local||JSON.stringify(local)!==JSON.stringify(p.residence))return p;
   }
   return {...p,residence:{...p.residence,from:'0001-01-01'}};
  }catch{return cleanProfile(null);}
 };
 const name=()=>profile().name;
 const elem=(tag,text,className)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(className)n.className=className;return n;};
 const button=(words,run,style='subtle')=>{const b=elem('button',words,'lwp-button '+style);b.type=run?'button':'submit';if(run)b.addEventListener('click',run);return b;};
 const paint=()=>{
  const b=document.querySelector('#lannaPaConversation [data-lanna-greeting="1"]');if(b)b.textContent=greetingText(name(),language());
  const w=document.querySelector('#lannaPaConversation [data-lanna-welcome-step="0"]');if(w)w.textContent=welcomeGreeting();
 };
 function welcomeGreeting(){const n=name();return n?t('Ciao, '+n+'! Sono Lanna. 👋','Hello, '+n+'! I’m Lanna. 👋'):t('Ciao, sono Lanna! 👋','Hi, I’m Lanna! 👋');}
 let active=null,birthdayTimer=0;
 function modal(title,kind,onClose){
  if(active?.open||!available()||document.querySelector('dialog[open],#lannaReportPreviewF68'))return null;
  const previous=document.activeElement;
  const d=elem('dialog',null,'lanna-profile-dialog lwp-settings-dialog');d.dataset.lannaUserText='';d.dataset.lannaProfileDialog=kind;
  const h=elem('h2',title,'lwp-heading');h.id='lanna-profile-heading';h.tabIndex=-1;h.autofocus=true;d.setAttribute('aria-labelledby',h.id);d.append(h);
  d.addEventListener('close',()=>{active=null;d.remove();if(!locked()&&previous?.isConnected)previous.focus?.({preventScroll:true});onClose?.();queueBirthday();},{once:true});
  document.body.append(d);
  return {d,h,open(){try{d.showModal();active=d;h.focus({preventScroll:true});return true;}catch{d.remove();return false;}}};
 }
 function edit(first=false,done){
  const box=modal(t(first?'Come ti chiami?':'Profilo personale',first?'What’s your name?':'Personal profile'),'profile',done);
  if(!box)return false;
  const {d,h}=box,p=profile();
  const copy=elem('p',t('Nome, compleanno e città sono facoltativi. Se confermi uno scambio tra i tuoi dispositivi, puoi copiarli anche lì. Il nome appare nella schermata PIN.','Name, birthday and city are optional. If you confirm a transfer between your devices, you can copy them there too. Your name appears on the PIN screen.'),'lwp-copy');
  const f=elem('form',null,'lwp-form');
  const lab=elem('label',t('Nome','Name'),'lwp-label');
  const input=elem('input',null,'lwp-field');input.name='name';input.maxLength=96;input.value=p.name;input.autocomplete='given-name';lab.append(input);
  const fields=elem('fieldset',null,'lanna-profile-birth');
  fields.append(elem('legend',t('Compleanno (senza anno)','Birthday (no year)')));
  const mk=(k,word,count,value,format)=>{const l=elem('label',word,'lwp-label'),s=elem('select',null,'lwp-field');s.name=k;s.append(new Option('—',''));for(let i=1;i<=count;i++)s.append(new Option(format(i),String(i)));s.value=value?String(value):'';l.append(s);fields.append(l);return s;};
  const day=mk('day',t('Giorno','Day'),31,p.birthDay,String);
  const mf=new Intl.DateTimeFormat(language()==='en'?'en':'it',{month:'long',timeZone:'UTC'});
  const month=mk('month',t('Mese','Month'),12,p.birthMonth,i=>mf.format(new Date(Date.UTC(2000,i-1,15))));
  const cityLab=elem('label',t('In quale città vivi?','Which city do you live in?'),'lwp-label');
  const city=elem('input',null,'lwp-field');city.name='residence';city.maxLength=110;city.autocomplete='off';city.spellcheck=false;
  const placeText=r=>r?r.name+', '+r.country:'';
  city.value=placeText(p.residence);city.placeholder=t('Es. Roma, Italia','E.g. Rome, Italy');
  city.setAttribute('aria-describedby','lanna-profile-residence-hint');cityLab.append(city);
  const cityHint=elem('p',t('Lanna usa la città per affitto e bollette senza un luogo riconosciuto. I luoghi già indicati non cambiano.','Lanna uses the city for rent and bills without a known location. Existing locations do not change.'),'lwp-copy');
  cityHint.id='lanna-profile-residence-hint';
  const say=elem('p',null,'lwp-error');say.setAttribute('role','alert');
  const dismiss=()=>{if(first&&!put(SEEN,'1')){say.textContent=t('Non posso salvare la scelta.','Could not save your preference.');}d.close();};
  const controls=elem('div',null,'lanna-profile-actions');
  const saveButton=button(t('Salva','Save'),null,'primary');let saving=false;
  controls.append(button(t(first?'Non ora':'Annulla',first?'Not now':'Cancel'),dismiss),saveButton);
  f.append(lab,fields,cityLab,cityHint,say,controls);
  const title=h.textContent;
  let choice=null;
  function showForm(){
   choice?.remove();choice=null;h.textContent=title;
   f.style.display='';copy.style.display='';city.focus();
  }
  function persist(next){
   if(!d.open||locked())return;
   if(JSON.stringify(profile())!==JSON.stringify(p)){
    if(choice)showForm();
    say.textContent=t('Il profilo è cambiato. Chiudi e riapri per riprovare.','The profile changed. Close it and open it again.');
    return;
   }
   const packed=JSON.stringify(next);
   try{
    if(ls(PORTABLE)!==null){window.safeSet(PORTABLE,packed);if(ls(PORTABLE)!==packed)throw Error('Profile save failed');}
    else if(!put(KEY,packed))throw Error('Profile save failed');
   }catch{
    if(choice)showForm();
    say.textContent=t('Non sono riuscita a salvare il profilo su questo dispositivo.','Could not save your profile on this device.');return;
   }
   put(SEEN,'1');paint();window.dispatchEvent(new Event('lanna:profile-changed'));d.close();
  }
  function chooseScope(next,place){
   h.textContent=t('Da quando vale la nuova città?','When does the new city apply?');
   f.style.display='none';copy.style.display='none';
   choice=elem('div',null,'lwp-form');
   const description=t('La scelta riguarda solo i movimenti senza un luogo proprio, come affitto e bollette.','This only affects transactions without their own location, like rent and bills.');
   choice.append(elem('p',description,'lwp-copy'),
    button(t('Anche per il passato','Include past transactions'),()=>persist(withResidence(next,p,place,'past',localDay())),'primary'),
    button(t('Da oggi in poi','From today onward'),()=>persist(withResidence(next,p,place,'future',localDay())),'primary'),
    button(t('Annulla','Cancel'),showForm));
   d.append(choice);h.focus({preventScroll:true});
  }
  f.addEventListener('submit',async e=>{
   e.preventDefault();e.stopPropagation();
   if(saving)return;
   if(locked()){d.close();return;}
   const next=cleanProfile({name:input.value,birthDay:day.value,birthMonth:month.value});
   if((day.value||month.value)&&!next.birthDay){say.textContent=t('Scegli un giorno e un mese validi, oppure lascia entrambi vuoti.','Choose a valid day and month, or leave both blank.');return;}
   const typed=city.value.trim();
   let place=null;
   if(typed){
    if(typed===placeText(p.residence))place=p.residence;
    else {
     const finder=window.LannaSpendingMap?.resolveResidenceCity;
     saving=true;saveButton.disabled=true;say.textContent=t('Cerco la città…','Looking up the city…');
     let result;try{result=await finder?.(typed);}catch{}
     saving=false;saveButton.disabled=false;
     if(!d.open||locked())return;
     if(city.value.trim()!==typed){say.textContent='';return;}
     if(!result?.place){
      say.textContent=result?.reason==='ambiguous'?t('Ci sono più città con quel nome. Aggiungi il Paese.','Several cities share that name. Add the country.'):
        result?.reason==='missing'?t('Non ho trovato la città. Prova con città e Paese.','City not found. Try the city and country.'):
        t('L’elenco delle città non è disponibile. Riprova online oppure lascia il campo vuoto.','The city list is unavailable. Try again online or leave it blank.');
      city.focus();return;
     }
     place=result.place;
    }
   }
   if(place&&p.residence&&!sameResidence(place,p.residence)){chooseScope(next,place);return;}
   persist(withResidence(next,p,place,'future',localDay()));
  });
  d.addEventListener('cancel',e=>{e.preventDefault();if(choice)showForm();else dismiss();});
  d.append(copy,f);
  return box.open();
 }
 function offerAfterTutorial(done){
  if(ls(SEEN)==='1'||ls(KEY)!==null||ls(PORTABLE)!==null)return false;
  return edit(true,done);
 }
 function mount(host){
  const current=profile();
  const card=elem('div',null,'lwp-status-card');
  card.append(elem('strong',current.name||t('Nessun nome impostato','No name set')));
  if(current.birthDay)card.append(elem('p',t('Compleanno: ','Birthday: ')+String(current.birthDay).padStart(2,'0')+'-'+String(current.birthMonth).padStart(2,'0'),'lwp-copy'));
  if(current.residence)card.append(elem('p',t('Città di residenza: ','Home city: ')+current.residence.name,'lwp-copy'));
  card.append(elem('p',t('Queste preferenze non vengono inviate a server.','These preferences are not sent to servers.'),'lwp-copy'));
  host.replaceChildren(card,button(t('Modifica profilo','Edit profile'),()=>edit(false,()=>{if(host.isConnected)mount(host);}), 'primary'));
 }
 function showBirthday(){
  const p=profile(),date=new Date();
  if(!available()||!birthdayDue(p,date,{locked:locked(),last:ls(LAST)||''}))return;
  const message=p.name?t('Buon compleanno, '+p.name+'!','Happy birthday, '+p.name+'!'):t('Buon compleanno!','Happy birthday!');
  const box=modal(message,'birthday');if(!box)return;
  const art=elem('span','🎂','lanna-profile-cake');art.setAttribute('aria-hidden','true');
  box.d.prepend(art);box.d.append(elem('p',t('Tanti auguri da Lanna!','Best wishes from Lanna!'),'lwp-copy'),
   button(t('Continua','Continue'),()=>box.d.close(),'primary'));
  if(!put(LAST,localDay(date))){box.d.remove();return;}
  if(!box.open()){try{localStorage.removeItem(LAST);}catch{}}
 }
 function queueBirthday(){
  clearTimeout(birthdayTimer);
  birthdayTimer=setTimeout(showBirthday,180);
 }
 const onLock=()=>{if(locked()&&active?.open)active.close();if(!locked())queueBirthday();};
 new MutationObserver(onLock).observe(html,{attributes:true,attributeFilter:['class']});
 window.addEventListener('lanna:web-pin-unlocked',queueBirthday);
 window.addEventListener('lanna:tutorial-dismissed',queueBirthday);
 window.addEventListener('lanna:language-changed',()=>{paint();queueBirthday();});
 window.addEventListener('pageshow',queueBirthday);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden){paint();queueBirthday();}});
 window.addEventListener('lanna:profile-changed',()=>{paint();queueBirthday();});
 window.LannaWelcomeProfile=Object.freeze({name,portableProfile:profile,residence:()=>profile().residence,residenceForDate:date=>residenceFor(profile(),date),chatGreeting:()=>greetingText(name(),language()),welcomeGreeting,mount,offerAfterTutorial});
 paint();queueBirthday();
}
