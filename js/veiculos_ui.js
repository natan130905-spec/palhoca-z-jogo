// veiculos-v1 — tela de dirigir. Celular: o VOLANTE 3D do carro é o controle (dedo encosta perto do volante → pega; gira em volta do
// centro como um volante de verdade, ±1,5 volta; solto → volta ao centro sozinho); pedais à direita (ACELERAR alto, FREIO/RÉ ao lado);
// SAIR, BUZINA, CÂMERA. Fora do volante, arrastar = olhar. Em 3ª pessoa (volante fora da tela): arrastar na metade esquerda = esterçar.
// PC: W/S, A/D, Espaço (freio de mão), H buzina, C câmera, E sai; com o cursor livre, arrastar o volante com o mouse (o resto = olhar).
// Painel: velocidade, gasolina, condição e aviso (não liga / sem gasolina). Escolha do carro trancado (gazua / quebrar vidro).
import * as THREE from 'three';
import { TANQUE } from './veiculos_dados.js';
import { VOLANTE, pontoVolante } from './veiculos_modelo.js';
import { velocidades } from './veiculos_fisica.js';
import { apiGazua } from './veiculos_gazua.js';

const $ = (id) => document.getElementById(id);
const CSS = `
#vDir{position:fixed;inset:0;z-index:2;pointer-events:none;display:none;font-family:system-ui,sans-serif;color:#f2f0ea}
body.dirigindo #vDir{display:block}
body.dirigindo #touch .tb,body.dirigindo #stickZone,body.dirigindo #joyHint,body.dirigindo #stick,body.dirigindo #hotbar,body.dirigindo #weapon,body.dirigindo #cross,body.dirigindo #ponto{display:none!important}
#vVolZona{position:absolute;left:0;top:0;width:56%;height:100%;pointer-events:auto;touch-action:none}
#vOlhaZona{position:absolute;right:0;top:0;width:44%;height:100%;pointer-events:auto;touch-action:none}
.vPed{position:absolute;pointer-events:auto;touch-action:none;border-radius:10px;background:rgba(20,22,24,.38);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.28);display:grid;place-items:center;font:600 11px system-ui;letter-spacing:.08em;color:rgba(255,255,255,.8)}
.vPed.press{background:rgba(255,255,255,.22)}
.vPed i{display:block;width:62%;height:62%;border-radius:6px;background:repeating-linear-gradient(0deg,rgba(255,255,255,.22) 0 4px,transparent 4px 9px)}
#vAcel{right:calc(env(safe-area-inset-right,0px) + 18px);bottom:20px;width:70px;height:124px}
#vFreio{right:calc(env(safe-area-inset-right,0px) + 100px);bottom:20px;width:84px;height:70px}
.vBt{position:absolute;pointer-events:auto;touch-action:none;width:50px;height:50px;border-radius:50%;background:rgba(20,22,24,.42);box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.3);display:grid;place-items:center;font:700 10px system-ui;letter-spacing:.06em}
.vBt.press{background:rgba(255,255,255,.25)}
#vSair{right:calc(env(safe-area-inset-right,0px) + 18px);top:96px}
#vBuz{right:calc(env(safe-area-inset-right,0px) + 76px);top:96px}
#vCam{right:calc(env(safe-area-inset-right,0px) + 134px);top:96px}
#vPainel{position:absolute;left:50%;bottom:8px;transform:translateX(-50%);display:flex;gap:12px;align-items:center;padding:5px 12px;border-radius:8px;background:rgba(12,13,14,.55);font:600 13px system-ui;white-space:nowrap}
#vPainel b{font-size:20px;font-variant-numeric:tabular-nums}
#vPainel .bar{width:58px;height:6px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}#vPainel .bar i{display:block;height:100%;background:#e8b923}
#vPainel .cond i{background:#8fbf4a}
#vAviso{position:absolute;left:50%;top:30%;transform:translateX(-50%);font:600 15px system-ui;text-shadow:0 1px 3px #000}
#vAjuda{position:absolute;left:50%;bottom:44px;transform:translateX(-50%);font:500 12px system-ui;opacity:.75;text-shadow:0 1px 2px #000;white-space:nowrap}
body.mobile #vAjuda{display:none}
body:not(.mobile) #vVolZona,body:not(.mobile) #vOlhaZona,body:not(.mobile) .vPed,body:not(.mobile) .vBt{display:none}
#vDedo{position:absolute;width:46px;height:46px;margin:-23px 0 0 -23px;border-radius:50%;background:rgba(255,255,255,.28);box-shadow:0 0 0 2px rgba(255,255,255,.65);display:none;pointer-events:none;z-index:5}
#vEscolha{position:fixed;inset:0;z-index:16;display:grid;place-items:center;background:rgba(8,9,10,.55)}
#vEscolha>div{background:rgba(22,24,26,.96);border-radius:10px;padding:14px 16px;display:grid;gap:8px;min-width:240px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14);font:500 14px system-ui;color:#eee}
#vEscolha button{font:600 15px system-ui;padding:11px 12px;border-radius:8px;border:0;background:#3a3f44;color:#fff;text-align:left}
#vEscolha button.x{background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25);text-align:center}
#vEscolha small{opacity:.7;display:block;font-weight:500}
#vProg{position:fixed;left:50%;top:62%;transform:translateX(-50%);z-index:4;width:200px;padding:6px 10px;border-radius:8px;background:rgba(12,13,14,.7);font:600 13px system-ui;color:#eee;text-align:center;display:none;pointer-events:none}
#vProg .bar{height:6px;margin-top:5px;border-radius:3px;background:rgba(255,255,255,.18);overflow:hidden}#vProg .bar i{display:block;height:100%;background:#7fa7c9}
`;
const _v = new THREE.Vector3();

