// intro-v1 — CENA DE ABERTURA VIVA (~33 s, pode pular). Antes (historia-v1) o carro de caixas andava por uma rua já cheia de zumbis
// parados (população + engavetamento do apocalipse) e atravessava tudo. Agora a rua começa "normal" (fim de tarde, um carro na
// contramão, um casal na calçada, notícia no rádio) e o caos acontece NA FRENTE do carro, tudo roteirizado (intro_elenco.js):
// uma mulher atravessa correndo com um zumbi atrás (o carro freia), um zumbi morde um homem na esquina, gente corre na calçada,
// um carro à frente atropela um zumbi e roda na pista, o carro do caçador derrapa e bate nele. Tela preta. Acorda do lado dos
// carros batidos com o Osni (Prefeitura) gritando por socorro na praça (prefeitura.js).
// Durante a cena: população de zumbis e o apocalipse (carcaças/fumaça) DESLIGADOS (a rota fica limpa: nada parado, nada atravessado),
// carros do mapa perto da rota escondidos; ninguém encosta no carro sem reagir (elenco: zumbi voa, pessoa é empurrada).
// HUD, controles de toque e mãos escondidos; jogador sem dano; câmera do jogo (FOV não muda).
import * as THREE from 'three';
import { montarRota, distEntre, velEm } from './intro_rota.js';
import { Elenco } from './intro_elenco.js';
import { Fumaca } from './fumaca.js';
import { montarCarro, OLHO } from '../veiculos_modelo.js';

// ---------------------------------------------------------------- geometria (fixa; calculada uma vez)
const R = montarRota(70);
const S_IMP = (() => { let b = 0, bd = 1e9; const alvo = [179.47, -36.68]; for (let s = R.tot - 30; s < R.tot; s += 0.05) { const p = R.ponto(s), d = Math.hypot(p[0] - alvo[0], p[1] - alvo[1]); if (d < bd) { bd = d; b = s; } } return b; })();
const T_DIR = 2.6, T_BAT = 21.3, T_ACORDA = 25.2, T_FIM = 33.5;
const S0 = S_IMP - distEntre(T_DIR, T_BAT);
const _sH = []; for (let i = 0; i <= Math.ceil((T_BAT - T_DIR) / 0.05); i++) _sH.push(S0 + distEntre(T_DIR, T_DIR + i * 0.05)); // tabela s(t)
const sH = (t) => { if (t <= T_DIR) return S0 - (T_DIR - t) * velEm(0); const u = (t - T_DIR) / 0.05, i = Math.min(_sH.length - 2, Math.floor(u)), k = u - i; return _sH[i] + (_sH[i + 1] - _sH[i]) * k; };
const yawDe = (f) => Math.atan2(f[0], f[1]);
// ponto na rota com deslocamento lateral (+ = direita de quem anda)
const L = (s, lat = 0) => { const p = R.ponto(s), f = R.frente(s); return [p[0] - f[1] * lat, p[1] + f[0] * lat]; };
const FR = R.frente(S_IMP), RD = [-FR[1], FR[0]], YAW_RUA = yawDe(FR);
const YAW_H = YAW_RUA - 0.37, FH = [Math.sin(YAW_H), Math.cos(YAW_H)];
const HC = L(S_IMP, 0.3); // carro do caçador parado
const BC = [HC[0] + FH[0] * 3.26, HC[1] + FH[1] * 3.26], YAW_B = YAW_RUA + 1.2; // carro da frente (de lado na pista)
export const ACORDA = [HC[0] + RD[0] * 2.6, HC[1] + RD[1] * 2.6];
export const BATIDOS = { h: { x: HC[0], z: HC[1], yaw: YAW_H, cor: 0x2f4f3a }, b: { x: BC[0] + FH[0] * 0.35, z: BC[1] + FH[1] * 0.35, yaw: YAW_B + 0.08, cor: 0xc9c9c4 } };
// carro da frente: em 18,6 s está aqui, a 7 m/s antes; depois roda até BC
const T_B0 = 13.0, T_BZ = 18.6, T_BP = 19.4, SB_Z = S_IMP + 3.0 - 3.2, VB = 7;
const sB = (t) => SB_Z - VB * (T_BZ - t);

