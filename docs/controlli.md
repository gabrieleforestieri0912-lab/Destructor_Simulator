# Controlli

| Tasto | Azione |
| --- | --- |
| WASD | Movimento |
| Mouse | Mira |
| 1 | Strumento di ispezione (non distruttivo) |
| 2 | Strumento di demolizione |
| 3 | Strumento di posizionamento |
| Click sinistro | Applica lo strumento attivo |
| Click destro | Posiziona il materiale selezionato (sempre attivo) |
| Rotella | Seleziona materiale nel catalogo |
| E | Apri/chiudi catalogo materiali |
| P | Cambia vista (prima, terza, frontale) |
| Spazio | Salto |
| Shift | Scatto |
| V | Volo libero |
| R | Rigenera mappa |
| M | Muto |
| G | Importa geometria IFC (voxelizzazione) |
| I | Importa modello OBJ (voxelizzazione superficiale) |
| K | Mostra connessione a terra (non verifica strutturale) |
| F | Apri/chiudi moduli professionali |
| Esc | Pausa |
| Ctrl+Z | Annulla l'ultimo comando |
| Ctrl+Y / Ctrl+Shift+Z | Ripete l'ultimo comando annullato |
| Ctrl+S | Salva progetto `.demoplan` |
| Ctrl+O | Carica progetto `.demoplan` o JSON legacy |

Il registro operazioni e la disponibilità di annulla/ripeti sono consultabili nel pannello degli strumenti in basso a destra. L'undo è geometrico: ripristina i materiali dei voxel, non punteggio, inventario o crolli conseguenti.

I moduli professionali si aprono in basso a sinistra con `F`. Il pannello mostra il calcolo più recente: dopo una modifica al mondo premere **RICALCOLA**. La quota di progetto del modulo movimento terra è modificabile dal pannello; mentre il campo ha il fuoco, i tasti della simulazione non vengono eseguiti.

**ESPORTA CSV** salva la scheda attiva, **ESPORTA JSON** salva tutti i moduli con metadati e disclaimer, **ESPORTA PDF** salva un report stampabile, **ESPORTA XLSX** salva un foglio di calcolo. I file vengono generati nel browser.
