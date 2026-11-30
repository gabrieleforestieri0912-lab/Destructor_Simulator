export interface ObjMesh {
  readonly vertices: readonly [number, number, number][];
  readonly triangles: readonly [number, number, number][];
}

export function parseObj(text: string): ObjMesh {
  const vertices: [number, number, number][] = [];
  const triangles: [number, number, number][] = [];
  const lines = text.split(/\r?\n/);
  for (const raw of lines) {
    const line = raw.trim();
    if (line.length === 0 || line.startsWith('#')) continue;
    const parts = line.split(/\s+/);
    if (parts[0] === 'v' && parts.length >= 4) {
      const x = Number(parts[1]);
      const y = Number(parts[2]);
      const z = Number(parts[3]);
      if (Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z)) {
        vertices.push([x, y, z]);
      }
    } else if (parts[0] === 'f' && parts.length >= 4) {
      const indices: number[] = [];
      for (let i = 1; i < parts.length; i++) {
        const token = parts[i];
        if (token === undefined) continue;
        const vertexIndex = Number(token.split('/')[0]);
        if (!Number.isFinite(vertexIndex)) continue;
        const normalized = vertexIndex > 0 ? vertexIndex - 1 : vertices.length + vertexIndex;
        if (normalized >= 0 && normalized < vertices.length) indices.push(normalized);
      }
      if (indices.length >= 3) {
        for (let i = 1; i < indices.length - 1; i++) {
          const a = indices[0];
          const b = indices[i];
          const c = indices[i + 1];
          if (a !== undefined && b !== undefined && c !== undefined) {
            triangles.push([a, b, c]);
          }
        }
      }
    }
  }
  return { vertices, triangles };
}

function sub(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function cross(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function pointInTriangle(point: [number, number, number], a: [number, number, number], b: [number, number, number], c: [number, number, number]): boolean {
  const normal = cross(sub(b, a), sub(c, a));
  const area2 = Math.sqrt(dot(normal, normal));
  if (area2 === 0) return false;
  const u = cross(sub(point, b), sub(point, c));
  const v = cross(sub(point, c), sub(point, a));
  const w = cross(sub(point, a), sub(point, b));
  if (dot(u, normal) < 0 || dot(v, normal) < 0 || dot(w, normal) < 0) return false;
  return true;
}

export function voxeliseMesh(
  mesh: ObjMesh,
  grid: { sx: number; sy: number; sz: number; voxelSizeM: number },
  material: number,
): Uint8Array {
  const data = new Uint8Array(grid.sx * grid.sy * grid.sz);
  if (mesh.vertices.length === 0 || mesh.triangles.length === 0) return data;

  let minX = Infinity;
  let minY = Infinity;
  let minZ = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let maxZ = -Infinity;
  for (const vertex of mesh.vertices) {
    minX = Math.min(minX, vertex[0]);
    minY = Math.min(minY, vertex[1]);
    minZ = Math.min(minZ, vertex[2]);
    maxX = Math.max(maxX, vertex[0]);
    maxY = Math.max(maxY, vertex[1]);
    maxZ = Math.max(maxZ, vertex[2]);
  }
  const sizeX = Math.max(maxX - minX, 1e-6);
  const sizeY = Math.max(maxY - minY, 1e-6);
  const sizeZ = Math.max(maxZ - minZ, 1e-6);
  const scale = (Math.min(grid.sx, grid.sy, grid.sz) * 0.8) / Math.max(sizeX, sizeY, sizeZ);
  const offsetX = (grid.sx * grid.voxelSizeM) / 2 - ((minX + maxX) / 2) * scale;
  const offsetY = 0 - minY * scale;
  const offsetZ = (grid.sz * grid.voxelSizeM) / 2 - ((minZ + maxZ) / 2) * scale;

  const worldX = (value: number): number => (value * scale + offsetX) / grid.voxelSizeM;
  const worldY = (value: number): number => (value * scale + offsetY) / grid.voxelSizeM;
  const worldZ = (value: number): number => (value * scale + offsetZ) / grid.voxelSizeM;

  const transformed: [number, number, number][] = mesh.vertices.map((vertex) => [
    worldX(vertex[0]),
    worldY(vertex[1]),
    worldZ(vertex[2]),
  ]);

  for (const triangle of mesh.triangles) {
    const a = transformed[triangle[0]];
    const b = transformed[triangle[1]];
    const c = transformed[triangle[2]];
    if (a === undefined || b === undefined || c === undefined) continue;

    const minVx = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const maxVx = Math.min(grid.sx - 1, Math.ceil(Math.max(a[0], b[0], c[0])));
    const minVy = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const maxVy = Math.min(grid.sy - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    const minVz = Math.max(0, Math.floor(Math.min(a[2], b[2], c[2])));
    const maxVz = Math.min(grid.sz - 1, Math.ceil(Math.max(a[2], b[2], c[2])));

    for (let x = minVx; x <= maxVx; x++) {
      for (let y = minVy; y <= maxVy; y++) {
        for (let z = minVz; z <= maxVz; z++) {
          const point: [number, number, number] = [x + 0.5, y + 0.5, z + 0.5];
          if (pointInTriangle(point, a, b, c)) {
            const index = x + grid.sx * (z + grid.sz * y);
            data[index] = material;
          }
        }
      }
    }
  }

  return data;
}
