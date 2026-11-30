/**
 * Palette dell'interfaccia. I due colori del brand sono definiti solo qui e in
 * `theme.css`; `npm run check:colors` verifica che non escano da questi file.
 * Il mondo 3D usa i propri materiali e non è soggetto a questa palette.
 */
export const PALETTE = Object.freeze({
  black: '#000000',
  orange: '#FF8000',
} as const);

export type PaletteColor = typeof PALETTE[keyof typeof PALETTE];

export const THEME_VARIABLES: Readonly<Record<string, string>> = Object.freeze({
  '--black': PALETTE.black,
  '--orange': PALETTE.orange,
});

export interface StyleTarget {
  readonly style: {
    setProperty(name: string, value: string): void;
  };
}

/** Applica le variabili del tema a un elemento; utile anche con DOM sintetico nei test. */
export function applyTheme(target: StyleTarget = document.documentElement): void {
  for (const [name, value] of Object.entries(THEME_VARIABLES)) {
    target.style.setProperty(name, value);
  }
}
