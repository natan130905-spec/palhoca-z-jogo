// carro-interior-v1 — modelo do carro dirigível, refeito do zero no código (sem arquivo, sem marca, sem logo, sem placa com texto).
// Antes (veiculos-v1): peças do carro-base de caixas (4,2 m, cabine de blocos, "bloco branco" por dentro). Agora: sedã médio genérico
// com MEDIDAS REAIS (4,62 × 1,82 × 1,46 m, entre-eixos 2,72, rodas de 0,66 m) e lataria de superfície contínua:
//  - lataria = grade (estações ao longo do carro × seção transversal arredondada), parte de baixo + cabine (estufa) por cima; caixas de roda
//    recortadas no arco; frisos das portas/capô/tampa (vãos escuros); faróis, lanternas, grade, para-choques, retrovisores, maçanetas, limpadores;
//  - vidros: laterais/traseiro fumê; para-brisa com textura própria (sujeira, faixa preta da borda, arco limpo dos limpadores, trinca);
//  - rodas com pneu de perfil redondo, aro de 5 raios, disco de freio;
//  - CABINE inteira: painel com quadro de instrumentos (ponteiros de verdade: velocidade, gasolina, condição; luzes de aviso), multimídia grande
//    no centro (rádio/YouTube), saídas de ar, porta-luvas que abre, console, câmbio, freio de mão que sobe, volante redondo de 3 raios,
//    bancos com abas, forros de porta (apoio de braço, maçaneta, alto-falante), colunas A/B/C e forro do teto (casca interna da estufa),
//    quebra-sóis que abaixam, retrovisor interno, tapete, pedais;
//  - desgaste: sujeira/lama embaixo, ferrugem nas bordas, poeira, manchas e arranhões (textura "encardido" 256² gerada uma vez + cor por vértice),
//    sombra de contato assada por vértice (AO barato: chão, cantos, caixas de roda).
// Desenho: 1 material "corpo" (cor por vértice × encardido; atributo aMat = brilho por vértice: pintura brilha, plástico/tecido não;
// aMat < 0 = interior, que recebe o brilho do painel à noite). Perto: ~20 chamadas no carro em uso; longe = 1 malha (LOD).
// Eixos (iguais a veiculos_fisica.js): +z frente, +y cima, +x ESQUERDA do motorista; chão em y = 0. Motorista à esquerda (Brasil).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { encadearShader } from './shaderutil.js';
import { texturasCabine } from './veiculos_cabine.js';

export const DIM = { comp: 4.62, larg: 1.82, alt: 1.46, eixoZ: 1.36, rodaX: 0.79, rodaR: 0.33, rodaL: 0.22 };
export const RODAS = ['roda_de', 'roda_dd', 'roda_te', 'roda_td'];
export const PORTAS = ['porta_de', 'porta_dd', 'porta_te', 'porta_td'];
export const CORES = [0xc9c9c4, 0x2a2b2d, 0x7c1d1a, 0x1f3a66, 0x8d9094, 0xe6e4dc, 0x2f4f3a, 0xa8862c];
// pontos do motorista e do volante (coordenadas do carro). Olho um pouco à direita do centro do volante (o volante fica à esquerda/embaixo na
// tela, perto do dedão esquerdo); banco baixo (cabeça com folga do teto: 1,13 m × forro a ~1,41 m).
export const OLHO = new THREE.Vector3(0.31, 1.17, -0.40); // carro-interior-v1: 1,17 = o quadro aparece por cima do aro (folga do teto 0,24 m)
export const VOLANTE = { c: new THREE.Vector3(0.37, 0.89, 0.12), raio: 0.185, incl: 0.5 }; // centro do aro, raio, inclinação (rad, topo para trás)
export const PONTOS = { porta: new THREE.Vector3(0.95, 0.75, 0.35), mala: new THREE.Vector3(0, 0.95, -2.35), capo: new THREE.Vector3(0, 0.9, 2.35), tanque: new THREE.Vector3(-0.95, 0.8, -1.55) };
// peças do interior que o jogador toca (coordenadas do carro): multimídia, porta-luvas, quebra-sóis
export const TELA = { c: new THREE.Vector3(0.0, 1.02, 0.42), w: 0.30, h: 0.17, incl: 0.32 }; // incl = rotation.x: topo para a frente (olha para o motorista e um pouco para cima)
export const LUVAS = { pivo: new THREE.Vector3(-0.42, 0.715, 0.385), w: 0.38, h: 0.15 };
export const PALAS = { e: new THREE.Vector3(0.38, 1.385, 0.08), d: new THREE.Vector3(-0.36, 1.385, 0.08), w: 0.36, h: 0.16 };
export const CHAVE = new THREE.Vector3(0.215, 0.80, 0.392);   // ignição (à direita da coluna; a chave gira em z)
export const FAROL_BT = new THREE.Vector3(0.64, 0.80, 0.405); // botão giratório dos faróis (à esquerda da coluna)
export const BOTOES_VIDRO = new THREE.Vector3(0.785, 0.727, -0.02); // 4 botões dos vidros no apoio de braço da porta do motorista (2×2)
// quadro: na frente da face do painel (antes ficava DENTRO dele e não aparecia); visto por cima do aro
export const CLUSTER = { c: new THREE.Vector3(0.37, 0.995, 0.425), w: 0.30, h: 0.112, incl: 0.42 };

// ------------------------------------------------------------------------------------------------ utilidades de geometria
const _c = new THREE.Color(), _n = new THREE.Vector3(), _p = new THREE.Vector3();
// cor/brilho/UV numa geometria (não indexada). cor = [r,g,b] ou função (p, n) → [r,g,b]; mat = brilho (0..1; <0 = interior, brilho = mat+1)
function pinta(g, cor, mat = 0) {
  if (g.index) g = g.toNonIndexed();
  if (!g.attributes.normal) g.computeVertexNormals();
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, C = new Float32Array(n * 4), M = new Float32Array(n), U = new Float32Array(n * 2);
  let fixa = null; if (!(typeof cor === 'function')) { if (!Array.isArray(cor)) { _c.set(cor); fixa = [_c.r, _c.g, _c.b]; } else fixa = cor; }
  for (let i = 0; i < n; i++) {
    _p.fromBufferAttribute(P, i); _n.fromBufferAttribute(N, i);
    const c = fixa || cor(_p, _n); C[i * 4] = c[0]; C[i * 4 + 1] = c[1]; C[i * 4 + 2] = c[2]; C[i * 4 + 3] = c.length > 3 ? c[3] : -1; M[i] = mat;
    const ax = Math.abs(_n.x), ay = Math.abs(_n.y), az = Math.abs(_n.z); // UV por projeção na caixa (encardido)
    if (ay >= ax && ay >= az) { U[i * 2] = _p.z * 0.9; U[i * 2 + 1] = _p.x * 0.9; } else if (ax >= az) { U[i * 2] = _p.z * 0.9; U[i * 2 + 1] = _p.y * 0.9; } else { U[i * 2] = _p.x * 0.9; U[i * 2 + 1] = _p.y * 0.9 + 0.37; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 4)); g.setAttribute('aMat', new THREE.BufferAttribute(M, 1)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color', 'aMat', 'uv'].includes(k)) g.deleteAttribute(k);
  return g;
}
const junta = (gs) => { gs = gs.filter(Boolean);
  if (gs.some(g => g.attributes.aJanela)) for (const g of gs) if (!g.attributes.aJanela) g.setAttribute('aJanela', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count), 1));
  const g = mergeGeometries(gs); g.computeBoundingSphere(); g.computeBoundingBox(); return g; };
