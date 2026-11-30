import * as THREE from 'three';

/**
 * Audio interamente sintetizzato con WebAudio: nessun asset esterno.
 * Impatti, esplosioni, trapano, laser, motore e vento ambientale.
 */
export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.muted = false;
    this.loops = {};
    this.forward = new THREE.Vector3();
    this.up = new THREE.Vector3(0, 1, 0);
    this.volume = 0.85;
  }

  init() {
    if (this.ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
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
      let v = Math.random() * 2 - 1;
      const fade = Math.min(i, len - 1 - i) / (ctx.sampleRate * 0.05);
      const w = Math.min(1, Math.max(0, fade));
      data[i] = v * w;
    }
    this.noiseBuf = buf;

    this.ambient();
  }

  resume() {
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    if (this.master) {
      this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
  }

  updateListener(camera) {
    if (!this.ctx) return;
    const l = this.ctx.listener;
    const p = camera.position;
    camera.getWorldDirection(this.forward);
    const f = this.forward;

    if (l.positionX) {
      l.positionX.value = p.x;
      l.positionY.value = p.y;
      l.positionZ.value = p.z;
      l.forwardX.value = f.x;
      l.forwardY.value = f.y;
      l.forwardZ.value = f.z;
      l.upX.value = 0;
      l.upY.value = 1;
      l.upZ.value = 0;
    } else if (l.setPosition) {
      l.setPosition(p.x, p.y, p.z);
      l.setOrientation(f.x, f.y, f.z, 0, 1, 0);
    }
  }

  _panner(pos) {
    const p = this.ctx.createPanner();
    p.panningModel = 'equalpower';
    p.distanceModel = 'inverse';
    p.refDistance = 2.4;
    p.maxDistance = 70;
    p.rolloffFactor = 1.35;
    if (p.positionX) {
      p.positionX.value = pos.x;
      p.positionY.value = pos.y;
      p.positionZ.value = pos.z;
    } else if (p.setPosition) {
      p.setPosition(pos.x, pos.y, pos.z);
    }
    p.connect(this.master);
    return p;
  }

  _noise(duration) {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    src.start(this.ctx.currentTime, 0.5 + Math.random() * 2.0);
    src.stop(this.ctx.currentTime + duration + 0.08);
    return src;
  }

  _gain(peak, attack, decay, when = 0) {
    const t = this.ctx.currentTime + when;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  _osc(type, f0, f1, duration, gain, dest, when = 0) {
    const t = this.ctx.currentTime + when;
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    o.connect(g);
    g.connect(dest);
    o.start(t);
    o.stop(t + duration + 0.03);
  }

  _filteredNoise(duration, type, f0, f1, gain, dest, when = 0, q = 1) {
    const t = this.ctx.currentTime + when;
    const src = this._noise(duration + 0.1);
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + duration);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    src.connect(f);
    f.connect(g);
    g.connect(dest);
    return g;
  }

  // ------------------------------------------------------------- impatti

  impact(sound, pos, strength = 1) {
    if (!this.ctx) return;
    const out = pos ? this._panner(pos) : this.master;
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

  swing() {
    if (!this.ctx) return;
    this._filteredNoise(0.18, 'bandpass', 500, 1600, 0.1, this.master, 0, 3);
  }

  whiff() {
    if (!this.ctx) return;
    this._filteredNoise(0.2, 'bandpass', 900, 400, 0.05, this.master, 0, 2);
  }

  launch() {
    if (!this.ctx) return;
    this._filteredNoise(0.3, 'bandpass', 300, 1200, 0.14, this.master, 0, 2);
    this._osc('sine', 140, 60, 0.2, 0.1, this.master);
  }

  explosion(pos) {
    if (!this.ctx) return;
    const out = pos ? this._panner(pos) : this.master;

    const g = this._gain(0.85, 0.008, 1.4);
    g.connect(out);
    const src = this._noise(1.5);
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    const t = this.ctx.currentTime;
    f.frequency.setValueAtTime(2200, t);
    f.frequency.exponentialRampToValueAtTime(70, t + 1.2);
    src.connect(f);
    f.connect(g);

    this._osc('sine', 95, 26, 1.1, 0.7, out);
    this._osc('triangle', 180, 40, 0.35, 0.35, out);

    this._filteredNoise(0.12, 'highpass', 3000, 1500, 0.35, out);
  }

  collapse(pos, size = 1) {
    if (!this.ctx) return;
    const out = pos ? this._panner(pos) : this.master;
    const dur = 1.2 + Math.min(2, size * 0.15);
    this._filteredNoise(dur, 'lowpass', 380, 90, 0.34, out);
    this._osc('sine', 70, 28, dur * 0.8, 0.22, out);
    for (let i = 0; i < 6; i++) {
      this._filteredNoise(0.08, 'bandpass', 500 + Math.random() * 900, 300, 0.1, out, Math.random() * dur * 0.7);
    }
  }

  footstep(sound) {
    if (!this.ctx) return;
    if (sound === 'wood') this._filteredNoise(0.08, 'bandpass', 500, 220, 0.045, this.master, 0, 2);
    else if (sound === 'metal') this._filteredNoise(0.07, 'bandpass', 1600, 900, 0.04, this.master, 0, 3);
    else if (sound === 'grass' || sound === 'soft') this._filteredNoise(0.09, 'lowpass', 700, 250, 0.035, this.master);
    else this._filteredNoise(0.07, 'lowpass', 400, 120, 0.05, this.master);
  }

  // -------------------------------------------------------------- loop

  drillStart() {
    if (!this.ctx || this.loops.drill) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.075, t + 0.05);
    g.connect(this.master);

    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 78;
    const og = this.ctx.createGain();
    og.gain.value = 0.5;
    o.connect(og);
    og.connect(g);
    o.start(t);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 1.2;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.7;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);
 
    this.loops.drill = { g, o, src };
  }

  drillStop() {
    const l = this.loops.drill;
    if (!l) return;
    this.loops.drill = null;
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.03);
    setTimeout(() => {
      try { l.o.stop(); l.src.stop(); } catch (e) { /* noop */ }
    }, 160);
  }

  laserStart() {
    if (!this.ctx || this.loops.laser) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.05, t + 0.04);
    g.connect(this.master);

    const o1 = this.ctx.createOscillator();
    o1.type = 'sawtooth';
    o1.frequency.value = 330;
    const o2 = this.ctx.createOscillator();
    o2.type = 'square';
    o2.frequency.value = 662;
    const og = this.ctx.createGain();
    og.gain.value = 0.3;
    o1.connect(og);
    o2.connect(og);
    og.connect(g);
    o1.start(t);
    o2.start(t);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 2200;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.12;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);

    this.loops.laser = { g, o1, o2, src };
  }

  laserStop() {
    const l = this.loops.laser;
    if (!l) return;
    this.loops.laser = null;
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.03);
    setTimeout(() => {
      try { l.o1.stop(); l.o2.stop(); l.src.stop(); } catch (e) { /* noop */ }
    }, 160);
  }

  engineStart() {
    if (!this.ctx || this.loops.engine) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
    g.connect(this.master);

    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 48;
    const og = this.ctx.createGain();
    og.gain.value = 0.55;
    o.connect(og);
    og.connect(g);
    o.start(t);

    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 260;
    const ng = this.ctx.createGain();
    ng.gain.value = 0.45;
    src.connect(f);
    f.connect(ng);
    ng.connect(g);
    src.start(t, 0.5 + Math.random() * 1.5);

    this.loops.engine = { g, o, src };
  }

  setEngine(speed01) {
    const l = this.loops.engine;
    if (!l) return;
    const t = this.ctx.currentTime;
    l.o.frequency.setTargetAtTime(46 + speed01 * 55, t, 0.1);
    l.g.gain.setTargetAtTime(0.045 + speed01 * 0.055, t, 0.1);
  }

  engineStop() {
    const l = this.loops.engine;
    if (!l) return;
    this.loops.engine = null;
    const t = this.ctx.currentTime;
    l.g.gain.cancelScheduledValues(t);
    l.g.gain.setTargetAtTime(0.0001, t, 0.12);
    setTimeout(() => {
      try { l.o.stop(); l.src.stop(); } catch (e) { /* noop */ }
    }, 500);
  }

  ambient() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 320;
    const g = this.ctx.createGain();
    g.gain.value = 0.018;
    src.connect(f);
    f.connect(g);
    g.connect(this.master);
    src.start(t, 0.5 + Math.random() * 1.5);

    const lfo = this.ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lg = this.ctx.createGain();
    lg.gain.value = 0.01;
    lfo.connect(lg);
    lg.connect(g.gain);
    lfo.start(t);
  }

  ui() {
    if (!this.ctx) return;
    this._osc('sine', 880, 440, 0.06, 0.05, this.master);
  }

  stopAll() {
    this.drillStop();
    this.laserStop();
    this.engineStop();
  }
}
