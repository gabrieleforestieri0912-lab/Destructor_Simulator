# Comandi reversibili e undo

## Modello

`src/core/commands.ts` implementa un pattern Command ridotto al minimo necessario.

- `VoxelChange` cattura, per ogni voxel coinvolto, lo stato `before` e lo stato `after` (ID materiale).
- `VoxelEditor` è l'interfaccia minima (`get` / `set`) richiesta per applicare e annullare una modifica. `VoxelWorld` la soddisfa senza dipendere dal modulo dei comandi.
- `VoxelEditCommand` espone `apply(editor)` e `revert(editor)` e restituisce il numero di modifiche effettivamente scritte. Rifiuta comandi vuoti e modifiche con `before === after`.
- `CommandHistory` mantiene due stack (undo e redo). Ogni nuovo comando azzera il redo.

L'ID di un comando è il numero di sequenza dell'operazione corrispondente nel registro operazioni (`src/core/actionLog.ts`), quindi comando e log restano allineati.

## Collegamento agli strumenti

| Strumento | Modifica catturata |
| --- | --- |
| Demolizione | `before` = materiale rimosso, `after` = aria |
| Posizionamento | `before` = aria, `after` = materiale selezionato |
| Ispezione | nessuna modifica, nessun comando |

Il comando viene creato **dopo** che la modifica è stata applicata al mondo: `revert` ripristina `before`, `apply` (redo) riporta `after`.

## Tasti

| Combinazione | Azione |
| --- | --- |
| `Ctrl+Z` | Annulla l'ultimo comando |
| `Ctrl+Y` | Ripete l'ultimo comando annullato |
| `Ctrl+Shift+Z` | Ripete l'ultimo comando annullato |

Anche annullamento e ripetizione sono tracciati nel registro operazioni come `undo` e `redo`, con materiale e voxel del primo cambiamento del comando. Il pannello Lit mostra quali azioni sono disponibili.

## Limiti

- La catena è limitata a 50 comandi (`COMMAND_HISTORY_LIMIT`, allineato ad `ACTION_HISTORY_LIMIT`).
- L'undo è **geometrico**: ripristina gli ID materiale dei voxel. Non ripristina punteggio, inventario, contatori di avanzamento, detriti o effetti visivi.
- I crolli conseguenti non fanno parte del comando: la BFS sulla connessione a terra resta un effetto collaterale non reversibile.
- Generazione e caricamento di un progetto azzerano sia la cronologia dei comandi sia il registro operazioni.
- La cronologia è in memoria e non è inclusa nel formato `.demoplan`.

Questi limiti sono deliberati: il software non è uno strumento di verifica strutturale e non deve presentare l'undo come ripristino completo di uno stato di cantiere.
