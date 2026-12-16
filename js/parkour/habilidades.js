// parkour-v1 — HABILIDADES que sobem fazendo (aba HABILIDADES do inventário). Só dados e contas: sem three.js, sem DOM.
// Cada habilidade tem XP; o nível sai da tabela NIVEIS. Os efeitos são fatores lidos pelo jogo (player.js, armas_jogo.js, base.js…)
// através de game.pk (parkour.js). Save: dentro do pz_inv_v1.sv.pk (sobrev extra).
//   agi  Agilidade (parkour): correr (metros), pular, movimentos de parkour → movimentos novos, menos gasto de fôlego, um pouco mais rápido
//   for  Força: golpes que acertam, chutes de porta → golpe mais forte, chute mais forte, golpe gasta menos fôlego
//   int  Inteligência: construir, consertar, cozinhar, fabricar → libera peças da base (as básicas ficam livres no nível 0)
//   arm  Armas: atirar, recarregar → menos recuo, recarga mais rápida, menos dispersão (mira mais firme)
export const HAB_IDS = ['agi', 'for', 'int', 'arm'];

// XP acumulado para chegar a cada nível (índice = nível). Nível máximo 10.
export const NIVEIS = {
  agi: [0, 100, 280, 550, 900, 1350, 1900, 2600, 3400, 4300, 5300],
  for: [0, 40, 120, 250, 420, 650, 950, 1300, 1750, 2300, 3000],
  int: [0, 30, 90, 180, 300, 460, 660, 900, 1200, 1550, 2000],
  arm: [0, 25, 75, 150, 260, 400, 580, 800, 1060, 1360, 1700],
};
export const NOMES = { agi: 'Agilidade', for: 'Força', int: 'Inteligência', arm: 'Armas' };
export const COMO = { // de onde vem o XP (texto da aba)
  agi: 'Correr, pular e fazer parkour.', for: 'Golpes que acertam e chutes em portas.',
  int: 'Construir, consertar carros, cozinhar e fabricar.', arm: 'Atirar e recarregar.',
};
// quanto XP cada ação dá
export const XP = {
  metroCorrendo: 1, metroAndando: 0.1, pulo: 4, salto: 12, escalada: 16, deslize: 8, janela: 20,
  golpeZumbi: 4, golpeCoisa: 2, chute: 6,
  construir: 12, consertar: 15, cozinhar: 10, fabricar: 6,
  tiro: 1, recarga: 3,
};

// movimentos de parkour: nível de Agilidade que libera cada um (em ordem)
export const MOVIMENTOS = [
  { id: 'salto', nivel: 1, nome: 'Pular obstáculo', desc: 'Muro baixo, capô, grade (0,5–1,1 m): corra e pule perto.' },
  { id: 'deslize', nivel: 2, nome: 'Deslizar', desc: 'Correndo: tecla C no PC, botão DESLIZAR no celular.' },
  { id: 'escalada', nivel: 3, nome: 'Escalar beiral', desc: 'Muro ou laje até ~2 m: pule de frente para subir com as mãos.' },
  { id: 'janela', nivel: 4, nome: 'Pular janela', desc: 'Janela de vidro quebrado: pule de frente. Limpe os cacos com um pano antes!' },
];

