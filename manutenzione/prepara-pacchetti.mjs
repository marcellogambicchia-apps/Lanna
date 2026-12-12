import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {publicFiles, root} from './file-pubblici.mjs';

if (process.argv.length !== 3) throw new Error('Uso: node manutenzione/prepara-pacchetti.mjs <nuova-cartella-esterna>');
const requested = path.resolve(process.argv[2]);
const dest = path.join(fs.realpathSync(path.dirname(requested)),path.basename(requested));
const rel = path.relative(fs.realpathSync(root),dest);
if (!rel || !(rel === '..' || rel.startsWith('..'+path.sep))) throw new Error('Scegli una nuova cartella fuori dal repository');
execFileSync(process.execPath,[fileURLToPath(new URL('./aggiorna-cache.mjs',import.meta.url)),'--check'],{stdio:'inherit'});
fs.mkdirSync(dest); // non sovrascrive una cartella esistente
const site=path.join(dest,'sito');
for (const f of publicFiles()) {
  const out=path.join(site,f);
  fs.mkdirSync(path.dirname(out),{recursive:true});
  fs.copyFileSync(path.join(root,f),out,fs.constants.COPYFILE_EXCL);
}
const test=path.join(dest,'collaudo');
fs.cpSync(path.join(root,'manutenzione/collaudo'),test,{recursive:true});
fs.cpSync(site,path.join(test,'sito'),{recursive:true});
console.log('Pacchetti separati: sito/ e collaudo/. Pubblicare soltanto sito/.');
