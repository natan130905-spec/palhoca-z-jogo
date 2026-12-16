// mapa-v2 — o item "Celular": aparelho 3D genérico (sem marca) NA MÃO DIREITA do personagem (celular3d.js), com tela inicial de apps
// e o app Mapa em retrato. A tela é um canvas (desenhado aqui) usado como textura do aparelho; tocar/clicar no aparelho vira coordenada
// da tela por raio. Fundo: mundo nítido (FUNDO_CEL = 'nenhum'); 'leve' = desfoque leve só na periferia (comparação).
// Com o celular aberto o jogador anda devagar (45%), não corre, não ataca, não mira; zumbis continuam atacando.
// Abrir/fechar: item Celular na barra rápida ou na ficha (USAR), tecla M (PC), botão ✕, Esc (PC). (maos-v28: o minimapa saiu da tela.)
// Apps: registrarApp({ id, nome, sub(cel) → texto, icone(g, cx, cy, r), criar(cel) }) — hoje só o Mapa.
// Modo de revisão (PRIVADO do dono): endereço com ?revisao=1 → o Mapa mostra números dos prédios e zonas vazias (mapa_dados.js).
// Sem ?revisao=1 nada disso é calculado nem desenhado.
import { ITEMS } from './items.js';
import { prepararDesenho, desenharMapa, NOME_TIPO, COR_ZONA, ICONES_MARCA, CORES_MARCA, desenharGlifo } from './mapa_desenho.js';
import { Celular3D, TELA, FUNDO_CEL } from './celular3d.js';

const $ = (id) => document.getElementById(id);
export const REVISAO = (() => { try { return new URLSearchParams(location.search).get('revisao') === '1'; } catch (e) { return false; } })();
export const ABRIR_MS = 350, FECHAR_MS = 260;
const KEY_MARC = 'pz_marcadores_v1', KEY_DADO = 'pz_celular_dado_v1', KEY_APP = 'pz_celular_app_v1';
export const MAX_MARCAS = 50, MAX_NOME = 40;
const ler = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const gravar = (k, v) => { try { localStorage.setItem(k, v); return true; } catch (e) { return false; } };
const reduzir = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
const el = (tag, cls, pai) => { const e = document.createElement(tag); if (cls) e.className = cls; if (pai) pai.appendChild(e); return e; };
const FONTE = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
// tamanho de letra em px lógicos arredondado para px inteiros do canvas (texto mais nítido)
const fonte = (peso, px) => `${peso} ${Math.round(px * TELA.K) / TELA.K}px ${FONTE}`;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const corta = (g, t, max) => { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };

// ---------------------------------------------------------------- registro de apps
export const APPS = [];
export function registrarApp(app) { if (!APPS.some(a => a.id === app.id)) APPS.push(app); }

// ---------------------------------------------------------------- marcadores (salvos no aparelho, chave própria)
export function limparMarcas(lista, W = 1e4, H = 1e4) {
  const out = [], ids = new Set();
  for (const m of Array.isArray(lista) ? lista : []) {
    if (!m || typeof m !== 'object' || out.length >= MAX_MARCAS) continue;
    const x = +m.x, z = +m.z; if (!Number.isFinite(x) || !Number.isFinite(z) || Math.abs(x) > W / 2 + 50 || Math.abs(z) > H / 2 + 50) continue;
    let id = typeof m.id === 'string' && /^[a-z0-9]{1,24}$/i.test(m.id) ? m.id : 'm' + out.length.toString(36) + Math.random().toString(36).slice(2, 7);
    if (ids.has(id)) id += out.length; ids.add(id);
    out.push({ id, x: +x.toFixed(1), z: +z.toFixed(1), nome: String(typeof m.nome === 'string' ? m.nome : '').replace(/[\u0000-\u001f]/g, ' ').slice(0, MAX_NOME),
      ic: ICONES_MARCA.includes(m.ic) ? m.ic : 'bandeira', cor: CORES_MARCA.includes(m.cor) ? m.cor : CORES_MARCA[0] });
  }
  return out;
}

const CSS = `
#celular{position:absolute;inset:0;pointer-events:none;z-index:6}
#celular[hidden]{display:none}
#celToque{position:absolute;pointer-events:auto;touch-action:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
#celular .cel-fechar{position:absolute;pointer-events:auto;width:44px;height:44px;border-radius:50%;border:0;background:rgba(12,14,11,.72);color:#e9e4d4;box-shadow:inset 0 0 0 1px rgba(233,228,212,.3);
  display:grid;place-items:center;cursor:pointer;padding:0;touch-action:manipulation;z-index:2;transition:opacity .2s}
#celular .cel-fechar svg{width:20px;height:20px;stroke:currentColor;stroke-width:2.2;fill:none}
#celular.fora .cel-fechar{opacity:0;pointer-events:none}
#celVinheta{position:fixed;inset:0;pointer-events:none;z-index:1;-webkit-backdrop-filter:blur(2.2px);backdrop-filter:blur(2.2px)}
#celVinheta[hidden]{display:none}
#celEd{position:absolute;left:calc(10px + env(safe-area-inset-left,0px));top:calc(6px + env(safe-area-inset-top,0px));width:min(400px,calc(58vw));box-sizing:border-box;pointer-events:auto;z-index:7;max-height:calc(100vh - 12px);overflow-y:auto;overscroll-behavior:contain;
  background:rgba(14,16,14,.94);border-radius:12px;box-shadow:0 0 0 1px rgba(233,228,212,.25),0 8px 24px rgba(0,0,0,.5);padding:8px;color:#e9e4d4;font:500 13px system-ui,sans-serif;display:grid;gap:7px}
body:not(.mobile) #celEd{left:50%;transform:translateX(-60%)}
#celEd[hidden]{display:none}
#celEd .ed-l1{display:flex;gap:6px}#celEd input{flex:1;min-width:0;height:40px;box-sizing:border-box;border-radius:8px;border:1px solid rgba(233,228,212,.35);background:#1f231f;color:#fff;font:500 16px system-ui,sans-serif;padding:0 10px}
#celEd button{height:40px;min-width:44px;border-radius:8px;border:0;background:#2b302b;color:#e9e4d4;font:600 14px system-ui,sans-serif;cursor:pointer;padding:0 12px;touch-action:manipulation}
#celEd button.pri{background:#e8b923;color:#1a1712}#celEd button.perigo{background:#6e2620;color:#fff}
#celEd .ed-l2{display:flex;gap:5px;flex-wrap:wrap;align-items:center}#celEd .ed-l2 button{padding:0;width:44px;display:grid;place-items:center}
#celEd .ed-l2 button.sel{box-shadow:inset 0 0 0 2px #e8b923}#celEd .ed-cor{width:44px;height:40px}#celEd .ed-cor i{display:block;width:22px;height:22px;border-radius:50%;margin:auto;box-shadow:0 0 0 1.5px #000}
#celEd canvas{width:22px;height:22px}#celEd .ed-l3{display:flex;gap:6px;justify-content:flex-end}#celEd .ed-tit{font:700 13px system-ui,sans-serif;opacity:.85}
body.cel-aberto #touch .tb,body.cel-aberto #weapon,body.cel-aberto #pickHint,body.cel-aberto #cross,body.cel-aberto #ponto,body.cel-aberto #luneta,body.cel-aberto #buildHint{visibility:hidden!important}
#topr .cel-mm{position:absolute;right:2px;bottom:2px;width:20px;height:20px;border-radius:6px;background:rgba(12,14,11,.8);box-shadow:0 0 0 1px rgba(233,228,212,.3);display:grid;place-items:center;pointer-events:none}
#topr .cel-mm svg{width:13px;height:13px;stroke:#e9e4d4;stroke-width:2;fill:none}
#topr #mm{pointer-events:auto;cursor:pointer}
`;
const SVG_FECHAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
const SVG_CEL = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M10.5 5h3"/></svg>';

