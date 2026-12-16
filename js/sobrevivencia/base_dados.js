// sobrevivencia-v1 · Etapa B — CONSTRUÇÃO DA BASE (só dados e contas; roda no Node: test/sobrevivencia/node/sv3_base.mjs).
// Grade do mundo de 2 m (eixos x/z do mundo), andares de 2,8 m. Peças de GRADE: piso/telhado (célula), paredes/porta/janela
// (aresta da célula), escada (2 células). Peças LIVRES: estacas, barricadas, sacos de areia, fogueira, fogão a lenha, gerador,
// luminária, bancada, caixote (passo de 0,25 m e giro de 45°).
export const CEL = 2, ALT = 2.8, ESP = 0.16, PISO_E = 0.12;
export const LIMITE = [150, 300, 400]; // peças por save, por qualidade (Leve/Médio/Alto)

// cores
const MAD = 0x9a6b3c, MAD2 = 0x7d5530, MAD3 = 0xb08050, MADV = 0x6b5a45, TIJ = 0xa6533a, TIJ2 = 0x8e4630, MET = 0x7f8890, MET2 = 0x5d656d, MET3 = 0x8a7f6a, AREIA = 0xb9a578, AREIA2 = 0xa08f62,
  PEDRA = 0x6f6a64, FERRO = 0x3a3d42, VERM = 0xb0281c, AMAR = 0xd8b030, CINZA = 0x8a8a86, LAMPADA = 0xfff2b0, FERRUGEM = 0x8a4a26, CARVAO = 0x2a2420, ARGAMASSA = 0x8d8578, PRETO = 0x1e1f21;
