// Cidade · parte 3 — DESTRUIÇÃO POR MATERIAL.
// - Cada peça sabe o seu material (alvenaria, concreto, vidro, madeira, metal, telha, tecido, cerâmica, plástico): materialDaPeca().
// - Destroços com forma do material (pedra irregular com face pintada e tijolo por dentro, concreto com ferro, caco de vidro fino,
//   tábua com ponta lascada, chapa entortada, telha curva, pano), todos no material das casas (atlas) — o mesmo programa de shader
//   de sempre, sem compilar nada no meio do jogo — menos o vidro (material próprio, aquecido na abertura).
// - Peças pequenas (cacos, lascas) NÃO usam o Rapier: caem com gravidade simples até o chão (1 raio para baixo na criação).
// - Corpos físicos só perto do jogador e com teto por qualidade; o que assenta vira ENTULHO: os vértices vão para uma malha única
//   (1 chamada de desenho para todo o entulho opaco + 1 para o vidro no chão) e o corpo/instância são liberados ("fundir entulho").
// - Parede que racha: as células da fratura pré-calculada (tools/cidade/fratura.mjs → data/fratura.json) são desenhadas numa malha
//   única dinâmica ("Lote"), com borda de tijolo à mostra.
import * as THREE from 'three';
import { GB, R as REG, uvOf, AREG } from './houses.js';

export const LIM = { // por qualidade: Leve, Médio, Alto
  raioFis: [22, 32, 45],          // destroço com corpo físico só até essa distância do jogador
  corpos: [36, 90, 160],          // destroços com corpo dinâmico ao mesmo tempo
  leves: [90, 180, 280],          // cacos/lascas/pedacinhos sem física ao mesmo tempo
  miudos: [14, 26, 40],           // pedacinhos por peça desfeita (World.desfaz), no máximo
  entulho: [360, 800, 1300],      // pedaços parados fundidos na malha de entulho (anel: o mais velho sai)
  colEntulho: [24, 60, 100],      // colisores fixos de entulho grande
  celulas: [520, 1100, 1800],     // células de parede rachada desenhadas ao mesmo tempo
  pools: { pedra: [110, 240, 420], concreto: [50, 120, 220], caco: [60, 150, 260], tabua: [60, 130, 220], chapa: [30, 70, 110], telha: [50, 130, 220], pano: [10, 24, 40], lasca: [90, 200, 340], barra: [10, 24, 40], lamina: [30, 70, 120] },
  cacosVidro: [7, 12, 16],        // cacos por janela
};

// ---------------------------------------------------------------- material de cada peça
const VIDRO_T = new Set(['win', 'winB', 'shop']);
export function materialDaPeca(ch) {
  if (ch.kind === 2) return 'concreto';
  if (ch.t === 'gable') return 'alvenaria';
  if (ch.kind === 1) return ch.t === 'tile' ? 'telha' : (ch.cv && ch.cv[0] === 2 ? 'concreto' : 'telha');
  if (ch.t === 'roll') return 'metal';
  return 'alvenaria';
}
export const temVidro = (ch) => VIDRO_T.has(ch.t);
// mobília/quintal (kit_moveis: campo `quebra`) → material do destroço
const MOB = { madeira: 'madeira', louca: 'ceramica', tecido: 'tecido', metal: 'metal', plastico: 'plastico', alvenaria: 'alvenaria' };
const MOB_VIDRO = new Set(['tv_plana', 'tv_tubo', 'espelho_banheiro']);
const MOB_TIPO = { persiana: 'persiana', cortina: 'tecido', cortina_box: 'tecido' };
export function materialMobilia(pc, tipo) { return MOB_VIDRO.has(tipo) ? 'vidro' : MOB_TIPO[tipo] || (MOB[pc && pc.quebra] || 'madeira'); }
// porta: variante da foto (houses.js: madeira, alumínio, ferro, açoriana)
export function materialPorta(v) { return v === 1 ? 'aluminio' : v === 2 ? 'ferro' : 'madeira'; }

