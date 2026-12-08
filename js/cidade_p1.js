// Cidade · parte 1 — o abrigo de ônibus da praça, o ônibus parado e ~36 m de rua e calçada em volta, com modelos do Meshy
// (tools/cidade/preparar.py: medida real, frente em +z, UV já no atlas game/tex/cidade/cidade_p1[_leve].webp).
// Leve: modelos ≤ 400 triângulos e atlas 1024 × 512 (células de 256); Médio/Alto: ≤ 1.500 triângulos e atlas 2048 × 1024 (512).
// Desenho: 2 malhas fundidas na praça (praca.js): 'cidade' (modelos + meio-fio, opaca, faz sombra no Médio/Alto) e
// 'cidade_chao' (calçada de placas, sarjeta, manchas, "ÔNIBUS" pintado; transparente, polygonOffset mais forte que o do asfalto).
// Quebra: abrigo, ônibus, bocas de lobo, tampas, lixeiras e entulho são objetos do registro 'praca' (praca.obj / quebrar) com
// colisores simples em caixa/cilindro; a faixa de vértices do modelo na malha 'cidade' é zerada ao quebrar (como o resto da praça).
// Sem os arquivos (falha de rede), a praça volta ao abrigo e ao ônibus procedurais de antes.
import * as THREE from 'three';

export const MODELOS_CIDADE = ['abrigo', 'onibus', 'bueiro', 'tampa', 'lixeira', 'entulho'];
// Cidade parte 2 (praça): lixeiras, quiosque por partes, parquinho e comida das mesas (tools/cidade/preparar_p2.py, células 8–19)
export const MODELOS_PRACA = ['conteiner', 'lixeira_madeira', 'telhado', 'balcao', 'mesa', 'guarda', 'escorregador', 'casinha', 'floreira',
  'balanco', 'giragira', 'gangorra', 'comida_pipoca', 'comida_refri', 'comida_prato'];
let DADOS = null; // { nivel, img, m: { nome: { P, N, U, I } } }

export function base64ParaBuffer(txt) { const s = atob(txt.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }
export function lerGLB(buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('cidade: não é GLB');
  const jl = dv.getUint32(12, true), j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl))), bin = 20 + jl + 8;
  const acc = (i) => { const a = j.accessors[i], bv = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], o = bin + (bv.byteOffset || 0) + (a.byteOffset || 0);
    return new T(buf.slice(o, o + a.count * n * T.BYTES_PER_ELEMENT)); };
  const pr = j.meshes[0].primitives[0];
  return { P: acc(pr.attributes.POSITION), N: acc(pr.attributes.NORMAL), U: acc(pr.attributes.TEXCOORD_0), I: acc(pr.indices) };
}
// baixa os modelos do nível escolhido (Leve = _leve) e o atlas; chamado antes de montar o jogo (main.js). Falhou → DADOS = null.
export async function carregarCidade(nivel) {
  const suf = nivel === 0 ? '_leve' : '';
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `tex/cidade/cidade_p1${suf}.webp`; });
    const m = {};
    await Promise.all(MODELOS_CIDADE.map(async (n) => { m[n] = lerGLB(base64ParaBuffer(await fetch(`models/cidade/${n}${suf}.glb.txt`).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }))); }));
    // parte 2: cada modelo que faltar só faz aquela peça voltar ao procedural
    await Promise.all(MODELOS_PRACA.map(async (n) => { try { m[n] = lerGLB(base64ParaBuffer(await fetch(`models/cidade/${n}${suf}.glb.txt`).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }))); } catch (e) { console.warn('cidade parte 2: sem', n); } }));
    DADOS = { nivel, img, m };
  } catch (e) { console.warn('cidade parte 1: modelos indisponíveis, abrigo procedural', e); DADOS = null; }
  return !!DADOS;
}
export const cidadeCarregada = () => !!DADOS;
export const temModelo = (n) => !!(DADOS && DADOS.m[n]);
// caixa do modelo (m): [x0, y0, z0, x1, y1, z1]; topo(n, r): maior y dos vértices a menos de r do eixo (tampo da mesa)
export function caixaModelo(n) { const P = DADOS.m[n].P; const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (let k = 0; k < P.length; k += 3) for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], P[k + j]); b[j + 3] = Math.max(b[j + 3], P[k + j]); } return b; }
export function topoModelo(n, r) { const P = DADOS.m[n].P; let y = 0; for (let k = 0; k < P.length; k += 3) if (Math.abs(P[k]) < r && Math.abs(P[k + 2]) < r) y = Math.max(y, P[k + 1]); return y; }

