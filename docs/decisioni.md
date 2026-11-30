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
