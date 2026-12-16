// parkour-v1 — PARKOUR + HABILIDADES (gerente). Registrado como extra da sobrevivência (chave 'pk': save em pz_inv_v1.sv.pk) e em game.pk.
// Movimentos (liberados pela Agilidade, habilidades.js): pular obstáculo (0,45–1,2 m), deslizar correndo, escalar beiral (até ~2,25 m),
// pular janela de vidro quebrado. Detecção por raios do Rapier na hora do PULO (e o salto também sozinho correndo de frente).
// O movimento é um caminho suave do corpo (corpo cinemático, passo fixo de 60 Hz com a interpolação da câmera do player.js),
// mais deslocamentos da câmera por mola crítica (sem "stop-motion") e as mãos presas no beiral/peitoril (maos_pk.js).
// Ganchos (1 linha cada): player.js (passo, pulo, fôlego/velocidade, golpe, antes das mãos), armas_jogo.js (recuo, dispersão, recarga,
// XP, soltar arma), base.js (peças por Inteligência, XP), cozinha.js/veiculos.js (XP), trancas.js (chute), invui.js (aba, rasgar, usar).
import * as THREE from 'three';
import { Habilidades, XP, NOMES, MOVIMENTOS } from './habilidades.js';
import { poseMov } from './maos_pk.js';
import { Ferimento } from './ferimento.js';
import { JanelasPK } from './janelas_pk.js';
import { EscadasMao } from './escadas_mao.js';
import { ITEMS } from '../items.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();
const EVITA = new Set(['zombie', 'debris', 'corpse']);
const CSS = `#bSlide{width:56px;height:56px;right:calc(var(--sr) + 176px);bottom:calc(var(--sb) + 30px);display:none;font:700 9px/1 system-ui,sans-serif;letter-spacing:.06em;color:#f2ecd9}
body.pkDesl #bSlide{display:grid;place-items:center} body.pkDesl #bMira, body.pkDesl #bRec{visibility:hidden}
body.invopen #bSlide{display:none!important}`;

const CH3 = ['D', 'E', 'rD', 'rE', 'aD', 'aE', 'raD', 'raE'];
function copiaPose(p) { const o = { ...p }; for (const k of CH3) if (p[k]) o[k] = [...p[k]]; return o; }
function misturaPose(a, b, k) { const o = { ...b, w: lerp(a.w ?? 1, b.w ?? 1, k), m: lerp(a.m ?? 1, b.m ?? 1, k) };
  for (const c of CH3) if (a[c] && b[c]) o[c] = [0, 1, 2].map(i => lerp(a[c][i], b[c][i], k)); return o; }

