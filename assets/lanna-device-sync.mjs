import {reviewMovements} from './lanna-sync-review.mjs';

const protocol='lanna-device-sync/1', prefix='LDS1:', lifetime=180_000;
const maxSignal=12_000;
function localHost(address){
 if(/^[a-z0-9-]{8,64}\.local\.?$/i.test(address))return true;
 if(/^(?:f[cd][0-9a-f]{2}|fe[89ab][0-9a-f]):[a-f0-9:]+$/i.test(address))return true;
 const octets=address.split('.');
 if(octets.length!==4||!octets.every(x=>/^\d{1,3}$/.test(x)&&+x<=255))return false;
 const [a,b]=octets.map(Number);
 return a===10||(a===192&&b===168)||(a===172&&b>=16&&b<=31)||(a===169&&b===254);
}
function candidateIsLocal(line){
 const fields=line.trim().split(/\s+/);
 return fields[7]==='host'&&localHost(fields[4]??'');
}
function cleanSDP(sdp){return sdp.split(/\r?\n/).filter(line=>!line.startsWith('a=candidate:')||candidateIsLocal(line)).join('\r\n');}
export function encodeSignal({room,type,sdp,expires}){
 return prefix+btoa(JSON.stringify({version:1,room,type,sdp:cleanSDP(sdp),expires}));
}
export function decodeSignal(code,now=Date.now()){
 const raw=String(code??'').trim();
 if(raw.length>maxSignal||!raw.startsWith(prefix))throw Error('Codice di prova non valido.');
 let s;try{s=JSON.parse(atob(raw.slice(prefix.length)));}catch{throw Error('Codice di prova non valido.');}
 if(s?.version!==1||!['offer','answer'].includes(s.type)||typeof s.room!=='string'||!/^[a-f0-9]{24}$/.test(s.room)||
    typeof s.sdp!=='string'||!s.sdp.startsWith('v=0')||s.sdp.split(/\r?\n/).filter(l=>l.startsWith('m=')).some(l=>!l.startsWith('m=application '))||
    !Number.isSafeInteger(s.expires)||s.expires>now+lifetime+10_000)throw Error('Codice di prova non valido.');
 if(s.expires<=now)throw Error('Codice scaduto. Crea un nuovo invito.');
 if(s.sdp.split(/\r?\n/).some(l=>l.startsWith('a=candidate:')&&!candidateIsLocal(l)))throw Error('Il codice non è per un collegamento locale.');
 return {type:s.type,sdp:s.sdp,room:s.room,expires:s.expires};
}
export function sampleRows(role){
 if(!['offer','answer'].includes(role))throw Error('Ruolo di prova non valido.');
 const row=(id,cents,description)=>({id,accountId:'test-casa',kind:'expense',date:'2026-01-01',cents,category:'Prova',description});
 return [row('test-comune',123,'Movimento fittizio presente su entrambi'),
  role==='offer'?row('test-primo',456,'Movimento fittizio del primo dispositivo'):row('test-secondo',789,'Movimento fittizio del secondo dispositivo')];
}
export function checkSample(message,role){
 const peer=role==='offer'?'answer':'offer';
 if(message?.protocol!==protocol||message.role!==peer||JSON.stringify(message.rows)!==JSON.stringify(sampleRows(peer)))throw Error('Dati di prova non validi.');
 return sampleRows(peer);
}
const qrPrefix='LDSZ1:';
export async function compressSignal(code){
 if(typeof CompressionStream!=='function')return code;
 const stream=new Blob([code]).stream().pipeThrough(new CompressionStream('deflate'));
 const bytes=new Uint8Array(await new Response(stream).arrayBuffer());
 const packed=qrPrefix+btoa(String.fromCharCode(...bytes));
 return packed.length<code.length?packed:code;
}
export async function expandSignal(code){
 if(!code.startsWith(qrPrefix))return code;
 if(code.length>maxSignal)throw Error('QR troppo lungo.');
 const data=Uint8Array.from(atob(code.slice(qrPrefix.length)),x=>x.charCodeAt(0));
 const reader=new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate')).getReader();
 const decoder=new TextDecoder();let size=0,text='';
 try{for(;;){const {value,done}=await reader.read();if(done)break;size+=value.length;
    if(size>maxSignal){await reader.cancel();throw Error('QR troppo lungo.');}
    text+=decoder.decode(value,{stream:true});
  }
  return text+decoder.decode();
 }finally{reader.releaseLock();}
}
function gather(owner){
 if(owner.iceGatheringState==='complete')return Promise.resolve();
 return new Promise(resolve=>{
  let timer=0;
  const finish=()=>{clearTimeout(timer);owner.removeEventListener('icegatheringstatechange',changed);resolve();};
  const changed=()=>{if(owner.iceGatheringState==='complete')finish();};
  owner.addEventListener('icegatheringstatechange',changed);
  timer=setTimeout(finish,4500);changed();
 });
}
export function paintPairingStage({frame,qr,video,linked},{hasQR=false,scanning=false,online=false}={}){
 frame.hidden=!hasQR&&!scanning&&!online;
 qr.hidden=!hasQR||scanning||online;
 video.hidden=!scanning||online;
 linked.hidden=!online;
}
function mount(host){
 if(host.dataset.deviceSyncMounted)return;
 host.dataset.deviceSyncMounted='1';
 host.id='lannaDeviceSync';host.classList.add('lds-panel');
 const en=()=>document.documentElement.lang==='en';
 const t=(it,english)=>en()?english:it;
 const el=(tag,copy,cls)=>{const n=document.createElement(tag);if(copy)n.textContent=copy;if(cls)n.className=cls;host.append(n);return n;};
 const h=el('h3','Test di collegamento','lds-title');
 const notice=el('p','In fase di sviluppo','lds-development');
 const intro=el('p','Apri questa prova su due dispositivi sulla stessa Wi‑Fi. Si usano solo movimenti fittizi. L’archivio personale non viene sincronizzato.','row-sub');
 const frame=el('div','','lds-stage');frame.hidden=true;
 frame.style.cssText='width:min(100%,300px);aspect-ratio:1;position:relative;overflow:hidden;border-radius:22px;border:1px solid var(--border,#becbe0);background:var(--card,#eef4fb);box-sizing:border-box';
 const absolute='position:absolute;inset:0;width:100%;height:100%;box-sizing:border-box;';
 const invite=el('button','Crea invito','mini-btn lds-invite');invite.type='button';
 const label=el('label','Incolla il codice dell’altro dispositivo','row-sub');label.htmlFor='lds-in';
 const input=el('textarea','','form-input');input.id='lds-in';input.maxLength=maxSignal;input.rows=2;input.autocapitalize='none';input.spellcheck=false;input.style.width='100%';
 const enter=el('button','Usa codice','mini-btn');enter.type='button';
 const outLabel=el('label','Codice da portare sull’altro dispositivo','row-sub');outLabel.htmlFor='lds-out';outLabel.hidden=true;
 const output=el('textarea','','form-input');output.id='lds-out';output.readOnly=true;output.rows=2;output.hidden=true;output.style.width='100%';
 const copy=el('button','Copia codice','mini-btn');copy.type='button';copy.hidden=true;
 const qr=el('div','','lds-qr');qr.hidden=true;
 const scan=el('button','Scansiona QR','mini-btn');scan.type='button';
 const video=el('video','','lds-camera');video.hidden=true;video.playsInline=true;video.muted=true;video.style.cssText='width:min(100%,320px);border-radius:16px';
 const cameraOff=el('button','Chiudi fotocamera','mini-btn');cameraOff.type='button';cameraOff.hidden=true;
 const linked=el('div','','lds-linked');linked.hidden=true;linked.setAttribute('aria-hidden','true');
 const tick=document.createElement('span');tick.textContent='✓';tick.style.cssText='display:grid;place-items:center;place-self:center;width:76px;height:76px;border-radius:50%;background:#167443;color:#fff;font-size:44px;font-weight:700';
 linked.style.cssText=absolute+'display:grid;place-items:center';linked.append(tick);
 qr.style.cssText=absolute+'display:grid;place-items:center;padding:12px;background:#fff';
 video.style.cssText=absolute+'object-fit:cover;background:#182336';
 frame.append(qr,video,linked);
 const manualTitle=el('button','Usa un codice','mini-btn lds-code-toggle');manualTitle.type='button';
 const manual=el('div','','lds-manual');manual.id='lds-manual';manual.append(label,input,enter,outLabel,output,copy);
 manualTitle.setAttribute('aria-controls',manual.id);
 function toggleManual(open){manual.hidden=!open;manualTitle.setAttribute('aria-expanded',String(open));}
 toggleManual(false);manualTitle.onclick=()=>toggleManual(manual.hidden);

 const test=el('button','Invia movimenti fittizi','mini-btn');test.type='button';test.disabled=true;
 const reset=el('button','Scollega','mini-btn');reset.type='button';reset.disabled=true;
 const status=el('p','Non collegato','lds-status');status.setAttribute('role','status');
 const feedback=el('p','','lds-feedback');feedback.setAttribute('role','status');
 const actions=el('div','','lds-actions');actions.append(invite,scan,manualTitle,manual,cameraOff,test,reset);
 host.append(h,notice,intro,status,frame,actions,feedback);
 const lang=()=>{h.textContent=t('Test di collegamento','Connection test');notice.textContent=t('In fase di sviluppo','In development');intro.textContent=t('Apri questa prova su due dispositivi sulla stessa Wi‑Fi. Si usano solo movimenti fittizi. L’archivio personale non viene sincronizzato.','Open this test on two devices on the same Wi-Fi. Only sample transactions are used. Your personal archive is not synced.'); invite.textContent=t('Crea invito','Create invite');label.textContent=t('Incolla il codice dell’altro dispositivo','Paste the code from the other device');enter.textContent=t('Usa codice','Use code');outLabel.textContent=t('Codice da portare sull’altro dispositivo','Code for the other device');copy.textContent=t('Copia codice','Copy code');test.textContent=t('Invia movimenti fittizi','Send sample transactions');reset.textContent=t('Scollega','Disconnect');scan.textContent=t('Scansiona QR','Scan QR');cameraOff.textContent=t('Chiudi fotocamera','Close camera');manualTitle.textContent=t('Usa un codice','Use a code');};
 lang();
 let owner=null,channel=null,role='',room='',expires=0,timeout=0,busy=false,local=[];
 let media=null,raf=0,cameraVersion=0,qrVersion=0,scanning=false,hasQR=false;
 const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
 const parts={frame,qr,video,linked};
 function stage(){
  const online=channel?.readyState==='open';
  paintPairingStage(parts,{hasQR,scanning,online});
  for(const n of [qr,video,linked])n.style.display=n.hidden?'none':(n===video?'block':'grid');
  cameraOff.hidden=!scanning;
 }
 function stopCamera(){cameraVersion++;cancelAnimationFrame(raf);raf=0;media?.getTracks().forEach(x=>x.stop());media=null;video.srcObject=null;scanning=false;state();}
 cameraOff.onclick=stopCamera;
 scan.onclick=async()=>{
  if(busy||scanning||media||!ctx||!navigator.mediaDevices?.getUserMedia||typeof window.jsQR!=='function')return;
  const attempt=++cameraVersion;scanning=true;state();
  try{
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(attempt!==cameraVersion){next.getTracks().forEach(x=>x.stop());return;}
   media=next;video.srcObject=next;await video.play();
   const step=()=>{
    if(attempt!==cameraVersion)return;
    if(video.readyState>=2&&video.videoWidth>0){
     canvas.width=Math.min(800,video.videoWidth);canvas.height=Math.round(video.videoHeight*canvas.width/video.videoWidth);
     ctx.drawImage(video,0,0,canvas.width,canvas.height);
     const found=window.jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height,{inversionAttempts:'dontInvert'});
     if(found?.data){
      stopCamera();const decodedFor=cameraVersion;
      void expandSignal(found.data).then(code=>{if(decodedFor!==cameraVersion||!screenActive())return;input.value=code;return enter.onclick();}).catch(()=>{if(decodedFor===cameraVersion&&screenActive())status.textContent=t('QR non valido.','Invalid QR code.');});
      return;
     }
    }
    raf=requestAnimationFrame(step);
   };
   raf=requestAnimationFrame(step);
  }catch{if(attempt===cameraVersion){stopCamera();status.textContent=t('Fotocamera non disponibile. Puoi usare il codice copiato.','Camera unavailable. You can paste the code instead.');}}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});

 function state(){
  const online=channel?.readyState==='open';
  invite.hidden=online||!!owner||scanning;invite.disabled=busy||typeof RTCPeerConnection!=='function';
  enter.disabled=busy||online||typeof RTCPeerConnection!=='function';
  scan.hidden=online||scanning||role==='answer';scan.disabled=busy||!navigator.mediaDevices?.getUserMedia||typeof window.jsQR!=='function';
  test.hidden=scanning||(!online&&!!owner);test.disabled=!online;
  reset.hidden=!owner;reset.disabled=!owner&&!busy;
  manualTitle.hidden=online||scanning;
  if(manualTitle.hidden)toggleManual(false);
  const primary=online?test:scanning?cameraOff:role==='offer'?scan:owner?null:invite;
  for(const b of [invite,scan,test,cameraOff,reset]){
   b.toggleAttribute('data-lds-primary',b===primary);
  }
  status.toggleAttribute('data-lds-online',online);
  stage();
 }
 function setCode(code=''){
  output.value=code;output.hidden=outLabel.hidden=copy.hidden=!code;
  const generation=++qrVersion;hasQR=false;qr.replaceChildren();stage();
  if(!code||typeof window.qrcode!=='function')return;
  void compressSignal(code).then(packed=>{
   if(generation!==qrVersion)return;
   const model=window.qrcode(0,'M');model.addData(packed,'Byte');model.make();
   const size=model.getModuleCount(),cell=size>90?2:3;
   const img=document.createElement('img');img.src=model.createDataURL(cell,cell*4);
   img.alt=t('QR di collegamento di prova','Test connection QR code');
   img.style.cssText='max-width:100%;max-height:100%;width:100%;height:100%;object-fit:contain;image-rendering:pixelated';
   qr.replaceChildren(img);hasQR=true;stage();
  }).catch(()=>{});
 }
 function clear(message=t('Non collegato','Not connected')){
  clearTimeout(timeout);const old=owner;owner=null;channel=null;role='';room='';expires=0;local=[];old?.close();
  stopCamera();setCode();input.value='';status.textContent=message;feedback.textContent='';state();
 }
 function attachChannel(ch,p){
  if(ch.label!==protocol||owner!==p){ch.close();return;}
  channel=ch;ch.onopen=()=>{if(owner!==p)return;clearTimeout(timeout);stopCamera();setCode();status.textContent=t('Dispositivo collegato','Device connected');state();};
  ch.onclose=()=>{if(owner===p)clear(t('Collegamento chiuso','Connection closed'));};
  ch.onmessage=e=>{
   if(owner!==p||typeof e.data!=='string'||e.data.length>2048)return;
   try{
    const remote=checkSample(JSON.parse(e.data),role);
    const plan=reviewMovements({local,remote});
    local=[...local,...plan.add]; // Fictional rows in memory; no persistent archive access.
    feedback.textContent=t('Prova riuscita: '+plan.add.length+' nuovi e '+plan.unchanged.length+' già presenti. L’archivio non è stato modificato.',
     'Test passed: '+plan.add.length+' new and '+plan.unchanged.length+' already present. The archive was not changed.');
   }catch{feedback.textContent=t('Dati di prova rifiutati.','Sample data rejected.');}
  };
 }
 function start(newRole,newRoom,until){
  const p=new RTCPeerConnection({iceServers:[]});owner=p;role=newRole;room=newRoom;expires=until;local=sampleRows(role);
  timeout=setTimeout(()=>{if(owner===p&&channel?.readyState!=='open')clear(t('Invito scaduto. Crea un nuovo invito.','Invite expired. Create a new one.'));},Math.max(0,expires-Date.now()));
  p.ondatachannel=e=>{if(owner===p&&role==='answer'&&!channel)attachChannel(e.channel,p);else e.channel.close();};
  p.onconnectionstatechange=()=>{if(owner===p&&p.connectionState==='failed')clear(t('Collegamento non riuscito. Controlla che i dispositivi siano sulla stessa Wi‑Fi.','Connection failed. Check that the devices are on the same Wi-Fi.'));};
  return p;
 }
 async function makeSignal(p,desc){
  await p.setLocalDescription(desc);await gather(p);
  if(owner!==p)return;
  const sdp=p.localDescription.sdp;
  if(!sdp.split(/\r?\n/).some(l=>l.startsWith('a=candidate:')&&candidateIsLocal(l)))throw Error(t('Il browser non ha trovato un collegamento locale.','The browser could not find a local route.'));
  setCode(encodeSignal({room,type:desc.type,sdp,expires}));
 }
 invite.onclick=async()=>{
  if(busy||owner)return;busy=true;state();
  try{
   const id=Array.from(crypto.getRandomValues(new Uint8Array(12)),b=>b.toString(16).padStart(2,'0')).join('');
   const p=start('offer',id,Date.now()+lifetime);attachChannel(p.createDataChannel(protocol),p);await makeSignal(p,await p.createOffer());
   if(owner===p)status.textContent=t('Porta l’invito sull’altro dispositivo e usa il codice di risposta qui.','Take the invite to the other device, then use its response code here.');
  }catch(e){if(owner)clear(e.message);}
  finally{busy=false;state();}
 };
 enter.onclick=async()=>{
  if(busy)return;busy=true;state();let created=null;
  try{
   const s=decodeSignal(input.value);
   if(s.type==='offer'){
    if(owner)throw Error(t('Chiudi l’invito già aperto.','Close the current invite.'));
    created=start('answer',s.room,s.expires);
    await created.setRemoteDescription({type:s.type,sdp:s.sdp});await makeSignal(created,await created.createAnswer());
    if(owner===created)status.textContent=t('Riporta il codice di risposta al primo dispositivo.','Take the response code back to the first device.');
   }else{
    if(!owner||role!=='offer'||s.room!==room||s.expires!==expires)throw Error(t('La risposta non corrisponde all’invito aperto.','The response does not match the current invite.'));
    await owner.setRemoteDescription({type:s.type,sdp:s.sdp});
    if(channel?.readyState!=='open')status.textContent=t('Collegamento in corso…','Connecting…');
   }
   input.value='';
  }catch(e){if(created&&owner===created)clear(e.message);else status.textContent=e.message;}
  finally{busy=false;state();}
 };
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(output.value);feedback.textContent=t('Codice copiato.','Code copied.');}catch{output.focus();output.select();feedback.textContent=t('Seleziona e copia il codice.','Select and copy the code.');}};
 test.onclick=()=>{if(channel?.readyState!=='open')return;try{channel.send(JSON.stringify({protocol,role,rows:sampleRows(role)}));status.textContent=t('Movimenti fittizi inviati','Sample transactions sent');}catch{status.textContent=t('Invio non riuscito.','Could not send.');}};
 reset.onclick=()=>clear();
 window.addEventListener('pagehide',()=>clear());
 window.addEventListener('lanna:language-changed',()=>{lang();state();});
 const settings=host.closest('#view-impostazioni');
 const isLocked=()=>document.documentElement.classList.contains('lanna-web-pin-locked');
 const screenActive=()=>host.isConnected&&!host.classList.contains('settings-hidden-c')&&!!settings?.classList.contains('active')&&!isLocked();
 const observer=new MutationObserver(()=>{
  if(screenActive())return;
  // Leaving the menu stops scanning and cancels pending invites, not an already-open link.
  // Locking the app still closes the link and drops its in-memory test data.
  if(owner&&(isLocked()||channel?.readyState!=='open'))clear();
  else if(scanning||media)stopCamera();
 });
 const options={attributes:true,attributeFilter:['class']};
 for(const n of [host,settings,document.documentElement])if(n)observer.observe(n,options);
 state();
}

if(typeof window!=='undefined')window.LannaDeviceSyncTest=Object.freeze({mount});
