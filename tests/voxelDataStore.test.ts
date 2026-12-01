import { describe, expect, it } from 'vitest';

import { GRID } from '../src/world/constants';
import { VoxelDataStore } from '../src/engine/voxelDataStore';

describe('store voxel headless', () => {
  it('legge e scrive voxel', () => {
    const store = new VoxelDataStore();
    expect(store.get(0, 0, 0)).toBe(0);
    expect(store.set(0, 0, 0, 7)).toBe(true);
    expect(store.get(0, 0, 0)).toBe(7);
  });

  it('rifiuta coordinate fuori griglia', () => {
    const store = new VoxelDataStore();
    expect(store.set(-1, 0, 0, 1)).toBe(false);
    expect(store.set(0, GRID.sy, 0, 1)).toBe(false);
    expect(store.inBounds(GRID.sx - 1, GRID.sy - 1, GRID.sz - 1)).toBe(true);
    expect(store.inBounds(GRID.sx, 0, 0)).toBe(false);
  });

  it('pulisce e riempie i dati', () => {
    const store = new VoxelDataStore();
    store.set(1, 2, 3, 5);
    store.clear();
    expect(store.get(1, 2, 3)).toBe(0);
    store.fill(9);
    expect(store.get(0, 0, 0)).toBe(9);
  });

  it('accetta dati esterni condivisi', () => {
    const data = new Uint8Array(GRID.sx * GRID.sy * GRID.sz);
    data[0] = 3;
    const store = new VoxelDataStore(data);
    expect(store.get(0, 0, 0)).toBe(3);
    data[0] = 8;
    expect(store.get(0, 0, 0)).toBe(8);
  });
});