export class VeiculosUI {
  constructor(V, mobile) {
    this.V = V; this.mobile = mobile; this.pedalAcel = 0; this.pedalRe = 0; this.freioMao = false; this.volante3p = null;
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = this.el = document.createElement('div'); d.id = 'vDir';
    d.innerHTML = `<div id="vVolZona"></div><div id="vOlhaZona"></div>
      <div class="vPed" id="vFreio" aria-label="Freio e ré"><span>FREIO · RÉ</span></div><div class="vPed" id="vAcel" aria-label="Acelerar"><i></i></div>
      <div class="vBt" id="vSair" aria-label="Sair do carro">SAIR</div><div class="vBt" id="vBuz" aria-label="Buzina">BUZ</div><div class="vBt" id="vCam" aria-label="Trocar câmera">CAM</div>
      <div id="vPainel"><span><b id="vKmh">0</b> km/h</span><span>⛽ <span class="bar"><i id="vComb"></i></span></span><span class="cond">🔧 <span class="bar"><i id="vCond"></i></span> <span id="vCondN"></span></span></div>
      <div id="vAviso"></div><div id="vAjuda">W/S acelera/freia · A/D volante (ou arraste o volante com o cursor livre) · Espaço freio de mão · H buzina · C câmera · E sai</div><div id="vDedo"></div>`;
    document.body.appendChild(d);
    const pr = document.createElement('div'); pr.id = 'vProg'; pr.innerHTML = '<span id="vProgT"></span><div class="bar"><i id="vProgB"></i></div>'; document.body.appendChild(pr);
    this._toques(); this._mouse();
    addEventListener('keydown', (e) => { const G = this.V.g; if (!this.V.atual || !G.input.enabled) return; if (e.code === 'KeyH') this.V.buzinaMao(); if (e.code === 'KeyC') this.V.trocarCamera(); });
  }
  mostrar(on) {
    document.body.classList.toggle('dirigindo', on); this.pedalAcel = this.pedalRe = 0; this.freioMao = false; this.volante3p = null; this._solta();
    if (!this.mobile) { try { if (on) document.exitPointerLock?.(); else $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} }
    this.modo();
  }
  modo() { $('vCam').textContent = this.V.camModo ? '1ª' : '3ª'; }

  // ---------------------------------------------------------------- volante na tela: elipse do aro projetada
  elipse() {
    const V = this.V, v = V.atual; if (!v || !v.obj || V.camModo) return null;
    const cam = V.g.camera, W = innerWidth, H = innerHeight, o = v.obj; o.updateMatrixWorld();
    const pr = (p) => { _v.copy(p).applyMatrix4(o.matrixWorld).project(cam); return [(_v.x + 1) / 2 * W, (1 - _v.y) / 2 * H, _v.z]; };
    const c = pr(VOLANTE.c), top = pr(pontoVolante(0, new THREE.Vector3())), esq = pr(pontoVolante(Math.PI / 2, new THREE.Vector3()));
    if (c[2] > 1) return null;
    return { cx: c[0], cy: c[1], U: [top[0] - c[0], top[1] - c[1]], L: [esq[0] - c[0], esq[1] - c[1]] };
  }
  // toque (x, y) no plano do volante: [α (esquerda), β (cima)] em raios do aro
  _plano(E, x, y) { const dx = x - E.cx, dy = y - E.cy, [a, b] = E.L, [c, d] = E.U, det = a * d - b * c; if (Math.abs(det) < 1e-6) return null;
    return [(dx * d - dy * c) / det, (a * dy - b * dx) / det]; }
  pegar(x, y) { // começa a girar se o toque estiver no volante ou perto (raio generoso). true = pegou
    const E = this.elipse(); if (!E) return false; const p = this._plano(E, x, y); if (!p) return false; const rho = Math.hypot(p[0], p[1]);
    if (rho > 1.9) return false;
    this.V.vol.pego = true; this._ang = rho > 0.25 ? Math.atan2(p[0], p[1]) : null; this._dedo(x, y); return true;
  }
  girar(x, y) {
    const E = this.elipse(); if (!E) return; const p = this._plano(E, x, y); if (!p) return; this._dedo(x, y);
    if (Math.hypot(p[0], p[1]) < 0.25) return; // perto do centro: sem ângulo confiável
    const a = Math.atan2(p[0], p[1]); if (this._ang === null || this._ang === undefined) { this._ang = a; return; }
    let d = a - this._ang; d = Math.atan2(Math.sin(d), Math.cos(d)); this._ang = a;
    const lim = 1.5 * Math.PI * 2; this.V.vol.a = Math.max(-lim, Math.min(lim, this.V.vol.a + d));
  }
  _solta() { this.V.vol.pego = false; this._ang = null; $('vDedo').style.display = 'none'; }
  _dedo(x, y) { if (!this.mostraDedo) return; const e = $('vDedo'); e.style.display = 'block'; e.style.left = x + 'px'; e.style.top = y + 'px'; }

