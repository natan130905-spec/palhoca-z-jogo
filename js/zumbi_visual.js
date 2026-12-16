// zumbis-v1 — visual dos zumbis comuns: partes modeladas (tronco, cabeça com rosto, braços com mão, pernas com sapato), um material
// só com cores e detalhes por instância no sombreador (roupa, pele, cabelo, rasgos, sangue, sujeira, coto) e um corpo único barato
// para longe (LOD, 1 chamada). Mesmas medidas das caixas do dano por parte (historia/zumbi_pose.js CAIXAS): o tiro acerta o que se vê.
// Sem textura baixada: o detalhe é ruído no sombreador (custa só GPU por pixel, nada de memória).
import * as THREE from 'three';

// regiões (atributo aReg): 0 pele, 1 camisa, 2 calça, 3 sapato, 4 cabelo, 5 escuro (boca/olheira), 6 olho, 8 braço (manga pela altura),
// 9 perna (calça/bermuda pela altura), 10 tronco (camisa em cima, calça embaixo), 11 cabelo comprido (some se o estilo não for comprido)
const R = { pele: 0, sapato: 3, cabelo: 4, escuro: 5, olho: 6, braco: 8, perna: 9, tronco: 10, cabeloLongo: 11 };

// anel elíptico em volta de y: lista de [y, rx, rz, cz] → malha (tampas opcionais). reg(y, ang) → região
function tubo(aneis, segs, reg, tampaBaixo = true, tampaCima = true) {
  const pos = [], rg = [], idx = [];
  for (const [y, rx, rz, cz = 0, cx = 0] of aneis) for (let s = 0; s < segs; s++) { const a = s / segs * Math.PI * 2; pos.push(cx + Math.sin(a) * rx, y, cz + Math.cos(a) * rz); rg.push(reg(y, a)); }
  for (let i = 0; i < aneis.length - 1; i++) for (let s = 0; s < segs; s++) {
    const a = i * segs + s, b = i * segs + (s + 1) % segs, c = a + segs, d = b + segs; idx.push(a, c, b, b, c, d); }
  const tampa = (i, sinal) => { const [y, , , cz = 0, cx = 0] = aneis[i], k = pos.length / 3; pos.push(cx, y + sinal * 0.004, cz); rg.push(rg[i * segs]);
    for (let s = 0; s < segs; s++) { const a = i * segs + s, b = i * segs + (s + 1) % segs; if (sinal < 0) idx.push(k, a, b); else idx.push(k, b, a); } };
  if (aneis[0][0] > aneis[aneis.length - 1][0]) { if (tampaCima) tampa(0, 1); if (tampaBaixo) tampa(aneis.length - 1, -1); }
  else { if (tampaBaixo) tampa(0, -1); if (tampaCima) tampa(aneis.length - 1, 1); }
  return { pos, rg, idx };
}
function caixa(x0, x1, y0, y1, z0, z1, reg) {
  const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
  const f = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 4, 7, 3], [1, 2, 6, 5], [3, 7, 6, 2], [0, 1, 5, 4]];
  const pos = [], rg = [], idx = []; // faces separadas (normais retas)
  for (const q of f) { const k = pos.length / 3; for (const i of q) { pos.push(...p[i]); rg.push(reg); } idx.push(k, k + 1, k + 2, k, k + 2, k + 3); }
  return { pos, rg, idx };
}
function esfera(cx, cy, cz, rx, ry, rz, w, h, reg, def) {
  const pos = [], rg = [], idx = [];
  for (let j = 0; j <= h; j++) for (let i = 0; i <= w; i++) {
    const u = i / w * Math.PI * 2, v = j / h * Math.PI, x = Math.sin(v) * Math.sin(u), y = Math.cos(v), z = Math.sin(v) * Math.cos(u);
    const P = [cx + x * rx, cy + y * ry, cz + z * rz]; let r = reg; if (def) r = def(P, x, y, z) ?? reg; pos.push(...P); rg.push(r); }
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const a = j * (w + 1) + i, b = a + 1, c = a + w + 1, d = c + 1; if (j > 0) idx.push(a, c, b); if (j < h - 1) idx.push(b, c, d); }
  return { pos, rg, idx };
}
function juntar(partes, extra) {
  const pos = [], rg = [], idx = [], ex = [], loc = []; for (const [k, p] of partes.entries()) { const b = pos.length / 3; pos.push(...p.pos); rg.push(...p.rg); for (const i of p.idx) idx.push(i + b); if (extra) { for (let i = 0; i < p.rg.length; i++) ex.push(extra[k]); loc.push(...p.loc); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aReg', new THREE.Float32BufferAttribute(rg, 1));
  if (extra) { g.setAttribute('aParte', new THREE.Float32BufferAttribute(ex, 1)); g.setAttribute('aLoc', new THREE.Float32BufferAttribute(loc, 3)); }
  g.setIndex(idx); g.computeVertexNormals(); return g;
}

// ---- partes (espaço de cada parte = o das CAIXAS: tronco/cabeça no centro; braço/perna pendurados do pivô)
export function geoTronco(segs = 12, pesc = 8) {
  const corpo = tubo([[-0.33, 0.2, 0.125, 0], [-0.25, 0.198, 0.122, 0.004], [-0.14, 0.182, 0.114, 0.01], [0.0, 0.196, 0.124, 0.016], [0.13, 0.222, 0.134, 0.014],
    [0.23, 0.242, 0.128, 0.0], [0.295, 0.215, 0.108, -0.01], [0.33, 0.12, 0.075, -0.01]], segs, () => R.tronco);
  const pescoco = tubo([[0.3, 0.058, 0.055, 0.0], [0.42, 0.05, 0.05, 0.012]], pesc, () => R.pele, false, true);
  return juntar([corpo, pescoco]);
}
export function geoCabeca(w = 16, h = 12, simples = false) {
  const cab = esfera(0, 0.005, 0.0, 0.118, 0.148, 0.132, w, h, R.cabelo, (P, x, y, z) => {
    // queixo/maxilar mais estreito, testa, nariz, órbitas e boca afundadas
    if (y < -0.1) { P[0] *= 0.82 + 0.18 * (1 + y); }
    if (z > 0.55 && Math.abs(x) < 0.22 && y < 0.05 && y > -0.35) { P[2] += 0.02 * (1 - Math.abs(x) / 0.22); } // nariz
    const orb = (z > 0.6 && Math.abs(Math.abs(x) - 0.36) < 0.2 && y > 0.0 && y < 0.32);
    if (orb) P[2] -= 0.014;
    const boca = (z > 0.6 && Math.abs(x) < 0.3 && y < -0.42 && y > -0.68);
    if (boca) P[2] -= 0.012;
    if (y > 0.5 && z > 0.6) P[2] += 0.006; // testa
    if (orb) return R.escuro; if (boca) return R.escuro;
    const rosto = z > 0.25 && y < 0.55; const orelha = Math.abs(x) > 0.92 && y > -0.3 && y < 0.25;
    return rosto || orelha || y < -0.2 ? R.pele : R.cabelo;
  });
  const olhos = simples ? [] : [-1, 1].map(s => esfera(s * 0.043, 0.03, 0.112, 0.017, 0.012, 0.01, 6, 4, R.olho));
  const longo = tubo([[0.12, 0.122, 0.11, -0.02], [-0.02, 0.13, 0.115, -0.035], [-0.2, 0.12, 0.09, -0.05]], simples ? 6 : 10, () => R.cabeloLongo, true, false);
  // cabelo comprido: só a metade de trás (a da frente fica dentro da cabeça)
  for (let i = 0; i < longo.pos.length; i += 3) if (longo.pos[i + 2] > -0.01) longo.pos[i + 2] = Math.min(longo.pos[i + 2], -0.01 + (longo.pos[i + 2] + 0.01) * 0.15);
  return juntar([cab, ...olhos, longo]);
}
export function geoBraco(segs = 8, simples = false) {
  const b = tubo(simples ? [[0.03, 0.062, 0.064], [-0.34, 0.05, 0.05, 0.004], [-0.56, 0.038, 0.032]] : [[0.02, 0.06, 0.062], [-0.06, 0.068, 0.066], [-0.2, 0.058, 0.056], [-0.32, 0.05, 0.05, 0.004], [-0.36, 0.05, 0.048, 0.006], [-0.5, 0.043, 0.04, 0.004], [-0.56, 0.038, 0.032]],
    segs, () => R.braco, false, false);
  const mao = tubo(simples ? [[-0.56, 0.04, 0.024], [-0.67, 0.034, 0.016, 0.01]] : [[-0.56, 0.04, 0.024], [-0.6, 0.047, 0.026, 0.004], [-0.64, 0.045, 0.022, 0.008], [-0.67, 0.034, 0.016, 0.01]], segs, () => R.pele, false, true);
  if (simples) return juntar([b, mao]);
  const ombro = esfera(0, 0.01, 0, 0.066, 0.05, 0.066, 8, 4, R.braco);
  return juntar([ombro, b, mao]);
}
export function geoPerna(segs = 8, simples = false) {
  const p = tubo(simples ? [[0.04, 0.1, 0.1], [-0.42, 0.066, 0.066, 0.01], [-0.77, 0.047, 0.047, -0.004]] : [[0.04, 0.1, 0.1], [-0.08, 0.098, 0.096], [-0.3, 0.078, 0.078, 0.006], [-0.4, 0.066, 0.066, 0.01], [-0.46, 0.068, 0.072, 0.004], [-0.66, 0.054, 0.056, -0.006], [-0.77, 0.047, 0.047, -0.004]],
    segs, () => R.perna, false, false);
  const pe = caixa(-0.056, 0.056, -0.85, -0.76, -0.07, 0.15, R.sapato);
  for (let i = 0; i < pe.pos.length; i += 3) if (pe.pos[i + 1] > -0.8 && pe.pos[i + 2] > 0.05) pe.pos[i + 1] -= 0.03; // bico baixo
  return juntar([p, pe]);
}
// longe: corpo inteiro de pé, braços para a frente, numa malha só (aParte: 0 resto, 1 perna E, 2 perna D — balançam no sombreador)
export function geoLonge() {
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler();
  const pega = (g, M) => { const p = g.getAttribute('position'), r = g.getAttribute('aReg'), pos = [], rg = [], loc = []; for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); loc.push(v.x, v.y, v.z); v.applyMatrix4(M); pos.push(v.x, v.y, v.z); rg.push(r.getX(i)); } return { pos, rg, loc, idx: [...g.index.array] }; };
  const t = pega(geoTronco(6, 4), m.compose(v.set(0, 1.18, 0), Q.setFromEuler(E.set(0.15, 0, 0)), new THREE.Vector3(1, 1, 1)));
  const c = pega(geoCabeca(7, 5, true), m.compose(v.set(0, 1.66, 0.12), Q.setFromEuler(E.set(0.15, 0, 0)), new THREE.Vector3(1, 1, 1)));
  const br = [-1, 1].map(s => pega(geoBraco(4, true), m.compose(v.set(0.32 * s, 1.45, 0.05), Q.setFromEuler(E.set(-1.25, 0, 0.08 * s)), new THREE.Vector3(1, 1, 1))));
  const pr = [-1, 1].map(s => pega(geoPerna(4, true), m.compose(v.set(0.12 * s, 0.86, 0), Q.identity(), new THREE.Vector3(1, 1, 1))));
  return juntar([t, c, br[0], br[1], pr[0], pr[1]], [0, 0, 0, 0, 1, 2]);
}

