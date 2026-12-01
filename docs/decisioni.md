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
- **Rimozione anticipata di `Tools.js` e `Bulldozer.js`**: erano già orfani (nessun import da `Simulator.ts`) e sono stati rimossi in anticipo rispetto alla Fase 3 per evitare di convertire a TypeScript codice morto. La Fase 3 introdurrà gli strumenti neutri richiesti.
- **HUD**: è stato unificato l'aggiornamento dell'inventario in `setInventoryCounts`; i resti relativi a hotbar, armi, veicolo e vita dell'utente sono stati rimossi. Le chiamate obsolete in `Simulator` vengono eliminate durante la conversione a TypeScript.
- **Accesso DOM**: introdotto `requireElement<T>(id)` con errore descrittivo, invece di `getElementById(...)!`.

## Fase 2

- **Ambito interpretato**: la Fase 2 raccoglie i difetti esplicitamente rimandati dalla conversione della Fase 1 — error boundary, log strutturato, formato binario e `countTargets`. L'interpretazione è prudente: non introduce nuove funzionalità professionali, che restano nelle fasi seguenti.
- **Logging**: `src/core/logger.ts` registra eventi strutturati (livello, messaggio, contesto, timestamp ISO). Le chiavi sensibili (`token`, `password`, `authorization`, ecc.) sono sostituite con `[REDACTED]` prima della scrittura. Il sink predefinito usa `console`, ma i test iniettano un sink. La cronologia è limitata a 200 eventi.
- **Error boundary**: i gestori globali di `error` e `unhandledrejection` sono installati prima della avvio dell'applicazione. L'utente vede un pannello non bloccante in italiano con codice errore; stack, percorsi e dettagli interni restano solo nel log strutturato. Il messaggio dichiara esplicitamente che il software non è uno strumento di verifica strutturale.
- **Formato progetto**: scelto un formato binario `.demoplan` versionato (magic `DEMOPLN1`, versione 1) con header esplicito (griglia, dimensione voxel, livello terreno, area di lavoro, numero voxel), corpo RLE (`u8` materiale + `u16` conteggio) e CRC-32. La decodifica non lancia eccezioni sui dati utente e restituisce codici di errore con messaggi italiani.
- **Compatibilità**: il caricamento accetta ancora i vecchi file JSON legacy (`{ data: [...] }`), rilevati dall'assenza del magic. Il salvataggio produce solo `.demoplan`.
- **Validazione all'apertura**: un progetto con griglia o dimensione voxel diverse da quelle attive viene rifiutato con messaggio specifico, invece di essere caricato in una griglia incompatibile.
- **`countTargets`**: era definito ma mai chiamato, lasciando `targetTotal = 0` e la percentuale sempre a zero. Ora è invocato dopo la generazione del mondo e dopo ogni caricamento; la logica di conteggio è stata estratta in `src/world/targetCount.ts` come funzione pura testabile.
- **Nessun numero magico**: il formato binario riceve griglia, livello terreno e area di lavoro da `GRID`, `GY` e `TARGET`; non duplica le costanti del mondo.

## Fase 3

