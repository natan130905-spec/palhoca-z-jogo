// Sons sintetizados com WebAudio (e, maos-v24, amostras dos tiros em sons/armas quando carregam). Volume cai com a distância.
// maos-v24 — TIRO DE VERDADE: cada disparo = estalo (agudo, curtíssimo) + corpo grave (queda de tom) + sopro (ruído grave) + cauda,
// diferente por CALIBRE (9 mm, .38, .45, 12, 5,56, 7,62), com ECO por ambiente (rua: eco que volta e cauda longa; dentro de casa: seco,
// reflexões curtas). Os tiros passam por um compressor (encorpa) e TUDO sai por um limitador + saturação suave (nunca estoura no celular).
// A mesma montagem roda num OfflineAudioContext no teste (test/armas2/som.mjs: pico sem clipping, volume maior que antes, cauda por ambiente).
export const PERFIL_TIRO = {
  //       estalo: [Hz do passa-alta, ganho, duração s]  corpo: [Hz início, Hz fim, duração s, ganho]  sopro: [Hz passa-baixa, duração s, ganho]  cauda: ×
  '9mm': { estalo: [3200, 0.85, 0.012], corpo: [175, 55, 0.11, 0.85], sopro: [950, 0.09, 0.85], cauda: 1.0 },
  '38':  { estalo: [2600, 0.9, 0.015], corpo: [140, 45, 0.15, 0.95], sopro: [780, 0.12, 0.95], cauda: 1.1 },
  '45':  { estalo: [2200, 0.8, 0.016], corpo: [118, 40, 0.17, 1.0], sopro: [650, 0.14, 1.0], cauda: 1.15 },
  '12':  { estalo: [1500, 0.7, 0.022], corpo: [88, 30, 0.3, 1.1], sopro: [430, 0.26, 1.2], cauda: 1.4 },
  '556': { estalo: [4300, 1.0, 0.01], corpo: [165, 52, 0.12, 0.75], sopro: [1250, 0.11, 0.95], cauda: 1.3 },
  '762': { estalo: [3400, 1.0, 0.013], corpo: [108, 34, 0.22, 1.05], sopro: [820, 0.19, 1.1], cauda: 1.8 },
};
export const AMBIENTE_TIRO = { rua: { eco: 0.5, atraso: 0.14, retorno: 0.38, corte: 1700, cauda: 0.95 }, dentro: { eco: 0.32, atraso: 0.028, retorno: 0.3, corte: 2600, cauda: 0.22 } };
function curvaSuave(n = 2048) { const c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; c[i] = Math.abs(x) < 0.7 ? x : Math.sign(x) * (0.7 + 0.29 * Math.tanh((Math.abs(x) - 0.7) / 0.29)); } return c; }
// saída comum: dest ← saturação suave ← limitador ← (entrada); tiros: entrada ← makeup ← compressor ← barramento; ecos (rua/dentro): atraso com retorno e passa-baixa
export function montaSaida(c, dest) {
  const lim = c.createDynamicsCompressor(); lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.09;
  const sat = c.createWaveShaper(); sat.curve = curvaSuave(); lim.connect(sat); sat.connect(dest);
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -20; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.002; comp.release.value = 0.16;
  const mk = c.createGain(); mk.gain.value = 2.0; comp.connect(mk); mk.connect(lim);
  const eco = {};
  for (const [nome, A] of Object.entries(AMBIENTE_TIRO)) {
    const ent = c.createGain(), d = c.createDelay(0.5), fb = c.createGain(), lp = c.createBiquadFilter();
    d.delayTime.value = A.atraso; fb.gain.value = A.retorno; lp.type = 'lowpass'; lp.frequency.value = A.corte;
    ent.connect(d); d.connect(lp); lp.connect(fb); fb.connect(d); lp.connect(comp); eco[nome] = ent;
  }
  return { entrada: lim, tiros: comp, eco };
}
// um tiro no tempo t: k = força (barulho/100; < 0,45 = com silenciador), op = { cal, amb }
export function montaTiro(c, S, ruido, t, k, op = {}) {
  const P = PERFIL_TIRO[op.cal] || PERFIL_TIRO['9mm'], A = AMBIENTE_TIRO[op.amb] || AMBIENTE_TIRO.rua, sil = k < 0.45, g = Math.min(1.25, sil ? 0.22 : k);
  const env = (no, pico, ataque, dur, alvo = S.tiros) => { const G = c.createGain(); G.gain.setValueAtTime(0, t); G.gain.linearRampToValueAtTime(pico, t + ataque);
    G.gain.setTargetAtTime(0, t + ataque, dur / 3); no.connect(G); G.connect(alvo); return G; };
  const ruidoF = (tipo, f, q, rate = 1) => { const b = c.createBufferSource(); b.buffer = ruido; b.playbackRate.value = rate; const F = c.createBiquadFilter(); F.type = tipo; F.frequency.value = f; F.Q.value = q; b.connect(F); b.start(t, Math.random() * 0.5); b.stop(t + 2.2); return F; };
  // maos-v24: com amostra gravada (op.soCauda) o estalo/corpo/sopro vêm do arquivo; a síntese faz só a cauda e o eco do ambiente
  if (!op.soCauda) {
  // estalo (a onda de choque da boca do cano): ruído agudo de poucos ms; com silenciador quase some
  env(ruidoF('highpass', P.estalo[0] * (sil ? 0.4 : 1), 0.7), P.estalo[1] * g * (sil ? 0.25 : 1), 0.0006, P.estalo[2]);
  // corpo grave: senoide caindo de tom + um harmônico triangular (o "soco" no peito)
  const o = c.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(P.corpo[0], t); o.frequency.exponentialRampToValueAtTime(P.corpo[1], t + P.corpo[2]);
  env(o, P.corpo[3] * g, 0.002, P.corpo[2] * 0.9); o.start(t); o.stop(t + P.corpo[2] * 3 + 0.1);
  const o2 = c.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(P.corpo[0] * 1.6, t); o2.frequency.exponentialRampToValueAtTime(P.corpo[1] * 1.6, t + P.corpo[2] * 0.7);
  env(o2, 0.3 * P.corpo[3] * g, 0.002, P.corpo[2] * 0.7); o2.start(t); o2.stop(t + P.corpo[2] * 2 + 0.1);
  // sopro (gases saindo): ruído grave mais longo
  env(ruidoF('lowpass', P.sopro[0] * (sil ? 0.6 : 1), 0.8, 0.8), P.sopro[2] * g, 0.003, P.sopro[1] * (sil ? 0.7 : 1));
  }
  // cauda do ambiente + envio para o eco (rua: volta 140 ms depois e vai sumindo; dentro: reflexões curtas e secas)
  if (!op.semCauda) { const cauda = ruidoF('lowpass', 900 + 300 * P.cauda, 0.6, 0.7); // v25: com gravação real na rua a cauda já vem no arquivo
    env(cauda, 0.22 * g * P.cauda * (sil ? 0.4 : 1), 0.01, A.cauda * P.cauda); }
  const envio = c.createGain(); envio.gain.value = A.eco * (sil ? 0.3 : 1) * (op.ecoK ?? 1); env(ruidoF('bandpass', 1200, 0.8), 0.9 * g, 0.001, 0.05, envio); envio.connect(S.eco[op.amb] ? S.eco[op.amb] : S.eco.rua);
}
// maos-v24: amostras gravadas dos tiros (game/sons/armas, feitas pelo agente de assets: ogg opus mono, pico -1 dBFS). Cada arma sorteia uma
// das variações; se o arquivo não carregar (navegador sem opus, offline), fica a síntese de cima. Ação/ferrolho, gatilho vazio e troca de pente idem.
// maos-v25: gravações reais CC0 (Freesound) montadas em camadas — game/sons/reais (tools/armas2/sons_reais.py; LICENCAS.md lá)
const R_ = (n, k) => Array.from({ length: k }, (_, i) => 'reais/' + n + '_' + (i + 1));
export const SONS_ARMA = {
  pistola_9: R_('pistola_9', 4), pistola_compacta: R_('pistola_compacta', 3), pistola_45: R_('pistola_45', 3), revolver_38: R_('revolver_38', 4),
  submetralhadora: R_('submetralhadora', 3), escopeta_bomba: R_('escopeta_bomba', 3), escopeta_dupla: R_('escopeta_dupla', 2), carabina: R_('carabina', 2),
  fuzil_ferrolho: R_('fuzil_ferrolho', 3), fuzil_precisao: R_('fuzil_precisao', 2) };
