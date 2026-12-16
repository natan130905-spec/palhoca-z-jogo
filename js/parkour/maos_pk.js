// parkour-v1 — MÃOS dos movimentos (puro: sem three.js). Devolve a pose das duas mãos no espaço da câmera (mesmo formato dos quadros-chave
// do maos.js: p = pulso [x, y, z] (x é multiplicado por kx no maos.js), r = giro Euler, f = dedos [poseA, poseB, mistura]) e o peso w.
// Os pontos de APOIO (beiral, peitoril, degrau) vêm do mundo, já levados para o espaço da câmera por parkour.js, e são PRESOS numa caixa
// segura (CAIXA): qualquer ponto dentro dela passa no teste de articulações (test/parkour/pk_articulacoes.mjs varre os cantos da caixa).
// Animações com item (rasgar a roupa, limpar a janela com o pano) são quadros-chave normais, registradas no maos.js (ANIMS_PK).
import { registrarAnim } from '../maos.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// caixa segura do pulso DIREITO (a esquerda é o espelho em x). y mais alto só na escalada (mãos no beiral acima dos olhos).
// salto/janela: a caixa fica DENTRO da vista (|y|/|z| < tan(meio FOV) ≈ 0,6): as mãos no muro/peitoril aparecem na tela (antes o canto
// de baixo y −0,4 z −0,32 ficava abaixo da tela quando o obstáculo passava por baixo do corpo)
export const CAIXA = { x: [0.065, 0.16], y: [-0.17, -0.06], z: [-0.5, -0.42] };
export const CAIXA_ALTA = { x: [0.08, 0.2], y: [-0.22, 0.13], z: [-0.5, -0.36] }; // y −0,22…+0,13: a câmera das mãos (65° vertical) mostra |y| ≤ 0,64·|z| — no fim da escalada/saída da escada a mão fica na tela (antes ia a −0,4 e sumia)
export function prende(p, L, alta) { const C = alta ? CAIXA_ALTA : CAIXA, s = L === 'D' ? 1 : -1;
  return [s * cl(s * p[0], C.x[0], C.x[1]), cl(p[1], C.y[0], C.y[1]), cl(p[2], C.z[0], C.z[1])]; }

// giros (Euler XYZ, espelhados para a esquerda pelo maos.js)
const R_APOIO = [-0.25, 0.3, 0.1];    // palma para baixo, dedos para a frente e um pouco para dentro (mão espalmada no muro)
const R_BEIRAL = [0.35, 0.25, 0.05];  // mão por cima do beiral, dedos fechando na borda
const R_DEGRAU = [0.95, 0.2, 0.05];   // segurando o degrau da escada (por cima)
const R_CHAO = [-0.45, 0.1, 0.35];    // deslizando: mão de apoio aberta para baixo, ao lado
const F_APOIO = ['aberta', 'relaxada', 0.35], F_BEIRAL = ['aberta', 'segura', 0.55], F_DEGRAU = ['aberta', 'segura', 0.85], F_SOLTA = ['aberta', 'relaxada', 0.2];

// giro da mão alinhado com o antebraço (ombro → pulso no plano do chão): sem isso o pulso desvia para o lado (ulnar) nos cantos da caixa.
// Ombro direito aproximado (maos.js, celular deitado): x 0,143, z −0,18. A esquerda usa |x| (o maos.js espelha o giro).
const OMBRO = [0.143, -0.18];
export function alinha(p, base, vies = 0.08) { const dx = Math.abs(p[0]) - OMBRO[0], dz = p[2] - OMBRO[1]; return [base[0], Math.atan2(-dx, -dz) + vies, base[2]]; }
// envelope: entra em `a` segundos de u, fica, sai nos últimos `b`
const env = (u, a, b) => Math.min(ss(u / a), ss((1 - u) / b));
// em DUAS etapas (como as animações do maos.js): primeiro a mão solta da pegada e vai ao REPOUSO (w), só depois vai do repouso ao apoio (m);
// na saída, o contrário. A mão que está LIVRE (sem pegada) não passa pelo REP: o maos.js leva ela do repouso dela ao apoio (aD/aE, raD/raE) por m.
// Misturar a pegada direto com o apoio dobrava o pulso de lado (ulnar ~40°) nos quadros do meio.
// a esquerda usa o mesmo repouso da mão livre do maos.js V3.1 (pos −0,275·kx, −0,135, −0,37; giro REPOUSO3_E [0,3, −0,3, −0,4] já espelhado)
const REP = { D: [0.2, -0.36, -0.3], E: [-0.275, -0.135, -0.37] }, REP_R = { D: [0.3, 0.3, 0.6], E: [0.3, 0.3, -0.4] };
function etapas(u, a, b) { const sai = ss((1 - u) / b), saiM = ss((1 - u - 0.75 * b) / b);
  if (!(a > 0)) return { w: sai, m: saiM }; // já entra com as mãos no apoio (vindo da escada de mão)
  return { w: Math.min(ss(u / a), sai), m: Math.min(ss((u - 0.75 * a) / a), saiM) }; }
