// Contêiner de itens genérico (inventário do jogador, baús; equipamentos e outros jogadores no futuro).
// Toda alteração passa por métodos que validam e devolvem o resultado — nunca se cria item do nada.
// HUD v2 (2026-12-07, mudança de mecânica autorizada pelo responsável): o contêiner é uma GRADE de células.
// Cada item ocupa w×h células (ITEMS[id].grid, deitado) e pode estar girado 90° (r = 1 → h×w). slots[i] guarda o item
// cuja célula de cima à esquerda (âncora) é i; as outras células que ele cobre ficam null em slots e ocupadas na grade.
// Empilháveis continuam empilhando dentro do mesmo item, com os mesmos limites (stack).
import { ITEMS, newUid } from './items.js';
import { gradeArma, normArma, ITEM_ALIAS } from './armas_estado.js';

// a = estado da arma de fogo (armas-v2): a arma montada com silenciador ocupa mais células
export const dimsOf = (id, r = 0, a) => { const g = (a && ITEMS[id] && ITEMS[id].arma && gradeArma(id, a)) || (ITEMS[id] && ITEMS[id].grid) || [1, 1]; return r ? [g[1], g[0]] : [g[0], g[1]]; };

export class ItemContainer {
  // grid: { cols, rows }. Sem grid (compatível com o código antigo): size células numa linha de 10.
  constructor(id, grid) {
    if (typeof grid === 'number') grid = { cols: Math.min(10, grid), rows: Math.ceil(grid / Math.min(10, grid)) };
    this.id = id; this.cols = grid.cols; this.rows = grid.rows; this.size = this.cols * this.rows;
    this.slots = new Array(this.size).fill(null); // cada âncora: null ou { id, qty, uid?, r? }
    this.listeners = []; this.rev = 0; this.overflow = [];
  }
  onChange(fn) { this.listeners.push(fn); }
  _changed(why) { this.rev++; for (const fn of this.listeners) fn(this, why); }

