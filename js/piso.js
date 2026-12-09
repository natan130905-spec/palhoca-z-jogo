// escala-v1 (assunto 3): altura do piso DESENHADO que não tem colisão — piso do térreo das casas (placas em world.js, topo a 0,10 m)
// e piso da praça (praca.js chaoY: 0,16 m; deque do quiosque 0,30 m). O chão físico (Rapier) continua em 0 nesses lugares; sem isto o
// jogador ficava com os pés 10–16 cm abaixo do piso visível (olho 1,42–1,48 m acima do piso em vez de 1,58 m).
// Só consulta (nenhum colisor novo): o jogador pisa nele em player.step e itens soltos no chão assentam nele. Física/setores, destruição
// e zumbis não mudam.
import * as THREE from 'three';

export const PISO_CASA = 0.106; // topo das placas do térreo (world.js: centro 0,07, altura 0,06 → 0,10) + piso em peças dos interiores (detalhe.js PISO_TOPO 6 mm)
const G = 4; // grade de busca (m)
const _ax = new THREE.Vector3();

export class PisoVisual {
  constructor(world, praca) {
    this.praca = praca || null;
    this.grade = new Map(); this.n = 0;
    for (const b of world.buildings) for (const t of b.floorTiles || []) this._add(t);
  }
  _add(t) {
    _ax.set(1, 0, 0).applyQuaternion(t.q); // eixo x local da placa no mundo (só giro em y)
    const c = _ax.x, s = _ax.z, hx = t.sx / 2 + 0.01, hz = t.sz / 2 + 0.01; // +1 cm: a placa desenhada tem +2 cm de sobra
    const r = { x: t.x, z: t.z, c, s, hx, hz };
    const ex = Math.abs(c) * hx + Math.abs(s) * hz, ez = Math.abs(s) * hx + Math.abs(c) * hz;
    for (let gx = Math.floor((t.x - ex) / G); gx <= Math.floor((t.x + ex) / G); gx++) for (let gz = Math.floor((t.z - ez) / G); gz <= Math.floor((t.z + ez) / G); gz++) {
      const k = gx * 100003 + gz; let l = this.grade.get(k); if (!l) this.grade.set(k, l = []); l.push(r);
    }
    this.n++;
  }
  // piso de casa sob (x, z)?
  casa(x, z) {
    const l = this.grade.get(Math.floor(x / G) * 100003 + Math.floor(z / G)); if (!l) return false;
    for (const r of l) { const dx = x - r.x, dz = z - r.z, lx = dx * r.c + dz * r.s, lz = -dx * r.s + dz * r.c; if (Math.abs(lx) <= r.hx && Math.abs(lz) <= r.hz) return true; }
    return false;
  }
  // altura do piso desenhado sem colisão em (x, z); 0 onde o chão desenhado é o físico
  y(x, z) {
    const pr = this.praca ? this.praca.chaoY(x, z) : 0;
    return Math.max(pr, this.casa(x, z) ? PISO_CASA : 0);
  }
}
