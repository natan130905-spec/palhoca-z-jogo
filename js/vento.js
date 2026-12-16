// maos-v26 — VENTO global (módulo separado; não mexe no dia/noite nem no clima): direção e força 0..~8 m/s que mudam devagar, em
// rajadas suaves ao longo de minutos (soma de senos com períodos longos e fases da semente → determinístico para os testes).
// Usado pela balística (balistica.js) e copiado no vento visual que já existia (atmos.js ATM.wind: árvores, grama, riscos), para os
// dois baterem: mesma direção, força visual = força / 8.
// Direção: ângulo no chão, x = leste (+x do mundo), z = sul (+z do mundo); vetor em m/s em this.v = { x, z }.
export const VENTO_MAX = 8;
const rng = (s) => () => { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

export class Vento {
  constructor(semente = 1) { this.semear(semente); this.t = 0; this.fixo = null; this.v = { x: 0, z: 0 }; this.forca = 0; this.dir = 0; this.quadro(0); }
  semear(semente) { const r = rng(semente); this.semente = semente; this.f = [0, 0, 0, 0, 0, 0].map(() => r() * Math.PI * 2); this.dir0 = r() * Math.PI * 2; this.base = 0.35 + 0.25 * r(); }
  // fixo = { dir (rad), forca (m/s) } para testes; null = natural
  quadro(dt) {
    if (dt > 0 && Number.isFinite(dt)) this.t += Math.min(dt, 0.25);
    const t = this.t, f = this.f, T = 2 * Math.PI;
    if (this.fixo) { this.dir = this.fixo.dir; this.forca = this.fixo.forca; }
    else {
      const r = this.base + 0.3 * Math.sin(T * t / 170 + f[0]) + 0.15 * Math.sin(T * t / 53 + f[1]) + 0.07 * Math.sin(T * t / 17 + f[2]); // rajadas
      this.forca = VENTO_MAX * Math.max(0, Math.min(1, r));
      this.dir = this.dir0 + 0.9 * Math.sin(T * t / 420 + f[3]) + 0.25 * Math.sin(T * t / 97 + f[4]);   // gira devagar
    }
    this.v.x = Math.cos(this.dir) * this.forca; this.v.z = Math.sin(this.dir) * this.forca;
    return this.v;
  }
  // 0 calmo, 1 fraco (< 2,5 m/s), 2 médio (< 5,5), 3 forte
  nivel() { return this.forca < 0.6 ? 0 : this.forca < 2.5 ? 1 : this.forca < 5.5 ? 2 : 3; }
  // copia no vento visual (atmos.js ATM.wind: x, y = direção no chão (x leste, y sul), z = força 0..1)
  visual(w) { if (!w) return; const n = this.forca > 1e-3 ? 1 / this.forca : 0; if (n) { w.x = this.v.x * n; w.y = this.v.z * n; }
    // força visual = força / 8, mais a tremida rápida que o vento visual já tinha (w.z de ventoAtualiza oscila em volta de ~0,35)
    const k = this.forca / VENTO_MAX; w.z = Math.max(0, Math.min(1, k + 0.5 * k * ((w.z || 0.35) - 0.35))); }
}
