// mineracao-v1: aba FABRICAÇÃO nova (pedido: "não tem nenhum desenho mostrando o que é cada coisa… melhore isso e deixe mais interativo").
// - Abas de categoria com ícone (Base, Estrutura, Defesa, Fogo, Móveis, Materiais, Ferramentas).
// - Grade de receitas com desenho: itens = o desenho da mochila (icons.js); peças da base = miniatura 3D tirada do próprio modelo
//   (base.geoTipo, 1 render pequeno por peça, guardado); selo verde (dá para fazer), vermelho (falta) ou cadeado (falta fogo/forno).
// - Painel da receita escolhida: prévia grande (peça girando: 12 quadros renderizados uma vez; item: desenho com balanço 3D em CSS),
//   ingredientes com desenho e tem/precisa (verde/vermelho), estação exigida, botão SEGURAR PARA FAZER (barra enche; soltar cancela)
//   e retorno (som, vibração curta, brilho e "+N item" subindo).
// - Contratos antigos mantidos (testes i1/i2): o baú é a receita aberta por padrão e o botão dele é #invBuild (um toque, classe 'off'
//   quando falta algo, mensagem "Para construir um baú faltam: …", entra no modo de construir).
// Endereço com ?fab=0 volta à tela antiga (fotos de antes/depois).
import * as THREE from 'three';
import { ITEMS } from '../items.js';
import { icon, itemSvg } from '../icons.js';
import { PECAS, IDS_PECAS, CATS_BASE, falta as faltaPeca } from '../sobrevivencia/base_dados.js';
import { RECEITAS_MIN, faltaReceita, fazerReceita, faltaEstacao } from './receitas_min.js';

