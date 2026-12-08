// Etapa 5 — MOBÍLIA dos cômodos (PLANO §3, §5, §6, §7): decide onde vai cada peça do kit (kit_moveis.js) em cada cômodo de cada
// prédio. Só dados (sem three.js): roda no navegador e no Node (test/etapa5/node/mb1_node.mjs).
// - Determinístico pelo id do prédio (semente própria: hashId(id, 7); não usa o sorteio da cidade nem o da planta). Não depende da
//   qualidade gráfica (as pegadas usam sempre o nível P do kit), da ordem de geração nem do que já foi quebrado.
// - Tudo no referencial da casa (s, t) da planta. ry local: a frente da peça (+z do kit) aponta para (sin ry, cos ry) em (s, t);
//   no mundo o giro é eixo.ry + ry (o referencial (s, t) é uma rotação pura do mundo: v = (−uz, ux)).
// - Regras: nada encosta em porta, vão, passagem da porta da rua, escada ou vão da escada; peça alta não fica na frente de janela;
//   quadro/armário de parede não fica sobre janela/porta nem atrás de móvel alto; móvel que colide fica a ≥ 0,3 m da mesa do loot
//   (âncora) e só é aceito se a circulação continuar igual (grade de 0,2 m, raio do jogador + folga: nenhuma área perdida, todo
//   cômodo alcançável, entrada da escada e um lado longo de cada mesa livres). Cadeiras = sensor (o jogador passa; o golpe acerta).
// - Bagunça de apocalipse com moderação: estado da casa pela semente (conservada / velha / saqueada); casa saqueada tem cadeiras
//   tombadas, papéis no chão, quadro torto e variantes do kit com portas/gavetas abertas.
import { gerarPeca, CATALOGO, REG } from '../kit_moveis.js';
import { hashId, ESP, caixasDivisoria } from './planta.js';

export const MOB_VER = 1;
const RJ = 0.33, PAD_COL = 0.34, G = 0.1, LOST_MAX = 0.05;
const WT = 0.22, IW = 0.07;
const ZONA = 12;                      // prédios grandes: itens agrupados em zonas de 12 m (desenho/colisão só das zonas perto)
const SO_P = new Set(['panela', 'filtro_barro', 'abajur', 'caixa_registradora', 'cesto', 'balde', 'papel', 'relogio_parede', 'calendario', 'botijao', 'tapete_banheiro', 'vassoura', 'chuveiro', 'crucifixo']);

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const ov2 = (a, b, m = 0) => a[0] < b[1] + m && b[0] < a[1] + m && a[2] < b[3] + m && b[2] < a[3] + m;
const area = (r) => (r[1] - r[0]) * (r[3] - r[2]);
const q1 = (x) => Math.round(x * 10) / 10;

// pegada (retângulo [s0,s1,t0,t1]) de uma caixa local da peça posta em (s, t) com giro ry
export function pegada(c, s, t, ry, enc = 0) {
  const co = Math.cos(ry), si = Math.sin(ry); let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (const x of [c.x0 + enc, c.x1 - enc]) for (const z of [c.z0 + enc, c.z1 - enc]) { const ss = s + x * co + z * si, tt = t - x * si + z * co;
    a0 = Math.min(a0, ss); a1 = Math.max(a1, ss); b0 = Math.min(b0, tt); b1 = Math.max(b1, tt); }
  return [a0, a1, b0, b1];
}
const caixaDeCol = (b) => ({ x0: b.x - b.sx / 2, x1: b.x + b.sx / 2, z0: b.z - b.sz / 2, z1: b.z + b.sz / 2 });

// ------------------------------------------------------------------ peça "papel no chão" (fora do kit: 2 triângulos, região 'jornal')
const PAPEIS = [];
export function pecaPapel(v = 0) {
  v = ((v % 4) + 4) % 4; if (PAPEIS[v]) return PAPEIS[v];
  const W = [0.21, 0.3, 0.42, 0.25][v], D = [0.3, 0.21, 0.3, 0.35][v], R = REG.jornal, PADX = 3, L = 2048;
  const uv = (un, vn) => [(R[0] + PADX + un * (R[2] - 2 * PADX)) / L, 1 - (R[1] + PADX + (1 - vn) * (R[3] - 2 * PADX)) / L];
  const p = [[-W / 2, 0.003, -D / 2], [W / 2, 0.003, -D / 2], [W / 2, 0.003, D / 2], [-W / 2, 0.003, D / 2]], u = [uv(0, 1), uv(1, 1), uv(1, 0), uv(0, 0)];
  const ord = [0, 2, 1, 0, 3, 2], c = [0.86, 0.84, 0.78].map(x => x * (0.8 + 0.05 * v));
  const pos = new Float32Array(18), nor = new Float32Array(18), uvs = new Float32Array(12), cor = new Float32Array(18);
  ord.forEach((k, i) => { pos.set(p[k], i * 3); nor.set([0, 1, 0], i * 3); uvs.set(u[k], i * 2); cor.set(c, i * 3); });
  return (PAPEIS[v] = { tipo: 'papel', variante: v, nivel: 'P', nvar: 4, apoio: 'chao', colide: 'nao', hp: 0, quebra: 'tecido', pos, nor, uv: uvs, cor, vertices: 6, tri: 2,
    caixa: { x0: -W / 2, x1: W / 2, y0: 0, y1: 0.004, z0: -D / 2, z1: D / 2 }, colisores: [], alturaSugerida: 0 });
}
// peça do kit ou papel (o integrador usa esta)
export function peca(it, nivel = 'P') { return it.tipo === 'papel' ? pecaPapel(it.v) : gerarPeca(it.tipo, it.v, nivel, it.o || {}); }

// item → mundo (o referencial (s, t) é uma rotação pura do mundo: giro somado ao do eixo)
export function noMundo(it, eixo) { return { x: it.s * eixo.ux + it.t * eixo.vx, y: it.y, z: it.s * eixo.uz + it.t * eixo.vz, ry: eixo.ry + it.ry }; }

// ------------------------------------------------------------------ descrição extra (polígono local) para prédios não retangulares
export function extras(b) {
  const i = b.info, paredesW = [];
  // paredes reais (caixas giradas no mundo) por andar, para a grade de circulação: porta = só as laterais
  for (const ch of b._chs || b.cell.chunks.filter(c => c.b === b.id)) { if (ch.kind !== 0 || ch.muro || ch.t === 'gable') continue;
    const L = paredesW[ch.f] || (paredesW[ch.f] = []), a = 2 * Math.atan2(ch.q.y, ch.q.w), c = Math.cos(a), s = Math.sin(a);
    if (ch.t === 'door') { for (const [u0, u1] of [[-0.5, -0.2], [0.2, 0.5]]) { const lc = (u0 + u1) / 2 * ch.sx; L.push([ch.x + lc * c, ch.z - lc * s, (u1 - u0) / 2 * ch.sx, ch.sz / 2, a]); } }
    else if (ch.y - ch.sy / 2 <= ch.f * b.h + 1.7) L.push([ch.x, ch.z, ch.sx / 2, ch.sz / 2, a]); }
  // as mesmas paredes no referencial da casa (s, t): retângulo que contém a caixa girada (parede fora de esquadro entra inteira)
  // passagem das portas da rua / portas de aço / vitrines (vão + 1,2 m dos dois lados), no referencial da casa
  const portasL = [];
  for (const ch of b._chs || b.cell.chunks.filter(c => c.b === b.id)) { if (ch.kind !== 0 || ch.muro || ch.inner || ch.f !== 0) continue; const hw = { door: 0.2, roll: 0.44, shop: 0.44 }[ch.t]; if (!hw) continue;
    const a = 2 * Math.atan2(ch.q.y, ch.q.w), c = Math.cos(a), s = Math.sin(a), hx = hw * ch.sx + 0.25, hz = ch.sz / 2 + 1.2; let r = [1e9, -1e9, 1e9, -1e9];
    for (const [u, v] of [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]]) { const wx = ch.x + u * c + v * s, wz = ch.z - u * s + v * c, ss = wx * i.ux + wz * i.uz, tt = wx * i.vx + wz * i.vz; r = [Math.min(r[0], ss), Math.max(r[1], ss), Math.min(r[2], tt), Math.max(r[3], tt)]; }
    portasL.push(r); }
  const paredesQ = paredesW.map(L => L && L.map(([x, z, hx, hz, a]) => { const c = Math.cos(a), s = Math.sin(a);
    return [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]].map(([u, v]) => { const wx = x + u * c + v * s, wz = z - u * s + v * c; return [wx * i.ux + wz * i.uz, wx * i.vx + wz * i.vz]; }); }));
  const paredesL = paredesQ.map(L => L && L.map(q => [Math.min(...q.map(p => p[0])), Math.max(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[1]))]));
  // integração com o mapa v2: paredes INTEIRAS (toda a altura; porta = laterais + verga) por andar, caixa girada no mundo
  // [x, z, hx, hz, giro, y0, y1]. Prédios reais fora de esquadro (até ~2° ainda contam como retângulo) e plantas abertas com a parede
  // interna antiga no meio: a peça encostada na face "nominal" ou o ventilador no centro do cômodo podiam entrar na parede.
  const paredesA = [];
  for (const ch of b._chs || b.cell.chunks.filter(c => c.b === b.id)) { if (ch.kind !== 0 || ch.muro || ch.t === 'gable') continue;
    const L = paredesA[ch.f] || (paredesA[ch.f] = []), a = 2 * Math.atan2(ch.q.y, ch.q.w), c = Math.cos(a), s = Math.sin(a), y0 = ch.y - ch.sy / 2, y1 = ch.y + ch.sy / 2;
    if (ch.t === 'door') { for (const [u0, u1] of [[-0.5, -0.2], [0.2, 0.5]]) { const lc = (u0 + u1) / 2 * ch.sx; L.push([ch.x + lc * c, ch.z - lc * s, (u1 - u0) / 2 * ch.sx, ch.sz / 2, a, y0, y1]); }
      L.push([ch.x, ch.z, 0.2 * ch.sx, ch.sz / 2, a, ch.y + 0.2 * ch.sy, y1]); }
    else L.push([ch.x, ch.z, ch.sx / 2, ch.sz / 2, a, y0, y1]);
    // vão de janela/porta/vitrine da parede externa (+ 22 cm para dentro): nada fica dentro dele (cortina é a exceção)
    const hw = !ch.inner && { win: [0.25, -0.1, 0.3], winB: [0.25, -0.1, 0.3], door: [0.2, -0.5, 0.2], shop: [0.44, -0.4, 0.36], roll: [0.44, -0.5, 0.4] }[ch.t];
    if (hw) L.push([ch.x, ch.z, hw[0] * ch.sx, ch.sz / 2 + 0.22, a, ch.y + hw[1] * ch.sy, ch.y + hw[2] * ch.sy, 1]); }
  return { poly: b.poly.map(([x, z]) => [x * i.ux + z * i.uz, x * i.vx + z * i.vz]), polyW: b.poly, bb: b.bb, paredesW, paredesL, paredesQ, portasL, paredesA, caixasW: b.cell.crates.filter(k => k.b === b.id).map(k => [k.x, k.z, k.ry || 0]) }; }

