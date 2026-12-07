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
create.textContent='Mostra QR di invito';use.textContent='Usa codice';leave.textContent='Termina prova';
panel.querySelector('p').textContent='Prova sullo stesso Wi‑Fi. Solo movimenti fittizi; il conto vero non viene aperto.';
const area=document.createElement('div');area.className='lwl-pages-fields';
const label=document.createElement('label');label.htmlFor='lwl-in';label.textContent='Codice ricevuto (invito o risposta)';
const input=document.createElement('textarea');input.id=label.htmlFor;input.rows=2;input.className='form-input';input.spellcheck=false;input.autocapitalize='off';input.maxLength=20000;
const outLabel=document.createElement('label');outLabel.htmlFor='lwl-out';outLabel.textContent='Codice da passare all’altro telefono';
const output=document.createElement('textarea');output.id=outLabel.htmlFor;output.rows=2;output.readOnly=true;output.className='form-input';
const copy=document.createElement('button');copy.type='button';copy.className='btn';copy.textContent='Copia codice';copy.hidden=true;
const note=document.createElement('p');note.className='row-sub';note.textContent='Scambia i codici solo con la persona accanto. Se chiudi o ricarichi la pagina, rifai l’abbinamento.';
const manual=document.createElement('details'), manualTitle=document.createElement('summary');
manual.className='lwl-manual';manualTitle.textContent='Codice manuale';manual.append(manualTitle,area);
area.append(label,input,outLabel,output,copy,use);status.before(manual);
const qrBox=document.createElement('figure'), qrGraphic=document.createElement('div'), qrCaption=document.createElement('figcaption');
qrBox.className='lwl-qr-pages';qrBox.hidden=true;qrGraphic.setAttribute('role','img');
qrBox.append(qrGraphic,qrCaption);
const scan=document.createElement('button');scan.type='button';scan.className='btn';scan.id='lwl-scan';scan.textContent='Scansiona QR';
create.after(scan);
const camera=document.createElement('div'), video=document.createElement('video'), stopCam=document.createElement('button');
camera.className='lwl-camera';camera.hidden=true;
video.playsInline=true;video.muted=true;video.autoplay=true;video.setAttribute('aria-label','Inquadra il QR di Lanna');
stopCam.type='button';stopCam.className='btn';stopCam.textContent='Chiudi fotocamera';
camera.append(video,stopCam);
manual.before(qrBox,camera);status.after(note);
const say=t=>{status.textContent=t;};
const demo=[['Spesa di prova',-1250],['Entrata di prova',5000],['Utenza di prova',-1990]], fmt=new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}), ids=new Set();
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(12)),n=>n.toString(16).padStart(2,'0')).join('');
let p=null, ch=null, room='', waiting=false, busy=false;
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
 if(raw.length>3800||typeof DecompressionStream!=='function')throw Error('QR non supportato qui. Usa il codice manuale.');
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
 if(!raw||typeof window.qrcode!=='function'){manual.open=true;return;}
 try{
  const encoded=await compact(raw);
  if(output.value!==raw)return;
  const qr=window.qrcode(0,'M');qr.addData(encoded,'Byte');qr.make();
  qrGraphic.innerHTML=qr.createSvgTag({cellSize:4,margin:16,scalable:true});
  qrGraphic.setAttribute('aria-label',isReply?'QR di risposta':'QR di invito');
  qrCaption.textContent=isReply?'Mostra questo QR al primo telefono.':'Scansiona questo QR con Lanna sul secondo telefono.';
  qrBox.hidden=false;
 }catch(_){manual.open=true;say('Questo invito non entra in un QR. Usa il codice manuale.');}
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
 if(busy||use.disabled)return;
 if(typeof window.jsQR!=='function'||!navigator.mediaDevices?.getUserMedia||!ctx){manual.open=true;say('Fotocamera non disponibile. Usa il codice manuale.');return;}
 stopCamera();
 const attempt=cameraAttempt;
 camera.hidden=false;say('Inquadra il QR mostrato dall’altro telefono.');
 try{
  const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1280},height:{ideal:720}},audio:false});
  if(attempt!==cameraAttempt){media.getTracks().forEach(t=>t.stop());return;}
  stream=media;video.srcObject=media;await video.play();
  if(attempt===cameraAttempt)frame=requestAnimationFrame(nextFrame);
 }catch(_){if(attempt===cameraAttempt){stopCamera();manual.open=true;say('Fotocamera non disponibile o permesso negato. Usa il codice manuale.');}}
};
stopCam.onclick=()=>stopCamera();
window.addEventListener('pagehide',stopCamera);
document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});
ui.addEventListener('toggle',()=>{if(!ui.open)stopCamera();});
const options=document.getElementById('view-impostazioni');
if(options)new MutationObserver(()=>{if(!options.classList.contains('active')||ui.classList.contains('settings-hidden-c'))stopCamera();}).observe(options,{attributes:true,attributeFilter:['class']});
new MutationObserver(()=>{if(ui.classList.contains('settings-hidden-c'))stopCamera();}).observe(ui,{attributes:true,attributeFilter:['class']});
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
 scan.disabled=use.disabled;
}
function reset(){
 const last=p;p=null;ch=null;last?.close();room='';waiting=false;output.value='';input.value='';ids.clear();clearQR();stopCamera();render();
}
function share(){if(ch?.readyState==='open')ch.send(JSON.stringify({version:1,ids:[...ids]}));}
function link(channel,owner){
 if(channel.label!=='lanna-pages-demo'){channel.close();return;}
 ch=channel;
 channel.onopen=()=>{if(p!==owner)return;waiting=false;clearQR();stopCamera();say('Connessi via Wi‑Fi · conto di prova');render();share();};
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
  say('Sul secondo telefono apri Lanna e tocca Scansiona QR.');
  await showQR(output.value,false);
 }catch(_){reset();say('Non riesco a creare l’invito in questo browser.');}
 finally{busy=false;render();}
};
use.onclick=()=>applyCode(input.value);
async function applyCode(raw){
 if(busy)return;busy=true;render();
 try{
  const c=decode(await expand(String(raw||'').trim()));
  if(c.type==='offer'){
   if(p)throw Error('Termina prima la prova già aperta.');
   room=c.room;const owner=start();await owner.setRemoteDescription({type:'offer',sdp:c.sdp});
   output.value=encode(await gather(owner,await owner.createAnswer()));input.value='';
   say('Sul primo telefono tocca Scansiona QR e inquadra questa risposta.');
   await showQR(output.value,true);
  }else{
   if(!p||!waiting||room!==c.room)throw Error('La risposta non corrisponde all’invito aperto.');
   await p.setRemoteDescription({type:'answer',sdp:c.sdp});waiting=false;input.value='';
   say('Collegamento in corso…');
  }
 }catch(e){if(p&&!waiting&&ch?.readyState!=='open')reset();say(e instanceof DOMException?'Il browser non ha accettato il codice. Riprova con un nuovo invito.':e.message);}
 finally{busy=false;render();}
};
copy.onclick=async()=>{try{await navigator.clipboard.writeText(output.value);say('Codice copiato.');}catch(_){output.focus();output.select();say('Tieni premuto sul codice e scegli Copia.');}};
add.onclick=()=>{if(ch?.readyState!=='open'||ids.size>=250)return;ids.add(hex()+':'+(ids.size%3));render();share();};
leave.onclick=()=>{reset();say('Non abbinato');};
if(typeof RTCPeerConnection!=='function')say('Collegamento diretto non disponibile in questo browser.');
render();
})();