// ---------------------------------------------------------------- geometrias dos destroços (unidade ≈ cubo de 1; escala pela instância)
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// poliedro de 8 cantos "quebrados" (cantos sorteados): faces com região do atlas por face (0 ±x, 1 ±y, 2 ±z)
function pedraGeo(seed, jit, regFace, tintFace, extra) {
  const r = rng(seed), c = [];
  for (let i = 0; i < 8; i++) { const sx = i & 1 ? 0.5 : -0.5, sy = i & 2 ? 0.5 : -0.5, sz = i & 4 ? 0.5 : -0.5; c.push([sx * (1 - r() * jit), sy * (1 - r() * jit), sz * (1 - r() * jit * 0.6)]); }
  // um canto "cortado" (lasca) puxado para dentro: forma menos de caixa
  const k = Math.floor(r() * 8); c[k] = c[k].map(v => v * 0.45);
  const F = [[0, 2, 6, 4, 0], [1, 5, 7, 3, 0], [0, 4, 5, 1, 1], [2, 3, 7, 6, 1], [0, 1, 3, 2, 2], [4, 6, 7, 5, 2]]; // −x, +x, −y, +y, −z, +z (anti-horário visto de fora)
  const g = new GB();
  for (const [a, b, cc, d, eixo] of F) {
    const reg = regFace(eixo, a), tint = tintFace(eixo, a), [u0, v0, u1, v1] = uvOf(reg), ar = AREG.get(reg) || 0, base = g.p.length / 3;
    const pts = [c[a], c[b], c[cc], c[d]], e1 = pts[1].map((x, i) => x - pts[0][i]), e2 = pts[3].map((x, i) => x - pts[0][i]);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const L = Math.hypot(...n) || 1; n = n.map(x => x / L);
    const ax = Math.abs(n[0]) > Math.abs(n[1]) && Math.abs(n[0]) > Math.abs(n[2]) ? [2, 1] : Math.abs(n[1]) > Math.abs(n[2]) ? [0, 2] : [0, 1];
    const ou = r() * 0.5, ov = r() * 0.5; // pedaço diferente da textura em cada face
    pts.forEach((p) => { g.p.push(...p); g.n.push(...n); g.uv.push(u0 + (u1 - u0) * Math.min(1, ou + (p[ax[0]] + 0.5) * 0.45), v0 + (v1 - v0) * Math.min(1, ov + (p[ax[1]] + 0.5) * 0.45)); g.c.push(1, 1, 1); g.t.push(tint); g.r.push(ar); });
    g.i.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  if (extra) extra(g, r);
  return g.geo();
}
function geometrias() {
  const G = {};
  // alvenaria: as 2 faces grandes (±z) com reboco pintado (cor/código da casa), o resto tijolo
  G.pedra = pedraGeo(11, 0.32, (e) => e === 2 ? REG.plaster : REG.brick, (e) => e === 2 ? 1 : 0);
  // concreto: todas as faces concreto (tinta da laje) + 1 ferro atravessado saindo dos dois lados
  G.concreto = pedraGeo(23, 0.3, () => REG.concrete, () => 1, (g, r) => { const y = (r() - 0.5) * 0.3; g.box(-0.8, 0.75, y - 0.03, y + 0.03, -0.03, 0.03, REG.metal, 0, 0.9); g.box(-0.04, 0.02, y - 0.03, y + 0.03, -0.7, 0.85, REG.metal, 0, 0.9); });
  // lasca genérica: forma bem irregular, cor do objeto de origem (região clara neutra do atlas)
  G.lasca = pedraGeo(37, 0.45, () => REG.frame, () => 1);
  // tábua: comprida (eixo x), pontas lascadas
  { const g = new GB(), r = rng(41); const xa = [-0.5 + r() * 0.12, -0.5 + r() * 0.2, -0.5 + r() * 0.08, -0.5 + r() * 0.16], xb = [0.5 - r() * 0.2, 0.5 - r() * 0.08, 0.5 - r() * 0.16, 0.5 - r() * 0.1];
    const c = [[xa[0], -0.5, -0.5], [xb[0], -0.5, -0.5], [xa[1], 0.5, -0.5], [xb[1], 0.5, -0.5], [xa[2], -0.5, 0.5], [xb[2], -0.5, 0.5], [xa[3], 0.5, 0.5], [xb[3], 0.5, 0.5]];
    const [u0, v0, u1, v1] = uvOf(REG.wood);
    const F = [[0, 2, 6, 4], [1, 5, 7, 3], [0, 4, 5, 1], [2, 3, 7, 6], [0, 1, 3, 2], [4, 6, 7, 5]];
    for (const f of F) { const pts = f.map(i => c[i]), e1 = pts[1].map((x, i) => x - pts[0][i]), e2 = pts[3].map((x, i) => x - pts[0][i]); let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const L = Math.hypot(...n) || 1; n = n.map(x => x / L);
      const b = g.p.length / 3; pts.forEach(p => { g.p.push(...p); g.n.push(...n); g.uv.push(u0 + (u1 - u0) * (p[1] + 0.5) * 0.25, v0 + (v1 - v0) * (p[0] + 0.5)); g.c.push(1, 1, 1); g.t.push(1); g.r.push(0); }); g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    // lasca solta na ponta (farpa)
    g.box(xb[1] - 0.02, xb[1] + 0.16, 0.2, 0.5, -0.2, 0.15, REG.wood, 1, 0.85);
    G.tabua = g.geo(); }
  // chapa entortada (metal): placa fina (10% da profundidade da instância) dobrada ~35° fora do plano; cor do objeto (região clara)
  { const g = new GB(); g.box(-0.5, 0.01, -0.5, 0.5, -0.05, 0.05, REG.frame, 1, 1); const geo1 = g.geo();
    const g2 = new GB(); g2.box(0, 0.5, -0.5, 0.5, -0.05, 0.05, REG.frame, 1, 0.88); const geo2 = g2.geo(); geo2.applyMatrix4(new THREE.Matrix4().makeRotationY(-0.6));
    G.chapa = juntar([geo1, geo2]); G.chapa.translate(0.05, 0, -0.12); }
  // barra/tubo entortado (poste, grade): comprido em y, metade de cima dobrada ~20°
  { const g = new GB(); g.box(-0.5, 0.5, -0.5, 0.02, -0.5, 0.5, REG.frame, 1, 1); const geo1 = g.geo();
    const g2 = new GB(); g2.box(-0.5, 0.5, 0, 0.5, -0.5, 0.5, REG.frame, 1, 0.9); const geo2 = g2.geo(); geo2.applyMatrix4(new THREE.Matrix4().makeRotationZ(0.35));
    G.barra = juntar([geo1, geo2]); }
  // lâmina de persiana (caixa fina, cor do objeto)
  G.lamina = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, REG.frame, 1, 1).geo();
  // telha capa-canal: meia cana (eixo x), por cima a foto da telha (variante do prédio pelo código), por baixo forro
  { const g = new GB(), n = 5, [u0, v0, u1, v1] = uvOf(REG.roof), [w0, x0, w1, x1] = uvOf(REG.ceiling);
    for (let i = 0; i < n; i++) { const a0 = Math.PI * i / n, a1 = Math.PI * (i + 1) / n;
      for (const fora of [1, -1]) { const R = fora > 0 ? 0.5 : 0.42, pts = [[-0.5, a0], [0.5, a0], [0.5, a1], [-0.5, a1]].map(([x, a]) => [x, Math.sin(a) * R - 0.25, Math.cos(a) * R]);
        const b = g.p.length / 3; pts.forEach(([x, y, z], j) => { const a = j < 2 ? a0 : a1; g.p.push(x, y, z); g.n.push(0, Math.sin(a) * fora, Math.cos(a) * fora); g.uv.push(fora > 0 ? u0 + (u1 - u0) * (x + 0.5) * 0.35 : w0 + (w1 - w0) * 0.5, fora > 0 ? v0 + (v1 - v0) * (a / Math.PI) * 0.6 : x0 + (x1 - x0) * 0.5); g.c.push(1, 1, 1); g.t.push(fora > 0 ? 1 : 0); g.r.push(fora > 0 ? 6 : 0); });
        if (fora > 0) g.i.push(b, b + 2, b + 1, b, b + 3, b + 2); else g.i.push(b, b + 1, b + 2, b, b + 2, b + 3); } }
    G.telha = g.geo(); }
  // pano (cortina/tapete rasgado): ondulado, dos dois lados
  { const g = new GB(), nx = 4, ny = 3, [u0, v0, u1, v1] = uvOf(REG.frame);
    for (const lado of [1, -1]) { const b = g.p.length / 3;
      for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = i / nx - 0.5, y = j / ny - 0.5, z = Math.sin(i * 1.9 + j) * 0.18; g.p.push(x, y, z + lado * 0.01); g.n.push(-Math.cos(i * 1.9 + j) * 0.3 * lado, 0, lado); g.uv.push(u0 + (u1 - u0) * (x + 0.5), v0 + (v1 - v0) * (y + 0.5)); g.c.push(1, 1, 1); g.t.push(1); g.r.push(0); }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i, c = a + nx + 1; if (lado > 0) g.i.push(a, a + 1, c + 1, a, c + 1, c); else g.i.push(a, c + 1, a + 1, a, c, c + 1); } }
    G.pano = g.geo(); }
  // caco de vidro: triângulo fino irregular (material próprio, sem atlas)
  { const p = [[-0.5, -0.42], [0.5, -0.5], [0.12, 0.5]], P = [], N = [], I = [];
    const add = (v, n) => { P.push(...v); N.push(...n); return P.length / 3 - 1; };
    const f = p.map(([x, y]) => add([x, y, 0.5], [0, 0, 1])), b = p.map(([x, y]) => add([x, y, -0.5], [0, 0, -1])); I.push(f[0], f[1], f[2], b[0], b[2], b[1]);
    for (let i = 0; i < 3; i++) { const a = p[i], c = p[(i + 1) % 3], nx = c[1] - a[1], ny = a[0] - c[0], L = Math.hypot(nx, ny), n = [nx / L, ny / L, 0];
      const q = [add([a[0], a[1], 0.5], n), add([c[0], c[1], 0.5], n), add([c[0], c[1], -0.5], n), add([a[0], a[1], -0.5], n)]; I.push(q[0], q[3], q[2], q[0], q[2], q[1]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setIndex(I); g.computeBoundingSphere(); G.caco = g; }
  return G;
}
function juntar(geos) { // geometrias do GB (mesmos atributos)
  const nomes = ['position', 'normal', 'uv', 'color', 'aTint', 'aReg'], out = {}; let nv = 0; const idx = [];
  for (const g of geos) { const n = g.attributes.position.count; for (let i = 0; i < g.index.count; i++) idx.push(g.index.array[i] + nv); nv += n; }
  const g = new THREE.BufferGeometry();
  for (const nm of nomes) { const k = geos[0].attributes[nm].itemSize, a = new Float32Array(nv * k); let o = 0; for (const s of geos) { a.set(s.attributes[nm].array, o); o += s.attributes[nm].array.length; } g.setAttribute(nm, new THREE.BufferAttribute(a, k)); }
  g.setIndex(idx); g.computeBoundingSphere(); return g;
}

// ---------------------------------------------------------------- deslocamento da variante do atlas (cópia em CPU do pzShift do houses.js)
export function pzShiftCPU(r, code) {
  let vi = 0, cols = 1, st0 = 0, st1 = 0;
  if (r < 0.5) return [0, 0];
  else if (r < 1.5) { vi = code[0]; st1 = -0.5; cols = 1; }
  else if (r < 3.5) { vi = code[1]; st0 = 0.125; cols = 4; }
  else if (r < 4.5) { vi = Math.floor(code[2] / 8); st0 = 0.25; st1 = -0.0625; cols = 2; }
  else if (r < 5.5) { vi = code[2] % 8; st0 = 0.125; st1 = -0.0625; cols = 4; }
  else if (r < 6.5) { vi = code[0]; st0 = 0.125; st1 = -0.125; cols = 2; }
  else return [0, 0];
  return [(vi % cols) * st0, Math.floor(vi / cols) * st1];
}

// ---------------------------------------------------------------- Lote: malha única dinâmica com vagas de tamanho fixo
// InstancedMesh de 1 instância (matriz identidade, cor branca, código 0) = o MESMO programa das casas (nada compila no jogo).
// A cor de tinta e a variante do atlas já vêm gravadas nos vértices (cor por vértice e UV deslocado).
const _I = new THREE.Matrix4(), _W = new THREE.Color(1, 1, 1);
export class Lote {
  constructor(scene, mat, sv, si, n, sombra, nome, anel = false) {
    this.sv = sv; this.si = si; this.n = n; this.anel = anel; const V = sv * n;
    const g = this.g = new THREE.BufferGeometry(), at = (k, size) => { const a = new THREE.BufferAttribute(new Float32Array(V * size), size); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', at('p', 3)); g.setAttribute('normal', at('n', 3)); g.setAttribute('uv', at('u', 2)); g.setAttribute('color', at('c', 3)); g.setAttribute('aTint', at('t', 1)); g.setAttribute('aReg', at('r', 1));
    const ix = new THREE.BufferAttribute(V > 65535 ? new Uint32Array(si * n) : new Uint16Array(si * n), 1); ix.setUsage(THREE.DynamicDrawUsage); g.setIndex(ix);
    g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    this.mesh = new THREE.InstancedMesh(g, mat, 1); this.mesh.setMatrixAt(0, _I); this.mesh.setColorAt(0, _W); this.mesh.frustumCulled = false; this.mesh.name = nome;
    this.mesh.castShadow = this.mesh.receiveShadow = !!sombra; scene.add(this.mesh);
    this.free = []; this.hw = 0; this.usados = 0; this.fila = []; this.dono = new Array(n).fill(null); this.aquecer = 4;
  }
  alloc(dono) {
    let s = -1;
    if (this.free.length) s = this.free.pop(); else if (this.hw < this.n) { s = this.hw++; this.g.setDrawRange(0, this.hw * this.si); }
    else if (this.anel && this.fila.length) { s = this.fila.shift(); const d = this.dono[s]; if (d && d.solta) d.solta(); this.limpa(s, true); this.free.pop(); } // o mais velho sai
    if (s < 0) return -1;
    this.usados++; this.dono[s] = dono || null; if (this.anel) this.fila.push(s);
    return s;
  }
  // grava uma vaga: vs = { p, n, u, c, t, r } (arrays planos, mesmo número de vértices ≤ sv) e i (índices locais ≤ si)
  grava(s, vs, I) {
    const g = this.g, A = g.attributes, o = s * this.sv, nv = vs.p.length / 3;
    A.position.array.set(vs.p, o * 3); A.normal.array.set(vs.n, o * 3); A.uv.array.set(vs.u, o * 2); A.color.array.set(vs.c, o * 3); A.aTint.array.set(vs.t, o); A.aReg.array.set(vs.r, o);
    if (nv < this.sv) A.position.array.fill(0, (o + nv) * 3, (o + this.sv) * 3);
    const ix = g.index.array, oi = s * this.si; for (let k = 0; k < this.si; k++) ix[oi + k] = o + (k < I.length ? I[k] : 0);
    for (const [a, k] of [[A.position, 3], [A.normal, 3], [A.uv, 2], [A.color, 3], [A.aTint, 1], [A.aReg, 1]]) { a.addUpdateRange(o * k, this.sv * k); a.needsUpdate = true; }
    g.index.addUpdateRange(oi, this.si); g.index.needsUpdate = true;
  }
  limpa(s, semLivre) {
    const A = this.g.attributes.position, o = s * this.sv; A.array.fill(0, o * 3, (o + this.sv) * 3); A.addUpdateRange(o * 3, this.sv * 3); A.needsUpdate = true;
    this.dono[s] = null; this.usados--;
    if (this.anel) { const i = this.fila.indexOf(s); if (i >= 0) this.fila.splice(i, 1); }
    this.free.push(s);
  }
  info() { return { usados: this.usados, cap: this.n, vertices: this.hw * this.sv }; }
  tick() { this.mesh.visible = this.usados > 0 || this.aquecer > 0; if (this.aquecer > 0) this.aquecer--; }
}

// ---------------------------------------------------------------- material do vidro quebrado (cacos)
export function materialCaco(level) {
  if (level >= 1) return new THREE.MeshStandardMaterial({ color: 0xd8eef4, roughness: 0.04, metalness: 0.15, transparent: true, opacity: 0.5, envMapIntensity: 2.4, side: THREE.DoubleSide, depthWrite: false, emissive: 0x1a2a30 });
  // Leve: Phong (brilho do sol nos cacos, barato: cacos são pequenos na tela)
  return new THREE.MeshPhongMaterial({ color: 0xc4dde6, specular: 0xffffff, shininess: 90, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, emissive: 0x18242a });
}

export { geometrias };