export class MapaCelular {
  constructor(G, mobile) {
    this.G = G; this.mobile = mobile; this.aberto = false; this.estado = 'fechado'; this.t = 0; this.a = 0; this.perto = 0; this.app = null; this.inst = {};
    this.modoFundo = FUNDO_CEL; // 'nenhum' | 'leve'
    this.marcas = this._lerMarcas(); this.revisao = REVISAO;
    if (!$('celCss')) { const st = el('style'); st.id = 'celCss'; st.textContent = CSS; document.head.appendChild(st); }
    // tela (canvas da textura do aparelho 3D)
    this.cv = document.createElement('canvas'); this.cv.width = TELA.W * TELA.K; this.cv.height = TELA.H * TELA.K; this.g = this.cv.getContext('2d');
    this.W = TELA.W; this.H = TELA.H; this._telaSuja = true; this._ultTela = 0; this.desenhosTela = 0;
    this.cel3d = new Celular3D(G, this);
    const hud = $('hud');
    // borrão do fundo: logo depois do canvas do jogo, ANTES da HUD (z 1 < controles 2 < HUD 3): borra só o mundo 3D, nunca a HUD
    this.vinheta = document.createElement('div'); this.vinheta.id = 'celVinheta'; this.vinheta.hidden = true; (G.renderer?.domElement || hud).after(this.vinheta);
    const raiz = this.raiz = el('div', 'fora', hud); raiz.id = 'celular'; raiz.hidden = true; raiz.setAttribute('role', 'dialog'); raiz.setAttribute('aria-label', 'Celular');
    this.toque = el('div', '', raiz); this.toque.id = 'celToque'; this.toque.setAttribute('aria-label', 'Tela do celular');
    const fx = this.btFechar = el('button', 'cel-fechar', raiz); fx.type = 'button'; fx.innerHTML = SVG_FECHAR; fx.setAttribute('aria-label', 'Guardar o celular (M)'); fx.title = 'Guardar o celular (M)';
    fx.addEventListener('click', (e) => { e.stopPropagation(); this.fechar(); });
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'mousedown', 'wheel', 'contextmenu']) raiz.addEventListener(ev, (e) => { if (ev === 'contextmenu') e.preventDefault(); e.stopPropagation(); }, { passive: ev === 'wheel' || ev.startsWith('touch') ? true : undefined });
    this._ponteiros();
    // minimapa: tocar abre/fecha (com o aparelho desenhado no canto) — maos-v28: não há mais minimapa na tela (#mm), fica só se voltar
    const mm = $('mm');
    if (mm) { const b = el('i', 'cel-mm', $('topr')); b.innerHTML = SVG_CEL; b.hidden = true; this.mmBadge = b; mm.setAttribute('aria-label', 'Abrir o celular (mapa)'); mm.title = 'Celular: mapa (M)';
      mm.addEventListener('click', (e) => { e.preventDefault(); if (this.G.running) this.alternar(); });
      mm.addEventListener('touchend', (e) => { e.preventDefault(); if (this.G.running) this.alternar(); }); }
    addEventListener('keydown', (e) => {
      const alvo = e.target, digitando = alvo && (alvo.tagName === 'INPUT' || alvo.tagName === 'TEXTAREA' || alvo.tagName === 'SELECT');
      if (e.code === 'Escape' && this.editor && !this.editor.hidden) { e.stopImmediatePropagation(); this.fecharEditor(); return; } // Esc no campo: fecha só o editor
      if (digitando) return;
      if (e.code === 'KeyM' && !e.repeat && this.G.running && this.G.input.enabled !== undefined && !this.G.invUI?.open && !this.G.diag?.modal) { this.alternar(); }
      else if (e.code === 'Escape' && this.aberto) { e.stopImmediatePropagation(); if (this.editor && !this.editor.hidden) this.fecharEditor(); else this.fechar(); }
    }, true);
    // bússola e minimapa: marcações (pequenos losangos/pontos) depois do desenho da HUD
    const H = G.hud;
    if (H && H._compass && H._mini) {
      const c0 = H._compass.bind(H), m0 = H._mini.bind(H);
      H._compass = (p) => { c0(p); try { this._bussola(H, p); } catch (e) {} };
      H._mini = (p, z) => { m0(p, z); try { this._minimapa(H, p); } catch (e) {} };
    }
    if (typeof G.gameOver === 'function') { const go = G.gameOver.bind(G); G.gameOver = (...a) => { this.fechar(); return go(...a); }; } // morreu: guarda o celular
  }
  // ------------------------------------------------ item
  temCelular() { const U = this.G.invUI; return !!(U && U.inv && U.inv.count('celular') > 0); }
  // save antigo (antes do celular): dá 1 celular uma vez (o que não couber cai aos pés). Jogo novo já vem com ele no kit.
  _darUmaVez() {
    const U = this.G.invUI; if (!U || U.loading || !U.inv) return;
    this._dado = true;
    if (this.temCelular()) { gravar(KEY_DADO, '1'); return; }
    if (ler(KEY_DADO) === '1') return;
    const P = this.G.player, ok = U.inv.add('celular', 1);
    if (!ok && P) U.world.spawn('celular', 1, P.pos.x + 0.6, 0, P.pos.z + 0.4);
    if (ok) { const k = U.atalhos.findIndex(a => !a), idx = U.inv.slots.findIndex(s => s && s.id === 'celular'); if (k >= 0 && idx >= 0) U.atalhos[k] = { u: U.inv.slots[idx].uid }; }
    U.save(); U.render?.(); this.G.hud?.hotbar?.(true); gravar(KEY_DADO, '1');
    this.G.toast(ok ? 'Você achou um celular: toque nele na barra rápida (ou tecla M) para ver o mapa.' : 'Um celular caiu aos seus pés (mochila cheia).', 4);
  }
  alternar() { if (this.aberto) this.fechar(); else this.abrir(); }
  abrir() {
    const G = this.G;
    if (this.aberto || !G.running || G.player?.dead) return false;
    if (!this.temCelular()) { G.toast('Você não está com o celular.', 1.8); return false; }
    if (G.invUI?.open) G.invUI.toggle(false);
    if (G.hud?.menuOpen) G.hud.menu(false);
    if (G.build?.active) return false;
    const t0 = this.estado === 'fechando' ? 1 - this.t : 0;
    this.aberto = true; this.estado = 'abrindo'; this.t = t0;
    this.raiz.hidden = false; this.raiz.classList.remove('fora');
    document.body.classList.add('cel-aberto');
    this._fundo(true); this._travarMovimento(true);
    if (!this.mobile) { try { document.exitPointerLock?.(); } catch (e) {} }
    const ult = ler(KEY_APP); if (APPS.some(a => a.id === ult)) this.abrirApp(ult); else this.irHome();
    this._telaSuja = true; G.audio?.pickup?.();
    return true;
  }
  fechar() {
    if (!this.aberto) return;
    const G = this.G; this.fecharEditor();
    const t0 = this.estado === 'abrindo' ? 1 - this.t : 0;
    this.aberto = false; this.estado = 'fechando'; this.t = t0;
    this.raiz.classList.add('fora'); this.toque.style.display = 'none';
    document.body.classList.remove('cel-aberto');
    this._fundo(false); this._travarMovimento(false); this._soltarTudo();
    if (reduzir()) { this.t = 1; }
    if (!this.mobile && G.running && !G.invUI?.open && !G.hud?.menuOpen && !G.diag?.modal) { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} }
  }
  irHome() { if (this.app) this.inst[this.app]?.esconder?.(); this.app = null; this._telaSuja = true; gravar(KEY_APP, ''); }
  abrirApp(id) {
    const A = APPS.find(a => a.id === id); if (!A) { this.irHome(); return; }
    if (this.app && this.app !== id) this.inst[this.app]?.esconder?.();
    let I = this.inst[id]; if (!I) I = this.inst[id] = A.criar(this);
    this.app = id; gravar(KEY_APP, id); this._telaSuja = true;
    I.mostrar?.();
  }
  // ------------------------------------------------ quadro
  // antes do jogador (main.js loop): com o celular aberto não ataca, não mira, não recarrega, não pula, não corre
  antesDoJogador() {
    if (!this.aberto) return;
    const i = this.G.input;
    i.attack = false; i.aim = false; i.reload = false; i.tipoMun = false; i.bomb = false; i.use = false; i.next = false; i.jump = false; i.run = false; i.light = false;
  }
  update(real) {
    if (!this._dado) this._darUmaVez();
    if (this.mmBadge) { const tem = this.temCelular(); if (this.mmBadge.hidden === tem) this.mmBadge.hidden = !tem; }
    const G = this.G, P = G.player;
    if (this.estado === 'abrindo' || this.estado === 'fechando') {
      this.t = Math.min(1, this.t + real * 1000 / (this.estado === 'abrindo' ? ABRIR_MS : FECHAR_MS));
      if (this.t >= 1) { if (this.estado === 'abrindo') this.estado = 'aberto'; else { this.estado = 'fechado'; this.raiz.hidden = true; this.vinheta.hidden = true; this.inst[this.app]?.esconder?.(); } }
    }
    this.a = this.estado === 'abrindo' ? this.t : this.estado === 'aberto' ? 1 : this.estado === 'fechando' ? 1 - this.t : 0;
    // perto: trouxe o aparelho para perto do rosto para ler o mapa (não enquanto edita a marcação: o editor fica em cima)
    const querPerto = this.aberto && this.app === 'mapa' && !(this.editor && !this.editor.hidden) ? 1 : 0;
    this.perto += (querPerto - this.perto) * Math.min(1, real * 7);
    if (P) this.cel3d.quadro(P, this.a, this.perto, real);
    this.poseMao(this.estado, this.t);
    if (!this.cel3d.visivel) return;
    if (this.aberto && (G.invUI?.open || P?.dead || G.build?.active || !this.temCelular())) { this.fechar(); return; }
    // camada de toque e ✕ em cima do aparelho na tela
    const c = this.cel3d.caixaCliente();
    if (c && this.aberto) {
      const m = 6, s = this.toque.style; s.display = ''; s.left = Math.round(c.x - m) + 'px'; s.top = Math.round(c.y - m) + 'px'; s.width = Math.round(c.w + 2 * m) + 'px'; s.height = Math.round(c.h + 2 * m) + 'px';
      const fx = this.btFechar.style, vw = innerWidth; fx.left = Math.round(Math.min(vw - 50, Math.max(6, c.x + c.w - 16))) + 'px'; fx.top = Math.round(Math.max(6, c.y - 30)) + 'px';
      this.caixa = c;
      if (this.modoFundo === 'leve' && !this.vinheta.hidden) this._vinhetaFuro(this.cel3d.caixaMaos() || c);
    }
    // barra rápida: o aparelho fica sempre acima dela (medido a cada 0,5 s; NDC da borda de cima)
    if (this._vh !== innerHeight) { this._vh = innerHeight; this._lt = 0; } // tela mudou de altura (teclado virtual, girar): mede a barra já
    this._lt = (this._lt || 0) - real; if (this._lt <= 0) { this._lt = 0.5; const hb = $('hotbar'), r = hb && hb.offsetParent !== null ? hb.getBoundingClientRect() : null;
      this.cel3d.limiteBaixo = r && r.height ? 1 - 2 * (r.top - 6) / innerHeight : -0.92; this.hotbar = r; }
    if (!this.aberto && this.estado !== 'fechando') return;
    this._rt = (this._rt || 0) - real; if (this._rt <= 0) { this._rt = 1; this._telaSuja = true; } // relógio
    if (this.app) { if (this.inst[this.app]?.quadro?.(real)) this._telaSuja = true; }
    const agora = performance.now();
    if (this._telaSuja && agora - this._ultTela > 66) { this._telaSuja = false; this._ultTela = agora; this.desenharTela(); }
  }
  // encaixe da mão: feito em celular3d.js (Celular3D._mao, pela API de maos.js). Mantido para compatibilidade (mapa-v1).
  poseMao(estado, t) {}
  // fundo: 'leve' (padrão: mundo levemente borrado, com um furo onde estão o aparelho e as mãos) ou 'nenhum' (mundo nítido)
  _fundo(on) { this.vinheta.hidden = !(on && this.modoFundo === 'leve'); }
  // furo: elipse que contém o retângulo do aparelho + mãos + braços (borda suave); fora dela o mundo fica levemente borrado
  _vinhetaFuro(c) {
    { const x0 = Math.max(0, c.x), y0 = Math.max(0, c.y), x1 = Math.min(innerWidth, c.x + c.w), y1 = Math.min(innerHeight, c.y + c.h); c = { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }; }
    const q = 8, cx = Math.round((c.x + c.w / 2) / q) * q, cy = Math.round((c.y + c.h / 2) / q) * q, rx = Math.ceil(c.w * 0.85 / q) * q + q, ry = Math.ceil(c.h * 0.85 / q) * q + q;
    const k = `radial-gradient(${rx}px ${ry}px at ${cx}px ${cy}px,transparent 88%,#000 100%)`;
    if (this._vk === k) return; this._vk = k; this.furo = { cx, cy, rx, ry };
    const s = this.vinheta.style; s.webkitMaskImage = k; s.maskImage = k;
  }
  // andar devagar: o jogador lê input.move a cada quadro; enquanto aberto, ele lê 45% do valor (as escritas vão para o objeto real)
  _travarMovimento(on) {
    const I = this.G.input;
    if (on && !this._moveReal) {
      const real = this._moveReal = I.move, k = 0.45;
      I.move = { get x() { return real.x * k; }, set x(v) { real.x = v; }, get y() { return real.y * k; }, set y(v) { real.y = v; } };
      I.run = false; $('bRun')?.classList.remove('on');
      if (I.aim) { I.aim = false; $('bMira')?.classList.remove('on'); }
    } else if (!on && this._moveReal) { I.move = this._moveReal; this._moveReal = null; try { I._keys?.(); } catch (e) {} }
  }
  // ------------------------------------------------ tela (canvas → textura)
  desenharTela() {
    const g = this.g, W = this.W, H = this.H, K = TELA.K, ck = this.G.clock;
    g.setTransform(K, 0, 0, K, 0, 0);
    g.fillStyle = '#050607'; g.fillRect(0, 0, W, H);
    const b = 3.2, R = 13; // borda preta e cantos da tela
    g.save(); rr(g, b, b, W - 2 * b, H - 2 * b, R); g.clip();
    const I = this.app && this.inst[this.app];
    if (I) { I.compor?.(g, W, H); } else this._home(g, W, H);
    // barra de status (por cima do app)
    const escuro = !I || I.escuro;
    if (I && !escuro) { const gr = g.createLinearGradient(0, 0, 0, 24); gr.addColorStop(0, 'rgba(0,0,0,.42)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, W, 24); }
    g.fillStyle = '#fff'; g.font = fonte(600, 11); g.textBaseline = 'middle'; g.textAlign = 'left';
    g.fillText(ck ? ck.hhmm : '--:--', 13, 12);
    for (let k = 0; k < 4; k++) { g.globalAlpha = k === 3 ? 0.4 : 1; g.fillRect(W - 41 + k * 3.4, 15 - (3 + k * 1.6), 2.2, 3 + k * 1.6); } g.globalAlpha = 1;
    g.strokeStyle = '#fff'; g.lineWidth = 1; rr(g, W - 26, 8.5, 13, 7, 2); g.stroke(); g.fillRect(W - 24.5, 10, 7.5, 4); g.fillRect(W - 12.4, 10.6, 1.4, 2.8);
    // câmera de pontinho
    g.fillStyle = '#000'; g.beginPath(); g.arc(W / 2, 11.5, 3.6, 0, 6.283); g.fill(); g.fillStyle = '#1b2633'; g.beginPath(); g.arc(W / 2, 11.5, 1.4, 0, 6.283); g.fill();
    // barra de baixo (volta à tela inicial)
    g.fillStyle = escuro ? 'rgba(255,255,255,.75)' : 'rgba(20,20,20,.6)'; rr(g, W / 2 - 26, H - 10, 52, 3.4, 1.7); g.fill();
    g.restore();
    this.cel3d.atualizarTextura(); this.desenhosTela++;
  }
  // tela inicial: tema escuro, relógio grande e cartões dos apps (título, subtítulo, ícone redondo à direita)
  _home(g, W, H) {
    const ck = this.G.clock, gr = g.createLinearGradient(0, 0, W * 0.4, H); gr.addColorStop(0, '#1a222b'); gr.addColorStop(0.55, '#0f1418'); gr.addColorStop(1, '#0a0d10');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.fillStyle = '#f2f2f0'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.font = fonte(300, 48); g.fillText(ck ? ck.hhmm : '--:--', 13, 78);
    g.font = fonte(500, 13); g.fillStyle = '#a7b0b9'; g.fillText(ck ? `Dia ${ck.day} · ${ck.phase}` : '', 15, 98);
    this._cartoes = [];
    let y = 116;
    for (const A of APPS) {
      const x = 8, w = W - 16, h = 76;
      g.fillStyle = '#1c232a'; rr(g, x, y, w, h, 13); g.fill(); g.strokeStyle = 'rgba(255,255,255,.06)'; g.lineWidth = 1; g.stroke();
      g.fillStyle = '#f4f4f2'; g.font = fonte(650, 19); g.fillText(A.nome, x + 12, y + 32);
      g.fillStyle = '#93a0ab'; g.font = fonte(500, 12.5); g.fillText(corta(g, (A.sub && A.sub(this)) || '', w - 64), x + 12, y + 55);
      A.icone?.(g, x + w - 28, y + h / 2, 20);
      this._cartoes.push({ id: A.id, x, y, w, h }); y += h + 10;
    }
    g.fillStyle = '#56606a'; g.font = fonte(500, 12); g.textAlign = 'center'; g.fillText(this.mobile ? 'Toque num app' : 'Clique num app', W / 2, H - 24); g.textAlign = 'left';
  }
  // ------------------------------------------------ toque no aparelho (camada #celToque → raio → px da tela)
  _ponteiros() {
    const z = this.toque, P = this._pt = new Map();
    const lg = (e) => this.cel3d.logico(e.clientX, e.clientY);
    z.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); try { z.setPointerCapture(e.pointerId); } catch (er) {}
      const q = lg(e); if (!q) return; P.set(e.pointerId, q); this.cel3d.tocar(q[0]);
      this._baixo(e.pointerId, q[0], q[1], q[2]);
    });
    z.addEventListener('pointermove', (e) => { if (!P.has(e.pointerId)) return; e.preventDefault(); const q = lg(e); if (!q) return; P.set(e.pointerId, q); this._move(e.pointerId, q[0], q[1]); });
    const fim = (e) => { if (!P.has(e.pointerId)) return; const q = lg(e) || P.get(e.pointerId); P.delete(e.pointerId); this._cima(e.pointerId, q[0], q[1], e.type === 'pointerup'); };
    z.addEventListener('pointerup', fim); z.addEventListener('pointercancel', fim);
    z.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); const q = lg(e); if (!q) return; const I = this.app && this.inst[this.app]; I?.roda?.(q[0], q[1], e.deltaY); }, { passive: false });
    z.addEventListener('contextmenu', (e) => e.preventDefault());
  }
  _soltarTudo() { if (this._pt) for (const id of [...this._pt.keys()]) { const q = this._pt.get(id); this._pt.delete(id); this._cima(id, q[0], q[1], false); } }
  // botões do "sistema": barra de baixo (início). O resto vai para o app ou para os cartões da tela inicial.
  _baixo(id, x, y, dentro) {
    if (!this.aberto) return;
    this._alvoBt = null;
    if (y > this.H - 24 && Math.abs(x - this.W / 2) < 46 && this._pt.size === 1) { this._alvoBt = { tipo: 'home', id }; return; }
    const I = this.app && this.inst[this.app];
    if (I) { I.baixo?.(id, x, y, this._pt); return; }
    const c = (this._cartoes || []).find(c => x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h);
    if (c) this._alvoBt = { tipo: 'app', app: c.id, id, x, y };
  }
  _move(id, x, y) { const I = this.app && this.inst[this.app]; if (I && !(this._alvoBt && this._alvoBt.id === id)) I.move?.(id, x, y, this._pt); }
  _cima(id, x, y, ok) {
    const b = this._alvoBt;
    if (b && b.id === id) { this._alvoBt = null; if (!ok) return;
      if (b.tipo === 'home' && y > this.H - 30) this.irHome();
      else if (b.tipo === 'app' && Math.hypot(x - b.x, y - b.y) < 14) this.abrirApp(b.app);
      return; }
    const I = this.app && this.inst[this.app]; I?.cima?.(id, x, y, ok, this._pt);
  }
  // ------------------------------------------------ marcadores
  _lerMarcas() { try { const s = JSON.parse(ler(KEY_MARC) || 'null'); if (s && s.v === 1) { const W = this.G.world?.W || 1e4, H = this.G.world?.H || 1e4; return limparMarcas(s.lista, W, H); } } catch (e) {} return []; }
  _salvarMarcas() { if (!gravar(KEY_MARC, JSON.stringify({ v: 1, lista: this.marcas }))) this.G.toast('Não deu para salvar a marcação no aparelho.', 2.5); }
  novaMarca(x, z) {
    if (this.marcas.length >= MAX_MARCAS) { this.G.toast(`Limite de ${MAX_MARCAS} marcações. Apague alguma.`, 2.5); return null; }
    return this.abrirEditor({ id: null, x: +x.toFixed(1), z: +z.toFixed(1), nome: '', ic: 'base', cor: CORES_MARCA[0] });
  }
  abrirEditor(m) {
    const E = this._editor();
    this._edArm = false; this.ed = { ...m }; E.tit.textContent = m.id ? 'Editar marcação' : 'Nova marcação'; E.inp.value = m.nome || ''; E.apagar.hidden = !m.id;
    this._edSel(); E.box.hidden = false; this._edCaber();
    setTimeout(() => { try { E.inp.focus({ preventScroll: true }); if (!this.mobile) E.inp.select(); } catch (e) {} }, 30);
    this.inst.mapa?.sujo?.(); return this.ed;
  }
  fecharEditor() { if (this.editor && !this.editor.hidden) { this.editor.hidden = true; try { this._E.inp.blur(); } catch (e) {} this.ed = null; this.inst.mapa?.sujo?.(); } }
  salvarEditor() {
    const m = this.ed; if (!m) return null;
    m.nome = String(this._E.inp.value || '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, MAX_NOME);
    if (m.id) { const k = this.marcas.findIndex(q => q.id === m.id); if (k >= 0) this.marcas[k] = limparMarcas([m])[0]; }
    else { if (this.marcas.length >= MAX_MARCAS) { this.fecharEditor(); return null; } m.id = 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); this.marcas.push(limparMarcas([m])[0]); }
    this._salvarMarcas(); const id = m.id; this.fecharEditor(); return id;
  }
  apagarMarca(id) { const n = this.marcas.length; this.marcas = this.marcas.filter(q => q.id !== id); if (this.marcas.length !== n) this._salvarMarcas(); this.fecharEditor(); }
  // teclado virtual: no Android/iOS a área visível (visualViewport) encolhe sem mudar a página; o editor fica dentro dela
  // (topo acompanha, altura máxima = área visível; o resto rola dentro do editor)
  _edCaber() {
    const E = this._E; if (!E || E.box.hidden) return;
    const vv = window.visualViewport, h = vv ? vv.height : innerHeight, t = vv ? vv.offsetTop : 0;
    E.box.style.maxHeight = Math.max(80, h - 12) + 'px'; E.box.style.top = (t > 0 ? t + 6 + 'px' : '');
  }
  _editor() {
    if (this._E) return this._E;
    const box = this.editor = el('div', '', $('hud')); box.id = 'celEd'; box.hidden = true; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Marcação no mapa');
    for (const ev of ['touchstart', 'touchmove', 'touchend', 'mousedown', 'keydown', 'keyup', 'wheel']) box.addEventListener(ev, (e) => { if (ev === 'keydown' && e.code === 'Escape') return; e.stopPropagation(); }, { passive: ev.startsWith('touch') || ev === 'wheel' ? true : undefined });
    const tit = el('div', 'ed-tit', box);
    const l1 = el('div', 'ed-l1', box), inp = el('input', '', l1); inp.type = 'text'; inp.maxLength = MAX_NOME; inp.placeholder = 'ex.: base, comida aqui'; inp.setAttribute('aria-label', 'Nome da marcação'); inp.enterKeyHint = 'done'; inp.autocomplete = 'off';
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); this.salvarEditor(); } });
    const ok = el('button', 'pri', l1); ok.type = 'button'; ok.textContent = 'Salvar'; ok.addEventListener('click', () => { if (this._edArm) this.salvarEditor(); });
    const l2 = el('div', 'ed-l2', box), ics = [], cors = [];
    for (const ic of ICONES_MARCA) { const b = el('button', '', l2); b.type = 'button'; b.setAttribute('aria-label', 'Ícone ' + ic); const cv = el('canvas', '', b); cv.width = cv.height = 44; b.addEventListener('click', () => { if (this.ed) { this.ed.ic = ic; this._edSel(); } }); ics.push([ic, b, cv]); }
    for (const c of CORES_MARCA) { const b = el('button', 'ed-cor', l2); b.type = 'button'; b.setAttribute('aria-label', 'Cor ' + c); el('i', '', b).style.background = c; b.addEventListener('click', () => { if (this.ed) { this.ed.cor = c; this._edSel(); } }); cors.push([c, b]); }
    const l3 = el('div', 'ed-l3', box), apagar = el('button', 'perigo', l3); apagar.type = 'button'; apagar.textContent = 'Apagar';
    apagar.addEventListener('click', () => { if (this._edArm && this.ed?.id) this.apagarMarca(this.ed.id); });
    const canc = el('button', '', l3); canc.type = 'button'; canc.textContent = 'Cancelar'; canc.addEventListener('click', () => { if (this._edArm) this.fecharEditor(); });
    // o dedo que segurou no mapa ainda está na tela quando o editor aparece: soltar não pode "clicar" Salvar/Apagar/Cancelar.
    // Os 3 botões só valem depois de um toque que COMEÇOU dentro do editor.
    box.addEventListener('pointerdown', () => { this._edArm = true; }, true);
    const caber = () => this._edCaber();
    try { window.visualViewport?.addEventListener('resize', caber); window.visualViewport?.addEventListener('scroll', caber); } catch (e) {}
    window.addEventListener('resize', caber);
    this._E = { box, tit, inp, ics, cors, apagar }; return this._E;
  }
  _edSel() {
    const E = this._E, m = this.ed; if (!E || !m) return;
    for (const [ic, b, cv] of E.ics) { b.classList.toggle('sel', ic === m.ic); const g = cv.getContext('2d'); g.clearRect(0, 0, 44, 44); g.save(); g.translate(22, 22); g.fillStyle = m.cor; g.beginPath(); g.arc(0, 0, 19, 0, 6.283); g.fill(); g.fillStyle = '#1a1712'; desenharGlifo(g, ic, 10); g.restore(); }
    for (const [c, b] of E.cors) b.classList.toggle('sel', c === m.cor);
  }
  _bussola(H, p) {
    if (!this.marcas.length) return;
    const g = H.cmp, W = 460, ppd = 2.5, hd = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
    for (const m of this.marcas) {
      const dx = m.x - p.pos.x, dz = m.z - p.pos.z; if (dx * dx + dz * dz < 4) continue;
      const az = (Math.atan2(dx, -dz) * 180 / Math.PI + 360) % 360; let d = az - hd; d = ((d + 540) % 360) - 180;
      if (Math.abs(d) > 90) continue;
      const x = W / 2 + d * ppd; g.globalAlpha = 1 - Math.abs(d) / 110; g.fillStyle = m.cor; g.strokeStyle = '#14120e'; g.lineWidth = 1.2;
      g.beginPath(); g.moveTo(x, 24); g.lineTo(x + 5, 30); g.lineTo(x, 36); g.lineTo(x - 5, 30); g.closePath(); g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  _minimapa(H, p) {
    if (!this.marcas.length || !H.mm) return; // maos-v28: sem minimapa na tela
    const g = H.mm, S = g.canvas.width, R = S / 2, range = 90, sc = R / range;
    g.save(); g.translate(R, R); g.rotate(H.northUp ? 0 : p.yaw);
    for (const m of this.marcas) { const dx = m.x - p.pos.x, dz = m.z - p.pos.z; if (dx * dx + dz * dz > range * range) continue;
      g.fillStyle = m.cor; g.strokeStyle = '#14120e'; g.lineWidth = 1.5; g.beginPath(); g.arc(dx * sc, dz * sc, 5, 0, 6.283); g.fill(); g.stroke(); }
    g.restore();
  }
}

// ---------------------------------------------------------------- app Mapa (retrato, desenhado no canvas da tela do aparelho)
const BT_R = 26, BT_TOQUE = 36; // raio desenhado e raio de toque dos botões do mapa (px lógicos; de perto ≈ 33 e 46 px CSS no Redmi, 28 e 40 no iPhone — medido no teste)
class AppMapa {
  constructor(cel) {
    this.cel = cel; this.G = cel.G; this.escuro = false;
    this.s = 1.7; this.seguir = true; this.cx = 0; this.cz = 0; this.t = 0; this._sujo = true;
    this.wc = TELA.W; this.hc = TELA.H; this.dpr = TELA.K; this.dicaAte = 0; this.infoTxt = '';
    if (cel.revisao) { this.vNum = this.vZon = true; }
    this._pt = { ini: null, moveu: false, pinca: 0, ult: new Map() };
  }
  // botões (em px lógicos da tela): voltar, aproximar/afastar/centralizar; na revisão: # e Z
  botoes() {
    const W = this.wc, H = this.hc, x = W - 30, b = [
      { id: 'voltar', x: 30, y: 54 }, { id: 'mais', x, y: H - 178 }, { id: 'menos', x, y: H - 120 }, { id: 'centro', x, y: H - 62 }];
    if (this.cel.revisao) b.push({ id: 'num', x: 30, y: H - 120 }, { id: 'zon', x: 30, y: H - 62 });
    for (const o of b) { o.r = BT_R; o.rt = BT_TOQUE; }
    return b;
  }
  dados() {
    if (this.D) return this.D;
    const G = this.G, pz = window.__pz || {};
    this.D = prepararDesenho(G.world.map, G.world.nat?.chao || null, pz.natureza, pz.praca);
    if (this.cel.revisao) this._revisao();
    return this.D;
  }
  // modo de revisão: calcula números e zonas aqui (só com ?revisao=1; nada disso existe no jogo normal)
  async _revisao() {
    this.infoTxt = 'Revisão: calculando números e zonas…'; this.sujo();
    try {
      const M = await import('./mapa_dados.js'); const G = this.G, pz = window.__pz || {}, chao = G.world.nat?.chao;
      const t0 = performance.now();
      this.num = M.numerarPredios(G.world.map);
      this.zonas = chao ? M.detectarZonas(G.world.map, chao, { rios: pz.natureza?.rios, arvores: pz.natureza?.arvores, praca: pz.praca }) : null;
      this.msRevisao = performance.now() - t0;
      this.infoTxt = `Revisão: ${G.world.map.buildings.length} prédios · ${this.zonas ? this.zonas.zonas.length + ' zonas' : 'sem zonas (grade do chão indisponível)'} · toque num prédio ou zona`;
    } catch (e) { console.warn('revisão', e); this.infoTxt = 'Revisão indisponível.'; }
    this.sujo();
  }
  sujo() { this._sujo = true; this.cel._telaSuja = true; }
  mostrar() { this.dados(); this.dicaAte = performance.now() + 3500; this.sujo(); }
  esconder() { clearTimeout(this._lp); this._pt.ult.clear(); this._pt.ini = null; }
  zoom(f, px, py) {
    const s0 = this.s, s1 = Math.max(0.22, Math.min(7, s0 * f)); if (s1 === s0) return;
    if (px !== undefined && !this.seguir) { const [wx, wz] = this.mundo(px, py); this.cx = wx - (px - this.wc / 2) / s1; this.cz = wz - (py - this.hc / 2) / s1; }
    this.s = s1; this.sujo();
  }
  mundo(px, py) { return [this.cx + (px - this.wc / 2) / this.s, this.cz + (py - this.hc / 2) / this.s]; }
  tela(x, z) { return [(x - this.cx) * this.s + this.wc / 2, (z - this.cz) * this.s + this.hc / 2]; }
  // por quadro: devolve true se a tela precisa ser redesenhada (seguir o jogador, girar a seta, a cada 0,25 s pelos zumbis)
  quadro(real) {
    const P = this.G.player; if (!P) return false;
    if (this.seguir && (Math.abs(this.cx - P.pos.x) > 0.05 || Math.abs(this.cz - P.pos.z) > 0.05)) { this.cx = P.pos.x; this.cz = P.pos.z; this._sujo = true; }
    if (P.yaw !== this._yaw) { this._yaw = P.yaw; this._sujo = true; }
    if (this.dicaAte && performance.now() > this.dicaAte) { this.dicaAte = 0; this._sujo = true; }
    this.t -= real; if (this.t <= 0) { this.t = 0.25; this._sujo = true; }
    const s = this._sujo; this._sujo = false; return s;
  }
  // desenha o mapa e os botões na tela do aparelho (g já em px lógicos; o mapa é desenhado em px do canvas)
  compor(g, W, H) {
    const t0 = performance.now(), D = this.dados(), P = this.G.player, K = this.dpr;
    const zumbis = []; for (const z of this.G.zombies?.list || []) { if (z.dead) continue; const dx = z.x - P.pos.x, dz = z.z - P.pos.z; if (dx * dx + dz * dz < 90 * 90) zumbis.push(z); }
    g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
    desenharMapa(g, { cx: this.cx, cz: this.cz, s: this.s * K, w: W * K, h: H * K, dpr: K }, D, {
      revisao: this.cel.revisao, numeros: this.vNum, zonas: this.vZon ? this.zonas : null, num: this.num,
      jogador: { x: P.pos.x, z: P.pos.z, yaw: P.yaw }, zumbis, marcadores: this.cel.marcas.concat(this.cel.ed && !this.cel.ed.id ? [this.cel.ed] : []), marcaSel: this.cel.ed?.id });
    g.restore();
    // botões redondos escuros (por cima do mapa claro)
    for (const b of this.botoes()) {
      const on = (b.id === 'centro' && this.seguir) || (b.id === 'num' && this.vNum) || (b.id === 'zon' && this.vZon);
      g.fillStyle = 'rgba(16,19,22,.86)'; g.beginPath(); g.arc(b.x, b.y, BT_R, 0, 6.283); g.fill();
      g.strokeStyle = on ? '#e8b923' : 'rgba(255,255,255,.22)'; g.lineWidth = on ? 1.8 : 1; g.stroke();
      g.save(); g.translate(b.x, b.y); g.scale(1.45, 1.45); g.translate(-b.x, -b.y); // desenhos feitos para r 17, ampliados
      g.strokeStyle = g.fillStyle = '#f2f2f0'; g.lineWidth = 2.2; g.lineCap = 'round';
      if (b.id === 'voltar') { g.beginPath(); g.moveTo(b.x + 3, b.y - 6.5); g.lineTo(b.x - 3.5, b.y); g.lineTo(b.x + 3, b.y + 6.5); g.stroke(); }
      else if (b.id === 'mais' || b.id === 'menos') { g.beginPath(); g.moveTo(b.x - 6.5, b.y); g.lineTo(b.x + 6.5, b.y); if (b.id === 'mais') { g.moveTo(b.x, b.y - 6.5); g.lineTo(b.x, b.y + 6.5); } g.stroke(); }
      else if (b.id === 'centro') { g.lineWidth = 1.8; g.beginPath(); g.arc(b.x, b.y, 5.5, 0, 6.283); g.moveTo(b.x, b.y - 10); g.lineTo(b.x, b.y - 7); g.moveTo(b.x, b.y + 7); g.lineTo(b.x, b.y + 10); g.moveTo(b.x - 10, b.y); g.lineTo(b.x - 7, b.y); g.moveTo(b.x + 7, b.y); g.lineTo(b.x + 10, b.y); g.stroke(); g.beginPath(); g.arc(b.x, b.y, 1.8, 0, 6.283); g.fill(); }
      else { g.font = fonte(700, 14); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(b.id === 'num' ? '#' : 'Z', b.x, b.y + 0.5); }
      g.restore();
    }
    // norte (o mapa é sempre com o norte para cima)
    g.fillStyle = 'rgba(16,19,22,.86)'; g.beginPath(); g.arc(W - 30, 54, 17, 0, 6.283); g.fill();
    g.fillStyle = '#d4483b'; g.beginPath(); g.moveTo(W - 30, 40); g.lineTo(W - 35, 48); g.lineTo(W - 25, 48); g.closePath(); g.fill();
    g.fillStyle = '#f2f2f0'; g.font = fonte(700, 13); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', W - 30, 58);
    // escala (10…1000 m)
    const alvo = 56 / this.s, m = [10, 20, 50, 100, 200, 500, 1000].find(v => v >= alvo * 0.6) || 1000, wl = m * this.s;
    this.escala = { m, px: wl };
    g.fillStyle = 'rgba(16,19,22,.78)'; rr(g, 8, H - 38, Math.max(46, wl + 14), 22, 6); g.fill();
    g.fillStyle = '#f2f2f0'; g.fillRect(15, H - 22, wl, 2.2); g.fillRect(15, H - 26, 1.6, 6); g.fillRect(15 + wl - 1.6, H - 26, 1.6, 6);
    g.font = fonte(600, 11); g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(m + ' m', 19, H - 26);
    // legenda das zonas (revisão)
    if (this.cel.revisao && this.vZon) {
      let y = H - 252; g.font = fonte(600, 10); g.textBaseline = 'middle';
      g.fillStyle = 'rgba(16,19,22,.8)'; rr(g, 6, y - 8, 104, Object.keys(NOME_TIPO).length * 14 + 4, 6); g.fill();
      for (const [k, n] of Object.entries(NOME_TIPO)) { const c = COR_ZONA[k]; g.fillStyle = `rgb(${c[0]},${c[1]},${c[2]})`; g.fillRect(11, y - 4, 9, 9); g.fillStyle = '#f2f2f0'; g.fillText(n, 24, y + 0.5); y += 14; }
    }
    // dica e informação (texto em caixa escura no topo / embaixo)
    const caixaTxt = (txt, y, emBaixo) => {
      g.font = fonte(600, 12); const linhas = quebrar(g, txt, W - 34).slice(0, 5), h = linhas.length * 15 + 9;
      const yy = emBaixo ? y - h : y; g.fillStyle = 'rgba(16,19,22,.88)'; rr(g, 9, yy, W - 18, h, 8); g.fill();
      g.fillStyle = '#f2f2f0'; g.textAlign = 'left'; g.textBaseline = 'middle'; linhas.forEach((l, i) => g.fillText(l, 17, yy + 12 + i * 15));
    };
    if (this.dicaAte) caixaTxt(this.cel.mobile ? 'Arraste para mover · pinça = zoom · segure o dedo para marcar um lugar' : 'Arraste para mover · roda = zoom · segure o clique para marcar', 86, false);
    if (this.cel.revisao && this.infoTxt) caixaTxt(this.infoTxt, this.dicaAte ? 160 : 86, false);
    this.msDesenho = performance.now() - t0; this.desenhos = (this.desenhos || 0) + 1;
  }
  botaoEm(x, y) { let best = BT_TOQUE ** 2, b0 = null; for (const b of this.botoes()) { const d = (b.x - x) ** 2 + (b.y - y) ** 2; if (d < best) { best = d; b0 = b; } } return b0; }
  apertar(id) {
    if (id === 'voltar') { this.cel.irHome(); return; }
    if (id === 'mais') this.zoom(1.5); else if (id === 'menos') this.zoom(1 / 1.5);
    else if (id === 'centro') { this.seguir = true; this.sujo(); }
    else if (id === 'num') { this.vNum = !this.vNum; this.sujo(); }
    else if (id === 'zon') { this.vZon = !this.vZon; this.sujo(); }
  }
  // toque/mouse (px lógicos): arrastar = mover; pinça/roda = zoom; segurar parado ~0,55 s = nova marcação; tocar numa marcação = editar
  baixo(id, x, y, todos) {
    const S = this._pt; S.ult.set(id, [x, y]); clearTimeout(this._lp); this._lpTok = null;
    if (todos.size === 1) {
      const b = this.botaoEm(x, y); S.bt = b ? { id: b.id, ptr: id } : null; S.moveu = false; S.ini = [x, y]; S.pinca = 0;
      if (b) return;
      S.t0 = performance.now(); S.tMov = S.t0;
      // segurar = 0,55 s parado. Em 2 etapas: o cronômetro só marca; a confirmação roda QUATRO quadros depois (requestAnimationFrame;
      // ~130 ms a 30 q/s): o navegador entrega os movimentos do dedo alinhados ao quadro — num aparelho travado (quadros de 1 s ou mais)
      // eles chegam segundos atrasados, e antes isso virava "segurar" à toa. Só abre se nenhum movimento chegou até lá (nem nos últimos
      // 110 ms). Medido no SwiftShader (test/mapa/arrasto.js): com 2 quadros, 1 de 8 arrastos virou segurar (1º movimento 3,5 s depois).
      const tok = this._lpTok = {};
      this._lp = setTimeout(() => { if (todos.size !== 1 || S.moveu) return; let n = 4;
        const q = () => { if (this._lpTok !== tok || todos.size !== 1 || S.moveu) return; if (--n > 0) { requestAnimationFrame(q); return; }
          if (performance.now() - S.tMov >= 110) this._segurou(); };
        requestAnimationFrame(q); }, 550);
    } else if (todos.size === 2) { const [a, b] = [...S.ult.values()]; S.pinca = Math.hypot(a[0] - b[0], a[1] - b[1]); S.moveu = true; S.bt = null; }
  }
  move(id, x, y, todos) {
    const S = this._pt, o = S.ult.get(id); if (!o) return;
    if (Math.hypot(x - o[0], y - o[1]) > 1.5) S.tMov = performance.now();
    if (todos.size === 1) {
      if (S.bt) { S.ult.set(id, [x, y]); return; }
      if (!S.moveu && S.ini && Math.hypot(x - S.ini[0], y - S.ini[1]) > 6) { S.moveu = true; clearTimeout(this._lp); this._lpTok = null; }
      if (S.moveu) { this.cx -= (x - o[0]) / this.s; this.cz -= (y - o[1]) / this.s; this.seguir = false; this.sujo(); }
    } else if (todos.size === 2) {
      S.ult.set(id, [x, y]); const [a, b] = [...S.ult.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (S.pinca > 0 && d > 0) this.zoom(d / S.pinca, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); S.pinca = d; return;
    }
    S.ult.set(id, [x, y]);
  }
  cima(id, x, y, ok, todos) {
    const S = this._pt; S.ult.delete(id); clearTimeout(this._lp); this._lpTok = null;
    if (S.bt && S.bt.ptr === id) { const b = this.botaoEm(x, y); if (ok && b && b.id === S.bt.id) this.apertar(b.id); S.bt = null; S.ini = null; return; }
    // quadro lento (o cronômetro não rodou a tempo): soltar depois de 0,55 s parado também conta como segurar
    if (ok && !S.moveu && todos.size === 0 && S.ini) { if (performance.now() - S.t0 >= 550 && Math.hypot(x - S.ini[0], y - S.ini[1]) < 6) this._segurou(); else this.toque(S.ini[0], S.ini[1]); }
    if (todos.size < 2) S.pinca = 0; if (todos.size === 0) S.ini = null;
  }
  _segurou() {
    const S = this._pt;
    if (S.moveu || !S.ini || !this.cel.aberto || (this.cel.editor && !this.cel.editor.hidden)) return;
    S.moveu = true; const [px, py] = S.ini, m = this.marcaEm(px, py);
    if (m) this.cel.abrirEditor(m); else { const [wx, wz] = this.mundo(px, py); this.cel.novaMarca(wx, wz); }
    try { navigator.vibrate?.(25); } catch (er) {}
  }
  roda(x, y, dy) { this.zoom(dy < 0 ? 1.25 : 0.8, x, y); }
  // toque curto: marcação perto (cabeça do alfinete fica ~15 px acima do ponto) → editar; na revisão, mostra prédio/zona
  toque(px, py) {
    if (this.cel.editor && !this.cel.editor.hidden) { this.cel.fecharEditor(); return; }
    const alvo = this.marcaEm(px, py);
    if (alvo) { this.cel.abrirEditor(alvo); return; }
    if (this.cel.revisao) this._infoRevisao(...this.mundo(px, py));
  }
  // marcação sob o dedo (segurar em cima de uma marcação também edita, não cria outra)
  marcaEm(px, py) {
    let best = 20 * 20, alvo = null;
    for (const m of this.cel.marcas) { const [x, y] = this.tela(m.x, m.z), d = (x - px) ** 2 + (y - 15 - py) ** 2; if (d < best) { best = d; alvo = m; } }
    return alvo;
  }
  _infoRevisao(x, z) {
    const D = this.dados(), B = D.map.buildings, cx = D.caixas;
    let txt = '';
    if (this.num) for (let i = 0; i < B.length; i++) { if (x < cx[i * 4] || x > cx[i * 4 + 2] || z < cx[i * 4 + 1] || z > cx[i * 4 + 3]) continue;
      if (dentro(x, z, B[i].p)) { txt = `Prédio ${this.num.num[i]} · ${B[i].k} · ${B[i].f} andar(es) · índice ${i}`; break; } }
    if (!txt && this.zonas) { const Zr = this.zonas, ii = Math.floor((x - Zr.ox) / Zr.passo), jj = Math.floor((z - Zr.oz) / Zr.passo);
      const n = ii >= 0 && jj >= 0 && ii < Zr.nx && jj < Zr.nz ? Zr.rotulo[jj * Zr.nx + ii] : 0;
      if (n) { const zz = Zr.zonas[n - 1]; txt = `${zz.id} · ${zz.tipo} · ${zz.area.toLocaleString('pt-BR')} m² · ${zz.sugestao}`; } }
    this.infoTxt = txt || `x ${x.toFixed(0)}, z ${z.toFixed(0)}`; this.sujo();
  }
}
function dentro(x, z, p) { let d = false; for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const [xi, zi] = p[i], [xj, zj] = p[j]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } return d; }
function quebrar(g, txt, max) { const out = []; let l = ''; for (const p of String(txt).split(' ')) { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > max && l) { out.push(l); l = p; } else l = t; } if (l) out.push(l); return out; }
// ícone do app Mapa (desenhado, sem imagem): círculo claro com rua, quadra e alfinete
function iconeMapa(g, cx, cy, r) {
  g.save(); g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.clip();
  g.fillStyle = '#efe9dc'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r);
  g.fillStyle = '#b9d4a0'; g.fillRect(cx + r * 0.15, cy - r, r, r * 0.7);
  g.fillStyle = '#cdbfaa'; g.fillRect(cx - r * 0.8, cy - r * 0.75, r * 0.5, r * 0.45);
  g.strokeStyle = '#f2cf7a'; g.lineWidth = r * 0.32; g.beginPath(); g.moveTo(cx - r, cy + r * 0.45); g.lineTo(cx + r, cy - r * 0.1); g.stroke();
  g.strokeStyle = '#fff'; g.lineWidth = r * 0.2; g.beginPath(); g.moveTo(cx - r * 0.2, cy - r); g.lineTo(cx - r * 0.2, cy + r); g.stroke();
  g.fillStyle = '#d4483b'; g.beginPath(); g.arc(cx + r * 0.32, cy + r * 0.12, r * 0.3, Math.PI * 0.85, Math.PI * 0.15); g.lineTo(cx + r * 0.32, cy + r * 0.62); g.closePath(); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + r * 0.32, cy + r * 0.1, r * 0.1, 0, 6.283); g.fill();
  g.restore();
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.stroke();
}

registrarApp({ id: 'mapa', nome: 'Mapa', icone: iconeMapa,
  sub: (cel) => { const n = cel.marcas.length; return n ? `Palhoça · ${n} ${n > 1 ? 'marcações' : 'marcação'}` : 'Palhoça · onde você está'; },
  criar: (cel) => new AppMapa(cel) });
if (typeof window !== 'undefined') window.__celularApps = APPS;
void ITEMS;
