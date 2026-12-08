// Diretor de Arte (Etapa 4b) — gratuito, sem IA externa, sem rede depois de abrir o jogo.
// Especificação: docs/etapa4/PEDIDO_FERRAMENTA_GRAFICA.md ("Revisão: sem gastar o uso do Claude"). Documento: docs/etapa4/DIRETOR.md.
//
// O que faz: algumas vezes por minuto (e logo depois de mudar de lugar, de faixa de hora, de clima ou de qualidade) mede a
// própria tela numa imagem reduzida (window.ajusteVisual.medirTela), compara com a memória de realismo (game/data/realismo.json,
// números tirados de fotos reais do litoral de SC) para a hora e o clima atuais e mexe em 4 controles do Ajuste Visual em passos
// pequenos, com transição de alguns segundos:
//   exposição (brilho médio) · contraste (desvio do brilho) · saturação · temperatura (só se sair da faixa das fotos).
// Regras de segurança:
//   - Exposição e contraste do Diretor só valem de dia (peso pela altura do sol, em ajuste.js): a noite fica na regra 22–25/255.
//   - Limites estreitos (LIM/LIM_NOITE), passo máximo por decisão, zona morta em volta do alvo, média das leituras,
//     e trava contra vai-e-volta (controle que troca de sentido 2 vezes fica parado naquele lugar/hora por um tempo).
//   - Tela escura/estourada: com muitos pixels pretos/estourados de dia, só mexe no sentido que corrige.
//   - Custo: só uniforms (nada recompila, nenhum desenho novo). A leitura da tela força uma espera da GPU: o intervalo cresce
//     com o tempo da leitura (média por quadro ≈ 0) e, se ela for cara demais no aparelho, o Diretor para sozinho.
//     Se o tempo de quadro piorar depois de um passo, desfaz o passo e espera.
//   - Desligado (menu): a camada do Diretor fica vazia → a imagem é exatamente o padrão do jogo.
//   - Com um ajuste próprio do jogador no painel, o Diretor pausa e tira a camada dele (quem manda é o jogador).
// Memória no aparelho (localStorage 'pz_diretor_mem', com try/catch, no máximo MEM_MAX lugares): valores por célula do mapa
// (CEL m) × faixa de hora × clima × qualidade, e uma média por faixa de hora × clima × qualidade para lugares novos.
// O modo que consultaria o Claude com a foto da tela NÃO existe aqui (sem `sample`, sem custo).

const CEL = 120;          // tamanho da célula de memória (m)
const MEM_MAX = 300;      // lugares guardados (os mais antigos saem primeiro)
const LS_LIGADO = 'pz_diretor', LS_MEM = 'pz_diretor_mem';
const CTRL = ['exposicao', 'contraste', 'saturacao', 'temperatura'];
const LIM = { exposicao: [0.85, 1.2], contraste: [-0.12, 0.15], saturacao: [-0.15, 0.25], temperatura: [-0.25, 0.25] };
const LIM_NOITE = { exposicao: [1, 1], contraste: [0, 0], saturacao: [-0.08, 0.08], temperatura: [-0.15, 0.15] };
const VEL = 0.02; // mudança máxima por segundo na volta à memória (em unidades de exposição; os outros controles na mesma proporção do passo)
const PASSO = { exposicao: 0.05, contraste: 0.03, saturacao: 0.04, temperatura: 0.04 }; // máximo por decisão
const NOMES = { exposicao: 'exposição', contraste: 'contraste', saturacao: 'saturação', temperatura: 'temperatura' };
const NEUTRO = { exposicao: 1, contraste: 0, saturacao: 0, temperatura: 0 };
const CLIMA = { sol: 'sol', nublado: 'nublado', encoberto: 'nublado' }; // o jogo não tem chuva; "encoberto" = nublado fechado
const DIA_FOTO = new Set(['manha', 'meio_dia', 'tarde']); // faixas cobertas por extra.dia (fotos de dia sem hora certa)

