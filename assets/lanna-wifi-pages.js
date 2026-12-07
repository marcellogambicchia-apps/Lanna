/* Prova WebRTC per Pages. Nessun servizio di segnalazione e nessun dato reale. */
(()=>{
'use strict';
const ui=document.getElementById('lannaWifiLab'), isPages=location.origin==='https://marcellogambicchia-apps.github.io'&&location.pathname.startsWith('/Lanna/');
const isTest=/^(localhost|127\.0\.0\.1|192\.168\.\d{1,3}\.\d{1,3})$/.test(location.hostname)&&new URLSearchParams(location.search).get('collaudo')==='manuale';
if(!ui||(!isPages&&!isTest))return;
ui.hidden=false;
const $=id=>document.getElementById(id);
const btn=name=>ui.querySelector('[data-lwl="'+name+'"]');
const code=$('lwl-code'), status=$('lwl-status'), panel=ui.querySelector('.wp-budget-content');
code.hidden=true;panel.querySelector('label[for=lwl-code]').hidden=true;
const create=btn('create'), use=btn('join'), add=btn('sample'), leave=btn('leave');
create.textContent='1. Crea invito';use.textContent='2. Usa codice';leave.textContent='Termina prova';
panel.querySelector('p').textContent='Prova sullo stesso Wi‑Fi. Solo movimenti fittizi; il conto vero non viene aperto.';
const area=document.createElement('div');area.className='lwl-pages-fields';
const label=document.createElement('label');label.htmlFor='lwl-in';label.textContent='Codice ricevuto (invito o risposta)';
const input=document.createElement('textarea');input.id=label.htmlFor;input.rows=2;input.className='form-input';input.spellcheck=false;input.autocapitalize='off';input.maxLength=20000;
const outLabel=document.createElement('label');outLabel.htmlFor='lwl-out';outLabel.textContent='Codice da passare all’altro telefono';
const output=document.createElement('textarea');output.id=outLabel.htmlFor;output.rows=2;output.readOnly=true;output.className='form-input';
const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copia codice';copy.hidden=true;
const note=document.createElement('p');note.className='row-sub';note.textContent='Scambia i codici solo con la persona accanto. Se chiudi o ricarichi la pagina, rifai l’abbinamento.';
area.append(label,input,outLabel,output,copy,note);status.before(area);
const say=t=>{status.textContent=t;};
const demo=[['Spesa di prova',-1250],['Entrata di prova',5000],['Utenza di prova',-1990]], fmt=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}), ids=new Set();
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
let p=null, ch=null, room='', waiting=false, busy=false;
function render(){
 let cents=0;
 $('lwl-entries').replaceChildren(...[...ids].sort().map(id=>{const [name,n]=demo[Number(id.at(-1))];cents+=n;
  const li=document.createElement('li');li.textContent=name+' · '+fmt.format(n/100);return li;}));
 $('lwl-total').textContent='Saldo di prova: '+fmt.format(cents/100);
 create.disabled=busy||!!p||typeof RTCPeerConnection!=='function';
 use.disabled=busy||ch?.readyState==='open'||(!!p&&!waiting)||typeof RTCPeerConnection!=='function';
 add.disabled=ch?.readyState!=='open'||ids.size>=250;
 leave.disabled=!p||busy;
 copy.hidden=!output.value;
}
function reset(){
 const last=p;p=null;ch=null;last?.close();room='';waiting=false;output.value='';input.value='';ids.clear();render();
}
function share(){if(ch?.readyState==='open')ch.send(JSON.stringify({version:1,ids:[...ids]}));}
function link(channel,owner){
 if(channel.label!=='lanna-pages-demo'){channel.close();return;}
 ch=channel;
 channel.onopen=()=>{if(p!==owner)return;waiting=false;say('Connessi via Wi‑Fi · conto di prova');render();share();};
 channel.onclose=()=>{if(p===owner){say('Collegamento chiuso. Termina la prova e crea un nuovo invito.');render();}};
 channel.onmessage=({data})=>{
  if(p!==owner||typeof data!=='string'||data.length>12000)return;
  try {
   const d=JSON.parse(data);
   if(d?.version!==1||!Array.isArray(d.ids)||d.ids.length>250||!d.ids.every(id=>typeof id==='string'&&/^[a-f0-9]{24}:[0-2]$/.test(id)))return;
   const n=ids.size;
   for(const id of d.ids)if(ids.size<250)ids.add(id);
   if(ids.size!==n){render();share();}
  }catch(_){}
 };
}
function start(){
 const owner=p=new RTCPeerConnection({iceServers:[]});
 owner.ondatachannel=e=>{if(p===owner)link(e.channel,owner);};
 owner.onconnectionstatechange=()=>{
  if(p===owner&&['failed','disconnected'].includes(owner.connectionState))say('Connessione non riuscita o interrotta. Verifica il Wi‑Fi e rifai l’abbinamento.');
 };
 return owner;
}
function encode(s){return btoa(JSON.stringify({version:1,room,type:s.type,sdp:s.sdp}));}
function decode(raw){
 if(raw.length>20000||!raw.trim())throw Error('Codice mancante o troppo lungo.');
 let s;try{s=JSON.parse(atob(raw.replace(/\s+/g,'')));}catch(_){throw Error('Codice non valido. Copialo per intero.');}
 if(s?.version!==1||!['offer','answer'].includes(s.type)||typeof s.room!=='string'||!/^[a-f0-9]{24}$/.test(s.room)||typeof s.sdp!=='string'||!s.sdp.startsWith('v=0'))throw Error('Questo non è un codice Wi‑Fi di Lanna.');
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
  output.value=encode(await gather(owner,await owner.createOffer()));waiting=true;
  say('Passa l’invito al secondo telefono. Poi incolla qui il codice di risposta.');
 }catch(_){reset();say('Non riesco a creare l’invito in questo browser.');}
 finally{busy=false;render();}
};
use.onclick=async()=>{
 if(busy)return;busy=true;render();
 try{
  const c=decode(input.value);
  if(c.type==='offer'){
   if(p)throw Error('Termina prima la prova già aperta.');
   room=c.room;const owner=start();await owner.setRemoteDescription({type:'offer',sdp:c.sdp});
   output.value=encode(await gather(owner,await owner.createAnswer()));input.value='';
   say('Passa il codice di risposta al primo telefono.');
  }else{
   if(!p||!waiting||room!==c.room)throw Error('La risposta non corrisponde all’invito aperto.');
   await p.setRemoteDescription({type:'answer',sdp:c.sdp});waiting=false;input.value='';
   say('Collegamento in corso…');
  }
 }catch(e){if(p&&!waiting)reset();say(e instanceof DOMException?'Il browser non ha accettato il codice. Riprova con un nuovo invito.':e.message);}
 finally{busy=false;render();}
};
copy.onclick=async()=>{try{await navigator.clipboard.writeText(output.value);say('Codice copiato.');}catch(_){output.focus();output.select();say('Tieni premuto sul codice e scegli Copia.');}};
add.onclick=()=>{if(ch?.readyState!=='open'||ids.size>=250)return;ids.add(hex()+':'+(ids.size%3));render();share();};
leave.onclick=()=>{reset();say('Non abbinato');};
if(typeof RTCPeerConnection!=='function')say('Collegamento diretto non disponibile in questo browser.');
render();
})();
