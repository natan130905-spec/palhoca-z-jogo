// Acessórios das armas + lógica pura (fase 1, branch armas-v1). Sem three.js, sem navegador, sem estado global: tudo é função de
// (arma, configuração, inventário) → resultado novo. Testes: node --test test/armas/
// Configuração de uma arma = { mira, cano, trilho_baixo, trilho_lateral, pente, coronha, municao } (acessório por slot; municao =
// 'comum' | 'perfurante' | 'expansiva'). Slot vazio = ausente/null.
import { ARMAS, CALIBRES, TIPOS_MUNICAO, MATERIAIS_BALA, APELIDOS_MATERIAL } from './armas_dados.js';

// ordem fixa de aplicação (resultado não depende da ordem das chaves do objeto)
export const SLOTS = ['mira', 'cano', 'trilho_baixo', 'trilho_lateral', 'pente', 'coronha'];
export const NOMES_SLOT = { mira: 'Mira', cano: 'Cano', trilho_baixo: 'Trilho de baixo', trilho_lateral: 'Trilho lateral', pente: 'Pente', coronha: 'Coronha' };

// Cada acessório: slots (em ordem de preferência), compat (ids de arma), mult (×), define (valor fixo; zoom usa o maior),
// capacidade {arma: n}, porArma {arma: {campo: valor}}, aumentaGrade [dl, da] (a arma montada ocupa mais), grade (solta no inventário),
// visivel=false = sem peça 3D (carregador rápido), luz/laser = dados para a fase 2.
const PIST = ['pistola_9', 'pistola_compacta', 'pistola_45'];
const X = (o) => Object.freeze({ visivel: true, mult: {}, define: {}, aumentaGrade: [0, 0], ...o });
export const ACESSORIOS = Object.freeze({
  // ---- miras
  mira_ponto: X({ nome: 'Mira de ponto vermelho', abbr: 'PV', slots: ['mira'], compat: ['pistola_9', 'pistola_45', 'submetralhadora', 'escopeta_bomba', 'carabina', 'fuzil_ferrolho', 'fuzil_precisao'],
    define: { zoom: 1.35 }, mult: { dispersaoMira: 0.8 }, grade: [1, 1], peso: 0.1 }),
  mira_holo: X({ nome: 'Mira holográfica', abbr: 'HOL', slots: ['mira'], compat: ['submetralhadora', 'escopeta_bomba', 'carabina', 'fuzil_precisao'],
    define: { zoom: 1.5 }, mult: { dispersaoMira: 0.75, dispersao: 0.95, tempoMira: 1.05 }, grade: [1, 1], peso: 0.3 }),
  luneta_4x: X({ nome: 'Luneta 4x', abbr: '4x', slots: ['mira'], compat: ['carabina', 'fuzil_ferrolho', 'fuzil_precisao'],
    define: { zoom: 4 }, mult: { dispersaoMira: 0.55, dispersao: 1.15, tempoMira: 1.6 }, grade: [2, 1], peso: 0.5 }),
  // ---- pentes (capacidade por arma)
  pente_9mm_estendido: X({ nome: 'Pente estendido 9 mm', abbr: 'PE9', slots: ['pente'], compat: ['pistola_9', 'pistola_compacta', 'submetralhadora'],
    capacidade: { pistola_9: 24, pistola_compacta: 15, submetralhadora: 40 }, mult: { recarga: 1.1, recargaVazia: 1.1, tempoMira: 1.03 }, grade: [1, 2], peso: 0.15 }),
  tambor_9mm: X({ nome: 'Tambor 9 mm', abbr: 'T9', slots: ['pente'], compat: ['submetralhadora'],
    capacidade: { submetralhadora: 50 }, mult: { recarga: 1.45, recargaVazia: 1.45, tempoMira: 1.12 }, grade: [2, 2], peso: 0.9 }),
  pente_45_estendido: X({ nome: 'Pente estendido .45', abbr: 'PE45', slots: ['pente'], compat: ['pistola_45'],
    capacidade: { pistola_45: 12 }, mult: { recarga: 1.1, recargaVazia: 1.1 }, grade: [1, 2], peso: 0.15 }),
  pente_556_estendido: X({ nome: 'Pente estendido 5,56', abbr: 'PE56', slots: ['pente'], compat: ['carabina'],
    capacidade: { carabina: 40 }, mult: { recarga: 1.1, recargaVazia: 1.1, tempoMira: 1.03 }, grade: [1, 2], peso: 0.25 }),
  tambor_556: X({ nome: 'Tambor 5,56', abbr: 'T56', slots: ['pente'], compat: ['carabina'],
    capacidade: { carabina: 60 }, mult: { recarga: 1.5, recargaVazia: 1.5, tempoMira: 1.15, recuo: 0.95 }, grade: [2, 2], peso: 1.1 }),
  pente_762_estendido: X({ nome: 'Pente estendido 7,62', abbr: 'PE76', slots: ['pente'], compat: ['fuzil_precisao', 'fuzil_ferrolho'],
    capacidade: { fuzil_precisao: 20, fuzil_ferrolho: 10 }, mult: { recarga: 1.1, recargaVazia: 1.1, tempoMira: 1.04 },
    // no ferrolho troca a recarga cartucho a cartucho por pente destacável
    porArma: { fuzil_ferrolho: { recargaPorCartucho: 0, recargaInicio: 0, recarga: 2.6, recargaVazia: 3.0 } }, grade: [1, 2], peso: 0.3 }),
  extensor_tubo_12: X({ nome: 'Extensor de tubo cal. 12', abbr: 'EXT', slots: ['pente'], compat: ['escopeta_bomba'],
    capacidade: { escopeta_bomba: 8 }, mult: { tempoMira: 1.05 }, grade: [2, 1], peso: 0.3 }),
  carregador_rapido_38: X({ nome: 'Carregador rápido .38', abbr: 'CR', slots: ['pente'], compat: ['revolver_38'], visivel: false,
    porArma: { revolver_38: { recargaPorCartucho: 0, recargaInicio: 0, recarga: 1.6, recargaVazia: 1.6 } }, grade: [1, 1], peso: 0.05 }),
  // ---- cano
  silenciador_pistola: X({ nome: 'Silenciador de pistola', abbr: 'SLP', slots: ['cano'], compat: [...PIST, 'submetralhadora'],
    mult: { barulho: 0.3, dano: 0.95, alcance: 0.9, clarao: 0, tempoMira: 1.05 }, aumentaGrade: [1, 0], grade: [2, 1], peso: 0.2 }),
  silenciador_fuzil: X({ nome: 'Silenciador de fuzil', abbr: 'SLF', slots: ['cano'], compat: ['carabina', 'fuzil_ferrolho', 'fuzil_precisao'],
    mult: { barulho: 0.4, dano: 0.97, recuo: 0.9, clarao: 0, tempoMira: 1.06 }, aumentaGrade: [1, 0], grade: [2, 1], peso: 0.5 }),
  quebra_chamas: X({ nome: 'Quebra-chamas', abbr: 'QC', slots: ['cano'], compat: ['carabina', 'fuzil_ferrolho', 'fuzil_precisao'],
    mult: { clarao: 0.3, recuo: 0.92 }, grade: [1, 1], peso: 0.1 }),
  estrangulador_12: X({ nome: 'Estrangulador cal. 12', abbr: 'EST', slots: ['cano'], compat: ['escopeta_bomba'],
    mult: { dispersao: 0.65, dispersaoMira: 0.65, alcance: 1.25 }, grade: [1, 1], peso: 0.1 }),
  // ---- trilhos
  empunhadura_frontal: X({ nome: 'Empunhadura frontal', abbr: 'EMP', slots: ['trilho_baixo'], compat: ['submetralhadora', 'carabina', 'fuzil_precisao'],
    mult: { recuo: 0.75, recuoLateral: 0.6, dispersao: 0.9, tempoMira: 1.05 }, grade: [1, 2], peso: 0.2 }),
  lanterna_trilho: X({ nome: 'Lanterna de trilho', abbr: 'LAN', slots: ['trilho_lateral', 'trilho_baixo'], compat: [...PIST, 'submetralhadora', 'escopeta_bomba', 'carabina', 'fuzil_precisao'],
    luz: { alcance: 25, angulo: 30 }, grade: [1, 1], peso: 0.15 }),
  laser_trilho: X({ nome: 'Laser de trilho', abbr: 'LSR', slots: ['trilho_lateral', 'trilho_baixo'], compat: [...PIST, 'submetralhadora', 'carabina', 'fuzil_precisao'],
    mult: { dispersao: 0.7 }, laser: { cor: 0xff2a1a, alcance: 40 }, grade: [1, 1], peso: 0.1 }),
  // ---- coronha
  coronha_tatica: X({ nome: 'Coronha tática', abbr: 'COR', slots: ['coronha'], compat: ['submetralhadora', 'escopeta_bomba', 'carabina', 'fuzil_precisao'],
    mult: { recuo: 0.8, dispersaoMira: 0.9, tempoMira: 1.04 }, grade: [2, 1], peso: 0.4 }),
});
export const IDS_ACESSORIOS = Object.keys(ACESSORIOS);

