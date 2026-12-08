// Etapa 5 — KIT DE MÓVEIS E OBJETOS (interior das casas e quintais). Contrato: docs/etapa5/PLANO.md §5, §7 e docs/etapa5/KIT.md.
// - Só DADOS (Float32Array de posição, normal, UV e cor por vértice), sem three.js: roda no Node (test/etapa5/kit_node.mjs).
//   `paraGeometria(THREE, peça)` cria a BufferGeometry no jogo; `copiarPeca` escreve direto num buffer pré-alocado (fusão por casa).
// - Procedural: caixas chanfradas (quinas de 1–4 cm com lascas que mostram a madeira crua), cilindros, tornos, folhas, placas.
//   Dois níveis: 'P' (perto, completo) e 'M' (médio: sem chanfro, sem miudezas, menos segmentos).
// - Determinístico: gerarPeca(tipo, variante, nível, opções) devolve sempre a mesma peça (semente própria do kit; não usa o
//   sorteio da cidade). O integrador escolhe a variante pela semente do prédio (ex.: hash(INT_SEED, b.id*64+n) % peca.nvar).
// - UV no ATLAS DE INTERIOR (2048 lógico; Leve monta em 1024): 4 folhas WebP ≤ 200 KB (ATLAS_ARQUIVOS). A cor do vértice tinge
//   (tecidos, plásticos, melamina, tinta) e traz o desgaste (base mais suja, quina mais clara, lasca crua).
// - Origem da peça: chão = centro da pegada em y = 0, frente para +z, costas em z = −d/2; parede = costas em z = 0, base em y = 0
//   (pendurar a `alturaSugerida`); teto = topo em y = 0 (pendura para baixo); móvel = base em y = 0 (vai sobre outro móvel).
// - Colisão (PLANO §5): `colide` 'sim' (caixas estáticas em `colisores`, coords locais), 'sensor' (só tiro/golpe) ou 'nao'.
// - Modelos do Meshy (bicicleta, carrinho de mão, costela-de-adão, bananeira), só no nível P: `carregarModelos` baixa os .glb.txt (GLB em
//   base64 sem imagem, tools/pub/glb_para_artifact.py); a textura deles já está no atlas (folha int_modelos), 0 chamadas a mais.
//   No nível M, ou se o modelo não carregou, a peça sai numa versão procedural simples (150–200 triângulos).

export const KIT_VERSAO = 1;
export const KIT_SEED = 0x1a7e5101 ^ 0x6b17;            // derivada do INT_SEED do PLANO §10.3
export const ATLAS_LOGICO = 2048;
export const ATLAS_ARQUIVOS = [
  { arq: 'tex/int/int_materiais.webp', x: 0, y: 0, w: 1024, h: 1024 },
  { arq: 'tex/int/int_quadros.webp', x: 1024, y: 0, w: 1024, h: 1024 },
  { arq: 'tex/int/int_tecidos.webp', x: 0, y: 1024, w: 1024, h: 1024 },
  { arq: 'tex/int/int_modelos.webp', x: 1024, y: 1024, w: 1024, h: 1024 },
];
export const MATS = ['madeira', 'madeira_esc', 'melamina', 'tecido', 'estofado', 'metal', 'pintado', 'liso', 'tijolo', 'cimento',
  'terracota', 'folha', 'borracha', 'papelao', 'colchao', 'miudos'];
export const MIUDOS = ['tela', 'tela_tubo', 'livros', 'grade', 'fogao', 'painel', 'espelho', 'relogio', 'correio', 'teclado', 'rotulo',
  'jornal', 'lousa', 'inox_porta', 'estampa', 'bebidas'];
export const QUADROS = ['praia açoriana', 'Sagrado Coração', 'flores', 'foto de família', 'morro e mangue', 'Cristo', 'calendário',
  'time de futebol', 'diploma', 'Nossa Senhora', 'abstrato anos 70', 'farol', 'foto de casamento', 'desenho de criança', 'pôr do sol', 'cavalo'];
export const TECIDOS = ['tapete0', 'tapete1', 'tapete2', 'tapete3', 'colcha0', 'colcha1', 'colcha2', 'colcha3',
  'cortina0', 'cortina1', 'sofa0', 'sofa1', 'cartaz0', 'cartaz1', 'cartaz2', 'cartaz3'];
export const MODELOS = ['bicicleta', 'carrinho_mao', 'costela_adao', 'bananeira'];
// Cidade parte 2: móveis do Meshy (F: Médio/Alto, nível P, cabem na caixa da peça procedural), lixeira de casa (A: todos os níveis;
// Leve usa a versão _leve) e comida estragada (G: decoração, Médio/Alto). Folha int_modelos em 4 × 4 células de 256 (tools/cidade/preparar_p2.py).
export const MODELOS_P2 = ['tv', 'fogao', 'geladeira', 'cama', 'sofa', 'lixeira_casa', 'comida_pipoca', 'comida_refri', 'comida_prato'];
const CEL_MODELO = { bicicleta: 0, carrinho_mao: 1, costela_adao: 2, bananeira: 3, tv: 4, fogao: 5, geladeira: 6, cama: 7, sofa: 8, lixeira_casa: 9, comida_pipoca: 10, comida_refri: 10, comida_prato: 10 };

// regiões do atlas em pixels lógicos [x, y, w, h] (origem em cima à esquerda)
export const REG = {};
MATS.forEach((n, i) => { REG[n] = [(i % 4) * 256, (i >> 2) * 256, 256, 256]; });
MIUDOS.forEach((n, i) => { REG[n] = [768 + (i % 4) * 64, 768 + (i >> 2) * 64, 64, 64]; });
QUADROS.forEach((n, i) => { REG['quadro' + i] = [1024 + (i % 4) * 256, (i >> 2) * 256, 256, 256]; });
TECIDOS.forEach((n, i) => { REG[n] = [(i % 4) * 256, 1024 + (i >> 2) * 256, 256, 256]; });
for (const [n, c] of Object.entries(CEL_MODELO)) REG[n] = [1024 + (c % 4) * 256, 1024 + (c >> 2) * 256, 256, 256];
const PAD = 3; // px lógicos de margem dentro de cada região (mipmap não puxa o vizinho)

// ------------------------------------------------------------------ utilidades
export function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function hash(a, b) {
  let h = (a ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0; h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return h >>> 0;
}
function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return h >>> 0; }
const lin = (hex) => { const v = typeof hex === 'number' ? hex : parseInt(hex.slice(1), 16); return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255].map(c => Math.pow(c, 2.2)); };
const BRANCO = [1, 1, 1];
const mul = (c, k) => [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)];
const pick = (r, a) => a[Math.floor(r() * a.length) % a.length];
// material = região do atlas + cor (tinge) + escala (m que uma região cobre) [+ fit: a região inteira na face]
function mat(r, cor = BRANCO, e = 0.6, extra) { return { r, c: typeof cor === 'string' || typeof cor === 'number' ? lin(cor) : cor, e, ...extra }; }
const fit = (r, cor) => mat(r, cor, 1, { fit: true });

// paletas (sRGB)
const P_SOFA = ['#7d6450', '#5f6e52', '#5d6f8a', '#a39582', '#7a3a36', '#8a8478'];
const P_MEL = ['#f0ece2', '#e6dcc8', '#d9d4c6', '#cfd8d2'];
const P_PLAST = ['#f2f2ee', '#c8352e', '#2f62a8', '#e8c13a', '#3a8a4a'];
const P_LOUCA = ['#f4f2ec', '#f4f2ec', '#e8dcc4', '#cfe0e6'];
const P_MAD = ['#ffffff', '#f0e2d0', '#d8c0a8'];
const CRU = lin('#d9b98c');   // madeira crua da lasca
const ESCURO = lin('#141414');

// ------------------------------------------------------------------ construtor de malha (triângulos soltos, normal plana ou suave)
class Malha {
  constructor(P, rnd) {
    this.P = P; this.rnd = rnd; this.p = []; this.n = []; this.uv = []; this.c = []; this.cols = [];
    this.T = [1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]; this.pilha = []; this.saque = 0; this.semCol = false; this.cb = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9];
  }
  seg(n) { return this.P ? n : Math.max(6, 2 * Math.round(n / 4)); } // M: metade, sempre par (simétrico)
  // transformações (local): em(fn, x, y, z, ry, rx, rz, s)
  em(fn, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    this.pilha.push(this.T.slice()); this.mover(x, y, z);
    if (ry) this.girar(1, ry); if (rx) this.girar(0, rx); if (rz) this.girar(2, rz);
    if (s !== 1) this.escala(s, s, s);
    fn(); this.T = this.pilha.pop();
  }
  mover(x, y, z) { const T = this.T; T[9] += T[0] * x + T[1] * y + T[2] * z; T[10] += T[3] * x + T[4] * y + T[5] * z; T[11] += T[6] * x + T[7] * y + T[8] * z; }
  _mul(L) { const T = this.T, o = T.slice(); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T[i * 3 + j] = o[i * 3] * L[j] + o[i * 3 + 1] * L[3 + j] + o[i * 3 + 2] * L[6 + j]; }
  girar(eixo, a) {
    const c = Math.cos(a), s = Math.sin(a);
    this._mul(eixo === 1 ? [c, 0, s, 0, 1, 0, -s, 0, c] : eixo === 0 ? [1, 0, 0, 0, c, -s, 0, s, c] : [c, -s, 0, s, c, 0, 0, 0, 1]);
  }
  escala(x, y, z) { this._mul([x, 0, 0, 0, y, 0, 0, 0, z]); }
  base(bx, by, bz) { this._mul([bx[0], by[0], bz[0], bx[1], by[1], bz[1], bx[2], by[2], bz[2]]); } // colunas = novos eixos
  _tp(p) { const T = this.T; return [T[0] * p[0] + T[1] * p[1] + T[2] * p[2] + T[9], T[3] * p[0] + T[4] * p[1] + T[5] * p[2] + T[10], T[6] * p[0] + T[7] * p[1] + T[8] * p[2] + T[11]]; }
  _tn(n) { const T = this.T; const x = T[0] * n[0] + T[1] * n[1] + T[2] * n[2], y = T[3] * n[0] + T[4] * n[1] + T[5] * n[2], z = T[6] * n[0] + T[7] * n[1] + T[8] * n[2]; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; }
  // triângulo: pontos locais, UV prontos, cor; normais opcionais (sem = plana)
  tri(a, b, c, ua, ub, uc, cor, na, nb, nc) {
    const A = this._tp(a), B = this._tp(b), C = this._tp(c);
    let NA, NB, NC;
    if (na) { NA = this._tn(na); NB = this._tn(nb); NC = this._tn(nc); }
    else {
      const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz); if (l < 1e-12) return;
      NA = NB = NC = [nx / l, ny / l, nz / l];
    }
    const ca = Array.isArray(cor[0]) ? cor : [cor, cor, cor];
    if (!this.semCol) for (const q of [A, B, C]) for (let k = 0; k < 3; k++) { if (q[k] < this.cb[k]) this.cb[k] = q[k]; if (q[k] > this.cb[k + 3]) this.cb[k + 3] = q[k]; }
    this.p.push(...A, ...B, ...C); this.n.push(...NA, ...NB, ...NC); this.uv.push(...ua, ...ub, ...uc); this.c.push(...ca[0], ...ca[1], ...ca[2]);
  }
  // região → UV final (u_n, v_n em 0..1 dentro da região; v_n = 0 embaixo)
  static uvReg(r, un, vn) {
    const R = REG[r] || REG.melamina;
    return [(R[0] + PAD + un * (R[2] - 2 * PAD)) / ATLAS_LOGICO, 1 - (R[1] + PAD + (1 - vn) * (R[3] - 2 * PAD)) / ATLAS_LOGICO];
  }
  // projeção plana pelo eixo dominante da normal; bx = {min, ext, off} da primitiva (UV contínuo entre faces)
  static uvProj(m, p, n, bx) {
    const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
    let a, b; if (ay >= ax && ay >= az) { a = 0; b = 2; } else if (ax >= az) { a = 2; b = 1; } else { a = 0; b = 1; }
    if (m.rot) { const t = a; a = b; b = t; }
    const f = (k) => {
      const E = bx.ext[k] || 1e-6;
      if (m.fit) return (p[k] - bx.min[k]) / E;
      const s = Math.min(1, E / m.e); return bx.off[k] * (1 - s) + (p[k] - bx.min[k]) / Math.max(E, m.e);
    };
    return Malha.uvReg(m.r, f(a), f(b));
  }
  _bx(min, ext) { const r = this.rnd; return { min, ext, off: [r(), r(), r()] }; }
  // polígono convexo (pontos locais) com UV projetado; corrige o sentido pela dica (ponto "de dentro")
  poli(pts, m, bx, cor, dentro) {
    let nx = 0, ny = 0, nz = 0;
    for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[(i + 1) % pts.length]; nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]); }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-10) return; let n = [nx / l, ny / l, nz / l];
    if (dentro) { let cx = 0, cy = 0, cz = 0; for (const p of pts) { cx += p[0]; cy += p[1]; cz += p[2]; } cx /= pts.length; cy /= pts.length; cz /= pts.length;
      if ((cx - dentro[0]) * n[0] + (cy - dentro[1]) * n[1] + (cz - dentro[2]) * n[2] < 0) { pts = pts.slice().reverse(); n = [-n[0], -n[1], -n[2]]; } }
    const uv = pts.map(p => Malha.uvProj(m, p, n, bx));
    for (let i = 1; i < pts.length - 1; i++) this.tri(pts[0], pts[i], pts[i + 1], uv[0], uv[i], uv[i + 1], cor);
  }
  // ---- primitivas
  // caixa com base em y = 0 e centro em x, z; o.ch chanfro; o.lasca chance por canto; o.sem faces a pular ('b','t','f','k','l','r')
  caixa(w, h, d, m, o = {}) {
    const r = this.rnd, cor = o.cor ? lin(o.cor) : m.c, sem = o.sem || '';
    // chanfro só onde se vê (peça com as 3 medidas ≥ 4 cm); miudezas ficam com 12 triângulos
    let ch = this.P && (o.forcaCh || Math.min(w, h, d) >= 0.04) ? (o.ch ?? 0.012) : 0; ch = Math.min(ch, w * 0.3, h * 0.3, d * 0.3);
    const hw = w / 2, hd = d / 2, bx = this._bx([-hw, 0, -hd], [w, h, d]), dentro = [0, h / 2, 0];
    if (ch < 0.002) {
      const X = [-hw, hw], Y = [0, h], Z = [-hd, hd];
      const F = { l: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]].map(([i, j, k]) => [X[0], Y[j], Z[k]]), r: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]].map(([i, j, k]) => [X[1], Y[j], Z[k]]),
        b: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]].map(([i, j, k]) => [X[i], Y[0], Z[k]]), t: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [1, 1, 0]].map(([i, j, k]) => [X[i], Y[1], Z[k]]),
        k: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [1, 0, 0]].map(([i, j, k]) => [X[i], Y[j], Z[0]]), f: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]].map(([i, j, k]) => [X[i], Y[j], Z[1]]) };
      for (const k in F) if (!sem.includes(k)) this.poli(F[k], m, bx, cor, dentro);
      return;
    }
    // canto (sx,sy,sz): chanfro próprio (lasca = canto comido, cor crua)
    const C = {}; const lascado = {};
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) {
      let c = ch; const k = sx + ',' + sy + ',' + sz;
      if (o.lasca && sy > 0 && r() < o.lasca) { c = Math.min(ch * (2.5 + r() * 1.5), w * 0.3, h * 0.3, d * 0.3); lascado[k] = true; }
      const cx = sx * hw, cy = sy > 0 ? h : 0, ccz = sz * hd, dy = sy > 0 ? -c : c;
      C[k] = { x: [cx, cy + dy, ccz - sz * c], y: [cx - sx * c, cy, ccz - sz * c], z: [cx - sx * c, cy + dy, ccz] };
    }
    const g = (sx, sy, sz) => C[sx + ',' + sy + ',' + sz];
    const claro = mul(cor, 1.12), cru = o.cru ? lin(o.cru) : CRU;
    // 6 faces principais
    const main = { r: [1, 'x'], l: [-1, 'x'] };
    if (!sem.includes('r')) this.poli([g(1, -1, -1).x, g(1, 1, -1).x, g(1, 1, 1).x, g(1, -1, 1).x], m, bx, cor, dentro);
    if (!sem.includes('l')) this.poli([g(-1, -1, -1).x, g(-1, 1, -1).x, g(-1, 1, 1).x, g(-1, -1, 1).x], m, bx, cor, dentro);
    if (!sem.includes('t')) this.poli([g(-1, 1, -1).y, g(1, 1, -1).y, g(1, 1, 1).y, g(-1, 1, 1).y], m, bx, cor, dentro);
    if (!sem.includes('b')) this.poli([g(-1, -1, -1).y, g(1, -1, -1).y, g(1, -1, 1).y, g(-1, -1, 1).y], m, bx, cor, dentro);
    if (!sem.includes('f')) this.poli([g(-1, -1, 1).z, g(1, -1, 1).z, g(1, 1, 1).z, g(-1, 1, 1).z], m, bx, cor, dentro);
    if (!sem.includes('k')) this.poli([g(-1, -1, -1).z, g(1, -1, -1).z, g(1, 1, -1).z, g(-1, 1, -1).z], m, bx, cor, dentro);
    // 12 arestas chanfradas (mais claras: desgaste)
    for (const sy of [-1, 1]) for (const sz of [-1, 1]) { if (sy < 0 && sem.includes('b')) continue; // arestas ao longo de x
      this.poli([g(-1, sy, sz).y, g(1, sy, sz).y, g(1, sy, sz).z, g(-1, sy, sz).z], m, bx, claro, dentro); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) // ao longo de y
      this.poli([g(sx, -1, sz).x, g(sx, 1, sz).x, g(sx, 1, sz).z, g(sx, -1, sz).z], m, bx, claro, dentro);
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { if (sy < 0 && sem.includes('b')) continue; // ao longo de z
      this.poli([g(sx, sy, -1).x, g(sx, sy, 1).x, g(sx, sy, 1).y, g(sx, sy, -1).y], m, bx, claro, dentro); }
    // 8 cantos
    for (const k in C) { if (k.split(',')[1] === '-1' && sem.includes('b')) continue; const c = C[k]; this.poli([c.x, c.y, c.z], m, bx, lascado[k] ? cru : claro, dentro); }
  }
  // cilindro/tronco ao longo de +y (base em 0); o.topo / o.base: tampas; o.dentro: face interna (tubo aberto visto por dentro)
  cil(rb, rt, h, seg, m, o = {}) {
    seg = this.seg(seg); const cor = o.cor ? lin(o.cor) : m.c; const R = Math.max(rb, rt);
    const bx = this._bx([-R, 0, -R], [2 * R, h, 2 * R]);
    const circ = 2 * Math.PI * R, su = m.fit ? 1 : Math.min(1, circ / m.e), sv = m.fit ? 1 : Math.min(1, h / m.e);
    const slope = (rb - rt) / h, nl = Math.hypot(1, slope);
    for (let i = 0; i < seg; i++) {
      const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      const p00 = [c0 * rb, 0, s0 * rb], p10 = [c1 * rb, 0, s1 * rb], p01 = [c0 * rt, h, s0 * rt], p11 = [c1 * rt, h, s1 * rt];
      const n0 = [c0 / nl, slope / nl, s0 / nl], n1 = [c1 / nl, slope / nl, s1 / nl];
      const u0 = bx.off[0] * (1 - su) + i / seg * su, u1 = bx.off[0] * (1 - su) + (i + 1) / seg * su, v0 = bx.off[1] * (1 - sv), v1 = v0 + sv;
      const U = (u, v) => Malha.uvReg(m.r, u, v);
      if (rb > 0) this.tri(p00, p01, p10, U(u0, v0), U(u0, v1), U(u1, v0), cor, n0, n0, n1);
      if (rt > 0) this.tri(p10, p01, p11, U(u1, v0), U(u0, v1), U(u1, v1), cor, n1, n0, n1);
      if (o.dentro) { const m0 = [-n0[0], -n0[1], -n0[2]], m1 = [-n1[0], -n1[1], -n1[2]], cd = mul(cor, 0.7);
        if (rb > 0) this.tri(p00, p10, p01, U(u0, v0), U(u1, v0), U(u0, v1), cd, m0, m1, m0);
        if (rt > 0) this.tri(p10, p11, p01, U(u1, v0), U(u1, v1), U(u0, v1), cd, m1, m1, m0); }
    }
    const tampa = (y, r, up, mt) => {
      const mm = mt || m, cc = mt ? mt.c : cor;
      const cen = [0, y, 0], cu = mm.fit ? Malha.uvReg(mm.r, 0.5, 0.5) : Malha.uvProj(mm, cen, [0, 1, 0], bx);
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2;
        const A = [Math.cos(a0) * r, y, Math.sin(a0) * r], B = [Math.cos(a1) * r, y, Math.sin(a1) * r];
        const uA = mm.fit ? Malha.uvReg(mm.r, 0.5 + Math.cos(a0) / 2, 0.5 - Math.sin(a0) / 2) : Malha.uvProj(mm, A, [0, 1, 0], bx);
        const uB = mm.fit ? Malha.uvReg(mm.r, 0.5 + Math.cos(a1) / 2, 0.5 - Math.sin(a1) / 2) : Malha.uvProj(mm, B, [0, 1, 0], bx);
        if (up) this.tri(cen, B, A, cu, uB, uA, cc); else this.tri(cen, A, B, cu, uA, uB, cc);
      }
    };
    if (o.topo !== false && rt > 0) tampa(h, rt, true, o.mTopo);
    if (o.base && rb > 0) tampa(0, rb, false);
  }
  // cilindro de a até b (pontos locais)
  tubo(a, b, r, seg, m, o = {}) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d); if (L < 1e-6) return;
    const y = d.map(v => v / L); let x = Math.abs(y[1]) < 0.9 ? [y[2], 0, -y[0]] : [1, 0, 0];
    let l = Math.hypot(...x); x = x.map(v => v / l);
    const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
    this.pilha.push(this.T.slice()); this.mover(...a); this.base(x, y, z);
    this.cil(r, o.r2 ?? r, L, seg, m, { topo: o.topo ?? false, cor: o.cor });
    this.T = this.pilha.pop();
  }
  // torno: perfil [[r, y], ...] de baixo para cima girado em torno de y; normais suaves
  torno(perfil, seg, m, o = {}) {
    seg = this.seg(seg); if (!this.P && perfil.length > 6) perfil = perfil.filter((_, i) => i % 2 === 0 || i === perfil.length - 1); const cor = o.cor ? lin(o.cor) : m.c;
    let R = 0, y0 = 1e9, y1 = -1e9, L = 0; const acc = [0];
    for (let i = 0; i < perfil.length; i++) { R = Math.max(R, perfil[i][0]); y0 = Math.min(y0, perfil[i][1]); y1 = Math.max(y1, perfil[i][1]);
      if (i) { L += Math.hypot(perfil[i][0] - perfil[i - 1][0], perfil[i][1] - perfil[i - 1][1]); acc.push(L); } }
    const bx = this._bx([-R, y0, -R], [2 * R, y1 - y0, 2 * R]);
    const su = m.fit ? 1 : Math.min(1, 2 * Math.PI * R / m.e), sv = m.fit ? 1 : Math.min(1, L / m.e);
    // normal 2D por vértice do perfil (média das arestas vizinhas)
    const nP = perfil.map((p, i) => {
      const a = perfil[Math.max(0, i - 1)], b = perfil[Math.min(perfil.length - 1, i + 1)];
      let dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; return [dy / l, -dr / l];
    });
    for (let j = 0; j < perfil.length - 1; j++) {
      const [ra, ya] = perfil[j], [rb, yb] = perfil[j + 1]; if (Math.abs(ra - rb) + Math.abs(ya - yb) < 1e-6) continue;
      const va = bx.off[1] * (1 - sv) + acc[j] / (L || 1) * sv, vb = bx.off[1] * (1 - sv) + acc[j + 1] / (L || 1) * sv;
      const flat = o.facetado && Math.abs(nP[j][1]) > 0.95;
      for (let i = 0; i < seg; i++) {
        const a0 = i / seg * Math.PI * 2, a1 = (i + 1) / seg * Math.PI * 2, c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
        const A0 = [c0 * ra, ya, s0 * ra], A1 = [c1 * ra, ya, s1 * ra], B0 = [c0 * rb, yb, s0 * rb], B1 = [c1 * rb, yb, s1 * rb];
        const na0 = [c0 * nP[j][0], nP[j][1], s0 * nP[j][0]], na1 = [c1 * nP[j][0], nP[j][1], s1 * nP[j][0]];
        const nb0 = [c0 * nP[j + 1][0], nP[j + 1][1], s0 * nP[j + 1][0]], nb1 = [c1 * nP[j + 1][0], nP[j + 1][1], s1 * nP[j + 1][0]];
        const u0 = bx.off[0] * (1 - su) + i / seg * su, u1 = bx.off[0] * (1 - su) + (i + 1) / seg * su, U = (u, v) => Malha.uvReg(m.r, u, v);
        if (ra > 1e-5) this.tri(A0, B0, A1, U(u0, va), U(u0, vb), U(u1, va), cor, flat ? null : na0, nb0, na1);
        if (rb > 1e-5) this.tri(A1, B0, B1, U(u1, va), U(u0, vb), U(u1, vb), cor, flat ? null : na1, nb0, nb1);
      }
    }
  }
  // placa vertical no plano XY virada para +z (base em y = 0, centro em x); o.duplo = os dois lados; o.centro = centro em y
  placa(w, h, m, o = {}) {
    const cor = o.cor ? lin(o.cor) : m.c, y0 = o.centro ? -h / 2 : 0, bx = this._bx([-w / 2, y0, 0], [w, h, 0.001]);
    const pts = [[-w / 2, y0, 0], [w / 2, y0, 0], [w / 2, y0 + h, 0], [-w / 2, y0 + h, 0]];
    const uv = pts.map(p => Malha.uvProj(m, p, [0, 0, 1], bx));
    this.tri(pts[0], pts[1], pts[2], uv[0], uv[1], uv[2], cor); this.tri(pts[0], pts[2], pts[3], uv[0], uv[2], uv[3], cor);
    if (o.duplo) { const cd = mul(cor, 0.85); this.tri(pts[0], pts[2], pts[1], uv[0], uv[2], uv[1], cd); this.tri(pts[0], pts[3], pts[2], uv[0], uv[3], uv[2], cd); }
  }
  // tecido pregueado (cortina, roupa no varal): faixa em zigue-zague no plano XY, de y=0 a h, frente +z
  pregas(w, h, n, prof, m, o = {}) {
    const cor = o.cor ? lin(o.cor) : m.c; n = this.P ? n : 1; const bx = this._bx([-w / 2, 0, 0], [w, h, 0.01]);
    for (let i = 0; i < n; i++) {
      const xa = -w / 2 + i / n * w, xb = -w / 2 + (i + 1) / n * w, za = (i % 2) * prof, zb = ((i + 1) % 2) * prof;
      const q = [[xa, 0, za], [xb, 0, zb], [xb, h, zb], [xa, h, za]], uv = q.map(p => Malha.uvProj(m, p, [0, 0, 1], bx));
      const t = (a, b, c) => this.tri(q[a], q[b], q[c], uv[a], uv[b], uv[c], cor);
      t(0, 1, 2); t(0, 2, 3); if (o.duplo !== false) { const cd = mul(cor, 0.8); this.tri(q[0], q[2], q[1], uv[0], uv[2], uv[1], cd); this.tri(q[0], q[3], q[2], uv[0], uv[3], uv[2], cd); }
    }
  }
  // folha de planta ao longo de +x a partir da origem: largura senoidal, nervura dobrada, cai com a curva; dois lados
  folha(L, W, m, o = {}) {
    const k = this.P ? (o.seg || 3) : 2, curva = o.curva ?? 0.35, dobra = o.dobra ?? 0.25, cor = o.cor ? lin(o.cor) : m.c;
    const pts = [];
    for (let i = 0; i <= k; i++) {
      const t = i / k, w = W / 2 * Math.pow(Math.sin(Math.PI * Math.min(0.999, t * 0.92 + 0.04)), 0.8), y = -curva * t * t * L;
      pts.push([[t * L, y - w * dobra, -w], [t * L, y, 0], [t * L, y - w * dobra, w]]);
    }
    const U = (i, j) => Malha.uvReg(m.r, i / k, j / 2);
    for (let i = 0; i < k; i++) for (let j = 0; j < 2; j++) {
      const a = pts[i][j], b = pts[i + 1][j], c = pts[i + 1][j + 1], d = pts[i][j + 1];
      this.tri(a, b, c, U(i, j), U(i + 1, j), U(i + 1, j + 1), cor); this.tri(a, c, d, U(i, j), U(i + 1, j + 1), U(i, j + 1), cor);
      const cd = mul(cor, 0.75); this.tri(a, c, b, U(i, j), U(i + 1, j + 1), U(i + 1, j), cd); this.tri(a, d, c, U(i, j), U(i, j + 1), U(i + 1, j + 1), cd);
    }
  }
  // prisma: polígono convexo no plano XZ ([x, z]) extrudado de y = 0 a h
  prisma(pts2, h, m, o = {}) {
    const cor = o.cor ? lin(o.cor) : m.c; let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const [x, z] of pts2) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    const bx = this._bx([x0, 0, z0], [x1 - x0, h, z1 - z0]), dentro = [(x0 + x1) / 2, h / 2, (z0 + z1) / 2];
    this.poli(pts2.map(([x, z]) => [x, h, z]), m, bx, cor, dentro);
    if (!o.semBase) this.poli(pts2.map(([x, z]) => [x, 0, z]), m, bx, cor, dentro);
    for (let i = 0; i < pts2.length; i++) { const a = pts2[i], b = pts2[(i + 1) % pts2.length];
      this.poli([[a[0], 0, a[1]], [b[0], 0, b[1]], [b[0], h, b[1]], [a[0], h, a[1]]], m, bx, cor, dentro); }
  }
  // modelo do Meshy (UV já no atlas)
  modelo(nome, cor = BRANCO) {
    const M = MODELOS_DADOS[nome]; if (!M) return false;
    for (let i = 0; i < M.pos.length; i += 9) {
      const p = (k) => [M.pos[i + k], M.pos[i + k + 1], M.pos[i + k + 2]], n = (k) => [M.nor[i + k], M.nor[i + k + 1], M.nor[i + k + 2]];
      const u = (k) => [M.uv[(i + k) / 3 * 2], M.uv[(i + k) / 3 * 2 + 1]];
      this.tri(p(0), p(3), p(6), u(0), u(3), u(6), cor, n(0), n(3), n(6));
    }
    return true;
  }
  col(x, y, z, sx, sy, sz) { this.cols.push({ x, y, z, sx, sy, sz }); }
}

