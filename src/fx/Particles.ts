import * as THREE from 'three';
import { MAX_PARTICLES } from '../world/constants';

const VERT = /* glsl */ `
  attribute float aSize;
  attribute float aAlpha;
  attribute vec3 aColor;
  uniform float uPixelRatio;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = aColor;
    vAlpha = aAlpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(aSize * (300.0 / max(0.2, -mv.z)) * uPixelRatio, 1.0, 220.0);
    gl_Position = projectionMatrix * mv;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float a = smoothstep(0.5, 0.08, d) * vAlpha;
    if (a < 0.004) discard;
    gl_FragColor = vec4(vColor, a);
  }
`;

export interface ParticleOptions {
  readonly color?: number;
  readonly spread?: number;
  readonly speed?: number;
  readonly up?: number;
  readonly size?: number;
  readonly life?: number;
  readonly alpha?: number;
}

class ParticleLayer {
  private readonly cap: number;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly size: Float32Array;
  private readonly alpha: Float32Array;
  private readonly vel: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size0: Float32Array;
  private readonly size1: Float32Array;
  private readonly alpha0: Float32Array;
  private readonly drag: Float32Array;
  private readonly gravity: Float32Array;
  private cursor = 0;

  readonly geo: THREE.BufferGeometry;
  readonly material: THREE.ShaderMaterial;

  private readonly posAttr: THREE.BufferAttribute;
  private readonly colAttr: THREE.BufferAttribute;
  private readonly sizeAttr: THREE.BufferAttribute;
  private readonly alphaAttr: THREE.BufferAttribute;
  private readonly pixelRatioUniform: { value: number };
  private readonly points: THREE.Points;

  constructor(scene: THREE.Scene, capacity: number, additive: boolean) {
    this.cap = capacity;
    this.pos = new Float32Array(capacity * 3);
    this.col = new Float32Array(capacity * 3);
    this.size = new Float32Array(capacity);
    this.alpha = new Float32Array(capacity);

    this.vel = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.size0 = new Float32Array(capacity);
    this.size1 = new Float32Array(capacity);
    this.alpha0 = new Float32Array(capacity);
    this.drag = new Float32Array(capacity);
    this.gravity = new Float32Array(capacity);

    const geo = new THREE.BufferGeometry();
    const posAttr = new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    const sizeAttr = new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage);
    const alphaAttr = new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage);
    geo.setAttribute('position', posAttr);
    geo.setAttribute('aColor', colAttr);
    geo.setAttribute('aSize', sizeAttr);
    geo.setAttribute('aAlpha', alphaAttr);
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);

    const pixelRatioUniform = { value: Math.min(2, window.devicePixelRatio || 1) };
    const material = new THREE.ShaderMaterial({
      uniforms: { uPixelRatio: pixelRatioUniform },
      vertexShader: VERT,
      fragmentShader: FRAG,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    this.points = new THREE.Points(geo, material);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 6 : 5;
    scene.add(this.points);
    this.geo = geo;
    this.material = material;
    this.posAttr = posAttr;
    this.colAttr = colAttr;
    this.sizeAttr = sizeAttr;
    this.alphaAttr = alphaAttr;
    this.pixelRatioUniform = pixelRatioUniform;
  }

  setPixelRatio(r: number): void {
    this.pixelRatioUniform.value = Math.min(2, r);
  }

  spawn(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    r: number,
    g: number,
    b: number,
    s0: number,
    s1: number,
    life: number,
    a0: number,
    drag: number,
    gravity: number,
  ): void {
    const i = this.cursor;
    this.cursor = (this.cursor + 1) % this.cap;
    const i3 = i * 3;
    this.pos[i3] = x;
    this.pos[i3 + 1] = y;
    this.pos[i3 + 2] = z;
    this.vel[i3] = vx;
    this.vel[i3 + 1] = vy;
    this.vel[i3 + 2] = vz;
    this.col[i3] = r;
    this.col[i3 + 1] = g;
    this.col[i3 + 2] = b;
    this.size0[i] = s0;
    this.size1[i] = s1;
    this.size[i] = s0;
    this.alpha0[i] = a0;
    this.alpha[i] = a0;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.drag[i] = drag;
    this.gravity[i] = gravity;
  }

  update(dt: number): void {
    for (let i = 0; i < this.cap; i++) {
      let life = this.life[i] ?? 0;
      if (life <= 0) {
        if ((this.alpha[i] ?? 0) !== 0) {
          this.alpha[i] = 0;
          this.size[i] = 0;
        }
        continue;
      }
      life -= dt;
      this.life[i] = life;
      const i3 = i * 3;
      if (life <= 0) {
        this.alpha[i] = 0;
        this.size[i] = 0;
        continue;
      }
      const d = Math.max(0, 1 - (this.drag[i] ?? 0) * dt);
      const vx = (this.vel[i3] ?? 0) * d;
      const vy = (this.vel[i3 + 1] ?? 0) * d + (this.gravity[i] ?? 0) * dt;
      const vz = (this.vel[i3 + 2] ?? 0) * d;
      this.vel[i3] = vx;
      this.vel[i3 + 1] = vy;
      this.vel[i3 + 2] = vz;
      this.pos[i3] = (this.pos[i3] ?? 0) + vx * dt;
      this.pos[i3 + 1] = (this.pos[i3 + 1] ?? 0) + vy * dt;
      this.pos[i3 + 2] = (this.pos[i3 + 2] ?? 0) + vz * dt;

      const t = life / (this.maxLife[i] ?? 1);
      this.alpha[i] = (this.alpha0[i] ?? 0) * Math.min(1, t * 2.5);
      const end = this.size1[i] ?? 0;
      this.size[i] = end + ((this.size0[i] ?? 0) - end) * t;
    }

    this.posAttr.needsUpdate = true;
    this.colAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
    this.alphaAttr.needsUpdate = true;
  }

  clear(): void {
    this.life.fill(0);
    this.alpha.fill(0);
    this.size.fill(0);
    this.alphaAttr.needsUpdate = true;
    this.sizeAttr.needsUpdate = true;
  }
}

