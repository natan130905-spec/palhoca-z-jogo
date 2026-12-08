// Catálogo de itens. Cada item: id, nome, categoria, limite de empilhamento (stack).
// stack = 1 -> item individual (armas): cada unidade tem um uid próprio (pronto para multiplayer/baús).
// grid = [largura, altura] em células da grade (HUD v2), deitado; girar troca as duas (inventory.js).
export const CATS = {
  arma: { name: 'Arma', color: '#c8322a' }, municao: { name: 'Munição', color: '#e8b923' }, comida: { name: 'Comida', color: '#8fbf4a' },
  medico: { name: 'Médico', color: '#e9e4d4' }, explosivo: { name: 'Explosivo', color: '#ff7a3d' }, material: { name: 'Material', color: '#a3a9ae' },
  ferramenta: { name: 'Ferramenta', color: '#7fa7c9' },
};

export const ITEMS = {
  taco:        { name: 'Taco',            cat: 'arma',      stack: 1,  weapon: 0, abbr: 'TCO', color: 0x9a6b3c, size: [0.85, 0.08, 0.08], grid: [4, 1] },
  marreta:     { name: 'Marreta',         cat: 'arma',      stack: 1,  weapon: 1, abbr: 'MRT', color: 0x55585c, size: [0.8, 0.13, 0.3], grid: [4, 2] },
  pistola:     { name: 'Pistola',         cat: 'arma',      stack: 1,  weapon: 2, abbr: 'PST', color: 0x2a2a2c, size: [0.22, 0.12, 0.05], grid: [2, 2] },
  municao_9mm: { name: 'Munição 9mm',     cat: 'municao',   stack: 60, abbr: '9mm', color: 0xc9a227, size: [0.18, 0.1, 0.12], grid: [1, 1] },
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
};

// receita do baú construído: o martelo é obrigatório e não é gasto; as tábuas são consumidas
export const CHEST_RECIPE = { tool: 'martelo', consume: [['tabua', 8]] };
export const MAX_BUILT_CHESTS = 30;

export const STARTING_KIT = [['taco', 1], ['marreta', 1], ['pistola', 1], ['municao_9mm', 12], ['dinamite', 3]];

let seq = 0;
export function newUid() { return 'i' + Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6); }
// testes e ferramentas leem o catálogo (ex.: capturas da parte 3 detectam as frutas)
if (typeof window !== 'undefined') window.__itens = ITEMS;
