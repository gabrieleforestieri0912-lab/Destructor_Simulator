import { describe, expect, it } from 'vitest';

import { parseObj, voxeliseMesh } from '../src/import/objVoxelizer';

describe('importazione OBJ', () => {
  it('analizza vertici e triangoli con indici 1-based', () => {
    const mesh = parseObj(`
      v 0 0 0
      v 1 0 0
      v 0 1 0
      f 1 2 3
    `);
    expect(mesh.vertices).toHaveLength(3);
    expect(mesh.triangles).toEqual([[0, 1, 2]]);
  });

  it('triangola i quadrilateri', () => {
    const mesh = parseObj(`
      v 0 0 0
      v 1 0 0
      v 1 1 0
      v 0 1 0
      f 1 2 3 4
    `);
    expect(mesh.triangles).toHaveLength(2);
  });

  it('voxelizza un triangolo in una griglia', () => {
    const mesh = parseObj(`
      v 0 0 0
      v 2 0 0
      v 0 2 0
      f 1 2 3
    `);
    const data = voxeliseMesh(mesh, { sx: 8, sy: 8, sz: 8, voxelSizeM: 0.25 }, 7);
    expect(data.some((value) => value === 7)).toBe(true);
    expect(data.filter((value) => value === 7).length).toBeGreaterThan(0);
  });

  it('restituisce una griglia vuota per un OBJ non valido', () => {
    const mesh = parseObj('questo non è un obj');
    const data = voxeliseMesh(mesh, { sx: 4, sy: 4, sz: 4, voxelSizeM: 0.25 }, 3);
    expect(data.every((value) => value === 0)).toBe(true);
  });
});
