// maos-v26 — BALÍSTICA barata: cada bala tem posição e velocidade e anda em passos fixos (1/120 s) com gravidade, resistência do ar e
// vento. O teste do caminho (mundo + zumbis + peças sem colisor) continua sendo o de armas_jogo.js, agora por SEGMENTO de cada passo.
// Tabela fácil de ajustar (por perfil de munição):
//   v0     — velocidade de saída (m/s), perto da real
//   k      — resistência do ar simples: dv/dt = −k·|v|·v (1/m). A velocidade cai como v0·e^(−k·x)
//   queda  — multiplica a gravidade (jogo: a queda real da pistola até 60 m é ~0,15 m, pouco para sentir)
//   vento  — aceleração lateral por m/s de vento (m/s² por m/s): o desvio cresce com o tempo de voo (≈ ½·a·t²)
// Metas de jogo (balistica.mjs confere): pistola ~0,5–1 m de queda a 60 m e ~0,5–1 m de desvio com vento forte (8 m/s) a 50 m;
// fuzil de precisão ~1 m de queda a 250 m e ~1–2 m de desvio a 250 m.
export const BALISTICA = {
  '9mm':    { v0: 350, k: 0.0020, queda: 3.6, vento: 8.4 },
  '38':     { v0: 300, k: 0.0022, queda: 3.0, vento: 6.4 },
  '45':     { v0: 260, k: 0.0024, queda: 2.6, vento: 5.0 },
  '556':    { v0: 900, k: 0.0011, queda: 1.75, vento: 3.4 },
  '762':    { v0: 800, k: 0.0008, queda: 1.6, vento: 3.2 },
  '12':     { v0: 400, k: 0.0120, queda: 2.0, vento: 6.0 },   // chumbo: perde velocidade muito rápido
  '12_balote': { v0: 450, k: 0.0035, queda: 2.0, vento: 5.0 },
};
export const G = 9.81, PASSO = 1 / 120;
export function perfilBala(calibre, projeteis) { return (calibre === '12' && projeteis === 1 && BALISTICA['12_balote']) || BALISTICA[calibre] || BALISTICA['9mm']; }

// um passo de integração (semi-implícito): p, v = {x,y,z}; w = vento {x, z} (m/s, no chão)
export function passo(p, v, B, w, dt = PASSO) {
  const sp = Math.hypot(v.x, v.y, v.z), d = B.k * sp;
  v.x += (-d * v.x + B.vento * (w ? w.x : 0)) * dt;
  v.y += (-d * v.y - G * B.queda) * dt;
  v.z += (-d * v.z + B.vento * (w ? w.z : 0)) * dt;
  p.x += v.x * dt; p.y += v.y * dt; p.z += v.z * dt;
}
// voo livre (sem mundo) até a distância horizontal X ao longo de +z com saída reta: devolve { queda, lado, t, v } — para testes/tabela
export function voo(B, X, w = null) {
  const p = { x: 0, y: 0, z: 0 }, v = { x: 0, y: 0, z: B.v0 }; let t = 0;
  while (p.z < X && t < 10) { passo(p, v, B, w); t += PASSO; }
  return { queda: -p.y, lado: p.x, t, v: Math.hypot(v.x, v.y, v.z) };
}
