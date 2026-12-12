/** Pure comparison for local bill and payroll metadata. Does not read files,
 * transfer data, copy source attachments, or apply a merge to either device. */
const SCHEMA='lanna-document-metadata/1';
const invalid=()=>{throw Error('Invalid document metadata');};
const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[Object.prototype,null].includes(Object.getPrototypeOf(x));
function safe(item,depth=0){
 if(depth>20)invalid();
 if(typeof item==='string'){if(item.length>150000||/^(?:data\s*:|blob\s*:|JVBERi0|iVBORw0KGgo|\/9j\/)/i.test(item.trim()))invalid();return item;}
 if(item===null||typeof item==='boolean'||Number.isFinite(item))return item;
 if(Array.isArray(item)){if(item.length>30000)invalid();return item.map(v=>safe(v,depth+1));}
 if(!object(item)||Object.keys(item).length>2000)invalid();
 return Object.fromEntries(Object.entries(item).map(([k,v])=>{
  if(['__proto__','prototype','constructor'].includes(k)||k.length>150||/^(?:attachment(?:s|data|bytes)?|scan(?:s|data|bytes)?|original(?:file|pdf|data|bytes)?|blob|bytes|base64|dataurl|filebytes|pdfbytes)$/i.test(k))invalid();return [k,safe(v,depth+1)];
 }));
}
function rows(incoming){if(!Array.isArray(incoming)||incoming.length>30000||incoming.some(v=>!object(v)))invalid();return incoming.map(v=>safe(v));}
export function projectDocuments({bills=[],payslips=[]}={}){
 return {schema:SCHEMA,bills:rows(bills),payslips:rows(payslips)};
}
const canonical=x=>Array.isArray(x)?x.map(canonical):object(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
function compareable(x){const {savedAt,...detail}=x;return JSON.stringify(canonical(detail));}
function idFor(domain,row){
 if(domain==='bills')return typeof row.signature==='string'&&row.signature.trim()?row.signature:null;
 const pay=Number(row.net);
 return typeof row.period==='string'&&row.period.trim()&&row.net!==null&&row.net!==''&&Number.isFinite(pay)&&Math.abs(pay)<=1e11?JSON.stringify([row.period,Math.round(pay*100)]):null;
}
function index(rowList,domain){
 const by=new Map();
 for(const x of rowList){const id=idFor(domain,x),list=by.get(id)||[];list.push(x);by.set(id,list);}
 return by;
}
function checked(p){
 if(!object(p)||Object.keys(p).length!==3||p.schema!==SCHEMA)invalid();
 return projectDocuments(p);
}
export function planDocumentUnion(localWire,remoteWire,{movementVerified}={}){
 const local=checked(localWire),remote=checked(remoteWire),added={bills:0,payslips:0},conflicts=[];
 for(const domain of ['bills','payslips']){
  const here=index(local[domain],domain),there=index(remote[domain],domain);
  for(const [id,incoming] of there){
   if(id===null){conflicts.push({domain,id,reason:'unknown-identity',count:incoming.length});continue;}
   const prior=here.get(id)||[];
   if(prior.length!==0&&prior.length!==1||incoming.length!==1){conflicts.push({domain,id,reason:'ambiguous-identity'});continue;}
   const [record]=incoming;
   if(prior.length){if(compareable(prior[0])!==compareable(record))conflicts.push({domain,id,reason:'different-details'});continue;}
   if(record.linkedMovement!=null&&movementVerified?.(structuredClone(record.linkedMovement))!==true){conflicts.push({domain,id,reason:'movement-link'});continue;}
   local[domain].push(record);added[domain]++;
  }
 }
 return {bills:local.bills,payslips:local.payslips,added,conflicts};
}