const r3 = (x) => Math.round(x * 1000) / 1000;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const fmt = (id, v) => (id === 'exposicao' ? '×' + v.toFixed(2) : (v >= 0 ? '+' : '') + v.toFixed(2));

// temperatura de cor (K) pela fórmula de McCamy sobre a cor média LINEAR sem pretos/estourados (medidas().rgbLin), a mesma
// definição de temp_k em tools/realismo/extrair.py. (Antes: linearizava a média sRGB com pretos e estourados → dava 250–800 K
// mais quente que a mesma imagem medida como as fotos, e o Diretor esfriava demais.)
export function tempK(lin) {
  if (!lin) return null;
  const X = 0.4124 * lin[0] + 0.3576 * lin[1] + 0.1805 * lin[2], Y = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2], Z = 0.0193 * lin[0] + 0.1192 * lin[1] + 0.9505 * lin[2];
  const s = X + Y + Z; if (s <= 1e-6) return null;
  const x = X / s, y = Y / s, n = (x - 0.332) / (0.1858 - y);
  return Math.round(Math.min(15000, Math.max(1500, 449 * n ** 3 + 3525 * n ** 2 + 6823.3 * n + 5520.33)));
}

export class DiretorArte {
  constructor(game, ajuste) {
    this.g = game; this.aj = ajuste;
    // configuração (o teste pode acelerar com config(); o jogo usa estes valores)
    this.cfg = {
      intervalo: 15,          // s entre leituras (≈ 4 por minuto)
      intervaloEvento: 5,     // s depois de mudar de lugar/hora/clima/qualidade
      transicao: 4,           // s de transição de cada passo (smoothstep, sem piscar)
      fatorCusto: 1000,       // intervalo mínimo = tempo da leitura × fator (10 ms → 10 s): custo médio por quadro ≈ 0
      intervaloMax: 120,      // s
      limiteLeituraMs: 150,   // leitura mais lenta que isso 2 vezes seguidas (ou 4× isso numa só) → o Diretor para (aparelho não aguenta)
      quadroLentoMs: 200,     // jogo abaixo de 5 quadros/s (intervalo real médio): não lê a tela agora (a leitura espera a GPU e pioraria o engasgo)
      inicio: 8,              // s de jogo antes da 1ª leitura (cidade montando)
      largura: 96, altura: 54,
    };
    this.ligado = false; // desligado por padrão (decisão do jogador, 2026-12-02): só liga se o jogador escolher no menu
    try { const v = localStorage.getItem(LS_LIGADO); if (v === '1') this.ligado = true; } catch (e) {}
    if (location.hash === '#captura') this.ligado = false; // capturas reprodutíveis (test/etapa4/capturas.mjs): sempre o padrão
    this.realismo = null; this.erroRealismo = '';
    this.mem = { v: 1, l: {}, g: {} }; this._lerMem();
    this.t = 0; this.prox = this.cfg.inicio; this.pendente = false; this.lentas = 0; this.parado = '';
    this.ctx = null; this.cel = null; this.media = null; this.nLeit = 0; this.quadroReal = 0;
    this.atual = {}; for (const id of CTRL) this.atual[id] = NEUTRO[id];
    this.sentido = {}; this.trocas = {}; this.travado = {}; // trava contra vai-e-volta, por contexto
    this.ultimo = null;      // último passo { de, para, quadroAntes, t }
    this.hist = [];          // últimas ações (texto curto) para o painel
    this.leituras = [];      // últimas leituras com alvo (para o teste e o painel)
    this.motivo = this.ligado ? 'começando' : 'desligado';
    this.custo = { tickMs: 0, ticks: 0, leituraMs: 0, leituras: 0, passos: 0, desfeitos: 0 };
    this.pausadoPeloJogador = false;
    this._carregar();
    this.api = this._api(); window.diretorArte = this.api;
  }