const _e = new THREE.Euler(), _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
// geometria posta no carro: posição [x,y,z], rotação [rx,ry,rz] (ordem XYZ)
function poe(g, pos, rot) { if (rot) g.applyMatrix4(_m4.makeRotationFromEuler(_e.set(rot[0] || 0, rot[1] || 0, rot[2] || 0))); if (pos) g.translate(pos[0], pos[1], pos[2]); return g; }
const rcaixa = (w, h, d, r, pos, rot, cor, mat, seg = 1) => pinta(poe(new RoundedBoxGeometry(w, h, d, seg, Math.min(r, Math.min(w, h, d) / 2 - 1e-4)), pos, rot), cor, mat);
const caixa = (w, h, d, pos, rot, cor, mat) => pinta(poe(new THREE.BoxGeometry(w, h, d), pos, rot), cor, mat);
const cil = (rt, rb, h, seg, pos, rot, cor, mat, aberto = false) => pinta(poe(new THREE.CylinderGeometry(rt, rb, h, seg, 1, aberto), pos, rot), cor, mat);
// espelha em x (lado direito) mantendo a face para fora (inverte a ordem dos vértices)
function espelhaX(g) {
  g = g.clone(); const P = g.attributes.position, N = g.attributes.normal;
  for (let i = 0; i < P.count; i++) { P.setX(i, -P.getX(i)); N.setX(i, -N.getX(i)); }
  for (const k of Object.keys(g.attributes)) { const A = g.attributes[k], s = A.itemSize, a = A.array;
    for (let t = 0; t < A.count; t += 3) for (let c = 0; c < s; c++) { const i1 = (t + 1) * s + c, i2 = (t + 2) * s + c, x = a[i1]; a[i1] = a[i2]; a[i2] = x; } }
  return g;
}
// ruído determinístico barato (hash 3D) para sujeira/ferrugem por vértice
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function ruido(x, y, z) { // valor suave 0..1 (interpolação trilinear do hash numa grade de 0,25 m)
  const f = 4, X = x * f, Y = y * f, Z = z * f, ix = Math.floor(X), iy = Math.floor(Y), iz = Math.floor(Z), fx = X - ix, fy = Y - iy, fz = Z - iz;
  const s = (t) => t * t * (3 - 2 * t), u = s(fx), v = s(fy), w = s(fz); let r = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) r += hash3(ix + a, iy + b, iz + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
  return r;
}
const sst = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
// curva por pontos (z crescente) com interpolação cúbica de Hermite (sem quinas)
function curva(pts) {
  return (z) => {
    if (z <= pts[0][0]) return pts[0][1]; const n = pts.length; if (z >= pts[n - 1][0]) return pts[n - 1][1];
    let i = 0; while (z > pts[i + 1][0]) i++;
    const [z0, y0] = pts[i], [z1, y1] = pts[i + 1], h = z1 - z0, t = (z - z0) / h;
    const m = (k) => { const a = pts[Math.max(0, k - 1)], b = pts[Math.min(n - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
    const m0 = m(i) * h, m1 = m(i + 1) * h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * y0 + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * y1 + (t3 - t2) * m1;
  };
}

// ------------------------------------------------------------------------------------------------ perfis da lataria
const ZF = 2.31, ZT = -2.31, W0 = 0.91;
const yBelt = curva([[-2.31, 0.90], [-2.25, 0.975], [-2.05, 1.005], [-1.6, 1.01], [-1.0, 1.0], [0.0, 0.985], [0.92, 0.965], [1.5, 0.915], [2.0, 0.86], [2.22, 0.80], [2.31, 0.72]]);
const yBase = curva([[-2.31, 0.36], [-2.2, 0.30], [-1.9, 0.29], [1.85, 0.28], [2.15, 0.25], [2.31, 0.30]]);
const Z_ESTUFA = [-1.50, 0.93];
const yTeto = curva([[-1.50, 1.002], [-1.30, 1.17], [-1.05, 1.34], [-0.80, 1.43], [-0.40, 1.462], [0.0, 1.455], [0.18, 1.415], [0.55, 1.19], [0.93, 0.966]]);
function meiaLarg(z) { // meia-largura na planta (cantos arredondados)
  if (z > 1.86) { const t = (z - 1.86) / (ZF - 1.86); return W0 * Math.sqrt(1 - 0.52 * t * t * (0.6 + 0.4 * t)); }
  if (z < -1.96) { const t = (-1.96 - z) / (-1.96 - ZT); return W0 * Math.sqrt(1 - 0.42 * t * t * (0.6 + 0.4 * t)); }
  return W0;
}
const EIXOS = [DIM.eixoZ, -DIM.eixoZ], RA = 0.435, Y_EIXO = DIM.rodaR;
const arcoY = (z) => { for (const e of EIXOS) { const d = Math.abs(z - e); if (d < RA) return Y_EIXO + Math.sqrt(RA * RA - d * d) - 0.01; } return -1; };
// vãos (frisos) e portas
const VAO = { pd: 0.93, pm: -0.45, pt: -1.13, capo: 0.985, mala: -1.56 };
const PORTA_Z = { de: [VAO.pm, VAO.pd], te: [VAO.pt, VAO.pm] };
// seção de baixo (meia, +x): pontos (x, y) na estação z
function secaoBaixo(z) {
  const w = meiaLarg(z), yb = yBase(z), yt = yBelt(z), crown = z > VAO.capo ? 1 : z < VAO.mala ? 0.6 : 0.3;
  const yMax = Math.min(0.64, yt - 0.15), yRef = Math.min(0.52, yMax - 0.08);
  const S = [[0, yb + 0.03], [0.80 * w, yb], [0.95 * w, yb + 0.06], [0.993 * w, yRef], [w, yMax], [0.988 * w, yt - 0.09], [0.962 * w, yt - 0.014], [0.90 * w, yt + 0.008], [0.58 * w, yt + 0.028 * crown + 0.004], [0, yt + 0.038 * crown + 0.006]];
  const ay = arcoY(z); if (ay > 0) for (let j = 1; j <= 3; j++) if (S[j][1] < ay) { S[j][1] = ay; S[j][0] = Math.min(S[j][0], 0.985 * w) - (j === 1 ? 0.06 : 0); }
  return S;
}
// seção da estufa (meia): da linha da cintura ao meio do teto
function secaoCabine(z) {
  const w = meiaLarg(z), y0 = yBelt(z), yr = Math.max(y0, yTeto(z)), h = yr - y0, wb = 0.925 * w, xr = wb - Math.min(0.165, 0.36 * h) - 0.01;
  return [[wb, y0], [wb - 0.008 - 0.02 * h, y0 + 0.045 * h], [wb - 0.17 * h, y0 + 0.52 * h], [xr + 0.012, y0 + Math.max(0, h - 0.06)], [xr, yr - 0.034 * Math.min(1, h / 0.3)], [xr * 0.74, yr - 0.012], [xr * 0.38, yr - 0.002], [0, yr]];
}
// estações ao longo do carro (com pares bem juntos nos vãos)
function estacoes(passo, extras) {
  const s = new Set(); for (let z = ZT; z <= ZF + 1e-6; z += passo) s.add(+z.toFixed(4)); s.add(ZF);
  for (const z of extras) s.add(+z.toFixed(4));
  return [...s].filter(z => z >= ZT && z <= ZF).sort((a, b) => a - b);
}

// ------------------------------------------------------------------------------------------------ cores e desgaste
const COR = { vao: [0.03, 0.03, 0.03], baixo: [0.05, 0.05, 0.05], plastico: [0.09, 0.09, 0.095], borracha: [0.035, 0.035, 0.035], cromo: [0.62, 0.63, 0.64],
  lama: [0.30, 0.26, 0.20], ferrugem: [0.40, 0.21, 0.10], farol: [0.78, 0.80, 0.82], lanterna: [0.55, 0.05, 0.04], seta: [0.85, 0.45, 0.08], placa: [0.82, 0.82, 0.78],
  painel: [0.10, 0.10, 0.105], painelTopo: [0.075, 0.075, 0.08], tecido: [0.20, 0.19, 0.18], tecidoClaro: [0.30, 0.285, 0.265], forro: [0.50, 0.47, 0.42], tapete: [0.09, 0.085, 0.08], porta: [0.16, 0.155, 0.15] };
// pintura gasta: poeira por cima, lama embaixo, ferrugem nas bordas (cor por vértice; o encardido da textura soma o detalhe fino)
// [r,g,b,a]: cor por cima da pintura e quanto ela cobre (a); o sombreador faz mix(cor do carro, rgb, a). a = −1: não é pintura.
const POEIRA = [0.62, 0.6, 0.55];
function sobre(c, cor, t) { // mistura mais uma camada (cor, t) por cima de c
  if (t <= 0) return c; const A = c[3] < 0 ? 0 : c[3], An = 1 - (1 - A) * (1 - t);
  return [(c[0] * A * (1 - t) + cor[0] * t) / An, (c[1] * A * (1 - t) + cor[1] * t) / An, (c[2] * A * (1 - t) + cor[2] * t) / An, An];
}
function corPintura(seed) {
  return (p, n) => {
    const r = ruido(p.x + seed, p.y, p.z), r2 = ruido(p.x * 2.3, p.y * 2.3 + seed, p.z * 2.3);
    let c = [0, 0, 0, 0];
    c = sobre(c, POEIRA, 0.3 * sst(0.4, 0.95, n.y) * r);                                                     // poeira no teto/capô
    c = sobre(c, COR.lama, 0.75 * (1 - sst(0.28, 0.62, p.y)) * (0.55 + 0.45 * r));                           // lama embaixo
    const borda = Math.max(1 - sst(0.29, 0.42, p.y), arcoY(p.z) > 0 && p.y < arcoY(p.z) + 0.1 ? 1 : 0, Math.abs(p.z) > 2.15 ? 0.6 : 0);
    c = sobre(c, COR.ferrugem, Math.max(0, borda * 0.6 * sst(0.5, 0.8, r2), sst(0.88, 0.95, r2) * 0.55));  // ferrugem
    return c;
  };
}
const PINT = [0, 0, 0, 0]; // pintura limpa (só a cor do carro)
// AO barato do interior: mais escuro embaixo e no fundo dos cantos
const aoInt = (c, p) => { const k = 0.48 + 0.52 * sst(0.3, 0.95, p.y); return [c[0] * k, c[1] * k, c[2] * k]; };
const gasto = (base, seed, k = 0.25) => (p) => { const r = ruido(p.x * 3 + seed, p.y * 3, p.z * 3); return aoInt(mix3(base, [base[0] * 1.5 + 0.04, base[1] * 1.45 + 0.035, base[2] * 1.35 + 0.03], k * sst(0.55, 0.9, r)), p); };

// ------------------------------------------------------------------------------------------------ lataria (grade) → listas por nó
// Devolve { no → [geometrias] } com: carroceria, portas (no espaço do CARRO; o pivô é tirado depois), vidros, parabrisa, interior (casca interna)
function lataria(seed, lod) {
  const out = { carroceria: [], vidros: [], parabrisa: [], porta_de: [], porta_dd: [], porta_te: [], porta_td: [], tampa_mala: [] };
  const corP = corPintura(seed);
  const ex = lod ? [VAO.pd, VAO.pm, VAO.pt] : [];
  if (!lod) for (const v of [VAO.pd, VAO.pm, VAO.pt, VAO.capo, VAO.mala]) ex.push(v - 0.0055, v + 0.0055);
  if (!lod) for (const e of EIXOS) for (let k = -8; k <= 8; k++) ex.push(e + RA * Math.sin(k / 8 * Math.PI / 2));
  ex.push(2.27, 2.29, -2.27, -2.29, ...Z_ESTUFA, -1.10, -0.95, -0.24, -0.13, 0.18, 0.62);
  const Z = estacoes(lod ? 0.22 : 0.075, ex);
  // ---- parte de baixo
  const jsB = lod ? [0, 2, 4, 6, 7, 9] : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
  grade(out, Z, (z) => { const S = secaoBaixo(z); return jsB.map(j => S[j]); }, (zm, j, lado) => {
    const jj = jsB[j], jn = jsB[j + 1];
    if (jj === 0) return { no: 'carroceria', cor: COR.baixo, mat: 0 };                         // fundo (e forro da caixa de roda)
    if (jj >= 7 && zm > Z_ESTUFA[0] + 0.005 && zm < Z_ESTUFA[1] - 0.005) return null;            // por baixo da estufa: aberto (é a cabine)
    const vaoZ = (v) => Math.abs(zm - v) < 0.0056;
    if (!lod && jj >= 1 && jn <= 6 && [VAO.pd, VAO.pm, VAO.pt].some(vaoZ) && zm > -1.2) return { no: 'carroceria', cor: COR.vao, mat: 0 };
    if (!lod && jj >= 7 && (vaoZ(VAO.capo) || vaoZ(VAO.mala))) return { no: 'carroceria', cor: COR.vao, mat: 0 };
    let no = 'carroceria';
    if (jj >= 1 && jn <= 6 && arcoY(zm) < 0) for (const [k, [a, b]] of Object.entries(PORTA_Z)) if (zm > a + 0.006 && zm < b - 0.006) no = 'porta_' + k[0] + (lado > 0 ? 'e' : 'd');
    if (jj >= 7 && zm < VAO.mala - 0.006 && zm > -2.24) no = 'tampa_mala';
    if (jj === 1) return { no, cor: (p, n) => sobre(corP(p, n), COR.plastico, 0.6), mat: 0.2 };  // soleira/saia (meio plástico)
    return { no, cor: corP, mat: 1 };
  }, lod);
  // ---- estufa (teto, colunas e vidros)
  const Zc = Z.filter(z => z >= Z_ESTUFA[0] - 1e-6 && z <= Z_ESTUFA[1] + 1e-6), jsC = lod ? [0, 2, 4, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
  grade(out, Zc, (z) => { const S = secaoCabine(z); return jsC.map(j => S[j]); }, (zm, j, lado) => {
    const B0 = VAO.pm - 0.055, B1 = VAO.pm + 0.055; // coluna B (preta) em volta do vão das portas
    const jj = jsC[j], jan = jj >= 1 && jj <= 2 ? (zm > B1 && zm < 0.62 ? (lado > 0 ? 1 : 2) : zm > -0.95 && zm < B0 ? (lado > 0 ? 3 : 4) : 0) : 0;
    const vid = (nome) => ({ no: lod ? 'carroceria' : nome, cor: lod ? [0.05, 0.065, 0.075] : [1, 1, 1], mat: 0.9, vidro: true, jan });
    const preto = { no: 'carroceria', cor: COR.borracha, mat: 0.3 }, pint = { no: 'carroceria', cor: corP, mat: 1 };
    if (zm > 0.18) { if (jj >= 4) return vid('parabrisa'); if (jj === 3) return pint; if (jj === 0) return preto; return zm < 0.62 ? vid('vidros') : pint; }
    if (zm > -0.95) { if (jj >= 4) return pint; if (jj === 3 || jj === 0) return preto; return zm > B0 && zm < B1 ? preto : vid('vidros'); }
    if (jj >= 4) return zm > -1.46 ? vid('vidros') : pint;
    if (jj === 0 || jj === 3) return lod ? pint : preto; return zm > -1.10 ? vid('vidros') : pint;
  }, lod, 'cab');
  return out;
}
// grade de seção × estações → triângulos (os dois lados), cada quadrilátero com a sua cor (vértices próprios: o friso não borra),
// normais suaves da grade. classifica(zm, j, lado) → { no, cor, mat, vidro }. Também gera a casca INTERNA (forro) na estufa e nas portas.
function grade(out, Z, secao, classifica, lod, tipo = 'baixo') {
  const nz = Z.length, S = Z.map(secao), ns = S[0].length;
  // pontos e normais (lado +x); o lado −x é o espelho
  const P = (i, j) => [S[i][j][0], S[i][j][1], Z[i]];
  const N = []; for (let i = 0; i < nz; i++) { N[i] = []; for (let j = 0; j < ns; j++) N[i][j] = [0, 0, 0]; }
  const tri = (a, b, c, na, nb, nc) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; for (const q of [na, nb, nc]) { q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; } };
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < ns - 1; j++) { tri(P(i, j), P(i + 1, j), P(i + 1, j + 1), N[i][j], N[i + 1][j], N[i + 1][j + 1]); tri(P(i, j), P(i + 1, j + 1), P(i, j + 1), N[i][j], N[i + 1][j + 1], N[i][j + 1]); }
  for (let i = 0; i < nz; i++) for (let j = 0; j < ns; j++) { const q = N[i][j], l = Math.hypot(...q) || 1; q[0] /= l; q[1] /= l; q[2] /= l; if (S[i][j][0] === 0) q[0] = 0; }
  // orientação: a normal média deve apontar para fora (do eixo do carro para o ponto)
  const grupos = new Map(); // chave no|vidro → { pos, nor, cores... }
  const pega = (k) => { let g = grupos.get(k); if (!g) { g = { pos: [], nor: [], cor: [], mat: [], jan: [] }; grupos.set(k, g); } return g; };
  const inter = new Map();
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < ns - 1; j++) for (const lado of [1, -1]) {
    const zm = (Z[i] + Z[i + 1]) / 2, cl = classifica(zm, j, lado); if (!cl) continue;
    const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]];
    const pts = q.map(([a, b]) => { const p = P(a, b); return [p[0] * lado, p[1], p[2]]; }), nrs = q.map(([a, b]) => { const n = N[a][b]; return [n[0] * lado, n[1], n[2]]; });
    // sentido: para fora (do eixo do carro, em y 0,62, para o ponto) — a ordem dos vértices e as normais seguem a mesma regra
    const c0 = pts[0], c1 = pts[1], c2 = pts[2], u = [c1[0] - c0[0], c1[1] - c0[1], c1[2] - c0[2]], v = [c2[0] - c0[0], c2[1] - c0[1], c2[2] - c0[2]];
    const fn = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const cx = (c0[0] + c1[0] + c2[0]) / 3, cy = (c0[1] + c1[1] + c2[1]) / 3, czz = (c0[2] + c1[2] + c2[2]) / 3;
    const fora = [cx, cy - 0.62, czz - Math.max(-1.6, Math.min(1.6, czz))];
    const flip = fn[0] * fora[0] + fn[1] * fora[1] + fn[2] * fora[2] < 0;
    for (const n of nrs) if (n[0] * fora[0] + n[1] * fora[1] + n[2] * fora[2] < 0) { n[0] *= -1; n[1] *= -1; n[2] *= -1; }
    const ord = flip ? [0, 2, 1, 3, 5, 4] : [0, 1, 2, 3, 4, 5];
    const k = cl.no, g = pega(k);
    for (const o of ord) { g.pos.push(...pts[o]); g.nor.push(...nrs[o]); g.cor.push(cl.cor); g.mat.push(cl.mat); g.jan.push(cl.jan || 0); }
    // casca interna (forro): estufa não-vidro e portas/laterais da parte de baixo dentro da cabine
    if (!lod && !cl.vidro && (tipo === 'cab' ? true : (j >= 2 && j <= 6 && zm > -1.62 && zm < 0.95))) {
      const ki = k.startsWith('porta') ? k : 'carroceria', gi = inter.get(ki) || (inter.set(ki, { pos: [], nor: [], cor: [], mat: [] }), inter.get(ki));
      const ordI = flip ? [0, 1, 2, 3, 4, 5] : [0, 2, 1, 3, 5, 4];
      const corI = tipo === 'cab' ? (j >= 4 ? COR.forro : [0.24, 0.23, 0.215]) : COR.porta;
      for (const o of ordI) { const p = pts[o], n = nrs[o], d = tipo === 'cab' ? 0.035 : 0.05; gi.pos.push(p[0] - n[0] * d, p[1] - n[1] * d, p[2] - n[2] * d); gi.nor.push(-n[0], -n[1], -n[2]); gi.cor.push(corI); gi.mat.push(-1); }
    }
  }
  const monta = (g, interno) => {
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(g.pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(g.nor, 3));
    const n = g.pos.length / 3, C = new Float32Array(n * 4), M = new Float32Array(n);
    for (let i = 0; i < n; i++) { _p.fromArray(g.pos, i * 3); _n.fromArray(g.nor, i * 3); let c = g.cor[i]; if (typeof c === 'function') c = c(_p, _n); if (interno) c = gasto(c, 3.1, 0.3)(_p);
      C[i * 4] = c[0]; C[i * 4 + 1] = c[1]; C[i * 4 + 2] = c[2]; C[i * 4 + 3] = c.length > 3 ? c[3] : -1; M[i] = g.mat[i]; }
    const geo2 = pinta(geo, (p) => [0, 0, 0], 0); geo2.setAttribute('color', new THREE.BufferAttribute(C, 4)); geo2.setAttribute('aMat', new THREE.BufferAttribute(M, 1));
    if (g.jan && g.jan.some(x => x)) geo2.setAttribute('aJanela', new THREE.Float32BufferAttribute(g.jan, 1)); // vidros que descem (1..4)
    return geo2;
  };
  for (const [k, g] of grupos) if (g.pos.length) (out[k] || (out[k] = [])).push(monta(g, false));
  for (const [k, g] of inter) if (g.pos.length) (out[k] || (out[k] = [])).push(monta(g, true));
  // tampas das pontas (frente e traseira) — só na parte de baixo
  if (tipo === 'baixo') for (const [i, s] of [[nz - 1, 1], [0, -1]]) {
    const pos = [], nor = [], ring = []; for (let j = 0; j < ns; j++) ring.push(P(i, j)); const mirror = ring.slice().reverse().map(p => [-p[0], p[1], p[2]]);
    const loop = [...ring, ...mirror.slice(1, -1)], cy = loop.reduce((a, p) => a + p[1], 0) / loop.length, cz = Z[i] + s * 0.03;
    for (let k = 0; k < loop.length; k++) { const a = loop[k], b = loop[(k + 1) % loop.length]; const t = s > 0 ? [a, b, [0, cy, cz]] : [b, a, [0, cy, cz]];
      for (const p of t) { pos.push(...p); nor.push(0, 0, s); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
    // garante a face para fora (+z na frente, −z atrás)
    const nn = g.attributes.normal; let soma = 0; for (let k = 0; k < nn.count; k++) soma += nn.getZ(k); if (soma * s < 0) { const a = g.attributes.position.array; for (let t = 0; t < a.length; t += 9) for (let c = 0; c < 3; c++) { const x = a[t + 3 + c]; a[t + 3 + c] = a[t + 6 + c]; a[t + 6 + c] = x; } g.computeVertexNormals(); }
    out.carroceria.push(pinta(g, (p, n) => p.y < 0.5 ? COR.plastico : COR.vao, 0.2));
  }
}

// ------------------------------------------------------------------------------------------------ peças de fora (faróis, lanternas, para-choques…)
function detalhesFora(lod) {
  const L = [], luz = [];
  for (const s of [1, -1]) {
    const w = meiaLarg(2.2);
    // faróis (lente) e piscas — vão no nó 'luzes' (acende à noite)
    luz.push(rcaixa(0.34, 0.085, 0.07, 0.03, [s * (w - 0.24), 0.715, ZF - 0.06], [0.08, s * 0.42, 0], COR.farol, 0.95));
    luz.push(rcaixa(0.10, 0.035, 0.05, 0.015, [s * (w - 0.08), 0.66, ZF - 0.16], [0, s * 0.75, 0], COR.seta, 0.8));
    const wt = meiaLarg(-2.22);
    luz.push(rcaixa(0.30, 0.10, 0.06, 0.025, [s * (wt - 0.17), 0.86, ZT + 0.05], [0, -s * 0.38, 0], COR.lanterna, 0.9));
    if (lod) continue;
    // moldura do farol (cromo escurecido) e da lanterna
    L.push(rcaixa(0.37, 0.105, 0.05, 0.03, [s * (w - 0.245), 0.715, ZF - 0.08], [0.08, s * 0.42, 0], COR.plastico, 0.6));
    // retrovisor externo (capa pintada + base preta) e maçanetas
    L.push(rcaixa(0.19, 0.11, 0.08, 0.035, [s * 1.0, 1.06, 0.74], [0, 0, s * -0.1], PINT, 1), caixa(0.07, 0.04, 0.06, [s * 0.92, 1.02, 0.76], null, COR.plastico, 0.3));
    L.push(caixa(0.012, 0.09, 0.15, [s * 1.085, 1.06, 0.735], [0, 0, s * -0.1], [0.08, 0.09, 0.1], 0.95)); // espelho
    for (const z of [0.05, -0.98]) L.push(rcaixa(0.03, 0.03, 0.13, 0.012, [s * (W0 + 0.003), 0.895, z], null, COR.cromo, 0.9));
    // frisos de borracha da janela (baixo) já estão na estufa; para-lama: lábio escuro do arco
  }
  if (!lod) {
    // grade dianteira, entrada de ar de baixo, para-choque (lábio preto), placa em branco (sem texto)
    L.push(rcaixa(0.78, 0.13, 0.05, 0.03, [0, 0.62, ZF - 0.02], null, [0.04, 0.04, 0.045], 0.5));
    for (let k = 0; k < 4; k++) L.push(caixa(0.74, 0.008, 0.02, [0, 0.575 + k * 0.03, ZF + 0.005], null, [0.12, 0.12, 0.13], 0.6));
    L.push(rcaixa(1.1, 0.09, 0.06, 0.03, [0, 0.36, ZF - 0.03], null, [0.04, 0.04, 0.045], 0.3));
    L.push(rcaixa(1.62, 0.05, 0.12, 0.02, [0, 0.27, ZF - 0.12], null, COR.plastico, 0.2), rcaixa(1.56, 0.05, 0.1, 0.02, [0, 0.33, ZT + 0.08], null, COR.plastico, 0.2));
    L.push(caixa(0.42, 0.11, 0.012, [0, 0.47, ZF + 0.018], null, COR.placa, 0.5), caixa(0.42, 0.11, 0.012, [0, 0.62, ZT - 0.014], null, COR.placa, 0.5));
    L.push(caixa(0.5, 0.012, 0.02, [0, 0.69, ZT - 0.004], null, COR.cromo, 0.9)); // friso da tampa
    // limpadores (vistos de dentro também)
    for (const [x, a] of [[0.42, 0.06], [-0.12, 0.1]]) L.push(caixa(0.6, 0.012, 0.018, [x, 0.99, 0.86], [0.55, 0, a], [0.03, 0.03, 0.03], 0.3));
    // antena curta no teto
    L.push(rcaixa(0.05, 0.04, 0.12, 0.015, [0, 1.47, -0.85], null, COR.plastico, 0.3));
    // escapamento
    L.push(cil(0.03, 0.03, 0.14, 8, [-0.55, 0.27, ZT + 0.04], [Math.PI / 2, 0, 0], [0.12, 0.1, 0.09], 0.5));
  }
  return { L, luz };
}

// ------------------------------------------------------------------------------------------------ rodas
function roda(lod) {
  const R = DIM.rodaR, Lw = DIM.rodaL, out = [];
  if (lod) { out.push(cil(R, R, Lw, 12, null, [0, 0, Math.PI / 2], COR.borracha, 0)); out.push(pinta(poe(new THREE.CircleGeometry(0.2, 10), [Lw / 2 + 0.002, 0, 0], [0, Math.PI / 2, 0]), COR.cromo, 0.6)); return junta(out); }
  // pneu: perfil redondo girado (eixo x)
  const prof = [[0.215, -0.106], [0.27, -0.112], [0.305, -0.108], [0.324, -0.092], [R, -0.06], [R, 0.06], [0.324, 0.092], [0.305, 0.108], [0.27, 0.112], [0.215, 0.106]].map(([r, y]) => new THREE.Vector2(r, y));
  const pneu = new THREE.LatheGeometry(prof, 28); pneu.rotateZ(-Math.PI / 2);
  out.push(pinta(pneu, (p) => { const a = Math.atan2(p.y, p.z), sulco = Math.abs(p.x) < 0.07 && Math.hypot(p.y, p.z) > 0.325 && (Math.sin(a * 36) > 0.55) ? 0.6 : 1; const d = 0.05 * sulco; return [d * 0.9, d * 0.88, d * 0.85]; }, 0.12));
  // aro: barril (escuro por dentro), disco de fundo, 5 raios, cubo, disco de freio
  out.push(cil(0.212, 0.212, 0.19, 18, null, [0, 0, Math.PI / 2], [0.22, 0.22, 0.23], 0.5, true));
  out.push(pinta(poe(new THREE.CircleGeometry(0.206, 18), [0.045, 0, 0], [0, Math.PI / 2, 0]), [0.06, 0.06, 0.065], 0.3));
  out.push(pinta(poe(new THREE.RingGeometry(0.19, 0.214, 20), [0.088, 0, 0], [0, Math.PI / 2, 0]), COR.cromo, 0.9)); // borda do aro
  out.push(cil(0.165, 0.165, 0.02, 16, [0.02, 0, 0], [0, 0, Math.PI / 2], [0.3, 0.27, 0.25], 0.4));                    // disco de freio (enferrujado)
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; out.push(caixa(0.022, 0.155, 0.036, [0.072, Math.cos(a) * 0.115, Math.sin(a) * 0.115], [a, 0, 0], COR.cromo, 0.9)); }
  out.push(cil(0.052, 0.06, 0.04, 12, [0.08, 0, 0], [0, 0, Math.PI / 2], COR.cromo, 0.95));
  out.push(cil(0.022, 0.022, 0.012, 8, [0.102, 0, 0], [0, 0, Math.PI / 2], [0.1, 0.1, 0.1], 0.6));
  return junta(out);
}

