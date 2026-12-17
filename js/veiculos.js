// veiculos-v1 — carros dirigíveis (etapa 1). Junta: dados/regras (veiculos_dados.js), física do Rapier (veiculos_fisica.js), modelo
// (veiculos_modelo.js, peças do carro-base) e a tela de dirigir (veiculos_ui.js). Ganchos pequenos em main/player/interact/invui/world/maos.
//
// - Alguns carros do mapa (map.cars) viram USÁVEIS (1 por quadra de 150 m no máx., determinístico); o resto continua como estava.
//   O carro do mapa sai (world.retirarCarro) e o dirigível entra no mesmo lugar.
// - USAR perto do carro: porta = entrar (ou trancado → gazua/quebrar vidro), traseira = porta-malas (contêiner salvo, mesma tela do baú),
//   frente = consertar motor/trocar bateria, tanque (lado direito atrás) = abastecer, roda furada = trocar pneu.
// - Dentro: 1ª pessoa no banco do motorista com as mãos no volante (mesmas mãos do jogo); C troca para 3ª pessoa.
//   Celular: o volante 3D do carro é o controle (encosta o dedo nele e gira); pedais à direita (acelerar / freio-ré); SAIR, BUZINA, CÂMERA.
//   PC: W/S acelera/freia-ré, A/D volante, Espaço freio de mão, H buzina, C câmera, E sai; arrastar o volante com o mouse (cursor livre).
// - Batidas tiram condição (fumaça abaixo de 35%, para em 0); atropelar zumbi dá dano nele e um pouco no carro; gasolina gasta;
//   motor e buzina fazem barulho (game.noise: os zumbis vêm). Som do motor e buzina feitos na hora (Web Audio).
// - Save: junto do inventário (pz_inv_v1, mesmo registro e mesma transação): posição, estado e porta-malas de cada carro.
import { RUIDO } from './zumbi_sentidos.js'; // zumbis-v1
import * as THREE from 'three';
import { ItemContainer } from './inventory.js';
import { escolherCarros, perto, estadoInicial, estadoApoc, portaMalasInicial, portaLuvasInicial, motivoNaoLiga, consumo, danoBatida, fatorCondicao, fumaca, reparosPossiveis,
  aplicarReparo, salvarEstado, carregarEstado, TEMPO_REPARO, PORTA_MALAS, PORTA_LUVAS, VEL_MAX, TANQUE } from './veiculos_dados.js';
import { criarCarro, controlar, velocidades, GEO } from './veiculos_fisica.js';
import { montarCarro, liberarCarro, geometriasCarro, CORES, OLHO, VOLANTE, PONTOS, RODAS, materiaisCarro, giroVolanteZ } from './veiculos_modelo.js';
import { CabineViva } from './veiculos_cabine.js';
import { Radio } from './veiculos_radio.js';
import { AcoesCabine } from './veiculos_acoes.js';
import { VeiculosUI } from './veiculos_ui.js';

const R_MODELO = 140, R_SOLTA = 210, R_DETALHE = 28, R_DETALHE_SAI = 32; // streaming-v1: solta mais longe (voltar não remonta) e histerese no detalhe
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const _p0 = new THREE.Vector3(), _pc = new THREE.Vector3(), _qc = new THREE.Quaternion();
const VOLTAS = 1.5 * Math.PI * 2; // ±1,5 volta do volante = esterço máximo

// adaptador da gazua: abrirTrancado(alvo, { dificuldade, onOk, onFalha, forcar }) da sobrevivência (sobrevivencia-v1, fecf071). Sem ela: stub.
import { apiGazua, dificuldadeGazua, MSG_FALHA } from './veiculos_gazua.js';
export { apiGazua };

export class Veiculos {
  constructor(game) {
    this.g = game; const W = game.world, map = W.map, R = game.player.R, rw = game.rw;
    this.R = R; this.rw = rw; this.level = game.Q.level;
    this.debug = /veic=teste/.test(location.search) || /veicteste/.test(location.hash);
    this.lista = []; this.porId = new Map(); this.atual = null; this.camModo = 0; // 0 = 1ª pessoa, 1 = 3ª pessoa
    this.vol = { a: 0, pego: false, alvo: 0 }; // ângulo do volante (rad, + = esquerda)
    this.ctl = { acel: 0, re: 0, mao: false };
    this.reparo = null; this.trans = null; this.est = { batidas: 0, atropelos: 0, travas: 0, litros: 0, buzinas: 0, ruidos: 0, passos: 0, maxV: 0 };
    this.excluir = new Set(((game.praca && game.praca.taxiCars) || []).map(c => c.i)); // táxis da praça ficam como estão
    const idx = escolherCarros(map.cars, map.spawn, { excluir: this.excluir }), pi = this.pi = perto(map.cars, map.spawn, this.excluir);
    this._montando = true; this.salvos = new Map(); this.apocT = 0; // salvos: registros do save (carros da camada apocalipse entram depois, quando ela gera a carcaça)
    for (const i of idx) {
      const c = map.cars[i]; W.retirarCarro(i);
      this._novo({ base: [c[0], c[1], c[2]], cor: CORES[(c[3] | 0) % CORES.length], seed: i, ini: () => estadoInicial(i, c, i === pi), y: 0 });
    }
    this._montando = false;
    this.ui = new VeiculosUI(this, game.mobile);
    geometriasCarro(); // carro-interior-v1: monta a geometria única dos carros no carregamento (não no 1º quadro em que um carro aparece)
    this._mats = materiaisCarro(this.level); this.cab = new CabineViva(this); this.radio = new Radio(this); this.acoes = new AcoesCabine(this); this.raizBraco = { x: 0.24, y: 0.68, z: -0.13 }; // raiz virtual dos braços (espaço do carro), ver maos()
    // carro-interior-v1: painel vivo, rádio e ações com a mão
    this.freioPuxado = true; this.farois = false;
    this._audio = null;
  }
  get dirigindo() { return !!this.atual; }
  // um carro usável: base = [x, z, ry] (lugar inicial), ini() = estado inicial, seed = sorteio do porta-malas
  _novo(o) {
    const W = this.g.world, s = o.ini(), game = this.g;
    const v = { s, i: o.seed, base: o.base, ini: o.ini, y0: o.y || 0, apoc: o.apoc || null, cor: o.cor, f: null, obj: null, det: false, mala: new ItemContainer('mala-' + s.id, PORTA_MALAS), luvas: new ItemContainer('luvas-' + s.id, PORTA_LUVAS), ligado: false,
      abre: { porta_de: 0, porta_dd: 0, porta_te: 0, porta_td: 0, tampa_mala: 0, porta_luvas: 0, pala_e: 0, pala_d: 0 }, jan: [0, 0, 0, 0], janAlvo: [0, 0, 0, 0], partida: false, alvoAbre: {}, prev: { p: new THREE.Vector3(), q: new THREE.Quaternion() }, cur: { p: new THREE.Vector3(), q: new THREE.Quaternion() },
      vAnt: 0, zCd: new WeakMap(), fumT: 0, ruidoT: 0 };
    v.f = criarCarro(this.R, this.rw, { x: o.base[0], y: v.y0, z: o.base[1], ry: o.base[2] }); v.f.body.sleep();
    for (const col of [v.f.c1, v.f.c2]) W.owner.set(col.handle, { type: 'veiculo', ref: v });
    for (const C of [v.mala, v.luvas]) C.onChange(() => { const U = game.invUI; if (U && !U.loading && !this._montando) { U.save(); if (U.chest && U.chest.veiculo === v) U.render(); } });
    this.lista.push(v); this.porId.set(s.id, v);
    this._aplica(v, this.salvos.get(s.id));
    return v;
  }
  // estado inicial + registro salvo (se houver) → pose, estado e porta-malas
  _aplica(v, sv) {
    Object.assign(v.s, v.ini());
    const pose = sv ? carregarEstado(v.s, sv, this.g.world.map.size) : null, b = v.f.body, [x, z, ry] = v.base;
    v.ligado = false; for (const k in v.abre) { v.abre[k] = 0; v.alvoAbre[k] = 0; }
    if (pose) { b.setTranslation({ x: pose.x, y: pose.y, z: pose.z }, true); b.setRotation({ x: pose.q[0], y: pose.q[1], z: pose.q[2], w: pose.q[3] }, true); }
    else { b.setTranslation({ x, y: v.y0, z }, true); b.setRotation({ x: 0, y: Math.sin(ry / 2), z: 0, w: Math.cos(ry / 2) }, true); }
    b.setLinvel({ x: 0, y: 0, z: 0 }, true); b.setAngvel({ x: 0, y: 0, z: 0 }, true); b.sleep();
    if (sv && sv.mala) v.mala.load(sv.mala); else { v.mala.slots.fill(null); for (const [id, q] of portaMalasInicial(v.i)) v.mala.add(id, q); }
    v.mala.overflow = [];
    if (sv && sv.luvas) v.luvas.load(sv.luvas); else { v.luvas.slots.fill(null); for (const [id, q] of portaLuvasInicial(v.i)) v.luvas.add(id, q); } v.luvas.overflow = [];
    this._pose(v, true); if (v.obj) this._atualizaObj(v, 1);
  }
  // camada apocalipse (apocalipse-v1): carcaça inteira (dano 0) ou enferrujada de pneu murcho (dano 4) vira carro usável. A camada gera
  // por setor, então a troca acontece quando a carcaça aparece (ocultarCarro tira a carcaça e o colisor; o dirigível entra no lugar).
  _adotarApoc() {
    const A = this.g.apoc; if (!A || !A.listaCarros) return;
    let L; try { L = A.listaCarros(false); } catch (e) { return; }
    for (const c of L) {
      if (c.dano !== 0 && c.dano !== 4) continue; const id = 'a' + c.id; if (this.porId.has(id)) continue;
      A.ocultarCarro(c.id, true);
      const seed = hashTxt(c.id), cor = Array.isArray(c.cor) ? new THREE.Color(c.cor[0], c.cor[1], c.cor[2]).getHex() : CORES[seed % CORES.length];
      this._novo({ base: [c.x, c.z, c.ry], cor, seed, y: 0, apoc: c.id, ini: () => estadoApoc(id, seed, c.dano) });
      this.est.apoc = (this.est.apoc || 0) + 1;
    }
  }

