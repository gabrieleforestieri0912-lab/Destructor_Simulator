# Architettura

Stato dopo la Fase 6: sorgenti `.ts`, configurazione strict, nessun file `.js` in `src/` (escluso lo script Node `scripts/check-colors.mjs`).

- `src/main.ts`: bootstrap; installa l'error boundary ed espone `window.__destructor` solo in sviluppo.
- `src/core/Simulator.ts`: loop principale, input, camera, HUD e interazione con il mondo.
- `src/core/logger.ts`: eventi strutturati con sanificazione dei dati sensibili.
- `src/core/errorBoundary.ts`: gestori globali e pannello errore in italiano.
- `src/world/VoxelWorld.ts`: storage voxel (`Uint8Array`), chunk mesh, raycast e supporto BFS.
- `src/world/ChunkMesher.ts`: costruzione geometria dei chunk.
- `src/world/worldgen.ts`: generazione pavimento erba + alberi con seed.
- `src/world/constants.ts`: configurazione griglia, dimensione voxel e spawn in metri.
- `src/world/materials.ts`: ID materiali e proprietà di rendering/audio.
- `src/player/Player.ts`: controller prima persona e collisioni AABB.
- `src/ui/HUD.ts`: interfaccia e inventario; `src/ui/requireElement.ts` valida gli elementi DOM obbligatori.
- `src/ui/theme.css`, `src/ui/theme.ts`: palette nero/arancione e variabili CSS.
- `src/ui/ToolPanel.ts`: primo web component Lit, affiancato all'HUD imperativo.
- `src/ui/ModulesPanel.ts`: secondo web component Lit per pianificazione, audit, formazione e movimento terra.
- `src/core/actionLog.ts`: registro operazioni in memoria.
- `src/core/commands.ts`: comandi reversibili e cronologia undo/redo.
- `src/domain/tools.ts`: strumenti tecnici neutri e portate in metri.
- `src/modules/voxelSurvey.ts`: scansione condivisa di materiali, strati e colonne.
- `src/modules/planning.ts`: piano indicativo in bande di quota.
- `src/modules/wasteAudit.ts`: computo rifiuti per categoria di catalogo.
- `src/modules/training.ts`: avanzamento dell'esercitazione, senza certificazione.
- `src/modules/earthworks.ts`: taglio, riempimento e bilancio geometrico.
- `src/modules/report.ts`: report versionato con metadati e export CSV/JSON.
- `src/ui/download.ts`: salvataggio locale dei file di report.
- `src/app/brand.ts`: identità DemoPlan configurabile.
- `src/i18n/`: dizionari tipizzati e traduzione degli elementi `data-i18n`.
- `src/fx/`: polvere, detriti e audio minimo.
- `src/domain/units.ts`: grandezze SI con tipi branded.
- `src/domain/materialCatalog.ts`: catalogo materiali e mapping esplicito dagli ID voxel.
- `src/domain/projectFormat.ts`: formato `.demoplan` versionato con RLE e CRC-32.
- `src/world/targetCount.ts`: conteggio puro dei voxel nell'area di lavoro.

Il mondo è memorizzato come array di ID materiale; i chunk da 16³ vengono meshati con `ChunkMesher`. Le dipendenze puntano verso il basso: `domain` non accede al DOM, `world` non accede al DOM, `ui` non modifica il mondo.

I moduli professionali sono calcoli puri in `src/modules/` e non accedono al DOM; `Simulator` fornisce loro i dati del mondo e assegna i risultati al pannello Lit. `src/modules/report.ts` serializza gli stessi risultati in CSV/JSON e `src/ui/download.ts` gestisce il salvataggio locale. Le fasi successive porteranno report PDF/XLSX, import IFC/OBJ, la separazione completa `engine`/`viewer`/`modules` e i worker. Il formato progetto `.demoplan` è descritto in `docs/robustezza.md`, gli strumenti in `docs/strumenti.md`, l'undo in `docs/comandi.md` e i moduli in `docs/moduli.md`.
