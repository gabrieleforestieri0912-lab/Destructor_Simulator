import * as THREE from 'three';
import { VS, MAX_DEBRIS } from '../world/constants';
import { MAT_PROPS } from '../world/materials';

const GRAVITY = 22;

export interface SpawnVoxelOptions {
  readonly center?: THREE.Vector3 | null;
  readonly kind?: 'collapse' | 'explosion' | 'hit' | 'plow';
  readonly power?: number;
}

export interface DebrisWorld {
  surfaceTop(x: number, z: number, fromY?: number): number;
}

interface VoxelGroup {
  n: number;
  x: number;
  y: number;
  z: number;
  mat: number;
}

export class DebrisSystem {
  readonly world: DebrisWorld;
  readonly scene: THREE.Scene;
  readonly mesh: THREE.InstancedMesh;
  readonly colors: THREE.Color[];

  private readonly cap: number;
  private cursor = 0;

  private readonly pos: Float32Array;
  private readonly vel: Float32Array;
  private readonly quat: Float32Array;
  private readonly ang: Float32Array;
  private readonly size: Float32Array;
  private readonly life: Float32Array;
  private readonly state: Uint8Array; // 0 libero, 1 attivo, 2 fermo, 3 dissolvenza

  private readonly tmpColor: THREE.Color;
  private readonly dummy: THREE.Object3D;
  private readonly tmpQ: THREE.Quaternion;
  private readonly tmpQ2: THREE.Quaternion;
  private readonly tmpE: THREE.Euler;
  private readonly tmpV: THREE.Vector3;

  private changed = false;

