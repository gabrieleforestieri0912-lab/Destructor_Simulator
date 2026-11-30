import * as THREE from 'three';
import { GRID, SPAWN, SY, VS } from '../world/constants';

export interface PlayerWorld {
  solid(x: number, y: number, z: number): boolean;
  get(x: number, y: number, z: number): number;
  materialAt(x: number, z: number, fromY?: number): number;
  surfaceTop(x: number, z: number, fromY?: number): number;
}

export interface PlayerRay {
  origin: THREE.Vector3;
  dir: THREE.Vector3;
}

const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Player {
  readonly camera: THREE.PerspectiveCamera;
  readonly world: PlayerWorld;

  readonly pos: THREE.Vector3;
  readonly vel: THREE.Vector3;
  yaw: number;
  pitch: number;

  height: number;
  radius: number;
  maxHp: number;
  hp: number;
  eye: number;
  speed: number;
  sprintSpeed: number;
  flySpeed: number;
  jumpVel: number;
  gravity: number;

  onGround: boolean;
  wasOnGround: boolean;
  flying: boolean;
  inVehicle: boolean;
  crouch: boolean;
  readonly keys: Set<string>;
  lookSens: number;

  cameraY: number;
  bobTime: number;
  bob: number;
  shake: number;
  landDip: number;
  roll: number;
  fovTarget: number;

  stepDist: number;
  onFootstep: ((material: number) => void) | null;

  constructor(camera: THREE.PerspectiveCamera, world: PlayerWorld) {
    this.camera = camera;
    this.world = world;

    this.pos = new THREE.Vector3(SPAWN.x, SPAWN.y, SPAWN.z);
    this.vel = new THREE.Vector3();
    this.yaw = SPAWN.yaw;
    this.pitch = -0.04;

    this.height = 2.0;
    this.radius = 0.4;
    this.maxHp = 100;
    this.hp = 100;
    this.eye = 1.85;
    this.speed = 4.6;
    this.sprintSpeed = 7.6;
    this.flySpeed = 14;
    this.jumpVel = 6.4;
    this.gravity = 28;

    this.onGround = false;
    this.wasOnGround = false;
    this.flying = false;
    this.inVehicle = false;
    this.crouch = false;
    this.keys = new Set<string>();
    this.lookSens = 0.0022;

    this.cameraY = this.pos.y + this.eye;
    this.bobTime = 0;
    this.bob = 0;
    this.shake = 0;
    this.landDip = 0;
    this.roll = 0;
    this.fovTarget = 74;

    this.stepDist = 0;
    this.onFootstep = null;

    this.camera.rotation.order = 'YXZ';
    this.camera.fov = 74;
    this.camera.updateProjectionMatrix();
  }

  teleport(x: number, y: number, z: number, yaw: number = this.yaw): void {
    this.pos.set(x, y, z);
    this.vel.set(0, 0, 0);
    this.yaw = yaw;
    this.pitch = -0.04;
    this.cameraY = y + this.eye;
    this.onGround = false;
  }

  addShake(amount: number): void {
    this.shake = Math.min(1.6, this.shake + amount);
  }

  takeDamage(amount: number): number {
    this.hp = Math.max(0, this.hp - amount);
    return this.hp;
  }

  heal(amount: number): number {
    this.hp = Math.min(this.maxHp, this.hp + amount);
    return this.hp;
  }

  isDead(): boolean {
    return this.hp <= 0;
  }

  look(dx: number, dy: number): void {
    if (this.inVehicle) {
      this.pitch = clamp(this.pitch - dy * this.lookSens, -1.15, 1.15);
      return;
    }
    this.yaw -= dx * this.lookSens;
    this.pitch -= dy * this.lookSens;
    this.pitch = clamp(this.pitch, -1.5, 1.5);
  }

  toggleFly(): boolean {
    this.flying = !this.flying;
    this.vel.y = 0;
    return this.flying;
  }

  collidesAt(px: number, py: number, pz: number): boolean {
    const r = this.radius;
    const x0 = Math.floor((px - r) / VS);
    const x1 = Math.floor((px + r) / VS);
    const z0 = Math.floor((pz - r) / VS);
    const z1 = Math.floor((pz + r) / VS);
    const y0 = Math.floor(py / VS + 0.001);
    const y1 = Math.floor((py + this.height) / VS - 0.001);
    for (let y = y0; y <= y1; y++) {
      for (let z = z0; z <= z1; z++) {
        for (let x = x0; x <= x1; x++) {
          if (this.world.solid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  update(dt: number, input?: Set<string>): void {
    // input è conservato solo per compatibilità di firma: lo stato dei tasti è this.keys.
    void input;
    if (this.inVehicle) return;

    const k = this.keys;
    const fwd = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0);
    const strafe = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
    const sprint = k.has('ShiftLeft') || k.has('ShiftRight');

    const sinY = Math.sin(this.yaw);
    const cosY = Math.cos(this.yaw);

    // direzione orizzontale (yaw 0 = -Z)
    let dx = -sinY * fwd + cosY * strafe;
    let dz = -cosY * fwd - sinY * strafe;
    const len = Math.hypot(dx, dz);
    if (len > 1e-4) {
      dx /= len;
      dz /= len;
    }

    if (this.flying) {
      const speed = sprint ? this.flySpeed * 1.8 : this.flySpeed;
      const forward = new THREE.Vector3();
      this.camera.getWorldDirection(forward);
      const right = new THREE.Vector3(cosY, 0, -sinY);
      const move = new THREE.Vector3()
        .addScaledVector(forward, fwd)
        .addScaledVector(right, strafe);
      if (k.has('Space')) move.y += 1;
      if (k.has('ShiftLeft') || k.has('ShiftRight')) move.y -= 1;
      if (move.lengthSq() > 0) move.normalize().multiplyScalar(speed);
      this.vel.lerp(move, Math.min(1, dt * 10));
      this.pos.addScaledVector(this.vel, dt);
      this.pos.y = clamp(this.pos.y, 0.2, SY * VS - 0.5);
      this.onGround = false;
      this.updateCamera(dt, true);
      return;
    }

    const targetSpeed = (sprint ? this.sprintSpeed : this.speed) * (this.crouch ? 0.55 : 1);
    const desiredX = dx * targetSpeed;
    const desiredZ = dz * targetSpeed;
    const accel = this.onGround ? 14 : 4.5;
    const t = Math.min(1, accel * dt);
    this.vel.x = lerp(this.vel.x, desiredX, t);
    this.vel.z = lerp(this.vel.z, desiredZ, t);

    if (this.onGround && k.has('Space')) {
      this.vel.y = this.jumpVel;
      this.onGround = false;
      this.landDip = -0.05;
    }

    this.vel.y -= this.gravity * dt;
    if (this.vel.y < -32) this.vel.y = -32;

    const moveX = this.vel.x * dt;
    const moveY = this.vel.y * dt;
    const moveZ = this.vel.z * dt;

    const maxStep = Math.max(Math.abs(moveX), Math.abs(moveY), Math.abs(moveZ));
    const steps = Math.max(1, Math.ceil(maxStep / (VS * 0.45)));
    const sx = moveX / steps;
    const sy = moveY / steps;
    const sz = moveZ / steps;

    const prevVy = this.vel.y;

    for (let i = 0; i < steps; i++) {
      // asse X
      if (sx !== 0) {
        if (!this.collidesAt(this.pos.x + sx, this.pos.y, this.pos.z)) {
          this.pos.x += sx;
        } else if (
          this.onGround &&
          !this.collidesAt(this.pos.x + sx, this.pos.y + VS, this.pos.z) &&
          !this.collidesAt(this.pos.x, this.pos.y + VS, this.pos.z)
        ) {
          this.pos.y += VS;
          this.pos.x += sx;
        } else {
          this.vel.x = 0;
        }
      }

      // asse Z
      if (sz !== 0) {
        if (!this.collidesAt(this.pos.x, this.pos.y, this.pos.z + sz)) {
          this.pos.z += sz;
        } else if (
          this.onGround &&
          !this.collidesAt(this.pos.x, this.pos.y + VS, this.pos.z + sz) &&
          !this.collidesAt(this.pos.x, this.pos.y + VS, this.pos.z)
        ) {
          this.pos.y += VS;
          this.pos.z += sz;
        } else {
          this.vel.z = 0;
        }
      }

      // asse Y
      if (sy !== 0) {
        if (!this.collidesAt(this.pos.x, this.pos.y + sy, this.pos.z)) {
          this.pos.y += sy;
        } else {
          if (sy < 0) {
            if (!this.wasOnGround && prevVy < -5) {
              this.landDip = -Math.min(0.14, -prevVy * 0.016);
              this.addShake(Math.min(0.35, -prevVy * 0.03));
              if (this.onFootstep) this.onFootstep(this.world.materialAt(this.pos.x, this.pos.z));
            }
          }
          this.vel.y = 0;
        }
      }
    }

    // sonda verso il basso: evita il flicker di onGround
    this.onGround = this.collidesAt(this.pos.x, this.pos.y - 0.03, this.pos.z);
    this.wasOnGround = this.onGround;

    // passo / footstep
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    if (this.onGround && hspeed > 0.6) {
      this.stepDist += hspeed * dt;
      if (this.stepDist > 2.1) {
        this.stepDist = 0;
        if (this.onFootstep) {
          this.onFootstep(this.world.materialAt(this.pos.x, this.pos.z, this.pos.y + 0.1));
        }
      }
    }

    if (this.pos.y < -4) {
      this.teleport(SPAWN.x, SPAWN.y + 1, SPAWN.z);
    }

    // muri invisibili ai bordi del mondo
    this.pos.x = Math.max(0.5, Math.min(GRID.sx * VS - 0.5, this.pos.x));
    this.pos.z = Math.max(0.5, Math.min(GRID.sz * VS - 0.5, this.pos.z));

    this.updateCamera(dt, false);
  }

  updateCamera(dt: number, flying: boolean): void {
    const hspeed = Math.hypot(this.vel.x, this.vel.z);
    const moveFactor = clamp(hspeed / this.sprintSpeed, 0, 1);

    if (!flying && this.onGround) {
      this.bobTime += dt * (6 + moveFactor * 8);
      this.bob = lerp(this.bob, moveFactor, Math.min(1, dt * 8));
    } else {
      this.bob = lerp(this.bob, 0, Math.min(1, dt * 6));
    }

    const bobY = Math.sin(this.bobTime * 2) * 0.028 * this.bob;
    const bobX = Math.cos(this.bobTime) * 0.018 * this.bob;
    const targetY = this.pos.y + this.eye + bobY + this.landDip;

    this.cameraY = lerp(this.cameraY, targetY, Math.min(1, dt * 16));
    this.landDip = lerp(this.landDip, 0, Math.min(1, dt * 7));

    this.shake = Math.max(0, this.shake - dt * 2.4);
    const s = this.shake * this.shake;
    const shakeX = (Math.random() - 0.5) * 0.05 * s;
    const shakeY = (Math.random() - 0.5) * 0.05 * s;

    this.camera.position.set(
      this.pos.x + bobX + (Math.random() - 0.5) * 0.02 * s,
      this.cameraY + (Math.random() - 0.5) * 0.02 * s,
      this.pos.z,
    );

    this.roll = lerp(this.roll, -this.vel.x * 0.004, Math.min(1, dt * 6));
    this.camera.rotation.set(this.pitch + shakeX, this.yaw + shakeY, this.roll + bobX * 0.6);

    const fov = this.flying ? 80 : 74 + moveFactor * 4;
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = lerp(this.camera.fov, fov, Math.min(1, dt * 8));
      this.camera.updateProjectionMatrix();
    }
  }

  getRay(): PlayerRay {
    const origin = new THREE.Vector3();
    const dir = new THREE.Vector3();
    this.camera.getWorldPosition(origin);
    this.camera.getWorldDirection(dir);
    return { origin, dir };
  }
}
