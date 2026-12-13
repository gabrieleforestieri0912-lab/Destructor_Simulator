# Destructor Simulator

Sandbox di demolizione voxel in prima persona, interamente in JavaScript con **Three.js** e **Vite**.

Una villa a due piani generata proceduralmente (giardino, recinzione, auto, alberi) costruita
cubo per cubo: **ogni voxel è distruggibile**, pavimenti e fondamenta comprese. La struttura
crolla davvero quando perde i supporti, con detriti, polvere, schegge, suoni sintetizzati e
post-processing.

## Requisiti

- Node.js 18+ (testato con Node 22)
- Browser desktop con WebGL2 (Chrome, Edge, Firefox)
- Consigliata una GPU dedicata per i 60 FPS a qualità alta

## Installazione e avvio

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Destructor_Simulator.git
cd Destructor_Simulator
npm install
npm run dev
```

Apri l'indirizzo mostrato da Vite (di solito `http://localhost:5173`) e clicca
**CLICCA PER GIOCARE**.

Build di produzione:

```bash
npm run build
npm run preview
```

## Comandi

| Tasto | Azione |
| --- | --- |
| `WASD` | Movimento |
| `Mouse` | Mira |
| `LMB` | Usa lo strumento attivo |
| `1` – `4` | Mazza, Trapano, Esplosivi, Laser |
| `5` / `E` | Entra o esci dal bulldozer (se sei vicino) |
| `Shift` | Corsa |
| `Spazio` | Salto |
| `V` | Volo libero |
| `R` (due volte) | Rigenera una nuova mappa |
| `M` | Muto |
| `H` | Mostra/nascondi i comandi |
| `Esc` | Pausa |

Nel bulldozer: `W/S` acceleratore e retromarcia, `A/D` sterzo, `E` per scendere.

## Strumenti

- **Mazza** — colpo pesante ravvicinato, buono per aprire varchi.
- **Trapano** — distruzione continua a corto raggio.
- **Esplosivi** — granata a tempo con onda d'urto, flash e detonazione a catena.
- **Laser** — taglio continuo a distanza con raggio visibile.
- **Bulldozer** — veicolo guidabile con lama frontale che abbatte tutto sul suo cammino.

## Come funziona

- **Mondo voxel puro**: griglia `128 × 48 × 128` (32 m × 12 m × 32 m), 1 voxel = 25 cm.
  I dati stanno in un unico `Uint8Array`; la superficie esterna è a 2,5 m.
- **Meshing a chunk**: chunk da `16³` voxel, ognuno con una `BufferGeometry` unita,
  ambient occlusion cotta per vertice, vertex color per materiale e attributi custom
  `aRough`/`aMetal` per il look PBR. Il vetro è in un bucket trasparente separato.
- **Crolli strutturali**: quando si distrugge qualcosa, una BFS parte dai voxel rimossi e
  verifica il collegamento a terra. I componenti non supportati vengono rimossi e
  trasformati in detriti (raggruppati in blocchi per i crolli grossi).
- **Distruzione**: sfere e box voxel (`destroySphere`/`destroyBox`) con bordo irregolare;
  il raycast DDA sceglie il punto di impatto.
- **Fisica leggera fatta a mano**: detriti e particelle sono `InstancedMesh`/`Points`
  simulati su CPU, senza motore fisico.
- **Audio procedurale**: Web Audio API, nessun file audio. Impatti per materiale,
  esplosioni, trapano, laser, motore del bulldozer e ambiente.
- **Rendering**: Sky fisico, ombre PCF soft, `RoomEnvironment` per i riflessi,
  bloom, SMAA, ACES tone mapping.

## Struttura del progetto

```
index.html                  HUD, overlay e canvas
src/
  main.js                   entry point
  style.css                 stile di HUD e overlay
  core/Game.js              orchestrazione, input, punteggio, post-processing
  world/
    constants.js            dimensioni, spawn, area obiettivo
    materials.js            tabella materiali e proprietà PBR
    textures.js             texture di dettaglio + normal map procedurali
    ChunkMesher.js          generazione mesh per chunk con AO
    VoxelWorld.js           dati voxel, raycast, distruzione, supporti, crolli
    worldgen.js             villa, giardino, recinzione, auto, alberi
  player/
    Player.js               controller FPS, collisioni AABB, volo, head bob
    Tools.js                viewmodel e logica dei 4 strumenti
    Bulldozer.js            modello, guida e lama demolitrice
  fx/
    Debris.js               detriti instanziati
    Particles.js            polvere, fumo, scintille
    AudioEngine.js          audio sintetizzato
  ui/HUD.js                 aggiornamento HUD
```

## Note sulle prestazioni

Il collo di bottiglia è la ricostruzione delle mesh dei chunk vicini alla distruzione.
Con la mazza o il trapano vengono toccati pochi chunk per colpo; con le esplosioni e il
bulldozer molti di più. Se su una macchina meno recente scende sotto i 60 FPS si può:

- abbassare `MAX_DEBRIS` / `MAX_PARTICLES` in `src/world/constants.js`;
- ridurre il pixel ratio massimo in `Game.setupRenderer`;
- disattivare lo shadow map o il pass SMAA in `Game.setupPost`.

## Limiti noti

- Niente salvataggio: ogni ricaricamento rigenera una mappa nuova.
- Il bulldozer non ha collisioni proprie: avanza distruggendo ciò che ha davanti.
- L'acqua e i fluidi non sono simulati.

## Licenza

Rilasciato sotto licenza **MIT**. Vedi [LICENSE](LICENSE).