// itens de inventário dos acessórios (formato do items.js da HUD v2)
export const ITENS_ACESSORIOS = {};
for (const [id, a] of Object.entries(ACESSORIOS)) ITENS_ACESSORIOS[id] = { name: a.nome, cat: 'acessorio', stack: 1, acessorio: id, abbr: a.abbr, color: 0x50565c, grid: [...a.grade], size: [a.grade[0] * 0.1, 0.06, a.grade[1] * 0.06] };

// ---------------------------------------------------------------- compatibilidade
export function armasCompativeis(acId) { const a = ACESSORIOS[acId]; return a ? a.compat.filter(id => ARMAS[id] && a.slots.some(s => ARMAS[id].slots.includes(s))) : []; }
// slot onde o acessório entra nesta arma (o primeiro da preferência que a arma tem e, se `cfg` vier, que esteja livre)
export function slotPara(armaId, acId, cfg) {
  const w = ARMAS[armaId], a = ACESSORIOS[acId]; if (!w || !a || !a.compat.includes(armaId)) return null;
  const ok = a.slots.filter(s => w.slots.includes(s));
  return (cfg && ok.find(s => !cfg[s])) || ok[0] || null;
}
export function compativeis(armaId) { // {slot: [ids]} e munições
  const w = ARMAS[armaId]; if (!w) return null;
  const r = {}; for (const s of w.slots) r[s] = IDS_ACESSORIOS.filter(id => ACESSORIOS[id].compat.includes(armaId) && ACESSORIOS[id].slots.includes(s));
  r.municao = Object.keys(CALIBRES[w.calibre].municao); return r;
}
export function municaoDaArma(armaId) { const w = ARMAS[armaId]; return w ? { ...CALIBRES[w.calibre].municao } : null; }
export function itemDeMunicao(armaId, tipo = 'comum') { const m = municaoDaArma(armaId); return m ? m[tipo] || null : null; }

