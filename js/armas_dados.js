// Armas de fogo — fase 1 (branch armas-v1): só DADOS, sem three.js e sem navegador. Ainda NÃO é importado pelo main.js.
// Nomes genéricos (nenhuma marca ou modelo real). Unidades: dano por projétil (zumbi tem 100 de vida), cadência em disparos por
// minuto, recuo em graus de subida por tiro, dispersão em graus (cone inteiro), alcance em metros (até `alcance` o dano é cheio,
// cai em linha reta até `danoMin` em `alcanceMax`), recarga em segundos, barulho = raio em metros do evento `noise` (a pistola
// antiga usa 75), perf = poder de perfuração (ver MATERIAIS_BALA), destruicao = dano em peças da cidade (a pistola antiga: 14),
// tempoMira = segundos para mirar, zoom = aumento ao mirar, grade = [largura, altura] na grade do inventário (HUD v2, deitado;
// girar troca os dois). slots = encaixes de acessório que a arma tem (o mesmo nome do empty no .glb).

// ---------------------------------------------------------------- calibres (munição compartilhada entre armas)
// Cada calibre tem até 3 tipos de munição; o id do item é o nome no inventário. municao_9mm é o item que já existe no jogo.
export const CALIBRES = {
  '9mm': { nome: '9 mm', pilha: 60, cor: 0xc9a227, municao: { comum: 'municao_9mm', perfurante: 'municao_9mm_pf', expansiva: 'municao_9mm_exp' } },
  '38':  { nome: '.38', pilha: 50, cor: 0xb88a3a, municao: { comum: 'municao_38', perfurante: 'municao_38_pf', expansiva: 'municao_38_exp' } },
  '45':  { nome: '.45', pilha: 40, cor: 0xa8823a, municao: { comum: 'municao_45', perfurante: 'municao_45_pf', expansiva: 'municao_45_exp' } },
  // calibre 12: "comum" = chumbo (8 bagos); "perfurante" = balote (1 projétil pesado). Sem expansiva.
  '12':  { nome: 'calibre 12', pilha: 25, cor: 0xb0302a, municao: { comum: 'cartucho_12', perfurante: 'cartucho_12_balote' },
           sobre: { perfurante: { projeteis: 1, dano: 95, dispersao: 1.6, dispersaoMira: 0.7, alcance: 35, alcanceMax: 80, perf: 1.6 } } },
  '556': { nome: '5,56', pilha: 60, cor: 0xc7a54a, municao: { comum: 'municao_556', perfurante: 'municao_556_pf', expansiva: 'municao_556_exp' } },
  '762': { nome: '7,62', pilha: 40, cor: 0xb8963e, municao: { comum: 'municao_762', perfurante: 'municao_762_pf', expansiva: 'municao_762_exp' } },
};

// ---------------------------------------------------------------- tipos de munição (multiplicadores)
// dano: no zumbi · perf: poder de perfuração · perdaMaterial: quanto do dano se perde ao atravessar (×) · destruicao: dano em peças
export const TIPOS_MUNICAO = {
  comum:      { nome: 'Comum',                 abbr: '',    dano: 1.00, perf: 1.00, perdaMaterial: 1.00, destruicao: 1.00 },
  perfurante: { nome: 'Perfurante',            abbr: 'PF',  dano: 0.92, perf: 2.20, perdaMaterial: 0.50, destruicao: 1.25 },
  expansiva:  { nome: 'Expansiva (ponta oca)', abbr: 'EXP', dano: 1.30, perf: 0.35, perdaMaterial: 1.60, destruicao: 0.80 },
};

