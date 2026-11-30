# Strumenti tecnici e registro operazioni

## Strumenti

`src/domain/tools.ts` è l'unica fonte degli strumenti disponibili.

| Tasto | Strumento | Azione | Portata |
| --- | --- | --- | --- |
| `1` | Ispezione | Legge i dati del voxel puntato senza modificarlo | 6 m |
| `2` | Demolizione | Rimuove progressivamente il voxel puntato | 6 m |
| `3` | Posizionamento | Posiziona il materiale selezionato sulla faccia puntata | 30 m |

Il click sinistro applica lo strumento attivo. Il click destro posiziona il materiale selezionato indipendentemente dallo strumento attivo, per mantenere il comportamento precedente. La rotella seleziona il materiale dal catalogo; il pannello mostra sempre il materiale corrente con la relativa fonte dei dati.

Ogni strumento dichiara `destructive` e una portata tipizzata `Meters`. `VoxelWorld.raycast` interpreta la portata in metri, coerentemente con le unità SI del progetto.

### Ispezione

L'ispezione restituisce:

- categoria del catalogo materiali;
- posizione del centro del voxel in metri;
- volume del voxel in m³;
- massa stimata in kg, calcolata dalla densità predefinita del catalogo.

La massa è una **stima basata su valori predefiniti, da verificare**. Non è un calcolo strutturale e non esprime idoneità, resistenza o sicurezza.

## Pannello Lit

`src/ui/ToolPanel.ts` registra il web component `<demoplan-tool-panel>`. È il primo pannello realizzato con Lit, come da decisione in `docs/decisioni.md`.

Il pannello mostra strumenti, materiale selezionato, ultima ispezione e registro operazioni. Usa solo variabili CSS del tema; non introduce colori propri. Il testo include la dichiarazione obbligatoria:

> I crolli sono simulati solo come connessione BFS al terreno. DemoPlan non esegue verifica strutturale.

L'HUD esistente resta imperativo: Lit viene affiancato, non sostituisce il codice di rendering dell'applicazione.

## Registro operazioni

`src/core/actionLog.ts` registra ogni applicazione di strumento con:

| Campo | Contenuto |
| --- | --- |
| `sequence` | progressione monotonicamente crescente |
| `timestamp` | ISO 8601 in UTC |
| `tool` | ID dello strumento |
| `materialId` | ID del materiale coinvolto |
| `voxel` | coordinate intere del voxel |

La cronologia è limitata a 50 voci (`ACTION_HISTORY_LIMIT`) e viene azzerata alla generazione o al caricamento di un progetto. `latest()` restituisce le operazioni più recenti prima.

Questo registro serve alla tracciabilità ed è allineato alla cronologia dei comandi: l'ID di ogni comando è il numero di sequenza dell'operazione corrispondente. Dalla Fase 5 anche `undo` e `redo` sono tracciati. Dettagli in `docs/comandi.md`.

## Limiti

- I crolli restano una BFS sulla connessione a terra, non una verifica strutturale.
- Le densità del catalogo sono valori predefiniti, da verificare.
- Il registro è in memoria e non viene salvato nel file `.demoplan`.
