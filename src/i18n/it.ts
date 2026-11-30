/** Italiano: lingua predefinita dell'interfaccia e sorgente delle chiavi. */
export const it = {
  'brand.name': 'DemoPlan',
  'app.subtitle': 'Pianificazione demolizioni, audit rifiuti e formazione',
  'app.fineprint': 'Cuffie consigliate · Meglio su desktop con GPU dedicata',
  'action.createProject': 'CREA PROGETTO',
  'action.start': 'AVVIA PROGETTO',
  'action.resume': 'RIPRENDI',
  'action.regenerate': 'GENERA NUOVA MAPPA',
  'section.general': 'GENERALE',
  'section.performance': 'PRESTAZIONI',
  'section.physics': 'FISICA',
  'section.pause': 'PAUSA',
  'pause.title': 'Demolizione sospesa',
  'pause.subtitle': 'Clicca per riprendere la demolizione.',
  'status.loading': 'GENERAZIONE AMBIENTE…',
  'hud.objective': 'DISTRUZIONE CASA',
  'hud.minimap': 'MINIMAPPA',
  'hud.inventory': 'INVENTARIO',
} as const;

export type TranslationKey = keyof typeof it;