  async _carregar() {
    try { const r = await fetch('data/realismo.json'); if (!r.ok) throw new Error('HTTP ' + r.status); this.realismo = await r.json(); }
    catch (e) { this.erroRealismo = 'memória de realismo indisponível (' + (e.message || e) + ')'; }
  }
  _lerMem() {
    try { const m = JSON.parse(localStorage.getItem(LS_MEM) || 'null'); if (m && m.v === 1 && m.l && m.g) this.mem = m; } catch (e) {}
  }
  _gravarMem() {
    const L = this.mem.l, ks = Object.keys(L);
    if (ks.length > MEM_MAX) ks.sort((a, b) => L[a].u - L[b].u).slice(0, ks.length - MEM_MAX).forEach((k) => delete L[k]);
    try { localStorage.setItem(LS_MEM, JSON.stringify(this.mem)); } catch (e) {}
  }

  // ---------------------------------------------------------------- contexto: lugar, faixa de hora, clima, qualidade
  _faixa() {
    if (this.aj.pesoDia() < 0.5) return 'noite';           // noite do jogo (o sol abaixo do horizonte), seja 21h ou 3h
    const h = this.g.clock.hours;
    return h < 7 ? 'madrugada' : h < 11 ? 'manha' : h < 14 ? 'meio_dia' : h < 17 ? 'tarde' : h < 19 ? 'por' : 'noite';
  }
  _contexto() {
    const P = this.g.player.pos, clima = CLIMA[this.g.weather?.name] || 'sol';
    const faixa = this._faixa();
    return { faixa, clima, q: this.g.Q.level, chave: `${faixa}|${clima}|${this.g.Q.level}`, cel: `${Math.floor(P.x / CEL)}:${Math.floor(P.z / CEL)}` };
  }
  // alvo para a faixa × clima, com a regra de uso do realismo.json
  alvo(faixa, clima) {
    const R = this.realismo; if (!R) return null;
    const A = R.alvos[faixa] || {}; let t = A[clima], fonte = `${faixa}.${clima}`;
    if (!t || t.confianca === 'fraca') {
      if (DIA_FOTO.has(faixa) && R.extra?.dia?.[clima]) { t = R.extra.dia[clima]; fonte = `dia.${clima}`; }
      else { t = A.todos; fonte = `${faixa}.todos`; }
    }
    return t ? { t, fonte } : null;
  }
  _lim(id, noite) { return (noite ? LIM_NOITE : LIM)[id]; }

