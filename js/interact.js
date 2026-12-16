// Interação contextual: descobre o que o USAR alcança (item, baú ou porta), mostra o cartão perto da mira
// como pílula tocável com o verbo da ação (HUD v2) só enquanto a ação é possível. Usa a mesma seleção de alvos de antes
// (invUI._focus para itens/baús; raio + porta próxima para portas) e acrescenta: nada através de paredes.
import * as THREE from 'three';
import { ITEMS } from './items.js';
import { itemIcon } from './icons.js';

const $ = (id) => document.getElementById(id);
const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3();
const HOLD = 0.25; // segundos que o aviso continua depois de a mira sair do alvo (evita piscar)

export class Interact {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile;
    this.cur = null; this.lostT = 0; this.t = 0; this.key = '';
    this.card = $('pickHint'); // pílula tocável (HUD v2): o toque é ligado em ui.js
  }
  // ---------------------------------------------------------------- alvo
  _blocked(o, x, y, z, allow) { // algo sólido entre a câmera e o ponto?
    const P = this.g.player, R = P.R;
    _d.set(x - o.x, y - o.y, z - o.z); const dist = _d.length(); if (dist < 0.05) return false; _d.divideScalar(dist);
    const hit = P.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _d.x, y: _d.y, z: _d.z }), dist, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.col, undefined); // cadeira/vaso (sensor) não tampam o USAR
    if (!hit) return false;
    if (allow && allow(hit.collider)) return false;
    return (hit.timeOfImpact ?? hit.toi) < dist - 0.2;
  }
  find() {
    const G = this.g, U = G.invUI, P = G.player, W = G.world, cam = G.camera, o = cam.position;
    if (!U || !P || P.dead) return null;
    const f = U._focus();
    _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    // item: só se estiver na direção da mira (o "aos pés" antigo valia mesmo olhando para o céu)
    if (f.it && !f.it.gone && _d.set(f.it.x - o.x, f.it.y + 0.1 - o.y, f.it.z - o.z).normalize().angleTo(_f) < 0.6
      && !this._blocked(o, f.it.x, f.it.y + 0.1, f.it.z)) return { kind: 'item', ref: f.it };
    if (f.chest) { const h = f.chest.col.handle;
      if (!this._blocked(o, f.chest.x, 0.45, f.chest.z, (c) => c.handle === h)) return { kind: 'chest', ref: f.chest }; }
    const vt = G.veiculos?.alvo(o, _f); if (vt) return vt; // veiculos-v1: carro usável (porta/porta-malas/capô/roda/tanque)
    // porta: mirando nela (raio de 2,8 m) …
    const R = P.R, hit = P.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _f.x, y: _f.y, z: _f.z }), 2.8, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.col, undefined);
    const own = hit && W.owner.get(hit.collider.handle);
    if (own && own.type === 'door' && own.ref.alive) return { kind: 'door', ref: own.ref };
    // parte 3: cortina/persiana na mira (caixa leve fora do Rapier), antes da parede que o raio acertou
    const mob = W.interiores && W.interiores.mob, tw = hit ? (hit.timeOfImpact ?? hit.toi) : 2.8;
    const cp = mob && mob.alvoUsar && mob.alvoUsar(o, _f, Math.min(2.6, tw + 0.05));
    if (cp) return { kind: 'pano', ref: cp };
    // sobrevivencia-v1: móvel para revistar, fogão para cozinhar, peças da base (sobrevivencia/sobrev.js)
    const sv = G.sobrev && G.sobrev.alvo(o, _f, tw, own);
    if (sv) return { kind: 'sv', ref: sv };
    // … ou perto (2,2 m), à vista (~40° da mira) e sem parede no meio
    let best = null, bd = 2.2;
    for (const d of W.doors) {
      if (!d.alive) continue; const ch = d.panel; if (Math.abs(ch.x - o.x) > 4 || Math.abs(ch.z - o.z) > 4) continue;
      const pp = _v.setFromMatrixPosition(W._doorXf(d)); const dd = pp.distanceTo(o); if (dd >= bd) continue;
      if (_d.copy(pp).sub(o).normalize().angleTo(_f) > 0.7) continue;
      bd = dd; best = d;
    }
    if (best) { const pp = _v.setFromMatrixPosition(W._doorXf(best));
      if (!this._blocked(o, pp.x, pp.y, pp.z, (c) => { const ow = W.owner.get(c.handle); return ow && ow.type === 'door' && ow.ref === best; })) return { kind: 'door', ref: best }; }
    return null;
  }
  _valid(t) { // o alvo mostrado ainda existe e está ao alcance?
    if (!t) return false; const o = this.g.camera.position;
    if (t.kind === 'veiculo') return !!this.g.veiculos?.valido(t);
    if (t.kind === 'item') return !t.ref.gone && Math.hypot(t.ref.x - o.x, t.ref.z - o.z) < 2.8;
    if (t.kind === 'chest') return Math.hypot(t.ref.x - o.x, t.ref.z - o.z) < 3.0;
    if (t.kind === 'door') return t.ref.alive && _v.setFromMatrixPosition(this.g.world._doorXf(t.ref)).distanceTo(o) < 3.0;
    if (t.kind === 'sv') return t.ref.valido(o);
    if (t.kind === 'pano') { const mob = this.g.world.interiores.mob, nb = mob.naoBox.get(t.ref.b), b = nb && nb.get(t.ref.k); return !!b && Math.hypot(b.x - o.x, b.z - o.z) < 3.0; }
    return false;
  }
  // ---------------------------------------------------------------- ação (USAR / tecla E)
  use() {
    let t = this.find(); if (!t && this.lostT > 0 && this._valid(this.cur)) t = this.cur;
    if (!t) return false;
    const U = this.g.invUI;
    const M = this.g.player?.maos; // V3: só a apresentação (braços); a ação é a mesma de antes
    if (t.kind === 'item') { const q0 = t.ref.qty; U.tryPickup(t.ref); if (M && (t.ref.gone || t.ref.qty < q0)) M.pegar(t.ref.id); }
    else if (t.kind === 'chest') { U.openChest(t.ref); M?.gesto('usar'); }
    else if (t.kind === 'door') { if (!this.g.sobrev?.trancas?.usarPorta(t.ref)) this.g.world.toggleDoor(t.ref); M?.gesto('usar'); } // sobrevivencia-d: trancada → gazua/arrombar
    else if (t.kind === 'pano') { this.g.world.interiores.mob.alternar(t.ref.b, t.ref.k); M?.gesto('usar'); }
    else if (t.kind === 'sv') { t.ref.usar(); M?.gesto('usar'); }
    else if (t.kind === 'veiculo') this.g.veiculos?.usar(t);
    this.t = 0; this.cur = null; this.lostT = 0; // reavalia no próximo quadro (porta muda de "Abrir" para "Fechar")
    return true;
  }
  // ---------------------------------------------------------------- aviso na tela
  // HUD v2: o próprio aviso é o botão (pílula com o verbo da ação); sem mãozinha e sem botão redondo
  _label(t) {
    const kb = this.mobile ? '' : '<kbd>E</kbd>';
    const pill = (verb, sub, ic = '') => `${kb ? kb + ' ' : ''}${ic}<span class="pv">${verb}</span>${sub ? ` <span class="pm">${sub}</span>` : ''}`;
    if (t.kind === 'item') {
      const it = t.ref, d = ITEMS[it.id], room = this.g.invUI.inv.room(it.id);
      const extra = room === 0 ? '<em class="bad">sem espaço na mochila</em>' : room < it.qty ? `<em>só cabem ${room}</em>` : '';
      const nm = d.name.charAt(0).toLowerCase() + d.name.slice(1);
      return { k: `i${it.key}|${it.qty}|${room}`, act: `Pegar ${nm}`, full: room === 0,
        html: pill(`Pegar ${nm}`, `${it.qty > 1 ? `×${it.qty} ` : ''}${extra}`, itemIcon(it.id)) };
    }
    if (t.kind === 'veiculo') return this.g.veiculos.rotulo(t);
    if (t.kind === 'chest') { const C = t.ref.container, nm = t.ref.kind === 'teste' ? 'baú de teste' : 'baú';
      return { k: `c${t.ref.id}|${C.used()}`, act: `Abrir ${nm}`, html: pill(`Abrir ${nm}`, `${C.used()}/${C.size}`) }; }
    if (t.kind === 'sv') { const L = t.ref.rotulo(); return { k: 's' + L.k, act: L.verbo, html: pill(L.verbo, L.sub || '') }; }
    if (t.kind === 'pano') { const ab = this.g.world.interiores.mob.aberta(t.ref.b, t.ref.k), nm = t.ref.tipo === 'persiana' ? 'persiana' : 'cortina';
      const v = `${ab ? 'Fechar' : 'Abrir'} ${nm}`; return { k: `p${t.ref.b}:${t.ref.k}|${ab}`, act: v, html: pill(v, '') }; }
    const tl = this.g.sobrev?.trancas?.rotuloPorta(t.ref); if (tl) return { k: tl.k, act: tl.verbo + ' porta', html: pill(tl.verbo, tl.sub) }; // sobrevivencia-d
    const open = t.ref.target > 0, v = open ? 'Fechar' : 'Abrir';
    return { k: `d${t.ref.inst}|${open}`, act: `${v} porta`, html: pill(v, 'porta') };
  }
  hide() { this.card.hidden = true; this.cur = null; this.lostT = 0; this.key = ''; }
  update(dt) {
    const G = this.g;
    if (G.invUI.open || G.diag?.modal || G.hud?.menuOpen || G.player.dead || G.build?.active || G.sobrev?.ocupado || G.player.dirigindo || G.veiculos?.reparo) { this.hide(); return; } // sobrevivencia-v1 (ação em curso) · veiculos-v1: dirigindo/consertando, sem pílula
    this.t -= dt; this.lostT -= dt;
    if (this.t <= 0) {
      this.t = 0.08;
      const t = this.find();
      if (t) { this.cur = t; this.lostT = HOLD; }
      else if (this.lostT <= 0 || !this._valid(this.cur)) this.cur = null;
    }
    if (!this.cur) { if (!this.card.hidden) this.hide(); return; }
    const L = this._label(this.cur);
    if (L.k !== this.key) {
      this.key = L.k; this.card.innerHTML = L.html; this.card.classList.toggle('full', !!L.full);
      this.card.dataset.kind = this.cur.kind; this.card.setAttribute('aria-label', L.act + (this.mobile ? '' : ' (E)'));
    }
    this.card.hidden = false;
  }
}
