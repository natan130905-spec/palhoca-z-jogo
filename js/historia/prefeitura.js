// intro-v1 — OSNI, DA PREFEITURA (1º contato da história + tutorial curto).
// Depois da batida, o Osni (servidor das Obras, colete laranja com faixas, prancheta, capacete branco; texto genérico "PREFEITURA",
// sem brasão) está no meio da praça tentando montar uma barricada de cavaletes, cercado por 3 zumbis (zumbis comuns do jogo; só o
// ALVO deles é guiado aqui até eles perceberem o jogador — a IA é a mesma). Salvar = nenhum desses zumbis vivo a menos de 14 m dele.
// Se demorar, ele cai ferido (ajoelhado) mas não morre: a história não quebra. Depois ele fala (legenda + voz sintetizada, sem
// palavras gravadas) sobre formar um bando, entra como o 1º sobrevivente, segue o jogador e passa objetivos curtos, um de cada vez
// (painel no canto + ponto na tela + bússola + alfinete no mapa do celular). "Pular" some com o painel; o jogo nunca trava.
// Save: historia.s.tut = { etapa, osni: 'luta'|'salvo'|'segue'|'base', ferido, pulou, fim }.
import * as THREE from 'three';
import { carregarPersonagem, Personagem } from './chefe_modelo.js';

export const OSNI = [186.7, -21.5];
const NOME = 'Osni (Prefeitura)';
const FALAS = [
  'Ó-lhó-lhó! Chegaste na hora, querido. Mais um pouco e eles me jantavam.',
  'Sou o Osni, da Prefeitura. Das Obras. Me mandaram fechar a praça com cavalete… olha no que deu.',
  'A cidade caiu. Ninguém vem buscar a gente, não. Nem Defesa Civil, nem nada.',
  'Mas tem gente viva espalhada por aí: na Rodoviária, nas casas, no mercado…',
  'Tás tolo de ficar sozinho? Sozinho ninguém dura. A gente tem que formar um bando. Ficar junto.',
  'Primeiro uma base: um prédio pra gente se trancar. Marca ali no teu celular.',
  'E escuta o rádio: deixei a frequência da Prefeitura aberta. Quem pedir socorro, a gente vai buscar.',
  'Eu vou contigo. Barricada é comigo. Bora, abre esse celular aí!',
];
// integracao-7: arquivo de voz de cada fala (sons/voz/, mesma ordem de FALAS)
const VOZ = FALAS.map((_, i) => 'osni_' + i);
const FALA_FERIDO = 'Ai, ai… me pegaram de jeito. Mas tô vivo, graças a ti, querido.';
// etapas do tutorial (depois de salvar e conversar)
const ETAPAS = [
  { id: 'salvar', txt: 'Salve o homem da Prefeitura na praça', dica: 'Mate os zumbis em volta dele.' },
  { id: 'falar', txt: 'Fale com o Osni', dica: 'Chegue perto dele.' },
  { id: 'celular', txt: 'Abra o celular', dica: { pc: 'Tecla M.', mob: 'Toque no minimapa.' } },
  { id: 'radio', txt: 'Abra o app Rádio', dica: 'As missões dos sobreviventes chegam por lá.' },
  { id: 'mapa', txt: 'Veja a missão no Mapa', dica: 'O alfinete vermelho é onde pediram socorro.' },
  { id: 'base', txt: 'Escolha uma base', dica: 'Celular → Rádio → Escolher base, e toque num prédio.' },
  { id: 'construir', txt: 'Construa uma fogueira (2 tábuas)', dica: { pc: 'Tecla B → Fogo → Fogueira.', mob: 'Inventário → Construção da base → Fogueira.' } },
  { id: 'agachar', txt: 'Passe agachado perto de um zumbi', dica: { pc: 'Tecla C para agachar. Agachado eles demoram a te notar.', mob: 'Botão de agachar. Agachado eles demoram a te notar.' } },
];
const CSS = `
#hObj{position:fixed;left:var(--sl,12px);top:calc(var(--st,8px) + 84px);max-width:min(42vw,310px);z-index:4;pointer-events:none;background:rgba(12,14,11,.84);border-radius:8px;
  box-shadow:inset 0 0 0 1px rgba(232,185,35,.4);padding:7px 34px 8px 10px;color:#efe9dc;font:600 13px/1.3 system-ui,sans-serif}
#hObj[hidden]{display:none}#hObj b{display:block;color:#e8b923;font-size:11px;letter-spacing:.08em;text-transform:uppercase}
#hObj small{display:block;margin-top:2px;font:500 12px/1.3 system-ui,sans-serif;color:#cfc8b6}
#hObj button{position:absolute;top:2px;right:2px;width:30px;height:30px;border:0;background:none;color:#cfc8b6;font:700 15px system-ui;pointer-events:auto;cursor:pointer;touch-action:manipulation}
#hObj.ok{box-shadow:inset 0 0 0 2px #7fc36a}
body.h-obj #hRadio{top:calc(var(--st,8px) + 90px + var(--objH,60px))}
#hFala{position:fixed;left:50%;bottom:calc(var(--sb,8px) + 84px);transform:translateX(-50%);width:min(70vw,580px);z-index:8;pointer-events:auto;background:rgba(10,12,10,.86);border-radius:9px;
  box-shadow:inset 0 0 0 1px rgba(233,228,212,.25);padding:9px 14px 10px;color:#f2ede0;font:500 clamp(13px,2.4vh,16px)/1.35 system-ui,sans-serif;touch-action:manipulation}
#hFala[hidden]{display:none}#hFala b{display:block;color:#f08a2a;font-size:12px;letter-spacing:.06em;text-transform:uppercase}
#hFala i{display:block;margin-top:4px;font:500 11px system-ui;color:#a9a293;font-style:normal;text-align:right}
#hAlvo{position:fixed;left:0;top:0;z-index:3;pointer-events:none;transform:translate(-50%,-100%);text-align:center;color:#ffe08a;font:700 12px system-ui,sans-serif;text-shadow:0 1px 2px #000,0 0 3px #000}
#hAlvo[hidden]{display:none}#hAlvo:before{content:'';display:block;margin:0 auto 2px;width:13px;height:13px;background:#e8b923;transform:rotate(45deg);box-shadow:0 0 0 2px #14120e}
`;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();

