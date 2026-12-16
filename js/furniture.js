// Móveis: mesas dentro das casas (Etapa 1: sem itens).
// Posição sorteada por prédio com semente própria (não usa o sorteio das casas, então a cidade não muda)
// e validada em 2D: inteira dentro do prédio, sem encostar em paredes, portas (vão + área de passagem),
// caixas, árvores ou outras mesas.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COLLIDERS } from './houses.js';

export const TABLE = { big: [1.2, 0.7], small: [0.9, 0.6], floorY: 0.10, h: 0.74 }; // tampo em floorY + h
// Versão das mesas (Etapa 6, mapa v2): muda quando a regra de posição/quantidade muda. O save grava este valor; save de
// outra versão perde o registro do loot das mesas (o id prédio×8+n passaria a apontar para outra mesa).
// v11 = 1–3 mesas (Etapa 1); v13 = prédios reais do Overture e quantidade pela área (tablesWanted).
export const MESAS_VERSAO = 'v13';
// quantas mesas o térreo pede, pela área da pegada (m²). Máximo 6 (o id da mesa reserva 8 por prédio).
export function tablesWanted(area) { return area < 60 ? 1 : area < 150 ? 2 : area < 400 ? 3 : area < 1000 ? 4 : area < 2000 ? 5 : 6; }
const CLEAR = 0.3; // folga mínima em volta (m)

function drain(it) { let r; do r = it.next(); while (!r.done); return r.value; }
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function pip(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
const yawOf = (q) => 2 * Math.atan2(q.y, q.w);
// caixa 2D orientada: centro, meias-medidas e ângulo (mesma convenção de rotação Y do three.js)
export function obb(cx, cz, hx, hz, a) { const c = Math.cos(a), s = Math.sin(a); return { cx, cz, hx, hz, ax: [c, -s], az: [s, c] }; }
function proj(o, ax) { return o.hx * Math.abs(o.ax[0] * ax[0] + o.ax[1] * ax[1]) + o.hz * Math.abs(o.az[0] * ax[0] + o.az[1] * ax[1]); }
export function overlap(A, B) {
  const dx = B.cx - A.cx, dz = B.cz - A.cz;
  for (const ax of [A.ax, A.az, B.ax, B.az]) if (Math.abs(dx * ax[0] + dz * ax[1]) > proj(A, ax) + proj(B, ax)) return false;
  return true;
}
export function corners(o, pad = 0) {
  const out = []; for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const hx = (o.hx + pad) * sx, hz = (o.hz + pad) * sz; out.push([o.cx + o.ax[0] * hx + o.az[0] * hz, o.cz + o.ax[1] * hx + o.az[1] * hz]); }
  return out;
}

// obstáculos do térreo de um prédio (paredes, muro, parede interna), áreas de porta, caixas e árvores próximas
export function obstaclesFor(world, b) {
  const walls = [], doors = [];
  for (const ch0 of b.cell.chunks) {
    const ch = ch0.mesa ? { ...ch0, ...ch0.mesa } : ch0; // destroco-v1: painel interno cortado na porta externa — mesas usam o painel original (não mudam)
    if (ch.b !== b.id || ch.kind !== 0 || ch.y - ch.sy / 2 > 1.2) continue;
    const a = yawOf(ch.q);
    walls.push(obb(ch.x, ch.z, ch.sx / 2, ch.sz / 2, a));
    if (ch.t === 'door' || ch.t === 'roll') doors.push(obb(ch.x, ch.z, ch.sx / 2 + 0.25, ch.sz / 2 + 1.2, a)); // vão + passagem dos dois lados
  }
  // mapa v2 (prédios reais encostados): a passagem da porta do VIZINHO também não pode ser bloqueada
  const [bx0, bx1, bz0, bz1] = b.bb;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const X = b.cell.cx + dx, Z = b.cell.cz + dz; if (X < 0 || Z < 0 || X >= world.NX || Z >= world.NZ) continue;
    for (const ch0 of world.cells[Z * world.NX + X].chunks) {
      const ch = ch0.mesa ? { ...ch0, ...ch0.mesa } : ch0; // destroco-v1: painel interno cortado na porta externa — mesas usam o painel original (não mudam)
      if (ch.b === b.id || (ch.t !== 'door' && ch.t !== 'roll') || ch.y - ch.sy / 2 > 1.2) continue;
      if (ch.x < bx0 - 3 || ch.x > bx1 + 3 || ch.z < bz0 - 3 || ch.z > bz1 + 3) continue;
      doors.push(obb(ch.x, ch.z, ch.sx / 2 + 0.25, ch.sz / 2 + 1.2, yawOf(ch.q)));
    }
  }
  const crates = b.cell.crates.filter(k => k.b === b.id).map(k => obb(k.x, k.z, 0.4, 0.4, k.ry));
  const [x0, x1, z0, z1] = b.bb, trees = [];
  for (const t of b.cell.trees || []) if (t.x > x0 - 2 && t.x < x1 + 2 && t.z > z0 - 2 && t.z < z1 + 2) trees.push(obb(t.x, t.z, 0.5, 0.5, 0));
  return { walls, doors, crates, trees };
}

