# Architettura

Stato dopo la Fase 1: sorgenti `.ts`, configurazione strict, nessun file `.js` in `src/`.

- `src/main.ts`: bootstrap; espone `window.__destructor` solo in sviluppo.
- `src/core/Game.ts`: loop principale, input, camera, HUD e interazione con il mondo.
- `src/world/VoxelWorld.ts`: storage voxel (`Uint8Array`), chunk mesh, raycast e supporto BFS.
- `src/world/ChunkMesher.ts`: costruzione geometria dei chunk.
- `src/world/worldgen.ts`: generazione pavimento erba + alberi con seed.
- `src/world/constants.ts`: configurazione griglia, dimensione voxel e spawn in metri.
- `src/world/materials.ts`: ID materiali e proprietà di rendering/audio.
- `src/player/Player.ts`: controller prima persona e collisioni AABB.
- `src/ui/HUD.ts`: interfaccia e inventario; `src/ui/requireElement.ts` valida gli elementi DOM obbligatori.
- `src/fx/`: polvere, detriti e audio minimo.
- `src/domain/units.ts`: grandezze SI con tipi branded.
- `src/domain/materialCatalog.ts`: catalogo materiali e mapping esplicito dagli ID voxel.

Il mondo è memorizzato come array di ID materiale; i chunk da 16³ vengono meshati con `ChunkMesher`. Le dipendenze puntano verso il basso: `domain` non accede al DOM, `world` non accede al DOM, `ui` non modifica il mondo.

Le fasi successive introdurranno la separazione completa `engine`/`viewer`/`modules`, i worker e il formato progetto `.demoplan`.
