# Lanna Web · abbinamento con un solo QR

> **Archivio storico.** Queste istruzioni e questi helper appartengono alla vecchia prova a un solo QR. Non funzionano con il sito corrente senza il corrispondente progetto storico. Per la sincronizzazione attuale usa App Test e le istruzioni nel README di collaudo.

Prova integrata in **Opzioni → Budget e Conti → Conto condiviso · prova Wi-Fi**. Usa soltanto tre movimenti fittizi predefiniti. Non legge, trasmette o modifica l’archivio vero. Non caricare questo ZIP su GitHub Pages: è la prova locale con un solo QR.

1. Sul Mac apri il Terminale nella cartella estratta. Ricava l'indirizzo Wi-Fi con **ipconfig getifaddr en0**.
2. Avvia **python3 manutenzione/avvia-prova-wifi.py --ip INDIRIZZO_DEL_MAC**. Il Mac usa Swift, già presente se Xcode è installato, per generare il QR senza servizi esterni. Prova solo su una rete fidata, senza inoltro porte. Il servizio si spegne dopo 45 minuti o quando premi Ctrl+C nel Terminale.
3. Sul primo iPhone apri in Safari l’indirizzo mostrato dal Terminale. Vai in **Opzioni → Budget e Conti → Conto condiviso · prova Wi-Fi → Mostra QR di invito**.
4. Sul secondo iPhone, collegato allo stesso Wi-Fi, apri **Fotocamera**, inquadra il QR e tocca il collegamento. Lanna apre la scheda e usa l’invito senza copiare alcun codice. L’invito dura 5 minuti e può essere accettato da un solo dispositivo.
5. Con entrambe le pagine aperte, tocca **Aggiungi movimento di prova** da ciascun telefono. Movimenti e saldo devono corrispondere. Se ricarichi nel medesimo browser, la prova tenta di riconnettersi. Per terminare, usa **Scollega**.

Il Mac abbina i due browser; i movimenti fittizi passano nel canale diretto WebRTC, senza servizi STUN/TURN o database online. Il codice manuale rimane nascosto come alternativa. La rete HTTP locale non è destinata a dati reali. Su GitHub Pages da solo l’abbinamento a un solo QR non funziona: servirebbe un servizio di abbinamento raggiungibile in HTTPS. Non sono stati aggiunti servizi esterni.