- **Framework UI — decisione: Lit**. Tra Preact e Lit si sceglie **Lit** (web component nativi) per i pannelli professionali delle fasi successive. Motivazioni: runtime molto piccolo, nessun JSX né riscrittura del build, coesistenza con il canvas Three.js e con l'HUD imperativo già esistente, adozione incrementale pannello per pannello. La dipendenza non viene aggiunta in questa fase: viene introdotta nella Fase 4 insieme ai primi strumenti tecnici. La scelta sostituisce la nota indeterminata della Fase 0.
- **Nome provvisorio**: `DemoPlan` è il nome configurabile in `src/app/brand.ts` (`VITE_BRAND_NAME` può sovrascriverlo). Il flag `BRAND.provisional` e il disclaimer ricordano che la denominazione definitiva va confermata dall'utente.
- **Palette**: nero `#000000` e arancione `#FF8000` sono definiti solo in `src/ui/theme.css` e `src/ui/theme.ts`. `npm run check:colors` fallisce se compaiono altrove in `src/` o in `index.html`, e verifica anche che siano definiti nei due file consentiti. Il mondo 3D resta escluso: materiali e luci del renderer non usano la palette UI. Le altre colorazioni dell'interfaccia sono passate a variabili CSS definite in `theme.css`.
- **i18n**: italiano predefinito, dizionario `it.ts` come sorgente delle chiavi tipizzate e `en.ts` vincolato alle stesse chiavi. La lingua è rilevata da `VITE_LOCALE` o da `<html lang>`, non dal locale del browser: così l'interfaccia resta italiana per impostazione predefinita. Gli elementi con `data-i18n` vengono tradotti all'avvio senza sostituire markup annidato. La traduzione dell'intero HUD legacy resta demandata alle fasi dei moduli professionali.
- **Error boundary e i18n**: i messaggi di errore restano in italiano e non sono passati attraverso il dizionario, per non perdere i test sulla sicurezza dei messaggi (nessuno stack, nessuna dichiarazione di verifica strutturale). La localizzazione riguarda l'interfaccia, non i log.

## Fase 4

- **Strumenti tecnici neutri**: `src/domain/tools.ts` definisce tre operazioni — `inspect` (ispezione non distruttiva), `demolish` (demolizione progressiva) e `place` (posizionamento del materiale). Non ci sono armi, poteri o veicoli: ogni operazione ha un ID stabile, una portata espressa in metri e un flag `destructive`. Le vecchie etichette dell'applicazione precedente (`PUNTI`, `CUBI DISTRUTTI`, `VITA`, `BULLDOZER`, `Rompi blocco`) sono state sostituite da termini tecnici o rimosse perché codice morto.
- **Selezione strumenti**: tasti `1`/`2`/`3`. Il click sinistro applica lo strumento attivo; il click destro resta il posizionamento rapido per compatibilità con il comportamento precedente. La rotella continua a selezionare il materiale dal catalogo.
- **Ispezione**: legge materiale, coordinate in metri, volume del voxel e massa stimata dal catalogo. La stima è esplicitamente marcata come tale e non produce giudizi di resistenza o idoneità.
- **Registro operazioni**: `src/core/actionLog.ts` conserva al massimo 50 operazioni con sequenza e timestamp ISO. È un registro di tracciabilità, **non** un sistema undo: la reversibilità vera resta nella fase successiva. Il metodo `undoBuild` esistente non è ancora collegato ai tasti.
- **Lit**: dipendenza aggiunta e primo web component `demoplan-tool-panel`. L'HUD imperativo resta invariato; Lit viene affiancato per i pannelli tecnici. Non si usano decorator TypeScript: le proprietà reattive sono dichiarate con `static properties`, evitando modifiche a `tsconfig.json`.
- **Portata**: la demolizione e l'ispezione usano 6 m; il posizionamento conserva la portata legacy di 30 m per non alterare l'uso esistente. Entrambi i valori sono definiti in `src/domain/tools.ts` come `Meters`, non come numeri sparsi.
- **Dichiarazione sui crolli**: ogni pannello e comando che parla di crolli usa "connessione a terra (BFS)" e dichiara che non è verifica strutturale. Non compare mai l'affermazione che la struttura sia verificata o sicura.

## Fase 5

