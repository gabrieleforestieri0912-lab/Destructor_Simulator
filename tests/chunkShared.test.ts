import { describe, expect, it } from 'vitest';

import { buildChunkMesh, type VoxelReader } from '../src/engine/chunkMesh';
import { buildChunkMeshFromWorld } from '../src/engine/chunkShared';
import { extractChunkSlice, buildChunkMeshFromSlice, worldVoxelAt, type GridDimensions } from '../src/engine/chunkSlice';
import { CHUNK } from '../src/world/constants';
import { MAT } from '../src/world/materials';

const GRID_2: GridDimensions = { sx: CHUNK * 2, sy: CHUNK * 2, sz: CHUNK * 2 };
const PATTERN = [MAT.CONCRETE, MAT.GLASS, MAT.WOOD, MAT.LEAVES, MAT.STONE];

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

/** Lettore con le stesse regole di `VoxelWorld`: AIR fuori dai limiti in `get`, STONE in `getMesh`. */
function createWorldReader(data: Uint8Array, grid: GridDimensions): VoxelReader {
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

describe('meshing dal mondo condiviso', () => {
  it('produce la stessa mesh del lettore del mondo', () => {
    const data = createData(GRID_2);
    const reader = createWorldReader(data, GRID_2);
    const chunks = GRID_2.sx / CHUNK;

    for (let cy = 0; cy < chunks; cy++) {
      for (let cz = 0; cz < chunks; cz++) {
        for (let cx = 0; cx < chunks; cx++) {
          expect(buildChunkMeshFromWorld(data, GRID_2, cx, cy, cz)).toEqual(
            buildChunkMesh(reader, cx, cy, cz),
          );
        }
      }
    }
  });

  it('produce la stessa mesh del percorso a slice', () => {
    const data = createData(GRID_2);
    for (let cy = 0; cy < 2; cy++) {
      for (let cz = 0; cz < 2; cz++) {
        for (let cx = 0; cx < 2; cx++) {
          const slice = extractChunkSlice(data, GRID_2, cx, cy, cz);
          expect(buildChunkMeshFromWorld(data, GRID_2, cx, cy, cz)).toEqual(
            buildChunkMeshFromSlice(slice, cx, cy, cz),
          );
        }
      }
    }
  });

  it('legge i dati scritti dopo la creazione del lettore condiviso', () => {
    const data = createData(GRID_2);
    const mesh = buildChunkMeshFromWorld(data, GRID_2, 0, 0, 0);
    expect(mesh.opaque ?? mesh.glass).not.toBeNull();

    data.fill(MAT.AIR);
    expect(buildChunkMeshFromWorld(data, GRID_2, 0, 0, 0)).toEqual({ opaque: null, glass: null });
  });
});