// sobrevivencia-c: partes = [x, y, z, sx, sy, sz, cor, rx?, rz?, op?] (coords locais; frente = +z). op = { f: forma ('c' cilindro em pé,
// 'k' cone em pé (ponta para cima), 's' esfera, 'r' pedra), ry: giro em y, t: textura ('w' madeira, 'm' metal, 's' saco, 'p' pedra/tijolo) }.
// Tudo continua numa malha só (base.js); a textura é um atlas procedural 2×2 (base_geo.js).
const rr = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }; // pseudo-aleatório fixo (mesma peça = mesmo desenho)
const W = { t: 'w' }, M = { t: 'm' }, S = { t: 's' }, Pd = { t: 'p' };
const prego = (x, y, z) => [x, y, z, 0.022, 0.022, 0.018, PRETO, 0, 0, M];
// tábuas horizontais com fresta entre elas, de x0 a x1 e de y0 a y1 (cada uma um pouco torta/curta: improviso)
function tabuado(x0, x1, y0, y1, z, e, seed, alt = 0.36, fresta = 0.035, cores = [MAD, MAD2, MAD3, MADV]) {
  const out = [], n = Math.max(1, Math.round((y1 - y0) / alt)), h = (y1 - y0) / n;
  for (let k = 0; k < n; k++) { const r = rr(seed + k), c = cores[Math.floor(rr(seed * 3 + k) * cores.length)], enc = 0.06 * r;
    out.push([(x0 + x1) / 2 + (r - 0.5) * 0.06, y0 + h * (k + 0.5), z + (r - 0.5) * 0.008, x1 - x0 - enc, h - fresta, e, c, 0, (rr(seed + k * 7) - 0.5) * 0.025, W]); }
  return out;
}
// parede de tábuas: caibros atrás, tábuas com fresta na frente, sarrafo em diagonal pregado por cima e pregos
function parede(seed) {
  const L = CEL + ESP, h = L / 2, out = [];
  for (const x of [-h + 0.06, 0, h - 0.06]) out.push([x, ALT / 2, -0.04, 0.09, ALT, 0.07, MAD2, 0, 0, W]);
  out.push(...tabuado(-h, h, 0, ALT, 0.025, 0.05, seed, 0.4));
  const ang = Math.atan2(ALT - 0.5, L - 0.3); out.push([0, ALT / 2, 0.065, Math.hypot(ALT - 0.5, L - 0.3) + 0.1, 0.13, 0.035, MAD3, 0, ang, W]);
  for (let k = 0; k < 7; k++) for (const x of [-h + 0.06, h - 0.06]) out.push(prego(x, ALT / 7 * (k + 0.5), 0.056));
  return out;
}
function paredeVao(a0, a1, y0, y1, seed) {
  const L = CEL + ESP, h = -L / 2, out = [];
  out.push([h + 0.06, ALT / 2, -0.04, 0.09, ALT, 0.07, MAD2, 0, 0, W], [-h - 0.06, ALT / 2, -0.04, 0.09, ALT, 0.07, MAD2, 0, 0, W]);
  out.push(...tabuado(h, a0, 0, ALT, 0.025, 0.05, seed, 0.4), ...tabuado(a1, -h, 0, ALT, 0.025, 0.05, seed + 20, 0.4), ...tabuado(a0, a1, y1, ALT, 0.025, 0.05, seed + 40, 0.3));
  if (y0 > 0.05) out.push(...tabuado(a0, a1, 0, y0, 0.025, 0.05, seed + 60, 0.33));
  // batente
  out.push([a0 - 0.04, (y0 + y1) / 2, 0.02, 0.08, y1 - y0, ESP + 0.04, MAD3, 0, 0, W], [a1 + 0.04, (y0 + y1) / 2, 0.02, 0.08, y1 - y0, ESP + 0.04, MAD3, 0, 0, W], [(a0 + a1) / 2, y1 + 0.04, 0.02, a1 - a0 + 0.16, 0.08, ESP + 0.04, MAD3, 0, 0, W]);
  if (y0 > 0.05) out.push([(a0 + a1) / 2, y0 - 0.03, 0.03, a1 - a0 + 0.16, 0.06, ESP + 0.08, MAD3, 0, 0, W]);
  for (const x of [a0 - 0.04, a1 + 0.04]) for (const y of [y0 + 0.2, (y0 + y1) / 2, y1 - 0.2]) out.push(prego(x, y, 0.1));
  return out;
}
// chapas onduladas (telha/zinco de sucata): base fina + ondas em relevo; cada chapa de uma cor e altura um pouco diferente
function chapas(x0, x1, z0, z1, y, seed, vertical = false) {
  const out = [], n = 3, w = (x1 - x0) / n;
  for (let k = 0; k < n; k++) { const c = [MET, MET2, MET3, FERRUGEM][Math.floor(rr(seed + k) * 4)], dy = k * 0.012, cx = x0 + w * (k + 0.5);
    out.push([cx, y + dy, (z0 + z1) / 2, w + 0.08, 0.012, z1 - z0 + (rr(seed + k * 3) - 0.5) * 0.1, c, 0, 0, M]);
    for (let o = 0; o < 4; o++) out.push([cx - w / 2 + w / 4 * (o + 0.5), y + dy + 0.018, (z0 + z1) / 2, 0.05, 0.028, z1 - z0, c, 0, 0, M]);
    if (rr(seed + k * 5) > 0.45) out.push([cx + (rr(seed + k) - 0.5) * w * 0.5, y + dy + 0.008, (z0 + z1) / 2 + (rr(seed + k * 9) - 0.5) * 0.8, w * 0.45, 0.01, 0.35, FERRUGEM, 0, 0, M]); }
  return out;
}
function paredeMetal(seed) {
  const L = CEL + ESP, h = L / 2, out = [];
  for (const x of [-h + 0.06, h - 0.06]) out.push([x, ALT / 2, -0.05, 0.08, ALT, 0.07, FERRO, 0, 0, M]);
  out.push([0, 0.5, -0.05, L, 0.08, 0.06, FERRO, 0, 0, M], [0, ALT - 0.4, -0.05, L, 0.08, 0.06, FERRO, 0, 0, M]);
  const n = 3, w = L / n;
  for (let k = 0; k < n; k++) { const c = [MET, MET2, MET3, FERRUGEM][Math.floor(rr(seed + k) * 4)], cx = -h + w * (k + 0.5), hh = ALT - rr(seed + k * 2) * 0.25;
    out.push([cx, hh / 2, 0.01 + k * 0.006, w + 0.07, hh, 0.012, c, 0, (rr(seed + k * 4) - 0.5) * 0.03, M]);
    for (let o = 0; o < 4; o++) out.push([cx - w / 2 + w / 4 * (o + 0.5), hh / 2, 0.025 + k * 0.006, 0.05, hh, 0.022, c, 0, 0, M]);
    for (const y of [0.5, ALT - 0.4]) out.push(prego(cx, y, 0.04)); }
  return out;
}
function paredeTijolo() {
  const L = CEL + ESP, h = L / 2, out = [[0, ALT / 2, 0, L - 0.02, ALT, ESP - 0.03, ARGAMASSA, 0, 0, Pd]], rows = 9, bh = ALT / rows, bl = 0.72;
  for (let r = 0; r < rows; r++) { const off = r % 2 ? bl / 2 : 0; for (let k = -1; k < 4; k++) { const x0 = Math.max(-h, -h + off + k * bl + 0.014), x1 = Math.min(h, -h + off + (k + 1) * bl - 0.014); if (x1 - x0 < 0.05) continue;
    out.push([(x0 + x1) / 2, bh * (r + 0.5), 0, x1 - x0, bh - 0.025, ESP, rr(r * 9 + k) > 0.5 ? TIJ : TIJ2, 0, 0, Pd]); } }
  return out;
}
const piso = (cores, seed) => { const L = CEL, out = []; for (let k = 0; k < 8; k++) { const r = rr(seed + k);
  out.push([-L / 2 + L / 8 * (k + 0.5), -PISO_E / 2 + (r - 0.5) * 0.008, 0, L / 8 - 0.022, PISO_E, L - r * 0.06, cores[Math.floor(rr(seed * 2 + k) * cores.length)], 0, 0, W]); }
  for (const z of [-L / 2 + 0.15, L / 2 - 0.15]) for (let k = 0; k < 8; k++) out.push(prego(-L / 2 + L / 8 * (k + 0.5), 0.004, z));
  return out; };