const pip = (poly, s, t) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a[1] > t) !== (q[1] > t) && s < (q[0] - a[0]) * (t - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
const distSeg = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dz); };

// ------------------------------------------------------------------ gerador
export function mobiliar(d, P, ex) { const it = mobiliarGen(d, P, ex); let r; do r = it.next(); while (!r.done); return r.value; }

export function* mobiliarGen(d, P, ex = {}) {
  const rnd = rng(hashId(d.id, 7));
  const M = { id: d.id, ver: MOB_VER, itens: [], estadoCasa: '', avisos: [], porComodo: {}, rejeitados: 0, zonas: false };
  const est = rnd(); M.estadoCasa = est < 0.4 ? 'conservada' : est < 0.8 ? 'velha' : 'saqueada';
  const saq = M.estadoCasa === 'saqueada';
  const Si = [d.S0 + WT, d.S1 - WT], Ti = [d.T0 + WT, d.T1 - WT];
  const interno = P.interno, grande = area(interno) > 400;
  M.zonas = grande;
  const poly = !d.rect && ex.poly ? ex.poly : null;
  const inner = d.inner;
  const h = d.h;
  const PAR = (f) => ex.paredesL ? ex.paredesL[f] || [] : d.paredes[f] || []; // paredes reais (caixa girada) por andar
  const yPiso = (f) => f * h + 0.1;
  // caixa da peça (no mundo) × paredes inteiras do andar (ex.paredesA): separação por eixos, 1,5 cm de folga (como o MB1)
  const EX = P.eixo, SOLTA = new Set(['papel', 'tapete', 'tapete_banheiro']);
  const naParede = (f, tipo, c, s, t, ry, ya, yb) => {
    const L = ex.paredesA && ex.paredesA[f]; if (!L || SOLTA.has(tipo)) return false;
    const enc = 0.015, a = EX.ry + ry, co = Math.cos(a), si = Math.sin(a), lx = (c.x0 + c.x1) / 2, lz = (c.z0 + c.z1) / 2;
    const x = s * EX.ux + t * EX.vx + lx * co + lz * si, z = s * EX.uz + t * EX.vz - lx * si + lz * co;
    const hx = Math.max(0.002, (c.x1 - c.x0) / 2 - enc), hz = Math.max(0.002, (c.z1 - c.z0) / 2 - enc), y0 = ya + enc, y1 = yb - enc;
    const pr = (h1, h2, cc, ss, ax) => h1 * Math.abs(cc * ax[0] - ss * ax[1]) + h2 * Math.abs(ss * ax[0] + cc * ax[1]);
    for (const w of L) { if (w[7] && (tipo === 'cortina' || tipo === 'persiana')) continue; if (!(y0 < w[6] && w[5] < y1)) continue; const dx = w[0] - x, dz = w[1] - z; if (Math.abs(dx) + Math.abs(dz) > hx + hz + w[2] + w[3] + 0.1) continue;
      const wc = Math.cos(w[4]), ws = Math.sin(w[4]); let sep = false;
      for (const ax of [[co, -si], [si, co], [wc, -ws], [ws, wc]]) if (Math.abs(dx * ax[0] + dz * ax[1]) > pr(hx, hz, co, si, ax) + pr(w[2], w[3], wc, ws, ax)) { sep = true; break; }
      if (!sep) return true; }
    return false; };
  const temTeto = (f) => f < d.F - 1 || !d.pitched;
  const yTeto = (f) => f < d.F - 1 ? (f + 1) * h - 0.1 : d.F * h - 0.02;
  const jan = (f) => f ? [0.4 * (h - 0.2) - 0.1 + 0.02, 0.8 * (h - 0.2) - 0.08] : [0.4 * h - 0.1, 0.9 * h - 0.1]; // peitoril e verga acima do piso
  const portaY = (f) => f ? 0.7 * (h - 0.2) - 0.1 + 0.05 : 0.7 * h - 0.1 + 0.05;
  const variante = (tipo, pref) => { const nv = CATALOGO[tipo] ? CATALOGO[tipo].nvar : 4; let v = Math.floor(rnd() * nv) % nv;
    const pr = pref || (saq && nv >= 3 && rnd() < 0.6 ? (k) => k % 3 === 2 : null); // casa saqueada: variante com portas/gavetas abertas
    if (pr) { const c = []; for (let k = 0; k < nv; k++) if (pr(k)) c.push(k); if (c.length) v = c[Math.floor(rnd() * c.length) % c.length]; }
    return v; };

  for (const a of P.andares) {
    const f = a.f, y0 = yPiso(f);
    if (a.comodos.every(c => c.tipo === 'oco')) continue;
    // ---------- obstáculos fixos do andar (retângulo local + faixa de altura acima do piso + tipo)
    const fixos = [];
    const addO = (r, ya, yb, k) => fixos.push({ r, y0: ya, y1: yb, k });
    if (f === 0) { for (const t of d.mesas) addO(t.ret, 0, 0.84, 'mesa'); for (const c of d.caixas) addO(c, 0, 1.0, 'mesa');
      for (const p of d.portasExt) addO(p.ret, 0, 1.2, 'porta'); for (const r of ex.portasL || []) addO(r, 0, 1.2, 'porta'); }
    const esc = P.escadas.find(e => e.de === f), chega = P.escadas.find(e => e.para === f);
    if (esc) { for (const r of [esc.g.lance1, esc.g.patamar, esc.g.lance2]) addO(r, 0, 9, 'escada'); addO(esc.g.zonaEntrada, 0, 2.2, 'porta');
      for (const k of esc.g.blocos) if (k.guarda) addO(k.r, 0, 9, 'escada'); }
    if (chega) { const p = chega.g.placa; addO([p[0] - 0.1, p[1] + 0.1, p[2] - 0.1, p[3] + 0.1], -1, 9, 'escada'); addO(chega.g.zonaSaida, 0, 2.2, 'porta'); }
    // portas internas (divisórias e parede interna): vão + zona livre de 1 m dos dois lados
    const vaos = []; // {o:'S'|'T', c, a0, a1}
    for (const w of a.divisorias) for (const p of w.portas) vaos.push({ o: w.o, c: w.c, a0: p.pos - p.larg / 2, a1: p.pos + p.larg / 2 });
    if (inner && inner.abre[f]) for (const [p0, p1] of inner.abre[f]) vaos.push({ o: 'S', c: inner.s, a0: p0, a1: p1 });
    for (const v of vaos) { const z = v.o === 'T' ? [v.a0 - 0.15, v.a1 + 0.15, v.c - 1.05, v.c + 1.05] : [v.c - 1.05, v.c + 1.05, v.a0 - 0.15, v.a1 + 0.15]; addO(z, 0, 1.2, 'porta'); }
    // ---------- máscara "dentro" para prédios não retangulares (grade 0,1 m: dentro do contorno e a ≥ 0,215 m da borda = face interna da parede)
    let dentroOk = null;
    if (poly) { const g = 0.1, x0 = interno[0] - 0.5, z0 = interno[2] - 0.5, nx = Math.ceil((interno[1] - x0 + 0.5) / g), nz = Math.ceil((interno[3] - z0 + 0.5) / g), m = new Uint8Array(nx * nz);
      for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) { const p = [x0 + i * g, z0 + j * g]; if (!pip(poly, p[0], p[1])) continue; let ok = true; for (let e = 0, q = poly.length - 1; e < poly.length; q = e++) if (distSeg(p, poly[q], poly[e]) < 0.215) { ok = false; break; } m[j * nx + i] = ok ? 1 : 0; }
        if (j % 8 === 7) yield; }
      for (const r of PAR(f)) { const i0 = Math.max(0, Math.floor((r[0] - 0.03 - x0) / g)), i1 = Math.min(nx - 1, Math.ceil((r[1] + 0.03 - x0) / g)), j0 = Math.max(0, Math.floor((r[2] - 0.03 - z0) / g)), j1 = Math.min(nz - 1, Math.ceil((r[3] + 0.03 - z0) / g));
        for (let j = j0; j <= j1; j++) m.fill(0, j * nx + i0, j * nx + i1 + 1); }
      dentroOk = (r) => { for (let s = r[0]; s <= r[1] + 1e-9; s += 0.1) for (let t = r[2]; t <= r[3] + 1e-9; t += 0.1) { const i = Math.round((Math.min(s, r[1]) - x0) / g), j = Math.round((Math.min(t, r[3]) - z0) / g); if (i < 0 || j < 0 || i >= nx || j >= nz || !m[j * nx + i]) return false; } return true; }; }

    // ---------- grade de circulação (0,2 m) — só em prédios com grade pequena e andar com entrada
    let circ = null;
    const nCel = ((interno[1] - interno[0] + 1.6) / G) * ((interno[3] - interno[2] + 1.6) / G);
    if (a.alcancavel && nCel < 160000 && ex.bb) circ = yield* novaCirculacao(d, P, a, f, inner, esc, chega, ex);
    const circGrande = !!circ && nCel > 40000; // grade grande: 1 teste de circulação por pedido (passo curto)
    if (circ) yield;

    let colocados = [], locais = []; // peças já postas no cômodo; obstáculos fixos perto do cômodo
    const lista = () => locais.concat(colocados);
    const livre = (fp, ya, yb, opt = {}) => {
      for (const o of lista()) { if (opt.ignora && opt.ignora(o)) continue;
        const pad = o.k === 'mesa' ? (opt.colide === 'sim' ? 0.3 : opt.perto ? -0.01 : 0.12) : 0.005;
        if (ov2(fp, o.r, pad - 0.005) && ya < o.y1 && o.y0 < yb) return false; }
      return true; };

    for (const cm of a.comodos) {
      const r = cm.ret; if (r[1] - r[0] < 0.8 || r[3] - r[2] < 0.8) continue;
      let tipo = cm.tipo;
      if (tipo === 'oco') continue;
      if (tipo === 'inacessivel') tipo = d.tipo === 'casa' ? 'quarto' : 'deposito';
      const lados = ladosDoComodo(r, f, fixos);
      colocados = []; locais = fixos.filter(o => ov2(o.r, r, 1.2));
      // paredes que cortam o cômodo por dentro (parede interna antiga em planta aberta, pilares): obstáculo de altura inteira
      for (const q of PAR(f)) { const cs = (q[0] + q[1]) / 2, ct = (q[2] + q[3]) / 2; if (cs > r[0] + 0.35 && cs < r[1] - 0.35 && ct > r[2] + 0.35 && ct < r[3] - 0.35) locais.push({ r: q, y0: -1, y1: 9, k: 'abertura' }); }
      const cont = M.porComodo[tipo] || (M.porComodo[tipo] = { comodos: 0, itens: 0 }); cont.comodos++;
      const nIni = M.itens.length;
      // ---------------------------------------------------------------- API de colocação
      const C = { r, f, y0, tipo, lados, cm, area: area(r) };
      // retângulo REAL do cômodo (as paredes externas entram alguns cm: casa fora de esquadro); peça de parede usa a face local dela
      const Lb = (k) => lados.find(L => L.lado === k).fixo, rReal = [Math.max(r[0], Lb('s0')) + 0.01, Math.min(r[1], Lb('s1')) - 0.01, Math.max(r[2], Lb('t0')) + 0.01, Math.min(r[3], Lb('t1')) - 0.01];
      C.dentro = (fp, rr = r) => fp[0] >= rr[0] - 0.005 && fp[1] <= rr[1] + 0.005 && fp[2] >= rr[2] - 0.005 && fp[3] <= rr[3] + 0.005 && (!dentroOk || dentroOk(fp));
      // tenta registrar uma peça; devolve o item ou null
      C.tenta = (tipo, v, o, s, t, ry, opt = {}) => {
        const pc = tipo === 'papel' ? pecaPapel(v) : gerarPeca(tipo, v, 'P', o || {}); if (!pc) return null;
        const apoio = opt.apoio || pc.apoio, c = opt.tomb || opt.roll ? caixaGirada(pc.caixa, opt.tomb || 0, opt.roll || 0) : pc.caixa;
        let yb = opt.y !== undefined ? opt.y : apoio === 'parede' ? pc.alturaSugerida : apoio === 'teto' ? yTeto(f) - y0 : 0;
        if (opt.tomb || (apoio === 'chao' && opt.y === undefined && c.y0 < 0)) yb -= c.y0; // tombada / peça com geometria abaixo de 0: base no piso
        const ya = yb + c.y0, yt = yb + c.y1;
        const fp = pegada(c, s, t, ry, 0.012);
        if (!C.dentro(fp, opt.parede ? r : rReal)) return null;
        if (naParede(f, tipo, c, s, t, ry, y0 + ya, y0 + yt)) { M.naParede = (M.naParede || 0) + 1; return null; } // integração mapa v2: parede real inteira
        if (opt.tapete) { for (const o2 of lista()) if ((o2.k === 'porta' || o2.k === 'escada' || o2.k === 'tapete') && ov2(fp, o2.r, -0.01)) return null; }
        else if (!livre(fp, ya, yt, { colide: pc.colide, perto: opt.perto, ignora: opt.ignora })) return null;
        // circulação: só peças que colidem (sólidas)
        let fpc = null;
        if (pc.colide === 'sim') { fpc = pc.colisores.map(b => pegada(caixaDeCol(b), s, t, ry));
          if (fpc.some(fresta)) { M.frestas = (M.frestas || 0) + 1; return null; }
          if (circ && C._floods >= C._maxFloods) return null; // teto de testes de circulação por pedido (passo curto)
          if (circ) C._floods++;
          if (circ && !circ.aceita(fpc)) { M.rejeitados++; return null; } }
        const it = { k: M.itens.length, tipo, v, o: o && Object.keys(o).length ? o : undefined, f, cm: cm.id, ct: tipo === 'papel' ? 'papel' : tipo, comodo: C.tipo, s: +s.toFixed(4), t: +t.toFixed(4), y: +(y0 + yb).toFixed(4), ry: +ry.toFixed(5),
          col: pc.colide, apoio, pai: opt.pai !== undefined ? opt.pai : -1, parede: opt.parede || null, so: SO_P.has(tipo) || !!opt.soP };
        if (opt.tomb) it.tomb = opt.tomb; if (opt.roll) it.roll = opt.roll;
        if (grande) it.z = Math.floor((s - interno[0]) / ZONA) * 1000 + Math.floor((t - interno[2]) / ZONA);
        M.itens.push(it);
        if (fpc) { Object.defineProperty(it, 'fpc', { value: fpc, enumerable: false }); if (circ) circ.fixa(fpc); }
        colocados.push({ r: fp, y0: opt.tapete ? -2 : ya, y1: opt.tapete ? -1.9 : yt, k: opt.tapete ? 'tapete' : 'movel', it });
        it.fp = fp.map(x => +x.toFixed(3)); it.yr = [+(ya).toFixed(3), +(yt).toFixed(3)];
        return it;
      };
      // contra a parede: lados permitidos, posição ao longo (pref = fração 0..1 ou 'canto')
      C._floods = 0; C._maxFloods = 1e9;
      C.tenta1 = (...a) => { C._floods = 0; C._maxFloods = 1; return C.tenta(...a); }; // pedido único (fileiras, cadeiras, box)
      C.parede = (tipo, v, o, opt = {}) => {
        C._floods = 0; C._maxFloods = circGrande ? 1 : 3;
        const pc = tipo === 'papel' ? pecaPapel(v) : gerarPeca(tipo, v, 'P', o || {}); if (!pc) return null;
        const c = opt.roll ? caixaGirada(pc.caixa, 0, opt.roll) : pc.caixa, wpc = c.x1 - c.x0;
        let ls = opt.lados ? lados.filter(L => opt.lados.includes(L.lado) || opt.lados.includes(L)) : lados.slice();
        if (opt.ordem) ls = ls.map(L => [opt.ordem(L), L]).sort((x, y) => x[0] - y[0]).map(x => x[1]); else ls = embaralha(ls); // chave por lado (sem comparador aleatório: o sort varia entre motores JS)
        for (const L of ls) {
          const A0 = Math.max(L.a0, L.eixo === 's' ? rReal[0] : rReal[2]), A1 = Math.min(L.a1, L.eixo === 's' ? rReal[1] : rReal[3]); // paredes do canto: face real
          if (A1 - A0 < wpc + 0.02) continue;
          const cands = [];
          const lo = A0 + wpc / 2 + 0.01, hi = A1 - wpc / 2 - 0.01;
          if (opt.alvo !== undefined) { if (opt.alvo < lo - 1e-6 || opt.alvo > hi + 1e-6) continue; cands.push(opt.alvo); }
          else if (opt.canto) { for (let x = lo; x <= hi + 1e-6; x += 0.1) cands.push(x); cands.sort((p, q) => Math.min(p - lo, hi - p) - Math.min(q - lo, hi - q)); }
          else { const mid = (lo + hi) / 2 + (rnd() - 0.5) * (hi - lo) * 0.6; for (let k = 0; k < 2 * (hi - lo) / 0.1 + 2; k++) { const x = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1; if (x >= lo - 1e-6 && x <= hi + 1e-6) cands.push(x); } }
          for (const x of cands.slice(0, 60)) {
            const sx = L.sgnX, off = x - sx * (c.x0 + c.x1) / 2, face = L.faceEm ? L.faceEm(x - wpc / 2, x + wpc / 2) : L.fixo, perp = face + L.n * (0.012 - Math.min(c.z0, 0) + (opt.afasta || 0));
            if (pc.apoio === 'parede' && L.faceMeio) { const fm = L.faceMeio(x); if (fm === null || Math.abs(fm - face) > 0.025) continue; } // pendurado: parede fora de esquadro demais aqui
            const s = L.eixo === 's' ? off : perp, t = L.eixo === 's' ? perp : off;
            const it = C.tenta(tipo, v, o, s, t, L.ry, { ...opt, parede: { lado: L.lado, w: L.w, ext: L.ext, int: L.int, a: +x.toFixed(3) } });
            if (it) { it.L = L.lado; return it; }
          }
        }
        return null;
      };
      // em pé solto no cômodo (centro, ou perto de um ponto), giro dado
      C.solto = (tipo, v, o, s, t, ry, opt = {}) => {
        C._floods = 0; C._maxFloods = circGrande ? 1 : 3;
        for (let k = 0; k < (opt.tentativas || 12); k++) { const ds = k ? (rnd() - 0.5) * (opt.jit ?? 0.6) * Math.min(3, k) : 0, dt = k ? (rnd() - 0.5) * (opt.jit ?? 0.6) * Math.min(3, k) : 0;
          const it = C.tenta(tipo, v, o, s + ds, t + dt, ry, opt); if (it) return it; }
        return null;
      };
      C.sobre = (tipo, v, o, pai, opt = {}) => { // em cima de outro móvel
        C._maxFloods = 1e9;
        if (!pai) return null; const pp = peca(pai), pc = gerarPeca(tipo, v, 'P', o || {}); if (!pc) return null;
        const topo = pai.y - y0 + pp.caixa.y1, cx = (pp.caixa.x0 + pp.caixa.x1) / 2, cz = (pp.caixa.z0 + pp.caixa.z1) / 2;
        const folgaX = (pp.caixa.x1 - pp.caixa.x0) - (pc.caixa.x1 - pc.caixa.x0), folgaZ = (pp.caixa.z1 - pp.caixa.z0) - (pc.caixa.z1 - pc.caixa.z0);
        if (folgaX < 0 || folgaZ < -0.04) return null;
        const lx = cx + (opt.x !== undefined ? opt.x * folgaX / 2 : (rnd() - 0.5) * folgaX * 0.7), lz = cz + Math.max(0, folgaZ) * (opt.z ?? 0);
        const co = Math.cos(pai.ry), si = Math.sin(pai.ry), s = pai.s + lx * co + lz * si, t = pai.t - lx * si + lz * co;
        return C.tenta(tipo, v, o, s, t, pai.ry + (opt.giro || 0), { y: topo, apoio: 'movel', pai: pai.k, ignora: (ob) => ob.it === pai || ob.k === 'mesa' });
      };
      // vão entre a peça e uma parede/outro sólido em que o jogador (0,66 m) mal passa: o vão vira canto morto conforme a grade
      const fresta = (fp) => { const ob = [[r[0] - 1, r[0], r[2] - 1, r[3] + 1], [r[1], r[1] + 1, r[2] - 1, r[3] + 1], [r[0] - 1, r[1] + 1, r[2] - 1, r[2]], [r[0] - 1, r[1] + 1, r[3], r[3] + 1]];
        for (const o of lista()) if (o.k === 'mesa' || o.k === 'escada') ob.push(o.r); else if (o.k === 'movel' && o.it && o.it.fpc) ob.push(...o.it.fpc);
        for (const o of ob) { const gs = Math.max(o[0] - fp[1], fp[0] - o[1]), gt = Math.max(o[2] - fp[3], fp[2] - o[3]);
          const dd = Math.hypot(Math.max(0, gs), Math.max(0, gt)); if (dd > 0.58 && dd < 0.95) return true; } // vão reto ou na diagonal
        return false; };
      C.reserva = (rr, ya, yb) => colocados.push({ r: rr, y0: ya, y1: yb, k: 'movel', it: null });
      C.desfaz = () => { const it = M.itens.pop(); const i = colocados.findIndex(o => o.it === it); if (i >= 0) colocados.splice(i, 1); };
      C.teto = (tipo, v, o, s, t, opt = {}) => temTeto(f) ? C.tenta(tipo, v, o, s, t, opt.ry || 0, { apoio: 'teto', y: yTeto(f) - y0 }) : null;
      C.v = variante; C.rnd = rnd; C.embaralha = embaralha; C.saq = saq; C.temTeto = temTeto(f); C.jan = jan(f);
      C.janelas = () => janelasDoComodo(r, f);
      C.mesas = d.mesas.filter(t => f === 0 && P.mesasNoComodo[t.id] === cm.id);
      C.entrada = d.portasExt.find(p => p.entrada) || d.portasExt[0] || null;
      if (MOBILIAR[tipo]) yield* MOBILIAR[tipo](C);
      // comum: cadeiras em volta das mesas do loot; bagunça
      for (const t of C.mesas) yield* cadeirasMesa(C, t, tipo);
      yield* baguncaComodo(C);
      cont.itens += M.itens.length - nIni;
      yield;
    }
  }
  return M;

  // ---------------------------------------------------------------- lados (paredes) de um cômodo, com vãos e janelas
  function ladosDoComodo(r, f, destino) {
    const out = [];
    const mk = (lado, eixo, fixo, a0, a1, n, ry, sgnX) => {
      const L = { lado, eixo, fixo, nom: fixo, a0, a1, n, ry, sgnX, ext: false, int: false, w: null };
      const ab = []; // aberturas ao longo: [a0, a1, ya, yb]
      const ext = eixo === 's' ? (Math.abs(fixo - Ti[0]) < 0.06 ? 't0' : Math.abs(fixo - Ti[1]) < 0.06 ? 't1' : null) : (Math.abs(fixo - Si[0]) < 0.06 ? 's0' : Math.abs(fixo - Si[1]) < 0.06 ? 's1' : null);
      if (ext) { L.ext = ext; const J = jan(f), PY = portaY(f);
        // face interna REAL: o contorno quase nunca é um retângulo perfeito; a parede pode entrar alguns cm (pega a que mais entra)
        // face interna REAL no trecho [p0, p1]: corta o quadrilátero de cada parede (caixa girada) por retas "ao longo = p"
        const Q = ex.paredesQ ? (ex.paredesQ[f] || []).filter(q => { const cq = q.reduce((m, p) => m + (eixo === 's' ? p[1] : p[0]), 0) / 4, es = Math.max(...q.map(p => p[0])) - Math.min(...q.map(p => p[0])), et = Math.max(...q.map(p => p[1])) - Math.min(...q.map(p => p[1]));
          return Math.abs(cq - (fixo - n * WT / 2)) <= 0.5 && (eixo === 's' ? es >= et : et >= es); }) : null; // só paredes paralelas a este lado
        const faceEm1 = (p) => { let fx = null; for (const q of Q) for (let e = 0; e < 4; e++) { const A = q[e], B = q[(e + 1) % 4], a1 = eixo === 's' ? A[0] : A[1], b1 = eixo === 's' ? B[0] : B[1];
            if ((a1 - p) * (b1 - p) > 0 || a1 === b1) continue; const u = (p - a1) / (b1 - a1), pr = (eixo === 's' ? A[1] + u * (B[1] - A[1]) : A[0] + u * (B[0] - A[0]));
            if ((pr - fixo) * n < 0.45 && (fx === null || (pr - fx) * n > 0)) fx = pr; } return fx; };
        L.faceEm = (p0, p1) => { let fx = fixo;
          if (Q) { const ps = [p0, (p0 + p1) / 2, p1]; for (const q of Q) for (const p of q) { const al = eixo === 's' ? p[0] : p[1]; if (al > p0 && al < p1) ps.push(al); }
            for (const p of ps) { const v = faceEm1(p); if (v !== null && (v - fx) * n > 0) fx = v; } return fx; }
          for (const q of PAR(f)) { const cq = eixo === 's' ? (q[2] + q[3]) / 2 : (q[0] + q[1]) / 2, ov = eixo === 's' ? q[1] > p0 && q[0] < p1 : q[3] > p0 && q[2] < p1;
            if (!ov || Math.abs(cq - (fixo - n * WT / 2)) > 0.5) continue;
            const face = eixo === 's' ? (n > 0 ? q[3] : q[2]) : (n > 0 ? q[1] : q[0]); if ((face - fx) * n > 0 && (face - fixo) * n < 0.45) fx = face; }
          return fx; };
        L.faceMeio = (p) => Q ? faceEm1(p) : null;
        L.fixo = L.faceEm(a0, a1);
        for (const hh of d.furos[f]) if (hh.lado === ext) ab.push([hh.a - 0.06, hh.b + 0.06, hh.t === 'win' || hh.t === 'winB' ? J[0] - 0.03 : -1, hh.t === 'win' || hh.t === 'winB' ? J[1] + 0.05 : (hh.t === 'door' ? PY : 9)]); }
      if (inner && eixo === 't' && Math.abs(Math.abs(fixo - inner.s) - IW) < 0.04) { L.int = true; for (const [p0, p1] of inner.abre[f] || []) ab.push([p0 - 0.12, p1 + 0.12, -1, 9]); }
      for (const w of P.andares[f].divisorias) { const ok = eixo === 's' ? w.o === 'T' : w.o === 'S'; if (!ok || Math.abs(Math.abs(fixo - w.c) - ESP / 2) > 0.03 || w.a1 < a0 + 0.1 || w.a0 > a1 - 0.1) continue;
        L.w = w.id; for (const p of w.portas) ab.push([p.pos - p.larg / 2 - 0.12, p.pos + p.larg / 2 + 0.12, -1, 9]); }
      // escada encostada nesta parede (desenho alto)
      L.ab = ab; out.push(L);
    };
    // lado t0: parede em t = r[2], frente para +t (ry 0, +x → +s); t1: frente −t (ry π, +x → −s); s0: frente +s (ry π/2, +x → −t); s1: frente −s (ry −π/2, +x → +t)
    mk('t0', 's', r[2], r[0], r[1], 1, 0, 1); mk('t1', 's', r[3], r[0], r[1], -1, Math.PI, -1);
    mk('s0', 't', r[0], r[2], r[3], 1, Math.PI / 2, -1); mk('s1', 't', r[1], r[2], r[3], -1, -Math.PI / 2, 1);
    // aberturas viram obstáculos (faixa de 0,16 m junto à parede, com a altura da abertura)
    for (const L of out) for (const [p0, p1, ya, yb] of L.ab) {
      const fd = 0.3, q0 = Math.min(L.nom, L.fixo) - fd, q1_ = Math.max(L.nom, L.fixo) + fd, rr = L.eixo === 's' ? [p0, p1, q0, q1_] : [q0, q1_, p0, p1]; // a face real varia: a faixa cobre da face nominal à mais funda
      destino.push({ r: rr, y0: ya, y1: yb, k: 'abertura' });
    }
    return out;
  }
  function janelasDoComodo(r, f) {
    const out = [];
    for (const [ext, eixo, fixo, a0, a1] of [['t0', 's', r[2], r[0], r[1]], ['t1', 's', r[3], r[0], r[1]], ['s0', 't', r[0], r[2], r[3]], ['s1', 't', r[1], r[2], r[3]]]) {
      const lado = eixo === 's' ? (Math.abs(fixo - Ti[0]) < 0.06 ? 't0' : Math.abs(fixo - Ti[1]) < 0.06 ? 't1' : null) : (Math.abs(fixo - Si[0]) < 0.06 ? 's0' : Math.abs(fixo - Si[1]) < 0.06 ? 's1' : null);
      if (!lado) continue;
      for (const hh of d.furos[f]) if (hh.lado === lado && (hh.t === 'win' || hh.t === 'winB') && hh.a >= a0 - 0.2 && hh.b <= a1 + 0.2) out.push({ lado: ext, c: (hh.a + hh.b) / 2, larg: hh.b - hh.a - 0.2 });
    }
    return out;
  }
  function embaralha(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
}
// caixa da peça girada em z (quadro torto) e depois em x (tombada): AABB local
export function caixaGirada(c, tomb, roll) {
  const ct = Math.cos(tomb), st = Math.sin(tomb), cr = Math.cos(roll), sr = Math.sin(roll);
  const o = { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9, z0: 1e9, z1: -1e9 };
  for (const x of [c.x0, c.x1]) for (const y of [c.y0, c.y1]) for (const z of [c.z0, c.z1]) {
    const x1 = x * cr - y * sr, y1 = x * sr + y * cr;              // Rz(roll)
    const y2 = y1 * ct - z * st, z2 = y1 * st + z * ct;            // Rx(tomb)
    o.x0 = Math.min(o.x0, x1); o.x1 = Math.max(o.x1, x1); o.y0 = Math.min(o.y0, y2); o.y1 = Math.max(o.y1, y2); o.z0 = Math.min(o.z0, z2); o.z1 = Math.max(o.z1, z2); }
  return o;
}

