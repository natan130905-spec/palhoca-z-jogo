// Etapa 3 — construção de baú. Prévia verde/vermelha à frente do jogador; a validação recusa:
// limite de 30 baús, longe/perto demais, atrás de parede, encostar em qualquer colisor (parede, móvel, mesa,
// caixa, carro, árvore, outro baú, porta, zumbi, jogador), área de passagem de porta, item solto embaixo,
// e — dentro de casa — trancar passagem ou criar canto inacessível (mesma verificação de circulação das mesas).
import * as THREE from 'three';
import { chestGeo, CHEST_HALF } from './chests.js';
import { obb, overlap, obstaclesFor, circulationGrid, TABLE } from './furniture.js';
import { CHEST_RECIPE, MAX_BUILT_CHESTS, ITEMS } from './items.js';
import { icon } from './icons.js';

const $ = (id) => document.getElementById(id);
const _f = new THREE.Vector3();
const REASON = { limite: `limite de ${MAX_BUILT_CHESTS} baús`, longe: 'longe demais', perto: 'perto demais', atras: 'atrás de parede', objeto: 'encostando em algo', jogador: 'em cima de você', porta: 'na passagem da porta', item: 'item no chão', circulacao: 'trancaria a passagem', receita: 'faltam materiais' };
function pip(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }

