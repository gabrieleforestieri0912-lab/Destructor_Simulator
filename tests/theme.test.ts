import { describe, expect, it } from 'vitest';

import { PALETTE, THEME_VARIABLES, applyTheme, type StyleTarget } from '../src/ui/theme';

describe('tema interfaccia', () => {
  it('definisce esattamente nero e arancione', () => {
    expect(PALETTE.black).toBe('#000000');
    expect(PALETTE.orange).toBe('#FF8000');
    expect(Object.values(THEME_VARIABLES)).toContain(PALETTE.black);
    expect(Object.values(THEME_VARIABLES)).toContain(PALETTE.orange);
  });

  it('applica le variabili a un elemento di stile', () => {
    const properties: Record<string, string> = {};
    const target: StyleTarget = {
      style: {
        setProperty: (name, value) => {
          properties[name] = value;
        },
      },
    };
    applyTheme(target);
    expect(properties['--black']).toBe('#000000');
    expect(properties['--orange']).toBe('#FF8000');
  });
});