export class ParticleSystem {
  private readonly dustLayer: ParticleLayer;
  private readonly sparkLayer: ParticleLayer;
  private readonly tmp: THREE.Color;

  constructor(scene: THREE.Scene) {
    this.dustLayer = new ParticleLayer(scene, MAX_PARTICLES, false);
    this.sparkLayer = new ParticleLayer(scene, MAX_PARTICLES, true);
    this.tmp = new THREE.Color();
  }

  setPixelRatio(r: number): void {
    this.dustLayer.setPixelRatio(r);
    this.sparkLayer.setPixelRatio(r);
  }

  _color(hex: number): THREE.Color {
    this.tmp.setHex(hex);
    return this.tmp;
  }

  dust(pos: THREE.Vector3, count = 12, opts: ParticleOptions = {}): void {
    const c = this._color(opts.color ?? 0xb8ab94);
    const spread = opts.spread ?? 1.6;
    const speed = opts.speed ?? 1.2;
    const up = opts.up ?? 1.4;
    const size = opts.size ?? 0.35;
    const life = opts.life ?? 1.1;
    const alpha = opts.alpha ?? 0.5;
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * speed * 2;
      const vy = Math.random() * up + 0.2;
      const vz = (Math.random() - 0.5) * speed * 2;
      this.dustLayer.spawn(
        pos.x + (Math.random() - 0.5) * spread,
        pos.y + (Math.random() - 0.5) * spread * 0.6 + 0.1,
        pos.z + (Math.random() - 0.5) * spread,
        vx,
        vy,
        vz,
        c.r,
        c.g,
        c.b,
        size * (0.6 + Math.random() * 0.8),
        size * (1.4 + Math.random() * 1.6),
        life * (0.6 + Math.random() * 0.8),
        alpha,
        1.4,
        -0.35,
      );
    }
  }

  smoke(pos: THREE.Vector3, count = 10, opts: ParticleOptions = {}): void {
    const c = this._color(opts.color ?? 0x4b4a46);
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * 1.6;
      const vy = Math.random() * 1.8 + 0.4;
      const vz = (Math.random() - 0.5) * 1.6;
      this.dustLayer.spawn(
        pos.x + (Math.random() - 0.5) * 0.6,
        pos.y + Math.random() * 0.6,
        pos.z + (Math.random() - 0.5) * 0.6,
        vx,
        vy,
        vz,
        c.r,
        c.g,
        c.b,
        0.35 + Math.random() * 0.4,
        1.4 + Math.random() * 1.8,
        1.6 + Math.random() * 1.6,
        0.42,
        0.5,
        -0.2,
      );
    }
  }

  sparks(pos: THREE.Vector3, count = 8, speed = 3): void {
    const c = this._color(0xffb04a);
    for (let i = 0; i < count; i++) {
      const vx = (Math.random() - 0.5) * speed * 2;
      const vy = Math.random() * speed;
      const vz = (Math.random() - 0.5) * speed * 2;
      this.sparkLayer.spawn(
        pos.x,
        pos.y,
        pos.z,
        vx,
        vy,
        vz,
        c.r,
        c.g,
        c.b,
        0.03 + Math.random() * 0.05,
        0.008,
        0.25 + Math.random() * 0.45,
        1.0,
        1.2,
        -11,
      );
    }
  }

  explosion(pos: THREE.Vector3, radius = 2): void {
    this.dust(pos, 70, {
      color: 0xc9bda8,
      spread: radius * 0.7,
      speed: radius * 2.4,
      up: radius * 2,
      size: 0.55,
      life: 1.8,
      alpha: 0.55,
    });
    this.smoke(pos, 36, {});
    this.sparks(pos, 70, radius * 5);
    this.dust(pos, 26, {
      color: 0xffb15a,
      spread: 0.4,
      speed: radius * 3,
      up: radius * 2.4,
      size: 0.35,
      life: 0.5,
      alpha: 0.8,
    });
  }

  update(dt: number): void {
    this.dustLayer.update(dt);
    this.sparkLayer.update(dt);
  }

  clear(): void {
    this.dustLayer.clear();
    this.sparkLayer.clear();
  }
}