  def(id) { return ITEMS[id]; }
  dims(s) { return dimsOf(s.id, s.r, s.a); }
  _uid() { return newUid(); }
  count(id) { let n = 0; for (const s of this.slots) if (s && s.id === id) n += s.qty; return n; }
  used() { return this.slots.filter(Boolean).length; }   // quantos itens (pilhas) há
  usedCells() { const o = this.occ(); let n = 0; for (const v of o) if (v >= 0) n++; return n; }
  // grade de ocupação: para cada célula, a âncora do item que a cobre (ou -1). ignore = âncora a desconsiderar.
  occ(ignore = -1) {
    const o = new Array(this.size).fill(-1), C = this.cols;
    for (let i = 0; i < this.size; i++) { const s = this.slots[i]; if (!s || i === ignore) continue;
      const [w, h] = this.dims(s), x0 = i % C, y0 = (i / C) | 0;
      for (let y = y0; y < Math.min(this.rows, y0 + h); y++) for (let x = x0; x < Math.min(C, x0 + w); x++) o[y * C + x] = i; }
    return o;
  }
  firstEmpty() { return this.occ().indexOf(-1); } // primeira célula livre (qualquer)
  at(cell) { const a = this.occ()[cell]; return a >= 0 ? a : -1; } // âncora do item que cobre a célula
  // cabe um item w×h com âncora na célula? (dentro da borda e sem outro item)
  _fitsOcc(o, cell, w, h) {
    const C = this.cols, x0 = cell % C, y0 = (cell / C) | 0;
    if (cell < 0 || cell >= this.size || x0 + w > C || y0 + h > this.rows) return false;
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) if (o[y * C + x] >= 0) return false;
    return true;
  }
  fits(id, cell, r = 0, ignore = -1, a) { const [w, h] = dimsOf(id, r, a); return this._fitsOcc(this.occ(ignore), cell, w, h); }
  // primeiro lugar livre (linha por linha), deitado e depois girado se precisar
  _spot(o, id, a) { const g = dimsOf(id, 0, a), rs = g[0] === g[1] ? [0] : [0, 1];
    for (let c = 0; c < this.size; c++) for (const r of rs) { const [w, h] = dimsOf(id, r, a); if (this._fitsOcc(o, c, w, h)) return [c, r]; }
    return null; }
  _mark(o, c, id, r, a) { const [w, h] = dimsOf(id, r, a), C = this.cols, x0 = c % C, y0 = (c / C) | 0; for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) o[y * C + x] = c; }
  // quantas unidades de "id" ainda cabem (pilhas abertas + lugares livres, simulando a arrumação automática)
  room(id, a) {
    const d = ITEMS[id]; if (!d) return 0;
    let r = 0;
    if (d.stack > 1) for (const s of this.slots) if (s && s.id === id) r += Math.max(0, d.stack - s.qty);
    const o = this.occ(); let sp;
    for (let k = 0; k < this.size && (sp = this._spot(o, id, a)); k++) { this._mark(o, sp[0], id, sp[1], a); r += d.stack; }
    return r;
  }
  // adiciona até "qty"; completa pilhas abertas e depois procura sozinho o primeiro lugar onde cabe (girando se
  // precisar). Devolve quantas unidades entraram (o resto continua com quem chamou).
  addSilencioso(id, qty) { return this.add(id, qty, {}, true); }
  add(id, qty = 1, meta = {}, mudo) {
    const d = ITEMS[id]; qty = Math.floor(qty);
    if (!d || !(qty > 0)) return 0;
    let left = qty;
    if (d.stack > 1) for (const s of this.slots) { if (left <= 0) break; if (s && s.id === id && s.qty < d.stack) { const k = Math.min(left, d.stack - s.qty); s.qty += k; left -= k; } }
    const o = this.occ(), a = d.stack === 1 && d.arma ? normArma(id, qty === 1 ? meta.a : undefined).a : undefined;
    while (left > 0) {
      const sp = this._spot(o, id, a); if (!sp) break;
      const k = d.stack === 1 ? 1 : Math.min(left, d.stack);
      this.slots[sp[0]] = this._entry(id, k, sp[1], d.stack === 1 ? ((qty === 1 && meta.uid) || newUid()) : null, a && { ...a, cfg: { ...a.cfg } });
      this._mark(o, sp[0], id, sp[1], a); left -= k;
    }
    const added = qty - left;
    if (added && !mudo) this._changed('add');
    return added;
  }
  _entry(id, qty, r, uid, a) { const e = { id, qty }; if (uid) e.uid = uid; if (r) e.r = 1; if (a) e.a = a; return e; }
  // coloca um item (vindo de fora: outro contêiner) com âncora e giro escolhidos; false se não cabe
  putAt(cell, item, r = 0) {
    const d = ITEMS[item.id]; if (!d || !(item.qty > 0) || item.qty > d.stack) return false;
    const a = d.arma ? normArma(item.id, item.a).a : undefined;
    if (!this.fits(item.id, cell, r, -1, a)) return false;
    this.slots[cell] = this._entry(item.id, item.qty, r, d.stack === 1 ? (item.uid || newUid()) : null, a);
    this._changed('put'); return true;
  }
  // tira "qty" de um item (pela âncora); devolve o que saiu ({ id, qty, uid }) ou null
  removeAt(i, qty) {
    const s = this.slots[i]; if (!s) return null;
    const k = Math.max(1, Math.min(s.qty, Math.floor(qty ?? s.qty)));
    const out = { id: s.id, qty: k }; if (s.uid) out.uid = s.uid; if (s.a) out.a = s.a;
    s.qty -= k; if (s.qty <= 0) this.slots[i] = null;
    this._changed('remove');
    return out;
  }
  // consome "qty" unidades de um tipo (ex.: munição ao atirar); devolve quantas saíram
  take(id, qty = 1) {
    let left = Math.floor(qty);
    for (let i = this.size - 1; i >= 0 && left > 0; i--) { const s = this.slots[i]; if (s && s.id === id) { const k = Math.min(left, s.qty); s.qty -= k; left -= k; if (!s.qty) this.slots[i] = null; } }
    const taken = Math.floor(qty) - left;
    if (taken) this._changed('take');
    return taken;
  }
  // move um item dentro do contêiner para a célula "to" (âncora), com giro r (padrão: o atual).
  // Se a célula tem um item igual empilhável, junta (respeitando o limite). Não cabe = nada muda.
  // Devolve { ok, motivo, juntou }.
  place(from, to, r) {
    const a = this.slots[from]; if (!a || to < 0 || to >= this.size) return { ok: false, motivo: 'fora' };
    r = r === undefined ? (a.r ? 1 : 0) : (r ? 1 : 0);
    const d = ITEMS[a.id], tgt = this.at(to);
    if (tgt >= 0 && tgt !== from) { const b = this.slots[tgt];
      if (b.id === a.id && d.stack > 1 && b.qty < d.stack) { const k = Math.min(a.qty, d.stack - b.qty); b.qty += k; a.qty -= k; if (!a.qty) this.slots[from] = null; this._changed('move'); return { ok: true, juntou: k }; } }
    if (!this.fits(a.id, to, r, from, a.a)) return { ok: false, motivo: 'nao_cabe' }; // ocupado ou passa da borda
    this.slots[from] = null; if (r) a.r = 1; else delete a.r; this.slots[to] = a;
    this._changed('move'); return { ok: true };
  }
  // compatível com o código antigo: mover sem girar (junta pilhas iguais)
  move(from, to) { if (from === to) return false; return this.place(from, to).ok; }
  clear() { this.slots.fill(null); this._changed('clear'); }

  // ---------------------------------------------- salvar / carregar (com validação: nada inválido entra)
  toJSON() { return { id: this.id, g: 2, cols: this.cols, rows: this.rows, slots: this.slots.map(s => s && { ...s }) }; }
  // Formato novo (g: 2, mesma grade): cada item volta à sua âncora e giro se couber. Formato antigo (sem grade, saves
  // de antes da HUD v2) ou grade de outro tamanho: os itens são arrumados sozinhos (maiores primeiro). O que não couber
  // fica em this.overflow ([{ id, qty, uid? }]) para quem carregou pôr no chão — nada se perde.
  load(json) {
    this.slots.fill(null); this.overflow = [];
    const seen = new Set(), arr = Array.isArray(json?.slots) ? json.slots : [];
    const same = json && json.g === 2 && json.cols === this.cols && json.rows === this.rows;
    const ok = [];
    const extra = []; // armas-v2: acessório inválido que estava numa arma e balas acima da capacidade voltam como itens (nada some)
    for (let i = 0; i < arr.length; i++) {
      const s0 = arr[i]; const s = s0 && ITEM_ALIAS[s0.id] ? { ...s0, id: ITEM_ALIAS[s0.id] } : s0; const d = s && ITEMS[s.id]; if (!d) continue;
      const qty = Math.min(d.stack, Math.floor(+s.qty || 0)); if (qty < 1) continue;
      let uid = null; if (d.stack === 1) { uid = typeof s.uid === 'string' && !seen.has(s.uid) ? s.uid : newUid(); seen.add(uid); }
      let a; if (d.arma) { const N = normArma(s.id, s.a); a = N.a; for (const x of N.sobra) extra.push({ i: 1e6 + extra.length, id: x, qty: 1, uid: newUid(), r: 0 }); if (N.excesso) extra.push({ i: 1e6 + extra.length, id: N.itemExcesso, qty: N.excesso, uid: null, r: 0 }); }
      ok.push({ i, id: s.id, qty, uid, r: s.r ? 1 : 0, a });
    }
    ok.push(...extra);
    const rest = [];
    if (same) { const o = this.occ(); for (const e of ok) { const [w, h] = dimsOf(e.id, e.r, e.a);
      if (e.i < this.size && this._fitsOcc(o, e.i, w, h)) { this.slots[e.i] = this._entry(e.id, e.qty, e.r, e.uid, e.a); this._mark(o, e.i, e.id, e.r, e.a); } else rest.push(e); } }
    else rest.push(...ok.map(e => ({ ...e, r: 0 })).sort((a, b) => { const A = dimsOf(a.id, 0, a.a), B = dimsOf(b.id, 0, b.a); return B[0] * B[1] - A[0] * A[1] || a.i - b.i; }));
    const o = this.occ();
    for (const e of rest) { const sp = this._spot(o, e.id, e.a);
      if (sp) { this.slots[sp[0]] = this._entry(e.id, e.qty, sp[1], e.uid, e.a); this._mark(o, sp[0], e.id, sp[1], e.a); }
      else { const x = { id: e.id, qty: e.qty }; if (e.uid) x.uid = e.uid; if (e.a) x.a = e.a; this.overflow.push(x); } }
    this._changed('load');
    return this.overflow;
  }
}

