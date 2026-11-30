# Architettura

- `src/main.js`: bootstrap.
- `src/core/Game.js`: loop principale, input, camera, HUD, audio.
- `src/world/VoxelWorld.js`: storage voxel, chunk mesh, raycast.
- `src/world/worldgen.js`: generazione pavimento erba + alberi.
- `src/world/constants.js`: dimensioni mondo (128×320×128), spawn.
- `src/player/Player.js`: movimento e collisioni AABB.
- `src/ui/HUD.js`: interfaccia e inventario.
- `src/fx/`: particelle, detriti, audio.

Il mondo è stored come array di ID materiale; i chunk da 16³ vengono meshati con ChunkMesher.