export function tableFits(o, b, ob, others, clear = CLEAR) {
  for (const [x, z] of corners(o, clear)) if (!pip(x, z, b.poly)) return false; // inteira dentro, com folga
  const grown = { ...o, hx: o.hx + clear, hz: o.hz + clear };
  for (const L of [ob.walls, ob.crates, ob.trees, others]) for (const w of L) if (overlap(grown, w)) return false;
  for (const d of ob.doors) if (overlap(o, d)) return false;
  return true;
}

// ---------------------------------------------------------------- circulação
// Grade de 0,2 m do térreo. Bloqueado = fora do prédio ou dentro dos colisores reais das paredes (inclui muros e
// o entorno dos vãos), aumentados pelo raio do jogador. Vãos de porta ficam livres (a folha abre).
// Uma mesa só é aceita se tudo o que já era alcançável a partir das portas continuar alcançável
// (descontando o lugar da própria mesa): nenhuma mesa cria canto inacessível.
const G = 0.2, RAD = 0.33, LOST_MAX = 0.1; // m²: menos que o espaço de um pé
export function circulationGrid(b) { return drain(circulationGridGen(b)); }
// versão que pode ser pausada (yield) entre partes: a geração em segundo plano respeita o prazo do quadro (sem pico)
export function* circulationGridGen(b) {
  const [bx0, bx1, bz0, bz1] = b.bb, x0 = bx0 - 0.4, z0 = bz0 - 0.4;
  const nx = Math.ceil((bx1 - x0 + 0.4) / G) + 1, nz = Math.ceil((bz1 - z0 + 0.4) / G) + 1;
  if (nx * nz > 600000) return null;
  const free = new Uint8Array(nx * nz), poly = b.poly;
  // dentro do polígono, por linha (varredura)
  for (let j = 0; j < nz; j++) { const z = z0 + j * G, xs = [];
    for (let i = 0, k = poly.length - 1; i < poly.length; k = i++) { const a = poly[i], c = poly[k]; if ((a[1] > z) !== (c[1] > z)) xs.push(a[0] + (z - a[1]) * (c[0] - a[0]) / (c[1] - a[1])); }
    xs.sort((a, c) => a - c);
    for (let q = 0; q + 1 < xs.length; q += 2) { const i0 = Math.max(0, Math.ceil((xs[q] - x0) / G)), i1 = Math.min(nx - 1, Math.floor((xs[q + 1] - x0) / G)); for (let i = i0; i <= i1; i++) free[j * nx + i] = 1; }
    if ((j & 63) === 63) yield; }
  const stamp = (mask, cx, cz, hx, hz, a, pad) => { const c = Math.cos(a), sn = Math.sin(a), ex = Math.abs(c) * (hx + pad) + Math.abs(sn) * (hz + pad), ez = Math.abs(sn) * (hx + pad) + Math.abs(c) * (hz + pad);
    const i0 = Math.max(0, Math.floor((cx - ex - x0) / G)), i1 = Math.min(nx - 1, Math.ceil((cx + ex - x0) / G)), j0 = Math.max(0, Math.floor((cz - ez - z0) / G)), j1 = Math.min(nz - 1, Math.ceil((cz + ez - z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const dx = x0 + i * G - cx, dz = z0 + j * G - cz; if (Math.abs(dx * c - dz * sn) <= hx + pad && Math.abs(dx * sn + dz * c) <= hz + pad) mask[j * nx + i] = 0; } };
  const seeds = []; let nch = 0;
  for (const ch0 of b.cell.chunks) {
    const ch = ch0.mesa ? { ...ch0, ...ch0.mesa } : ch0; // destroco-v1: painel interno cortado na porta externa — mesas usam o painel original (não mudam)
    if (ch.b !== b.id || ch.kind !== 0) continue;
    if ((++nch & 31) === 0) yield;
    const a = yawOf(ch.q), c = Math.cos(a), sn = Math.sin(a);
    for (const [ux, uy, uz, hx, hy, hz] of COLLIDERS[ch.t] || [[0, 0, 0, 0.5, 0.5, 0.5]]) {
      if (ch.y + (uy - hy) * ch.sy > 1.7) continue; // acima da cabeça: não atrapalha a passagem
      const lx = ux * ch.sx, lz = uz * ch.sz;
      stamp(free, ch.x + lx * c + lz * sn, ch.z - lx * sn + lz * c, hx * ch.sx, hz * ch.sz, a, RAD);
    }
    // entradas: só portas externas (as internas fazem parte da circulação); pontos ao longo da normal, no meio do vão
    if (ch.t === 'door' && !ch.inner) for (let d = -1.2; d <= 1.2001; d += G / 2) seeds.push([ch.x + sn * d, ch.z + c * d]);
  }
  const idx = (x, z) => { const i = Math.round((x - x0) / G), j = Math.round((z - z0) / G); return i >= 0 && j >= 0 && i < nx && j < nz ? j * nx + i : -1; };
  const flood = (mask) => drain(floodGen(mask));
  const floodGen = function* (mask) { const seen = new Uint8Array(nx * nz), st = []; let n = 0;
    for (const k of seedCells) if (mask[k] && !seen[k]) { seen[k] = 1; st.push(k); }
    while (st.length) { const k = st.pop(), i = k % nx; if ((++n & 8191) === 0) yield;
      if (i + 1 < nx && mask[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; st.push(k + 1); }
      if (i > 0 && mask[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; st.push(k - 1); }
      if (k + nx < nx * nz && mask[k + nx] && !seen[k + nx]) { seen[k + nx] = 1; st.push(k + nx); }
      if (k - nx >= 0 && mask[k - nx] && !seen[k - nx]) { seen[k - nx] = 1; st.push(k - nx); } }
    return seen; };
  let seedCells = [...new Set(seeds.map(([x, z]) => idx(x, z)).filter(k => k >= 0 && free[k]))];
  let fallback = false;
  if (!seedCells.length) { // porta sem passagem útil: usa a maior área livre do térreo (nunca pula a verificação)
    const lab = new Int32Array(nx * nz).fill(-1); let bestN = 0, bestK = -1, id = 0;
    for (let k0 = 0; k0 < nx * nz; k0++) { if (!free[k0] || lab[k0] >= 0) continue; const st = [k0]; lab[k0] = id; let n = 0;
      while (st.length) { const k = st.pop(), i = k % nx; n++; if ((n & 4095) === 0) yield; for (const kk of [i + 1 < nx ? k + 1 : -1, i > 0 ? k - 1 : -1, k + nx < nx * nz ? k + nx : -1, k - nx]) if (kk >= 0 && free[kk] && lab[kk] < 0) { lab[kk] = id; st.push(kk); } }
      if (n > bestN) { bestN = n; bestK = k0; } id++; yield; }
    if (bestK >= 0) { seedCells = [bestK]; fallback = true; }
  }
  yield; const R0 = yield* floodGen(free); yield;
  let base = 0; for (let k = 0; k < R0.length; k++) base += R0[k];
  // área (m²) que era alcançável e deixa de ser com estas mesas (sem contar o lugar delas)
  const lostWith = (tables) => { const m = free.slice(); for (const o of tables) stamp(m, o.cx, o.cz, o.hx, o.hz, Math.atan2(-o.ax[1], o.ax[0]), RAD);
    const R = flood(m); let lost = 0; for (let k = 0; k < m.length; k++) if (R0[k] && m[k] && !R[k]) lost++; return lost * G * G; };
  // verificação incremental: "cur" já tem as mesas aceitas. A mesa nova só isola alguma área se separar as células
  // livres que encostam nela; basta conferir se todas continuam ligadas entre si (busca que para ao achar todas).
  const cur = free.slice(), mark = new Uint32Array(nx * nz); let stampId = 0, lostCells = 0;
  const stampList = (o) => { const a = Math.atan2(-o.ax[1], o.ax[0]), c = Math.cos(a), sn = Math.sin(a), ex = Math.abs(c) * (o.hx + RAD) + Math.abs(sn) * (o.hz + RAD), ez = Math.abs(sn) * (o.hx + RAD) + Math.abs(c) * (o.hz + RAD), out = [];
    const i0 = Math.max(0, Math.floor((o.cx - ex - x0) / G)), i1 = Math.min(nx - 1, Math.ceil((o.cx + ex - x0) / G)), j0 = Math.max(0, Math.floor((o.cz - ez - z0) / G)), j1 = Math.min(nz - 1, Math.ceil((o.cz + ez - z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = j * nx + i; if (!cur[k]) continue; const dx = x0 + i * G - o.cx, dz = z0 + j * G - o.cz; if (Math.abs(dx * c - dz * sn) <= o.hx + RAD && Math.abs(dx * sn + dz * c) <= o.hz + RAD) out.push(k); }
    return out; };
  const commit = (o) => { for (const k of stampList(o)) cur[k] = 0; };
  const tryAdd = (o) => drain(tryAddGen(o));
  const tryAddGen = function* (o) {
    if (base === 0) { commit(o); return true; }
    const cells = stampList(o); for (const k of cells) cur[k] = 0;
    stampId++; const bnd = [];
    for (const k of cells) { const i = k % nx; for (const kk of [i + 1 < nx ? k + 1 : -1, i > 0 ? k - 1 : -1, k + nx < nx * nz ? k + nx : -1, k - nx]) if (kk >= 0 && cur[kk] && R0[kk] && mark[kk] !== stampId) { mark[kk] = stampId; bnd.push(kk); } }
    if (bnd.length <= 1) return true;
    // busca a partir da primeira célula da borda; para quando encontrar todas
    stampId++; const want = stampId; for (const k of bnd) mark[k] = want; stampId++; const seen = stampId;
    let found = 1; mark[bnd[0]] = seen; const st = [bnd[0]];
    let pops = 0;
    while (st.length && found < bnd.length) { const k = st.pop(), i = k % nx; if ((++pops & 4095) === 0) yield;
      for (const kk of [i + 1 < nx ? k + 1 : -1, i > 0 ? k - 1 : -1, k + nx < nx * nz ? k + nx : -1, k - nx]) { if (kk < 0 || !cur[kk]) continue; const mk = mark[kk]; if (mk === seen) continue; if (mk === want) found++; mark[kk] = seen; st.push(kk); } }
    if (found >= bnd.length) return true;
    // sobrou parte da borda separada: tolera só pedaços menores que LOST_MAX (ruído da grade, não cabe o jogador)
    // soma de todos os pedaços separados no prédio (desta mesa + anteriores) precisa ficar abaixo de LOST_MAX
    const cap = Math.floor(LOST_MAX / (G * G)) - lostCells; stampId++; const sm = stampId; let n = 0;
    for (const k0 of bnd) { if (mark[k0] === seen || mark[k0] === sm) continue; const q = [k0]; mark[k0] = sm;
      while (q.length && n <= cap) { const k = q.pop(), i = k % nx; n++; if ((++pops & 4095) === 0) yield; for (const kk of [i + 1 < nx ? k + 1 : -1, i > 0 ? k - 1 : -1, k + nx < nx * nz ? k + nx : -1, k - nx]) if (kk >= 0 && cur[kk] && mark[kk] !== sm && mark[kk] !== seen) { mark[kk] = sm; q.push(kk); } }
      if (n > cap) break; }
    if (n <= cap) { lostCells += n; return true; }
    for (const k of cells) cur[k] = 1; // recusa: desfaz
    return false; };
  return { nx, nz, base, seeds: seedCells.length, fallback, lostWith, commit, tryAdd, tryAddGen, ok: (tables) => base === 0 || lostWith(tables) < LOST_MAX };
}

// sorteia e valida as mesas de um prédio; devolve [{ x, z, ry, w, d }]
export function placeTables(world, b, info) { return drain(placeTablesGen(world, b, info)); }
// gerador: pausa entre tentativas e dentro da grade de circulação; o resultado é idêntico ao da versão de uma vez só
export function* placeTablesGen(world, b, info) {
  if (!b.floorTiles || !b.floorTiles.length) return [];
  const rnd = rng(0x9e3779b1 ^ (b.id * 2654435761));
  const want = tablesWanted(info.area);
  const ob = obstaclesFor(world, b), out = [], placed = [];
  let circ; const getCirc = function* () { if (circ === undefined) { circ = yield* circulationGridGen(b); b._circ = circ ? { base: circ.base, seeds: circ.seeds, fallback: circ.fallback } : null; if (circ) for (const q of placed) circ.commit(q); } return circ; };
  // com folga livre de 2×raio do jogador até paredes, muros, caixas, árvores, outras mesas e o contorno, o espaço livre
  // contorna a mesa: ela não pode isolar nenhuma área. Só os candidatos perto de algo passam pela grade completa.
  const roomy = (o) => tableFits(o, b, ob, placed, 2 * RAD + 0.25); // + uma célula de margem
  const axis = Math.atan2(-info.uz, info.ux);
  const tryPlace = function* (size, tries, clear) {
    const [w, d] = size;
    for (let k = 0; k < tries; k++) {
      yield;
      const s = info.s0 + 0.6 + rnd() * Math.max(0.01, info.s1 - info.s0 - 1.2), t = info.t0 + 0.6 + rnd() * Math.max(0.01, info.t1 - info.t0 - 1.2);
      const x = s * info.ux + t * info.vx, z = s * info.uz + t * info.vz;
      const ry = axis + (rnd() < 0.5 ? 0 : Math.PI / 2);
      const o = obb(x, z, w / 2, d / 2, ry);
      if (!tableFits(o, b, ob, placed, clear)) continue;
      if (roomy(o)) { if (circ) circ.commit(o); }
      else { const c = yield* getCirc(); if (c && !(yield* c.tryAddGen(o))) { b._circRej = (b._circRej || 0) + 1; continue; } } // criaria canto inacessível
      placed.push(o); out.push({ x, z, ry, w, d });
      return true;
    }
    return false;
  };
  for (let n = 0; n < want; n++) if (!(yield* tryPlace(TABLE.big, 40, CLEAR))) break;
  if (!out.length) (yield* tryPlace(TABLE.big, 80, CLEAR)) || (yield* tryPlace(TABLE.small, 160, 0.22)) || (yield* tryPlace(TABLE.small, 200, 0.12));
  return out;
}

// geometria única da mesa (tampo + 4 pés) com cores por vértice; medidas da mesa grande, escalada por instância
let _geo = null;
export function tableGeometry() {
  if (_geo) return _geo;
  const [w, d] = TABLE.big, H = TABLE.h, top = 0.05, leg = 0.06, col = new THREE.Color();
  const parts = [[w, top, d, 0, H - top / 2, 0, 0x7a5233]];
  for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) parts.push([leg, H - top, leg, lx * (w / 2 - 0.07), (H - top) / 2, lz * (d / 2 - 0.07), 0x5e3f27]);
  _geo = mergeGeometries(parts.map(([sx, sy, sz, x, y, z, c]) => { const g = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z); col.set(c); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }));
  return _geo;
}
