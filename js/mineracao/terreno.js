// mineracao-v1: cavar o chão. O chão vira uma grade de células de 1 m; cada golpe de pá/picareta/marreta tira pedaços da camada de
// cima de uma célula e, quando a camada acaba, a célula afunda 1 m (até 4 m) e o material vai para a mochila.
// - Desenho: o chão, o fundo de fora, ruas, calçadas, capim e manchas recebem um "furo" no shader (descarte do fragmento nas células
//   cavadas: textura de índice por bloco de 16 m + atlas 16×16 por bloco ativo). Paredes e fundo dos buracos: 1 malha por bloco ativo
//   (cores por camada, 1 textura de grão), refeita só no bloco mexido.
// - Física: a caixa gigante do chão (world.js) vira faixas que deixam de fora os blocos ativos; cada bloco ativo tem caixas por
//   coluna (juntadas por altura igual, "greedy"). Jogador e zumbis caem nos buracos de verdade.
// - Regras: nada perto de prédio/piso de casa/praça/água/borda do mapa nem embaixo de objeto fixo; asfalto e calçada só com
//   picareta (ou marreta, mais lenta). Save: sobrev.extras (chave 'mina').
import * as THREE from 'three';
import { encadearShader } from '../shaderutil.js';
import { ITEMS } from '../items.js';

export const CH = 16, MAXP = 4, FUNDO = -6.5;
const NO_WALK = new Set(['motorway', 'trunk', 'motorway_l', 'trunk_link', 'service', 'track', 'pedestrian']); // = roads.js (sem calçada)
const SW = 2.4; // largura da calçada (roads.js)
// material de cada camada: golpes por ferramenta (0 = não dá), o que cai na mochila, cor (paredes/fundo, partículas), som
export const MAT = {
  terra:    { nome: 'Terra',    golpes: { pa: 2, picareta: 3, marreta: 5 }, drop: [['terra', 2]],                 cor: 0x6e4c30, som: 'terra' },
  argila:   { nome: 'Argila',   golpes: { pa: 3, picareta: 2, marreta: 5 }, drop: [['argila', 2]],                cor: 0x8a5233, som: 'argila' },
  areia:    { nome: 'Areia',    golpes: { pa: 1, picareta: 3, marreta: 6 }, drop: [['areia', 2]],                 cor: 0xc4ad7c, som: 'areia' },
  cascalho: { nome: 'Cascalho', golpes: { pa: 3, picareta: 2, marreta: 4 }, drop: [['cascalho', 2]],              cor: 0x7d7770, som: 'cascalho' },
  pedra:    { nome: 'Pedra',    golpes: { pa: 0, picareta: 3, marreta: 5 }, drop: [['pedra', 2]],                 cor: 0x6b6b70, som: 'pedra' },
  asfalto:  { nome: 'Asfalto',  golpes: { pa: 0, picareta: 3, marreta: 5 }, drop: [['cascalho', 1]],              cor: 0x2b2b2d, som: 'pedra' },
  concreto: { nome: 'Calçada',  golpes: { pa: 0, picareta: 4, marreta: 4 }, drop: [['pedra', 1], ['cascalho', 1]], cor: 0x9a968e, som: 'pedra' },
};
// achados raros por camada (sorteio fixo por célula: o mesmo buraco dá sempre o mesmo)
const ACHADOS = {
  terra: [[0.05, 'sucata', 1], [0.025, 'pregos', 4], [0.012, 'municao_38', 3]],
  argila: [[0.03, 'sucata', 1]],
  cascalho: [[0.25, 'pedra', 1]],
  pedra: [[0.22, 'carvao', 2], [0.05, 'sucata', 1]],
  areia: [[0.015, 'sucata', 1]],
  concreto: [[0.2, 'sucata', 1]],
  asfalto: [[0.08, 'sucata', 1]],
};
const hash = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177 | 0; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vnoise(x, z) { // ruído de valor suave (0..1)
  const xi = Math.floor(x), zi = Math.floor(z), fx = x - xi, fz = z - zi, sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(xi, zi, 7), b = hash(xi + 1, zi, 7), c = hash(xi, zi + 1, 7), d = hash(xi + 1, zi + 1, 7);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}
const MOTIVO = { borda: 'Muito perto da borda do mapa.', predio: 'Perto demais de um prédio: pode desabar.', piso: 'Aqui tem piso de casa/praça.',
  agua: 'Água: não dá para cavar aqui.', obst: 'Tem alguma coisa em cima.', fundo: 'Fundo de pedra dura: não passa disso.',
  limite: 'Já tem buraco demais na cidade (limite de desempenho).' };

