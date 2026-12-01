# Changelog

## [0.1.0] — 2026-11-30

### Fase 0 — Tooling

- Aggiunti TypeScript strict, ESLint, Prettier, Vitest e copertura V8.
- Aggiunto `npm run typecheck`, `lint`, `test`, `format`.
- `npm run build` ora fallisce se typecheck o lint falliscono.
- Aggiunta CI GitHub Actions.

### Fase 1 — Migrazione TS di base, unità e catalogo

- Convertiti a TypeScript strict i moduli `world`, `materials`, `constants`, `player`, `fx`, `ui` e `core`.
- Introdotte le unità SI con tipi branded in `src/domain/units.ts`.
- Introdotto il catalogo materiali modificabile con mapping esplicito ID voxel → categoria in `src/domain/materialCatalog.ts`.
- Risolti i conflitti su dimensione del voxel: `voxelSizeM = 0,25 m`, griglia `128 × 320 × 128`, spawn calcolato in metri.
- Rimossi gli script orfani `Tools.js` e `Bulldozer.js` e il codice HUD morto.
- Aggiunti test su conversioni unità, catalogo e mapping materiali.
- Aggiornata la documentazione in `docs/`.

### Fase 2 — Robustezza, log strutturati e formato progetto

- Aggiunto `src/core/logger.ts`: eventi strutturati con livelli, cronologia limitata e sanificazione delle chiavi sensibili.
- Aggiunto `src/core/errorBoundary.ts`: gestori globali di `error`/`unhandledrejection` e pannello errore in italiano senza dettagli interni.
- Aggiunto `src/domain/projectFormat.ts`: formato binario `.demoplan` versionato, RLE e CRC-32, con validazione senza eccezioni sui dati utente.
- Salvataggio ora in `.demoplan`; caricamento compatibile anche con i vecchi file JSON.
- Corretto `countTargets`: ora chiamato dopo generazione e caricamento, con logica estratta in `src/world/targetCount.ts`.
- Aggiunti test su logger, error boundary, formato progetto e computo area di lavoro (29 test totali).
- Aggiornata la documentazione, incluso `docs/robustezza.md`.

### Fase 3 — Tema, brand DemoPlan e i18n

- Introdotti `src/ui/theme.css` e `src/ui/theme.ts` con palette nero `#000000` e arancione `#FF8000`; `src/style.css` usa solo variabili CSS.
- Aggiunto `npm run check:colors` (incluso in build e CI), con verifica sia delle violazioni sia della presenza dei colori nei file consentiti. Il mondo 3D resta escluso dalla palette.
- Aggiunto `src/app/brand.ts`: nome DemoPlan provvisorio e configurabile via `VITE_BRAND_NAME`.
- Aggiunta infrastruttura i18n tipizzata in `src/i18n/` con italiano predefinito, inglese allineato e traduzione `data-i18n`.
- Deciso l'uso di Lit come framework UI per i pannelli professionali (introduzione prevista in Fase 4), annotato in `docs/decisioni.md`.
- Aggiunti test su brand, tema e i18n (37 test totali).
- Aggiornata la documentazione, incluso `docs/interfaccia.md`.

### Fase 4 — Strumenti tecnici neutri e primo pannello Lit

- Aggiunto `src/domain/tools.ts`: ispezione, demolizione e posizionamento con ID stabili, portate in metri e flag `destructive`.
- Tasti `1`/`2`/`3` per selezionare lo strumento; click sinistro applica lo strumento attivo, click destro resta il posizionamento rapido.
- Aggiunto `src/core/actionLog.ts`: registro operazioni con sequenza, timestamp ISO e limite di 50 voci. Non è ancora un sistema undo.
- Aggiunto `src/ui/ToolPanel.ts`: web component Lit `<demoplan-tool-panel>` con strumenti, materiale, ispezione, registro e dichiarazione sui crolli BFS.
- Aggiunta la dipendenza `lit` senza decorator TypeScript; l'HUD imperativo resta invariato.
- Etichette non professionali sostituite con termini tecnici; rimossi i pannelli non più utilizzati.
- Aggiunti test su strumenti e registro operazioni (44 test totali).
- Aggiornata la documentazione, incluso `docs/strumenti.md`.

### Fase 5 — Comandi reversibili e undo

- Aggiunto `src/core/commands.ts`: `VoxelEditCommand` e `CommandHistory` con stack undo/redo separati e limite di 50 comandi.
- Collegati demolizione e posizionamento alla catena dei comandi; l'ID del comando è il numero di sequenza del registro operazioni.
- Aggiunti `Ctrl+Z` (annulla), `Ctrl+Y` e `Ctrl+Shift+Z` (ripeti).
- `undo` e `redo` sono tracciati nel registro operazioni e mostrati nel pannello Lit con le rispettive disponibilità.
- Rimossa la vecchia pila `buildUndo`, non collegata a tasti e limitata al posizionamento.
- Aggiunti test su comandi, cronologia e nuove chiavi i18n (52 test totali).
- Aggiornata la documentazione, incluso `docs/comandi.md`.

