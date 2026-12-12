const purpose='lanna-local-archive-sync';
const hex=/^[a-f0-9]{64}$/;
function fingerprint(sdp){
 if(typeof sdp!=='string'||sdp.length>100000)throw Error('invalid-sdp');
 const lines=sdp.split(/\r?\n/).filter(x=>x.startsWith('a=fingerprint:'));
 const parsed=lines.map(x=>/^a=fingerprint:sha-256 ((?:[0-9a-f]{2}:){31}[0-9a-f]{2})$/i.exec(x)?.[1]?.toLowerCase());
 if(!parsed.length||parsed.some(x=>!x))throw Error('invalid-fingerprint');
 if(new Set(parsed).size!==1)throw Error('ambiguous-fingerprint');
 return parsed[0];
}
/** Derive from the exact DTLS endpoints established by the scanned SDP offer
 * and answer, not arbitrary fields sent over the data channel. */
export async function bindQrTranscript({room,offerSdp,answerSdp}){
 if(typeof room!=='string'||!/^[A-Za-z0-9_-]{16,128}$/.test(room))throw Error('invalid-qr-room');
 const offer=fingerprint(offerSdp),answer=fingerprint(answerSdp);
 if(offer===answer)throw Error('same-dtls-endpoint');
 const data=new TextEncoder().encode(JSON.stringify([purpose,1,room,offer,answer]));
 const digest=await globalThis.crypto.subtle.digest('SHA-256',data);
 return Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
}
/** No network, server, or peer inventory. Only the authenticated fingerprint
 * may open/recover the saved local journal for this peer. Close on disconnect. */
export function createQrProof({store,session,expected=''}){
 if(!hex.test(session)||expected!==''&&!hex.test(expected))throw Error('invalid-proof-session');
 let issued=null,busy=false,closed=false,verified=false;
 return Object.freeze({
  challenge(){
   if(closed||verified||issued)throw Error('challenge-not-available');
   issued=store.createChallenge({purpose,recipient:expected,session});return issued;
  },
  async answer(challenge){
   if(closed||challenge?.purpose!==purpose||challenge.session!==session)return null;
   try{const proof=await store.signProof(challenge);return closed?null:proof;}catch{return null;}
  },
  async verify(proof){
   if(closed||verified||busy||!issued||proof?.context?.session!==session)return null;
   busy=true;
   try{
    const peer=await store.verifyProof(proof,issued,expected?{knownFingerprint:expected}:{});
    if(closed||!hex.test(peer?.fingerprint??'')||(expected&&peer.fingerprint!==expected))return null;
    verified=true;issued=null;return peer.fingerprint;
   }catch{return null;}
   finally{busy=false;}
  },
  close(){closed=true;issued=null;}
 });
}