- **Modello di comando**: scelto un Command minimo e reversibile in `src/core/commands.ts`, con coppie `before`/`after` per voxel. Alternativa scartata: salvare snapshot completi della griglia, troppo costosi (la griglia ha oltre 5 milioni di voxel).
- **ID comando**: riusato il numero di sequenza del registro operazioni invece di introdurre un contatore parallelo. Comando e log restano così allineati senza duplicazione.
- **Ambito dell'undo**: deliberatamente geometrico. Ripristina solo gli ID materiale dei voxel; non ripristina punteggio, inventario, contatori, detriti o crolli conseguenti. Presentarlo come ripristino completo sarebbe fuorviante per un software che non è verifica strutturale.
- **Registro**: `undo` e `redo` sono tracciati come tipi di azione aggiuntivi (`ActionKind`), con i18n dedicata. Il pannello Lit mostra disponibilità di annulla/ripeti.
- **Scorciatoie**: `Ctrl+Z` annulla, `Ctrl+Y` e `Ctrl+Shift+Z` ripetono. `Ctrl+Shift+Z` è stato aggiunto perché è la convenzione più diffusa, mantenendo `Ctrl+Y` per compatibilità.
- **Livelli**: la vecchia pila `buildUndo` (solo posizionamento, non collegata a tasti) è stata rimossa. Non era reversibile in modo coerente e non tracciava la demolizione.
- **Limite**: 50 comandi, lo stesso valore del registro operazioni, espresso come costante condivisa (`COMMAND_HISTORY_LIMIT = ACTION_HISTORY_LIMIT`).

## Fase 6

- **Ambito interpretato**: la Fase 6 introduce i quattro moduli professionali come computi e pannelli operativi, non come report normativi. Non vengono ancora prodotti PDF/XLSX, import IFC/OBJ o scenari multiutente: restano nelle fasi successive.
- **Scansione unica**: `src/modules/voxelSurvey.ts` attraversa una sola volta l'area di lavoro e condivide conteggi per materiale, strati e colonne. Il risultato è calcolato su richiesta quando si apre il pannello o si preme “RICALCOLA”; non viene ricalcolato a ogni frame né a ogni voxel rimosso.
- **Pianificazione**: `src/modules/planning.ts` suddivide il volume in bande di quota dall'alto verso il basso. È una sequenza indicativa per organizzare il lavoro: non è una sequenza strutturale e non stabilisce quali elementi siano portanti.
- **Audit rifiuti**: `src/modules/wasteAudit.ts` raggruppa i voxel per categoria di catalogo e calcola volume, massa stimata, quota recuperabile, costi e CO₂. I codici rifiuto vuoti sono conteggiati come “da compilare”; costi e fattori restano valori predefiniti, da verificare. Il risultato non sostituisce un audit normativo.
- **Formazione**: `src/modules/training.ts` misura solo i passaggi svolti nel simulatore (ispezione, registrazione, annulla/ripeti, controllo dei codici). Non valuta competenze, non certifica e non attesta conformità alla formazione di cantiere.
- **Movimento terra**: `src/modules/earthworks.ts` confronta la superficie solida con una quota di progetto orizzontale e restituisce taglio, riempimento e bilancio netto. La quota viene limitata all'intervallo effettivamente scansionato; la densità predefinita è quella della categoria “Terra”. Non è un computo esecutivo né una verifica geotecnica.
- **Interfaccia**: aggiunto il secondo web component Lit `<demoplan-modules-panel>` (`src/ui/ModulesPanel.ts`), aperto con `F`. Il pannello riceve dati già calcolati e non accede al mondo. La quota di progetto è modificabile dal pannello; mentre un campo numerico ha il fuoco, i tasti della simulazione sono ignorati.
- **Dichiarazioni**: tutti i moduli mantengono la formula "non verifica strutturale" per i crolli BFS e non usano "struttura verificata" o "sicuro". I disclaimer sono parte dei risultati, non solo dell'interfaccia.

## Fase 7

- **Ambito interpretato**: la Fase 7 aggiunge l'esportazione dei risultati in CSV e JSON senza nuove dipendenze. PDF e XLSX richiederebbero librerie aggiuntive e restano rinviati; l'utente può aprire il CSV in un foglio di calcolo.
- **Formato CSV**: separatore `;` per l'uso con impostazioni italiane, UTF-8 con BOM per Excel, fine riga `CRLF`, valori con separatori o virgolette protetti. Ogni CSV contiene il disclaimer del modulo e il limite generale sui crolli BFS.
- **Formato JSON**: un solo documento con `schemaVersion`, metadati, i quattro moduli e i disclaimer. È pensato per integrazioni e verifica, non come formato normativo.
- **Separazione**: `src/modules/report.ts` è puro e deterministico; `src/ui/download.ts` è l'unico punto che crea il file nel browser. Il pannello espone due callback e non conosce il Simulator.
- **Nomi file**: progetto, modulo e data ISO normalizzati in minuscolo; i caratteri accentati vengono traslitterati e i simboli sostituiti con `-`.
- **Limite**: il report descrive l'ultimo calcolo. Non allega il progetto `.demoplan` e non ne verifica la coerenza con il file aperto.