const TEXTOS = [
  [0.4, 2.5, 'Palhoça, Santa Catarina. Fim de tarde.'],
  [3.0, 6.2, 'Você é caçador. Só estava de passagem.'],
  [22.4, 24.9, 'Você apagou.'],
  [27.6, 33.3, 'Tem alguém lutando na praça. Levanta!'],
];
// integracao-7: tempos acertados com a voz gravada (sons/voz/radio_noticia.ogg, 15,38 s, começa em T_RADIO = 2,9 s; fala em
// 0,47–4,66 / 5,16–9,98 / 10,40–15,38 s do arquivo, que termina cortado em "aj—"; depois vem o chiado). Com a voz tocando, a legenda
// segue o relógio do áudio (não se perde do som se o quadro atrasar).
const T_RADIO = 2.9, RADIO_FIM = 18.28;
const RADIO = [
  [2.9, 7.85, '…a Defesa Civil pede que ninguém saia de casa na Grande Florianópolis.'],
  [7.85, 13.15, 'Relatos de pessoas agressivas mordendo gente na BR e no centro de Palhoça.'],
  [13.15, RADIO_FIM, 'Repetindo: fiquem longe de qualquer pessoa ferida, não tentem aj— *chiado*'],
];

const CSS = `#hIntro{position:fixed;inset:0;z-index:30;pointer-events:none}
#hIntro .preto{position:absolute;inset:0;background:#000;opacity:1}
#hIntro .flash{position:absolute;inset:0;background:#fff;opacity:0}
#hIntro .faixa{position:absolute;left:0;right:0;height:11vh;background:#000}#hIntro .faixa.c{top:0}#hIntro .faixa.b{bottom:0}
#hIntro .txt{position:absolute;left:50%;bottom:16vh;transform:translateX(-50%);width:min(86vw,720px);text-align:center;color:#f1ece0;font:500 clamp(16px,3.4vh,26px)/1.35 Georgia,'Times New Roman',serif;letter-spacing:.02em;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .5s}
#hIntro .radio{position:absolute;left:max(14px,env(safe-area-inset-left,0px));top:calc(11vh + 10px);max-width:min(46vw,380px);padding:7px 10px;border-radius:7px;background:rgba(10,12,10,.78);box-shadow:inset 0 0 0 1px rgba(232,185,35,.35);color:#efe9dc;font:500 clamp(12px,2.6vh,15px)/1.3 system-ui,sans-serif;opacity:0;transition:opacity .4s}
#hIntro .radio b{display:block;color:#e8b923;font-size:.8em;letter-spacing:.08em;text-transform:uppercase}
#hIntro .pular{position:absolute;top:calc(env(safe-area-inset-top,0px) + 14px);right:max(14px,env(safe-area-inset-right,0px));pointer-events:auto;border:0;border-radius:20px;padding:9px 16px;
  background:rgba(20,20,18,.7);color:#efe9dc;font:600 14px system-ui,sans-serif;box-shadow:inset 0 0 0 1px rgba(233,228,212,.3);cursor:pointer;touch-action:manipulation}
#hIntro .titulo{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);color:#e8e1cf;font:700 clamp(30px,8vh,64px) Georgia,serif;letter-spacing:.12em;opacity:0;transition:opacity 1s;text-shadow:0 3px 14px #000}`;

const ease = (k) => { k = Math.max(0, Math.min(1, k)); return k * k * (3 - 2 * k); };
const kz = (t, x, z, c, olha) => ({ t, x, z, c, olha });
const P2 = (t, s, lat, c, olha) => { const p = L(s, lat); return kz(t, p[0], p[1], c, olha); };