// células do atlas (4 × 5 desde a parte 2; as 8 primeiras = parte 1), em coordenadas de textura (v = 1 em cima); borda de 1/64 da célula
const COLS = 4, ROWS = 5, PADF = 1 / 64;
function cel(i, meia) {
  let x0 = (i % COLS) / COLS, y0 = Math.floor(i / COLS) / ROWS, w = 1 / COLS, h = 1 / ROWS; // y0 a partir do topo
  if (meia === 'baixo-esq') { y0 += h / 2; w /= 2; h /= 2; } else if (meia === 'baixo-dir') { x0 += w / 2; y0 += h / 2; w /= 2; h /= 2; }
  else if (meia && meia.q !== undefined) { x0 += (meia.q % 2) * w / 2; y0 += (meia.q >> 1) * h / 2; w /= 2; h /= 2; } // quadrante das manchas
  const px = PADF / COLS * (meia ? 2 : 1), py = PADF / ROWS * (meia ? 2 : 1);
  return [x0 + px, 1 - (y0 + h) + py, x0 + w - px, 1 - y0 - py]; // [u0, v0, u1, v1]
}
const C_CALCADA = cel(6), C_CONCRETO = cel(3, 'baixo-esq'), C_ONIBUS = cel(3, 'baixo-dir');
const C_MANCHA = { oleo: cel(7, { q: 0 }), racha: cel(7, { q: 1 }), remendo: cel(7, { q: 2 }), molhado: cel(7, { q: 3 }) };

// construtor simples (mesma interface de geo() do Kit da praça)
export class Malha {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; }
  get nv() { return this.p.length / 3; }
  quad(a, b, c, d, nrm, uv, col) { // a b c d no sentido anti-horário visto do lado da normal
    const base = this.nv; for (const [k, q] of [a, b, c, d].entries()) { this.p.push(q[0], q[1], q[2]); this.n.push(nrm[0], nrm[1], nrm[2]); this.uv.push(uv[k][0], uv[k][1]); this.c.push(col[0], col[1], col[2]); }
    this.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox(); return g;
  }
}

const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const Y_RUA = { motorway: 0.06, trunk: 0.06, primary: 0.055, secondary: 0.05, tertiary: 0.045 }; // = roads.js yOf
const CURB = 0.15, SW = 2.4; // = roads.js

