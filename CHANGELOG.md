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
