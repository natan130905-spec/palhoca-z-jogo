// Etapa 5 — DETALHE 3D (PLANO §8): piso em peças com juntas (fugas) rebaixadas e peças faltando/trincadas/soltas, revestimento
// interno (reboco de 1,2 cm) com buracos de verdade mostrando o tijolo, rachaduras em relevo, meia parede de azulejo, rodapé,
// tomadas; por fora (só nas casas perto): remendos de reboco caído com tijolo à mostra, rachaduras nos cantos das janelas e
// quinas chanfradas/lascadas.
// - Só DADOS (Float32Array de posição, normal, UV no atlas de detalhe e cor por vértice), sem three.js: roda no Node.
// - Determinístico pelo id do prédio (semente própria DET_SEED; não usa o sorteio da cidade nem o da planta/mobília).
// - Nível 'P' (perto): geometria. Nível 'M' (médio): placa lisa por cômodo com a junta desenhada no atlas (Médio/Alto ganham
//   o normal map no material). Longe: nada.
// - Cada pedaço é agrupado pela chave do que o segura: 'c:<id>' peça de parede (externa/interna), 'l:<id>' laje,
//   'd:<w>:<k>' trecho de divisória, 'p' piso do térreo. O gerente (detalhe_jogo.js) só desenha os grupos cujo suporte está de pé:
//   a parede caiu/rachou em quadrados → o reboco dela some (a destruição continua a mesma; o detalhe não tem colisor).
// Limites honestos: o piso novo fica no máximo 6 mm acima do piso antigo (o piso antigo continua lá embaixo), então a junta tem
// 3,5 mm e a peça faltando mostra o contrapiso a 5 mm; o reboco tem 1,2 cm (o buraco vai até o tijolo, na face da parede);
// a rachadura é um sulco entre lábios de ~1,5 mm (não corta o reboco); na fachada o relevo é ~8 mm (sobre a parede).
import { hashId, ESP } from './planta.js';

export const DET_VER = 1;
export const DET_SEED = 0x1a7e5101 ^ 0xde7a;           // derivada do INT_SEED (PLANO §10.3)
export const REV = 0.012;                              // espessura do reboco interno (m)
export const DESLOC_PAREDE = 0.014;                     // a mobília pendurada vem esse tanto para fora da face da parede
export const PISO_TOPO = 0.006, PISO_REJ = 0.0025, PISO_FUNDO = 0.001; // acima do piso antigo (topo da peça, junta, contrapiso)
const CHF = 0.002, TIJ = 0.0015;                        // chanfro da peça; tijolo a 1,5 mm da face (sobre a parede)
export const FUROS = {                                  // = HOLES de houses.js (+ porta de aço), em unidades da peça
  win: [-0.25, 0.25, -0.1, 0.3], winB: [-0.25, 0.25, -0.1, 0.3], door: [-0.2, 0.2, -0.5, 0.2], shop: [-0.44, 0.44, -0.4, 0.36], roll: [-0.44, 0.44, -0.5, 0.3],
};
const WT = 0.22;
export const TETO_P = [14000, 30000, 55000];            // triângulos de uma casa no nível P (Leve / Médio / Alto)
export const TETO_M = [1500, 3000, 5000];               // nível M (placas)

// ------------------------------------------------------------------ atlas de detalhe (desenhado no jogo, detalhe_jogo.js)
export const ATLAS_DET = 1024;
export const REGIOES = ['ceramica', 'azulejo', 'porcelanato', 'taco', 'cimento', 'argamassa', 'contrapiso', 'tijolo',
  'reboco', 'emboco', 'madeira', 'm_ceramica', 'm_azulejo', 'm_porcelanato', 'm_taco', 'm_cimento'];
export const REGD = {}; REGIOES.forEach((n, i) => { REGD[n] = [(i % 4) * 256, (i >> 2) * 256, 256, 256]; });
// metros que cada região representa (textura de uma peça é uma janela dentro dela; a placa M repete a região inteira)
export const ESCALA = { ceramica: 1.0, azulejo: 0.6, porcelanato: 1.2, taco: 1.0, cimento: 2.0, argamassa: 1, contrapiso: 1, tijolo: 0.9, reboco: 3.2, emboco: 1, madeira: 1,
  m_ceramica: 1.8, m_azulejo: 1.8, m_porcelanato: 1.8, m_taco: 1.8, m_cimento: 1.8 };
const PAD = 4;
export function uvR(r, un, vn) {
  const R = REGD[r]; un = un < 0 ? 0 : un > 1 ? 1 : un; vn = vn < 0 ? 0 : vn > 1 ? 1 : vn;
  return [(R[0] + PAD + un * (R[2] - 2 * PAD)) / ATLAS_DET, 1 - (R[1] + PAD + (1 - vn) * (R[3] - 2 * PAD)) / ATLAS_DET];
}

// ------------------------------------------------------------------ utilidades
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const lin = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255].map(c => Math.pow(c, 2.2));
const mul = (c, k) => [c[0] * k, c[1] * k, c[2] * k];
const frac = (x) => x - Math.floor(x);
const PINTURAS = [0xeeeae0, 0xe6d8bc, 0xcfe0c8, 0xc8d8e6, 0xefe2b0, 0xead0c8, 0xd8d6d0, 0xf2efe6].map(lin);
const COR_REJ = lin(0x8a857c), COR_FUNDO = lin(0xd2cdc4), COR_SULCO = lin(0x2a2622), COR_EMBOCO = lin(0xb0a796), BRANCO = [1, 1, 1];
// QA final: COR_FUNDO era lin(0x77736b) (0,18) × textura do contrapiso (~0,2) → peça faltando saía quase preta (azul-marinho no Médio); agora ~0,63 (cinza do cimento, ainda mais escuro que a peça).

// buffer de triângulos soltos (o gerente copia direto para a malha fundida)
class Buf {
  constructor() { this.p = []; this.n = []; this.u = []; this.c = []; }
  get nTri() { return this.p.length / 9; }
  t3(A, B, C, uA, uB, uC, cA, cB, cC, N) {
    this.p.push(A[0], A[1], A[2], B[0], B[1], B[2], C[0], C[1], C[2]);
    this.n.push(N[0], N[1], N[2], N[0], N[1], N[2], N[0], N[1], N[2]);
    this.u.push(uA[0], uA[1], uB[0], uB[1], uC[0], uC[1]);
    this.c.push(cA[0], cA[1], cA[2], cB[0], cB[1], cB[2], cC[0], cC[1], cC[2]);
  }
  // quadrilátero (pontos em volta); c = 1 cor ou 4; Ne = normal esperada (só o sentido: a normal usada é a da face)
  q(A, B, C, D, uA, uB, uC, uD, c, Ne) {
    const cs = Array.isArray(c[0]) ? c : [c, c, c, c];
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz);
    if (l < 1e-12) return;
    nx /= l; ny /= l; nz /= l;
    if (nx * Ne[0] + ny * Ne[1] + nz * Ne[2] < 0) { const N = [-nx, -ny, -nz]; this.t3(A, D, C, uA, uD, uC, cs[0], cs[3], cs[2], N); this.t3(A, C, B, uA, uC, uB, cs[0], cs[2], cs[1], N); return; }
    const N = [nx, ny, nz]; this.t3(A, B, C, uA, uB, uC, cs[0], cs[1], cs[2], N); this.t3(A, C, D, uA, uC, uD, cs[0], cs[2], cs[3], N);
  }
  tri(A, B, C, uA, uB, uC, c, Ne) {
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return;
    nx /= l; ny /= l; nz /= l;
    if (nx * Ne[0] + ny * Ne[1] + nz * Ne[2] < 0) this.t3(A, C, B, uA, uC, uB, c, c, c, [-nx, -ny, -nz]); else this.t3(A, B, C, uA, uB, uC, c, c, c, [nx, ny, nz]);
  }
  fim() { return { pos: new Float32Array(this.p), nor: new Float32Array(this.n), uv: new Float32Array(this.u), cor: new Float32Array(this.c), n: this.p.length / 3 }; }
}

// referencial de uma face vertical: o = ponto da face, ax = ao longo, an = normal (para quem olha); P(a, y, d) = mundo
function face(o, ax, an) { return { o, ax, an, P: (a, y, d) => [o[0] + ax[0] * a + an[0] * d, y, o[2] + ax[2] * a + an[2] * d] }; }
const yawEixos = (ry) => ({ X: [Math.cos(ry), 0, -Math.sin(ry)], Z: [Math.sin(ry), 0, Math.cos(ry)] });