// ------------------------------------------------------------------ peças auxiliares
function pes(m, w, d, h, r, mt, inset = 0.04, quad = false) {
  if (!m.P) { m.caixa(w - 2 * inset, h, d - 2 * inset, mt); return; } // M: um rodapé no lugar dos 4 pés
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const x = sx * (w / 2 - inset), z = sz * (d / 2 - inset);
    if (quad) m.em(() => m.caixa(r * 2, h, r * 2, mt, { ch: 0 }), x, 0, z); else m.em(() => m.cil(r, r * 0.8, h, 6, mt, { topo: false }), x, 0, z);
  }
}
const metal = (c = '#b8b8b8') => mat('metal', c, 0.5);
function puxador(m, x, y, z, vert, L = 0.12, c = '#c8c8c8') {
  if (!m.P) return;
  if (vert) m.em(() => m.caixa(0.015, L, 0.02, metal(c), { ch: 0.004 }), x, y - L / 2, z + 0.01);
  else m.em(() => m.caixa(L, 0.015, 0.02, metal(c), { ch: 0.004 }), x, y, z + 0.01);
}
// frente de armário: porta = placa fina saliente + puxador (vertical)
// casa saqueada (m.saque = chance): porta aberta mostrando o vão escuro, gaveta puxada. O que abre não entra no colisor.
const VAO = () => mat('liso', '#1a1612', 0.4);
function porta(m, w, h, x, y, z, mt, lado = 1) {
  if (m.P && m.saque && m.rnd() < m.saque) {
    m.em(() => m.placa(w - 0.03, h - 0.03, VAO()), x, y + 0.015, z + 0.0008);
    const ang = 0.5 + m.rnd() * 1.0; m.semCol = true;
    m.em(() => { m.em(() => m.caixa(w - 0.006, h - 0.006, 0.018, mt, { ch: 0.004 }), lado * w / 2, 0, 0); puxador(m, lado * (w - 0.05), h * 0.55, 0.018, true, Math.min(0.14, h * 0.3)); }, x - lado * w / 2, y + 0.003, z, -lado * ang);
    m.semCol = false; return;
  }
  m.em(() => m.caixa(w - 0.006, h - 0.006, 0.018, mt, { ch: 0.004 }), x, y + 0.003, z);
  puxador(m, x + lado * (w / 2 - 0.05), y + h * 0.55, z + 0.018, true, Math.min(0.14, h * 0.3));
}
function gaveta(m, w, h, x, y, z, mt) {
  let dz = 0;
  if (m.P && m.saque && m.rnd() < m.saque) {
    dz = 0.1 + m.rnd() * 0.18; m.em(() => m.placa(w - 0.03, h - 0.03, VAO()), x, y + 0.015, z + 0.0008);
    m.semCol = true; m.em(() => m.caixa(w - 0.05, h * 0.75, dz, mt, { ch: 0, sem: 'f' }), x, y + 0.02, z + dz / 2);
  }
  m.em(() => m.caixa(w - 0.006, h - 0.006, 0.018, mt, { ch: 0.004 }), x, y + 0.003, z + dz);
  puxador(m, x, y + h / 2, z + dz + 0.018, false, Math.min(0.14, w * 0.3)); m.semCol = false;
}
// tampo com cuba rebaixada (pia/tanque): moldura em 4 caixas + bacia (4 paredes internas + fundo)
function tampoCuba(m, W, D, esp, cw, cd, cx, cz, prof, mt, mc) {
  const x0 = cx - cw / 2, x1 = cx + cw / 2, z0 = cz - cd / 2, z1 = cz + cd / 2;
  const tira = (xa, xb, za, zb) => { if (xb - xa > 0.005 && zb - za > 0.005) m.em(() => m.caixa(xb - xa, esp, zb - za, mt, { ch: 0.006 }), (xa + xb) / 2, 0, (za + zb) / 2); };
  tira(-W / 2, x0, -D / 2, D / 2); tira(x1, W / 2, -D / 2, D / 2); tira(x0, x1, -D / 2, z0); tira(x0, x1, z1, D / 2);
  const y1 = esp, y0 = esp - prof, bx = m._bx([x0, y0, z0], [cw, prof, cd]), c = mul(mc.c, 0.85);
  m.poli([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], mc, bx, mul(mc.c, 0.7), [cx, y1 + 1, cz]);
  m.poli([[x0, y0, z0], [x0, y1, z0], [x0, y1, z1], [x0, y0, z1]], mc, bx, c, [cx, y1, cz]);
  m.poli([[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]], mc, bx, c, [cx, y1, cz]);
  m.poli([[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]], mc, bx, c, [cx, y1, cz]);
  m.poli([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], mc, bx, c, [cx, y1, cz]);
}
function torneira(m, x, y, z, alc = 0.18) {
  if (!m.P) return; const mt = metal('#d0d0d0');
  m.tubo([x, y, z], [x, y + 0.22, z], 0.012, 6, mt); m.tubo([x, y + 0.22, z], [x, y + 0.22, z + alc], 0.01, 6, mt);
  m.tubo([x, y + 0.22, z + alc], [x, y + 0.16, z + alc], 0.009, 6, mt);
  m.em(() => m.cil(0.02, 0.02, 0.03, 6, mt), x + 0.06, y, z); m.em(() => m.cil(0.02, 0.02, 0.03, 6, mt), x - 0.06, y, z);
}
function vasoComPlanta(m, r, tipo, h = 0.3, nf = 0) {
  const P = m.P;
  if (tipo === 'lata') m.cil(0.12, 0.12, 0.26, 10, fit('rotulo'), { mTopo: mat('cimento', '#4a3a2a', 0.3) });
  else if (tipo === 'cimento') { m.caixa(0.32, 0.3, 0.32, mat('cimento', '#b0aaa0', 0.6), { ch: 0.01, lasca: 0.3, cru: '#8a857c' }); m.em(() => m.caixa(0.27, 0.005, 0.27, mat('cimento', '#4a3a2a', 0.3), { ch: 0 }), 0, 0.29, 0); }
  else { m.torno([[0, 0], [0.1, 0], [0.11, 0.01], [0.15, h], [0.165, h + 0.005], [0.165, h + 0.03], [0.145, h + 0.03], [0.14, h + 0.01]], 10, mat('terracota', '#ffffff', 0.5));
    m.em(() => m.cil(0.14, 0.14, 0.005, 10, mat('cimento', '#3a2c20', 0.3), { topo: true }), 0, h + 0.005, 0); }
  const topo = tipo === 'lata' ? 0.26 : tipo === 'cimento' ? 0.3 : h + 0.01;
  const n = nf || (P ? 6 + Math.floor(r() * 3) : 3), verde = pick(r, ['#ffffff', '#d8f0c8', '#c0d8a0']);
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2 + r() * 0.5, L = 0.25 + r() * 0.25, inc = 0.5 + r() * 0.6;
    m.em(() => { m.tubo([0, 0, 0], [0.04, 0.1 + L * 0.3, 0], 0.006, 4, mat('folha', '#88aa66', 0.3)); m.em(() => m.folha(L, L * 0.45, mat('folha', verde, 1), { curva: 0.5 }), 0.04, 0.1 + L * 0.3, 0, 0, 0, inc); }, 0, topo, 0, a);
  }
}

// ------------------------------------------------------------------ catálogo
// meta: comodo, apoio ('chao'|'parede'|'teto'|'movel'), colide ('sim'|'sensor'|'nao'), hp, quebra, nvar, tri: [P, M] orçamento (PLANO §7.2)
const CAT = {};
function def(tipo, meta, fn) { CAT[tipo] = { tipo, apoio: 'chao', colide: 'nao', hp: 0, quebra: 'madeira', nvar: 6, ...meta, fn }; }