const telhado = (seed) => [[-CEL / 2 + 0.05, -0.05, 0, 0.08, 0.1, CEL, MAD2, 0, 0, W], [CEL / 2 - 0.05, -0.05, 0, 0.08, 0.1, CEL, MAD2, 0, 0, W], [0, -0.05, 0, 0.08, 0.1, CEL, MAD2, 0, 0, W], ...chapas(-CEL / 2, CEL / 2, -CEL / 2, CEL / 2, -0.012, seed)];
// escada: degraus (só a vista; a colisão usa os blocos de ESCADA_COL) e duas longarinas
const ESCADA_COL = Array.from({ length: 10 }, (_, k) => ({ x: 0, y: ALT / 10 * (k + 1) / 2, z: -CEL + 0.2 + 0.4 * k, sx: CEL - 0.2, sy: ALT / 10 * (k + 1), sz: 0.4 }));
const escada = () => { const out = [], ang = Math.atan2(ALT, 4), Lg = Math.hypot(ALT, 4);
  for (const x of [-(CEL - 0.2) / 2 + 0.04, (CEL - 0.2) / 2 - 0.04]) out.push([x, ALT / 2 - 0.1, 0, 0.07, 0.3, Lg, MAD2, -ang, 0, W]);
  for (let k = 0; k < 10; k++) { const y = ALT / 10 * (k + 1), z = -CEL + 0.2 + 0.4 * k;
    out.push([0, y - 0.03, z, CEL - 0.24, 0.06, 0.38, k % 2 ? MAD : MAD3, 0, 0, W], [0, y - 0.15, z - 0.17, CEL - 0.3, 0.2, 0.03, MAD2, 0, 0, W]);
    for (const x of [-(CEL - 0.2) / 2 + 0.06, (CEL - 0.2) / 2 - 0.06]) out.push(prego(x, y + 0.002, z)); }
  out.push([0, 0.06, -1.6, CEL - 0.2, 0.12, 0.6, MAD2, 0, 0, W]); // pé da escada
  return out; };
// estaca: tronco roliço inclinado + ponta afiada (cone)
function estaca(x, z, len, d, rx, cor, seed) {
  const dy = Math.cos(rx), dz = Math.sin(rx), cy = 0.12 + dy * len / 2, cz = z + dz * len / 2, tip = 0.22;
  return [[x, cy, cz, d, len, d, cor, rx, (rr(seed) - 0.5) * 0.12, { f: 'c', t: 'w' }], [x, cy + dy * (len / 2 + tip / 2), cz + dz * (len / 2 + tip / 2), d, tip, d, MAD3, rx, (rr(seed) - 0.5) * 0.12, { f: 'k', t: 'w' }]];
}
const saco = (x, y, z, ry, c) => [x, y, z, 0.54, 0.24, 0.42, c, 0, 0, { f: 's', ry, t: 's' }];

