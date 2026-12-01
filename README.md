# DemoPlan

**DemoPlan** è un software tecnico per la pianificazione della demolizione: permette di
ispezionare un edificio voxel, applicare strumenti di demolizione, stimare volumi, masse,
rifiuti e movimento terra, e confrontare scenari di progetto.

> DemoPlan è in fase di transizione e il nome è **provvisorio**. I crolli sono simulati
> esclusivamente come connessione BFS al terreno: **non è una verifica strutturale** e il
> software non sostituisce un progetto, un audit normativo o una valutazione di sicurezza.

## Requisiti

- Node.js 18+ (testato con Node 22)
- Browser desktop con WebGL2 (Chrome, Edge, Firefox)
- GPU dedicata consigliata per la qualità alta

## Avvio

```bash
npm install
npm run dev
```

Apri l'indirizzo mostrato da Vite (di solito `http://localhost:5173`) e seleziona
**AVVIA SESSIONE**.

Build di produzione:

```bash
npm run build
npm run preview
```

`vite.config.ts` imposta gli header `Cross-Origin-Opener-Policy: same-origin` e
`Cross-Origin-Embedder-Policy: require-corp` su sviluppo e anteprima: sono necessari per
l'isolamento cross-origin e quindi per `SharedArrayBuffer`. Un host di produzione deve
inviare gli stessi header; senza di essi l'app funziona, ma il meshing usa il percorso a
slice invece della memoria condivisa.

## Comandi

| Tasto | Azione |
| --- | --- |
| `WASD` | Movimento |
| `Mouse` | Mira |
| `1` / `2` / `3` | Ispezione / Demolizione / Posizionamento |
| Click sinistro | Applica lo strumento attivo |
| Click destro | Posiziona il materiale selezionato |
| Rotella | Seleziona il materiale nel catalogo |
| `E` | Apri o chiudi il catalogo materiali |
| `P` | Cambia vista (prima, terza, frontale) |
| `Spazio` / `Shift` / `V` | Salto / Scatto / Volo libero |
| `R` | Rigenera la mappa |
| `M` | Muto |
| `G` | Importa geometria IFC |
| `I` | Importa modello OBJ |
| `K` | Mostra la connessione a terra (non verifica strutturale) |
| `F` | Apri o chiudi i moduli professionali |
| `Esc` | Pausa |
| `Ctrl+Z` / `Ctrl+Y` | Annulla / ripeti l'ultimo comando |
| `Ctrl+S` | Salva il progetto `.demoplan` |
| `Ctrl+O` | Carica un progetto `.demoplan` o un JSON legacy |

## Strumenti

- **Ispezione** — legge categoria, posizione, volume e massa stimata del voxel puntato,
  senza modificarlo. La massa usa densità predefinite del catalogo, da verificare.
- **Demolizione** — rimuove progressivamente il voxel puntato.
- **Posizionamento** — colloca il materiale selezionato sulla faccia puntata.

Il registro operazioni e la disponibilità di annulla/ripeti sono nel pannello strumenti.
L'undo è geometrico: ripristina i materiali dei voxel, non punteggi, inventario o crolli
conseguenti.

## Funzioni professionali

- **Moduli di analisi** (`F`): pianificazione a bande di quota, audit rifiuti per categoria,
  avanzamento della formazione e bilancio di movimento terra. Ogni modulo dichiara i propri
  limiti e non modifica il mondo.
- **Report**: esportazione CSV della scheda attiva, JSON completo con metadati e disclaimer,
  PDF stampabile e XLSX.
- **Scenari**: fino a cinque istantanee dei risultati, confrontabili con lo scenario corrente.
- **Sessioni di collaborazione**: esportazione e importazione di un file JSON versionato con
  autore e data; la fusione è deterministica e offline. La sincronizzazione in tempo reale
  richiede un servizio dedicato e non è inclusa.
- **Importazione modelli**: OBJ con voxelizzazione superficiale e IFC con estrusi, B-rep
  sfaccettati, mapped item e placement. Le approssimazioni sono documentate in
  `docs/decisioni.md`.
- **Salvataggio**: formato binario `.demoplan` versionato con RLE, CRC-32 e metadati
  professionali.

## Come funziona

- **Mondo voxel**: griglia `128 × 320 × 128` (32 m × 80 m × 32 m), 1 voxel = 25 cm.
  I dati stanno in un unico `Uint8Array`.
