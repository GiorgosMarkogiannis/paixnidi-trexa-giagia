// All sounds and music are generated in code with the Web Audio API (no files).
const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

// Melody in D "hijaz" (a Greek-sounding scale), semitones above D4. null = rest.
const MELODY = [
  7, 7, 5, 4, 5, 7, 8, 7,   5, 4, 1, 0, 1, 4, 5, null,
  7, 7, 8, 10, 8, 7, 5, 7,  4, 5, 4, 1, 0, null, null, null,
  12, 10, 8, 7, 8, 10, 12, null,  10, 8, 7, 5, 7, 8, 7, null,
  5, 7, 8, 7, 5, 4, 1, 4,   5, 4, 1, 4, 0, null, null, null,
];
const BASS_ROOTS = [0, 0, -2, 0, -7, -2, -7, 0]; // D D C D G C G D
const D4 = 293.66;

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = safeGet('tg_muted') === '1';
    this.musicOn = false;
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const c = (this.ctx = new AC());
      this.master = c.createGain();
      this.master.gain.value = this.muted ? 0 : 0.9;
      this.master.connect(c.destination);
      this.sfx = c.createGain();
      this.sfx.gain.value = 0.75;
      this.sfx.connect(this.master);
      this.mus = c.createGain();
      this.mus.gain.value = 0.2;
      this.mus.connect(this.master);
      const len = c.sampleRate;
      this.noise = c.createBuffer(1, len, c.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state !== 'running') {
      // iOS Safari: resume inside the gesture and play a silent buffer
      try {
        const p = this.ctx.resume();
        if (p && p.catch) p.catch(() => {});
        const s = this.ctx.createBufferSource();
        s.buffer = this.ctx.createBuffer(1, 1, 22050);
        s.connect(this.ctx.destination);
        s.start(0);
      } catch (e) { /* audio not allowed yet */ }
    }
  }

  setMuted(m) {
    this.muted = m;
    safeSet('tg_muted', m ? '1' : '0');
    if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.05);
  }

  tone(freq, dur, { type = 'sine', vol = 0.3, attack = 0.005, slideTo = null, delay = 0, dest = null } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(dest || this.sfx);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst(dur, { vol = 0.3, filter = 'bandpass', freq = 1000, q = 1, slideTo = null, delay = 0, attack = 0.003, dest = null } = {}) {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime + delay;
    const s = c.createBufferSource();
    s.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = filter;
    f.frequency.setValueAtTime(freq, t);
    f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(dest || this.sfx);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.05);
  }

  play(name) {
    if (!this.ctx || this.muted) return;
    switch (name) {
      case 'coin':
        this.tone(1318, 0.07, { type: 'square', vol: 0.09 });
        this.tone(1976, 0.14, { type: 'square', vol: 0.09, delay: 0.05 });
        break;
      case 'jump': this.tone(300, 0.18, { type: 'square', vol: 0.1, slideTo: 640 }); break;
      case 'roll': this.noiseBurst(0.28, { vol: 0.25, freq: 900, slideTo: 260, q: 0.8 }); break;
      case 'land': this.noiseBurst(0.07, { vol: 0.12, filter: 'lowpass', freq: 400 }); break;
      case 'lane': this.noiseBurst(0.09, { vol: 0.08, freq: 2200, q: 2 }); break;
      case 'kick':
        this.tone(170, 0.15, { type: 'sine', vol: 0.6, slideTo: 60 });
        this.noiseBurst(0.05, { vol: 0.25, freq: 2500, q: 0.7 });
        break;
      case 'break':
        this.noiseBurst(0.35, { vol: 0.5, filter: 'lowpass', freq: 2000, slideTo: 200 });
        this.tone(130, 0.2, { type: 'triangle', vol: 0.35, slideTo: 50 });
        break;
      case 'glass':
        for (let i = 0; i < 10; i++) {
          this.tone(2200 + Math.random() * 3800, 0.1 + Math.random() * 0.3, { type: 'sine', vol: 0.1, delay: Math.random() * 0.3 });
        }
        this.noiseBurst(0.45, { vol: 0.4, filter: 'highpass', freq: 2800 });
        break;
      case 'thud': this.tone(110, 0.18, { type: 'sine', vol: 0.5, slideTo: 50 }); break;
      case 'stumble':
        this.tone(230, 0.25, { type: 'sawtooth', vol: 0.12, slideTo: 90 });
        this.noiseBurst(0.15, { vol: 0.3, filter: 'lowpass', freq: 600 });
        break;
      case 'crash':
        this.noiseBurst(0.6, { vol: 0.6, filter: 'lowpass', freq: 1300, slideTo: 100 });
        this.tone(90, 0.5, { type: 'sine', vol: 0.6, slideTo: 35 });
        break;
      case 'bark': this.bark(0); this.bark(0.22); break;
      case 'bark1': this.bark(0); break;
      case 'powerup':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.14, { type: 'square', vol: 0.09, delay: i * 0.07 }));
        break;
      case 'whistle': this.tone(1500, 0.5, { type: 'sine', vol: 0.12, slideTo: 700 }); break;
      case 'whoosh': this.noiseBurst(0.45, { vol: 0.3, freq: 400, slideTo: 2600, q: 3 }); break;
      case 'slap':
        this.noiseBurst(0.12, { vol: 0.6, filter: 'highpass', freq: 1200 });
        this.tone(300, 0.08, { type: 'square', vol: 0.15, slideTo: 150 });
        break;
      case 'click': this.tone(800, 0.05, { type: 'square', vol: 0.07 }); break;
      default: break;
    }
  }

  bark(delay) {
    this.tone(560, 0.13, { type: 'sawtooth', vol: 0.16, slideTo: 250, delay, attack: 0.01 });
    this.noiseBurst(0.12, { vol: 0.22, freq: 950, q: 4, slideTo: 450, delay });
  }

  // ---------- music ----------
  startMusic() {
    if (!this.ctx || this.musicOn) return;
    this.musicOn = true;
    this.step = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.schedule(), 30);
  }
  stopMusic() {
    this.musicOn = false;
    clearInterval(this.timer);
  }
  schedule() {
    if (!this.ctx) return;
    const spb = 60 / 150 / 2; // eighth notes at 150 bpm
    while (this.nextTime < this.ctx.currentTime + 0.15) {
      this.playStep(this.step, this.nextTime);
      this.nextTime += spb;
      this.step = (this.step + 1) % MELODY.length;
    }
  }
  playStep(i, t) {
    const c = this.ctx;
    const bar = Math.floor(i / 8);
    const beat = i % 8;
    const n = MELODY[i];
    if (n !== null) this.pluck(D4 * Math.pow(2, n / 12), t);
    if (beat % 2 === 0) {
      const semis = BASS_ROOTS[bar] - 24 + (beat % 4 === 2 ? 7 : 0);
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'triangle';
      o.frequency.value = D4 * Math.pow(2, semis / 12);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g); g.connect(this.mus);
      o.start(t); o.stop(t + 0.35);
    }
    if (beat === 0 || beat === 4) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.frequency.setValueAtTime(140, t);
      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);
      g.gain.setValueAtTime(0.6, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
      o.connect(g); g.connect(this.mus);
      o.start(t); o.stop(t + 0.2);
    }
    if (beat % 2 === 1) {
      const s = c.createBufferSource();
      s.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 6500;
      const g = c.createGain();
      g.gain.setValueAtTime(0.18, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.04);
      s.connect(f); f.connect(g); g.connect(this.mus);
      s.start(t, Math.random() * 0.5); s.stop(t + 0.06);
    }
  }
  pluck(f, t) {
    const c = this.ctx;
    const g = c.createGain();
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(700, t + 0.2);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.22, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
    for (const det of [-6, 6]) {
      const o = c.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = f;
      o.detune.value = det;
      o.connect(lp);
      o.start(t);
      o.stop(t + 0.28);
    }
    lp.connect(g);
    g.connect(this.mus);
  }
}
