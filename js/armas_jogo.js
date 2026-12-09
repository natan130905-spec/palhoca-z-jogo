// Armas fase 2 (armas-v2): a arma de fogo equipada no jogo — modelo na mão (.glb.txt da fase 1, só a equipada carregada), pegada das
// mãos V3.1 por classe, mira (ADS) com a mira do acessório, recuo, dispersão, tiro com perfuração e queda de dano (dados da fase 1,
// materiais da destruição existente), recarga por pente ou bala a bala sem perder munição, barulho pelo evento `noise` que já existe.
// Nada aqui muda a IA dos zumbis, a destruição (só chama as funções de dano que o golpe já usa) nem a física.
import * as THREE from 'three';
import { ModelosArmas } from './armas_modelos.js';
import { ARMAS, CALIBRES, MATERIAIS_BALA } from './armas_dados.js';
import { ACESSORIOS, statusFinal, dispersaoAtual, danoNaDistancia, materialDaBala, recarregar, tempoRecarga } from './acessorios.js';
import { armaDoItem, normArma, itemMunicao, nomeTipo, proximoTipo, TIPOS_DO_CALIBRE } from './armas_estado.js';
import { materialDaPeca, materialPorta, materialMobilia, temVidro } from './destrocos.js';
import { ITEMS } from './items.js';
import { PEGADA } from './armas_pegada.js';
import { AnimFogo, MECANISMO } from './armas_anim.js';

const D2R = Math.PI / 180;
const _o = new THREE.Vector3(), _f = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _p = new THREE.Vector3(), _v = new THREE.Vector3();
const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
// altura da linha de visada acima do encaixe 'mira' (m): miras de acessório e alça/massa de mira da própria arma
const VISADA = { mira_ponto: 0.03, mira_holo: 0.034, luneta_4x: 0.042 };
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
const _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _he = new THREE.Euler(), _hm = new THREE.Matrix4(), _hv = new THREE.Vector3(), _hv2 = new THREE.Vector3(), _hv3 = new THREE.Vector3();
const SEM_CUSTO = new Set(['debris']); // lasca solta: a bala passa sem perder força (igual ao golpe)

export class ArmaFogo {
  constructor(game, player, level) {
    this.g = game; this.P = player; this.level = level; this.nivel = level === 0 ? 'leve' : 'alto';
    this.modelos = new ModelosArmas(this.nivel, 'models/armas/', { txt: true });
    // grupo da arma de fogo (era o bloco preto da pistola antiga): fica no lugar do vm[2] do jogador
    const vm2 = player.vm[2]; for (const c of [...vm2.children]) { vm2.remove(c); c.geometry?.dispose(); }
    this.raiz = vm2;
    const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
    const fg = new THREE.PlaneGeometry(0.09, 0.09), flash = new THREE.Group(); flash.name = 'clarao';
    for (let k = 0; k < 3; k++) { const q = new THREE.Mesh(fg, fm); q.rotation.set(k === 2 ? Math.PI / 2 : 0, k === 1 ? Math.PI / 2 : 0, 0); flash.add(q); }
    flash.visible = false; this.flash = flash; vm2.userData.flash = flash;
    this.uid = null; this.mont = null; this.pedido = null; this.erro = null;
    this.mira = 0; this.cd = 0; this.seguidos = 0; this.rec = null; this.kickT = 9; this.flashT = 0; this.zoomAtual = 1; this.fovBase = 0;
    this.dest = new Map(); this.destT = 0; this._prev = false; this._skey = ''; this._s = null;
    this.contagem = { tiros: 0, projeteis: 0, acertosZumbi: 0, acertosPeca: 0, atravessou: 0, recargas: 0, balasRecarregadas: 0, devolvidas: 0, vazia: 0 };
    this.ultimoTiro = null; this.pegada = null;
    this.anim = new AnimFogo(); this.pos = null; // armas-v2.1: animação da arma (recarga, bombada, ferrolho) e a ação depois da recarga/tiro
  }

