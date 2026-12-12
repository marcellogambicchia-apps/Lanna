// Standalone in-memory synthetic model. No application, storage or transport integration.
const kinds=new Set(['movement','bank','category']);
const safeId=s=>typeof s==='string'&&/^[a-z0-9][a-z0-9-]{0,88}$/.test(s);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:0;
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const normalize=x=>JSON.stringify(canonical(x));
const rowKey=o=>o.kind+':'+o.record;
const opId=o=>o.author+':'+o.counter;
const cmp=(a,b)=>a===b?0:a<b?-1:1;
const strictlyLater=(a,b)=>{
 const ids=new Set([...Object.keys(a),...Object.keys(b)]);
 return [...ids].every(k=>own(a,k)>=own(b,k))&&[...ids].some(k=>own(a,k)>own(b,k));
};
function checked(raw){
 if(!raw||!safeId(raw.author)||!safeId(raw.record)||!kinds.has(raw.kind)||!Number.isSafeInteger(raw.counter)||raw.counter<1||
    !raw.clock||typeof raw.clock!=='object'||Array.isArray(raw.clock)||Object.keys(raw.clock).length>32||
    !Object.entries(raw.clock).every(([k,v])=>safeId(k)&&Number.isSafeInteger(v)&&v>0)||own(raw.clock,raw.author)!==raw.counter||
    !(raw.value===null||raw.value&&typeof raw.value==='object'&&!Array.isArray(raw.value)))throw Error('invalid operation');
 const copy={author:raw.author,counter:raw.counter,kind:raw.kind,record:raw.record,clock:raw.clock,value:raw.value};
 const text=normalize(copy);
 if(text.length>10000)throw Error('oversize operation');
 return JSON.parse(text);
}
export function blank(id){
 if(!safeId(id))throw Error('invalid replica ID');
 return {id,log:[]};
}
export function exchange(s,incoming){
 if(!Array.isArray(incoming)||incoming.length>10000)throw Error('invalid batch');
 const log=new Map(s.log.map(o=>[opId(o),o]));
 for(const raw of incoming){
  const op=checked(raw),key=opId(op),old=log.get(key);
  if(old&&normalize(old)!==normalize(op))throw Error('operation equivocation');
  log.set(key,op);
 }
 return {id:s.id,log:[...log.values()].sort((a,b)=>cmp(opId(a),opId(b)))};
}
export function missing(a,b){
 const known=new Map(b.log.map(o=>[opId(o),normalize(o)]));
 for(const op of a.log)if(known.has(opId(op))&&known.get(opId(op))!==normalize(op))throw Error('operation equivocation');
 return a.log.filter(o=>!known.has(opId(o))).map(checked);
}
export function read(s){
 const records=new Map();
 for(const op of s.log){
  const key=rowKey(op);if(!records.has(key))records.set(key,[]);
  records.get(key).push(op);
 }
 return [...records.entries()].sort(([a],[b])=>cmp(a,b)).map(([key,ops])=>{
  const heads=ops.filter(candidate=>!ops.some(other=>strictlyLater(other.clock,candidate.clock)));
  const versions=heads.map(checked);
  if(versions.length>1)return {key,status:'conflict',versions};
  return {key,status:versions[0].value===null?'deleted':'present',version:versions[0]};
 });
}
function append(s,kind,record,value){
 const counters=new Map();
 for(const op of s.log)for(const [id,n] of Object.entries(op.clock))counters.set(id,Math.max(counters.get(id)||0,n));
 const counter=(counters.get(s.id)||0)+1;
 counters.set(s.id,counter);
 return exchange(s,[{author:s.id,counter,kind,record,clock:Object.fromEntries(counters),value}]);
}
export function edit(s,kind,record,value){
 if(read(s).some(r=>r.key===kind+':'+record&&r.status==='conflict'))throw Error('explicit conflict resolution required');
 return append(s,kind,record,value);
}
export function resolve(s,kind,record,chosen){
 const result=read(s).find(r=>r.key===kind+':'+record&&r.status==='conflict');
 const op=result?.versions.find(v=>opId(v)===chosen);
 if(!op)throw Error('invalid conflict resolution');
 return append(s,kind,record,op.value);
}
