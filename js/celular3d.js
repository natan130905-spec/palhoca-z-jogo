// mapa-v2/v3 — o celular em 3D nas mãos do personagem (1ª pessoa): aparelho pequeno em pé (retrato) no MEIO da tela, logo acima da barra
// rápida; parado = duas mãos, andando = só a direita (a esquerda solta e desce), com troca suave. Desenhado na cena das mãos (vmScene:
// não atravessa paredes), camada 1, num canvas HD próprio (ver _hd). A tela é um <canvas> (TelaCel) usado como CanvasTexture;
// tocar/clicar no aparelho vira coordenada da tela por raio (Raycaster na câmera das mãos) → TelaCel/app.
// MÃOS (merge com a branch das mãos): NÃO mexe em maos.js. Usa só a API que já existe: Maos.atualizar(P, modelo, 2, visao) com
// Maos.pegadaFogo = pegada do celular (a mesma entrada que armas_jogo.js usa para as armas de fogo) — chamada DEPOIS do Player, então
// sobrescreve os ossos do quadro; os punhos (D e E) são postos no frame do aparelho e os braços refeitos com Maos._braco3. Se maos.js mudar a assinatura de
// atualizar/_braco3/pegadaFogo, ajustar só _mao() aqui.
// Sem marca: corpo prata liso, sem logo/nome; câmera de pontinho na tela e alto-falante na borda de cima.
import * as THREE from 'three';
import { PEGADA_CELULAR } from './celular_pegada.js';
import { ATM } from './atmos.js';

// fundo com o celular aberto: 'leve' = mundo levemente borrado (PADRÃO desde a mapa-v3; o borrão é um elemento entre o canvas do jogo e
// a HUD, com um furo em volta do celular e das mãos) · 'nenhum' = mundo nítido
export const FUNDO_CEL = 'leve';
export const DIM = { w: 0.071, h: 0.150, d: 0.0082, r: 0.0095, bev: 0.0011 };
// tela lógica (px) do vidro inteiro; o canvas tem W·K × H·K pixels. K acompanha o maior tamanho que o aparelho ocupa na tela (pose
// "perto", ~62% da altura) × devicePixelRatio, com folga de 20%: ≥ 1 texel por pixel físico. Mínimo 2,5, máximo 4.
export const TELA = { W: 160, H: 344, K: 2.5 };
try { const dpr = Math.min(3, window.devicePixelRatio || 1), alvo = 0.62 * Math.min(innerHeight, innerWidth * 1.2) * dpr * 1.2 / 344;
  TELA.K = Math.max(2.5, Math.min(4, Math.ceil(alvo * 2) / 2)); } catch (e) {}