// ------------------------------------------------------------------------------------------------ cabine (interior)
// devolve { carroceria: [...], nós próprios: volante, porta_luvas, pala_e, pala_d, freio_mao } (nós no espaço do CARRO)
function cabine() {
  const B = [], g = gasto, P = COR.painel;
  // painel: perfil (z, y) estendido na largura (com bisel)
  { const s = new THREE.Shape([[0.95, 0.965], [0.74, 1.0], [0.52, 1.018], [0.455, 1.006], [0.44, 0.975], [0.41, 0.85], [0.385, 0.75], [0.405, 0.665], [0.5, 0.6], [0.95, 0.58]].map(([z, y]) => new THREE.Vector2(z, y)));
    const geo = new THREE.ExtrudeGeometry(s, { depth: 1.62, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.012, bevelSegments: 2, curveSegments: 4 });
    geo.rotateY(-Math.PI / 2); geo.translate(0.81, 0, 0);
    B.push(pinta(geo, (p, n) => aoInt(n.y > 0.6 ? COR.painelTopo : mix3(P, [0.16, 0.155, 0.15], 0.5 * sst(0.55, 0.9, ruido(p.x * 3, p.y * 3, p.z * 3))), p), -0.85)); }
  // capela do quadro de instrumentos (arco sobre o quadro) e fundo do quadro
  { const c = CLUSTER.c; const arco = new THREE.CylinderGeometry(0.11, 0.11, 0.36, 14, 1, true, -Math.PI / 2, Math.PI); arco.rotateZ(Math.PI / 2); arco.scale(1, 0.55, 1.1);
    B.push(pinta(poe(arco, [c.x, c.y + 0.035, c.z + 0.04], [0, 0, 0]), (p) => aoInt(COR.painelTopo, p), -0.85));
    B.push(caixa(0.33, 0.13, 0.05, [c.x, c.y, c.z + 0.04], [CLUSTER.incl, 0, 0], [0.02, 0.02, 0.022], -1)); }
  // moldura da multimídia (a tela é um nó próprio) e base
  { const t = TELA.c; B.push(rcaixa(TELA.w + 0.03, TELA.h + 0.03, 0.03, 0.012, [t.x, t.y, t.z + 0.018], [TELA.incl, 0, 0], [0.03, 0.03, 0.032], -0.6));
    B.push(rcaixa(0.12, 0.08, 0.1, 0.02, [t.x, t.y - 0.1, t.z + 0.06], [TELA.incl, 0, 0], [0.05, 0.05, 0.055], -0.8)); }
  // saídas de ar: 2 no meio (abaixo da tela), 2 nas pontas — moldura + aletas
  for (const [x, y, z, w] of [[0.15, 0.905, 0.425, 0.12], [-0.15, 0.905, 0.425, 0.12], [0.69, 0.93, 0.44, 0.1], [-0.69, 0.93, 0.44, 0.1]]) {
    B.push(rcaixa(w + 0.02, 0.065, 0.02, 0.008, [x, y, z], [-0.2, 0, 0], [0.04, 0.04, 0.045], -0.6));
    for (let k = 0; k < 4; k++) B.push(caixa(w, 0.006, 0.018, [x, y - 0.022 + k * 0.015, z - 0.006], [-0.5, 0, 0], [0.13, 0.13, 0.135], -0.6));
  }
  // botões do ar (sem texto): 3 botões redondos
  for (const x of [-0.07, 0, 0.07]) B.push(cil(0.018, 0.02, 0.02, 10, [x, 0.84, 0.405], [Math.PI / 2 - 0.25, 0, 0], [0.12, 0.12, 0.125], -0.6));
  // porta-luvas: vão (o fundo escuro) — a tampa é um nó
  B.push(caixa(LUVAS.w - 0.02, LUVAS.h - 0.02, 0.14, [LUVAS.pivo.x, LUVAS.pivo.y + LUVAS.h / 2, LUVAS.pivo.z + 0.08], null, [0.03, 0.03, 0.03], -1));
  // console central (do painel ao chão) e apoio de braço entre os bancos; câmbio com coifa; porta-copos
  B.push(rcaixa(0.24, 0.32, 0.5, 0.04, [0, 0.52, 0.42], [0.25, 0, 0], g(P, 1.2), -0.8));
  B.push(rcaixa(0.22, 0.16, 0.95, 0.04, [0, 0.47, -0.25], null, g(P, 1.3), -0.8));
  B.push(rcaixa(0.18, 0.06, 0.3, 0.025, [0, 0.62, -0.6], null, g(COR.tecido, 1.4, 0.4), -0.95));
  B.push(cil(0.05, 0.065, 0.05, 10, [0, 0.575, 0.06], null, [0.03, 0.03, 0.03], -1));             // coifa
  B.push(cil(0.009, 0.011, 0.14, 6, [0, 0.64, 0.05], [-0.25, 0, 0], [0.1, 0.1, 0.1], -0.6));       // haste
  B.push(pinta(poe(new THREE.SphereGeometry(0.03, 10, 8), [0, 0.715, 0.035]), [0.07, 0.07, 0.07], -0.5)); // bola
  for (const z of [-0.08, -0.2]) B.push(cil(0.036, 0.036, 0.02, 10, [0, 0.555, z], null, [0.02, 0.02, 0.02], -1));
  // chão (tapete), túnel, parede de fogo, pedais
  B.push(caixa(1.62, 0.03, 2.55, [0, 0.31, -0.33], null, g(COR.tapete, 1.5, 0.35), -1));
  B.push(rcaixa(0.3, 0.12, 2.0, 0.05, [0, 0.36, -0.2], null, g(COR.tapete, 1.6), -1));
  B.push(caixa(1.62, 0.32, 0.04, [0, 0.48, 0.93], [-0.5, 0, 0], g(COR.tapete, 1.7), -1));
  for (const [x, y, w] of [[0.48, 0.4, 0.05], [0.34, 0.4, 0.09], [0.2, 0.4, 0.06]]) B.push(rcaixa(w, 0.07, 0.015, 0.006, [x, y, 0.78], [-0.6, 0, 0], [0.12, 0.12, 0.12], -0.4));
  // bancos (motorista e passageiro): assento com abas, encosto inclinado, apoio de cabeça
  for (const x of [0.36, -0.37]) {
    const tec = (k) => gasto(COR.tecido, 5 + x * 3 + k, 0.45);
    B.push(rcaixa(0.5, 0.13, 0.52, 0.05, [x, 0.5, -0.42], [-0.06, 0, 0], tec(0), -0.95));
    for (const s of [1, -1]) B.push(rcaixa(0.08, 0.16, 0.5, 0.035, [x + s * 0.22, 0.53, -0.42], [-0.06, 0, 0], tec(1), -0.95));
    B.push(rcaixa(0.5, 0.66, 0.13, 0.05, [x, 0.88, -0.74], [-0.24, 0, 0], tec(2), -0.95));
    for (const s of [1, -1]) B.push(rcaixa(0.08, 0.56, 0.17, 0.035, [x + s * 0.22, 0.86, -0.72], [-0.24, 0, 0], tec(3), -0.95));
    B.push(rcaixa(0.26, 0.17, 0.1, 0.045, [x, 1.3, -0.86], [-0.18, 0, 0], tec(4), -0.95));
    for (const s of [1, -1]) B.push(cil(0.007, 0.007, 0.1, 5, [x + s * 0.08, 1.2, -0.83], [-0.18, 0, 0], COR.cromo, -0.2));
    B.push(caixa(0.4, 0.06, 0.4, [x, 0.4, -0.42], null, [0.03, 0.03, 0.03], -1)); // base do banco
  }
  // banco de trás
  B.push(rcaixa(1.34, 0.14, 0.5, 0.05, [0, 0.52, -1.27], null, gasto(COR.tecido, 9, 0.5), -0.95));
  B.push(rcaixa(1.34, 0.6, 0.14, 0.05, [0, 0.86, -1.52], [-0.28, 0, 0], gasto(COR.tecido, 11, 0.5), -0.95));
  B.push(caixa(1.4, 0.03, 0.3, [0, 1.0, -1.72], [0.1, 0, 0], g([0.12, 0.115, 0.11], 12), -1)); // tampão do porta-malas
  // retrovisor interno (haste do teto + corpo + espelho)
  B.push(caixa(0.025, 0.07, 0.025, [0, 1.385, 0.24], [0.4, 0, 0], [0.05, 0.05, 0.05], -0.6));
  B.push(rcaixa(0.25, 0.075, 0.035, 0.018, [0, 1.33, 0.205], [0.15, 0, 0], [0.06, 0.06, 0.065], -0.6));
  B.push(caixa(0.23, 0.058, 0.004, [0, 1.33, 0.186], [0.15, 0, 0], [0.18, 0.2, 0.22], 0.95)); // espelho (cinza-azulado brilhante)
  // luz de teto
  B.push(rcaixa(0.16, 0.02, 0.09, 0.008, [0, 1.405, -0.25], null, [0.55, 0.53, 0.48], -0.6));
  // ignição (anel) e botão dos faróis (anel)
  B.push(cil(0.024, 0.026, 0.02, 12, [CHAVE.x, CHAVE.y, CHAVE.z + 0.006], [Math.PI / 2 - 0.25, 0, 0], [0.35, 0.35, 0.36], 0.7));
  B.push(cil(0.03, 0.032, 0.012, 12, [FAROL_BT.x, FAROL_BT.y, FAROL_BT.z + 0.004], [Math.PI / 2 - 0.25, 0, 0], [0.05, 0.05, 0.05], -0.6));
  // nós próprios
  const nos = {};
  // chave (gira em z do seu eixo: 0 = desligado, −1,1 = partida) — cabeça preta + lâmina
  nos.chave = junta([rcaixa(0.034, 0.05, 0.012, 0.006, [0, 0.03, -0.028], null, [0.04, 0.04, 0.045], 0.3), caixa(0.012, 0.035, 0.004, [0, 0.0, -0.012], null, COR.cromo, 0.9),
    cil(0.004, 0.004, 0.02, 6, [0, 0.055, -0.028], [Math.PI / 2, 0, 0], COR.cromo, 0.9)]);
  // botão giratório dos faróis (com marca branca para mostrar a posição)
  nos.farol_bt = junta([cil(0.022, 0.024, 0.025, 12, [0, 0, -0.012], [Math.PI / 2, 0, 0], [0.07, 0.07, 0.075], -0.5), caixa(0.004, 0.018, 0.004, [0, 0.009, -0.026], null, [0.85, 0.85, 0.8], -0.3)]);
  // botões dos vidros (2×2) na base
  nos.botoes_vidro = junta([rcaixa(0.07, 0.014, 0.1, 0.005, [0, -0.004, 0], null, [0.05, 0.05, 0.05], -0.7),
    ...[[0.016, 0.025], [-0.016, 0.025], [0.016, -0.025], [-0.016, -0.025]].map(([x, z]) => rcaixa(0.024, 0.012, 0.034, 0.004, [x, 0.006, z], [0.15, 0, 0], [0.14, 0.14, 0.145], -0.5))]);
  // tampa do porta-luvas (pivô na borda de baixo; abre girando para o motorista/baixo)
  nos.porta_luvas = junta([rcaixa(LUVAS.w, LUVAS.h, 0.028, 0.01, [0, LUVAS.h / 2, 0], [0.1, 0, 0], gasto(P, 14, 0.4), -0.8),
    caixa(0.08, 0.014, 0.012, [0, LUVAS.h - 0.03, -0.016], [0.1, 0, 0], [0.04, 0.04, 0.04], -0.5),
    caixa(LUVAS.w - 0.04, LUVAS.h - 0.03, 0.006, [0, LUVAS.h / 2, 0.016], [0.1, 0, 0], [0.05, 0.05, 0.05], -1)]);
  // quebra-sóis (pivô na dobradiça do teto; 0 = recolhido no forro, abaixado = girado ~1,45 rad)
  const pala = (s) => junta([rcaixa(PALAS.w, 0.02, PALAS.h, 0.008, [0, -0.012, -PALAS.h / 2], null, gasto(COR.forro, 20 + s, 0.35), -0.95),
    caixa(0.14, 0.003, 0.07, [s * 0.05, -0.0235, -PALAS.h / 2 - 0.01], null, [0.2, 0.22, 0.24], 0.9),
    cil(0.008, 0.008, PALAS.w * 0.9, 6, [0, -0.004, 0], [0, 0, Math.PI / 2], [0.35, 0.33, 0.3], -0.6)]);
  nos.pala_e = pala(1); nos.pala_d = pala(-1);
  // alavanca do freio de mão (pivô atrás; sobe com o freio puxado)
  nos.freio_mao = junta([rcaixa(0.04, 0.035, 0.26, 0.012, [0, 0.02, 0.13], null, [0.07, 0.07, 0.07], -0.6), rcaixa(0.046, 0.04, 0.09, 0.016, [0, 0.025, 0.24], null, [0.04, 0.04, 0.04], -0.8)]);
  return { B, nos };
}
// forros das portas (no espaço do carro): painel, apoio de braço, maçaneta, alto-falante, bolsa
function forroPorta(nome) {
  const s = nome.endsWith('e') ? 1 : -1, tras = nome.startsWith('porta_t'), [z0, z1] = PORTA_Z[tras ? 'te' : 'de'], zc = (z0 + z1) / 2, L = z1 - z0 - 0.06, x = s * (W0 - 0.085), out = [];
  const tec = gasto(COR.porta, 30 + (tras ? 4 : 0) + s, 0.4);
  out.push(rcaixa(0.03, 0.56, L, 0.012, [x, 0.66, zc], null, tec, -0.9));
  const la = tras ? L * 0.55 : 0.62, za = tras ? zc - L * 0.08 : z0 + 0.36; // dianteira: o apoio começa no banco (onde fica o cotovelo e os botões dos vidros)
  out.push(rcaixa(0.075, 0.045, la, 0.018, [x - s * 0.04, 0.7, za], null, gasto([0.11, 0.105, 0.1], 31), -0.85));   // apoio de braço
  out.push(rcaixa(0.02, 0.04, 0.11, 0.008, [x - s * 0.02, 0.83, zc + L * 0.3], null, [0.17, 0.17, 0.165], 0.5));                          // maçaneta
  out.push(cil(0.065, 0.065, 0.012, 14, [x - s * 0.017, 0.49, zc + L * 0.28], [0, 0, Math.PI / 2], [0.035, 0.035, 0.035], -1));      // alto-falante
  out.push(rcaixa(0.05, 0.1, L * 0.5, 0.012, [x - s * 0.03, 0.43, zc - L * 0.15], null, tec, -0.9));                                  // bolsa
  out.push(rcaixa(0.05, 0.025, L + 0.02, 0.01, [x - s * 0.01, 0.955, zc], null, [0.06, 0.06, 0.06], -0.7));                          // soleira da janela
  return out;
}
function volante(lod) {
  if (lod) return null;
  const R = VOLANTE.raio, out = [];
  const aro = new THREE.TorusGeometry(R, 0.0175, 9, 40); out.push(pinta(aro, (p) => { const a = Math.atan2(p.x, p.y); return Math.abs(a) < 0.5 || Math.abs(Math.abs(a) - Math.PI / 2) < 0.45 ? [0.045, 0.043, 0.04] : [0.025, 0.025, 0.025]; }, -0.75));
  // raios: esquerdo, direito e de baixo (largos, levemente curvos)
  for (const [a, w] of [[Math.PI / 2 + 0.22, 0.034], [-Math.PI / 2 - 0.22, 0.034], [Math.PI, 0.03]]) { // dois raios um pouco abaixo da horizontal + o de baixo
    const r = new RoundedBoxGeometry(w, R - 0.06, 0.016, 2, 0.007); r.translate(0, (R - 0.06) / 2 + 0.055, 0.012); r.rotateZ(-a); out.push(pinta(r, [0.05, 0.05, 0.052], -0.7));
  }
  // cubo: almofada oval arredondada (bolsa do airbag genérica, sem logo) — torno de um perfil abaulado, achatado na vertical
  const perfil = [[0, 0.026], [0.03, 0.025], [0.052, 0.02], [0.064, 0.009], [0.067, -0.004], [0.062, -0.018], [0.05, -0.024]].map(([x, y]) => new THREE.Vector2(x, y));
  const cubo = new THREE.LatheGeometry(perfil, 20); cubo.rotateX(-Math.PI / 2); cubo.scale(1.12, 0.9, 1); cubo.translate(0, -0.004, -0.004); out.push(pinta(cubo, [0.042, 0.042, 0.044], -0.72));
  out.push(pinta(poe(new THREE.CylinderGeometry(0.03, 0.04, 0.05, 10), [0, 0, 0.04], [Math.PI / 2, 0, 0]), [0.03, 0.03, 0.03], -0.8));
  // coluna e capa da coluna (até o painel)
  out.push(pinta(poe(new RoundedBoxGeometry(0.11, 0.09, 0.24, 2, 0.03), [0, -0.01, 0.17]), [0.05, 0.05, 0.052], -0.8));
  // alavancas (seta e limpador)
  for (const s of [1, -1]) out.push(pinta(poe(new THREE.CylinderGeometry(0.007, 0.009, 0.13, 6), [s * 0.1, 0.0, 0.1], [0, 0, s * 1.35]), [0.06, 0.06, 0.06], -0.6));
  return junta(out);
}