// ---------- SALA
function sofaGen(m, r, o) {
  const P = m.P, n = o.lugares || (r() < 0.45 ? 2 : 3), A = 0.17 + r() * 0.04, D = 0.86 + r() * 0.06;
  const W = n === 1 ? 0.82 + r() * 0.08 : n === 2 ? 1.42 + r() * 0.2 : 1.9 + r() * 0.25;
  const k = r(); const tec = k < 0.18 ? mat('sofa0', BRANCO, 0.5) : k < 0.33 ? mat('sofa1', BRANCO, 0.5) : mat('estofado', pick(r, P_SOFA), 0.7);
  const pe = mat('madeira_esc', '#ffffff', 0.3);
  pes(m, W, D, 0.06, 0.022, pe, 0.06);
  m.em(() => m.caixa(W, 0.2, D, tec, { ch: 0.02 }), 0, 0.06, 0);
  for (const s of [-1, 1]) m.em(() => m.caixa(A, 0.58, D, tec, { ch: 0.035 }), s * (W / 2 - A / 2), 0.06, 0);
  m.em(() => m.caixa(W - 0.02, 0.62, 0.2, tec, { ch: 0.03 }), 0, 0.24, -D / 2 + 0.1);
  const wi = (W - 2 * A) / n;
  if (P) for (let i = 0; i < n; i++) {
    const x = -W / 2 + A + wi * (i + 0.5);
    m.em(() => m.caixa(wi - 0.012, 0.15, D - 0.2, tec, { ch: 0.045 }), x, 0.255, 0.1, 0, r() * 0.03 - 0.015);
    m.em(() => m.caixa(wi - 0.03, 0.44, 0.16, tec, { ch: 0.05 }), x, 0.4, -D / 2 + 0.27, 0, -0.17);
  } else m.em(() => m.caixa(W - 2 * A, 0.15, D - 0.2, tec), 0, 0.255, 0.1);
  if (P && r() < 0.6) m.em(() => m.caixa(0.36, 0.36, 0.11, mat('estofado', pick(r, P_SOFA), 0.5), { ch: 0.05 }), (r() < 0.5 ? -1 : 1) * (W / 2 - A - 0.25), 0.4, -D / 2 + 0.38, (r() - 0.5) * 0.6, -0.35, 0.4);
  return { W, D, A, tec };
}
def('sofa', { comodo: 'sala', colide: 'sim', hp: 30, quebra: 'madeira', tri: [300, 60], meshy: 'sofa' }, (m, r, o) => { const s = sofaGen(m, r, o); });
def('sofa_l', { comodo: 'sala', colide: 'sim', hp: 30, quebra: 'madeira', nvar: 4, tri: [420, 90] }, (m, r, o) => {
  const s = sofaGen(m, r, { lugares: 3 }), P = m.P, cw = 0.78, L = 0.72, x = s.W / 2 - s.A - cw / 2;
  m.em(() => m.caixa(cw + s.A, 0.2, L, s.tec, { ch: 0.02 }), x + s.A / 2, 0.06, s.D / 2 + L / 2 - 0.01);
  m.em(() => m.caixa(cw - 0.02, 0.15, L + 0.18, s.tec, { ch: P ? 0.045 : 0 }), x, 0.255, s.D / 2 + L / 2 - 0.12);
  m.em(() => m.caixa(s.A, 0.58, L, s.tec, { ch: 0.035 }), s.W / 2 - s.A / 2, 0.06, s.D / 2 + L / 2 - 0.01);
  m.col(0, 0.43, 0, s.W, 0.86, s.D); m.col(x + s.A / 2, 0.24, s.D / 2 + L / 2, cw + s.A, 0.48, L);
});
def('poltrona', { comodo: 'sala', colide: 'sim', hp: 30, tri: [240, 40] }, (m, r) => { sofaGen(m, r, { lugares: 1 }); });
def('rack', { comodo: 'sala', colide: 'sim', hp: 30, tri: [200, 30] }, (m, r) => {
  const P = m.P, W = 1.3 + r() * 0.5, H = 0.5, D = 0.42, mt = r() < 0.5 ? mat('madeira', pick(r, P_MAD), 0.9) : mat('melamina', pick(r, P_MEL), 0.9);
  pes(m, W, D, 0.08, 0.02, mat('metal', '#333333', 0.3), 0.06, true);
  m.em(() => m.caixa(W, H - 0.08, D, mt, { ch: 0.008, lasca: 0.3 }), 0, 0.08, 0);
  // nicho aberto (fundo escuro) à esquerda, 2 portas à direita
  m.em(() => m.placa(W * 0.48 - 0.04, H - 0.16, mat('liso', '#2a2622', 0.4)), -W / 4, 0.12, D / 2 + 0.001);
  const pw = W * 0.25; porta(m, pw, H - 0.12, W * 0.125 + 0.005, 0.1, D / 2, mt, -1); porta(m, pw, H - 0.12, W * 0.375 - 0.005, 0.1, D / 2, mt, 1);
  if (P) m.em(() => m.caixa(0.32, 0.06, 0.24, mat('liso', '#202020', 0.3), { ch: 0.005 }), -W / 4, 0.13, D / 2 - 0.16); // decodificador
});
def('estante', { comodo: 'sala', colide: 'sim', hp: 30, tri: [500, 30] }, (m, r) => {
  const P = m.P, W = 0.8 + r() * 0.25, H = 1.75 + r() * 0.15, D = 0.33, mt = r() < 0.6 ? mat('madeira', pick(r, P_MAD), 1) : mat('melamina', pick(r, P_MEL), 1), e = 0.02;
  if (!P) { m.caixa(W, H, D, mt); m.em(() => m.placa(W - 0.04, H - 0.06, fit('livros')), 0, 0.03, D / 2 + 0.001); return; }
  for (const s of [-1, 1]) m.em(() => m.caixa(e, H, D, mt, { ch: 0.004 }), s * (W / 2 - e / 2), 0, 0);
  m.em(() => m.caixa(W, e, D, mt, { ch: 0.004 }), 0, H - e, 0); m.em(() => m.caixa(W - 2 * e, 0.08, D, mt, { ch: 0.004 }), 0, 0, 0);
  m.em(() => m.caixa(W - 2 * e, H - 0.1, 0.008, mt, { ch: 0 }), 0, 0.08, -D / 2 + 0.004);
  const nP = 4; for (let i = 1; i < nP; i++) m.em(() => m.caixa(W - 2 * e, e, D - 0.02, mt, { ch: 0.003 }), 0, 0.08 + i * (H - 0.1) / nP, 0.01);
  for (let i = 0; i < nP; i++) {
    const y = 0.08 + i * (H - 0.1) / nP + (i ? e : 0), hh = (H - 0.1) / nP - e - 0.04;
    let x = -W / 2 + e + 0.01;
    while (x < W / 2 - 0.12) {
      const kind = r(), bw = 0.08 + r() * 0.22;
      if (x + bw > W / 2 - e) break;
      if (kind < 0.6) { const bh = hh * (0.7 + r() * 0.3); m.em(() => m.caixa(bw, bh, 0.2, fit('livros'), { ch: 0 }), x + bw / 2, y, 0.0); }
      else if (kind < 0.75) m.em(() => m.torno([[0, 0], [0.04, 0], [0.05, 0.08], [0.03, 0.16], [0.035, 0.18], [0, 0.18]], 8, mat('liso', pick(r, ['#3a6e8a', '#c8b89a', '#8a3a3a']), 0.3)), x + bw / 2, y, 0);
      else if (kind < 0.85) m.em(() => { m.caixa(0.12, 0.16, 0.015, mat('madeira_esc', '#ffffff', 0.2), { ch: 0 }); m.em(() => m.placa(0.1, 0.13, fit('quadro' + (3 + Math.floor(r() * 2) * 9))), 0, 0.015, 0.008); }, x + bw / 2, y, 0, 0, -0.15);
      x += bw + 0.01 + r() * 0.04;
    }
  }
});
def('tv_plana', { comodo: 'sala', apoio: 'movel', tri: [60, 14], quebra: 'louca', nvar: 4, meshy: 'tv' }, (m, r) => {
  const W = 0.7 + r() * 0.3, H = W * 0.58, cx = mat('liso', '#161616', 0.4);
  m.em(() => m.caixa(W, H, 0.05, cx, { ch: 0.006 }), 0, 0.09, 0);
  m.em(() => m.placa(W - 0.03, H - 0.03, fit('tela')), 0, 0.105, 0.0255);
  m.caixa(0.28, 0.015, 0.18, cx, { ch: 0.004 }); m.em(() => m.caixa(0.05, 0.09, 0.03, cx, { ch: 0 }), 0, 0.015, -0.01);
});
def('tv_tubo', { comodo: 'sala', apoio: 'movel', tri: [120, 24], quebra: 'louca', nvar: 3 }, (m, r) => {
  const c = mat('liso', pick(r, ['#2e2e2c', '#d4cfc2', '#4a4038']), 0.4), P = m.P;
  m.em(() => m.caixa(0.58, 0.46, 0.36, c, { ch: 0.03 }), 0, 0, 0.06);
  m.em(() => m.caixa(0.42, 0.34, 0.22, c, { ch: 0.02 }), 0, 0.05, -0.2);
  m.em(() => m.placa(0.44, 0.33, fit('tela_tubo')), -0.04, 0.07, 0.241);
  if (P) { for (const y of [0.3, 0.2]) m.em(() => m.cil(0.015, 0.015, 0.015, 8, mat('liso', '#111111', 0.2)), 0.23, y, 0.24, 0, Math.PI / 2);
    m.tubo([0, 0.46, -0.1], [-0.12, 0.72, -0.12], 0.003, 3, metal()); m.tubo([0, 0.46, -0.1], [0.14, 0.7, -0.08], 0.003, 3, metal()); }
});
def('mesa_centro', { comodo: 'sala', colide: 'sensor', hp: 15, tri: [130, 20] }, (m, r) => {
  const W = 0.9 + r() * 0.3, D = 0.5 + r() * 0.1, mt = mat(r() < 0.6 ? 'madeira' : 'madeira_esc', '#ffffff', 1);
  pes(m, W, D, 0.38, 0.02, mt, 0.05, true);
  m.em(() => m.caixa(W, 0.035, D, mt, { ch: 0.008, lasca: 0.4 }), 0, 0.38, 0);
  if (m.P) { m.em(() => m.caixa(W - 0.1, 0.018, D - 0.1, mt, { ch: 0.003 }), 0, 0.12, 0);
    if (r() < 0.6) m.em(() => m.caixa(0.22, 0.01, 0.3, fit('jornal'), { ch: 0 }), W * 0.2, 0.135, 0, 0.4); }
});
def('tapete', { comodo: 'sala', tri: [40, 10], quebra: 'tecido', nvar: 8 }, (m, r, o) => {
  const W = o.w || 1.5 + r() * 0.9, D = o.d || 1.0 + r() * 0.6, k = o.estampa ?? Math.floor(r() * 4);
  m.caixa(W, 0.012, D, fit('tapete' + k), { ch: 0.003, sem: 'b' });
  if (m.P) for (const s of [-1, 1]) m.em(() => { const bx = m._bx([-0.03, 0, -D / 2], [0.06, 0.01, D]), c = lin('#d8ccb0');
    m.poli([[-0.035, 0.004, -D / 2 + 0.02], [0.035, 0.004, -D / 2 + 0.02], [0.035, 0.004, D / 2 - 0.02], [-0.035, 0.004, D / 2 - 0.02]], mat('tecido', c, 0.3), bx, c, [0, -1, 0]); }, s * (W / 2 + 0.03), 0, 0);
});
def('quadro', { comodo: 'sala', apoio: 'parede', alturaSugerida: 1.3, tri: [60, 4], quebra: 'madeira', nvar: 16 }, (m, r, o) => {
  const k = o.arte ?? (o.variante ?? 0) % 16, W = o.w || 0.35 + r() * 0.35, H = W * (k === 6 ? 1.5 : 0.8 + r() * 0.45), P = m.P;
  const mold = r() < 0.4 ? metal('#c8a456') : mat(r() < 0.5 ? 'madeira_esc' : 'madeira', '#ffffff', 0.4), f = 0.03 + r() * 0.02;
  const pp = P && r() < 0.35 ? 0.035 : 0;
  if (P && k !== 6) {
    m.em(() => m.caixa(W, f, 0.025, mold, { ch: 0.005 }), 0, 0, 0.0125); m.em(() => m.caixa(W, f, 0.025, mold, { ch: 0.005 }), 0, H - f, 0.0125);
    m.em(() => m.caixa(f, H - 2 * f, 0.025, mold, { ch: 0.005 }), -W / 2 + f / 2, f, 0.0125); m.em(() => m.caixa(f, H - 2 * f, 0.025, mold, { ch: 0.005 }), W / 2 - f / 2, f, 0.0125);
    m.em(() => m.caixa(W - 2 * f, H - 2 * f, 0.01, mat('papelao', '#e8e2d4', 0.4), { ch: 0, sem: 'b' }), 0, f, 0.005);
    if (pp) m.em(() => m.placa(W - 2 * f, H - 2 * f, mat('liso', '#efe9dc', 0.4)), 0, f, 0.0152);
    m.em(() => m.placa(W - 2 * f - 2 * pp, H - 2 * f - 2 * pp, fit('quadro' + k)), 0, f + pp, 0.0155);
  } else if (k === 6) { m.em(() => m.placa(W, H, fit('quadro6')), 0, 0, 0.003); if (P) m.em(() => m.cil(0.004, 0.004, 0.01, 4, metal()), 0, H + 0.005, 0, 0, Math.PI / 2); }
  else { m.em(() => m.caixa(W, H, 0.02, mold, { ch: 0 }), 0, 0, 0.01); m.em(() => m.placa(W - 2 * f, H - 2 * f, fit('quadro' + k)), 0, f, 0.0205); }
});
def('cortina', { comodo: 'sala', apoio: 'parede', alturaSugerida: 0.6, tri: [140, 10], quebra: 'tecido', nvar: 6 }, (m, r, o) => {
  const L = (o.larg || 1.2) + 0.4, H = o.alt || 1.75, P = m.P, k = r(), tec = k < 0.3 ? mat('cortina0', BRANCO, 0.9) : k < 0.6 ? mat('cortina1', BRANCO, 0.9) : mat('tecido', pick(r, ['#e8e0cc', '#c8d4dc', '#d8c0a8', '#b0b890']), 0.9);
  if (P) { m.tubo([-L / 2, H + 0.04, 0.09], [L / 2, H + 0.04, 0.09], 0.012, 6, mat('madeira_esc', '#ffffff', 0.3));
    for (const s of [-1, 1]) m.tubo([s * (L / 2 - 0.05), H + 0.04, 0], [s * (L / 2 - 0.05), H + 0.04, 0.09], 0.008, 4, metal('#555555')); }
  const a0 = 0.25 + r() * 0.35, aberta = o.aberta !== undefined ? o.aberta : a0; // parte 3: o jogador abre/fecha (o.aberta: 0 fechada … 0,88 aberta)
  for (const s of [-1, 1]) { const w = L / 2 * (1 - aberta) + 0.08; m.em(() => m.pregas(w, H, Math.max(3, Math.round(8 * (1 - aberta * 0.6))), 0.05 + aberta * 0.03, tec), s * (L / 2 - w / 2), 0, 0.07); }
});
// Cidade parte 3: PERSIANA horizontal de lâminas (objeto 3D; o jogador abre/fecha com USAR). Mesmo encaixe da cortina (no lugar dela
// em ~40% das janelas, escolha por hash: não mexe no sorteio da mobília). o.aberta: 0 = descida com lâminas fechadas, 1 = recolhida em cima.
def('persiana', { comodo: 'sala', apoio: 'parede', alturaSugerida: 0.6, tri: [360, 50], quebra: 'plastico', nvar: 4 }, (m, r, o) => {
  const L = (o.larg || 1.2) + 0.2, H = o.alt || 1.75, P = m.P, k = r(), cor = ['#efede6', '#e4dccb', '#cfd3d6', '#b9a68a'][o.variante % 4];
  const lam = mat('liso', cor, 0.35), trilho = mat('liso', '#f2f2ee', 0.3);
  const aberta = o.aberta !== undefined ? o.aberta : (k < 0.5 ? 0.15 : 0.7), queda = 1.3 * (1 - aberta) + 0.1, passo = P ? 0.05 : 0.16, n = Math.max(2, Math.round(queda / passo));
  m.em(() => m.caixa(L, 0.045, 0.06, trilho, { ch: 0.006 }), 0, H + 0.005, 0.05);              // caixa do trilho
  const ang = aberta > 0.5 ? 0.15 : 1.1;                                                    // recolhida: lâminas quase planas e juntas
  for (let i = 0; i < n; i++) { const y = H - (aberta > 0.5 ? i * 0.012 : (i + 0.6) * queda / n); m.em(() => m.caixa(L - 0.02, 0.004, 0.05, lam, { ch: 0 }), 0, y, 0.05, 0, ang); }
  const yb = H - (aberta > 0.5 ? n * 0.012 + 0.02 : queda + 0.02);
  m.em(() => m.caixa(L - 0.01, 0.02, 0.055, trilho, { ch: 0 }), 0, yb, 0.05);                   // régua de baixo
  if (P) for (const sx of [-0.3, 0.3]) m.tubo([sx * L, H, 0.07], [sx * L, yb + 0.01, 0.07], 0.0015, 3, mat('liso', '#d8d4c8', 0.3)); // cordões
  if (P) m.tubo([L / 2 - 0.06, H, 0.085], [L / 2 - 0.06, H - 0.7, 0.085], 0.003, 3, mat('liso', '#e8e4d8', 0.3));                     // cordão de puxar
});
def('ventilador_teto', { comodo: 'sala', apoio: 'teto', tri: [160, 30], quebra: 'metal', nvar: 4 }, (m, r) => {
  const c = r() < 0.5 ? mat('liso', '#f0f0ea', 0.3) : mat('madeira_esc', '#ffffff', 0.6), b = mat('liso', '#e8e8e2', 0.3);
  m.em(() => m.cil(0.012, 0.012, 0.3, 6, b), 0, -0.32, 0); m.em(() => m.cil(0.06, 0.06, 0.03, 10, b), 0, -0.03, 0);
  m.em(() => m.cil(0.1, 0.11, 0.13, 12, b, { base: true }), 0, -0.45, 0);
  for (let i = 0; i < 3; i++) m.em(() => m.caixa(0.56, 0.012, 0.13, c, { ch: 0.004 }), 0, -0.4, 0, i * Math.PI * 2 / 3 + r() * 0.1, 0.06, 0);
  // pás: deslocadas do centro
  if (m.P) m.em(() => m.torno([[0, 0], [0.07, 0.01], [0.08, 0.05], [0, 0.07]], 10, mat('liso', '#fff8e8', 0.2)), 0, -0.53, 0);
});
def('luminaria_pe', { comodo: 'sala', colide: 'sensor', hp: 10, quebra: 'metal', tri: [100, 24], nvar: 3 }, (m, r) => {
  const mt = metal(pick(r, ['#2a2a2a', '#b8a070', '#c0c0c0']));
  m.cil(0.14, 0.13, 0.025, 12, mt); m.tubo([0, 0.02, 0], [0, 1.45, 0], 0.011, 6, mt);
  m.em(() => m.cil(0.22, 0.14, 0.26, 12, mat('tecido', pick(r, ['#e8dcc0', '#f0ece0', '#c8b090']), 0.5), { topo: false, dentro: true }), 0, 1.3, 0);
});
def('vaso_planta', { comodo: 'sala', colide: 'sensor', hp: 10, quebra: 'louca', tri: [320, 60], nvar: 6 }, (m, r, o) => { vasoComPlanta(m, r, o.tipo || 'terracota', 0.28 + r() * 0.1); });

