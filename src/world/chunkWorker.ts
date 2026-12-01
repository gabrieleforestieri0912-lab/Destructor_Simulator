import { buildChunkMeshFromSlice, type GridDimensions } from '../engine/chunkSlice';
import { buildChunkMeshFromWorld } from '../engine/chunkShared';
import type { MeshBuffers } from '../engine/chunkMesh';
import type {
  ChunkMeshResult,
  ChunkSharedMeshRequest,
  ChunkSliceRequest,
  ChunkSliceResponse,
  ChunkWorkerRequest,
} from './chunkWorkerProtocol';

declare function postMessage(message: ChunkSliceResponse, transfer: Transferable[]): void;

interface SharedWorld {
  readonly data: Uint8Array;
  readonly grid: GridDimensions;
}

let sharedWorld: SharedWorld | null = null;

function collectBuffers(buffers: MeshBuffers | null, transfer: Transferable[]): void {
  if (buffers === null) return;
  for (const array of [
    buffers.positions,
    buffers.normals,
    buffers.uvs,
    buffers.colors,
    buffers.roughness,
    buffers.metalness,
    buffers.indices,
  ]) {
    if (array.buffer instanceof ArrayBuffer) transfer.push(array.buffer);
  }
}

function respond(epoch: number, results: ChunkMeshResult[]): void {
  const transfer: Transferable[] = [];
  for (const result of results) {
    collectBuffers(result.opaque, transfer);
    collectBuffers(result.glass, transfer);
  }
  postMessage({ type: 'meshed', epoch, results }, transfer);
}

function meshSlices(request: ChunkSliceRequest): void {
  const results: ChunkMeshResult[] = [];
  for (const job of request.jobs) {
    const mesh = buildChunkMeshFromSlice(job.slice, job.cx, job.cy, job.cz);
    results.push({ key: job.key, opaque: mesh.opaque, glass: mesh.glass });
  }
  respond(request.epoch, results);
}

function meshShared(request: ChunkSharedMeshRequest): void {
  const world = sharedWorld;
  if (world === null) return;

  const results: ChunkMeshResult[] = [];
  for (const job of request.chunks) {
    const mesh = buildChunkMeshFromWorld(world.data, world.grid, job.cx, job.cy, job.cz);
    results.push({ key: job.key, opaque: mesh.opaque, glass: mesh.glass });
  }
  respond(request.epoch, results);
}

addEventListener('message', (event: MessageEvent<ChunkWorkerRequest>): void => {
  const request = event.data;
  if (request.type === 'share') {
    sharedWorld = { data: new Uint8Array(request.data), grid: request.grid };
    return;
  }
  if (request.type === 'meshShared') {
    meshShared(request);
    return;
  }
  meshSlices(request);
});