// ---------------------------------------------------------------- materiais atravessados pela bala
// Mesmos nomes do sistema de destruição (destrocos.js: materialDaPeca, materialPorta, materialMobilia). resist = poder de perfuração
// gasto para atravessar; perda = fração do dano perdida ao sair do outro lado (antes do multiplicador do tipo de munição).
export const MATERIAIS_BALA = {
  tecido:    { resist: 0.10, perda: 0.05 },
  vidro:     { resist: 0.15, perda: 0.10 },
  plastico:  { resist: 0.30, perda: 0.15 },
  persiana:  { resist: 0.30, perda: 0.15 },
  madeira:   { resist: 0.60, perda: 0.30 },
  zumbi:     { resist: 0.80, perda: 0.35 },
  telha:     { resist: 0.70, perda: 0.35 },
  ceramica:  { resist: 0.70, perda: 0.35 },
  aluminio:  { resist: 0.90, perda: 0.35 },
  metal:     { resist: 1.80, perda: 0.55 },
  alvenaria: { resist: 2.60, perda: 0.60 },
  concreto:  { resist: 3.40, perda: 0.70 },
};
// nomes do jogo que viram outro material da bala
export const APELIDOS_MATERIAL = { ferro: 'metal', lasca: 'madeira', tabua: 'madeira', pedra: 'alvenaria', chapa: 'metal', barra: 'metal', pano: 'tecido', caco: 'vidro', lamina: 'plastico' };

// ---------------------------------------------------------------- as 10 armas
// recargaPorCartucho > 0 = carrega um por um (revólver, escopetas, ferrolho): tempo = recargaInicio + n × recargaPorCartucho.
// modo: semi · auto · bomba (escopeta de bomba) · ferrolho · dupla (dois canos: 2 tiros e recarrega os dois)
// maos-v24 (recuo de verdade): recuo = graus que a MIRA sobe por tiro (o jogador compensa puxando para baixo); recuoMira = fração do
// recuo mirando (ADS segura melhor); recuoVolta = fração da subida que volta sozinha depois de ~0,1 s parado (o resto o jogador corrige);
// rajadaAbre = quanto o cone abre por tiro seguido (× dispersão), até rajadaMax (≤ 1: no máximo 2× a dispersão, test/armas); rajadaFecha = taxa (/s) com que os tiros seguidos são esquecidos sem atirar (exponencial);
// coice = movimento das mãos/arma na tela: [para trás (m), para cima (m), cano girando para cima (rad), volta (1/s; maior = mais rápido)].
// maos-v24 — DESGASTE E ENGASGO: cada tiro gasta `desgaste` (0…1 = nova…acabada/enferrujada); com o desgaste acima de 45 % a arma pode
// engasgar no tiro, com chance até `engasgo` (no desgaste máximo, curva quadrática). Engasgada: clique seco, aviso e a ação de destravar
// (recarregar = puxar o ferrolho/bater no pente, ~1 s). Revólver e cano duplo quase não engasgam.
export function chanceEngasgo(s, g) { const x = Math.max(0, ((g || 0) - 0.45) / 0.55); return (s.engasgo ?? 0.1) * x * x; }
const BASE = { desgaste: 0.0012, engasgo: 0.1, projeteis: 1, recuoLateral: 0.4, recuoMira: 0.65, recuoVolta: 0.6, rajadaAbre: 0.08, rajadaMax: 1, rajadaFecha: 3, coice: Object.freeze([0.04, 0.02, 0.15, 11]), danoMin: 0.5, recargaPorCartucho: 0, recargaInicio: 0, multCabeca: 2, clarao: 1, zoom: 1.15, forca: 4 };
const A = (o) => Object.freeze({ ...BASE, ...o, coice: Object.freeze(o.coice || BASE.coice), grade: Object.freeze(o.grade), slots: Object.freeze(o.slots), tags: Object.freeze(o.tags) });

