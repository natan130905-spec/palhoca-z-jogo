// Casas detalhadas: atlas de texturas, peças-modelo (painéis com janela/porta/vitrine, telhas, lajes),
// colisores de cada peça e o gerador que transforma um contorno do OSM em uma casa de Palhoça.
import * as THREE from 'three';
import { encadearShader } from './shaderutil.js';

// ------------------------------------------------------------------ atlas (Etapa 4: kit brasileiro)
// Layout em pixels de uma folha 1024 x 1024 [x0, y0, x1, y1]. No Médio/Alto a cor é desenhada em 2048 (mesmo layout,
// UV iguais, o dobro de detalhe); no Leve continua 1024 (nenhuma textura a mais, mesma memória de antes).
// Regiões com variantes: as variantes ficam lado a lado e a peça escolhe a sua pelo código da instância (ver tintable).
const R = {
  plaster: [0, 0, 512, 512],            // reboco neutro (tingido pela cor da casa) · variante 1 = tijolo à vista logo abaixo
  brick: [0, 512, 512, 1024],
  win0: [512, 0, 640, 128],             // 4 janelas (passo 128 px em x): correr com grade, veneziana, basculante, colonial
  door0: [512, 128, 640, 384],          // 4 portas (passo 128 px em x): madeira, alumínio, ferro, açoriana em arco
  awn0: [512, 384, 768, 448],           // 4 toldos (2 colunas × 2 linhas de 256 × 64)
  sign0: [512, 512, 640, 576],          // 8 letreiros inventados (4 colunas × 2 linhas de 128 × 64)
  roof: [512, 640, 640, 768],           // telha colonial · variante 1 = fibrocimento ao lado
  roofB: [640, 640, 768, 768],
  azulejo: [768, 640, 1024, 768],
  concrete: [512, 768, 640, 896], floor: [640, 768, 768, 896], shutter: [768, 768, 896, 896], wood: [896, 768, 1024, 896],
  frame: [512, 896, 576, 960], metal: [576, 896, 640, 960], dark: [640, 896, 704, 960], ceiling: [704, 896, 768, 960],
  fascia: [768, 896, 832, 960], glass: [832, 896, 896, 960], gutter: [896, 896, 960, 960], grate: [960, 896, 1024, 960],
};
const uvOf = (r) => [r[0] / 1024 + 0.002, 1 - r[3] / 1024 + 0.002, r[2] / 1024 - 0.002, 1 - r[1] / 1024 - 0.002];
// grupo de variante de cada região (atributo aReg por vértice): 1 reboco/tijolo, 2 janela, 3 porta, 4 toldo, 5 letreiro, 6 telha, 7 vitrine (só brilho à noite)
const AREG = new Map([[R.plaster, 1], [R.win0, 2], [R.door0, 3], [R.awn0, 4], [R.sign0, 5], [R.roof, 6], [R.glass, 7]]);
// arquivos novos (game/tex/br): cor em todas as qualidades, normais só no Médio/Alto
export const BR_FILES = ['reboco_neutro', 'tijolo_vista', 'folha_portas', 'folha_toldos', 'folha_letreiros', 'telha_colonial',
  'telha_fibrocimento', 'azulejo', 'reboco_neutro_n', 'tijolo_vista_n', 'telha_colonial_n', 'telha_fibrocimento_n'];