## Fase 8

- **Ambito interpretato**: la Fase 8 rende persistenti i dati professionali nel file `.demoplan`, in formato v2, senza introdurre nuove dipendenze. Non vengono ancora aggiunti report PDF/XLSX, import IFC/OBJ o scenari multiutente.
- **Compatibilità**: i file v1 restano leggibili e producono metadati null. I file v2 salvano `projectName` e `designLevelM` in JSON UTF-8, protetti dal CRC esistente. I metadati non validi o fuori limite fanno fallire il caricamento con `METADATI PROGETTO NON VALIDI`.
- **Persistenza nel software**: il salvataggio usa il nome della simulazione e la quota di progetto corrente; il caricamento applica entrambi prima di ricostruire il mondo. La rigenerazione della mappa riporta la quota di progetto al livello del terreno, come per una nuova simulazione.
- **Brand**: il titolo del documento usa il brand configurabile invece del vecchio nome hard-coded `Destructor Simulator`.
- **Separazione parziale**: `projectFormat.ts` rimane senza dipendenze dal DOM e utilizzabile in worker; i metadati sono validati esplicitamente e non contengono dati voxel.

## Fase 9

- **Ambito interpretato**: la Fase 9 aggiunge l'esportazione in PDF senza dipendenze esterne, tramite un generatore minimo in src/modules/pdfReport.ts. Non introduce librerie PDF e non produce ancora XLSX, import IFC/OBJ o scenari multiutente.
- **PDF**: il documento usa font standard (Helvetica e Helvetica-Bold), pagine A4, intestazioni, tabelle testuali e disclaimer. I caratteri oltre Latin-1 vengono sostituiti con ?; gli accenti italiani piu comuni restano leggibili.
- **Separazione**: il modulo è puro e deterministico; src/ui/download.ts gestisce il salvataggio locale anche per i byte. Il pannello espone un callback aggiuntivo e non conosce il Simulator.
- **Limiti**: il PDF è un report testuale semplice, senza grafici, immagini o firme digitali. Per analisi tabellari avanzate restano CSV e JSON.
## Fase 10

- **Ambito interpretato**: la Fase 10 aggiunge scenari locali e confronto, senza backend o sincronizzazione multiutente. Non vengono ancora aggiunti report XLSX, import IFC/OBJ o separazione completa engine/viewer/modules.
- **Persistenza**: gli scenari restano in memoria e non vengono scritti nel file .demoplan. Il limite è cinque scenari per sessione.
- **Confronto**: il CSV di confronto usa separatore ;, BOM UTF-8 e include base, attuale e delta.
- **Separazione parziale**: scenario.ts è puro e deterministico; il pannello espone callback e non conosce il Simulator.
## Fase 11

- **Ambito interpretato**: la Fase 11 aggiunge l'esportazione XLSX senza dipendenze esterne, tramite un writer ZIP minimo in src/modules/xlsxReport.ts. Non vengono ancora aggiunti import IFC/OBJ, scenari multiutente o separazione completa engine/viewer/modules.
- **XLSX**: il file contiene una scheda per metadati, pianificazione, audit rifiuti, formazione e movimento terra. Le stringhe sono protette con escape XML e il pacchetto usa compressione STORE.
- **Limiti**: non ci sono formule, stili avanzati, grafici o firme digitali. Per analisi tabellari avanzate restano CSV e XLSX base.
## Fase 12

