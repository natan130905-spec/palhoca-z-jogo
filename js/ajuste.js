// Ajuste Visual (Etapa 4b) — ferramenta gráfica dentro do jogo, no estilo ReShade.
// Abre por #visual na URL ou pelo menu ≡ → Diagnóstico → "Ajuste visual".
//
// Regras (PROJECT_STATE §9 e PEDIDO_FERRAMENTA_GRAFICA.md):
//  - só mexe em valores baratos que já existem: uniforms da atmosfera (atmos.js), exposição do tone mapping,
//    intensidade/cor das luzes, cor da névoa e força da sombra. Nunca troca toneMapping, número de luzes, fog ou defines
//    (isso recompilaria os shaders = engasgo). Nenhum passe de tela novo, nenhuma chamada de desenho nova.
//  - Sem ajustes (predefinição "Padrão do jogo"), aplicar() sai na primeira linha: a imagem é exatamente a da etapa4-visual-v1.
//  - Nitidez ficou de fora: precisa ler os pixels vizinhos = um passe de tela cheia a mais (proibido aqui).
//
// API para o Diretor de Arte automático: window.ajusteVisual (mesmos nomes exportados abaixo). Ver docs/etapa4/AJUSTE_VISUAL.md.
import { ATM } from './atmos.js';

const $ = (id) => document.getElementById(id);
const Q_NOMES = ['Leve', 'Médio', 'Alto'];

// ------------------------------------------------------------------ controles
// tipo: 'mul' (multiplica o valor da hora; neutro 1), 'add' (soma; neutro 0), 'mulv'/'addv' (cor R,G,B).
// min/max valem para o valor final e para cada camada. qualidades: onde o controle tem efeito.
export const CONTROLES = [
  { id: 'exposicao', nome: 'Exposição', grupo: 'Tom', tipo: 'mul', neutro: 1, min: 0.4, max: 2.5, passo: 0.01, nota: 'multiplica a exposição da hora (tone mapping)' },
  { id: 'pe', nome: 'Curva: pé (sombras)', grupo: 'Tom', tipo: 'add', neutro: 0, min: -1, max: 1, passo: 0.01, nota: '+ aprofunda os escuros, − levanta' },
  { id: 'ombro', nome: 'Curva: ombro (luzes)', grupo: 'Tom', tipo: 'add', neutro: 0, min: -1, max: 1, passo: 0.01, nota: '+ suaviza os claros, − realça' },
  { id: 'contraste', nome: 'Contraste', grupo: 'Tom', tipo: 'add', neutro: 0, min: -0.5, max: 0.8, passo: 0.01, nota: 'soma ao contraste da hora' },
  { id: 'saturacao', nome: 'Saturação', grupo: 'Cor', tipo: 'add', neutro: 0, min: -1, max: 1, passo: 0.01, nota: 'soma à saturação da hora; −1 = preto e branco' },
  { id: 'temperatura', nome: 'Temperatura', grupo: 'Cor', tipo: 'add', neutro: 0, min: -1, max: 1, passo: 0.01, nota: '− frio (azul), + quente (laranja)' },
  { id: 'matiz', nome: 'Matiz', grupo: 'Cor', tipo: 'add', neutro: 0, min: -1, max: 1, passo: 0.01, nota: '− verde, + magenta' },
  { id: 'sombrasCor', nome: 'Cor das sombras', grupo: 'Cor', tipo: 'addv', neutro: [0, 0, 0], min: -0.08, max: 0.08, passo: 0.002, nota: 'soma R,G,B nos escuros' },
  { id: 'luzesCor', nome: 'Cor das luzes', grupo: 'Cor', tipo: 'addv', neutro: [0, 0, 0], min: -0.3, max: 0.3, passo: 0.005, nota: 'ganho R,G,B nos claros' },
  { id: 'nevoaDensidade', nome: 'Névoa: densidade', grupo: 'Névoa', tipo: 'mul', neutro: 1, min: 0, max: 4, passo: 0.02 },
  { id: 'nevoaAltura', nome: 'Névoa: queda com a altura', grupo: 'Névoa', tipo: 'mul', neutro: 1, min: 0.1, max: 5, passo: 0.02, nota: '+ névoa mais rente ao chão, − sobe mais' },
  { id: 'nevoaInicio', nome: 'Névoa: começa a', grupo: 'Névoa', tipo: 'mul', neutro: 1, min: 0.3, max: 2.5, passo: 0.02, nota: 'multiplica a distância onde a névoa começa (o fim = limite da visão não muda)' },
  { id: 'nevoaBrilho', nome: 'Névoa: brilho', grupo: 'Névoa', tipo: 'mul', neutro: 1, min: 0.3, max: 2, passo: 0.01, nota: 'também o horizonte do céu' },
  { id: 'nevoaCor', nome: 'Névoa: cor', grupo: 'Névoa', tipo: 'mulv', neutro: [1, 1, 1], min: 0.5, max: 1.5, passo: 0.01 },
  { id: 'solNaNevoa', nome: 'Névoa: brilho do sol', grupo: 'Névoa', tipo: 'mul', neutro: 1, min: 0, max: 3, passo: 0.02 },
  { id: 'ceu', nome: 'Luz do céu (hemisfério)', grupo: 'Luz', tipo: 'mul', neutro: 1, min: 0, max: 3, passo: 0.02 },
  { id: 'reflexos', nome: 'Reflexo do céu', grupo: 'Luz', tipo: 'mul', neutro: 1, min: 0, max: 3, passo: 0.02, qualidades: [1, 2], nota: 'só Médio/Alto (PBR)' },
  { id: 'sol', nome: 'Sol/lua: intensidade', grupo: 'Luz', tipo: 'mul', neutro: 1, min: 0, max: 3, passo: 0.02 },
  { id: 'solCor', nome: 'Sol/lua: cor', grupo: 'Luz', tipo: 'mulv', neutro: [1, 1, 1], min: 0.5, max: 1.5, passo: 0.01 },
  { id: 'sombra', nome: 'Força da sombra', grupo: 'Luz', tipo: 'mul', neutro: 1, min: 0, max: 1, passo: 0.01, qualidades: [1, 2], nota: 'só Médio/Alto (o Leve não tem sombra)' },
  { id: 'vinheta', nome: 'Vinheta', grupo: 'Tela', tipo: 'add', neutro: 0, min: -0.28, max: 0.8, passo: 0.01, nota: 'soma à vinheta (0,28); −0,28 = sem vinheta' },
  { id: 'grao', nome: 'Grão', grupo: 'Tela', tipo: 'add', neutro: 0, min: -0.022, max: 0.1, passo: 0.002, qualidades: [1, 2], nota: 'só Médio/Alto (o Leve não compila o grão)' },
];
const C = Object.fromEntries(CONTROLES.map((c) => [c.id, c]));
export const LIMITES = Object.fromEntries(CONTROLES.map((c) => [c.id, { tipo: c.tipo, neutro: c.neutro, min: c.min, max: c.max, passo: c.passo, qualidades: c.qualidades || [0, 1, 2] }]));
export const FORA = { nitidez: 'precisa ler pixels vizinhos = passe de tela cheia novo (fora da regra de custo); não implementado' };