function doRepouso(L, p, r, m) { return [lerp3(REP[L], p, m), lerp3(REP_R[L], r, m)]; }

// apoio = { D: [x,y,z], E: [x,y,z] } (pontos no espaço da câmera, já com o lado), u = 0..1 do movimento
export function poseMov(tipo, u, apoio, cheio = false) {
  if (tipo === 'salto' || tipo === 'janela') {
    const { w, m } = etapas(u, tipo === 'janela' ? 0.14 : 0.13, 0.2), D0 = prende(apoio.D, 'D'), E0 = prende(apoio.E, 'E');
    // no meio as mãos empurram (o corpo passa por cima): sobem um pouco para a câmera
    const k = ss((u - 0.4) / 0.25) * 0.6, D1 = lerp3(D0, [D0[0], D0[1] + 0.04, D0[2] + 0.06], k), E1 = lerp3(E0, [E0[0], E0[1] + 0.04, E0[2] + 0.06], k);
    const raD = alinha(D1, R_APOIO), raE = alinha(E1, R_APOIO), [D, rD] = doRepouso('D', D1, raD, m), [E, rE] = doRepouso('E', E1, raE, m);
    return { w, m, D, E, rD, rE, aD: D1, aE: E1, raD, raE, fD: F_APOIO, fE: F_APOIO };
  }
  if (tipo === 'escalada') {
    const { w, m } = etapas(u, cheio ? 0 : 0.11, 0.17), D0 = prende(apoio.D, 'D', true), E0 = prende(apoio.E, 'E', true), k = ss((u - 0.3) / 0.45);
    const f = k < 0.5 ? F_BEIRAL : ['aberta', 'relaxada', 0.35], R = lerp3(R_BEIRAL, R_APOIO, k);
    const raD = alinha(D0, R), raE = alinha(E0, R), [D, rD] = doRepouso('D', D0, raD, m), [E, rE] = doRepouso('E', E0, raE, m);
    return { w, m, D, E, rD, rE, aD: D0, aE: E0, raD, raE, fD: f, fE: f };
  }
  if (tipo === 'deslize') {
    const w = env(u, 0.2, 0.3);
    return { w, E: [-0.2, -0.38, -0.36], rE: R_CHAO, fE: ['relaxada', 'aberta', 0.8] }; // só a esquerda (a direita segue com a arma)
  }
  return { w: 0 };
}

// ESCADA DE MÃO: mão sobre mão. fase = metros subidos / passo dos degraus. A mão que segura desce junto com o degrau (a mesma velocidade
// da subida: parece presa no degrau); a outra solta e sobe por fora (arco) até o próximo degrau. y0 = altura do degrau "de cima" na tela.
export const PASSO_DEGRAU = 0.3;
export function poseEscada(fase, w = 1) {
  const mao = (L, off) => {
    let f = ((fase + off) % 2 + 2) % 2, p, fd, r;
    // segura e desce com o degrau de +0,12 a −0,18 (a tela mostra ±0,2 a 0,44 m: as duas mãos ficam sempre visíveis)
    if (f < 1) { p = [0.13, 0.12 - PASSO_DEGRAU * f, -0.44]; fd = F_DEGRAU; r = R_DEGRAU; }
    else { const a = ss(f - 1); p = [0.15, -0.18 + 0.3 * a, -0.44 + 0.08 * Math.sin(Math.PI * a)]; fd = ['aberta', 'segura', 0.85 * (1 - Math.sin(Math.PI * a))]; r = lerp3(R_DEGRAU, [0.7, 0.25, 0.05], Math.sin(Math.PI * a)); }
    const q = prende([L === 'D' ? p[0] : -p[0], p[1], p[2]], L, true), rq = alinha(q, r), [a, b] = doRepouso(L, q, rq, m); return [a, b, fd, q, rq];
  };
  // w (0..1) entra em duas etapas: solta da pegada (l) e só depois vai ao degrau (m)
  const m = ss((w - 0.45) / 0.55); w = ss(Math.min(1, w / 0.5));
  const [D, rD, fD, aD, raD] = mao('D', 0), [E, rE, fE, aE, raE] = mao('E', 1);
  return { w, m, D, E, rD, rE, fD, fE, aD, aE, raD, raE };
}