export const ARMAS = Object.freeze({
  pistola_9: A({ nome: 'Pistola 9 mm', abbr: 'P9', desc: 'Pistola de serviço, a mais comum. Equilibrada.', classe: 'pistola', calibre: '9mm', modo: 'semi',
    dano: 40, cadencia: 300, recuo: 2.0, recuoLateral: 0.5, dispersao: 2.5, dispersaoMira: 0.9, alcance: 25, alcanceMax: 60, danoMin: 0.55,
    capacidade: 15, recarga: 1.5, recargaVazia: 1.9, barulho: 75, perf: 1.0, destruicao: 14, tempoMira: 0.18, peso: 0.8,
    grade: [2, 2], slots: ['mira', 'cano', 'trilho_baixo', 'pente'], 
    recuoMira: 0.7, recuoVolta: 0.75, rajadaAbre: 0.1, rajadaMax: 1.0, rajadaFecha: 3.0, coice: [0.035, 0.03, 0.3, 12],
    tags: ['pistola', '9mm'] }),
  pistola_compacta: A({ nome: 'Pistola compacta', abbr: 'PC', desc: 'Pequena e leve; recuo mais forte e menos alcance. Cabe em 2×1.', classe: 'pistola', calibre: '9mm', modo: 'semi',
    dano: 36, cadencia: 330, recuo: 2.6, recuoLateral: 0.7, dispersao: 3.0, dispersaoMira: 1.2, alcance: 18, alcanceMax: 45,
    capacidade: 10, recarga: 1.3, recargaVazia: 1.7, barulho: 70, perf: 0.9, destruicao: 12, tempoMira: 0.14, peso: 0.6,
    grade: [2, 1], slots: ['cano', 'trilho_baixo', 'pente'], 
    recuoMira: 0.75, recuoVolta: 0.7, rajadaAbre: 0.14, rajadaMax: 1.0, rajadaFecha: 3.0, coice: [0.035, 0.034, 0.36, 12],
    tags: ['pistola', '9mm'] }),
  revolver_38: A({ engasgo: 0.025, nome: 'Revólver .38', abbr: 'R38', desc: 'Seis tiros, não engasga. Recarrega bala por bala (ou com carregador rápido).', classe: 'revolver', calibre: '38', modo: 'semi',
    dano: 52, cadencia: 150, recuo: 3.4, recuoLateral: 0.6, dispersao: 2.6, dispersaoMira: 0.9, alcance: 25, alcanceMax: 55,
    capacidade: 6, recarga: 0, recargaVazia: 0, recargaInicio: 0.7, recargaPorCartucho: 0.45, barulho: 80, perf: 1.0, destruicao: 16, tempoMira: 0.2, peso: 0.9,
    grade: [2, 2], slots: ['pente'], 
    recuoMira: 0.7, recuoVolta: 0.7, rajadaAbre: 0.15, rajadaMax: 1.0, rajadaFecha: 2.5, coice: [0.04, 0.04, 0.4, 10],
    tags: ['revolver', '38'] }),
  pistola_45: A({ nome: 'Pistola .45', abbr: 'P45', desc: 'Pistola de grosso calibre: mais dano e recuo, pente curto.', classe: 'pistola', calibre: '45', modo: 'semi',
    dano: 58, cadencia: 240, recuo: 3.6, recuoLateral: 0.7, dispersao: 2.8, dispersaoMira: 1.0, alcance: 25, alcanceMax: 55,
    capacidade: 8, recarga: 1.7, recargaVazia: 2.1, barulho: 85, perf: 1.1, destruicao: 18, tempoMira: 0.2, peso: 1.1,
    grade: [2, 2], slots: ['mira', 'cano', 'trilho_baixo', 'pente'], 
    recuoMira: 0.7, recuoVolta: 0.7, rajadaAbre: 0.16, rajadaMax: 1.0, rajadaFecha: 2.5, coice: [0.04, 0.04, 0.4, 10],
    tags: ['pistola', '45'] }),
  submetralhadora: A({ nome: 'Submetralhadora 9 mm', abbr: 'SMG', desc: 'Automática, usa a munição da pistola. Coronha de arame dobrável.', classe: 'smg', calibre: '9mm', modo: 'auto',
    dano: 30, cadencia: 750, recuo: 1.1, recuoLateral: 0.6, dispersao: 3.2, dispersaoMira: 1.4, alcance: 30, alcanceMax: 70,
    capacidade: 30, recarga: 2.1, recargaVazia: 2.6, barulho: 80, perf: 1.0, destruicao: 12, tempoMira: 0.24, peso: 2.6, zoom: 1.2,
    grade: [3, 2], slots: ['mira', 'cano', 'trilho_baixo', 'trilho_lateral', 'pente', 'coronha'], 
    recuoMira: 0.6, recuoVolta: 0.55, rajadaAbre: 0.07, rajadaMax: 1.0, rajadaFecha: 4.0, coice: [0.03, 0.012, 0.06, 16],
    tags: ['smg', '9mm'] }),
  escopeta_bomba: A({ nome: 'Escopeta de bomba', abbr: 'E12', desc: 'Calibre 12 de bomba: arrasa de perto. Carrega cartucho por cartucho.', classe: 'escopeta', calibre: '12', modo: 'bomba',
    dano: 16, projeteis: 8, cadencia: 70, recuo: 7.0, recuoLateral: 1.2, dispersao: 6.0, dispersaoMira: 4.5, alcance: 12, alcanceMax: 35, danoMin: 0.25,
    capacidade: 6, recarga: 0, recargaVazia: 0, recargaInicio: 0.4, recargaPorCartucho: 0.55, barulho: 110, perf: 0.5, destruicao: 9, tempoMira: 0.3, peso: 3.4, forca: 9, zoom: 1.1,
    grade: [5, 2], slots: ['mira', 'cano', 'trilho_lateral', 'pente', 'coronha'], 
    recuoMira: 0.6, recuoVolta: 0.6, rajadaAbre: 0.1, rajadaMax: 0.6, rajadaFecha: 1.5, coice: [0.085, 0.03, 0.2, 7],
    tags: ['escopeta', '12'] }),
  escopeta_dupla: A({ engasgo: 0.02, nome: 'Escopeta de cano duplo serrada', abbr: 'E2', desc: 'Dois canos serrados, sem coronha: dois tiros brutais e recarga dos dois.', classe: 'escopeta', calibre: '12', modo: 'dupla',
    dano: 18, projeteis: 8, cadencia: 300, recuo: 9.0, recuoLateral: 1.6, dispersao: 8.0, dispersaoMira: 7.0, alcance: 8, alcanceMax: 25, danoMin: 0.2,
    capacidade: 2, recarga: 2.0, recargaVazia: 2.2, barulho: 120, perf: 0.5, destruicao: 10, tempoMira: 0.2, peso: 2.2, forca: 10, zoom: 1.05,
    grade: [3, 1], slots: [], 
    recuoMira: 0.7, recuoVolta: 0.6, rajadaAbre: 0.12, rajadaMax: 0.6, rajadaFecha: 1.5, coice: [0.09, 0.035, 0.26, 7],
    tags: ['escopeta', '12'] }),
  carabina: A({ nome: 'Carabina de assalto 5,56', abbr: 'C56', desc: 'Fuzil curto automático, preciso e versátil. Aceita quase tudo.', classe: 'fuzil', calibre: '556', modo: 'auto',
    dano: 38, cadencia: 700, recuo: 1.5, recuoLateral: 0.5, dispersao: 3.0, dispersaoMira: 0.5, alcance: 60, alcanceMax: 250, danoMin: 0.6,
    capacidade: 30, recarga: 2.3, recargaVazia: 2.9, barulho: 120, perf: 2.0, destruicao: 16, tempoMira: 0.28, peso: 3.3, zoom: 1.25,
    grade: [5, 2], slots: ['mira', 'cano', 'trilho_baixo', 'trilho_lateral', 'pente', 'coronha'], 
    recuoMira: 0.55, recuoVolta: 0.5, rajadaAbre: 0.06, rajadaMax: 1.0, rajadaFecha: 3.5, coice: [0.04, 0.012, 0.07, 13],
    tags: ['fuzil', '556'] }),
  fuzil_ferrolho: A({ engasgo: 0.05, nome: 'Fuzil de ferrolho 7,62', abbr: 'F762', desc: 'Um tiro por vez, muito dano e perfuração. De caça, coronha de madeira.', classe: 'fuzil', calibre: '762', modo: 'ferrolho',
    dano: 110, cadencia: 45, recuo: 6.0, recuoLateral: 0.7, dispersao: 4.0, dispersaoMira: 0.15, alcance: 150, alcanceMax: 500, danoMin: 0.7,
    capacidade: 5, recarga: 0, recargaVazia: 0, recargaInicio: 0.5, recargaPorCartucho: 0.6, barulho: 140, perf: 3.0, destruicao: 30, tempoMira: 0.4, peso: 3.9, zoom: 1.3, forca: 8,
    grade: [6, 2], slots: ['mira', 'cano', 'pente'], 
    recuoMira: 0.6, recuoVolta: 0.65, rajadaAbre: 0.0, rajadaMax: 0.0, rajadaFecha: 2.0, coice: [0.07, 0.025, 0.15, 8],
    tags: ['fuzil', '762', 'ferrolho'] }),
  fuzil_precisao: A({ nome: 'Fuzil semiautomático de precisão 7,62', abbr: 'FP', desc: 'Semiautomático de cano longo: precisão sem perder o ritmo.', classe: 'fuzil', calibre: '762', modo: 'semi',
    dano: 80, cadencia: 200, recuo: 3.8, recuoLateral: 0.6, dispersao: 3.5, dispersaoMira: 0.25, alcance: 120, alcanceMax: 400, danoMin: 0.65,
    capacidade: 10, recarga: 2.6, recargaVazia: 3.2, barulho: 135, perf: 2.8, destruicao: 26, tempoMira: 0.36, peso: 4.4, zoom: 1.3, forca: 7,
    grade: [6, 2], slots: ['mira', 'cano', 'trilho_baixo', 'trilho_lateral', 'pente', 'coronha'], 
    recuoMira: 0.6, recuoVolta: 0.6, rajadaAbre: 0.12, rajadaMax: 1.0, rajadaFecha: 2.5, coice: [0.06, 0.02, 0.12, 9],
    tags: ['fuzil', '762'] }),
});
export const IDS_ARMAS = Object.keys(ARMAS);

