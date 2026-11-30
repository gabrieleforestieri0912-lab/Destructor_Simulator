import { afterEach, describe, expect, it } from 'vitest';

import { en } from '../src/i18n/en';
import { it as itDictionary } from '../src/i18n/it';
import {
  DEFAULT_LOCALE,
  applyI18n,
  getLocale,
  isTranslationKey,
  setLocale,
  t,
  tIn,
} from '../src/i18n';

afterEach(() => {
  setLocale(DEFAULT_LOCALE);
});

describe('i18n', () => {
  it('ha italiano predefinito e dizionari con le stesse chiavi', () => {
    expect(DEFAULT_LOCALE).toBe('it');
    expect(getLocale()).toBe('it');
    expect(Object.keys(en).sort()).toEqual(Object.keys(itDictionary).sort());
  });

  it('restituisce le stringhe nella lingua attiva', () => {
    expect(t('action.createProject')).toBe('CREA PROGETTO');
    setLocale('en');
    expect(t('action.createProject')).toBe('CREATE PROJECT');
    expect(tIn('it', 'action.createProject')).toBe('CREA PROGETTO');
  });

  it('riconosce solo le chiavi dichiarate', () => {
    expect(isTranslationKey('app.subtitle')).toBe(true);
    expect(isTranslationKey('chiave.inesistente')).toBe(false);
  });

  it('include le etichette di annullamento e ripetizione', () => {
    expect(t('tool.undo')).toBe('Annulla');
    expect(t('tool.redo')).toBe('Ripeti');
    setLocale('en');
    expect(t('tool.undo')).toBe('Undo');
    expect(t('tool.redo')).toBe('Redo');
  });

  it('include le etichette dei moduli professionali', () => {
    expect(t('module.panel.title')).toBe('MODULI PROFESSIONALI');
    expect(t('module.tab.waste')).toBe('Audit rifiuti');
    expect(t('module.export.csv')).toBe('ESPORTA CSV');
    expect(t('module.export.pdf')).toBe('ESPORTA PDF');
    setLocale('en');
    expect(t('module.tab.earthworks')).toBe('Earthworks');
    expect(t('module.export.json')).toBe('EXPORT JSON');
    expect(t('module.export.pdf')).toBe('EXPORT PDF');
    expect(t('help.modules')).toBe('Open/close professional modules');
  });

  it('non fallisce senza DOM', () => {
    expect(() => applyI18n()).not.toThrow();
  });
});
