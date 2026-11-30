import * as THREE from 'three';
import { VS } from '../world/constants.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function makeMat(color, rough, metal) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

export class Bulldozer {
  constructor(scene, world, player, camera, game) {
    this.scene = scene;
    this.world = world;
    this.player = player;
    this.camera = camera;
    this.game = game;

    this.active = false;
    this.speed = 0;
    this.maxSpeed = 6.2;
    this.reverseSpeed = 3.2;
    this.yaw = -1.35;
    this.pos = new THREE.Vector3(11.2, 2.5, 25.2);
    this.vy = 0;
    this.bladeTimer = 0;
    this.engineTime = 0;
    this.tmp = new THREE.Vector3();
    this.tmp2 = new THREE.Vector3();

    this.group = new THREE.Group();
    this.group.name = 'bulldozer';
    scene.add(this.group);
    this.build();
    this.updateTransform(0, true);
  }

  build() {
    const yellow = makeMat(0xd9a51b, 0.55, 0.35);
    const dark = makeMat(0x24272b, 0.8, 0.4);
    const metal = makeMat(0x8d949b, 0.35, 0.9);
    const glass = new THREE.MeshStandardMaterial({
      color: 0x9fd0e6,
      roughness: 0.05,
      metalness: 0.0,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });

    const add = (w, h, d, mat, x, y, z, rx = 0, ry = 0, rz = 0) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
      return m;
    };

    // cingoli
    add(0.62, 0.95, 3.9, dark, -1.18, 0.5, 0);
    add(0.62, 0.95, 3.9, dark, 1.18, 0.5, 0);
    add(0.7, 0.18, 3.4, metal, -1.18, 0.15, 0);
    add(0.7, 0.18, 3.4, metal, 1.18, 0.15, 0);

    // corpo
    add(2.3, 1.05, 3.0, yellow, 0, 1.25, 0.15);
    add(2.0, 0.35, 2.4, yellow, 0, 1.85, 0.35);
    add(0.12, 0.9, 2.6, dark, -1.14, 1.3, 0.15);
    add(0.12, 0.9, 2.6, dark, 1.14, 1.3, 0.15);

    // cabina
    add(1.45, 1.05, 1.35, yellow, 0, 2.1, 0.75);
    add(1.2, 0.7, 0.05, glass, 0, 2.2, 0.06);
    add(0.05, 0.7, 1.0, glass, -0.7, 2.2, 0.75);
    add(0.05, 0.7, 1.0, glass, 0.7, 2.2, 0.75);
    add(1.2, 0.05, 0.9, yellow, 0, 2.65, 0.75);