// Cidade parte 3: as 4 janelas (folha_janelas, fotos com persiana e árvores pintadas) e a máscara do vidro (janelas_vidro) saíram:
// agora são DESENHADAS aqui (caixilho com relevo, folhas, puxador, grade) e o vidro é vidro no shader (transparente perto, reflexo do céu).
// variantes: 0 correr de alumínio com grade · 1 correr de alumínio branco (era a veneziana pintada) · 2 basculante · 3 colonial de madeira
// modo 'cor' = desenho do atlas; 'mascara' = opacidade (branco = caixilho/grade, cinza escuro = vidro)
export function desenhaJanela(g, x, y, s, v, modo) {
  const M = modo === 'mascara', F = (c, x0, y0, w, h) => { g.fillStyle = c; g.fillRect(x + x0 * s, y + y0 * s, w * s, h * s); };
  const vid = M ? (v === 2 ? '#707070' : '#383838') : null;
  const vidro = (x0, y0, w, h) => {
    if (M) return F(vid, x0, y0, w, h);
    const gr = g.createLinearGradient(0, y + y0 * s, 0, y + (y0 + h) * s); gr.addColorStop(0, v === 2 ? '#8496a2' : '#6b8292'); gr.addColorStop(0.55, v === 2 ? '#5f707a' : '#3c4e5a'); gr.addColorStop(1, v === 2 ? '#4d5a62' : '#26323a');
    g.fillStyle = gr; g.fillRect(x + x0 * s, y + y0 * s, w * s, h * s);
    g.save(); g.beginPath(); g.rect(x + x0 * s, y + y0 * s, w * s, h * s); g.clip(); // brilho diagonal suave (sem árvore pintada)
    const faixa = (a, b, c, d, al) => { g.fillStyle = `rgba(255,255,255,${al})`; g.beginPath(); g.moveTo(x + (x0 + w * a) * s, y + (y0 + h) * s); g.lineTo(x + (x0 + w * b) * s, y + (y0 + h) * s); g.lineTo(x + (x0 + w * c) * s, y + y0 * s); g.lineTo(x + (x0 + w * d) * s, y + y0 * s); g.fill(); };
    faixa(0.15, 0.45, 0.95, 0.65, 0.10); faixa(0.55, 0.62, 1.05, 0.98, 0.06);
    g.restore();
  };
  // perfil com relevo pintado (luz em cima/esquerda, sombra embaixo/direita)
  const perfil = (c, cl, cs, x0, y0, w, h, e) => { if (M) { F('#fff', x0, y0, w, e); F('#fff', x0, y0 + h - e, w, e); F('#fff', x0, y0, e, h); F('#fff', x0 + w - e, y0, e, h); return; }
    F(c, x0, y0, w, e); F(c, x0, y0 + h - e, w, e); F(c, x0, y0, e, h); F(c, x0 + w - e, y0, e, h);
    F(cl, x0, y0, w, e * 0.3); F(cl, x0, y0, e * 0.3, h); F(cs, x0, y0 + h - e * 0.3, w, e * 0.3); F(cs, x0 + w - e * 0.3, y0, e * 0.3, h);
    F('rgba(0,0,0,.22)', x0 + e, y0 + e, w - 2 * e, e * 0.3); F('rgba(0,0,0,.22)', x0 + e, y0 + e, e * 0.3, h - 2 * e); };
  const puxador = (c, x0, y0, w, h) => { if (M) return F('#fff', x0, y0, w, h); F(c, x0, y0, w, h); F('rgba(255,255,255,.35)', x0, y0, w * 0.4, h); };
  if (v === 0 || v === 1) {
    const c = v === 0 ? '#b9bcbe' : '#e9e8e3', cl = v === 0 ? '#dfe1e2' : '#fbfbf8', cs = v === 0 ? '#7d8184' : '#a9a8a2', e = 0.06, e2 = 0.045;
    vidro(e, e, 1 - 2 * e, 1 - 2 * e);
    perfil(c, cl, cs, 0, 0, 1, 1, e);
    perfil(c, cl, cs, e, e, 0.5 - e + e2 * 0.5, 1 - 2 * e, e2);           // folha da esquerda (na frente)
    perfil(c, cl, cs, 0.5 - e2 * 0.5, e, 0.5 - e + e2 * 0.5, 1 - 2 * e, e2); // folha da direita
    if (!M) F('rgba(0,0,0,.25)', 0.5 + e2 * 0.5, e + e2, 0.012, 1 - 2 * e - 2 * e2); // sombra da sobreposição
    puxador(v === 0 ? '#3a3d40' : '#8a8c8e', 0.5 - e2 * 0.5 - 0.022, 0.46, 0.018, 0.09);
    if (v === 0) { // grade de ferro na frente (barras verticais + 2 travessas)
      for (let i = 1; i < 7; i++) { F(M ? '#fff' : '#2a2c2e', i / 7 - 0.009, 0.02, 0.018, 0.96); if (!M) F('rgba(255,255,255,.18)', i / 7 - 0.009, 0.02, 0.005, 0.96); }
      for (const yy of [0.3, 0.7]) F(M ? '#fff' : '#2a2c2e', 0.02, yy - 0.01, 0.96, 0.02);
    }
  } else if (v === 2) { // basculante: 3 vidros (canelado, mais claro), alavanca embaixo
    const c = '#c4c6c7', cl = '#e6e7e8', cs = '#808486', e = 0.06, hh = (1 - 2 * e) / 3;
    vidro(e, e, 1 - 2 * e, 1 - 2 * e);
    perfil(c, cl, cs, 0, 0, 1, 1, e);
    for (let i = 0; i < 3; i++) { const y0 = e + i * hh; perfil(c, cl, cs, e, y0, 1 - 2 * e, hh, 0.035); if (!M) F('rgba(0,0,0,.18)', e + 0.035, y0 + hh - 0.06, 1 - 2 * e - 0.07, 0.025); }
    puxador('#4a4d50', 0.47, 0.84, 0.06, 0.03); F(M ? '#fff' : '#6d7174', 0.495, 0.2, 0.01, 0.64); // alavanca e haste
  } else { // colonial: 2 folhas de abrir em madeira, 2 × 3 vidros cada (pinázios), puxador de latão
    const c = '#6b4528', cl = '#8d6440', cs = '#3e2716', e = 0.075;
    vidro(e, e, 1 - 2 * e, 1 - 2 * e);
    perfil(c, cl, cs, 0, 0, 1, 1, e);
    for (const x0 of [e, 0.5]) { const w = 0.5 - e; perfil(c, cl, cs, x0, e, w, 1 - 2 * e, 0.05);
      F(M ? '#fff' : c, x0 + w / 2 - 0.012, e, 0.024, 1 - 2 * e);
      for (let j = 1; j < 3; j++) F(M ? '#fff' : c, x0, e + (1 - 2 * e) * j / 3 - 0.012, w, 0.024); }
    puxador('#b8963a', 0.475, 0.46, 0.022, 0.08); puxador('#b8963a', 0.503, 0.46, 0.022, 0.08);
  }
}
// Correções p3: PORTAS 3D. A folha (T.leaf) tem montantes e travessas em relevo de verdade; a textura é DESENHADA aqui no mesmo
// desenho (montantes/travessas/almofadas nos mesmos lugares da geometria), em tons claros: a cor vem da instância (aTint), então a mesma
// textura dá madeira clara/escura/avermelhada e porta pintada. Antes: foto de porta (folha_portas) chapada numa caixa de 5 cm.
// Medidas da folha em unidades [-0.5, 0.5] (x = largura, y = altura): montante, travessas de cima/meio/baixo e mata-junta do meio.
export const PORTA = { mont: 0.14, tCima: [0.39, 0.5], tMeio: [-0.1, 0], tBaixo: [-0.5, -0.36], mj: 0.035 };
function rngP(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
// variantes: 0 madeira com almofadas · 1 alumínio com vidro em cima e lambri embaixo · 2 ferro pintado com ferrugem · 3 açoriana de tábuas com arco
export function desenhaPorta(g, x, y, w, h, v) {
  const r = rngP(1013 + v * 7919), F = (c, x0, y0, ww, hh) => { g.fillStyle = c; g.fillRect(x + x0 * w, y + y0 * h, ww * w, hh * h); };
  const P = PORTA, fy = (yu) => 0.5 - yu, m = P.mont; // y da folha → fração de cima para baixo
  const panos = [[m, fy(P.tCima[0]), 1 - 2 * m, P.tCima[0] - P.tMeio[1]], [m, fy(P.tMeio[0]), 1 - 2 * m, P.tMeio[0] - P.tBaixo[1]]]; // [x, y, w, h] das 2 almofadas (cima, baixo)
  // veio: linhas finas onduladas no sentido da peça (vertical nos montantes, horizontal nas travessas)
  const veio = (x0, y0, ww, hh, vert, base, n) => { g.save(); g.beginPath(); g.rect(x + x0 * w, y + y0 * h, ww * w, hh * h); g.clip(); F(base, x0, y0, ww, hh);
    for (let i = 0; i < n; i++) { const t = r(), a = 0.05 + r() * 0.12, amp = (0.002 + r() * 0.006), fq = 4 + r() * 10, ph = r() * 6.3;
      g.strokeStyle = r() < 0.5 ? `rgba(70,45,20,${a})` : `rgba(255,250,235,${a * 0.8})`; g.lineWidth = Math.max(0.6, w * (0.002 + r() * 0.006)); g.beginPath();
      for (let k = 0; k <= 24; k++) { const u = k / 24; const px = vert ? x0 + t * ww + Math.sin(u * fq + ph) * amp : x0 + u * ww, py = vert ? y0 + u * hh : y0 + t * hh + Math.sin(u * fq + ph) * amp * (w / h);
        if (k) g.lineTo(x + px * w, y + py * h); else g.moveTo(x + px * w, y + py * h); } g.stroke(); }
    if (r() < 0.6) { const kx = x0 + (0.2 + r() * 0.6) * ww, ky = y0 + (0.2 + r() * 0.6) * hh; g.fillStyle = 'rgba(80,50,25,.35)'; g.beginPath(); g.ellipse(x + kx * w, y + ky * h, w * 0.012, h * 0.006, 0, 0, 6.3); g.fill(); } // nó
    g.restore(); };
  // almofada rebaixada: chanfro claro em cima/esquerda e escuro embaixo/direita (luz de cima)
  const chanfro = (x0, y0, ww, hh, e) => { const ex = e, ey = e * w / h;
    F('rgba(255,255,255,.22)', x0, y0, ww, ey); F('rgba(255,255,255,.14)', x0, y0, ex, hh); F('rgba(0,0,0,.30)', x0, y0 + hh - ey, ww, ey); F('rgba(0,0,0,.22)', x0 + ww - ex, y0, ex, hh);
    F('rgba(0,0,0,.25)', x0, y0, ww, ey * 0.35); F('rgba(0,0,0,.18)', x0, y0, ex * 0.35, hh); };
  if (v === 0) { // madeira: montantes e travessas com veio, 4 almofadas (mata-junta no meio) com chanfro
    veio(0, 0, 1, 1, true, '#e4d2b6', 70);
    for (const [px, py, pw, ph] of panos) for (const s of [0, 1]) { const x0 = s ? 0.5 + P.mj : px, ww = pw / 2 - P.mj; veio(x0, py, ww, ph, true, '#d6c0a0', 26); chanfro(x0, py, ww, ph, 0.03); }
    for (const [a, b] of [P.tCima, P.tMeio, P.tBaixo]) veio(m, fy(b), 1 - 2 * m, b - a, false, '#e8d8bc', 14);
  } else if (v === 1) { // alumínio: perfis escovados, vidro fumê em cima, lambri (frisos horizontais) embaixo
    F('#e2e5e8', 0, 0, 1, 1); for (let i = 0; i < 160; i++) F(`rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.03 + r() * 0.05})`, 0, r(), 1, 0.002);
    const [gx, gy, gw, gh] = panos[0], gr = g.createLinearGradient(0, y + gy * h, 0, y + (gy + gh) * h); gr.addColorStop(0, '#7d929e'); gr.addColorStop(0.5, '#4a5c66'); gr.addColorStop(1, '#2c383e');
    g.fillStyle = gr; g.fillRect(x + gx * w, y + gy * h, gw * w, gh * h); F('rgba(255,255,255,.10)', gx + gw * 0.1, gy, gw * 0.18, gh); F('rgba(255,255,255,.06)', gx + gw * 0.5, gy, gw * 0.06, gh); chanfro(gx, gy, gw, gh, 0.02);
    const [lx, ly, lw, lh] = panos[1]; F('#d4d8dc', lx, ly, lw, lh); for (let i = 0; i < 9; i++) { const yy = ly + (i + 0.5) * lh / 9; F('rgba(0,0,0,.22)', lx, yy, lw, 0.004); F('rgba(255,255,255,.35)', lx, yy + 0.004, lw, 0.003); } chanfro(lx, ly, lw, lh, 0.02);
  } else if (v === 2) { // ferro: chapa pintada (clara, a cor vem da instância) com almofadas estampadas, ferrugem e tinta descascada
    F('#d2d2d0', 0, 0, 1, 1); for (let i = 0; i < 60; i++) F(`rgba(0,0,0,${0.02 + r() * 0.04})`, r(), r(), 0.05 + r() * 0.2, 0.004);
    for (const [px, py, pw, ph] of panos) { F('#c6c6c4', px, py, pw, ph); chanfro(px, py, pw, ph, 0.035); for (let i = 1; i < 4; i++) F('rgba(0,0,0,.12)', px + 0.04, py + ph * i / 4, pw - 0.08, 0.004); }
    for (let i = 0; i < 14; i++) { const x0 = r(), h0 = 0.05 + r() * 0.25, y0 = 1 - h0 * (0.3 + r()); const gr = g.createLinearGradient(0, y + y0 * h, 0, y + (y0 + h0) * h); gr.addColorStop(0, 'rgba(120,60,20,0)'); gr.addColorStop(1, `rgba(120,60,20,${0.25 + r() * 0.35})`); g.fillStyle = gr; g.fillRect(x + x0 * w, y + y0 * h, w * (0.01 + r() * 0.03), h0 * h); } // escorridos de ferrugem
    for (let i = 0; i < 22; i++) { g.fillStyle = `rgba(${130 + r() * 30},${70 + r() * 20},30,${0.3 + r() * 0.4})`; g.beginPath(); g.ellipse(x + r() * w, y + (0.55 + r() * 0.45) * h, w * (0.006 + r() * 0.02), h * (0.003 + r() * 0.008), r() * 3, 0, 6.3); g.fill(); }
  } else { // açoriana: tábuas verticais com frestas, almofada de cima em arco, tinta gasta mostrando a madeira
    veio(0, 0, 1, 1, true, '#e6dcc8', 50);
    const [px, py, pw, ph] = panos[1]; for (let i = 0; i < 6; i++) { const x0 = px + i * pw / 6; veio(x0, py, pw / 6, ph, true, i % 2 ? '#ddd0b8' : '#e2d6bf', 8); F('rgba(40,25,10,.45)', x0, py, 0.006, ph); F('rgba(255,255,255,.2)', x0 + 0.006, py, 0.004, ph); }
    chanfro(px, py, pw, ph, 0.025);
    const [ax, ay, aw, ah] = panos[0]; F('#d8ccb4', ax, ay, aw, ah); g.save(); g.beginPath(); const cx = x + (ax + aw / 2) * w, rr = aw * w / 2;
    g.moveTo(x + ax * w, y + (ay + ah) * h); g.lineTo(x + ax * w, y + ay * h + rr); g.arc(cx, y + ay * h + rr, rr, Math.PI, 0); g.lineTo(x + (ax + aw) * w, y + (ay + ah) * h); g.closePath();
    g.fillStyle = 'rgba(0,0,0,.18)'; g.fill(); g.lineWidth = Math.max(1, w * 0.02); g.strokeStyle = 'rgba(255,255,255,.35)'; g.stroke(); g.restore();
    for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(${120 + r() * 40},${80 + r() * 30},${45 + r() * 20},${0.35 + r() * 0.35})`; g.fillRect(x + r() * w, y + r() * h, w * (0.01 + r() * 0.05), h * (0.003 + r() * 0.012)); } // tinta descascada
  }
  // desgaste comum: sujeira subindo do chão, mancha de mão perto da maçaneta, riscos
  const gr = g.createLinearGradient(0, y + h * 0.84, 0, y + h); gr.addColorStop(0, 'rgba(50,38,25,0)'); gr.addColorStop(1, 'rgba(50,38,25,.45)'); g.fillStyle = gr; g.fillRect(x, y + h * 0.84, w, h * 0.16);
  g.fillStyle = 'rgba(40,30,20,.16)'; g.beginPath(); g.ellipse(x + 0.82 * w, y + fy(-0.03) * h, w * 0.09, h * 0.05, 0, 0, 6.3); g.fill();
  for (let i = 0; i < 18; i++) { const x0 = r(), y0 = 0.25 + r() * 0.7, L = 0.03 + r() * 0.12, a = r() * 6.3; g.strokeStyle = `rgba(${r() < 0.5 ? '255,255,255' : '30,20,10'},${0.12 + r() * 0.15})`; g.lineWidth = Math.max(0.5, w * 0.004);
    g.beginPath(); g.moveTo(x + x0 * w, y + y0 * h); g.lineTo(x + (x0 + Math.cos(a) * L) * w, y + (y0 + Math.sin(a) * L * w / h) * h); g.stroke(); }
}
export function mascaraJanelas(W) { // máscara das 4 janelas lado a lado (W × W/4), mesmo desenho
  const c = document.createElement('canvas'); c.width = W; c.height = W / 4; const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) desenhaJanela(g, i * W / 4, 0, W / 4, i, 'mascara');
  return c;
}

export function buildAtlas(I, STD) {
  const S = STD ? 2048 : 1024, k = S / 1024;
  const mk = (size = S) => { const c = document.createElement('canvas'); c.width = c.height = size; return [c, c.getContext('2d')]; };
  const [cc, g] = mk();
  const rr = (r) => [r[0] * k, r[1] * k, (r[2] - r[0]) * k, (r[3] - r[1]) * k];
  const put = (img, r, sx = 0, sy = 0, sw, sh) => { if (!img) return false; const [x, y, w, h] = rr(r); if (sw) g.drawImage(img, sx, sy, sw, sh, x, y, w, h); else g.drawImage(img, x, y, w, h); return true; };
  const fill = (r, col) => { g.fillStyle = col; const [x, y, w, h] = rr(r); g.fillRect(x, y, w, h); };
  const sub = (r, i, dx, dy) => [r[0] + dx * i, r[1] + dy * i, r[2] + dx * i, r[3] + dy * i];
  // reboco neutro clareado ~20% (a média da foto é 179/255; as cores da paleta já trazem o tom)
  if (put(I.reboco_neutro, R.plaster)) { g.globalAlpha = 0.2; g.globalCompositeOperation = 'lighter'; put(I.reboco_neutro, R.plaster); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  else put(I.plaster_c, R.plaster);
  // escurece a base de cada peça (umidade/sujeira junto ao chão e à laje): AO "pintada", vale em todas as peças de reboco
  { const [x, y, w, h] = rr(R.plaster); const gr = g.createLinearGradient(0, y + h * 0.82, 0, y + h); gr.addColorStop(0, 'rgba(40,34,26,0)'); gr.addColorStop(1, 'rgba(40,34,26,.28)'); g.fillStyle = gr; g.fillRect(x, y + h * 0.82, w, h * 0.18); }
  if (!put(I.tijolo_vista, R.brick)) fill(R.brick, '#9a5a3c');
  // janelas e portas (folhas 2×2 de 512 px)
  for (let i = 0; i < 4; i++) { const [x, y, w] = rr(sub(R.win0, i, 128, 0)); desenhaJanela(g, x, y, w, i, 'cor'); } // parte 3: janelas desenhadas
  // correções p3: as 4 portas são desenhadas (desenhaPorta) no desenho da folha 3D (antes: fotos de folha_portas/folha_acoriana)
  for (let i = 0; i < 4; i++) { const [x, y, w, h] = rr(sub(R.door0, i, 128, 0)); desenhaPorta(g, x, y, w, h, i); }
  // toldos: 4 faixas horizontais de 256 px na folha
  for (let i = 0; i < 4; i++) { const r = [R.awn0[0] + (i % 2) * 256, R.awn0[1] + (i >> 1) * 64, R.awn0[0] + (i % 2) * 256 + 256, R.awn0[1] + (i >> 1) * 64 + 64];
    if (!I.folha_toldos || !put(I.folha_toldos, r, 0, i * 256, 1024, 256)) fill(r, ['#3f7f4f', '#3a5f9a', '#b0423a', '#d8b24a'][i]); }
  // letreiros: 2 colunas × 4 linhas de 512 × 256 na folha → 4 × 2 no atlas
  for (let i = 0; i < 8; i++) { const r = [R.sign0[0] + (i % 4) * 128, R.sign0[1] + (i >> 2) * 64, R.sign0[0] + (i % 4) * 128 + 128, R.sign0[1] + (i >> 2) * 64 + 64];
    if (!I.folha_letreiros || !put(I.folha_letreiros, r, (i % 2) * 512, (i >> 1) * 256, 512, 256)) fill(r, '#c9a24a'); }
  if (!put(I.telha_colonial, R.roof)) put(I.roofg_c, R.roof);
  if (!put(I.telha_fibrocimento, R.roofB)) fill(R.roofB, '#9a9a94');
  if (!put(I.azulejo, R.azulejo, 0, 0, 1024, 512)) fill(R.azulejo, '#d8e0ea');
  put(I.concrete_c, R.concrete);
  // piso cerâmico bege com rejunte (8 × 8)
  fill(R.floor, '#c9b79a');
  { const [x, y, w] = rr(R.floor), t = w / 8; for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) { const v = 190 + Math.random() * 25; g.fillStyle = `rgb(${v},${v * 0.93},${v * 0.8})`; g.fillRect(x + i * t + 1, y + j * t + 1, t - 2, t - 2); } }
  // porta de aço de enrolar: da folha de portas (quadro de baixo à direita)
  if (!I.folha_portas || !put(I.folha_portas, R.shutter, 560, 560, 420, 420)) {
    fill(R.shutter, '#8d9196'); const [x, y, w, h] = rr(R.shutter); for (let yy = 0; yy < h; yy += 5 * k) { g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(x, y + yy, w, 1.5 * k); }
  }
  // madeira lisa (batentes), cores chapadas
  fill(R.wood, '#7a5233'); { const [x, y, w, h] = rr(R.wood); for (let i = 0; i < 8; i++) { g.fillStyle = `rgba(40,25,10,${0.1 + Math.random() * 0.15})`; g.fillRect(x + i * w / 8, y, 1.5 * k, h); } }
  fill(R.frame, '#e6e3dc'); fill(R.metal, '#3a3d40'); fill(R.dark, '#1c1d1f'); fill(R.ceiling, '#ecebe6');
  fill(R.fascia, '#d9d4c8'); fill(R.gutter, '#8e9293'); fill(R.grate, '#2a2c2e');
  { const [x, y, w, h] = rr(R.glass); const gr = g.createLinearGradient(0, y, 0, y + h); gr.addColorStop(0, '#6b8292'); gr.addColorStop(0.55, '#3c4e5a'); gr.addColorStop(1, '#26323a'); g.fillStyle = gr; g.fillRect(x, y, w, h); }
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace;
  const out = { map };
  if (STD) { // rugosidade, metal e normal em 1024 (variam pouco; economiza memória)
    const T = 1024, f = (gg, r, col) => { gg.fillStyle = col; gg.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); };
    const [rc, rg] = mk(T); rg.fillStyle = '#e6e6e6'; rg.fillRect(0, 0, T, T);
    f(rg, [512, 0, 1024, 128], '#3c3c3c'); f(rg, R.glass, '#0a0a0a'); f(rg, R.frame, '#707070'); f(rg, R.metal, '#666'); f(rg, R.shutter, '#888');
    f(rg, R.floor, '#555'); f(rg, [512, 128, 1024, 384], '#a8a8a8'); f(rg, R.sign0.slice(0, 2).concat([1024, 640]), '#8a8a8a'); f(rg, R.azulejo, '#404040'); f(rg, R.gutter, '#707070');
    const [mc, mg] = mk(T); mg.fillStyle = '#000'; mg.fillRect(0, 0, T, T);
    f(mg, [512, 0, 1024, 128], '#383838'); f(mg, R.glass, '#555'); f(mg, R.metal, '#999'); f(mg, R.shutter, '#999'); f(mg, R.gutter, '#888');
    const [nc, ng] = mk(T); ng.fillStyle = 'rgb(128,128,255)'; ng.fillRect(0, 0, T, T);
    const pn = (img, r) => img && ng.drawImage(img, r[0], r[1], r[2] - r[0], r[3] - r[1]);
    pn(I.reboco_neutro_n || I.plaster_n, R.plaster); pn(I.tijolo_vista_n, R.brick); pn(I.telha_colonial_n || I.roof_n, R.roof); pn(I.telha_fibrocimento_n, R.roofB);
    out.roughnessMap = new THREE.CanvasTexture(rc); out.metalnessMap = new THREE.CanvasTexture(mc); out.normalMap = new THREE.CanvasTexture(nc);
  }
  return out;
}

// ------------------------------------------------------------------ material das casas
// - tinta só onde aTint = 1 (reboco e telha recebem a cor da casa; vidro, madeira, metal não)
// - a cor de cada instância traz um CÓDIGO: cor + 2 × código (cada canal). O vértice separa os dois: a cor vai para a tinta e o
//   código escolhe a variante do atlas (r: reboco/tijolo ou telha · g: janela ou porta · b: toldo × 8 + letreiro). Sem textura,
//   atributo ou chamada a mais. Peças sem código (código 0) ficam como antes.
// - janelas: ~30% acendem à noite (sorteio pela posição da peça), luz quente somada como emissivo (sem luz de verdade)
export const HOUSE_GLOW = { value: 0 };
export function tintable(mat) {
  encadearShader(mat, 'tintable', (sh) => {
    sh.uniforms.pzGlow = HOUSE_GLOW;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
attribute float aTint; attribute float aReg; varying float vGlow;
vec2 pzShift(float r, vec3 code) {
  float vi = 0.0, cols = 1.0; vec2 st = vec2(0.0);
  if (r < 0.5) return st;
  else if (r < 1.5) { vi = code.x; st = vec2(0.0, -0.5); cols = 1.0; }
  else if (r < 3.5) { vi = code.y; st = vec2(0.125, 0.0); cols = 4.0; }
  else if (r < 4.5) { vi = floor(code.z / 8.0); st = vec2(0.25, -0.0625); cols = 2.0; }
  else if (r < 5.5) { vi = mod(code.z, 8.0); st = vec2(0.125, -0.0625); cols = 4.0; }
  else if (r < 6.5) { vi = code.x; st = vec2(0.125, -0.125); cols = 2.0; } // telha: 0 colonial, 1 fibrocimento, 2 laje (concreto, linha de baixo)
  return vec2(mod(vi, cols), floor(vi / cols)) * st;
}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vGlow = 0.0;
#if defined( USE_INSTANCING_COLOR ) && defined( USE_INSTANCING )
  { vec2 pzSh = pzShift(aReg, floor(instanceColor.xyz * 0.5));
  #ifdef USE_MAP
    vMapUv += pzSh;
  #endif
  #ifdef USE_NORMALMAP
    vNormalMapUv += pzSh;
  #endif
  #ifdef USE_ROUGHNESSMAP
    vRoughnessMapUv += pzSh;
  #endif
  #ifdef USE_METALNESSMAP
    vMetalnessMapUv += pzSh;
  #endif
  #ifdef USE_ALPHAMAP
    vAlphaMapUv += pzSh * vec2(2.0, 8.0); // máscara do vidro: só a faixa das janelas do atlas, esticada (repeat 2 × 8)
  #endif
    if ((aReg > 1.5 && aReg < 2.5) || aReg > 6.5) { vec2 ip = floor(instanceMatrix[3].xz * 2.0); vGlow = step(0.7, fract(sin(dot(ip, vec2(12.9898, 78.233))) * 43758.5453)); }
  }
#endif`)
      // o trecho de cor vem de um #include (só é expandido depois): expande aqui para poder trocar a linha da cor da instância
      .replace('#include <color_vertex>', THREE.ShaderChunk.color_vertex.replace('vColor.xyz *= instanceColor.xyz;', 'vColor.xyz *= mix(vec3(1.0), instanceColor.xyz - floor(instanceColor.xyz * 0.5) * 2.0, aTint);'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float pzGlow; varying float vGlow;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  totalEmissiveRadiance += vGlow * pzGlow * vec3(1.0, 0.62, 0.3) * (1.25 - dot(diffuseColor.rgb, vec3(0.333)));`);
  });
  mat.vertexColors = true;
  return mat;
}
// ------------------------------------------------------------------ vidro das janelas (Etapa 4c)
// Material à parte (transparente) para a placa da janela: a foto continua a mesma, a máscara `janelas_vidro` diz onde é vidro.
// - de perto (até GLASS_D[0] m) o vidro fica quase transparente (só reflexo e sujeira da foto) e se vê o interior de verdade;
//   até GLASS_D[1] m volta a ser a foto opaca (de longe fica igual ao de antes, sem custo de ver o interior);
// - mais reflexo quando se olha de lado (Fresnel); janela acesa à noite fica translúcida e quente (o brilho continua igual);
// - código b da instância = 1: prédio sem laje entre andares (4+ andares, interior oco) → janela continua opaca.
// Tudo por uniforms fixos: o programa é compilado uma vez, na abertura (nada recompila no jogo).
export const GLASS_D = [[9, 24], [12, 32], [12, 32]];
export function glassify(mat, level) {
  mat.transparent = true; mat.depthWrite = true;
  encadearShader(mat, 'glassify', (sh) => { // roda depois do tintable (encadeado antes)
    sh.uniforms.pzGlassD = { value: new THREE.Vector2(...GLASS_D[level]) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vSee;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vSee = 1.0;
#ifdef USE_INSTANCING_COLOR
  vSee = 1.0 - step(0.5, floor(instanceColor.z * 0.5));
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec2 pzGlassD; varying float vSee;')
      .replace('#include <opaque_fragment>', `{
  float pzM = diffuseColor.a;                                                  // máscara: 1 caixilho/grade, < 1 vidro
  float pzNear = (1.0 - smoothstep(pzGlassD.x, pzGlassD.y, length(vViewPosition))) * vSee;
  float pzF = 1.0 - abs(dot(normalize(vViewPosition), normal)); pzF *= pzF; pzF *= pzF;  // Fresnel (olhar de lado reflete mais)
  float pzA = mix(1.0, mix(pzM, 1.0, pzF * 0.75), pzNear);
  diffuseColor.a = max(pzA, vGlow * pzGlow * 0.85);                            // janela acesa: luz quente translúcida
  // parte 3: reflexo do céu no vidro (barato, igual em todas as qualidades): céu claro em cima, horizonte cinza; mais forte de lado
  vec3 pzR = reflect(-normalize(vViewPosition), normal);
  vec3 pzCeu = mix(vec3(0.40, 0.43, 0.45), vec3(0.66, 0.77, 0.88), smoothstep(-0.25, 0.65, pzR.y)) * (1.0 - 0.85 * pzGlow);
  float pzRf = (1.0 - pzM) * (0.16 + 0.55 * pzF) * (1.0 - vGlow * pzGlow);
  outgoingLight = mix(outgoingLight, pzCeu, clamp(pzRf, 0.0, 0.7));
  diffuseColor.a = max(diffuseColor.a, pzRf * 0.8);
}
#include <opaque_fragment>`);
  });
  return mat;
}
// cor + código → cor da instância (ver tintable)
const _enc = new THREE.Color();
export function encCol(col, cv) { return cv ? _enc.setRGB(col.r + 2 * cv[0], col.g + 2 * cv[1], col.b + 2 * cv[2]) : col; }

// ------------------------------------------------------------------ peças-modelo (unidade: x,y,z em [-0.5, 0.5]; −z = lado de fora)
class GB {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.t = []; this.r = []; this.i = []; }
  // caixa com região do atlas por face: reg = região ou {px,nx,py,ny,pz,nz,side}
  // col = número ou [embaixo, em cima] (sombra assada); fit = a imagem da região cobre a face inteira (janela, porta, placa)
  box(x0, x1, y0, y1, z0, z1, reg, tint = 0, col = 1, fit = false) {
    const faces = [
      ['px', [1, 0, 0], [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]]],
      ['nx', [-1, 0, 0], [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
      ['py', [0, 1, 0], [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]]],
      ['ny', [0, -1, 0], [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
      ['pz', [0, 0, 1], [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
      ['nz', [0, 0, -1], [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]]],
    ];
    const [cb, ct] = Array.isArray(col) ? col : [col, col];
    const nn = (v, a, b) => (b > a ? (v - a) / (b - a) : 0.5);
    for (const [k, nrm, vs] of faces) {
      const rr = reg[k] !== undefined ? reg[k] : (Array.isArray(reg) ? reg : reg.side);
      if (!rr) continue;
      const [u0, v0, u1, v1] = uvOf(rr), ar = AREG.get(rr) || 0;
      const b = this.p.length / 3;
      const uvs = vs.map((v) => {
        let a, c;
        if (fit) { // imagem inteira na face, sem espelhar vista de fora
          if (k === 'px' || k === 'nx') { a = nn(v[2], z0, z1); if (k === 'px') a = 1 - a; c = nn(v[1], y0, y1); }
          else if (k === 'py' || k === 'ny') { a = nn(v[0], x0, x1); c = nn(v[2], z0, z1); }
          else { a = nn(v[0], x0, x1); if (k === 'nz') a = 1 - a; c = nn(v[1], y0, y1); }
        } else if (k === 'px' || k === 'nx') { a = v[2] + 0.5; c = v[1] + 0.5; } else if (k === 'py' || k === 'ny') { a = v[0] + 0.5; c = v[2] + 0.5; } else { a = v[0] + 0.5; c = v[1] + 0.5; }
        // UV proporcional à posição na peça (a textura "corta" e não estica em painéis divididos)
        return [u0 + (u1 - u0) * Math.min(1, Math.max(0, a)), v0 + (v1 - v0) * Math.min(1, Math.max(0, c))];
      });
      vs.forEach((v, j) => { const cc = v[1] <= y0 ? cb : ct; this.p.push(...v); this.n.push(...nrm); this.uv.push(...uvs[j]); this.c.push(cc, cc, cc); this.t.push(tint); this.r.push(ar); });
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this;
  }
  // quadrilátero livre (toldo inclinado): pontos em ordem anti-horária vista da frente, uv [0..1] de cada ponto dentro da região
  quad(ps, uvs, reg, tint = 0, col = 1, twoSided = false) {
    const [u0, v0, u1, v1] = uvOf(reg), ar = AREG.get(reg) || 0;
    const e1 = ps[1].map((x, i) => x - ps[0][i]), e2 = ps[3].map((x, i) => x - ps[0][i]);
    let n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]; const L = Math.hypot(...n) || 1; n = n.map((x) => x / L);
    for (const side of twoSided ? [1, -1] : [1]) {
      const b = this.p.length / 3;
      ps.forEach((p, j) => { this.p.push(...p); this.n.push(n[0] * side, n[1] * side, n[2] * side); this.uv.push(u0 + (u1 - u0) * uvs[j][0], v0 + (v1 - v0) * uvs[j][1]); this.c.push(col, col, col); this.t.push(tint); this.r.push(ar); });
      if (side > 0) this.i.push(b, b + 1, b + 2, b, b + 2, b + 3); else this.i.push(b, b + 2, b + 1, b, b + 3, b + 2);
    }
    return this;
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setAttribute('aTint', new THREE.Float32BufferAttribute(this.t, 1));
    g.setAttribute('aReg', new THREE.Float32BufferAttribute(this.r, 1));
    g.setIndex(this.i); g.computeBoundingSphere();
    return g;
  }
}

const P = R.plaster;
// furo de janela, porta, vitrine em coordenadas unitárias (iguais às de antes: colisão e quebra não mudam)
export const HOLES = {
  win: [-0.25, 0.25, -0.1, 0.3], winB: [-0.25, 0.25, -0.1, 0.3], door: [-0.2, 0.2, -0.5, 0.2], shop: [-0.44, 0.44, -0.4, 0.36],
};
const BARRA = [0.5, 0.72]; // barra escura com sombra assada junto ao chão

function wallWithHole(b, h, barra) {
  const [hx0, hx1, hy0, hy1] = h, B = -0.2; // barra até 0.3 da altura
  const piece = (x0, x1, y0, y1) => {
    if (barra && y0 < B) {
      b.box(x0, x1, y0, Math.min(y1, B), -0.5, 0.5, P, 1, y0 <= -0.5 ? BARRA : 0.72);
      if (y1 > B) b.box(x0, x1, B, y1, -0.5, 0.5, P, 1, 1);
    } else b.box(x0, x1, y0, y1, -0.5, 0.5, P, 1, 1);
  };
  piece(-0.5, hx0, -0.5, 0.5); piece(hx1, 0.5, -0.5, 0.5);
  if (hy0 > -0.5) piece(hx0, hx1, -0.5, hy0);
  piece(hx0, hx1, hy1, 0.5);
}

export function makeTemplates(Q) {
  const T = {};
  const mid = Q.level >= 1;
  let b;
  // parede lisa / com barra
  T.plain = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, P, 1, 1).geo();
  b = new GB(); b.box(-0.5, 0.5, -0.5, -0.2, -0.5, 0.5, P, 1, BARRA); b.box(-0.5, 0.5, -0.2, 0.5, -0.5, 0.5, P, 1, 1); T.plainB = b.geo();
  // janela (com e sem barra): a foto da janela (com caixilho/grade) fica no vão; moldura de relevo só no Médio/Alto
  for (const barra of [false, true]) {
    b = new GB(); const h = HOLES.win; wallWithHole(b, h, barra && mid); // Leve: janela sem barra (como antes: menos triângulos)
    const [x0, x1, y0, y1] = h, f = 0.012;
    if (mid) {
      b.box(x0 - 0.02, x0 + f, y0, y1 + 0.03, -0.75, 0.3, R.frame); b.box(x1 - f, x1 + 0.02, y0, y1 + 0.03, -0.75, 0.3, R.frame);
      b.box(x0 - 0.02, x1 + 0.02, y1 - f * 2, y1 + 0.03, -0.75, 0.3, R.frame);
    }
    // a placa da janela (foto) saiu daqui: é a peça T.pane, desenhada com o material de vidro (Etapa 4c)
    b.box(x0 - 0.03, x1 + 0.03, y0 - 0.025, y0, -1.1, -0.4, R.concrete, 0, 0.95); // peitoril
    T[barra ? 'winB' : 'win'] = b.geo();
  }
  // placa da janela: mesma foto de antes, em malha própria (vidro). Antes ficava 0,6–1 cm menor que o vão (frestas escondidas pela
  // placa opaca); com o vidro transparente as frestas viravam um risco claro → agora a placa entra 0,5–0,8 cm na parede (bordas ocultas)
  { const [x0, x1, y0, y1] = HOLES.win;
    T.pane = new GB().box(x0 - 0.005, x1 + 0.005, y0 - 0.008, y1 + 0.008, -0.06, 0.06, { pz: R.win0, nz: R.win0, side: R.frame }, 0, 1, true).geo(); }
  // porta (vão + batente)
  // correções p3: batente revestindo a espessura da parede (mais fino: a folha recuada não o atravessa), alizar saliente em volta do
  // vão (por fora em todas as qualidades; por dentro no Médio/Alto) e soleira de pedra. Faces encostadas na parede não são desenhadas.
  b = new GB(); wallWithHole(b, HOLES.door, true);
  { const [x0, x1, , y1] = HOLES.door, e = 0.006, a = 0.035, ah = 0.03;
    b.box(x0, x0 + e, -0.5, y1, -0.5, 0.5, R.wood); b.box(x1 - e, x1, -0.5, y1, -0.5, 0.5, R.wood); b.box(x0, x1, y1 - 0.012, y1, -0.5, 0.5, R.wood);
    for (const sz of mid ? [-1, 1] : [-1]) { const z0 = sz < 0 ? -0.64 : 0.5, z1 = sz < 0 ? -0.5 : 0.64, face = sz < 0 ? { nz: R.wood, px: R.wood, nx: R.wood, py: R.wood } : { pz: R.wood, px: R.wood, nx: R.wood, py: R.wood };
      b.box(x0 - a, x0, -0.5, y1 + ah, z0, z1, face, 0, [0.8, 1]); b.box(x1, x1 + a, -0.5, y1 + ah, z0, z1, face, 0, [0.8, 1]); b.box(x0 - a, x1 + a, y1, y1 + ah, z0, z1, { ...face, ny: R.wood }, 0, 1); }
    b.box(x0 - 0.01, x1 + 0.01, -0.5, -0.49, -0.66, 0.5, { py: R.concrete, nz: R.concrete, px: R.concrete, nx: R.concrete }, 0, 0.9); } // soleira
  T.door = b.geo();
  // toldo de lona inclinado sobre o vão (sai ~1 m da parede; z em unidades de espessura de parede ≈ 0,22 m)
  const awning = (b, x0, x1, yTop, yLow, zOut) => {
    b.quad([[x1, yLow, zOut], [x0, yLow, zOut], [x0, yTop, -0.5], [x1, yTop, -0.5]], [[0, 0], [1, 0], [1, 1], [0, 1]], R.awn0, 0, 1, true);
    b.quad([[x1, yLow - 0.045, zOut], [x0, yLow - 0.045, zOut], [x0, yLow, zOut], [x1, yLow, zOut]], [[0, 0], [1, 0], [1, 0.22], [0, 0.22]], R.awn0, 0, 0.85, true);
  };
  // vitrine de loja + toldo
  b = new GB(); wallWithHole(b, HOLES.shop, false);
  { const [x0, x1, y0, y1] = HOLES.shop; for (const x of [x0, 0, x1]) b.box(x - 0.01, x + 0.01, y0, y1, -0.2, 0.2, R.metal); b.box(x0, x1, y0 - 0.02, y0, -0.3, 0.3, R.metal); b.box(x0, x1, y1, y1 + 0.02, -0.3, 0.3, R.metal);
    awning(b, x0 - 0.02, x1 + 0.02, y1 + 0.05, y1 - 0.06, -5.0); }
  T.shop = b.geo();
  // vidro da vitrine (malha de vidro): UV num trecho de vidro limpo da janela variante 1 (a instância usa código g = 1)
  { const [x0, x1, y0, y1] = HOLES.shop, g = new GB().box(x0 + 0.003, x1 - 0.003, y0, y1, -0.05, 0.05, { pz: R.win0, nz: R.win0, side: R.frame }, 0, 1, true).geo();
    const [u0, v0, u1, v1] = uvOf(R.win0), uv = g.attributes.uv, ar = g.attributes.aReg;
    for (let i = 0; i < uv.count; i++) if (ar.getX(i) > 1.5 && ar.getX(i) < 2.5) { const a = (uv.getX(i) - u0) / (u1 - u0), c = (uv.getY(i) - v0) / (v1 - v0); uv.setXY(i, u0 + (u1 - u0) * (0.13 + a * 0.26), v0 + (v1 - v0) * (0.18 + c * 0.64)); }
    T.vitrine = g; }
  // porta de aço de enrolar + letreiro em cima (sobe até a platibanda / andar de cima, sem cobrir janela)
  b = new GB(); wallWithHole(b, [-0.44, 0.44, -0.5, 0.3], false);
  b.box(-0.44, 0.44, -0.5, 0.3, -0.2, 0.1, R.shutter, 0, 1, true); b.box(-0.46, 0.46, 0.3, 0.4, -1.4, 0.2, R.metal);
  b.box(-0.41, 0.41, 0.61, 0.9, -0.78, -0.6, { nz: R.sign0, side: R.metal }, 0, 1, true); // na platibanda, acima da laje (a borda da laje não corta a placa)
  T.roll = b.geo();
  // muro com chapim
  b = new GB(); b.box(-0.5, 0.5, -0.5, -0.25, -0.5, 0.5, P, 1, BARRA); b.box(-0.5, 0.5, -0.25, 0.44, -0.5, 0.5, P, 1, 1); b.box(-0.5, 0.5, 0.44, 0.5, -0.8, 0.8, R.concrete, 0, 0.9);
  T.muro = b.geo();
  // telha (placa inclinada): em cima a telha (colonial ou fibrocimento), embaixo o forro, bordas = testeira clara (beiral com espessura)
  T.tile = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { py: R.roof, ny: R.ceiling }, 1, 1)
    .box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { px: R.fascia, nx: R.fascia, pz: R.fascia, nz: R.fascia }, 0, 0.9).geo();
  // laje/telhado embutido atrás da platibanda: em cima a região da telha com variante por prédio (código r: 0 colonial,
  // 1 fibrocimento, 2 laje de concreto = o visual antigo); bordas em concreto (escondidas pela platibanda)
  T.flat = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { py: R.roof, ny: R.ceiling, side: R.concrete }, 1, 1).geo();
  T.slab = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { py: R.floor, ny: R.ceiling, side: P }, 0, 1).geo();
  T.floor = new GB().box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { py: R.floor, side: R.floor }, 0, 1).geo();
  // oitão (triângulo do telhado)
  {
    const g = new GB();
    const tri = (z, nz) => { const b0 = g.p.length / 3; const [u0, v0, u1, v1] = uvOf(P);
      for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [0, 0.5]]) { g.p.push(x, y, z); g.n.push(0, 0, nz); g.uv.push(u0 + (u1 - u0) * (x + 0.5), v0 + (v1 - v0) * (y + 0.5)); g.c.push(1, 1, 1); g.t.push(1); g.r.push(1); }
      if (nz > 0) g.i.push(b0, b0 + 1, b0 + 2); else g.i.push(b0, b0 + 2, b0 + 1); };
    tri(0.5, 1); tri(-0.5, -1);
    T.gable = g.geo();
  }
  // folha de porta (eixo na lateral esquerda: x de 0 a 1): foto da porta nas duas faces, bordas de madeira
  // correções p3: miolo + montantes e travessas em RELEVO (1 cm para fora nas duas faces, z em unidades da espessura de 4,5 cm): as
  // almofadas ficam rebaixadas de verdade. Leve: 2 montantes + travessas de cima e de baixo; Médio/Alto: + travessa do meio e mata-junta
  // (4 almofadas). A textura (desenhaPorta) tem o mesmo desenho; a cor vem da instância (aTint = 1). Face encostada no miolo não é desenhada.
  b = new GB(); b.box(-0.5, 0.5, -0.5, 0.5, -0.5, 0.5, { pz: R.door0, nz: R.door0, side: R.wood }, 1, 1); // UV pela posição (igual às peças em relevo)
  { const Pd = PORTA, m = Pd.mont, rel = 0.22, pecas = [[-0.5, -0.5 + m, -0.5, 0.5], [0.5 - m, 0.5, -0.5, 0.5], [-0.5 + m, 0.5 - m, ...Pd.tCima], [-0.5 + m, 0.5 - m, ...Pd.tBaixo]];
    if (mid) pecas.push([-0.5 + m, 0.5 - m, ...Pd.tMeio], [-Pd.mj, Pd.mj, Pd.tBaixo[1], Pd.tMeio[0]], [-Pd.mj, Pd.mj, Pd.tMeio[1], Pd.tCima[0]]);
    for (const sz of [1, -1]) for (const [x0, x1, y0, y1] of pecas) { const f = sz > 0 ? { pz: R.door0 } : { nz: R.door0 };
      if (x0 > -0.5) f.nx = R.door0; if (x1 < 0.5) f.px = R.door0; if (y1 < 0.5) f.py = R.door0; if (y0 > -0.5) f.ny = R.door0; if (x0 === -0.5) f.nx = R.wood; if (x1 === 0.5) f.px = R.wood; if (y1 === 0.5) f.py = R.wood;
      b.box(x0, x1, y0, y1, sz > 0 ? 0.5 : -0.5 - rel, sz > 0 ? 0.5 + rel : -0.5, f, 1, 1); } }
  // parte 3: maçaneta nas duas faces (espelho + alavanca; no Leve só a alavanca) e dobradiças no Médio/Alto
  for (const sz of [1, -1]) { const z0 = sz > 0 ? 0.72 : -0.72, z1 = z0 + sz * 0.45, z2 = z0 + sz * 1.5;
    if (mid) b.box(0.37, 0.43, -0.07, 0.03, Math.min(z0, z1), Math.max(z0, z1), R.metal, 0, 1.1);              // espelho da fechadura
    b.box(0.24, 0.42, -0.032, -0.008, Math.min(mid ? z1 : z0, z2), Math.max(mid ? z1 : z0, z2), R.metal, 0, 1.25); } // alavanca
  if (mid) for (const y of [-0.38, 0.0, 0.38]) b.box(-0.53, -0.48, y - 0.035, y + 0.035, -0.75, 0.75, R.metal, 0, 0.9);
  T.leaf = b.geo();
  return T;
}

