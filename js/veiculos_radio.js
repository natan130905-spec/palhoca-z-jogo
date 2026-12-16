// carro-interior-v1 — RÁDIO do carro: a multimídia do painel toca música de um link do YouTube que o jogador cola.
// Regras (termos do YouTube): só o player oficial (IFrame Player API, youtube-nocookie.com), SEMPRE visível enquanto toca (nada de áudio
// sem o vídeo, nada de baixar/extrair áudio, nada de bloquear anúncio). O vídeo aparece "dentro" da tela do carro: o iframe é um elemento
// da página posto por cima da tela 3D a cada quadro (transformação projetiva dos 4 cantos). Se a tela projetada ficar menor que o mínimo do
// YouTube (200 px de altura), o player fica no tamanho mínimo (356×200) centrado na tela do carro. Fora de vista (3ª pessoa, olhando para
// trás) ou saindo do carro → pausa (sair = para). Jogo pausado → pausa e volta depois.
// Entrada: só aceita links youtube.com/watch?v=, youtu.be/, music.youtube.com, /shorts/, /embed/, /live/; tira o id de 11 caracteres com
// expressão estrita; o texto nunca vai para o HTML (só textContent). Sem rede/sem YouTube: avisa e o jogo segue.
// Jogo: o volume faz barulho que os zumbis ouvem — game.ruido?.(pos, raio, 'radio') se existir (gancho do agente dos zumbis), senão
// game.noise(pos, raio). Raio = 6 + 34 × volume (m), a cada 1,5 s enquanto toca.
import * as THREE from 'three';
import { TELA } from './veiculos_modelo.js';

import { idDoLink, ID } from './veiculos_link.js';
export { idDoLink };

const CSS = `
#vRadio{position:fixed;inset:0;z-index:17;display:none;place-items:center;background:rgba(8,9,10,.55);font-family:system-ui,sans-serif;color:#eee}
#vRadio.on{display:grid}
#vRadio .cx{width:min(440px,92vw);max-height:92vh;overflow:auto;background:rgba(22,24,26,.97);border-radius:12px;padding:12px 14px;display:grid;gap:9px;box-shadow:inset 0 0 0 1px rgba(255,255,255,.14)}
#vRadio h3{margin:0;font:700 15px system-ui;letter-spacing:.04em}
#vRadio .lin{display:flex;gap:8px;align-items:center}
#vRadio input[type=url]{flex:1;min-width:0;font:500 15px system-ui;padding:10px;border-radius:8px;border:0;background:#33383d;color:#fff}
#vRadio button{font:600 14px system-ui;padding:10px 12px;border-radius:8px;border:0;background:#3a3f44;color:#fff;min-height:40px}
#vRadio button.pri{background:#2f7a4c}
#vRadio button.x{background:transparent;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}
#vRadio .msg{font:500 13px system-ui;min-height:18px;color:#f0c674}
#vRadio input[type=range]{flex:1}
#vRadio .rec{display:grid;gap:5px}
#vRadio .rec button{text-align:left;font-weight:500;background:#2b2f33;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#vRadio small{opacity:.65}
#vYT{position:fixed;left:0;top:0;width:356px;height:200px;z-index:3;transform-origin:0 0;display:none;pointer-events:none;background:#000;box-shadow:0 0 0 1px rgba(255,255,255,.15)}
#vYT.on{display:block}
#vYT iframe,#vYT>div{width:100%;height:100%;border:0;display:block}
`;
const KEY = 'pz_radio_recentes';
const lerRecentes = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(a) ? a.filter(x => x && ID.test(x.id)).slice(0, 6) : []; } catch (e) { return []; } };
const gravaRecentes = (a) => { try { localStorage.setItem(KEY, JSON.stringify(a.slice(0, 6))); } catch (e) {} };

