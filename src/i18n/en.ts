import type { TranslationKey } from './it';

/** Inglese: tutte le chiavi devono corrispondere al dizionario italiano. */
export const en: Readonly<Record<TranslationKey, string>> = Object.freeze({
  'brand.name': 'DemoPlan',
  'app.subtitle': 'Demolition planning, waste audits and training',
  'app.fineprint': 'Headphones recommended · Best on desktop with a dedicated GPU',
  'action.createProject': 'CREATE PROJECT',
  'action.start': 'START PROJECT',
  'action.resume': 'RESUME',
  'action.regenerate': 'GENERATE NEW MAP',
  'section.general': 'GENERAL',
  'section.performance': 'PERFORMANCE',
  'section.physics': 'PHYSICS',
  'section.pause': 'PAUSED',
  'pause.title': 'Demolition paused',
  'pause.subtitle': 'Click to resume the demolition.',
  'status.loading': 'GENERATING ENVIRONMENT…',
  'hud.objective': 'BUILDING DEMOLITION',
  'hud.minimap': 'MINIMAP',
  'hud.inventory': 'INVENTORY',
});
