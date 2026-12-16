// historia-v1 — CENA DE ABERTURA (~24 s, pode pular): câmera do próprio jogo seguindo um carro que entra na cidade pela Avenida,
// vira na rua da Praça, desvia de um zumbi e bate; tela preta; o caçador acorda ao lado do carro. Só texto + fade (barato).
// O carro é feito de caixas (sem modelo novo). Durante a cena: HUD e mãos escondidas, controles desligados, jogador sem dano.
import * as THREE from 'three';

// caminho (mundo): Av. Barão do Rio Branco descendo para o sul e a rua da Praça 7 de Setembro para o leste (map.json, ruas 148 e 46)
const CAMINHO = [[140.1, -146.3], [137.7, -134.0], [130.2, -94.3], [128.6, -86.3], [125.4, -69.2], [122.8, -57.3], [124.0, -51.5], [130.0, -48.0], [160.0, -40.4], [186.0, -33.9], [196.0, -31.4]];
const BATIDA = [197.6, -30.2], ACORDA = [196.2, -27.2]; // poste/meio-fio da praça; o jogador acorda do lado do carro (para a praça)
const DUR = { preto: 2.2, dirige: 10.5, batida: 0.6, apagado: 3.4, acorda: 5.5 };
const T1 = DUR.preto, T2 = T1 + DUR.dirige, T3 = T2 + DUR.batida, T4 = T3 + DUR.apagado, T5 = T4 + DUR.acorda;
const TEXTOS = [
  [0.3, 2.2, 'Palhoça, Santa Catarina.'],
  [2.6, 6.2, 'Você é caçador. Só estava de passagem.'],
  [6.6, 10.4, 'Três dias depois do surto, a cidade já tinha caído.'],
  [T3 + 0.6, T4 - 0.2, '…'],
  [T4 + 1.6, T5 - 0.3, 'Levanta. Você precisa sair daqui.'],
];

const CSS = `#hIntro{position:fixed;inset:0;z-index:30;pointer-events:none}
#hIntro .preto{position:absolute;inset:0;background:#000;opacity:1}
#hIntro .faixa{position:absolute;left:0;right:0;height:11vh;background:#000}#hIntro .faixa.c{top:0}#hIntro .faixa.b{bottom:0}
#hIntro .txt{position:absolute;left:50%;bottom:16vh;transform:translateX(-50%);width:min(86vw,720px);text-align:center;color:#f1ece0;font:500 clamp(16px,3.4vh,26px)/1.35 Georgia,'Times New Roman',serif;letter-spacing:.02em;text-shadow:0 2px 8px #000;opacity:0;transition:opacity .6s}
#hIntro .pular{position:absolute;top:calc(env(safe-area-inset-top,0px) + 14px);right:max(14px,env(safe-area-inset-right,0px));pointer-events:auto;border:0;border-radius:20px;padding:9px 16px;
  background:rgba(20,20,18,.7);color:#efe9dc;font:600 14px system-ui,sans-serif;box-shadow:inset 0 0 0 1px rgba(233,228,212,.3);cursor:pointer;touch-action:manipulation}
#hIntro .titulo{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);color:#e8e1cf;font:700 clamp(30px,8vh,64px) Georgia,serif;letter-spacing:.12em;opacity:0;transition:opacity 1s;text-shadow:0 3px 14px #000}`;

function carro() {
  const g = new THREE.Group(), M = (c) => new THREE.MeshLambertMaterial({ color: c });
  const lata = M(0x7a2820), vidro = M(0x1d2a33), pneu = M(0x151515), luz = new THREE.MeshBasicMaterial({ color: 0xfff2c4 }), lanterna = new THREE.MeshBasicMaterial({ color: 0xa81810 });
  const b = (w, h, d, x, y, z, m) => { const k = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); k.position.set(x, y, z); g.add(k); return k; };
  b(1.75, 0.55, 4.1, 0, 0.62, 0, lata); b(1.6, 0.5, 2.0, 0, 1.12, -0.2, vidro); b(1.62, 0.08, 1.9, 0, 1.4, -0.2, lata);
  b(0.32, 0.14, 0.04, 0.6, 0.7, 2.06, luz); b(0.32, 0.14, 0.04, -0.6, 0.7, 2.06, luz); b(0.3, 0.12, 0.04, 0.6, 0.72, -2.06, lanterna); b(0.3, 0.12, 0.04, -0.6, 0.72, -2.06, lanterna);
  b(1.8, 0.16, 0.12, 0, 0.42, 2.08, pneu); // para-choque
  const rg = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 12); rg.rotateZ(Math.PI / 2);
  for (const [x, z] of [[0.82, 1.35], [-0.82, 1.35], [0.82, -1.3], [-0.82, -1.3]]) { const r = new THREE.Mesh(rg, pneu); r.position.set(x, 0.33, z); g.add(r); }
  return g;
}