// os antigos (IA, maos-v24) ficam para comparação (audio.somIA = true) e como reserva se um arquivo real não carregar
export const SONS_ARMA_IA = {
  pistola_9: ['pistola_a', 'pistola_b', 'pistola_c', 'pistola_d'], pistola_compacta: ['pistola_compacta', 'pistola_c'], pistola_45: ['pistola_45'],
  revolver_38: ['revolver_38_a', 'revolver_38_b'], submetralhadora: ['submetralhadora_a', 'submetralhadora_b'],
  escopeta_bomba: ['escopeta_bomba_a', 'escopeta_bomba_b', 'escopeta_bomba_c'], escopeta_dupla: ['escopeta_dupla'],
  carabina: ['carabina_a', 'carabina_b'], fuzil_ferrolho: ['fuzil_ferrolho'], fuzil_precisao: ['fuzil_precisao'] };
export const SONS_ACAO = { bomba: R_('bomba', 3), ferrolho: R_('ferrolho_fecha', 2), pente: R_('pente_entra', 2), vazio: R_('vazio', 2), // v25: reais
  pente_sai: R_('pente_sai', 2), pente_entra: R_('pente_entra', 2), ferrolho_solta: R_('ferrolho_solta', 3), pente_fuzil_sai: R_('pente_fuzil_sai', 3),
  pente_fuzil_entra: R_('pente_fuzil_entra', 3), ferrolho_fuzil: R_('ferrolho_fuzil', 3), cartucho_entra: R_('cartucho_entra', 2), ferrolho_abre: R_('ferrolho_abre', 2),
  ferrolho_fecha: R_('ferrolho_fecha', 2), capsulas_tambor: 'reais/capsulas_tambor', coronhada: R_('coronhada', 3), bala_entra: R_('bala_entra', 2), vazio_fuzil: R_('vazio_fuzil', 2),
  // maos-v24 (assets v27): sons das peças — pente de arma longa, revólver (tambor/cão), ferrolho preso aberto, engasgo e destravar, canos da dupla
  pente_fuzil: R_('pente_fuzil_entra', 3), tambor_abrir: 'tambor_abrir', tambor_fechar: 'tambor_fechar', tambor_girar: 'reais/tambor_girar',
  cao: R_('cao', 2), trava: ['ferrolho_trava_aberto_b'], engasgo: 'engasgo_clique', destravar: 'destravar', dupla_abrir: 'dupla_abrir', dupla_fechar: 'dupla_fechar' };
