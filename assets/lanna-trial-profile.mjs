export const PROFILE_KEY='local-lanna-welcome-profile-v1';
export const PROFILE_SCHEMA='lanna-personal-profile/1';
const months=[31,29,31,30,31,30,31,31,30,31,30,31];
const profileKeys=['name','birthDay','birthMonth','residence'];
const residenceKeys=['name','country','lat','lng','from'];
const isObj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&[null,Object.prototype].includes(Object.getPrototypeOf(x));
const only=(x,keys)=>isObj(x)&&Object.keys(x).every(k=>keys.includes(k));
const invalid=()=>{throw new TypeError('Invalid Lanna portable profile');};
const cleanText=s=>s.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'');
const validDate=(s)=>{
 if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith('0000-')) return false;
 const d=new Date(s+'T00:00:00.000Z');
 return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===s;
};
function checked(raw,wire=false){
 if(wire?!only(raw,profileKeys):raw!=null&&!isObj(raw)) invalid();
 const x=raw??{};
 if((wire||x.name!==undefined)&&typeof x.name!=='string') invalid();
 const name=cleanText(x.name??'').replace(/\s+/gu,' ').trim();
 if(Array.from(name).length>48||(wire&&name!==x.name)) invalid();
 const d=x.birthDay??0,m=x.birthMonth??0;
 if(wire&&(x.birthDay!==d||x.birthMonth!==m)) invalid();
 if(!(d===0&&m===0)&&!(Number.isInteger(d)&&Number.isInteger(m)&&m>=1&&m<=12&&d>=1&&d<=months[m-1])) invalid();
 const value={name,birthDay:d,birthMonth:m};
 const r=x.residence;
 if(r!==undefined){
  if(!(wire?only(r,residenceKeys):isObj(r))||typeof r.name!=='string') invalid();
  const city=cleanText(r.name).trim();
  if(!city||city.length>100||(wire&&city!==r.name)||typeof r.country!=='string'||!/^[A-Z]{2}$/.test(r.country)||
     !Number.isFinite(r.lat)||Math.abs(r.lat)>90||!Number.isFinite(r.lng)||Math.abs(r.lng)>180||!validDate(r.from)) invalid();
  value.residence={name:city,country:r.country,lat:r.lat,lng:r.lng,from:r.from};
 }
 return value;
}
export function projectProfile(profile){
 return {schema:PROFILE_SCHEMA,profile:checked(profile)};
}
export function planProfileUnion({local,remote}){
 if(!only(remote,['schema','profile'])||remote.schema!==PROFILE_SCHEMA) invalid();
 const prior=checked(local),incoming=checked(remote.profile,true);
 const profile=structuredClone(prior), additions=[],conflicts=[];
 function merge(key,present,offered,equal,add){
  if(!offered)return;
  if(!present){add();additions.push(key);}
  else if(!equal)conflicts.push(key);
 }
 merge('name',prior.name,incoming.name,prior.name===incoming.name,()=>{profile.name=incoming.name;});
 merge('birthday',prior.birthDay,incoming.birthDay,prior.birthDay===incoming.birthDay&&prior.birthMonth===incoming.birthMonth,
      ()=>{profile.birthDay=incoming.birthDay;profile.birthMonth=incoming.birthMonth;});
 merge('residence',prior.residence,incoming.residence,residenceKeys.every(k=>prior.residence?.[k]===incoming.residence?.[k]),
      ()=>{profile.residence=structuredClone(incoming.residence);});
 // The original wire schema still sends only the current city. Preserve
 // established local history when filling in unrelated missing profile fields.
 if(prior.residence&&Array.isArray(local?.residenceHistory)){
  const history=new Map();
  for(const candidate of local.residenceHistory){
   try{
    const r=checked({residence:candidate}).residence;
    if(r&&r.from<prior.residence.from&&!history.has(r.from))history.set(r.from,r);
   }catch{}
  }
  if(history.size)profile.residenceHistory=[...history.values()].sort((a,b)=>a.from.localeCompare(b.from));
 }
 return {profile,changed:additions.length>0,additions,conflicts};
}