// ---- material (Lambert + cores por instância). iZ (mat4 por instância) = colunas:
//  0: camisa rgb, manga (0 regata · 0,3 curta · 0,62 comprida)   1: calça rgb, comprimento (0,36 bermuda · 0,8 comprida)
//  2: pele rgb, cabelo (0 careca · 1 curto · 2 comprido) + 10 × descalço   3: semente, rasgo 0..1, sangue 0..1, coto (0 · 1 coto · 2 pedaço caído)
// longe: a coluna 3.w é a fase do passo (o coto não aparece de longe).
const VERT_DECL = `attribute float aReg; attribute mat4 iZ;
#ifdef ZLONGE
attribute float aParte; attribute vec3 aLoc;
#endif
varying float vReg; varying vec3 vLoc; varying vec4 vC1; varying vec4 vC2; varying vec4 vC3; varying vec4 vV;
`;
const VERT_MAIN = `#include <begin_vertex>
vReg = aReg; vLoc = position; vC1 = iZ[0]; vC2 = iZ[1]; vC3 = iZ[2]; vV = iZ[3];
if (aReg > 10.5 && mod(iZ[2].w, 10.0) < 1.5) transformed = vec3(0.0, 0.1, -0.05); // cabelo comprido só no estilo 2
#ifdef ZLONGE
vLoc = aLoc; vV.w = 0.0;
if (aParte > 0.5) { float s = (aParte > 1.5 ? 1.0 : -1.0) * sin(iZ[3].w) * 0.55; float yy = transformed.y - 0.86;
  transformed = vec3(transformed.x, 0.86 + yy * cos(s) - transformed.z * sin(s), yy * sin(s) + transformed.z * cos(s)); }
#endif
`;
const FRAG_DECL = `varying float vReg; varying vec3 vLoc; varying vec4 vC1; varying vec4 vC2; varying vec4 vC3; varying vec4 vV;
float zh(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float zn(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(zh(i), zh(i + vec3(1,0,0)), f.x), mix(zh(i + vec3(0,1,0)), zh(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(zh(i + vec3(0,0,1)), zh(i + vec3(1,0,1)), f.x), mix(zh(i + vec3(0,1,1)), zh(i + vec3(1,1,1)), f.x), f.y), f.z); }
vec3 zcor() {
  float sd = vV.x; vec3 q = vLoc + vec3(sd * 13.1, sd * 7.3, sd * 3.7);
  float reg = vReg; float y = vLoc.y;
  float descalco = step(9.5, vC3.w); float cab = mod(vC3.w, 10.0);
  if (reg > 7.5 && reg < 8.5) reg = (-y < vC1.w) ? 1.0 : 0.0;                 // braço: manga até vC1.w
  else if (reg > 8.5 && reg < 9.5) reg = (-y < vC2.w) ? 2.0 : 0.0;            // perna: calça até vC2.w
  else if (reg > 9.5 && reg < 10.5) reg = (y < -0.2) ? 2.0 : 1.0;             // tronco: camisa / calça
  else if (reg > 10.5) reg = 4.0;
  if (reg > 3.5 && reg < 4.5 && cab < 0.5) reg = 0.0;                         // careca
  if (reg > 2.5 && reg < 3.5 && descalco > 0.5) reg = 0.0;                    // descalço
  vec3 pele = vC3.rgb, c;
  float nf = zn(q * 38.0), nm = zn(q * 9.0), ng = zn(q * 3.5);
  if (reg < 0.5) { c = pele * (0.84 + 0.22 * nm) * (0.92 + 0.08 * nf);
    c = mix(c, vec3(0.30, 0.25, 0.30) * (pele.g * 1.6), smoothstep(0.62, 0.8, zn(q * 6.0 + 4.0)) * 0.55);     // hematoma
  } else if (reg < 1.5 || reg < 2.5) { vec3 base = reg < 1.5 ? vC1.rgb : vC2.rgb;
    c = base * (0.8 + 0.2 * nf) * (0.86 + 0.24 * ng);
    if (reg < 1.5) c *= 0.92 + 0.08 * step(0.5, fract(vLoc.y * 30.0 + nf * 0.3)) * step(0.5, zh(vec3(sd)));   // listras em algumas camisas
    float rasgo = smoothstep(1.0 - vV.y * 0.42, 1.0 - vV.y * 0.42 + 0.04, zn(q * 7.0 + 11.0));                   // rasgos mostram a pele
    c = mix(c, pele * 0.8, rasgo); c = mix(c, c * 0.45, smoothstep(0.0, 0.05, rasgo) * (1.0 - rasgo));
  } else if (reg < 3.5) c = vec3(0.09, 0.08, 0.075) * (0.8 + 0.4 * nm);
  else if (reg < 4.5) { float t = zh(vec3(sd * 3.0)); vec3 h = t < 0.4 ? vec3(0.05, 0.04, 0.035) : t < 0.7 ? vec3(0.2, 0.13, 0.08) : t < 0.88 ? vec3(0.42, 0.4, 0.38) : vec3(0.45, 0.36, 0.2);
    c = h * (0.7 + 0.5 * zn(vec3(vLoc.x * 90.0, vLoc.y * 25.0, vLoc.z * 90.0))); }
  else if (reg < 5.5) c = mix(vec3(0.12, 0.02, 0.02), pele * 0.25, 0.4);
  else c = vec3(0.78, 0.76, 0.62);                                                                               // olho leitoso
  // sangue (manchas e escorrido no peito), sujeira de baixo para cima
  float sg = smoothstep(1.0 - vV.z * 0.5, 1.02 - vV.z * 0.5, zn(q * 5.0 + 2.0) * 0.7 + zn(vec3(q.x * 14.0, q.y * 2.5, q.z * 14.0)) * 0.3);
  c = mix(c, vec3(0.24, 0.02, 0.015) * (0.7 + 0.5 * nf), sg * 0.9 * step(reg, 2.5));
  if (vReg > 8.5 && vReg < 9.5) c *= mix(0.72, 1.0, smoothstep(-0.8, -0.35, y));                                // barra suja
  if (vV.w > 0.5) { float cut = vV.w > 1.5 ? step(-0.12, y) : step(y, -0.45);                                   // coto / pedaço: carne
    c = mix(c, mix(vec3(0.33, 0.03, 0.03), vec3(0.75, 0.68, 0.6), step(0.82, zn(q * 30.0))), cut); }
  return c;
}
`;
export function material(longe) {
  const m = new THREE.MeshLambertMaterial({ color: 0xffffff });
  m.onBeforeCompile = (s) => {
    if (longe) s.vertexShader = '#define ZLONGE\n' + s.vertexShader;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_DECL).replace('#include <begin_vertex>', VERT_MAIN);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + FRAG_DECL)
      .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = zcor();');
  };
  m.customProgramCacheKey = () => 'zumbi' + (longe ? 'L' : 'P');
  return m;
}