// maos-v24 (v27): cápsula no chão por piso (latão / cartucho de escopeta) e cauda gravada da rua (eco limpo)
export const SONS_CAPSULA = { asfalto: [...R_('capsula_concreto', 4), ...R_('capsula_fuzil', 2)], piso: ['capsula_piso_a', 'capsula_piso_b', 'capsula_piso_c'],
  madeira: ['capsula_madeira_a', 'capsula_madeira_b', 'capsula_madeira_c'], escopeta_asfalto: ['reais/capsula_escopeta', 'capsula_escopeta_asfalto_a'],
  escopeta_madeira: ['capsula_escopeta_madeira_a', 'capsula_escopeta_madeira_b'] };
export const SONS_CAUDA_RUA = ['cauda_rua_limpa_a', 'cauda_rua_limpa_b'];
// maos-v25 — ÁUDIO 3D (som posicional). O ouvinte (AudioListener) segue a câmera a cada quadro (posição, frente e cima). Cada som do
// mundo passa por: ganho/passa-baixa de OCLUSÃO (parede entre a fonte e o ouvinte: −6 dB e 900 Hz) → PannerNode (HRTF nas
// MAX_HRTF fontes mais próximas tocando, 'equalpower' nas outras, para não pesar no Redmi) → mestre, com um envio para a
// REVERBERAÇÃO do ambiente (rua: longa com eco; dentro: curta e seca — a mesma detecção do eco do tiro). Distância: modelo 'inverse'
// com refDistance/rolloff por tipo (PERFIL_3D). Sons do próprio jogador (tiro, recarga, passos) não passam pelo panner: centrados,
// a arma um pouco à direita (StereoPanner +0,12). Sem Doppler. Toda mudança de AudioParam usa a hora do contexto (vale no OfflineAudioContext da captura).
export const PERFIL_3D = { tiro: { ref: 8, rol: 1, max: 400 }, impacto: { ref: 2, rol: 1.2, max: 60 }, capsula: { ref: 1, rol: 1.5, max: 25 }, explosao: { ref: 12, rol: 0.8, max: 600 },
  porta: { ref: 2, rol: 1.1, max: 50 }, destruicao: { ref: 4, rol: 1, max: 160 }, zumbi: { ref: 1.6, rol: 1.3, max: 35 }, alarme: { ref: 6, rol: 1, max: 160 },
  voz: { ref: 3, rol: 1, max: 80 } }; // integracao-7: vozes gravadas (Osni)
