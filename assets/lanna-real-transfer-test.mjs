export const trialProtocol='lanna-real-transfer-test/5';
export const trialLimit=12000;
export const chunkChars=2000;
const maxChars=4*1024*1024;
const fields=['kind','date','cents','desc','category','bank'];
const plain=(text,n)=>typeof text==='string'&&text.length<=n&&!/[\p{Cc}]/u.test(text);
const idOK=s=>typeof s==='string'&&/^[a-f0-9]{32}$/.test(s);
export function wireRows(rows){
 if(!Array.isArray(rows)||rows.length>trialLimit)throw Error('invalid-count');
 return rows.map(r=>{
  if(!r||Object.keys(r).length!==fields.length||fields.some(k=>!Object.hasOwn(r,k))||
    !['expense','income'].includes(r.kind)||typeof r.date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||
    !Number.isSafeInteger(r.cents)||r.cents<1||r.cents>1e13||!plain(r.desc,240)||!r.desc.trim()||
    !plain(r.category,80)||!r.category.trim()||!plain(r.bank,80))throw Error('invalid-movement');
  const d=Date.parse(r.date+'T00:00:00Z');
  if(!Number.isFinite(d)||new Date(d).toISOString().slice(0,10)!==r.date)throw Error('invalid-date');
  return Object.fromEntries(fields.map(k=>[k,r[k]]));
 });
}
export function attachRealTrial(host,{t,read,preview,save,show,accounts,connected,send,waitWrite,canReview,previewDeleted,saveDeleted,verifiedPeer,readOutgoing,writeOutgoing,undoReviewedTransfer}){
 let draft=null,incoming=null,out=null,collect=null,saving=false,sequence=0,choices={},completedEntities=null;
 const settled=new Set();
 const create=(tag,text,root=host)=>{const n=document.createElement(tag);if(text)n.textContent=text;root.append(n);return n;};
 const root=create('section');root.className='lds-next-card lds-real-trial';root.hidden=true;
 const limit=create('p',t('Prova parziale: non include tutte le impostazioni. Non è ancora possibile annullare lo scambio su entrambi i dispositivi.','Partial test: not all preferences are included. Undo on both devices is not available yet.'),root);limit.className='row-sub';
 const status=create('p','',root);status.setAttribute('role','status');
 let undoRecord=null,undoBusy=false;
 const button=(label,fn,at=root,style='')=>{const b=create('button',label,at);b.type='button';b.className='mini-btn '+style;b.onclick=fn;return b;};
 const actions=at=>{const row=create('div','',at);row.className='lds-review-actions';return row;};
 const panel=()=>{const el=create('section','',root);el.className='lds-review-box';return el;};
 function reviewList(at){
  let rows=[];
  const btn=button('',()=>{
   if(!list.hidden){setOpen(false);return;}
   if(rows.length){render(rows);setOpen(true);}
  },at,'lds-review-list');
  const list=create('ul','',at);list.id='lds-list-'+(root.querySelectorAll('ul').length);
  btn.setAttribute('aria-controls',list.id);
  function setOpen(open){list.hidden=!open;btn.setAttribute('aria-expanded',String(open));btn.textContent=open?t('Nascondi elenco ▴','Hide list ▴'):t('Mostra elenco ▾','Show list ▾');}
  function render(rows){
   const fragment=document.createDocumentFragment();
   for(const r of rows){
    const formatted=new Intl.NumberFormat(t('it-IT','en-IE'),{style:'currency',currency:'EUR'}).format(r.cents/100);
    create('li',[r.note,r.date,r.kind==='expense'?'−'+formatted:'+'+formatted,r.desc,r.bank].filter(Boolean).join(' · '),fragment);
   }
   list.replaceChildren(fragment);btn.disabled=!rows.length;
  }
  setOpen(false);
  return {close:()=>setOpen(false),set(next){
   rows=next;btn.disabled=!rows.length;
   if(!rows.length){list.replaceChildren();setOpen(false);}
   else if(!list.hidden)render(rows);
  }};
 }

 const undoButton=button(t('Annulla ultima sincronizzazione','Undo last sync'),async()=>{
  const peer=verifiedPeer?.(), current=undoRecord;
  if(!peer||current?.peer!==peer||undoBusy||saving||out||incoming)return;
  if(current.stage==='sent'&&!window.confirm(t('Annullare l’ultimo scambio di movimenti?','Undo the latest transfer?')))return;
  undoBusy=true;update();
  try{
   if(current.stage!=='undo')await writeOutgoing(old=>{
    if(old?.id!==current.id||old.peer!==peer||old.stage!=='sent')throw Error('wrong-transfer');
    return {...old,stage:'undo'};
   });
   await restoreUndo();
  }catch{message(t('Annullamento non confermato. Riprova.','Undo not confirmed. Retry.'));}
  finally{undoBusy=false;update();}
 },root,'lds-review-cancel');
 async function restoreUndo(){
  const peer=verifiedPeer?.();
  if(!peer||!readOutgoing)return;
  try{
   const next=await readOutgoing();
   if(peer!==verifiedPeer?.())return;
   undoRecord=next?.peer===peer?next:null;
   if(undoRecord?.stage==='undo'){
    message(t('Attendo la conferma dell’annullamento.','Waiting for undo confirmation.'));
    send({protocol:trialProtocol,kind:'undo-request',id:undoRecord.id});
   }else update();
  }catch{update();}
 }
 async function handleUndo(packet){
  const peer=verifiedPeer?.();if(!peer||undoBusy||saving||incoming||out)return;
  undoBusy=true;update();
  try{
   if(packet.kind==='undo-request'){
    let ok=false;
    try{ok=await undoReviewedTransfer(packet.id,peer)===true;}catch{}
    if(peer===verifiedPeer?.()){
     send({protocol:trialProtocol,kind:'undo-result',id:packet.id,ok});
     message(ok?t('Scambio annullato.','Transfer undone.'):t('Annullamento non eseguito: l’archivio è cambiato o lo scambio non corrisponde.','Undo refused: the archive changed or the exchange did not match.'));
    }
   }else if(packet.kind==='undo-result'&&typeof packet.ok==='boolean'){
    const current=await readOutgoing();
    if(current?.id!==packet.id||current.peer!==peer||current.stage!=='undo')return;
    await writeOutgoing(old=>{
     if(old?.id!==packet.id||old.peer!==peer||old.stage!=='undo')throw Error('wrong-transfer');
     return {...old,stage:packet.ok?'done':'sent'};
    });
    undoRecord=await readOutgoing();
    message(packet.ok?t('Scambio annullato su entrambi i dispositivi.','Transfer undone on both devices.'):t('Annullamento non eseguito: nessuna modifica applicata.','Undo was refused: no changes were applied.'));
   }
  }catch{}
  finally{undoBusy=false;update();}
 }
 const mapping=create('label',t('Conto per i movimenti non associati','Account for unmatched transactions'),root);
 const account=create('select','',mapping);account.className='form-input';
 account.append(new Option(t('Scegli il conto','Choose account'),''),new Option(t('Senza conto','No account'),'unassigned'));
 const category=create('label','',root),useFallback=create('input','',category);useFallback.type='checkbox';
 category.append(document.createTextNode(t(' Usa «Altro» per le categorie mancanti',' Use “Other” for missing categories')));
 const hint=create('p','',root);hint.className='row-sub';hint.setAttribute('role','status');
 const additions=create('p','',root);additions.className='row-sub';

 function needsReview(){
   if(incoming?.addPending&&incoming?.plan?.needsAccount&&!choices.account)return t('Scegli il conto oppure seleziona «Senza conto» per continuare.','Choose an account or select “No account” to continue.');
   if(incoming?.addPending&&incoming?.plan?.needsCategory&&!choices.fallbackCategory)return t('Per le categorie mancanti, seleziona «Usa Altro» prima di salvare.','For missing categories, select “Use Other” before saving.');
   return '';
 }
 function replan(){if(!incoming?.addPending||saving)return;choices={account:account.value,fallbackCategory:useFallback.checked};incoming.plan=preview(incoming.plan.original,choices,incoming.archive);message(t('Da aggiungere: ','Ready to add: ')+incoming.plan.adds.length+' · '+t('Già presenti: ','Already present: ')+incoming.plan.duplicates+' · '+t('Non associati: ','Unmapped: ')+incoming.plan.skipped);}
 account.onchange=useFallback.onchange=replan;
 function prepare(){const snapshot=read();return {rows:wireRows(snapshot.rows),deleted:wireRows(snapshot.deleted),omitted:snapshot.omitted,archive:snapshot.archive};}
 const outbound=button(t('Invia Movimenti','Send transactions'),()=>{
   if(!connected()||!canReview()||saving)return;
   try{draft=prepare();senderList.close();message('');}
   catch(e){draft=null;message(e?.message==='invalid-count'?t('Nessun movimento compatibile o archivio oltre il limite di prova.','No eligible transactions, or archive exceeds the test limit.'):t('Pacchetto non disponibile.','Transfer not available.'));}
 },root,'lds-send-movements');
 async function sendSnapshot(snapshot){
   if(!snapshot||!connected()||!canReview()||out)return;
   const body=JSON.stringify({rows:snapshot.rows,deleted:snapshot.deleted,archive:snapshot.archive});
   if(body.length>maxChars){message(t('Pacchetto troppo grande: non è stato inviato nulla.','Transfer too large: nothing was sent.'));return;}
   const id=crypto.randomUUID().replaceAll('-',''),token=sequence,total=Math.ceil(body.length/chunkChars);
   out={id,timer:setTimeout(()=>{if(out?.id!==id)return;out=null;message(t('Ricezione non confermata. Controlla l’altro dispositivo.','Receipt not confirmed. Check the other device.'));},120000)};
   message(t('Attendo la conferma sull’altro dispositivo.','Waiting for confirmation on the other device.'));
   try{
    const peer=verifiedPeer?.();
    if(peer){
     await writeOutgoing(old=>{
      if(old?.stage==='undo')throw Error('undo-pending');
      return {id,peer,stage:'sent'};
     });
     if(sequence!==token||peer!==verifiedPeer?.())return;
     await restoreUndo();
    }
    send({protocol:trialProtocol,kind:'begin',id,total,size:body.length,count:snapshot.rows.length});
    for(let n=0;n<total;n++){
      await waitWrite?.();
      if(sequence!==token||out?.id!==id||!connected())return;
      send({protocol:trialProtocol,kind:'chunk',id,n,data:body.slice(n*chunkChars,(n+1)*chunkChars)});
    }
   }catch{
    if(out?.id===id){clearTimeout(out.timer);out=null;message(t('Invio non riuscito.','Send failed.'));}
   }
 }
 const sender=panel();
 sender.classList.add('lds-send-review');
 create('h3',t('Movimenti da inviare','Transactions to send'),sender);
 const senderTotals=create('p','',sender);senderTotals.className='row-sub';
 const senderActions=actions(sender);
 const senderList=reviewList(sender);
 const confirm=button(t('Conferma invio','Confirm send'),()=>{
   const snapshot=draft;
   if(!snapshot)return;
   try{if(JSON.stringify(snapshot)!==JSON.stringify(prepare()))throw Error('stale');}
   catch{draft=null;message(t('L’archivio è cambiato dopo l’anteprima. Tocca Invia Movimenti per rivederla.','The archive changed after review. Tap Send transactions to review again.'));return;}
   draft=null;void sendSnapshot(snapshot);update();
 },senderActions,'lds-review-primary');
 button(t('Annulla','Cancel'),()=>{draft=null;message('');},senderActions,'lds-review-cancel');
 const incomingTitle=create('h3',t('Movimenti ricevuti','Received transactions'),root);
 let addedResult=null,deletedResult=0;
 function settle(){
   if(incoming.addPending||incoming.deletePending){update();return;}
   const {id}=incoming;incoming=null;
   settled.add(id);if(settled.size>64)settled.delete(settled.values().next().value);
   if(!addedResult&&!deletedResult){reply(id,false);message(t('Ricezione annullata.','Receipt cancelled.'));return;}
   const done=addedResult||{added:0,duplicates:0,skipped:0};
   renderYears(done.years);reply(id,true,{...done,deleted:deletedResult});
   completedEntities=done.entitySummary;
   message(t('Salvati: ','Saved: ')+done.added+' · '+t('Eliminati: ','Deleted: ')+deletedResult+' · '+t('Già presenti: ','Already present: ')+done.duplicates+' · '+t('Non associati: ','Unmapped: ')+done.skipped);
 }
 async function acceptIncoming(){
   if(!connected()||!canReview()||!incoming?.addPending||saving||needsReview())return;
   const {plan}=incoming,token=sequence;saving=true;update();
   let done=null;try{done=await save(plan,verifiedPeer?.()?{id:incoming.id,peer:verifiedPeer()}:null);}catch{}
   if(sequence!==token)return;
   saving=false;
   if(!done){message(t('Salvataggio non verificato. Controlla l’archivio prima di riprovare.','Save not verified. Check the archive before retrying.'));return;}
   addedResult=done;incoming.addPending=false;settle();
 }
 async function acceptDeletions(){
   if(!connected()||!canReview()||!incoming?.deletePending||saving)return;
   const token=sequence,expected=incoming.deletes;saving=true;update();
   let done=null;try{done=await saveDeleted(expected,verifiedPeer?.()?{id:incoming.id,peer:verifiedPeer()}:null);}catch{}
   if(sequence!==token)return;
   saving=false;
   if(!done){message(t('Eliminazioni non confermate: i movimenti potrebbero essere cambiati. Controlla l’archivio e avvia un nuovo invio.','Deletions not confirmed: transactions may have changed. Check the archive and send again.'));return;}
   deletedResult=done.deleted;incoming.deletePending=false;
   if(incoming.addPending)incoming.plan=preview(incoming.plan.original,choices,incoming.archive);
   settle();
 }
 function makeGroup(label,cancelLabel,style,accept,field){
   const el=panel(),bar=actions(el);
   const saveButton=button(label,accept,bar,style);
   const cancelButton=button(t('Annulla','Cancel'),()=>{
    if(saving||!incoming||!canReview()||!incoming[field])return;
    incoming[field]=false;settle();
   },bar,'lds-review-cancel');
   cancelButton.setAttribute('aria-label',cancelLabel);
   const count=create('p','',el);count.className='row-sub';
   return {el,count,list:reviewList(el),saveButton,cancelButton};
 }
 const addedGroup=makeGroup(t('Salva aggiunti','Save additions'),t('Annulla aggiunte','Cancel additions'),'lds-review-add',acceptIncoming,'addPending');
 const deletedGroup=makeGroup(t('Salva eliminati','Save deletions'),t('Annulla eliminazioni','Cancel deletions'),'lds-review-delete',acceptDeletions,'deletePending');
 const entityInfo=create('p','',root);entityInfo.className='row-sub';
 const receipt=create('section','',root);receipt.className='lds-year-receipt';receipt.hidden=true;
 function renderYears(years){
   receipt.replaceChildren();
   receipt.hidden=!years?.length;
   if(!years?.length)return;
   create('h3',t('Salvati per anno','Saved by year'),receipt);
   const label=s=>s.year+' · '+s.count+' '+(s.kind==='income'?t(s.count===1?'entrata':'entrate',s.count===1?'income transaction':'income transactions'):t(s.count===1?'uscita':'uscite',s.count===1?'expense':'expenses'));
   if(years.length>16){
     const control=create('label',t('Anno e tipo di movimento','Year and transaction type'),receipt);
     const select=create('select','',control);select.className='form-input';
     years.forEach((s,i)=>select.append(new Option(label(s),String(i))));
     const go=create('button',t('Vedi movimenti','View transactions'),receipt);go.type='button';go.className='mini-btn';go.onclick=()=>show?.(years[Number(select.value)]);
   }else{
    for(const scope of years){
      const b=create('button',label(scope),receipt);b.type='button';b.className='mini-btn';b.onclick=()=>show?.(scope);
    }
   }
 }
 function reply(id,ok,result){try{send({protocol:trialProtocol,kind:'result',id,ok,...(ok?{added:result.added,duplicates:result.duplicates,skipped:result.skipped,deleted:result.deleted||0}:{})});}catch{}}
 function message(value){status.textContent=value;update();}
 function update(){
   root.hidden=!connected();
   limit.textContent=verifiedPeer?.()?t('Scambio locale dei dati compatibili. Puoi annullare l’ultimo invio dopo aver ricollegato gli stessi dispositivi.','Local transfer of eligible data. You can undo the latest transfer after reconnecting the same devices.'):t('Prova parziale: non include tutte le impostazioni. Non è ancora possibile annullare lo scambio su entrambi i dispositivi.','Partial test: not all preferences are included. Undo on both devices is not available yet.');
   undoButton.hidden=!verifiedPeer?.()||!undoRecord||!['sent','undo'].includes(undoRecord.stage);
   undoButton.disabled=undoBusy||saving||!!out||!!incoming||!!draft;

   outbound.hidden=!!draft||!!incoming;outbound.disabled=!!draft||!!incoming||!!out||!!collect||saving;
   sender.hidden=!draft;confirm.disabled=!!out||saving;incomingTitle.hidden=!incoming;
   const addCount=incoming?.plan?.adds?.length||0,deleteCount=incoming?.deletes?.length||0;
   addedGroup.el.hidden=!incoming?.addPending;
   deletedGroup.el.hidden=!incoming||incoming.deletes.length>0&&!incoming.deletePending;
   addedGroup.count.textContent=addCount+t(addCount===1?' movimento da aggiungere':' movimenti da aggiungere',addCount===1?' transaction to add':' transactions to add');
   deletedGroup.count.textContent=deleteCount+t(deleteCount===1?' movimento da eliminare':' movimenti da eliminare',deleteCount===1?' transaction to delete':' transactions to delete');
   if(draft){
    senderTotals.textContent=draft.rows.length+t(draft.rows.length===1?' movimento da inviare':' movimenti da inviare',draft.rows.length===1?' transaction to send':' transactions to send')+' · '+draft.deleted.length+t(draft.deleted.length===1?' eliminazione da inviare':' eliminazioni da inviare',draft.deleted.length===1?' deletion to send':' deletions to send');
    senderList.set([...draft.rows,...draft.deleted.map(r=>({...r,note:t('Da eliminare','To delete')}))]);
   }
   if(incoming?.addPending)addedGroup.list.set(incoming.plan.adds.map(r=>r.wire));
   if(incoming)deletedGroup.list.set(incoming.deletes.map(x=>x.wire));
   deletedGroup.saveButton.disabled=deletedGroup.cancelButton.disabled=saving||!incoming?.deletePending;
   addedGroup.cancelButton.disabled=saving;

   mapping.hidden=!incoming?.addPending||!incoming?.plan?.needsAccount;category.hidden=!incoming?.addPending||!incoming?.plan?.needsCategory;
   const extra=needsReview();
   hint.textContent=extra;hint.hidden=!extra;
   const plan=incoming?.plan,bankNames=plan?.newAccounts?.map(([,name])=>name)||[],catNames=plan?.newCategories||[];
   const summary=(names,it,en)=>!names.length?'':t(it,en)+names.slice(0,8).join(', ')+(names.length>8?' +'+(names.length-8):'');
   additions.textContent=[summary(bankNames,'Conti da aggiungere: ','Accounts to add: '),summary(catNames,'Categorie da aggiungere: ','Categories to add: ')].filter(Boolean).join(' · ');
   additions.hidden=!additions.textContent;
   const entities=plan?.entitySummary||completedEntities;
   entityInfo.textContent=entities?(t('Conti nuovi: ','New accounts: ')+entities.newBanks+' · '+t('Saldi più recenti: ','Newer balances: ')+entities.balances+' · '+t('Investimenti nuovi: ','New investments: ')+entities.newHoldings+' · '+t('Documenti: ','Documents: ')+entities.newDocuments+' · '+t('Campi del profilo: ','Profile fields: ')+entities.profileFields+' · '+t('Dati da verificare: ','Items to review: ')+entities.conflicts):'';
   entityInfo.hidden=!entities;
   account.disabled=saving;useFallback.disabled=saving;addedGroup.saveButton.disabled=saving||!!extra||!incoming?.addPending;
 }
 function receive(packet){
   if(!connected()||packet?.protocol!==trialProtocol||!idOK(packet.id))return;
   const {id,kind}=packet;
   if(kind==='undo-request'||kind==='undo-result'){void handleUndo(packet);return;}
   if(kind==='result'){
     if(out?.id!==id||typeof packet.ok!=='boolean')return;
     if(packet.ok&&(!['added','duplicates','skipped','deleted'].every(k=>Number.isInteger(packet[k])&&packet[k]>=0)||packet.added+packet.duplicates+packet.skipped>trialLimit||packet.deleted>trialLimit))return;
     clearTimeout(out.timer);out=null;
     message(packet.ok?t('L’altro dispositivo ha confermato. Salvati: ','Other device confirmed. Saved: ') +packet.added+' · '+t('Eliminati: ','Deleted: ')+packet.deleted+' · '+t('Già presenti: ','Already present: ')+packet.duplicates+' · '+t('Non associati: ','Unmapped: ')+packet.skipped:t('Ricezione non confermata dall’altro dispositivo.','Receipt not confirmed by the other device.'));
     return;
   }
   if(kind==='begin'){
     if(incoming||draft||out||collect||saving||settled.has(id)||!canReview()||
       !Number.isInteger(packet.size)||packet.size<1||packet.size>maxChars||
       !Number.isInteger(packet.count)||packet.count<0||packet.count>trialLimit||
       packet.total!==Math.ceil(packet.size/chunkChars)){reply(id,false);return;}
     collect={id,total:packet.total,size:packet.size,count:packet.count,chunks:[],timer:setTimeout(()=>{
       if(collect?.id!==id)return;
       collect=null;reply(id,false);message(t('Ricezione incompleta. Nessun movimento salvato.','Incomplete transfer. No transactions saved.'));
     },80000)};
     message(t('Ricevo il pacchetto…','Receiving the transfer…'));return;
   }
   if(kind!=='chunk'||collect?.id!==id)return;
   const c=collect,n=c.chunks.length;
   if(packet.n!==n||typeof packet.data!=='string'||packet.data.length!==Math.min(chunkChars,c.size-n*chunkChars)){
     clearTimeout(c.timer);collect=null;reply(id,false);
     message(t('Pacchetto incompleto o non valido.','Incomplete or invalid transfer.'));return;
   }
   c.chunks.push(packet.data);
   if(c.chunks.length!==c.total)return;
   clearTimeout(c.timer);collect=null;
   try{
    const packet=JSON.parse(c.chunks.join(''));
    if(!packet?.archive||Object.keys(packet).length!==3)throw Error('invalid-package');
    const rows=wireRows(packet.rows),deleted=wireRows(packet.deleted);
    if(rows.length!==c.count)throw Error('wrong-count');
    choices={};completedEntities=null;account.replaceChildren(new Option(t('Scegli il conto','Choose account'),''),new Option(t('Senza conto','No account'),'unassigned'),...accounts().map(b=>new Option(b.name,b.id)));
    useFallback.checked=false;
    const plan=preview(rows,choices,packet.archive),deletes=previewDeleted(deleted);
    addedResult=null;deletedResult=0;addedGroup.list.close();deletedGroup.list.close();
    incoming={id,archive:packet.archive,plan,deletes,addPending:true,deletePending:!!deletes.length};
   }catch{reply(id,false);message(t('Pacchetto non valido. Nessun movimento salvato.','Invalid transfer. No transactions saved.'));return;}
   renderYears();message(t('Ricevuti: ','Received: ')+c.count+' · '+t('Da aggiungere: ','Ready to add: ')+incoming.plan.adds.length+t('. Non sono ancora salvati.','. They have not been saved.'));
 }
 function reset(){
   sequence++;if(out)clearTimeout(out.timer);if(collect)clearTimeout(collect.timer);collect=null;
   outgoingClear();renderYears();message('');
 }
 function outgoingClear(){out=null;incoming=null;draft=null;saving=false;completedEntities=null;addedResult=null;deletedResult=0;settled.clear();}
 update();
 return {receive,update,reset,restoreUndo};
}