// transferência entre contêineres (baús / outro jogador no futuro): só sai da origem o que cabe no destino
export function transfer(src, slot, dst, qty) {
  const s = src.slots[slot]; if (!s) return 0;
  const k = Math.min(Math.floor(qty), s.qty, dst.room(s.id, s.a)); if (!(k > 0)) return 0;
  const got = src.removeAt(slot, k); if (!got) return 0;
  const added = dst.add(got.id, got.qty, { uid: got.uid, a: got.a });
  if (added < got.qty) src.add(got.id, got.qty - added, { uid: got.uid, a: got.a }); // não deve acontecer (room conferiu)
  return added;
}
// arrastar de um contêiner para uma célula do outro (item inteiro, mantém uid). Se a célula tem pilha igual, junta o que
// couber. Devolve quantas unidades foram.
export function transferTo(src, slot, dst, cell, r = 0) {
  const s = src.slots[slot]; if (!s || cell < 0 || cell >= dst.size) return 0;
  const d = ITEMS[s.id], tgt = dst.at(cell);
  if (tgt >= 0) { const b = dst.slots[tgt]; if (b.id !== s.id || d.stack === 1 || b.qty >= d.stack) return 0;
    const k = Math.min(s.qty, d.stack - b.qty); const got = src.removeAt(slot, k); b.qty += got.qty; dst._changed('add'); return got.qty; }
  if (!dst.fits(s.id, cell, r, -1, s.a)) return 0;
  const item = { id: s.id, qty: s.qty, uid: s.uid, a: s.a };
  src.slots[slot] = null; src._changed('remove');
  dst.putAt(cell, item, r); return item.qty;
}
