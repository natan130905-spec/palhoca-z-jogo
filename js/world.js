// Mundo: chão de satélite, prédios feitos de blocos destrutíveis, árvores, carros, caixas e destroços.
import * as THREE from 'three';
import { makeTemplates, genBuilding, COLLIDERS, HOLES, pip as pipH, encCol, farRoofColor, R as REG, uvOf } from './houses.js';
import { placeTables, placeTablesGen, tableGeometry, TABLE } from './furniture.js';
import { Interiores } from './interiores/index.js';
import { lootMesa, toWorld } from './loot.js';
import { LIM, Lote, geometrias, materialCaco, materialDaPeca, materialPorta, temVidro, pzShiftCPU } from './destrocos.js';
import { Natureza } from './natureza.js';
import { quebraMovel, passoMovel } from './destroco_movel.js'; // destroco-v1: destroço de móvel/eletrodoméstico
import { desvanecer } from './desvanecer.js'; // streaming-v1: troca perto↔longe das casas em pontilhado
import { clonarComGanchos, encadearShader } from './shaderutil.js';

export const CELL = 48;
const WALL_T = 0.25;
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
const _e = new THREE.Euler(), _c = new THREE.Color(), _v = new THREE.Vector3(), _m2 = new THREE.Matrix4();
const FRACT = new Set(['plain', 'plainB', 'win', 'winB', 'shop', 'muro', 'door', 'roll']);
// Cidade parte 3: tipo de peça → tipo da fratura pré-calculada; peças com barra escura junto ao chão; regiões do atlas
const FRAT_T = { plain: 'plain', plainB: 'plain', win: 'win', winB: 'win', door: 'door', shop: 'shop', roll: 'roll', muro: 'muro' };
const BARRA_T = new Set(['plainB', 'winB', 'door', 'muro']);
const UV_P = uvOf(REG.plaster), UV_B = uvOf(REG.brick);
const Q_X2Y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2), Q_X2Z = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const Q_Z2Y = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
const yq = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

function pip(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}

function makeWallTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f2f0ea'; g.fillRect(0, 0, 128, 128);
  // reboco com leve sujeira
  for (let i = 0; i < 500; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.06})`; g.fillRect(Math.random() * 128, Math.random() * 128, 3, 3); }
  g.fillStyle = 'rgba(70,60,45,.25)'; g.fillRect(0, 112, 128, 16);
  g.fillStyle = '#d8d4c8'; g.fillRect(34, 30, 60, 54);
  g.fillStyle = '#28323a'; g.fillRect(38, 34, 52, 46);
  g.fillStyle = 'rgba(160,190,210,.35)'; g.fillRect(40, 36, 20, 42);
  g.fillStyle = '#d8d4c8'; g.fillRect(62, 34, 4, 46);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

function makeCrateTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#8a6a3c'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = '#5a4122'; g.lineWidth = 6; g.strokeRect(3, 3, 58, 58);
  g.beginPath(); g.moveTo(6, 6); g.lineTo(58, 58); g.stroke();
  g.fillStyle = '#e8b923'; g.fillRect(22, 26, 20, 12);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function carGeometry() {
  const parts = [];
  const add = (w, h, d, x, y, z, col) => {
    const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z);
    const n = g.attributes.position.count, cols = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { cols[i * 3] = col[0]; cols[i * 3 + 1] = col[1]; cols[i * 3 + 2] = col[2]; }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3)); parts.push(g);
  };
  add(1.8, 0.7, 4.2, 0, 0.7, 0, [1, 1, 1]);
  add(1.62, 0.58, 2.1, 0, 1.33, -0.2, [0.16, 0.18, 0.2]);
  add(1.5, 0.06, 1.9, 0, 1.64, -0.2, [1, 1, 1]);
  for (const [x, z] of [[-0.8, 1.3], [0.8, 1.3], [-0.8, -1.3], [0.8, -1.3]]) add(0.26, 0.62, 0.62, x, 0.32, z, [0.05, 0.05, 0.05]);
  add(1.5, 0.15, 0.05, 0, 0.8, 2.11, [1.6, 1.6, 1.3]);
  add(1.5, 0.15, 0.05, 0, 0.8, -2.11, [1.4, 0.2, 0.2]);
  return mergeGeos(parts);
}

function mergeGeos(geos) {
  let n = 0, ni = 0;
  for (const g of geos) { n += g.attributes.position.count; ni += g.index.count; }
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2);
  const idx = new Uint32Array(ni);
  let o = 0, oi = 0;
  for (const g of geos) {
    const c = g.attributes.position.count;
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); uv.set(g.attributes.uv.array, o * 2);
    if (g.attributes.color) col.set(g.attributes.color.array, o * 3); else col.fill(1, o * 3, (o + c) * 3);
    for (let i = 0; i < g.index.count; i++) idx[oi + i] = g.index.array[i] + o;
    o += c; oi += g.index.count;
  }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(pos, 3)); m.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  m.setAttribute('color', new THREE.BufferAttribute(col, 3)); m.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  m.setIndex(new THREE.BufferAttribute(idx, 1));
  return m;
}

// --------------------------------------------------------------------------------------------
class DebrisPool {
  // instâncias com lista livre: um destroço pode ocupar várias instâncias (lajes)
  constructor(scene, geo, mat, cap) {
    this.mesh = new THREE.InstancedMesh(geo, mat, cap);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.setColorAt(0, _c.set(1, 1, 1));
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.cap = cap; this.hw = 0; this.free = []; this.items = 0;
    scene.add(this.mesh);
  }
  room() { return this.cap - this.hw + this.free.length; }
  alloc() { if (this.free.length) return this.free.pop(); if (this.hw < this.cap) { this.mesh.count = ++this.hw; return this.hw - 1; } return -1; }
  release(i) { this.mesh.setMatrixAt(i, ZERO); this.free.push(i); }
}

// correções p3: cor da folha da porta (multiplica o desenho claro de desenhaPorta), sorteada pela posição (a cidade não muda):
// madeira natural/escura/avermelhada ou pintada; alumínio claro; ferro pintado; açoriana em cores coloniais
const CORES_PORTA = [[0xc89a64, 0xa8743f, 0x8a5a32, 0x9c5a3a, 0xd8b483, 0xe8e4da, 0x5f7f5a, 0x4f6f8f, 0x8a3a2a], [0xf2f2f0, 0xe0e2e4, 0xcfd2d4],
  [0x4a6a52, 0x3e5a7a, 0x6a6a6a, 0x7a4a32, 0x2f4a3a], [0x2f6aa0, 0x3f8a5a, 0xd8a83a, 0xa83a2a, 0x5a8aa8, 0x2e3f6e]];
function corPorta(ch) { const v = ch.cv ? ch.cv[1] : 0, L = CORES_PORTA[v] || CORES_PORTA[0], h = Math.abs(Math.round(ch.x * 7.31) * 73856093 ^ Math.round(ch.z * 7.31) * 19349663) >>> 0; return L[h % L.length]; }

export class World {
  constructor(ctx) {
    Object.assign(this, ctx); // scene, rw, R, map, Q, fx, audio, game
    const { map } = this;
    this.W = map.size[0]; this.H = map.size[1];
    this.NX = Math.ceil(this.W / CELL); this.NZ = Math.ceil(this.H / CELL);
    this.owner = new Map();
    this.cells = [];
    for (let i = 0; i < this.NX * this.NZ; i++) this.cells.push({ i, cx: i % this.NX, cz: (i / this.NX) | 0, chunks: [], trees: [], crates: [], tables: [], floors: [], doors: [], subs: [], blds: [], body: null, loaded: false, wall: null, roof: null, dirty: false });
    this.chunks = []; this.buildings = []; this.debris = []; this.pending = []; this.debrisCount = 0; this.time = 0;
    this.dynTrees = []; this.cars = [];
    this.wallMat = this.mats.wall; this.plainMat = this.mats.plain; this.roofMat = this.mats.roof;
    this.lodDist = [20, 40, 70][this.Q.level];
    this.lodHist = 6; this.lodT = 0.45; this._lodPool = []; this._visT = 0; // streaming-v1: histerese (m) e duração da troca em pontilhado (s)
    this.T = makeTemplates(this.Q); this.doors = []; this.movingDoors = new Set();
    this.staticBody = null; // criado sob demanda; nunca é removido
    this.CRIT = 24; this.ready = false; this.sstat = { last: 0, max: 0, pending: 0, budget: 0, unloads: 0 };
    this.box = new THREE.BoxGeometry(1, 1, 1);
    this._buildRoadIndex();
    this._ground();
    this._buildings();
    this._recortar();
    this._paredeLonge();
    this._cellMeshes();
    this._aquecerLod();
    this._trees();
    this._cars();
    this._crates();
    this._tables();
    const cap = [350, 700, 1300][this.Q.level], L = this.Q.level, sh = this.Q.sombra ?? L >= 1;
    // reserva: grade de quadrados antiga (só se faltar data/fratura.json)
    this.subPool = new DebrisPool(this.scene, this.T.plain, this.mats.house, [400, 800, 1200][L]);
    this.subPool.mesh.castShadow = sh;
    // Cidade parte 3: destroços por material (destrocos.js). Placas que caem inteiras usam a própria peça do kit (parede, telhado, laje)
    // com a cor/código do prédio (antes: caixa com a textura antiga de parede, que tinha uma janela pintada).
    this.G3 = geometrias(); this.matCaco = materialCaco(L);
    const pool = (geo, mat, n, nome) => { const p = new DebrisPool(this.scene, geo, mat, n); p.mesh.castShadow = sh && nome !== 'caco'; p.mesh.receiveShadow = sh; p.mesh.name = 'destroco:' + nome; p.nome = nome; p.aquecer = 4; return p; };
    this.pools = {}; for (const [k, caps] of Object.entries(LIM.pools)) this.pools[k] = pool(this.G3[k], k === 'caco' ? this.matCaco : this.mats.house, caps[L], k);
    this.debrisWall = pool(this.T.plain, this.mats.house, Math.floor(cap * 0.6), 'placa_parede'); this.debrisWall.mat = 'alvenaria';
    this.debrisRoof = pool(this.T.flat, this.mats.house, Math.floor(cap * 0.4), 'placa_telhado'); this.debrisRoof.mat = 'telha';
    this.debrisSlab = pool(this.T.slab, this.mats.house, Math.floor(cap * 0.3), 'placa_laje'); this.debrisSlab.mat = 'concreto';
    this.debrisPlain = this.pools.lasca; // quem ainda chama o conjunto antigo (praça, marcos) ganha lascas irregulares na cor do objeto
    this.pools.pedra.mat = 'alvenaria'; this.pools.concreto.mat = 'concreto'; this.pools.lasca.mat = 'lasca'; this.pools.tabua.mat = 'madeira'; this.pools.chapa.mat = 'metal'; this.pools.barra.mat = 'metal'; this.pools.lamina.mat = 'plastico'; this.pools.telha.mat = 'telha'; this.pools.pano.mat = 'tecido'; this.pools.caco.mat = 'vidro';
    this.todosPools = [this.subPool, this.debrisWall, this.debrisRoof, this.debrisSlab, ...Object.values(this.pools)];
    this.frat = (typeof window !== 'undefined' && window.__pz && window.__pz.fratura && window.__pz.fratura.tipos) || null; // fratura pré-calculada (Voronoi)
    this.lote = new Lote(this.scene, this.mats.house, 60, 108, LIM.celulas[L], sh, 'parede_rachada');
    this.entulho = new Lote(this.scene, this.mats.house, 48, 72, LIM.entulho[L], sh, 'entulho', true);
    this.entulhoVidro = new Lote(this.scene, this.matCaco, 18, 24, Math.floor(LIM.entulho[L] / 2), false, 'entulho_vidro', true);
    this.entulho.mesh.castShadow = false; // entulho baixo: sombra não compensa
    this._filtroChao = (col) => { const o = this.owner.get(col.handle); return !o || !(o.type === 'sub' || o.type === 'door' || o.type === 'debris' || (o.type === 'chunk' && o.ref.kind === 0)); };
    this.leves = []; this.nDin = 0; this.nColEnt = 0; this.est = { fundidos: 0, leves: 0, corpos: 0, diretos: 0, cacos: 0 };
    this.loadQueue = [];
    this.interiores = new Interiores(this); // Etapa 5: plantas (divisórias, escadas) perto do jogador
  }

  // setor mais próximo dentro da grade (mesmo se o ponto estiver fora do mapa)
  cellNear(x, z) {
    const cx = Math.min(this.NX - 1, Math.max(0, Math.floor((x + this.W / 2) / CELL)));
    const cz = Math.min(this.NZ - 1, Math.max(0, Math.floor((z + this.H / 2) / CELL)));
    return this.cells[cz * this.NX + cx];
  }
  cellAt(x, z) {
    const cx = Math.floor((x + this.W / 2) / CELL), cz = Math.floor((z + this.H / 2) / CELL);
    if (cx < 0 || cz < 0 || cx >= this.NX || cz >= this.NZ) return null;
    return this.cells[cz * this.NX + cx];
  }

  // ---------------------------------------------------------------- ruas
  _buildRoadIndex() {
    this.roadGrid = new Map(); this.roadPts = [];
    const G = 32;
    this.map.roads.forEach((r, ri) => {
      const p = r[2];
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1];
        const x0 = Math.floor(Math.min(a[0], b[0]) / G), x1 = Math.floor(Math.max(a[0], b[0]) / G);
        const z0 = Math.floor(Math.min(a[1], b[1]) / G), z1 = Math.floor(Math.max(a[1], b[1]) / G);
        for (let gx = x0; gx <= x1; gx++) for (let gz = z0; gz <= z1; gz++) {
          const k = gx * 10007 + gz; let l = this.roadGrid.get(k); if (!l) this.roadGrid.set(k, l = []); l.push([a, b, ri]);
        }
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (r[0] !== 'motorway' && r[0] !== 'trunk') for (let s = 0; s < L; s += 8) this.roadPts.push([a[0] + (b[0] - a[0]) * s / L, a[1] + (b[1] - a[1]) * s / L]);
      }
    });
  }
  nearestRoad(x, z, maxR = 40) {
    let best = maxR, bi = -1; const G = 32;
    const gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = this.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, ri] of l) {
        const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2));
        const d = Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z);
        if (d < best) { best = d; bi = ri; }
      }
    }
    return { d: best, i: bi };
  }

  // ---------------------------------------------------------------- chão
  _ground() {
    const { W, H, R, rw } = this;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 48, 48), this.mats.ground); g.receiveShadow = true;
    g.rotation.x = -Math.PI / 2; this.scene.add(g); this.groundMesh = g; // mineracao-v1: a mina (mineracao/terreno.js) recorta buracos
    const outer = new THREE.Mesh(new THREE.PlaneGeometry(W * 4, H * 4, 16, 16), new THREE.MeshLambertMaterial({ color: 0x4a5634 }));
    outer.rotation.x = -Math.PI / 2; outer.position.y = -0.4; this.scene.add(outer); this.outerMesh = outer;
    const body = rw.createRigidBody(R.RigidBodyDesc.fixed()); this.groundBody = body;
    this.groundCol = rw.createCollider(R.ColliderDesc.cuboid(W, 1, H).setTranslation(0, -1, 0).setFriction(0.9), body); // mineracao-v1: trocado por faixas quando há buraco
    // paredes invisíveis na borda do mapa
    const t = 1, h = 40;
    rw.createCollider(R.ColliderDesc.cuboid(W / 2, h, t).setTranslation(0, h, -H / 2 - t), body);
    rw.createCollider(R.ColliderDesc.cuboid(W / 2, h, t).setTranslation(0, h, H / 2 + t), body);
    rw.createCollider(R.ColliderDesc.cuboid(t, h, H / 2).setTranslation(-W / 2 - t, h, 0), body);
    rw.createCollider(R.ColliderDesc.cuboid(t, h, H / 2).setTranslation(W / 2 + t, h, 0), body);
  }

  // ---------------------------------------------------------------- prédios -> peças
  _buildings() {
    const rnd = rng(1234);
    for (const B of this.map.buildings) {
      const poly = B.p;
      let cx = 0, cz = 0; for (const q of poly) { cx += q[0]; cz += q[1]; } cx /= poly.length; cz /= poly.length;
      const cell = this.cellAt(cx, cz); if (!cell) continue;
      let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of poly) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
      const b = { id: this.buildings.length, poly, F: B.f, h: B.h, cell, edges: [], roof: null, graph: false, cx, cz, kind: B.k, alive: 0, bb: [x0, x1, z0, z1], src: B.s, uso: B.u, nome: B.n }; // src/uso/nome: mapa v2 (opcionais)
      this.buildings.push(b); cell.blds.push(b);
      const info = genBuilding(this, B, b, rnd); b.info = info;
      for (const f of b.floorTiles) cell.floors.push(f);
      for (const d of b.doors) this._makeDoor(d, cell);
      const big = info.area > 400;
      const nCr = big ? Math.min(6, Math.floor(info.area / 160)) : (rnd() < 0.65 ? 1 : 0);
      for (let k = 0; k < nCr && b.floorTiles.length; k++) {
        const t = b.floorTiles[Math.floor(rnd() * b.floorTiles.length)];
        cell.crates.push({ x: t.x + (rnd() - .5), z: t.z + (rnd() - .5), ry: rnd() * 6.28, alive: true, col: null, b: b.id, inst: -1 });
      }
    }
  }
  // Mapa v2: prédios reais encostados. (x, z) cai dentro de OUTRO prédio do map.json (não o de pegada `selfP`)? Usado na
  // geração (muro e porta não podem invadir o vizinho); consulta os polígonos do arquivo, não precisa dos prédios já criados.
  inOtherBuilding(x, z, selfP, pad = 0) {
    const G = 16;
    if (!this._mapGrid) {
      this._mapGrid = new Map();
      for (const B of this.map.buildings) {
        let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const q of B.p) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); z0 = Math.min(z0, q[1]); z1 = Math.max(z1, q[1]); }
        const e = { p: B.p, bb: [x0, x1, z0, z1] };
        for (let gx = Math.floor(x0 / G); gx <= Math.floor(x1 / G); gx++) for (let gz = Math.floor(z0 / G); gz <= Math.floor(z1 / G); gz++) {
          const k = gx * 10007 + gz; let l = this._mapGrid.get(k); if (!l) this._mapGrid.set(k, l = []); l.push(e); }
      }
    }
    const l = this._mapGrid.get(Math.floor(x / G) * 10007 + Math.floor(z / G)); if (!l) return false;
    for (const e of l) {
      if (e.p === selfP) continue; const bb = e.bb;
      if (x < bb[0] - pad || x > bb[1] + pad || z < bb[2] - pad || z > bb[3] + pad) continue;
      if (pipH(x, z, e.p)) return true;
      if (pad > 0) { const P = e.p; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2)); if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < pad) return true; } }
    }
    return false;
  }
  insideBuilding(x, z, pad = 0) {
    const c0 = this.cellAt(x, z); if (!c0) return false;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= this.NX || Z >= this.NZ) continue;
      for (const b of this.cells[Z * this.NX + X].blds) {
        const bb = b.bb; if (x < bb[0] - pad || x > bb[1] + pad || z < bb[2] - pad || z > bb[3] + pad) continue;
        if (pipH(x, z, b.poly)) return true;
      }
    }
    return false;
  }

  _chunk(b, kind, x, y, z, sx, sy, sz, q, col, hp) {
    const ch = { id: this.chunks.length, b: b.id, kind, t: 'plain', x, y, z, sx, sy, sz, q, ry: 0, col, hp, alive: true, cols: null, inst: -1, finst: -1, n: null, f: 0 };
    this.chunks.push(ch); b.cell.chunks.push(ch); b.alive++;
    return ch;
  }
  // esfera de recorte justa: a caixa da peça transformada por cada instância (a esfera padrão usa a maior escala em todos os
  // eixos; com toldo/placa saindo da parede fina ela ficava ~5× maior e o quarteirão era desenhado sem estar na tela)
  _tightSphere(m) {
    const g = m.geometry; if (!g.boundingBox) g.computeBoundingBox();
    const box = new THREE.Box3(), b = new THREE.Box3();
    for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, _m2); b.copy(g.boundingBox).applyMatrix4(_m2); box.union(b); }
    m.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  }
  _chMatrix(ch) { const g = ch.v || ch; return _m.compose(_p.set(g.x, g.y, g.z), ch.q, _s.set(g.sx, g.sy, g.sz)); }
  // Correção da prévia (bug 5): no mapa v2 muitos prédios não são retângulos. A parede interna do kit (houses.js) atravessa a
  // caixa envolvente inteira e as placas da laje/telhado plano/telhado de 2 águas são uma grade sobre essa caixa (só o CENTRO
  // é testado): pedaços saíam do contorno — parede branca de 2 andares saindo da casa, faixas cinza (laje) para fora da fachada,
  // laje acima do telhado vizinho, bloco escuro por cima da calçada. Aqui cada peça desenhada/com colisor é encolhida (nos seus
  // eixos locais) até caber no contorno; a que quase não sobra some. O DADO da peça (x, sx…) não muda: plantas, mobília, mesas e
  // loot continuam iguais (ch.v = geometria desenhada; ch.v.fora = escondida, sem colisor).
  _recortar() {
    const pip = pipH, dP = (poly, x, z) => { let m = 1e9; for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length], dx = b[0] - a[0], dz = b[1] - a[1], L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L2)); m = Math.min(m, Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz)); } return m; };
    const t0 = performance.now(), v = new THREE.Vector3(), st = this.recorte = { pecas: 0, escondidas: 0, predios: 0, areaTirada: 0 };
    const porPredio = this.buildings.map(() => []);
    for (const ch of this.chunks) if (ch.inner || ch.t === 'slab' || ch.t === 'flat' || ch.t === 'tile') porPredio[ch.b].push(ch);
    for (const b of this.buildings) {
      const poly = b.poly, i = b.info, n = poly.length; let mexeu = false, sg = 0, convexo = true;
      for (let e = 0; e < n; e++) { const A = poly[e], B = poly[(e + 1) % n], C = poly[(e + 2) % n], cr = (B[0] - A[0]) * (C[1] - B[1]) - (B[1] - A[1]) * (C[0] - B[0]); if (Math.abs(cr) < 1e-9) continue; const sn = Math.sign(cr); if (sg && sn !== sg) { convexo = false; break; } sg = sn; }
      if (poly.length === 4 && poly.every((a, e) => { const q = poly[(e + 1) % 4], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1;
        return Math.max(Math.abs((dx * i.ux + dz * i.uz) / l), Math.abs((dx * i.vx + dz * i.vz) / l)) > 0.999995; })) continue; // retângulo nos eixos da casa: a grade cabe
      for (const ch of porPredio[b.id]) {
        const parede = !!ch.inner, tipo = parede ? 'i' : ch.t === 'slab' || ch.t === 'flat' ? 'p' : ch.t === 'tile' ? 't' : null; if (!tipo) continue;
        const tol = tipo === 't' ? 0.7 : 0.06; // telhado de 2 águas: beiral de 0,45 m é de propósito (0,64 m na diagonal do canto)
        // lado (0 −x, 1 +x, 2 −z, 3 +z) → quanto ele passa do contorno, com os lados já recolhidos em d[]
        const d = [0, 0, 0, 0];
        const sai = (k) => { const x0 = -ch.sx / 2 + d[0], x1 = ch.sx / 2 - d[1], z0 = parede ? 0 : -ch.sz / 2 + d[2], z1 = parede ? 0 : ch.sz / 2 - d[3]; let m = 0;
          for (let i = 0; i <= 2; i++) { const f = i / 2; let lx, lz;
            if (k < 2) { lx = k ? x1 : x0; lz = z0 + (z1 - z0) * f; } else { lz = k === 3 ? z1 : z0; lx = x0 + (x1 - x0) * f; }
            v.set(lx, 0, lz).applyQuaternion(ch.q); const X = ch.x + v.x, Z = ch.z + v.z; if (!pip(X, Z, poly)) m = Math.max(m, dP(poly, X, Z)); }
          return m; };
        const lados = parede ? [0, 1] : [0, 1, 2, 3];
        if (convexo) { let dentro = true; for (const [a, c] of parede ? [[-.5, 0], [.5, 0]] : [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]]) { v.set(a * ch.sx, 0, c * ch.sz).applyQuaternion(ch.q); if (!pip(ch.x + v.x, ch.z + v.z, poly)) { dentro = false; break; } } if (dentro) continue; } // contorno convexo: cantos dentro = peça dentro
        let pior = 0; for (const k of lados) pior = Math.max(pior, sai(k)); if (pior <= tol) continue;
        // 3 tentativas (lado que mais sai primeiro / lados x primeiro / lados z primeiro): fica a que sobra mais área
        let melhor = null; const ms = [0, 0, 0, 0];
        for (const ordem of parede ? [[0, 1]] : [[0, 1, 2, 3], [0, 1], [2, 3]]) {
          d.fill(0);
          for (let it = 0; it < 400; it++) {
            for (const k of lados) ms[k] = sai(k);
            let kk = -1, mm = tol; for (const k of ordem) if (ms[k] > mm) { mm = ms[k]; kk = k; }
            if (kk < 0) for (const k of lados) if (ms[k] > mm) { mm = ms[k]; kk = k; }
            if (kk < 0) break;
            d[kk] += Math.max(0.05, mm - tol * 0.5); if (ch.sx - d[0] - d[1] < 0.3 || (!parede && ch.sz - d[2] - d[3] < 0.3)) break; // recolher o quanto sai nunca passa do necessário
          }
          const area = (ch.sx - d[0] - d[1]) * (parede ? 1 : ch.sz - d[2] - d[3]);
          if (!melhor || area > melhor[0]) melhor = [area, d.slice()];
        }
        for (let k = 0; k < 4; k++) d[k] = melhor[1][k];
        const sx = ch.sx - d[0] - d[1], sz = parede ? ch.sz : ch.sz - d[2] - d[3];
        const fora = sx < 0.3 || sz < 0.3 || lados.some(k => sai(k) > tol); // (sai() usa v: o deslocamento vem depois)
        v.set((d[0] - d[1]) / 2, 0, parede ? 0 : (d[2] - d[3]) / 2).applyQuaternion(ch.q);
        ch.v = fora ? { x: ch.x, y: ch.y, z: ch.z, sx: 0, sy: 0, sz: 0, fora: true } : { x: ch.x + v.x, y: ch.y + v.y, z: ch.z + v.z, sx, sy: ch.sy, sz };
        st.pecas++; if (fora) st.escondidas++; if (tipo === 'p') st.areaTirada += ch.sx * ch.sz - (fora ? 0 : sx * sz); mexeu = true;
      }
      if (mexeu) st.predios++;
    }
    st.areaTirada = Math.round(st.areaTirada); st.ms = +(performance.now() - t0).toFixed(1);
  }

  _cellMeshes() {
    const T = this.T, mat = this.mats.house, sh = this.Q.sombra ?? this.Q.level >= 1; // Q.sombra: Médio/Alto, ou protótipo de sombra do Leve (L0)
    this.blocks = new Map();
    for (const c of this.cells) {
      const key = (c.cx >> 1) + (c.cz >> 1) * 1000;
      let bl = this.blocks.get(key);
      if (!bl) this.blocks.set(key, bl = { cells: [], meshes: [], farMeshes: [], floorMesh: null, dirty: false });
      bl.cells.push(c); c.block = bl;
      const xs = (c.cx + 0.5) * CELL - this.W / 2, zs = (c.cz + 0.5) * CELL - this.H / 2;
      c.center = new THREE.Vector3(xs, 0, zs);
    }
    for (const bl of this.blocks.values()) {
      const chunks = [], floors = [];
      for (const c of bl.cells) { for (const k of c.chunks) chunks.push(k); for (const f of c.floors) floors.push(f); }
      const groups = new Map();
      for (const ch of chunks) { let g = groups.get(ch.t); if (!g) groups.set(ch.t, g = []); g.push(ch); }
      for (const [t, list] of groups) {
        const m = new THREE.InstancedMesh(T[t], mat, list.length);
        list.forEach((ch, i) => { ch.inst = i; ch.mesh = m; m.setMatrixAt(i, this._chMatrix(ch)); m.setColorAt(i, encCol(ch.col, ch.cv)); }); // cor + código da variante (kit)
        this._tightSphere(m); m.castShadow = sh && t !== 'slab'; m.receiveShadow = sh;
        this.scene.add(m); bl.meshes.push(m);
      }
      // Etapa 4c: placas de vidro das janelas do quarteirão (1 malha transparente; mesma matriz da peça = mesma janela acesa)
      const wins = chunks.filter(k => k.t === 'win' || k.t === 'winB');
      if (wins.length) {
        const m = new THREE.InstancedMesh(T.pane, this.mats.glass, wins.length);
        wins.forEach((ch, i) => { ch.ginst = i; ch.gmesh = m; m.setMatrixAt(i, this._chMatrix(ch)); m.setColorAt(i, encCol(ch.col, [ch.cv[0], ch.cv[1], this.buildings[ch.b].F > 3 ? 1 : 0])); });
        this._tightSphere(m); m.castShadow = false; m.receiveShadow = sh; m.name = 'vidro';
        this.scene.add(m); bl.meshes.push(m); bl.glass = m;
      }
      // parte 3: vidro das vitrines (antes um bloco escuro no molde da loja): mesma malha de material de vidro, quebra sozinho
      const shops = chunks.filter(k => k.t === 'shop');
      if (shops.length) {
        const m = new THREE.InstancedMesh(T.vitrine, this.mats.glass, shops.length);
        shops.forEach((ch, i) => { ch.ginst = i; ch.gmesh = m; m.setMatrixAt(i, this._chMatrix(ch)); m.setColorAt(i, encCol(ch.col, [0, 1, 0])); });
        this._tightSphere(m); m.castShadow = false; m.receiveShadow = sh; m.name = 'vitrine';
        this.scene.add(m); bl.meshes.push(m); bl.vitrine = m;
      }
      if (floors.length) {
        const m = new THREE.InstancedMesh(T.floor, mat, floors.length);
        floors.forEach((f, i) => { m.setMatrixAt(i, _m.compose(_p.set(f.x, 0.07, f.z), f.q, _s.set(f.sx + 0.02, 0.06, f.sz + 0.02))); m.setColorAt(i, _c.set(0xffffff)); });
        m.computeBoundingSphere(); m.receiveShadow = sh; this.scene.add(m); bl.floorMesh = m;
      }
      const far = (list, fm, cor) => {
        if (!list.length) return;
        const m = new THREE.InstancedMesh(this.box, fm, list.length);
        list.forEach((ch, i) => { ch.finst = i; ch.fmesh = m; m.setMatrixAt(i, this._chMatrix(ch)); m.setColorAt(i, cor ? cor(ch) : ch.col); });
        m.computeBoundingSphere(); m.visible = false; this.scene.add(m); bl.farMeshes.push(m);
      };
      // streaming-v1: o LOD de longe passa a ter os oitões (caixa virada prisma no shader, código no azul negativo da cor) e os muros;
      // antes eles só existiam no LOD de perto e "nasciam" na troca (triângulo do telhado e muro aparecendo do nada a 30–55 m)
      far(chunks.filter(k => k.kind === 0 && !k.inner), this.mats.wallFar, (ch) => ch.t === 'gable' ? _c.setRGB(ch.col.r, ch.col.g, -1 - ch.col.b) : ch.col);
      far(chunks.filter(k => k.kind === 1), this.mats.roofFar, farRoofColor); // cor média da telha/laje do prédio
      let cx = 0, cz = 0; for (const c of bl.cells) { cx += c.center.x; cz += c.center.z; }
      bl.center = new THREE.Vector3(cx / bl.cells.length, 0, cz / bl.cells.length);
      bl.radius = CELL * 1.45;
      for (const m of bl.meshes) { const bs = m.boundingSphere; bl.radius = Math.max(bl.radius, bs.center.distanceTo(bl.center) + bs.radius); }
    }
    // portas: por quarteirão (somem junto com as casas)
    for (const bl of this.blocks.values()) {
      const ds = []; for (const c of bl.cells) for (const d of c.doors) ds.push(d);
      if (!ds.length) continue;
      const m = new THREE.InstancedMesh(T.leaf, mat, ds.length);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.castShadow = sh;
      ds.forEach((d, i) => { d.inst = i; d.mesh = m; m.setColorAt(i, encCol(_c.set(d.cor), d.panel.cv)); this._doorMatrix(d); }); // desenho da porta do prédio + cor (madeira/pintura)
      m.computeBoundingSphere(); m.boundingSphere.radius += 2; this.scene.add(m); bl.meshes.push(m);
    }
  }

  // ---------------------------------------------------------------- portas
  _makeDoor(ch, cell) {
    const h = HOLES.door;
    const d = { panel: ch, cell, w: (h[1] - h[0]) * ch.sx - 0.04, hgt: (h[3] - h[2]) * ch.sy - 0.03, yc: (h[2] + h[3]) / 2 * ch.sy - 0.01, hx: h[0] * ch.sx + 0.02,
      ang: 0, target: 0, hp: 45, alive: true, col: null, inst: -1,
      // correções p3: folha recuada na espessura da parede, rente ao lado de dentro (de fora se vê o vão com o batente); parede interna: no meio
      zc: ch.inner ? 0 : Math.max(0, ch.sz / 2 - 0.035), cor: corPorta(ch) };
    cell.doors.push(d); this.doors.push(d); ch.door = d;
    return d;
  }
  _doorXf(d) {
    const ch = d.panel;
    _m2.compose(_p.set(ch.x, ch.y, ch.z), ch.q, _s.set(1, 1, 1));
    _m.makeTranslation(d.hx, d.yc, d.zc || 0).multiply(new THREE.Matrix4().makeRotationY(-d.ang)).multiply(new THREE.Matrix4().makeTranslation(d.w / 2, 0, 0));
    return _m.premultiply(_m2);
  }
  _doorMatrix(d) {
    const m = this._doorXf(d).clone().multiply(new THREE.Matrix4().makeScale(d.w, d.hgt, 0.045));
    if (!d.mesh) return; d.mesh.setMatrixAt(d.inst, d.alive ? m : ZERO); d.mesh.instanceMatrix.needsUpdate = true;
  }
  _doorCollider(d, body) {
    if (!d.alive || !body) return;
    const m = this._doorXf(d), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(pos, q, sc);
    d.col = this.rw.createCollider(this.R.ColliderDesc.cuboid(d.w / 2, d.hgt / 2, 0.03).setTranslation(pos.x, pos.y, pos.z).setRotation(q), body);
    this.owner.set(d.col.handle, { type: 'door', ref: d });
  }
  _doorDropCollider(d) { if (d.col) { this.owner.delete(d.col.handle); this.rw.removeCollider(d.col, true); d.col = null; } }
  toggleDoor(d) {
    if (!d.alive) return;
    d.target = d.target > 0 ? 0 : Math.PI / 2;
    this._doorDropCollider(d); this.movingDoors.add(d);
    this.audio.wood(new THREE.Vector3().setFromMatrixPosition(this._doorXf(d)));
  }
  // Cidade parte 3: porta por material (foto da porta do prédio: madeira, alumínio, ferro, açoriana). Cada golpe solta farpas/faíscas;
  // ao quebrar: madeira → tábuas e lascas; alumínio/ferro → chapa entortada (+ cacos do vidro da porta de alumínio).
  hitDoor(d, dmg, point, dir, force) {
    if (!d.alive) return;
    const mat = materialPorta(d.panel.cv ? d.panel.cv[1] : 0), madeira = mat === 'madeira';
    d.hp -= dmg;
    if (madeira) { this.fx.burst(point, 6, 0x7a5233, 3, 0.2); this.audio.wood(point); this._lascas('madeira', point.x, point.y, point.z, _c.set(0x8a6040), null, this.Q.level ? 2 : 1, dir, 2); }
    else { this.fx.burst(point, 5, 0xd8d8d0, 4, 0.3); this.audio.metal(point); }
    if (d.hp > 0) { if (d.target === 0 && dmg > 25) this.toggleDoor(d); return; }
    this._quebraPorta(d, dir, force);
  }
  _quebraPorta(d, dir, force) {
    if (!d.alive) return;
    d.alive = false; this._doorDropCollider(d); this._doorMatrix(d); this.movingDoors.delete(d);
    const m = this._doorXf(d), pos = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3(); m.decompose(pos, q, sc);
    const mat = materialPorta(d.panel.cv ? d.panel.cv[1] : 0);
    if (mat === 'madeira') this._shatter(pos.x, pos.y, pos.z, q, d.w, d.hgt, 0.05, _c.set(d.cor || 0x8a6040).multiplyScalar(0.85).clone(), false, dir, force, 'madeira');
    else {
      this._shatter(pos.x, pos.y, pos.z, q, d.w, d.hgt, 0.05, mat === 'aluminio' ? _c.setRGB(0.78, 0.8, 0.82).clone() : _c.setRGB(0.32, 0.33, 0.35).clone(), false, dir, force, 'metal');
      if (mat === 'aluminio') this._cacos(null, pos.x, pos.y + d.hgt * 0.15, pos.z, d.w * 0.7, d.hgt * 0.5, dir, force, q);
    }
  }

  // ---------------------------------------------------------------- árvores
  // Vegetação (2026-12-07): os dados das árvores do map.json (posição, escala, palmeira, vida, colisor por setor) continuam aqui; o
  // DESENHO saiu dos quarteirões (tronco + bola verde, 2 chamadas por quarteirão) e foi para natureza.js (galhos e folhas perto,
  // impostor com a árvore desenhada longe), junto com as árvores das matas, o capim, os rios e o vento.
  _trees() {
    this.trees = [];
    this.map.trees.forEach((t, i) => {
      const tr = { i, x: t[0], z: t[1], s: t[2], alive: true, col: null, body: null, hp: 70, palm: t[3] === 1 }; // mapa v2: 4º valor 1 = palmeira
      this.trees.push(tr);
      const cell = this.cellAt(t[0], t[1]); if (cell) cell.trees.push(tr);
    });
    this.nat = new Natureza(this);
  }

  // ---------------------------------------------------------------- carros
  _cars() {
    const { R, rw } = this;
    const C = this.map.cars;
    const pal = [0xd8d8d8, 0x222222, 0x8a1c1c, 0x1d3f7a, 0xb0b0b0, 0xf2f2f2, 0x2f5d3a, 0xc9a227];
    this.carMesh = new THREE.InstancedMesh(carGeometry(), this.mats.car, C.length); this.carMesh.castShadow = this.Q.sombra ?? this.Q.level >= 1;
    this.carMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.carMesh.frustumCulled = false;
    C.forEach((c, i) => {
      const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(c[0], 0.05, c[1]).setRotation(yq(c[2]))
        .setLinearDamping(0.6).setAngularDamping(0.8).setSleeping(true).setCanSleep(true));
      const col = rw.createCollider(R.ColliderDesc.cuboid(0.9, 0.62, 2.1).setTranslation(0, 0.75, 0).setDensity(110).setFriction(0.8), body);
      const car = { i, body, hp: 200, alarm: 0, sleep: false, burnt: false };
      this.owner.set(col.handle, { type: 'car', ref: car });
      this.cars.push(car);
      this.carMesh.setColorAt(i, _c.set(pal[c[3] % pal.length]));
      this._carMatrix(car);
    });
    this.scene.add(this.carMesh);
  }
  // veiculos-v1: o carro do mapa de índice i vira carro dirigível (veiculos.js põe o seu no mesmo lugar). O corpo NÃO é removido
  // (outros sistemas guardam referência a this.cars[i]: apocalipse, praça); fica desligado, sem dono e com a instância escondida.
  retirarCarro(i) {
    const car = this.cars[i]; if (!car || car.i !== i || car.retirado) return false;
    for (let n = 0; n < car.body.numColliders(); n++) this.owner.delete(car.body.collider(n).handle);
    car.body.setEnabled(false); car.retirado = true; car.sleep = true;
    this._carMatrix(car); this.carMesh.instanceMatrix.needsUpdate = true;
    return true;
  }
  _carMatrix(car) {
    if (car.retirado) { this.carMesh.setMatrixAt(car.i, _m.makeScale(0, 0, 0)); return; } // veiculos-v1
    const p = car.body.translation(), r = car.body.rotation();
    const a = car.amassa || 0; // Cidade parte 3: lataria amassa com o dano (teto baixa, lados abrem um pouco)
    this.carMesh.setMatrixAt(car.i, _m.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1 + a * 0.25, 1 - a, 1 + a * 0.1)));
  }

  // ---------------------------------------------------------------- caixas de saque
  _crates() {
    const all = []; for (const c of this.cells) for (const k of c.crates) all.push(k);
    this.crateMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), new THREE.MeshLambertMaterial({ map: makeCrateTexture() }), Math.max(1, all.length));
    all.forEach((k, i) => { k.inst = i; this.crateMesh.setMatrixAt(i, _m.compose(_p.set(k.x, 0.4, k.z), _q.setFromAxisAngle(_v.set(0, 1, 0), k.ry), _s.set(1, 1, 1))); });
    this.crateMesh.frustumCulled = false; this.crateMesh.computeBoundingSphere();
    this.scene.add(this.crateMesh);
    this.crateCount = all.length;
  }

  // ---------------------------------------------------------------- streaming de colisores
  _chunkColliders(ch, body) {
    const { R, rw } = this;
    const boxes = COLLIDERS[ch.t] || [[0, 0, 0, 0.5, 0.5, 0.5]], g = ch.v || ch;
    ch.cols = [];
    if (g.fora) return; // peça fora do contorno (bug 5): escondida e sem colisor
    for (const bx of boxes) {
      const o = _v.set(bx[0] * g.sx, bx[1] * g.sy, bx[2] * g.sz).applyQuaternion(ch.q);
      const col = rw.createCollider(R.ColliderDesc.cuboid(bx[3] * g.sx, bx[4] * g.sy, bx[5] * g.sz).setTranslation(g.x + o.x, g.y + o.y, g.z + o.z).setRotation(ch.q).setFriction(0.7), body);
      ch.cols.push(col); this.owner.set(col.handle, { type: 'chunk', ref: ch });
    }
  }
  _dropCols(ch) { if (ch.cols) { for (const c of ch.cols) { this.owner.delete(c.handle); this.rw.removeCollider(c, true); } ch.cols = null; } }
  _subCollider(s, body) {
    s.col_ = this.rw.createCollider(this.R.ColliderDesc.cuboid(s.sx / 2, s.sy / 2, s.sz / 2).setTranslation(s.x, s.y, s.z).setRotation(s.q).setFriction(0.7), body);
    this.owner.set(s.col_.handle, { type: 'sub', ref: s });
  }
  _treeCollider(t, body) {
    const col = this.rw.createCollider(this.R.ColliderDesc.cylinder(1.6 * t.s, 0.22 * t.s).setTranslation(t.x, 1.6 * t.s, t.z), body);
    t.col = col; this.owner.set(col.handle, { type: 'tree', ref: t });
  }
  // ---------------------------------------------------------------- mesas (furniture.js)
  // Mesas geradas por prédio (posição depende só do prédio: a ordem de geração não muda nada).
  // Na largada: só as perto do início; o resto aos poucos (tablesTick) ou na hora em que um setor vai ganhar colisão.
  _tables() {
    this.tables = []; this._tblDone = 0; this._tblJob = null;
    for (const b of this.buildings) { b.tables = []; b.tblReady = false; }
    const [sx, sz] = this.map.spawn;
    this._tblQueue = this.buildings.slice().sort((a, b) => Math.hypot(b.cx - sx, b.cz - sz) - Math.hypot(a.cx - sx, a.cz - sz)); // o mais perto fica no fim (pop)
    const t0 = performance.now();
    for (const b of this.buildings) if (Math.hypot(b.cx - sx, b.cz - sz) < 80) this._genTables(b);
    this.tableBuildMs = performance.now() - t0; this.tableAllMs = this.tableBuildMs;
    this.tableMesh = new THREE.InstancedMesh(tableGeometry(), desvanecer(new THREE.MeshLambertMaterial({ vertexColors: true }), this._uMesa = { value: new THREE.Vector4(0, 0, 18, 23.5) }, { chave: 'mesa' }), 160); // streaming-v1: pontilhado de 18 a 23,5 m (eram 24 m de uma vez)
    this.tableMesh.userData.pzFade = { u: this._uMesa, cam: true };
    this.tableMesh.count = 0; this.tableMesh.frustumCulled = false; this.tableMesh.receiveShadow = this.Q.sombra ?? this.Q.level >= 1;
    this.scene.add(this.tableMesh); this._tblAt = null; this._tblT = 0;
  }
  _genTables(b) {
    if (b.tblReady) return;
    const J = this._tblJob;
    if (J && J.b === b) { // já estava sendo gerado aos poucos: termina agora (mesmo resultado)
      const t0 = performance.now(); let r; do r = J.it.next(); while (!r.done); this._tblJob = null;
      return this._putTables(b, r.value, J.ms + performance.now() - t0);
    }
    const t0 = performance.now();
    this._putTables(b, placeTables(this, b, b.info), 0, t0);
  }
  _putTables(b, list, ms, t0) {
    b.tblReady = true;
    list.forEach((t, k) => {
      const tb = { ...t, id: b.id * 8 + k, b: b.id, top: TABLE.floorY + TABLE.h, col: null, alive: true }; // id estável: prédio + número
      this.tables.push(tb); b.tables.push(tb); b.cell.tables.push(tb);
    });
    this._tblDone++; this.tableAllMs = (this.tableAllMs || 0) + ms + (t0 !== undefined ? performance.now() - t0 : 0);
  }
  _cellTables(c) { if (!c.tblReady) { for (const b of c.blds) this._genTables(b); c.tblReady = true; } }
  // gera mesas pendentes até o prazo (chamado todo quadro); devolve true quando todas existem
  // Cada prédio é gerado por um gerador que pausa entre tentativas (placeTablesGen): o prazo vale DENTRO do prédio
  // (antes só entre prédios: 1 prédio grande custava 8–23 ms de uma vez, até 81 ms no processador 4× lento).
  tablesTick(ms) {
    const q = this._tblQueue; if (!q || (!q.length && !this._tblJob)) return true;
    const end = performance.now() + ms;
    while (performance.now() < end) {
      if (!this._tblJob) {
        if (!q.length) break;
        const b = q.pop(); if (b.tblReady) continue;
        this._tblJob = { b, it: placeTablesGen(this, b, b.info), ms: 0 };
      }
      const J = this._tblJob, t0 = performance.now(); let r;
      do r = J.it.next(); while (!r.done && performance.now() < end);
      J.ms += performance.now() - t0;
      if (r.done) { this._tblJob = null; this._putTables(J.b, r.value, J.ms); }
    }
    return !q.length && !this._tblJob;
  }
  ensureAllTables() { while (!this.tablesTick(1000)); return this.tables.length; }
  // só as mesas a até 24 m da câmera são desenhadas (interiores só aparecem de perto): 1 chamada de desenho
  _tablesNear(cx, cz) {
    if (this._tblAt && Math.hypot(this._tblAt[0] - cx, this._tblAt[1] - cz) < 2 && this.time - this._tblT < 0.5) return;
    this._tblAt = [cx, cz]; this._tblT = this.time;
    const m = this.tableMesh, R2 = 24 * 24; let n = 0;
    const c0 = this.cellNear(cx, cz);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const c = this.cells[(c0.cz + dz) * this.NX + c0.cx + dx]; if (!c || c0.cx + dx < 0 || c0.cx + dx >= this.NX) continue;
      this._cellTables(c);
      for (const t of c.tables) {
        if (!t.alive || n >= m.instanceMatrix.count) continue;
        if ((t.x - cx) ** 2 + (t.z - cz) ** 2 > R2) continue;
        m.setMatrixAt(n++, _m.compose(_p.set(t.x, TABLE.floorY, t.z), _q.setFromAxisAngle(_v.set(0, 1, 0), t.ry), _s.set(t.w / TABLE.big[0], 1, t.d / TABLE.big[1])));
      }
    }
    m.count = n; m.instanceMatrix.needsUpdate = true; m.visible = n > 0;
  }
  _tableCollider(t, body) {
    const h = t.top / 2;
    const col = this.rw.createCollider(this.R.ColliderDesc.cuboid(t.w / 2, h, t.d / 2).setTranslation(t.x, h, t.z).setRotation(yq(t.ry)), body);
    t.col = col; this.owner.set(col.handle, { type: 'table', ref: t });
  }
  _crateCollider(k, body) {
    const col = this.rw.createCollider(this.R.ColliderDesc.cuboid(0.4, 0.4, 0.4).setTranslation(k.x, 0.4, k.z).setRotation(yq(k.ry)), body);
    k.col = col; this.owner.set(col.handle, { type: 'crate', ref: k });
  }
  // Carrega um setor aos poucos até o prazo (relógio real). Cada peça só ganha colisor se ainda não tiver
  // (assim uma parede quebrada durante o carregamento não fica com colisor duplicado). Retorna true quando terminou.
  _loadStep(c, deadline) {
    if (c.loaded) return true;
    this._cellTables(c); // mesas deste setor existem antes de ganharem colisão (normalmente já geradas pelo tablesTick)
    if (c.unloading) { c.unloading = false; c.phase = 0; c.cur = 0; }
    if (!c.body) { if (!this.staticBody) this.staticBody = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed()); c.body = this.staticBody; c.phase = 0; c.cur = 0; }
    const lists = [c.chunks, c.subs, c.doors, c.trees, c.crates, c.tables];
    while (c.phase < 6) {
      const L = lists[c.phase];
      while (c.cur < L.length) {
        const o = L[c.cur++];
        switch (c.phase) {
          case 0: if (o.alive && !o.fractured && !o.cols) this._chunkColliders(o, c.body); break;
          case 1: if (o.alive && !o.col_) this._subCollider(o, c.body); break;
          case 2: if (o.alive && !o.col && !this.movingDoors.has(o)) this._doorCollider(o, c.body); break;
          case 3: if (o.alive && !o.body && !o.col) this._treeCollider(o, c.body); break;
          case 4: if (o.alive && !o.col) this._crateCollider(o, c.body); break;
          case 5: if (o.alive && !o.col) this._tableCollider(o, c.body); break;
        }
        if ((c.cur & 3) === 0 && performance.now() > deadline) return false;
      }
      c.phase++; c.cur = 0;
    }
    c.loaded = true;
    return true;
  }
  _loadCell(c) { this._loadStep(c, Infinity); }
  // descarrega em fatias: tira colisor por colisor até o prazo; no fim remove o corpo vazio
  _unloadStep(c, deadline) {
    if (!c.body) return true;
    if (!c.unloading) { c.unloading = true; c.loaded = false; c.uphase = 0; c.ucur = 0; }
    const lists = [c.chunks, c.subs, c.doors, c.trees, c.crates, c.tables], rw = this.rw;
    const drop = (col) => { this.owner.delete(col.handle); rw.removeCollider(col, false); };
    while (c.uphase < 6) {
      const L = lists[c.uphase];
      while (c.ucur < L.length) {
        const o = L[c.ucur++];
        switch (c.uphase) {
          case 0: if (o.cols) { for (const k of o.cols) drop(k); o.cols = null; } break;
          case 1: if (o.col_) { drop(o.col_); o.col_ = null; } break;
          case 2: case 3: case 4: case 5: if (o.col) { drop(o.col); o.col = null; } break;
        }
        if ((c.ucur & 3) === 0 && performance.now() > deadline) return false;
      }
      c.uphase++; c.ucur = 0;
    }
    c.body = null; c.unloading = false; c.phase = 0; c.cur = 0; // o corpo compartilhado fica
    return true;
  }
  // setor aceitando colisores novos (com corpo e não está sendo descarregado)
  _live(c) { return c && c.body && !c.unloading; }
  _unloadCell(c) {
    if (!c.body) return;
    c.unloading = false; this._unloadStep(c, Infinity); c.loaded = false;
  }

  // setores cuja área fica a menos de CRIT metros do jogador: precisam estar prontos para ele se mover
  _rectDist(c, x, z) {
    const x0 = c.cx * CELL - this.W / 2, z0 = c.cz * CELL - this.H / 2;
    const dx = Math.max(x0 - x, 0, x - (x0 + CELL)), dz = Math.max(z0 - z, 0, z - (z0 + CELL));
    return Math.hypot(dx, dz);
  }
  _critCells(x, z) {
    const c0 = this.cellNear(x, z);
    const out = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= this.NX || Z >= this.NZ) continue;
      const c = this.cells[Z * this.NX + X]; if (this._rectDist(c, x, z) <= this.CRIT) out.push(c);
    }
    return out;
  }
  areaReady(x, z) { return this._critCells(x, z).every(c => c.loaded); }

  // Chamado a cada quadro com a duração REAL do quadro (ms). Usa fatias de tempo medidas no relógio:
  // pronto -> fatia pequena (proporcional ao quadro); área crítica pendente -> fatia maior até ficar pronta.
  streamTick(px, pz, frameMs) {
    const t0 = performance.now(), st = this.sstat;
    this._postesPerto(px, pz);
    const c0 = this.cellNear(px, pz);
    const LR = 2;
    if (c0 !== this._qc || Math.hypot(px - this._qx, pz - this._qz) > 8) {
      this._qc = c0; this._qx = px; this._qz = pz; this._queue = [];
      for (let dz = -LR; dz <= LR; dz++) for (let dx = -LR; dx <= LR; dx++) {
        const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= this.NX || Z >= this.NZ) continue;
        const c = this.cells[Z * this.NX + X]; this._queue.push([this._rectDist(c, px, pz), c]);
      }
      this._queue.sort((a, b) => a[0] - b[0]);
    }
    const crit = this._critCells(px, pz);
    const wasReady = crit.every(c => c.loaded);
    // fatias proporcionais ao quadro real: mesmo ritmo de trabalho por segundo, sem pesar num quadro curto
    const fm = Math.min(100, Math.max(8, frameMs || 16));
    const budget = wasReady ? Math.max(1.5, fm * 0.12) : Math.max(6, fm * 0.2);
    const deadline = t0 + budget;
    let pending = 0;
    for (const [, c] of this._queue) {
      if (c.loaded) continue;
      if (performance.now() >= deadline) { pending++; continue; }
      if (!this._loadStep(c, deadline)) pending++;
    }
    // descarrega setores distantes com fatia própria (pelo menos 1 por quadro), para a física não acumular
    // descarga: parcela garantida a cada quadro (1 ms livre / 0,5 ms na espera) + o que sobrou da carga
    const uDeadline = Math.max(deadline, performance.now() + (wasReady ? Math.max(1, fm * 0.05) : 0.5));
    for (const c of this.cells) {
      if (!c.body || (Math.abs(c.cx - c0.cx) <= LR + 1 && Math.abs(c.cz - c0.cz) <= LR + 1)) continue;
      if (performance.now() > uDeadline && c !== this._uCur) continue;
      this._uCur = c;
      if (this._unloadStep(c, uDeadline)) { st.unloads++; this._uCur = null; } else break;
    }
    this.ready = crit.every(c => c.loaded);
    const ms = performance.now() - t0;
    st.last = ms; st.max = Math.max(st.max, ms); st.pending = pending; st.budget = budget; st.maxReady = wasReady ? Math.max(st.maxReady || 0, ms) : (st.maxReady || 0);
  }

  // forçado (síncrono): usado só por testes e ferramentas; o jogo usa streamTick
  updateStreaming(px, pz, force = false) {
    if (!force) return this.streamTick(px, pz, 16);
    const c0 = this.cellAt(px, pz); if (!c0) return;
    const LR = 2;
    for (let dz = -LR; dz <= LR; dz++) for (let dx = -LR; dx <= LR; dx++) {
      const x = c0.cx + dx, z = c0.cz + dz; if (x < 0 || z < 0 || x >= this.NX || z >= this.NZ) continue;
      this._loadCell(this.cells[z * this.NX + x]);
    }
    for (const c of this.cells) if (c.body && (Math.abs(c.cx - c0.cx) > LR + 1 || Math.abs(c.cz - c0.cz) > LR + 1)) this._unloadCell(c);
    this.ready = this.areaReady(px, pz);
  }

  // ---------------------------------------------------------------- visibilidade
  // streaming-v1: a troca perto↔longe de um quarteirão é animada (lodT s) em PONTILHADO: os dois LODs são desenhados juntos e cada pixel
  // é de um só (mesmo ruído, fatores complementares). Quarteirão que ainda não estava à vista troca na hora. Histerese de lodHist metros.
  updateVisibility(cam, viewDist) {
    const cx = cam.position.x, cz = cam.position.z;
    const agora = performance.now(), dt = this._visT ? Math.min(0.1, (agora - this._visT) / 1000) : 0; this._visT = agora;
    if (this._aquecer > 0 && --this._aquecer === 0) for (const m of this._aquecerM) { this.scene.remove(m); m.dispose(); }
    if (this.tableMesh) this._tablesNear(cx, cz);
    for (const bl of this.blocks.values()) {
      const d = Math.hypot(bl.center.x - cx, bl.center.z - cz) - bl.radius;
      const vis = d < viewDist;
      const near = bl.near ? d < this.lodDist + this.lodHist : d < this.lodDist;
      if (near !== bl.near) { bl.near = near; if (!bl.visto || !vis) bl.fN = near ? 1 : 0; }
      const alvo = near ? 1 : 0;
      if (bl.fN === undefined) bl.fN = alvo;
      if (bl.fN !== alvo) bl.fN = alvo > bl.fN ? Math.min(1, bl.fN + dt / this.lodT) : Math.max(0, bl.fN - dt / this.lodT);
      const meio = bl.fN > 0 && bl.fN < 1;
      if (meio && !bl.lodM) { bl.lodM = this._lodPool.pop() || this._lodMats(); this._lodTroca(bl, true); }
      else if (!meio && bl.lodM) { this._lodTroca(bl, false); this._lodPool.push(bl.lodM); bl.lodM = null; }
      if (bl.lodM) bl.lodM.U.value.x = bl.fN;
      const vN = vis && bl.fN > 0, vF = vis && bl.fN < 1;
      for (const m of bl.meshes) m.visible = vN;
      for (const m of bl.farMeshes) m.visible = vF;
      if (bl.floorMesh) bl.floorMesh.visible = vN; // streaming-v1: junto com o LOD de perto (pontilhado igual)
      bl.visto = vis;
      if (bl.dirty) { for (const m of bl.meshes) m.instanceMatrix.needsUpdate = true; for (const m of bl.farMeshes) m.instanceMatrix.needsUpdate = true; bl.dirty = false; }
    }
    this.nat.update(cam, viewDist);
  }
  // conjunto de materiais da troca (um por quarteirão em troca; mesmo programa para todos: só o uniform muda)
  _lodMats() {
    const U = { value: new THREE.Vector4(1, 0, 0, 0) }, o = { modo: 'valor', chave: 'lodCasa' }, oi = { ...o, inverso: true };
    return { U, house: desvanecer(clonarComGanchos(this.mats.house), U, o), glass: desvanecer(clonarComGanchos(this.mats.glass), U, o),
      wall: desvanecer(clonarComGanchos(this.mats.wallFar), U, oi), roof: desvanecer(clonarComGanchos(this.mats.roofFar), U, oi) };
  }
  _lodTroca(bl, liga) {
    const M = bl.lodM, mats = this.mats;
    for (const m of bl.floorMesh ? [...bl.meshes, bl.floorMesh] : bl.meshes) m.material = liga ? (m.material === mats.glass ? M.glass : M.house) : (m.material === M.glass ? mats.glass : mats.house);
    for (const m of bl.farMeshes) m.material = liga ? (m.material === mats.wallFar ? M.wall : M.roof) : (m.material === M.wall ? mats.wallFar : mats.roofFar);
  }
  // compila os programas da troca na abertura (malhas de 1 instância minúscula embaixo do chão, desenhadas 3 quadros)
  _aquecerLod() {
    const M = this._lodMats(); this._lodPool.push(M); this._aquecerM = []; this._aquecer = 3;
    for (const [geo, mat] of [[this.T.plain, M.house], [this.T.pane, M.glass], [this.box, M.wall], [this.box, M.roof]]) {
      const m = new THREE.InstancedMesh(geo, mat, 1); m.setMatrixAt(0, _m.compose(_p.set(0, -400, 0), _q.identity(), _s.set(1e-3, 1e-3, 1e-3))); m.setColorAt(0, _c.set(0xffffff));
      m.frustumCulled = false; m.name = 'aquecer:lod'; this.scene.add(m); this._aquecerM.push(m); }
  }
  // parede de longe: instância com o azul da cor negativo = oitão (a caixa vira prisma: os vértices de cima vão para o meio)
  _paredeLonge() {
    encadearShader(this.mats.wallFar, 'oitaoLonge', (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING_COLOR
  if (instanceColor.z < 0.0 && transformed.y > 0.0) transformed.x = 0.0;
#endif`).replace('#include <color_vertex>', `#include <color_vertex>
#ifdef USE_INSTANCING_COLOR
  if (instanceColor.z < 0.0) vColor.z = -instanceColor.z - 1.0;
#endif`);
    });
  }

  // ---------------------------------------------------------------- dano e destruição
  hitStatic(own, dmg, point, dir, force, rad = 0.5) {
    if (own.type === 'base') return this.game.sobrev ? this.game.sobrev.base.dano(own.ref, dmg, point, dir, force) : false; // sobrevivencia-v1: peças construídas
    if (own.type === 'divisoria' || own.type === 'escada' || own.type === 'movel' || own.type === 'quintal' || own.type === 'muroq') return this.interiores.hit(own, dmg, point, dir, force);
    if (own.type === 'sub') return this._damageSubs(own.ref.parent, point, dmg, rad, dir, force);
    if (own.type === 'door') return this.hitDoor(own.ref, dmg, point, dir, force);
    return this.damageChunk(own.ref, dmg, point, dir, force, rad);
  }
  damageChunk(ch, dmg, point, dir, force, rad = 0.5) {
    if (!ch.alive) return false;
    if (ch.fractured) return this._damageSubs(ch, point, dmg, rad, dir, force);
    if (point && this._noVao(ch, point)) return this.quebraVidro(ch, point, dir, force); // vidro quebra sozinho (a parede fica)
    ch.hp -= dmg;
    this.fx.burst(point, 6, ch.kind === 1 ? 0x8c6a55 : 0xcfc8b8, 3, 0.18);
    if (ch.hp > 0) return false;
    if (FRACT.has(ch.t) && this._fracture(ch)) { this._damageSubs(ch, point, Math.max(dmg, 30), rad + 0.1, dir, force); return true; }
    this.destroyChunk(ch, dir, force, true);
    this.checkSupport(this.buildings[ch.b]);
    return true;
  }
  // Etapa 5 (A2): vão da escada — a placa da laje sai como peça já destruída (sem destroço, sem recalcular apoio: laje não
  // sustenta nada); o carregador de setores ignora peça morta, então nenhum colisor é recriado para ela.
  abrirVaoEscada(ch) {
    if (!ch.alive) return false;
    ch.alive = false; ch.poco = true; this._hideStatic(ch); this.buildings[ch.b].alive--;
    return true;
  }
  _hideStatic(ch) {
    ch.mesh.setMatrixAt(ch.inst, ZERO); if (ch.fmesh) ch.fmesh.setMatrixAt(ch.finst, ZERO); if (ch.gmesh) ch.gmesh.setMatrixAt(ch.ginst, ZERO);
    this.buildings[ch.b].cell.block.dirty = true;
    this._dropCols(ch);
    if (ch.door && ch.door.alive) this._quebraPorta(ch.door, null, 0); // a porta cai junto (no material dela)
  }
  // Cidade parte 3: a peça racha nas células da fratura PRÉ-CALCULADA (tipo Voronoi, data/fratura.json; Leve ~11, Médio/Alto ~20
  // células). Cada célula é desenhada numa malha única (Lote "parede_rachada"): reboco da casa dos dois lados e TIJOLO nas bordas
  // (o buraco mostra tijolo). Colisor de cada célula = caixa da célula. Sem o arquivo (ou Lote cheio): grade de quadrados antiga.
  _fracture(ch) {
    const g = ch.v || ch; if (g.fora) return false; // geometria desenhada (bug 5: peça recortada no contorno)
    const tipo = FRAT_T[ch.t], vs = this.frat && tipo && this.frat[tipo] && this.frat[tipo][this.Q.level ? 'A' : 'L'];
    const cells = vs && vs[ch.id % vs.length];
    if (!cells || this.lote.n - this.lote.usados < cells.length) return this._fractureGrade(ch);
    const cell = this.buildings[ch.b].cell, barra = BARRA_T.has(ch.t), q = ch.q, hz = g.sz / 2;
    const sh = pzShiftCPU(1, [ch.cv ? ch.cv[0] : 0, 0, 0]), [u0, v0, u1, v1] = UV_P, [b0, c0, b1, c1] = UV_B;
    ch.fractured = true; ch.subs = [];
    this._hideStatic(ch);
    const A = { p: [], n: [], u: [], c: [], t: [], r: [] }, I = [];
    for (const cl of cells) {
      const P = cl.p, n = P.length; A.p.length = A.n.length = A.u.length = A.c.length = A.t.length = A.r.length = I.length = 0;
      let x0 = 1, x1 = -1, y0 = 1, y1 = -1;
      for (const [lx, ly] of P) { x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly); }
      const put = (lx, ly, z, nx, ny, nz, uu, vv, cr, cg, cb, t, r) => {
        _v.set(lx * g.sx, ly * g.sy, z).applyQuaternion(q); A.p.push(g.x + _v.x, g.y + _v.y, g.z + _v.z);
        _v.set(nx, ny, nz).applyQuaternion(q); A.n.push(_v.x, _v.y, _v.z); A.u.push(uu, vv); A.c.push(cr, cg, cb); A.t.push(t); A.r.push(r);
      };
      for (const lado of [-1, 1]) for (const [lx, ly] of P) { // faces de reboco (−z = rua)
        const k = barra && ly < -0.2 ? 0.5 + Math.max(0, ly + 0.5) / 0.3 * 0.22 : 1;
        put(lx, ly, lado * hz, 0, 0, lado, u0 + (u1 - u0) * (lx + 0.5) + sh[0], v0 + (v1 - v0) * (ly + 0.5) + sh[1], ch.col.r * k, ch.col.g * k, ch.col.b * k, 1, 1);
      }
      for (let i = 1; i < n - 1; i++) I.push(0, i + 1, i, n, n + i, n + i + 1);
      for (let i = 0; i < n; i++) { // bordas: tijolo sem tinta
        const a = P[i], b = P[(i + 1) % n], dx = (b[0] - a[0]) * g.sx, dy = (b[1] - a[1]) * g.sy, L = Math.hypot(dx, dy) || 1, nx = dy / L, ny = -dx / L, o = A.p.length / 3;
        const ua = b0 + (b1 - b0) * ((a[0] + a[1] + 1) * 0.5), ub = b0 + (b1 - b0) * ((b[0] + b[1] + 1) * 0.5);
        put(a[0], a[1], -hz, nx, ny, 0, ua, c0 + (c1 - c0) * 0.3, 0.85, 0.85, 0.85, 0, 0); put(b[0], b[1], -hz, nx, ny, 0, ub, c0 + (c1 - c0) * 0.3, 0.85, 0.85, 0.85, 0, 0);
        put(b[0], b[1], hz, nx, ny, 0, ub, c0 + (c1 - c0) * 0.42, 0.85, 0.85, 0.85, 0, 0); put(a[0], a[1], hz, nx, ny, 0, ua, c0 + (c1 - c0) * 0.42, 0.85, 0.85, 0.85, 0, 0);
        I.push(o, o + 1, o + 2, o, o + 2, o + 3);
      }
      const slot = this.lote.alloc(); if (slot < 0) break;
      this.lote.grava(slot, A, I);
      const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, o = _v.set(cx * g.sx, cy * g.sy, 0).applyQuaternion(q), m2 = cl.a * g.sx * g.sy;
      const k = barra && cy < -0.25 ? 0.62 : 1;
      const s = { parent: ch, x: g.x + o.x, y: g.y + o.y, z: g.z + o.z, q, sx: (x1 - x0) * g.sx * 0.96, sy: (y1 - y0) * g.sy * 0.96, sz: g.sz, m2,
        col: k < 1 ? ch.col.clone().multiplyScalar(k) : ch.col, hp: 18 + 14 * m2, alive: true, slot, col_: null };
      ch.subs.push(s); cell.subs.push(s);
      if (this._live(cell)) this._subCollider(s, cell.body);
    }
    ch.subTotal = ch.subs.length;
    this._vaoQuebra(ch, g);
    return true;
  }
  // o que estava no vão quando a parede racha: vidro (cacos), porta de enrolar (chapa entortada)
  _vaoQuebra(ch, g) {
    const hole = HOLES[ch.t] || (ch.t === 'roll' ? HOLES.shop : null); if (!hole) return;
    const o = _v.set((hole[0] + hole[1]) / 2 * g.sx, (hole[2] + hole[3]) / 2 * g.sy, 0).applyQuaternion(ch.q), cx = g.x + o.x, cy = g.y + o.y, cz = g.z + o.z;
    const w = (hole[1] - hole[0]) * g.sx, h = (hole[3] - hole[2]) * g.sy;
    if (temVidro(ch) && !ch.vidroQuebrado) this._cacos(ch, cx, cy, cz, w, h, null, 0);
    if (ch.t === 'roll') { for (let k = 0; k < 2; k++) this._peca('metal', cx + (Math.random() - 0.5) * w * 0.4, cy + (k - 0.5) * h * 0.4, cz, ch.q, w * 0.45, h * 0.4, 0.04, _c.setRGB(0.6, 0.62, 0.64).clone(), null, null, 1); this.audio.metal(_p.set(cx, cy, cz)); }
  }
  // grade de quadrados (reserva: sem data/fratura.json ou malha de rachaduras cheia)
  _fractureGrade(ch) {
    const g = ch.v || ch; if (g.fora) return false;
    const nx = Math.max(2, Math.round(g.sx / 0.62)), ny = Math.max(2, Math.round(g.sy / 0.72));
    if (this.subPool.room() < nx * ny) return false;
    const hole = HOLES[ch.t] || (ch.t === 'roll' || ch.t === 'shop' ? HOLES.shop : null);
    const barra = BARRA_T.has(ch.t);
    const cell = this.buildings[ch.b].cell, dark = ch.col.clone().multiplyScalar(0.72);
    ch.fractured = true; ch.subs = [];
    this._hideStatic(ch);
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
      const lx = -0.5 + (i + 0.5) / nx, ly = -0.5 + (j + 0.5) / ny;
      if (hole && lx > hole[0] && lx < hole[1] && ly > hole[2] && ly < hole[3]) continue;
      const o = _v.set(lx * g.sx, ly * g.sy, 0).applyQuaternion(ch.q);
      const s = { parent: ch, x: g.x + o.x, y: g.y + o.y, z: g.z + o.z, q: ch.q, sx: g.sx / nx + 0.005, sy: g.sy / ny + 0.005, sz: g.sz, m2: g.sx * g.sy / (nx * ny),
        col: barra && ly < -0.2 ? dark : ch.col, hp: 25, alive: true, inst: this.subPool.alloc(), col_: null };
      this.subPool.mesh.setMatrixAt(s.inst, _m.compose(_p.set(s.x, s.y, s.z), s.q, _s.set(s.sx, s.sy, s.sz)));
      this.subPool.mesh.setColorAt(s.inst, encCol(s.col, ch.cv && [ch.cv[0], 0, 0])); // quadrados: reboco ou tijolo do prédio
      ch.subs.push(s); cell.subs.push(s);
      if (this._live(cell)) this._subCollider(s, cell.body);
    }
    this.subPool.mesh.instanceMatrix.needsUpdate = true; this.subPool.mesh.instanceColor.needsUpdate = true;
    ch.subTotal = ch.subs.length;
    this._vaoQuebra(ch, g);
    return true;
  }
  _killSub(s, dir, force) {
    if (!s.alive) return; s.alive = false;
    if (s.slot !== undefined) this.lote.limpa(s.slot);
    else { this.subPool.release(s.inst); this.subPool.mesh.instanceMatrix.needsUpdate = true; }
    if (s.col_) { this.owner.delete(s.col_.handle); this.rw.removeCollider(s.col_, true); s.col_ = null; }
    this._wakeNear(s.x, s.y, s.z, 1);
    const ch = s.parent, mat = ch.kind === 0 ? 'alvenaria' : materialDaPeca(ch);
    // pedaço grande da célula cai (às vezes em 2), + lascas e pó
    const big = s.m2 > 0.5 && this.Q.level >= 1 ? 2 : 1;
    for (let k = 0; k < big; k++) {
      const o = _v.set(big > 1 ? (k - 0.5) * s.sx * 0.45 : 0, 0, 0).applyQuaternion(s.q);
      this._peca(mat, s.x + o.x, s.y + o.y, s.z + o.z, s.q, s.sx * (big > 1 ? 0.5 : 0.9), s.sy * 0.9, s.sz * 0.92, s.col, ch.cv, dir, force);
    }
    this.desfaz(mat, s.x, s.y, s.z, s.sx * 0.8, s.sy * 0.8, Math.max(0.12, s.sz), s.col, ch.cv, dir, force, s.q, false, this.Q.level ? 9 : 5); // + caquinhos da célula (parte 3; a parede tem ~11–20 células)
    this.fx.dust(_p.set(s.x, s.y, s.z), this.Q.level ? 3 : 2, 0xc9c1b0, Math.sqrt(s.m2));
  }
  _damageSubs(ch, point, dmg, rad, dir, force) {
    if (!ch.subs) return false;
    let killed = 0, near = null, nd = 1e9;
    for (const s of ch.subs) {
      if (!s.alive) continue;
      const d = Math.hypot(s.x - point.x, s.y - point.y, s.z - point.z);
      if (d < nd) { nd = d; near = s; }
      if (d < rad) { s.hp -= dmg * (d < rad * 0.6 ? 1 : 0.75); if (s.hp <= 0) { this._killSub(s, dir, force); killed++; } }
    }
    if (!killed && near) { near.hp -= dmg; if (near.hp <= 0) { this._killSub(near, dir, force); killed++; } }
    this.fx.burst(point, 8, 0xcfc8b8, 3, 0.2);
    if (killed) this.audio.crumble(point, 0.6);
    const alive = ch.subs.reduce((a, s) => a + (s.alive ? 1 : 0), 0);
    if (alive < ch.subTotal * 0.25) {
      for (const s of ch.subs) this._killSub(s, null, 0);
      ch.alive = false; this.buildings[ch.b].alive--;
      this.checkSupport(this.buildings[ch.b]);
    }
    return killed > 0;
  }

  wake(d) { if (d && d.fixed) { d.body.setBodyType(this.R.RigidBodyType.Dynamic, true); d.fixed = false; d.sleep = false; } }
  _wakeNear(x, y, z, r) {
    for (const d of this.debris) if (d.fixed) { const p = d.body.translation(); if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r && p.y > y - r) this.wake(d); }
    // entulho já fundido que estava em cima do que caiu: sai da malha (não fica flutuando)
    if (this.entulho && y > 1) { const E = this.entulho; for (let s = 0; s < E.hw; s++) { const o = E.dono[s]; if (o && o.y !== undefined && o.y > y - 0.3 && Math.abs(o.x - x) < r && Math.abs(o.z - z) < r) { o.solta(); E.limpa(s); } } }
  }
  _removeStatic(ch) {
    ch.alive = false;
    this._wakeNear(ch.x, ch.y, ch.z, Math.max(ch.sx, ch.sz) * 0.6 + 1);
    this._hideStatic(ch);
    this.buildings[ch.b].alive--;
  }

  destroyChunk(ch, dir, force, shatter) {
    this._removeStatic(ch);
    const pc = _p.set(ch.x, ch.y, ch.z), mat = materialDaPeca(ch);
    if (mat === 'metal') this.audio.metal(pc); else this.audio.crumble(pc, ch.kind === 1 ? 0.7 : 1);
    this.fx.burst(pc, 10, 0xbdb6a6, 4, 0.35); this.fx.dust(pc, this.Q.level ? 5 : 3, 0xc9c1b0, 1.2);
    const g = ch.v || ch; if (g.fora) return; // peça escondida (fora do contorno): não vira destroço
    if (temVidro(ch) && !ch.vidroQuebrado) { const h = HOLES[ch.t] || HOLES.shop; this._cacos(ch, g.x, g.y, g.z, (h[1] - h[0]) * g.sx, (h[3] - h[2]) * g.sy, dir, force); }
    if (shatter) this._shatter(g.x, g.y, g.z, ch.q, g.sx, g.sy, g.sz, ch.col, ch.kind === 0, dir, force, mat, ch.cv);
    else this._spawnBody(g.x, g.y, g.z, ch.q, [{ o: [0, 0, 0], s: [g.sx, g.sy, g.sz], col: ch.col, cv: ch.cv }], this._placa(ch), null, 0, 'whole');
  }
  // destroco-v1: móvel/eletrodoméstico/objeto de quintal quebrado (destroco_movel.js)
  _quebraMovel(o) { return quebraMovel(this, o); }
  _placa(ch) { return ch.kind === 2 ? this.debrisSlab : ch.kind === 1 && ch.t !== 'gable' ? this.debrisRoof : this.debrisWall; }

  // Cidade parte 3: quebra POR MATERIAL. mat = alvenaria | concreto | vidro | madeira | metal | aluminio | ferro | telha | tecido |
  // ceramica | plastico | lasca. Mantém a assinatura antiga (praça, mobília, quintal e divisórias chamam com o material no fim).
  _shatter(x, y, z, rot, sx, sy, sz, col, isWall, dir, force, mat, cv) {
    mat = mat || (isWall ? 'alvenaria' : 'lasca'); dir = dir ? new THREE.Vector3(dir.x, dir.y, dir.z) : null; force = force || 0;
    const q = _q.set(rot.x, rot.y, rot.z, rot.w).clone(), L = this.Q.level, R = Math.random;
    const dims = [sx, sy, sz], ord = [0, 1, 2].sort((a, b) => dims[b] - dims[a]), vol = sx * sy * sz;
    const P = (ox, oy, oz) => { const o = _v.set(ox, oy, oz).applyQuaternion(q); return [x + o.x, y + o.y, z + o.z]; };
    if (mat === 'vidro') { this._cacos(null, x, y, z, Math.max(sx, sz), sy, dir, force, q); return; }
    if (mat === 'madeira') { // tábuas ao longo do eixo maior + farpas
      const nT = Math.max(1, Math.min(L ? 4 : 3, Math.round(dims[ord[1]] / 0.22)));
      for (let k = 0; k < nT; k++) {
        const off = [0, 0, 0], s = dims.slice(); s[ord[1]] = dims[ord[1]] / nT * (0.8 + R() * 0.15); s[ord[0]] *= 0.55 + R() * 0.45;
        off[ord[1]] = (k + 0.5) * dims[ord[1]] / nT - dims[ord[1]] / 2; off[ord[0]] = (R() - 0.5) * (dims[ord[0]] - s[ord[0]]);
        const [px, py, pz] = P(off[0], off[1], off[2]);
        this._peca('madeira', px, py, pz, q, s[0], s[1], s[2], col, cv, dir, force * (0.6 + R() * 0.8), ord[0]);
      }
      this.desfaz('madeira', x, y, z, sx, sy, sz, col, cv, dir, force, q, false); this.audio.wood(_p.set(x, y, z)); return; // tábuas + madeirinhas
    }
    if (mat === 'metal' || mat === 'aluminio' || mat === 'ferro') { // chapa entortada (1–2 pedaços grandes, não vira pó)
      const n = dims[ord[0]] > 1.2 ? 2 : 1;
      for (let k = 0; k < n; k++) { const off = [0, 0, 0], s = dims.slice(); s[ord[0]] /= n; off[ord[0]] = (k + 0.5) * s[ord[0]] - dims[ord[0]] / 2; const [px, py, pz] = P(off[0], off[1], off[2]);
        this._peca('metal', px, py, pz, q, s[0], s[1], Math.max(0.03, s[2]), col, cv, dir, force); }
      if (vol > 0.02) this.desfaz('metal', x, y, z, sx, sy, sz, col, cv, dir, force, q, false); // + retalhos de chapa
      this.audio.metal(_p.set(x, y, z)); return;
    }
    if (mat === 'tecido') { // pano rasgado; móvel estofado grande também solta a armação de madeira
      this._peca('tecido', x, y, z, q, sx, sy, Math.min(sz, 0.1), col, cv, dir, force * 0.3);
      if (vol > 0.05) for (let k = 0; k < 2; k++) { const [px, py, pz] = P((k - 0.5) * sx * 0.5, -sy * 0.3, 0); this._peca('madeira', px, py, pz, q, sx * 0.8, 0.06, 0.08, _c.set(0x6a4a30).clone(), null, dir, force, 0); }
      return;
    }
    if (mat === 'telha') { // telhas soltas
      const n = Math.min(L ? 7 : 4, Math.max(2, Math.round(sx * sz / 0.5)));
      for (let k = 0; k < n; k++) { const [px, py, pz] = P((R() - 0.5) * sx * 0.8, (R() - 0.5) * sy, (R() - 0.5) * sz * 0.8); this._peca('telha', px, py, pz, q, 0.42, 0.2, 0.28, col, cv, dir, force * (0.5 + R())); }
      this.desfaz('telha', x, y, z, sx, sy, sz, col, cv, dir, force, q, false); return;
    }
    // alvenaria / concreto / cerâmica / plástico / lasca: pedaços de tamanhos variados (corte irregular nos 2 eixos maiores)
    const alv = mat === 'alvenaria' || mat === 'concreto';
    const nA = dims[ord[0]] > 1.6 ? (L ? 3 : 2) : dims[ord[0]] > 0.6 ? 2 : 1, nB = dims[ord[1]] > 1.4 ? 2 : 1;
    const cortes = (n) => { const c = [0]; for (let i = 1; i < n; i++) c.push(i / n + (R() - 0.5) * 0.5 / n); c.push(1); return c; };
    const cA = cortes(nA), cB = cortes(nB);
    for (let a = 0; a < nA; a++) for (let b = 0; b < nB; b++) {
      const off = [0, 0, 0], s = dims.slice();
      s[ord[0]] = (cA[a + 1] - cA[a]) * dims[ord[0]]; s[ord[1]] = (cB[b + 1] - cB[b]) * dims[ord[1]];
      off[ord[0]] = ((cA[a] + cA[a + 1]) / 2 - 0.5) * dims[ord[0]]; off[ord[1]] = ((cB[b] + cB[b + 1]) / 2 - 0.5) * dims[ord[1]];
      const jit = 0.82 + R() * 0.15, [px, py, pz] = P(off[0], off[1], off[2]);
      this._peca(alv ? mat : 'lasca', px, py, pz, q, s[0] * jit, s[1] * jit, s[2] * jit, col, cv, dir, force * (0.6 + R() * 0.8));
    }
    this.desfaz(alv ? mat : 'lasca', x, y, z, sx, sy, sz, col, cv, dir, force, q, false); // pedaços + caquinhos/lascas (parte 3)
    if (mat === 'ceramica') this.audio.glass(_p.set(x, y, z));
  }

  // Um destroço de um material: escolhe a forma (pool), a cor/código e se tem corpo físico (perto do jogador, dentro do teto) ou é
  // "leve" (gravidade simples, sem Rapier). eixo = eixo comprido (tábua).
  _peca(mat, x, y, z, rot, sx, sy, sz, col, cv, dir, force, eixo) {
    let pool = this._poolDe(mat), s = [sx, sy, sz], q = rot; const L = this.Q.level;
    if (pool === this.pools.tabua && eixo !== undefined && eixo !== 0) { // a geometria da tábua é comprida em x: gira para o eixo maior
      q = _q.set(rot.x, rot.y, rot.z, rot.w).clone().multiply(eixo === 1 ? Q_X2Y : Q_X2Z); s = eixo === 1 ? [sy, sx, sz] : [sz, sy, sx];
    }
    if (pool === this.pools.chapa) {
      if (Math.max(sx, sz) < 0.35 && sy > 4 * Math.max(sx, sz)) { pool = this.pools.barra; } // peça comprida e fina (poste, grade): barra entortada
      else s = [s[0], s[1], Math.max(s[2] * 8, Math.max(s[0], s[1]) * 0.35)]; // a chapa dobrada: espessura = 10% da profundidade
    }
    const c = this._corDe(pool, col, cv), vol = sx * sy * sz;
    const pl = this.game && this.game.player, d = pl ? Math.hypot(x - pl.pos.x, z - pl.pos.z) : 0;
    if (mat !== 'vidro' && mat !== 'tecido' && mat !== 'lamina' && vol > 0.003 && d < LIM.raioFis[L] && this.debris.length < LIM.corpos[L]) {
      const it = this._spawnBody(x, y, z, q, [{ o: [0, 0, 0], s, col: c, cv: null, enc: true }], pool, dir, force, 'piece');
      if (it) { it.mat = mat; this.est.corpos++; return it; }
    }
    return this._leve(pool, x, y, z, q, s, c, dir, force);
  }
  // cortina: o pano rasga em 2–3 pedaços que caem e deitam no chão (+ o varão); persiana: as lâminas soltam e caem (+ o trilho)
  _quebraPano(tipo, x, yTop, z, q, sx, sy, col, dir, force) {
    const R = Math.random, L = this.Q.level, Pt = (ox, oy) => { const o = _v.set(ox, oy, 0.06).applyQuaternion(q); return [x + o.x, o.y, z + o.z]; };
    if (tipo === 'persiana') {
      const n = L ? 9 : 5;
      for (let i = 0; i < n; i++) { const [px, oy, pz] = Pt((R() - 0.5) * sx * 0.2, -sy * (i + 0.5) / n); const qq = q.clone().multiply(_q.setFromEuler(_e.set((R() - 0.5) * 1.4, 0, (R() - 0.5) * 0.6)));
        this._peca('lamina', px, yTop + oy, pz, qq, sx * (0.85 + R() * 0.12), 0.006, 0.05, col, null, dir, (force || 1) * 0.4); }
      const [px, , pz] = Pt(0, 0); this._peca('lamina', px, yTop, pz, q, sx, 0.045, 0.06, _c.setRGB(0.95, 0.95, 0.93).clone(), null, dir, 0.5);
      this.audio.noise?.(0.5, 2600, 1, 0.25 * this.audio.vol(_p.set(x, yTop, z), 30), 'bandpass', 0.005, 1.2);
    } else {
      const n = L ? 3 : 2;
      for (let i = 0; i < n; i++) { const [px, oy, pz] = Pt(((i + 0.5) / n - 0.5) * sx, -sy * 0.5); this._peca('tecido', px, yTop + oy, pz, q, sx / n * 0.95, sy * (0.7 + R() * 0.25), 0.1, col, null, dir, 0.6); }
      const [px, , pz] = Pt(0, 0); this._peca('madeira', px, yTop, pz, q, sx, 0.025, 0.025, _c.set(0x5a3c22).clone(), null, dir, 0.6, 0);
      this.audio.noise?.(0.45, 900, 0.7, 0.2 * this.audio.vol(_p.set(x, yTop, z), 25), 'lowpass', 0.02, 0.7);
    }
  }
  _poolDe(mat) {
    const P = this.pools;
    return mat === 'alvenaria' ? P.pedra : mat === 'concreto' ? P.concreto : mat === 'vidro' ? P.caco : mat === 'madeira' ? P.tabua
      : (mat === 'metal' || mat === 'aluminio' || mat === 'ferro') ? P.chapa : mat === 'telha' ? P.telha : mat === 'tecido' ? P.pano : mat === 'lamina' ? P.lamina : P.lasca;
  }
  // cor da instância: cor + 2 × código (pedra: tijolo/reboco da casa; telha: colonial/fibrocimento; madeira: sem tinta forte)
  _corDe(pool, col, cv) {
    const c = col ? col.clone() : new THREE.Color(0.75, 0.72, 0.68);
    if (pool === this.pools.tabua) c.lerp(_c.setRGB(1, 1, 1), 0.55); // a textura de madeira já tem a cor: só puxa um pouco para o objeto
    if (pool === this.pools.pedra || pool === this.pools.telha) return encCol(c, [cv ? cv[0] : 0, 0, 0]).clone();
    return c;
  }
  // Parte 3 (pedido do responsável): o que quebra NÃO some — se desfaz em MUITOS pedacinhos do material (madeira → lascas/madeirinhas,
  // concreto/alvenaria → caquinhos, metal → retalhos de chapa e varetas, vidro → cacos, plástico → lascas), espalhados pelo volume da
  // peça, que caem, quicam e deitam no chão e viram entulho (malha única). Todos "leves" (sem corpo do Rapier); peça grande ainda solta
  // 1–3 pedaços médios com corpo (perto do jogador, dentro do teto). Quantidade pelo volume, teto por qualidade (LIM.miudos; Leve menor).
  desfaz(mat, x, y, z, sx, sy, sz, col, cv, dir, force, q, medios = true, nMax = 1e9) {
    const L = this.Q.level, R = Math.random, vol = Math.max(0.001, sx * sy * sz), teto = LIM.miudos[L];
    if (mat === 'vidro') { this._cacos(null, x, y, z, Math.max(sx, sz), sy, dir, force, q); return 0; }
    const n = Math.min(nMax, Math.max(L ? 6 : 4, Math.min(teto, Math.round(5 + Math.cbrt(vol) * teto * 0.9))));
    const mad = mat === 'madeira', met = mat === 'metal' || mat === 'aluminio' || mat === 'ferro', alv = mat === 'alvenaria' || mat === 'concreto' || mat === 'telha';
    const pool = mad ? this.pools.tabua : met ? this.pools.chapa : mat === 'concreto' ? this.pools.concreto : mat === 'telha' ? this.pools.telha : alv ? this.pools.pedra : this.pools.lasca;
    const c = this._corDe(pool, col, cv), q0 = q || null, d = dir ? new THREE.Vector3(dir.x, dir.y, dir.z) : null; // dir pode vir como {x,y,z} simples
    // tamanho dos pedacinhos acompanha a peça (peça pequena → farelo; grande → pedaços de até ~0,3 m), nunca blocos do tamanho do objeto
    const esc = Math.min(1, 0.35 + Math.cbrt(vol) * 0.45);
    for (let k = 0; k < n; k++) {
      const o = _v.set((R() - 0.5) * sx * 0.9, (R() - 0.5) * sy * 0.9, (R() - 0.5) * sz * 0.9); if (q0) o.applyQuaternion(q0);
      const s = mad ? [(0.1 + R() * 0.24) * esc + 0.04, 0.015 + R() * 0.02, 0.025 + R() * 0.035]   // madeirinha/lasca comprida e fina
        : met ? [(0.06 + R() * 0.16) * esc + 0.03, (0.05 + R() * 0.12) * esc + 0.02, 0.006]       // retalho de chapa
        : [(0.04 + R() * 0.12) * esc + 0.02, (0.03 + R() * 0.09) * esc + 0.02, (0.03 + R() * 0.1) * esc + 0.02]; // caquinho irregular
      _q.setFromEuler(_e.set(R() * 6.3, R() * 6.3, R() * 6.3));
      if (met && pool === this.pools.chapa && pool.room() < 2) break;
      this._leve(pool, x + o.x, y + o.y, z + o.z, _q.clone(), s, c, d, (force || 2) * (0.4 + R() * 0.9));
    }
    // peça grande: alguns pedaços médios com corpo (o resto é farelo), para o monte ter volume
    const nm = !medios ? 0 : vol > 1.2 ? 3 : vol > 0.25 ? 2 : vol > 0.06 ? 1 : 0;
    for (let k = 0; k < nm; k++) {
      const o = _v.set((R() - 0.5) * sx * 0.6, (R() - 0.3) * sy * 0.5, (R() - 0.5) * sz * 0.6); if (q0) o.applyQuaternion(q0);
      const m = Math.min(0.45, Math.cbrt(vol) * 0.4);
      this._peca(mad ? 'madeira' : met ? 'metal' : alv ? mat : 'lasca', x + o.x, y + o.y, z + o.z, q0 || _q.setFromAxisAngle(_v.set(0, 1, 0), R() * 6.3).clone(),
        m * (0.8 + R() * 0.5), mad ? 0.05 : m * (0.5 + R() * 0.4), m * (0.6 + R() * 0.4), col, cv, d, force, mad ? 0 : undefined);
    }
    this.est.miudos = (this.est.miudos || 0) + n;
    return n;
  }
  // lascas e cascalho pequenos (sempre leves)
  _lascas(mat, x, y, z, col, cv, n, dir, force) {
    const R = Math.random, pool = mat === 'madeira' ? this.pools.tabua : mat === 'telha' ? this.pools.telha : mat === 'vidro' ? this.pools.caco : mat === 'concreto' ? this.pools.concreto : this.pools.pedra;
    const c = this._corDe(pool, col, cv);
    for (let k = 0; k < n; k++) {
      const s = mat === 'madeira' ? [0.18 + R() * 0.2, 0.025, 0.035] : [0.07 + R() * 0.09, 0.05 + R() * 0.07, 0.05 + R() * 0.06];
      _q.setFromEuler(_e.set(R() * 6.3, R() * 6.3, R() * 6.3));
      this._leve(pool, x + (R() - 0.5) * 0.3, y + (R() - 0.5) * 0.3, z + (R() - 0.5) * 0.3, _q.clone(), s, c, dir, (force || 2) * (0.5 + R()));
    }
  }
  // cacos de vidro: finos, transparentes, brilhantes (material próprio), + som de vidro. ch = peça (marca vidro quebrado)
  _cacos(ch, x, y, z, w, h, dir, force, rot) {
    const L = this.Q.level, n = LIM.cacosVidro[L], R = Math.random, q0 = rot || (ch && ch.q) || _q.identity().clone();
    for (let k = 0; k < n; k++) {
      const o = _v.set((R() - 0.5) * w * 0.9, (R() - 0.5) * h * 0.9, 0).applyQuaternion(q0), s = 0.08 + R() * (L ? 0.22 : 0.18);
      const q = q0.clone().multiply(_q.setFromEuler(_e.set((R() - 0.5) * 1.2, (R() - 0.5) * 1.2, R() * 6.3)));
      const v = dir ? _p.copy(dir).multiplyScalar(0.6) : _p.set(0, 0, 0);
      this._leve(this.pools.caco, x + o.x, y + o.y, z + o.z, q, [s, s * (0.6 + R() * 0.8), 0.006], _c.setRGB(0.92 + R() * 0.08, 0.97, 1).clone(), v.lengthSq() ? v.clone() : null, (force || 1.5) * (0.4 + R() * 0.8));
    }
    this.est.cacos += n;
    this.fx.burst(_p.set(x, y, z), 10, 0xcfe6f0, 3, 0.25);
    this.audio.glass(_p.set(x, y, z));
  }
  // vidro sozinho: tiro/golpe no vão da janela/vitrine quebra só o vidro (a parede continua)
  quebraVidro(ch, point, dir, force) {
    if (!ch || !ch.alive || ch.vidroQuebrado || !temVidro(ch)) return false;
    ch.vidroQuebrado = true;
    if (ch.gmesh) { ch.gmesh.setMatrixAt(ch.ginst, ZERO); ch.gmesh.instanceMatrix.needsUpdate = true; }
    const g = ch.v || ch, h = HOLES[ch.t] || HOLES.shop, o = _v.set((h[0] + h[1]) / 2 * g.sx, (h[2] + h[3]) / 2 * g.sy, 0).applyQuaternion(ch.q);
    this._cacos(ch, g.x + o.x, g.y + o.y, g.z + o.z, (h[1] - h[0]) * g.sx, (h[3] - h[2]) * g.sy, dir, force || 2);
    this._colisoresVao(ch);
    return true;
  }
  // o ponto atingido está dentro do vão envidraçado?
  _noVao(ch, point) {
    if (!temVidro(ch) || ch.vidroQuebrado) return false;
    const g = ch.v || ch, h = HOLES[ch.t] || HOLES.shop, l = _v.set(point.x - g.x, point.y - g.y, point.z - g.z).applyQuaternion(_q.copy(ch.q).invert());
    const lx = l.x / g.sx, ly = l.y / g.sy;
    return lx > h[0] - 0.02 && lx < h[1] + 0.02 && ly > h[2] - 0.02 && ly < h[3] + 0.02;
  }
  _colisoresVao(ch) { /* o vão já não tem colisor (COLLIDERS só cobre a parede em volta): nada a fazer */ }

  // destroço sem corpo físico: cai com gravidade simples até o chão achado por 1 raio para baixo, quica 1–2 vezes e vira entulho
  _leve(pool, x, y, z, q, s, c, dir, force) {
    const L = this.Q.level;
    if (this.leves.length >= LIM.leves[L]) this._fundeLeve(this.leves[0], 0);
    while (pool.room() < 1) { const o = this._maisVelho(pool); if (!o) return null; if (o.body) this._removeItem(o); else this._fundeLeve(o, 0); }
    const inst = pool.alloc(); if (inst < 0) return null;
    pool.mesh.setColorAt(inst, c); pool.mesh.instanceColor.needsUpdate = true; pool.items++;
    const R = Math.random, f = (force || 1.5) * 0.35;
    const it = { pool, inst, x, y, z, q: q.clone ? q.clone() : new THREE.Quaternion(q.x, q.y, q.z, q.w), s, c: c.clone(), t: this.time,
      vx: ((dir ? dir.x : 0) + (R() - 0.5) * 0.8) * f, vy: ((dir ? dir.y : 0) + 0.3 + R() * 0.5) * f, vz: ((dir ? dir.z : 0) + (R() - 0.5) * 0.8) * f,
      w: new THREE.Vector3((R() - 0.5) * 9, (R() - 0.5) * 6, (R() - 0.5) * 9), fy: this._chao(x, y, z), r: Math.min(s[0], s[1], s[2]) * 0.5, quica: 0, parado: false };
    this.leves.push(it); this.debrisCount++; this.est.leves++;
    this._leveMatrix(it);
    return it;
  }
  _chao(x, y, z) {
    const R = this.R, hit = this.rw.castRay(new R.Ray({ x, y: y + 0.05, z }, { x: 0, y: -1, z: 0 }), 40, true, R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_DYNAMIC, undefined, undefined, undefined, this._filtroChao);
    const y0 = hit ? y + 0.05 - (hit.timeOfImpact ?? hit.toi) : 0.02;
    // parte 3: piso DESENHADO acima do chão físico (praça Y0 = 0,16, deque do quiosque 0,30): o pedacinho assenta em cima dele
    return this.chaoVisual && y0 < 0.5 ? Math.max(y0, this.chaoVisual(x, z)) : y0;
  }
  _leveMatrix(it) {
    it.pool.mesh.setMatrixAt(it.inst, _m.compose(_p.set(it.x, it.y, it.z), it.q, _s.set(it.s[0], it.s[1], it.s[2])));
    it.pool.mesh.instanceMatrix.needsUpdate = true;
  }
  _maisVelho(pool) {
    let o = null;
    for (const d of this.debris) if (d.pool === pool && d.parts.length === 1 && (!o || d.t < o.t)) o = d;
    for (const l of this.leves) if (l.pool === pool && (!o || l.t < o.t)) { o = l; break; }
    return o;
  }
  _passoLeves(dt) {
    const g = 9.8 * dt, _w = _p;
    for (let k = this.leves.length - 1; k >= 0; k--) {
      const l = this.leves[k];
      if (l.parado) { if (this.time - l.tp > 0.8) this._fundeLeve(l, k); continue; }
      l.vy -= g; l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt;
      const wl = l.w.length(); if (wl > 1e-3) { _w.copy(l.w).divideScalar(wl); l.q.premultiply(_q.setFromAxisAngle(_w, wl * dt)); }
      if (l.y - l.r <= l.fy) {
        l.y = l.fy + l.r;
        if (-l.vy > 1.6 && l.quica < 2) { l.vy = -l.vy * 0.28; l.vx *= 0.45; l.vz *= 0.45; l.w.multiplyScalar(0.4); l.quica++; }
        else { l.parado = true; l.tp = this.time; this._deita(l); }
      } else if (this.time - l.t > 6) { l.parado = true; l.tp = this.time; }
      this._leveMatrix(l);
    }
  }
  // assenta: o eixo mais fino fica de pé (o pedaço "deita" no chão), giro aleatório em volta do vertical
  _deita(l) {
    const s = l.s, i = s[0] <= s[1] && s[0] <= s[2] ? 0 : s[1] <= s[2] ? 1 : 2, yaw = _q.setFromAxisAngle(_v.set(0, 1, 0), Math.random() * 6.28).clone();
    l.q = i === 1 ? yaw : yaw.multiply(i === 0 ? Q_X2Y : Q_Z2Y);
    l.y = l.fy + s[i] * 0.5;
  }
  // FUNDIR: o pedaço parado vai para a malha única de entulho (1 chamada de desenho) e a instância volta para o pool
  _fundeLeve(l, k) {
    const i = k !== undefined && this.leves[k] === l ? k : this.leves.indexOf(l); if (i < 0) return;
    this.leves[i] = this.leves[this.leves.length - 1]; this.leves.pop();
    if (!l.parado) this._deita(l); // fundido à força (teto/pool cheio) ainda caindo: vai deitado para o chão, nunca fica no ar
    _m.compose(_p.set(l.x, l.y, l.z), l.q, _s.set(l.s[0], l.s[1], l.s[2]));
    this._funde(l.pool, _m, l.c, null);
    l.pool.release(l.inst); l.pool.mesh.instanceMatrix.needsUpdate = true; l.pool.items--; this.debrisCount--;
  }
  _funde(pool, M, c, dono) {
    const lote = pool === this.pools.caco ? this.entulhoVidro : this.entulho, rec = pool.rec || (pool.rec = this._receita(pool, lote));
    const slot = lote.alloc(dono); if (slot < 0) return false;
    const N = new THREE.Matrix3().getNormalMatrix(M), o = rec.o, P = rec.p, n = rec.nv;
    const cor = [c.r - Math.floor(c.r * 0.5) * 2, c.g - Math.floor(c.g * 0.5) * 2, c.b - Math.floor(c.b * 0.5) * 2], code = [Math.floor(c.r * 0.5), Math.floor(c.g * 0.5), Math.floor(c.b * 0.5)];
    for (let i = 0; i < n; i++) {
      _v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(M); o.p[i * 3] = _v.x; o.p[i * 3 + 1] = _v.y; o.p[i * 3 + 2] = _v.z;
      _v.set(rec.n[i * 3], rec.n[i * 3 + 1], rec.n[i * 3 + 2]).applyMatrix3(N).normalize(); o.n[i * 3] = _v.x; o.n[i * 3 + 1] = _v.y; o.n[i * 3 + 2] = _v.z;
      if (rec.uv) {
        const t = rec.t[i], r = rec.r[i], sh = pzShiftCPU(r, code);
        o.u[i * 2] = rec.uv[i * 2] + sh[0]; o.u[i * 2 + 1] = rec.uv[i * 2 + 1] + sh[1];
        for (let j = 0; j < 3; j++) o.c[i * 3 + j] = rec.c[i * 3 + j] * (t > 0.5 ? cor[j] : 1);
        o.t[i] = t; o.r[i] = r > 6.5 ? 0 : r;
      }
    }
    lote.grava(slot, o, rec.i);
    if (dono) { dono.lote = lote; dono.slot = slot; }
    this.est.fundidos++;
    return true;
  }
  _receita(pool, lote) {
    const g = pool.mesh.geometry, A = g.attributes, nv = Math.min(A.position.count, lote.sv), I = [];
    for (let k = 0; k + 2 < g.index.count && I.length + 3 <= lote.si; k += 3) { const a = g.index.array[k], b = g.index.array[k + 1], c = g.index.array[k + 2]; if (a < nv && b < nv && c < nv) I.push(a, b, c); }
    const sv = lote.sv;
    return { nv, i: I, p: A.position.array, n: A.normal.array, uv: A.uv ? A.uv.array : null, c: A.color ? A.color.array : null, t: A.aTint ? A.aTint.array : null, r: A.aReg ? A.aReg.array : null,
      o: { p: new Float32Array(nv * 3), n: new Float32Array(nv * 3), u: new Float32Array(nv * 2), c: new Float32Array(nv * 3).fill(1), t: new Float32Array(nv), r: new Float32Array(nv) } };
  }
  // destroço com corpo que congelou: funde no entulho; pedaço grande deixa um colisor fixo (até o teto), o resto só visual
  _fundeCorpo(d) {
    const p = d.body.translation(), r = d.body.rotation(), pt = d.parts[0];
    _m2.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1));
    _m.compose(_p.set(pt.o[0], pt.o[1], pt.o[2]), _q.identity(), _s.set(pt.s[0], pt.s[1], pt.s[2])).premultiply(_m2);
    let dono = { x: p.x, y: p.y, z: p.z, col: null, w: this, solta() { if (this.col) { this.w.owner.delete(this.col.handle); this.w.rw.removeCollider(this.col, true); this.col = null; this.w.nColEnt--; } } };
    if (d.kind !== 'movel' && pt.s[0] * pt.s[1] * pt.s[2] > 0.02 && this.nColEnt < LIM.colEntulho[this.Q.level]) { // destroco-v1: móvel não deixa colisor
      if (!this.entBody) this.entBody = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed());
      const cd = d.col.halfExtents(), ct = d.col.translation(), cr = d.col.rotation();
      dono.col = this.rw.createCollider(this.R.ColliderDesc.cuboid(cd.x, cd.y, cd.z).setTranslation(ct.x, ct.y, ct.z).setRotation(cr).setFriction(0.8), this.entBody); this.nColEnt++;
    }
    const col = d.pool.mesh.instanceColor ? _c.fromArray(d.pool.mesh.instanceColor.array, pt.inst * 3).clone() : _c.set(1, 1, 1).clone();
    if (!this._funde(d.pool, _m, col, dono)) { dono.solta(); return false; }
    this._removeItem(d);
    return true;
  }
  _corpoParaLeve(d) {
    const p = d.body.translation(), r = d.body.rotation(), v = d.body.linvel(), pt = d.parts[0], pool = d.pool;
    const c = pool.mesh.instanceColor ? _c.fromArray(pool.mesh.instanceColor.array, pt.inst * 3).clone() : _c.set(1, 1, 1).clone();
    this._removeItem(d);
    const l = this._leve(pool, p.x, p.y, p.z, new THREE.Quaternion(r.x, r.y, r.z, r.w), pt.s, c, null, 0);
    if (l) { l.vx = v.x; l.vy = v.y; l.vz = v.z; }
  }
  destrocosInfo() {
    const pools = {}; for (const p of this.todosPools) pools[p.nome || 'sub'] = { usados: p.hw - p.free.length, cap: p.cap };
    return { corpos: this.debris.length, leves: this.leves.length, entulho: this.entulho.info(), entulhoVidro: this.entulhoVidro.info(), rachadura: this.lote.info(), colEntulho: this.nColEnt, pools, est: { ...this.est } };
  }

  _spawnDebris(x, y, z, rot, sx, sy, sz, col, pool, dir, force, whole, mat, cv) {
    if (mat) return this._peca(mat, x, y, z, rot, sx, sy, sz, col, cv, dir, force);
    if (pool === this.pools.lasca && !whole) return this._peca('lasca', x, y, z, rot, sx, sy, sz, col, cv, dir, force); // quem ainda chama o conjunto antigo
    return this._spawnBody(x, y, z, rot, [{ o: [0, 0, 0], s: [sx, sy, sz], col, cv }], pool, dir, force, whole ? 'whole' : 'piece');
  }

  // cria um corpo dinâmico com uma ou mais "partes" visuais (uma laje = vários blocos)
  _spawnBody(x, y, z, rot, parts, pool, dir, force, kind) {
    const { R, rw } = this;
    while (pool.room() < parts.length) { const o = this._maisVelho(pool) || this._oldest(pool); if (!o) return null; if (o.body) this._removeItem(o); else this._fundeLeve(o); }
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, vol = 0;
    for (const pt of parts) {
      x0 = Math.min(x0, pt.o[0] - pt.s[0] / 2); x1 = Math.max(x1, pt.o[0] + pt.s[0] / 2);
      y0 = Math.min(y0, pt.o[1] - pt.s[1] / 2); y1 = Math.max(y1, pt.o[1] + pt.s[1] / 2);
      z0 = Math.min(z0, pt.o[2] - pt.s[2] / 2); z1 = Math.max(z1, pt.o[2] + pt.s[2] / 2);
      vol += pt.s[0] * pt.s[1] * pt.s[2];
    }
    const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(rot).setLinearDamping(0.05).setAngularDamping(0.2).setCanSleep(true));
    const sh = parts.length > 1 || kind === 'whole' ? 0.94 : pool.nome === 'pedra' || pool.nome === 'lasca' || pool.nome === 'concreto' ? 0.8 : 1; // pedra irregular: caixa menor que o contorno
    const c = rw.createCollider(R.ColliderDesc.cuboid(Math.max(0.03, (x1 - x0) / 2 * sh), Math.max(0.03, (y1 - y0) / 2 * sh), Math.max(0.03, (z1 - z0) / 2 * sh))
      .setTranslation((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2).setDensity(40).setFriction(0.8).setRestitution(0.05), body);
    const it = { body, col: c, parts: [], t: this.time, kind, prev: 0, sleep: false, pool, vol, i: this.debris.length, mat: pool.mat };
    for (const pt of parts) {
      const inst = pool.alloc();
      it.parts.push({ inst, o: pt.o, s: pt.s, col: pt.col, cv: pt.cv });
      pool.mesh.setColorAt(inst, pt.enc ? pt.col : encCol(pt.col, pt.cv));
    }
    pool.mesh.instanceColor.needsUpdate = true;
    this.owner.set(c.handle, { type: 'debris', ref: it });
    if (dir && force) {
      const m = body.mass();
      body.applyImpulse({ x: (dir.x + (Math.random() - .5) * .6) * force * m * 0.12, y: (dir.y + 0.3 + Math.random() * 0.4) * force * m * 0.12, z: (dir.z + (Math.random() - .5) * .6) * force * m * 0.12 }, true);
      body.applyTorqueImpulse({ x: (Math.random() - .5) * m * 2, y: (Math.random() - .5) * m * 2, z: (Math.random() - .5) * m * 2 }, true);
    }
    this.debris.push(it); pool.items++;
    this._itemMatrix(it);
    this.debrisCount++;
    return it;
  }
  _oldest(pool) { let o = null; for (const d of this.debris) if (d.pool === pool && (!o || d.t < o.t)) o = d; return o; }
  _removeItem(it) {
    this.owner.delete(it.col.handle);
    this.rw.removeRigidBody(it.body);
    for (const pt of it.parts) it.pool.release(pt.inst);
    it.pool.mesh.instanceMatrix.needsUpdate = true;
    const last = this.debris.pop();
    if (last !== it) { this.debris[it.i] = last; last.i = it.i; }
    it.pool.items--; this.debrisCount--;
  }
  _itemMatrix(it) {
    const p = it.body.translation(), r = it.body.rotation();
    _m2.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1));
    for (const pt of it.parts) {
      _m.compose(_p.set(pt.o[0], pt.o[1], pt.o[2]), _q.identity(), _s.set(pt.s[0], pt.s[1], pt.s[2]));
      it.pool.mesh.setMatrixAt(pt.inst, _m.premultiply(_m2));
    }
    it.pool.mesh.instanceMatrix.needsUpdate = true;
  }
  _releaseRun(run) {
    run = run.filter(c => c.alive); if (!run.length) return 0;
    // painéis já rachados caem em quadrados soltos
    const cracked = run.filter(c => c.fractured); run = run.filter(c => !c.fractured);
    for (const c of cracked) { for (const s of c.subs) if (s.alive) { this._killSub(s, null, 0); } c.alive = false; this.buildings[c.b].alive--; }
    if (!run.length) return cracked.length;
    const c0 = run[0], q = c0.q, qi = q.clone().invert();
    let mx = 0, my = 0, mz = 0; for (const c of run) { mx += c.x; my += c.y; mz += c.z; } mx /= run.length; my /= run.length; mz /= run.length;
    const parts = run.filter(c => !(c.v && c.v.fora)).map(c => { const g = c.v || c, o = _v.set(g.x - mx, g.y - my, g.z - mz).applyQuaternion(qi); return { o: [o.x, o.y, o.z], s: [g.sx, g.sy, g.sz], col: c.col, cv: c.cv }; });
    for (const c of run) { this._removeStatic(c); if (temVidro(c) && !c.vidroQuebrado && !(c.v && c.v.fora)) { const g = c.v || c, h = HOLES[c.t] || HOLES.shop; c.vidroQuebrado = true; this._cacos(c, g.x, g.y, g.z, (h[1] - h[0]) * g.sx, (h[3] - h[2]) * g.sy, null, 1); } }
    const it = parts.length && this._spawnBody(mx, my, mz, q, parts, this._placa(c0), null, 0, run.length > 1 ? 'slab' : 'whole');
    if (it) it.mat = materialDaPeca(c0);
    if (it) it.body.setAngvel({ x: (Math.random() - .5) * 0.6, y: (Math.random() - .5) * 0.3, z: (Math.random() - .5) * 0.6 }, true);
    else this.fx.burst(_p.set(mx, my, mz), 10, 0xbdb6a6, 3, 0.3);
    return run.length + cracked.length;
  }

  // laje que bateu forte: vira blocos soltos com a mesma velocidade
  _breakSlab(it) {
    const p = it.body.translation(), r = it.body.rotation(), v = it.body.linvel(), w = it.body.angvel();
    const q = new THREE.Quaternion(r.x, r.y, r.z, r.w), pool = it.pool, parts = it.parts.slice();
    this._removeItem(it);
    for (const pt of parts) {
      const o = _v.set(pt.o[0], pt.o[1], pt.o[2]).applyQuaternion(q);
      const d = this._spawnBody(p.x + o.x, p.y + o.y, p.z + o.z, q, [{ o: [0, 0, 0], s: pt.s, col: pt.col, cv: pt.cv, enc: pt.enc }], pool, null, 0, 'rubble');
      if (d) d.mat = it.mat;
      if (d) { d.body.setLinvel({ x: v.x * 0.6 + (Math.random() - .5) * 2, y: v.y * 0.3, z: v.z * 0.6 + (Math.random() - .5) * 2 }, true); d.body.setAngvel({ x: w.x + (Math.random() - .5) * 3, y: w.y, z: w.z + (Math.random() - .5) * 3 }, true); d.prev = 0; }
    }
    this.fx.burst(_p.set(p.x, p.y, p.z), 16, 0xbdb6a6, 5, 0.4, 0.4); this.fx.dust(_p, this.Q.level ? 8 : 4, 0xc9c1b0, 2);
    this.audio.crumble(_p, 0.8);
  }

  // grafo de apoio: um bloco só fica de pé se tiver caminho até o chão
  _graph(b) {
    if (b.graph) return; b.graph = true;
    const FL = b.FL, F = b.F, E = b.edges, ch = this.chunks;
    const link = (a, c) => { if (a < 0 || c < 0 || a === c) return; (ch[a].n ||= []).push(c); (ch[c].n ||= []).push(a); };
    for (let e = 0; e < E.length; e++) {
      const { ns, ids } = E[e]; const nx = E[(e + 1) % E.length];
      for (let i = 0; i < ns; i++) for (let f = 0; f < FL; f++) {
        const id = ids[i * FL + f]; if (id < 0) continue;
        if (f + 1 < FL) link(id, ids[i * FL + f + 1]);
        if (i + 1 < ns) link(id, ids[(i + 1) * FL + f]); else link(id, nx.ids[f]);
      }
    }
    for (const { ns, ids } of b.inner) for (let i = 0; i < ns; i++) for (let f = 0; f < F; f++) {
      const id = ids[i * F + f]; if (id < 0) continue;
      if (f + 1 < F) link(id, ids[i * F + f + 1]); if (i + 1 < ns) link(id, ids[(i + 1) * F + f]);
    }
    const { nS, nT, ids, ds, dt, pitched, half } = b.roof;
    for (let i = 0; i < nS; i++) for (let j = 0; j < nT; j++) {
      const id = ids[i * nT + j]; if (id < 0) continue;
      if (i + 1 < nS) link(id, ids[(i + 1) * nT + j]);
      if (j + 1 < nT && !(pitched && j + 1 === half)) link(id, ids[i * nT + j + 1]);
      if (pitched && j === 0) link(id, ids[i * nT + half]);
    }
    const walls = []; for (const { ns, ids: wi } of E) for (let i = 0; i < ns; i++) for (let f = 0; f < F; f++) { const id = wi[i * FL + f]; if (id >= 0) walls.push(ch[id]); }
    for (const { ids: wi } of b.inner) for (const id of wi) if (id >= 0) walls.push(ch[id]);
    const rr = Math.max(ds, dt) * 0.8 + 0.6;
    for (const t of b.tiles) for (const w of walls) if (w.f === F - 1 && Math.hypot(t.x - w.x, t.z - w.z) < rr) link(t.id, w.id);
    for (const g of b.gables) {
      for (const w of walls) if (w.f === F - 1 && Math.hypot(g.x - w.x, g.z - w.z) < g.sx / 2 + 0.6) link(g.id, w.id);
      for (const t of b.tiles) if (Math.hypot(g.x - t.x, g.z - t.z) < rr * 1.3) link(g.id, t.id);
    }
    const sk = new Map(); for (const s of b.slabs) sk.set(`${s.f}_${s.gi}_${s.gj}`, s);
    for (const s of b.slabs) {
      for (const [di, dj] of [[1, 0], [0, 1]]) { const o = sk.get(`${s.f}_${s.gi + di}_${s.gj + dj}`); if (o) link(s.id, o.id); }
      for (const w of walls) if ((w.f === s.f - 1 || w.f === s.f) && Math.hypot(s.x - w.x, s.z - w.z) < 2.6) link(s.id, w.id);
    }
  }

  checkSupport(b) {
    this._graph(b);
    const ch = this.chunks, cost = new Map(), dq = [], FL = b.FL;
    const seed = (id) => { if (id >= 0 && ch[id].alive) { cost.set(id, 0); dq.push(id); } };
    for (const { ns, ids } of b.edges) for (let i = 0; i < ns; i++) seed(ids[i * FL]);
    for (const { ns, ids } of b.inner) for (let i = 0; i < ns; i++) seed(ids[i * b.F]);
    let head = 0; const front = [];
    while (front.length || head < dq.length) {
      const u = front.length ? front.pop() : dq[head++];
      const cu = cost.get(u), U = ch[u]; if (!U.n) continue;
      for (const v of U.n) {
        const V = ch[v]; if (!V.alive) continue;
        let w;
        if (U.kind === 0 && V.kind === 0) w = V.f === U.f + 1 ? 0 : 1;
        else if (U.kind === 0) w = 0; else w = 1;
        const nc = cu + w, lim = V.kind === 0 ? 2 : 3;
        if (nc > lim) continue;
        const old = cost.get(v);
        if (old === undefined || nc < old) { cost.set(v, nc); if (w === 0) front.push(v); else dq.push(v); }
      }
    }
    // regra de carga: andar que perdeu mais da metade das paredes cede, e tudo acima cai junto
    const tot = new Array(FL).fill(0), alv = new Array(FL).fill(0);
    for (const { ids } of b.edges) for (const id of ids) { if (id < 0) continue; const c = ch[id]; tot[c.f]++; if (c.alive) alv[c.f]++; }
    let failF = -1;
    for (let f = 0; f < b.F; f++) if (tot[f] > 2 && alv[f] / tot[f] < 0.5) { failF = f; break; }
    const drop = [];
    const consider = (c, layered) => { if (c.alive && (!cost.has(c.id) || (failF >= 0 && (!layered || c.f >= failF)))) drop.push(c); };
    for (const { ids } of b.edges) for (const id of ids) if (id >= 0) consider(ch[id], true);
    for (const { ids } of b.inner) for (const id of ids) if (id >= 0) consider(ch[id], true);
    for (const s of b.slabs) consider(s, true);
    for (const t of b.tiles) consider(t, false);
    for (const g of b.gables) consider(g, false);
    const groups = new Map();
    for (const c of drop) {
      const key = c.t === 'gable' ? `g${c.id}` : c.kind === 0 ? (c.inner ? `i${c.f}` : `w${c.e}_${c.f}`) : c.kind === 2 ? `s${c.f}_${c.gi}` : `r${c.gi}_${c.side || 0}`;
      let g = groups.get(key); if (!g) groups.set(key, g = []); g.push(c);
    }
    let fell = 0;
    for (const g of groups.values()) {
      g.sort((a, c) => a.kind === 0 ? a.s - c.s : a.gj - c.gj);
      let run = [];
      const flush = () => {
        if (!run.length) return;
        const c0 = run[0];
        const delay = failF < 0 ? 0 : (c0.kind === 0 || c0.kind === 2 ? Math.max(0, c0.f - failF) : FL - failF) * 0.11;
        if (delay > 0) { this.pending.push({ t: this.time + delay, run, b }); fell += run.length; run = []; return; }
        fell += this._releaseRun(run); run = [];
      };
      for (const c of g) {
        const last = run[run.length - 1];
        const adj = !last || (c.kind === 0 ? c.s === last.s + 1 : c.gj === last.gj + 1);
        if (!adj || run.length >= 4) flush();
        run.push(c);
      }
      flush();
    }
    if (fell > 3) { this.audio.collapse(_p.set(b.cx, 3, b.cz), Math.min(1, fell / 30)); this.game.noise(_p, 45); this.game.shake(Math.min(0.5, fell / 60), _p); }
    return fell;
  }

  // ---------------------------------------------------------------- outros alvos
  hitTree(t, dmg, dir, force) {
    t.hp -= dmg;
    this.fx.burst(_p.set(t.x, 1.2, t.z), 6, 0x6b4f35, 3, 0.15);
    if (t.hp > 0 || t.body) { if (t.body) t.body.applyImpulse({ x: dir.x * force * 20, y: 0, z: dir.z * force * 20 }, true); return; }
    this.fellTree(t, dir, force);
  }
  fellTree(t, dir, force) {
    const { R, rw } = this;
    if (t.col) { this.owner.delete(t.col.handle); rw.removeCollider(t.col, true); t.col = null; }
    const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(t.x, 0.02, t.z).setAngularDamping(0.4).setCanSleep(true));
    const c1 = rw.createCollider(R.ColliderDesc.cuboid(0.2 * t.s, 1.6 * t.s, 0.2 * t.s).setTranslation(0, 1.6 * t.s, 0).setDensity(300), body);
    const c2 = rw.createCollider(R.ColliderDesc.ball(1.5 * t.s).setTranslation(0, 3.6 * t.s, 0).setDensity(15), body);
    this.owner.set(c1.handle, { type: 'tree', ref: t }); this.owner.set(c2.handle, { type: 'tree', ref: t });
    t.body = body; t.alive = false; this.nat.derrubada(t);
    body.applyImpulseAtPoint({ x: dir.x * force * 60, y: 0, z: dir.z * force * 60 }, { x: t.x, y: 3.5 * t.s, z: t.z }, true);
    this.dynTrees.push(t);
    this.audio.crack(_p.set(t.x, 2, t.z));
  }
  hitCar(car, point, dir, force, byPlayer, dmg = 0) {
    this._danoCarro(car, dmg, point);
    car.body.applyImpulseAtPoint({ x: dir.x * force * 90, y: Math.max(0, dir.y) * force * 90 + force * 20, z: dir.z * force * 90 }, point, true);
    this.audio.metal(point);
    this.fx.burst(point, 5, 0xdddddd, 3, 0.1);
    if (byPlayer && !car.burnt && car.alarm <= 0 && Math.random() < 0.6) {
      car.alarm = 12; const p = car.body.translation();
      this.game.noise(new THREE.Vector3(p.x, p.y, p.z), 70); this.game.toast('Alarme de carro! Eles estão vindo…');
    }
  }
  // ---------------------------------------------------------------- correção da prévia: "tudo quebra"
  // mesa: vida pelo tamanho; quebrou → some do desenho (refaz a lista perto), colisor sai, o loot que estava em cima cai no chão
  hitTable(t, dmg, point, dir, force) {
    if (!t || !t.alive) return false;
    if (t.hp === undefined) t.hp = Math.round(40 + 30 * t.w * t.d);
    t.hp -= dmg; this.fx.burst(point, 6, 0x8a6a3c, 3, 0.18);
    if (t.hp > 0) return false;
    this.breakTable(t, dir, force); return true;
  }
  breakTable(t, dir, force = 3) {
    if (!t || !t.alive) return; t.alive = false;
    if (t.col) { this.owner.delete(t.col.handle); this.rw.removeCollider(t.col, true); t.col = null; }
    this._tblAt = null; // força refazer as instâncias perto (a mesa some neste quadro)
    const p = new THREE.Vector3(t.x, t.top * 0.6, t.z), col = _c.set(0x8a6a3c).clone();
    this.fx.burst(p, 12, 0x8a6a3c, 3, 0.2);
    this._shatter(t.x, t.top, t.z, yq(t.ry + 0.3), t.w, 0.05, t.d * 0.9, col, false, dir || _v.set(0, 1, 0).clone(), force, 'madeira'); // tampo em tábuas
    for (let i = 0; i < 3; i++) this._peca('madeira', t.x + (Math.random() - .5) * t.w * .6, 0.3 + i * 0.15, t.z + (Math.random() - .5) * t.d * .6, yq(Math.random() * 6), 0.07, t.top * 0.7, 0.07, col, null, _v.set(0, 1, 0).clone(), 2, 1); // pés
    this.audio.wood(p);
    // loot de cima da mesa: vai para o chão (marca a vaga como pega, para não reaparecer na mesa)
    const ui = this.game.invUI, TL = ui && ui.tableLoot;
    if (TL && TL.enabled) {
      for (const it of lootMesa(t, this.buildings[t.b].kind)) { // sobrevivencia-v1: o mesmo loot (com o filtro de escassez) que aparece na mesa
        const k = TL.key(t.id, it.slot); if (TL.isTaken(t.id, it.slot)) continue;
        const live = TL.live.get(k); if (live && !live.gone) ui.world.remove(live, true);
        TL.take(k); const w = toWorld(t, it); ui.world.spawn(it.id, it.qty, w.x + (Math.random() - .5) * 0.3, 0, w.z + (Math.random() - .5) * 0.3);
      }
    }
    this.mesasQuebradas = (this.mesasQuebradas || 0) + 1;
  }
  // carro: vida 200 (já existia); zerou → carcaça queimada (cor escura, sem alarme), sem criar corpo novo
  _danoCarro(car, dmg, point) {
    if (car.burnt || !(dmg > 0)) return;
    car.hp -= dmg; car.amassa = Math.min(0.14, Math.max(0, 1 - car.hp / 200) * 0.14); this._carMatrix(car); this.carMesh.instanceMatrix.needsUpdate = true;
    if (car.hp > 0) return;
    car.burnt = true; car.alarm = -1;
    this.carMesh.setColorAt(car.i, _c.set(0x1b1a19)); this.carMesh.instanceColor.needsUpdate = true;
    const p = car.body.translation(), c = new THREE.Vector3(p.x, p.y + 1, p.z);
    this.fx.burst(c, 24, 0x333333, 5, 0.35); this.fx.burst(c, 10, 0xff8a30, 4, 0.2);
    const rq = car.body.rotation(); this._cacos(null, p.x, p.y + 1.1, p.z, 1.4, 0.5, _v.set(0, 1, 0).clone(), 3, new THREE.Quaternion(rq.x, rq.y, rq.z, rq.w)); // vidro do carro: cacos
    this._peca('metal', p.x + (Math.random() - .5) * 1.2, p.y + 1, p.z + (Math.random() - .5) * 2, yq(Math.random() * 6), 0.7, 0.4, 0.04, _c.set(0x2a2826).clone(), null, _v.set(0, 1, 0).clone(), 3); // pedaço de lataria
    this.audio.glass(c); this.audio.metal(c);
    this.game.noise(c, 60);
    this.carrosQueimados = (this.carrosQueimados || 0) + 1;
  }
  // postes de luz da rua (roads.js): sem colisor no mapa todo; ganham colisor só os a até 18 m do jogador (no máx. 24),
  // num corpo fixo próprio, e perdem a 26 m. Quebrou → a instância some (poste e luminária), cai o poste em pedaços.
  _postesPerto(px, pz) {
    const R0 = this.game && this.game.roads; if (!R0 || !R0.poles || !R0.lamps.length) return;
    if (this._pqAt && Math.hypot(this._pqAt[0] - px, this._pqAt[1] - pz) < 3) return;
    this._pqAt = [px, pz];
    if (!this.postes) { this.postes = R0.lamps.map((l, i) => ({ i, x: l[0], z: l[1], ry: l[2], hp: 220, alive: true, col: null })); this._pBody = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed()); this._pN = 0; }
    for (const q of this.postes) {
      const d = Math.hypot(q.x - px, q.z - pz);
      if (q.col && (d > 26 || !q.alive)) { this.owner.delete(q.col.handle); this.rw.removeCollider(q.col, false); q.col = null; this._pN--; }
      else if (!q.col && q.alive && d < 18 && this._pN < 24) {
        q.col = this.rw.createCollider(this.R.ColliderDesc.cylinder(1.6, 0.11).setTranslation(q.x, 1.6, q.z), this._pBody);
        this.owner.set(q.col.handle, { type: 'posteRua', ref: q }); this._pN++;
      }
    }
  }
  hitPoste(q, dmg, point, dir, force) {
    if (!q || !q.alive) return false;
    q.hp -= dmg; this.fx.burst(point, 5, 0x888888, 3, 0.12); this.audio.metal(point);
    if (q.hp > 0) { this._entortaPoste(q, dir); return false; }
    this.breakPoste(q, dir, force); return true;
  }
  // Cidade parte 3: metal entorta antes de quebrar — o poste inclina a partir da base conforme perde vida (até ~17°)
  _entortaPoste(q, dir) {
    const R0 = this.game.roads; if (!R0 || !R0.poles) return;
    if (!q.m0) { q.m0 = [R0.poles, R0.lampHeads].map(m => { const M = new THREE.Matrix4(); m.getMatrixAt(q.i, M); return M; }); }
    if (dir) { q.ax = q.ax || new THREE.Vector3(); q.ax.set(dir.z, 0, -dir.x); if (q.ax.lengthSq() < 1e-6) q.ax.set(1, 0, 0); q.ax.normalize(); }
    const ang = Math.min(0.3, (1 - q.hp / 220) * 0.3);
    const M = new THREE.Matrix4().makeTranslation(q.x, 0, q.z).multiply(new THREE.Matrix4().makeRotationAxis(q.ax || _v.set(1, 0, 0), ang)).multiply(new THREE.Matrix4().makeTranslation(-q.x, 0, -q.z));
    [R0.poles, R0.lampHeads].forEach((m, k) => { m.setMatrixAt(q.i, _m.copy(M).multiply(q.m0[k])); m.instanceMatrix.needsUpdate = true; });
    q.torto = ang;
  }
  breakPoste(q, dir, force = 3) {
    if (!q || !q.alive) return; q.alive = false;
    const R0 = this.game.roads;
    if (q.col) { this.owner.delete(q.col.handle); this.rw.removeCollider(q.col, false); q.col = null; this._pN--; }
    for (const m of [R0.poles, R0.lampHeads]) { m.setMatrixAt(q.i, ZERO); m.instanceMatrix.needsUpdate = true; }
    const col = _c.set(0x6b7075).clone(), dv = dir || _v.set(0, 1, 0);
    for (let k = 0; k < 3; k++) this._peca('metal', q.x + dv.x * k * 0.8, 0.6 + k * 1.9, q.z + dv.z * k * 0.8, yq(q.ry), 0.16, 2.2, 0.16, col, null, dv, force);
    this._cacos(null, q.x + dv.x * 2.4, 6.6, q.z + dv.z * 2.4, 0.4, 0.2, dv, 2); // vidro da luminária
    this.fx.burst(new THREE.Vector3(q.x, 6.8, q.z), 10, 0xfff0c8, 3, 0.15);
    this.audio.metal(new THREE.Vector3(q.x, 2, q.z)); this.audio.glass(new THREE.Vector3(q.x, 6, q.z));
  }
  breakCrate(k) {
    if (!k.alive) return;
    k.alive = false;
    if (k.col) { this.owner.delete(k.col.handle); this.rw.removeCollider(k.col, true); k.col = null; }
    this.crateMesh.setMatrixAt(k.inst, ZERO); this.crateMesh.instanceMatrix.needsUpdate = true;
    const p = new THREE.Vector3(k.x, 0.4, k.z);
    this.fx.burst(p, 12, 0x8a6a3c, 3, 0.2);
    for (let i = 0; i < 3; i++) this._peca('madeira', k.x + (Math.random() - .5) * .4, 0.4 + i * 0.2, k.z + (Math.random() - .5) * .4, yq(Math.random() * 6), 0.8, 0.08, 0.3, _c.set(0x8a6a3c).clone(), null, _v.set(0, 1, 0).clone(), 2, 0);
    this._lascas('madeira', k.x, 0.4, k.z, _c.set(0x8a6a3c), null, 3, null, 2);
    this.audio.wood(p);
    this.game.loot(p);
  }

  // explosão: quebra tudo no raio e empurra os corpos
  explode(pos, radius, power) {
    const r2 = radius * radius;
    const c0 = this.cellAt(pos.x, pos.z);
    const hit = new Set();
    if (c0) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const x = c0.cx + dx, z = c0.cz + dz; if (x < 0 || z < 0 || x >= this.NX || z >= this.NZ) continue;
      const c = this.cells[z * this.NX + x];
      for (const ch of c.chunks) {
        if (!ch.alive) continue;
        const d2 = (ch.x - pos.x) ** 2 + (ch.y - pos.y) ** 2 + (ch.z - pos.z) ** 2;
        if (d2 > r2 * 2) continue;
        if (d2 > r2) { if (temVidro(ch) && !ch.vidroQuebrado) this.quebraVidro(ch, pos, _v.set(ch.x - pos.x, 0.2, ch.z - pos.z).normalize().clone(), 2); continue; }
        const d = Math.sqrt(d2), k = 1 - d / radius;
        if (temVidro(ch) && !ch.vidroQuebrado) this.quebraVidro(ch, pos, _v.set(ch.x - pos.x, 0.2, ch.z - pos.z).normalize().clone(), 5 * k + 2);
        const dir = _v.set(ch.x - pos.x, ch.y - pos.y + 1, ch.z - pos.z).normalize().clone();
        if (ch.fractured) { this._damageSubs(ch, pos, power * 1.6 * k, radius * 0.7, dir, 9 * k + 3); continue; }
        ch.hp -= power * 1.6 * k;
        if (ch.hp <= 0) {
          if (FRACT.has(ch.t) && k < 0.55 && this._fracture(ch)) { this._damageSubs(ch, pos, power, radius * 0.75, dir, 9 * k + 3); continue; }
          this.destroyChunk(ch, dir, 9 * k + 3, true); hit.add(ch.b);
        }
      }
      for (const t of c.trees) if (!t.body && Math.hypot(t.x - pos.x, t.z - pos.z) < radius * 0.8) this.fellTree(t, _v.set(t.x - pos.x, 0, t.z - pos.z).normalize().clone(), 3);
      for (const t of this.nat.comCol || []) if (!t.body && t.col && Math.hypot(t.x - pos.x, t.z - pos.z) < radius * 0.8 && this.cellAt(t.x, t.z) === c) this.fellTree(t, _v.set(t.x - pos.x, 0, t.z - pos.z).normalize().clone(), 3); // árvores das matas
      for (const k of c.crates) if (k.alive && Math.hypot(k.x - pos.x, k.z - pos.z) < radius * 0.7) this.breakCrate(k);
      for (const t of c.tables) if (t.alive && Math.hypot(t.x - pos.x, t.z - pos.z) < radius * 0.7) this.breakTable(t, _v.set(t.x - pos.x, 1, t.z - pos.z).normalize().clone(), 5);
      for (const dd of c.doors) if (dd.alive) { const pp = new THREE.Vector3().setFromMatrixPosition(this._doorXf(dd)); if (pp.distanceTo(pos) < radius * 0.8) this.hitDoor(dd, 999, pp, _v.copy(pp).sub(pos).normalize().clone(), 6); }
    }
    for (const b of hit) this.checkSupport(this.buildings[b]);
    this.interiores.explode(pos, radius, power);
    if (this.game.praca) this.game.praca.explode(pos, radius, power);
    if (this.game.marcos) this.game.marcos.explode(pos, radius, power);
    if (this.postes) for (const q of this.postes) if (q.alive && Math.hypot(q.x - pos.x, q.z - pos.z) < radius * 0.6) this.breakPoste(q, _v.set(q.x - pos.x, 0.3, q.z - pos.z).normalize().clone(), 6);
    for (const car of this.cars) { if (car.retirado) continue; const p = car.body.translation(), d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z); if (d < radius) this._danoCarro(car, power * 1.6 * (1 - d / radius), pos); }
    const push = (body, mul) => {
      const p = body.translation(); const dx = p.x - pos.x, dy = p.y - pos.y, dz = p.z - pos.z;
      const d = Math.hypot(dx, dy, dz); if (d > radius * 1.6) return;
      const k = (1 - d / (radius * 1.6)) * power * mul * body.mass() / (d + 0.5);
      body.applyImpulse({ x: dx * k * 0.05, y: (Math.abs(dy) + 2) * k * 0.05, z: dz * k * 0.05 }, true);
    };
    for (const d of this.debris) { const p = d.body.translation(); if (Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z) < radius * 1.6) { this.wake(d); push(d.body, 1); } }
    for (const car of this.cars) if (!car.retirado) push(car.body, 0.6);
    this.game.veiculos?.explosao?.(pos, radius, power); // veiculos-v1: carros usáveis levam dano e empurrão
    for (const t of this.dynTrees) push(t.body, 0.5);
  }

  // ---------------------------------------------------------------- atualização por quadro
  update(dt) {
    this.time += dt;
    for (const d of this.movingDoors) {
      const s = Math.sign(d.target - d.ang); d.ang += s * dt * 4;
      if ((s > 0 && d.ang >= d.target) || (s < 0 && d.ang <= d.target) || s === 0) { d.ang = d.target; this.movingDoors.delete(d); if (this._live(d.cell)) this._doorCollider(d, d.cell.body); }
      this._doorMatrix(d);
    }
    if (this.pending.length) {
      let n = 0;
      for (let k = this.pending.length - 1; k >= 0 && n < 40; k--) {
        const pd = this.pending[k]; if (pd.t > this.time) continue;
        this.pending.splice(k, 1); n += this._releaseRun(pd.run);
      }
    }
    let nf = 0; const pl = this.game && this.game.player; this._fq = (this._fq || 0) + 1;
    if (this.leves.length) this._passoLeves(dt);
    this.lote.tick(); this.entulho.tick(); this.entulhoVidro.tick();
    for (const p of this.todosPools) { p.mesh.visible = p.items > 0 || p.aquecer > 0 || p === this.subPool && p.hw > p.free.length; if (p.aquecer > 0) p.aquecer--; }
    for (let k = this.debris.length - 1; k >= 0; k--) {
      const d = this.debris[k];
      if (!d) continue;
      if (d.kind === 'movel') { passoMovel(this, d, pl); continue; } // destroco-v1: móvel quebrado nunca vira corpo fixo nem colisor de entulho
      if (d.fixed) { if (d.parts.length === 1 && d.kind !== 'slab' && this.time - (d.fixT || 0) > 0.6 && nf < 6) { nf++; this._fundeCorpo(d); } continue; } // fundir entulho parado
      if (d.body.isSleeping()) {
        if (!d.sleep) { this._itemMatrix(d); d.sleep = true; d.st = this.time; }
        else if (this.time - d.st > (d.kind === 'piece' || d.kind === 'rubble' ? 1.5 : 6)) { d.body.setBodyType(this.R.RigidBodyType.Fixed, false); d.fixed = true; d.fixT = this.time; }
        continue;
      }
      // longe do jogador: corpo pequeno vira leve (sem física) para não pesar
      if (pl && d.parts.length === 1 && d.kind !== 'whole' && (k & 7) === (this._fq & 7)) { const t = d.body.translation(); if (Math.hypot(t.x - pl.pos.x, t.z - pl.pos.z) > LIM.raioFis[this.Q.level] + 8) { this._corpoParaLeve(d); continue; } }
      d.sleep = false;
      // parte 3: pedaço solto que não assenta (rolando/escorregando há 10 s) vira leve: cai no chão e vira entulho
      if (d.parts.length === 1 && d.kind !== 'whole' && d.kind !== 'slab' && this.time - d.t > 10) { this._corpoParaLeve(d); continue; }
      const v = d.body.linvel(); const sp = Math.hypot(v.x, v.y, v.z);
      if ((d.kind === 'slab' || d.kind === 'whole') && d.prev > 6.5 && sp < d.prev * 0.45) {
        if (d.kind === 'slab') { this._breakSlab(d); continue; }
        { // bloco inteiro que bate forte no chão se despedaça (no material dele)
          const p = d.body.translation(), r = d.body.rotation(), pt = d.parts[0], mat = d.mat || 'alvenaria';
          this._removeItem(d);
          this._shatter(p.x, p.y, p.z, r, pt.s[0], pt.s[1], pt.s[2], pt.col, false, _v.set(0, 0.2, 0).clone(), 2, mat, pt.cv);
          this.fx.burst(_p.set(p.x, p.y, p.z), 8, 0xbdb6a6, 3, 0.3); this.fx.dust(_p, 4, 0xc9c1b0, 1.5);
          continue;
        }
      }
      d.prev = sp;
      // pilha que fica tremendo: congela quando está lenta há um tempo
      if (sp < 0.7 && (d.kind !== 'slab')) { d.slow = (d.slow || 0) + dt; if (d.slow > 1.2 && this.time - d.t > 2.5) { this._itemMatrix(d); d.body.setBodyType(this.R.RigidBodyType.Fixed, false); d.fixed = true; d.sleep = true; d.fixT = this.time; continue; } }
      else d.slow = 0;
      if (d.body.translation().y < -20) { this._removeItem(d); continue; }
      this._itemMatrix(d);
    }
    let carDirty = false;
    for (const car of this.cars) {
      if (car.retirado) continue; // veiculos-v1
      if (car.alarm > 0) { car.alarm -= dt; if (((car.alarm * 4) | 0) % 2 === 0) this.audio.alarm(car.body.translation(), dt); }
      if (car.body.isSleeping()) { if (!car.sleep) { this._carMatrix(car); car.sleep = true; carDirty = true; } continue; }
      car.sleep = false; this._carMatrix(car); carDirty = true;
    }
    if (carDirty) this.carMesh.instanceMatrix.needsUpdate = true;
    if (this.dynTrees.length) {
      for (const t of this.dynTrees) if (!t.body.isSleeping()) this.nat.moveu(t);
    }
  }
}