### Fase 6 — Moduli professionali

- Aggiunto `src/modules/voxelSurvey.ts`: scansione unica dell'area di lavoro con conteggi per materiale, strati e colonne.
- Aggiunto `src/modules/planning.ts`: piano indicativo in bande di quota con volume e massa stimata per fase.
- Aggiunto `src/modules/wasteAudit.ts`: audit rifiuti per categoria, con massa, recupero, costi, CO₂ e codici mancanti.
- Aggiunto `src/modules/training.ts`: percorso dimostrativo basato sulle azioni registrate; non certifica competenze.
- Aggiunto `src/modules/earthworks.ts`: taglio, riempimento e bilancio netto rispetto alla quota di progetto.
- Aggiunto `src/ui/ModulesPanel.ts` (`<demoplan-modules-panel>`), aperto con `F`, con schede per i quattro moduli e quota di progetto modificabile.
- La scansione viene eseguita su richiesta e memorizzata; il pannello offre **RICALCOLA**.
- I tasti della simulazione vengono ignorati mentre un campo numerico ha il fuoco.
- Aggiunti test su indagine, pianificazione, audit, formazione e movimento terra (74 test totali).
- Aggiornata la documentazione, incluso `docs/moduli.md`.

### Fase 7 — Report esportabili

- Aggiunto `src/modules/report.ts`: report versionato con metadati, i quattro moduli e i disclaimer.
- Aggiunta esportazione CSV della scheda attiva e JSON completo dal pannello dei moduli.
- Aggiunto `src/ui/download.ts` per il salvataggio locale del file, senza servizi esterni.
- I CSV usano separatore `;`, UTF-8 con BOM e protezione dei valori con separatori o virgolette; ogni file riporta i limiti dichiarati.
- I nomi file sono normalizzati da progetto, modulo e data.
- Aggiunti test sul report, sui CSV, sul JSON e sui nomi file (81 test totali).
- Aggiornata la documentazione, incluso `docs/moduli.md` e `docs/decisioni.md`.

### Fase 8 — Metadati di progetto persistenti

- Esteso il formato `.demoplan` alla versione 2 con metadati professionali (`projectName`, `designLevelM`) in JSON UTF-8.
- I file v1 restano leggibili e producono metadati null; i file v2 non validi sono rifiutati con `METADATI PROGETTO NON VALIDI`.
- Il salvataggio include nome della simulazione e quota di progetto; il caricamento li applica prima di ricostruire il mondo.
- La rigenerazione della mappa riporta la quota di progetto al livello del terreno.
- Il titolo del documento usa il brand configurabile invece del vecchio nome hard-coded.
- Aggiunti test sul round-trip v2, sulla compatibilità v1 e sulla validazione dei metadati (84 test totali).
- Aggiornata la documentazione, incluso `docs/robustezza.md` e `docs/decisioni.md`.

### Fase 9 — Report PDF

- Aggiunto src/modules/pdfReport.ts: generatore PDF minimo senza dipendenze esterne.
- Aggiunto pulsante **ESPORTA PDF** nel pannello dei moduli.
- Aggiunto downloadBytesFile in src/ui/download.ts.
- Aggiunti test sul PDF (85 test totali).
- Aggiornata la documentazione, incluso docs/moduli.md e docs/decisioni.md.
### Fase 10 — Scenari locali

- Aggiunto src/modules/scenario.ts: istantanee e confronto tra scenari.
- Aggiunta scheda **Scenari** nel pannello dei moduli, con salvataggio, selezione, eliminazione ed esportazione.
- Aggiunti test sui moduli esistenti invariati (85 test totali).
- Aggiornata la documentazione, incluso docs/moduli.md e docs/decisioni.md.
### Fase 11 — Report XLSX

- Aggiunto src/modules/xlsxReport.ts: esportazione XLSX senza dipendenze esterne.
- Aggiunto pulsante **ESPORTA XLSX** nel pannello dei moduli.
- Aggiunti test sul file XLSX (86 test totali).
- Aggiornata la documentazione, incluso docs/moduli.md e docs/decisioni.md.
### Fase 12 — Servizio di analisi

- Aggiunto src/modules/analysis.ts: calcolo integrato dei moduli professionali.
- Simulator usa il servizio per aggiornare il pannello moduli.
- Aggiunti test di integrazione (88 test totali).
- Aggiornata la documentazione, incluso docs/decisioni.md.
### Fase 13 — Importazione OBJ

