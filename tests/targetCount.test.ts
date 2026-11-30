import { describe, expect, it } from 'vitest';

import { countTargetVoxels } from '../src/world/targetCount';

const grid = { sx: 4, sy: 3, sz: 4 };
const index = (x: number, y: number, z: number): number => (y * grid.sz + z) * grid.sx + x;

describe('computo area di lavoro', () => {
  it('conta solo i voxel pieni dentro l\'area e sopra il terreno', () => {
    const data = new Uint8Array(grid.sx * grid.sy * grid.sz);
    data[index(1, 1, 1)] = 4;
    data[index(2, 1, 2)] = 9;
    data[index(0, 1, 1)] = 4; // fuori area (x)
    data[index(1, 0, 1)] = 4; // sotto il livello del terreno
    data[index(3, 2, 3)] = 0; // aria dentro l'area

    const total = countTargetVoxels(data, { x0: 1, x1: 3, z0: 1, z1: 3 }, grid, 1);
    expect(total).toBe(2);
  });

  it('limita l\'area ai bordi della griglia', () => {
    const data = new Uint8Array(grid.sx * grid.sy * grid.sz);
    data.fill(3);
    const total = countTargetVoxels(data, { x0: -5, x1: 99, z0: 0, z1: 99 }, grid, 0);
    expect(total).toBe(grid.sx * grid.sy * grid.sz);
  });

  it('restituisce zero per un\'area vuota o sotto il terreno', () => {
    const data = new Uint8Array(grid.sx * grid.sy * grid.sz);
    data.fill(3);
    expect(countTargetVoxels(data, { x0: 2, x1: 1, z0: 0, z1: 1 }, grid, 0)).toBe(0);
    expect(countTargetVoxels(data, { x0: 0, x1: 1, z0: 0, z1: 1 }, grid, 99)).toBe(0);
  });
});
