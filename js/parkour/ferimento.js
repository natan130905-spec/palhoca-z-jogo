// parkour-v1 — MÃO CORTADA (pular janela sem limpar os cacos). Só sangramento: NÃO liga em infecção (pausada pelo usuário).
// gravidade 0..1 (sev). Sem curativo: sangra (tira vida devagar; coagula sozinho em ~90 s) e não sara. Com curativo (bandagem):
// a mão fica enfaixada (faixa do maos.js), o sangue aparece menos e sara em ~4 min.
// "Segura mal": mira treme mais, recarga mais lenta, golpe mais fraco e uma chance PEQUENA de soltar a arma — só em ação pesada
// (golpe forte, tiro de arma pesada), maior quanto pior a mão. Nunca solta parado. A arma cai do lado, com som, e dá para pegar de volta.
const cl = (v, a, b) => Math.max(a, Math.min(b, v));
// peso da ação (chance base de soltar × peso)
export const PESO_ACAO = { taco: 0.5, marreta: 1, escopeta: 1, fuzil: 0.85, carabina: 0.6, revolver: 0.5, smg: 0.18, pistola: 0.25 };
export const SANGRA_HP = 0.25, COAGULA = 90, SARA_ENF = 240, SARA_SEM = 1800;
// chance de soltar a arma numa ação pesada (puro: testado no node)
export function chanceSoltar(sev, peso, enfaixada) { if (!(sev > 0.05) || !(peso > 0)) return 0; return cl((0.03 + 0.09 * sev) * peso * (enfaixada ? 0.5 : 1), 0, 0.12); }
export function efeitos(sev, enfaixada) { const s = cl(sev, 0, 1) * (enfaixada ? 0.55 : 1);
  return { tremor: s, recarga: 1 + 0.5 * s, golpe: 1 - 0.3 * s, dispersao: 1 + 0.8 * s }; }

