// historia-v1 — sons sintetizados (WebAudio, sem arquivos e sem créditos): arroto do Gordão, gemido grave, batida do carro,
// chiado do rádio, coração/zumbido da cena de abertura. Usa o mesmo contexto e as fontes 3D do audio.js (_fonte).
// integracao-7 — VOZES GRAVADAS (Higgsfield seed_audio, 2026-12-17; docs/etapa4/RECURSOS.md): Osni (8 falas, ferido, "Socorro!") e a
// notícia do rádio do carro (locutor). Arquivos em sons/voz/*.ogg (mono). Baixados na tela "Montando a cidade…" quando a abertura/o
// Osni vão acontecer (preBaixarHistoria em historia.js); decodificados quando o contexto de áudio existe. Se um arquivo falhar,
// quem chama volta para a voz sintetizada (sílabas) de antes.
export const VOZES_OSNI = ['osni_0', 'osni_1', 'osni_2', 'osni_3', 'osni_4', 'osni_5', 'osni_6', 'osni_7', 'osni_ferido'];
export const VOZES_INTRO = ['radio_noticia', 'osni_socorro'];
const VOZ_BASE = 'sons/voz/', _baixa = new Map();
export function baixarVoz(n) {
  if (!_baixa.has(n)) _baixa.set(n, fetch(VOZ_BASE + n + '.ogg').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); }));
  return _baixa.get(n);
}
export function baixarVozes(ns) { return Promise.all(ns.map((n) => baixarVoz(n).catch(() => null))); }
export class SonsHistoria {
  constructor(audio) { this.a = audio; this.vozBuf = {}; this.vozErro = {}; this._vozP = {}; this._canal = {}; }
  // baixa (se preciso) e decodifica; erro fica marcado (vozFalhou) → voz sintetizada
  carregarVozes(ns) {
    if (!this.ok) return Promise.resolve();
    return Promise.all(ns.map((n) => this._vozP[n] || (this._vozP[n] = baixarVoz(n)
      .then((b) => new Promise((ok, falha) => this.a.ctx.decodeAudioData(b.slice(0), ok, falha))) // cópia: o original fica para outro contexto (captura)
      .then((buf) => { this.vozBuf[n] = buf; }, (e) => { this.vozErro[n] = true; console.warn('voz indisponível (fica a sintetizada):', n, e && e.message || e); }))));
  }
  vozPronta(n) { return !!this.vozBuf[n]; }
  vozFalhou(n) { return !!this.vozErro[n]; }
  // toca a voz gravada n no ponto p (som 3D; longe/sem ponto = sem posição). canal: a anterior do mesmo canal para (fade curto).
  // Devolve { dur, ini, parar(seg) } ou null (arquivo ainda não pronto / falhou: quem chama usa a sintetizada).
  voz(n, p, op = {}) {
    const buf = this.ok && this.vozBuf[n]; if (!buf) return null;
    const A = this.a, c = A.ctx, t = c.currentTime;
    if (op.canal) this.pararCanal(op.canal);
    let d = p && A._fonte ? A._fonte(p, op.tipo || 'voz', buf.duration) : null; if (!d) d = A.master;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; g.gain.value = op.ganho ?? 1; s.connect(g); g.connect(d); s.start(t);
    const h = { dur: buf.duration, ini: t, fonte: s, parado: false,
      parar: (seg = 0.08) => { if (h.parado) return; h.parado = true; try { const T = c.currentTime; g.gain.cancelScheduledValues(T); g.gain.setValueAtTime(g.gain.value, T); g.gain.linearRampToValueAtTime(0, T + seg); s.stop(T + seg + 0.02); } catch (e) {} } };
    s.onended = () => { h.parado = true; if (op.canal && this._canal[op.canal] === h) this._canal[op.canal] = null; };
    if (op.canal) this._canal[op.canal] = h;
    return h;
  }
  pararCanal(k, seg) { const h = this._canal[k]; if (h) { h.parar(seg); this._canal[k] = null; } }
  // rádio do carro: a voz passa por um "alto-falante" (passa-alta 380 Hz, passa-baixa 3,2 kHz, médio realçado, saturação leve)
  // com chiado/estalos baixos por baixo. Sem posição (é o rádio de dentro do carro da câmera). Devolve o mesmo que voz() ou null.
  vozRadio(n, op = {}) {
    const buf = this.ok && this.vozBuf[n]; if (!buf) return null;
    const A = this.a, c = A.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = buf;
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 380; hp.Q.value = 0.8;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200; lp.Q.value = 0.9;
    const pk = c.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = 1700; pk.Q.value = 1.1; pk.gain.value = 5;
    const ws = c.createWaveShaper(), cur = new Float32Array(256); for (let i = 0; i < 256; i++) cur[i] = Math.tanh((i / 128 - 1) * 1.6) / Math.tanh(1.6); ws.curve = cur;
    const g = c.createGain(); g.gain.value = op.ganho ?? 0.75;
    s.connect(hp); hp.connect(lp); lp.connect(pk); pk.connect(ws); ws.connect(g); g.connect(A.master);
    // chiado de fundo + estalos (buffer próprio de 2 s em laço: chiado fraco filtrado + cliques esparsos)
    if (!this._estalos) { const n2 = c.sampleRate * 2, b = c.createBuffer(1, n2, c.sampleRate), d = b.getChannelData(0); let k = 0;
      for (let i = 0; i < n2; i++) { d[i] = (Math.random() * 2 - 1) * 0.06; if (k > 0) { d[i] += (Math.random() * 2 - 1) * 0.6 * (k / 40); k--; } else if (Math.random() < 9 / c.sampleRate) k = 20 + (Math.random() * 40 | 0); }
      this._estalos = b; }
    const ns = c.createBufferSource(); ns.buffer = this._estalos; ns.loop = true; const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 2600; nf.Q.value = 0.7;
    const ng = c.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(op.chiado ?? 0.12, t + 0.15); ns.connect(nf); nf.connect(ng); ng.connect(A.master);
    s.start(t); ns.start(t); const fim = t + buf.duration; ng.gain.setValueAtTime(op.chiado ?? 0.12, fim); ng.gain.linearRampToValueAtTime(0, fim + 0.05); ns.stop(fim + 0.1);
    const h = { dur: buf.duration, ini: t, parado: false,
      parar: (seg = 0.1) => { if (h.parado) return; h.parado = true; try { const T = c.currentTime; for (const x of [g, ng]) { x.gain.cancelScheduledValues(T); x.gain.setValueAtTime(x.gain.value, T); x.gain.linearRampToValueAtTime(0, T + seg); } s.stop(T + seg + 0.02); ns.stop(T + seg + 0.02); } catch (e) {} } };
    s.onended = () => { h.parado = true; };
    return h;
  }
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
  // ---------------------------------------------------------------- intro-v1: abertura viva e Osni (Prefeitura)
  // motor do carro com giro controlável: devolve { giro(0..1), parar() }
  motorVivo() {
    if (!this.ok) return { giro() {}, parar() {} }; const c = this.a.ctx, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = 42; o2.frequency.value = 21; f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2;
    const g2 = c.createGain(); g2.gain.value = 0.35; g.gain.setValueAtTime(0.001, t); g.gain.linearRampToValueAtTime(0.2, t + 0.6);
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(this.a.master); o.start(t); o2.start(t);
    return { giro(k) { const T = c.currentTime, fr = 38 + 70 * k; o.frequency.setTargetAtTime(fr, T, 0.15); o2.frequency.setTargetAtTime(fr / 2, T, 0.15); f.frequency.setTargetAtTime(330 + 500 * k, T, 0.2); },
      parar(seg = 0.15) { const T = c.currentTime; g.gain.cancelScheduledValues(T); g.gain.setValueAtTime(g.gain.value, T); g.gain.linearRampToValueAtTime(0.0001, T + seg); o.stop(T + seg + 0.05); o2.stop(T + seg + 0.05); } };
  }
  // locutor no rádio do carro: sílabas de voz masculina, faixa estreita (sem palavras reais; o texto vai na tela)
  locutor(dur) { const sil = []; let s = 0; while (s < dur) { const du = 0.09 + Math.random() * 0.12, f0 = 115 + Math.random() * 35; sil.push([du, f0, f0 * (0.85 + Math.random() * 0.2), [650, 1100, 1700, 900, 2300, 500][sil.length % 6]]); s += du + 0.03 + (sil.length % 5 === 4 ? 0.18 : 0); if (sil.length % 5 === 4) sil.push([0.12, 1, 1, 500]); }
    this._voz(null, sil, { dist: 1.4, vol: 0.32, bp: 1500 }); this.chiado(dur * 0.9); }
  // grito de gente (positional): fem = agudo
  grito(p, fem = true, dur = 0.9) { if (!this.ok) return; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'alarme', dur + 0.1); if (!d) return;
    const f0 = fem ? 720 + Math.random() * 120 : 380 + Math.random() * 60, o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f0 * 0.8, t); o.frequency.linearRampToValueAtTime(f0, t + 0.12); o.frequency.linearRampToValueAtTime(f0 * 0.75, t + dur);
    const vib = c.createOscillator(); vib.frequency.value = 9; const vg = c.createGain(); vg.gain.value = f0 * 0.04; vib.connect(vg); vg.connect(o.frequency);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fem ? 1500 : 900; f.Q.value = 1.4; const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.7, t + 0.05); g.gain.setValueAtTime(0.6, t + dur * 0.7); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(f); f.connect(g); g.connect(d); o.start(t); vib.start(t); o.stop(t + dur + 0.05); vib.stop(t + dur + 0.05); A.noise(dur * 0.7, 2500, 1, 0.12, 'bandpass', 0.03, 0.7, d); }
  // sirene ao longe (sobe e desce), volume 0..1; devolve parar()
  sirene(dur = 14, vol = 0.12) { if (!this.ok) return () => {}; const c = this.a.ctx, t = c.currentTime, o = c.createOscillator(), lfo = c.createOscillator(), lg = c.createGain(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = 'triangle'; o.frequency.value = 760; lfo.frequency.value = 0.55; lg.gain.value = 230; lfo.connect(lg); lg.connect(o.frequency); f.type = 'lowpass'; f.frequency.value = 1600;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.4, t + 2); g.gain.linearRampToValueAtTime(vol, t + dur * 0.7); g.gain.linearRampToValueAtTime(0.0001, t + dur);
    o.connect(f); f.connect(g); g.connect(this.a.master); o.start(t); lfo.start(t); o.stop(t + dur + 0.1); lfo.stop(t + dur + 0.1);
    return (seg = 0.4) => { try { const T = c.currentTime; g.gain.cancelScheduledValues(T); g.gain.setValueAtTime(g.gain.value, T); g.gain.linearRampToValueAtTime(0.0001, T + seg); o.stop(T + seg + 0.05); lfo.stop(T + seg + 0.05); } catch (e) {} }; }
  // buzina presa (carro batido): som contínuo até parar()
  buzinaPresa(p, dur = 6) { if (!this.ok) return () => {}; const A = this.a, c = A.ctx, t = c.currentTime, d = this._dest(p, 'alarme', dur); if (!d) return () => {}; const os = [], g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.16, t + 0.03); g.gain.setValueAtTime(0.16, t + dur - 0.1); g.gain.linearRampToValueAtTime(0, t + dur);
    for (const fr of [410, 512]) { const o = c.createOscillator(); o.type = 'square'; o.frequency.value = fr; o.connect(g); o.start(t); o.stop(t + dur + 0.05); os.push(o); } g.connect(d);
    return () => { try { const T = c.currentTime; g.gain.cancelScheduledValues(T); g.gain.setValueAtTime(0, T); for (const o of os) o.stop(T + 0.05); } catch (e) {} }; }
  // carro passando (zuuum)
  passa(p) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', 1.4); if (!d) return; A.noise(1.3, 600, 0.8, 0.45, 'bandpass', 0.6, 0.9, d); A.tone(1.2, 95, 60, 0.25, 'sawtooth', d); }
  pneu(p, dur = 1.2) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'impacto', dur + 0.1) || A.master; A.noise(dur, 2300, 7, 0.4, 'bandpass', 0.05, 1.1, d); A.noise(dur * 0.8, 3400, 5, 0.18, 'bandpass', 0.05, 1.0, d); }
  // Osni: fala sintetizada (sílabas no ritmo da frase) — voz média, um pouco rouca; grito "Socorro!" mais alto
  osni(p, txt) { const n = Math.max(3, Math.min(26, Math.round((txt || '').length / 3.2))), sil = [];
    for (let k = 0; k < n; k++) { const f0 = 150 + Math.random() * 45 + (k === 0 ? 20 : 0); sil.push([0.08 + Math.random() * 0.09, f0, f0 * (k === n - 1 ? 0.78 : 0.95), [750, 1200, 1900, 950, 2300, 600][(k * 7) % 6]]); if (k % 6 === 5) sil.push([0.1, 1, 1, 500]); }
    this._voz(p, sil, { dist: 1.6, vol: 0.42, bp: 1250 }); }
  socorro(p) { this._voz(p, [[0.16, 260, 300, 900], [0.16, 300, 320, 1500], [0.5, 340, 250, 1100]], { dist: 2.2, vol: 0.75, bp: 1200 }); }
  onda(p, dur = 2.6) { if (!this.ok) return; const A = this.a, d = this._dest(p, 'zumbi', dur); if (!d) return; A.noise(dur, 700, 0.5, 0.35, 'lowpass', 0.3, 0.8, d); A.noise(dur * 0.8, 2500, 0.7, 0.12, 'bandpass', 0.4, 0.7, d); }
}
