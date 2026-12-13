# Destructor Simulator

**[▶ Prova la demo nel browser](https://gabrieleforestieri0912-lab.github.io/Destructor_Simulator/)**

Sandbox voxel in prima persona, interamente in JavaScript con **Three.js** e **Vite**: un prato
generato proceduralmente con alberi, dove ogni blocco si può rompere, raccogliere e ricollocare.

![Il prato con gli alberi all'avvio della simulazione](docs/media/anteprima.jpg)

> **English.** Destructor Simulator is a first-person voxel sandbox that runs in the browser
> (Three.js + Vite). Break blocks, collect them into an 8-slot inventory and place them back,
> fly around freely, inspect floating blocks with the structural view, and save or load the map
> as JSON. [Play the demo](https://gabrieleforestieri0912-lab.github.io/Destructor_Simulator/), or
> run it locally with `npm install` and `npm run dev`.

## Requisiti

- Node.js 18+ (testato con Node 22)
- Browser desktop con WebGL2 (Chrome, Edge, Firefox)
- Consigliata una GPU dedicata per la qualità alta

## Installazione e avvio

```bash
git clone https://github.com/gabrieleforestieri0912-lab/Destructor_Simulator.git
cd Destructor_Simulator
npm install
npm run dev
```

Apri l'indirizzo mostrato da Vite (di solito `http://localhost:5173`), premi **CREA SIMULAZIONE**,
scegli le impostazioni e premi **AVVIA SIMULAZIONE**.

Build di produzione:

```bash
npm run build
npm run preview
```

Ogni push su `master` ripubblica la demo su GitHub Pages (`.github/workflows/pages.yml`).

## Impostazioni della simulazione

| Impostazione | Effetto |
| --- | --- |
| Nome e seed | Il seed rende la mappa riproducibile; vuoto = casuale |
| Raggio chunk | Quanti chunk restano caricati intorno al giocatore (2–8) |
| Gravità | Da 1 a 30 m/s² |

Qualità, crolli strutturali e drop materiali compaiono nel menu ma nella versione attuale non
cambiano il gioco: i blocchi rotti vanno direttamente nell'inventario.

## Comandi

| Tasto | Azione |
| --- | --- |
| `WASD` | Movimento |
| `Mouse` | Mira |
| Click sinistro | Rompi blocco (i materiali più duri richiedono più colpi) |
| Click destro | Posiziona il materiale selezionato |
| Rotella | Seleziona il materiale |
| `E` | Inventario |
| `P` | Cambia vista (prima persona, terza persona, frontale) |
| `Shift` | Scatto |
| `Spazio` | Salto |
| `V` | Volo libero |
| `R` | Rigenera la mappa |
| `M` | Muto |
| `K` | Analisi strutturale: segna in rosso i blocchi senza appoggio |
| `H` | Mostra o nasconde i comandi |
| `Ctrl+S` / `Ctrl+O` | Salva la mappa in `destructor-map.json` / carica una mappa |
| `Esc` | Pausa |

## Come funziona

- **Mondo voxel**: griglia `128 × 320 × 128` in un unico `Uint8Array`; il terreno arriva a `y = 10`.
- **Meshing a chunk**: chunk da `16³` voxel, ognuno con una `BufferGeometry` unita,
  ambient occlusion cotta per vertice e vertex color per materiale.
- **Rottura progressiva**: ogni materiale ha una durezza (da 2 a 6 colpi); il raycast DDA
  sceglie il blocco mirato.
- **Inventario e costruzione**: i blocchi rotti finiscono nell'inventario a 8 caselle e si
  possono ricollocare con il click destro.
- **Analisi strutturale**: una BFS cerca i blocchi non collegati al terreno e li evidenzia.
- **Ciclo giorno/notte**, minimappa e barra della vita.
- **Audio procedurale**: Web Audio API, nessun file audio.
- **Rendering**: cielo fisico, ombre soft, bloom, SMAA, ACES tone mapping.

## Struttura del progetto

```
index.html                  HUD, overlay e canvas
src/
  main.js                   entry point
  style.css                 stile di HUD e overlay
  core/Game.js              orchestrazione, input, inventario, post-processing
  world/
    constants.js            dimensioni del mondo e spawn
    materials.js            tabella materiali e proprietà PBR
    textures.js             texture procedurali
    ChunkMesher.js          generazione mesh per chunk con AO
    VoxelWorld.js           dati voxel, raycast, supporti, crolli
    worldgen.js             prato e alberi
  player/
    Player.js               controller FPS, collisioni AABB, volo, head bob
  fx/
    Debris.js               detriti instanziati
    Particles.js            polvere, fumo, scintille
    AudioEngine.js          audio sintetizzato
  ui/HUD.js                 aggiornamento HUD
docs/                       note su architettura, audio, controlli e mondo
```

`src/player/Tools.js` e `src/player/Bulldozer.js` vengono da una versione precedente con
strumenti di demolizione e bulldozer: sono ancora nel repository ma il gioco non li usa.

## Prestazioni

Il costo principale è la ricostruzione delle mesh dei chunk toccati. Se il frame rate scende:

- scegli un raggio chunk più piccolo all'avvio, o dal menu di pausa;
- abbassa `MAX_DEBRIS` / `MAX_PARTICLES` in `src/world/constants.js`.

## Branch `phase/*`

I branch `phase/0-tooling` … `phase/26-shared-memory` contengono **DemoPlan**, un'evoluzione
in TypeScript pensata come strumento tecnico per pianificare demolizioni (moduli di analisi,
report PDF/XLSX, import OBJ/IFC, undo/redo). Non è unita a `master`.

## Licenza

Rilasciato sotto licenza **MIT**. Vedi [LICENSE](LICENSE).