export const CATS_BASE = { defesa: 'Defesa', estrutura: 'Estrutura', fogo: 'Fogo e energia', moveis: 'Móveis' };
export const PECAS = {
  // ---------------------------------------------------------------- defesa (livres)
  estacas:   { nome: 'Estacas', cat: 'defesa', hp: 120, mat: 'madeira', custo: [['tabua', 3], ['pregos', 4]], martelo: false, tam: [1.6, 0.9, 0.7], desc: 'Ferem e seguram os zumbis que encostam. Gastam com o uso.',
    partes: [[0, 0.1, -0.2, 0.14, 1.7, 0.14, MADV, 0, Math.PI / 2, { f: 'c', t: 'w' }], [0, 0.1, 0.22, 0.14, 1.7, 0.14, MADV, 0, Math.PI / 2, { f: 'c', t: 'w' }],
      ...[-0.66, -0.33, 0, 0.33, 0.66].flatMap((x, i) => estaca(x, -0.2, 0.72 + rr(i) * 0.12, 0.085, 0.72 + (rr(i + 9) - 0.5) * 0.15, i % 2 ? MAD : MADV, i)),
      ...[-0.66, -0.33, 0, 0.33, 0.66].map((x) => [x, 0.17, -0.02, 0.05, 0.04, 0.5, FERRO, 0, 0, M])] }, // arame amarrando
  barricada: { nome: 'Barricada de tábuas', cat: 'defesa', hp: 160, mat: 'madeira', custo: [['tabua', 4], ['pregos', 8]], martelo: true, tam: [2.0, 1.3, 0.25], desc: 'Bloqueia passagem e janela. Zumbis quebram aos poucos.',
    partes: [[-0.9, 0.65, -0.06, 0.12, 1.3, 0.12, MAD2, 0, 0, W], [0.9, 0.65, -0.06, 0.12, 1.3, 0.12, MAD2, 0, 0, W], ...tabuado(-1, 1, 0.05, 1.25, 0.02, 0.045, 77, 0.3, 0.07),
      [0, 0.65, 0.07, 2.15, 0.16, 0.045, MAD3, 0, 0.52, W], [0, 0.65, 0.1, 2.15, 0.16, 0.045, MADV, 0, -0.55, W],
      ...[-0.9, 0.9].flatMap(x => [0.25, 0.55, 0.85, 1.15].map(y => prego(x, y, 0.05))), prego(0, 0.65, 0.13), prego(-0.55, 0.36, 0.1), prego(0.55, 0.95, 0.1)] },
  sacos:     { nome: 'Sacos de areia', cat: 'defesa', hp: 420, mat: 'areia', custo: [['saco_areia', 3]], martelo: false, tam: [1.6, 0.8, 0.5], desc: 'Muro baixo e muito resistente. Bala não atravessa.',
    partes: [saco(-0.52, 0.12, 0, 0.06, AREIA), saco(0, 0.12, 0.01, -0.04, AREIA2), saco(0.52, 0.12, -0.01, 0.08, AREIA), saco(-0.26, 0.35, 0, -0.07, AREIA2), saco(0.26, 0.35, 0.01, 0.05, AREIA), saco(0, 0.58, 0, 0.1, AREIA2),
      ...[-0.52, 0, 0.52].map(x => [x + 0.26, 0.12, 0.2, 0.07, 0.07, 0.06, AREIA2, 0, 0, S])] }, // boca amarrada
  // ---------------------------------------------------------------- estrutura (grade)
  piso:          { nome: 'Piso de madeira', cat: 'estrutura', grade: 'piso', hp: 220, mat: 'madeira', custo: [['tabua', 5], ['pregos', 8]], martelo: true, desc: 'Chão de 2×2 m. No alto vira o piso do andar de cima.', partes: piso([MAD, MAD3, MADV], 5) },
  telhado:       { nome: 'Telhado de chapa', cat: 'estrutura', grade: 'piso', hp: 260, mat: 'metal', custo: [['tabua', 3], ['chapa_metal', 1]], martelo: true, desc: 'Cobre 2×2 m em cima das paredes.', partes: telhado(13) },
  parede_madeira: { nome: 'Parede de madeira', cat: 'estrutura', grade: 'parede', hp: 220, mat: 'madeira', custo: [['tabua', 6], ['pregos', 12]], martelo: true, desc: 'Parede de 2 m na grade.', partes: parede(31) },
  parede_tijolo: { nome: 'Parede de tijolo', cat: 'estrutura', grade: 'parede', hp: 520, mat: 'alvenaria', custo: [['tijolo', 16]], martelo: true, desc: 'Muito mais forte que madeira.', partes: paredeTijolo() },
  parede_metal:  { nome: 'Parede de chapa', cat: 'estrutura', grade: 'parede', hp: 360, mat: 'metal', custo: [['chapa_metal', 3], ['sucata', 2]], martelo: true, desc: 'Chapas de metal pregadas.', partes: paredeMetal(41) },
  porta:         { nome: 'Batente com porta', cat: 'estrutura', grade: 'parede', hp: 200, mat: 'madeira', custo: [['tabua', 7], ['pregos', 10], ['sucata', 1]], martelo: true, desc: 'Abre e fecha com USAR. Pode ficar na porta de uma casa.', vao: [-0.5, 0.5, 0, 2.15],
    partes: paredeVao(-0.5, 0.5, 0, 2.15, 51) },
  janela:        { nome: 'Parede com janela', cat: 'estrutura', grade: 'parede', hp: 180, mat: 'madeira', custo: [['tabua', 5], ['pregos', 8]], martelo: true, desc: 'Janela para ver e atirar.', vao: [-0.55, 0.55, 1.0, 1.9],
    partes: paredeVao(-0.55, 0.55, 1.0, 1.9, 61).concat([[-0.18, 1.45, 0, 0.04, 0.9, 0.04, FERRO, 0, 0, M], [0.18, 1.45, 0, 0.04, 0.9, 0.04, FERRO, 0, 0, M], [0, 1.2, 0.01, 1.1, 0.05, 0.03, MADV, 0, 0.18, W]]) },
  escada:        { nome: 'Escada', cat: 'estrutura', grade: 'escada', hp: 240, mat: 'madeira', custo: [['tabua', 8], ['pregos', 12]], martelo: true, desc: 'Sobe um andar (ocupa 2×4 m).', partes: escada(), col: ESCADA_COL },
  // ---------------------------------------------------------------- fogo e energia (livres)
  fogueira:    { nome: 'Fogueira', cat: 'fogo', hp: 60, mat: 'pedra', custo: [['tabua', 2]], martelo: false, tam: [0.9, 0.35, 0.9], desc: 'Cozinha comida (USAR). Ilumina um pouco.', cozinha: true, fogo: [0, 0.32, 0],
    partes: [[0, 0.015, 0, 0.62, 0.03, 0.62, CARVAO, 0, 0, { f: 'c', t: 'p' }],
      ...Array.from({ length: 9 }, (_, k) => { const a = k / 9 * Math.PI * 2, s = 0.15 + rr(k) * 0.06; return [Math.cos(a) * 0.37, s * 0.4, Math.sin(a) * 0.37, s, s * 0.8, s * 1.1, k % 3 ? PEDRA : CINZA, rr(k + 3), rr(k + 5), { f: 'r', ry: a, t: 'p' }]; }),
      ...Array.from({ length: 5 }, (_, k) => { const a = k / 5 * Math.PI * 2 + 0.3, r = 0.12; return [Math.cos(a) * r, 0.17, Math.sin(a) * r, 0.065, 0.46, 0.065, k % 2 ? MADV : MAD2, Math.sin(a) * 0.55, -Math.cos(a) * 0.55, { f: 'c', t: 'w' }]; }),
      [0, 0.06, 0, 0.3, 0.05, 0.3, 0xd2551e, 0, 0, { f: 'r', t: 'p' }]] }, // brasa
  fogao_lenha: { nome: 'Fogão a lenha', cat: 'fogo', hp: 300, mat: 'alvenaria', custo: [['tijolo', 8], ['chapa_metal', 1]], martelo: true, tam: [1.1, 0.85, 0.65], desc: 'Cozinha comida (USAR).', cozinha: true, fogo: [0, 0.86, 0.05],
    partes: [[0, 0.38, 0, 1.1, 0.76, 0.65, TIJ, 0, 0, Pd], ...Array.from({ length: 5 }, (_, r) => [0, 0.08 + r * 0.15, 0.326, 1.08, 0.02, 0.01, ARGAMASSA, 0, 0, Pd]),
      [0, 0.8, 0, 1.12, 0.06, 0.67, FERRO, 0, 0, M], [0.4, 1.45, -0.22, 0.13, 1.3, 0.13, FERRO, 0, 0, { f: 'c', t: 'm' }], [0.4, 2.1, -0.22, 0.2, 0.04, 0.2, FERRO, 0, 0, { f: 'c', t: 'm' }],
      [-0.12, 0.3, 0.335, 0.42, 0.26, 0.03, FERRO, 0, 0, M], [0.05, 0.3, 0.36, 0.08, 0.03, 0.03, CINZA, 0, 0, M], [-0.12, 0.3, 0.35, 0.3, 0.16, 0.01, 0xd2551e, 0, 0, M],
      [-0.15, 0.87, 0.05, 0.3, 0.08, 0.3, MET2, 0, 0, { f: 'c', t: 'm' }], [-0.38, 0.88, 0.05, 0.2, 0.025, 0.04, PRETO, 0, 0, M]] }, // panela no fogo
  gerador:     { nome: 'Gerador a combustível', cat: 'fogo', hp: 200, mat: 'metal', custo: [['sucata', 8], ['chapa_metal', 2], ['corda', 1]], martelo: true, tam: [1.0, 0.75, 0.65], desc: 'Com combustível, liga as luzes da base (USAR abastece/liga).', gerador: true,
    partes: [
      ...[-0.27, 0.27].flatMap(z => [[0, 0.04, z, 0.05, 0.96, 0.05, FERRO, 0, Math.PI / 2, { f: 'c', t: 'm' }], [0, 0.7, z, 0.05, 0.96, 0.05, FERRO, 0, Math.PI / 2, { f: 'c', t: 'm' }]]),
      ...[-0.46, 0.46].flatMap(x => [[x, 0.37, -0.27, 0.05, 0.66, 0.05, FERRO, 0, 0, { f: 'c', t: 'm' }], [x, 0.37, 0.27, 0.05, 0.66, 0.05, FERRO, 0, 0, { f: 'c', t: 'm' }]]),
      [0.05, 0.25, 0, 0.42, 0.34, 0.4, MET2, 0, 0, M], // bloco do motor
      ...Array.from({ length: 5 }, (_, k) => [0.05, 0.44 + k * 0.035, 0, 0.3, 0.012, 0.3, MET, 0, 0, M]), // aletas do cabeçote
      [-0.3, 0.27, 0, 0.26, 0.3, 0.36, VERM, 0, 0, M], [-0.3, 0.27, 0.185, 0.2, 0.2, 0.01, 0xd8d0c0, 0, 0, M], // alternador + placa
      [0.05, 0.6, 0, 0.3, 0.62, 0.3, VERM, 0, Math.PI / 2, { f: 'c', t: 'm' }], [0.05, 0.75, 0.0, 0.1, 0.05, 0.1, PRETO, 0, 0, { f: 'c', t: 'm' }], // tanque + tampa
      [0.34, 0.24, 0.16, 0.12, 0.26, 0.12, FERRO, Math.PI / 2, 0, { f: 'c', t: 'm' }], [0.34, 0.24, 0.31, 0.05, 0.08, 0.05, PRETO, Math.PI / 2, 0, { f: 'c', t: 'm' }], // escapamento
      [0.3, 0.32, -0.2, 0.12, 0.04, 0.05, PRETO, 0, 0, M], [0.3, 0.32, -0.23, 0.012, 0.012, 0.08, PRETO, 0, 0, M], // puxador da corda
      [-0.3, 0.5, 0.19, 0.22, 0.14, 0.02, AMAR, 0, 0, M], [-0.36, 0.5, 0.205, 0.05, 0.02, 0.05, PRETO, Math.PI / 2, 0, { f: 'c', t: 'm' }], [-0.24, 0.5, 0.205, 0.05, 0.02, 0.05, PRETO, Math.PI / 2, 0, { f: 'c', t: 'm' }]] },
  luminaria:   { nome: 'Luminária', cat: 'fogo', hp: 80, mat: 'metal', custo: [['sucata', 2], ['corda', 1]], martelo: true, tam: [0.3, 2.5, 0.3], desc: 'Acende quando a base tem energia (gerador ligado até 30 m).', lampada: [0, 2.28, 0.42],
    partes: [[0, 0.05, 0, 0.4, 0.1, 0.4, PEDRA, 0, 0, Pd], [0, 1.2, 0, 0.07, 2.4, 0.07, FERRO, 0, 0, { f: 'c', t: 'm' }], [0, 2.4, 0.21, 0.04, 0.5, 0.04, FERRO, Math.PI / 2, 0, { f: 'c', t: 'm' }],
      [0, 2.33, 0.42, 0.34, 0.16, 0.34, MET2, Math.PI, 0, { f: 'k', t: 'm' }], [0.03, 1.6, 0.05, 0.015, 1.6, 0.015, PRETO, 0.05, 0, M]] }, // cúpula + fio
  // ---------------------------------------------------------------- móveis (livres)
  bancada: { nome: 'Bancada de trabalho', cat: 'moveis', hp: 180, mat: 'madeira', custo: [['tabua', 6], ['pregos', 10]], martelo: true, tam: [1.6, 0.95, 0.7], desc: 'USAR abre o menu de construção.', bancada: true,
    partes: [...[0, 1, 2, 3].map(k => [0, 0.9, -0.26 + k * 0.175, 1.6 - rr(k) * 0.05, 0.07, 0.16, [MAD3, MAD, MADV, MAD3][k], 0, 0, W]),
      ...[[-0.72, -0.28], [0.72, -0.28], [-0.72, 0.28], [0.72, 0.28]].map(([x, z]) => [x, 0.43, z, 0.08, 0.86, 0.08, MAD2, 0, 0, W]),
      [0, 0.25, 0, 1.5, 0.04, 0.6, MAD, 0, 0, W], [0, 0.55, -0.29, 1.4, 0.08, 0.03, MAD2, 0, 0.32, W],
      [0.6, 0.99, 0.22, 0.18, 0.1, 0.14, FERRO, 0, 0, M], [0.6, 1.0, 0.31, 0.02, 0.02, 0.14, FERRO, 0, Math.PI / 2, { f: 'c', t: 'm' }], // morsa
      [-0.3, 0.955, 0.05, 0.03, 0.34, 0.03, MAD3, 0, Math.PI / 2 - 0.3, { f: 'c', t: 'w' }], [-0.45, 0.965, 0.1, 0.12, 0.05, 0.05, FERRO, 0, -0.3, M], // martelo
      [0.1, 0.99, -0.15, 0.1, 0.12, 0.1, MET, 0, 0, { f: 'c', t: 'm' }], [0.25, 0.97, -0.2, 0.08, 0.08, 0.08, FERRUGEM, 0, 0, { f: 'c', t: 'm' }]] }, // latas de pregos
  caixote: { nome: 'Caixote (guardar)', cat: 'moveis', hp: 150, mat: 'madeira', custo: [['tabua', 6], ['pregos', 6]], martelo: true, tam: [1.0, 0.72, 0.7], desc: 'Guarda 10×4 células de itens.', guarda: [10, 4],
    partes: [[0, 0.34, 0, 0.94, 0.66, 0.64, MAD2, 0, 0, W], ...tabuado(-0.5, 0.5, 0.02, 0.68, 0.335, 0.03, 91, 0.17, 0.03), ...tabuado(-0.5, 0.5, 0.02, 0.68, -0.335, 0.03, 93, 0.17, 0.03),
      [0, 0.7, 0, 1.04, 0.05, 0.72, MAD3, 0, 0, W], ...[[-0.49, -0.33], [0.49, -0.33], [-0.49, 0.33], [0.49, 0.33]].map(([x, z]) => [x, 0.35, z, 0.07, 0.7, 0.07, MADV, 0, 0, W]),
      [0, 0.35, 0.355, 1.0, 0.09, 0.03, MAD3, 0, 0.58, W], prego(-0.45, 0.6, 0.37), prego(0.45, 0.1, 0.37), prego(0, 0.35, 0.375)] },
};
export const IDS_PECAS = Object.keys(PECAS);

