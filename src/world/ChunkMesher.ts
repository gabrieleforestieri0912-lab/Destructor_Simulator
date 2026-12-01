import * as THREE from 'three';
import { buildChunkMesh, type MeshBuffers, type VoxelReader } from '../engine/chunkMesh';

export type { VoxelReader } from '../engine/chunkMesh';

export interface ChunkGeometry {
  readonly opaque: THREE.BufferGeometry | null;
  readonly glass: THREE.BufferGeometry | null;
}

/** Adatta i buffer headless a una geometria Three.js, senza logica di meshing. */
export function buffersToGeometry(buffers: MeshBuffers | null): THREE.BufferGeometry | null {
  if (!buffers) return null;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normals, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(buffers.uvs, 2));
  geometry.setAttribute('color', new THREE.BufferAttribute(buffers.colors, 3));
  geometry.setAttribute('aRough', new THREE.BufferAttribute(buffers.roughness, 1));
  geometry.setAttribute('aMetal', new THREE.BufferAttribute(buffers.metalness, 1));
  geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
  geometry.computeBoundingSphere();
  return geometry;
}

export function buildChunkGeometry(
  world: VoxelReader,
  cx: number,
  cy: number,
  cz: number,
): ChunkGeometry {
  const mesh = buildChunkMesh(world, cx, cy, cz);
  return { opaque: buffersToGeometry(mesh.opaque), glass: buffersToGeometry(mesh.glass) };
}
