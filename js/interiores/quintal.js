// Etapa 5 — QUINTAIS (PLANO §9, equipe E4): lote estimado, chão (grama, terra, cimento, lajota), calçada e caminho até o portão,
// muro de divisa, folha do portão do muro que já existe e objetos (varal, churrasqueira, tanque, caixa d'água, cadeiras, mesa,
// bicicleta, carrinho de mão, entulho, plantas, casinha de cachorro, piscininha, árvore frutífera...).
// Só dados (sem three.js): roda no navegador e no Node. Determinístico pelo id do prédio (semente própria QUINTAL_SEED): não usa o
// sorteio da cidade, não depende da qualidade gráfica nem da ordem; lê a estrutura ORIGINAL das peças (vivas ou mortas).
// Regras de circulação (régua do g2: grade de 0,25 m e raio do jogador 0,33 m): nada novo que colide pode diminuir a área do lote que o
// jogador alcança a partir de fora (de qualquer lado) ou da porta da casa; a porta e o caminho até o portão ficam livres; o muro de
// divisa novo nunca encosta em nada (pontas a ≥ 1,75 m de prédio, muro, árvore, rua e de outro lote), então não fecha passagem.
import { gerarPeca, REG, ATLAS_LOGICO } from '../kit_moveis.js';
import { tipoDe } from './planta.js';

export const QUINTAL_SEED = 0x9a7105e5;            // PLANO §10.3
export const QT_VER = 1;
export const GQ = 0.5;                              // grade do lote (m), alinhada ao mundo (igual para todos os prédios)
export const DMAX = 8;                              // o lote vai até 8 m da casa
export const Y_CHAO = 0.02, Y_CALC = 0.035;         // topo do retalho de chão e da calçada (o chão de colisão continua em y = 0)
const SW = 2.4;                                     // calçada das ruas (roads.js)
const MARG = 10;                                    // janela de cálculo: contorno da casa ± 10 m
const LIMPA = 1.75;                                 // ponta do muro novo: distância mínima a qualquer coisa que não seja os 2 lotes
const RJ = 0.33, GF = 0.25;                         // raio do jogador e grade fina da circulação (régua do g2)
const WT = 0.22;                                    // espessura da parede externa (houses.js)
// códigos da célula
const MIUDO = new Set(['vaso_quintal', 'mangueira', 'pneu', 'lixeira', 'costela_adao', 'tambor']);
export const C = { NADA: 0, LOTE: 1, RUA: 2, PREDIO: 3, OBST: 4, FORA: 5, ORFAO: 6 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function hashQ(a, b = 0) { let h = Math.imul((a | 0) ^ QUINTAL_SEED, 0x85ebca6b) ^ Math.imul((b | 0) + 1, 0x27d4eb2f); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; }
const h01 = (a, b) => hashQ(a, b) / 4294967296;
const drain = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
function pip(x, z, p) { let c = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const a = p[i], b = p[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
function dSeg(x, z, ax, az, bx, bz) { const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz || 1e-9; const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L2)); return Math.hypot(ax + vx * t - x, az + vz * t - z); }
function dPoly(x, z, p) { let d = 1e9; for (let i = 0, j = p.length - 1; i < p.length; j = i++) d = Math.min(d, dSeg(x, z, p[j][0], p[j][1], p[i][0], p[i][1])); return pip(x, z, p) ? 0 : d; }
const dBB = (x, z, bb) => Math.hypot(Math.max(bb[0] - x, 0, x - bb[1]), Math.max(bb[2] - z, 0, z - bb[3]));
// ponto dentro da caixa girada (centro, meias-medidas, giro ry com o x local = (cos ry, −sin ry))
function naCaixa(x, z, o, m = 0) { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.ry), s = Math.sin(o.ry); const lx = dx * c - dz * s, lz = dx * s + dz * c; return Math.abs(lx) <= o.hx + m && Math.abs(lz) <= o.hz + m; }

export function temQuintal(b) { return tipoDe(b) === 'casa' && b.info.area <= 400 && b.F <= 3; }

// ------------------------------------------------------------------ muro da frente de um prédio (houses.js: segmentos + 2 laterais)
function muroDe(b) {
  const M = b.muro; if (!M || M.length < 2) return null;
  const lat = M.slice(-2), fr = M.slice(0, -2), ry = lat[0].ry - Math.PI / 2, ux = Math.cos(ry), uz = -Math.sin(ry), off = lat[0].sx;
  let n = [-uz, ux]; const cx = b.cx, cz = b.cz; if ((lat[0].x - cx) * n[0] + (lat[0].z - cz) * n[1] < 0) n = [uz, -ux];
  const pr = (x, z) => x * ux + z * uz, pa = Math.min(pr(lat[0].x, lat[0].z), pr(lat[1].x, lat[1].z)), pb = Math.max(pr(lat[0].x, lat[0].z), pr(lat[1].x, lat[1].z));
  const p0 = [lat[0].x + n[0] * off / 2, lat[0].z + n[1] * off / 2], dl = p0[0] * n[0] + p0[1] * n[1]; // linha do muro: x·n = dl
  const sl = fr.length ? fr[0].sx - 0.02 : pb - pa, ns = Math.max(1, Math.round((pb - pa) / sl));
  const tem = new Set(fr.map(ch => Math.floor((pr(ch.x, ch.z) - pa) / sl)));
  let gi = -1; for (let i = 0; i < ns; i++) if (!tem.has(i)) { gi = i; break; }
  const gate = gi >= 0 ? (() => { const s = pa + (gi + 0.5) * sl; const tl = dl; // ponto da linha com projeção s em u
    const x = ux * s + n[0] * tl, z = uz * s + n[1] * tl; return { x, z, larg: sl, ry }; })() : null;
  return { ux, uz, n, dl, pa, pb, off, gate, ry };
}

