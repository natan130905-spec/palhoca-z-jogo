// mineracao-v1: o que se faz com o que sai do chão.
// - RECEITAS_MIN: itens feitos na aba FABRICAÇÃO (alguns precisam de fogo/forno da base por perto).
// - PECAS_MIN: peças novas da construção da base (entram em base_dados.js PECAS/IDS_PECAS em registrarPecasMin()).
import { PECAS, IDS_PECAS } from '../sobrevivencia/base_dados.js';
import { ITEMS } from '../items.js';
import { NIVEL_PECA } from '../parkour/habilidades.js'; // integracao-6: peças novas também pedem Inteligência

const PEDRA = 0x6f6a64, PEDRA2 = 0x85807a, PEDRA3 = 0x5a5650, ARG = 0x8d8578, TIJ = 0xa6533a, TIJ2 = 0x8e4630, BARRO = 0x9a5a36, CARVAO = 0x2a2420, VIDRO = 0x9fc6cc, MADV = 0x6b5a45, MAD2 = 0x7d5530;
const rr = (k) => { const x = Math.sin(k * 91.7 + 17.3) * 43758.5453; return x - Math.floor(x); };
const Pd = { t: 'p' };
const pedraR = (x, y, z, s, k, c) => [x, y, z, s * (0.9 + rr(k) * 0.3), s * 0.75, s * (0.9 + rr(k + 1) * 0.3), c ?? [PEDRA, PEDRA2, PEDRA3][Math.floor(rr(k + 2) * 3)], rr(k + 3) * 0.4, rr(k + 4) * 0.4, { f: 'r', ry: rr(k + 5) * 6.28, t: 'p' }];

// parede de pedra: argamassa atrás e pedras de tamanhos diferentes em fiadas
function paredePedra() {
  const L = 2 + 0.16, h = L / 2, ALT = 2.8, out = [[0, ALT / 2, 0, L - 0.02, ALT, 0.13, ARG, 0, 0, Pd]];
  let k = 0; const rows = 7, bh = ALT / rows;
  for (let r = 0; r < rows; r++) { let x = -h + (r % 2 ? 0.12 : 0.02);
    while (x < h - 0.05) { const w = Math.min(h - x, 0.26 + rr(k++) * 0.34); if (w > 0.06) out.push([x + w / 2, bh * (r + 0.5) + (rr(k) - 0.5) * 0.03, 0, w - 0.03, bh - 0.04 - rr(k + 7) * 0.03, 0.19 + rr(k + 3) * 0.03, [PEDRA, PEDRA2, PEDRA3][Math.floor(rr(k + 11) * 3)], 0, (rr(k + 5) - 0.5) * 0.05, Pd]); x += w; } }
  return out;
}
function fogueiraPedra() {
  const out = [[0, 0.015, 0, 0.7, 0.03, 0.7, CARVAO, 0, 0, { f: 'c', t: 'p' }]];
  for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; out.push(pedraR(Math.cos(a) * 0.44, 0.09, Math.sin(a) * 0.44, 0.2, k * 7)); }
  for (let k = 0; k < 9; k++) { const a = (k + 0.5) / 9 * Math.PI * 2; out.push(pedraR(Math.cos(a) * 0.42, 0.24, Math.sin(a) * 0.42, 0.15, 100 + k * 7)); }
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + 0.3, r = 0.13; out.push([Math.cos(a) * r, 0.18, Math.sin(a) * r, 0.07, 0.5, 0.07, k % 2 ? MADV : MAD2, Math.sin(a) * 0.55, -Math.cos(a) * 0.55, { f: 'c', t: 'w' }]); }
  out.push([0, 0.06, 0, 0.32, 0.05, 0.32, 0xd2551e, 0, 0, { f: 'r', t: 'p' }]);
  return out;
}
function forno() { // forno de barro e tijolo: base, cúpula, boca com arco e chaminé
  const out = [[0, 0.25, 0, 1.1, 0.5, 1.0, TIJ, 0, 0, Pd]];
  for (let r = 0; r < 3; r++) out.push([0, 0.08 + r * 0.16, 0.505, 1.08, 0.02, 0.01, ARG, 0, 0, Pd]);
  out.push([0, 0.62, -0.02, 1.0, 0.75, 0.92, BARRO, 0, 0, { f: 's', t: 'p' }]);
  out.push([0, 0.66, 0.43, 0.42, 0.34, 0.08, CARVAO, 0, 0, Pd], [0, 0.85, 0.44, 0.5, 0.08, 0.1, TIJ2, 0, 0, Pd], [-0.23, 0.66, 0.44, 0.08, 0.36, 0.1, TIJ2, 0, 0, Pd], [0.23, 0.66, 0.44, 0.08, 0.36, 0.1, TIJ2, 0, 0, Pd]);
  out.push([0, 0.6, 0.45, 0.3, 0.12, 0.04, 0xd2551e, 0, 0, Pd]); // brasa na boca
  out.push([0.18, 1.1, -0.25, 0.16, 0.42, 0.16, TIJ2, 0, 0, { f: 'c', t: 'p' }]);
  return out;
}

