import { CHUNK, VS } from '../world/constants';
import { MAT, MAT_PROPS } from '../world/materials';

type Vec3 = readonly [number, number, number];

interface Face {
  readonly n: Vec3;
  readonly verts: readonly Vec3[];
  readonly t1: Vec3;
  readonly t2: Vec3;
}

const FACES: readonly Face[] = [
  { n: [1, 0, 0], verts: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]], t1: [0, 1, 0], t2: [0, 0, 1] },
  { n: [-1, 0, 0], verts: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], t1: [0, 1, 0], t2: [0, 0, 1] },
  { n: [0, 1, 0], verts: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]], t1: [1, 0, 0], t2: [0, 0, 1] },
  { n: [0, -1, 0], verts: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], t1: [1, 0, 0], t2: [0, 0, 1] },
  { n: [0, 0, 1], verts: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], t1: [1, 0, 0], t2: [0, 1, 0] },
  { n: [0, 0, -1], verts: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]], t1: [1, 0, 0], t2: [0, 1, 0] },
];

/** Livelli di occlusione ambientale: 0 = spigolo chiuso, 3 = vertice libero. */
const AO_LEVELS: readonly number[] = [0.42, 0.63, 0.82, 1];
const AO_MAX = 3;

const COLOR_JITTER_BASE = 0.9;
const COLOR_JITTER_RANGE = 0.16;
const ROUGHNESS_MIN = 0.03;
const ROUGHNESS_MAX = 1;
const ROUGHNESS_JITTER_RANGE = 0.06;
const UV_SCALE = 0.5;

const CHANNEL_MAX = 255;
const CHANNEL_SHIFT_RED = 16;
const CHANNEL_SHIFT_GREEN = 8;
const SRGB_THRESHOLD = 0.04045;
const SRGB_LINEAR_DIVISOR = 12.92;
const SRGB_OFFSET = 0.055;
const SRGB_SCALE = 1.055;
const SRGB_EXPONENT = 2.4;

type Rgb = readonly [number, number, number];

/** Converte un canale sRGB in spazio lineare, come fa il renderer sui colori dei materiali. */
function srgbToLinear(channel: number): number {
  return channel <= SRGB_THRESHOLD
    ? channel / SRGB_LINEAR_DIVISOR
    : Math.pow((channel + SRGB_OFFSET) / SRGB_SCALE, SRGB_EXPONENT);
}

const MATERIAL_LINEAR: readonly (Rgb | null)[] = MAT_PROPS.map((props) => {
  if (!props) return null;
  const red = srgbToLinear(((props.color >> CHANNEL_SHIFT_RED) & 0xff) / CHANNEL_MAX);
  const green = srgbToLinear(((props.color >> CHANNEL_SHIFT_GREEN) & 0xff) / CHANNEL_MAX);
  const blue = srgbToLinear((props.color & 0xff) / CHANNEL_MAX);
  return [red, green, blue] as const;
});

export interface VoxelReader {
  get(x: number, y: number, z: number): number;
  getMesh(x: number, y: number, z: number): number;
}

/** Buffer geometrici grezzi, indipendenti da qualsiasi libreria di rendering. */
export interface MeshBuffers {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly uvs: Float32Array;
  readonly colors: Float32Array;
  readonly roughness: Float32Array;
  readonly metalness: Float32Array;
  readonly indices: Uint32Array;
  readonly vertexCount: number;
  readonly triangleCount: number;
}

export interface ChunkMeshData {
  readonly opaque: MeshBuffers | null;
  readonly glass: MeshBuffers | null;
}

interface Bucket {
  pos: number[];
  nor: number[];
  uv: number[];
  col: number[];
  rough: number[];
  metal: number[];
  idx: number[];
}

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function newBucket(): Bucket {
  return { pos: [], nor: [], uv: [], col: [], rough: [], metal: [], idx: [] };
}

function toBuffers(bucket: Bucket): MeshBuffers | null {
  if (bucket.idx.length === 0) return null;
  return {
    positions: Float32Array.from(bucket.pos),
    normals: Float32Array.from(bucket.nor),
    uvs: Float32Array.from(bucket.uv),
    colors: Float32Array.from(bucket.col),
    roughness: Float32Array.from(bucket.rough),
    metalness: Float32Array.from(bucket.metal),
    indices: Uint32Array.from(bucket.idx),
    vertexCount: bucket.pos.length / 3,
    triangleCount: bucket.idx.length / 3,
  };
}

const isOpaque = (material: number): boolean => material !== MAT.AIR && material !== MAT.GLASS;

/**
 * Genera la geometria di un chunk senza dipendenze dal rendering.
 * Le posizioni sono in metri, i colori in spazio lineare.
 */
