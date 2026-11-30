import { MAT } from './materials.js';
import { SX, SY, SZ, GY } from './constants.js';

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateWorld(world, seed = (Math.random() * 1e9) | 0) {
  const rng = mulberry32(seed);
  const rand = (a = 0, b = 1) => a + (b - a) * rng();
  const ri = (a, b) => Math.floor(rand(a, b + 1));

  world.clear();

  const set = (x, y, z, m) => {
    if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) return;
    world.set(x, y, z, m);
  };

  // pavimento di erba
  for (let z = 0; z < SZ; z++) {
    for (let x = 0; x < SX; x++) {
      for (let y = 0; y < GY; y++) {
        set(x, y, z, y === GY - 1 ? MAT.GRASS : MAT.DIRT);
      }
    }
  }

  // alberi random
  const treeCount = 40;
  for (let i = 0; i < treeCount; i++) {
    const tx = ri(4, SX - 5);
    const tz = ri(4, SZ - 5);
    const h = ri(4, 7);
    for (let y = 0; y < h; y++) set(tx, GY + y, tz, MAT.WOOD);
    // foglie
    for (let dy = h - 2; dy <= h; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) + Math.abs(dz) <= 3) {
            set(tx + dx, GY + dy, tz + dz, MAT.LEAVES);
          }
        }
      }
    }
  }
}