// ------------------------------------------------------------------ entrada (lida do mundo, só números)
export function entradaQuintal(W, b) {
  const [bx0, bx1, bz0, bz1] = b.bb;
  const x0 = Math.floor((bx0 - MARG) / GQ) * GQ, z0 = Math.floor((bz0 - MARG) / GQ) * GQ;
  const nx = Math.ceil((bx1 + MARG - x0) / GQ), nz = Math.ceil((bz1 + MARG - z0) / GQ);
  const R = MARG + DMAX + 1, viz = [], muros = [], portas = [];
  const seen = new Set();
  const RC = R + 90; // prédio grande tem o centro (e o setor) longe do contorno
  for (let x = bx0 - RC; x <= bx1 + RC + 48; x += 48) for (let z = bz0 - RC; z <= bz1 + RC + 48; z += 48) {
    const c = W.cellAt(Math.min(x, bx1 + RC), Math.min(z, bz1 + RC)); if (!c || seen.has(c.i)) continue; seen.add(c.i);
    for (const o of c.blds) { const bb = o.bb; if (bb[1] < bx0 - R || bb[0] > bx1 + R || bb[3] < bz0 - R || bb[2] > bz1 + R) continue;
      const casa = temQuintal(o), mu = o.muro ? muroDe(o) : null;
      const pd = (o.doors || []).map(ch => { const e = o.edges[ch.e]; let n = [e.uz, -e.ux]; if (pip(ch.x + n[0] * 0.5, ch.z + n[1] * 0.5, o.poly)) n = [-n[0], -n[1]];
        return { x: ch.x + n[0] * (WT / 2), z: ch.z + n[1] * (WT / 2), n, e: ch.e }; });
      viz.push({ id: o.id, poly: o.poly, bb, casa, muro: mu, portas: pd });
      for (const ch of o.muro || []) muros.push({ x: ch.x, z: ch.z, ry: ch.ry, hx: ch.sx / 2, hz: ch.sz / 2, b: o.id });
      for (const p of pd) portas.push({ x: p.x, z: p.z, b: o.id });
    } }
  viz.sort((a, c) => a.id - c.id);
  // ruas (eixo + meia largura + calçada) e árvores perto
  const ruas = [], rs = new Set(), G = 32;
  for (let gx = Math.floor((x0 - 15) / G); gx <= Math.floor((x0 + nx * GQ + 15) / G); gx++) for (let gz = Math.floor((z0 - 15) / G); gz <= Math.floor((z0 + nz * GQ + 15) / G); gz++) {
    const l = W.roadGrid.get(gx * 10007 + gz); if (!l) continue;
    for (const [a, c, ri] of l) { const k = a[0] + ',' + a[1] + ',' + c[0] + ',' + c[1]; if (rs.has(k)) continue; rs.add(k); ruas.push([a[0], a[1], c[0], c[1], W.map.roads[ri][1] / 2 + SW]); } }
  ruas.sort((p, q) => p[0] - q[0] || p[1] - q[1] || p[2] - q[2] || p[3] - q[3]);
  const arv = [], carros = [];
  for (const t of W.map.trees) if (t[0] > x0 - 2 && t[0] < x0 + nx * GQ + 2 && t[1] > z0 - 2 && t[1] < z0 + nz * GQ + 2) arv.push([t[0], t[1], t[2]]);
  for (const c of W.map.cars) if (c[0] > x0 - 3 && c[0] < x0 + nx * GQ + 3 && c[1] > z0 - 3 && c[1] < z0 + nz * GQ + 3) carros.push([c[0], c[1]]);
  // telhado de laje (para a caixa d'água): placas 'flat' do próprio prédio
  const laje = b.pitched ? [] : (b.tiles || []).filter(ch => ch.t === 'flat').map(ch => ({ id: ch.id, x: ch.x, z: ch.z, y: ch.y + ch.sy / 2, hx: ch.sx / 2, hz: ch.sz / 2, ry: ch.ry }));
  return { id: b.id, poly: b.poly, bb: b.bb, F: b.F, h: b.h, pitched: !!b.pitched, area: b.info.area, ax: [b.info.ux, b.info.uz], x0, z0, nx, nz,
    viz, muros, portas, ruas, arv, carros, laje, mapa: [W.W / 2, W.H / 2] };
}