// ---------- COZINHA
def('pia_gabinete', { comodo: 'cozinha', colide: 'sim', hp: 60, quebra: 'louca', tri: [700, 60], nvar: 4 }, (m, r, o) => {
  const P = m.P, W = o.larg || (r() < 0.5 ? 1.2 : 1.5), D = 0.56, mt = mat('melamina', pick(r, P_MEL), 0.9), tampo = r() < 0.5 ? mat('metal', '#d0d0d0', 0.6) : mat('cimento', pick(r, ['#5a5550', '#8a8070', '#d8d0c0']), 0.6);
  m.em(() => m.caixa(W - 0.04, 0.09, D - 0.08, mat('liso', '#2a2a2a', 0.3), { ch: 0 }), 0, 0, -0.02);
  m.em(() => m.caixa(W, 0.74, D - 0.03, mt, { ch: 0.006, lasca: 0.2 }), 0, 0.09, -0.015);
  const n = W > 1.3 ? 3 : 2, pw = W / n; for (let i = 0; i < n; i++) porta(m, pw, 0.7, -W / 2 + pw * (i + 0.5), 0.11, D / 2 - 0.03, mt, i % 2 ? -1 : 1);
  m.em(() => P ? tampoCuba(m, W + 0.02, D + 0.02, 0.03, 0.5, 0.34, -W * 0.1, 0.02, 0.16, tampo, metal('#c8c8c8')) : m.caixa(W + 0.02, 0.03, D + 0.02, tampo), 0, 0.83, 0);
  torneira(m, -W * 0.1, 0.86, -D / 2 + 0.05);
  if (P && r() < 0.6) m.em(() => m.torno([[0, 0], [0.1, 0], [0.11, 0.06], [0.104, 0.06], [0.094, 0.006], [0, 0.006]], 10, metal('#a0a0a0')), W * 0.32, 0.86, 0.02); // bacia/panela
  if (P && r() < 0.5) m.em(() => m.pregas(0.22, 0.32, 3, 0.01, fit('estampa')), W * 0.3, 0.35, D / 2 + 0.01); // pano de prato na porta
});
def('fogao', { comodo: 'cozinha', colide: 'sim', hp: 60, quebra: 'metal', tri: [500, 40], nvar: 4, meshy: 'fogao' }, (m, r) => {
  const P = m.P, W = 0.52 + (r() < 0.3 ? 0.24 : 0), D = 0.6, c = r() < 0.7 ? mat('liso', pick(r, ['#f2f0ea', '#e8e4d8']), 0.6) : metal('#c8c8c8');
  pes(m, W, D, 0.04, 0.02, mat('liso', '#222222', 0.2), 0.04, true);
  m.em(() => m.caixa(W, 0.81, D, c, { ch: 0.008, lasca: 0.2, cru: '#5a5a5a' }), 0, 0.04, 0);
  m.em(() => m.placa(W - 0.02, D - 0.04, fit('fogao'), { centro: true }), 0, 0.851, 0.0, 0, -Math.PI / 2);
  m.em(() => m.caixa(W, 0.1, 0.03, c, { ch: 0.006 }), 0, 0.85, -D / 2 + 0.015);
  m.em(() => m.caixa(W - 0.06, 0.42, 0.02, c, { ch: 0.005 }), 0, 0.14, D / 2);
  m.em(() => m.placa(W - 0.16, 0.2, fit('tela')), 0, 0.28, D / 2 + 0.0205);
  if (P) {
    m.tubo([-W / 2 + 0.06, 0.6, D / 2 + 0.05], [W / 2 - 0.06, 0.6, D / 2 + 0.05], 0.01, 6, metal('#d8d8d8'));
    for (const s of [-1, 1]) m.tubo([s * (W / 2 - 0.06), 0.6, D / 2 + 0.02], [s * (W / 2 - 0.06), 0.6, D / 2 + 0.05], 0.008, 4, metal('#d8d8d8'));
    const nb = W > 0.6 ? 6 : 4; for (let i = 0; i < nb; i++) m.em(() => m.cil(0.017, 0.015, 0.025, 6, mat('liso', '#1a1a1a', 0.2)), -W / 2 + (i + 0.5) * W / nb, 0.74, D / 2, 0, Math.PI / 2);
    // grelhas sobre as bocas
    const g = mat('liso', '#1c1c1c', 0.2);
    for (const [gx, gz] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) {
      const x = gx * (W - 0.02) * 1.1, z = gz * (D - 0.04) * 1.1 - 0.02;
      m.em(() => m.caixa(0.2, 0.012, 0.012, g, { ch: 0 }), x, 0.851, z); m.em(() => m.caixa(0.012, 0.012, 0.2, g, { ch: 0 }), x, 0.851, z);
    }
    if (r() < 0.5) m.em(() => m.torno([[0, 0], [0.1, 0], [0.105, 0.14], [0.099, 0.14], [0.094, 0.006], [0, 0.006]], 10, metal('#9a9a9a')), (W - 0.02) * 0.27, 0.863, -0.08);
  }
});
def('botijao', { comodo: 'cozinha', colide: 'sensor', hp: 20, quebra: 'metal', tri: [200, 50], nvar: 3 }, (m, r) => {
  const c = mat('pintado', pick(r, ['#9a2e28', '#5a6e84', '#7a8a96']), 0.5);
  m.em(() => m.cil(0.15, 0.15, 0.03, 14, mat('liso', '#2a2a2a', 0.3), { topo: false }), 0, 0, 0);
  m.torno([[0.15, 0.03], [0.175, 0.06], [0.18, 0.1], [0.18, 0.36], [0.16, 0.43], [0.1, 0.47], [0.04, 0.48], [0, 0.48]], 14, c);
  if (m.P) { m.em(() => m.cil(0.02, 0.02, 0.05, 6, metal('#b8a050')), 0, 0.47, 0); m.em(() => m.cil(0.11, 0.11, 0.08, 14, c, { topo: false, dentro: true }), 0, 0.46, 0); }
});
def('geladeira', { comodo: 'cozinha', colide: 'sim', hp: 60, quebra: 'metal', tri: [200, 30], nvar: 4, meshy: 'geladeira' }, (m, r) => {
  const P = m.P, W = 0.6 + r() * 0.1, H = 1.55 + r() * 0.3, D = 0.66, c = mat('liso', pick(r, ['#f4f2ec', '#ece6d6', '#e4e4e0', '#d8e4e0']), 0.9);
  m.em(() => m.caixa(W, 0.06, D - 0.06, mat('liso', '#2a2a2a', 0.3), { ch: 0 }), 0, 0, -0.02);
  m.em(() => m.caixa(W, H - 0.06, D - 0.05, c, { ch: 0.03, lasca: 0.15, cru: '#888888' }), 0, 0.06, -0.025);
  const fz = 0.4; m.em(() => m.caixa(W - 0.01, fz, 0.05, c, { ch: 0.02 }), 0, H - fz - 0.005, D / 2 - 0.05);
  m.em(() => m.caixa(W - 0.01, H - fz - 0.08, 0.05, c, { ch: 0.02 }), 0, 0.065, D / 2 - 0.05);
  const pc = '#9a9a9a'; if (P) { m.em(() => m.caixa(0.03, 0.22, 0.035, metal(pc), { ch: 0.008 }), -W / 2 + 0.06, H - fz + 0.05, D / 2 + 0.01); m.em(() => m.caixa(0.03, 0.4, 0.035, metal(pc), { ch: 0.008 }), -W / 2 + 0.06, H - fz - 0.6, D / 2 + 0.01);
    for (let i = 0; i < 3; i++) if (r() < 0.6) m.em(() => m.placa(0.05 + r() * 0.04, 0.05 + r() * 0.05, fit(pick(r, ['jornal', 'quadro13', 'quadro3', 'cartaz2']))), (r() - 0.5) * 0.3, 0.9 + r() * 0.4, D / 2 + 0.001, (r() - 0.5) * 0.3); }
});
def('armario_aereo', { comodo: 'cozinha', apoio: 'parede', alturaSugerida: 1.5, tri: [150, 14], nvar: 4 }, (m, r, o) => {
  const W = o.larg || 0.8 + Math.floor(r() * 3) * 0.2, H = 0.6, D = 0.33, mt = mat('melamina', pick(r, P_MEL), 0.9);
  m.em(() => m.caixa(W, H, D - 0.02, mt, { ch: 0.006, lasca: 0.2 }), 0, 0, (D - 0.02) / 2);
  const n = W > 1 ? 3 : 2, pw = W / n; for (let i = 0; i < n; i++) m.em(() => { m.caixa(pw - 0.006, H - 0.01, 0.018, mt, { ch: 0.004 }); puxador(m, (i % 2 ? -1 : 1) * (pw / 2 - 0.04), 0.08, 0.018, true, 0.1); }, -W / 2 + pw * (i + 0.5), 0.005, D - 0.02);
});
def('armario_chao', { comodo: 'cozinha', colide: 'sim', hp: 30, tri: [180, 20], nvar: 4 }, (m, r) => {
  const W = 0.8, D = 0.52, mt = mat('melamina', pick(r, P_MEL), 0.9), tampo = mat('cimento', pick(r, ['#5a5550', '#d8d0c0']), 0.6);
  m.em(() => m.caixa(W - 0.04, 0.09, D - 0.08, mat('liso', '#2a2a2a', 0.3), { ch: 0 }), 0, 0, -0.02);
  m.em(() => m.caixa(W, 0.74, D - 0.03, mt, { ch: 0.006, lasca: 0.2 }), 0, 0.09, -0.015);
  gaveta(m, W, 0.16, 0, 0.66, D / 2 - 0.03, mt); porta(m, W / 2, 0.54, -W / 4, 0.11, D / 2 - 0.03, mt, 1); porta(m, W / 2, 0.54, W / 4, 0.11, D / 2 - 0.03, mt, -1);
  m.em(() => m.caixa(W + 0.02, 0.03, D + 0.02, tampo, { ch: 0.006 }), 0, 0.83, 0);
});
def('filtro_barro', { comodo: 'cozinha', apoio: 'movel', colide: 'nao', quebra: 'louca', tri: [220, 40], nvar: 2 }, (m, r) => {
  const t = mat('terracota', pick(r, ['#f0d8c8', '#d8b8a0']), 0.5);
  m.torno([[0, 0], [0.095, 0], [0.11, 0.02], [0.12, 0.08], [0.12, 0.2], [0.105, 0.23], [0.115, 0.235], [0.118, 0.25], [0.12, 0.36], [0.11, 0.4], [0.115, 0.405], [0.08, 0.43], [0.025, 0.44], [0.02, 0.47], [0, 0.475]], 12, t);
  if (m.P) { m.tubo([0, 0.06, 0.12], [0, 0.06, 0.17], 0.01, 5, mat('liso', '#ece8e0', 0.2)); m.em(() => m.caixa(0.02, 0.04, 0.02, mat('liso', '#ece8e0', 0.2), { ch: 0 }), 0, 0.07, 0.165); }
});
def('panela', { comodo: 'cozinha', apoio: 'movel', tri: [100, 30], quebra: 'metal', nvar: 3 }, (m, r) => {
  const R = 0.08 + r() * 0.05, H = 0.08 + r() * 0.06;
  m.torno([[0, 0], [R, 0], [R, H], [R - 0.005, H], [R - 0.005, 0.005], [0, 0.005]], 12, metal(pick(r, ['#b0b0b0', '#8a8a8a', '#c0a080'])));
  if (m.P) for (const s of [-1, 1]) m.em(() => m.caixa(0.05, 0.015, 0.025, mat('liso', '#1a1a1a', 0.2), { ch: 0.004 }), s * (R + 0.02), H - 0.025, 0);
});
def('relogio_parede', { comodo: 'cozinha', apoio: 'parede', alturaSugerida: 1.9, tri: [100, 30], quebra: 'louca', nvar: 3 }, (m, r) => {
  const R = 0.13 + r() * 0.05;
  m.em(() => { m.cil(R, R, 0.04, 16, mat('pintado', pick(r, ['#c03a30', '#f0f0ea', '#2a2a2a', '#3a6aa0']), 0.3), { mTopo: fit('relogio') }); }, 0, R, 0, 0, Math.PI / 2);
});
def('calendario', { comodo: 'cozinha', apoio: 'parede', alturaSugerida: 1.35, tri: [4, 2], quebra: 'tecido', nvar: 1 }, (m) => { m.em(() => m.placa(0.3, 0.45, fit('quadro6')), 0, 0, 0.003); });

// ---------- QUARTO
def('cama', { comodo: 'quarto', colide: 'sim', hp: 30, tri: [400, 70], nvar: 8, meshy: 'cama', meshyMinX: 1.2 }, (m, r, o) => {
  const P = m.P, casal = o.casal ?? (o.variante ?? 0) % 2 === 0, W = casal ? 1.38 + r() * 0.1 : 0.88, L = 1.9 + r() * 0.08, mt = mat(r() < 0.5 ? 'madeira' : 'madeira_esc', '#ffffff', 1.2);
  const k = r(), colcha = k < 0.7 ? mat('colcha' + Math.floor(r() * 4), BRANCO, 0.9) : mat('tecido', pick(r, ['#c8a0a0', '#a0b0c8', '#d8d0b8', '#90a090']), 0.9);
  pes(m, W, L, 0.1, 0.03, mt, 0.04, true);
  m.em(() => m.caixa(W, 0.22, L, mt, { ch: 0.01, lasca: 0.3 }), 0, 0.1, 0);
  m.em(() => m.caixa(W - 0.04, 0.18, L - 0.04, mat('colchao', BRANCO, 0.5), { ch: 0.03 }), 0, 0.32, 0);
  // colcha: tampo + abas caídas nos lados e no pé
  const cy = 0.5, ab = 0.24;
  m.em(() => m.caixa(W + 0.04, 0.025, L * 0.78, colcha, { ch: 0.012 }), 0, cy, L * 0.11);
  if (P) { for (const s of [-1, 1]) m.em(() => m.caixa(0.015, ab, L * 0.78, colcha, { ch: 0 }), s * (W / 2 + 0.025), cy - ab + 0.02, L * 0.11);
    m.em(() => m.caixa(W + 0.06, ab, 0.015, colcha, { ch: 0 }), 0, cy - ab + 0.02, L / 2 + 0.02);
    m.em(() => m.caixa(W + 0.02, 0.03, 0.22, mat('liso', '#f2f0ea', 0.4), { ch: 0.012 }), 0, cy + 0.005, -L / 2 + 0.55); }
  const np = casal ? 2 : 1; for (let i = 0; i < np; i++) m.em(() => m.caixa(casal ? 0.58 : 0.62, 0.12, 0.38, mat('liso', pick(r, ['#f2f0ea', '#e8dccc', '#d8e0e8']), 0.4), { ch: 0.05 }), casal ? (i ? 0.33 : -0.33) : 0, cy - 0.02, -L / 2 + 0.25, (r() - 0.5) * 0.15, -0.12);
  m.em(() => m.caixa(W + 0.06, 1.0 + r() * 0.15, 0.05, mt, { ch: 0.012, lasca: 0.4 }), 0, 0, -L / 2 - 0.025);
  if (P && r() < 0.5) m.em(() => m.caixa(W + 0.06, 0.55, 0.04, mt, { ch: 0.01 }), 0, 0, L / 2 + 0.02);
});
def('guarda_roupa', { comodo: 'quarto', colide: 'sim', hp: 30, tri: [260, 20], nvar: 6 }, (m, r) => {
  const P = m.P, n = 2 + Math.floor(r() * 3), W = n * 0.44, H = 2.0 + r() * 0.12, D = 0.56, mt = r() < 0.55 ? mat('madeira', pick(r, P_MAD), 1.4, { rot: true }) : mat('melamina', pick(r, P_MEL), 1.4);
  m.em(() => m.caixa(W, 0.08, D - 0.06, mat('liso', '#2a2622', 0.3), { ch: 0 }), 0, 0, -0.02);
  m.em(() => m.caixa(W, H - 0.08, D - 0.02, mt, { ch: 0.008, lasca: 0.3 }), 0, 0.08, -0.01);
  const pw = W / n; for (let i = 0; i < n; i++) porta(m, pw, H - 0.14, -W / 2 + pw * (i + 0.5), 0.1, D / 2 - 0.02, mt, i % 2 ? -1 : 1);
  if (P) { m.em(() => m.caixa(W + 0.04, 0.04, D + 0.02, mt, { ch: 0.01 }), 0, H - 0.01, 0);
    if (r() < 0.5) m.em(() => m.placa(pw * 0.6, 1.1, fit('espelho')), -W / 2 + pw * 0.5, 0.6, D / 2 + 0.0005);
    if (r() < 0.6) m.em(() => m.caixa(0.5, 0.25, 0.4, mat('papelao', '#ffffff', 0.5), { ch: 0.005 }), (r() - 0.5) * (W - 0.5), H + 0.03, 0, (r() - 0.5) * 0.3); }
});
def('comoda', { comodo: 'quarto', colide: 'sim', hp: 30, tri: [200, 20], nvar: 4 }, (m, r) => {
  const W = 0.85 + r() * 0.2, H = 0.85, D = 0.45, mt = r() < 0.6 ? mat('madeira', pick(r, P_MAD), 1) : mat('melamina', pick(r, P_MEL), 1);
  m.em(() => m.caixa(W, H - 0.06, D - 0.02, mt, { ch: 0.008, lasca: 0.3 }), 0, 0.06, -0.01);
  if (m.P) pes(m, W, D, 0.06, 0.02, mt, 0.04, true); else m.caixa(W, 0.06, D - 0.04, mt);
  for (let i = 0; i < 4; i++) gaveta(m, W - 0.04, (H - 0.12) / 4, 0, 0.08 + i * (H - 0.12) / 4, D / 2 - 0.02, mt);
  if (m.P && r() < 0.6) m.em(() => { m.caixa(0.14, 0.18, 0.015, mat('madeira_esc', '#ffffff', 0.2), { ch: 0 }); m.em(() => m.placa(0.11, 0.15, fit('quadro' + pick(r, [3, 12]))), 0, 0.015, 0.008); }, W * 0.25, H, 0, -0.3, -0.12);
});
def('criado_mudo', { comodo: 'quarto', colide: 'sensor', hp: 15, tri: [110, 14], nvar: 4 }, (m, r) => {
  const mt = mat(r() < 0.6 ? 'madeira' : 'melamina', pick(r, P_MAD), 0.6), W = 0.44, D = 0.38;
  pes(m, W, D, 0.12, 0.018, mt, 0.03, true);
  m.em(() => m.caixa(W, 0.42, D, mt, { ch: 0.007, lasca: 0.3 }), 0, 0.12, 0);
  gaveta(m, W - 0.03, 0.14, 0, 0.38, D / 2, mt);
});
def('abajur', { comodo: 'quarto', apoio: 'movel', tri: [120, 30], quebra: 'louca', nvar: 3 }, (m, r) => {
  m.torno([[0, 0], [0.07, 0], [0.075, 0.02], [0.05, 0.05], [0.08, 0.14], [0.03, 0.24], [0.015, 0.26], [0, 0.26]], 12, mat('liso', pick(r, ['#d8c8a8', '#a8c0c8', '#e8e0d0']), 0.3));
  m.em(() => m.cil(0.14, 0.09, 0.18, 12, mat('tecido', pick(r, ['#f0e8d0', '#e8d0c0', '#d0d8c0']), 0.5), { topo: false, dentro: true }), 0, 0.22, 0);
});
def('crucifixo', { comodo: 'quarto', apoio: 'parede', alturaSugerida: 1.75, tri: [60, 12], nvar: 2 }, (m, r) => {
  const mt = mat('madeira_esc', '#ffffff', 0.2), g = metal('#c8a858');
  m.em(() => m.caixa(0.045, 0.36, 0.02, mt, { ch: 0.004 }), 0, 0, 0.01); m.em(() => m.caixa(0.22, 0.045, 0.02, mt, { ch: 0.004 }), 0, 0.23, 0.01);
  if (m.P) { m.em(() => m.caixa(0.03, 0.12, 0.012, g, { ch: 0.003 }), 0, 0.13, 0.026); m.em(() => m.caixa(0.15, 0.018, 0.012, g, { ch: 0.003 }), 0, 0.235, 0.026); }
});
def('berco', { comodo: 'quarto', colide: 'sim', hp: 20, tri: [500, 60], nvar: 3 }, (m, r) => {
  const P = m.P, W = 0.66, L = 1.26, H = 0.95, mt = mat('melamina', pick(r, ['#f4f2ec', '#f0e0d8', '#d8e4f0']), 0.6);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.05, H, 0.05, mt, { ch: 0.008 }), sx * (W / 2 - 0.025), 0, sz * (L / 2 - 0.025));
  for (const sz of [-1, 1]) m.em(() => m.caixa(W - 0.1, 0.55, 0.02, mt, { ch: 0.004 }), 0, 0.3, sz * (L / 2 - 0.025));
  for (const sx of [-1, 1]) { m.em(() => m.caixa(0.04, 0.04, L - 0.1, mt, { ch: 0.006 }), sx * (W / 2 - 0.025), H - 0.08, 0); m.em(() => m.caixa(0.04, 0.04, L - 0.1, mt, { ch: 0.006 }), sx * (W / 2 - 0.025), 0.3, 0);
    if (P) for (let i = 1; i < 11; i++) m.em(() => m.caixa(0.02, H - 0.42, 0.02, mt, { ch: 0 }), sx * (W / 2 - 0.025), 0.34, -L / 2 + 0.05 + i * (L - 0.1) / 11);
    else m.em(() => m.placa(L - 0.1, H - 0.42, mt, { duplo: true }), sx * (W / 2 - 0.025), 0.34, 0, Math.PI / 2); } // M: painel na cor do berço (QA: a placa 'grade' é escura e opaca e virava painel preto; barras passariam do orçamento de triângulos)
  m.em(() => m.caixa(W - 0.1, 0.1, L - 0.1, mat('colcha' + Math.floor(r() * 4), BRANCO, 0.6), { ch: 0.02 }), 0, 0.3, 0);
});
def('cadeira', { comodo: 'cozinha', colide: 'sensor', hp: 15, tri: [150, 30], nvar: 6 }, (m, r, o) => {
  const P = m.P, mt = mat(r() < 0.6 ? 'madeira' : 'madeira_esc', '#ffffff', 0.5), S = 0.42, Hs = 0.45, Hb = 0.9;
  for (const sx of [-1, 1]) { m.em(() => m.caixa(0.035, Hs, 0.035, mt, { ch: 0.004 }), sx * (S / 2 - 0.02), 0, S / 2 - 0.02); m.em(() => m.caixa(0.035, Hb, 0.035, mt, { ch: 0.004 }), sx * (S / 2 - 0.02), 0, -S / 2 + 0.02, 0, -0.04); }
  m.em(() => m.caixa(S, 0.03, S, r() < 0.4 ? mat('estofado', pick(r, P_SOFA), 0.4) : mt, { ch: 0.006, lasca: 0.3 }), 0, Hs - 0.03, 0);
  const nb = P ? 3 : 1; for (let i = 0; i < nb; i++) m.em(() => m.caixa(S - 0.05, P ? 0.05 : 0.3, 0.018, mt, { ch: 0.004 }), 0, P ? Hb - 0.08 - i * 0.12 : Hb - 0.36, -S / 2 + 0.02 - (P ? (0.03 - i * 0.008) : 0.02));
  if (P) for (const sz of [-1, 1]) m.em(() => m.caixa(S - 0.05, 0.03, 0.015, mt, { ch: 0 }), 0, 0.15, sz * (S / 2 - 0.02));
  if (P && o.roupa) { m.em(() => m.pregas(S - 0.06, 0.4, 4, 0.02, fit(pick(r, ['estampa', 'colcha3']))), 0, Hb - 0.42, -S / 2 - 0.02); m.em(() => m.caixa(0.32, 0.08, 0.28, mat('tecido', pick(r, ['#3a4a6a', '#8a3a3a', '#d8d0c0']), 0.4), { ch: 0.03 }), 0, Hs, 0.03, 0.2); }
});

