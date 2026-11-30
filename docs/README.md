# Destructor Simulator — fase di transizione verso DemoPlan

Il repository è in migrazione verso **DemoPlan**, software tecnico per pianificazione demolizioni, audit rifiuti, formazione e movimento terra. Dopo la Fase 2 l'applicazione esistente resta funzionante, con sorgenti TypeScript strict, grandezze fisiche in unità SI, log strutturati, gestione degli errori e salvataggio in formato binario versionato.

## Avvio

- `npm install`
- `npm run dev`
- Apri il browser all'URL indicato.

Verifica completa:

- `npm run typecheck`
- `npm run lint`
- `npm test`
- `npm run build`

## Controlli correnti

| Azione | Comando |
| --- | --- |
| Movimento / mira | WASD, mouse |
| Rompi blocco (progressivo) | Click sinistro |
| Posiziona blocco selezionato | Click destro |
| Seleziona materiale | Rotella mouse |
| Inventario | E |
| Salto / scatto / volo | Spazio / Shift / V |
| Viste | P |
| Pausa | Esc |
| Salva progetto `.demoplan` | Ctrl+S |
| Carica progetto `.demoplan` o JSON legacy | Ctrl+O |

## Struttura sorgente

- `src/main.ts` — bootstrap con error boundary installato prima del gioco.
- `src/core/Game.ts` — loop, input, camera, HUD, interazione.
- `src/core/logger.ts`, `src/core/errorBoundary.ts` — log strutturati e avvisi all'utente.
- `src/world/` — griglia voxel, mesher, materiali, generazione e computo area di lavoro.
- `src/player/` — controller prima persona (fino alla Fase 4).
- `src/fx/` — polvere, detriti e audio minimo.
- `src/ui/` — HUD, tema e helper DOM.
- `src/domain/` — unità SI, catalogo materiali e formato progetto.
- `src/i18n/` — da introdurre nella Fase 3.

## Unità e dati

- Un voxel misura `voxelSizeM = 0.25 m` (valori ammessi: `0.10`, `0.25`, `0.50`, `1.00` m).
- La griglia predefinita è `128 × 320 × 128` voxel, pari a `32 × 80 × 32 m`.
- Tutte le posizioni della camera/player sono in metri; le coordinate voxel restano indici interi.
- Le densità, i costi e i fattori CO₂ del catalogo sono **valori predefiniti, da verificare**: non sono dati normativi né prezzi ufficiali.

## Stato della transizione

Le funzioni professionali (scenari, report PDF/XLSX, import IFC/OBJ, formazione, movimento terra) sono implementate nelle fasi successive. Il computo si limita al conteggio iniziale dei voxel nell'area di lavoro; il limite attuale dei crolli resta quello descritto in `docs/mondo.md`.

Dettagli tecnici sulla robustezza e sul formato dei file: `docs/robustezza.md`.
