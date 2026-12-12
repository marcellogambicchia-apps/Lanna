import {bindQrTranscript,createQrProof} from './lanna-sync-qr-auth.mjs';
export const pairProtocol='lanna-paired-archive/1';
export async function createPairChannel({room,offerSdp,answerSdp,store,expected='',send,onPayload,timeout=12000}){
 if(typeof send!=='function'||typeof onPayload!=='function')throw Error('missing-channel');
 const session=await bindQrTranscript({room,offerSdp,answerSdp});
 const verifier=createQrProof({store,session,expected});
 let finish, timer, started=false, closed=false, peer='', remoteReady=false, valid=false, replying=false;
 const ready=new Promise(r=>{finish=r;});
 const frame=(kind,data)=>send({protocol:pairProtocol,kind,data});
 function close(){
  if(closed)return;
  closed=true;valid=false;
  clearTimeout(timer);
  verifier.close();finish(null);
 }
 function deny(){
  if(closed)return;
  try{frame('refused',null);}finally{close();}
 }
 function mark(){
  if(closed||!peer||!remoteReady)return;
  valid=true;clearTimeout(timer);finish(peer);
 }
 function start(){
  if(started||closed)return;
  started=true;timer=setTimeout(deny,timeout);
  try{frame('challenge',verifier.challenge());}catch{close();}
 }
 async function receive(packet){
  if(closed||packet?.protocol!==pairProtocol)return;
  if(packet.kind==='refused'){close();return;}
  if(packet.kind==='challenge'){
   if(replying||valid)return;
   replying=true;
   const reply=await verifier.answer(packet.data);
   if(closed)return;
   if(!reply){deny();return;}
   frame('proof',reply);return;
  }
  if(packet.kind==='proof'){
   if(!started||peer)return;
   peer=await verifier.verify(packet.data);
   if(closed)return;
   if(!peer){deny();return;}
   frame('verified',session);mark();return;
  }
  if(packet.kind==='verified'&&packet.data===session){remoteReady=true;mark();return;}
  if(packet.kind==='payload'&&valid)await onPayload(packet.data,peer);
 }
 return Object.freeze({start,close,ready,receive,
  send(data){if(!valid||closed)throw Error('peer-not-verified');frame('payload',data);}
 });
}
