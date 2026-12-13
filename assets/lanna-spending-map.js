/* Location module for Lanna Web. No background location. Street tiles and public place search require separate explicit actions. */
(() => {
  'use strict';
  const cities = [
    ['Acerra',40.943,14.373],
    // Approximate town points: GeoNames 6543280 and 6538767 (CC BY 4.0), rounded.
    ['Castello di Cisterna',40.915,14.406],["Pomigliano d'Arco",40.908,14.386],
    ['Bari',41.126,16.869],['Bologna',44.494,11.343],
    ['Cagliari',39.223,9.122],['Catania',37.502,15.087],['Firenze',43.770,11.255],
    ['Genova',44.407,8.933],['Milano',45.464,9.190],['Napoli',40.852,14.268],
    ['Palermo',38.116,13.362],['Roma',41.903,12.496],['Torino',45.070,7.687],['Venezia',45.438,12.329]
  ];
  // Original schematic trace: low-detail country and island shapes, not a road map or legal boundaries.
  const outlines = [
    [[7.5,43.8],[7.1,44.1],[6.9,44.6],[7.0,45],[6.7,45.2],[7.1,45.5],[6.8,45.8],[7.8,45.9],[8.4,46.4],[9.2,46],[9.9,46.4],[10.5,46.5],[11.1,47.0],[12.2,47.0],[12.7,46.6],[13.7,46.5],[13.5,46.0],[13.8,45.6],[12.7,45.7],[12.3,45.5],[12.4,45.0],[12.3,44.5],[13.0,43.9],[13.6,43.6],[14.0,42.7],[14.8,42.1],[15.9,42.0],[16.2,41.8],[16.0,41.5],[17.0,41.1],[18.2,40.5],[18.5,40.0],[18.3,39.8],[17.9,40.2],[17.2,40.4],[16.7,40.0],[16.6,39.6],[17.1,39.3],[17.2,38.9],[16.6,38.8],[16.1,38.0],[15.7,37.9],[15.6,38.1],[15.9,38.7],[16.1,39.3],[15.6,40.0],[15.0,40.2],[14.8,40.6],[14.2,40.6],[14.1,40.9],[13.7,41.2],[13.0,41.2],[12.7,41.5],[12.2,41.8],[11.3,42.4],[10.6,42.9],[10.3,43.5],[10.1,44.0],[9.4,44.3],[8.9,44.4],[8.1,43.9]],
    [[12.4,38.1],[13.3,38.2],[13.5,38.0],[15.0,38.3],[15.6,38.2],[15.15,37.5],[15.3,37.05],[15.1,36.65],[14.5,36.75],[13.6,37.25],[12.65,37.55],[12.4,37.8]],
    [[8.2,40.9],[8.2,40.4],[8.4,40.1],[8.4,39.7],[8.4,39.0],[9.05,39.2],[9.6,39.1],[9.65,39.8],[9.8,40.2],[9.7,40.8],[9.3,41.25],[8.85,41.0]]
  ];
  const t=(it,en)=>globalThis.LannaLocale?.language?.()==='en'?en:it;
  const norm=s=>String(s??'').normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const label=s=>typeof s==='string'?Array.from(s.trim()).slice(0,100).join(''):'';
  const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
  function clean(raw){
    if(!raw||typeof raw!=='object'||!['gps','coordinates','city','archive','label'].includes(raw.source))return null;
    const name=label(raw.name);
    if(raw.source==='label')return name?{source:'label',name,...(raw.precision==='country'?{precision:'country'}:{})}:null;
    if(!finite(raw.lat,-90,90)||!finite(raw.lng,-180,180))return null;
    const v={source:raw.source,name,lat:raw.lat,lng:raw.lng};
    if(raw.source==='gps'&&/^\d{4}-\d{2}-\d{2}$/.test(raw.day||''))v.day=raw.day;
    if(raw.source==='archive'&&raw.approximate===true)v.approximate=true;
    if(['city','archive'].includes(raw.source)&&raw.precision==='region')v.precision='region';
    if(raw.source==='gps'&&finite(raw.accuracy,0,1e7))v.accuracy=raw.accuracy;
    return v;
  }
  function today(){const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');}
  const online=d=>/\b(online|amazon|paypal|e commerce|ebay|aliexpress|temu|shein|bonifico|addebito|abbonamento|shopify|web|digitale)\b/.test(norm(d));
  const bankCities=new Map(cities.map(([n,lat,lng])=>[norm(n),{source:'city',name:n,lat,lng}]));
  const cityKeys=[...bankCities.keys()].sort((a,b)=>b.length-a.length);
  const localProvince=new Map([['acerra','na'],['napoli','na'],['castello di cisterna','na'],['pomigliano d arco','na']]);
  // Region reference from GSI Gazetteer of Japan, Ishikawa Ken (36°36′N, 136°38′E).
  // This generic point never identifies a premises or the position of a transaction.
  const japanRegions=new Map(['ishikawa','ishikawa ken','石川県'].map(k=>[k,{
    source:'city',precision:'region',name:'Ishikawa, Giappone',lat:36.6,lng:136.6333
  }]));
  function cityFromDescription(desc){
    if(online(desc))return null;
    const left=String(desc??'').split(/[—–]|\s-\s/,1)[0].trim();
    const jp=norm(left).match(/^(.*?) +(?:jp|jpn)$/);
    if(jp){
      const tail=' '+jp[1];
      const matches=[...japanRegions].filter(([key])=>tail.endsWith(' '+key));
      return matches.length===1?{...matches[0][1]}:null;
    }
    const province=/\(([a-z]{2})\)\s*$/i.exec(left)?.[1]?.toLowerCase();
    const country=/\s+it(?:a)?\s*$/i.test(left);
    if(!province&&!country)return null;
    const unmarked=norm(left.replace(country?/\s+it(?:a)?\s*$/i:/\([a-z]{2}\)\s*$/i,''));
    // Known abbreviation with a trailing country code; no fuzzy guess or street-level match.
    const normalized=country?unmarked.replace(/\bcastello di c$/,'castello di cisterna'):unmarked;
    const tokenized=' '+normalized+' ';
    const found=cityKeys.filter(k=>tokenized.includes(' '+k+' '));
    if(found.length!==1||!normalized.endsWith(' '+found[0]))return null;
    if(province&&localProvince.get(found[0])!==province)return null;
    return bankCities.get(found[0]);
  }
  // Only a city in an explicit country and at the end of a card descriptor can
  // become a map point automatically. Geocoding never sends the description.
  const countryCities=new Map();
  function automaticIndex(country, table){
    if(countryCities.has(country))return countryCities.get(country);
    const index=new Map();
    for(const [name,ascii,lat,lng] of table[country]||[]){
      for(const key of new Set([norm(name),norm(ascii)])){
        if(key.length<3)continue;
        if(!index.has(key))index.set(key,{name,lat,lng});
        else index.set(key,null); // Homonyms in the same country need human confirmation.
      }
    }
    countryCities.set(country,index);
    return index;
  }
  const countryNames=new Map();
  function localCountryName(country,lang=t('it','en')){
    try{return new Intl.DisplayNames([lang],{type:'region'}).of(country)||globalThis.LannaWorldCountries?.[country]||country;}
    catch(_){return globalThis.LannaWorldCountries?.[country]||country;}
  }
  function countryNameIndex(table){
    if(countryNames.size)return countryNames;
    let italians,english;
    try{italians=new Intl.DisplayNames(['it'],{type:'region'});english=new Intl.DisplayNames(['en'],{type:'region'});}catch(_){}
    for(const [code,name] of Object.entries(table)){
      for(const value of new Set([name,italians?.of(code),english?.of(code)])){
        const key=norm(value);if(key.length<4)continue;
        if(!countryNames.has(key))countryNames.set(key,code);
        else if(countryNames.get(key)!==code)countryNames.set(key,null);
      }
    }
    return countryNames;
  }
  const genericPlaceWord=/^(?:centro|centrale|casa|case|nuovo|nuova|santa|santo|san|stazione|porta|ponte|campo|mercato|mare|superiore|inferiore|porto|hotel|terminal|park|city|market|airport|station|shop|store|mall)$/;
  function soleCityMention(tokens,country,lookup){
    // If the town is not at the expected address suffix, search complete words
    // and multi-word names throughout the merchant text. Do not guess from a
    // street name or choose one of several different places without evidence.
    const street=country==='IT'?tokens.findIndex((w,i)=>w==='via'&&!/^(?:carta|app|pos|chip)$/.test(tokens[i+1]||'')||/^(?:viale|piazza|vico|strada|lungomare)$/.test(w)):-1;
    const words=street<0?tokens:tokens.slice(0,street);
    let match=null,key='';
    for(let i=0;i<words.length;i++){
      for(let n=Math.min(10,words.length-i);n>0;n--){
        const phrase=words.slice(i,i+n).join(' ');
        if(phrase.length<4||genericPlaceWord.test(phrase))continue;
        const city=lookup(phrase);
        if(city===null)return null;
        if(!city)continue;
        const candidate=norm(city.name)+'|'+city.lat+'|'+city.lng;
        if(key&&candidate!==key)return null;
        key=candidate;match=city;i+=n-1;break;
      }
    }
    return match;
  }
  function parseCardPlace(desc){
    const table=globalThis.LannaWorldCountries;
    if(!table||typeof desc!=='string'||desc.length>4096)return null;
    // The accented municipality Temù is not the online merchant Temu.
    const localTemu=/(?<![\p{L}\p{N}])temù\s+(?:bs|\(bs\))\s+(?:it|ita|italia)\b/iu;
    if(online(desc.replace(localTemu,'COMUNE BS IT')))return null;
    const bancomat=/^([\s\S]+)(?:[—–]|\s+-\s+)\s*(?:pagamento|pag\.?)\s+bancomat\s*$/iu.exec(desc.trim());
    if(bancomat){
      // Parse the complete merchant/address block. Banking metadata after it
      // does not change the location, including PDF splits such as "R if.".
      const merchant=/^pag(?:amento)?\.?\s+del\s+\d{1,2}[\/.\-]\d{1,2}[\/.\-]\d{2,4}\s+(?:ora\s+\d{1,2}:\d{2}\s+)?presso\s*:\s*(.+)$/iu.exec(bancomat[1].trim().replace(/\s+/gu,' '));
      const metadata=/\s+(?:carta\s+(?:n(?:um(?:ero)?)?\.?\s*)?(?:[*x•]\s*){2,}\d{1,6}\b|(?:num(?:ero)?\s*\.?\s+)?r\s*i\s*f\s*\.?\s+(?:della\s+)?transazione\b)/iu;
      const streetBlock=merchant?.[1].split(metadata,1)[0].trim();
      // Verified toll-station alias, not a preference between the towns in
      // its name. Municipality source: https://www.comune.mosciano.te.it/vivere-il-comune-luoghi/mosciano-stazione/18-12.html
      const tollName=norm(streetBlock).replace(/\bgiul ianova\b/g,'giulianova').replace(/\bm osciano\b/g,'mosciano');
      if(/^giulianova mosciano (?:s angelo|sant angelo)(?: giulianova mosciano (?:s angelo|sant angelo|s))*$/.test(tollName)){
        return {country:'IT',tokens:['casello','mosciano','sant','angelo'],province:'te'};
      }
      // PDF extraction can separate the province letters even without a CAP.
      // Keep requiring a municipality found in that exact province. If a
      // postcode token is present here, it must have all five digits.
      const splitProvince=streetBlock&&/^(.+?\p{L})(?:\s+\d(?:\s*\d){4})?\s+(?:([a-z])(?:\s*\.\s*|\s+)([a-z])\.?|\(\s*([a-z])(?:\s*\.\s*|\s+)([a-z])\.?\s*\))\s+(?:it|ita|italia)$/iu.exec(streetBlock);
      if(splitProvince)return {country:'IT',tokens:norm(splitProvince[1]).split(' '),province:(splitProvince[2]||splitProvince[4]).toLowerCase()+(splitProvince[3]||splitProvince[5]).toLowerCase()};
      const address=streetBlock&&/^(.+?)\s+(?:\d{1,5}\s+){0,3}([a-z]{2}|\([a-z]{2}\))\s+(?:it|ita|italia)$/iu.exec(streetBlock);
      if(address)return {country:'IT',tokens:norm(address[1]).split(' '),province:address[2].replace(/[()]/g,'').toLowerCase()};
      // Province may be omitted. Require the complete five-digit CAP before
      // the country, even if a PDF split its digits across several lines.
      const postal=streetBlock&&/^(.+?)\s+\d(?:\s*\d){4}\s+(?:it|ita|italia)$/iu.exec(streetBlock);
      return postal?{country:'IT',tokens:norm(postal[1]).split(' ')}:null;
    }
    const split=desc.trim().split(/\s*[—–]\s*|\s+-\s+/);
    if(split.length<2)return null;
    const method=norm(split.at(-1));
    if(!/\b(?:contactless|chip|pos|visa|mastercard|maestro|carta|carte|card)\b/.test(method))return null;
    // Internal hyphens are part of the descriptor, not the card-method
    // separator. Do not treat an intervening bank reference as an address.
    const descriptor=split.slice(0,-1);
    if(descriptor.slice(1).some(part=>/^(?:rif|riferimento|transazione|numero pratica)\b/.test(norm(part))))return null;
    const tokens=norm(descriptor.join(' ')).split(' ');
    const code=(tokens.at(-1)||'').toUpperCase();
    const country=({UK:'GB',ITA:'IT',JPN:'JP'})[code]||code;
    const placeTokens=(country,n)=>{
      const merchant=tokens.slice(0,-n);
      // A direction belongs to the exit description, not to the municipality.
      // Keep ordinary shop names intact and return only the city-level point.
      if(country==='IT'&&merchant.length>=3&&/\b(?:uscita|casello)\b/.test(merchant.slice(0,-2).join(' '))&&/^(?:nord|sud|est|ovest)$/.test(merchant.at(-1)))merchant.pop();
      return merchant;
    };
    if(/^[A-Z]{2}$/.test(country)&&Object.hasOwn(table,country)&&tokens.length>=2)return {country,tokens:placeTokens(country,1)};
    const names=countryNameIndex(table);
    for(let n=Math.min(8,tokens.length-1);n>0;n--){
      const suffix=tokens.slice(-n).join(' ');
      if(!names.has(suffix))continue;
      const match=names.get(suffix);
      return match?{country:match,tokens:placeTokens(match,n)}:null;
    }
    return null;
  }
  function autoCountryFromDescription(desc){
    const parsed=parseCardPlace(desc);
    return parsed?{country:parsed.country,name:localCountryName(parsed.country)}:null;
  }
  function autoCityFromDescription(desc, parsed=parseCardPlace(desc)){
    const table=globalThis.LannaWorldCities;
    if(!table||!parsed)return null;
    const {country,tokens,province}=parsed;
    if(province){
      const tail=' '+tokens.join(' ');
      const known=cityKeys.find(k=>tail.endsWith(' '+k));
      return known&&localProvince.get(known)===province?{...bankCities.get(known),country,approximate:true}:null;
    }
    if(country==='JP'&&[...japanRegions.keys()].some(s=>(' '+tokens.join(' ')).endsWith(' '+s)))return null;
    const index=automaticIndex(country,table);
    // Prefer the local Italian names already in Lanna over GeoNames'
    // occasional English canonical spelling (e.g. Roma vs Rome).
    const italian=country==='IT'?cityKeys.find(k=>tokens.join(' ').endsWith(' '+k)):'';
    if(italian&&!index.has(italian))return {...bankCities.get(italian),country,approximate:true};
    for(let n=Math.min(6,tokens.length-1);n>0;n--){
      const suffix=tokens.slice(-n).join(' ');
      if(!index.has(suffix))continue;
      const city=index.get(suffix);
      return city?{...city,source:'city',approximate:true,country}:null;
    }
    const mention=soleCityMention(tokens,country,key=>country==='IT'&&bankCities.has(key)?bankCities.get(key):index.get(key));
    return mention?{...mention,source:'city',approximate:true,country}:null;
  }
  function isHomeRent(text,category){
    if(/\b(?:seconda casa|casa vacanze|residenza diversa|autonoleggio|rimborso|storno)\b/.test(text))return false;
    if(/\b(?:affitto|locazione|noleggio) (?:(?:dell|del|della|di|per|un|una) )*(?:auto|barca|sala|box|garage|ufficio|magazzino|negozio|locale commerciale|breve|turistic[ao])\b/.test(text))return false;
    return /\b(?:affitto|canone (?:di )?locazione|locazione (?:abitativa|residenziale))\b/.test(text)||category==='affitto';
  }
  function residenceFallback(item){
    if(!globalThis.LannaWorldCountries)return null;
    const text=norm(item.desc),category=norm(item.category);
    if(!text||/\b(?:indirizzo|comune di|residenza diversa|seconda casa|casa vacanze|affitto auto|autonoleggio|rimborso|storno|gas auto|bombola|ufficio|magazzino)\b/.test(text))return null;
    // In a bank description, “via bonifico” is a payment method, not a street.
    const addressText=text.replace(/\bvia (?:bonifico|iban|sdd|rid|sepa|internet|carta|app|home banking)\b/g,' ');
    if(/\b(?:via|viale|piazza|vico|corso) [\p{L}]/u.test(addressText))return null;
    const rent=isHomeRent(text,category);
    const utility=/\b(?:bollett[ae]|utenza|utenze|fattur[ae]|fornitura|addebito|canone)\b/.test(text)&&/\b(?:luce|energia elettrica|elettricita|gas|idrico|idrica|acqua|fibra|internet casa|telefonia fissa|tari|rifiuti)\b/.test(text);
    const domestic=/^(?:utenze domestiche|bollette|luce|gas|acqua|servizio idrico|internet casa|telefonia fissa)$/.test(category);
    if(!rent&&!utility&&!domestic)return null;
    const home=globalThis.LannaWelcomeProfile?.residenceForDate?.(item.date);
    if(!home)return null;
    return {source:'city',name:home.name+', '+localCountryName(home.country),country:home.country,city:home.name,lat:home.lat,lng:home.lng,approximate:true,fromResidence:true};
  }
  function compatibleLabel(saved,city,country){
    if(!saved)return true;
    const [cityPart,countryPart,...extra]=saved.name.split(',');
    const sameCountry=countryQuestionCode(norm(saved.name))===country;
    const sameCity=norm(cityPart)===norm(city)&&!extra.length&&(!countryPart||countryQuestionCode(norm(countryPart))===country);
    return sameCountry||(saved.precision!=='country'&&sameCity);
  }
  let typedCitySource=null;
  const typedCityCache=new Map();
  function mapPointForCity(value){
    const q=norm(lookupText(value,true));
    if(!q||countryQuestionCode(q))return null;
    const table=globalThis.LannaWorldCities;
    if(table!==typedCitySource){typedCityCache.clear();typedCitySource=table;}
    if(typedCityCache.has(q))return typedCityCache.get(q);
    const matches=resolveQuestionCity(q),city=matches.length===1?matches[0]:null;
    const point=city?{source:'city',city:city.name,name:city.name+', '+localCountryName(city.country),country:city.country,lat:city.lat,lng:city.lng,approximate:true}:null;
    if(typedCityCache.size>=2048)typedCityCache.clear();
    typedCityCache.set(q,point);
    return point;
  }
  function mapPointFromSearchDraft(desc){
    const hint=onlineLookupDraft(desc);
    if(!hint?.merchant||!hint.area.includes(','))return null;
    const point=mapPointForCity(hint.area),town=cityFromDescription(desc);
    return town?.precision==='region'?null:point;
  }
  const analyzedMunicipalities=new WeakMap();
  function effectiveMapPlace(item){
    const saved=clean(item.locationMapTest);
    if(item.locationMapTest!=null&&saved?.source!=='label'){
      const city=saved?.source==='city'&&!saved.precision?mapPointForCity(saved.name):null;
      return city&&Math.hypot(city.lat-saved.lat,city.lng-saved.lng)<.025?{...saved,city:city.city,country:city.country}:saved;
    }
    const reviewed=analyzedMunicipalities.get(item);
    if(reviewed?.desc===item.desc&&reviewed?.saved===JSON.stringify(saved))return reviewed.place;
    const parsed=parseCardPlace(item.desc);
    const named=saved?.source==='label'&&saved.precision!=='country'?mapPointForCity(saved.name):null;
    const namedPoint=named?{...named,name:saved.name}:saved;
    if(!parsed)return namedPoint||(cityFromDescription(item.desc)?null:residenceFallback(item));
    const inferred=autoCityFromDescription(item.desc,parsed);
    if(inferred){
      const name=inferred.name+', '+localCountryName(parsed.country);
      if(compatibleLabel(saved,inferred.name,parsed.country))return {...inferred,city:inferred.name,name};
    }
    if(namedPoint)return namedPoint;
    const draftPoint=mapPointFromSearchDraft(item.desc);
    if(draftPoint)return draftPoint;
    // Other manual suggestions still need a user choice.
    if(cityFromDescription(item.desc))return null;
    return {source:'label',precision:'country',country:parsed.country,name:localCountryName(parsed.country)};
  }
  function countryQuestionCode(q){
    const table=globalThis.LannaWorldCountries||{};
    const alias=({usa:'US',jpn:'JP',ita:'IT'})[q];
    return (alias&&Object.hasOwn(table,alias)?alias:countryNameIndex(table).get(q))||'';
  }
  function movementMapCountry(row,place){
    if(!place)return '';
    if(place.country)return place.country;
    const name=String(place.name||'').trim(),key=norm(place.city||name);
    const savedCity=bankCities.get(key);
    if(place.source==='city'&&savedCity&&Math.hypot(place.lat-savedCity.lat,place.lng-savedCity.lng)<.025)return 'IT';
    if(place.source==='label'&&place.precision==='country')return countryQuestionCode(key);
    const separator=name.lastIndexOf(',');
    if(separator>=0&&(place.source==='city'||place.source==='archive')){
      const namedCountry=countryQuestionCode(norm(name.slice(separator+1)));
      if(namedCountry)return namedCountry;
    }
    return (place.source==='city'||place.source==='archive')?autoCountryFromDescription(row.desc)?.country||'':'';
  }
  const bankWords=/\b(?:iban|bic|swift|xxxx|carta|pos|chip|card|contactless|visa|mastercard|bancomat|prelievo|bonifico|unired|contabilizzato|importo|pagamento|addebito|causale|cliente|riferimento|ref|transazione|numero conto)\b/;
  function lookupText(value,area=false){
    const valueText=String(value??'').trim().replace(/ +/g,' ');
    const pattern=area?/^[\p{L}\p{M}][\p{L}\p{M} .,’'&-]*$/u:/^[\p{L}\p{M}][\p{L}\p{M} .’'&-]*$/u;
    return valueText.length>=2&&valueText.length<=75&&pattern.test(valueText)&&!bankWords.test(norm(valueText))?valueText:'';
  }
  function placeSearch(merchant,city=''){
    const name=lookupText(merchant),town=lookupText(city,true);
    if(!name||(String(city??'').trim()&&!town))return null;
    const u=new URL('https://www.google.com/maps/search/');
    u.searchParams.set('api','1');
    u.searchParams.set('query',[name,town].filter(Boolean).join(', '));
    return u.href;
  }
  function onlineLookupDraft(desc){
    if(online(desc))return null;
    const format=/^([^—–]{1,160}?)(?:[—–]|\s-\s)\s*(.+)$/u.exec(String(desc??'').trim());
    if(!format||!/(?:^| )(?:pos|contactless|chip)(?: |$)/.test(norm(format[2])))return null;
    const suffix=/\s+(jp|jpn|it|ita)$/i.exec(format[1].trim());
    if(!suffix)return null;
    const japan=suffix[1].toLowerCase().startsWith('jp'), country=japan?t('Giappone','Japan'):t('Italia','Italy');
    const before=format[1].trim().slice(0,suffix.index).trim(),draft=cityFromDescription(desc);
    if(!draft)return {merchant:'',area:country};
    const keys=japan?[...japanRegions.keys()]:[norm(draft.name),...(draft.name==='Castello di Cisterna'?['castello di c']:[])];
    const tokens=[...before.matchAll(/[\p{L}\p{N}\p{M}]+/gu)];
    const normal=tokens.map(m=>norm(m[0]));
    let name='';
    for(const key of keys){
      const size=key.split(' ').length;
      if(normal.slice(-size).join(' ')===key){
        name=lookupText(before.slice(0,tokens[tokens.length-size].index).trim());
        break;
      }
    }
    return {merchant:name,area:japan?t('Ishikawa, Giappone','Ishikawa, Japan'):draft.name+', '+country};
  }
  function lookupCoordinates(value){
    let raw=String(value??'').trim();
    if(raw.length>1500)return null;
    if(/^https:\/\//i.test(raw)){
      let url;
      try{url=new URL(raw);}catch(_){return null;}
      if(!['www.google.com','google.com'].includes(url.hostname)||url.port||url.username||url.password||!['/maps/search','/maps/search/'].includes(url.pathname)||url.searchParams.get('api')!=='1')return null;
      raw=url.searchParams.get('query')||'';
    }
    const parts=raw.includes(';')?raw.split(';').map(x=>x.trim().replace(',','.')):raw.split(',').map(x=>x.trim());
    if(parts.length!==2||!parts.every(x=>/^[+-]?\d{1,3}(?:\.\d{1,12})?$/.test(x)))return null;
    const [lat,lng]=parts.map(Number);
    return finite(lat,-90,90)&&finite(lng,-180,180)?{lat,lng}:null;
  }
  function townGroups(rows,category,skipAutomatic=false){
    const groups=new Map();
    for(const {item,idx} of rows){
      if((category&&item.category!==category)||item.locationMapTest!=null)continue;
      if(skipAutomatic&&effectiveMapPlace(item)?.source==='city')continue;
      const place=cityFromDescription(item.desc);
      if(!place)continue;
      const key=norm(item.desc)+'|'+place.name;
      if(!groups.has(key))groups.set(key,{place,rows:[]});
      groups.get(key).rows.push({item,idx,description:item.desc,category:item.category});
    }
    return [...groups.values()];
  }
  function attachSuggestedTowns(expenses,proposals){
    let count=0;
    for(const {item,idx,description,category} of proposals){
      if(expenses[idx]!==item||item.desc!==description||item.category!==category||item.locationMapTest!=null)continue;
      const place=cityFromDescription(item.desc);
      if(!place)continue;
      expenses[idx]={...item,locationMapTest:{...place}};
      count++;
    }
    return count;
  }
  function suggestion(desc,archive,skip){
    const text=norm(desc);
    if(/^(?:spesa|acquisto|pagamento)(?: (?:spesa|acquisto|pagamento|negozio|supermercato|alimentare|casa|varie|generico|pos|carta|contanti))*$/.test(text))return null;
    if(text.length<7||!text.includes(' ')||online(desc))return null;
    if(!Array.isArray(archive))return cityFromDescription(desc);
    // Confirm only a location stemming from an explicitly saved place; never learn from a prior suggestion.
    const options=new Map();
    for(const row of archive){
      if(row===skip||norm(row?.desc)!==text)continue;
      const place=clean(row.locationMapTest);
      if(!place||!['gps','coordinates','city'].includes(place.source))continue;
      // Do not infer the same branch if the description has multiple local points.
      options.set(place.lat+':'+place.lng,place);
      if(options.size>1)return cityFromDescription(desc);
    }
    const p=options.values().next().value;
    return p?{source:'archive',name:p.name,lat:p.lat,lng:p.lng,...(p.source==='city'?{approximate:true}:{}),...(p.precision==='region'?{precision:'region'}:{})}:cityFromDescription(desc);
  }
  function make(tag,content,cl){const n=document.createElement(tag);if(content)n.textContent=content;if(cl)n.className=cl;return n;}
  function button(text,run,cl='mini-btn'){const b=make('button',text,cl);b.type='button';b.addEventListener('click',run);return b;}
  function input(parent,title,initial=''){
    const lab=make('label',title),i=make('input',null,'form-input');
    i.type='text';i.maxLength=100;i.value=initial;i.setAttribute('data-lanna-user-text','');
    lab.append(i);parent.append(lab);return i;
  }
  const positionName=p=>(p?.precision==='region'&&p.name==='Ishikawa, Giappone'?t(p.name,'Ishikawa, Japan'):p?.name)||(p?.lat!==undefined?[p.lat,p.lng].map(v=>v.toFixed(5)).join(', '):'');
  function field(parent,{desc,date,original,seed,archive,skip,quickAdd,cityOnly}){
    const host=make('details',null,'lsm-field');parent.append(host);
    const heading=make('summary',t('Luogo della spesa (facoltativo)','Spending location (optional)'));
    const controls=make('div',null,'lsm-field-body');host.append(heading,controls);
    const caption=make('p',t('Il luogo resta nell’archivio locale e nei backup che esporti. Non è incluso nel Conto Condiviso.','The location is kept in your local archive and exported backups. It is not included in Shared Account.'),'lsm-note');
    const status=make('p',null,'lsm-note');status.setAttribute('role','status');
    const name=input(controls,t('Nome del luogo','Place name'));
    name.placeholder=t('Es. Negozio o città','E.g. shop or city');
    const cityLabel=make('label',t('Cerca una città','Search for a city'));
    const citySearch=make('input',null,'form-input');
    citySearch.type='search';citySearch.autocomplete='off';citySearch.maxLength=80;
    citySearch.placeholder=t('Es. Caserta, Italia','E.g. Caserta, Italy');
    const cityResults=make('div',null,'lsm-city-results lsm-editor-city-results');cityResults.hidden=true;
    const cityFeedback=make('p',null,'lsm-note lsm-editor-city-feedback');cityFeedback.setAttribute('role','status');
    cityLabel.append(citySearch);controls.append(cityLabel,cityFeedback,cityResults);
    let cityTimer,cityRequest=0;
    function closeCitySearch(clear=false){
      ++cityRequest;clearTimeout(cityTimer);cityResults.replaceChildren();cityResults.hidden=true;cityFeedback.textContent='';
      if(clear)citySearch.value='';
    }
    const quick=make('div',null,'lsm-actions');
    const precise=make('details',null,'lsm-coordinates');
    precise.append(make('summary',t('Inserisci coordinate','Enter coordinates')));
    const coords=make('div',null,'lsm-coordinate-grid');
    const latitude=input(coords,t('Latitudine','Latitude')),longitude=input(coords,t('Longitudine','Longitude'));
    latitude.inputMode=longitude.inputMode='decimal';precise.append(coords);
    const note=make('p',t('Usa il GPS solo se sei nel luogo di una spesa di oggi. Il sistema può usare servizi di posizione propri; Lanna non invia il luogo.','Use GPS only at the place of a purchase made today. Your system may use its own location services; Lanna does not send the location.'),'lsm-note');
    let base=clean(original),selected=base||clean(seed),deviceRequest=0,pending=false,suggestionText=null;
    name.value=selected?.name||'';
    if(!base&&selected?.source==='archive')suggestionText=norm(desc.value);
    const lockReason=()=>date.value!==today()?t('Posizione attuale disponibile solo per le spese di oggi.','Current location is only available for today’s expenses.'):online(desc.value)?t('Per una spesa online non viene usata la posizione attuale.','Current location is not used for online purchases.'):'';
    const setStatus=s=>{status.textContent=s;};
    const locate=button(t('Sono qui · Usa posizione','I’m here · Use location'),()=>{
      const why=lockReason();if(why){setStatus(why);return;}
      if(!navigator.geolocation){setStatus(t('Posizione non disponibile su questo dispositivo.','Location is not available on this device.'));return;}
      const request=++deviceRequest, requestDate=date.value;pending=true;
      setStatus(t('Cerco la posizione…','Finding your location…'));draw();
      let timer;
      const finish=()=>{
        clearTimeout(timer);
        if(request!==deviceRequest||!host.isConnected||!pending)return false;
        pending=false;return true;
      };
      const notAvailable=e=>{
        if(!finish())return;
        draw();
        if(e?.code===1)setStatus(t('Accesso alla posizione non consentito. Controlla i permessi di Safari o dell’app.','Location access denied. Check the permissions for Safari or the app.'));
        else if(e?.code===3)setStatus(t('La posizione non è arrivata in tempo. Riprova o scegli una città.','Location timed out. Try again or choose a city.'));
        else setStatus(t('Posizione non trovata. Riprova o scegli una città.','Location not found. Try again or choose a city.'));
      };
      timer=setTimeout(()=>notAvailable({code:3}),15000);
      try{
        navigator.geolocation.getCurrentPosition(({coords:c})=>{
          if(!finish())return;
          if(lockReason()||date.value!==requestDate){draw();setStatus(t('Data o descrizione modificata: posizione non usata.','Date or description changed: location was not used.'));return;}
          if(!finite(c?.accuracy,0,1000)){
            draw();setStatus(t('La posizione è troppo approssimativa. Riprova o scegli una città.','The location is too approximate. Try again or choose a city.'));return;
          }
          selected=clean({source:'gps',lat:+c.latitude.toFixed(5),lng:+c.longitude.toFixed(5),accuracy:Math.round(c.accuracy),day:requestDate,name:name.value});
          latitude.value=longitude.value='';closeCitySearch(true);draw();
          setStatus(selected?t('Posizione da salvare ±','Position to save ±')+selected.accuracy+' m':t('Coordinate non valide.','Invalid coordinates.'));
        },notAvailable,{maximumAge:0,timeout:10000,enableHighAccuracy:true});
      }catch(e){notAvailable(e);}
    });
    const suggestionBox=make('div',null,'lsm-suggestion');
    const remove=button(t('Rimuovi luogo','Remove place'),()=>{
      ++deviceRequest;pending=false;selected=null;name.value=latitude.value=longitude.value=searchCity.value='';areaEdited=false;closeCitySearch(true);
      setStatus(t('Luogo rimosso dalla bozza. Conferma per salvare.','Place removed from the draft. Confirm to save.'));draw();
    });
    quick.append(locate,remove);
    const web=make('details',null,'lsm-coordinates');
    web.append(make('summary',t('Cerca negozio online','Find shop online')));
    const merchant=input(web,t('Solo il nome pubblico del negozio','Public shop name only'));
    const searchCity=input(web,t('Comune (facoltativo)','Town (optional)'));
    let areaEdited=false;
    merchant.maxLength=searchCity.maxLength=75;
    merchant.autocomplete=searchCity.autocomplete='off';
    merchant.placeholder=t('Es. nome del negozio','E.g. shop name');searchCity.placeholder=t('Es. Caserta, Italia','E.g. Caserta, Italy');
    const webNotice=make('p',t('Controlla il nome pubblico e la zona. La causale, la data e l’importo non vengono inviati.','Check the public name and area. The transaction description, date and amount are not sent.'),'lsm-note');
    const webFeedback=make('p',null,'lsm-note');webFeedback.setAttribute('role','status');
    const approval=make('div',null,'lsm-online-confirm');approval.hidden=true;
    const chosen=make('div',null,'lsm-online-confirm');chosen.hidden=true;
    const chosenInput=input(chosen,t('Coordinate del luogo scelto','Coordinates of the selected place'));
    chosenInput.maxLength=1500;chosenInput.autocomplete='off';chosenInput.spellcheck=false;
    chosenInput.placeholder='36.57, 136.66';
    const chosenStatus=make('p',null,'lsm-note');chosenStatus.setAttribute('role','status');
    let approvedName='';
    chosen.prepend(make('p',t('Se Maps mostra più sedi, scegli quella giusta. Copia le coordinate del punto scelto e incollale qui.','If Maps shows multiple branches, choose the correct one. Copy the selected point’s coordinates and paste them here.'),'lsm-note'));
    chosen.append(button(t('Usa queste coordinate','Use these coordinates'),()=>{
      const point=lookupCoordinates(chosenInput.value);
      if(!point){chosenStatus.textContent=t('Incolla due coordinate valide, per esempio 36.57, 136.66. I link brevi non si aprono qui.','Paste valid coordinates, for example 36.57, 136.66. Short links are not opened here.');return;}
      ++deviceRequest;pending=false;suggestionText=null;
      selected=clean({source:'coordinates',name:approvedName,...point});
      name.value=approvedName;latitude.value=longitude.value='';closeCitySearch(true);
      chosenStatus.textContent=t('Posizione nella bozza. Tocca Salva o Conferma per aggiungerla al movimento.','Position added to the draft. Tap Save or Confirm to add it to the transaction.');
      draw();
    }),chosenStatus);
    const resetWeb=()=>{approval.replaceChildren();approval.hidden=true;webFeedback.textContent='';};
    const loadHint=()=>{areaEdited=false;const draft=onlineLookupDraft(desc.value);merchant.value=draft?.merchant||'';searchCity.value=draft?.area||(selected?.source==='city'?selected.name:'');};
    loadHint();
    web.addEventListener('toggle',()=>{if(!web.open)resetWeb();else void loadGeographicIndex();});
    [merchant,searchCity].forEach(i=>i.addEventListener('input',resetWeb));
    searchCity.addEventListener('input',()=>{areaEdited=true;void loadGeographicIndex();});
    const review=button(t('Controlla ricerca online','Review online search'),()=>{
      resetWeb();
      const url=placeSearch(merchant.value,searchCity.value);
      if(!url){webFeedback.textContent=!merchant.value.trim()?t('Scrivi il nome pubblico del negozio per cercarlo.','Enter the public shop name to search.'):t('Scrivi solo il nome pubblico e la zona, senza numeri, importi o riferimenti bancari.','Enter only the public name and area, without numbers, amounts or banking references.');if(!merchant.value.trim())merchant.focus();return;}
      const query=new URL(url).searchParams.get('query'), publicName=lookupText(merchant.value);
      approval.append(make('p',t('Solo questo testo verrà inviato a Google Maps:','Only this text will be sent to Google Maps:'),'lsm-note'),make('strong',query));
      const cancel=button(t('Annulla ricerca','Cancel search'),()=>{resetWeb();review.focus();});
      const confirm=make('a',t('Apri Google Maps','Open Google Maps'),'mini-btn lsm-primary lsm-maps-link');
      confirm.href=url;confirm.target='_blank';confirm.rel='noopener noreferrer';
      confirm.addEventListener('click',e=>{
        if(approval.hidden||url!==placeSearch(merchant.value,searchCity.value)){e.preventDefault();return;}
        approvedName=publicName;chosenInput.value='';chosenStatus.textContent='';chosen.hidden=false;
        // Let the browser open the actual link before removing it.
        setTimeout(()=>{if(approval.contains(confirm))resetWeb();},0);
      });
      approval.append(cancel,confirm);approval.hidden=false;cancel.focus();
    });
    web.append(make('p',t('Se non hai scelto un punto preciso, «Salva luogo» usa il centro del comune riconosciuto.','If you did not choose an exact point, saving uses the recognised town centre.'),'lsm-note'),webNotice,review,webFeedback,approval,chosen);
    if(cityOnly){controls.append(status);name.parentElement.hidden=true;}
    else controls.append(quick,status,note,precise,suggestionBox,web,caption);
    function drawSuggestion(){
      suggestionBox.replaceChildren();
      if(!host.open||selected||name.value.trim()||latitude.value.trim()||longitude.value.trim())return;
      const found=suggestion(desc.value,archive?.(),skip);
      if(found)suggestionBox.append(make('p',(found.precision==='region'?t('Zona suggerita dalla causale, da verificare: ','Area suggested from the description, please verify: '):found.source==='city'?t('Comune suggerito dalla causale, da verificare: ','Town suggested from the description, please verify: '):t('Da un’uscita locale con la stessa descrizione: ','From a local expense with the same description: '))+positionName(found),'lsm-note'),
        button(found.precision==='region'?t('Usa posizione approssimativa','Use approximate location'):found.source==='city'?t('Usa il centro del comune','Use town centre'):t('Usa questo luogo','Use this place'),()=>{++deviceRequest;pending=false;selected=found;suggestionText=norm(desc.value);name.value=found.name;draw();}));
    }
    function draw(){
      locate.disabled=pending;
      const why=lockReason();
      note.textContent=why||t('Usa il GPS solo se sei nel luogo della spesa. Il sistema può usare servizi di posizione propri; Lanna non invia il luogo.','Use GPS only at the place of purchase. Your system may use its own location services; Lanna does not send the location.');
      remove.hidden=!selected&&!name.value.trim()&&!latitude.value.trim()&&!longitude.value.trim()&&!pending;
      heading.textContent=(quickAdd?t('Luogo','Location'):t('Luogo della spesa','Spending location'))+(selected&&selected.source!=='label'?' · '+positionName({...selected,name:label(name.value)}):' ('+t('facoltativo','optional')+')');
      drawSuggestion();
    }
    function updateControl(){
      if(['archive','city'].includes(selected?.source)&&suggestionText!==null&&suggestionText!==norm(desc.value)){
        selected=null;suggestionText=null;name.value='';
        setStatus(t('Descrizione cambiata: il luogo suggerito è stato rimosso dalla bozza.','Description changed: suggested place removed from this draft.'));
      }
      draw();
    }
    desc.addEventListener('input',()=>{loadHint();resetWeb();approvedName='';chosen.hidden=true;updateControl();});date.addEventListener('input',updateControl);date.addEventListener('change',updateControl);
    host.addEventListener('toggle',()=>{if(!host.open)closeCitySearch();draw();});
    name.addEventListener('input',draw);
    [latitude,longitude].forEach(i=>i.addEventListener('input',()=>{++deviceRequest;pending=false;draw();}));
    function useCity(place){
      ++deviceRequest;pending=false;closeCitySearch();suggestionText=null;
      name.value=place.name+', '+localCountryName(place.country);selected={source:'city',name:name.value,lat:place.lat,lng:place.lng};
      latitude.value=longitude.value='';citySearch.value=place.name+', '+localCountryName(place.country);
      cityFeedback.textContent=t('Centro città selezionato. Tocca Salva o Conferma.','City centre selected. Tap Save or Confirm.');
      if(!searchCity.value.trim())searchCity.value=name.value;
      citySearch.blur();draw();
    }
    function searchCityForEditor(){
      closeCitySearch();
      const request=cityRequest,value=citySearch.value;
      if(norm(value.split(',')[0]).length<2)return;
      cityTimer=setTimeout(async()=>{
        cityFeedback.textContent=t('Cerco la città…','Looking for the city…');
        const loaded=await loadGeographicIndex();
        if(!host.isConnected||request!==cityRequest)return;
        const results=editorCityMatches(value),duplicates=new Map();
        for(const row of results){
          const key=row.name+'|'+row.country;duplicates.set(key,(duplicates.get(key)||0)+1);
        }
        for(const row of results){
          const suffix=duplicates.get(row.name+'|'+row.country)>1?' · '+row.lat.toFixed(3)+', '+row.lng.toFixed(3):'';
          cityResults.append(button(row.name+', '+localCountryName(row.country)+suffix,()=>useCity(row),'mini-btn lsm-city-hit'));
        }
        cityResults.hidden=!results.length;
        cityFeedback.textContent=results.length?t('Scegli la città corretta.','Choose the correct city.'):!loaded?t('Indice delle città non disponibile. Riprova.','City index unavailable. Try again.'):t(cityOnly?'Nessuna città trovata. Controlla il nome e il Paese.':'Nessuna città trovata. Puoi inserire le coordinate.','No city found. Check the name and country.');
      },160);
    }
    citySearch.addEventListener('input',searchCityForEditor);
    citySearch.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&(!cityResults.hidden||cityFeedback.textContent)){e.preventDefault();e.stopPropagation();closeCitySearch();}
      else if(e.key==='Enter'||e.key==='ArrowDown'){
        e.preventDefault();e.stopPropagation();
        cityResults.querySelector('button')?.focus();
      }
    });
    if(selected||suggestion(desc.value,archive?.(),skip))host.open=true;draw();
    function value(){
      if(pending)return {error:t('Attendi la posizione o tocca Rimuovi luogo per annullare.','Wait for the location or tap Remove place to cancel.')};
      const n=label(name.value);
      let place=selected;
      if(latitude.value.trim()||longitude.value.trim()){
        const parse=s=>/^[+-]?\d+(?:[.,]\d+)?$/.test(s.trim())?Number(s.replace(',','.')):NaN;
        place=clean({source:'coordinates',name:n,lat:parse(latitude.value),lng:parse(longitude.value)});
        if(!place)return {error:t('Inserisci coordinate valide: latitudine ±90°, longitudine ±180°.','Enter valid coordinates: latitude ±90°, longitude ±180°.')};
      }else if(place)place=clean({...place,name:n});
      else place=clean({source:'label',name:n});
      // Online search is optional. Saving the recognised town needs no remote
      // request, and it must never replace a point already chosen explicitly.
      if(!cityOnly&&(!place||(place.source==='label'&&(!n||areaEdited||norm(n)===norm(searchCity.value.split(',')[0]))))&&searchCity.value.trim()){
        const town=!areaEdited&&cityFromDescription(desc.value)?.precision==='region'?null:mapPointForCity(searchCity.value);
        if(town)place=clean(town);
        else if(areaEdited&&!countryQuestionCode(norm(searchCity.value)))return {error:t('Comune non riconosciuto o ambiguo. Scrivi città e Paese oppure usa «Cerca una città».','Town not found or ambiguous. Enter the city and country or use “Search for a city”.')};
      }
      if(place?.source==='gps'){
        // Existing saved GPS coordinates stay attached if date/description are edited.
        const newPoint=base?.source!=='gps'||base.lat!==place.lat||base.lng!==place.lng||base.day!==place.day;
        if(newPoint&&(lockReason()||place.day!==date.value))return {error:t('Rimuovi la posizione attuale o usa un luogo manuale.','Remove the current location or enter a place manually.')};
      }
      return {place,changed:JSON.stringify(place)!==JSON.stringify(base)};
    }
    return {value,readyForSave:()=>!cityOnly&&searchCity.value.trim()&&!globalThis.LannaWorldCities?loadGeographicIndex():Promise.resolve(true)};
  }
  const eur=v=>new Intl.NumberFormat(t('it-IT','en-IE'),{style:'currency',currency:'EUR'}).format(v);
  const fmtDate=d=>String(d||'').split('-').reverse().join('/');
  const tileOrigin='https://tiles.maps.eox.at';
  const satelliteMaxZoom=14;
  // LAZY-MAP-START: local scripts, shared in-flight promises, retry after failure.
  const lazyMapLoads=new Map();
  function loadMapScript(path,ready){
    if(ready())return Promise.resolve(true);
    if(lazyMapLoads.has(path))return lazyMapLoads.get(path);
    const task=new Promise(resolve=>{
      const script=document.createElement('script');
      script.src=path;script.async=true;
      let done=false;
      const timer=setTimeout(()=>finish(false),12000);
      function finish(ok){
        if(done)return;
        done=true;clearTimeout(timer);script.onload=script.onerror=null;script.remove();resolve(ok);
      }
      script.onload=()=>finish(!!ready());
      script.onerror=()=>finish(false);
      try{document.head.append(script);}catch{finish(false);}
    }).finally(()=>lazyMapLoads.delete(path));
    lazyMapLoads.set(path,task);
    return task;
  }
  const loadLeaflet=()=>loadMapScript('./assets/leaflet-1.9.4.js',()=>typeof globalThis.L?.map==='function');
  const loadMapReport=()=>loadMapScript('./assets/lanna-map-report.js',()=>typeof globalThis.LannaMapReport?.preview==='function');
  // LAZY-MAP-END
  let geographicLoad=null;
  function loadGeographicIndex(){
    if(globalThis.LannaWorldCountries&&globalThis.LannaWorldCities)return Promise.resolve(true);
    if(geographicLoad)return geographicLoad;
    geographicLoad=new Promise(resolve=>{
      const script=document.createElement('script');
      script.src='./assets/lanna-world-place-index.js';script.async=true;
      const timer=setTimeout(()=>finish(false),12000);
      function finish(ok){
        clearTimeout(timer);script.onload=script.onerror=null;script.remove();resolve(ok);
      }
      script.onload=()=>finish(!!(globalThis.LannaWorldCountries&&globalThis.LannaWorldCities));
      script.onerror=()=>finish(false);
      document.head.append(script);
    }).then(ok=>{if(!ok)geographicLoad=null;return ok;});
    return geographicLoad;
  }
  let editorIndexSource=null,editorIndex=[];
  function editorCityMatches(value){
    const [city,country]=value.split(',',2).map(norm),table=globalThis.LannaWorldCities;
    if(table!==editorIndexSource||!editorIndex.length){
      editorIndexSource=table;editorIndex=[];
      for(const [country,entries] of Object.entries(table||{}))
        for(const [name,alias,lat,lng] of entries)editorIndex.push({country,name,lat,lng,n:norm(name),a:norm(alias)});
      for(const [n,p] of bankCities)editorIndex.push({...p,n,a:'',country:'IT'});
    }
    const countries=country?new Set([...new Set(editorIndex.map(x=>x.country))].filter(c=>norm(c)===country||norm(localCountryName(c)).startsWith(country))):null;
    const hit=editorIndex.filter(x=>(x.n.startsWith(city)||x.a.startsWith(city))&&(!countries||countries.has(x.country)));
    hit.sort((a,b)=>Number(b.n===city||b.a===city)-Number(a.n===city||a.a===city)||Number(b.n.startsWith(city))-Number(a.n.startsWith(city))||a.n.length-b.n.length||a.name.localeCompare(b.name)||a.country.localeCompare(b.country));
    const out=[];
    for(const x of hit){
      if(out.some(y=>y.n===x.n&&y.country===x.country&&Math.abs(y.lat-x.lat)<.015&&Math.abs(y.lng-x.lng)<.015))continue;
      out.push(x);if(out.length===8)break;
    }
    return out;
  }
  let municipalityLoad=null;
  function loadMunicipalities(){
    if(municipalityLoad)return municipalityLoad;
    municipalityLoad=(async()=>{
      const controller=typeof AbortController==='function'?new AbortController():null;
      const timeout=controller?setTimeout(()=>controller.abort(),12000):0;
      try{
        const response=await fetch('./assets/lanna-italy-municipalities.json',{credentials:'same-origin',redirect:'error',signal:controller?.signal});
        if(!response.ok)throw Error('Municipality index unavailable');
        const rows=await response.json();
        if(!Array.isArray(rows)||rows.length!==7894)throw Error('Invalid municipality index');
        const names=new Map(),provinces=new Set();
        for(const [name,province,lat,lng,alt] of rows){
          if(typeof name!=='string'||!name||!(/^[A-Z]{2}$/.test(province))||!finite(lat,35,48)||!finite(lng,6,19))throw Error('Invalid municipality');
          const row={name,province,lat,lng};provinces.add(province.toLowerCase());
          for(const key of new Set([norm(name),norm(alt)].filter(Boolean))){
            if(!names.has(key))names.set(key,[]);
            names.get(key).push(row);
          }
        }
        return {names,provinces};
      }finally{if(timeout)clearTimeout(timeout);}
    })().catch(error=>{municipalityLoad=null;throw error;});
    return municipalityLoad;
  }
  function italianCandidate(parsed,index,allowMention=true){
    const tokens=parsed.tokens.slice();
    let province=parsed.province;
    if(!province&&tokens.length>1&&index.provinces.has(tokens.at(-1)))province=tokens.pop();
    for(let n=Math.min(10,tokens.length-1);n>0;n--){
      const hits=index.names.get(tokens.slice(-n).join(' '));
      if(!hits)continue;
      const applicable=province?hits.filter(x=>x.province.toLowerCase()===province):hits;
      return applicable.length===1?applicable[0]:null;
    }
    return allowMention?soleCityMention(tokens,'IT',key=>{
      const hits=index.names.get(key);
      if(!hits)return undefined;
      const applicable=province?hits.filter(x=>x.province.toLowerCase()===province):hits;
      return applicable.length===1?applicable[0]:applicable.length?null:undefined;
    }):null;
  }
  async function analyzeMunicipalities(items,isActive=()=>true){
    const index=await loadMunicipalities(),found=new Set();
    let movements=0;
    for(let i=0;i<items.length;i++){
      if(i&&i%180===0)await new Promise(r=>setTimeout(r,0));
      if(!isActive())break;
      const item=items[i], existing=effectiveMapPlace(item);
      const saved=clean(item.locationMapTest);
      if(item.locationMapTest!=null&&saved?.source!=='label')continue;
      const parsed=parseCardPlace(item.desc);
      if(parsed?.country!=='IT')continue;
      // A municipality listed at the address suffix can correct a previous
      // inferred shorter name. Never move a saved point or override it with a
      // weaker interior mention.
      const hadPoint=existing&&existing.source!=='label';
      const candidate=italianCandidate(parsed,index,!hadPoint);
      if(!candidate||!compatibleLabel(saved,candidate.name,'IT'))continue;
      if(hadPoint&&existing.city===candidate.name&&existing.country==='IT')continue;
      const place={source:'city',city:candidate.name,name:candidate.name+', '+localCountryName('IT'),lat:candidate.lat,lng:candidate.lng,country:'IT',approximate:true,municipalArea:true};
      analyzedMunicipalities.set(item,{desc:item.desc,saved:JSON.stringify(saved),place});
      found.add(candidate.name+'|'+candidate.province);movements++;
    }
    return {cities:found.size,movements};
  }
  async function movementPlace(item){
    if(!item||typeof item!=='object')return null;
    const saved=clean(item.locationMapTest);
    if(saved&&saved.source!=='city'&&saved.source!=='label')return saved;
    await loadGeographicIndex();
    return effectiveMapPlace(item);
  }
  let mapDialog;
  function countryColor(code){
    const fixed={IT:'#075db4',FR:'#12674f',ES:'#a94715',JP:'#6b4398',GB:'#974260',DE:'#806014'};
    if(fixed[code])return fixed[code];
    if(!code)return '#3b5370';
    const palette=['#14667b','#693c91','#9a382b','#526725','#244d94','#72501a','#8e3766','#225c4f'];
    let hash=0;for(const c of code)hash=(Math.imul(hash,37)+c.charCodeAt(0))>>>0;
    return palette[hash%palette.length];
  }
  function openMap({rows,year,years=[year],banks=[],trigger,edit,commit,initial}){
    if(mapDialog?.open)return;
    const d=make('dialog',null,'lsm-dialog');
    d.setAttribute('aria-labelledby','lsm-title');
    mapDialog=d;
    const panel=make('div',null,'lsm-panel');
    const bar=make('header',null,'lsm-bar');
    const header=make('div');const title=make('h2',t('Mappa Movimenti','Transaction map'));title.id='lsm-title';
    const scope=make('p',null,'lsm-note');
    header.append(title,scope);
    bar.append(header,button(t('Chiudi','Close'),()=>d.close()));
    const tools=make('div',null,'lsm-filter');
    const yearLabel=make('label',t('Anno','Year'));
    const yearSelect=make('select',null,'form-input');yearSelect.setAttribute('aria-label',t('Anno','Year'));
    const requestedYear=String(initial?.year||'');
    const chosenYear=/^(?:19|20|21)\d{2}$/.test(requestedYear)?Number(requestedYear):null;
    const startPlace=initial?.city;
    const startAtCity=Number.isFinite(startPlace?.lat)&&Number.isFinite(startPlace?.lng);
    const allYears=make('option',t('Tutti gli anni','All years'));allYears.value='';yearSelect.append(allYears);
    [...new Set([year,...years,chosenYear])].filter(y=>Number.isInteger(y)&&y>=1900&&y<2200).sort((a,b)=>b-a).forEach(y=>{
      const option=make('option',String(y));option.value=String(y);yearSelect.append(option);
    });
    yearSelect.value=chosenYear===null?'':String(chosenYear);yearLabel.append(yearSelect);
    const lab=make('label',t('Categoria','Category'));
    const cat=make('select',null,'form-input');cat.setAttribute('aria-label',t('Categoria','Category'));
    function filter(label,choices){
      const host=make('label',label), select=make('select',null,'form-input');
      select.setAttribute('aria-label',label);
      for(const [value,name] of choices){const option=make('option',name);option.value=value;select.append(option);}
      host.append(select);return {host,select};
    }
    const months=Array.from({length:12},(_,m)=>[String(m+1).padStart(2,'0'),new Intl.DateTimeFormat(t('it-IT','en-IE'),{month:'long',timeZone:'UTC'}).format(new Date(Date.UTC(2020,m,1)))]);
    const monthFilter=filter(t('Mese','Month'),[['',t('Tutti i mesi','All months')],...months]);
    const bankFilter=filter(t('Conto','Account'),[['',t('Tutti i conti','All accounts')],...banks]);
    lab.append(cat);tools.append(yearLabel,lab,monthFilter.host);
    if(banks.length)tools.append(bankFilter.host);
    const nearby=startAtCity&&initial.near===true;
    const countryScope=Object.hasOwn(globalThis.LannaWorldCountries||{},initial?.country||'')?initial.country:'';
    const nearbyLabel=nearby?startPlace.name+' · '+t('entro '+nearbyKm+' km','within '+nearbyKm+' km'):countryScope?localCountryName(countryScope):'';
    const scopeRows=()=>{
      const scoped=rows(Number(yearSelect.value),monthFilter.select.value,bankFilter.select.value);
      if(nearby)return scoped.filter(({item})=>withinCityRadius(effectiveMapPlace(item),startPlace));
      if(countryScope)return scoped.filter(({item})=>movementMapCountry(item,effectiveMapPlace(item))===countryScope);
      return scoped;
    };
    const scopeNames=()=>[nearbyLabel,yearSelect.selectedOptions[0]?.textContent,monthFilter.select.selectedOptions[0]?.textContent,bankFilter.select.selectedOptions[0]?.textContent].filter(Boolean);
    function refreshCategories(){
      const old=cat.value, all=make('option',t('Tutte le categorie','All categories'));all.value='';
      cat.replaceChildren(all);
      const categories=[...new Set(scopeRows().map(({item})=>item.category).filter(Boolean))].sort((a,b)=>a.localeCompare(b));
      categories.forEach(k=>{const o=make('option',globalThis.LannaLocale?.text?.(k)||k);o.value=k;cat.append(o);});
      if(categories.includes(old))cat.value=old;
      scope.textContent=scopeNames().filter(Boolean).join(' · ');
    }
    refreshCategories();
    let reportOverlay=null,reportBusy=false;
    const reportButton=button(t('Report PDF','PDF report'),async()=>{
      if(reportBusy||reportOverlay)return;
      const visible=scopeRows().filter(({item})=>!cat.value||item.category===cat.value);
      if(!visible.length)return;
      const filters=[nearbyLabel,yearSelect.value?t('Anno ','Year ')+yearSelect.value:yearSelect.selectedOptions[0]?.textContent,monthFilter.select.selectedOptions[0]?.textContent,cat.selectedOptions[0]?.textContent,bankFilter.select.selectedOptions[0]?.textContent];
      reportBusy=true;reportButton.disabled=true;
      feedback.textContent=t('Preparazione del PDF…','Preparing the PDF…');
      try{
        if(!await loadMapReport())throw Error('Local report module unavailable');
        if(!d.open||!d.isConnected)return;
        const rows=visible.map(({item})=>{
          const place=effectiveMapPlace(item), country=movementMapCountry(item,place);
          const title=String(place?.name||'').trim();
          let city=place?.city||'';
          if(!city&&place?.precision!=='country'&&place?.precision!=='region'&&country){
            const name=title.replace(/, [^,]+$/,'');
            const local=bankCities.get(norm(name));
            const candidate=(globalThis.LannaWorldCities?automaticIndex(country,globalThis.LannaWorldCities).get(norm(name)):null)||(country==='IT'?local:null);
            if(candidate)city=candidate.name;
          }
          return {amount:item.amount,country,countryName:country?localCountryName(country):'',city,municipalArea:place?.municipalArea===true,
            point:Number.isFinite(place?.lat)&&Number.isFinite(place?.lng)?{lat:place.lat,lng:place.lng,name:city||title}:null};
        });
        reportOverlay=await globalThis.LannaMapReport.preview({rows,filters},
          {host:d,onlineImagery:satelliteEnabled,isActive:()=>d.open&&d.isConnected,onClose:()=>{reportOverlay=null;panel.hidden=false;reportButton.focus();}});
        if(reportOverlay)panel.hidden=true;
        feedback.textContent='';
      }catch(_){
        if(!d.isConnected)return;
        feedback.textContent=t('Non riesco a generare il PDF. Prova con un filtro più ristretto.','Could not generate the PDF. Try narrowing the filters.');
        feedback.focus({preventScroll:true});
      }finally{reportBusy=false;reportButton.disabled=indexLoading||!scopeRows().some(({item})=>!cat.value||item.category===cat.value);}
    },'mini-btn lsm-primary lsm-pdf');
    const details=make('p',null,'lsm-note lsm-visually-hidden');details.setAttribute('role','status');
    const actions=make('div',null,'lsm-bulk');
    const feedback=make('p',null,'lsm-note');feedback.setAttribute('role','status');feedback.tabIndex=-1;
    const mapHost=make('div',null,'lsm-canvas');
    const result=make('section',null,'lsm-results');result.id='lsm-movement-list';
    let indexLoading=!globalThis.LannaWorldCountries;
    const indexStatus=make('p',null,'lsm-note');indexStatus.setAttribute('role','status');
    const summary=make('div',null,'lsm-summary-grid');
    function counter(it,en,kind){
      const label=t(it,en),b=button('',()=>{listMode=kind;openList(b);},'lsm-counter lsm-counter-'+kind);
      const n=make('strong','0');b.append(n,make('span',label),make('i','›'));
      return {b,n,label};
    }
    const shown=counter('Movimenti sulla mappa','Transactions on the map','mapped');
    const unmatched=counter('Non riconosciuti','Unrecognised','unknown');
    summary.append(shown.b,unmatched.b);
    const searchWrap=make('div',null,'lsm-city-search');
    const citySearch=make('input',null,'form-input');
    citySearch.type='search';citySearch.placeholder=t('Cerca una città','Search for a city');citySearch.setAttribute('aria-label',citySearch.placeholder);citySearch.autocomplete='off';citySearch.maxLength=80;
    if(startAtCity)citySearch.value=startPlace.name+', '+localCountryName(startPlace.country);
    const searchResults=make('div',null,'lsm-city-results');searchResults.hidden=true;
    const searchLabel=make('span','⌕','lsm-search-icon');searchLabel.setAttribute('aria-hidden','true');
    searchWrap.append(searchLabel,citySearch,searchResults);
    const legend=make('section',null,'lsm-country-legend');legend.hidden=true;
    const legendTitle=make('h3',t('Paesi per numero di movimenti','Countries by number of transactions'));
    legendTitle.id='lsm-country-order-title';legend.setAttribute('aria-labelledby',legendTitle.id);
    const legendItems=make('div',null,'lsm-country-items');
    legend.append(legendTitle,legendItems);
    let analyzing=false,analysisGeneration=0;
    const analysisFeedback=make('p',null,'lsm-note lsm-analysis-feedback');analysisFeedback.setAttribute('role','status');
    const analyzeButton=button(t('Analizza luoghi','Analyse places'),async()=>{
      if(analyzing||indexLoading||!d.open)return;
      const visible=scopeRows().filter(({item})=>!cat.value||item.category===cat.value);
      if(!visible.length)return;
      const generation=++analysisGeneration;
      analyzing=true;analyzeButton.disabled=true;
      analysisFeedback.textContent=t('Analisi delle causali in corso…','Analysing transaction descriptions…');
      try{
        const found=await analyzeMunicipalities(visible.map(({item})=>item),()=>d.open&&generation===analysisGeneration);
        if(!d.open||generation!==analysisGeneration)return;
        draw(true);
        analysisFeedback.textContent=found.movements?t('Comuni trovati: '+found.cities+' · Movimenti aggiunti alla mappa: '+found.movements+'. Posizioni approssimative.','Municipalities found: '+found.cities+' · Transactions added to the map: '+found.movements+'. Approximate locations.'):t('Nessuna nuova città nei movimenti dei filtri attivi.','No new cities found in the selected transactions.');
      }catch(_){
        if(!d.open||generation!==analysisGeneration)return;
        analysisFeedback.textContent=t('Elenco dei comuni non disponibile. Riprova con una connessione.','Municipality index unavailable. Try again online.');
      }finally{
        analyzing=false;
        if(d.open)analyzeButton.disabled=indexLoading||!scopeRows().some(({item})=>!cat.value||item.category===cat.value);
      }
    },'mini-btn lsm-primary lsm-analyze');
    const filterBar=make('div',null,'lsm-filterbar'),filterActions=make('div',null,'lsm-filterbar-actions');
    filterActions.append(analyzeButton,reportButton);
    filterBar.append(make('h3',t('Filtri','Filters')),filterActions);
    result.hidden=true;
    panel.append(bar,summary,details,searchWrap,indexStatus,mapHost,legend,filterBar,analysisFeedback,tools,actions,feedback,result);
    d.append(panel);document.body.append(d);
    const v=make('div',null,'lsm-map-canvas lsm-satellite');
    v.setAttribute('role','group');
    v.setAttribute('aria-label',t('Mappa satellitare con strade e punti delle spese','Satellite map with roads and spending markers'));
    const mapMessage=make('p',null,'lsm-note');mapMessage.setAttribute('role','status');
    const credit=make('div',null,'lsm-map-credit');
    function creditLink(label,href){
      const a=make('a',label);a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a;
    }
    const attribution=creditLink('EOxCloudless','https://cloudless.eox.at/');
    attribution.title=t('EOX riceve la zona inquadrata e l’indirizzo IP, non i dati dei movimenti.','EOX receives the visible area and IP address, not transaction details.');
    const satelliteCredit=make('div');
    satelliteCredit.append(attribution,document.createTextNode(' by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017) · '),creditLink('CC BY 4.0','https://creativecommons.org/licenses/by/4.0/'));
    const otherCredits=make('div');
    otherCredits.append(creditLink('© OpenStreetMap contributors','https://www.openstreetmap.org/copyright'),document.createTextNode(' · '),creditLink('Rendering © EOX / MapServer','https://maps.eox.at/'),document.createTextNode(' · '),creditLink('GeoNames','https://www.geonames.org/export/'),document.createTextNode(' · '),creditLink('ISTAT · CC BY 4.0','./licenze/COMUNI-ISTAT.txt'));
    credit.append(satelliteCredit,otherCredits);
    let satelliteEnabled=false;
    const mode=button(t('Immagini online','Online imagery'),()=>{if(satelliteEnabled)disableSatellite();else enableSatellite();},'mini-btn lsm-map-retry');
    mode.setAttribute('aria-pressed','false');
    const retry=button(t('Ricarica','Reload'),()=>{if(satelliteEnabled){satellite?.redraw();roads?.redraw();}},'mini-btn lsm-map-retry');
    retry.hidden=true;
    mapHost.append(v,mapMessage,mode,retry);
    let activeCluster=null, activeTitle='',activeCountry='',listMode='',returnFocus=null,limitRows=40,pending=false,groups=[];
    let map=null, satellite=null, roads=null, markerLayer=null, currentPoints=[], currentLabels=[], currentUnknown=[], resizeObserver=null, tileTimer, living=true;
    const clampLat=lat=>Math.max(-85.05112878,Math.min(85.05112878,lat));
    const longitude=(lng,mid)=>lng+360*Math.round((mid-lng)/360);
    let searchTimer, focusTimer, searchIndex=null, searched=startAtCity;
    const localMapNote=()=>t('Mappa locale: sfondo mondiale a bassa risoluzione. I punti restano visibili.','Local map: low-resolution world background. Markers remain visible.');
    function hideSearch(){searchResults.replaceChildren();searchResults.hidden=true;}
    function showCitySuggestions(){
      const [rawCity,rawCountry]=citySearch.value.split(',',2);
      const query=norm(rawCity),countryQuery=norm(rawCountry);
      hideSearch();
      if(query.length<2||indexLoading||!globalThis.LannaWorldCities)return;
      if(!searchIndex){
        searchIndex=[];
        for(const [country,entries] of Object.entries(globalThis.LannaWorldCities)){
          for(const [name,alias,lat,lng] of entries)searchIndex.push({country,name,lat,lng,n:norm(name),a:norm(alias)});
        }
        for(const [key,place] of bankCities)searchIndex.push({country:'IT',name:place.name,lat:place.lat,lng:place.lng,n:key,a:''});
      }
      const places=new Set(currentPoints.map(r=>Math.round(r.place.lat*1000)+':'+Math.round(r.place.lng*1000)));
      const candidates=searchIndex;
      const weight=r=>places.has(Math.round(r.lat*1000)+':'+Math.round(r.lng*1000))?0:1;
      const results=candidates.filter(r=>(r.n.startsWith(query)||r.a.startsWith(query))&&(!countryQuery||r.country.toLowerCase()===countryQuery||norm(localCountryName(r.country)).startsWith(countryQuery)));
      results.sort((a,b)=>((a.n===query||a.a===query)?0:1)-((b.n===query||b.a===query)?0:1)
          || weight(a)-weight(b) || Number(!a.n.startsWith(query))-Number(!b.n.startsWith(query))
          || a.n.length-b.n.length || a.name.localeCompare(b.name) || a.country.localeCompare(b.country));
      const used=new Set();
      for(const r of results){
        const name=r.name+', '+localCountryName(r.country);
        const key=name+'|'+r.lat+'|'+r.lng;
        if(used.has(key))continue;
        used.add(key);
        const b=button(name,()=>{
          citySearch.value=name;searched=true;hideSearch();closeList();
          map?.setView([clampLat(r.lat),r.lng],10,{animate:false});
          citySearch.blur();
        },'mini-btn lsm-city-hit');
        searchResults.append(b);
        if(used.size===7)break;
      }
      if(!used.size)searchResults.append(make('p',t('Nessuna città trovata','No city found'),'lsm-note'));
      searchResults.hidden=false;
    }
    citySearch.addEventListener('input',()=>{
      clearTimeout(searchTimer);hideSearch();
      if(!citySearch.value.trim()&&searched){searched=false;fitPoints();}
      searchTimer=setTimeout(showCitySuggestions,150);
    });
    citySearch.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!searchResults.hidden){e.preventDefault();e.stopPropagation();hideSearch();}
      if(e.key==='ArrowDown'&&!searchResults.hidden){e.preventDefault();searchResults.querySelector('button')?.focus();}
      if(e.key==='Enter'&&!searchResults.hidden){e.preventDefault();searchResults.querySelector('button')?.click();}
    });
    searchWrap.addEventListener('focusout',e=>{clearTimeout(focusTimer);if(!searchWrap.contains(e.relatedTarget))focusTimer=setTimeout(()=>{if(living&&!searchWrap.contains(document.activeElement))hideSearch();},180);});
    function fitPoints(){
      if(!map)return;
      if(!currentPoints.length){map.setView([15,0],1,{animate:false});return;}
      const sorted=currentPoints.map(m=>(m.place.lng+360)%360).sort((a,b)=>a-b);
      let cut=sorted[0],maxGap=-1;
      sorted.forEach((value,i)=>{const next=sorted[(i+1)%sorted.length],gap=next+(i===sorted.length-1?360:0)-value;if(gap>maxGap){cut=next;maxGap=gap;}});
      const coords=currentPoints.map(({place:p})=>{const x=(p.lng+360)%360;return [clampLat(p.lat),x<cut?x+360:x];});
      map.fitBounds(coords,{padding:[34,28],maxZoom:12,animate:false});
    }
    function renderMarkers(){
      if(!map||!markerLayer)return;
      markerLayer.clearLayers();
      v.dataset.zoom=String(map.getZoom());
      const center=map.getCenter();
      v.dataset.center=center.lat.toFixed(5)+','+center.lng.toFixed(5);
      const clusters=new Map(),size=map.getSize();
      for(const row of currentPoints){
        const ll=[clampLat(row.place.lat),longitude(row.place.lng,center.lng)];
        const p=map.latLngToContainerPoint(ll);
        if(p.x<-18||p.y<-18||p.x>size.x+18||p.y>size.y+18)continue;
        const pixel=map.project(ll),key=(row.country||'')+':'+Math.floor(pixel.x/39)+':'+Math.floor(pixel.y/39);
        if(!clusters.has(key))clusters.set(key,{ll,rows:[]});
        clusters.get(key).rows.push(row);
      }
      for(const {ll,rows} of clusters.values()){
        const place=rows[0].place, code=rows[0].country, country=code?localCountryName(code):'';
        const location=rows.length>1?t('Spese in quest’area: ','Expenses in this area: ')+rows.length:positionName(place)+(place.approximate||place.precision==='region'?t(' · posizione approssimativa',' · approximate location'):'');
        const selected=listMode==='cluster'&&rows.some(r=>activeCluster?.includes(r.idx));
        const btn=button(String(rows.length),()=>{
          activeCluster=rows.map(r=>r.idx);listMode='cluster';
          activeTitle=(rows.length>1&&country?country:positionName(place))+' · '+t(rows.length+(rows.length===1?' movimento':' movimenti'),rows.length+(rows.length===1?' transaction':' transactions'));
          openList(btn);
        },'lsm-marker'+(selected?' lsm-marker-selected':''));
        btn.style.setProperty('--pin-color',countryColor(code));
        btn.title=location;btn.setAttribute('aria-label',location+(rows.length>1&&country?' · '+country:''));
        btn.setAttribute('aria-pressed',String(selected));
        L.DomEvent.disableClickPropagation(btn);
        const face=make('div',null,'lsm-marker-face');face.append(btn);
        if(country&&map.getZoom()<=7)face.append(make('span',country,'lsm-marker-country'));
        L.marker(ll,{keyboard:false,icon:L.divIcon({html:face,className:'lsm-satellite-marker',iconSize:[34,34],iconAnchor:[17,17]})}).addTo(markerLayer);
      }
    }
    function installDesktopGestures(){
      const fine=()=>window.matchMedia('(any-pointer: fine)').matches;
      let startZoom=null,startPoint=null;
      // Safari's desktop trackpad pinch is a GestureEvent, unlike the events
      // Leaflet receives from a touch screen or from Chromium trackpads.
      v.addEventListener('gesturestart',event=>{
        if(!fine())return;
        event.preventDefault();
        startZoom=map.getZoom();
        const p=map.mouseEventToContainerPoint(event),size=map.getSize();
        startPoint=Number.isFinite(p.x)&&Number.isFinite(p.y)&&p.x>=0&&p.x<=size.x&&p.y>=0&&p.y<=size.y?p:size.divideBy(2);
      },{passive:false});
      v.addEventListener('gesturechange',event=>{
        if(startZoom===null)return;
        event.preventDefault();
        if(!Number.isFinite(event.scale)||event.scale<=0)return;
        const z=Math.max(map.getMinZoom(),Math.min(map.getMaxZoom(),Math.round((startZoom+Math.log2(event.scale))*4)/4));
        if(z!==map.getZoom())map.setZoomAround(startPoint,z,{animate:false});
      },{passive:false});
      v.addEventListener('gestureend',event=>{
        if(startZoom===null)return;
        event.preventDefault();startZoom=null;startPoint=null;
      },{passive:false});
      // A pinch over filters must not zoom the browser page. Ordinary scrolling
      // outside the actual map is left alone, as are browser keyboard controls.
      d.addEventListener('wheel',event=>{if(fine()&&event.ctrlKey&&!v.contains(event.target))event.preventDefault();},{passive:false});
      for(const type of ['gesturestart','gesturechange','gestureend']){
        d.addEventListener(type,event=>{if(fine()&&!v.contains(event.target))event.preventDefault();},{passive:false});
      }
    }
    function createSatellite(){
      if(map||!globalThis.L)return;
      map=L.map(v,{zoomControl:false,attributionControl:false,minZoom:0,maxZoom:satelliteMaxZoom,bounceAtZoomLimits:false,zoomSnap:.25,zoomDelta:1,touchZoom:true,scrollWheelZoom:true,keyboard:true,dragging:true});
      if(startAtCity)map.setView([clampLat(startPlace.lat),startPlace.lng],10,{animate:false});
      else map.setView([15,0],1,{animate:false});
      markerLayer=L.layerGroup().addTo(map);
      const pane=map.createPane('lsmLocalWorld');pane.style.zIndex='190';pane.style.pointerEvents='none';
      for(let wrap=-2;wrap<=2;wrap++)L.imageOverlay('./assets/lanna-map-report-world.jpg',[[-85.05112878,-180+360*wrap],[85.05112878,180+360*wrap]],{pane:'lsmLocalWorld',interactive:false,alt:t('Sfondo mondiale locale','Local world background')}).addTo(map);
      if(!startAtCity)fitPoints();
      v.append(credit);
      L.DomEvent.disableClickPropagation(credit);
      map.on('moveend',renderMarkers);
      installDesktopGestures();
      if(globalThis.ResizeObserver){resizeObserver=new ResizeObserver(()=>{if(living&&v.clientWidth&&v.clientHeight)map?.invalidateSize({pan:false});});resizeObserver.observe(v);}
      mapMessage.textContent=localMapNote();
    }
    function disableSatellite(){
      satelliteEnabled=false;clearTimeout(tileTimer);retry.hidden=true;
      if(satellite){satellite.off();map?.removeLayer(satellite);satellite=null;}
      if(roads){roads.off();map?.removeLayer(roads);roads=null;}
      mode.textContent=t('Immagini online','Online imagery');mode.setAttribute('aria-pressed','false');mapMessage.textContent=localMapNote();
    }
    function enableSatellite(){
      if(!map||satelliteEnabled)return;
      if(navigator.onLine===false){mapMessage.textContent=t('Internet non disponibile. Mappa locale attiva.','Internet unavailable. Local map active.');return;}
      if(!window.confirm(t('Le immagini online inviano al fornitore la zona visualizzata e l’indirizzo IP, non gli importi. Continuare?','Online imagery sends the visible area and IP address to the provider, not amounts. Continue?')))return;
      satelliteEnabled=true;mode.textContent=t('Torna alla mappa locale','Return to local map');mode.setAttribute('aria-pressed','true');
      let visibleTiles=0;
      const unavailable=()=>{if(!living||!satelliteEnabled)return;retry.hidden=false;mapMessage.textContent=t('Immagini satellitari non disponibili. I movimenti restano visibili.','Satellite imagery unavailable. Transactions remain visible.');};
      satellite=L.tileLayer(tileOrigin+'/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',{maxNativeZoom:satelliteMaxZoom,maxZoom:satelliteMaxZoom,keepBuffer:1,updateWhenIdle:true,referrerPolicy:'no-referrer',className:'lsm-satellite-tiles'});
      satellite.on('tileloadstart',e=>e.tile.classList.add('lsm-tile'));
      satellite.on('loading',()=>{visibleTiles=0;retry.hidden=true;clearTimeout(tileTimer);tileTimer=setTimeout(()=>{if(!visibleTiles)unavailable();},6500);mapMessage.textContent=t('Caricamento immagini satellitari…','Loading satellite imagery…');});
      satellite.on('tileload',()=>{visibleTiles++;retry.hidden=true;clearTimeout(tileTimer);mapMessage.textContent='';});
      satellite.on('tileerror',()=>{if(!visibleTiles)unavailable();});
      satellite.on('load',()=>{if(!visibleTiles)unavailable();});
      satellite.addTo(map);
      roads=L.tileLayer(tileOrigin+'/wmts/1.0.0/overlay_bright_3857/default/g/{z}/{y}/{x}.png',{maxNativeZoom:satelliteMaxZoom,maxZoom:satelliteMaxZoom,keepBuffer:1,updateWhenIdle:true,referrerPolicy:'no-referrer',className:'lsm-road-tiles'}).addTo(map);
    }
    const onOffline=()=>{if(living&&satelliteEnabled)disableSatellite();};
    window.addEventListener('offline',onOffline);
    function draw(refit=false){
      if(!d.isConnected)return;
      const filtered=scopeRows().filter(({item})=>!cat.value||item.category===cat.value);
      const arr=filtered.map(o=>{const place=effectiveMapPlace(o.item);const country=movementMapCountry(o.item,place);return {...o,place,country};});
      const mapped=arr.filter(r=>r.place?.source&&r.place.source!=='label');
      const labels=arr.filter(r=>r.place?.source==='label');
      const countryOnly=labels.filter(r=>r.place.precision==='country').length;
      groups=townGroups(filtered,'',true);
      const proposals=groups.flatMap(g=>g.rows);
      reportButton.disabled=reportBusy||indexLoading||!arr.length;analyzeButton.disabled=analyzing||indexLoading||!arr.length;
      const proposalIds=new Set(proposals.map(r=>r.idx));
      currentUnknown=arr.filter(r=>!r.place&&!proposalIds.has(r.idx));
      const missing=currentUnknown.length;
      for(const [counter,n] of [[shown,mapped.length],[unmatched,missing]]){counter.n.textContent=String(n);counter.b.disabled=indexLoading||!n;counter.b.setAttribute('aria-label',n+' '+counter.label);counter.b.setAttribute('aria-controls',result.id);}
      const total=mapped.reduce((sum,r)=>sum+Math.round(Math.abs(Number(r.item.amount)||0)*100),0)/100;
      details.textContent=t('Sulla mappa: ','On map: ')+mapped.length+' · '+eur(total)+' · '+t('Solo nome: ','Name only: ')+(labels.length-countryOnly)+(countryOnly?' · '+t('Solo Paese: ','Country only: ')+countryOnly:'')+' · '+t('Da aggiungere: ','Ready to add: ')+proposals.length+' · '+t('Non riconosciute: ','Unrecognised: ')+missing;
      actions.replaceChildren();
      if(!indexLoading&&proposals.length&&commit){
        const add=button(t('Aggiungi tutte le posizioni','Add all locations'),()=>{
          const hasRegion=groups.some(g=>g.place.precision==='region');
          const confirmation=hasRegion?t('Aggiungi una posizione approssimativa per '+proposals.length+(proposals.length===1?' movimento':' movimenti')+'? Non è l’indirizzo del negozio.','Add an approximate location for '+proposals.length+(proposals.length===1?' transaction':' transactions')+'? This is not the store address.'):t('Aggiungi il centro del comune a '+proposals.length+' movimenti dei filtri attuali? Non è l’indirizzo del negozio.','Add the town centre to '+proposals.length+' transactions in the current filters? This is not the store address.');
          actions.replaceChildren(make('p',confirmation,'lsm-note'));
          const confirm=button(t('Conferma','Confirm'),async()=>{
            if(pending)return;
            pending=true;yearSelect.disabled=cat.disabled=monthFilter.select.disabled=bankFilter.select.disabled=confirm.disabled=cancel.disabled=true;
            feedback.textContent=t('Salvataggio in corso…','Saving…');
            let count=null;
            try{count=await commit(proposals);}catch(_){}
            pending=false;yearSelect.disabled=cat.disabled=monthFilter.select.disabled=bankFilter.select.disabled=false;
            if(!d.isConnected||!d.open)return;
            closeList();draw(true);
            feedback.textContent=count===null?t('Salvataggio non verificato. Controlla le posizioni prima di riprovare.','Save not verified. Check locations before retrying.'):
              count?t('Posizioni aggiunte: ','Locations added: ')+count:t('Nessuna nuova posizione da aggiungere.','No new locations to add.');
            feedback.focus({preventScroll:true});
          },'mini-btn lsm-primary');
          const cancel=button(t('Annulla','Cancel'),()=>{draw();actions.querySelector('button')?.focus();});
          actions.append(cancel,confirm);confirm.focus();
        },'mini-btn lsm-primary');
        actions.append(button(t('Luoghi da verificare','Places to review')+' · '+proposals.length,e=>{listMode='suggestions';openList(e.currentTarget);}),add);
      }
      currentPoints=mapped;currentLabels=labels;
      createSatellite();
      if(map){if(refit&&!searched)fitPoints();renderMarkers();}
      else mapMessage.textContent=t('Mappa satellitare non disponibile.','Satellite map unavailable.');
      renderLegend(mapped,labels);
      renderCurrentList();
    }
    function closeList(refocus=false){
      listMode='';activeCluster=null;activeCountry='';activeTitle='';
      result.hidden=true;result.replaceChildren();
      if(refocus){const target=returnFocus?.isConnected?returnFocus:shown.b.disabled?citySearch:shown.b;target?.focus();}
      renderMarkers();
    }
    function openList(source){
      returnFocus=source;limitRows=40;
      renderCurrentList();renderMarkers();
      result.querySelector('h3')?.focus({preventScroll:true});
      result.scrollIntoView({block:'start',behavior:'instant'});
    }
    function renderCurrentList(){
      result.replaceChildren();
      result.hidden=!listMode;
      if(!listMode)return;
      const title=activeTitle||(listMode==='unknown'?t('Movimenti non riconosciuti','Unrecognised transactions'):listMode==='suggestions'?t('Luoghi suggeriti dalla causale','Places suggested from descriptions'):listMode==='labels'?t('Luoghi senza coordinate','Named places without coordinates'):t('Spese sulla mappa','Expenses on the map'));
      const h=make('h3',title);h.tabIndex=-1;
      const head=make('header',null,'lsm-list-head');
      head.append(h,button(t('Chiudi elenco','Close list'),()=>closeList(true)));
      result.append(head);
      const entries=listMode==='unknown'?currentUnknown:listMode==='cluster'?currentPoints.filter(r=>activeCluster?.includes(r.idx)):listMode==='labels'?currentLabels.filter(r=>r.place.precision!=='country'):listMode==='country'?[...currentPoints,...currentLabels].filter(r=>r.country===activeCountry):currentPoints;
      if(listMode==='suggestions'){
        result.append(make('p',t('Sono luoghi approssimativi, non indirizzi dei negozi.','These are approximate places, not store addresses.'),'lsm-note'));
        for(const group of groups.slice(0,limitRows)){
          const [row]=group.rows;
          const card=make('article',null,'lsm-result');
          const copy=make('div');copy.append(make('strong',positionName(group.place)));
          if(group.place.precision==='region')copy.append(make('span',t('Posizione approssimativa','Approximate location'),'lsm-note'));
          copy.append(make('span',row.item.desc,'lsm-note'));
          if(group.rows.length===1){copy.append(make('span',fmtDate(row.item.date),'lsm-note'));card.append(copy,button(t('Verifica luogo','Check place'),()=>{d.close();edit?.(row.idx);}));}
          else{copy.append(occurrences(group.rows));card.append(copy);}
          result.append(card);
        }
        more(groups.length);
        return;
      }
      const byPlace=new Map();
      for(const row of entries){
        const desc=norm(row.item.desc),p=row.place;
        const key=desc?JSON.stringify([desc,p?.source,p?.name,p?.lat,p?.lng,p?.precision]):row.idx;
        if(!byPlace.has(key))byPlace.set(key,[]);
        byPlace.get(key).push(row);
      }
      for(const group of [...byPlace.values()].slice(0,limitRows)){
        const [row]=group,p=row.place;
        const desc=row.item.desc||row.item.category||t('Uscita','Expense');
        const loc=p?positionName(p)+(p.precision==='country'?t(' (solo Paese)',' (country only)'):p.precision==='region'?t(' (posizione approssimativa)',' (approximate area)'):p.fromResidence?t(' (città di residenza)',' (home city)'):(p.source==='city'||p.approximate)?t(' (centro città)',' (city centre)'):''):'';
        const card=make('article',null,'lsm-result');
        const copy=make('div');
        copy.append(make('strong',desc),make('span',group.length===1?[fmtDate(row.item.date),loc].filter(Boolean).join(' · '):loc,'lsm-note'));
        if(group.length>1){copy.append(occurrences(group));card.append(copy);}
        else{
          const buttons=make('div',null,'lsm-result-actions');
          buttons.append(make('strong',eur(Math.abs(Number(row.item.amount)||0))),button(t('Modifica luogo','Edit place'),()=>{d.close();edit?.(row.idx);}));
          card.append(copy,buttons);
        }
        result.append(card);
      }
      more(byPlace.size);
    }
    function more(total){
      if(total<=limitRows)return;
      result.append(button(t('Mostra altri','Show more'),()=>{
        const oldScroll=d.scrollTop;limitRows+=40;renderCurrentList();d.scrollTop=oldScroll;
        const cards=result.querySelectorAll('article');const n=cards[Math.max(0,limitRows-40)];
        if(n){n.tabIndex=-1;n.focus({preventScroll:true});}
      }));
    }
    function occurrences(entries){
      const folding=make('details',null,'lsm-group');
      folding.append(make('summary',t(entries.length+' movimenti',entries.length+' transactions')));
      folding.addEventListener('toggle',()=>{
        if(!folding.open||folding.childElementCount>1)return;
        for(const entry of entries)folding.append(button(fmtDate(entry.item.date)+' · '+eur(Math.abs(Number(entry.item.amount)||0)),()=>{d.close();edit?.(entry.idx);}));
      });
      return folding;
    }
    function renderLegend(mapped,labels){
      legendItems.replaceChildren();
      const sets=new Map();
      for(const row of [...mapped,...labels]){
        if(!row.country)continue;const n=sets.get(row.country)||{total:0,located:0};
        n.total++;if(row.place.source!=='label')n.located++;sets.set(row.country,n);
      }
      for(const [code,n] of [...sets].sort(([a,x],[b,y])=>y.total-x.total||localCountryName(a).localeCompare(localCountryName(b),t('it','en'))||a.localeCompare(b))){
        const name=localCountryName(code),b=button(name+' '+n.total,()=>{listMode='country';activeCountry=code;activeTitle=name+(n.located?'':t(' · solo Paese',' · country only'));openList(b);},'mini-btn lsm-legend-pill');
        const swatch=make('i');swatch.style.backgroundColor=countryColor(code);swatch.setAttribute('aria-hidden','true');b.prepend(swatch);
        b.title=n.located?name:name+t(' · senza città',' · no city');
        if(!n.located){b.setAttribute('aria-label',name+' '+n.total);b.append(make('span',t('· solo Paese','· country only'),'lsm-legend-inline-note'));}
        legendItems.append(b);
      }
      const named=labels.filter(r=>r.place.precision!=='country'&&!r.country).length;
      if(named){const b=button(t('Solo nome','Name only')+' '+named,()=>{listMode='labels';openList(b);},'mini-btn lsm-legend-pill');legendItems.append(b);}
      legendTitle.textContent=sets.size?t('Paesi per numero di movimenti','Countries by number of transactions'):t('Luoghi dei movimenti','Transaction locations');
      legend.hidden=!legendItems.childElementCount;
    }
    for(const filter of [yearSelect,monthFilter.select,bankFilter.select])filter.addEventListener('change',()=>{analysisGeneration++;analysisFeedback.textContent='';closeList();citySearch.value='';hideSearch();searched=false;feedback.textContent='';refreshCategories();draw(true);});
    cat.addEventListener('change',()=>{analysisGeneration++;analysisFeedback.textContent='';closeList();citySearch.value='';hideSearch();searched=false;feedback.textContent='';draw(true);});
    d.addEventListener('cancel',e=>{if(reportOverlay){e.preventDefault();reportOverlay.querySelector('button').click();}else if(listMode){e.preventDefault();closeList(true);}});
    d.addEventListener('close',()=>{living=false;window.removeEventListener('offline',onOffline);clearTimeout(searchTimer);clearTimeout(focusTimer);clearTimeout(tileTimer);resizeObserver?.disconnect();map?.remove();d.remove();mapDialog=null;if(!document.getElementById('bankDialogC')&&trigger?.isConnected)trigger.focus({preventScroll:true});});
    d.showModal();draw(true);bar.querySelector('button').focus();
    if(typeof globalThis.L?.map!=='function'){
      mode.disabled=true;
      mapMessage.textContent=t('Caricamento mappa locale…','Loading local map…');
      loadLeaflet().then(ok=>{
        if(!living||!d.open||!d.isConnected)return;
        if(ok){draw(true);mode.disabled=!map;}
        else mapMessage.textContent=t('Mappa non disponibile. Chiudi e riapri per riprovare.','Map unavailable. Close and reopen to retry.');
      });
    }
    if(indexLoading){
      indexStatus.textContent=t('Caricamento elenco di città e Paesi…','Loading city and country index…');
      loadGeographicIndex().then(ok=>{
        if(!d.open)return;
        indexLoading=false;
        indexStatus.textContent=ok?'':t('Elenco di città e Paesi non disponibile. I luoghi già salvati restano visibili.','City and country index unavailable. Saved locations remain visible.');
        draw(ok);
      });
    }
  }
  const nearbyKm=10;
  function placeQuestion(raw){
    let text=norm(raw);
    // Let brief place-first searches use exactly the same map lookup as expense-first ones.
    const reverse=/^([\p{L} ]+?) (spese|uscite)(?: ((?:(?:nel|per il|durante il) )?(?:19|20|21)\d{2}))?$/u.exec(text);
    if(reverse&&!/^(?:spese|uscite|totale|quanto|quanti|registra|aggiungi|crea|segna|modifica|elimina|cancella)\b/u.test(text)){
      text=reverse[2]+' '+reverse[1]+(reverse[3]?' '+reverse[3]:'');
    }
    const m=/^(?:(?:nel|per il) ((?:19|20|21)\d{2}) )?(quanto(?: ho| abbiamo)? speso|quanti soldi (?:ho|abbiamo) speso|quanto ho pagato|(?:totale (?:delle )?)?(?:spese|uscite)) (.+)$/.exec(text);
    if(!m)return null;
    const prefix=/^(vicin[oa] (?:a |ad )?|nei dintorni (?:di |d )|(?:a|ad|in) )(.+)$/.exec(m[3]);
    const short=/(?:spese|uscite)$/.test(m[2]);
    if(!prefix&&!short)return null;
    const target=prefix?.[2]||m[3];
    const tail=/^(.+?) (?:(?:nel|per il|durante il) )?((?:19|20|21)\d{2})$/.exec(target);
    const q=(tail?.[1]||target).trim(),year=m[1]||tail?.[2]||'';
    if(m[1]&&tail?.[2]&&m[1]!==tail[2])return null;
    if(/\b(?:19|20|21)\d{2}\b/.test(q)||q.length<3||q.length>75||!/^\p{L}[\p{L} ]*$/u.test(q))return null;
    // Keep temporal, category and finance queries on their existing paths.
    if(/^(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|mezzogiorno|che ora|che data|totale|totali|media|medie|casa|auto|gas|luce|acqua|affitto|online|contanti|carta|carburante|ristoranti|bollette|tutte|complessive|mensili|annuali|ricorrenti|fisse|oggi|ieri|dell anno|del mese|quest|anno|ultimo|ultimi|mese|settimana|dell ultimo|delle ultime|nel|nello|nelle|negli|di|per|da|dal|con)\b/.test(q))return null;
    const categories=globalThis.lannaActionBridge?.categories?.('expense')||[];
    if(categories.some(x=>norm(x)===q)||(globalThis.lannaActionBridge?.banks?.()||[]).some(x=>norm(x.name)===q))return null;
    return {q,year,near:!!prefix&&/^(?:vicin|nei dintorni)/.test(prefix[1])};
  }
  function withinCityRadius(place,city){
    if(!finite(place?.lat,-90,90)||!finite(place?.lng,-180,180)||place.precision==='region'||place.precision==='country')return false;
    const rad=Math.PI/180;
    const a=Math.sin((place.lat-city.lat)*rad/2)**2+Math.cos(city.lat*rad)*Math.cos(place.lat*rad)*Math.sin((place.lng-city.lng)*rad/2)**2;
    return 12742*Math.asin(Math.sqrt(Math.min(1,Math.max(0,a))))<=nearbyKm;
  }
  function resolveQuestionCity(q){
    const table=globalThis.LannaWorldCities||{};
    const countries=countryNameIndex(globalThis.LannaWorldCountries||{});
    let key=q,wanted='';
    const parts=q.split(' ');
    for(let n=Math.min(6,parts.length-1);n>0;n--){
      const suffix=parts.slice(-n).join(' '),code=suffix.toUpperCase();
      if(/^[A-Z]{2}$/.test(code)&&Object.hasOwn(table,code))wanted=code;
      else wanted=countries.get(suffix)||'';
      if(wanted){key=parts.slice(0,-n).join(' ');break;}
    }
    const italian=bankCities.get(key);
    if(italian&&(!wanted||wanted==='IT')){
      const aliases=new Set([key]);
      // Match the catalogue's alternate canonical name when its centre is
      // very close to the built-in city centre, without creating a new point.
      let nearest=null,distance=.025;
      for(const rec of table.IT||[]){
        const d=Math.hypot(rec[2]-italian.lat,rec[3]-italian.lng);
        if(d<distance){nearest=rec;distance=d;}
      }
      if(nearest){aliases.add(norm(nearest[0]));if(nearest[1])aliases.add(norm(nearest[1]));}
      return [{country:'IT',name:italian.name,aliases,lat:italian.lat,lng:italian.lng}];
    }
    const matches=[];
    for(const [country,records] of Object.entries(table)){
      if(wanted&&wanted!==country)continue;
      for(const [name,alias,lat,lng] of records)if(norm(name)===key||norm(alias)===key)matches.push({country,name,lat,lng,aliases:new Set([norm(name),norm(alias),key].filter(Boolean))});
    }
    return matches;
  }
  async function resolveResidenceCity(input){
    const q=norm(input);
    if(q.length<2||q.length>110||!/^[\p{L} ]+$/u.test(q))return {reason:'missing'};
    if(!await loadGeographicIndex())return {reason:'offline'};
    const matches=resolveQuestionCity(q);
    if(matches.length!==1)return {reason:matches.length?'ambiguous':'missing'};
    const {name,country,lat,lng}=matches[0];
    return {place:{name,country,lat,lng}};
  }
  function cityRows(city,year,near){
    const all=globalThis.lannaActionBridge?.mapLocalExpenses?.()||[],country=norm(localCountryName(city.country));
    const exactName=name=>{
      const n=norm(name);
      for(const a of city.aliases)if(n===a||n===a+' '+country)return true;
      return false;
    };
    const matches=[];
    for(const row of all){
      if(year&&String(row.date||'').slice(0,4)!==year)continue;
      const place=effectiveMapPlace(row);
      if(!place)continue;
      if(city.countryOnly){
        if(movementMapCountry(row,place)!==city.country)continue;
      }else if(place.precision==='country'||place.precision==='region')continue;
      else if(near){
        if(!withinCityRadius(place,city))continue;
      }else{
        if(place.country&&place.country!==city.country)continue;
        // Exact city requests do not classify unnamed GPS points by proximity.
        if(!exactName(place.city||place.name))continue;
      }
      const cents=globalThis.LannaMoney?.cents?.(row.amount)??Math.round(Number(row.amount)*100);
      if(Number.isSafeInteger(cents))matches.push({item:row,cents:Math.abs(cents)});
    }
    return matches.sort((a,b)=>String(b.item.date||'').localeCompare(String(a.item.date||'')));
  }
  function renderCityAnswer(card,city,year,entries,near){
    const national=city.countryOnly===true;
    const label=national?city.name:city.name+', '+localCountryName(city.country)+(near?' · '+t('entro '+nearbyKm+' km','within '+nearbyKm+' km'):''),period=year||t('tutti gli anni','all years');
    card.replaceChildren(make('strong',label+' · '+period));
    const actions=make('div',null,'lanna-pa-place-actions');
    const openMapButton=button(t('Apri mappa','Open map'),()=>{
      globalThis.lannaActionBridge?.openSpendingMap?.(openMapButton,national?{year,country:city.country}:{year,city,near});
    });
    openMapButton.setAttribute('aria-haspopup','dialog');
    actions.append(openMapButton);

    if(!entries.length){
      card.append(make('p',(national?t('Nessun movimento associato a questo Paese nel periodo.','No transactions for this country in the selected period.'):near?t('Nessun movimento con posizione nei dintorni nel periodo.','No located transactions nearby in this period.'):t('Nessun movimento associato a questa città nel periodo.','No transactions for this city in the selected period.'))),actions);
      return;
    }
    let cents=0;
    for(const r of entries){cents+=r.cents;if(!Number.isSafeInteger(cents))throw Error('Invalid total');}
    card.append(make('p',eur(cents/100)+' · '+t(entries.length+(entries.length===1?' movimento':' movimenti'),entries.length+(entries.length===1?' transaction':' transactions'))));
    card.append(make('p',(national?t('Include i movimenti con il solo Paese riconosciuto, senza un punto sulla mappa.','Includes transactions identified only by country, without a map pin.'):near?t('Solo movimenti con una posizione entro '+nearbyKm+' km dal centro, anche approssimativa.','Only transactions with a location within '+nearbyKm+' km of the centre, including approximate locations.'):t('Solo movimenti con questa città riconosciuta.','Only transactions attributed to this city.')),'lsm-note'));
    const open=button(t('Vedi movimenti','View transactions'),()=>{
      const dialog=make('dialog',null,'lsm-dialog lanna-pa-place-dialog');
      const panel=make('div',null,'lsm-panel');
      const bar=make('header',null,'lsm-bar');
      const head=make('div');
      const title=make('h2',t('Movimenti · ','Transactions · ')+label);
      title.id='lanna-pa-city-movements-title';
      dialog.setAttribute('aria-labelledby',title.id);
      head.append(title,make('p',period+' · '+eur(cents/100),'lsm-note'));
      const close=button(t('Chiudi elenco','Close list'),()=>dialog.close());
      close.setAttribute('autofocus','');
      bar.append(head,close);
      const list=make('div',null,'lanna-pa-place-rows');
      list.tabIndex=0;
      let shown=0;
      const more=button(t('Mostra altri','Show more'),()=>{
        const first=addRows();
        first?.focus({preventScroll:true});
        first?.scrollIntoView({block:'nearest'});
      });
      function addRows(){
        more.remove();
        let first;
        const end=Math.min(shown+30,entries.length);
        for(;shown<end;shown++){
          const {item,cents}=entries[shown];
          const article=make('article',null,'lsm-result');
          const copy=make('div');copy.append(make('strong',String(item.desc||item.category||t('Uscita','Expense'))),make('span',fmtDate(item.date),'lsm-note'));
          article.append(copy,make('strong',eur(cents/100)));list.append(article);
          first ||= article;
        }
        if(shown<entries.length)list.append(more);
        if(first)first.tabIndex=-1;
        return first;
      }
      addRows();panel.append(bar,list);dialog.append(panel);
      dialog.addEventListener('close',()=>{dialog.remove();if(open.isConnected)open.focus({preventScroll:true});},{once:true});
      document.body.append(dialog);
      try{dialog.showModal();}catch(_){
        // Some embedded previews cannot show a native modal; keep a readable inline list.
        dialog.remove();card.append(list);open.hidden=true;
        const back=button(t('Chiudi elenco','Close list'),()=>{list.remove();open.hidden=false;open.focus();});
        list.prepend(back);list.querySelector('article')?.scrollIntoView({block:'nearest'});
      }
    });
    open.setAttribute('aria-haspopup','dialog');
    actions.prepend(open);card.append(actions);
  }
  function rentPlaceQuestion(raw){
    const q=norm(raw);
    if(!/\b(?:affitto|canone (?:di )?locazione|rent)\b/u.test(q)||
       !/\b(?:in (?:quale|quali) (?:citta|luog[oh]i?)|dove|where|which cit(?:y|ies))\b/u.test(q)||
       !/\b(?:pagato|speso|pago|pagamenti|versato|quale|quali|places|paid|which|luoghi|citta)\b/u.test(q)||
       /^(?:registra|aggiungi|crea|segna|modifica|elimina|cancella)\b/u.test(q))return null;
    const years=[...new Set(q.match(/\b(?:19|20|21)\d{2}\b/g)||[])];
    if(years.length>1)return null;
    if(/\b(?:quest anno|questo anno|this year)\b/.test(q))return {year:today().slice(0,4)};
    if(/\b(?:anno scorso|l anno scorso|last year)\b/.test(q))return {year:String(Number(today().slice(0,4))-1)};
    return {year:years[0]||''};
  }
  async function renderRentPlaces(card,year){
    await loadGeographicIndex();
    if(!card.isConnected)return;
    const rows=globalThis.lannaActionBridge?.mapLocalExpenses?.()||[],counts=new Map();
    let unidentified=0;
    for(const row of rows){
      if(year&&String(row.date||'').slice(0,4)!==year)continue;
      const desc=norm(row.desc),category=norm(row.category);
      if(!isHomeRent(desc,category))continue;
      const place=effectiveMapPlace(row);
      const name=place?.name;
      if(!name||place.precision==='country'||place.precision==='region'){unidentified++;continue;}
      counts.set(name,(counts.get(name)||0)+1);
    }
    const period=year||t('tutti gli anni','all years');
    card.replaceChildren(make('strong',t('Luoghi dei pagamenti dell’affitto','Rent payment locations')+' · '+period));
    if(!counts.size)card.append(make('p',t('Non ho trovato luoghi associati ai pagamenti dell’affitto in questo periodo.','No rent payment locations were found for this period.')));
    for(const [name,count] of [...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0]))){
      card.append(make('p',name+' · '+count+' '+(count===1?t('movimento','transaction'):t('movimenti','transactions'))));
    }
    if(unidentified)card.append(make('p',unidentified+' '+t('senza un luogo identificato','without an identified location'),'lsm-note'));
    globalThis.LannaChatScroll?.refresh();
  }
  function chatPlaceQuestion(raw){
    const rent=rentPlaceQuestion(raw),req=rent?null:placeQuestion(raw),send=globalThis.lannaSendChatMessage,chat=document.getElementById('lannaPaConversation');
    if(rent&&typeof send==='function'&&chat){
      send(raw,t('Cerco i luoghi dei pagamenti dell’affitto…','Looking for rent payment locations…'));
      const card=chat.lastElementChild;
      if(card){
        card.classList.add('lanna-pa-place-result');card.setAttribute('aria-live','polite');
        renderRentPlaces(card,rent.year).catch(()=>{if(card.isConnected)card.textContent=t('Non riesco a leggere i luoghi dell’affitto.','Could not read rent payment locations.');});
      }
      return true;
    }
    if(!req||typeof send!=='function'||!chat)return false;
    send(raw,t('Cerco il luogo nei movimenti…','Looking for the location in your transactions…'));
    const card=chat.lastElementChild;if(!card)return true;
    card.classList.add('lanna-pa-place-result');card.setAttribute('aria-live','polite');
    loadGeographicIndex().then(ok=>{
      if(!card.isConnected)return;
      if(!ok){card.textContent=t('L’elenco delle città non è disponibile. Riprova quando sei online.','City index unavailable. Try again when online.');return;}
      const country=req.near?'':countryQuestionCode(req.q);
      const cities=country?[{name:localCountryName(country),country,countryOnly:true}]:resolveQuestionCity(req.q);
      if(!cities.length){card.textContent=t('Non ho trovato quella città o quel Paese. Prova con il nome completo.','City or country not found. Try the full name.');return;}
      if(cities.length>1){
        card.textContent=t('Ho trovato più città con quel nome. Aggiungi il Paese alla domanda.','Several cities share that name. Add the country to your question.');
        return;
      }
      renderCityAnswer(card,cities[0],req.year,cityRows(cities[0],req.year,req.near),req.near);
      globalThis.LannaChatScroll?.refresh();
    }).catch(()=>{if(card.isConnected)card.textContent=t('Non riesco a leggere i movimenti per questa città.','Could not read the transactions for this city.');});
    return true;
  }
  globalThis.LannaSpendingMap=Object.freeze({field,clean,openMap,suggestion,movementPlace,chatPlaceQuestion,resolveResidenceCity,autoCityFromDescription,autoCountryFromDescription,placeSearch,onlineLookupDraft,lookupCoordinates,townGroups,attachSuggestedTowns,analyzeMunicipalities});
})();