// ------------------------------------------------------------------ descrição (lida do mundo, só números)
export function entradaDetalhe(W, b) {
  const i = b.info, chs = b._chs || (b._chs = b.cell.chunks.filter(c => c.b === b.id));
  const paredes = [], lajes = [];
  for (const ch of chs) {
    if (ch.kind === 2 && ch.t === 'slab') { lajes.push({ id: ch.id, f: ch.f, x: ch.x, z: ch.z, sx: ch.sx - 0.02, sz: ch.sz - 0.02 }); continue; }
    if (ch.kind !== 0 || ch.muro || ch.t === 'gable' || ch.f >= b.F) continue;
    const c = ch.col || { r: 0.9, g: 0.9, b: 0.88 }, g = ch.inner && ch.v ? ch.v : ch; // parede interna recortada no contorno (world._recortar)
    if (g.fora) continue;
    paredes.push({ id: ch.id, f: ch.f, x: g.x, y: g.y, z: g.z, sx: g.sx, sy: g.sy, sz: g.sz, ry: ch.ry, t: ch.t, inner: !!ch.inner, e: ch.e, s: ch.s, cor: [c.r, c.g, c.b] });
  }
  const n = b.poly.length; let rect = n === 4;
  if (rect) for (let e = 0; e < 4; e++) { const a = b.poly[e], q = b.poly[(e + 1) % 4], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1;
    if (Math.max(Math.abs((dx * i.ux + dz * i.uz) / l), Math.abs((dx * i.vx + dz * i.vz) / l)) < 0.9994) rect = false; }
  return { id: b.id, F: b.F, h: b.h, FL: b.FL, rect, poly: b.poly.map(p => [p[0], p[1]]), eixo: { ux: i.ux, uz: i.uz, vx: i.vx, vz: i.vz },
    paredes, lajes, edges: (b.edges || []).map(e => ({ ns: e.ns, a: [e.a[0], e.a[1]], ux: e.ux, uz: e.uz, L: e.L, ids: Array.from(e.ids) })),
    inner: b.inner && b.inner[0] ? { ns: b.inner[0].ns, ids: Array.from(b.inner[0].ids) } : null };
}

// ------------------------------------------------------------------ tipo de piso e aparência por cômodo
const ACESSIVEL = (tc) => tc !== 'oco' && tc !== 'inacessivel' && tc !== 'arquibancada';
export function tipoPiso(tc, estado, hh) {
  if (tc === 'banheiro') return 'azulejo';
  if (tc === 'cozinha') return 'azulejo';
  if (tc === 'servico') return hh % 2 ? 'cimento' : 'azulejo';
  if (tc === 'estoque' || tc === 'deposito') return 'cimento';
  if (tc === 'galpao') return 'cimento';
  if (tc === 'salao' || tc === 'loja' || tc === 'portaria' || tc === 'atendimento' || tc === 'igreja' || tc === 'escola') return 'porcelanato';
  return estado !== 'conservada' && hh % 3 === 0 ? 'taco' : 'ceramica';
}
const TAM_PECA = { ceramica: [0.45, 0.45], azulejo: [0.3, 0.3], porcelanato: [0.6, 0.6], taco: [0.45, 0.09], cimento: [1.5, 1.5] };
function tintaPiso(tipo, hh) {
  if (tipo === 'ceramica') return [lin(0xe8dcc4), lin(0xd8d0c4), lin(0xe0c8a8), lin(0xc8c0b8)][hh % 4];
  if (tipo === 'azulejo') return [lin(0xffffff), lin(0xe8eef2), lin(0xf0e8d8)][hh % 3];
  if (tipo === 'porcelanato') return [lin(0xf4f2ee), lin(0xd8d4cc), lin(0xe8e0d0)][hh % 3];
  if (tipo === 'taco') return [lin(0xffffff), lin(0xe0c8b0), lin(0xc8a888)][hh % 3];
  return [lin(0xe8e6e0), lin(0xf0a080), lin(0xd8d8d8)][hh % 3]; // cimento: cinza, vermelhão, cinza claro
}
const ESTADOS = { conservada: { falta: 0.004, trinca: 0.012, solta: 0.004, buraco: 0.25, rach: 0.5, bala: 0 },
  velha: { falta: 0.02, trinca: 0.045, solta: 0.012, buraco: 0.9, rach: 1.4, bala: 0.05 },
  saqueada: { falta: 0.06, trinca: 0.09, solta: 0.03, buraco: 1.8, rach: 2.2, bala: 0.35 } };
// = estadoCasa da mobília (mesma semente e mesmo 1º sorteio de mobilia.js): reboco e móveis contam a mesma história
export function estadoDe(id) { const e = rng(hashId(id, 7))(); return e < 0.4 ? 'conservada' : e < 0.8 ? 'velha' : 'saqueada'; }

// ------------------------------------------------------------------ PISO: peças com chanfro e junta rebaixada (nível P)
function* pisoPecas(B, ret, clip, y0, tipo, cor, E, rnd, Lw, dentro, chanfro) { // 1 fiada por passo
  const [s0, , t0] = ret, [c0, c1, d0, d1] = clip;
  const [ts, tt] = TAM_PECA[tipo], gap = tipo === 'cimento' ? 0.006 : tipo === 'taco' ? 0.0015 : 0.004, g2 = gap / 2;
  const yT = y0 + PISO_TOPO, yR = y0 + PISO_REJ, yF = y0 + PISO_FUNDO, UP = [0, 1, 0], reg = tipo, Es = ESCALA[reg];
  const P3 = (s, t, y) => { const [x, z] = Lw(s, t); return [x, y, z]; };
  const nI = Math.ceil((c1 - s0) / ts - 1e-6), nJ = Math.ceil((d1 - t0) / tt - 1e-6);
  const i0 = Math.max(0, Math.floor((c0 - s0) / ts)), j0 = Math.max(0, Math.floor((d0 - t0) / tt));
  const est = ESTADOS[E] || ESTADOS.velha, temFalta = tipo !== 'cimento';
  for (let j = j0; j < nJ; j++) {
    const off = tipo === 'taco' ? (j % 2) * ts / 2 : 0; // taco: fiadas desencontradas
    const ta = Math.max(d0, t0 + j * tt), tb = Math.min(d1, t0 + (j + 1) * tt); if (tb - ta < 0.02) continue;
    let run0 = null; const fechaRun = (sEnd) => { if (run0 === null) return; if (sEnd - run0 > 0.005) B.q(P3(run0, ta, yR), P3(sEnd, ta, yR), P3(sEnd, tb, yR), P3(run0, tb, yR), uvR('argamassa', 0.2, 0.2), uvR('argamassa', 0.8, 0.2), uvR('argamassa', 0.8, 0.8), uvR('argamassa', 0.2, 0.8), COR_REJ, UP); run0 = null; };
    const iA = i0 - (off ? 1 : 0);
    for (let i = iA; i <= nI; i++) {
      const sa = Math.max(c0, s0 + i * ts + off), sb = Math.min(c1, s0 + (i + 1) * ts + off); if (sb - sa < 0.02) continue;
      const r = rnd(), sm = (sa + sb) / 2, tm = (ta + tb) / 2;
      if (dentro && !(dentro(sa, ta) && dentro(sb, ta) && dentro(sb, tb) && dentro(sa, tb) && dentro(sm, ta) && dentro(sm, tb) && dentro(sa, tm) && dentro(sb, tm))) { fechaRun(sa); continue; } // peça com canto fora do contorno (prédio fora de esquadro / não retangular)
      if (temFalta && r < est.falta) { // peça faltando: contrapiso + caquinhos
        fechaRun(sa);
        B.q(P3(sa, ta, yF), P3(sb, ta, yF), P3(sb, tb, yF), P3(sa, tb, yF), uvR('contrapiso', 0, 0), uvR('contrapiso', (sb - sa), 0), uvR('contrapiso', (sb - sa), (tb - ta)), uvR('contrapiso', 0, (tb - ta)), COR_FUNDO, UP);
        const nc = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < nc; k++) { const cs = sa + (0.15 + 0.7 * rnd()) * (sb - sa), ct = ta + (0.15 + 0.7 * rnd()) * (tb - ta), rr = Math.min(0.02 + 0.03 * rnd(), 0.3 * Math.min(sb - sa, tb - ta)), a0 = rnd() * 6.28, hgt = yF + 0.003 + 0.004 * rnd();
          const pts = [0, 1, 2].map(q => P3(cs + Math.cos(a0 + q * 2.1) * rr, ct + Math.sin(a0 + q * 2.1) * rr, yF)), top = P3(cs, ct, hgt), uC = uvR(reg, rnd(), rnd());
          for (let q = 0; q < 3; q++) B.tri(pts[q], pts[(q + 1) % 3], top, uC, uC, uC, mul(cor, 0.85), UP); }
        continue;
      }
      if (run0 === null) run0 = sa;
      // peça: topo (inteiro ou trincado), 4 chanfros até a junta; solta = um canto 2 mm mais alto
      const x0 = sa + g2, x1 = sb - g2, z0 = ta + g2, z1 = tb - g2; if (x1 - x0 < 0.01 || z1 - z0 < 0.01) continue;
      const sol = r > 1 - est.solta, dy = sol ? [0, 0.0018 * rnd(), 0.0018, 0.0006] : [0, 0, 0, 0];
      const k = 0.94 + 0.12 * rnd(), cT = mul(cor, k), cC = mul(cor, k * 0.82);
      const uo = rnd() * Math.max(0, 1 - (x1 - x0) / Es), vo = rnd() * Math.max(0, 1 - (z1 - z0) / Es);
      const U = (s, t) => uvR(reg, uo + (s - x0) / Es, vo + (t - z0) / Es);
      const c = chanfro ? Math.min(CHF, (x1 - x0) / 4, (z1 - z0) / 4) : 0; // sem chanfro (Leve/Médio): topo + junta = 2 triângulos por peça
      const T = [[x0 + c, z0 + c], [x1 - c, z0 + c], [x1 - c, z1 - c], [x0 + c, z1 - c]].map(([s, t], q) => [s, t, yT + dy[q]]);
      const O = [[x0, z0], [x1, z0], [x1, z1], [x0, z1]].map(([s, t], q) => [s, t, yR + 0.0005 + dy[q] * 0.5]);
      const p = (v) => P3(v[0], v[1], v[2]), u = (v) => U(v[0], v[1]);
      if (r > est.falta && r < est.falta + est.trinca && tipo !== 'taco') { // trinca: 2 partes, a 2ª 1 mm mais baixa, risco de 2 mm entre elas
        const ax = rnd() < 0.5, f1 = 0.25 + 0.5 * rnd(), f2 = 0.25 + 0.5 * rnd(), w = 0.001;
        if (ax) { const m1 = T[0][0] + (T[1][0] - T[0][0]) * f1, m2 = T[3][0] + (T[2][0] - T[3][0]) * f2;
          const A = [T[0], [m1 - w, T[0][1], T[0][2]], [m2 - w, T[3][1], T[3][2]], T[3]], Bq = [[m1 + w, T[1][1], T[1][2] - 0.001], [T[1][0], T[1][1], T[1][2] - 0.001], [T[2][0], T[2][1], T[2][2] - 0.001], [m2 + w, T[2][1], T[2][2] - 0.001]];
          B.q(p(A[0]), p(A[1]), p(A[2]), p(A[3]), u(A[0]), u(A[1]), u(A[2]), u(A[3]), cT, UP); B.q(p(Bq[0]), p(Bq[1]), p(Bq[2]), p(Bq[3]), u(Bq[0]), u(Bq[1]), u(Bq[2]), u(Bq[3]), mul(cT, 0.97), UP);
          T[1] = Bq[1]; T[2] = Bq[2];
        } else { const m1 = T[0][1] + (T[3][1] - T[0][1]) * f1, m2 = T[1][1] + (T[2][1] - T[1][1]) * f2;
          const A = [T[0], T[1], [T[1][0], m2 - w, T[1][2]], [T[0][0], m1 - w, T[0][2]]], Bq = [[T[0][0], m1 + w, T[3][2] - 0.001], [T[1][0], m2 + w, T[2][2] - 0.001], [T[2][0], T[2][1], T[2][2] - 0.001], [T[3][0], T[3][1], T[3][2] - 0.001]];
          B.q(p(A[0]), p(A[1]), p(A[2]), p(A[3]), u(A[0]), u(A[1]), u(A[2]), u(A[3]), cT, UP); B.q(p(Bq[0]), p(Bq[1]), p(Bq[2]), p(Bq[3]), u(Bq[0]), u(Bq[1]), u(Bq[2]), u(Bq[3]), mul(cT, 0.97), UP);
          T[2] = Bq[2]; T[3] = Bq[3];
        }
      } else B.q(p(T[0]), p(T[1]), p(T[2]), p(T[3]), u(T[0]), u(T[1]), u(T[2]), u(T[3]), cT, UP);
      // chanfros (Alto; taco: só os 2 lados compridos — 6 triângulos por régua)
      if (!chanfro) continue;
      const lados = tipo === 'taco' ? [[2, 3, 3, 2], [0, 1, 1, 0]] : [[0, 1, 1, 0], [1, 2, 2, 1], [2, 3, 3, 2], [3, 0, 0, 3]];
      for (const [a, bq] of lados) { const nx = (T[a][0] + T[bq][0]) / 2 - (x0 + x1) / 2, nz = (T[a][1] + T[bq][1]) / 2 - (z0 + z1) / 2, [wx, wz] = Lw(nx, nz), ox = Lw(0, 0);
        const Ne = [wx - ox[0], 1, wz - ox[1]];
        if (dentro && ![0.25, 0.5, 0.75].every(f => dentro(O[a][0] + (O[bq][0] - O[a][0]) * f, O[a][1] + (O[bq][1] - O[a][1]) * f))) continue; // contorno côncavo entre as amostras da peça
        B.q(p(O[a]), p(O[bq]), p(T[bq]), p(T[a]), u(O[a]), u(O[bq]), u(T[bq]), u(T[a]), cC, Ne); }
    }
    fechaRun(Math.min(c1, s0 + (nI + 1) * ts + off));
    yield;
  }
}

