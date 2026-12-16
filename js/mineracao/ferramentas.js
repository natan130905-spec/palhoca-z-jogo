// mineracao-v1: pá e picareta. Usam o lugar da marreta (arma 1, duas mãos no cabo — maos.js PEGADAS[1]): o item escolhido no
// inventário (P.item1) troca o modelo dentro de player.vm[1], os quadros-chave do golpe (golpe.js GOLPES[1]) e os números da arma
// (player.js WEAPONS[1]). O golpe que pega o chão cava (terreno.js). Também: subir do buraco (pulo perto de uma parede de terra).
// Tudo por "embrulho" de métodos, sem mexer no player.js/invui.js além do mínimo (merge com o parkour-v1).
import * as THREE from 'three';
import { WEAPONS } from '../player.js';
import { GOLPES, MARRETA_PARADO } from '../golpe.js';
import { ITEMS } from '../items.js';

const MP = MARRETA_PARADO;
// pá parada: busca com test/mineracao/articulacoes_min.mjs (FERR_AJ) — pulso ≤ 70% dos limites nas duas mãos, cotovelo ~80°
const PA0 = { p: [0.04, -0.4, -0.42], a: [0.3, 0.7, -0.65], h: [0.35, -0.5, 0.8], mD: 0.24 };
const PI0 = PA0; // x maior (mais à direita) deixa a mão esquerda sem alcançar o cabo (braço esticado, mão solta do cabo)
// golpes (s): cavar com a pá = enfiar para a frente e para baixo, alavancar, voltar; picareta = arco por cima como a marreta, mais baixo
export const GOLPE_FERR = {
  pa: {
    parado: { p: PA0.p, a: PA0.a, h: PA0.h, mD: PA0.mD },
    k: [
      { t: 0.0, p: PA0.p, a: PA0.a, h: PA0.h, mD: PA0.mD },
      { t: 0.16, p: [0.04, -0.16, -0.3], r: [-0.55, 0.12, -0.3], ease: 's', mD: 0.26 },   // recua: lâmina à frente, alta
      { t: 0.3, p: [0.04, -0.27, -0.46], r: [-1.4, 0.0, -0.15], ease: 'in', mD: 0.24 },    // enfia: lâmina para a frente e para baixo (mira)
      { t: 0.44, p: [0.04, -0.25, -0.42], r: [-1.5, 0.0, -0.15], ease: 'out', mD: 0.24 },  // entra na terra
      { t: 0.62, p: [0.05, -0.18, -0.36], r: [-1.0, 0.08, -0.32], ease: 's', mD: 0.25 },  // alavanca: puxa o cabo para trás e para cima
      { t: 0.85, p: PA0.p, a: PA0.a, h: PA0.h, ease: 's', mD: PA0.mD }],
  },
  picareta: {
    parado: { p: PI0.p, a: PI0.a, h: PI0.h, mD: PI0.mD },
    k: [
      { t: 0.0, p: PI0.p, a: PI0.a, h: PI0.h, mD: PI0.mD },
      { t: 0.2, p: [0.07, -0.12, -0.38], r: [1.0, 0.1, -0.35], ease: 's', mD: 0.34 },    // ergue por cima do ombro direito
      { t: 0.3, p: [0.06, -0.25, -0.4], r: [-1.3, 0.0, -0.18], ease: 'in', mD: 0.12 },   // desce: ponta na mira
      { t: 0.4, p: [0.06, -0.28, -0.39], r: [-1.42, 0.0, -0.16], ease: 'out', mD: 0.12 }, // crava
      { t: 0.66, p: [0.05, -0.25, -0.39], r: [-0.6, 0.1, -0.6], ease: 's', mD: 0.26 },
      { t: 0.95, p: PI0.p, a: PI0.a, h: PI0.h, ease: 's', mD: PI0.mD }],
  },
};
export const ARMA_FERR = {
  pa: { name: 'Pá', melee: true, range: 2.6, dmg: 34, chunk: 12, force: 5, cd: 0.85, stam: 9, hitAt: 0.3, rad: 0.6 },
  picareta: { name: 'Picareta', melee: true, range: 2.6, dmg: 58, chunk: 45, force: 7, cd: 0.95, stam: 12, hitAt: 0.3, rad: 0.6 },
};

