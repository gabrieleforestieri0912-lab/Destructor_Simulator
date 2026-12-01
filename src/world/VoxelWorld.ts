import * as THREE from 'three';
import { CHUNK, GY, GRID, SX, SY, SZ, TARGET, VS } from './constants';
import { MAT } from './materials';
import { buildChunkGeometry, buffersToGeometry, type VoxelReader } from './ChunkMesher';
import { extractChunkSlice } from '../engine/chunkSlice';
import { sharedBufferOf } from '../engine/sharedMemory';
import { ChunkWorkerClient } from './chunkWorkerClient';
import type { ChunkKeyJob, ChunkMeshResult, ChunkSliceJob } from './chunkWorkerProtocol';
import { createSurfaceTextures } from './textures';
import { countTargetVoxels } from './targetCount';
import { VoxelDataStore } from '../engine/voxelDataStore';

const CX = Math.ceil(GRID.sx / GRID.chunk);
const CY = Math.ceil(GRID.sy / GRID.chunk);
const CZ = Math.ceil(GRID.sz / GRID.chunk);
const CHUNK_COUNT = CX * CY * CZ;
const PLANE = GRID.sx * GRID.sz;
const MAX_COMPONENT = 32000;

const WORKER_BATCH_CHUNKS = 48;
const WORKER_TIMEOUT_MS = 2000;

const chunkKey = (cx: number, cy: number, cz: number): number => cx + CX * (cz + CZ * cy);