export const PECAS_MIN = {
  parede_pedra: { nome: 'Parede de pedra', cat: 'estrutura', grade: 'parede', hp: 720, mat: 'alvenaria', custo: [['pedra', 10], ['argamassa', 2]], martelo: true,
    desc: 'Pedra assentada com argamassa. A parede mais forte.', partes: paredePedra() },
  janela_vidro: { nome: 'Janela com vidro', cat: 'estrutura', grade: 'parede', hp: 180, mat: 'madeira', custo: [['tabua', 5], ['pregos', 8], ['vidro', 2]], martelo: true,
    desc: 'Janela fechada com vidro: entra luz, o vento não.', vao: PECAS.janela.vao,
    partes: PECAS.janela.partes.filter(q => q[6] !== 0x3a3d42).concat([[0, 1.45, 0, 1.1, 0.9, 0.02, VIDRO, 0, 0, { t: 'm' }], [0, 1.45, 0.012, 0.035, 0.9, 0.03, MAD2, 0, 0, { t: 'w' }]]) },
  estacas_reforcadas: { nome: 'Estacas reforçadas', cat: 'defesa', hp: 280, mat: 'madeira', estaca: true, custo: [['tabua', 4], ['pregos', 4], ['pedra', 4]], martelo: false, tam: [1.6, 0.9, 0.8],
    desc: 'Estacas firmadas com pedras: aguentam mais que as comuns.',
    partes: PECAS.estacas.partes.concat(Array.from({ length: 7 }, (_, k) => pedraR(-0.72 + k * 0.24, 0.08, -0.34 + (rr(k) - 0.5) * 0.08, 0.2, 300 + k * 5))) },
  fogueira_pedra: { nome: 'Fogueira de pedras', cat: 'fogo', hp: 200, mat: 'pedra', baixa: true, custo: [['pedra', 6], ['tabua', 2]], martelo: false, tam: [1.0, 0.45, 1.0],
    desc: 'Roda de pedras: cozinha e aguenta pancada. Assa tijolo.', cozinha: true, fogo: [0, 0.32, 0], partes: fogueiraPedra() },
  forno: { nome: 'Forno de barro', cat: 'fogo', hp: 380, mat: 'alvenaria', custo: [['tijolo', 8], ['argila', 6]], martelo: true, tam: [1.1, 1.3, 1.0],
    desc: 'Fogo bem quente: faz vidro e cimento. Também cozinha.', cozinha: true, forno: true, fogo: [0, 0.62, 0.42], partes: forno() },
};
export function registrarPecasMin() {
  for (const [k, v] of Object.entries(PECAS_MIN)) if (!PECAS[k]) { PECAS[k] = v; IDS_PECAS.push(k); }
  if (PECAS.fogueira) PECAS.fogueira.baixa = true; if (PECAS.estacas) PECAS.estacas.estaca = true;
  // integracao-6 (parkour × mineração): as peças avançadas da mineração entram na trava de Inteligência do parkour-v1;
  // a fogueira de pedras fica livre (básica). Tijolo = 2, então o forno (feito de tijolo) e a janela com vidro = 2; pedra (a mais forte) = 3.
  Object.assign(NIVEL_PECA, { estacas_reforcadas: 1, forno: 2, janela_vidro: 2, parede_pedra: 3 });
}