- **Ambito interpretato**: la Fase 12 introduce un servizio di analisi headless (src/modules/analysis.ts) che orchestra indagine, pianificazione, audit, formazione e movimento terra. Non completa ancora la separazione engine/viewer/modules e non aggiunge import IFC/OBJ o scenari multiutente.
- **Separazione parziale**: Simulator.syncModulesPanel usa il servizio invece di chiamare direttamente i moduli. I moduli restano puri e testabili; il servizio è coperto da test di integrazione.
- **Limiti**: il servizio non possiede lo stato del mondo né il rendering; la separazione completa resta nelle fasi successive.
## Fase 13

- **Ambito interpretato**: la Fase 13 aggiunge l'importazione di modelli OBJ con voxelizzazione superficiale, senza dipendenze esterne. Non vengono ancora aggiunti IFC, scenari multiutente o separazione completa engine/viewer/modules.
- **Importazione**: il file viene letto nel browser, analizzato in src/import/objVoxelizer.ts e convertito in voxel con materiale selezionato. Il modello viene centrato e scalato per occupare l'80% della griglia.
- **Limiti**: la voxelizzazione è superficiale (solo triangoli), non riempie l'interno del solido e non preserva unità o scala originale. I modelli complessi possono produrre risultati approssimati.
## Fase 14

- **Ambito interpretato**: la Fase 14 introduce un motore professionale headless (src/engine/professionalEngine.ts) che incapsula analisi, scenari e metadati di progetto. Non completa ancora la separazione engine/viewer/modules e non aggiunge import IFC o scenari multiutente.
- **Separazione parziale**: il motore non dipende dal DOM né da Three.js e può essere testato in isolamento. Il Simulator continua a possedere il mondo voxel e il rendering.
- **Limiti**: il motore non gestisce ancora il voxel world né il rendering; la separazione completa resta nelle fasi successive.
## Fase 15

- **Ambito interpretato**: la Fase 15 aggiunge l'estrazione di metadati da file IFC, senza voxelizzazione né dipendenze esterne. Non vengono ancora aggiunti import IFC completo, scenari multiutente o separazione completa engine/viewer/modules.
- **Importazione**: il file viene letto nel browser e analizzato riga per riga; vengono contate le entità per tipo e estratti i nomi di progetto, sito ed edificio.
- **Limiti**: non viene generata geometria né voxelizzazione. I file IFC complessi possono essere grandi e il parsing è lineare.
## Fase 16

- **Ambito interpretato**: la Fase 16 aggiunge l'export/import di scenari in JSON per la condivisione tra utenti, senza backend. Non vengono ancora aggiunti IFC completo, scenari multiutente in tempo reale o separazione completa engine/viewer/modules.
- **Formato**: il file contiene versione, nome progetto, data di esportazione e lista di scenari. L'importazione valida il formato e aggiunge gli scenari fino al limite di cinque.
- **Limiti**: non c'è sincronizzazione in tempo reale né controllo di concorrenza. Gli scenari importati non vengono salvati nel file .demoplan.
## Fase 18

- **Ambito interpretato**: la Fase 18 aggiunge un store voxel headless (src/engine/voxelDataStore.ts) che possiede i dati e le operazioni base senza dipendenze dal DOM. Non completa ancora la separazione engine/viewer/modules.
- **Separazione parziale**: il motore professionale accetta un VoxelDataStore opzionale. Il Simulator continua a possedere il VoxelWorld (Three.js) per il rendering.
- **Limiti**: il mesher e il rendering restano nel viewer. La separazione completa richiede di rendere il mesher indipendente dal rendering.
## Fase 19

- **Ambito interpretato**: la Fase 19 completa il collegamento tra VoxelWorld e VoxelDataStore: il mondo voxel usa internamente lo store headless e lo espone come dataStore. Il Simulator crea il motore professionale con lo store condiviso.
- **Separazione parziale**: il motore professionale e lo store voxel sono headless e testabili. Il mesher e il rendering restano nel viewer (Three.js).
- **Limiti**: la separazione completa richiede di rendere il mesher indipendente dal rendering, operazione che richiede una riscrittura sostanziale di VoxelWorld.
## Fase 21