// peças da base liberadas por Inteligência (as que não estão aqui ficam livres desde o nível 0)
export const NIVEL_PECA = { telhado: 1, escada: 1, parede_tijolo: 2, fogao_lenha: 2, parede_metal: 3, luminaria: 3, gerador: 4 };

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
export function nivelDe(id, xp) { const t = NIVEIS[id]; let n = 0; while (n < t.length - 1 && xp >= t[n + 1]) n++; return n; }
// progresso dentro do nível atual: { nivel, xp, de, ate, frac }
export function progresso(id, xp) {
  const t = NIVEIS[id], n = nivelDe(id, xp), max = n >= t.length - 1;
  return { nivel: n, xp, de: t[n], ate: max ? t[n] : t[n + 1], frac: max ? 1 : cl((xp - t[n]) / (t[n + 1] - t[n]), 0, 1), max };
}
// efeitos por nível (puros: testados no node)
export const EFEITO = {
  folego: (n) => 1 - 0.04 * Math.min(n, 10),          // gasto de fôlego correndo (×): −4 %/nível, até −40 %
  velocidade: (n) => 1 + 0.008 * Math.min(n, 10),     // correr (×): +0,8 %/nível, até +8 %
  golpe: (n) => 1 + 0.05 * Math.min(n, 10),           // dano do golpe (×): +5 %/nível, até +50 %
  chute: (n) => 1 + 0.1 * Math.min(n, 10),            // dano do chute na porta (×): +10 %/nível, até 2×
  folegoGolpe: (n) => 1 - 0.04 * Math.min(n, 10),     // fôlego por golpe (×)
  recuo: (n) => 1 - 0.03 * Math.min(n, 10),           // recuo (×): −3 %/nível, até −30 %
  recarga: (n) => 1 - 0.03 * Math.min(n, 10),         // tempo de recarga (×): −3 %/nível, até −30 %
  dispersao: (n) => 1 - 0.04 * Math.min(n, 10),       // dispersão/balanço (×): −4 %/nível, até −40 %
};
// texto do que cada nível dá (aba)
export function ganhosDoNivel(id, n) {
  const g = [];
  if (id === 'agi') { const m = MOVIMENTOS.find(x => x.nivel === n); if (m) g.push('Libera: ' + m.nome); g.push('−4% fôlego ao correr', '+0,8% velocidade'); }
  if (id === 'for') g.push('+5% dano de golpe', '+10% força do chute', '−4% fôlego por golpe');
  if (id === 'int') { const p = Object.entries(NIVEL_PECA).filter(([, v]) => v === n).map(([k]) => k); if (p.length) g.push('Libera na base: ' + p.join(', ')); else g.push('Mais experiência de construção'); }
  if (id === 'arm') g.push('−3% recuo', '−3% tempo de recarga', '−4% dispersão');
  return g;
}

export class Habilidades {
  constructor(aoSubir) { this.xp = { agi: 0, for: 0, int: 0, arm: 0 }; this.aoSubir = aoSubir || null; this.stats = { ganhos: 0, subidas: 0 }; }
  nivel(id) { return nivelDe(id, this.xp[id] || 0); }
  // ganha XP; devolve o nível novo se subiu (e chama aoSubir(id, nivel))
  ganhar(id, q) {
    if (!(id in this.xp) || !(q > 0) || !Number.isFinite(q)) return 0;
    const n0 = this.nivel(id); this.xp[id] = Math.min(1e7, this.xp[id] + q); this.stats.ganhos++;
    const n1 = this.nivel(id); if (n1 > n0) { this.stats.subidas++; for (let n = n0 + 1; n <= n1; n++) this.aoSubir && this.aoSubir(id, n); return n1; }
    return 0;
  }
  liberado(mov) { const m = MOVIMENTOS.find(x => x.id === mov); return !!m && this.nivel('agi') >= m.nivel; }
  nivelPeca(t) { return NIVEL_PECA[t] || 0; }
  pecaLiberada(t) { return this.nivel('int') >= this.nivelPeca(t); }
  get folego() { return EFEITO.folego(this.nivel('agi')); }
  get velocidade() { return EFEITO.velocidade(this.nivel('agi')); }
  get golpe() { return EFEITO.golpe(this.nivel('for')); }
  get chute() { return EFEITO.chute(this.nivel('for')); }
  get folegoGolpe() { return EFEITO.folegoGolpe(this.nivel('for')); }
  get recuo() { return EFEITO.recuo(this.nivel('arm')); }
  get recarga() { return EFEITO.recarga(this.nivel('arm')); }
  get dispersao() { return EFEITO.dispersao(this.nivel('arm')); }
  toJSON() { const o = {}; for (const k of HAB_IDS) o[k] = Math.round(this.xp[k] * 10) / 10; return o; }
  load(s) { for (const k of HAB_IDS) { const v = s && +s[k]; this.xp[k] = Number.isFinite(v) && v > 0 ? Math.min(1e7, v) : 0; } }
}