export function validarConfig(armaId, cfg = {}) {
  const erros = [], w = ARMAS[armaId];
  if (!w) return { ok: false, erros: [`arma desconhecida: ${armaId}`] };
  for (const [k, v] of Object.entries(cfg)) {
    if (v == null || v === '') continue;
    if (k === 'municao') { if (!CALIBRES[w.calibre].municao[v]) erros.push(`munição "${v}" não existe para ${CALIBRES[w.calibre].nome}`); continue; }
    if (!SLOTS.includes(k)) { erros.push(`slot desconhecido: ${k}`); continue; }
    if (!w.slots.includes(k)) { erros.push(`${w.nome} não tem slot ${k}`); continue; }
    const a = ACESSORIOS[v];
    if (!a) { erros.push(`acessório desconhecido: ${v}`); continue; }
    if (!a.slots.includes(k)) { erros.push(`${a.nome} não vai no slot ${k}`); continue; }
    if (!a.compat.includes(armaId)) erros.push(`${a.nome} não é compatível com ${w.nome}`);
  }
  return { ok: erros.length === 0, erros };
}

// ---------------------------------------------------------------- status final = base + acessórios + munição
const R3 = (v) => Math.round(v * 1000) / 1000;
export function statusFinal(armaId, cfg = {}) {
  const w = ARMAS[armaId]; if (!w) throw new Error('arma desconhecida: ' + armaId);
  const v = validarConfig(armaId, cfg); if (!v.ok) throw new Error(v.erros.join('; '));
  const s = { ...w, arma: armaId, acessorios: {}, grade: [...w.grade] };
  delete s.slots; delete s.tags;
  const tipo = cfg.municao || 'comum', cal = CALIBRES[w.calibre];
  Object.assign(s, (cal.sobre && cal.sobre[tipo]) || {}); // ex.: balote do calibre 12
  let zoom = s.zoom, peso = s.peso;
  for (const slot of SLOTS) {
    const id = cfg[slot]; if (!id) continue; const a = ACESSORIOS[id];
    s.acessorios[slot] = id; peso += a.peso || 0;
    if (a.capacidade && a.capacidade[armaId]) s.capacidade = a.capacidade[armaId];
    if (a.porArma && a.porArma[armaId]) Object.assign(s, a.porArma[armaId]);
    for (const [k, m] of Object.entries(a.mult)) s[k] *= m;
    if (a.define.zoom) zoom = Math.max(zoom, a.define.zoom);
    if (a.luz) s.luz = { ...a.luz }; if (a.laser) s.laser = { ...a.laser };
    s.grade[0] += a.aumentaGrade[0]; s.grade[1] += a.aumentaGrade[1];
  }
  const t = TIPOS_MUNICAO[tipo];
  s.municao = tipo; s.itemMunicao = cal.municao[tipo];
  s.dano *= t.dano; s.perf *= t.perf; s.perdaMaterial = t.perdaMaterial; s.destruicao *= t.destruicao;
  s.zoom = zoom; s.peso = peso;
  for (const k of ['dano', 'cadencia', 'recuo', 'recuoLateral', 'dispersao', 'dispersaoMira', 'alcance', 'alcanceMax', 'recarga', 'recargaVazia', 'recargaInicio', 'recargaPorCartucho', 'barulho', 'perf', 'destruicao', 'tempoMira', 'peso', 'zoom', 'clarao']) s[k] = R3(s[k]);
  s.capacidade = Math.max(1, Math.round(s.capacidade));
  s.alcance = Math.min(s.alcance, s.alcanceMax);
  s.intervalo = R3(60 / s.cadencia);           // segundos entre disparos
  s.danoTiro = R3(s.dano * s.projeteis);       // todos os bagos acertando, sem queda por distância
  s.tempoRecargaCheia = R3(tempoRecarga(s, 0, s.capacidade));
  return s;
}

