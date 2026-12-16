// carro-interior-v1 — tudo da cabine é feito COM A MÃO, em 1ª pessoa: ignição (chave), freio de mão, porta-luvas, quebra-sóis, vidros
// (botões na porta do motorista), faróis (botão giratório), multimídia (dedo na tela) e buzina (palma no meio do volante).
// Como se usa: olhar para a peça (a mira no meio da tela mostra o nome e um anel em cima dela) e tocar no nome, ou tocar direto na peça;
// no PC: F usa o que está na mira, I = ignição, G = freio de mão. Uma ação por vez; a mão sai do volante (a outra continua; o carro segue reto)
// e volta. Cada ação: ida (0,38 s, com antecipação e leve passada), segura (efeito), volta (0,32 s) — curvas suaves (ease in/out).
// A mão é a mesma do jogo (maos.js, IK com limites anatômicos): aqui só se dá o ponto da peça, a direção dos dedos e a pose.
// O ponto segue a peça enquanto ela se mexe (alavanca subindo, tampa abrindo, quebra-sol descendo).
// Ombro: raiz do braço abaixo da tela (veiculos.maos); peças longe (porta-luvas) inclinam o tronco (o ombro vai junto, até 22 cm, a cabeça 60% disso).
import * as THREE from 'three';
import { VOLANTE, TELA, LUVAS, PALAS } from './veiculos_modelo.js';
import { motivoNaoLiga } from './veiculos_dados.js';

const ease = (t) => t < 0 ? 0 : t > 1 ? 1 : t * t * (3 - 2 * t);
// passada leve na chegada (sobe a 1,04 e assenta em 1)
const chegada = (t) => { if (t <= 0) return 0; if (t >= 1) return 1; const e = ease(t); return e + Math.sin(Math.PI * Math.min(1, t * 1.15)) * 0.04 * t; };
const V3 = THREE.Vector3;
// peças: nó, ponto no espaço do NÓ, mão, pose dos dedos, direção dos dedos (espaço do carro), distância pulso→ponto, giro do antebraço (rad)
const ACOES = {
  chave: { no: 'chave', p: [0, 0.03, -0.03], mao: 'D', pose: 'segura', dir: [0.1, -0.15, 1], palma: [1, 0, 0], alc: 0.085, rolo: 0.9, dur: [0.42, 0.9, 0.34] },
  freio: { no: 'freio_mao', p: [0, 0.035, 0.22], mao: 'D', pose: 'punho', dir: [0.1, -0.55, 0.85], palma: [0.6, -0.8, 0], alc: 0.06, dur: [0.45, 0.45, 0.36], tronco: 0.06 },
  luvas: { no: 'porta_luvas', p: [0, LUVAS.h - 0.03, -0.02], mao: 'D', pose: 'segura', dir: [-0.25, 0, 1], palma: [0.7, 0.55, 0], alc: 0.085, dur: [0.55, 0.5, 0.45], tronco: 0.22 },
  pala_e: { no: 'pala_e', p: [0.05, -0.02, -PALAS.h + 0.02], mao: 'E', pose: 'segura', dir: [0.1, 0.7, 0.7], palma: [0, -0.3, -1], alc: 0.08, dur: [0.4, 0.45, 0.34] },
  pala_d: { no: 'pala_d', p: [-0.05, -0.02, -PALAS.h + 0.02], mao: 'D', pose: 'segura', dir: [-0.2, 0.7, 0.7], palma: [0, -0.3, -1], alc: 0.08, dur: [0.45, 0.45, 0.36], tronco: 0.06 },
  vidro: { no: 'botoes_vidro', p: [0.016, 0.012, 0.025], mao: 'E', pose: 'gatilho', dir: [0.15, -0.35, 0.92], palma: [-0.3, -1, 0], alc: 0.15, dur: [0.4, 0.55, 0.32] },
  farol: { no: 'farol_bt', p: [0, 0, -0.02], mao: 'E', pose: 'segura', dir: [0.1, -0.15, 1], palma: [-1, 0, 0], alc: 0.085, rolo: -0.7, dur: [0.4, 0.45, 0.32] },
  tela: { no: 'tela', p: [0, 0, 0], mao: 'D', pose: 'gatilho', dir: [-0.35, -0.25, 1], palma: [0.5, -0.85, 0], alc: 0.16, dur: [0.42, 0.3, 0.34] },
  buzina: { no: 'volante', p: [0, 0, -0.03], mao: 'D', pose: 'aberta', dir: [-0.2, 0.9, 0.35], palma: [0, -0.3, 1], alc: 0.07, dur: [0.25, 0.4, 0.25] },
};
const ROTULO = { chave: (V) => V.atual?.ligado ? 'Desligar' : 'Ligar o carro', freio: (V) => V.freioPuxado ? 'Soltar freio de mão' : 'Puxar freio de mão',
  luvas: (V) => V.atual?.alvoAbre.porta_luvas ? 'Fechar porta-luvas' : 'Abrir porta-luvas', pala_e: (V) => V.atual?.alvoAbre.pala_e ? 'Subir quebra-sol' : 'Baixar quebra-sol',
  pala_d: (V) => V.atual?.alvoAbre.pala_d ? 'Subir quebra-sol' : 'Baixar quebra-sol', vidro: (V, sub) => (V.atual?.janAlvo[sub] ? 'Fechar ' : 'Abrir ') + ['vidro do motorista', 'vidro do passageiro', 'vidro de trás (esq.)', 'vidro de trás (dir.)'][sub],
  farol: (V) => V.farois ? 'Apagar faróis' : 'Acender faróis', tela: () => 'Multimídia', buzina: () => 'Buzina' };
