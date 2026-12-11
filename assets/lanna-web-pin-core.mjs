/** Local screen lock. This does not encrypt the separate Lanna archive. */
export const PIN_KEY='lanna_web_screen_lock_v1';
const ITERATIONS=600_000;
const six=s=>typeof s==='string'&&/^\d{6}$/.test(s);
const phrase=s=>typeof s==='string'?s.normalize('NFC').trim():'';
const hex=a=>Array.from(a,x=>x.toString(16).padStart(2,'0')).join('');
const bytes=s=>Uint8Array.from(s.match(/../g),p=>parseInt(p,16));
const credential=x=>x&&/^[a-f0-9]{32}$/.test(x.salt)&&/^[a-f0-9]{64}$/.test(x.digest);
const validQuestion=s=>s.length>=4&&s.length<=100;
const hasFourLetters=s=>Array.from(s.matchAll(/\p{L}/gu)).length>=4;
export function createPinStore({store,crypt=globalThis.crypto,now=Date.now,locks=globalThis.navigator?.locks}){
 let serial=Promise.resolve();
 function atomic(fn){
  if(locks?.request)return locks.request(PIN_KEY,fn);
  const next=serial.then(fn,fn);serial=next.catch(()=>{});return next;
 }
 function read(){
  const raw=store.getItem(PIN_KEY);
  if(raw===null)return {raw,value:null};
  try{
   if(raw.length>1600)throw Error();
   const v=JSON.parse(raw);
   if(v.v!==1||!validQuestion(v.question??'')||!credential(v.pin)||!credential(v.answer)||
      !Number.isSafeInteger(v.failures)||v.failures<0||v.failures>12||!Number.isSafeInteger(v.until)||v.until<0)throw Error();
   return {raw,value:v};
  }catch{throw Error('CORRUPT');}
 }
 async function digest(label,secret,salt){
  if(!crypt?.subtle)throw Error('UNAVAILABLE');
  const k=await crypt.subtle.importKey('raw',new TextEncoder().encode('lanna-screen-lock:'+label+':'+secret),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypt.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:ITERATIONS},k,256));
 }
 async function make(label,secret){
  const salt=hex(crypt.getRandomValues(new Uint8Array(16)));
  return {salt,digest:hex(await digest(label,secret,salt))};
 }
 async function check(label,s,c){
  const a=await digest(label,s,c.salt),b=bytes(c.digest);
  let d=0;for(let i=0;i<b.length;i++)d|=a[i]^b[i];
  return d===0;
 }
 function put(raw,value){
  if(store.getItem(PIN_KEY)!==raw)throw Error('STALE');
  const encoded=value===null?null:JSON.stringify(value);
  if(encoded===null)store.removeItem(PIN_KEY);else store.setItem(PIN_KEY,encoded);
  if(store.getItem(PIN_KEY)!==encoded)throw Error('WRITE');
 }
 function secrets(question,answer){
  const q=phrase(question),a=phrase(answer);
  if(!validQuestion(q)||!hasFourLetters(a)||a.length>200||q.toLowerCase().includes(a.toLowerCase()))throw Error('RECOVERY');
  return [q,a];
 }
 function authenticated(which,secret,mutate){return atomic(async()=>{
  const {raw,value:v}=read();
  if(!v)throw Error('MISSING');
  if(v.until>now())throw Error('WAIT');
  const s=which==='answer'?phrase(secret):String(secret??'');
  if(!s||s.length>200||!(await check(which,s,v[which]))){
   const failures=Math.min(12,v.failures+1);
   const until=failures<5?0:now()+Math.min(300_000,30_000*2**(failures-5));
   put(raw,{...v,failures,until});return false;
  }
  const clean={...v,failures:0,until:0};
  const next=mutate?await mutate(clean):clean;
  if(mutate||v.failures||v.until)put(raw,next);
  else if(store.getItem(PIN_KEY)!==raw)throw Error('STALE');
  return true;
 });}
 async function replacePin(v,pin){
  if(await check('pin',pin,v.pin))throw Error('PIN_REUSED');
  return {...v,pin:await make('pin',pin)};
 }
 return Object.freeze({
  enabled:()=>store.getItem(PIN_KEY)!==null,
  question:()=>read().value?.question??null,
  wait:()=>Math.max(0,(read().value?.until??0)-now()),
  async enable({pin,question,answer}){return atomic(async()=>{
   if(!six(pin))throw Error('PIN');
   const [q,a]=secrets(question,answer);
   if(read().value)throw Error('EXISTS');
   const [pc,ac]=await Promise.all([make('pin',pin),make('answer',a)]);
   put(null,{v:1,question:q,pin:pc,answer:ac,until:0,failures:0});
  });},
  unlock:pin=>authenticated('pin',pin),
  verifyRecovery:answer=>authenticated('answer',answer),
  async recover(answer,pin){
   if(!six(pin))throw Error('PIN');
   return authenticated('answer',answer,v=>replacePin(v,pin));
  },
  async changePin(current,pin){
   if(!six(pin))throw Error('PIN');
   return authenticated('pin',current,v=>replacePin(v,pin));
  },
  async changeQuestion(current,question,answer){
   const [q,a]=secrets(question,answer);
   return authenticated('pin',current,async v=>({...v,question:q,answer:await make('answer',a)}));
  },
  disable:current=>authenticated('pin',current,()=>null)
 });
}
