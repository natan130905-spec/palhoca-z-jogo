// Baús: registro com id único, tipo e dono (prontos para multiplayer).
// kind 'teste' = baú fixo do modo #teste; kind 'construido' = feito pelo jogador (martelo + 8 tábuas).
// Todos os baús são desenhados numa única malha instanciada (1 chamada de desenho); cada um tem colisor próprio.
// O conteúdo é um ItemContainer (mesmo contêiner do inventário); transferências usam transfer() de inventory.js.
import * as THREE from 'three';
import { ItemContainer } from './inventory.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const CHEST_HALF = [0.52, 0.33, 0.32]; // meias-medidas do colisor (x, y, z)
const CAP = 64;
// geometria única do baú (corpo, tampa, 2 cintas, fecho) com cores por vértice
let _geo = null;
export function chestGeo() {
  if (_geo) return _geo;
  const parts = [[1.0, 0.5, 0.6, 0, 0.25, 0, 0x6e4a2a], [1.04, 0.14, 0.64, 0, 0.57, 0, 0x6e4a2a], [0.06, 0.66, 0.66, -0.35, 0.32, 0, 0x2b2b2b], [0.06, 0.66, 0.66, 0.35, 0.32, 0, 0x2b2b2b], [0.1, 0.12, 0.04, 0, 0.48, 0.32, 0xc9a227]];
  const col = new THREE.Color();
  _geo = mergeGeometries(parts.map(([w, h, d, x, y, z, c]) => { const b = new THREE.BoxGeometry(w, h, d).translate(x, y, z); col.set(c); const n = b.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) col.toArray(a, i * 3); b.setAttribute('color', new THREE.BufferAttribute(a, 3)); return b; }));
  return _geo;
}
const _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);

export class ChestRegistry {
  constructor(scene, rw, R) {
    this.scene = scene; this.rw = rw; this.R = R; this.list = []; this.byId = new Map(); this.listeners = [];
    this.mesh = new THREE.InstancedMesh(chestGeo(), new THREE.MeshLambertMaterial({ vertexColors: true }), CAP);
    this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  get(id) { return this.byId.get(id); }
  get built() { return this.list.filter(c => c.kind === 'construido').length; }
  onCreate(fn) { this.listeners.push(fn); }
  _draw() { this.list.forEach((c, i) => { c.inst = i; this.mesh.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), _q.setFromAxisAngle(_up, c.ry), _s)); }); this.mesh.count = this.list.length; this.mesh.instanceMatrix.needsUpdate = true; }
  // kind: 'teste' | 'construido'. owner: null (solo) ou id do jogador (multiplayer). y = altura do chão/piso.
  create({ id, kind = 'teste', owner = null, x, z, y = 0, ry = 0, size = 30 }) {
    if (this.byId.has(id)) return this.byId.get(id);
    if (this.list.length >= CAP) return null;
    const rb = this.rw.createRigidBody(this.R.RigidBodyDesc.fixed().setTranslation(x, y + CHEST_HALF[1] - 0.01, z).setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }));
    const col = this.rw.createCollider(this.R.ColliderDesc.cuboid(...CHEST_HALF), rb);
    const c = { id, kind, owner, x, y, z, ry, container: new ItemContainer(id, { cols: 10, rows: 6 }), body: rb, col, inst: -1 };
    this.list.push(c); this.byId.set(id, c); this._draw();
    for (const fn of this.listeners) fn(c);
    return c;
  }
  remove(c) {
    if (!this.byId.has(c.id)) return;
    this.rw.removeRigidBody(c.body); this.list.splice(this.list.indexOf(c), 1); this.byId.delete(c.id); this._draw();
  }
  // baú mirado (até ~2,4 m da borda = 2,9 m do centro, dentro de ~30° do centro da tela)
  pick(camPos, dir, maxDist = 2.9) {
    let best = null, ba = 0.55;
    for (const c of this.list) {
      _d.set(c.x - camPos.x, c.y + 0.4 - camPos.y, c.z - camPos.z);
      const dist = Math.hypot(c.x - camPos.x, c.z - camPos.z); if (dist > maxDist) continue;
      const ang = _d.normalize().angleTo(dir); if (ang < ba) { ba = ang; best = c; }
    }
    this.aimAng = ba;
    return best;
  }
  toJSON() { return this.list.map(c => ({ id: c.id, kind: c.kind, owner: c.owner, x: +c.x.toFixed(3), y: +c.y.toFixed(3), z: +c.z.toFixed(3), ry: +c.ry.toFixed(4), items: c.container.toJSON() })); }
  // Carrega o save. Baús construídos são recriados. O baú de teste só existe no #teste;
  // no jogo normal, se um save antigo tiver itens nele, eles viram um baú construído no mesmo lugar.
  load(arr, { testMode = false, max = 30 } = {}) {
    for (const c of this.list.slice()) if (c.kind === 'construido') this.remove(c);
    for (const c of this.list) c.container.clear();
    const report = { recriados: 0, migrados: 0, descartados: 0, ignorados: 0 };
    if (!Array.isArray(arr)) return report;
    const num = (v) => typeof v === 'number' && Number.isFinite(v);
    for (const s of arr) {
      if (!s || typeof s.id !== 'string') { report.ignorados++; continue; }
      const existing = this.byId.get(s.id);
      if (existing && existing.kind !== 'construido') { existing.container.load(s.items); continue; } // baú de teste (#teste)
      const isTestChest = s.kind === 'teste' || s.id === 'bau-teste-1';
      if (isTestChest && !testMode) { // migração do baú fixo antigo
        const hasItems = s.items && Array.isArray(s.items.slots) && s.items.slots.some(Boolean);
        if (!hasItems || !num(s.x) || !num(s.z)) { report.descartados++; continue; }
        const c = this.create({ id: 'bau-migrado-1', kind: 'construido', owner: 'local', x: s.x, z: s.z, y: num(s.y) ? s.y : 0, ry: num(s.ry) ? s.ry : 0 });
        if (c) { c.container.load(s.items); report.migrados++; } continue;
      }
      if (s.kind !== 'construido' || !num(s.x) || !num(s.z) || this.built >= max) { report.ignorados++; continue; }
      const c = this.create({ id: s.id, kind: 'construido', owner: typeof s.owner === 'string' ? s.owner : 'local', x: s.x, z: s.z, y: num(s.y) ? s.y : 0, ry: num(s.ry) ? s.ry : 0 });
      if (c) { c.container.load(s.items); report.recriados++; } else report.ignorados++;
    }
    return report;
  }
}