// ------------------------------------------------------------------------------------------------ montagem
// geometrias de um carro por nó, no espaço do nó (pivô na origem). Devolve { partes, pivos, lod, vidros, parabrisa, luzes }
const PIVO = {
  porta_de: [W0, 0.62, VAO.pd], porta_dd: [-W0, 0.62, VAO.pd], porta_te: [W0, 0.62, VAO.pm], porta_td: [-W0, 0.62, VAO.pm],
  tampa_mala: [0, 1.0, VAO.mala],
  roda_de: [DIM.rodaX, DIM.rodaR, DIM.eixoZ], roda_dd: [-DIM.rodaX, DIM.rodaR, DIM.eixoZ], roda_te: [DIM.rodaX, DIM.rodaR, -DIM.eixoZ], roda_td: [-DIM.rodaX, DIM.rodaR, -DIM.eixoZ],
};
let _G = null;
// geometrias (uma vez para todos os carros: a cor do carro é do material, não da geometria). ~0,2–0,6 s: chamado ao carregar (Veiculos).
export function geometriasCarro() {
  if (_G) return _G;
  const sd = 1.7, L = lataria(sd, false), F = detalhesFora(false), C = cabine();
  const pivos = {}; for (const k in PIVO) pivos[k] = new THREE.Vector3(...PIVO[k]);
  const partes = {};
  partes.carroceria = junta([...L.carroceria, ...F.L, ...C.B]);
  for (const n of PORTAS) { const g = junta([...(L[n] || []), ...forroPorta(n)]); g.translate(-pivos[n].x, -pivos[n].y, -pivos[n].z); partes[n] = g; }
  { const g = junta(L.tampa_mala); g.translate(-pivos.tampa_mala.x, -pivos.tampa_mala.y, -pivos.tampa_mala.z); partes.tampa_mala = g; }
  partes.rodaE = roda(false); partes.rodaD = espelhaX(partes.rodaE);
  partes.volante = volante(false); pivos.volante = VOLANTE.c.clone();
  partes.porta_luvas = C.nos.porta_luvas; pivos.porta_luvas = LUVAS.pivo.clone();
  partes.pala_e = C.nos.pala_e; pivos.pala_e = PALAS.e.clone(); partes.pala_d = C.nos.pala_d; pivos.pala_d = PALAS.d.clone();
  partes.freio_mao = C.nos.freio_mao; pivos.freio_mao = new THREE.Vector3(0, 0.545, -0.36);
  partes.chave = C.nos.chave; pivos.chave = CHAVE.clone(); partes.farol_bt = C.nos.farol_bt; pivos.farol_bt = FAROL_BT.clone();
  partes.botoes_vidro = C.nos.botoes_vidro; pivos.botoes_vidro = BOTOES_VIDRO.clone();
  const vidros = junta(L.vidros), parabrisa = uvParabrisa(junta(L.parabrisa)), luzes = junta(F.luz);
  // LOD (1 malha): lataria simples, vidro escuro opaco, rodas de 12 lados, luzes
  const LL = lataria(sd, true), FL = detalhesFora(true), rl = roda(true), lodG = [...LL.carroceria, ...FL.luz];
  for (const k of [...PORTAS, 'tampa_mala', 'vidros', 'parabrisa']) if (LL[k]) lodG.push(...LL[k]);
  for (const n of RODAS) lodG.push((n.endsWith('e') ? rl.clone() : espelhaX(rl)).translate(pivos[n].x, pivos[n].y, pivos[n].z));
  return (_G = { partes, pivos, lod: junta(lodG), vidros, parabrisa, luzes });
}
// UV do para-brisa: u = largura (−0,8…0,8 → 0…1), v = altura (base 0,96 → 0, topo 1,46 → 1)
function uvParabrisa(g) {
  const P = g.attributes.position, U = g.attributes.uv;
  for (let i = 0; i < P.count; i++) U.setXY(i, 0.5 - P.getX(i) / 1.5, (P.getY(i) - 0.965) / (1.455 - 0.965));
  return g;
}

