// armas-v2.1: animações das armas de fogo POR DADOS (pontos e frames de armas_pegada.js, poses dos dedos do Blender):
//  - recarga por pente: a arma inclina, a mão esquerda pega o pente, puxa pelo eixo do poço, leva para baixo (fora da tela), volta com
//    outro, encaixa e volta ao apoio (o pente é uma parte solta da malha: aparece e anda com a mão);
//  - bala a bala: abrir (telha da escopeta / tambor do revólver / canos da dupla / ferrolho) → ciclos (a mão traz a bala/cartucho entre
//    os dedos e empurra na carga) → fechar (bombada na escopeta);
//  - depois do tiro: bombada (escopeta) e ferrolho (fuzil) com a mão de verdade na peça.
// Partes móveis sem custo parado: os triângulos da peça vão para o fim do índice da malha; parada, a malha desenha tudo (1 chamada);
// animando, a malha principal desenha só o resto e a peça é desenhada por uma malha "solta" que usa os MESMOS buffers (sem cópia).
import * as THREE from 'three';
import { MOVEIS } from './armas_modelos.js';

const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const seg = (u, a, b) => ss((u - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;
// maos-v25: curva por quadros-chave [[u, valor], ...] com suavização entre eles (antecipação/sobra = valores além do alvo)
const kf = (u, K) => { if (u <= K[0][0]) return K[0][1]; for (let i = 1; i < K.length; i++) if (u <= K[i][0]) return lerp(K[i - 1][1], K[i][1], ss((u - K[i - 1][0]) / (K[i][0] - K[i - 1][0]))); return K[K.length - 1][1]; };
// maos-v25: eventos de CONTATO por fase (u): som no quadro do contato + tranco de câmera k = [sobe°, rola°, FOV° (negativo = soco)]
// se: 'travado' = só com o ferrolho preso aberto (recarga vazia). Os sons vêm de audio.js (SONS_ACAO).
export const EVENTOS = {
  'pente_curta:pente': [{ u: 0.15, som: 'pente_sai', k: [0.5, -0.6, 0] }, { u: 0.66, som: 'pente_entra', k: [-1.5, 1.2, -2.5] }, { u: 0.79, som: 'ferrolho_solta', k: [1.6, -0.8, -2], se: 'travado' }],
  'pente_longa:pente': [{ u: 0.24, som: 'pente_fuzil_sai', k: [0.8, -1, 0] }, { u: 0.72, som: 'pente_fuzil_entra', k: [-1.6, 1.3, -2.5] }, { u: 0.86, som: 'ferrolho_fuzil', k: [1.4, -0.8, -2], se: 'vazia' }],
  'ferrolho:abrir': [{ u: 0.34, som: 'ferrolho_abre', k: [0.8, 0.8, -1] }],
  'ferrolho:ciclo': [{ u: 0.6, som: 'bala_entra', k: [-0.5, 0.3, 0] }],
  'ferrolho:fechar': [{ u: 0.38, som: 'ferrolho_fecha', k: [1.3, -0.9, -2] }],
  'bomba:ciclo': [{ u: 0.6, som: 'cartucho_entra', k: [-0.6, 0.4, 0] }],
  'bomba:fechar': [{ u: 0.5, som: 'bomba', k: [1.6, -0.8, -2.5] }],
  'tambor:abrir': [{ u: 0.45, som: 'tambor_abrir', k: [1.0, 1.5, -1] }, { u: 0.75, som: 'capsulas_tambor', k: [0, 0, 0] }],
  'tambor:ciclo': [{ u: 0.6, som: 'bala_entra', k: [-0.5, 0.3, 0] }],
  'tambor:fechar': [{ u: 0.3, som: 'tambor_fechar', k: [1.2, -1.8, -2.5] }, { u: 0.55, som: 'tambor_girar', k: [0, 0, 0], vol: 0.5 }],
  'dupla:abrir': [{ u: 0.5, som: 'dupla_abrir', k: [1.4, 0.6, -1] }],
  'dupla:ciclo': [{ u: 0.6, som: 'cartucho_entra', k: [-0.6, 0.4, 0] }],
  'dupla:fechar': [{ u: 0.72, som: 'dupla_fechar', k: [-1.8, 1.0, -2.5] }],
};

// peças móveis que o modelo não separa: escolhidas pelo centro do triângulo (espaço da arma, glTF: x direita, y cima, cano em -z)
const PARTES = {
  escopeta_bomba: { telha: (x, y, z) => Math.abs(x) < 0.026 && y > -0.05 && y < -0.0135 && z > -0.37 && z < -0.11 },
  fuzil_ferrolho: { ferrolho: (x, y, z) => x > 0.008 && x < 0.065 && y > -0.045 && y < 0.015 && z > 0.03 && z < 0.085 },
  revolver_38: { tambor: (x, y, z) => x * x + (y + 0.0125) ** 2 < 0.0198 ** 2 && z > -0.0395 && z < 0.0015 },
  escopeta_dupla: { canos: (x, y, z) => z < -0.066 },
};
export const MECANISMO = { escopeta_bomba: 'bomba', fuzil_ferrolho: 'ferrolho', revolver_38: 'tambor', escopeta_dupla: 'dupla' }; // o resto: 'pente'

// separa as peças (pente + PARTES) de cada malha do grupo montado; mesh.userData.faixas.pente = [[início, n], ...] vem de montar()
export function prepararPartes(mt, id) {
  // v26: as peças vêm do modelo (nós com pivô → faixas do índice); sem elas (modelo antigo), os testes por triângulo (PARTES)
  const nos = new Set(); for (const mesh of mt.grupo.children) for (const k of Object.keys((mesh.userData && mesh.userData.faixas) || {})) if (MOVEIS.includes(k)) nos.add(k);
  const testes = nos.size ? {} : PARTES[id] || {}, nomes = ['pente', ...nos, ...Object.keys(testes)];
  const partes = {}; for (const n of nomes) partes[n] = { malhas: [], M: new THREE.Matrix4(), vis: true };
  const base = [];
  for (const mesh of [...mt.grupo.children]) {
    if (!mesh.isMesh || mesh.userData.semPartes) continue; const g = mesh.geometry; // maos-v27: a mira com janela não é peça móvel
    if (!g.index) { const n = g.attributes.position.count, a = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
    const idx = g.index.array, P = g.attributes.position, FX = mesh.userData.faixas || {};
    const fxs = []; nomes.forEach((n, i) => { for (const [a, c] of FX[n] || []) if (i === 0 || nos.has(n)) fxs.push([a, c, i]); });
    const grupos = nomes.map(() => []), resto = [];
    for (let t = 0; t < idx.length; t += 3) {
      let k = -1;
      for (const [a, c, i] of fxs) if (t >= a && t < a + c) { k = i; break; }
      if (k < 0 && nomes.length > 1 + nos.size) {
        const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
        const x = (P.getX(i0) + P.getX(i1) + P.getX(i2)) / 3, y = (P.getY(i0) + P.getY(i1) + P.getY(i2)) / 3, z = (P.getZ(i0) + P.getZ(i1) + P.getZ(i2)) / 3;
        for (let i = 1; i < nomes.length; i++) if (testes[nomes[i]] && testes[nomes[i]](x, y, z)) { k = i; break; }
      }
      (k < 0 ? resto : grupos[k]).push(idx[t], idx[t + 1], idx[t + 2]);
    }
    if (grupos.every((q) => !q.length)) continue;
    const novo = new idx.constructor(idx.length); let o = 0;
    for (const v of resto) novo[o++] = v;
    const ini = grupos.map((q) => { const s = o; for (const v of q) novo[o++] = v; return s; });
    g.setIndex(new THREE.BufferAttribute(novo, 1));
    grupos.forEach((q, i) => {
      if (!q.length) return;
      const gp = new THREE.BufferGeometry(); for (const [k, a] of Object.entries(g.attributes)) gp.setAttribute(k, a); gp.setIndex(g.index); gp.setDrawRange(ini[i], q.length);
      const lm = new THREE.Mesh(gp, mesh.material); lm.name = 'parte:' + nomes[i]; lm.matrixAutoUpdate = false; lm.matrix = partes[nomes[i]].M; lm.visible = false; lm.frustumCulled = false;
      mt.grupo.add(lm); partes[nomes[i]].malhas.push(lm);
    });
    base.push({ mesh, resto: resto.length });
  }
  mt.partes = partes; mt.baseFaixas = base; mt._partesOn = false;
  return partes;
}
function ativarPartes(mt, on) {
  if (!mt.partes || mt._partesOn === on) return; mt._partesOn = on;
  for (const b of mt.baseFaixas) b.mesh.geometry.setDrawRange(0, on ? b.resto : Infinity);
  for (const n in mt.partes) for (const m of mt.partes[n].malhas) m.visible = on && mt.partes[n].vis;
}

// inclinação da arma durante a recarga (espaço da câmera, em volta do punho): giro Euler XYZ (rad) e deslocamento (m)
const INCLINA = {
  pente_curta: { r: [0.4, 0.1, -0.48], p: [-0.05, 0.08, 0.025] }, // v25: mais giro (+15–25 %) e a arma vem ao centro da tela
  pente_longa: { r: [0.36, 0.42, -0.38], p: [-0.06, 0.14, -0.2] },
  bomba: { r: [0.15, 0.45, -0.8], p: [-0.02, 0.1, -0.25] },
  dupla: { r: [-0.3, 0.4, 0.2], p: [-0.03, 0.1, -0.2] },
  tambor: { r: [0.55, 0.25, 0.45], p: [-0.05, 0.06, 0.0] },
  ferrolho: { r: [0.15, 0.4, 0.25], p: [-0.03, 0.1, -0.22] },
};
const FORA = [-0.11, -0.42, -0.28]; // mão esquerda "buscando" pente/bala: embaixo à esquerda, fora da tela
const T = { m: new THREE.Matrix4(), m2: new THREE.Matrix4(), m3: new THREE.Matrix4(), q: new THREE.Quaternion(), q2: new THREE.Quaternion(), e: new THREE.Euler(),
  v: new THREE.Vector3(), v2: new THREE.Vector3(), v3: new THREE.Vector3(), s: new THREE.Vector3(1, 1, 1), um: new THREE.Vector3(1, 1, 1) };
const M4 = (a) => new THREE.Matrix4().fromArray(a);
// frame com eixo X = ax e Y ≈ ay (ortogonalizado), origem o
function frame(o, ax, ay, out = new THREE.Matrix4()) {
  const X = new THREE.Vector3(...ax).normalize(), Y = new THREE.Vector3(...ay); Y.addScaledVector(X, -Y.dot(X)).normalize();
  const Z = new THREE.Vector3().crossVectors(X, Y); return out.makeBasis(X, Y, Z).setPosition(o[0], o[1], o[2]);
}
const rotEm = (eixo, ponto, ang, out = new THREE.Matrix4()) => out.makeTranslation(ponto[0], ponto[1], ponto[2]).multiply(T.m3.makeRotationAxis(T.v3.set(...eixo).normalize(), ang)).multiply(T.m2.makeTranslation(-ponto[0], -ponto[1], -ponto[2]));

// maos-v24 (v26): peças do TIRO por arma (espaço da arma, m / graus): slide = curso do ferrolho das pistolas (recua e volta a cada tiro; trava
// aberto na última bala), gat = giro do gatilho (gatSlide: gatilho reto que desliza), cao = giro do cão (> 0 arma para trás; o revólver
// arma e cai no tiro; .45 e dupla: batem e voltam armados), tambor: 60° por tiro.
const MEC = {
  pistola_9: { slide: 0.025, gat: 15 }, pistola_compacta: { slide: 0.02, gat: 15 }, pistola_45: { slide: 0.025, gatSlide: 0.003, cao: -30 },
  revolver_38: { gat: 18, cao: 35, tambor: true }, submetralhadora: { gat: 12 }, escopeta_bomba: { gat: 12 }, escopeta_dupla: { gat: 12 },
  carabina: { gat: 12 }, fuzil_ferrolho: { gat: 12 }, fuzil_precisao: { gat: 12 },
};
export const CURSO_SLIDE = (id) => (MEC[id] || {}).slide || 0;

export class AnimFogo {
  constructor() {
    this.bala = null; this.saida = { D: null, E: null, ev: [] }; this._evK = null; this._evU = -1; this._mE = new THREE.Matrix4(); this._mD = new THREE.Matrix4(); this._g = new THREE.Matrix4(); this._gi = new THREE.Matrix4();
    this._fr = {}; // frames de objetos por arma (cache)
  }
  // malha da bala/cartucho na mão (1 chamada só quando aparece)
  _garanteBala(raiz) {
    if (this.bala) { if (this.bala.parent !== raiz) raiz.add(this.bala); return this.bala; }
    const g = new THREE.CylinderGeometry(1, 1, 1, 10); g.rotateZ(Math.PI / 2); // eixo X (como o 'bala' do Blender)
    this.bala = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc8a050 })); this.bala.name = 'bala_na_mao'; this.bala.frustumCulled = false; this.bala.visible = false;
    raiz.add(this.bala); return this.bala;
  }
  // peças que andam no tiro (F.tiroT = s desde o último tiro; F.travado = ferrolho preso aberto). true se alguma saiu do lugar
  _mecanica(F, mt) {
    const pr = mt.partes, pv = mt.grupo.userData.pivos || {}, C = MEC[mt.id] || {}, t = F && F.tiroT !== undefined ? F.tiroT : 9;
    const pulso = (a, b, c) => t < a ? 0 : t < b ? ss((t - a) / (b - a)) : t < c ? 1 - ss((t - b) / (c - b)) : 0;
    let mov = false; const P = (n) => pv[n] ? [pv[n].x, pv[n].y, pv[n].z] : [0, 0, 0];
    if (pr.ferrolho && C.slide) { const s = F && F.travado ? Math.max(ss(t / 0.025), t > 0.025 ? 1 : 0) : pulso(0, 0.025, 0.09); this.slide = s; if (s > 0) { pr.ferrolho.M.makeTranslation(0, 0, C.slide * s); mov = true; } }
    if (pr.gatilho && (C.gat || C.gatSlide)) { const k = t < 0.09 ? 1 - ss(t / 0.09) : 0; if (k > 0) { mov = true;
      if (C.gatSlide) pr.gatilho.M.makeTranslation(0, 0, C.gatSlide * k); else rotEm([1, 0, 0], P('gatilho'), -C.gat * Math.PI / 180 * k, pr.gatilho.M); } }
    if (pr.cao && C.cao) { const k = C.cao > 0 ? pulso(0, 0.05, 0.11) : pulso(0, 0.006, 0.07); if (k > 0) { rotEm([1, 0, 0], P('cao'), C.cao * Math.PI / 180 * k, pr.cao.M); mov = true; } }
    if (C.tambor) { const u = Math.min(1, t / 0.084); this.tamborGiro = 60 * ss(u);
      if (pr.tambor && pv.tambor && u < 1) { rotEm([0, 0, 1], [0, pv.tambor.y, 0], -Math.PI / 3 * ss(u), pr.tambor.M); mov = true; } } // 1/6 de volta (60°: depois fica igual)
    return mov;
  }
  /** Um quadro. st = { tipo: 'pente'|'abrir'|'ciclo'|'fechar'|'ciclar'|null, u: 0..1, n: balas na arma }; gp/gq = pose da arma (espaço da câmera, alterada aqui);
   *  M = Maos (H3 = frames dos objetos nas poses). Devolve true se algo anima. Deixa em this.saida.D/E: { p, q, pose, w } (alvo da mão no espaço da câmera). */
  quadro(F, mt, st, gp, gq, M, raiz) {
    const d = mt && mt.dados; this.saida.D = this.saida.E = null; this.saida.ev.length = 0;
    const bala = this._garanteBala(raiz); bala.visible = false;
    let mov = false; // maos-v24 (v26): peças do tiro (ferrolho, gatilho, cão, tambor) a cada quadro, com ou sem recarga
    if (mt) { if (!mt.partes) prepararPartes(mt, mt.id); for (const n in mt.partes) { mt.partes[n].M.identity(); mt.partes[n].vis = true; } mov = this._mecanica(F, mt); }
    if (!d || !st || !st.tipo || !M || !M.H3) { if (mt) ativarPartes(mt, mov); this._evK = null; return false; }
    const mec = MECANISMO[mt.id] || 'pente', u = Math.max(0, Math.min(1, st.u)), curta = d.tipo === 'curta';
    { const chave = (mec === 'pente' && st.tipo === 'pente' ? (curta ? 'pente_curta' : 'pente_longa') : mec) + ':' + st.tipo, L = EVENTOS[chave]; // v25: contatos (som + tranco)
      if (chave !== this._evK || u < this._evU - 0.3) { this._evK = chave; this._evU = st.tipo === 'pente' || st.tipo === 'abrir' ? -1 : -1; this._evTrav = !!(F && F.travado); this._evVazia = st.n === 0; }
      if (L) for (const e of L) if (this._evU < e.u && u >= e.u && !(e.se === 'travado' && !this._evTrav) && !(e.se === 'vazia' && !this._evVazia)) this.saida.ev.push(e);
      this._evU = u; }
    const inc = st.inc || INCLINA[mec === 'pente' ? (curta ? 'pente_curta' : 'pente_longa') : mec];
    const pr = mt.partes, pv = mt.grupo.userData.pivos || {};
    // ---- inclinação da arma (quanto: g 0..1) e peças
    let g = 0, slap = 0, dip = 0;
    const E = { w: 0, pose: null, G: null, fora: 0 }, D = { w: 0, pose: null, G: null, fora: 0 };
    const Ed = d.E && d.E.G ? M4(d.E.G) : null; // apoio das armas longas (frame do guarda-mão, já do lado esquerdo)
    const carga = d.carga || [0, 0, -0.05];
    const ciclo = (P, a, ax, ay, c) => { // ciclo de uma bala: fora → perto da carga → empurra → fora (E)
      const A = [P[0] - a[0] * 0.055, P[1] - a[1] * 0.055, P[2] - a[2] * 0.055], Q = [P[0] + a[0] * 0.004, P[1] + a[1] * 0.004, P[2] + a[2] * 0.004];
      const k1 = seg(c, 0.3, 0.62), fora = 1 - seg(c, 0.0, 0.34) + seg(c, 0.7, 1.0);
      const o = [lerp(A[0], Q[0], k1), lerp(A[1], Q[1], k1), lerp(A[2], Q[2], k1)];
      E.w = 1; E.pose = 'bala'; E.G = frame(o, ax, ay, this._g.clone()); E.fora = Math.min(1, fora); E.bala = c < 0.64;
    };
    if (st.tipo === 'pente' && d.pente) {
      g = seg(u, 0, 0.14) - seg(u, 0.84, 1);
      const F0 = M4(d.pente.Fe), up = new THREE.Vector3().setFromMatrixColumn(M4(d.pente.F), 1), comp = d.pente.comp;
      const D2 = comp * 0.55 + 0.02; let dm, dh;
      E.pose = d.pente.pose; E.F0 = F0;
      if (curta) { // v25 (ref. 01): antecipa (arma desce um pouco), gira e vem ao centro; o pente cai VISÍVEL (gravidade + giro) e sai por baixo;
        // a mão esquerda já volta com o novo, PARA na boca do poço (pose legível ~0,1 s), empurra, tapa na base (tranco + som),
        // e o ferrolho preso aberto dispara para a frente (tranco + som). Ilusão: a troca do pente acontece fora da tela.
        g = kf(u, [[0, 0], [0.05, -0.12], [0.2, 1.12], [0.27, 1], [0.58, 1], [0.66, 0.9], [0.74, 1], [0.84, 1], [0.95, -0.06], [1, 0]]); // 0,66: a arma vira um pouco ao encontro do pente (pulso esquerdo dentro do limite)
        const q = Math.max(0, u - 0.15) / 0.2; // queda livre do pente velho
        dh = kf(u, [[0, D2], [0.54, D2], [0.6, D2 * 0.9], [0.645, 0.02], [0.66, 0.009], [0.68, 0.012]]); // a mão para 1 cm abaixo da base (empurrar além torcia o pulso: articulacoes.mjs)
        dm = u < 0.15 ? 0 : u < 0.4 ? 0.06 * q + 0.45 * q * q : u < 0.66 ? dh : 0;
        E.w = seg(u, 0.03, 0.14) * (1 - seg(u, 0.84, 0.97)); // solta junto com a volta da arma (antes, com ela ainda girada, o antebraço passava de 80°) E.fora = u < 0.36 ? seg(u, 0.06, 0.24) : 1 - seg(u, 0.36, 0.52);
        E.pente = u > 0.4 && u < 0.66; // até 0,4 o pente velho cai (já fora da tela); depois a mesma peça é o pente novo na mão
        this._penteGiro = u >= 0.15 && u < 0.4 ? -2.6 * q * q : 0;
        // ferrolho preso aberto: segura até o tapa e solta de uma vez (u 0,79)
        const cs = (MEC[mt.id] || {}).slide; if (cs && pr.ferrolho && F && F.travado) { const s = 1 - seg(u, 0.79, 0.805); pr.ferrolho.M.makeTranslation(0, 0, cs * s); }
      } else { // longas: a mão pega o pente, puxa, leva embora, volta com outro e encaixa
        const D1 = comp * 0.8 + 0.01; // v25: puxão seco (sobra), pausa na boca do poço, empurrão com tapa
        g = kf(u, [[0, 0], [0.05, -0.1], [0.18, 1.1], [0.24, 1], [0.7, 1], [0.73, 1.07], [0.77, 1], [0.86, 1], [0.95, -0.05], [1, 0]]);
        dh = dm = u < 0.2 ? 0 : u < 0.45 ? kf(u, [[0.2, 0], [0.24, D1 * 1.12], [0.28, D1]]) : kf(u, [[0.45, D2], [0.6, D2], [0.66, D2 * 0.9], [0.71, 0.008], [0.73, 0]]);
        E.w = seg(u, 0.04, 0.16) * (1 - seg(u, 0.86, 0.98)); E.fora = seg(u, 0.3, 0.42) - seg(u, 0.5, 0.6);
        E.pente = u > 0.16 && u < 0.86; pr.pente.vis = !(u > 0.43 && u < 0.5);
      }
      E.G = new THREE.Matrix4().makeTranslation(-up.x * dh, -up.y * dh, -up.z * dh).multiply(F0);
      pr.pente.M.makeTranslation(-up.x * dm, -up.y * dm, -up.z * dm);
      if (curta && this._penteGiro) pr.pente.M.multiply(rotEm([1, 0, 0], [0, -0.05, 0.02], this._penteGiro, this._mg || (this._mg = new THREE.Matrix4()))); // v25: pente velho gira enquanto cai
      slap = curta ? seg(u, 0.655, 0.67) - seg(u, 0.67, 0.76) : seg(u, 0.7, 0.73) - seg(u, 0.73, 0.82);
    } else if (mec === 'bomba') {
      const tel = (s) => new THREE.Matrix4().makeTranslation(0, 0, d.telha.curso * s);
      const ax = [0, 0, 1], ay = [0, -1, 0], a = new THREE.Vector3(0, 1, -0.25).normalize().toArray(); // armas-v2.2: o cartucho sobe por baixo da janela (antes vinha de trás, por dentro do guarda-mato e do indicador)
      if (st.tipo === 'abrir') { g = seg(u, 0, 0.6); E.w = seg(u, 0.2, 0.7); E.pose = 'bala'; E.G = frame([carga[0], carga[1] - 0.05, carga[2] + 0.05], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; ciclo(carga, a, ax, ay, u); }
      else if (st.tipo === 'fechar') { // volta a mão para a telha e dá a bombada (v25: tranco no fim do curso)
        g = kf(u, [[0, 1], [0.1, 1], [0.5, 0.15], [0.6, 0.25], [0.75, 0], [1, 0]]); const s = seg(u, 0.45, 0.62) - seg(u, 0.7, 0.88);
        pr.telha && pr.telha.M.copy(tel(s)); E.w = 1 - seg(u, 0.9, 1); E.pose = d.E.pose; E.G = tel(s).multiply(Ed); E.fora = 1 - seg(u, 0.0, 0.4);
      } else if (st.tipo === 'ciclar') { const s = seg(u, 0.04, 0.4) - seg(u, 0.5, 0.88); pr.telha && pr.telha.M.copy(tel(s)); E.w = 1; E.pose = d.E.pose; E.G = tel(s).multiply(Ed); dip = s; }
    } else if (mec === 'dupla') {
      const c = d.canos, ab = c.abre * Math.PI / 180, ce = pv.canos ? [0, pv.canos.y, pv.canos.z] : c.eixo, R = (s) => rotEm([1, 0, 0], ce, -ab * s, new THREE.Matrix4());
      const sideX = (st.n || 0) % 2 ? -(pv.canos ? 0.0065 : 0.0105) : (pv.canos ? 0.0065 : 0.0105); // v26b: dois canos lado a lado (±0,65 cm)
      if (st.tipo === 'abrir') { g = kf(u, [[0, 0], [0.08, -0.1], [0.45, 1.08], [0.55, 1]]); const s = kf(u, [[0.15, 0], [0.5, 1.06], [0.58, 1]]); pr.canos.M.copy(R(s)); E.w = 1; E.pose = d.E.pose; E.G = R(s).multiply(Ed); E.fora = seg(u, 0.6, 1); }
      else if (st.tipo === 'ciclo') {
        g = 1; pr.canos.M.copy(R(1)); const P = new THREE.Vector3(sideX, carga[1], carga[2]).applyMatrix4(R(1)).toArray();
        const a = new THREE.Vector3(0, 0, -1).transformDirection(R(1)).toArray(); ciclo(P, a, [-a[0], -a[1], -a[2]], [0, 1, 0], u);
      } else if (st.tipo === 'fechar') { g = kf(u, [[0, 1], [0.6, 1], [0.72, 1.12], [0.78, 1], [0.95, -0.05], [1, 0]]); const s = kf(u, [[0.4, 1], [0.5, 1.04], [0.72, 0]]); pr.canos.M.copy(R(s)); E.w = 1 - seg(u, 0.9, 1); E.pose = d.E.pose; E.G = R(s).multiply(Ed); E.fora = 1 - seg(u, 0, 0.4); } // v25: fecha num tranco
    } else if (mec === 'tambor') {
      const t = d.tambor, ty = pv.tambor ? pv.tambor.y : t.eixo[1], piv = [0, ty - 0.0215, 0], R = (s) => rotEm([0, 0, 1], piv, 1.45 * s, new THREE.Matrix4());
      const ax = [0, 0, 1], ay = [-0.3, 1, 0];
      if (st.tipo === 'abrir') { g = kf(u, [[0, 0], [0.08, -0.1], [0.4, 1.1], [0.5, 1]]); pr.tambor.M.copy(R(kf(u, [[0.3, 0], [0.45, 1.08], [0.52, 1]]))); E.w = seg(u, 0.35, 0.8); E.pose = 'bala'; E.G = frame([-0.03, 0, 0.08], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; pr.tambor.M.copy(R(1)); const P = new THREE.Vector3(0, ty + 0.0115, 0.0).applyMatrix4(R(1)).toArray(); ciclo(P, [0, 0, -1], ax, ay, u); }
      else if (st.tipo === 'fechar') { g = kf(u, [[0, 1], [0.2, 1.14], [0.3, 0.92], [0.4, 1], [0.6, 1], [0.95, -0.05], [1, 0]]); pr.tambor.M.copy(R(1 - seg(u, 0.2, 0.3))); E.w = 1 - seg(u, 0.3, 0.9); E.pose = 'bala'; E.G = frame([-0.03, 0, 0.08], ax, ay, this._g.clone()); E.fora = 1; } // v25: fecha com um giro seco do pulso
      // armas-v2.2: com o tambor aberto, o indicador da direita sai do gatilho e deita na armação (pose rec_<arma>, mesma pega)
      if (M.H3['rec_' + mt.id]) { D.pose = 'rec_' + mt.id; D.G = M4(d.D.G); D.w = st.tipo === 'abrir' ? seg(u, 0.1, 0.35) : st.tipo === 'fechar' ? 1 - seg(u, 0.4, 0.8) : 1; }
    } else if (mec === 'ferrolho') {
      const f = d.ferrolho, giro = f.giro * Math.PI / 180;
      const fy = pv.ferrolho ? pv.ferrolho.y : 0, Hf = (a, b) => new THREE.Matrix4().makeTranslation(0, 0, f.curso * b).multiply(rotEm([0, 0, 1], [0, fy, 0], giro * a, new THREE.Matrix4()));
      const maca = (a, b) => Hf(a, b).multiply(frame(f.bola, [0.54, -0.41, -0.66], [0.7, 0.6, 0.2], new THREE.Matrix4())); // punho vem de trás/baixo/direita, dorso para cima-direita
      const ax = [0, 0, 1], ay = [0, 1, -0.3];
      let a = 0, b = 0;
      // v25 (ref. 05): antecipação, alavanca sobe seca, ferrolho para trás com sobra, pausa curta com ele atrás; fechar: empurra e trava com tranco
      if (st.tipo === 'abrir') { g = kf(u, [[0, 0], [0.08, -0.1], [0.3, 1.1], [0.38, 1]]); D.w = seg(u, 0.0, 0.22); a = kf(u, [[0.22, 0], [0.32, 1.1], [0.36, 1]]); b = kf(u, [[0.4, 0], [0.52, 1.08], [0.57, 1]]); E.w = seg(u, 0.55, 0.95); E.pose = 'bala'; E.G = frame([carga[0] - 0.02, carga[1] + 0.06, carga[2] + 0.03], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; D.w = 1; a = 1; b = 1; ciclo(carga, [0, -1, -0.2], ax, ay, u); }
      else if (st.tipo === 'fechar') { g = kf(u, [[0, 1], [0.38, 1], [0.42, 1.07], [0.5, 1], [0.85, -0.05], [1, 0]]); D.w = 1 - seg(u, 0.6, 0.9); a = kf(u, [[0, 1], [0.26, 1], [0.36, -0.05], [0.4, 0]]); b = kf(u, [[0, 1], [0.06, 1.05], [0.2, 0]]); E.w = 1 - seg(u, 0.3, 0.95); E.pose = 'bala'; E.G = frame([carga[0] - 0.02, carga[1] + 0.06, carga[2] + 0.03], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclar') { D.w = seg(u, 0, 0.16) * (1 - seg(u, 0.78, 0.98)); a = seg(u, 0.16, 0.3) - seg(u, 0.62, 0.74); b = seg(u, 0.3, 0.45) - seg(u, 0.48, 0.62); dip = 0.6 * (a > 0 ? 1 : 0) * D.w; }
      if (pr.ferrolho) pr.ferrolho.M.copy(Hf(a, b));
      D.pose = 'puxa'; D.G = maca(a, b);
    }
    ativarPartes(mt, true);
    // ---- arma: inclina em volta do punho (espaço da câmera)
    const gD = new THREE.Vector3().setFromMatrixPosition(M4(d.D.G));
    if (g !== 0 || slap || dip) { // v25: g < 0 = antecipação (a arma desce/gira um pouco ao contrário antes)
      const piv = T.v.copy(gD).applyQuaternion(gq).add(gp);
      T.q.setFromEuler(T.e.set(inc.r[0] * g - 0.06 * dip, inc.r[1] * g, inc.r[2] * g, 'XYZ'));
      const q1 = T.q2.copy(T.q).multiply(gq);
      gp.copy(piv).sub(T.v2.copy(gD).applyQuaternion(q1)).add(T.v3.set(inc.p[0] * g, inc.p[1] * g + 0.012 * slap, inc.p[2] * g + 0.015 * dip));
      gq.copy(q1);
    }
    // ---- mãos: alvo no espaço da câmera
    const Gm = this._gm || (this._gm = new THREE.Matrix4()); Gm.compose(gp, gq, T.um);
    const sai = (L, S, Mout) => {
      if (!S.w || !S.pose || !S.G) return null; const H = M.H3[S.pose]; if (!H) return null;
      Mout.copy(Gm).multiply(S.G).multiply(T.m.copy(L === 'D' ? H : M._esp(H, T.m)).invert());
      const p = new THREE.Vector3(), q = new THREE.Quaternion(); Mout.decompose(p, q, T.s);
      if (S.fora > 0) { p.lerp(T.v.set(FORA[0], FORA[1], FORA[2]), S.fora); q.slerp(T.q.setFromEuler(T.e.set(0.9, 0.3, -0.2)), S.fora * 0.6); Mout.compose(p, q, T.um); }
      return { p, q, pose: S.pose, w: S.w };
    };
    this.saida.E = sai('E', E, this._mE); this.saida.D = sai('D', D, this._mD);
    // pente na mão: segue a mão (relativo à pega com o pente encaixado)
    if (E.pente && this.saida.E && E.w > 0.99) {
      const Hs = T.m.copy(M._esp(M.H3[E.pose], T.m)).invert(); const seat = T.m2.copy(E.F0).multiply(Hs);
      pr.pente.M.copy(this._gi.copy(Gm).invert()).multiply(this._mE).multiply(seat.invert());
    }
    // bala/cartucho entre os dedos
    if (E.bala && this.saida.E && M.H3.bala) {
      const cart = mt.id.startsWith('escopeta'), L = cart ? 0.062 : mt.id === 'fuzil_ferrolho' ? 0.07 : 0.03, r = cart ? 0.0105 : mt.id === 'fuzil_ferrolho' ? 0.0062 : 0.0048;
      bala.material.color.setHex(cart ? 0xb0302a : 0xc8a050);
      T.m.compose(this.saida.E.p, this.saida.E.q, T.um).multiply(M._esp(M.H3.bala, T.m2)); // objeto = mão · H
      bala.matrixAutoUpdate = false; bala.matrix.copy(this._gi.copy(Gm).invert()).multiply(T.m).multiply(T.m2.makeScale(L, r, r)); bala.visible = true; // filha do grupo da arma
    }
    return true;
  }
}
