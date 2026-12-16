// sobrevivencia-v1 — COZINHAR, COMIDA ESTRAGADA E VÔMITO.
// Fogão das casas (e, na Etapa B, fogueira/fogão construído): USAR cozinha uma pilha de comida crua/enlatada da mochila
// (barra de ~3 s, chiado e vapor). Cru/estragado tem `use.risco` (itens_sv.js); cozinhar troca pelo item cozido (risco menor).
// Comer com risco pode dar VÔMITO 2–4 s depois: câmera balança e baixa, tela esverdeada, som, −25 fome, −45 fôlego e
// "enjoado" por 40 s (fôlego máximo 55). Remédio tira o enjoo. Infecção: não existe (pausada pelo responsável).
import * as THREE from 'three';
import { ITEMS } from '../items.js';
import { Minijogo } from './minijogos.js';

export const VOMITO = { fome: 25, folego: 45, enjoo: 40, folegoMax: 55, atrasoMin: 2, atrasoMax: 4, dur: 2.2 };
export const TEMPO_COZINHAR = 3.2; // (sem minijogo; mantido para testes antigos)
export const TEMPO_MINI = 5; // sobrevivencia-c: minijogo do fogo (s de jogo)

export class Cozinha {
  constructor(sv) {
    this.sv = sv; this.g = sv.g; this.enjooT = 0; this.vomitoEm = -1; this.vT = -1; this.rand = Math.random;
    this.stats = { cozinhados: 0, vomitos: 0, comidasRisco: 0 }; this.poca = null; this.pocaT = 0; this.fontes = []; // fontes extras de fogo (Etapa B)
  }
  // ---------------------------------------------------------------- o que dá para cozinhar na mochila
  cozinhavel() { const inv = this.g.invUI.inv; for (let i = 0; i < inv.slots.length; i++) { const e = inv.slots[i]; if (e && ITEMS[e.id].cozinhar) return { i, e }; } return null; }
  // ---------------------------------------------------------------- mira: fogão da casa
  alvo(o, f, tw, own) {
    const R = this.sv.revista, mob = R.mob, P = this.g.player; if (!mob) return null;
    let best = null, bt = 2.4;
    for (const [bid, M] of mob.dados) {
      const bb = this.g.world.buildings[bid].bb; if (P.pos.x < bb[0] - 4 || P.pos.x > bb[1] + 4 || P.pos.z < bb[2] - 4 || P.pos.z > bb[3] + 4) continue;
      const q = mob.quebrado.get(bid);
      for (const t of M.itens) {
        if (t.tipo !== 'fogao' || (q && q.has(t.k))) continue; if (Math.abs(t.x - P.pos.x) > 3.5 || Math.abs(t.wz - P.pos.z) > 3.5) continue;
        const b = R.caixa(bid, t); if (!b) continue; const d = raio(o, f, b, bt); if (d < 0) continue;
        const mesmo = own && own.type === 'movel' && own.ref.b === bid && own.ref.k === t.k; if (!mesmo && d > tw + 0.08) continue;
        bt = d; best = { bid, t };
      }
    }
    if (!best) return null;
    const { bid, t } = best, b = R.caixa(bid, t);
    return this.alvoFogo('fogao' + bid + ':' + t.k, 'Fogão', { x: b.x, y: b.y + b.hy, z: b.z }, () => { const q = mob.quebrado.get(bid); return !(q && q.has(t.k)); });
  }
  // alvo genérico de fogo (fogão da casa, fogueira, fogão construído): ponto de cozinhar p
  alvoFogo(key, nome, p, vivo) {
    const self = this;
    return { key, rotulo() { const c = self.cozinhavel(); return c ? { k: 'f' + key + c.e.id + c.e.qty, verbo: 'Cozinhar', sub: `${ITEMS[c.e.id].name.toLowerCase()}${c.e.qty > 1 ? ' ×' + c.e.qty : ''}` }
      : { k: 'f' + key + '-', verbo: nome, sub: 'nada cru na mochila' }; },
      valido(o) { return (!vivo || vivo()) && Math.hypot(p.x - o.x, p.z - o.z) < 3.0; },
      usar() { return self.cozinhar(p, nome); } };
  }
  cozinhar(p, nome = 'Fogão') {
    const c = this.cozinhavel();
    if (!c) { this.g.toast(`${nome}: nada para cozinhar (carne, frango, macarrão, lata).`, 2); return false; }
    const d = ITEMS[c.e.id], A = this.g.audio, F = this.g.fx, uid = c.e.id;
    // sobrevivencia-c: minijogo do fogo (opcional; não tocar ou "Pular" = cozido normal)
    const mini = new Minijogo(this.sv, { tipo: 'calor', titulo: 'Cozinhando', sub: d.name.toLowerCase() + (c.e.qty > 1 ? ' ×' + c.e.qty : ''), botao: 'ATIÇAR O FOGO', dur: TEMPO_MINI,
      dica: 'Toque para esquentar · fique no verde (bem cozido)', som: (ev) => { if (!A || !A.ctx) return; if (ev === 'toque') A.noise(0.2, 700, 1.2, 0.12, 'bandpass', 0.01, 0.8); } });
    return this.sv.iniciar({ titulo: 'Cozinhando', sub: d.name.toLowerCase() + (c.e.qty > 1 ? ' ×' + c.e.qty : ''), dur: 1e9, mini, x: p.x, z: p.z, raio: 2.9, classe: 'coz', passoSom: 0.3, anim: 'cozinhar', foco: p,
      som: () => { if (A && A.ctx) A.noise(0.32, 3800 + this.rand() * 1500, 0.7, 0.07 + 0.08 * (mini.h || 0), 'highpass', 0.04, 1); F && F.burst({ x: p.x + (this.rand() - 0.5) * 0.2, y: p.y + 0.05, z: p.z + (this.rand() - 0.5) * 0.2 }, 2 + Math.round(3 * (mini.h || 0)), 0xe8eaec, 0.5, 2.2, -0.15); },
      fim: (res) => this._pronto(uid, p, res) });
  }
  _pronto(id, p, res = 'normal') {
    const U = this.g.invUI, inv = U.inv, d = ITEMS[id], q = inv.count(id); let out = d.cozinhar; if (!q || !out) return;
    this.stats.mini = this.stats.mini || {}; this.stats.mini[res] = (this.stats.mini[res] || 0) + 1; this.ultimo = res;
    if (res === 'cru') { this.g.hud.feed(`${d.name}: ficou cru — comer assim pode dar enjoo`); this.g.toast('Ficou cru! Tente de novo (fique no verde).', 2); return; }
    if (res === 'queimado') out = 'comida_queimada'; else if (res === 'bem' && ITEMS[out + '_bem']) out = out + '_bem';
    const n = Math.min(q, 10);
    U._tx(() => { const got = inv.take(id, n); const add = inv.add(out, got); if (add < got) U.world.spawn(out, got - add, p.x, 0, p.z); });
    this.stats.cozinhados += n; this.g.pk?.xp('int', 10); // parkour-v1: XP de Inteligência
    this.g.hud.feed(`+ ${ITEMS[out].name}${n > 1 ? ' ×' + n : ''}${res === 'queimado' ? ' (queimou!)' : res === 'bem' ? '' : ' (cozido)'}`); this.g.audio.pickup?.();
  }
  // ---------------------------------------------------------------- comer
  comeu(id) {
    const d = ITEMS[id]; if (!d || !d.use) return;
    if (d.use.enjoo) { if (this.enjooT > 0 || this.vomitoEm >= 0) this.g.toast('O enjoo passou.', 1.6); this.enjooT = 0; this.vomitoEm = -1; return; }
    const r = d.use.risco || 0; if (r <= 0) return;
    this.stats.comidasRisco++;
    if (d.estragada) this.g.hud.feed(`${d.name}: tinha gosto estranho…`);
    if (this.rand() < r && this.vomitoEm < 0 && this.vT < 0) this.vomitoEm = VOMITO.atrasoMin + this.rand() * (VOMITO.atrasoMax - VOMITO.atrasoMin);
  }
  vomitar() {
    const G = this.g, P = G.player; if (!P || P.dead) return;
    this.vomitoEm = -1; this.vT = 0; this.stats.vomitos++;
    P.food = Math.max(0, P.food - VOMITO.fome); P.stam = Math.max(0, P.stam - VOMITO.folego); this.enjooT = VOMITO.enjoo;
    this.sv.acao && this.sv.cancelar('Interrompido: enjoo'); this.sv.fp?.inicia('vomitar');
    G.shake(0.22); G.hud.feed(`Você vomitou! −${VOMITO.fome} fome, enjoado por ${VOMITO.enjoo} s (remédio ajuda)`);
    const A = G.audio; if (A && A.ctx) { A.noise(0.9, 380, 0.9, 0.45, 'lowpass', 0.03, 0.55); A.tone(0.7, 150, 70, 0.22, 'sawtooth'); setTimeout(() => A.noise(0.6, 900, 1.5, 0.25, 'bandpass', 0.02, 0.7), 450); }
    // poça no chão, à frente (some em 90 s); 1 malha só, reaproveitada
    const yaw = P.yaw, x = P.pos.x - Math.sin(yaw) * 0.55, z = P.pos.z - Math.cos(yaw) * 0.55, y = (G.piso ? G.piso.y(x, z) : 0) + 0.012;
    if (!this.poca) { this.poca = new THREE.Mesh(new THREE.CircleGeometry(0.32, 14).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x8a8a3a, transparent: true, opacity: 0.85, depthWrite: false }));
      this.poca.renderOrder = 1; this.poca.name = 'vomito'; G.scene.add(this.poca); }
    this.poca.position.set(x, y, z); this.poca.scale.set(1, 1, 0.75 + this.rand() * 0.4); this.poca.visible = true; this.pocaT = 90;
    G.fx?.burst({ x, y: P.pos.y + 1.2, z }, 14, 0x9a9a40, 1.6, 0.05, 1.4);
  }
  update(dt) {
    const G = this.g, P = G.player;
    if (this.vomitoEm >= 0) { this.vomitoEm -= dt; if (this.vomitoEm <= 0) this.vomitar(); }
    if (this.enjooT > 0) { this.enjooT = Math.max(0, this.enjooT - dt); if (P.stam > VOMITO.folegoMax) P.stam = VOMITO.folegoMax; }
    if (this.vT >= 0) {
      this.vT += dt; const k = this.vT / VOMITO.dur;
      if (k >= 1) { this.vT = -1; if (this.sv.vel) this.sv.vel.style.opacity = '0'; }
      else { const cam = G.camera, env = Math.sin(Math.PI * Math.min(1, k * 1.3)); // curva a cabeça para baixo e volta, com 3 espasmos
        cam.rotation.x -= env * (0.55 + 0.12 * Math.sin(this.vT * 19));
        cam.position.y -= env * 0.12; cam.rotation.z += env * 0.05 * Math.sin(this.vT * 7);
        if (this.sv.vel) this.sv.vel.style.opacity = (env * 0.9).toFixed(2); }
    } else if (this.enjooT > 0 && this.sv.vel) this.sv.vel.style.opacity = (0.12 + 0.08 * Math.sin(G.time * 1.3)).toFixed(2); // enjoado: bordas verdes leves
    else if (this.sv.vel && this.sv.vel.style.opacity !== '0') this.sv.vel.style.opacity = '0';
    if (this.pocaT > 0) { this.pocaT -= dt; if (this.pocaT <= 0 && this.poca) this.poca.visible = false; else if (this.poca && this.pocaT < 10) this.poca.material.opacity = 0.85 * this.pocaT / 10; }
  }
  load(s) { this.enjooT = s && Number.isFinite(+s.enjoo) ? Math.max(0, Math.min(VOMITO.enjoo, +s.enjoo)) : 0; this.vomitoEm = -1; this.vT = -1; if (this.poca) this.poca.visible = false; }
}
// raio × caixa (mesma conta de mobilia_jogo.raioCaixa; cópia local para não criar dependência circular)
function raio(o, f, b, maxT) {
  const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z;
  const lo = [dx * b.co - dz * b.si, dy, dx * b.si + dz * b.co], ld = [f.x * b.co - f.z * b.si, f.y, f.x * b.si + f.z * b.co], h = [b.hx, b.hy, b.hz];
  let t0 = 0, t1 = maxT;
  for (let i = 0; i < 3; i++) { if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > h[i]) return -1; continue; }
    let a = (-h[i] - lo[i]) / ld[i], c = (h[i] - lo[i]) / ld[i]; if (a > c) { const s = a; a = c; c = s; } if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1; }
  return t0;
}
