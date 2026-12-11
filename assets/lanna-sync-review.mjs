/** Pure initial review: no store, no import, no silent deletions. Account IDs must be mapped first. */
const ID=/^[a-zA-Z0-9._:-]{1,120}$/;
const DAY=/^\d{4}-\d{2}-\d{2}$/;
function dateIsValid(date){
 if(typeof date!=='string'||!DAY.test(date))return false;
 const n=Date.parse(date+'T00:00:00Z');
 return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===date;
}
function index(rows){
 if(!Array.isArray(rows)||rows.length>50_000)throw Error('Invalid snapshot');
 const data=new Map();
 for(const x of rows){
  if(!x||typeof x.id!=='string'||!ID.test(x.id)||data.has(x.id)||typeof x.accountId!=='string'||!ID.test(x.accountId)||
     !['income','expense'].includes(x.kind)||!dateIsValid(x.date)||
     !Number.isSafeInteger(x.cents)||x.cents<=0||typeof x.category!=='string'||x.category.length>100||
     typeof x.description!=='string'||x.description.length>1000)throw Error('Invalid or duplicate movement');
  data.set(x.id,{id:x.id,kind:x.kind,accountId:x.accountId,date:x.date,cents:x.cents,category:x.category,description:x.description});
 }
 return data;
}
const signature=x=>JSON.stringify([x.kind,x.accountId,x.date,x.cents,x.category,x.description]);
export function reviewMovements({local,remote,base=[]}){
 const l=index(local),r=index(remote),b=index(base),add=[],update=[],unchanged=[],review=[];
 const bySignature=new Map();
 for(const x of l.values()){const k=signature(x);if(!bySignature.has(k))bySignature.set(k,[]);bySignature.get(k).push(x.id);}
 for(const [id,y] of r){
  const x=l.get(id),ancestor=b.get(id);
  if(!x){
   if(ancestor){review.push({id,reason:'missing-locally',remote:y,base:ancestor});continue;}
   const possible=bySignature.get(signature(y));
   if(possible){review.push({id,reason:'possible-duplicate',remote:y,localCandidates:possible.slice()});continue;}
   add.push(y);continue;
  }
  const a=signature(x),d=signature(y);
  if(a===d){unchanged.push(id);continue;}
  if(ancestor&&signature(ancestor)===a){update.push(y);continue;}
  if(ancestor&&signature(ancestor)===d){unchanged.push(id);continue;}
  review.push({id,reason:ancestor?'both-edited':'same-id-different-content',local:x,remote:y,base:ancestor??null});
 }
 for(const [id,x] of l)if(b.has(id)&&!r.has(id))review.push({id,reason:'missing-on-peer',local:x,base:b.get(id)});
 return {add,update,unchanged,review};
}
