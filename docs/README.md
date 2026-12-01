# DemoPlan — stato della transizione

Il repository è in migrazione verso **DemoPlan**, software tecnico per pianificazione demolizioni, audit rifiuti, formazione e movimento terra. Dopo la Fase 7 l'applicazione esistente resta funzionante, con sorgenti TypeScript strict, grandezze fisiche in unità SI, log strutturati, gestione degli errori, salvataggio in formato binario versionato, tema nero/arancione, interfaccia localizzabile (italiano predefinito), strumenti tecnici neutri, comandi reversibili con registro operazioni, quattro moduli professionali di analisi e report esportabili in CSV/JSON.

## Avvio

- `npm install`
- `npm run dev`
- Apri il browser all'URL indicato.

Verifica completa:

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`
- `npm run check:colors` verifica che la palette sia definita solo nei file del tema.

## Controlli correnti

| Azione | Comando |
| --- | --- |
| Movimento / mira | WASD, mouse |
| Seleziona strumento (ispezione / demolizione / posizionamento) | 1 / 2 / 3 |
| Applica strumento attivo | Click sinistro |
| Posiziona materiale selezionato | Click destro |
| Seleziona materiale | Rotella mouse |
| Catalogo materiali | E |
| Salto / scatto / volo | Spazio / Shift / V |
| Viste | P |
| Pausa | Esc |
| Connessione a terra (non verifica strutturale) | K |
| Moduli professionali | F |
| Annulla / ripeti comando | Ctrl+Z / Ctrl+Y |
| Salva progetto `.demoplan` | Ctrl+S |
| Carica progetto `.demoplan` o JSON legacy | Ctrl+O |

## Struttura sorgente

- `src/main.ts` — bootstrap con error boundary installato prima del software.
- `src/core/Simulator.ts` — loop, input, camera, HUD, interazione.
- `src/core/logger.ts`, `src/core/errorBoundary.ts` — log strutturati e avvisi all'utente.
- `src/core/actionLog.ts` — registro operazioni con sequenza e timestamp ISO.
- `src/core/commands.ts` — comandi voxel reversibili e cronologia undo/redo.
- `src/world/` — griglia voxel, materiali, generazione, computo area di lavoro e adattatore del mesher al renderer.
- `src/engine/` — mesher headless, store voxel e motore professionale senza dipendenze dal DOM.
- `src/player/` — controller prima persona.
- `src/fx/` — polvere, detriti e audio minimo.
- `src/ui/` — HUD, tema, helper DOM, pannello Lit degli strumenti e pannello Lit dei moduli.
- `src/domain/` — unità SI, catalogo materiali, formato progetto e strumenti tecnici.
- `src/modules/` — indagine voxel, pianificazione, audit rifiuti, formazione e movimento terra.
- `src/import/` — parsing OBJ, metadati IFC e geometria IFC verso mesh voxelizzabili.
- `src/app/brand.ts` — nome DemoPlan configurabile e provvisorio.
- `src/ui/theme.css`, `src/ui/theme.ts` — palette nero/arancione e variabili CSS.
- `src/i18n/` — dizionari tipizzati italiano/inglese e applicazione `data-i18n`.

## Unità e dati

- Un voxel misura `voxelSizeM = 0.25 m` (valori ammessi: `0.10`, `0.25`, `0.50`, `1.00` m).
- La griglia predefinita è `128 × 320 × 128` voxel, pari a `32 × 80 × 32 m`.
- Tutte le posizioni della camera/player sono in metri; le coordinate voxel restano indici interi.
- Le densità, i costi e i fattori CO₂ del catalogo sono **valori predefiniti, da verificare**: non sono dati normativi né prezzi ufficiali.

## Stato della transizione

I quattro moduli professionali sono ora disponibili come computi e pannelli operativi, con esportazione CSV della scheda attiva, JSON completo, PDF, XLSX e confronto scenari. Sono inoltre disponibili importazione OBJ (voxelizzazione superficiale), estrazione metadati IFC, export/import di scenari in JSON, metadati persistenti nel formato v2 e un motore professionale headless. Il motore professionale, lo store voxel e il mesher sono headless e testabili: il calcolo geometrico vive in `src/engine/`, mentre `src/world/ChunkMesher.ts` si limita a caricare i buffer nel renderer. Il meshing dei chunk sporchi avviene in un Web Worker: con l'isolamento cross-origin il worker legge il buffer voxel condiviso, altrimenti riceve slice da 18³ voxel, con fallback sincrono quando i Worker non sono disponibili. Resta da valutare solo un eventuale servizio di sincronizzazione in tempo reale. La geometria IFC viene voxelizzata per estrusi, B-rep sfaccettati e mapped item, con approssimazioni dichiarate in `docs/decisioni.md`. Le sessioni di collaborazione scambiano scenari con autore e data e li fondono in modo deterministico, senza backend. Il limite attuale dei crolli resta quello descritto in `docs/mondo.md`.

Dettagli tecnici sulla robustezza e sul formato dei file: `docs/robustezza.md`. Per tema, brand e localizzazione: `docs/interfaccia.md`. Per strumenti e registro operazioni: `docs/strumenti.md`. Per comandi e undo: `docs/comandi.md`. Per i moduli professionali: `docs/moduli.md`.