  // ------------------------------------------------------------------ save / load (chamados pelo invui, dentro da mesma transação)
  toJSON() {
    const out = this.lista.map(v => { const t = v.f.body.translation(), r = v.f.body.rotation();
      return { ...salvarEstado(v.s, { x: t.x, y: t.y, z: t.z, q: [r.x, r.y, r.z, r.w] }), mala: v.mala.toJSON(), luvas: v.luvas.toJSON() }; });
    for (const [id, c] of this.salvos) if (!this.porId.has(id)) out.push(c); // carro da camada apocalipse ainda não gerado: o registro continua
    return { v: 1, carros: out };
  }
  load(o) {
    if (this.atual) this._sairJa(true);
    const salvos = this.salvos = new Map(); if (o && o.v === 1 && Array.isArray(o.carros)) for (const c of o.carros) if (c && typeof c.id === 'string') salvos.set(c.id, c);
    for (const v of this.lista) this._aplica(v, salvos.get(v.s.id));
  }

  // ------------------------------------------------------------------ passo de física (antes de cada rw.step; main.js)
  passo(h) {
    const P = this.g.player, A = this.atual;
    for (const v of this.lista) {
      const b = v.f.body;
      if (v !== A && b.isSleeping()) continue;
      v.prev.p.copy(v.cur.p); v.prev.q.copy(v.cur.q);
      const k = { motor: v === A && v.ligado, forca: fatorCondicao(v.s), pneu: v.s.pneu, travado: v === A && P.hold };
      const c = v === A && !this.reparo ? { acel: this.ctl.acel, re: this.ctl.re, mao: this.ctl.mao, volante: this.vol.a / VOLTAS } : { mao: true };
      const vf = controlar(v.f, c, k, h, this.R);
      if (v === A) {
        this.est.passos++; if (k.travado) this.est.travas++;
        this.est.maxV = Math.max(this.est.maxV, Math.abs(vf));
        // gasolina
        if (v.ligado) { const l = consumo(c.acel || c.re, vf) * h; v.s.combustivel = Math.max(0, v.s.combustivel - l); this.est.litros += l;
          if (v.s.combustivel <= 0) { v.ligado = false; this.g.toast('Acabou a gasolina.', 2.5); this._somMotor(false); } }
      }
      // batida: queda brusca de velocidade (só carro em uso ou andando rápido)
      // (queda nos últimos 0,13 s: o choque com parede/carro pode levar alguns passos para frear o corpo)
      const H = v.hist || (v.hist = new Float32Array(8)), av = Math.abs(vf); let mx = av; for (let j = 0; j < 8; j++) mx = Math.max(mx, H[j]);
      H[(v.hi = ((v.hi || 0) + 1) & 7)] = av; v.vAnt = av;
      const dv = mx - av;
      if (v.semBatida > 0) { v.semBatida--; H.fill(av); } // logo depois de atropelar: a freada do corpo do zumbi não conta como batida
      else if (dv > 3 && this._ultimoAtropelo !== v && !this._corpoPerto(v)) { const d = danoBatida(dv); if (d > 0) { this._dano(v, d, 'batida'); H.fill(av); } }
      else if (dv > 3) H.fill(av);
      this._ultimoAtropelo = null;
      if (Math.abs(vf) > 2.2) this._atropela(v, vf);
    }
  }
  passoJogador(P) { // no lugar do controlador de personagem (player.step): o corpo do jogador vai junto do banco
    const v = this.atual; this._pose(v); const p = _v.copy(OLHO).applyQuaternion(v.cur.q).add(v.cur.p);
    const np = { x: p.x, y: Math.max(0.86, p.y - 0.3), z: p.z };
    P.body.setNextKinematicTranslation(np); P.pos.set(p.x, v.cur.p.y + 0.05, p.z); P._prev.copy(P._cur); P._cur.set(np.x, np.y, np.z);
    P.vy = 0; P.grounded = true;
  }
  _pose(v, tudo) { const t = v.f.body.translation(), r = v.f.body.rotation(); v.cur.p.set(t.x, t.y, t.z); v.cur.q.set(r.x, r.y, r.z, r.w); if (tudo) { v.prev.p.copy(v.cur.p); v.prev.q.copy(v.cur.q); } }