// coloca o modelo `nome` com a matriz M e a cor de vértice col (multiplica a textura)
export function modelo(mod, nome, M, col = [1, 1, 1]) {
  const d = DADOS.m[nome], base = mod.nv; _n.getNormalMatrix(M);
  for (let k = 0; k < d.P.length / 3; k++) {
    _v.set(d.P[k * 3], d.P[k * 3 + 1], d.P[k * 3 + 2]).applyMatrix4(M); mod.p.push(_v.x, _v.y, _v.z);
    _w.set(d.N[k * 3], d.N[k * 3 + 1], d.N[k * 3 + 2]).applyMatrix3(_n).normalize(); mod.n.push(_w.x, _w.y, _w.z);
    mod.uv.push(d.U[k * 2], d.U[k * 2 + 1]); mod.c.push(col[0], col[1], col[2]);
  }
  for (let k = 0; k < d.I.length; k++) mod.i.push(base + d.I[k]);
  return d.I.length / 3;
}
// Parte 2 (quebra aos poucos): o mesmo modelo em n pedaços ao longo do eixo local ('x', 'y' ou 'z'; 'xz' = 4 quadrantes), cada pedaço
// com a sua faixa de vértices (triângulo vai para o pedaço do seu centro). Devolve [{ m0, m1, c: [x, y, z] mundo }].
// interno > 0 (correções p3): também o lado de DENTRO de cada pedaço (triângulos virados, escurecidos por `interno`), para modelo de
// casca oca de uma face (Guarda): com um pedaço fora, o resto não fica "de papel" (sem isso, de dentro não se via nada).
export function modeloPartes(mod, nome, M, n, eixo = 'x', interno = 0) {
  const d = DADOS.m[nome], P = d.P, I = d.I, out = []; _n.getNormalMatrix(M);
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let k = 0; k < P.length; k += 3) for (let j = 0; j < 3; j++) { lo[j] = Math.min(lo[j], P[k + j]); hi[j] = Math.max(hi[j], P[k + j]); }
  const ax = { x: 0, y: 1, z: 2 }[eixo];
  const bin = (t) => { const cx = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3, cy = (P[I[t] * 3 + 1] + P[I[t + 1] * 3 + 1] + P[I[t + 2] * 3 + 1]) / 3, cz = (P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3;
    if (eixo === 'xz') return (cx > (lo[0] + hi[0]) / 2 ? 1 : 0) + (cz > (lo[2] + hi[2]) / 2 ? 2 : 0);
    const v = [cx, cy, cz][ax]; return Math.min(n - 1, Math.floor((v - lo[ax]) / ((hi[ax] - lo[ax]) || 1) * n)); };
  const nb = eixo === 'xz' ? 4 : n;
  for (let b = 0; b < nb; b++) {
    const m0 = mod.nv, mapa = new Map(); let sx = 0, sy = 0, sz = 0, c = 0, nt = 0;
    for (let t = 0; t < I.length; t += 3) { if (bin(t) !== b) continue; nt++;
      for (let j = 0; j < 3; j++) { const v = I[t + j]; let q = mapa.get(v);
        if (q === undefined) { q = mod.nv; mapa.set(v, q); _v.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).applyMatrix4(M); mod.p.push(_v.x, _v.y, _v.z); sx += _v.x; sy += _v.y; sz += _v.z; c++;
          _w.set(d.N[v * 3], d.N[v * 3 + 1], d.N[v * 3 + 2]).applyMatrix3(_n).normalize(); mod.n.push(_w.x, _w.y, _w.z); mod.uv.push(d.U[v * 2], d.U[v * 2 + 1]); mod.c.push(1, 1, 1); }
        mod.i.push(q); } }
    if (interno && nt) { const mi = new Map();
      for (let t = 0; t < I.length; t += 3) { if (bin(t) !== b) continue;
        for (const j of [0, 2, 1]) { const v = I[t + j]; let q = mi.get(v);
          if (q === undefined) { q = mod.nv; mi.set(v, q); _v.set(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]).applyMatrix4(M); mod.p.push(_v.x, _v.y, _v.z);
            _w.set(d.N[v * 3], d.N[v * 3 + 1], d.N[v * 3 + 2]).applyMatrix3(_n).normalize().negate(); mod.n.push(_w.x, _w.y, _w.z); mod.uv.push(d.U[v * 2], d.U[v * 2 + 1]); mod.c.push(interno, interno, interno); }
          mod.i.push(q); } }
      nt *= 2; }
    if (c) out.push({ m0, m1: mod.nv, c: [sx / c, sy / c, sz / c], tri: nt });
  }
  return out;
}
// Correções p3: peças SOLTAS de um modelo (componentes conexos: vértices na mesma posição contam como ligados). A "mesa com
// cadeiras" do quiosque tem 5 (mesa + 4 cadeiras): cada uma vira um objeto quebrável próprio. Devolve [{ tris, c: [x,y,z] local,
// lo: [x,y,z], hi: [x,y,z] }] (tris = índices de triângulo no modelo), do maior para o menor. Cache por modelo.
const _COMP = new Map();
export function componentesModelo(nome) {
  const d = DADOS && DADOS.m[nome]; if (!d) return null; const ck = nome + ':' + DADOS.nivel; if (_COMP.has(ck)) return _COMP.get(ck);
  const P = d.P, I = d.I, id = new Map(), par = [], nv = (v) => { const k = Math.round(P[v * 3] * 1000) + ',' + Math.round(P[v * 3 + 1] * 1000) + ',' + Math.round(P[v * 3 + 2] * 1000); let i = id.get(k); if (i === undefined) { i = par.length; id.set(k, i); par.push(i); } return i; };
  const f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  const vt = new Int32Array(I.length); for (let t = 0; t < I.length; t++) vt[t] = nv(I[t]);
  for (let t = 0; t < I.length; t += 3) { const a = f(vt[t]), b = f(vt[t + 1]), c = f(vt[t + 2]); par[a] = b; par[f(b)] = f(c); }
  const m = new Map();
  for (let t = 0; t < I.length; t += 3) { const r = f(vt[t]); let q = m.get(r); if (!q) m.set(r, q = { tris: [], s: [0, 0, 0], lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] }); q.tris.push(t);
    for (let j = 0; j < 3; j++) for (let e = 0; e < 3; e++) { const v = P[I[t + j] * 3 + e]; q.s[e] += v / 3; if (v < q.lo[e]) q.lo[e] = v; if (v > q.hi[e]) q.hi[e] = v; } }
  const out = [...m.values()].map(q => ({ tris: q.tris, c: q.s.map(v => v / q.tris.length), lo: q.lo, hi: q.hi })).sort((a, b) => b.tris.length - a.tris.length);
  _COMP.set(ck, out); return out;
}
// coloca só os triângulos `tris` do modelo (uma peça solta) com a matriz M; devolve o número de triângulos
export function modeloTris(mod, nome, M, tris, col = [1, 1, 1]) {
  const d = DADOS.m[nome], mapa = new Map(); _n.getNormalMatrix(M);
  for (const t of tris) for (let j = 0; j < 3; j++) { const v = d.I[t + j]; let q = mapa.get(v);
    if (q === undefined) { q = mod.nv; mapa.set(v, q); _v.set(d.P[v * 3], d.P[v * 3 + 1], d.P[v * 3 + 2]).applyMatrix4(M); mod.p.push(_v.x, _v.y, _v.z);
      _w.set(d.N[v * 3], d.N[v * 3 + 1], d.N[v * 3 + 2]).applyMatrix3(_n).normalize(); mod.n.push(_w.x, _w.y, _w.z); mod.uv.push(d.U[v * 2], d.U[v * 2 + 1]); mod.c.push(col[0], col[1], col[2]); }
    mod.i.push(q); }
  return tris.length;
}
// caixa (meio-fio) com UV de concreto em todas as faces
function caixa(mod, M, sx, sy, sz, col) {
  const g = new THREE.BoxGeometry(sx, sy, sz), P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, base = mod.nv; _n.getNormalMatrix(M);
  const [u0, v0, u1, v1] = C_CONCRETO;
  for (let k = 0; k < P.count; k++) {
    _v.fromBufferAttribute(P, k).applyMatrix4(M); mod.p.push(_v.x, _v.y, _v.z); _w.fromBufferAttribute(N, k).applyMatrix3(_n).normalize(); mod.n.push(_w.x, _w.y, _w.z);
    mod.uv.push(u0 + U.getX(k) * (u1 - u0), v0 + U.getY(k) * (v1 - v0) * 0.35); mod.c.push(col[0], col[1], col[2]);
  }
  for (let k = 0; k < g.index.count; k++) mod.i.push(base + g.index.array[k]);
  g.dispose();
}
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Monta tudo dentro da praça (pr = Praca). Precisa de pr.obj/_fecha/colBox/colCyl e pr.mod/pr.chao (construtores).
export function montarCidadeP1(pr) {
  if (!DADOS) return null;
  const W = pr.W, o = pr.data.onibus, mod = pr.mod, chao = pr.chao, R = rng(1717), info = { tri: 0, objetos: {} };
  // ---- rua junto do abrigo: polilinha, comprimento acumulado, s0 = projeção do abrigo
  const nr = W.nearestRoad(o.x, o.z, 30); if (nr.i < 0) return null;
  const road = W.map.roads[nr.i], hw = road[1] / 2, pts = road[2], yR = Y_RUA[road[0]] ?? 0.04;
  const acum = [0]; for (let k = 1; k < pts.length; k++) acum.push(acum[k - 1] + Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]));
  const seg = (s) => { let k = 0; while (k < pts.length - 2 && acum[k + 1] < s) k++; return k; };
  const tan = (s) => { const k = seg(s), a = pts[k], b = pts[k + 1], L = acum[k + 1] - acum[k] || 1; return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const ctr = (s) => { const k = seg(s), a = pts[k], b = pts[k + 1], L = acum[k + 1] - acum[k] || 1, t = (s - acum[k]) / L; return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  let s0 = 0, best = 1e9; for (let k = 0; k < pts.length - 1; k++) { const a = pts[k], b = pts[k + 1], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((o.x - a[0]) * vx + (o.z - a[1]) * vz) / L2)), d = Math.hypot(a[0] + vx * t - o.x, a[1] + vz * t - o.z); if (d < best) { best = d; s0 = acum[k] + t * Math.sqrt(L2); } }
  const t0 = tan(s0), c0 = ctr(s0), lado = Math.sign((o.x - c0[0]) * -t0[1] + (o.z - c0[1]) * t0[0]) || 1; // normal (−tz, tx) × lado aponta para o abrigo
  const nrm = (s) => { const t = tan(s); return [-t[1] * lado, t[0] * lado]; };
  const at = (s, d) => { const c = ctr(s), n = nrm(s); return [c[0] + n[0] * d, c[1] + n[1] * d]; };   // d = distância do eixo da rua, + = lado do abrigo
  const ryFrente = (s) => { const n = nrm(s); return Math.atan2(-n[0], -n[1]); };                      // giro que põe o +z do modelo virado para a rua
  // ônibus: anda no sentido do seu +z (data: ry); sentido em s
  const fwd = [Math.sin(o.ry), Math.cos(o.ry)], sb = Math.sign(fwd[0] * t0[0] + fwd[1] * t0[1]) || 1; // +1 = o ônibus anda para +s
  // a calçada existe aqui? (mesmas regras de roads.js: corta onde cruza outra rua ou entra em prédio)
  const outra = (x, z, pad) => { const G = 32, gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = W.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, ri] of l) { if (ri === nr.i) continue; const h = W.map.roads[ri][1] / 2, vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2)); if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < h + pad) return true; } }
    return false; };
  const calcadaOk = (s) => { const q = at(s, hw + SW / 2), e = at(s, hw + 0.3), f = at(s, hw + SW - 0.2); return !outra(q[0], q[1], 0.6) && !outra(e[0], e[1], 0.2) && !W.insideBuilding(q[0], q[1]) && !W.insideBuilding(f[0], f[1]); };
  const S0 = s0 - 18, S1 = s0 + 18; // ~36 m de rua
  const sOf = (x, z) => { const dx = x - c0[0], dz = z - c0[1]; return s0 + dx * t0[0] + dz * t0[1]; };
  const sBus = sOf(o.bx, o.bz);
  // pontos (s relativo ao abrigo) — escolhidos fora do ônibus (que ocupa sBus ± 6 m) e do abrigo
  const rel = (a) => s0 + a * sb; // a > 0 = à frente do ônibus? não: a no sentido em que o ônibus anda
  const bk = Math.atan2(o.nx, o.nz), ladoPlaca = Math.sign(Math.cos(bk) * t0[0] - Math.sin(bk) * t0[1]) || 1; // a placa ÔNIBUS fica em x = +2,6 do abrigo
  const BUEIROS = [rel(-11.5), rel(13.5)], LIXEIRAS = [[s0 - ladoPlaca * 5.6, 0.55], [rel(9.3), 0.6]] /* rel(11) caía em cima do poste de concreto da fiação (a = −11,35 do abrigo) */, TAMPAS = [[rel(-14.5), 1.6], [rel(8.5), -2.6]];
  const ENTULHO = [[rel(16.8), -0.05, 0.4, 1.0], [rel(-7.2), SW - 0.55, 2.2, 0.72]]; // [s, d a partir do meio-fio, giro, escala]
  const QUEBRADO = rel(16.8); // pedra do meio-fio quebrada (afundada), com o entulho do lado
  const longeBueiro = (s, folga = 0.75) => BUEIROS.every(b => Math.abs(s - b) > folga);

  // ---- meio-fio novo: pedras de 1 m (0,14 × 0,17 m, junta de 1,2 cm), um pouco tortas; amarelo gasto no ponto de ônibus
  const amarelo = (s) => Math.abs(s - sBus) < 7.5;
  let nPedras = 0;
  for (let s = S0; s < S1; s += 1.0) {
    const sm = s + 0.5; if (!calcadaOk(sm) || !longeBueiro(sm)) continue;
    const quebrada = Math.abs(sm - QUEBRADO) < 0.5, [x, z] = at(sm, hw + 0.058), ry = Math.atan2(nrm(sm)[0], nrm(sm)[1]); // z local = para a calçada
    const yb = yR - 0.012, yt = 0.165 + (R() - 0.5) * 0.012 - (quebrada ? 0.07 : 0), tilt = (R() - 0.5) * 0.02 + (quebrada ? 0.12 : 0);
    const M = new THREE.Matrix4().compose(_v.set(x, (yb + yt) / 2, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, ry, (R() - 0.5) * 0.015, 'YXZ')), new THREE.Vector3(1, 1, 1));
    const k = 0.62 + R() * 0.12, gasto = R() < 0.35 ? 0.55 : 0.85;
    const col = amarelo(sm) ? [0.98 * gasto + k * (1 - gasto), 0.8 * gasto + k * (1 - gasto), 0.18 * gasto + k * 0.9 * (1 - gasto)] : [k, k * 0.98, k * 0.94];
    caixa(mod, M, 0.988, yt - yb, 0.14, col); nPedras++;
  }
  info.pedrasMeioFio = nPedras;
  // ---- chão (malha transparente com polygonOffset): sarjeta de concreto (0,30 m), calçada de placas (atlas: 1,6 m por repetição)
  const UPN = [0, 1, 0];
  const q4 = (r, a0, a1, b0, b1) => [[r[0] + (r[2] - r[0]) * a0, r[1] + (r[3] - r[1]) * b0], [r[0] + (r[2] - r[0]) * a1, r[1] + (r[3] - r[1]) * b0], [r[0] + (r[2] - r[0]) * a1, r[1] + (r[3] - r[1]) * b1], [r[0] + (r[2] - r[0]) * a0, r[1] + (r[3] - r[1]) * b1]];
  // faixa entre d0 e d1 (do eixo), de s a s + L; a ordem dos pontos depende do lado (face para cima)
  const faixa = (s, L, d0, d1, y, uv, col) => {
    const a = at(s, d0), b = at(s + L, d0), c = at(s + L, d1), d = at(s, d1), P = [[a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [d[0], y, d[1]]];
    // normal para cima: (b − a) × (d − a) tem y = ...; se der para baixo, inverte a ordem
    const cy = (b[1] - a[1]) * (d[0] - a[0]) - (b[0] - a[0]) * (d[1] - a[1]);
    if (cy > 0) chao.quad(P[0], P[1], P[2], P[3], UPN, uv, col); else chao.quad(P[3], P[2], P[1], P[0], UPN, [uv[3], uv[2], uv[1], uv[0]], col);
  };
  let nCal = 0;
  for (let s = S0; s < S1 - 0.01; s += 1.6) {
    const L = Math.min(1.6, S1 - s), sm = s + L / 2;
    if (calcadaOk(sm)) {
      const k = 0.92 + R() * 0.08, w1 = hw + 0.13, w2 = hw + SW - 0.02, cortes = [w1, w1 + 1.6, w2];
      for (let j = 0; j < 2; j++) { const d0 = cortes[j], d1 = Math.min(cortes[j + 1], w2), fv = (d1 - d0) / 1.6; if (d1 - d0 < 0.02) continue;
        faixa(s, L, d0, d1, CURB + 0.003, q4(C_CALCADA, 0, L / 1.6, 0, fv), [k, k, k * 0.98]); nCal++; }
      if (longeBueiro(sm, 0.9)) faixa(s, L, hw - 0.31, hw - 0.005, yR + 0.004, q4(C_CONCRETO, 0, L / 1.6, 0, 0.4), [0.5 + R() * 0.06, 0.49, 0.46]); // sarjeta
    }
  }
  info.placasCalcada = nCal;
  // manchas no asfalto e na sarjeta: [s, d, comprimento ao longo, largura, tipo, cor]
  const MANCHAS = [[rel(-8.5), hw - 1.8, 2.2, 1.7, 'oleo', 0.9], [rel(9.8), hw - 1.7, 1.8, 1.5, 'oleo', 0.85], [rel(-15), hw - 4.6, 2.6, 2.6, 'racha', 0.9],
    [rel(15.5), hw - 4.2, 2.4, 1.9, 'remendo', 1], [rel(-2.5), hw - 0.55, 1.6, 1.1, 'molhado', 0.9], [rel(13.8), hw - 0.6, 1.4, 1.0, 'molhado', 0.85],
    [rel(3.5), -hw + 2.0, 2.0, 1.6, 'oleo', 0.8], [rel(-11), -hw + 3.0, 2.4, 2.0, 'remendo', 0.95]];
  for (const [s, d, L, w, t, k] of MANCHAS) faixa(s - L / 2, L, d - w / 2, d + w / 2, yR + 0.006, q4(C_MANCHA[t], 0, 1, 0, 1), [k, k, k]);
  // "ÔNIBUS" pintado na faixa do ônibus, logo à frente dele (lido por quem anda no sentido do ônibus)
  { const sT = sBus + sb * 8.0, d0 = hw - 3.0, d1 = hw - 0.6, L = 3.2, sA = sb > 0 ? sT : sT - L, uvs = sb > 0 ? q4(C_ONIBUS, 0, 1, 0, 1) : q4(C_ONIBUS, 1, 0, 1, 0);
    // texto: u ao longo da largura da faixa (d), v ao longo da rua; a faixa() põe u ao longo de s → troca os eixos
    const a = at(sA, d1), b = at(sA + L, d1), c = at(sA + L, d0), dd = at(sA, d0), y = yR + 0.007;
    const P = [[a[0], y, a[1]], [b[0], y, b[1]], [c[0], y, c[1]], [dd[0], y, dd[1]]], uv = [uvs[1], uvs[2], uvs[3], uvs[0]]; // (u invertido: antes saía espelhado)
    const cy = (b[1] - a[1]) * (dd[0] - a[0]) - (b[0] - a[0]) * (dd[1] - a[1]);
    if (cy > 0) chao.quad(P[0], P[1], P[2], P[3], UPN, uv, [1, 1, 1]); else chao.quad(P[3], P[2], P[1], P[0], UPN, [uv[3], uv[2], uv[1], uv[0]], [1, 1, 1]);
    info.textoOnibus = [+sT.toFixed(1), sb]; }

  // ---- objetos quebráveis (registro 'praca'): modelo + colisor simples
  const Mat = (x, y, z, ry, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(s, s, s));
  const conta = (n) => { info.objetos[n] = (info.objetos[n] || 0) + 1; };
  // abrigo: P = mesmo quadro do abrigo antigo (z local = fundo, para fora da rua); o modelo tem a frente em +z → gira 180°
  { const back = Math.atan2(o.nx, o.nz), P = pr.Mw(o.x, o.z, back, CURB + 0.003); pr.obj('abrigo de ônibus', 300, 'metal', 0x6d7780);
    info.tri += modelo(mod, 'abrigo', new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeRotationY(Math.PI)));
    pr.colBox(P, 0, 1.25, 0.88, 1.98, 1.25, 0.06);                     // painel do fundo
    pr.colBox(P, 1.95, 1.15, 0.25, 0.05, 1.05, 0.62);                  // painel lateral (anúncio)
    for (const x of [-1.93, 1.93]) pr.colBox(P, x, 1.2, -0.8, 0.05, 1.2, 0.05); // colunas da frente
    pr.colBox(P, 0, 0.32, 0.5, 1.75, 0.32, 0.25);                      // banco
    pr.placaPontoBus(P); pr._fecha(); conta('abrigo'); }
  // ônibus (12 × 3,1 × 2,55 m), no lugar do antigo
  { const B = pr.Mw(o.bx, o.bz, o.ry, yR - 0.015); pr.obj('ônibus', 1500, 'metal', 0x1e7d3a);
    info.tri += modelo(mod, 'onibus', B); pr.colBox(B, 0, 1.58, 0, 1.27, 1.52, 5.95); pr._fecha(); conta('onibus'); }
  // bocas de lobo: o bloco fica na calçada, a grelha na sarjeta (centro na linha do meio-fio)
  for (const s of BUEIROS) { if (!calcadaOk(s)) continue; const [x, z] = at(s, hw), P = Mat(x, yR - 0.01, z, ryFrente(s)); pr.obj('boca de lobo', 220, 'concreto', 0x8a8a84);
    info.tri += modelo(mod, 'bueiro', P, [1.15, 1.13, 1.1]); pr.colBox(P, 0, 0.14, -0.2, 0.6, 0.14, 0.2); pr._fecha(); conta('bueiro'); }
  // tampas de esgoto no asfalto (3 cm acima)
  for (const [s, d] of TAMPAS) { const [x, z] = at(s, d), P = Mat(x, yR - 0.03, z, ryFrente(s) + R() * 1.5); pr.obj('tampa de esgoto', 120, 'metal', 0x4a3f36);
    info.tri += modelo(mod, 'tampa', P); pr.colBox(P, 0, 0.03, 0, 0.47, 0.03, 0.47); pr._fecha(); conta('tampa'); }
  // lixeiras de poste na calçada, perto do meio-fio, de frente para a rua
  for (const [s, dc] of LIXEIRAS) { if (!calcadaOk(s)) continue; const [x, z] = at(s, hw + dc), P = Mat(x, CURB, z, ryFrente(s)); pr.obj('lixeira de poste', 80, 'metal', 0xc8692a, true);
    info.tri += modelo(mod, 'lixeira', P); pr.colCyl(x, z, 0.24, 1.25 + CURB); pr._fecha(); conta('lixeira'); } // parte 2: lixeira nova (verde-escura no próprio modelo; a da parte 1 saía quase branca e era tingida)
  // entulho: na sarjeta, junto da pedra quebrada; e um menor no fundo da calçada
  for (const [s, dc, gir, esc] of ENTULHO) { const [x, z] = at(s, hw + dc), y = dc > 0.2 ? CURB : yR - 0.01, P = Mat(x, y, z, ryFrente(s) + gir, esc); pr.obj('entulho', 90, 'concreto', 0x8c8780);
    info.tri += modelo(mod, 'entulho', P); pr.colBox(P, 0, 0.12, 0, 0.62, 0.12, 0.4); pr._fecha(); conta('entulho'); }
  info.s0 = +s0.toFixed(2); info.lado = lado; info.ladoRua = lado; info.sb = sb; info.rua = nr.i;
  return info;
}

