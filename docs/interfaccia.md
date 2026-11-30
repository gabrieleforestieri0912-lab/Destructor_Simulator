# Interfaccia, tema e localizzazione

## Brand

`src/app/brand.ts` contiene l'identità provvisoria **DemoPlan**. Il nome può essere sovrascritto senza modificare il codice impostando `VITE_BRAND_NAME` durante la build. `applyBrand(locale)` aggiorna il titolo del documento e l'attributo `lang` della radice.

Il nome è dichiarato provvisorio: la denominazione definitiva va confermata dall'utente prima della messa in produzione.

## Tema

Le variabili CSS sono definite esclusivamente in `src/ui/theme.css`; i valori TS corrispondenti stanno in `src/ui/theme.ts`.

| Variabile | Valore |
| --- | --- |
| `--black` | `#000000` |
| `--orange` | `#FF8000` |

Le variabili semantiche (`--bg`, `--accent`, `--panel`, `--text`, `--danger`, ecc.) derivano da queste. `src/style.css` usa solo `var(...)` e non contiene più colori letterali. `main.ts` importa `theme.css` prima di `style.css` e chiama `applyTheme()` all'avvio.

Il mondo 3D non è soggetto alla palette: materiali, luci e sky restano definiti dai moduli `world`/`fx`.

### Guardia `check:colors`

`npm run check:colors` esegue `scripts/check-colors.mjs`, che:

1. scansione ricorsiva di `src/` e di `index.html`;
2. vieta `#000000`, `#000`, `#FF8000` e `#f80` (case-insensitivo) fuori da `src/ui/theme.css` e `src/ui/theme.ts`;
3. verifica che entrambi i colori siano effettivamente definiti nei due file consentiti.

Il comando è incluso in `npm run build` e nella CI. Un probe temporaneo con `#FF8000` in un file non autorizzato fa fallire il controllo con exit code 1.

## Localizzazione

- `src/i18n/it.ts` — italiano, lingua predefinita e sorgente delle chiavi tipizzate.
- `src/i18n/en.ts` — inglese, vincolato a `Record<TranslationKey, string>`.
- `src/i18n/index.ts` — rilevamento lingua, `t()`, `tIn()` e `applyI18n()`.

La lingua predefinita è italiana. `VITE_LOCALE` può forzare `it` o `en`; in assenza, si usa l'attributo `lang` di `<html>` (impostato a `it`). Non viene usato `navigator.language`, per evitare che l'interfaccia parta in inglese su sistemi anglofoni.

`applyI18n()` scansiona `[data-i18n]` e sostituisce solo `textContent` dell'elemento marcato: le etichette con input annidati non sono marcate, così non viene distrutto il markup. Sono localizzati titolo, sottotitolo, pulsanti principali, intestazioni dei pannelli, etichette HUD e messaggi di pausa/caricamento.

I messaggi tecnici e i log restano in italiano e fuori dal dizionario: in particolare l'error boundary mantiene testi fissi che non rivelano stack o percorsi e che dichiarano l'assenza di verifica strutturale.

## Framework UI

La decisione è **Lit**, annotata in `docs/decisioni.md`. La dipendenza è stata aggiunta nella Fase 4 con il primo pannello `<demoplan-tool-panel>` (`src/ui/ToolPanel.ts`); la Fase 6 aggiunge `<demoplan-modules-panel>` (`src/ui/ModulesPanel.ts`). L'HUD resta imperativo e non è stato riscritto: Lit viene affiancato per i pannelli tecnici. Le proprietà reattive usano `static properties`, senza decorator né modifiche a `tsconfig.json`. Dettagli in `docs/strumenti.md` e `docs/moduli.md`.

Il pannello dei moduli offre **ESPORTA CSV** per la scheda attiva e **ESPORTA JSON** per l'intero report. Il file viene creato localmente dal browser (`src/ui/download.ts`); non viene inviato nulla a servizi esterni.
