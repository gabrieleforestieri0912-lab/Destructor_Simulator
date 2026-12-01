# Moduli professionali

La Fase 6 introduce quattro moduli di analisi, disponibili nel pannello Lit `<demoplan-modules-panel>` aperto con `F`.

Tutti i moduli partono da una scansione unica dell'area di lavoro (`TARGET`) a partire dalla quota del terreno (`GY`). Il calcolo avviene su richiesta: all'apertura del pannello, alla modifica della quota di progetto o premendo **RICALCOLA**. Non viene eseguito a ogni frame.

## Indagine voxel condivisa

`src/modules/voxelSurvey.ts` produce:

- conteggio dei voxel per ID materiale;
- conteggio per strato Y e per materiale;
- quota massima solida di ogni colonna;
- limiti effettivi dell'area scansionata.

Il sentinella `NO_SOLID_Y` indica una colonna o un'area senza materiale.

## Pianificazione demolizioni

`src/modules/planning.ts` suddivide il volume in `PLANNING_PHASE_COUNT = 3` bande di quota, dall'alto verso il basso. Per ogni fase riporta:

- intervallo di quota in metri;
- numero di voxel;
- volume in m³;
- massa stimata in kg;
- materiali coinvolti.

La sequenza è **indicativa per la pianificazione**. Non è una sequenza strutturale, non individua elementi portanti e non sostituisce un progetto di demolizione.

## Audit rifiuti

`src/modules/wasteAudit.ts` raggruppa i voxel per categoria del catalogo materiali. Per ogni categoria calcola:

- volume in m³;
- massa stimata in tonnellate;
- percentuale e massa recuperabile;
- costo di smaltimento e ricavo di recupero stimati;
- CO₂ stimata;
- codice rifiuto, se compilato.

I codici rifiuto vuoti vengono conteggiati separatamente. Densità, percentuali, costi e fattori CO₂ sono **valori predefiniti, da verificare**. Il risultato non sostituisce un audit normativo e non attribuisce codici rifiuto automaticamente.

## Formazione

`src/modules/training.ts` valuta i passaggi svolti nel simulatore:

| Passaggio | Completato quando |
| --- | --- |
| Ispezione | esiste almeno un'azione `inspect` |
| Registrazione | esiste almeno un'azione nel registro |
| Annulla/ripeti | esiste almeno un'azione `undo` o `redo` |
| Codici rifiuto | l'audit non ha codici mancanti ed è non vuoto |

È un percorso dimostrativo sull'uso del software. **Non certifica competenze**, non attesta conformità normativa e non sostituisce la formazione prevista per il cantiere.

## Movimento terra

`src/modules/earthworks.ts` confronta la superficie solida con una quota di progetto orizzontale.

- **Taglio**: voxel solidi con quota maggiore o uguale alla quota di progetto.
- **Riempimento**: voxel vuoti tra la superficie esistente e la quota di progetto, per le colonne sotto quota.
- **Bilancio netto**: taglio meno riempimento, in m³.
- **Massa netta stimata**: bilancio per la densità della categoria “Terra”.

La quota viene limitata all'intervallo effettivamente scansionato. Il calcolo è geometrico: **non è un computo esecutivo di scavo** e non verifica stabilità, portanza o idoneità dei terreni.

## Esportazione report

I pulsanti **ESPORTA CSV** ed **ESPORTA JSON** inviano un file al browser senza servizi esterni.

- **CSV**: esporta la scheda attiva, con separatore `;`, codifica UTF-8 con BOM (per l'apertura corretta in Excel), totale e nota. Il foglio contiene le colonne del modulo; i valori con separatori o virgolette sono protetti.
- **JSON**: esporta tutti i moduli in un unico documento con `schemaVersion`, metadati (nome progetto, software, data ISO, dimensione voxel, griglia, area) e disclaimer.
- **PDF**: esporta tutti i moduli in un documento stampabile con tabelle e limiti dichiarati, senza dipendenze esterne.\n- **XLSX**: esporta tutti i moduli in un foglio di calcolo con una scheda per modulo, senza dipendenze esterne.
- Il nome file è composto da progetto, modulo e data, normalizzati in minuscolo con soli caratteri sicuri.
- Ogni CSV riporta il disclaimer del modulo e il limite generale sui crolli BFS.

Il report è una fotografia del calcolo più recente. Dopo una modifica al mondo premere **RICALCOLA** prima di esportare. Non viene prodotto alcun PDF o XLSX.

## Limiti comuni

- I crolli restano una BFS sulla connessione a terra: non sono verifica strutturale.
- Le stime usano valori predefiniti del catalogo, da verificare.
- Il pannello mostra l'ultimo calcolo: dopo una modifica al mondo va premuto **RICALCOLA**.
- Sono disponibili report CSV, JSON, PDF e XLSX; import OBJ/IFC e sessioni di collaborazione sono descritti più sotto.
- I moduli non modificano il mondo e non producono comandi reversibili.

## Scenari locali

src/modules/scenario.ts permette di salvare fino a cinque istantanee dei risultati correnti e di confrontarle con lo scenario attuale.

- Ogni istantanea conserva totali di pianificazione, audit rifiuti e movimento terra, oltre alla quota di progetto e alla data.
- La scheda **Scenari** del pannello moduli permette di salvare, selezionare, eliminare e esportare il confronto.
- L'esportazione produce un CSV con base, attuale e delta per ogni voce principale.
- Gli scenari sono in memoria: non vengono salvati nel file .demoplan.

## Sessioni di collaborazione

src/modules/collaboration.ts scambia gli scenari tra persone tramite un file JSON versionato (`demoplan-session`).

- Ogni scenario condiviso porta con sé l'autore (nome normalizzato e identificativo stabile) e la data di revisione.
- L'importazione fonde la sessione ricevuta con quella locale per identificativo di scenario: vince la revisione con data più recente, le altre vengono contate come ignorate.
- Il nome del collaboratore si imposta nella scheda **Scenari** e resta nel browser tramite `localStorage`; se l'archiviazione non è disponibile vale solo per la sessione corrente.
- La fusione è deterministica e offline: **non è una sincronizzazione in tempo reale**. Due persone che modificano lo stesso scenario senza scambiarsi il file possono sovrascriversi; per la collaborazione simultanea serve un servizio dedicato.
- Il numero di scenari resta limitato a cinque anche dopo la fusione; gli scenari in eccesso vengono ignorati e conteggiati.