# Pubblicazione di Lanna Web

- Repository: [marcellogambicchia-apps/Lanna](https://github.com/marcellogambicchia-apps/Lanna)
- GitHub Pages: ramo esistente `main`, radice `/`
- URL ufficiale: https://marcellogambicchia-apps.github.io/Lanna/
- `/Wallet-PRO/` è il vecchio sito, non una destinazione di pubblicazione.
  Per trasferire un archivio usa un backup, non un reindirizzamento.

## Prima di aggiornare

1. Conserva il riferimento all'ultima versione funzionante, senza cancellare
   repository, cronologia o dati del browser.
2. Dalla radice del repository esegui:
   ```sh
   node manutenzione/aggiorna-cache.mjs
   node manutenzione/aggiorna-cache.mjs --check
   ```
   Il comando mantiene allineati `index.html`, `sw.js` e gli hash delle
   risorse, incluse le licenze. Non modifica gli archivi degli utenti.
   Il secondo comando controlla senza scrivere. Ripetere il primo, a parità di
   codice e risorse, non cambia il marcatore.
3. Per una **nuova versione visibile**, aggiorna anche le note in
   `manutenzione/sw-template`: la riga `LANNA_RELEASE_NOTES` deve essere JSON
   su una riga e avere la stessa versione visibile. Non modificare la versione
   o le note per una correzione tecnica.
4. Pubblica i file sul ramo esistente insieme, senza caricare ZIP, dati,
   backup, cartelle Xcode o `node_modules`. Dopo il deploy verifica che la
   pagina e il service worker corrispondano alla stessa release; controlla la
   mappa, il PDF e l'apertura offline. Un eventuale ripristino del codice non
   deve cancellare o sostituire i dati del browser.

## Pacchetto sito e pacchetto collaudo

Per produrre due cartelle distinte (la destinazione non deve già esistere):

```sh
node manutenzione/prepara-pacchetti.mjs ../lanna-pacchetti
```

- **sito/**: solo le risorse pubbliche. Il sito servito non richiede Node.
- **collaudo/**: copia del sito da provare in isolamento, istruzioni e
  materiale storico della vecchia prova Wi-Fi; non si pubblica.
- Nella pubblicazione diretta da `main`, GitHub Pages esclude
  `manutenzione/` tramite `_config.yml`. I moduli con nomi `trial` o
  `test` importati dall'app sono parte della sincronizzazione reale: non
  vanno rimossi per il solo nome.

## Notifiche e privacy

La configurazione OneSignal ufficiale è dedicata a Lanna, solo sul percorso
`/Lanna/`. Non riutilizzare l'App ID di Wallet-PRO. Mantieni il worker
`push/onesignal/OneSignalSDKWorker.js` e l'URL del vecchio worker alla radice
per compatibilità. Gli avvisi locali, il service worker offline e «Aggiorna
ora» sono separati dalle notifiche remote. Il workflow
**Invia messaggio Lanna** è manuale e invia a tutti gli iscritti; non usarlo
per un test.

Per le attribuzioni: `licenze/Mappe.txt` e `licenze/TERZE-PARTI.txt`. La
verifica finale delle dipendenze incluse nel motore OCR resta separata dai
test tecnici. Non includere dati finanziari nei file del progetto.
