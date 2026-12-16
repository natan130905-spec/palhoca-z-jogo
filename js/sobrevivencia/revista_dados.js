// sobrevivencia-v1 — o que tem DENTRO dos móveis (só dados; roda no Node: test/sobrevivencia/node/sv2_revista.mjs).
// Determinístico: semente própria por (prédio, índice do móvel na mobília) → mesmo móvel = mesmo conteúdo.
// A única coisa que depende do jogo é o DIA: comida perecível (carne, frango, pão, leite) estraga mais com os dias
// (geladeira sem luz). Mesmo móvel no mesmo dia = mesmo conteúdo; depois de aberto, o conteúdo fica salvo.
import { envOf } from '../loot.js';

export const REVISTA_SEED = 0x2e715a7a;
// tipo do móvel → nome, tempo da revista (s, 1–3 conforme o tamanho), grade (10 colunas × linhas), chance de vazio, nº de itens,
// itens possíveis { id: [peso, mín, máx] }. Armas/munição raras.
const ROUPAS = { camiseta: [10, 1, 1], moletom: [6, 1, 1], calca_jeans: [8, 1, 1], bone: [5, 1, 1], botas: [3, 1, 1], luvas: [3, 1, 1], jaqueta_couro: [1.5, 1, 1] };
export const BUSCA = {
  geladeira:          { nome: 'Geladeira', tempo: 1.6, linhas: 3, vazia: 0.2, n: [1, 4], itens: { carne_crua: [10, 1, 2], frango_cru: [8, 1, 1], leite: [8, 1, 2], refrigerante: [9, 1, 2], agua: [8, 1, 2], pao: [5, 1, 2], maca: [5, 1, 3] } },
  geladeira_bebidas:  { nome: 'Geladeira de bebidas', tempo: 1.4, linhas: 3, vazia: 0.3, n: [1, 4], itens: { refrigerante: [10, 1, 4], agua: [10, 1, 3], leite: [2, 1, 2] } },
  freezer_horizontal: { nome: 'Freezer', tempo: 1.8, linhas: 3, vazia: 0.3, n: [1, 3], itens: { carne_crua: [10, 1, 3], frango_cru: [10, 1, 2] } },
  armario_aereo:      { nome: 'Armário da cozinha', tempo: 1.2, linhas: 2, vazia: 0.3, n: [1, 3], itens: { lata_feijao: [12, 1, 3], miojo: [10, 1, 3], pao: [3, 1, 1], refrigerante: [2, 1, 1], remedio: [3, 1, 2], bandagem: [1, 1, 1] } },
  armario_chao:       { nome: 'Armário', tempo: 1.6, linhas: 3, vazia: 0.3, n: [1, 3], itens: { lata_feijao: [8, 1, 2], miojo: [6, 1, 2], pregos: [6, 5, 20], corda: [4, 1, 2], sucata: [3, 1, 4], martelo: [0.8, 1, 1], combustivel: [0.6, 1, 1] } },
  pia_gabinete:       { nome: 'Gabinete da pia', tempo: 1.4, linhas: 2, vazia: 0.35, n: [1, 2], itens: { bandagem: [5, 1, 2], remedio: [5, 1, 2], corda: [3, 1, 1], pregos: [4, 5, 15], sucata: [3, 1, 3], agua: [3, 1, 1] } },
  guarda_roupa:       { nome: 'Guarda-roupa', tempo: 2.8, linhas: 4, vazia: 0.15, n: [1, 4], itens: { ...ROUPAS, capacete_moto: [0.6, 1, 1], revolver_38: [0.9, 1, 1], pistola: [0.5, 1, 1], municao_38: [1.4, 4, 12], municao_9mm: [1, 5, 12], remedio: [1, 1, 1], corda: [1, 1, 1] } },
  comoda:             { nome: 'Cômoda', tempo: 2.0, linhas: 3, vazia: 0.2, n: [1, 3], itens: { camiseta: [8, 1, 1], calca_jeans: [5, 1, 1], luvas: [3, 1, 1], bone: [3, 1, 1], remedio: [4, 1, 2], bandagem: [3, 1, 2], municao_38: [0.8, 3, 8], pistola_compacta: [0.3, 1, 1] } },
  criado_mudo:        { nome: 'Criado-mudo', tempo: 1.0, linhas: 2, vazia: 0.35, n: [1, 2], itens: { remedio: [8, 1, 2], bandagem: [4, 1, 1], municao_38: [1.2, 3, 8], municao_9mm: [1, 3, 8], revolver_38: [0.5, 1, 1], pistola_compacta: [0.4, 1, 1] } },
  rack:               { nome: 'Rack', tempo: 1.5, linhas: 2, vazia: 0.45, n: [1, 2], itens: { corda: [3, 1, 1], pregos: [3, 5, 10], sucata: [3, 1, 3], remedio: [2, 1, 1], municao_9mm: [0.8, 4, 10] } },
  sapateira:          { nome: 'Sapateira', tempo: 1.0, linhas: 2, vazia: 0.4, n: [1, 1], itens: { botas: [8, 1, 1], luvas: [2, 1, 1] } },
  aparador:           { nome: 'Aparador', tempo: 1.2, linhas: 2, vazia: 0.4, n: [1, 2], itens: { remedio: [4, 1, 1], corda: [3, 1, 1], pregos: [3, 5, 12], bandagem: [2, 1, 1], municao_38: [0.6, 3, 6] } },
  maquina_lavar:      { nome: 'Máquina de lavar', tempo: 1.2, linhas: 2, vazia: 0.4, n: [1, 2], itens: { camiseta: [8, 1, 1], calca_jeans: [5, 1, 1], moletom: [4, 1, 1] } },
  caixa_papelao:      { nome: 'Caixa de papelão', tempo: 1.2, linhas: 2, vazia: 0.3, n: [1, 3], itens: { sucata: [6, 1, 5], pregos: [5, 5, 20], corda: [3, 1, 2], tabua: [3, 1, 3], camiseta: [2, 1, 1], lata_feijao: [2, 1, 2] } },
  prateleira_aco:     { nome: 'Prateleira', tempo: 2.0, linhas: 4, vazia: 0.2, n: [1, 4], itens: { pregos: [8, 10, 40], tabua: [6, 2, 6], chapa_metal: [4, 1, 3], tijolo: [4, 4, 12], saco_areia: [2, 1, 3], corda: [4, 1, 2], sucata: [5, 2, 6], combustivel: [2, 1, 2], martelo: [1.2, 1, 1], luvas: [1, 1, 1] } },
  tambor:             { nome: 'Tambor', tempo: 1.5, linhas: 2, vazia: 0.5, n: [1, 2], itens: { combustivel: [5, 1, 2], sucata: [5, 2, 5] } },
  gondola:            { nome: 'Gôndola', tempo: 2.2, linhas: 3, vazia: 0.3, n: [1, 4], itens: { lata_feijao: [10, 1, 4], miojo: [10, 1, 4], refrigerante: [6, 1, 3], agua: [6, 1, 3], pao: [4, 1, 2], remedio: [1, 1, 2] } },
  balcao:             { nome: 'Balcão', tempo: 1.8, linhas: 3, vazia: 0.35, n: [1, 3], itens: { refrigerante: [4, 1, 2], corda: [2, 1, 1], pregos: [2, 5, 10], remedio: [2, 1, 1], municao_38: [1, 4, 10], revolver_38: [0.6, 1, 1], escopeta_dupla: [0.25, 1, 1] } },
  caixa_registradora: { nome: 'Caixa registradora', tempo: 1.0, linhas: 1, vazia: 0.6, n: [1, 1], itens: { municao_38: [2, 3, 6], remedio: [2, 1, 1], corda: [1, 1, 1] } },
};
// comércio/galpão mexem um pouco no que sai (mesma semente; muda só a tabela)
const EXTRA_GALPAO = { pregos: [6, 10, 30], tabua: [4, 1, 4], chapa_metal: [3, 1, 2], sucata: [4, 2, 6], combustivel: [1.5, 1, 1] };
export const buscavel = (tipo) => !!BUSCA[tipo];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function hash(a, b) { let h = (a ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; }
const pickW = (r, entries) => { let tot = 0; for (const e of entries) tot += e[1]; let x = r() * tot; for (const e of entries) { x -= e[1]; if (x <= 0) return e; } return entries[entries.length - 1]; };

// chance de um perecível estar estragado no dia `dia` (1 = primeiro dia): pão/leite estragam mais rápido que carne congelada
export function chanceEstragar(id, dia) { const base = { carne_crua: 0.3, frango_cru: 0.35, pao: 0.25, leite: 0.35 }[id] ?? 0.3; return Math.min(0.92, base + 0.08 * Math.max(0, (dia | 0) - 1)); }
// lata estufada: pequena chance fixa
const CHANCE_LATA = 0.12;

// conteúdo: [{ id, qty, a? }] (a = estado da arma de fogo: balas no pente)
// sobrevivencia-d: GAZUA — sorteio À PARTE (semente própria), só acrescenta: o resto do conteúdo de cada móvel não muda
export const CHANCE_GAZUA = { comoda: 0.06, criado_mudo: 0.06, armario_chao: 0.05, rack: 0.05, aparador: 0.05, balcao: 0.06, prateleira_aco: 0.07, pia_gabinete: 0.03, caixa_papelao: 0.04 };
// mineracao-v1: PÁ / PICARETA — também sorteio à parte (semente própria), só em armário baixo, prateleira de aço e caixa de papelão
export const CHANCE_FERR = { armario_chao: 0.06, prateleira_aco: 0.1, caixa_papelao: 0.05 };
export function conteudoMovel(bid, k, tipo, kind, dia = 1, ITEMS = null) {
  const out = _conteudo(bid, k, tipo, kind, dia, ITEMS), cg = CHANCE_GAZUA[tipo];
  if (cg && rng(hash(REVISTA_SEED ^ 0x6a09e667, bid * 256 + k))() < cg) out.push({ id: 'gazua', qty: 1 });
  const cf = CHANCE_FERR[tipo]; if (cf) { const rf = rng(hash(REVISTA_SEED ^ 0x3c6ef372, bid * 256 + k)); if (rf() < cf) out.push({ id: rf() < 0.55 ? 'pa' : 'picareta', qty: 1 }); } // mineracao-v1: sorteio à parte
  return out;
}
function _conteudo(bid, k, tipo, kind, dia, ITEMS) {
  const B = BUSCA[tipo]; if (!B) return [];
  const r = rng(hash(REVISTA_SEED, bid * 256 + k)), r2 = rng(hash(REVISTA_SEED ^ 0x5bd1e995, bid * 256 + k));
  if (r() < B.vazia) return [];
  const env = envOf(kind), itens = env === 'galpao' && (tipo === 'armario_chao' || tipo === 'caixa_papelao' || tipo === 'prateleira_aco') ? { ...B.itens, ...EXTRA_GALPAO } : B.itens;
  const n = B.n[0] + Math.floor(r() * (B.n[1] - B.n[0] + 1)), E = Object.entries(itens).map(([id, [w, a, b]]) => [id, w, a, b]), out = [];
  for (let i = 0; i < n; i++) {
    const [id, , a, b] = pickW(r, E), qty = a + Math.floor(r() * (b - a + 1)), sp = r2(), sl = r2();
    let fid = id;
    const d = ITEMS && ITEMS[id];
    if (d && d.perecivel && sp < chanceEstragar(id, dia)) fid = d.perecivel;
    else if (id === 'lata_feijao' && sp < CHANCE_LATA) fid = 'lata_estufada';
    const it = { id: fid, qty };
    if (d && d.weapon === 2) it.a = { n: Math.floor(sl * 4) }; // arma escondida: poucas balas
    const ja = out.find(o => o.id === fid && !o.a && !(d && d.stack === 1)); if (ja) ja.qty += qty; else out.push(it);
  }
  return out;
}
