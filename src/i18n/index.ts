import { en } from './en';
import { it, type TranslationKey } from './it';

export type { TranslationKey } from './it';

export type Locale = 'it' | 'en';

export const DEFAULT_LOCALE: Locale = 'it';

type Dictionary = Readonly<Record<TranslationKey, string>>;

export const dictionaries: Readonly<Record<Locale, Dictionary>> = Object.freeze({ it, en });

/** La lingua predefinita resta l'italiano; la configurazione esplicita può cambiarla. */
export function detectLocale(): Locale {
  const configured = import.meta.env.VITE_LOCALE;
  if (configured === 'it' || configured === 'en') return configured;
  if (typeof document !== 'undefined') {
    const lang = document.documentElement.lang.slice(0, 2).toLowerCase();
    if (lang === 'it' || lang === 'en') return lang;
  }
  return DEFAULT_LOCALE;
}

let currentLocale: Locale = detectLocale();

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
}

export function tIn(locale: Locale, key: TranslationKey): string {
  return dictionaries[locale][key] ?? dictionaries[DEFAULT_LOCALE][key] ?? key;
}

export function t(key: TranslationKey): string {
  return tIn(getLocale(), key);
}

export function isTranslationKey(value: string): value is TranslationKey {
  return Object.prototype.hasOwnProperty.call(dictionaries[DEFAULT_LOCALE], value);
}

/** Traduce gli elementi marcati con `data-i18n`; non tocca il markup annidato. */
export function applyI18n(root?: ParentNode): void {
  const target = root ?? (typeof document !== 'undefined' ? document : null);
  if (target === null) return;
  target.querySelectorAll<HTMLElement>('[data-i18n]').forEach((element) => {
    const key = element.dataset.i18n;
    if (key !== undefined && isTranslationKey(key)) element.textContent = t(key);
  });
}
