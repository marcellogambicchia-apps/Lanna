/**
 * Durable two-peer decision protocol for a previously reviewed exchange or undo.
 * Every store.atomic callback is one SERIALIZABLE local transaction spanning
 * the round journal, reservations, ledger, receipts and identities. On throw or
 * crash before the durable boundary none may advance. It MUST NOT expose a
 * packet/result before the durable boundary. Outside mutations must respect
 * prepared reservations or use full-record version guards under same lock.
 * Transport MUST authenticate the peer to a stable device ID on every QR
 * connection/reconnect; claimed packet fields alone are not authentication.
 * Partitions can leave a round pending. There is deliberately no timed rollback.
 */
const VERSION='lanna-local-round/1';
const ID=/^[A-Za-z0-9._:-]{3,100}$/;
const kinds=new Set(['sync','undo']);
const types=new Set(['offer','ready','commit','ack','done','reject','abort','abort-ack']);
const validId=x=>typeof x==='string'&&ID.test(x);
function same(a,b){return a.id===b.id&&a.kind===b.kind&&a.batch===b.batch&&a.coordinator===b.coordinator;}
export function coordinator({actor,peer,store,archive}){
 if(!validId(actor)||!validId(peer)||actor===peer)throw Error('invalid-device');
 const peers=new Set([actor,peer]);
 const tx=f=>store.atomic(f);
 const describe=(id,kind,batch,owner)=>({id,kind,batch,coordinator:owner});
 const read=(db,id)=>db.round(id);
 const need=(db,id)=>{const r=read(db,id);if(!r)throw Error('unknown-round');return r;};
 function accepted(db,r){return db.putRound(r);}
 function packet(r,type){
  return Object.freeze({version:VERSION,from:actor,to:peer,type,...describe(r.id,r.kind,r.batch,r.coordinator)});
 }
 function parse(p){
  if(!p||p.from!==peer||p.to!==actor)throw Error('unexpected-peer');
  if(p.version!==VERSION||!validId(p.id)||!validId(p.batch)||!kinds.has(p.kind)||!types.has(p.type)||!peers.has(p.coordinator))throw Error('invalid-packet');
  if(['offer','commit','done','abort'].includes(p.type)!==(p.from===p.coordinator))throw Error('invalid-role');
  return p;
 }
 function stagingGate(db,id){
  if(db.activeRound(id))throw Error('round-already-active');
 }
 function assertNoOverlap(db,r){
  if(r.kind==='undo'){
   const applied=db.lastAppliedRound();
   if(!applied||applied.kind!=='sync'||applied.batch!==r.batch||applied.stage!=='complete')throw Error('no-reversible-exchange');
  }else if(db.usedBatch(r.batch,r.id))throw Error('batch-already-applied');
 }
 function start(id,kind,batch){
  if(!validId(id)||!validId(batch)||!kinds.has(kind))throw Error('invalid-round');
  return tx(db=>{
   const proposal=describe(id,kind,batch,actor),old=read(db,id);
   if(old){if(!same(old,proposal))throw Error('round-id-collision');return recover(old);}
   stagingGate(db,id);assertNoOverlap(db,proposal);
   const r={...proposal,stage:'offered',peerReady:false};
   accepted(db,r);return packet(r,'offer');
  });
 }
 function prepare(id,approvedPlan){
  return tx(db=>{
   const r=need(db,id);
   if(r.stage==='prepared')return recover(r);
   if(r.stage!=='offered'||r.rejected)throw Error('cannot-prepare');
   stagingGate(db,id);assertNoOverlap(db,r);
   archive.prepare(db,r,approvedPlan); // Must validate approved revision, then durably reserve inputs.
   r.stage='prepared';accepted(db,r);return recover(r);
  });
 }
 function commit(id){
  return tx(db=>{
   const r=need(db,id);
   if(r.coordinator!==actor)throw Error('not-coordinator');
   if(['committed','complete'].includes(r.stage))return recover(r);
   if(r.stage!=='prepared'||!r.peerReady||r.rejected)throw Error('not-ready');
   archive.apply(db,r); // Same atomic transaction as decision & receipt; must revalidate reservation.
   r.stage='committed';accepted(db,r);return packet(r,'commit');
  });
 }
 function abortIn(db,r){
  if(r.stage==='aborted')return recover(r);
  if(['committed','complete'].includes(r.stage))throw Error('decision-already-committed');
  archive.release(db,r);
  r.stage='aborted';accepted(db,r);
  return packet(r,r.coordinator===actor?'abort':'abort-ack');
 }
 function abort(id){
  return tx(db=>{
   const r=need(db,id);
   if(['committed','complete'].includes(r.stage))throw Error('decision-already-committed');
   if(r.coordinator===actor)return abortIn(db,r);
   // Participant may ask to abort, but cannot undo its ready promise: if a
   // commit is already on the wire, the durable reservation must still exist.
   if(r.stage==='aborted')return packet(r,'abort-ack');
   r.rejected=true;accepted(db,r);return packet(r,'reject');
  });
 }
 function recover(r){
  if(r.coordinator===actor){
   if(r.stage==='complete')return packet(r,'done');
   if(r.stage==='committed')return packet(r,'commit');
   if(r.stage==='aborted')return r.abortAck?null:packet(r,'abort');
   return packet(r,'offer');
  }
  if(r.stage==='aborted')return packet(r,'abort-ack');
  if(['committed','complete'].includes(r.stage))return packet(r,'ack');
  if(r.rejected)return packet(r,'reject');
  if(r.stage==='prepared')return packet(r,'ready');
  return null;
 }
 function resume(id){return tx(db=>recover(need(db,id)));}
 function accept(raw){
  const p=parse(raw);
  return tx(db=>{
   let r=read(db,p.id);
   if(r&&!same(r,p))throw Error('round-id-collision');
   if(p.type==='offer'){
    if(r)return recover(r);
    stagingGate(db,p.id);
    // Receiving an offer neither approves nor touches ledger rows.
    r={...describe(p.id,p.kind,p.batch,p.coordinator),stage:'offered',peerReady:false};
    accepted(db,r);return null;
   }
   if(!r){
    // The coordinator may have canceled the request before an offer arrived.
    if(p.type==='abort'){
     r={...describe(p.id,p.kind,p.batch,p.coordinator),stage:'aborted'};
     accepted(db,r);return packet(r,'abort-ack');
    }
    throw Error('unknown-round');
   }
   switch(p.type){
    case 'ready':
     if(['committed','complete','aborted'].includes(r.stage))return recover(r);
     if(r.rejected)return abortIn(db,r);
     r.peerReady=true;accepted(db,r);return null;
    case 'commit':
     if(['committed','complete'].includes(r.stage))return packet(r,'ack');
     if(r.stage!=='prepared')throw Error('commit-without-prepare');
     archive.apply(db,r);
     r.stage='committed';accepted(db,r);return packet(r,'ack');
    case 'ack':
     if(r.stage==='complete')return packet(r,'done');
     if(r.stage!=='committed')throw Error('ack-without-commit');
     r.stage='complete';accepted(db,r);return packet(r,'done');
    case 'done':
     if(r.stage==='complete')return null;
     if(r.stage!=='committed')throw Error('done-without-commit');
     r.stage='complete';accepted(db,r);return null;
    case 'reject':
     if(['committed','complete','aborted'].includes(r.stage))return recover(r);
     return abortIn(db,r);
    case 'abort':
     return abortIn(db,r);
    case 'abort-ack':
     if(r.stage!=='aborted')throw Error('ack-without-abort');
     r.abortAck=true;accepted(db,r);return null;
    default:
     throw Error('invalid-packet');
   }
  });
 }
 function status(id){
  return tx(db=>{
   const r=need(db,id);
   if(r.stage==='prepared')return r.coordinator===actor&&r.peerReady?'ready-to-commit':'prepared';
   if(r.stage==='offered')return 'awaiting-local-review';
   if(r.stage==='committed')return r.coordinator===actor?'commit-pending':'saved-awaiting-confirmation';
   return r.stage;
  });
 }
 return Object.freeze({start,prepare,commit,abort,accept,resume,status});
}
