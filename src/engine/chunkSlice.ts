import { CHUNK } from '../world/constants';
import { MAT } from '../world/materials';
import { buildChunkMesh, type ChunkMeshData, type VoxelReader } from './chunkMesh';

/** Bordo di un voxel attorno al chunk, necessario per facce e occlusione ambientale. */
export const CHUNK_PADDING = 1;
export const CHUNK_SLICE = CHUNK + CHUNK_PADDING * 2;

export interface GridDimensions {
  readonly sx: number;
  readonly sy: number;
  readonly sz: number;
}

function sliceIndex(x: number, y: number, z: number): number {
  return (y * CHUNK_SLICE + z) * CHUNK_SLICE + x;
}

/** Legge un voxel con le stesse regole di `VoxelWorld.getMesh`. */
export function worldVoxelAt(
  data: Uint8Array,
  grid: GridDimensions,
  x: number,
  y: number,
  z: number,
): number {
  if (y < 0) return MAT.STONE;
  if (y >= grid.sy) return MAT.AIR;
  if (x < 0 || x >= grid.sx || z < 0 || z >= grid.sz) return MAT.STONE;
  return data[(y * grid.sz + z) * grid.sx + x] ?? MAT.AIR;
}

/** Copia il chunk e il bordo di un voxel in un buffer trasferibile a un worker. */
export function extractChunkSlice(
  data: Uint8Array,
  grid: GridDimensions,
  cx: number,
  cy: number,
  cz: number,
): Uint8Array {
  const slice = new Uint8Array(CHUNK_SLICE * CHUNK_SLICE * CHUNK_SLICE);
  const x0 = cx * CHUNK - CHUNK_PADDING;
  const y0 = cy * CHUNK - CHUNK_PADDING;
  const z0 = cz * CHUNK - CHUNK_PADDING;

  let index = 0;
  for (let y = 0; y < CHUNK_SLICE; y++) {
    for (let z = 0; z < CHUNK_SLICE; z++) {
      for (let x = 0; x < CHUNK_SLICE; x++) {
        slice[index++] = worldVoxelAt(data, grid, x0 + x, y0 + y, z0 + z);
      }
    }
  }
  return slice;
}

function readSlice(slice: Uint8Array, x: number, y: number, z: number): number {
  if (y < 0) return MAT.STONE;
  if (y >= CHUNK_SLICE) return MAT.AIR;
  if (x < 0 || x >= CHUNK_SLICE || z < 0 || z >= CHUNK_SLICE) return MAT.STONE;
  return slice[sliceIndex(x, y, z)] ?? MAT.AIR;
}

/** Meshing di un chunk a partire dalla sola slice, senza accesso al mondo completo. */
export function buildChunkMeshFromSlice(
  slice: Uint8Array,
  cx: number,
  cy: number,
  cz: number,
): ChunkMeshData {
  const offsetX = cx * CHUNK - CHUNK_PADDING;
  const offsetY = cy * CHUNK - CHUNK_PADDING;
  const offsetZ = cz * CHUNK - CHUNK_PADDING;

  const reader: VoxelReader = {
    get(x: number, y: number, z: number): number {
      return readSlice(slice, x - offsetX, y - offsetY, z - offsetZ);
    },
    getMesh(x: number, y: number, z: number): number {
      return readSlice(slice, x - offsetX, y - offsetY, z - offsetZ);
    },
  };

  return buildChunkMesh(reader, cx, cy, cz);
}