  _dano(v, d, por) {
    if (d <= 0) return; const antes = v.s.condicao; const E = this.est.danoPor || (this.est.danoPor = {}); E[por] = +((E[por] || 0) + d).toFixed(2); v.s.condicao = Math.max(0, v.s.condicao - d); v.s.mexido = true;
    if (por === 'batida') { this.est.batidas++; this.g.audio.metal?.(v.cur.p); if (v === this.atual) this.g.shake(Math.min(0.5, d / 60)); this.g.noise(v.cur.p, RUIDO.batidaCarro, { jogador: v === this.atual }); }
    if (antes > 0 && v.s.condicao <= 0) { v.ligado = false; if (v === this.atual) { this.g.toast('O motor morreu. O carro quebrou.', 3); this._somMotor(false); } }
  }
  // corpo de zumbi atropelado há pouco (< 3 s) ainda encostado no carro: o carro passa por cima/empurra, não é batida
  _corpoPerto(v) {
    const L = v.atrop; if (!L || !L.length) return false; const t = this.g.time, p = v.cur.p;
    while (L.length && L[0].t < t - 3) L.shift();
    for (const a of L) { const b = a.z.body; if (!b) continue; let q; try { q = b.translation(); } catch { continue; } if (Math.hypot(q.x - p.x, q.z - p.z) < 4.2) return true; }
    return false;
  }
  // zumbi na frente/lado do carro andando: dano conforme a velocidade; o carro perde um pouco
  _atropela(v, vf) {
    const Z = this.g.zombies; if (!Z) return; const p = v.cur.p, inv = _q2.copy(v.cur.q).invert(), vel = Math.abs(vf), t = this.g.time;
    for (const z of Z.list) {
      if (z.dead || !z.body) continue; const zp = z.body.translation();
      if (Math.abs(zp.x - p.x) > 3.4 || Math.abs(zp.z - p.z) > 3.4) continue;
      const l = _v2.set(zp.x - p.x, zp.y - p.y, zp.z - p.z).applyQuaternion(inv);
      // pega um pouco ANTES do contato (o corpo do zumbi morto nasce onde ele estava: dentro do carro ele trava o carro de uma vez)
      const fr = 2.45 + Math.min(1.2, vel * 0.08); if (Math.abs(l.x) > 1.15 || (vf > 0 ? (l.z > fr || l.z < -2.45) : (l.z < -fr || l.z > 2.45)) || l.y > 2) continue;
      if ((v.zCd.get(z) || -9) > t - 0.6) continue; v.zCd.set(z, t);
      const dir = _v.set(0, 0, Math.sign(vf)).applyQuaternion(v.cur.q); dir.x += (l.x > 0 ? 0.5 : -0.5) * Math.sign(vf) * 0; dir.normalize();
      Z.damage(z, vel * 15, dir.clone(), Math.min(12, vel * 0.8), new THREE.Vector3(zp.x, zp.y + 0.6, zp.z));
      this.est.atropelos++; this._ultimoAtropelo = v; v.semBatida = 40; (v.atrop || (v.atrop = [])).push({ z, t });
      this._dano(v, 0.6 + vel * 0.12, 'zumbi'); this.g.audio.hit?.(_v.set(zp.x, zp.y + 0.5, zp.z));
      if (v === this.atual) this.g.shake(0.08);
    }
  }
  // dano que o motorista leva dentro do carro (zumbi batendo na porta): o carro segura a maior parte
  absorver(dmg) { const v = this.atual; if (!v) return dmg; this._dano(v, dmg * 0.25, 'zumbi'); return v.s.vidro ? dmg * 0.6 : dmg * 0.25; }

