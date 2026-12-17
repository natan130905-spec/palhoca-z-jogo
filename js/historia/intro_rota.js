// intro-v1 — ROTA da cena de abertura (matemática pura, sem three.js: dá para testar no Node).
// Caminho do carro do caçador: Av. Barão do Rio Branco descendo para o sul na faixa da DIREITA (mão brasileira; 2,5 m do eixo, a
// avenida tem 10 m), curva à esquerda na rua da Praça 7 de Setembro (7 m) andando 1,1 m à ESQUERDA do eixo, para passar longe dos
// táxis parados na faixa da direita (map.cars, 1,9 m do eixo). Pontos das ruas = map.json (ruas 148 e 46).
// Velocidade por trechos (m/s × tempo da cena); posição = integral. O fim da rota (s = comprimento) é o ponto da batida.
export const AV = [[149.1, -192.4], [143.8, -165.1], [142.2, -157.4], [140.1, -146.3], [137.7, -134.0], [130.2, -94.3], [128.6, -86.3], [125.4, -69.2], [122.8, -57.3], [121.3, -50.2]];
export const PR = [[121.3, -50.2], [124.9, -49.3], [225.3, -24.0]];
export const PR_DIR = (() => { const dx = 225.3 - 124.9, dz = -24.0 + 49.3, l = Math.hypot(dx, dz); return [dx / l, dz / l]; })();
export const LADO_AV = 2.5, LADO_PR = -1.1; // + = direita de quem anda
// direita de quem anda para a frente f = (fx, fz) com x leste e z sul: (-fz, fx)
export const direita = (fx, fz) => [-fz, fx];

function desloca(pts, off) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, [rx, rz] = direita(dx / l, dz / l);
    out.push([pts[i][0] + rx * off, pts[i][1] + rz * off]);
  }
  return out;
}
function corta(pts, de, ate) { // pedaço da linha entre os comprimentos de..ate
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const at = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const k = (s - L[i - 1]) / ((L[i] - L[i - 1]) || 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]; };
  const out = [at(de)]; for (let i = 0; i < L.length; i++) if (L[i] > de && L[i] < ate) out.push(pts[i]); out.push(at(ate)); return { out, tot: L[L.length - 1] };
}
// linha densa (0,5 m) com comprimento acumulado; curva da esquina = Bézier quadrática entre as duas faixas
export function montarRota(fimPraca) {
  const av = desloca(AV, LADO_AV), pr = desloca(PR, LADO_PR);
  const { out: a, tot: ta } = corta(av, 0, 1e9); const A = corta(av, 0, ta - 9).out;
  const B = corta(pr, 9.5, fimPraca).out;
  // controle da curva: cruzamento das duas faixas (prolonga as retas)
  const a1 = A[A.length - 2], a2 = A[A.length - 1], b1 = B[0], b2 = B[1];
  const d1 = [a2[0] - a1[0], a2[1] - a1[1]], d2 = [b2[0] - b1[0], b2[1] - b1[1]], den = d1[0] * d2[1] - d1[1] * d2[0];
  const t = den ? ((b1[0] - a2[0]) * d2[1] - (b1[1] - a2[1]) * d2[0]) / den : 0.5, C = [a2[0] + d1[0] * t, a2[1] + d1[1] * t];
  const curva = []; for (let k = 1; k < 12; k++) { const u = k / 12, v = 1 - u; curva.push([v * v * a2[0] + 2 * v * u * C[0] + u * u * b1[0], v * v * a2[1] + 2 * v * u * C[1] + u * u * b1[1]]); }
  const grossa = [...A, ...curva, ...B];
  // reamostra a cada 0,5 m
  const P = [grossa[0]], S = [0];
  for (let i = 1; i < grossa.length; i++) { const p = grossa[i - 1], q = grossa[i], d = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(d / 0.5));
    for (let k = 1; k <= n; k++) { const u = k / n; P.push([p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]); S.push(S[S.length - 1] + d / n); } }
  const tot = S[S.length - 1];
  const ponto = (s) => { s = Math.max(0, Math.min(tot, s)); let lo = 0, hi = S.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
    const k = (s - S[lo]) / ((S[hi] - S[lo]) || 1); return [P[lo][0] + (P[hi][0] - P[lo][0]) * k, P[lo][1] + (P[hi][1] - P[lo][1]) * k]; };
  const frente = (s) => { const a = ponto(s - 1.2), b = ponto(s + 1.2), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; };
  const esquina = ta - 9 + 0; // comprimento onde começa a curva
  return { P, S, tot, ponto, frente, esquina, inicioPraca: esquina + 2 * Math.hypot(C[0] - a2[0], C[1] - a2[1]) };
}
// velocidade (m/s) em função do tempo da cena: [t, v] (linear entre os pontos)
export const VEL = [[0, 10.5], [8.6, 10.5], [9.8, 5.5], [11.6, 6.8], [12.8, 5.2], [15.0, 5.2], [16.6, 8.6], [19.7, 8.6], [21.3, 4.2]];
export function velEm(t) { const V = VEL; if (t <= V[0][0]) return V[0][1]; for (let i = 1; i < V.length; i++) if (t <= V[i][0]) { const k = (t - V[i - 1][0]) / (V[i][0] - V[i - 1][0]); return V[i - 1][1] + (V[i][1] - V[i - 1][1]) * k; } return V[V.length - 1][1]; }
// s(t) relativo: distância percorrida de t0 até t
export function distEntre(t0, t1) { let s = 0; const h = 0.01; for (let t = t0; t < t1; t += h) s += velEm(t + h / 2) * Math.min(h, t1 - t); return s; }
