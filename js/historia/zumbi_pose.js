// historia-v1 — pose dos zumbis (de pé, rastejando) em matrizes por parte. Usada pelo desenho (zombies.js / chefes.js) E pelo teste
// de acerto por parte (dano_local.js): o tiro acerta exatamente a caixa que aparece na tela.
// Partes: 0 tronco, 1 cabeça, 2 braço E, 3 braço D, 4 perna E, 5 perna D. Medidas = as caixas antigas do zumbi comum (zombies.js).
import * as THREE from 'three';

export const PARTES = ['torso', 'cabeca', 'bracoE', 'bracoD', 'pernaE', 'pernaD'];
// caixa de cada parte no espaço da parte: [meia-largura, y mínimo, y máximo, meia-profundidade] (braço/perna pendurados do pivô)
export const CAIXAS = [
  [0.25, -0.33, 0.33, 0.14],   // tronco 0,5 × 0,66 × 0,28 (centro)
  [0.14, -0.15, 0.15, 0.14],   // cabeça 0,28 × 0,3 × 0,28
  [0.07, -0.66, 0, 0.07],      // braço 0,14 × 0,66 × 0,14 (do ombro para baixo)
  [0.07, -0.66, 0, 0.07],
  [0.10, -0.85, 0, 0.10],      // perna 0,2 × 0,85 × 0,2 (do quadril para baixo)
  [0.10, -0.85, 0, 0.10],
];
export const COTO = 0.2; // membro cortado: sobra 20% do comprimento (coto vermelho escuro)

const _b = new THREE.Matrix4(), _l = new THREE.Matrix4(), _r = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(),
  _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _y = new THREE.Vector3(0, 1, 0), _u = new THREE.Vector3(1, 1, 1);

// raiz do corpo (pés no chão, frente = +z local). Rastejando: deitado de bruços, quadril na origem, cabeça para a frente.
export function raiz(z, out, esc) {
  out.compose(_p.set(z.x, z.y, z.z), _q.setFromAxisAngle(_y, z.yaw), esc ? _s.set(esc[0], esc[1], esc[0]) : _s.set(1, 1, 1));
  if (z.rasteja) {
    out.multiply(_l.makeTranslation(0, 0.2, 0)); out.multiply(_r.makeRotationX(1.42)); out.multiply(_l.makeTranslation(0, -0.86, 0));
  }
  return out;
}

// preenche M[0..5] com as matrizes de mundo das 6 partes (vivo). `corte` = membros cortados encolhem para o coto.
export function pose(z, M, esc) {
  if (z.poseOsso) return z.poseOsso(M); // historia-v2: personagem do Meshy → caixas tiradas dos ossos (chefe_modelo.js)
  if (z.bl !== undefined && !z.chefe && !z.rasteja) return poseComum(z, M, esc); // zumbis-v1: comum de pé (mistura suave, jeito próprio)
  raiz(z, _b, esc);
  const sw = Math.sin(z.phase), chase = z.state === 'chase', lean = z.rasteja ? 0 : (chase ? 0.22 : 0.1), C = z.corte, comum = z.bl !== undefined && !z.chefe;
  M[0].multiplyMatrices(_b, _l.compose(_p.set(0, 1.18, 0), _q.setFromEuler(_e.set(lean, 0, 0)), _u));
  const cab = z.rasteja ? -0.9 : 0.15; // rastejando: a cabeça levanta para olhar para a frente
  M[1].multiplyMatrices(_b, _l.compose(_p.set(0, 1.66, 0.1 + lean * 0.4), _q.setFromEuler(_e.set(cab, Math.sin(z.phase * 0.5) * 0.2, Math.sin(z.phase * 0.37) * 0.15)), _u));
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1;
    // braços: de pé, esticados para a frente; rastejando, puxando o corpo (um de cada vez)
    let armA = z.rasteja ? -2.75 + Math.sin(z.phase * 1.6 + s * Math.PI) * 0.55 : -1.35 + (chase ? Math.sin(z.phase * 2) * 0.15 : 0.35) + sw * 0.15 * sg;
    if (z.rasteja && comum) armA = -2.62 + Math.sin(z.phase * 1.6 + s * Math.PI) * 0.42; // zumbis-v1: comum rastejando — ombro até 175° (antes até 189°, além do possível)
    const ca = C && C[s ? 'bracoD' : 'bracoE'];
    M[2 + s].multiplyMatrices(_b, _l.compose(_p.set(0.32 * sg, 1.45, 0.05), _q.setFromEuler(_e.set(armA, 0, 0.08 * sg)), _s.set(1, ca ? COTO : 1, 1)));
    const pa = z.rasteja ? Math.sin(z.phase * 1.6 + s * Math.PI) * 0.12 : sw * 0.6 * sg;
    const cp = C && C[s ? 'pernaD' : 'pernaE'];
    M[4 + s].multiplyMatrices(_b, _l.compose(_p.set(0.12 * sg, 0.86, 0), _q.setFromEuler(_e.set(pa, 0, 0)), _s.set(1, cp ? COTO : 1, 1)));
  }
  return M;
}