// caixa local (min/max) de uma peça (para colisor, prévia e mira)
const _cx = {};
export function caixaLocal(t) {
  if (_cx[t]) return _cx[t];
  const P = PECAS[t]; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  if (P.tam && !P.grade) { const [w, h, d] = P.tam; return (_cx[t] = { x0: -w / 2, x1: w / 2, y0: 0, y1: h, z0: -d / 2, z1: d / 2 }); } // peça livre: caixa fixa (o desenho pode ter mais detalhe)
  for (const [x, y, z, sx, sy, sz, , rx = 0, rz = 0] of P.partes) { const ex = sx / 2 + (rz ? sy / 2 * Math.abs(Math.sin(rz)) : 0), ey = sy / 2, ez = sz / 2 + (rx ? sy / 2 * Math.abs(Math.sin(rx)) : 0);
    x0 = Math.min(x0, x - ex); x1 = Math.max(x1, x + ex); y0 = Math.min(y0, y - ey); y1 = Math.max(y1, y + ey); z0 = Math.min(z0, z - ez); z1 = Math.max(z1, z + ez); }
  return (_cx[t] = { x0, x1, y0, y1, z0, z1 });
}
// caixas de colisão locais [{x,y,z,sx,sy,sz}]: grade = poucas caixas; livres = a caixa da peça (fogueira baixa)
export function colisoresLocais(t, aberta = false) {
  const P = PECAS[t];
  if (P.grade === 'parede' && P.vao) { // parede com vão: as partes grandes (sem moldura), sem fechar o vão
    const L = CEL + ESP, h = -L / 2, [a0, a1, y0, y1] = P.vao, out = [];
    const box = (x0, x1, yb, yt) => { if (x1 - x0 > 0.01 && yt - yb > 0.01) out.push({ x: (x0 + x1) / 2, y: (yb + yt) / 2, z: 0, sx: x1 - x0, sy: yt - yb, sz: ESP }); };
    box(h, a0, 0, ALT); box(a1, -h, 0, ALT); box(a0, a1, y1, ALT); box(a0, a1, 0, y0);
    return out;
  }
  if (P.grade === 'parede') return [{ x: 0, y: ALT / 2, z: 0, sx: CEL + ESP, sy: ALT, sz: ESP }];
  if (P.grade === 'piso') return [{ x: 0, y: -PISO_E / 2, z: 0, sx: CEL, sy: PISO_E, sz: CEL }];
  if (P.grade === 'escada') return P.col.map(c => ({ ...c }));
  const c = caixaLocal(t); return [{ x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2, sx: c.x1 - c.x0, sy: c.y1 - c.y0, sz: c.z1 - c.z0 }];
}

