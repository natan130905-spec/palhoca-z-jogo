// sobrevivencia-c: cabeça e mãos em primeira pessoa durante as ações (revistar, cozinhar, martelar, comer/beber, vomitar).
// Câmera: deslocamentos SOMADOS depois do jogador (como o vômito): olhar para o móvel/panela, inclinar, abaixar um pouco.
// Tudo é suavizado (mola criticamente amortecida); ao terminar ou cancelar o alvo volta a zero e a vista volta sozinha
// para onde o jogador estava olhando (o yaw/pitch dele nunca é mexido). Andar continua cancelando (sobrev.update).
import { tocarJa, soltar } from './anims_sv.js';

const LIM = { pitch: [-0.6, 0.3], yaw: 0.6 };
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const cl = (v, a, b) => Math.max(a, Math.min(b, v));

export class AcaoFP {
  constructor(sv) { this.sv = sv; this.g = sv.g; this.tipo = null; this.t = 0; this.foco = null; this.c = { p: 0, y: 0, r: 0, h: 0 }; this.v = { p: 0, y: 0, r: 0, h: 0 }; this.stats = { inicios: 0, soltas: 0, maxP: 0, maxY: 0 }; }
  get M() { return this.g.player && this.g.player.maos; }
  // tipo: revistar | cozinhar | martelar | comer | beber | vomitar; foco = ponto do mundo para onde olhar; dur = duração da ação
  inicia(tipo, foco = null, dur = 0) {
    const M = this.M, nomeA = tipo === 'revistar' ? 'sv_revistar' : tipo === 'cozinhar' ? 'sv_panela' : null;
    // continua a mesma animação (ex.: forçou o móvel emperrado e já começa a revistar): sem voltar ao repouso no meio
    if (this.pendSolta && nomeA && M && M.anim && M.anim.nome === nomeA) { this.pendSolta = false; this.tipo = tipo; this.foco = foco; this.dur = dur; this.stats.inicios++;
      M.anim.vel = (nomeA === 'sv_revistar' ? 2.4 : 3.6) / Math.max(0.6, dur + 0.4); if (M.t > 1.4) M.t = 0.62; return; }
    this.pendSolta = false;
    this.tipo = tipo; this.t = 0; this.foco = foco; this.dur = dur; this.stats.inicios++;
    if (tipo === 'revistar') tocarJa(M, 'sv_revistar', { vel: 2.4 / Math.max(0.6, dur + 0.4) });
    else if (tipo === 'cozinhar') tocarJa(M, 'sv_panela', { vel: 3.6 / Math.max(0.6, dur + 0.4), item: 'panela_sv', escItem: [0.2, 0.055, 0.2] });
    else if (tipo === 'martelar') { const ex = { item: 'martelo', escItem: [0.05, 0.05, 0.24] }; // martelada seguida: entra na fila (fim = começo: sem pulo)
      if (M && M.anim && M.anim.nome === 'sv_martelo') { if (M.fila.length < 1) M.tocar('sv_martelo', ex); } else tocarJa(M, 'sv_martelo', ex); this.dur = 1.25; }
    else if (tipo === 'vomitar') { tocarJa(M, 'sv_vomito'); this.dur = 2.3; }
    else if (tipo === 'comer' || tipo === 'beber') this.dur = 1.75; // as mãos já animam (maos.usarItem); aqui só a cabeça
  }
  // fim normal ou cancelado: mãos voltam suaves; cabeça volta pela mola
  fim() { if (!this.tipo) return; if (this.tipo === 'revistar' || this.tipo === 'cozinhar') this.pendSolta = true; this.tipo = null; this.foco = null; } // solta no próximo quadro
  _solta() { this.pendSolta = false; if (soltar(this.M)) this.stats.soltas++; }
  ativo() { return !!this.tipo; }
  _alvo(cam) {
    const a = { p: 0, y: 0, r: 0, h: 0 }, t = this.t, T = this.tipo; if (!T) return a;
    if (this.foco) { const P = this.g.player, dx = this.foco.x - cam.position.x, dz = this.foco.z - cam.position.z, dy = this.foco.y - cam.position.y, d = Math.hypot(dx, dz);
      a.p = cl(Math.atan2(dy, Math.max(0.3, d)) - cam.rotation.x, LIM.pitch[0], LIM.pitch[1]);
      a.y = cl(wrap(Math.atan2(-dx, -dz) - cam.rotation.y), -LIM.yaw, LIM.yaw); void P; }
    const ent = Math.min(1, t / 0.35); // entra devagar
    if (T === 'revistar') { a.p += -0.08 + 0.03 * Math.sin(t * 6.5); a.r = 0.06 + 0.02 * Math.sin(t * 3.1); a.h = -0.1; a.y += 0.03 * Math.sin(t * 2.3); }
    else if (T === 'cozinhar') { a.p = cl(-0.72 - cam.rotation.x, -0.7, 0.05) + 0.015 * Math.sin(t * 2); a.r = -0.03; a.h = -0.06; } // olha a panela nas mãos (baixo), virado para o fogo
    else if (T === 'martelar') { const bat = Math.exp(-((t - 0.34) ** 2) / 0.003) + Math.exp(-((t - 0.74) ** 2) / 0.003); a.p = -0.22 - 0.05 * bat; a.h = -0.04; a.r = 0.02 * bat; }
    else if (T === 'beber') { const g = Math.sin(Math.PI * cl((t - 0.5) / 0.95, 0, 1)); a.p = 0.2 * g; }
    else if (T === 'comer') { const m = Math.max(0, Math.sin((t - 0.62) / 0.26 * Math.PI)); a.p = -0.05 * (t > 0.6 && t < 1.3 ? m : 0) - 0.04; }
    else if (T === 'vomitar') { a.r = 0.02; } // a curva grande da cabeça já é do vômito (cozinha.js)
    for (const k in a) a[k] *= ent;
    return a;
  }
  update(dt) {
    const G = this.g, cam = G.camera; if (!cam) return;
    if (this.pendSolta) this._solta();
    if (this.tipo) { this.t += dt; if (this.dur && this.t > this.dur + (this.tipo === 'revistar' || this.tipo === 'cozinhar' ? 30 : 0)) this.fim(); }
    const a = this._alvo(cam), w = 6.5, d = Math.min(dt, 0.05); // mola crítica (sem passar do ponto, sem estalo)
    for (const k of ['p', 'y', 'r', 'h']) { const x = this.c[k] - a[k]; const acc = -w * w * x - 2 * w * this.v[k]; this.v[k] += acc * d; this.c[k] += this.v[k] * d; }
    if (Math.abs(this.c.p) + Math.abs(this.c.y) + Math.abs(this.c.r) + Math.abs(this.c.h) < 1e-4) return;
    cam.rotation.x += this.c.p; cam.rotation.y += this.c.y; cam.rotation.z += this.c.r; cam.position.y += this.c.h;
    this.stats.maxP = Math.max(this.stats.maxP, Math.abs(this.c.p)); this.stats.maxY = Math.max(this.stats.maxY, Math.abs(this.c.y));
  }
}
