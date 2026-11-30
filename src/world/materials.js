// Tipi di voxel. 0 = aria.
export const MAT = Object.freeze({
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
});

export const MAT_COUNT = 29;

// color: sRGB, rough: rugosità PBR, metal: metallicità, sound: categoria audio
export const MAT_PROPS = [
  null, // 0 aria
  { color: 0x5f8f3c, rough: 0.96, metal: 0.0, sound: 'grass' }, // GRASS
  { color: 0x7a5a3a, rough: 0.98, metal: 0.0, sound: 'dirt' }, // DIRT
  { color: 0x7d7f80, rough: 0.9, metal: 0.0, sound: 'stone' }, // STONE
  { color: 0xb0b0a8, rough: 0.88, metal: 0.0, sound: 'stone' }, // CONCRETE
  { color: 0xa35a45, rough: 0.92, metal: 0.0, sound: 'stone' }, // BRICK
  { color: 0xd9d3c5, rough: 0.95, metal: 0.0, sound: 'stone' }, // PLASTER
  { color: 0x9a6b3f, rough: 0.82, metal: 0.0, sound: 'wood' }, // WOOD
  { color: 0xa8d4e6, rough: 0.06, metal: 0.0, sound: 'glass' }, // GLASS
  { color: 0x9aa0a6, rough: 0.34, metal: 0.85, sound: 'metal' }, // METAL
  { color: 0x3f444a, rough: 0.85, metal: 0.0, sound: 'stone' }, // ROOF
  { color: 0x467a33, rough: 0.95, metal: 0.0, sound: 'soft' }, // LEAVES
  { color: 0x5d4327, rough: 0.9, metal: 0.0, sound: 'wood' }, // TRUNK
  { color: 0x8f3f3f, rough: 1.0, metal: 0.0, sound: 'soft' }, // CARPET
  { color: 0xd0cec6, rough: 0.35, metal: 0.0, sound: 'stone' }, // TILE
  { color: 0xc9c2b2, rough: 0.95, metal: 0.0, sound: 'soft' }, // FABRIC
  { color: 0x303236, rough: 0.7, metal: 0.2, sound: 'metal' }, // DARK
  { color: 0xecebe6, rough: 0.55, metal: 0.0, sound: 'stone' }, // WHITE
  { color: 0xb23a30, rough: 0.5, metal: 0.4, sound: 'metal' }, // RED
  { color: 0x3d5a7a, rough: 0.55, metal: 0.2, sound: 'metal' }, // BLUE
  { color: 0x4f7f43, rough: 0.9, metal: 0.0, sound: 'soft' }, // GREEN
  { color: 0xd2a63a, rough: 0.3, metal: 0.9, sound: 'metal' }, // GOLD
  { color: 0x44464a, rough: 0.92, metal: 0.0, sound: 'stone' }, // ASPHALT
  { color: 0xfff0c8, rough: 0.3, metal: 0.0, sound: 'glass' }, // LAMP
  { color: 0x4a6b8a, rough: 0.95, metal: 0.0, sound: 'soft' }, // FABRIC_BLUE
  { color: 0x9a4a3f, rough: 0.95, metal: 0.0, sound: 'soft' }, // FABRIC_RED
  { color: 0x5a3f26, rough: 0.86, metal: 0.0, sound: 'wood' }, // WOOD_DARK
  { color: 0xe6e4dd, rough: 0.25, metal: 0.0, sound: 'stone' }, // MARBLE
  { color: 0x22304a, rough: 0.18, metal: 0.6, sound: 'glass' }, // SOLAR
];

export function isGlass(mat) {
  return mat === MAT.GLASS;
}

export function soundOf(mat) {
  const p = MAT_PROPS[mat];
  return p ? p.sound : 'stone';
}