export class BuildMode {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile; this.active = false; this.rot = 0; this.pose = null; this.valid = null; this.t = 0; this._obs = new Map();
    this.ghost = new THREE.Mesh(chestGeo(), new THREE.MeshBasicMaterial({ color: 0x3fd16a, transparent: true, opacity: 0.5, depthWrite: false }));
    this.ghost.visible = false; this.ghost.renderOrder = 2; game.scene.add(this.ghost);
    // toque: só cancela quando o navegador permite (o Chrome às vezes entrega o toque como não cancelável)
    const tap = (id, fn) => { const el = $(id); if (!el) return; el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    tap('bBuildOk', () => this.confirm()); tap('bBuildRot', () => this.rotate()); tap('bBuildX', () => this.cancel());
    addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.code === 'KeyR') { e.preventDefault(); this.rotate(); }
      else if (e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this._esc = performance.now(); this.cancel(); }
    }, true);
  }
  // receita: martelo (não é gasto) + 8 tábuas; devolve null se dá, ou o motivo
  missing() {
    const inv = this.g.invUI.inv, out = [];
    if (inv.count(CHEST_RECIPE.tool) < 1) out.push('martelo');
    for (const [id, q] of CHEST_RECIPE.consume) { const h = inv.count(id); if (h < q) out.push(`${q - h} ${ITEMS[id].name.toLowerCase()}${q - h > 1 ? 's' : ''}`); }
    if (this.g.invUI.chests.built >= MAX_BUILT_CHESTS) out.push(`limite de ${MAX_BUILT_CHESTS} baús`);
    return out.length ? out : null;
  }
  start() {
    if (this.missing()) return false;
    this.active = true; this.rot = 0; this.pose = null; this.valid = null; this.t = 0; this._obs.clear();
    document.body.classList.add('building'); this.ghost.visible = true; $('buildHint').hidden = false;
    this.g.toast(this.mobile ? 'Escolha o lugar e toque ✓' : 'Escolha o lugar · E ou clique confirma · R gira · Esc cancela', 2.5);
    return true;
  }
  cancel() { if (!this.active) return; this._end(); this.g.toast('Construção cancelada', 1.2); }
  _end() { this.active = false; document.body.classList.remove('building'); this.ghost.visible = false; $('buildHint').hidden = true; }
  // Esc no PC também solta o mouse: essa soltura não deve pausar o jogo
  recentEsc() { return performance.now() - (this._esc || 0) < 600; }
  rotate() { if (this.active) { this.rot = (this.rot + Math.PI / 2) % (Math.PI * 2); this.t = 0; } }

  floorAt(x, z) { const b = this.buildingAt(x, z); return b ? TABLE.floorY : 0; }
  buildingAt(x, z) {
    const W = this.g.world, c0 = W.cellNear(x, z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const cx = c0.cx + dx, cz = c0.cz + dz; if (cx < 0 || cz < 0 || cx >= W.NX || cz >= W.NZ) continue;
      for (const b of W.cells[cz * W.NX + cx].blds) { const [x0, x1, z0, z1] = b.bb; if (x < x0 || x > x1 || z < z0 || z > z1) continue; if (b.floorTiles && b.floorTiles.length && pip(x, z, b.poly)) return b; } }
    return null;
  }
  // posição da prévia: à frente, onde a mira toca o chão (1,3–2,6 m)
  aim() {
    const G = this.g, cam = G.camera, P = G.player; _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const hl = Math.hypot(_f.x, _f.z) || 1, hx = _f.x / hl, hz = _f.z / hl;
    let d = 2.0; if (_f.y < -0.05) d = (cam.position.y - 0.05) / -_f.y * hl;
    d = Math.max(1.3, Math.min(2.6, d));
    const x = P.pos.x + hx * d, z = P.pos.z + hz * d;
    return { x, z, y: this.floorAt(x, z), ry: P.yaw + this.rot };
  }
  // validação completa de uma posição (usada pela prévia, pela confirmação e pelos testes)
  validate(x, z, y, ry) {
    const G = this.g, U = G.invUI, P = G.player, W = G.world, R = P.R, rw = P.rw, [hx, hy, hz] = CHEST_HALF;
    if (U.chests.built >= MAX_BUILT_CHESTS) return 'limite';
    const dist = Math.hypot(x - P.pos.x, z - P.pos.z); if (dist > 3.0) return 'longe'; if (dist < 0.9) return 'perto';
    // encosta em qualquer colisor (com folga de 4 cm)
    let reason = null;
    rw.intersectionsWithShape({ x, y: y + hy + 0.02, z }, { x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, new R.Cuboid(hx + 0.04, hy - 0.01, hz + 0.04), (col) => { reason = col.handle === P.col.handle ? 'jogador' : 'objeto'; return false; });
    if (reason) return reason;
    // atrás de parede: raio da câmera até o centro da prévia
    const o = G.camera.position, tx = x - o.x, ty = y + 0.4 - o.y, tz = z - o.z, tl = Math.hypot(tx, ty, tz);
    const hit = rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: tx / tl, y: ty / tl, z: tz / tl }), tl, true, undefined, undefined, P.col, undefined);
    if (hit && (hit.timeOfImpact ?? hit.toi) < tl - 0.35) return 'atras';
    const me = obb(x, z, hx, hz, ry);
    // itens soltos embaixo
    for (const it of U.world.items) if (overlap(obb(x, z, hx + 0.08, hz + 0.08, ry), obb(it.x, it.z, 0.12, 0.12, 0))) return 'item';
    // passagem de porta (inclui prédios vizinhos) e circulação dentro de casa
    const c0 = W.cellNear(x, z);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const cx = c0.cx + dx, cz = c0.cz + dz; if (cx < 0 || cz < 0 || cx >= W.NX || cz >= W.NZ) continue;
      for (const b of W.cells[cz * W.NX + cx].blds) { const [x0, x1, z0, z1] = b.bb; if (x < x0 - 3 || x > x1 + 3 || z < z0 - 3 || z > z1 + 3) continue;
        let ob = this._obs.get(b.id); if (!ob) { ob = obstaclesFor(W, b); this._obs.set(b.id, ob); }
        for (const dz2 of ob.doors) if (overlap(me, dz2)) return 'porta'; } }
    if (!this.circulationOk(x, z, ry)) return 'circulacao';
    return null;
  }
  // dentro de casa: o baú não pode separar áreas que eram alcançáveis pelas portas (mesmas regras das mesas)
  circulationOk(x, z, ry) {
    const W = this.g.world, U = this.g.invUI, [hx, , hz] = CHEST_HALF, b = this.buildingAt(x, z);
    if (!b) return true;
    W._cellTables(b.cell);
    const grid = circulationGrid(b); if (!grid) return true;
    for (const t of b.tables) grid.commit(obb(t.x, t.z, t.w / 2, t.d / 2, t.ry));
    for (const c of U.chests.list) if (Math.abs(c.x - x) < 25 && Math.abs(c.z - z) < 25) grid.commit(obb(c.x, c.z, hx, hz, c.ry));
    return grid.tryAdd(obb(x, z, hx, hz, ry));
  }
  update(dt) {
    if (!this.active) return;
    const G = this.g, inp = G.input;
    if (G.player.dead || G.invUI.open) { this._end(); return; }
    // entradas: E/USAR ou clique confirmam; o ataque não acontece durante a construção
    if (inp.use) { inp.use = false; this.confirm(); if (!this.active) return; }
    if (inp.attack) { inp.attack = false; if (!this.mobile) this.confirm(); if (!this.active) return; }
    inp.bomb = false;
    const p = this.aim(), moved = !this.pose || Math.hypot(p.x - this.pose.x, p.z - this.pose.z) > 0.04 || Math.abs(p.ry - this.pose.ry) > 0.02;
    this.pose = p;
    this.t -= dt;
    if (moved && this.t <= 0) { this.valid = this.validate(p.x, p.z, p.y, p.ry); this.t = 0.12; }
    this.ghost.position.set(p.x, p.y, p.z); this.ghost.rotation.set(0, p.ry, 0);
    const ok = this.valid === null;
    this.ghost.material.color.setHex(ok ? 0x3fd16a : 0xe0463a);
    const h = $('buildHint');
    const k = ok ? 'ok' : this.valid;
    if (h.dataset.k !== k) { h.dataset.k = k; h.classList.toggle('bad', !ok);
      h.innerHTML = `<b>Baú</b><div class="a">${icon(ok ? 'check' : 'x')}${ok ? 'Pode construir' : 'Não dá: ' + REASON[this.valid]}</div>`; }
    $('bBuildOk').classList.toggle('off', !ok);
  }
  // confirma: valida de novo e cria numa única transação (tábuas só são gastas se o baú for criado)
  confirm() {
    if (!this.active) return false;
    const U = this.g.invUI, p = this.pose || this.aim();
    const miss = this.missing(); if (miss) { this.g.toast('Faltam: ' + miss.join(', '), 1.8); this._end(); return false; }
    const why = this.validate(p.x, p.z, p.y, p.ry);
    if (why) { this.valid = why; this.g.toast('Não dá para construir aqui: ' + REASON[why], 1.6); return false; }
    const c = U.buildChest(p.x, p.z, p.y, p.ry);
    if (!c) { this.g.toast('Não foi possível construir o baú', 1.6); return false; }
    this._end(); this._obs.clear(); this.g.toast('Baú construído', 1.4); this.g.audio.wood?.(this.g.camera.position);
    return c;
  }
}
