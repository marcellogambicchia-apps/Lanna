/* Local map report. Only public imagery tile coordinates leave the device. */
(() => {
  'use strict';
  const t=(it,en)=>globalThis.LannaLocale?.language?.()==='en'?en:it;
  const word=v=>String(v??'').replace(/[\u0000-\u001f\u007f]+/g,' ').replace(/\s+/gu,' ').trim().slice(0,120);
  const W=595,H=842,M=45,WIDTH=W-M*2,MAP_H=225;
  const dark='#142846', muted='#52647a', blue='#0863c8';
  const center=(x,min,max)=>Math.min(max,Math.max(min,x));
  const cycle=(x,n)=>((x%n)+n)%n;
  const cmp=(a,b)=>a.localeCompare(b,t('it','en'),{sensitivity:'base'});
  const order=(a,b)=>b.total-a.total||cmp(a.name,b.name);
  const color=code=>({IT:'#2583ed',JP:'#ed9445',FR:'#8f66d8'})[code]||['#15887c','#c77832','#bd5681','#617a37','#5277b3'][(code.charCodeAt(0)+code.charCodeAt(1))%5]||'#607689';
  const hasPoint=p=>Number.isFinite(p?.lat)&&Math.abs(p.lat)<=90&&Number.isFinite(p.lng)&&Math.abs(p.lng)<=180;
  function model({rows=[],filters=[]}={}){
    const groups=new Map(), locations=new Map();
    for(const row of rows){
      const amount=Math.abs(globalThis.LannaMoney?.cents?.(row?.amount)??Math.round(Number(row?.amount)*100));
      if(!Number.isSafeInteger(amount))continue;
      const code=/^[A-Z]{2}$/.test(row?.country??'')?row.country:'';
      const town=word(row?.city), point=hasPoint(row?.point)?row.point:null;
      if(!code&&!town&&!point)continue;
      if(!groups.has(code))groups.set(code,{code,name:code?(word(row.countryName)||code):t('Paese non riconosciuto','Country not recognised'),color:color(code),total:0,other:0,cities:new Map()});
      const g=groups.get(code);g.total+=amount;
      if(town){
        const id=town.normalize('NFC').toLocaleLowerCase();
        if(!g.cities.has(id))g.cities.set(id,{name:town,total:0});
        g.cities.get(id).total+=amount;
      }else g.other+=amount;
      if(point){
        const label=word(point.name)||town||t('Posizione','Location');
        const id=code+'|'+point.lat+'|'+point.lng;
        if(!locations.has(id))locations.set(id,{lat:point.lat,lng:point.lng,name:label,color:g.color});
      }
    }
    const countries=[...groups].filter(([code])=>code).map(([,g])=>g).sort(order);
    if(groups.has(''))countries.push(groups.get(''));
    return {
      title:t('Report Mappa Movimenti','Transaction Map Report'),
      subtitle:filters.map(word).filter(Boolean).join(' · ')||t('Uscite selezionate','Selected expenses'),
      blocks:[{kind:'map-report'}], points:[...locations.values()], municipalArea:rows.some(r=>r?.municipalArea===true),
      countries:countries.map(g=>({...g,cities:[...g.cities.values()].sort(order)}))
    };
  }
  const geoX=p=>(p.lng+180)/360;
  const geoY=p=>.5-Math.asinh(Math.tan(center(p.lat,-85.05112878,85.05112878)*Math.PI/180))/(2*Math.PI);
  function frame(points,w,h){
    const pr=points.filter(hasPoint), xs=pr.map(p=>cycle(geoX(p),1)).sort((a,b)=>a-b);
    let start=0,gap=-1;
    for(let i=0;i<xs.length;i++){
      const next=xs[(i+1)%xs.length]+(i===xs.length-1?1:0), d=next-xs[i];
      if(d>gap){gap=d;start=cycle(next,1);}
    }
    const unwrapped=p=>start+cycle(geoX(p)-start,1);
    let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
    for(const p of pr){
      const x=unwrapped(p), y=geoY(p);
      minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
    }
    if(!pr.length){minX=0;maxX=1;minY=.01;maxY=.99;}
    const padX=Math.min(w*.14,115),padY=Math.min(h*.18,82);
    const scale=Math.min((w-2*padX)/Math.max(maxX-minX,.00004),(h-2*padY)/Math.max(maxY-minY,.00004),2**18);
    const x0=(minX+maxX)/2-w/(2*scale),y0=(minY+maxY)/2-h/(2*scale);
    return {w,h,x0,y0,scale,position:p=>({x:(unwrapped(p)-x0)*scale,y:(geoY(p)-y0)*scale})};
  }
  function tilePlan(f){
    const z=center(Math.round(Math.log2(f.scale/256)),0,10),n=2**z,step=f.scale/n,out=[];
    for(let j=Math.max(0,Math.floor(f.y0*n));j<Math.min(n,Math.ceil((f.y0+f.h/f.scale)*n));j++)
      for(let i=Math.floor(f.x0*n);i<Math.ceil((f.x0+f.w/f.scale)*n);i++)
        out.push({z,x:cycle(i,n),y:j,dx:(i/n-f.x0)*f.scale,dy:(j/n-f.y0)*f.scale,size:step});
    return out;
  }
  function image(url,{remote=false,wait=5000}={}){
    return new Promise(resolve=>{
      const img=new Image();
      const done=value=>{clearTimeout(timer);img.onload=null;img.onerror=null;resolve(value);};
      const timer=setTimeout(()=>{done(null);img.removeAttribute('src');},wait);
      if(remote){img.crossOrigin='anonymous';img.referrerPolicy='no-referrer';}
      img.onload=()=>done(img);img.onerror=()=>done(null);img.src=url;
    });
  }
  function rounded(ctx,x,y,w,h,r){
    ctx.beginPath();
    if(ctx.roundRect)ctx.roundRect(x,y,w,h,r);
    else{ctx.moveTo(x+r,y);ctx.arcTo(x+w,y,x+w,y+h,r);ctx.arcTo(x+w,y+h,x,y+h,r);ctx.arcTo(x,y+h,x,y,r);ctx.arcTo(x,y,x+w,y,r);ctx.closePath();}
  }
  function dot(ctx,x,y,r,fill,stroke){
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.15;ctx.stroke();}
  }
  function labels(ctx,points,f,s){
    const laid=[],used=new Set();
    ctx.font='700 '+(8.5*s)+'px system-ui, sans-serif';
    const pins=points.map(p=>({...p,...f.position(p)}));
    for(const p of pins){
      const key=p.name+'|'+p.color;
      if(used.has(key))continue;
      const name=Array.from(p.name).slice(0,34).join(''),w=ctx.measureText(name).width+14*s,h=18*s;
      const offsets=[[12,-28],[-12,-28],[12,10],[-12,10],[25,-7],[-25,-7],[12,-44],[-12,27]];
      let box=null;
      for(const [ox,oy] of offsets){
        const x=p.x+ox*s-(ox<0?w:0),y=p.y+oy*s;
        if(x<4*s||x+w>f.w-4*s||y<4*s||y+h>f.h-21*s)continue;
        if(laid.some(b=>x<b.x+b.w+3*s&&x+w+3*s>b.x&&y<b.y+b.h+3*s&&y+h+3*s>b.y))continue;
        if(pins.some(q=>q.x>x-5*s&&q.x<x+w+5*s&&q.y>y-5*s&&q.y<y+h+5*s))continue;
        box={x,y,w,h,p,name};break;
      }
      if(box){laid.push(box);used.add(key);}
    }
    for(const b of laid){
      const {x,y,w,h,p,name}=b;
      ctx.strokeStyle='#fff';ctx.lineWidth=.7*s;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(center(p.x,x,x+w),y+h/2);ctx.stroke();
      rounded(ctx,x,y,w,h,5*s);ctx.fillStyle='#152a42';ctx.fill();
      ctx.fillStyle='#fff';ctx.fillText(name,x+7*s,y+12.5*s);
    }
    for(const p of pins)dot(ctx,p.x,p.y,3.8*s,p.color,'#fff');
  }
  async function mapImage(points,onlineImagery=false){
    const c=document.createElement('canvas'),s=2;c.width=WIDTH*s;c.height=MAP_H*s;
    const ctx=c.getContext('2d',{alpha:false}), f=frame(points,c.width,c.height);
    ctx.fillStyle='#13243b';ctx.fillRect(0,0,f.w,f.h);
    const tiles=tilePlan(f), low=image('./assets/lanna-map-report-world.jpg',{wait:1500});
    const online=onlineImagery===true&&globalThis.navigator?.onLine!==false;
    const layers=online?await Promise.all(tiles.map(async tile=>[tile,await image('https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/'+tile.z+'/'+tile.y+'/'+tile.x+'.jpg',{remote:true})])):[];
    const fallback=await low;
    let usedWorld=false;
    for(const x of layers.length&&layers.every(([,i])=>i)?[]:[Math.floor(f.x0),Math.floor(f.x0)+1,Math.floor(f.x0)+2,Math.floor(f.x0)+3])
      if(fallback){
        const x1=Math.max(x,f.x0),x2=Math.min(x+1,f.x0+f.w/f.scale),y1=Math.max(0,f.y0),y2=Math.min(1,f.y0+f.h/f.scale);
        if(x2<=x1||y2<=y1)continue;
        ctx.drawImage(fallback,(x1-x)*fallback.width,y1*fallback.height,(x2-x1)*fallback.width,(y2-y1)*fallback.height,(x1-f.x0)*f.scale,(y1-f.y0)*f.scale,(x2-x1)*f.scale,(y2-y1)*f.scale);
        usedWorld=true;
      }
    for(const [tile,img] of layers)if(img)ctx.drawImage(img,tile.dx,tile.dy,tile.size+.6,tile.size+.6);
    const anyImage=usedWorld||layers.some(([,i])=>i);
    ctx.fillStyle='rgba(12,27,48,.15)';ctx.fillRect(0,0,f.w,f.h);
    if(!points.length){ctx.font='700 23px system-ui';ctx.fillStyle='#fff';ctx.textAlign='center';ctx.fillText(t('Nessuna posizione con coordinate','No locations with coordinates'),f.w/2,f.h/2);ctx.textAlign='left';}
    else labels(ctx,points,f,s);
    return {canvas:c,anyImage};
  }
  function render(report,map){
    const imagePages=[], scale=2;
    const money=new Intl.NumberFormat(t('it-IT','en-IE'),{style:'currency',currency:'EUR'});
    const caption=t('Spese per Paese e città','Spending by country and city');
    const fmt=n=>t(itMoney(n),money.format(n/100));
    function itMoney(n){return String(Math.floor(n/100)).replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+String(n%100).padStart(2,'0')+' €';}
    let page,ctx,y;
    function box(x,y,w,h,c,r=0){ctx.fillStyle=c;if(r){rounded(ctx,x,y,w,h,r);ctx.fill();}else ctx.fillRect(x,y,w,h);}
    function line(x,y,end){ctx.strokeStyle='#d5e0ed';ctx.lineWidth=.65;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(end,y);ctx.stroke();}
    function text(v,x,y,size,weight=400,color=dark,right=false,max=WIDTH){
      ctx.font=weight+' '+size+'px system-ui, sans-serif';
      let shown=String(v);
      while(ctx.measureText(shown).width>max&&shown.length>1)shown=shown.replace(/.{1}…?$/u,'')+'…';
      const width=ctx.measureText(shown).width;
      ctx.fillStyle=color;ctx.fillText(shown,right?x-width:x,y);
      page.textRuns.push({value:shown,size,x:right?x-width:x,y,width});
    }
    function pageHeader(first){
      const c=document.createElement('canvas');c.width=W*scale;c.height=H*scale;
      ctx=c.getContext('2d',{alpha:false});ctx.scale(scale,scale);page={canvas:c,textRuns:[]};imagePages.push(page);
      box(0,0,W,H,'#fff');box(0,0,W,7,blue);
      text('Lanna',M,53,17,700);text(report.title,M,93,28,700);
      text(report.subtitle,M,117,10,400,muted);
      if(first){
        ctx.save();rounded(ctx,M,142,WIDTH,MAP_H,12);ctx.clip();ctx.drawImage(map.canvas,M,142,WIDTH,MAP_H);ctx.restore();
        if(map.anyImage){
          text('EOxCloudless https://cloudless.eox.at by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)',M,378,7.8,400,muted);
          text('CC BY 4.0 · creativecommons.org/licenses/by/4.0/ · '+t('Immagine ritagliata e adattata','Imagery cropped and adapted'),M,389,7.8,400,muted);
        }else text(t('Sfondo satellitare non disponibile','Satellite basemap unavailable'),M,378,8,400,muted);
        y=407;
      }
      else y=156;
      text(caption,M,y,17,700);text(t('TOTALE SPESO','TOTAL SPENT'),W-M,y,8,700,muted,true);y+=15;
    }
    function country(g,continued=false){
      box(M,y,WIDTH,31,'#eef4fb',8);dot(ctx,M+14,y+15,4,g.color);
      text(g.name+(continued?t(' · continua',' · continued'):''),M+27,y+20,13,700,dark,false,WIDTH-140);
      if(!continued)text(fmt(g.total),W-M-14,y+20,13,700,dark,true);y+=35;
    }
    pageHeader(true);
    if(!report.countries.length)text(t('Nessuna spesa con un luogo riconosciuto.','No expenses with a recognised place.'),M,y+18,11,400,muted);
    for(const g of report.countries){
      const detail=g.cities.map(q=>({...q,type:'city'}));
      if(g.other&&(g.code||g.cities.length))detail.push({name:g.code?t('Solo Paese, senza città','Country only, no city'):t('Posizione senza città','Location without city'),total:g.other,type:'other'});
      if(y+35+(detail.length?25:0)>762)pageHeader(false);
      country(g);
      for(const q of detail){
        if(y+25>762){pageHeader(false);country(g,true);}
        const city=q.type==='city';
        text(q.name,M+27,y+15,city?11:9,400,city?dark:muted,false,WIDTH-145);
        text(fmt(q.total),W-M-14,y+15,city?11:9,400,city?dark:muted,true);
        if(city)line(M+27,y+22,W-M-14);
        y+=25;
      }
      y+=8;
    }
    return imagePages.map((p,i)=>{
      page=p;ctx=p.canvas.getContext('2d');line(M,779,W-M);
      text('Lanna · '+t('Mappa Movimenti','Transaction map'),M,800,8,400,muted);
      if(report.countries.length)text('GeoNames · geonames.org · CC BY 4.0'+(report.municipalArea?'  |  ISTAT / ItaDatasets · CC BY 4.0':''),M,812,8,400,muted);
      text((i+1)+' / '+imagePages.length,W-M,800,8,400,muted,true);
      return {url:p.canvas.toDataURL('image/jpeg',.91),width:p.canvas.width,height:p.canvas.height,textRuns:p.textRuns};
    });
  }
  async function preview(input,options={}){
    const api=globalThis.LannaReportF68;if(typeof api?.preview!=='function')throw new Error('Report PDF non disponibile');
    const report=model(input), map=await mapImage(report.points,options.onlineImagery===true);
    if(options.isActive&&!options.isActive())return null;
    return api.preview(report,{...options,renderPages:m=>render(m,map)});
  }
  globalThis.LannaMapReport=Object.freeze({model,frame,tilePlan,preview});
})();
