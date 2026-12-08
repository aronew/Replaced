/** Fully procedural WebAudio sound design: no samples required. */
export class Audio {
  constructor() { this.ctx = null; this.muted = false; }

  start() {
    if (this.ctx) return;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const ctx = this.ctx = new C();
    this.master = ctx.createGain(); this.master.gain.value = 0.8;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
    this.master.connect(comp).connect(ctx.destination);
    // convolution reverb (generated alley impulse)
    this.verb = ctx.createConvolver(); this.verb.buffer = this.impulse(2.4, 2.8);
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.35; this.verbIn.connect(this.verb).connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.connect(this.master); this.sfx.connect(this.verbIn);
    this.noiseBuf = this.makeNoise(2);
    this.rain(); this.music();
  }
  impulse(sec, decay) {
    const ctx = this.ctx, len = ctx.sampleRate * sec, b = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay) * (i < 400 ? i / 400 : 1); }
    return b;
  }
  makeNoise(sec) { const ctx = this.ctx, b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate); const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  noise({ dur = 0.2, f0 = 1000, f1 = 1000, q = 1, type = 'bandpass', gain = 0.5, attack = 0.005, dest, pan = 0 } = {}) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = 0.8 + Math.random() * 0.4;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    const p = ctx.createStereoPanner(); p.pan.value = pan;
    s.connect(f).connect(g).connect(p).connect(dest || this.sfx); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  tone({ dur = 0.2, f0 = 200, f1 = 60, type = 'sine', gain = 0.5, dest } = {}) {
    if (!this.ctx) return; const ctx = this.ctx, t = ctx.currentTime;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.connect(g).connect(dest || this.sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  // ---- game sounds
  swing(power = 1) { this.noise({ dur: 0.22, f0: 600, f1: 3800 * power, q: 2.5, gain: 0.35 * power, attack: 0.04 }); this.tone({ dur: 0.18, f0: 900, f1: 2400, type: 'sine', gain: 0.03 }); }
  whoosh() {}
  slice(heavy) { this.noise({ dur: 0.25, f0: 5000, f1: 900, q: 1.2, gain: 0.55 }); this.noise({ dur: 0.35, f0: 300, f1: 80, q: 0.8, type: 'lowpass', gain: 0.7 }); this.tone({ dur: 0.25, f0: 140, f1: 45, gain: heavy ? 0.7 : 0.45 }); if (heavy) this.gore(); }
  punch(heavy) { this.tone({ dur: 0.18, f0: heavy ? 120 : 160, f1: 40, gain: 0.8 }); this.noise({ dur: 0.12, f0: 2000, f1: 300, q: 0.7, type: 'lowpass', gain: 0.6 }); }
  hit(x) { this.punch(x > 0.7); }
  gore() { for (let i = 0; i < 3; i++) setTimeout(() => this.noise({ dur: 0.3 + Math.random() * 0.2, f0: 700 + Math.random() * 600, f1: 150, q: 4, gain: 0.35 }), i * 45); }
  stab() { this.noise({ dur: 0.4, f0: 1800, f1: 200, q: 3, gain: 0.6 }); this.tone({ dur: 0.3, f0: 90, f1: 35, gain: 0.8 }); }
  gun(power = 1, x) { this.noise({ dur: 0.5, f0: 3000, f1: 200, q: 0.5, type: 'lowpass', gain: 0.9 * power }); this.tone({ dur: 0.25, f0: 160, f1: 38, gain: 1.0 * power }); this.noise({ dur: 0.06, f0: 6000, f1: 4000, q: 0.5, type: 'highpass', gain: 0.5 * power }); }
  pickup() { this.tone({ dur: 0.09, f0: 900, f1: 1400, type: 'triangle', gain: 0.12 }); setTimeout(() => this.tone({ dur: 0.12, f0: 1400, f1: 2100, type: 'triangle', gain: 0.1 }), 70); }
  explode(power = 1) { this.noise({ dur: 1.2 * power + 0.3, f0: 1200, f1: 60, q: 0.6, type: 'lowpass', gain: 0.9 * power }); this.tone({ dur: 0.8, f0: 90, f1: 28, gain: 1.0 * power }); }
  click() { this.tone({ dur: 0.04, f0: 2200, f1: 1800, type: 'square', gain: 0.08 }); }
  shell() { this.tone({ dur: 0.08, f0: 4200 + Math.random() * 1500, f1: 3800, type: 'sine', gain: 0.05 }); }
  bulletHit(h) { this.noise({ dur: 0.15, f0: 1200, f1: 200, q: 1, gain: 0.6 }); if (h) this.gore(); }
  ricochet() { this.tone({ dur: 0.3, f0: 3500, f1: 1200, type: 'sine', gain: 0.1 }); }
  deflect() { this.tone({ dur: 0.5, f0: 2600, f1: 1900, type: 'triangle', gain: 0.25 }); this.noise({ dur: 0.2, f0: 5000, f1: 3000, q: 3, gain: 0.4 }); }
  clang() { [1, 2.76, 5.4].forEach((m) => this.tone({ dur: 0.9, f0: 520 * m, f1: 510 * m, type: 'sine', gain: 0.18 / m })); this.noise({ dur: 0.15, f0: 4000, f1: 2000, q: 2, gain: 0.5 }); }
  jump() { this.noise({ dur: 0.12, f0: 400, f1: 1200, q: 1, gain: 0.12 }); }
  land() { this.tone({ dur: 0.15, f0: 90, f1: 40, gain: 0.5 }); this.noise({ dur: 0.18, f0: 800, f1: 200, q: 0.7, type: 'lowpass', gain: 0.3 }); }
  slide() { this.noise({ dur: 0.6, f0: 2500, f1: 1200, q: 0.8, gain: 0.3, attack: 0.03 }); }
  roll() { this.noise({ dur: 0.35, f0: 500, f1: 200, q: 0.7, type: 'lowpass', gain: 0.3 }); }
  grab() { this.tone({ dur: 0.08, f0: 300, f1: 200, type: 'triangle', gain: 0.2 }); this.noise({ dur: 0.1, f0: 2000, f1: 900, gain: 0.2 }); }
  grunt() { this.noise({ dur: 0.2, f0: 300, f1: 180, q: 6, gain: 0.15 }); }
  hurt() { this.tone({ dur: 0.3, f0: 220, f1: 60, type: 'sawtooth', gain: 0.15 }); this.punch(true); }
  clear() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => this.tone({ dur: 0.22, f0: f, f1: f, type: 'triangle', gain: 0.07 }), i * 90)); }
  alert() { this.tone({ dur: 0.12, f0: 880, f1: 880, type: 'square', gain: 0.06 }); setTimeout(() => this.tone({ dur: 0.18, f0: 1320, f1: 1320, type: 'square', gain: 0.06 }), 120); }
  telegraph() { this.tone({ dur: 0.35, f0: 1800, f1: 2600, type: 'sine', gain: 0.08 }); }
  stagger() { this.tone({ dur: 0.6, f0: 300, f1: 120, type: 'sawtooth', gain: 0.12 }); }
  thud() { this.tone({ dur: 0.2, f0: 100, f1: 50, gain: 0.5 }); }
  flick() { this.noise({ dur: 0.18, f0: 1500, f1: 4000, q: 2, gain: 0.25 }); }
  kick() { this.punch(true); this.tone({ dur: 0.3, f0: 70, f1: 30, gain: 0.9 }); }
  finisherStart() { this.tone({ dur: 1.2, f0: 55, f1: 30, type: 'sine', gain: 0.6 }); this.noise({ dur: 1.0, f0: 200, f1: 3000, q: 1, gain: 0.15, attack: 0.6 }); }
  kill() { this.tone({ dur: 0.6, f0: 1200, f1: 1150, type: 'sine', gain: 0.04 }); }
  rain() {
    const ctx = this.ctx, s = ctx.createBufferSource(); s.buffer = this.makeNoise(4); s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2400; f.Q.value = 0.4;
    const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 7000;
    const g = ctx.createGain(); g.gain.value = 0.12;
    s.connect(f).connect(f2).connect(g).connect(this.master); s.start();
    // distant rumble
    const s2 = ctx.createBufferSource(); s2.buffer = s.buffer; s2.loop = true; const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 120;
    const g2 = ctx.createGain(); g2.gain.value = 0.25; s2.connect(lf).connect(g2).connect(this.master); s2.start();
  }
  music() {
    // dark synth: drone + slow arpeggio through a filtered delay
    const ctx = this.ctx;
    const bus = ctx.createGain(); bus.gain.value = 0.16; bus.connect(this.master);
    const delay = ctx.createDelay(); delay.delayTime.value = 0.375; const fb = ctx.createGain(); fb.gain.value = 0.42; const dl = ctx.createBiquadFilter(); dl.frequency.value = 1800;
    delay.connect(dl).connect(fb).connect(delay); delay.connect(bus);
    const drone = (f) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.frequency.value = 220; lp.Q.value = 6; const g = ctx.createGain(); g.gain.value = 0.25; o.connect(lp).connect(g).connect(bus); o.start();
      const lfo = ctx.createOscillator(); lfo.frequency.value = 0.07; const lg = ctx.createGain(); lg.gain.value = 140; lfo.connect(lg).connect(lp.frequency); lfo.start(); };
    drone(36.71); drone(36.71 * 1.005); drone(55);
    const notes = [146.83, 174.61, 220, 261.63, 220, 174.61, 196, 233.08];
    let i = 0;
    const tick = () => {
      if (!this.ctx) return; const t = ctx.currentTime;
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = notes[i++ % notes.length] * (i % 16 < 8 ? 1 : 0.749);
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(2200, t); f.frequency.exponentialRampToValueAtTime(300, t + 0.25);
      const g = ctx.createGain(); g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.3);
      o.connect(f).connect(g); g.connect(bus); g.connect(delay); o.start(t); o.stop(t + 0.35);
      if (i % 8 === 0) { const k = ctx.createOscillator(); k.frequency.setValueAtTime(110, t); k.frequency.exponentialRampToValueAtTime(35, t + 0.3); const kg = ctx.createGain(); kg.gain.setValueAtTime(0.5, t); kg.gain.exponentialRampToValueAtTime(0.001, t + 0.4); k.connect(kg).connect(bus); k.start(t); k.stop(t + 0.45); }
      setTimeout(tick, 187.5);
    };
    tick();
  }
}