  // ---------------------------------------------------------------- item equipado
  get inv() { return this.g.invUI && this.g.invUI.inv; }
  entrada() { const I = this.inv; if (!I || !this.uid) return null; for (const e of I.slots) if (e && e.uid === this.uid) { if (!e.a) e.a = normArma(e.id).a; return e; } return null; }
  _entradaUid(u) { const I = this.inv; if (!I || !u) return null; for (const e of I.slots) if (e && e.uid === u) return e; return null; }
  armaId() { const e = this.entrada(); return e ? armaDoItem(e.id) : null; }
  equipar(uid) { if (uid !== this.uid) { this.uid = uid; this.rec = null; this.mira = 0; this.seguidos = 0; this._prev = true; } }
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
    this.cd -= dt; this.kickT = (this.kickT ?? 9) + dt;
    if (this.pos && (this.pos.t += dt) >= this.pos.dur) this.pos = null;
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
    if (!inp.attack) this.seguidos = Math.max(0, this.seguidos - dt * 8);
    const quer = s.modo === 'auto' ? inp.attack : pressed;
    if (quer && this.cd <= 0 && !this.rec && !trocando) {
      if (e.a.n <= 0) {
        this.cd = 0.3; this.contagem.vazia++; this.g.audio.empty();
        if (this.reserva(e) > 0 || e.a.m !== e.a.t) this.recarregar(); else this.g.toast('Sem munição ' + (CALIBRES[s.calibre]?.nome || ''), 1.4);
      } else this._disparar(e, s, cam);
    }
    if (this.destT > 0) { this.destT -= dt; if (this.destT <= 0) this._aplicarDestruicao(); }
  }

  _mirar(dt, quer, s) {
    const tm = s ? Math.max(0.08, s.tempoMira) : 0.2;
    this.mira = Math.max(0, Math.min(1, this.mira + (quer ? dt / tm : -dt / (tm * 0.7))));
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
    if (s.modo === 'dupla' && e.a.n % 2 === 1) this.cd = 0.12; // cano duplo: o 2º tiro sai logo
    const movendo = P.moving, correndo = P.running, mirando = this.mira > 0.7;
    const disp = this.semDispersao ? 0 : dispersaoAtual(s, { mirando, movendo, correndo, tirosSeguidos: Math.floor(this.seguidos) }); // semDispersao: só testes
    this.seguidos += 1;
    _o.copy(cam.position); _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    if (!this.semDispersao) this._assistir(_f, s, mirando);
    _r.set(1, 0, 0).applyQuaternion(cam.quaternion); _u.set(0, 1, 0).applyQuaternion(cam.quaternion);
    const rel = { zumbis: 0, pecas: 0, materiais: [] };
    for (let k = 0; k < s.projeteis; k++) {
      // direção dentro do cone (disco uniforme, cone inteiro = disp graus)
      const a = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * Math.tan(disp * 0.5 * D2R);
      _d.copy(_f).addScaledVector(_r, Math.cos(a) * rr).addScaledVector(_u, Math.sin(a) * rr).normalize();
      this._projetil(_o, _d, s, rel);
    }
    this.contagem.projeteis += s.projeteis;
    if (s.modo !== 'auto') this._aplicarDestruicao(); else if (this.destT <= 0) this.destT = 0.15; // orçamento da destruição no automático (soma o dano, aplica a cada 0,15 s)
    // barulho atrai zumbis (mesmo evento de antes; raio = barulho da arma montada, silenciador reduz)
    G.noise(cam.position, s.barulho);
    G.audio.shot(Math.max(0.22, Math.min(1.4, s.barulho / 100)));
    // recuo: a mira sobe (e vai um pouco para o lado); mirando com coronha segura melhor
    const kr = (0.75 + 0.25 * Math.random()) * (1 - 0.35 * ss(this.mira));
    P.tPitch = Math.min(1.5, P.tPitch + s.recuo * D2R * kr); P.tYaw += (Math.random() - 0.5) * 2 * s.recuoLateral * D2R * kr;
    const mec = MECANISMO[armaDoItem(e.id)]; if ((mec === 'bomba' || mec === 'ferrolho') && e.a.n > 0) this.pos = { tipo: 'ciclar', t: -0.08, dur: Math.min(0.75, s.intervalo * 0.85) }; // bombada / ferrolho depois do tiro
    this.kickT = 0; this.kickRol = (Math.random() - 0.5) * 0.04; G.shake(Math.min(0.08, 0.006 * s.recuo));
    if (s.clarao > 0.05) { this.flash.visible = true; this.flashT = 0.05; this.flash.scale.setScalar(0.6 + 0.6 * s.clarao); this.flash.rotation.z = Math.random() * 3; }
    this.ultimoTiro = { disp, projeteis: s.projeteis, barulho: s.barulho, ...rel, t: G.time };
    G.invUI?.salvarDepois?.(); G.hudWeapon();
  }
  // ajuda de mira leve (como a pistola antiga tinha): zumbi num cone pequeno em volta do centro puxa a direção do tiro, antes da dispersão
  _assistir(f, s, mirando) {
    const Z = this.g.zombies; let best = null, ba = (this.g.mobile ? 0.05 : 0.025) * (mirando ? 0.5 : 1);
    for (const z of Z.list) { if (z.dead) continue;
      _v.set(z.x - _o.x, z.y + 1.3 - _o.y, z.z - _o.z); const d = _v.length(); if (d > s.alcanceMax) continue;
      const ang = _v.normalize().angleTo(f); if (ang < ba) { ba = ang; best = z; } }
    if (best) { const R = this.P.R; _v.set(best.x - _o.x, best.y + 1.3 - _o.y, best.z - _o.z); const d = _v.length(); _v.normalize();
      const h = this.g.rw.castRay(new R.Ray(_o, _v), d, true, undefined, undefined, this.P.col, undefined);
      const own = h && this.g.world.owner.get(h.collider.handle);
      if (!h || (own && own.type === 'zombie') || (h.timeOfImpact ?? h.toi) > d - 0.5) f.copy(_v); }
  }
  // um projétil: segue pelo raio pegando, em ordem, tudo o que atravessa (Rapier + zumbis sem corpo físico + peças sem colisor) e
  // aplica penetrar() da fase 1 com os materiais do caminho
  _projetil(o, dir, s, rel) {
    const G = this.g, W = G.world, R = this.P.R, rw = G.rw, max = Math.min(s.alcanceMax, 320);
    const excl = new Set(), pred = (c) => !excl.has(c.handle);
    const ray = new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: dir.x, y: dir.y, z: dir.z });
    // zumbis sem colisor (longe da física) e peças sem colisor (cortina, quadro…): testados à parte
    const extra = [];
    for (const z of G.zombies.list) { if (z.dead || z.col) continue; const t = cilindro(o, dir, z, max); if (t >= 0) extra.push({ t, own: { type: 'zombie', ref: z } }); }
    const rn = W.interiores?.raioNao?.(o, dir, max); if (rn) extra.push({ t: rn.t, own: rn.own, semColisor: true });
    extra.sort((a, b) => a.t - b.t);
    let poder = s.perf, fator = 1, dist0 = -1, n = 0, bateu = null;
    const base = (t) => danoNaDistancia(s, t);
    for (let guarda = 0; guarda < 8; guarda++) {
      const h = rw.castRay(ray, max, true, undefined, undefined, this.P.col, undefined, pred);
      const th = h ? (h.timeOfImpact ?? h.toi) : Infinity;
      let alvo;
      if (extra.length && extra[0].t < th) alvo = extra.shift();
      else if (h) { excl.add(h.collider.handle); const own = W.owner.get(h.collider.handle); alvo = { t: th, own: own || { type: 'landmark' }, col: h.collider }; }
      else break;
      if (SEM_CUSTO.has(alvo.own.type)) continue;
      const mat = this._material(alvo.own, o, dir, alvo.t);
      if (!mat) continue;
      const M = MATERIAIS_BALA[mat]; const pt = _p.copy(o).addScaledVector(dir, alvo.t).clone();
      if (dist0 < 0) dist0 = alvo.t;
      const atravessa = poder >= M.resist;
      this._acertar(alvo, mat, pt, dir, s, mat === 'zumbi' ? base(alvo.t) * fator : s.destruicao * fator, rel);
      rel.materiais.push(mat); n++; bateu = pt;
      if (!atravessa) break;
      this.contagem.atravessou++;
      poder -= M.resist; fator *= Math.max(0, 1 - M.perda * s.perdaMaterial);
      if (fator <= 0.01 || n >= 6) break;
    }
    if (!bateu && Math.random() < 0.0) G.fx.burst(o, 1, 0xaaaaaa, 1, 0.1);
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
      case 'car': case 'posteRua': return 'metal';
      default: return 'concreto'; // praça, marcos, sobras: param a bala
    }
  }
  _acertar(alvo, mat, pt, dir, s, valor, rel) {
    const G = this.g, W = G.world, own = alvo.own, ref = own.ref, F = s.forca;
    if (own.type === 'zombie') {
      const cabeca = pt.y > ref.y + 1.5; const dano = valor * (cabeca ? s.multCabeca : 1);
      G.zombies.damage(ref, dano, dir, F, pt); this.contagem.acertosZumbi++; rel.zumbis++; G.hitMarker(); return;
    }
    rel.pecas++; this.contagem.acertosPeca++;
    G.fx.burst(pt, 3, mat === 'madeira' ? 0x8c6a45 : mat === 'metal' ? 0xd0d0c0 : 0xbbb5a8, 2, 0.15);
    if (own.type === 'corpse' || own.type === 'debris') {
      const b = alvo.col && alvo.col.parent(); if (b) { const m = b.mass(); b.applyImpulseAtPoint({ x: dir.x * F * m * 0.3, y: 0.3 * F * m * 0.3, z: dir.z * F * m * 0.3 }, pt, true); } return;
    }
    if (['chunk', 'sub', 'door', 'divisoria', 'escada', 'movel', 'quintal', 'muroq', 'tree', 'table', 'posteRua', 'praca', 'marco', 'car', 'crate'].includes(own.type)) {
      // soma no orçamento (por peça); aplicado de uma vez pelo _aplicarDestruicao
      const k = own.type === 'movel' ? 'm' + ref.b + ':' + ref.k : ref; const q = this.dest.get(k);
      if (q) { q.v += valor; q.pt.copy(pt); } else this.dest.set(k, { own, v: valor, pt: pt.clone(), dir: dir.clone(), F, semColisor: alvo.semColisor });
    }
  }
  _aplicarDestruicao() {
    const G = this.g, W = G.world, A = G.audio;
    for (const q of this.dest.values()) { const { own, v, pt, dir, F } = q, ref = own.ref;
      try {
        switch (own.type) {
          case 'tree': W.hitTree(ref, v, dir, F); break;
          case 'crate': W.breakCrate(ref); break;
          case 'car': W.hitCar(ref, pt, dir, F, true, v); break;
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
  recarregar() {
    const e = this.entrada(); if (!e || this.rec || this.P.dead) return false;
    const id = armaDoItem(e.id), a = e.a, sNovo = statusFinal(id, { ...a.cfg, municao: a.m }), item = itemMunicao(e.id, a.m), tem = this.inv.count(item);
    if (a.m === a.t && a.n >= sNovo.capacidade) { this.g.toast('Arma carregada', 1); return false; }
    if (tem <= 0 && a.m === a.t) { this.g.toast('Sem ' + ITEMS[item].name, 1.4); return false; }
    this.mira = 0;
    if (sNovo.recargaPorCartucho > 0) {
      // bala a bala: trocou o tipo → tira as balas do tipo antigo primeiro (voltam para a mochila)
      if (a.t !== a.m && a.n > 0) { this._devolver(itemMunicao(e.id, a.t), a.n); a.n = 0; }
      a.t = a.m; this.rec = { tipo: 'cartucho', t: -sNovo.recargaInicio, passo: sNovo.recargaPorCartucho, ini: sNovo.recargaInicio };
      this._contaAnim('cartucho'); this.pos = null; // armas-v2.1: a animação é da arma (armas_anim.js), as mãos seguem
    } else {
      const dur = tempoRecarga(sNovo, a.t === a.m ? a.n : 0, 1);
      this.rec = { tipo: 'pente', t: 0, dur }; this.pos = null;
      this._contaAnim('recarregar');
    }
    this.contagem.recargas++; this.g.hudWeapon(); return true;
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
      a.n = res.estado.carregado; a.t = res.estado.tipo; this.contagem.balasRecarregadas += res.colocados;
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
  // armas-v2.1: fim da bala a bala: fecha a arma (bombada na escopeta, tambor, canos, ferrolho)
  _fechar(e) { const mec = MECANISMO[armaDoItem(e.id)]; this.pos = { tipo: 'fechar', t: 0, dur: mec === 'bomba' ? 0.7 : mec === 'ferrolho' ? 0.6 : 0.5 }; }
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
    if (enc.boca) { this.flash.position.copy(enc.boca.position).add(m.grupo.position); this.flash.position.z -= 0.03; }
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
    if (mt && k > 0) { const v = mt.visada, oz = (OLHO[cls] || 0.2) + (mt.miraAc === 'luneta_4x' ? 0.12 : 0);
      p.lerp(_hv2.set(-v.x + bobX * 0.15, -v.y - bobY * 0.15, -oz - v.z), k); q.slerp(_hq.identity(), k); }
    // tiro: coice curto (para trás e cano para cima), volta suave (kickEnv)
    const curta = !LONGA(cls);
    if (kk > 0) { p.z += (curta ? 0.04 : 0.05) * kk * (1 - 0.5 * k); p.y += 0.006 * kk; _hq.setFromAxisAngle(_hv3.set(1, 0, 0), (curta ? 0.22 : 0.06) * kk * (1 - 0.6 * k) + (this.kickRol || 0) * kk); q.premultiply(_hq); }
    // guardar/sacar (maos.baixa) e animações da arma (recarga, ferrolho, bomba…): deslocamento + giro no espaço da câmera
    const b = M ? M.baixa : 0;
    if (b > 0) { p.x += 0.05 * b; p.y -= 0.3 * b; p.z += 0.09 * b; _hq.setFromEuler(_he.set(-0.85 * b, -0.2 * b, -0.35 * b, 'XYZ')); q.premultiply(_hq); }
    if (this.dbg) { p.x += this.dbg[0] || 0; p.y += this.dbg[1] || 0; p.z += this.dbg[2] || 0; _hq.setFromEuler(_he.set(this.dbg[3] || 0, this.dbg[4] || 0, this.dbg[5] || 0, 'XYZ')); q.premultiply(_hq); } // ajuste/fotos de teste
    // armas-v2.1: animação da arma (recarga, bombada, ferrolho…): inclina a arma, move as peças e diz onde as mãos vão (maos.fogoMaos)
    this.anim.quadro(this, mt, mt ? this._estadoAnim(mt) : null, p, q, M, this.raiz);
    if (M) M.fogoMaos = this.anim.saida;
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
  // coice: sobe em 25 ms e volta em ~0,25 s (exponencial); kick = 1 no tiro
  kickEnv() { const t = this.kickT ?? 9; return t < 0.025 ? t / 0.025 : Math.exp(-(t - 0.025) * 13); }
  estado() {
    const e = this.entrada(), s = e && this.status(e);
    return { uid: this.uid, item: e ? e.id : null, arma: e ? armaDoItem(e.id) : null, n: e ? e.a.n : 0, cap: s ? s.capacidade : 0, t: e ? e.a.t : null, m: e ? e.a.m : null,
      cfg: e ? { ...e.a.cfg } : null, reserva: e ? this.reserva(e) : 0, mira: +this.mira.toFixed(3), zoom: +this.zoomAtual.toFixed(3), recarregando: this.rec ? this.rec.tipo : null,
      modelo: this.mont ? this.mont.key : null, tri: this.mont ? this.mont.triangulos : 0, malhas: this.mont ? this.mont.malhas : 0, erro: this.erro,
      pedidos: [...this.modelos.pedidos], carregados: [...this.modelos.cache.keys()], contagem: { ...this.contagem }, ultimoTiro: this.ultimoTiro };
  }
}

// raio × cilindro vertical do zumbi (raio 0,4 m, dos pés a 1,85 m): distância ou -1
function cilindro(o, d, z, max) {
  const dx = d.x, dz = d.z, a = dx * dx + dz * dz; if (a < 1e-8) return -1;
  const ox = o.x - z.x, oz = o.z - z.z, b = 2 * (ox * dx + oz * dz), c = ox * ox + oz * oz - 0.16, D = b * b - 4 * a * c; if (D < 0) return -1;
  const t = (-b - Math.sqrt(D)) / (2 * a); if (t < 0 || t > max) return -1;
  const y = o.y + d.y * t; return y >= z.y && y <= z.y + 1.85 ? t : -1;
}
