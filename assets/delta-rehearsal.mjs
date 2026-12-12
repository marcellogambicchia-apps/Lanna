import {blank,edit,exchange,missing,read,resolve} from './lanna-sync-delta-engine.mjs';

export const PROTOCOL='lanna-sync-delta-test/1';
export const MAX_PACKET_BYTES=16*1024;
const MAX_COUNTER=24, DEADLINE=20_000;
const roles=new Set(['offer','answer']);
const bank={name:'Banca demo'}, bankChanged={name:'Banca demo aggiornata'};
const category={name:'Categoria demo'}, categoryChanged={name:'Categoria demo aggiornata'};
const movement=(title,cents)=>({title,cents,bankId:'fixture-bank',categoryId:'fixture-category'});
const common=movement('Spesa comune demo',456), updated=movement('Spesa comune demo',579);
const first=movement('Spesa demo del primo dispositivo',1234), second=movement('Spesa demo del secondo dispositivo',1599);
const fixtures={
 'bank:fixture-bank':[bank,bankChanged],
 'category:fixture-category':[category,categoryChanged],
 'movement:fixture-common':[common,updated,null],
 'movement:fixture-offer':[first],
 'movement:fixture-answer':[second]
};
const idOf=o=>o.author+':'+o.counter;
const encoder=new TextEncoder();
const fields=(o,keys)=>!!o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===keys.split(',').sort().join(',');
const equalVal=(a,b)=>a===null||b===null?a===b:fields(a,Object.keys(b).join(','))&&Object.entries(b).every(([k,v])=>a[k]===v);
const validOperation=(o,from)=>{
 if(!fields(o,'author,counter,kind,record,clock,value')||o.author!==from||
 !Number.isInteger(o.counter)||o.counter<1||o.counter>MAX_COUNTER||
 !Object.hasOwn(fixtures,o.kind+':'+o.record)||!fixtures[o.kind+':'+o.record].some(v=>equalVal(o.value,v)))return false;
 if(o.record==='fixture-'+(from==='offer'?'answer':'offer'))return false;
 return !!o.clock&&typeof o.clock==='object'&&!Array.isArray(o.clock)&&Object.keys(o.clock).every(k=>
  ['seed','offer','answer'].includes(k)&&Number.isInteger(o.clock[k])&&o.clock[k]>0&&o.clock[k]<=(k==='seed'?3:MAX_COUNTER))&&o.clock.seed===3&&o.clock[from]===o.counter;
};
function init(role){
 let x=blank('seed');
 x=edit(x,'bank','fixture-bank',bank);x=edit(x,'category','fixture-category',category);x=edit(x,'movement','fixture-common',common);
 const replica=exchange(blank(role),x.log);
 return edit(replica,'movement','fixture-'+role,role==='offer'?first:second);
}
const statusCopy={idle:'Dati fittizi pronti.', awaiting:'Scambio in corso…', expired:'Scambio scaduto. Puoi riprovare.', error:'Scambio interrotto. Nessun dato reale è stato modificato.', closed:'Prova chiusa.'};
export function createRehearsal({role,send,onChange=()=>{},now=Date.now,newRound=()=>globalThis.crypto.randomUUID()}){
 if(!roles.has(role)||typeof send!=='function')throw Error('invalid rehearsal transport');
 const other=role==='offer'?'answer':'offer';
 let replica=init(role),out=null,invited=new Map(),status='idle',counts=null,closed=false;
 const peerSeen=()=>replica.log.filter(o=>o.author===other).map(idOf);
 const missingOwn=seen=>missing(replica,{log:replica.log.filter(o=>seen.includes(idOf(o)))}).filter(o=>o.author===role);
 const state=()=>({rows:read(replica),status,pending:!!out,counts:counts&&{...counts}});
 const update=()=>onChange(state());
 const emit=(kind,id,extra={})=>send({protocol:PROTOCOL,kind,id,from:role,...extra});
 const exp=()=>now()+DEADLINE;
 function request(){
  if(closed)return false;
  prune();if(out)return false;
  const id=newRound();out={id,phase:'awaiting-delta',until:exp()};status='awaiting';counts=null;update();
  try{emit('hello',id,{seen:peerSeen()});return true;}catch{out=null;status='error';update();return false;}
 }
 function merge(ops){
  if(!Array.isArray(ops)||ops.length>MAX_COUNTER||!ops.every(o=>validOperation(o,other)))throw Error('invalid fixtures');
  const existing=new Set(replica.log.filter(o=>o.author===other).map(o=>o.counter));
  for(const o of ops){
   if(o.clock[role]>(replica.log.reduce((n,x)=>x.author===role?Math.max(n,x.counter):n,0)))throw Error('unseen local revision');
  }
  const combined=new Set([...existing,...ops.map(o=>o.counter)]);
  if([...combined].some(n=>n>1&&!combined.has(n-1)))throw Error('missing fixture revision');
  const staged=exchange(replica,ops);
  const added=staged.log.length-replica.log.length;replica=staged;return added;
 }
 function prune(){
  const at=now();
  for(const [id,p] of invited)if(at>p.until)invited.delete(id);
  if(out&&at>out.until){out=null;status='expired';update();}
 }
 function receive(p){
  if(closed||!p||p.protocol!==PROTOCOL||p.from!==other||typeof p.id!=='string'||!/^[a-z0-9-]{6,80}$/i.test(p.id))return false;
  let length;try{length=encoder.encode(JSON.stringify(p)).byteLength;}catch{return false;}
  if(length>MAX_PACKET_BYTES)return false;
  const core='protocol,kind,id,from';
  const seenOK=seen=>Array.isArray(seen)&&seen.length<=MAX_COUNTER&&seen.every(x=>typeof x==='string'&&new RegExp('^'+role+':[1-9][0-9]?$').test(x)&&Number(x.split(':')[1])<=MAX_COUNTER)&&new Set(seen).size===seen.length;
  prune();
  try{
   if(p.kind==='hello'){
    if(!fields(p,core+',seen')||!seenOK(p.seen)||invited.has(p.id)||invited.size>=4)return false;
    const ops=missingOwn(p.seen);invited.set(p.id,{phase:'awaiting-return',sent:ops.length,until:exp()});
    emit('delta',p.id,{ops,seen:peerSeen()});return true;
   }
   if(p.kind==='delta'){
    if(!fields(p,core+',seen,ops')||!seenOK(p.seen)||out?.id!==p.id||out.phase!=='awaiting-delta')return false;
    const inbound=merge(p.ops),ops=missingOwn(p.seen);out={id:p.id,phase:'awaiting-ack',until:out.until,counts:{inbound,outbound:ops.length}};
    emit('return',p.id,{ops});return true;
   }
   if(p.kind==='return'){
    const invitation=invited.get(p.id);
    if(!fields(p,core+',ops')||!invitation)return false;
    const inbound=merge(p.ops);
    invited.delete(p.id);if(!out){status='complete';counts={inbound,outbound:invitation.sent};}update();
    emit('ack',p.id);return true;
   }
   if(p.kind==='ack'){
    if(!fields(p,core)||out?.id!==p.id||out.phase!=='awaiting-ack')return false;
    status='complete';counts=out.counts;out=null;update();return true;
   }
  }catch{if(out?.id===p.id)out=null;invited.delete(p.id);status='error';update();return false;}
  return false;
 }
 function cap(){
  if(replica.log.filter(o=>o.author===role).length>=MAX_COUNTER)throw Error('fixture budget used');
 }
 function change(action){
  if(closed||out)return false;cap();
  if(action==='edit'||action==='delete')replica=edit(replica,'movement','fixture-common',action==='edit'?updated:null);
  else if(action==='bank')replica=edit(replica,'bank','fixture-bank',bankChanged);
  else if(action==='category')replica=edit(replica,'category','fixture-category',categoryChanged);
  else return false;
  status='edited';counts=null;update();return true;
 }
 function choose(key,version){
  if(closed||out)return false;cap();
  const [kind,record]=key.split(':');replica=resolve(replica,kind,record,version);
  status='edited';counts=null;update();return true;
 }
 function close(){closed=true;out=null;invited.clear();replica=blank(role);status='closed';counts=null;update();}
 return Object.freeze({state,request,receive,change,choose,close,tick:prune});
}

