import * as THREE from 'three';
import { CHUNK, VS } from './constants';
import { MAT, MAT_PROPS } from './materials';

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

const AO_LEVELS: readonly number[] = [0.42, 0.63, 0.82, 1];
const COLORS: readonly (THREE.Color | null)[] = MAT_PROPS.map((p) =>
  p ? new THREE.Color(p.color) : null,
);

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

function makeGeometry(b: Bucket): THREE.BufferGeometry | null {
  if (b.idx.length === 0) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3));
  g.setAttribute('aRough', new THREE.Float32BufferAttribute(b.rough, 1));
  g.setAttribute('aMetal', new THREE.Float32BufferAttribute(b.metal, 1));
  g.setIndex(b.idx);
  g.computeBoundingSphere();
  return g;
}

export interface VoxelReader {
  get(x: number, y: number, z: number): number;
  getMesh(x: number, y: number, z: number): number;
}

export interface ChunkGeometry {
  readonly opaque: THREE.BufferGeometry | null;
  readonly glass: THREE.BufferGeometry | null;
}

export function buildChunkGeometry(world: VoxelReader, cx: number, cy: number, cz: number): ChunkGeometry {
  const opaque = newBucket();
  const glass = newBucket();

  const x0 = cx * CHUNK;
  const y0 = cy * CHUNK;
  const z0 = cz * CHUNK;

  const opaqueAt = (m: number): boolean => m !== MAT.AIR && m !== MAT.GLASS;

  for (let y = y0; y < y0 + CHUNK; y++) {
    for (let z = z0; z < z0 + CHUNK; z++) {
      for (let x = x0; x < x0 + CHUNK; x++) {
        const mat = world.get(x, y, z);
        if (mat === MAT.AIR) continue;

        const isGlassMat = mat === MAT.GLASS;
        const props = MAT_PROPS[mat];
        if (!props) continue;
        const base = COLORS[mat];
        if (!base) continue;
        const bucket = isGlassMat ? glass : opaque;
        const jitter = 0.9 + hash3(x, y, z) * 0.16;

        for (let d = 0; d < 6; d++) {
          const f = FACES[d];
          if (!f) continue;
          const nx = x + f.n[0];
          const ny = y + f.n[1];
          const nz = z + f.n[2];
          const nm = world.getMesh(nx, ny, nz);

          const visible = nm === MAT.AIR || (nm === MAT.GLASS && !isGlassMat);
          if (!visible) continue;

          const vbase = bucket.pos.length / 3;
          const aoVals = [3, 3, 3, 3];

          for (let vi = 0; vi < 4; vi++) {
            const v = f.verts[vi];
            if (!v) continue;
            const wx = (x + v[0]) * VS;
            const wy = (y + v[1]) * VS;
            const wz = (z + v[2]) * VS;

            let ao = 3;
            if (!isGlassMat) {
              const s1 = v[0] * f.t1[0] + v[1] * f.t1[1] + v[2] * f.t1[2] ? 1 : -1;
              const s2 = v[0] * f.t2[0] + v[1] * f.t2[1] + v[2] * f.t2[2] ? 1 : -1;
              const ax = nx + f.t1[0] * s1;
              const ay = ny + f.t1[1] * s1;
              const az = nz + f.t1[2] * s1;
              const bx = nx + f.t2[0] * s2;
              const by = ny + f.t2[1] * s2;
              const bz = nz + f.t2[2] * s2;
              const cx2 = nx + f.t1[0] * s1 + f.t2[0] * s2;
              const cy2 = ny + f.t1[1] * s1 + f.t2[1] * s2;
              const cz2 = nz + f.t1[2] * s1 + f.t2[2] * s2;

              const side1 = opaqueAt(world.getMesh(ax, ay, az)) ? 1 : 0;
              const side2 = opaqueAt(world.getMesh(bx, by, bz)) ? 1 : 0;
              const corner = opaqueAt(world.getMesh(cx2, cy2, cz2)) ? 1 : 0;
              ao = side1 && side2 ? 0 : 3 - (side1 + side2 + corner);
              if (ao < 0) ao = 0;
            }
            aoVals[vi] = ao;

            const aoMul = isGlassMat ? 1 : AO_LEVELS[ao] ?? 1;
            const shade = jitter * aoMul;
            bucket.pos.push(wx, wy, wz);
            bucket.nor.push(f.n[0], f.n[1], f.n[2]);

            let u: number;
            let vv: number;
            if (d < 2) {
              u = wz;
              vv = wy;
            } else if (d < 4) {
              u = wx;
              vv = wz;
            } else {
              u = wx;
              vv = wy;
            }
            bucket.uv.push(u * 0.5, vv * 0.5);

            bucket.col.push(base.r * shade, base.g * shade, base.b * shade);
            bucket.rough.push(
              Math.max(0.03, Math.min(1, props.rough + (hash3(x + vi, y, z) - 0.5) * 0.06)),
            );
            bucket.metal.push(props.metal);
          }

          const a0 = aoVals[0] ?? 0;
          const a1 = aoVals[1] ?? 0;
          const a2 = aoVals[2] ?? 0;
          const a3 = aoVals[3] ?? 0;
          if (a0 + a2 < a1 + a3) {
            bucket.idx.push(vbase + 1, vbase + 2, vbase + 3, vbase + 1, vbase + 3, vbase);
          } else {
            bucket.idx.push(vbase, vbase + 1, vbase + 2, vbase, vbase + 2, vbase + 3);
          }
        }
      }
    }
  }

  return { opaque: makeGeometry(opaque), glass: makeGeometry(glass) };
}