// placa lisa com a junta desenhada (nível M; e o P que passou do teto)
function* pisoPlaca(B, clip, y0, tipo, cor, Lw, ret, dentro) {
  const reg = 'm_' + tipo, Es = ESCALA[reg], UP = [0, 1, 0], y = y0 + PISO_TOPO;
  const [c0, c1, d0, d1] = clip, s0 = ret[0], t0 = ret[2];
  for (let i = Math.floor((c0 - s0) / Es); s0 + i * Es < c1 - 1e-4; i++) for (let j = Math.floor((d0 - t0) / Es); t0 + j * Es < d1 - 1e-4; j++) {
    const a = Math.max(c0, s0 + i * Es), b = Math.min(c1, s0 + (i + 1) * Es), c = Math.max(d0, t0 + j * Es), d = Math.min(d1, t0 + (j + 1) * Es);
    if (b - a < 0.005 || d - c < 0.005) continue;
    if (dentro && !(dentro(a, c) && dentro(b, c) && dentro(b, d) && dentro(a, d))) continue;
    const ua = (a - s0) / Es - i, ub = (b - s0) / Es - i, va = (c - t0) / Es - j, vb = (d - t0) / Es - j, P3 = (s, t) => { const [x, z] = Lw(s, t); return [x, y, z]; };
    B.q(P3(a, c), P3(b, c), P3(b, d), P3(a, d), uvR(reg, ua, va), uvR(reg, ub, va), uvR(reg, ub, vb), uvR(reg, ua, vb), cor, UP);
    if (j % 8 === 7) yield;
  }
}

