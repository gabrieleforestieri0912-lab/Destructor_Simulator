# Modello mondo e unità

## Griglia

| Parametro | Valore predefinito |
| --- | --- |
| `sx` | 128 voxel |
| `sy` | 320 voxel |
| `sz` | 128 voxel |
| `chunk` | 16³ voxel |
| `voxelSizeM` | 0,25 m |

Dimensioni fisiche: **32 m × 80 m × 32 m**. Sono ammessi solo `0,10`, `0,25`, `0,50` e `1,00 m` come dimensione del voxel; il valore è definito in `src/world/constants.ts` e letto da tutto il codice.

Le dimensioni della griglia non sono più hardcoded nei moduli: `Player`, `VoxelWorld`, minimappa e marker strutturali leggono `GRID`.

## Terreno e spawn

Il mondo è piatto: 10 strati di terra, con erba nell'ultimo strato. La superficie calpestabile è a `GROUND_LEVEL * voxelSizeM = 2,50 m`. Non ci sono edifici.

Gli alberi sono generati con un generatore deterministico `mulberry32(seed)`: 40 alberi con tronco e foglie. Per riprodurre una mappa è sufficiente riutilizzare lo stesso seed.

Lo spawn è al centro della griglia, appena sopra la superficie:

- `x = sx * voxelSizeM / 2 = 16,125 m`
- `y = GROUND_LEVEL * voxelSizeM = 2,50 m`
- `z = sz * voxelSizeM / 2 = 16,125 m`

## Materiali e computo

Ogni ID voxel è mappato esplicitamente a una categoria del catalogo in `src/domain/materialCatalog.ts`. I materiali decorativi (tessuti, lampade, pannelli solari, ecc.) sono associati a categorie di rifiuto plausibili. Densità, costi e fattori di recupero sono segnaposto marcati come **valori predefiniti, da verificare**.

Le conversioni SI (m, m², m³, kg, t) sono centralizzate in `src/domain/units.ts` con tipi branded, per evitare confusioni tra conteggio voxel e metri.

Esempio verificato da test: 64 voxel da 0,25 m formano 1 m³; con densità predefinita 2.400 kg/m³ la massa è 2,4 t.

## Limite dei crolli

I crolli attuali si basano solo sulla connessione a terra dei voxel (BFS), non su carichi, travi o resistenza dei materiali. Il software non è uno strumento di verifica strutturale.

La percentuale di avanzamento usa l'area di lavoro definita in `TARGET`; il conteggio iniziale è collegato a creazione e importazione del progetto dalla Fase 2 (`src/world/targetCount.ts`).

La minimappa in alto a destra mostra il livello superficiale reale e riflette le modifiche del giocatore; la scala è ricavata da `GRID`, non da costanti fisse.