const DIR_SO_DIA = new Set(['exposicao', 'contraste']); // controles do Diretor que só valem de dia (a noite fica na regra 22–25/255)
const vec = (c) => c.tipo === 'mulv' || c.tipo === 'addv';
const mulT = (c) => c.tipo === 'mul' || c.tipo === 'mulv';
const clampN = (v, c) => Math.min(c.max, Math.max(c.min, v));
const neutroDe = (c) => (vec(c) ? c.neutro.slice() : c.neutro);
const NEUTRO_V = Object.freeze(Object.fromEntries(CONTROLES.filter(vec).map((c) => [c.id, Object.freeze(c.neutro.slice())]))); // só leitura
const ehNeutro = (c, v) => (vec(c) ? v[0] === c.neutro[0] && v[1] === c.neutro[1] && v[2] === c.neutro[2] : v === c.neutro);

// ------------------------------------------------------------------ predefinições
// Formato (o mesmo do arquivo exportado): { nome, base: {id: valor}, hora: {id: {hora: valor}}, qualidade: {"0": {base, hora}, ...} }
// Valor final = neutro ⊕ base ⊕ curva da hora ⊕ base da qualidade ⊕ curva da hora da qualidade (⊕ = × para 'mul', + para 'add').
// Curva da hora: marcas (0–24 h) interpoladas em linha reta, dando a volta em 24 h.
// "Padrão do jogo": para mudar o padrão de todos, cole aqui o JSON exportado (base/hora/qualidade). Vazio = visual da etapa4-visual-v1.
export const PADRAO_DO_JOGO = { nome: 'Padrão do jogo', base: {}, hora: {}, qualidade: {} };
export const PREDEFINICOES = {
  'Padrão do jogo': PADRAO_DO_JOGO,
  'Tarde quente': { nome: 'Tarde quente', base: {}, qualidade: {}, hora: {
    temperatura: { 11: 0, 14: 0.22, 17: 0.4, 19: 0.15, 21: 0 },
    saturacao: { 11: 0, 14: 0.06, 17: 0.1, 20: 0 },
    solNaNevoa: { 12: 1, 16: 1.5, 18: 1.8, 20: 1 },
    nevoaCor: { 12: [1, 1, 1], 17: [1.08, 1.0, 0.9], 20: [1, 1, 1] },
    luzesCor: { 12: [0, 0, 0], 17: [0.04, 0.015, -0.03], 20: [0, 0, 0] },
    sombrasCor: { 12: [0, 0, 0], 17: [-0.004, 0, 0.012], 20: [0, 0, 0] },
  } },
  'Manhã úmida': { nome: 'Manhã úmida', base: {}, qualidade: {}, hora: {
    nevoaDensidade: { 4: 1, 6: 1.9, 8: 1.7, 10.5: 1 },
    nevoaAltura: { 4: 1, 6.5: 0.55, 10.5: 1 },
    nevoaInicio: { 4: 1, 6.5: 0.6, 10.5: 1 },
    nevoaBrilho: { 4: 1, 7: 1.08, 10.5: 1 },
    saturacao: { 4: 0, 7: -0.1, 10.5: 0 },
    temperatura: { 4: 0, 7: -0.15, 10.5: 0 },
    contraste: { 4: 0, 7: -0.05, 10.5: 0 },
    sol: { 4: 1, 7: 0.8, 10.5: 1 },
  } },
  'Noite': { nome: 'Noite', base: {}, qualidade: {}, hora: { // luar mais frio; exposição +5% para o brilho seguir na regra 22–25/255
    temperatura: { 17.5: 0, 19.5: -0.45, 4.5: -0.45, 6.5: 0 },
    saturacao: { 17.5: 0, 19.5: -0.05, 4.5: -0.05, 6.5: 0 },
    pe: { 17.5: 0, 19.5: 0.06, 4.5: 0.06, 6.5: 0 },
    exposicao: { 17.5: 1, 19.5: 1.05, 4.5: 1.05, 6.5: 1 },
    vinheta: { 17.5: 0, 19.5: 0.06, 4.5: 0.06, 6.5: 0 },
    ceu: { 17.5: 1, 19.5: 1.1, 4.5: 1.1, 6.5: 1 },
  } },
};

const vazio = () => ({ nome: '', base: {}, hora: {}, qualidade: {} });
const copia = (o) => JSON.parse(JSON.stringify(o));

// limpa/valida um preset vindo de arquivo, localStorage ou do Diretor: só ids conhecidos, números finitos, dentro dos limites
export function validar(p) {
  const out = vazio();
  if (!p || typeof p !== 'object') return out;
  if (typeof p.nome === 'string') out.nome = p.nome.slice(0, 40);
  const val = (c, v) => {
    if (vec(c)) { if (!Array.isArray(v) || v.length !== 3) return undefined; const r = v.map(Number); return r.every(Number.isFinite) ? r.map((x) => clampN(x, c)) : undefined; }
    const n = Number(v); return v !== null && v !== '' && Number.isFinite(n) ? clampN(n, c) : undefined;
  };
  const camada = (src, dst) => {
    if (src && typeof src.base === 'object' && src.base) for (const k in src.base) { const c = C[k]; if (!c) continue; const v = val(c, src.base[k]); if (v !== undefined) dst.base[k] = v; }
    if (src && typeof src.hora === 'object' && src.hora) for (const k in src.hora) {
      const c = C[k], cur = src.hora[k]; if (!c || !cur || typeof cur !== 'object') continue;
      const o = {}; let n = 0;
      for (const h in cur) { const hh = Number(h); if (!(hh >= 0 && hh <= 24)) continue; const v = val(c, cur[h]); if (v !== undefined) { o[String(+hh.toFixed(2))] = v; n++; } }
      if (n) dst.hora[k] = o;
    }
  };
  camada(p, out);
  if (p.qualidade && typeof p.qualidade === 'object') for (const q of ['0', '1', '2']) {
    if (!p.qualidade[q]) continue; const d = { base: {}, hora: {} }; camada(p.qualidade[q], d);
    if (Object.keys(d.base).length || Object.keys(d.hora).length) out.qualidade[q] = d;
  }
  return out;
}
const presetVazio = (p) => !Object.keys(p.base).length && !Object.keys(p.hora).length && !Object.keys(p.qualidade).length;

