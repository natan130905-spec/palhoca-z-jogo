// Etapa 2 — loot nas mesas das casas.
// Determinístico: semente fixa por mesa (id estável = prédio×8 + n). Itens só existem perto do jogador
// (criados a ≤ 30 m, retirados a > 45 m) e nunca vão para o save; o save guarda só o que já foi coletado.
import { ITEMS } from './items.js';
import { ARMAS, CALIBRES } from './armas_dados.js';
import { IDS_ACESSORIOS } from './acessorios.js';
import { PECAS_SEED, PECAS_SLOT, PECAS_LOOT, pecaSorteada } from './veiculos_dados.js';

export const LOOT_SEED = 0x5a17c0de;
// Etapa 3: ferramentas num sorteio separado (semente própria), numa vaga extra: o loot aprovado na v12 não muda
export const TOOL_SEED = 0x7001ba5e, TOOL_SLOT = 3;
export const TOOLS = { galpao: { martelo: 0.12 }, casa: { martelo: 0.02 } };
const NEAR = 30, FAR = 45;
// Cidade parte 3: FRUTAS (maçã, banana) num sorteio à parte (semente própria) e vagas próprias (4 e 5): lootFor e a referência v13
// não mudam. Mesa de casa (cozinha) e de comércio (mercado/bar); chance por mesa e por fruta.
export const FRUTA_SEED = 0xf7a7a5, FRUTA_SLOTS = [4, 5];
export const FRUTAS = { casa: { maca: [0.16, 1, 3], banana: [0.14, 1, 4] }, comercio: { maca: [0.3, 2, 5], banana: [0.3, 2, 6] } };

// armas-v2: armas de fogo, acessórios e munição num sorteio à parte (semente própria) e vagas próprias (6 = arma ou acessório,
// 7 = munição): lootFor/frutasFor e a referência v13 não mudam. Chance por mesa; armas longas bem raras (~0,2% das mesas de casa).
export const ARMAS_SEED = 0xa2a5f0e0, ARMAS_SLOTS = [6, 7];
// sobrevivencia-v1 (pedido "achar armas mais fácil"): só os limiares sobem (o sorteio e a ordem dos 8 números não mudam).
// Antes: casa 0,012 · comércio 0,006 · galpão 0,015 · público 0,004.
export const ARMAS_LOOT = {
  // v34 (pedido "horas procurando e não acho"): casa 0,03→0,08 · comércio 0,015→0,05 · galpão 0,045→0,15 · público 0,01→0,03; munição sobe junto
  casa: { arma: 0.08, acessorio: 0.03, municao: 0.12 },
  comercio: { arma: 0.05, acessorio: 0.03, municao: 0.1 },
  galpao: { arma: 0.15, acessorio: 0.04, municao: 0.18 },
  publico: { arma: 0.03, acessorio: 0.015, municao: 0.06 },
};
// peso de cada arma (curtas comuns; caça/escopeta raras; militares muito raras)
// sobrevivencia-v1: militares continuam raras, mas achaveis (antes casa 0,25/0,15/0,1 e galpão 0,3/0,2/0,15 → 0 em 4.489 mesas)
// v34: armas longas bem menos raras (antes casa: escopeta dupla 1,2 · bomba 0,6 · ferrolho 0,5 · submetralhadora 0,6 · carabina 0,4 · precisão 0,3)
export const PESO_ARMA = { casa: { pistola_9: 3, pistola_compacta: 2, revolver_38: 2.5, pistola_45: 1.5, escopeta_dupla: 2, escopeta_bomba: 1.5, fuzil_ferrolho: 1.2, submetralhadora: 1.2, carabina: 1, fuzil_precisao: 0.8 },
  galpao: { revolver_38: 2, pistola_9: 1.5, escopeta_dupla: 2, escopeta_bomba: 2, fuzil_ferrolho: 1.8, pistola_compacta: 1, pistola_45: 1, submetralhadora: 1.3, carabina: 1.2, fuzil_precisao: 1 } };