export class Ferimento {
  constructor(pk) { this.pk = pk; this.g = pk.g; this.sev = 0; this.enf = false; this.sangraT = 0; this.stats = { cortes: 0, soltou: 0, segurou: 0, curativos: 0, hpPerdido: 0 }; this._tn = 0; }
  get ferido() { return this.sev > 0.02; }
  get efeitos() { return efeitos(this.sev, this.enf); }
  cortar(k = 0.55) {
    const G = this.g; this.sev = cl(this.sev + k, 0, 1); this.enf = false; this.sangraT = COAGULA; this.stats.cortes++;
    G.player?.hurt?.(6 + 8 * k); G.toast?.('Você cortou a mão no vidro! Use uma bandagem.', 2.6); G.hud?.feed?.('Mão cortada: segurando mal');
    if (G.audio?.ctx) { G.audio.glass?.(G.player.pos); G.audio.hurt?.(); }
    const M = G.player?.maos; if (M) M.faixaT = 0;
  }
  // bandagem usada (invui → sobrev.comeu → pk.usouItem)
  enfaixar() { if (!this.ferido) return false; this.enf = true; this.sangraT = 0; this.stats.curativos++; this.g.hud?.feed?.('Mão enfaixada: vai sarar aos poucos'); return true; }
  update(dt) {
    const G = this.g, P = G.player, M = P && P.maos;
    if (this.ferido && P && !P.dead) {
      if (!this.enf && this.sangraT > 0) { this.sangraT -= dt; const d = SANGRA_HP * this.sev * dt; P.hp -= d; this.stats.hpPerdido += d; if (P.hp <= 0 && !P.dead) { P.hp = 0; P.dead = true; G.gameOver?.(); } }
      this.sev = Math.max(0, this.sev - dt / (this.enf ? SARA_ENF : SARA_SEM));
      if (!this.ferido) { this.sev = 0; this.enf = false; G.hud?.feed?.('A mão sarou'); }
    }
    if (M) { // sangue (shader) e faixa
      const alvo = this.ferido ? Math.min(1, 0.35 + this.sev) * (this.enf ? 0.45 : 1) : 0;
      if (M.uSang) M.uSang.value += (alvo - M.uSang.value) * Math.min(1, dt * 3);
      if (this.enf && this.ferido && !(M.anim && M.anim.nome === 'curativo')) M.faixaT = Math.max(M.faixaT || 0, 1);
    }
  }
  // ruído suave para a mira tremer (derivada aplicada no alvo do olhar: não deriva)
  tremor(dt, P) {
    const s = this.ferido ? this.efeitos.tremor : 0; this._tn += dt;
    const t = this._tn, ny = (Math.sin(t * 9.1) * 0.6 + Math.sin(t * 2.3 + 1.7) + Math.sin(t * 14.7 + 0.4) * 0.3) * s * 0.0045, np = (Math.sin(t * 8.3 + 2) * 0.6 + Math.sin(t * 1.9) + Math.sin(t * 13.1) * 0.3) * s * 0.0032;
    if (P && Number.isFinite(P.tYaw)) { P.tYaw += ny - (this._ny || 0); P.tPitch += np - (this._np || 0); } this._ny = ny; this._np = np;
  }
  // ação pesada: talvez solte a arma. tipo 'golpe' (W = arma branca) ou 'tiro' (classe da arma de fogo)
  acaoPesada(chave) {
    if (!this.ferido) return false; const peso = PESO_ACAO[chave] || 0, p = chanceSoltar(this.sev, peso, this.enf);
    if (!(p > 0) || (this.pk.rnd ? this.pk.rnd() : Math.random()) >= p) return false;
    return this.soltarArma();
  }
  soltarArma() {
    const G = this.g, P = G.player, U = G.invUI; if (!P || !U) return false;
    const inv = U.inv, ITEMS = this.pk.ITEMS; let k = -1;
    if (P.w === 2 && P.fogo && P.fogo.uid) k = inv.slots.findIndex(s => s && s.uid === P.fogo.uid);
    else k = inv.slots.findIndex(s => s && ITEMS[s.id] && ITEMS[s.id].weapon === P.w);
    if (k < 0) return false;
    const armas = inv.slots.filter(s => s && ITEMS[s.id] && ITEMS[s.id].weapon !== undefined).length;
    if (armas <= 1) { this.stats.segurou++; G.toast?.('A arma escorregou da mão machucada… você segurou por pouco.', 1.8); return false; } // nunca fica sem arma
    const s = inv.slots[k], d = ITEMS[s.id], yaw = P.yaw, x = P.pos.x - Math.sin(yaw + 0.9) * 0.55, z = P.pos.z - Math.cos(yaw + 0.9) * 0.55, y = G.piso ? G.piso.y(x, z) : 0;
    U._tx(() => { const got = inv.removeAt(k, 1); if (got) U.world.spawn(got.id, got.qty, x, Math.max(y, P.pos.y), z, got.uid, got.a); }); U._ensureWeapon?.(); U.render?.();
    this.stats.soltou++; this.ultimaQueda = { id: s.id, x, z, t: G.time || 0 };
    G.toast?.(`A mão machucada falhou! Caiu: ${d.name} (USAR para pegar)`, 2.4);
    G.hud?.feed?.(`Deixou cair: ${d.name}`);
    const pt = { x, y: Math.max(y, P.pos.y) + 0.1, z }; if (s.id === 'taco') G.audio?.wood?.(pt); else G.audio?.metal?.(pt);
    G.noise?.(pt, 8);
    return true;
  }
  toJSON() { return this.ferido ? { s: +this.sev.toFixed(3), e: this.enf ? 1 : 0, t: +Math.max(0, this.sangraT).toFixed(1) } : null; }
  load(o) { this.sev = o && Number.isFinite(+o.s) ? cl(+o.s, 0, 1) : 0; this.enf = !!(o && o.e); this.sangraT = o && Number.isFinite(+o.t) ? +o.t : 0; }
}