// curva por hora: marcas ordenadas, interpolação linear com volta em 24 h
const _horas = new WeakMap(); // marcas ordenadas por curva (presets são trocados inteiros a cada mudança → cache sempre válido)
function curva(c, keys, h) {
  if (!keys) return undefined;
  let hs = _horas.get(keys); if (!hs) { hs = Object.keys(keys).map(Number).sort((a, b) => a - b); _horas.set(keys, hs); }
  if (!hs.length) return undefined;
  if (hs.length === 1) return keys[hs[0]];
  let ia = -1; for (let i = 0; i < hs.length; i++) if (hs[i] <= h) ia = i;
  const a = ia < 0 ? hs[hs.length - 1] - 24 : hs[ia], va = keys[ia < 0 ? hs[hs.length - 1] : hs[ia]];
  const ib = ia + 1 < hs.length ? ia + 1 : 0, b = ia + 1 < hs.length ? hs[ib] : hs[0] + 24, vb = keys[hs[ib]];
  const t = b > a ? (h - a) / (b - a) : 0;
  return vec(c) ? [0, 1, 2].map((i) => va[i] + (vb[i] - va[i]) * t) : va + (vb - va) * t;
}
function junta(c, acc, v) {
  if (v === undefined) return acc;
  if (vec(c)) { for (let i = 0; i < 3; i++) acc[i] = mulT(c) ? acc[i] * v[i] : acc[i] + v[i]; return acc; }
  return mulT(c) ? acc * v : acc + v;
}
// valor final de um controle num preset, a uma hora e qualidade; `pular` = camada deixada de fora (para inverter a conta no painel)
function valor(c, p, h, q, pular) {
  let acc = neutroDe(c);
  const Lq = p.qualidade[q];
  if (pular !== 'base') acc = junta(c, acc, p.base[c.id]);
  if (pular !== 'hora') acc = junta(c, acc, curva(c, p.hora[c.id], h));
  if (Lq && pular !== 'qbase') acc = junta(c, acc, Lq.base[c.id]);
  if (Lq && pular !== 'qhora') acc = junta(c, acc, curva(c, Lq.hora[c.id], h));
  return vec(c) ? acc.map((x) => clampN(x, c)) : clampN(acc, c);
}

const LS = 'pz_ajuste';
const ss = (t) => t * t * (3 - 2 * t);

