// Mapa do celular (mapa-v1) — desenho do mapa de cima num canvas 2D, a partir dos dados do jogo (sem satélite, sem imagem externa).
// Usado pelo app Mapa do celular (mapa_celular.js) e pela ferramenta que gera as imagens de docs/mapa (tools/mapa).
// vista = { cx, cz (centro, metros), s (pixels do canvas por metro), w, h (pixels do canvas), dpr (pixels do canvas por px de tela) }
// D = prepararDesenho(map, chao, natureza, praca); op = { revisao, numeros, zonas (resultado de detectarZonas), num (numerarPredios),
//      jogador: {x, z, yaw}, zumbis: [{x, z}], marcadores: [...], todosNumeros (imagem grande: número em todo prédio) }

export const COR_ZONA = { mato: [52, 140, 60], gramado: [130, 190, 70], terra: [196, 140, 70], pavimento: [120, 120, 150] };
export const NOME_TIPO = { mato: 'Mato', gramado: 'Gramado', terra: 'Terra / baldio', pavimento: 'Pavimento vazio' };
export const ICONES_MARCA = ['base', 'comida', 'perigo', 'estrela', 'bandeira'];
export const CORES_MARCA = ['#e8b923', '#d4483b', '#4fb0c6', '#6cc04a', '#b48ce0', '#f2f2f2'];

const VIAS_GRANDES = new Set(['primary', 'primary_li', 'trunk', 'motorway', 'motorway_l', 'secondary', 'secondary_']);

export function prepararDesenho(map, chao, natureza, praca) {
  const B = map.buildings, n = B.length, cx = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of B[i].p) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; } cx.set([x0, z0, x1, z1], i * 4); }
  const W = map.size[0], H = map.size[1];
  // fundo: a grade de 2 m do chão vira uma imagem pequena (verde = gramado/mato, bege = terra/baldio, cinza-claro = resto)
  let fundo = null;
  if (chao && typeof document !== 'undefined') {
    fundo = document.createElement('canvas'); fundo.width = chao.nx; fundo.height = chao.nz;
    const g = fundo.getContext('2d'), im = g.createImageData(chao.nx, chao.nz), d = im.data;
    const C = [[233, 229, 220], [205, 222, 178], [226, 216, 190], [186, 210, 160], [222, 210, 184], [186, 210, 160]];
    for (let k = 0; k < chao.a.length; k++) { const c = C[chao.a[k]] || C[0]; d[k * 4] = c[0]; d[k * 4 + 1] = c[1]; d[k * 4 + 2] = c[2]; d[k * 4 + 3] = 255; }
    g.putImageData(im, 0, 0);
  }
  return { map, W, H, caixas: cx, fundo, chao, rios: (natureza && natureza.rios) || [], praca: (praca && praca.piso) || [], nomes: Object.entries(map.names || {}) };
}