// ---- aparência de cada zumbi (sorteada uma vez): roupas, pele, cabelo, rasgos, sangue, porte
const CAMISAS = [0x6b2a2a, 0x2d4a6b, 0x4a5a3a, 0x8a8a7a, 0x3a3a3a, 0x7a6a3a, 0x5a3a6a, 0xa0a090, 0x2a5a5a, 0xb8b2a2, 0x8a3a2a, 0x3d5a8a, 0xc8a040, 0x5a7050, 0x9a5a6a, 0x2a2a30];
const CALCAS = [0x2a2f3a, 0x3a3226, 0x1e1e1e, 0x4a4a5a, 0x5a4630, 0x34465e, 0x6a6050, 0x2e3a2a];
// peles de vários tons (do claro ao negro), todas puxadas para o cinza-esverdeado e sem sangue
const PELES = [0xa9ad94, 0x9aa48a, 0x8c9a80, 0x8a8470, 0x7a7060, 0x6a6052, 0x5a5048, 0x4a443c, 0xb0a898, 0x929a88];
const corV = (h, out, k) => { out[k] = ((h >> 16) & 255) / 255 * 0.9; out[k + 1] = ((h >> 8) & 255) / 255 * 0.9; out[k + 2] = (h & 255) / 255 * 0.9; }; // cores do sRGB aproximadas
export function aparencia(rnd = Math.random) {
  const a = new Float32Array(16), pick = (L) => L[(rnd() * L.length) | 0];
  const lin = (h, k) => { corV(h, a, k); for (let i = 0; i < 3; i++) a[k + i] = Math.pow(a[k + i], 2.2) * 1.15; };
  const camisa = pick(CAMISAS), calca = pick(CALCAS), pele = pick(PELES);
  lin(camisa, 0); a[3] = [0, 0.3, 0.3, 0.62, 0.62][(rnd() * 5) | 0];
  lin(calca, 4); a[7] = rnd() < 0.22 ? 0.36 : 0.8;
  lin(pele, 8); a[11] = [0, 1, 1, 1, 2, 2][(rnd() * 6) | 0] + (rnd() < 0.12 ? 10 : 0);
  a[12] = rnd(); a[13] = 0.2 + rnd() * 0.8; a[14] = rnd() * rnd(); a[15] = 0;
  return { ap: a, camisa, calca, pele, esc: [0.92 + rnd() * 0.17, 0.95 + rnd() * 0.11], manca: rnd() < 0.3 ? 0.4 + rnd() * 0.5 : 0, bracoCaido: rnd() < 0.25 ? (rnd() < 0.5 ? 0 : 1) : -1, inclina: (rnd() - 0.5) * 0.5 };
}

// malhas instanciadas: perto (tronco, cabeça, braços, pernas), longe (corpo único), pedaços caídos (braço, perna)
export function criarMalhas(scene, max, maxPed) {
  const mp = material(false), ml = material(true);
  const mk = (g, n, m) => { const ia = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); ia.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iZ', ia);
    const x = new THREE.InstancedMesh(g, m, n); x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.frustumCulled = false; x.count = 0; scene.add(x); return x; };
  const gB = geoBraco(), gP = geoPerna();
  return { torso: mk(geoTronco(), max, mp), head: mk(geoCabeca(), max, mp), arm: mk(gB, max * 2, mp), leg: mk(gP, max * 2, mp), longe: mk(geoLonge(), max, ml),
    pedB: mk(gB.clone(), maxPed, mp), pedP: mk(gP.clone(), maxPed, mp), materiais: [mp, ml] };
}
export const tris = (g) => (g.index ? g.index.count : g.getAttribute('position').count) / 3;
