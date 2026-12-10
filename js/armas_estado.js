// Armas fase 2 (branch armas-v2): ligação das armas de fogo da fase 1 com o inventário em grade. Lógica pura (sem three.js, sem DOM):
// estado salvo de cada arma no item da grade, tamanho da arma montada, encaixar/tirar acessório e tipo de munição escolhido.
// Estado da arma no item = e.a = { cfg: {slot: acessório}, n: balas carregadas, t: tipo carregado, m: tipo escolhido para a próxima recarga }.
// O item da Pistola 9 mm continua com o id antigo 'pistola' (saves e atalhos antigos continuam valendo); as outras usam o id da arma.
import { ARMAS, CALIBRES, ITENS_ARMAS, ITENS_MUNICAO } from './armas_dados.js';
import { ACESSORIOS, SLOTS, validarConfig, statusFinal, slotPara, municaoDaArma } from './acessorios.js';

export const ARMA_ITEM = Object.fromEntries(Object.keys(ARMAS).map(id => [id, id === 'pistola_9' ? 'pistola' : id])); // arma → id do item
export const ITEM_ALIAS = { pistola_9: 'pistola' }; // ids que viram outro ao carregar
export const armaDoItem = (itemId) => itemId === 'pistola' ? 'pistola_9' : (ARMAS[itemId] ? itemId : null);
export const TIPOS_DO_CALIBRE = (armaId) => Object.keys(CALIBRES[ARMAS[armaId].calibre].municao);
export { ITENS_ARMAS, ITENS_MUNICAO };

// estado válido (corrige o que vier estragado do save: acessório incompatível sai, balas acima da capacidade ficam na capacidade)
// sobra = acessórios que não valiam (o chamador devolve como item) — nada some
export function normArma(itemId, a) {
  const id = armaDoItem(itemId); if (!id) return { a: undefined, sobra: [] };
  const cfg = {}, sobra = [], tipos = TIPOS_DO_CALIBRE(id);
  const src = a && typeof a === 'object' && a.cfg && typeof a.cfg === 'object' ? a.cfg : {};
  for (const s of SLOTS) { const v = src[s]; if (!v) continue;
    if (ACESSORIOS[v] && validarConfig(id, { ...cfg, [s]: v }).ok) cfg[s] = v; else if (ACESSORIOS[v]) sobra.push(v); }
  const t = a && tipos.includes(a.t) ? a.t : 'comum', m = a && tipos.includes(a.m) ? a.m : t;
  const cap = statusFinal(id, { ...cfg, municao: t }).capacidade;
  let n = Math.max(0, Math.floor(+(a && a.n) || 0)); const excesso = Math.max(0, n - cap); n = Math.min(n, cap);
  const out = { cfg, n, t, m };
  // maos-v24: desgaste (g 0…1: gasta com os tiros; enferrujada = alto) e engasgo pendente (eng) — só gravados quando existem
  if (a && +a.g > 0) out.g = Math.min(1, +a.g); if (a && a.eng) out.eng = 1;
  return { a: out, sobra, excesso, itemExcesso: excesso ? CALIBRES[ARMAS[id].calibre].municao[t] : null };
}
// tamanho na grade (deitado): base da fase 1 + silenciador alarga (aumentaGrade)
export function gradeArma(itemId, a) {
  const id = armaDoItem(itemId); if (!id) return null; const g = [...ARMAS[id].grade];
  const cfg = a && a.cfg; if (cfg) for (const s of SLOTS) { const ac = ACESSORIOS[cfg[s]]; if (ac) { g[0] += ac.aumentaGrade[0]; g[1] += ac.aumentaGrade[1]; } }
  return g;
}
export function statusDoItem(e) { const id = armaDoItem(e.id); if (!id) return null; const a = e.a || normArma(e.id).a; return statusFinal(id, { ...a.cfg, municao: a.m || a.t }); }
export function statusCarregado(e) { const id = armaDoItem(e.id); if (!id) return null; const a = e.a || normArma(e.id).a; return statusFinal(id, { ...a.cfg, municao: a.t }); }
export function itemMunicao(itemId, tipo) { const id = armaDoItem(itemId); return id ? (municaoDaArma(id)[tipo] || null) : null; }
export function nomeTipo(itemId, tipo) { const it = ITENS_MUNICAO[itemMunicao(itemId, tipo)]; return it ? it.name : tipo; }