// Cidade parte 2 (pedido E): meio-fio de verdade em volta da praça. Pedras de concreto de 1 m (face para a rua + topo de 14 cm,
// 15–16,5 cm acima do asfalto, junta de 1,2 cm, cor variando um pouco) nos dois lados de toda rua de carro com calçada dentro de
// u ∈ [−U, U], v ∈ [−V, V] da praça (mesmas regras de calçada de roads.js), e sarjeta de concreto de 30 cm no chão da rua.
// Tudo fundido nas 2 malhas da praça que já existem ('cidade' e 'cidade_chao'): 0 chamadas de desenho a mais.
// Não mexe em map.json, no chão nem no traçado das ruas; o trecho da parte 1 (abrigo) já tem as pedras dele e fica de fora.
// quad com a ordem acertada para a normal n (a b c d em volta; se a volta estiver do lado errado, inverte)
function quadN(m, a, b, c, d, n, uv, col) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
  const cx = uy * vz - uz * vy, cy = uz * vx - ux * vz, cz = ux * vy - uy * vx;
  if (cx * n[0] + cy * n[1] + cz * n[2] >= 0) m.quad(a, b, c, d, n, uv, col); else m.quad(d, c, b, a, n, [uv[3], uv[2], uv[1], uv[0]], col);
}
export function meioFioPraca(pr, U = 95, V = 48, p1 = null) {
  if (!DADOS) return null;
  const W = pr.W, mod = pr.mod, chao = pr.chao, R = rng(4242), info = { pedras: 0, sarjeta: 0, ruas: 0, tri: 0 };
  const NO_WALK = new Set(['motorway', 'trunk', 'motorway_l', 'trunk_link', 'service', 'track', 'pedestrian']);
  const dentro = (x, z) => { const [u, v] = pr.loc(x, z); return Math.abs(u) < U && Math.abs(v) < V; };
  const outra = (x, z, pad, ri0) => { const G = 32, gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = W.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, ri] of l) { if (ri === ri0) continue; const h = W.map.roads[ri][1] / 2, vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2)); if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < h + pad) return true; } }
    return false; };
  const [cu0, cv0, cu1, cv1] = C_CONCRETO;
  W.map.roads.forEach((road, ri) => {
    const [type, width, pts] = road; if (NO_WALK.has(type) || pts.length < 2) return;
    if (!pts.some(q => dentro(q[0], q[1])) && !pts.some((q, k) => k && dentro((q[0] + pts[k - 1][0]) / 2, (q[1] + pts[k - 1][1]) / 2))) return;
    const hw = width / 2, yR = Y_RUA[type] ?? 0.04; let usada = false;
    for (const side of [1, -1]) {
      let acum = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.3) { acum += L; continue; }
        const tx = (b[0] - a[0]) / L, tz = (b[1] - a[1]) / L, nx = -tz * side, nz = tx * side;
        for (let s = 0.0; s + 1.0 <= L + 1e-6; s += 1.0) {
          const sm = s + 0.5, cx = a[0] + tx * sm, cz = a[1] + tz * sm;
          if (!dentro(cx, cz)) continue;
          if (p1 && ri === p1.rua && side === p1.ladoRua && Math.abs(acum + sm - p1.s0) < 18.6) continue; // trecho do abrigo (parte 1)
          const q = [cx + nx * (hw + 1.2), cz + nz * (hw + 1.2)], e = [cx + nx * (hw + 0.3), cz + nz * (hw + 0.3)], f = [cx + nx * (hw + 2.2), cz + nz * (hw + 2.2)];
          if (outra(q[0], q[1], 0.6, ri) || outra(e[0], e[1], 0.2, ri) || W.insideBuilding(q[0], q[1]) || W.insideBuilding(f[0], f[1])) continue;
          // pedra: de s + 0,006 a s + 0,994; face na linha do meio-fio (hw − 2 mm), topo até hw + 0,14
          const s0 = s + 0.006, s1 = s + 0.994, yt = 0.158 + R() * 0.009, yb = yR - 0.012;
          const p = (ss, d, y) => [a[0] + tx * ss + nx * d, y, a[1] + tz * ss + nz * d];
          const k = 0.6 + R() * 0.14, col = [k, k * 0.98, k * 0.94], ul = 0.35 * (cv1 - cv0);
          const f0 = p(s0, hw - 0.002, yb), f1 = p(s1, hw - 0.002, yb), f2 = p(s1, hw - 0.002, yt), f3 = p(s0, hw - 0.002, yt);
          const t0 = p(s0, hw - 0.002, yt), t1 = p(s1, hw - 0.002, yt), t2 = p(s1, hw + 0.14, yt), t3 = p(s0, hw + 0.14, yt);
          const uvF = [[cu0, cv0], [cu1, cv0], [cu1, cv0 + ul], [cu0, cv0 + ul]], uvT = [[cu0, cv0 + ul], [cu1, cv0 + ul], [cu1, cv0 + ul * 1.6], [cu0, cv0 + ul * 1.6]];
          const fn = [-nx, 0, -nz];
          quadN(mod, f0, f1, f2, f3, fn, uvF, col); quadN(mod, t0, t1, t2, t3, [0, 1, 0], uvT, col);
          info.pedras++; info.tri += 4; usada = true;
          // sarjeta (chão da rua, 30 cm junto do meio-fio)
          const g0 = p(s, hw - 0.31, yR + 0.004), g1 = p(s + 1.0, hw - 0.31, yR + 0.004), g2 = p(s + 1.0, hw - 0.005, yR + 0.004), g3 = p(s, hw - 0.005, yR + 0.004);
          const kg = 0.5 + R() * 0.06, uvG = [[cu0, cv0], [cu0 + (cu1 - cu0) * 0.62, cv0], [cu0 + (cu1 - cu0) * 0.62, cv0 + ul * 1.1], [cu0, cv0 + ul * 1.1]];
          quadN(chao, g0, g1, g2, g3, [0, 1, 0], uvG, [kg, kg * 0.98, kg * 0.92]);
          info.sarjeta++;
        }
        acum += L;
      }
    }
    if (usada) info.ruas++;
  });
  return info;
}

// textura do atlas (já baixada)
export function texturaCidade(STD) {
  if (!DADOS) return null;
  const t = new THREE.Texture(DADOS.img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = STD ? 8 : 4; t.needsUpdate = true; return t;
}
