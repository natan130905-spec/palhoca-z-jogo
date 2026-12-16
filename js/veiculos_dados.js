// veiculos-v1 — dados e regras dos carros dirigíveis (sem three.js e sem Rapier: os testes de node importam este arquivo).
// - Quais carros do mapa (map.cars) viram carros USÁVEIS: no máximo 1 por quadra de 150 m, sorteio determinístico pelo índice do
//   carro; o mais perto do início é sempre usável, destrancado e funcionando (o jogador descobre a mecânica).
// - Estado de cada carro: combustível, condição (vida), bateria, pneu, tranca, vidro quebrado, porta-malas.
// - Regras: dá partida?, consumo, dano, reparos (com quais itens), destrancar. Tudo puro (entra estado, sai estado).
// Sem marcas, logos ou placas de verdade.

export const VEIC_VERSAO = 1;
export const QUADRA = 150;            // 1 carro usável por quadra de 150 m (no máximo)
export const CHANCE_USAVEL = 0.5;     // chance de a quadra ter um carro usável
export const TANQUE = 40;             // litros
export const VEL_MAX = 16;            // m/s (57,6 km/h): limite para o carregamento por setores acompanhar (medido, ver PROJECT_STATE)
export const VEL_RE = 5;              // m/s de ré
export const PORTA_MALAS = { cols: 10, rows: 3 };
export const PORTA_LUVAS = { cols: 4, rows: 2 }; // carro-interior-v1: porta-luvas (8 células, salvo junto) // 10 colunas = mesma grade do baú (a tela do baú tem 10×6; as linhas que sobram somem)

// ---------------------------------------------------------------- itens novos (sem marca)
// combustivel e sucata têm o MESMO id e medida que os da sobrevivencia-v1 (itens_sv.js) — quem chegar primeiro vale (guarda !ITEMS[id])
const C = (name, cat, stack, abbr, color, size, grid, extra = {}) => ({ name, cat, stack, abbr, color, size, grid, ...extra });
export const ITENS_VEIC = {
  combustivel:     C('Galão de gasolina', 'material', 5, 'GAL', 0xc0301e, [0.2, 0.3, 0.12], [1, 2]),
  sucata:          C('Sucata', 'material', 30, 'SUC', 0x6a6560, [0.2, 0.08, 0.15], [1, 1]),
  pecas_carro:     C('Peças de carro', 'material', 10, 'PÇS', 0x5a6068, [0.22, 0.1, 0.16], [1, 1]),
  bateria_carro:   C('Bateria de carro', 'material', 1, 'BAT', 0x22262a, [0.26, 0.19, 0.17], [2, 1]),
  pneu_carro:      C('Pneu', 'material', 1, 'PNE', 0x1c1c1c, [0.62, 0.2, 0.62], [2, 2]),
  caixa_ferramentas: C('Caixa de ferramentas', 'ferramenta', 1, 'FER', 0xb0302a, [0.45, 0.2, 0.2], [2, 1], { tool: true }),
};
export const DESC_VEIC = {
  combustivel: 'Gasolina para o gerador da base e para o carro (tampa do tanque, lado de trás).', // integracao-5: o item é o mesmo da sobrevivência
  sucata: 'Restos de metal. Material de construção; 3 sucatas remendam o carro se faltar peça.', // integracao-5: idem
  pecas_carro: 'Arruma a condição do carro (+30%). Precisa de ferramenta (martelo ou caixa de ferramentas).',
  bateria_carro: 'Bateria carregada. Troque no capô do carro.',
  pneu_carro: 'Pneu cheio. Troque o pneu furado do carro.',
  caixa_ferramentas: 'Ferramenta para consertar carros. Não se gasta.',
};
const O = 'stroke="#14120e" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
export const ART_VEIC = {
  combustivel: [1, 2, `<path d="M5 10h12l3 4v28H5z" fill="#c0301e" ${O}/><path d="M8 5h6v5H8z" fill="#2b2b2b" ${O}/><path d="M8 20h9v10H8z" fill="#e8c86a" ${O}/>`],
  sucata: [1, 1, `<path d="M3 16l6-8 5 3 7-4-2 11-9 2z" fill="#6a6560" ${O}/><path d="M8 13l8-2" stroke="#9a948c" stroke-width="1.3"/>`],
  pecas_carro: [1, 1, `<circle cx="9" cy="12" r="6" fill="#7a8088" ${O}/><circle cx="9" cy="12" r="2.2" fill="#2b2f33"/><path d="M14 17l7-7M17 20l4-4" stroke="#c9ced2" stroke-width="2.4"/><path d="M14 17l7-7" ${O} fill="none"/>`],
  bateria_carro: [2, 1, `<rect x="4" y="7" width="40" height="14" rx="1.5" fill="#22262a" ${O}/><rect x="9" y="3.5" width="6" height="4" fill="#c8322a" ${O}/><rect x="33" y="3.5" width="6" height="4" fill="#2f5f9a" ${O}/><path d="M10 14h4M12 12v4M34 14h4" stroke="#e8e4d8" stroke-width="1.6"/>`],
  pneu_carro: [2, 2, `<circle cx="24" cy="24" r="20" fill="#1c1c1c" ${O}/><circle cx="24" cy="24" r="10" fill="#8a9096" ${O}/><circle cx="24" cy="24" r="3" fill="#2b2b2b"/><path d="M24 4v6M24 38v6M4 24h6M38 24h6M10 10l4 4M34 34l4 4M38 10l-4 4M10 38l4-4" stroke="#3a3a3a" stroke-width="2"/>`],
  caixa_ferramentas: [2, 1, `<rect x="3" y="8" width="42" height="13" rx="1.5" fill="#b0302a" ${O}/><path d="M17 8V4h14v4" fill="none" ${O}/><path d="M3 13h42" ${O}/><rect x="21" y="11" width="6" height="4" fill="#c9ced2" ${O}/>`],
};