// ---------------------------------------------------------------- inventário: tamanho e giro
export function gradeFinal(armaId, cfg = {}) { return statusFinal(armaId, cfg).grade; }
export function girar(grade, girado) { return girado ? [grade[1], grade[0]] : [grade[0], grade[1]]; }
// Desmontar: a arma volta à grade base e cada acessório vira um item solto (para a fase 2 colocar no inventário).
export function desmontar(armaId, cfg = {}) {
  const itens = SLOTS.filter(s => cfg[s]).map(s => ({ id: cfg[s], grade: [...ACESSORIOS[cfg[s]].grade] }));
  return { arma: { id: armaId, grade: [...ARMAS[armaId].grade] }, itens, cfg: cfg.municao ? { municao: cfg.municao } : {} };
}

// ---------------------------------------------------------------- dano, dispersão, perfuração
export function danoNaDistancia(s, dist) {
  if (dist <= s.alcance) return s.dano;
  if (dist >= s.alcanceMax) return R3(s.dano * s.danoMin);
  const k = (dist - s.alcance) / (s.alcanceMax - s.alcance);
  return R3(s.dano * (1 - k * (1 - s.danoMin)));
}
// estado: { mirando, movendo, correndo, agachado, tirosSeguidos }. Graus (cone inteiro).
export function dispersaoAtual(s, e = {}) {
  let d = e.mirando ? s.dispersaoMira : s.dispersao;
  if (e.correndo) d *= 2.2; else if (e.movendo) d *= 1.5;
  if (e.agachado) d *= 0.8;
  // rajada abre o cone (maos-v24: por arma — rajadaAbre por tiro seguido até rajadaMax; sem os campos, a regra antiga)
  if (e.tirosSeguidos) d *= 1 + (s.rajadaAbre !== undefined ? Math.min(s.rajadaMax, e.tirosSeguidos * s.rajadaAbre) : Math.min(1, e.tirosSeguidos * 0.06 * Math.max(0.3, s.recuo)));
  return R3(d);
}
export function materialDaBala(nome) { const n = APELIDOS_MATERIAL[nome] || nome; return MATERIAIS_BALA[n] ? n : null; }
// Um projétil atravessando, em ordem, os materiais do caminho (ex.: ['madeira', 'zumbi', 'zumbi', 'alvenaria']).
// Devolve um acerto por objeto atingido: { material, dano (zumbi) | destruicao (peça), atravessou }. Para no primeiro que não atravessa.
export function penetrar(s, materiais, dist = 0) {
  let poder = s.perf, fator = 1; const base = danoNaDistancia(s, dist), out = [];
  for (const nome of materiais) {
    const m = materialDaBala(nome); if (!m) throw new Error('material desconhecido: ' + nome);
    const M = MATERIAIS_BALA[m], hit = { material: m };
    if (m === 'zumbi') hit.dano = R3(base * fator); else hit.destruicao = R3(s.destruicao * fator);
    hit.atravessou = poder >= M.resist;
    out.push(hit);
    if (!hit.atravessou) break;
    poder -= M.resist; fator *= Math.max(0, 1 - M.perda * s.perdaMaterial);
    if (fator <= 0.01) break;
  }
  return out;
}

