// historia-v1 — HISTÓRIA: o caçador que passava por Palhoça quando o surto começou. Cena de abertura, chamadas de rádio, missões
// (uma área com sobreviventes + um zumbi com nome), base escolhida pelo jogador e sobreviventes que vão morar nela.
// Tudo num módulo novo, ligado ao jogo por ganchos pequenos (main.js cria e chama update; zombies.js chama aoAcertar/chefeMorreu).
// Save próprio: localStorage 'pz_historia_v1' (não é apagado na morte: a história continua; o chefe volta se não morreu).
// Testes automatizados (navigator.webdriver) ficam SEM história (nada muda nos testes antigos), a não ser com #historia no endereço ou
// ?historia=1. ?historia=0 desliga.
import { MISSOES, ORDEM } from './missoes_dados.js';
import { CHEFES } from './chefes_dados.js';
import { Chefes } from './chefes.js';
import { Sobreviventes } from './sobreviventes.js';
import { SonsHistoria, baixarVozes, VOZES_OSNI, VOZES_INTRO } from './sons_historia.js';
import { carregarPersonagem } from './chefe_modelo.js';
import { prefetchMarcosPerto } from '../marcos.js';
import { NOME_PARTE } from './dano_local.js';
import { Intro } from './intro.js';
import { instalarRadio } from './app_radio.js';
import { carroBatido } from './intro.js';
import { Prefeitura } from './prefeitura.js';

const KEY = 'pz_historia_v1';
const ler = () => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } };
const $ = (id) => document.getElementById(id);
// integracao-7 (streaming × abertura): o que a cena de abertura e o Osni usam, baixado na tela "Montando a cidade…" (main.js espera):
// os 4 personagens da cena + o Tião (Osni), a igreja/relógio da praça (marcos à vista na rota) e as vozes gravadas. Assim nada
// aparece do nada durante a cena. Só quando a abertura vai rodar (ou o Osni ainda vai falar).
function vaiTerIntro(s) { return historiaLigada() && !(s && s.v === 1 && s.intro) && !/semintro/.test(location.hash); }
function vozesPrecisas(s) {
  if (!historiaLigada()) return [];
  const semTut = /semintro/.test(location.hash) && !/tutorial/.test(location.hash), viu = !!(s && s.v === 1 && s.intro), tut = viu ? s.tut : null;
  const osni = !semTut && (!viu || !!(tut && (tut.osni === 'luta' || tut.osni === 'salvo')));
  return [...(vaiTerIntro(s) ? VOZES_INTRO : []), ...(osni ? VOZES_OSNI : [])];
}
export function preBaixarHistoria(level) {
  const s = ler(), ps = [baixarVozes(vozesPrecisas(s))];
  if (vaiTerIntro(s)) { for (const n of ['marta', 'junior', 'valdir', 'tiao']) ps.push(carregarPersonagem(n, level === 0).catch(() => null)); ps.push(prefetchMarcosPerto(150, -60, 130).catch(() => null)); }
  return Promise.all(ps);
}
export function historiaLigada() {
  let q = null; try { q = new URLSearchParams(location.search).get('historia'); } catch (e) {}
  if (q === '0') return false; if (q === '1' || /historia/.test(location.hash)) return true;
  return !navigator.webdriver;
}
const CSS = `
#hRadio{position:fixed;left:var(--sl,12px);top:calc(var(--st,8px) + 84px);max-width:min(40vw,340px);z-index:4;pointer-events:none;display:grid;grid-template-columns:30px 1fr;gap:8px;align-items:start;
  background:rgba(12,14,11,.82);border-radius:8px;box-shadow:inset 0 0 0 1px rgba(233,228,212,.22);padding:8px 10px;color:#efe9dc;font:500 13px/1.3 system-ui,sans-serif;transition:opacity .25s}
#hRadio[hidden]{display:none}
#hRadio svg{width:26px;height:26px;stroke:#e8b923;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
#hRadio b{display:block;font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:#e8b923}
#hChefe{position:fixed;left:50%;bottom:calc(var(--sb,8px) + 92px);transform:translateX(-50%);width:min(40vw,330px);z-index:4;pointer-events:none;text-align:center;color:#f2ede0;font:700 13px system-ui,sans-serif;letter-spacing:.05em;text-shadow:0 1px 2px #000}
#hChefe[hidden]{display:none}
#hChefe i{display:block;height:6px;margin-top:3px;background:rgba(0,0,0,.55);border-radius:3px;overflow:hidden;box-shadow:0 0 0 1px rgba(233,228,212,.25)}
#hChefe i>u{display:block;height:100%;background:#8db33a;transform-origin:left}
#hParte{position:fixed;left:calc(50% + 22px);top:calc(50% + 14px);z-index:4;pointer-events:none;font:800 12px system-ui,sans-serif;letter-spacing:.06em;color:#ffe08a;text-shadow:0 1px 2px #000,0 0 4px #000;opacity:0;transition:opacity .2s}
#hParte.on{opacity:1;transition:none}#hParte.corte{color:#ff6b5a}
#hVerde{position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 55%,rgba(120,170,40,.35),rgba(70,120,20,.78));mix-blend-mode:multiply}
#hRede{position:fixed;inset:0;z-index:2;pointer-events:none;background:repeating-linear-gradient(45deg,transparent 0 46px,rgba(185,167,122,.85) 46px 50px),repeating-linear-gradient(-45deg,transparent 0 46px,rgba(185,167,122,.85) 46px 50px)}
#hRede[hidden]{display:none}
#hBrasa{position:fixed;inset:0;z-index:2;pointer-events:none;opacity:0;background:radial-gradient(ellipse at 50% 50%,rgba(255,140,40,0) 35%,rgba(255,90,20,.55) 80%,rgba(200,40,10,.8))}
#hAviso{position:fixed;left:50%;top:34%;transform:translateX(-50%);z-index:4;pointer-events:none;font:800 20px system-ui,sans-serif;letter-spacing:.06em;color:#f6f0dc;text-shadow:0 2px 6px #000;opacity:0;transition:opacity .3s;white-space:nowrap}
#hAviso.on{opacity:1;transition:none}
`;
const ICONE_RADIO = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="8" width="18" height="12" rx="2"/><path d="M7 8l9-5"/><circle cx="8.5" cy="14" r="2.5"/><path d="M14 12h4M14 15h4M14 18h4"/></svg>';

