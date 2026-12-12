const obj=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;
const own=(x,k)=>Object.hasOwn(x,k)?x[k]:null;
const set=(x,k,v)=>Object.defineProperty(x,k,{value:v,enumerable:true,writable:true,configurable:true});
const same=(a,b)=>a===b||JSON.stringify(a)===JSON.stringify(b);
const objectAt=(keys,k)=>{
 const parsed=JSON.parse(keys[k]??'{}');
 if(!obj(parsed))throw Error('invalid-archive-domain');
 return parsed;
};
const cell=(object,field)=>Object.hasOwn(object,field)?{present:true,value:object[field]}:{present:false};
function canonicalField(key){return typeof key==='string'&&/^[A-Za-z0-9_]{1,120}$/.test(key)&&!['constructor','prototype','__proto__'].includes(key);}
export function structuredArchiveChanges({allow,validate}){
 if(!(allow instanceof Map)||typeof validate!=='function')throw Error('invalid-schema');
 for(const [key,fields] of allow)if(!canonicalField(key)||!(fields instanceof Set)||[...fields].some(x=>!canonicalField(x)))throw Error('invalid-schema');
 function plan(before,after){
  if(!obj(before)||!obj(after))throw Error('invalid-review');
  const list=[];
  for(const key of new Set([...Object.keys(before),...Object.keys(after)])){
   if(before[key]===after[key])continue;
   if(!allow.has(key))throw Error('unexpected-key');
   const a=objectAt(before,key),b=objectAt(after,key);
   for(const field of new Set([...Object.keys(a),...Object.keys(b)])){
    const old=cell(a,field),next=cell(b,field);
    if(same(old,next))continue;
    if(!allow.get(key).has(field))throw Error('unexpected-field');
    list.push({key,field,before:old,after:next});
    if(list.length>2000)throw Error('review-too-large');
   }
  }
  return list;
 }
 function checked(keys,list,error){
  const next={...keys}, cache=new Map();
  for(const {key,field,before,after} of list){
   if(!allow.get(key)?.has(field))throw Error('invalid-receipt');
   if(!cache.has(key))cache.set(key,objectAt(next,key));
   const target=cache.get(key);
   if(!same(cell(target,field),before))throw Error(error);
   if(after.present)set(target,field,after.value);else delete target[field];
  }
  for(const [k,v] of cache)next[k]=JSON.stringify(v);
  validate(next);
  return next;
 }
 return Object.freeze({
  prepare(db,r,approved){
   let list;
   if(r.kind==='undo'){
    const original=db.lastAppliedRound(),receipt=original&&own(db.state.receipts,original.id);
    if(!receipt||approved?.undoOf!==original.id)throw Error('undo-batch-mismatch');
    list=receipt.list.map(({key,field,before,after})=>({key,field,before:after,after:before}));
    checked(db.keys,list,'edited-since-sync');
   }else{
    list=plan(approved?.before,approved?.after);
    checked(db.keys,list,'stale-review');
   }
   set(db.state.reservations,r.id,{list});
  },
  apply(db,r){
   const ready=own(db.state.reservations,r.id);
   if(!ready)throw Error('missing-reservation');
   const updated=checked(db.keys,ready.list,'stale-reservation');
   for(const key of new Set(ready.list.map(x=>x.key)))db.keys[key]=updated[key];
   delete db.state.reservations[r.id];
   set(db.state.receipts,r.id,{list:ready.list,pending:true});
  },
  guard(db){
   for(const record of Object.values(db.state.reservations))checked(db.keys,record.list,'reserved-data');
  },
  release(db,r){delete db.state.reservations[r.id];}
 });
}
