// Vegetação e água (2026-12-07): árvores com galhos e folhas, matas, capim 3D, riachos e vento visível.
// Dados: game/data/natureza.json + natureza_chao.png (tools/vegetacao/natureza.py; OSM ODbL + Copernicus Sentinel-2) e as 3.000 árvores
// do map.json (sem mudar o map.json). Tudo desenhado por código (texturas pintadas num canvas na abertura), sem arquivo de terceiros.
//
// Desenho (poucas chamadas, mesmo número em qualquer lugar do mapa):
//   madeira   1 InstancedMesh: tronco e galhos (cilindros afinados) das árvores PERTO              → 1 chamada
//   folhagem  1 InstancedMesh: tufos de folhas em planos cruzados (copa larga, eucalipto, arbusto, folha de palmeira), textura com
//             alpha, cada instância escolhe a célula do atlas (aCel)                                → 1 chamada
//   longe     1 InstancedMesh: impostor (1 quadro virado para a câmera) com a ÁRVORE desenhada: galhos + folhas, não uma bola → 1 chamada
//   capim     1 InstancedMesh: tufos de capim/mato alto em planos cruzados perto do jogador          → 1 chamada
//   rios      1 malha: água (cor, reflexo do céu, ondinhas andando) + margens com barranco           → 1 chamada
//   vento     1 malha: riscos brancos finos que passam às vezes, na direção do vento                 → 1 chamada
// Perto/longe é por árvore: o conjunto "perto" é refeito quando o jogador anda 4 m; o impostor some no shader dentro do mesmo raio
// (mesmo centro e raio = sem buraco e sem árvore dobrada). Vento: os mesmos pzTempo/pzWind (atmos.js) movem capim, arbustos, copas e riscos.
// Colisão: as árvores do map.json continuam com o colisor por setor (world.js). As das matas ganham colisor de tronco só a ≤ 30 m
// (solto a > 42 m), num corpo fixo próprio; arbustos não têm colisor (passa-se por eles).
import * as THREE from 'three';
import { encadearShader } from './shaderutil.js';
import { ATM, PZ_VENTO_GLSL } from './atmos.js';
import { desvanecer, marcarDesv, RUIDO_GLSL } from './desvanecer.js'; // streaming-v1: árvore 3D × impostor em pontilhado