export const MAX_HRTF = 10;
// resposta ao impulso sintética (ruído com queda exponencial; rua: + um eco forte a ~0,2 s), estéreo descorrelacionado
function respostaImpulso(c, dur, queda, eco = 0) {
  const n = Math.ceil(c.sampleRate * dur), b = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) { const t = i / c.sampleRate; d[i] = (Math.random() * 2 - 1) * Math.exp(-t / queda) * (t < 0.004 ? t / 0.004 : 1); }
    if (eco) { const i0 = Math.floor(c.sampleRate * (0.19 + ch * 0.013)); for (let i = i0; i < n; i++) { const t = (i - i0) / c.sampleRate; d[i] += eco * (Math.random() * 2 - 1) * Math.exp(-t / (queda * 0.7)); } } }
  return b;
}
export class Audio {
  constructor() { this.ctx = null; this.listener = { x: 0, y: 0, z: 0 }; this.alarmT = 0; this.groanT = 0; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this._monta(); this.amostras = {}; this._carregaAmostras();
    } catch (e) { this.ctx = null; }
  }
  // monta o grafo no contexto atual (também chamado pela captura de vídeo ao trocar para um OfflineAudioContext)
  _monta() {
    const c = this.ctx;
    this.saida = montaSaida(c, c.destination); // maos-v24: limitador + saturação suave para tudo, compressor/eco para tiros
    this.master = c.createGain(); this.master.gain.value = 0.7; this.master.connect(this.saida.entrada);
    const len = c.sampleRate; this.noiseBuf = c.createBuffer(1, len, c.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this._sTiro = null;
    // v25: sons da arma do jogador um pouco à direita (sem panner 3D)
    this.arma = c.createGain(); if (c.createStereoPanner) { const sp = c.createStereoPanner(); sp.pan.value = 0.12; this.arma.connect(sp); sp.connect(this.master); this.panArma = sp; } else this.arma.connect(this.master);
    // v25: reverberação do ambiente (um convolver; troca a resposta quando muda rua ↔ dentro)
    this.irs = { rua: respostaImpulso(c, 2.2, 0.55, 0.5), dentro: respostaImpulso(c, 0.55, 0.12) };
    this.rev = c.createConvolver(); this.rev.normalize = true; this.rev.buffer = this.irs[this.amb || 'rua']; this.revG = c.createGain(); this.revG.gain.value = 0.5;
    this.rev.connect(this.revG); this.revG.connect(this.master); this.ambRev = this.amb || 'rua';
    this.ativos = []; this.hrtfN = 0; this.criados = 0; this.oclN = 0; this.ocCache = new Map(); this._ouvT = -1;
  }
  // v25: ouvinte = câmera (posição, frente, cima). AudioParams com rampa curta quando existem; setPosition/setOrientation no Safari antigo
  ouvinte(cam) {
    const c = this.ctx; if (!c || !cam) return; const L = c.listener, e = cam.matrixWorld.elements, t = c.currentTime;
    const px = e[12], py = e[13], pz = e[14], fx = -e[8], fy = -e[9], fz = -e[10], ux = e[4], uy = e[5], uz = e[6];
    this.listener = { x: px, y: py, z: pz };
    const ancora = !(this._ouvT >= 0) || t - this._ouvT > 0.2 || t < this._ouvT; this._ouvT = t;
    // rampa curta encadeada (sai do ponto do quadro anterior): sem estalo e sem depender de a.value, que no OfflineAudioContext não acompanha a automação
    if (L.positionX) { const s = (a, v) => { if (ancora) a.setValueAtTime(v, t); else a.linearRampToValueAtTime(v, t + 0.02); };
      s(L.positionX, px); s(L.positionY, py); s(L.positionZ, pz); s(L.forwardX, fx); s(L.forwardY, fy); s(L.forwardZ, fz); s(L.upX, ux); s(L.upY, uy); s(L.upZ, uz); }
    else { L.setPosition?.(px, py, pz); L.setOrientation?.(fx, fy, fz, ux, uy, uz); }
  }
  // v25: ambiente da reverberação ('rua' | 'dentro')
  ambiente(v) { this.amb = v; if (this.rev && this.ambRev !== v && this.irs[v]) { this.rev.buffer = this.irs[v]; this.ambRev = v; this.revG.gain.setValueAtTime(v === 'dentro' ? 0.35 : 0.5, this.ctx.currentTime); } }
  // v25: entrada de um som no ponto p (tipo em PERFIL_3D, dur = quanto tempo toca). null = longe demais (não toca)
  _fonte(p, tipo, dur = 1) {
    const c = this.ctx; if (!c || !p) return this.master; const P = PERFIL_3D[tipo] || PERFIL_3D.impacto, L = this.listener, y = p.y ?? L.y;
    const d = Math.hypot(p.x - L.x, y - L.y, p.z - L.z); if (!Number.isFinite(d) || d > P.max) return null;
    const t = c.currentTime; this.ativos = this.ativos.filter(a => a.fim > t); this.hrtfN = this.ativos.filter(a => a.pn.panningModel === 'HRTF').length;
    const pn = c.createPanner(); pn.distanceModel = 'inverse'; pn.refDistance = P.ref; pn.rolloffFactor = P.rol; pn.maxDistance = P.max * 2;
    const lim = this.maxHrtf || MAX_HRTF; let hrtf = this.hrtfN < lim;
    if (!hrtf) { let pior = null; for (const a of this.ativos) if (a.pn.panningModel === 'HRTF' && (!pior || a.d > pior.d)) pior = a; if (pior && pior.d > d) { pior.pn.panningModel = 'equalpower'; hrtf = true; } }
    pn.panningModel = hrtf ? 'HRTF' : 'equalpower';
    if (pn.positionX) { pn.positionX.value = p.x; pn.positionY.value = y; pn.positionZ.value = p.z; // valor inicial também: senão o panner nasce em (0,0,0) e o HRTF faz a transição de lá (som puxado para o lado da origem do mapa)
      pn.positionX.setValueAtTime(p.x, t); pn.positionY.setValueAtTime(y, t); pn.positionZ.setValueAtTime(p.z, t); } else pn.setPosition(p.x, y, p.z);
    const oc = this.ocluido ? this._oclusao(p) : false, g = c.createGain(); let ent = g;
    if (oc) { g.gain.value = 0.5; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; g.connect(lp); lp.connect(pn); this.oclN++; } else g.connect(pn);
    pn.connect(this.master); if (this.rev) { const s = c.createGain(); s.gain.value = oc ? 0.5 : 0.25; pn.connect(s); s.connect(this.rev); }
    this.ativos.push({ pn, d, fim: t + dur + 0.1, tipo }); this.criados++; this.hrtfN += hrtf ? 1 : 0;
    return ent;
  }
  // v25: oclusão por raio (o jogo dá this.ocluido(p) → bool); resultado guardado por 0,15 s por célula de 1 m
  _oclusao(p) { const k = Math.round(p.x) + ',' + Math.round(p.z), t = this.ctx.currentTime, o = this.ocCache.get(k);
    if (o && t - o.t < 0.15) return o.v; let v = false; try { v = !!this.ocluido(p); } catch (e) {} this.ocCache.set(k, { t, v }); if (this.ocCache.size > 200) this.ocCache.clear(); return v; }
  // v25: passos dos zumbis — só LÊ a posição (body.translation()); até 6 mais perto, a menos de 18 m, passo a cada ~0,7 m andados
  passosZumbis(lista, dt) {
    if (!this.ctx || !lista || !(dt > 0)) return; const L = this.listener, M = this._zp || (this._zp = new WeakMap()), perto = [];
    for (const z of lista) { const b = z && z.body; if (!b || !b.translation) continue; const q = b.translation(), d = Math.hypot(q.x - L.x, q.z - L.z); if (d < 18) perto.push([d, z, q]); }
    perto.sort((a, b) => a[0] - b[0]);
    for (const [, z, q] of perto.slice(0, 6)) { const m = M.get(z); if (!m) { M.set(z, { x: q.x, z: q.z, f: Math.random() }); continue; }
      const v = Math.hypot(q.x - m.x, q.z - m.z) / dt; m.x = q.x; m.z = q.z; if (v < 0.25 || v > 12) continue;
      m.f += v * dt / 0.7; if (m.f >= 1) { m.f -= 1; const d = this._fonte({ x: q.x, y: q.y - 0.8, z: q.z }, 'zumbi', 0.15); if (d) { this.noise(0.1, 300 + Math.random() * 160, 1, 0.55, 'lowpass', 0.004, 0.8, d); this.noise(0.05, 1800, 1.5, 0.12, 'bandpass', 0.002, 1, d); } } }
  }
  // maos-v24: baixa e decodifica as amostras uma vez (≈150 KB no total); cada uma que falhar só fica de fora
  _carregaAmostras(base = 'sons/armas/', extra = []) {
    const nomes = new Set([...extra, ...Object.values(SONS_ARMA).flat(), ...Object.values(SONS_ACAO).flat(), ...Object.values(SONS_CAPSULA).flat(), ...SONS_CAUDA_RUA]);
    for (const n of nomes) fetch((n.includes('/') ? base.replace(/armas\/$/, '') : base) + n + '.ogg').then(r => r.ok ? r.arrayBuffer() : Promise.reject(r.status))
      .then(b => new Promise((ok, erro) => this.ctx.decodeAudioData(b, ok, erro))).then(buf => { this.amostras[n] = buf; }).catch(() => {});
  }
  _amostra(nomes) { const L = (Array.isArray(nomes) ? nomes : [nomes]).filter(n => this.amostras && this.amostras[n]); return L.length ? this.amostras[L[(Math.random() * L.length) | 0]] : null; }
  // toca uma amostra no barramento dado (com variação pequena de velocidade, para não soar repetido); filtro opcional (silenciador)
  _toca(buf, destino, ganho, op = {}) {
    const c = this.ctx, b = c.createBufferSource(), g = c.createGain(); b.buffer = buf; b.playbackRate.value = (op.vel || 1) * (0.96 + Math.random() * 0.08);
    g.gain.value = ganho; let no = b;
    if (op.corte) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = op.corte; b.connect(f); no = f; }
    if (op.ate) { const t = c.currentTime + op.ate; g.gain.setValueAtTime(ganho, t); g.gain.setTargetAtTime(0, t, op.queda || 0.03); } // v25: corta a cauda do arquivo
    no.connect(g); g.connect(destino); b.start(c.currentTime); if (op.ate) b.stop(c.currentTime + op.ate + 0.3); return b; // hora explícita: igual no tempo real e na captura (OfflineAudioContext)
  }
  acao(tipo, ganho = 0.8) { if (!this.ctx) return false; const b = this._amostra(SONS_ACAO[tipo]); if (b) this._toca(b, this.arma || this.master, ganho); return !!b; }
  vol(p, range = 60) {
    if (!p) return 1;
    const d = Math.hypot(p.x - this.listener.x, (p.y ?? 0) - this.listener.y, p.z - this.listener.z);
    if (!Number.isFinite(d)) return 0; // posição não finita (achado no MB1, intermitente): sem som em vez de exceção no WebAudio
    return Math.max(0, 1 - d / range) ** 1.5;
  }
  noise(dur, freq, q, gain, type = 'lowpass', attack = 0.005, rate = 1, dest = this.master) {
    const c = this.ctx, t = c.currentTime;
    const s = c.createBufferSource(); s.buffer = this.noiseBuf; s.playbackRate.value = rate;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(dest); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
    return f;
  }
  tone(dur, f0, f1, gain, type = 'sine', dest = this.master) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = c.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  // maos-v26: estalo curto do acerto (marcador); na morte, um segundo toque mais grave
  acerto(morte) { if (!this.ctx) return; this.tone(0.045, 2600, 2000, 0.09, 'triangle', this.master); if (morte) this.tone(0.09, 900, 600, 0.08, 'triangle', this.master); }
  swing() { if (!this.ctx) return; this.noise(0.18, 900, 1.5, 0.12, 'bandpass', 0.05, 1.5); }
  hit(p) { if (!this.ctx) return; const d = this._fonte(p, 'impacto', 0.2); if (!d) return; this.noise(0.15, 500, 1, 0.6, 'lowpass', 0.005, 1, d); this.tone(0.12, 140, 60, 0.5, 'sine', d); }
  flesh(p) { if (!this.ctx) return; const d = this._fonte(p, 'impacto', 0.25); if (!d) return; this.noise(0.22, 700, 2, 0.5, 'lowpass', 0.002, 0.6, d); this.tone(0.15, 90, 40, 0.5, 'sine', d); }
  // k = força do tiro (armas-v2: barulho da arma / 100; silenciador ~0,3 = estalo curto e abafado). Sem k = pistola antiga.
  // maos-v24: op = { cal: calibre ('9mm', '38', '45', '12', '556', '762'), amb: 'rua' | 'dentro' } — ver montaTiro
  // op.arma: id da arma — com amostra carregada ela faz o estalo/corpo e a síntese só a cauda/eco do ambiente (op.soCauda)
  shot(k = 1, op = {}) { if (!this.ctx) return; const S = this._sTiro || (this._sTiro = { tiros: this._tirosBus(), eco: this.saida.eco });
    const sil = k < 0.45;
    if (this.somIA) { // maos-v24 (antes): amostra de IA + cauda de rua gravada + cauda sintetizada + eco — três caudas somadas na rua (para comparação)
      const buf = op.arma && this._amostra(SONS_ARMA_IA[op.arma]);
      if (buf) this._toca(buf, S.tiros, sil ? 0.3 : Math.min(1.2, 0.55 + 0.45 * k), sil ? { corte: 1400, vel: 1.1 } : {});
      if (buf && !sil && op.amb === 'rua') { const c = this._amostra(SONS_CAUDA_RUA); if (c) this._toca(c, S.tiros, 0.35 * Math.min(1.2, k)); }
      montaTiro(this.ctx, S, this.noiseBuf, this.ctx.currentTime, k, buf ? { ...op, soCauda: true } : op); return; }
    // v25: gravação real em camadas. Rua: a cauda natural do arquivo + eco leve (sem cauda sintetizada nem cauda gravada extra).
    // Dentro: o arquivo é cortado em 0,22 s (fica o corpo) e entram as reflexões curtas sintetizadas. Altura ±4 % por tiro (em _toca).
    const buf = op.arma && this._amostra(SONS_ARMA[op.arma]), dentro = op.amb === 'dentro';
    if (buf) this._toca(buf, S.tiros, sil ? 0.3 : Math.min(1.2, 0.6 + 0.4 * k), sil ? { corte: 1400, vel: 1.1, ate: dentro ? 0.22 : 0 } : { ate: dentro ? 0.22 : 0 });
    montaTiro(this.ctx, S, this.noiseBuf, this.ctx.currentTime, k, buf ? { ...op, soCauda: true, semCauda: !dentro, ecoK: dentro ? 1 : 0.5 } : op);
    if (!sil) this._abaixa(); }
  // v25: "ducking" curto — no tiro o resto do jogo (ambiente, zumbis, passos) cai ~4,5 dB e volta em ~0,2 s; a arma passa por cima sem estourar
  _abaixa() { const g = this.master && this.master.gain, t = this.ctx.currentTime; if (!g) return; g.cancelScheduledValues(t); g.setTargetAtTime(0.42, t, 0.004); g.setTargetAtTime(0.7, t + 0.05, 0.07); }
  // v25: tiro vindo de outro lugar (p): mesma amostra/cauda, mas pelo panner 3D (sem o compressor da arma do jogador). Ainda sem atirador no jogo além do jogador
  tiroEm(p, k = 1, op = {}) { if (!this.ctx) return; const d = this._fonte(p, 'tiro', 2.5); if (!d) return;
    const buf = op.arma && this._amostra(SONS_ARMA[op.arma]); if (buf) this._toca(buf, d, Math.min(1.2, 0.55 + 0.45 * k));
    const P = PERFIL_3D.tiro, L = this.listener, dist = Math.hypot(p.x - L.x, (p.y ?? L.y) - L.y, p.z - L.z), at = P.ref / (P.ref + P.rol * Math.max(0, dist - P.ref)), eco = {};
    for (const [n, e] of Object.entries(this.saida.eco)) { const g = this.ctx.createGain(); g.gain.value = at; g.connect(e); eco[n] = g; } // eco (sem direção) cai com a distância como o som direto
    montaTiro(this.ctx, { tiros: d, eco }, this.noiseBuf, this.ctx.currentTime, k, buf ? { ...op, soCauda: true } : op); }
  _tirosBus() { const c = this.ctx, g = c.createGain(); g.gain.value = 0.7; if (c.createStereoPanner) { const sp = c.createStereoPanner(); sp.pan.value = 0.12; g.connect(sp); sp.connect(this.saida.tiros); } else g.connect(this.saida.tiros); return g; } // v25: arma do jogador um pouco à direita // mesmo volume mestre dos outros sons
  // maos-v24: cápsula batendo no chão (latão: tilintar agudo; cartucho de escopeta: plástico, mais surdo). k = força do quique 0…1
  // v27: no 1º quique toca a amostra do piso (piso: 'asfalto' | 'piso' | 'madeira'; −12 a −18 dB do tiro, altura ±6 %); os quiques seguintes, síntese baixa
  capsula(p, k = 1, cartucho = false, piso = 'asfalto', primeiro = false) { if (!this.ctx) return; const v = Math.min(1, k); if (v < 0.02) return; const d = this._fonte(p, 'capsula', 0.4); if (!d) return;
    if (primeiro) { const L = cartucho ? SONS_CAPSULA[piso === 'madeira' ? 'escopeta_madeira' : 'escopeta_asfalto'] : SONS_CAPSULA[piso] || SONS_CAPSULA.asfalto, b = this._amostra(L);
      if (b) { const src = this._toca(b, d, (0.13 + Math.random() * 0.12) * Math.min(1, v * 1.5)); src.playbackRate.value = 0.94 + Math.random() * 0.12; return; } }
    if (cartucho) { this.noise(0.05, 1300, 2, 0.25 * v, 'bandpass', 0.005, 1, d); return; }
    const f = 3800 + Math.random() * 1600; this.tone(0.09, f, f * 0.98, 0.07 * v, 'triangle', d); this.tone(0.06, f * 1.53, f * 1.5, 0.04 * v, 'triangle', d); }
  empty() { if (!this.ctx) return; const b = this._amostra(SONS_ACAO.vazio); if (b) this._toca(b, this.arma || this.master, 0.9); else this.tone(0.04, 1800, 1500, 0.15, 'square', this.arma || this.master); }
  crumble(p, k = 1) { if (!this.ctx) return; const d = this._fonte(p, 'destruicao', 0.7); if (!d) return; this.noise(0.6, 400, 0.8, 0.7 * k, 'lowpass', 0.01, 0.7, d); }
  collapse(p, k) { if (!this.ctx) return; const d = this._fonte(p, 'destruicao', 2.3); if (!d) return; this.noise(2.2, 220, 0.6, 1.0 * (0.5 + k), 'lowpass', 0.05, 0.5, d); this.tone(1.5, 50, 25, 0.6, 'sine', d); }
  crack(p) { if (!this.ctx) return; const d = this._fonte(p, 'destruicao', 1); if (!d) return; this.noise(0.9, 1200, 1, 0.6, 'bandpass', 0.005, 0.8, d); }
  wood(p) { if (!this.ctx) return; const d = this._fonte(p, 'impacto', 0.3); if (!d) return; this.noise(0.25, 1100, 3, 0.6, 'bandpass', 0.005, 1, d); }
  metal(p) { if (!this.ctx) return; const d = this._fonte(p, 'impacto', 0.55); if (!d) return; this.tone(0.5, 420, 380, 0.25, 'triangle', d); this.tone(0.4, 1130, 1100, 0.12, 'triangle', d); this.noise(0.1, 3000, 1, 0.3, 'highpass', 0.005, 1, d); }
  boom(p) { if (!this.ctx) return; const d = this._fonte(p, 'explosao', 2.6); if (!d) return; this.noise(2.5, 300, 0.5, 1.4, 'lowpass', 0.003, 0.5, d); this.tone(1.2, 80, 20, 1.2, 'sine', d); }
  hurt() { if (!this.ctx) return; this.tone(0.25, 220, 110, 0.35, 'sawtooth'); this.noise(0.2, 600, 1, 0.3); }
  pickup() { if (!this.ctx) return; this.tone(0.1, 660, 660, 0.2, 'square'); setTimeout(() => this.tone(0.15, 990, 990, 0.18, 'square'), 90); }
  fuse() { if (!this.ctx) return; this.noise(0.3, 5000, 1, 0.15, 'highpass'); }
  alarm(p, dt) {
    if (!this.ctx) return; this.alarmT -= dt; if (this.alarmT > 0) return; this.alarmT = 0.5;
    const d = this._fonte(p, 'alarme', 0.5); if (!d) return; this.tone(0.45, 900, 650, 0.25, 'square', d);
  }
  groan(p) {
    if (!this.ctx) return; const v = 1, dst = this._fonte(p, 'zumbi', 1.5); if (!dst) return;
    const c = this.ctx, t = c.currentTime, d = 0.6 + Math.random() * 0.8;
    const o = c.createOscillator(); o.type = 'sawtooth'; const f0 = 70 + Math.random() * 50;
    o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 0.7, t + d);
    const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500 + Math.random() * 300; f.Q.value = 3;
    const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.35 * v, t + 0.1); g.gain.exponentialRampToValueAtTime(0.001, t + d);
    o.connect(f); f.connect(g); g.connect(dst); o.start(t); o.stop(t + d + 0.05);
  }
  glass(p) { if (!this.ctx) return; const d = this._fonte(p, 'destruicao', 0.6); if (!d) return; this.noise(0.5, 4500, 2, 0.5, 'highpass', 0.002, 1.3, d); this.tone(0.3, 2600, 1900, 0.12, 'triangle', d); }
  breath(k) { if (!this.ctx) return; this.noise(0.45, 900, 0.8, 0.05 + 0.1 * k, 'bandpass', 0.15, 0.6); }
  door(p) { if (!this.ctx) return; const d = this._fonte(p, 'porta', 0.4); if (!d) return; this.tone(0.35, 180, 120, 0.12, 'sawtooth', d); this.noise(0.2, 600, 2, 0.15, 'bandpass', 0.005, 1, d); }
  step(run) { if (!this.ctx) return; this.noise(0.08, run ? 400 : 300, 1, run ? 0.12 : 0.07); }
}