export class Intro {
  constructor(H) { this.H = H; this.G = H.G; this.t = 0; this.fim = false; }
  iniciar() {
    const G = this.G;
    if (!document.getElementById('hIntroCss')) { const s = document.createElement('style'); s.id = 'hIntroCss'; s.textContent = CSS; document.head.appendChild(s); }
    const el = this.el = document.createElement('div'); el.id = 'hIntro';
    el.innerHTML = '<div class="faixa c"></div><div class="faixa b"></div><div class="preto"></div><div class="titulo">PALHOÇA Z</div><div class="txt"></div><button type="button" class="pular">Pular ›</button>';
    document.body.appendChild(el);
    this.preto = el.querySelector('.preto'); this.txt = el.querySelector('.txt'); this.titulo = el.querySelector('.titulo');
    const pular = () => this.pular();
    el.querySelector('.pular').addEventListener('click', (e) => { e.stopPropagation(); pular(); });
    el.querySelector('.pular').addEventListener('touchend', (e) => { e.preventDefault(); e.stopPropagation(); pular(); });
    this._tecla = (e) => { if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); pular(); } };
    addEventListener('keydown', this._tecla, true);
    // estado do jogo durante a cena
    this.hud = document.getElementById('hud'); this.hud.hidden = true; this.toque = document.getElementById('touch'); if (this.toque) { this.toqueVis = this.toque.style.visibility; this.toque.style.visibility = 'hidden'; } G.input.enabled = false; G.vmScene.visible = false;
    this.visao = G.visao; G.visao = null; // nariz/ombros/borrão lateral: fora da cena
    this.hurt0 = G.player.hurt; G.player.hurt = () => {};
    this.car = carro(); G.scene.add(this.car);
    // caminho em comprimento de arco
    const L = [0]; for (let i = 1; i < CAMINHO.length; i++) L.push(L[i - 1] + Math.hypot(CAMINHO[i][0] - CAMINHO[i - 1][0], CAMINHO[i][1] - CAMINHO[i - 1][1]));
    this.L = L; this.tot = L[L.length - 1];
    this.zumbi = null; // zumbi no meio da rua (o motivo da batida)
    try { const Z = G.zombies, p = this._ponto(this.tot - 16); const z = Z._make(p[0] + 0.6, p[1] + 0.3); z.state = 'idle'; z.speed = 0; Z.list.push(z); this.zumbi = z; } catch (e) {}
    this.cam = G.camera; this.fov0 = this.cam.fov;
    this.H.sons.motor(T2 - T1 + 0.4); this._som = {};
    this.iniciada = performance.now();
  }
  _ponto(s) { const C = CAMINHO, L = this.L; s = Math.max(0, Math.min(this.tot, s)); let i = 1; while (i < L.length - 1 && L[i] < s) i++;
    const k = (s - L[i - 1]) / (L[i] - L[i - 1] || 1); return [C[i - 1][0] + (C[i][0] - C[i - 1][0]) * k, C[i - 1][1] + (C[i][1] - C[i - 1][1]) * k]; }
  quadro(dt) {
    if (this.fim) return; const G = this.G, t = (this.t += dt), cam = this.cam;
    G.input.enabled = false; G.player.hold = true;
    // texto
    let tx = ''; for (const [a, b, s] of TEXTOS) if (t >= a && t < b) tx = s;
    if (tx !== this._tx) { this._tx = tx; this.txt.style.opacity = tx ? 1 : 0; if (tx) this.txt.textContent = tx; }
    this.titulo.style.opacity = t > 0.2 && t < T1 - 0.2 ? 1 : 0;
    // carro: acelera até ~15 m/s, freia no fim (desvio do zumbi), bate
    const u = Math.max(0, Math.min(1, (t - T1) / DUR.dirige)), s = this.tot * (u < 0.85 ? u / 0.85 * 0.93 : 0.93 + (u - 0.85) / 0.15 * 0.07);
    const p = this._ponto(s), q = this._ponto(s + 2), yaw = Math.atan2(q[0] - p[0], q[1] - p[1]);
    let cx = p[0], cz = p[1], cyaw = yaw, roll = 0;
    if (u > 0.85) { const k = (u - 0.85) / 0.15; cyaw += Math.sin(k * Math.PI) * 0.55; cx += Math.cos(yaw) * 1.2 * k; } // desvia
    if (t >= T2) { cx = BATIDA[0]; cz = BATIDA[1]; cyaw = yaw + 0.62; roll = 0.06; } // batido no poste, de lado
    this.car.position.set(cx, 0, cz); this.car.rotation.set(0, cyaw, roll);
    // câmera
    let preto = 0;
    if (t < T1) { preto = 1 - Math.max(0, (t - (T1 - 0.8)) / 0.8); this._camAtras(p, yaw, 9, 3.4); }
    else if (t < T2 - 1.8) { this._camAtras(p, yaw, 7.5 - 2 * u, 2.6); }
    else if (t < T2) { // plano de lado (vê o zumbi e o desvio)
      const k = (t - (T2 - 1.8)) / 1.8; cam.position.set(BATIDA[0] - 9 + k * 2, 2.1, BATIDA[1] + 7); cam.lookAt(cx, 0.9, cz); }
    else if (t < T3) { cam.position.set(BATIDA[0] - 6, 1.9, BATIDA[1] + 6); cam.lookAt(BATIDA[0], 0.8, BATIDA[1]); G.shake(0.6); preto = (t - T2) / DUR.batida; }
    else if (t < T4) preto = 1;
    else { // acorda: deitado olhando o céu, levanta devagar, pisca
      const k = Math.min(1, (t - T4) / (DUR.acorda - 0.8)), e = k * k * (3 - 2 * k);
      const ey = 0.35 + e * 1.25; cam.position.set(ACORDA[0], ey, ACORDA[1]);
      cam.rotation.set(1.25 * (1 - e) - 0.05, -2.2 + e * 0.9, 0.35 * (1 - e), 'YXZ');
      const pis = Math.max(0, Math.sin((t - T4) * 2.4)) ** 6 * (1 - e) * 0.9; preto = Math.max(1 - Math.min(1, (t - T4) / 0.9), pis);
    }
    this.preto.style.opacity = preto.toFixed(3);
    if (this.zumbi && !this.zumbi.dead) { this.zumbi.state = 'idle'; this.zumbi.runner = false; this.zumbi.speed = 0; }
    // sons
    const S = this.H.sons, so = this._som;
    if (t > T2 - 1.0 && !so.freada) { so.freada = 1; S.freada(); }
    if (t > T2 && !so.batida) { so.batida = 1; S.batida(); }
    if (t > T3 + 1 && !so.c1) { so.c1 = 1; S.coracao(); } if (t > T3 + 2.2 && !so.c2) { so.c2 = 1; S.coracao(); }
    if (t > T4 + 0.3 && !so.c3) { so.c3 = 1; S.coracao(); }
    if (t >= T5) this.terminar();
  }
  _camAtras(p, yaw, atras, alto) { const cam = this.cam; cam.position.set(p[0] - Math.sin(yaw) * atras, alto, p[1] - Math.cos(yaw) * atras); cam.lookAt(p[0] + Math.sin(yaw) * 6, 1.0, p[1] + Math.cos(yaw) * 6); }
  pular() { if (this.fim) return; this.pulou = true; this.terminar(); }
  terminar() {
    if (this.fim) return; this.fim = true; const G = this.G, P = G.player;
    removeEventListener('keydown', this._tecla, true);
    this.el.remove(); this.hud.hidden = false; if (this.toque) this.toque.style.visibility = this.toqueVis || ''; G.input.enabled = true; G.vmScene.visible = true; G.visao = this.visao; G.player.hurt = this.hurt0;
    G.scene.remove(this.car); carroBatido(G); // o carro batido fica na rua (com colisão)
    if (this.zumbi) { this.zumbi.speed = 0.9 + Math.random() * 0.7; }
    // o jogador acorda ao lado do carro (como no teleporte do diagnóstico: segura até as colisões do lugar ficarem prontas)
    try { const y = 0.86 + (G.piso ? Math.max(0, G.piso.y(ACORDA[0], ACORDA[1]) || 0) : 0); G.world.ready = false;
      P.body.setTranslation({ x: ACORDA[0], y, z: ACORDA[1] }, true); P.body.setNextKinematicTranslation({ x: ACORDA[0], y, z: ACORDA[1] });
      P.pos.set(ACORDA[0], y - 0.83, ACORDA[1]); P._prev.set(ACORDA[0], y, ACORDA[1]); P._cur.set(ACORDA[0], y, ACORDA[1]); P.eye.set(ACORDA[0], y, ACORDA[1]); P.vy = 0;
      P.yaw = P.tYaw = -1.3 + Math.PI; P.pitch = P.tPitch = 0; } catch (e) { console.error('intro', e); }
    this.duracao = this.t;
    this.H.fimIntro();
    G.toast('Você sobreviveu à batida. Procure abrigo e comida.', 3.5);
  }
}
// carro batido parado na rua da praça (depois da abertura e em toda carga seguinte da história): caixas + 1 colisor fixo
export function carroBatido(G) {
  if (G._carroBatido) return G._carroBatido;
  const p = CAMINHO[CAMINHO.length - 2], q = CAMINHO[CAMINHO.length - 1], yaw = Math.atan2(q[0] - p[0], q[1] - p[1]) + 0.62;
  const c = carro(); c.position.set(BATIDA[0], 0, BATIDA[1]); c.rotation.set(0, yaw, 0.06); c.name = 'carroBatido'; G.scene.add(c);
  c.children[0].scale.set(1, 0.85, 0.93); // capô amassado
  try { const RA = G.zombies && G.zombies.R; if (RA) { const b = G.rw.createRigidBody(RA.RigidBodyDesc.fixed().setTranslation(BATIDA[0], 0.7, BATIDA[1]).setRotation(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, 0))));
    G.rw.createCollider(RA.ColliderDesc.cuboid(0.88, 0.7, 2.05), b); } } catch (e) { console.warn('carro batido sem colisão', e); }
  return (G._carroBatido = c);
}
export const DURACAO_INTRO = T5;