- **Meshing a chunk**: chunk da `16³` voxel, ognuno con una `BufferGeometry` unita,
  ambient occlusion cotta per vertice, vertex color per materiale e attributi custom
  `aRough`/`aMetal`. Il vetro è in un bucket trasparente separato.
- **Separazione engine/viewer**: il calcolo geometrico vive in `src/engine/` e non importa
  Three.js; `src/world/ChunkMesher.ts` converte i buffer in geometrie del renderer. I chunk
  sporchi vengono meshati in un Web Worker; con l'isolamento cross-origin il worker legge lo
  stesso `SharedArrayBuffer` dei voxel, altrimenti riceve slice da 18³ voxel. Se il worker non
  è disponibile si usa il percorso sincrono.
- **Crolli**: quando si rimuove un voxel, una BFS parte dai voxel adiacenti e verifica il
  collegamento a terra. I componenti non supportati vengono rimossi e trasformati in detriti.
  È una simulazione geometrica, non una verifica strutturale.
- **Distruzione**: sfere e box voxel (`destroySphere`/`destroyBox`) con bordo irregolare;
  il raycast DDA sceglie il punto di impatto.
- **Fisica leggera**: detriti e particelle sono `InstancedMesh`/`Points` simulati su CPU,
  senza motore fisico.
- **Audio procedurale**: Web Audio API, nessun file audio.
- **Rendering**: Sky fisico, ombre PCF soft, `RoomEnvironment`, bloom, SMAA, ACES tone mapping.

## Struttura del progetto

```
index.html                  HUD, overlay e canvas
src/
  main.ts                   bootstrap ed error boundary
  app/brand.ts              identità DemoPlan configurabile
  core/                     orchestrazione, input, log, comandi, error boundary
  engine/                   mesher headless, store voxel e motore professionale
  world/                    griglia voxel, materiali, generazione, adattatore del mesher
  player/                   controller in prima persona e strumenti
  modules/                  analisi, report, scenari e collaborazione
  import/                   parser OBJ, metadati e geometria IFC
  domain/                   unità SI, catalogo materiali, formato progetto, strumenti
  ui/                       HUD, tema, pannelli Lit e download
  i18n/                     dizionari italiano/inglese
  fx/                       polvere, detriti e audio
```

## Verifica

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run check:colors
```

`check:colors` verifica che la palette nero/arancione sia definita solo nei file del tema.

## Prestazioni

Il costo principale è la ricostruzione delle mesh dei chunk vicini alla demolizione. Il
meshing dei chunk sporchi avviene in un Web Worker, quindi il thread principale resta libero.
Con l'isolamento cross-origin il worker legge direttamente il buffer voxel condiviso, senza
copiare le slice; senza isolamento riceve una slice di 18³ voxel per chunk. Se il Worker non è
disponibile si usa il percorso sincrono. Con l'ispezione e la demolizione vengono toccati
pochi chunk per operazione; con esplosioni e bulldozer molti di più. Se su una macchina meno
recente il frame rate scende:

- ridurre i limiti di detriti e particelle in `src/world/constants.ts`;
- abbassare il pixel ratio massimo in `Simulator.setupRenderer`;
- disattivare la shadow map o il pass SMAA in `Simulator.setupPost`.

## Limiti noti

- I crolli sono una BFS sulla connessione a terra, non una verifica strutturale.
- Le densità, i costi e i fattori CO₂ del catalogo sono valori predefiniti, da verificare.
- La voxelizzazione OBJ/IFC è superficiale e approssimata; non preserva materiali o unità
  originali.
- Le sessioni di collaborazione non sono in tempo reale e non autenticano l'autore.
- Il bulldozer non ha collisioni proprie: avanza demolendo ciò che ha davanti.
- Acqua e fluidi non sono simulati.
- Il nome DemoPlan è provvisorio.

## Documentazione

- `docs/README.md` — stato della transizione e mappa dei sorgenti.
- `docs/architettura.md` — livelli, dipendenze e flusso dei dati.
- `docs/decisioni.md` — decisioni ambigue e limiti dichiarati, per fase.
- `docs/strumenti.md`, `docs/comandi.md`, `docs/controlli.md` — strumenti, undo e comandi.
- `docs/moduli.md` — moduli professionali, report, scenari e collaborazione.
- `docs/robustezza.md` — log, error boundary e formato `.demoplan`.
- `docs/interfaccia.md` — tema, brand e localizzazione.
- `docs/mondo.md` — griglia, generazione e simulazione dei crolli.
