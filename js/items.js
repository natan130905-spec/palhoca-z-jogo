// Catálogo de itens. Cada item: id, nome, categoria, limite de empilhamento (stack).
// stack = 1 -> item individual (armas): cada unidade tem um uid próprio (pronto para multiplayer/baús).
// grid = [largura, altura] em células da grade (HUD v2), deitado; girar troca as duas (inventory.js).
// Armas fase 2 (armas-v2): as 10 armas de fogo, a munição por calibre e os 19 acessórios da fase 1 entram no catálogo. weapon: 2 =
// "arma de fogo" (qual delas = item equipado, player.arma); arma = id da arma em armas_dados.js. A Pistola 9 mm usa o id 'pistola'
// (o mesmo da pistola antiga, que ela substitui: saves, atalhos e baús antigos continuam valendo).
import { ITENS_ARMAS, ITENS_MUNICAO } from './armas_dados.js';
import { ITENS_ACESSORIOS } from './acessorios.js';
import { ITENS_SV, CATS_SV } from './sobrevivencia/itens_sv.js'; // sobrevivencia-v1: comida crua/estragada, roupas, materiais
import { ITENS_VEIC } from './veiculos_dados.js';
import { ITENS_MIN } from './mineracao/itens_min.js'; // mineracao-v1: pá, picareta e materiais do chão
export const CATS = {
  arma: { name: 'Arma', color: '#c8322a' }, municao: { name: 'Munição', color: '#e8b923' }, comida: { name: 'Comida', color: '#8fbf4a' },
  medico: { name: 'Médico', color: '#e9e4d4' }, explosivo: { name: 'Explosivo', color: '#ff7a3d' }, material: { name: 'Material', color: '#a3a9ae' },
  ferramenta: { name: 'Ferramenta', color: '#7fa7c9' }, acessorio: { name: 'Acessório', color: '#b48ce0' },
};

export const ITEMS = {
  taco:        { name: 'Taco',            cat: 'arma',      stack: 1,  weapon: 0, abbr: 'TCO', color: 0x9a6b3c, size: [0.85, 0.08, 0.08], grid: [4, 1] },
  marreta:     { name: 'Marreta',         cat: 'arma',      stack: 1,  weapon: 1, abbr: 'MRT', color: 0x55585c, size: [0.8, 0.13, 0.3], grid: [4, 2] },
  pistola:     { ...ITENS_ARMAS.pistola_9, weapon: 2, size: [0.22, 0.12, 0.05] }, // Pistola 9 mm (substitui a pistola antiga, mesmo id)
  municao_9mm: { ...ITENS_MUNICAO.municao_9mm, name: 'Munição 9mm', abbr: '9mm' },
  lata_feijao: { name: 'Lata de feijão',  cat: 'comida',    stack: 10, abbr: 'LAT', color: 0xb44d2e, size: [0.1, 0.13, 0.1], use: { food: 35 }, grid: [1, 1] },
  agua:        { name: "Garrafa d'água",  cat: 'comida',    stack: 5,  abbr: 'H2O', color: 0x6fb3d2, size: [0.08, 0.26, 0.08], use: { food: 15 }, grid: [1, 2] },
  // Cidade parte 3: frutas (matam menos a fome que a lata; a banana um pouco mais que a maçã)
  maca:        { name: 'Maçã',            cat: 'comida',    stack: 10, abbr: 'MAÇ', color: 0xd0302a, size: [0.08, 0.085, 0.08], use: { food: 12 }, grid: [1, 1] },
  banana:      { name: 'Banana',          cat: 'comida',    stack: 10, abbr: 'BAN', color: 0xe8c832, size: [0.18, 0.06, 0.06], use: { food: 14 }, grid: [1, 1] },
  bandagem:    { name: 'Bandagem',        cat: 'medico',    stack: 10, abbr: 'BND', color: 0xe8e4d8, size: [0.12, 0.06, 0.12], use: { hp: 30 }, grid: [1, 1] },
  dinamite:    { name: 'Dinamite',        cat: 'explosivo', stack: 5,  abbr: 'DIN', color: 0xc42a1a, size: [0.24, 0.05, 0.05], grid: [1, 2] },
  tabua:       { name: 'Tábua',           cat: 'material',  stack: 20, abbr: 'TAB', color: 0xa07a4a, size: [1.0, 0.04, 0.18], grid: [3, 1] },
  pregos:      { name: 'Pregos',          cat: 'material',  stack: 99, abbr: 'PRG', color: 0x8d9196, size: [0.12, 0.06, 0.08], grid: [1, 1] },
  // ferramenta (Etapa 3): necessária para construir baús; não é consumida
  martelo:     { name: 'Martelo',         cat: 'ferramenta', stack: 1, abbr: 'MTL', color: 0x6a6f74, size: [0.32, 0.05, 0.12], tool: true, grid: [3, 1] },
  // mapa-v1: celular com o app Mapa (mapa_celular.js). Usar (barra rápida, ficha ou tecla M) abre/fecha; não se gasta
  celular:     { name: 'Celular',         cat: 'ferramenta', stack: 1, abbr: 'CEL', color: 0x1c1f24, size: [0.075, 0.012, 0.155], celular: true, grid: [1, 2] },
};

for (const [id, d] of Object.entries(ITENS_ARMAS)) if (id !== 'pistola_9') ITEMS[id] = { ...d, weapon: 2 };
for (const [id, d] of Object.entries(ITENS_MUNICAO)) if (!ITEMS[id]) ITEMS[id] = d;
for (const [id, d] of Object.entries(ITENS_ACESSORIOS)) ITEMS[id] = d;
Object.assign(CATS, CATS_SV); for (const [id, d] of Object.entries(ITENS_SV)) if (!ITEMS[id]) ITEMS[id] = d; // sobrevivencia-v1
// veiculos-v1: peças, bateria, pneu, galão, sucata e caixa de ferramentas (integracao-5: depois da sobrevivência, como pedia o comentário; o galão e a sucata têm o mesmo id/tamanho da sobrevivência; não sobrescreve)
for (const [id, d] of Object.entries(ITENS_VEIC)) if (!ITEMS[id]) ITEMS[id] = d;
for (const [id, d] of Object.entries(ITENS_MIN)) if (!ITEMS[id]) ITEMS[id] = d; // mineracao-v1

// receita do baú construído: o martelo é obrigatório e não é gasto; as tábuas são consumidas
export const CHEST_RECIPE = { tool: 'martelo', consume: [['tabua', 8]] };
export const MAX_BUILT_CHESTS = 30;

// v35: começa sem nada, só com o celular (mapa, rádio e missões); armas e itens se acham pela cidade. Teste: ?armas=1
export const STARTING_KIT = [['celular', 1]];

let seq = 0;
export function newUid() { return 'i' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6); }
// testes e ferramentas leem o catálogo (ex.: capturas da parte 3 detectam as frutas)
if (typeof window !== 'undefined') window.__itens = ITEMS;