  _toques() {
    const opt = { passive: false }, G = () => this.V.g, inp = () => G().input;
    // metade esquerda: volante (1ª pessoa) ou esterço simples (3ª pessoa); fora do volante = olhar
    const zona = $('vVolZona'); let vid = null, modo = null, x0 = 0, lx = 0, ly = 0;
    let toque = null; // carro-interior-v1: toque curto (sem arrastar) em peça da cabine = usar (multimídia, porta-luvas, quebra-sol)
    zona.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); if (vid !== null) return; const t = e.changedTouches[0]; vid = t.identifier; x0 = lx = t.clientX; ly = t.clientY;
      toque = !this.V.camModo && this.V.alvoToque(t.clientX, t.clientY) ? { x: t.clientX, y: t.clientY, t: e.timeStamp } : null;
      if (this.V.camModo) { modo = '3p'; this.volante3p = 0; } else modo = !toque && this.pegar(t.clientX, t.clientY) ? 'vol' : 'olha'; }, opt);
    zona.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) { if (t.identifier !== vid) continue;
      if (modo === 'vol') this.girar(t.clientX, t.clientY);
      else if (modo === '3p') this.volante3p = Math.max(-1, Math.min(1, -(t.clientX - x0) / 110));
      else { const I = inp(), ts = I.touchSens; I._touchLook = true; I.lookDX += (t.clientX - lx) * ts; I.lookDY += (t.clientY - ly) * ts; }
      lx = t.clientX; ly = t.clientY; } }, opt);
    const fim = (e) => { for (const t of e.changedTouches) if (t.identifier === vid) { vid = null; if (modo === 'vol') this._solta(); if (modo === '3p') this.volante3p = null; modo = null;
      if (toque && e.type === 'touchend' && Math.hypot(t.clientX - toque.x, t.clientY - toque.y) < 14 && e.timeStamp - toque.t < 450) this.V.tocar(toque.x, toque.y); toque = null; } };
    zona.addEventListener('touchend', fim); zona.addEventListener('touchcancel', fim);
    // metade direita: olhar
    const oz = $('vOlhaZona'), lk = new Map();
    oz.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); for (const t of e.changedTouches) lk.set(t.identifier, [t.clientX, t.clientY, t.clientX, t.clientY, e.timeStamp]); }, opt);
    oz.addEventListener('touchmove', (e) => { if (e.cancelable) e.preventDefault(); const I = inp(); for (const t of e.changedTouches) { const p = lk.get(t.identifier); if (!p) continue;
      I._touchLook = true; I.lookDX += (t.clientX - p[0]) * I.touchSens; I.lookDY += (t.clientY - p[1]) * I.touchSens; p[0] = t.clientX; p[1] = t.clientY; } }, opt);
    const oend = (e) => { for (const t of e.changedTouches) { const p = lk.get(t.identifier); lk.delete(t.identifier);
      if (p && e.type === 'touchend' && !this.V.camModo && Math.hypot(t.clientX - p[2], t.clientY - p[3]) < 14 && e.timeStamp - p[4] < 450) this.V.tocar(p[2], p[3]); } };
    oz.addEventListener('touchend', oend); oz.addEventListener('touchcancel', oend);
    // pedais (segurar) e botões (toque)
    const segura = (id, on, off) => { const el = $(id); let bid = null;
      el.addEventListener('touchstart', (e) => { if (e.cancelable) e.preventDefault(); bid = e.changedTouches[0].identifier; el.classList.add('press'); on(); }, opt);
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === bid) { bid = null; el.classList.remove('press'); off(); } };
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end); };
    segura('vAcel', () => this.pedalAcel = 1, () => this.pedalAcel = 0);
    segura('vFreio', () => this.pedalRe = 1, () => this.pedalRe = 0);
    segura('vSair', () => this.V.sair(), () => {}); segura('vBuz', () => this.V.buzinaMao(), () => {}); segura('vCam', () => this.V.trocarCamera(), () => {});
  }
  _mouse() {
    // PC dirigindo: cursor livre. Botão esquerdo no volante = girar; fora dele = olhar (os cliques não vão para o jogo)
    let modo = null, lx = 0, ly = 0, ck = null;
    addEventListener('mousedown', (e) => { if (this.mobile || !this.V.atual || e.target !== $('c')) return; e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
      ck = e.button === 0 && !this.V.camModo && this.V.alvoToque(e.clientX, e.clientY) ? [e.clientX, e.clientY] : null;
      modo = e.button === 0 && !ck && this.pegar(e.clientX, e.clientY) ? 'vol' : 'olha'; lx = e.clientX; ly = e.clientY; }, true);
    addEventListener('mousemove', (e) => { if (!modo || !this.V.atual) return; e.stopImmediatePropagation();
      if (modo === 'vol') this.girar(e.clientX, e.clientY); else { const I = this.V.g.input; I._touchLook = false; I.lookDX += (e.clientX - lx) * I.sens; I.lookDY += (e.clientY - ly) * I.sens; }
      lx = e.clientX; ly = e.clientY; }, true);
    addEventListener('mouseup', (e) => { if (!modo) return; if (modo === 'vol') this._solta(); modo = null;
      if (ck && Math.hypot(e.clientX - ck[0], e.clientY - ck[1]) < 8) this.V.tocar(ck[0], ck[1]); ck = null; }, true);
  }

  // ---------------------------------------------------------------- painel e avisos
  quadro(dt) {
    const v = this.V.atual; if (!v) return;
    const vf = velocidades(v.f).frente;
    $('vKmh').textContent = Math.round(Math.abs(vf) * 3.6); $('vComb').style.width = (v.s.combustivel / TANQUE * 100).toFixed(1) + '%';
    $('vCond').style.width = Math.max(0, v.s.condicao).toFixed(0) + '%'; $('vCondN').textContent = Math.round(Math.max(0, v.s.condicao)) + '%';
    const av = !v.ligado ? (v.s.condicao <= 0 ? 'Carro quebrado' : !v.s.bateria ? 'Sem bateria' : v.s.combustivel <= 0.01 ? 'Sem gasolina' : 'Motor desligado') : v.s.pneu >= 0 ? 'Pneu furado' : this.V.g.player.hold ? 'Preparando área…' : '';
    if ($('vAviso').textContent !== av) $('vAviso').textContent = av;
  }
  progresso(k, txt) { const el = $('vProg'); if (k < 0) { el.style.display = 'none'; return; } el.style.display = 'block'; $('vProgT').textContent = (txt || '') + '…'; $('vProgB').style.width = Math.min(100, k * 100).toFixed(0) + '%'; }

  // carro trancado: escolha (gazua pela API da sobrevivência quando houver; quebrar o vidro; destrancar de teste com ?veic=teste)
  escolhaTrancado(v) {
    const G = this.V.g; if ($('vEscolha')) return true;
    const temApi = !!apiGazua(G), temGazua = G.invUI.inv.count('gazua') > 0;
    const d = document.createElement('div'); d.id = 'vEscolha';
    d.innerHTML = `<div><b>Carro trancado</b>
      <button type="button" data-a="gazua">Usar gazua<small>${temApi ? (temGazua ? 'abrir a fechadura em silêncio' : 'precisa de gazua') : 'precisa de gazua'}</small></button>
      <button type="button" data-a="vidro">Quebrar o vidro<small>entra na hora · BARULHO · estraga um pouco o carro</small></button>
      ${this.V.debug ? '<button type="button" data-a="teste">Destrancar (teste)</button>' : ''}
      <button type="button" class="x" data-a="x">Cancelar</button></div>`;
    document.body.appendChild(d); G.input.enabled = false; try { document.exitPointerLock?.(); } catch (e) {}
    const fecha = () => { d.remove(); if (G.running) G.input.enabled = true; if (!this.mobile && !this.V.atual) { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} } };
    d.addEventListener('click', (e) => { const a = e.target.closest('button')?.dataset.a; if (!a) return; fecha();
      if (a === 'gazua') this.V.gazua(v); else if (a === 'vidro') this.V.quebrarVidro(v); else if (a === 'teste') this.V.destrancarTeste(v); });
    return true;
  }
}
