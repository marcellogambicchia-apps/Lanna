import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {onlineOnly, publicFiles, root} from './file-pubblici.mjs';

const args = process.argv.slice(2);
const check = args.length === 1 && args[0] === '--check';
if (args.length && !check) throw new Error('Uso: node manutenzione/aggiorna-cache.mjs [--check]');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');
const digest = data => createHash('sha256').update(data).digest('hex');
const original = read('index.html');
const marker = /<meta name="lanna-web-release" content="(?:pending|[0-9a-f]{12})">/g;
const replaced = '<meta name="lanna-web-release" content="pending">';
if ([...original.matchAll(marker)].length !== 1) throw new Error('Marcatore release Lanna mancante o duplicato');
// Inline blocks, including PIN-deferred scripts, are hashed exactly as parsed by HTML.
function withScriptHashes(html) {
  const blocks = [...html.replace(/\r\n?/g, '\n').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)]
    .filter(m => !(/\bsrc\s*=/i.test(m[1])) && m[2].trim());
  const hashes = [...new Set(blocks.map(m => "'sha256-" + createHash('sha256').update(m[2]).digest('base64') + "'"))];
  const pattern = /(<meta http-equiv="Content-Security-Policy" content="[^"]*?script-src )([^;]+);/g;
  if (!hashes.length || [...html.matchAll(pattern)].length !== 1 || !html.includes("script-src-attr 'none'")) throw new Error('CSP script non valida');
  return html.replace(pattern, (_, prefix, directive) => {
    const sources = directive.split(/\s+/).filter(v => v && v !== "'unsafe-inline'" && !/^'sha256-/.test(v));
    return prefix + [...sources, ...hashes].join(' ') + ';';
  });
}
const canonical = withScriptHashes(original).replace(marker, replaced);
const template = read('manutenzione/sw-template');
const lines = [...template.matchAll(/^\/\/ LANNA_RELEASE_NOTES ([^\r\n]{1,2048})$/gm)];
if (lines.length !== 1) throw new Error('Il template deve avere esattamente una riga di note di rilascio');
const notes = JSON.parse(lines[0][1]);
const visible = original.match(/class="lanna-header-version" aria-label="(\d+\.\d+\.\d+T?(?: R\d+(?:\.\d+)*)?)"/)?.[1];
if (!visible || notes.version !== visible || !['it','en'].every(l => Array.isArray(notes[l]) && notes[l].length <= 3 && notes[l].every(v => typeof v === 'string' && v.trim() && v.length <= 160))) {
  throw new Error('Note di rilascio non valide per la versione visibile');
}
const files = publicFiles().filter(f => f !== 'sw.js' && !onlineOnly.has(f));
const hash = Object.fromEntries(files.map(f => ['./'+f, digest(f === 'index.html' ? canonical : fs.readFileSync(path.join(root, f)))]));
const tag = digest(JSON.stringify(hash)+'\n'+template).slice(0,12);
const html = canonical.replace(replaced, '<meta name="lanna-web-release" content="'+tag+'">');
hash['./index.html'] = digest(html);
const worker = '/* Lanna Web: precache integrale verificata per scope. Non modifica gli archivi locali. */\nconst HASH=Object.freeze('+JSON.stringify(hash,null,2)+');\nconst VERSION='+JSON.stringify(tag)+';\n'+template;
const unchanged = original === html && read('sw.js') === worker;
if (check && !unchanged) {
  console.error('Cache non allineata: esegui node manutenzione/aggiorna-cache.mjs senza --check.');
  process.exitCode = 1;
} else {
  if (!unchanged) {
    fs.writeFileSync(path.join(root,'index.html'),html);
    fs.writeFileSync(path.join(root,'sw.js'),worker);
  }
  console.log(`Cache ${unchanged ? 'verificata' : 'rigenerata'}: ${files.length} risorse, release ${tag}.`);
}
