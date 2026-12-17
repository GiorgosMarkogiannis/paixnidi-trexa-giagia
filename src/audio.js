// Sound effects generated in code with the Web Audio API (no files).
// There is no background music on purpose: only effects (kick, coins, glass...).
const safeGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const safeSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };

export class Sound {
  constructor() {
    this.ctx = null;
    this.muted = safeGet('tg_muted') === '1';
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
      case 'whine': // a sad little dog whimper (Sugar caught)
        this.tone(980, 0.32, { type: 'sine', vol: 0.12, slideTo: 640, attack: 0.03 });
        this.tone(920, 0.42, { type: 'sine', vol: 0.1, slideTo: 520, attack: 0.03, delay: 0.36 });
        break;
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
}