function texturaGrao() { // grão de terra cinza (multiplica a cor da camada), 64×64 repetida
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), d = x.createImageData(64, 64);
  for (let i = 0; i < 64 * 64; i++) { const px = i % 64, py = (i / 64) | 0; let v = 0.9 + 0.12 * vnoise(px / 5, py / 5) - 0.1 * hash(px, py, 3) + 0.06 * vnoise(px / 13 + 9, py / 13);
    if (hash(px, py, 11) > 0.965) v *= 0.7; const b = Math.max(0, Math.min(255, v * 250)); d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = b; d.data[i * 4 + 3] = 255; }
  x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
}

export class Mina {
  constructor(game) {
    const W = game.world; this.g = game; this.W = W; this.R = W.R; this.rw = W.rw;
    this.chave = 'mina'; this.L = game.Q ? game.Q.level : 0;
    this.MW = W.W; this.MH = W.H; this.NX = Math.ceil(W.W); this.NZ = Math.ceil(W.H);
    this.NCX = Math.ceil(this.NX / CH); this.NCZ = Math.ceil(this.NZ / CH);
    this.MAXC = 48; this.MAXCEL = 1600; // limites de desempenho (blocos com buraco / células cavadas)
    this.prof = new Map();   // célula (iz*NX+ix) → profundidade em camadas (1..4)
    this.sup = new Map();    // célula → superfície ('terra' | 'asfalto' | 'concreto'), guardada na 1ª cavada
    this.blocos = new Map(); // bloco (cz*NCX+cx) → { slot, mesh, cols[] }
    this.prog = null;        // golpes acumulados na célula da vez
    this.stats = { golpes: 0, camadas: 0, recusas: 0, rebuildMs: [], ultimo: null };
    this._avisoT = 0; this._sobe = 0;
    this.corpo = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed());
    this.faixas = [];
    // ---- furo no shader
    this.ind = new Uint8Array(this.NCX * this.NCZ); this.atl = new Uint8Array(CH * this.MAXC * CH);
    this.tInd = new THREE.DataTexture(this.ind, this.NCX, this.NCZ, THREE.RedFormat, THREE.UnsignedByteType);
    this.tAtl = new THREE.DataTexture(this.atl, CH * this.MAXC, CH, THREE.RedFormat, THREE.UnsignedByteType);
    for (const t of [this.tInd, this.tAtl]) { t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true; }
    this.U = { uMinaInd: { value: this.tInd }, uMinaAt: { value: this.tAtl }, uMinaP: { value: new THREE.Vector4(this.MW / 2, this.MH / 2, 0, 0) } };
    this.furados = [];
    const fura = (m, modo) => { if (!m || this.furados.includes(m)) return; try { this._fura(m, modo); this.furados.push(m); } catch (e) { console.warn('mina: sem furo em', m.type, e.message); } };
    fura(W.mats.ground, 'v'); fura(W.outerMesh && W.outerMesh.material, 'v'); fura(W.mats.road, 'v'); fura(W.mats.walk, 'v');
    fura(W.nat && W.nat.matCapim, 'i');
    const ap = game.apoc; if (ap) { fura(ap.matMan, 'v'); fura(ap.matPla, 'v'); }
    // ---- material das paredes/fundo
    const tex = texturaGrao();
    this.mat = this.L >= 1 ? new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 1, metalness: 0 })
      : new THREE.MeshLambertMaterial({ map: tex, vertexColors: true });
    this.matBorda = this.mat;
    // ---- chão do jogador (piso.y) não muda; o limite "não afundar no chão" do player.js usa chaoMin()
  }

  // ------------------------------------------------------------------ shader: descarta o chão em cima das células cavadas
  _fura(m, modo) {
    const U = this.U, NX = this.NX, NZ = this.NZ;
    encadearShader(m, 'mina_furo', (sh) => {
      Object.assign(sh.uniforms, U);
      const pos = modo === 'i' ? 'vec4(0.0, 0.0, 0.0, 1.0)' : 'vec4(transformed, 1.0)';
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vMinaW;')
        .replace('#include <project_vertex>', `#include <project_vertex>
  #ifdef USE_INSTANCING
  vMinaW = (modelMatrix * instanceMatrix * ${pos}).xyz;
  #else
  vMinaW = (modelMatrix * vec4(transformed, 1.0)).xyz;
  #endif`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vMinaW; uniform sampler2D uMinaInd; uniform sampler2D uMinaAt; uniform vec4 uMinaP;')
        .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (uMinaP.z > 0.5 && vMinaW.y > -0.7 && vMinaW.y < 0.5) {
    vec2 mc = vMinaW.xz + uMinaP.xy;
    if (mc.x >= 0.0 && mc.y >= 0.0 && mc.x < ${NX}.0 && mc.y < ${NZ}.0) {
      ivec2 mi = ivec2(floor(mc)); ivec2 mb = mi / ${CH};
      float ms = texelFetch(uMinaInd, mb, 0).r;
      if (ms > 0.0) { int si = int(ms * 255.0 + 0.5) - 1; ivec2 ml = mi - mb * ${CH};
        if (texelFetch(uMinaAt, ivec2(si * ${CH} + ml.x, ml.y), 0).r > 0.5) discard; }
    }
  }`);
      if (!sh.fragmentShader.includes('uMinaAt, ivec2')) throw new Error('sem clipping_planes_fragment');
    });
    m.needsUpdate = true;
  }

  // ------------------------------------------------------------------ grade
  cel(x, z) { const ix = Math.floor(x + this.MW / 2), iz = Math.floor(z + this.MH / 2); return (ix < 0 || iz < 0 || ix >= this.NX || iz >= this.NZ) ? -1 : iz * this.NX + ix; }
  centro(c) { const ix = c % this.NX, iz = (c / this.NX) | 0; return [ix - this.MW / 2 + 0.5, iz - this.MH / 2 + 0.5]; }
  d(c) { return c < 0 ? 0 : (this.prof.get(c) || 0); }
  topo(x, z) { return -this.d(this.cel(x, z)); }
  /** chão mais baixo debaixo de um círculo (o player.js não deixa o corpo passar disso) */
  chaoMin(x, z, r = 0.33) {
    if (!this.prof.size) return 0;
    return Math.min(this.topo(x - r, z - r), this.topo(x + r, z - r), this.topo(x - r, z + r), this.topo(x + r, z + r), this.topo(x, z));
  }

  /** superfície da célula ou motivo de não poder cavar */
  superficie(c) {
    const W = this.W, [x, z] = this.centro(c);
    if (x < -this.MW / 2 + 8 || x > this.MW / 2 - 8 || z < -this.MH / 2 + 8 || z > this.MH / 2 - 8) return { nao: 'borda' };
    const a = 1.9, b = 2.7; // margem: ~2 m livres da borda da célula até a parede do prédio
    const pts = [[x, z], [x - a, z - a], [x + a, z - a], [x - a, z + a], [x + a, z + a], [x, z - b], [x, z + b], [x - b, z], [x + b, z], [x - 1, z], [x + 1, z], [x, z - 1], [x, z + 1]];
    for (const [px, pz] of pts) if (W.insideBuilding(px, pz)) return { nao: 'predio' };
    const piso = this.g.piso; if (piso) for (const [px, pz] of [[x, z], [x - 1.2, z - 1.2], [x + 1.2, z - 1.2], [x - 1.2, z + 1.2], [x + 1.2, z + 1.2]]) if (piso.y(px, pz) > 0.001) return { nao: 'piso' };
    const nat = W.nat; if (nat && nat.naAgua) for (const [px, pz] of [[x, z], [x - 1.2, z - 1.2], [x + 1.2, z - 1.2], [x - 1.2, z + 1.2], [x + 1.2, z + 1.2]]) if (nat.naAgua(px, pz)) return { nao: 'agua' };
    let s = 'terra';
    const r = W.nearestRoad(x, z, 24);
    if (r.i >= 0) { const R0 = W.map.roads[r.i], hw = R0[1] / 2;
      if (r.d < hw + 0.6) s = 'asfalto'; else if (!NO_WALK.has(R0[0]) && r.d < hw + SW + 0.6) s = 'concreto'; }
    return { s };
  }
  /** material da camada k (0 = de cima) da célula c */
  camada(c, k) {
    const s = this.sup.get(c) || 'terra';
    if (k >= MAXP) return 'pedra';
    const [x, z] = this.centro(c), n = vnoise(x / 23, z / 23), costa = Math.max(0, Math.min(1, (x + this.MW / 2) / this.MW)), h = hash(c, k, 5);
    let kk = k;
    if (s !== 'terra') { if (k === 0) return s; if (k === 1) return 'cascalho'; kk = k; } // ruas/calçadas: base de brita, depois o natural
    if (kk === 0) return n + costa * 0.5 + (h - 0.5) * 0.1 > 1.15 ? 'areia' : 'terra';
    if (kk === 1) return n * 0.8 + costa * 0.55 + (h - 0.5) * 0.15 > 0.68 ? 'areia' : 'argila';
    if (kk === 2) return n > 0.58 ? 'cascalho' : (costa + (n - 0.5) * 0.4 > 0.62 ? 'areia' : 'argila');
    return 'pedra';
  }
  /** obstáculo fixo em cima da célula (poste, árvore, banco, carro estacionado é dinâmico e cai) */
  _obstaculo(c) {
    const [x, z] = this.centro(c), R = this.R, sh = new R.Cuboid(0.46, 1.2, 0.46); let achou = false;
    const gb = this.W.groundBody, me = this.corpo;
    this.rw.intersectionsWithShape({ x, y: 1.28, z }, { x: 0, y: 0, z: 0, w: 1 }, sh, () => { achou = true; return false; },
      R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, undefined, undefined,
      (col) => { const p = col.parent(); return !p || (p.handle !== (gb && gb.handle) && p.handle !== me.handle); });
    return achou;
  }

  // ------------------------------------------------------------------ ferramenta / golpe
  /** célula que a mira acerta (anda pelo raio e para quando entra numa coluna de terra) */
  mira(o, f, alcance) {
    for (let t = 0.3; t <= alcance; t += 0.05) {
      const x = o.x + f.x * t, y = o.y + f.y * t, z = o.z + f.z * t, c = this.cel(x, z); if (c < 0) return null;
      if (y <= -this.d(c) + 0.005) return { c, t, p: new THREE.Vector3(x, Math.max(y, -this.d(c)), z) };
    }
    return null;
  }
  /** um golpe de ferramenta no chão: devolve true se acertou o chão */
  golpe(ferr, alcance) {
    const cam = this.g.camera, o = cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const m = this.mira(o, f, alcance); if (!m) return false;
    this.stats.golpes++;
    const c = m.c, d = this.d(c);
    if (d >= MAXP) { this._aviso(MOTIVO.fundo); this._som('pedra', m.p, 0.6); return true; }
    let s = this.sup.get(c);
    if (!s) {
      const r = this.superficie(c); if (r.nao) { this.stats.recusas++; this._aviso(MOTIVO[r.nao]); this._som(r.nao === 'agua' ? 'areia' : 'pedra', m.p, 0.5); return true; }
      if (this._obstaculo(c)) { this.stats.recusas++; this._aviso(MOTIVO.obst); return true; }
      s = r.s;
    }
    const kb = this._bloco(c, false);
    if (!kb && (this.blocos.size >= this.MAXC)) { this._aviso(MOTIVO.limite); return true; }
    if (!this.prof.has(c) && this.prof.size >= this.MAXCEL) { this._aviso(MOTIVO.limite); return true; }
    if (!this.sup.has(c)) this.sup.set(c, s);
    const mat = this.camada(c, d), M = MAT[mat], g = M.golpes[ferr] || 0;
    if (!g) { this._som(mat, m.p, 0.8); this._poeira(m.p, M.cor, d, 3);
      this._aviso(ferr === 'pa' ? `${M.nome}: dura demais para a pá — use a picareta.` : `${M.nome}: não dá com isto.`); return true; }
    if (!this.prog || this.prog.c !== c || this.prog.d !== d) this.prog = { c, d, n: 0 };
    this.prog.n++;
    this._som(mat, m.p, 1); this._poeira(m.p, M.cor, d, 6 + this.prog.n * 2);
    this.g.noise(m.p, mat === 'pedra' || mat === 'asfalto' || mat === 'concreto' ? 26 : 16);
    if (this.prog.n < g) { this.g.hud?.feed?.(`${M.nome} ${'▮'.repeat(this.prog.n)}${'▯'.repeat(g - this.prog.n)}`); return true; }
    this.prog = null;
    this.cavar(c, true);
    this._drop(c, d, mat, m.p);
    return true;
  }
  /** tira 1 camada da célula (true se mudou) */
  cavar(c, refaz = true) {
    const d = this.d(c); if (d >= MAXP) return false;
    if (!this.sup.has(c)) this.sup.set(c, 'terra');
    this.prof.set(c, d + 1); this.stats.camadas++;
    this._bloco(c, true);
    if (refaz) this._refazEm(c);
    return true;
  }
  /** põe 1 camada de volta (aterro) */
  aterrar(c) {
    const d = this.d(c); if (d <= 0) return false;
    if (d === 1) this.prof.delete(c); else this.prof.set(c, d - 1);
    this._refazEm(c); return true;
  }
  _drop(c, d, mat, p) {
    const U = this.g.invUI, lista = MAT[mat].drop.map(([id, n]) => [id, n]);
    for (const [ch, id, n] of ACHADOS[mat] || []) if (hash(c, d, 31 + id.length) < ch && ITEMS[id]) lista.push([id, n]);
    const nomes = [];
    for (const [id, n] of lista) {
      if (!ITEMS[id]) continue; let add = 0;
      if (U && U.inv) add = U._tx(() => U.inv.add(id, n));
      if (add < n && U && U.world) { const P = this.g.player.pos; U.world.spawn(id, n - add, P.x, P.y + 0.3, P.z); }
      nomes.push(`${ITEMS[id].name}${n > 1 ? ' ×' + n : ''}`);
    }
    this.stats.ultimo = { mat, lista };
    this.g.hud?.feed?.('+ ' + nomes.join(', '));
    this.g.sonsInv?.material?.(mat); // som curto de "guardar" (sons_inv.js), se houver
  }
  _aviso(t) { const n = performance.now(); if (n - this._avisoT < 900) return; this._avisoT = n; this.g.toast(t, 1.6); this.stats.ultimoAviso = t; }
  _poeira(p, cor, d, n) {
    const fx = this.g.fx; if (!fx) return;
    if (d === 0 && p.y > -0.05) fx.burst(p, Math.min(14, n), cor, 2.2, 0.35, 1);
    fx.dust(new THREE.Vector3(p.x, p.y + 0.15, p.z), Math.min(10, ((n / 2) | 0) + 2), cor, 0.7);
  }
  _som(mat, p, k = 1) {
    const A = this.g.audio; if (!A || !A.ctx) return;
    const r = 0.85 + Math.random() * 0.3;
    switch (MAT[mat] ? MAT[mat].som : mat) {
      case 'terra': A.noise(0.16, 380 * r, 0.9, 0.42 * k, 'lowpass', 0.004, 0.8); A.tone(0.09, 110 * r, 55, 0.3 * k, 'sine'); break;
      case 'argila': A.noise(0.14, 300 * r, 1.4, 0.4 * k, 'lowpass', 0.004, 0.7); A.tone(0.12, 90 * r, 50, 0.32 * k, 'sine'); break;
      case 'areia': A.noise(0.22, 2600 * r, 0.6, 0.22 * k, 'bandpass', 0.01, 1.3); A.noise(0.12, 500, 1, 0.18 * k, 'lowpass', 0.004, 0.9); break;
      case 'cascalho': A.noise(0.2, 1800 * r, 1.2, 0.34 * k, 'bandpass', 0.003, 1.6); A.noise(0.1, 700, 1, 0.22 * k, 'lowpass', 0.002, 1); break;
      default: A.tone(0.18, 1500 * r, 1150 * r, 0.12 * k, 'triangle'); A.tone(0.12, 2950 * r, 2700 * r, 0.05 * k, 'triangle'); A.noise(0.12, 3200, 1, 0.3 * k, 'highpass', 0.001, 1.4); A.tone(0.08, 160, 70, 0.25 * k, 'sine');
    }
  }

  // ------------------------------------------------------------------ blocos: malha + colisão
  _bloco(c, cria) {
    const ix = c % this.NX, iz = (c / this.NX) | 0, k = ((iz / CH) | 0) * this.NCX + ((ix / CH) | 0);
    let b = this.blocos.get(k); if (b || !cria) return b || null;
    let slot = 0; const usados = new Set([...this.blocos.values()].map(v => v.slot)); while (usados.has(slot)) slot++;
    b = { k, cx: k % this.NCX, cz: (k / this.NCX) | 0, slot, mesh: null, cols: [] };
    this.blocos.set(k, b); this.ind[k] = slot + 1; this.tInd.needsUpdate = true; this.U.uMinaP.value.z = 1;
    this._faixas();
    return b;
  }
  _refazEm(c) { // a célula e as vizinhas (parede do bloco ao lado)
    const t0 = performance.now(), ix = c % this.NX, iz = (c / this.NX) | 0, feitos = new Set();
    for (const [dx, dz] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const jx = ix + dx, jz = iz + dz; if (jx < 0 || jz < 0 || jx >= this.NX || jz >= this.NZ) continue;
      const b = this._bloco(jz * this.NX + jx, false); if (!b || feitos.has(b.k)) continue; feitos.add(b.k); this._refazBloco(b);
    }
    this.stats.rebuildMs.push(+(performance.now() - t0).toFixed(2)); if (this.stats.rebuildMs.length > 40) this.stats.rebuildMs.shift();
  }
  _refazBloco(b) {
    const NX = this.NX, x0 = b.cx * CH, z0 = b.cz * CH, ox = -this.MW / 2, oz = -this.MH / 2;
    // atlas do furo
    for (let lz = 0; lz < CH; lz++) for (let lx = 0; lx < CH; lx++) {
      const ix = x0 + lx, iz = z0 + lz, v = (ix < NX && iz < this.NZ && this.prof.get(iz * NX + ix)) ? 255 : 0;
      this.atl[lz * CH * this.MAXC + b.slot * CH + lx] = v;
    }
    this.tAtl.needsUpdate = true;
    // malha: fundo + paredes + borda de terra remexida
    const P = [], N = [], C = [], UV = [], I = [], col = new THREE.Color();
    const quad = (a, bb, cc, dd, n, cor, uvs) => { const s = P.length / 3; P.push(...a, ...bb, ...cc, ...dd); for (let i = 0; i < 4; i++) N.push(...n);
      for (let i = 0; i < 4; i++) C.push(cor[i * 3], cor[i * 3 + 1], cor[i * 3 + 2]); UV.push(...uvs); I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
    const corDe = (mat, y, extra = 1) => { col.set(MAT[mat].cor); const k = Math.max(0.45, 1 + y * 0.11) * extra; return [col.r * k, col.g * k, col.b * k]; };
    const D = (jx, jz) => (jx < 0 || jz < 0 || jx >= NX || jz >= this.NZ) ? 0 : (this.prof.get(jz * NX + jx) || 0);
    for (let lz = 0; lz < CH; lz++) for (let lx = 0; lx < CH; lx++) {
      const ix = x0 + lx, iz = z0 + lz; if (ix >= NX || iz >= this.NZ) continue;
      const c = iz * NX + ix, d = this.prof.get(c) || 0; if (!d) continue;
      const X = ox + ix, Z = oz + iz, y = -d;
      { const m = this.camada(c, d), a = corDe(m, y, 0.82), v = hash(c, 1, 9) * 0.1 + 0.95, cc = a.map(q => q * v);
        quad([X, y, Z], [X, y, Z + 1], [X + 1, y, Z + 1], [X + 1, y, Z], [0, 1, 0], [...cc, ...cc, ...cc, ...cc], [X / 2, Z / 2, X / 2, (Z + 1) / 2, (X + 1) / 2, (Z + 1) / 2, (X + 1) / 2, Z / 2]); }
      // paredes: vizinho mais raso → a parede é a lateral da coluna do vizinho, camada por camada
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const jx = ix + dx, jz = iz + dz, dn = D(jx, jz); if (dn >= d) continue;
        const cv = (jx < 0 || jz < 0 || jx >= NX || jz >= this.NZ) ? c : jz * NX + jx;
        for (let k = dn; k < d; k++) {
          const yt = -k, yb = -(k + 1), mat = this.camada(cv, k), ct = corDe(mat, yt), cb = corDe(mat, yb, 0.78), n = [-dx, 0, -dz];
          let a, bb, cc, dd, u0, u1;
          if (dx === 1) { a = [X + 1, yb, Z]; bb = [X + 1, yb, Z + 1]; cc = [X + 1, yt, Z + 1]; dd = [X + 1, yt, Z]; u0 = Z; u1 = Z + 1; }
          else if (dx === -1) { a = [X, yb, Z + 1]; bb = [X, yb, Z]; cc = [X, yt, Z]; dd = [X, yt, Z + 1]; u0 = Z + 1; u1 = Z; }
          else if (dz === 1) { a = [X + 1, yb, Z + 1]; bb = [X, yb, Z + 1]; cc = [X, yt, Z + 1]; dd = [X + 1, yt, Z + 1]; u0 = X + 1; u1 = X; }
          else { a = [X, yb, Z]; bb = [X + 1, yb, Z]; cc = [X + 1, yt, Z]; dd = [X, yt, Z]; u0 = X; u1 = X + 1; }
          quad(a, bb, cc, dd, n, [...cb, ...cb, ...ct, ...ct], [u0 / 2, yb / 2, u1 / 2, yb / 2, u1 / 2, yt / 2, u0 / 2, yt / 2]);
          if (k === 0 && dn === 0) { // borda: faixa de terra remexida em volta do buraco, em cima do chão
            const w = 0.28, e = 0.012, cr = corDe('terra', 0, 0.85), cf = corDe('terra', 0, 1.05);
            let p1, p2, p3, p4;
            if (dx === 1) { p1 = [X + 1, e, Z]; p2 = [X + 1, e, Z + 1]; p3 = [X + 1 + w, e, Z + 1]; p4 = [X + 1 + w, e, Z]; }
            else if (dx === -1) { p1 = [X, e, Z + 1]; p2 = [X, e, Z]; p3 = [X - w, e, Z]; p4 = [X - w, e, Z + 1]; }
            else if (dz === 1) { p1 = [X + 1, e, Z + 1]; p2 = [X, e, Z + 1]; p3 = [X, e, Z + 1 + w]; p4 = [X + 1, e, Z + 1 + w]; }
            else { p1 = [X, e, Z]; p2 = [X + 1, e, Z]; p3 = [X + 1, e, Z - w]; p4 = [X, e, Z - w]; }
            quad(p1, p2, p3, p4, [0, 1, 0], [...cr, ...cr, ...cf, ...cf], [p1[0] / 2, p1[2] / 2, p2[0] / 2, p2[2] / 2, p3[0] / 2, p3[2] / 2, p4[0] / 2, p4[2] / 2]);
          }
        }
      }
    }
    if (b.mesh) { this.g.scene.remove(b.mesh); b.mesh.geometry.dispose(); b.mesh = null; }
    if (I.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(UV, 2)); g.setIndex(I);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.name = 'mina:bloco'; m.matrixAutoUpdate = false; m.updateMatrix();
      this.g.scene.add(m); b.mesh = m;
    }
    this._colisao(b);
  }
  _colisao(b) {
    const R = this.R, rw = this.rw, NX = this.NX, x0 = b.cx * CH, z0 = b.cz * CH, ox = -this.MW / 2, oz = -this.MH / 2;
    for (const c of b.cols) rw.removeCollider(c, false); b.cols = [];
    const nx = Math.min(CH, NX - x0), nz = Math.min(CH, this.NZ - z0), top = new Int8Array(CH * CH), vis = new Uint8Array(CH * CH);
    for (let lz = 0; lz < nz; lz++) for (let lx = 0; lx < nx; lx++) top[lz * CH + lx] = this.prof.get((z0 + lz) * NX + x0 + lx) || 0;
    for (let lz = 0; lz < nz; lz++) for (let lx = 0; lx < nx; lx++) {
      if (vis[lz * CH + lx]) continue; const d = top[lz * CH + lx];
      let w = 1; while (lx + w < nx && !vis[lz * CH + lx + w] && top[lz * CH + lx + w] === d) w++;
      let h = 1; for (; lz + h < nz; h++) { let ok = true; for (let q = 0; q < w; q++) if (vis[(lz + h) * CH + lx + q] || top[(lz + h) * CH + lx + q] !== d) { ok = false; break; } if (!ok) break; }
      for (let a = 0; a < h; a++) for (let q = 0; q < w; q++) vis[(lz + a) * CH + lx + q] = 1;
      const yt = -d, hy = (yt - FUNDO) / 2;
      // atrito 0 (regra mínimo): o zumbi (que empurra a parede com velocidade fixa, zombies.js) não fica "grudado" na parede do buraco
      b.cols.push(rw.createCollider(R.ColliderDesc.cuboid(w / 2, hy, h / 2).setTranslation(ox + x0 + lx + w / 2, FUNDO + hy, oz + z0 + lz + h / 2).setFriction(0).setFrictionCombineRule(R.CoefficientCombineRule.Min), this.corpo));
    }
  }
  /** faixas de chão (substituem a caixa gigante do world.js) deixando de fora os blocos ativos */
  _faixas() {
    const R = this.R, rw = this.rw, W = this.W;
    if (W.groundCol) { rw.removeCollider(W.groundCol, false); W.groundCol = null; }
    for (const c of this.faixas) rw.removeCollider(c, false); this.faixas = [];
    const xmin = -this.MW, xmax = this.MW, zmin = -this.MH, zmax = this.MH, ox = -this.MW / 2, oz = -this.MH / 2;
    const add = (xa, xb, za, zb) => { if (xb - xa < 1e-3 || zb - za < 1e-3) return;
      this.faixas.push(rw.createCollider(R.ColliderDesc.cuboid((xb - xa) / 2, 1, (zb - za) / 2).setTranslation((xa + xb) / 2, -1, (za + zb) / 2).setFriction(0.9), W.groundBody)); };
    const linhas = new Map(); for (const b of this.blocos.values()) { let l = linhas.get(b.cz); if (!l) linhas.set(b.cz, l = []); l.push(b.cx); }
    let z = zmin;
    for (const cz of [...linhas.keys()].sort((a, b) => a - b)) {
      const za = oz + cz * CH, zb = za + CH; add(xmin, xmax, z, za);
      let x = xmin; for (const cx of linhas.get(cz).sort((a, b) => a - b)) { const xa = ox + cx * CH; add(x, xa, za, zb); x = xa + CH; }
      add(x, xmax, za, zb); z = zb;
    }
    add(xmin, xmax, z, zmax);
  }

  // ------------------------------------------------------------------ USAR: tapar buraco (com a pá na mão e terra/areia na mochila)
  alvo(o, f) {
    const fe = this.g.ferramentas; if (!fe || fe.ativa() !== 'pa' || !this.prof.size) return null;
    let m = this.mira(o, f, 3.2);
    if ((!m || !this.d(m.c)) && f.y < -0.05) { const t = o.y / -f.y; if (t < 3.2) { const c = this.cel(o.x + f.x * t, o.z + f.z * t); if (this.d(c)) m = { c, t }; } } // buraco fundo: onde a mira cruza o chão
    if (!m || !this.d(m.c)) return null;
    const P = this.g.player; if (this.cel(P.pos.x, P.pos.z) === m.c) return null; // de dentro do próprio buraco: não
    const U = this.g.invUI, tem = U && U.inv && (U.inv.count('terra') || U.inv.count('areia'));
    const self = this, c = m.c;
    return { rotulo: () => ({ k: 'mina_tapar', verbo: 'Tapar buraco', sub: tem ? '1 terra ou areia' : 'precisa de terra' }), valido: () => self.d(c) > 0,
      usar: () => {
        if (!tem) { self.g.toast('Precisa de 1 terra ou areia para tapar.', 1.6); return; }
        const [x, z] = self.centro(c);
        self.g.sobrev.iniciar({ titulo: 'Tapando buraco', sub: '', dur: 1.1, x, z, raio: 4,
          som: (dt) => {}, fim: () => { const id = U.inv.count('terra') ? 'terra' : 'areia'; if (U._tx(() => U.inv.take(id, 1)) < 1) return; self.aterrar(c); self._som('terra', new THREE.Vector3(x, -self.d(c), z), 0.8); } });
      } };
  }
  update() {}
  toJSON() { const a = []; for (const [c, d] of this.prof) a.push(c, d, ['terra', 'asfalto', 'concreto'].indexOf(this.sup.get(c) || 'terra')); return { v: 1, nx: this.NX, c: a }; }
  load(s) {
    // limpa tudo
    for (const b of this.blocos.values()) { if (b.mesh) { this.g.scene.remove(b.mesh); b.mesh.geometry.dispose(); } for (const c of b.cols) this.rw.removeCollider(c, false); }
    const tinha = this.blocos.size > 0;
    this.blocos.clear(); this.prof.clear(); this.sup.clear(); this.ind.fill(0); this.atl.fill(0); this.tInd.needsUpdate = this.tAtl.needsUpdate = true; this.prog = null;
    if (s && s.v === 1 && s.nx === this.NX && Array.isArray(s.c)) {
      for (let i = 0; i + 2 < s.c.length; i += 3) { const c = s.c[i], d = Math.max(0, Math.min(MAXP, s.c[i + 1] | 0)); if (!(c >= 0) || !d) continue;
        this.prof.set(c, d); this.sup.set(c, ['terra', 'asfalto', 'concreto'][s.c[i + 2]] || 'terra'); }
      for (const c of this.prof.keys()) if (this.blocos.size < this.MAXC) this._bloco(c, true);
      for (const b of this.blocos.values()) this._refazBloco(b);
    }
    if (tinha || this.blocos.size) this._faixas();
    this.U.uMinaP.value.z = this.blocos.size ? 1 : 0;
  }
}