// zumbis-v1: zumbi comum de pé. bl = mistura 0 (calmo) → 1 (perseguindo), suavizada no zombies.js: inclinação, braços e cabeça mudam
// aos poucos (antes pulavam de uma pose para outra). Jeito próprio: manca (uma perna curta, o corpo balança), um braço caído,
// cabeça torta; parado, respira e balança; atkA = bote (braços sobem e vão à frente ao atacar/bater em porta).
const _bb = new THREE.Matrix4();
function poseComum(z, M, esc) {
  raiz(z, _b, esc);
  const bl = z.bl, sw = Math.sin(z.phase), C = z.corte, mc = z.manca || 0, at = z.atkA || 0, oc = z.ocio || 0;
  const lean = 0.08 + 0.16 * bl + at * 0.12, rol = sw * (0.05 + 0.08 * mc) + Math.sin(oc * 0.9 + z.phase) * 0.02, bob = Math.abs(Math.cos(z.phase)) * 0.025 * (1 + mc);
  _bb.multiplyMatrices(_b, _l.makeTranslation(0, -bob * mc, 0));
  M[0].multiplyMatrices(_bb, _l.compose(_p.set(0, 1.18, 0), _q.setFromEuler(_e.set(lean, sw * 0.06, rol)), _u));
  const inc = z.inclina || 0;
  M[1].multiplyMatrices(_bb, _l.compose(_p.set(Math.sin(rol) * 0.05, 1.66, 0.1 + lean * 0.4), _q.setFromEuler(_e.set(0.15 - 0.1 * bl + Math.sin(oc * 0.7) * 0.05, Math.sin(z.phase * 0.5) * (0.2 - 0.08 * bl) + Math.sin(oc * 0.31) * 0.15 * (1 - bl), Math.sin(z.phase * 0.37) * 0.12 + inc + rol)), _u));
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1, caido = z.bracoCaido === s && bl < 0.95;
    let armA = -1.35 + 0.35 * (1 - bl) + Math.sin(z.phase * 2 + s) * 0.15 * bl + sw * 0.15 * sg + Math.sin(oc * 1.3 + s * 2) * 0.04;
    if (caido) armA = armA * bl + (-0.12 + sw * 0.2 * sg) * (1 - bl); // braço pendurado (levanta ao perseguir)
    armA += -0.55 * at * (1 + 0.3 * Math.sin(s * 3.1));
    const ca = C && C[s ? 'bracoD' : 'bracoE'];
    M[2 + s].multiplyMatrices(_bb, _l.compose(_p.set(0.32 * sg, 1.45, 0.05), _q.setFromEuler(_e.set(armA, 0, (0.08 + 0.1 * at) * sg * (caido ? 0.4 : 1))), _s.set(1, ca ? COTO : 1, 1)));
    const curta = mc && s === 0 ? 1 - 0.5 * mc : 1; // perna que manca balança menos
    let pa = sw * 0.6 * sg * curta; if (pa > 0.42) pa = 0.42; // quadril: flexão até 34° (frente, negativo), extensão até 24° (trás, positivo; limite anatômico 20–30°)
    const cp = C && C[s ? 'pernaD' : 'pernaE'];
    M[4 + s].multiplyMatrices(_bb, _l.compose(_p.set(0.12 * sg, 0.86, 0), _q.setFromEuler(_e.set(pa, 0, 0)), _s.set(1, cp ? COTO : 1, 1)));
  }
  return M;
}

// raio × caixas das partes. o/d no mundo; devolve { parte, t } da 1ª caixa atravessada até `max`, ou null.
// A transformação é afim: o ponto o + t·d vira O + t·D no espaço da parte com o MESMO t (metros do mundo). Sem alocar.
const _inv = new THREE.Matrix4(), _o = new THREE.Vector3(), _d = new THREE.Vector3(), O = [0, 0, 0], D = [0, 0, 0], LO = [0, 0, 0], HI = [0, 0, 0];
export function raioPartes(M, o, d, max, folga = 0.03) {
  let melhor = null;
  for (let i = 0; i < 6; i++) {
    _inv.copy(M[i]).invert();
    _o.copy(o).applyMatrix4(_inv); _d.copy(o).add(d).applyMatrix4(_inv).sub(_o);
    const c = CAIXAS[i]; LO[0] = -c[0] - folga; LO[1] = c[1] - folga; LO[2] = -c[3] - folga; HI[0] = c[0] + folga; HI[1] = c[2] + folga; HI[2] = c[3] + folga;
    O[0] = _o.x; O[1] = _o.y; O[2] = _o.z; D[0] = _d.x; D[1] = _d.y; D[2] = _d.z;
    let t0 = 0, t1 = max, ok = true;
    for (let a = 0; a < 3 && ok; a++) {
      if (Math.abs(D[a]) < 1e-9) { if (O[a] < LO[a] || O[a] > HI[a]) ok = false; continue; }
      let ta = (LO[a] - O[a]) / D[a], tb = (HI[a] - O[a]) / D[a]; if (ta > tb) { const x = ta; ta = tb; tb = x; }
      if (ta > t0) t0 = ta; if (tb < t1) t1 = tb; if (t0 > t1) ok = false;
    }
    if (ok && (!melhor || t0 < melhor.t)) melhor = { parte: PARTES[i], t: t0, i };
  }
  return melhor;
}

// parte mais perto de um ponto (quando o raio não atravessa caixa nenhuma: acerto de raspão na cápsula, golpe com mira assistida)
const _c = new THREE.Vector3();
export function partePerto(M, pt) {
  let best = 1e9, k = 0;
  for (let i = 0; i < 6; i++) {
    const c = CAIXAS[i]; _c.set(0, (c[1] + c[2]) / 2, 0).applyMatrix4(M[i]);
    const d = _c.distanceToSquared(pt); if (d < best) { best = d; k = i; }
  }
  return PARTES[k];
}
export function novasMatrizes() { return [0, 1, 2, 3, 4, 5].map(() => new THREE.Matrix4()); }