// ---------- BANHEIRO
def('vaso_sanitario', { comodo: 'banheiro', colide: 'sim', hp: 80, quebra: 'louca', tri: [400, 60], nvar: 4 }, (m, r) => {
  const c = mat('liso', pick(r, P_LOUCA), 0.4), P = m.P;
  m.em(() => { m.escala(1, 1, 1.3); m.torno([[0, 0], [0.12, 0], [0.12, 0.02], [0.105, 0.08], [0.13, 0.22], [0.175, 0.36], [0.18, 0.39], [0, 0.39]], 14, c); }, 0, 0, 0.08);
  m.em(() => { m.escala(1, 1, 1.3); m.cil(0.185, 0.185, 0.025, 14, mat('liso', pick(r, P_LOUCA), 0.4)); }, 0, 0.39, 0.08);
  m.em(() => m.caixa(0.38, 0.38, 0.17, c, { ch: 0.02, lasca: 0.15, cru: '#a8a8a0' }), 0, 0.4, -0.2);
  if (P) m.em(() => m.cil(0.025, 0.025, 0.01, 8, metal()), 0.08, 0.78, -0.2);
});
def('pia_coluna', { comodo: 'banheiro', colide: 'sim', hp: 80, quebra: 'louca', tri: [350, 50], nvar: 4 }, (m, r) => {
  const c = mat('liso', pick(r, P_LOUCA), 0.5), P = m.P;
  m.torno([[0, 0], [0.11, 0], [0.11, 0.02], [0.085, 0.06], [0.075, 0.62], [0.1, 0.68], [0, 0.68]], 12, c);
  m.em(() => P ? tampoCuba(m, 0.52, 0.42, 0.15, 0.36, 0.26, 0, 0.03, 0.11, c, c) : m.caixa(0.52, 0.15, 0.42, c), 0, 0.68, 0);
  torneira(m, 0, 0.83, -0.17, 0.12);
});
def('espelho_banheiro', { comodo: 'banheiro', apoio: 'parede', alturaSugerida: 1.15, tri: [40, 6], quebra: 'louca', nvar: 3 }, (m, r) => {
  const W = 0.42 + r() * 0.15, H = 0.55 + r() * 0.15;
  m.caixa(W, H, 0.02, mat('liso', pick(r, ['#e8e8e4', '#a07850', '#c8c8c8']), 0.3), { ch: 0.006 });
  m.em(() => m.placa(W - 0.04, H - 0.04, fit('espelho')), 0, 0.02, 0.0205);
  if (m.P) { m.em(() => m.caixa(W, 0.015, 0.1, mat('liso', '#f0f0ec', 0.3), { ch: 0.004 }), 0, -0.1, 0.05);
    m.em(() => m.cil(0.03, 0.025, 0.09, 8, mat('liso', pick(r, P_PLAST), 0.2), { dentro: true, topo: false }), W * 0.25, -0.085, 0.05); }
});
def('cortina_box', { comodo: 'banheiro', apoio: 'parede', alturaSugerida: 0.1, tri: [100, 6], quebra: 'tecido', nvar: 3 }, (m, r, o) => {
  const W = o.larg || 0.9, H = 1.85;
  if (m.P) m.tubo([-W / 2, H + 0.05, 0], [W / 2, H + 0.05, 0], 0.01, 6, metal('#d0d0d0'));
  m.em(() => m.pregas(W * 0.8, H, 10, 0.04, mat('tecido', pick(r, ['#c8e0e8', '#f0f0f0', '#e8d0e0']), 0.6)), -W * 0.1, 0.04, -0.02);
});
def('chuveiro', { comodo: 'banheiro', apoio: 'parede', alturaSugerida: 1.95, tri: [80, 16], quebra: 'louca', nvar: 1 }, (m) => {
  const b = mat('liso', '#f2f2ee', 0.3);
  m.tubo([0, 0.25, 0], [0, 0.25, 0.2], 0.012, 6, b); m.em(() => m.cil(0.09, 0.07, 0.1, 12, b, { base: true }), 0, 0.12, 0.25);
  if (m.P) m.em(() => m.cil(0.012, 0.012, 0.25, 4, mat('liso', '#1a1a1a', 0.2)), 0, 0.25, 0.01); // fio
});
def('cesto', { comodo: 'banheiro', colide: 'nao', tri: [70, 20], quebra: 'plastico', nvar: 3 }, (m, r) => {
  const c = mat('liso', pick(r, P_PLAST), 0.3);
  m.cil(0.12, 0.15, 0.32, 12, c, { topo: false, dentro: true, base: true });
  if (m.P) m.em(() => m.cil(0.155, 0.155, 0.02, 12, c), 0, 0.32, 0);
});
def('tapete_banheiro', { comodo: 'banheiro', tri: [12, 10], quebra: 'tecido', nvar: 4 }, (m, r) => { m.caixa(0.65, 0.012, 0.42, mat('tecido', pick(r, ['#5a7ab0', '#c86060', '#70a070', '#e8dcc0']), 0.4), { ch: 0.004, sem: 'b' }); });

// ---------- CORREDOR
def('sapateira', { comodo: 'corredor', colide: 'sensor', hp: 15, tri: [120, 14], nvar: 3 }, (m, r) => {
  const mt = mat('melamina', pick(r, P_MEL), 0.8), W = 0.6, H = 1.0, D = 0.3;
  m.em(() => m.caixa(W, H, D - 0.02, mt, { ch: 0.006, lasca: 0.3 }), 0, 0, -0.01);
  for (let i = 0; i < 3; i++) gaveta(m, W - 0.02, (H - 0.04) / 3, 0, 0.02 + i * (H - 0.04) / 3, D / 2 - 0.02, mt);
});
def('aparador', { comodo: 'corredor', colide: 'sim', hp: 30, tri: [180, 20], nvar: 4 }, (m, r) => {
  const mt = mat(r() < 0.6 ? 'madeira_esc' : 'madeira', '#ffffff', 1), W = 0.9 + r() * 0.3, D = 0.35;
  pes(m, W, D, 0.62, 0.02, mt, 0.04, true);
  m.em(() => m.caixa(W, 0.15, D, mt, { ch: 0.006 }), 0, 0.62, 0); m.em(() => m.caixa(W + 0.03, 0.025, D + 0.03, mt, { ch: 0.006, lasca: 0.4 }), 0, 0.77, 0);
  gaveta(m, W * 0.45, 0.12, -W * 0.24, 0.635, D / 2, mt); gaveta(m, W * 0.45, 0.12, W * 0.24, 0.635, D / 2, mt);
  m.col(0, 0.4, 0, W, 0.8, D);
});

// ---------- ÁREA DE SERVIÇO
def('tanque', { comodo: 'servico', colide: 'sim', hp: 80, quebra: 'alvenaria', tri: [300, 40], nvar: 4 }, (m, r, o) => {
  const P = m.P, ext = o.externo, c = mat('cimento', pick(r, ['#c8c4bc', '#b8b0a4', '#e0dcd4']), 0.7), W = 0.62, D = 0.56;
  const pe = ext ? mat('tijolo', '#ffffff', 0.8) : c;
  for (const s of [-1, 1]) m.em(() => m.caixa(ext ? 0.16 : 0.09, 0.56, D - 0.06, pe, { ch: 0.01, lasca: 0.4, cru: '#8a7a6a' }), s * (W / 2 - 0.08), 0, -0.02);
  m.em(() => P ? tampoCuba(m, W, D, 0.3, 0.42, 0.28, 0, 0.08, 0.25, c, c) : m.caixa(W, 0.3, D, c), 0, 0.56, 0);
  if (P) { for (let i = 0; i < 6; i++) m.em(() => m.caixa(W - 0.08, 0.012, 0.012, c, { ch: 0 }), 0, 0.86 - i * 0.006 + 0.002, -D / 2 + 0.05 + i * 0.025, 0, 0.45); // tábua de esfregar
    m.tubo([0.1, 0.9, -D / 2 + 0.01], [0.1, 1.05, -D / 2 + 0.01], 0.012, 6, metal('#a0a0a0')); m.tubo([0.1, 1.05, -D / 2 + 0.01], [0.1, 1.05, -D / 2 + 0.12], 0.011, 6, metal('#a0a0a0'));
    m.em(() => m.caixa(0.04, 0.02, 0.04, metal('#a0a0a0'), { ch: 0 }), 0.1, 1.06, -D / 2 + 0.06); }
});
def('maquina_lavar', { comodo: 'servico', colide: 'sim', hp: 60, quebra: 'metal', tri: [140, 20], nvar: 3 }, (m, r) => {
  const c = mat('liso', pick(r, ['#f2f2ee', '#e8e8e4', '#d8dce0']), 0.7), W = 0.58, D = 0.62, H = 0.95;
  pes(m, W, D, 0.03, 0.02, mat('liso', '#222222', 0.2), 0.05, true);
  m.em(() => m.caixa(W, H - 0.15, D, c, { ch: 0.02, lasca: 0.2, cru: '#7a7a7a' }), 0, 0.03, 0);
  m.em(() => m.caixa(W - 0.06, 0.02, D - 0.2, mat('liso', '#c8ccd0', 0.4), { ch: 0.006 }), 0, H - 0.12, 0.06);
  m.em(() => m.caixa(W, 0.13, 0.1, c, { ch: 0.012 }), 0, H - 0.12, -D / 2 + 0.05);
  m.em(() => m.placa(W - 0.04, 0.1, fit('painel')), 0, H - 0.105, -D / 2 + 0.1005, 0, -0.3);
});
def('varal_teto', { comodo: 'servico', apoio: 'teto', tri: [120, 30], quebra: 'metal', nvar: 3 }, (m, r) => {
  const L = 1.2, b = mat('liso', '#e8e8e4', 0.3);
  for (const s of [-1, 1]) m.em(() => m.caixa(0.04, 0.06, 0.5, b, { ch: 0 }), s * L / 2, -0.06, 0);
  for (let i = 0; i < 5; i++) m.tubo([-L / 2, -0.05, -0.2 + i * 0.1], [L / 2, -0.05, -0.2 + i * 0.1], 0.006, 4, metal('#c8c8c8'));
  if (m.P) for (let i = 0; i < 3; i++) if (r() < 0.75) { const h = 0.45 + r() * 0.2, w = 0.3 + r() * 0.2; m.em(() => m.pregas(w, h, 3, 0.02, fit(pick(r, ['estampa', 'colcha3', 'colcha1', 'cortina1']))), -0.35 + i * 0.35, -0.06 - h, -0.1 + i * 0.1); }
});
def('balde', { comodo: 'servico', tri: [80, 20], quebra: 'plastico', nvar: 3 }, (m, r) => {
  const c = mat('liso', pick(r, P_PLAST), 0.3);
  m.cil(0.11, 0.14, 0.27, 12, c, { topo: false, dentro: true, base: true });
  if (m.P) { const p = []; for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI; p.push([Math.cos(a) * 0.14, 0.27 + Math.sin(a) * 0.1, 0]); }
    for (let i = 0; i < 6; i++) m.tubo(p[i], p[i + 1], 0.004, 3, metal('#888888')); }
});
def('vassoura', { comodo: 'servico', apoio: 'parede', alturaSugerida: 0, tri: [60, 20], nvar: 4 }, (m, r, o) => {
  const rodo = o.rodo ?? (o.variante ?? 0) % 2 === 1;
  m.em(() => {
    m.tubo([0, 0.06, 0], [0, 1.25, 0], 0.012, 6, mat('pintado', pick(r, P_PLAST), 0.5));
    if (rodo) { m.em(() => m.caixa(0.4, 0.05, 0.04, mat('liso', '#d8d0c0', 0.3), { ch: 0.004 }), 0, 0.02, 0); m.em(() => m.caixa(0.4, 0.025, 0.01, mat('borracha', '#ffffff', 0.3), { ch: 0 }), 0, 0, 0.0); }
    else { m.em(() => m.caixa(0.3, 0.04, 0.06, mat('liso', pick(r, P_PLAST), 0.3), { ch: 0.006 }), 0, 0.06, 0); m.em(() => m.caixa(0.29, 0.07, 0.05, mat('borracha', '#5a4a3a', 0.3), { ch: 0.004 }), 0, 0, 0); }
  }, 0, 0, 0.1, 0, -0.08);
});

// ---------- ESCADA EM L (PLANO §3.3): 1º lance ao longo de +x, patamar, 2º lance ao longo de +z. A colisão (rampas) é da E1:
// `extra.rampas` traz as faixas para conferência. Degraus maciços (o vão embaixo da escada fica fechado).
def('escada_l', { comodo: 'escada', colide: 'nao', tri: [420, 160], quebra: 'alvenaria', nvar: 2 }, (m, r, o) => {
  const P = m.P, Hh = o.alt || 3.0, Lg = o.larg || 0.9, n = 17, rz = Hh / n, piso = 0.26, n1 = 8, mt = (o.variante ?? 0) % 2 ? mat('madeira', '#ffffff', 1) : mat('cimento', '#c8beb0', 0.8);
  for (let i = 0; i < n1 - 1; i++) m.em(() => m.caixa(piso, (i + 1) * rz, Lg, mt, { ch: 0.01, sem: 'b', lasca: 0.2, cru: '#8a8070' }), i * piso + piso / 2, 0, Lg / 2);
  const x1 = (n1 - 1) * piso; m.em(() => m.caixa(Lg, n1 * rz, Lg, mt, { ch: 0.01, sem: 'b' }), x1 + Lg / 2, 0, Lg / 2); // patamar
  for (let i = 0; i < n - n1 - 1; i++) m.em(() => m.caixa(Lg, (n1 + i + 1) * rz, piso, mt, { ch: 0.01, sem: 'b', lasca: 0.2, cru: '#8a8070' }), x1 + Lg / 2, 0, Lg + i * piso + piso / 2);
  if (P) { const c = metal('#5a5a5a'), y = 0.9; const a = [0, rz + y, Lg], b = [x1, n1 * rz + y, Lg], c2 = [x1 + Lg, n1 * rz + y, Lg], d = [x1 + Lg, (n - 1) * rz + y, Lg + (n - n1 - 1) * piso];
    m.tubo(a, b, 0.02, 6, c); m.tubo(b, [x1 + 0.0, n1 * rz + y, Lg], 0.02, 6, c); m.tubo([x1, n1 * rz + y, Lg], [x1, n1 * rz + y, Lg + (n - n1 - 1) * piso], 0.02, 6, c);
    m.tubo([x1, n1 * rz + y, Lg], [x1, (n - 1) * rz + y, Lg + (n - n1 - 1) * piso], 0.02, 6, c);
    for (let i = 0; i < n1; i += 3) m.tubo([i * piso + 0.1, (i + 1) * rz, Lg - 0.04], [i * piso + 0.1, (i + 1) * rz + y, Lg - 0.04], 0.012, 5, c);
    for (let i = 0; i < n - n1; i += 3) m.tubo([x1 + 0.04, (n1 + i + 1) * rz, Lg + i * piso + 0.1], [x1 + 0.04, (n1 + i + 1) * rz + y, Lg + i * piso + 0.1], 0.012, 5, c); }
  m.extra = { rampas: [{ x0: 0, z0: 0, x1, z1: Lg, y0: 0, y1: n1 * rz }, { x0: x1, z0: 0, x1: x1 + Lg, z1: Lg, y0: n1 * rz, y1: n1 * rz }, { x0: x1, z0: Lg, x1: x1 + Lg, z1: Lg + (n - n1 - 1) * piso, y0: n1 * rz, y1: Hh }], pegada: [x1 + Lg, Lg + (n - n1 - 1) * piso] };
});
def('folha_porta', { comodo: 'corredor', tri: [120, 12], nvar: 4 }, (m, r) => {
  const mt = mat(r() < 0.5 ? 'madeira' : 'madeira_esc', pick(r, P_MAD), 2.1, { rot: true });
  m.caixa(0.8, 2.1, 0.035, mt, { ch: 0.004, lasca: 0.4 });
  if (m.P) { for (const y of [0.25, 1.15]) for (const s of [-1, 1]) m.em(() => m.caixa(0.6, 0.8, 0.004, mt, { ch: 0.002 }), 0, y, s * 0.0185, 0, 0, 0, 1);
    for (const s of [-1, 1]) { m.em(() => m.cil(0.025, 0.025, 0.01, 8, metal('#b8a060')), 0.32, 1.0, s * 0.0175, 0, s * Math.PI / 2); m.em(() => m.caixa(0.1, 0.018, 0.018, metal('#b8a060'), { ch: 0.004 }), 0.28, 0.99, s * 0.035); } }
});

