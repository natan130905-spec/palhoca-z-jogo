// historia-v1 — sons sintetizados (WebAudio, sem arquivos e sem créditos): arroto do Gordão, gemido grave, batida do carro,
// chiado do rádio, coração/zumbido da cena de abertura. Usa o mesmo contexto e as fontes 3D do audio.js (_fonte).
export class SonsHistoria {
  constructor(audio) { this.a = audio; }
  get ok() { return !!(this.a && this.a.ctx); }
  _dest(p, tipo, dur) { const A = this.a; return p && A._fonte ? (A._fonte(p, tipo, dur) || null) : A.master; }
  // arroto: voz grave serrilhada (75 → 48 Hz) com "gargarejo" (AM 14–22 Hz), formante passa-banda e ruído molhado; ~1,3 s
  arroto(p, forca = 1) {
    if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, dur = 1.25 * forca + 0.2, d = this._dest(p, 'zumbi', dur); if (!d) return;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(78, t); o.frequency.linearRampToValueAtTime(92, t + 0.15); o.frequency.exponentialRampToValueAtTime(46, t + dur);
    const am = c.createOscillator(); am.frequency.setValueAtTime(22, t); am.frequency.linearRampToValueAtTime(13, t + dur);
    const amg = c.createGain(); amg.gain.value = 0.45; am.connect(amg);
    const vca = c.createGain(); vca.gain.value = 0.55; amg.connect(vca.gain);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(260, t + dur); f.Q.value = 1.6;
    const f2 = c.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = 1400;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1.5 * forca, t + 0.06); g.gain.setValueAtTime(1.4 * forca, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(vca); vca.connect(f); f.connect(f2); f2.connect(g); g.connect(d);
    o.start(t); am.start(t); o.stop(t + dur + 0.05); am.stop(t + dur + 0.05);
    A.noise(dur * 0.9, 300, 0.9, 0.35 * forca, 'lowpass', 0.05, 0.6, d); // molhado
  }
  // barriga enchendo antes do arroto (ronco subindo)
  carga(p, dur = 1.1) {
    if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'zumbi', dur); if (!d) return;
    const o = c.createOscillator(); o.type = 'triangle'; o.frequency.setValueAtTime(55, t); o.frequency.linearRampToValueAtTime(95, t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + dur * 0.9); g.gain.linearRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(d); o.start(t); o.stop(t + dur + 0.05);
    A.noise(dur, 180, 2, 0.25, 'bandpass', dur * 0.8, 0.5, d);
  }
  gemidoGrande(p) {
    if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 1.6); if (!d) return;
    A.tone(1.4, 95 + Math.random() * 15, 60, 0.55, 'sawtooth', d); A.noise(1.2, 380, 1.4, 0.3, 'bandpass', 0.1, 0.5, d);
  }
  // Vovó: chinelo girando no ar (zunido), tapa de borracha, grito agudo de velha brava, resmungo
  zunido(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 0.5); if (!d) return; A.noise(0.45, 900, 3, 0.35, 'bandpass', 0.02, 0.9, d); A.noise(0.3, 1800, 4, 0.18, 'bandpass', 0.15, 0.8, d); }
  tapa(p, forca = 1) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 0.25); if (!d) return; A.noise(0.12, 2600, 0.8, 0.9 * forca, 'highpass', 0.001, 0.5, d); A.tone(0.08, 240, 120, 0.35 * forca, 'sine', d); }
  gritoVovo(p) {
    if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, dur = 1.1, d = this._dest(p, 'zumbi', dur); if (!d) return;
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(520, t); o.frequency.linearRampToValueAtTime(640, t + 0.25); o.frequency.exponentialRampToValueAtTime(300, t + dur);
    const vib = c.createOscillator(); vib.frequency.value = 7; const vg = c.createGain(); vg.gain.value = 25; vib.connect(vg); vg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1300; f.Q.value = 1.2;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.setValueAtTime(0.6, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(d); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05);
    A.noise(dur * 0.8, 2000, 1, 0.15, 'bandpass', 0.05, 0.6, d);
  }
  gemidoVovo(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 1.2); if (!d) return; A.tone(1.0, 240 + Math.random() * 30, 170, 0.35, 'sawtooth', d); A.noise(0.9, 900, 1.6, 0.15, 'bandpass', 0.1, 0.5, d); }
  pisada(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 0.3); if (!d) return; A.tone(0.25, 70, 35, 0.6, 'sine', d); A.noise(0.15, 250, 1, 0.3, 'lowpass', 0.004, 0.7, d); }
  // abertura
  motor(dur) { if (!this.ok) return null; const c = this.a.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.value = 48; f.type = 'lowpass'; f.frequency.value = 380; g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.22, t + 0.8);
    g.gain.setValueAtTime(0.22, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.001, t + dur); o.connect(f); f.connect(g); g.connect(this.a.master); o.start(t); o.stop(t + dur + 0.1); return o; }
  freada() { if (!this.ok) return; this.a.noise(0.9, 2600, 6, 0.35, 'bandpass', 0.05, 1.2); }
  batida() { if (!this.ok) return; const A = this.a; A.noise(1.4, 500, 0.7, 1.3, 'lowpass', 0.002, 0.6); A.tone(0.6, 90, 30, 1.0, 'sine'); A.noise(0.8, 4200, 1.5, 0.45, 'highpass', 0.01, 1.1); // vidro
    setTimeout(() => A.ctx && A.tone(2.8, 1480, 1475, 0.05, 'sine'), 400); } // zumbido no ouvido
  coracao() { if (!this.ok) return; const A = this.a; A.tone(0.12, 60, 40, 0.6, 'sine'); setTimeout(() => A.ctx && A.tone(0.1, 55, 38, 0.45, 'sine'), 230); }
  chiado(dur = 0.6) { if (!this.ok) return; this.a.noise(dur, 2400, 0.6, 0.12, 'bandpass', 0.02, 1); }
  bip() { if (!this.ok) return; this.a.tone(0.08, 1150, 1150, 0.12, 'square'); setTimeout(() => this.a.ctx && this.a.tone(0.12, 1550, 1550, 0.1, 'square'), 110); }
  corte(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 0.3); if (!d) return; A.noise(0.25, 900, 1.2, 0.55, 'lowpass', 0.002, 0.7, d); A.tone(0.18, 160, 70, 0.4, 'sine', d); }
  // historia-v3 (chefes-1) — Tiozão: grito grosso, chiado de brasa; Motoboy: buzina "fom fom", ronco de moto, pancada;
  // Locutor: microfonia e voz de alto-falante (sílabas serrilhadas, faixa estreita, distorcida — sem palavras reais)
  gritoTiozao(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 1.1); if (!d) return; A.tone(1.0, 160, 95, 0.6, 'sawtooth', d); A.noise(0.9, 700, 1.2, 0.3, 'bandpass', 0.05, 0.6, d); }
  chiadoFogo(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 0.7); if (!d) return; A.noise(0.6, 3500, 0.7, 0.35, 'highpass', 0.01, 0.8, d); A.noise(0.4, 900, 2, 0.2, 'bandpass', 0.02, 0.6, d); }
  buzina(p) { if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'zumbi', 0.8); if (!d) return;
    for (const [t0, du] of [[0, 0.16], [0.24, 0.32]]) for (const f of [415, 520]) { const o = c.createOscillator(), g = c.createGain(); o.type = 'square'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + t0); g.gain.linearRampToValueAtTime(0.18, t + t0 + 0.01); g.gain.setValueAtTime(0.18, t + t0 + du); g.gain.linearRampToValueAtTime(0, t + t0 + du + 0.02);
      o.connect(g); g.connect(d); o.start(t + t0); o.stop(t + t0 + du + 0.05); } }
  ronco(p, dur = 1.7) { if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'zumbi', dur); if (!d) return;
    const o = c.createOscillator(), am = c.createOscillator(), ag = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(190, t + dur * 0.8); am.frequency.value = 38; ag.gain.value = 0.3; am.connect(ag); ag.connect(g.gain);
    f.type = 'lowpass'; f.frequency.value = 1100; g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.5, t + 0.1); g.gain.setValueAtTime(0.45, t + dur - 0.2); g.gain.linearRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(d); o.start(t); am.start(t); o.stop(t + dur + 0.05); am.stop(t + dur + 0.05); }
  pancada(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 0.5); if (!d) return; A.tone(0.35, 110, 40, 0.9, 'sine', d); A.noise(0.35, 700, 0.8, 0.8, 'lowpass', 0.002, 0.7, d); A.noise(0.2, 3000, 1, 0.3, 'highpass', 0.005, 0.8, d); }
  microfonia(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', 1.0); if (!d) return; A.tone(0.9, 2650, 2900, 0.09, 'sine', d); }
  megafone(p, dur = 2) {
    if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'zumbi', dur + 0.3); if (!d) return;
    const o = c.createOscillator(); o.type = 'sawtooth'; const ws = c.createWaveShaper(), cur = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; cur[i] = Math.tanh(x * 4); } ws.curve = cur;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 1.8;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 450;
    const fm = c.createBiquadFilter(); fm.type = 'peaking'; fm.gain.value = 10; fm.Q.value = 4;
    const g = c.createGain(); g.gain.setValueAtTime(0, t);
    // sílabas: altura e "vogal" (formante) mudando, como um anúncio gritado
    const n = Math.round(dur / 0.19); let tt = t;
    for (let k = 0; k < n; k++) { const du = 0.12 + Math.random() * 0.1, f0 = 190 + Math.random() * 70 + (k % 4 === 3 ? 60 : 0);
      o.frequency.setValueAtTime(f0, tt); o.frequency.linearRampToValueAtTime(f0 * (k === n - 1 ? 0.7 : 0.92), tt + du);
      fm.frequency.setValueAtTime([700, 1100, 1800, 900, 2400][k % 5], tt);
      g.gain.setValueAtTime(0.0, tt); g.gain.linearRampToValueAtTime(0.55, tt + 0.02); g.gain.setValueAtTime(0.5, tt + du - 0.03); g.gain.linearRampToValueAtTime(0.0, tt + du);
      tt += du + 0.03 + (k % 4 === 3 ? 0.12 : 0); }
    o.connect(fm); fm.connect(ws); ws.connect(bp); bp.connect(hp); hp.connect(g); g.connect(d); o.start(t); o.stop(tt + 0.05);
    A.noise(tt - t, 1600, 0.8, 0.05, 'bandpass', 0.02, 1, d); // chiado do alto-falante
  }
  // historia-v3 (chefes-2): voz curta sintetizada (sílabas com altura e "vogal"), sem palavras reais gravadas
  _voz(p, sil, { dist = 1.5, vol = 0.5, bp = 1100 } = {}) {
    if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, dur = sil.reduce((s, x) => s + x[0] + 0.03, 0), d = this._dest(p, 'zumbi', dur + 0.2); if (!d) return;
    const o = c.createOscillator(); o.type = 'sawtooth'; const fm = c.createBiquadFilter(); fm.type = 'peaking'; fm.gain.value = 12; fm.Q.value = 3;
    const ws = c.createWaveShaper(), cur = new Float32Array(256); for (let i = 0; i < 256; i++) cur[i] = Math.tanh((i / 128 - 1) * dist); ws.curve = cur;
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = bp; f.Q.value = 0.9; const g = c.createGain(); g.gain.setValueAtTime(0, t);
    let tt = t; for (const [du, f0, f1, form] of sil) { o.frequency.setValueAtTime(f0, tt); o.frequency.linearRampToValueAtTime(f1, tt + du); fm.frequency.setValueAtTime(form, tt);
      g.gain.setValueAtTime(0, tt); g.gain.linearRampToValueAtTime(vol, tt + 0.02); g.gain.setValueAtTime(vol * 0.9, tt + du - 0.03); g.gain.linearRampToValueAtTime(0, tt + du); tt += du + 0.03; }
    o.connect(fm); fm.connect(ws); ws.connect(f); f.connect(g); g.connect(d); o.start(t); o.stop(tt + 0.05);
  }
  passagem(p) { this._voz(p, [[0.12, 230, 240, 800], [0.14, 250, 260, 1900], [0.42, 330, 210, 1100]], { dist: 2.5, vol: 0.6 }); }
  aloha(p) { this._voz(p, [[0.16, 200, 220, 900], [0.14, 240, 250, 700], [0.38, 260, 170, 1000]], { dist: 1.8, vol: 0.5 }); }
  risada(p) { this._voz(p, [[0.1, 260, 250, 1200], [0.1, 280, 260, 1200], [0.1, 270, 250, 1200], [0.16, 300, 220, 1200]], { dist: 2, vol: 0.35 }); }
  rede(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 0.5); if (!d) return; A.noise(0.35, 1400, 0.6, 0.45, 'bandpass', 0.005, 0.8, d); A.noise(0.25, 300, 1, 0.3, 'lowpass', 0.01, 0.7, d); }
  onda(p, dur = 2.6) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', dur); if (!d) return; A.noise(dur, 700, 0.5, 0.35, 'lowpass', 0.3, 0.8, d); A.noise(dur * 0.8, 2500, 0.7, 0.12, 'bandpass', 0.4, 0.7, d); }
}