export function desenharMapa(g, v, D, op = {}) {
  const { cx, cz, s, w, h } = v, dpr = v.dpr || 1, X = (x) => (x - cx) * s + w / 2, Z = (z) => (z - cz) * s + h / 2;
  const x0 = cx - w / 2 / s, x1 = cx + w / 2 / s, z0 = cz - h / 2 / s, z1 = cz + h / 2 / s;
  g.save();
  g.fillStyle = '#e9e5dc'; g.fillRect(0, 0, w, h);
  if (D.fundo) { g.imageSmoothingEnabled = s < D.chao.p * 2; g.drawImage(D.fundo, X(-D.W / 2), Z(-D.H / 2), D.W * s, D.H * s); g.imageSmoothingEnabled = true; }
  // fora do recorte do mapa: cinza
  g.fillStyle = '#9a978f';
  const L = X(-D.W / 2), R = X(D.W / 2), T = Z(-D.H / 2), Bt = Z(D.H / 2);
  if (L > 0) g.fillRect(0, 0, L, h); if (R < w) g.fillRect(R, 0, w - R, h); if (T > 0) g.fillRect(0, 0, w, T); if (Bt < h) g.fillRect(0, Bt, w, h - Bt);
  const caminho = (pts) => { g.beginPath(); for (let k = 0; k < pts.length; k++) { const p = pts[k]; k ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1])); } };
  const visivel = (pts, m) => { for (const p of pts) if (p[0] > x0 - m && p[0] < x1 + m && p[1] > z0 - m && p[1] < z1 + m) return true; return false; };
  // rios
  g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = '#8ec3e0';
  for (const r of D.rios) { if (!visivel(r.p, 60)) continue; g.lineWidth = Math.max(1.5 * dpr, r.w * s); caminho(r.p); g.stroke(); }
  // zonas (só no modo de revisão)
  const Zn = op.revisao && op.zonas ? op.zonas.zonas : null;
  if (Zn) for (const z of Zn) {
    const [a0, b0, a1, b1] = z.caixa; if (a1 < x0 || a0 > x1 || b1 < z0 || b0 > z1) continue;
    const c = COR_ZONA[z.tipo]; g.beginPath();
    for (const anel of z.aneis) { anel.forEach((p, k) => k ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.closePath(); }
    g.fillStyle = `rgba(${c[0]},${c[1]},${c[2]},.38)`; g.fill('evenodd');
    g.setLineDash([5 * dpr, 3 * dpr]); g.lineWidth = Math.max(1.2 * dpr, Math.min(2.5 * dpr, s * 0.5)); g.strokeStyle = `rgb(${c[0] * 0.6 | 0},${c[1] * 0.6 | 0},${c[2] * 0.6 | 0})`; g.stroke(); g.setLineDash([]);
  }
  // praça (piso)
  g.fillStyle = '#d6d0c4';
  for (const pi of D.praca) { if (!pi.p || !visivel(pi.p, 40)) continue; caminho(pi.p); g.closePath(); g.fill(); }
  // ruas: borda + leito (vias grandes em amarelo-claro)
  const ruas = D.map.roads.filter(r => visivel(r[2], 30));
  g.strokeStyle = '#b8b0a0';
  for (const r of ruas) { g.lineWidth = Math.max(2.5 * dpr, (r[1] + 1.6) * s); caminho(r[2]); g.stroke(); }
  for (const r of ruas) { g.strokeStyle = VIAS_GRANDES.has(r[0]) ? '#f7dc95' : '#ffffff'; g.lineWidth = Math.max(1.5 * dpr, r[1] * s); caminho(r[2]); g.stroke(); }
  // prédios
  const B = D.map.buildings, cxs = D.caixas, numeros = op.revisao && op.numeros && op.num;
  g.lineWidth = op.revisao ? Math.max(1, 0.9 * dpr) : Math.max(1, 0.6 * dpr); g.lineJoin = 'miter';
  for (let i = 0; i < B.length; i++) {
    if (cxs[i * 4 + 2] < x0 || cxs[i * 4] > x1 || cxs[i * 4 + 3] < z0 || cxs[i * 4 + 1] > z1) continue;
    const k = B[i].k; g.fillStyle = k === 'house' ? '#cdbfaa' : k === 'church' || k === 'chapel' || k === 'school' || k === 'public' ? '#c3b2b8' : '#bfb7a6';
    caminho(B[i].p); g.closePath(); g.fill(); g.strokeStyle = op.revisao ? '#5f5446' : '#958a77'; g.stroke();
  }
  // nomes das ruas (aproximados ao ponto do map.json), só perto
  const txt = (t, x, y, px, cor, borda, peso = 600) => { g.font = `${peso} ${Math.round(px)}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`; g.lineWidth = Math.max(2, px * 0.28); g.strokeStyle = borda; g.strokeText(t, x, y); g.fillStyle = cor; g.fillText(t, x, y); };
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
  if (!numeros && s >= 1.1 * dpr) for (const [nome, p] of D.nomes) { if (p[0] < x0 || p[0] > x1 || p[1] < z0 || p[1] > z1) continue; txt(nome, X(p[0]), Z(p[1]), 11 * dpr, '#5a5347', 'rgba(255,255,255,.85)'); }
  // números dos prédios (revisão): onde cabem (ou todos, na imagem grande)
  if (numeros) {
    const N = op.num.num, cen = op.num.cen, fs = op.fonteNum || 10 * dpr;
    g.font = `700 ${Math.round(fs)}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`;
    for (let i = 0; i < B.length; i++) {
      const ax = cen[i * 3], az = cen[i * 3 + 1]; if (ax < x0 - 5 || ax > x1 + 5 || az < z0 - 5 || az > z1 + 5) continue;
      const lado = Math.min(cxs[i * 4 + 2] - cxs[i * 4], cxs[i * 4 + 3] - cxs[i * 4 + 1]) * s;
      if (!op.todosNumeros && lado < fs * 1.1) continue;
      txt(String(N[i]), X(ax), Z(az), fs, '#1a1712', 'rgba(255,255,255,.9)', 700);
    }
  }
  if (Zn) for (const z of Zn) { if (z.cx < x0 - 20 || z.cx > x1 + 20 || z.cz < z0 - 20 || z.cz > z1 + 20) continue; const c = COR_ZONA[z.tipo];
    txt(z.id, X(z.cx), Z(z.cz), (op.fonteZona || 13 * dpr), '#fff', `rgb(${c[0] * 0.45 | 0},${c[1] * 0.45 | 0},${c[2] * 0.45 | 0})`, 700); }
  // zumbis por perto (pontos vermelhos, como o minimapa)
  if (op.zumbis) { g.fillStyle = '#d23a2e'; for (const z of op.zumbis) { if (z.x < x0 || z.x > x1 || z.z < z0 || z.z > z1) continue; g.beginPath(); g.arc(X(z.x), Z(z.z), 2.6 * dpr, 0, 6.283); g.fill(); } }
  // marcadores do jogador
  if (op.marcadores) for (const m of op.marcadores) { if (m.x < x0 - 30 || m.x > x1 + 30 || m.z < z0 - 30 || m.z > z1 + 30) continue; desenharMarca(g, X(m.x), Z(m.z), m, dpr, op.marcaSel === m.id); }
  // jogador: seta com a direção (norte para cima)
  if (op.jogador) {
    const j = op.jogador; g.save(); g.translate(X(j.x), Z(j.z)); g.rotate(-j.yaw);
    g.fillStyle = 'rgba(232,185,35,.18)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 34 * dpr, -Math.PI / 2 - 0.55, -Math.PI / 2 + 0.55); g.closePath(); g.fill();
    g.fillStyle = '#e8b923'; g.strokeStyle = '#1a1712'; g.lineWidth = 1.6 * dpr; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(0, -11 * dpr); g.lineTo(-7.5 * dpr, 8 * dpr); g.lineTo(0, 4 * dpr); g.lineTo(7.5 * dpr, 8 * dpr); g.closePath(); g.fill(); g.stroke();
    g.restore();
  }
  g.restore();
}