// ------------------------------------------------------------------ PAREDE: reboco com buracos até o tijolo, rachaduras, azulejo, rodapé
// buraco (polígono estrelado) no retângulo: anel do reboco em volta + paredes do buraco + fundo (tijolo ou emboço)
function anel(B, F, R, pa, uvf, corf) {
  const [rx0, rx1, ry0, ry1] = R, [cx, cy] = pa.c, V = pa.v, N = V.length, an = F.an;
  const ang = (x, y) => { let a = Math.atan2(y - cy, x - cx); if (a < 0) a += 6.283185307; return a; };
  const lista = V.map((v, k) => ({ a: ang(v[0], v[1]), k }));
  for (const [x, y] of [[rx0, ry0], [rx1, ry0], [rx1, ry1], [rx0, ry1]]) lista.push({ a: ang(x, y), k: -1 });
  lista.sort((p, q) => p.a - q.a);
  const va = V.map(v => ang(v[0], v[1]));
  const naBorda = (a) => { // ponto do polígono no ângulo a (entre os vértices vizinhos)
    let k = 0; for (let q = 0; q < N; q++) { const a0 = va[q], a1 = va[(q + 1) % N]; const dentro = a0 <= a1 ? a >= a0 && a <= a1 : a >= a0 || a <= a1; if (dentro) { k = q; break; } }
    const A = V[k], Bv = V[(k + 1) % N], dx = Math.cos(a), dy = Math.sin(a), ex = Bv[0] - A[0], ey = Bv[1] - A[1], den = dx * ey - dy * ex;
    if (Math.abs(den) < 1e-9) return A; const t = ((A[0] - cx) * ey - (A[1] - cy) * ex) / den; return [cx + dx * t, cy + dy * t]; };
  const noRet = (a) => { const dx = Math.cos(a), dy = Math.sin(a); let t = 1e9;
    if (dx > 1e-9) t = Math.min(t, (rx1 - cx) / dx); if (dx < -1e-9) t = Math.min(t, (rx0 - cx) / dx); if (dy > 1e-9) t = Math.min(t, (ry1 - cy) / dy); if (dy < -1e-9) t = Math.min(t, (ry0 - cy) / dy);
    return [cx + dx * t, cy + dy * t]; };
  const pts = lista.map(e => ({ i: e.k >= 0 ? V[e.k] : naBorda(e.a), o: noRet(e.a) }));
  for (let q = 0; q < pts.length; q++) { const A = pts[q], Bp = pts[(q + 1) % pts.length];
    const i0 = A.i, i1 = Bp.i, o1 = Bp.o, o0 = A.o;
    B.q(F.P(i0[0], i0[1], pa.d), F.P(i1[0], i1[1], pa.d), F.P(o1[0], o1[1], pa.d), F.P(o0[0], o0[1], pa.d), uvf(i0[0], i0[1]), uvf(i1[0], i1[1]), uvf(o1[0], o1[1]), uvf(o0[0], o0[1]),
      [corf(i0[0], i0[1]), corf(i1[0], i1[1]), corf(o1[0], o1[1]), corf(o0[0], o0[1])], an); }
  // paredes do buraco (do reboco até o fundo, borda lascada) e fundo
  const K = pa.k, fundo = pa.fundo, dF = pa.dFundo;
  for (let q = 0; q < N; q++) { const A = V[q], Bv = V[(q + 1) % N], a2 = K[q], b2 = K[(q + 1) % N];
    const mx = (A[0] + Bv[0]) / 2, my = (A[1] + Bv[1]) / 2, ix = cx - mx, iy = cy - my, l = Math.hypot(ix, iy) || 1;
    const Ne = [F.ax[0] * ix / l + an[0] * 0.6, iy / l, F.ax[2] * ix / l + an[2] * 0.6];
    B.q(F.P(A[0], A[1], pa.d), F.P(Bv[0], Bv[1], pa.d), F.P(b2[0], b2[1], dF), F.P(a2[0], a2[1], dF), uvR('emboco', 0.1, 0.1), uvR('emboco', 0.9, 0.1), uvR('emboco', 0.9, 0.5), uvR('emboco', 0.1, 0.5), COR_EMBOCO, Ne); }
  const Es = ESCALA[fundo], uF = (x, y) => uvR(fundo, frac((x - cx) / Es + 0.5 + pa.uo), frac((y - cy) / Es + 0.5 + pa.vo) * 0.999);
  const cC = [cx, cy], corF = fundo === 'tijolo' ? BRANCO : mul(COR_EMBOCO, 0.85);
  for (let q = 0; q < N; q++) { const a2 = K[q], b2 = K[(q + 1) % N];
    B.tri(F.P(cx, cy, dF), F.P(a2[0], a2[1], dF), F.P(b2[0], b2[1], dF), uF(cx, cy), uF(a2[0], a2[1]), uF(b2[0], b2[1]), corF, an); }
}
function estrela(rnd, cx, cy, R, N, d, fundo, dFundo) {
  const v = [], k = [], a0 = rnd() * 6.28;
  for (let q = 0; q < N; q++) { const a = a0 + (q + (rnd() - 0.5) * 0.5) * 6.283185307 / N, r = R * (0.62 + 0.38 * rnd()), rb = r * (0.72 + 0.16 * rnd());
    v.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]); k.push([cx + Math.cos(a) * rb, cy + Math.sin(a) * rb]); }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const [x, y] of v) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return { c: [cx, cy], v, k, d, fundo, dFundo, bb: [x0 - 0.004, x1 + 0.004, y0 - 0.004, y1 + 0.004], uo: rnd(), vo: rnd() };
}
// placa de reboco (retângulo da face) com os buracos que caem nela (cada buraco numa faixa própria de x)
function placa(B, F, R, buracos, d, uvf, corf) {
  const [x0, x1, y0, y1] = R, an = F.an, Q = (a, b, c, e) => B.q(F.P(a, c, d), F.P(b, c, d), F.P(b, e, d), F.P(a, e, d), uvf(a, c), uvf(b, c), uvf(b, e), uvf(a, e), [corf(a, c), corf(b, c), corf(b, e), corf(a, e)], an);
  let x = x0;
  for (const pa of buracos.slice().sort((p, q) => p.bb[0] - q.bb[0])) { const [bx0, bx1, by0, by1] = pa.bb;
    if (bx0 > x + 1e-4) Q(x, bx0, y0, y1);
    if (by0 > y0 + 1e-4) Q(bx0, bx1, y0, by0);
    if (by1 < y1 - 1e-4) Q(bx0, bx1, by1, y1);
    anel(B, F, [bx0, bx1, by0, by1], pa, uvf, corf); x = bx1; }
  if (x1 > x + 1e-4) Q(x, x1, y0, y1);
}
// rachadura: fita com lábios levantados (~1,5 mm) e sulco escuro no meio, afinando no fim
function rachadura(B, F, pts, w, base, corL) {
  const n = pts.length; if (n < 2) return;
  const an = F.an, L = [], l = [], m = [], r = [], Rr = [];
  for (let q = 0; q < n; q++) {
    const a = pts[Math.max(0, q - 1)], b = pts[Math.min(n - 1, q + 1)], dx = b[0] - a[0], dy = b[1] - a[1], ll = Math.hypot(dx, dy) || 1, px = -dy / ll, py = dx / ll;
    const k = w * (1 - 0.7 * q / (n - 1)), p = pts[q];
    L.push(F.P(p[0] + px * k * 2.2, p[1] + py * k * 2.2, base)); l.push(F.P(p[0] + px * k * 0.6, p[1] + py * k * 0.6, base + 0.0015));
    m.push(F.P(p[0], p[1], base + 0.0002)); r.push(F.P(p[0] - px * k * 0.6, p[1] - py * k * 0.6, base + 0.0015)); Rr.push(F.P(p[0] - px * k * 2.2, p[1] - py * k * 2.2, base));
  }
  const uL = uvR('reboco', 0.5, 0.5), uS = uvR('argamassa', 0.5, 0.5), cL = corL, cS = COR_SULCO;
  for (let q = 0; q < n - 1; q++) {
    B.q(L[q], L[q + 1], l[q + 1], l[q], uL, uL, uL, uL, cL, an); B.q(l[q], l[q + 1], m[q + 1], m[q], uS, uS, uS, uS, [cL, cL, cS, cS], an);
    B.q(m[q], m[q + 1], r[q + 1], r[q], uS, uS, uS, uS, [cS, cS, cL, cL], an); B.q(r[q], r[q + 1], Rr[q + 1], Rr[q], uL, uL, uL, uL, cL, an);
  }
}
// caminho da rachadura (zigue-zague) que não sai do retângulo nem entra em furo/buraco
function caminho(rnd, x, y, dx, dy, comp, R, evita) {
  if (x < R[0] || x > R[1] || y < R[2] || y > R[3]) return [];
  const pts = [[x, y]], st = 0.09 + 0.06 * rnd(); let a = Math.atan2(dy, dx), s = 0;
  while (s < comp) { a += (rnd() - 0.5) * 0.9; const nx = x + Math.cos(a) * st, ny = y + Math.sin(a) * st;
    if (nx < R[0] + 0.03 || nx > R[1] - 0.03 || ny < R[2] + 0.03 || ny > R[3] - 0.03) break;
    if (evita.some(e => [0.25, 0.5, 0.75, 1].some(k => { const qx = x + (nx - x) * k, qy = y + (ny - y) * k; return qx > e[0] && qx < e[1] && qy > e[2] && qy < e[3]; }))) break; // o trecho inteiro (não só a ponta) fora dos vãos
    pts.push([nx, ny]); x = nx; y = ny; s += st; a = a * 0.7 + Math.atan2(dy, dx) * 0.3; }
  return pts;
}

