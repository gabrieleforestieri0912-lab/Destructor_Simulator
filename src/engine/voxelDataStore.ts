import { GRID } from '../world/constants';
import { createVoxelBuffer } from './sharedMemory';

/** Store headless dei voxel: possiede i dati e le operazioni base, senza dipendenze dal DOM. */
export class VoxelDataStore {
  readonly data: Uint8Array;
  readonly grid = GRID;

  constructor(data?: Uint8Array, shared = false) {
    const length = GRID.sx * GRID.sy * GRID.sz;
    this.data = data ?? (shared ? createVoxelBuffer(length) : new Uint8Array(length));
  }

  get(x: number, y: number, z: number): number {
    if (x < 0 || y < 0 || z < 0 || x >= this.grid.sx || y >= this.grid.sy || z >= this.grid.sz) return 0;
    return this.data[x + this.grid.sx * (z + this.grid.sz * y)] ?? 0;
  }

  set(x: number, y: number, z: number, material: number): boolean {
    if (x < 0 || y < 0 || z < 0 || x >= this.grid.sx || y >= this.grid.sy || z >= this.grid.sz) return false;
    const index = x + this.grid.sx * (z + this.grid.sz * y);
    this.data[index] = material;
    return true;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && y >= 0 && z >= 0 && x < this.grid.sx && y < this.grid.sy && z < this.grid.sz;
  }

  fill(material: number): void {
    this.data.fill(material);
  }

  clear(): void {
    this.data.fill(0);
  }

  get length(): number {
    return this.data.length;
  }
}