PESO_ARMA.comercio = PESO_ARMA.casa; PESO_ARMA.publico = PESO_ARMA.casa;
const PESO_CAL = { '9mm': 5, '38': 3, '45': 2, '12': 2.5, '556': 0.8, '762': 1 }, QTD_CAL = { '9mm': [6, 15], '38': [4, 12], '45': [4, 10], '12': [3, 8], '556': [8, 20], '762': [3, 8] };
export function armasFor(table, kind) {
  const env = envOf(kind), C = ARMAS_LOOT[env]; if (!C) return [];
  const rt = rng(hash(ARMAS_SEED, table.id)), W = table.w / 2 - 0.05, D = table.d / 2 - 0.05, gap = 0.03, out = [];
  const ocup = lootFor(table, kind).concat(frutasFor(table, kind));
  const r1 = rt(), r2 = rt(), r3 = rt(), r4 = rt(), r5 = rt(), r6 = rt(), r7 = rt(), r8 = rt(); // sempre 8 sorteios (ordem fixa)
  const pedidos = [];
  if (r1 < C.arma) { const e = Object.entries(PESO_ARMA[env]); const [id] = pickW(() => r2, e); const cap = ARMAS[id].capacidade;
    pedidos.push({ slot: ARMAS_SLOTS[0], id: id === 'pistola_9' ? 'pistola' : id, qty: 1, n: Math.floor(r3 * (cap / 2 + 1)), off: r4 }); }
  else if (r1 < C.arma + C.acessorio) pedidos.push({ slot: ARMAS_SLOTS[0], id: IDS_ACESSORIOS[Math.floor(r2 * IDS_ACESSORIOS.length)], qty: 1, off: r4 });
  if (r5 < C.municao) { const [cal] = pickW(() => r6, Object.entries(PESO_CAL)), m = CALIBRES[cal].municao, tipos = Object.keys(m);
    const tipo = r7 < 0.8 ? 'comum' : tipos[1 + Math.floor((r7 - 0.8) / 0.2 * (tipos.length - 1))] || 'comum', [a, b] = QTD_CAL[cal];
    pedidos.push({ slot: ARMAS_SLOTS[1], id: m[tipo], qty: a + Math.floor(r8 * (b - a + 1)), off: r3 }); }
  for (const q of pedidos) {
    const f = footprint(q.id), cand = CAND(W, D), o0 = Math.floor(q.off * cand.length);
    for (let c = 0; c < cand.length; c++) {
      const [u, v] = cand[(c + o0) % cand.length];
      if (Math.abs(u) + f.fx / 2 > W || Math.abs(v) + f.fz / 2 > D) continue;
      if ([...ocup, ...out].some(o => { const g = footprint(o.id); return Math.abs(o.u - u) < (g.fx + f.fx) / 2 + gap && Math.abs(o.v - v) < (g.fz + f.fz) / 2 + gap; })) continue;
      const it = { slot: q.slot, id: q.id, qty: q.qty, u, v, ry: f.rot, arma: true }; if (q.n !== undefined) it.a = { n: q.n }; out.push(it); break;
    }
  }
  return out;
}

// veiculos-v1: peças de carro / bateria / pneu / galão / sucata / caixa de ferramentas — sorteio à parte (semente própria), vaga 8.
// O loot antigo (vagas 0–7) não muda.
export function pecasFor(table, kind) {
  const env = envOf(kind), ch = PECAS_LOOT[env]; if (!ch) return [];
  const rt = rng(hash(PECAS_SEED, table.id)), r1 = rt(), r2 = rt(), r3 = rt(), r4 = rt();
  if (r1 >= ch) return [];
  const [id, qty] = pecaSorteada(r1, r2, r3); if (!ITEMS[id]) return [];
  const W = table.w / 2 - 0.05, D = table.d / 2 - 0.05, gap = 0.03, f = footprint(id), cand = CAND(W, D), o0 = Math.floor(r4 * cand.length);
  const ocup = lootFor(table, kind).concat(frutasFor(table, kind), armasFor(table, kind));
  for (let c = 0; c < cand.length; c++) { const [u, v] = cand[(c + o0) % cand.length];
    if (Math.abs(u) + f.fx / 2 > W || Math.abs(v) + f.fz / 2 > D) continue;
    if (ocup.some(o => { const g = footprint(o.id); return Math.abs(o.u - u) < (g.fx + f.fx) / 2 + gap && Math.abs(o.v - v) < (g.fz + f.fz) / 2 + gap; })) continue;
    return [{ slot: PECAS_SLOT, id, qty, u, v, ry: f.rot }]; }
  return [];
}