// ---------------------------------------------------------------- munição: carregar, disparar, recarregar (estado imutável)
// estado da arma = { arma, carregado, tipo }  ·  inventário = { itemId: quantidade }
export function estadoNovo(armaId, carregado = 0, tipo = 'comum') { return { arma: armaId, carregado, tipo }; }
export function tempoRecarga(s, carregado, n) {
  if (n <= 0) return 0;
  if (s.recargaPorCartucho > 0) return s.recargaInicio + n * s.recargaPorCartucho;
  return carregado > 0 ? s.recarga : s.recargaVazia;
}
export function disparar(estado, cfg = {}) {
  const s = statusFinal(estado.arma, { ...cfg, municao: estado.tipo });
  if (estado.carregado <= 0) return { ok: false, motivo: 'vazia', estado };
  return { ok: true, estado: { ...estado, carregado: estado.carregado - 1 }, projeteis: s.projeteis, dano: s.dano, barulho: s.barulho, intervalo: s.intervalo };
}
// Recarrega até a capacidade da configuração, com o tipo pedido em cfg.municao (ou o tipo já carregado).
// Trocar o tipo devolve as balas do tipo antigo ao inventário antes. Nada some e nada é criado: total (arma + inventário) se conserva.
export function recarregar(estado, cfg, inv) {
  const tipo = cfg.municao || estado.tipo || 'comum';
  const s = statusFinal(estado.arma, { ...cfg, municao: tipo });
  const novoInv = { ...inv }; let carregado = estado.carregado, devolvidos = 0;
  if (carregado > 0 && estado.tipo !== tipo) { const it = itemDeMunicao(estado.arma, estado.tipo); novoInv[it] = (novoInv[it] || 0) + carregado; devolvidos = carregado; carregado = 0; }
  if (carregado > s.capacidade) { const it = itemDeMunicao(estado.arma, tipo); novoInv[it] = (novoInv[it] || 0) + carregado - s.capacidade; devolvidos += carregado - s.capacidade; carregado = s.capacidade; }
  const item = s.itemMunicao, tem = novoInv[item] || 0, n = Math.min(s.capacidade - carregado, tem);
  if (n > 0) { novoInv[item] = tem - n; if (!novoInv[item]) delete novoInv[item]; }
  const motivo = n > 0 ? null : (carregado >= s.capacidade ? 'cheia' : 'sem munição');
  return { estado: { arma: estado.arma, carregado: carregado + n, tipo }, inv: novoInv, colocados: n, devolvidos, tempo: R3(tempoRecarga(s, carregado, n)), motivo };
}
// Trocou o pente por um menor (ou tirou o estendido): o que não cabe volta ao inventário.
export function ajustarAoPente(estado, cfg, inv) {
  const s = statusFinal(estado.arma, { ...cfg, municao: estado.tipo });
  if (estado.carregado <= s.capacidade) return { estado, inv: { ...inv }, devolvidos: 0 };
  const it = itemDeMunicao(estado.arma, estado.tipo), sobra = estado.carregado - s.capacidade;
  return { estado: { ...estado, carregado: s.capacidade }, inv: { ...inv, [it]: (inv[it] || 0) + sobra }, devolvidos: sobra };
}