// ------------------------------------------------------------------ gerador (em passos)
export function gerarQuintal(E) { return drain(gerarQuintalGen(E)); }
export function* gerarQuintalGen(E) {
  const { id, x0, z0, nx, nz } = E, N = nx * nz, eu = E.viz.find(v => v.id === id), poly = E.poly;
  const r = rng(hashQ(id, 1));
  const cod = new Uint8Array(N), dono = new Int32Array(N).fill(-1), dCasa = new Float32Array(N);
  const cx = (i) => x0 + (i % nx + 0.5) * GQ, cz = (i) => z0 + (Math.floor(i / nx) + 0.5) * GQ;
  const vizE = E.viz.map(v => ({ ...v, ed: v.poly }));
  const emPredio = (x, z) => { for (const v of vizE) if (x >= v.bb[0] && x <= v.bb[1] && z >= v.bb[2] && z <= v.bb[3] && pip(x, z, v.poly)) return true; return false; };
  const emMuro = (x, z, m = 0.04) => { for (const q of E.muros) if (naCaixa(x, z, q, m)) return true; return false; };
  // 1) dono de cada célula (Voronoi pelos contornos, com rua, prédio, obstáculo, além do muro da frente)
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i, x = x0 + (i + 0.5) * GQ, z = z0 + (j + 0.5) * GQ;
      dCasa[k] = dPoly(x, z, poly);
      if (Math.abs(x) > E.mapa[0] - 1 || Math.abs(z) > E.mapa[1] - 1) { cod[k] = C.FORA; continue; }
      let rua = false; for (const s of E.ruas) if (dSeg(x, z, s[0], s[1], s[2], s[3]) < s[4] + 0.2) { rua = true; break; }
      if (rua) { cod[k] = C.RUA; continue; }
      let best = 1e9, bid = -1, dentro = -1;
      for (const v of vizE) { if (dBB(x, z, v.bb) > DMAX) continue; const d = v.id === id ? dCasa[k] : dPoly(x, z, v.poly); if (d === 0) { dentro = v.id; break; } if (d < best) { best = d; bid = v.id; } }
      if (dentro >= 0) { cod[k] = C.PREDIO; dono[k] = dentro; continue; }
      let ob = false; for (const m of E.muros) if (naCaixa(x, z, m, 0.12)) { ob = true; break; }
      if (!ob) for (const t of E.arv) if (Math.hypot(x - t[0], z - t[1]) < 0.25 * t[2] + 0.45) { ob = true; break; }
      if (ob) { cod[k] = C.OBST; continue; }
      let alem = false; for (const v of vizE) { const m = v.muro; if (!m) continue; const s = x * m.ux + z * m.uz;
        if (x * m.n[0] + z * m.n[1] > m.dl - 0.05 && s > m.pa - 0.3 && s < m.pb + 0.3 && dBB(x, z, v.bb) < m.off + 2) { alem = true; break; } }
      if (alem) { cod[k] = C.FORA; continue; }
      if (bid >= 0) { cod[k] = C.LOTE; dono[k] = bid; }
    }
    yield;
  }
  // 2) lote = células da casa ligadas a ela (componentes que encostam na casa)
  const comp = new Int32Array(N).fill(-1); const filaC = new Int32Array(N);
  for (let s = 0; s < N; s++) { if (cod[s] !== C.LOTE || dono[s] !== id || comp[s] >= 0) continue;
    let h = 0, t = 0, toca = false; filaC[t++] = s; comp[s] = s;
    while (h < t) { const k = filaC[h++]; if (dCasa[k] <= 0.8) toca = true; const i = k % nx, j = (k / nx) | 0;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b2 = j + dj; if (a < 0 || b2 < 0 || a >= nx || b2 >= nz) continue; const q = b2 * nx + a; if (comp[q] < 0 && cod[q] === C.LOTE && dono[q] === id) { comp[q] = s; filaC[t++] = q; } } }
    if (!toca) for (let q = 0; q < t; q++) cod[filaC[q]] = C.ORFAO; }
  yield;
  // zonas: frente (na frente da fachada da porta), fundos (atrás da parede oposta), lateral
  const porta = eu.portas[0] || null;
  let nF = null, dF = 0, dB = 0;
  if (porta) { nF = porta.n; dF = porta.x * nF[0] + porta.z * nF[1] - WT / 2; dB = Math.min(...poly.map(p => p[0] * nF[0] + p[1] * nF[1])); }
  const zona = (x, z) => { if (!nF) return 2; const s = x * nF[0] + z * nF[1]; return s > dF + 0.05 ? 1 : s < dB - 0.05 ? 3 : 2; };
  // 3) caminho da porta (e de toda porta da casa) até o portão ou até 4 m para fora: livre de objetos, com piso de cimento
  const flag = new Uint8Array(N); // bit0 corredor, bit1 calçada/piso duro, bit2 margem do muro novo, bit3 objeto macio, bit4 objeto sólido
  const caminhos = [];
  const gate = eu.muro && eu.muro.gate;
  for (const p of eu.portas) {
    const D = [p.x + p.n[0] * 0.1, p.z + p.n[1] * 0.1]; let pts;
    if (gate && eu.muro) { const m = eu.muro, prof = m.dl - (D[0] * m.n[0] + D[1] * m.n[1]), A = [D[0] + p.n[0] * Math.max(0.5, Math.min(1.2, prof - 0.8)), D[1] + p.n[1] * Math.max(0.5, Math.min(1.2, prof - 0.8))];
      const Gi = [gate.x - m.n[0] * 0.7, gate.z - m.n[1] * 0.7]; pts = [D, A, Gi, [gate.x + m.n[0] * 0.2, gate.z + m.n[1] * 0.2]]; }
    else pts = [D, [D[0] + p.n[0] * 4, D[1] + p.n[1] * 4]];
    caminhos.push(pts);
    for (let k = 0; k < N; k++) { const x = cx(k), z = cz(k); let d = Math.hypot(x - D[0], z - D[1]) - 0.5; for (let q = 0; q + 1 < pts.length; q++) d = Math.min(d, dSeg(x, z, pts[q][0], pts[q][1], pts[q + 1][0], pts[q + 1][1])); if (d < 0.8) flag[k] |= 1; }
  }
  yield;
  // 4) muro de divisa: borda entre o lote e o de outro prédio, longe (≥ LIMPA) de qualquer outra coisa, fora da frente, longe de portas
  const raio = Math.ceil(LIMPA / GQ), arestas = new Map(); // dono vizinho → [[i0,j0,i1,j1] na grade de cantos]
  const frenteDe = (v, x, z) => { const p = v.portas[0]; if (!p) return false; const s = x * p.n[0] + z * p.n[1]; return s > p.x * p.n[0] + p.z * p.n[1] - WT / 2 + 0.05; };
  const elegivel = (k1, k2) => { // aresta entre as células k1 (minha) e k2 (do vizinho)
    const B = dono[k2], i1 = k1 % nx, j1 = (k1 / nx) | 0, i2 = k2 % nx, j2 = (k2 / nx) | 0, mx = (cx(k1) + cx(k2)) / 2, mz = (cz(k1) + cz(k2)) / 2;
    if (zona(mx, mz) === 1) return false; const vb = E.viz.find(v => v.id === B); if (vb && frenteDe(vb, mx, mz)) return false;
    for (const p of E.portas) if (Math.hypot(p.x - mx, p.z - mz) < 2.0) return false;
    const ic = (i1 + i2) / 2, jc = (j1 + j2) / 2;
    for (let dj = -raio - 1; dj <= raio + 1; dj++) for (let di = -raio - 1; di <= raio + 1; di++) {
      const a = Math.round(ic + di), b2 = Math.round(jc + dj); const ddx = (a - ic) * GQ, ddz = (b2 - jc) * GQ; if (Math.hypot(ddx, ddz) > LIMPA) continue;
      if (a < 0 || b2 < 0 || a >= nx || b2 >= nz) return false; const q = b2 * nx + a;
      if (!((cod[q] === C.LOTE || cod[q] === C.ORFAO) && (dono[q] === id || dono[q] === B))) return false; }
    return true; };
  for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const k = j * nx + i; if (cod[k] !== C.LOTE || dono[k] !== id) continue;
    for (const [di, dj] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) { const a = i + di, b2 = j + dj; if (a < 0 || b2 < 0 || a >= nx || b2 >= nz) continue; const q = b2 * nx + a;
      if (!(cod[q] === C.LOTE || cod[q] === C.ORFAO) || dono[q] < 0 || dono[q] === id) continue;
      if (!elegivel(k, q)) continue;
      // aresta na grade de cantos (canto (i, j) = x0 + i·GQ, z0 + j·GQ)
      const seg = di === 1 ? [i + 1, j, i + 1, j + 1] : di === -1 ? [i, j, i, j + 1] : dj === 1 ? [i, j + 1, i + 1, j + 1] : [i, j, i + 1, j];
      const B = dono[q]; if (!arestas.has(B)) arestas.set(B, []); arestas.get(B).push(seg);
      for (const kk of [k, q]) flag[kk] |= 4; } }
    yield; }
  // margem: 0,6 m em volta da borda elegível (o muro simplificado pode desviar até 0,35 m da escada da grade)
  { const m = flag.slice(); for (let k = 0; k < N; k++) if (m[k] & 4) { const i = k % nx, j = (k / nx) | 0; for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const a = i + di, b2 = j + dj; if (a >= 0 && b2 >= 0 && a < nx && b2 < nz) flag[b2 * nx + a] |= 4; } } }
  const itens = [], add = (o) => { o.k = itens.length; itens.push(o); return o; };
  const vizCasa = new Map(E.viz.map(v => [v.id, v]));
  const muroNovo = []; // caixas dos painéis (para circulação e para encostar objetos)
  for (const [B, segs] of [...arestas.entries()].sort((a, c) => a[0] - c[0])) {
    const vb = vizCasa.get(B), constroi = vb && vb.casa ? Math.min(id, B) === id : true; if (!constroi) continue;
    const hp = hashQ(Math.min(id, B) * 7919 + Math.max(id, B), 3), rr = (hp % 1000) / 1000;
    const estilo = rr < 0.5 ? 'reboco' : rr < 0.62 ? 'tijolo' : rr < 0.7 ? 'bloco' : rr < 0.88 ? 'madeira' : 'tela', cor = ['#e4dfd3', '#d8cdb8', '#c9c4ba', '#e8d8a8', '#c8d0c0', '#e0c0a8'][(hp >>> 10) % 6];
    const alt = estilo === 'madeira' ? 1.5 : estilo === 'tela' ? 1.6 : [1.8, 1.8, 2.0, 1.6][(hp >>> 14) % 4];
    for (const pl of cadeias(segs)) {
      const pts = simplificar(pl.map(([i, j]) => [x0 + i * GQ, z0 + j * GQ]), 0.35);
      let L = 0; for (let q = 0; q + 1 < pts.length; q++) L += Math.hypot(pts[q + 1][0] - pts[q][0], pts[q + 1][1] - pts[q][1]); if (L < 2.0) continue;
      for (let q = 0; q + 1 < pts.length; q++) { const [ax, az] = pts[q], [bx, bz] = pts[q + 1], Ls = Math.hypot(bx - ax, bz - az); if (Ls < 0.6) continue;
        const n = Math.max(1, Math.ceil(Ls / 2.5)), pl2 = Ls / n, ry = Math.atan2(-(bz - az), bx - ax);
        for (let s = 0; s < n; s++) { const t = (s + 0.5) / n, comp = Math.max(0.8, Math.round((pl2 + 0.06) * 10) / 10);
          const v = hashQ(id, 1000 + itens.length) % 4, o = add({ tipo: 'muro_divisa', v, op: estilo === 'reboco' ? { comp, estilo, alt, cor } : { comp, estilo, alt }, x: ax + (bx - ax) * t, y: 0, z: az + (bz - az) * t, ry, muro: B });
          const cl = gerarPeca('muro_divisa', v, 'P', o.op).colisores[0], co = Math.cos(ry), si = Math.sin(ry); // caixa de colisão de verdade
          muroNovo.push({ x: o.x + cl.x * co + cl.z * si, z: o.z - cl.x * si + cl.z * co, ry, hx: cl.sx / 2, hz: cl.sz / 2, k: o.k }); } }
    }
    yield;
  }
  // 5) circulação (grade fina de 0,25 m na janela do lote ± 2,5 m): base com prédios, muros, árvores; a cada muro/objeto sólido novo,
  //    a área do lote alcançável a partir de fora (borda da janela) e da porta não pode diminuir mais que 0,1 m²
  let lx0 = 1e9, lx1 = -1e9, lz0 = 1e9, lz1 = -1e9, areaLote = 0;
  for (let k = 0; k < N; k++) if (cod[k] === C.LOTE && dono[k] === id) { areaLote += GQ * GQ; const x = cx(k), z = cz(k); lx0 = Math.min(lx0, x); lx1 = Math.max(lx1, x); lz0 = Math.min(lz0, z); lz1 = Math.max(lz1, z); }
  if (!areaLote) return { id, ver: QT_VER, vazio: true, itens: [], area: 0 };
  const fx0 = lx0 - 2.5, fz0 = lz0 - 2.5, fnx = Math.ceil((lx1 - lx0 + 5) / GF) + 1, fnz = Math.ceil((lz1 - lz0 + 5) / GF) + 1, FN = fnx * fnz;
  const bloq = new Uint8Array(FN), loteF = new Uint8Array(FN);
  const fcx = (i) => fx0 + i * GF, fcz = (j) => fz0 + j * GF;
  const celDe = (x, z) => { const i = Math.floor((x - x0) / GQ), j = Math.floor((z - z0) / GQ); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  for (let j = 0; j < fnz; j++) { for (let i = 0; i < fnx; i++) { const x = fcx(i), z = fcz(j), f = j * fnx + i, k = celDe(x, z);
    if (k >= 0 && cod[k] === C.LOTE && dono[k] === id) loteF[f] = 1;
    for (const v of vizE) if (dBB(x, z, v.bb) < RJ && dPoly(x, z, v.poly) < RJ) { bloq[f] = 1; break; }
    if (!bloq[f]) for (const m of E.muros) if (naCaixa(x, z, m, RJ)) { bloq[f] = 1; break; }
    if (!bloq[f]) for (const t of E.arv) if (Math.hypot(x - t[0], z - t[1]) < 0.22 * t[2] + RJ) { bloq[f] = 1; break; } }
    yield; }
  const fila = new Int32Array(FN), vis = new Uint8Array(FN);
  const fontes = []; for (const p of eu.portas) { const i = Math.round((p.x + p.n[0] * 0.5 - fx0) / GF), j = Math.round((p.z + p.n[1] * 0.5 - fz0) / GF); if (i >= 0 && j >= 0 && i < fnx && j < fnz) fontes.push(j * fnx + i); }
  const alcance = (extra) => { vis.fill(0); let h = 0, t = 0;
    const pode = (f) => !bloq[f] && !(extra && extra[f]);
    for (let i = 0; i < fnx; i++) for (const j of [0, fnz - 1]) { const f = j * fnx + i; if (pode(f) && !vis[f]) { vis[f] = 1; fila[t++] = f; } }
    for (let j = 0; j < fnz; j++) for (const i of [0, fnx - 1]) { const f = j * fnx + i; if (pode(f) && !vis[f]) { vis[f] = 1; fila[t++] = f; } }
    for (const f of fontes) if (pode(f) && !vis[f]) { vis[f] = 1; fila[t++] = f; }
    while (h < t) { const f = fila[h++], i = f % fnx; for (const q of [f - 1, f + 1, f - fnx, f + fnx]) { if (q < 0 || q >= FN || vis[q] || !pode(q)) continue; if ((q === f - 1 && i === 0) || (q === f + 1 && i === fnx - 1)) continue; vis[q] = 1; fila[t++] = q; } }
    let n = 0; for (let f = 0; f < FN; f++) if (vis[f] && loteF[f]) n++; return n; };
  const extra = new Uint8Array(FN);
  const marcarCaixa = (o, m, arr) => { const R2 = Math.hypot(o.hx, o.hz) + m; const i0 = Math.max(0, Math.floor((o.x - R2 - fx0) / GF)), i1 = Math.min(fnx - 1, Math.ceil((o.x + R2 - fx0) / GF)), j0 = Math.max(0, Math.floor((o.z - R2 - fz0) / GF)), j1 = Math.min(fnz - 1, Math.ceil((o.z + R2 - fz0) / GF));
    const out = []; for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (naCaixa(fcx(i), fcz(j), o, m)) { const f = j * fnx + i; if (!arr[f]) { arr[f] = 1; out.push(f); } } return out; };
  // perda (acumulada desde a base, tolerância 0) = células do lote que eram alcançáveis, continuam livres (fora do obstáculo novo inflado) e deixaram de ser alcançáveis
  const prev = new Uint8Array(FN); let base = alcance(null); const base0 = base; prev.set(vis);
  const perda = () => { let n = 0; for (let f = 0; f < FN; f++) if (prev[f] && loteF[f] && !extra[f] && !vis[f]) n++; return n; };
  // muros novos: confere por painel (cadeia inteira sai se algum trecho trancar algo)
  for (const mw of muroNovo) { const novos = marcarCaixa(mw, RJ, extra); const n = alcance(extra);
    if (perda() > 0) { for (const f of novos) extra[f] = 0; itens[mw.k].fora = true; } else base = n; yield; }
  yield;
  for (let q = itens.length - 1; q >= 0; q--) if (itens[q].fora) itens.splice(q, 1);
  itens.forEach((o, i) => { o.k = i; });
  const muroOk = muroNovo.filter(m => itens.some(o => o.x === m.x && o.z === m.z && o.tipo === 'muro_divisa'));
  // 6) chão: estilo do lote, calçada em volta da casa e caminho até o portão (placas de cimento com junta, algumas trincadas/faltando)
  const ec = r(), estiloChao = ec < 0.45 ? 'grama' : ec < 0.65 ? 'terra' : ec < 0.87 ? 'misto' : 'cimentado';
  const temCalc = r() < 0.72, larg = [0.8, 1.0, 1.2][Math.floor(r() * 3)], estiloCam = r() < 0.75 ? 'cimento' : r() < 0.6 ? 'lajota' : 'lajota_cinza';
  const placaOk = (x, z, hx, hz, ry, aceitaCasa) => { // placa dentro do lote (ou do corredor) e sem pisar em outro prédio/obstáculo
    const c = Math.cos(ry), s = Math.sin(ry);
    for (let ia = -2; ia <= 2; ia++) for (let ib = -2; ib <= 2; ib++) { const a = ia / 2, b2 = ib / 2, px = x + (a * hx * 0.96) * c + (b2 * hz * 0.96) * s, pz = z - (a * hx * 0.96) * s + (b2 * hz * 0.96) * c, k = celDe(px, pz); if (k < 0) return false;
      if (emPredio(px, pz) || emMuro(px, pz)) return false;
      if (cod[k] === C.LOTE && dono[k] === id) continue; if (aceitaCasa && cod[k] === C.PREDIO && dono[k] === id) continue; return false; }
    return true; };
  const marcaPiso = (x, z, hx, hz, ry) => { const o = { x, z, hx, hz, ry }; const R2 = Math.hypot(hx, hz); for (let j = Math.floor((z - R2 - z0) / GQ); j <= Math.floor((z + R2 - z0) / GQ); j++) for (let i = Math.floor((x - R2 - x0) / GQ); i <= Math.floor((x + R2 - x0) / GQ); i++) { if (i < 0 || j < 0 || i >= nx || j >= nz) continue; const k = j * nx + i; if (naCaixa(cx(k), cz(k), o, -0.05)) flag[k] |= 2; } };
  const placa = (x, z, w, d, ry, estilo, aceitaCasa, so) => { if (!placaOk(x, z, w / 2, d / 2, ry, aceitaCasa)) return; const hv = hashQ(id, 5000 + itens.length), v = hv % 23 === 0 ? -1 : (hv >>> 8) % 4; if (v < 0) return; // 1 em 23 faltando
    add({ tipo: 'placa_cimento', v, op: estilo === 'cimento' ? { w: Math.round(w * 100) / 100, d: Math.round(d * 100) / 100 } : { w: Math.round(w * 100) / 100, d: Math.round(d * 100) / 100, estilo }, x, y: 0, z, ry, piso: true }); marcaPiso(x, z, w / 2, d / 2, ry); };
  if (temCalc) for (let e = 0; e < poly.length; e++) { // calçada: tira de `larg` por fora de cada parede, peças de ~1 m com junta de 1,2 cm
    const a = poly[e], q = poly[(e + 1) % poly.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1) continue;
    const ux = (q[0] - a[0]) / L, uz = (q[1] - a[1]) / L; let n = [uz, -ux]; if (pip((a[0] + q[0]) / 2 + n[0] * 0.3, (a[1] + q[1]) / 2 + n[1] * 0.3, poly)) n = [-n[0], -n[1]];
    const Lt = L + larg, np = Math.max(1, Math.round(Lt / 1.0)), pl = Lt / np, ry = Math.atan2(-uz, ux);
    for (let s = 0; s < np; s++) { const t = (s + 0.5) * pl, x = a[0] + ux * t + n[0] * (larg / 2 + 0.01), z = a[1] + uz * t + n[1] * (larg / 2 + 0.01); placa(x, z, pl - 0.012, larg - 0.01, ry, 'cimento', true); }
    yield;
  }
  for (const pts of caminhos) for (let q = 0; q + 1 < pts.length; q++) { // caminho até o portão
    const [ax, az] = pts[q], [bx, bz] = pts[q + 1], Ls = Math.hypot(bx - ax, bz - az); if (Ls < 0.3) continue; const ux = (bx - ax) / Ls, uz = (bz - az) / Ls, ry = Math.atan2(-uz, ux), np = Math.max(1, Math.round(Ls)), pl = Ls / np;
    for (let s = 0; s < np; s++) { const t = (s + 0.5) * pl, x = ax + ux * t, z = az + uz * t; const k = celDe(x, z); if (k >= 0 && (flag[k] & 2)) continue; placa(x, z, pl - 0.012, 1.0, ry, estiloCam, true); }
    yield;
  }
  if (estiloChao !== 'cimentado' && r() < 0.18) { // área de lajota nos fundos (perto da casa)
    let n = 0; const ax = E.ax, ry = Math.atan2(-ax[1], ax[0]);
    for (let k = 0; k < N && n < 16; k++) { if (cod[k] !== C.LOTE || dono[k] !== id || (flag[k] & 3) || zona(cx(k), cz(k)) !== 3 || dCasa[k] > 3.2 || dCasa[k] < 1) continue;
      const i = k % nx, j = (k / nx) | 0; if (i % 2 || j % 2) continue; const before = itens.length; placa(cx(k) + GQ / 2, cz(k) + GQ / 2, 0.99, 0.99, 0, r() < 0.5 ? 'lajota' : 'lajota_cinza', false); if (itens.length > before) n++; }
  }
  yield;
  // 7) objetos
  const ocup = (k) => flag[k] & (1 | 4 | 8 | 16);
  const pecaP = (tipo, v, op) => pecaColoca({ tipo, v, op });
  // pegada: pontos a cada 0,25 m dentro da caixa da peça + margem; cada ponto fora da casa e numa célula do lote livre
  const pegada = (pc, x, z, ry, marg, encosta) => { const c = pc.caixa, co = Math.cos(ry), si = Math.sin(ry), pts = [];
    for (let a = c.x0 - marg; a <= c.x1 + marg + 1e-6; a += Math.min(0.25, (c.x1 - c.x0 + 2 * marg) / 2)) for (let b2 = c.z0 - (encosta ? 0.02 : marg); b2 <= c.z1 + marg + 1e-6; b2 += Math.min(0.25, (c.z1 - c.z0 + 2 * marg) / 2)) pts.push([x + a * co + b2 * si, z - a * si + b2 * co]);
    return pts; };
  const cabe = (pc, x, z, ry, marg, encosta, semViz) => { if (MESHY.has(pc.tipo)) marg += 0.08; for (const [px, pz] of pegada(pc, x, z, ry, marg, encosta)) { if (emPredio(px, pz) || emMuro(px, pz)) return false; for (const w of muroOk) if (naCaixa(px, pz, w, 0.04)) return false; const k = celDe(px, pz); if (k < 0) return false;
      if (cod[k] === C.LOTE && dono[k] === id) { if (ocup(k)) return false; continue; } if (encosta && cod[k] === C.PREDIO && dono[k] === id) continue; return false; }
    for (const t of E.carros) if (Math.hypot(x - t[0], z - t[1]) < 3) return false;
    // sólido longe (0,7 m) do lote vizinho sem muro: dois objetos, um de cada lado da divisa, podiam fechar a passagem entre eles
    if (pc.colide === 'sim' && !semViz) for (const [px, pz] of pegada(pc, x, z, ry, marg + 0.7, encosta)) { const k = celDe(px, pz); if (k >= 0 && cod[k] === C.LOTE && dono[k] !== id) return false; }
    return true; };
  const marcar = (pc, x, z, ry, bit) => { for (const [px, pz] of pegada(pc, x, z, ry, 0.15)) { const k = celDe(px, pz); if (k >= 0) flag[k] |= bit; } };
  const yDe = (x, z) => { const k = celDe(x, z); return k >= 0 && (flag[k] & 2) ? Y_CALC : 0; };
  let nMeshy = 0;
  const colocar = (tipo, v, op, x, z, ry, extraO = {}) => { const pc = pecaP(tipo, v, op); const solido = pc.colide === 'sim';
    if (solido && !extraO.laje) { const co = Math.cos(ry), si = Math.sin(ry), novos = []; // bloqueia exatamente as caixas de colisão da peça
      for (const cl of pc.colisores) novos.push(...marcarCaixa({ x: x + cl.x * co + cl.z * si, z: z - cl.x * si + cl.z * co, ry, hx: cl.sx / 2, hz: cl.sz / 2 }, RJ, extra));
      const n = alcance(extra); if (perda() > 0) { for (const f of novos) extra[f] = 0; return null; } base = n; }
    const it = add({ tipo, v, op: op || undefined, x, y: extraO.y ?? yDe(x, z), z, ry, ...extraO });
    if (MIUDO.has(tipo)) it.so = true; // miudezas só no nível P (o M fica nos objetos grandes)
    if (MESHY.has(tipo)) { nMeshy++; if (nMeshy > 1) it.nivelMax = 'M'; } // no máximo 1 modelo do Meshy por quintal no nível P (KIT.md §4)
    if (!extraO.laje && pc.apoio !== 'parede') marcar(pc, x, z, ry, solido ? 16 : 8);
    return it; };
  // candidatos encostados na casa: ao longo de cada parede (fora a da porta, salvo `frente`), olhando para fora
  const paredes = []; for (let e = 0; e < poly.length; e++) { const a = poly[e], q = poly[(e + 1) % poly.length], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1.2) continue;
    const ux = (q[0] - a[0]) / L, uz = (q[1] - a[1]) / L; let n = [uz, -ux]; if (pip((a[0] + q[0]) / 2 + n[0] * 0.3, (a[1] + q[1]) / 2 + n[1] * 0.3, poly)) n = [-n[0], -n[1]];
    const zm = zona((a[0] + q[0]) / 2 + n[0] * 1.5, (a[1] + q[1]) / 2 + n[1] * 1.5); paredes.push({ a, ux, uz, n, L, z: porta && e === porta.e ? 1 : zm }); }
  const tentarCasa = function* (tipo, v, op, zonas, maxT = 14) { const pc = pecaP(tipo, v, op), c = pc.caixa, enc = pc.apoio === 'parede'; const dep = enc ? 0.006 : -c.z0 + 0.04;
    const cand = []; for (const w of paredes) { if (!zonas.includes(w.z)) continue; for (let t = 0.5 + r() * 0.4; t < w.L - 0.5; t += 0.45) cand.push([w, t]); }
    for (let q = 0; q < Math.min(maxT, cand.length); q++) { yield; const pick = Math.floor(r() * cand.length), [w, t] = cand[pick]; cand.splice(pick, 1);
      const x = w.a[0] + w.ux * t + w.n[0] * dep, z = w.a[1] + w.uz * t + w.n[1] * dep, ry = Math.atan2(w.n[0], w.n[1]);
      if (enc) { const k = celDe(x + w.n[0] * 0.3, z + w.n[1] * 0.3); if (k < 0 || cod[k] !== C.LOTE || dono[k] !== id || (flag[k] & 1)) continue; return colocar(tipo, v, op, x, z, ry, { y: pc.alturaSugerida, parede: true }); }
      if (!cabe(pc, x, z, ry, 0.12, true)) continue; const it = colocar(tipo, v, op, x, z, ry); if (it) return it; }
    return null; };
  const tentarMuro = function* (tipo, v, op) { const pc = pecaP(tipo, v, op), c = pc.caixa;
    const cand = muroOk.slice(); for (let q = 0; q < Math.min(10, cand.length * 2); q++) { yield; const m = cand[Math.floor(r() * cand.length)]; if (!m) break;
      for (const lado of [1, -1]) { const nx2 = Math.sin(m.ry) * lado, nz2 = Math.cos(m.ry) * lado, d = 0.12 - c.z0 + 0.05, x = m.x + nx2 * d + Math.cos(m.ry) * (r() - 0.5) * m.hx, z = m.z + nz2 * d - Math.sin(m.ry) * (r() - 0.5) * m.hx, ry = Math.atan2(nx2, nz2);
        const kk = celDe(x, z); if (kk < 0 || cod[kk] !== C.LOTE || dono[kk] !== id) continue; // o lado do muro que é meu
        // perto do muro a margem (bit 4) não vale para quem encosta nele: testa só prédio/ocupação dura
        const fl = []; for (const [px, pz] of pegada(pc, x, z, ry, 0.08)) { const k = celDe(px, pz); if (k >= 0 && (flag[k] & 4)) { fl.push(k); flag[k] &= ~4; } }
        const ok = cabe(pc, x, z, ry, 0.08, false, true); for (const k of fl) flag[k] |= 4; if (!ok) continue;
        const it = colocar(tipo, v, op, x, z, ry); if (it) return it; } }
    return null; };
  const livres = []; for (let k = 0; k < N; k++) if (cod[k] === C.LOTE && dono[k] === id) livres.push(k);
  const tentarLivre = function* (tipo, v, op, filtro, maxT = 24, jitter = 0) { const pc = pecaP(tipo, v, op), ax = Math.atan2(-E.ax[1], E.ax[0]);
    const cand = livres.filter(k => !ocup(k) && filtro(k)); for (let q = 0; q < Math.min(maxT, cand.length); q++) { yield; const k = cand[Math.floor(r() * cand.length)];
      const x = cx(k) + (r() - 0.5) * 0.3, z = cz(k) + (r() - 0.5) * 0.3, ry = ax + Math.floor(r() * 4) * Math.PI / 2 + (r() - 0.5) * jitter;
      if (!cabe(pc, x, z, ry, 0.2, false)) continue; const it = colocar(tipo, v, op, x, z, ry); if (it) return it; }
    return null; };
  const fundos = (k) => zona(cx(k), cz(k)) !== 1, frenteZ = (k) => zona(cx(k), cz(k)) === 1;
  const borda = (k) => { const i = k % nx, j = (k / nx) | 0; for (const [di, dj] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const a = i + di, b2 = j + dj; if (a < 0 || b2 < 0 || a >= nx || b2 >= nz) return true; const q = b2 * nx + a; if (!(cod[q] === C.LOTE && dono[q] === id)) return true; } return false; };
  const A = areaLote, pr = (p) => r() < p, V = (tipo) => hashQ(id, 200 + tipo.length * 31 + itens.length) % 6;
  const estado = r() < 0.2 ? 'abandonado' : r() < 0.5 ? 'velho' : 'cuidado';
  // água: caixa d'água na laje (casa de laje) ou numa torre de madeira no quintal (casa de telhado, 35%)
  if (!E.pitched && E.laje.length && pr(0.75)) { const L = E.laje.slice().sort((a, c) => (zona(a.x, a.z) === 3 ? 0 : 1) - (zona(c.x, c.z) === 3 ? 0 : 1) || a.id - c.id)[0];
    const pc = pecaP('caixa_agua', V('caixa') % 2); if (pc && Math.min(L.hx, L.hz) > 0.9) colocar('caixa_agua', V('caixa') % 2, undefined, L.x, L.z, L.ry, { y: L.y, laje: L.id }); }
  else if (E.pitched && A >= 40 && pr(0.35)) yield* tentarLivre('caixa_agua', 2 + V('torre') % 2, undefined, (k) => fundos(k) && dCasa[k] > 1.2 && dCasa[k] < 5, 30);
  yield;
  if (pr(0.65)) yield* tentarCasa('tanque_externo', V('tanque'), undefined, [3, 2]);
  yield;
  if (A >= 25 && pr(0.6)) yield* tentarLivre('varal', V('varal'), undefined, (k) => fundos(k) && dCasa[k] > 1.2, 30);
  yield;
  if (A >= 30 && pr(0.4)) { if (!(yield* tentarMuro('churrasqueira', V('churr')))) yield* tentarCasa('churrasqueira', V('churr'), undefined, [3]); }
  yield;
  if (A >= 45 && pr(0.35)) yield* tentarLivre('arvore_frutifera', hashQ(id, 77) % 4, undefined, (k) => fundos(k) && dCasa[k] > 2.2 && !borda(k), 30);
  yield;
  if (A >= 30 && pr(0.25)) { if (!(yield* tentarMuro('casinha_cachorro', V('cachorro')))) yield* tentarLivre('casinha_cachorro', V('cachorro'), undefined, (k) => fundos(k) && borda(k)); }
  yield;
  if (A >= 35 && pr(0.12)) yield* tentarLivre('piscininha', V('pisc'), undefined, (k) => fundos(k) && dCasa[k] > 1.5);
  yield;
  if (pr(estado === 'cuidado' ? 0.15 : 0.4)) yield* tentarLivre('entulho', V('entulho') + (pr(0.4) ? 3 : 0), undefined, (k) => borda(k) && dCasa[k] > 1.5);
  yield;
  if (pr(0.55)) { const nc = 1 + Math.floor(r() * 3), mesa = pr(0.35); const m0 = mesa ? yield* tentarLivre('mesa_bar', V('mesa'), undefined, (k) => dCasa[k] > 1 && dCasa[k] < 4, 20) : null;
    for (let i = 0; i < nc; i++) { if (m0) { const a = r() * Math.PI * 2, x = m0.x + Math.cos(a) * 0.65, z = m0.z + Math.sin(a) * 0.65, ry = Math.atan2(m0.x - x, m0.z - z) + (r() - 0.5) * 0.5, pc = pecaP('cadeira_plastico', V('cad'));
        if (cabe(pc, x, z, ry, 0.03, false)) colocar('cadeira_plastico', V('cad'), undefined, x, z, ry); }
      else yield* tentarLivre('cadeira_plastico', V('cad'), undefined, (k) => dCasa[k] > 0.6 && dCasa[k] < 3.5, 16, 1.2); } }
  yield;
  if (pr(0.3)) yield* tentarCasa('bicicleta', 0, undefined, [1, 2, 3]);
  yield;
  if (pr(0.2)) yield* tentarLivre('carrinho_mao', 0, undefined, (k) => fundos(k) && borda(k), 16, 0.8);
  yield;
  if (pr(0.22)) yield* tentarLivre('bananeira', 0, undefined, (k) => fundos(k) && dCasa[k] > 1.5, 20, 3);
  yield;
  if (pr(0.25)) yield* tentarCasa('costela_adao', 0, undefined, [1, 2, 3]);
  yield;
  for (let i = 0, n = Math.floor(r() * 4); i < n; i++) yield* tentarCasa('vaso_quintal', V('vaso'), undefined, [1, 2, 3], 8);
  yield;
  if (pr(0.5)) yield* tentarLivre('lixeira', V('lixo'), undefined, (k) => (gate ? frenteZ(k) : true) && dCasa[k] < 4, 16, 0.5);
  yield;
  if (pr(0.3)) yield* tentarCasa('mangueira', V('mang'), undefined, [2, 3], 8);
  yield;
  if (pr(estado === 'cuidado' ? 0.1 : 0.3)) yield* tentarLivre('pneu', V('pneu'), undefined, (k) => borda(k), 12, 3);
  yield;
  if (pr(0.12)) yield* tentarLivre('tambor', V('tambor'), undefined, (k) => fundos(k) && borda(k), 12, 3);
  yield;
  // folha do portão do muro da frente (aberta para dentro, encostada na lateral do vão); não colide com o jogador (sensor)
  if (gate) { const m = eu.muro, duas = gate.larg > 1.6, L = Math.max(0.7, Math.round(((duas ? gate.larg / 2 : gate.larg) - 0.08) * 10) / 10), v = hashQ(id, 11) % 4;
    for (const lado of duas ? [1, -1] : [hashQ(id, 9) % 2 ? 1 : -1]) {
      const hx = gate.x + m.ux * lado * gate.larg / 2 - m.n[0] * 0.1, hz = gate.z + m.uz * lado * gate.larg / 2 - m.n[1] * 0.1; // dobradiça
      for (const ang of [1.2 + h01(id, 10 + lado) * 0.4, 0.9, 0.6, 0.35]) { // abre para dentro; menos se a casa estiver perto
        const dx = -m.ux * lado, dz = -m.uz * lado, c = Math.cos(ang), s = Math.sin(ang), vx = dx * c - m.n[0] * s, vz = dz * c - m.n[1] * s;
        let ok = true; for (let t = 0.15; t <= L + 0.05; t += 0.15) { const px = hx + vx * t, pz = hz + vz * t; if (emPredio(px, pz) || emMuro(px, pz, 0.05) || E.ruas.some(q => dSeg(px, pz, q[0], q[1], q[2], q[3]) < q[4]) || dPoly(px, pz, poly) < 0.15 || Math.abs(px) > E.mapa[0] - 0.5 || Math.abs(pz) > E.mapa[1] - 0.5) { ok = false; break; } }
        if (ok) { const gx = hx + vx * L / 2, gz = hz + vz * L / 2, gry = Math.atan2(-vz, vx), c2 = pecaP('portao', v, { larg: L }).caixa, co = Math.cos(gry), si = Math.sin(gry); // caixa inteira da folha (grade 5x5) fora do muro
          for (let ia = 0; ia <= 4 && ok; ia++) for (let ib = 0; ib <= 4; ib++) { const a = c2.x0 + (c2.x1 - c2.x0) * (0.03 + 0.94 * ia / 4), d = c2.z0 + (c2.z1 - c2.z0) * (0.03 + 0.94 * ib / 4), px = gx + a * co + d * si, pz = gz - a * si + d * co; if (emMuro(px, pz, 0) || emPredio(px, pz) || E.arv.some(t => Math.hypot(px - t[0], pz - t[1]) < 0.25 * t[2])) { ok = false; break; } } } // integração mapa v2: nem no tronco de árvore (casa #1055)
        if (!ok) continue;
        add({ tipo: 'portao', v, op: { larg: L }, x: hx + vx * L / 2, y: 0, z: hz + vz * L / 2, ry: Math.atan2(-vz, vx), portao: true }); break; } } }
  // tufos de capim (só perto, nível P): cantos e beiradas do lote com grama
  if (estiloChao !== 'cimentado') { const nt = Math.min(18, Math.round(A / 10)); for (let i = 0; i < nt; i++) { const k = livres[Math.floor(r() * livres.length)]; if (ocup(k) || (flag[k] & 2) || dCasa[k] < 0.7) continue; const tx = cx(k) + (r() - 0.5) * 0.4, tz = cz(k) + (r() - 0.5) * 0.4; if (emPredio(tx, tz) || emMuro(tx, tz, 0.3) || E.ruas.some(q => dSeg(tx, tz, q[0], q[1], q[2], q[3]) < q[4] + 0.4)) continue;
    add({ tipo: 'tufo', v: Math.floor(r() * 6), x: tx, y: Y_CHAO - 0.01, z: tz, ry: r() * 6.283, so: true }); } }
  yield;
  // tipo de colisão de cada item (da peça P) e caixa do lote
  for (const it of itens) { const pc = pecaP(it.tipo, it.v, it.op); it.col = pc.colide; }
  // células do lote para o chão (janela do lote, bits: 1 lote, 2 piso duro, 4 corredor)
  const ci0 = Math.floor((lx0 - x0) / GQ), cj0 = Math.floor((lz0 - z0) / GQ), cnx = Math.round((lx1 - lx0) / GQ) + 1, cnz = Math.round((lz1 - lz0) / GQ) + 1, cel = new Uint8Array(cnx * cnz);
  for (let j = 0; j < cnz; j++) for (let i = 0; i < cnx; i++) { const k = (cj0 + j) * nx + ci0 + i; if (cod[k] === C.LOTE && dono[k] === id) cel[j * cnx + i] = 1 | (flag[k] & 2) | ((flag[k] & 1) << 2); }
  return { id, ver: QT_VER, area: areaLote, estiloChao, estado, temCalc, itens, chao: { x0: x0 + ci0 * GQ, z0: z0 + cj0 * GQ, nx: cnx, nz: cnz, cel },
    bb: [lx0 - GQ / 2, lx1 + GQ / 2, lz0 - GQ / 2, lz1 + GQ / 2], muros: muroOk.length, alcance: { base: base0, final: base } };
}

