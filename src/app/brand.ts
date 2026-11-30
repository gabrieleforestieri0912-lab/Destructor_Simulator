import { tIn, type Locale } from '../i18n';

/** Nome provvisorio: può essere sovrascritto con VITE_BRAND_NAME senza toccare il codice. */
const configuredName = import.meta.env.VITE_BRAND_NAME;

export interface BrandIdentity {
  readonly name: string;
  readonly provisional: boolean;
  readonly disclaimer: string;
}

export const BRAND: BrandIdentity = Object.freeze({
  name: typeof configuredName === 'string' && configuredName.trim().length > 0
    ? configuredName.trim()
    : 'DemoPlan',
  provisional: true,
  disclaimer: 'Nome provvisorio; la denominazione definitiva verrà confermata dall\'utente.',
});

export function documentTitle(locale: Locale): string {
  return `${BRAND.name} — ${tIn(locale, 'app.subtitle')}`;
}

/** Aggiorna titolo e etichetta del documento all'avvio. */
export function applyBrand(locale: Locale, target: Document = document): void {
  target.title = documentTitle(locale);
  target.documentElement.lang = locale;
}
