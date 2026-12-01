import type { MeshBuffers } from '../engine/chunkMesh';

export interface ChunkSliceJob {
  readonly key: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly slice: Uint8Array;
}

export interface ChunkMeshResult {
  readonly key: number;
  readonly opaque: MeshBuffers | null;
  readonly glass: MeshBuffers | null;
}

export interface ChunkSliceRequest {
  readonly type: 'mesh';
  readonly epoch: number;
  readonly jobs: readonly ChunkSliceJob[];
}

export interface ChunkSliceResponse {
  readonly type: 'meshed';
  readonly epoch: number;
  readonly results: readonly ChunkMeshResult[];
}