// cadeias de arestas da grade (cantos inteiros) → polilinhas; ordem canônica (determinística)
function cadeias(segs) {
  const key = (i, j) => i * 100003 + j, adj = new Map(), usado = new Set();
  segs.forEach(([a, b, c, d], s) => { for (const [p, q] of [[key(a, b), key(c, d)], [key(c, d), key(a, b)]]) { if (!adj.has(p)) adj.set(p, []); adj.get(p).push([q, s]); } });
  const pt = (k) => [Math.floor(k / 100003), k % 100003], out = [];
  const pontas = [...adj.keys()].filter(k => adj.get(k).length !== 2).sort((a, b) => a - b), resto = [...adj.keys()].sort((a, b) => a - b);
  for (const ini of pontas.concat(resto)) for (const [, s0] of adj.get(ini)) { if (usado.has(s0)) continue;
    const pl = [pt(ini)]; let cur = ini, s = s0;
    while (s !== undefined && !usado.has(s)) { usado.add(s); const nxt = adj.get(cur).find(([, ss]) => ss === s)[0]; pl.push(pt(nxt)); cur = nxt; if (adj.get(cur).length !== 2) break; const prox = adj.get(cur).find(([, ss]) => !usado.has(ss)); s = prox ? prox[1] : undefined; }
    out.push(pl); }
  return out;
}
function simplificar(p, tol) { // Douglas–Peucker
  if (p.length < 3) return p; let dm = -1, im = 0; const [a, b] = [p[0], p[p.length - 1]];
  for (let i = 1; i < p.length - 1; i++) { const d = dSeg(p[i][0], p[i][1], a[0], a[1], b[0], b[1]); if (d > dm) { dm = d; im = i; } }
  if (dm <= tol) return [a, b];
  return simplificar(p.slice(0, im + 1), tol).slice(0, -1).concat(simplificar(p.slice(im), tol));
}

