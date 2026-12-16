// Armas fase 2 (armas-v2): a arma de fogo equipada no jogo — modelo na mão (.glb.txt da fase 1, só a equipada carregada), pegada das
// mãos V3.1 por classe, mira (ADS) com a mira do acessório, recuo, dispersão, tiro com perfuração e queda de dano (dados da fase 1,
// materiais da destruição existente), recarga por pente ou bala a bala sem perder munição, barulho pelo evento `noise` que já existe.
// Nada aqui muda a IA dos zumbis, a destruição (só chama as funções de dano que o golpe já usa) nem a física.
import * as THREE from 'three';
import { FATOR_TIRO } from './zumbi_sentidos.js'; // zumbis-v1
import { ModelosArmas, JANELA } from './armas_modelos.js';
import { ARMAS, CALIBRES, MATERIAIS_BALA, chanceEngasgo } from './armas_dados.js';
import { ACESSORIOS, statusFinal, dispersaoAtual, danoNaDistancia, materialDaBala, recarregar, tempoRecarga } from './acessorios.js';
import { armaDoItem, normArma, itemMunicao, nomeTipo, proximoTipo, TIPOS_DO_CALIBRE } from './armas_estado.js';
import { materialDaPeca, materialPorta, materialMobilia, temVidro } from './destrocos.js';
import { ITEMS } from './items.js';
import { PEGADA } from './armas_pegada.js';
import { AnimFogo, MECANISMO, CURSO_SLIDE } from './armas_anim.js';
import { Capsulas } from './capsulas.js';
import { perfilBala, passo, PASSO } from './balistica.js';
import { Tracantes } from './tracante.js';

const D2R = Math.PI / 180;
// maos-v25: coronhada (arma vazia) — mesmo formato de golpe do taco (player.js WEAPONS), mais fraco e mais curto
export const CORONHA = { curta: { name: 'Coronhada', melee: true, range: 1.7, dmg: 16, chunk: 5, force: 2.2, cd: 0.72, stam: 0, hitAt: 0.2, rad: 0.3 },
  longa: { name: 'Coronhada', melee: true, range: 2.0, dmg: 24, chunk: 8, force: 3.2, cd: 0.72, stam: 0, hitAt: 0.2, rad: 0.4 } };
const _o = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
// altura da linha de visada acima do encaixe 'mira' (m): miras de acessório e alça/massa de mira da própria arma
const VISADA = { mira_ponto: JANELA.mira_ponto.y, mira_holo: JANELA.mira_holo.y, luneta_4x: 0.042 }; // maos-v27: ponto/holo = centro da janela
// distância do olho até a mira quando mirando (m): pistola com o braço esticado, armas longas com a coronha no rosto
const OLHO = { pistola: 0.33, revolver: 0.33, smg: 0.2, escopeta: 0.2, fuzil: 0.2 }; // luneta: +0,12 (a ocular não chega perto do olho)
const LONGA = (c) => !(c === 'pistola' || c === 'revolver');
// armas-v2.1: pose no quadril POR DADOS (espaço da câmera): a âncora da arma (soleira da coronha no ombro; nas armas sem coronha, o punho)
// fica no ponto P e o cano aponta para o ponto 'alvo' (convergência um pouco abaixo da mira): a arma fica do lado direito, um pouco abaixo do
// centro, quase paralela à visão e levemente virada para dentro (mostra a traseira e o lado esquerdo). rol = inclinação (rad, + = topo para a esquerda).
// x de P é multiplicado por kx (tela estreita traz a arma para o centro). armas-v2.1 (pose.js): curtas 5 cm mais à direita e 1 cm
// mais altas para o pente não passar por baixo da barra de atalhos (Redmi: barra de 33% a 67% da largura). Longas e dupla: ver pose.js (exceção). ombros = onde os braços nascem (D/E, espaço da câmera, x × kx).
const QUADRIL = {
  curta: { ancora: 'punho', P: [0.17, -0.135, -0.38], alvo: [-0.25, -0.1, -3], rol: 0.15, ombros: { D: [0.15, -0.235, -0.17], E: [-0.1, -0.25, -0.19] } },
  dupla: { ancora: 'punho', P: [0.12, -0.16, -0.32], alvo: [-0.2, -0.15, -4], rol: 0.12, ombros: { D: [0.16, -0.24, -0.15], E: [-0.08, -0.25, -0.2] } },
  longa: { ancora: 'coronha', P: [0.11, -0.15, 0.13], alvo: [-0.1, -0.35, -6], rol: 0.1, ombros: { D: [0.17, -0.22, -0.08], E: [-0.07, -0.26, -0.2] } },
};
const grupoQ = (id, cls) => id === 'escopeta_dupla' ? 'dupla' : LONGA(cls) ? 'longa' : 'curta';
const _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _he = new THREE.Euler(), _hm = new THREE.Matrix4(), _hv = new THREE.Vector3(), _hv2 = new THREE.Vector3(), _hv3 = new THREE.Vector3(), _hv4 = new THREE.Vector3();
const BALAS_MAX = 64, _bo = new THREE.Vector3(), _bd = new THREE.Vector3(), _extra = [], _ta = new THREE.Vector3(), _tb = new THREE.Vector3(), _vis = new THREE.Vector3();
const SEM_CUSTO = new Set(['debris']); // lasca solta: a bala passa sem perder força (igual ao golpe)