// ------------------------------------------------------------------------------------------------ texturas geradas (uma vez)
let _tex = null;
function texturas() {
  if (_tex) return _tex;
  const cv = (w, h) => { const c = typeof document !== 'undefined' ? document.createElement('canvas') : null; if (c) { c.width = w; c.height = h; } return c; };
  const rnd = (() => { let s = 12345; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  // encardido (256²): branco com pintas, escorridos e riscos — multiplica a cor
  const e = cv(256, 256); let encardido = null;
  if (e) { const x = e.getContext('2d'); x.fillStyle = '#ffffff'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) { const a = 0.04 + rnd() * 0.12, r = 0.5 + rnd() * 2.2, c = 120 + rnd() * 80 | 0; x.fillStyle = `rgba(${c},${c * 0.9 | 0},${c * 0.75 | 0},${a})`; x.beginPath(); x.arc(rnd() * 256, rnd() * 256, r, 0, 7); x.fill(); }
    for (let i = 0; i < 70; i++) { const px = rnd() * 256, py = rnd() * 256, l = 10 + rnd() * 50; const gr = x.createLinearGradient(px, py, px, py + l); gr.addColorStop(0, 'rgba(90,80,60,0.13)'); gr.addColorStop(1, 'rgba(90,80,60,0)'); x.fillStyle = gr; x.fillRect(px, py, 1 + rnd() * 2, l); }
    for (let i = 0; i < 40; i++) { x.strokeStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(40,35,30,0.16)'; x.lineWidth = 0.6; x.beginPath(); const px = rnd() * 256, py = rnd() * 256; x.moveTo(px, py); x.lineTo(px + (rnd() - 0.5) * 40, py + (rnd() - 0.5) * 12); x.stroke(); }
    for (let i = 0; i < 18; i++) { const px = rnd() * 256, py = rnd() * 256, r = 6 + rnd() * 18, gr = x.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, 'rgba(110,70,40,0.16)'); gr.addColorStop(1, 'rgba(110,70,40,0)'); x.fillStyle = gr; x.fillRect(px - r, py - r, r * 2, r * 2); }
    encardido = new THREE.CanvasTexture(e); encardido.wrapS = encardido.wrapT = THREE.RepeatWrapping; encardido.colorSpace = THREE.SRGBColorSpace; encardido.anisotropy = 2; }
  // para-brisa (512×256, com alfa): faixa preta da borda, poeira embaixo/cantos, arcos limpos dos limpadores, trinca no lado do passageiro
  const p = cv(512, 256); let pb = null;
  if (p) { const x = p.getContext('2d'); x.clearRect(0, 0, 512, 256);
    const sujo = x.createLinearGradient(0, 256, 0, 0); sujo.addColorStop(0, 'rgba(120,105,80,0.38)'); sujo.addColorStop(0.35, 'rgba(120,105,80,0.11)'); sujo.addColorStop(1, 'rgba(120,105,80,0.07)');
    x.fillStyle = sujo; x.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 1400; i++) { x.fillStyle = `rgba(${90 + rnd() * 60 | 0},${80 + rnd() * 50 | 0},${60 + rnd() * 40 | 0},${0.04 + rnd() * 0.14})`; x.fillRect(rnd() * 512, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2); }
    // arcos dos limpadores (apaga a sujeira) — u = 0 é o lado esquerdo do carro (motorista)
    x.globalCompositeOperation = 'destination-out';
    for (const [cx, r] of [[150, 205], [375, 190]]) { const gr = x.createRadialGradient(cx, 262, r * 0.25, cx, 262, r); gr.addColorStop(0, 'rgba(0,0,0,0.0)'); gr.addColorStop(0.3, 'rgba(0,0,0,0.85)'); gr.addColorStop(0.92, 'rgba(0,0,0,0.8)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = gr; x.beginPath(); x.moveTo(cx, 262); x.arc(cx, 262, r, Math.PI * 1.08, Math.PI * 1.92); x.closePath(); x.fill(); }
    x.globalCompositeOperation = 'source-over';
    // tinta azul-esverdeada leve do vidro
    x.fillStyle = 'rgba(70,95,100,0.07)'; x.fillRect(0, 0, 512, 256);
    // faixa preta pontilhada da borda (cerâmica)
    x.fillStyle = 'rgba(8,8,8,0.96)'; x.fillRect(0, 0, 512, 10); x.fillRect(0, 250, 512, 6); x.fillRect(0, 0, 9, 256); x.fillRect(503, 0, 9, 256);
    for (let i = 0; i < 512; i += 5) for (let k = 0; k < 3; k++) { x.beginPath(); x.arc(i + 2, 12 + k * 4, 1.6 - k * 0.45, 0, 7); x.fill(); }
    // trinca (estrela + anéis) no alto, lado do passageiro
    const tx = 395, ty = 70; x.strokeStyle = 'rgba(235,240,240,0.65)'; x.lineWidth = 1.1;
    for (let k = 0; k < 9; k++) { let a = k / 9 * Math.PI * 2 + rnd() * 0.3, px = tx, py = ty; x.beginPath(); x.moveTo(px, py); const n = 4 + rnd() * 5 | 0;
      for (let s = 0; s < n; s++) { a += (rnd() - 0.5) * 0.5; const l = 6 + rnd() * 16; px += Math.cos(a) * l; py += Math.sin(a) * l * 0.6; x.lineTo(px, py); } x.stroke(); }
    x.lineWidth = 0.8; for (const r of [7, 13]) { x.beginPath(); x.ellipse(tx, ty, r * 1.3, r * 0.8, 0, 0, 7); x.stroke(); }
    x.fillStyle = 'rgba(240,245,245,0.5)'; x.beginPath(); x.arc(tx, ty, 2.5, 0, 7); x.fill();
    pb = new THREE.CanvasTexture(p); pb.colorSpace = THREE.SRGBColorSpace; }
  // farol no chão (mancha radial) para a noite
  const f = cv(128, 128); let feixe = null;
  if (f) { const x = f.getContext('2d'), gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,240,205,1)'); gr.addColorStop(0.5, 'rgba(255,235,195,0.45)'); gr.addColorStop(1, 'rgba(255,230,190,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128); feixe = new THREE.CanvasTexture(f); }
  return (_tex = { encardido, pb, feixe });
}

// ------------------------------------------------------------------------------------------------ materiais (um conjunto por qualidade; aquecidos no 1º quadro)
// brilho do painel à noite (interior: aMat < 0), mudado por veiculos.js
export const BRILHO = { value: new THREE.Color(0, 0, 0) };
let _mats = null;
export function materiaisCarro(level) {
  if (_mats) return _mats;
  const T = texturas(), alto = level >= 1;
  const M = alto ? new THREE.MeshStandardMaterial({ vertexColors: true, map: T.encardido, roughness: 0.32, metalness: 0.08 })
    : new THREE.MeshPhongMaterial({ vertexColors: true, map: T.encardido, shininess: 55, specular: 0x5a5a5a });
  M.userData.pintura = new THREE.Color(0.8, 0.8, 0.8);
  const gancho = function (sh) {
    sh.uniforms.uBrilhoInt = BRILHO; sh.uniforms.uPintura = { value: this.userData.pintura };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aMat;\nvarying float vMat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMat = aMat;');
    let f = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vMat;\nuniform vec3 uBrilhoInt;\nuniform vec3 uPintura;')
      .replace('#include <color_fragment>', '#ifdef USE_COLOR_ALPHA\ndiffuseColor.rgb *= vColor.a < 0.0 ? vColor.rgb : mix(uPintura, vColor.rgb, vColor.a);\n#endif');
    if (alto) f = f.replace('#include <roughnessmap_fragment>', 'float gMat = vMat < 0.0 ? vMat + 1.0 : vMat;\nfloat roughnessFactor = mix(0.96, roughness, gMat);');
    else f = f.replace('#include <specularmap_fragment>', 'float specularStrength = vMat < 0.0 ? (vMat + 1.0) * 0.5 : vMat;');
    f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n#ifdef USE_COLOR\nif (vMat < 0.0) totalEmissiveRadiance += vColor.rgb * uBrilhoInt;\n#endif');
    sh.fragmentShader = f;
  };
  encadearShader(M, 'carro_corpo', gancho); M.userData.gancho = gancho;
  const vidro = new (alto ? THREE.MeshStandardMaterial : THREE.MeshPhongMaterial)({ color: 0x3a4a54, transparent: true, opacity: 0.56, depthWrite: false, side: THREE.DoubleSide,
    ...(alto ? { roughness: 0.08, metalness: 0.2 } : { shininess: 120, specular: 0xb0b8c0 }) });
  const vidroDir = vidro.clone(); vidroDir.userData.jan = new THREE.Vector4(0, 0, 0, 0);
  // carro-interior-v1: reflexo barato (Fresnel) — de lado o vidro reflete o céu (luz ambiente do momento: some à noite) e quase não deixa ver dentro;
  // de frente continua transparente. Sem isso o vidro traseiro, muito inclinado, parecia teto aberto visto de trás.
  const reflexo = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' +
    '{ float fr = 1.0 - abs(dot(normalize(vViewPosition), normal)); fr = fr * fr * fr; vec3 ceu = irradiance * 0.5 + vec3(0.015);\n' +
    '  gl_FragColor.rgb = mix(gl_FragColor.rgb, ceu, fr * 0.7); gl_FragColor.a = mix(gl_FragColor.a, 0.9, fr); }'); };
  encadearShader(vidro, 'carro_reflexo', reflexo); encadearShader(vidroDir, 'carro_reflexo', reflexo);
  encadearShader(vidroDir, 'carro_janela', function (sh) { sh.uniforms.uJan = { value: this.userData.jan };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aJanela;\nuniform vec4 uJan;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (aJanela > 0.5) { float k = aJanela < 1.5 ? uJan.x : aJanela < 2.5 ? uJan.y : aJanela < 3.5 ? uJan.z : uJan.w; transformed.y -= k * 0.44; }'); });
  const vidroQuebrado = new THREE.MeshLambertMaterial({ color: 0x6a7a80, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
  const parabrisa = new THREE.MeshLambertMaterial({ map: T.pb, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const luzAcesa = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2) });
  encadearShader(luzAcesa, 'carro_luz', (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#ifdef USE_COLOR_ALPHA\ndiffuseColor.rgb *= vColor.rgb;\n#endif'); });
  const feixe = new THREE.MeshBasicMaterial({ map: T.feixe, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xb4a78c, fog: true });
  const TC = texturasCabine(), tela = new THREE.MeshBasicMaterial({ map: TC.tela ? TC.tela.t : null }), quadro = new THREE.MeshBasicMaterial({ map: TC.quadro ? TC.quadro.t : null });
  _mats = { corpo: M, vidro, vidroDir, vidroQuebrado, parabrisa, luzAcesa, feixe, tela, quadro };
  return _mats;
}
// material da lataria na cor de um carro (clone do 'corpo': mesmo programa, só muda o uniforme uPintura)
const _porCor = new Map();
export function materialPintura(level, corHex) {
  const base = materiaisCarro(level).corpo; let m = _porCor.get(corHex); if (m) return m;
  m = base.clone(); m.userData = { pintura: new THREE.Color(corHex), gancho: base.userData.gancho };
  encadearShader(m, 'carro_corpo', base.userData.gancho);
  _porCor.set(corHex, m); return m;
}

// monta o carro (THREE.Group 'carro') com os nós. Rodas: nó (pivô) → '…_giro' (esterço em y) → '…_rola' (rolar em x).
// Volante: nó no centro do aro, inclinado; filho 'volante_giro' gira em z (o mesmo ângulo das mãos).
// Nós do interior: porta_luvas (gira em x), pala_e / pala_d (giram em x), freio_mao (gira em x), tela (plano da multimídia), quadro (instrumentos).
export function montarCarro(corHex, level) {
  const G = geometriasCarro(), { partes, pivos, lod, vidros, parabrisa, luzes } = G, M = materiaisCarro(level), MP = materialPintura(level, corHex);
  const raiz = new THREE.Group(); raiz.name = 'carro';
  const det = new THREE.Group(); det.name = 'detalhe'; raiz.add(det);
  const mk = (geo, nome, mat = MP) => { const me = new THREE.Mesh(geo, mat); me.name = nome; me.matrixAutoUpdate = false; me.updateMatrix(); return me; };
  const nos = { carroceria: mk(partes.carroceria, 'carroceria') }; det.add(nos.carroceria);
  nos.vidros = mk(vidros, 'vidros', M.vidro); nos.vidros.renderOrder = 2; det.add(nos.vidros);
  nos.parabrisa = mk(parabrisa, 'parabrisa', M.parabrisa); nos.parabrisa.renderOrder = 3; det.add(nos.parabrisa);
  nos.luzes = mk(luzes, 'luzes'); det.add(nos.luzes);
  for (const n of [...PORTAS, 'tampa_mala', ...RODAS, 'porta_luvas', 'pala_e', 'pala_d', 'freio_mao', 'chave', 'farol_bt', 'botoes_vidro']) {
    const g = new THREE.Group(); g.name = n; g.position.copy(pivos[n]); det.add(g); nos[n] = g;
    if (RODAS.includes(n)) { const giro = new THREE.Group(), rola = new THREE.Group(); giro.name = n + '_giro'; rola.name = n + '_rola'; g.add(giro); giro.add(rola); rola.add(mk(n.endsWith('e') ? partes.rodaE : partes.rodaD, n + '_malha')); g.userData.giro = giro; g.userData.rola = rola; }
    else g.add(mk(partes[n], n + '_malha'));
    if (n === 'chave' || n === 'farol_bt') g.rotation.x = -0.25; // no plano do painel
  }
  const vg = new THREE.Group(); vg.name = 'volante'; vg.position.copy(pivos.volante); vg.rotation.x = VOLANTE.incl; det.add(vg);
  const vgiro = new THREE.Group(); vgiro.name = 'volante_giro'; vg.add(vgiro); vgiro.add(mk(partes.volante, 'volante_malha')); vg.userData.giro = vgiro; nos.volante = vg;
  // interior "vivo" (só no carro em uso: veiculos.js liga): multimídia e quadro de instrumentos (planos com textura de canvas)
  const plano = (o, nome, mat) => { const g = new THREE.PlaneGeometry(o.w, o.h); g.rotateY(Math.PI); const me = new THREE.Mesh(g, mat); me.name = nome; me.position.copy(o.c); me.rotation.x = o.incl; me.visible = false; det.add(me); return me; };
  nos.tela = plano(TELA, 'tela', M.tela); nos.tela.position.z -= 0.004;
  nos.quadro = plano(CLUSTER, 'quadro', M.quadro); nos.quadro.position.z -= 0.012;
  // faróis à noite: mancha no chão à frente (aditiva), só no carro em uso com o motor ligado
  { const g = new THREE.PlaneGeometry(5.5, 11); g.rotateX(-Math.PI / 2); const fx = new THREE.Mesh(g, M.feixe); fx.name = 'feixe'; fx.position.set(0, 0.08, ZF + 6.8); fx.visible = false; fx.renderOrder = 1; det.add(fx); nos.feixe = fx; }
  const lodM = mk(lod, 'lod'); lodM.visible = false; raiz.add(lodM);
  raiz.userData = { nos, det, lod: lodM, pintura: MP };
  return raiz;
}
// libera: as geometrias são as mesmas para todos os carros (ficam); só os planos próprios deste carro saem
export function liberarCarro(raiz) { raiz.traverse(o => { if (o.isMesh && (o.name === 'tela' || o.name === 'quadro' || o.name === 'feixe')) o.geometry.dispose(); }); }

// ponto do aro do volante (coordenadas do CARRO) no ângulo a (rad; 0 = em cima; + = girado para a esquerda, anti-horário visto do motorista)
// O aro olha para trás (para o motorista, −z). Visto do motorista, a direita dele é −x; girar para a esquerda leva o topo para +x.
const _qv = new THREE.Quaternion(), _ev = new THREE.Euler();
export function pontoVolante(a, out = new THREE.Vector3(), raio = VOLANTE.raio) {
  out.set(Math.sin(a) * raio, Math.cos(a) * raio, 0).applyQuaternion(_qv.setFromEuler(_ev.set(VOLANTE.incl, 0, 0))).add(VOLANTE.c);
  return out;
}
// giro do filho 'volante_giro' (em z do aro) para o ângulo a: rotação +z leva (0, r) para (−r·sin, r·cos) → usar −a
export const giroVolanteZ = (a) => -a;
