// Inventário do jogador: tela (celular e PC), coleta com USAR, descarte, uso e salvamento.
// HUD v2 (2026-12-07): mochila em GRADE 8×5 (itens com tamanho, girar), baú 10×6, atalhos 1–6 que apontam para itens,
// abas Inventário | Fabricação | Habilidades. Save no mesmo registro (pz_inv_v1) com v: 2; saves v: 1 são arrumados sozinhos.
// A lógica de itens fica em inventory.js (contêiner genérico); aqui só a ligação com o jogo.
import { DESC_VEIC } from './veiculos_dados.js';
import { ITEMS, CATS, STARTING_KIT, CHEST_RECIPE, MAX_BUILT_CHESTS } from './items.js';
import { ARMAS as ARMAS_D } from './armas_dados.js';
// maos-v26: modo de teste das armas (PRIVADO, como ?revisao=1): endereço com ?armas=1 → o jogador recebe as 10 armas carregadas e munição
// (o que não cabe na mochila fica no baú "Arsenal" ao lado). Sem ?armas=1 nada disso existe; o loot do jogo não muda.
export const ARMAS_TESTE = (() => { try { return new URLSearchParams(location.search).get('armas') === '1'; } catch (e) { return false; } })();
const ARMAS_10 = ['pistola', 'pistola_compacta', 'revolver_38', 'pistola_45', 'submetralhadora', 'escopeta_bomba', 'escopeta_dupla', 'carabina', 'fuzil_ferrolho', 'fuzil_precisao'];
const MUNICAO_TESTE = [['municao_9mm', 120], ['municao_38', 50], ['municao_45', 40], ['municao_556', 120], ['municao_762', 80], ['cartucho_12', 50], ['cartucho_12_balote', 25]];
import { ItemContainer, transfer, transferTo, dimsOf } from './inventory.js';
import { ChestRegistry } from './chests.js';
import { WorldItems } from './pickups.js';
import { TableLoot } from './loot.js';
import { MESAS_VERSAO } from './furniture.js';
import * as THREE from 'three';
import { icon, itemIcon, itemSvg, itemArt } from './icons.js';
import { armaDoItem, encaixar, tirar, statusDoItem, nomeTipo, proximoTipo, TIPOS_DO_CALIBRE, itemMunicao } from './armas_estado.js';
import { ACESSORIOS, NOMES_SLOT, armasCompativeis } from './acessorios.js';
import { ARMAS } from './armas_dados.js';
import { DESC_SV } from './sobrevivencia/itens_sv.js';
import { FATOR_TIRO } from './zumbi_sentidos.js'; // zumbis-v1: raio de audição do tiro
import { DESC_MIN } from './mineracao/itens_min.js'; // mineracao-v1
import { htmlHabilidades, ROUPAS_PANO } from './parkour/aba_hab.js'; // parkour-v1: aba HABILIDADES, rasgar roupa

const KEY = 'pz_inv_v1';
const $ = (id) => document.getElementById(id);
const _f = new THREE.Vector3();