// ambiente de cada tipo de construção do OpenStreetMap
export function envOf(kind) {
  if (['retail', 'commercial', 'supermarket'].includes(kind)) return 'comercio';
  if (['warehouse', 'industrial'].includes(kind)) return 'galpao';
  if (['church', 'chapel', 'school', 'public', 'grandstand', 'stadium'].includes(kind)) return 'publico';
  return 'casa'; // house, yes, apartments, hotel, residential…
}
// chance de mesa vazia e itens possíveis (peso, quantidade mínima, máxima) por ambiente
export const LOOT = {
  casa: { vazia: 0.35, n: [1, 1, 2, 2, 3], itens: { lata_feijao: [30, 1, 3], agua: [24, 1, 2], bandagem: [14, 1, 2], municao_9mm: [9, 4, 12], pregos: [6, 8, 25], tabua: [4, 1, 3], taco: [5, 1, 1], pistola: [2, 1, 1], marreta: [1, 1, 1], dinamite: [1, 1, 1] } },
  comercio: { vazia: 0.30, n: [1, 2, 2, 3, 3], itens: { lata_feijao: [36, 1, 4], agua: [34, 1, 3], bandagem: [12, 1, 2], pregos: [7, 10, 30], municao_9mm: [5, 4, 10], tabua: [3, 1, 3], taco: [3, 1, 1] } },
  galpao: { vazia: 0.30, n: [1, 2, 2, 3], itens: { tabua: [30, 2, 5], pregos: [30, 15, 40], agua: [10, 1, 2], lata_feijao: [8, 1, 2], marreta: [6, 1, 1], dinamite: [5, 1, 2], taco: [5, 1, 1], municao_9mm: [6, 4, 10] } },
  publico: { vazia: 0.40, n: [1, 1, 2], itens: { agua: [34, 1, 3], bandagem: [28, 1, 3], lata_feijao: [24, 1, 2], pregos: [8, 5, 15], tabua: [6, 1, 2] } },
};

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(a, b) { let h = (a ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; }
const pickW = (r, entries) => { let tot = 0; for (const [, w] of entries) tot += w; let x = r() * tot; for (const e of entries) { x -= e[1]; if (x <= 0) return e; } return entries[entries.length - 1]; };

// pegada do item no tampo, com o lado maior ao longo do comprimento da mesa
function footprint(id) { const [sx, , sz] = ITEMS[id].size; return sx >= sz ? { fx: sx, fz: sz, rot: 0 } : { fx: sz, fz: sx, rot: Math.PI / 2 }; }

// conteúdo de uma mesa: [] (vazia) ou [{ slot, id, qty, u, v, ry }] em coordenadas locais do tampo
export function lootFor(table, kind) {
  const env = envOf(kind), out = lootMain(table, env), tools = TOOLS[env];
  if (!tools) return out;
  // sorteio independente: não consome nada do sorteio principal
  const rt = rng(hash(TOOL_SEED, table.id)), W = table.w / 2 - 0.05, D = table.d / 2 - 0.05, gap = 0.03;
  for (const [id, p] of Object.entries(tools)) {
    if (rt() >= p) continue;
    const f = footprint(id), cand = CAND(W, D), off = Math.floor(rt() * cand.length);
    for (let c = 0; c < cand.length; c++) {
      const [u, v] = cand[(c + off) % cand.length];
      if (Math.abs(u) + f.fx / 2 > W || Math.abs(v) + f.fz / 2 > D) continue;
      if (out.some(q => { const g = footprint(q.id); return Math.abs(q.u - u) < (g.fx + f.fx) / 2 + gap && Math.abs(q.v - v) < (g.fz + f.fz) / 2 + gap; })) continue;
      out.push({ slot: TOOL_SLOT, id, qty: 1, u, v, ry: f.rot, extra: true }); break;
    }
  }
  return out;
}
// frutas de uma mesa: [{ slot, id, qty, u, v, ry, fruta: true }] sem sobrepor o loot da mesa
export function frutasFor(table, kind) {
  const F = FRUTAS[envOf(kind)]; if (!F) return [];
  const rt = rng(hash(FRUTA_SEED, table.id)), W = table.w / 2 - 0.05, D = table.d / 2 - 0.05, gap = 0.03, ocup = lootFor(table, kind), out = [];
  let s = 0;
  for (const [id, [p, a, b]] of Object.entries(F)) {
    const sorte = rt(), qty = a + Math.floor(rt() * (b - a + 1)), off = rt(); if (sorte >= p) { s++; continue; }
    const f = footprint(id), cand = CAND(W, D), o0 = Math.floor(off * cand.length);
    for (let c = 0; c < cand.length; c++) {
      const [u, v] = cand[(c + o0) % cand.length];
      if (Math.abs(u) + f.fx / 2 > W || Math.abs(v) + f.fz / 2 > D) continue;
      if ([...ocup, ...out].some(q => { const g = footprint(q.id); return Math.abs(q.u - u) < (g.fx + f.fx) / 2 + gap && Math.abs(q.v - v) < (g.fz + f.fz) / 2 + gap; })) continue;
      out.push({ slot: FRUTA_SLOTS[s], id, qty, u, v, ry: f.rot + (rt() - 0.5) * 0.8, fruta: true }); break;
    }
    s++;
  }
  return out;
}
// sobrevivencia-v1 — menos itens soltos (pedido "tem item demais jogado"): filtro DETERMINÍSTICO por cima do loot pronto, com semente
// própria por (mesa, vaga). lootFor/frutasFor/armasFor e a referência v13 NÃO mudam (as vagas e o save `loot` continuam valendo); só deixa
// de criar parte das vagas. Armas e ferramentas nunca somem; munição some menos. Medido em test/sobrevivencia/node/loot_contagem.mjs.
export const ESCASSEZ_SEED = 0x5ca55e17;
export const FICA = { comum: 0.56, municao: 0.85, acessorio: 0.7 };
export function fica(table, it) {
  const d = ITEMS[it.id]; if (!d) return false;
  if (d.cat === 'arma' || d.cat === 'ferramenta') return true;
  const p = d.cat === 'municao' ? FICA.municao : d.cat === 'acessorio' ? FICA.acessorio : FICA.comum;
  return rng(hash(ESCASSEZ_SEED, table.id * 8 + it.slot))() < p;
}
// loot que aparece numa mesa (com o filtro): usado pelo TableLoot e pela quebra da mesa
export function lootMesa(table, kind) { return lootFor(table, kind).concat(frutasFor(table, kind), armasFor(table, kind)).filter(it => fica(table, it)).concat(pecasFor(table, kind)); } // integracao-5: peças de carro (veiculos-v1, vaga 8) com a chance própria, fora do filtro de escassez
const CAND = (W, D) => [[0, 0], [-W * 0.6, 0], [W * 0.6, 0], [-W * 0.55, -D * 0.5], [W * 0.55, D * 0.5], [-W * 0.55, D * 0.5], [W * 0.55, -D * 0.5], [0, -D * 0.5], [0, D * 0.5]];
// sorteio do loot aprovado na v12 (não alterar a regra: referência do mapa v2 em test/audit/fixtures/loot_v13.json)
function lootMain(table, env) {
  const L = LOOT[env], r = rng(hash(LOOT_SEED, table.id));
  if (r() < L.vazia) return [];
  const n = L.n[Math.floor(r() * L.n.length)], entries = Object.entries(L.itens).map(([id, [w, a, b]]) => [id, w, a, b]);
  const W = table.w / 2 - 0.05, D = table.d / 2 - 0.05, gap = 0.03, out = [], boxes = [];
  const cand = CAND(W, D);
  for (let k = 0; k < n; k++) {
    const [id, , a, b] = pickW(r, entries), qty = a + Math.floor(r() * (b - a + 1)), f = footprint(id);
    const off = Math.floor(r() * cand.length);
    for (let c = 0; c < cand.length; c++) {
      const [u, v] = cand[(c + off) % cand.length];
      if (Math.abs(u) + f.fx / 2 > W || Math.abs(v) + f.fz / 2 > D) continue; // dentro do tampo
      if (boxes.some(q => Math.abs(q.u - u) < (q.fx + f.fx) / 2 + gap && Math.abs(q.v - v) < (q.fz + f.fz) / 2 + gap)) continue; // sem sobrepor
      boxes.push({ u, v, fx: f.fx, fz: f.fz }); out.push({ slot: k, id, qty, u, v, ry: f.rot });
      break;
    }
  }
  return out;
}
export function toWorld(table, it) {
  const c = Math.cos(table.ry), s = Math.sin(table.ry);
  return { x: table.x + it.u * c + it.v * s, z: table.z - it.u * s + it.v * c, ry: table.ry + it.ry };
}

// liga o loot das mesas aos itens do mundo (pickups.js): cria perto, retira longe, lembra o que foi coletado
export class TableLoot {
  constructor(world, items) { this.world = world; this.items = items; this.taken = new Map(); this.live = new Map(); this.t = 0; this.enabled = true; }
  key(tid, slot) { return tid + ':' + slot; }
  isTaken(tid, slot) { return ((this.taken.get(tid) || 0) >> slot) & 1; }
  take(src) { const [tid, slot] = src.split(':').map(Number); this.taken.set(tid, (this.taken.get(tid) || 0) | (1 << slot)); this.live.delete(src); }
  toJSON() { const o = {}; for (const [k, v] of this.taken) if (v) o[k] = v; return o; }
  load(o) { this.taken.clear(); this.clearLive(); if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { const tid = +k, m = v | 0; if (Number.isFinite(tid) && m > 0) this.taken.set(tid, m & 0x1ff); } } // veiculos-v1: vaga 8 (peças)
  clearLive() { for (const it of this.live.values()) this.items.remove(it, true); this.live.clear(); }
  // chamado com frequência; faz pouco trabalho por vez
  update(dt, px, pz) {
    if (!this.enabled) return;
    this.t -= dt; if (this.t > 0) return; this.t = 0.25;
    const W = this.world;
    // retira os distantes
    for (const [k, it] of this.live) if (it.gone || Math.hypot(it.x - px, it.z - pz) > FAR) { if (!it.gone) this.items.remove(it, true); this.live.delete(k); }
    // cria os próximos (mesas dos setores vizinhos)
    const c0 = W.cellNear(px, pz);
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const cx = c0.cx + dx, cz = c0.cz + dz; if (cx < 0 || cz < 0 || cx >= W.NX || cz >= W.NZ) continue;
      const c = W.cells[cz * W.NX + cx]; W._cellTables(c); // garante as mesas do setor (já geradas = sem custo)
      for (const t of c.tables) {
        if (Math.hypot(t.x - px, t.z - pz) > NEAR) continue;
        const kd = W.buildings[t.b].kind;
        for (const it of lootMesa(t, kd)) {
          const k = this.key(t.id, it.slot); if (this.live.has(k) || this.isTaken(t.id, it.slot)) continue;
          const p = toWorld(t, it);
          const o = this.items.spawnFixed(it.id, it.qty, p.x, t.top, p.z, p.ry, ITEMS[it.id].stack === 1 ? `L${t.id}_${it.slot}` : undefined, k, it.a);
          if (o) this.live.set(k, o);
        }
      }
    }
  }
}
