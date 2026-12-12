import {createPairChannel,pairProtocol} from './lanna-sync-pair-channel.mjs';
import {createTrustStore} from './lanna-sync-trust-store.mjs';
import * as movementDeletions from './lanna-movement-deletions.mjs';
import * as profileTrial from './lanna-trial-profile.mjs';
import * as documentTrial from './lanna-trial-documents.mjs';
import * as entityTrial from './lanna-trial-entities.mjs';
import {trialProtocol,attachRealTrial} from './lanna-real-transfer-test.mjs';
import {mount as mountDelta,PROTOCOL as deltaProtocol,MAX_PACKET_BYTES} from './delta-rehearsal.mjs';
globalThis.LannaMovementDeletions=movementDeletions;
globalThis.LannaEntityTrial=entityTrial;
globalThis.LannaDocumentTrial=documentTrial;
globalThis.LannaProfileTrial=profileTrial;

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
export function paintPairingStage({frame,qr,video},{hasQR=false,scanning=false,online=false}={}){
 frame.hidden=online||(!hasQR&&!scanning);
 qr.hidden=!hasQR||scanning||online;
 video.hidden=!scanning||online;
}
function mount(host,{realTrial,saveReceived,showReceived,checkUndo,undoReceived}={}){
 if(host.dataset.deviceSyncMounted)return;
 host.dataset.deviceSyncMounted='1';
 host.id='lannaDeviceSync';host.classList.add('lds-panel');
 if(realTrial)host.classList.add('lds-app-test-controls');
 const en=()=>document.documentElement.lang==='en';
 const t=(it,english)=>en()?english:it;
 const el=(tag,copy,cls)=>{const n=document.createElement(tag);if(copy)n.textContent=copy;if(cls)n.className=cls;host.append(n);return n;};
 const h=el('h3','Test di collegamento','lds-title');
 const notice=el('p','In fase di sviluppo','lds-development');
 const intro=el('p','Apri questa prova su due dispositivi sulla stessa Wi‑Fi. Si usano solo movimenti fittizi. I dati personali non vengono inviati.','row-sub');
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
 const video=el('video','','lds-camera');video.hidden=true;video.playsInline=true;video.defaultMuted=true;video.muted=true;video.style.cssText='width:min(100%,320px);border-radius:16px';
 const resumeCamera=el('button','','mini-btn');resumeCamera.type='button';resumeCamera.hidden=true;
 const cameraOff=el('button','Chiudi fotocamera','mini-btn');cameraOff.type='button';cameraOff.hidden=true;
 qr.style.cssText=absolute+'display:grid;place-items:center;padding:12px;background:#fff';
 video.style.cssText=absolute+'object-fit:cover;background:#182336';
 frame.append(qr,video);
 const manualTitle=el('button','Usa un codice','mini-btn lds-code-toggle');manualTitle.type='button';
 const manual=el('div','','lds-manual');manual.id='lds-manual';manual.append(label,input,enter,outLabel,output,copy);
 manualTitle.setAttribute('aria-controls',manual.id);
 function toggleManual(open){manual.hidden=!open;manualTitle.setAttribute('aria-expanded',String(open));}
 toggleManual(false);manualTitle.onclick=()=>{const open=manual.hidden;if(scanning)stopCamera();toggleManual(open);};

 const test=el('button','Sincronizza','mini-btn lds-sync-action');test.type='button';test.disabled=true;
 const undo=el('button','Annulla ultima sincronizzazione','mini-btn lds-undo-action');undo.type='button';undo.hidden=true;
 const reset=el('button','Scollega','mini-btn lds-disconnect');reset.type='button';reset.disabled=true;
 const connection=el('p','','lds-connection');connection.setAttribute('role','status');
 const status=el('p','','row-sub lds-instructions');status.setAttribute('role','status');
 const pairedOnly=!!realTrial&&(location.origin==='https://marcellogambicchia-apps.github.io'&&location.pathname.startsWith('/Lanna/'));
 let handshake=null,readyPair=null,pairedFingerprint=null;
 const trust=pairedOnly?createTrustStore({dbName:'lanna-archive-identity-v1'}):null;
 const isOnline=()=>channel?.readyState==='open'&&(!pairedOnly||!!readyPair);
 const feedback=el('p','','lds-feedback');feedback.setAttribute('role','status');
 const actions=el('div','','lds-actions');actions.append(invite,scan,manualTitle,manual,resumeCamera,cameraOff,test,undo,reset);
 host.append(h,notice,intro,connection,status,frame,actions,feedback);
 const receivedButton=el('button','','mini-btn');receivedButton.type='button';receivedButton.hidden=true;
 feedback.after(receivedButton);
 const trial=el('div','','lds-next-trial');
 const advanced=new URLSearchParams(location.search).get('collaudo')==='delta';
 let peerName='';
 let rehearsal=null,realUi=null;
 const encoder=new TextEncoder();
 const lang=()=>{h.textContent=t('Test di collegamento','Connection test');notice.textContent=t('In fase di sviluppo','In development');intro.textContent=t('Apri questa prova su due dispositivi sulla stessa Wi‑Fi. Si usano solo movimenti fittizi. I dati personali non vengono inviati.','Open this test on two devices on the same Wi-Fi. Only sample transactions are used. Personal data is not sent.'); invite.textContent=t('Crea invito','Create invite');label.textContent=t('Incolla il codice dell’altro dispositivo','Paste the code from the other device');enter.textContent=t('Usa codice','Use code');outLabel.textContent=t('Codice da portare sull’altro dispositivo','Code for the other device');copy.textContent=t('Copia codice','Copy code');test.textContent=t('Sincronizza','Sync');undo.textContent=t('Annulla ultima sincronizzazione','Undo last sync');reset.textContent=t('Scollega','Disconnect');receivedButton.textContent=t('Vedi movimenti','See transactions');scan.textContent=t('Scansiona QR','Scan QR');resumeCamera.textContent=t('Avvia immagine','Start video');cameraOff.textContent=t('Chiudi fotocamera','Close camera');manualTitle.textContent=t('Usa un codice','Use a code');};
 lang();
 if(realTrial){notice.hidden=true;notice.style.display='none';}
 let owner=null,channel=null,role='',room='',expires=0,timeout=0,busy=false,receivedQueue=Promise.resolve();
 let outgoing=null,lastExchange=null,undoLocal=null,undoRemote=null,undoUncertain=false;const returns=new Map(),seen=new Set();
 const validExchange=id=>typeof id==='string'&&/^[a-f0-9]{32}$/.test(id);
 const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 let media=null,raf=0,cameraVersion=0,qrVersion=0,scanning=false,hasQR=false,cameraTimer=0,firstFrame=false;
 const canvas=document.createElement('canvas'), ctx=canvas.getContext('2d',{willReadFrequently:true});
 const parts={frame,qr,video};
 function renderConnection(){
  const online=isOnline();
  const label=online?(peerName?t(peerName+' collegato',peerName+' connected'):t('Dispositivo collegato','Device connected')):t('Dispositivo non collegato','Device not connected');
  connection.toggleAttribute('data-lds-online',online);
  if(connection.textContent!==label)connection.textContent=label;
 }
 function stage(){
  const online=isOnline();
  paintPairingStage(parts,{hasQR,scanning,online});
  for(const n of [qr,video])n.style.display=n.hidden?'none':(n===video?'block':'grid');
  cameraOff.hidden=!scanning;
 }
 function stopCamera(){cameraVersion++;cancelAnimationFrame(raf);clearTimeout(cameraTimer);raf=0;cameraTimer=0;resumeCamera.hidden=true;firstFrame=false;media?.getTracks().forEach(x=>x.stop());media=null;video.srcObject=null;scanning=false;state();}
 function cameraError(attempt,message){if(attempt!==cameraVersion)return;stopCamera();status.textContent=message;}
 function watchVideo(attempt){
  clearTimeout(cameraTimer);
  cameraTimer=setTimeout(()=>{
   if(attempt!==cameraVersion||firstFrame)return;
   resumeCamera.hidden=false;
   status.textContent=t('L’immagine non è partita. Premi Avvia immagine oppure usa un codice.','Video has not started. Press Start video or use a code.');
   cameraTimer=setTimeout(()=>{if(!firstFrame)cameraError(attempt,t('Nessuna immagine dalla fotocamera. Puoi usare un codice.','No camera image. You can use a code.'));},12000);
  },4500);
 }
 function playCamera(attempt){
  watchVideo(attempt);
  void Promise.resolve(video.play()).catch(()=>{
   if(attempt!==cameraVersion||firstFrame)return;
   resumeCamera.hidden=false;
   status.textContent=t('Premi Avvia immagine per riprendere la fotocamera oppure usa un codice.','Press Start video to resume the camera or use a code.');
  });
 }
 resumeCamera.onclick=()=>{if(!media||!scanning)return;playCamera(cameraVersion);};
 cameraOff.onclick=stopCamera;
 scan.onclick=async()=>{
  if(busy||scanning||media||!ctx||!navigator.mediaDevices?.getUserMedia||typeof window.jsQR!=='function')return;
  const attempt=++cameraVersion;scanning=true;state();
  status.textContent=t('Attendo la fotocamera…','Waiting for the camera…');
  cameraTimer=setTimeout(()=>cameraError(attempt,t('La fotocamera non ha risposto. Controlla se Safari chiede un permesso oppure usa un codice.','The camera did not respond. Check for a Safari permission prompt or use a code.')),20000);
  try{
   const next=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false});
   if(attempt!==cameraVersion){next.getTracks().forEach(x=>x.stop());return;}
   media=next;video.srcObject=next;playCamera(attempt);
   const step=()=>{
    if(attempt!==cameraVersion)return;
    if(!video.paused&&video.readyState>=2&&video.videoWidth>0){
     if(!firstFrame){firstFrame=true;clearTimeout(cameraTimer);resumeCamera.hidden=true;status.textContent=t('Inquadra il QR dell’altro dispositivo.','Scan the other device’s QR code.');}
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
  }catch(err){cameraError(attempt,err?.name==='NotAllowedError'
   ?t('Accesso alla fotocamera non consentito. Controlla il permesso del sito in Safari oppure usa un codice.','Camera access was not allowed. Check site permission in Safari or use a code.')
   :t('Fotocamera non disponibile. Puoi usare un codice.','Camera unavailable. You can use a code.'));}
 };
 document.addEventListener('visibilitychange',()=>{if(document.hidden)stopCamera();});

 function state(){
  const online=isOnline();
  invite.hidden=online||!!owner||scanning;invite.disabled=busy||typeof RTCPeerConnection!=='function';
  enter.disabled=busy||online||typeof RTCPeerConnection!=='function';
  scan.hidden=online||scanning||role==='answer';scan.disabled=busy||!navigator.mediaDevices?.getUserMedia||typeof window.jsQR!=='function';
  const exchanging=!!outgoing||returns.size>0||!!undoLocal||!!undoRemote;
  test.hidden=!!realTrial||!online;test.disabled=!!realTrial||!online||exchanging||undoUncertain;
  undo.hidden=!online||!lastExchange||lastExchange.rolledBack;undo.disabled=!online||exchanging;
  reset.hidden=!owner;reset.disabled=!owner&&!busy;
  manualTitle.hidden=online;
  if(scanning)toggleManual(false);
  if(manualTitle.hidden)toggleManual(false);
  const primary=online?test:scanning?cameraOff:role==='offer'?scan:owner?null:invite;
  for(const b of [invite,scan,test,cameraOff,reset]){
   b.toggleAttribute('data-lds-primary',b===primary);
  }
  renderConnection();
  if(realTrial){h.textContent=t('Scambio reale via QR','Real QR transfer');intro.textContent=t('Scambia i movimenti compatibili solo con i tuoi dispositivi. Controlla l’anteprima su entrambi. Aggiunte ed eliminazioni si confermano separatamente sul dispositivo che riceve.','Exchange eligible transactions only with your own devices. Review on both devices. Confirm additions and deletions separately on the receiving device.');}
  stage();realUi?.update();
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
 function clear(message=''){
  const prior=handshake;handshake=null;readyPair=null;pairedFingerprint=null;prior?.then(link=>link.close()).catch(()=>{});
  if(undoUncertain)message=t('Collegamento chiuso durante l’annullamento. Controlla Movimenti su entrambi.','Connection closed while undoing. Check Transactions on both devices.');
  rehearsal?.close();rehearsal=null;
  clearTimeout(timeout);clearTimeout(outgoing?.timer);outgoing=null;for(const pending of returns.values())clearTimeout(pending.timer);returns.clear();seen.clear();
  clearTimeout(undoLocal?.timer);clearTimeout(undoRemote?.timer);undoLocal=null;undoRemote=null;undoUncertain=false;lastExchange=null;
  const old=owner;owner=null;channel=null;role='';room='';expires=0;receivedButton.hidden=true;old?.close();realUi?.reset();
  stopCamera();setCode();input.value='';status.textContent=message;feedback.textContent='';state();
 }
 function attachChannel(ch,p){
  if(ch.label!==protocol||owner!==p){ch.close();return;}
  channel=ch;ch.onopen=()=>{
   if(owner!==p)return;
   clearTimeout(timeout);stopCamera();setCode();status.textContent='';state();
   if(pairedOnly){
    status.textContent=t('Verifico il dispositivo…','Verifying device…');
    const pending=createPairChannel({
     room,store:trust,
     offerSdp:role==='offer'?p.localDescription?.sdp:p.remoteDescription?.sdp,
     answerSdp:role==='answer'?p.localDescription?.sdp:p.remoteDescription?.sdp,
     send:frame=>{
      const data=JSON.stringify(frame);
      if(owner!==p||ch.readyState!=='open'||encoder.encode(data).byteLength>MAX_PACKET_BYTES)throw Error('Inactive link');
      ch.send(data);
     },
     onPayload:packet=>{
      if(owner===p&&isOnline()&&packet?.protocol===trialProtocol)realUi?.receive(packet);
     }
    });
    handshake=pending;
    void pending.then(link=>{
     if(handshake!==pending||owner!==p){link.close();return;}
     link.start();
     return link.ready.then(verified=>{
      if(handshake!==pending||owner!==p)return;
      if(!verified){clear(t('Identità non verificata. Usa un nuovo QR.','Unverified identity. Scan a new QR.'));return;}
      readyPair=link;pairedFingerprint=verified;status.textContent='';state();void realUi?.restoreUndo?.();
     });
    }).catch(()=>{if(owner===p)clear(t('Identità non verificata. Usa un nuovo QR.','Unverified identity. Scan a new QR.'));});
    return;
   }
   const send=packet=>{
    if(owner!==p||ch.readyState!=='open'||packet?.protocol!==deltaProtocol)throw Error('Inactive test link');
    const data=JSON.stringify(packet);
    if(encoder.encode(data).byteLength>MAX_PACKET_BYTES)throw Error('Oversized test packet');
    ch.send(data);
   };
   rehearsal?.close();
   rehearsal=advanced?mountDelta(trial,{role,send}):null;
  };
  ch.onclose=()=>{if(owner===p)clear(t('Collegamento chiuso','Connection closed'));};
  ch.onmessage=e=>{
   if(owner!==p||ch.readyState!=='open'||typeof e.data!=='string'||e.data.length>MAX_PACKET_BYTES||encoder.encode(e.data).byteLength>MAX_PACKET_BYTES)return;
   try{
    const packet=JSON.parse(e.data);
    if(pairedOnly){
     const current=handshake;
     if(current&&packet.protocol===pairProtocol){
      receivedQueue=receivedQueue.catch(()=>{}).then(async()=>{
       const link=await current;
       if(owner===p&&handshake===current)await link.receive(packet);
      }).catch(()=>{if(owner===p)clear(t('Identità non verificata.','Unverified identity.'));});
     }
     return;
    }
    if(!isOnline())return;
    if(realTrial){if(packet?.protocol===trialProtocol)realUi?.receive(packet);return;}
    if(packet?.protocol===deltaProtocol){rehearsal?.receive(packet);return;}
    if(e.data.length>2048)return;
    if(packet?.protocol===protocol&&packet.kind==='sync-undo'){void receiveUndo(packet,p,ch).catch(()=>{if(owner===p)undoUnconfirmed();});return;}
    const remoteRole=role==='offer'?'answer':'offer';
    if(packet?.protocol===protocol&&packet.kind==='sync-ack'){
     if(packet.role!==remoteRole||!validExchange(packet.exchange)||!returns.has(packet.exchange))return;
     const pending=returns.get(packet.exchange);clearTimeout(pending.timer);returns.delete(packet.exchange);
     completeSync(packet.exchange,pending.saved);
     return;
    }
    const remote=checkSample(packet,role);
    const {step,exchange}=packet;
    const legacy=step===undefined&&exchange===undefined;
    if(!legacy&&(!validExchange(exchange)||!['start','return'].includes(step)))return;
    if(typeof saveReceived!=='function')return;
    receivedQueue=receivedQueue.catch(()=>{}).then(async()=>{
     if(owner!==p||ch.readyState!=='open')return;
     if(step==='start'){
      if(seen.has(exchange)||seen.size>=128||undoLocal||undoRemote||returns.size)return;
      if(outgoing){
       if(role==='offer')return;
       clearTimeout(outgoing.timer);outgoing=null;
      }
      seen.add(exchange);
     }
     if(step==='return'&&outgoing?.id!==exchange)return;
     const saved=await saveReceived(remote,legacy?undefined:{exchange});
     if(owner!==p||ch.readyState!=='open')return;
     if(!saved){feedback.textContent=t('Salvataggio non verificato.','Save not verified.');return;}
     feedback.textContent=t('Movimenti registrati: '+saved.added+'. Già presenti: '+saved.existing+'.','Transactions saved: '+saved.added+'. Already present: '+saved.existing+'.');
     receivedButton.hidden=false;receivedButton.onclick=()=>showReceived?.(saved);
     if(step==='start'){
      if(!outgoing)status.textContent=t('Sincronizzazione in corso…','Syncing…');
      const timer=setTimeout(()=>{returns.delete(exchange);if(owner===p){state();if(!outgoing)notConfirmed();}},12000);
      returns.set(exchange,{timer,saved});state();
      ch.send(JSON.stringify({protocol,role,rows:sampleRows(role),exchange,step:'return'}));
     }
     if(step==='return'&&outgoing?.id===exchange){
      ch.send(JSON.stringify({protocol,kind:'sync-ack',role,exchange}));
      clearTimeout(outgoing.timer);outgoing=null;completeSync(exchange,saved);
     }
    }).catch(()=>{if(owner===p)notConfirmed();});
   }catch{feedback.textContent=t('Dati di prova rifiutati.','Sample data rejected.');}
  };
 }
 function start(newRole,newRoom,until){
  const p=new RTCPeerConnection({iceServers:[]});owner=p;role=newRole;room=newRoom;expires=until;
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
  const code=encodeSignal({room,type:desc.type,sdp,expires});
  setCode(code);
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
    if(owner===created&&channel?.readyState!=='open')status.textContent=t('Riporta il codice di risposta al primo dispositivo.','Take the response code back to the first device.');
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
 function completeSync(id,saved){
  lastExchange={id,saved,rolledBack:false};
  status.textContent=t('Sincronizzazione completata su entrambi.','Sync complete on both devices.');state();
 }
 function undoUnconfirmed(){status.textContent=t('Annullamento non confermato su entrambi. Non avviare un nuovo scambio: riprova.','Undo not confirmed on both devices. Do not start a new sync: retry.');}
 function undoDone(){undoUncertain=false;status.textContent=t('Annullamento completato su entrambi.','Undo complete on both devices.');feedback.textContent='';receivedButton.hidden=true;state();}
 function undoBlocked(){status.textContent=t('Annullamento non eseguito: l’ultimo scambio non coincide oppure i movimenti sono stati modificati.','Undo not performed: the last sync does not match or transactions were edited.');}
 function sendUndo(ch,phase,id,attempt,ok){
  if(ch?.readyState!=='open')return false;
  try{ch.send(JSON.stringify({protocol,kind:'sync-undo',role,phase,exchange:id,attempt,...(typeof ok==='boolean'?{ok}:{})}));return true;}catch{return false;}
 }
 const canUndo=last=>!!last&&(last.rolledBack||checkUndo?.(last.id,last.saved.undoRows)===true);
 function clearLocalUndo(){clearTimeout(undoLocal?.timer);undoLocal=null;state();}
 function clearRemoteUndo(){clearTimeout(undoRemote?.timer);undoRemote=null;state();}
 undo.onclick=()=>{
  if(undo.disabled||!lastExchange)return;
  if(!canUndo(lastExchange)){undoBlocked();return;}
  if(!window.confirm(t('Annullare l’ultima sincronizzazione su entrambi i dispositivi?','Undo the last sync on both devices?')))return;
  const last=lastExchange,attempt=nonce();
  undoLocal={last,attempt,phase:'probe',timer:setTimeout(()=>{clearLocalUndo();undoUnconfirmed();},15000)};
  status.textContent=t('Annullamento in corso…','Undoing sync…');state();
  if(!sendUndo(channel,'probe',last.id,attempt)){clearLocalUndo();undoUnconfirmed();}
 };
 async function receiveUndo(packet,p,ch){
  const {exchange:id,attempt,phase,ok}=packet;
  if(packet.role!==(role==='offer'?'answer':'offer')||!validExchange(id)||!validExchange(attempt))return;
  const last=lastExchange;
  if(phase==='probe'){
   const allowed=last?.id===id&&!outgoing&&!returns.size&&!undoLocal&&!undoRemote&&canUndo(last);
   if(allowed){
    undoRemote={last,attempt,phase:'ready',timer:setTimeout(()=>{clearRemoteUndo();undoUnconfirmed();},16000)};
    if(!last.rolledBack)status.textContent=t('Annullamento in corso…','Undoing sync…');
    state();
   }
   sendUndo(ch,'ready',id,attempt,!!allowed);return;
  }
  if(!last||last.id!==id)return;
  if(phase==='ready'){
   if(undoLocal?.attempt!==attempt||undoLocal.phase!=='probe')return;
   if(ok!==true||!canUndo(last)){
    sendUndo(ch,'cancel',id,attempt);clearLocalUndo();undoBlocked();return;
   }
   undoLocal.phase='commit';undoUncertain=true;
   if(!sendUndo(ch,'commit',id,attempt)){clearLocalUndo();undoUnconfirmed();}
   return;
  }
  if(phase==='cancel'){
   if(undoRemote?.attempt===attempt&&undoRemote.phase==='ready'){clearRemoteUndo();undoBlocked();}
   return;
  }
  if(phase==='commit'){
   if(undoRemote?.attempt!==attempt||undoRemote.phase!=='ready')return;
   undoRemote.phase='commit';
   const removed=last.rolledBack||(canUndo(last)&&await undoReceived?.(id,last.saved.undoRows));
   if(owner!==p||ch.readyState!=='open'||lastExchange!==last)return;
   if(removed){undoUncertain=true;last.rolledBack=true;last.undoAttempt=attempt;feedback.textContent='';receivedButton.hidden=true;}
   clearRemoteUndo();
   if(!sendUndo(ch,'result',id,attempt,!!removed)){undoUnconfirmed();return;}
   if(!removed)undoBlocked();
   else status.textContent=t('Attendo conferma dall’altro dispositivo…','Waiting for confirmation from the other device…');
   return;
  }
  if(phase==='result'){
   if(undoLocal?.attempt!==attempt||undoLocal.phase!=='commit')return;
   if(ok!==true){undoUncertain=false;clearLocalUndo();undoBlocked();return;}
   undoLocal.phase='finish';
   const removed=canUndo(last)&&await undoReceived?.(id,last.saved.undoRows);
   if(owner!==p||ch.readyState!=='open'||lastExchange!==last)return;
   clearLocalUndo();
   if(!removed){undoUnconfirmed();return;}
   last.rolledBack=true;
   if(!sendUndo(ch,'final',id,attempt)){undoUnconfirmed();state();return;}
   undoDone();return;
  }
  if(phase==='final'&&last.rolledBack&&last.undoAttempt===attempt)undoDone();
 }
 function notConfirmed(){status.textContent=t('Scambio non confermato da entrambi. Controlla l’altro dispositivo.','Not confirmed by both devices. Check the other device.');}
 function syncBoth(){
  if(!isOnline()||test.disabled)return;
  const id=nonce();
  outgoing={id,timer:setTimeout(()=>{if(outgoing?.id!==id)return;outgoing=null;state();notConfirmed();},12000)};
  test.disabled=true;
  feedback.textContent='';receivedButton.hidden=true;
  status.textContent=t('Sincronizzazione in corso…','Syncing…');
  try{channel.send(JSON.stringify({protocol,role,rows:sampleRows(role),exchange:id,step:'start'}));}
  catch{clearTimeout(outgoing.timer);outgoing=null;state();notConfirmed();}
 }
 test.onclick=syncBoth;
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
 if(realTrial)realUi=attachRealTrial(host,{...realTrial,t,
   connected:()=>isOnline(),canReview:screenActive,
   verifiedPeer:()=>pairedOnly?pairedFingerprint:null,
   waitWrite:async()=>{
     const before=channel,start=Date.now();
     while(before===channel&&before?.readyState==='open'&&before.bufferedAmount>128*1024&&Date.now()-start<20000)await new Promise(r=>setTimeout(r,25));
     if(before!==channel||before?.readyState!=='open'||before.bufferedAmount>128*1024)throw Error('Network stalled');
   },
   send:packet=>{
     if(!isOnline()||packet?.protocol!==trialProtocol)throw Error('Inactive link');
     const data=JSON.stringify(packet);
     if(encoder.encode(data).byteLength>MAX_PACKET_BYTES)throw Error('Oversized transfer');
     if(pairedOnly)readyPair.send(packet);else channel.send(data);
   }});
 const options={attributes:true,attributeFilter:['class']};
 for(const n of [host,settings,document.documentElement])if(n)observer.observe(n,options);
 state();
}

if(typeof window!=='undefined')window.LannaDeviceSyncTest=Object.freeze({mount});