  // ------------------------------------------------------------------ por quadro (main.js, depois da física)
  antes(dt) { if (this.atual) this.controlesQuadro(dt); }
  quadro(dt) {
    if (!this._aquecido) this._aquecer();
    const g = this.g, cam = g.camera.position;
    for (const v of this.lista) {
      const d = Math.hypot(v.cur.p.x - cam.x, v.cur.p.z - cam.z);
      if (!v.obj && d < R_MODELO) { v.obj = montarCarro(v.cor, this.level); g.scene.add(v.obj); this._vidro(v); if (this.esconder && this.esconder.has(v)) v.obj.visible = false; } // integracao-7: escondido pela cena de abertura
      else if (v.obj && d > R_SOLTA && v !== this.atual) { g.scene.remove(v.obj); liberarCarro(v.obj); v.obj = null; continue; }
      if (!v.obj) continue;
      const det = v === this.atual || d < (v.det ? R_DETALHE_SAI : R_DETALHE) || Object.values(v.abre).some(x => x > 0.001); v.det = det;
      v.obj.userData.det.visible = det; v.obj.userData.lod.visible = !det;
      if (v !== this.atual) this._atualizaObj(v, 1, dt); // o carro em uso é posto em camera() (mesmo alfa da câmera)
      // fumaça (carro batido)
      const fm = fumaca(v.s); if (fm > 0 && d < 70) { v.fumT -= dt * (0.8 + fm * 4); if (v.fumT <= 0) { v.fumT = 1; g.fx.dust(_v.set(0, 1.0, 1.75).applyQuaternion(v.cur.q).add(v.cur.p), 1, fm >= 1 ? 0x2a2622 : 0x6a6660, 0.4); } }
    }
    const A = this.atual;
    if (A) {
      // barulho do motor (atrai zumbis) e som
      if (A.ligado) { A.ruidoT -= dt; if (A.ruidoT <= 0) { A.ruidoT = 1.2; const vel = Math.abs(velocidades(A.f).frente); g.noise(A.cur.p, Math.min(RUIDO.motorMax, RUIDO.motorParado + vel * RUIDO.motorPorMs) * (1 + 0.4 * this.janelaAberta()), { jogador: true }); this.est.ruidos++; } } // zumbis-v1 (raio com teto) × carro-interior (vidro aberto = mais barulho)
      // vidros: sobem/descem devagar (~0,7 s); o vidro do carro em uso usa o material com as janelas (deslocamento no sombreador)
      for (let i = 0; i < 4; i++) A.jan[i] += Math.max(-dt * 1.4, Math.min(dt * 1.4, A.janAlvo[i] - A.jan[i]));
      if (A.obj) { const Mv = this._mats; A.obj.userData.nos.vidros.material = A.s.vidro ? Mv.vidroQuebrado : Mv.vidroDir; Mv.vidroDir.userData.jan.set(...A.jan); }
      this._somMotorAtualiza(A);
      this.cab.quadro(dt, A, velocidades(A.f).frente); this.radio.quadro(dt);
    }
    this._reparoQuadro(dt);
    if ((this.apocT -= dt) <= 0) { this.apocT = 1.5; this._adotarApoc(); }
    this.ui.quadro(dt);
  }
  _atualizaObj(v, alfa, dt = 0) {
    const o = v.obj; if (!o) return;
    if (alfa < 1) { o.position.lerpVectors(v.prev.p, v.cur.p, alfa); o.quaternion.slerpQuaternions(v.prev.q, v.cur.q, alfa); }
    else { o.position.copy(v.cur.p); o.quaternion.copy(v.cur.q); }
    const N = o.userData.nos;
    // portas e tampa (abrem/fecham suave)
    for (const k in v.abre) { const a = v.alvoAbre[k] || 0; v.abre[k] += (a - v.abre[k]) * Math.min(1, (dt || 0.016) * 7);
      const n = N[k]; if (!n) continue; const x = v.abre[k];
      if (k === 'tampa_mala') n.rotation.x = 1.15 * x; else if (k === 'porta_luvas') n.rotation.x = -1.15 * x; else if (k.startsWith('pala')) n.rotation.x = -1.5 * x;
      else n.rotation.y = (k.endsWith('e') ? -1 : 1) * 1.1 * x; } // portas: esquerda −a, direita +a; tampa +a; porta-luvas abre para o motorista; quebra-sol abaixa
    // rodas: esterço, giro e suspensão
    const vc = v.f.vc;
    RODAS.forEach((n, i) => { const no = N[n]; if (!no) return; const sl = vc.wheelSuspensionLength(i);
      no.position.y = GEO.yCon - (sl == null ? GEO.curso : sl);
      no.userData.giro.rotation.y = i < 2 ? v.f.dir : 0; no.userData.rola.rotation.x = v.f.rodaGiro[i] || 0;
      no.userData.rola.scale.y = v.s.pneu === i ? 0.82 : 1; });
    if (N.volante) N.volante.userData.giro.rotation.z = giroVolanteZ(v === this.atual ? this.vol.a : 0);
    if (N.farol_bt && v === this.atual && !this.acoes.ocupado) N.farol_bt.children[0].rotation.z = this.farois ? -0.7 : 0;
    o.updateMatrixWorld();
  }
  // integracao-5: o sombreador do carro (lataria, vidro, vidro quebrado) nascia no 1º quadro em que um carro aparecia — no teste do 1º tiro
  // (maos-v29) isso caía no quadro do tiro: 4,3–5,5 s parado no Redmi simulado. Agora é compilado no 1º quadro do jogo (como armas_jogo.aquecer):
  // uma malha por material numa cena provisória, com as luzes e a névoa da cena do jogo (targetScene), sem desenhar nada.
  _aquecer() {
    const g = this.g, r = g.renderer; this._aquecido = true; if (!r || !r.compile || !g.scene || !g.camera) return;
    const tmp = new THREE.Scene(), geo = new THREE.BoxGeometry(0.1, 0.1, 0.1);
    try { for (const m of Object.values(materiaisCarro(this.level))) tmp.add(new THREE.Mesh(geo, m));
      // integracao-6: também os sombreadores novos das outras branches — paredes do buraco (mineração), cacos da janela (parkour) e as
      // malhas instanciadas dos zumbis novos. Malhas instanciadas entram como estão (só listadas na cena provisória, sem mudar o .parent)
      if (g.mina && g.mina.mat) tmp.add(new THREE.Mesh(geo, g.mina.mat));
      const inst = [g.pk && g.pk.jan && g.pk.jan.mesh, ...Object.values((g.zombies && g.zombies.vis) || {}).filter(o => o && o.isMesh)].filter(Boolean);
      const n0 = tmp.children.length; for (const o of inst) tmp.children.push(o);
      try { r.compile(tmp, g.camera, g.scene); } finally { tmp.children.length = n0; } }
    catch (e) { console.warn('veículos: aquecer sombreadores falhou', e); }
    finally { tmp.clear(); geo.dispose(); }
  }
  _vidro(v) { const o = v.obj; if (!o) return; const M = materiaisCarro(this.level); const pv = o.getObjectByName('porta_de'); if (pv) pv.traverse(m => { if (m.isMesh && m.name.endsWith('vidro')) m.material = v.s.vidro ? M.vidroQuebrado : M.vidro; });
    o.userData.nos.vidros.material = v.s.vidro ? M.vidroQuebrado : M.vidro; }

  // ------------------------------------------------------------------ câmera (player.late chama no lugar da câmera a pé)
  camera(cam, alfa, dt) {
    const v = this.atual, P = this.g.player; if (!v) return;
    _p0.lerpVectors(v.prev.p, v.cur.p, Math.max(0, Math.min(1, alfa))); _qc.slerpQuaternions(v.prev.q, v.cur.q, Math.max(0, Math.min(1, alfa)));
    const tr = this.trans; let k = 1; if (tr) { tr.t += dt; k = Math.min(1, tr.t / tr.dur); k = k * k * (3 - 2 * k); }
    if (this.camModo === 1) {
      const yawC = this._yawCam ?? (this._yawCam = this._yaw(_qc)), alvoYaw = this._yaw(_qc);
      let d = alvoYaw - yawC; d = Math.atan2(Math.sin(d), Math.cos(d)); this._yawCam = yawC + d * Math.min(1, dt * 3);
      const yy = this._yawCam + (P.yaw || 0);
      _pc.set(_p0.x - Math.sin(yy) * 6.2, _p0.y + 2.6, _p0.z - Math.cos(yy) * 6.2);
      cam.position.copy(_pc); cam.lookAt(_p0.x + Math.sin(yy) * 2, _p0.y + 1.1, _p0.z + Math.cos(yy) * 2);
    } else {
      // 1ª pessoa: olho no banco; o olhar (P.yaw/P.pitch) é relativo ao carro; leve inclinação da cabeça na aceleração
      // carro-interior-v1: limites de quem está sentado — pescoço ±70° + tronco até ±30° (=±100°), olhar para baixo 49° (pescoço ~35° + olhos), para cima 26°
      const YM = 1.75, PB = -0.85, PC = 0.45; P.yaw = Math.max(-YM, Math.min(YM, P.yaw)); P.tYaw = Math.max(-YM, Math.min(YM, P.tYaw ?? P.yaw));
      P.pitch = Math.max(PB, Math.min(PC, P.pitch)); P.tPitch = Math.max(PB, Math.min(PC, P.tPitch ?? P.pitch));
      const vf = this._vfFiltro || 0, acc = this._accF || 0;
      _pc.copy(OLHO); _pc.z -= Math.max(-0.03, Math.min(0.03, acc * 0.006)); _pc.add(this.acoes.inclina); _pc.applyQuaternion(_qc).add(_p0); // inclina: a cabeça vai junto com o tronco (porta-luvas)
      _q.setFromEuler(_e.set(P.pitch, Math.PI + P.yaw, 0, 'YXZ')); _q2.copy(_qc).multiply(_q);
      cam.position.copy(_pc); cam.quaternion.copy(_q2); void vf;
    }
    if (tr && k < 1) { cam.position.lerpVectors(tr.p0, cam.position, k); cam.quaternion.slerpQuaternions(tr.q0, cam.quaternion, k); }
    else if (tr && tr.t >= tr.dur) { this.trans = null; tr.fim?.(); }
    cam.updateMatrixWorld(); this._atualizaObj(v, Math.max(0, Math.min(1, alfa)), dt); this.maos(cam, dt);
    // aceleração filtrada (cabeça)
    const vfa = velocidades(v.f).frente; this._accF = (this._accF || 0) * 0.9 + ((vfa - (this._vfAnt ?? vfa)) / Math.max(1e-3, dt)) * 0.1; this._vfAnt = vfa; this._vfFiltro = vfa;
    cam.updateMatrixWorld();
  }
  _yaw(q) { _v.set(0, 0, 1).applyQuaternion(q); return Math.atan2(_v.x, _v.z); }