    // tubo di scarico
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.7, 8), metal);
    pipe.position.set(-0.8, 2.15, 0.5);
    pipe.castShadow = true;
    this.group.add(pipe);

    // bracci lama
    add(0.16, 0.16, 1.7, metal, -1.2, 0.95, -1.15, 0, 0.28, 0);
    add(0.16, 0.16, 1.7, metal, 1.2, 0.95, -1.15, 0, -0.28, 0);

    // lama
    add(3.4, 1.15, 0.22, yellow, 0, 0.95, -2.05, -0.16, 0, 0);
    add(3.4, 0.12, 0.3, metal, 0, 0.38, -2.0);
    add(0.2, 1.2, 0.25, dark, -1.72, 0.95, -2.05, -0.16, 0, 0);
    add(0.2, 1.2, 0.25, dark, 1.72, 0.95, -2.05, -0.16, 0, 0);

    // fari
    add(0.28, 0.16, 0.06, new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe0a0, emissiveIntensity: 1.4 }), -0.7, 1.5, -1.37);
    add(0.28, 0.16, 0.06, new THREE.MeshStandardMaterial({ color: 0xfff2c0, emissive: 0xffe0a0, emissiveIntensity: 1.4 }), 0.7, 1.5, -1.37);

    // gancio posteriore
    add(0.12, 0.3, 0.5, metal, 0, 0.95, 1.7);
  }

  isNear(p) {
    return p.distanceTo(this.pos) < 5.0;
  }

  enter() {
    if (this.active) return false;
    if (this.game.tools) this.game.tools.stopFiring();
    this.active = true;
    this.player.flying = false;
    this.player.inVehicle = true;
    this.player.vel.set(0, 0, 0);
    this.player.yaw = this.yaw;
    this.player.pitch = -0.05;
    if (this.game.audio) this.game.audio.engineStart();
    if (this.game.hud) {
      this.game.hud.setVehicle(true);
      this.game.hud.toast('BULLDOZER — W/S guida, A/D sterzo, E per scendere', 2600);
      this.game.hud.setActiveSlot(7);
    }
    return true;
  }

  exit() {
    if (!this.active) return;
    this.active = false;
    this.player.inVehicle = false;
    this.player.vel.set(0, 0, 0);
    this.player.flying = false;
    if (this.game.audio) this.game.audio.engineStop();
    if (this.game.hud) {
      this.game.hud.setVehicle(false);
      this.game.hud.setActiveSlot(this.game.tools.active);
    }

    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    const offsets = [
      right.clone().multiplyScalar(2.7),
      right.clone().multiplyScalar(-2.7),
      new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(-3.2),
      new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).multiplyScalar(3.2),
    ];

    let exited = false;
    for (const off of offsets) {
      const x = this.pos.x + off.x;
      const z = this.pos.z + off.z;
      const y = this.world.surfaceTop(x, z, this.pos.y + 1.2);
      if (!this.player.collidesAt(x, y + 0.02, z)) {
        this.player.teleport(x, y + 0.02, z, this.yaw);
        exited = true;
        break;
      }
    }

    if (!exited) {
      this.player.teleport(this.pos.x, this.pos.y + 1, this.pos.z, this.yaw);
    }

    // ripristina la camera per la modalità a piedi
    this.player.pitch = -0.04;
    this.player.camera.rotation.order = 'YXZ';
    this.player.updateCamera(0.016, false);
  }

  updateTransform(dt, snap = false) {
    const ground = this.world.surfaceTop(this.pos.x, this.pos.z, this.pos.y + 1.2);
    const targetY = ground;
    if (snap) this.pos.y = targetY;
    else this.pos.y = lerp(this.pos.y, targetY, Math.min(1, dt * 8));

    this.group.position.copy(this.pos);
    this.group.rotation.y = this.yaw;
    this.group.updateMatrixWorld(true);
  }

  update(dt, keys) {
    if (!this.active) return;

    const throttle = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
    const steer = (keys.has('KeyA') ? 1 : 0) - (keys.has('KeyD') ? 1 : 0);

    if (throttle > 0) {
      this.speed = Math.min(this.maxSpeed, this.speed + 5.5 * dt);
    } else if (throttle < 0) {
      this.speed = Math.max(-this.reverseSpeed, this.speed - 6.5 * dt);
    } else {
      const f = 3.4 * dt;
      if (Math.abs(this.speed) <= f) this.speed = 0;
      else this.speed -= Math.sign(this.speed) * f;
    }

    if (Math.abs(this.speed) > 0.05) {
      const dir = Math.sign(this.speed);
      const steerRate = 1.15 * Math.min(1, Math.abs(this.speed) / 2.2) * dir;
      this.yaw += steer * steerRate * dt;
    }
    this.player.yaw = this.yaw;

    const forward = new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    this.pos.x += forward.x * this.speed * dt;
    this.pos.z += forward.z * this.speed * dt;

    this.pos.x = clamp(this.pos.x, 2, 30);
    this.pos.z = clamp(this.pos.z, 2, 30);

    this.updateTransform(dt);

    // lama che demolisce
    this.bladeTimer -= dt;
    if (this.bladeTimer <= 0 && Math.abs(this.speed) > 0.45) {
      this.bladeTimer = 0.085;
      const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      const base = this.pos
        .clone()
        .addScaledVector(forward, 2.3)
        .add(new THREE.Vector3(0, 0.95, 0));
      for (const off of [-1.05, 0, 1.05]) {
        const p = base.clone().addScaledVector(right, off);
        this.world.destroySphere(p, 0.95, { kind: 'plow' });
      }
      this.player.addShake(0.04);
      if (this.game.fx) {
        this.game.fx.dust(base, 4, {
          color: 0xb7ab95,
          spread: 1.6,
          speed: 1.6,
          up: 1.2,
          size: 0.4,
          life: 1.0,
          alpha: 0.35,
        });
      }
    }

    // camera nella cabina
    const cab = new THREE.Vector3(0, 2.95, 0.15);
    this.group.localToWorld(cab);
    const vib = Math.abs(this.speed) > 0.2 ? 0.006 : 0.0015;
    this.camera.position.set(
      cab.x + (Math.random() - 0.5) * vib,
      cab.y + (Math.random() - 0.5) * vib,
      cab.z,
    );
    this.camera.rotation.set(
      this.player.pitch + (Math.random() - 0.5) * vib,
      this.yaw,
      0,
    );

    if (this.game.audio) this.game.audio.setEngine(Math.min(1, Math.abs(this.speed) / this.maxSpeed));
    if (this.game.hud) this.game.hud.setVehicleSpeed(Math.abs(this.speed) * 3.6);
  }

  reset() {
    this.active = false;
    this.player.inVehicle = false;
    this.speed = 0;
    this.yaw = -1.35;
    this.pos.set(11.2, 2.5, 25.2);
    this.updateTransform(0, true);
    if (this.game.audio) this.game.audio.engineStop();
    if (this.game.hud) {
      this.game.hud.setVehicle(false);
      this.game.hud.setVehicleSpeed(0);
    }
  }
}
