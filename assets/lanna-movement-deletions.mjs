// A deletion only originates in the normal, confirmed single-movement UI.
const keys=['kind','date','cents','desc','category','bank'];
export const deletionFingerprint=row=>JSON.stringify(keys.map(k=>row[k]));
export function deletionPlan(entries,deletes){
 const rows=new Map();
 for(const row of entries){
  if(!row.wire)continue;
  const key=deletionFingerprint(row.wire);
  rows.set(key,rows.has(key)?null:row);
 }
 return [...new Set(deletes.map(deletionFingerprint))].flatMap(key=>{
  const hit=rows.get(key);
  return hit?[{wire:hit.wire,snapshot:JSON.stringify(hit.row)}]:[];
 });
}
export function priorDeletes(journal,active){
 const known=new Set(active.map(deletionFingerprint));
 return journal.filter(x=>x.local===true&&!known.has(deletionFingerprint(x.wire))).map(x=>x.wire);
}