// ---------------------------------------------------------------- encaixar / tirar (no contêiner da grade)
// Encaixa o acessório (âncora ia) na arma (âncora iw) do mesmo contêiner C. Se o slot já tinha um acessório, ele volta para a grade.
// A arma pode crescer (silenciador): precisa caber no lugar dela (ou em outro lugar livre). Nada muda se não der. Devolve { ok, motivo }.
export function encaixar(C, iw, ia) {
  const w = C.slots[iw], ac = C.slots[ia];
  if (!w || !ac || !armaDoItem(w.id) || !ACESSORIOS[ac.id]) return { ok: false, motivo: 'Escolha uma arma e um acessório.' };
  const arma = armaDoItem(w.id), A = ACESSORIOS[ac.id];
  if (!A.compat.includes(arma)) return { ok: false, motivo: `${A.nome} não serve na ${ARMAS[arma].nome}.` };
  const a0 = w.a || normArma(w.id).a, slot = slotPara(arma, ac.id, a0.cfg);
  if (!slot) return { ok: false, motivo: `${ARMAS[arma].nome} não tem encaixe para ${A.nome}.` };
  const velho = a0.cfg[slot] || null;
  const a1 = { ...a0, cfg: { ...a0.cfg, [slot]: ac.id } };
  // simula: tira acessório e arma, põe a arma montada (mesmo lugar ou outro), depois o acessório velho
  const snap = C.slots.map(s => s && { ...s }), rev = C.rev;
  const desfaz = () => { for (let i = 0; i < C.size; i++) C.slots[i] = snap[i]; C.rev = rev; };
  C.slots[ia] = null; const wr = w.r ? 1 : 0; C.slots[iw] = null;
  let lugar = [iw, wr];
  if (!C.fits(w.id, iw, wr, -1, a1)) { lugar = null; for (const r of [wr, 1 - wr]) { for (let c = 0; c < C.size && !lugar; c++) if (C.fits(w.id, c, r, -1, a1)) lugar = [c, r]; if (lugar) break; } }
  if (!lugar) { desfaz(); return { ok: false, motivo: 'A arma montada não cabe na mochila.' }; }
  const nw = { ...w, a: a1 }; if (lugar[1]) nw.r = 1; else delete nw.r; C.slots[lugar[0]] = nw;
  let devolvido = null;
  if (velho) { const o = C.occ(), sp = C._spot(o, velho); if (!sp) { desfaz(); return { ok: false, motivo: 'Sem espaço para o acessório que estava na arma.' }; }
    C.slots[sp[0]] = C._entry(velho, 1, sp[1], C._uid()); devolvido = velho; }
  // pente menor (trocou estendido por outro): balas que não cabem voltam como item
  const sobra = ajustarCarregado(C, lugar[0]);
  if (sobra === false) { desfaz(); return { ok: false, motivo: 'Sem espaço para as balas que sobram do pente.' }; }
  C._changed('encaixar');
  return { ok: true, slot, devolvido, iw: lugar[0] };
}
// tira o acessório do slot e devolve à grade (precisa de lugar)
export function tirar(C, iw, slot) {
  const w = C.slots[iw]; if (!w || !armaDoItem(w.id)) return { ok: false, motivo: 'Escolha uma arma.' };
  const a0 = w.a || normArma(w.id).a, ac = a0.cfg[slot]; if (!ac) return { ok: false, motivo: 'Encaixe vazio.' };
  const snap = C.slots.map(s => s && { ...s }), rev = C.rev;
  const desfaz = () => { for (let i = 0; i < C.size; i++) C.slots[i] = snap[i]; C.rev = rev; };
  const cfg = { ...a0.cfg }; delete cfg[slot]; C.slots[iw] = { ...w, a: { ...a0, cfg } };
  const sp = C._spot(C.occ(), ac); if (!sp) { desfaz(); return { ok: false, motivo: 'Sem espaço na mochila para o acessório.' }; }
  C.slots[sp[0]] = C._entry(ac, 1, sp[1], C._uid());
  if (ajustarCarregado(C, iw) === false) { desfaz(); return { ok: false, motivo: 'Sem espaço para as balas que sobram do pente.' }; }
  C._changed('tirar');
  return { ok: true, ac };
}
// balas carregadas acima da capacidade nova voltam para a grade como munição; false se não couberem (o chamador desfaz)
function ajustarCarregado(C, iw) {
  const w = C.slots[iw], id = armaDoItem(w.id), a = w.a, cap = statusFinal(id, { ...a.cfg, municao: a.t }).capacidade;
  if (a.n <= cap) return 0;
  const sobra = a.n - cap, it = itemMunicao(w.id, a.t);
  if (C.room(it) < sobra) return false;
  w.a = { ...a, n: cap }; C.addSilencioso(it, sobra);
  return sobra;
}
// próximo tipo de munição (só os que existem no calibre); a troca vale na próxima recarga
export function proximoTipo(itemId, atual) { const t = TIPOS_DO_CALIBRE(armaDoItem(itemId)); return t[(t.indexOf(atual) + 1) % t.length]; }