// ---------------------------------------------------------------- itens (mesmo formato do catálogo items.js da HUD v2)
// A fase 2 junta isto ao ITEMS. Armas: stack 1 (uid próprio); munição empilha. size = caixa no mundo (m), grid = grade.
const COR_ARMA = { pistola: 0x2a2a2c, revolver: 0x3a3a3e, smg: 0x2c2e30, escopeta: 0x4a3a2a, fuzil: 0x33362f };
export const ITENS_ARMAS = {};
for (const [id, a] of Object.entries(ARMAS)) {
  ITENS_ARMAS[id] = { name: a.nome, cat: 'arma', stack: 1, arma: id, abbr: a.abbr, color: COR_ARMA[a.classe], grid: [...a.grade],
    size: [a.grade[0] * 0.12, 0.05 + 0.03 * a.grade[1], 0.04 + 0.02 * a.grade[1]] };
}
export const ITENS_MUNICAO = {};
for (const [cal, c] of Object.entries(CALIBRES)) {
  for (const [tipo, id] of Object.entries(c.municao)) {
    const t = TIPOS_MUNICAO[tipo], nome = cal === '12' ? (tipo === 'perfurante' ? 'Cartucho 12 (balote)' : 'Cartucho 12 (chumbo)') : `Munição ${c.nome}${t.abbr ? ' ' + t.abbr : ''}`;
    ITENS_MUNICAO[id] = { name: nome, cat: 'municao', stack: c.pilha, calibre: cal, tipo, abbr: (cal === '12' ? '12' : c.nome.replace(/\s/g, '')) + (t.abbr ? '·' + t.abbr[0] : ''),
      color: tipo === 'perfurante' ? 0x6a7a8a : tipo === 'expansiva' ? 0xc0603a : c.cor, size: [0.18, 0.1, 0.12], grid: [1, 1] };
  }
}