// ------------------------------------------------------------------ sistema
export class AjusteVisual {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile;
    this.preset = vazio(); this.salvas = {};
    this.trans = null;            // { de: {id: valor}, t0, dur, resolve }
    this.comparando = false;      // segurando "Antes": mostra o Padrão do jogo
    this.aberto = false; this.minimizado = false;
    this.sombraMexida = false;
    this.ef = {}; this.efPadrao = {}; for (const c of CONTROLES) { this.ef[c.id] = neutroDe(c); this.efPadrao[c.id] = neutroDe(c); }
    this.custoInfo = { quadroMs: 0, fps: 0, desenhoMs: 0, chamadas: 0, triangulos: 0, ferramentaMs: 0, painelMs: 0, medidoEm: 0 };
    this.medirChamadas = 0; this._infoAuto = true;
    this.pedidos = []; this.ultimaLeitura = -1e9; this.ultimaMedida = null;
    this.ferrMs = 0;
    // camada do Diretor de Arte (diretor.js): {id: valor} só de controles escalares, somada por cima da predefinição.
    // Vazia = nada muda. Exposição e contraste do Diretor valem só de dia (peso pela altura do sol): à noite somem sozinhos.
    this.dir = {}; this.dirTrans = null; this.dirVazio = true;
    try { const s = JSON.parse(localStorage.getItem(LS) || 'null'); if (s) { this.preset = validar(s.atual); for (const k in s.salvas || {}) this.salvas[k.slice(0, 40)] = validar(s.salvas[k]); } } catch (e) {}
    this.padrao = validar(PADRAO_DO_JOGO); this.padraoVazio = presetVazio(this.padrao);
    // menu ≡ → Diagnóstico → "Ajuste visual" (no celular o botão fica na tela de Detalhes)
    $('dVisual')?.addEventListener('click', () => { this.g.diag?.closeSheet(); this.abrir(); });
    // PC: com o mouse travado no jogo o clique não chega aos botões; tecla V (só com o diagnóstico ligado, como T/Y) abre/fecha
    addEventListener('keydown', (e) => {
      if (e.code !== 'KeyV' || !this.g.running || !this.g.diag?.on || e.target?.tagName === 'INPUT' || e.target?.tagName === 'TEXTAREA') return;
      if (this.aberto && !this.minimizado) this.fechar(); else this.abrir();
    });
    this.vazio = presetVazio(this.preset);
    this.api = this._api();
    window.ajusteVisual = this.api;
  }
  get Q() { return this.g.Q.level; }
  get hora() { return this.g.clock.tod * 24; }

  // valores finais agora (hora e qualidade atuais), com transição. semDiretor: só a predefinição (painel, transições)
  efetivos(out = this.ef, semDiretor = false) {
    const h = this.hora, q = String(this.Q);
    const P = this.comparando ? this.padrao : this.preset;
    // predefinição vazia (o caso comum com o Diretor ligado): neutros sem criar objetos a cada quadro (menos lixo no celular)
    if (this.comparando ? this.padraoVazio : this.vazio) for (const c of CONTROLES) out[c.id] = vec(c) ? NEUTRO_V[c.id] : c.neutro;
    else for (const c of CONTROLES) out[c.id] = valor(c, P, h, q);
    const T = this.trans;
    if (T && !this.comparando) {
      const s = ss(Math.min(1, (performance.now() - T.t0) / 1000 / T.dur));
      for (const c of CONTROLES) {
        const a = T.de[c.id], b = out[c.id];
        out[c.id] = vec(c) ? b.map((x, i) => a[i] + (x - a[i]) * s) : a + (b - a) * s;
      }
      if (s >= 1) { this.trans = null; T.resolve?.(); }
    }
    if (!semDiretor && !this.comparando && !(this.dirVazio && !this.dirTrans)) this._comDiretor(out);
    return out;
  }
  // nada a aplicar? (preset vazio, sem transição, camada do Diretor vazia; ou comparando com um Padrão vazio)
  get neutro() { return this.comparando ? this.padraoVazio : this.vazio && !this.trans && this.dirVazio && !this.dirTrans; }

  // ---- camada do Diretor de Arte
  // peso de dia (0 à noite, 1 de dia): mesma conta de main.js (_sky) para `day`
  pesoDia() { const el = Math.sin((this.g.clock.tod - 0.25) * Math.PI * 2), t = Math.min(1, Math.max(0, (el + 0.12) / 0.27)); return t * t * (3 - 2 * t); }
  // valor atual da camada (com a transição dela), sem o peso do dia
  camadaDiretor() {
    const T = this.dirTrans, o = {};
    const s = T ? ss(Math.min(1, (performance.now() - T.t0) / 1000 / T.dur)) : 1;
    const ids = new Set([...Object.keys(this.dir), ...(T ? Object.keys(T.de) : [])]);
    for (const id of ids) { const c = C[id], a = T && T.de[id] !== undefined ? T.de[id] : c.neutro, b = this.dir[id] !== undefined ? this.dir[id] : c.neutro; o[id] = a + (b - a) * s; }
    if (T && s >= 1) { this.dirTrans = null; T.resolve?.(); }
    return o;
  }
  _comDiretor(out) {
    const L = this.camadaDiretor(); let w = -1;
    for (const id in L) {
      const c = C[id]; let v = L[id];
      if (DIR_SO_DIA.has(id)) { if (w < 0) w = this.pesoDia(); v = mulT(c) ? 1 + (v - 1) * w : v * w; }
      out[id] = clampN(junta(c, out[id], v), c);
    }
  }
  // valores: {id: valor} (só controles escalares; null/neutro apaga). Substitui a camada inteira. Promise no fim da transição.
  setCamadaDiretor(valores, opts = {}) {
    const de = this.camadaDiretor(), novo = {};
    for (const id in valores || {}) {
      const c = C[id], v = valores[id]; if (!c || vec(c) || v === null || v === undefined || !Number.isFinite(+v)) continue;
      const x = clampN(+v, c); if (Math.abs(x - c.neutro) > 1e-6) novo[id] = +x.toFixed(4);
    }
    this.dirTrans?.resolve?.(); this.dirTrans = null;
    this.dir = novo; this.dirVazio = !Object.keys(novo).length;
    const seg = +opts.transicao || 0;
    const dif = (id) => Math.abs((de[id] ?? C[id].neutro) - (novo[id] ?? C[id].neutro)) > 1e-6; // chaves das duas camadas (uma nova chave também transita)
    if (seg > 0 && [...Object.keys(de), ...Object.keys(novo)].some(dif)) return new Promise((res) => { this.dirTrans = { de, t0: performance.now(), dur: seg, resolve: res }; });
    return Promise.resolve();
  }

  // chamado no fim do _sky (depois de atmosUpdate e das luzes); os valores-base são recalculados pelo jogo a cada quadro
  aplicar() {
    if (this.neutro) {
      if (ATM.gradeC.z) ATM.gradeC.z = 0;
      if (this.sombraMexida) { this.sombraMexida = false; this.g.sun.shadow.intensity = 1; }
      return;
    }
    const t0 = performance.now();
    const G = this.g, e = this.efetivos(), Q = this.Q, r = G.renderer;
    r.toneMappingExposure *= e.exposicao;
    const A = ATM.gradeA;
    A.x += e.saturacao; A.y += e.contraste; A.z += e.vinheta; A.w = Math.max(0, A.w + (Q >= 1 ? e.grao : 0));
    ATM.lift.x += e.sombrasCor[0]; ATM.lift.y += e.sombrasCor[1]; ATM.lift.z += e.sombrasCor[2];
    ATM.gain.x += e.luzesCor[0]; ATM.gain.y += e.luzesCor[1]; ATM.gain.z += e.luzesCor[2];
    const T = e.temperatura, M = e.matiz;
    ATM.tint.x = 1 + 0.1 * T + 0.03 * M; ATM.tint.y = 1 - 0.06 * M; ATM.tint.z = 1 - 0.1 * T + 0.03 * M;
    ATM.gradeC.x = e.pe; ATM.gradeC.y = e.ombro; ATM.gradeC.z = e.pe || e.ombro || T || M ? 1 : 0;
    const F = ATM.fogP;
    F.z *= e.nevoaDensidade; F.w *= e.nevoaAltura; F.x = Math.min(F.x * e.nevoaInicio, F.y * 0.95);
    ATM.sunDir.w *= e.solNaNevoa;
    const fc = G.scene.fog.color, nb = e.nevoaBrilho, nc = e.nevoaCor;
    fc.r *= nc[0] * nb; fc.g *= nc[1] * nb; fc.b *= nc[2] * nb;
    const uf = G.skySys?.sky?.material?.uniforms?.uFog; if (uf) uf.value.copy(fc); // horizonte do céu = cor da névoa
    G.hemi.intensity *= e.ceu;
    if (Q >= 1) G.scene.environmentIntensity *= e.reflexos;
    G.sun.intensity *= e.sol;
    G.sun.color.r *= e.solCor[0]; G.sun.color.g *= e.solCor[1]; G.sun.color.b *= e.solCor[2];
    if (Q >= 1) { G.sun.shadow.intensity = e.sombra; this.sombraMexida = true; }
    this.ferrMs = this.ferrMs * 0.9 + (performance.now() - t0) * 0.1;
  }

  // ---- ganchos do desenho (main.js _render): contagem de chamadas só com o painel aberto ou a pedido; leitura da tela
  antesDoDesenho(r) {
    if (!(this.aberto && !this.minimizado) && this.medirChamadas <= 0) return;
    this._infoAuto = r.info.autoReset; r.info.autoReset = false; r.info.reset(); this._contando = true;
  }
  depoisDoDesenho(r) {
    if (this._contando) {
      this._contando = false; this.medirChamadas--;
      const I = this.custoInfo; I.chamadas = r.info.render.calls; I.triangulos = r.info.render.triangles; r.info.autoReset = this._infoAuto;
      I.quadroMs = this.g.frameAvg; I.fps = 1000 / Math.max(1, this.g.frameAvg); I.desenhoMs = this.g.prof?.render || 0; I.ferramentaMs = this.ferrMs; I.painelMs = this.uiMs || 0; I.medidoEm = performance.now();
    }
    if (this.pedidos.length && performance.now() - this.ultimaLeitura >= 500) this._ler(r);
  }

  // ---- medir a tela: imagem reduzida (64×36), lida logo depois do desenho (mesma tarefa, o buffer ainda vale); no máximo 2 por segundo
  medirTela(opts = {}) {
    return new Promise((resolve, reject) => {
      // pausado o laço continua desenhando: o pedido sai no próximo quadro do mesmo jeito
      this.pedidos.push({ resolve, reject, w: Math.max(8, Math.min(256, opts.largura | 0 || 64)), h: Math.max(8, Math.min(256, opts.altura | 0 || 36)) });
    });
  }
  _ler(r) {
    const t0 = performance.now(); this.ultimaLeitura = t0;
    const lote = this.pedidos.splice(0);
    const { w, h } = lote[0];
    try {
      if (!this.cv || this.cv.width !== w || this.cv.height !== h) { this.cv = document.createElement('canvas'); this.cv.width = w; this.cv.height = h; this.cx = this.cv.getContext('2d'); }
      this.cx.drawImage(r.domElement, 0, 0, w, h);
      const d = this.cx.getImageData(0, 0, w, h).data;
      const m = medidas(d, w, h);
      m.ms = +(performance.now() - t0).toFixed(2); m.hora = this.g.clock.hhmm; m.qualidade = this.Q; m.comparando = this.comparando; m.quando = Date.now();
      this.ultimaMedida = m;
      for (const p of lote) p.resolve(m);
    } catch (e) { for (const p of lote) p.reject(e); }
  }

  // ---- mudar parâmetros
  _mudou() {
    this.vazio = presetVazio(this.preset);
    clearTimeout(this._salvarT); this._salvarT = setTimeout(() => this._gravar(), 400);
    this.ui?.refrescar(true);
  }
  _gravar() { try { localStorage.setItem(LS, JSON.stringify({ versao: 1, atual: this.preset, salvas: this.salvas })); } catch (e) {} }
  _comTransicao(novo, seg) {
    const de = {}; if (seg > 0) { const e = this.efetivos({}, true); for (const c of CONTROLES) de[c.id] = vec(c) ? e[c.id].slice() : e[c.id]; }
    this.trans?.resolve?.();
    this.preset = novo; this.trans = null;
    let p = Promise.resolve();
    if (seg > 0) p = new Promise((res) => { this.trans = { de, t0: performance.now(), dur: seg, resolve: res }; });
    this._mudou();
    return p;
  }
  // parcial: {id: valor} (vai para a base) ou {base, hora, qualidade}; null apaga. opts: {transicao (s), substituir}
  setParams(parcial, opts = {}) {
    let p = opts.substituir ? vazio() : copia(this.preset);
    const flat = parcial && !('base' in parcial || 'hora' in parcial || 'qualidade' in parcial);
    const src = flat ? { base: parcial } : (parcial || {});
    const del = (o, k, v) => { if (v === null) { delete o[k]; return true; } return false; };
    for (const k in src.base || {}) if (C[k] && !del(p.base, k, src.base[k])) p.base[k] = src.base[k];
    for (const k in src.hora || {}) if (C[k] && !del(p.hora, k, src.hora[k])) p.hora[k] = Object.assign(p.hora[k] || {}, src.hora[k]);
    for (const q in src.qualidade || {}) {
      const s = src.qualidade[q]; if (!s) { delete p.qualidade[q]; continue; }
      const d = p.qualidade[q] || (p.qualidade[q] = { base: {}, hora: {} });
      for (const k in s.base || {}) if (C[k] && !del(d.base, k, s.base[k])) d.base[k] = s.base[k];
      for (const k in s.hora || {}) if (C[k] && !del(d.hora, k, s.hora[k])) d.hora[k] = Object.assign(d.hora[k] || {}, s.hora[k]);
    }
    if (typeof src.nome === 'string') p.nome = src.nome;
    return this._comTransicao(validar(p), +opts.transicao || 0);
  }
  // muda o valor FINAL de um controle agora. escopo: 'tudo' (base), 'hora' (marca na hora cheia mais próxima),
  // 'qualidade' (base da qualidade atual), 'hora+qualidade'.
  setEfetivo(id, alvo, opts = {}) {
    const c = C[id]; if (!c) throw new Error('controle desconhecido: ' + id);
    const esc = opts.escopo || 'tudo', q = String(this.Q), H = Math.round(this.hora) % 24;
    const camada = { tudo: 'base', hora: 'hora', qualidade: 'qbase', 'hora+qualidade': 'qhora' }[esc];
    if (!camada) throw new Error('escopo inválido: ' + esc);
    const p = copia(this.preset);
    // valor das outras camadas nessa hora → valor que a camada escolhida precisa ter
    const outras = valor(c, p, H, q, camada);
    const alvoC = vec(c) ? alvo.map((x) => clampN(+x, c)) : clampN(+alvo, c);
    const inv = (a, o) => (mulT(c) ? (o ? a / o : a) : a - o);
    const v = vec(c) ? alvoC.map((a, i) => clampN(inv(a, outras[i]), c)) : clampN(inv(alvoC, outras), c);
    const L = camada === 'qbase' || camada === 'qhora' ? (p.qualidade[q] || (p.qualidade[q] = { base: {}, hora: {} })) : p;
    if (camada === 'base' || camada === 'qbase') {
      if (ehNeutro(c, v)) delete L.base[id]; else L.base[id] = v;
    } else {
      // primeira marca: âncoras neutras a ±3 h para o ajuste valer só em volta desta hora
      const cur = L.hora[id] || (L.hora[id] = {});
      if (!Object.keys(cur).length) { cur[String((H + 21) % 24)] = neutroDe(c); cur[String((H + 3) % 24)] = neutroDe(c); }
      cur[String(H)] = v;
      if (Object.values(cur).every((x) => ehNeutro(c, x))) delete L.hora[id];
    }
    return this._comTransicao(validar(p), +opts.transicao || 0);
  }
  limparControle(id) {
    const p = copia(this.preset);
    delete p.base[id]; delete p.hora[id]; for (const q in p.qualidade) { delete p.qualidade[q].base[id]; delete p.qualidade[q].hora[id]; }
    return this._comTransicao(validar(p), 0);
  }
  zerar(opts = {}) { return this._comTransicao(vazio(), +opts.transicao || 0); }
  predefinicoes() { return { jogo: Object.keys(PREDEFINICOES), jogador: Object.keys(this.salvas) }; }
  aplicarPredefinicao(nome, opts = {}) {
    const src = this.salvas[nome] || PREDEFINICOES[nome];
    if (!src) throw new Error('predefinição desconhecida: ' + nome);
    const p = validar(src); p.nome = nome;
    return this._comTransicao(p, +opts.transicao || 0);
  }
  salvarPredefinicao(nome) {
    nome = String(nome || '').trim().slice(0, 40); if (!nome) throw new Error('nome vazio');
    if (PREDEFINICOES[nome]) throw new Error('nome reservado: ' + nome);
    const p = copia(this.preset); p.nome = nome; this.salvas[nome] = p; this.preset.nome = nome; this._gravar(); this.ui?.refrescar(true); return nome;
  }
  apagarPredefinicao(nome) { const ok = !!this.salvas[nome]; delete this.salvas[nome]; this._gravar(); this.ui?.refrescar(true); return ok; }
  exportarJSON() { const p = copia(this.preset); return JSON.stringify({ formato: 'palhocaz-ajuste-visual', versao: 1, ...p }, null, 1); }
  importarJSON(txt, opts = {}) {
    let o; try { o = JSON.parse(txt); } catch (e) { throw new Error('arquivo não é JSON'); }
    const p = validar(o);
    return this._comTransicao(p, +opts.transicao || 0);
  }
  custo(opts = {}) {
    if (opts.medir !== false) this.medirChamadas = Math.max(this.medirChamadas, 30);
    const I = this.custoInfo;
    return { quadroMs: +I.quadroMs.toFixed(2), fps: +I.fps.toFixed(1), desenhoMs: +I.desenhoMs.toFixed(2), chamadas: I.chamadas, triangulos: I.triangulos, ferramentaMs: +I.ferramentaMs.toFixed(3), painelMs: +I.painelMs.toFixed(2), medidoHaMs: I.medidoEm ? Math.round(performance.now() - I.medidoEm) : null };
  }
  estado() {
    return { aberto: this.aberto, minimizado: this.minimizado, comparando: this.comparando, semAjuste: this.neutro, emTransicao: !!this.trans, diretorVazio: this.dirVazio && !this.dirTrans,
      hora: +this.hora.toFixed(2), qualidade: this.Q, qualidadeNome: Q_NOMES[this.Q], predefinicao: this.preset.nome || '' };
  }
  setComparar(v) { this.comparando = !!v; this.ui?.refrescar(false); }

  // ---- painel
  abrir() {
    if (!this.ui) this.ui = new Painel(this); this.aberto = true; this.minimizado = false; this.ui.mostrar();
    try { document.exitPointerLock?.(); } catch (e) {} // PC: cursor livre para usar o painel (o jogo não pausa com o painel aberto)
  }
  fechar() { this.aberto = false; this.setComparar(false); this.ui?.mostrar(); }
  minimizar(v = true) { if (!this.aberto) return; this.minimizado = v; this.ui?.mostrar(); }

  _api() {
    const S = this;
    return {
      versao: 1,
      controles: () => copia(CONTROLES),
      limites: copia(LIMITES),
      foraDoAjuste: copia(FORA),
      getParams: () => copia(S.preset),
      getEfetivos: () => copia(S.efetivos({})),
      setParams: (parcial, opts) => S.setParams(parcial, opts),
      setEfetivo: (id, valor, opts) => S.setEfetivo(id, valor, opts),
      zerar: (opts) => S.zerar(opts),
      predefinicoes: () => S.predefinicoes(),
      aplicarPredefinicao: (nome, opts) => S.aplicarPredefinicao(nome, opts),
      salvarPredefinicao: (nome) => S.salvarPredefinicao(nome),
      exportarJSON: () => S.exportarJSON(),
      importarJSON: (txt, opts) => S.importarJSON(txt, opts),
      medirTela: (opts) => S.medirTela(opts),
      // camada do Diretor de Arte (por cima da predefinição; exposição/contraste só de dia)
      camadaDiretor: () => S.camadaDiretor(),
      setCamadaDiretor: (valores, opts) => S.setCamadaDiretor(valores, opts),
      custo: (opts) => S.custo(opts),
      estado: () => S.estado(),
      comparar: (v) => S.setComparar(v),
      abrir: () => S.abrir(), fechar: () => S.fechar(), minimizar: (v) => S.minimizar(v),
    };
  }
}