const $ = (id) => document.getElementById(id);
// ícones das abas (traço, 24×24, mesmo estilo dos ícones do HUD)
const IC = {
  base: '<path d="M4 20V10l8-6 8 6v10" fill="none" stroke="currentColor" stroke-width="2"/><rect x="9" y="13" width="6" height="7" fill="currentColor" opacity=".55"/>',
  estrutura: '<path d="M3 20h18M5 20V8h14v12M5 12h14M5 16h14M9 8v4M15 8v4M12 12v4M8 16v4M16 16v4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  defesa: '<path d="M3 19l4-11M9 19l3-13M15 19l3-12M21 19l-2-9M2 15h20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  fogo: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-6 2 1 2 3 2 3s1-3 1-7z" fill="currentColor" opacity=".85"/><path d="M5 21h14" stroke="currentColor" stroke-width="2"/>',
  moveis: '<path d="M3 11h18M5 11v8M19 11v8M3 8h18v3H3z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 15h8" stroke="currentColor" stroke-width="2"/>',
  materiais: '<path d="M3 18h7v-4H3zM11 18h7v-4h-7zM7 13h7V9H7zM15 13h6V9h-6z" fill="currentColor" opacity=".8"/><path d="M2 20h20" stroke="currentColor" stroke-width="1.6"/>',
  ferramentas: '<path d="M4 6c4-3 10-3 16 1-5-1-8-1-10 1zM10 8l-6 13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M15 21l4-9 3 1-4 9z" fill="currentColor" opacity=".7"/>',
  cadeado: '<rect x="5" y="10" width="14" height="11" rx="1" fill="currentColor"/><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.2"/>',
  ok: '<path d="M5 12l5 5 9-10" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>',
  martelo: '<path d="M4 9l6-5 4 4-6 5zM10 11l9 9" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
};
const ic = (k, cls = 'fi') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${IC[k] || ''}</svg>`;
const CATS = [['base', 'Base'], ['estrutura', CATS_BASE.estrutura], ['defesa', CATS_BASE.defesa], ['fogo', 'Fogo'], ['moveis', CATS_BASE.moveis], ['materiais', 'Materiais'], ['ferramentas', 'Ferramentas']];
const SEGURAR = 0.65; // s segurando para fabricar um item
const nomeItem = (id) => (ITEMS[id] || { name: id }).name;

const CSS = `
#fabList.f2 { width: 100%; height: 100%; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) minmax(250px, 34%); grid-template-rows: auto minmax(0, 1fr); gap: 6px 8px; }
#paneFab.f2p { display: block; overflow: hidden; }
.f2 .ftabs { display: flex; gap: 3px; overflow-x: auto; scrollbar-width: none; }
.f2 .ftabs::-webkit-scrollbar { display: none; }
.f2 .ftab { flex: 1 0 auto; min-width: 62px; min-height: 46px; display: grid; justify-items: center; align-content: center; gap: 1px; padding: 3px 6px; font: inherit; font-size: 10.5px; font-weight: 600; letter-spacing: .08em;
  text-transform: uppercase; color: #a7a290; background: #191b16; border: 0; border-radius: 2px; box-shadow: inset 0 0 0 1px rgba(233,228,212,.09); cursor: pointer; touch-action: manipulation; position: relative; }
.f2 .ftab .fi { width: 22px; height: 22px; }
.f2 .ftab.on { color: #f2ecd9; background: #2a2616; box-shadow: inset 0 -3px 0 var(--amb), inset 0 0 0 1px rgba(232,185,35,.4); }
.f2 .ftab .nb { position: absolute; top: 2px; right: 3px; min-width: 15px; height: 15px; padding: 0 3px; font-size: 10px; line-height: 15px; border-radius: 2px; background: #2f5b33; color: #cff5d4; letter-spacing: 0; }
.f2 .fgrid { min-height: 0; overflow-y: auto; display: grid; grid-template-columns: repeat(auto-fill, minmax(86px, 1fr)); grid-auto-rows: 96px; gap: 5px; padding: 1px 2px 6px 1px; align-content: start; }
.f2 .rt { position: relative; display: grid; grid-template-rows: 1fr auto; justify-items: center; padding: 4px 3px 5px; font: inherit; color: #ddd6c0; cursor: pointer; touch-action: manipulation; border: 0; border-radius: 2px;
  background: linear-gradient(#22241e, #171914); box-shadow: inset 0 0 0 1px rgba(233,228,212,.10), inset 0 -18px 24px rgba(0,0,0,.25); overflow: hidden; }
.f2 .rt::before { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(115deg, rgba(255,255,255,.018) 0 2px, transparent 2px 9px); pointer-events: none; }
.f2 .rt .pic { width: 100%; height: 100%; min-height: 0; display: grid; place-items: center; }
.f2 .rt .pic svg { width: 56px; height: 52px; filter: drop-shadow(0 2px 2px rgba(0,0,0,.6)); }
.f2 .rt .pic img { width: 64px; height: 64px; object-fit: contain; filter: drop-shadow(0 2px 2px rgba(0,0,0,.6)); }
.f2 .rt .nm { font-size: 10.5px; font-weight: 600; letter-spacing: .05em; text-transform: uppercase; line-height: 1.1; text-align: center; max-width: 100%; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.f2 .rt .st { position: absolute; top: 3px; right: 3px; left: auto; width: 17px; height: 17px; display: grid; font-style: normal; line-height: 1; place-items: center; border-radius: 2px; grid-template-columns: none; gap: 0; }
.f2 .rt .st .fi { width: 13px; height: 13px; }
.f2 .rt.pode .st { background: #2f7d3e; color: #e6ffe9; }
.f2 .rt.falta .st { background: #7a2a22; color: #ffd9d3; font-size: 10px; font-weight: 700; width: auto; min-width: 17px; padding: 0 3px; }
.f2 .rt.tranca { color: #8a8574; } .f2 .rt.tranca .pic { filter: grayscale(1) brightness(.62); }
.f2 .rt.tranca .st { background: #3a3a34; color: #d9d2bd; }
.f2 .rt.on { box-shadow: inset 0 0 0 2px var(--amb), 0 0 0 1px rgba(0,0,0,.6); background: linear-gradient(#2f2b1a, #1b1a12); }
.f2 .rt.feito { animation: fRt .55s ease-out; }
@keyframes fRt { 0% { box-shadow: inset 0 0 0 2px #9fe3ae, 0 0 22px rgba(79,209,106,.65); } 100% { box-shadow: inset 0 0 0 2px var(--amb); } }
.f2 .fdet { grid-row: 1 / span 2; grid-column: 2; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(70px, 1fr) auto auto auto auto auto; gap: 5px; padding: 7px 8px 8px; border-radius: 2px;
  background: linear-gradient(180deg, #23251f, #141511); box-shadow: inset 0 0 0 1px rgba(233,228,212,.12); position: relative; overflow: hidden; }
.f2 .prev { position: relative; min-height: 0; display: grid; place-items: center; border-radius: 2px; overflow: hidden;
  background: radial-gradient(ellipse at 50% 62%, rgba(232,185,35,.17), rgba(0,0,0,0) 62%), repeating-linear-gradient(0deg, rgba(255,255,255,.025) 0 1px, transparent 1px 7px), #0f100d; perspective: 360px; }
.f2 .prev img { position: absolute; left: 4%; top: 3%; width: 92%; height: 94%; object-fit: contain; filter: drop-shadow(0 5px 5px rgba(0,0,0,.7)); }
.f2 .prev svg.big { position: absolute; left: 12%; top: 7%; width: 76%; height: 86%; filter: drop-shadow(0 5px 4px rgba(0,0,0,.75)); animation: fBal 3.2s ease-in-out infinite; transform-style: preserve-3d; }
@keyframes fBal { 0%, 100% { transform: rotateY(-22deg) rotateX(6deg); } 50% { transform: rotateY(22deg) rotateX(-3deg); } }
.f2 .prev .qt { position: absolute; right: 6px; bottom: 4px; font-size: 18px; font-weight: 700; color: #f2ecd9; text-shadow: 0 1px 2px #000; }
.f2 .prev .mais { position: absolute; left: 50%; top: 52%; transform: translate(-50%, -50%); font-size: 22px; font-weight: 700; color: #9fe3ae; text-shadow: 0 2px 3px #000; pointer-events: none; animation: fMais .9s ease-out forwards; }
@keyframes fMais { 0% { opacity: 0; transform: translate(-50%, -20%) scale(.7); } 20% { opacity: 1; transform: translate(-50%, -50%) scale(1.15); } 100% { opacity: 0; transform: translate(-50%, -160%) scale(1); } }
.f2 .prev.brilho::after { content: ''; position: absolute; inset: 0; background: radial-gradient(circle at 50% 55%, rgba(255,236,170,.55), rgba(255,236,170,0) 60%); animation: fBr .5s ease-out forwards; }
@keyframes fBr { from { opacity: 1; } to { opacity: 0; } }
.f2 .dh { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.f2 .dh h3 { margin: 0; font-size: 16px; font-weight: 700; letter-spacing: .1em; text-transform: uppercase; color: #f2ecd9; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.f2 .dh em { font-style: normal; font-size: 11px; color: var(--muted); letter-spacing: .06em; text-transform: uppercase; white-space: nowrap; }
.f2 .dd { margin: 0; font-size: 12.5px; line-height: 1.25; color: #b9b39f; }
.f2 .igs { display: flex; flex-wrap: wrap; gap: 4px; }
.f2 .ig { display: flex; align-items: center; gap: 4px; padding: 2px 6px 2px 2px; border-radius: 2px; font-size: 12.5px; background: rgba(233,228,212,.05); box-shadow: inset 0 0 0 1px rgba(233,228,212,.1); }
.f2 .ig svg.iart { width: 26px; height: 24px; } .f2 .ig .fi { width: 18px; height: 18px; margin: 3px; }
.f2 .ig b { font-variant-numeric: tabular-nums; } .f2 .ig.ok b { color: #9fe3ae; } .f2 .ig.f b { color: #ff9a8f; } .f2 .ig.f { box-shadow: inset 0 0 0 1px rgba(224,70,58,.45); }
.f2 .ig.est { color: #ffcf9a; } .f2 .ig.est.ok { color: #9fe3ae; }
#fabList.f2 #invBuild { grid-row: auto; grid-column: auto; min-width: 0; padding: 0 10px; }
.f2 .fz { position: relative; min-height: 46px; display: flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-size: 15px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase;
  color: #160d0b; background: var(--ok); border: 0; border-radius: 2px; cursor: pointer; touch-action: none; user-select: none; -webkit-user-select: none; overflow: hidden; }
.f2 .fz .fi { width: 20px; height: 20px; position: relative; } .f2 .fz span { position: relative; }
.f2 .fz::before { content: ''; position: absolute; inset: 0; width: calc(var(--p, 0) * 100%); background: #b6f5c2; }
.f2 .fz.off { background: #4a4a42; color: #c9c3ad; } .f2 .fz.off::before { display: none; }
.f2 .fz.nao { animation: fNao .32s; }
@keyframes fNao { 0%, 100% { transform: none; } 20% { transform: translateX(-6px); } 45% { transform: translateX(5px); } 70% { transform: translateX(-3px); } }
.f2 .fmsg { min-height: 15px; font-size: 12px; color: #ffb4aa; line-height: 1.2; }
.f2 .fmsg.ok { color: #9fe3ae; }
@media (max-height: 360px) { .f2 .fgrid { grid-auto-rows: 84px; } .f2 .rt .pic svg { width: 48px; height: 44px; } .f2 .rt .pic img { width: 54px; height: 54px; } .f2 .dd { display: none; } }
@media (max-width: 640px) { #fabList.f2 { grid-template-columns: 1fr; grid-template-rows: auto minmax(0, 1fr) auto; } .f2 .fdet { grid-row: 3; grid-column: 1; grid-template-rows: 90px auto auto auto auto; } }
@media (prefers-reduced-motion: reduce) { .f2 .prev svg.big { animation: none; } .f2 .rt.feito, .f2 .prev .mais { animation-duration: .01s; } }
`;

export class Fabricacao {
  constructor(game) {
    this.g = game; this.U = game.invUI; this.cat = 'base'; this.sel = 'bau'; this.stats = { feitos: 0, erros: 0, thumbs: 0, thumbMs: 0 }; this._img = {}; this._giro = {}; this._seg = null;
    if (/[?&]fab=0\b/.test(location.search) || !this.U) return; // tela antiga (fotos de antes)
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const U = this.U; this._velho = U._renderFab.bind(U);
    U._renderFab = () => this.render();
    // ao abrir a aba, volta ao baú (contrato dos testes antigos) — só na troca de aba, não a cada render
    const setTab = U.setTab.bind(U); U.setTab = (t) => { if (t === 'fab' && U.tab !== 'fab') { this.cat = 'base'; this.sel = 'bau'; this._key = null; } return setTab(t); };
    this.ativo = true;
  }
  // ---------------------------------------------------------------- receitas (todas no mesmo formato)
  lista() {
    const U = this.U, G = this.g, inv = U.inv, out = [], bau = U.receitas[0];
    out.push({ id: 'bau', cat: 'base', tipo: 'bau', nome: bau.nome, desc: bau.desc, pic: () => this._svgIc('chest'), tool: bau.tool, custo: bau.consume, falta: () => (bau.falta() || []).slice(), fazer: bau.fazer });
    out.push({ id: 'base', cat: 'base', tipo: 'menu', nome: 'Construção da base', desc: 'Lista completa da construção (tecla B no PC). As peças também estão nas abas ao lado.', pic: () => this._svgIc('build'), custo: [], falta: () => [], fazer: () => G.sobrev?.base.abrirMenu() });
    for (const t of IDS_PECAS) { const P = PECAS[t]; if (!P) continue;
      out.push({ id: 'p:' + t, cat: P.cat, tipo: 'peca', t, nome: P.nome, desc: P.desc, tool: P.martelo ? 'martelo' : null, custo: P.custo,
        falta: () => { const tr = G.sobrev?.base?._trava?.(t); // integracao-6: trava de Inteligência do parkour-v1 (antes só o menu B conferia)
          return (tr ? [tr] : []).concat(faltaPeca(t, (id) => inv.count(id), inv.count('martelo') > 0).map(([id, q]) => id === 'martelo' ? 'martelo' : `${q} ${nomeItem(id).toLowerCase()}`)); },
        trava: () => G.sobrev?.base?._trava?.(t) || null,
        fazer: () => { const b = G.sobrev?.base; if (!b || b._trava?.(t)) return false; U.toggle(false); return b.iniciar(t); } }); }
    // integracao-6: receitas do parkour-v1 que ficavam na lista antiga (rasgar roupa → panos; escada de mão)
    for (const r of U.receitas) { if (r.id !== 'rasgar' && r.id !== 'escada_mao') continue;
      const oid = r.id === 'rasgar' ? 'pano' : 'escada_mao';
      out.push({ id: r.id, cat: r.id === 'rasgar' ? 'materiais' : 'ferramentas', tipo: 'acao', nome: r.nome, desc: r.desc, pic: () => itemSvg(oid), tool: r.tool, custo: r.consume,
        falta: () => (r.falta() || []).slice(), fazer: r.fazer }); }
    for (const r of RECEITAS_MIN) out.push({ id: r.id, cat: r.cat, tipo: 'item', nome: r.nome, desc: r.desc, out: r.out, tool: r.tool, custo: r.custo, est: r.est, r,
      falta: () => faltaReceita(G, r), fazer: () => fazerReceita(G, r) });
    return out;
  }
  _svgIc(n) { return icon(n, 'ic big'); }
  _estado(r) { const f = r.falta(); if (!f.length) return 'pode'; if (r.trava && r.trava() && f.length === 1) return 'tranca'; if (r.est && faltaEstacao(this.g, r.est) && f.length === 1) return 'tranca'; return 'falta'; }
  // ---------------------------------------------------------------- desenho
  render() {
    const list = $('fabList'); if (!list || this._seg) return; const U = this.U, inv = U.inv; // segurando: não troca o botão embaixo do dedo
    const L = this.lista(), key = this.cat + '|' + this.sel + '|' + L.map(r => r.falta().join(',')).join('|') + '|' + inv.rev;
    if (key === this._key && list.classList.contains('f2')) { this._pecaGiro(); return; } this._key = key;
    list.classList.add('f2'); $('paneFab')?.classList.add('f2p');
    const daCat = L.filter(r => r.cat === this.cat); if (!daCat.some(r => r.id === this.sel)) this.sel = daCat[0] ? daCat[0].id : 'bau';
    const R = L.find(r => r.id === this.sel);
    const tabs = CATS.map(([k, n]) => { const pode = L.filter(r => r.cat === k && r.tipo !== 'menu' && !r.falta().length).length;
      return `<button type="button" class="ftab${k === this.cat ? ' on' : ''}" data-cat="${k}" role="tab" aria-selected="${k === this.cat}">${ic(k)}<span>${n}</span>${pode ? `<b class="nb">${pode}</b>` : ''}</button>`; }).join('');
    const tiles = daCat.map(r => { const e = this._estado(r), f = r.falta();
      const st = e === 'pode' ? ic('ok') : e === 'tranca' ? ic('cadeado') : (f.length > 9 ? '9+' : String(f.length));
      return `<button type="button" class="rt ${e}${r.id === this.sel ? ' on' : ''}" data-r="${r.id}" title="${r.nome}${f.length ? ' — falta: ' + f.join(', ') : ''}"><div class="pic">${this._picPequena(r)}</div><div class="nm">${r.nome}</div><b class="st">${st}</b></button>`; }).join('');
    list.innerHTML = `<div class="ftabs" role="tablist" aria-label="Categorias">${tabs}</div><div class="fgrid">${tiles}</div><div class="fdet">${this._detalhe(R)}</div>`;
    for (const b of list.querySelectorAll('.ftab')) b.addEventListener('click', () => { if (this.cat === b.dataset.cat) return; this.cat = b.dataset.cat; this.sel = null; this._key = null; this.g.sonsInv?.cursor(); this.render(); });
    for (const b of list.querySelectorAll('.rt')) b.addEventListener('click', () => { if (this.sel === b.dataset.r) return; this.sel = b.dataset.r; this._key = null; this.g.sonsInv?.cursor(); this.render(); });
    this._ligaBotao(list, R);
    this._miniaturas(list, daCat);
    this._pecaGiro();
  }
  _picPequena(r) {
    if (r.tipo === 'peca') { const u = this._img[r.t]; return u ? `<img alt="" src="${u}">` : `<span class="ph" data-t="${r.t}">${itemSvg('tabua')}</span>`; }
    if (r.tipo === 'item') return itemSvg(r.out[0]);
    return r.pic();
  }
  _detalhe(R) {
    if (!R) return '';
    const inv = this.U.inv, igs = [];
    if (R.tool) { const h = inv.count(R.tool); igs.push(`<span class="ig ${h ? 'ok' : 'f'}">${itemSvg(R.tool)}<span>${nomeItem(R.tool)}</span><b>${h ? '✓' : '0/1'}</b></span>`); }
    for (const [id, q] of R.custo) { const h = inv.count(id); igs.push(`<span class="ig ${h >= q ? 'ok' : 'f'}">${itemSvg(id)}<span>${nomeItem(id)}</span><b>${Math.min(h, 999)}/${q}</b></span>`); }
    if (R.est) { const f = faltaEstacao(this.g, R.est); igs.push(`<span class="ig est ${f ? 'f' : 'ok'}">${ic('fogo')}<span>${R.est === 'forno' ? 'Forno de barro' : 'Fogo da base'}</span><b>${f ? 'longe' : 'perto'}</b></span>`); }
    const f = R.falta(), pode = !f.length;
    const prev = R.tipo === 'peca' ? `<img alt="" class="giro" data-t="${R.t}" src="${this._img[R.t] || ''}">` : R.tipo === 'item' ? itemSvg(R.out[0], 'iart big') : R.pic().replace('class="ic big"', 'class="ic big"');
    const qt = R.tipo === 'item' && R.out[1] > 1 ? `<span class="qt">×${R.out[1]}</span>` : '';
    const sub = R.tipo === 'item' || R.tipo === 'acao' ? 'item' : R.tipo === 'peca' ? 'construção' : R.tipo === 'bau' ? 'construção' : 'menu';
    const id = R.id === 'bau' ? 'invBuild' : 'fabFazer';
    const rot = R.tipo === 'item' ? (pode ? 'Segure para fazer' : 'Falta material') : R.tipo === 'menu' ? 'Abrir lista' : R.tipo === 'acao' ? (pode ? 'Fazer' : 'Falta material') : (pode ? 'Construir' : 'Falta material');
    const msg = !pode ? 'Falta: ' + f.join(', ') : R.tipo === 'peca' || R.tipo === 'bau' ? 'Escolha o lugar na rua: mire e confirme.' : '';
    return `<div class="prev">${prev}${qt}</div><div class="dh"><h3>${R.nome}</h3><em>${sub}</em></div><p class="dd">${R.desc}</p><div class="igs">${igs.join('')}</div>`
      + `<button type="button" class="fz${pode ? '' : ' off'}" id="${id}" data-r="${R.id}">${ic(R.tipo === 'item' ? 'martelo' : 'base')}<span>${rot}</span></button><div class="fmsg${pode ? ' ok' : ''}" role="status">${msg}</div>`;
  }
  _msg(t, ok) { const m = document.querySelector('#fabList .fmsg'); if (m) { m.textContent = t; m.classList.toggle('ok', !!ok); } }
  _nao(btn, txt) { this.stats.erros++; this.g.sonsInv?.erro(); btn.classList.remove('nao'); void btn.offsetWidth; btn.classList.add('nao'); if (txt) this._msg(txt); try { navigator.vibrate?.([18, 40, 18]); } catch (e) {} }
  _ligaBotao(list, R) {
    const b = list.querySelector('.fz'); if (!b || !R) return; const U = this.U;
    if (R.tipo !== 'item') { // um toque (baú: contrato #invBuild)
      b.title = R.falta().length ? 'Faltam: ' + R.falta().join(', ') : R.nome;
      b.addEventListener('click', () => { const m = R.falta();
        if (m.length) { if (R.id === 'bau') U._msg('Para construir um baú faltam: ' + m.join(', ') + '.', true); this._nao(b, 'Falta: ' + m.join(', ')); return; }
        this.g.sonsInv?.confirma(); R.fazer(); });
      return;
    }
    const solta = () => { const s = this._seg; if (!s) return; cancelAnimationFrame(s.raf); this._seg = null; b.style.setProperty('--p', 0); if (s.feito) return; this.g.sonsInv?.cancela(); };
    const passo = () => { const s = this._seg; if (!s) return; const k = Math.min(1, (performance.now() - s.t0) / 1000 / SEGURAR); b.style.setProperty('--p', k.toFixed(3));
      if (!s.tic && k > 0.45) { s.tic = true; this.g.sonsInv?.carrega(); }
      if (k >= 1) { s.feito = true; solta(); this._fez(R, b); return; } s.raf = requestAnimationFrame(passo); };
    const comeca = (e) => { if (e) e.preventDefault(); if (this._seg) return; const m = R.falta(); if (m.length) { this._nao(b, 'Falta: ' + m.join(', ')); return; }
      this._seg = { t0: performance.now(), raf: 0, tic: false, feito: false }; this.g.sonsInv?.segura(); passo(); };
    b.addEventListener('pointerdown', (e) => { try { b.setPointerCapture(e.pointerId); } catch (er) {} comeca(e); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, solta);
    b.addEventListener('keydown', (e) => { if ((e.code === 'Enter' || e.code === 'Space') && !e.repeat) comeca(e); });
    b.addEventListener('keyup', (e) => { if (e.code === 'Enter' || e.code === 'Space') solta(); });
  }
  _fez(R, b) {
    const ok = R.fazer(); if (!ok) { this._nao(b, 'Não deu: falta material.'); return; }
    this.stats.feitos++; this.g.sonsInv?.criar(R.out && R.out[0]); try { navigator.vibrate?.([10, 30, 22]); } catch (e) {}
    const [oid, on] = R.out; this._key = null; this.render();
    const L = document.querySelector('#fabList'); if (!L) return;
    const pv = L.querySelector('.prev'); if (pv) { pv.classList.add('brilho'); const s = document.createElement('div'); s.className = 'mais'; s.textContent = `+${on} ${nomeItem(oid)}`; pv.appendChild(s); }
    L.querySelector(`.rt[data-r="${R.id}"]`)?.classList.add('feito');
    this._msg(`Pronto: +${on} ${nomeItem(oid)} na mochila.`, true);
  }
  // ---------------------------------------------------------------- miniaturas 3D das peças: um render por LOTE (várias peças ou os 12
  // quadros do giro num atlas só, com viewport por célula) e UMA leitura de pixels por lote; cada célula vira uma imagem pequena
  _miniaturas(list, daCat) {
    const falta = daCat.filter(r => r.tipo === 'peca' && this._img[r.t] === undefined).map(r => r.t); if (!falta.length || this._ocup) return;
    this._ocup = true;
    requestAnimationFrame(() => { let urls = [];
      try { urls = this._lote(falta.map(t => [t, 0.62]), 112); } catch (e) { console.warn('fab: miniaturas', e); }
      falta.forEach((t, i) => { this._img[t] = urls[i] || '';
        for (const ph of document.querySelectorAll(`#fabList .ph[data-t="${t}"]`)) if (this._img[t]) ph.outerHTML = `<img alt="" src="${this._img[t]}">`;
        const g = document.querySelector(`#fabList img.giro[data-t="${t}"]`); if (g && !g.getAttribute('src') && this._img[t]) g.src = this._img[t]; });
      this._ocup = false; this._pecaGiro(); });
  }
  _pecaGiro() { // peça escolhida: 12 quadros do giro num lote só; depois troca de quadro a cada 110 ms enquanto a aba estiver aberta
    const img = document.querySelector('#fabList img.giro'); if (!img) { clearInterval(this._gT); this._gT = 0; this._gAt = null; return; }
    const t = img.dataset.t; if (this._gAt === t && this._gT) return; clearInterval(this._gT); this._gT = 0; this._gAt = t;
    if (!this._giro[t]) { try { this._giro[t] = this._lote(Array.from({ length: 12 }, (_, k) => [t, 0.62 + k / 12 * Math.PI * 2]), 176); } catch (e) { console.warn('fab: giro', e); this._giro[t] = []; } }
    const Q = this._giro[t].filter(Boolean); if (!Q.length) return; let i = 0; img.src = Q[0];
    this._gT = setInterval(() => {
      const el = document.querySelector('#fabList img.giro'); if (!el || el.dataset.t !== t || !this.U.open || this.U.tab !== 'fab') { clearInterval(this._gT); this._gT = 0; this._gAt = null; return; }
      i = (i + 1) % Q.length; el.src = Q[i];
    }, 110);
  }
  _geo(t) {
    const K = this._sc; let g = K.geo[t]; if (g) return g; const L = this.g.sobrev.base.geoTipo(t); g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(L.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(L.nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(L.col, 3)); g.setAttribute('uv', new THREE.BufferAttribute(L.uv, 2)); g.computeBoundingSphere(); return (K.geo[t] = g);
  }
  _lote(L, S) {
    const G = this.g, r = G.renderer, base = G.sobrev && G.sobrev.base; if (!r || !base || !L.length) return [];
    const t0 = performance.now();
    if (!this._sc) {
      const sc = new THREE.Scene(); sc.add(new THREE.HemisphereLight(0xfff4e0, 0x3a3428, 1.7)); const d = new THREE.DirectionalLight(0xffffff, 2.2); d.position.set(3, 5, 4); sc.add(d);
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, map: base.mat.map || null });
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); sc.add(mesh);
      this._sc = { sc, mesh, cam: new THREE.PerspectiveCamera(28, 1, 0.05, 60), rts: {}, geo: {} };
    }
    const K = this._sc, n = L.length, cols = Math.min(n, 6), rows = Math.ceil(n / cols), W = cols * S, H = rows * S, key = W + 'x' + H;
    const rt = K.rts[key] || (K.rts[key] = new THREE.WebGLRenderTarget(W, H, { colorSpace: THREE.SRGBColorSpace }));
    const prev = r.getRenderTarget(), cc = new THREE.Color(); r.getClearColor(cc); const ca = r.getClearAlpha(), sm = r.shadowMap.enabled;
    r.shadowMap.enabled = false; rt.viewport.set(0, 0, W, H); rt.scissorTest = false; r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear();
    L.forEach(([t, ang], i) => {
      const g = this._geo(t); K.mesh.geometry = g; K.mesh.rotation.y = ang;
      const sp = g.boundingSphere, c = sp.center, R = sp.radius || 1, dist = R / Math.sin(THREE.MathUtils.degToRad(14)) * 1.02;
      K.mesh.position.set(-c.x * Math.cos(ang) - c.z * Math.sin(ang), -c.y, c.x * Math.sin(ang) - c.z * Math.cos(ang)); // gira em volta do centro
      K.cam.position.set(0, dist * 0.42, dist * 0.91); K.cam.lookAt(0, 0, 0);
      const x = (i % cols) * S, y = (rows - 1 - Math.floor(i / cols)) * S; rt.viewport.set(x, y, S, S); rt.scissor.set(x, y, S, S); rt.scissorTest = true;
      r.setRenderTarget(rt); r.render(K.sc, K.cam);
    });
    rt.viewport.set(0, 0, W, H); rt.scissorTest = false;
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px);
    r.setRenderTarget(prev); r.setClearColor(cc, ca); r.shadowMap.enabled = sm;
    const big = document.createElement('canvas'); big.width = W; big.height = H; const bx = big.getContext('2d'), im = bx.createImageData(W, H);
    for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); // vira de cabeça para cima
    bx.putImageData(im, 0, 0);
    const cv = document.createElement('canvas'); cv.width = cv.height = S; const x2 = cv.getContext('2d'), out = [];
    for (let i = 0; i < n; i++) { x2.clearRect(0, 0, S, S); x2.drawImage(big, (i % cols) * S, Math.floor(i / cols) * S, S, S, 0, 0, S, S); out.push(cv.toDataURL('image/png')); }
    this.stats.thumbs += n; this.stats.lotes = (this.stats.lotes || 0) + 1; this.stats.thumbMs += performance.now() - t0;
    return out;
  }
}