// ---------- COMÉRCIO / PRÉDIO ALTO
def('balcao', { comodo: 'comercio', colide: 'sim', hp: 30, tri: [200, 20], nvar: 6 }, (m, r, o) => {
  const P = m.P, W = o.larg || 1.6 + r() * 0.5, H = 1.0, D = 0.6, mt = mat('melamina', pick(r, ['#c8a878', '#e8e0d0', '#8a3a30', '#3a5a7a']), 1), top = mat(r() < 0.5 ? 'cimento' : 'madeira', pick(r, ['#5a5550', '#ffffff']), 1);
  m.em(() => m.caixa(W - 0.04, 0.08, D - 0.08, mat('liso', '#222222', 0.3), { ch: 0 }), 0, 0, 0.02);
  m.em(() => m.caixa(W, H - 0.12, D - 0.04, mt, { ch: 0.01, lasca: 0.4 }), 0, 0.08, 0);
  m.em(() => m.caixa(W + 0.06, 0.04, D + 0.04, top, { ch: 0.008, lasca: 0.3 }), 0, H - 0.04, 0);
  if (P && !o.portaria && r() < 0.5) { m.em(() => m.placa(W * 0.5, 0.45, fit('espelho')), -W * 0.2, 0.4, D / 2 - 0.019); }
  if (P && o.portaria) { m.em(() => m.caixa(0.5, 0.02, 0.32, fit('jornal'), { ch: 0 }), -W * 0.2, H, 0, 0.2); m.em(() => m.cil(0.06, 0.06, 0.1, 10, mat('liso', '#2a2a2a', 0.2)), W * 0.3, H, -0.1); }
});
def('gondola', { comodo: 'comercio', colide: 'sim', hp: 60, quebra: 'metal', tri: [700, 40], nvar: 6 }, (m, r) => {
  const P = m.P, W = 1.0 + Math.floor(r() * 3) * 0.4, H = 1.5, D = 0.9, mt = mat('liso', pick(r, ['#f0f0ea', '#e8e0c8', '#c8d0d8']), 1);
  m.caixa(W, 0.12, D, mt, { ch: 0.008, lasca: 0.2, cru: '#7a6a5a' }); m.em(() => m.caixa(W, H, 0.04, mt, { ch: 0.006 }), 0, 0.12, 0);
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const y = 0.12 + 0.05 + i * 0.34, z = s * (0.04 + 0.18);
    if (i) m.em(() => m.caixa(W - 0.02, 0.02, 0.36, mt, { ch: 0.003 }), 0, y, z);
    if (P && r() < 0.65) { const fill = 0.3 + r() * 0.7, pw = (W - 0.06) * fill; m.em(() => m.caixa(pw, 0.22 + r() * 0.06, 0.28, fit('bebidas'), { ch: 0 }), (r() - 0.5) * (W - 0.06 - pw), y + 0.02, z + s * 0.02, s < 0 ? Math.PI : 0); }
  }
});
def('prateleira_aco', { comodo: 'comercio', colide: 'sim', hp: 60, quebra: 'metal', tri: [400, 40], nvar: 4 }, (m, r) => {
  const P = m.P, W = 1.0, H = 2.0, D = 0.42, mt = metal(pick(r, ['#8a8e90', '#6a7a8a', '#a0a4a8']));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.03, H, 0.03, mt, { ch: 0 }), sx * (W / 2 - 0.015), 0, sz * (D / 2 - 0.015));
  for (let i = 0; i < 5; i++) { const y = 0.1 + i * 0.46; m.em(() => m.caixa(W, 0.02, D, mt, { ch: 0.003 }), 0, y, 0);
    if (P && i < 4) { let x = -W / 2 + 0.03; while (x < W / 2 - 0.2 && r() < 0.8) { const bw = 0.2 + r() * 0.2, bh = 0.15 + r() * 0.2; if (x + bw > W / 2 - 0.02) break;
      m.em(() => m.caixa(bw, bh, 0.3 + r() * 0.08, mat('papelao', '#ffffff', 0.5), { ch: 0.004, lasca: 0.3, cru: '#c8a878' }), x + bw / 2, y + 0.02, 0, (r() - 0.5) * 0.2); x += bw + 0.02; } } }
});
def('freezer_horizontal', { comodo: 'comercio', colide: 'sim', hp: 60, quebra: 'metal', tri: [120, 20], nvar: 3 }, (m, r) => {
  const c = mat('liso', '#f2f2ee', 1), W = 1.3, H = 0.86, D = 0.7;
  m.caixa(W, H, D, c, { ch: 0.03, lasca: 0.2, cru: '#7a7a7a' });
  m.em(() => m.caixa(W - 0.1, 0.012, D - 0.12, mat('espelho', '#b0c8d8', 1, { fit: true }), { ch: 0 }), 0, H, 0);
  if (m.P) { m.em(() => m.caixa(W + 0.002, 0.1, D + 0.002, mat('pintado', pick(r, ['#c03028', '#2a5aa0']), 0.6), { ch: 0, sem: 'tb' }), 0, H - 0.25, 0);
    m.em(() => m.caixa(0.02, 0.015, D - 0.1, metal(), { ch: 0 }), 0, H + 0.01, 0); }
});
def('geladeira_bebidas', { comodo: 'comercio', colide: 'sim', hp: 60, quebra: 'metal', tri: [100, 20], nvar: 3 }, (m, r) => {
  const c = mat('pintado', pick(r, ['#b02a24', '#f0f0ea', '#2a4a8a']), 1), W = 0.7, H = 2.0, D = 0.7;
  m.caixa(W, H, D, c, { ch: 0.02, lasca: 0.2, cru: '#6a6a6a' });
  m.em(() => m.placa(W - 0.1, H - 0.5, fit('bebidas')), 0, 0.15, D / 2 + 0.001);
  if (m.P) { m.em(() => m.placa(W - 0.06, 0.24, fit('cartaz1')), 0, H - 0.3, D / 2 + 0.002); m.em(() => m.caixa(0.03, 0.5, 0.03, metal(), { ch: 0.006 }), W / 2 - 0.07, 0.8, D / 2 + 0.015); }
});
def('mesa_bar', { comodo: 'comercio', colide: 'sensor', hp: 15, quebra: 'plastico', tri: [120, 20], nvar: 4 }, (m, r) => {
  const c = mat('liso', pick(r, ['#f2f2ee', '#c8352e', '#e8c13a', '#f2f2ee']), 0.5), S = 0.7, H = 0.72;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.05, H - 0.03, 0.05, c, { ch: 0 }), sx * (S / 2 - 0.07), 0, sz * (S / 2 - 0.07), 0, sz * 0.06, -sx * 0.06);
  m.em(() => m.caixa(S, 0.03, S, c, { ch: 0.01 }), 0, H - 0.03, 0);
  if (m.P) for (const [x, z, w, d] of [[0, S / 2 - 0.01, S - 0.04, 0.02], [0, -S / 2 + 0.01, S - 0.04, 0.02], [S / 2 - 0.01, 0, 0.02, S - 0.04], [-S / 2 + 0.01, 0, 0.02, S - 0.04]]) m.em(() => m.caixa(w, 0.06, d, c, { ch: 0 }), x, H - 0.09, z);
});
def('cadeira_plastico', { comodo: 'quintal', colide: 'sensor', hp: 10, quebra: 'plastico', tri: [180, 30], nvar: 5 }, (m, r) => {
  const P = m.P, c = mat('liso', P_PLAST[(Math.floor(r() * 9)) % 5], 0.5), S = 0.44, Hs = 0.43;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.045, Hs, 0.045, c, { ch: 0.01 }), sx * (S / 2 - 0.04), 0, sz * (S / 2 - 0.04), 0, sz * 0.08, -sx * 0.08);
  m.em(() => m.caixa(S, 0.03, S, c, { ch: 0.012 }), 0, Hs - 0.02, 0);
  if (P) { for (let i = 0; i < 4; i++) m.em(() => m.caixa(S - 0.02, 0.07, 0.022, c, { ch: 0.008 }), 0, Hs + 0.07 + i * 0.095, -S / 2 + 0.01 - i * 0.022, 0, -0.22);
    for (const s of [-1, 1]) { m.em(() => m.caixa(0.04, 0.03, S - 0.06, c, { ch: 0.01 }), s * (S / 2 - 0.02), Hs + 0.2, 0.02); m.em(() => m.caixa(0.035, 0.2, 0.035, c, { ch: 0.008 }), s * (S / 2 - 0.02), Hs, S / 2 - 0.07); } }
  else m.em(() => m.caixa(S - 0.02, 0.38, 0.03, c), 0, Hs + 0.05, -S / 2 - 0.02, 0, -0.22);
});
def('caixa_registradora', { comodo: 'comercio', apoio: 'movel', tri: [80, 20], quebra: 'metal', nvar: 2 }, (m, r) => {
  const c = mat('liso', pick(r, ['#2a2a2a', '#d8d4c8']), 0.3);
  m.caixa(0.36, 0.1, 0.4, c, { ch: 0.008 });
  m.em(() => { m.caixa(0.3, 0.06, 0.2, c, { ch: 0.006 }); m.em(() => m.placa(0.26, 0.16, fit('teclado'), { centro: true }), 0, 0.061, 0.0, 0, -Math.PI / 2); }, 0, 0.1, 0.05, 0, 0.25);
  if (m.P) m.em(() => { m.caixa(0.03, 0.12, 0.03, c, { ch: 0 }); m.em(() => m.caixa(0.14, 0.06, 0.03, c, { ch: 0.004 }), 0, 0.12, 0); m.em(() => m.placa(0.12, 0.04, mat('liso', '#40b040', 0.1)), 0, 0.13, 0.0155); }, 0.1, 0.1, -0.12);
});
def('cartaz', { comodo: 'comercio', apoio: 'parede', alturaSugerida: 1.4, tri: [12, 2], quebra: 'tecido', nvar: 4 }, (m, r, o) => {
  const k = (o.variante ?? 0) % 4, W = 0.45 + r() * 0.15;
  m.em(() => m.placa(W, W * 1.0, fit('cartaz' + k)), 0, 0, 0.002, 0, 0, (r() - 0.5) * 0.06);
  if (m.P) for (const s of [-1, 1]) m.em(() => m.placa(0.05, 0.02, mat('liso', '#f0ecd0', 0.1)), s * W / 2, W - 0.01, 0.004, 0, 0, s * 0.6);
});
def('porta_palete', { comodo: 'galpao', colide: 'sim', hp: 60, quebra: 'metal', tri: [900, 120], nvar: 4 }, (m, r) => {
  const P = m.P, W = 2.7, H = 3.0, D = 1.1, up = mat('pintado', '#2a5aa0', 1.5), bm = mat('pintado', '#e07020', 1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.08, H, 0.08, up, { ch: 0.004 }), sx * (W / 2 - 0.04), 0, sz * (D / 2 - 0.04));
  if (P) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) m.tubo([sx * (W / 2 - 0.04), 0.2 + i * 0.7, -D / 2 + 0.08], [sx * (W / 2 - 0.04), 0.9 + i * 0.7, D / 2 - 0.08], 0.015, 4, up);
  for (const lv of [0.15, 1.35, 2.55]) for (const sz of [-1, 1]) m.em(() => m.caixa(W - 0.16, 0.1, 0.05, bm, { ch: 0.004 }), 0, lv, sz * (D / 2 - 0.04));
  for (const lv of [0.25, 1.45]) for (const sx of [-1, 1]) if (r() < 0.8) {
    const x = sx * W / 4; m.em(() => paleteGen(m, r, true), x, lv, 0);
    const kind = r(); if (kind < 0.6) { const h = 0.4 + r() * 0.6; m.em(() => m.caixa(1.1, h, 0.95, mat('papelao', '#ffffff', 1), { ch: 0.01, lasca: 0.3, cru: '#c8a878' }), x, lv + 0.144, 0); }
    else for (const dx of [-0.3, 0.3]) for (const dz of [-0.25, 0.25]) m.em(() => m.cil(0.26, 0.26, 0.8, 10, mat('pintado', '#2b5a9a', 0.9)), x + dx, lv + 0.144, dz);
  }
});
function paleteGen(m, r, simples) {
  const mt = mat('madeira', '#e8d8c0', 1.2), P = m.P;
  if (!P || simples) { m.caixa(1.2, 0.144, 1.0, mt); return; }
  for (let i = 0; i < 5; i++) m.em(() => m.caixa(1.2, 0.022, 0.12, mt, { ch: 0 }), 0, 0.122, -0.44 + i * 0.22);
  for (const x of [-0.55, 0, 0.55]) for (const z of [-0.44, 0, 0.44]) m.em(() => m.caixa(0.1, 0.078, 0.12, mt, { ch: 0 }), x, 0.022, z);
  for (const z of [-0.44, 0, 0.44]) m.em(() => m.caixa(1.2, 0.022, 0.12, mt, { ch: 0.004 }), 0, 0, z);
}
function tamborGen(m, r) {
  const c = mat('pintado', pick(r, ['#2b5a9a', '#a83228', '#3a6a3a', '#7a6a5a']), 0.9);
  m.torno([[0, 0], [0.28, 0], [0.29, 0.02], [0.29, 0.28], [0.3, 0.29], [0.29, 0.3], [0.29, 0.58], [0.3, 0.59], [0.29, 0.6], [0.29, 0.86], [0.28, 0.88], [0, 0.88]], 16, c);
  if (m.P) m.em(() => m.cil(0.03, 0.03, 0.012, 8, metal('#8a8a8a')), 0.15, 0.88, 0.05);
}
def('palete', { comodo: 'galpao', colide: 'sensor', hp: 20, tri: [220, 12], nvar: 2 }, (m, r) => paleteGen(m, r));
def('tambor', { comodo: 'galpao', colide: 'sim', hp: 60, quebra: 'metal', tri: [380, 80], nvar: 4 }, (m, r) => { tamborGen(m, r); });
def('caixa_papelao', { comodo: 'galpao', colide: 'sensor', hp: 10, quebra: 'tecido', tri: [150, 36], nvar: 6 }, (m, r) => {
  let y = 0; const n = 1 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) { const w = 0.35 + r() * 0.25, h = 0.25 + r() * 0.2, d = 0.3 + r() * 0.2; m.em(() => m.caixa(w, h, d, mat('papelao', '#ffffff', 0.6), { ch: 0.006, lasca: 0.4, cru: '#c8a878' }), (r() - 0.5) * 0.06, y, (r() - 0.5) * 0.06, (r() - 0.5) * 0.5); y += h; }
});
def('banco_igreja', { comodo: 'publico', colide: 'sim', hp: 40, tri: [220, 30], nvar: 3 }, (m, r, o) => {
  const P = m.P, W = o.larg || 2.4 + r() * 0.8, mt = mat('madeira_esc', '#ffffff', 1.5);
  m.em(() => m.caixa(W, 0.05, 0.42, mt, { ch: 0.01, lasca: 0.3 }), 0, 0.42, 0.04);
  m.em(() => m.caixa(W, 0.48, 0.04, mt, { ch: 0.008 }), 0, 0.5, -0.2, 0, -0.12);
  for (const s of [-1, 1]) m.em(() => m.caixa(0.05, 0.95, 0.56, mt, { ch: 0.012, lasca: 0.4 }), s * (W / 2 - 0.025), 0, 0);
  if (P) { m.em(() => m.caixa(W - 0.1, 0.05, 0.14, mt, { ch: 0.008 }), 0, 0.12, -0.38); m.em(() => m.caixa(W - 0.1, 0.02, 0.12, mt, { ch: 0.004 }), 0, 0.75, -0.3); }
  m.col(0, 0.475, 0, W, 0.95, 0.56);
});
def('altar', { comodo: 'publico', colide: 'sim', hp: 80, quebra: 'alvenaria', tri: [260, 30], nvar: 2 }, (m, r) => {
  const P = m.P, W = 1.8, H = 0.95, D = 0.8;
  m.caixa(W, H, D, mat('cimento', '#e8e2d4', 1), { ch: 0.015, lasca: 0.3, cru: '#a8a090' });
  m.em(() => m.caixa(W + 0.06, 0.012, D + 0.06, mat('liso', '#f6f4ee', 0.6), { ch: 0 }), 0, H, 0);
  m.em(() => m.caixa(W + 0.06, 0.32, 0.01, mat('liso', '#f6f4ee', 0.6), { ch: 0 }), 0, H - 0.31, D / 2 + 0.03);
  if (P) { m.em(() => m.caixa(W + 0.07, 0.05, 0.012, mat('pintado', '#c8a040', 0.4), { ch: 0 }), 0, H - 0.3, D / 2 + 0.032);
    for (const s of [-1, 1]) m.em(() => { m.torno([[0, 0], [0.06, 0], [0.02, 0.04], [0.015, 0.25], [0.04, 0.27], [0, 0.28]], 8, metal('#c8a858')); m.em(() => m.cil(0.015, 0.015, 0.2, 6, mat('liso', '#f6f2e8', 0.2)), 0, 0.27, 0); }, s * 0.6, H + 0.012, 0);
    m.em(() => def_cruz(m), 0, H + 0.012, -0.2); }
});
function def_cruz(m) { const g = metal('#c8a858'); m.em(() => m.caixa(0.12, 0.02, 0.08, g, { ch: 0 }), 0, 0, 0); m.em(() => m.caixa(0.025, 0.4, 0.02, g, { ch: 0 }), 0, 0.02, 0); m.em(() => m.caixa(0.18, 0.025, 0.02, g, { ch: 0 }), 0, 0.3, 0); }
def('carteira_escolar', { comodo: 'publico', colide: 'sensor', hp: 15, tri: [260, 30], quebra: 'metal', nvar: 3 }, (m, r) => {
  const P = m.P, t = metal('#3a3a3a'), w = mat('madeira', '#e8d8c0', 0.6);
  m.em(() => m.caixa(0.6, 0.02, 0.42, w, { ch: 0.005, lasca: 0.4 }), 0, 0.72, 0.15);
  m.em(() => m.caixa(0.4, 0.015, 0.38, w, { ch: 0.004 }), 0, 0.42, -0.35); m.em(() => m.caixa(0.4, 0.24, 0.015, w, { ch: 0.004 }), 0, 0.55, -0.56, 0, -0.1);
  if (P) { for (const s of [-1, 1]) { m.tubo([s * 0.26, 0, 0.3], [s * 0.26, 0.72, 0.3], 0.012, 5, t); m.tubo([s * 0.26, 0, 0.3], [s * 0.18, 0, -0.55], 0.012, 5, t);
      m.tubo([s * 0.18, 0, -0.55], [s * 0.18, 0.8, -0.56], 0.012, 5, t); m.tubo([s * 0.18, 0.42, -0.35], [s * 0.26, 0.42, 0.25], 0.01, 5, t); }
    m.em(() => m.caixa(0.5, 0.012, 0.32, metal('#4a4a4a'), { ch: 0 }), 0, 0.6, 0.15); }
  else { m.em(() => m.caixa(0.5, 0.7, 0.03, t), 0, 0, 0.3); m.em(() => m.caixa(0.36, 0.42, 0.03, t), 0, 0, -0.5); }
});
def('quadro_negro', { comodo: 'publico', apoio: 'parede', alturaSugerida: 0.85, tri: [60, 6], nvar: 2 }, (m) => {
  const W = 2.4, H = 1.2, f = mat('madeira', '#ffffff', 1);
  m.caixa(W, H, 0.03, f, { ch: 0.006 }); m.em(() => m.placa(W - 0.08, H - 0.08, fit('lousa')), 0, 0.04, 0.0305);
  m.em(() => m.caixa(W, 0.03, 0.08, f, { ch: 0.006 }), 0, -0.02, 0.04);
  if (m.P) for (let i = 0; i < 3; i++) m.em(() => m.caixa(0.06, 0.012, 0.012, mat('liso', '#f4f4f0', 0.1), { ch: 0 }), -0.6 + i * 0.12, 0.01, 0.05, i * 0.3);
});
def('caixas_correio', { comodo: 'alto', apoio: 'parede', alturaSugerida: 1.1, colide: 'nao', quebra: 'metal', tri: [30, 6], nvar: 1 }, (m) => {
  m.em(() => m.caixa(0.8, 0.6, 0.22, metal('#8a8c8a'), { ch: 0.006 }), 0, 0, 0.11); m.em(() => m.placa(0.76, 0.56, fit('correio')), 0, 0.02, 0.2205);
});
def('porta_elevador', { comodo: 'alto', apoio: 'parede', alturaSugerida: 0, colide: 'nao', quebra: 'metal', tri: [100, 20], nvar: 1 }, (m) => {
  const f = metal('#a8acae');
  m.em(() => m.caixa(0.08, 2.15, 0.06, f, { ch: 0.006 }), -0.54, 0, 0.03); m.em(() => m.caixa(0.08, 2.15, 0.06, f, { ch: 0.006 }), 0.54, 0, 0.03);
  m.em(() => m.caixa(1.16, 0.1, 0.06, f, { ch: 0.006 }), 0, 2.1, 0.03);
  m.em(() => m.placa(1.0, 2.1, fit('inox_porta')), 0, 0, 0.012);
  if (m.P) { m.em(() => m.caixa(0.08, 0.16, 0.015, f, { ch: 0.003 }), 0.75, 1.05, 0.008); m.em(() => m.cil(0.012, 0.012, 0.01, 8, mat('liso', '#e8c040', 0.1)), 0.75, 1.15, 0.015, 0, Math.PI / 2); }
});

