// sobrevivencia-v1 · Etapa B — CONSTRUÇÃO DA BASE no jogo: menu (categorias + receitas), prévia verde/vermelha com encaixe na
// grade (paredes/piso/telhado/escada) e posição livre (estacas, barricadas, fogueira, gerador…), validação, desenho, colisão,
// dano (golpe/tiro/explosão/zumbis), estacas que ferem e seguram zumbis, gerador + luzes ("base tem energia"), save.
// Desenho: 1 malha fundida para todas as peças paradas (refeita só quando algo muda) + 1 malha instanciada para as folhas de
// porta + 1 para lâmpadas/chamas + 1 para as manchas de luz no chão (aditivas, sem luz de verdade: o Leve não ganha luz nova).
// Colisão: 1 corpo fixo; colisores com dono { type: 'base', ref: peça } (world.hitStatic encaminha o dano para cá).
import * as THREE from 'three';
import { PECAS, IDS_PECAS, CATS_BASE, CEL, ALT, ESP, LIMITE, caixaLocal, colisoresLocais, poseGrade, gradeDoPonto, apoio, prende, falta, DIRS, NB, andarDe, baseDe } from './base_dados.js';
import { ITEMS } from '../items.js';
import { ItemContainer } from '../inventory.js';
import { obb, overlap, obstaclesFor, circulationGrid } from '../furniture.js';
import { itemIcon, icon } from '../icons.js';
import { geoPartes, atlasTex } from './base_geo.js';
import { Minijogo } from './minijogos.js';

const $ = (id) => document.getElementById(id);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _v = new THREE.Vector3(), _f = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
const REASON = { limite: 'limite de peças', longe: 'longe demais', perto: 'perto demais', objeto: 'encostando em algo', jogador: 'em cima de você', porta: 'na porta de uma casa', ocupado: 'já tem peça aqui',
  apoio: 'sem apoio embaixo', prende: 'prenderia você', circulacao: 'trancaria a passagem', escada: 'em cima da escada', materiais: 'faltam materiais', ceu: 'mire no chão ou numa peça' , inclinado: 'telhado inclinado: só dá para construir em laje plana', teto: 'sem espaço para passar lá em cima (beiral ou marquise)', laje: 'fora da laje (sem apoio embaixo)', alta: 'casa alta demais para escada de degraus (use a escada de mão)'};
const R_ENERGIA = 30, HORAS_GALAO = 8;
export const BONUS_PREGO = 0.1, ATRASO_TRANCO = 2.5; // sobrevivencia-c: cada prego certeiro na barricada +10% de vida; gerador sem acertar a corda pega depois de 2,5 s
const yawQ = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
const CSS = `
#svMenu{position:fixed;inset:0;z-index:40;background:rgba(8,9,10,.72);display:flex;align-items:center;justify-content:center;padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) 8px max(10px,env(safe-area-inset-left))}
#svMenu .pn{width:min(840px,100%);max-height:100%;display:flex;flex-direction:column;background:#1b1d20;border:1px solid #3a3d42;border-radius:12px;color:#ece7dc;font:13px/1.3 system-ui,sans-serif;overflow:hidden}
#svMenu header{display:flex;align-items:center;gap:8px;padding:8px 10px;border-bottom:1px solid #2e3135}#svMenu header b{font-size:15px;margin-right:6px}
#svMenu .aba{padding:7px 11px;border-radius:8px;background:#26292d;border:1px solid #34383d;color:#cfc8b8;font-weight:600}#svMenu .aba.on{background:#e8b923;color:#1b1d20;border-color:#e8b923}
#svMenu .x{margin-left:auto;min-width:44px;min-height:36px;border-radius:8px;background:#33363b;border:0;color:#fff;font-weight:700}
#svMenu .ls{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:7px;padding:9px;overflow:auto}
#svMenu .cd{text-align:left;background:#24272b;border:1px solid #34383d;border-radius:9px;padding:7px 8px;color:inherit;min-height:44px}#svMenu .cd.off{opacity:.62}
#svMenu .cd h4{margin:0 0 2px;font-size:13px}#svMenu .cd p{margin:0 0 4px;color:#a9a395;font-size:11px}#svMenu .cd .ig{display:flex;flex-wrap:wrap;gap:4px}
#svMenu .ig span{display:inline-flex;align-items:center;gap:2px;background:#1b1d20;border-radius:5px;padding:1px 4px;font-size:11px}#svMenu .ig span.f{color:#ff8a7a}#svMenu .ig svg{width:16px;height:16px}
#svMenu .msg{padding:0 10px 8px;color:#ffb27a;min-height:16px;font-size:12px}`;

