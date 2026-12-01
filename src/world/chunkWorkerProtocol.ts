import type { MeshBuffers } from '../engine/chunkMesh';
import type { GridDimensions } from '../engine/chunkSlice';

export interface ChunkSliceJob {
  readonly key: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
  readonly slice: Uint8Array;
}

export interface ChunkKeyJob {
  readonly key: number;
  readonly cx: number;
  readonly cy: number;
  readonly cz: number;
}

export interface ChunkMeshResult {
  readonly key: number;
  readonly opaque: MeshBuffers | null;
  readonly glass: MeshBuffers | null;
}

export interface ShareWorldRequest {
  readonly type: 'share';
  readonly grid: GridDimensions;
  readonly data: SharedArrayBuffer;
}

export interface ChunkSliceRequest {
  readonly type: 'mesh';
  readonly epoch: number;
  readonly jobs: readonly ChunkSliceJob[];
}

export interface ChunkSharedMeshRequest {
  readonly type: 'meshShared';
  readonly epoch: number;
  readonly chunks: readonly ChunkKeyJob[];
}

export type ChunkWorkerRequest = ShareWorldRequest | ChunkSliceRequest | ChunkSharedMeshRequest;

export interface ChunkSliceResponse {
  readonly type: 'meshed';
  readonly epoch: number;
  readonly results: readonly ChunkMeshResult[];
}