export function modeloFerramenta(tipo) { // origem = fim do cabo, cabo em +Y (mesmo espaço do modelo da marreta)
  const wood = new THREE.MeshLambertMaterial({ color: 0x8a6440 }), steel = new THREE.MeshLambertMaterial({ color: 0x6d7175 }), dark = new THREE.MeshLambertMaterial({ color: 0x3c3f42 });
  const g = new THREE.Group(); g.name = 'mina:' + tipo; g.userData.mina = tipo;
  if (tipo === 'pa') {
    const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.017, 0.92, 8), wood); cabo.position.y = 0.36; g.add(cabo);
    const pega = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.022, 0.026), dark); pega.position.y = -0.1; g.add(pega); // punho em T
    const luva = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.03, 0.12, 8), steel); luva.position.y = 0.86; g.add(luva);
    const sh = new THREE.Shape(); sh.moveTo(-0.11, 0); sh.lineTo(0.11, 0); sh.lineTo(0.105, 0.2); sh.quadraticCurveTo(0.08, 0.3, 0, 0.33); sh.quadraticCurveTo(-0.08, 0.3, -0.105, 0.2); sh.closePath();
    const lam = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }), steel); lam.position.set(0, 0.9, -0.004); g.add(lam);
    const dobra = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.018, 0.03), steel); dobra.position.set(0, 0.905, 0.012); g.add(dobra); // apoio do pé
  } else {
    const cabo = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.86, 8), wood); cabo.position.y = 0.33; g.add(cabo);
    const olho = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.07, 0.06), steel); olho.position.y = 0.73; g.add(olho);
    const ponta = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.27, 4), steel); ponta.rotation.x = -Math.PI / 2 - 0.18; ponta.position.set(0, 0.71, -0.16); g.add(ponta);
    const pa = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.012, 0.24), steel); pa.rotation.x = 0.16; pa.position.set(0, 0.71, 0.14); g.add(pa);
  }
  return g;
}

// pulso com pá/picareta: o rig (maos.js _limitaPulso) segura o pulso em LIM_SOLTA (desvio ulnar 32°) e, no lugar 1, só pela metade
// (MARRETA_LIVRE). O pedido da mineração é ulnar ≤ 30° (radial 20, flexão 75, extensão 70): com a ferramenta na mão, a mesma correção
// (a mão gira no pulso em volta do cabo) roda inteira e com limites um pouco abaixo desses (mesma conta do _limitaPulso). Embrulho por instância, sem editar o maos.js.
const LIM_FERR = { pron: 76, pFlex: 66, pExt: 60, pRad: 16, pUln: 25 };
export function pulsoFerramenta(M, comFerr) {
  if (!M || M._pulsoFerr || typeof M._limitaPulso !== 'function') return; M._pulsoFerr = true;
  const orig = M._limitaPulso, DG = Math.PI / 180, Z = { q: new THREE.Quaternion(), q2: new THREE.Quaternion(), v: new THREE.Vector3(), i: new THREE.Quaternion() };
  M._limitaPulso = function (L, q, I, w, tp0 = 0) {
    const R = this._an; if (!comFerr() || !I || !R || !R.dF || !R.pf || !R.rd || !R.dH) return orig.call(this, L, q, I, w, tp0);
    const A = LIM_FERR, tp = L === 'E' ? 2 : tp0, ex = Math.abs(I.pr) > A.pron + tp ? (Math.abs(I.pr) - A.pron) * Math.sign(I.pr) : 0;
    if (ex) { Z.q.setFromAxisAngle(Z.v.copy(R.dF).multiplyScalar(L === 'D' ? -1 : 1), -ex * DG); q.premultiply(Z.q); return true; } // giro do antebraço
    const hf = Math.min(A.pFlex, Math.max(-A.pExt, I.hf)), hd = Math.min(A.pRad, Math.max(-A.pUln, I.hd));
    if (hf === I.hf && hd === I.hd) return false;
    const alvo = Z.v.copy(R.dF).addScaledVector(R.pf, Math.tan(hf * DG)).addScaledVector(R.rd, Math.tan(hd * DG)).normalize();
    Z.q.setFromUnitVectors(R.dH, alvo); q.premultiply(Z.q); return true;
  };
}

