// sobrevivencia-c: geometria e textura das peças da base (puro: roda no Node para medir vértices).
// Cada parte vira caixa, cilindro, cone, saco (esfera achatada) ou pedra; tudo é juntado numa lista só por tipo
// (base.js junta as peças numa malha única: 1 chamada de desenho). A textura é um atlas 2×2 desenhado em canvas
// (madeira, chapa, saco, pedra), em tons claros: a cor de cada parte vem das cores por vértice (multiplica).
import * as THREE from 'three';

// regiões do atlas [u0, v0, u1, v1] (com margem para o mipmap não misturar vizinhos)
const M = 0.035;
export const ATLAS = { w: [0 + M, 0.5 + M, 0.5 - M, 1 - M], m: [0.5 + M, 0.5 + M, 1 - M, 1 - M], s: [0 + M, 0 + M, 0.5 - M, 0.5 - M], p: [0.5 + M, 0 + M, 1 - M, 0.5 - M] };
const rr = (k) => { const x = Math.sin(k * 91.7 + 13.3) * 43758.5453; return x - Math.floor(x); };
const _c = new THREE.Color();

function forma(f, sx, sy, sz) {
  let g;
  if (f === 'c') g = new THREE.CylinderGeometry(0.5, 0.5, 1, 7, 1);
  else if (f === 'k') g = new THREE.ConeGeometry(0.5, 1, 7, 1);
  else if (f === 's') g = new THREE.SphereGeometry(0.5, 8, 4);
  else if (f === 'r') g = new THREE.IcosahedronGeometry(0.5, 0);
  else g = new THREE.BoxGeometry(1, 1, 1);
  const n = g.index ? g.toNonIndexed() : g; if (n !== g) g.dispose();
  if (!n.attributes.uv) { // icosaedro já tem uv; garantia
    n.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2)); }
  n.scale(sx, sy, sz); return n;
}

// partes → { pos, nor, col, uv, n } (coords locais da peça)
export function geoPartes(partes) {
  const pos = [], nor = [], col = [], uv = [];
  partes.forEach((pt, idx) => {
    const [x, y, z, sx, sy, sz, cor, rx = 0, rz = 0, op = {}] = pt;
    const b = forma(op.f, sx, sy, sz);
    if (op.ry) b.rotateY(op.ry); if (rx) b.rotateX(rx); if (rz) b.rotateZ(rz); b.translate(x, y, z);
    const a = b.attributes.position.array, n = b.attributes.normal.array, u = b.attributes.uv.array, R = ATLAS[op.t] || ATLAS.p;
    _c.set(cor); const j = 0.9 + 0.18 * rr(idx + partes.length * 0.37); // cada tábua/chapa um tom um pouco diferente
    // ladrilho por face: a parte comprida "estica" a veia da madeira em vez de repetir (barato e sem costura)
    const giro = rr(idx * 3.1) > 0.5, du = (rr(idx * 5.7) * 0.35), dv = (rr(idx * 2.3) * 0.35);
    const mini = Math.max(sx, sy, sz) < 0.03; // prego: só as faces da frente e de cima (ninguém vê o resto)
    for (let i = 0, k = 0; i < a.length; i += 3, k += 2) {
      if (mini && i % 9 === 0 && !(n[i + 1] > 0.5 || n[i + 2] > 0.5)) { i += 6; k += 4; continue; }
      pos.push(a[i], a[i + 1], a[i + 2]); nor.push(n[i], n[i + 1], n[i + 2]);
      const s = j * (0.92 + 0.08 * Math.abs(n[i + 1]) + (n[i + 2] > 0.5 ? 0.04 : 0)); col.push(_c.r * s, _c.g * s, _c.b * s);
      let uu = u[k], vv = u[k + 1]; if (giro) vv = 1 - vv; uu = du + uu * 0.65; vv = dv + vv * 0.65;
      uv.push(R[0] + (R[2] - R[0]) * uu, R[1] + (R[3] - R[1]) * vv);
    }
    b.dispose();
  });
  return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), uv: new Float32Array(uv), n: pos.length / 3 };
}

// atlas procedural 256×256 (desenhado uma vez; ~256 KB de GPU)
export function atlasTex() {
  if (typeof document === 'undefined') return null;
  const S = 256, H = S / 2, cv = document.createElement('canvas'); cv.width = cv.height = S; const g = cv.getContext('2d');
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  // madeira (cima-esquerda): veios horizontais + nós
  g.fillStyle = '#e6e0d6'; g.fillRect(0, 0, H, H);
  for (let y = 0; y < H; y++) { const v = 200 + 40 * Math.sin(y * 0.55 + Math.sin(y * 0.11) * 3) * rnd(); g.fillStyle = `rgba(${v * 0.62 | 0},${v * 0.5 | 0},${v * 0.38 | 0},${0.18 + rnd() * 0.22})`; g.fillRect(0, y, H, 1); }
  for (let k = 0; k < 4; k++) { const cx = rnd() * H, cy = rnd() * H; g.strokeStyle = 'rgba(70,45,25,.45)'; for (let r = 2; r < 9; r += 2.5) { g.beginPath(); g.ellipse(cx, cy, r * 2.2, r * 0.7, 0, 0, 7); g.stroke(); } }
  for (let k = 0; k < 220; k++) { g.fillStyle = `rgba(60,40,20,${rnd() * 0.25})`; g.fillRect(rnd() * H, rnd() * H, 1 + rnd() * 10, 1); }
  // chapa (cima-direita): estrias verticais, riscos e manchas de ferrugem
  g.fillStyle = '#dfe2e4'; g.fillRect(H, 0, H, H);
  for (let x = 0; x < H; x++) { g.fillStyle = `rgba(${x % 16 < 8 ? '255,255,255' : '40,45,50'},${0.08 + (x % 16 < 8 ? 0.06 : 0.12)})`; g.fillRect(H + x, 0, 1, H); }
  for (let k = 0; k < 28; k++) { const cx = H + rnd() * H, cy = rnd() * H, r = 3 + rnd() * 14, gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, 'rgba(140,70,30,.65)'); gr.addColorStop(1, 'rgba(140,70,30,0)'); g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2); }
  for (let k = 0; k < 60; k++) { g.fillStyle = `rgba(30,30,30,${rnd() * 0.3})`; g.fillRect(H + rnd() * H, rnd() * H, 1, 2 + rnd() * 12); }
  // saco (baixo-esquerda): trama cruzada
  g.fillStyle = '#e8e0c8'; g.fillRect(0, H, H, H);
  for (let y = 0; y < H; y += 3) for (let x = 0; x < H; x += 3) { g.fillStyle = `rgba(90,75,45,${((x + y) / 3) % 2 ? 0.22 : 0.08 + rnd() * 0.08})`; g.fillRect(x, H + y, 2, 2); }
  for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(70,55,35,${rnd() * 0.25})`; g.fillRect(rnd() * H, H + rnd() * H, 6 + rnd() * 20, 1); }
  // pedra / tijolo / reboco (baixo-direita): manchas
  g.fillStyle = '#dcdad6'; g.fillRect(H, H, H, H);
  for (let k = 0; k < 900; k++) { const v = rnd() > 0.5 ? 255 : 40; g.fillStyle = `rgba(${v},${v},${v},${rnd() * 0.16})`; const s = 1 + rnd() * 4; g.fillRect(H + rnd() * H, H + rnd() * H, s, s); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; t.flipY = true; t.needsUpdate = true;
  return t;
}