// uma face interna (pedaço [p0, p1] da face de uma parede, de um cômodo só)
function faceInterna(B, F, o, rnd) {
  const { p0, p1, yb, yt, furos, tc, E, cor, livre } = o, est = ESTADOS[E] || ESTADOS.velha, an = F.an;
  const molhado = tc === 'banheiro' || tc === 'cozinha' || tc === 'servico';
  const yw = tc === 'banheiro' ? yb + 1.6 : (tc === 'cozinha' || tc === 'servico') ? yb + 1.5 : null;
  const umid = E !== 'conservada' && rnd() < (E === 'saqueada' ? 0.8 : 0.5), yU = yb + 0.35 + 0.35 * rnd();
  const corPar = (a, y) => { let k = 1; if (umid && y < yU + 0.01) k = 0.72 + 0.28 * Math.min(1, Math.max(0, (y - yb) / (yU - yb))); return mul(cor, k); };
  const S = Math.max(p1 - p0, yt - yb, 1), uvP = (a, y) => uvR('reboco', (a - p0) / S, (y - yb) / S);
  // retângulos sólidos (face menos os furos) com cortes horizontais (azulejo, umidade)
  const xs = [p0, p1]; for (const h of furos) { if (h.a0 > p0 && h.a0 < p1) xs.push(h.a0); if (h.a1 > p0 && h.a1 < p1) xs.push(h.a1); }
  xs.sort((a, b) => a - b);
  const cortes = [yw, umid ? yU : null].filter(v => v !== null && v > yb && v < yt).sort((x, y) => x - y); // em ordem: fora de ordem o reboco cobria o azulejo (z-fighting)
  const rets = [];
  for (let q = 0; q < xs.length - 1; q++) { const xa = xs[q], xb = xs[q + 1]; if (xb - xa < 0.004) continue;
    let iv = [[yb, yt]];
    for (const h of furos) if (h.a0 <= xa + 1e-4 && h.a1 >= xb - 1e-4) { const nv = []; for (const [a, b] of iv) { if (h.y1 <= a || h.y0 >= b) { nv.push([a, b]); continue; } if (h.y0 > a) nv.push([a, h.y0]); if (h.y1 < b) nv.push([h.y1, b]); } iv = nv; }
    for (const [a, b] of iv) { let ys = [a, ...cortes.filter(c => c > a && c < b), b]; for (let k = 0; k < ys.length - 1; k++) if (ys[k + 1] - ys[k] > 0.004) rets.push([xa, xb, ys[k], ys[k + 1]]); }
  }
  const evita = furos.map(h => [h.a0 - 0.02, h.a1 + 0.02, h.y0 - 0.02, h.y1 + 0.02]);
  const todosBur = [];
  for (const R of rets) {
    const azul = yw !== null && R[3] <= yw + 1e-4;
    if (azul) { azulejo(B, F, R, p0, yb, rnd, E); continue; }
    // buracos neste retângulo: faixas de x separadas
    const bur = [], w = R[1] - R[0], h = R[3] - R[2];
    if (w > 0.45 && h > 0.45) {
      let nB = 0; const lam = est.buraco * w * h / 6; let rr = rnd(); while (rr < lam && nB < 3) { nB++; rr += rnd() * 1.2; }
      if (rnd() < est.bala && w > 0.6) nB = Math.max(nB, 2 + Math.floor(rnd() * 3));
      const slot = w / Math.max(1, nB);
      for (let k = 0; k < nB; k++) {
        const bala = est.bala > 0 && rnd() < est.bala * 1.5;
        const Rm = bala ? 0.012 + 0.01 * rnd() : Math.min(slot / 2 - 0.03, h / 2 - 0.05, 0.08 + 0.22 * rnd()); if (Rm < 0.01) continue;
        const cx = R[0] + slot * k + slot / 2 + (rnd() - 0.5) * Math.max(0, slot - 2 * Rm - 0.08), cy = R[2] + Rm + 0.04 + rnd() * Math.max(0, h - 2 * Rm - 0.08);
        const tijolo = !bala && rnd() < 0.65;
        const pa = estrela(rnd, cx, cy, Rm, bala ? 6 : 9 + Math.floor(rnd() * 4), REV, tijolo ? 'tijolo' : 'emboco', tijolo ? TIJ : bala ? TIJ : REV * 0.45);
        if (pa.bb[0] < R[0] + 0.01 || pa.bb[1] > R[1] - 0.01 || pa.bb[2] < R[2] + 0.01 || pa.bb[3] > R[3] - 0.01) continue;
        if (bur.some(q => pa.bb[0] < q.bb[1] + 0.01 && q.bb[0] < pa.bb[1] + 0.01)) continue;
        bur.push(pa);
      }
    }
    placa(B, F, R, bur, REV, uvP, corPar);
    for (const pa of bur) { todosBur.push(pa); evita.push(pa.bb); }
  }
  // rachaduras: dos cantos dos furos (diagonal de recalque) e soltas nas placas grandes
  const RF = [p0, p1, yb + 0.08, yt];
  for (const hh of furos) { if (hh.y1 - hh.y0 < 0.3) continue;
    for (const [cx, cy, dx, dy] of [[hh.a0, hh.y1, -1, 1], [hh.a1, hh.y1, 1, 1], [hh.a0, hh.y0, -1, -1], [hh.a1, hh.y0, 1, -1]]) {
      if (cy <= yb + 0.05 || rnd() > est.rach * 0.25) continue;
      const pts = caminho(rnd, cx + dx * 0.03, cy + dy * 0.03, dx, dy * 1.4, 0.25 + 0.6 * rnd(), RF, evita.map(e => e === evita[furos.indexOf(hh)] ? [hh.a0 - 0.005, hh.a1 + 0.005, hh.y0 - 0.005, hh.y1 + 0.005] : e)); // nunca entra no vão (nem no dela)
      rachadura(B, F, pts, 0.0016 + 0.001 * rnd(), REV, corPar(cx, cy)); } }
  let nr = 0; const lamR = est.rach * (p1 - p0) * (yt - yb) / 10; let rr = rnd(); while (rr < lamR && nr < 3) { nr++; rr += rnd(); }
  for (let k = 0; k < nr; k++) { const x = p0 + 0.1 + rnd() * Math.max(0.01, p1 - p0 - 0.2), topo = rnd() < 0.5, y = topo ? yt - 0.05 : yb + 0.3 + rnd() * (yt - yb - 0.6);
    if (yw !== null && y < yw + 0.05) continue; if (evita.some(e => x > e[0] && x < e[1] && y > e[2] && y < e[3])) continue;
    const pts = caminho(rnd, x, y, topo ? (rnd() - 0.5) * 0.6 : 1, topo ? -1 : (rnd() - 0.5) * 0.4, 0.3 + 0.8 * rnd(), RF, evita);
    rachadura(B, F, pts, 0.0014 + 0.001 * rnd(), REV, corPar(x, y)); }
  // requadro dos furos (lado do reboco virado para o vão) e pontas livres
  const lado = (a, y0, y1, s) => { const N = [F.ax[0] * s, 0, F.ax[2] * s]; B.q(F.P(a, y0, 0), F.P(a, y0, REV), F.P(a, y1, REV), F.P(a, y1, 0), uvP(a, y0), uvP(a + 0.01, y0), uvP(a + 0.01, y1), uvP(a, y1), corPar(a, y0), N); };
  const horiz = (a0, a1, y, s) => { const N = [0, s, 0]; B.q(F.P(a0, y, 0), F.P(a1, y, 0), F.P(a1, y, REV), F.P(a0, y, REV), uvP(a0, y), uvP(a1, y), uvP(a1, y + 0.01), uvP(a0, y + 0.01), corPar(a0, y), N); };
  for (const h of furos) { const a0 = Math.max(p0, h.a0), a1 = Math.min(p1, h.a1), y0 = Math.max(yb, h.y0), y1 = Math.min(yt, h.y1); if (a1 - a0 < 0.01 || y1 - y0 < 0.01) continue;
    if (h.a0 > p0 + 1e-3) lado(h.a0, y0, y1, 1); if (h.a1 < p1 - 1e-3) lado(h.a1, y0, y1, -1);
    if (h.y1 < yt - 1e-3) horiz(a0, a1, h.y1, -1); if (h.y0 > yb + 1e-3) horiz(a0, a1, h.y0, 1); }
  if (livre & 1) lado(p0, yb, yt, -1); if (livre & 2) lado(p1, yb, yt, 1);
  // rodapé (não no banheiro azulejado até o chão; nem embaixo de porta)
  if (tc !== 'banheiro') {
    const hR = 0.07, dR = REV + 0.009, madeira = !molhado && rnd() < 0.6, corR = madeira ? lin(0x9a7454) : mul(cor, 0.93), reg = madeira ? 'madeira' : 'reboco';
    let iv = [[p0, p1]]; for (const h of furos) if (h.y0 <= yb + 0.05) { const nv = []; for (const [a, b] of iv) { if (h.a1 <= a || h.a0 >= b) { nv.push([a, b]); continue; } if (h.a0 > a) nv.push([a, h.a0]); if (h.a1 < b) nv.push([h.a1, b]); } iv = nv; }
    for (const [a, b] of iv) { if (b - a < 0.05) continue; const u = (x, y) => uvR(reg, (x - p0) * 0.5, y * 4);
      B.q(F.P(a, yb, dR), F.P(b, yb, dR), F.P(b, yb + hR - 0.005, dR), F.P(a, yb + hR - 0.005, dR), u(a, 0), u(b, 0), u(b, 0.2), u(a, 0.2), mul(corR, 0.95), an);
      B.q(F.P(a, yb + hR - 0.005, dR), F.P(b, yb + hR - 0.005, dR), F.P(b, yb + hR, dR - 0.005), F.P(a, yb + hR, dR - 0.005), u(a, 0.2), u(b, 0.2), u(b, 0.22), u(a, 0.22), corR, [an[0], 1, an[2]]);
      B.q(F.P(a, yb + hR, REV), F.P(b, yb + hR, REV), F.P(b, yb + hR, dR - 0.005), F.P(a, yb + hR, dR - 0.005), u(a, 0.22), u(b, 0.22), u(b, 0.23), u(a, 0.23), corR, [0, 1, 0]);
      for (const [x, s] of [[a, -1], [b, 1]]) B.q(F.P(x, yb, REV), F.P(x, yb, dR), F.P(x, yb + hR - 0.005, dR), F.P(x, yb + hR, REV), u(x, 0), u(x, 0), u(x, 0.2), u(x, 0.2), corR, [F.ax[0] * s, 0, F.ax[2] * s]); }
  }
  // tomada ou interruptor (caixinha de 1,2 cm)
  if (p1 - p0 > 0.6 && rnd() < 0.45) { const x = p0 + 0.2 + rnd() * (p1 - p0 - 0.4), inter = rnd() < 0.4, y = yb + (inter ? 1.1 : 0.3);
    if (!evita.some(e => x > e[0] - 0.08 && x < e[1] + 0.08 && y > e[2] - 0.1 && y < e[3] + 0.1) && !(yw !== null && y < yw && molhado && !inter)) {
      const hw = 0.04, hh = 0.06, d0 = REV, d1 = REV + 0.012, c = lin(0xf2f0ea), u = uvR('reboco', 0.5, 0.5);
      B.q(F.P(x - hw, y - hh, d1), F.P(x + hw, y - hh, d1), F.P(x + hw, y + hh, d1), F.P(x - hw, y + hh, d1), u, u, u, u, c, an);
      for (const [a0, a1, b0, b1, N] of [[x - hw, x + hw, y + hh, y + hh, [0, 1, 0]], [x - hw, x + hw, y - hh, y - hh, [0, -1, 0]]]) B.q(F.P(a0, b0, d0), F.P(a1, b0, d0), F.P(a1, b1, d1), F.P(a0, b1, d1), u, u, u, u, mul(c, 0.9), N);
      for (const [xx, s] of [[x - hw, -1], [x + hw, 1]]) B.q(F.P(xx, y - hh, d0), F.P(xx, y - hh, d1), F.P(xx, y + hh, d1), F.P(xx, y + hh, d0), u, u, u, u, mul(c, 0.9), [F.ax[0] * s, 0, F.ax[2] * s]);
      const fu = (dx, dy) => F.P(x + dx, y + dy, d1 + 0.0008), cF = lin(0x303030); // furos da tomada / tecla do interruptor
      if (inter) B.q(fu(-0.012, -0.022), fu(0.012, -0.022), fu(0.012, 0.022), fu(-0.012, 0.022), u, u, u, u, mul(c, 0.8), an);
      else for (const dy of [-0.018, 0.018]) B.q(fu(-0.004, dy - 0.004), fu(0.004, dy - 0.004), fu(0.004, dy + 0.004), fu(-0.004, dy + 0.004), u, u, u, u, cF, an);
    } }
  return todosBur.length;
}
// meia parede de azulejo: argamassa ao fundo, peça por peça (algumas faltando)
function azulejo(B, F, R, p0, yb, rnd, E) {
  const [x0, x1, y0, y1] = R, an = F.an, T = 0.2, g = 0.0015, dG = REV - 0.0035, est = ESTADOS[E] || ESTADOS.velha;
  const uG = uvR('argamassa', 0.5, 0.5);
  B.q(F.P(x0, y0, dG), F.P(x1, y0, dG), F.P(x1, y1, dG), F.P(x0, y1, dG), uG, uG, uG, uG, COR_REJ, an);
  const cor = [lin(0xffffff), lin(0xdfe9ee), lin(0xf2ead8), lin(0xd8e6d8)][Math.floor(rnd() * 4)];
  for (let i = Math.floor((x0 - p0) / T); p0 + i * T < x1 - 1e-4; i++) for (let j = Math.floor((y0 - yb) / T); yb + j * T < y1 - 1e-4; j++) {
    const a = Math.max(x0, p0 + i * T) + g, b = Math.min(x1, p0 + (i + 1) * T) - g, c = Math.max(y0, yb + j * T) + g, d = Math.min(y1, yb + (j + 1) * T) - g;
    if (b - a < 0.01 || d - c < 0.01) continue;
    const r = rnd(); if (r < est.falta * 1.5) continue;
    const k = 0.95 + 0.1 * rnd(), uo = rnd() * 0.6, vo = rnd() * 0.6, U = (x, y) => uvR('azulejo', uo + (x - a) / 0.6, vo + (y - c) / 0.6);
    B.q(F.P(a, c, REV), F.P(b, c, REV), F.P(b, d, REV), F.P(a, d, REV), U(a, c), U(b, c), U(b, d), U(a, d), mul(cor, k), an);
  }
}