export class ArmaFogo {
  constructor(game, player, level) {
    this.g = game; this.P = player; this.level = level; this.nivel = level === 0 ? 'leve' : 'alto';
    this.modelos = new ModelosArmas(this.nivel, 'models/armas/', { txt: true });
    this.caps = game.scene ? new Capsulas(game.scene, game.audio, this.nivel) : null; this.ejeta = []; this.engasgos = 0; this.destrava = null; // maos-v24: cápsulas, engasgo
    // grupo da arma de fogo (era o bloco preto da pistola antiga): fica no lugar do vm[2] do jogador
    const vm2 = player.vm[2]; for (const c of [...vm2.children]) { vm2.remove(c); c.geometry?.dispose(); }
    this.raiz = vm2;
    // maos-v24 (v27): clarão com as imagens de game/tex/clarao (pistola / fuzil / escopeta, variação a/b sorteada por tiro): 1 plano de
    // frente (centrado no cano) e 2 de lado (em cruz, a boca do cano na borda e a chama para a frente). Antes da textura carregar: cor sólida.
    const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const flash = new THREE.Group(); flash.name = 'clarao';
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.09), fm), lado = new THREE.Group(); lado.rotation.y = Math.PI / 2; // +x do plano → −z (frente)
    const gl = new THREE.PlaneGeometry(0.16, 0.08).translate(0.08, 0, 0), l1 = new THREE.Mesh(gl, fm), l2 = new THREE.Mesh(gl, fm); l2.rotation.x = Math.PI / 2;
    lado.add(l1, l2); flash.add(fr, lado); this._clarao = { fr, l1, l2, lado, mats: {} };
    { const tl = new THREE.TextureLoader(), M = this._clarao.mats;
      for (const t of ['pistola', 'fuzil', 'escopeta']) for (const v of ['frente', 'lado']) for (const ab of ['a', 'b']) {
        const m = fm.clone(); m.color.set(0xffffff); m.visible = false; M[t + '_' + v + '_' + ab] = m;
        tl.load('tex/clarao/clarao_' + t + '_' + v + '_' + ab + '.png', (tx) => { tx.colorSpace = THREE.SRGBColorSpace; m.map = tx; m.visible = true; m.needsUpdate = true; }, undefined, () => {}); } }
    flash.visible = false; this.flash = flash; vm2.userData.flash = flash;
    this.uid = null; this.mont = null; this.pedido = null; this.erro = null;
    this.mira = 0; this.cd = 0; this.seguidos = 0; this.rec = null; this.kickT = 9; this.recPend = 0; this.recRef = 0; this.recT = 9; this.camK = 0; this.kickK = null; this.flashT = 0; this.zoomAtual = 1; this.fovBase = 0;
    this.dest = new Map(); this.destT = 0; this._prev = false; this._skey = ''; this._s = null;
    this.contagem = { tiros: 0, projeteis: 0, acertosZumbi: 0, acertosPeca: 0, atravessou: 0, recargas: 0, balasRecarregadas: 0, devolvidas: 0, vazia: 0 };
    this.ultimoTiro = null; this.pegada = null; this.balas = []; this.vivas = 0; this.nBala = 0;
    this.tr = game.scene ? new Tracantes(game.scene, BALAS_MAX) : null; this._trSujo = false; this.nImpacto = 0; // maos-v26: traçante e efeito de impacto
    if (game.renderer) { let n = 0; const tenta = () => { this.aquecer(); if (!this._aquecido && ++n < 40) setTimeout(tenta, 500); }; setTimeout(tenta, 1500); } // maos-v29: sombreadores do tiro
    this.anim = new AnimFogo(); this.pos = null; // armas-v2.1: animação da arma (recarga, bombada, ferrolho) e a ação depois da recarga/tiro
  }

  // ---------------------------------------------------------------- item equipado
  get inv() { return this.g.invUI && this.g.invUI.inv; }
  entrada() { const I = this.inv; if (!I || !this.uid) return null; for (const e of I.slots) if (e && e.uid === this.uid) { if (!e.a) e.a = normArma(e.id).a; return e; } return null; }
  _entradaUid(u) { const I = this.inv; if (!I || !u) return null; for (const e of I.slots) if (e && e.uid === u) return e; return null; }
  armaId() { const e = this.entrada(); return e ? armaDoItem(e.id) : null; }
  equipar(uid) { if (uid !== this.uid) { this.uid = uid; this.rec = null; this.coro = null; this.destrava = null; this.tiroT = 9; const e2 = this.entrada(); this.travado = !!(e2 && e2.a.n <= 0 && CURSO_SLIDE(armaDoItem(e2.id))); this.mira = 0; this.seguidos = 0; this._prev = true; } }
  // status com o tipo CARREGADO (o que sai no tiro); cache pela configuração
  status(e = this.entrada()) {
    if (!e) return null; const a = e.a, k = e.id + '|' + JSON.stringify(a.cfg) + '|' + a.t;
    if (k !== this._skey) { this._skey = k; this._s = statusFinal(armaDoItem(e.id), { ...a.cfg, municao: a.t }); }
    return this._s;
  }
  reserva(e = this.entrada(), tipo) { if (!e) return 0; return this.inv.count(itemMunicao(e.id, tipo || e.a.m || e.a.t)); }
  info() { // para o HUD
    const e = this.entrada(); if (!e) return null; const s = this.status(e);
    return { name: ITEMS[e.id].name, melee: false, fogo: true, n: e.a.n, cap: s.capacidade, reserva: this.reserva(e), tipo: e.a.m, tipoCarregado: e.a.t,
      nomeTipo: nomeTipo(e.id, e.a.m), recarregando: !!this.rec, mira: +this.mira.toFixed(2) };
  }

  // ---------------------------------------------------------------- por quadro (Player.late), só com a arma de fogo na mão
  late(dt, inp, cam) {
    const P = this.P, e = this.entrada();
    this.cd -= dt; this.kickT = (this.kickT ?? 9) + dt; if (this.jolt) this.jolt.t += dt; this.tiroT = (this.tiroT ?? 9) + dt;
    if (this.pos && (this.pos.t += dt) >= this.pos.dur) this.pos = null;
    if (this.travado && e && e.a.n > 0) this.travado = false; // maos-v24 (v26): com bala na arma o ferrolho não fica preso
    if (this.flashT > 0) { this.flashT -= dt; if (this.flashT <= 0) this.flash.visible = false; }
    const pressed = inp.attack && !this._prev; this._prev = inp.attack;
    if (!e || P.dead) { this._mirar(dt, false, null); return; }
    const s = this.status(e), M = P.maos, trocando = M && M.anim && M.anim.nome === 'trocar';
    if (inp.tipoMun) { inp.tipoMun = false; this.trocarTipo(); }
    if (inp.reload) { inp.reload = false; this.recarregar(); }
    // recarga em andamento (atirar interrompe a bala a bala se houver bala na arma)
    if (this.rec) {
      if (pressed && this.rec.tipo === 'cartucho' && e.a.n > 0) { this.rec = null; this._fechar(e); }
      else this._recarga(dt, e);
    }
    this._mirar(dt, !!inp.aim && !this.rec && !trocando && !P.running, s);
    // maos-v24: o cone da rajada fecha com o tempo (rajadaFecha = taxa exponencial /s, depois de 0,12 s sem atirar) e a mira volta parte da subida
    // (recuoVolta) sozinha; o que o jogador já puxou para baixo conta como compensado (não volta duas vezes)
    this.recT += dt;
    if (this.recT > 0.12) this.seguidos *= Math.exp(-dt * (s.rajadaFecha ?? 3)); // cai pela metade a cada ln2/rajadaFecha s
    this._voltaRecuo(dt);
    const quer = s.modo === 'auto' ? inp.attack : pressed;
    if (quer && this.cd <= 0 && !this.rec && !trocando) {
      if (e.a.n <= 0) { // maos-v25: arma vazia → clique seco + CORONHADA (golpe com a arma); recarregar fica só no botão de recarga
        this.contagem.vazia++; this.g.audio.empty(); this._coronhada(s);
        if (!this._avisoVazia) { this._avisoVazia = true; this.g.toast(this.reserva(e) > 0 || e.a.m !== e.a.t ? 'Sem balas: R recarrega · atirar = coronhada' : 'Sem munição ' + (CALIBRES[s.calibre]?.nome || '') + ' · atirar = coronhada', 1.8); }
      } else if (e.a.eng) { this.cd = 0.35; if (!this.g.audio.acao?.('engasgo', 0.9)) this.g.audio.empty(); this.g.toast('Arma engasgada: recarregue (R) para destravar', 1.6); }
      else if (!this.destrava && Math.random() < chanceEngasgo(s, e.a.g)) { // maos-v24: engasgou (só com desgaste alto); a bala fica na arma
        e.a.eng = 1; this.engasgos++; this.cd = 0.35; if (!this.g.audio.acao?.('engasgo', 0.9)) this.g.audio.empty(); this.g.toast('Arma engasgou! Recarregue (R) para destravar', 2);
      } else if (!this.destrava) this._disparar(e, s, cam);
    }
    // maos-v24: destravar (~1 s: puxa o ferrolho/bate no pente); trocar de arma cancela (o engasgo continua no item)
    if (e.a.n > 0) this._avisoVazia = false;
    if (this.coro) this._coronhadaPasso(dt);
    if (this.destrava && (this.destrava.t += dt) >= this.destrava.dur) { const ed = this.entrada(); if (ed && ed.uid === this.destrava.uid) { delete ed.a.eng; this.g.toast('Arma destravada', 1); } this.destrava = null; }
    if (this.caps) { for (let i = this.ejeta.length - 1; i >= 0; i--) if ((this.ejeta[i].t -= dt) <= 0) { const j = this.ejeta.splice(i, 1)[0]; this._ejeta(j.cal, j.n, j.cai); } this.caps.update(dt); }
  }

  _mirar(dt, quer, s) {
    const tm = s ? Math.max(0.08, s.tempoMira) : 0.2;
    this.mira = Math.max(0, Math.min(1, this.mira + (quer ? dt / tm : -dt / tm))); // maos-v24: soltar na mesma velocidade de mirar (antes 30% mais rápido: a mão saltava)
  }
  // zoom da câmera do mundo (chamado pelo Player depois da câmera): fov base vem da Visão (aplicarFov) e é guardado sem zoom
  zoom(cam, s) {
    const k = ss(this.mira), z = s ? 1 + (s.zoom - 1) * k : 1;
    if (this.zoomAtual === 1 && z === 1) { this.fovBase = cam.fov; return 1; }
    if (this.zoomAtual === 1) this.fovBase = cam.fov;
    else if (Math.abs(cam.fov - this.fovBase / this.zoomAtual) > 0.01) this.fovBase = cam.fov; // a tela mudou (aplicarFov) no meio da mira
    if (Math.abs(z - this.zoomAtual) > 1e-4) { cam.fov = this.fovBase / z; cam.updateProjectionMatrix(); this.zoomAtual = z; }
    if (z === 1) { cam.fov = this.fovBase; cam.updateProjectionMatrix(); this.zoomAtual = 1; }
    return z;
  }
  soltarZoom(cam) { if (this.zoomAtual !== 1) { cam.fov = this.fovBase; cam.updateProjectionMatrix(); this.zoomAtual = 1; } this.mira = 0; }

  // ---------------------------------------------------------------- tiro
  _disparar(e, s, cam) {
    const P = this.P, G = this.g;
    e.a.n--; this.cd = s.intervalo; this.contagem.tiros++; P.golpes = (P.golpes || 0) + 1;
    e.a.g = Math.min(1, (e.a.g || 0) + (s.desgaste || 0)); // maos-v24: desgaste por tiro
    { const mc = MECANISMO[armaDoItem(e.id)]; // maos-v24: cápsula — semi/auto no tiro; bomba/ferrolho na ação; revólver/dupla na recarga
      if (!mc) this.ejeta.push({ t: 0.012, cal: s.calibre, n: 1 }); else if ((mc === 'bomba' || mc === 'ferrolho') && e.a.n > 0) this.ejeta.push({ t: 0.32, cal: s.calibre, n: 1 });
      this.tiroT = 0; if (!mc && e.a.n <= 0 && CURSO_SLIDE(armaDoItem(e.id))) { this.travado = true; setTimeout(() => G.audio.acao?.('trava', 0.7), 60); } // maos-v24 (v26): peças do tiro (armas_anim._mecanica); pistola vazia: ferrolho preso aberto
      this.disparosArma = (this.disparosArma || 0) + 1; }
    if (s.modo === 'dupla' && e.a.n % 2 === 1) this.cd = 0.12; // cano duplo: o 2º tiro sai logo
    const movendo = P.moving, correndo = P.running, mirando = this.mira > 0.7;
    const disp = this.semDispersao ? 0 : dispersaoAtual(s, { mirando, movendo, correndo, tirosSeguidos: Math.floor(this.seguidos) }) * (G.pk?.dispersao ?? 1); // semDispersao: só testes — parkour-v1: Armas/mão cortada
    this.seguidos += 1;
    _o.copy(cam.position); _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    if (!this.semDispersao) this._assistir(_f, s, mirando);
    // maos-v26 (alcance): zumbi na mira (o centro da tela passa por ele) → a dispersão não tira o tiro de cima dele: o desvio no alvo fica
    // até 0,3 m (quadril) / 0,2 m (mirando). Antes o cone inteiro (2,5° no quadril) errava 60–85 % a 30–45 m mesmo com a mira no zumbi.
    let dispT = disp; if (s.projeteis === 1 && disp > 0) { const dz = this._alvoNaMira(_o, _f, s); if (dz > 0) dispT = Math.min(disp, 2 * Math.atan((mirando ? 0.2 : 0.3) / dz) / D2R); }
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const rel = { zumbis: 0, pecas: 0, materiais: [] };
    { const km = ss(this.mira), lg = LONGA(s.classe); // maos-v26: de onde o traçante sai na tela (a bala de verdade sai da câmera)
      _vis.set(0, 0, 0).addScaledVector(_r, (lg ? 0.11 : 0.13) * (1 - km)).addScaledVector(_u, -(0.1 - 0.06 * km)).addScaledVector(_f, 0.45); }
    for (let k = 0; k < s.projeteis; k++) {
      // direção dentro do cone (disco uniforme, cone inteiro = disp graus)
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * Math.tan(dispT * 0.5 * D2R);
      _d.copy(_f).addScaledVector(_r, Math.cos(a) * rr).addScaledVector(_u, Math.sin(a) * rr).normalize();
      this._lancar(_o, _d, s, rel, _vis);
    }
    this.contagem.projeteis += s.projeteis;
    if (s.modo === 'auto' && this.destT <= 0) this.destT = 0.15; // maos-v26: tiro único aplica quando as balas terminam (avancarBalas); automático soma o dano e aplica a cada 0,15 s
    // barulho atrai zumbis (mesmo evento de antes; raio = barulho da arma montada, silenciador reduz)
    G.noise(cam.position, s.barulho * FATOR_TIRO, { tipo: 'tiro', jogador: true }); // zumbis-v1: raio finito com queda (antes s.barulho inteiro, sem queda)
    G.audio.shot(Math.max(0.22, Math.min(1.4, s.barulho / 100)), { cal: s.calibre, amb: this._ambiente(cam.position), arma: armaDoItem(e.id) }); // maos-v24: som por calibre e ambiente
    // recuo: a mira sobe (e vai um pouco para o lado); mirando com coronha segura melhor
    // maos-v24: sobe X graus por tiro (recuo, × recuoMira mirando), um pouco mais a cada tiro seguido da rajada; parte volta sozinha
    const kr = (0.85 + 0.3 * Math.random()) * (1 - (1 - (s.recuoMira ?? 0.65)) * ss(this.mira)) * (1 + 0.06 * Math.min(8, this.seguidos - 1)) * (G.pk?.recuo ?? 1); // parkour-v1: habilidade Armas
    const sobe = Math.min(1.5 - P.tPitch, s.recuo * D2R * kr);
    P.tPitch += sobe; P.tYaw += (Math.random() - 0.5) * 2 * s.recuoLateral * D2R * kr;
    this.recPend += Math.max(0, sobe) * (s.recuoVolta ?? 0.6); this.recRef = P.tPitch; this.recT = 0;
    this.ultimoRecuo = sobe;
    const mec = MECANISMO[armaDoItem(e.id)]; if ((mec === 'bomba' || mec === 'ferrolho') && e.a.n > 0) this.pos = { tipo: 'ciclar', t: -0.08, dur: Math.min(0.75, s.intervalo * 0.85) }; if ((mec === 'bomba' || mec === 'ferrolho') && e.a.n > 0) setTimeout(() => G.audio.acao?.(mec), 220); // bombada / ferrolho depois do tiro
    this.kickT = 0; this.kickRol = (Math.random() - 0.5) * 0.04; G.shake(Math.min(0.06, 0.004 * s.recuo));
    // coice na tela (mãos/arma) proporcional ao recuo desta montagem (compensador/coronha reduzem) e câmera subindo um pouco (só visual)
    const base = ARMAS[s.arma]?.recuo || s.recuo, kc = s.recuo / base, co = s.coice || [0.04, 0.02, 0.15, 11];
    this.kickK = { tras: co[0] * kc, sobe: co[1] * kc, gira: co[2] * kc, volta: co[3] }; this.camK = Math.min(2.5, 0.22 * s.recuo) * D2R * (1 - 0.4 * ss(this.mira));
    if (s.clarao > 0.05) { this._sorteiaClarao(s.classe, s.modo); if (s.modo === 'dupla') this.flash.position.x = (this.flashX || 0) + (e.a.n % 2 ? 0.0065 : -0.0065); /* v26b: clarão no cano que atirou */ this.flash.visible = true; this.flashT = 0.05; this.flash.scale.setScalar(0.6 + 0.6 * s.clarao); this.flash.rotation.z = Math.random() * 3; }
    this.ultimoTiro = Object.assign(rel, { disp, projeteis: s.projeteis, barulho: s.barulho, t: G.time }); // vivo: as balas no ar ainda somam acertos
    G.invUI?.salvarDepois?.(); G.hudWeapon();
    G.pk?.atirou(s.classe); // parkour-v1: XP de Armas; mão cortada pode soltar a arma pesada (ferimento.js)
  }
  // ajuda de mira leve (como a pistola antiga tinha): zumbi num cone pequeno em volta do centro puxa a direção do tiro, antes da dispersão
  _assistir(f, s, mirando) {
    const Z = this.g.zombies; let best = null, ba = (this.g.mobile ? 0.05 : 0.025) * (mirando ? 0.5 : 1);
    for (const z of Z.list) { if (z.dead) continue;
      _v.set(z.x - _o.x, z.y + 1.3 - _o.y, z.z - _o.z); const d = _v.length(); if (d > alcanceVoo(s)) continue;
      const ang = _v.normalize().angleTo(f); if (ang < ba) { ba = ang; best = z; } }
    if (best) { const R = this.P.R; _v.set(best.x - _o.x, best.y + 1.3 - _o.y, best.z - _o.z); const d = _v.length(); _v.normalize();
      const h = this.g.rw.castRay(new R.Ray(_o, _v), d, true, undefined, undefined, this.P.col, undefined);
      const own = h && this.g.world.owner.get(h.collider.handle);
      if (!h || (own && own.type === 'zombie') || (h.timeOfImpact ?? h.toi) > d - 0.5) f.copy(_v); }
  }
  // maos-v26: distância do zumbi vivo mais perto que a linha do centro da tela atravessa (cilindro do zumbi), ou -1
  _alvoNaMira(o, f, s) { let best = -1; const max = alcanceVoo(s);
    for (const z of this.g.zombies.list) { if (z.dead) continue; const t = cilindro(o, f, z, max); if (t >= 0 && (best < 0 || t < best)) best = t; }
    return best; }
  // maos-v26 (balística): o tiro não é mais instantâneo. Cada bala tem posição e velocidade (balistica.js: v0, ar, gravidade, vento) e anda
  // em passos fixos de 1/120 s; a cada passo o SEGMENTO p0→p1 passa pelo mesmo teste de antes (Rapier + zumbis sem corpo físico + peças sem
  // colisor) e aplica penetrar() da fase 1 com os materiais do caminho. Pool fixo de BALAS_MAX (cheio → a mais antiga termina).
  _lancar(o, dir, s, rel, vis) {
    const L = this.balas || (this.balas = []);
    let b = null;
    for (const x of L) if (!x.vivo) { b = x; break; }
    if (!b) { if (L.length < BALAS_MAX) { b = { p: new THREE.Vector3(), v: new THREE.Vector3(), o: new THREE.Vector3(), ant: new THREE.Vector3(), vis: new THREE.Vector3(), excl: new Set(), zs: new Set() }; L.push(b); }
      else { b = L.reduce((m, x) => x.t > m.t ? x : m, L[0]); this._fimBala(b); } }
    const B = perfilBala(s.calibre, s.projeteis);
    b.vivo = true; b.B = B; b.s = s; b.rel = rel; b.poder = s.perf; b.fator = 1; b.n = 0; b.dist = 0; b.t = 0; b.acc = 0; b.max = alcanceVoo(s); b.id = ++this.nBala;
    b.p.copy(o); b.o.copy(o); b.ant.copy(o); b.v.copy(dir).multiplyScalar(B.v0); b.excl.clear(); b.zs.clear(); b.fim = null; if (vis) b.vis.copy(vis); else b.vis.set(0, 0, 0); b.brilho = s.projeteis > 1 ? 0.5 : 1; b.auto = s.modo === 'auto';
    this.vivas++;
    return b;
  }
  // chamado TODO quadro pelo Player (com ou sem a arma na mão): as balas no ar continuam voando
  avancarBalas(dt) {
    if (this.destT > 0) { this.destT -= dt; if (this.destT <= 0) this._aplicarDestruicao(); } // orçamento do automático (antes em late)
    if (!this.vivas) { if (this._trSujo && this.tr) { this.tr.inicio(); this.tr.fim(); this._trSujo = false; } return; }
    const w = this.g.vento ? this.g.vento.v : null, T = this.tr, cam = this.g.camera ? this.g.camera.position : null;
    if (T) T.inicio();
    for (const b of this.balas) { if (!b.vivo) continue;
      b.ant.copy(b.p); const d0 = b.dist; b.acc = Math.min(b.acc + dt, 0.25); // 0,25 s no máximo por quadro (aba em segundo plano)
      while (b.vivo && b.acc >= PASSO) { b.acc -= PASSO; this._passoBala(b, w); }
      // traçante: o trecho que a bala andou neste quadro (segue a curva); o 1º trecho sai da boca do cano
      if (T && cam) T.risco(Tracantes.visual(_ta, b.ant, b.vis, d0), Tracantes.visual(_tb, b.p, b.vis, b.dist), cam, b.brilho); }
    if (T) { T.fim(); this._trSujo = T.n > 0; }
    if (!this.vivas && this.dest.size && this.destT <= 0) this._aplicarDestruicao();
  }
  // termina todas as balas no ar agora (testes; troca de mapa)
  terminarBalas(limite = 4) { let g = 0; while (this.vivas && g++ < limite * 120) this.avancarBalas(PASSO); }
  _fimBala(b) { if (!b.vivo) return; b.vivo = false; this.vivas--; }
  _passoBala(b, w) {
    const G = this.g, W = G.world, R = this.P.R, rw = G.rw, s = b.s, rel = b.rel;
    const o = _bo.copy(b.p);
    passo(b.p, b.v, b.B, w, PASSO); b.t += PASSO;
    const dir = _bd.subVectors(b.p, o); const len = dir.length(); if (len < 1e-6) { this._fimBala(b); return; } dir.multiplyScalar(1 / len);
    const ray = this._ray || (this._ray = new R.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 }));
    ray.origin.x = o.x; ray.origin.y = o.y; ray.origin.z = o.z; ray.dir.x = dir.x; ray.dir.y = dir.y; ray.dir.z = dir.z;
    const excl = b.excl, pred = b.pred || (b.pred = (c) => !b.excl.has(c.handle));
    // zumbis sem colisor (longe da física) e peças sem colisor (cortina, quadro…): testados à parte, só no trecho deste passo
    const extra = _extra; extra.length = 0;
    for (const z of G.zombies.list) { if (z.dead || z.col || b.zs.has(z)) continue;
      const mx = Math.min(o.x, b.p.x) - 0.5, Mx = Math.max(o.x, b.p.x) + 0.5, mz = Math.min(o.z, b.p.z) - 0.5, Mz = Math.max(o.z, b.p.z) + 0.5;
      if (z.x < mx || z.x > Mx || z.z < mz || z.z > Mz) continue;
      const t = cilindro(o, dir, z, len); if (t >= 0) extra.push({ t, own: { type: 'zombie', ref: z } }); }
    const rn = W.interiores?.raioNao?.(o, dir, len); if (rn) extra.push({ t: rn.t, own: rn.own, semColisor: true });
    if (extra.length > 1) extra.sort((a, c) => a.t - c.t);
    for (let guarda = 0; guarda < 8; guarda++) {
      const h = rw.castRay(ray, len, true, undefined, undefined, this.P.col, undefined, pred);
      const th = h ? (h.timeOfImpact ?? h.toi) : Infinity;
      let alvo;
      if (extra.length && extra[0].t < th) alvo = extra.shift();
      else if (h) { excl.add(h.collider.handle); const own = W.owner.get(h.collider.handle); alvo = { t: th, own: own || { type: 'landmark' }, col: h.collider }; }
      else break;
      if (alvo.own.type === 'zombie' && !alvo.col) b.zs.add(alvo.own.ref);
      if (SEM_CUSTO.has(alvo.own.type)) continue;
      const mat = this._material(alvo.own, o, dir, alvo.t);
      if (!mat) continue;
      const M = MATERIAIS_BALA[mat]; const pt = _p.copy(o).addScaledVector(dir, alvo.t).clone();
      const atravessa = b.poder >= M.resist;
      this._acertar(alvo, mat, pt, dir, s, mat === 'zumbi' ? danoNaDistancia(s, b.dist + alvo.t) * b.fator : s.destruicao * b.fator, rel);
      rel.materiais.push(mat); b.n++;
      if (!atravessa) { b.p.copy(pt); b.fim = { pt, mat }; this._fimBala(b); return; }
      this.contagem.atravessou++;
      b.poder -= M.resist; b.fator *= Math.max(0, 1 - M.perda * s.perdaMaterial);
      if (b.fator <= 0.01 || b.n >= 6) { b.p.copy(pt); b.fim = { pt, mat }; this._fimBala(b); return; }
    }
    b.dist += len;
    if (b.dist > b.max || b.t > 3 || b.p.y < -60) this._fimBala(b);
  }
  _material(own, o, dir, t) {
    const W = this.g.world, ref = own.ref;
    switch (own.type) {
      case 'zombie': return 'zumbi';
      case 'corpse': return 'zumbi';
      case 'chunk': { const pt = _p.copy(o).addScaledVector(dir, t); return temVidro(ref) && W._noVao && W._noVao(ref, pt) ? 'vidro' : materialDaPeca(ref); }
      case 'sub': return materialDaPeca(ref.parent || ref);
      case 'door': return materialDaBala(materialPorta(ref.panel && ref.panel.cv ? ref.panel.cv[1] : 0)) || 'madeira';
      case 'movel': { const it = W.interiores?.mob?.dados?.get(ref.b)?.itens?.[ref.k]; return materialDaBala(materialMobilia(null, it && it.tipo)) || 'madeira'; }
      case 'quintal': case 'muroq': case 'divisoria': return 'alvenaria';
      case 'escada': return 'concreto';
      case 'tree': case 'crate': case 'table': return 'madeira';
      case 'car': case 'veiculo': case 'posteRua': return 'metal';
      default: return 'concreto'; // praça, marcos, sobras: param a bala
    }
  }
  _acertar(alvo, mat, pt, dir, s, valor, rel) {
    const G = this.g, W = G.world, own = alvo.own, ref = own.ref, F = s.forca;
    if (own.type === 'zombie') {
      const cabeca = pt.y > ref.y + 1.5; const dano = valor * (cabeca ? s.multCabeca : 1);
      G.zombies.damage(ref, dano, dir, F, pt); this.contagem.acertosZumbi++; rel.zumbis++;
      const morte = !!ref.dead; G.hitMarker(morte); G.audio.acerto?.(morte); this.contagem.marcas = (this.contagem.marcas || 0) + 1;
      if (this._fxImpacto(s)) { G.fx.burst(pt, 6, 0x240404, 2.4, 0.05, 1.4); } // maos-v26: respingo escuro (o sangue vermelho já vem do zombies.damage)
      return;
    }
    rel.pecas++; this.contagem.acertosPeca++;
    G.fx.burst(pt, 3, mat === 'madeira' ? 0x8c6a45 : mat === 'metal' ? 0xd0d0c0 : 0xbbb5a8, 2, 0.15);
    if (this._fxImpacto(s)) { // maos-v26: impacto visível — pó na parede/chão, faísca no metal (automático: 1 em 2)
      if (mat === 'metal') G.fx.burst(pt, 5, 0xffd27a, 4.5, 0.25, 0.6); else if (mat !== 'vidro') G.fx.dust(pt, 2, mat === 'madeira' ? 0x7a6040 : 0xa8a196, 0.25);
      this.contagem.impactos = (this.contagem.impactos || 0) + 1; }
    if (own.type === 'corpse' || own.type === 'debris') {
      const b = alvo.col && alvo.col.parent(); if (b) { const m = b.mass(); b.applyImpulseAtPoint({ x: dir.x * F * m * 0.3, y: 0.3 * F * m * 0.3, z: dir.z * F * m * 0.3 }, pt, true); } return;
    }
    if (['chunk', 'sub', 'door', 'divisoria', 'escada', 'movel', 'quintal', 'muroq', 'base', 'tree', 'table', 'posteRua', 'praca', 'marco', 'car', 'crate'].includes(own.type)) {
      // soma no orçamento (por peça); aplicado de uma vez pelo _aplicarDestruicao
      const k = own.type === 'movel' ? 'm' + ref.b + ':' + ref.k : ref; const q = this.dest.get(k);
      if (q) { q.v += valor; q.pt.copy(pt); } else this.dest.set(k, { own, v: valor, pt: pt.clone(), dir: dir.clone(), F, semColisor: alvo.semColisor });
    }
  }
  _fxImpacto(s) { return s.modo !== 'auto' || (this.nImpacto++ & 1) === 0; }
  _aplicarDestruicao() {
    const G = this.g, W = G.world, A = G.audio;
    for (const q of this.dest.values()) { const { own, v, pt, dir, F } = q, ref = own.ref;
      try {
        switch (own.type) {
          case 'tree': W.hitTree(ref, v, dir, F); break;
          case 'crate': W.breakCrate(ref); break;
          case 'car': W.hitCar(ref, pt, dir, F, true, v); break;
          case 'veiculo': G.veiculos?.golpe(ref, v, pt, dir, F); break; // veiculos-v1
          case 'table': W.hitTable(ref, v, pt, dir, F); break;
          case 'posteRua': W.hitPoste(ref, v, pt, dir, F); break;
          case 'praca': if (G.praca) G.praca.hit(ref, v, pt, dir, F); break;
          case 'marco': if (G.marcos) G.marcos.hit(ref, v, pt, dir, F); break;
          default: A.hit(pt); W.hitStatic(own, v, pt, dir, F, 0.15);
        }
      } catch (e) { console.warn('tiro: dano na peça falhou', own.type, e); }
    }
    this.dest.clear(); this.destT = 0;
  }

  // ---------------------------------------------------------------- recarga (munição se conserva: arma + mochila + chão)
  // devolve balas à mochila; o que não couber cai aos pés (nada some)
  _devolver(item, n) {
    if (n <= 0) return; const got = this.inv.add(item, n); const resto = n - got; this.contagem.devolvidas += n;
    if (resto > 0) { const P = this.P; this.g.invUI.world.spawn(item, resto, P.pos.x + 0.4, 0, P.pos.z + 0.4); this.g.toast('Mochila cheia: balas no chão', 1.6); }
  }
  // maos-v25: CORONHADA — golpe curto com a arma vazia, pelo mesmo sistema de golpe do taco (player._hit), com menos dano e alcance.
  // Tempos (ref. 06/09 só no ritmo): prepara 0,14 s, golpe até 0,22 s (acerto), segura 0,06 s, volta até 0,72 s. Recarregar cancela.
  _coronhada(s) { const longa = LONGA(s.classe); this.coro = { t: 0, dur: 0.72, longa, feito: false }; this.cd = 0.72; this.mira = 0; this.contagem.coronhadas = (this.contagem.coronhadas || 0) + 1;
    const A = this.g.audio; if (A.noise && A.ctx) A.noise(0.16, 700, 0.9, 0.18, 'bandpass', 0.06, 1, A.arma || A.master); } // vento do golpe
  _coronhadaPasso(dt) { const c = this.coro; c.t += dt;
    if (!c.feito && c.t >= 0.2) { c.feito = true; const W = c.longa ? CORONHA.longa : CORONHA.curta, P = this.P;
      const alvo = P._hit ? P._hit(W) : null; c.alvo = alvo || null; this.contagem.coronhadaAcertos = (this.contagem.coronhadaAcertos || 0) + (alvo ? 1 : 0);
      if (alvo) { this.g.audio.acao?.('coronhada', 0.95); this.jolt = { t: 0, k: [-1.6, 1.2, -2.5] }; } else this.jolt = { t: 0, k: [-0.6, 0.4, -1] }; }
    if (c.t >= c.dur) this.coro = null; }
  // curva da coronhada (0..1 por fase): prep, golpe, segura, volta — usada na pose
  coronhadaK() { const c = this.coro; if (!c) return null; const t = c.t;
    const prep = t < 0.14 ? ss(t / 0.14) : 1, golpe = t < 0.14 ? 0 : t < 0.22 ? ss((t - 0.14) / 0.08) : 1, volta = t < 0.28 ? 0 : ss((t - 0.28) / 0.44);
    return { prep: prep * (1 - volta), golpe: golpe * (1 - volta), longa: c.longa }; }
  recarregar() {
    if (this.coro) this.coro = null; // v25: recarregar no meio da coronhada cancela o golpe
    const e = this.entrada(); if (!e || this.rec || this.P.dead) return false;
    if (e.a.eng) { if (!this.destrava) { const mec = MECANISMO[armaDoItem(e.id)]; this.destrava = { t: 0, dur: 1.0, uid: e.uid }; this.mira = 0;
      this.pos = { tipo: 'ciclar', t: 0, dur: 0.9 }; setTimeout(() => { if (!this.g.audio.acao?.('destravar')) this.g.audio.acao?.(mec === 'bomba' ? 'bomba' : 'ferrolho'); }, 350); if (mec !== 'tambor' && mec !== 'dupla') this.ejeta.push({ t: 0.45, cal: this.status(e).calibre, n: 1 }); }
      return true; }
    const id = armaDoItem(e.id), a = e.a, sNovo = statusFinal(id, { ...a.cfg, municao: a.m }), item = itemMunicao(e.id, a.m), tem = this.inv.count(item);
    if (a.m === a.t && a.n >= sNovo.capacidade) { this.g.toast('Arma carregada', 1); return false; }
    if (tem <= 0 && a.m === a.t) { this.g.toast('Sem ' + ITEMS[item].name, 1.4); return false; }
    { const mc = MECANISMO[id], gastas = sNovo.capacidade - a.n; // maos-v24: revólver/dupla: as cápsulas vazias caem ao abrir
      if ((mc === 'tambor' || mc === 'dupla') && gastas > 0) this.ejeta.push({ t: mc === 'tambor' ? 0.55 : 0.4, cal: sNovo.calibre, n: gastas, cai: true }); }
    this.mira = 0;
    if (sNovo.recargaPorCartucho > 0) {
      // bala a bala: trocou o tipo → tira as balas do tipo antigo primeiro (voltam para a mochila)
      if (a.t !== a.m && a.n > 0) { this._devolver(itemMunicao(e.id, a.t), a.n); a.n = 0; }
      a.t = a.m; const kR = this.g.pk?.recarga ?? 1; this.rec = { tipo: 'cartucho', t: -sNovo.recargaInicio * kR, passo: sNovo.recargaPorCartucho * kR, ini: sNovo.recargaInicio * kR }; // parkour-v1: Armas/mão cortada
      // v25: os sons de abrir/carregar/fechar saem da animação, no quadro do contato (armas_anim EVENTOS)
      this._contaAnim('cartucho'); this.pos = null; // armas-v2.1: a animação é da arma (armas_anim.js), as mãos seguem
    } else {
      const dur = tempoRecarga(sNovo, a.t === a.m ? a.n : 0, 1) * (this.g.pk?.recarga ?? 1); // parkour-v1
      this.rec = { tipo: 'pente', t: 0, dur }; this.pos = null; // v25: sons do pente (sai/entra/ferrolho) no quadro do contato (armas_anim EVENTOS) // maos-v24: som do pente no meio da recarga
      this._contaAnim('recarregar');
    }
    this.contagem.recargas++; this.g.pk?.recarregou(); this.g.hudWeapon(); return true;
  }
  _recarga(dt, e) {
    const r = this.rec, a = e.a, id = armaDoItem(e.id); r.t += dt;
    if (r.tipo === 'pente') {
      if (r.t < r.dur) return;
      // a função pura da fase 1 decide; aqui só se aplica a diferença na mochila (devolve o tipo antigo, tira o novo)
      const item0 = itemMunicao(e.id, a.t), item1 = itemMunicao(e.id, a.m);
      const inv = { [item0]: this.inv.count(item0), [item1]: this.inv.count(item1) };
      const res = recarregar({ arma: id, carregado: a.n, tipo: a.t }, { ...a.cfg, municao: a.m }, inv);
      for (const it of new Set([item0, item1])) { const d = (res.inv[it] || 0) - inv[it]; if (d > 0) this._devolver(it, d); else if (d < 0) this.inv.take(it, -d); }
      a.n = res.estado.carregado; a.t = res.estado.tipo; this.contagem.balasRecarregadas += res.colocados; if (a.n > 0) this.travado = false; // o ferrolho solta no fim da recarga
      this.rec = null; this._fim();
      return;
    }
    // bala a bala
    const s = statusFinal(id, { ...a.cfg, municao: a.t }), item = itemMunicao(e.id, a.t);
    while (r.t >= r.passo) {
      r.t -= r.passo;
      if (a.n >= s.capacidade || this.inv.count(item) <= 0) { this.rec = null; this._fechar(e); this._fim(); return; }
      if (this.inv.take(item, 1) === 1) { a.n++; this.contagem.balasRecarregadas++; this.g.hudWeapon(); }
      if (a.n < s.capacidade && this.inv.count(item) > 0) this._contaAnim('cartucho');
      else { this.rec = null; this._fechar(e); this._fim(); return; } // cheia: fecha já (sem esperar mais um passo)
    }
  }
  _fim() { this.g.invUI?.save(); this.g.hudWeapon(); }
  // v27: escolhe a imagem do clarão pelo tipo da arma (a/b ao acaso); sem textura carregada fica a cor sólida
  _sorteiaClarao(cls, modo) { const C = this._clarao; if (!C) return;
    const t = cls === 'escopeta' ? 'escopeta' : (cls === 'fuzil' || cls === 'carabina') ? 'fuzil' : 'pistola', ab = Math.random() < 0.5 ? 'a' : 'b';
    const mf = C.mats[t + '_frente_' + ab], ml = C.mats[t + '_lado_' + ab];
    if (mf && mf.visible) C.fr.material = mf; if (ml && ml.visible) { C.l1.material = ml; C.l2.material = ml; }
    const L = t === 'pistola' ? 1 : 1.35; C.l1.scale.set(L, 1, 1); C.l2.scale.set(L, 1, 1); } // chama de fuzil/escopeta mais comprida
  // armas-v2.1: fim da bala a bala: fecha a arma (bombada na escopeta, tambor, canos, ferrolho)
  _fechar(e) { const mec = MECANISMO[armaDoItem(e.id)]; const A = this.g.audio; // v27: tambor fecha e gira; canos da dupla fecham
    this.pos = { tipo: 'fechar', t: 0, dur: mec === 'bomba' ? 0.7 : mec === 'ferrolho' ? 0.6 : 0.5 }; }
  _contaAnim(n) { const M = this.P.maos; if (M) M.contagem[n] = (M.contagem[n] || 0) + 1; } // quantas animações de recarga tocaram (testes)
  // estado da animação da arma neste quadro (testes: animTeste = { tipo, u, n })
  _estadoAnim(mt) {
    if (this.animTeste) return this.animTeste;
    const r = this.rec, e = this.entrada(), n = e ? e.a.n : 0;
    if (r && r.tipo === 'pente') { const u = r.t / r.dur;
      if (mt && mt.dados && !mt.dados.pente) return u < 0.3 ? { tipo: 'abrir', u: u / 0.3, n } : u < 0.75 ? { tipo: 'ciclo', u: (u - 0.3) / 0.45, n } : { tipo: 'fechar', u: (u - 0.75) / 0.25, n }; // carregador rápido/pente de fita
      return { tipo: 'pente', u, n }; }
    if (r && r.tipo === 'cartucho') return r.t < 0 ? { tipo: 'abrir', u: r.ini > 0 ? 1 + r.t / r.ini : 1, n } : { tipo: 'ciclo', u: Math.min(1, r.t / r.passo), n };
    if (this.pos) return { tipo: this.pos.tipo, u: this.pos.t / this.pos.dur, n };
    return null;
  }
  trocarTipo() {
    const e = this.entrada(); if (!e) return null;
    const tipos = TIPOS_DO_CALIBRE(armaDoItem(e.id)); if (tipos.length < 2) return null;
    e.a.m = proximoTipo(e.id, e.a.m);
    this.g.toast(`Munição: ${nomeTipo(e.id, e.a.m)} (${this.reserva(e, e.a.m)}) — vale na próxima recarga`, 2);
    this.g.invUI?.save(); this.g.hudWeapon(); this.g.invUI?.render?.();
    return e.a.m;
  }

  // ---------------------------------------------------------------- modelo e pose (Player._viewModel, quando a arma de fogo está à vista)
  // garante o modelo da arma (e da configuração) mostrada; troca no meio da animação de trocar
  _garanteModelo(e) {
    const id = armaDoItem(e.id), cfgVis = {}; for (const [k, v] of Object.entries(e.a.cfg)) if (v) cfgVis[k] = v;
    const key = id + '|' + JSON.stringify(cfgVis);
    if (this.mont && this.mont.key === key) return this.mont;
    if (this.pedido === key) return this.mont && this.mont.id === id ? this.mont : null;
    this.pedido = key;
    const pede = this.modelos.montar(id, cfgVis, { juntar: true }).then((m) => {
      if (this.pedido !== key) { for (const c of m.grupo.children) c.geometry.dispose(); return; }
      this._trocaMont({ ...m, id, key });
    }).catch((err) => { this.erro = String(err && err.message || err); console.warn('arma: modelo não carregou', this.erro); if (this.pedido === key) this.pedido = null; });
    this.carregando = pede;
    return this.mont && this.mont.id === id ? this.mont : null; // enquanto carrega a outra configuração, mostra a montagem anterior da mesma arma
  }
  _trocaMont(m) {
    const velho = this.mont;
    if (velho) { this.raiz.remove(velho.grupo); for (const c of velho.grupo.children) c.geometry.dispose(); if (velho.id !== m.id) this.modelos.liberar(velho.id); }
    const enc = m.encaixes;
    m.grupo.position.set(0, 0, 0); // armas-v2.1: a origem do grupo = origem do modelo (linha do cano, em cima do punho); as mãos vêm dos dados
    for (const c of m.grupo.children) { c.frustumCulled = false; c.castShadow = false; c.receiveShadow = false; }
    this.raiz.add(m.grupo);
    if (this.flash.parent) this.flash.parent.remove(this.flash);
    if (enc.boca) { this.flash.position.copy(enc.boca.position).add(m.grupo.position); this.flash.position.z -= 0.005; this.flashX = this.flash.position.x; } // v27: a boca do cano é a borda das imagens de lado
    this.raiz.add(this.flash);
    const A = ARMAS[m.id], cls = A.classe;
    // linha de visada (no espaço do grupo da arma): encaixe 'mira' + altura da mira montada (ou da alça de mira da arma)
    const mi = enc.mira ? enc.mira.position.clone() : (enc.boca ? new THREE.Vector3(0, 0.02, enc.boca.position.z * 0.3) : new THREE.Vector3(0, 0.02, -0.05));
    const ac = m.key.includes('"mira":"') ? JSON.parse(m.key.split('|')[1]).mira : null;
    mi.y += ac ? VISADA[ac] || 0.03 : (cls === 'revolver' ? 0.022 : cls === 'escopeta' ? 0.012 : 0.009);
    m.visada = mi.add(m.grupo.position); m.miraAc = ac; m.classe = cls;
    // pegada das mãos (armas-v2.1, por dados: tools/armas2/pegadas.py): direita no punho com o indicador no gatilho (frame G + pose do Blender);
    // esquerda envolvendo a direita (curtas, K) ou por baixo do guarda-mão/telha (longas, G espelhado)
    const PG = PEGADA.armas[m.id], M4 = (a) => new THREE.Matrix4().fromArray(a);
    const D = { G: M4(PG.D.G), pose: PG.D.pose };
    const E = PG.E.apoio ? { apoio: true, pose: PG.E.pose } : { G: M4(PG.E.G), pose: PG.E.pose };
    m.dados = PG;
    this.pegada = { D, E };
    this.mont = m;
    this.tri = m.triangulos; this.chamadas = m.malhas;
    if (!this._aquecido) this.aquecer(); else if (this._liga && !this._ligouArma) { this._ligouArma = true; setTimeout(this._liga, 0); } // v29: programas criados depois do começo
  }
  // maos-v29: o 1º tiro criava 5 sombreadores de uma vez (clarão com imagem, cápsula, traçante, clarão do fx) e o navegador só termina de
  // ligar um sombreador no 1º uso (getProgramInfoLog): o quadro do 1º tiro travava (Redmi simulado: 2,8 s no Leve, 17,6 s no Alto).
  // Agora eles são preparados no começo do jogo (enquanto o mundo carrega; ou ao montar a 1ª arma, se as imagens do clarão ainda não tinham
  // chegado). Só os efeitos: são listados numa cena provisória e compilados com as luzes e a névoa da cena onde ficam (targetScene), sem
  // desenhar nada; depois a ligação de todos os programas já criados é forçada (getUniforms) — com compilação paralela, só quando o aparelho
  // avisa que terminou.
  aquecer() {
    const G = this.g, r = G.renderer; if (this._aquecido || !r || !G.scene || !G.vmScene || !r.compile || !r.properties) return;
    const C = this._clarao, mapa = C && Object.values(C.mats).find(m => m.map); if (!mapa) return; // imagens do clarão ainda não chegaram: tenta depois
    const grupos = [[G.vmScene, G.vmCam || G.camera, [this.flash]], [G.scene, G.camera, [this.tr && this.tr.mesh, G.fx && G.fx.flash, ...(this.caps ? Object.values(this.caps.inst) : [])]]];
    const mFr = C.fr.material, mL1 = C.l1.material, mL2 = C.l2.material; C.fr.material = C.l1.material = C.l2.material = mapa;
    const mats = new Set();
    try {
      for (const [alvo, cam, lista] of grupos) {
        const tmp = new THREE.Scene();
        for (const o of lista) if (o) tmp.children.push(o);
        try { for (const m of r.compile(tmp, cam, alvo)) mats.add(m); }
        finally { tmp.children.length = 0; } // o .parent nunca mudou: os objetos continuam no lugar (só foram listados na cena provisória)
      }
      this._aquecido = true;
    } catch (e) { console.warn('arma: aquecer sombreadores falhou', e); }
    C.fr.material = mFr; C.l1.material = mL1; C.l2.material = mL2;
    // todos os programas que o desenhista já tem (não só o atual de cada material: transparente dos dois lados tem 2, verso e frente)
    const progs = () => [...new Set([...mats].map(m => r.properties.get(m).currentProgram).concat(r.info.programs || []))].filter(Boolean);
    const liga = (n = 0) => { const ps = progs(); if (n < 300 && ps.some(p => p.isReady && !p.isReady())) { setTimeout(() => liga(n + 1), 20); return; }
      for (const p of ps) { try { p.getUniforms(); } catch (e) {} } this.aquecidos = ps.length; this._progs = ps; };
    this._liga = () => liga(); if (mats.size) setTimeout(liga, 0);
  }
  // pose do grupo da arma (m = player.vm[2]) no espaço da câmera: quadril × mira, balanço, coice
  pose(m, P, bobX, bobY, run, kx, M) {
    // trocando de uma arma de fogo para outra: o modelo novo só aparece no meio da animação (arma guardada)
    if (this.trocando && !(M && M.anim && M.anim.nome === 'trocar' && !(M.o && M.o.troca >= 1))) this.trocando = false;
    if (!this.trocando) this.uidVis = this.uid;
    const ev = this.uidVis === this.uid ? this.entrada() : this._entradaUid(this.uidVis) || this.entrada();
    const mt = ev ? this._garanteModelo(ev) : this.mont;
    if (M) M.pegadaFogo = mt ? this.pegada : null;
    for (const c of this.raiz.children) if (c !== this.flash && c !== this.anim.bala) c.visible = !!(mt && c === mt.grupo);
    const cls = mt ? mt.classe : 'pistola', k = ss(this.mira), kk = this.kickEnv();
    const h = mt ? this._quadril(mt, kx) : null;
    if (M) M.ombrosFogo = h ? h.ombros : null;
    const p = _hv.set(0, 0, 0), q = m.quaternion;
    if (h) { p.copy(h.p); q.copy(h.q); } else { p.set(0.1, -0.1, -0.33); q.identity(); }
    p.x += bobX; p.y += -bobY - 0.03 * run;
    // correndo: arma baixa e virada para dentro (cano para baixo e para a esquerda)
    if (run > 0) { // gira em volta do punho (a arma continua à vista, cano para baixo-esquerda)
      const gD = mt ? _hv3.setFromMatrixPosition(_hm.fromArray(mt.dados.D.G)) : _hv3.set(0, 0, 0), piv = _hv2.copy(gD).applyQuaternion(q).add(p);
      _hq.setFromEuler(_he.set(-0.16 * run, 0.38 * run, 0.32 * run, 'XYZ')); q.premultiply(_hq);
      p.copy(piv).sub(gD.applyQuaternion(q)); p.x -= 0.01 * run; p.y -= 0.012 * run; }
    // mirando: a linha de visada vai ao centro da tela, arma reta
    if (mt && k > 0) { const v = mt.visada, oz = (OLHO[cls] || 0.2) + (mt.miraAc === 'luneta_4x' ? 0.12 : 0) - (JANELA[mt.miraAc] && LONGA(cls) ? 0.04 : 0); // maos-v27: longas com ponto/holo 4 cm mais perto do olho (curtas não: 3–5 cm já passavam o antebraço D da .45 de 80° no tiro)
      p.lerp(_hv2.set(-v.x + bobX * 0.15, -v.y - bobY * 0.15, -oz - v.z), k); q.slerp(_hq.identity(), k); }
    // tiro: coice curto (para trás e cano para cima), volta suave (kickEnv)
    const curta = !LONGA(cls);
    // maos-v24: por arma (coice dos dados): para trás e para cima, cano girando para cima em volta do PUNHO (a mão vai junto); mirando, menos
    if (kk > 0) { const C = this.kickK || { tras: curta ? 0.04 : 0.05, sobe: 0.006, gira: curta ? 0.22 : 0.06 };
      const gD = mt ? _hv3.setFromMatrixPosition(_hm.fromArray(mt.dados.D.G)) : _hv3.set(0, 0, 0), piv = _hv2.copy(gD).applyQuaternion(q).add(p);
      _hq.setFromAxisAngle(_hv4.set(1, 0, 0), C.gira * kk * (1 - 0.5 * k) + (this.kickRol || 0) * kk); q.premultiply(_hq);
      p.copy(piv).sub(gD.applyQuaternion(q)); p.z += C.tras * kk * (1 - 0.45 * k); p.y += C.sobe * kk * (1 - 0.4 * k); }
    // guardar/sacar (maos.baixa) e animações da arma (recarga, ferrolho, bomba…): deslocamento + giro no espaço da câmera
    const b = M ? M.baixa : 0;
    if (b > 0) { p.x += 0.05 * b; p.y -= 0.3 * b; p.z += 0.09 * b; _hq.setFromEuler(_he.set(-0.85 * b, -0.2 * b, -0.35 * b, 'XYZ')); q.premultiply(_hq); }
    if (this.dbg) { p.x += this.dbg[0] || 0; p.y += this.dbg[1] || 0; p.z += this.dbg[2] || 0; _hq.setFromEuler(_he.set(this.dbg[3] || 0, this.dbg[4] || 0, this.dbg[5] || 0, 'XYZ')); q.premultiply(_hq); } // ajuste/fotos de teste
    // maos-v25: coronhada — curta: a arma recua e sobe (prepara) e vai à frente com a coronha/punho na frente (cano para baixo);
    // longa: recolhe para o peito e empurra para a frente girando a coronha para fora. Gira em volta do punho (a mão vai junto)
    { const C = this.coronhadaK(); if (M) { M.soltaE = C && !C.longa ? Math.max(C.prep, C.golpe) : 0; // curta: golpe com uma mão só (a esquerda solta)
        M.soltaCorre = mt && !LONGA(cls) ? ss(run) : 0; } // maos-v26: correndo com arma curta a mão de apoio solta e sai do quadro (o braço fazia uma corcova quebrada)
      if (C && mt) { const gD = _hv3.setFromMatrixPosition(_hm.fromArray(mt.dados.D.G)), piv = _hv2.copy(gD).applyQuaternion(q).add(p);
      const kd = mt.id === 'escopeta_dupla' ? 0.2 : 1, a = C.prep * kd, L = C.longa, b = C.golpe * kd; // dupla: já perto do limite do pulso no quadril
      _hq.setFromEuler(_he.set((L ? -0.1 : 0.3) * a + (L ? 0.16 : -0.5) * b, (L ? 0.1 : 0.12) * a, (L ? -0.06 : -0.15) * a + (L ? 0.04 : 0.12) * b, 'XYZ')); q.premultiply(_hq); // limites do pulso (articulacoes.mjs): giro menor, mais deslocamento
      p.copy(piv).sub(gD.applyQuaternion(q)); p.z += (L ? 0.08 : 0.06) * a - (L ? 0.09 : 0.2) * b; p.y += 0.04 * a - 0.05 * b; p.x += (L ? -0.05 : -0.03) * a + 0.01 * b; } }
    // armas-v2.1: animação da arma (recarga, bombada, ferrolho…): inclina a arma, move as peças e diz onde as mãos vão (maos.fogoMaos)
    this.anim.quadro(this, mt, mt ? this._estadoAnim(mt) : null, p, q, M, this.raiz);
    if (M) M.fogoMaos = this.anim.saida;
    for (const e of this.anim.saida.ev) { this.g.audio?.acao?.(e.som, e.vol || 0.85); if (e.k[0] || e.k[1] || e.k[2]) this.jolt = { t: 0, k: e.k }; } // maos-v25: contato da recarga → som no mesmo quadro + tranco
    m.position.copy(p);
    // luneta: com a mira quase toda, o desenho da luneta cobre a tela (CSS) e a arma/mãos somem
    const lun = !!(mt && mt.miraAc === 'luneta_4x' && this.mira > 0.6); // armas-v2.1: troca cedo, com a arma ainda longe do olho (sem mão borrada)
    if (lun !== this._lun) { this._lun = lun; document.body.classList.toggle('luneta', lun); }
    this.escondeVm = lun || !mt; // sem modelo ainda (carregando): nada na mão em vez do bloco preto
    const pv = !!(mt && this.mira > 0.8 && !lun);
    const ret = pv ? (mt.miraAc === 'mira_ponto' || mt.miraAc === 'mira_holo' ? mt.miraAc : 'ferro') : '';
    if (ret !== this._ret) { this._ret = ret; document.body.classList.toggle('mirando', !!ret); document.body.dataset.retic = ret; }
    return lun;
  }
  // pose no quadril da montagem mt (cache por tela): âncora em P, cano para o alvo
  _quadril(mt, kx) {
    if (mt._h && mt._h.kx === kx && !this.qTeste) return mt._h;
    const g = grupoQ(mt.id, mt.classe), Q = { ...QUADRIL[g], ...(this.qTeste && this.qTeste[g]) }, d = mt.dados; // qTeste: só nas fotos de ajuste
    const anc = Q.ancora === 'coronha' && d.coronha ? new THREE.Vector3().fromArray(d.coronha) : new THREE.Vector3().setFromMatrixPosition(new THREE.Matrix4().fromArray(d.D.G));
    const P = new THREE.Vector3(Q.P[0] * kx, Q.P[1], Q.P[2]), T = new THREE.Vector3(Q.alvo[0] * kx, Q.alvo[1], Q.alvo[2]);
    const z = P.clone().sub(T).normalize(), up = new THREE.Vector3(-Math.sin(Q.rol), Math.cos(Q.rol), 0);
    const x = up.clone().cross(z).normalize(), y = z.clone().cross(x);
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    const p = P.clone().sub(anc.applyQuaternion(q));
    const o = Q.ombros, om = { D: new THREE.Vector3(o.D[0] * kx, o.D[1], o.D[2]), E: new THREE.Vector3(o.E[0] * kx, o.E[1], o.E[2]) };
    const h = { kx, p, q, ombros: om }; if (!this.qTeste) mt._h = h; return h;
  }
  // coice: sobe em 25 ms (forte e rápido) e volta suave (exponencial; 'volta' da arma: pistola rápida, escopeta/fuzil mais lenta); kick = 1 no tiro
  kickEnv() { const t = this.kickT ?? 9, v = this.kickK ? this.kickK.volta : 13; return t < 0.025 ? t / 0.025 : Math.exp(-(t - 0.025) * v); }
  // maos-v24: ambiente do som do tiro — 'dentro' (teto a até 5 m e paredes a até 7 m em pelo menos 2 de 4 lados) ou 'rua'. 5 raios,
  // guardado por 0,5 s (rajada não refaz)
  _ambiente(o) {
    const G = this.g, now = G.time || 0; if (this._amb && now - this._amb.t < 0.5 && this._amb.p.distanceToSquared(o) < 1) return this._amb.v;
    let v = 'rua';
    try { const R = this.P.R, rw = G.rw, raio = (dx, dy, dz, max) => { const h = rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: dx, y: dy, z: dz }), max, true, undefined, undefined, this.P.col); return !!h; };
      if (rw && R && raio(0, 1, 0, 5)) { let n = 0; for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (raio(dx, 0, dz, 7)) n++; if (n >= 2) v = 'dentro'; } } catch (e) { v = 'rua'; }
    this._amb = { t: now, p: o.clone(), v }; return v;
  }
  // maos-v24: solta n cápsulas pela janela de ejeção (nó 'ejecao' do modelo, se houver; senão: lado direito, em cima, atrás da boca) para a
  // direita/cima/trás no mundo; cai = só caem (revólver/dupla abertos)
  _ejeta(cal, n = 1, cai = false) {
    const mt = this.mont, cam = this.g.camera; if (!this.caps || !mt || !cam) return;
    const enc = mt.encaixes || {}, b = enc.boca ? enc.boca.position : _hv4.set(0, 0, -0.15);
    const loc = enc.ejecao ? enc.ejecao.position.clone() : new THREE.Vector3(0.012, b.y + 0.012, b.z * 0.3);
    mt.grupo.updateWorldMatrix(true, false); const p = loc.applyMatrix4(mt.grupo.matrixWorld);
    this.caps.piso = this._amb && this._amb.v === 'dentro' ? 'piso' : 'asfalto'; // v27: som da cápsula pelo ambiente do último tiro
    const q = cam.quaternion, chao = this.P.eye ? this.P.eye.y - 0.86 : cam.position.y - 1.58; // corpo do jogador: centro 0,86 m acima do chão
    for (let i = 0; i < n; i++) {
      const d = cai ? new THREE.Vector3((Math.random() - 0.5) * 0.3, -1, 0.2).normalize() : new THREE.Vector3(0.85, 0.45 + Math.random() * 0.2, 0.25).normalize();
      d.applyQuaternion(q); this.caps.ejeta(p.clone().add(new THREE.Vector3((i - n / 2) * 0.004, 0, 0).applyQuaternion(q)), d, cal, chao, null);
    }
  }
  // maos-v24: volta parcial da mira depois do tiro (ver _disparar)
  _voltaRecuo(dt) {
    if (this.recPend <= 0) return; const P = this.P;
    const desceu = this.recRef - P.tPitch; if (desceu > 0) this.recPend = Math.max(0, this.recPend - desceu); // o jogador já compensou
    if (this.recT > 0.1 && this.recPend > 0) { const r = this.recPend * (1 - Math.exp(-dt * 7)) + Math.min(this.recPend, 0.0004); P.tPitch -= r; this.recPend -= r; }
    this.recRef = P.tPitch;
  }
  // maos-v24: câmera sobe um pouco no tiro (só a imagem; a mira de verdade é tPitch). Chamado depois da câmera do jogador
  camKick(cam) { const k = this.camK * this.kickEnv(); if (k > 1e-5) cam.rotation.x += k;
    const j = this.joltEnv(); if (j > 1e-4) { cam.rotation.x += this.jolt.k[0] * D2R * j; cam.rotation.z += this.jolt.k[1] * D2R * j; } }
  // maos-v25: tranco de câmera da recarga (1–2°, rolagem) e soco de FOV da arma (graus; a câmera da arma tem FOV fixo 65°): sobe em 30 ms, volta em ~0,15 s
  joltEnv() { const J = this.jolt; if (!J) return 0; const t = J.t; return t < 0.03 ? t / 0.03 : Math.exp(-(t - 0.03) * 14); }
  fovSoco() { const j = this.joltEnv(); return j > 1e-4 ? this.jolt.k[2] * j : 0; }
  // maos-v27: mirando com ponto/holo a câmera da arma fecha um pouco (65° → 55°) e as armas longas vêm 4 cm mais perto do olho: a janela da mira
  // fica do tamanho dos jogos de tiro (o mundo usa o zoom da própria mira, s.zoom). Só ponto/holo; ferro e luneta como antes.
  fovMira() { const mt = this.mont; return mt && JANELA[mt.miraAc] ? -10 * ss(this.mira) : 0; }
  estado() {
    const e = this.entrada(), s = e && this.status(e);
    return { uid: this.uid, item: e ? e.id : null, arma: e ? armaDoItem(e.id) : null, n: e ? e.a.n : 0, cap: s ? s.capacidade : 0, t: e ? e.a.t : null, m: e ? e.a.m : null,
      cfg: e ? { ...e.a.cfg } : null, reserva: e ? this.reserva(e) : 0, mira: +this.mira.toFixed(3), zoom: +this.zoomAtual.toFixed(3), recarregando: this.rec ? this.rec.tipo : null,
      modelo: this.mont ? this.mont.key : null, tri: this.mont ? this.mont.triangulos : 0, malhas: this.mont ? this.mont.malhas : 0, erro: this.erro,
      pedidos: [...this.modelos.pedidos], carregados: [...this.modelos.cache.keys()], contagem: { ...this.contagem }, ultimoTiro: this.ultimoTiro };
  }
}

// maos-v26: a bala voa até 1,5 × alcanceMax (antes parava no alcanceMax: zumbi visível a 80 m não levava nada com a pistola);
// depois do alcanceMax o dano fica no mínimo (danoNaDistancia já faz isso)
const alcanceVoo = (s) => Math.min(s.alcanceMax * 1.5, 400);
// raio × cilindro vertical do zumbi (raio 0,4 m, dos pés a 1,85 m): distância ou -1
function cilindro(o, d, z, max) {
  const dx = d.x, dz = d.z, a = dx * dx + dz * dz; if (a < 1e-8) return -1;
  const ox = o.x - z.x, oz = o.z - z.z, b = 2 * (ox * dx + oz * dz), c = ox * ox + oz * oz - 0.16, D = b * b - 4 * a * c; if (D < 0) return -1;
  const t = (-b - Math.sqrt(D)) / (2 * a); if (t < 0 || t > max) return -1;
  const y = o.y + d.y * t; return y >= z.y && y <= z.y + 1.85 ? t : -1;
}
