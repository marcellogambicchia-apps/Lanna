/* Conto condiviso su Pages: associazione WebRTC a due QR e scambio su conferma. */
(()=>{
'use strict';
const ui=document.getElementById('lannaWifiLab'), isPages=location.origin==='https://marcellogambicchia-apps.github.io'&&location.pathname.startsWith('/Lanna/');
const isTest=/^(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3})$/.test(location.hostname)&&new URLSearchParams(location.search).get('collaudo')==='manuale';
if(!ui||(!isPages&&!isTest))return;
ui.hidden=false;
const $=id=>document.getElementById(id);
const btn=name=>ui.querySelector('[data-lwl="'+name+'"]');
const status=$('lwl-status'), panel=ui.querySelector('.wp-budget-content');
const create=btn('create');
let outgoing='',connected=false,deleteUI=null;
const nameKey='lanna-web-shared-account-name-v1:'+location.pathname.replace(/index[.]html$/,'');
const translate=(it,en)=>window.LannaLocale?.language()==='en'?en:it;
const cleanName=s=>String(s??'').replace(/[\u0000-\u001f\u007f]/g,'').trim().slice(0,48);
const resetKey=nameKey+':reset', lastLinkKey=nameKey+':last-link', scopeKey=nameKey+':bank-scope';
let lastLink=0;
try{const n=Number(localStorage.getItem(lastLinkKey));if(Number.isSafeInteger(n)&&n>0&&n<=Date.now())lastLink=n;}catch(_){}
let accountName='',peerName='',wiping=false;
const revision=()=>localStorage.getItem(resetKey);
try{accountName=cleanName(localStorage.getItem(nameKey));}catch(_){}
const nameForm=document.createElement('form');nameForm.className='lwl-account-form';
const nameLabel=document.createElement('label');nameLabel.htmlFor='lwl-account-name';
const nameField=document.createElement('input');nameField.id='lwl-account-name';nameField.className='form-input';nameField.type='text';nameField.maxLength=48;nameField.value=accountName;nameField.autocomplete='off';
const saveName=document.createElement('button');saveName.type='submit';saveName.className='mini-btn';
const nameStatus=document.createElement('p');nameStatus.className='row-sub';nameStatus.setAttribute('role','status');
nameForm.append(nameLabel,nameField,saveName,nameStatus);
panel.prepend(nameForm);
const movs=['incomeList','speseList'].map(id=>{
 const count=$(id==='incomeList'?'incomeSearchCount':'expenseSearchCount');if(!count)return null;
 const last=document.createElement('span');last.className='row-sub lwl-inline-status';last.hidden=true;last.setAttribute('role','status');
 const caption=document.createElement('span'),when=document.createElement('time');
 last.append(caption,when);count.after(last);
 return {last,caption,when};
}).filter(Boolean);
function updateName(){
 if(window.LannaWebSharedBank){
  const key=JSON.stringify([accountName,peerName,connected,received.length,hasSnapshot,snapshotRevision]);
  if(key!==window.LannaWebSharedBank.last){
   window.LannaWebSharedBank.last=key;window.dispatchEvent(new Event('lanna-web-shared-bank-change'));
  }
 }
 nameLabel.textContent=translate('Nome del conto condiviso','Shared account name');
 nameField.placeholder=translate('Es. Conto famiglia','E.g. Family account');
 saveName.textContent=translate('Salva nome','Save name');
 for(const {last,caption,when} of movs){
  last.hidden=!connected&&!lastLink;
  last.toggleAttribute('data-connected',connected);
  const showDate=!connected&&!!lastLink;
  caption.textContent=connected?translate('Telefoni collegati','Phones connected'):showDate?translate('Ultimo collegamento','Last connection'):'';
  when.hidden=!showDate;
  when.textContent=showDate?new Intl.DateTimeFormat(translate('it-IT','en-GB'),{dateStyle:'short',timeStyle:'short'}).format(lastLink):'';
  if(showDate)when.dateTime=new Date(lastLink).toISOString();else when.removeAttribute('datetime');
 }
 if(deleteUI)paintDelete();

}
nameForm.addEventListener('submit',e=>{
 e.preventDefault();if(wiping)return;
 const value=cleanName(nameField.value);
 try{
  if(value)localStorage.setItem(nameKey,value);else localStorage.removeItem(nameKey);
  accountName=value;nameField.value=value;updateName();if(compatible)direct('ready',{name:accountName});
  nameStatus.textContent=translate('Nome aggiornato in Movimenti.','Name updated in Transactions.');
 }catch(_){nameStatus.textContent=translate('Il browser non ha salvato il nome.','Your browser did not save the name.');}
});
window.addEventListener('lanna:language-changed',()=>{updateName();renderFlow();});
updateName();
const qrBox=document.createElement('figure'), qrGraphic=document.createElement('div'), qrCaption=document.createElement('figcaption');
qrBox.className='lwl-qr-pages';qrBox.hidden=true;qrGraphic.setAttribute('role','img');
qrBox.append(qrGraphic,qrCaption);
const scan=document.createElement('button');scan.type='button';scan.className='mini-btn';scan.id='lwl-scan';scan.textContent='Scansiona QR';
create.after(scan);
const camera=document.createElement('div'), video=document.createElement('video'), stopCam=document.createElement('button');
camera.className='lwl-camera';camera.hidden=true;
video.playsInline=true;video.muted=true;video.autoplay=true;video.setAttribute('aria-label','Inquadra il QR di Lanna');
stopCam.type='button';stopCam.className='mini-btn';stopCam.textContent='Chiudi fotocamera';
camera.append(video,stopCam);
status.before(qrBox,camera);
const say=t=>{status.textContent=t;};
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
let p=null, ch=null, room='', waiting=false, busy=false, deadline=0;
let stream=null, cameraAttempt=0, frame=0, scanOnce=false, lastFrame=0;
const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
function stopCamera(){
 cameraAttempt++;cancelAnimationFrame(frame);frame=0;scanOnce=false;
 if(stream){for(const tr of stream.getTracks())tr.stop();stream=null;}
 video.srcObject=null;camera.hidden=true;
}
function clearQR(){qrGraphic.replaceChildren();qrBox.hidden=true;}
async function compact(raw){
 if(typeof CompressionStream!=='function')return raw;
 try{
  const packed=await new Response(new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer();
  const code='LQ1:'+btoa(String.fromCharCode(...new Uint8Array(packed)));
  return code.length<raw.length?code:raw;
 }catch(_){return raw;}
}
async function expand(raw){
 if(!raw.startsWith('LQ1:'))return raw;
 if(raw.length>3800||typeof DecompressionStream!=='function')throw Error('QR non supportato da questo browser.');
 let packed;
 try{packed=Uint8Array.from(atob(raw.slice(4)),x=>x.charCodeAt(0));}catch(_){throw Error('QR non valido.');}
 const reader=new Blob([packed]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 const chunks=[];let total=0;
 try{
  for(;;){const {value,done}=await reader.read();if(done)break;total+=value.length;
   if(total>20000)throw Error('QR troppo lungo.');chunks.push(value);
  }
  return new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
 }finally{await reader.cancel().catch(()=>{});}
}
async function showQR(raw,isReply){
 if(!raw||typeof window.qrcode!=='function')throw Error('Generazione del QR non disponibile.');
 try{
  const encoded=await compact(raw);
  if(outgoing!==raw)return;
  const qr=window.qrcode(0,'M');qr.addData(encoded,'Byte');qr.make();
  qrGraphic.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
  qrGraphic.setAttribute('aria-label',isReply?'QR di risposta':'QR di invito');
  qrCaption.textContent=isReply?'Mostra questo QR al primo telefono.':'Scansiona questo QR con Lanna sul secondo telefono.';
  qrBox.hidden=false;
 }catch(_){throw Error('Non riesco a mostrare il QR. Riprova.');}
}
function nextFrame(time){
 if(!stream)return;
 if(video.readyState>=2&&video.videoWidth&&time-lastFrame>100){
  lastFrame=time;
  const scale=Math.min(1,640/Math.max(video.videoWidth,video.videoHeight));
  canvas.width=Math.max(1,Math.round(video.videoWidth*scale));canvas.height=Math.max(1,Math.round(video.videoHeight*scale));
  try{
   ctx.drawImage(video,0,0,canvas.width,canvas.height);
   const img=ctx.getImageData(0,0,canvas.width,canvas.height);
   const qr=window.jsQR(img.data,img.width,img.height,{inversionAttempts:'dontInvert'});
   if(qr&&!scanOnce){scanOnce=true;stopCamera();applyCode(qr.data);return;}
  }catch(_){}
 }
 frame=requestAnimationFrame(nextFrame);
}
scan.onclick=async()=>{
 if(scan.disabled)return;
 if(typeof window.jsQR!=='function'||!navigator.mediaDevices?.getUserMedia||!ctx){say('Fotocamera non disponibile. Apri Lanna in Safari e riprova.');return;}
 stopCamera();
 const attempt=cameraAttempt;
 camera.hidden=false;say('Inquadra il QR mostrato dall’altro telefono.');
 try{
  const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
  if(attempt!==cameraAttempt){media.getTracks().forEach(t=>t.stop());return;}
  stream=media;video.srcObject=media;await video.play();
  if(attempt===cameraAttempt)frame=requestAnimationFrame(nextFrame);
 }catch(_){if(attempt===cameraAttempt){stopCamera();say('Consenti l’accesso alla fotocamera e riprova.');}}
};
stopCam.onclick=()=>stopCamera();
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
ui.addEventListener('toggle',()=>{if(!ui.open)stopCamera();});
const options=document.getElementById('view-impostazioni');
if(options)new MutationObserver(()=>{if(!options.classList.contains('active')||ui.classList.contains('settings-hidden-c'))stopCamera();}).observe(options,{attributes:true,attributeFilter:['class']});
new MutationObserver(()=>{if(ui.classList.contains('settings-hidden-c'))stopCamera();}).observe(ui,{attributes:true,attributeFilter:['class']});
function render(){
 connected=ch?.readyState==='open';
 updateName();
 create.hidden=connected;
 scan.hidden=connected;
 create.disabled=wiping||busy||!!p||typeof RTCPeerConnection!=='function';
 scan.disabled=wiping||busy||connected||(!!p&&!waiting)||typeof RTCPeerConnection!=='function';
 renderFlow();
}
function reset(){
 clearTimeout(deadline);
 compatible=false;peerName='';assembly=null;sending='';offered=null;info='';
 for(const z of flows)z.share.checked=false;
 const last=p;p=null;ch=null;last?.close();room='';waiting=false;outgoing='';clearQR();stopCamera();render();
}
function watch(owner){
 clearTimeout(deadline);
 deadline=setTimeout(()=>{if(p===owner&&ch?.readyState!=='open'){reset();say('Collegamento non riuscito. Controlla il Wi-Fi e genera un nuovo invito.');}},90000);
}
function link(channel,owner){
 if(channel.label!=='lanna-pages-demo'){channel.close();return;}
 ch=channel;
 channel.onopen=()=>{if(wiping||p!==owner)return;lastLink=Date.now();try{localStorage.setItem(lastLinkKey,String(lastLink));}catch(_){}clearTimeout(deadline);waiting=false;clearQR();stopCamera();say('Telefoni collegati via Wi-Fi.');render();direct('hello',{name:accountName});};
 channel.onmessage=e=>onMoveMessage(owner,e);
 channel.onclose=()=>{if(p===owner){reset();say('Telefoni scollegati. Puoi creare un nuovo QR.');}};
}
function start(){
 const owner=p=new RTCPeerConnection({iceServers:[]});
 owner.ondatachannel=e=>{if(p===owner)link(e.channel,owner);};
 owner.onconnectionstatechange=()=>{
  if(p===owner&&owner.connectionState==='failed'){reset();say('Collegamento interrotto. Verifica il Wi-Fi e riprova.');}
 };
 return owner;
}
function encode(s){return btoa(JSON.stringify({version:1,room,type:s.type,sdp:s.sdp}));}
function decode(raw){
 if(raw.length>20000||!raw.trim())throw Error('QR non valido.');
 let s;try{s=JSON.parse(atob(raw.replace(/\s+/g,'')));}catch(_){throw Error('QR non valido. Inquadra un QR di Lanna.');}
 if(s?.version!==1||!['offer','answer'].includes(s.type)||typeof s.room!=='string'||!/^[a-f0-9]{24}$/.test(s.room)||typeof s.sdp!=='string'||!s.sdp.startsWith('v=0'))throw Error('Questo non è un QR di Lanna.');
 return s;
}
async function gather(owner,desc){
 await owner.setLocalDescription(desc);
 if(owner.iceGatheringState!=='complete'){
  await new Promise(resolve=>{
   let timer;
   const done=()=>{clearTimeout(timer);owner.removeEventListener('icegatheringstatechange',changed);resolve();};
   const changed=()=>{if(owner.iceGatheringState==='complete')done();};
   owner.addEventListener('icegatheringstatechange',changed);timer=setTimeout(done,3200);changed();
  });
 }
 return owner.localDescription;
}
create.onclick=async()=>{
 if(p||busy)return;busy=true;render();
 try{
  room=hex();const owner=start();link(owner.createDataChannel('lanna-pages-demo'),owner);
  outgoing=encode(await gather(owner,await owner.createOffer()));waiting=true;watch(owner);
  say('Sul secondo telefono apri Lanna e tocca Scansiona QR.');
  await showQR(outgoing,false);
 }catch(_){reset();say('Non riesco a creare l’invito in questo browser.');}
 finally{busy=false;render();}
};
async function applyCode(raw){
 if(busy)return;busy=true;render();
 try{
  const c=decode(await expand(String(raw||'').trim()));
  if(c.type==='offer'){
   if(p)throw Error('Attendi la conclusione del collegamento già aperto.');
   room=c.room;const owner=start();watch(owner);await owner.setRemoteDescription({type:'offer',sdp:c.sdp});
   outgoing=encode(await gather(owner,await owner.createAnswer()));
   say('Sul primo telefono tocca Scansiona QR e inquadra questa risposta.');
   await showQR(outgoing,true);
  }else{
   if(!p||!waiting||room!==c.room)throw Error('La risposta non corrisponde all’invito aperto.');
   await p.setRemoteDescription({type:'answer',sdp:c.sdp});waiting=false;watch(p);
   if(ch?.readyState!=='open')say('Collegamento in corso…');
  }
 }catch(e){if(p&&!waiting&&ch?.readyState!=='open')reset();say(e instanceof DOMException?'Il browser non ha accettato il QR. Riprova con un nuovo invito.':e.message);}
 finally{busy=false;render();}
};
const MAX_ROWS=20000,CHUNK=24,MAX_BYTES=32000;
const eur=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'});
const wire='lanna-shared/5';
function readScope(){
 try{
  const x=JSON.parse(localStorage.getItem(scopeKey)||'null');
  if(x&&x.stamp===revision()&&Array.isArray(x.ids)&&x.ids.every(id=>typeof id==='string'))return {ids:x.ids,balance:checkedBalance(x.balance)};
 }catch(_){}
 return null;
}
let scope=null,offered=null;
function currentOptions(){return window.lannaSharedBankOptions?.()??null;}
function scopeIds(z,options){return options.length<=1?options.map(b=>b.id):options.filter(b=>z.draft.has(b.id)).map(b=>b.id);}
function renderChoices(z,options){
 const signature=JSON.stringify([options,translate('it','en')]);
 if(signature!==z.signature){
  z.signature=signature;z.choices.replaceChildren();
  if(options?.length>1)for(const {id,name} of options){
   const label=document.createElement('label'),input=document.createElement('input');
   input.type='checkbox';input.checked=z.draft.has(id);
   input.onchange=()=>{if(input.checked)z.draft.add(id);else z.draft.delete(id);renderFlow();};
   label.append(input,document.createTextNode(name));z.choices.append(label);
  }
 }
 z.pick.hidden=!connected||!options||options.length<2;
 z.pick.disabled=!compatible||!!sending||transferring;
 z.legend.textContent=translate('Banche da condividere','Banks to share');
 z.help.textContent=translate('I movimenti delle altre banche restano privati. La scelta si applica quando l’altro telefono conferma.','Transactions from other banks stay private. Your choice takes effect when the other phone confirms.');
}
let compatible=false,received=[],receivedBalance=null,hasSnapshot=false,snapshotRevision=0,pending=null,assembly=null,sending='',posting=false,transferring=false,info='',showLimit=40;
window.LannaWebSharedBank={
 received:()=>received.length,
 hasSnapshot:()=>hasSnapshot,
 balance:()=>receivedBalance,
 localBalance:()=>scope?.balance??null,
 name:()=>accountName||peerName||translate('Conto condiviso','Shared account'),
 enabled:()=>!!(accountName||peerName||connected||hasSnapshot),
 rows:()=>[...(scope?window.lannaSharedMovementRows?.(scope.ids)||[]:[]).map(r=>({...r,local:true})),...received]
};
const changeKey='schema2', balanceKey='balance-v2',oldKeys=['schema1','balance-v1'];
const ed=new TextEncoder();
const hash=async text=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',ed.encode(text))),n=>n.toString(16).padStart(2,'0')).join('');
const keyOk=x=>typeof x==='string'&&/^[a-f0-9]{64}(?::[1-9][0-9]{0,4})?$/.test(x);
const textField=(v,n)=>[...String(v??'').replace(/[\u0000-\u001f\u007f]/g,' ')].slice(0,n).join('');
const validDate=v=>{if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;const d=new Date(v+'T00:00:00Z');return Number.isFinite(+d)&&d.toISOString().slice(0,10)===v;};
function checkedBalance(v){return v&&Object.hasOwn(v,'cents')&&Number.isSafeInteger(v.cents)&&Math.abs(v.cents)<=1e13&&validDate(v.date)?{cents:v.cents,date:v.date}:null;}
function validated(v){
 if(!v||!keyOk(v.id)||!validDate(v.date)||!['in','out'].includes(v.kind)||!Number.isSafeInteger(v.cents)||Math.abs(v.cents)>1e13||v.cents===0||typeof v.description!=='string'||v.description.length>280||typeof v.category!=='string'||v.category.length>160)return null;
 return {id:v.id,date:v.date,kind:v.kind,cents:v.cents,description:textField(v.description,140),category:textField(v.category,80)};
}
let dbOpening;
function db(){
 if(!dbOpening)dbOpening=new Promise((resolve,reject)=>{
  const req=indexedDB.open('LannaWebContoCondiviso',1);
  req.onupgradeneeded=()=>req.result.createObjectStore('archivio');
  req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbOpening=null;};resolve(req.result);};
  req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Apri Lanna in una sola scheda.'));
 }).catch(e=>{dbOpening=null;throw e;});
 return dbOpening;
}
async function archive(put,stamp,nextBalance=null){
 const d=await db();
 if(put&&(wiping||stamp!==revision()))throw Error('Archivio in azzeramento.');
 return new Promise((resolve,reject)=>{
  const tx=d.transaction('archivio',put?'readwrite':'readonly'),store=tx.objectStore('archivio');
  const req=store.get(changeKey), br=store.get(balanceKey);
  let rows=[],present=false,changed=false,balance=null;
  br.onsuccess=()=>{
   present=Array.isArray(req.result);
   rows=present?req.result.map(validated).filter(Boolean):[];
   balance=present?checkedBalance(br.result):null;
   if(!put)return;
   try{if(wiping||stamp!==revision()){tx.abort();return;}}catch(_){tx.abort();return;}
   // Only the confirmed snapshot of the other participant is replaced. No local ledger writes.
   changed=!present||rows.length!==put.length||rows.some((r,i)=>r.id!==put[i].id||
    r.date!==put[i].date||r.kind!==put[i].kind||r.cents!==put[i].cents||
    r.description!==put[i].description||r.category!==put[i].category);
   if(changed)store.put(put,changeKey);
   for(const k of oldKeys)store.delete(k);
   if(JSON.stringify(balance)!==JSON.stringify(nextBalance)){if(nextBalance)store.put(nextBalance,balanceKey);else store.delete(balanceKey);changed=true;}
   balance=nextBalance;rows=put;present=true;
  };
  tx.oncomplete=()=>resolve({rows,balance,present,changed});
  tx.onabort=tx.onerror=()=>reject(tx.error||Error('Archivio non disponibile.'));
 });
}
const direct=(type,props={})=>{
 if(ch?.readyState!=='open')return;
 ch.send(JSON.stringify({wire,type,...props}));
};
function renderFlow(){
 const options=currentOptions();
 for(const z of flows){
  z.box.hidden=!connected&&!pending&&!hasSnapshot;
  z.note.textContent=info||(connected&&!compatible?'Collegamento aperto. Per aggiornare Family serve la stessa versione di Lanna su entrambi i telefoni.':'');
  z.send.hidden=!connected;
  renderChoices(z,options);
  const hasScope=!!options&&(options.length<2||scopeIds(z,options).length>0);
  z.shareLabel.hidden=!connected;z.share.disabled=!compatible||!!sending||!hasScope;
  z.send.textContent=sending?'Invio in attesa':options?.length>1?'Invia movimenti selezionati':'Invia tutti i movimenti';
  z.send.disabled=!compatible||!!sending||!hasScope||transferring;
  z.single.hidden=!connected||!options||options.length!==1;
  z.single.textContent=options?.length===1?translate('Banca da condividere: ','Bank to share: ')+options[0].name:'';

  z.preview.hidden=!pending;
  z.accept.disabled=posting;z.reject.disabled=posting;
  z.previewText.textContent=pending?(pending.rows.length===1?'1 movimento ricevuto.':pending.rows.length+' movimenti ricevuti.'):'';
  z.previewInfo.textContent=pending?(pending.rows.length?'Confermando sostituisci solo lo storico già ricevuto dall’altro telefono, incluse correzioni e rimozioni.':'Lo storico ricevuto è vuoto. Confermando rimuovi i movimenti precedentemente ricevuti.'):'';z.previewList.replaceChildren();
  z.balanceInfo.hidden=!pending||(!pending.balance&&!receivedBalance);
  z.balanceInfo.textContent=pending?.balance?translate('L’invio include il saldo disponibile.','The transfer includes the available balance.'):translate('L’invio non include il saldo: confermando rimuovi quello ricevuto in precedenza.','The transfer excludes the balance: confirming removes the previously received balance.');
  if(pending&&!z.previewList.hidden)z.previewList.append(...pending.rows.slice(0,12).map(rowLine));
  const combined=window.LannaWebSharedBank.enabled()?window.LannaWebSharedBank.rows():[];
  z.saved.hidden=!combined.length;
  z.savedTitle.textContent=(combined.length===1?'1 movimento nel Conto condiviso':combined.length+' movimenti nel Conto condiviso');
  z.savedBody.replaceChildren();
  if(z.saved.open){
   const all=combined.filter(r=>!z.kind||r.kind===z.kind).slice().sort((a,b)=>b.date.localeCompare(a.date));
   z.savedBody.append(...all.slice(0,showLimit).map(rowLine));
   z.more.hidden=all.length<=showLimit;
  }
 }
}
function rowLine(r){
 const row=document.createElement('li');
 row.textContent=r.date.split('-').reverse().join('/')+' · '+(r.description||r.category||(r.kind==='in'?'Entrata':'Uscita'))+' · '+(r.cents*(r.kind==='out'?-1:1)<0?'−':'+')+eur.format(Math.abs(r.cents)/100);
 return row;
}
function makeFlow(parent,kind){
 const box=document.createElement('div');box.className='lwl-flow';box.hidden=true;
 const add=(target,tag,text,klass)=>{const e=document.createElement(tag);if(tag==='button'){e.type='button';e.className='mini-btn';}if(klass)e.className=klass;e.textContent=text;target.append(e);return e;};
 const single=add(box,'p','','row-sub');single.hidden=true;
 const pick=add(box,'fieldset','','lwl-bank-pick');pick.hidden=true;
 const legend=add(pick,'legend','');
 const choices=add(pick,'div','','lwl-bank-choices');
 const help=add(pick,'p','','row-sub');
 const draft=new Set(scope?.ids||[]);
 const shareLabel=add(box,'label','','lwl-share-balance');
 const share=add(shareLabel,'input','');share.type='checkbox';share.checked=false;
 shareLabel.append(document.createTextNode(translate(' Includi il saldo delle banche da condividere',' Include the balance of the accounts you share')));
 const send=add(box,'button','Invia tutti i movimenti','mini-btn');
 const note=add(box,'p','','row-sub');note.setAttribute('role','status');
 const preview=add(box,'div','','lwl-import-preview');const previewText=add(preview,'strong','');
 const previewInfo=add(preview,'p','','row-sub');
 const balanceInfo=add(preview,'p','','row-sub');balanceInfo.hidden=true;
 const previewList=add(preview,'ul','');previewList.hidden=true;
 add(preview,'button','Mostra anteprima').onclick=()=>{previewList.hidden=!previewList.hidden;renderFlow();};
 const accept=add(preview,'button','Aggiorna Family');accept.onclick=acceptPending;
 const reject=add(preview,'button','Non aggiornare');reject.onclick=rejectPending;
 const saved=add(box,'details','');const savedTitle=add(saved,'summary','');const savedBody=add(saved,'ul','');const more=add(saved,'button','Mostra altri');
 saved.ontoggle=renderFlow;more.onclick=()=>{showLimit+=40;renderFlow();};
 send.onclick=()=>{const options=currentOptions();if(!options)return;const ids=scopeIds({draft},options);if(options.length&&!ids.length)return;const include=share.checked;share.checked=false;void sendAll(ids,include);};
 parent.append(box);
 return {box,send,share,shareLabel,single,pick,legend,choices,help,draft,note,preview,previewText,previewInfo,balanceInfo,previewList,accept,reject,saved,savedTitle,savedBody,more,kind};
}
scope=readScope();
const flows=[makeFlow(panel,null)];
const makeDeleteButton=()=>{
 const b=document.createElement('button');b.type='button';b.className='mini-btn';return b;
};
const deleteBox=document.createElement('div');deleteBox.className='lwl-delete-account';
const deleteStart=makeDeleteButton(),deleteConfirm=makeDeleteButton(),deleteCancel=makeDeleteButton();
deleteStart.id='lwl-delete-account';deleteStart.classList.add('lwl-destructive');
deleteConfirm.classList.add('lwl-destructive');deleteConfirm.id='lwl-delete-confirm';deleteCancel.id='lwl-delete-cancel';
const deletePrompt=document.createElement('div');deletePrompt.id='lwl-delete-prompt';deletePrompt.hidden=true;
deleteStart.setAttribute('aria-controls',deletePrompt.id);
const deleteHelp=document.createElement('p');deleteHelp.className='row-sub';deleteHelp.id='lwl-delete-help';
deleteConfirm.setAttribute('aria-describedby',deleteHelp.id);
const deleteResult=document.createElement('p');deleteResult.className='row-sub';deleteResult.setAttribute('role','status');
deletePrompt.append(deleteHelp,deleteCancel,deleteConfirm);deleteBox.append(deleteStart,deletePrompt,deleteResult);panel.append(deleteBox);
deleteUI={};
function paintDelete(){
 deleteStart.textContent=translate('Cancella conto condiviso','Delete shared account');
 deleteStart.setAttribute('aria-expanded',String(!deletePrompt.hidden));
 deleteStart.disabled=busy||wiping;
 deleteCancel.disabled=wiping;deleteConfirm.disabled=busy||wiping;
 deleteCancel.textContent=translate('Annulla','Cancel');
 deleteConfirm.textContent=translate('Conferma cancellazione','Confirm deletion');
 deleteHelp.textContent=translate('Elimina su questo telefono il nome del conto, i movimenti ricevuti e i dati del collegamento. I movimenti personali e i dati dell’altro telefono restano invariati.','This removes the shared account name, received transactions, and connection from this phone. Your personal transactions and the other phone’s data stay unchanged.');
}
const closeDelete=()=>{deletePrompt.hidden=true;paintDelete();};
deleteStart.onclick=()=>{if(busy||wiping)return;deleteResult.textContent='';deletePrompt.hidden=!deletePrompt.hidden;paintDelete();};
deleteCancel.onclick=()=>{if(!wiping)closeDelete();};
deleteConfirm.onclick=async()=>{
 if(deletePrompt.hidden||busy||wiping)return;
 try{await clearShared();closeDelete();deleteResult.textContent=translate('Conto condiviso cancellato. Puoi creare una nuova associazione.','Shared account deleted. You can pair again.');}
 catch(_){deleteResult.textContent=translate('Cancellazione non verificata. Riprova.','Deletion could not be verified. Try again.');}
};
ui.addEventListener('keydown',e=>{if(e.key==='Escape'&&!deletePrompt.hidden&&!wiping)closeDelete();});
const hideDeleteIfClosed=()=>{if(ui.classList.contains('settings-hidden-c')||!options?.classList.contains('active'))closeDelete();};
new MutationObserver(hideDeleteIfClosed).observe(ui,{attributes:true,attributeFilter:['class']});
if(options)new MutationObserver(hideDeleteIfClosed).observe(options,{attributes:true,attributeFilter:['class']});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&!wiping)closeDelete();});
paintDelete();
function onMoveMessage(owner,event){
 if(wiping||p!==owner||typeof event.data!=='string'||event.data.length>MAX_BYTES)return;
 let v;try{v=JSON.parse(event.data);}catch(_){return;}
 if(v?.wire!==wire)return;
 if(v.type==='hello'||v.type==='ready'){
  compatible=true;
  if(typeof v.name==='string')peerName=cleanName(v.name.slice(0,48));
  if(v.type==='hello')direct('ready',{name:accountName});
  updateName();renderFlow();return;
 }
 if(!compatible)return;
 if(v.type==='begin'){
  if(!/^[a-f0-9]{24}$/.test(v.ref||'')||!Number.isInteger(v.total)||v.total<0||v.total>MAX_ROWS)return;
  if(assembly||pending||posting){direct('result',{ref:v.ref,count:0,accepted:false});return;}
  const balance=checkedBalance(v.balance);
  if(v.balance!=null&&!balance){direct('result',{ref:v.ref,count:0,accepted:false});return;}
  assembly={ref:v.ref,total:v.total,rows:[],keys:new Set(),stamp:revision(),balance};
 }else if(v.type==='rows'&&assembly&&assembly.ref===v.ref){
  if(!Array.isArray(v.rows)||!v.rows.length||v.rows.length>CHUNK||assembly.rows.length+v.rows.length>assembly.total){
   const ref=assembly.ref;assembly=null;direct('result',{ref,count:0,accepted:false});return;
  }
  for(const raw of v.rows){
   const row=validated(raw);
   if(!row||assembly.keys.has(row.id)){const ref=assembly.ref;assembly=null;direct('result',{ref,count:0,accepted:false});return;}
   assembly.keys.add(row.id);assembly.rows.push(row);
  }
 }else if(v.type==='end'&&assembly&&assembly.ref===v.ref){
  const done=assembly;assembly=null;
  if(done.rows.length!==done.total){direct('result',{ref:done.ref,count:0,accepted:false});return;}
  pending=done;info='Scegli se aggiornare lo storico ricevuto nel conto condiviso.';renderFlow();
 }else if(v.type==='cancel'&&assembly&&assembly.ref===v.ref){
  assembly=null;
 }else if(v.type==='result'&&sending===v.ref){
  const sent=offered;offered=null;sending='';
  if(v.accepted===true&&sent?.stamp===revision()){
   scope={ids:sent.ids,balance:sent.balance};
   try{
    localStorage.setItem(scopeKey,JSON.stringify({...scope,stamp:sent.stamp}));
    info='Importazione confermata sull’altro telefono.';
   }catch(_){info='Movimenti ricevuti, ma questo browser non ha salvato le banche condivise.';}
   snapshotRevision++;updateName();
  }else info='L’altro telefono non ha importato questo invio.';
  renderFlow();
 }
}
async function sendAll(ids,includeBalance=false){
 if(!compatible||sending||transferring||!connected||typeof window.lannaSharedMovementRows!=='function')return;
 transferring=true;const channel=ch,ref=hex();
 const active=()=>ch===channel&&channel.readyState==='open';
 sending=ref;
 info='Preparo lo storico locale…';renderFlow();
 try{
  const balance=includeBalance?checkedBalance(window.lannaSharedAvailableBalance?.(ids)):null;
  if(includeBalance&&!balance){sending='';info=translate('Imposta i saldi delle banche da condividere, oppure invia solo i movimenti.','Set the balances of the accounts you selected, or send only transactions.');return;}
  const raw=window.lannaSharedMovementRows(ids);
  if(!Array.isArray(raw))throw Error('Archivio non disponibile.');
  if(raw.length>MAX_ROWS){sending='';info='Lo storico supera 20.000 movimenti: nessun dato è stato inviato.';return;}
  const identity=await hash(getSender()), rows=[],occurrences=new Map();
  for(const r of raw){
   const base=await hash(JSON.stringify([identity,r.kind,r.date,r.cents,r.description,r.category]));
   const count=(occurrences.get(base)||0)+1;occurrences.set(base,count);
   rows.push({...r,id:base+':'+count});
  }
  if(!active())return;
  direct('begin',{ref,total:rows.length,...(balance?{balance}:{})});
  for(let i=0;i<rows.length;i+=CHUNK){
   const wait=performance.now()+15000;
   while(active()&&channel.bufferedAmount>512000&&performance.now()<wait)await new Promise(r=>setTimeout(r,25));
   if(!active()||channel.bufferedAmount>512000)throw Error('buffer');
   if(sending!==ref)return;
   direct('rows',{ref,rows:rows.slice(i,i+CHUNK)});
  }
  offered={ids,balance,stamp:revision()};direct('end',{ref});info=rows.length+' movimenti inviati. Attendo la scelta dell’altro telefono.';
 }catch(_){
  if(active())try{direct('cancel',{ref});}catch(_){}
  if(sending===ref){sending='';offered=null;}info='Invio non riuscito. Riprova.';
 }finally{transferring=false;renderFlow();}
}
function getSender(){
 const key=nameKey+':sender';let id=localStorage.getItem(key);
 if(!/^[a-f0-9]{24}$/.test(id||'')){id=hex();localStorage.setItem(key,id);}
 return id;
}
async function acceptPending(){
 if(!pending||posting||wiping)return;
 const item=pending,stamp=item.stamp;if(stamp!==revision())return;posting=true;renderFlow();
 try{
  const res=await archive(item.rows,stamp,item.balance);
  if(wiping||stamp!==revision())return;
  received=res.rows;receivedBalance=res.balance;hasSnapshot=res.present;if(res.changed)snapshotRevision++;pending=null;
  if(!accountName&&peerName){try{localStorage.setItem(nameKey,peerName);accountName=peerName;nameField.value=accountName;}catch(_){}}

  info=res.changed?'Storico dell’altro telefono aggiornato nel Conto condiviso.':'Lo storico ricevuto è già aggiornato.';
  try{direct('result',{ref:item.ref,count:res.rows.length,accepted:true});}catch(_){}
 }catch(_){info='Importazione non riuscita. Il tuo archivio personale non è stato modificato.';}
 finally{posting=false;updateName();renderFlow();}
}
function rejectPending(){
 if(!pending||posting)return;
 const item=pending;pending=null;info='Importazione annullata. Nessun movimento salvato.';
 try{direct('result',{ref:item.ref,count:0,accepted:false});}catch(_){}
 renderFlow();
}
window.addEventListener('walletpro:data-changed',()=>{if(window.LannaWebSharedBank.enabled())window.dispatchEvent(new Event('lanna-web-shared-bank-change'));renderFlow();});
function forgetSharedSession(){
 received=[];receivedBalance=null;hasSnapshot=false;pending=null;scope=null;for(const z of flows){z.draft.clear();z.signature=null;}lastLink=0;accountName='';nameField.value='';nameStatus.textContent='';showLimit=40;reset();
 say(translate('Telefoni non collegati.','Phones not connected.'));
}
async function clearShared(){
 if(wiping)throw Error('Azzeramento in corso.');
 wiping=true;reset();
 try{
  localStorage.setItem(resetKey,hex());
  const d=await db();
  await new Promise((resolve,reject)=>{
   const tx=d.transaction('archivio','readwrite'), store=tx.objectStore('archivio');
   for(const k of [changeKey,balanceKey,...oldKeys]){store.delete(k);const check=store.get(k);check.onsuccess=()=>{if(check.result!==undefined)tx.abort();};}
   tx.oncomplete=resolve;
   tx.onabort=tx.onerror=()=>reject(tx.error||Error('Conto condiviso non azzerato.'));
  });
  localStorage.removeItem(nameKey);
  localStorage.removeItem(nameKey+':sender');
  localStorage.removeItem(lastLinkKey);
  localStorage.removeItem(scopeKey);
  if(localStorage.getItem(scopeKey)!==null||localStorage.getItem(nameKey)!==null||localStorage.getItem(nameKey+':sender')!==null||localStorage.getItem(lastLinkKey)!==null)throw Error('Configurazione non azzerata.');
  forgetSharedSession();
 }finally{wiping=false;render();}
}
window.LannaWebSharedBank.clearLocal=clearShared;
window.addEventListener('storage',e=>{if(e.key===resetKey){forgetSharedSession();}else if(e.key===scopeKey){scope=readScope();snapshotRevision++;updateName();renderFlow();}});
const initialRevision=revision();
archive().then(r=>{if(wiping||initialRevision!==revision())return;received=r.rows;receivedBalance=r.balance;hasSnapshot=r.present;updateName();renderFlow();}).catch(()=>{});

if(typeof RTCPeerConnection!=='function')say('Collegamento diretto non disponibile in questo browser.');
render();
})();