// ---------------------------------------------------------------- sorteio determinístico
export function hv(...k) { let n = 0x6a09e667; for (const v of k) { n = Math.imul(n ^ (Math.round(v * 64) | 0), 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; } return (n >>> 0) / 4294967296; }

// índices de map.cars que viram carros usáveis (ordem crescente). spawn = [x, z] (o mais perto entra sempre).
// op.excluir = Set de índices que não podem virar usáveis (táxis da praça: a placa TÁXI segue o carro do mapa)
export function escolherCarros(cars, spawn, op = {}) {
  const q = op.quadra || QUADRA, ch = op.chance ?? CHANCE_USAVEL, porQuadra = new Map(), ex = op.excluir || null;
  cars.forEach((c, i) => { if (ex && ex.has(i)) return; const k = Math.floor(c[0] / q) + ',' + Math.floor(c[1] / q), h = hv(i, 7.13);
    const b = porQuadra.get(k); if (!b || h < b[1]) porQuadra.set(k, [i, h]); });
  const out = new Set();
  for (const [k, [i]] of porQuadra) if (hv(i, 3.7, k.length) < ch) out.add(i);
  const pi = perto(cars, spawn, ex); if (pi >= 0) out.add(pi);
  return [...out].sort((a, b) => a - b);
}
export function perto(cars, spawn, ex = null) { let bi = -1, bd = 1e9; cars.forEach((c, i) => { if (ex && ex.has(i)) return; const d = Math.hypot(c[0] - spawn[0], c[1] - spawn[1]); if (d < bd) { bd = d; bi = i; } }); return bi; }

// estado inicial (determinístico) de um carro usável. inicial = o carro perto do início (sempre funciona)
export function estadoInicial(i, car, inicial = false) {
  const h = (k) => hv(i, k);
  const s = { id: 'v' + i, i, x: car[0], z: car[1], ry: car[2], y: 0, cor: car[3] | 0,
    combustivel: 0, condicao: 0, bateria: true, pneu: -1, trancado: false, vidro: false, mexido: false, portaMalas: null };
  if (inicial) { Object.assign(s, { combustivel: 14, condicao: 82 }); return s; }
  s.condicao = Math.round(45 + h(1) * 50);            // 45–95 %
  s.combustivel = +(3 + h(2) * 22).toFixed(1);        // 3–25 L
  const p = h(3);                                       // problema que impede de andar
  if (p < 0.22) s.bateria = false; else if (p < 0.4) s.pneu = Math.floor(h(4) * 4); else if (p < 0.6) s.combustivel = 0;
  s.trancado = h(5) < 0.4;
  return s;
}
// carro da camada apocalipse: dano 0 (inteiro, só sujo) = como os outros; dano 4 (enferrujado, pneu murcho) = pneu furado, surrado,
// quase sem gasolina e às vezes sem bateria (precisa de conserto para andar bem). seed = número do id (determinístico)
export function estadoApoc(id, seed, dano) {
  const h = (k) => hv(seed, 40 + k);
  const s = { id, i: seed, x: 0, z: 0, ry: 0, y: 0, cor: 0, combustivel: 0, condicao: 0, bateria: true, pneu: -1, trancado: false, vidro: false, mexido: false, portaMalas: null };
  if (dano === 4) { s.pneu = Math.floor(h(1) * 4); s.condicao = Math.round(22 + h(2) * 20); s.combustivel = +(h(3) * 4).toFixed(1); s.bateria = h(4) < 0.5; s.trancado = h(5) < 0.25; return s; }
  s.condicao = Math.round(55 + h(2) * 40); s.combustivel = +(2 + h(3) * 18).toFixed(1); s.trancado = h(5) < 0.4; if (h(4) < 0.2) s.bateria = false;
  return s;
}
// conteúdo inicial do porta-malas (determinístico): [[id, qtd]]
// carro-interior-v1: porta-luvas — pouco, mas útil (bandagem, umas balas, água)
export function portaLuvasInicial(i) {
  const r = (k) => hv(i, 40 + k), out = [];
  if (r(0) < 0.4) out.push(['bandagem', 1 + Math.floor(r(1) * 2)]);
  if (r(2) < 0.2) out.push(['municao_9mm', 4 + Math.floor(r(3) * 8)]);
  if (r(4) < 0.2) out.push(['agua', 1]);
  return out;
}
export function portaMalasInicial(i) {
  const r = (k) => hv(i, 20 + k), out = [];
  if (r(0) < 0.35) out.push(['combustivel', 1]);
  if (r(1) < 0.3) out.push(['pecas_carro', 1 + Math.floor(r(2) * 2)]);
  if (r(3) < 0.18) out.push(['pneu_carro', 1]);
  if (r(4) < 0.12) out.push(['bateria_carro', 1]);
  if (r(5) < 0.1) out.push(['caixa_ferramentas', 1]);
  if (r(6) < 0.3) out.push(['agua', 1 + Math.floor(r(7) * 2)]);
  if (r(8) < 0.25) out.push(['lata_feijao', 1 + Math.floor(r(9) * 2)]);
  return out;
}

// ---------------------------------------------------------------- regras
export const QUEBRADO = 0;
// motivo de não pegar (null = pega)
export function motivoNaoLiga(s) {
  if (s.condicao <= QUEBRADO) return 'Motor quebrado. Conserte o carro (capô).';
  if (!s.bateria) return 'Sem bateria. Troque a bateria (capô).';
  if (s.combustivel <= 0.01) return 'Sem gasolina. Use um galão de gasolina (tanque).';
  return null;
}
export function anda(s) { return s.pneu < 0; } // pneu furado: anda torto e devagar (ver fatorPneu)
export const fatorPneu = (s) => s.pneu < 0 ? 1 : 0.45;
// litros por segundo: marcha lenta + por aceleração × velocidade
export function consumo(acel, vel) { return 0.004 + 0.0011 * Math.abs(acel) * Math.min(VEL_MAX, Math.abs(vel)) + 0.001 * Math.abs(acel); }
// dano por batida: dv = queda brusca de velocidade (m/s) num passo de física
export function danoBatida(dv) { return dv <= 4 ? 0 : Math.min(40, (dv - 4) * 3.5); } // 50 km/h num muro ≈ 34 %
// força do motor pela condição (carro surrado anda menos; nunca menos de 55%)
export const fatorCondicao = (s) => 0.55 + 0.45 * Math.max(0, Math.min(100, s.condicao)) / 100;
export const fumaca = (s) => s.condicao < 35 ? (s.condicao <= 0 ? 1 : 0.4 + 0.6 * (35 - s.condicao) / 35) : 0;

// ---------------------------------------------------------------- reparos (inventário = { count(id), take(id, n) })
export const TEMPO_REPARO = { condicao: 4.0, bateria: 2.5, pneu: 3.5, combustivel: 2.0 };
const temFerramenta = (inv) => inv.count('caixa_ferramentas') > 0 || inv.count('martelo') > 0;
// o que dá para fazer agora em cada ponto do carro: capô (condição/bateria), roda (pneu), tanque (gasolina)
export function reparosPossiveis(s, inv) {
  const out = [];
  if (s.condicao < 100) {
    const pecas = inv.count('pecas_carro') > 0, suc = inv.count('sucata') >= 3;
    out.push({ tipo: 'condicao', onde: 'capo', ok: temFerramenta(inv) && (pecas || suc),
      falta: !temFerramenta(inv) ? 'Precisa de ferramenta (martelo ou caixa de ferramentas).' : !(pecas || suc) ? 'Precisa de peças de carro (ou 3 sucatas).' : null,
      rotulo: 'Consertar motor', gasta: pecas ? [['pecas_carro', 1]] : [['sucata', 3]] });
  }
  if (!s.bateria) out.push({ tipo: 'bateria', onde: 'capo', ok: inv.count('bateria_carro') > 0, falta: 'Precisa de uma bateria de carro.', rotulo: 'Trocar bateria', gasta: [['bateria_carro', 1]] });
  if (s.pneu >= 0) out.push({ tipo: 'pneu', onde: 'roda', ok: inv.count('pneu_carro') > 0 && temFerramenta(inv), falta: inv.count('pneu_carro') <= 0 ? 'Precisa de um pneu.' : 'Precisa de ferramenta.', rotulo: 'Trocar pneu', gasta: [['pneu_carro', 1]] });
  if (s.combustivel < TANQUE - 0.5) out.push({ tipo: 'combustivel', onde: 'tanque', ok: inv.count('combustivel') > 0, falta: 'Precisa de um galão de gasolina.', rotulo: 'Abastecer', gasta: [['combustivel', 1]] });
  return out;
}
// aplica o reparo (gasta os itens). Devolve texto do resultado ou null se faltou item (nada é gasto)
export function aplicarReparo(s, r, inv) {
  for (const [id, n] of r.gasta) if (inv.count(id) < n) return null;
  for (const [id, n] of r.gasta) inv.take(id, n);
  s.mexido = true;
  if (r.tipo === 'condicao') { const g = r.gasta[0][0] === 'pecas_carro' ? 30 : 18; s.condicao = Math.min(100, Math.max(0, s.condicao) + g); return `Motor consertado: condição ${Math.round(s.condicao)}%.`; }
  if (r.tipo === 'bateria') { s.bateria = true; return 'Bateria trocada.'; }
  if (r.tipo === 'pneu') { s.pneu = -1; return 'Pneu trocado.'; }
  if (r.tipo === 'combustivel') { s.combustivel = Math.min(TANQUE, s.combustivel + 10); return `Abastecido: ${s.combustivel.toFixed(0)} L.`; }
  return null;
}

// ---------------------------------------------------------------- save (só o que mudou do inicial + posição)
export function salvarEstado(s, pos) {
  return { id: s.id, x: +pos.x.toFixed(3), y: +pos.y.toFixed(3), z: +pos.z.toFixed(3), q: pos.q.map(v => +v.toFixed(5)),
    combustivel: +s.combustivel.toFixed(3), condicao: +s.condicao.toFixed(2), bateria: s.bateria, pneu: s.pneu, trancado: s.trancado, vidro: s.vidro, mexido: s.mexido };
}
const num = (v) => typeof v === 'number' && Number.isFinite(v);
// aplica um registro salvo (validado) sobre o estado inicial; devolve a pose { x, y, z, q } ou null
export function carregarEstado(s, o, mapa) {
  if (!o || o.id !== s.id) return null;
  if (num(o.combustivel)) s.combustivel = Math.max(0, Math.min(TANQUE, o.combustivel));
  if (num(o.condicao)) s.condicao = Math.max(0, Math.min(100, o.condicao));
  if (typeof o.bateria === 'boolean') s.bateria = o.bateria;
  if (Number.isInteger(o.pneu) && o.pneu >= -1 && o.pneu <= 3) s.pneu = o.pneu;
  if (typeof o.trancado === 'boolean') s.trancado = o.trancado;
  if (typeof o.vidro === 'boolean') s.vidro = o.vidro;
  s.mexido = !!o.mexido;
  const W = mapa ? mapa[0] / 2 + 5 : 1e4, H = mapa ? mapa[1] / 2 + 5 : 1e4;
  if (![o.x, o.y, o.z].every(num) || Math.abs(o.x) > W || Math.abs(o.z) > H || o.y < -2 || o.y > 30) return null;
  const q = Array.isArray(o.q) && o.q.length === 4 && o.q.every(num) ? o.q : [0, 0, 0, 1], ql = Math.hypot(...q) || 1;
  return { x: o.x, y: o.y, z: o.z, q: q.map(v => v / ql) };
}

// ---------------------------------------------------------------- loot das mesas (sorteio à parte, vaga 8; não muda o loot antigo)
export const PECAS_SEED = 0x0ca22e5, PECAS_SLOT = 8;
export const PECAS_LOOT = { galpao: 0.08, casa: 0.012, comercio: 0.02 };
const PESO_PECAS = [['pecas_carro', 5], ['combustivel', 3], ['sucata', 3], ['bateria_carro', 1], ['pneu_carro', 0.6], ['caixa_ferramentas', 0.5]];
export function pecaSorteada(r1, r2, r3) {
  const tot = PESO_PECAS.reduce((a, b) => a + b[1], 0); let x = r2 * tot;
  for (const [id, w] of PESO_PECAS) { if ((x -= w) < 0) return [id, id === 'sucata' ? 2 + Math.floor(r3 * 3) : 1]; }
  return ['pecas_carro', 1];
}