export class Intro {
  constructor(H) { this.H = H; this.G = H.G; this.t = 0; this.fim = false; }
  iniciar() {
    const G = this.G;
    if (!document.getElementById('hIntroCss')) { const s = document.createElement('style'); s.id = 'hIntroCss'; s.textContent = CSS; document.head.appendChild(s); }
    const el = this.el = document.createElement('div'); el.id = 'hIntro';
    el.innerHTML = '<div class="faixa c"></div><div class="faixa b"></div><div class="radio"><b>Rádio · 98,7 FM</b><span></span></div><div class="flash"></div><div class="preto"></div><div class="titulo">PALHOÇA Z</div><div class="txt"></div><button type="button" class="pular">Pular ›</button>';
    document.body.appendChild(el);
    this.preto = el.querySelector('.preto'); this.flash = el.querySelector('.flash'); this.txt = el.querySelector('.txt'); this.titulo = el.querySelector('.titulo');
    this.radioEl = el.querySelector('.radio'); this.radioTx = this.radioEl.querySelector('span');
    const pular = () => this.pular();
    el.querySelector('.pular').addEventListener('click', (e) => { e.stopPropagation(); pular(); });
    el.querySelector('.pular').addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); pular(); });
    this._tecla = (e) => { if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); pular(); } };
    addEventListener('keydown', this._tecla, true);
    // estado do jogo durante a cena
    this.hud = document.getElementById('hud'); this.hud.hidden = true; this.toque = document.getElementById('touch'); if (this.toque) { this.toqueVis = this.toque.style.visibility; this.toque.style.visibility = 'hidden'; } G.input.enabled = false; G.vmScene.visible = false;
    this.visao = G.visao; G.visao = null;
    this.hurt0 = G.player.hurt; G.player.hurt = () => {};
    this._moveJogador(); // o jogador (invisível) fica no ponto do acordar: o mundo carrega em volta da batida
    // rua limpa: sem população de zumbis, sem carcaças/fumaça do apocalipse (voltam no apagão)
    const Z = G.zombies; this.semPop0 = Z.semPop; Z.semPop = true; for (const z of Z.list) Z._remove(z); Z.list.length = 0; Z.active = 0;
    if (G.apoc) { this.apoc0 = G.apoc.ligado; try { G.apoc.gerarInicio(ACORDA[0], ACORDA[1]); } catch (e) {} G.apoc.ligar(false); } // integracao-7: o que se vê ao acordar já gerado (desligado só não desenha)
    this._carrosMapa();
    this.cam = G.camera; this.fx = new Fumaca(G);
    this.E = new Elenco(G); this._roteiro();
    this.som = {}; this.motor = this.H.sons.motorVivo();
    this.iniciada = performance.now();
  }
  // ---------------------------------------------------------------- roteiro (posições calculadas da rota)
  _roteiro() {
    const E = this.E;
    // carro do caçador (verde-escuro) e o da frente (prata); um carro na contramão no começo (tráfego "normal")
    this.cH = E.carro(BATIDOS.h.cor); this.cB = E.carro(BATIDOS.b.cor); this.cB.raiz.visible = false;
    this.cC = E.carro(0x1f3a66, { lod: false }); this.cC.fantasma = false;
    // casal andando na calçada (antes do caos): passam pelo carro ~6,5 s
    E.pessoa('junior', [P2(2.6, 100, 5.0), P2(9.0, 92.5, 5.0)]);
    E.pessoa('marta', [P2(2.6, 100.6, 5.7), P2(9.0, 93.1, 5.7)], { tinta: 0xd8c0b0 });
    // mulher atravessando correndo (da calçada do outro lado para a nossa), zumbi corredor 1 s atrás; o carro freia
    const SC = 133;
    E.pessoa('marta', [P2(7.6, SC, -9), P2(10.2, SC, 4.5), P2(11.6, SC + 1.5, 6.2), P2(13.0, SC + 3, 9)], { tinta: 0xffffff });
    this.zA = E.zumbi([P2(8.2, SC + 0.5, -9.5, 'corre'), P2(10.8, SC + 0.5, 4.0, 'corre'), P2(12.2, SC + 2.4, 6.0, 'corre'), P2(13.6, SC + 3.8, 8.8, 'corre')], { bl: 1 });
    // esquina (lado de dentro da curva): zumbi mordendo um homem (o homem se debate e cai)
    const ho = [128.6, -55.4], zo = [128.2, -56.5];
    this.homem = E.pessoa('valdir', [kz(10.8, ho[0] - 2.5, ho[1] - 1, 'corre'), kz(11.4, ho[0], ho[1], 'dor', zo), kz(12.7, ho[0], ho[1], 'dor', zo), kz(12.75, ho[0], ho[1], 'morte', zo), kz(16.5, ho[0], ho[1], 'morte', zo)], { tinta: 0xe8e0d0 });
    this.zB = E.zumbi([kz(10.6, zo[0] - 3, zo[1] - 2.5, 'corre'), kz(11.4, zo[0], zo[1], 'ataca', ho), kz(16.5, zo[0], zo[1], 'ataca', ho)], { bl: 1 });
    // rua da praça: dois correndo na calçada da esquerda (vindo contra o carro), zumbi atrás
    E.pessoa('tiao', [P2(13.4, 180, -4.3), P2(16.6, 164, -4.3)], { tinta: 0xc8d8ff });
    E.pessoa('junior', [P2(13.4, 182, -4.9), P2(16.6, 166.5, -4.9)], { tinta: 0xffe0c0 });
    this.zC = E.zumbi([P2(13.4, 186.5, -4.5, 'corre'), P2(17.0, 170, -4.5, 'corre')], { bl: 1 });
    // zumbi que sai da praça correndo para a pista e é atropelado pelo carro da frente
    this.zD = E.zumbi([P2(17.3, S_IMP + 0.6, 7.2, 'corre'), P2(18.75, S_IMP + 0.6, -0.4, 'corre'), P2(19.5, S_IMP + 0.6, -3.0, 'corre')], { bl: 1 });
    // fumaça ao longe (um incêndio para os lados da praça) desde o começo da rua da praça
    this.fx.emissor({ x: 222, y: 2, z: -12, taxa: 4, raio: 2.5, tam: 3.2, sobe: 2.4, vida: 5, cor: 0x3e3a36, fogo: 0.5, ate: Infinity });
  }
  _carrosMapa() { // carros do mapa perto da rota ou dos batidos: escondidos durante a cena
    const V = this.G.veiculos; this.escondidos = []; if (!V || !V.lista) return;
    for (const v of V.lista) { const p = v.cur.p; let perto = Math.hypot(p.x - HC[0], p.z - HC[1]) < 9;
      for (let s = S0 - 20; !perto && s < R.tot; s += 2) { const q = R.ponto(s); if (Math.hypot(p.x - q[0], p.z - q[1]) < 3.6) perto = true; }
      if (perto) this.escondidos.push(v); }
    V.esconder = new Set(this.escondidos); // integracao-7: carro que o veiculos.js monta DURANTE a cena (câmera chegando perto) já nasce escondido
  }
  _moveJogador() { const G = this.G, P = G.player;
    try { const y = 0.86 + (G.piso ? Math.max(0, G.piso.y(ACORDA[0], ACORDA[1]) || 0) : 0); G.world.ready = false;
      P.body.setTranslation({ x: ACORDA[0], y, z: ACORDA[1] }, true); P.body.setNextKinematicTranslation({ x: ACORDA[0], y, z: ACORDA[1] });
      P.pos.set(ACORDA[0], y - 0.83, ACORDA[1]); P._prev.set(ACORDA[0], y, ACORDA[1]); P._cur.set(ACORDA[0], y, ACORDA[1]); P.eye.set(ACORDA[0], y, ACORDA[1]); P.vy = 0;
      const o = this.H.pref?.pos || [186.7, -21.5]; P.yaw = P.tYaw = Math.atan2(-(o[0] - ACORDA[0]), -(o[1] - ACORDA[1])); P.pitch = P.tPitch = 0; } catch (e) { console.error('intro', e); } }
  // ---------------------------------------------------------------- quadro
  quadro(dt) {
    if (this.fim) return; const G = this.G, t = (this.t += dt), cam = this.cam, S = this.H.sons, so = this.som;
    G.input.enabled = false; G.player.hold = true;
    for (const v of this.escondidos) if (v.obj) v.obj.visible = false;
    // textos
    let tx = ''; for (const [a, b, s] of TEXTOS) if (t >= a && t < b) tx = s;
    if (tx !== this._tx) { this._tx = tx; this.txt.style.opacity = tx ? 1 : 0; if (tx) this.txt.textContent = tx; }
    if (t >= T_RADIO && !so.radio) { so.radio = 1; this.radio = S.vozRadio('radio_noticia'); } // integracao-7: notícia gravada (sem ela: locutor sintetizado por legenda)
    const RA = this.radio, ac = G.audio && G.audio.ctx, tr = RA && !RA.parado && ac && ac.state === 'running' ? T_RADIO + (ac.currentTime - RA.ini) : t;
    if (RA && !so.corte && (RA.parado || tr >= RADIO_FIM - 0.02)) { so.corte = 1; S.chiado(0.9); } // cortou em "aj—": chiado
    let rx = ''; for (const [a, b, s] of RADIO) if (tr >= a && tr < b) rx = s;
    if (RA && so.corte) rx = '';
    if (rx !== this._rx) { this._rx = rx; this.radioEl.style.opacity = rx ? 1 : 0; if (rx) { this.radioTx.textContent = rx; if (!RA) S.locutor(Math.min(3, rx.length * 0.045)); } }
    this.titulo.style.opacity = t > 0.2 && t < T_DIR - 0.3 ? 1 : 0;
    // ---- carros
    const E = this.E, H = this.cH, B = this.cB, C = this.cC;
    if (t < T_BAT) {
      const s = sH(t), p = R.ponto(s), f = R.frente(s), v = velEm(Math.max(t, T_DIR) - T_DIR + 0);
      let x = p[0], z = p[1], yaw = yawDe(f);
      if (t > 19.7) { const k = ease((t - 19.7) / (T_BAT - 19.7)); x += (HC[0] - L(S_IMP)[0]) * k + (RD[0] * 0.3) * 0; z += (HC[1] - L(S_IMP)[1]) * k; yaw += (YAW_H - YAW_RUA) * k * k; }
      const fre = t > 8.6 && t < 10 ? 0.035 : t > 19.8 ? 0.05 : 0; H.pitch += (fre - H.pitch) * Math.min(1, dt * 6); H.ester = (R.frente(s + 4)[0] - f[0]) * 2.5;
      E.pose(H, x, z, yaw, velEm(t - T_DIR + T_DIR), dt);
      this.motor.giro(Math.min(1, velEm(t) / 11));
    } else if (!so.bat) { so.bat = 1; E.pose(H, HC[0], HC[1], YAW_H, 0, dt); H.pitch = -0.04; H.raiz.rotation.x = H.pitch; }
    // contramão
    if (t < 8.5) { const s = sH(5) + 11 * (5 - t), p = L(s, -5.2), yaw = yawDe(R.frente(s)) + Math.PI; E.pose(C, p[0], p[1], yaw, 11, dt); C.raiz.visible = true; }
    else if (C.raiz.visible) { C.raiz.visible = false; C.fantasma = true; C.v = 0; }
    // carro da frente
    if (t >= T_B0) { B.raiz.visible = true;
      if (t < T_BZ) { const s = sB(t), p = R.ponto(s); E.pose(B, p[0], p[1], yawDe(R.frente(s)), VB, dt); }
      else if (t < T_BP) { const k = ease((t - T_BZ) / (T_BP - T_BZ)), p0 = R.ponto(sB(T_BZ)); E.pose(B, p0[0] + (BC[0] - p0[0]) * k, p0[1] + (BC[1] - p0[1]) * k, YAW_RUA + 1.2 * k, VB * (1 - k), dt); B.roll = Math.sin(k * Math.PI) * 0.06; }
      else if (t < T_BAT) { E.pose(B, BC[0], BC[1], YAW_B, 0, dt); B.roll = 0; }
      else { const k = ease((t - T_BAT) / 0.35); E.pose(B, BC[0] + FH[0] * 0.35 * k, BC[1] + FH[1] * 0.35 * k, YAW_B + 0.08 * k, 0, dt); } }
    E.update(t, dt, cam);
    // ---- câmera (planos)
    let preto = 0; const hp = H.raiz.position, hy = H.yaw, hf = [Math.sin(hy), Math.cos(hy)];
    if (t < T_DIR) { preto = 1 - Math.max(0, (t - (T_DIR - 0.8)) / 0.8); this._atras(hp, hf, 9, 3.2, 8); this.plano = 'titulo'; }
    else if (t < 11.2) { const k = ease((t - T_DIR) / 3); this._atras(hp, hf, 9 - 2.5 * k, 3.2 - 0.9 * k, 10); this.plano = 'atras'; }
    else if (t < 13.6) { cam.position.set(128.7, 1.55, -61.8); const a = this.homem.vivo ? [this.homem.x, this.homem.z] : [128.6, -55.4], k = ease((t - 11.2) / 2.4);
      cam.lookAt(a[0] * (1 - k) + hp.x * k * 0.6 + a[0] * k * 0.4, 1.2, a[1] * (1 - k) + hp.z * k * 0.6 + a[1] * k * 0.4); this.plano = 'esquina'; }
    else if (t < 16.5) { this._atras(hp, hf, 10, 5.2, 16); this.plano = 'alto'; }
    else if (t < 18.9) { _o.set(OLHO.x, OLHO.y, OLHO.z).applyAxisAngle(_Y, hy).add(hp); cam.position.copy(_o); _o2.set(hp.x + hf[0] * 30, 1.2, hp.z + hf[1] * 30); cam.lookAt(_o2); this.plano = 'motorista'; }
    else if (t < T_BAT + 0.35) { const c = L(S_IMP - 7, 6.2); cam.position.set(c[0], 1.35, c[1]); const m = [(hp.x + BC[0]) / 2, (hp.z + BC[1]) / 2], k = ease((t - 18.9) / 1.2);
      cam.lookAt(hp.x * (1 - k) + m[0] * k, 0.9, hp.z * (1 - k) + m[1] * k); this.plano = 'batida'; if (t > T_BAT) { G.shake(0.7); preto = (t - T_BAT) / 0.35; } }
    else if (t < T_ACORDA) { preto = 1; this.plano = 'preto'; }
    else { this.plano = 'acorda'; const k = ease((t - T_ACORDA) / 5.5), o = this.H.pref?.pos || [186.7, -21.5];
      const yawO = Math.atan2(-(o[0] - ACORDA[0]), -(o[1] - ACORDA[1])), y0 = yawO + 1.9;
      cam.position.set(ACORDA[0], 0.35 + k * 1.25, ACORDA[1]); cam.rotation.set(1.2 * (1 - k) - 0.04 * k, y0 + (yawO - y0) * ease((t - T_ACORDA - 1.5) / 4.5), 0.3 * (1 - k), 'YXZ');
      const pis = Math.max(0, Math.sin((t - T_ACORDA) * 2.4)) ** 6 * (1 - k) * 0.9; preto = Math.max(1 - Math.min(1, (t - T_ACORDA) / 0.9), pis); }
    if (this.plano !== 'acorda' && G.shakeA > 0.01) cam.position.x += (Math.random() - 0.5) * G.shakeA * 0.2;
    this.preto.style.opacity = preto.toFixed(3);
    this.flash.style.opacity = t > T_BAT && t < T_BAT + 0.25 ? (1 - (t - T_BAT) / 0.25) * 0.8 : 0;
    cam.updateMatrixWorld(); G.audio?.ouvinte?.(cam);
    this.fx.update(dt, cam);
    // ---- sons
    const at = (k, tt, fn) => { if (t >= tt && !so[k]) { so[k] = 1; try { fn(); } catch (e) {} } };
    at('passa', 4.6, () => S.passa({ x: C.x, y: 0.8, z: C.z }));
    at('g1', 7.9, () => S.grito({ x: L(133, -8)[0], y: 1.5, z: L(133, -8)[1] }, true, 1.1));
    at('fr1', 8.7, () => S.pneu({ x: hp.x, y: 0.3, z: hp.z }, 1.0));
    at('gz', 9.6, () => S.gemidoGrande({ x: this.zA.x, y: 1.4, z: this.zA.z }));
    at('sir', 10.0, () => { this.pararSirene = S.sirene(T_ACORDA + 3 - 10, 0.11); });
    at('g2', 11.35, () => S.grito({ x: 128.6, y: 1.5, z: -55.4 }, false, 1.0));
    at('g2b', 12.2, () => S.grito({ x: 128.6, y: 1.5, z: -55.4 }, false, 0.7));
    at('g3', 14.2, () => S.grito({ x: L(176, -4.5)[0], y: 1.5, z: L(176, -4.5)[1] }, true, 0.9));
    at('g4', 15.3, () => S.grito({ x: L(172, -4.5)[0], y: 1.5, z: L(172, -4.5)[1] }, false, 0.7));
    at('atrop', 18.55, () => { S.pancada({ x: B.x, y: 0.8, z: B.z }); S.pneu({ x: B.x, y: 0.3, z: B.z }, 0.8); });
    at('buz', 19.2, () => { this.pararBuzina = S.buzinaPresa({ x: BC[0], y: 0.9, z: BC[1] }, 6); this.fx.emissor({ x: BC[0] + Math.sin(YAW_B) * 1.8, y: 0.95, z: BC[1] + Math.cos(YAW_B) * 1.8, taxa: 5, raio: 0.6, tam: 0.9, cor: 0x9a958e, ate: G.time + 30 }); });
    at('fr2', 19.75, () => S.pneu({ x: hp.x, y: 0.3, z: hp.z }, 1.5));
    at('bat', T_BAT, () => { this.motor.parar(0.05); S.batida(); this.fx.puff(hp.x + hf[0] * 2.2, 0.6, hp.z + hf[1] * 2.2, 8, 0x8a847a, 1.6); });
    at('apaga', 22.0, () => this._apagar());
    at('c1', 22.8, () => S.coracao()); at('c2', 24.0, () => S.coracao()); at('c3', T_ACORDA + 0.3, () => S.coracao());
    at('soc', T_ACORDA + 1.4, () => { const o = this.H.pref?.pos || [186.7, -21.5], p = { x: o[0], y: 1.6, z: o[1] }; // integracao-7: grito gravado vindo da praça (3D)
      if (!S.voz('osni_socorro', p, { tipo: 'alarme', ganho: 1.1, canal: 'osni' })) S.socorro(p); this.H.legenda?.('Voz na praça', 'Socorro! Alguém me ajuda aqui!'); });
    if (t >= T_FIM) this.terminar();
  }
  _atras(hp, hf, atras, alto, frente) { const cam = this.cam; cam.position.set(hp.x - hf[0] * atras, alto, hp.z - hf[1] * atras); cam.lookAt(hp.x + hf[0] * frente, 1.0, hp.z + hf[1] * frente); }
  // apagão: atores saem, carros batidos ficam (com colisão), o mundo volta (zumbis e apocalipse), Osni começa a luta na praça
  _apagar() {
    if (this.apagou) return; this.apagou = true; const G = this.G;
    try { this.pararBuzina?.(); } catch (e) {}
    this.E.limparAtores(); for (const c of [...this.E.carros]) this.E.removerCarro(c);
    carroBatido(G, this.fx);
    const Z = G.zombies; Z.semPop = !!this.semPop0;
    if (G.apoc && this.apoc0 !== false) G.apoc.ligar(true);
    try { this.H.aoApagarIntro?.(); } catch (e) { console.error('intro/osni', e); }
  }
  pular() { if (this.fim) return; this.pulou = true; this.terminar(); }
  terminar() {
    if (this.fim) return; this.fim = true; const G = this.G;
    removeEventListener('keydown', this._tecla, true);
    try { this.motor.parar(0.1); this.pararSirene?.(0.8); this.radio?.parar(0.15); } catch (e) {}
    this._apagar();
    for (const v of this.escondidos) if (v.obj) v.obj.visible = true;
    if (G.veiculos) G.veiculos.esconder = null;
    this.el.remove(); this.hud.hidden = false; if (this.toque) this.toque.style.visibility = this.toqueVis || ''; G.input.enabled = true; G.vmScene.visible = true; G.visao = this.visao; G.player.hurt = this.hurt0;
    this._moveJogador();
    this.duracao = this.t;
    G._fumacaIntro = this.fx; // a fumaça dos carros batidos continua (historia.update atualiza)
    this.H.fimIntro();
  }
}
const _o = new THREE.Vector3(), _o2 = new THREE.Vector3(), _Y = new THREE.Vector3(0, 1, 0);

