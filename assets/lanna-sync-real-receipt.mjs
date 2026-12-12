const text=JSON.stringify, same=(a,b)=>a===b||text(a)===text(b);
const idOK=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const peerOK=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const own=(o,k)=>Object.hasOwn(o,k)?o[k]:null;
const fields=o=>Object.keys(o).sort();
const ownField=(o,k)=>Object.hasOwn(o,k)?{p:true,v:o[k]}:{p:false};
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(fields(v).map(k=>[k,ordered(v[k])])):v;
const rowSig=v=>text(ordered(v));
const equivalent=(a,b)=>a===b||rowSig(a)===rowSig(b);
function changes(before,after,key){
 return [...new Set([...fields(before),...fields(after)])].flatMap(k=>{
  const prior=own(before,k),later=own(after,k);
  if(prior===later)return [];
  if(k===key&&prior&&later){
   const a=JSON.parse(prior),b=JSON.parse(later);
   const result=[];
   for(const field of new Set([...fields(a),...fields(b)])){
    const priorField=ownField(a,field),laterField=ownField(b,field);
    if(equivalent(priorField,laterField))continue;
    if(field==='expenses'&&Array.isArray(a.expenses)&&Array.isArray(b.expenses)){
     const count=x=>{const m=new Map();for(const r of x){const t=rowSig(r);m.set(t,(m.get(t)||0)+1);}return m;};
     const p=count(a.expenses),q=count(b.expenses),ops=[];
     for(const sig of new Set([...p.keys(),...q.keys()])){
      const x=p.get(sig)||0,y=q.get(sig)||0;
      if(x!==y)ops.push({sig,old:x,next:y});
     }
     if(ops.length)result.push({key:k,mode:'expenses',ops});
    }else result.push({key:k,mode:'field',field,prior:priorField,later:laterField});
   }
   return result;
  }
  return [{key:k,mode:'whole',prior,later}];
 });
}
export function recordTransfer({before,after,journal,transfer,peer,key}){
 if(!idOK(transfer)||!peerOK(peer))throw Error('wrong-transfer');
 if(journal&&(!journal.rounds||journal.v!==2))throw Error('unknown-sync-journal');
 const prior=journal?.transfer;
 if(prior?.id===transfer&&(prior.peer!==peer||prior.stage!=='applied'))throw Error('wrong-transfer');
 const steps=prior?.id===transfer?[...prior.steps]:[];
 const diff=changes(before,after,key);
 if(diff.length)steps.push(diff);
 if(steps.length>2)throw Error('unexpected-transfer-step');
 return {...journal,v:2,rounds:{},transfer:{id:transfer,peer,stage:'applied',steps}};
}
export function reverseTransfer({keys,journal,transfer,peer,key}){
 const old=journal?.transfer;
 if(journal?.v!==2||!old||old.id!==transfer||old.peer!==peer)throw Error('wrong-transfer');
 if(old.stage==='reversed')return {keys,journal,result:{already:true}};
 if(old.stage!=='applied')throw Error('wrong-transfer');
 const updated={...keys},mustRemain=new Set();
 for(const step of [...old.steps].reverse()){
  for(const entry of step){
   if(entry.mode==='whole'){
    if(own(updated,entry.key)!==entry.later)throw Error('edited-since-sync');
    if(entry.prior===null)delete updated[entry.key];else updated[entry.key]=entry.prior;
   }else if(entry.mode==='field'&&entry.key===key){
    const ledger=JSON.parse(updated[key]),current=ownField(ledger,entry.field);
    if(!equivalent(current,entry.later))throw Error('edited-since-sync');
    if(entry.field==='banksC'&&Array.isArray(current.v)){
     const restored=new Set((entry.prior.v||[]).map(b=>b.id));
     for(const b of current.v)if(b.id&&!restored.has(b.id))mustRemain.add(b.id);
    }
    if(entry.prior.p)Object.defineProperty(ledger,entry.field,{value:entry.prior.v,enumerable:true,writable:true,configurable:true});
    else delete ledger[entry.field];
    updated[key]=text(ledger);
   }else if(entry.mode==='expenses'&&entry.key===key){
    const ledger=JSON.parse(updated[key]);
    for(const {sig,old:prior,next} of entry.ops){
     const n=ledger.expenses.filter(r=>rowSig(r)===sig).length;
     if(n!==next)throw Error('moved-since-sync');
     if(prior>next){
      const reverted=JSON.parse(sig),id=reverted.lannaSyncIdV1??reverted.id;
      if(id&&ledger.expenses.some(r=>(r.lannaSyncIdV1??r.id)===id&&rowSig(r)!==sig))throw Error('edited-since-sync');
      for(let i=next;i<prior;i++)ledger.expenses.push(structuredClone(reverted));
     }else{
      let remove=next-prior;
      ledger.expenses=ledger.expenses.filter(r=>rowSig(r)!==sig||remove--<=0);
     }
    }
    updated[key]=text(ledger);
   }else throw Error('invalid-receipt');
  }
 }
 if(mustRemain.size){
  const archive=JSON.parse(updated[key]),found=new Set((archive.banksC||[]).map(b=>b.id));
  for(const name of ['expenses','bankIncomeEntries','recurring','incomeRecurring','events']){
   for(const row of archive[name]||[])if(mustRemain.has(row.bankId)&&!found.has(row.bankId))throw Error('account-still-used');
  }
 }
 return {keys:updated,journal:{...journal,transfer:{...old,stage:'reversed',steps:[]}},result:{already:false}};
}
