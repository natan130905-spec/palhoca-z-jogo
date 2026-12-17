// Itens no mundo (chão e mesa): caixas simples coloridas numa única malha instanciada.
// Cidade parte 2 (pedido B): a garrafa d'água é um modelo de garrafa de verdade (Meshy, sem marca; ≤ 300 triângulos, Leve ≤ 120,
// textura 256 px em game/tex/itens/garrafa.webp) numa 2ª malha instanciada; sem o arquivo (rede) volta à caixa azul de antes.
// Pedido H: a lata de feijão (única outra comida do jogo) também tem modelo próprio (Meshy, sem marca; 240 tri, Leve 100; lata.webp).
import * as THREE from 'three';
import { ITEMS, newUid } from './items.js';
import { ITEM_ALIAS, normArma } from './armas_estado.js';
import { lerGLB, base64ParaBuffer } from './cidade_p1.js';
import { desvanecer } from './desvanecer.js';
// streaming-v1: modelos dos itens baixados antes do mundo existir (main.js, "Montando a cidade…"): o item já nasce com o modelo, sem
// trocar a caixa colorida pelo modelo à vista do jogador.
const _itens = {};
const baixarItem = (nome, nivel) => _itens[nome + nivel] || (_itens[nome + nivel] = Promise.all([
  fetch(`models/itens/${nome}${nivel === 0 ? '_leve' : ''}.glb.txt`).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); }),
  new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `tex/itens/${nome}.webp`; }),
]).catch((e) => { delete _itens[nome + nivel]; throw e; }));
export const baixarItens = (nivel) => Promise.all(Object.values(MODELO_ITEM).map(n => baixarItem(n, nivel).catch(() => null)));
const MODELO_ITEM = { agua: 'garrafa', lata_feijao: 'lata', maca: 'maca', banana: 'banana' }; // item → modelo próprio (game/models/itens/<nome>[_leve].glb.txt)

const CAP = 256;
// streaming-v1: item de mesa (fix) entra em PONTILHADO junto com a mesa (18–23,5 m, world.js), em vez de surgir a 28–30 m; item solto
// no chão (fix = false) continua visível de longe como antes. Raio por instância no atributo aPzR.
const R_FIX = 23.5, FAIXA_FIX = 5.5, U_ITEM = { value: new THREE.Vector4() };
const comRaio = (m, cap) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap).fill(1e4), 1); m.geometry.setAttribute('aPzR', a);
  desvanecer(m.material, U_ITEM, { chave: 'item', atributo: 'aPzR', faixa: FAIXA_FIX }); m.userData.pzFade = { u: U_ITEM, cam: true, attr: 'aPzR', faixa: FAIXA_FIX }; return m; };
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color(), _up = new THREE.Vector3(0, 1, 0), _d = new THREE.Vector3();

