/*
 * Local IndexedDB transaction boundary for the Web ledger. The caller must pass
 * a locally reviewed plan, never use an incoming packet as a set of storage keys.
 * The former cache writer must be fenced separately before wiring this into UI.
 */
const LIVE='live';
const SYNC='lanna-local-sync-journal-v1';
const MAX_BYTES=32*1024*1024;
const plain=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const entriesEqual=(a,b)=>Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&a[k]===b[k]);
const equalJournal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const bytes=x=>new TextEncoder().encode(JSON.stringify(x)).byteLength;
function recordedLive(record){
 if(!record||record.id!==LIVE||record.schema!==2||!Number.isSafeInteger(record.revision)||record.revision<0||
    !plain(record.keys)||Object.values(record.keys).some(v=>typeof v!=='string'))throw Error('invalid-live');
 return record;
}
function recordedJournal(record){
 if(record===undefined)return null;
 if(!plain(record)||record.id!==SYNC||record.schema!==1||!plain(record.value))throw Error('invalid-journal');
 return record.value;
}
function verify(expected,live,journal){
 if(!expected||expected.live?.revision!==live.revision||!expected.live.keys||!entriesEqual(expected.live.keys,live.keys))throw Error('stale-archive');
 if(!equalJournal(expected.journal,journal))throw Error('stale-journal');
}
export function createArchiveBoundary(db,{storeName='snapshots',validateArchive}={}){
 if(typeof db?.transaction!=='function'||typeof validateArchive!=='function')throw TypeError('missing-archive-boundary');
 function transact(mode,apply){
  return new Promise((resolve,reject)=>{
   let tx;
   try{tx=mode==='readwrite'?db.transaction(storeName,mode,{durability:'strict'}):db.transaction(storeName,mode);}
   catch(e){
    if(mode!=='readwrite'||!(e instanceof TypeError)){reject(e);return;}
    // Older WebKit has no durability option; still require transaction completion.
    try{tx=db.transaction(storeName,mode);}catch(f){reject(f);return;}
   }
   const store=tx.objectStore(storeName);
   let failure, result;
   const fail=e=>{failure??=e;try{tx.abort();}catch{}};
   tx.onabort=()=>reject(failure||tx.error||Error('transaction-aborted'));
   tx.oncomplete=()=>failure?reject(failure):resolve(result);
   const getLive=store.get(LIVE),getJournal=store.get(SYNC);
   getJournal.onsuccess=()=>{
    try{result=apply(store,recordedLive(getLive.result),recordedJournal(getJournal.result));}
    catch(e){fail(e);}
   };
  });
 }
 function read(){return transact('readonly',(_,live,journal)=>({live,journal}));}
 function change(expected,mutate){
  if(typeof mutate!=='function')return Promise.reject(TypeError('missing-reviewed-change'));
  // Copy arguments before queued transactions run; later UI mutations cannot
  // quietly change the revision the caller actually reviewed.
  const compared=structuredClone(expected);
  return transact('readwrite',(store,live,journal)=>{
   verify(compared,live,journal);
   const next=mutate(structuredClone({live,journal}));
   if(!plain(next)||!plain(next.keys)||!plain(next.journal)||
      Object.values(next.keys).some(v=>typeof v!=='string'))throw Error('invalid-plan');
   validateArchive(next.keys);
   if(bytes(next.keys)+bytes(next.journal)>MAX_BYTES)throw Error('archive-too-large');
   const keys=structuredClone(next.keys),newJournal=structuredClone(next.journal);
   const changed=!entriesEqual(keys,live.keys);
   const receipt=structuredClone(next.result);
   if(changed&&live.revision===Number.MAX_SAFE_INTEGER)throw Error('revision-exhausted');
   const updated=changed?{...live,keys,revision:live.revision+1,savedAt:new Date().toISOString()}:live;
   // These requests share one transaction with the CAS reads; failure of any
   // request aborts both records. Never expose a success until oncomplete.
   if(changed)store.put(updated);
   if(!equalJournal(journal,newJournal))store.put({id:SYNC,schema:1,value:newJournal});
   return {live:updated,journal:newJournal,result:receipt};
  });
 }
 return Object.freeze({read,change});
}
