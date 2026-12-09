// Sons sintetizados com WebAudio (nenhum arquivo para baixar). Volume cai com a distância.
export class Audio {
  constructor() { this.ctx = null; this.listener = { x: 0, y: 0, z: 0 }; this.alarmT = 0; this.groanT = 0; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.7; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate; this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  }
  vol(p, range = 60) {
    if (!p) return 1;
    const d = Math.hypot(p.x - this.listener.x, (p.y ?? 0) - this.listener.y, p.z - this.listener.z);
    if (!Number.isFinite(d)) return 0; // posição não finita (achado no MB1, intermitente): sem som em vez de exceção no WebAudio
    return Math.max(0, 1 - d / range) ** 1.5;
  }
  noise(dur, freq, q, gain, type = 'lowpass', attack = 0.005, rate = 1) {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = rate;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return f;
  }
  tone(dur, f0, f1, gain, type = 'sine') {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
  }
  swing() { if (!this.ctx) return; this.noise(0.18, 900, 1.5, 0.12, 'bandpass', 0.05, 1.5); }
  hit(p) { if (!this.ctx) return; const v = this.vol(p, 40); if (v < .02) return; this.noise(0.15, 500, 1, 0.6 * v); this.tone(0.12, 140, 60, 0.5 * v); }
  flesh(p) { if (!this.ctx) return; const v = this.vol(p, 40); if (v < .02) return; this.noise(0.22, 700, 2, 0.5 * v, 'lowpass', 0.002, 0.6); this.tone(0.15, 90, 40, 0.5 * v); }
  // k = força do tiro (armas-v2: barulho da arma / 100; silenciador ~0,3 = estalo curto e abafado). Sem k = pistola antiga.
  shot(k = 1) { if (!this.ctx) return; if (k < 0.45) { this.noise(0.12, 900 + 600 * k, 0.7, 0.35 + 0.5 * k); this.tone(0.06, 220, 90, 0.25); return; }
    this.noise(0.25 + 0.12 * k, 2500 - 400 * Math.max(0, k - 1), 0.7, Math.min(1.4, 1.1 * k)); this.tone(0.14 + 0.08 * k, 160 - 30 * Math.max(0, k - 1), 40, Math.min(1, 0.8 * k)); }
  empty() { if (!this.ctx) return; this.tone(0.04, 1800, 1500, 0.15, 'square'); }
  crumble(p, k = 1) { if (!this.ctx) return; const v = this.vol(p, 70) * k; if (v < .02) return; this.noise(0.6, 400, 0.8, 0.7 * v, 'lowpass', 0.01, 0.7); }
  collapse(p, k) { if (!this.ctx) return; const v = this.vol(p, 150); if (v < .02) return; this.noise(2.2, 220, 0.6, 1.0 * v * (0.5 + k), 'lowpass', 0.05, 0.5); this.tone(1.5, 50, 25, 0.6 * v); }
  crack(p) { if (!this.ctx) return; const v = this.vol(p, 80); if (v < .02) return; this.noise(0.9, 1200, 1, 0.6 * v, 'bandpass', 0.005, 0.8); }
  wood(p) { if (!this.ctx) return; const v = this.vol(p, 40); this.noise(0.25, 1100, 3, 0.6 * v, 'bandpass'); }
  metal(p) { if (!this.ctx) return; const v = this.vol(p, 60); if (v < .02) return; this.tone(0.5, 420, 380, 0.25 * v, 'triangle'); this.tone(0.4, 1130, 1100, 0.12 * v, 'triangle'); this.noise(0.1, 3000, 1, 0.3 * v, 'highpass'); }
  boom(p) { if (!this.ctx) return; const v = Math.max(0.15, this.vol(p, 300)); this.noise(2.5, 300, 0.5, 1.4 * v, 'lowpass', 0.003, 0.5); this.tone(1.2, 80, 20, 1.2 * v); }
  hurt() { if (!this.ctx) return; this.tone(0.25, 220, 110, 0.35, 'sawtooth'); this.noise(0.2, 600, 1, 0.3); }
  pickup() { if (!this.ctx) return; this.tone(0.1, 660, 660, 0.2, 'square'); setTimeout(() => this.tone(0.15, 990, 990, 0.18, 'square'), 90); }
  fuse() { if (!this.ctx) return; this.noise(0.3, 5000, 1, 0.15, 'highpass'); }
  alarm(p, dt) {
    if (!this.ctx) return; this.alarmT -= dt; if (this.alarmT > 0) return; this.alarmT = 0.5;
    const v = this.vol(p, 120); if (v < .02) return; this.tone(0.45, 900, 650, 0.25 * v, 'square');
  }
  groan(p) {
    if (!this.ctx) return; const v = this.vol(p, 30); if (v < .05) return;
    const c = this.ctx, t = c.currentTime, d = 0.6 + Math.random() * 0.8;
    const o = c.createOscillator(); o.type = 'sawtooth'; const f0 = 70 + Math.random() * 50;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + d);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 300; f.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 * v, t + 0.1); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(f); f.connect(g); g.connect(this.master); o.start(t); o.stop(t + d + 0.05);
  }
  glass(p) { if (!this.ctx) return; const v = this.vol(p, 50); if (v < .02) return; this.noise(0.5, 4500, 2, 0.5 * v, 'highpass', 0.002, 1.3); this.tone(0.3, 2600, 1900, 0.12 * v, 'triangle'); }
  breath(k) { if (!this.ctx) return; this.noise(0.45, 900, 0.8, 0.05 + 0.1 * k, 'bandpass', 0.15, 0.6); }
  door(p) { if (!this.ctx) return; const v = this.vol(p, 30); this.tone(0.35, 180, 120, 0.12 * v, 'sawtooth'); this.noise(0.2, 600, 2, 0.15 * v, 'bandpass'); }
  step(run) { if (!this.ctx) return; this.noise(0.08, run ? 400 : 300, 1, run ? 0.12 : 0.07); }
}
