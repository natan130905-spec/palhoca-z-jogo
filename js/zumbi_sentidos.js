// zumbis-v1 — sentidos dos zumbis comuns (audição com alcance e queda, visão em cone, atenção) e população em volta do jogador.
// Lógica pura, sem three.js nem Rapier (roda no Node: test/zumbis/node/sentidos.mjs). Os chefes (historia) NÃO usam isto.
//
// Antes (integracao-5): qualquer barulho chamava TODOS os zumbis num raio duro (tiro 70–140 m, sem queda, sem parede); andar perto
// (4 m) ou correr (11 m) virava perseguição na hora, em volta toda e através de parede; a visão era 360° (26 m de dia, 13 de noite) e,
// passados 6 s sem ver, o zumbi ia direto aonde o jogador ESTAVA AGORA (sabia sempre). Não dava para despistar.

// ---- audição: raio em metros a céu aberto. Dentro do raio a intensidade cai em linha reta (1 no ponto, 0 na borda).
// Parede/teto entre a fonte e o zumbi: o raio vale PAREDE ×. Jogador dentro de casa: barulho dele vale DENTRO ×.
export const FATOR_TIRO = 0.62; // raio do tiro = barulho da arma (armas_dados.js, já com silenciador) × FATOR_TIRO
export const RUIDO = {
  passoAgachado: 1.2, passoAndar: 6, passoCorrer: 15, pouso: 8,  // passos do jogador (a cada pé)
  golpe: 7,                                                       // taco/marreta acertando (zumbi grunhe, pancada)
  tiroAntigo: 75 * FATOR_TIRO,                                    // pistola antiga do player.js
  motorParado: 12, motorPorMs: 1.4, motorMax: 40,                 // motor ligado: 12 m + 1,4 m por m/s (máx. 40 m), a cada 1,2 s
  buzina: 55, batidaCarro: 30, vidroCarro: 30,
  explosao: 110, alarme: 70, desabar: 45,
};
export const PAREDE = 0.5, DENTRO = 0.65;
// ouvido: quanto de atenção um barulho dá (intensidade × ganho). Atenção ≥ SUSPEITO = vai investigar; ≥ 1 = persegue.
export const GANHO_SOM = { passo: 0.7, tiro: 1.35, golpe: 1.0, outro: 1.1 };
export const intensidade = (d, r) => (r > 0 && d < r ? 1 - d / r : 0);

// ---- visão
export const VISAO = {
  dia: 24, noite: 9,          // alcance com o jogador de pé, em movimento, a céu aberto (noite = sem luz)
  lanterna: 22,               // lanterna acesa: de noite vêem a luz de longe
  agachado: 0.55, parado: 0.8, escuroDentro: 0.65,
  cone: 62 * Math.PI / 180,   // meio ângulo do cone (calmo); investigando abre para CONE_ALERTA; perseguindo = em volta toda
  coneAlerta: 100 * Math.PI / 180,
  toque: 1.6,                 // mais perto que isto: sente, de qualquer lado
  toqueAgachado: 0.75,        // agachado e devagar dá para chegar por trás até o alcance do golpe (abate silencioso)
  perseguindo: 1.5,           // quem já persegue enxerga 1,5 × mais longe (sabe para onde olhar)
};
export const ATENCAO = { suspeito: 0.3, queda: 0.09, memoria: 2.2, busca: 7 };

// luz 0 (noite escura) → 1 (dia claro). Alcance da visão para o estado atual do jogador.
export function alcanceVisao(luz, op = {}) {
  let r = VISAO.noite + (VISAO.dia - VISAO.noite) * Math.max(0, Math.min(1, luz));
  if (op.lanterna) r = Math.max(r, VISAO.lanterna);
  if (op.dentro && luz < 0.6) r *= VISAO.escuroDentro;
  if (op.agachado) r *= VISAO.agachado;
  if (op.parado) r *= VISAO.parado;
  return r;
}
// atenção por segundo vendo o jogador a d metros (alcance R): perto enche em ~0,4 s, na borda em ~2 s
export function ganhoVisao(d, R) { const k = Math.max(0, 1 - d / R); return 0.5 + 2.2 * k * k; }
// o jogador está dentro do cone? (yaw do zumbi: frente = (sin yaw, cos yaw))
export function noCone(yaw, dx, dz, meio) {
  const d = Math.hypot(dx, dz) || 1, c = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d;
  return c >= Math.cos(meio);
}

// ---- população (por qualidade: Leve, Médio, Alto). bolha = zumbis comuns vivos que o jogo mantém perto do jogador
// (dentro de RAIO); noite × NOITE. Nascem num anel fora da vista (de preferência atrás) e somem longe (DESPAWN) se não perseguem.
export const POP = {
  bolha: [70, 105, 160], noite: 1.3,
  raio: [95, 120, 150], nasceMin: [55, 65, 75], despawn: [130, 160, 195],
  ativos: [30, 42, 64],          // com corpo físico (Rapier)
  raioAtivo: [46, 52, 58],
  perto: [26, 36, 52],           // até aqui: modelo completo (6 partes); depois: corpo único barato (1 chamada)
  logicaLonge: 3,                // longe (sem física): a IA roda 1 vez a cada N quadros (com o dt somado)
};
export const capDe = (nivel, noite) => Math.round(POP.bolha[nivel] * (noite ? POP.noite : 1));

// ---- abate silencioso: agachado, por trás, zumbi sem perceber, taco ou marreta
export const ABATE = { dist: 2.1, atras: 110 * Math.PI / 180 };
export function porTras(yaw, zx, zz, px, pz) { // ângulo entre a frente do zumbi e o jogador > ABATE.atras
  const dx = px - zx, dz = pz - zz, d = Math.hypot(dx, dz) || 1, c = (Math.sin(yaw) * dx + Math.cos(yaw) * dz) / d;
  return c <= Math.cos(ABATE.atras);
}