// ------------------------------------------------------------------ peça de um item (nível P/M; respeita o teto do Meshy)
// peça usada para POSICIONAR e conferir (pegada/colisor): para os 4 modelos do Meshy, a versão procedural (o modelo chega depois, de forma
// assíncrona; a pegada não pode depender de ele ter carregado) — o modelo cabe nela + 8 cm de folga.
const MESHY = new Set(['bicicleta', 'carrinho_mao', 'costela_adao', 'bananeira']);
export function pecaColoca(it) { return gerarPeca(it.tipo, it.v, MESHY.has(it.tipo) ? 'M' : 'P', it.op || {}); }
export function pecaQ(it, nivel = 'P') { const nv = it.nivelMax === 'M' ? 'M' : nivel; return gerarPeca(it.tipo, it.v, nv, it.op || {}); }

// ------------------------------------------------------------------ chão do lote (retalhos de 1 m no P, 2 m no M), cor por vértice
const PAD = 3;
function uvReg(nome, un, vn) { const R = REG[nome]; return [(R[0] + PAD + un * (R[2] - 2 * PAD)) / ATLAS_LOGICO, 1 - (R[1] + PAD + (1 - vn) * (R[3] - 2 * PAD)) / ATLAS_LOGICO]; }
const lin = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255].map(c => Math.pow(c, 2.2));
const COR = { grama: lin(0x7c9a52), grama2: lin(0x8fa45c), terra: lin(0xa08060), cimento: lin(0xd8d2c6) };
const TEX = { grama: 'estofado', terra: 'cimento', cimento: 'cimento' }; // terra = textura de cimento (granulado cinza) tingida de marrom (a 'terracota' do atlas é telha laranja: o chão saía vermelho)
const ruido = (x, z) => { const f = (a, b) => h01(Math.floor(a) * 73856093 ^ Math.floor(b) * 19349663, 7); const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, s = (t) => t * t * (3 - 2 * t);
  return (f(i, j) * (1 - s(u)) + f(i + 1, j) * s(u)) * (1 - s(v)) + (f(i, j + 1) * (1 - s(u)) + f(i + 1, j + 1) * s(u)) * s(v); };