// poses na câmera: altura na tela (fração da altura), giro (rx = topo para longe, ry = virar, rz = topo para a esquerda), nx = centro
// horizontal em NDC (0 = meio da tela). ny é calculado: o aparelho fica logo acima da barra rápida (limiteBaixo) e nunca cobre ela.
// 'mao' = segurando (tela inicial); 'perto' = trouxe para perto para ler o mapa; 'duas' = ajuste do giro quando as duas mãos seguram.
export const POSES_CEL = {
  mao: { nx: 0, alt: 0.38, rx: -0.26, ry: -0.08, rz: 0.1 },
  perto: { nx: 0, alt: 0.56, rx: -0.14, ry: -0.04, rz: 0.05 },
  duas: { rx: -0.2, ry: 0, rz: 0 },
  bolso: { nx: 0.75, ny: -1.75, alt: 0.42, rx: 0.4, ry: -0.6, rz: -0.35 },
};
// mãos no aparelho (mapa-v4): pegadas RESOLVIDAS no Blender sobre a forma exata do aparelho (tools/mapa/pegada_celular.py → celular_pegada.js,
// mesma máquina das pegadas das armas da armas-v2.2): os dedos fecham até encostar nas costas/laterais, nada atravessa, o polegar fica
// sobre o vidro (repouso 3 mm acima; toque = polpa no vidro). Cada pose = dedos (q) + H (aparelho na mão): punho = aparelho · H⁻¹.
//  cel_uma  = andando, só a direita: aparelho na palma, dedos atravessando as costas na diagonal, pontas na lateral esquerda.
//  cel_duas = parado, duas mãos: cada mão na lateral de baixo; a esquerda é o espelho da direita (aparelho simétrico).
// maos.js recebe uma pegada qualquer só para montar os alvos (E: null = esquerda solta); depois os punhos e os dedos são postos aqui
// (sem mexer em maos.js) e os braços refeitos com Maos._braco3.
export const PEGADA_CEL = { D: { p: [0, 0, 0], eixo: [0, 1, 0], costas: [0, 0, -1], r: 0.012, pose: 'segura' }, E: null };
const _M = new THREE.Matrix4();
function _poseCel(n) { const P = PEGADA_CELULAR[n], q = Float32Array.from(P.q);
  for (let i = 0; i < 60; i += 4) if (q[i + 3] < 0) for (let k = 0; k < 4; k++) q[i + k] = -q[i + k]; // w ≥ 0 (mistura sem trocar de lado)
  const H = new THREE.Matrix4().fromArray(P.H), He = H.clone(), e = He.elements; e[1] = -e[1]; e[2] = -e[2]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12];
  return { q, Hi: H.clone().invert(), HiE: He.invert() }; }
export const MAOS_CEL = { uma: _poseCel('cel_uma'), umaT: _poseCel('cel_uma_toque'), duas: _poseCel('cel_duas'), duasT: _poseCel('cel_duas_toque') };
// mistura de quaternions por osso (a, b: 60 floats; mesmo hemisfério) → out
function _misturaF(out, a, b, t) { for (let i = 0; i < 60; i += 4) { const sg = a[i] * b[i] + a[i + 1] * b[i + 1] + a[i + 2] * b[i + 2] + a[i + 3] * b[i + 3] < 0 ? -1 : 1;
  for (let k = 0; k < 4; k++) out[i + k] = a[i + k] + (sg * b[i + k] - a[i + k]) * t; } return out; }
// troca parado (duas mãos) ↔ andando (uma mão): rampa linear de TROCA_S segundos passada por smoothstep (começa e termina devagar)
export const TROCA_S = 0.38;
// mão esquerda solta (andando): desce e vai um pouco para a frente/centro, saindo de baixo da vista (m, na câmera)
export const BAIXA_E = [0.05, -0.24, 0.06];
// maos-v23: largura (px CSS) da borda suave do canvas HD
export const HD_BORDA = 14;
const VAZIO = Object.freeze({});
const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

