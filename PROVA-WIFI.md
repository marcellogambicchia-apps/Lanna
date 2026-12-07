# Lanna Web · Conto condiviso, prova Wi-Fi

Questa è una copia completa di Lanna Web con un laboratorio in **Opzioni → Budget e Conti → Conto condiviso · prova Wi-Fi**. Non pubblicarla su GitHub: la scheda è intenzionalmente visibile solo con il server di prova in rete locale. L'archivio privato e i report non vengono letti o modificati dalla prova. I movimenti dimostrativi sono predefiniti e non si possono sostituire con dati propri.

1. Sul Mac apri il Terminale nella cartella estratta. Ricava l'indirizzo Wi-Fi con **ipconfig getifaddr en0**.
2. Avvia **python3 manutenzione/avvia-prova-wifi.py --ip INDIRIZZO_DEL_MAC**. Usa una rete fidata, senza inoltro porte. La prova termina dopo 45 minuti o quando premi Ctrl+C nel Terminale.
3. Su due telefoni collegati allo stesso Wi-Fi, apri in Safari l'indirizzo mostrato dal Terminale.
4. Su uno tocca **Crea prova**. Sull'altro incolla lo stesso codice e tocca **Abbina**. Da entrambi premi **Aggiungi movimento di prova**. In entrambi devono comparire gli stessi movimenti e il medesimo saldo.
5. Ricarica la pagina su un telefono lasciando il Mac acceso; aspetta che si riconnetta e aggiungi un altro movimento. Infine prova **Scollega**.

La prova usa un server temporaneo sul Mac soltanto per mettere in contatto i browser. I movimenti fittizi passano attraverso il canale diretto WebRTC, senza servizi STUN/TURN o database online. Il codice non è un invito valido su Internet e in questa prova va copiato, non ancora scansionato via QR. Niente background garantito; spegnendo il Mac bisogna avviare e abbinare una nuova prova. La connessione HTTP locale non è destinata a dati reali. Per una versione utilizzabile con dati reali servono un abbinamento autenticato, un trasporto di segnalazione sicuro e verifiche su iPhone fisici.
