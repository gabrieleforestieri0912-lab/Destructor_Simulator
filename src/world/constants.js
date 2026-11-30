// Dimensioni del mondo voxel.
// 1 voxel = 25 cm, quindi il mondo è 32 m x 12 m x 32 m.
export const VS = 1.0;
export const SX = 128;
export const SY = 320;
export const SZ = 128;
export const CHUNK = 16;

// Livello del terreno: i voxel con y < GY sono terra solida.
// La superficie calpestabile esterna è a GY * VS = 2.50 m.
export const GY = 10;

export const MAX_DEBRIS = 2600;
export const MAX_PARTICLES = 2200;

export const SPAWN = { x: 64.5, y: 10, z: 64.5, yaw: 0.0 };

// Area che contribuisce alla percentuale di distruzione (casa, auto,
// recinzione, alberi del giardino). La terra non conta.
export const TARGET = { x0: 28, x1: 100, z0: 36, z1: 116 };