// colisores de cada peça (caixas em coordenadas unitárias: cx, cy, cz, hx, hy, hz) — iguais aos de antes
export const COLLIDERS = {
  door: [[-0.35, 0, 0, 0.15, 0.5, 0.5], [0.35, 0, 0, 0.15, 0.5, 0.5], [0, 0.35, 0, 0.2, 0.15, 0.5]],
  gable: [[0, -0.25, 0, 0.38, 0.25, 0.5]],
};

// ------------------------------------------------------------------ kit brasileiro: cores e variantes por prédio
// Tudo determinístico pelo id do prédio (semente própria, como mesas e loot). NÃO usa o sorteio `rnd` do gerador: a estrutura
// das casas (telhado, janelas, portas, muros) e portanto mesas, loot e colisão ficam idênticas às de antes.
const hsh = (n) => { n = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; return (n >>> 0) / 4294967296; };
const hr = (id, k) => hsh(id * 7919 + k * 104729 + 31337);
const pickW = (u, list) => { let s = 0; for (const [w] of list) s += w; let a = u * s; for (const it of list) { a -= it[0]; if (a < 0) return it; } return list[list.length - 1]; };
// paleta de paredes (24 cores em famílias, pesos do DIAGNOSTICO_VISUAL §6.2). sRGB.
const PALETTE = [
  [15, ['#a9a59c', '#b8b2a6', '#8f8c86']],                 // reboco cru / cimento
  [12, ['#e8e2d4', '#d9d3c3']],                            // branco/gelo sujo
  [18, ['#e2b84c', '#edd28a', '#c9a24a', '#f0d9a0']],      // amarelos
  [14, ['#8fc4b4', '#a7d3c2', '#6f8f6a']],                 // verde-água / menta / musgo
  [12, ['#e5a58a', '#e8b9a6', '#d98c7a']],                 // salmão / rosa / pêssego
  [10, ['#8fb3d9', '#4f7fae', '#a9c6de']],                 // azuis
  [9, ['#d0905f', '#c08058', '#dfa070']],                  // terracota / ocre (claros: a foto do reboco já escurece)
  [6, null],                                               // tijolo à vista
];
const ROOFS = [ // telhado de duas águas: [peso, variante (0 colonial, 1 fibrocimento), cor de tinta]
  [62, 0, [1.0, 0.97, 0.94]], [10, 0, [0.86, 0.8, 0.76]], [6, 0, [0.5, 0.46, 0.44]], [22, 1, [0.95, 0.95, 0.93]],
];
const PRACA = [176, -2], MERCADO = [321, -84];
export function houseStyle(id, cx, cz, isShop) {
  const fam = pickW(hr(id, 1), PALETTE);
  const brick = !fam[1];
  const hex = brick ? '#f2ece4' : fam[1][Math.floor(hr(id, 2) * fam[1].length)];
  const wall = new THREE.Color(hex); // sRGB → linear (cor de trabalho)
  if (!brick && hr(id, 3) < 1 / 6) wall.multiplyScalar(0.82); // casa malcuidada: mais escura e suja
  const nearOld = Math.min(Math.hypot(cx - PRACA[0], cz - PRACA[1]), Math.hypot(cx - MERCADO[0], cz - MERCADO[1])) < 160;
  const win = Math.floor(pickW(hr(id, 4), [[40, 0], [20, 1], [25, 2], [nearOld ? 40 : 15, 3]])[1]);
  const door = Math.floor(pickW(hr(id, 5), [[45, 0], [25, 1], [20, 2], [nearOld ? 30 : 8, 3]])[1]);
  const roof = pickW(hr(id, 6), ROOFS);
  const rj = 0.94 + hr(id, 7) * 0.08;
  return {
    wall, brick, win, door,
    roofVar: roof[1], roofCol: new THREE.Color(roof[2][0] * rj, roof[2][1] * rj, roof[2][2] * rj),
    awn: Math.floor(hr(id, 8) * 4), sign: Math.floor(hr(id, 9) * 8), isShop,
    // muro: metade da mesma cor da casa, metade cinza cimento ou branco (o muro não some na fachada)
    muro: hr(id, 10) < 0.5 ? wall : new THREE.Color(['#c9c4ba', '#e4dfd3', '#b8b3a8'][Math.floor(hr(id, 11) * 3)]),
  };
}