function hash3(x: number, y: number, z: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export interface RemoveOptions {
  readonly kind?: string;
}

export interface DestroyEvent {
  readonly center: THREE.Vector3;
  readonly radius: number;
  readonly removed: number[];
  readonly count: number;
  readonly targetCount: number;
  readonly kind: string;
}

export interface CollapseEvent {
  readonly removed: number[];
  readonly count: number;
}

export type RaycastHit =
  | { readonly hit: false }
  | {
      readonly hit: true;
      readonly x: number;
      readonly y: number;
      readonly z: number;
      readonly nx: number;
      readonly ny: number;
      readonly nz: number;
      readonly dist: number;
      readonly point: THREE.Vector3;
    };

interface ChunkEntry {
  opaque: THREE.Mesh | null;
  glass: THREE.Mesh | null;
}

type MeshType = 'opaque' | 'glass';

export class VoxelWorld implements VoxelReader {
  readonly scene: THREE.Scene;
  readonly dataStore: VoxelDataStore;
  get data(): Uint8Array {
    return this.dataStore.data;
  }
  readonly visit: Uint32Array;
  stamp = 1;

  readonly group: THREE.Group;
  readonly chunks = new Map<number, ChunkEntry>();
  readonly dirty = new Set<number>();
  readonly pendingSupport = new Set<number>();
  supportTimer = 0;

  private workerClient: ChunkWorkerClient | null;
  private workerShared = false;
  private workerBusy = false;
  private workerEpoch = 0;
  private workerStartedAt = 0;
  private readonly pendingWorker = new Set<number>();

  targetTotal = 0;
  destroyedTarget = 0;
  destroyedCount = 0;
  onDestroy: ((event: DestroyEvent) => void) | null = null;
  onCollapse: ((event: CollapseEvent) => void) | null = null;

  private readonly material: THREE.MeshStandardMaterial;
  private readonly glassMaterial: THREE.MeshStandardMaterial;

  constructor(scene: THREE.Scene, renderer: THREE.WebGLRenderer, dataStore?: VoxelDataStore) {
    this.scene = scene;
    this.dataStore = dataStore ?? new VoxelDataStore(undefined, true);
    this.visit = new Uint32Array(GRID.sx * GRID.sy * GRID.sz);

    this.group = new THREE.Group();
    this.group.name = 'voxel-world';
    scene.add(this.group);

    const tex = createSurfaceTextures(renderer);

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.9,
      metalness: 0,
      envMapIntensity: 0.55,
    });
    this.material.onBeforeCompile = (shader: THREE.WebGLProgramParametersWithUniforms): void => {
      shader.vertexShader =
        'attribute float aRough;\nattribute float aMetal;\nvarying float vRough;\nvarying float vMetal;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n  vRough = aRough;\n  vMetal = aMetal;',
        );
      shader.fragmentShader =
        'varying float vRough;\nvarying float vMetal;\n' +
        shader.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            '#include <roughnessmap_fragment>\n  roughnessFactor = vRough;',
          )
          .replace(
            '#include <metalnessmap_fragment>',
            '#include <metalnessmap_fragment>\n  metalnessFactor = vMetal;',
          );
    };
    this.material.customProgramCacheKey = (): string => 'voxel-pbr-v1';

    this.glassMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.3,
      roughness: 0.05,
      metalness: 0,
      depthWrite: false,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    });

    this.workerClient = ChunkWorkerClient.create({
      onResult: (epoch, results) => this.handleWorkerResult(epoch, results),
      onFailure: () => this.disableWorker(),
    });
    const shared = sharedBufferOf(this.data);
    if (this.workerClient !== null && shared !== null) {
      this.workerShared = this.workerClient.share(shared, GRID);
    }
  }

  idx(x: number, y: number, z: number): number {
    return (y * GRID.sz + z) * GRID.sx + x;
  }

  inBounds(x: number, y: number, z: number): boolean {
    return x >= 0 && x < GRID.sx && y >= 0 && y < GRID.sy && z >= 0 && z < GRID.sz;
  }

  get(x: number, y: number, z: number): number {
    if (!this.inBounds(x, y, z)) return MAT.AIR;
    return this.data[this.idx(x, y, z)] ?? 0;
  }

  getMesh(x: number, y: number, z: number): number {
    if (y < 0) return MAT.STONE;
    if (y >= GRID.sy) return MAT.AIR;
    if (x < 0 || x >= GRID.sx || z < 0 || z >= GRID.sz) return MAT.STONE;
    return this.data[this.idx(x, y, z)] ?? 0;
  }

  solid(x: number, y: number, z: number): boolean {
    if (x < 0 || x >= GRID.sx || z < 0 || z >= GRID.sz || y < 0) return true;
    if (y >= GRID.sy) return false;
    return (this.data[this.idx(x, y, z)] ?? 0) !== 0;
  }

  set(x: number, y: number, z: number, material: number): boolean {
    if (!this.inBounds(x, y, z)) return false;
    const i = this.idx(x, y, z);
    if (this.data[i] === material) return false;
    this.data[i] = material;
    this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
    return true;
  }

  isTarget(x: number, y: number, z: number): boolean {
    return y >= GY && x >= TARGET.x0 && x <= TARGET.x1 && z >= TARGET.z0 && z <= TARGET.z1;
  }

  private chunkCoords(key: number): { cx: number; cy: number; cz: number } {
    const cx = key % CX;
    const rest = Math.floor(key / CX);
    const cz = rest % CZ;
    const cy = Math.floor(rest / CZ);
    return { cx, cy, cz };
  }

  rebuildChunk(key: number): void {
    const { cx, cy, cz } = this.chunkCoords(key);
    const { opaque, glass } = buildChunkGeometry(this, cx, cy, cz);
    let entry = this.chunks.get(key);
    if (!entry) {
      entry = { opaque: null, glass: null };
      this.chunks.set(key, entry);
    }
    this.applyMesh(entry, 'opaque', opaque, this.material, true);
    this.applyMesh(entry, 'glass', glass, this.glassMaterial, false);
  }

  private applyChunkBuffers(key: number, result: ChunkMeshResult): void {
    let entry = this.chunks.get(key);
    if (!entry) {
      entry = { opaque: null, glass: null };
      this.chunks.set(key, entry);
    }
    this.applyMesh(entry, 'opaque', buffersToGeometry(result.opaque), this.material, true);
    this.applyMesh(entry, 'glass', buffersToGeometry(result.glass), this.glassMaterial, false);
  }

  private handleWorkerResult(epoch: number, results: readonly ChunkMeshResult[]): void {
    if (epoch !== this.workerEpoch) return;
    this.workerBusy = false;
    this.workerStartedAt = 0;
    for (const result of results) {
      if (!this.pendingWorker.delete(result.key)) continue;
      this.applyChunkBuffers(result.key, result);
    }
  }

  private disableWorker(): void {
    this.workerClient?.terminate();
    this.workerClient = null;
    this.workerShared = false;
    this.workerBusy = false;
    this.workerStartedAt = 0;
    for (const key of this.pendingWorker) this.dirty.add(key);
    this.pendingWorker.clear();
  }

  private dispatchWorkerBatch(): void {
    const client = this.workerClient;
    if (client === null) return;

    const keys: number[] = [];
    for (const key of this.dirty) {
      keys.push(key);
      if (keys.length >= WORKER_BATCH_CHUNKS) break;
    }
    if (keys.length === 0) return;

    const jobs: ChunkSliceJob[] = [];
    const sharedJobs: ChunkKeyJob[] = [];
    for (const key of keys) {
      this.dirty.delete(key);
      this.pendingWorker.add(key);
      const { cx, cy, cz } = this.chunkCoords(key);
      if (this.workerShared) {
        sharedJobs.push({ key, cx, cy, cz });
      } else {
        jobs.push({
          key,
          cx,
          cy,
          cz,
          slice: extractChunkSlice(this.data, GRID, cx, cy, cz),
        });
      }
    }

    this.workerBusy = true;
    this.workerStartedAt = performance.now();
    if (this.workerShared) {
      client.requestShared(this.workerEpoch, sharedJobs);
    } else {
      client.request(this.workerEpoch, jobs);
    }
  }

  private applyMesh(
    entry: ChunkEntry,
    type: MeshType,
    geometry: THREE.BufferGeometry | null,
    material: THREE.Material,
    shadows: boolean,
  ): void {
    const current = entry[type];
    if (!geometry) {
      if (current) {
        this.group.remove(current);
        current.geometry.dispose();
        entry[type] = null;
      }
      return;
    }
    if (current) {
      current.geometry.dispose();
      current.geometry = geometry;
      return;
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadows;
    mesh.receiveShadow = shadows;
    mesh.renderOrder = type === 'glass' ? 2 : 0;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    this.group.add(mesh);
    entry[type] = mesh;
  }

  rebuildAll(): void {
    this.workerEpoch++;
    this.workerBusy = false;
    this.workerStartedAt = 0;
    this.pendingWorker.clear();
    for (let key = 0; key < CHUNK_COUNT; key++) this.rebuildChunk(key);
    this.dirty.clear();
  }

  setRenderRadius(px: number, pz: number, radiusChunks: number): void {
    const pcx = Math.floor(px / (CHUNK * VS));
    const pcz = Math.floor(pz / (CHUNK * VS));
    for (const [key, entry] of this.chunks) {
      const cx = key % CX;
      const rest = Math.floor(key / CX);
      const cz = rest % CZ;
      const d = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
      const visible = d <= radiusChunks;
      for (const type of ['opaque', 'glass'] as const) {
        const mesh = entry[type];
        if (mesh) mesh.visible = visible;
      }
    }
  }

  clear(): void {
    for (const entry of this.chunks.values()) {
      for (const type of ['opaque', 'glass'] as const) {
        const mesh = entry[type];
        if (mesh) {
          this.group.remove(mesh);
          mesh.geometry.dispose();
        }
      }
    }
    this.chunks.clear();
    this.data.fill(0);
    this.dirty.clear();
    this.pendingSupport.clear();
    this.pendingWorker.clear();
    this.workerEpoch++;
    this.workerBusy = false;
    this.workerStartedAt = 0;
    this.visit.fill(0);
    this.stamp = 1;
    this.targetTotal = 0;
    this.destroyedTarget = 0;
    this.destroyedCount = 0;
    this.supportTimer = 0;
  }

  private removeAt(x: number, y: number, z: number, removed: number[]): number {
    if (y <= 0) return 0;
    if (!this.inBounds(x, y, z)) return 0;
    const i = this.idx(x, y, z);
    const material = this.data[i] ?? 0;
    if (material === MAT.AIR) return 0;

    this.data[i] = 0;
    this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
    removed.push(x, y, z, material);
    this.destroyedCount++;
    if (this.isTarget(x, y, z)) this.destroyedTarget++;

    const seeds = this.pendingSupport;
    const neighbors: number[] = [];
    if (x > 0) neighbors.push(i - 1);
    if (x < GRID.sx - 1) neighbors.push(i + 1);
    if (z > 0) neighbors.push(i - GRID.sx);
    if (z < GRID.sz - 1) neighbors.push(i + GRID.sx);
    if (y > 0) neighbors.push(i - PLANE);
    if (y < GRID.sy - 1) neighbors.push(i + PLANE);
    for (const n of neighbors) if (this.data[n]) seeds.add(n);
    return 1;
  }

  destroySphere(center: THREE.Vector3, radius: number, opts: RemoveOptions = {}): {
    count: number;
    targetCount: number;
    removed: number[];
  } {
    const vx = center.x / VS;
    const vy = center.y / VS;
    const vz = center.z / VS;
    const r = radius / VS;
    const x0 = Math.max(1, Math.floor(vx - r));
    const x1 = Math.min(GRID.sx - 1, Math.ceil(vx + r));
    const y0 = Math.max(1, Math.floor(vy - r));
    const y1 = Math.min(GRID.sy - 1, Math.ceil(vy + r));
    const z0 = Math.max(0, Math.floor(vz - r));
    const z1 = Math.min(GRID.sz - 1, Math.ceil(vz + r));

    const removed: number[] = [];
    const before = this.destroyedTarget;
    let count = 0;

    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - vy;
      for (let z = z0; z <= z1; z++) {
        const dz = z + 0.5 - vz;
        for (let x = x0; x <= x1; x++) {
          if (!this.data[this.idx(x, y, z)]) continue;
          const dx = x + 0.5 - vx;
          const d2 = dx * dx + dy * dy + dz * dz;
          const edge = r * (1 + (hash3(x, y, z) - 0.5) * 0.32);
          if (d2 > edge * edge) continue;
          count += this.removeAt(x, y, z, removed);
        }
      }
    }

    const targetCount = this.destroyedTarget - before;
    if (count > 0 && this.onDestroy) {
      this.onDestroy({
        center: center.clone(),
        radius,
        removed,
        count,
        targetCount,
        kind: opts.kind ?? 'hit',
      });
    }
    return { count, targetCount, removed };
  }

  destroyBox(min: THREE.Vector3, max: THREE.Vector3, opts: RemoveOptions = {}): {
    count: number;
    targetCount: number;
    removed: number[];
  } {
    const x0 = Math.max(1, Math.floor(min.x / VS));
    const y0 = Math.max(1, Math.floor(min.y / VS));
    const z0 = Math.max(0, Math.floor(min.z / VS));
    const x1 = Math.min(GRID.sx - 1, Math.ceil(max.x / VS));
    const y1 = Math.min(GRID.sy - 1, Math.ceil(max.y / VS));
    const z1 = Math.min(GRID.sz - 1, Math.ceil(max.z / VS));

    const removed: number[] = [];
    const before = this.destroyedTarget;
    let count = 0;
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!this.data[this.idx(x, y, z)]) continue;
          count += this.removeAt(x, y, z, removed);
        }
      }
    }
    const targetCount = this.destroyedTarget - before;
    if (count > 0 && this.onDestroy) {
      this.onDestroy({
        center: new THREE.Vector3(
          (min.x + max.x) * 0.5,
          (min.y + max.y) * 0.5,
          (min.z + max.z) * 0.5,
        ),
        radius: Math.max(max.x - min.x, max.y - min.y, max.z - min.z) * 0.5,
        removed,
        count,
        targetCount,
        kind: opts.kind ?? 'plow',
      });
    }
    return { count, targetCount, removed };
  }

  findFloatingVoxels(): number[] {
    this.stamp++;
    if (this.stamp >= 0xfffffffe) {
      this.visit.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;
    const floating: number[] = [];

    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] === 0 || this.visit[i] === stamp) continue;
      const comp: number[] = [];
      let supported = false;
      const stack = [i];
      let head = 0;
      while (head < stack.length) {
        const idx = stack[head++];
        if (idx === undefined) break;
        if (this.visit[idx] === stamp) continue;
        this.visit[idx] = stamp;
        comp.push(idx);
        const y = Math.floor(idx / PLANE);
        if (y === 0) supported = true;
        if (comp.length > MAX_COMPONENT) {
          supported = true;
          break;
        }
        const r = idx - y * PLANE;
        const z = Math.floor(r / GRID.sx);
        const x = r - z * GRID.sx;
        if (x > 0) {
          const n = idx - 1;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (x < GRID.sx - 1) {
          const n = idx + 1;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (z > 0) {
          const n = idx - GRID.sx;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (z < GRID.sz - 1) {
          const n = idx + GRID.sx;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (y > 0) {
          const n = idx - PLANE;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (y < GRID.sy - 1) {
          const n = idx + PLANE;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
      }
      if (!supported) {
        for (const v of comp) floating.push(v);
        if (floating.length > 5000) break;
      }
    }
    return floating;
  }

  processSupport(): void {
    if (this.pendingSupport.size === 0) return;
    const seeds = Array.from(this.pendingSupport);
    this.pendingSupport.clear();

    this.stamp++;
    if (this.stamp >= 0xfffffffe) {
      this.visit.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;
    const unsupported: number[][] = [];

    for (const start of seeds) {
      if (this.data[start] === 0 || this.visit[start] === stamp) continue;

      const comp: number[] = [];
      let supported = false;
      const stack = [start];
      let head = 0;

      while (head < stack.length) {
        const i = stack[head++];
        if (i === undefined) break;
        if (this.visit[i] === stamp) continue;
        this.visit[i] = stamp;
        comp.push(i);

        const y = Math.floor(i / PLANE);
        if (y === 0) supported = true;
        if (comp.length > MAX_COMPONENT) {
          supported = true;
          break;
        }

        const r = i - y * PLANE;
        const z = Math.floor(r / GRID.sx);
        const x = r - z * GRID.sx;

        const neighbors: number[] = [];
        if (x > 0) neighbors.push(i - 1);
        if (x < GRID.sx - 1) neighbors.push(i + 1);
        if (z > 0) neighbors.push(i - GRID.sx);
        if (z < GRID.sz - 1) neighbors.push(i + GRID.sx);
        if (y > 0) neighbors.push(i - PLANE);
        if (y < GRID.sy - 1) neighbors.push(i + PLANE);
        for (const n of neighbors) if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
      }

      if (!supported) unsupported.push(comp);
    }

    for (const comp of unsupported) this.collapse(comp);
  }

  private collapse(comp: number[]): void {
    const removed: number[] = [];
    const seedSet = new Set<number>();

    for (const i of comp) {
      const material = this.data[i] ?? 0;
      if (!material) continue;

      const y = Math.floor(i / PLANE);
      const r = i - y * PLANE;
      const z = Math.floor(r / GRID.sx);
      const x = r - z * GRID.sx;

      this.data[i] = 0;
      this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
      removed.push(x, y, z, material);
      this.destroyedCount++;
      if (this.isTarget(x, y, z)) this.destroyedTarget++;

      const neighbors: number[] = [];
      if (x > 0) neighbors.push(i - 1);
      if (x < GRID.sx - 1) neighbors.push(i + 1);
      if (z > 0) neighbors.push(i - GRID.sx);
      if (z < GRID.sz - 1) neighbors.push(i + GRID.sx);
      if (y > 0) neighbors.push(i - PLANE);
      if (y < GRID.sy - 1) neighbors.push(i + PLANE);
      for (const n of neighbors) if (this.data[n]) seedSet.add(n);
    }

    for (const i of seedSet) this.pendingSupport.add(i);

    if (removed.length && this.onCollapse) {
      this.onCollapse({ removed, count: removed.length / 4 });
    }
  }

  update(dt: number): void {
    this.supportTimer += dt;
    if (this.pendingSupport.size > 0 && this.supportTimer >= 0.12) {
      this.supportTimer = 0;
      this.processSupport();
    }

    if (this.workerBusy && performance.now() - this.workerStartedAt > WORKER_TIMEOUT_MS) {
      this.disableWorker();
    }

    if (this.dirty.size > 0) {
      if (this.workerClient !== null) {
        if (!this.workerBusy) this.dispatchWorkerBatch();
      } else {
        const t0 = performance.now();
        let rebuilt = 0;
        while (this.dirty.size > 0) {
          const key = this.dirty.values().next().value;
          if (key === undefined) break;
          this.dirty.delete(key);
          this.rebuildChunk(key);
          rebuilt++;
          if (rebuilt >= 2 && performance.now() - t0 > 5) break;
          if (rebuilt > 40) break;
        }
      }
    }
  }

  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist = 8): RaycastHit {
    const maxT = maxDist / VS;
    const ox = origin.x / VS;
    const oy = origin.y / VS;
    const oz = origin.z / VS;

    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);

    if (!this.inBounds(x, y, z)) return { hit: false };

    if ((this.data[this.idx(x, y, z)] ?? 0) !== 0) {
      return {
        hit: true,
        x,
        y,
        z,
        nx: 0,
        ny: 1,
        nz: 0,
        dist: 0,
        point: new THREE.Vector3(origin.x, origin.y, origin.z),
      };
    }

    const dx = dir.x;
    const dy = dir.y;
    const dz = dir.z;
    const stepX = dx > 0 ? 1 : -1;
    const stepY = dy > 0 ? 1 : -1;
    const stepZ = dz > 0 ? 1 : -1;
    const tDeltaX = dx !== 0 ? Math.abs(1 / dx) : Infinity;
    const tDeltaY = dy !== 0 ? Math.abs(1 / dy) : Infinity;
    const tDeltaZ = dz !== 0 ? Math.abs(1 / dz) : Infinity;
    let tMaxX = dx !== 0 ? (stepX > 0 ? x + 1 - ox : ox - x) / Math.abs(dx) : Infinity;
    let tMaxY = dy !== 0 ? (stepY > 0 ? y + 1 - oy : oy - y) / Math.abs(dy) : Infinity;
    let tMaxZ = dz !== 0 ? (stepZ > 0 ? z + 1 - oz : oz - z) / Math.abs(dz) : Infinity;

    let t: number;
    let nx: number;
    let ny: number;
    let nz: number;

    for (let i = 0; i < 2048; i++) {
      if (tMaxX < tMaxY && tMaxX < tMaxZ) {
        x += stepX;
        t = tMaxX;
        tMaxX += tDeltaX;
        nx = -stepX;
        ny = 0;
        nz = 0;
      } else if (tMaxY < tMaxZ) {
        y += stepY;
        t = tMaxY;
        tMaxY += tDeltaY;
        nx = 0;
        ny = -stepY;
        nz = 0;
      } else {
        z += stepZ;
        t = tMaxZ;
        tMaxZ += tDeltaZ;
        nx = 0;
        ny = 0;
        nz = -stepZ;
      }

      if (t > maxT) break;
      if (x < 0 || x >= GRID.sx || y < 0 || y >= GRID.sy || z < 0 || z >= GRID.sz) break;

      if ((this.data[this.idx(x, y, z)] ?? 0) !== 0) {
        return {
          hit: true,
          x,
          y,
          z,
          nx,
          ny,
          nz,
          dist: t * VS,
          point: new THREE.Vector3(
            origin.x + dx * t * VS,
            origin.y + dy * t * VS,
            origin.z + dz * t * VS,
          ),
        };
      }
    }

    return { hit: false };
  }

  surfaceTop(x: number, z: number, fromY = SY * VS): number {
    const vx = Math.floor(x / VS);
    const vz = Math.floor(z / VS);
    if (vx < 0 || vx >= SX || vz < 0 || vz >= SZ) return 0;
    let y = Math.min(SY - 1, Math.floor(fromY / VS));
    for (; y >= 0; y--) {
      if ((this.data[this.idx(vx, y, vz)] ?? 0) !== 0) return (y + 1) * VS;
    }
    return 0;
  }

  materialAt(x: number, z: number, fromY = SY * VS): number {
    const vx = Math.floor(x / VS);
    const vz = Math.floor(z / VS);
    if (vx < 0 || vx >= SX || vz < 0 || vz >= SZ) return MAT.STONE;
    let y = Math.min(SY - 1, Math.floor(fromY / VS));
    for (; y >= 0; y--) {
      const m = this.data[this.idx(vx, y, vz)] ?? 0;
      if (m !== 0) return m;
    }
    return MAT.STONE;
  }

  countTargets(): number {
    const total = countTargetVoxels(this.data, TARGET, GRID, GY);
    this.targetTotal = total;
    this.destroyedTarget = 0;
    this.destroyedCount = 0;
    return total;
  }

  get percent(): number {
    if (this.targetTotal <= 0) return 0;
    return Math.min(100, (this.destroyedTarget / this.targetTotal) * 100);
  }
}