// receitas de item: est = estação exigida ('fogo': fogueira/fogão/forno da base a até 4 m; 'forno': só o forno); tool = não se gasta
export const CATS_FAB = {
  base: { nome: 'Base', ic: 'build' },
  materiais: { nome: 'Materiais', ic: 'tijolo' },
  ferramentas: { nome: 'Ferramentas', ic: 'picareta' },
};
export const RECEITAS_MIN = [
  { id: 'r_tijolo', cat: 'materiais', out: ['tijolo', 4], custo: [['argila', 3], ['carvao', 1]], est: 'fogo', nome: 'Tijolo', desc: 'Argila moldada e assada no fogo.' },
  { id: 'r_vidro', cat: 'materiais', out: ['vidro', 1], custo: [['areia', 3], ['carvao', 2]], est: 'forno', nome: 'Vidro', desc: 'Areia derretida no forno de barro.' },
  { id: 'r_cimento', cat: 'materiais', out: ['cimento', 1], custo: [['pedra', 2], ['carvao', 1]], est: 'forno', nome: 'Cimento', desc: 'Pedra queimada no forno e moída.' },
  { id: 'r_argamassa', cat: 'materiais', out: ['argamassa', 2], custo: [['cimento', 1], ['areia', 2]], nome: 'Argamassa', desc: 'Cimento com areia: cola pedra e tijolo.' },
  { id: 'r_saco', cat: 'materiais', out: ['saco_areia', 1], custo: [['areia', 4], ['camiseta', 1]], nome: 'Saco de areia', desc: 'Camiseta amarrada cheia de areia.' },
  { id: 'r_pa', cat: 'ferramentas', out: ['pa', 1], custo: [['tabua', 1], ['chapa_metal', 1], ['pregos', 2]], tool: 'martelo', nome: 'Pá', desc: 'Cava terra, areia e argila. Tapa buraco.' },
  { id: 'r_picareta', cat: 'ferramentas', out: ['picareta', 1], custo: [['tabua', 1], ['sucata', 3], ['pregos', 2]], tool: 'martelo', nome: 'Picareta', desc: 'Quebra pedra, asfalto e calçada.' },
];
const EST_NOME = { fogo: 'fogueira, fogão ou forno da base', forno: 'forno de barro' };
/** estação perto do jogador? devolve null (ok) ou o texto do que falta */
export function faltaEstacao(game, est) {
  if (!est) return null;
  const base = game.sobrev && game.sobrev.base, P = game.player; if (!base || !P) return 'perto de ' + EST_NOME[est];
  for (const p of base.pecas.values()) { const D = PECAS[p.t]; if (!D) continue; if (est === 'forno' ? !D.forno : !D.cozinha) continue;
    if (Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 4 && Math.abs(p.y - P.pos.y) < 2.5) return null; }
  return 'perto de ' + EST_NOME[est];
}
/** o que falta para fazer (lista de textos; vazia = pode) */
export function faltaReceita(game, r) {
  const inv = game.invUI && game.invUI.inv, out = []; if (!inv) return ['mochila'];
  if (r.tool && inv.count(r.tool) < 1) out.push('martelo (não se gasta)');
  for (const [id, q] of r.custo) { const h = inv.count(id); if (h < q) out.push(`${q - h} ${(ITEMS[id] || { name: id }).name.toLowerCase()}`); }
  const e = faltaEstacao(game, r.est); if (e) out.push(e);
  return out;
}
/** faz a receita (tira os ingredientes, põe o resultado; o que não couber cai no chão) */
export function fazerReceita(game, r) {
  if (faltaReceita(game, r).length) return false;
  const U = game.invUI, inv = U.inv, [oid, on] = r.out;
  return U._tx(() => {
    for (const [id, q] of r.custo) { const got = inv.take(id, q); if (got < q) { inv.add(id, got); return false; } }
    const add = inv.add(oid, on); if (add < on && U.world) { const P = game.player.pos; U.world.spawn(oid, on - add, P.x, P.y + 0.3, P.z); }
    return true;
  });
}
