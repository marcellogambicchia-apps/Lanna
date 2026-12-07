/* Prova di trasporto: non legge alcun archivio Lanna e non salva movimenti reali. */
(async()=>{
'use strict';
const ui=document.getElementById('lannaWifiLab');
const allowed=/^(localhost|127\.0\.0\.1|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})$/;
if(!ui||!allowed.test(location.hostname))return;
try {
 const res=await fetch('/__lanna_wifi/status',{cache:'no-store',signal:AbortSignal.timeout(2500)});
 if(!res.ok||(await res.json()).lab!==true)return;
}catch(_){return;}
ui.hidden=false;
const $=id=>document.getElementById(id);
const btn=name=>ui.querySelector('[data-lwl="'+name+'"]');
const codeInput=$('lwl-code');
const qrBox=document.createElement('figure');
qrBox.className='lwl-qr';
qrBox.hidden=true;
const qrImg=document.createElement('img');qrImg.alt='QR di invito al conto condiviso di prova';
const qrCaption=document.createElement('figcaption');qrCaption.textContent='Scansiona con la Fotocamera dell’altro iPhone. L’invito vale 5 minuti.';
qrBox.append(qrImg,qrCaption);
$('lwl-status').before(qrBox);
btn('create').textContent='Mostra QR di invito';
btn('join').textContent='Abbina con codice';
const manual=document.createElement('details');
const summary=document.createElement('summary');summary.textContent='Inserisci codice manualmente';
const codeLabel=ui.querySelector('label[for=lwl-code]');
codeLabel.before(manual);
manual.append(summary,codeLabel,codeInput,btn('join'));

const status=(text)=>{$('lwl-status').textContent=text;};
if(typeof RTCPeerConnection!=='function'){
 status('Questo browser non consente il collegamento su questo indirizzo. Prova Safari o Chrome in un contesto HTTPS.');
 btn('create').disabled=btn('join').disabled=true;return;
}
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
const pattern=/^[a-f0-9]{24}$/;
const instance=hex(), storage='lanna_wifi_lab_v1';
const demo=[['Spesa di prova',-1250],['Entrata di prova',5000],['Utenza di prova',-1990]];
const fmt=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'});
const ledger=new Set();
let session=null, pc=null, ch=null, rev=0, remote='', started=0, busy=false, timer, errorSince=0;
function save(){try{if(session)localStorage.setItem(storage,JSON.stringify({...session,ids:[...ledger]}));else localStorage.removeItem(storage);}catch(_){}}
function validEntry(id){return typeof id==='string' && /^[ab]:[a-f0-9]{24}:[0-2]$/.test(id);}
function render(){
 const list=$('lwl-entries');let cents=0;
 list.replaceChildren(...[...ledger].sort().map(id=>{const [label,amount]=demo[Number(id.at(-1))];cents+=amount;const el=document.createElement('li');el.textContent=label+' · '+fmt.format(amount/100);return el;}));
 $('lwl-total').textContent='Saldo di prova: '+fmt.format(cents/100);
 btn('sample').disabled=ch?.readyState!=='open'||ledger.size>=250;
 btn('leave').disabled=!session;
 btn('create').disabled=btn('join').disabled=!!session||busy;
 codeInput.readOnly=!!session;
}
async function request(op,ext={}){
 const s=session;
 const r=await fetch('/__lanna_wifi/room',{method:'POST',headers:{'Content-Type':'application/json'},cache:'no-store',signal:AbortSignal.timeout(4500),body:JSON.stringify({op,code:s.code,role:s.role,key:s.key,instance,...ext})});
 if(!r.ok)throw Object.assign(Error('Segnale non disponibile'),{http:r.status});
 return r.json();
}
function resetPeer(){
 const old=pc;pc=null;ch=null;rev=0;
 old?.close();render();
}
function send(){
 if(ch?.readyState==='open')ch.send(JSON.stringify({version:1,ids:[...ledger]}));
}
function attachChannel(channel,p){
 if(channel.label!=='lanna-wifi-lab'){channel.close();return;}
 ch=channel;
 channel.onopen=()=>{if(pc!==p)return;qrBox.hidden=true;status('Connessi via Wi‑Fi · conto di prova');render();send();};
 channel.onclose=()=>{if(pc===p){status('Connessione interrotta. Riconnessione…');render();}};
 channel.onmessage=({data})=>{
  if(pc!==p||typeof data!=='string'||data.length>12000)return;
  try {
   const m=JSON.parse(data);
   if(m?.version!==1||!Array.isArray(m.ids)||m.ids.length>250||!m.ids.every(validEntry))return;
   let changed=false;
   for(const id of m.ids)if(ledger.size<250&&!ledger.has(id)){ledger.add(id);changed=true;}
   if(changed){save();render();send();}
  }catch(_){}
 };
}
function peer(){
 resetPeer();
 // Nessun server STUN o TURN configurato: prova soltanto candidati di rete locale.
 const p=pc=new RTCPeerConnection({iceServers:[]});started=Date.now();
 p.ondatachannel=e=>{if(pc===p)attachChannel(e.channel,p);};
 p.onconnectionstatechange=()=>{if(pc===p&&['failed','disconnected','closed'].includes(p.connectionState)){status('Connessione interrotta. Riconnessione…');render();}};
 return p;
}
async function localDescription(p,desc){
 await p.setLocalDescription(desc);
 if(p.iceGatheringState!=='complete'){
  await new Promise(resolve=>{
   let t;
   const done=()=>{clearTimeout(t);p.removeEventListener('icegatheringstatechange',changed);resolve();};
   const changed=()=>{if(p.iceGatheringState==='complete')done();};
   p.addEventListener('icegatheringstatechange',changed);
   t=setTimeout(done,2800);
   changed();
  });
 }
 return p.localDescription.sdp;
}
async function update(){
 const s=await request('poll');
 if(s.remote!==remote){remote=s.remote;resetPeer();}
 if(!remote){status('In attesa dell’altro telefono…');return;}
 if(session.role==='a'){
  const stalled=pc&&(pc.connectionState==='failed'||ch?.readyState!=='open'&&Date.now()-started>9000);
  if(!pc||stalled){
   status('Collegamento in corso…');
   const p=peer();attachChannel(p.createDataChannel('lanna-wifi-lab'),p);
   const answer=await request('offer',{remote,sdp:await localDescription(p,await p.createOffer())});rev=answer.rev;
  }else if(s.rev===rev&&s.answer&&!pc.remoteDescription)await pc.setRemoteDescription({type:'answer',sdp:s.answer});
 }else if(s.offer&&s.rev!==rev){
  status('Collegamento in corso…');
  const p=peer();
  await p.setRemoteDescription({type:'offer',sdp:s.offer});
  await request('answer',{rev:s.rev,sdp:await localDescription(p,await p.createAnswer())});rev=s.rev;
 }
}
async function tick(){
 clearTimeout(timer);
 if(!session)return;
 if(busy){timer=setTimeout(tick,700);return;}
 busy=true;
 try{await update();errorSince=0;}
 catch(e){
  if(e.http===403||e.http===404){
   session=null;remote='';resetPeer();save();status('Abbinamento scaduto. Crea una nuova prova.');
  }else{
   if(!errorSince)errorSince=Date.now();
   if(Date.now()-errorSince>3500)status('Collegamento non disponibile. Riprovo…');
  }
 }finally{busy=false;render();if(session)timer=setTimeout(tick,800);}
}
async function connect(role,invitation){
 if(busy||session)return;
 const code=role==='a'?hex():(invitation||codeInput.value).trim().toLowerCase();
 if(!pattern.test(code)){status('Inserisci il codice di 24 caratteri dell’altro telefono.');return;}
 busy=true;session={role,code,key:hex()};render();
 try{
  const accepted=await request(role==='a'?'create':'join');ledger.clear();remote='';codeInput.value=code;save();render();
  if(role==='a'&&typeof accepted.qr==='string'&&/^[a-zA-Z0-9+/=]+$/.test(accepted.qr)&&accepted.qr.length<250000){
   qrImg.src='data:image/png;base64,'+accepted.qr;qrBox.hidden=false;
   setTimeout(()=>{if(session?.code===code)qrBox.hidden=true;},300000);
  }else if(role==='a')manual.open=true;
  status('In attesa dell’altro telefono…');
 }catch(e){session=null;status(e.http===410?'Invito scaduto. Chiedi un nuovo QR.':e.http===404?'Codice non trovato. Controlla il codice e riprova.':'Non riesco ad abbinare i dispositivi.');}
 finally{busy=false;render();if(session)tick();}
}
btn('create').onclick=()=>connect('a');
btn('join').onclick=()=>connect('b');
btn('sample').onclick=()=>{
 if(ch?.readyState!=='open'||ledger.size>=250)return;
 const id=session.role+':'+hex()+':'+(ledger.size%3);
 ledger.add(id);save();render();send();
};
btn('leave').onclick=async()=>{
 if(!session||busy)return;
 busy=true;clearTimeout(timer);
 try{await request('leave');}catch(_){}
 session=null;remote='';ledger.clear();qrBox.hidden=true;codeInput.value='';resetPeer();save();busy=false;
 status('Non abbinato');render();
};
try{
 const s=JSON.parse(localStorage.getItem(storage)||'null');
 if(s&&(s.role==='a'||s.role==='b')&&pattern.test(s.code)&&pattern.test(s.key)){
  session={role:s.role,code:s.code,key:s.key};codeInput.value=s.code;
  for(const id of (Array.isArray(s.ids)?s.ids.slice(0,250):[]))if(validEntry(id))ledger.add(id);
  status('Ripristino collegamento…');tick();
 }
}catch(_){}
render();
function consumeInvite(){
 const inviteMatch=location.hash.match(/^#lanna-wifi-qr=([a-f0-9]{24})$/);
 if(!inviteMatch)return;
 history.replaceState(null,'',location.pathname+location.search);
 if(session){
  if(session.code!==inviteMatch[1])status('Scollega la prova aperta prima di usare un altro invito.');
  return;
 }
 const enter=()=>{
  const tab=document.querySelector('[data-tab=impostazioni]');
  const budget=[...document.querySelectorAll('.settings-home-c button')].find(x=>/^(Budget e Conti|Budget and Accounts)$/.test(x.querySelector('strong')?.textContent||''));
  if(!tab||!budget||document.documentElement.classList.contains('lanna-startup'))return false;
  tab.click();budget.click();ui.open=true;return true;
 };
 let attempts=0;const locate=setInterval(()=>{if(enter()||++attempts>100)clearInterval(locate);},120);
 codeInput.value=inviteMatch[1];
 connect('b',inviteMatch[1]);
}
window.addEventListener('hashchange',consumeInvite);
consumeInvite();
})();
