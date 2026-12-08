# Deploy e ripristino

Questo pacchetto non modifica GitHub. Prima di pubblicare: collaudare un backup Wallet-PRO di prova, rivedere privacy e licenze (vedi sotto) e scegliere il percorso definitivo.

1. Conservare il commit e un archivio della versione Wallet-PRO prima di sostituirla. Non cancellare repository o cronologia.
2. Aprire un ramo di verifica. Copiare **il contenuto** della cartella Lanna-GitHub-Pages alla radice destinata a Pages, incluso il file nascosto .nojekyll. Non caricare ZIP, dati, backup, cartelle Xcode o node_modules nel repository.
3. Per il primo passaggio, conservare l'URL già usato /Wallet-PRO/ e aggiornare prima nome, icona e contenuti visualizzati. Il pacchetto funziona anche sotto /lanna/. Rinominare il repository non reindirizza automaticamente l'URL del sito GitHub Pages: per un cambio immediato salvare i backup prima e pianificare il passaggio dei vecchi link senza usare un redirect come sostituto della migrazione.
4. In Settings → Pages scegliere Deploy from a branch (main e /(root) se la radice è quella del sito), HTTPS e verificare la pagina in un profilo pulito. Non sovrapporre alla cieca le vecchie risorse: rimuovere dal nuovo ramo solo i file legacy effettivamente sostituiti, mantenendoli nella cronologia.
5. Rollback: ripristinare il commit precedente senza cancellare i dati del browser; usare il backup pre-migrazione se il vecchio codice non legge l'archivio aggiornato.

Guida GitHub per cambio repo: https://docs.github.com/en/repositories/creating-and-managing-repositories/renaming-a-repository

## Notifiche e continuità con Wallet-PRO
Gli avvisi all’apertura restano locali. Sul solo indirizzo pubblico originale https://marcellogambicchia-apps.github.io/Wallet-PRO/ Lanna usa gli stessi file OneSignal di Wallet-PRO 5.0.9, con App ID, URL e scope del worker già usati. L’SDK può contattare OneSignal su quel percorso; il permesso di notifica resta una scelta del visitatore. Su /lanna/ e in locale le Web Push non si attivano automaticamente.
- Sul percorso originale non sostituire né eliminare OneSignalSDKWorker.js; sw.js rimane il worker offline separato.
- Prima della produzione, controllare nell’account OneSignal nome/icona, URL di apertura dei messaggi, permessi, iscrizione e disiscrizione. Provare una notifica reale a un dispositivo di prova, non all’intera lista.
- Se si cambia URL del worker, OneSignal raccomanda di mantenere il vecchio file online per almeno un anno: https://documentation.onesignal.com/docs/en/onesignal-service-worker
- Il reset del bilancio non coincide con la revoca dei permessi di notifiche del browser.

## Manutenzione
Il sito non richiede un passaggio di build. Se si cambiano file pubblici, ricalcolare le impronte del worker da questa radice con Node: node manutenzione/aggiorna-cache.mjs. Questo evita di pubblicare file e worker con hash discordanti. Pubblicare insieme tutte le risorse aggiornate. Il nuovo worker non tocca archivi locali e pulisce solo le proprie vecchie cache dello stesso percorso.

## Prima della pubblicazione
- Completare il riscontro di attribuzioni e componenti effettivamente inclusi nel WASM OCR (OpenLibm è già segnalato nell'inventario licenze). Le risorse OCR e i testi di licenza originali sono inclusi per il collaudo; la revisione delle licenze resta distinta dai test tecnici.
- Rivedere l'informativa per l'edizione web e i servizi di hosting; aggiornare i riferimenti a OneSignal prima del lancio sul percorso originale.
- Verificare su Safari/iPhone reale l'installazione da schermata Home, i backup e il nuovo percorso. Nessun dato finanziario reale va inserito nei file di progetto o nella documentazione.

## Avviso «Aggiorna ora» su Lanna Web
Per ogni release eseguire `node manutenzione/aggiorna-cache.mjs` e pubblicare nello stesso commit `index.html`, `sw.js` e tutte le risorse modificate. Il comando sincronizza l'identificativo dell'app e del worker offline. L'avviso compare in Lanna quando rileva una nuova versione online e si può chiudere. Non avvia OneSignal: l'invio delle notifiche remote resta manuale da GitHub Actions.