export class Historia {
  constructor(G) {
    this.G = G; this.ligada = historiaLigada();
    this.sons = new SonsHistoria(G.audio);
    if (this.ligada) this.sons.carregarVozes(vozesPrecisas(ler())); // integracao-7: decodifica as vozes gravadas (já baixadas na montagem)
    this.chefes = new Chefes(G, this.sons);
    this.sob = new Sobreviventes(G);
    this.s = this._norm(ler());
    this.pref = new Prefeitura(this); // intro-v1: Osni da Prefeitura + tutorial
    this.fila = []; this.radioT = 0; this.tick = 0; this.verdeT = 0; this.verdeMax = 1; this.cd = {};
    this._ui();
    this._bussola();
    // reinício depois da morte: o chefe e os zumbis somem (spawnInitial); quem estava seguindo volta para a área
    const r0 = G.restart.bind(G); G.restart = (first) => { r0(first); try { this.aoReiniciar(first); } catch (e) { console.error('historia', e); } };
    G.historia = this;
    if (this.ligada) instalarRadio();
  }
  // ---------------------------------------------------------------- save
  _norm(s) {
    const o = { v: 1, intro: false, chamadas: {}, base: null, m: {} };
    if (s && s.v === 1) { o.intro = !!s.intro; o.chamadas = s.chamadas && typeof s.chamadas === 'object' ? { ...s.chamadas } : {};
      const b = s.base; const B = this.G.world?.map?.buildings;
      if (b && Number.isInteger(b.i) && B && B[b.i]) o.base = { i: b.i };
      const r = s.roubo; if (r && typeof r.id === 'string' && r.qty > 0) o.roubo = { id: r.id, qty: Math.min(999, Math.floor(r.qty)), uid: r.uid, a: r.a, nome: r.nome };
      for (const id of ORDEM) { const m = s.m && s.m[id]; if (m) o.m[id] = { chefeMorto: !!m.chefeMorto, limpo: !!m.limpo, grupo: m.grupo === 'base' || m.grupo === 'perdido' ? m.grupo : 'esperando', concluida: !!m.concluida, mortos: Array.isArray(m.mortos) ? m.mortos.slice(0, 9) : [] }; } }
    for (const id of ORDEM) if (!o.m[id]) o.m[id] = { chefeMorto: false, limpo: false, grupo: 'esperando', concluida: false, mortos: [] };
    // intro-v1: tutorial do Osni. Save antigo (abertura já vista, sem 'tut'): sem Osni e sem tutorial (nada muda para quem já jogava)
    const t = s && s.v === 1 ? s.tut : null, OS = ['luta', 'salvo', 'segue', 'base', 'nenhum'];
    if (t && typeof t === 'object') o.tut = { etapa: Math.max(0, Math.min(20, t.etapa | 0)), osni: OS.includes(t.osni) ? t.osni : 'luta', ferido: !!t.ferido, pulou: !!t.pulou, fim: !!t.fim, deu: !!t.deu, ...(Number.isInteger(t.n0) ? { n0: t.n0 } : {}) };
    else o.tut = o.intro ? { etapa: 0, osni: 'nenhum', ferido: false, pulou: false, fim: true } : { etapa: 0, osni: 'luta', ferido: false, pulou: false, fim: false };
    return o;
  }
  salvar() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); return true; } catch (e) { return false; } }
  static apagar() { try { localStorage.removeItem(KEY); } catch (e) {} }
  // ---------------------------------------------------------------- começo (main.js chama depois do restart(true))
  iniciar() {
    if (!this.ligada) return;
    this._montarGrupos();
    // #historia-semintro (testes antigos): sem abertura e sem Osni, chamada da Rodoviária em 4 s (como antes). #…semintro-tutorial: sem abertura, com Osni
    this.semTut = /semintro/.test(location.hash) && !/tutorial/.test(location.hash);
    if (this.semTut && !this.s.tut.fim) { this.s.tut = { etapa: 0, osni: 'nenhum', ferido: false, pulou: false, fim: true }; }
    if (!this.s.intro && !/semintro/.test(location.hash)) { this.intro = new Intro(this); this.intro.iniciar(); }
    else { if (!this.s.intro) { this.s.intro = true; this.salvar(); } carroBatido(this.G); this._montarOsni(); this.pref.fimIntroT = this.G.time; if (!this.s.chamadas.rodoviaria && this.s.tut.fim) this.chamarEm = 4; }
  }
  // v35: o caçador acorda sem nada; o taco dele caiu do carro, do lado (para salvar o Osni). Só se não tiver arma nem taco por perto
  _tacoAoAcordar() { try { const G = this.G, U = G.invUI, P = G.player; if (!U || !P) return;
    if (U.inv.slots.some(e => e && (e.id === 'taco' || e.id === 'marreta' || e.id === 'pistola'))) return;
    if (U.world.items.some(it => it && it.id === 'taco' && Math.hypot(it.x - P.pos.x, it.z - P.pos.z) < 15)) return;
    const a = P.yaw; U.world.spawn('taco', 1, P.pos.x - Math.sin(a) * 1.3 + Math.cos(a) * 0.5, 0, P.pos.z - Math.cos(a) * 1.3 - Math.sin(a) * 0.5);
    G.toast?.('Seu taco caiu do carro. Pegue (USAR).', 4); } catch (e) { console.warn('taco', e); } }
  _montarOsni() { if (this.s.tut.osni !== 'nenhum') this.pref.montar(); }
  aoApagarIntro() { if (this.pref.ativo) this.pref.aoReiniciar(); else this._montarOsni(); } // intro-v1: no apagão da abertura o Osni já começa a lutar na praça
  fimIntro() { this.intro = null; this.s.intro = true; this.salvar(); this.pref.fimIntroT = this.G.time; if (!this.pref.ativo) this._montarOsni(); this._tacoAoAcordar();
    if (!this.s.chamadas.rodoviaria && (this.s.tut.fim || !this.pref.ativo)) this.chamarEm = 4; }
  aoReiniciar(first) {
    if (!this.ligada || first) return; this.chefeZ = null;
    for (const id of ORDEM) { const m = this.s.m[id]; if (m.grupo === 'segue') m.grupo = 'esperando'; }
    this._montarGrupos(); this.pref.aoReiniciar();
  }
  // ---------------------------------------------------------------- áreas, grupos e base
  missao(id) { return MISSOES[id]; }
  estado(id) { return this.s.m[id]; }
  missaoAtiva() { return ORDEM.find(id => this.s.chamadas[id] && !this.s.m[id].concluida) || null; }
  // passos da missão para o app (texto, feito?)
  passos(id) {
    const m = this.s.m[id], M = MISSOES[id], C = CHEFES[M.chefe];
    return [
      { txt: 'Escolher a base', feito: !!this.s.base },
      { txt: `Matar ${C.artigo || 'o'} ${C.curto || C.nome.split(' ')[0]}`, feito: m.chefeMorto },
      { txt: m.chefeMorto && !m.limpo ? `Limpar a área (faltam ${this.restantes(id)})` : 'Limpar a área', feito: m.limpo },
      { txt: 'Achar o grupo', feito: m.grupo === 'segue' || m.grupo === 'base' },
      { txt: 'Levar o grupo à base', feito: m.grupo === 'base' },
      ...((m.mortos || []).length ? [{ txt: `Perdidos: ${m.mortos.join(', ')}`, feito: false }] : []),
    ];
  }
  restantes(id) { const M = MISSOES[id], [cx, cz] = M.centro; let n = 0;
    for (const z of this.G.zombies.list) if (!z.dead && Math.hypot(z.x - cx, z.z - cz) < M.raio) n++; return n; }
  // prédio do grupo: o maior perto da área (15–50 m); o grupo espera na calçada, do lado do prédio que dá para a área
  _predioGrupo(M) {
    const B = this.G.world.map.buildings, [cx, cz] = M.centro; let best = -1, bs = -1e9;
    for (let i = 0; i < B.length; i++) { const p = B[i].p, c = centroide(p), d = Math.hypot(c[0] - cx, c[1] - cz); if (d < 12 || d > 50) continue;
      const a = area(p), s = Math.min(a, 900) - d * 6; if (s > bs) { bs = s; best = i; } }
    return best;
  }
  _pontosGrupo(M) {
    if (M._pts) return M._pts;
    const B = this.G.world.map.buildings, i = this._predioGrupo(M), [cx, cz] = M.centro;
    if (i < 0) return (M._pts = M.grupo.map((_, k) => [cx + 6 + k, cz + 6, 0]));
    const p = B[i].p; let best = null, bd = 1e9;
    for (let k = 0; k < p.length; k++) { const a = p[k], b = p[(k + 1) % p.length], q = pertoSeg(cx, cz, a, b), d = Math.hypot(q[0] - cx, q[1] - cz); if (d < bd) { bd = d; best = { q, a, b }; } }
    const tx = best.b[0] - best.a[0], tz = best.b[1] - best.a[1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl, c = centroide(p);
    const sg = ((best.q[0] - c[0]) * nx + (best.q[1] - c[1]) * nz) > 0 ? 1 : -1; // normal para fora do prédio
    const yaw = Math.atan2(nx * sg, nz * sg);
    M._predio = i;
    return (M._pts = M.grupo.map((_, k) => [best.q[0] + nx * sg * 1.6 + tx / tl * (k - 1) * 0.9, best.q[1] + nz * sg * 1.6 + tz / tl * (k - 1) * 0.9, yaw]));
  }
  _pontosBase() {
    const b = this.s.base; if (!b) return []; const p = this.G.world.map.buildings[b.i].p, c = centroide(p), out = [];
    const off = [[0, 0], [0.9, 0.3], [-0.8, 0.5], [0.4, -0.9], [-0.6, -0.7], [1.2, -0.4]];
    for (const [ox, oz] of off) { const x = c[0] + ox, z = c[1] + oz; out.push(dentro(x, z, p) ? [x, z] : [c[0], c[1]]); }
    return out;
  }
  _montarGrupos() {
    this.sob.limpar();
    for (const id of ORDEM) {
      const M = MISSOES[id], m = this.s.m[id]; if (!this.s.chamadas[id] && m.grupo !== 'base') continue;
      const pts = m.grupo === 'base' ? this._pontosBase() : this._pontosGrupo(M);
      M.grupo.forEach((g, k) => { if ((m.mortos || []).includes(g.nome)) return; const q = pts[k % Math.max(1, pts.length)] || M.centro;
        this.sob.adicionar({ ...g, id: id + ':' + k, missao: id, x: q[0], z: q[1], y: this._chao(q[0], q[1]), yaw: q[2] ?? Math.random() * 6, modo: 'parado', vis: m.grupo === 'base' || m.limpo }); });
    }
  }
  _chao(x, z) { const P = this.G.piso; return P ? Math.max(0, P.y(x, z) || 0) : 0; }
  definirBase(i) {
    const B = this.G.world.map.buildings; if (!B[i]) return false;
    this.s.base = { i }; this.salvar();
    // quem já mora na base muda junto
    const pts = this._pontosBase(); let k = 0;
    for (const s of this.sob.lista) if (this.s.m[s.missao]?.grupo === 'base') { const q = pts[k++ % pts.length]; s.x = q[0]; s.z = q[1]; s.y = this._chao(q[0], q[1]); }
    this.G.toast(`Base marcada: ${nomePredio(B[i])}.`, 3); this.sons.bip();
    return true;
  }
  centroBase() { const b = this.s.base; if (!b) return null; const c = centroide(this.G.world.map.buildings[b.i].p); return { x: c[0], z: c[1] }; }
  nomeBase() { const b = this.s.base; return b ? nomePredio(this.G.world.map.buildings[b.i]) : ''; }
  // ---------------------------------------------------------------- rádio (caixa de fala na tela)
  radio(linhas, prior) { if (prior) this.fila.unshift(...linhas); else this.fila.push(...linhas); if (!this.radioAtual) this._proxFala(); }
  _proxFala() {
    const l = this.fila.shift(); const el = this.el.radio;
    if (!l) { this.radioAtual = null; el.hidden = true; return; }
    this.radioAtual = l; this.radioT = Math.max(3.2, l[1].length * 0.065);
    el.querySelector('b').textContent = l[2] === 'perto' ? l[0] : 'Rádio · ' + l[0]; el.querySelector('span').textContent = l[1]; el.hidden = false; if (l[2] !== 'perto') this.sons.chiado(0.35);
    this.falasDitas = (this.falasDitas || 0) + 1;
  }
  chamar(id) {
    const M = MISSOES[id]; if (this.s.chamadas[id]) return;
    this.s.chamadas[id] = true; this.salvar(); this._montarGrupos();
    this.sons.bip(); this.radio(M.chamada);
    this.radio([['Celular', 'Nova missão: abra o celular (M) → Rádio.']]);
    this.G.toast('Chamada no rádio', 2.5);
  }
  // historia-v2: fala de quem está perto (legenda sem "Rádio"; entra na frente da fila e não espera o rádio acabar)
  legenda(nome, txt) { this.legendas = (this.legendas || 0) + 1; this.ultimaLegenda = [nome, txt]; this.fila.unshift([nome, txt, 'perto']); if (!this.radioAtual || this.radioAtual[2] === 'perto') this._proxFala(); }
  sobreviventeMorreu(s) {
    const id = s.missao, m = this.s.m[id]; if (!m) return; m.mortos = m.mortos || []; if (!m.mortos.includes(s.nome)) m.mortos.push(s.nome);
    const vivos = this.sob.lista.filter(o => o.missao === id && !o.morto);
    this.aviso(`${s.nome} morreu`, 2.5);
    if (!vivos.length && !m.concluida) { m.concluida = true; if (m.grupo !== 'base') m.grupo = 'perdido'; this.radio([['Celular', `Ninguém do grupo sobreviveu. Missão encerrada.`]], true); }
    else if (vivos.length) this.radio([[vivos[0].nome, `Perdemos ${s.nome}… Não dá pra parar agora. Fica perto da gente!`, 'perto']], true);
    this.salvar();
  }
  // fala do grupo: se quem fala morreu, outro vivo do grupo fala no lugar; ninguém vivo = sem fala
  _fala(id, chave, cd = 0) { const M = MISSOES[id]; let f = M.falas[chave]; if (!f) return; const k = id + chave, t = this.G.time;
    if (cd ? (this.cd[k] && t - this.cd[k] < cd) : this.cd[k]) return;
    const mortos = this.s.m[id]?.mortos || [];
    if (mortos.includes(f[0])) { const v = this.sob.lista.find(o => o.missao === id && !o.morto); if (!v) return; f = [v.nome, f[1]]; }
    this.cd[k] = t; this.radio([f]); }
  // ---------------------------------------------------------------- avisos visuais
  aviso(txt, dur = 1.5) { const e = this.el.aviso; e.textContent = txt; e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); clearTimeout(this._av); this._av = setTimeout(() => e.classList.remove('on'), dur * 1000); }
  tontura(seg, lento = 0.55) { this.tonturaT = Math.max(this.tonturaT || 0, seg); this.lentoK = lento; this.tonturas = (this.tonturas || 0) + 1; }
  // próxima missão: ~20 s depois que a anterior terminou (só depois da Rodoviária; a 1ª chamada é a da abertura)
  _proxima() {
    if (this.chamarEm !== undefined || this.missaoAtiva() || !this.s.chamadas.rodoviaria) return;
    const nx = ORDEM.find(id => !this.s.chamadas[id]); if (nx) { this.chamarEm = 20; this.chamarId = nx; }
  }
  // historia-v3: queimadura (espeto/brasa do Tiozão): borda laranja da tela pulsando
  queimar(seg) { this.queimaT = Math.max(this.queimaT || 0, seg); this.queimas = (this.queimas || 0) + 1; }
  // historia-v3 (chefes-2): rede do Pescador (não anda), derrubada do Surfista, roubo do Cobrador (fica no save até ele morrer)
  prender(seg) { this.presoT = Math.max(this.presoT || 0, seg); this.presos = (this.presos || 0) + 1; }
  derrubar(seg) { this.caidoT = Math.max(this.caidoT || 0, seg); this.derrubadas = (this.derrubadas || 0) + 1; }
  roubado(it) { this.s.roubo = { id: it.id, qty: it.qty, uid: it.uid, a: it.a, nome: it.nome }; this.salvar(); this.G.toast?.(`O Cobrador levou: ${it.nome}${it.qty > 1 ? ' ×' + it.qty : ''}. Mata ele que volta!`, 3.5); }
  devolver(it) { const inv = this.G.invUI && this.G.invUI.inv; let n = 0;
    if (inv) n = inv.add(it.id, it.qty, { uid: it.uid, a: it.a });
    if (n < it.qty) { const q = this.G.player.pos; this.G.invUI?.world?.spawn?.(it.id, it.qty - n, q.x + 0.8, q.y + 0.3, q.z, it.uid, it.a); } // sem espaço: cai no chão perto do jogador
    this.s.roubo = null; this.salvar(); this.devolvidos = (this.devolvidos || 0) + 1; this.G.toast?.(`Recuperou: ${it.nome || it.id}${it.qty > 1 ? ' ×' + it.qty : ''}.`, 3); }
  telaVerde(seg) { this.verdeT = this.verdeMax = Math.max(0.5, seg); this.verdes = (this.verdes || 0) + 1; }
  aoAcertar(info) {
    if (!info) return; const e = this.el.parte; let t = NOME_PARTE[info.parte] || '';
    if (info.cortou) t = info.cortou.startsWith('perna') ? 'PERNA CORTADA' : 'BRAÇO CORTADO'; else if (info.parte === 'cabeca' && info.morte) t = 'NA CABEÇA!';
    this.ultimoTexto = t; if (!t) return;
    e.textContent = t; e.classList.toggle('corte', !!info.cortou); e.classList.remove('on'); void e.offsetWidth; e.classList.add('on');
    clearTimeout(this._pt); this._pt = setTimeout(() => e.classList.remove('on'), 650);
    if (info.cortou) this.sons.corte(this.G.camera.position);
  }
  chefeMorreu(z) {
    for (const id of ORDEM) { const M = MISSOES[id]; if (M.chefe !== z.chefe.id) continue; const m = this.s.m[id];
      if (!m.chefeMorto) { m.chefeMorto = true; this.salvar(); this.aviso(`${CHEFES[M.chefe].nome} caiu!`, 2.5); this._fala(id, 'chefeMorto'); } }
  }
  // ---------------------------------------------------------------- quadro
  update(dt) {
    if (!this.ligada) return;
    const G = this.G, P = G.player;
    if (this.intro) { this.intro.quadro(dt); this.pref.update(dt); return; }
    this.pref.update(dt); G._fumacaIntro?.update(dt, G.camera);
    if (this.chamarEm !== undefined) { this.chamarEm -= dt; if (this.chamarEm <= 0) { this.chamarEm = undefined; this.chamar(this.chamarId || 'rodoviaria'); this.chamarId = undefined; } }
    if (this.radioAtual) { this.radioT -= dt; if (this.radioT <= 0) this._proxFala(); }
    { const cel = G.celular && G.celular.aberto, e = this.el.radio; if (this.radioAtual && e.hidden !== !!cel) e.hidden = !!cel; } // celular aberto: a fala não cobre o aparelho
    if (this.verdeT > 0) { this.verdeT = Math.max(0, this.verdeT - dt); this.el.verde.style.opacity = (Math.min(1, this.verdeT / Math.min(1.5, this.verdeMax)) * 0.95).toFixed(3); }
    if (this.queimaT > 0 || this._qOn) { this.queimaT = Math.max(0, (this.queimaT || 0) - dt); this._qOn = this.queimaT > 0;
      this.el.brasa.style.opacity = this._qOn ? (Math.min(1, this.queimaT) * (0.65 + 0.25 * Math.sin(G.time * 14))).toFixed(3) : '0'; }
    this.tick -= dt; if (this.tick <= 0) { this.tick = 0.25; this._missoes(); this._proxima(); }
    // tontura da chinelada: tela tremendo e jogador mais lento
    if (this.tonturaT > 0) { this.tonturaT = Math.max(0, this.tonturaT - dt); G.shakeA = Math.max(G.shakeA || 0, 0.14 * Math.min(1, this.tonturaT)); }
    if (this.presoT > 0) this.presoT = Math.max(0, this.presoT - dt);
    if (this.caidoT > 0) { this.caidoT = Math.max(0, this.caidoT - dt); G.shakeA = Math.max(G.shakeA || 0, 0.2 * Math.min(1, this.caidoT)); }
    if (this.el.rede && (this.presoT > 0) !== !this.el.rede.hidden) this.el.rede.hidden = !(this.presoT > 0);
    if (P) P.fatorExtra = this.presoT > 0 ? 0 : this.tonturaT > 0 ? this.lentoK : 1;
    this.sob.update(dt, P, G.Q.viewDist);
    this._barraChefe(P);
  }
  _missoes() {
    const G = this.G, P = G.player; if (!P || P.dead) return;
    for (const id of ORDEM) {
      if (!this.s.chamadas[id]) continue; const M = MISSOES[id], m = this.s.m[id], [cx, cz] = M.centro, d = Math.hypot(P.pos.x - cx, P.pos.z - cz);
      if (m.concluida) continue;
      // chefe: nasce quando o jogador chega a ~110 m (e de novo depois de morrer o jogador)
      if (!m.chefeMorto) {
        if (this.chefeZ && (!G.zombies.list.includes(this.chefeZ) || this.chefeZ.dead || this.chefeZ.chefe.id !== M.chefe)) this.chefeZ = null;
        if (!this.chefeZ && d < 110) { this.chefeZ = this.chefes.criar(M.chefe, cx, cz); this._horda(M); }
        if (d < 45) this._fala(id, 'perto');
      } else if (!m.limpo) {
        if (this.restantes(id) <= 1) { m.limpo = true; this.salvar(); this._fala(id, 'limpo'); for (const s of this.sob.lista) if (s.missao === id) s.vis = true; }
      }
      const meus = this.sob.lista.filter(s => s.missao === id && !s.morto);
      if (m.limpo && m.grupo === 'esperando') {
        const perto = meus.some(s => Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 4);
        if (perto) { if (!this.s.base) this._fala(id, 'semBase', 20); else { m.grupo = 'segue'; for (const s of meus) s.modo = 'segue'; this._fala(id, 'seguindo'); } }
      }
      if (m.grupo === 'segue') {
        const b = this.s.base && this.G.world.map.buildings[this.s.base.i];
        if (!b) { m.grupo = 'esperando'; continue; }
        const c = centroide(b.p), naBase = dentro(P.pos.x, P.pos.z, b.p) || Math.hypot(P.pos.x - c[0], P.pos.z - c[1]) < 7;
        const juntos = meus.every(s => Math.hypot(s.x - P.pos.x, s.z - P.pos.z) < 14);
        if (naBase && juntos) {
          m.grupo = 'base'; m.concluida = true; this.salvar(); this._fala(id, 'chegou');
          const pts = this._pontosBase(); meus.forEach((s, k) => { const q = pts[k % pts.length]; s.modo = 'parado'; s.x = q[0]; s.z = q[1]; s.y = this._chao(q[0], q[1]); s.yaw = Math.random() * 6; });
          this.aviso('Missão concluída: ' + M.titulo, 3); G.toast(`${meus.length} ${meus.length === 1 ? 'sobrevivente' : 'sobreviventes'} na base.`, 3.5);
        }
      }
    }
  }
  // zumbis comuns em volta do chefe (área "com gente": 6)
  _horda(M) { const Z = this.G.zombies, [cx, cz] = M.centro;
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + Math.random() * 0.5, r = 8 + Math.random() * 10; if (Z.list.length < Z.max + 10) Z.list.push(Z._make(cx + Math.cos(a) * r, cz + Math.sin(a) * r)); } }
  _barraChefe(P) {
    const z = this.chefeZ, el = this.el.chefe;
    const mostra = z && !z.dead && Math.hypot(z.x - P.pos.x, z.z - P.pos.z) < 40;
    if (!mostra) { if (!el.hidden) el.hidden = true; return; }
    if (el.hidden) { el.hidden = false; el.querySelector('span').textContent = z.chefe.nome.toUpperCase(); }
    const k = Math.max(0, z.hp / z.vidaMax); if (k !== this._kb) { this._kb = k; el.querySelector('u').style.transform = `scaleX(${k.toFixed(3)})`; }
  }
  // ---------------------------------------------------------------- bússola: missão ativa (losango vermelho) e base (quadrado verde)
  _bussola() {
    const H = this.G.hud; if (!H || !H._compass) return; const c0 = H._compass.bind(H);
    H._compass = (p) => { c0(p); try { this._desenhaBussola(H, p); } catch (e) {} };
  }
  alvosBussola() {
    const out = [], id = this.missaoAtiva(); if (!this.ligada) return out;
    const tu = this.pref.alvoMapa(); if (tu) out.push({ x: tu.x, z: tu.z, tipo: 'tut' });
    if (id) { const m = this.s.m[id], M = MISSOES[id];
      if (m.grupo === 'segue') { const c = this.centroBase(); if (c) out.push({ x: c.x, z: c.z, tipo: 'base' }); }
      else out.push({ x: M.centro[0], z: M.centro[1], tipo: 'missao' }); }
    const c = this.centroBase(); if (c && !out.some(o => o.tipo === 'base')) out.push({ x: c.x, z: c.z, tipo: 'base', fraco: true });
    return out;
  }
  _desenhaBussola(H, p) {
    const g = H.cmp, W = 460, ppd = 2.5, hd = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
    for (const m of this.alvosBussola()) {
      const dx = m.x - p.pos.x, dz = m.z - p.pos.z, dist = Math.hypot(dx, dz); if (dist < 3) continue;
      const az = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; let d = az - hd; d = ((d + 540) % 360) - 180;
      if (Math.abs(d) > 90) continue; const x = W / 2 + d * ppd;
      g.globalAlpha = (m.fraco ? 0.6 : 1) * (1 - Math.abs(d) / 110); g.strokeStyle = '#14120e'; g.lineWidth = 1.4;
      if (m.tipo === 'tut') { g.fillStyle = '#e8b923'; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 7, 28); g.lineTo(x, 36); g.lineTo(x - 7, 28); g.closePath(); g.fill(); g.stroke(); }
      else if (m.tipo === 'missao') { g.fillStyle = '#e0483a'; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 7, 28); g.lineTo(x, 36); g.lineTo(x - 7, 28); g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = '#5fbf6a'; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 7, 27); g.lineTo(x + 5, 27); g.lineTo(x + 5, 35); g.lineTo(x - 5, 35); g.lineTo(x - 5, 27); g.lineTo(x - 7, 27); g.closePath(); g.fill(); g.stroke(); }
      if (Math.abs(d) < 25) { g.globalAlpha = 0.9; g.fillStyle = '#efe9dc'; g.font = '600 15px system-ui,sans-serif'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(dist >= 1000 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m', x + 10, 29); }
    }
    g.globalAlpha = 1;
  }
  // ---------------------------------------------------------------- interface
  _ui() {
    if (!$('hCss')) { const st = document.createElement('style'); st.id = 'hCss'; st.textContent = CSS; document.head.appendChild(st); }
    const mk = (id, html, pai = document.body) => { let e = $(id); if (!e) { e = document.createElement('div'); e.id = id; e.innerHTML = html; pai.appendChild(e); } return e; };
    this.el = {
      radio: mk('hRadio', ICONE_RADIO + '<div><b></b><span></span></div>'),
      chefe: mk('hChefe', '<span></span><i><u></u></i>'),
      parte: mk('hParte', ''),
      aviso: mk('hAviso', ''),
      verde: mk('hVerde', ''),
      brasa: mk('hBrasa', ''),
      rede: mk('hRede', ''),
    };
    this.el.radio.hidden = true; this.el.chefe.hidden = true;
    this.el.radio.setAttribute('role', 'status'); this.el.radio.setAttribute('aria-live', 'polite');
    // o verde fica logo depois do canvas do jogo (por cima do mundo, por baixo da HUD)
    const cv = this.G.renderer?.domElement; if (cv) { cv.after(this.el.verde); this.el.verde.after(this.el.brasa); this.el.brasa.after(this.el.rede); } this.el.rede.hidden = true;
    const hud = $('hud'); const sync = () => { const h = !hud || hud.hidden; for (const k of ['radio', 'chefe', 'parte', 'aviso']) this.el[k].style.visibility = h ? 'hidden' : ''; };
    if (hud) new MutationObserver(sync).observe(hud, { attributes: true, attributeFilter: ['hidden'] }); sync();
  }
}
// ---------------------------------------------------------------- geometria 2D
export function centroide(p) { let x = 0, z = 0; for (const q of p) { x += q[0]; z += q[1]; } return [x / p.length, z / p.length]; }
export function area(p) { let a = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) a += (p[j][0] + p[i][0]) * (p[j][1] - p[i][1]); return Math.abs(a / 2); }
export function dentro(x, z, p) { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } return d; }
function pertoSeg(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], L = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / L)); return [a[0] + dx * t, a[1] + dz * t]; }
const TIPO = { house: 'Casa', apartments: 'Prédio', commercial: 'Loja', retail: 'Loja', industrial: 'Galpão', warehouse: 'Galpão', church: 'Igreja', school: 'Escola' };
export function nomePredio(b) { if (!b) return ''; const t = b.n || TIPO[b.k] || (b.f > 1 ? 'Prédio' : 'Casa'); return `${t} · ${Math.round(area(b.p))} m²`; }