const G = 16;                       // grade de busca (m)
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color(), _base = new THREE.Matrix4();
const hash = (n) => { n = (n ^ 61) ^ (n >>> 16); n = Math.imul(n, 9); n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; };
function rnd(seed) { let s = (seed >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// raios por qualidade [Leve, Médio, Alto] × densidade (menu "Vegetação": 0 pouca, 1 normal, 2 muita)
const RAIO_ARV = [48, 70, 93], FAIXA_ARV = 6, PASSO_ARV = 4, RAIO_CAPIM = [15, 26, 38], CAP_FOLHA = [2600, 5200, 8000], CAP_CAPIM = [700, 2400, 5200];
const DENS = [{ arv: 0.7, capim: 0.45 }, { arv: 1, capim: 1 }, { arv: 1.3, capim: 1.6 }];
const RISCOS = [14, 24, 32];

// ------------------------------------------------------------------ atlas (canvas): 4 × 4 células
// linha 0: copa larga A, copa larga B, eucalipto, arbusto · linha 1: folha de palmeira (2 células), capim, mato alto
// linhas 2–3: impostores (1 × 2 células): copa larga, eucalipto, arbusto, palmeira
const CEL = {
  largaA: [0, 0, 1, 1], largaB: [1, 0, 1, 1], euca: [2, 0, 1, 1], arbusto: [3, 0, 1, 1],
  palma: [0, 1, 2, 1], capim: [2, 1, 1, 1], matoAlto: [3, 1, 1, 1],
  impLarga: [0, 2, 1, 2], impEuca: [1, 2, 1, 2], impArbusto: [2, 2, 1, 2], impPalma: [3, 2, 1, 2],
};
// célula → [u0, v0, du, dv] (v do three: 0 embaixo; canvas: y para baixo). Margem de 2 px contra vazamento do mipmap.
function celUV(nome, S) {
  const [c, l, w, h] = CEL[nome], m = 2 / S;
  return [c / 4 + m, 1 - (l + h) / 4 + m, w / 4 - 2 * m, h / 4 - 2 * m];
}

function desenhaAtlas(S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), C = S / 4, R = rnd(7);
  const caixa = (n) => { const [c, l, w, h] = CEL[n]; return [c * C, l * C, w * C, h * C]; };
  const folha = (x, y, rx, ry, a, cor) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = cor; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2); g.fill(); g.restore(); };
  const hsl = (h, s, l) => `hsl(${h},${s}%,${l}%)`;
  // tufo de folhas: folhas pequenas dentro de uma mancha de borda irregular; mais escuras no meio e embaixo (sombra própria)
  const tufo = (n, seed, o) => {
    const [x0, y0, w] = caixa(n), r = rnd(seed), cx = x0 + w / 2, cy = y0 + w / 2;
    // galhinhos
    g.strokeStyle = 'rgba(70,52,34,0.9)'; g.lineWidth = Math.max(1, w * 0.012);
    for (let k = 0; k < 6; k++) { const a = r() * Math.PI * 2; g.beginPath(); g.moveTo(cx, cy + w * 0.2); g.quadraticCurveTo(cx + Math.cos(a) * w * 0.15, cy, cx + Math.cos(a) * w * 0.35, cy + Math.sin(a) * w * 0.3); g.stroke(); }
    for (let k = 0; k < o.n; k++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * (0.42 + 0.06 * Math.sin(a * 5 + seed)) * w * o.raio;
      const x = cx + Math.cos(a) * d, y = cy + Math.sin(a) * d * o.achata + o.desce * w;
      const prof = d / (w * 0.45), baixo = (y - y0) / w;
      const l = o.l0 + o.dl * prof - 10 * baixo + (r() - 0.5) * 8;
      folha(x, y, w * o.fx * (0.7 + r() * 0.6), w * o.fy * (0.7 + r() * 0.6), o.pende ? Math.PI / 2 + (r() - 0.5) * 0.7 : r() * Math.PI, hsl(o.h + (r() - 0.5) * o.dh, o.sat, Math.max(8, l)));
    }
  };
  tufo('largaA', 11, { n: Math.round(S * 0.5), raio: 1, achata: 0.9, desce: 0, fx: 0.035, fy: 0.018, h: 100, dh: 18, sat: 45, l0: 17, dl: 16 });
  tufo('largaB', 23, { n: Math.round(S * 0.5), raio: 0.95, achata: 0.8, desce: 0.02, fx: 0.032, fy: 0.017, h: 92, dh: 20, sat: 50, l0: 18, dl: 15 });
  tufo('euca', 37, { n: Math.round(S * 0.3), raio: 0.95, achata: 1.1, desce: 0.03, fx: 0.05, fy: 0.009, h: 105, dh: 14, sat: 18, l0: 28, dl: 14, pende: true });
  tufo('arbusto', 41, { n: Math.round(S * 0.6), raio: 1, achata: 0.75, desce: 0.08, fx: 0.025, fy: 0.016, h: 98, dh: 16, sat: 42, l0: 15, dl: 15 });
  // folha de palmeira: nervura ao longo da célula (base à esquerda), folíolos para os dois lados, pontas caídas
  { const [x0, y0, w, h] = caixa('palma'), r = rnd(5), cy = y0 + h / 2;
    for (let k = 0; k < 70; k++) {
      const t = 0.04 + k / 70 * 0.94, x = x0 + t * w, L = h * 0.46 * Math.sin(Math.PI * Math.min(1, t * 1.05 + 0.05)) * (0.85 + r() * 0.3);
      for (const s of [-1, 1]) {
        g.strokeStyle = hsl(95 + (r() - 0.5) * 16, 45, 22 + r() * 12); g.lineWidth = Math.max(1.2, h * 0.03);
        g.beginPath(); g.moveTo(x, cy); g.quadraticCurveTo(x + L * 0.5, cy + s * L * 0.5, x + L * 0.75, cy + s * L * 0.95); g.stroke();
      }
    }
    g.strokeStyle = '#6a7a3a'; g.lineWidth = Math.max(1.5, h * 0.025); g.beginPath(); g.moveTo(x0 + 2, cy); g.lineTo(x0 + w - 2, cy); g.stroke(); }
  // capim baixo e mato alto: lâminas da base para cima, em leque; mato alto mais seco e com pendão
  const capim = (n, seed, nl, h0, cor, pendao) => {
    const [x0, y0, w] = caixa(n), r = rnd(seed), bx = x0 + w / 2, by = y0 + w - 1;
    for (let k = 0; k < nl; k++) {
      const a = (r() - 0.5) * 1.1, L = w * (h0 + r() * (0.98 - h0)), cur = (r() - 0.5) * 0.5;
      const ex = bx + Math.sin(a) * L * 0.75 + (r() - 0.5) * w * 0.2, ey = by - Math.cos(a) * L;
      const [hh, ss, ll] = cor(r);
      g.strokeStyle = hsl(hh, ss, ll); g.lineWidth = Math.max(1, w * (0.012 + r() * 0.012));
      g.beginPath(); g.moveTo(bx + (r() - 0.5) * w * 0.25, by); g.quadraticCurveTo(bx + (ex - bx) * 0.3 + cur * w * 0.2, by - L * 0.6, ex, ey); g.stroke();
      if (pendao && r() < 0.25) { g.fillStyle = hsl(45, 35, 55); g.beginPath(); g.ellipse(ex, ey + w * 0.03, w * 0.012, w * 0.04, a, 0, 7); g.fill(); }
    }
  };
  capim('capim', 3, Math.round(S * 0.09), 0.35, (r) => [85 + r() * 25, 40, 22 + r() * 18], false);
  capim('matoAlto', 9, Math.round(S * 0.1), 0.5, (r) => r() < 0.15 ? [52 + r() * 10, 32, 42 + r() * 10] : [80 + r() * 25, 38, 22 + r() * 15], true);
  // impostores: a mesma árvore vista de lado — tronco e galhos em linha, tufos (as células de cima) colados onde ficam as copas
  const cola = (de, x, y, sz, a = 0, sy = 1) => { const [sx0, sy0, sw, sh] = caixa(de); g.save(); g.translate(x, y); g.rotate(a); g.drawImage(cv, sx0, sy0, sw, sh, -sz / 2, -sz * sy / 2, sz, sz * sy); g.restore(); };
  const madeira = (x1, y1, x2, y2, lw, cor = '#4a3a2a') => { g.strokeStyle = cor; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); };
  for (const [n, imp] of [['largaA', 'impLarga'], ['euca', 'impEuca'], ['arbusto', 'impArbusto'], ['palma', 'impPalma']]) {
    const [x0, y0, w, h] = caixa(imp), cx = x0 + w / 2, chao = y0 + h - 1;
    // escala: altura total da árvore = h (o quadro do impostor no jogo usa a mesma proporção, ver TEMPLATE[*].imp)
    if (imp === 'impLarga') {
      madeira(cx, chao, cx, chao - h * 0.45, w * 0.07);
      for (const s of [-1, 1, -0.4, 0.5]) madeira(cx, chao - h * 0.4, cx + s * w * 0.3, chao - h * 0.66, w * 0.03);
      for (let k = 0; k < 12; k++) { const a = R() * Math.PI * 2, d = Math.sqrt(R()); cola(k % 2 ? 'largaA' : 'largaB', cx + Math.cos(a) * d * w * 0.28, y0 + h * 0.32 + Math.sin(a) * d * h * 0.16, w * 0.55, R() * 6); }
    } else if (imp === 'impEuca') {
      madeira(cx, chao, cx, y0 + h * 0.2, w * 0.05, '#9a8f7a');
      for (let k = 0; k < 9; k++) cola('euca', cx + (R() - 0.5) * w * 0.4, y0 + h * (0.1 + R() * 0.38), w * 0.46, (R() - 0.5) * 0.6);
    } else if (imp === 'impArbusto') {
      for (let k = 0; k < 9; k++) cola('arbusto', cx + (R() - 0.5) * w * 0.45, chao - h * (0.12 + R() * 0.16), w * 0.55, R() * 6);
    } else {
      madeira(cx, chao, cx + w * 0.04, y0 + h * 0.22, w * 0.06, '#7a6a52');
      for (let k = 0; k < 9; k++) { const a = -Math.PI / 2 + (k / 8 - 0.5) * 3.4; cola('palma', cx + w * 0.04 + Math.cos(a) * w * 0.2, y0 + h * 0.24 + Math.sin(a) * w * 0.12 + w * 0.06, w * 0.46, a, 0.5); }
    }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

function desenhaCasca() {
  const cv = document.createElement('canvas'); cv.width = 64; cv.height = 128; const g = cv.getContext('2d'), r = rnd(3);
  g.fillStyle = '#8a7a68'; g.fillRect(0, 0, 64, 128);
  for (let k = 0; k < 160; k++) { const x = r() * 64, l = 6 + r() * 30; g.strokeStyle = `rgba(${40 + r() * 30},${30 + r() * 20},${20 + r() * 15},${0.25 + r() * 0.4})`; g.lineWidth = 1 + r() * 2; g.beginPath(); g.moveTo(x, r() * 128); g.lineTo(x + (r() - 0.5) * 3, r() * 128 + l); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ------------------------------------------------------------------ geometrias
// tufo: 3 planos cruzados (XY, ZY, XZ) de 1 m centrados na origem; normais "para fora e para cima" (copa arredondada na luz)
// (normais puxadas para cima: o lado da sombra da copa não fica preto)
function geoTufo() {
  const P = [], N = [], U = [], C = [], I = [];
  const quad = (a, b, c, d) => { const o = P.length / 3; for (const v of [a, b, c, d]) { P.push(...v); const n = new THREE.Vector3(v[0] * 0.8, v[1] * 0.5 + 0.9, v[2] * 0.8).normalize(); N.push(n.x, n.y, n.z); C.push(...(v[1] < -0.2 ? [0.72, 0.72, 0.72] : [1, 1, 1])); } U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  quad([-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]);
  quad([0, -0.5, 0.5], [0, -0.5, -0.5], [0, 0.5, -0.5], [0, 0.5, 0.5]);
  quad([-0.5, 0, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
  return g;
}
// capim: 3 planos verticais cruzados a 60°, base no chão (y 0..1), normal para cima (luz igual dos dois lados)
function geoCapim() {
  const P = [], N = [], U = [], I = [];
  for (let k = 0; k < 3; k++) {
    const a = k * Math.PI / 3, c = Math.cos(a) * 0.5, s = Math.sin(a) * 0.5, o = P.length / 3;
    P.push(-c, 0, -s, c, 0, s, c, 1, s, -c, 1, -s); for (let j = 0; j < 4; j++) N.push(0, 1, 0);
    U.push(0, 0, 1, 0, 1, 1, 0, 1); I.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I);
  return g;
}
// madeira: cilindro afinado (topo 55% da base), 6 lados (Leve 5), origem na base, 1 m de altura
function geoMadeira(level) {
  const g = new THREE.CylinderGeometry(0.55, 1, 1, level >= 1 ? 7 : 5, 1, true); g.translate(0, 0.5, 0);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 3);
  return g;
}
// impostor: 1 quadro (largura 1, altura 1, base no chão); o shader vira de frente para a câmera (em volta do eixo vertical)
function geoQuadro() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3, 0, 1, 0.3], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ------------------------------------------------------------------ modelos das espécies (tudo × escala s da árvore)
// madeira: [comprimento, raio, yaw, inclinação(rad, 0 = de pé), altura do início]; tufos: [x, y, z, tamanho, célula]
function modelo(esp, s, seed) {
  const r = rnd(seed * 7919 + 13), M = { wood: [], tufos: [] };
  if (esp === 0) { // copa larga (ex.: árvores da mata atlântica, figueira, ipê): tronco até ~2,8 m, 4–5 galhos abertos, copa larga
    const h = 2.6 + r() * 0.8; M.wood.push([h + 0.6, 0.2, 0, (r() - 0.5) * 0.08, 0]);
    const nG = 4 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < nG; k++) {
      const yaw = k / nG * Math.PI * 2 + r() * 0.8, inc = 0.6 + r() * 0.35, L = 2.0 + r() * 1.0, y0 = h - 0.3 + r() * 0.5;
      M.wood.push([L, 0.1, yaw, inc, y0]);
      const ex = Math.sin(inc) * L, ey = y0 + Math.cos(inc) * L;
      M.tufos.push([Math.cos(yaw) * ex, ey + 0.4, Math.sin(yaw) * ex, 2.4 + r() * 0.8, k % 2 ? 'largaA' : 'largaB']);
      M.tufos.push([Math.cos(yaw) * ex * 0.55, ey + 1.1, Math.sin(yaw) * ex * 0.55, 2.2 + r() * 0.6, k % 2 ? 'largaB' : 'largaA']);
    }
    M.tufos.push([0, h + 2.6, 0, 2.8, 'largaA'], [0, h + 1.2, 0, 2.4, 'largaB']);
    M.alt = h + 4; M.larg = 7.2; M.imp = 'impLarga';
  } else if (esp === 1) { // eucalipto: tronco alto e claro, copa estreita e alta
    const h = 9 + r() * 2.5; M.wood.push([h, 0.17, 0, (r() - 0.5) * 0.06, 0]);
    for (let k = 0; k < 3; k++) { const yaw = r() * 6.28, inc = 0.45 + r() * 0.3, y0 = h * (0.55 + k * 0.12); M.wood.push([1.6 + r(), 0.06, yaw, inc, y0]); }
    for (let k = 0; k < 7; k++) { const a = r() * 6.28, d = 0.4 + r() * 1.1; M.tufos.push([Math.cos(a) * d, h * (0.55 + k * 0.065) + 0.6, Math.sin(a) * d, 1.7 + r() * 0.7, 'euca']); }
    M.alt = h + 1.6; M.larg = 4.6; M.imp = 'impEuca'; M.clara = true;
  } else if (esp === 2) { // arbusto: tufos baixos, sem tronco à vista
    const n = 3 + (r() < 0.5 ? 1 : 0);
    for (let k = 0; k < n; k++) { const a = k / n * 6.28 + r(), d = k ? 0.35 + r() * 0.35 : 0; M.tufos.push([Math.cos(a) * d, 0.55 + r() * 0.45, Math.sin(a) * d, 1.2 + r() * 0.6, 'arbusto']); }
    M.alt = 1.8; M.larg = 2.4; M.imp = 'impArbusto';
  } else { // palmeira (jerivá / canteiros da praça): estipe fino e alto, folhas compridas arqueadas
    const h = 6.6; M.wood.push([h, 0.16, 0, (r() - 0.5) * 0.06, 0]); M.palma = true;
    const nF = 9;
    for (let k = 0; k < nF; k++) { const yaw = k / nF * 6.28 + r() * 0.4, cai = k % 3 === 0 ? 0.5 : -(0.3 + r() * 0.35); M.tufos.push([yaw, h, cai, 3.6 + r() * 0.6, 'palma']); } // 1 em 3 nova (para cima), o resto arqueada para baixo
    M.alt = h + 1.2; M.larg = 6.4; M.imp = 'impPalma';
  }
  return M;
}

// ------------------------------------------------------------------ shaders (ganchos encadeados; o three monta o resto: luz, névoa, gradação)
const VENTO_FN = PZ_VENTO_GLSL + `
vec2 pzBalanco(vec3 wp, float altura, float amp) {
  float t = pzWind.w;
  float frente = 0.5 + 0.5 * sin(dot(wp.xz, pzWind.xy) * 0.07 - t * 1.25);        // rajada que anda pelo mapa
  float f = pzWind.z * (0.35 + 0.65 * frente * frente);
  float ph = dot(wp.xz, vec2(0.37, 0.23));
  float o = sin(t * 1.9 + ph) * 0.55 + sin(t * 3.7 + ph * 1.7) * 0.25 + 0.45;
  return pzWind.xy * (f * o * amp * altura);
}
`;
// vértice instanciado em coordenadas do mundo + balanço (o mesmo para madeira, folhas e capim)
function ganchoVento(mat, chave, corpo) {
  encadearShader(mat, chave, (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VENTO_FN + (corpo.decl || ''))
      .replace('#include <project_vertex>', `
  vec4 pzW = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
  vec3 pzO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  ${corpo.vert}
  vec4 mvPosition = viewMatrix * pzW;
  gl_Position = projectionMatrix * mvPosition;`);
    if (corpo.uv) sh.vertexShader = sh.vertexShader.replace('#include <uv_vertex>', '#include <uv_vertex>\n' + corpo.uv);
    // planos com as duas faces: a luz usa a normal do vértice dos dois lados (o three inverteria a de trás → folha preta atrás)
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
    if (corpo.frag) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + (corpo.fragDecl || '')).replace('#include <map_fragment>', '#include <map_fragment>\n' + corpo.frag);
    Object.assign(sh.uniforms, corpo.uniforms || {});
  });
}

export class Natureza {
  constructor(W) {
    this.W = W; const Q = W.Q, L = this.L = Q.level, sh = this.sh = Q.sombra ?? L >= 1;
    this.dados = (typeof window !== 'undefined' && window.__pz && window.__pz.natureza) || null;
    this.dens = 1; try { const v = localStorage.getItem('pz_veg'); if (v === '0' || v === '2') this.dens = +v; } catch (e) {}
    this.ventoLigado = true; try { this.ventoLigado = localStorage.getItem('pz_vento') !== '0'; } catch (e) {}
    const S = L >= 1 ? 1024 : 512; this.S = S;
    this.atlas = desenhaAtlas(S);
    this.cel = {}; for (const k in CEL) this.cel[k] = celUV(k, S);
    const M = (o) => L >= 1 ? new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0, ...o }) : new THREE.MeshLambertMaterial(o);
    this.U = { lod: { value: new THREE.Vector4(0, 0, 40, FAIXA_ARV) }, capim: { value: new THREE.Vector4(0, 0, 15, 0) }, arv3d: { value: new THREE.Vector4(0, 0, 30, 36) } };
    // folhagem
    this.matFolha = M({ map: this.atlas, alphaTest: 0.5, side: THREE.DoubleSide, vertexColors: true });
    ganchoVento(this.matFolha, 'folhagem', {
      decl: 'attribute vec4 aCel;\n', uv: 'vMapUv = aCel.xy + uv * aCel.zw;',
      vert: 'pzW.xz += pzBalanco(pzO, max(0.0, pzW.y - pzO.y - 1.2) * 0.05 + 0.06, 1.0);',
    });
    // madeira: casca; o topo balança junto com as folhas (mesma função), a base fica parada
    this.matMadeira = M({ map: desenhaCasca(), vertexColors: false });
    ganchoVento(this.matMadeira, 'madeira', { vert: 'pzW.xz += pzBalanco(pzO, max(0.0, pzW.y - pzO.y - 1.2) * 0.05, 1.0);' });
    // streaming-v1: a árvore 3D (folhas e madeira) entra em pontilhado na borda do conjunto "perto"; o impostor sai no mesmo pixel
    desvanecer(this.matFolha, this.U.arv3d, { chave: 'arv3d', atributo: 'aPzR', faixa: FAIXA_ARV }); desvanecer(this.matMadeira, this.U.arv3d, { chave: 'arv3d', atributo: 'aPzR', faixa: FAIXA_ARV });
    // impostor: quadro virado para a câmera; some perto (dentro do raio do conjunto "perto": aí a árvore 3D está desenhada)
    this.matLonge = M({ map: this.atlas, alphaTest: 0.42, side: THREE.DoubleSide });
    ganchoVento(this.matLonge, 'impostor', {
      decl: 'attribute vec4 aCel;\nuniform vec4 pzLod;\nvarying float vPzImp;\n', uv: 'vMapUv = aCel.xy + uv * aCel.zw;', uniforms: { pzLod: this.U.lod },
      vert: `{ vec3 dir = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]); dir.y = 0.0; dir = normalize(dir);
    float sx = length(instanceMatrix[0].xyz), sy = length(instanceMatrix[1].xyz);
    pzW.xyz = pzO + dir * position.x * sx + vec3(0.0, position.y * sy, 0.0);
    pzW.xz += pzBalanco(pzO, position.y * sy * 0.03, 1.0);
    // streaming-v1: some em pontilhado onde a árvore 3D aparece (mesma faixa, pela câmera; ver _refazPerto)
    vPzImp = 1.0 - smoothstep(pzLod.z - ${PASSO_ARV.toFixed(1)} - pzLod.w, pzLod.z - ${PASSO_ARV.toFixed(1)}, distance(pzO.xz, cameraPosition.xz));
    if (vPzImp > 0.997 || sx < 0.001) pzW.xyz = pzO; }`,
      fragDecl: 'varying float vPzImp;\n' + RUIDO_GLSL, frag: 'if (vPzImp > 0.001 && pzRuido(gl_FragCoord.xy) < vPzImp) discard;',
    });
    // capim: some (encolhe para o chão) na borda do raio; escurece na base
    this.matCapim = M({ map: this.atlas, alphaTest: 0.5, side: THREE.DoubleSide });
    ganchoVento(this.matCapim, 'capim', {
      decl: 'attribute vec4 aCel;\nuniform vec4 pzCapim;\nvarying float vPzH;\n', uv: 'vMapUv = aCel.xy + uv * aCel.zw; vPzH = uv.y;', uniforms: { pzCapim: this.U.capim },
      vert: `{ float d = distance(pzO.xz, cameraPosition.xz), k = smoothstep(pzCapim.z, pzCapim.z * 0.72, d);
    pzW.y = pzO.y + (pzW.y - pzO.y) * k;
    pzW.xz += pzBalanco(pzO, position.y * position.y, 0.55); }`,
      fragDecl: 'varying float vPzH;\n', frag: 'diffuseColor.rgb *= 0.55 + 0.45 * vPzH;',
    });
    this._arvores();
    this._malhas();
    this._chao();
    this._rios();
    this._vento();
    this.cx = 1e9; this.cz = 1e9; this.gx = 1e9; this.gz = 1e9; this.colX = 1e9; this.colZ = 1e9;
    this.est = { perto: 0, tufos: 0, madeira: 0, capim: 0, colisores: 0, refeitoMs: 0, capimMs: 0 };
  }

  // ---------------------------------------------------------------- lista de árvores: as do map.json (world.trees) + as das matas
  _arvores() {
    const W = this.W, todas = this.todas = [];
    for (const t of W.trees) { t.esp = t.palm ? 3 : (hash(t.i * 2654435761 + 7) < 0.86 ? 0 : 1); t.mapa = true; todas.push(t); }
    this.mata = [];
    const A = this.dados?.arvores || [];
    A.forEach((a, k) => {
      const t = { i: 100000 + k, x: a[0], z: a[1], s: a[2], esp: a[3], alive: true, col: null, body: null, hp: a[3] === 2 ? 20 : 70, palm: a[3] === 3, mata: true };
      this.mata.push(t); todas.push(t);
    });
    this.grade = new Map();
    for (const t of todas) { const k = Math.floor(t.x / G) * 4099 + Math.floor(t.z / G); let l = this.grade.get(k); if (!l) this.grade.set(k, l = []); l.push(t); }
    this.n = { mapa: W.trees.length, mata: this.mata.length };
  }

  _malhas() {
    const L = this.L, sc = this.W.scene;
    const capF = CAP_FOLHA[L] * (this.dens === 2 ? 1.4 : 1) | 0;
    this.folha = new THREE.InstancedMesh(geoTufo(), this.matFolha, capF);
    this.aCelF = new THREE.InstancedBufferAttribute(new Float32Array(capF * 4), 4); this.folha.geometry.setAttribute('aCel', this.aCelF);
    this.folha.setColorAt(0, _c.set(1, 1, 1));
    this.madeira = new THREE.InstancedMesh(geoMadeira(L), this.matMadeira, capF);
    this.madeira.setColorAt(0, _c.set(1, 1, 1));
    for (const m of [this.folha, this.madeira]) { m.count = 0; m.frustumCulled = false; m.castShadow = this.sh; m.receiveShadow = false; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); sc.add(m); }
    this.folha.name = 'vegetacao:folhas'; this.madeira.name = 'vegetacao:madeira';
    // streaming-v1: raio do pontilhado POR INSTÂNCIA (aPzR): árvore derrubada (com corpo) = sem limite (continua desenhada longe)
    for (const m of [this.folha, this.madeira]) { m.geometry.setAttribute('aPzR', new THREE.InstancedBufferAttribute(new Float32Array(capF).fill(1e4), 1)); marcarDesv(m, this.U.arv3d, true, { attr: 'aPzR', faixa: FAIXA_ARV }); }
    if (this.sh) { // sombra das folhas: o material de profundidade padrão leria o atlas inteiro (sem aCel) → sombra com a forma errada
      const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: this.atlas, alphaTest: 0.5, side: THREE.DoubleSide });
      encadearShader(dm, 'folhagemSombra', (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = aCel.xy + uv * aCel.zw;'); });
      this.folha.customDepthMaterial = dm;
    }
    // impostores: todas as árvores (estáticos; a derrubada some)
    const T = this.todas, n = T.length;
    this.longe = new THREE.InstancedMesh(geoQuadro(), this.matLonge, n);
    const cel = new Float32Array(n * 4);
    T.forEach((t, k) => {
      const md = modelo(t.esp, t.s, t.i); t.mod = md; t.li = k;
      const c = this.cel[md.imp]; cel.set(c, k * 4);
      const h = md.alt * t.s, w = h * (CEL[md.imp][2] / CEL[md.imp][3]); // quadro com a mesma proporção da célula (largura/altura)
      this.longe.setMatrixAt(k, _m.compose(_p.set(t.x, 0, t.z), _q.identity(), _s.set(w, h, 1)));
      const g = 0.82 + hash(t.i * 31 + 5) * 0.3; this.longe.setColorAt(k, _c.setRGB(g, g, g));
    });
    this.longe.geometry.setAttribute('aCel', new THREE.InstancedBufferAttribute(cel, 4));
    this.longe.frustumCulled = false; this.longe.castShadow = false; this.longe.name = 'vegetacao:longe'; sc.add(this.longe);
    // capim
    const capC = CAP_CAPIM[L] * (this.dens === 2 ? 1.6 : 1) | 0;
    this.capim = new THREE.InstancedMesh(geoCapim(), this.matCapim, capC);
    this.aCelC = new THREE.InstancedBufferAttribute(new Float32Array(capC * 4), 4); this.capim.geometry.setAttribute('aCel', this.aCelC);
    this.capim.setColorAt(0, _c.set(1, 1, 1));
    this.capim.count = 0; this.capim.frustumCulled = false; this.capim.castShadow = false; this.capim.receiveShadow = this.sh; this.capim.name = 'vegetacao:capim';
    this.capim.instanceMatrix.setUsage(THREE.DynamicDrawUsage); sc.add(this.capim);
  }

  // ---------------------------------------------------------------- grade do chão (2 m): tipo de capim por célula
  _chao() {
    const d = this.dados?.chao, im = typeof window !== 'undefined' && window.__pz && window.__pz.naturezaChao;
    this.chao = null;
    if (!d || !im) return;
    try {
      const cv = document.createElement('canvas'); cv.width = d.nx; cv.height = d.nz;
      const g = cv.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0);
      const px = g.getImageData(0, 0, d.nx, d.nz).data, a = new Uint8Array(d.nx * d.nz);
      for (let i = 0; i < a.length; i++) a[i] = Math.round(px[i * 4] / 40);
      this.chao = { a, nx: d.nx, nz: d.nz, p: d.passo };
    } catch (e) { console.warn('natureza_chao', e); }
  }
  tipoChao(x, z) {
    const c = this.chao; if (!c) return 0;
    const i = Math.floor((x + this.W.W / 2) / c.p), j = Math.floor((z + this.W.H / 2) / c.p);
    return i < 0 || j < 0 || i >= c.nx || j >= c.nz ? 0 : c.a[j * c.nx + i];
  }

  // ---------------------------------------------------------------- rios: água + barranco, 1 malha, 1 material (textura do chão nas margens)
  _rios() {
    const R = this.dados?.rios || []; this.rios = R; this.rioGrade = new Map();
    if (!R.length) return;
    const P = [], UV = [], A = [], I = [], W = this.W.W, H = this.W.H;
    const uvc = (x, z) => [x / W + 0.5, 0.5 - z / H];
    const MARG = 1.8;
    for (const rio of R) {
      const p = rio.p, hw = rio.w / 2;
      // normais médias nos vértices da linha
      const nrm = p.map((q, i) => {
        const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return [-dz / l, dx / l];
      });
      let s = 0;
      // perfil (distância do eixo, altura, é água?): barranco sobe a 0,28 m e desce até o chão
      const perfil = [[-hw - MARG, 0.0, 0], [-hw - 0.7, 0.28, 0], [-hw, 0.06, 0], [-hw, 0.05, 1], [hw, 0.05, 1], [hw, 0.06, 0], [hw + 0.7, 0.28, 0], [hw + MARG, 0.0, 0]];
      const o0 = P.length / 3;
      for (let i = 0; i < p.length; i++) {
        if (i) s += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
        for (const [d, y, ag] of perfil) {
          const x = p[i][0] + nrm[i][0] * d, z = p[i][1] + nrm[i][1] * d;
          P.push(x, y, z); UV.push(...uvc(x, z)); A.push(s, (d + hw) / (2 * hw), ag);
        }
        if (i) for (let k = 0; k < perfil.length - 1; k++) {
          if (k === 2 || k === 4) continue; // degraus verticais de largura zero (troca barranco/água)
          const a = o0 + (i - 1) * perfil.length + k, b = a + perfil.length;
          I.push(a, b, a + 1, a + 1, b, b + 1);
        }
        // grade de busca (andar mais devagar na água)
        if (i) { const a = p[i - 1], b = p[i]; for (let t = 0; t <= 1; t += 0.25) { const k = Math.floor((a[0] + (b[0] - a[0]) * t) / 8) * 4099 + Math.floor((a[1] + (b[1] - a[1]) * t) / 8); let l = this.rioGrade.get(k); if (!l) this.rioGrade.set(k, l = []); if (!l.includes(rio)) l.push(rio); } }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2));
    g.setAttribute('aRio', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(I); g.computeVertexNormals();
    const L = this.L;
    const mat = L >= 1 ? new THREE.MeshStandardMaterial({ map: this.W.mats.ground.map, roughness: 0.9, metalness: 0 }) : new THREE.MeshLambertMaterial({ map: this.W.mats.ground.map });
    mat.polygonOffset = true; mat.polygonOffsetFactor = -1; mat.polygonOffsetUnits = -1;
    encadearShader(mat, 'rio', (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRio; varying vec3 vRio; varying vec3 vPzWP;')
        .replace('#include <uv_vertex>', '#include <uv_vertex>\n vRio = aRio;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vPzWP = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PZ_VENTO_GLSL + 'varying vec3 vRio; varying vec3 vPzWP; uniform vec4 pzSolRio;\n float pzAgua = 0.0; vec3 pzRefl = vec3(0.0);')
        .replace('#include <map_fragment>', `#include <map_fragment>
  pzAgua = step(0.5, vRio.z);
  if (pzAgua > 0.5) {
    float t = pzTempo.x; vec2 q = vec2(vRio.x * 0.9 - t * 0.55, vRio.y * 3.0);
    float o = sin(q.x * 2.1 + sin(q.y * 2.7 + t * 0.8) * 1.4) * 0.5 + sin(q.x * 4.7 - q.y * 3.1 + t * 1.3) * 0.25;
    vec3 V = normalize(cameraPosition - vPzWP);
    vec3 Nw = normalize(vec3(o * 0.08 * pzWind.x, 1.0, o * 0.08 * pzWind.y + o * 0.06));
    float fr = pow(1.0 - max(V.y, 0.0), 4.0);
    float beira = smoothstep(0.0, 0.18, vRio.y) * smoothstep(1.0, 0.82, vRio.y);
    diffuseColor.rgb = mix(vec3(0.13, 0.12, 0.08), vec3(0.04, 0.07, 0.06), beira) * (0.9 + 0.2 * o);
    float sp = pow(max(dot(reflect(-V, Nw), normalize(pzSolRio.xyz)), 0.0), 80.0) * step(0.0, pzSolRio.y);
    #ifdef USE_FOG
    pzRefl = (fogColor * (0.32 + 0.55 * fr) + vec3(0.8, 0.85, 0.9) * smoothstep(0.55, 0.75, o) * 0.07) * beira + vec3(1.0, 0.95, 0.85) * sp * 0.9 * beira;
    #endif
  } else {
    float lama = 1.0 - smoothstep(0.0, 0.6, abs(vRio.y - 0.5) * 2.0 - 1.0);
    diffuseColor.rgb *= 0.84 * (1.0 - 0.25 * lama); // 0,84 ≈ média do detalhe do chão (materials.js), a margem não fica mais clara que o chão
  }`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += pzRefl;');
      sh.uniforms.pzSolRio = { value: ATM.sunDir };
    });
    this.rio = new THREE.Mesh(g, mat); this.rio.receiveShadow = this.sh; this.rio.name = 'vegetacao:rios'; this.W.scene.add(this.rio);
  }
  // fator de velocidade do jogador (água rasa: 55%)
  naAgua(x, z) {
    const l = this.rioGrade?.get(Math.floor(x / 8) * 4099 + Math.floor(z / 8)); if (!l) return false;
    for (const rio of l) {
      const p = rio.p, hw = rio.w / 2;
      for (let i = 1; i < p.length; i++) {
        const a = p[i - 1], b = p[i], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2));
        if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < hw) return true;
      }
    }
    return false;
  }
  fatorAndar(x, z) { return this.naAgua(x, z) ? 0.55 : 1; }

  // ---------------------------------------------------------------- vento visível: riscos finos, 1 malha, tudo no shader
  _vento() {
    const n = RISCOS[this.L], P = [], S = [], I = [];
    for (let k = 0; k < n; k++) {
      const o = P.length / 2;
      for (const [x, y] of [[-0.5, -1], [0.5, -1], [0.5, 1], [-0.5, 1]]) { P.push(x, y); S.push(hash(k * 97 + 1), hash(k * 97 + 2), hash(k * 97 + 3), hash(k * 97 + 4)); }
      I.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((v, i) => i % 2 ? [v, 0] : [v]), 3));
    g.setAttribute('aSeed', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.matVento = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { pzTempo: { value: ATM.tempo }, pzWind: { value: ATM.wind }, pzLuz: { value: 1 }, pzCaixa: { value: [18, 24, 30][this.L] } },
      vertexShader: PZ_VENTO_GLSL + `
uniform float pzLuz; uniform float pzCaixa; attribute vec4 aSeed; varying float vA; varying float vY; varying float vX;
float h1(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float vida = 2.2 + aSeed.w * 1.6;
  float ct = pzTempo.x / vida + aSeed.z * 7.0, ciclo = floor(ct), f = fract(ct);
  float sorte = h1(ciclo * 17.13 + aSeed.x * 91.7);
  float ativo = step(1.0 - pzWind.z * 0.9, sorte);                  // mais riscos com vento forte; com vento fraco quase nenhum
  vec3 dir = normalize(vec3(pzWind.x, 0.0, pzWind.y));
  vec3 c0 = cameraPosition + vec3((h1(ciclo * 3.1 + aSeed.y * 13.0) - 0.5) * pzCaixa, -0.9 + h1(ciclo * 5.7 + aSeed.x * 7.0) * 2.6, (h1(ciclo * 7.3 + aSeed.z * 11.0) - 0.5) * pzCaixa);
  vec3 c = c0 + dir * (f - 0.5) * (6.0 + 5.0 * pzWind.z);           // anda com o vento durante a vida
  float d0 = distance(c0.xz, cameraPosition.xz);
  float L = 1.6 + aSeed.y * 2.4;
  vec3 lado = normalize(cross(dir, normalize(c - cameraPosition)));
  vec3 p = c + dir * position.x * L + lado * position.y * 0.02 * (1.0 + distance(c, cameraPosition) * 0.1);
  p.y += sin(position.x * 3.0 + pzTempo.x * 2.0 + aSeed.x * 6.0) * 0.12;
  float perto = (1.0 - smoothstep(pzCaixa * 0.4, pzCaixa * 0.5, d0)) * smoothstep(1.5, 3.0, d0); // corte pelo ponto de nascimento (não pisca ao andar)
  vA = ativo * sin(f * 3.14159) * sin(f * 3.14159) * perto * pzLuz * 0.55;
  vY = position.y; vX = position.x * 2.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: 'varying float vA; varying float vY; varying float vX;\nvoid main() { gl_FragColor = vec4(1.0, 1.0, 1.0, vA * (1.0 - vY * vY) * (1.0 - vX * vX)); }',
    });
    this.vento = new THREE.Mesh(g, this.matVento); this.vento.frustumCulled = false; this.vento.renderOrder = 5; this.vento.name = 'vegetacao:vento';
    this.vento.visible = this.ventoLigado; this.W.scene.add(this.vento);
  }
  setVento(v) { this.ventoLigado = !!v; this.vento.visible = this.ventoLigado; try { localStorage.setItem('pz_vento', v ? '1' : '0'); } catch (e) {} }
  setDensidade(v) { this.dens = Math.max(0, Math.min(2, v | 0)); this.cx = this.gx = 1e9; try { localStorage.setItem('pz_veg', String(this.dens)); } catch (e) {} }

  // ---------------------------------------------------------------- por quadro (chamado de world.updateVisibility)
  update(cam, viewDist) {
    const x = cam.position.x, z = cam.position.z, D = DENS[this.dens];
    const rA = RAIO_ARV[this.L] * D.arv, rC = RAIO_CAPIM[this.L] * Math.sqrt(D.capim);
    if (Math.hypot(x - this.cx, z - this.cz) > 4) this._refazPerto(x, z, rA);
    if (Math.hypot(x - this.gx, z - this.gz) > 2) this._refazCapim(x, z, rC + 2.2, D.capim); // streaming-v1: +2,2 m (o passo de 2 m): o tufo novo já nasce fora do raio do shader (antes entrava a ~40% da altura)
    if (Math.hypot(x - this.colX, z - this.colZ) > 3) this._colisores(x, z);
    this.U.capim.value.z = rC;
    // riscos de vento: fortes de dia, fracos à noite (céu escuro: risco branco não faz sentido)
    this.matVento.uniforms.pzLuz.value = Math.max(0.15, Math.min(1, (ATM.sunDir.y + 0.05) * 5));
  }

  _poeArvore(t) {
    const F = this.folha, Md = this.madeira, a = Md.count, b = F.count; this._poeArvore0(t);
    const v = t.body ? 1e4 : (this._rArv ?? 1e4); F.geometry.attributes.aPzR.array.fill(v, b, F.count); Md.geometry.attributes.aPzR.array.fill(v, a, Md.count);
    F.geometry.attributes.aPzR.needsUpdate = Md.geometry.attributes.aPzR.needsUpdate = true;
  }
  _poeArvore0(t) {
    const md = t.mod, s = t.s, F = this.folha, Md = this.madeira;
    if (t.body) { const p = t.body.translation(), r = t.body.rotation(); _base.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1)); }
    else _base.compose(_p.set(t.x, 0, t.z), _q.setFromAxisAngle(_s.set(0, 1, 0), hash(t.i * 7 + 3) * 6.283), _s.set(1, 1, 1));
    t.ni = [Md.count, F.count];
    const clara = md.clara ? 1 : 0, cor = md.palma ? [0.75, 0.68, 0.58] : clara ? [1.25, 1.18, 1.05] : [0.72, 0.6, 0.5];
    for (const [L, r, yaw, inc, y0] of md.wood) {
      if (Md.count >= Md.instanceMatrix.count) break;
      _q2.setFromEuler(_e.set(0, -yaw, 0)).multiply(_q.setFromAxisAngle(_p.set(0, 0, 1), -inc));
      _m.compose(_p.set(0, y0 * s, 0), _q2, _s.set(r * s, L * s, r * s));
      Md.setMatrixAt(Md.count, _m2.multiplyMatrices(_base, _m)); Md.setColorAt(Md.count, _c.setRGB(cor[0], cor[1], cor[2])); Md.count++;
    }
    const g = 0.85 + hash(t.i * 131 + 1) * 0.3, hue = hash(t.i * 17 + 9) - 0.5;
    for (const tf of md.tufos) {
      if (F.count >= F.instanceMatrix.count) break;
      const k = F.count;
      if (md.palma) { // folha de palmeira: plano horizontal do tufo esticado (comprimento × largura), inclinado para baixo, saindo do topo
        const [yaw, y, cai, Lf] = tf;
        _q2.setFromEuler(_e.set(0, -yaw, 0)).multiply(_q.setFromAxisAngle(_p.set(0, 0, 1), cai));
        _p.set(Lf / 2 * s, 0, 0).applyQuaternion(_q2).add(_s.set(0, y * s, 0));
        _m.compose(_p, _q2, _s.set(Lf * s, 0.02 * s, Lf * 0.36 * s));
      } else {
        _m.compose(_p.set(tf[0] * s, tf[1] * s, tf[2] * s), _q.setFromAxisAngle(_s.set(0, 1, 0), (k * 2.39996) % 6.283), _s.set(tf[3] * s, tf[3] * s * 0.85, tf[3] * s));
      }
      F.setMatrixAt(k, _m2.multiplyMatrices(_base, _m));
      F.setColorAt(k, _c.setRGB(g * (1 + hue * 0.15), g, g * (1 - hue * 0.2)));
      this.aCelF.array.set(this.cel[md.palma ? 'palma' : tf[4]], k * 4); F.count++;
    }
    t.ni.push(Md.count, F.count);
  }

  _refazPerto(x, z, r) {
    const t0 = performance.now();
    this.cx = x; this.cz = z;
    const lista = [];
    const g0x = Math.floor((x - r) / G), g1x = Math.floor((x + r) / G), g0z = Math.floor((z - r) / G), g1z = Math.floor((z + r) / G);
    for (let gx = g0x; gx <= g1x; gx++) for (let gz = g0z; gz <= g1z; gz++) {
      const l = this.grade.get(gx * 4099 + gz); if (!l) continue;
      for (const t of l) { const d = Math.hypot(t.x - x, t.z - z); if (d < r) { t._d = d; lista.push(t); } }
    }
    // árvores derrubadas que caíram longe da grade original continuam desenhadas
    for (const t of this.W.dynTrees) if (t.mod && !lista.includes(t) && Math.hypot(t.x - x, t.z - z) < r + 10) { t._d = 0; lista.push(t); }
    lista.sort((a, b) => a._d - b._d);
    const F = this.folha, Md = this.madeira; F.count = 0; Md.count = 0;
    let rEf = r; this._rArv = r - PASSO_ARV;
    for (const t of this.perto || []) t.ni = null;
    for (const t of lista) {
      if (F.count + 20 > F.instanceMatrix.count || Md.count + 8 > Md.instanceMatrix.count) { rEf = t._d; break; } // cheio: o raio encolhe (o impostor cobre o resto)
      this._poeArvore(t);
    }
    this.perto = lista.filter(t => t.ni);
    this.U.lod.value.set(x, z, rEf, FAIXA_ARV);
    this.U.arv3d.value.z = rEf - PASSO_ARV - FAIXA_ARV; this.U.arv3d.value.w = rEf - PASSO_ARV;
    if (rEf !== r) { this._rArv = rEf - PASSO_ARV; for (const m of [F, Md]) { const A = m.geometry.attributes.aPzR.array; for (let i = 0; i < m.count; i++) if (A[i] < 1e4) A[i] = this._rArv; } } // cheio: raio menor
    F.instanceMatrix.needsUpdate = Md.instanceMatrix.needsUpdate = true; this.aCelF.needsUpdate = true;
    if (F.instanceColor) F.instanceColor.needsUpdate = true; if (Md.instanceColor) Md.instanceColor.needsUpdate = true;
    this.est.perto = this.perto.length; this.est.tufos = F.count; this.est.madeira = Md.count; this.est.raio = rEf;
    this.est.refeitoMs = performance.now() - t0;
  }

  // árvore derrubada (world.fellTree): some o impostor; a 3D segue o corpo (world.update chama moveu)
  derrubada(t) { if (t.li !== undefined) { this.longe.setMatrixAt(t.li, ZERO); this.longe.instanceMatrix.needsUpdate = true; } }
  moveu(t) {
    if (!t.ni) return;
    // reescreve só as instâncias desta árvore (mesmas posições no buffer)
    const F = this.folha, Md = this.madeira, sv = [Md.count, F.count];
    Md.count = t.ni[0]; F.count = t.ni[1]; this._poeArvore(t); Md.count = sv[0]; F.count = sv[1];
    F.instanceMatrix.needsUpdate = Md.instanceMatrix.needsUpdate = true;
  }

  // ---------------------------------------------------------------- capim (grade de 2 m em volta do jogador; posição sorteada pela célula)
  _refazCapim(x, z, r, dens) {
    const t0 = performance.now(); this.gx = x; this.gz = z;
    const C = this.capim, cap = C.instanceMatrix.count, arr = C.instanceMatrix.array, cel = this.aCelC.array;
    let n = 0;
    if (this.chao) {
      const p = this.chao.p, ox = this.W.W / 2, oz = this.W.H / 2;
      const i0 = Math.floor((x - r + ox) / p), i1 = Math.floor((x + r + ox) / p), j0 = Math.floor((z - r + oz) / p), j1 = Math.floor((z + r + oz) / p);
      const cCap = this.cel.capim, cAlto = this.cel.matoAlto;
      // por tipo: [tufos por célula, altura mín, altura extra, fração de mato alto]
      const T = [null, [1.2, 0.22, 0.2, 0], [2.0, 0.35, 0.35, 0.3], [2.6, 0.7, 0.6, 0.75], [0.5, 0.2, 0.2, 0.1], [1.3, 0.45, 0.5, 0.35]]; // margem: mais rala e mais baixa (a água tem de aparecer)
      for (let j = j0; j <= j1 && n < cap; j++) for (let i = i0; i <= i1 && n < cap; i++) {
        if (i < 0 || j < 0 || i >= this.chao.nx || j >= this.chao.nz) continue;
        const tp = this.chao.a[j * this.chao.nx + i]; if (!tp || tp > 5) continue;
        const R = T[tp], base = (j * 7919 + i) * 13, qt = R[0] * dens, nn = Math.floor(qt) + (hash(base) < qt % 1 ? 1 : 0);
        for (let k = 0; k < nn && n < cap; k++) {
          const hx = hash(base + k * 3 + 1), hz = hash(base + k * 3 + 2), hh = hash(base + k * 3 + 3);
          const px = i * p - ox + hx * p, pz = j * p - oz + hz * p;
          if ((px - x) * (px - x) + (pz - z) * (pz - z) > r * r) continue;
          const alto = hh < R[3], h = (R[1] + R[2] * hash(base + k * 5 + 7)) * (alto ? 1.3 : 1), w = h * (alto ? 0.9 : 1.3);
          const a = hh * 40, c = Math.cos(a), s = Math.sin(a), o = n * 16;
          arr[o] = c * w; arr[o + 1] = 0; arr[o + 2] = -s * w; arr[o + 3] = 0;
          arr[o + 4] = 0; arr[o + 5] = h; arr[o + 6] = 0; arr[o + 7] = 0;
          arr[o + 8] = s * w; arr[o + 9] = 0; arr[o + 10] = c * w; arr[o + 11] = 0;
          arr[o + 12] = px; arr[o + 13] = 0; arr[o + 14] = pz; arr[o + 15] = 1;
          cel.set(alto ? cAlto : cCap, n * 4);
          const g = 0.8 + hash(base + k * 11) * 0.35; C.instanceColor.array[n * 3] = g; C.instanceColor.array[n * 3 + 1] = g; C.instanceColor.array[n * 3 + 2] = g * 0.92;
          n++;
        }
      }
    }
    C.count = n; C.instanceMatrix.needsUpdate = true; this.aCelC.needsUpdate = true; C.instanceColor.needsUpdate = true;
    this.est.capim = n; this.est.capimMs = performance.now() - t0;
  }

  // ---------------------------------------------------------------- colisores das árvores das matas (só troncos perto; arbusto não tem)
  _colisores(x, z) {
    this.colX = x; this.colZ = z;
    const W = this.W, { R, rw } = W;
    if (!this.corpo) this.corpo = rw.createRigidBody(R.RigidBodyDesc.fixed());
    if (!this.comCol) this.comCol = new Set();
    for (const t of this.comCol) if (!t.col || t.body || Math.hypot(t.x - x, t.z - z) > 42) {
      if (t.col && !t.body) { W.owner.delete(t.col.handle); rw.removeCollider(t.col, true); t.col = null; }
      this.comCol.delete(t);
    }
    const r = 30, g0x = Math.floor((x - r) / G), g1x = Math.floor((x + r) / G), g0z = Math.floor((z - r) / G), g1z = Math.floor((z + r) / G);
    for (let gx = g0x; gx <= g1x; gx++) for (let gz = g0z; gz <= g1z; gz++) {
      const l = this.grade.get(gx * 4099 + gz); if (!l) continue;
      for (const t of l) {
        if (!t.mata || t.esp === 2 || !t.alive || t.body || t.col || Math.hypot(t.x - x, t.z - z) > r) continue;
        const col = rw.createCollider(R.ColliderDesc.cylinder(1.6 * t.s, 0.22 * t.s).setTranslation(t.x, 1.6 * t.s, t.z), this.corpo);
        t.col = col; W.owner.set(col.handle, { type: 'tree', ref: t }); this.comCol.add(t);
      }
    }
    this.est.colisores = this.comCol.size;
  }
}