export class Parkour {
  constructor(sv) {
    const G = (this.g = sv.g); this.sv = sv; this.chave = 'pk'; this.ITEMS = ITEMS;
    this.hab = new Habilidades((id, n) => this._subiu(id, n));
    this.fer = new Ferimento(this); this.jan = new JanelasPK(this); this.esc = new EscadasMao(this);
    this.mov = null; this.desl = null; this.c = { p: 0, r: 0, h: 0 }; this.cv = { p: 0, r: 0, h: 0 };
    this.stats = { saltos: 0, escaladas: 0, janelas: 0, deslizes: 0, pulos: 0, metros: 0, recusas: {} };
    this._acc = { agi: 0 }; this._last = null; this._pulT = 0; this._autoT = 0;
    G.pk = this;
    if (typeof document !== 'undefined' && document.body) {
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      if (sv.mobile ?? G.mobile) { const b = this.btn = document.createElement('div'); b.className = 'tb'; b.id = 'bSlide'; b.setAttribute('aria-label', 'Deslizar'); b.textContent = 'DESLIZAR';
        const hud = document.getElementById('bJump')?.parentElement || document.body; hud.appendChild(b);
        b.addEventListener('touchstart', (e) => { e.preventDefault(); if (G.input) G.input.desl = true; }, { passive: false }); }
    }
  }
  // ---------------------------------------------------------------- habilidades
  xp(id, q) { return this.hab.ganhar(id, q); }
  _subiu(id, n) {
    const G = this.g, m = id === 'agi' ? MOVIMENTOS.find(x => x.nivel === n) : null;
    G.toast?.(`${NOMES[id]} nível ${n}${m ? ' — desbloqueou: ' + m.nome : ''}`, 2.6); G.hud?.feed?.(`${NOMES[id]} subiu para o nível ${n}`);
    if (G.audio?.ctx) { G.audio.tone(0.12, 520, 520, 0.12, 'triangle'); setTimeout(() => G.audio.tone(0.18, 780, 780, 0.12, 'triangle'), 110); }
    if (G.invUI?.open && G.invUI.tab === 'hab') G.invUI.render?.();
  }
  get folego() { return this.hab.folego; }
  get velocidade() { return this.hab.velocidade; }
  fatorGolpe() { return this.hab.golpe * (this.fer.ferido ? this.fer.efeitos.golpe : 1); }
  get chute() { return this.hab.chute; }
  get folegoGolpe() { return this.hab.folegoGolpe; }
  get recuo() { return this.hab.recuo; }
  get recarga() { return this.hab.recarga * (this.fer.ferido ? this.fer.efeitos.recarga : 1); }
  get dispersao() { return this.hab.dispersao * (this.fer.ferido ? this.fer.efeitos.dispersao : 1); }
  pecaLiberada(t) { return this.hab.pecaLiberada(t); }
  // golpe que acertou algo (player._hit) e tiro (armas_jogo): XP e, com a mão cortada, talvez solte a arma
  golpeu(W, tipo) { if (!tipo) return; this.xp('for', tipo === 'zombie' ? XP.golpeZumbi : XP.golpeCoisa); this.fer.acaoPesada(W.name === 'Marreta' ? 'marreta' : 'taco'); }
  atirou(classe) { this.xp('arm', XP.tiro); this.fer.acaoPesada(classe); }
  recarregou() { this.xp('arm', XP.recarga); }
  usouItem(id) { const d = ITEMS[id]; if (d && d.use && d.use.hp && this.fer.ferido) this.fer.enfaixar(); }
  get ferido() { return this.fer.ferido; }
  get sangrando() { const F = this.fer; return F.ferido && !F.enf && F.sangraT > 0; } // player.update: sangrando não recupera vida
  // ---------------------------------------------------------------- raios
  _filtro() { const W = this.g.world; return this._fp || (this._fp = (c) => { if (c.isSensor && c.isSensor()) return false; const o = W.owner.get(c.handle); return !(o && EVITA.has(o.type)); }); }
  ray(o, d, max) {
    const P = this.g.player, R = P.R; const h = P.rw.castRayAndGetNormal(new R.Ray(o, d), max, true, undefined, undefined, P.col, undefined, this._filtro());
    if (!h) return null; const t = h.timeOfImpact ?? h.toi; return { t, n: h.normal, col: h.collider, own: this.g.world.owner.get(h.collider.handle) };
  }
  // cápsula do jogador cabe com o centro em c? (folga pequena)
  cabe(c) { const P = this.g.player, R = P.R; return !P.rw.intersectionWithShape(c, { x: 0, y: 0, z: 0, w: 1 }, new R.Capsule(0.48, 0.31), undefined, undefined, P.col, undefined, this._filtro()); }
  chao(x, z, yTop, desce) { const h = this.ray({ x, y: yTop, z }, { x: 0, y: -1, z: 0 }, desce); let y = h ? yTop - h.t : -1e9; const pv = this.g.piso ? this.g.piso.y(x, z) : 0; if (y < pv && yTop - pv <= desce) y = Math.max(y, pv); if (y < -1e8 && yTop <= desce) y = 0; return y; }
  // ---------------------------------------------------------------- detecção (no pulo)
  // devolve { tipo, ... } (movimento possível), { recusa: 'texto' } ou null (pulo normal)
  detectar(P) { return this.detectarEm(P.body.translation(), P.pos.y, P.yaw, P); }
  // c = centro do corpo, y0 = pés, yaw = para onde olha (testes varrem o mapa com isto, sem mover o jogador)
  detectarEm(c, y0, yaw, P = this.g.player) {
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), d = { x: fx, y: 0, z: fz };
    // janela primeiro (raio na altura do peito)
    const jw = this.jan.detectar(P, c, y0, d); if (jw) return jw;
    let dmin = 9, hb = -1;
    for (const h of [0.35, 0.6, 0.85, 1.1, 1.4, 1.75, 2.05]) { const r = this.ray({ x: c.x, y: y0 + h, z: c.z }, d, 1.25); if (r && r.t < dmin) { dmin = r.t; hb = h; } }
    if (hb < 0 || dmin < 0.2) return null;
    const dp = dmin + 0.12, px = c.x + fx * dp, pz = c.z + fz * dp, r0 = this.ray({ x: px, y: y0 + 2.7, z: pz }, { x: 0, y: -1, z: 0 }, 2.7);
    if (!r0 || r0.t < 0.05) return null; // alto demais (o raio já começa dentro)
    const th = y0 + 2.7 - r0.t, h = th - y0;
    if (h < 0.45) return null;
    const borda = { x: c.x + fx * dmin, y: th, z: c.z + fz * dmin };
    if (h <= 1.2) {
      if (!this.hab.liberado('salto')) return { recusa: 'Pular obstáculo: Agilidade nível 1 (corra e pule para ganhar)' , trava: true };
      let s = dp, fim = -1; for (; s <= dp + 2.25; s += 0.15) { const r = this.ray({ x: c.x + fx * s, y: th + 0.3, z: c.z + fz * s }, { x: 0, y: -1, z: 0 }, 0.55); if (!r) { fim = s; break; } }
      if (fim < 0) return null; // fundo demais: pulo normal sobe nele
      const sl = fim + 0.5, lx = c.x + fx * sl, lz = c.z + fz * sl, gy = this.chao(lx, lz, th + 0.5, th + 0.5 - y0 + 1.7);
      if (!(gy > y0 - 1.7 && gy < y0 + 0.45)) return { recusa: 'Queda alta demais do outro lado' };
      const L = { x: lx, y: gy + 0.86, z: lz }; if (!this.cabe(L)) return { recusa: 'Sem espaço do outro lado' };
      if (!this.cabe({ x: (borda.x + lx) / 2, y: th + 1.1, z: (borda.z + lz) / 2 })) return { recusa: 'Sem espaço por cima' };
      return { tipo: 'salto', c0: { x: c.x, y: c.y, z: c.z }, L, th, borda, prof: fim - dmin, f: d };
    }
    if (h <= 2.25) {
      if (!this.hab.liberado('escalada')) return this.hab.liberado('salto') ? { recusa: 'Escalar beiral: Agilidade nível 3', trava: true } : null;
      const sl = dmin + 0.45, lx = c.x + fx * sl, lz = c.z + fz * sl, r1 = this.ray({ x: lx, y: th + 0.3, z: lz }, { x: 0, y: -1, z: 0 }, 0.6);
      if (!r1 || Math.abs(th + 0.3 - r1.t - th) > 0.25) return { recusa: 'Não dá para subir aí' };
      const ty = th + 0.3 - r1.t, L = { x: lx, y: ty + 0.87, z: lz }; if (!this.cabe(L)) return { recusa: 'Sem espaço lá em cima' };
      return { tipo: 'escalada', c0: { x: c.x, y: c.y, z: c.z }, L, th: ty, borda, f: d };
    }
    return null;
  }
  // chamado por player.step no pulo (no chão). true = movimento começou (sem pulo normal)
  pular(P) {
    if (this.mov || P.dead || P.dirigindo) return !!this.mov;
    if (this.esc.pular(P)) return true;
    const m = this.detectar(P);
    if (m && m.tipo) { this.iniciar(P, m); return true; }
    if (m && m.recusa) { this._recusa(m.recusa); if (m.bloqueia) return true; }
    if ((this.g.time || 0) - this._pulT > 0.8) { this._pulT = this.g.time || 0; this.xp('agi', XP.pulo); this.stats.pulos++; }
    return false;
  }
  _recusa(txt) { const t = this.g.time || 0; if (this._rT && t - this._rT < 1.5 && this._rTxt === txt) return; this._rT = t; this._rTxt = txt; this.stats.recusas[txt] = (this.stats.recusas[txt] || 0) + 1; this.g.toast?.(txt, 1.8); }
  // ---------------------------------------------------------------- movimento roteirizado
  iniciar(P, m) {
    const A = this.g.audio, c0 = m.c0, L = m.L, f = m.f, sx = -f.z, sz = f.x; // sx/sz = lado direito
    let pos, dur, apoio;
    if (m.tipo === 'salto') {
      dur = 0.62 + 0.12 * Math.min(2, m.prof); const topo = Math.max(c0.y + 0.08, m.th + 0.45);
      pos = (u) => { const k = ss(u), up = u < 0.45 ? ss(u / 0.45) : 1, dn = u < 0.45 ? 0 : ss((u - 0.45) / 0.55);
        return { x: lerp(c0.x, L.x, k), y: lerp(lerp(c0.y, topo, up), L.y, dn), z: lerp(c0.z, L.z, k) }; };
      apoio = [{ x: m.borda.x + f.x * 0.12 + sx * 0.24, y: m.th, z: m.borda.z + f.z * 0.12 + sz * 0.24 }, { x: m.borda.x + f.x * 0.12 - sx * 0.24, y: m.th, z: m.borda.z + f.z * 0.12 - sz * 0.24 }];
      this.stats.saltos++; this.xp('agi', XP.salto);
    } else if (m.tipo === 'escalada') {
      dur = 1.2; const H = { x: m.borda.x - f.x * 0.36, y: m.th - 0.82, z: m.borda.z - f.z * 0.36 }, U = { x: m.borda.x + f.x * 0.12, y: m.th + 1.0, z: m.borda.z + f.z * 0.12 };
      const yH = Math.max(c0.y, H.y);
      pos = (u) => { if (u < 0.35) { const k = ss(u / 0.35); return { x: lerp(c0.x, H.x, k), y: lerp(c0.y, yH, k), z: lerp(c0.z, H.z, k) }; }
        if (u < 0.8) { const k = ss((u - 0.35) / 0.45), kh = ss((u - 0.35) / 0.3); return { x: lerp(H.x, U.x, ss((u - 0.5) / 0.3)), y: lerp(yH, U.y, kh), z: lerp(H.z, U.z, ss((u - 0.5) / 0.3)) }; }
        const k = ss((u - 0.8) / 0.2); return { x: lerp(U.x, L.x, k), y: lerp(U.y, L.y, k), z: lerp(U.z, L.z, k) }; };
      apoio = [{ x: m.borda.x + f.x * 0.1 + sx * 0.25, y: m.th, z: m.borda.z + f.z * 0.1 + sz * 0.25 }, { x: m.borda.x + f.x * 0.1 - sx * 0.25, y: m.th, z: m.borda.z + f.z * 0.1 - sz * 0.25 }];
      this.stats.escaladas++; this.xp('agi', XP.escalada);
    } else if (m.tipo === 'janela') { ({ pos, dur, apoio } = this.jan.caminho(m)); this.stats.janelas++; this.xp('agi', XP.janela); }
    else if (m.tipo === 'saida') { ({ pos, dur, apoio } = this.esc.caminhoSaida(m)); }
    this.mov = { ...m, t: 0, dur, pos, apoio, alta: m.tipo === 'escalada' || m.tipo === 'saida' };
    P.hvx = P.hvz = 0; P.vy = 0; this.desl = null; P.deslV = null;
    if (A && A.ctx) { A.noise(0.12, 380, 1, 0.16, 'lowpass', 0.005, 0.8); A.breath?.(0.4); }
    this.g.noise?.(P.pos, 6);
  }
  _fimMov(P) {
    const m = this.mov; this.mov = null; P.vy = 0; P.grounded = true;
    const k = m.tipo === 'salto' ? (P.input?.run ? 4.2 : 1.6) : 0.4; P.hvx = m.f.x * k; P.hvz = m.f.z * k; P.landT = 0;
    if (this.g.audio?.ctx) this.g.audio.step(true);
    if (m.tipo === 'janela') this.jan.depois(m);
    if (m.tipo === 'saida' && m.desce) this.esc.entrar(P, m.e, this.esc._alt(m.e) - 0.8, 1); // desceu do telhado para a escada
  }
  // ---------------------------------------------------------------- passo fixo (player.step): true = o corpo foi movido aqui
  passo(P, h) {
    const m = this.mov;
    if (m) { const t = P.body.translation(); m.t += h; const u = Math.min(1, m.t / m.dur), np = m.pos(u);
      if (m.tipo === 'janela' && !m.cortou && u > 0.45) { m.cortou = true; this.jan.passou(m); }
      P.body.setNextKinematicTranslation(np); P.pos.set(np.x, np.y - 0.83, np.z); P._prev.set(t.x, t.y, t.z); P._cur.set(np.x, np.y, np.z);
      P._okPos = { x: np.x, y: np.y, z: np.z }; P.vy = 0; P.grounded = false; P.air = 0;
      if (u >= 1) this._fimMov(P);
      return true; }
    if (this.esc.subindo) return this.esc.passo(P, h);
    // deslizar: velocidade horizontal da corrida, freando (o controlador continua com as colisões)
    const d = this.desl; if (d) { d.t += h; const k = d.t / d.dur; if (k >= 1 || !P.grounded && d.t > 0.15) { this.desl = null; P.deslV = null; }
      else { const v = d.v0 * (1 - 0.72 * ss(k)); P.deslV = { x: d.f.x * v, z: d.f.z * v }; } }
    return false;
  }
  // ---------------------------------------------------------------- antes das mãos (player._viewModel): câmera e pose das mãos
  antesVM(P, dt) {
    const cam = this.g.camera, M = P.maos; if (!cam) return;
    const a = { p: 0, r: 0, h: 0 }, m = this.mov; let pose = null;
    if (m) { const u = Math.min(1, m.t / m.dur);
      if (m.tipo === 'salto') { a.p = -0.5 * Math.sin(Math.PI * Math.min(1, u * 1.2)); /* olha para as mãos no obstáculo */ a.r = 0.05 * Math.sin(Math.PI * u); }
      else if (m.tipo === 'escalada' || m.tipo === 'saida') { a.p = u < 0.35 ? 0.12 * ss(u / 0.35) : lerp(0.12, -0.38, ss((u - 0.35) / 0.4)) * (1 - ss((u - 0.8) / 0.2)); a.r = -0.03 * Math.sin(Math.PI * u); }
      else if (m.tipo === 'janela') { a.p = -0.36 * Math.sin(Math.PI * u); a.h = -0.08 * Math.sin(Math.PI * u); a.r = 0.04 * Math.sin(Math.PI * u); } }
    if (this.desl) { const k = this.desl.t / this.desl.dur, e = Math.min(ss(k / 0.15), ss((1 - k) / 0.3)); a.h = -0.6 * e; a.r = 0.06 * e; a.p = -0.06 * e; }
    if (this.esc.subindo) a.r = 0;
    const w = 14, dd = Math.min(dt, 0.05); // mola crítica (sem estalo; o caminho do corpo já é suave)
    for (const k of ['p', 'r', 'h']) { const x = this.c[k] - a[k]; this.cv[k] += (-w * w * x - 2 * w * this.cv[k]) * dd; this.c[k] += this.cv[k] * dd; }
    if (Math.abs(this.c.p) + Math.abs(this.c.r) + Math.abs(this.c.h) > 1e-4) { cam.rotation.x += this.c.p; cam.rotation.z += this.c.r; cam.position.y += this.c.h; }
    if (!M) return;
    if (m && m.apoio) { const u = Math.min(1, m.t / m.dur); cam.updateMatrixWorld(); _m.copy(cam.matrixWorld).invert();
      const asp = (this.g.vmCam || cam).aspect || 2, kx = Math.min(1, Math.max(0.5, asp / 1.9));
      const loc = (q) => { _v.set(q.x, q.y, q.z).applyMatrix4(_m); return [_v.x / kx, _v.y, _v.z]; };
      const ap = { D: loc(m.apoio[0]), E: loc(m.apoio[1]) }; pose = poseMov(m.tipo === 'saida' ? 'escalada' : m.tipo, u, ap, m.tipo === 'saida'); }
    else if (this.desl) pose = poseMov('deslize', this.desl.t / this.desl.dur);
    else if (this.esc.subindo) pose = this.esc.poseMaos();
    // troca de fonte com as mãos já no apoio (degrau → beirada, beirada → degrau): mistura 0,25 s (sem pulo de quadro)
    const fonte = m ? 'm' + m.tipo : this.desl ? 'd' : this.esc.subindo ? 'e' : null;
    if (pose && fonte !== this._fonte && M.pk && M.pk.w > 0.3) this._tr = { de: copiaPose(M.pk), t: 0 };
    this._fonte = fonte;
    if (pose && this._tr) { this._tr.t += dt; const k = ss(this._tr.t / 0.25); if (k >= 1) this._tr = null; else pose = misturaPose(this._tr.de, pose, k); }
    if (pose) { M.pk = pose; this._poseW = pose.w; } else if (M.pk) { // solta devagar (sem pulo de quadro)
      this._tr = null; M.pk.w = Math.max(0, M.pk.w - dt * 6); if (M.pk.w <= 0) M.pk = null; }
    this.ultimaPose = M.pk ? { w: +M.pk.w.toFixed(3), D: M.pk.D, E: M.pk.E } : null;
  }
  // ---------------------------------------------------------------- por quadro (sobrev extras)
  update(dt) {
    const G = this.g, P = G.player; if (!P) return;
    const inp = G.input;
    // XP de correr (metros no chão)
    if (this._last && !this.mov && !this.esc.subindo && P.grounded && !P.dirigindo) { const dx = P.pos.x - this._last.x, dz = P.pos.z - this._last.z, d = Math.hypot(dx, dz);
      if (d < 2) { this._acc.agi += d * (P.running ? XP.metroCorrendo : XP.metroAndando); if (P.running) this.stats.metros += d; } }
    this._last = { x: P.pos.x, z: P.pos.z };
    if (this._acc.agi >= 1) { const q = Math.floor(this._acc.agi); this._acc.agi -= q; this.xp('agi', q); }
    this.fer.update(dt); if (!P.dead) this.fer.tremor(dt, P);
    this.jan.update(dt); this.esc.update(dt);
    if (this.mov && inp) { inp.attack = false; }
    // deslizar
    const pode = !!(P.running && P.grounded && !this.mov && !this.desl && !this.esc.subindo && this.hab.liberado('deslize') && !P.dirigindo);
    if (inp && inp.desl) { inp.desl = false; if (pode && P.stam > 8) this._deslizar(P); else if (P.running && !this.hab.liberado('deslize')) this._recusa('Deslizar: Agilidade nível 2'); }
    if (this.btn && pode !== this._podeAntes) { this._podeAntes = pode; document.body.classList.toggle('pkDesl', pode); }
    // salto automático: correndo de frente para um obstáculo baixo
    this._autoT -= dt;
    if (P.running && (P.grounded || (P.air || 0) < 0.2) && !this.mov && !this.desl && this._autoT <= 0 && this.hab.liberado('salto') && (P.mz || 0) > 0.7 && !P.dirigindo) { this._autoT = 0.12;
      const c = P.body.translation(), fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), r = this.ray({ x: c.x, y: P.pos.y + 0.6, z: c.z }, { x: fx, y: 0, z: fz }, 0.85) || this.ray({ x: c.x, y: P.pos.y + 0.4, z: c.z }, { x: fx, y: 0, z: fz }, 0.85);
      if (r && Math.abs(r.n.y) < 0.4) { const m = this.detectar(P); if (m && m.tipo === 'salto') this.iniciar(P, m); } }
  }
  _deslizar(P) {
    const sp = Math.max(4, Math.hypot(P.hvx || 0, P.hvz || 0)), f = { x: -Math.sin(P.yaw), z: -Math.cos(P.yaw) };
    this.desl = { t: 0, dur: 0.85, v0: sp * 1.12, f }; P.stam = Math.max(0, P.stam - 8); this.stats.deslizes++; this.xp('agi', XP.deslize);
    const A = this.g.audio; if (A && A.ctx) A.noise(0.7, 900, 0.7, 0.22, 'bandpass', 0.02, 0.6); this.g.noise?.(P.pos, 8);
  }
  // ---------------------------------------------------------------- fabricação (aba Fabricação do inventário)
  // rasgar uma roupa: ~1,6 s com as duas mãos puxando (pk_rasgar), som de pano rasgando; vira 2–4 panos
  rasgar(roupa) {
    const G = this.g, U = G.invUI, P = G.player, A = G.audio; if (!U || !P || !U.inv.count(roupa)) return false;
    const ok = this.sv.iniciar({ titulo: 'Rasgando', sub: ITEMS[roupa]?.name || 'roupa', dur: 1.5, x: P.pos.x, z: P.pos.z, raio: 2, passoSom: 0.42,
      som: () => { if (A && A.ctx) A.noise(0.22, 1800, 0.9, 0.16, 'bandpass', 0.01, 1.4); },
      fim: () => { if (!U.inv.count(roupa)) return; const n = 2 + Math.floor((this.rnd ? this.rnd() : Math.random()) * 3);
        U._tx(() => { U.inv.take(roupa, 1); const got = U.inv.add('pano', n); if (got < n) U.world.spawn('pano', n - got, P.pos.x, P.pos.y, P.pos.z); });
        this.stats.panos = (this.stats.panos || 0) + n; this.xp('int', XP.fabricar); G.hud?.feed?.(`+ Pano rasgado ×${n}`); G.toast?.(`Rasgou: ${n} panos`, 1.4); G.noise?.(P.pos, 4); } });
    if (ok && P.maos) { P.maos.anim = null; P.maos.fila.length = 0; P.maos.tocar('pk_rasgar', { item: roupa }); }
    return ok;
  }
  // escada de mão: martelando ~2,4 s (martelo, 4 tábuas, 8 pregos)
  fabricarEscada() {
    const G = this.g, U = G.invUI, P = G.player, A = G.audio, C = [['tabua', 4], ['pregos', 8]];
    if (!U || !P || !U.inv.count('martelo') || C.some(([id, q]) => U.inv.count(id) < q)) { G.toast?.('Faltam materiais para a escada', 1.6); return false; }
    return this.sv.iniciar({ titulo: 'Montando a escada', sub: 'tábuas e pregos', dur: 2.4, x: P.pos.x, z: P.pos.z, raio: 2, anim: 'martelar', passoSom: 0.8,
      som: () => { this.sv.fp?.inicia('martelar'); setTimeout(() => { if (A && A.ctx) A.hit?.(P.pos); }, 380); G.noise?.(P.pos, 10); },
      fim: () => { if (C.some(([id, q]) => U.inv.count(id) < q)) return;
        U._tx(() => { for (const [id, q] of C) U.inv.take(id, q); const got = U.inv.add('escada_mao', 1); if (!got) U.world.spawn('escada_mao', 1, P.pos.x, P.pos.y, P.pos.z); });
        this.stats.escadas = (this.stats.escadas || 0) + 1; this.xp('int', XP.fabricar); G.hud?.feed?.('+ Escada de mão'); G.toast?.('Escada pronta: use na barra rápida mirando numa parede', 2.2); } });
  }
  // ---------------------------------------------------------------- USAR (janela quebrada: limpar; escada de mão: subir/descer/recolher)
  alvo(o, f, tw, own) { if (this.mov) return null; return this.esc.alvo(o, f, tw, own) || this.jan.alvo(o, f, tw, own); }
  // ---------------------------------------------------------------- save
  toJSON() { return { v: 1, hab: this.hab.toJSON(), fer: this.fer.toJSON(), esc: this.esc.toJSON() }; }
  load(s) { this.hab.load(s && s.hab); this.fer.load(s && s.fer); this.esc.load(s && s.esc); this.mov = null; this.desl = null; }
}
