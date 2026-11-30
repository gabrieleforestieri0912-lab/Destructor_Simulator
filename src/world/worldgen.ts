import { MAT } from './materials';
import { GROUND_LEVEL, GRID } from './constants';

function mulberry32(seed: number): () => number {
  let a = seed;
  return function (): number {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface VoxelWriter {
  set(x: number, y: number, z: number, material: number): boolean;
  clear(): void;
}

export function generateWorld(world: VoxelWriter, seed: number = (Math.random() * 1e9) | 0): void {
  const rng = mulberry32(seed);
  const rand = (a = 0, b = 1): number => a + (b - a) * rng();
  const ri = (a: number, b: number): number => Math.floor(rand(a, b + 1));

  world.clear();

  const set = (x: number, y: number, z: number, material: number): void => {
    if (x < 0 || x >= GRID.sx || y < 0 || y >= GRID.sy || z < 0 || z >= GRID.sz) return;
    world.set(x, y, z, material);
  };

  for (let z = 0; z < GRID.sz; z++) {
    for (let x = 0; x < GRID.sx; x++) {
      for (let y = 0; y < GROUND_LEVEL; y++) {
        set(x, y, z, y === GROUND_LEVEL - 1 ? MAT.GRASS : MAT.DIRT);
      }
    }
  }

  const treeCount = 40;
  for (let i = 0; i < treeCount; i++) {
    const tx = ri(4, GRID.sx - 5);
    const tz = ri(4, GRID.sz - 5);
    const h = ri(4, 7);
    for (let y = 0; y < h; y++) set(tx, GROUND_LEVEL + y, tz, MAT.WOOD);
    for (let dy = h - 2; dy <= h; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        for (let dz = -2; dz <= 2; dz++) {
          if (Math.abs(dx) + Math.abs(dz) <= 3) {
            set(tx + dx, GROUND_LEVEL + dy, tz + dz, MAT.LEAVES);
          }
        }
      }
    }
  }
}