// ---------------------------------------------------------------- grade
// slot de uma peça de grade: piso 'p:i:j:n'; parede 'w:i:j:n:o' (o = 0: aresta norte da célula (z = j·CEL), ao longo de x;
// o = 1: aresta oeste (x = i·CEL), ao longo de z); escada 'e:i:j:n' (célula de baixo) + a célula seguinte na direção d
// parkour-v1: andares em cima de uma LAJE existente (casa/prédio de telhado plano). n = base(cm)·NB + andar: as chaves da grade continuam
// 'p:i:j:n' etc., e n−1/n+1 continuam no mesmo "prédio" (mesma base). Base 0 = chão (como antes: n < NB, saves antigos valem igual).
export const NB = 1000;
export const andarDe = (n) => ((n % NB) + NB) % NB, baseDe = (n) => Math.floor(n / NB) / 100;
export const altura = (n) => baseDe(n) + andarDe(n) * ALT; // base do andar n (piso do andar n tem o topo aqui; no térreo, o piso fica em cima: 0 → 0,12)
export function poseGrade(t, i, j, n, o = 0, d = 0) {
  const P = PECAS[t];
  if (P.grade === 'piso') return { x: (i + 0.5) * CEL, y: altura(n) + (andarDe(n) === 0 ? PISO_E : 0), z: (j + 0.5) * CEL, ry: 0, slot: `p:${i}:${j}:${n}` };
  if (P.grade === 'parede') return o === 0 ? { x: (i + 0.5) * CEL, y: altura(n), z: j * CEL, ry: 0, slot: `w:${i}:${j}:${n}:0` } : { x: i * CEL, y: altura(n), z: (j + 0.5) * CEL, ry: Math.PI / 2, slot: `w:${i}:${j}:${n}:1` };
  if (P.grade === 'escada') { const [di, dj] = DIRS[d & 3], i2 = i + di, j2 = j + dj; // degraus sobem da célula (i,j) para (i2,j2)
    return { x: (i + i2 + 1) / 2 * CEL, y: altura(n), z: (j + j2 + 1) / 2 * CEL, ry: Math.atan2(-di, -dj) + Math.PI, slot: `e:${i}:${j}:${n}`, cels: [[i, j], [i2, j2]] }; }
  return null;
}
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // norte, leste, sul, oeste
// a partir do ponto mirado: célula e aresta mais perto
// bcm = base em cm (0 = chão; > 0 = laje de casa/prédio): os andares contam a partir dela
export function gradeDoPonto(t, px, py, pz, horizontal, d = 0, bcm = 0) {
  const P = PECAS[t], i = Math.floor(px / CEL), j = Math.floor(pz / CEL), fx = px / CEL - i, fz = pz / CEL - j, B = bcm * NB;
  py -= bcm / 100;
  let n = Math.max(0, Math.floor((py + 0.2) / ALT));
  if (P.grade === 'piso') { if (!horizontal) n = Math.max(0, Math.floor(py / ALT)) + (t === 'telhado' ? 1 : 0); if (t === 'telhado' && n === 0) n = 1; n = Math.min(3, n); return { i, j, n: B + n }; }
  if (P.grade === 'parede') { n = Math.min(3, horizontal ? n : Math.max(0, Math.floor(py / ALT)));
    const e = [[fz, 'n'], [1 - fz, 's'], [fx, 'w'], [1 - fx, 'e']].sort((a, b) => a[0] - b[0])[0][1];
    if (e === 'n') return { i, j, n: B + n, o: 0 }; if (e === 's') return { i, j: j + 1, n: B + n, o: 0 }; if (e === 'w') return { i, j, n: B + n, o: 1 }; return { i: i + 1, j, n: B + n, o: 1 }; }
  if (P.grade === 'escada') return { i, j, n: B + Math.min(2, n), d };
  return null;
}
// paredes que cercam a célula (i,j) no andar n
export const arestas = (i, j, n) => [`w:${i}:${j}:${n}:0`, `w:${i}:${j + 1}:${n}:0`, `w:${i}:${j}:${n}:1`, `w:${i + 1}:${j}:${n}:1`];