// marcador: alfinete redondo com a cor e um desenho simples; nome embaixo (texto do jogador vai só como texto de canvas)
export function desenharMarca(g, x, y, m, dpr = 1, sel = false) {
  const r = 9 * dpr; g.save(); g.translate(x, y);
  g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 1.5 * dpr, r * 0.55, r * 0.25, 0, 0, 6.283); g.fill();
  g.fillStyle = m.cor; g.strokeStyle = sel ? '#fff' : '#1a1712'; g.lineWidth = (sel ? 2.4 : 1.5) * dpr;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(-r * 0.62, -r * 1.25); g.arc(0, -r * 1.7, r, Math.PI * 0.8, Math.PI * 0.2); g.closePath(); g.fill(); g.stroke();
  g.translate(0, -r * 1.7); g.fillStyle = '#1a1712'; g.strokeStyle = '#1a1712'; g.lineWidth = 1.4 * dpr; const q = r * 0.5;
  desenharGlifo(g, m.ic, q);
  g.restore();
  if (m.nome) { g.font = `600 ${Math.round(11 * dpr)}px "Barlow Condensed","Arial Narrow",system-ui,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'top'; g.lineWidth = 3 * dpr; g.strokeStyle = 'rgba(255,255,255,.9)'; g.strokeText(m.nome, x, y + 3 * dpr); g.fillStyle = '#1a1712'; g.fillText(m.nome, x, y + 3 * dpr); }
}
export function desenharGlifo(g, ic, q) {
  g.beginPath();
  if (ic === 'base') { g.moveTo(-q, 0); g.lineTo(0, -q); g.lineTo(q, 0); g.lineTo(q * 0.7, 0); g.lineTo(q * 0.7, q); g.lineTo(-q * 0.7, q); g.lineTo(-q * 0.7, 0); g.closePath(); g.fill(); }
  else if (ic === 'comida') { g.arc(0, q * 0.15, q * 0.8, 0, 6.283); g.fill(); g.fillRect(-q * 0.1, -q * 1.05, q * 0.2, q * 0.5); }
  else if (ic === 'perigo') { g.moveTo(0, -q); g.lineTo(q, q * 0.8); g.lineTo(-q, q * 0.8); g.closePath(); g.fill(); }
  else if (ic === 'estrela') { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? q * 0.45 : q * 1.05; k ? g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); } g.closePath(); g.fill(); }
  else { g.fillRect(-q * 0.75, -q, q * 0.22, q * 2); g.moveTo(-q * 0.55, -q); g.lineTo(q * 0.9, -q * 0.5); g.lineTo(-q * 0.55, 0); g.closePath(); g.fill(); }
}
