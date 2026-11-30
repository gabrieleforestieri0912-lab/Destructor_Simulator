# Destructor Simulator — fase di transizione verso DemoPlan

Il repository è in migrazione verso **DemoPlan**, software tecnico per pianificazione demolizioni, audit rifiuti, formazione e movimento terra. In questa fase (Fase 1) l'applicazione esistente resta funzionante, ma il codice sorgente è TypeScript strict e le grandezze fisiche sono in unità SI.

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
| Salva mappa (legacy) | Ctrl+S |
| Carica mappa (legacy) | Ctrl+O |

## Struttura sorgente

- `src/core/Game.ts` — loop, input, camera, HUD, interazione.
- `src/world/` — griglia voxel, mesher, materiali e generazione.
- `src/player/` — controller prima persona (fino alla Fase 2).
- `src/fx/` — polvere, detriti e audio minimo.
- `src/ui/` — HUD, tema e helper DOM.
- `src/domain/` — unità SI e catalogo materiali.
- `src/i18n/` — da introdurre nella Fase 3.

## Unità e dati

- Un voxel misura `voxelSizeM = 0.25 m` (valori ammessi: `0.10`, `0.25`, `0.50`, `1.00` m).
- La griglia predefinita è `128 × 320 × 128` voxel, pari a `32 × 80 × 32 m`.
- Tutte le posizioni della camera/player sono in metri; le coordinate voxel restano indici interi.
- Le densità, i costi e i fattori CO₂ del catalogo sono **valori predefiniti, da verificare**: non sono dati normativi né prezzi ufficiali.

## Stato della transizione

Le funzioni professionali (computo, scenari, report PDF/XLSX, import IFC/OBJ, formazione, movimento terra) sono implementate nelle fasi successive. Il limite attuale dei crolli resta quello descritto in `docs/mondo.md`.