// ---------------------------------------------------------------- regras (sem física): apoio e "não prender o jogador"
// pecas: Map slot → { t } (só as de grade). Devolve null se pode, ou o motivo.
export function apoio(pecas, t, g) {
  const P = PECAS[t], n = g.n; if (andarDe(n) === 0) return null; // térreo: no chão ou na laje (base.js confere a laje embaixo)
  const tem = (s) => pecas.has(s);
  if (P.grade === 'piso') { // parede embaixo numa das 4 arestas, escada que chega, ou piso vizinho no mesmo andar
    if (arestas(g.i, g.j, n - 1).some(tem)) return null;
    for (const [di, dj] of DIRS) if (tem(`p:${g.i + di}:${g.j + dj}:${n}`)) return null;
    return 'apoio';
  }
  if (P.grade === 'parede') { // piso no andar n numa das 2 células vizinhas, ou parede embaixo
    if (tem(g.o === 0 ? `w:${g.i}:${g.j}:${n - 1}:0` : `w:${g.i}:${g.j}:${n - 1}:1`)) return null;
    const c = g.o === 0 ? [[g.i, g.j], [g.i, g.j - 1]] : [[g.i, g.j], [g.i - 1, g.j]];
    if (c.some(([i, j]) => tem(`p:${i}:${j}:${n}`))) return null;
    return 'apoio';
  }
  if (P.grade === 'escada') return tem(`p:${g.i}:${g.j}:${n}`) ? null : 'apoio';
  return null;
}
// O jogador fica preso? Inunda as células a partir da do jogador (andar n), passando por arestas sem parede (porta e janela
// não contam como parede: porta abre, janela dá para pular). Se não chega a 6 células de distância, está cercado.
export function prende(pecas, novaSlot, novaT, pi, pj, n) {
  const fechada = (s) => { if (s === novaSlot) return novaT !== 'porta' && novaT !== 'janela'; const q = pecas.get(s); return !!q && q.t !== 'porta' && q.t !== 'janela'; };
  const vis = new Set([pi + ',' + pj]), fila = [[pi, pj]];
  while (fila.length) { const [i, j] = fila.shift(); if (Math.abs(i - pi) >= 6 || Math.abs(j - pj) >= 6) return false;
    const viz = [[i, j - 1, `w:${i}:${j}:${n}:0`], [i, j + 1, `w:${i}:${j + 1}:${n}:0`], [i - 1, j, `w:${i}:${j}:${n}:1`], [i + 1, j, `w:${i + 1}:${j}:${n}:1`]];
    for (const [a, b, s] of viz) { const k = a + ',' + b; if (vis.has(k) || fechada(s)) continue; vis.add(k); fila.push([a, b]); }
    if (vis.size > 200) return false; }
  return true;
}
// o que falta de material: [[id, falta]] (vazio = dá para fazer)
export function falta(t, contar, temMartelo) { const P = PECAS[t], out = []; if (P.martelo && !temMartelo) out.push(['martelo', 1]); for (const [id, q] of P.custo) { const h = contar(id); if (h < q) out.push([id, q - h]); } return out; }