  // ---------------------------------------------------------------- laço (chamado por main.js a cada quadro com o jogo rodando)
  tick() {
    const t0 = performance.now();
    const real = this._tw ? t0 - this._tw : 0, dt = Math.min(1, real / 1000); this._tw = t0; // tempo real; pausa não conta
    if (real > 0) this.quadroReal = this.quadroReal ? this.quadroReal * 0.9 + Math.min(real, 2000) * 0.1 : Math.min(real, 2000); // intervalo real entre quadros (ms)
    this.t += dt;
    if ((this._ck = (this._ck || 0) + dt) >= 1) { this._ck = 0; this._verificar(); } // contexto 1×/s
    if (this.ligado && !this.parado && !this.pausadoPeloJogador && !this.pendente && this.realismo && this.t >= this.prox) this._pedirLeitura();
    this.custo.tickMs += performance.now() - t0; this.custo.ticks++;
  }
  _verificar() {
    if (!this.ligado) return;
    // ajuste próprio do jogador no painel → pausa e tira a camada (o jogador manda)
    const jog = !this.aj.vazio;
    if (jog !== this.pausadoPeloJogador) {
      this.pausadoPeloJogador = jog;
      if (jog) { this.aj.setCamadaDiretor({}, { transicao: 2 }); this.motivo = 'pausado: você está usando um ajuste próprio'; this._nota('pausado: ajuste do jogador ativo'); }
      else { this.ctx = null; this.motivo = 'voltando'; }
    }
    if (jog) return;
    const c = this._contexto();
    if (!this.ctx || c.chave !== this.ctx.chave || c.cel !== this.ctx.cel) this._novoContexto(c);
  }
  _novoContexto(c) {
    const antes = this.ctx; this.ctx = c; this.media = null; this.nLeit = 0; this.ultimo = null;
    const noite = c.faixa === 'noite';
    // começa perto do bom: memória deste lugar; senão a média desta faixa × clima × qualidade; senão o padrão do jogo.
    // (Não herda o valor do lugar/hora anterior: num teste isso levava os controles aos limites aos poucos.)
    const m = this.mem.l[c.cel + '|' + c.chave] || this.mem.g[c.chave];
    const v = {}; for (const id of CTRL) { const L = this._lim(id, noite); v[id] = clamp(m && m[id] !== undefined ? m[id] : NEUTRO[id], L[0], L[1]); }
    // exposição/contraste guardados à noite não valem (o peso do dia já zera; aqui só limpa)
    const mudou = CTRL.some((id) => Math.abs(v[id] - this.atual[id]) > 1e-4);
    // transição mais longa quanto maior a mudança (no máx. VEL por segundo): voltar à memória não dá salto visível
    const dmax = Math.max(...CTRL.map((id) => Math.abs(v[id] - this.atual[id]) / PASSO[id] * PASSO.exposicao));
    if (mudou) { this._aplicar(v, Math.min(15, Math.max(this.cfg.transicao, dmax / VEL))); this._nota(`${m ? 'memória' : 'padrão'} de ${this._rotulo(c)}: ${this._dif(v)}`); }
    this.prox = Math.min(this.prox, this.t + (antes ? this.cfg.intervaloEvento : this.cfg.inicio));
    this.prox = Math.max(this.prox, this.t + Math.min(this.cfg.intervaloEvento, this._intervalo() * 0.5));
  }
  _rotulo(c) { return `${c.faixa.replace('_', '-')}, ${c.clima}`; }
  _dif(v) { return CTRL.filter((id) => Math.abs(v[id] - NEUTRO[id]) > 1e-3).map((id) => `${NOMES[id]} ${fmt(id, v[id])}`).join(', ') || 'nada'; }
  _aplicar(v, seg) {
    for (const id of CTRL) this.atual[id] = r3(v[id]);
    return this.aj.setCamadaDiretor(this.ligado ? this.atual : {}, { transicao: seg });
  }
  _intervalo() { return clamp(Math.max(this.cfg.intervalo, (this.custo.leituras ? this.custo.leituraMs / this.custo.leituras : 0) * this.cfg.fatorCusto / 1000), this.cfg.intervalo, this.cfg.intervaloMax); }
  _nota(txt) { this.hist.unshift(`${this.g.clock.hhmm} ${txt}`); if (this.hist.length > 12) this.hist.length = 12; }

  _pedirLeitura() {
    const G = this.g;
    if (!G.world.ready || G.player.dead || this.aj.comparando || this.aj.trans || this.aj.dirTrans) { this.prox = this.t + 1; return; } // espera a cidade/transição
    // jogo muito lento agora (< 5 quadros/s): não força a espera da GPU. QA 4b: no navegador sem GPU com a máquina carregada, uma
    // leitura levou 58 s e o navegador caiu logo depois (f2 e i1 caíram 2× cada no mesmo ponto; com o Diretor desligado passaram).
    if (this.quadroReal > this.cfg.quadroLentoMs) { this.motivo = `jogo lento agora (${this.quadroReal.toFixed(0)} ms por quadro): leitura adiada`; this.prox = this.t + this.cfg.intervaloEvento; return; }
    this.pendente = true;
    this.aj.medirTela({ largura: this.cfg.largura, altura: this.cfg.altura })
      .then((m) => this._decidir(m), (e) => { this.motivo = 'leitura falhou: ' + (e.message || e); this.prox = this.t + this.cfg.intervaloMax; })
      .finally(() => { this.pendente = false; });
  }

