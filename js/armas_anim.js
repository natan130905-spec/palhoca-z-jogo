// armas-v2.1: animações das armas de fogo POR DADOS (pontos e frames de armas_pegada.js, poses dos dedos do Blender):
//  - recarga por pente: a arma inclina, a mão esquerda pega o pente, puxa pelo eixo do poço, leva para baixo (fora da tela), volta com
//    outro, encaixa e volta ao apoio (o pente é uma parte solta da malha: aparece e anda com a mão);
//  - bala a bala: abrir (telha da escopeta / tambor do revólver / canos da dupla / ferrolho) → ciclos (a mão traz a bala/cartucho entre
//    os dedos e empurra na carga) → fechar (bombada na escopeta);
//  - depois do tiro: bombada (escopeta) e ferrolho (fuzil) com a mão de verdade na peça.
// Partes móveis sem custo parado: os triângulos da peça vão para o fim do índice da malha; parada, a malha desenha tudo (1 chamada);
// animando, a malha principal desenha só o resto e a peça é desenhada por uma malha "solta" que usa os MESMOS buffers (sem cópia).
import * as THREE from 'three';

const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const seg = (u, a, b) => ss((u - a) / (b - a));
const lerp = (a, b, t) => a + (b - a) * t;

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
  const testes = PARTES[id] || {}, nomes = ['pente', ...Object.keys(testes)];
  const partes = {}; for (const n of nomes) partes[n] = { malhas: [], M: new THREE.Matrix4(), vis: true };
  const base = [];
  for (const mesh of [...mt.grupo.children]) {
    if (!mesh.isMesh) continue; const g = mesh.geometry;
    if (!g.index) { const n = g.attributes.position.count, a = new (n > 65535 ? Uint32Array : Uint16Array)(n); for (let i = 0; i < n; i++) a[i] = i; g.setIndex(new THREE.BufferAttribute(a, 1)); }
    const idx = g.index.array, P = g.attributes.position, fx = (mesh.userData.faixas || {}).pente || [];
    const grupos = nomes.map(() => []), resto = [];
    for (let t = 0; t < idx.length; t += 3) {
      let k = -1;
      for (const [a, c] of fx) if (t >= a && t < a + c) { k = 0; break; }
      if (k < 0) {
        const i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2];
        const x = (P.getX(i0) + P.getX(i1) + P.getX(i2)) / 3, y = (P.getY(i0) + P.getY(i1) + P.getY(i2)) / 3, z = (P.getZ(i0) + P.getZ(i1) + P.getZ(i2)) / 3;
        for (let i = 1; i < nomes.length; i++) if (testes[nomes[i]](x, y, z)) { k = i; break; }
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
  pente_curta: { r: [0.35, 0.1, -0.5], p: [-0.045, 0.06, 0.03] },
  pente_longa: { r: [0.3, 0.35, -0.3], p: [-0.04, 0.12, -0.22] },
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

export class AnimFogo {
  constructor() {
    this.bala = null; this.saida = { D: null, E: null }; this._mE = new THREE.Matrix4(); this._mD = new THREE.Matrix4(); this._g = new THREE.Matrix4(); this._gi = new THREE.Matrix4();
    this._fr = {}; // frames de objetos por arma (cache)
  }
  // malha da bala/cartucho na mão (1 chamada só quando aparece)
  _garanteBala(raiz) {
    if (this.bala) { if (this.bala.parent !== raiz) raiz.add(this.bala); return this.bala; }
    const g = new THREE.CylinderGeometry(1, 1, 1, 10); g.rotateZ(Math.PI / 2); // eixo X (como o 'bala' do Blender)
    this.bala = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0xc8a050 })); this.bala.name = 'bala_na_mao'; this.bala.frustumCulled = false; this.bala.visible = false;
    raiz.add(this.bala); return this.bala;
  }
  /** Um quadro. st = { tipo: 'pente'|'abrir'|'ciclo'|'fechar'|'ciclar'|null, u: 0..1, n: balas na arma }; gp/gq = pose da arma (espaço da câmera, alterada aqui);
   *  M = Maos (H3 = frames dos objetos nas poses). Devolve true se algo anima. Deixa em this.saida.D/E: { p, q, pose, w } (alvo da mão no espaço da câmera). */
  quadro(F, mt, st, gp, gq, M, raiz) {
    const d = mt && mt.dados; this.saida.D = this.saida.E = null;
    const bala = this._garanteBala(raiz); bala.visible = false;
    if (!d || !st || !st.tipo || !M || !M.H3) { if (mt) ativarPartes(mt, false); return false; }
    if (!mt.partes) prepararPartes(mt, mt.id);
    const mec = MECANISMO[mt.id] || 'pente', u = Math.max(0, Math.min(1, st.u)), curta = d.tipo === 'curta';
    const inc = st.inc || INCLINA[mec === 'pente' ? (curta ? 'pente_curta' : 'pente_longa') : mec];
    const pr = mt.partes; for (const n in pr) { pr[n].M.identity(); pr[n].vis = true; }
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
      if (curta) { // pistola: o pente cai sozinho (botão), a mão esquerda busca outro embaixo, encaixa e bate na base
        dh = u < 0.5 ? D2 : u < 0.7 ? D2 : lerp(D2, 0.012, seg(u, 0.7, 0.78));
        dm = u < 0.4 ? 0.3 * seg(u, 0.1, 0.32) ** 2 : u < 0.78 ? dh : 0.012 * (1 - seg(u, 0.78, 0.81));
        E.w = seg(u, 0.04, 0.2) * (1 - seg(u, 0.86, 0.98)); E.fora = u < 0.5 ? seg(u, 0.04, 0.2) : 1 - seg(u, 0.5, 0.68);
        E.pente = u > 0.44 && u < 0.78; pr.pente.vis = u < 0.3 || u > 0.44;
      } else { // longas: a mão pega o pente, puxa, leva embora, volta com outro e encaixa
        const D1 = comp * 0.8 + 0.01;
        dh = dm = u < 0.2 ? 0 : u < 0.45 ? D1 * seg(u, 0.2, 0.32) : D2 * (1 - seg(u, 0.7, 0.8));
        E.w = seg(u, 0.04, 0.16) * (1 - seg(u, 0.86, 0.98)); E.fora = seg(u, 0.3, 0.42) - seg(u, 0.54, 0.68);
        E.pente = u > 0.16 && u < 0.86; pr.pente.vis = !(u > 0.43 && u < 0.52);
      }
      E.G = new THREE.Matrix4().makeTranslation(-up.x * dh, -up.y * dh, -up.z * dh).multiply(F0);
      pr.pente.M.makeTranslation(-up.x * dm, -up.y * dm, -up.z * dm);
      slap = seg(u, 0.78, 0.81) - seg(u, 0.81, 0.9);
    } else if (mec === 'bomba') {
      const tel = (s) => new THREE.Matrix4().makeTranslation(0, 0, d.telha.curso * s);
      const ax = [0, 0, 1], ay = [0, -1, 0], a = new THREE.Vector3(0, 1, -0.25).normalize().toArray(); // armas-v2.2: o cartucho sobe por baixo da janela (antes vinha de trás, por dentro do guarda-mato e do indicador)
      if (st.tipo === 'abrir') { g = seg(u, 0, 0.6); E.w = seg(u, 0.2, 0.7); E.pose = 'bala'; E.G = frame([carga[0], carga[1] - 0.05, carga[2] + 0.05], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; ciclo(carga, a, ax, ay, u); }
      else if (st.tipo === 'fechar') { // volta a mão para a telha e dá a bombada
        g = 1 - seg(u, 0.1, 0.5); const s = seg(u, 0.45, 0.62) - seg(u, 0.7, 0.88);
        pr.telha && pr.telha.M.copy(tel(s)); E.w = 1 - seg(u, 0.9, 1); E.pose = d.E.pose; E.G = tel(s).multiply(Ed); E.fora = 1 - seg(u, 0.0, 0.4);
      } else if (st.tipo === 'ciclar') { const s = seg(u, 0.04, 0.4) - seg(u, 0.5, 0.88); pr.telha && pr.telha.M.copy(tel(s)); E.w = 1; E.pose = d.E.pose; E.G = tel(s).multiply(Ed); dip = s; }
    } else if (mec === 'dupla') {
      const c = d.canos, ab = c.abre * Math.PI / 180, R = (s) => rotEm([1, 0, 0], c.eixo, -ab * s, new THREE.Matrix4());
      const sideX = (st.n || 0) % 2 ? -0.0105 : 0.0105;
      if (st.tipo === 'abrir') { g = seg(u, 0, 0.5); const s = seg(u, 0.1, 0.55); pr.canos.M.copy(R(s)); E.w = 1; E.pose = d.E.pose; E.G = R(s).multiply(Ed); E.fora = seg(u, 0.6, 1); }
      else if (st.tipo === 'ciclo') {
        g = 1; pr.canos.M.copy(R(1)); const P = new THREE.Vector3(sideX, carga[1], carga[2]).applyMatrix4(R(1)).toArray();
        const a = new THREE.Vector3(0, 0, -1).transformDirection(R(1)).toArray(); ciclo(P, a, [-a[0], -a[1], -a[2]], [0, 1, 0], u);
      } else if (st.tipo === 'fechar') { g = 1 - seg(u, 0.55, 1); const s = 1 - seg(u, 0.45, 0.8); pr.canos.M.copy(R(s)); E.w = 1 - seg(u, 0.9, 1); E.pose = d.E.pose; E.G = R(s).multiply(Ed); E.fora = 1 - seg(u, 0, 0.4); }
    } else if (mec === 'tambor') {
      const t = d.tambor, piv = [0, t.eixo[1] - 0.0215, 0], R = (s) => rotEm([0, 0, 1], piv, 1.45 * s, new THREE.Matrix4());
      const ax = [0, 0, 1], ay = [-0.3, 1, 0];
      if (st.tipo === 'abrir') { g = seg(u, 0, 0.45); pr.tambor.M.copy(R(seg(u, 0.2, 0.6))); E.w = seg(u, 0.35, 0.8); E.pose = 'bala'; E.G = frame([-0.03, 0, 0.08], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; pr.tambor.M.copy(R(1)); const P = new THREE.Vector3(0, t.eixo[1] + 0.0115, 0.0).applyMatrix4(R(1)).toArray(); ciclo(P, [0, 0, -1], ax, ay, u); }
      else if (st.tipo === 'fechar') { g = 1 - seg(u, 0.45, 1); pr.tambor.M.copy(R(1 - seg(u, 0.1, 0.4))); E.w = 1 - seg(u, 0.3, 0.9); E.pose = 'bala'; E.G = frame([-0.03, 0, 0.08], ax, ay, this._g.clone()); E.fora = 1; }
      // armas-v2.2: com o tambor aberto, o indicador da direita sai do gatilho e deita na armação (pose rec_<arma>, mesma pega)
      if (M.H3['rec_' + mt.id]) { D.pose = 'rec_' + mt.id; D.G = M4(d.D.G); D.w = st.tipo === 'abrir' ? seg(u, 0.1, 0.35) : st.tipo === 'fechar' ? 1 - seg(u, 0.4, 0.8) : 1; }
    } else if (mec === 'ferrolho') {
      const f = d.ferrolho, giro = f.giro * Math.PI / 180;
      const Hf = (a, b) => new THREE.Matrix4().makeTranslation(0, 0, f.curso * b).multiply(rotEm([0, 0, 1], [0, 0, 0], giro * a, new THREE.Matrix4()));
      const maca = (a, b) => Hf(a, b).multiply(frame(f.bola, [0.54, -0.41, -0.66], [0.7, 0.6, 0.2], new THREE.Matrix4())); // punho vem de trás/baixo/direita, dorso para cima-direita
      const ax = [0, 0, 1], ay = [0, 1, -0.3];
      let a = 0, b = 0;
      if (st.tipo === 'abrir') { g = seg(u, 0, 0.4); D.w = seg(u, 0.0, 0.25); a = seg(u, 0.28, 0.45); b = seg(u, 0.48, 0.7); E.w = seg(u, 0.55, 0.95); E.pose = 'bala'; E.G = frame([carga[0] - 0.02, carga[1] + 0.06, carga[2] + 0.03], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclo') { g = 1; D.w = 1; a = 1; b = 1; ciclo(carga, [0, -1, -0.2], ax, ay, u); }
      else if (st.tipo === 'fechar') { g = 1 - seg(u, 0.5, 1); D.w = 1 - seg(u, 0.6, 0.9); a = 1 - seg(u, 0.32, 0.48); b = 1 - seg(u, 0.08, 0.3); E.w = 1 - seg(u, 0.3, 0.95); E.pose = 'bala'; E.G = frame([carga[0] - 0.02, carga[1] + 0.06, carga[2] + 0.03], ax, ay, this._g.clone()); E.fora = 1; }
      else if (st.tipo === 'ciclar') { D.w = seg(u, 0, 0.16) * (1 - seg(u, 0.78, 0.98)); a = seg(u, 0.16, 0.3) - seg(u, 0.62, 0.74); b = seg(u, 0.3, 0.45) - seg(u, 0.48, 0.62); dip = 0.6 * (a > 0 ? 1 : 0) * D.w; }
      if (pr.ferrolho) pr.ferrolho.M.copy(Hf(a, b));
      D.pose = 'puxa'; D.G = maca(a, b);
    }
    ativarPartes(mt, true);
    // ---- arma: inclina em volta do punho (espaço da câmera)
    const gD = new THREE.Vector3().setFromMatrixPosition(M4(d.D.G));
    if (g > 0 || slap || dip) {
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