  // mãos no volante (maos.js: pegadaExtra). Matriz do aro no espaço da câmera; as mãos acompanham o volante até ±45° e depois escorregam no aro
  maos(cam, dt = 0.016) {
    const v = this.atual, M = this.g.player.maos; if (!M) return;
    if (!v || this.camModo === 1 || (this.trans && this.trans.semMaos)) { M.pegadaExtra = null; this.acoes.quadro(dt, cam, null); return; }
    const o = v.obj; if (!o) { M.pegadaExtra = null; return; }
    const N = o.userData.nos.volante; N.updateMatrixWorld();
    const ang = Math.max(-0.8, Math.min(0.8, this.vol.a)); // além de ~45° as mãos escorregam no aro (cruzar os braços tapava a tela)
    _m.copy(N.matrixWorld).multiply(_mRot.makeRotationZ(giroVolanteZ(ang)));
    const X = this._pegX || (this._pegX = new THREE.Object3D()); X.matrixAutoUpdate = false;
    X.matrix.copy(cam.matrixWorldInverse).multiply(_m);
    // carro-interior-v1: "ombro" do braço da mão (maos.js). O braço do modelo é curto (~0,42 de alcance, feito para armas perto da câmera);
    // com o ombro de verdade (no banco, 0,6 m atrás do aro) o IK esticava tudo, puxava o ombro 30–40 cm para a frente e dobrava o pulso
    // (a "manga cinza" gigante). Então a raiz do braço fica ~37 cm abaixo/atrás de cada mão no aro, por fora dela — abaixo da borda da tela (o braço de
    // cima nunca aparece): o que se vê é antebraço e mão, o antebraço subindo para o aro (pulso quase reto). Peças longe: o tronco inclina (veiculos_acoes.js).
    const om = this._ombros || (this._ombros = { D: new THREE.Vector3(), E: new THREE.Vector3() }), ob = o.matrixWorld;
    const RB = this.raizBraco; om.D.set(VOLANTE.c.x - RB.x, RB.y, RB.z).applyMatrix4(ob).applyMatrix4(cam.matrixWorldInverse);
    om.E.set(VOLANTE.c.x + RB.x, RB.y, RB.z).applyMatrix4(ob).applyMatrix4(cam.matrixWorldInverse);
    M.pegadaExtra = { m: X, peg: PEG_VOLANTE, ombros: om };
    this.acoes.quadro(dt, cam, M.pegadaExtra); // ação da mão (chave, freio, porta-luvas…): mão fora do volante + mira
  }
  janelaAberta() { const v = this.atual; return v ? Math.max(...v.jan) : 0; }
  // ignição: gira a chave → motor de arranque (~0,9 s) → liga (ou não: sem bateria, sem gasolina, quebrado). Ligado → desliga.
  ignicao() {
    const v = this.atual, G = this.g; if (!v) return false;
    if (v.ligado) { v.ligado = false; this._somMotor(false); G.toast('Motor desligado.', 1.4); return true; }
    if (v.partida) return false;
    if (!v.s.bateria) { G.audio.ctx && G.audio.noise(0.05, 2400, 1, 0.12, 'bandpass'); G.toast(motivoNaoLiga(v.s) || 'Sem bateria.', 2.5); return false; } // clique seco: nada gira
    v.partida = true; this.est.partidas = (this.est.partidas || 0) + 1;
    for (let i = 0; i < 4; i++) setTimeout(() => G.audio.ctx && G.audio.noise(0.2, 160 + i * 12, 1, 0.22, 'lowpass', 0.02, 0.4), i * 210);
    setTimeout(() => { v.partida = false; if (this.atual !== v) return; const m = motivoNaoLiga(v.s);
      if (m) { G.toast(m, 3); return; } v.ligado = true; this._somMotor(true); G.toast('Motor ligado.', 1.6); }, 900);
    return true;
  }
  // teste/atalho: liga na hora (sem animação nem partida) — usado só pelos testes antigos de dirigir
  ligarJa() { const v = this.atual; if (!v) return false; const m = motivoNaoLiga(v.s); if (m) return false; v.ligado = true; this.freioPuxado = false; this._somMotor(true); return true; }
  buzinaMao() { if (!(this.camModo === 0 && this.acoes.fazer('buzina'))) this.buzina(); }
  // ------------------------------------------------------------------ peças da cabine que se tocam: toque direto = a ação com a mão (veiculos_acoes.js)
  alvoToque(x, y) { return this.acoes.alvoEm(x, y); }
  tocar(x, y) { const a = this.acoes.alvoEm(x, y); if (!a) return false; this.est.toques = (this.est.toques || 0) + 1; return this.acoes.fazer(a.tipo, a.sub); }
  portaLuvas(v, abrir, atraso = 0) {
    const ab = abrir ?? !v.alvoAbre.porta_luvas; v.alvoAbre.porta_luvas = ab ? 1 : 0; this.g.audio.wood?.(v.cur.p);
    if (ab) setTimeout(() => { if (this.atual !== v || !v.alvoAbre.porta_luvas) return; const U = this.g.invUI; U.openChest({ id: 'luvas-' + v.s.id, kind: 'porta_luvas', nome: 'Porta-luvas', dest: 'porta-luvas', veiculo: v, container: v.luvas, x: v.cur.p.x, y: v.cur.p.y, z: v.cur.p.z }); }, atraso * 1000);
    return true;
  }

  // ------------------------------------------------------------------ entrada (ui → controles do carro)
  controlesQuadro(dt) {
    const inp = this.g.input, k = inp.keys || {}, u = this.ui;
    let acel = Math.max(k.KeyW || k.ArrowUp ? 1 : 0, u.pedalAcel), re = Math.max(k.KeyS || k.ArrowDown ? 1 : 0, u.pedalRe);
    this.ctl.acel = acel; this.ctl.re = re; this.ctl.mao = !!k.Space || u.freioMao || this.freioPuxado;
    const v0 = this.atual; if (v0 && !v0.ligado && !v0.partida && (acel || re) && (this._dicaT = (this._dicaT || 0) - dt) <= 0) { this._dicaT = 4; this.g.toast(this.g.mobile ? 'Motor desligado: toque na chave (à direita do volante).' : 'Motor desligado: olhe para a chave e aperte F (ou I).', 2.5); }
    // volante: teclado gira o volante (A/D) com velocidade; dedo/mouse manda direto; solto = volta ao centro
    const tecl = (k.KeyA || k.ArrowLeft ? 1 : 0) - (k.KeyD || k.ArrowRight ? 1 : 0);
    if (this.vol.pego) { /* ângulo vem do toque (ui) */ }
    else if (tecl) this.vol.a = Math.max(-VOLTAS, Math.min(VOLTAS, this.vol.a + tecl * dt * 9));
    else if (u.volante3p !== null && u.volante3p !== undefined) this.vol.a = u.volante3p * VOLTAS;
    else { const vel = Math.abs(this._vfFiltro || 0); this.vol.a *= Math.exp(-dt * (2.2 + vel * 0.35)); if (Math.abs(this.vol.a) < 0.01) this.vol.a = 0; }
    if (inp.jump) inp.jump = false;
  }
  buzina() { const v = this.atual; if (!v) return; this.est.buzinas++; this.g.noise(v.cur.p, RUIDO.buzina, { jogador: true }); this._somBuzina(); }
  trocarCamera() { this.camModo = this.camModo ? 0 : 1; this._yawCam = undefined; const P = this.g.player; P.yaw = P.tYaw = 0; P.pitch = P.tPitch = this.camModo ? 0 : -0.06; this.ui.modo(); }

