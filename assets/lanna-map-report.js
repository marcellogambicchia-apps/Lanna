/* Local model for the standard Lanna PDF renderer. No network or storage writes. */
(() => {
  'use strict';
  function model({rows=[],filters=[]}={}) {
    const english=globalThis.LannaLocale?.language?.()==='en';
    const t=(it,en)=>english?en:it;
    const currency=new Intl.NumberFormat(english?'en-IE':'it-IT',{style:'currency',currency:'EUR'});
    const format=cents=>currency.format(cents/100);
    const word=value=>String(value??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/gu,' ').trim();
    const date=raw=>{const s=word(raw);return /^\d{4}-\d{2}-\d{2}$/.test(s)?s.split('-').reverse().join('-'):t('Data non disponibile','Date unavailable');};
    const groups=[
      {title:t('Luoghi salvati','Saved locations'),rows:[],total:0},
      {title:t('Posizioni approssimative','Approximate locations'),rows:[],total:0},
      {title:t('Solo nome, senza coordinate','Named places without coordinates'),rows:[],total:0},
      {title:t('Senza luogo salvato','No saved location'),rows:[],total:0}
    ];
    let total=0,count=0;
    for(const row of rows){
      const raw=globalThis.LannaMoney?.cents?.(row?.amount)??Math.round(Number(row?.amount)*100);
      if(!Number.isSafeInteger(raw))continue;
      const amount=Math.abs(raw),candidate=row.locationMapTest;
      const place=globalThis.LannaSpendingMap?.clean?globalThis.LannaSpendingMap.clean(candidate):candidate;
      const coords=Number.isFinite(place?.lat)&&Math.abs(place.lat)<=90&&Number.isFinite(place.lng)&&Math.abs(place.lng)<=180;
      let group=groups[3],label='';
      if(coords){
        label=word(place.name)||[place.lat,place.lng].map(v=>v.toFixed(5)).join(', ');
        if(place.precision==='region'||place.approximate===true||place.source==='city'){
          label+=' ('+(place.precision==='region'?t('zona approssimativa','approximate area'):t('punto approssimativo','approximate point'))+')';
          group=groups[1];
        }else group=groups[0];
      }else if(place?.source==='label'&&word(place.name)){group=groups[2];label=word(place.name)+(place.precision==='country'?' · '+t('solo Paese','country only'):'');}
      const desc=word(row.desc)||word(row.category)||t('Uscita','Expense');
      const category=word(globalThis.LannaLocale?.text?.(row.category)||row.category);
      const detail=[date(row.date),desc,label,category&&category!==desc?category:''].filter(Boolean).join(' · ');
      group.rows.push([detail,format(amount)]);group.total+=amount;total+=amount;count++;
    }
    const title=t('Report Mappa Movimenti','Transaction Map Report');
    const subtitle=filters.map(word).filter(Boolean).join(' · ')||t('Uscite selezionate','Selected expenses');
    const blocks=[{kind:'summary',title:t('Riepilogo','Summary'),items:[
      {label:t('Movimenti inclusi','Transactions included'),value:String(count)},
      {label:t('Totale spese','Total expenses'),value:format(total)}
    ]}];
    for(const group of groups){
      if(!group.rows.length)continue;
      const {title,rows,total}=group;
      blocks.push({kind:'table',title:title+' · '+rows.length+' · '+format(total),valueLabel:t('Importo','Amount'),rows});
    }
    if(!count)blocks.push({kind:'note',text:t('Nessuna spesa per questi filtri.','No expenses for these filters.')});
    return {title,subtitle,blocks};
  }
  function preview(input,options){
    const api=globalThis.LannaReportF68;
    if(typeof api?.preview!=='function')throw new Error('Report PDF non disponibile');
    return api.preview(model(input),options);
  }
  globalThis.LannaMapReport=Object.freeze({model,preview});
})();