const BOTOES = [[0.016, 0.025], [-0.016, 0.025], [0.016, -0.025], [-0.016, -0.025]]; // botão de cada vidro (espaço do nó): 0 motorista, 1 passageiro, 2 tras. esq., 3 tras. dir.

const CSS = `
#vMira{position:absolute;left:50%;top:58%;transform:translate(-50%,0);pointer-events:auto;touch-action:none;display:none;padding:9px 14px;border-radius:8px;
  background:rgba(14,15,16,.72);box-shadow:inset 0 0 0 1.5px rgba(232,185,35,.75);font:700 13px system-ui;letter-spacing:.06em;text-transform:uppercase;color:#f2f0ea;white-space:nowrap}
#vMira.on{display:block}
#vMiraAnel{position:absolute;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;box-shadow:0 0 0 2px rgba(232,185,35,.9),0 0 8px rgba(232,185,35,.6);display:none;pointer-events:none}
#vMiraPonto{position:absolute;left:50%;top:50%;width:4px;height:4px;margin:-2px 0 0 -2px;border-radius:50%;background:rgba(255,255,255,.75);pointer-events:none}
`;
const _v = new V3(), _v2 = new V3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();

export class AcoesCabine {
  constructor(V) {
    this.V = V; this.ac = null; this.mira = null; this.tm = 0; this.inclina = new V3(); this.est = { feitas: {}, maxTronco: 0 }; // inclina: cabeça/tronco (espaço do carro)
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const box = document.getElementById('vDir');
    const m = this.el = document.createElement('div'); m.id = 'vMira'; box.appendChild(m);
    const a = this.anel = document.createElement('div'); a.id = 'vMiraAnel'; box.appendChild(a);
    const p = document.createElement('div'); p.id = 'vMiraPonto'; box.appendChild(p);
    const usa = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); if (this.mira) this.fazer(this.mira.tipo, this.mira.sub); };
    m.addEventListener('touchstart', usa, { passive: false }); m.addEventListener('mousedown', usa);
    addEventListener('keydown', (e) => { const G = V.g; if (!V.atual || !G.input.enabled || V.camModo) return;
      if (e.code === 'KeyF' && this.mira) this.fazer(this.mira.tipo, this.mira.sub); if (e.code === 'KeyI') this.fazer('chave'); if (e.code === 'KeyG') this.fazer('freio'); });
  }
  get ocupado() { return !!this.ac; }
  // começa uma ação (false se já tem uma)
  fazer(tipo, sub = 0) {
    const V = this.V, v = V.atual; if (!v || !v.obj || this.ac || V.camModo || !ACOES[tipo]) return false;
    if (tipo === 'chave' && v.partida) return false;
    const D = ACOES[tipo]; this.ac = { tipo, sub, D, t: 0, feito: false, fim: D.dur[0] + D.dur[1] + D.dur[2] };
    this.est.feitas[tipo] = (this.est.feitas[tipo] || 0) + 1; this.mira = null; this.el.classList.remove('on'); this.anel.style.display = 'none';
    return true;
  }
  // efeito no meio da ação (a mão chegou)
  _efeito(a) {
    const V = this.V, v = V.atual, G = V.g; if (!v) return;
    switch (a.tipo) {
      case 'chave': V.ignicao(); break;
      case 'freio': V.freioPuxado = !V.freioPuxado; G.audio.ctx && G.audio.noise(0.18, 1400, 1, 0.08, 'bandpass'); break;
      case 'luvas': V.portaLuvas(v, !v.alvoAbre.porta_luvas, 0.35); break;
      case 'pala_e': case 'pala_d': v.alvoAbre[a.tipo] = v.alvoAbre[a.tipo] ? 0 : 1; G.audio.ctx && G.audio.noise(0.12, 900, 1, 0.05, 'bandpass'); break;
      case 'vidro': v.janAlvo[a.sub] = v.janAlvo[a.sub] ? 0 : 1; G.audio.ctx && G.audio.noise(0.6, 260, 1, 0.05, 'lowpass'); break;
      case 'farol': V.farois = !V.farois; G.audio.ctx && G.audio.noise(0.08, 2200, 1, 0.06, 'bandpass'); break;
      case 'tela': V.radio.abrir(); break;
      case 'buzina': V.buzina(); break;
    }
  }
  // por quadro: avança a ação, monta o alvo da mão (pegadaExtra.acao) e a mira
  quadro(dt, cam, ext) {
    const V = this.V, v = V.atual; if (!v || !v.obj) { this.ac = null; return; }
    const a = this.ac, N = v.obj.userData.nos;
    if (ext) ext.acao = null; this.inclina.set(0, 0, 0);
    if (a) {
      if (!this.pausa) a.t += dt; const [d0, d1, d2] = a.D.dur; // pausa: só testes (varrem a ação quadro a quadro)
      if (!a.feito && a.t >= d0) { a.feito = true; this._efeito(a); }
      let w = a.t < d0 ? chegada(a.t / d0) : a.t < d0 + d1 ? 1 : 1 - ease((a.t - d0 - d1) / d2);
      if (a.t >= a.fim) { this.ac = null; w = 0; }
      if (ext && w > 0) {
        const D = a.D, no = D.no === 'tela' ? N.tela : N[D.no], obj = D.no === 'volante' ? N.volante : no; obj.updateMatrixWorld();
        const lp = D.no === 'botoes_vidro' ? [BOTOES[a.sub][0], 0.012, BOTOES[a.sub][1]] : D.p;
        const p = _v.set(lp[0], lp[1], lp[2]).applyMatrix4(obj.matrixWorld).applyMatrix4(cam.matrixWorldInverse);
        const dir = _v2.set(...D.dir).normalize().applyQuaternion(v.obj.quaternion).applyQuaternion(_q.copy(cam.quaternion).invert()).normalize();
        // giro do antebraço na chave/botão (no meio da ação) — rodado no antebraço, não no punho
        const giro = D.rolo ? D.rolo * ease(Math.min(1, Math.max(0, (a.t - d0) / (d1 * 0.5)))) * (a.t < d0 + d1 ? 1 : 1 - ease((a.t - d0 - d1) / d2)) : 0;
        const palma = D.palma ? new V3(...D.palma).normalize().applyQuaternion(v.obj.quaternion).applyQuaternion(_q.copy(cam.quaternion).invert()).normalize() : null;
        const sai = ext.acao = { D: null, E: null };
        sai[D.mao] = { p: p.clone(), dir: dir.clone(), palma, alc: D.alc, pose: D.pose, w, rolo: giro };
        // tronco: inclina para a peça longe (os dois ombros vão juntos, até D.tronco m)
        if (D.tronco) this.inclina.set(D.mao === 'D' ? -0.6 : 0.6, -0.25, 0.75).normalize().multiplyScalar(D.tronco * 0.6 * w); // a cabeça vai junto (60%)
        if (D.tronco && ext.ombros) { const k = D.tronco * w; _v.set(0, -0.3, 1).normalize().applyQuaternion(v.obj.quaternion).applyQuaternion(_q.copy(cam.quaternion).invert());
          if (D.mao === 'D') _v.x -= 0.4; ext.ombros.D.addScaledVector(_v, k); ext.ombros.E.addScaledVector(_v, k * 0.6); this.est.maxTronco = Math.max(this.est.maxTronco, k); }
        // a chave/botão giram junto com a mão
      }
      if (a.tipo === 'chave' && N.chave) N.chave.children[0].rotation.z = -1.1 * (a.t > d0 ? (a.t < d0 + d1 ? ease((a.t - d0) / (d1 * 0.4)) : 1 - ease((a.t - d0 - d1) / d2)) : 0);
      if (a.tipo === 'farol' && N.farol_bt) N.farol_bt.children[0].rotation.z = V.farois ? -0.7 : 0;
    }
    // mira (a cada 0,1 s): o que está no meio da tela
    if ((this.tm -= dt) <= 0) { this.tm = 0.1; this.mira = this.ac || V.camModo ? null : this.alvoEm(innerWidth / 2, innerHeight / 2); this._mostraMira(cam); }
    else if (this.mira) this._anel(cam);
  }
  // peça da cabine no ponto (x, y) da tela → { tipo, sub, p } ou null
  alvoEm(x, y) {
    const V = this.V, v = V.atual; if (!v || !v.obj || V.camModo) return null; const N = v.obj.userData.nos, cam = V.g.camera;
    const rc = this._rc || (this._rc = new THREE.Raycaster()); rc.setFromCamera({ x: (x / innerWidth) * 2 - 1, y: -(y / innerHeight) * 2 + 1 }, cam); rc.far = 1.9;
    const L = [[N.tela, 'tela'], [N.porta_luvas.children[0], 'luvas'], [N.pala_e.children[0], 'pala_e'], [N.pala_d.children[0], 'pala_d'], [N.chave.children[0], 'chave'],
      [N.farol_bt.children[0], 'farol'], [N.botoes_vidro.children[0], 'vidro'], [N.freio_mao.children[0], 'freio'], [N.volante.userData.giro.children[0], 'buzina']];
    v.obj.updateMatrixWorld();
    const hs = rc.intersectObjects(L.map(x => x[0]), false);
    for (const h of hs) {
      const tipo = L.find(x => x[0] === h.object)[1]; let sub = 0;
      if (tipo === 'buzina') { N.volante.updateMatrixWorld(); const c = _v.setFromMatrixPosition(N.volante.matrixWorld); if (h.point.distanceTo(c) > 0.085) continue; } // só o meio do volante
      if (tipo === 'vidro') { const l = h.object.worldToLocal(h.point.clone()); let best = 1e9; BOTOES.forEach(([bx, bz], i) => { const d = Math.hypot(l.x - bx, l.z - bz); if (d < best) { best = d; sub = i; } }); }
      // alavanca/chave pequenas: dá uma folga (o raio também acha perto delas)
      return { tipo, sub, p: h.point.clone() };
    }
    return null;
  }
  _mostraMira(cam) {
    const m = this.mira; if (!m) { this.el.classList.remove('on'); this.anel.style.display = 'none'; return; }
    const t = ROTULO[m.tipo](this.V, m.sub); if (this.el.textContent !== t) this.el.textContent = t; this.el.classList.add('on'); this._anel(cam);
  }
  _anel(cam) { const m = this.mira; if (!m) return; _v.copy(m.p).project(cam); this.anel.style.display = 'block'; this.anel.style.left = ((_v.x + 1) / 2 * innerWidth).toFixed(1) + 'px'; this.anel.style.top = ((1 - _v.y) / 2 * innerHeight).toFixed(1) + 'px'; }
  sair() { this.ac = null; this.mira = null; this.el.classList.remove('on'); this.anel.style.display = 'none'; }
}
void VOLANTE; void TELA; void motivoNaoLiga; void _q2; void _m;