export class InventoryUI {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile;
    this.inv = new ItemContainer('jogador', { cols: 8, rows: 5 });
    this.atalhos = new Array(6).fill(null); // barra rápida: { u: uid } (item individual) ou { id } (empilhável) ou null
    this.tab = 'inv'; this.hold = false; this.holdR = 0; this.pickHot = false;
    this.world = new WorldItems(game.scene, game.rw, game.player.R, game.Q ? game.Q.level : 0);
    this.open = false; this.sel = -1; this.moving = -1; this.hintT = 0; this.loading = true; this.txn = 0;
    // munição e dinamite passam a ser itens do inventário (a arma e o HUD leem daqui)
    const P = game.player, inv = this.inv;
    const bind = (prop, id) => Object.defineProperty(P, prop, {
      configurable: true, get: () => inv.count(id),
      set: (v) => { const d = Math.floor(v) - inv.count(id); if (d > 0) inv.add(id, d); else if (d < 0) inv.take(id, -d); },
    });
    bind('dyn', 'dinamite');
    // armas-v2: P.ammo = balas carregadas na arma de fogo equipada (só leitura; a munição de reserva é item da mochila)
    Object.defineProperty(P, 'ammo', { configurable: true, get: () => { const e = P.fogo && P.fogo.entrada(); return e ? e.a.n : inv.count('municao_9mm'); }, set: () => {} });
    inv.onChange(() => { this.save(); this.render(); this.g.hudWeapon(); this._ensureWeapon(); });
    this.world.onChange(() => this.save());
    // mesa fixa do início: só no modo de teste (#teste no endereço). No jogo normal as mesas ficam dentro das casas.
    const [sx, sz] = game.world.map.spawn;
    this.testMode = /teste/.test(location.hash);
    if (this.testMode) this.world.addTable(sx + 2.6, sz - 2.2, 0.3);
    // loot das mesas das casas (desligado no #teste para manter o cenário fixo dos testes antigos)
    this.tableLoot = new TableLoot(game.world, this.world); this.tableLoot.enabled = !this.testMode;
    // baús: registro com id único; o de teste fica perto do ponto inicial
    this.chests = new ChestRegistry(game.scene, game.rw, game.player.R);
    this.chests.onCreate((c) => c.container.onChange(() => { this.save(); this.render(); }));
    // baú fixo de teste: só no modo #teste (no jogo normal os baús são construídos pelo jogador)
    if (this.testMode) this.chests.create({ id: 'bau-teste-1', kind: 'teste', x: sx - 2.8, z: sz - 2.0, ry: 0.2, size: 30 });
    this.chest = null; this.selC = 'inv';
    this._buildDom();
  }

  // ------------------------------------------------ salvar / carregar (um único registro: inventário + chão)
  save() {
    if (this.loading || this.txn || this.g.player?.dead) return;
    try { localStorage.setItem(KEY, JSON.stringify({ v: 2, inv: this.inv.toJSON(), atalhos: this.atalhos, world: this.world.toJSON(), chests: this.chests.toJSON(), loot: this.tableLoot.toJSON(), sv: this.g.sobrev ? this.g.sobrev.toJSON() : undefined, veiculos: this.g.veiculos?.toJSON?.() || null, map: this.g.world.map.versao || null, mesas: MESAS_VERSAO, testSpawned: true })); } catch (e) {}
  }
  _tx(fn) { this.txn++; try { return fn(); } finally { this.txn--; this.save(); } } // salva só no fim da operação
  static clearSaved() { try { localStorage.removeItem(KEY); } catch (e) {} }
  static loadSaved() { try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && (s.v === 1 || s.v === 2) && s.inv) return s; } catch (e) {} return null; } // v: 1 = antes da grade (migra)
  loadOrNew(useSave) {
    this.loading = true;
    const s = useSave ? InventoryUI.loadSaved() : null;
    // mapa v2 (Etapa 6): save de outra versão do mapa perde o registro do loot das mesas (as mesas mudaram) e o que ficou
    // dentro de um prédio novo (item no chão, baú construído) vai para o lado de fora mais próximo
    const mapOk = !s || (s.map || null) === (this.g.world.map.versao || null);
    // mesas: save de outra regra de mesas (ou sem o campo, de antes da v13) também perde o registro do loot
    const lootOk = mapOk && (!s || s.mesas === MESAS_VERSAO);
    this.mapReport = lootOk ? null : { lootZerado: true, mapaNovo: !mapOk, itensDeMesa: 0, itensMovidos: 0, bausMovidos: 0, bausNoInicio: 0 };
    if (s && !lootOk) for (const it of Array.isArray(s.world) ? s.world : []) if (it && it.f) { it.f = 0; it.y = 0; this.mapReport.itensDeMesa++; } // resto de loot que estava numa mesa: chão
    if (s && !mapOk) {
      // item ou baú construído dentro de um prédio novo: vai para fora; se não houver lugar fora perto (prédio enorme), vai
      // para perto do ponto inicial, com todos os itens (nada se perde)
      const [sx, sz] = this.g.world.map.spawn; let k = 0;
      for (const it of Array.isArray(s.world) ? s.world : []) { if (!it) continue; const o = this._outside(+it.x, +it.z);
        if (o === false) { it.x = sx + 2 + (k % 5) * 0.5; it.z = sz + 2; it.y = 0; it.f = 0; k++; this.mapReport.itensMovidos++; }
        else if (o) { it.x = o[0]; it.z = o[1]; it.y = 0; it.f = 0; this.mapReport.itensMovidos++; } }
      k = 0;
      for (const c of Array.isArray(s.chests) ? s.chests : []) { if (!c) continue; const o = this._outside(+c.x, +c.z);
        if (o === false) { c.x = sx - 3 + (k % 4) * 1.4; c.z = sz + 3 + Math.floor(k / 4) * 1.4; c.y = 0; k++; this.mapReport.bausNoInicio++; }
        else if (o) { c.x = o[0]; c.z = o[1]; c.y = 0; this.mapReport.bausMovidos++; } }
    }
    if (s) { this.inv.load(s.inv); this.world.load(s.world); this.chestReport = this.chests.load(s.chests, { testMode: this.testMode, max: MAX_BUILT_CHESTS }); this.tableLoot.load(lootOk ? s.loot : null); this._settleItems();
      this._loadAtalhos(s); this._dropOverflow(); }
    else { this.chestReport = this.chests.load([], { testMode: this.testMode }); this.inv.clear(); for (const [id, q] of STARTING_KIT) this.inv.add(id, q, id === 'pistola' ? { a: { n: 15 } } : undefined); /* armas-v2: a pistola começa carregada */ this.world.load([]); this.tableLoot.load(null); this._spawnTestItems();
      this.atalhos = this.inv.slots.filter(Boolean).slice(0, 6).map(e => this._ref(e)); while (this.atalhos.length < 6) this.atalhos.push(null); this.gridReport = null; }
    this.g.sobrev?.load(s ? s.sv : null); // sobrevivencia-v1: móveis revistados, enjoo, base
    if (ARMAS_TESTE) this._arsenal();
    try { this.g.veiculos?.load(s ? s.veiculos : null); } catch (e) { console.warn('veiculos.load', e); } // veiculos-v1: carros usáveis (posição, estado, porta-malas) no mesmo registro
    this.loading = false; this.save(); this.render(); this._ensureWeapon(); this.g.hudWeapon();
    return !!s;
  }
  // HUD v2: o que não coube na grade ao carregar (save antigo, adulterado ou de outra grade) vai para o chão: o da mochila
  // perto do jogador, o de cada baú perto do baú. Nada se perde (gridReport conta).
  _dropOverflow() {
    const P = this.g.player, rep = { mochila: 0, baus: 0, unidades: 0 }; const [sx, sz] = this.g.world.map.spawn;
    const px = P && P.pos ? P.pos.x : sx, pz = P && P.pos ? P.pos.z : sz;
    const drop = (list, x, z, y) => { list.forEach((it, k) => { const a = k * 2.399, r = 0.7 + 0.18 * k; this.world.spawn(it.id, it.qty, x + Math.cos(a) * r, y || 0, z + Math.sin(a) * r, it.uid, it.a); rep.unidades += it.qty; }); };
    if (this.inv.overflow.length) { rep.mochila = this.inv.overflow.length; drop(this.inv.overflow, px, pz, 0); this.inv.overflow = []; }
    for (const c of this.chests.list) { const o = c.container.overflow; if (o && o.length) { rep.baus += o.length; drop(o, c.x, c.z, c.y); c.container.overflow = []; } }
    this.gridReport = rep.mochila || rep.baus ? rep : null;
  }
  // atalhos 1–6: do save novo (validados) ou, no save antigo, os espaços 1–6 de antes
  _ref(e) { return !e ? null : ITEMS[e.id].stack === 1 ? { u: e.uid } : { id: e.id }; }
  _loadAtalhos(s) {
    const ok = (a) => a && ((typeof a.u === 'string' && a.u) || (typeof a.id === 'string' && ITEMS[a.id] && ITEMS[a.id].stack > 1));
    if (s.v === 2 && Array.isArray(s.atalhos)) this.atalhos = Array.from({ length: 6 }, (_, i) => ok(s.atalhos[i]) ? (s.atalhos[i].u ? { u: s.atalhos[i].u } : { id: s.atalhos[i].id }) : null);
    else { const old = Array.isArray(s.inv && s.inv.slots) ? s.inv.slots : []; this.atalhos = Array.from({ length: 6 }, (_, i) => { const o = old[i], d = o && ITEMS[o.id]; if (!d) return null;
      if (d.stack > 1) return this.inv.count(o.id) ? { id: o.id } : null; const e = this.inv.slots.find(x => x && x.uid === o.uid); return e ? { u: e.uid } : null; }); }
  }
  // âncora (na mochila) do item para onde o atalho i aponta, ou -1
  hotIdx(i) { const a = this.atalhos[i]; if (!a) return -1; const sl = this.inv.slots;
    return a.u ? sl.findIndex(e => e && e.uid === a.u) : sl.findIndex(e => e && e.id === a.id); }
  hotEntry(i) { const k = this.hotIdx(i); return k >= 0 ? this.inv.slots[k] : null; }
  setAtalho(i, idx) { const e = this.inv.slots[idx]; if (!e || i < 0 || i > 5) return false; const r = this._ref(e);
    for (let k = 0; k < 6; k++) if (k !== i && this.atalhos[k] && (this.atalhos[k].u ? this.atalhos[k].u === r.u : this.atalhos[k].id === r.id)) this.atalhos[k] = null; // um item, um atalho
    const same = this.atalhos[i] && (this.atalhos[i].u ? this.atalhos[i].u === r.u : this.atalhos[i].id === r.id);
    this.atalhos[i] = same ? null : r; this.save(); this.render(); this.g.hud?.hotbar?.(true); return !same; }
  // ponto fora de prédio mais próximo de (x, z), null se (x, z) já está fora, false se não achou lugar fora
  // (anéis de 0,5 m até 25 m, depois de 2 m até 90 m: o maior prédio do mapa v2 tem ~100 m de lado)
  _outside(x, z) {
    const W = this.g.world; if (!Number.isFinite(x) || !Number.isFinite(z) || !W.insideBuilding(x, z, 0.3)) return null;
    for (let r = 0.5; r <= 90; r += r < 25 ? 0.5 : 2) { const n = Math.max(8, Math.round(r * 6)); for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!W.insideBuilding(px, pz, 0.6)) return [+px.toFixed(3), +pz.toFixed(3)]; } }
    return false;
  }
  // ?armas=1: cada uma das 10 armas (carregada) que o jogador ainda não tem vai para a mochila; o que não couber, e uma pilha de cada
  // munição, vai para o baú "Arsenal" ao lado do jogador (recriado e reabastecido a cada carga com ?armas=1; sem ?armas=1 ele não existe)
  _arsenal() {
    const G = this.g, P = G.player, [sx, sz] = G.world.map.spawn, px = P && P.pos ? P.pos.x : sx, pz = P && P.pos ? P.pos.z : sz;
    let y = 0; try { const R = G.player.R, h = G.rw.castRay(new R.Ray({ x: px + 1.6, y: (P && P.pos ? P.pos.y : 0) + 2, z: pz + 0.4 }, { x: 0, y: -1, z: 0 }), 8, true, undefined, undefined, P && P.col); if (h) y = (P && P.pos ? P.pos.y : 0) + 2 - (h.timeOfImpact ?? h.toi); } catch (e) {}
    const bau = this.chests.create({ id: 'bau-armas', kind: 'armas', x: px + 1.6, z: pz + 0.4, y, ry: 0, size: 60 });
    if (bau) bau.container.clear();
    const tem = (id) => this.inv.count(id) > 0; const rep = { mochila: [], bau: [], municao: 0 };
    for (const id of ARMAS_10) { if (tem(id)) continue; const A = ARMAS_D[armaDoItem(id)], extra = { a: { n: A ? A.capacidade : 0 } };
      if (this.inv.add(id, 1, extra) > 0) rep.mochila.push(id); else if (bau && bau.container.add(id, 1, extra) > 0) rep.bau.push(id); }
    for (const [id, q] of MUNICAO_TESTE) { if (!ITEMS[id]) continue; const n = bau ? bau.container.add(id, q) : this.inv.add(id, q); rep.municao += n; }
    this.arsenal = rep;
    setTimeout(() => G.toast?.(`Modo armas: ${rep.mochila.length} na mochila, ${rep.bau.length} + munição no baú ao lado`, 4), 1200);
  }
  // itens de teste perto do ponto inicial: alguns sobre uma mesa, outros no chão
  _spawnTestItems() {
    const [sx, sz] = this.g.world.map.spawn;
    // os 4 itens da mesa fixa só existem no modo de teste (#teste); no jogo normal o loot virá das mesas das casas (Etapa 2)
    const t = this.world.tables[0];
    if (this.testMode && t) {
      const top = t.top, c = Math.cos(t.ry), s = Math.sin(t.ry);
      const onTable = [['lata_feijao', 3, -0.45], ['bandagem', 2, -0.15], ['municao_9mm', 20, 0.15], ['dinamite', 1, 0.45]];
      for (const [id, q, o] of onTable) this.world.spawn(id, q, t.x + c * o, top, t.z - s * o);
    }
    // v35: no jogo normal só um taco caído no chão (para não começar indefeso); o kit antigo do chão fica no modo #teste
    const onGround = this.testMode ? [['tabua', 5, 1.2, -1.0], ['pregos', 30, 1.6, 0.2], ['agua', 2, -1.2, -0.8], ['marreta', 1, -1.0, 0.9]] : [['taco', 1, -1.0, 0.9]];
    for (const [id, q, ox, oz] of onGround) this.world.spawn(id, q, sx + ox, 0, sz + oz);
  }

  // item salvo acima do chão sem mesa embaixo (ex.: save antigo com a mesa fixa do início) desce para o chão
  _settleItems() {
    const W = this.g.world;
    for (const it of this.world.items) if (it.y > 0.05 && W._cellTables) W._cellTables(W.cellNear(it.x, it.z)); // garante as mesas daquele setor
    const sup = [...this.world.tables, ...(W.tables || [])];
    let moved = 0;
    for (const it of this.world.items) {
      if (it.y <= 0.05) continue;
      const ok = sup.some(t => { const c = Math.cos(t.ry || 0), s = Math.sin(t.ry || 0), dx = it.x - t.x, dz = it.z - t.z;
        const lx = dx * c - dz * s, lz = dx * s + dz * c, w = (t.w || 1.4) / 2, d = (t.d || 0.8) / 2;
        return Math.abs(lx) <= w && Math.abs(lz) <= d && Math.abs(it.y - t.top) < 0.06; });
      if (!ok) { it.y = 0; moved++; }
    }
    if (moved) { this.world._changed(); }
    return moved;
  }
  // ------------------------------------------------ armas
  hasWeapon(i) { return this.inv.slots.some(s => s && ITEMS[s.id].weapon === i); }
  firstWeapon() { for (const s of this.inv.slots) if (s && ITEMS[s.id].weapon !== undefined) return ITEMS[s.id].weapon; return -1; }
  _ensureWeapon() { const P = this.g.player; if (this.loading || !P) return;
    if (!this.hasWeapon(P.w)) { const w = this.firstWeapon(); if (w >= 0) P.setWeapon(w); return; }
    if (P.w === 2 && P.fogo && !P.fogo.entrada()) { const u = this.primeiraArmaFogo(); if (u) P.equiparArma(u); } } // a arma de fogo equipada saiu da mochila: a próxima
  // armas-v2: armas de fogo da mochila (uid), na ordem da grade
  armasFogo() { return this.inv.slots.filter(s => s && ITEMS[s.id].weapon === 2).map(s => s.uid); }
  primeiraArmaFogo() { return this.armasFogo()[0] || null; }
  _equipado(e) { const P = this.g.player, d = ITEMS[e.id]; return !!(P && d.weapon !== undefined && P.w === d.weapon && (d.weapon !== 2 || !P.fogo || P.fogo.uid === e.uid)); }
  _equipar(e) { const P = this.g.player, d = ITEMS[e.id]; if (d.weapon === 2 && P.fogo) P.equiparArma(e.uid); else if (P.w !== d.weapon) P.setWeapon(d.weapon); }
  salvarDepois() { clearTimeout(this._sd); this._sd = setTimeout(() => this.save(), 400); } // tiro: balas carregadas mudam muito (salva junto)

  // ------------------------------------------------ coleta (botão USAR)
  // o que o USAR alcança: o mais centralizado na mira (item ou baú); item só aos pés perde para baú mirado
  _focus() {
    const cam = this.g.camera; _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const it = this.world.pick(cam.position, _f), aimed = this.world.aimed, c = this.chests.pick(cam.position, _f);
    if (it && (!c || (aimed && this.world.aimAng < this.chests.aimAng))) return { it }; return c ? { chest: c } : {};
  }
  _target() { return this._focus().it || null; }
  tryPickup(it = this._target()) {
    if (!it || it.gone) return false;
    const d = ITEMS[it.id];
    const added = this._tx(() => {
      const n = this.inv.add(it.id, it.qty, { uid: it.uid, a: it.a });
      // loot de mesa: a vaga fica marcada como coletada; se sobrou (inventário cheio), o resto vira item comum e é salvo
      if (n > 0 && it.src) { this.tableLoot.take(it.src); if (n < it.qty) delete it.src; }
      if (n >= it.qty) this.world.remove(it); else if (n > 0) { it.qty -= n; this.world._changed(); }
      return n;
    });
    if (!added) { this.g.toast('Sem espaço na mochila', 1.5); return true; }
    this.g.audio.pickup();
    this.g.hud.feed(`+ ${d.name}${added > 1 ? ' ×' + added : ''}${it.gone ? '' : ' (sem espaço na mochila, sobrou ' + it.qty + ')'}`);
    this.hintT = 0;
    return true;
  }
  // baú mirado -> abre a tela com inventário + baú
  // cria um baú construído: tábuas gastas e baú criado na mesma transação (se o baú não puder ser criado, nada é gasto)
  buildChest(x, z, y, ry) {
    if (this.g.build?.missing()) return null;
    return this._tx(() => {
      const c = this.chests.create({ id: 'bau-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), kind: 'construido', owner: 'local', x, z, y, ry });
      if (!c) return null;
      for (const [id, q] of CHEST_RECIPE.consume) { const got = this.inv.take(id, q); if (got < q) { this.inv.add(id, got); this.chests.remove(c); return null; } }
      return c;
    });
  }
  tryOpenChest() { const c = this._focus().chest; if (!c) return false; this.openChest(c); return true; }
  openChest(c) { this.chest = c; this.toggle(true); this.g.audio.wood?.(this.g.camera.position); }
  // barra rápida (toque ou teclas 1–6): o atalho aponta para um item da mochila; arma = equipar; comida/curativo = usar 1
  activateSlot(i) {
    if (this.open || !this.g.running) return;
    const k = this.hotIdx(i); if (k < 0) return; i = k;
    const s = this.inv.slots[i]; if (!s) return;
    const d = ITEMS[s.id], P = this.g.player;
    if (d.celular) { this.g.celular?.alternar(); return; } // mapa-v1: abre/fecha o celular
    if (d.weapon !== undefined) { this._equipar(s); return; }
    if (d.escadaMao) { this.g.pk?.esc.colocar(); return; } // parkour-v1: encosta na parede mirada
    if (d.use) {
      if (d.use.food && P.food >= 100) { this.g.toast('Você está sem fome.', 1.4); return; }
      if (d.use.hp && P.hp >= 100 && !(d.use.enjoo && this.g.sobrev?.enjoado) && !this.g.pk?.ferido) { this.g.toast('Sua vida já está cheia.', 1.4); return; } // parkour-v1: mão cortada aceita curativo
      this.inv.removeAt(i, 1);
      if (d.use.food) P.food = Math.min(100, P.food + d.use.food);
      if (d.use.hp) P.hp = Math.min(100, P.hp + d.use.hp);
      P.maos?.usarItem(s.id); // V3: comer/beber/curativo (só apresentação)
      this.g.hud.feed(`Usou ${d.name}`); this.g.sobrev?.comeu(s.id); return; // sobrevivencia-v1: risco de vômito / remédio
    }
    this.g.toast(d.id === 'dinamite' ? 'Dinamite: use o botão de bomba (G no PC)' : d.pano ? 'Pano: mire na janela quebrada e USAR para limpar os cacos' : d.tool ? 'Martelo: abra o inventário e toque em Construir baú' : `${d.name}: sem uso direto`, 1.8);
  }
  _weaponsIn(cont) { let w = 0; for (const o of cont.slots) if (o && ITEMS[o.id].weapon !== undefined) w++; return w; }
  // transfere entre inventário e baú: n = 1, 'half' ou 'all'; o que não couber volta (transfer)
  xfer(n) {
    this._lastTap = null;
    if (!this.chest || this.sel < 0) return 0;
    const src = this.selC === 'inv' ? this.inv : this.chest.container, dst = this.selC === 'inv' ? this.chest.container : this.inv;
    const s = src.slots[this.sel]; if (!s) return 0;
    const d = ITEMS[s.id];
    if (src === this.inv && d.weapon !== undefined && this._weaponsIn(this.inv) <= 1) { this._msg('Você precisa ficar com pelo menos uma arma.'); return 0; }
    const qty = n === 'all' ? s.qty : n === 'half' ? Math.max(1, Math.floor(s.qty / 2)) : 1;
    if (dst.room(s.id) <= 0) { this._msg(dst === this.inv ? 'Sem espaço na mochila.' : (this.chest?.veiculo ? `Sem espaço no ${this.chest.dest || 'porta-malas'}.` : 'Sem espaço no baú.'), true); return 0; }
    const moved = this._tx(() => transfer(src, this.sel, dst, qty));
    this._msg(moved < qty ? `Só couberam ${moved}.` : `${moved} × ${d.name} → ${dst === this.inv ? 'inventário' : this.chest?.veiculo ? (this.chest.dest || 'porta-malas') : 'baú'}.`);
    if (!src.slots[this.sel]) { this.sel = -1; this.hold = false; }
    this.render();
    return moved;
  }
  // saque das caixas: vai para o inventário; o que não couber cai no chão
  loot(p, id, qty) {
    const d = ITEMS[id];
    this._tx(() => { const n = this.inv.add(id, qty); if (n < qty) this.world.spawn(id, qty - n, p.x, this.g.piso ? this.g.piso.y(p.x, p.z) : 0, p.z); this.g.hud.feed(`+ ${d.name}${qty > 1 ? ' ×' + qty : ''}${n < qty ? ' (no chão: sem espaço na mochila)' : ''}`); });
  }
  // descartar no chão, à frente do jogador
  drop(slot, all) {
    const s = this.inv.slots[slot]; if (!s) return false;
    const d = ITEMS[s.id];
    if (d.weapon !== undefined) { let w = 0; for (const o of this.inv.slots) if (o && ITEMS[o.id].weapon !== undefined) w++; if (w <= 1) { this._msg('Você precisa ficar com pelo menos uma arma.'); return false; } }
    const P = this.g.player, yaw = P.yaw, r = 0.9 + Math.random() * 0.4, a = (Math.random() - 0.5) * 0.8;
    const x = P.pos.x - Math.sin(yaw + a) * r, z = P.pos.z - Math.cos(yaw + a) * r;
    this._tx(() => { const got = this.inv.removeAt(slot, all ? s.qty : 1); if (got) this.world.spawn(got.id, got.qty, x, this.g.piso ? this.g.piso.y(x, z) : 0, z, got.uid, got.a); });
    this.g.audio.pickup?.();
    return true;
  }
  useSel() {
    const s = this.inv.slots[this.sel]; if (!s) return;
    const d = ITEMS[s.id], P = this.g.player;
    if (d.celular) { this.toggle(false); this.g.celular?.abrir(); return; } // mapa-v1: fecha o inventário e abre o celular
    if (d.weapon !== undefined) { this._equipar(s); this._msg(`${d.name}: equipada.`); this.render(); return; }
    if (d.cat === 'acessorio') { this.encaixarSel(); return; }
    if (d.escadaMao) { this.toggle(false); if (!this.g.pk?.esc.colocar()) this.g.toast('Escada: mire numa parede de casa e use pela barra rápida', 2.4); return; } // parkour-v1
    if (d.pano) { this._msg('Pano: mire na janela quebrada e USAR para limpar os cacos.'); return; }
    if (!d.use) { this._msg('Este item ainda não tem uso.'); return; }
    if (d.use.food && P.food >= 100) { this._msg('Você está sem fome.'); return; }
    if (d.use.hp && P.hp >= 100 && !(d.use.enjoo && this.g.sobrev?.enjoado) && !this.g.pk?.ferido) { this._msg('Sua vida já está cheia.'); return; }
    this.inv.removeAt(this.sel, 1);
    if (d.use.food) P.food = Math.min(100, P.food + d.use.food);
    if (d.use.hp) P.hp = Math.min(100, P.hp + d.use.hp);
    P.maos?.usarItem(d.id || s.id);
    this._msg(`Usou ${d.name}.`); this.g.sobrev?.comeu(s.id); // sobrevivencia-v1: risco de vômito / remédio
  }

  // ------------------------------------------------ armas-v2: encaixar / tirar acessório, tipo de munição (na ficha)
  // arma alvo para o acessório selecionado: a arma de fogo equipada (se servir), senão a primeira da mochila que aceite
  _alvoEncaixe(s) {
    if (!s || !ACESSORIOS[s.id] || this.selC !== 'inv') return -1; const A = ACESSORIOS[s.id], P = this.g.player, sl = this.inv.slots;
    const ok = (k) => sl[k] && armaDoItem(sl[k].id) && A.compat.includes(armaDoItem(sl[k].id));
    if (P.fogo && P.fogo.uid) { const k = sl.findIndex(e => e && e.uid === P.fogo.uid); if (k >= 0 && ok(k)) return k; }
    return sl.findIndex((e, k) => ok(k)); }
  encaixarSel() {
    const s = this.inv.slots[this.sel]; const k = this._alvoEncaixe(s);
    if (k < 0) { this._msg(s && ACESSORIOS[s.id] ? `Nenhuma arma da mochila aceita ${ACESSORIOS[s.id].nome}. Serve em: ${armasCompativeis(s.id).map(a => ARMAS[a].nome).join(', ')}.` : 'Escolha um acessório.', true); return false; }
    const r = this._tx(() => encaixar(this.inv, k, this.sel));
    if (!r.ok) { this._msg(r.motivo, true); return false; }
    this._msgEnc(r, this.inv.slots[r.iw]); this.sel = r.iw; this.selC = 'inv'; this.hold = false; this.render(); return true;
  }
  _msgEnc(r, w) { this._msg(`${ACESSORIOS[w.a.cfg[r.slot]].nome} → ${ITEMS[w.id].name} (${NOMES_SLOT[r.slot]})${r.devolvido ? `; ${ACESSORIOS[r.devolvido].nome} voltou para a mochila` : ''}.`); this.g.audio.pickup?.(); this.g.hudWeapon(); }
  tirarSel(slot) {
    const C = this._cont(this.selC), r = this._tx(() => tirar(C, this.sel, slot));
    if (!r.ok) { this._msg(r.motivo, true); return false; }
    this._msg(`${ACESSORIOS[r.ac].nome} voltou para a ${C === this.inv ? 'mochila' : 'baú'}.`); this.g.hudWeapon(); this.render(); return true;
  }
  tipoSel() {
    const C = this._cont(this.selC), e = C.slots[this.sel]; if (!e || !e.a) return;
    const P = this.g.player; if (P.fogo && P.fogo.uid === e.uid) { P.fogo.trocarTipo(); this.render(); return; }
    e.a.m = proximoTipo(e.id, e.a.m); this._msg(`Munição: ${nomeTipo(e.id, e.a.m)} — vale na próxima recarga.`); this.save(); this.render();
  }
  // bloco da ficha com os encaixes da arma (acessório + TIRAR) e o tipo de munição escolhido
  _renderArma(s, d, C) {
    const el = $('invArma'); const id = s && armaDoItem(s.id);
    if (!id) { if (el.innerHTML) { el.innerHTML = ''; el.dataset.k = ''; } el.hidden = true; return; }
    const a = s.a, st = statusDoItem(s), tipos = TIPOS_DO_CALIBRE(id), A = ARMAS[id], res = this.inv.count(itemMunicao(s.id, a.m));
    const key = s.uid + JSON.stringify(a) + this.selC + res;
    if (el.dataset.k === key && !el.hidden) return; el.dataset.k = key; el.hidden = false;
    const linhas = A.slots.map(sl => { const ac = a.cfg[sl]; return `<div class="slt"><span>${NOMES_SLOT[sl]}</span>${ac ? `<b>${ACESSORIOS[ac].nome}</b><button type="button" data-tirar="${sl}">Tirar</button>` : '<em>vazio</em>'}</div>`; }).join('');
    el.innerHTML = `<div class="ast">Carregada <b>${a.n}/${st.capacidade}</b> · ${nomeTipo(s.id, a.t)} · reserva ${res}</div>`
      + `<div class="ast">Dano ${Math.round(st.dano)}${st.projeteis > 1 ? '×' + st.projeteis : ''} · alcance ${Math.round(st.alcance)} m · barulho ${Math.round(st.barulho * FATOR_TIRO)} m${st.zoom > 1.3 ? ' · zoom ' + st.zoom + 'x' : ''}</div>`
      + (tipos.length > 1 ? `<button type="button" class="tipo" data-tipo="1">Próx. recarga: ${nomeTipo(s.id, a.m)}</button>` : '')
      + (linhas ? `<div class="slts">${linhas}</div>` : '<div class="ast">Sem encaixes de acessório.</div>');
  }

  // ------------------------------------------------ abrir / fechar e bloqueio dos controles
  toggle(force) {
    const want = force ?? !this.open; if (want === this.open) return;
    this.open = want; $('invPanel').hidden = !want; document.body.classList.toggle('invopen', want); // controles de jogo somem
    if (!want) { if (this.chest && this.chest.veiculo) this.g.veiculos?.fechouTela(); this.chest = null; }
    $('invPanel').classList.toggle('chest', !!this.chest); $('chestWrap').hidden = !this.chest; $('xferRow').hidden = !this.chest; this._lastTap = null;
    this.hold = false; this.pickHot = false; this._drag = null;
    if (want) { if (this.chest) this.tab = 'inv'; this.sel = -1; this.selC = 'inv'; this.moving = -1; this._block(); try { document.exitPointerLock?.(); } catch (e) {} this.setTab(this.tab); }
    else { if (!this.g.diag?.modal && this.g.running) this.g.input.enabled = true; if (!this.mobile) { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} } }
  }
  _block() {
    const i = this.g.input;
    i.enabled = false; i.attack = false; i.reload = false; i.tipoMun = false; i.jump = false; i.bomb = false; i.use = false; i.next = false; i.light = false; i.pick = -1; i.hot = -1;
    i.move.x = 0; i.move.y = 0; i.lookDX = 0; i.lookDY = 0;
    const st = $('stick'); if (st) st.style.display = 'none';
  }

  // chamado todo quadro (o relógio e o mundo continuam andando)
  update(dt, time) {
    const P = this.g.player; if (P) this.tableLoot.update(dt, P.pos.x, P.pos.z); // antes do desenho: itens criados/retirados já saem certos neste quadro
    this.world.update(time);
    if (this.open) { this._block(); return; }
    const i = this.g.input; if (i.hot >= 0) { const k = i.hot; i.hot = -1; this.activateSlot(k); }
  }

  // ------------------------------------------------ tela (HUD v2)
  // Toque simples num item = ficha (imagem grande, nome, descrição). SEGURAR (~350 ms) = seleciona (vibra de leve) e mostra
  // as ações à direita (GIRAR, USAR/EQUIPAR, ATALHO, DESCARTAR, CANCELAR). Com um item selecionado, o dedo sobre uma célula
  // mostra a prévia do contorno ancorada ali: verde = cabe, vermelho = não cabe. Soltar o dedo numa prévia verde coloca;
  // numa vermelha o item treme e aparece "Não cabe aqui". Vale também para células do baú (leva para o baú).
  // PC: arrastar com o mouse (R gira enquanto arrasta), botão direito = ações, Esc cancela.
  _buildDom() {
    const mk = (grid, cont, cols, rows) => { for (let i = 0; i < cols * rows; i++) {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'slot'; b.dataset.i = i; b.dataset.c = cont;
      b.style.cssText = `--x:${i % cols + 1};--y:${((i / cols) | 0) + 1}`; grid.appendChild(b); } };
    mk($('invGrid'), 'inv', this.inv.cols, this.inv.rows); mk($('chestGrid'), 'chest', 10, 6);
    for (let i = 0; i < 6; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'hslot'; b.dataset.h = i; b.addEventListener('click', () => this._tapHot(i)); $('hotGrid').appendChild(b); }
    for (const g of [$('invGrid'), $('chestGrid')]) this._pointer(g);
    for (const t of ['inv', 'fab', 'hab']) $('tab' + t[0].toUpperCase() + t.slice(1)).addEventListener('click', () => this.setTab(t));
    $('xOne').addEventListener('click', () => this.xfer(1));
    $('xHalf').addEventListener('click', () => this.xfer('half'));
    $('xAll').addEventListener('click', () => this.xfer('all'));
    $('invClose').addEventListener('click', () => this.toggle(false));
    $('invUse').addEventListener('click', () => { this.useSel(); this.hold = false; this.render(); });
    $('aRot').addEventListener('click', () => this.rotateHold());
    $('aHot').addEventListener('click', () => { if (this.selC !== 'inv' || this.sel < 0) return; this.pickHot = !this.pickHot; this._msg(this.pickHot ? 'Toque num espaço 1–6 dos atalhos.' : ''); this.render(); });
    $('aCancel').addEventListener('click', () => this.cancelHold());
    $('aEnc').addEventListener('click', () => this.encaixarSel());
    // ficha da arma: tirar acessório de um encaixe, trocar o tipo de munição
    $('invArma').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.tirar) this.tirarSel(b.dataset.tirar); else if (b.dataset.tipo) this.tipoSel(); });
    $('invDrop1').addEventListener('click', () => { if (this.sel >= 0 && this.drop(this.sel, false)) { if (!this.inv.slots[this.sel]) this.sel = -1; this.hold = false; this._ghostAt = null; this.render(); } }); // toda ação solta a seleção (o próximo toque não tenta colocar o item)
    $('invDropAll').addEventListener('click', () => { if (this.sel >= 0 && this.drop(this.sel, true)) { this.sel = -1; this.hold = false; this.render(); } });
    const tb = $('bInv');
    tb.addEventListener('touchstart', (e) => { e.preventDefault(); this.g.hud?.menu(false); this.toggle(); }, { passive: false });
    tb.addEventListener('click', () => { this.g.hud?.menu(false); this.toggle(); });
    addEventListener('keydown', (e) => {
      if (!this.g.running || this.g.diag?.modal) return;
      if (e.code === 'KeyI' || e.code === 'Tab') { e.preventDefault(); this.toggle(); }
      else if (e.code === 'Escape' && this.open) { if (this.hold) this.cancelHold(); else this.toggle(false); }
      else if (e.code === 'KeyR' && this.open && this.hold) { e.preventDefault(); this.rotateHold(); }
    });
  }
  // receitas da aba Fabricação (por enquanto só o baú; a estrutura aceita outras). fazer() = mesma ação de antes
  get receitas() { return [{ id: 'bau', nome: 'Baú de madeira', desc: 'Guarda até 10×6 células de itens. Fica onde você construir.', icone: 'chest',
    tool: CHEST_RECIPE.tool, consume: CHEST_RECIPE.consume, falta: () => this.g.build?.missing(), fazer: () => { this.toggle(false); this.g.build.start(); } },
    // sobrevivencia-v1: menu de construção da base (categorias e receitas ficam em sobrevivencia/base_dados.js)
    { id: 'base', nome: 'Construção da base', desc: 'Paredes, piso, telhado, escada, porta, estacas, barricadas, fogueira, gerador… (tecla B no PC).', icone: 'build',
    tool: null, consume: [], falta: () => null, fazer: () => { this.g.sobrev?.base.abrirMenu(); } },
    // parkour-v1: rasgar uma roupa em panos (limpar cacos de janela) e escada de mão (encostar em casas/prédios)
    ...(this.g.pk ? [(() => { const roupa = ROUPAS_PANO.find(id => this.inv.count(id) > 0) || ROUPAS_PANO[0];
      return { id: 'rasgar', nome: 'Rasgar roupa', desc: 'Vira 2 a 4 panos. Pano limpa os cacos de vidro da janela antes de pular (senão corta a mão).', icone: 'box',
        tool: null, consume: [[roupa, 1]], falta: () => this.inv.count(roupa) > 0 ? null : ['uma roupa (camiseta, moletom, calça, jaqueta ou luvas)'], fazer: () => { this.toggle(false); this.g.pk.rasgar(roupa); } }; })(),
      { id: 'escada_mao', nome: 'Escada de mão', desc: 'Encoste numa parede de casa ou prédio (até 8 m) e suba no telhado. Zumbi não sobe. Dá para recolher.', icone: 'build',
        tool: 'martelo', consume: [['tabua', 4], ['pregos', 8]], falta: () => { const f = []; if (!this.inv.count('martelo')) f.push('Martelo'); for (const [id, q] of [['tabua', 4], ['pregos', 8]]) if (this.inv.count(id) < q) f.push(`${ITEMS[id].name} (${this.inv.count(id)}/${q})`); return f.length ? f : null; },
        fazer: () => { this.toggle(false); this.g.pk.fabricarEscada(); } }] : [])]; }
  _renderFab() {
    const list = $('fabList'); if (!list) return; const inv = this.inv;
    const key = this.receitas.map(r => [r.tool, ...r.consume.map(c => c[0])].map(id => inv.count(id)).join(':')).join('|') + '|' + (this.g.build?.missing() || []).join();
    if (key === this._fabKey && list.firstChild) return; this._fabKey = key;
    list.innerHTML = this.receitas.map(r => { const ings = [];
      if (r.tool) { const h = inv.count(r.tool); ings.push(`<div class="ing ${h >= 1 ? 'ok' : 'falta'}">${itemIcon(r.tool)}<span>${ITEMS[r.tool].name}</span><b>${Math.min(h, 1)}/1</b><em>não é gasto</em></div>`); }
      for (const [id, q] of r.consume) { const h = inv.count(id); ings.push(`<div class="ing ${h >= q ? 'ok' : 'falta'}">${itemIcon(id)}<span>${ITEMS[id].name}</span><b>${h}/${q}</b></div>`); }
      return `<div class="pnl rcp"><div class="rpic">${icon(r.icone)}</div><h3>${r.nome}</h3><button type="button" id="${r.id === 'bau' ? 'invBuild' : 'fab_' + r.id}" data-r="${r.id}"><i data-ic="build"></i>Fabricar</button><p>${r.desc}</p><div class="ings">${ings.join('')}</div></div>`; }).join('');
    for (const el of list.querySelectorAll('[data-ic]')) el.innerHTML = icon(el.dataset.ic);
    for (const b of list.querySelectorAll('button[data-r]')) { const r = this.receitas.find(x => x.id === b.dataset.r), miss = r.falta();
      b.classList.toggle('off', !!miss); b.title = miss ? 'Faltam: ' + miss.join(', ') : 'Fabricar';
      b.addEventListener('click', () => { const m = r.falta(); if (m) { this._msg((r.id === 'bau' ? 'Para construir um baú' : 'Para ' + r.nome.toLowerCase()) + ' faltam: ' + m.join(', ') + '.', true); return; } r.fazer(); }); }
  }
  // parkour-v1: aba HABILIDADES (níveis, barra, o que cada nível dá, movimentos travados/liberados)
  _renderHab() { const el = $('habList'), pk = this.g.pk; if (!el || !pk) return; const h = htmlHabilidades(pk); if (h !== this._habHtml) { this._habHtml = h; el.innerHTML = h; } }
  setTab(t) {
    if (this.chest && t !== 'inv') { this._msg('Feche o baú para usar esta aba.'); t = 'inv'; }
    this.tab = t; this.hold = false; this.pickHot = false;
    for (const [k, id] of [['inv', 'tabInv'], ['fab', 'tabFab'], ['hab', 'tabHab']]) { $(id).classList.toggle('on', k === t); $(id).setAttribute('aria-selected', String(k === t)); }
    $('paneInv').hidden = t !== 'inv'; $('paneFab').hidden = t !== 'fab'; $('paneHab').hidden = t !== 'hab';
    this._fabKey = null; this.render();
  }
  _cont(c) { return c === 'chest' ? this.chest.container : this.inv; }
  // ---- seleção / mover
  cancelHold() { this.hold = false; this.pickHot = false; this._drag = null; this._msg(''); this.render(); }
  rotateHold() { if (!this.hold || this.sel < 0) return; const e = this._cont(this.selC).slots[this.sel]; if (!e) return;
    const [w, h] = dimsOf(e.id); if (w === h) { this._msg('Este item é quadrado: girar não muda.'); return; }
    this.holdR ^= 1; this._ghostAt = this._ghostAt || { c: this.selC, i: this.sel }; this.render(); }
  _select(c, i, hold) { // i = célula; seleciona o item que cobre a célula
    const C = this._cont(c), k = C.at(i); this.selC = c; this.sel = k; this.pickHot = false;
    this.hold = !!hold && k >= 0; this.holdR = k >= 0 && C.slots[k].r ? 1 : 0; this._ghostAt = this.hold ? { c, i: k } : null;
    if (this.hold) { try { navigator.vibrate?.(15); } catch (e) {} }
    this._msg(''); this.render();
  }
  // prévia: o item selecionado ancorado na célula (c, i) com o giro atual; ok = cabe (ou junta numa pilha igual)
  _preview(c, i) {
    if (!this.hold || this.sel < 0) return null; const src = this._cont(this.selC), e = src.slots[this.sel]; if (!e) return null;
    const dst = this._cont(c), d = ITEMS[e.id], tgt = dst.at(i);
    if (tgt >= 0 && !(c === this.selC && tgt === this.sel)) { const b = dst.slots[tgt]; if (b.id === e.id && d.stack > 1 && b.qty < d.stack) return { c, i: tgt, r: b.r ? 1 : 0, id: e.id, ok: true, junta: true }; }
    if (c === this.selC && d.cat === 'acessorio' && tgt >= 0 && tgt !== this.sel && armaDoItem(dst.slots[tgt].id)) { const w = dst.slots[tgt]; // prévia: verde se encaixa nessa arma
      return { c, i: tgt, r: w.r ? 1 : 0, id: e.id, ok: ACESSORIOS[e.id].compat.includes(armaDoItem(w.id)), encaixe: true }; }
    const ok = dst.fits(e.id, i, this.holdR, c === this.selC ? this.sel : -1, e.a);
    return { c, i, r: this.holdR, id: e.id, ok };
  }
  // tenta colocar o item selecionado na célula (c, i); devolve true se colocou
  placeAt(c, i) {
    const pv = this._preview(c, i); if (!pv) return false;
    const src = this._cont(this.selC), e = src.slots[this.sel], d = ITEMS[e.id];
    // armas-v2: acessório solto em cima de uma arma (mesmo contêiner) = encaixar
    if (c === this.selC && d.cat === 'acessorio') { const tw = src.at(i); if (tw >= 0 && tw !== this.sel && armaDoItem(src.slots[tw].id)) {
      const r = this._tx(() => encaixar(src, tw, this.sel)); if (!r.ok) { this._msg(r.motivo, true); this._nao(); return false; }
      this._msgEnc(r, src.slots[r.iw]); this.selC = c; this.sel = r.iw; this.hold = false; this._ghostAt = null; this.render(); return true; } }
    if (c === this.selC && src.at(i) === this.sel) { // tocou no próprio item: com giro novo, gira no lugar; sem giro, nada muda
      if ((e.r ? 1 : 0) === this.holdR) return false; i = this.sel; const pv2 = this._preview(c, i); if (!pv2 || !pv2.ok) { this._nao(); return false; } }
    else if (!pv.ok) { this._nao(); return false; }
    if (c !== this.selC && src === this.inv && d.weapon !== undefined && this._weaponsIn(this.inv) <= 1) { this._msg('Você precisa ficar com pelo menos uma arma.', true); this._nao(); return false; }
    let ok = false, to = i;
    if (c === this.selC) { const r = this._tx(() => src.place(this.sel, i, this.holdR)); ok = r.ok; if (r.juntou) to = pv.i; }
    else { const dst = this._cont(c); const n = this._tx(() => transferTo(src, this.sel, dst, i, this.holdR)); ok = n > 0; if (pv.junta) to = pv.i;
      if (ok) this._msg(`${n} × ${d.name} → ${dst === this.inv ? 'mochila' : 'baú'}.`); }
    if (!ok) { this._nao(); return false; }
    const C = this._cont(c); this.selC = c; this.sel = C.slots[to] ? to : C.at(to); this.hold = false; this._ghostAt = null; this.render(); return true;
  }
  _nao() { this._msg('Não cabe aqui', true); const el = this._itemEl(this.selC, this.sel); if (el) { el.classList.remove('nao'); void el.offsetWidth; el.classList.add('nao'); } }
  _itemEl(c, i) { return document.querySelector(`#${c === 'chest' ? 'chestGrid' : 'invGrid'} .it[data-a="${i}"]`); }
  _tapHot(h) {
    if ((this.hold || this.pickHot) && this.selC === 'inv' && this.sel >= 0) { const on = this.setAtalho(h, this.sel); this.pickHot = false; this.hold = false; this._msg(on ? `Atalho ${h + 1}: ${ITEMS[this.inv.slots[this.sel].id].name}.` : `Atalho ${h + 1} limpo.`); this.render(); return; }
    const k = this.hotIdx(h); if (k >= 0) { this.selC = 'inv'; this.sel = k; this.render(); }
  }
  // toque simples (sem segurar): ficha; toque duplo no mesmo item com o baú aberto = mover tudo para o outro lado
  _tapSlot(i, c = 'inv') {
    const now = performance.now(), lt = this._lastTap, k = this._cont(c).at(i);
    if (this.chest && lt && k >= 0 && lt.k === k && lt.c === c && now - lt.t < 420 && this.sel === k && this.selC === c) { this._lastTap = null; this.xfer('all'); return; }
    this._select(c, i, false); this._lastTap = this.sel >= 0 ? { k: this.sel, c, t: now } : null;
  }
  // eventos de ponteiro (toque e mouse) numa grade
  _pointer(grid) {
    const cellAt = (x, y) => { const el = document.elementFromPoint(x, y); const b = el && el.closest && el.closest('.slot'); return b ? { c: b.dataset.c, i: +b.dataset.i } : null; };
    grid.addEventListener('contextmenu', (e) => { e.preventDefault(); const b = e.target.closest('.slot'); if (b) this._select(b.dataset.c, +b.dataset.i, true); });
    grid.addEventListener('pointerdown', (e) => {
      const b = e.target.closest('.slot'); if (!b || (e.pointerType === 'mouse' && e.button !== 0)) return; e.preventDefault();
      const c = b.dataset.c, i = +b.dataset.i, D = this._drag = { id: e.pointerId, c, i, x: e.clientX, y: e.clientY, moved: false, picked: false, t0: performance.now(), ts: e.timeStamp, wasHold: this.hold, timer: 0, mouse: e.pointerType === 'mouse' };
      try { b.releasePointerCapture?.(e.pointerId); } catch (er) {} // o dedo pode passar para outras células (prévia)
      if (this.hold) { this._ghostAt = { c, i }; this.render(); return; } // já há item selecionado: mostra a prévia aqui
      if (this._cont(c).at(i) >= 0) D.timer = setTimeout(() => { if (this._drag === D && !D.moved) { D.picked = true; this._select(c, i, true); } }, 350);
    });
    addEventListener('pointermove', (e) => { const D = this._drag; if (!D || e.pointerId !== D.id || !this.open) return;
      const far = Math.hypot(e.clientX - D.x, e.clientY - D.y);
      // aparelho lento: o relógio do "segurar" pode disparar antes de o movimento do dedo ser processado; se o dedo já tinha se mexido antes dos 350 ms (tempo do evento), desfaz
      if (D.picked && !D.moved && !D.mouse && far > 8 && e.timeStamp - D.ts < 350) { D.picked = false; D.moved = true; this.hold = false; this._ghostAt = null; this.render(); return; }
      if (!this.hold && !D.moved && far > 8) { D.moved = true; clearTimeout(D.timer); if (D.mouse && this._cont(D.c).at(D.i) >= 0) { D.picked = true; this._select(D.c, D.i, true); } } // PC: arrastar
      if (this.hold) { const t = cellAt(e.clientX, e.clientY); if (t && (!this._ghostAt || t.c !== this._ghostAt.c || t.i !== this._ghostAt.i)) { D.moved = D.moved || far > 8; this._ghostAt = t; this.render(); } }
    });
    const up = (e) => { const D = this._drag; if (!D || e.pointerId !== D.id) return; clearTimeout(D.timer); this._drag = null; if (!this.open) return;
      if (e.type === 'pointercancel') { if (this.hold) this.render(); return; }
      const t = cellAt(e.clientX, e.clientY);
      if (D.wasHold) { if (t) this.placeAt(t.c, t.i); else this.render(); return; }           // item já selecionado: coloca onde soltou
      // aparelho lento (quadro longo): o relógio pode disparar o "segurar" antes de o dedo levantar ser processado; vale o tempo real do toque
      if (D.picked && !D.moved && e.timeStamp - D.ts < 300) { this._tapSlot(D.i, D.c); return; }
      if (!D.picked && !D.moved && !D.wasHold && e.timeStamp - D.ts >= 350 && this._cont(D.c).at(D.i) >= 0) { this._select(D.c, D.i, true); return; } // segurou, mas o relógio atrasou
      if (D.picked) { if (D.moved && t && (t.c !== D.c || t.i !== D.i)) this.placeAt(t.c, t.i); return; } // segurou e arrastou: coloca; segurou e soltou: fica selecionado
      if (!D.moved) this._tapSlot(D.i, D.c);                                                    // toque simples: ficha
    };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
  }
  _msg(t, bad) { const m = $('invMsg'); m.textContent = t; m.classList.toggle('bad', !!bad); clearTimeout(this._mt); if (t) this._mt = setTimeout(() => { if (m.textContent === t) m.textContent = ''; }, 2600); }
  // desenha uma grade: células (vazias) + itens por cima + prévia
  _paintGrid(gridEl, C, cont, P) {
    for (const el of gridEl.querySelectorAll('.it, .ghost')) el.remove();
    const frag = document.createDocumentFragment(), occ = C.occ(), box = (w, h) => `--bw:calc(var(--s) * ${w} + var(--gp) * ${w - 1});--bh:calc(var(--s) * ${h} + var(--gp) * ${h - 1})`;
    for (let i = 0; i < C.size; i++) { const e = C.slots[i]; if (!e) continue; const d = ITEMS[e.id], [w, h] = C.dims(e);
      const el = document.createElement('div'); el.className = `it cat-${d.cat}${e.r ? ' r1' : ''}${this.selC === cont && this.sel === i ? (this.hold ? ' hold' : ' sel') : ''}`; el.dataset.a = i; el.dataset.id = e.id;
      el.style.cssText = `--x:${i % C.cols + 1};--y:${((i / C.cols) | 0) + 1};--w:${w};--h:${h};${box(w, h)}`;
      const hk = cont === 'inv' ? this.atalhos.findIndex(a => a && (a.u ? a.u === e.uid : a.id === e.id && this.hotIdx(this.atalhos.indexOf(a)) === i)) : -1;
      el.innerHTML = `<div class="art">${itemSvg(e.id)}</div>${e.qty > 1 ? `<span class="q">${e.qty}</span>` : ''}${hk >= 0 ? `<span class="hk">${hk + 1}</span>` : ''}${cont === 'inv' && this._equipado(e) ? '<span class="eq">EQ</span>' : ''}${e.a ? `<span class="mn">${e.a.n}</span>` : ''}${d.weapon !== undefined || d.tool ? '<span class="du" title="Durabilidade: não se desgasta"><i style="width:100%"></i></span>' : ''}`;
      frag.appendChild(el); }
    const g = this._ghostAt; if (this.hold && g && g.c === cont) { const pv = this._preview(g.c, g.i);
      if (pv) { const ge = this._cont(this.selC).slots[this.sel], [w, h] = pv.encaixe ? this._cont(g.c).dims(this._cont(g.c).slots[pv.i]) : dimsOf(pv.id, pv.r, ge && ge.a), C2 = this._cont(g.c), x = pv.i % C2.cols, y = (pv.i / C2.cols) | 0;
        const el = document.createElement('div'); el.className = `ghost ${pv.ok ? 'ok' : 'bad'}${pv.r ? ' r1' : ''}`; el.dataset.ok = pv.ok ? '1' : '0';
        el.style.cssText = `--x:${x + 1};--y:${y + 1};--w:${Math.min(w, C2.cols - x)};--h:${Math.min(h, C2.rows - y)};${box(w, h)}`; el.innerHTML = `<div class="art">${itemSvg(pv.id)}</div>`; frag.appendChild(el); } }
    gridEl.appendChild(frag);
    for (const b of gridEl.children) if (b.classList.contains('slot')) { const i = +b.dataset.i, a = occ[i], e = a >= 0 && C.slots[a];
      if (cont === 'chest') b.style.display = i >= C.size ? 'none' : ''; // veiculos-v1: porta-malas (10×3) usa só parte da grade 10×6
      b.setAttribute('aria-label', e ? `${ITEMS[e.id].name}${e.qty > 1 ? ', ' + e.qty : ''}` : `Célula ${i + 1} vazia`); }
  }
  render() {
    const grid = $('invGrid'); if (!grid || !this.open && !this._forceRender) { this._dirty = true; this.g.hud?.hotbar?.(); return; }
    const P = this.g.player, pane = $('invPanel');
    pane.classList.toggle('hold', this.hold); pane.classList.toggle('pickhot', this.pickHot && this.selC === 'inv' && this.sel >= 0);
    if (this.tab === 'fab') this._renderFab();
    if (this.tab === 'hab') this._renderHab();
    const curC = this.selC === 'chest' && !this.chest ? null : this._cont(this.selC); if (this.sel >= 0 && !(curC && curC.slots[this.sel])) { this.sel = -1; this.hold = false; }
    $('invCount').textContent = `${this.inv.usedCells()}/${this.inv.size}`; $('invUsed').textContent = `${this.inv.usedCells()}/${this.inv.size}`;
    this._paintGrid(grid, this.inv, 'inv', P);
    if (this.chest) { const C = this.chest.container; $('chestLbl').textContent = this.chest.nome || (this.chest.kind === 'teste' ? 'Baú de teste' : 'Baú'); for (const b of $('chestGrid').children) if (b.classList.contains('slot')) b.hidden = +b.dataset.i >= C.size; /* sobrevivencia-v1: móvel com grade menor */ $('chestUsed').textContent = `${C.usedCells()}/${C.size}`; this._paintGrid($('chestGrid'), C, 'chest', P); }
    // atalhos 1–6
    [...$('hotGrid').children].forEach((b, i) => { const e = this.hotEntry(i), a = this.atalhos[i], d = e ? ITEMS[e.id] : a && a.id ? ITEMS[a.id] : null;
      const q = e ? (d.stack > 1 ? this.inv.count(e.id) : 1) : 0;
      b.classList.toggle('eq', !!(e && this._equipado(e))); b.classList.toggle('gone', !!(a && !e));
      const hid = e ? e.id : a && a.id;
      b.innerHTML = `<span class="n">${i + 1}</span>${hid ? itemIcon(hid) : ''}${q > 1 ? `<span class="q">${q}</span>` : ''}`;
      b.setAttribute('aria-label', `Atalho ${i + 1}: ${e ? d.name : 'vazio'}`); });
    // ficha do item
    const s = this.sel >= 0 && curC ? curC.slots[this.sel] : null, d = s && ITEMS[s.id];
    if (d) { const [aw, ah] = itemArt(s.id); $('invPic').className = 'fpic' + (Math.max(aw, ah) >= 3 ? ' long' : ''); $('invPic').innerHTML = itemSvg(s.id);
      $('invCat').innerHTML = `<i style="background:${CATS[d.cat].color}"></i>${CATS[d.cat].name} · ${dimsOf(s.id, 0, s.a)[0]}×${dimsOf(s.id, 0, s.a)[1]} células`; }
    else { $('invPic').className = 'fpic'; $('invPic').innerHTML = ''; $('invCat').textContent = ''; }
    $('invName').textContent = d ? d.name + (s.qty > 1 ? ` ×${s.qty}` : '') : 'Toque num item';
    $('invDesc').textContent = d ? (DESC[s.id] || descArma(s.id) || DESC_SV[s.id] || DESC_MIN[s.id] || '') : 'Toque: ver o item. Segure: mover, girar, usar ou descartar.';
    this._renderArma(s, d, curC);
    $('invMeta').textContent = d ? `${s.qty}${d.stack > 1 ? ' / ' + d.stack + ' por pilha' : ' (individual)'}${d.use ? ' · ' + (d.use.food ? `fome +${d.use.food}` : `vida +${d.use.hp}`) : ''}` : '';
    const dur = $('invDur'); dur.hidden = !(d && (d.weapon !== undefined || d.tool)); if (!dur.hidden) dur.innerHTML = 'Durabilidade<b><i style="width:100%"></i></b>';
    // ações (só com item SEGURADO); no baú aberto também 1 / Metade / Tudo para o item da ficha
    const inChest = this.selC === 'chest', h = this.hold && !!d, canUse = d && !inChest && (d.weapon !== undefined || !!d.use || !!d.celular);
    $('actTip').hidden = h; $('aRot').hidden = !h; $('aCancel').hidden = !h; $('aHot').hidden = !h || inChest;
    $('invUse').hidden = !h || !canUse; $('invUse').textContent = d && d.weapon !== undefined ? 'Equipar' : 'Usar';
    $('aEnc').hidden = !(h && !inChest && d.cat === 'acessorio'); $('aEnc').disabled = this._alvoEncaixe(s) < 0;
    $('invDrop1').hidden = !h || inChest || !(d && d.stack > 1 && s.qty > 1); $('invDropAll').hidden = !h || inChest;
    $('invDropAll').classList.toggle('half', !$('invDrop1').hidden); $('invDropAll').textContent = $('invDrop1').hidden ? 'Descartar' : 'Desc. tudo';
    for (const id of ['invUse', 'invDrop1', 'invDropAll', 'aRot', 'aHot']) $(id).disabled = !d;
    $('aHot').classList.toggle('pri', this.pickHot);
    if (this.chest) { $('xferRow').hidden = !d; $('xferLbl').textContent = inChest ? 'Levar para a mochila:' : (this.chest.veiculo ? `Guardar no ${this.chest.dest || 'porta-malas'}:` : 'Guardar no baú:'); $('xAll').innerHTML = inChest ? `${icon('arrl')}Tudo` : `Tudo${icon('arr')}`;
      for (const id of ['xOne', 'xHalf', 'xAll']) $(id).disabled = !d; $('xHalf').disabled = !d || s.qty < 2; $('xOne').hidden = !!(d && d.stack === 1); $('xHalf').hidden = !!(d && d.stack === 1); }
    this.g.hud?.hotbar?.();
  }
}

