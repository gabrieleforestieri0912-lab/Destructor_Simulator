# Destructor Simulator

Simulatore voxel in stile Minecraft: mondo piatto di erba con alberi, distruzione blocchi a mano.

## Avvio
- `npm install`
- `npm run dev`
- Apri il browser all'URL indicato.

## Controlli
- WASD movimento, mouse mira
- Click sinistro: rompe blocco
- Click destro: (disabilitato)
- E: inventario
- Spazio: salto, Shift: scatta, V: volo
- Esc: pausa

## Struttura
- `src/core/Game.js` logica principale
- `src/world/` voxel world, materiali, generazione
- `src/player/` player, collisioni
- `src/ui/HUD.js` interfaccia

## Generazione mondo
- Pavimento erba (GY blocchi), alberi randomici.

## Collisioni
- Player alto 1.8, passaggio porte di 2 blocchi.