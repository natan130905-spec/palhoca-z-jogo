// historia-v1 — DANO POR LUGAR (todos os zumbis). Lógica pura (sem three.js): perfis, multiplicadores, vida de cada membro e corte.
// Regras (pedido do responsável):
//  · cabeça = multiplicador alto (zumbi comum morre com 1 tiro de pistola na cabeça; golpe de taco na cabeça quase mata);
//  · braço: tira pouca vida do corpo, mas acumula no braço; passou da vida do braço = braço cai (o zumbi continua, ataque mais fraco);
//  · perna: idem; perna cortada = o zumbi cai e RASTEJA (bem mais devagar);
//  · zumbis mais fortes pedem mais acertos por membro (corredor um pouco; os nomeados muito mais; partes blindadas, ex.: tronco do Fortão).
// Fontes: 'fogo' (armas_jogo.js — já multiplicou a cabeça pelo multCabeca da arma quando pt.y > z.y + 1,5: aqui isso é desfeito para
// não contar duas vezes), 'fogo0' (pistola antiga do player.js, sem multiplicador), 'corpo' (taco, marreta, coronhada), 'explosao'.
export const MULT_CABECA_ARMAS = 2; // = BASE.multCabeca de armas_dados.js (o guardião test/historia/node confere)

export const PERFIS = {
  comum:    { cabeca: 3.0, cabecaCorpo: 2.2, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 40, hpPerna: 55, armadura: {} },
  corredor: { cabeca: 3.0, cabecaCorpo: 2.2, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 60, hpPerna: 90, armadura: {} },
};
export const perfilDe = (z) => (z.chefe && z.chefe.perfil) || (z.runner ? PERFIS.corredor : PERFIS.comum);
const MEMBRO = { bracoE: 'braco', bracoD: 'braco', pernaE: 'perna', pernaD: 'perna' };

// multiplicador de vida da parte para esta fonte
export function multParte(P, parte, fonte) {
  if (parte === 'cabeca') return fonte === 'corpo' ? P.cabecaCorpo : P.cabeca;
  if (parte === 'torso') return P.torso;
  return P[MEMBRO[parte]] ?? 1;
}

// aplica o acerto. dmg = valor que chegou ao zombies.damage; jaCabeca = a arma de fogo já multiplicou como cabeça.
// Devolve { dano (vida do corpo), parte, cortou (nome do membro ou null), bloqueado (fração tirada pela armadura) }. Muda z.corte/z.membros.
export function aplicar(z, parte, dmg, fonte, jaCabeca) {
  const P = perfilDe(z);
  if (fonte === 'explosao' || !parte) return { dano: dmg, parte: 'torso', cortou: null, bloqueado: 0 };
  const base = jaCabeca ? dmg / MULT_CABECA_ARMAS : dmg;
  if (z.corte && z.corte[parte]) parte = 'torso'; // coto: o que sobra conta como tronco
  const arm = Math.max(0, Math.min(0.95, P.armadura[parte] || 0));
  const efet = base * (1 - arm);
  const dano = efet * multParte(P, parte, fonte);
  let cortou = null;
  const tipo = MEMBRO[parte];
  if (tipo) {
    const m = z.membros || (z.membros = {});
    const hp0 = tipo === 'braco' ? P.hpBraco : P.hpPerna;
    m[parte] = (m[parte] ?? hp0) - efet * (fonte === 'corpo' ? 1.25 : 1); // golpe pesado corta melhor que bala
    if (m[parte] <= 0) { (z.corte || (z.corte = {}))[parte] = true; cortou = parte; }
  }
  return { dano, parte, cortou, bloqueado: arm };
}

// força do ataque do zumbi (braços cortados batem mais fraco)
export function fatorAtaque(z) {
  const C = z.corte; if (!C) return 1;
  const n = (C.bracoE ? 1 : 0) + (C.bracoD ? 1 : 0);
  return n === 0 ? 1 : n === 1 ? 0.6 : 0.3;
}
// velocidade (perna cortada = rasteja)
export function fatorAndar(z) {
  const C = z.corte; if (!C) return 1;
  const p = (C.pernaE ? 1 : 0) + (C.pernaD ? 1 : 0), b = (C.bracoE ? 1 : 0) + (C.bracoD ? 1 : 0);
  if (!p) return 1;
  return (p === 1 ? 0.34 : 0.24) * (b === 2 ? 0.5 : 1);
}
export const NOME_PARTE = { cabeca: 'CABEÇA', torso: '', bracoE: 'BRAÇO', bracoD: 'BRAÇO', pernaE: 'PERNA', pernaD: 'PERNA' };
