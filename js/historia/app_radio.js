// historia-v1 — app "Rádio" no celular (lista de missões: quem chamou, texto curto, situação, passos) + marcas no app Mapa
// (área da missão, base) + modo "Escolher base" no Mapa (tocar num prédio → "Marcar como base"). Não muda o mapa_celular.js:
// registra o app pelo registrarApp e embrulha a instância do Mapa quando ela é criada.
import { registrarApp, APPS } from '../mapa_celular.js';
import { MISSOES, ORDEM } from './missoes_dados.js';
import { CHEFES } from './chefes_dados.js';
import { nomePredio } from './historia.js'; // (import circular: só usado na hora do desenho)

const FONTE = 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const f = (peso, px) => `${peso} ${px}px ${FONTE}`;
const rr = (g, x, y, w, h, r) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath(); };
const corta = (g, t, max) => { if (g.measureText(t).width <= max) return t; while (t.length > 1 && g.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; };
function quebrar(g, txt, max) { const out = []; let l = ''; for (const p of String(txt).split(' ')) { const t = l ? l + ' ' + p : p; if (g.measureText(t).width > max && l) { out.push(l); l = p; } else l = t; } if (l) out.push(l); return out; }
const H_ = (cel) => cel.G.historia;

class AppRadio {
  constructor(cel) { this.cel = cel; this.G = cel.G; this.escuro = true; this.bts = []; this._t = 0; }
  mostrar() { this.cel._telaSuja = true; }
  esconder() {}
  quadro(real) { this._t -= real; if (this._t <= 0) { this._t = 0.5; return true; } return false; }
  compor(g, W, Hh) {
    const H = H_(this.cel); this.bts = [];
    const gr = g.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#1b1f17'); gr.addColorStop(1, '#0c0e0a'); g.fillStyle = gr; g.fillRect(0, 0, W, Hh);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';
    g.fillStyle = '#e8b923'; g.font = f(700, 15); g.fillText('Rádio · Missões', 12, 44);
    if (!H || !H.ligada) { g.fillStyle = '#9aa39a'; g.font = f(500, 11.5); quebrar(g, 'Rádio sem sinal.', W - 24).forEach((l, i) => g.fillText(l, 12, 70 + i * 15)); return; }
    const vistas = ORDEM.filter(id => H.s.chamadas[id]);
    if (!vistas.length) { g.fillStyle = '#9aa39a'; g.font = f(500, 11.5); quebrar(g, 'Nenhuma chamada ainda. Mantenha o rádio ligado.', W - 24).forEach((l, i) => g.fillText(l, 12, 72 + i * 15)); }
    const id = H.missaoAtiva() || vistas[vistas.length - 1];
    if (id) {
      const M = MISSOES[id], m = H.estado(id), done = m.concluida;
      g.fillStyle = '#20261c'; rr(g, 7, 52, W - 14, 186, 10); g.fill(); g.strokeStyle = 'rgba(233,228,212,.08)'; g.lineWidth = 1; g.stroke();
      const chip = m.grupo === 'perdido' ? 'Perdida' : done ? 'Concluída' : 'Ativa'; g.font = f(700, 9); const cw = g.measureText(chip).width + 10;
      g.fillStyle = '#f2ede0'; g.font = f(700, 13); g.fillText(corta(g, M.titulo, W - 36 - cw), 15, 71); g.font = f(700, 9);
      g.fillStyle = done ? '#2f6a3a' : '#7a2a22'; rr(g, W - 13 - cw, 60, cw, 15, 7); g.fill(); g.fillStyle = '#f2ede0'; g.fillText(chip, W - 8 - cw, 71);
      g.fillStyle = '#c9b98a'; g.font = f(600, 10.5); g.fillText('Chamada de: ' + M.quem, 15, 86);
      g.fillStyle = '#b9c0b5'; g.font = f(500, 10.5); quebrar(g, M.resumo, W - 30).slice(0, 3).forEach((l, i) => g.fillText(l, 15, 100 + i * 12.5));
      let y = 148;
      for (const p of H.passos(id)) {
        g.strokeStyle = p.feito ? '#7fc28a' : '#8a8f86'; g.lineWidth = 1.3; rr(g, 15, y - 9, 10, 10, 2); g.stroke();
        if (p.feito) { g.strokeStyle = '#7fc28a'; g.lineWidth = 1.8; g.beginPath(); g.moveTo(17, y - 4); g.lineTo(19.5, y - 1.5); g.lineTo(24, y - 7.5); g.stroke(); }
        g.fillStyle = p.feito ? '#8f968b' : '#e6e1d4'; g.font = f(p.feito ? 500 : 600, 10); g.fillText(corta(g, p.txt, W - 46), 30, y); y += 17;
      }
      if (vistas.length > 1) { g.fillStyle = '#7f877c'; g.font = f(500, 9.5); g.fillText(`${vistas.filter(k => H.estado(k).concluida).length} de ${vistas.length} concluídas`, 15, 234); }
    }
    g.fillStyle = '#c9d2c4'; g.font = f(600, 10.5); g.fillText('Base: ' + (H.s.base ? H.nomeBase() : 'nenhuma'), 12, 254);
    const bt = (idb, txt, y, on) => { g.fillStyle = on ? '#e8b923' : '#2a3125'; rr(g, 10, y, W - 20, 28, 8); g.fill(); g.fillStyle = on ? '#14120e' : '#efe9dc'; g.font = f(700, 12); g.textAlign = 'center'; g.fillText(txt, W / 2, y + 18.5); g.textAlign = 'left'; this.bts.push({ id: idb, x: 10, y, w: W - 20, h: 28 }); };
    if (id) bt('mapa', 'Ver no mapa', 262, false);
    bt('base', H.s.base ? 'Trocar a base' : 'Escolher base', 296, !H.s.base);
  }
  _bt(x, y) { return this.bts.find(b => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h); }
  baixo(id, x, y) { this._ini = { id, b: this._bt(x, y) }; }
  move() {}
  cima(id, x, y, ok) {
    const I = this._ini; this._ini = null; if (!ok || !I || I.id !== id || !I.b) return; const b = this._bt(x, y); if (!b || b.id !== I.b.id) return;
    const H = H_(this.cel); if (!H) return; const cel = this.cel;
    if (b.id === 'mapa') { const idm = H.missaoAtiva() || ORDEM.filter(k => H.s.chamadas[k]).pop(); const M = MISSOES[idm]; cel.abrirApp('mapa'); const A = cel.inst.mapa; if (A && M) { A.seguir = false; A.cx = M.centro[0]; A.cz = M.centro[1]; A.s = 1.1; A.sujo(); } }
    if (b.id === 'base') { cel.abrirApp('mapa'); const A = cel.inst.mapa; if (A) { A.modoBase = true; A.baseSel = -1; A.dicaAte = 0; const c = H.centroBase(); const P = this.G.player; A.seguir = false; A.cx = c ? c.x : P.pos.x; A.cz = c ? c.z : P.pos.z; A.s = Math.max(A.s, 2.4); A.sujo(); } }
  }
}
// ícone: rádio amarelo
function iconeRadio(g, cx, cy, r) {
  g.save(); g.fillStyle = '#e8b923'; g.beginPath(); g.arc(cx, cy, r, 0, 6.283); g.fill();
  g.fillStyle = '#1b1f17'; rr(g, cx - r * 0.62, cy - r * 0.22, r * 1.24, r * 0.78, r * 0.12); g.fill();
  g.strokeStyle = '#1b1f17'; g.lineWidth = r * 0.12; g.beginPath(); g.moveTo(cx - r * 0.4, cy - r * 0.26); g.lineTo(cx + r * 0.42, cy - r * 0.68); g.stroke();
  g.fillStyle = '#e8b923'; g.beginPath(); g.arc(cx - r * 0.25, cy + r * 0.17, r * 0.2, 0, 6.283); g.fill();
  g.fillRect(cx + r * 0.08, cy - r * 0.06, r * 0.38, r * 0.09); g.fillRect(cx + r * 0.08, cy + r * 0.12, r * 0.38, r * 0.09); g.fillRect(cx + r * 0.08, cy + r * 0.3, r * 0.38, r * 0.09);
  g.restore();
}
// só com a história ligada (testes antigos sem #historia: o celular continua só com o Mapa)
export function instalarRadio() {
registrarApp({ id: 'radio', nome: 'Rádio', icone: iconeRadio,
  sub: (cel) => { const H = H_(cel); if (!H || !H.ligada) return 'Sem sinal'; const id = H.missaoAtiva(); if (!id) return Object.keys(H.s.chamadas).length ? 'Nenhuma missão aberta' : 'Nenhuma chamada';
    return `${MISSOES[id].titulo} · ${MISSOES[id].quem}`; },
  criar: (cel) => new AppRadio(cel) });

const mapa = APPS.find(a => a.id === 'mapa');
if (mapa && !mapa._historia) {
  mapa._historia = true; const criar0 = mapa.criar;
  mapa.criar = (cel) => { const A = criar0(cel); try { embrulhaMapa(A, cel); } catch (e) { console.error('historia mapa', e); } return A; };
}
}
function embrulhaMapa(A, cel) {
  const compor0 = A.compor.bind(A), toque0 = A.toque.bind(A), esconder0 = A.esconder.bind(A), segurou0 = A._segurou.bind(A);
  A.esconder = () => { A.modoBase = false; esconder0(); };
  A.compor = (g, W, H) => { compor0(g, W, H); try { desenhaExtras(A, cel, g, W, H); } catch (e) { console.error(e); } };
  A._segurou = () => { if (A.modoBase) { const S = A._pt; if (S.ini) A.toque(S.ini[0], S.ini[1]); S.moveu = true; return; } segurou0(); };
  A.toque = (px, py) => {
    const Hs = H_(cel);
    if (A.modoBase && Hs) {
      const b = A.btBase; if (b && px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h) { if (A.baseSel >= 0) { Hs.definirBase(A.baseSel); A.modoBase = false; A.baseSel = -1; A.sujo(); } return; }
      const c = A.btCancela; if (c && px >= c.x && px <= c.x + c.w && py >= c.y && py <= c.y + c.h) { A.modoBase = false; A.baseSel = -1; A.sujo(); return; }
      const [wx, wz] = A.mundo(px, py); A.baseSel = predioEm(cel.G.world.map.buildings, wx, wz); A.sujo(); return;
    }
    toque0(px, py);
  };
}
export function predioEm(B, x, z) {
  for (let i = 0; i < B.length; i++) { const p = B[i].p; let mx = 1e9, Mx = -1e9, mz = 1e9, Mz = -1e9; for (const q of p) { if (q[0] < mx) mx = q[0]; if (q[0] > Mx) Mx = q[0]; if (q[1] < mz) mz = q[1]; if (q[1] > Mz) Mz = q[1]; }
    if (x < mx || x > Mx || z < mz || z > Mz) continue; let d = false; for (let a = 0, b = p.length - 1; a < p.length; b = a++) { const [xi, zi] = p[a], [xj, zj] = p[b]; if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d; } if (d) return i; }
  return -1;
}
function poligono(A, g, p) { g.beginPath(); p.forEach((q, k) => { const [x, y] = A.tela(q[0], q[1]); if (k) g.lineTo(x, y); else g.moveTo(x, y); }); g.closePath(); }
function casinha(g, x, y, r, cor) { g.fillStyle = cor; g.strokeStyle = '#14120e'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r, y - r * 0.1); g.lineTo(x + r * 0.7, y - r * 0.1); g.lineTo(x + r * 0.7, y + r * 0.8); g.lineTo(x - r * 0.7, y + r * 0.8); g.lineTo(x - r * 0.7, y - r * 0.1); g.lineTo(x - r, y - r * 0.1); g.closePath(); g.fill(); g.stroke(); }
function desenhaExtras(A, cel, g, W, H) {
  const Hs = H_(cel); if (!Hs || !Hs.ligada) return; const B = cel.G.world.map.buildings;
  // missões abertas: área (círculo) + alfinete vermelho com "!"
  for (const id of ORDEM) { if (!Hs.s.chamadas[id]) continue; const M = MISSOES[id], m = Hs.estado(id); if (m.concluida) continue;
    const [x, y] = A.tela(M.centro[0], M.centro[1]), r = M.raio * A.s;
    g.fillStyle = 'rgba(214,64,50,.16)'; g.strokeStyle = 'rgba(214,64,50,.85)'; g.lineWidth = 1.5; g.setLineDash([4, 3]); g.beginPath(); g.arc(x, y, Math.max(8, r), 0, 6.283); g.fill(); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#d6402f'; g.strokeStyle = '#14120e'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y - 16, 9, Math.PI * 0.82, Math.PI * 0.18); g.lineTo(x, y - 2); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.font = f(800, 11); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', x, y - 16.5);
    g.font = f(700, 10.5); const tw = g.measureText(M.titulo).width + 10; g.fillStyle = 'rgba(16,19,22,.86)'; rr(g, x - tw / 2, y + 3, tw, 15, 5); g.fill(); g.fillStyle = '#f2f2f0'; g.fillText(M.titulo, x, y + 11);
    A.ultMissaoTela = [x, y]; }
  // intro-v1: alvo do tutorial (Osni / zumbi do agachar): alfinete amarelo
  { const tu = Hs.pref?.alvoMapa?.(); if (tu) { const [x, y] = A.tela(tu.x, tu.z); g.fillStyle = '#e8b923'; g.strokeStyle = '#14120e'; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y - 16, 9, Math.PI * 0.82, Math.PI * 0.18); g.lineTo(x, y - 2); g.closePath(); g.fill(); g.stroke();
    g.font = f(700, 10.5); g.textAlign = 'center'; g.textBaseline = 'middle'; const tw = g.measureText(tu.nome).width + 10; g.fillStyle = 'rgba(16,19,22,.86)'; rr(g, x - tw / 2, y + 3, tw, 15, 5); g.fill(); g.fillStyle = '#ffe08a'; g.fillText(tu.nome, x, y + 11); A.ultTutTela = [x, y]; } }
  // base
  if (Hs.s.base && B[Hs.s.base.i]) { const p = B[Hs.s.base.i].p; poligono(A, g, p); g.fillStyle = 'rgba(80,180,90,.35)'; g.fill(); g.strokeStyle = '#3f9a4c'; g.lineWidth = 1.6; g.stroke();
    const c = Hs.centroBase(), [x, y] = A.tela(c.x, c.z); casinha(g, x, y - 4, 8, '#5fbf6a'); g.font = f(700, 10); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#14120e'; g.fillText('BASE', x, y + 13); }
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  // modo "Escolher base"
  A.btBase = A.btCancela = null;
  if (A.modoBase) {
    if (A.baseSel >= 0 && B[A.baseSel]) { poligono(A, g, B[A.baseSel].p); g.fillStyle = 'rgba(232,185,35,.45)'; g.fill(); g.strokeStyle = '#e8b923'; g.lineWidth = 2.2; g.stroke(); }
    const Y = 96; g.fillStyle = 'rgba(16,19,22,.9)'; rr(g, 8, Y, W - 16, A.baseSel >= 0 ? 72 : 30, 9); g.fill();
    g.fillStyle = '#f2f2f0'; g.font = f(600, 10.5); g.textBaseline = 'middle';
    const txt = A.baseSel >= 0 ? nomePredio(B[A.baseSel]) : (cel.mobile ? 'Toque num prédio' : 'Clique num prédio');
    g.fillText(corta(g, txt, W - 80), 15, Y + 15);
    const cx = { x: W - 58, y: Y + 4, w: 48, h: 22 }; A.btCancela = cx; g.fillStyle = '#2a3125'; rr(g, cx.x, cx.y + 1, cx.w, 18, 6); g.fill(); g.fillStyle = '#efe9dc'; g.font = f(600, 10); g.textAlign = 'center'; g.fillText('Sair', cx.x + cx.w / 2, cx.y + 10.5); g.textAlign = 'left';
    if (A.baseSel >= 0) { const b = A.btBase = { x: 14, y: Y + 30, w: W - 28, h: 34 }; g.fillStyle = '#e8b923'; rr(g, b.x, b.y, b.w, b.h, 9); g.fill(); g.fillStyle = '#14120e'; g.font = f(800, 12.5); g.textAlign = 'center'; g.fillText('Marcar como base', W / 2, b.y + 17.5); g.textAlign = 'left'; }
    g.textBaseline = 'alphabetic';
  }
}