// telhado dos prédios SEM duas águas (laje com platibanda): o que aparece de cima. Em Palhoça a maioria das casas tem telha
// cerâmica (muitas vezes "embutida" atrás da platibanda); galpão e comércio, fibrocimento/zinco; prédio alto, laje clara.
// Determinístico pelo id do prédio (chaves próprias 20+: não muda nenhum outro sorteio, nem o `rnd` do gerador).
// Retorna [variante, cor de tinta (linear)]. Variante: 0 colonial, 1 fibrocimento, 2 laje de concreto.
const FLAT = {
  apt: [[85, 2], [15, 1]],
  galpao: [[70, 1], [30, 2]],
  loja: [[45, 1], [35, 2], [20, 0]],
  publico: [[45, 0], [35, 1], [20, 2]],
  casa: [[65, 0], [15, 1], [20, 2]],
};
const TINT = [
  [[1.0, 0.97, 0.94], [0.88, 0.82, 0.78], [1.06, 0.98, 0.9], [0.7, 0.64, 0.6]],     // colonial: nova, gasta, clara, escura (velha)
  [[0.95, 0.95, 0.93], [1.12, 1.13, 1.15], [0.8, 0.8, 0.8], [1.02, 1.0, 0.95]],    // fibrocimento: cinza, zinco claro, sujo, bege
  [[1.0, 0.99, 0.97], [1.1, 1.08, 1.03], [0.88, 0.87, 0.84], [1.05, 1.0, 0.92]],   // laje: concreto, manta clara, suja, bege
];
export function flatRoofStyle(id, k, area, F, isShop, isApt) {
  const grupo = isApt ? 'apt' : (['warehouse', 'industrial', 'supermarket'].includes(k) || area > 600) ? 'galpao' : isShop ? 'loja'
    : ['church', 'chapel', 'school', 'public', 'grandstand', 'stadium'].includes(k) ? 'publico' : 'casa';
  const v = pickW(hr(id, 20), FLAT[grupo])[1];
  const t = TINT[v][Math.floor(pickW(hr(id, 21), [[50, 0], [20, 1], [20, 2], [10, 3]])[1])], j = 0.95 + hr(id, 22) * 0.1;
  return [v, new THREE.Color(t[0] * j, t[1] * j, t[2] * j)];
}
// cor da caixa simplificada (LOD longe) de uma peça de telhado: tinta × média da foto da variante ÷ média do concreto
// (o material de longe usa a foto de concreto, neutra; antes era a telha cinza quadriculada, que de cima parecia fachada)
const FAR_AVG = [[0.668, 0.23, 0.077], [0.438, 0.417, 0.382], [1, 1, 1]];
const _fc = new THREE.Color();
export function farRoofColor(ch) {
  const a = FAR_AVG[ch.cv ? ch.cv[0] : 0] || FAR_AVG[2];
  const j = 0.96 + hsh(ch.id * 2654435761 + 7) * 0.08; // revisão: ±4% por peça (de longe o telhado não fica uma placa lisa)
  return _fc.setRGB(ch.col.r * a[0] * j, ch.col.g * a[1] * j, ch.col.b * a[2] * j);
}

