// sobrevivencia-v1 — REVISTAR MÓVEIS. Mirar num armário/guarda-roupa/geladeira/gaveta e USAR → "revista" curta (barra de 1–3 s,
// som de gaveta/porta; andar, apanhar ou abrir outra tela cancela) → abre a tela de baú com o que tem dentro (pegar/guardar com
// os mesmos botões do baú). Conteúdo determinístico (revista_dados.js); o que sobrou no móvel fica salvo (pz_inv_v1 → sv.moveis).
// Não cria colisor, malha nem chamada de desenho: lê a mobília que mobilia_jogo.js já gerou (dados + quebrado).
import { ItemContainer } from '../inventory.js';
import { ITEMS } from '../items.js';
import { BUSCA, conteudoMovel } from './revista_dados.js';
import { peca, caixaGirada } from '../interiores/mobilia.js';
import { raioCaixa, caixaNao } from '../interiores/mobilia_jogo.js';
import { Minijogo } from './minijogos.js';

const ALCANCE = 2.4;
// sobrevivencia-c: móveis de porta/gaveta que podem estar EMPERRADOS (~15%, fixo por móvel): minijogo de forçar antes de revistar
const EMPERRA = new Set(['guarda_roupa', 'armario_chao', 'armario_aereo', 'comoda', 'pia_gabinete', 'aparador', 'criado_mudo']);
export const CHANCE_EMPERRADO = 0.15, RUIDO_FORCAR = 20;
const hashK = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };

export class Revista {
  constructor(sv) { this.sv = sv; this.g = sv.g; this.salvo = new Map(); this.vivos = new Map(); this._box = new Map(); this.forcados = new Set(); this.stats = { revistados: 0, interrompidos: 0, forcadosOk: 0, forcadosBarulho: 0 }; }
  emperrado(key, tipo) { return EMPERRA.has(tipo) && !this.forcados.has(key) && !this.revistado(key) && hashK('emp:' + key) < CHANCE_EMPERRADO; }
  // sobrevivencia-d: com fechadura (nunca um emperrado; nada perto do começo): 0 ou dificuldade 1..2
  trancado(key, t) { const T = this.sv.trancas; return T && !this.revistado(key) && !this.forcados.has(key) && !(EMPERRA.has(t.tipo) && hashK('emp:' + key) < CHANCE_EMPERRADO) ? T.dificMovel(key, t.tipo, t.x, t.wz) : 0; }
  get W() { return this.g.world; }
  get mob() { return this.W && this.W.interiores && this.W.interiores.mob; }
  // ---------------------------------------------------------------- dados
  conteudo(bid, k) { const M = this.mob && this.mob.dados.get(bid), t = M && M.itens[k]; if (!t) return [];
    return conteudoMovel(bid, k, t.tipo, this.W.buildings[bid].kind, this.g.clock ? this.g.clock.day : 1, ITEMS); }
  revistado(key) { return this.salvo.has(key) || this.vivos.has(key); }
  // contêiner do móvel (só existe depois de revistado)
  conteiner(key) {
    let C = this.vivos.get(key); if (C) return C;
    const [bid, k] = key.split(':').map(Number), M = this.mob.dados.get(bid), t = M && M.itens[k], B = t && BUSCA[t.tipo]; if (!B) return null;
    C = new ItemContainer('movel-' + key, { cols: 10, rows: B.linhas });
    const s = this.salvo.get(key);
    if (s) { const slots = new Array(C.size).fill(null); for (const [i, e] of s.s || []) if (i >= 0 && i < C.size) slots[i] = e; C.load({ g: 2, cols: 10, rows: B.linhas, slots }); }
    else for (const it of this.conteudo(bid, k)) C.add(it.id, it.qty, it.a ? { a: { ...it.a } } : {});
    const U = this.g.invUI; C.onChange(() => { this._guardar(key, C); U.save(); U.render(); });
    this._guardar(key, C); this.vivos.set(key, C);
    // o que não coube na grade (não deve acontecer) vai para o chão, nada some
    for (const o of C.overflow || []) U.world.spawn(o.id, o.qty, t.x, 0, t.wz, o.uid, o.a); C.overflow = [];
    return C;
  }
  _guardar(key, C) { const s = []; C.slots.forEach((e, i) => { if (e) s.push([i, { ...e }]); }); this.salvo.set(key, { s }); }
  toJSON() { const o = {}; for (const [k, v] of this.salvo) o[k] = v.s.length ? v : 0; if (this.forcados.size) o._f = [...this.forcados]; return o; }
  load(o) {
    this.salvo.clear(); this.vivos.clear(); this.forcados.clear();
    if (o && Array.isArray(o._f)) for (const k of o._f) if (/^\d+:\d+$/.test(k)) this.forcados.add(k);
    if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (!/^\d+:\d+$/.test(k)) continue; this.salvo.set(k, { s: v && Array.isArray(v.s) ? v.s.filter(x => Array.isArray(x) && x[1] && ITEMS[x[1].id]) : [] }); }
  }
  // ---------------------------------------------------------------- mira
  caixa(bid, t) {
    const key = bid + ':' + t.k; let b = this._box.get(key); if (b) return b;
    const pc = peca(t, 'M'); if (!pc) return null; const c = t.tomb || t.roll ? caixaGirada(pc.caixa, t.tomb || 0, t.roll || 0) : pc.caixa;
    b = caixaNao(c, t.x, t.y, t.wz, t.wry); b.hx += 0.03; b.hz += 0.03; // um pouco de folga para o dedo no celular
    if (this._box.size > 3000) this._box.clear(); this._box.set(key, b); return b;
  }
  alvo(o, f, tw, own) {
    const mob = this.mob, P = this.g.player; if (!mob) return null;
    let best = null, bt = ALCANCE;
    for (const [bid, M] of mob.dados) {
      const bb = this.W.buildings[bid].bb; if (P.pos.x < bb[0] - 4 || P.pos.x > bb[1] + 4 || P.pos.z < bb[2] - 4 || P.pos.z > bb[3] + 4) continue;
      const q = mob.quebrado.get(bid);
      for (const t of M.itens) {
        if (!BUSCA[t.tipo] || (q && q.has(t.k))) continue;
        if (Math.abs(t.x - P.pos.x) > 3.5 || Math.abs(t.wz - P.pos.z) > 3.5) continue;
        const b = this.caixa(bid, t); if (!b) continue;
        const d = raioCaixa(o, f, b, bt); if (d < 0) continue;
        const mesmo = own && own.type === 'movel' && own.ref.b === bid && own.ref.k === t.k;
        if (!mesmo && d > tw + 0.08) continue; // parede/porta antes do móvel
        bt = d; best = { bid, t };
      }
    }
    return best ? this._alvo(best.bid, best.t) : null;
  }
  _alvo(bid, t) {
    const key = bid + ':' + t.k, B = BUSCA[t.tipo], self = this;
    return {
      key, bid, k: t.k, tipo: t.tipo,
      rotulo() { if (self.revistado(key)) { const C = self.conteiner(key); const n = C.used(); return { k: 'm' + key + '|' + n, verbo: 'Abrir ' + B.nome.toLowerCase(), sub: n ? `${n} ${n > 1 ? 'itens' : 'item'}` : 'vazio' }; }
        const tr = self.trancado(key, t); if (tr) { const L = self.sv.trancas.rotuloMovel(B.nome.toLowerCase()); return { k: 'mt' + key + '|' + L.verbo + L.sub, verbo: L.verbo, sub: L.sub }; } // sobrevivencia-d
        return { k: 'm' + key, verbo: 'Revistar', sub: B.nome.toLowerCase() }; },
      valido(o) { const q = self.mob && self.mob.quebrado.get(bid); if (q && q.has(t.k)) return false; return Math.hypot(t.x - o.x, t.wz - o.z) < 3.0; },
      usar() { return self.usar(bid, t); },
    };
  }
  // ---------------------------------------------------------------- ação
  usar(bid, t) {
    const key = bid + ':' + t.k, B = BUSCA[t.tipo]; if (!B) return false;
    if (this.revistado(key)) { this.abrir(bid, t); return true; }
    const tr = this.trancado(key, t); // sobrevivencia-d: trancado → gazua (minijogo) ou arrombar; depois revista normal
    if (tr) return this.sv.trancas.usarMovel(key, tr, { ...this._foco(bid, t), nome: B.nome.toLowerCase() }, () => this.usar(bid, t));
    if (this.emperrado(key, t.tipo)) return this.forcar(bid, t);
    const A = this.g.audio, metal = /geladeira|freezer|maquina|tambor|prateleira/.test(t.tipo);
    this.g.noise({ x: t.x, z: t.wz }, 6, { jogador: true }); // revirar faz um pouco de barulho (zumbis bem perto ouvem)
    return this.sv.iniciar({ titulo: 'Revistando', sub: B.nome.toLowerCase(), dur: B.tempo, x: t.x, z: t.wz, raio: 2.9, passoSom: metal ? 0.45 : 0.32, anim: 'revistar', foco: this._foco(bid, t),
      som: () => { if (!A || !A.ctx) return; if (metal && Math.random() < 0.5) A.tone(0.18, 300 + Math.random() * 200, 260, 0.06, 'triangle'); else A.noise(0.13, 500 + Math.random() * 1100, 2.5, 0.16, 'bandpass', 0.01, 1); },
      fim: () => { this.stats.revistados++; this.conteiner(key); this.abrir(bid, t); },
      cancelou: () => { this.stats.interrompidos++; } });
  }
  // emperrado: acertar o tempo abre em silêncio; errar 3 vezes, deixar o tempo acabar ou "Pular" abre na marra com BARULHO (zumbis ouvem)
  forcar(bid, t) {
    const key = bid + ':' + t.k, B = BUSCA[t.tipo], A = this.g.audio;
    const mini = new Minijogo(this.sv, { tipo: 'tempo', titulo: 'Emperrado!', sub: B.nome.toLowerCase(), botao: 'FORÇAR', alvos: 1, tentativas: 3, largura: 0.17, vel: 1.15, dur: 5,
      dica: 'toque no verde · errar faz barulho', som: (ev) => { if (!A || !A.ctx) return; if (ev === 'acerto') A.noise(0.25, 300, 2, 0.3, 'lowpass', 0.01, 0.8); else A.tone(0.16, 200, 120, 0.12, 'square'); } });
    return this.sv.iniciar({ titulo: 'Emperrado', sub: B.nome.toLowerCase(), dur: 1e9, mini, x: t.x, z: t.wz, raio: 2.9, passoSom: 0.6, anim: 'revistar', foco: this._foco(bid, t),
      fim: (res) => { this.forcados.add(key);
        if (typeof res === 'number' && res >= 1) { this.stats.forcadosOk++; this.g.toast('Abriu!', 1.0); }
        else { this.stats.forcadosBarulho++; this.g.noise({ x: t.x, z: t.wz }, RUIDO_FORCAR, { jogador: true }); this.g.toast('Abriu na marra — fez barulho!', 1.8);
          if (A && A.ctx) { A.noise(0.5, 900, 1.2, 0.6, 'bandpass', 0.005, 0.5); A.tone(0.3, 160, 60, 0.3, 'sawtooth'); } this.g.shake?.(0.08); }
        this.g.invUI.save(); this.usar(bid, t); },
      cancelou: () => { this.stats.interrompidos++; } });
  }
  _foco(bid, t) { const b = this.caixa(bid, t); return { x: t.x, y: b ? b.y + 0.1 : t.y + 0.8, z: t.wz }; } // meio do móvel (t.y é o pé)
  abrir(bid, t) {
    const key = bid + ':' + t.k, C = this.conteiner(key); if (!C) return false;
    const B = BUSCA[t.tipo], U = this.g.invUI;
    U.openChest({ id: 'movel-' + key, kind: 'movel', nome: B.nome, container: C, x: t.x, y: t.y, z: t.wz });
    if (!C.used()) U._msg(`${B.nome}: vazio.`); else U._msg(`${B.nome}: ${C.used()} ${C.used() > 1 ? 'itens' : 'item'}. Toque duplo leva tudo.`);
    return true;
  }
}