// ---------- QUINTAL
def('varal', { comodo: 'quintal', tri: [450, 60], quebra: 'madeira', nvar: 6 }, (m, r, o) => {
  const P = m.P, L = o.comp || 3 + r() * 1.2, pt = mat('madeira', '#c8b8a0', 2, { rot: true });
  for (const s of [-1, 1]) { m.em(() => m.caixa(0.08, 1.95, 0.08, pt, { ch: 0.01, lasca: 0.5 }), s * L / 2, 0, 0); m.em(() => m.caixa(0.06, 0.06, 0.9, pt, { ch: 0.008 }), s * L / 2, 1.8, 0); }
  const fios = [-0.35, 0, 0.35];
  for (const z of fios) { m.tubo([-L / 2, 1.83, z], [0, 1.77, z], 0.004, 3, metal('#909090')); m.tubo([0, 1.77, z], [L / 2, 1.83, z], 0.004, 3, metal('#909090')); }
  if (P) { const n = 3 + Math.floor(r() * 5); for (let i = 0; i < n; i++) {
    const z = pick(r, fios), x = -L / 2 + 0.4 + r() * (L - 0.8), w = 0.3 + r() * 0.5, h = 0.4 + r() * 0.4, y = 1.8 - 0.06 * (1 - Math.pow(2 * x / L, 2));
    m.em(() => m.pregas(w, h, 3, 0.02, r() < 0.5 ? fit(pick(r, ['estampa', 'colcha3', 'colcha1', 'cortina1', 'colcha2'])) : mat('tecido', pick(r, ['#f0f0ea', '#3a4a7a', '#c84040', '#e8c860', '#70a0c0']), 0.5)), x, y - h, z, Math.PI / 2 * 0 + (r() - 0.5) * 0.15);
  } }
});
def('churrasqueira', { comodo: 'quintal', colide: 'sim', hp: 80, quebra: 'alvenaria', tri: [260, 40], nvar: 4 }, (m, r) => {
  const P = m.P, t = mat('tijolo', '#ffffff', 0.9), W = 1.0, D = 0.62, sujo = lin('#3a3028');
  m.caixa(W, 0.86, D, t, { ch: 0.01, lasca: 0.5, cru: '#8a5a40' });
  m.em(() => m.caixa(W + 0.04, 0.04, D + 0.04, mat('cimento', '#b8b0a4', 0.8), { ch: 0.008, lasca: 0.4 }), 0, 0.86, 0);
  for (const s of [-1, 1]) m.em(() => m.caixa(0.12, 0.5, D, t, { ch: 0.01, lasca: 0.4, cru: '#8a5a40' }), s * (W / 2 - 0.06), 0.9, 0);
  m.em(() => m.caixa(W, 0.5, 0.1, t, { ch: 0.008 }), 0, 0.9, -D / 2 + 0.05);
  m.em(() => m.placa(W - 0.24, 0.48, mat('cimento', sujo, 0.6)), 0, 0.9, -D / 2 + 0.101);
  m.em(() => m.caixa(W - 0.24, 0.01, D - 0.15, mat('cimento', sujo, 0.6), { ch: 0 }), 0, 0.9, 0.05);
  m.em(() => m.caixa(W, 0.3, D, t, { ch: 0.012 }), 0, 1.4, 0);
  m.em(() => m.caixa(0.36, 0.95, 0.36, t, { ch: 0.012, lasca: 0.4, cru: '#8a5a40' }), 0, 1.7, -0.05);
  m.em(() => m.caixa(0.46, 0.05, 0.46, mat('cimento', '#9a948a', 0.5), { ch: 0.008 }), 0, 2.65, -0.05);
  if (P) for (let i = 0; i < 7; i++) m.tubo([-W / 2 + 0.13, 1.05, -0.2 + i * 0.07], [W / 2 - 0.13, 1.05, -0.2 + i * 0.07], 0.004, 3, metal('#3a3a3a'));
});
def('tanque_externo', { comodo: 'quintal', colide: 'sim', hp: 80, quebra: 'alvenaria', tri: [300, 40], nvar: 4 }, (m, r, o) => CAT.tanque.fn(m, r, { ...o, externo: true }));
def('caixa_agua', { comodo: 'quintal', colide: 'sim', hp: 60, quebra: 'plastico', tri: [420, 80], nvar: 4 }, (m, r, o) => {
  const P = m.P, mil = (o.variante ?? 0) % 2 === 1, torre = o.torre ?? (o.variante ?? 0) >= 2, rb = mil ? 0.68 : 0.55, rt = mil ? 0.82 : 0.67, h = mil ? 0.88 : 0.74;
  const c = mat('liso', pick(r, ['#2f6fb3', '#3a7ac0', '#2a5f9a']), 1);
  let y = 0;
  if (torre) { const pt = mat('madeira', '#b8a890', 2.5, { rot: true }), a = 0.65, H = 2.3;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.em(() => m.caixa(0.1, H, 0.1, pt, { ch: 0.01, lasca: 0.4 }), sx * a, 0, sz * a);
    if (P) for (const s of [-1, 1]) { m.tubo([s * a, 0.3, -a], [s * a, H - 0.2, a], 0.03, 4, pt); m.tubo([-a, 0.3, s * a], [a, H - 0.2, s * a], 0.03, 4, pt); }
    m.em(() => m.caixa(2 * a + 0.3, 0.06, 2 * a + 0.3, pt, { ch: 0.008, lasca: 0.3 }), 0, H, 0); y = H + 0.06; }
  m.em(() => { m.torno([[0, 0], [rb, 0], [rb + 0.005, 0.02], [rt, h], [0, h]], 18, c);
  }, 0, y, 0);
  m.em(() => m.torno([[rt - 0.01, -0.02], [rt + 0.025, -0.02], [rt + 0.03, 0.02], [rt * 0.7, 0.09], [0.12, 0.12], [0.12, 0.15], [0, 0.15]], 18, mat('liso', '#3a7ac0', 1)), 0, y + h, 0);
  if (P && !torre) m.tubo([rb * 0.7, 0.15, 0], [rb + 0.3, 0.15, 0], 0.025, 6, mat('liso', '#e8e8e4', 0.4));
  m.col(0, (y + h + 0.15) / 2, 0, 2 * rt + 0.06, y + h + 0.15, 2 * rt + 0.06);
});
def('entulho', { comodo: 'quintal', colide: 'nao', hp: 40, quebra: 'alvenaria', tri: [500, 80], nvar: 6 }, (m, r, o) => {
  const P = m.P, grande = o.grande ?? (o.variante ?? 0) >= 3, R = grande ? 0.9 : 0.55;
  m.torno([[0, 0], [R, 0], [R * 0.75, R * 0.12], [R * 0.4, R * 0.3], [R * 0.1, R * 0.38], [0, R * 0.4]], P ? 10 : 6, mat('cimento', pick(r, ['#b8a78a', '#9a8a70', '#a8a090']), 0.8), { facetado: true });
  const n = P ? (grande ? 18 : 10) : 4;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = r() * R * 0.9, y = Math.max(0.035, R * 0.4 * (1 - d / R) - 0.03), k = r();
    if (k < 0.55) m.em(() => m.caixa(0.19, 0.055, 0.09, mat('tijolo', '#ffffff', 0.3), { ch: 0 }), Math.cos(a) * d, y, Math.sin(a) * d, r() * 3, (r() - 0.5) * 0.6, (r() - 0.5) * 0.6);
    else if (k < 0.85) m.em(() => m.caixa(0.15 + r() * 0.15, 0.012, 0.1 + r() * 0.1, mat('terracota', '#ffffff', 0.3), { ch: 0 }), Math.cos(a) * d, y, Math.sin(a) * d, r() * 3, (r() - 0.5) * 0.8, (r() - 0.5) * 0.8);
    else m.em(() => m.caixa(0.3 + r() * 0.2, 0.08 + r() * 0.08, 0.2 + r() * 0.15, mat('cimento', '#a8a49c', 0.5), { ch: 0.01, lasca: 0.6, cru: '#8a857c' }), Math.cos(a) * d, y, Math.sin(a) * d, r() * 3, (r() - 0.5) * 0.4, (r() - 0.5) * 0.4);
  }
  if (grande) m.col(0, R * 0.2, 0, R * 1.6, R * 0.4, R * 1.6);
});
CAT.entulho.colideSe = (o) => (o.grande ?? (o.variante ?? 0) >= 3);
def('vaso_quintal', { comodo: 'quintal', colide: 'sensor', hp: 10, quebra: 'louca', tri: [320, 60], nvar: 6 }, (m, r, o) => { vasoComPlanta(m, r, ['terracota', 'cimento', 'lata'][(o.variante ?? 0) % 3], 0.3); });
def('casinha_cachorro', { comodo: 'quintal', colide: 'sim', hp: 30, tri: [120, 30], nvar: 4 }, (m, r) => {
  const P = m.P, W = 0.75 + r() * 0.15, H = 0.6, L = 0.95, mt = mat('madeira', pick(r, ['#ffffff', '#e8c8a8', '#c8d8c0', '#d8a8a0']), 1), tel = mat(r() < 0.5 ? 'terracota' : 'pintado', pick(r, ['#ffffff', '#8a3a30']), 0.8);
  m.caixa(W, H, L, mt, { ch: 0.01, lasca: 0.5 });
  const half = W / 2 + 0.06, rh = 0.32, rl = Math.hypot(half, rh), ang = Math.atan2(rh, half);
  for (const s of [-1, 1]) m.em(() => m.caixa(rl, 0.025, L + 0.12, tel, { ch: 0.006 }), s * half / 2, H + rh / 2 - 0.012, 0, 0, 0, -s * ang);
  for (const z of [-L / 2 + 0.01, L / 2 - 0.01]) { const bx = m._bx([-W / 2, H, z], [W, rh, 0.01]); m.poli([[-W / 2, H, z], [W / 2, H, z], [0, H + rh - 0.03, z]], mt, bx, mt.c, [0, H, 0]); }
  // porta em arco (vão escuro)
  const pts = [[-0.17, 0.04], [0.17, 0.04]]; for (let i = 0; i <= (P ? 8 : 3); i++) { const a = i / (P ? 8 : 3) * Math.PI; pts.push([Math.cos(a) * 0.17, 0.36 + Math.sin(a) * 0.17]); }
  const ord = [pts[0], pts[1], ...pts.slice(2)], bx = m._bx([-0.17, 0, L / 2], [0.34, 0.53, 0.01]);
  m.poli(ord.map(([x, y]) => [x, y, L / 2 + 0.002]), mat('liso', '#141210', 0.3), bx, lin('#141210'), [0, 0.3, 0]);
  if (P) m.em(() => m.torno([[0, 0], [0.1, 0], [0.11, 0.06], [0.1, 0.06], [0.09, 0.01], [0, 0.01]], 10, mat('liso', pick(r, P_PLAST), 0.2)), W / 2 + 0.2, 0, L / 2 - 0.1);
});
def('pneu', { comodo: 'quintal', colide: 'sensor', hp: 30, quebra: 'tecido', tri: [200, 48], nvar: 4 }, (m, r, o) => {
  const pe = (o.variante ?? 0) % 2 === 1, R = 0.29, t = 0.1, prof = [];
  for (let i = 0; i <= (m.P ? 10 : 6); i++) { const a = -Math.PI / 2 + i / (m.P ? 10 : 6) * Math.PI * 2; prof.push([R + Math.cos(a) * t * 0.9, t + Math.sin(a) * t]); }
  m.em(() => m.torno(prof, 16, mat('borracha', '#ffffff', 0.5)), 0, pe ? R + t * 0.9 : 0, pe ? -t : 0, 0, pe ? Math.PI / 2 : 0);
});
def('mangueira', { comodo: 'quintal', apoio: 'parede', alturaSugerida: 0.9, tri: [260, 40], quebra: 'tecido', nvar: 2 }, (m, r) => {
  const c = mat('liso', pick(r, ['#3a8a3a', '#e8a020']), 0.3);
  m.em(() => m.caixa(0.06, 0.04, 0.12, metal('#5a5a5a'), { ch: 0 }), 0, 0.3, 0.06);
  for (let k = 0; k < (m.P ? 3 : 1); k++) { const prof = []; for (let i = 0; i <= 4; i++) { const a = i / 4 * Math.PI * 2; prof.push([0.17 + Math.cos(a) * 0.012, Math.sin(a) * 0.012]); }
    m.em(() => m.torno(prof, 12, c), 0, 0.15 - k * 0.012, 0.06 + k * 0.025, 0, Math.PI / 2 + 0.1); }
});
def('lixeira', { comodo: 'quintal', colide: 'sensor', hp: 15, quebra: 'plastico', tri: [140, 30], nvar: 4, meshy: 'lixeira_casa', meshyM: true }, (m, r) => {
  const c = mat('liso', pick(r, ['#2a6a3a', '#5a5a5a', '#2a4a8a', '#c87020']), 0.6);
  m.em(() => { m.escala(1, 1, 1.15); m.cil(0.22, 0.26, 0.82, 12, c, { topo: false }); m.em(() => m.cil(0.28, 0.28, 0.05, 12, c), 0, 0.82, 0); }, 0, 0.02, 0);
  if (m.P) for (const s of [-1, 1]) m.em(() => m.cil(0.06, 0.06, 0.04, 8, mat('borracha', '#ffffff', 0.2)), s * 0.18, 0.06, -0.24, 0, 0, Math.PI / 2);
});
function proxyBicicleta(m) { // M / sem modelo: 2 rodas (toro) + quadro em tubos
  const pn = mat('borracha', '#ffffff', 0.4), q = mat('pintado', '#8a2a24', 0.5), R = 0.33, prof = [];
  for (let i = 0; i <= 6; i++) { const a = i / 6 * Math.PI * 2; prof.push([R + Math.cos(a) * 0.025, Math.sin(a) * 0.025]); }
  for (const x of [-0.55, 0.55]) m.em(() => m.torno(prof, 16, pn), x, R + 0.025, 0, 0, Math.PI / 2);
  const A = [-0.55, 0.36, 0], B = [0.55, 0.36, 0], S = [-0.2, 0.85, 0], G = [0.42, 0.95, 0], C = [-0.05, 0.36, 0];
  m.tubo(A, S, 0.018, 5, q); m.tubo(S, G, 0.018, 5, q); m.tubo(C, S, 0.018, 5, q); m.tubo(C, G, 0.018, 5, q); m.tubo(B, G, 0.016, 5, q); m.tubo(A, C, 0.016, 5, q);
  m.tubo([0.42, 0.95, -0.25], [0.42, 0.98, 0.25], 0.012, 5, metal('#888888')); m.em(() => m.caixa(0.22, 0.05, 0.12, mat('liso', '#1a1a1a', 0.3)), -0.22, 0.86, 0);
}
function proxyCarrinho(m) {
  const c = metal('#8a8a88'), w = mat('madeira', '#c8b8a0', 1.2, { rot: true });
  m.em(() => m.caixa(0.65, 0.25, 0.55, c, { ch: 0.02 }), 0.15, 0.32, 0, 0, 0, -0.08);
  for (const s of [-1, 1]) m.tubo([-0.7, 0.55, s * 0.24], [0.45, 0.32, s * 0.2], 0.018, 5, w);
  m.em(() => m.cil(0.18, 0.18, 0.08, 10, mat('borracha', '#ffffff', 0.3), { base: true }), 0.55, 0.18, -0.04, 0, Math.PI / 2);
  for (const s of [-1, 1]) m.tubo([-0.15, 0.32, s * 0.2], [-0.2, 0, s * 0.22], 0.015, 4, c);
}
function proxyPlanta(m, r, alta) {
  if (alta) { m.cil(0.09, 0.06, 1.3, 8, mat('folha', '#a8b880', 0.6), { topo: false });
    for (let i = 0; i < 6; i++) m.em(() => m.folha(1.0, 0.36, mat('folha', '#ffffff', 1), { curva: 0.45, dobra: 0.15 }), 0, 1.25 + r() * 0.1, 0, i * 1.05 + r() * 0.3, 0, 0.5); }
  else vasoComPlanta(m, r, 'terracota', 0.3, 7);
}
def('bicicleta', { comodo: 'quintal', colide: 'sensor', hp: 20, quebra: 'metal', tri: [1800, 200], nvar: 1, modelo: true }, (m) => { if (!m.P || !m.modelo('bicicleta')) proxyBicicleta(m); });
def('carrinho_mao', { comodo: 'quintal', colide: 'sensor', hp: 30, quebra: 'metal', tri: [1600, 150], nvar: 1, modelo: true }, (m) => { if (!m.P || !m.modelo('carrinho_mao')) proxyCarrinho(m); });
def('costela_adao', { comodo: 'quintal', colide: 'sensor', hp: 10, quebra: 'louca', tri: [2000, 200], nvar: 1, modelo: true }, (m, r) => { if (!m.P || !m.modelo('costela_adao')) proxyPlanta(m, r, false); });
def('bananeira', { comodo: 'quintal', colide: 'sensor', hp: 20, quebra: 'tecido', tri: [1800, 200], nvar: 1, modelo: true }, (m, r) => { if (!m.P || !m.modelo('bananeira')) proxyPlanta(m, r, true); });