export class Base {
  constructor(sv) {
    const G = (this.g = sv.g); this.sv = sv; this.chave = 'base'; this.Q = G.Q ? G.Q.level : 0; this.limite = LIMITE[this.Q];
    this.pecas = new Map(); this.grade = new Map(); this.seq = 1; this.dirty = false; this.ativo = false; this.tipo = null; this.rot = 0; this.pose = null; this.valid = null; this.t = 0; this._obs = new Map();
    this.stats = { construidas: 0, quebradas: 0, danoZumbi: 0, estacaHits: 0, rebuilds: 0, rebuildMs: 0, vertices: 0 };
    this._zt = new WeakMap(); // zumbi → tempo até o próximo dano (peça) / ferida (estaca)
    const R = G.player.R; this.R = R; this.rw = G.rw;
    this.corpo = G.rw.createRigidBody(R.RigidBodyDesc.fixed());
    // material e malhas
    const std = this.Q > 0;
    const tex = atlasTex(); // sobrevivencia-c: atlas procedural (madeira/chapa/saco/pedra) — continua 1 material, 1 malha
    this.mat = std ? new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, roughness: 0.92, metalness: 0.02 }) : new THREE.MeshLambertMaterial({ vertexColors: true, map: tex });
    // luz das lâmpadas/fogo "assada" por vértice (atributo luz) e somada como emissão só neste material: no Leve não entra
    // luz nova na cena (o resto da cidade não paga nada). Em Médio/Alto ainda há 1 PointLight de verdade na fonte mais perto.
    this._uNoite = { value: 0 };
    this.mat.onBeforeCompile = (sh) => { sh.uniforms.uNoite = this._uNoite;
      sh.vertexShader = 'attribute vec3 luz;\nvarying vec3 vLuz;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLuz = luz;');
      sh.fragmentShader = 'uniform float uNoite;\nvarying vec3 vLuz;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vLuz * diffuseColor.rgb * uNoite;'); };
    this.mat.customProgramCacheKey = () => 'pz_base_luz';
    this.luz = null; if (std) { this.luz = new THREE.PointLight(0xffd9a0, 0, 16, 2); this.luz.name = 'base_pointlight'; G.scene.add(this.luz); } // sempre na cena (intensidade 0 quando não há fonte): sem recompilar shaders
    this._chaveLuz = '';
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat); this.mesh.name = 'base'; this.mesh.frustumCulled = false; this.mesh.castShadow = std; this.mesh.receiveShadow = std; this.mesh.visible = false; G.scene.add(this.mesh);
    this.portas = new THREE.InstancedMesh(new THREE.BoxGeometry(0.98, 2.1, 0.05).translate(0.49, 1.05, 0), std ? new THREE.MeshStandardMaterial({ color: 0x7a4c2a, roughness: 0.85 }) : new THREE.MeshLambertMaterial({ color: 0x7a4c2a }), 48);
    this.portas.count = 0; this.portas.frustumCulled = false; this.portas.name = 'base_portas'; this.portas.castShadow = std; G.scene.add(this.portas);
    this.brilho = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false }), 64);
    this.brilho.count = 0; this.brilho.frustumCulled = false; this.brilho.name = 'base_brilho'; G.scene.add(this.brilho);
    this.manchas = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: manchaTex(), color: 0xffd58a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }), 64);
    this.brilho.setColorAt(0, _c.set(0xffffff)); this.manchas.setColorAt(0, _c.set(0xffffff)); // cor por instância já na abertura (sem recompilar depois)
    this.manchas.count = 0; this.manchas.frustumCulled = false; this.manchas.renderOrder = 2; this.manchas.name = 'base_luz'; G.scene.add(this.manchas);
    this.ghost = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ color: 0x3fd16a, transparent: true, opacity: 0.45, depthWrite: false }));
    this.ghost.visible = false; this.ghost.renderOrder = 3; G.scene.add(this.ghost);
    this._geo = {}; // geometria local (não indexada, cores) por tipo
    if (typeof document !== 'undefined') this._dom();
  }
  // ---------------------------------------------------------------- geometria
  geoTipo(t) {
    if (this._geo[t]) return this._geo[t];
    return (this._geo[t] = geoPartes(PECAS[t].partes)); // base_geo.js (caixas, cilindros, cones, sacos, pedras + uv do atlas)
  }
  geoGhost(t) { const L = this.geoTipo(t), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(L.pos, 3)); return g; }
  _refazer() {
    const ts = performance.now(); let n = 0; for (const p of this.pecas.values()) n += this.geoTipo(p.t).n;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), col = new Float32Array(n * 3), uv = new Float32Array(n * 2), lz = new Float32Array(n * 3); let o = 0;
    const F = this._fontes(); this._chaveLuz = this._chave(F);
    let nPortas = 0, nBr = 0, nMn = 0; const energia = this.temEnergia(), fogo = 0.85 + 0.15 * Math.sin((this.g.time || 0) * 9);
    for (const p of this.pecas.values()) {
      const L = this.geoTipo(p.t), co = Math.cos(p.ry), si = Math.sin(p.ry), k = p.hp / PECAS[p.t].hp, esc = k > 0.66 ? 1 : k > 0.33 ? 0.78 : 0.58; // danificada = mais escura
      for (let i = 0; i < L.n; i++) { const a = i * 3, b = (o + i) * 3, x = L.pos[a], z = L.pos[a + 2], nx = L.nor[a], nz = L.nor[a + 2];
        pos[b] = p.x + x * co + z * si; pos[b + 1] = p.y + L.pos[a + 1] * (p.sy || 1); pos[b + 2] = p.z - x * si + z * co;
        nor[b] = nx * co + nz * si; nor[b + 1] = L.nor[a + 1]; nor[b + 2] = -nx * si + nz * co;
        col[b] = L.col[a] * esc; col[b + 1] = L.col[a + 1] * esc; col[b + 2] = L.col[a + 2] * esc; }
      uv.set(L.uv, o * 2);
      for (const f of F) { if (Math.hypot(f.x - p.x, f.z - p.z) > f.r + 4) continue; // luz assada (só peças perto da fonte)
        for (let i = o; i < o + L.n; i++) { const b = i * 3, dx = f.x - pos[b], dy = f.y - pos[b + 1], dz = f.z - pos[b + 2], d = Math.hypot(dx, dy, dz); if (d >= f.r) continue;
          const k = (1 - d / f.r) ** 2 * f.I * Math.max(0.3, (nor[b] * dx + nor[b + 1] * dy + nor[b + 2] * dz) / (d || 1));
          lz[b] = Math.min(1.6, lz[b] + f.c[0] * k); lz[b + 1] = Math.min(1.6, lz[b + 1] + f.c[1] * k); lz[b + 2] = Math.min(1.6, lz[b + 2] + f.c[2] * k); } }
      o += L.n;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('luz', new THREE.BufferAttribute(lz, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh.geometry.dispose(); this.mesh.geometry = g; this.mesh.visible = n > 0;
    this.stats.rebuilds++; this.stats.rebuildMs = performance.now() - ts; this.stats.vertices = n; this.dirty = false;
    this._instancias();
  }
  // portas, lâmpadas, chamas e manchas de luz (barato: refeito quando algo muda e a cada quadro só a chama)
  _instancias() {
    let nP = 0, nB = 0, nM = 0; const energia = this.temEnergia(), t = this.g.time || 0;
    for (const p of this.pecas.values()) {
      const P = PECAS[p.t];
      if (p.t === 'porta' && nP < 48) { const co = Math.cos(p.ry), si = Math.sin(p.ry), hx = -0.49; // dobradiça na esquerda do vão
        _p.set(p.x + hx * co, p.y, p.z - hx * si); _q.setFromAxisAngle(UP, p.ry + (p.aberta ? -1.45 : 0)); this.portas.setMatrixAt(nP++, _m.compose(_p, _q, _s)); }
      const luz = P.lampada ? (energia && this._perto(p) ? P.lampada : null) : P.fogo ? P.fogo : null;
      if (luz && nB < 64) { const co = Math.cos(p.ry), si = Math.sin(p.ry), [lx, ly, lz] = luz, fl = P.fogo ? 0.75 + 0.25 * Math.sin(t * 11 + p.id) * Math.sin(t * 7.3) : 1;
        _p.set(p.x + lx * co + lz * si, p.y + ly + (P.fogo ? 0.06 : 0), p.z - lx * si + lz * co); _q.identity();
        this.brilho.setMatrixAt(nB, _m.compose(_p, _q, _v.set(P.fogo ? 1.6 * fl : 1, P.fogo ? 2.2 * fl : 0.7, P.fogo ? 1.6 * fl : 1))); this.brilho.setColorAt(nB++, _c.set(P.fogo ? 0xff8a2a : 0xfff4c8));
        if (nM < 64) { const r = P.fogo ? 4.2 * fl : 13; _p.set(_p.x, p.y + 0.03, _p.z); this.manchas.setMatrixAt(nM, _m.compose(_p, _q, _v.set(r, 1, r))); this.manchas.setColorAt(nM++, _c.set(P.fogo ? 0xff9a40 : 0xffe2a0)); } }
    }
    this.portas.count = nP; this.portas.instanceMatrix.needsUpdate = true;
    this.brilho.count = nB; this.brilho.instanceMatrix.needsUpdate = true; if (this.brilho.instanceColor) this.brilho.instanceColor.needsUpdate = true;
    this.manchas.count = nM; this.manchas.instanceMatrix.needsUpdate = true; if (this.manchas.instanceColor) this.manchas.instanceColor.needsUpdate = true;
    this.manchas.material.opacity = this.g.clock && this.g.clock.isNight ? 0.85 : 0.18; this.nLuzes = nB;
  }
  // fontes de luz (lâmpada com energia, fogueira, fogão a lenha) em coords do mundo
  _fontes() {
    const out = [], en = this.temEnergia();
    for (const p of this.pecas.values()) { const P = PECAS[p.t], l = P.lampada ? (en && this._perto(p) ? P.lampada : null) : P.fogo;
      if (!l) continue; const co = Math.cos(p.ry), si = Math.sin(p.ry), [lx, ly, lz] = l;
      out.push(P.fogo ? { id: p.id, x: p.x + lx * co + lz * si, y: p.y + ly + 0.25, z: p.z - lx * si + lz * co, r: 5, I: 1.3, c: [1, 0.55, 0.22], fogo: true }
        : { id: p.id, x: p.x + lx * co + lz * si, y: p.y + ly - 0.1, z: p.z - lx * si + lz * co, r: 11, I: 1.25, c: [1, 0.88, 0.62], fogo: false }); }
    return out;
  }
  _chave(F) { return F.map(f => f.id).join(','); }
  // ---------------------------------------------------------------- energia
  geradoresLigados() { const out = []; for (const p of this.pecas.values()) if (p.t === 'gerador' && p.lig && p.comb > 0) out.push(p); return out; }
  temEnergia() { return this.geradoresLigados().length > 0; }
  _perto(p) { for (const g of this.geradoresLigados()) if (Math.hypot(g.x - p.x, g.z - p.z) <= R_ENERGIA) return true; return false; }
  energiaEm(x, z) { for (const g of this.geradoresLigados()) if (Math.hypot(g.x - x, g.z - z) <= R_ENERGIA) return true; return false; }
  // ---------------------------------------------------------------- criar / remover
  _colisores(p) {
    for (const c of p.cols || []) { this.g.world.owner.delete(c.handle); this.rw.removeCollider(c, true); } p.cols = [];
    const co = Math.cos(p.ry), si = Math.sin(p.ry), q = yawQ(p.ry), own = { type: 'base', ref: p };
    const caixas = colisoresLocais(p.t);
    if (p.t === 'porta' && !p.aberta) caixas.push({ x: 0, y: 1.05, z: 0, sx: 1.0, sy: 2.1, sz: 0.06 });
    for (const k of caixas) { const x = p.x + k.x * co + k.z * si, z = p.z - k.x * si + k.z * co;
      const ky = p.sy || 1, d = this.R.ColliderDesc.cuboid(Math.max(0.02, k.sx / 2), Math.max(0.02, k.sy * ky / 2), Math.max(0.02, k.sz / 2)).setTranslation(x, p.y + k.y * ky, z).setRotation(q).setFriction(0.8);
      const c = this.rw.createCollider(d, this.corpo); this.g.world.owner.set(c.handle, own); p.cols.push(c); }
    // parkour-v1: rampa invisível por cima das quinas dos degraus — o passo automático do jogador (Rapier) não subia os blocos dos degraus
    // (nem na escada normal: o jogador parava no 1º degrau). A rampa (35° normal, 46° esticada até 4,2 m) fica abaixo do limite de 55°.
    // Só o jogador usa colisor físico para andar; os zumbis não (IA intocada).
    if (PECAS[p.t]?.grade === 'escada') { const h = ALT / 10 * (p.sy || 1), a = Math.atan2(10 * h, 4), Lr = Math.hypot(4, 10 * h), T = 0.08;
      const lz = -0.4 + Math.sin(a) * T / 2, ly = 5 * h - Math.cos(a) * T / 2, x = p.x + lz * si, z = p.z + lz * co;
      const s1 = Math.sin(p.ry / 2), c1 = Math.cos(p.ry / 2), s2 = Math.sin(-a / 2), c2 = Math.cos(-a / 2); // yaw × giro em x (−a)
      const d = this.R.ColliderDesc.cuboid((CEL - 0.2) / 2, T / 2, Lr / 2).setTranslation(x, p.y + ly, z).setRotation({ x: c1 * s2, y: c2 * s1, z: -s1 * s2, w: c1 * c2 }).setFriction(0.8);
      const c = this.rw.createCollider(d, this.corpo); this.g.world.owner.set(c.handle, own); p.cols.push(c); }
  }
  adicionar(t, x, y, z, ry, slot, extra = {}) {
    const P = PECAS[t]; if (!P || this.pecas.size >= this.limite) return null;
    const p = { id: this.seq++, t, x, y, z, ry, slot: slot || null, hp: P.hp, aberta: false, comb: 0, lig: false, cols: [], ...extra };
    if (P.guarda && !p.cont) { p.cont = new ItemContainer('caixote-' + p.id, { cols: P.guarda[0], rows: P.guarda[1] }); }
    if (p.cont) { const U = this.g.invUI; p.cont.onChange(() => { U.save(); U.render(); }); }
    this.pecas.set(p.id, p); if (slot) { this.grade.set(slot, p); for (const s of p.extraSlots || []) this.grade.set(s, p); }
    this._colisores(p); this.dirty = true; return p;
  }
  remover(p) {
    if (!this.pecas.has(p.id)) return;
    for (const c of p.cols || []) { this.g.world.owner.delete(c.handle); this.rw.removeCollider(c, true); } p.cols = [];
    this.pecas.delete(p.id); if (p.slot && this.grade.get(p.slot) === p) this.grade.delete(p.slot); for (const s of p.extraSlots || []) if (this.grade.get(s) === p) this.grade.delete(s);
    this.dirty = true;
  }
  // ---------------------------------------------------------------- dano e quebra
  dano(p, dmg, point, dir, force) {
    if (!p || !this.pecas.has(p.id) || !(dmg > 0)) return false;
    p.hp -= dmg; const P = PECAS[p.t], antes = (p.hp + dmg) / P.hp, agora = p.hp / P.hp;
    this.g.fx.burst(point || _p.set(p.x, p.y + 1, p.z), 6, P.mat === 'metal' ? 0x9aa0a6 : P.mat === 'alvenaria' ? 0xa6533a : P.mat === 'areia' ? 0xc2ad7a : 0x9a6b3c, 2.5, 0.2);
    if (p.hp <= 0) { this.quebrar(p, dir); return true; }
    if (Math.floor(antes * 3) !== Math.floor(agora * 3)) this.dirty = true; // escurece em 3 degraus
    return false;
  }
  quebrar(p, dir) {
    if (!this.pecas.has(p.id)) return; const G = this.g, P = PECAS[p.t], c = caixaLocal(p.t);
    this.remover(p); this.stats.quebradas++;
    _p.set(p.x, p.y + (c.y0 + c.y1) / 2, p.z);
    G.fx.burst(_p, 18, P.mat === 'metal' ? 0x8c939a : P.mat === 'alvenaria' ? 0xa6533a : P.mat === 'areia' ? 0xc2ad7a : 0x9a6b3c, 4, 0.3);
    if (G.fx.dust) G.fx.dust(_p, 4, 0xa8a196, 0.4);
    if (P.mat === 'metal') G.audio.metal?.(_p); else if (P.mat === 'madeira') { G.audio.wood?.(_p); G.audio.crumble?.(_p, 0.5); } else G.audio.crumble?.(_p, 0.9);
    // sobra um pouco de material no chão (1/4 do custo, nunca o martelo)
    const U = G.invUI; for (const [id, q] of P.custo) { const n = Math.floor(q / 4); if (n > 0) U.world.spawn(id, n, p.x + (Math.random() - 0.5), G.piso ? G.piso.y(p.x, p.z) : 0, p.z + (Math.random() - 0.5)); }
    if (p.cont) for (const e of p.cont.slots) if (e) U.world.spawn(e.id, e.qty, p.x + (Math.random() - 0.5) * 0.6, 0, p.z + (Math.random() - 0.5) * 0.6, e.uid, e.a);
    this._apoioCascata(); U.save();
  }
  // sem apoio → cai também (repete até estabilizar)
  _apoioCascata() {
    for (let volta = 0; volta < 8; volta++) { let caiu = false;
      for (const p of [...this.pecas.values()]) { if (!p.g || andarDe(p.g.n) === 0) continue; const P = PECAS[p.t];
        const sem = new Map(this.grade); sem.delete(p.slot); if (apoio(sem, p.t, p.g)) { this.quebrar(p); caiu = true; } }
      if (!caiu) break; }
  }
  explode(pos, radius, power) {
    for (const p of [...this.pecas.values()]) { const c = caixaLocal(p.t), d = Math.hypot(p.x - pos.x, p.y + (c.y0 + c.y1) / 2 - pos.y, p.z - pos.z); if (d > radius + 1) continue;
      const k = Math.max(0, 1 - Math.max(0, d - 1) / radius); this.dano(p, power * 2.2 * k, null, _v.set(p.x - pos.x, 0.5, p.z - pos.z).normalize(), 6 * k); }
  }
  // ---------------------------------------------------------------- zumbis: batem nas peças; estacas ferem e seguram
  _distCaixa(p, x, z) { const c = caixaLocal(p.t), co = Math.cos(p.ry), si = Math.sin(p.ry), dx = x - p.x, dz = z - p.z, lx = dx * co - dz * si, lz = dx * si + dz * co;
    return Math.hypot(Math.max(c.x0 - lx, 0, lx - c.x1), Math.max(c.z0 - lz, 0, lz - c.z1)); }
  _zumbis(dt) {
    const Z = this.g.zombies, P = this.g.player; if (!Z || !this.pecas.size) return;
    for (const z of Z.list) {
      if (z.dead || Math.abs(z.x - P.pos.x) > 60 || Math.abs(z.z - P.pos.z) > 60) continue;
      let tz = this._zt.get(z); if (!tz) this._zt.set(z, tz = { bate: 1.1, fere: 0 }); tz.bate -= dt; tz.fere -= dt;
      for (const p of this.pecas.values()) {
        if (Math.abs(p.x - z.x) > 3.5 || Math.abs(p.z - z.z) > 3.5) continue;
        const c = caixaLocal(p.t); if ((z.y || 0) > p.y + c.y1 || (z.y || 0) + 1.7 < p.y + c.y0) continue;
        const d = this._distCaixa(p, z.x, z.z);
        if ((p.t === 'estacas' || PECAS[p.t].estaca) && d < 0.45) { // mineracao-v1: estacas reforçadas também // fere e segura
          if (z.body) { const v = z.body.linvel(); z.body.setLinvel({ x: v.x * 0.35, y: v.y, z: v.z * 0.35 }, true); }
          if (tz.fere <= 0) { tz.fere = 0.7; Z.damage(z, 14, _v.set(z.x - p.x, 0, z.z - p.z).normalize(), 0.6, _p.set(z.x, (z.y || 0) + 0.8, z.z)); p.hp -= 3; this.stats.estacaHits++; if (p.hp <= 0) this.quebrar(p); }
          break;
        }
        if (d < 0.75 && (z.state === 'chase' || z.state === 'noise') && tz.bate <= 0 && p.t !== 'fogueira' && !PECAS[p.t].baixa) { // bate na peça (como bate numa parede)
          tz.bate = 1.1; this.stats.danoZumbi += 13; this.g.audio.hit?.(_p.set(z.x, (z.y || 0) + 1.2, z.z)); this.dano(p, 13, _p, _v.set(p.x - z.x, 0, p.z - z.z).normalize(), 2); break;
        }
      }
    }
  }
  // ---------------------------------------------------------------- interação (USAR)
  alvo(o, f, tw, own) {
    if (this.ativo) return null;
    let best = null, bt = 2.6;
    for (const p of this.pecas.values()) { const P = PECAS[p.t]; if (!(p.t === 'porta' || P.gerador || P.cozinha || P.guarda || P.bancada)) continue;
      if (Math.abs(p.x - o.x) > 3.5 || Math.abs(p.z - o.z) > 3.5) continue;
      const c = caixaLocal(p.t), b = { x: p.x + ((c.x0 + c.x1) / 2) * Math.cos(p.ry) + ((c.z0 + c.z1) / 2) * Math.sin(p.ry), y: p.y + (c.y0 + c.y1) / 2, z: p.z - ((c.x0 + c.x1) / 2) * Math.sin(p.ry) + ((c.z0 + c.z1) / 2) * Math.cos(p.ry),
        hx: (c.x1 - c.x0) / 2 + 0.05, hy: (c.y1 - c.y0) / 2, hz: Math.max(0.3, (c.z1 - c.z0) / 2 + 0.05), co: Math.cos(p.ry), si: Math.sin(p.ry) };
      if (p.t === 'porta') { b.hx = 0.55; b.hy = 1.05; b.y = p.y + 1.05; b.x = p.x; b.z = p.z; }
      const d = raio(o, f, b, bt); if (d < 0) continue;
      const mesmo = own && own.type === 'base' && own.ref === p; if (!mesmo && d > tw + 0.1) continue;
      bt = d; best = p; }
    return best ? this._alvo(best) : null;
  }
  _alvo(p) {
    const self = this, P = PECAS[p.t], G = this.g, valido = (o) => this.pecas.has(p.id) && Math.hypot(p.x - o.x, p.z - o.z) < 3.2;
    if (P.cozinha) { const fz = P.fogo, co = Math.cos(p.ry), si = Math.sin(p.ry); const a = this.sv.cozinha.alvoFogo('b' + p.id, P.nome, { x: p.x + fz[0] * co + fz[2] * si, y: p.y + fz[1], z: p.z - fz[0] * si + fz[2] * co }, () => this.pecas.has(p.id)); a.key = 'b' + p.id; return a; }
    if (p.t === 'porta') return { key: 'b' + p.id, valido, rotulo: () => ({ k: 'bp' + p.id + p.aberta, verbo: p.aberta ? 'Fechar' : 'Abrir', sub: 'porta' }), usar: () => self.alternarPorta(p) };
    if (P.gerador) return { key: 'b' + p.id, valido, rotulo: () => { const g = G.invUI.inv.count('combustivel'); if (p.comb <= 0) return g ? { k: 'bg' + p.id + 'a' + g, verbo: 'Abastecer', sub: `gerador (${g} galão${g > 1 ? 'ões' : ''})` } : { k: 'bg0' + p.id, verbo: 'Gerador', sub: 'sem combustível' };
      return { k: 'bg' + p.id + p.lig + Math.ceil(p.comb), verbo: p.lig ? 'Desligar' : 'Ligar', sub: `gerador · ${Math.ceil(p.comb)} h` }; }, usar: () => self.usarGerador(p) };
    if (P.guarda) return { key: 'b' + p.id, valido, rotulo: () => ({ k: 'bc' + p.id + p.cont.used(), verbo: 'Abrir', sub: `caixote ${p.cont.usedCells()}/${p.cont.size}` }),
      usar: () => { G.invUI.openChest({ id: 'caixote-' + p.id, kind: 'caixote', nome: 'Caixote', container: p.cont, x: p.x, y: p.y, z: p.z }); return true; } };
    if (P.bancada) return { key: 'b' + p.id, valido, rotulo: () => ({ k: 'bb' + p.id, verbo: 'Construir', sub: 'bancada' }), usar: () => self.abrirMenu() };
    return null;
  }
  alternarPorta(p) { p.aberta = !p.aberta; this._colisores(p); this._instancias(); this.g.audio.door?.(_p.set(p.x, p.y + 1, p.z)); this.g.invUI.save(); return true; }
  usarGerador(p) {
    const G = this.g, U = G.invUI;
    if (p.comb <= 0) { if (!U.inv.count('combustivel')) { G.toast('Gerador sem combustível: ache um galão.', 1.8); return false; }
      U._tx(() => { U.inv.take('combustivel', 1); p.comb += HORAS_GALAO; }); G.toast(`Gerador abastecido (+${HORAS_GALAO} h)`, 1.4); U.save(); return this._partida(p); }
    if (p.lig || p.ligarEm > 0) { p.lig = false; p.ligarEm = 0; G.toast('Gerador desligado', 1.6); U.save(); G.audio.tone?.(0.25, 140, 60, 0.2, 'sawtooth'); this._instancias(); this._avisaEnergia(); return true; }
    return this._partida(p);
  }
  // sobrevivencia-c: dar partida = minijogo do cordão (acertar = liga já; errar 3×, tempo ou "Pular" = pega no tranco depois de 2,5 s)
  _partida(p) {
    const G = this.g, A = G.audio; if (this.sv.acao) return false;
    const mini = new Minijogo(this.sv, { tipo: 'tempo', titulo: 'Dar partida', sub: 'puxe o cordão no verde', botao: 'PUXAR', alvos: 1, tentativas: 3, largura: 0.15, vel: 1.3, dur: 5,
      som: (ev) => { if (!A || !A.ctx) return; A.noise(0.35, ev === 'acerto' ? 160 : 420, 1, 0.25, 'lowpass', 0.01, 0.6); if (ev !== 'acerto') setTimeout(() => A.tone?.(0.2, 70, 40, 0.15, 'sawtooth'), 120); } });
    return this.sv.iniciar({ titulo: 'Gerador', sub: 'partida', dur: 1e9, mini, x: p.x, z: p.z, raio: 2.9, passoSom: 9,
      fim: (res) => { this.stats.partidas = (this.stats.partidas || 0) + 1;
        if (typeof res === 'number' && res >= 1) this._ligar(p); else { p.ligarEm = ATRASO_TRANCO; this.stats.trancos = (this.stats.trancos || 0) + 1; G.toast('Engasgou… vai pegar no tranco', 1.6); } } });
  }
  _ligar(p) { const G = this.g; p.ligarEm = 0; if (p.comb <= 0 || !this.pecas.has(p.id)) return; p.lig = true; G.toast('Gerador ligado: a base tem energia', 1.6); G.invUI.save();
    G.audio.tone?.(0.25, 90, 140, 0.2, 'sawtooth'); this._instancias(); this._avisaEnergia(); }
  _avisaEnergia() { const e = this.temEnergia(); if (e !== this._energiaAntes) { this._energiaAntes = e; try { dispatchEvent(new CustomEvent('pz-energia', { detail: { temEnergia: e } })); } catch (err) {} } }
  // ---------------------------------------------------------------- por quadro
  update(dt) {
    const G = this.g;
    if (this.dirty) this._refazer();
    // combustível: gasta em horas de jogo
    const h = G.clock ? G.clock.t : 0, dh = this._h === undefined ? 0 : Math.max(0, Math.min(2, h - this._h)); this._h = h;
    for (const p of this.pecas.values()) if (p.ligarEm > 0) { p.ligarEm -= dt; if (p.ligarEm <= 0) this._ligar(p); }
    let mudou = false; for (const p of this.pecas.values()) if (p.t === 'gerador' && p.lig && p.comb > 0) { p.comb = Math.max(0, p.comb - dh); if (p.comb === 0) { p.lig = false; mudou = true; G.toast('O gerador ficou sem combustível', 2); } }
    if (mudou) { this._instancias(); this._avisaEnergia(); G.invUI.save(); }
    // ronco do gerador perto
    this._somT = (this._somT || 0) - dt; if (this._somT <= 0) { this._somT = 0.5; const P = G.player; for (const g of this.geradoresLigados()) { const d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < 18 && G.audio.ctx) G.audio.noise(0.5, 110, 1, 0.12 * (1 - d / 18), 'lowpass', 0.05, 1); } }
    this._zumbis(dt);
    // chamas tremem (só as instâncias)
    this._fT = (this._fT || 0) - dt; if (this._fT <= 0 && this.nLuzes) { this._fT = 0.08; this._instancias(); }
    // luz: noite liga a emissão assada; a fonte acesa mudou (gerador, peça nova/quebrada) → refaz a malha
    const noite = G.clock && G.clock.isNight ? 1 : 0.12; this._uNoite.value += (noite - this._uNoite.value) * Math.min(1, dt * 1.5);
    this._lT = (this._lT || 0) - dt; if (this._lT <= 0) { this._lT = 0.5; this._F = this._fontes(); if (this._chave(this._F) !== this._chaveLuz) this.dirty = true; }
    if (this.luz) { const P = G.player, F = this._F || []; let b = null, bd = 45;
      for (const f of F) { const d = Math.hypot(f.x - P.pos.x, f.z - P.pos.z) - (f.fogo ? 0 : 6); if (d < bd) { bd = d; b = f; } }
      if (b) { const t = G.time || 0, fl = b.fogo ? 0.75 + 0.25 * Math.sin(t * 11 + b.id) * Math.sin(t * 7.3) : 1;
        this.luz.position.set(b.x, b.y, b.z); this.luz.distance = b.fogo ? 8 : 18; this.luz.color.setRGB(b.c[0], b.c[1], b.c[2]);
        this.luz.intensity = (b.fogo ? 9 : 40) * fl * (0.25 + 0.75 * this._uNoite.value); } else this.luz.intensity = 0; }
    this._prevAtualizar(dt);
  }
  // ---------------------------------------------------------------- menu
  _dom() {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const m = this.menuEl = document.createElement('div'); m.id = 'svMenu'; m.hidden = true;
    m.innerHTML = `<div class="pn" role="dialog" aria-label="Construir"><header><b>Construir</b>${Object.entries(CATS_BASE).map(([k, n]) => `<button type="button" class="aba" data-cat="${k}">${n}</button>`).join('')}<button type="button" class="x" aria-label="Fechar">✕</button></header><div class="ls"></div><div class="msg"></div></div>`;
    document.body.appendChild(m); this.cat = 'estrutura';
    m.querySelector('.x').addEventListener('click', () => this.fecharMenu());
    for (const b of m.querySelectorAll('.aba')) b.addEventListener('click', () => { this.cat = b.dataset.cat; this._renderMenu(); });
    m.querySelector('.ls').addEventListener('click', (e) => { const c = e.target.closest('.cd'); if (c) this.escolher(c.dataset.t); });
    const tap = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('touchstart', (e) => { if (!this.ativo) return; if (e.cancelable) e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', () => { if (this.ativo) fn(); }); };
    tap('bBuildOk', () => this.confirmar()); tap('bBuildRot', () => this.girar()); tap('bBuildX', () => this.cancelar());
    addEventListener('keydown', (e) => {
      if (this.ativo) { if (e.code === 'KeyR') { e.preventDefault(); e.stopImmediatePropagation(); this.girar(); } else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (this.g.build) this.g.build._esc = performance.now(); this.cancelar(); } return; }
      if (!this.menuEl.hidden && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); if (this.g.build) this.g.build._esc = performance.now(); this.fecharMenu(); return; }
      if (e.code === 'KeyB' && this.g.running && !this.g.invUI.open && !this.g.player.dead && !this.g.hud?.menuOpen) { e.preventDefault(); this.menuEl.hidden ? this.abrirMenu() : this.fecharMenu(); }
    }, true);
  }
  get menuAberto() { return this.menuEl && !this.menuEl.hidden; }
  abrirMenu() {
    if (!this.menuEl) return false; this.g.invUI.toggle(false); if (this.ativo) this._fim();
    this.menuEl.hidden = false; this.g.invUI._block(); try { document.exitPointerLock?.(); } catch (e) {} this._renderMenu(); return true;
  }
  fecharMenu(volta = true) { if (!this.menuEl || this.menuEl.hidden) return; this.menuEl.hidden = true; if (volta && this.g.running && !this.ativo) { this.g.input.enabled = true; if (!this.g.mobile) try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} } }
  _conta() { const inv = this.g.invUI.inv; return { contar: (id) => inv.count(id), martelo: inv.count('martelo') > 0 }; }
  _renderMenu() {
    const { contar, martelo } = this._conta(), ls = this.menuEl.querySelector('.ls');
    for (const b of this.menuEl.querySelectorAll('.aba')) b.classList.toggle('on', b.dataset.cat === this.cat);
    ls.innerHTML = IDS_PECAS.filter(t => PECAS[t].cat === this.cat).map(t => { const P = PECAS[t], fl = falta(t, contar, martelo), trava = this._trava(t);
      if (trava) return `<button type="button" class="cd off trav" data-t="${t}"><h4>${P.nome}</h4><p>Travada: ${trava}. Ganhe XP construindo, consertando, cozinhando e fabricando.</p></button>`; // parkour-v1
      const ig = (P.martelo ? [`<span class="${martelo ? '' : 'f'}">${itemIcon('martelo')}martelo</span>`] : []).concat(P.custo.map(([id, q]) => `<span class="${contar(id) >= q ? '' : 'f'}">${itemIcon(id)}${Math.min(contar(id), q)}/${q}</span>`));
      return `<button type="button" class="cd${fl.length ? ' off' : ''}" data-t="${t}"><h4>${P.nome}</h4><p>${P.desc}</p><div class="ig">${ig.join('')}</div></button>`; }).join('');
    this.menuEl.querySelector('.msg').textContent = `${this.pecas.size}/${this.limite} peças · ${this.temEnergia() ? 'base com energia' : 'sem energia'}`;
  }
  // parkour-v1: peça avançada travada pela Inteligência (habilidades.js NIVEL_PECA); as básicas ficam livres no nível 0
  _trava(t) { const pk = this.g.pk; if (!pk || pk.pecaLiberada(t)) return null; return 'Inteligência nível ' + pk.hab.nivelPeca(t); }
  escolher(t) {
    { const tr = this._trava(t); if (tr) { this.menuEl.querySelector('.msg').textContent = `${PECAS[t].nome}: precisa de ${tr} (ganhe XP construindo, consertando, cozinhando e fabricando)`; return false; } }
    const { contar, martelo } = this._conta(), fl = falta(t, contar, martelo);
    if (fl.length) { this.menuEl.querySelector('.msg').textContent = 'Faltam: ' + fl.map(([id, q]) => `${q} ${ITEMS[id].name.toLowerCase()}`).join(', '); return false; }
    this.fecharMenu(false); return this.iniciar(t);
  }
  // ---------------------------------------------------------------- modo de posicionar
  iniciar(t) {
    if (!PECAS[t]) return false; this.ativo = true; this.tipo = t; this.rot = 0; this.pose = null; this.valid = null; this.t = 0; this._obs.clear();
    this.ghost.geometry.dispose(); this.ghost.geometry = this.geoGhost(t); this.ghost.visible = true;
    document.body.classList.add('building'); const h = $('buildHint'); if (h) h.hidden = false; this.g.input.enabled = true;
    if (!this.g.mobile) try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {}
    this.g.toast(this.g.mobile ? 'Mire onde construir e toque ✓' : 'Mire · E/clique constrói · R gira · Esc sai', 2.2); return true;
  }
  cancelar() { if (!this.ativo) return; this._fim(); this.g.toast('Construção cancelada', 1.2); }
  _fim() { this.ativo = false; this.ghost.visible = false; if (!this.g.build?.active) { document.body.classList.remove('building'); const h = $('buildHint'); if (h) h.hidden = true; } }
  girar() { if (this.ativo) { this.rot = (this.rot + 1) % 8; this.t = 0; } }
  // entrada antes do jogador (main.js): USAR/clique confirmam; ataque não acontece
  antesDoJogador() {
    if (this.menuAberto) { this.g.invUI._block(); return; }
    if (!this.ativo) return; const G = this.g, inp = G.input;
    if (G.player.dead || G.invUI.open) { this._fim(); return; }
    if (inp.use) { inp.use = false; this.confirmar(); } if (inp.attack) { inp.attack = false; if (!G.mobile) this.confirmar(); } inp.bomb = false;
  }
  // onde a peça fica, pelo ponto mirado
  mira() {
    const G = this.g, cam = G.camera, P = G.player, R = this.R, t = this.tipo, PP = PECAS[t]; _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const o = cam.position, maxT = PP.grade ? 8 : 5;
    const hit = this.rw.castRayAndGetNormal(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _f.x, y: _f.y, z: _f.z }), maxT, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.col, undefined);
    let px, py, pz, hor = true, bcm = 0, own = null;
    if (hit) { const d = hit.timeOfImpact ?? hit.toi; px = o.x + _f.x * d; py = o.y + _f.y * d; pz = o.z + _f.z * d; hor = hit.normal.y > 0.6;
      own = G.world.owner.get(hit.collider.handle);
      // parkour-v1: construir em cima de casa/prédio. Laje (telhado plano) = base nova da grade; telhado inclinado (telha) = não dá
      if (PP.grade) { if (own && own.type === 'base' && own.ref.g) bcm = Math.floor(own.ref.g.n / NB);
        else if (own && own.type === 'chunk' && (own.ref.t === 'flat' || own.ref.t === 'slab') && hor && py > 1.2) bcm = Math.round(py * 20) * 5;
        else if (own && own.type === 'chunk' && own.ref.t === 'tile') return { x: px, y: py, z: pz, ry: 0, t, inclinado: true, slot: null }; }
      // escada de degraus mirando a parede de uma casa: encosta nela e sobe até a beirada do telhado (fora da grade)
      if (t === 'escada' && own && own.type === 'chunk' && !hor && Math.abs(hit.normal.y) < 0.3 && G.pk) { const e = this._escadaCasa(o, _f); if (e) return e; }
      if (!hor && !PP.grade) { px += hit.normal.x * 0.45; pz += hit.normal.z * 0.45; py = this._chao(px, pz); } }
    else if (_f.y < -0.05) { const d = (o.y - 0) / -_f.y; if (d > maxT + 2) return null; px = o.x + _f.x * d; py = 0; pz = o.z + _f.z * d; }
    else return null;
    if (PP.grade) { // escada sobe para longe do jogador (yaw 0 = norte)
      const g = gradeDoPonto(t, px, py, pz, hor, (((-Math.round(P.yaw / (Math.PI / 2))) % 4) + 8 + Math.floor(this.rot / 2)) % 4, bcm);
      const s = poseGrade(t, g.i, g.j, g.n, g.o, this._dirEscada(g.d)); if (!bcm) s.y += this._y0(s.x, s.z); return { ...s, g, t }; }
    const sx = Math.round(px * 4) / 4, sz = Math.round(pz * 4) / 4, ry = Math.round(P.yaw / (Math.PI / 4)) * (Math.PI / 4) + this.rot * Math.PI / 4;
    return { x: sx, y: hor ? Math.max(py, this._chao(sx, sz)) : this._chao(sx, sz), z: sz, ry, t };
  }
  _dirEscada(d) { return d; }
  // parkour-v1: escada de degraus encostada na parede de uma casa: mesma medida da escada de mão (parede, beirada, laje lá em cima); a escada
  // estica na altura (sy) até a beirada — degraus de até 0,5 m (o passo automático do jogador sobe 0,55 m). Mais alta: escada de mão.
  _escadaCasa(o, f) {
    const m = this.g.pk.esc.medir({ x: o.x, y: o.y, z: o.z }, { x: f.x, y: f.y, z: f.z }); if (!m || m.recusa) return null;
    const t = 'escada', H = m.top.y - 0.05 - m.foot.y, fx = -m.n.x, fz = -m.n.z, y = Math.max(m.foot.y, this._y0(m.top.x + m.n.x * 2, m.top.z + m.n.z * 2));
    const base = { x: m.top.x + m.n.x * 2.06, y, z: m.top.z + m.n.z * 2.06, ry: Math.atan2(fx, fz), t, slot: null, casa: true, H };
    if (H > 5.0) return { ...base, alta: true }; if (H < 1.6) return null;
    // quem sobe passa? (beiral, marquise ou sacada em cima da escada): a cápsula do jogador tem que caber no fim da rampa, perto da parede
    const Hs = m.top.y - 0.05 - y, pk = this.g.pk;
    for (const lz of [0.4, 1.0, 1.6]) { const ys = y + Math.min(1, (lz + 2.4) / 4) * Hs; if (!pk.cabe({ x: base.x + fx * lz, y: ys + 0.9, z: base.z + fz * lz })) return { ...base, teto: true }; }
    return { ...base, sy: Hs / ALT };
  }
  // parkour-v1: peça no térreo de uma laje: a laje tem que estar embaixo (raios para baixo nos cantos do pé da peça)
  _naLaje(pose) {
    const t = pose.t, PP = PECAS[t], b = baseDe(pose.g.n), co = Math.cos(pose.ry), si = Math.sin(pose.ry), pts = [];
    if (PP.grade === 'piso') for (const a of [-0.7, 0.7]) for (const c of [-0.7, 0.7]) pts.push([a, c]);
    else if (PP.grade === 'parede') pts.push([-0.85, 0], [0.85, 0]);
    else if (PP.grade === 'escada') for (const a of [-0.7, 0.7]) for (const c of [-1.7, -0.3, 0.3, 1.7]) pts.push([a, c]);
    for (const [lx, lz] of pts) { const x = pose.x + lx * co + lz * si, z = pose.z - lx * si + lz * co;
      const h = this.rw.castRay(new this.R.Ray({ x, y: b + 0.6, z }, { x: 0, y: -1, z: 0 }), 1.0, true, this.R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.g.player.col);
      if (!h) return false; const y = b + 0.6 - (h.timeOfImpact ?? h.toi), ow = this.g.world.owner.get(h.collider.handle);
      if (Math.abs(y - b) > 0.15 || !(ow && (ow.type === 'chunk' || ow.type === 'base'))) return false; }
    return true;
  }
  _chao(x, z) { const B = this.g.build; return Math.max(B ? B.floorAt(x, z) : 0, this._y0(x, z)); }
  // piso DESENHADO sem colisão (praça 0,16 m, placas das casas 0,10 m — piso.js): as peças assentam nele, não embaixo dele
  _y0(x, z) { const P = this.g.piso; return P ? Math.max(0, P.y(x, z)) : 0; }
  // validação completa (prévia, confirmação e testes). Devolve null ou o motivo.
  validar(pose) {
    const G = this.g, P = G.player, t = pose.t, PP = PECAS[t];
    if (pose.inclinado) return 'inclinado'; if (pose.alta) return 'alta'; if (pose.teto) return 'teto';
    if (this.pecas.size >= this.limite) return 'limite';
    const { contar, martelo } = this._conta(); if (falta(t, contar, martelo).length) return 'materiais';
    const dist = Math.hypot(pose.x - P.pos.x, pose.z - P.pos.z); if (dist > (PP.grade ? 7 : 4.5)) return 'longe'; if (!PP.grade && dist < 0.6) return 'perto';
    if (PP.grade && pose.g) { if (this.grade.has(pose.slot)) return 'ocupado';
      if (pose.g.n >= NB && andarDe(pose.g.n) === 0 && !this._naLaje(pose)) return 'laje';
      if (PP.grade === 'escada') for (const [i, j] of pose.cels) { if (this.grade.has(`e:${i}:${j}:${pose.g.n}`) || this.grade.has(`p:${i}:${j}:${pose.g.n + 1}`)) return 'ocupado'; }
      if (PP.grade === 'piso' && (this.grade.has(`e:${pose.g.i}:${pose.g.j}:${pose.g.n - 1}`))) return 'escada';
      const ap = apoio(this.grade, t, pose.g); if (ap) return ap; }
    // física: encosta em algo (peças de grade podem encostar umas nas outras)
    let why = null; const co = Math.cos(pose.ry), si = Math.sin(pose.ry), q = yawQ(pose.ry), ky = pose.sy || 1;
    for (const k of colisoresLocais(t)) { if (why) break; const x = pose.x + k.x * co + k.z * si, z = pose.z - k.x * si + k.z * co;
      this.rw.intersectionsWithShape({ x, y: pose.y + k.y * ky, z }, q, new this.R.Cuboid(Math.max(0.01, k.sx / 2 - 0.05), Math.max(0.01, k.sy * ky / 2 - 0.05), Math.max(0.01, k.sz / 2 - 0.05)), (col) => {
        if (col.handle === P.col.handle) { why = 'jogador'; return false; }
        const ow = G.world.owner.get(col.handle); if (ow && ow.type === 'base' && PP.grade && PECAS[ow.ref.t].grade) return true;
        if (col.isSensor && col.isSensor()) return true;
        why = 'objeto'; return false; }); }
    if (why) return why;
    // porta de casa: só o batente com porta pode ficar nela
    const fx = PP.grade === 'parede' ? (CEL + ESP) / 2 : PP.grade ? CEL / 2 : (caixaLocal(t).x1 - caixaLocal(t).x0) / 2, fz = PP.grade === 'parede' ? ESP / 2 : PP.grade === 'escada' ? CEL : PP.grade ? CEL / 2 : (caixaLocal(t).z1 - caixaLocal(t).z0) / 2;
    const me = obb(pose.x, pose.z, fx, fz, pose.ry), W = G.world, c0 = W.cellNear(pose.x, pose.z);
    if (t !== 'porta') for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const cx = c0.cx + dx, cz = c0.cz + dz; if (cx < 0 || cz < 0 || cx >= W.NX || cz >= W.NZ) continue;
      for (const b of W.cells[cz * W.NX + cx].blds) { const [x0, x1, z0, z1] = b.bb; if (pose.x < x0 - 4 || pose.x > x1 + 4 || pose.z < z0 - 4 || pose.z > z1 + 4) continue;
        let ob = this._obs.get(b.id); if (!ob) { ob = obstaclesFor(W, b); this._obs.set(b.id, ob); } for (const d of ob.doors) if (overlap(me, d)) return 'porta'; } }
    // não prender o jogador (paredes no andar dele)
    if (PP.grade === 'parede') { const bb = Math.floor(pose.g.n / NB), pn = bb * NB + Math.max(0, Math.floor((P.pos.y - bb / 100 + 0.3) / ALT)); if (pose.g.n === pn && prende(this.grade, pose.slot, t, Math.floor(P.pos.x / CEL), Math.floor(P.pos.z / CEL), pn)) return 'prende'; }
    // dentro de casa: peça livre não pode trancar a passagem (mesma regra dos baús)
    if (!PP.grade && G.build) { const b = G.build.buildingAt(pose.x, pose.z); if (b) { W._cellTables(b.cell); const grid = circulationGrid(b);
      if (grid) { for (const tb of b.tables) grid.commit(obb(tb.x, tb.z, tb.w / 2, tb.d / 2, tb.ry)); if (!grid.tryAdd(me)) return 'circulacao'; } } }
    return null;
  }
  _prevAtualizar(dt) {
    if (!this.ativo) return;
    const p = this.mira(); this.t -= dt;
    if (!p) { this.pose = null; this.valid = 'ceu'; this.ghost.visible = false; }
    else { const mudou = !this.pose || this.pose.slot !== p.slot || Math.hypot(p.x - this.pose.x, p.z - this.pose.z) > 0.04 || Math.abs(p.ry - this.pose.ry) > 0.02 || Math.abs(p.y - this.pose.y) > 0.02;
      this.pose = p; if (mudou || this.t <= 0) { this.valid = this.validar(p); this.t = 0.25; }
      this.ghost.visible = true; this.ghost.position.set(p.x, p.y, p.z); this.ghost.rotation.set(0, p.ry, 0); this.ghost.scale.set(1, p.sy || 1, 1); }
    const ok = this.valid === null; this.ghost.material.color.setHex(ok ? 0x3fd16a : 0xe0463a);
    const h = $('buildHint'); if (h) { const k = this.tipo + (ok ? 'ok' : this.valid); if (h.dataset.k !== k) { h.dataset.k = k; h.classList.toggle('bad', !ok);
      h.innerHTML = `<b>${PECAS[this.tipo].nome}</b><div class="a">${icon(ok ? 'check' : 'x')}${ok ? 'Pode construir' : 'Não dá: ' + REASON[this.valid]}</div>`; } }
    const b = $('bBuildOk'); if (b) b.classList.toggle('off', !ok);
  }
  // confirma: valida de novo, gasta o material e cria (mesma transação)
  confirmar(pose = this.pose) {
    if (!this.ativo && !pose) return false; const G = this.g, U = G.invUI;
    if (!pose) { G.toast('Mire no chão ou numa peça', 1.4); return false; }
    const why = this.validar(pose); if (why) { this.valid = why; G.toast('Não dá para construir aqui: ' + REASON[why], 1.6); return false; }
    const t = pose.t, P = PECAS[t];
    const p = U._tx(() => { for (const [id, q] of P.custo) { const got = U.inv.take(id, q); if (got < q) { U.inv.add(id, got); return null; } }
      const extra = pose.g ? { g: pose.g, extraSlots: pose.cels ? pose.cels.map(([i, j]) => `e:${i}:${j}:${pose.g.n}`) : [] } : {}; if (pose.sy) extra.sy = pose.sy; // parkour-v1: escada esticada até o telhado
      return this.adicionar(t, pose.x, pose.y, pose.z, pose.ry, pose.slot, extra); });
    if (!p) { G.toast('Não foi possível construir', 1.6); return false; }
    this.stats.construidas++; G.pk?.xp('int', 12); /* parkour-v1: XP de Inteligência */ this.t = 0; this.pose = null; G.audio.wood?.(_p.set(p.x, p.y + 0.5, p.z)); G.audio.hit?.(_p);
    if (P.martelo) { this.sv.fp?.inicia('martelar'); setTimeout(() => G.audio.hit?.(_p.set(p.x, p.y + 0.5, p.z)), 400); } // sobrevivencia-c: martelada (mãos + cabeça)
    if (t === 'barricada') this._pregar(p);
    G.toast(`${P.nome} construída`, 1.0);
    const { contar, martelo } = this._conta(); if (falta(t, contar, martelo).length) { this._fim(); G.toast(`${P.nome}: acabou o material`, 1.6); }
    return p;
  }
  // sobrevivencia-c: barricada — 3 pregos no tempo certo (cada acerto +10% de vida). Opcional: "Pular" ou o tempo acabar = sem bônus
  _pregar(p) {
    const G = this.g, A = G.audio; if (this.sv.acao) return false;
    const mini = new Minijogo(this.sv, { tipo: 'tempo', titulo: 'Pregar a barricada', sub: '3 pregos', botao: 'MARTELAR', alvos: 3, tentativas: 3, largura: 0.2, vel: 1.4, dur: 6,
      dica: 'cada prego certo = barricada mais forte', som: (ev) => { if (ev === 'pular') return; this.sv.fp?.inicia('martelar'); if (A && A.ctx) { if (ev === 'acerto') G.audio.hit?.(_p.set(p.x, p.y + 0.6, p.z)); else A.tone(0.12, 900, 500, 0.08, 'triangle'); } } });
    return this.sv.iniciar({ titulo: 'Barricada', sub: 'pregos', dur: 1e9, mini, x: p.x, z: p.z, raio: 4, passoSom: 9,
      fim: (res) => { const n = typeof res === 'number' ? res : 0; p.pregos = n; if (n && this.pecas.has(p.id)) { p.hp = Math.round(p.hp + PECAS[p.t].hp * BONUS_PREGO * n); this.dirty = true; G.invUI.save(); }
        G.toast(n ? `Barricada reforçada: ${n} prego${n > 1 ? 's' : ''} certo${n > 1 ? 's' : ''} (+${n * 10}% de vida)` : 'Barricada sem reforço', 1.6); } });
  }
  // ---------------------------------------------------------------- save
  toJSON() { return { v: 1, pecas: [...this.pecas.values()].map(p => { const o = { t: p.t, x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), r: +p.ry.toFixed(4), hp: Math.round(p.hp) };
    if (p.slot) { o.s = p.slot; o.g = p.g; if (p.extraSlots && p.extraSlots.length) o.e = p.extraSlots; } if (p.sy) o.sy = +p.sy.toFixed(3); if (p.aberta) o.a = 1; if (p.comb) o.c = +p.comb.toFixed(2); if (p.lig) o.l = 1; if (p.cont) o.it = p.cont.toJSON(); return o; }) }; }
  load(s) {
    if (this.ativo) this._fim(); this.fecharMenu(false);
    for (const p of [...this.pecas.values()]) this.remover(p); this.grade.clear(); this.seq = 1;
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    for (const o of (s && Array.isArray(s.pecas) ? s.pecas : [])) { if (!o || !PECAS[o.t] || !num(o.x) || !num(o.y) || !num(o.z)) continue;
      if (o.s && this.grade.has(o.s)) continue;
      const extra = { hp: num(o.hp) ? Math.max(1, Math.min(PECAS[o.t].hp * (1 + BONUS_PREGO * 3), o.hp)) : PECAS[o.t].hp, aberta: !!o.a, comb: num(o.c) ? Math.max(0, o.c) : 0, lig: !!o.l };
      if (o.g && typeof o.g === 'object') extra.g = o.g; if (num(o.sy) && o.sy > 0.5 && o.sy < 2.2) extra.sy = o.sy; if (Array.isArray(o.e)) extra.extraSlots = o.e.filter(x => typeof x === 'string');
      if (PECAS[o.t].guarda) { extra.cont = new ItemContainer('caixote', { cols: PECAS[o.t].guarda[0], rows: PECAS[o.t].guarda[1] }); if (o.it) extra.cont.load(o.it); }
      this.adicionar(o.t, o.x, o.y, o.z, num(o.r) ? o.r : 0, typeof o.s === 'string' ? o.s : null, extra); }
    this._h = undefined; this._energiaAntes = undefined; this._refazer(); this._avisaEnergia();
  }
}
function raio(o, f, b, maxT) {
  const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z;
  const lo = [dx * b.co - dz * b.si, dy, dx * b.si + dz * b.co], ld = [f.x * b.co - f.z * b.si, f.y, f.x * b.si + f.z * b.co], h = [b.hx, b.hy, b.hz];
  let t0 = 0, t1 = maxT;
  for (let i = 0; i < 3; i++) { if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > h[i]) return -1; continue; }
    let a = (-h[i] - lo[i]) / ld[i], c = (h[i] - lo[i]) / ld[i]; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0;
}
let _mt = null;
function manchaTex() {
  if (_mt) return _mt; if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  return (_mt = new THREE.CanvasTexture(c));
}