// estatísticas de uma imagem RGBA sRGB 0–255 (mesmas definições de test/etapa4/capturas.mjs; rgbLin como tools/realismo/extrair.py)
export function medidas(d, w, h) {
  const n = w * h, hist = new Array(16).fill(0); let s = 0, s2 = 0, sat = 0, pr = 0, es = 0, R = 0, Gs = 0, B = 0, sup = 0, inf = 0, nSup = 0;
  let lr = 0, lg = 0, lb = 0, nl = 0; // cor média LINEAR sem pretos/estourados (12 < Y' < 245), como temp_k em tools/realismo/extrair.py
  const lum = new Float32Array(n);
  for (let i = 0, j = 0; i < d.length; i += 4, j++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b; lum[j] = y;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    s += y; s2 += y * y; sat += mx ? (mx - mn) / mx : 0; R += r; Gs += g; B += b;
    if (y <= 8) pr++; if (y >= 250) es++;
    hist[Math.min(15, (y / 16) | 0)]++;
    if (j < n / 3) { sup += y; nSup++; } else inf += y;
    if (y > 12 && y < 245) { lr += LIN[r]; lg += LIN[g]; lb += LIN[b]; nl++; }
  }
  const m = s / n, sorted = Array.from(lum).sort((a, b) => a - b);
  return {
    largura: w, altura: h, lum: +m.toFixed(1), contraste: +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(1),
    p5: Math.round(sorted[Math.floor(n * 0.05)]), p50: Math.round(sorted[Math.floor(n * 0.5)]), p95: Math.round(sorted[Math.floor(n * 0.95)]),
    sat: +(sat / n).toFixed(3), rgb: [+(R / n).toFixed(1), +(Gs / n).toFixed(1), +(B / n).toFixed(1)],
    preto_pct: +(100 * pr / n).toFixed(2), estourado_pct: +(100 * es / n).toFixed(2),
    lumTercoSuperior: +(sup / Math.max(1, nSup)).toFixed(1), lumResto: +(inf / Math.max(1, n - nSup)).toFixed(1),
    histograma: hist.map((v) => +(v / n).toFixed(4)),
    rgbLin: nl > 100 ? [+(lr / nl).toFixed(5), +(lg / nl).toFixed(5), +(lb / nl).toFixed(5)] : null,
  };
}
const LIN = Float32Array.from({ length: 256 }, (_, v) => (v <= 10.31475 ? v / 255 / 12.92 : Math.pow((v / 255 + 0.055) / 1.055, 2.4)));