  // ---------------------------------------------------------------- decisão
  _decidir(m) {
    const C = this.custo; C.leituras++; C.leituraMs += m.ms;
    // leitura cara demais neste aparelho → para (a camada atual fica; ela não custa nada)
    this.lentas = m.ms > this.cfg.limiteLeituraMs ? this.lentas + (m.ms > 4 * this.cfg.limiteLeituraMs ? 2 : 1) : 0; // uma leitura muito cara já basta
    if (this.lentas >= 2) { this.parado = `leitura da tela lenta demais neste aparelho (${m.ms.toFixed(0)} ms): Diretor parado`; this.motivo = this.parado; this._nota('parado: leitura cara demais'); return; }
    this.prox = this.t + this._intervalo();
    if (!this.ligado || this.pausadoPeloJogador || m.comparando || !this.ctx) return;
    const c = this._contexto(); if (c.chave !== this.ctx.chave || c.cel !== this.ctx.cel) return; // mudou durante a leitura
    // passo anterior pesou? (tempo de quadro piorou > 25% e > 3 ms) → desfaz e espera
    const U = this.ultimo, qms = this.g.frameAvg;
    if (U && qms > U.quadroAntes * 1.25 && qms - U.quadroAntes > 3) {
      this._aplicar(U.de, 2); C.desfeitos++; this.ultimo = null; this.prox = this.t + Math.max(60, this._intervalo() * 2);
      this.motivo = `quadro piorou (${U.quadroAntes.toFixed(1)} → ${qms.toFixed(1)} ms): desfiz o último passo e espero`;
      this._nota(`desfeito (quadro ${U.quadroAntes.toFixed(1)} → ${qms.toFixed(1)} ms)`); return;
    }
    this.ultimo = null;
    const A = this.alvo(c.faixa, c.clima); if (!A) { this.motivo = 'sem alvo para ' + this._rotulo(c); return; }
    const T = A.t, noite = c.faixa === 'noite';
    // média das leituras no mesmo contexto (a câmera se move: uma leitura sozinha engana)
    const k = this.nLeit < 1 ? 1 : 0.5, cur = { lum: m.lum, contraste: m.contraste, sat: m.sat, rgb: m.rgbLin };
    const M = this.media = this.media ? { lum: M0(this.media.lum, cur.lum, k), contraste: M0(this.media.contraste, cur.contraste, k), sat: M0(this.media.sat, cur.sat, k), rgb: this.media.rgb && cur.rgb ? this.media.rgb.map((x, i) => M0(x, cur.rgb[i], k)) : cur.rgb } : cur;
    this.nLeit++;
    const K = tempK(M.rgb);
    const reg = { t: +this.t.toFixed(1), hora: this.g.clock.hhmm, faixa: c.faixa, clima: c.clima, cel: c.cel, fonte: A.fonte, n: T.n,
      lum: m.lum, lumMedia: r3(M.lum), alvoLum: T.lum, contraste: m.contraste, alvoContraste: T.contraste, sat: m.sat, alvoSat: T.sat,
      tempK: K, alvoTempK: T.temp_k, preto: m.preto_pct, estourado: m.estourado_pct, leituraMs: m.ms, antes: { ...this.atual } };
    const novo = { ...this.atual }, porque = [];
    const dia = !noite && this.aj.pesoDia() > 0.5;
    // 1) exposição → brilho médio (só de dia). Zona morta: 30% da meia-faixa das fotos (mín. 4 níveis).
    if (dia) {
      const [alvo, lo, hi] = T.lum, tol = Math.max(4, 0.3 * (hi - lo) / 2);
      let f = 1;
      if (Math.abs(M.lum - alvo) > tol) f = Math.pow(alvo / Math.max(1, M.lum), 0.8);
      if (m.estourado_pct > 8) f = Math.min(f, 0.97); else if (m.estourado_pct > 4) f = Math.min(f, 1);   // não estourar
      if (m.preto_pct > 30) f = Math.max(f, 1.03); else if (m.preto_pct > 15) f = Math.max(f, 1);          // não escurecer
      if (M.lum < 60) f = Math.max(f, 1.03); if (M.lum > 200) f = Math.min(f, 0.97);                        // faixa segura
      if (f !== 1) this._mexer(novo, 'exposicao', novo.exposicao * f - novo.exposicao, noite, porque, `brilho ${M.lum.toFixed(0)} ${M.lum > alvo ? '>' : '<'} alvo ${alvo}`);
      // 2) contraste → desvio do brilho
      const [ca, clo, chi] = T.contraste, ctol = Math.max(3, 0.3 * (chi - clo) / 2);
      if (Math.abs(M.contraste - ca) > ctol) this._mexer(novo, 'contraste', 0.004 * (ca - M.contraste), noite, porque, `contraste ${M.contraste.toFixed(0)} ${M.contraste > ca ? '>' : '<'} alvo ${ca}`);
    }
    // 3) saturação (de dia e de noite; não muda o brilho Y')
    const [sa, slo, shi] = T.sat, stol = Math.max(0.02, 0.3 * (shi - slo) / 2);
    if (Math.abs(M.sat - sa) > stol) this._mexer(novo, 'saturacao', 0.5 * (sa / Math.max(0.02, M.sat) - 1), noite, porque, `saturação ${M.sat.toFixed(2)} ${M.sat > sa ? '>' : '<'} alvo ${sa}`);
    // 4) temperatura: só se sair da faixa das fotos (a medida das fotos é ruidosa)
    if (K && T.temp_k) {
      const [, klo, khi] = T.temp_k;
      if (K > khi) this._mexer(novo, 'temperatura', PASSO.temperatura, noite, porque, `cor ${K} K mais fria que as fotos (até ${khi} K)`);
      else if (K < klo) this._mexer(novo, 'temperatura', -PASSO.temperatura, noite, porque, `cor ${K} K mais quente que as fotos (desde ${klo} K)`);
    }
    reg.depois = { ...novo }; reg.porque = porque.slice();
    const mudou = CTRL.some((id) => Math.abs(novo[id] - this.atual[id]) > 1e-4);
    if (mudou) {
      this.ultimo = { de: { ...this.atual }, para: novo, quadroAntes: qms, t: this.t };
      this._aplicar(novo, this.cfg.transicao); C.passos++;
      this.motivo = `ajustando (${this._rotulo(c)}; alvo de ${T.n} fotos, ${A.fonte})`;
      this._nota(porque.join('; '));
    } else this.motivo = `perto do alvo (${this._rotulo(c)}; ${T.n} fotos, ${A.fonte})`;
    reg.mudou = mudou;
    this.leituras.push(reg); if (this.leituras.length > 60) this.leituras.shift();
    // memória: este lugar × hora × clima × qualidade; média da faixa com o que ficou estável
    const v = {}; for (const id of CTRL) v[id] = this.atual[id];
    this.mem.l[c.cel + '|' + c.chave] = { ...v, u: Date.now() };
    if (!mudou) { const g = this.mem.g[c.chave]; this.mem.g[c.chave] = g ? Object.fromEntries(CTRL.map((id) => [id, r3(g[id] + (v[id] - g[id]) * 0.3)])) : v; }
    this._gravarMem();
  }
  // passo limitado + trava contra vai-e-volta (2 trocas de sentido no mesmo contexto = parado nele por 3 min)
  _mexer(novo, id, delta, noite, porque, txt) {
    const key = this.ctx.cel + '|' + this.ctx.chave + '|' + id;
    if (this.travado[key] > this.t) return;
    const L = this._lim(id, noite);
    const d = clamp(delta, -PASSO[id], PASSO[id]), v = clamp(novo[id] + d, L[0], L[1]);
    if (Math.abs(v - novo[id]) < (id === 'exposicao' ? 0.004 : 0.003)) return; // passo pequeno demais (ou no limite)
    const sg = Math.sign(v - novo[id]);
    if (this.sentido[key] && sg !== this.sentido[key]) {
      this.trocas[key] = (this.trocas[key] || 0) + 1;
      if (this.trocas[key] >= 2) { this.travado[key] = this.t + 180; this.trocas[key] = 0; this._nota(`${NOMES[id]} parado 3 min (ia e voltava)`); return; }
    }
    this.sentido[key] = sg;
    porque.push(`${txt} → ${NOMES[id]} ${fmt(id, novo[id])}→${fmt(id, v)}`);
    novo[id] = r3(v);
  }

