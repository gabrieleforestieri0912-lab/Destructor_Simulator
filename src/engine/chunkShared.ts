import { buildChunkMesh, type ChunkMeshData, type VoxelReader } from './chunkMesh';
import { worldVoxelAt, type GridDimensions } from './chunkSlice';

/** Meshing di un chunk leggendo direttamente il mondo completo, anche condiviso. */
export function buildChunkMeshFromWorld(
  data: Uint8Array,
  grid: GridDimensions,
  cx: number,
  cy: number,
  cz: number,
): ChunkMeshData {
  const reader: VoxelReader = {
    get(x: number, y: number, z: number): number {
      return worldVoxelAt(data, grid, x, y, z);
    },
    getMesh(x: number, y: number, z: number): number {
      return worldVoxelAt(data, grid, x, y, z);
    },
  };
  return buildChunkMesh(reader, cx, cy, cz);
}