export class Ferramentas {
  constructor(game) {
    this.g = game; this.P = game.player; this.chave = 'ferr';
    this.item = 'marreta'; this.orig = { arma: { ...WEAPONS[1] }, golpe: GOLPES[1] };
    this.mods = {}; const vm = this.P.vm && this.P.vm[1];
    if (vm) for (const t of ['pa', 'picareta']) { const m = modeloFerramenta(t); m.visible = false; vm.add(m); this.mods[t] = m; }
    this.stats = { cavadas: 0, subidas: 0, escaladas: 0 }; this._escT = -9; this._t = 0; this._agarra = 0;
    this._embrulha(); this._pulso();
  }
  _pulso() { if (this.P.maos) pulsoFerramenta(this.P.maos, () => this.P.w === 1 && this.item !== 'marreta'); }
  ativa() { return this.P.w === 1 && this.item !== 'marreta' ? this.item : (this.P.w === 1 ? 'marreta' : null); }
  /** troca o item do lugar 1 (marreta/pá/picareta) */
  escolher(id) {
    if (!(id === 'marreta' || id === 'pa' || id === 'picareta')) return;
    this.item = id; this.P.item1 = id; this._aplica(); this.g.hud?.hotbar?.(true);
  }
  _aplica() {
    const id = this.item;
    if (id === 'marreta') { Object.assign(WEAPONS[1], this.orig.arma); GOLPES[1] = this.orig.golpe; }
    else { Object.assign(WEAPONS[1], this.orig.arma, ARMA_FERR[id]); GOLPES[1] = GOLPE_FERR[id]; }
    this._vis(); this.g.hudWeapon?.();
  }
  _vis() { // modelo certo dentro de vm[1] (o .glb da marreta chega depois e esconde os irmãos: refeito a cada quadro, barato)
    const vm = this.P.vm && this.P.vm[1]; if (!vm) return; const id = this.item;
    const glb = vm.children.find(c => c.name === 'v28:marreta');
    for (const c of vm.children) {
      if (c.userData.mina) c.visible = c.userData.mina === id;
      else c.visible = id === 'marreta' && (glb ? c === glb : true);
    }
  }
  _temItem(id) { const U = this.g.invUI; return !U || !U.inv || U.inv.count(id) > 0; }
  update() {
    if (!this.P.maos || !this.P.maos._pulsoFerr) this._pulso();
    // o item do lugar 1 saiu da mochila: passa para outro do mesmo lugar
    if (!this._temItem(this.item)) { const U = this.g.invUI; const s = U && U.inv && U.inv.slots.find(o => o && ITEMS[o.id] && ITEMS[o.id].weapon === 1); if (s) this.escolher(s.id); }
    this._vis();
  }
  toJSON() { return { item: this.item }; }
  load(s) { const id = s && s.item; this.escolher(id && this._temItem(id) ? id : 'marreta'); if (!this._temItem(this.item)) this.update(); }