  // ---------------------------------------------------------------- liga/desliga
  ligar(v) {
    v = !!v; if (v === this.ligado && !(v && this.parado)) return;
    this.ligado = v; this.parado = ''; this.lentas = 0;
    try { localStorage.setItem(LS_LIGADO, v ? '1' : '0'); } catch (e) {}
    if (!v) { this.aj.setCamadaDiretor({}, { transicao: 1 }); for (const id of CTRL) this.atual[id] = NEUTRO[id]; this.motivo = 'desligado'; this._nota('desligado: imagem = padrão do jogo'); }
    else { this.ctx = null; this.pausadoPeloJogador = false; this.prox = this.t + 2; this.motivo = 'ligado'; this._nota('ligado'); }
    this.aj.ui?.refrescar(true);
  }
  // texto curto para o painel Ajuste Visual
  resumo() {
    const c = this.ctx, L = this.leituras[this.leituras.length - 1];
    const linhas = [`${this.ligado ? (this.parado ? 'PARADO' : this.pausadoPeloJogador ? 'PAUSADO' : 'LIGADO') : 'DESLIGADO'} · ${this.motivo}`];
    if (this.erroRealismo) linhas.push(this.erroRealismo);
    if (this.ligado) linhas.push(`Mudou: ${this._dif(this.atual)}` + (c ? ` · ${this._rotulo(c)} · célula ${c.cel}` : ''));
    if (L) linhas.push(`Última leitura ${L.hora}: brilho ${L.lum} (alvo ${L.alvoLum[0]}), contraste ${L.contraste} (${L.alvoContraste[0]}), saturação ${L.sat} (${L.alvoSat[0]}), cor ${L.tempK ?? '?'} K · ${L.leituraMs} ms`);
    linhas.push(...this.hist.slice(0, 4));
    return linhas;
  }
  estado() {
    return { ligado: this.ligado, parado: this.parado, pausadoPeloJogador: this.pausadoPeloJogador, motivo: this.motivo, contexto: this.ctx ? { ...this.ctx } : null,
      camada: { ...this.atual }, efetiva: this.aj.camadaDiretor(), intervalo: +this._intervalo().toFixed(1), proximaEm: +(this.prox - this.t).toFixed(1), realismo: !!this.realismo,
      custo: { ...this.custo, tickMediaMs: this.custo.ticks ? +(this.custo.tickMs / this.custo.ticks).toFixed(4) : 0, leituraMediaMs: this.custo.leituras ? +(this.custo.leituraMs / this.custo.leituras).toFixed(1) : 0 },
      historico: this.hist.slice(), memoriaLugares: Object.keys(this.mem.l).length };
  }
  _api() {
    const S = this;
    return {
      versao: 1,
      estado: () => S.estado(),
      leituras: () => JSON.parse(JSON.stringify(S.leituras)),
      ligar: (v) => S.ligar(v),
      alvo: (faixa, clima) => { const a = S.alvo(faixa, clima); return a ? JSON.parse(JSON.stringify(a)) : null; },
      memoria: () => JSON.parse(JSON.stringify(S.mem)),
      // só para testes: acelerar (intervalo, transição, limite da leitura no navegador sem GPU) e forçar uma leitura agora
      config: (o) => { Object.assign(S.cfg, o || {}); S.prox = Math.min(S.prox, S.t + S.cfg.intervalo); return { ...S.cfg }; },
      lerAgora: () => { S.prox = S.t; },
    };
  }
}
const M0 = (a, b, k) => a + (b - a) * k;
