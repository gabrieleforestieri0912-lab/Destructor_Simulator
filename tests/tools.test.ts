import { describe, expect, it } from 'vitest';

import {
  DEFAULT_TOOL,
  PLACE_REACH_M,
  TOOLS,
  TOOL_IDS,
  TOOL_REACH_M,
  isToolId,
  toolById,
  toolByShortcut,
} from '../src/domain/tools';
import { isTranslationKey } from '../src/i18n';

describe('strumenti tecnici neutri', () => {
  it('definisce tre strumenti con ID stabili', () => {
    expect(TOOL_IDS).toEqual(['inspect', 'demolish', 'place']);
    expect(TOOLS.map((tool) => tool.id)).toEqual(TOOL_IDS);
    expect(DEFAULT_TOOL).toBe('inspect');
  });

  it('usa scorciatoie univoche e chiavi di traduzione presenti', () => {
    const shortcuts = TOOLS.map((tool) => tool.shortcut);
    expect(new Set(shortcuts).size).toBe(TOOLS.length);
    for (const tool of TOOLS) {
      expect(isTranslationKey(tool.labelKey)).toBe(true);
      expect(isTranslationKey(tool.descriptionKey)).toBe(true);
    }
  });

  it('dichiara portata in metri e natura distruttiva', () => {
    expect(TOOL_REACH_M).toBe(6);
    expect(PLACE_REACH_M).toBe(30);
    expect(toolById('inspect').destructive).toBe(false);
    expect(toolById('demolish').destructive).toBe(true);
    expect(toolById('place').destructive).toBe(true);
    expect(toolById('place').reachM).toBe(PLACE_REACH_M);
  });

  it('riconosce ID e scorciatoie senza accettare valori arbitrari', () => {
    expect(isToolId('demolish')).toBe(true);
    expect(isToolId('martello')).toBe(false);
    expect(toolByShortcut('2')?.id).toBe('demolish');
    expect(toolByShortcut('9')).toBeUndefined();
    expect(() => toolById('inesistente' as 'inspect')).toThrow('Strumento sconosciuto');
  });
});