// ------------------------------------------------------------------ gerador
function pip(x, z, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const qY = (a) => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a);
const _xa = new THREE.Vector3(1, 0, 0);
const WALL_T = 0.22;
// destroco-v1: parte do painel da parede interna (linha s = sm, de ta a tb no eixo t) que cai no vão de uma porta externa (largura do
// vão + espessura da parede interna) ou até 1 m para dentro dela. Devolve o pedaço que sobra { tm, len } (o maior) ou null se não toca.
function corteNaPorta(portas, sm, ux, uz, vx, vz, ta, tb) {
  let b0 = Infinity, b1 = -Infinity;
  for (const d of portas) {
    if (d.f !== 0 || d.inner) continue;
    const cr = Math.cos(d.ry), sr = Math.sin(d.ry), hw = 0.2 * d.sx + 0.07 + 0.03; // meia largura do furo + meia espessura + folga
    for (let t = ta; t <= tb + 1e-6; t += 0.05) {
      const x = sm * ux + t * vx - d.x, z = sm * uz + t * vz - d.z, a = x * cr - z * sr, n = x * sr + z * cr; // n > 0 = para dentro
      if (Math.abs(a) <= hw && n >= -d.sz / 2 - 0.05 && n <= d.sz / 2 + 1.0) { b0 = Math.min(b0, t); b1 = Math.max(b1, t); }
    }
  }
  if (b0 > b1) return null;
  b0 -= 0.05; b1 += 0.05; // passo da amostra
  const A = [ta, Math.max(ta, b0)], B = [Math.min(tb, b1), tb], keep = A[1] - A[0] >= B[1] - B[0] ? A : B;
  const len = Math.max(0.05, keep[1] - keep[0]);
  return { tm: keep === A ? keep[0] + len / 2 : keep[1] - len / 2, len };
}