// carros batidos na rua da praça (depois da abertura e em toda carga seguinte da história): 2 sedãs do jogo + colisores fixos
export function carroBatido(G, fx) {
  if (G._carroBatido) return G._carroBatido;
  const grupo = new THREE.Group(); grupo.name = 'carroBatido'; G.scene.add(grupo);
  for (const k of ['h', 'b']) { const o = BATIDOS[k], c = montarCarro(o.cor, G.Q.level); c.userData.det.visible = true; c.userData.lod.visible = false;
    c.position.set(o.x, 0, o.z); c.rotation.set(k === 'h' ? -0.03 : 0, o.yaw, k === 'b' ? 0.02 : 0, 'YXZ'); grupo.add(c);
    const capo = c.userData.nos.carroceria; if (k === 'h' && capo) { capo.scale.set(1, 0.96, 0.97); capo.updateMatrix(); } // frente amassada
    try { const RA = G.zombies && G.zombies.R; if (RA) { const b = G.rw.createRigidBody(RA.RigidBodyDesc.fixed().setTranslation(o.x, 0.7, o.z).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, o.yaw, 0))));
      G.rw.createCollider(RA.ColliderDesc.cuboid(0.9, 0.7, 2.3), b); } } catch (e) { console.warn('carro batido sem colisão', e); } }
  if (fx) fx.emissor({ x: BATIDOS.h.x + FH[0] * 1.9, y: 0.95, z: BATIDOS.h.z + FH[1] * 1.9, taxa: 2.2, raio: 0.5, tam: 0.9, cor: 0x9a958e, ate: G.time + 180 });
  return (G._carroBatido = grupo);
}
export const DURACAO_INTRO = T_FIM;
export const _rota = { R, S_IMP, S0, sH, sB, HC, BC, L }; // diagnóstico / testes
