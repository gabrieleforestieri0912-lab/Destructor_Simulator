import * as THREE from 'three';
import type { MaterialSound } from '../world/materials';

type AudioContextCtor = typeof AudioContext;

interface DrillLoop {
  g: GainNode;
  o: OscillatorNode;
  src: AudioBufferSourceNode;
}

interface LaserLoop {
  g: GainNode;
  o1: OscillatorNode;
  o2: OscillatorNode;
  src: AudioBufferSourceNode;
}

interface EngineLoop {
  g: GainNode;
  o: OscillatorNode;
  src: AudioBufferSourceNode;
}

interface AudioLoops {
  drill: DrillLoop | null;
  laser: LaserLoop | null;
  engine: EngineLoop | null;
}

/**
 * Audio interamente sintetizzato con WebAudio: nessun asset esterno.
 * Impatti, esplosioni, trapano, laser, motore e vento ambientale.
 */
export class AudioEngine {
  ctx: AudioContext | null;
  master: GainNode | null;
  noiseBuf: AudioBuffer | null;
  muted = false;
  loops: AudioLoops;

  readonly up: THREE.Vector3;

  private readonly forward: THREE.Vector3;
  private readonly volume: number;

  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.loops = { drill: null, laser: null, engine: null };
    this.forward = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.volume = 0.85;
  }

  private get context(): AudioContext {
    const ctx = this.ctx;
    if (!ctx) throw new Error('AudioEngine non inizializzato: chiamare init() prima di usare il contesto audio');
    return ctx;
  }

  private get output(): GainNode {
    const master = this.master;
    if (!master) throw new Error('AudioEngine non inizializzato: nodo master mancante');
    return master;
  }

  init(): void {
    if (this.ctx) return;
    const w = window as Window & { webkitAudioContext?: AudioContextCtor };
    const Ctx = window.AudioContext || w.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    this.ctx = ctx;

    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 18;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.25;
    comp.connect(ctx.destination);

    const master = ctx.createGain();
    master.gain.value = this.volume;
    master.connect(comp);
    this.master = master;

    const len = Math.floor(ctx.sampleRate * 4);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    // rumore con fade ai bordi per evitare click quando fa loop
    for (let i = 0; i < len; i++) {
      const v = Math.random() * 2 - 1;
      const fade = Math.min(i, len - 1 - i) / (ctx.sampleRate * 0.05);
      const weight = Math.min(1, Math.max(0, fade));
      data[i] = v * weight;
    }
    this.noiseBuf = buf;

    this.ambient();
  }

  resume(): void {
    const ctx = this.ctx;
    if (ctx && ctx.state === 'suspended') ctx.resume();
  }

  setMuted(m: boolean): void {
    this.muted = m;
    const master = this.master;
    const ctx = this.ctx;
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : this.volume, ctx.currentTime, 0.05);
  }

  updateListener(camera: THREE.Camera): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const l = ctx.listener;
    const p = camera.position;
    camera.getWorldDirection(this.forward);
    const f = this.forward;

    if (Reflect.get(l, 'positionX')) {
      l.positionX.value = p.x;
      l.positionY.value = p.y;
      l.positionZ.value = p.z;
      l.forwardX.value = f.x;
      l.forwardY.value = f.y;
      l.forwardZ.value = f.z;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else if (Reflect.get(l, 'setPosition')) {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  _panner(pos: THREE.Vector3): PannerNode {
    const ctx = this.context;
    const master = this.output;
    const p = ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 2.4;
    p.maxDistance = 70;
    p.rolloffFactor = 1.35;
    if (Reflect.get(p, 'positionX')) {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y;
      p.positionZ.value = pos.z;
    } else if (Reflect.get(p, 'setPosition')) {
      p.setPosition(pos.x, pos.y, pos.z);
    }
    p.connect(master);
    return p;
  }

  _noise(duration: number): AudioBufferSourceNode {
    const ctx = this.context;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.start(ctx.currentTime, 0.5 + Math.random() * 2.0);
    src.stop(ctx.currentTime + duration + 0.08);
    return src;
  }

  _gain(peak: number, attack: number, decay: number, when = 0): GainNode {
    const ctx = this.context;
    const t = ctx.currentTime + when;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  _osc(type: OscillatorType, f0: number, f1: number, duration: number, gain: number, dest: AudioNode, when = 0): void {
    const ctx = this.context;
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + duration + 0.03);
  }

  _filteredNoise(
    duration: number,
    type: BiquadFilterType,
    f0: number,
    f1: number,
    gain: number,
    dest: AudioNode,
    when = 0,
    q = 1,
  ): GainNode {
    const ctx = this.context;
    const t = ctx.currentTime + when;
    const src = this._noise(duration + 0.1);
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    return g;
  }

  // ------------------------------------------------------------- impatti

  impact(sound: MaterialSound, pos?: THREE.Vector3 | null, strength = 1): void {
    if (!this.ctx) return;
    const out = pos ? this._panner(pos) : this.output;
    const s = Math.min(2, strength);

    if (sound === 'glass') {
      this._filteredNoise(0.18, 'highpass', 3500, 2200, 0.32 * s, out);
      for (let i = 0; i < 4; i++) {
        this._osc('sine', 1800 + Math.random() * 2200, 900 + Math.random() * 800, 0.12, 0.06 * s, out, i * 0.012);
      }
      return;
    }

    if (sound === 'metal') {
      this._filteredNoise(0.22, 'bandpass', 1400, 500, 0.24 * s, out, 0, 2);
      this._osc('sine', 720 + Math.random() * 300, 260, 0.32, 0.12 * s, out);
      this._osc('sine', 1500, 800, 0.18, 0.05 * s, out);
      return;
    }

    if (sound === 'wood') {
      this._filteredNoise(0.16, 'bandpass', 700, 240, 0.3 * s, out, 0, 1.6);
      this._osc('sine', 190, 85, 0.16, 0.14 * s, out);
      return;
    }

    if (sound === 'soft' || sound === 'dirt' || sound === 'grass') {
      this._filteredNoise(0.16, 'lowpass', 800, 180, 0.2 * s, out);
      return;
    }

    // pietra / cemento
    this._filteredNoise(0.2, 'lowpass', 1200, 160, 0.34 * s, out);
    this._osc('sine', 110, 42, 0.22, 0.2 * s, out);
  }

  swing(): void {
    if (!this.ctx) return;
    this._filteredNoise(0.18, 'bandpass', 500, 1600, 0.1, this.output, 0, 3);
  }

  whiff(): void {
    if (!this.ctx) return;
    this._filteredNoise(0.2, 'bandpass', 900, 400, 0.05, this.output, 0, 2);
  }

  launch(): void {
    if (!this.ctx) return;
    this._filteredNoise(0.3, 'bandpass', 300, 1200, 0.14, this.output, 0, 2);
    this._osc('sine', 140, 60, 0.2, 0.1, this.output);
  }

  explosion(pos?: THREE.Vector3 | null): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const out = pos ? this._panner(pos) : this.output;

    const g = this._gain(0.85, 0.008, 1.4);
    g.connect(out);
    const src = this._noise(1.5);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const t = ctx.currentTime;
    f.frequency.setValueAtTime(2200, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 1.2);
    src.connect(f);
    f.connect(g);

    this._osc('sine', 95, 26, 1.1, 0.7, out);
    this._osc('triangle', 180, 40, 0.35, 0.35, out);

    this._filteredNoise(0.12, 'highpass', 3000, 1500, 0.35, out);
  }

  collapse(pos?: THREE.Vector3 | null, size = 1): void {
    if (!this.ctx) return;
    const out = pos ? this._panner(pos) : this.output;
    const dur = 1.2 + Math.min(2, size * 0.15);
    this._filteredNoise(dur, 'lowpass', 380, 90, 0.34, out);
    this._osc('sine', 70, 28, dur * 0.8, 0.22, out);
    for (let i = 0; i < 6; i++) {
      this._filteredNoise(0.08, 'bandpass', 500 + Math.random() * 900, 300, 0.1, out, Math.random() * dur * 0.7);
    }
  }

  footstep(sound: MaterialSound): void {
    if (!this.ctx) return;
    if (sound === 'wood') this._filteredNoise(0.08, 'bandpass', 500, 220, 0.045, this.output, 0, 2);
    else if (sound === 'metal') this._filteredNoise(0.07, 'bandpass', 1600, 900, 0.04, this.output, 0, 3);
    else if (sound === 'grass' || sound === 'soft')
      this._filteredNoise(0.09, 'lowpass', 700, 250, 0.035, this.output);
    else this._filteredNoise(0.07, 'lowpass', 400, 120, 0.05, this.output);
  }

  // -------------------------------------------------------------- loop

  drillStart(): void {
    const ctx = this.ctx;
    if (!ctx || this.loops.drill) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.05);
    g.connect(this.output);

    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 78;
    const og = ctx.createGain();
    og.gain.value = 0.5;
    o.connect(og);
    og.connect(g);
    o.start(t);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.value = 0.7;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);

    this.loops.drill = { g, o, src };
  }

  drillStop(): void {
    const l = this.loops.drill;
    if (!l) return;
    this.loops.drill = null;
    const t = this.context.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.03);
    setTimeout(() => {
      try {
        l.o.stop();
        l.src.stop();
      } catch {
        /* noop */
      }
    }, 160);
  }

  laserStart(): void {
    const ctx = this.ctx;
    if (!ctx || this.loops.laser) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.04);
    g.connect(this.output);

    const o1 = ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 330;
    const o2 = ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 662;
    const og = ctx.createGain();
    og.gain.value = 0.3;
    o1.connect(og);
    o2.connect(og);
    og.connect(g);
    o1.start(t);
    o2.start(t);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2200;
    const ng = ctx.createGain();
    ng.gain.value = 0.12;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);

    this.loops.laser = { g, o1, o2, src };
  }

  laserStop(): void {
    const l = this.loops.laser;
    if (!l) return;
    this.loops.laser = null;
    const t = this.context.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.03);
    setTimeout(() => {
      try {
        l.o1.stop();
        l.o2.stop();
        l.src.stop();
      } catch {
        /* noop */
      }
    }, 160);
  }

  engineStart(): void {
    const ctx = this.ctx;
    if (!ctx || this.loops.engine) return;
    const t = ctx.currentTime;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
    g.connect(this.output);

    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 48;
    const og = ctx.createGain();
    og.gain.value = 0.55;
    o.connect(og);
    og.connect(g);
    o.start(t);

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    const ng = ctx.createGain();
    ng.gain.value = 0.45;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);

    this.loops.engine = { g, o, src };
  }

  setEngine(speed01: number): void {
    const l = this.loops.engine;
    if (!l) return;
    const t = this.context.currentTime;
    l.o.frequency.setTargetAtTime(46 + speed01 * 55, t, 0.1);
    l.g.gain.setTargetAtTime(0.045 + speed01 * 0.055, t, 0.1);
  }

  engineStop(): void {
    const l = this.loops.engine;
    if (!l) return;
    this.loops.engine = null;
    const t = this.context.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.12);
    setTimeout(() => {
      try {
        l.o.stop();
        l.src.stop();
      } catch {
        /* noop */
      }
    }, 500);
  }

  ambient(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = ctx.createGain();
    g.gain.value = 0.018;
    src.connect(f);
    f.connect(g);
    g.connect(this.output);
    src.start(t, 0.5 + Math.random() * 1.5);

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = ctx.createGain();
    lg.gain.value = 0.01;
    lfo.connect(lg);
    lg.connect(g.gain);
    lfo.start(t);
  }

  ui(): void {
    if (!this.ctx) return;
    this._osc('sine', 880, 440, 0.06, 0.05, this.output);
  }

  stopAll(): void {
    this.drillStop();
    this.laserStop();
    this.engineStop();
  }
}
