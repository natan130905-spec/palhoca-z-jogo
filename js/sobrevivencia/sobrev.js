// sobrevivencia-v1 — gerente da sobrevivência: revistar móveis (revista.js), cozinhar / comida estragada / vômito (cozinha.js)
// e, na Etapa B, construção da base (base.js). Ganchos pequenos no resto do jogo:
//   main.js: cria `game.sobrev` e chama update(dt) depois do jogador (antes de desenhar);
//   interact.js: alvo do USAR ({ kind: 'sv' }) — rotulo()/valido()/usar() vêm daqui;
//   invui.js: comeu(id) depois de comer; o save (pz_inv_v1) leva `sv: toJSON()` e o carregamento chama load().
import { Revista } from './revista.js';
import { Cozinha } from './cozinha.js';
import { Base } from './base.js';
import { AcaoFP } from './acao_fp.js';
import { Trancas } from './trancas.js';
import { Parkour } from '../parkour/parkour.js'; // parkour-v1: habilidades, parkour, janelas, mão cortada, escada de mão
import { ITEMS as ITEMS_SV } from '../items.js';

const CSS = `
#svBar{position:fixed;left:50%;top:58%;transform:translateX(-50%);min-width:190px;max-width:70vw;padding:7px 12px 9px;border-radius:10px;
 background:rgba(14,16,18,.78);border:1px solid rgba(255,255,255,.14);color:#f1ede4;font:600 13px/1.25 system-ui,sans-serif;text-align:center;z-index:30;pointer-events:none}
#svBar .t{display:block;margin-bottom:6px;letter-spacing:.2px}#svBar .t em{font-style:normal;color:#c9c2b2;font-weight:500}
#svBar .b{height:7px;border-radius:4px;background:rgba(255,255,255,.14);overflow:hidden}#svBar .b i{display:block;height:100%;width:0;background:#e8b923;border-radius:4px}
#svBar.coz .b i{background:#ff7a3d}#svBar .h{display:block;margin-top:5px;font-size:11px;font-weight:500;color:#a9a395}
#svVomito{position:fixed;inset:0;pointer-events:none;z-index:25;opacity:0;background:radial-gradient(ellipse at 50% 60%,rgba(120,140,40,0) 30%,rgba(96,112,28,.55) 100%)}
`;