// ---------- QUINTAL (Etapa 5, equipe E4: quintal.js) — muro de divisa, piso de cimento/lajota, tufo de grama, piscininha,
// árvore frutífera e folha de portão. Todas paramétricas com poucas opções (medidas arredondadas por quem chama: cache pequeno).
const P_MURO = ['#e4dfd3', '#d8cdb8', '#c9c4ba', '#e8d8a8', '#c8d0c0', '#e0c0a8'];
def('muro_divisa', { comodo: 'quintal', colide: 'sim', hp: 50, quebra: 'alvenaria', tri: [200, 50], nvar: 4 }, (m, r, o) => {
  const P = m.P, L = o.comp || 2.4, e = o.estilo || 'reboco', v = o.variante ?? 0;
  if (e === 'madeira') { // cerca de tábuas verticais (algumas faltando, alturas desencontradas), 2 travessas e mourões nas pontas
    const H = o.alt || 1.5, mt = mat('madeira', pick(r, ['#c8b090', '#a89070', '#d8c8a8', '#8a7a68']), 1.2, { rot: true });
    for (const s of [-1, 1]) m.em(() => m.caixa(0.1, H + 0.08, 0.1, mt, { ch: 0.008, lasca: 0.5 }), s * (L / 2 - 0.05), 0, 0);
    for (const y of [0.25, H - 0.3]) m.em(() => m.caixa(L - 0.1, 0.08, 0.04, mt, { ch: P ? 0.006 : 0 }), 0, y, -0.04);
    if (P) { const n = Math.max(3, Math.round((L - 0.1) / 0.2)), w = (L - 0.1) / n;
      for (let i = 0; i < n; i++) { if (r() < 0.07) continue; const h = H - 0.06 + (r() - 0.5) * 0.08;
        m.em(() => m.caixa(w - 0.02, h, 0.022, mt, { ch: 0 }), -L / 2 + 0.05 + (i + 0.5) * w, 0.03, 0, 0, 0, (r() - 0.5) * 0.03); } }
    else m.em(() => m.caixa(L - 0.1, H - 0.06, 0.022, mt), 0, 0.03, 0);
    m.col(0, H / 2, -0.01, L, H, 0.1); return;
  }
  if (e === 'tela') { // alambrado: mureta de 30 cm, postes de cano e tela (textura de grade em placas de 0,4 m, dos dois lados)
    const H = o.alt || 1.6, cano = metal('#8a8a84'), base = mat('cimento', '#b0aaa0', 0.8);
    m.caixa(L, 0.3, 0.15, base, { ch: P ? 0.01 : 0, lasca: 0.4, cru: '#8a857c' });
    for (const s of [-1, 1]) m.em(() => m.cil(0.03, 0.03, H, 6, cano), s * (L / 2 - 0.05), 0.3, 0);
    m.tubo([-L / 2 + 0.05, H + 0.28, 0], [L / 2 - 0.05, H + 0.28, 0], 0.018, 5, cano);
    // QA da prévia: no nível M a tela some (só mureta, postes e cano de cima); a placa 'grade' é escura e opaca (sem alfa, material sem
    // alphaTest) e de longe virava uma faixa quase preta, como o portão. Perto (P) continua a tela em placas.
    if (P) { const nt = Math.max(1, Math.round((L - 0.1) / 0.4)), nh = Math.max(1, Math.round((H - 0.05) / 0.4)), tw = (L - 0.1) / nt, th = (H - 0.05) / nh;
      for (let i = 0; i < nt; i++) for (let j = 0; j < nh; j++) m.em(() => m.placa(tw, th, fit('grade', '#d0d0c8'), { duplo: true }), -L / 2 + 0.05 + (i + 0.5) * tw, 0.32 + j * th, 0); }
    m.col(0, (H + 0.3) / 2, 0, L, H + 0.3, 0.15); return;
  }
  // alvenaria: rebocada (cor da divisa), tijolo à vista ou bloco de cimento; pilares nas pontas, chapim, reboco caído com tijolo
  const H = o.alt || 1.8, T = 0.15;
  const corpo = e === 'tijolo' ? mat('tijolo', '#ffffff', 0.9) : e === 'bloco' ? mat('cimento', '#a8a49a', 0.8) : mat('cimento', o.cor || pick(r, P_MURO), 1.1);
  const ch = mat('cimento', '#b8b2a6', 0.8);
  m.caixa(P ? L - 0.2 : L, H, T, corpo, { ch: 0.01, lasca: 0.5, cru: '#8a5a40' });
  if (P) for (const s of [-1, 1]) m.em(() => m.caixa(0.22, H + 0.05, 0.22, corpo, { ch: 0.012, lasca: 0.6, cru: '#8a5a40' }), s * (L / 2 - 0.11), 0, 0);
  const quebrado = v === 3 && P; // um trecho com o topo quebrado (chapim faltando)
  m.em(() => m.caixa((quebrado ? 0.55 : 1) * (L - 0.2), 0.05, T + 0.05, ch, { ch: 0.008, lasca: 0.4 }), quebrado ? -0.225 * (L - 0.2) : 0, H, 0);
  if (P && e === 'reboco') { // reboco caído (tijolo à mostra, 6 mm à frente da face) e mancha de umidade embaixo, nos dois lados
    for (const lado of [1, -1]) { const n = r() < 0.6 ? 1 + Math.floor(r() * 2) : 0;
      for (let i = 0; i < n; i++) { const w = 0.25 + r() * 0.45, h = 0.15 + r() * 0.35, x = (r() - 0.5) * (L - 0.9), y = 0.2 + r() * (H - h - 0.4);
        m.em(() => m.placa(w, h, mat('tijolo', '#ffffff', 0.9)), x, y, lado * (T / 2 + 0.004), lado < 0 ? Math.PI : 0); }
      m.em(() => m.placa(L - 0.3, 0.22 + r() * 0.15, mat('cimento', '#6a6458', 1)), 0, 0.02, lado * (T / 2 + 0.002), lado < 0 ? Math.PI : 0); }
  }
  m.col(0, H / 2, 0, L, H, T + 0.04);
});
CAT.muro_divisa.nvar = 4;
def('placa_cimento', { comodo: 'quintal', tri: [44, 10], nvar: 4 }, (m, r, o) => { // calçada/caminho (cimento) ou lajota; trinca = peça rachada em 2
  const P = m.P, w = o.w || 1, d = o.d || 1, e = o.estilo || 'cimento', h = 0.035, v = o.variante ?? 0;
  if (e !== 'cimento') { // lajota cerâmica (vermelha) ou de concreto (cinza): peças de 0,5 m com junta de 1 cm
    const mt = e === 'lajota' ? mat('terracota', pick(r, ['#ffffff', '#f0d8c8', '#e0c0b0']), 0.6) : mat('cimento', pick(r, ['#9a968e', '#a8a49a', '#8a867e']), 0.6);
    if (!P) { m.caixa(w, h - 0.005, d, mt, { sem: 'b' }); return; }
    const nx = Math.max(1, Math.round(w / 0.5)), nz = Math.max(1, Math.round(d / 0.5)), tw = w / nx, td = d / nz;
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { if (v === 3 && i === 0 && j === nz - 1) continue; // uma faltando
      m.em(() => m.caixa(tw - 0.012, h - 0.004 + (r() - 0.5) * 0.004, td - 0.012, mt, { sem: 'b' }), -w / 2 + (i + 0.5) * tw, 0, -d / 2 + (j + 0.5) * td, (r() - 0.5) * 0.02); }
    return;
  }
  const mt = mat('cimento', pick(r, ['#c8c2b6', '#b8b2a6', '#d0cabc', '#a8a296']), 0.9);
  if (P && v === 2) { // trincada: dois pedaços com 2 mm de desnível
    const a = (r() - 0.5) * 0.6 * w, b2 = (r() - 0.5) * 0.6 * w;
    m.prisma([[-w / 2, -d / 2], [a - 0.004, -d / 2], [b2 - 0.004, d / 2], [-w / 2, d / 2]], h, mt, { semBase: true });
    m.prisma([[a + 0.004, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [b2 + 0.004, d / 2]], h - 0.003, mt, { semBase: true }); return;
  }
  m.caixa(w, h, d, mt, { sem: 'b', ch: P ? 0.006 : 0 });
});
def('tufo', { comodo: 'quintal', tri: [16, 16], nvar: 6 }, (m, r) => { // tufo de capim: lâminas finas dos dois lados
  const c = lin(pick(r, ['#6a8a3a', '#7a9a48', '#5a7a32', '#8a9a50'])), n = 5 + Math.floor(r() * 3);
  for (let i = 0; i < n; i++) { const a = r() * Math.PI * 2, L = 0.18 + r() * 0.22, inc = 0.2 + r() * 0.5, w = 0.02 + r() * 0.015, ca = Math.cos(a), sa = Math.sin(a);
    const b0 = [-w * sa, 0, -w * ca], b1 = [w * sa, 0, w * ca], t = [ca * Math.sin(inc) * L, Math.cos(inc) * L, -sa * Math.sin(inc) * L];
    const u0 = Malha.uvReg('folha', 0.3, 0.1), u1 = Malha.uvReg('folha', 0.4, 0.1), u2 = Malha.uvReg('folha', 0.35, 0.9);
    m.tri(b0, b1, t, u0, u1, u2, c); m.tri(b1, b0, t, u1, u0, u2, mul(c, 0.8)); }
});
def('piscininha', { comodo: 'quintal', colide: 'sensor', hp: 10, quebra: 'plastico', tri: [420, 90], nvar: 4 }, (m, r) => { // piscina inflável
  const P = m.P, R = 0.75 + r() * 0.25, t = 0.1, cores = pick(r, [['#3a7ac8', '#e8e0d0'], ['#e86aa0', '#f0e8e0'], ['#40a0c0', '#f0c040'], ['#5a9a48', '#e8e0d0']]);
  m.cil(R, R, 0.006, 16, mat('liso', cores[0], 0.5));
  const prof = []; const k = P ? 8 : 4; for (let i = 0; i <= k; i++) { const a = -Math.PI / 2 + i / k * Math.PI * 2; prof.push([R - t + Math.cos(a) * t, t + Math.sin(a) * t]); }
  for (let j = 0; j < 2; j++) m.em(() => m.torno(prof, 16, mat('liso', cores[j], 0.5)), 0, j * 0.19, 0);
  m.em(() => m.cil(R - 0.08, R - 0.08, 0.005, 16, mat('liso', pick(r, ['#78b8d0', '#6aa8c0', '#8ab0a0']), 0.3)), 0, 0.2 + r() * 0.08, 0);
});
def('arvore_frutifera', { comodo: 'quintal', colide: 'sim', hp: 60, quebra: 'madeira', tri: [620, 130], nvar: 4 }, (m, r, o) => {
  // 0 mangueira (copa escura e densa, mangas), 1 goiabeira (copa clara, goiabas), 2 laranjeira (copa redonda, laranjas), 3 jabuticabeira (frutas no tronco)
  const P = m.P, v = o.variante ?? 0, casca = mat('madeira_esc', ['#8a7a6a', '#a8987a', '#7a6a58', '#b0a090'][v], 1.2, { rot: true });
  const Ht = [1.5, 1.2, 1.1, 0.9][v] + r() * 0.3, folha = mat('folha', ['#486a30', '#7aa050', '#3a6a2a', '#5a7a3a'][v], 1), fruta = ['#e8a030', '#c8d070', '#f08a20', '#2a1430'][v];
  m.cil(0.13, 0.09, Ht, 7, casca, { topo: false });
  const copa = []; const nb = P ? 4 + (v === 0 ? 1 : 0) : 2;
  for (let i = 0; i < nb; i++) { const a = i / nb * Math.PI * 2 + r() * 0.6, d = i === 0 ? 0 : 0.45 + r() * 0.35, y = Ht + 0.4 + r() * 0.5, s = (v === 0 ? 0.95 : 0.8) + r() * 0.3;
    copa.push([Math.cos(a) * d, y, Math.sin(a) * d, s]);
    if (P && d > 0) m.tubo([0, Ht - 0.1, 0], [Math.cos(a) * d * 0.8, y - 0.2, Math.sin(a) * d * 0.8], 0.05, 5, casca); }
  const esfera = []; const nr = P ? 6 : 4; for (let i = 0; i <= nr; i++) { const a = -Math.PI / 2 + i / nr * Math.PI; esfera.push([Math.cos(a) * (1 + (i % 2 ? 0.06 : 0)), Math.sin(a) * 0.8]); }
  for (const [x, y, z, s] of copa) m.em(() => { m.escala(s, s, s); m.torno(esfera, P ? 9 : 6, folha, { facetado: true }); }, x, y, z, r() * 3);
  if (P) { const nf = v === 3 ? 22 : 12; // frutas (caixinhas giradas; a jabuticaba fica grudada no tronco)
    for (let i = 0; i < nf; i++) { const a = r() * Math.PI * 2;
      if (v === 3) { const y = 0.3 + r() * (Ht - 0.3); m.em(() => m.caixa(0.035, 0.035, 0.035, mat('liso', fruta, 0.1), { ch: 0 }), Math.cos(a) * 0.12, y, Math.sin(a) * 0.12, r() * 3, r()); continue; }
      const [x, y, z, s] = copa[Math.floor(r() * copa.length)], el = (r() - 0.7) * 1.2;
      m.em(() => m.caixa(0.08, 0.09, 0.08, mat('liso', fruta, 0.1), { ch: 0 }), x + Math.cos(a) * Math.cos(el) * s * 0.98, y + Math.sin(el) * s * 0.8 - 0.04, z + Math.sin(a) * Math.cos(el) * s * 0.98, r() * 3, r()); } }
  m.col(0, Ht / 2, 0, 0.3, Ht, 0.3);
});
def('portao', { comodo: 'quintal', colide: 'sensor', hp: 40, quebra: 'metal', tri: [240, 60], nvar: 4 }, (m, r, o) => { // folha de portão de ferro (grade), base no chão
  const P = m.P, L = o.larg || 1.2, H = 1.65, c = mat('pintado', pick(r, ['#2a3a2a', '#1e1e1e', '#e8e4dc', '#5a3a28']), 0.8);
  for (const y of [0.06, H - 0.04, H * 0.5]) m.em(() => m.caixa(L, 0.04, 0.04, c, { ch: 0 }), 0, y, 0);
  for (const s of [-1, 1]) m.em(() => m.caixa(0.05, H, 0.05, c, { ch: 0 }), s * (L / 2 - 0.025), 0.02, 0);
  if (P) { const n = Math.max(3, Math.round(L / 0.12)); for (let i = 1; i < n; i++) m.em(() => m.caixa(0.018, H - 0.1, 0.018, c, { ch: 0, sem: 'tb' }), -L / 2 + i * L / n, 0.08, 0); }
  // nível M: barras grossas em menor número (antes: placa opaca com o ladrilho 'grade' escuro → retângulo preto no Leve, que usa M
  // a partir de 7 m; o ladrilho não tem alfa e o material do interior não tem alphaTest)
  else { const n = Math.max(3, Math.round(L / 0.24)); for (let i = 1; i < n; i++) m.em(() => m.caixa(0.03, H - 0.1, 0.03, c, { ch: 0, sem: 'tb' }), -L / 2 + i * L / n, 0.08, 0); }
});

// Cidade parte 2 (pedido G): comida estragada de decoração (sem colisão, não pega, não quebra sozinha; some com o móvel de baixo)
def('pipoca', { comodo: 'cozinha', apoio: 'movel', colide: 'nao', tri: [300, 16], nvar: 1, meshy: 'comida_pipoca', meshyCaixa: false }, (m) => {
  m.cil(0.13, 0.15, 0.1, 12, mat('liso', '#c8402a', 0.3), { topo: false }); m.em(() => m.cil(0.135, 0.12, 0.04, 10, mat('liso', '#d8c890', 0.3)), 0, 0.09, 0); });
def('refri', { comodo: 'cozinha', apoio: 'movel', colide: 'nao', tri: [120, 10], nvar: 1, meshy: 'comida_refri', meshyCaixa: false }, (m) => {
  m.cil(0.033, 0.033, 0.122, 10, metal('#9a9a9a')); m.em(() => m.cil(0.0335, 0.0335, 0.06, 10, mat('liso', '#4a2418', 0.3), { topo: false }), 0, 0.03, 0); });
def('prato_comida', { comodo: 'cozinha', apoio: 'movel', colide: 'nao', tri: [220, 12], nvar: 1, meshy: 'comida_prato', meshyCaixa: false }, (m) => {
  m.cil(0.13, 0.1, 0.02, 14, mat('liso', '#eeeeea', 0.3)); m.em(() => m.cil(0.09, 0.07, 0.015, 10, mat('liso', '#d8ccb0', 0.3)), 0.02, 0.018, 0); m.em(() => m.cil(0.05, 0.04, 0.016, 8, mat('liso', '#3a2418', 0.3)), -0.04, 0.019, 0.02); });

export const CATALOGO = CAT;
export const TIPOS = Object.keys(CAT);

// ------------------------------------------------------------------ gerar / cache / fusão
// Cache de peças. D0 (memória): com teto em bytes (tetoCache), o cache vira LRU — a peça menos usada sai e, se voltar a ser pedida,
// é gerada de novo IGUAL (geração determinística pela semente; o kit_node confere "mesma peça 2×, cache limpo"). Sem teto (Node,
// ferramentas) nada sai, como antes. No QA2 do Leve o cache sem teto chegava a 434 peças / 7,2 MB.
const CACHE = new Map(), CST = { bytes: 0, teto: Infinity, geradas: 0, acertos: 0, despejadas: 0, regeradas: 0 }, SAIRAM = new Set();
const bytesPeca = (p) => p ? p.pos.byteLength + p.nor.byteLength + p.uv.byteLength + p.cor.byteLength : 0;
function tirarDoCache(k) { const p = CACHE.get(k); CST.bytes -= bytesPeca(p); CACHE.delete(k); }
function podarCache(manter) { if (SAIRAM.size > 20000) SAIRAM.clear(); // só para contar regerações
  for (const k of CACHE.keys()) { if (CST.bytes <= CST.teto) break; if (k === manter) continue; tirarDoCache(k); SAIRAM.add(k); CST.despejadas++; } }
export function tetoCache(bytes) { CST.teto = bytes > 0 ? bytes : Infinity; podarCache(null); }
export function gerarPeca(tipo, variante = 0, nivel = 'P', opcoes = {}) {
  const d = CAT[tipo]; if (!d) throw new Error('kit: tipo desconhecido ' + tipo);
  variante = ((variante % d.nvar) + d.nvar) % d.nvar;
  const chave = tipo + '|' + variante + '|' + nivel + '|' + JSON.stringify(opcoes);
  if (CACHE.has(chave)) { const pc = CACHE.get(chave); CST.acertos++; if (CST.teto !== Infinity) { CACHE.delete(chave); CACHE.set(chave, pc); } return pc; } // LRU: vai para o fim
  const r = rng(hash(KIT_SEED ^ hashStr(tipo), variante));
  const m = new Malha(nivel === 'P', r);
  m.saque = opcoes.saque ?? (variante % 3 === 2 ? 0.45 : 0.08); // 1 variante em 3 = casa saqueada
  const ok = d.fn(m, r, { ...opcoes, variante });
  let caixaProc = null;
  if (d.meshy && (nivel === 'P' || d.meshyM) && MODELOS_DADOS[d.meshy] && m.p.length) caixaProc = encaixaModelo(m, d);
  const n = m.p.length / 3; if (!n) return null;
  const pos = new Float32Array(m.p), nor = new Float32Array(m.n), uv = new Float32Array(m.uv), cor = new Float32Array(m.c);
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
  for (let i = 0; i < pos.length; i += 3) { x0 = Math.min(x0, pos[i]); x1 = Math.max(x1, pos[i]); y0 = Math.min(y0, pos[i + 1]); y1 = Math.max(y1, pos[i + 1]); z0 = Math.min(z0, pos[i + 2]); z1 = Math.max(z1, pos[i + 2]); }
  // desgaste: base mais suja (peças de chão/quintal), ruído leve por vértice (determinístico pela posição)
  const suja = d.apoio === 'chao';
  for (let i = 0; i < n; i++) {
    const y = pos[i * 3 + 1] - y0;
    let f = suja ? 0.74 + 0.26 * Math.min(1, y / 0.14) : 1;
    const hsh = hash(Math.round(pos[i * 3] * 997) ^ Math.round(pos[i * 3 + 2] * 991), Math.round(pos[i * 3 + 1] * 983));
    f *= 0.965 + (hsh % 1000) / 1000 * 0.07;
    cor[i * 3] = Math.min(1, cor[i * 3] * f); cor[i * 3 + 1] = Math.min(1, cor[i * 3 + 1] * f); cor[i * 3 + 2] = Math.min(1, cor[i * 3 + 2] * f);
  }
  const colide = d.colideSe ? (d.colideSe({ ...opcoes, variante }) ? 'sim' : d.colide) : d.colide;
  let colisores = m.cols;
  const cb = m.cb; // colisor padrão = caixa do corpo (sem portas abertas/gavetas puxadas)
  if (colide !== 'nao' && !colisores.length) colisores = [{ x: (cb[0] + cb[3]) / 2, y: (cb[1] + cb[4]) / 2, z: (cb[2] + cb[5]) / 2, sx: cb[3] - cb[0], sy: cb[4] - cb[1], sz: cb[5] - cb[2] }];
  if (colide === 'nao') colisores = [];
  const peca = { tipo, variante, nivel, nvar: d.nvar, comodo: d.comodo, apoio: d.apoio, alturaSugerida: d.alturaSugerida ?? 0,
    colide, hp: d.hp, quebra: d.quebra, pos, nor, uv, cor, vertices: n, tri: n / 3, orcamento: d.tri,
    caixa: caixaProc || { x0, y0, z0, x1, y1, z1 }, colisores, extra: m.extra || null, meshy: caixaProc ? d.meshy : null };
  CACHE.set(chave, peca); CST.bytes += bytesPeca(peca); CST.geradas++; if (SAIRAM.has(chave)) { CST.regeradas++; SAIRAM.delete(chave); }
  if (CST.bytes > CST.teto) podarCache(chave);
  return peca;
}
export function limparCache() { CACHE.clear(); CST.bytes = 0; SAIRAM.clear(); }
// D0 (memória): quantas peças estão no cache e quantos bytes de vértice elas guardam (teste e DIAG; não muda nada)
export function infoCache() { let bytes = 0; for (const p of CACHE.values()) bytes += bytesPeca(p);
  return { pecas: CACHE.size, bytes, teto: CST.teto, geradas: CST.geradas, acertos: CST.acertos, despejadas: CST.despejadas, regeradas: CST.regeradas }; }

// copia a peça para buffers pré-alocados (fusão por casa/setor sem alocar): t = {x, y, z, ry, s}; devolve o novo deslocamento
export function copiarPeca(peca, dst, desl, t = {}) {
  const c = Math.cos(t.ry || 0), s = Math.sin(t.ry || 0), k = t.s || 1, X = t.x || 0, Y = t.y || 0, Z = t.z || 0;
  const { pos, nor, uv, cor } = peca, n = peca.vertices;
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = (desl + i) * 3, px = pos[a] * k, pz = pos[a + 2] * k;
    dst.pos[b] = px * c + pz * s + X; dst.pos[b + 1] = pos[a + 1] * k + Y; dst.pos[b + 2] = -px * s + pz * c + Z;
    dst.nor[b] = nor[a] * c + nor[a + 2] * s; dst.nor[b + 1] = nor[a + 1]; dst.nor[b + 2] = -nor[a] * s + nor[a + 2] * c;
    dst.cor[b] = cor[a]; dst.cor[b + 1] = cor[a + 1]; dst.cor[b + 2] = cor[a + 2];
    dst.uv[(desl + i) * 2] = uv[i * 2]; dst.uv[(desl + i) * 2 + 1] = uv[i * 2 + 1];
  }
  return desl + n;
}
// colisores da peça no mundo (caixas alinhadas à peça: devolve centro, meias-medidas e giro em y)
export function colisoresNoMundo(peca, t = {}) {
  const c = Math.cos(t.ry || 0), s = Math.sin(t.ry || 0), k = t.s || 1;
  return peca.colisores.map(b => ({ x: (b.x * c + b.z * s) * k + (t.x || 0), y: b.y * k + (t.y || 0), z: (-b.x * s + b.z * c) * k + (t.z || 0), hx: b.sx * k / 2, hy: b.sy * k / 2, hz: b.sz * k / 2, ry: t.ry || 0 }));
}

// ------------------------------------------------------------------ three.js (só no navegador; THREE vem de quem chama)
export function paraGeometria(THREE, p) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(p.uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(p.cor, 3));
  g.computeBoundingSphere(); return g;
}
// atlas: desenha as 4 folhas no canvas (Leve 1024, Médio/Alto 2048)
export function montarAtlas(imgs, tam, doc = globalThis.document) {
  const cv = doc.createElement('canvas'); cv.width = cv.height = tam; const g = cv.getContext('2d'); const k = tam / ATLAS_LOGICO;
  g.fillStyle = '#808080'; g.fillRect(0, 0, tam, tam);
  ATLAS_ARQUIVOS.forEach((f, i) => { if (imgs[i]) g.drawImage(imgs[i], f.x * k, f.y * k, f.w * k, f.h * k); });
  return cv;
}
export function texturaAtlas(THREE, canvas, aniso = 4) {
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t;
}
// 1 material para todo o interior: Leve = Lambert; Médio/Alto = Standard (sem normal map nesta peça; o detalhe 3D é geometria)
export function materialInterior(THREE, mapa, nivelQ = 0) {
  const o = { map: mapa, vertexColors: true };
  return nivelQ >= 1 ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.82, metalness: 0.0 }) : new THREE.MeshLambertMaterial(o);
}

// ------------------------------------------------------------------ modelos Meshy (.glb.txt = GLB base64 sem imagem)
const MODELOS_DADOS = {};
// Parte 2: troca o desenho procedural pelo modelo, esticado para a caixa do corpo procedural (cb: sem porta aberta/gaveta puxada),
// com a frente em +z. Pegada, colisores e caixa de posicionamento continuam os do procedural (mobília e quintais não mudam de lugar).
// meshyMinX: só se a peça for larga o bastante (cama de solteiro fica procedural); meshyCaixa false = medida real do modelo (comida).
function encaixaModelo(m, d) {
  const M = MODELOS_DADOS[d.meshy], cb = m.cb;
  let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const p = m.p;
  for (let i = 0; i < p.length; i += 3) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]); }
  if (d.meshyMinX && cb[3] - cb[0] < d.meshyMinX) return null;
  const caixa = { x0, y0, z0, x1, y1, z1 };
  let a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9]; const q = M.pos;
  for (let i = 0; i < q.length; i += 3) for (let k = 0; k < 3; k++) { a[k] = Math.min(a[k], q[i + k]); b[k] = Math.max(b[k], q[i + k]); }
  const s = d.meshyCaixa === false ? [1, 1, 1] : [0, 1, 2].map(k => (cb[k + 3] - cb[k]) / Math.max(1e-4, b[k] - a[k]));
  const o = d.meshyCaixa === false ? [-(a[0] + b[0]) / 2, -a[1], -(a[2] + b[2]) / 2] : [0, 1, 2].map(k => cb[k] - a[k] * s[k]);
  m.p = []; m.n = []; m.uv = []; m.c = [];
  for (let i = 0; i < q.length; i += 3) {
    m.p.push(q[i] * s[0] + o[0], q[i + 1] * s[1] + o[1], q[i + 2] * s[2] + o[2]);
    let nx = M.nor[i] / s[0], ny = M.nor[i + 1] / s[1], nz = M.nor[i + 2] / s[2]; const l = Math.hypot(nx, ny, nz) || 1; m.n.push(nx / l, ny / l, nz / l);
    m.uv.push(M.uv[i / 3 * 2], M.uv[i / 3 * 2 + 1]); m.c.push(1, 1, 1);
  }
  if (d.meshyCaixa === false) { let X0 = 1e9, Y0 = 1e9, Z0 = 1e9, X1 = -1e9, Y1 = -1e9, Z1 = -1e9; for (let i = 0; i < m.p.length; i += 3) { X0 = Math.min(X0, m.p[i]); X1 = Math.max(X1, m.p[i]); Y0 = Math.min(Y0, m.p[i + 1]); Y1 = Math.max(Y1, m.p[i + 1]); Z0 = Math.min(Z0, m.p[i + 2]); Z1 = Math.max(Z1, m.p[i + 2]); } return { x0: X0, y0: Y0, z0: Z0, x1: X1, y1: Y1, z1: Z1 }; }
  return caixa;
}
export function registrarModeloGLB(nome, buf) {
  const dv = new DataView(buf); if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('kit: não é GLB ' + nome);
  const jl = dv.getUint32(12, true); const j = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jl)));
  const binOff = 20 + jl + 8;
  const acc = (i) => { const a = j.accessors[i], bv = j.bufferViews[a.bufferView], n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType];
    return new T(buf.slice(binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), binOff + (bv.byteOffset || 0) + (a.byteOffset || 0) + a.count * n * T.BYTES_PER_ELEMENT)); };
  const pr = j.meshes[0].primitives[0], P = acc(pr.attributes.POSITION), N = acc(pr.attributes.NORMAL), U = acc(pr.attributes.TEXCOORD_0), I = acc(pr.indices);
  const pos = new Float32Array(I.length * 3), nor = new Float32Array(I.length * 3), uv = new Float32Array(I.length * 2);
  for (let k = 0; k < I.length; k++) { const v = I[k]; pos.set(P.subarray(v * 3, v * 3 + 3), k * 3); nor.set(N.subarray(v * 3, v * 3 + 3), k * 3); uv.set(U.subarray(v * 2, v * 2 + 2), k * 2); }
  MODELOS_DADOS[nome] = { pos, nor, uv, tri: I.length / 3 };
  const tipos = new Set([nome, ...Object.values(CAT).filter(d => d.meshy === nome).map(d => d.tipo)]);
  for (const k of [...CACHE.keys()]) if (tipos.has(k.slice(0, k.indexOf('|')))) tirarDoCache(k);
  return MODELOS_DADOS[nome];
}
export function base64ParaBuffer(txt) {
  const s = typeof atob === 'function' ? atob(txt.trim()) : Buffer.from(txt.trim(), 'base64').toString('binary');
  const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer;
}
// lerTexto(caminho) → Promise<string>; ex. no jogo: (c) => fetch(c).then(r => r.text())
export async function carregarModelos(lerTexto, base = 'models/int/', nomes = MODELOS, sufixo = {}) {
  const ok = [];
  for (const n of nomes) { try { registrarModeloGLB(n, base64ParaBuffer(await lerTexto(base + n + (sufixo[n] || '') + '.glb.txt'))); ok.push(n); } catch (e) { /* sem o modelo: peça volta null */ } }
  return ok;
}
// jogo (main.js, antes de montar o mundo): Médio/Alto = móveis + lixeira + comida; Leve = só a lixeira de casa (versão _leve)
export function carregarModelosP2(nivel, lerTexto) {
  return nivel >= 1 ? carregarModelos(lerTexto, 'models/int/', MODELOS_P2) : carregarModelos(lerTexto, 'models/int/', ['lixeira_casa'], { lixeira_casa: '_leve' });
}
export const modeloCarregado = (n) => !!MODELOS_DADOS[n];