// ------------------------------------------------------------------ painel (DOM próprio; CSS injetado aqui para não mexer no HUD)
const CSS = `
#ajRoot { position: fixed; inset: 0; pointer-events: none; z-index: 12; font-family: var(--font-body, system-ui); color: var(--ink, #e9e4d4); }
#ajPanel { position: absolute; left: var(--sl, 12px); top: var(--st, 8px); bottom: var(--sb, 8px); width: min(360px, calc(50vw - var(--sl, 12px) - 24px));
  background: rgba(12,14,11,.88); border-radius: 8px; box-shadow: inset 0 0 0 1px rgba(233,228,212,.26); pointer-events: auto;
  display: flex; flex-direction: column; overflow: hidden; font-size: 13px; touch-action: pan-y; }
#ajHead { display: flex; align-items: center; gap: 6px; padding: 6px 8px; border-bottom: 1px solid rgba(233,228,212,.14); flex: none; }
#ajHead b { font-family: var(--font-display, Impact); font-weight: 400; color: var(--hazard, #e8b923); font-size: 15px; letter-spacing: .04em; }
#ajHead span { color: var(--muted, #a39f8c); font-size: 12px; margin-right: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#ajBody { overflow-y: auto; padding: 6px 8px 10px; display: grid; gap: 6px; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; }
#ajRoot button, #ajRoot select, #ajRoot input[type=text] { font: inherit; font-size: 13px; color: var(--ink, #e9e4d4); background: #2a2f25; border: 1px solid rgba(233,228,212,.2);
  border-radius: 4px; min-height: 30px; padding: 0 8px; touch-action: manipulation; }
#ajRoot button { cursor: pointer; font-weight: 600; }
#ajRoot button.ac { background: var(--hazard, #e8b923); color: #160d0b; border: 0; }
#ajRoot .row { display: flex; gap: 5px; flex-wrap: wrap; align-items: center; }
#ajRoot .row > select, #ajRoot .row > input[type=text] { flex: 1 1 110px; min-width: 0; }
#ajRoot details { background: rgba(233,228,212,.04); border-radius: 5px; padding: 2px 6px 4px; }
#ajRoot summary { cursor: pointer; font-weight: 700; padding: 5px 0; color: var(--hazard, #e8b923); letter-spacing: .04em; }
.ajC { display: grid; grid-template-columns: minmax(0,1fr) auto; gap: 0 6px; padding: 3px 0; }
.ajC label { font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ajC label.mx { color: var(--hazard, #e8b923); }
.ajC output { font-size: 12px; font-variant-numeric: tabular-nums; color: var(--muted, #a39f8c); }
.ajC .sl { grid-column: 1 / -1; display: grid; grid-auto-flow: column; gap: 4px; }
.ajC input[type=range] { width: 100%; height: 26px; margin: 0; accent-color: var(--hazard, #e8b923); touch-action: none; }
.ajC.off { opacity: .45; }
#ajCusto, #ajMed { font-size: 11px; color: var(--muted, #a39f8c); font-variant-numeric: tabular-nums; line-height: 1.35; }
#ajHist { width: 100%; height: 34px; display: block; }
#ajTxt { width: 100%; font: 11px monospace; background: #111; color: var(--ink, #e9e4d4); border: 1px solid rgba(233,228,212,.2); }
#ajMini { position: absolute; left: var(--sl, 12px); top: calc(50% - 58px); display: grid; gap: 4px; pointer-events: auto; }
#ajMini button { min-height: 34px; padding: 0 10px; background: rgba(12,14,11,.8); }
#ajAntes.on, #ajMiniAntes.on { background: var(--hazard, #e8b923); color: #160d0b; }
#ajDirTxt { white-space: pre-line; }
#ajRoot .nota { font-size: 11px; color: var(--muted, #a39f8c); }
`;