export function buildChunkMesh(
  world: VoxelReader,
  cx: number,
  cy: number,
  cz: number,
): ChunkMeshData {
  const opaque = newBucket();
  const glass = newBucket();

  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;

  for (let y = y0; y < y0 + CHUNK; y++) {
    for (let z = z0; z < z0 + CHUNK; z++) {
      for (let x = x0; x < x0 + CHUNK; x++) {
        const material = world.get(x, y, z);
        if (material === MAT.AIR) continue;

        const isGlassMaterial = material === MAT.GLASS;
        const props = MAT_PROPS[material];
        if (!props) continue;
        const base = MATERIAL_LINEAR[material];
        if (!base) continue;
        const bucket = isGlassMaterial ? glass : opaque;
        const jitter = COLOR_JITTER_BASE + hash3(x, y, z) * COLOR_JITTER_RANGE;

        for (let d = 0; d < FACES.length; d++) {
          const face = FACES[d];
          if (!face) continue;
          const nx = x + face.n[0];
          const ny = y + face.n[1];
          const nz = z + face.n[2];
          const neighbour = world.getMesh(nx, ny, nz);

          const visible = neighbour === MAT.AIR || (neighbour === MAT.GLASS && !isGlassMaterial);
          if (!visible) continue;

          const vertexBase = bucket.pos.length / 3;
          const aoValues = [AO_MAX, AO_MAX, AO_MAX, AO_MAX];

          for (let vi = 0; vi < face.verts.length; vi++) {
            const vertex = face.verts[vi];
            if (!vertex) continue;
            const wx = (x + vertex[0]) * VS;
            const wy = (y + vertex[1]) * VS;
            const wz = (z + vertex[2]) * VS;

            let ao = AO_MAX;
            if (!isGlassMaterial) {
              const s1 = vertex[0] * face.t1[0] + vertex[1] * face.t1[1] + vertex[2] * face.t1[2] ? 1 : -1;
              const s2 = vertex[0] * face.t2[0] + vertex[1] * face.t2[1] + vertex[2] * face.t2[2] ? 1 : -1;
              const ax = nx + face.t1[0] * s1;
              const ay = ny + face.t1[1] * s1;
              const az = nz + face.t1[2] * s1;
              const bx = nx + face.t2[0] * s2;
              const by = ny + face.t2[1] * s2;
              const bz = nz + face.t2[2] * s2;
              const cx2 = nx + face.t1[0] * s1 + face.t2[0] * s2;
              const cy2 = ny + face.t1[1] * s1 + face.t2[1] * s2;
              const cz2 = nz + face.t1[2] * s1 + face.t2[2] * s2;

              const side1 = isOpaque(world.getMesh(ax, ay, az)) ? 1 : 0;
              const side2 = isOpaque(world.getMesh(bx, by, bz)) ? 1 : 0;
              const corner = isOpaque(world.getMesh(cx2, cy2, cz2)) ? 1 : 0;
              ao = side1 && side2 ? 0 : AO_MAX - (side1 + side2 + corner);
              if (ao < 0) ao = 0;
            }
            aoValues[vi] = ao;

            const aoMultiplier = isGlassMaterial ? 1 : (AO_LEVELS[ao] ?? 1);
            const shade = jitter * aoMultiplier;
            bucket.pos.push(wx, wy, wz);
            bucket.nor.push(face.n[0], face.n[1], face.n[2]);

            let u: number;
            let v: number;
            if (d < 2) {
              u = wz;
              v = wy;
            } else if (d < 4) {
              u = wx;
              v = wz;
            } else {
              u = wx;
              v = wy;
            }
            bucket.uv.push(u * UV_SCALE, v * UV_SCALE);

            bucket.col.push(base[0] * shade, base[1] * shade, base[2] * shade);
            bucket.rough.push(
              Math.max(
                ROUGHNESS_MIN,
                Math.min(
                  ROUGHNESS_MAX,
                  props.rough + (hash3(x + vi, y, z) - 0.5) * ROUGHNESS_JITTER_RANGE,
                ),
              ),
            );
            bucket.metal.push(props.metal);
          }

          const a0 = aoValues[0] ?? 0;
          const a1 = aoValues[1] ?? 0;
          const a2 = aoValues[2] ?? 0;
          const a3 = aoValues[3] ?? 0;
          if (a0 + a2 < a1 + a3) {
            bucket.idx.push(
              vertexBase + 1,
              vertexBase + 2,
              vertexBase + 3,
              vertexBase + 1,
              vertexBase + 3,
              vertexBase,
            );
          } else {
            bucket.idx.push(
              vertexBase,
              vertexBase + 1,
              vertexBase + 2,
              vertexBase,
              vertexBase + 2,
              vertexBase + 3,
            );
          }
        }
      }
    }
  }

  return { opaque: toBuffers(opaque), glass: toBuffers(glass) };
}