// armas-v2: texto das armas, acessórios e munições da fase 1 (gerado dos dados)
function descArma(id) {
  const a = ARMAS[armaDoItem(id)]; if (a) return a.desc + (a.modo === 'auto' ? ' Automática.' : '') + ' O tiro faz barulho e atrai zumbis.';
  const ac = ACESSORIOS[id]; if (ac) { const ef = [], m = ac.mult || {};
    if (m.barulho) ef.push('tiro bem mais baixo'); if (m.recuo && m.recuo < 1) ef.push('menos recuo'); if (m.dispersao && m.dispersao < 1) ef.push('mais precisão');
    if (m.dispersaoMira && m.dispersaoMira < 1) ef.push('mais precisão mirando'); if (m.clarao !== undefined && m.clarao < 1) ef.push('menos clarão'); if (ac.define.zoom) ef.push('zoom ' + ac.define.zoom + 'x');
    if (ac.capacidade) ef.push('mais balas no pente'); if (ac.porArma && Object.values(ac.porArma).some(o => o.recargaPorCartucho === 0)) ef.push('recarga de uma vez'); if (ac.luz) ef.push('ilumina'); if (ac.laser) ef.push('laser');
    if (m.alcance && m.alcance > 1) ef.push('mais alcance'); if (ac.aumentaGrade[0]) ef.push('a arma ocupa 1 célula a mais');
    return `${ef.length ? ef.join(', ').replace(/^./, c => c.toUpperCase()) + '. ' : ''}Serve em: ${armasCompativeis(id).map(x => ARMAS[x].nome).join(', ')}. Segure e solte em cima da arma (ou ENCAIXAR).`; }
  const it = ITEMS[id]; if (it && it.cat === 'municao' && it.tipo) { const usa = Object.keys(ARMAS).filter(k => itemMunicao(k === 'pistola_9' ? 'pistola' : k, it.tipo) === id).map(k => ARMAS[k].nome);
    return `${it.tipo === 'perfurante' ? 'Atravessa portas, madeira e zumbis enfileirados.' : it.tipo === 'expansiva' ? 'Mais dano no zumbi, mas quase não atravessa nada.' : 'Munição comum.'} Usada por: ${usa.join(', ')}.`; }
  return '';
}
// textos da ficha (próprios do Palhoça Z)
const DESC = { ...DESC_VEIC, // veiculos-v1
  taco: 'Taco de madeira maciça. Silencioso e não precisa de munição.',
  marreta: 'Pesada e lenta, mas derruba paredes inteiras.',
  pistola: 'Pistola de serviço, a mais comum. Equilibrada. O tiro faz barulho e atrai zumbis.',
  municao_9mm: 'Munição 9 mm comum. Usada por: Pistola 9 mm, Pistola compacta, Submetralhadora 9 mm.',
  lata_feijao: 'Feijão em lata. Mata bem a fome.',
  agua: 'Garrafa de água. Mata um pouco a fome.',
  maca: 'Maçã fresca. Mata um pouco a fome.',
  banana: 'Banana madura. Mata um pouco a fome.',
  bandagem: 'Faixa limpa para estancar ferimentos. Recupera vida.',
  dinamite: 'Explode pouco depois de jogada. Use o botão de bomba (G no PC).',
  tabua: 'Tábua de pinus. 8 tábuas + martelo = 1 baú.',
  pregos: 'Pregos de construção.',
  martelo: 'Ferramenta para fabricar baús. Não se gasta.',
  celular: 'Celular com o mapa do centro: mostra onde você está e para onde olha. Segure no mapa para marcar um lugar. Tecla M no PC.',
};