  _embrulha() {
    const P = this.P, self = this, U = this.g.invUI, H = this.g.hud;
    // barra rápida: marreta, pá e picareta são todas a "arma 1"; só o item que está na mão fica marcado
    if (H && H.hotbar && U) { const hb0 = H.hotbar.bind(H); H.hotbar = (force) => { hb0(force); const bar = document.getElementById('hotbar'); if (!bar || P.w !== 1) return;
      [...bar.children].forEach((b, i) => { const e = U.hotEntry && U.hotEntry(i), d = e && ITEMS[e.id]; if (d && d.weapon === 1) b.classList.toggle('sel', e.id === self.item); }); }; }
    // golpe: pá/picareta cavam antes (se nada quebrável ou zumbi estiver na frente); marreta cava só se o golpe não pegou nada
    const hit0 = P._hit;
    P._hit = function (W) {
      const mina = self.g.mina, f = P.w === 1 ? self.item : null;
      if (mina && (f === 'pa' || f === 'picareta') && self._chaoPrimeiro(W)) { if (mina.golpe(f, W.range)) { self.stats.cavadas++; return 'chao'; } }
      const r = hit0.call(this, W);
      if (r == null && mina && f === 'marreta' && mina.golpe('marreta', W.range)) { self.stats.cavadas++; return 'chao'; }
      return r;
    };
    // subir do buraco: pulo perto de parede de terra. Até ~2 m de degrau sobe direto; parede mais alta: "apoios" — cada pulo encostado
    // na parede sobe ~1,2 m (no ar também, a cada 0,45 s), dá para sair de 4 m em 3–4 pulos
    const step0 = P.step;
    P.step = function (h) {
      const inp = this.input, mina = self.g.mina; self._t += h;
      if (inp && inp.jump && mina && mina.prof.size && !this.hold && !this.dead && !this.dirigindo) self._sobe(h);
      if (self._agarra > 0) { self._agarra -= h; // agarrado na parede do poço: não escorrega até o próximo pulo (ou ~1,4 s)
        if (this.grounded || this.body.translation().y - 0.86 > -0.35) self._agarra = 0; else if (this.vy < 0.4) this.vy = 22 * h; }
      return step0.call(this, h);
    };
    if (U) { // inventário: "equipada" e "equipar" para os 3 itens do lugar 1
      const eqd = U._equipado.bind(U), eq = U._equipar.bind(U);
      U._equipado = (e) => { const d = ITEMS[e.id]; if (d && d.weapon === 1) return P.w === 1 && self.item === e.id; return eqd(e); };
      U._equipar = (e) => { const d = ITEMS[e.id]; if (d && d.weapon === 1) { const mud = self.item !== e.id; self.escolher(e.id); if (P.w !== 1) P.setWeapon(1); else if (mud && P.maos) P.maos.trocar(1); return; } eq(e); };
    }
  }
  _chaoPrimeiro(W) { // nada quebrável nem zumbi antes do chão na mira
    const P = this.P, mina = this.g.mina, cam = this.g.camera, o = cam.position, f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const m = mina.mira(o, f, W.range); if (!m) return false;
    for (const z of this.g.zombies.list) { if (z.dead) continue; const v = new THREE.Vector3(z.x - o.x, z.y + 1.0 - o.y, z.z - o.z), d = v.length(); if (d < W.range + 0.4 && v.normalize().angleTo(f) < 0.4) return false; }
    const R = P.R, hit = P.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: f.x, y: f.y, z: f.z }), m.t, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.col);
    if (hit) { const t = hit.timeOfImpact ?? hit.toi, own = this.g.world.owner.get(hit.collider.handle); if (own && t < m.t - 0.12) return false; }
    return true;
  }
  _sobe(h) {
    const P = this.P, mina = this.g.mina, t = P.body.translation(), pe = t.y - 0.86;
    if (pe > -0.08) return; // não está num buraco (perto da borda também conta: pendurado a 30 cm do topo ainda precisa subir)
    const yaw = P.yaw || 0, fx = -Math.sin(yaw), fz = -Math.cos(yaw);
    let alto = -99; for (const a of [0.55, 0.75]) alto = Math.max(alto, mina.topo(t.x + fx * a, t.z + fz * a));
    const deg = alto - pe; if (deg < 0.12) return; // nenhuma parede à frente
    const agora = this._t;
    if (deg <= 2.1) { // sobe a borda
      if (!P.grounded && P.vy > 1) return;
      P.input.jump = false; P.vy = Math.sqrt(2 * 22 * (deg + 0.3)); P.grounded = false; P.empurrar(fx * 2.4, fz * 2.4); this.stats.subidas++; this._escT = agora; this._agarra = 0;
    } else if (agora - this._escT > 0.25 && (P.grounded || P.vy < 1.5)) { // parede alta: apoio na parede (e fica agarrado)
      P.input.jump = false; P.vy = Math.sqrt(2 * 22 * 1.2); P.grounded = false; P.empurrar(fx * 0.6, fz * 0.6); this.stats.escaladas++; this._escT = agora; this._agarra = 1.4;
      this.g.audio?.ctx && this.g.audio.noise(0.12, 420, 1, 0.18, 'lowpass', 0.004, 0.8);
    }
  }
}
