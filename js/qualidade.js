// Etapa 7 · L0 — tabela de qualidade (QUAL) e decisão da resolução dinâmica (_adapt), sem import: roda no Node (teste E7-0b).
// QUAL.metaMs = meta de quadro por qualidade. Leve 33,3 ms (30 fps no Redmi); Médio e Alto 16,7 ms (60 fps).
export const QUAL = {
  viewDist: [110, 160, 230],
  maxPR: [1, 1.5, 2],
  metaMs: [33.3, 16.7, 16.7],
};
export const qualidade = (level) => ({ level, viewDist: QUAL.viewDist[level], maxPR: QUAL.maxPR[level], metaMs: QUAL.metaMs[level] });

// Regra de cada janela de 1 s (lento/rápido):
//  - meta de 60 fps (metaMs ≤ 16,7 + folga; Médio/Alto): EXATAMENTE a regra de antes — lento = média > 1,45 × período e > 20 ms;
//    rápido = média < 1,2 × período. O plano escreve a regra nova para todas as qualidades, mas também exige que o Médio/Alto
//    "decida igual a antes" (aceite do L0, §4 do plano): aplicar a fórmula nova a eles mudaria a decisão (a 90 Hz, lento passaria de
//    > 20 ms para > 19,2 ms). Por isso a regra nova vale só onde a meta é maior que o período de 60 Hz (hoje: o Leve).
//  - meta maior (Leve, 33,3 ms): ref = max(período, metaMs); lento = média > 1,15 × ref; rápido = média < 0,8 × ref.
//    A 30 fps (33 ms) numa tela de 90 Hz o Leve não é mais "lento" (antes era sempre, e a resolução descia até 0,6).
export const META_60 = 1000 / 60 + 0.05;
export function classificar(avg, period, metaMs) {
  if (!(metaMs > META_60)) return { lento: avg > period * 1.45 && avg > 20, rapido: avg < period * 1.2 };
  const ref = Math.max(period, metaMs);
  return { lento: avg > ref * 1.15, rapido: avg < ref * 0.8 };
}
// Uma janela: devolve a nova razão de pixels. O resto é igual a antes: troca no máximo 1× a cada 5 s, desce 0,1 depois de 3 janelas
// lentas seguidas, sobe 0,1 depois de 2 rápidas; 4 s depois de descer confere se ajudou (senão volta e bloqueia a descida por 30 s).
// A = estado { slow, fast, last, block, test } (o chamador zera slow/fast e grava last quando a razão muda).
export function adaptJanela(A, avg, period, now, pr, maxPR, minPR, metaMs) {
  if (A.test && now - A.test.t > 4) { // 4 s depois de descer: ajudou?
    if (avg > A.test.avg * 0.92 && A.test.pr <= maxPR) { pr = A.test.pr; A.block = now + 30; } // não ajudou: volta
    A.test = null;
  } else {
    const c = classificar(avg, period, metaMs);
    A.slow = c.lento ? A.slow + 1 : 0;
    A.fast = c.rapido ? A.fast + 1 : 0;
    if (now - A.last >= 5) {
      if (A.slow >= 3 && pr > minPR && now >= A.block) { A.test = { t: now, avg, pr }; pr = Math.max(minPR, +(pr - 0.1).toFixed(2)); }
      else if (A.fast >= 2 && pr < maxPR) pr = Math.min(maxPR, +(pr + 0.1).toFixed(2));
    }
  }
  return pr;
}
// período da tela: 10% mais curtos dos últimos 120 quadros, entre 6,5 e 16,7 ms (telas ≥ 60 Hz) — igual a antes
export const periodoTela = (iv) => { const s = iv.slice().sort((x, y) => x - y); return Math.max(6.5, Math.min(1000 / 60, s[Math.floor(s.length * 0.1)] || 16.7)); };