- **Ambito interpretato**: la Fase 21 separa il calcolo geometrico dal rendering. `src/engine/chunkMesh.ts` produce buffer tipizzati (posizioni, normali, UV, colori, rugosità, metallo, indici) senza importare Three.js; `src/world/ChunkMesher.ts` resta un adattatore che li converte in `THREE.BufferGeometry`.
- **Colori**: i colori dei materiali sono convertiti da sRGB a spazio lineare nel mesher headless, così il risultato coincide con quello prodotto da `THREE.Color`. Il calcolo non dipende dal renderer.
- **Compatibilità**: `VoxelWorld` continua a usare `buildChunkGeometry`; cambia solo il livello che esegue il meshing. Il comportamento visivo resta invariato.
- **Numeri magici**: livelli di occlusione, jitter di colore, scala UV e limiti di rugosità sono costanti nominate.
- **Limiti**: il mesher resta sincrono e viene eseguito sul thread principale; il passaggio a un worker è una fase successiva. La voxelizzazione IFC e gli scenari multiutente restano da fare.

## Fase 22

- **Ambito interpretato**: la Fase 22 aggiunge la voxelizzazione della geometria IFC, non solo dei metadati. Il parser copre `IFCEXTRUDEDAREASOLID` con profili rettangolari, circolari, arbitrari e compositi, `IFCFACETEDBREP`, `IFCMAPPEDITEM` e le catene `IFCLOCALPLACEMENT`.
- **Approssimazioni**: i profili circolari diventano poligoni da 32 lati; le operazioni booleane usano solo il primo operando; i profili non riconosciuti vengono ignorati. La mesh risultante è una superficie, coerente con la voxelizzazione superficiale già usata per OBJ.
- **Unità**: le coordinate IFC sono usate così come sono; il voxelizzatore adatta automaticamente il modello alla griglia, quindi millimetri e metri producono lo stesso risultato.
- **Limiti**: non sono gestiti i profili con fori, le trasformazioni non rigide dei mapped item, le B-rep avanzate e i materiali IFC. L'importazione sostituisce il mondo corrente, come per OBJ.

## Fase 23

- **Ambito interpretato**: la Fase 23 realizza la collaborazione multiutente senza backend, tramite file di sessione versionati (`demoplan-session`). Ogni scenario condiviso porta autore e data di revisione; l'importazione fonde le sessioni per identificativo di scenario e vince la revisione più recente.
- **Perché non in tempo reale**: un servizio di sincronizzazione richiederebbe autenticazione, persistenza e gestione dei conflitti lato server, fuori dal perimetro di un'applicazione statica. La fusione offline è deterministica e verificabile con test; la sincronizzazione in tempo reale resta documentata come dipendente da un servizio dedicato.
- **Conflitti**: a parità di data vince la revisione locale, così la fusione non dipende dall'ordine dei file. Le revisioni ignorate vengono conteggiate e mostrate all'utente.
- **Identità**: il collaboratore è un nome normalizzato con identificativo stabile ricavato dal nome, salvato in `localStorage`. Non è autenticazione: chiunque può scegliere un nome, quindi non va usato come firma legale.
- **Limiti**: gli scenari restano in memoria e non entrano nel file `.demoplan`; due modifiche simultanee allo stesso scenario richiedono uno scambio esplicito del file. Il limite di cinque scenari vale anche dopo la fusione.

## Fase 24

- **Ambito interpretato**: la Fase 24 allinea il README radice allo stato reale del software. Il documento era fermo alla versione precedente: griglia `128 × 48 × 128`, sorgenti `.js`, nessun salvataggio e terminologia non professionale.
- **Contenuto**: il README descrive DemoPlan, le funzioni disponibili (moduli, report, scenari, sessioni, import OBJ/IFC, salvataggio), i comandi aggiornati, la struttura TypeScript e i limiti dichiarati.
- **Terminologia**: sostituiti gli ultimi riferimenti a "giocatore" con "utente" e rinominata la variabile `game` in `simulator`. Le voci storiche del CHANGELOG sono state riallineate solo dove contenevano terminologia non professionale.
- **Immagine**: rimossa dal README l'immagine `docs/screenshot.png`, assente nel repository; non è stata generata una nuova cattura in questa fase.
- **Limiti**: nessuna funzionalità è cambiata. Il README resta in italiano, coerentemente con la UI predefinita.