// ---------------------------------------------------------------- quadros-chave com item (maos.js ANIMS)
const REP_D = [0.2, -0.36, -0.3], REP_E = [-0.22, -0.36, -0.3], REP_RD = [0.3, 0.3, 0.6], REP_RE = [0.3, 0.2, 0.3];
const EMP_R = [1.35, 0.25, 0.1];
export const ANIMS_PK = {
  // rasgar a roupa: as duas mãos seguram o pano à frente e puxam para os lados em 3 trancos
  pk_rasgar: { dur: 1.6, livre: 1, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: REP_RD, fD: ['segura', 'segura', 0], pE: REP_E, rE: REP_RE, fE: ['relaxada', 'relaxada', 0], iv: 1 },
    { t: 0.2, baixa: 1, lD: 0.5, lE: 0.5 },
    { t: 0.42, lD: 1, lE: 1, pD: [0.06, -0.2, -0.36], rD: [0.5, 0.25, 0.9], pE: [-0.06, -0.2, -0.36], rE: [0.5, 0.25, 0.9], fE: ['relaxada', 'segura', 1] },
    { t: 0.6, pD: [0.11, -0.19, -0.36], pE: [-0.11, -0.19, -0.36] }, { t: 0.7, pD: [0.08, -0.2, -0.36], pE: [-0.08, -0.2, -0.36] },
    { t: 0.86, pD: [0.13, -0.18, -0.36], pE: [-0.13, -0.18, -0.36] }, { t: 0.96, pD: [0.09, -0.2, -0.36], pE: [-0.09, -0.2, -0.36] },
    { t: 1.12, pD: [0.17, -0.2, -0.34], pE: [-0.17, -0.2, -0.34], fE: ['relaxada', 'segura', 1] }, // rasgou
    { t: 1.36, pD: REP_D, rD: REP_RD, pE: REP_E, rE: REP_RE, baixa: 1, lD: 1, lE: 1, fE: ['relaxada', 'relaxada', 0] }, { t: 1.37, iv: 0 },
    { t: 1.6, baixa: 0, lD: 0, lE: 0 }] },
  // limpar a janela: a direita passa o pano no batente em círculos; a esquerda apoia no peitoril
  pk_limpar: { dur: 2.4, livre: 1, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: REP_RD, fD: ['segura', 'segura', 0], pE: REP_E, rE: REP_RE, fE: ['relaxada', 'aberta', 0], iv: 1 },
    { t: 0.15, baixa: 0.5, lE: 0.5, pE: REP_E, rE: REP_RE },
    { t: 0.32, baixa: 1, lD: 1, lE: 1, pD: [0.06, -0.15, -0.46], rD: EMP_R, fD: ['segura', 'empurra', 0.6], pE: [-0.13, -0.26, -0.44], rE: [-0.25, 0.3, 0.1], fE: ['aberta', 'relaxada', 0.35] },
    ...Array.from({ length: 6 }, (_, i) => { const a = i * Math.PI / 1.5; return { t: 0.5 + i * 0.25, pD: [0.07 + 0.035 * Math.cos(a), -0.15 + 0.03 * Math.sin(a), -0.47] }; }),
    { t: 2.05, pD: REP_D, rD: REP_RD, pE: REP_E, rE: REP_RE, baixa: 1, lD: 1, lE: 1 }, { t: 2.06, iv: 0 },
    { t: 2.4, baixa: 0, lD: 0, lE: 0 }] },
};
for (const n in ANIMS_PK) registrarAnim(n, ANIMS_PK[n]);
