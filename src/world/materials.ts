export type MaterialId =
  | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9
  | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19
  | 20 | 21 | 22 | 23 | 24 | 25 | 26 | 27 | 28;

export type MaterialSound = 'grass' | 'dirt' | 'stone' | 'wood' | 'glass' | 'metal' | 'soft';

export interface MaterialProps {
  readonly color: number;
  readonly rough: number;
  readonly metal: number;
  readonly sound: MaterialSound;
}

export const MAT = {
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  CONCRETE: 4,
  BRICK: 5,
  PLASTER: 6,
  WOOD: 7,
  GLASS: 8,
  METAL: 9,
  ROOF: 10,
  LEAVES: 11,
  TRUNK: 12,
  CARPET: 13,
  TILE: 14,
  FABRIC: 15,
  DARK: 16,
  WHITE: 17,
  RED: 18,
  BLUE: 19,
  GREEN: 20,
  GOLD: 21,
  ASPHALT: 22,
  LAMP: 23,
  FABRIC_BLUE: 24,
  FABRIC_RED: 25,
  WOOD_DARK: 26,
  MARBLE: 27,
  SOLAR: 28,
} as const;

export const MAT_COUNT = 29;

const props = (color: number, rough: number, metal: number, sound: MaterialSound): MaterialProps => ({
  color,
  rough,
  metal,
  sound,
});

export const MAT_PROPS: readonly (MaterialProps | null)[] = [
  null,
  props(0x5f8f3c, 0.96, 0, 'grass'),
  props(0x7a5a3a, 0.98, 0, 'dirt'),
  props(0x7d7f80, 0.9, 0, 'stone'),
  props(0xb0b0a8, 0.88, 0, 'stone'),
  props(0xa35a45, 0.92, 0, 'stone'),
  props(0xd9d3c5, 0.95, 0, 'stone'),
  props(0x9a6b3f, 0.82, 0, 'wood'),
  props(0xa8d4e6, 0.06, 0, 'glass'),
  props(0x9aa0a6, 0.34, 0.85, 'metal'),
  props(0x3f444a, 0.85, 0, 'stone'),
  props(0x467a33, 0.95, 0, 'soft'),
  props(0x5d4327, 0.9, 0, 'wood'),
  props(0x8f3f3f, 1, 0, 'soft'),
  props(0xd0cec6, 0.35, 0, 'stone'),
  props(0xc9c2b2, 0.95, 0, 'soft'),
  props(0x303236, 0.7, 0.2, 'metal'),
  props(0xecebe6, 0.55, 0, 'stone'),
  props(0xb23a30, 0.5, 0.4, 'metal'),
  props(0x3d5a7a, 0.55, 0.2, 'metal'),
  props(0x4f7f43, 0.9, 0, 'soft'),
  props(0xd2a63a, 0.3, 0.9, 'metal'),
  props(0x44464a, 0.92, 0, 'stone'),
  props(0xfff0c8, 0.3, 0, 'glass'),
  props(0x4a6b8a, 0.95, 0, 'soft'),
  props(0x9a4a3f, 0.95, 0, 'soft'),
  props(0x5a3f26, 0.86, 0, 'wood'),
  props(0xe6e4dd, 0.25, 0, 'stone'),
  props(0x22304a, 0.18, 0.6, 'glass'),
];

export function isGlass(mat: number): boolean {
  return mat === MAT.GLASS;
}

export function soundOf(mat: number): MaterialSound {
  const p = MAT_PROPS[mat];
  return p ? p.sound : 'stone';
}