function forma(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

export class Celular3D {
  constructor(G, tela) {
    this.G = G; this.tela = tela; this.visivel = false; this.perto = 0; this.toqueT = 0; this.t = 0;
    this.pegada = PEGADA_CEL; this.a = 0; this.hsC = 0; this.m2 = 0; this.w2 = 0; this.parado = true; this.limiteBaixo = -0.7;
    const D = DIM;
    this.raiz = new THREE.Group(); this.raiz.name = 'celular3d'; this.raiz.visible = false;
    this.tel = new THREE.Group(); this.raiz.add(this.tel);
    // corpo: retângulo de cantos redondos extrudado, bordas chanfradas (prata)
    const prof = D.d - 2 * D.bev;
    const gCorpo = new THREE.ExtrudeGeometry(forma(D.w - 2 * D.bev, D.h - 2 * D.bev, D.r - D.bev), { depth: prof, bevelEnabled: true, bevelThickness: D.bev, bevelSize: D.bev, bevelSegments: 2, curveSegments: 5 });
    gCorpo.translate(0, 0, -prof / 2);
    const matCorpo = new THREE.MeshPhongMaterial({ color: 0xb8bcc1, specular: 0x6a6e73, shininess: 60 });
    this.corpo = new THREE.Mesh(gCorpo, matCorpo); this.tel.add(this.corpo);
    // botões laterais e câmera de trás (mesma malha do corpo seria melhor; 2 malhas pequenas a mais)
    const gB = new THREE.BoxGeometry(0.0016, 0.022, 0.0034); const bt = new THREE.Mesh(gB, matCorpo); bt.position.set(D.w / 2 + 0.0004, 0.03, 0); this.tel.add(bt);
    const bt2 = new THREE.Mesh(new THREE.BoxGeometry(0.0016, 0.03, 0.0034), matCorpo); bt2.position.set(-D.w / 2 - 0.0004, 0.036, 0); this.tel.add(bt2);
    const cam = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.024, 0.0018), new THREE.MeshPhongMaterial({ color: 0x2a2d31, specular: 0x333333, shininess: 30 }));
    cam.position.set(-D.w / 2 + 0.017, D.h / 2 - 0.018, -D.d / 2 - 0.0008); this.tel.add(cam);
    // vidro da frente = tela (canvas), cantos redondos; UV normalizado 0..1 no retângulo do vidro
    const gw = D.w - 2 * D.bev - 0.0006, gh = D.h - 2 * D.bev - 0.0006;
    const gV = new THREE.ShapeGeometry(forma(gw, gh, D.r - D.bev - 0.0003), 6), uv = gV.attributes.uv, pos = gV.attributes.position;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, pos.getX(i) / gw + 0.5, pos.getY(i) / gh + 0.5);
    gV.translate(0, 0, prof / 2 + D.bev + 0.00012);
    this.vidroW = gw; this.vidroH = gh; this.vidroZ = prof / 2 + D.bev + 0.00012;
    this.tex = new THREE.CanvasTexture(tela.cv); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.anisotropy = 4;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter; this.tex.generateMipmaps = true;
    // maos-v23: a tela tem LUZ PRÓPRIA — sem tom (toneMapped), sem névoa e sem a gradação de cor do jogo (atmos.js põe a gradação, com a
    // vinheta, no fim de todo material, dentro do trecho da névoa): o vidro mostra a textura como ela é, igual de dia e de noite
    const matV = new THREE.MeshBasicMaterial({ map: this.tex, toneMapped: false, fog: false });
    matV.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', ''); };
    matV.customProgramCacheKey = () => 'pz_vidro_cel';
    this.vidro = new THREE.Mesh(gV, matV);
    this.tel.add(this.vidro);
    this.tri = [gCorpo, gB, gV].reduce((t, g) => t + (g.index ? g.index.count : g.attributes.position.count) / 3, 0) + 24;
    this.raiz.traverse(o => o.layers.set(1)); // desenhado só no canvas HD (ver _hd)
    if (G.vmScene) G.vmScene.add(this.raiz);
    this._v = new THREE.Vector3(); this._q = new THREE.Quaternion(); this._e = new THREE.Euler(0, 0, 0, 'YXZ');
    this.ray = new THREE.Raycaster(); this._n = new THREE.Vector2(); this._pl = new THREE.Plane(); this._m = new THREE.Matrix4();
  }
  // pose do aparelho na câmera (vmRoot do jogador): a = 0 guardado (bolso) … 1 na mão; perto 0..1; w2 = duas mãos 0..1; bob do passo
  posar(P, a, perto) {
    const cam = this.G.vmCam || this.G.camera, asp = cam.aspect || 2, tanV = Math.tan((cam.fov || 65) / 2 * Math.PI / 180);
    const A = POSES_CEL.mao, B = POSES_CEL.perto, Z = POSES_CEL.bolso, W2 = POSES_CEL.duas, e = ss(a), k = ss(perto), w2 = this.w2;
    const v = (c) => { let m = lerp(A[c], B[c], k); if (W2[c] !== undefined) m = lerp(m, W2[c] + (B[c] - A[c]) * k, w2); return lerp(Z[c], m, e); };
    const alt = v('alt'), d = DIM.h / (2 * alt * tanV);
    // logo acima da barra rápida: borda de baixo do aparelho (com a inclinação: altura projetada ≈ 1,13 × alt) + folga
    const lim = this.limiteBaixo ?? -0.7, nyM = lim + alt * 1.13 + 0.035;
    const ny = lerp(Z.ny, nyM, e);
    let x = v('nx') * tanV * asp * d, y = ny * tanV * d;
    // passo (balanço suavizado: entra e sai devagar) e respiração (mesma fase do balanço dos ombros em maos.js)
    const hs = this.hsC, ph = P.bob || 0, B0 = P.bobMul ?? 1;
    const resp = Math.sin(P.breathT || 0) * 0.0015;
    x += Math.sin(ph) * 0.006 * hs * B0; y += -Math.abs(Math.cos(ph)) * 0.008 * hs * B0 + resp;
    const rz = v('rz') + Math.sin(ph) * 0.035 * hs * B0, rx = v('rx') + Math.sin(ph * 2) * 0.02 * hs * B0;
    // toque: o aparelho afunda um tiquinho quando o polegar aperta
    const zt = -0.0025 * this.toqueT;
    this.tel.position.set(x, y, -d + zt);
    this.tel.rotation.copy(this._e.set(rx, v('ry'), rz, 'YXZ'));
    this.tel.updateMatrix();
    this.raiz.position.copy(P.vmRoot.position); this.raiz.quaternion.copy(P.vmRoot.quaternion);
    this.raiz.updateMatrixWorld(true);
  }
  // punho = aparelho · H⁻¹ (no espaço do vmRoot, como os alvos de maos.js)
  _punho(Hi, p, q) { _M.multiplyMatrices(this.tel.matrix, Hi).decompose(p, q, this._T.s); }
  // mãos segurando (API de maos.js, sem mexer nele): direita = mistura uma mão ↔ duas mãos; esquerda = solta (pose de maos.js) ↔ segurando.
  // Toque: os dedos do polegar que toca vão da pose de repouso (3 mm acima do vidro) para a de toque (polpa no vidro) com toqueT.
  _mao(P) {
    const M = P.maos; if (!M || !M.atualizar) return;
    // M.o = deslocamentos da animação da arma (recarregar, golpe…): neutros enquanto segura o celular
    const antes = M.pegadaFogo, oAntes = M.o; M.pegadaFogo = this.pegada; M.o = VAZIO;
    try { M.atualizar(P, this.tel, 2, this.G.visao); } finally { M.pegadaFogo = antes; M.o = oAntes; }
    if (!M._alvos || !M._alvos.D || !M._alvos.E || !M._S) return;
    const T = this._T || (this._T = { s: new THREE.Vector3(), p: new THREE.Vector3(), q: new THREE.Quaternion(), f1: new Float32Array(60), f2: new Float32Array(60) });
    const w = this.w2, D = M._alvos.D, E = M._alvos.E, C = MAOS_CEL;
    const fq = !!M.poseQ; // dedos em quaternions (mãos V3.1); sem isso fica a pose de maos.js
    const wE = this.wE = w * ss((this.a - 0.6) / 0.4), ladoE = this.toqueLado === 'E' && wE > 0.5, tq = this.toqueT;
    // direita
    this._punho(C.uma.Hi, D.p, D.q);
    if (fq) _misturaF(T.f1, C.uma.q, C.umaT.q, ladoE ? 0 : tq);
    if (w > 0.0005) { this._punho(C.duas.Hi, T.p, T.q); D.p.lerp(T.p, w); D.q.slerp(T.q, w); if (fq) { _misturaF(T.f2, C.duas.q, C.duasT.q, ladoE ? 0 : tq); _misturaF(D.f, T.f1, T.f2, w); } }
    else if (fq) D.f.set(T.f1);
    // esquerda: solta = a pose de maos.js baixada para fora da vista (BAIXA_E, na câmera) → segurando a outra lateral (espelho da direita).
    // Só entra quando o aparelho já saiu do bolso (wE).
    E.p.x += BAIXA_E[0]; E.p.y += BAIXA_E[1]; E.p.z += BAIXA_E[2];
    if (wE > 0.0005) { this._punho(C.duas.HiE, T.p, T.q); E.p.lerp(T.p, wE); E.q.slerp(T.q, wE);
      if (fq) { _misturaF(T.f2, C.duas.q, C.duasT.q, ladoE ? tq : 0); _misturaF(E.f, E.f, T.f2, wE); } }
    D.livre = 0; E.livre = Math.min(1, 2 * (1 - wE)); D.cabo = E.cabo = null; // maos-v24: a esquerda chegando segue com o pulso limitado até a metade do caminho
    // maos-v23: as mãos no aparelho não giram no pulso (o aparelho é rígido); a solta sim
    if (M.v3) { M._braco3('D', M._S.D, D); M._braco3('E', M._S.E, E); } else { M._braco('D', M._S.D, D); M._braco('E', M._S.E, E); }
    for (const b of M.ossosList) b.updateMatrix();
  }
  // parado ↔ andando: balanço suavizado e rampa das duas mãos (contínuas, sem salto de um quadro para outro)
  _andar(P, dt) {
    const h = Math.min(1, Math.max(0, P.hsS || 0));
    this.hsC += (h - this.hsC) * Math.min(1, dt * 4);
    if (this.parado && this.hsC > 0.2) this.parado = false; else if (!this.parado && this.hsC < 0.12) this.parado = true;
    this.m2 = Math.max(0, Math.min(1, this.m2 + (this.parado ? 1 : -1) * dt / TROCA_S));
    this.w2 = ss(this.m2);
  }
  // por quadro, depois do Player (main.js: celular.update vem depois de player.update)
  quadro(P, a, perto, dt) {
    const vis = a > 0.001 && !P.dead;
    this.raiz.visible = vis; this.visivel = vis;
    if (!vis) { this.m2 = this.w2 = 0; this.hsC = Math.min(1, P.hsS || 0); this.parado = this.hsC < 0.12; this._hd(false); return; }
    dt = Math.min(dt, 0.1); // quadro muito lento: a animação anda no máximo 0,1 s por quadro (sem pulo de pose)
    this.toqueT = Math.max(0, this.toqueT - dt * 6);
    this.a = a; this._andar(P, dt);
    this.posar(P, a, perto);
    if (P.vm) for (const m of P.vm) m.visible = false; // a arma some enquanto o celular está na mão
    this._maos = P.maos; this._mao(P);
    this._hd(true);
  }
  // NITIDEZ: o jogo pode desenhar com razão de pixels < devicePixelRatio (modo Leve). O aparelho fica na camada 1 (a câmera das mãos do
  // jogo só vê a camada 0) e é desenhado aqui, num canvas próprio em resolução cheia (devicePixelRatio) do tamanho do aparelho + polegares,
  // por cima do canvas do jogo e do borrão e por baixo da HUD. As mãos também são desenhadas nele (o polegar fica na frente da tela).
  // A câmera recorta o mesmo pedaço da vista (setViewOffset). Sem WebGL extra disponível: o aparelho volta para a camada 0 (canvas do jogo).
  _hd(on) {
    if (!on) { if (this.cvHD && !this.cvHD.hidden) this.cvHD.hidden = true; return; }
    if (this.hdFalhou) return;
    const G = this.G;
    if (!this.rHD) {
      try {
        const cv = this.cvHD = document.createElement('canvas'); cv.id = 'celHD';
        cv.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;pointer-events:none;z-index:1';
        // maos-v23: borda SUAVE (HD_BORDA px): o canvas HD some aos poucos nas 4 bordas e por baixo aparece a mesma mão no canvas do jogo
        // (sem retângulo nítido). A caixa (caixaHDCliente) já tem HD_BORDA a mais de cada lado: o aparelho nunca cai na faixa que some.
        const b = HD_BORDA + 'px', g = (d) => `linear-gradient(${d},transparent,#000 ${b},#000 calc(100% - ${b}),transparent)`, mk = `${g('to right')},${g('to bottom')}`;
        cv.style.webkitMaskImage = mk; cv.style.maskImage = mk; cv.style.webkitMaskComposite = 'source-in'; cv.style.maskComposite = 'intersect';
        const ref = document.getElementById('celVinheta') || G.renderer.domElement; ref.after(cv);
        this.rHD = new THREE.WebGLRenderer({ canvas: cv, alpha: true, antialias: !G.mobile, powerPreference: 'high-performance' });
        this.rHD.setClearColor(0x000000, 0); this.rHD.autoClear = true;
        this.camHD = new THREE.PerspectiveCamera(); this.camHD.layers.enable(1);
        this.tex.anisotropy = this.rHD.capabilities.getMaxAnisotropy();
      } catch (e) { console.warn('celular HD', e); this.hdFalhou = true; this.raiz.traverse(o => o.layers.set(0)); return; }
    }
    const k0 = this.caixaHDCliente(); if (!k0) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1), vw = innerWidth, vh = innerHeight;
    const [x0, y0, x1, y1] = k0;
    if (x1 - x0 < 2 || y1 - y0 < 2) { this.cvHD.hidden = true; return; }
    const w = x1 - x0, h = y1 - y0, wp = Math.round(w * dpr), hp = Math.round(h * dpr);
    const cv = this.cvHD, st = cv.style; cv.hidden = false;
    if (cv.width !== wp || cv.height !== hp) { this.rHD.setPixelRatio(1); this.rHD.setSize(wp, hp, false); }
    const k = x0 + ',' + y0 + ',' + w + ',' + h; if (this._hdk !== k) { this._hdk = k; st.left = x0 + 'px'; st.top = y0 + 'px'; st.width = w + 'px'; st.height = h + 'px'; }
    const R = G.renderer, cam = this.camHD, vc = G.vmCam;
    this.rHD.toneMapping = R.toneMapping; this.rHD.toneMappingExposure = R.toneMappingExposure; this.rHD.outputColorSpace = R.outputColorSpace;
    cam.fov = vc.fov; cam.near = vc.near; cam.far = vc.far; cam.aspect = vw / vh;
    cam.setViewOffset(vw * dpr, vh * dpr, x0 * dpr, y0 * dpr, wp, hp);
    cam.position.copy(G.camera.position); cam.quaternion.copy(G.camera.quaternion); cam.updateMatrixWorld();
    // maos-v23: vinheta da gradação (atmos.js) com as coordenadas da TELA INTEIRA: gl_FragCoord aqui é do canvas HD (pedaço da tela, em
    // devicePixelRatio). Antes usava 1/(tamanho do canvas do jogo) com a origem no canto do canvas HD: o alto do canvas ficava preto
    const B = ATM.gradeB, Dd = ATM.gradeD, bx = B.x, by = B.y;
    B.x = 1 / (vw * dpr); B.y = 1 / (vh * dpr); Dd.x = x0 * dpr; Dd.y = (vh - y1) * dpr;
    try { this.rHD.render(G.vmScene, cam); } finally { B.x = bx; B.y = by; Dd.x = 0; Dd.y = 0; }
    this.caixaHD = { x: x0, y: y0, w, h, dpr };
  }
  // caixa do canvas HD (px da página, [x0, y0, x1, y1] inteiros, presa na tela): aparelho + 22 % / 8 % + os DEDOS e POLEGARES que seguram
  // (mapa-v4: o polegar dá a volta na borda e passava da folga fixa; a parte de fora era desenhada só no canvas do jogo, mais baixo).
  caixaHDCliente() {
    const c = this.caixaCliente(); if (!c) return null;
    const vw = innerWidth, vh = innerHeight, mx = c.w * 0.22, my = c.h * 0.08;
    let x0 = c.x - mx, y0 = c.y - my, x1 = c.x + c.w + mx, y1 = c.y + c.h + my;
    const M = this.G.player?.maos || this._maos, cam = this.G.vmCam, cv = this.G.renderer?.domElement;
    if (M && M.ossos && M.ossosList && cam && cv) {
      if (M.raiz) M.raiz.updateMatrixWorld(true); // ossos deste quadro (_mao acabou de pôr)
      const r = cv.getBoundingClientRect(), t = Math.tan((cam.fov || 65) * Math.PI / 360), lados = (this.wE || 0) > 0.02 ? ['D', 'E'] : ['D'];
      for (const L of lados) for (const n of ['pa', 'pb', 'pc', 'd0c', 'd1c', 'd2c', 'd3c', 'd0b', 'd3b']) {
        const b = M.ossosList[M.ossos[n + L]]; if (!b) continue;
        const v = this._v.setFromMatrixPosition(b.matrixWorld), z = -v.clone().applyMatrix4(cam.matrixWorldInverse).z; v.project(cam);
        const px = r.left + (v.x + 1) / 2 * r.width, py = r.top + (1 - v.y) / 2 * r.height, rp = (n === 'pc' ? 0.03 : 0.016) / Math.max(0.05, z) / t * r.height / 2;
        x0 = Math.min(x0, px - rp); y0 = Math.min(y0, py - rp); x1 = Math.max(x1, px + rp); y1 = Math.max(y1, py + rp);
      }
    }
    x0 -= HD_BORDA; y0 -= HD_BORDA; x1 += HD_BORDA; y1 += HD_BORDA; // faixa da borda suave (ver _hd)
    return [Math.max(0, Math.floor(x0)), Math.max(0, Math.floor(y0)), Math.min(vw, Math.ceil(x1)), Math.min(vh, Math.ceil(y1))];
  }
  // retângulo (página) que cobre o aparelho, as duas mãos e os braços até os ombros: furo do borrão de fundo (o borrão nunca pega
  // celular nem mãos). Pontos no espaço da câmera: punhos (± 7 cm), cotovelos aproximados e ombros.
  caixaMaos() {
    const G = this.G, M = G.player?.maos, cam = G.vmCam, cv = G.renderer?.domElement, c = this.caixaCliente(); if (!c || !cam || !cv) return c;
    let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h;
    if (M && M._alvos && M._S) {
      const r = cv.getBoundingClientRect(), mw = this.raiz.matrixWorld, pts = [];
      for (const L of ['D', 'E']) { const a = M._alvos[L], s = M._S[L]; if (!a || !s) continue;
        pts.push([a.p.x, a.p.y, a.p.z, 0.07], [(a.p.x + s.x) / 2, (a.p.y + s.y) / 2, (a.p.z + s.z) / 2, 0.06], [s.x, s.y, s.z, 0.06]); }
      for (const [x, y, z, rad] of pts) {
        const v = this._v.set(x, y, z).applyMatrix4(mw).project(cam), px = r.left + (v.x + 1) / 2 * r.width, py = r.top + (1 - v.y) / 2 * r.height;
        const rp = rad / Math.max(0.05, -z) / Math.tan((cam.fov || 65) * Math.PI / 360) * r.height / 2; // raio em px
        x0 = Math.min(x0, px - rp); y0 = Math.min(y0, py - rp); x1 = Math.max(x1, px + rp); y1 = Math.max(y1, py + rp);
      }
    }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // densidade da tela: texels do canvas da tela por pixel físico na tela (altura do vidro projetada)
  densidade() {
    const a = this.pontoCliente(TELA.W / 2, 0), b = this.pontoCliente(TELA.W / 2, TELA.H); if (!a || !b) return null;
    const dpr = window.devicePixelRatio || 1, px = Math.hypot(b[0] - a[0], b[1] - a[1]) * dpr;
    const fis = this.hdFalhou ? px * (this.G.renderer.getPixelRatio() / dpr) : px; // pixels que de fato desenham o vidro
    return { texels: this.tela.cv.height, pxFisicos: +px.toFixed(0), pxDesenho: +fis.toFixed(0), texelPorPx: +(this.tela.cv.height / fis).toFixed(2), hd: !this.hdFalhou };
  }
  atualizarTextura() { this.tex.needsUpdate = true; }
  tocar(lx) { this.toqueT = 1; this.toqueLado = lx !== undefined && lx < TELA.W / 2 ? 'E' : 'D'; }
  // ponto do mundo da câmera → cliente (px da página). lx, ly em px lógicos da tela (TELA)
  pontoCliente(lx, ly) {
    const G = this.G, cam = G.vmCam, cv = G.renderer?.domElement; if (!cam || !cv) return null;
    cam.position.copy(G.camera.position); cam.quaternion.copy(G.camera.quaternion); cam.updateMatrixWorld();
    const v = this._v.set((lx / TELA.W - 0.5) * this.vidroW, (0.5 - ly / TELA.H) * this.vidroH, this.vidroZ).applyMatrix4(this.vidro.matrixWorld).project(cam);
    const r = cv.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height];
  }
  // retângulo do aparelho na página (para a camada de toque e o botão ✕)
  caixaCliente() {
    const D = DIM, pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    const G = this.G, cam = G.vmCam, cv = G.renderer?.domElement; if (!cam || !cv) return null;
    cam.position.copy(G.camera.position); cam.quaternion.copy(G.camera.quaternion); cam.updateMatrixWorld();
    const r = cv.getBoundingClientRect();
    for (const [sx, sy] of pts) { const v = this._v.set(sx * D.w / 2, sy * D.h / 2, D.d / 2).applyMatrix4(this.tel.matrixWorld).project(cam);
      const cx = r.left + (v.x + 1) / 2 * r.width, cy = r.top + (1 - v.y) / 2 * r.height; x0 = Math.min(x0, cx); y0 = Math.min(y0, cy); x1 = Math.max(x1, cx); y1 = Math.max(y1, cy); }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  // cliente → px lógicos da tela: raio da câmera das mãos contra o plano do vidro (funciona também arrastando para fora do aparelho)
  logico(clientX, clientY) {
    const G = this.G, cam = G.vmCam, cv = G.renderer?.domElement; if (!cam || !cv) return null;
    const r = cv.getBoundingClientRect();
    this._n.set((clientX - r.left) / r.width * 2 - 1, -((clientY - r.top) / r.height * 2 - 1));
    cam.position.copy(G.camera.position); cam.quaternion.copy(G.camera.quaternion); cam.updateMatrixWorld();
    this.ray.setFromCamera(this._n, cam);
    const mw = this.vidro.matrixWorld, n = this._v.set(0, 0, 1).transformDirection(mw), p0 = new THREE.Vector3(0, 0, this.vidroZ).applyMatrix4(mw);
    this._pl.setFromNormalAndCoplanarPoint(n, p0);
    const hit = new THREE.Vector3(); if (!this.ray.ray.intersectPlane(this._pl, hit)) return null;
    hit.applyMatrix4(this._m.copy(mw).invert());
    const lx = (hit.x / this.vidroW + 0.5) * TELA.W, ly = (0.5 - hit.y / this.vidroH) * TELA.H;
    return [lx, ly, lx >= 0 && ly >= 0 && lx <= TELA.W && ly <= TELA.H];
  }
}