export class Sobrevivencia {
  constructor(game, mobile) {
    this.g = game; this.mobile = mobile; this.acao = null; this.t = 0;
    if (typeof document !== 'undefined') {
      const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
      this.bar = document.createElement('div'); this.bar.id = 'svBar'; this.bar.hidden = true;
      this.bar.innerHTML = '<span class="t"></span><div class="b"><i></i></div><span class="h"></span>'; document.body.appendChild(this.bar);
      this.vel = document.createElement('div'); this.vel.id = 'svVomito'; document.body.appendChild(this.vel);
    }
    this.fp = new AcaoFP(this); // sobrevivencia-c: cabeça e mãos nas ações
    this.revista = new Revista(this);
    this.cozinha = new Cozinha(this);
    this.extras = []; // Etapa B (base.js) registra-se aqui: { alvo(), update(), toJSON(), load() }
    this.base = new Base(this); this.extras.push(this.base);
    this.trancas = new Trancas(this); this.extras.push(this.trancas); // sobrevivencia-d: portas/móveis trancados, gazua
    this.pk = new Parkour(this); this.extras.push(this.pk); // parkour-v1 (game.pk)
  }
  get ocupado() { return !!this.acao || !!(this.base && (this.base.ativo || this.base.menuAberto)); }
  get construindo() { return !!(this.base && this.base.ativo); }
  temEnergia() { return !!(this.base && this.base.temEnergia()); } // para os NPCs (outra etapa): a base tem energia?
  // sobrevivencia-d: API de fechadura para outros sistemas (ver trancas.js; p.ex. porta de carro): alvo { x, z, y?, nome }, o { dificuldade, onOk, onFalha, forcar }
  abrirTrancado(alvo, o) { return this.trancas.abrirTrancado(alvo, o); }
  antesDoJogador() { this.base && this.base.antesDoJogador(); }
  get enjoado() { return this.cozinha.enjooT > 0; }
  // ---------------------------------------------------------------- alvo do USAR (chamado por interact.find)
  // o, f: câmera e direção; tw: distância até o que o raio do Rapier acertou (parede/móvel); own: dono desse colisor
  alvo(o, f, tw, own) {
    if (this.ocupado) return null;
    for (const e of this.extras) { const a = e.alvo && e.alvo(o, f, tw, own); if (a) return a; }
    return this.cozinha.alvo(o, f, tw, own) || this.revista.alvo(o, f, tw, own);
  }
  comeu(id) { this.g.pk?.usouItem(id); const d = ITEMS_SV[id]; if (d && d.use && !d.use.hp && !this.acao) this.fp.inicia(id === 'agua' || id === 'lata_feijao' || d.cat === 'bebida' ? 'beber' : 'comer'); this.cozinha.comeu(id); }
  // ---------------------------------------------------------------- ação com barra de progresso (revista / cozinhar)
  // a = { titulo, sub, dur, x, z, raio, classe, som(dt), fim(), cancelou(motivo) }
  iniciar(a) {
    const P = this.g.player; if (this.acao || !P || P.dead) return false;
    this.acao = { ...a, t: 0, px: P.pos.x, pz: P.pos.z, hp: P.hp, somT: 0 };
    if (this.bar) { this.bar.className = a.classe || ''; this.bar.querySelector('.t').innerHTML = a.titulo + (a.sub ? ` <em>${a.sub}</em>` : '');
      this.bar.querySelector('.h').textContent = 'Fique parado · andar ou apanhar cancela'; this.bar.hidden = !!a.mini; } // sobrevivencia-c: com minijogo, a barra é a dele
    if (a.anim) this.fp.inicia(a.anim, a.foco || null, a.dur);
    return true;
  }
  cancelar(motivo) {
    const a = this.acao; if (!a) return; this.acao = null; if (this.bar) this.bar.hidden = true; if (a.anim) this.fp.fim(); if (a.mini) a.mini.fechar();
    this.g.toast(motivo, 1.6); a.cancelou && a.cancelou(motivo);
  }
  update(dt) {
    const G = this.g, P = G.player;
    if (!G.running || !P) return;
    const a = this.acao;
    if (a) {
      // interrompe: apanhou, andou, ficou longe, abriu tela, morreu
      if (P.dead) this.cancelar('Interrompido');
      else if (P.hp < a.hp - 0.5) this.cancelar('Interrompido: você foi atacado!');
      else if (Math.hypot(P.pos.x - a.px, P.pos.z - a.pz) > 0.45) this.cancelar('Interrompido: você se mexeu');
      else if (a.x !== undefined && Math.hypot(P.pos.x - a.x, P.pos.z - a.z) > (a.raio || 2.8)) this.cancelar('Interrompido: longe demais');
      else if (G.invUI.open || G.hud?.menuOpen || G.build?.active) this.cancelar('Interrompido');
      else {
        a.t += dt; a.somT -= dt; if (a.somT <= 0) { a.somT = a.passoSom || 0.38; a.som && a.som(); }
        if (a.mini) { a.mini.update(dt); if (a.mini.feito) { this.acao = null; if (this.bar) this.bar.hidden = true; if (a.anim) this.fp.fim(); a.fim(a.mini.resultado); } return this._resto(dt); }
        if (this.bar) this.bar.querySelector('.b i').style.width = Math.min(100, a.t / a.dur * 100).toFixed(1) + '%';
        if (a.t >= a.dur) { this.acao = null; if (this.bar) this.bar.hidden = true; if (a.anim) this.fp.fim(); a.fim(); }
      }
    }
    this._resto(dt);
  }
  _resto(dt) { this.cozinha.update(dt); this.fp.update(dt); this._vm(); for (const e of this.extras) e.update && e.update(dt); }
  // sobrevivencia-c: a câmera ganhou deslocamento (cabeça/vômito) depois do jogador → as mãos/arma acompanham a cabeça (senão ficam
  // apontando para onde o jogador olhava e sobem na tela). Mesma cópia que player.js faz (vmRoot = câmera).
  _vm() { const G = this.g, P = G.player, cam = G.camera, F = this.fp; if (!P || !P.vmRoot || !cam) return;
    if (!(this.cozinha.vT >= 0 || Math.abs(F.c.p) + Math.abs(F.c.y) + Math.abs(F.c.r) + Math.abs(F.c.h) > 1e-4)) return;
    P.vmRoot.position.copy(cam.position); P.vmRoot.quaternion.copy(cam.quaternion);
    const M = P.maos; if (M && M.raiz) { M.raiz.position.copy(cam.position); M.raiz.quaternion.copy(cam.quaternion); M.raiz.updateMatrix(); } }
  // ---------------------------------------------------------------- save (dentro do pz_inv_v1)
  toJSON() { const o = { v: 1, moveis: this.revista.toJSON(), enjoo: +this.cozinha.enjooT.toFixed(1) }; for (const e of this.extras) if (e.chave) o[e.chave] = e.toJSON(); return o; }
  load(s) {
    if (this.acao) { if (this.acao.mini) this.acao.mini.fechar(); this.acao = null; if (this.bar) this.bar.hidden = true; this.fp.fim(); }
    this.revista.load(s && s.moveis); this.cozinha.load(s);
    for (const e of this.extras) if (e.chave) e.load(s ? s[e.chave] : null);
  }
}
