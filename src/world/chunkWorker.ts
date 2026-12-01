import { buildChunkMeshFromSlice } from '../engine/chunkSlice';
import type { MeshBuffers } from '../engine/chunkMesh';
import type { ChunkMeshResult, ChunkSliceRequest, ChunkSliceResponse } from './chunkWorkerProtocol';

declare function postMessage(message: ChunkSliceResponse, transfer: Transferable[]): void;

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

addEventListener('message', (event: MessageEvent<ChunkSliceRequest>): void => {
  const request = event.data;
  if (request.type !== 'mesh') return;

  const results: ChunkMeshResult[] = [];
  const transfer: Transferable[] = [];

  for (const job of request.jobs) {
    const mesh = buildChunkMeshFromSlice(job.slice, job.cx, job.cy, job.cz);
    results.push({ key: job.key, opaque: mesh.opaque, glass: mesh.glass });
    collectBuffers(mesh.opaque, transfer);
    collectBuffers(mesh.glass, transfer);
  }

  postMessage({ type: 'meshed', epoch: request.epoch, results }, transfer);
});
