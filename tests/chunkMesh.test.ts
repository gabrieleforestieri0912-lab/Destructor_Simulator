import { describe, expect, it } from 'vitest';
import { buildChunkMesh, type VoxelReader } from '../src/engine/chunkMesh';
import { MAT } from '../src/world/materials';
import { SX, SY, SZ, VS } from '../src/world/constants';

function createReader(voxels: ReadonlyMap<string, number>): VoxelReader {
  const key = (x: number, y: number, z: number): string => `${x},${y},${z}`;
  return {
    get: (x, y, z) => voxels.get(key(x, y, z)) ?? MAT.AIR,
    getMesh: (x, y, z) => {
      if (y < 0) return MAT.STONE;
      if (y >= SY) return MAT.AIR;
      if (x < 0 || x >= SX || z < 0 || z >= SZ) return MAT.STONE;
      return voxels.get(key(x, y, z)) ?? MAT.AIR;
    },
  };
}

function single(material: number, x = 1, y = 1, z = 1): Map<string, number> {
  return new Map([[`${x},${y},${z}`, material]]);
}

describe('buildChunkMesh', () => {
  it('restituisce null per un chunk vuoto', () => {
    const mesh = buildChunkMesh(createReader(new Map()), 0, 0, 0);
    expect(mesh.opaque).toBeNull();
    expect(mesh.glass).toBeNull();
  });

  it('genera sei facce per un voxel isolato', () => {
    const mesh = buildChunkMesh(createReader(single(MAT.STONE)), 0, 0, 0);
    expect(mesh.opaque).not.toBeNull();
    const opaque = mesh.opaque;
    if (!opaque) throw new Error('atteso mesh opaca');
    expect(opaque.vertexCount).toBe(24);
    expect(opaque.triangleCount).toBe(12);
    expect(opaque.positions).toHaveLength(24 * 3);
    expect(opaque.normals).toHaveLength(24 * 3);
    expect(opaque.uvs).toHaveLength(24 * 2);
    expect(opaque.colors).toHaveLength(24 * 3);
    expect(opaque.indices).toHaveLength(36);
    expect(mesh.glass).toBeNull();
  });

  it('nasconde le facce condivise tra voxel adiacenti', () => {
    const voxels = new Map([
      ['1,1,1', MAT.STONE],
      ['2,1,1', MAT.STONE],
    ]);
    const mesh = buildChunkMesh(createReader(voxels), 0, 0, 0);
    const opaque = mesh.opaque;
    if (!opaque) throw new Error('attesa mesh opaca');
    expect(opaque.vertexCount).toBe(40);
    expect(opaque.triangleCount).toBe(20);
  });

  it('separa il vetro in un bucket dedicato', () => {
    const mesh = buildChunkMesh(createReader(single(MAT.GLASS)), 0, 0, 0);
    expect(mesh.opaque).toBeNull();
    expect(mesh.glass).not.toBeNull();
    expect(mesh.glass?.vertexCount).toBe(24);
  });

  it("mostra la faccia opaca verso il vetro e nasconde quella del vetro verso l'opaco", () => {
    const voxels = new Map([
      ['1,1,1', MAT.STONE],
      ['2,1,1', MAT.GLASS],
    ]);
    const mesh = buildChunkMesh(createReader(voxels), 0, 0, 0);
    expect(mesh.opaque?.vertexCount).toBe(24);
    expect(mesh.glass?.vertexCount).toBe(20);
  });

  it('esprime le posizioni in metri e i colori in spazio lineare', () => {
    const mesh = buildChunkMesh(createReader(single(MAT.STONE)), 0, 0, 0);
    const opaque = mesh.opaque;
    if (!opaque) throw new Error('attesa mesh opaca');
    const minX = Math.min(...Array.from(opaque.positions).filter((_, i) => i % 3 === 0));
    expect(minX).toBeCloseTo(VS, 10);
    for (const channel of opaque.colors) {
      expect(channel).toBeGreaterThanOrEqual(0);
      expect(channel).toBeLessThanOrEqual(1);
    }
    for (const metal of opaque.metalness) {
      expect(metal).toBeGreaterThanOrEqual(0);
      expect(metal).toBeLessThanOrEqual(1);
    }
  });

  it('lascia vuoto un chunk senza voxel anche se il vicino ne contiene', () => {
    const voxels = new Map([['0,0,0', MAT.STONE]]);
    const mesh = buildChunkMesh(createReader(voxels), 1, 0, 0);
    expect(mesh.opaque).toBeNull();
    expect(mesh.glass).toBeNull();
  });
});
