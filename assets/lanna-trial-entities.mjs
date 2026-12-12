/** Pure Lanna App Test planning for bank accounts and holdings; no writes or network. */
export const SCHEMA='lanna-archive-entities/1';
const BANK=/^bank-[a-z0-9-]{1,120}$/;
const HOLDING=/^pat-[a-z0-9-]{1,120}$/;
const CURRENCIES=/^[A-Z]{3}$/;
const TYPES=new Set(['pensione','vita','libretto','pac','investimenti','altro']);
const BAD_KEYS=new Set(['__proto__','constructor','prototype']);
const object=o=>!!o&&typeof o==='object'&&!Array.isArray(o)&&[null,Object.prototype].includes(Object.getPrototypeOf(o));
const text=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\x00-\x1f\x7f]/.test(s);
const int=v=>Number.isSafeInteger(v)&&Math.abs(v)<=1e13;
const keyName=s=>s.normalize('NFKC').trim().replace(/\s+/gu,' ').toLowerCase();
function validDate(s){
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;
 const d=new Date(s+'T12:00:00Z');
 return Number.isFinite(+d)&&d.toISOString().slice(0,10)===s;
}
function checkedToday(today){if(!validDate(today))throw Error('invalid-cutoff');return today;}
function keyObject(o,bound,keyOK,valueOK,error){
 if(!object(o)||Object.keys(o).length>bound)throw Error(error);
 const out=[];
 for(const [k,v] of Object.entries(o)){if(BAD_KEYS.has(k)||!keyOK(k)||!valueOK(v))throw Error(error);out.push([k,v]);}
 return Object.fromEntries(out);
}
function colors(raw){return keyObject(raw,2,k=>k==='background'||k==='text',v=>typeof v==='string'&&/^#[a-f\d]{6}$/i.test(v),'invalid-capsule-colors');}
function amountDate(b,today){
 if(!object(b)||!validDate(b.date)||b.date>today||!int(b.cents))throw Error('invalid-balance');
 return {date:b.date,cents:b.cents};
}
const countKey=k=>/^-?(?:0|[1-9]\d{0,13})$/.test(k)&&String(Number(k))===k&&int(Number(k));
export function projectGeneralBalance(raw,today){
 if(raw==null)return null;
 const balance=amountDate(raw,today);
 if(raw.snapshot!==undefined)balance.snapshot=keyObject(raw.snapshot,50000,countKey,v=>Number.isSafeInteger(v)&&v>0&&v<=100000,'invalid-balance-snapshot');
 return balance;
}
export function planGeneralBalance(local,remote,today){
 const a=projectGeneralBalance(local,today),b=projectGeneralBalance(remote,today);
 if(remote!=null&&!same(remote,b))throw Error('unexpected-balance-field');
 if(!b||a&&b.date<a.date||same(a,b))return {balance:a,changed:false,conflict:false};
 if(a&&b.date===a.date)return {balance:a,changed:false,conflict:true};
 return {balance:b,changed:true,conflict:false};
}

function bank(id,today){
 if(!object(id)||typeof id.id!=='string'||!BANK.test(id.id)||!text(id.name,80)||!id.name.trim()||!Number.isSafeInteger(id.budgetMonthly)||id.budgetMonthly<0)throw Error('invalid-bank');
 const out={id:id.id,name:id.name,budgetMonthly:id.budgetMonthly,budgetCategories:keyObject(id.budgetCategories,2000,k=>text(k,100)&&k.trim(),v=>Number.isSafeInteger(v)&&v>=0,'invalid-budget-categories')};
 if(id.brand!==undefined){if(!text(id.brand,80))throw Error('invalid-bank-brand');out.brand=id.brand;}
 if(id.capsuleColors!==undefined)out.capsuleColors=colors(id.capsuleColors);
 if(id.currency!==undefined){if(typeof id.currency!=='string'||!CURRENCIES.test(id.currency))throw Error('invalid-bank-currency');out.currency=id.currency;}
 if(id.balanceC!==undefined){
  out.balanceC=amountDate(id.balanceC,today);
  if(id.balanceC.snapshot!==undefined)out.balanceC.snapshot=keyObject(id.balanceC.snapshot,50000,countKey,v=>Number.isSafeInteger(v)&&v>0&&v<=100000,'invalid-balance-snapshot');
 }
 return out;
}
const pointKey=h=>h.date||String(h.year);
function holding(p,today){
 if(!object(p)||typeof p.id!=='string'||!HOLDING.test(p.id)||!TYPES.has(p.type)||!text(p.name,80)||!p.name.trim()||(typeof p.description!=='string'||p.description.length>300||/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(p.description))||!Array.isArray(p.history)||p.history.length>100000)throw Error('invalid-holding');
 const balance=amountDate(p.balance,today), seen=new Set(),y=Number(balance.date.slice(0,4));
 const history=p.history.map(h=>{
  if(!object(h)||!Number.isInteger(h.year)||h.year<1900||h.year>y||!int(h.cents)||seen.has(pointKey(h))||
    (h.date!==undefined&&(!validDate(h.date)||h.date>=balance.date||Number(h.date.slice(0,4))!==h.year))||
    (h.date===undefined&&h.year===y))throw Error('invalid-holding-history');
  seen.add(pointKey(h));return {year:h.year,...(h.date!==undefined?{date:h.date}:{}),cents:h.cents};
 });
 const out={id:p.id,type:p.type,name:p.name,description:p.description,balance,history};
 if(p.capsuleColors!==undefined)out.capsuleColors=colors(p.capsuleColors);
 if(p.currency!==undefined){if(typeof p.currency!=='string'||!CURRENCIES.test(p.currency))throw Error('invalid-holding-currency');out.currency=p.currency;}
 return out;
}
const canonical=x=>Array.isArray(x)?x.map(canonical):object(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>a===b||JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const ownCurrency=x=>x.currency||'EUR';
function rows(data,field,validate,today){
 const a=data[field]??[];
 if(!Array.isArray(a)||a.length>500)throw Error('invalid-entity-list');
 const used=new Set();
 return a.map(x=>{const out=validate(x,today);if(used.has(out.id))throw Error('duplicate-entity-id');used.add(out.id);return out;});
}
export function projectEntities(state,{today}){
 checkedToday(today);
 if(!object(state))throw Error('invalid-archive');
 return {schema:SCHEMA,banksC:rows(state,'banksC',bank,today),patrimonioF6:rows(state,'patrimonioF6',holding,today)};
}
function readLocal(list,validate,today){
 const checked=rows({entries:list},'entries',validate,today);
 return new Map(checked.map((x,i)=>[x.id,{raw:list[i],checked:x}]));
}
const bName=x=>keyName(x.name),pName=x=>x.type+'|'+keyName(x.name);
function names(list,key){
 const out=new Map();for(const x of list.values()){const id=x.checked.id,k=key(x.checked);out.set(k,(out.get(k)||[]).concat(id));}return out;
}
function align(source,local,explicit,key){
 if(!(explicit instanceof Map))throw Error('invalid-entity-mapping');
 const discovered=names(local,key),sourceNames=new Map(),claimed=new Set();
 for(const x of source){const k=key(x);sourceNames.set(k,(sourceNames.get(k)||0)+1);}
 const ids=new Map(),matches=[],conflicts=[];let additions=0;
 for(const x of source){
  const k=key(x);
  const forced=explicit.has(x.id);
  const targetId=forced?explicit.get(x.id):local.has(x.id)?x.id:null;
  if(forced&&(!local.has(targetId)||(local.has(x.id)&&targetId!==x.id)))throw Error('invalid-entity-mapping');
  if(targetId!==null){
   const candidate=local.get(targetId);
   if(claimed.has(targetId))throw Error('non-injective-entity-mapping');
   claimed.add(targetId);
   if(!forced&&key(candidate.checked)!==k){conflicts.push({sourceId:x.id,targetId,reason:'identity-review'});continue;}
   ids.set(x.id,targetId);matches.push({x,targetId,existing:candidate});continue;
  }
  if(discovered.has(k)||sourceNames.get(k)>1){conflicts.push({sourceId:x.id,reason:'possible-duplicate',localIds:discovered.get(k)||[]});continue;}
  if(additions+local.size>=500){conflicts.push({sourceId:x.id,reason:'entity-limit'});continue;}
  additions++;ids.set(x.id,x.id);matches.push({x,targetId:x.id,existing:null});
 }
 return {ids,matches,conflicts};
}
function rootResult(before,matches,fn){
 const after=[...before];const look=new Map(after.map((v,i)=>[v.id,i]));
 for(const m of matches){
  const n=fn(m);if(!m.existing)after.push(n);else if(n!==m.existing.raw)after[look.get(m.targetId)]=n;
 }
 return after;
}
export function planEntityUnion({local,remote,today,bankMap=new Map(),holdingMap=new Map(),approveAnchor}){
 checkedToday(today);
 if(!object(remote)||remote.schema!==SCHEMA||!Array.isArray(remote.banksC)||!Array.isArray(remote.patrimonioF6)||!object(local))throw Error('invalid-entity-wire');
 const bIn=rows(remote,'banksC',bank,today),pIn=rows(remote,'patrimonioF6',holding,today);
 // Validate strict wire projection: don't accept hidden or extraneous fields.
 if(!same(remote,{schema:SCHEMA,banksC:bIn,patrimonioF6:pIn}))throw Error('unexpected-entity-wire-field');
 const bBefore=local.banksC??[],hBefore=local.patrimonioF6??[];
 const b=align(bIn,readLocal(bBefore,bank,today),bankMap,bName);
 const h=align(pIn,readLocal(hBefore,holding,today),holdingMap,pName);
 const conflicts=[...b.conflicts.map(c=>({entity:'bank',...c})),...h.conflicts.map(c=>({entity:'holding',...c}))],anchorCandidates=[];
 const banksC=rootResult(bBefore,b.matches,({x,targetId,existing})=>{
  const c=reason=>conflicts.push({entity:'bank',sourceId:x.id,targetId,reason});
  const old=existing?.checked,base=existing?.raw;
  const {balanceC:anchor,...without}=x;
  if(old&&ownCurrency(old)!==ownCurrency(x)){b.ids.delete(x.id);c('currency-review');return base;}
  if(old&&(!same(old.budgetMonthly,x.budgetMonthly)||!same(old.budgetCategories,x.budgetCategories)||!same(old.capsuleColors,x.capsuleColors)||!same(old.brand,x.brand)))c('bank-metadata-review');
  if(!anchor||same(old?.balanceC,anchor))return base??without;
  if(old?.balanceC){
   if(anchor.date<old.balanceC.date)return base;
   if(anchor.date===old.balanceC.date){c('same-date-balance-conflict');return base;}
  }
  const candidate={sourceId:x.id,targetId,balanceC:anchor,previous:old?.balanceC??null,currency:ownCurrency(x)};
  anchorCandidates.push(structuredClone(candidate));
  // Receiver adapter evaluates this only for the final accepted combined cash rows.
  if(approveAnchor?.(structuredClone(candidate))!==true){c('cash-scope-review');return base??without;}
  return {...(base??without),balanceC:anchor};
 });
 const patrimonioF6=rootResult(hBefore,h.matches,({x,targetId,existing})=>{
  if(!existing)return x;
  const local=existing.checked,base=existing.raw;
  const c=(reason,point)=>conflicts.push({entity:'holding',sourceId:x.id,targetId,reason,...(point?{point}:{})});
  if(ownCurrency(local)!==ownCurrency(x)){h.ids.delete(x.id);c('currency-review');return base;}
  if(local.type!==x.type||local.description!==x.description||!same(local.capsuleColors,x.capsuleColors)){c('holding-metadata-review');return base;}
  if(!same(local.balance,x.balance)){c('holding-balance-conflict');return base;}
  const index=new Map(local.history.map(p=>[pointKey(p),p]));
  const additions=[],years=new Map();
  for(const q of [...local.history,...x.history]){
   const y=years.get(q.year)||{annual:false,dated:false};if(q.date)y.dated=true;else y.annual=true;years.set(q.year,y);
  }
  for(const p of x.history){
   const k=pointKey(p),prior=index.get(k);
   if(prior){if(prior.cents!==p.cents)c('holding-history-conflict',k);continue;}
   const y=years.get(p.year),overlap=p.date?y.annual:y.dated;
   if(overlap){c('holding-history-overlap',k);continue;}
   if(index.size>=100000){c('holding-history-limit',k);continue;}
   index.set(k,p);additions.push(p);
  }
  return additions.length?{...base,history:[...base.history,...additions]}:base;
 });
 return {banksC,patrimonioF6,bankIds:b.ids,holdingIds:h.ids,anchorCandidates,conflicts,changed:banksC.length!==bBefore.length||patrimonioF6.length!==hBefore.length||banksC.some((x,i)=>x!==bBefore[i])||patrimonioF6.some((x,i)=>x!==hBefore[i])};
}