// ------------------------------------------------------------------ FACHADA (casas perto): cratera de reboco caído e rachaduras
function cratera(B, F, rnd, cx, cy, R, N, cor) {
  const an = F.an, a0 = rnd() * 6.28, O = [], T = [], I = [], K = [];
  for (let q = 0; q < N; q++) { const a = a0 + (q + (rnd() - 0.5) * 0.4) * 6.283185307 / N, r = R * (0.7 + 0.3 * rnd()), c = Math.cos(a), s = Math.sin(a);
    O.push([cx + c * r * 1.32, cy + s * r * 1.32]); T.push([cx + c * r * 1.12, cy + s * r * 1.12]); I.push([cx + c * r, cy + s * r]); K.push([cx + c * r * 0.86, cy + s * r * 0.86]); }
  const dO = 0.0005, dT = 0.008, uR = (x, y) => uvR('reboco', 0.5 + (x - cx) * 0.3, 0.5 + (y - cy) * 0.3), Es = ESCALA.tijolo, uo = rnd(), vo = rnd();
  const uT = (x, y) => uvR('tijolo', frac((x - cx) / Es + uo), frac((y - cy) / Es + vo) * 0.999), cL = mul(cor, 0.97);
  for (let q = 0; q < N; q++) { const n = (q + 1) % N;
    B.q(F.P(O[q][0], O[q][1], dO), F.P(O[n][0], O[n][1], dO), F.P(T[n][0], T[n][1], dT), F.P(T[q][0], T[q][1], dT), uR(...O[q]), uR(...O[n]), uR(...T[n]), uR(...T[q]), cL, an);
    B.q(F.P(T[q][0], T[q][1], dT), F.P(T[n][0], T[n][1], dT), F.P(I[n][0], I[n][1], dT), F.P(I[q][0], I[q][1], dT), uR(...T[q]), uR(...T[n]), uR(...I[n]), uR(...I[q]), cL, an);
    const mx = (I[q][0] + I[n][0]) / 2 - cx, my = (I[q][1] + I[n][1]) / 2 - cy, l = Math.hypot(mx, my) || 1;
    B.q(F.P(I[q][0], I[q][1], dT), F.P(I[n][0], I[n][1], dT), F.P(K[n][0], K[n][1], TIJ), F.P(K[q][0], K[q][1], TIJ), uvR('emboco', 0.2, 0.2), uvR('emboco', 0.8, 0.2), uvR('emboco', 0.8, 0.4), uvR('emboco', 0.2, 0.4), COR_EMBOCO,
      [-F.ax[0] * mx / l + an[0] * 0.6, -my / l, -F.ax[2] * mx / l + an[2] * 0.6]);
    B.tri(F.P(cx, cy, TIJ), F.P(K[q][0], K[q][1], TIJ), F.P(K[n][0], K[n][1], TIJ), uT(cx, cy), uT(...K[q]), uT(...K[n]), BRANCO, an); }
  return [cx - R * 1.4, cx + R * 1.4, cy - R * 1.4, cy + R * 1.4];
}
function fachada(B, pw, E, rnd, h) {
  const est = ESTADOS[E] || ESTADOS.velha, { X, Z } = yawEixos(pw.ry), an = [-Z[0], 0, -Z[2]];
  const F = face([pw.x - Z[0] * pw.sz / 2, 0, pw.z - Z[2] * pw.sz / 2], X, an);
  const hx = pw.sx / 2, yb = pw.y - pw.sy / 2, yt = pw.y + pw.sy / 2, fu = FUROS[pw.t];
  const furo = fu ? [fu[0] * pw.sx - 0.06, fu[1] * pw.sx + 0.06, pw.y + fu[2] * pw.sy - 0.16, pw.y + fu[3] * pw.sy + 0.06] : null;
  const evita = furo ? [furo] : [], R = [-hx + 0.32, hx - 0.32, yb + 0.3, yt - 0.25];
  let nc = 0; const lam = est.buraco * 0.45; let r = rnd(); while (r < lam && nc < 2) { nc++; r += rnd(); }
  for (let k = 0; k < nc; k++) { const Rm = 0.1 + 0.22 * rnd(), cx = R[0] + Rm * 1.4 + rnd() * Math.max(0, R[1] - R[0] - 2.8 * Rm), cy = R[2] + Rm * 1.4 + rnd() * Math.max(0, R[3] - R[2] - 2.8 * Rm);
    const bb = [cx - Rm * 1.4, cx + Rm * 1.4, cy - Rm * 1.4, cy + Rm * 1.4];
    if (bb[0] < R[0] - 0.2 || bb[1] > R[1] + 0.2 || evita.some(e => bb[0] < e[1] && e[0] < bb[1] && bb[2] < e[3] && e[2] < bb[3])) continue;
    evita.push(cratera(B, F, rnd, cx, cy, Rm, 10 + Math.floor(rnd() * 3), pw.cor)); }
  if (est.bala && rnd() < est.bala) { const cx0 = R[0] + rnd() * (R[1] - R[0]), cy0 = yb + 0.8 + rnd() * 0.8;
    for (let k = 0; k < 4 + Math.floor(rnd() * 5); k++) { const cx = cx0 + (rnd() - 0.5) * 0.7, cy = cy0 + (rnd() - 0.5) * 0.5, Rm = 0.012 + 0.008 * rnd(), bb = [cx - Rm * 1.4, cx + Rm * 1.4, cy - Rm * 1.4, cy + Rm * 1.4];
      if (cx < -hx + 0.3 || cx > hx - 0.3 || evita.some(e => bb[0] < e[1] && e[0] < bb[1] && bb[2] < e[3] && e[2] < bb[3])) continue; evita.push(cratera(B, F, rnd, cx, cy, Rm, 6, pw.cor)); } }
  if (fu && pw.sy > 1) for (const [cx, cy, dx, dy] of [[fu[0] * pw.sx, pw.y + fu[3] * pw.sy, -1, 1], [fu[1] * pw.sx, pw.y + fu[3] * pw.sy, 1, 1], [fu[0] * pw.sx, pw.y + fu[2] * pw.sy, -1, -1], [fu[1] * pw.sx, pw.y + fu[2] * pw.sy, 1, -1]]) {
    if (cy <= yb + 0.1 || rnd() > est.rach * 0.22) continue;
    const pts = caminho(rnd, cx + dx * 0.07, cy + dy * (dy < 0 ? 0.08 : 0.07), dx, dy * 1.3, 0.3 + 0.7 * rnd(), [-hx + 0.05, hx - 0.05, yb + 0.05, yt - 0.05], [[fu[0] * pw.sx - 0.01, fu[1] * pw.sx + 0.01, pw.y + fu[2] * pw.sy - 0.01, pw.y + fu[3] * pw.sy + 0.01], ...evita.slice(1)]);
    rachadura(B, F, pts, 0.002 + 0.001 * rnd(), 0.0004, mul(pw.cor, 0.97)); }
}
// quina externa chanfrada (perfil de reboco 8 mm sobre as duas faces, chanfro de 45°) com lascas mostrando o tijolo
function quina(B, a, U, V, y0, y1, cor, rnd, wMax = 0.07) {
  const w = Math.min(0.07, wMax), d = 0.008, c = 0.022, Pt = (al, be, y) => [a[0] + U[0] * al + V[0] * be, y, a[1] + U[1] * al + V[1] * be];
  const perfil = [[w, 0], [w, -d], [c, -d], [-d, c], [-d, w], [0, w]];
  const uR = (k, y) => uvR('reboco', 0.3 + k * 0.05, (y % 3.2) / 3.2), uT = (k, y) => uvR('tijolo', k, frac(y / ESCALA.tijolo) * 0.999), cQ = mul(cor, 0.98);
  // trechos de altura: lascas mais frequentes até 1 m (batidas)
  const tr = []; let y = y0;
  while (y < y1 - 0.01) { const baixo = y < y0 + 1.0, lasca = rnd() < (baixo ? 0.3 : 0.1), hh = lasca ? 0.05 + 0.18 * rnd() : 0.25 + 0.9 * rnd(); const y2 = Math.min(y1, y + hh); tr.push([y, y2, lasca]); y = y2; }
  const tampa = (yy, s) => { const N = [0, s, 0]; for (let k = 1; k < 5; k++) B.tri(Pt(...perfil[0], yy), Pt(...perfil[k], yy), Pt(...perfil[k + 1], yy), uR(0, 0), uR(0, 0), uR(0, 0), cQ, N); };
  for (const [ya, yb, lasca] of tr) {
    if (lasca) { // tijolo à mostra nas duas faces, 1,5 mm sobre a parede
      B.q(Pt(0, -TIJ, ya), Pt(w, -TIJ, ya), Pt(w, -TIJ, yb), Pt(0, -TIJ, yb), uT(0, ya), uT(0.08, ya), uT(0.08, yb), uT(0, yb), BRANCO, [-V[0], 0, -V[1]]);
      B.q(Pt(-TIJ, 0, ya), Pt(-TIJ, w, ya), Pt(-TIJ, w, yb), Pt(-TIJ, 0, yb), uT(0.5, ya), uT(0.58, ya), uT(0.58, yb), uT(0.5, yb), BRANCO, [-U[0], 0, -U[1]]);
      continue; }
    for (let k = 0; k < 5; k++) { const p = perfil[k], q = perfil[k + 1], mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2;
      const ex = q[0] - p[0], ey = q[1] - p[1], nx = ey, ny = -ex; // normal para fora do perfil (lado sem a parede)
      const s = nx * (mx - 0.5 * w) + ny * (my - 0.5 * w) > 0 ? 1 : -1, N = [(U[0] * nx + V[0] * ny) * s, 0, (U[1] * nx + V[1] * ny) * s];
      B.q(Pt(p[0], p[1], ya), Pt(q[0], q[1], ya), Pt(q[0], q[1], yb), Pt(p[0], p[1], yb), uR(k, ya), uR(k + 1, ya), uR(k + 1, yb), uR(k, yb), cQ, N); }
    if (ya > y0 + 1e-3) tampa(ya, -1); if (yb < y1 - 1e-3) tampa(yb, 1);
  }
}