## Fase 25

- **Ambito interpretato**: il meshing dei chunk sporchi viene spostato in un Web Worker; `rebuildAll` resta sincrono perché è usato al caricamento del progetto e deve produrre subito tutte le geometrie.
- **Trasferimento**: il worker riceve una slice di 18³ voxel (chunk 16³ più bordo di un voxel) per ogni chunk, non l'intero mondo. I buffer delle slice e delle mesh sono trasferiti con `postMessage`, senza copie.
- **Fallback**: se `Worker` non è disponibile, se la costruzione fallisce o se il worker non risponde entro 2 secondi, `VoxelWorld` termina il client e torna al meshing sincrono, rimettendo in coda i chunk pendenti.
- **Coerenza**: ogni batch porta un epoch; `clear` e `rebuildAll` incrementano l'epoch, così le risposte di richieste precedenti vengono ignorate. Un chunk reso di nuovo sporco durante l'elaborazione viene ricostruito al ciclo successivo.
- **Prestazioni**: il batch massimo è di 48 chunk per frame. Il test di equivalenza confronta slice e lettore completo su una griglia 32³.
- **Limiti**: la Fase 25 non usa ancora `SharedArrayBuffer`; la Fase 26 lo introduce. Il worker è un modulo Vite emesso come file separato. La latenza di un frame può ritardare la comparsa di un chunk modificato. I worker non sono disponibili in ambienti di test Node, quindi il percorso worker non è coperto da test automatici: è coperto il calcolo puro della slice.

## Fase 26

- **Ambito interpretato**: il punto "SharedArrayBuffer/OffscreenCanvas per il meshing" viene realizzato con `SharedArrayBuffer`; `OffscreenCanvas` viene valutato e non applicato, perché il mesher produce buffer tipizzati e non pixel. Usare un canvas offscreen aggiungerebbe un secondo percorso di rendering senza ridurre il lavoro del thread principale, che deve comunque ricevere le geometrie per Three.js.
- **Memoria condivisa**: `VoxelDataStore` alloca il buffer voxel su `SharedArrayBuffer` solo quando `crossOriginIsolated` è vero; in caso contrario resta un normale `Uint8Array`. Il worker riceve il buffer una sola volta e legge i voxel direttamente, senza copiare slice.
- **Header**: `vite.config.ts` invia `Cross-Origin-Opener-Policy: same-origin` e `Cross-Origin-Embedder-Policy: require-corp` su sviluppo e anteprima. Un host statico di produzione deve inviare gli stessi header: senza di essi l'app funziona, ma usa il percorso a slice della Fase 25.
- **Coerenza**: il worker legge il buffer mentre il thread principale può modificarlo. Non è uno snapshot: una mesh può riflettere uno stato intermedio, ma il chunk torna sporco e viene ricostruito al ciclo successivo. L'epoch continua a scartare le risposte di richieste precedenti a `clear` e `rebuildAll`.
- **Fallback**: se `SharedArrayBuffer` non è disponibile, se l'invio del buffer fallisce o se il worker non risponde entro 2 secondi, si torna al percorso a slice e poi, se necessario, al meshing sincrono.
- **Test**: aggiunti test per il rilevamento della memoria condivisa e per l'equivalenza tra meshing dal mondo condiviso, lettore completo e percorso a slice.
- **Limiti**: `SharedArrayBuffer` richiede contesto sicuro e isolamento cross-origin; non è disponibile in tutti gli ambienti di embedding. Il buffer condiviso non viene mai trasferito, quindi il worker non può trattenerlo dopo la chiusura. Restano validi i limiti della Fase 25 su latenza e assenza di test automatici del worker in Node.