import * as THREE from 'three';
import { MAT, MAT_PROPS } from '../world/materials.js';
import { VS } from '../world/constants.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

export const TOOL_INFO = [
  { name: 'Mazza', key: '1', hint: 'Colpo pesante ravvicinato' },
  { name: 'Trapano', key: '2', hint: 'Tieni premuto per scavare' },
  { name: 'Granata', key: '3', hint: 'Lancia una carica a tempo' },
  { name: 'Dinamite', key: '4', hint: 'Carica a miccia corta, resa elevata' },
  { name: 'C4', key: '5', hint: 'LMB pianta · RMB detona' },
  { name: 'RPG', key: '6', hint: 'Razzo a impatto, lunga gittata' },
  { name: 'Laser', key: '7', hint: 'Taglio continuo a distanza' },
];

function mat(color, rough = 0.6, metal = 0.3) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: rough,
    metalness: metal,
    depthTest: false,
    depthWrite: false,
  });
}

function boxMesh(w, h, d, material) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 999;
  return m;
}

function cylMesh(r, h, material, segments = 12) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, segments), material);
  m.castShadow = false;
  m.receiveShadow = false;
  m.renderOrder = 999;
  return m;
}

export class ToolSystem {
  constructor({ game, camera, player, world, scene, hud }) {
    this.game = game;
    this.camera = camera;
    this.player = player;
    this.world = world;
    this.scene = scene;
    this.hud = hud;

    this.active = 0;
    this.cooldown = 0;
    this.anim = 0;
    this.pendingHit = -1;
    this.firing = false;
    this.grenades = [];
    this.c4Charges = [];
    this.beam = null;

    this.swayX = 0;
    this.swayY = 0;
    this.swayTargetX = 0;
    this.swayTargetY = 0;
    this.time = 0;

    this.metal = mat(0x8b9299, 0.35, 0.9);
    this.dark = mat(0x25282c, 0.6, 0.5);
    this.gunmetal = mat(0x3c434c, 0.45, 0.8);
    this.wood = mat(0x8a5a2e, 0.85, 0.0);
    this.orange = mat(0xe07818, 0.5, 0.2);
    this.glow = new THREE.MeshBasicMaterial({
      color: 0xff4a1a,
      transparent: true,
      opacity: 0.9,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    this.root = new THREE.Group();
    this.root.name = 'viewmodel';
    camera.add(this.root);

    this.models = [];
    this.buildModels();

    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.02, 0.02, 1, 6, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xff3a12,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    this.beam.visible = false;
    this.beam.frustumCulled = false;
    scene.add(this.beam);

    this.setTool(0, true);
  }

  buildModels() {
    // ------------------------------------------------------------ mazza
    const hammer = new THREE.Group();
    const shaft = new THREE.Group();
    shaft.rotation.z = 0.16;
    const handle = boxMesh(0.05, 0.56, 0.05, this.wood);
    handle.position.y = -0.04;
    const grip = boxMesh(0.07, 0.17, 0.07, this.orange);
    grip.position.y = -0.24;
    const head = boxMesh(0.3, 0.12, 0.12, this.metal);
    head.position.y = 0.25;
    shaft.add(handle, grip, head);
    hammer.add(shaft);
    hammer.position.set(0.32, -0.42, -0.85);
    hammer.rotation.set(0.1, -0.12, -0.25);
    hammer.scale.setScalar(0.9);

    // ---------------------------------------------------------- trapano
    const drill = new THREE.Group();
    const body = boxMesh(0.13, 0.15, 0.34, this.orange);
    body.position.set(0, 0.02, -0.05);
    const dgrip = boxMesh(0.08, 0.2, 0.1, this.dark);
    dgrip.position.set(0, -0.12, 0.08);
    dgrip.rotation.x = 0.25;
    const chuck = cylMesh(0.035, 0.1, this.metal);
    chuck.rotation.x = Math.PI / 2;
    chuck.position.set(0, 0.02, -0.26);
    const bit = cylMesh(0.012, 0.3, this.metal, 8);
    bit.rotation.x = Math.PI / 2;
    bit.position.set(0, 0.02, -0.45);
    drill.add(body, dgrip, chuck, bit);
    drill.position.set(0.3, -0.28, -0.75);
    drill.rotation.set(0.05, 0.1, 0);
    drill.scale.setScalar(0.9);

    // ------------------------------------------------------------ rpg
    const rpg = new THREE.Group();
    const tube = cylMesh(0.065, 0.78, this.dark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, 0.03, -0.05);
    const tube2 = cylMesh(0.075, 0.18, this.orange);
    tube2.rotation.x = Math.PI / 2;
    tube2.position.set(0, 0.03, -0.36);
    const rgrip = boxMesh(0.07, 0.2, 0.09, this.dark);
    rgrip.position.set(0, -0.12, 0.06);
    rgrip.rotation.x = 0.2;
    const sight = boxMesh(0.03, 0.1, 0.06, this.metal);
    sight.position.set(0, 0.13, -0.12);
    const warhead = cylMesh(0.085, 0.2, this.orange);
    warhead.rotation.x = Math.PI / 2;
    warhead.position.set(0, 0.03, -0.5);
    rpg.add(tube, tube2, rgrip, sight, warhead);
    rpg.position.set(0.3, -0.3, -0.72);
    rpg.rotation.set(0.02, 0.08, 0);
    rpg.scale.setScalar(0.6);

    // --------------------------------------------------------- dinamite
    const dynamite = new THREE.Group();
    for (let i = 0; i < 3; i++) {
      const stick = boxMesh(0.075, 0.075, 0.3, this.red || (this.red = mat(0xb23a30, 0.55, 0.15)));
      stick.position.set((i - 1) * 0.08, i === 1 ? 0.03 : 0, 0);
      dynamite.add(stick);
    }
    const strap = boxMesh(0.26, 0.19, 0.06, this.dark);
    dynamite.add(strap);
    const dFuse = cylMesh(0.01, 0.16, this.bone || (this.bone = mat(0xdcd8c9, 0.85, 0.0)), 6);
    dFuse.position.set(0, 0.16, 0.1);
    dFuse.rotation.x = -0.5;
    const dSpark = new THREE.Mesh(new THREE.SphereGeometry(0.024, 8, 6), this.glow);
    dSpark.position.set(0, 0.23, 0.15);
    dSpark.renderOrder = 1000;
    dynamite.add(dFuse, dSpark);
    dynamite.position.set(0.3, -0.3, -0.7);
    dynamite.rotation.set(0.35, -0.5, 0.1);
    dynamite.scale.setScalar(0.95);

    // -------------------------------------------------------------- c4
    const c4 = new THREE.Group();
    const cBlock = boxMesh(0.26, 0.1, 0.17, this.bone || (this.bone = mat(0xdcd8c9, 0.85, 0.0)));
    const cStripe = boxMesh(0.27, 0.04, 0.18, this.orange);
    cStripe.position.y = 0.035;
    const cDet = boxMesh(0.07, 0.05, 0.05, this.gunmetal);
    cDet.position.set(0.09, 0.07, 0);
    const cAnt = cylMesh(0.007, 0.18, this.metal, 6);
    cAnt.position.set(0.09, 0.17, 0);
    const cLed = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), this.glow);
    cLed.position.set(0.05, 0.075, 0.05);
    cLed.renderOrder = 1000;
    c4.add(cBlock, cStripe, cDet, cAnt, cLed);
    c4.position.set(0.3, -0.32, -0.7);
    c4.rotation.set(0.3, -0.4, 0.08);
    c4.scale.setScalar(0.95);

    // ------------------------------------------------------------- rpg
    const rpg2 = new THREE.Group();
    const rtube = cylMesh(0.065, 0.78, this.dark);
    rtube.rotation.x = Math.PI / 2;
    rtube.position.set(0, 0.03, -0.05);
    const rtube2 = cylMesh(0.075, 0.18, this.orange);
    rtube2.rotation.x = Math.PI / 2;
    rtube2.position.set(0, 0.03, -0.36);
    const rgrip2 = boxMesh(0.07, 0.2, 0.09, this.dark);
    rgrip2.position.set(0, -0.12, 0.06);
    rgrip2.rotation.x = 0.2;
    const rsight = boxMesh(0.03, 0.1, 0.06, this.metal);
    rsight.position.set(0, 0.13, -0.12);
    const rwarhead = cylMesh(0.085, 0.2, this.orange);
    rwarhead.rotation.x = Math.PI / 2;
    rwarhead.position.set(0, 0.03, -0.5);
    rpg2.add(rtube, rtube2, rgrip2, rsight, rwarhead);
    rpg2.position.set(0.3, -0.3, -0.72);
    rpg2.rotation.set(0.02, 0.08, 0);
    rpg2.scale.setScalar(0.6);

    // ----------------------------------------------------------- laser
    const laser = new THREE.Group();
    const lbody = boxMesh(0.12, 0.14, 0.38, this.gunmetal);
    lbody.position.set(0, 0.02, -0.05);
    const ltop = boxMesh(0.08, 0.05, 0.2, this.orange);
    ltop.position.set(0, 0.11, -0.05);
    const lgrip = boxMesh(0.08, 0.19, 0.1, this.dark);
    lgrip.position.set(0, -0.12, 0.06);
    lgrip.rotation.x = 0.22;
    const emitter = cylMesh(0.035, 0.12, this.metal);
    emitter.rotation.x = Math.PI / 2;
    emitter.position.set(0, 0.02, -0.3);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), this.glow);
    core.position.set(0, 0.02, -0.36);
    core.renderOrder = 1000;
    laser.add(lbody, ltop, lgrip, emitter, core);
    laser.position.set(0.3, -0.3, -0.72);
    laser.rotation.set(0.03, 0.08, 0);
    laser.scale.setScalar(0.8);

    this.models = [hammer, drill, rpg, dynamite, c4, rpg2, laser];
    for (const m of this.models) {
      m.visible = false;
      this.root.add(m);
    }
  }

  setTool(index, silent = false) {
    if (index < 0 || index > 6) return;
    this.stopFiring();
    this.active = index;
    this.models.forEach((m, i) => {
      m.visible = i === index;
    });
    this.anim = 0;
    this.pendingHit = -1;
    if (this.beam) this.beam.visible = false;
    if (!silent && this.hud) {
      this.hud.setTool(index, TOOL_INFO[index].name);
      this.hud.toast(TOOL_INFO[index].name.toUpperCase() + ' — ' + TOOL_INFO[index].hint, 1500);
    }
  }

  onLook(dx, dy) {
    this.swayTargetX = clamp(-dx * 0.00055, -0.045, 0.045);
    this.swayTargetY = clamp(dy * 0.00055, -0.045, 0.045);
  }

  useDown() {
    if (this.player.inVehicle) return;
    if (this.active === 0) {
      if (this.cooldown > 0) return;
      this.cooldown = 0.42;
      this.anim = 1;
      this.pendingHit = 0.09;
      this.game.audio.swing();
      if (this.hud) this.hud.pulseCrosshair();
    } else if (this.active === 1) {
      this.firing = true;
      this.game.audio.drillStart();
    } else if (this.active === 2) {
      if (this.cooldown > 0) return;
      this.cooldown = 0.95;
      this.anim = 1;
      this.throwGrenade();
      this.game.audio.launch();
    } else if (this.active === 3) {
      if (this.cooldown > 0) return;
      this.cooldown = 1.05;
      this.anim = 1;
      this.throwDynamite();
      this.game.audio.launch();
    } else if (this.active === 4) {
      if (this.cooldown > 0) return;
      this.cooldown = 0.5;
      this.anim = 1;
      this.plantC4();
      this.game.audio.ui();
      if (this.hud) this.hud.pulseCrosshair();
    } else if (this.active === 5) {
      if (this.cooldown > 0) return;
      this.cooldown = 1.5;
      this.anim = 1;
      this.fireRocket();
      this.game.audio.launch();
      if (this.hud) this.hud.pulseCrosshair();
    } else if (this.active === 6) {
      this.firing = true;
      this.game.audio.laserStart();
    }
  }

  useUp() {
    this.stopFiring();
  }

  stopFiring() {
    if (!this.firing) return;
    this.firing = false;
    this.game.audio.drillStop();
    this.game.audio.laserStop();
    if (this.beam) this.beam.visible = false;
  }

  throwGrenade() {
    const { origin, dir } = this.player.getRay();
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 12, 10),
      new THREE.MeshStandardMaterial({
        color: 0x30352b,
        roughness: 0.5,
        metalness: 0.6,
        emissive: 0x220000,
        emissiveIntensity: 1,
      }),
    );
    mesh.castShadow = true;
    mesh.position.copy(origin).addScaledVector(dir, 0.55);
    mesh.position.y -= 0.08;
    this.scene.add(mesh);

    const vel = dir.clone().multiplyScalar(16);
    vel.y += 2.4;
    vel.addScaledVector(this.player.vel, 0.4);

    this.grenades.push({
      mesh,
      vel,
      fuse: 2.3,
      bounces: 0,
    });

    if (this.grenades.length > 9) {
      const old = this.grenades.shift();
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
  }

  throwDynamite() {
    const { origin, dir } = this.player.getRay();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.06, 0.26, 10),
      new THREE.MeshStandardMaterial({
        color: 0xb23a30,
        roughness: 0.6,
        metalness: 0.15,
        emissive: 0x330000,
        emissiveIntensity: 1,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    mesh.position.copy(origin).addScaledVector(dir, 0.55);
    mesh.position.y -= 0.08;
    this.scene.add(mesh);

    const vel = dir.clone().multiplyScalar(14);
    vel.y += 2.0;
    vel.addScaledVector(this.player.vel, 0.4);

    this.grenades.push({
      mesh,
      vel,
      fuse: 1.6,
      bounces: 0,
      isDynamite: true,
    });

    if (this.grenades.length > 9) {
      const old = this.grenades.shift();
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
  }

  plantC4() {
    const { origin, dir } = this.player.getRay();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.22, 0.1, 0.16),
      new THREE.MeshStandardMaterial({
        color: 0xdcd8c9,
        roughness: 0.85,
        metalness: 0.05,
        emissive: 0x224422,
        emissiveIntensity: 1,
      }),
    );
    mesh.castShadow = true;
    mesh.position.copy(origin).addScaledVector(dir, 0.55);
    mesh.position.y -= 0.08;
    this.scene.add(mesh);

    const vel = dir.clone().multiplyScalar(12);
    vel.y += 1.2;
    vel.addScaledVector(this.player.vel, 0.4);

    const charge = { mesh, vel, stuck: false, fuse: Infinity };
    this.grenades.push(charge); // track in grenades array for update
    this.c4Charges.push(charge);

    // max 4 cariche
    while (this.c4Charges.length > 4) {
      const old = this.c4Charges.shift();
      const idx = this.grenades.indexOf(old);
      if (idx >= 0) this.grenades.splice(idx, 1);
      this.scene.remove(old.mesh);
      old.mesh.geometry.dispose();
      old.mesh.material.dispose();
    }
  }

  /** Detonazione remota del C4: LMB tasto destro o chiamata esterna. */
  fireRocket() {
    const { origin, dir } = this.player.getRay();
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 0.4, 10),
      new THREE.MeshStandardMaterial({
        color: 0x4a4f45,
        roughness: 0.7,
        metalness: 0.4,
        emissive: 0x222222,
        emissiveIntensity: 1,
      }),
    );
    mesh.rotation.x = Math.PI / 2;
    mesh.castShadow = true;
    const muzzle = origin.clone().addScaledVector(dir, 0.6);
    muzzle.y -= 0.05;
    mesh.position.copy(muzzle);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
    this.scene.add(mesh);

    const vel = dir.clone().multiplyScalar(40);
    vel.addScaledVector(this.player.vel, 0.3);

    const rocket = {
      mesh,
      vel,
      fuse: 6,
      isRocket: true,
      thrust: 0.35,
      trail: 0,
    };
    this.grenades.push(rocket);
  }

  detonateC4() {
    if (this.c4Charges.length === 0) return;
    const list = this.c4Charges.slice();
    // il suono/onda arriva a 343 m/s: le cariche lontane scattano con ritardo
    const origin = list[0].mesh.position.clone();
    for (const c of list) {
      const d = c.mesh.position.distanceTo(origin);
      const delay = (d / 343) * 1000;
      setTimeout(() => {
        if (this.grenades.includes(c)) {
          const idx = this.grenades.indexOf(c);
          if (idx >= 0) this.grenades.splice(idx, 1);
          const ci = this.c4Charges.indexOf(c);
          if (ci >= 0) this.c4Charges.splice(ci, 1);
          const pos = c.mesh.position.clone();
          this.scene.remove(c.mesh);
          c.mesh.geometry.dispose();
          c.mesh.material.dispose();
          this.game.explode(pos, 2.5, 'c4');
        }
      }, delay);
    }
  }

  useRight() {
    if (this.player.inVehicle) return;
    if (this.active !== 4) return;
    this.detonateC4();
  }

  chainGrenades(pos, radius) {
    for (const g of this.grenades) {
      if (g.fuse > 0.12 && g.mesh.position.distanceTo(pos) < radius) {
        g.fuse = 0.08 + Math.random() * 0.1;
      }
    }
  }

  updateGrenades(dt) {
    for (let i = this.grenades.length - 1; i >= 0; i--) {
      const g = this.grenades[i];
      g.fuse -= dt;
      if (g.stuck) {
        // C4 piantato: nessun moto, miccia infinita
        // LED lampeggiante per indicare "armato"
        if (g.mesh.material && g.mesh.material.emissive) {
          g.mesh.material.emissiveIntensity = 1 + Math.sin(this.time * 6) * 0.5;
        }
        continue;
      }

      if (g.isRocket) {
        if (g.thrust > 0) {
          const t = Math.min(dt, g.thrust);
          const d = g.vel.clone().normalize();
          g.vel.addScaledVector(d, 14 * t);
          g.thrust -= t;
        }
        const rsp = g.vel.length();
        g.vel.y -= 9.81 * dt;
        if (rsp > 1e-3) g.vel.addScaledVector(g.vel, -0.004 * rsp * dt);
        const rnext = g.mesh.position.clone().addScaledVector(g.vel, dt);

        const rvx = Math.floor(rnext.x / VS);
        const rvy = Math.floor(rnext.y / VS);
        const rvz = Math.floor(rnext.z / VS);
        if (this.world.solid(rvx, rvy, rvz) || g.fuse <= 0) {
          const pos = g.mesh.position.clone();
          this.scene.remove(g.mesh);
          g.mesh.geometry.dispose();
          g.mesh.material.dispose();
          const idx = this.grenades.indexOf(g);
          if (idx >= 0) this.grenades.splice(idx, 1);
          this.game.explode(pos, 2.5, 'rocket');
          continue;
        }
        g.mesh.position.copy(rnext);
        if (g.vel.lengthSq() > 1e-4) {
          g.mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), g.vel.clone().normalize());
        }
        g.trail -= dt;
        if (g.trail <= 0) {
          g.trail = 0.04;
          if (this.game.fx) this.game.fx.smoke(g.mesh.position, 1, {});
        }
        continue;
      }

      // gravità reale + trascinamento aerodinamico
      const speed = g.vel.length();
      g.vel.y -= 9.81 * dt;
      if (speed > 1e-3) g.vel.addScaledVector(g.vel, -0.018 * speed * dt);
      const next = g.mesh.position.clone().addScaledVector(g.vel, dt);

      const vx = Math.floor(next.x / VS);
      const vy = Math.floor(next.y / VS);
      const vz = Math.floor(next.z / VS);
      if (this.world.solid(vx, vy, vz)) {
        if (g.stuck === false && g.fuse === Infinity) {
          // C4: aderisce alla superficie al primo contatto
          g.stuck = true;
          g.vel.set(0, 0, 0);
          g.mesh.position.copy(g.mesh.position); // resta dove è
          if (this.game.audio) this.game.audio.impact('soft', next, 0.3);
        } else if (g.isDynamite || g.isDynamite === undefined) {
          const matId = this.world.get(vx, vy, vz);
          const pp = MAT_PROPS[matId];
          const sound = pp ? pp.sound : 'stone';
          const eBase = sound === 'metal' ? 0.55 : sound === 'glass' ? 0.32 : sound === 'wood' ? 0.42 : (sound === 'soft' || sound === 'grass' || sound === 'dirt') ? 0.12 : 0.26;
          const e = g.isDynamite ? eBase * 0.45 : eBase;
          const mu = sound === 'metal' ? 0.28 : sound === 'glass' ? 0.30 : sound === 'wood' ? 0.45 : (sound === 'soft' || sound === 'grass' || sound === 'dirt') ? 0.80 : 0.55;
          const impactSpeed = Math.abs(g.vel.y);
          g.vel.y = impactSpeed * e + 0.3;
          g.vel.x *= (1 - mu);
          g.vel.z *= (1 - mu);
          g.bounces++;
          if (impactSpeed > 1.2 && this.game.audio) this.game.audio.impact(sound, next, Math.min(1, impactSpeed / 14));
        }
      } else {
        if (!g.stuck) g.mesh.position.copy(next);
      }

      g.mesh.rotation.x += dt * 6;
      g.mesh.rotation.z += dt * 4;
      const blink = Math.max(0.15, g.fuse);
      g.mesh.material.emissive.setHex(g.fuse < 0.7 ? 0xff2200 : 0x330000);
      g.mesh.material.emissiveIntensity = 1 + Math.sin(this.time * 30) * 0.6;

      if (g.fuse <= 0) {
        const pos = g.mesh.position.clone();
        const radius = g.isDynamite ? 4.0 : 2.3;
        this.scene.remove(g.mesh);
        g.mesh.geometry.dispose();
        g.mesh.material.dispose();
        this.grenades.splice(i, 1);
        this.game.explode(pos, radius, g.isDynamite ? 'dynamite' : 'grenade');
      }
    }
  }

  fireContinuous(dt) {
    if (!this.firing || this.player.inVehicle) return;
    if (this.cooldown > 0) return;

    const { origin, dir } = this.player.getRay();

    if (this.active === 1) {
      this.cooldown = 0.07;
      const hit = this.world.raycast(origin, dir, 5.5);
      if (hit.hit) {
        const p = new THREE.Vector3(
          hit.point.x + hit.nx * 0.04,
          hit.point.y + hit.ny * 0.04,
          hit.point.z + hit.nz * 0.04,
        );
        const mat = this.world.get(hit.x, hit.y, hit.z);
        this.world.destroySphere(p, 0.3, { kind: 'drill' });
        this.game.impact(hit, 0.55, 'drill', mat);
        this.player.addShake(0.02);
        this.game.fx.sparks(hit.point, 3, 2.5);
      }
    } else if (this.active === 5) {
      this.cooldown = 0.055;
      const hit = this.world.raycast(origin, dir, 40);
      if (hit.hit) {
        const p = new THREE.Vector3(
          hit.point.x + hit.nx * 0.05,
          hit.point.y + hit.ny * 0.05,
          hit.point.z + hit.nz * 0.05,
        );
        const mat = this.world.get(hit.x, hit.y, hit.z);
        this.world.destroySphere(p, 0.27, { kind: 'laser' });
        this.game.impact(hit, 0.35, 'laser', mat);
        this.game.fx.sparks(hit.point, 2, 1.4);
        this.updateBeam(hit.point);
        this.player.addShake(0.012);
      } else {
        this.updateBeam(origin.clone().addScaledVector(dir, 40));
      }
    }
  }

  updateBeam(end) {
    if (!this.beam) return;
    const start = new THREE.Vector3(0, 0.02, -0.36);
    this.models[6].localToWorld(start);

    const dir = end.clone().sub(start);
    const len = dir.length();
    if (len < 0.01) {
      this.beam.visible = false;
      return;
    }
    dir.normalize();

    this.beam.visible = true;
    this.beam.position.copy(start).addScaledVector(dir, len * 0.5);
    this.beam.scale.set(1, len, 1);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  }

  update(dt) {
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.anim = Math.max(0, this.anim - dt * 2.6);

    this.swayX = lerp(this.swayX, this.swayTargetX, Math.min(1, dt * 10));
    this.swayY = lerp(this.swayY, this.swayTargetY, Math.min(1, dt * 10));
    this.swayTargetX = lerp(this.swayTargetX, 0, Math.min(1, dt * 5));
    this.swayTargetY = lerp(this.swayTargetY, 0, Math.min(1, dt * 5));

    this.fireContinuous(dt);

    // animazione del colpo della mazza
    if (this.pendingHit >= 0) {
      this.pendingHit -= dt;
      if (this.pendingHit <= 0) {
        this.pendingHit = -1;
        const { origin, dir } = this.player.getRay();
        const hit = this.world.raycast(origin, dir, 3.2);
        if (hit.hit) {
          const p = new THREE.Vector3(
            hit.point.x + hit.nx * 0.08,
            hit.point.y + hit.ny * 0.08,
            hit.point.z + hit.nz * 0.08,
          );
          const mat = this.world.get(hit.x, hit.y, hit.z);
          this.world.destroySphere(p, 0.42, { kind: 'hammer' });
          this.game.impact(hit, 1.1, 'hammer', mat);
          this.player.addShake(0.14);
        } else {
          this.game.audio.whiff();
        }
      }
    }

    this.updateGrenades(dt);

    // posizione e oscillazione del viewmodel
    const bob = this.player.bob || 0;
    const bobX = Math.cos(this.player.bobTime || 0) * 0.012 * bob;
    const bobY = Math.sin((this.player.bobTime || 0) * 2) * 0.014 * bob;
    this.root.position.set(
      this.swayX + bobX,
      this.swayY + bobY,
      0,
    );
    this.root.rotation.set(this.swayY * 1.4, this.swayX * 1.8, -this.swayX * 0.8);

    const model = this.models[this.active];
    if (model) {
      const swing = Math.sin(Math.min(1, this.anim) * Math.PI);
      if (this.active === 0) {
        model.rotation.x = 0.1 - swing * 1.5;
        model.rotation.z = -0.25 + swing * 0.5;
        model.position.z = -0.85 + swing * 0.14;
      } else if (this.active === 1) {
        const vib = this.firing ? (Math.random() - 0.5) * 0.008 : 0;
        model.position.x = 0.3 + vib;
        model.position.y = -0.28 + vib;
      } else if (this.active === 2) {
        model.rotation.x = 0.02 - this.anim * 0.5;
        model.position.z = -0.72 + this.anim * 0.12;
      } else if (this.active === 3) {
        model.rotation.x = 0.35 - this.anim * 1.0;
        model.position.z = -0.7 + this.anim * 0.14;
      } else if (this.active === 4) {
        model.rotation.x = 0.3 - this.anim * 0.9;
        model.position.z = -0.7 + this.anim * 0.12;
      } else if (this.active === 5) {
        model.rotation.x = 0.02 - this.anim * 0.5;
        model.position.z = -0.72 + this.anim * 0.12;
      } else {
        const vib = this.firing ? (Math.random() - 0.5) * 0.004 : 0;
        model.position.x = 0.3 + vib;
      }
    }

    if (!this.firing && this.beam) this.beam.visible = false;
    if (this.player.inVehicle) {
      this.root.visible = false;
      if (this.beam) this.beam.visible = false;
    } else {
      this.root.visible = true;
    }
  }

  clearGrenades() {
    for (const g of this.grenades) {
      this.scene.remove(g.mesh);
      g.mesh.geometry.dispose();
      g.mesh.material.dispose();
    }
    this.grenades.length = 0;
    this.stopFiring();
    if (this.beam) this.beam.visible = false;
  }
}