/** Funzione pura per il computo iniziale dei voxel nell'area di lavoro. */

export interface TargetGrid {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

export interface TargetArea {
  readonly x0: number;
  readonly x1: number;
  readonly z0: number;
  readonly z1: number;
}

export function countTargetVoxels(
  data: Uint8Array,
  target: TargetArea,
  grid: TargetGrid,
  groundLevel: number,
): number {
  const x0 = Math.max(0, Math.floor(target.x0));
  const x1 = Math.min(grid.sx - 1, Math.floor(target.x1));
  const z0 = Math.max(0, Math.floor(target.z0));
  const z1 = Math.min(grid.sz - 1, Math.floor(target.z1));
  const y0 = Math.max(0, Math.floor(groundLevel));
  if (x1 < x0 || z1 < z0 || y0 >= grid.sy) return 0;

  let total = 0;
  for (let y = y0; y < grid.sy; y++) {
    for (let z = z0; z <= z1; z++) {
      for (let x = x0; x <= x1; x++) {
        const index = x + grid.sx * (z + grid.sz * y);
        if ((data[index] ?? 0) !== 0) total += 1;
      }
    }
  }
  return total;
}