// ------------------------------------------------------------------ circulação (grade local de 0,2 m, régua do g2 + folga)
function* novaCirculacao(d, P, a, f, inner, esc, chega, ex) {
  // grade de 0,1 m ALINHADA AO MUNDO (como o g2 e o verificador): caixas giradas pelo eixo da casa, raio do jogador 0,33 m
  const E = P.eixo, LW = (s, t) => [s * E.ux + t * E.vx, s * E.uz + t * E.vz], co = Math.cos(E.ry), si = Math.sin(E.ry);
  const polyW = ex.polyW, [bx0, bx1, bz0, bz1] = ex.bb, x0 = bx0 - 0.4, z0 = bz0 - 0.4, nx = Math.ceil((bx1 - x0 + 0.4) / G) + 1, nz = Math.ceil((bz1 - z0 + 0.4) / G) + 1, N = nx * nz;
  if (N > 260000) return null;
  const m = new Uint8Array(N);
  for (let j = 0; j < nz; j++) { for (let i = 0; i < nx; i++) if (pip(polyW, x0 + i * G, z0 + j * G)) m[j * nx + i] = 1; if (j % 24 === 23) yield; }
  // retângulo local (s, t) + folga → caixa girada no mundo; zera as células de dentro
  const carimbo = (mm, r, pad) => { const [cx, cz] = LW((r[0] + r[1]) / 2, (r[2] + r[3]) / 2), hx = (r[1] - r[0]) / 2 + pad, hz = (r[3] - r[2]) / 2 + pad;
    const ex2 = Math.abs(co) * hx + Math.abs(si) * hz, ez = Math.abs(si) * hx + Math.abs(co) * hz;
    const i0 = Math.max(0, Math.floor((cx - ex2 - x0) / G)), i1 = Math.min(nx - 1, Math.ceil((cx + ex2 - x0) / G)), j0 = Math.max(0, Math.floor((cz - ez - z0) / G)), j1 = Math.min(nz - 1, Math.ceil((cz + ez - z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x0 + i * G - cx, dz = z0 + j * G - cz; if (Math.abs(dx * co - dz * si) <= hx && Math.abs(dx * si + dz * co) <= hz) mm[j * nx + i] = 0; } };
  const obb = (cx, cz, hx, hz, a) => { const c2 = Math.cos(a), s2 = Math.sin(a), e1 = Math.abs(c2) * hx + Math.abs(s2) * hz, e2 = Math.abs(s2) * hx + Math.abs(c2) * hz;
    for (let j = Math.max(0, Math.floor((cz - e2 - z0) / G)); j <= Math.min(nz - 1, Math.ceil((cz + e2 - z0) / G)); j++) for (let i = Math.max(0, Math.floor((cx - e1 - x0) / G)); i <= Math.min(nx - 1, Math.ceil((cx + e1 - x0) / G)); i++) {
      const dx = x0 + i * G - cx, dz = z0 + j * G - cz; if (Math.abs(dx * c2 - dz * s2) <= hx && Math.abs(dx * s2 + dz * c2) <= hz) m[j * nx + i] = 0; } };
  if (ex.paredesW) { for (const [cx, cz, hx, hz, an] of ex.paredesW[f] || []) obb(cx, cz, hx + RJ, hz + RJ, an); } else for (const r of d.paredes[f] || []) carimbo(m, r, RJ);
  for (const w of a.divisorias) for (const r of caixasDivisoria(w)) carimbo(m, r, RJ);
  if (chega) carimbo(m, chega.g.placa, RJ);
  if (f === 0) { for (const t of d.mesas) carimbo(m, t.ret, RJ);
    for (const [kx, kz, kr] of ex.caixasW || []) { const c2 = Math.cos(kr), s2 = Math.sin(kr), h = 0.4 + RJ; // caixa do loot: 0,8 m girada (colisor real)
      for (let j = Math.max(0, Math.floor((kz - 1 - z0) / G)); j <= Math.min(nz - 1, Math.ceil((kz + 1 - z0) / G)); j++) for (let i = Math.max(0, Math.floor((kx - 1 - x0) / G)); i <= Math.min(nx - 1, Math.ceil((kx + 1 - x0) / G)); i++) {
        const dx = x0 + i * G - kx, dz = z0 + j * G - kz; if (Math.abs(dx * c2 - dz * s2) <= h && Math.abs(dx * s2 + dz * c2) <= h) m[j * nx + i] = 0; } } }
  if (esc) { for (const r of [esc.g.lance1, esc.g.patamar, esc.g.lance2]) carimbo(m, r, RJ); for (const k of esc.g.blocos) if (k.guarda) carimbo(m, k.r, RJ); }
  const idx = (s, t) => { const [x, z] = LW(s, t), i = Math.round((x - x0) / G), j = Math.round((z - z0) / G); return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1; };
  // inundação com buffers reaproveitados (sem alocar a cada teste: menos coleta de lixo)
  const pilha = new Int32Array(N); let seenA = new Uint8Array(N), seenB = new Uint8Array(N);
  const inunda = (mm, seeds, seen = new Uint8Array(N)) => { let sp = 0; for (const k of seeds) if (k >= 0 && mm[k] && !seen[k]) { seen[k] = 1; pilha[sp++] = k; }
    while (sp) { const k = pilha[--sp], i = k % nx;
      if (i + 1 < nx && mm[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; pilha[sp++] = k + 1; }
      if (i > 0 && mm[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; pilha[sp++] = k - 1; }
      if (k + nx < N && mm[k + nx] && !seen[k + nx]) { seen[k + nx] = 1; pilha[sp++] = k + nx; }
      if (k >= nx && mm[k - nx] && !seen[k - nx]) { seen[k - nx] = 1; pilha[sp++] = k - nx; } }
    return seen; };
  let seeds = [];
  if (f === 0) { for (const p of d.portasExt) if (p.entrada) { const nn = p.lado === 't0' ? [0, 1] : p.lado === 't1' ? [0, -1] : p.lado === 's0' ? [1, 0] : [-1, 0];
      for (let k = -1.2; k <= 1.2001; k += G) { const q = idx(p.s + nn[0] * k, p.tt + nn[1] * k); if (q >= 0 && m[q]) seeds.push(q); } }
    if (!seeds.length) { // porta da rua tampada (parede interna no vão, defeito antigo): célula livre mais perto da porta
      let best = -1, bd = 2.25; for (const p of d.portasExt) if (p.entrada) { const nn = p.lado === 't0' ? [0, 1] : p.lado === 't1' ? [0, -1] : p.lado === 's0' ? [1, 0] : [-1, 0], [px, pz] = LW(p.s + nn[0] * 0.5, p.tt + nn[1] * 0.5);
        for (let k = 0; k < N; k++) if (m[k]) { const dd = (x0 + (k % nx) * G - px) ** 2 + (z0 + Math.floor(k / nx) * G - pz) ** 2; if (dd < bd) { bd = dd; best = k; } } }
      if (best >= 0) seeds.push(best); else for (let k = 0; k < N; k++) if (m[k]) seeds.push(k); } }
  else if (chega) { for (let dt = -0.2; dt <= 0.2001; dt += G) for (let ds = -0.2; ds <= 0.2001; ds += G) { const q = idx(chega.g.saida[0] + ds, chega.g.saida[1] + dt); if (q >= 0 && m[q]) seeds.push(q); } }
  if (!seeds.length) return null;
  yield;
  const R0 = inunda(m, seeds);
  // células alcançadas dentro de um retângulo local
  const conta = (R, r) => { const [cx, cz] = LW((r[0] + r[1]) / 2, (r[2] + r[3]) / 2), hx = (r[1] - r[0]) / 2, hz = (r[3] - r[2]) / 2, ex2 = Math.abs(co) * hx + Math.abs(si) * hz, ez = Math.abs(si) * hx + Math.abs(co) * hz; let n = 0;
    const i0 = Math.max(0, Math.floor((cx - ex2 - x0) / G)), i1 = Math.min(nx - 1, Math.ceil((cx + ex2 - x0) / G)), j0 = Math.max(0, Math.floor((cz - ez - z0) / G)), j1 = Math.min(nz - 1, Math.ceil((cz + ez - z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; if (!R[k]) continue; const dx = x0 + i * G - cx, dz = z0 + j * G - cz; if (Math.abs(dx * co - dz * si) <= hx && Math.abs(dx * si + dz * co) <= hz) n++; }
    return n; };
  const ladoLivre = (R, t) => { const r = t.ret, o = 0.6;
    const fx = t.longoS ? [[r[0] + 0.15, r[1] - 0.15, r[2] - o, r[2] - 0.3], [r[0] + 0.15, r[1] - 0.15, r[3] + 0.3, r[3] + o]] : [[r[0] - o, r[0] - 0.3, r[2] + 0.15, r[3] - 0.15], [r[1] + 0.3, r[1] + o, r[2] + 0.15, r[3] - 0.15]];
    return fx.some(q => conta(R, q) >= 3); };
  const comodos0 = a.comodos.map(c => conta(R0, c.ret) >= 30);
  const mesas0 = f === 0 ? d.mesas.map(t => ladoLivre(R0, t)) : [];
  const qe = esc ? idx(esc.g.entrada[0], esc.g.entrada[1]) : -1;
  const pertoE = (R) => { if (!esc) return true; for (let dt = -0.4; dt <= 0.4001; dt += G) for (let ds = -0.4; ds <= 0.4001; ds += G) { const q = idx(esc.g.entrada[0] + ds, esc.g.entrada[1] + dt); if (q >= 0 && R[q]) return true; } return false; };
  const esc0 = pertoE(R0);
  let atual = m, mmA = new Uint8Array(N), mmB = new Uint8Array(N);
  return {
    aceita(fps) { const mm = mmA; mm.set(atual); for (const r of fps) carimbo(mm, r, PAD_COL);
      seenA.fill(0); const R = inunda(mm, seeds, seenA); let lost = 0; for (let k = 0; k < N; k++) if (R0[k] && mm[k] && !R[k]) lost++;
      if (lost * G * G > LOST_MAX) return false;
      if (a.comodos.some((c, q) => comodos0[q] && conta(R, c.ret) < 30)) return false;
      if (mesas0.some((ok, q) => ok && !ladoLivre(R, d.mesas[q]))) return false;
      if (esc0 && !pertoE(R)) return false;
      this._mm = mm; return true; },
    fixa() { if (this._mm) { const v = atual === m ? mmB : atual; mmA = v; atual = this._mm; this._mm = null; } }, // troca os buffers (o aceito vira o atual)
  };
}

// ------------------------------------------------------------------ receitas por cômodo
const MOBILIAR = {};
const PI = Math.PI;
const lados = (C, ...ls) => C.lados.filter(L => ls.includes(L.lado));
const oposto = { t0: 't1', t1: 't0', s0: 's1', s1: 's0' };

function* quadros(C, n, yMin = 1.3) {
  for (let i = 0; i < n; i++) { const v = Math.floor(C.rnd() * 16), y = yMin + C.rnd() * 0.25, torto = C.saq && C.rnd() < 0.4 ? +((C.rnd() - 0.5) * 0.5).toFixed(3) : 0;
    C.parede('quadro', v, undefined, torto ? { y, roll: torto } : { y }); yield; } // casa saqueada: quadro torto
}
function* cortinas(C, prob) {
  for (const j of C.janelas()) { if (C.rnd() >= prob) continue; const larg = Math.max(0.6, q1(j.larg));
    // parte 3: ~40% das janelas ganham PERSIANA no lugar da cortina; a escolha é por hash da janela (o sorteio C.rnd segue igual)
    const hj = Math.abs(Math.sin(j.c * 12.9898 + j.lado.charCodeAt(0) * 78.233 + j.lado.charCodeAt(1) * 37.7) * 43758.5453) % 1, tipo = hj < 0.4 ? 'persiana' : 'cortina', v = C.v('cortina');
    C.parede(tipo, v, { larg, alt: 1.75 }, { lados: [j.lado], alvo: j.c, y: C.jan[0] - 0.5, ignora: (o) => o.k === 'abertura' && o.y0 > 0 }); yield; }
}
function* ventilador(C, prob) { if (C.temTeto && C.rnd() < prob && C.area >= 6) C.teto('ventilador_teto', C.v('ventilador_teto'), undefined, (C.r[0] + C.r[1]) / 2, (C.r[2] + C.r[3]) / 2);  yield; }
function* tapeteCentro(C, s, t, ry, wMax, dMax) {
  const w = q1(Math.min(wMax, 1.4 + C.rnd() * 1.0)), dd = q1(Math.min(dMax, 1.0 + C.rnd() * 0.6)); if (w < 0.8 || dd < 0.6) return null;
  return C.solto('tapete', C.v('tapete'), { w, d: dd, estampa: Math.floor(C.rnd() * 4) }, s, t, ry, { tapete: true, tentativas: 6, jit: 0.3 }); yield;
}
// ponto à frente de uma peça (no referencial local)
const frente = (it, dist) => [it.s + Math.sin(it.ry) * dist, it.t + Math.cos(it.ry) * dist];
const lado_ = (it, dist) => [it.s + Math.cos(it.ry) * dist, it.t - Math.sin(it.ry) * dist];

MOBILIAR.sala = function* (C, conj) {
  const R = C.rnd, grande = C.area >= 16;
  const sofaT = grande && R() < 0.3 ? 'sofa_l' : 'sofa';
  const sofa = C.parede(sofaT, C.v(sofaT), undefined, { ordem: (L) => -(L.a1 - L.a0) + R() * 2 }); yield;
  let rack = null;
  if (sofa) { rack = C.parede('rack', C.v('rack'), undefined, { lados: [oposto[sofa.L]], alvo: sofa.parede.a }) || C.parede('rack', C.v('rack'), undefined, { lados: [oposto[sofa.L]] }); } yield;
  if (!rack) rack = C.parede('rack', C.v('rack'), undefined, {}); yield;
  if (rack) { const tv = R() < 0.6 ? 'tv_plana' : 'tv_tubo'; C.sobre(tv, C.v(tv), undefined, rack, { x: 0, z: 0 }); } yield;
  if (sofa) { const pc = peca(sofa), dz = pc.caixa.z1 + 0.42, [s, t] = frente(sofa, dz + 0.28);
    const mc = (!conj || C.area > 12) ? C.solto('mesa_centro', C.v('mesa_centro'), undefined, s, t, sofa.ry, { tentativas: 4, jit: 0.15 }) : null; yield;
    if (mc) yield* comidaEstragada(C, [mc], 2);
    const [ts, tt] = frente(sofa, pc.caixa.z1 + 0.75); yield* tapeteCentro(C, ts, tt, sofa.ry, (pc.caixa.x1 - pc.caixa.x0) + 0.4, 1.6); }
  if (R() < 0.4 && !conj) C.parede('poltrona', C.v('poltrona'), undefined, { canto: true }); yield;
  if (R() < 0.5 && !conj) C.parede('estante', C.v('estante'), undefined, {}); yield;
  if (R() < 0.4) C.parede('luminaria_pe', C.v('luminaria_pe'), undefined, { canto: true, afasta: 0.05 }); yield;
  if (R() < 0.5) C.parede('vaso_planta', C.v('vaso_planta'), undefined, { canto: true, afasta: 0.05 }); yield;
  yield* quadros(C, conj ? 1 : 1 + Math.floor(R() * 3), 1.35);
  yield* cortinas(C, 0.55); yield* ventilador(C, 0.6);
};
MOBILIAR.cozinha = function* (C, conj) {
  const R = C.rnd, js = C.janelas();
  let pia = null;
  if (js.length && R() < 0.8) { const j = js[Math.floor(R() * js.length) % js.length]; pia = C.parede('pia_gabinete', C.v('pia_gabinete'), undefined, { lados: [j.lado], alvo: j.c }); } yield;
  if (!pia) pia = C.parede('pia_gabinete', C.v('pia_gabinete'), undefined, {}); yield;
  let fogao = null;
  if (pia) { const pp = peca(pia), pf = gerarPeca('fogao', 0, 'P'), w = (pp.caixa.x1 - pp.caixa.x0) / 2 + (pf.caixa.x1 - pf.caixa.x0) / 2 + 0.04;
    const v = C.v('fogao');
    for (const sg of R() < 0.5 ? [1, -1] : [-1, 1]) { fogao = C.parede('fogao', v, undefined, { lados: [pia.L], alvo: pia.parede.a + sg * w }); if (fogao) break;  yield; }
    if (C.rnd() < 0.7) C.parede('armario_aereo', C.v('armario_aereo'), undefined, { lados: [pia.L], alvo: pia.parede.a, y: 1.5 }) || C.parede('armario_aereo', C.v('armario_aereo'), undefined, { lados: [pia.L], y: 1.5 }); yield;
  }
  if (!fogao) fogao = C.parede('fogao', C.v('fogao'), undefined, {}); yield;
  if (fogao) { if (R() < 0.6) C.sobre('panela', C.v('panela'), undefined, fogao, { z: 0.3 }); yield;
    if (R() < 0.6) { const [s, t] = lado_(fogao, (R() < 0.5 ? 1 : -1) * 0.6); C.solto('botijao', C.v('botijao'), undefined, s, t, fogao.ry, { tentativas: 4, jit: 0.2 }); } yield; }
  C.parede('geladeira', C.v('geladeira'), undefined, { canto: true }); yield;
  const arm = R() < 0.6 && !conj ? C.parede('armario_chao', C.v('armario_chao'), undefined, {}) : null; yield;
  C._coz = { arm, pia };
  if (R() < 0.5) C.sobre('filtro_barro', C.v('filtro_barro'), undefined, arm || pia, { z: 0 }); yield;
  if (R() < 0.5) C.parede('relogio_parede', C.v('relogio_parede'), undefined, { y: 1.85 }); yield;
  if (R() < 0.4) C.parede('calendario', 0, undefined, { y: 1.3 }); yield;
  if (!C.mesas.length && !conj && C.area >= 9 && R() < 0.6) { // copa: mesinha + 2 cadeiras (sem mesa do loot no cômodo)
    const ms = C.solto('mesa_bar', C.v('mesa_bar'), undefined, (C.r[0] + C.r[1]) / 2, (C.r[2] + C.r[3]) / 2, 0, { tentativas: 10, jit: 1.2 }); yield;
    if (ms) for (const a of [0, PI]) { const [s, t] = frente(ms, a ? -0.55 : 0.55); C.tenta1('cadeira', C.v('cadeira'), undefined, s, t, ms.ry + PI - a, { perto: true }); } yield;
    C._coz.mesa = ms; }
  yield* cortinas(C, 0.3);
  yield* comidaEstragada(C, [C._coz.mesa, C._coz.arm, C._coz.pia], 2);
};
// Cidade parte 2 (pedido G): comida estragada de decoração (bacia de pipoca, lata de refrigerante de cola sem marca, prato de arroz e
// feijão) em cima da mesa / bancada. Sorteio próprio pela posição do cômodo (não usa o C.rnd: o resto da casa não muda).
function* comidaEstragada(C, sup, max) {
  const r = rng((Math.round(C.r[0] * 100) * 73856093) ^ (Math.round(C.r[2] * 100) * 19349663) ^ 0x51f0);
  const alvo = sup.find(Boolean); if (!alvo || r() > 0.75) return;
  const tipos = ['pipoca', 'refri', 'prato_comida'], n = 1 + Math.floor(r() * max);
  for (let k = 0; k < n; k++) { C.sobre(tipos[Math.floor(r() * 3) % 3], 0, undefined, alvo, { x: n === 1 ? (r() - 0.5) * 0.6 : (k ? 0.55 : -0.55), z: 0, giro: r() * 6.28 }); yield; }
}
MOBILIAR.sala_cozinha = function* (C) { yield* MOBILIAR.cozinha(C, true); yield* MOBILIAR.sala(C, true); };
MOBILIAR.quarto = function* (C) {
  const R = C.rnd, casal = C.area >= 9 && R() < 0.75;
  const cv = C.v('cama', k => (k % 2 === 0) === casal);
  const cama = C.parede('cama', cv, undefined, { ordem: (L) => L.ab.length + R() * 1.5 }); yield;
  if (cama) {
    const pc = peca(cama), meia = (pc.caixa.x1 - pc.caixa.x0) / 2;
    for (const sg of casal && R() < 0.6 ? [1, -1] : [R() < 0.5 ? 1 : -1]) {
      const cm = C.parede('criado_mudo', C.v('criado_mudo'), undefined, { lados: [cama.L], alvo: cama.parede.a + sg * cama_dir(cama) * (meia + 0.26) }); yield;
      if (cm && R() < 0.7) C.sobre('abajur', C.v('abajur'), undefined, cm, { z: 0 }); yield; }
    if (R() < 0.45) C.parede(R() < 0.5 ? 'crucifixo' : 'quadro', R() < 0.5 ? 0 : Math.floor(R() * 16), undefined, { lados: [cama.L], alvo: cama.parede.a, y: 1.45 }); yield;
    if (R() < 0.5) { const [s, t] = lado_(cama, (R() < 0.5 ? 1 : -1) * (meia + 0.42)); const [s2, t2] = [s + Math.sin(cama.ry) * 0.2, t + Math.cos(cama.ry) * 0.2];
      C.solto('tapete', C.v('tapete'), { w: 0.6, d: 1.3, estampa: Math.floor(R() * 4) }, s2, t2, cama.ry, { tapete: true, tentativas: 3, jit: 0.1 }); yield; }
  }
  C.parede('guarda_roupa', C.v('guarda_roupa'), undefined, { canto: R() < 0.6 }); yield;
  if (R() < 0.5) C.parede('comoda', C.v('comoda'), undefined, {}); yield;
  if (C.area >= 10 && !C.mesas.length && R() < 0.12) C.parede('berco', C.v('berco'), undefined, { canto: true }); yield;
  if (R() < 0.25) C.parede('cadeira', C.v('cadeira'), { roupa: true }, { canto: true, afasta: 0.04 }); yield;
  if (R() < 0.35) yield* quadros(C, 1, 1.4);
  yield* cortinas(C, 0.6); yield* ventilador(C, 0.4);
};
function cama_dir(cama) { return 1; }
MOBILIAR.banheiro = function* (C) {
  const R = C.rnd, r = C.r;
  // box no canto: chuveiro na parede + cortina paralela a 0,9 m; a área do box fica reservada (nada no chão)
  const cantos = [[r[0], r[2], 1, 1], [r[1], r[2], -1, 1], [r[0], r[3], 1, -1], [r[1], r[3], -1, -1]];
  for (const k of C.embaralha([0, 1, 2, 3])) {
    const [cs, ct, ns, nt] = cantos[k], box = [Math.min(cs, cs + ns * 0.9), Math.max(cs, cs + ns * 0.9), Math.min(ct, ct + nt * 0.9), Math.max(ct, ct + nt * 0.9)];
    // reserva: tapete "fantasma" não serve; usa a própria cortina (no chão até 1,9 m) como obstáculo
    const L = C.lados.find(q => q.lado === (nt > 0 ? 't0' : 't1'));
    const ch = C.tenta1('chuveiro', 0, undefined, cs + ns * 0.45, ct + nt * 0.012, nt > 0 ? 0 : PI, { y: 1.95, apoio: 'parede', parede: { lado: L.lado, w: L.w, ext: L.ext, int: L.int } }); yield;
    if (!ch) continue;
    const ok = C.tenta1('cortina_box', C.v('cortina_box'), { larg: 0.8 }, cs + ns * 0.5, ct + nt * 0.9, nt > 0 ? 0 : PI, { y: 0.1, apoio: 'parede', parede: { lado: 'box' } }); yield;
    if (!ok) { C.desfaz(); continue; }
    C.reserva(box, 0, 1.9); // área do box: nada no chão
    break;
  }
  C.parede('vaso_sanitario', C.v('vaso_sanitario'), undefined, {}); yield;
  const pia = C.parede('pia_coluna', C.v('pia_coluna'), undefined, {}); yield;
  if (pia) C.parede('espelho_banheiro', C.v('espelho_banheiro'), undefined, { lados: [pia.L], alvo: pia.parede.a, y: 1.15 }); yield;
  if (R() < 0.5) C.parede('cesto', C.v('cesto'), undefined, { canto: true, afasta: 0.03 }); yield;
  if (pia && R() < 0.6) { const [s, t] = frente(pia, 0.62); C.solto('tapete_banheiro', C.v('tapete_banheiro'), undefined, s, t, pia.ry, { tapete: true, tentativas: 3, jit: 0.1 }); } yield;
};
MOBILIAR.corredor = function* (C) {
  const R = C.rnd, larg = Math.min(C.r[1] - C.r[0], C.r[3] - C.r[2]);
  yield* quadros(C, 1 + Math.floor(R() * 2), 1.4);
  if (larg >= 1.7 && R() < 0.5) C.parede('aparador', C.v('aparador'), undefined, {});
  else if (R() < 0.4) { const curtos = C.lados.filter(L => L.a1 - L.a0 < 1.5).map(L => L.lado); if (curtos.length) C.parede('sapateira', C.v('sapateira'), undefined, { lados: curtos }); } yield;
};
MOBILIAR.servico = function* (C) {
  const R = C.rnd, js = C.janelas();
  let tq = null; if (js.length) { const j = js[0]; tq = C.parede('tanque', C.v('tanque'), undefined, { lados: [j.lado], alvo: j.c }); } yield;
  if (!tq) tq = C.parede('tanque', C.v('tanque'), undefined, { canto: true }); yield;
  if (tq) { const w = 0.65; C.parede('maquina_lavar', C.v('maquina_lavar'), undefined, { lados: [tq.L], alvo: tq.parede.a + w }) || C.parede('maquina_lavar', C.v('maquina_lavar'), undefined, { lados: [tq.L], alvo: tq.parede.a - w }) || C.parede('maquina_lavar', C.v('maquina_lavar'), undefined, {}); }
  else C.parede('maquina_lavar', C.v('maquina_lavar'), undefined, {}); yield;
  if (C.temTeto && R() < 0.7) C.teto('varal_teto', C.v('varal_teto'), undefined, (C.r[0] + C.r[1]) / 2, (C.r[2] + C.r[3]) / 2, { ry: (C.r[1] - C.r[0]) > (C.r[3] - C.r[2]) ? 0 : PI / 2 }); yield;
  if (R() < 0.6) C.parede('balde', C.v('balde'), undefined, { canto: true, afasta: 0.04 }); yield;
  if (R() < 0.6) C.parede('vassoura', C.v('vassoura'), undefined, { canto: true }); yield;
  if (R() < 0.3) C.parede('botijao', C.v('botijao'), undefined, { canto: true }); yield;
};
MOBILIAR.lavabo = MOBILIAR.banheiro;
// ---------- comércio
MOBILIAR.salao = function* (C) {
  const R = C.rnd, tipoLoja = ['mercado', 'bar', 'loja'][Math.floor(R() * 3) % 3];
  const e = C.entrada, perto = (L) => e ? Math.abs(L.fixo - (L.eixo === 's' ? e.tt : e.s)) : 0;
  const balc = C.parede('balcao', C.v('balcao'), undefined, { ordem: (L) => (L.ext === (e && e.lado) ? 1 : 0) + perto(L) * 0.1 }); yield;
  if (balc) C.sobre('caixa_registradora', C.v('caixa_registradora'), undefined, balc, { x: 0.6, z: 0 }); yield;
  if (tipoLoja === 'mercado') {
    for (let k = 0; k < 6; k++) { C.parede('prateleira_aco', C.v('prateleira_aco'), undefined, {}); yield; }
    yield* fileiras(C, 'gondola', 1.5, 8);
    for (let k = 0; k < 2; k++) { C.parede('geladeira_bebidas', C.v('geladeira_bebidas'), undefined, { canto: k === 0 }); yield; }
    C.parede('freezer_horizontal', C.v('freezer_horizontal'), undefined, {}); yield;
  } else if (tipoLoja === 'bar') {
    for (let k = 0; k < 2; k++) { C.parede('geladeira_bebidas', C.v('geladeira_bebidas'), undefined, {}); yield; }
    C.parede('freezer_horizontal', C.v('freezer_horizontal'), undefined, {}); yield;
    const n = Math.min(6, Math.floor(C.area / 9));
    for (let k = 0; k < n; k++) { const s = C.r[0] + 1.2 + R() * (C.r[1] - C.r[0] - 2.4), t = C.r[2] + 1.2 + R() * (C.r[3] - C.r[2] - 2.4);
      const m = C.solto('mesa_bar', C.v('mesa_bar'), undefined, s, t, 0, { tentativas: 6, jit: 1 }); yield;
      if (m) for (const a of [0, PI / 2, PI, -PI / 2]) if (R() < 0.7) { const [ss, tt] = [m.s + Math.sin(a) * 0.55, m.t + Math.cos(a) * 0.55]; C.tenta1('cadeira_plastico', C.v('cadeira_plastico'), undefined, ss, tt, a + PI, { perto: true }); } yield; }
  } else {
    for (let k = 0; k < 8; k++) { C.parede('prateleira_aco', C.v('prateleira_aco'), undefined, {}); yield; }
    for (let k = 0; k < 4; k++) { C.parede('caixa_papelao', C.v('caixa_papelao'), undefined, { canto: true, afasta: 0.05 }); yield; }
  }
  for (let k = 0; k < 2 + Math.floor(R() * 3); k++) { C.parede('cartaz', C.v('cartaz'), undefined, { y: 1.5 + R() * 0.4 }); yield; }
};
MOBILIAR.estoque = function* (C) {
  const R = C.rnd;
  for (let k = 0; k < 6; k++) { C.parede('prateleira_aco', C.v('prateleira_aco'), undefined, {}); yield; }
  for (let k = 0; k < 5; k++) { C.parede(R() < 0.6 ? 'caixa_papelao' : 'tambor', 0, undefined, { canto: true, afasta: 0.05 }); yield; }
  if (C.area > 10) C.parede('palete', C.v('palete'), undefined, {}); yield;
};
MOBILIAR.deposito = MOBILIAR.estoque;
MOBILIAR.galpao = function* (C) {
  const R = C.rnd;
  yield* fileiras(C, 'porta_palete', 2.2, 160);
  for (let k = 0; k < Math.min(40, C.area / 25); k++) { const tp = ['palete', 'tambor', 'caixa_papelao', 'tambor'][Math.floor(R() * 4) % 4]; C.parede(tp, C.v(tp), undefined, { afasta: 0.05 });  yield; }
};
MOBILIAR.igreja = function* (C) {
  const r = C.r, e = C.entrada, ls = C.lados.slice().sort((a, b) => e ? Math.abs(b.fixo - (b.eixo === 's' ? e.tt : e.s)) - Math.abs(a.fixo - (a.eixo === 's' ? e.tt : e.s)) : 0);
  const fundo = ls[0];
  const alt = C.parede('altar', C.v('altar'), undefined, { lados: [fundo.lado], alvo: (fundo.a0 + fundo.a1) / 2 }) || C.parede('altar', C.v('altar'), undefined, { lados: [fundo.lado] }); yield;
  for (const sg of [-1, 1]) { C.parede('vaso_planta', C.v('vaso_planta'), undefined, { lados: [fundo.lado], alvo: (fundo.a0 + fundo.a1) / 2 + sg * 1.6 }); yield; }
  // bancos em fileiras olhando para o altar, corredor central de 1,6 m
  const ry = fundo.ry + PI, along = fundo.eixo, ini = fundo.fixo + fundo.n * 2.6, fim = (fundo.n > 0 ? (along === 's' ? r[3] : r[1]) : (along === 's' ? r[2] : r[0])) - fundo.n * 1.6;
  const meio = (fundo.a0 + fundo.a1) / 2, larg = Math.min(3.0, ((fundo.a1 - fundo.a0) - 1.6) / 2 - 0.6);
  if (larg >= 1.4) for (let p = ini; fundo.n > 0 ? p <= fim : p >= fim; p += fundo.n * 1.05) for (const sg of [-1, 1]) {
    const a = meio + sg * (0.8 + larg / 2), s = along === 's' ? a : p, t = along === 's' ? p : a;
    C.tenta1('banco_igreja', C.v('banco_igreja'), { larg: q1(larg) }, s, t, ry, {}); yield; }
  for (let k = 0; k < 4; k++) { C.parede('quadro', [1, 5, 9, 15][k], undefined, { y: 1.6 }); yield; }
};
MOBILIAR.escola = function* (C) {
  const r = C.r, ls = C.lados.slice().sort((a, b) => (b.a1 - b.a0) - (a.a1 - a.a0)); const L = ls.find(q => !q.ab.some(x => x[2] < 1)) || ls[0];
  C.parede('quadro_negro', C.v('quadro_negro'), undefined, { lados: [L.lado], alvo: (L.a0 + L.a1) / 2, y: 0.85 }); yield;
  const ry = L.ry, along = L.eixo, ini = L.fixo + L.n * 2.2, fim = (L.n > 0 ? (along === 's' ? r[3] : r[1]) : (along === 's' ? r[2] : r[0])) - L.n * 1.2;
  let n = 0; const meio = (L.a0 + L.a1) / 2, larg = Math.min(L.a1 - L.a0 - 1.8, 7.7);
  for (let p = ini, fil = 0; (L.n > 0 ? p <= fim : p >= fim) && fil < 6; p += L.n * 1.25, fil++) for (let a = meio - larg / 2; a <= meio + larg / 2 + 1e-6 && n < 42; a += 1.1) {
    const s = along === 's' ? a : p, t = along === 's' ? p : a; if (C.tenta1('carteira_escolar', C.v('carteira_escolar'), undefined, s, t, ry + PI, {})) n++; yield; }
  C.parede('cartaz', C.v('cartaz'), undefined, { y: 1.5 }); yield;
};
MOBILIAR.atendimento = function* (C) {
  const R = C.rnd;
  C.parede('balcao', C.v('balcao'), undefined, {}); yield;
  for (let k = 0; k < 3; k++) { C.parede('prateleira_aco', C.v('prateleira_aco'), undefined, {}); yield; }
  for (let k = 0; k < 6; k++) { C.parede('cadeira_plastico', C.v('cadeira_plastico'), undefined, { afasta: 0.05 }); yield; }
  for (let k = 0; k < 2; k++) { C.parede('cartaz', C.v('cartaz'), undefined, { y: 1.5 + R() * 0.3 }); yield; }
  yield* quadros(C, 1, 1.5);
};
MOBILIAR.arquibancada = function* (C) {
  const R = C.rnd;
  for (let k = 0; k < Math.min(6, C.area / 60); k++) { const s = C.r[0] + 1 + R() * (C.r[1] - C.r[0] - 2), t = C.r[2] + 1 + R() * (C.r[3] - C.r[2] - 2); C.solto('entulho', C.v('entulho'), undefined, s, t, R() * 6.28, { tentativas: 3 });  yield; }
};
MOBILIAR.portaria = function* (C) {
  const R = C.rnd;
  const bal = C.parede('balcao', C.v('balcao'), { portaria: true }, {}); yield;
  C.parede('caixas_correio', 0, undefined, { y: 1.1 }); yield;
  C.parede('porta_elevador', 0, undefined, { y: 0 }); yield;
  const sofa = C.parede('sofa', C.v('sofa'), undefined, {}); yield;
  for (let k = 0; k < 2; k++) { C.parede('vaso_planta', C.v('vaso_planta'), undefined, { canto: true, afasta: 0.05 }); yield; }
  if (sofa) { const pc = peca(sofa), [s, t] = frente(sofa, pc.caixa.z1 + 0.7); yield* tapeteCentro(C, s, t, sofa.ry, 2.2, 1.4); }
  yield* quadros(C, 1 + Math.floor(R() * 2), 1.5);
  if (bal && R() < 0.5) C.sobre('tv_tubo', C.v('tv_tubo'), undefined, bal, { x: -0.6, z: 0 }); yield;
};
MOBILIAR.sala_ = MOBILIAR.sala;
MOBILIAR.salao_ = MOBILIAR.salao;

// fileiras de uma peça grande no meio do cômodo (gôndolas, porta-paletes), com corredores; ry alinhado ao eixo maior
function* fileiras(C, tipo, corredor, max) {
  const r = C.r, S = r[1] - r[0], T = r[3] - r[2], aoLongoS = S >= T;
  const pc = gerarPeca(tipo, 0, 'P'), w = pc.caixa.x1 - pc.caixa.x0, dd = pc.caixa.z1 - pc.caixa.z0;
  const v = C.v(tipo); let n = 0;
  // duas costas com costas (ry 0 e π) por fileira dupla
  const passo = 2 * dd + corredor;
  const c0 = (aoLongoS ? r[2] : r[0]) + 1.6 + dd, c1 = (aoLongoS ? r[3] : r[1]) - 1.6 - dd;
  const a0 = (aoLongoS ? r[0] : r[2]) + 1.8 + w / 2, a1 = (aoLongoS ? r[1] : r[3]) - 1.8 - w / 2;
  for (let c = c0; c <= c1 && n < max; c += passo) for (const lado of [-1, 1]) for (let a = a0; a <= a1 && n < max; a += w + 0.04) {
    const cc = c + lado * dd / 2, ry = aoLongoS ? (lado < 0 ? PI : 0) : (lado < 0 ? -PI / 2 : PI / 2);
    const s = aoLongoS ? a : cc, t = aoLongoS ? cc : a;
    if (C.tenta1(tipo, v, undefined, s, t, ry, {})) n++; yield;
  }
  return n;
}

// cadeiras em volta da mesa do loot: nos lados curtos e, às vezes, num lado longo (nunca nos dois); quarto = 1 cadeira (escrivaninha)
function* cadeirasMesa(C, t, tipo) {
  const R = C.rnd, r = t.ret, cs = (r[0] + r[1]) / 2, ct = (r[2] + r[3]) / 2, ls = t.longoS;
  const lenL = ls ? r[1] - r[0] : r[3] - r[2], lenC = ls ? r[3] - r[2] : r[1] - r[0];
  const pos = [];
  // lados curtos: cadeira olhando para a mesa
  for (const sg of [-1, 1]) pos.push(ls ? [cs + sg * (lenL / 2 + 0.3), ct, sg > 0 ? -PI / 2 : PI / 2] : [cs, ct + sg * (lenL / 2 + 0.3), sg > 0 ? PI : 0]);
  const longo = R() < 0.5 ? -1 : 1;
  if (lenL >= 1.1 && R() < 0.6) for (const u of [-0.28, 0.28]) pos.push(ls ? [cs + u * lenL / 1.2, ct + longo * (lenC / 2 + 0.3), longo > 0 ? PI : 0] : [cs + longo * (lenC / 2 + 0.3), ct + u * lenL / 1.2, longo > 0 ? -PI / 2 : PI / 2]);
  let n = tipo === 'quarto' ? 1 : 2 + Math.floor(R() * 3);
  const v = C.v('cadeira');
  for (const [s, tt, ry] of pos) { if (n <= 0) break;
    const tomb = C.saq && R() < 0.35;
    const it = tomb ? C.tenta1('cadeira', v, undefined, s + Math.sin(ry) * -0.3, tt + Math.cos(ry) * -0.3, ry + (R() - 0.5) * 0.8, { tomb: -PI / 2, perto: true })
      : C.tenta1('cadeira', v, undefined, s, tt, ry + (R() - 0.5) * 0.3, { perto: true }); yield;
    if (it) n--; }
}
// bagunça moderada: papéis no chão (casa velha/saqueada), cadeira tombada solta (saqueada)
function* baguncaComodo(C) {
  const R = C.rnd, r = C.r;
  const nPap = C.saq ? 2 + Math.floor(R() * 5) : (R() < 0.25 ? 1 + Math.floor(R() * 2) : 0);
  for (let k = 0; k < nPap; k++) { C.tenta1('papel', Math.floor(R() * 4), undefined, r[0] + 0.3 + R() * (r[1] - r[0] - 0.6), r[2] + 0.3 + R() * (r[3] - r[2] - 0.6), R() * 6.28, { tapete: true }); yield; }
  if (C.saq && (C.tipo === 'sala' || C.tipo === 'cozinha' || C.tipo === 'quarto') && R() < 0.35)
    C.solto('cadeira', C.v('cadeira'), undefined, r[0] + 0.6 + R() * (r[1] - r[0] - 1.2), r[2] + 0.6 + R() * (r[3] - r[2] - 1.2), R() * 6.28, { tomb: -PI / 2, tentativas: 4 }); yield;
}
