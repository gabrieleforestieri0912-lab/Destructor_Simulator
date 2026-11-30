import * as THREE from 'three';
import { CHUNK, SX, SY, SZ, VS, GY, TARGET } from './constants.js';
import { MAT } from './materials.js';
import { buildChunkGeometry } from './ChunkMesher.js';
import { createSurfaceTextures } from './textures.js';

const CX = SX / CHUNK;
const CY = SY / CHUNK;
const CZ = SZ / CHUNK;
const CHUNK_COUNT = CX * CY * CZ;
const PLANE = SX * SZ;
const MAX_COMPONENT = 32000;

const chunkKey = (cx, cy, cz) => cx + CX * (cz + CZ * cy);

function hash3(x, y, z) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

export class VoxelWorld {
  constructor(scene, renderer) {
    this.scene = scene;
    this.data = new Uint8Array(SX * SY * SZ);
    this.visit = new Uint32Array(SX * SY * SZ);
    this.stamp = 1;

    this.group = new THREE.Group();
    this.group.name = 'voxel-world';
    scene.add(this.group);

    this.chunks = new Map();
    this.dirty = new Set();
    this.pendingSupport = new Set();
    this.supportTimer = 0;

    this.targetTotal = 0;
    this.destroyedTarget = 0;
    this.destroyedCount = 0;
    this.onDestroy = null;
    this.onCollapse = null;

    const tex = createSurfaceTextures(renderer);

    this.material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      map: tex.map,
      normalMap: tex.normalMap,
      normalScale: new THREE.Vector2(0.55, 0.55),
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.55,
    });
    this.material.onBeforeCompile = (shader) => {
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
    this.material.customProgramCacheKey = () => 'voxel-pbr-v1';

    this.glassMaterial = new THREE.MeshStandardMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.3,
      roughness: 0.05,
      metalness: 0.0,
      depthWrite: false,
      envMapIntensity: 1.3,
      side: THREE.DoubleSide,
    });
  }

  // ---------------------------------------------------------------- voxel

  idx(x, y, z) {
    return (y * SZ + z) * SX + x;
  }

  inBounds(x, y, z) {
    return x >= 0 && x < SX && y >= 0 && y < SY && z >= 0 && z < SZ;
  }

  get(x, y, z) {
    if (!this.inBounds(x, y, z)) return MAT.AIR;
    return this.data[this.idx(x, y, z)];
  }

  // Usato dal mesher: fuori dal mondo lateralmente è roccia (così non
  // vediamo le facce esterne del terreno), sopra è aria.
  getMesh(x, y, z) {
    if (y < 0) return MAT.STONE;
    if (y >= SY) return MAT.AIR;
    if (x < 0 || x >= SX || z < 0 || z >= SZ) return MAT.STONE;
    return this.data[this.idx(x, y, z)];
  }

  solid(x, y, z) {
    if (x < 0 || x >= SX || z < 0 || z >= SZ || y < 0) return true;
    if (y >= SY) return false;
    return this.data[this.idx(x, y, z)] !== 0;
  }

  set(x, y, z, m) {
    if (!this.inBounds(x, y, z)) return false;
    const i = this.idx(x, y, z);
    if (this.data[i] === m) return false;
    this.data[i] = m;
    this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
    return true;
  }

  isTarget(x, y, z) {
    return (
      y >= GY &&
      x >= TARGET.x0 &&
      x <= TARGET.x1 &&
      z >= TARGET.z0 &&
      z <= TARGET.z1
    );
  }

  // --------------------------------------------------------------- chunks

  rebuildChunk(key) {
    const cx = key % CX;
    const rest = Math.floor(key / CX);
    const cz = rest % CZ;
    const cy = Math.floor(rest / CZ);

    const { opaque, glass } = buildChunkGeometry(this, cx, cy, cz);
    let entry = this.chunks.get(key);
    if (!entry) {
      entry = { opaque: null, glass: null };
      this.chunks.set(key, entry);
    }
    this.applyMesh(entry, 'opaque', opaque, this.material, true);
    this.applyMesh(entry, 'glass', glass, this.glassMaterial, false);
  }

  applyMesh(entry, type, geometry, material, shadows) {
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

  rebuildAll() {
    for (let key = 0; key < CHUNK_COUNT; key++) {
      this.rebuildChunk(key);
    }
    this.dirty.clear();
  }

  setRenderRadius(px, pz, radiusChunks) {
    const pcx = Math.floor(px / (CHUNK * 1.0));
    const pcz = Math.floor(pz / (CHUNK * 1.0));
    const CX = Math.ceil(128 / CHUNK);
    const CZ = Math.ceil(128 / CHUNK);
    for (const [key, entry] of this.chunks) {
      const cx = key % CX;
      const rest = Math.floor(key / CX);
      const cz = rest % CZ;
      const d = Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz));
      const visible = d <= radiusChunks;
      for (const type of ['opaque', 'glass']) {
        const m = entry[type];
        if (m) m.visible = visible;
      }
    }
  }

  clear() {
    for (const entry of this.chunks.values()) {
      for (const type of ['opaque', 'glass']) {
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
    this.visit.fill(0);
    this.stamp = 1;
    this.targetTotal = 0;
    this.destroyedTarget = 0;
    this.destroyedCount = 0;
    this.supportTimer = 0;
  }

  // ------------------------------------------------------------ distruzione

  _removeAt(x, y, z, removed) {
    if (y <= 0) return 0; // bedrock indistruttibile
    if (!this.inBounds(x, y, z)) return 0;
    const i = this.idx(x, y, z);
    const m = this.data[i];
    if (m === MAT.AIR) return 0;

    this.data[i] = 0;
    this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
    removed.push(x, y, z, m);
    this.destroyedCount++;
    if (this.isTarget(x, y, z)) this.destroyedTarget++;

    const seeds = this.pendingSupport;
    if (x > 0) {
      const n = i - 1;
      if (this.data[n]) seeds.add(n);
    }
    if (x < SX - 1) {
      const n = i + 1;
      if (this.data[n]) seeds.add(n);
    }
    if (z > 0) {
      const n = i - SX;
      if (this.data[n]) seeds.add(n);
    }
    if (z < SZ - 1) {
      const n = i + SX;
      if (this.data[n]) seeds.add(n);
    }
    if (y > 0) {
      const n = i - PLANE;
      if (this.data[n]) seeds.add(n);
    }
    if (y < SY - 1) {
      const n = i + PLANE;
      if (this.data[n]) seeds.add(n);
    }
    return 1;
  }

  destroySphere(center, radius, opts = {}) {
    const vx = center.x / VS;
    const vy = center.y / VS;
    const vz = center.z / VS;
    const R = radius / VS;
    const R2 = R * R;
    const x0 = Math.max(1, Math.floor(vx - R));
    const x1 = Math.min(SX - 1, Math.ceil(vx + R));
    const y0 = Math.max(1, Math.floor(vy - R));
    const y1 = Math.min(SY - 1, Math.ceil(vy + R));
    const z0 = Math.max(0, Math.floor(vz - R));
    const z1 = Math.min(SZ - 1, Math.ceil(vz + R));

    const removed = [];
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
          const edge = R * (1 + (hash3(x, y, z) - 0.5) * 0.32);
          if (d2 > edge * edge) continue;
          count += this._removeAt(x, y, z, removed);
        }
      }
    }

    const targetCount = this.destroyedTarget - before;
    if (count > 0 && this.onDestroy) {
      this.onDestroy({
        center: center.clone ? center.clone() : { ...center },
        radius,
        removed,
        count,
        targetCount,
        kind: opts.kind || 'hit',
      });
    }
    return { count, targetCount, removed };
  }

  destroyBox(min, max, opts = {}) {
    const x0 = Math.max(1, Math.floor(min.x / VS));
    const y0 = Math.max(1, Math.floor(min.y / VS));
    const z0 = Math.max(0, Math.floor(min.z / VS));
    const x1 = Math.min(SX - 1, Math.ceil(max.x / VS));
    const y1 = Math.min(SY - 1, Math.ceil(max.y / VS));
    const z1 = Math.min(SZ - 1, Math.ceil(max.z / VS));

    const removed = [];
    const before = this.destroyedTarget;
    let count = 0;
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (!this.data[this.idx(x, y, z)]) continue;
          count += this._removeAt(x, y, z, removed);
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
        kind: opts.kind || 'plow',
      });
    }
    return { count, targetCount, removed };
  }

  // ------------------------------------------------------- supporti / crolli

  /** Restituisce gli indici voxel (flat) dei componenti non collegati a terra. */
  findFloatingVoxels() {
    this.stamp++;
    if (this.stamp >= 0xfffffffe) {
      this.visit.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;
    const floating = [];

    for (let i = 0; i < this.data.length; i++) {
      if (this.data[i] === 0 || this.visit[i] === stamp) continue;
      const comp = [];
      let supported = false;
      const stack = [i];
      let head = 0;
      while (head < stack.length) {
        const idx = stack[head++];
        if (this.visit[idx] === stamp) continue;
        this.visit[idx] = stamp;
        comp.push(idx);
        const y = Math.floor(idx / PLANE);
        if (y === 0) supported = true;
        if (comp.length > 2000) { supported = true; break; }
        const r = idx - y * PLANE;
        const z = Math.floor(r / SX);
        const x = r - z * SX;
        if (x > 0) { const n = idx - 1; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
        if (x < SX - 1) { const n = idx + 1; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
        if (z > 0) { const n = idx - SX; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
        if (z < SZ - 1) { const n = idx + SX; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
        if (y > 0) { const n = idx - PLANE; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
        if (y < SY - 1) { const n = idx + PLANE; if (this.data[n] && this.visit[n] !== stamp) stack.push(n); }
      }
      if (!supported) {
        for (const v of comp) floating.push(v);
        if (floating.length > 5000) break;
      }
    }
    return floating;
  }

  processSupport() {
    if (this.pendingSupport.size === 0) return;
    const seeds = Array.from(this.pendingSupport);
    this.pendingSupport.clear();

    this.stamp++;
    if (this.stamp >= 0xfffffffe) {
      this.visit.fill(0);
      this.stamp = 1;
    }
    const stamp = this.stamp;
    const unsupported = [];

    for (let s = 0; s < seeds.length; s++) {
      const start = seeds[s];
      if (this.data[start] === 0 || this.visit[start] === stamp) continue;

      const comp = [];
      let supported = false;
      const stack = [start];
      let head = 0;

      while (head < stack.length) {
        const i = stack[head++];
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
        const z = Math.floor(r / SX);
        const x = r - z * SX;

        if (x > 0) {
          const n = i - 1;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (x < SX - 1) {
          const n = i + 1;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (z > 0) {
          const n = i - SX;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (z < SZ - 1) {
          const n = i + SX;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (y > 0) {
          const n = i - PLANE;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
        if (y < SY - 1) {
          const n = i + PLANE;
          if (this.data[n] && this.visit[n] !== stamp) stack.push(n);
        }
      }

      if (!supported) unsupported.push(comp);
    }

    if (unsupported.length) {
      for (const comp of unsupported) this.collapse(comp);
    }
  }

  collapse(comp) {
    const removed = [];
    const seedSet = new Set();

    for (let k = 0; k < comp.length; k++) {
      const i = comp[k];
      const m = this.data[i];
      if (!m) continue;

      const y = Math.floor(i / PLANE);
      const r = i - y * PLANE;
      const z = Math.floor(r / SX);
      const x = r - z * SX;

      this.data[i] = 0;
      this.dirty.add(chunkKey(x >> 4, y >> 4, z >> 4));
      removed.push(x, y, z, m);
      this.destroyedCount++;
      if (this.isTarget(x, y, z)) this.destroyedTarget++;

      if (x > 0) { const n = i - 1; if (this.data[n]) seedSet.add(n); }
      if (x < SX - 1) { const n = i + 1; if (this.data[n]) seedSet.add(n); }
      if (z > 0) { const n = i - SX; if (this.data[n]) seedSet.add(n); }
      if (z < SZ - 1) { const n = i + SX; if (this.data[n]) seedSet.add(n); }
      if (y > 0) { const n = i - PLANE; if (this.data[n]) seedSet.add(n); }
      if (y < SY - 1) { const n = i + PLANE; if (this.data[n]) seedSet.add(n); }
    }

    for (const i of seedSet) this.pendingSupport.add(i);

    if (removed.length && this.onCollapse) {
      this.onCollapse({ removed, count: removed.length / 4 });
    }
  }

  // ------------------------------------------------------------------ query

  update(dt) {
    this.supportTimer += dt;
    if (this.pendingSupport.size > 0 && this.supportTimer >= 0.12) {
      this.supportTimer = 0;
      this.processSupport();
    }

    if (this.dirty.size > 0) {
      const t0 = performance.now();
      let rebuilt = 0;
      while (this.dirty.size > 0) {
        const key = this.dirty.values().next().value;
        this.dirty.delete(key);
        this.rebuildChunk(key);
        rebuilt++;
        if (rebuilt >= 2 && performance.now() - t0 > 5) break;
        if (rebuilt > 40) break;
      }
    }
  }

  raycast(origin, dir, maxDist = 8) {
    const maxT = maxDist / VS;
    const ox = origin.x / VS;
    const oy = origin.y / VS;
    const oz = origin.z / VS;

    let x = Math.floor(ox);
    let y = Math.floor(oy);
    let z = Math.floor(oz);

    if (!this.inBounds(x, y, z)) return { hit: false };

    if (this.data[this.idx(x, y, z)] !== 0) {
      return {
        hit: true,
        x, y, z,
        nx: 0, ny: 1, nz: 0,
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

    let t = 0;
    let nx = 0;
    let ny = 0;
    let nz = 0;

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
      if (x < 0 || x >= SX || y < 0 || y >= SY || z < 0 || z >= SZ) break;

      if (this.data[this.idx(x, y, z)] !== 0) {
        return {
          hit: true,
          x, y, z,
          nx, ny, nz,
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

  surfaceTop(x, z, fromY = SY * VS) {
    const vx = Math.floor(x / VS);
    const vz = Math.floor(z / VS);
    if (vx < 0 || vx >= SX || vz < 0 || vz >= SZ) return 0;
    let y = Math.min(SY - 1, Math.floor(fromY / VS));
    for (; y >= 0; y--) {
      if (this.data[this.idx(vx, y, vz)] !== 0) return (y + 1) * VS;
    }
    return 0;
  }

  materialAt(x, z, fromY = SY * VS) {
    const vx = Math.floor(x / VS);
    const vz = Math.floor(z / VS);
    if (vx < 0 || vx >= SX || vz < 0 || vz >= SZ) return MAT.STONE;
    let y = Math.min(SY - 1, Math.floor(fromY / VS));
    for (; y >= 0; y--) {
      const m = this.data[this.idx(vx, y, vz)];
      if (m !== 0) return m;
    }
    return MAT.STONE;
  }

  countTargets() {
    let total = 0;
    for (let y = GY; y < SY; y++) {
      for (let z = TARGET.z0; z <= TARGET.z1; z++) {
        for (let x = TARGET.x0; x <= TARGET.x1; x++) {
          if (this.data[this.idx(x, y, z)] !== 0) total++;
        }
      }
    }
    this.targetTotal = total;
    this.destroyedTarget = 0;
    this.destroyedCount = 0;
    return total;
  }

  get percent() {
    if (this.targetTotal <= 0) return 0;
    return Math.min(100, (this.destroyedTarget / this.targetTotal) * 100);
  }
}