- Aggiunto src/import/objVoxelizer.ts: parser OBJ e voxelizzazione superficiale.
- Aggiunto comando I per importare un modello OBJ nel mondo voxel.
- Aggiunti test sull'importazione (92 test totali).
- Aggiornata la documentazione, incluso docs/controlli.md e docs/decisioni.md.
### Fase 14 — Motore professionale headless

- Aggiunto src/engine/professionalEngine.ts: motore professionale senza dipendenze dal DOM.
- Aggiunti test sul motore (96 test totali).
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.
### Fase 15 — Metadati IFC

- Aggiunto src/import/ifcMetadata.ts: estrazione metadati IFC.
- Aggiunto comando G per importare metadati IFC.
- Aggiunti test sui metadati IFC (100 test totali).
- Aggiornata la documentazione, incluso docs/controlli.md e docs/decisioni.md.
### Fase 16 — Export/import scenari

- Aggiunto src/modules/scenarioExport.ts: serializzazione e parsing di scenari in JSON.
- Aggiunti pulsanti **ESPORTA SCENARI** e **IMPORTA SCENARI** nel pannello.
- Aggiunti test sull'export/import (102 test totali).
- Aggiornata la documentazione, incluso docs/decisioni.md.
### Fase 18 — Store voxel headless

- Aggiunto src/engine/voxelDataStore.ts: store voxel senza dipendenze dal DOM.
- Il motore professionale accetta un VoxelDataStore opzionale.
- Aggiunti test sullo store (106 test totali).
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.
### Fase 19 — Collegamento VoxelWorld e VoxelDataStore

- VoxelWorld usa internamente il VoxelDataStore e lo espone come dataStore.
- Il Simulator crea il motore professionale con lo store condiviso.
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.
### Fase 21 — Mesher headless e separazione dal rendering

- Aggiunto src/engine/chunkMesh.ts: mesher puro che produce buffer tipizzati senza Three.js.
- src/world/ChunkMesher.ts diventa un adattatore da buffer a THREE.BufferGeometry.
- Aggiunti test sul mesher (113 test totali).
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.
### Fase 22 - Voxelizzazione IFC

- Aggiunto src/import/ifcGeometry.ts: estrusi, B-rep sfaccettati, mapped item e placement.
- Il comando G ora voxelizza la geometria IFC e non solo i metadati.
- Aggiunti test sulla geometria IFC (122 test totali).
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.
### Fase 23 - Sessioni di collaborazione

- Aggiunto src/modules/collaboration.ts: sessioni versionate con autore e data, fusione deterministica per scenario.
- Aggiunto il nome collaboratore persistente e i comandi esporta/importa sessione nella scheda Scenari.
- Validazione condivisa degli scenari in src/modules/scenario.ts, senza asserzioni di tipo.
- Aggiunti test sulle sessioni (131 test totali).
- Aggiornata la documentazione, incluso docs/moduli.md e docs/decisioni.md.
### Fase 24 - README e terminologia professionale

- Riscritto README.md su DemoPlan: griglia reale, funzioni, comandi, struttura TypeScript e limiti dichiarati.
- Corretto docs/controlli.md: righe unite e descrizione dell'importazione IFC aggiornata.
- Rimossi gli ultimi riferimenti a terminologia non professionale in codice e documentazione.
- Aggiornata la documentazione, incluso README.md, docs/controlli.md e docs/decisioni.md.
### Fase 25 - Mesher in un Web Worker

- Aggiunto src/engine/chunkSlice.ts: slice 18³ e meshing di un chunk senza il mondo completo.
- Aggiunti worker, client e protocollo in src/world/chunkWorker*.ts, con fallback sincrono e timeout.
- VoxelWorld invia i chunk sporchi al worker e ignora le risposte di richieste precedenti tramite epoch.
- Aggiunti test di equivalenza tra slice e lettore completo (137 test totali).
- Aggiornata la documentazione, incluso docs/architettura.md e docs/decisioni.md.

### Fase 26 - Memoria condivisa per il meshing

- Aggiunto src/engine/sharedMemory.ts: rilevamento dell'isolamento cross-origin e allocazione del buffer voxel.
- VoxelDataStore usa SharedArrayBuffer quando disponibile; il worker legge direttamente il mondo senza copiare slice.
- Aggiunti gli header COOP/COEP a sviluppo e anteprima in vite.config.ts, con fallback a slice senza isolamento.
- Aggiunti src/engine/chunkShared.ts e test di equivalenza tra mondo condiviso, lettore completo e slice (143 test totali).
- Valutato OffscreenCanvas e non applicato al meshing, che produce buffer e non pixel.
- Aggiornata la documentazione, incluso README.md, docs/architettura.md e docs/decisioni.md.