export class WorldItems {
  constructor(scene, rw, R, nivel = 0) {
    this.scene = scene; this.rw = rw; this.R = R;
    this.items = []; this.rev = 0; this.listeners = [];
    this.mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), CAP);
    this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, _c.set(0xffffff)); comRaio(this.mesh, CAP);
    scene.add(this.mesh);
    this.tables = []; this.modelos = {};
    for (const [id, nome] of Object.entries(MODELO_ITEM)) this._carregaModelo(id, nome, nivel);
  }
  async _carregaModelo(id, nome, nivel) {
    try {
      const [txt, img] = await baixarItem(nome, nivel); // streaming-v1: normalmente já baixado na montagem da cidade
      const d = lerGLB(base64ParaBuffer(txt)), g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.U, 2)); g.setIndex(new THREE.BufferAttribute(d.I, 1));
      g.computeBoundingBox(); const h = g.boundingBox.max.y - g.boundingBox.min.y;
      const tex = new THREE.Texture(img); tex.needsUpdate = true; tex.colorSpace = THREE.SRGBColorSpace; tex.flipY = false; // UV do glTF (v = 0 em cima)
      const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ map: tex }), 64); m.count = 0; m.frustumCulled = false; m.name = 'item:' + nome; comRaio(m, 64);
      this.scene.add(m); this.modelos[id] = { mesh: m, h, n: 0 }; this._dirty = true;
    } catch (e) { console.warn('item sem modelo (caixa):', id, e.message || e); }
  }
  onChange(fn) { this.listeners.push(fn); }
  _changed(silent) { this.rev++; if (!silent) for (const fn of this.listeners) fn(this); this._dirty = true; } // silent: loot das mesas (não vai para o save)

  // mesa simples (tampo + 4 pés) com colisor próprio, fora do sistema de setores
  addTable(x, z, ry = 0) {
    const g = new THREE.Group(), mat = new THREE.MeshLambertMaterial({ color: 0x7a5233 });
    const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.06, 0.8), mat); top.position.y = 0.78; g.add(top);
    for (const [lx, lz] of [[-0.62, -0.32], [0.62, -0.32], [-0.62, 0.32], [0.62, 0.32]]) { const l = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.75, 0.06), mat); l.position.set(lx, 0.375, lz); g.add(l); }
    g.position.set(x, 0, z); g.rotation.y = ry; this.scene.add(g);
    const body = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(x, 0.4, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }));
    this.rw.createCollider(this.R.ColliderDesc.cuboid(0.7, 0.41, 0.4), body);
    const t = { x, z, ry, top: 0.81, group: g, body };
    this.tables.push(t);
    return t;
  }

  // cria um item no mundo; y = altura da superfície onde ele está (chão = 0)
  spawn(id, qty, x, y, z, uid, a) {
    const d = ITEMS[id]; if (!d || !(qty > 0) || this.items.length >= CAP) return null;
    const it = { key: newUid(), id, qty: Math.min(Math.floor(qty), d.stack), x, y, z, ry: Math.random() * 6.28 };
    if (d.stack === 1) it.uid = uid || newUid();
    if (d.arma) it.a = normArma(id, a).a; // armas-v2: arma no chão guarda acessórios e balas carregadas
    this.items.push(it); this._changed();
    return it;
  }
  // item de loot de mesa: parado sobre o tampo (sem flutuar nem girar), alinhado à mesa; src = "mesa:vaga"
  spawnFixed(id, qty, x, y, z, ry, uid, src, a) {
    const d = ITEMS[id]; if (!d || !(qty > 0) || this.items.length >= CAP) return null;
    const it = { key: newUid(), id, qty: Math.min(Math.floor(qty), d.stack), x, y, z, ry, fix: true, src };
    if (d.stack === 1) it.uid = uid || newUid();
    if (d.arma) it.a = normArma(id, a).a;
    this.items.push(it); this._changed(true);
    return it;
  }
  remove(it, silent) {
    const i = this.items.indexOf(it); if (i < 0) return false; // já foi removido: impede coleta dupla
    this.items.splice(i, 1); it.gone = true; this._changed(silent);
    return true;
  }
  // item na mira: o mais centralizado dentro de ~20° (até maxDist); se nenhum, o mais perto aos pés (até 1,4 m)
  pick(camPos, dir, maxDist = 2.6) {
    let best = null, ba = 0.36, near = null, nd = 1.4;
    for (const it of this.items) {
      _d.set(it.x - camPos.x, it.y + 0.08 - camPos.y, it.z - camPos.z);
      const dist = _d.length(); if (dist > maxDist) continue;
      const ang = _d.normalize().angleTo(dir);
      if (ang < ba) { ba = ang; best = it; }
      const flat = Math.hypot(it.x - camPos.x, it.z - camPos.z);
      if (flat < nd) { nd = flat; near = it; }
    }
    this.aimed = !!best; this.aimAng = ba; // false = só o item aos pés (sem mira)
    return best || near;
  }
  update(t) {
    const n = this.items.length; let nc = 0;
    for (const k in this.modelos) this.modelos[k].n = 0;
    for (let i = 0; i < n; i++) {
      const it = this.items[i], d = ITEMS[it.id], sz = d.size, md = this.modelos[it.id];
      const bob = it.fix ? 0 : 0.02 + Math.sin(t * 2 + i) * 0.015;
      _q.setFromAxisAngle(_up, it.fix ? it.ry : it.ry + t * 0.6);
      const rf = it.fix ? R_FIX : 1e4;
      if (md && md.n < md.mesh.instanceMatrix.count) { _p.set(it.x, it.y + md.h / 2 + bob, it.z); md.mesh.geometry.attributes.aPzR.array[md.n] = rf; md.mesh.setMatrixAt(md.n++, _m.compose(_p, _q, _s.set(1, 1, 1))); continue; } // modelo em medida real (centro na origem)
      _p.set(it.x, it.y + sz[1] / 2 + bob, it.z);
      this.mesh.setMatrixAt(nc, _m.compose(_p, _q, _s.set(sz[0], sz[1], sz[2]))); this.mesh.geometry.attributes.aPzR.array[nc] = rf;
      if (this._dirty) this.mesh.setColorAt(nc, _c.set(d.color));
      nc++;
    }
    this.mesh.count = nc; this.mesh.geometry.attributes.aPzR.needsUpdate = true;
    for (const k in this.modelos) { const md = this.modelos[k]; md.mesh.count = md.n; md.mesh.visible = md.n > 0; if (md.n) { md.mesh.instanceMatrix.needsUpdate = true; md.mesh.geometry.attributes.aPzR.needsUpdate = true; } }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this._dirty && this.mesh.instanceColor) { this.mesh.instanceColor.needsUpdate = true; this._dirty = false; }
  }
  toJSON() { return this.items.filter(it => !it.src).map(({ id, qty, x, y, z, uid, fix, ry, a }) => ({ id, qty, x: +x.toFixed(3), y: +y.toFixed(3), z: +z.toFixed(3), ...(uid ? { uid } : {}), ...(fix ? { f: 1, ry: +ry.toFixed(3) } : {}), ...(a ? { a } : {}) })); }
  load(arr) {
    for (const it of this.items) it.gone = true; // quem guardava referência (loot das mesas) sabe que sumiu
    this.items = [];
    if (Array.isArray(arr)) for (const s0 of arr) { const s = s0 && ITEM_ALIAS[s0.id] ? { ...s0, id: ITEM_ALIAS[s0.id] } : s0; if (s && ITEMS[s.id] && isFinite(s.x) && isFinite(s.z)) {
      if (s.f && isFinite(s.ry)) { const it = this.spawnFixed(s.id, s.qty, +s.x, +s.y || 0, +s.z, +s.ry, s.uid, undefined, s.a); } // resto de loot sobre a mesa
      else this.spawn(s.id, s.qty, +s.x, +s.y || 0, +s.z, s.uid, s.a); } }
    this._changed();
  }
}