  constructor(scene: THREE.Scene, world: DebrisWorld) {
    this.world = world;
    this.cap = MAX_DEBRIS;

    this.pos = new Float32Array(this.cap * 3);
    this.vel = new Float32Array(this.cap * 3);
    this.quat = new Float32Array(this.cap * 4);
    this.ang = new Float32Array(this.cap * 3);
    this.size = new Float32Array(this.cap);
    this.life = new Float32Array(this.cap);
    this.state = new Uint8Array(this.cap);

    this.colors = MAT_PROPS.map((p) => (p ? new THREE.Color(p.color) : new THREE.Color(0xffffff)));
    this.tmpColor = new THREE.Color();
    this.dummy = new THREE.Object3D();
    this.tmpQ = new THREE.Quaternion();
    this.tmpQ2 = new THREE.Quaternion();
    this.tmpE = new THREE.Euler();
    this.tmpV = new THREE.Vector3();

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.05,
    });

    this.mesh = new THREE.InstancedMesh(geo, material, this.cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.count = this.cap;

    for (let i = 0; i < this.cap; i++) {
      this.mesh.setColorAt(i, this.tmpColor.setHex(0xffffff));
      this.dummy.position.set(0, -100, 0);
      this.dummy.scale.setScalar(0.0001);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.markColorsDirty();

    scene.add(this.mesh);
    this.scene = scene;
    this.changed = false;
  }

  private markColorsDirty(): void {
    const instanceColor = this.mesh.instanceColor;
    if (instanceColor) instanceColor.needsUpdate = true;
  }

  _slot(): number {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    return i;
  }

  _write(i: number, scale: number = this.size[i] ?? 0): void {
    const i3 = i * 3;
    const i4 = i * 4;
    this.dummy.position.set(this.pos[i3] ?? 0, this.pos[i3 + 1] ?? 0, this.pos[i3 + 2] ?? 0);
    this.dummy.quaternion.set(
      this.quat[i4] ?? 0,
      this.quat[i4 + 1] ?? 0,
      this.quat[i4 + 2] ?? 0,
      this.quat[i4 + 3] ?? 0,
    );
    this.dummy.scale.setScalar(Math.max(0.0001, scale));
    this.dummy.updateMatrix();
    this.mesh.setMatrixAt(i, this.dummy.matrix);
    this.changed = true;
  }

  _spawnOne(x: number, y: number, z: number, mat: number, size: number, vx: number, vy: number, vz: number): void {
    const i = this._slot();
    const i3 = i * 3;
    const i4 = i * 4;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.size[i] = size;
    this.life[i] = 26;
    this.state[i] = 1;

    const axis = this.tmpV.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize();
    this.tmpQ.setFromAxisAngle(axis, Math.random() * Math.PI * 2);
    this.quat[i4] = this.tmpQ.x;
    this.quat[i4 + 1] = this.tmpQ.y;
    this.quat[i4 + 2] = this.tmpQ.z;
    this.quat[i4 + 3] = this.tmpQ.w;

    this.ang[i3] = (Math.random() - 0.5) * 10;
    this.ang[i3 + 1] = (Math.random() - 0.5) * 10;
    this.ang[i3 + 2] = (Math.random() - 0.5) * 10;

    const fallback = this.tmpColor.setHex(0x999999);
    this.mesh.setColorAt(i, this.colors[mat] ?? fallback);
    this.markColorsDirty();
    this._write(i);
  }

  /**
   * flat = [x, y, z, materiale, ...] in coordinate voxel.
   * opts: { center?: Vector3 | null, kind?: 'collapse'|'explosion'|'hit'|'plow', power?: number }
   */
  spawnVoxels(flat: readonly number[], opts: SpawnVoxelOptions = {}): void {
    const count = flat.length / 4;
    if (count === 0) return;

    const center = opts.center ?? null;
    const power = opts.power ?? 1;
    const kind = opts.kind ?? 'collapse';

    if (count <= 420) {
      for (let k = 0; k < flat.length; k += 4) {
        const vx = flat[k] ?? 0;
        const vy = flat[k + 1] ?? 0;
        const vz = flat[k + 2] ?? 0;
        const mat = flat[k + 3] ?? -1;

        const x = (vx + 0.5) * VS;
        const y = (vy + 0.5) * VS;
        const z = (vz + 0.5) * VS;

        let dx = (Math.random() - 0.5) * 2.4;
        let dy = Math.random() * 1.6;
        let dz = (Math.random() - 0.5) * 2.4;

        if (center) {
          const ox = x - center.x;
          const oy = y - center.y;
          const oz = z - center.z;
          const len = Math.hypot(ox, oy, oz) || 1;
          const f = (kind === 'explosion' ? 5.5 : 1.2) * power;
          dx += (ox / len) * f;
          dy += (oy / len) * f + 1.2;
          dz += (oz / len) * f;
        }

        const size = VS * (0.82 + Math.random() * 0.3);
        this._spawnOne(x, y, z, mat, size, dx, dy, dz);
      }
    } else {
      // Raggruppa i voxel in blocchi 4^3 per limitare le istanze.
      const groups = new Map<number, VoxelGroup>();
      for (let k = 0; k < flat.length; k += 4) {
        const vx = flat[k] ?? 0;
        const vy = flat[k + 1] ?? 0;
        const vz = flat[k + 2] ?? 0;
        const mat = flat[k + 3] ?? -1;
        const key = (vx >> 2) + 32 * ((vz >> 2) + 32 * (vy >> 2));
        let g = groups.get(key);
        if (!g) {
          g = { n: 0, x: 0, y: 0, z: 0, mat };
          groups.set(key, g);
        }
        g.n++;
        g.x += vx;
        g.y += vy;
        g.z += vz;
      }

      const maxGroups = 430;
      const step = Math.max(1, Math.ceil(groups.size / maxGroups));
      let idx = 0;
      for (const g of groups.values()) {
        if (idx++ % step !== 0) continue;
        const x = (g.x / g.n + 0.5) * VS;
        const y = (g.y / g.n + 0.5) * VS;
        const z = (g.z / g.n + 0.5) * VS;

        let dx = (Math.random() - 0.5) * 1.2;
        let dy = Math.random() * 0.8;
        let dz = (Math.random() - 0.5) * 1.2;

        if (center) {
          const ox = x - center.x;
          const oy = y - center.y;
          const oz = z - center.z;
          const len = Math.hypot(ox, oy, oz) || 1;
          const f = (kind === 'explosion' ? 3.2 : 0.7) * power;
          dx += (ox / len) * f;
          dy += (oy / len) * f + 0.8;
          dz += (oz / len) * f;
        }

        this._spawnOne(x, y, z, g.mat, VS * 4 * (0.72 + Math.random() * 0.3), dx, dy, dz);
      }
    }
  }

  spawnBurst(pos: THREE.Vector3, count: number, mat: number, power = 1): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = (1 + Math.random() * 3) * power;
      this._spawnOne(
        pos.x + (Math.random() - 0.5) * 0.3,
        pos.y + (Math.random() - 0.5) * 0.3,
        pos.z + (Math.random() - 0.5) * 0.3,
        mat,
        VS * (0.7 + Math.random() * 0.6),
        Math.cos(a) * s,
        1 + Math.random() * 3 * power,
        Math.sin(a) * s,
      );
    }
  }

  update(dt: number): void {
    let updated = false;
    for (let i = 0; i < this.cap; i++) {
      const st = this.state[i] ?? 0;
      if (st === 0) continue;

      if (st === 2) {
        // i detriti fermi restano a terra: niente dissolvenza, solo riciclo per cap
        continue;
      }

      if (st === 3) {
        const remaining = (this.life[i] ?? 0) - dt;
        this.life[i] = remaining;
        this._write(i, (this.size[i] ?? 0) * Math.max(0, remaining / 2));
        if (remaining <= 0) {
          this.state[i] = 0;
          this._write(i, 0.0001);
        }
        updated = true;
        continue;
      }

      // attivo
      const remaining = (this.life[i] ?? 0) - dt;
      this.life[i] = remaining;
      const i3 = i * 3;
      const i4 = i * 4;

      const vy = (this.vel[i3 + 1] ?? 0) - GRAVITY * dt;
      this.vel[i3 + 1] = vy;
      this.pos[i3] = (this.pos[i3] ?? 0) + (this.vel[i3] ?? 0) * dt;
      this.pos[i3 + 1] = (this.pos[i3 + 1] ?? 0) + vy * dt;
      this.pos[i3 + 2] = (this.pos[i3 + 2] ?? 0) + (this.vel[i3 + 2] ?? 0) * dt;

      this.tmpE.set((this.ang[i3] ?? 0) * dt, (this.ang[i3 + 1] ?? 0) * dt, (this.ang[i3 + 2] ?? 0) * dt);
      this.tmpQ2.setFromEuler(this.tmpE);
      this.tmpQ.set(this.quat[i4] ?? 0, this.quat[i4 + 1] ?? 0, this.quat[i4 + 2] ?? 0, this.quat[i4 + 3] ?? 0);
      this.tmpQ.multiply(this.tmpQ2).normalize();
      this.quat[i4] = this.tmpQ.x;
      this.quat[i4 + 1] = this.tmpQ.y;
      this.quat[i4 + 2] = this.tmpQ.z;
      this.quat[i4 + 3] = this.tmpQ.w;

      const half = (this.size[i] ?? 0) * 0.5;
      const ground = this.world.surfaceTop(
        this.pos[i3] ?? 0,
        this.pos[i3 + 2] ?? 0,
        (this.pos[i3 + 1] ?? 0) + 0.8,
      );

      if ((this.pos[i3 + 1] ?? 0) - half < ground) {
        this.pos[i3 + 1] = ground + half;
        if ((this.vel[i3 + 1] ?? 0) < 0) this.vel[i3 + 1] = vy * -0.26;
        this.vel[i3] = (this.vel[i3] ?? 0) * 0.7;
        this.vel[i3 + 2] = (this.vel[i3 + 2] ?? 0) * 0.7;
        this.ang[i3] = (this.ang[i3] ?? 0) * 0.55;
        this.ang[i3 + 1] = (this.ang[i3 + 1] ?? 0) * 0.55;
        this.ang[i3 + 2] = (this.ang[i3 + 2] ?? 0) * 0.55;

        if (
          Math.abs(this.vel[i3] ?? 0) < 0.45 &&
          Math.abs(this.vel[i3 + 1] ?? 0) < 0.6 &&
          Math.abs(this.vel[i3 + 2] ?? 0) < 0.45
        ) {
          this.state[i] = 2;
          this.life[i] = 18 + Math.random() * 6;
          this.vel[i3] = 0;
          this.vel[i3 + 1] = 0;
          this.vel[i3 + 2] = 0;
        }
      }

      if ((this.pos[i3 + 1] ?? 0) < -5 || remaining <= 0) {
        this.state[i] = 0;
        this._write(i, 0.0001);
        updated = true;
        continue;
      }

      this._write(i);
      updated = true;
    }

    if (updated || this.changed) {
      this.mesh.instanceMatrix.needsUpdate = true;
      this.changed = false;
    }
  }

  clear(): void {
    for (let i = 0; i < this.cap; i++) {
      this.state[i] = 0;
      this.life[i] = 0;
      this._write(i, 0.0001);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }
}