export function mount(host,{role,send}){
 const doc=host.ownerDocument;
 const el=(tag,text,klass)=>{const n=doc.createElement(tag);if(text)n.textContent=text;if(klass)n.className=klass;return n;};
 const root=el('section','','lds-delta');
 const title=el('h3','Prova sincronizzazione bidirezionale');
 const desc=el('p','Solo archivi fittizi. Nessun movimento reale viene letto o modificato.');
 const controls=el('div','','lds-actions');
 const output=el('div');const progress=el('p','','lds-feedback');progress.setAttribute('role','status');
 const info=el('p');info.setAttribute('role','status');
 const button=(name,action,primary=false)=>{const b=el('button',name,'mini-btn');b.type='button';b.onclick=action;if(primary)b.setAttribute('data-lds-primary','');return b;};
 const euro=n=>new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(n/100);
 const renderValue=o=>o.value===null?'Cancellazione':o.value.title?o.value.title+' · '+euro(o.value.cents):o.value.name;
 const mutate=(action)=>{try{h.change(action);info.textContent='';}catch{info.textContent='Non si può modificare questa voce durante un conflitto o dopo il limite della prova.';}};
 let timer=0;
 function render({rows,status,counts,pending}){
  progress.textContent=counts?`Inviate: ${counts.outbound}. Ricevute: ${counts.inbound}.`:
   status==='edited'?'Modifica fittizia in attesa di sincronizzazione.':statusCopy[status]||'';
  const conflicts=rows.reduce((n,x)=>n+(x.status==='conflict'),0);
  hSync.disabled=pending;
  hEdit.disabled=pending||conflicts>0;hDelete.disabled=pending||conflicts>0;
  hBank.disabled=pending;hCategory.disabled=pending;
  output.replaceChildren();
  if(conflicts)output.append(el('p','Conflitto: scegli quale versione mantenere. La scelta verrà inviata alla prossima sincronizzazione.'));
  const ul=el('ul');
  for(const row of rows){
   const li=el('li');
   if(row.status==='conflict'){
    li.append(el('strong',row.key.startsWith('movement:')?'Movimento fittizio in conflitto':'Voce fittizia in conflitto'));
    for(const v of row.versions){
     const label=renderValue(v)+(v.author===role?' (questo dispositivo)':' (altro dispositivo)');
     const choice=button('Mantieni: '+label,()=>{try{h.choose(row.key,idOf(v));info.textContent='';}catch{info.textContent='Impossibile risolvere la voce. Puoi riprovare.';}});
     choice.disabled=pending;li.append(choice);
    }
   }else li.textContent=row.status==='deleted'?'Movimento fittizio cancellato':renderValue(row.version);
   ul.append(li);
  }
  output.append(ul);
 }
 const hSync=button('Scambia differenze fittizie',()=>{info.textContent='';h.request();clearTimeout(timer);timer=setTimeout(()=>h.tick(),DEADLINE+100);},true);
 const hEdit=button('Modifica spesa demo',()=>mutate('edit'));
 const hDelete=button('Elimina spesa demo',()=>mutate('delete'));
 const hBank=button('Modifica banca demo',()=>mutate('bank'));
 const hCategory=button('Modifica categoria demo',()=>mutate('category'));
 controls.append(hSync,hEdit,hDelete,hBank,hCategory);
 const h=createRehearsal({role,send,onChange:render});
 root.append(title,desc,controls,progress,info,output);
 host.append(root);render(h.state());
 return Object.freeze({receive:h.receive,close:()=>{clearTimeout(timer);h.close();root.remove();}});
}