let _api = null; // promessa do YT (carrega 1 vez)
function carregarAPI(ms = 9000) {
  if (_api) return _api;
  _api = new Promise((ok, falha) => {
    if (window.YT && window.YT.Player) return ok(window.YT);
    const ant = window.onYouTubeIframeAPIReady; const to = setTimeout(() => { _api = null; falha(new Error('tempo')); }, ms);
    window.onYouTubeIframeAPIReady = () => { clearTimeout(to); try { ant && ant(); } catch (e) {} ok(window.YT); };
    const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; s.async = true;
    s.onerror = () => { clearTimeout(to); _api = null; falha(new Error('rede')); }; document.head.appendChild(s);
  });
  return _api;
}

const _v = new THREE.Vector3();
export class Radio {
  constructor(V) {
    this.V = V; this.player = null; this.id = null; this.titulo = ''; this.sub = ''; this.tocando = false; this.vol = 0.5; this.querTocar = false; this.pausadoPor = null; this.ruidoT = 0;
    this.est = { aberto: 0, tocar: 0, recusados: 0, semRede: 0, ruidos: 0, modo: '' };
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    const d = this.el = document.createElement('div'); d.id = 'vRadio'; d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', 'Rádio do carro');
    d.innerHTML = `<div class="cx"><h3>RÁDIO</h3>
      <div class="lin"><input type="url" id="vrLink" inputmode="url" autocomplete="off" spellcheck="false" placeholder="Cole aqui o link do YouTube" aria-label="Link do YouTube"><button class="pri" id="vrTocar">Tocar</button></div>
      <div class="msg" id="vrMsg"></div>
      <div class="lin"><button id="vrPausa">Pausar</button><button id="vrParar">Parar</button><span style="font:600 13px system-ui">Vol</span><input type="range" id="vrVol" min="0" max="100" value="50" aria-label="Volume"></div>
      <small>O vídeo aparece na tela do carro. O volume alto atrai zumbis.</small>
      <div class="rec" id="vrRec"></div>
      <button class="x" id="vrFechar">Fechar</button></div>`;
    document.body.appendChild(d);
    const yt = this.yt = document.createElement('div'); yt.id = 'vYT'; yt.innerHTML = '<div id="vYTp"></div>'; document.body.appendChild(yt);
    const $ = (i) => document.getElementById(i);
    $('vrTocar').onclick = () => this.tocarLink($('vrLink').value);
    $('vrLink').addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') this.tocarLink($('vrLink').value); });
    $('vrLink').addEventListener('keyup', (e) => e.stopPropagation());
    $('vrPausa').onclick = () => this.alternar(); $('vrParar').onclick = () => this.parar();
    $('vrVol').oninput = () => this.volume(+$('vrVol').value / 100);
    $('vrFechar').onclick = () => this.fechar();
    d.addEventListener('click', (e) => { if (e.target === d) this.fechar(); });
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'pointerdown', 'mousedown', 'wheel']) d.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    // jogo pausado / aba escondida → pausa; volta depois
    this._int = setInterval(() => this._vigia(), 400);
  }
  get aberto() { return this.el.classList.contains('on'); }
  abrir() { this.est.aberto++; this.el.classList.add('on'); this._msg(''); this._recentes(); this._botoes(); const G = this.V.g; G.input && (G.input.enabled = false); }
  fechar() { this.el.classList.remove('on'); const G = this.V.g; if (G.running && G.input) G.input.enabled = true; }
  _msg(t) { document.getElementById('vrMsg').textContent = t || ''; }
  _botoes() { document.getElementById('vrPausa').textContent = this.tocando ? 'Pausar' : 'Continuar'; }
  _recentes() {
    const box = document.getElementById('vrRec'); box.textContent = ''; const L = lerRecentes(); if (!L.length) return;
    const t = document.createElement('small'); t.textContent = 'Recentes:'; box.appendChild(t);
    for (const r of L) { const b = document.createElement('button'); b.textContent = (r.t || 'vídeo') + ' · ' + r.id; b.onclick = () => this.tocarId(r.id); box.appendChild(b); }
  }
  tocarLink(txt) {
    const id = idDoLink(txt);
    if (!id) { this.est.recusados++; this._msg('Esse link não parece do YouTube. Cole um link de vídeo (youtube.com/watch?v=…, youtu.be/…, shorts ou music.youtube.com).'); return false; }
    return this.tocarId(id);
  }
  async tocarId(id) {
    if (!ID.test(id)) return false;
    const v = this.V.atual; if (!v) { this._msg('Entre no carro para ouvir o rádio.'); return false; }
    if (!v.ligado && !v.s.bateria) { this._msg('Sem bateria: o rádio não liga.'); return false; }
    this.est.tocar++; this.id = id; this.titulo = 'carregando…'; this.sub = ''; this.querTocar = true; this._msg('Carregando o YouTube…');
    let YT; try { YT = await carregarAPI(); } catch (e) { this.est.semRede++; this.titulo = ''; this.querTocar = false; this._msg('Não deu para falar com o YouTube (sem internet?). O jogo continua normal.'); return false; }
    if (this.id !== id) return false;
    const L = lerRecentes().filter(r => r.id !== id); L.unshift({ id, t: '' }); gravaRecentes(L);
    this.yt.classList.add('on');
    if (this.player && this.player.loadVideoById) { this.player.loadVideoById(id); this.player.setVolume(this.vol * 100); this._msg(''); return true; }
    this.player = new YT.Player('vYTp', { host: 'https://www.youtube-nocookie.com', videoId: id, width: 356, height: 200,
      playerVars: { playsinline: 1, controls: 0, rel: 0, modestbranding: 1, origin: location.origin },
      events: {
        onReady: (e) => { e.target.setVolume(this.vol * 100); e.target.playVideo(); this._msg(''); },
        onStateChange: (e) => { const S = YT.PlayerState; this.tocando = e.data === S.PLAYING; if (e.data === S.ENDED) { this.tocando = false; this.sub = 'fim'; }
          try { const d = this.player.getVideoData(); if (d && d.title) { this.titulo = String(d.title).slice(0, 80); const L2 = lerRecentes(); const r = L2.find(x => x.id === this.id); if (r && !r.t) { r.t = this.titulo; gravaRecentes(L2); } } } catch (er) {}
          this._botoes(); },
        onError: () => { this.tocando = false; this.titulo = ''; this._msg('Esse vídeo não pode tocar fora do YouTube. Tente outro link.'); },
      } });
    return true;
  }
  alternar() { if (!this.player || !this.player.getPlayerState) return; if (this.tocando) { this.querTocar = false; this.player.pauseVideo(); } else { this.querTocar = true; this.player.playVideo(); } }
  volume(k) { this.vol = Math.max(0, Math.min(1, k)); try { this.player && this.player.setVolume(this.vol * 100); } catch (e) {} }
  parar() { this.querTocar = false; this.tocando = false; this.titulo = ''; this.sub = ''; this.id = null; try { this.player && this.player.stopVideo(); } catch (e) {} this.yt.classList.remove('on'); this._botoes(); }
  // carro: saiu → para
  saiu() { this.fechar(); this.parar(); }
  _vigia() {
    const G = this.V.g; if (!this.player || !this.player.pauseVideo) return;
    const parado = !G.running || document.hidden;
    if (parado && this.tocando) { this.pausadoPor = 'jogo'; this.player.pauseVideo(); }
    else if (!parado && this.pausadoPor === 'jogo' && this.querTocar && !this._foraDeVista) { this.pausadoPor = null; this.player.playVideo(); }
  }
  // por quadro (carro em uso): posição do player sobre a tela 3D; fora de vista → pausa; barulho
  quadro(dt) {
    const V = this.V, v = V.atual; if (!this.id || !v || !v.obj) return;
    const cam = V.g.camera, W = innerWidth, H = innerHeight, N = v.obj.userData.nos.tela; N.updateMatrixWorld();
    const cs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([sx, sy]) => { _v.set(-sx * TELA.w / 2, sy * TELA.h / 2, 0).applyMatrix4(N.matrixWorld).project(cam); return [(_v.x + 1) / 2 * W, (1 - _v.y) / 2 * H, _v.z]; });
    // (o plano da tela foi girado 180° em y: −x local fica à esquerda de quem olha de dentro)
    const fora = V.camModo === 1 || cs.some(c => c[2] > 1 || c[2] < -1) || cs.every(c => c[0] < 0) || cs.every(c => c[0] > W) || cs.every(c => c[1] > H) || cs.every(c => c[1] < 0);
    this._foraDeVista = fora;
    if (fora) { if (this.tocando) { this.pausadoPor = 'vista'; this.player.pauseVideo(); } this.yt.classList.remove('on'); this.est.modo = 'fora'; }
    else {
      this.yt.classList.add('on');
      if (this.pausadoPor === 'vista' && this.querTocar && V.g.running) { this.pausadoPor = null; this.player.playVideo?.(); }
      const alt = Math.min(Math.hypot(cs[2][0] - cs[0][0], cs[2][1] - cs[0][1]), Math.hypot(cs[3][0] - cs[1][0], cs[3][1] - cs[1][1]));
      if (alt >= 200) { this.yt.style.transform = matriz(356, 200, cs); this.est.modo = 'tela'; }
      else { const cx = (cs[0][0] + cs[3][0]) / 2, cy = (cs[0][1] + cs[3][1]) / 2, x = Math.max(4, Math.min(W - 360, cx - 178)), y = Math.max(4, Math.min(H - 204, cy - 100));
        this.yt.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`; this.est.modo = 'minimo'; }
    }
    // barulho (zumbis ouvem)
    if (this.tocando && (this.ruidoT -= dt) <= 0) { this.ruidoT = 1.5; const r = (6 + 34 * this.vol) * (1 + 0.6 * (V.janelaAberta?.() || 0)), G = V.g; this.est.ruidos++; this.est.ultimoRaio = r; // vidro aberto: mais barulho para fora
      if (typeof G.ruido === 'function') G.ruido(v.cur.p, r, 'radio'); else G.noise?.(v.cur.p, r); }
  }
}
// matrix3d que leva o retângulo (0,0)-(w,h) aos 4 cantos projetados [sup-esq, sup-dir, inf-esq, inf-dir]
function matriz(w, h, c) {
  const adj = (m) => [m[4] * m[8] - m[5] * m[7], m[2] * m[7] - m[1] * m[8], m[1] * m[5] - m[2] * m[4], m[5] * m[6] - m[3] * m[8], m[0] * m[8] - m[2] * m[6], m[2] * m[3] - m[0] * m[5], m[3] * m[7] - m[4] * m[6], m[1] * m[6] - m[0] * m[7], m[0] * m[4] - m[1] * m[3]];
  const mm = (a, b) => { const r = []; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k = 0; k < 3; k++) s += a[3 * i + k] * b[3 * k + j]; r.push(s); } return r; };
  const mv = (m, v) => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[3] * v[0] + m[4] * v[1] + m[5] * v[2], m[6] * v[0] + m[7] * v[1] + m[8] * v[2]];
  const base = (x1, y1, x2, y2, x3, y3, x4, y4) => { const m = [x1, x2, x3, y1, y2, y3, 1, 1, 1], v = mv(adj(m), [x4, y4, 1]); return mm(m, [v[0], 0, 0, 0, v[1], 0, 0, 0, v[2]]); };
  const s = base(0, 0, w, 0, 0, h, w, h), d = base(c[0][0], c[0][1], c[1][0], c[1][1], c[2][0], c[2][1], c[3][0], c[3][1]);
  const t = mm(d, adj(s)); for (let i = 0; i < 9; i++) t[i] /= t[8];
  return `matrix3d(${t[0]},${t[3]},0,${t[6]},${t[1]},${t[4]},0,${t[7]},0,0,1,0,${t[2]},${t[5]},0,${t[8]})`;
}
