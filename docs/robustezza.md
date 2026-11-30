# Robustezza, log e formato progetto

## Log strutturato

`src/core/logger.ts` espone `Logger` e l'istanza condivisa `logger`. Ogni evento è una struttura con:

| Campo | Significato |
| --- | --- |
| `timestamp` | ISO 8601, UTC |
| `level` | `debug`, `info`, `warn`, `error` |
| `message` | descrizione breve in italiano |
| `context` | dati serializzabili, con chiavi sensibili rimosse |

Le chiavi che contengono `password`, `token`, `secret`, `apikey`, `authorization` o `cookie` sono sostituite con `[REDACTED]`. `sanitizeValue` limita la profondità a 3 livelli e converte `Error` in `{ name, message }`. `formatLogEntry` produce una riga JSON adatta a raccolta centralizzata.

Il sink predefinito scrive su `console`; nei test è sostituito da un array. Un sink che lancia eccezioni non interrompe l'applicazione. La cronologia in memoria è limitata a 200 eventi.

## Error boundary

`src/core/errorBoundary.ts` installa i gestori per `error` e `unhandledrejection` prima dell'avvio dell'applicazione (`src/main.ts`).

- `normalizeError` converte qualsiasi valore lanciato in un report serializzabile.
- `reportError` registra il report con il logger strutturato e mostra **un solo** avviso all'utente per sessione.
- L'avviso è un pannello non bloccante con messaggio in italiano, codice `ERR-XXX-NNNNNN` e pulsante di ricaricamento.
- Stack, percorsi di file e messaggi interni non sono mai mostrati all'utente: restano nel log.
- Il messaggio ricorda che DemoPlan non è uno strumento di verifica strutturale.

## Formato progetto `.demoplan`

Il salvataggio (`Ctrl+S`) produce un file binario versionato. La specifica è implementata in `src/domain/projectFormat.ts` senza dipendenze dal DOM, quindi utilizzabile anche in un worker.

### Header (40 byte, little-endian)

Il formato supporta due versioni. La versione 1 scrive il campo a offset 36 come `0`; la versione 2 lo usa per la lunghezza dei metadati professionali, seguiti dal corpo RLE.

| Offset | Dimensione | Campo |
| --- | --- | --- |
| 0 | 8 ASCII | magic `DEMOPLN1` |
| 8 | u16 | versione (`1` senza metadati, `2` con metadati) |
| 10 | u16 | flag riservati (`0`) |
| 12 | u16 | `sx` |
| 14 | u16 | `sy` |
| 16 | u16 | `sz` |
| 18 | u16 | dimensione chunk |
| 20 | u16 | dimensione voxel in millimetri |
| 22 | u16 | livello terreno |
| 24 | u16 | area di lavoro `x0` |
| 26 | u16 | area di lavoro `x1` |
| 28 | u16 | area di lavoro `z0` |
| 30 | u16 | area di lavoro `z1` |
| 32 | u32 | numero di voxel |
| 36 | u32 | lunghezza dei metadati in byte (`0` nella versione 1) |

### Metadati professionali (solo versione 2)

I metadati sono un oggetto JSON UTF-8, con lunghezza massima `64 KiB`, contenente:

| Campo | Significato |
| --- | --- |
| `projectName` | nome del progetto, da 1 a 120 caratteri, senza caratteri di controllo |
| `designLevelM` | quota di progetto in metri, da 0 a 10000 |

All'apertura, il software applica il nome del progetto e la quota di progetto del modulo movimento terra. Il formato rimane retrocompatibile: i file v1 vengono letti con metadati null, i file v2 con metadati non validi vengono rifiutati con `METADATI PROGETTO NON VALIDI`.

### Corpo e checksum

Ogni corsa RLE è `u8 materiale` + `u16 conteggio` (da 1 a 65535), fino a consumare esattamente il numero di voxel dichiarato. Nella versione 2 le corse seguono i metadati. Segue un `u32` con il CRC-32 IEEE del corpo (header escluso, metadati inclusi). La compressione è deterministica.

### Validazione

`decodeProject` non lancia eccezioni sui dati dell'utente e restituisce un risultato discriminato. Gli errori possibili sono: file troppo breve, magic errato, versione non supportata, griglia non valida, dimensione voxel non ammessa, area di lavoro non valida, numero di voxel incoerente, corse RLE non valide, CRC non corrispondente. A ciascuno corrisponde un messaggio italiano in `DECODE_ERROR_MESSAGES`.

All'apertura, il software verifica che griglia e dimensione voxel del progetto coincidano con quelle attive; in caso contrario il file viene rifiutato. I file JSON legacy restano leggibili ma non vengono più scritti.

## Computo iniziale

`src/world/targetCount.ts` contiene `countTargetVoxels`, funzione pura che conta i voxel non aria dentro l'area di lavoro e sopra il livello del terreno, con clamping ai bordi della griglia. `VoxelWorld.countTargets` la usa per inizializzare `targetTotal`, `destroyedTarget` e `destroyedCount`; `Simulator` la chiama dopo la generazione e dopo ogni caricamento.
