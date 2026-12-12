import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const root = fileURLToPath(new URL('../', import.meta.url));
export const onlineOnly = new Set([
  'OneSignalSDKWorker.js', // compatibilità del vecchio URL del worker
  'assets/lanna-onesignal-id.js', // configurazione del solo sito ufficiale
  'manifest.json', // alias del manifesto
]);
const rootFiles = [
  'index.html', 'manifest.webmanifest', 'apple-touch-icon.png',
  'icon-192.png', 'icon-512.png', 'lanna-intro.mp4', 'sw.js', ...onlineOnly,
];
const folders = ['assets', 'licenze', 'push', 'sounds28', 'vendor'];
function walk(directory) {
  return fs.readdirSync(path.join(root, directory), {withFileTypes:true}).flatMap(entry => {
    if (entry.name.startsWith('.')) return [];
    const file = directory + '/' + entry.name;
    if (entry.isDirectory()) return walk(file);
    if (!entry.isFile()) throw new Error('Risorsa pubblica non regolare: ' + file);
    return [file];
  });
}
export function publicFiles() {
  const files = [...new Set([...rootFiles, ...folders.flatMap(walk)])].sort();
  for (const file of files) {
    if (!fs.lstatSync(path.join(root, file)).isFile()) throw new Error('Risorsa pubblica non regolare: ' + file);
  }
  return files;
}