// ------------------------------------------------------------------ gerador (em passos: 1 cômodo / 1 face por passo)
// opc: { nivel: 'P'|'M', q: 0..2, andar: andar do jogador (P), estado }
// devolve { grupos: [{chave, pos, nor, uv, cor, n}], tri, cortado, chaves (ids das peças que seguram) }
export function gerarDetalhe(E, P, opc) { const it = gerarDetalheGen(E, P, opc); let r; do r = it.next(); while (!r.done); return r.value; }
export function* gerarDetalheGen(E, P, opc = {}) {
  const nivel = opc.nivel || 'P', Q = opc.q || 0, est = opc.estado || estadoDe(E.id), ax = E.eixo, h = E.h;
  const Lw = (s, t) => [s * ax.ux + t * ax.vx, s * ax.uz + t * ax.vz], Ll = (x, z) => [x * ax.ux + z * ax.uz, x * ax.vx + z * ax.vz];
  const grupos = new Map(), G = (k) => grupos.get(k) || grupos.set(k, new Buf()).get(k);
  let tri = 0, cortado = 0; const teto = nivel === 'P' ? TETO_P[Q] : 1e9, conta = () => { tri = 0; for (const b of grupos.values()) tri += b.nTri; return tri; };
  const yPiso = (f) => f * h + 0.1;
  const dentroPoly = (s, t) => { const [x, z] = Lw(s, t), p = E.poly; let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const A = p[i], B2 = p[j]; if ((A[1] > z) !== (B2[1] > z) && x < (B2[0] - A[0]) * (z - A[1]) / (B2[1] - A[1]) + A[0]) c = !c; } return c; };
  const lajesF = (f) => E.lajes.filter(l => l.f === f).map(l => { const [s, t] = Ll(l.x, l.z); return { id: l.id, r: [s - l.sx / 2, s + l.sx / 2, t - l.sz / 2, t + l.sz / 2] }; });
  const escadaLajes = new Set((P.escadas || []).map(e => e.laje));
  const andarJ = Math.max(0, Math.min(P.andares.length - 1, opc.andar || 0));
  const ordem = P.andares.map((_, k) => k).sort((a, b) => Math.abs(a - andarJ) - Math.abs(b - andarJ));
  // ---------- pisos
  const pisoAndar = (a, cheio) => {
    const out = [];
    for (const c of a.comodos) { if (!ACESSIVEL(c.tipo)) continue;
      const hh = hashId(E.id ^ DET_SEED, 100 + a.f * 64 + c.id), tipo = tipoPiso(c.tipo, est, hh), cor = tintaPiso(tipo, hh >>> 4);
      const clips = a.f === 0 ? [{ k: 'p', r: c.ret }] : lajesF(a.f).filter(l => !escadaLajes.has(l.id)).map(l => ({ k: 'l:' + l.id, r: [Math.max(c.ret[0], l.r[0]), Math.min(c.ret[1], l.r[1]), Math.max(c.ret[2], l.r[2]), Math.min(c.ret[3], l.r[3])] })).filter(q => q.r[1] - q.r[0] > 0.02 && q.r[3] - q.r[2] > 0.02);
      out.push({ c, tipo, cor, clips, hh });
    }
    return out;
  };
  for (const f of ordem) { const a = P.andares[f]; if (!a.alcancavel && nivel === 'P' && f !== andarJ) continue;
    for (const { c, tipo, cor, clips, hh } of pisoAndar(a)) {
      // estimativa antes de gerar (peça ≈ 10 triângulos): cômodo que passa do teto vira placa; placa que passa do teto M fica de fora
      const area = clips.reduce((m, q) => m + (q.r[1] - q.r[0]) * (q.r[3] - q.r[2]), 0), [ts, tt] = TAM_PECA[tipo], Es = ESCALA['m_' + tipo];
      const cheio = nivel === 'P' && f === andarJ && conta() + area / (ts * tt) * (Q >= 2 ? 10 : 2.2) < teto;
      if (nivel === 'P' && f === andarJ && !cheio) cortado++;
      if (!cheio && conta() + (area / (Es * Es) + 4 * clips.length) * 2 > (nivel === 'P' ? teto : TETO_M[Q])) { cortado++; continue; }
      const rnd = rng(hashId(E.id ^ DET_SEED, 5000 + f * 64 + c.id));
      for (const cl of clips) { if (cheio) yield* pisoPecas(G(cl.k), c.ret, cl.r, yPiso(f), tipo, cor, est, rnd, Lw, dentroPoly, Q >= 2); else yield* pisoPlaca(G(cl.k), cl.r, yPiso(f), tipo, cor, Lw, c.ret, dentroPoly); }
      yield;
    }
  }
  if (nivel !== 'P') return fim();
  // ---------- paredes do andar do jogador (externas, interna antiga, divisórias): faces por cômodo
  const a = P.andares[andarJ];
  if (a && a.alcancavel && E.rect) {
    const comodoEm = (x, z) => { const [s, t] = Ll(x, z); let best = null, bd = 0.25; for (const c of a.comodos) { const r = c.ret, d = Math.max(r[0] - s, 0, s - r[1], r[2] - t, 0, t - r[3]); if (d < bd) { bd = d; best = c; } } return best; };
    const pintura = (c) => { const hh = hashId(E.id ^ DET_SEED, 9000 + andarJ * 64 + (c ? c.id : 63)); let p = PINTURAS[hh % PINTURAS.length]; if (est === 'saqueada') p = mul(p, 0.86); else if (est === 'velha') p = mul(p, 0.94); return p; };
    const yb = yPiso(andarJ), ytMax = andarJ + 1 < E.F ? (andarJ + 1) * h - 0.1 : E.F * h;
    // uma face (peça ou trecho) dividida pelos cômodos que ela toca
    const fazFace = function* (chave, F, a0, a1, y0, y1, furos, livre, kSem) { // 1 pedaço (cômodo) por passo
      if (conta() >= teto) { cortado++; return; }
      const pedacos = []; let cur = null;
      for (let x = a0; x < a1 - 1e-4; x += 0.25) { const xm = Math.min(a1, x + 0.125), p = F.P(xm, 0, 0.3), c = comodoEm(p[0], p[2]); const k = c ? c.id : -1;
        if (!cur || cur.k !== k) { if (cur) cur.b = x; cur = { k, c, a: x, b: a1 }; pedacos.push(cur); } }
      if (cur) cur.b = a1;
      for (let i = 0; i < pedacos.length; i++) { const pd = pedacos[i], tc = pd.c ? pd.c.tipo : 'sala'; if (!ACESSIVEL(tc)) continue;
        const rnd = rng(hashId(E.id ^ DET_SEED, kSem * 16 + i));
        faceInterna(G(chave), F, { p0: pd.a, p1: pd.b, yb: Math.max(yb, y0), yt: Math.min(ytMax, y1), furos, tc, E: est, cor: pintura(pd.c), livre: (i === 0 ? livre & 1 : 0) | (i === pedacos.length - 1 ? livre & 2 : 0) }, rnd); yield; }
    };
    const furosDe = (t, sx, sy, yc) => { const fu = FUROS[t]; return fu ? [{ a0: fu[0] * sx, a1: fu[1] * sx, y0: yc + fu[2] * sy, y1: yc + fu[3] * sy }] : []; };
    // externas: face de dentro (z local +), cortada nas quinas (a parede perpendicular ocupa WT a partir do vértice)
    const nE = E.edges.length;
    // vão da peça vizinha (na outra parede da quina) que começa dentro da espessura desta parede: o reboco para antes dele
    const folgaQuina = (ed, i) => { const id = ed.ids[i * E.FL + andarJ], pw = id >= 0 && E.paredes.find(q => q.id === id), fu = pw && FUROS[pw.t]; if (!fu) return 0;
      const d = i === 0 ? pw.sx * (0.5 + fu[0]) - WT / 2 : pw.sx * (0.5 - fu[1]) - WT / 2; return d < WT + REV + 0.02 ? REV + 0.04 : 0; };
    for (let ei = 0; ei < nE; ei++) { const e = E.edges[ei]; for (let i = 0; i < e.ns; i++) {
      const id = e.ids[i * E.FL + andarJ]; if (id < 0) continue; const pw = E.paredes.find(q => q.id === id); if (!pw) continue;
      const { X, Z } = yawEixos(pw.ry), F = face([pw.x + Z[0] * pw.sz / 2, 0, pw.z + Z[2] * pw.sz / 2], X, Z);
      let a0 = -pw.sx / 2, a1 = pw.sx / 2;
      if (i === 0) { const pr = E.edges[(ei + nE - 1) % nE]; a0 += WT * 1.5 + folgaQuina(pr, pr.ns - 1); }
      if (i === e.ns - 1) { const nx = E.edges[(ei + 1) % nE]; a1 -= WT * 1.5 + folgaQuina(nx, 0); }
      if (a1 - a0 < 0.05) continue;
      yield* fazFace('c:' + id, F, a0, a1, pw.y - pw.sy / 2, pw.y + pw.sy / 2, furosDe(pw.t, pw.sx, pw.sy, pw.y), 0, 100 + id % 100000 * 4);
    } }
    // parede interna antiga: as duas faces; ponta livre ao lado do vão aberto
    if (E.inner) { const { ns, ids } = E.inner;
      for (let i = 0; i < ns; i++) { const id = ids[i * E.F + andarJ]; if (id < 0) continue; const pw = E.paredes.find(q => q.id === id); if (!pw) continue;
        const { X, Z } = yawEixos(pw.ry), livre = (i > 0 && ids[(i - 1) * E.F + andarJ] < 0 ? 1 : 0) | (i < ns - 1 && ids[(i + 1) * E.F + andarJ] < 0 ? 2 : 0);
        for (const sgn of [1, -1]) { const F = face([pw.x + Z[0] * pw.sz / 2 * sgn, 0, pw.z + Z[2] * pw.sz / 2 * sgn], X, [Z[0] * sgn, 0, Z[2] * sgn]);
          yield* fazFace('c:' + id, F, -pw.sx / 2, pw.sx / 2, pw.y - pw.sy / 2, pw.y + pw.sy / 2, furosDe(pw.t, pw.sx, pw.sy, pw.y), livre, 200 + (id % 100000) * 4 + (sgn > 0 ? 0 : 1)); }
      } }
    // divisórias novas (trechos lisos e com porta), as duas faces
    for (const w of a.divisorias) { const segs = w.segs || [];
      for (let k = 0; k < segs.length; k++) { const sg = segs[k];
        if (sg.fora) continue; const a0 = sg.c0 ?? sg.a0, a1 = sg.c1 ?? sg.a1; // trecho recortado no contorno (index.js _recortarDiv)
        const m = (a0 + a1) / 2, L = a1 - a0, Hh = w.y1 - w.y0, [x, z] = Lw(w.o === 'T' ? m : w.c, w.o === 'T' ? w.c : m), ry = Math.atan2(-ax.uz, ax.ux) + (w.o === 'T' ? 0 : Math.PI / 2), yc = (w.y0 + w.y1) / 2;
        const { X, Z } = yawEixos(ry), livre = ((k === 0 ? w.a0 : segs[k - 1].a1) < sg.a0 - 0.02 || (k > 0 && segs[k - 1].a1 < sg.a0 - 0.02) ? 1 : 0) | ((k < segs.length - 1 && segs[k + 1].a0 > sg.a1 + 0.02) ? 2 : 0);
        const fu = sg.t === 'porta' ? [{ a0: FUROS.door[0] * L, a1: FUROS.door[1] * L, y0: yc + FUROS.door[2] * Hh, y1: yc + FUROS.door[3] * Hh }] : [];
        for (const sgn of [1, -1]) { const F = face([x + Z[0] * ESP / 2 * sgn, 0, z + Z[2] * ESP / 2 * sgn], X, [Z[0] * sgn, 0, Z[2] * sgn]);
          yield* fazFace('d:' + w.id + ':' + sg.k, F, -L / 2, L / 2, w.y0, w.y1, fu, livre, 300000 + w.id * 64 + k * 2 + (sgn > 0 ? 0 : 1)); }
      } }
  }
  // ---------- por fora: fachada (todas as peças externas) e quinas
  let nfa = 0;
  for (const pw of E.paredes) { if (pw.inner || conta() >= teto) continue; fachada(G('c:' + pw.id), pw, est, rng(hashId(E.id ^ DET_SEED, 400000 + pw.id % 1000000)), h); if (++nfa % 2 === 0) yield; }
  yield;
  const n = E.edges.length;
  for (let e = 0; e < n && conta() < teto; e++) { const ed = E.edges[e], pr = E.edges[(e + n - 1) % n], U = [ed.ux, ed.uz], V = [-pr.ux, -pr.uz];
    if (Math.abs(U[0] * V[0] + U[1] * V[1]) > 0.15 || (V[0] * -U[1] + V[1] * U[0]) < 0.9) continue; // só quina convexa em esquadro
    const rnd = rng(hashId(E.id ^ DET_SEED, 600000 + e));
    for (let f = 0; f < E.F; f++) { const id = ed.ids[0 * E.FL + f], id2 = pr.ids[(pr.ns - 1) * E.FL + f]; if (id < 0 || id2 < 0) continue;
      const pw = E.paredes.find(q => q.id === id), pw2 = E.paredes.find(q => q.id === id2); if (!pw || !pw2) continue;
      // o perfil não pode cobrir o vão de janela/vitrine perto da quina: distância do vértice até a borda do furo nas 2 peças
      const fa = FUROS[pw.t], fb = FUROS[pw2.t], da = fa ? pw.sx * (0.5 + fa[0]) - WT / 2 : 9, db = fb ? pw2.sx * (0.5 - fb[1]) - WT / 2 : 9, wq = Math.min(da, db) - 0.012;
      if (wq < 0.03) continue;
      quina(G('c:' + id), ed.a, U, V, f * h, (f + 1) * h, pw.cor, rnd, wq); }
    yield;
  }
  return fim();

  function fim() {
    const out = []; let t = 0; const chaves = new Set();
    for (const [k, b] of grupos) { if (!b.p.length) continue; const g = b.fim(); g.chave = k; out.push(g); t += g.n / 3; chaves.add(k); }
    return { id: E.id, nivel, andar: andarJ, estado: est, grupos: out, tri: t, cortado, teto };
  }
}