  // ------------------------------------------------------------------ alvo do USAR (interact.js)
  alvo(o, f) {
    if (this.atual || this.reparo) return null;
    const P = this.g.player, R = this.R;
    const hit = this.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: f.x, y: f.y, z: f.z }), 3.2, true, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, P.col);
    let v = null, ponto = null;
    if (hit) { const ow = this.g.world.owner.get(hit.collider.handle); if (ow && ow.type === 'veiculo') { v = ow.ref; const t = hit.timeOfImpact ?? hit.toi; ponto = _v.set(o.x + f.x * t, o.y + f.y * t, o.z + f.z * t); } }
    if (!v) return null;
    const l = _v2.copy(ponto).sub(v.cur.p).applyQuaternion(_q2.copy(v.cur.q).invert()); // ponto mirado no espaço do carro
    const s = v.s, onde = l.z < -1.75 ? 'mala' : l.z > 1.7 ? 'capo' : null;
    if (onde === 'mala') return s.trancado ? { kind: 'veiculo', v, acao: 'trancado', onde } : { kind: 'veiculo', v, acao: 'mala' };
    if (onde === 'capo') { const r = reparosPossiveis(s, this.g.invUI.inv).filter(x => x.onde === 'capo'); return { kind: 'veiculo', v, acao: 'capo', reparos: r }; }
    // roda furada mirada (perto do pneu)
    if (s.pneu >= 0) { const [wx, wz] = GEO.rodas[s.pneu]; if (Math.hypot(l.x - wx, l.z - wz) < 0.75 && l.y < 0.9) return { kind: 'veiculo', v, acao: 'roda', reparos: reparosPossiveis(s, this.g.invUI.inv).filter(x => x.onde === 'roda') }; }
    // tanque: lado direito (−x), atrás
    if (l.x < -0.6 && l.z < -0.6) return { kind: 'veiculo', v, acao: 'tanque', reparos: reparosPossiveis(s, this.g.invUI.inv).filter(x => x.onde === 'tanque') };
    return { kind: 'veiculo', v, acao: s.trancado ? 'trancado' : 'entrar', onde: 'porta' };
  }
  valido(t) { if (!t || !t.v || this.atual) return false; const c = this.g.camera.position; return Math.hypot(t.v.cur.p.x - c.x, t.v.cur.p.z - c.z) < 4.2; }
  rotulo(t) {
    const s = t.v.s, sub = (x) => `<span class="pm">${x}</span>`;
    const pill = (verb, x = '') => (this.g.mobile ? '' : '<kbd>E</kbd> ') + `<span class="pv">${verb}</span>${x ? ' ' + sub(x) : ''}`;
    const k = `v${s.id}|${t.acao}|${s.trancado}|${Math.round(s.condicao)}|${s.combustivel.toFixed(0)}|${s.bateria}|${s.pneu}|${t.v.mala.used()}`;
    if (t.acao === 'entrar') { const m = motivoNaoLiga(s); return { k, act: 'Entrar no carro', html: pill('Entrar', m ? 'carro · não liga' : `carro · ${s.combustivel.toFixed(0)} L`) }; }
    if (t.acao === 'trancado') return { k, act: 'Carro trancado', html: pill('Trancado', t.onde === 'mala' ? 'porta-malas' : 'gazua ou vidro') };
    if (t.acao === 'mala') return { k, act: 'Abrir porta-malas', html: pill('Abrir', `porta-malas · ${t.v.mala.usedCells()}/${t.v.mala.size}`) };
    const r = (t.reparos || []).find(x => x.ok) || (t.reparos || [])[0];
    if (t.acao === 'capo') { if (!r) return { k, act: 'Motor em ordem', html: pill('Motor', `${Math.round(s.condicao)}% · em ordem`) };
      return { k, act: r.rotulo, full: !r.ok, html: pill(r.rotulo, `${Math.round(s.condicao)}%${s.bateria ? '' : ' · sem bateria'}${r.ok ? '' : ' · falta item'}`) }; }
    if (t.acao === 'roda') return { k, act: 'Trocar pneu', full: !(r && r.ok), html: pill('Trocar pneu', r && r.ok ? 'furado' : 'falta pneu/ferramenta') };
    if (t.acao === 'tanque') return { k, act: 'Abastecer', full: !(r && r.ok), html: pill('Abastecer', `${s.combustivel.toFixed(0)}/${TANQUE} L${r && r.ok ? '' : ' · sem galão'}`) };
    return { k, act: '', html: '' };
  }
  usar(t) {
    const v = t.v, M = this.g.player.maos;
    if (t.acao === 'entrar') return this.entrar(v);
    if (t.acao === 'trancado') return this.ui.escolhaTrancado(v);
    if (t.acao === 'mala') { v.alvoAbre.tampa_mala = 1; const U = this.g.invUI;
      U.openChest({ id: 'mala-' + v.s.id, kind: 'porta_malas', nome: 'Porta-malas', veiculo: v, container: v.mala, x: v.cur.p.x, y: v.cur.p.y, z: v.cur.p.z });
      M?.gesto('usar'); this._fecharMalaDepois = v; return true; }
    const r = (t.reparos || []).find(x => x.ok) || (t.reparos || [])[0];
    if (!r) { this.g.toast(`Condição ${Math.round(v.s.condicao)}%. ${v.s.bateria ? 'Bateria ok.' : 'Sem bateria.'}`, 2.5); return true; }
    if (!r.ok) { this.g.toast(r.falta || 'Falta item.', 3); return true; }
    return this.iniciarReparo(v, r);
  }
  // E/USAR dentro do carro = sair
  usarDirigindo() { if (!this.atual) return false; this.sair(); return true; }

  // ------------------------------------------------------------------ trancado: gazua (adaptador) / quebrar o vidro / teste
  gazua(v) {
    const api = apiGazua(this.g);
    if (api) { this.est.gazuaApi = (this.est.gazuaApi || 0) + 1;
      const r = api({ tipo: 'carro', id: v.s.id, nome: 'porta do carro', x: v.cur.p.x, y: v.cur.p.y + 0.8, z: v.cur.p.z }, { dificuldade: dificuldadeGazua(v.s),
        onOk: () => { v.s.trancado = false; v.s.mexido = true; this.g.invUI.save(); this.g.toast('Destrancado.', 2); },
        onFalha: (e) => { const m = MSG_FALHA[e && e.motivo]; if (m) this.g.toast(m, 2.5); },
        forcar: () => this.quebrarVidro(v) }); // "Arrombar" do minijogo = quebrar o vidro (barulho, dano pequeno)
      return r === false ? 'ocupado' : 'api'; }
    this.g.toast(this.g.invUI.inv.count('gazua') > 0 ? 'Gazua: o minijogo ainda não chegou nesta versão.' : 'Precisa de gazua.', 3);
    return 'stub';
  }
  quebrarVidro(v) {
    v.s.vidro = true; v.s.trancado = false; v.s.mexido = true; this._dano(v, 4, 'vidro');
    this.g.audio.crack?.(v.cur.p); this.g.audio.metal?.(v.cur.p); this.g.noise(v.cur.p, RUIDO.vidroCarro, { jogador: true }); this.est.vidros = (this.est.vidros || 0) + 1;
    this.g.fx.burst(_v.set(0.85, 1.1, -0.2).applyQuaternion(v.cur.q).add(v.cur.p), 14, 0xc8d8e0, 2, 0.1);
    this.g.player.maos?.gesto('usar'); this._vidro(v); this.g.invUI.save();
    this.g.toast('Vidro quebrado. Barulho!', 2.5); return true;
  }
  destrancarTeste(v) { v.s.trancado = false; v.s.mexido = true; this.g.invUI.save(); this.g.toast('Destrancado (teste).', 2); }

  // ------------------------------------------------------------------ entrar / sair
  entrar(v) {
    if (this.atual || !v) return false;
    if (v.s.trancado) { this.ui.escolhaTrancado(v); return false; }
    const P = this.g.player, cam = this.g.camera;
    this.atual = v; P.dirigindo = this; P.col.setEnabled(false); P.running = false;
    this.camModo = 0; P.yaw = P.tYaw = 0; P.pitch = P.tPitch = -0.06; this.vol.a = 0; this.vol.pego = false;
    v.f.body.wakeUp(); this._pose(v, true); v.vAnt = 0; v.hist?.fill(0);
    v.alvoAbre.porta_de = 1; setTimeout(() => { v.alvoAbre.porta_de = 0; this.g.audio.wood?.(v.cur.p); }, 650);
    this.trans = { t: 0, dur: 0.7, p0: cam.position.clone(), q0: cam.quaternion.clone(), semMaos: false };
    // carro-interior-v1: entra com o motor desligado e o freio de mão puxado; ligar = girar a chave (com a mão), soltar o freio de mão
    v.ligado = false; v.partida = false; this.freioPuxado = true; this.farois = this.cab.noite() > 0.35; v.janAlvo = [0, 0, 0, 0]; v.jan = [0, 0, 0, 0];
    this.g.toast(this.g.mobile ? 'Toque na chave para ligar e solte o freio de mão.' : 'Olhe para a chave e aperte F (I = ignição, G = freio de mão).', 3);
    this.est.entradas = (this.est.entradas || 0) + 1;
    this.ui.mostrar(true); this.g.interact?.hide(); this.g.hudWeapon();
    return true;
  }
  sair(forcar) {
    const v = this.atual; if (!v) return false;
    const vel = Math.abs(velocidades(v.f).frente);
    if (vel > 2.5 && !forcar) { this.g.toast('Pare o carro para sair.', 1.6); return false; }
    return this._sairJa(false);
  }
  _sairJa(silencio) {
    const v = this.atual, P = this.g.player, cam = this.g.camera; if (!v) return false;
    // lugar de saída: porta do motorista, depois a do passageiro, depois atrás/frente
    const pts = [[1.5, -0.2], [-1.5, -0.2], [0, -3.3], [0, 3.3], [1.7, -1.7]];
    let ok = null;
    for (const [x, z] of pts) { const p = _v.set(x, 0, z).applyQuaternion(v.cur.q).add(v.cur.p); const y = Math.max(0.9, v.cur.p.y + 0.9);
      if (this._livre(p.x, y, p.z)) { ok = [p.x, y, p.z]; break; } }
    if (!ok) { const p = _v.set(0, 2.2, 0).add(v.cur.p); ok = [p.x, p.y + 0.6, p.z]; } // sem lugar: sai por cima (raro)
    const yawSaida = this._yaw(v.cur.q) + Math.PI + (P.yaw || 0);
    this.atual = null; P.dirigindo = null; P.col.setEnabled(true);
    P.body.setTranslation({ x: ok[0], y: ok[1], z: ok[2] }, true); P.body.setNextKinematicTranslation({ x: ok[0], y: ok[1], z: ok[2] });
    P.pos.set(ok[0], ok[1] - 0.83, ok[2]); P._prev.set(...ok); P._cur.set(...ok); P.eye.set(...ok); P.vy = 0;
    P.yaw = P.tYaw = yawSaida; P.pitch = P.tPitch = 0;
    if (P.maos) P.maos.pegadaExtra = null;
    this.cab.sair(v); this.radio.saiu(); this.acoes.sair(); this._vidro(v); for (const k of ['porta_luvas', 'pala_e', 'pala_d']) v.alvoAbre[k] = 0;
    v.ligado = false; this._somMotor(false); v.alvoAbre.porta_de = 1; setTimeout(() => { v.alvoAbre.porta_de = 0; }, 700);
    if (!silencio) this.trans = null; this.vol.a = 0; this.ctl.acel = this.ctl.re = 0;
    this.ui.mostrar(false); this.g.invUI?.save(); this.g.hudWeapon();
    this.est.saidas = (this.est.saidas || 0) + 1;
    return true;
  }
  _livre(x, y, z) { const R = this.R, sh = new R.Capsule(0.5, 0.33); let livre = true;
    this.rw.intersectionsWithShape({ x, y, z }, { x: 0, y: 0, z: 0, w: 1 }, sh, () => { livre = false; return false; }, R.QueryFilterFlags.EXCLUDE_SENSORS, undefined, this.g.player.col);
    return livre; }

  // ------------------------------------------------------------------ reparo (ação curta: mãos trabalhando, câmera olhando o motor)
  iniciarReparo(v, r) {
    const P = this.g.player, alvoP = (r.onde === 'capo' ? PONTOS.capo : r.onde === 'tanque' ? PONTOS.tanque : _v2.set(GEO.rodas[v.s.pneu][0], 0.35, GEO.rodas[v.s.pneu][1])).clone()
      .applyQuaternion(v.cur.q).add(v.cur.p);
    this.reparo = { v, r, t: 0, dur: TEMPO_REPARO[r.tipo] || 3, alvo: alvoP, batida: 0 };
    this.ui.progresso(0, r.rotulo); // a entrada continua ligada: _reparoQuadro zera andar/atacar enquanto dura
    P.maos?.gesto('usar'); this.est.reparosIniciados = (this.est.reparosIniciados || 0) + 1;
    return true;
  }
  _reparoQuadro(dt) {
    const rp = this.reparo; if (!rp) return; const P = this.g.player, inp = this.g.input;
    inp.move.x = inp.move.y = 0; inp.attack = false; inp.jump = false; inp.bomb = false; inp.use = false;
    if (P.dead || Math.hypot(rp.alvo.x - P.pos.x, rp.alvo.z - P.pos.z) > 4) { this.cancelarReparo(); return; }
    // câmera vai olhando para o ponto (motor/roda/tanque)
    const c = this.g.camera.position, dx = rp.alvo.x - c.x, dy = rp.alvo.y - c.y, dz = rp.alvo.z - c.z;
    const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz)), k = Math.min(1, dt * 5);
    let dyaw = yaw - P.tYaw; dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw)); P.tYaw += dyaw * k; P.tPitch += (Math.max(-1.2, pitch) - P.tPitch) * k;
    rp.t += dt; rp.batida -= dt;
    if (rp.batida <= 0) { rp.batida = 0.55; P.maos?.gesto('usar'); if (rp.r.tipo !== 'combustivel') this.g.audio.metal?.(rp.alvo); else this.g.audio.noise?.(0.4, 900, 1, 0.08, 'bandpass'); }
    this.ui.progresso(rp.t / rp.dur, rp.r.rotulo);
    if (rp.t >= rp.dur) {
      const txt = aplicarReparo(rp.v.s, rp.r, this.g.invUI.inv);
      this.reparo = null; this.ui.progresso(-1); this.g.toast(txt || 'Faltou item.', 2.6); this.g.invUI.save();
      this.est.reparos = (this.est.reparos || 0) + 1; if (txt) this.g.pk?.xp('int', 15); // parkour-v1: XP de Inteligência
    }
  }
  cancelarReparo() { if (this.reparo) { this.reparo = null; this.ui.progresso(-1); } }
  // a tela do baú fechou: fecha a tampa do porta-malas
  fechouTela() { const v = this._fecharMalaDepois; if (v) { v.alvoAbre.tampa_mala = 0; this._fecharMalaDepois = null; }
    const A = this.atual; if (A && A.alvoAbre.porta_luvas) setTimeout(() => { if (this.atual === A && A.alvoAbre.porta_luvas) this.acoes.fazer('luvas'); }, 150); } // a mão fecha o porta-luvas

  // ------------------------------------------------------------------ golpe/tiro no carro (player._hit / armas_jogo)
  golpe(v, dmg, pt, dir, force) {
    this._dano(v, (dmg || 0) * 0.15, 'golpe'); this.g.audio.metal?.(pt);
    const b = v.f.body; b.applyImpulseAtPoint({ x: dir.x * force * 60, y: 0, z: dir.z * force * 60 }, pt, true);
  }

  // explosão perto (dinamite): dano e empurrão
  explosao(pos, radius, power) {
    for (const v of this.lista) { const p = v.cur.p, d = Math.hypot(p.x - pos.x, p.y - pos.y, p.z - pos.z); if (d > radius * 1.4) continue;
      const k = 1 - d / (radius * 1.4); this._dano(v, Math.min(70, power * 0.6 * k), 'explosao');
      const b = v.f.body, m = b.mass(); b.applyImpulse({ x: (p.x - pos.x) / (d + 0.5) * k * power * m * 0.02, y: k * power * m * 0.02, z: (p.z - pos.z) / (d + 0.5) * k * power * m * 0.02 }, true); }
  }
  // ------------------------------------------------------------------ som (Web Audio, feito na hora)
  _somMotor(on) {
    const A = this.g.audio, c = A.ctx; if (!c) return;
    if (!this._audio && on) {
      const o1 = c.createOscillator(), o2 = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
      o1.type = 'sawtooth'; o2.type = 'square'; f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 2; g.gain.value = 0;
      o1.connect(f); o2.connect(f); f.connect(g); g.connect(A.master || c.destination); o1.start(); o2.start();
      this._audio = { o1, o2, f, g };
      // partida
      A.noise?.(0.5, 300, 1, 0.25, 'lowpass', 0.02, 0.6);
    }
    if (this._audio) { const t = c.currentTime; this._audio.g.gain.cancelScheduledValues(t); this._audio.g.gain.setTargetAtTime(on ? 0.09 : 0, t, on ? 0.15 : 0.08); this._audio.on = on; }
  }
  _somMotorAtualiza(v) {
    const S = this._audio, c = this.g.audio.ctx; if (!S || !c || !S.on) return;
    const vel = Math.abs(this._vfFiltro || 0), a = this.ctl.acel || this.ctl.re || 0, marcha = vel / VEL_MAX;
    const rpm = 0.18 + a * 0.35 + (marcha * 3 % 1) * 0.35 + marcha * 0.25, t = c.currentTime;
    S.o1.frequency.setTargetAtTime(28 + rpm * 95, t, 0.06); S.o2.frequency.setTargetAtTime(14 + rpm * 47, t, 0.06);
    S.f.frequency.setTargetAtTime(260 + rpm * 900, t, 0.08); S.g.gain.setTargetAtTime((0.06 + a * 0.06) * (this.camModo ? 0.8 : 1), t, 0.1);
  }
  _somBuzina() {
    const A = this.g.audio, c = A.ctx; if (!c) return; const t = c.currentTime;
    for (const fq of [392, 494]) { const o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter(); o.type = 'square'; o.frequency.value = fq; f.type = 'lowpass'; f.frequency.value = 1800;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 0.55);
      o.connect(f); f.connect(g); g.connect(A.master || c.destination); o.start(t); o.stop(t + 0.6); }
  }

  // ------------------------------------------------------------------ testes
  info() { return this.lista.map(v => ({ id: v.s.id, x: +v.cur.p.x.toFixed(1), z: +v.cur.p.z.toFixed(1), comb: +v.s.combustivel.toFixed(2), cond: +v.s.condicao.toFixed(1), bat: v.s.bateria, pneu: v.s.pneu, tranc: v.s.trancado, liga: !motivoNaoLiga(v.s), mala: v.mala.used() })); }
}
const _mRot = new THREE.Matrix4();
function hashTxt(t) { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 0x01000193); return (h >>> 0) % 100000; }
// pegada no aro (coordenadas do aro: x = esquerda do carro, y = topo, z = para a frente). Mão direita às ~3 h (−75°), esquerda às ~9 h (+75°).
// eixo = tangente do aro; costas da mão para cima/fora; raio do aro 0,024 (pose do cabo do taco: dedos fechados em volta)
const angD = -1.3, angE = 1.3, rr = VOLANTE.raio; // mãos perto de 9 h 15 (braços mais baixos: as mangas não tapam a tela)
const tang = (a) => [Math.cos(a), -Math.sin(a), 0], rad = (a) => [Math.sin(a), Math.cos(a), 0];
const costas = (a) => { const r = rad(a); return [r[0] * 0.55, r[1] * 0.55, -0.85]; };
export const PEG_VOLANTE = {
  D: { p: [Math.sin(angD) * rr, Math.cos(angD) * rr, 0], eixo: tang(angD).map(x => -x), costas: costas(angD), r: 0.019, pose: 'taco_D' },
  E: { p: [Math.sin(angE) * rr, Math.cos(angE) * rr, 0], eixo: tang(angE), costas: costas(angE), r: 0.019, pose: 'taco_E' },
};