// W = world (para criar blocos e consultar ruas). Retorna nada: cria blocos via W._chunk
export function genBuilding(W, B, b, rnd) {
  const poly = B.p, F = B.f, h = B.h, n = poly.length;
  const k = B.k, area = Math.abs(poly.reduce((a, q, i) => { const r = poly[(i + 1) % n]; return a + q[0] * r[1] - r[0] * q[1]; }, 0) / 2);
  const isShop = ['retail', 'commercial', 'supermarket'].includes(k) || (k === 'yes' && F <= 2 && area > 150 && rnd() < 0.5);
  const isApt = k === 'apartments' || k === 'hotel' || F >= 4;
  const pitched = n === 4 && area < 260 && F <= 2 && !isShop && rnd() < 0.72;
  const strong = isApt || area > 600;
  const hpWall = strong ? 140 : 60;
  b.pitched = pitched;
  // cor antiga do mapa (B.wc) e da telha: os sorteios continuam sendo feitos (mesma sequência de `rnd` = mesma cidade),
  // mas a aparência vem do kit (houseStyle, semente própria pelo id do prédio)
  let wc = new THREE.Color().setRGB(B.wc[0] / 255, B.wc[1] / 255, B.wc[2] / 255, THREE.SRGBColorSpace);
  let rcol = pitched ? new THREE.Color().setRGB(0.78 + rnd() * 0.12, 0.42 + rnd() * 0.1, 0.3 + rnd() * 0.06, THREE.SRGBColorSpace)
    : new THREE.Color().setRGB(0.75, 0.74, 0.72, THREE.SRGBColorSpace);
  const cx0 = poly.reduce((a, q) => a + q[0], 0) / n, cz0 = poly.reduce((a, q) => a + q[1], 0) / n;
  const st = b.style = houseStyle(b.id, cx0, cz0, isShop);
  wc = st.wall; if (pitched) rcol = st.roofCol;
  const cvWall = [st.brick ? 1 : 0, st.win, st.awn * 8 + st.sign], cvDoor = [st.brick ? 1 : 0, st.door, 0];
  const white = new THREE.Color(0.95, 0.94, 0.92);
  // aresta da frente: a mais próxima de uma rua
  let front = -1, bestD = 1e9, perim = 0;
  for (let e = 0; e < n; e++) {
    const a = poly[e], q = poly[(e + 1) % n]; const L = Math.hypot(q[0] - a[0], q[1] - a[1]); perim += L;
    if (L < 3.5) continue;
    const d = W.nearestRoad((a[0] + q[0]) / 2, (a[1] + q[1]) / 2, 60).d;
    if (d < bestD) { bestD = d; front = e; }
  }
  const big = perim > 90;
  const levels = F + (pitched ? 0 : 1); // última "fileira" = platibanda nas casas de laje
  b.FL = levels;
  b.doors = [];
  for (let e = 0; e < n; e++) {
    const a = poly[e], q = poly[(e + 1) % n];
    const dx = q[0] - a[0], dz = q[1] - a[1]; const L = Math.hypot(dx, dz);
    const ux = dx / L, uz = dz / L, nx = -uz, nz = ux;
    const ns = Math.max(1, Math.round(L / 2.6)), sl = L / ns;
    const ids = new Int32Array(ns * levels).fill(-1);
    const ry = Math.atan2(-uz, ux), q0 = qY(ry);
    const isFront = e === front;
    let doorSeg = (isFront || (big && L > 14)) && ns >= 2 ? (ns >> 1) : (isFront && ns === 1 ? 0 : -1);
    // mapa v2 (prédios reais encostados): a porta não pode dar para dentro de outro prédio; tenta outro trecho da mesma parede
    if (doorSeg >= 0 && W.inOtherBuilding) {
      const livre = (i) => { for (const o of [-0.5, 0, 0.5]) for (const d of [0.4, 1.0]) { const sm = (i + 0.5 + o) * sl; if (W.inOtherBuilding(a[0] + ux * sm - nx * d, a[1] + uz * sm - nz * d, poly, 0.25)) return false; } return true; };
      if (!livre(doorSeg)) { let alt = -1; for (let d = 1; d < ns && alt < 0; d++) for (const i of [doorSeg - d, doorSeg + d]) if (i >= 0 && i < ns && alt < 0 && livre(i)) alt = i; if (alt >= 0 || !isFront) doorSeg = alt; }
    }
    for (let i = 0; i < ns; i++) {
      let s0 = i * sl, s1 = (i + 1) * sl;
      if (i === 0) s0 -= WALL_T / 2; if (i === ns - 1) s1 += WALL_T / 2;
      const sm = (s0 + s1) / 2, len = s1 - s0;
      for (let f = 0; f < levels; f++) {
        const par = f === F;
        const hh = par ? 0.9 : h, yy = par ? F * h + 0.3 + 0.45 : f * h + h / 2;
        let t = 'plain';
        if (par) t = 'plain';
        else if (f === 0) {
          if (i === doorSeg) t = 'door';
          else if (isShop && (isFront || big)) t = (i % 3 === 1) ? 'roll' : 'shop';
          else t = (isFront ? (i % 2 === 0) : rnd() < 0.4) ? 'winB' : 'plainB';
        } else t = (isApt || rnd() < (isFront ? 0.65 : 0.45)) ? 'win' : 'plain';
        const ch = W._chunk(b, 0, a[0] + ux * sm + nx * WALL_T / 2, yy, a[1] + uz * sm + nz * WALL_T / 2, len, hh, WALL_T, q0, wc, par ? hpWall * 0.6 : hpWall);
        ch.t = t; ch.f = f; ch.e = e; ch.s = i; ch.ry = ry; ch.cv = t === 'door' ? cvDoor : cvWall;
        ids[i * levels + f] = ch.id;
        if (t === 'door') b.doors.push(ch);
      }
    }
    b.edges.push({ ns, ids, ry, L, ux, uz, a });
  }
  // eixos do telhado: aresta mais longa
  let le = 0, lmax = 0;
  for (let e = 0; e < n; e++) { const a = poly[e], q = poly[(e + 1) % n]; const L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L > lmax) { lmax = L; le = e; } }
  const A = poly[le], Bq = poly[(le + 1) % n];
  const ux = (Bq[0] - A[0]) / lmax, uz = (Bq[1] - A[1]) / lmax, vx = -uz, vz = ux;
  let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
  for (const q of poly) { const s = q[0] * ux + q[1] * uz, t = q[0] * vx + q[1] * vz; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
  const ry = Math.atan2(-uz, ux), qy = qY(ry);
  const top = F * h;
  const tiles = [];
  b.tiles = tiles; b.slabs = []; b.inner = []; b.gables = [];
  if (pitched) {
    const ov = 0.45, th = 24 * Math.PI / 180, Lt = t1 - t0, Ls = s1 - s0;
    const hs = Lt / 2 + ov, slope = hs / Math.cos(th), rh = (Lt / 2) * Math.tan(th);
    const nS = Math.max(2, Math.round((Ls + 2 * ov) / 3.0)), nT = Math.max(1, Math.round(slope / 2.6));
    const ds = (Ls + 2 * ov) / nS, dd = slope / nT, tm = (t0 + t1) / 2;
    const rids = new Int32Array(nS * nT * 2).fill(-1);
    for (const side of [1, -1]) {
      const q = qy.clone().multiply(new THREE.Quaternion().setFromAxisAngle(_xa, side * th));
      for (let i = 0; i < nS; i++) for (let j = 0; j < nT; j++) {
        const s = s0 - ov + (i + 0.5) * ds, d = (j + 0.5) * dd;
        const t = tm + side * d * Math.cos(th), y = top + rh - d * Math.sin(th) + 0.06;
        const ch = W._chunk(b, 1, s * ux + t * vx, y, s * uz + t * vz, ds + 0.01, 0.1, dd + 0.02, q, rcol, 50);
        ch.t = 'tile'; ch.gi = i; ch.gj = j + (side > 0 ? nT : 0); ch.side = side; ch.ry = ry; if (st.roofVar) ch.cv = [st.roofVar, 0, 0];
        rids[i * nT * 2 + ch.gj] = ch.id; tiles.push(ch);
      }
    }
    b.roof = { nS, nT: nT * 2, ids: rids, ds, dt: dd, pitched: true, half: nT };
    // oitões nas pontas
    for (const end of [s0, s1]) {
      const cx = end * ux + tm * vx, cz = end * uz + tm * vz;
      const ch = W._chunk(b, 0, cx + (end === s0 ? 1 : -1) * ux * WALL_T / 2, top + rh / 2, cz + (end === s0 ? 1 : -1) * uz * WALL_T / 2, Lt, rh, WALL_T, qY(ry + Math.PI / 2), wc, 60);
      ch.t = 'gable'; ch.f = F; ch.ry = ry + Math.PI / 2; ch.cv = cvWall; b.gables.push(ch);
    }
  } else {
    const ar = (s1 - s0) * (t1 - t0);
    const T = ar > 2500 ? 6 : ar > 700 ? 4.5 : 3.2;
    const nS = Math.max(1, Math.round((s1 - s0) / T)), nT = Math.max(1, Math.round((t1 - t0) / T));
    const ds = (s1 - s0) / nS, dt = (t1 - t0) / nT;
    const rids = new Int32Array(nS * nT).fill(-1);
    const [fv, fcol] = flatRoofStyle(b.id, k, area, F, isShop, isApt); b.roofVar = fv; // vista de cima: cerâmica, fibrocimento ou laje
    for (let i = 0; i < nS; i++) for (let j = 0; j < nT; j++) {
      const s = s0 + (i + 0.5) * ds, t = t0 + (j + 0.5) * dt;
      const x = s * ux + t * vx, z = s * uz + t * vz;
      if (!pip(x, z, poly)) continue;
      const ch = W._chunk(b, 1, x, top + 0.15, z, ds + 0.02, 0.3, dt + 0.02, qy, fcol, strong ? 120 : 80);
      ch.t = 'flat'; ch.gi = i; ch.gj = j; ch.ry = ry; ch.cv = [fv, 0, 0]; rids[i * nT + j] = ch.id; tiles.push(ch);
    }
    b.roof = { nS, nT, ids: rids, ds, dt };
  }
  // piso do térreo e lajes entre andares (casas e sobrados; prédios altos só piso)
  {
    const ar = (s1 - s0) * (t1 - t0);
    const T = ar > 700 ? 4.5 : 3.0;
    const nS = Math.max(1, Math.round((s1 - s0) / T)), nT = Math.max(1, Math.round((t1 - t0) / T));
    const ds = (s1 - s0) / nS, dt = (t1 - t0) / nT;
    b.floorTiles = [];
    for (let i = 0; i < nS; i++) for (let j = 0; j < nT; j++) {
      const s = s0 + (i + 0.5) * ds, t = t0 + (j + 0.5) * dt;
      const x = s * ux + t * vx, z = s * uz + t * vz;
      if (!pip(x, z, poly)) continue;
      b.floorTiles.push({ x, z, sx: ds, sz: dt, q: qy });
      if (F > 1 && F <= 3) for (let f = 1; f < F; f++) {
        const ch = W._chunk(b, 2, x, f * h, z, ds + 0.02, 0.2, dt + 0.02, qy, white, 90);
        ch.t = 'slab'; ch.f = f; ch.gi = i; ch.gj = j; ch.ry = ry; b.slabs.push(ch);
      }
    }
  }
  // parede interna dividindo cômodos (com vão de passagem)
  if (!isApt && !big && (s1 - s0) > 6.5 && (t1 - t0) > 4) {
    const sm = (s0 + s1) / 2 + (rnd() - 0.5) * 1.5;
    const L = t1 - t0 - WALL_T * 2, ns = Math.max(2, Math.round(L / 2.4)), sl = L / ns;
    const ids = new Int32Array(ns * F).fill(-1);
    const gap = Math.floor(rnd() * ns);
    const q = qY(ry + Math.PI / 2);
    for (let i = 0; i < ns; i++) {
      const t = t0 + WALL_T + (i + 0.5) * sl;
      for (let f = 0; f < F; f++) {
        if (f === 0 && i === gap) continue;
        // destroco-v1 (bug "parede no meio da porta"): no térreo, o trecho desta parede que cai no vão de uma PORTA EXTERNA ou na faixa
        // de 1 m logo atrás dela é cortado fora (o painel fica mais curto, do lado que sobra mais). Sem sorteio novo e sem peça a
        // menos: a cidade, os ids das peças e o resto da casa continuam iguais; só o tamanho/posição deste painel muda.
        const corte = f === 0 ? corteNaPorta(b.doors, sm, ux, uz, vx, vz, t - sl / 2, t + sl / 2) : null;
        if (corte) {
          const ch = W._chunk(b, 0, sm * ux + corte.tm * vx, h / 2, sm * uz + corte.tm * vz, corte.len, h, 0.14, q, white, 45);
          ch.t = 'plain'; ch.f = f; ch.s = i; ch.inner = true; ch.ry = ry + Math.PI / 2; ch.cortePorta = true; // porta cortada vira painel liso (o vão é o corte)
          // as MESAS (furniture.js) continuam vendo o painel inteiro de antes: mesas e loot não mudam (a parede só ficou menor)
          ch.mesa = { t: i === (gap + 1) % ns ? 'door' : 'plain', x: sm * ux + t * vx, y: h / 2, z: sm * uz + t * vz, sx: sl, sy: h, sz: 0.14 };
          ids[i * F + f] = ch.id; continue;
        }
        const ch = W._chunk(b, 0, sm * ux + t * vx, f * h + h / 2 + (f ? 0.1 : 0), sm * uz + t * vz, sl, h - (f ? 0.2 : 0), 0.14, q, white, 45);
        // Etapa 5 (A1): o painel ao lado do vão é porta (vão com batente) em todos os andares — antes só no térreo, e os andares
        // de cima ficavam com metade trancada. Sem sorteio a mais (a cidade não muda); mesas só olham o térreo (não mudam).
        ch.t = i === (gap + 1) % ns ? 'door' : 'plain'; ch.f = f; ch.s = i; ch.inner = true; ch.ry = ry + Math.PI / 2;
        ids[i * F + f] = ch.id;
      }
    }
    b.inner.push({ ns, ids });
  }
  // muro na frente com portão
  b.muro = [];
  if (front >= 0 && !isShop && !isApt) {
    const a = poly[front], q = poly[(front + 1) % n];
    const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2;
    const r = W.nearestRoad(mx, mz, 40);
    const road = W.map.roads[r.i];
    if (road) {
      const off = r.d - road[1] / 2 - 2.4 - 0.35;
      const e0 = b.edges[front], ox0 = -(-e0.uz) * off, oz0 = -(e0.ux) * off;
      let livre = true; // mapa v2: muro (frente e laterais) não pode atravessar outro prédio
      if (W.inOtherBuilding && off > 1.3 && off < 9) {
        const pts = [];
        for (let s = 0; s <= e0.L + 1e-6; s += 0.5) pts.push([e0.a[0] + e0.ux * s + ox0, e0.a[1] + e0.uz * s + oz0]);            // frente
        for (const s of [0, e0.L]) for (let k = 0.125; k < 1; k += 0.125) pts.push([e0.a[0] + e0.ux * s + ox0 * k, e0.a[1] + e0.uz * s + oz0 * k]); // laterais
        livre = !pts.some(([x, z]) => W.inOtherBuilding(x, z, poly, 0.3));
      }
      if (livre && off > 1.3 && off < 9) {
        const e = b.edges[front];
        const ox = -(-e.uz) * off, oz = -(e.ux) * off; // para fora (oposto à normal interna)
        const L = e.L, ns = Math.max(1, Math.round(L / 2.5)), sl = L / ns, gate = Math.min(ns - 1, Math.floor(ns / 2));
        const qm = qY(e.ry);
        for (let i = 0; i < ns; i++) {
          if (i === gate) continue;
          const s = (i + 0.5) * sl;
          const ch = W._chunk(b, 0, e.a[0] + e.ux * s + ox, 0.9, e.a[1] + e.uz * s + oz, sl + 0.02, 1.8, 0.18, qm, st.muro, 50);
          ch.t = 'muro'; ch.f = 0; ch.muro = true; ch.ry = e.ry; ch.cv = cvWall; b.muro.push(ch);
        }
        // laterais do muro até a casa
        for (const [px, pz] of [[e.a[0], e.a[1]], [q[0], q[1]]]) {
          const ch = W._chunk(b, 0, px + ox / 2, 0.9, pz + oz / 2, off, 1.8, 0.18, qY(e.ry + Math.PI / 2), st.muro, 50);
          ch.t = 'muro'; ch.f = 0; ch.muro = true; ch.ry = e.ry + Math.PI / 2; ch.cv = cvWall; b.muro.push(ch);
        }
      }
    }
  }
  return { s0, s1, t0, t1, ux, uz, vx, vz, area, isShop, isApt };
}

export { pip, GB, R, uvOf, AREG };