export class Prefeitura {
  constructor(H) {
    this.H = H; this.G = H.G; this.pos = OSNI.slice(); this.x = OSNI[0]; this.z = OSNI[1]; this.yaw = 2.6; this.hp = 100; this.atacantes = []; this.trilha = [];
    this.falaI = -1; this.falaT = 0; this.ativo = false;
  }
  get t() { return this.H.s.tut; }
  get mob() { return !!this.G.mobile; }
  // ---------------------------------------------------------------- começo
  // chamado pela abertura (no apagão) ou na carga do jogo: monta o Osni conforme o save
  montar(luta) {
    if (this.ativo) return; this.ativo = true; const T = this.t;
    this._ui(); this._barricada();
    carregarPersonagem('tiao', this.G.Q.level === 0).then((b) => this._modelo(b)).catch((e) => console.warn('osni', e.message));
    if (T.osni === 'luta') { this.x = OSNI[0]; this.z = OSNI[1]; if (luta !== false) this._atacantes(); }
    else if (T.osni === 'segue') { const P = this.G.player.pos; this.x = P.x - 1.5; this.z = P.z - 1.5; }
    else if (T.osni === 'base') this._paraBase(true);
    if (T.ferido && T.osni === 'luta') this.hp = 0;
    this.aviso0 = this.G.time;
  }
  aoReiniciar() { if (!this.ativo) return; const T = this.t; this.atacantes = [];
    if (T.osni === 'luta') { this.hp = Math.max(this.hp, 40); this._atacantes(); }
    if (T.osni === 'segue') { const P = this.G.player.pos; this.x = P.x - 1.5; this.z = P.z - 1.5; this.trilha.length = 0; } }
  _atacantes() {
    const Z = this.G.zombies; this.atacantes = [];
    for (let k = 0; k < 3; k++) { const a = 0.6 + k * 2.1, z = Z._make(OSNI[0] + Math.cos(a) * 2.2, OSNI[1] + Math.sin(a) * 2.2);
      z.runner = false; z.osni = true; z.state = 'noise'; z.alerta = 0.3; z.busca = 999; z.olharX = OSNI[0]; z.olharZ = OSNI[1]; Z.list.push(z); this.atacantes.push(z); }
  }
  // ---------------------------------------------------------------- visual
  _modelo(b) {
    if (this.pers) return; const G = this.G, p = this.pers = new Personagem(G, b, { escala: 1.05, largura: [0.2, 0.13, 0.11, 0.05, 0.07] }); p.raiz.name = 'osni';
    // colete laranja com faixas refletivas: atributo por vértice tirado dos pesos dos ossos do tronco (sem textura nova)
    // região do colete pela pose de repouso (metros): tronco entre 0,92 e 1,45 m, perto do eixo, sem peso dos braços
    const m = p.malha; if (m) { const geo = m.geometry, sk = m.skeleton, bra = sk.bones.map((o, i) => /Arm|Hand|Shoulder/.test(o.name) ? i : -1).filter(i => i >= 0);
      if (!geo.getAttribute('aOsni')) { const si = geo.getAttribute('skinIndex'), sw = geo.getAttribute('skinWeight'), pos = geo.getAttribute('position'), n = pos.count, a = new Float32Array(n * 2);
        let y1 = -1e9; for (let i = 0; i < n; i++) y1 = Math.max(y1, pos.getY(i)); const h = y1 > 0.5 ? y1 / 1.74 : 1, v0 = 0.92 * h, v1 = 1.45 * h;
        for (let i = 0; i < n; i++) { let wb = 0; for (let j = 0; j < 4; j++) if (bra.includes(si.getComponent(i, j))) wb += sw.getComponent(i, j);
          const y = pos.getY(i), x = pos.getX(i), dentro = y > v0 && y < v1 && Math.abs(x) < 0.25 * h && wb < 0.35, k = (y - v0) / (v1 - v0);
          a[i * 2] = dentro ? 1 : 0; a[i * 2 + 1] = (k > 0.2 && k < 0.29) || (k > 0.52 && k < 0.61) ? 1 : 0; }
        geo.setAttribute('aOsni', new THREE.BufferAttribute(a, 2)); this.vertColete = a.filter((v, i) => i % 2 === 0 && v > 0).length; }
      const mat = m.material = m.material.clone(); mat.color.set(0xd8d4cc);
      mat.onBeforeCompile = (s) => {
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOsni; varying vec2 vOsni;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOsni = aOsni;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vOsni;').replace('#include <map_fragment>', `#include <map_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(.3,.59,.11)); vec3 col = mix(vec3(1.0,.36,.04), vec3(.92,.94,.86), step(.5, vOsni.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, col * (.45 + 1.1 * lum), step(.5, vOsni.x)); }`); };
      mat.customProgramCacheKey = () => 'osniColete'; }
    // prancheta (mão esquerda), capacete branco, "PREFEITURA" nas costas
    const L = (c) => new THREE.MeshLambertMaterial({ color: c });
    const pr = this.prancheta = new THREE.Group(); const tb = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.31, 0.012), L(0x7a5532)); pr.add(tb);
    const pa = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.25), L(0xf2efe6)); pa.position.z = 0.007; pr.add(pa);
    const cl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.02), L(0x9aa0a6)); cl.position.set(0, 0.14, 0.01); pr.add(cl);
    const cap = this.capacete = new THREE.Mesh(new THREE.SphereGeometry(0.135, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), L(0xf4f2ea)); cap.scale.set(1, 0.78, 1.12);
    const aba = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.012, 14), cap.material); aba.scale.set(1, 1, 1.15); cap.add(aba);
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 48; const g = cv.getContext('2d'); g.fillStyle = '#d9dcd2'; g.fillRect(0, 4, 256, 40); g.fillStyle = '#1b1a18'; g.font = '800 34px system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('PREFEITURA', 128, 26);
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace;
    this.costas = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.064), new THREE.MeshBasicMaterial({ map: tx, transparent: true }));
    for (const o of [pr, cap, this.costas]) { o.name = 'osniExtra'; G.scene.add(o); }
    p.aposMix = () => { if (this.estado === 'luta' && this.hp > 0) { p.girar('LeftArm', 'x', -0.25); p.girar('RightArm', 'x', -0.35); } };
  }
  _barricada() {
    if (this.barr) return; const G = this.G, grp = this.barr = new THREE.Group(); grp.name = 'barricadaOsni'; G.scene.add(grp);
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 16; const g = cv.getContext('2d');
    for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#f2efe6' : '#e8641c'; g.beginPath(); g.moveTo(i * 16, 16); g.lineTo(i * 16 + 8, 0); g.lineTo(i * 16 + 24, 0); g.lineTo(i * 16 + 16, 16); g.fill(); }
    const tx = new THREE.CanvasTexture(cv); tx.colorSpace = THREE.SRGBColorSpace; tx.wrapS = THREE.RepeatWrapping;
    const mTab = new THREE.MeshLambertMaterial({ map: tx }), mPe = new THREE.MeshLambertMaterial({ color: 0x8a8f94 }), mCone = new THREE.MeshLambertMaterial({ color: 0xec6a1e }), mBr = new THREE.MeshLambertMaterial({ color: 0xf2efe6 });
    const gTab = new THREE.BoxGeometry(1.6, 0.2, 0.03), gPe = new THREE.BoxGeometry(0.04, 0.95, 0.04), gCone = new THREE.ConeGeometry(0.15, 0.5, 10), gFx = new THREE.CylinderGeometry(0.085, 0.105, 0.08, 10), gBase = new THREE.BoxGeometry(0.34, 0.03, 0.34);
    const chao = (x, z) => this.H._chao(x, z);
    const cavalete = (dx, dz, yaw, caido) => { const c = new THREE.Group(), x = OSNI[0] + dx, z = OSNI[1] + dz; c.position.set(x, chao(x, z), z); c.rotation.set(0, yaw, 0); grp.add(c);
      const corpo = new THREE.Group(); c.add(corpo); if (caido) { corpo.rotation.x = -1.45; corpo.position.y = 0.06; }
      for (const y of [0.82, 0.55]) { const t = new THREE.Mesh(gTab, mTab); t.position.set(0, y, 0); corpo.add(t); }
      for (const sx of [-0.7, 0.7]) for (const sz of [-1, 1]) { const p = new THREE.Mesh(gPe, mPe); p.position.set(sx, 0.46, sz * 0.12); p.rotation.x = sz * 0.22; corpo.add(p); }
      if (!caido) try { const RA = G.zombies.R; const b = G.rw.createRigidBody(RA.RigidBodyDesc.fixed().setTranslation(x, c.position.y + 0.5, z).setRotation(_q.setFromEuler(_e.set(0, yaw, 0))));
        G.rw.createCollider(RA.ColliderDesc.cuboid(0.8, 0.5, 0.14), b); } catch (e) {} };
    const cone = (dx, dz, caido) => { const c = new THREE.Group(), x = OSNI[0] + dx, z = OSNI[1] + dz; c.position.set(x, chao(x, z), z); grp.add(c);
      const k = new THREE.Mesh(gCone, mCone); k.position.y = 0.27; c.add(k); const f = new THREE.Mesh(gFx, mBr); f.position.y = 0.3; c.add(f); const bs = new THREE.Mesh(gBase, mCone); bs.position.y = 0.015; c.add(bs);
      if (caido) { c.rotation.set(0, Math.random() * 6, 1.35); c.position.y += 0.14; } };
    cavalete(-2.3, -1.4, 0.35, false); cavalete(2.4, -0.9, -0.25, true); cavalete(0.4, 2.6, 1.6, false);
    cone(-1.0, -2.4); cone(1.2, -2.5, true); cone(3.1, 1.0); cone(-2.9, 1.3);
  }
  // ---------------------------------------------------------------- interface
  _ui() {
    if (!document.getElementById('hPrefCss')) { const s = document.createElement('style'); s.id = 'hPrefCss'; s.textContent = CSS; document.head.appendChild(s); }
    const mk = (id, html) => { let e = document.getElementById(id); if (!e) { e = document.createElement('div'); e.id = id; e.innerHTML = html; document.body.appendChild(e); } e.hidden = true; return e; };
    this.elObj = mk('hObj', '<b>Objetivo</b><span></span><small></small><button type="button" aria-label="Pular tutorial" title="Pular tutorial">✕</button>');
    this.elFala = mk('hFala', '<b></b><span></span><i>Toque para continuar ›</i>');
    this.elAlvo = mk('hAlvo', '<span></span>');
    const pular = (e) => { e.preventDefault(); e.stopPropagation(); this.pularTutorial(); };
    this.elObj.querySelector('button').addEventListener('click', pular); this.elObj.querySelector('button').addEventListener('touchend', pular);
    const prox = (e) => { e.preventDefault(); e.stopPropagation(); this._proxFala(); };
    this.elFala.addEventListener('click', prox); this.elFala.addEventListener('touchend', prox);
    addEventListener('keydown', (e) => { if (this.falaI >= 0 && e.code === 'Enter') { e.preventDefault(); this._proxFala(); } });
    const hud = document.getElementById('hud'); const sync = () => { this.hudOff = !hud || hud.hidden; }; if (hud) new MutationObserver(sync).observe(hud, { attributes: true, attributeFilter: ['hidden'] }); sync();
  }
  pularTutorial() {
    const T = this.t; if (T.fim) return; T.pulou = true; T.fim = true; this.H.salvar(); this._painel(null);
    if (!this.H.s.chamadas.rodoviaria && this.H.chamarEm === undefined) this.H.chamarEm = 2;
    this.G.toast('Tutorial pulado. O rádio continua chamando.', 2.5); this.pulados = (this.pulados || 0) + 1;
  }
  _painel(txt, dica, ok) {
    const e = this.elObj, show = !!txt && !this.hudOff;
    if (!txt) { if (!e.hidden) { e.hidden = true; document.body.classList.remove('h-obj'); } return; }
    const d = typeof dica === 'object' ? (this.mob ? dica.mob : dica.pc) : dica, k = txt + '|' + d + '|' + !!ok;
    if (k !== this._kp) { this._kp = k; e.querySelector('span').textContent = txt; e.querySelector('small').textContent = d || ''; e.classList.toggle('ok', !!ok); }
    if (e.hidden === show) { e.hidden = !show; document.body.classList.toggle('h-obj', show); }
    if (show) { const h = e.offsetHeight; if (h !== this._oh) { this._oh = h; document.body.style.setProperty('--objH', h + 'px'); } }
  }
  // ---------------------------------------------------------------- fala
  _falar() { const H = this.H; if (H.radioAtual && H.radioAtual[2] === 'perto') { H.fila = H.fila.filter(l => l[2] !== 'perto'); H._proxFala(); } // a legenda curta sai: fica só a caixa da conversa
    this.falaI = 0; this.falas = this.t.ferido ? [FALA_FERIDO, ...FALAS.slice(1)] : FALAS.slice(); this.vozes = this.t.ferido ? ['osni_ferido', ...VOZ.slice(1)] : VOZ.slice();
    this._mostraFala(); this.conversas = (this.conversas || 0) + 1; }
  _mostraFala() { const tx = this.falas[this.falaI], e = this.elFala; e.querySelector('b').textContent = NOME; e.querySelector('span').textContent = tx; e.hidden = this.hudOff || !!this.G.celular?.aberto;
    this.falaT = Math.max(3.4, tx.length * 0.068); this.H.legendas = (this.H.legendas || 0) + 1; this.ultimaFala = tx;
    // integracao-7: voz gravada do Osni saindo dele (3D); a anterior para ao avançar. Sem o arquivo: a voz sintetizada de antes
    const S = this.H.sons, nv = this.vozes && this.vozes[this.falaI], h = nv ? S.voz(nv, { x: this.x, y: 1.6, z: this.z }, { canal: 'osni' }) : null;
    this.vozAtual = h ? nv : null;
    if (h) this.falaT = Math.min(15, Math.max(this.falaT, (Number.isFinite(h.dur) ? h.dur : 0) + 0.6)); else { S.pararCanal('osni'); S.osni({ x: this.x, y: 1.6, z: this.z }, tx); } }
  _proxFala() { if (this.falaI < 0) return; this.falaI++; if (this.falaI >= this.falas.length) { this.falaI = -1; this.elFala.hidden = true; this.H.sons.pararCanal('osni', 0.25); this.vozAtual = null; this._fimConversa(); } else this._mostraFala(); }
  _fimConversa() {
    const T = this.t, H = this.H; T.osni = 'segue'; if (!T.fim && T.etapa < 2) T.etapa = 2; H.salvar();
    const inv = this.G.invUI && this.G.invUI.inv; if (inv && !T.deu) { T.deu = true; inv.add('tabua', 4); inv.add('pregos', 6); this.G.toast('Osni te deu 4 tábuas e 6 pregos.', 3); H.salvar(); }
    if (!H.s.chamadas.rodoviaria) H.chamar('rodoviaria');
  }
  // ---------------------------------------------------------------- quadro
  update(dt) {
    if (!this.ativo) return; const G = this.G, T = this.t, P = G.player, emIntro = !!this.H.intro;
    // ---- estado do Osni
    if (T.osni === 'luta') this._luta(dt, emIntro);
    else if (T.osni === 'salvo') { this._olha(P.pos.x, P.pos.z, dt); this._anim(this.hp <= 0 && !this.levantou ? 'morte' : 'base');
      if (!emIntro && this.falaI < 0 && Math.hypot(P.pos.x - this.x, P.pos.z - this.z) < 5) { this.levantou = true; this._falar(); } }
    else if (T.osni === 'segue') this._segue(dt, P);
    else if (T.osni === 'base') this._naBase(dt, P);
    // v35.1: celular aberto = a caixa da conversa sai da frente do aparelho (a voz continua e as falas avançam sozinhas);
    // na última fala ("abre esse celular aí") abrir o celular já encerra a conversa
    if (this.falaI >= 0) { const cel = !!this.G.celular?.aberto;
      if (cel && this.falaI === this.falas.length - 1) this._proxFala();
      else { this.falaT -= dt; if (this.falaT <= 0) this._proxFala(); }
      const esc = this.hudOff || cel; if (this.falaI >= 0 && this.elFala.hidden !== esc) this.elFala.hidden = esc; }
    this._desenha(dt);
    if (emIntro) { this._painel(null); this.elAlvo.hidden = true; return; }
    this._tutorial(dt, P);
  }
  _luta(dt, emIntro) {
    const G = this.G, Z = G.zombies, T = this.t; this.estado = 'luta';
    this.atacantes = this.atacantes.filter(z => !z.dead && Z.list.includes(z));
    let perto = 0, maisPerto = null, md = 1e9;
    for (const z of this.atacantes) {
      const d = Math.hypot(z.x - this.x, z.z - this.z); if (d < md) { md = d; maisPerto = z; }
      if (z.state === 'chase' && !emIntro) continue; // viu o jogador: é com ele agora (IA normal)
      if (emIntro) { z.alerta = Math.min(z.alerta, 0.3); if (z.state === 'chase') z.state = 'noise'; }
      if (this.hp > 0) { const dx = this.x - z.x, dz = this.z - z.z, l = Math.hypot(dx, dz) || 1; z.state = 'noise'; z.busca = 999; z.pressa = false;
        z.target = { x: this.x + dx / l * 0.5, z: this.z + dz / l * 0.5 }; z.olharX = this.x; z.olharZ = this.z;
        if (d < 1.9) { perto++; z.osniT = (z.osniT || 0) - dt; if (z.osniT <= 0) { z.osniT = 0.9 + Math.random() * 0.5; z.atkA = 1; if (!emIntro && Math.random() < 0.5) G.audio?.groan?.({ x: z.x, y: 1.5, z: z.z }); } } }
    }
    if (maisPerto) this._olha(maisPerto.x, maisPerto.z, dt * 2);
    // dano só depois da abertura (+3 s para o jogador se levantar)
    if (!emIntro && this.hp > 0 && G.time - (this.fimIntroT ?? -99) > 3 && perto) { this.hp -= 2.2 * perto * dt; if (this.hp <= 0) this._cai(); }
    this._anim(this.hp <= 0 ? 'morte' : perto ? 'dor' : 'base');
    if (this.hp > 0 && perto && Math.random() < dt * 0.25 && !emIntro) { this.H.sons.socorro({ x: this.x, y: 1.6, z: this.z }); }
    // salvo: nenhum atacante vivo a menos de 14 m
    if (!emIntro && !this.atacantes.some(z => Math.hypot(z.x - this.x, z.z - this.z) < 14)) {
      T.osni = 'salvo'; this.H.salvar(); this.estado = 'salvo'; this.salvoEm = G.time; this.H.aviso(T.ferido ? 'Osni está ferido, mas vivo' : 'Osni salvo!', 2.5);
      this.H.legenda(NOME, T.ferido ? 'Aqui… vem cá, me ajuda a levantar.' : 'Ó, aqui! Vem cá, vem!'); this.H.sons.osni({ x: this.x, y: 1.6, z: this.z }, 'vem cá vem');
      for (const z of this.atacantes) if (z.state !== 'chase') { z.busca = 2; z.target = null; } this.atacantes = []; }
  }
  _cai() { const G = this.G, T = this.t, P = G.player; this.hp = 0; T.ferido = true; this.H.salvar(); this.H.aviso('Osni caiu ferido!', 2.5); this.H.sons.grito({ x: this.x, y: 1.4, z: this.z }, false, 0.8);
    // os zumbis largam ele: vão no jogador (se perto) ou vão embora
    for (const z of this.atacantes) { const dp = Math.hypot(z.x - P.pos.x, z.z - P.pos.z);
      if (dp < 40) { z.state = 'chase'; z.seen = G.time; z.ultX = P.pos.x; z.ultZ = P.pos.z; z.alerta = 1; z.target = null; }
      else { const a = Math.random() * 6.28; z.state = 'noise'; z.busca = 3; z.target = { x: this.x + Math.cos(a) * 26, z: this.z + Math.sin(a) * 26 }; } } }
  _segue(dt, P) {
    this.estado = 'segue'; const T = this.trilha, u = T[T.length - 1];
    if (!u || Math.hypot(P.pos.x - u[0], P.pos.z - u[1]) > 0.6) { T.push([P.pos.x, P.pos.z]); if (T.length > 200) T.shift(); }
    const dp = Math.hypot(P.pos.x - this.x, P.pos.z - this.z);
    if (dp > 38) { const q = T[Math.max(0, T.length - 6)] || [P.pos.x, P.pos.z]; this.x = q[0]; this.z = q[1]; T.length = 0; this.teleportes = (this.teleportes || 0) + 1; }
    let alvo = null; while (T.length && Math.hypot(T[0][0] - this.x, T[0][1] - this.z) < 0.7) T.shift();
    if (dp > 3 && T.length) alvo = T[0];
    if (alvo) { const dx = alvo[0] - this.x, dz = alvo[1] - this.z, l = Math.hypot(dx, dz) || 1, v = dp > 8 ? 4.6 : dp > 4.5 ? 3.0 : 1.5; this.x += dx / l * Math.min(l, v * dt); this.z += dz / l * Math.min(l, v * dt); this._olha(alvo[0], alvo[1], dt * 2); this._anim(v > 3.5 ? 'corre' : 'anda', v > 3.5 ? 1.1 : v / 1.4); }
    else { this._olha(P.pos.x, P.pos.z, dt); this._anim('base'); }
  }
  _paraBase(ja) { const c = this.H.centroBase(); if (!c) { this.x = OSNI[0]; this.z = OSNI[1]; return; } if (ja) { this.x = c.x + 1.1; this.z = c.z - 0.8; } }
  _naBase(dt, P) { this.estado = 'base'; const c = this.H.centroBase(); if (!c) { this._anim('base'); return; }
    const tx = c.x + 1.1, tz = c.z - 0.8, d = Math.hypot(tx - this.x, tz - this.z), dp = Math.hypot(P.pos.x - this.x, P.pos.z - this.z);
    if (d > 0.5 && dp > 30) { this.x = tx; this.z = tz; } // fora da vista: já chegou
    if (d > 0.5 && dp <= 30) { this.x += (tx - this.x) / d * Math.min(d, 1.4 * dt); this.z += (tz - this.z) / d * Math.min(d, 1.4 * dt); this._olha(tx, tz, dt * 2); this._anim('anda'); }
    else { this._olha(P.pos.x, P.pos.z, dt * 0.5); this._anim('base'); } }
  _olha(x, z, k) { const ty = Math.atan2(x - this.x, z - this.z); let d = ty - this.yaw; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; this.yaw += d * Math.min(1, k * 4); }
  _anim(n, vel = 1) { this.anim = n; this.animVel = vel; }
  _desenha(dt) {
    const p = this.pers; if (!p) return; const n = this.anim || 'base';
    if (n === 'morte') p.tocar('morte', { vel: 0, t: 1.1, fade: 0.4 }); else p.tocar(n, { vel: this.animVel || 1, fade: 0.25 });
    this.pos[0] = this.x; this.pos[1] = this.z;
    p.passo(dt, this.x, this.H._chao(this.x, this.z), this.z, this.yaw);
    const o = p.osso, mao = o.LeftHand, ante = o.LeftForeArm, sp = o.Spine02 || o.Spine01, cab = o.head_end || o.Head;
    if (mao && ante && this.prancheta) { mao.getWorldPosition(_v); ante.getWorldPosition(_w); const pr = this.prancheta; pr.position.copy(_v).addScaledVector(_w.sub(_v).normalize(), -0.06);
      pr.rotation.set(-0.5, this.yaw + 0.5, 0, 'YXZ'); pr.position.x += Math.sin(this.yaw) * 0.08; pr.position.z += Math.cos(this.yaw) * 0.08; pr.visible = n !== 'morte'; }
    if (cab && this.capacete) { cab.getWorldPosition(_v); const c = this.capacete; c.position.copy(_v); c.position.y -= o.head_end ? 0.09 : -0.12; if (o.Head) { o.Head.getWorldQuaternion(_q); c.quaternion.copy(_q); _e.setFromQuaternion(_q, 'YXZ'); c.rotation.set(_e.x * 0.6, _e.y, _e.z * 0.6, 'YXZ'); } }
    if (sp && this.costas) { sp.getWorldPosition(_v); const c = this.costas; c.position.set(_v.x - Math.sin(this.yaw) * 0.16, _v.y + 0.04, _v.z - Math.cos(this.yaw) * 0.16); c.rotation.set(0, this.yaw + Math.PI, 0); c.visible = n !== 'morte'; }
  }
  // ---------------------------------------------------------------- tutorial
  _tutorial(dt, P) {
    const T = this.t, G = this.G, H = this.H;
    if (T.fim) { this._painel(null); this._alvo(null); return; }
    let et = ETAPAS[T.etapa]; if (!et) { this._concluir(); return; }
    // etapas que dependem do estado do Osni
    if (et.id === 'salvar' && T.osni !== 'luta') { T.etapa = 1; H.salvar(); et = ETAPAS[1]; }
    if (et.id === 'falar' && T.osni === 'segue') { T.etapa = 2; H.salvar(); et = ETAPAS[2]; }
    const cel = G.celular; let feito = false;
    switch (et.id) {
      case 'salvar': this._alvo([this.x, this.z], 'Osni'); break;
      case 'falar': this._alvo([this.x, this.z], 'Osni'); break;
      case 'celular': this._alvo(null); feito = !!cel?.aberto; break;
      case 'radio': feito = cel?.aberto && cel.app === 'radio'; break;
      case 'mapa': feito = cel?.aberto && cel.app === 'mapa'; break;
      case 'base': feito = !!H.s.base; break;
      case 'construir': { const n = G.sobrev?.base?.pecas?.size || 0; if (T.n0 === undefined) { T.n0 = n; H.salvar(); } feito = n > T.n0; break; }
      case 'agachar': feito = this._agachar(P); break;
    }
    if (et.id !== 'salvar' && et.id !== 'falar' && et.id !== 'agachar') this._alvo(null);
    if (feito) { this.feitas = (this.feitas || 0) + 1; this.okT = 1.2; T.etapa++; if (ETAPAS[T.etapa]?.id === 'base' && H.s.base) T.etapa++; H.salvar(); H.sons.bip();
      const fr = { celular: 'Isso! Aí tem o Rádio e o Mapa.', radio: 'Viu? A Rodoviária tá pedindo socorro.', mapa: 'Tá marcado. Mas antes, uma base.', base: 'Boa escolha. Agora bota uma fogueira lá.', construir: 'Fogo aceso, querido! Agora: silêncio.', agachar: 'Tás vendo? Agachado eles nem te notam.' }[et.id];
      if (fr && T.osni === 'segue') H.legenda(NOME, fr); }
    if (this.okT > 0) { this.okT -= dt; const e0 = ETAPAS[T.etapa - 1]; this._painel(e0 ? e0.txt + ' ✓' : 'Feito ✓', 'Boa!', true); return; }
    et = ETAPAS[T.etapa]; if (!et) { this._concluir(); return; }
    this._painel(et.txt, et.id === 'agachar' && this.zTut?.state === 'chase' ? 'Ele te viu! Derruba ele.' : et.dica);
  }
  _agachar(P) {
    const Z = this.G.zombies; let z = this.zTut;
    if (!z || !Z.list.includes(z)) { // um zumbi parado de costas, 12–20 m à frente (ponto de rua)
      const R = this.G.world.roadPts || [], f = [-Math.sin(P.yaw), -Math.cos(P.yaw)]; let best = null, bs = -1e9;
      for (let i = 0; i < R.length; i += 3) { const q = R[i], dx = q[0] - P.pos.x, dz = q[1] - P.pos.z, d = Math.hypot(dx, dz); if (d < 12 || d > 20) continue; const s = (dx * f[0] + dz * f[1]) / d - Math.abs(d - 15) * 0.02; if (s > bs) { bs = s; best = q; } }
      if (!best) best = [P.pos.x + f[0] * 14, P.pos.z + f[1] * 14];
      z = this.zTut = Z._make(best[0], best[1]); z.state = 'idle'; z.wander = 40; z.runner = false; z.target = null; z.yaw = Math.atan2(best[0] - P.pos.x, best[1] - P.pos.z); Z.list.push(z);
    }
    this._alvo(z.dead ? null : [z.x, z.z], 'Zumbi');
    if (z.dead) return true;
    const d = Math.hypot(z.x - P.pos.x, z.z - P.pos.z);
    return d < 3.2 && P.agachado && z.state !== 'chase';
  }
  _concluir() { const T = this.t, H = this.H; if (T.fim) return; T.fim = true; H.salvar(); this._painel(null); this._alvo(null);
    H.aviso('Tutorial concluído', 2.5); this.G.toast('Siga o rádio: cada missão traz mais gente pro bando.', 3.5);
    if (T.osni === 'segue' && H.s.base) { H.legenda(NOME, 'Agora é contigo, querido. Eu vou pra base levantar as barricadas. Segue o rádio!'); T.osni = 'base'; H.salvar(); } }
  // ponto na tela (projeta o alvo; fora da tela = preso na borda)
  _alvo(p, rot) {
    const e = this.elAlvo, cel = this.G.celular?.aberto; this.alvoAtual = p;
    if (!p || this.hudOff || cel) { if (!e.hidden) e.hidden = true; return; }
    const cam = this.G.camera, P = this.G.player.pos, d = Math.hypot(p[0] - P.x, p[1] - P.z); _v.set(p[0], this.H._chao(p[0], p[1]) + 2.2, p[1]).project(cam);
    let x = _v.x, y = _v.y; if (_v.z > 1) { x = -x; y = -1; } const m = Math.max(Math.abs(x), Math.abs(y)); if (m > 0.92) { x *= 0.92 / m; y *= 0.92 / m; }
    const W = innerWidth, Hh = innerHeight; e.style.left = ((x + 1) / 2 * W).toFixed(1) + 'px'; e.style.top = ((1 - y) / 2 * Hh).toFixed(1) + 'px';
    const s = `${rot} · ${Math.round(d)} m`; if (s !== this._as) { this._as = s; e.querySelector('span').textContent = s; } if (e.hidden) e.hidden = false;
  }
  // alvo para a bússola e para o mapa do celular
  alvoMapa() { const T = this.t; if (!this.ativo || T.fim) return null; const et = ETAPAS[T.etapa]; if (!et) return null;
    if (et.id === 'salvar' || et.id === 'falar') return { x: this.x, z: this.z, nome: 'Osni' };
    if (et.id === 'agachar' && this.zTut && !this.zTut.dead) return { x: this.zTut.x, z: this.zTut.z, nome: 'Zumbi' }; return null; }
  get etapaId() { const T = this.t; return T.fim ? 'fim' : ETAPAS[T.etapa]?.id || 'fim'; }
}
export const ETAPAS_TUT = ETAPAS.map(e => e.id);
