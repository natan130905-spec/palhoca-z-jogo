// sobrevivencia-d — FECHADURAS. Algumas portas de fora das casas (e alguns móveis) começam TRANCADAS. Com GAZUA: minijogo de abrir
// (minijogos.js, tipo 'gazua'); sem gazua (ou "Arrombar" no minijogo): chutar a porta até quebrar — devagar, MUITO barulho (zumbis
// ouvem de longe), usando o dano de porta que já existe (world.hitDoor). Quem está DENTRO destranca sem nada (nunca prende o jogador).
// Escolha determinística (semente + id do prédio / chave do móvel). Nada trancado perto do começo (RAIO_INICIO) nem em portas que a
// história pedir (g.historia.portaLivre(d, b) → true, ou trancas.liberar(idPrédio)). Save: sv.tr = { a: portas abertas, q: portas
// arrombadas, m: móveis destrancados }.
//
// API reutilizável (outros sistemas, p.ex. portas de carro do veiculos-v1):
//   game.sobrev.abrirTrancado(alvo, { dificuldade, onOk, onFalha, forcar })
//     alvo = { x, z, y?, nome }       posição (a ação cancela se o jogador se afastar > raio) e nome mostrado no minijogo
//     dificuldade 1..3                1 = 3 pinos, ponto largo · 2 = 4 pinos · 3 = 5 pinos, ponto pequeno e gazua rápida
//     onOk()                          abriu (o chamador destranca/abre o que for dele)
//     onFalha({ motivo })             'sem_gazua' | 'quebrou' (a gazua quebrou) | 'barulho' (escapou e fez barulho) | 'desistiu' | 'cancelou'
//     forcar()                        opcional: alternativa sem gazua (botão "Arrombar" no minijogo e USAR sem gazua). Sem ela,
//                                     sem gazua → onFalha({ motivo: 'sem_gazua' }).
//   Devolve false se não deu para começar (outra ação em curso, jogador morto).
import { Minijogo } from './minijogos.js';
import { envOf } from '../loot.js';

export const TRANCA_SEED = 0x7a1c3d55;
export const CHANCE_PREDIO = { casa: 0.25, comercio: 0.3, galpao: 0.35, publico: 0 };
export const RAIO_INICIO = 45;        // m do ponto de partida: nada trancado aí (as primeiras casas sempre abrem)
export const DIFIC = {                 // fechadura → minijogo
  1: { pinos: 3, largura: 0.17, vel: 0.85, dur: 8, erro: 0.2 },
  2: { pinos: 4, largura: 0.13, vel: 1.05, dur: 8.5, erro: 0.22 },
  3: { pinos: 5, largura: 0.1, vel: 1.25, dur: 9, erro: 0.25 },
};
export const QUEBRA_FALHA = { 1: 0.45, 2: 0.55, 3: 0.65 }, QUEBRA_OK = 0.1; // chance da gazua quebrar (falhou / abriu)
export const RUIDO_FALHA = 12, RUIDO_CHUTE = 35, RUIDO_ARROMBA_MOVEL = 25;
export const CHUTE = { dano: 8, passo: 1.1 }; // porta tem 45 de vida → 6 chutes ≈ 5,5 s
// móveis com fechadura (só os que não estão emperrados)
export const TRANCAVEL = new Set(['guarda_roupa', 'comoda', 'criado_mudo', 'aparador', 'rack', 'armario_chao', 'balcao']);
export const CHANCE_MOVEL = 0.08, TEMPO_ARROMBA_MOVEL = 3;

