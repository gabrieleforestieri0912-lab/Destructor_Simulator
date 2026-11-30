# Decisioni

Le decisioni ambigue del prompt vengono annotate qui, per fase. Quando una scelta è prudente ma temporanea, è marcata come tale.

## Fase 0

- TypeScript 6.x: il plugin `@typescript-eslint` supporta la gamma 4.8–6.x; nessuna workaround.
- La configurazione Vite è stata convertita a `vite.config.ts`; il vecchio `vite.config.js` è stato rimosso.
- `tsconfig.json` include solo file `.ts`; i file `.js` esistenti saranno convertiti nella Fase 1.
- UI framework (Preact/Lit) verrà deciso nella Fase 3 e annotato qui.

## Fase 1

- **Unità di voxel**: scelta `voxelSizeM = 0,25 m` come predefinito, con valori ammessi `0,10 / 0,25 / 0,50 / 1,00`. Il vecchio `VS = 1.0` era in contraddizione con i commenti e con `docs/mondo.md`; ora `VS` è derivato da `GRID.voxelSizeM`.
- **Coordinate**: le posizioni di player e camera sono in metri; `SPAWN` è calcolato dal centro della griglia in metri. Le coordinate voxel restano indici interi e `TARGET` resta in coordinate voxel.
- **Nessun numero magico**: griglia, chunk e limiti del mondo sono letti da `GRID`; il minimappa e i marker strutturali non usano più `128` hardcoded.
- **Catalogo materiali**: i valori predefiniti (densità, costi, recupero, CO₂) sono segnaposto esplicitamente marcati `valori predefiniti, da verificare`; `wasteCode` è volutamente vuoto perché l'utente deve compilarlo. Nessun valore è presentato come normativo o ufficiale.
- **Mapping materiali**: la mappa ID voxel → categoria catalogo è esplicita e testata. I materiali decorativi sono associati a categorie di rifiuto plausibili; per LED/lampade si usa la categoria "Apparecchiature elettriche", da verificare in sede di audit.
- **Rimozione anticipata di `Tools.js` e `Bulldozer.js`**: erano già orfani (nessun import da `Game.js`) e sono stati rimossi in anticipo rispetto alla Fase 3 per evitare di convertire a TypeScript codice morto. La Fase 3 introdurrà gli strumenti neutri richiesti.
- **HUD**: è stato unificato l'aggiornamento dell'inventario in `setInventoryCounts`; i resti relativi a hotbar, armi, veicolo e vita del giocatore sono stati rimossi. Le chiamate obsolete in `Game` vengono eliminate durante la conversione a TypeScript.
- **Accesso DOM**: introdotto `requireElement<T>(id)` con errore descrittivo, invece di `getElementById(...)!`.

## Fase 2

- **Ambito interpretato**: la Fase 2 raccoglie i difetti esplicitamente rimandati dalla conversione della Fase 1 — error boundary, log strutturato, formato binario e `countTargets`. L'interpretazione è prudente: non introduce nuove funzionalità professionali, che restano nelle fasi seguenti.
- **Logging**: `src/core/logger.ts` registra eventi strutturati (livello, messaggio, contesto, timestamp ISO). Le chiavi sensibili (`token`, `password`, `authorization`, ecc.) sono sostituite con `[REDACTED]` prima della scrittura. Il sink predefinito usa `console`, ma i test iniettano un sink. La cronologia è limitata a 200 eventi.
- **Error boundary**: i gestori globali di `error` e `unhandledrejection` sono installati prima della creazione del gioco. L'utente vede un pannello non bloccante in italiano con codice errore; stack, percorsi e dettagli interni restano solo nel log strutturato. Il messaggio dichiara esplicitamente che il software non è uno strumento di verifica strutturale.
- **Formato progetto**: scelto un formato binario `.demoplan` versionato (magic `DEMOPLN1`, versione 1) con header esplicito (griglia, dimensione voxel, livello terreno, area di lavoro, numero voxel), corpo RLE (`u8` materiale + `u16` conteggio) e CRC-32. La decodifica non lancia eccezioni sui dati utente e restituisce codici di errore con messaggi italiani.
- **Compatibilità**: il caricamento accetta ancora i vecchi file JSON legacy (`{ data: [...] }`), rilevati dall'assenza del magic. Il salvataggio produce solo `.demoplan`.
- **Validazione all'apertura**: un progetto con griglia o dimensione voxel diverse da quelle attive viene rifiutato con messaggio specifico, invece di essere caricato in una griglia incompatibile.
- **`countTargets`**: era definito ma mai chiamato, lasciando `targetTotal = 0` e la percentuale sempre a zero. Ora è invocato dopo la generazione del mondo e dopo ogni caricamento; la logica di conteggio è stata estratta in `src/world/targetCount.ts` come funzione pura testabile.
- **Nessun numero magico**: il formato binario riceve griglia, livello terreno e area di lavoro da `GRID`, `GY` e `TARGET`; non duplica le costanti del mondo.
