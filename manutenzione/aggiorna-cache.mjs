import fs from 'node:fs';
import {createHash} from 'node:crypto';
const walk=(dir)=>fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]);
const files=walk('.').filter(p=>!p.includes('/licenze/')&&!p.endsWith('OneSignalSDKWorker.js')&&!p.endsWith('.nojekyll')&&!p.endsWith('sw.js')&&!p.endsWith('.md')&&!p.startsWith('./manutenzione/')).sort();
const hash=Object.fromEntries(files.map(p=>[p,createHash('sha256').update(fs.readFileSync(p)).digest('hex')]));
const tag=createHash('sha256').update(JSON.stringify(hash)).digest('hex').slice(0,12);
const head='/* Lanna Web: precache integrale verificata per scope. Non modifica gli archivi locali. */\nconst HASH=Object.freeze('+JSON.stringify(hash,null,2)+');\nconst VERSION='+JSON.stringify(tag)+';\n';
fs.writeFileSync('sw.js',head+fs.readFileSync(new URL('./sw-template',import.meta.url),'utf8'));