class Painel {
  constructor(S) {
    this.S = S; const g = S.g;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const root = this.root = document.createElement('div'); root.id = 'ajRoot';
    const grupos = [...new Set(CONTROLES.map((c) => c.grupo))];
    root.innerHTML = `
<div id="ajPanel" role="dialog" aria-label="Ajuste visual">
  <div id="ajHead"><b>AJUSTE VISUAL</b><span id="ajInfo"></span>
    <button type="button" id="ajAntes" title="Segure para ver o Padrão do jogo">Antes</button>
    <button type="button" id="ajMin" title="Minimizar" aria-label="Minimizar">–</button>
    <button type="button" id="ajFechar" title="Fechar" aria-label="Fechar">×</button></div>
  <div id="ajBody">
    <div class="row"><select id="ajPre" aria-label="Predefinição"></select><button type="button" id="ajAplicar">Aplicar</button><button type="button" id="ajZerar">Zerar</button></div>
    <div class="row"><select id="ajEscH" aria-label="Vale para que horas"><option value="todas">Todas as horas</option><option value="esta">Só esta hora</option></select>
      <select id="ajEscQ" aria-label="Vale para que qualidade"><option value="todas">Todas as qualidades</option><option value="esta">Só esta qualidade</option></select></div>
    <div class="nota">"Só esta hora": marca na hora cheia, some em 3 h para cada lado. Toque duplo no nome zera o controle. Nome em amarelo = mexido.</div>
    ${grupos.map((gr, i) => `<details${i === 0 ? ' open' : ''}><summary>${gr}</summary>${CONTROLES.filter((c) => c.grupo === gr).map((c) => this._ctl(c)).join('')}</details>`).join('')}
    <details><summary>Salvar, exportar, importar</summary>
      <div class="row"><input type="text" id="ajNome" maxlength="40" placeholder="Nome da predefinição" aria-label="Nome da predefinição"><button type="button" id="ajSalvar">Salvar</button><button type="button" id="ajApagar">Apagar</button></div>
      <div class="row"><button type="button" id="ajExp">Exportar JSON</button><button type="button" id="ajImpArq">Importar arquivo</button><button type="button" id="ajImpTxt">Aplicar texto</button>
        <input type="file" id="ajArq" accept=".json,application/json" hidden></div>
      <textarea id="ajTxt" rows="4" placeholder="JSON exportado aparece aqui; cole aqui um JSON para aplicar"></textarea>
      <div class="nota" id="ajMsg"></div></details>
    <details open><summary>Diretor de Arte</summary>
      <div class="row"><button type="button" id="ajDir">Diretor: ligado</button></div>
      <div id="ajDirTxt" class="nota"></div></details>
    <details open><summary>Custo e medida da tela</summary>
      <div id="ajCusto"></div>
      <div class="row"><button type="button" id="ajMedir">Medir tela (64×36)</button></div>
      <canvas id="ajHist" width="160" height="34"></canvas><div id="ajMed"></div>
      <div class="nota">Nitidez: fora (precisaria de um passe de tela cheia a mais).</div></details>
  </div>
</div>
<div id="ajMini" hidden><button type="button" id="ajAbrir">Ajuste ▸</button><button type="button" id="ajMiniAntes">Antes</button></div>`;
    document.body.appendChild(root);
    this.inputs = {};
    for (const c of CONTROLES) {
      const el = root.querySelector(`[data-aj="${c.id}"]`);
      const ins = [...el.querySelectorAll('input')];
      this.inputs[c.id] = { el, ins, out: el.querySelector('output'), lab: el.querySelector('label') };
      for (const inp of ins) {
        inp.addEventListener('input', () => {
          const v = vec(c) ? ins.map((x) => +x.value) : +ins[0].value;
          this.ativo = c.id; S.setEfetivo(c.id, v, { escopo: this._escopo() }); this._valor(c, v);
        });
        inp.addEventListener('change', () => { this.ativo = null; });
      }
      el.querySelector('label').addEventListener('dblclick', () => S.limparControle(c.id));
      let tq = 0; el.querySelector('label').addEventListener('touchend', () => { const n = performance.now(); if (n - tq < 350) S.limparControle(c.id); tq = n; });
    }
    const on = (id, f) => $(id).addEventListener('click', f);
    on('ajFechar', () => S.fechar());
    on('ajMin', () => S.minimizar(true));
    on('ajAbrir', () => S.minimizar(false));
    on('ajAplicar', () => { const n = $('ajPre').value; if (n) S.aplicarPredefinicao(n, { transicao: 1.5 }); });
    on('ajZerar', () => S.zerar({ transicao: 1 }));
    on('ajSalvar', () => { try { const n = S.salvarPredefinicao($('ajNome').value); this._msg(`Salva no aparelho: ${n}`); } catch (e) { this._msg(e.message); } });
    on('ajApagar', () => { const n = $('ajNome').value.trim() || $('ajPre').value; this._msg(S.apagarPredefinicao(n) ? `Apagada: ${n}` : `Não é do jogador: ${n}`); });
    on('ajExp', () => {
      const t = S.exportarJSON(); $('ajTxt').value = t;
      try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([t], { type: 'application/json' })); a.download = `ajuste_${(S.preset.nome || 'visual').replace(/[^\w-]+/g, '_')}.json`; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); this._msg('Exportado (arquivo e texto acima).'); }
      catch (e) { this._msg('Download bloqueado: copie o texto acima.'); }
    });
    on('ajImpArq', () => $('ajArq').click());
    $('ajArq').addEventListener('change', () => {
      const f = $('ajArq').files[0]; if (!f) return;
      const rd = new FileReader(); rd.onload = () => { try { S.importarJSON(String(rd.result), { transicao: 1 }); $('ajTxt').value = String(rd.result); this._msg('Importado: ' + f.name); } catch (e) { this._msg(e.message); } };
      rd.readAsText(f); $('ajArq').value = '';
    });
    on('ajImpTxt', () => { try { S.importarJSON($('ajTxt').value, { transicao: 1 }); this._msg('Aplicado.'); } catch (e) { this._msg(e.message); } });
    on('ajDir', () => { const D = g.diretor; if (!D) return; D.ligar(!D.ligado); const sel = $('dirSel'); if (sel) sel.value = D.ligado ? '1' : '0'; });
    on('ajMedir', () => S.medirTela().then((m) => this._medida(m), (e) => this._msg(e.message)));
    // segurar = ver o Padrão do jogo
    for (const id of ['ajAntes', 'ajMiniAntes']) {
      const b = $(id);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); S.setComparar(true); try { b.setPointerCapture(e.pointerId); } catch (er) {} });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, () => S.setComparar(false));
      b.style.touchAction = 'none';
    }
    // digitar o nome não move o jogador
    $('ajNome').addEventListener('focus', () => { g.input.enabled = false; });
    $('ajNome').addEventListener('blur', () => { if (g.running && !g.invUI?.open && !g.hud?.menuOpen && !g.diag?.modal) g.input.enabled = true; });
    $('ajNome').addEventListener('keydown', (e) => e.stopPropagation());
    // toques no painel não chegam ao joystick/olhar
    for (const ev of ['touchstart', 'touchmove', 'mousedown', 'wheel']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    this.t = setInterval(() => this.refrescar(false), 250);
    this.refrescar(true);
  }
  _ctl(c) {
    const ns = vec(c) ? [0, 1, 2] : [0];
    const rot = vec(c) ? ['R', 'G', 'B'] : [''];
    return `<div class="ajC" data-aj="${c.id}" title="${(c.nota || '').replace(/"/g, '')}"><label>${c.nome}</label><output></output><div class="sl">${ns.map((i) =>
      `<input type="range" min="${c.min}" max="${c.max}" step="${c.passo}" aria-label="${c.nome}${rot[i] ? ' ' + rot[i] : ''}">`).join('')}</div></div>`;
  }
  _escopo() { const h = $('ajEscH').value === 'esta', q = $('ajEscQ').value === 'esta'; return h && q ? 'hora+qualidade' : h ? 'hora' : q ? 'qualidade' : 'tudo'; }
  _msg(t) { $('ajMsg').textContent = t; }
  _valor(c, v) { const I = this.inputs[c.id]; const f = (x) => (+x).toFixed(c.passo < 0.01 ? 3 : 2); I.out.textContent = vec(c) ? v.map(f).join(' ') : f(v); }
  mostrar() {
    const S = this.S;
    this.root.hidden = !S.aberto;
    $('ajPanel').hidden = S.minimizado; $('ajMini').hidden = !S.minimizado;
    this.refrescar(true);
  }
  refrescar(tudo) {
    const S = this.S, g = S.g, t0 = performance.now();
    if (!S.aberto) return;
    const vis = g.running && !g.player.dead;
    this.root.style.display = vis ? '' : 'none';
    $('ajAntes').classList.toggle('on', S.comparando); $('ajMiniAntes').classList.toggle('on', S.comparando);
    if (!vis || S.minimizado) return;
    $('ajInfo').textContent = `${g.clock.hhmm} · ${Q_NOMES[S.Q]}${S.preset.nome ? ' · ' + S.preset.nome : ''}${S.comparando ? ' · PADRÃO' : ''}`;
    if (tudo) {
      const sel = $('ajPre'), cur = sel.value, P = S.predefinicoes();
      sel.innerHTML = `<optgroup label="Do jogo">${P.jogo.map((n) => `<option>${n}</option>`).join('')}</optgroup>` + (P.jogador.length ? `<optgroup label="Minhas (aparelho)">${P.jogador.map((n) => `<option></option>`).join('')}</optgroup>` : '');
      const ops = sel.querySelectorAll('optgroup')[1]?.children || []; P.jogador.forEach((n, i) => { ops[i].textContent = n; });
      sel.value = cur || P.jogo[0]; if (!sel.value) sel.selectedIndex = 0;
    }
    const e = S.efetivos({}, true); // deslizadores = ajuste do jogador (a camada do Diretor aparece na seção dele)
    const P = S.preset, q = String(S.Q);
    for (const c of CONTROLES) {
      const I = this.inputs[c.id], v = e[c.id];
      I.el.classList.toggle('off', !!c.qualidades && !c.qualidades.includes(S.Q));
      const mex = P.base[c.id] !== undefined || P.hora[c.id] !== undefined || !!(P.qualidade[q] && (P.qualidade[q].base[c.id] !== undefined || P.qualidade[q].hora[c.id] !== undefined));
      I.lab.classList.toggle('mx', mex);
      if (this.ativo === c.id) continue;
      if (vec(c)) I.ins.forEach((x, i) => { x.value = v[i]; }); else I.ins[0].value = v;
      this._valor(c, v);
    }
    const D = g.diretor;
    if (D) { $('ajDir').textContent = `Diretor: ${D.ligado ? 'ligado' : 'desligado'}`; $('ajDir').classList.toggle('ac', D.ligado); $('ajDirTxt').textContent = D.resumo().join('\n'); }
    const k = S.custo({ medir: true });
    $('ajCusto').textContent = `Quadro ${k.quadroMs.toFixed(1)} ms (${k.fps.toFixed(0)} fps) · desenho (CPU) ${k.desenhoMs.toFixed(1)} ms · chamadas ${k.chamadas} (com sombra) · triângulos ${(k.triangulos / 1000).toFixed(0)} mil · ajuste por quadro ${k.ferramentaMs.toFixed(3)} ms · painel ${k.painelMs.toFixed(1)} ms a cada 0,25 s`;
    S.uiMs = (S.uiMs || 0) * 0.8 + (performance.now() - t0) * 0.2; // atualização do painel (4×/s)
  }
  _medida(m) {
    $('ajMed').textContent = `brilho ${m.lum} · contraste ${m.contraste} · p5/p50/p95 ${m.p5}/${m.p50}/${m.p95} · saturação ${m.sat} · pretos ${m.preto_pct}% · estourados ${m.estourado_pct}% · leitura ${m.ms} ms`;
    const cv = $('ajHist'), x = cv.getContext('2d'), W = cv.width, H = cv.height, mx = Math.max(...m.histograma) || 1;
    x.clearRect(0, 0, W, H); x.fillStyle = '#e8b923';
    m.histograma.forEach((v, i) => { const h = v / mx * (H - 2); x.fillRect(i * W / 16 + 1, H - h, W / 16 - 2, h); });
  }
}