// devolve { pos, nor, uv, cor, n } (triângulos soltos)
export function malhaChao(Q, nivel = 'P') {
  if (!Q.chao) return { pos: new Float32Array(0), nor: new Float32Array(0), uv: new Float32Array(0), cor: new Float32Array(0), n: 0 };
  const { x0, z0, nx, nz, cel } = Q.chao, S = nivel === 'P' ? 2 : 4, T = S * GQ; // retalho = S × S células
  const gx0 = Math.floor(x0 / T) * T, gz0 = Math.floor(z0 / T) * T, mx = Math.ceil((x0 + nx * GQ - gx0) / T), mz = Math.ceil((z0 + nz * GQ - gz0) / T);
  const at = (x, z) => { const i = Math.floor((x - x0) / GQ + 1e-6), j = Math.floor((z - z0) / GQ + 1e-6); return i < 0 || j < 0 || i >= nx || j >= nz ? 0 : cel[j * nx + i]; };
  const quads = []; const inc = new Uint8Array(mx * mz);
  for (let b = 0; b < mz; b++) for (let a = 0; a < mx; a++) { let lote = 0, duro = 0; for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) { const c = at(gx0 + a * T + (i + 0.5) * GQ, gz0 + b * T + (j + 0.5) * GQ); if (c & 1) lote++; if (c & 2) duro++; }
    if (lote * 2 >= S * S && (nivel !== 'P' || duro * 4 < S * S * 3)) { inc[b * mx + a] = 1; quads.push([a, b, nivel !== 'P' && duro * 2 >= S * S]); } }
  const est = Q.estiloChao, n = quads.length * 6, pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2), cor = new Float32Array(n * 3);
  const dentro = (a, b) => a >= 0 && b >= 0 && a < mx && b < mz && inc[b * mx + a];
  let o = 0;
  for (const [a, b, duroM] of quads) {
    const qx = gx0 + a * T, qz = gz0 + b * T;
    // material do retalho: grama / terra / misto (manchas de terra pelo ruído) / cimentado
    const rm = ruido(qx * 0.35 + Q.id, qz * 0.35), mt = est === 'cimentado' || duroM ? 'cimento' : est === 'terra' ? 'terra' : est === 'misto' ? (rm > 0.55 ? 'terra' : 'grama') : (rm > 0.8 ? 'terra' : 'grama');
    const hc = hashQ(Q.id * 131 + a, b), e = 2.2, ou = (hc % 1000) / 1000 * (1 - T / e), ov = ((hc >>> 10) % 1000) / 1000 * (1 - T / e);
    const vert = (ia, ib) => { // canto (ia, ib) ∈ {0,1}: borda do lote = canto mexido (irregular), cor pelo ruído
      let x = qx + ia * T, z = qz + ib * T; const borda = !(dentro(a + ia - 1, b + ib - 1) && dentro(a + ia, b + ib - 1) && dentro(a + ia - 1, b + ib) && dentro(a + ia, b + ib));
      if (borda) { x += (h01(Math.round(x * 4) * 7919, Math.round(z * 4)) - 0.5) * 0.3 * T; z += (h01(Math.round(z * 4) * 7919, Math.round(x * 4) + 1) - 0.5) * 0.3 * T; }
      const nv = 0.82 + 0.3 * ruido(x * 0.7, z * 0.7) + (h01(Math.round(x * 10), Math.round(z * 10)) - 0.5) * 0.06;
      let c = COR[mt]; if (mt === 'grama') { const g2 = ruido(x * 0.25 + 50, z * 0.25); c = [0, 1, 2].map(i => COR.grama[i] * (1 - g2) + COR.grama2[i] * g2); if (borda) c = c.map((v, i) => v * 0.7 + COR.terra[i] * 0.3); }
      if (Q.estado === 'abandonado' && mt === 'grama') c = c.map((v, i) => v * 0.85 + [0.18, 0.16, 0.05][i] * 0.15);
      return [x, z, uvReg(TEX[mt], Math.min(1, Math.max(0, ou + ia * T / e)), Math.min(1, Math.max(0, ov + ib * T / e))), c.map(v => Math.min(1, v * nv))]; };
    const v00 = vert(0, 0), v10 = vert(1, 0), v11 = vert(1, 1), v01 = vert(0, 1);
    for (const v of [v00, v01, v11, v00, v11, v10]) { pos[o * 3] = v[0]; pos[o * 3 + 1] = Y_CHAO; pos[o * 3 + 2] = v[1]; nor[o * 3 + 1] = 1; uv[o * 2] = v[2][0]; uv[o * 2 + 1] = v[2][1]; cor[o * 3] = v[3][0]; cor[o * 3 + 1] = v[3][1]; cor[o * 3 + 2] = v[3][2]; o++; }
  }
  return { pos, nor, uv, cor, n };
}
