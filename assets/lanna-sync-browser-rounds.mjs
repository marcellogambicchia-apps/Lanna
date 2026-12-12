import {coordinator} from './lanna-sync-rounds.mjs';

const own=(dict,k)=>Object.hasOwn(dict,k)?dict[k]:null;
const put=(dict,k,v)=>Object.defineProperty(dict,k,{value:v,enumerable:true,writable:true,configurable:true});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9._:-]{1,120}$/.test(x);
const object=x=>x!==null&&typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype;

/** Local prototype. The caller must authenticate the same peer over QR on every
 * connection; the from/to strings in this protocol are NOT authentication. */
export function browserRounds({boundary,actor,peer,archive}){
 const operations=['start','prepare','commit','abort','accept','resume','status'];
 function go(method,...args){
  // Freeze the app's review/packet from the point of invocation, before the
  // IndexedDB caller yields. A different local writer winning the race is an
  // explicit retry, not an automatic reapplication of a human-approved change.
  const input=structuredClone(args);
  return boundary.read().then(expected=>boundary.change(expected,({live,journal})=>{
   const state=journal??{v:1,actor,peer,rounds:{},reservations:{},receipts:{},lastApplied:null};
   if(state.v!==1||state.actor!==actor||state.peer!==peer||!object(state.rounds)||
      !object(state.reservations)||!object(state.receipts))throw Error('wrong-local-peer-journal');
   const api={
    keys:live.keys,state,
    round:id=>own(state.rounds,id),
    putRound:r=>{
     const prior=own(state.rounds,r.id);
     // The new object can be the same reference during state transitions, so
     // detect an apply using the receipt created within this operation.
     if(r.stage==='committed'&&own(state.receipts,r.id)?.pending){state.lastApplied=r.id;delete state.receipts[r.id].pending;}
     put(state.rounds,r.id,r);
     return prior;
    },
    activeRound:id=>Object.values(state.rounds).some(r=>r.id!==id&&!['complete','aborted'].includes(r.stage)),
    usedBatch:(batch,id)=>Object.values(state.rounds).some(r=>r.id!==id&&r.batch===batch&&r.kind==='sync'&&['committed','complete'].includes(r.stage)),
    lastAppliedRound:()=>state.lastApplied?own(state.rounds,state.lastApplied):null
   };
   const engine=coordinator({actor,peer,store:{atomic:fn=>fn(api)},archive});
   const result=engine[method](...input);
   return {keys:api.keys,journal:state,result};
  })).then(entry=>entry.result);
 }
 function localEdit(edit){
  if(typeof edit!=='function')return Promise.reject(Error('invalid-local-edit'));
  return boundary.read().then(expected=>boundary.change(expected,({live,journal})=>{
   const result=edit(live.keys);
   if(result!=null&&typeof result.then==='function')throw Error('async-local-edit');
   if(journal){
    if(journal.actor!==actor||journal.peer!==peer)throw Error('wrong-local-peer-journal');
    archive.guard({keys:live.keys,state:journal});
   }
   return {keys:live.keys,journal:journal??{v:1,actor,peer,rounds:{},reservations:{},receipts:{},lastApplied:null},result};
  })).then(entry=>entry.result);
 }
 return Object.freeze({...Object.fromEntries(operations.map(method=>[method,(...args)=>go(method,...args)])),localEdit});
}

/** Start with reviewed expense deltas carrying a stable movement ID. Not a
 * portable format, importer, or default mapping; never accepts unreviewed peers. */
export function expenseChanges(key){
 return archiveTableChanges(key,{
  field:'expenses',identity:row=>row.lannaSyncIdV1,
  validate:(row,id)=>row.lannaSyncIdV1===id&&typeof row.desc==='string'&&row.desc.length<=16000&&
    /^\d{4}-\d{2}-\d{2}$/.test(row.date??'')&&Number.isFinite(row.amount)&&Math.abs(row.amount)<=1e11
 });
}
export function archiveTableChanges(key,{field,identity,validate:validRow,canUndo=()=>true}){
 if(!idOK(field)||typeof identity!=='function'||typeof validRow!=='function')throw Error('invalid-domain');
 const inspect=db=>{
  const main=JSON.parse(db.keys[key]);
  if(!object(main)||!Array.isArray(main[field])||main[field].length>100000)throw Error('invalid-expense-ledger');
  const ids=new Map();
  for(const row of main[field]){
   if(!object(row))throw Error('invalid-expense');
   const id=identity(row);
   if(id==null)continue; // legacy rows untouched; never inferred as deletions
   if(!idOK(id)||ids.has(id))throw Error('invalid-expense-id');
   ids.set(id,row);
  }
  return {main,ids};
 };
 const checkRow=(row,id)=>{
  if(row===null)return;
  if(!object(row)||identity(row)!==id||!validRow(row,id))throw Error('invalid-approved-row');
 };
 function validate(list,ids,error){
  if(!Array.isArray(list)||list.length>12000)throw Error('invalid-expense-changes');
  const used=new Set();
  for(const change of list){
   if(!object(change)||!idOK(change.id)||used.has(change.id)||
      !Object.hasOwn(change,'before')||!Object.hasOwn(change,'after')||
      same(change.before,change.after))throw Error('invalid-expense-change');
   used.add(change.id);checkRow(change.before,change.id);checkRow(change.after,change.id);
   if(!same(ids.get(change.id)??null,change.before))throw Error(error);
  }
 }
 return {
  prepare(db,r,approved){
   const {main,ids}=inspect(db);
   let list=approved,protectedIds=[];
   if(r.kind==='undo'){
    const original=db.lastAppliedRound();
    if(approved?.undoOf!==original?.id||!original)throw Error('undo-batch-mismatch');
    const receipt=own(db.state.receipts,original.id);
    if(!receipt)throw Error('missing-original-receipt');
    list=[];
    for(const entry of receipt.list){
     if(!same(ids.get(entry.id)??null,entry.after)||!canUndo(main,entry,db.keys)){protectedIds.push(entry.id);continue;}
     list.push({id:entry.id,before:entry.after,after:entry.before});
    }
   }
   validate(list,ids,'stale-review');
   put(db.state.reservations,r.id,{list,protectedIds});
  },
  apply(db,r){
   const ready=own(db.state.reservations,r.id);
   if(!ready)throw Error('missing-reservation');
   const {main,ids}=inspect(db);
   validate(ready.list,ids,'stale-reservation');
   if(ready.list.length){
    const changes=new Map(ready.list.map(x=>[x.id,x]));
    main[field]=main[field].flatMap(row=>{
     const change=changes.get(identity(row));
     return !change?[row]:change.after?[change.after]:[];
    });
    for(const move of ready.list)if(!move.before&&move.after)main[field].push(move.after);
    db.keys[key]=JSON.stringify(main);
   }
   put(db.state.receipts,r.id,{...ready,pending:true});
   delete db.state.reservations[r.id];
  },
  guard(db){
   const {ids}=inspect(db);
   for(const reservation of Object.values(db.state.reservations))validate(reservation.list,ids,'reserved-movement');
  },
  release(db,r){delete db.state.reservations[r.id];}
 };
}
