/* Local, origin-bound trusted devices. No networking or archive access. */
const ttl=60000, approvalTtl=300000;
const fpOK=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
function b64(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function un64(text,n){
 if(typeof text!=='string'||text.length>256||!/^[A-Za-z0-9_-]+$/.test(text))throw Error('Codifica non valida');
 const a=Uint8Array.from(atob(text.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 if(a.length!==n||b64(a)!==text)throw Error('Codifica non valida');return a;
}
function deviceName(value){
 if(typeof value!=='string')throw Error('Nome dispositivo non valido');
 const name=value.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/\s+/gu,' ').trim();
 if(!name||Array.from(name).length>48)throw Error('Il nome deve contenere da 1 a 48 caratteri.');
 return name;
}
const names=/^[a-z0-9_-]{1,48}$/;
const tokens=/^[A-Za-z0-9_-]{16,128}$/;
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
const challengeFields=c=>[c.purpose,c.recipient,c.session,c.nonce,c.expires];
function normalizeChallenge(c){
 if(!c||typeof c.purpose!=='string'||!names.test(c.purpose)||c.recipient!==''&&!fpOK(c.recipient)||typeof c.session!=='string'||!tokens.test(c.session)||
  typeof c.nonce!=='string'||!/^[a-f0-9]{48}$/.test(c.nonce)||!Number.isSafeInteger(c.expires))throw Error('Verifica dispositivo non valida');
 return Object.fromEntries(['purpose','recipient','session','nonce','expires'].map(k=>[k,c[k]]));
}
function body(c,i){return enc.encode(JSON.stringify(['lanna-device-trust',1,...challengeFields(c),i.fingerprint,i.publicKey,i.name]));}
export function createTrustStore({indexedDB=globalThis.indexedDB,crypto=globalThis.crypto,dbName='lanna-device-trust-v1'}={}){
 const pending=new Map(),approved=new Map();let database,identityReady;
 function open(){
  if(!indexedDB||!crypto?.subtle||!crypto.getRandomValues)return Promise.reject(Error('Memoria sicura dei dispositivi non disponibile.'));
  if(!database)database=new Promise((yes,no)=>{
   const q=indexedDB.open(dbName,1);
   q.onupgradeneeded=()=>{q.result.createObjectStore('identity');q.result.createObjectStore('peers');};
   q.onerror=q.onblocked=()=>no(q.error||Error('Memoria dispositivi non disponibile.'));
   q.onsuccess=()=>{const db=q.result;db.onversionchange=()=>{db.close();database=null;identityReady=null;};yes(db);};
  }).catch(e=>{database=null;throw e;});
  return database;
 }
 async function dbOp(store,mode,fn){const db=await open();return new Promise((yes,no)=>{
  const tx=db.transaction(store,mode),request=fn(tx.objectStore(store));let value;
  request.onsuccess=()=>value=request.result;
  tx.oncomplete=()=>yes(value);
  tx.onerror=tx.onabort=()=>no(tx.error||request.error||Error('Scrittura dispositivi non riuscita.'));
 });}
 const read=(store,key)=>dbOp(store,'readonly',x=>x.get(key));
 const put=(store,key,value)=>dbOp(store,'readwrite',x=>x.put(value,key));
 async function decodePublic(publicKey){
  const bytes=un64(publicKey,91);
  const key=await crypto.subtle.importKey('spki',bytes,{name:'ECDSA',namedCurve:'P-256'},true,['verify']);
  return {key,fingerprint:hex(await crypto.subtle.digest('SHA-256',bytes))};
 }
 async function identity(){
  if(!identityReady)identityReady=(async()=>{
   let item=await read('identity','self');
   if(!item){
    const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']);
    const bytes=await crypto.subtle.exportKey('spki',pair.publicKey);
    const candidate={name:'Questo dispositivo',fingerprint:hex(await crypto.subtle.digest('SHA-256',bytes)),publicKey:b64(bytes),key:pair.privateKey};
    try{await dbOp('identity','readwrite',x=>x.add(candidate,'self'));item=candidate;}
    catch(e){item=await read('identity','self');if(!item)throw e;}
   }
   if(item.key?.extractable!==false||item.key?.type!=='private'||!fpOK(item.fingerprint))throw Error('Identità dispositivo non valida.');
   return item;
  })().catch(e=>{identityReady=null;throw e;});
  return identityReady;
 }
 const expose=({name,publicKey,fingerprint})=>({name,publicKey,fingerprint});
 const getIdentity=async()=>expose(await identity());
 const readSelf=async()=>{const self=await read('identity','self');return self?expose(self):null;};
 async function renameSelf(name){
  const next={...(await identity()),name:deviceName(name)};
  await put('identity','self',next);identityReady=Promise.resolve(next);return expose(next);
 }
 function createChallenge({purpose='device-trust',recipient='',session}={}){
  const now=Date.now();for(const [k,v] of pending)if(v.c.expires<=now)pending.delete(k);
  if(pending.size>=32)throw Error('Troppe verifiche aperte.');
  const c=Object.freeze(normalizeChallenge({purpose,recipient,session,nonce:hex(crypto.getRandomValues(new Uint8Array(24))),expires:now+ttl}));
  pending.set(c.nonce,{c,busy:false});return c;
 }
 async function signProof(challenge){
  const c=normalizeChallenge(challenge),item=await identity(),now=Date.now();
  if(c.expires<=now||c.expires>now+ttl+5000||c.recipient&&c.recipient!==item.fingerprint)throw Error('Verifica dispositivo scaduta o non destinata qui.');
  const i=expose(item);
  const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},item.key,body(c,i));
  return {identity:i,context:c,signature:b64(signature)};
 }
 async function verifyProof(proof,challenge,{knownFingerprint}={}){
  let issued,held=false;
  try{
   const c=normalizeChallenge(challenge);issued=pending.get(c.nonce);
   if(!issued||issued.busy||issued.c.expires<=Date.now()||JSON.stringify(challengeFields(issued.c))!==JSON.stringify(challengeFields(c)))return null;
   issued.busy=true;held=true;
   const pc=normalizeChallenge(proof?.context);
   if(JSON.stringify(challengeFields(c))!==JSON.stringify(challengeFields(pc)))return null;
   const {fingerprint,key}=await decodePublic(proof?.identity?.publicKey);
   if(fingerprint!==proof.identity.fingerprint||fingerprint===(await identity()).fingerprint||(knownFingerprint!==undefined&&fingerprint!==knownFingerprint)||c.recipient&&fingerprint!==c.recipient)return null;
   const i={name:deviceName(proof.identity.name),fingerprint,publicKey:proof.identity.publicKey};
   const signature=un64(proof.signature,64);
   const ok=await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,signature,body(c,i));
   if(!ok||c.expires<=Date.now()||pending.get(c.nonce)!==issued)return null;
   pending.delete(c.nonce);
   for(const [k,v] of approved)if(v.until<=Date.now())approved.delete(k);
   if(approved.size>=32)approved.delete(approved.keys().next().value);
   approved.set(i.fingerprint,{key:i.publicKey,until:Date.now()+approvalTtl});
   return i;
  }catch{return null;}
  finally{if(held)issued.busy=false;}
 }
 return Object.freeze({getIdentity,createChallenge,signProof,verifyProof});
}