function hash(a, b) { let h = (a ^ 0x9e3779b9) >>> 0; h = Math.imul(h ^ (b >>> 0), 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; return (h ^ (h >>> 16)) >>> 0; }
const hashK = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
// prédio trancado? 0 = não; 1..3 = dificuldade (casa 1–2, comércio/galpão 2–3). Puro (Node).
export function predioTrancado(bid, kind) {
  const env = envOf(kind), c = CHANCE_PREDIO[env] || 0; if (!c) return 0;
  const h = hash(TRANCA_SEED, bid); if (h / 4294967296 >= c) return 0;
  const r = hash(TRANCA_SEED ^ 0x1b873593, bid) / 4294967296;
  return env === 'casa' ? (r < 0.65 ? 1 : 2) : (r < 0.5 ? 2 : 3);
}
// móvel trancado? 0 / 1..2. Puro (Node). Quem chama tira os emperrados antes.
export function movelTrancado(key, tipo) {
  if (!TRANCAVEL.has(tipo)) return 0; const h = hashK('tr:' + key);
  if (h / 4294967296 >= CHANCE_MOVEL) return 0; return (hashK('trd:' + key) & 3) === 0 ? 2 : 1;
}

export class Trancas {
  constructor(sv) {
    this.sv = sv; this.g = sv.g; this.chave = 'tr';
    this.abertas = new Set(); this.quebradas = new Set(); this.moveis = new Set(); this.liberados = new Set();
    this.stats = { gazuaOk: 0, gazuaFalhou: 0, gazuaQuebrou: 0, chutes: 0, arrombadas: 0, porDentro: 0, moveisAbertos: 0 };
    this._porId = null; this._pend = null;
  }
  get W() { return this.g.world; }
  liberar(bid) { this.liberados.add(bid); } // a história pode garantir que um prédio nunca fica trancado
  gazuas() { const inv = this.g.invUI && this.g.invUI.inv; return inv ? inv.count('gazua') : 0; }
  _usaGazua() { const U = this.g.invUI; U._tx(() => U.inv.take('gazua', 1)); U.render && U.render(); }
  _inicio(x, z) { const s = this.W && this.W.map && this.W.map.spawn; return !!s && Math.hypot(x - s[0], z - s[1]) < RAIO_INICIO; }
  // ---------------------------------------------------------------- portas
  dificPorta(d) {
    if (!d || !d.alive || !d.panel || d.panel.inner) return 0;
    const id = d.panel.id; if (this.abertas.has(id) || this.quebradas.has(id)) return 0;
    if (d.target > 0 || d.ang > 0.01) { this.abertas.add(id); return 0; } // já aberta (por zumbi, explosão…): não tranca de novo
    const b = this.W.buildings[d.panel.b]; if (!b || this.liberados.has(b.id)) return 0;
    if (this.g.historia && this.g.historia.portaLivre && this.g.historia.portaLivre(d, b)) return 0;
    if (this._inicio((b.bb[0] + b.bb[1]) / 2, (b.bb[2] + b.bb[3]) / 2)) return 0;
    return predioTrancado(b.id, b.kind);
  }
  trancada(d) { return this.dificPorta(d) > 0; }
  dentro(b) { // jogador dentro do prédio (contorno do mapa)
    const P = this.g.player, x = P.pos.x, z = P.pos.z, bb = b.bb; if (x < bb[0] || x > bb[1] || z < bb[2] || z > bb[3]) return false;
    const poly = b.poly; if (!poly || poly.length < 3) return true; let ins = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], c = poly[j], ax = a[0] ?? a.x, az = a[1] ?? a.z, cx = c[0] ?? c.x, cz = c[1] ?? c.z;
      if ((az > z) !== (cz > z) && x < (cx - ax) * (z - az) / (cz - az) + ax) ins = !ins; }
    return ins;
  }
  rotuloPorta(d) {
    const df = this.dificPorta(d); if (!df) return null;
    if (this.dentro(this.W.buildings[d.panel.b])) return { k: 'trd' + d.inst, verbo: 'Destrancar', sub: 'porta · por dentro' };
    const n = this.gazuas();
    return n ? { k: 'trg' + d.inst + '|' + n, verbo: 'Destrancar', sub: `trancada · gazua ×${n}` } : { k: 'tra' + d.inst, verbo: 'Arrombar', sub: 'trancada · faz barulho' };
  }
  _posPorta(d) { const m = this.W._doorXf(d).elements; return { x: m[12], y: m[13], z: m[14] }; }
  // USAR numa porta: true = tratou (estava trancada)
  usarPorta(d) {
    const df = this.dificPorta(d); if (!df) return false;
    const id = d.panel.id, b = this.W.buildings[d.panel.b], G = this.g;
    if (this.dentro(b)) { this.abertas.add(id); this.stats.porDentro++; G.toast('Destrancou por dentro.', 1.2); this.W.toggleDoor(d); G.invUI.save(); return true; }
    const pp = this._posPorta(d);
    this.abrirTrancado({ ...pp, nome: 'porta' }, { dificuldade: df,
      onOk: () => { this.abertas.add(id); G.invUI.save(); if (d.alive && d.target === 0) this.W.toggleDoor(d); },
      onFalha: () => {}, forcar: () => this.arrombarPorta(d) });
    return true;
  }
  // sem gazua: chuta até quebrar (dano de porta do mundo: farpas, som, porta em pedaços). Cada chute = barulho alto.
  arrombarPorta(d) {
    const G = this.g, W = this.W, A = G.audio, pp = this._posPorta(d), id = d.panel.id, self = this;
    return this.sv.iniciar({ titulo: 'Arrombando', sub: 'porta trancada · chutes', dur: CHUTE.passo * 8, x: pp.x, z: pp.z, raio: 2.6, passoSom: CHUTE.passo, // sem mãos: chute (tranco na câmera)
      som() {
        if (!d.alive) return; const P = G.player, dir = { x: pp.x - P.pos.x, y: 0, z: pp.z - P.pos.z }, L = Math.hypot(dir.x, dir.z) || 1;
        const V3 = G.camera.position.constructor; // THREE.Vector3 sem importar three (o módulo roda no Node nos testes)
        self.stats.chutes++; G.pk?.xp('for', 6); W.hitDoor(d, CHUTE.dano * (G.pk?.chute ?? 1), new V3(pp.x, pp.y, pp.z), new V3(dir.x / L, 0, dir.z / L), 2);
        G.noise(pp, RUIDO_CHUTE, { jogador: true }); G.shake?.(0.12); if (A && A.ctx) A.tone(0.12, 90, 50, 0.35, 'sine');
        if (!d.alive) { self.quebradas.add(id); self.stats.arrombadas++; if (G.sobrev.acao) G.sobrev.acao.dur = 0; }
      },
      fim: () => { G.invUI.save(); G.toast(d.alive ? 'A porta aguentou.' : 'Porta arrombada! (os zumbis ouviram)', 1.8); },
      cancelou: () => {} });
  }
  // ---------------------------------------------------------------- móveis (revista.js chama)
  dificMovel(key, tipo, x, z) { if (this.moveis.has(key) || this._inicio(x, z)) return 0; return movelTrancado(key, tipo); }
  rotuloMovel(nome) { const n = this.gazuas(); return n ? { verbo: 'Destrancar', sub: `${nome} · gazua ×${n}` } : { verbo: 'Arrombar', sub: `${nome} · trancado` }; }
  usarMovel(key, df, alvo, depois) {
    const ok = () => { this.moveis.add(key); this.stats.moveisAbertos++; this.g.invUI.save(); depois(); };
    return this.abrirTrancado(alvo, { dificuldade: df, onOk: ok, onFalha: () => {}, forcar: () => this.arrombarMovel(alvo, ok) });
  }
  arrombarMovel(alvo, ok) {
    const G = this.g, A = G.audio;
    return this.sv.iniciar({ titulo: 'Arrombando', sub: alvo.nome, dur: TEMPO_ARROMBA_MOVEL, x: alvo.x, z: alvo.z, raio: 2.9, passoSom: 0.75, anim: 'martelar', foco: alvo,
      som: () => { G.noise(alvo, RUIDO_ARROMBA_MOVEL, { jogador: true }); G.shake?.(0.06); if (A && A.ctx) { A.noise(0.2, 500, 1.5, 0.4, 'bandpass', 0.005, 0.6); A.tone(0.1, 140, 70, 0.25, 'square'); } },
      fim: () => { G.toast('Abriu na marra (fez barulho).', 1.4); ok(); }, cancelou: () => {} });
  }
  // ---------------------------------------------------------------- API: abrir qualquer coisa trancada
  abrirTrancado(alvo, o = {}) {
    const G = this.g, A = G.audio, df = Math.max(1, Math.min(3, o.dificuldade | 0 || 1)), D = DIFIC[df];
    const falha = (motivo) => { o.onFalha && o.onFalha({ motivo }); };
    if (!this.gazuas()) { if (o.forcar) return o.forcar(); G.toast('Trancado. Precisa de uma gazua.', 1.6); falha('sem_gazua'); return false; }
    const mini = new Minijogo(this.sv, { tipo: 'gazua', titulo: 'Gazua', sub: `${alvo.nome || 'fechadura'} · ${['', 'fácil', 'média', 'difícil'][df]}`, botao: 'ASSENTAR PINO',
      pular: o.forcar ? 'Arrombar' : 'Desistir', pinos: D.pinos, largura: D.largura, vel: D.vel, dur: D.dur, erro: D.erro,
      dica: 'toque quando a gazua acender', som: (ev) => { if (!A || !A.ctx) return;
        if (ev === 'pino') A.tone(0.05, 2400, 1800, 0.12, 'square'); else if (ev === 'erro') A.tone(0.08, 300, 180, 0.12, 'sawtooth'); } });
    this.sv.iniciar({ titulo: 'Gazua', sub: alvo.nome, dur: 1e9, mini, x: alvo.x, z: alvo.z, raio: o.raio || 2.8, passoSom: 0.5, anim: 'revistar', foco: { x: alvo.x, y: alvo.y ?? 1.0, z: alvo.z },
      som: () => { if (A && A.ctx && Math.random() < 0.5) A.tone(0.03, 3200 + Math.random() * 800, 2600, 0.04, 'triangle'); },
      fim: (res) => {
        if (res === 'ok') { this.stats.gazuaOk++; const q = Math.random() < QUEBRA_OK; if (q) { this._usaGazua(); this.stats.gazuaQuebrou++; }
          G.toast(q ? 'Abriu! (a gazua quebrou no fim)' : 'Abriu!', 1.4); if (A && A.ctx) A.tone(0.12, 900, 600, 0.2, 'square'); o.onOk && o.onOk(); return; }
        if (res === 'pulou') { if (o.forcar) return o.forcar(); falha('desistiu'); return; }
        this.stats.gazuaFalhou++;
        if (Math.random() < QUEBRA_FALHA[df]) { this._usaGazua(); this.stats.gazuaQuebrou++; G.toast('A gazua quebrou!', 1.6); if (A && A.ctx) A.tone(0.15, 1800, 400, 0.25, 'square'); falha('quebrou'); }
        else { G.noise(alvo, RUIDO_FALHA, { jogador: true }); G.toast('A gazua escapou — fez barulho.', 1.6); if (A && A.ctx) A.noise(0.25, 1400, 2, 0.35, 'bandpass', 0.005, 0.5); falha('barulho'); }
      },
      cancelou: () => falha('cancelou') });
    return true;
  }
  // ---------------------------------------------------------------- save
  toJSON() { return { a: [...this.abertas], q: [...this.quebradas], m: [...this.moveis] }; }
  load(o) {
    this.abertas.clear(); this.quebradas.clear(); this.moveis.clear(); this._pend = null;
    if (!o || typeof o !== 'object') return;
    for (const k of o.a || []) if (Number.isInteger(k)) this.abertas.add(k);
    for (const k of o.q || []) if (Number.isInteger(k)) this.quebradas.add(k);
    for (const k of o.m || []) if (typeof k === 'string' && /^\d+:\d+$/.test(k)) this.moveis.add(k);
    this._pend = [...this.quebradas];
  }
  update() { // portas arrombadas no save: somem quietas (sem estilhaço) assim que o mundo existir
    if (!this._pend || !this._pend.length || !this.W || !this.W.doors) return;
    if (!this._porId) { this._porId = new Map(); for (const d of this.W.doors) this._porId.set(d.panel.id, d); }
    for (const id of this._pend) { const d = this._porId.get(id); if (d && d.alive) { d.alive = false; this.W._doorDropCollider(d); this.W._doorMatrix(d); this.W.movingDoors.delete(d); } }
    this._pend = null;
  }
}
