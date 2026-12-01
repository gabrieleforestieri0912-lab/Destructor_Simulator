import { describe, expect, it } from 'vitest';

import { buildChunkMesh, type VoxelReader } from '../src/engine/chunkMesh';
import {
  buildChunkMeshFromSlice,
  CHUNK_SLICE,
  extractChunkSlice,
  worldVoxelAt,
  type GridDimensions,
} from '../src/engine/chunkSlice';
import { CHUNK } from '../src/world/constants';
import { MAT } from '../src/world/materials';

const GRID_2: GridDimensions = { sx: CHUNK * 2, sy: CHUNK * 2, sz: CHUNK * 2 };
const PATTERN = [MAT.CONCRETE, MAT.GLASS, MAT.WOOD, MAT.LEAVES, MAT.STONE];

/** Pattern sparso: abbastanza superfici da esercitare facce e occlusione, senza chunk pieni. */
function patternValue(x: number, y: number, z: number): number {
  if ((x * 7 + y * 13 + z * 17) % 11 !== 0) return MAT.AIR;
  const index = (x + y + z) % PATTERN.length;
  return PATTERN[index] ?? MAT.AIR;
}

function createData(grid: GridDimensions): Uint8Array {
  const data = new Uint8Array(grid.sx * grid.sy * grid.sz);
  for (let y = 0; y < grid.sy; y++) {
    for (let z = 0; z < grid.sz; z++) {
      for (let x = 0; x < grid.sx; x++) {
        data[(y * grid.sz + z) * grid.sx + x] = patternValue(x, y, z);
      }
    }
  }
  return data;
}

function createReader(data: Uint8Array, grid: GridDimensions): VoxelReader {
  return {
    get(x: number, y: number, z: number): number {
      if (x < 0 || x >= grid.sx || y < 0 || y >= grid.sy || z < 0 || z >= grid.sz) {
        return MAT.AIR;
      }
      return data[(y * grid.sz + z) * grid.sx + x] ?? MAT.AIR;
    },
    getMesh(x: number, y: number, z: number): number {
      return worldVoxelAt(data, grid, x, y, z);
    },
  };
}

describe('slice dei chunk per il mesher', () => {
  it('estrae un bordo di un voxel attorno al chunk', () => {
    const data = createData(GRID_2);
    const slice = extractChunkSlice(data, GRID_2, 1, 1, 1);
    expect(slice).toHaveLength(CHUNK_SLICE * CHUNK_SLICE * CHUNK_SLICE);

    const expected = new Uint8Array(CHUNK_SLICE * CHUNK_SLICE * CHUNK_SLICE);
    let index = 0;
    for (let y = 0; y < CHUNK_SLICE; y++) {
      for (let z = 0; z < CHUNK_SLICE; z++) {
        for (let x = 0; x < CHUNK_SLICE; x++) {
          expected[index++] = worldVoxelAt(data, GRID_2, CHUNK + x - 1, CHUNK + y - 1, CHUNK + z - 1);
        }
      }
    }
    expect(slice).toEqual(expected);
  });

  it('produce la stessa mesh del lettore completo su tutti i chunk', () => {
    const data = createData(GRID_2);
    const reader = createReader(data, GRID_2);
    const chunks = GRID_2.sx / CHUNK;

    for (let cy = 0; cy < chunks; cy++) {
      for (let cz = 0; cz < chunks; cz++) {
        for (let cx = 0; cx < chunks; cx++) {
          const expected = buildChunkMesh(reader, cx, cy, cz);
          const slice = extractChunkSlice(data, GRID_2, cx, cy, cz);
          const actual = buildChunkMeshFromSlice(slice, cx, cy, cz);
          expect(actual).toEqual(expected);
        }
      }
    }
  });

  it('restituisce mesh vuote per un chunk senza voxel', () => {
    const data = new Uint8Array(GRID_2.sx * GRID_2.sy * GRID_2.sz);
    const mesh = buildChunkMeshFromSlice(extractChunkSlice(data, GRID_2, 0, 0, 0), 0, 0, 0);
    expect(mesh.opaque).toBeNull();
    expect(mesh.glass).toBeNull();
  });

  it('rispetta i confini del mondo come il lettore completo', () => {
    const data = createData(GRID_2);
    const reader = createReader(data, GRID_2);
    const slice = extractChunkSlice(data, GRID_2, 0, 0, 0);
    expect(buildChunkMeshFromSlice(slice, 0, 0, 0)).toEqual(buildChunkMesh(reader, 0, 0, 0));
  });
});
