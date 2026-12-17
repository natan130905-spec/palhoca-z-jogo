// Apocalipse v1 (2026-12-14) — camada de decoração "cidade abandonada" por cima do mundo, sem mexer nele.
// Ruas: carros largados/queimados/batidos (porta aberta, pneu murcho), entulho, sacos de lixo, papel, pneus, poste caído com fio,
// rachaduras e buracos com mato, manchas (óleo, queimado, sangue seco discreto), barricadas (carro, sacos de areia, tábuas), viaturas
// genéricas SEM marca/escrita. Prédios: janela quebrada (às vezes tapada com tábuas), fuligem, escorrido/umidade/musgo, tinta
// descascada, buraco (só desenho), pichação sem marca e sem ofensa (SOCORRO, AJUDA, X, seta), portão caído. Natureza: capim alto
// na calçada, mato nas rachaduras, trepadeira, folhas secas; terrenos baldios com mato e entulho (sem praça/banco: decisão pendente).
//
// Regras: tudo DETERMINÍSTICO pela posição/id (hash; nada de Math.random), gerado aos poucos por setor (48 m) perto do jogador
// e desenhado só perto. Nada de map.json/ground.jpg/dia-noite/zumbis/destruição/setores/LOD mudado: só lê o mundo.
// Desenho (mesmo número de chamadas em qualquer lugar):
//   manchas  1 InstancedMesh: quadro com mistura MULTIPLICATIVA (decalque de chão e parede; independe de ordem; não passa pela
//            luz nem pela gradação: escurece o que já foi desenhado). Some suave no fim do raio.
//   planos   1 InstancedMesh: quadros recortados (alphaTest) iluminados: capim, mato, trepadeira, papel, folhas, cacos, lixo miúdo
//   caixas / cilindros / blocos / carros: 4 InstancedMesh com o MESMO material e o mesmo atlas (tábuas, sacos, entulho, pneus, tambores,
//            poste, carcaças). Atlas de canvas desenhado na abertura (768² no Leve, 1024² no Médio/Alto), sem arquivo de terceiros.
// Colisão: só carcaças e barricadas (caixas no Rapier, corpo fixo próprio, a ≤ 62 m do jogador, dono 'landmark' = indestrutível,
// para a bala e o golpe). Toda barricada/engavetamento deixa passagem: o lado oposto da rua (≥ 2,6 m de asfalto) e a calçada.
// Nada sólido na frente de porta (faixa de 2,2 m × 2,4 m), na praça (piso da praça), no ponto de ônibus nem no início.
// Modo: ?apoc=0 desliga (nada é criado); ?apoc=tudo cobre o mapa todo; padrão = AMOSTRA (praça + 3 ruas) até a aprovação.
import * as THREE from 'three';
import { encadearShader } from './shaderutil.js';
import { geoCarroUnico } from './carro_base.js';
import { lerGLB, base64ParaBuffer } from './cidade_p1.js';
import { desvanecer, marcarDesv } from './desvanecer.js'; // streaming-v1

export const CELULA = 48;
const SW = 2.4, CURB = 0.15; // iguais a roads.js
const NO_WALK = new Set(['motorway', 'trunk', 'motorway_l', 'trunk_link', 'service', 'track', 'pedestrian']);
const Y_RUA = { motorway: 0.06, trunk: 0.06, primary: 0.055, secondary: 0.05, tertiary: 0.045 };
const PRINCIPAL = new Set(['primary', 'secondary', 'trunk', 'primary_li', 'secondary_', 'tertiary']);
// raios de desenho [Leve, Médio, Alto] por classe: 0 grande (carcaça, barricada), 1 médio (entulho, tábuas), 2 pequeno (decalque, capim)
const RAIO = [[90, 100, 140], [65, 70, 85], [48, 55, 65]]; // raio de desenho por classe (0 carros/barricadas, 1 médios, 2 miúdos) × qualidade
// streaming-v1: o que entra no raio aparece em PONTILHADO (sólidos/carcaças) ou crescendo/clareando (planos/decalques) numa faixa que
// termina DESVIO m antes do raio, medida pela câmera — o conjunto desenhado é refeito a cada 5 m, então quem entra no conjunto ainda
// está invisível. O raio de seleção ganha DESVIO para o alcance visível continuar o de antes. Geração à frente: fila até R0 + GER_EXTRA,
// mais na direção do movimento, e fatia maior quando um setor ainda não gerado chega perto.
const DESVIO = 5.5, FAIXA_SOL = 10, GER_EXTRA = 70;
const RAIO_SEL = (c, L) => RAIO[c][L] + DESVIO;
const CAP = { manchas: [2800, 4200, 5600], planos: [4200, 6500, 9000], caixas: [2000, 3200, 4400], cil: [400, 650, 900], blocos: [2600, 4200, 5800], carros: [80, 120, 160], poeira: [700, 1100, 1500] };
const DENS = [0.75, 1, 1.15]; // densidade dos miúdos (planos/manchas/blocos soltos) por qualidade
const R_COL = 62, R_COL_SAI = 70;
// o asfalto tem cor × 1,9 (materials.js): a poeira precisa do mesmo ganho para não sumir nele
const COR_POEIRA = [2.2, 2.05, 1.8];

// ------------------------------------------------------------------ sorteio determinístico
export const hu = (...k) => { let n = 0x2545f491; for (const v of k) { n = Math.imul(n ^ (Math.round(v * 16) | 0), 0x85ebca6b); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; } return (n >>> 0) / 4294967296; };
function rnd(seed) { let s = (Math.floor(seed * 4294967296) >>> 0) || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

// streaming-v1: arquivos das carcaças do Meshy (textura + 2 modelos). main.js chama na montagem da cidade (antes do mundo existir):
// com eles prontos, as carcaças entram já no 1º quadro — antes trocavam o carro procedural pelo modelo à vista (~1 s depois, a 48 m).
const _carc = {};
export function baixarCarcacas(L) {
  const suf = L === 0 ? '_leve' : '', base = 'models/carros/';
  if (!_carc[suf]) _carc[suf] = Promise.all([
    new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = `tex/carros/carcacas${suf}.webp`; }),
    ...['a', 'b'].map(k => fetch(`${base}carcaca_${k}${suf}.glb.txt`).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); })),
  ]).then(([img, a, b]) => ({ img, txt: { a, b } }));
  _carc[suf].catch(() => { delete _carc[suf]; });
  return _carc[suf];
}
export function modoApocalipse() {
  try { const q = new URLSearchParams(location.search).get('apoc'); if (q === '0') return null; if (q === 'tudo') return 'tudo'; } catch (e) {}
  return 'amostra';
}

// ------------------------------------------------------------------ amostra: praça + 3 ruas de tipos diferentes (para aprovação)
const PRACA_C = [176, -2], R_PRACA = 115, R_AMOSTRA = 330;
// 148 Av. Barão do Rio Branco (principal/centro: engavetamento), 15 Rua José Maria da Luz (comercial: saque/barricada),
// 53 Servidão Belarmino Antônio da Silva (residencial: abandono/mato)
export const RUAS_AMOSTRA = [148, 15, 53];

// ------------------------------------------------------------------ atlas 8 × 8 (canvas)
const CEL = {
  // decalques multiplicativos (fundo branco = não muda nada)
  oleo: 0, queimado: 1, sangue: 2, rachadura: 3, buraco: 4, pneuMarca: 5, sujeira: 6, musgo: 7,
  fuligem: 8, escorrido: 9, umidade: 10, descascado: 11, vidroQuebrado: 12, buracoParede: 13, grafX: 14, grafSeta: 15,
  grafSocorro: [16, 2], grafAjuda: [18, 2], grafCirculo: 20, grafContagem: 21, queimadoParede: 22, rachaParede: 23,
  // planos recortados (fundo transparente)
  capimAlto: 24, mato: 25, papel: 26, folhas: 27, cacos: 28, lixo: 29, trepadeira: [30, 1, 2], trepadeira2: [31, 1, 2],
  capimSeco: 32, erva: 33,
  // poeira/areia (transparência suave, camada 'poeira': clareia o asfalto escuro, o que o decalque multiplicativo não consegue)
  poeira: 34, areia: 35,
  // sólidos (opacos)
  madeira: 40, compensado: 41, sacoAreia: 42, entulho: 43, tijolo: 44, ferrugem: 45, pneu: 46, sacoLixo: 47,
  tambor: 48, poste: 49, carroQueimado: 50, carroSujo: 51, carroPolicia: 52, carroAmbulancia: 53, cano: 54, lona: 55,
  carroFerrugem: 56,
  // rodada 2 (mais destruída)
  poca: 36, arrasto: 37, janelaQuebrada: 38, portaArrombada: 39, portaoAmassado: 57, placaCaida: 58, fumaca: 59, cantoDesabado: 60, cacamba: 61, onibus: 62,
};
export const celUV = (nome, S) => {
  const c = CEL[nome], [i, w, h] = Array.isArray(c) ? [c[0], c[1], c[2] || 1] : [c, 1, 1];
  const col = i % 8, lin = Math.floor(i / 8), m = 3 / S;
  return [col / 8 + m, 1 - (lin + h) / 8 + m, w / 8 - 2 * m, h / 8 - 2 * m];
};

export function desenhaAtlas(S) {
  const cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'), C = S / 8, R = rnd(0.37);
  const caixa = (n) => { const c = CEL[n], [i, w, h] = Array.isArray(c) ? [c[0], c[1], c[2] || 1] : [c, 1, 1]; return [(i % 8) * C, Math.floor(i / 8) * C, w * C, h * C]; };
  const clip = (n, f) => { const [x, y, w, h] = caixa(n); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); f(w, h); g.restore(); };
  const branco = (n) => clip(n, (w, h) => { g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); });
  const mancha = (cx, cy, r, cor, a, n = 18, irr = 0.35) => { // borrão irregular
    g.fillStyle = cor; g.globalAlpha = a; g.beginPath();
    for (let k = 0; k <= n; k++) { const an = k / n * Math.PI * 2, rr = r * (1 - irr / 2 + R() * irr); const x = cx + Math.cos(an) * rr, y = cy + Math.sin(an) * rr; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fill(); g.globalAlpha = 1;
  };
  const radial = (cx, cy, r, rgb, a0) => { const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r); gr.addColorStop(0, `rgba(${rgb},${a0})`); gr.addColorStop(1, `rgba(${rgb},0)`); g.fillStyle = gr; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); };
  const linhaQuebrada = (x, y, ang, L, lw, cor, galhos) => {
    g.strokeStyle = cor; g.lineWidth = lw; g.lineCap = 'round'; g.beginPath(); g.moveTo(x, y);
    let a = ang, px = x, py = y; const nS = 7;
    for (let k = 0; k < nS; k++) { a += (R() - 0.5) * 0.9; px += Math.cos(a) * L / nS; py += Math.sin(a) * L / nS; g.lineTo(px, py);
      if (galhos && R() < 0.3) { g.stroke(); linhaQuebrada(px, py, a + (R() < 0.5 ? 1 : -1) * (0.6 + R() * 0.6), L * 0.35, lw * 0.6, cor, false); g.strokeStyle = cor; g.lineWidth = lw; g.beginPath(); g.moveTo(px, py); } }
    g.stroke();
  };
  // ---------------- decalques de chão
  branco('oleo'); clip('oleo', (w) => { for (let k = 0; k < 5; k++) mancha(w * (0.35 + R() * 0.3), w * (0.35 + R() * 0.3), w * (0.12 + R() * 0.18), '#3a3c44', 0.35); mancha(w / 2, w / 2, w * 0.2, '#2a2b30', 0.45); });
  branco('queimado'); clip('queimado', (w) => { radial(w / 2, w / 2, w * 0.48, '25,20,16', 0.95); for (let k = 0; k < 14; k++) radial(w * (0.2 + R() * 0.6), w * (0.2 + R() * 0.6), w * (0.05 + R() * 0.12), '10,8,6', 0.7); });
  branco('sangue'); clip('sangue', (w) => { mancha(w * 0.45, w * 0.5, w * 0.16, '#8a4a42', 0.55, 22, 0.6);
    for (let k = 0; k < 22; k++) mancha(w * (0.2 + R() * 0.6), w * (0.25 + R() * 0.5), w * (0.01 + R() * 0.035), '#7a3a32', 0.6, 8, 0.4);
    g.strokeStyle = 'rgba(122,60,52,0.35)'; g.lineWidth = w * 0.05; g.beginPath(); g.moveTo(w * 0.5, w * 0.52); g.quadraticCurveTo(w * 0.68, w * 0.6, w * 0.82, w * 0.75); g.stroke(); });
  branco('rachadura'); clip('rachadura', (w) => { for (let k = 0; k < 3; k++) linhaQuebrada(w * (0.1 + R() * 0.2), w * (0.3 + R() * 0.4), (R() - 0.5) * 0.8, w * 0.8, Math.max(1.2, w * 0.018), 'rgba(40,38,36,0.85)', true); });
  branco('buraco'); clip('buraco', (w) => { mancha(w / 2, w / 2, w * 0.36, '#9a958c', 0.5, 20, 0.4); mancha(w / 2, w / 2, w * 0.3, '#3c3a36', 0.9, 20, 0.45); mancha(w * 0.52, w * 0.5, w * 0.18, '#1e1d1b', 0.9, 14, 0.5);
    for (let k = 0; k < 4; k++) linhaQuebrada(w / 2 + (R() - 0.5) * w * 0.3, w / 2 + (R() - 0.5) * w * 0.3, R() * 6.28, w * 0.35, Math.max(1, w * 0.012), 'rgba(40,38,36,0.8)', false); });
  branco('pneuMarca'); clip('pneuMarca', (w) => { for (const x of [0.3, 0.7]) { const gr = g.createLinearGradient(0, 0, 0, w); gr.addColorStop(0, 'rgba(30,30,30,0)'); gr.addColorStop(0.25, 'rgba(30,30,30,0.55)'); gr.addColorStop(0.85, 'rgba(30,30,30,0.5)'); gr.addColorStop(1, 'rgba(30,30,30,0)'); g.fillStyle = gr; g.fillRect(w * (x - 0.07), 0, w * 0.14, w); } });
  branco('sujeira'); clip('sujeira', (w) => { for (let k = 0; k < 26; k++) mancha(w * (0.15 + R() * 0.7), w * (0.15 + R() * 0.7), w * (0.04 + R() * 0.12), R() < 0.5 ? '#9a8a6c' : '#8a8070', 0.28); });
  branco('musgo'); clip('musgo', (w) => { for (let k = 0; k < 30; k++) mancha(w * (0.15 + R() * 0.7), w * (0.2 + R() * 0.7), w * (0.03 + R() * 0.1), R() < 0.6 ? '#6f8a4a' : '#4f6a36', 0.5); });
  // ---------------- decalques de parede (embaixo da célula = parte de baixo da parede/janela)
  branco('fuligem'); clip('fuligem', (w, h) => { // fumaça saindo da janela, sobe e abre
    for (let k = 0; k < 40; k++) { const t = R(), y = h * (1 - t * 0.95), x = w * (0.5 + (R() - 0.5) * (0.25 + t * 0.6)); radial(x, y, w * (0.08 + t * 0.14), '20,18,16', 0.45 * (1 - t * 0.7)); } });
  branco('escorrido'); clip('escorrido', (w, h) => { for (let k = 0; k < 22; k++) { const x = w * (0.08 + R() * 0.84), L = h * (0.25 + R() * 0.7), gr = g.createLinearGradient(0, 0, 0, L);
    gr.addColorStop(0, 'rgba(70,64,52,0.55)'); gr.addColorStop(1, 'rgba(70,64,52,0)'); g.fillStyle = gr; g.fillRect(x, 0, w * (0.01 + R() * 0.035), L); } });
  branco('umidade'); clip('umidade', (w, h) => { for (let k = 0; k < 30; k++) { const x = w * R(), r = w * (0.08 + R() * 0.15), y = h - r * (0.2 + R() * 1.5); mancha(x, y, r, R() < 0.5 ? '#7a7a58' : '#6a6a50', 0.32, 16, 0.5); }
    const gr = g.createLinearGradient(0, h * 0.55, 0, h); gr.addColorStop(0, 'rgba(90,90,64,0)'); gr.addColorStop(1, 'rgba(70,72,50,0.55)'); g.fillStyle = gr; g.fillRect(0, h * 0.55, w, h * 0.45); });
  branco('descascado'); clip('descascado', (w) => { for (let k = 0; k < 9; k++) { const x = w * (0.2 + R() * 0.6), y = w * (0.2 + R() * 0.6), r = w * (0.05 + R() * 0.12), tij = R() < 0.55;
    mancha(x, y, r * 1.15, '#8a8478', 0.5, 14, 0.6); mancha(x, y, r, tij ? '#b2765a' : '#a8a49a', 0.85, 14, 0.6);
    if (tij) { g.strokeStyle = 'rgba(120,96,80,0.5)'; g.lineWidth = 1; for (let yy = y - r; yy < y + r; yy += w * 0.03) { g.beginPath(); g.moveTo(x - r * 0.8, yy); g.lineTo(x + r * 0.8, yy); g.stroke(); } } } });
  branco('vidroQuebrado'); clip('vidroQuebrado', (w, h) => { const cx = w * (0.35 + R() * 0.3), cy = h * (0.35 + R() * 0.3);
    for (let k = 0; k < 4; k++) mancha(cx + (R() - 0.5) * w * 0.3, cy + (R() - 0.5) * h * 0.3, w * (0.06 + R() * 0.1), '#1a1c20', 0.85, 7, 0.9);
    for (let k = 0; k < 14; k++) linhaQuebrada(cx, cy, k / 14 * 6.28, w * 0.6, Math.max(1, w * 0.01), 'rgba(60,64,70,0.9)', false);
    g.strokeStyle = 'rgba(70,74,80,0.7)'; g.lineWidth = Math.max(1, w * 0.008); for (const r of [0.12, 0.25]) { g.beginPath(); for (let k = 0; k <= 12; k++) { const a = k / 12 * 6.28, rr = w * r * (0.8 + R() * 0.4); k ? g.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr) : g.moveTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } g.stroke(); } });
  branco('buracoParede'); clip('buracoParede', (w) => { mancha(w / 2, w / 2, w * 0.36, '#8a857c', 0.6, 16, 0.5); mancha(w / 2, w / 2, w * 0.3, '#b07a62', 0.7, 16, 0.5); mancha(w / 2, w * 0.52, w * 0.22, '#141414', 0.95, 14, 0.6);
    for (let k = 0; k < 6; k++) linhaQuebrada(w / 2, w / 2, R() * 6.28, w * 0.45, Math.max(1, w * 0.012), 'rgba(50,48,46,0.8)', false); });
  const spray = (n, cor, f) => { branco(n); clip(n, (w, h) => { g.strokeStyle = cor; g.fillStyle = cor; g.lineCap = 'round'; g.lineJoin = 'round'; f(w, h);
    for (let k = 0; k < 10; k++) { const x = w * (0.15 + R() * 0.7), y = h * (0.35 + R() * 0.3), L = h * (0.06 + R() * 0.18); g.lineWidth = Math.max(1, w * 0.006); g.globalAlpha = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + L); g.stroke(); g.globalAlpha = 1; } }); };
  spray('grafX', '#8a1a1a', (w) => { g.lineWidth = w * 0.07; g.beginPath(); g.moveTo(w * 0.22, w * 0.2); g.lineTo(w * 0.78, w * 0.8); g.moveTo(w * 0.78, w * 0.2); g.lineTo(w * 0.22, w * 0.8); g.stroke(); });
  spray('grafSeta', '#222', (w) => { g.lineWidth = w * 0.06; g.beginPath(); g.moveTo(w * 0.15, w * 0.5); g.lineTo(w * 0.8, w * 0.5); g.moveTo(w * 0.6, w * 0.3); g.lineTo(w * 0.82, w * 0.5); g.lineTo(w * 0.6, w * 0.7); g.stroke(); });
  const texto = (n, t, cor) => spray(n, cor, (w, h) => { g.font = `bold ${Math.round(h * 0.42)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.save(); g.translate(w / 2, h / 2); g.rotate(-0.06); g.fillText(t, 0, 0, w * 0.9); g.restore(); });
  texto('grafSocorro', 'SOCORRO', '#9a1c1c'); texto('grafAjuda', 'AJUDA', '#1e1e1e');
  spray('grafCirculo', '#1e1e1e', (w) => { g.lineWidth = w * 0.05; g.beginPath(); g.arc(w / 2, w / 2, w * 0.3, 0, 6.28); g.stroke(); g.beginPath(); g.moveTo(w * 0.3, w * 0.3); g.lineTo(w * 0.7, w * 0.7); g.moveTo(w * 0.7, w * 0.3); g.lineTo(w * 0.3, w * 0.7); g.stroke(); });
  spray('grafContagem', '#2a2a2a', (w) => { g.lineWidth = w * 0.045; for (let k = 0; k < 4; k++) { g.beginPath(); g.moveTo(w * (0.25 + k * 0.13), w * 0.3); g.lineTo(w * (0.25 + k * 0.13), w * 0.7); g.stroke(); } g.beginPath(); g.moveTo(w * 0.18, w * 0.62); g.lineTo(w * 0.8, w * 0.38); g.stroke(); });
  branco('queimadoParede'); clip('queimadoParede', (w, h) => { for (let k = 0; k < 60; k++) { const t = R(), y = h * (1 - t), x = w * (0.5 + (R() - 0.5) * (0.5 + t * 0.5)); radial(x, y, w * (0.1 + t * 0.15), '16,14,12', 0.55 * (1 - t * 0.6)); } });
  branco('rachaParede'); clip('rachaParede', (w) => { for (let k = 0; k < 2; k++) linhaQuebrada(w * (0.1 + R() * 0.3), w * (0.1 + R() * 0.2), 0.9 + (R() - 0.5) * 0.6, w * 0.95, Math.max(1.2, w * 0.014), 'rgba(50,48,46,0.85)', true); });
  // ---------------- planos recortados
  const lamina = (n, seed, nl, h0, cor, folhas) => clip(n, (w, h) => { const r = rnd(seed), bx = w / 2, by = h - 1;
    for (let k = 0; k < nl; k++) { const a = (r() - 0.5) * 1.2, L = h * (h0 + r() * (0.97 - h0)), ex = bx + Math.sin(a) * L * 0.7 + (r() - 0.5) * w * 0.25, ey = by - Math.cos(a) * L;
      g.strokeStyle = cor(r); g.lineWidth = Math.max(1, w * (0.012 + r() * 0.014)); g.beginPath(); g.moveTo(bx + (r() - 0.5) * w * 0.3, by); g.quadraticCurveTo(bx + (ex - bx) * 0.3, by - L * 0.6, ex, ey); g.stroke();
      if (folhas && r() < 0.5) { g.fillStyle = cor(r); g.beginPath(); g.ellipse(ex, ey, w * 0.035, w * 0.018, a, 0, 6.28); g.fill(); } } });
  lamina('capimAlto', 0.11, Math.round(C * 0.55), 0.45, (r) => `hsl(${78 + r() * 30},${34 + r() * 12}%,${22 + r() * 20}%)`, false);
  lamina('mato', 0.23, Math.round(C * 0.35), 0.3, (r) => `hsl(${90 + r() * 25},40%,${20 + r() * 16}%)`, true);
  lamina('capimSeco', 0.31, Math.round(C * 0.5), 0.4, (r) => r() < 0.6 ? `hsl(${44 + r() * 10},${30 + r() * 10}%,${44 + r() * 14}%)` : `hsl(${70 + r() * 20},30%,${30 + r() * 12}%)`, false);
  lamina('erva', 0.43, Math.round(C * 0.3), 0.25, (r) => `hsl(${95 + r() * 20},45%,${22 + r() * 14}%)`, true);
  // poeira: borrões suaves cor de terra com alfa; areia: faixa comprida (acúmulo no meio-fio)
  clip('poeira', (w) => { for (let k = 0; k < 34; k++) { const x = w * (0.18 + R() * 0.64), y = w * (0.18 + R() * 0.64); radial(x, y, w * (0.08 + R() * 0.16), R() < 0.5 ? '150,136,112' : '128,118,98', 0.5); } });
  clip('areia', (w) => { for (let k = 0; k < 40; k++) { const x = w * (0.3 + R() * 0.4), y = w * (0.08 + R() * 0.84); radial(x, y, w * (0.06 + R() * 0.12), R() < 0.6 ? '168,152,120' : '140,128,104', 0.55); } });
  clip('erva', (w, h) => { for (let k = 0; k < 5; k++) { g.fillStyle = k % 2 ? '#e8d84a' : '#f2f0e8'; g.beginPath(); g.arc(w * (0.25 + R() * 0.5), h * (0.15 + R() * 0.3), w * 0.025, 0, 6.28); g.fill(); } });
  clip('papel', (w) => { for (let k = 0; k < 5; k++) { g.save(); g.translate(w * (0.2 + R() * 0.6), w * (0.2 + R() * 0.6)); g.rotate(R() * 6.28); const pw = w * (0.18 + R() * 0.12), ph = pw * 1.35;
    g.fillStyle = R() < 0.3 ? '#d8d0b0' : '#e8e6e0'; g.fillRect(-pw / 2, -ph / 2, pw, ph); g.strokeStyle = 'rgba(90,90,100,0.45)'; g.lineWidth = 1; for (let y = -ph / 2 + ph * 0.15; y < ph / 2 - ph * 0.1; y += ph * 0.1) { g.beginPath(); g.moveTo(-pw * 0.38, y); g.lineTo(pw * (0.1 + R() * 0.28), y); g.stroke(); }
    g.fillStyle = 'rgba(120,100,70,0.25)'; g.fillRect(-pw / 2, ph * 0.1, pw, ph * 0.4); g.restore(); } });
  clip('folhas', (w) => { for (let k = 0; k < 60; k++) { g.save(); g.translate(w * (0.1 + R() * 0.8), w * (0.1 + R() * 0.8)); g.rotate(R() * 6.28); g.fillStyle = `hsl(${20 + R() * 30},${40 + R() * 25}%,${22 + R() * 22}%)`;
    g.beginPath(); g.ellipse(0, 0, w * (0.03 + R() * 0.025), w * 0.014, 0, 0, 6.28); g.fill(); g.restore(); } });
  clip('cacos', (w) => { for (let k = 0; k < 30; k++) { const x = w * (0.1 + R() * 0.8), y = w * (0.1 + R() * 0.8), s = w * (0.015 + R() * 0.04); g.fillStyle = `rgba(${170 + R() * 50},${200 + R() * 40},${210 + R() * 40},1)`;
    g.beginPath(); g.moveTo(x, y - s); g.lineTo(x + s * (0.5 + R()), y + s * R()); g.lineTo(x - s * R(), y + s); g.closePath(); g.fill(); } });
  clip('lixo', (w) => { for (let k = 0; k < 9; k++) { g.save(); g.translate(w * (0.15 + R() * 0.7), w * (0.15 + R() * 0.7)); g.rotate(R() * 6.28); const t = R();
    if (t < 0.4) { g.fillStyle = ['#b03030', '#3050a0', '#c0c0c0', '#3a8a3a'][Math.floor(R() * 4)]; g.fillRect(-w * 0.05, -w * 0.025, w * 0.1, w * 0.05); g.fillStyle = '#ddd'; g.fillRect(w * 0.04, -w * 0.025, w * 0.012, w * 0.05); }
    else if (t < 0.7) { g.fillStyle = '#b89a6a'; g.fillRect(-w * 0.07, -w * 0.05, w * 0.14, w * 0.1); g.strokeStyle = '#8a6a40'; g.strokeRect(-w * 0.07, -w * 0.05, w * 0.14, w * 0.1); }
    else { g.fillStyle = 'rgba(230,230,240,0.95)'; g.beginPath(); g.ellipse(0, 0, w * 0.06, w * 0.03, 0, 0, 6.28); g.fill(); } g.restore(); } });
  const vinha = (n, seed) => clip(n, (w, h) => { const r = rnd(seed);
    for (let k = 0; k < 7; k++) { let x = w * (0.1 + r() * 0.8), y = 0; g.strokeStyle = '#4a5a2a'; g.lineWidth = Math.max(1, w * 0.012); g.beginPath(); g.moveTo(x, y);
      const L = h * (0.4 + r() * 0.6); while (y < L) { y += h * 0.04; x += (r() - 0.5) * w * 0.06; g.lineTo(x, y); } g.stroke();
      for (let yy = 0; yy < L; yy += h * 0.025) { const xx = x + (r() - 0.5) * w * 0.12; g.fillStyle = `hsl(${85 + r() * 30},${38 + r() * 15}%,${16 + r() * 18}%)`; g.beginPath(); g.ellipse(xx + (r() - 0.5) * w * 0.15, yy, w * 0.04, w * 0.028, r() * 6, 0, 6.28); g.fill(); } } });
  vinha('trepadeira', 0.51); vinha('trepadeira2', 0.67);
  // ---------------- sólidos
  const ruido = (n, base, f) => clip(n, (w, h) => { g.fillStyle = base; g.fillRect(0, 0, w, h); if (f) f(w, h); });
  const pontos = (w, h, k, cores, r0, r1) => { for (let i = 0; i < k; i++) { g.fillStyle = cores[Math.floor(R() * cores.length)]; g.globalAlpha = 0.25 + R() * 0.5; g.fillRect(R() * w, R() * h, r0 + R() * (r1 - r0), r0 + R() * (r1 - r0)); } g.globalAlpha = 1; };
  ruido('madeira', '#7a6a58', (w, h) => { for (let y = 0; y < h; y += 1.5) { g.fillStyle = `rgba(${60 + R() * 40},${48 + R() * 30},${36 + R() * 20},0.35)`; g.fillRect(0, y, w, 1); } g.fillStyle = 'rgba(40,32,24,0.6)'; g.fillRect(0, 0, w, 2); g.fillRect(0, h - 2, w, 2); pontos(w, h, 40, ['#3a3028', '#9a8a70'], 1, 3); });
  ruido('compensado', '#b8a07a', (w, h) => { for (let y = 0; y < h; y += 3) { g.fillStyle = `rgba(150,120,80,${0.1 + R() * 0.2})`; g.fillRect(0, y, w, 1.5); } for (let k = 0; k < 6; k++) mancha(R() * w, R() * h, w * 0.12, '#6a5a44', 0.25); pontos(w, h, 30, ['#555'], 1, 2); });
  ruido('sacoAreia', '#a8946a', (w, h) => { g.strokeStyle = 'rgba(80,66,44,0.35)'; g.lineWidth = 1; for (let k = 0; k < w; k += 3) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k, h); g.stroke(); g.beginPath(); g.moveTo(0, k); g.lineTo(w, k); g.stroke(); } for (let k = 0; k < 5; k++) mancha(R() * w, R() * h, w * 0.15, '#7a6a4a', 0.3); });
  ruido('entulho', '#8c8a84', (w, h) => { pontos(w, h, 500, ['#6a6864', '#a8a6a0', '#5a5650', '#b0a898'], 1, 5); });
  ruido('tijolo', '#9a5a42', (w, h) => { pontos(w, h, 300, ['#7a4030', '#b0705a', '#c8c0b0', '#6a5048'], 1, 5); });
  ruido('ferrugem', '#5a4a3e', (w, h) => { for (let k = 0; k < 40; k++) mancha(R() * w, R() * h, w * (0.04 + R() * 0.12), R() < 0.5 ? '#8a4a24' : '#6a3a20', 0.5); pontos(w, h, 200, ['#3a2a20', '#a06030'], 1, 3); });
  ruido('pneu', '#1c1c1c', (w, h) => { g.strokeStyle = '#2c2c2c'; g.lineWidth = 2; for (let x = 0; x < w; x += 6) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 4, h); g.stroke(); } pontos(w, h, 60, ['#3a3836'], 1, 3); });
  ruido('sacoLixo', '#26282a', (w, h) => { for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(160,165,175,${0.15 + R() * 0.25})`; g.lineWidth = 1 + R() * 2; g.beginPath(); const x = R() * w, y = R() * h; g.moveTo(x, y); g.quadraticCurveTo(x + (R() - 0.5) * w * 0.4, y + (R() - 0.5) * h * 0.4, x + (R() - 0.5) * w * 0.6, y + (R() - 0.5) * h * 0.6); g.stroke(); } });
  ruido('tambor', '#4a5a6a', (w, h) => { for (const y of [0.2, 0.5, 0.8]) { g.fillStyle = 'rgba(30,30,30,0.5)'; g.fillRect(0, h * y, w, 3); } for (let k = 0; k < 25; k++) mancha(R() * w, R() * h, w * (0.03 + R() * 0.1), '#7a4a26', 0.55); });
  ruido('poste', '#9a9890', (w, h) => { pontos(w, h, 200, ['#7a7870', '#b0aea6'], 1, 3); g.fillStyle = 'rgba(60,60,55,0.4)'; g.fillRect(0, h * 0.85, w, h * 0.15); });
  ruido('cano', '#c8c6c0', (w, h) => { for (let k = 0; k < 10; k++) mancha(R() * w, R() * h, w * 0.1, '#8a8478', 0.3); });
  ruido('lona', '#2f5a8a', (w, h) => { for (let k = 0; k < 10; k++) mancha(R() * w, R() * h, w * 0.15, '#1f3a5a', 0.3); pontos(w, h, 80, ['#555'], 1, 3); });
  // carrocerias: 0–0,72 = pintura (embaixo = barro), 0,76–0,98 = vidro (escuro, trincado)
  const carro = (n, f) => clip(n, (w, h) => { f(w * 0.74, h);
    const gr = g.createLinearGradient(0, h * 0.6, 0, h); gr.addColorStop(0, 'rgba(90,76,58,0)'); gr.addColorStop(1, 'rgba(90,76,58,0.75)'); g.fillStyle = gr; g.fillRect(0, h * 0.6, w * 0.74, h * 0.4);
    for (let k = 0; k < 12; k++) mancha(R() * w * 0.74, R() * h, w * 0.06, 'rgba(70,60,48,1)', 0.18);
    g.fillStyle = '#16181c'; g.fillRect(w * 0.74, 0, w * 0.26, h); g.fillStyle = 'rgba(120,130,140,0.35)'; g.fillRect(w * 0.78, h * 0.1, w * 0.06, h * 0.8);
    for (let k = 0; k < 6; k++) linhaQuebrada(w * 0.87, h * 0.5, R() * 6.28, h * 0.4, 1, 'rgba(170,175,180,0.55)', false); });
  carro('carroQueimado', (w, h) => { g.fillStyle = '#26221e'; g.fillRect(0, 0, w, h); for (let k = 0; k < 30; k++) mancha(R() * w, R() * h, w * (0.05 + R() * 0.15), R() < 0.5 ? '#6a3a1e' : '#3a3632', 0.6); pontos(w, h, 150, ['#111', '#8a5a30'], 1, 3); });
  carro('carroSujo', (w, h) => { g.fillStyle = '#d8d6d0'; g.fillRect(0, 0, w, h); for (let k = 0; k < 14; k++) mancha(R() * w, R() * h, w * (0.04 + R() * 0.1), '#a89a84', 0.35); pontos(w, h, 60, ['#8a7a60'], 1, 3); });
  carro('carroFerrugem', (w, h) => { g.fillStyle = '#c4c0b6'; g.fillRect(0, 0, w, h); for (let k = 0; k < 26; k++) mancha(R() * w, h * (0.3 + R() * 0.7), w * (0.03 + R() * 0.12), R() < 0.5 ? '#8a4a24' : '#6a3a1e', 0.75, 14, 0.7);
    for (let k = 0; k < 18; k++) mancha(R() * w, R() * h, w * (0.04 + R() * 0.08), '#9a8c74', 0.4); pontos(w, h, 160, ['#5a3018', '#a0602c', '#7a7064'], 1, 3); });
  carro('carroPolicia', (w, h) => { g.fillStyle = '#e6e6e2'; g.fillRect(0, 0, w, h); g.fillStyle = '#1e2c4e'; g.fillRect(0, h * 0.42, w, h * 0.2); g.fillStyle = '#22252a'; g.fillRect(0, h * 0.75, w, h * 0.25); });
  carro('carroAmbulancia', (w, h) => { g.fillStyle = '#eeeeea'; g.fillRect(0, 0, w, h); g.fillStyle = '#b02a26'; g.fillRect(0, h * 0.45, w, h * 0.14); g.fillStyle = '#d07a20'; g.fillRect(0, h * 0.61, w, h * 0.04); });
  // ---------------- rodada 2
  branco('poca'); clip('poca', (w) => { mancha(w / 2, w / 2, w * 0.4, '#5a6068', 0.55, 24, 0.5); mancha(w * 0.48, w * 0.52, w * 0.3, '#3a4048', 0.6, 20, 0.5); radial(w * 0.4, w * 0.42, w * 0.12, '200,210,220', 0.0); });
  branco('arrasto'); clip('arrasto', (w, h) => { // rastro de arrasto (sangue seco, discreto): faixa comprida que afina, com respingos
    for (let k = 0; k < 3; k++) { const x0 = w * (0.42 + k * 0.08 + (R() - 0.5) * 0.04); g.strokeStyle = `rgba(110,46,40,${0.32 + R() * 0.15})`; g.lineCap = 'round';
      g.lineWidth = w * (0.05 + R() * 0.04); g.beginPath(); g.moveTo(x0, h * 0.95); g.bezierCurveTo(x0 + w * 0.08, h * 0.65, x0 - w * 0.08, h * 0.35, x0 + w * 0.03, h * 0.08); g.stroke(); }
    mancha(w * 0.5, h * 0.88, w * 0.14, '#7a3630', 0.5, 18, 0.6); for (let k = 0; k < 12; k++) mancha(w * (0.3 + R() * 0.4), h * (0.1 + R() * 0.8), w * 0.015, '#6a2e28', 0.5, 8, 0.4); });
  clip('janelaQuebrada', (w, h) => { // vão escuro com cacos pontudos presos na moldura (recortado: alphaTest)
    // r3: vão de cômodo escuro (cinza em degradê), não preto puro — à noite o preto puro virava buraco chapado
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3c3d40'); gr.addColorStop(0.55, '#2a2b2e'); gr.addColorStop(1, '#1f2023');
    g.fillStyle = gr; g.beginPath(); const n = 26, cx = w / 2, cy = h / 2;
    for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), rr = (k % 2 ? 0.2 + R() * 0.18 : 0.36 + R() * 0.1), rx = Math.min(0.48, rr / Math.max(Math.abs(ca), Math.abs(sa), 0.7));
      const x = cx + ca * w * rx, y = cy + sa * h * rx; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath(); g.fill(); g.fillStyle = '#1c1e22'; for (let k = 0; k < 6; k++) mancha(cx + (R() - 0.5) * w * 0.3, cy + (R() - 0.5) * h * 0.3, w * 0.06, '#34363b', 0.8, 6, 0.8);
    g.strokeStyle = 'rgba(150,165,175,0.85)'; g.lineWidth = Math.max(1, w * 0.008); for (let k = 0; k < 8; k++) { const a = R() * 6.28, r0 = 0.2 + R() * 0.15; g.beginPath(); g.moveTo(cx + Math.cos(a) * w * r0, cy + Math.sin(a) * h * r0); g.lineTo(cx + Math.cos(a + 0.2) * w * (r0 + 0.12), cy + Math.sin(a + 0.2) * h * (r0 + 0.12)); g.stroke(); } });
  branco('portaArrombada'); clip('portaArrombada', (w, h) => { // porta chutada: fenda escura, lascas, marca de bota, moldura suja
    g.fillStyle = 'rgba(20,18,16,0.92)'; g.beginPath(); g.moveTo(w * 0.62, 0); g.lineTo(w * 0.7, h * 0.3); g.lineTo(w * 0.6, h * 0.5); g.lineTo(w * 0.72, h * 0.75); g.lineTo(w * 0.66, h); g.lineTo(w * 0.98, h); g.lineTo(w * 0.98, 0); g.closePath(); g.fill();
    for (let k = 0; k < 8; k++) linhaQuebrada(w * 0.62, h * (0.2 + R() * 0.6), Math.PI + (R() - 0.5) * 1.4, w * 0.35, Math.max(1, w * 0.012), 'rgba(60,44,30,0.8)', false);
    mancha(w * 0.35, h * 0.55, w * 0.07, '#6a5a48', 0.6, 10, 0.5); mancha(w * 0.35, h * 0.47, w * 0.045, '#6a5a48', 0.6, 10, 0.5);
    for (let k = 0; k < 10; k++) mancha(R() * w, h * (0.6 + R() * 0.4), w * 0.08, '#8a7a64', 0.25); });
  branco('portaoAmassado'); clip('portaoAmassado', (w, h) => { // porta de enrolar torta e meio aberta: amassados, ferrugem, vão escuro embaixo
    const gap = h * (0.22 + R() * 0.2); g.fillStyle = 'rgba(14,14,14,0.95)'; g.beginPath(); g.moveTo(0, h); g.lineTo(0, h - gap * 0.6); for (let x = 0; x <= w; x += w / 8) g.lineTo(x, h - gap * (0.6 + R() * 0.5)); g.lineTo(w, h); g.closePath(); g.fill();
    for (let k = 0; k < 6; k++) radial(w * (0.15 + R() * 0.7), h * (0.2 + R() * 0.5), w * (0.08 + R() * 0.1), '40,36,30', 0.55);
    for (let k = 0; k < 20; k++) { const x = w * R(); const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(130,70,34,0)'); gr.addColorStop(1, 'rgba(130,70,34,0.5)'); g.fillStyle = gr; g.fillRect(x, h * 0.1, w * 0.012, h * 0.7); } });
  ruido('placaCaida', '#d8d2c4', (w, h) => { g.fillStyle = '#2a5a8a'; g.fillRect(0, h * 0.18, w, h * 0.3); g.fillStyle = '#c84a2a'; g.fillRect(0, h * 0.55, w, h * 0.12); // listras sem texto
    for (let k = 0; k < 16; k++) mancha(R() * w, R() * h, w * (0.04 + R() * 0.1), '#6a5a44', 0.35); for (let k = 0; k < 8; k++) linhaQuebrada(R() * w, R() * h, R() * 6.28, w * 0.3, 1, 'rgba(40,40,40,0.6)', false); });
  clip('fumaca', (w) => { for (let k = 0; k < 26; k++) { const x = w * (0.25 + R() * 0.5), y = w * (0.25 + R() * 0.5); radial(x, y, w * (0.12 + R() * 0.16), R() < 0.5 ? '60,58,56' : '42,40,40', 0.45); } });
  branco('cantoDesabado'); clip('cantoDesabado', (w, h) => { // pedaço de parede que caiu: vão escuro irregular, tijolo exposto em volta, rachaduras
    mancha(w * 0.62, h * 0.4, w * 0.45, '#9a6a52', 0.85, 22, 0.7); for (let y = 0; y < h; y += h * 0.05) { g.strokeStyle = 'rgba(80,56,44,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(w * 0.2, y); g.lineTo(w, y); g.stroke(); }
    mancha(w * 0.68, h * 0.38, w * 0.33, '#101010', 0.97, 18, 0.8); for (let k = 0; k < 6; k++) linhaQuebrada(w * 0.5, h * 0.5, R() * 6.28, w * 0.5, Math.max(1, w * 0.014), 'rgba(40,38,36,0.85)', true); });
  ruido('cacamba', '#3a5a3a', (w, h) => { for (let k = 0; k < 30; k++) mancha(R() * w, R() * h, w * (0.03 + R() * 0.1), R() < 0.6 ? '#7a4a24' : '#2a3a2a', 0.55); g.fillStyle = 'rgba(20,20,20,0.4)'; for (let x = 0; x < w; x += w / 6) g.fillRect(x, 0, 2, h); pontos(w, h, 150, ['#1a1a1a', '#8a5a30'], 1, 3); });
  ruido('onibus', '#c8c2b0', (w, h) => { g.fillStyle = '#5a7a5a'; g.fillRect(0, h * 0.62, w, h * 0.08); g.fillStyle = '#111317'; g.fillRect(0, h * 0.08, w, h * 0.3); // faixa de janelas (quebradas, escuras) no alto
    for (let x = 0; x < w; x += w / 7) { g.fillStyle = '#b8b2a0'; g.fillRect(x, h * 0.08, w * 0.02, h * 0.3); }
    for (let k = 0; k < 7; k++) linhaQuebrada(R() * w, h * 0.22, R() * 6.28, w * 0.1, 1, 'rgba(170,175,180,0.6)', false);
    const gr = g.createLinearGradient(0, h * 0.6, 0, h); gr.addColorStop(0, 'rgba(90,76,58,0)'); gr.addColorStop(1, 'rgba(90,76,58,0.8)'); g.fillStyle = gr; g.fillRect(0, h * 0.6, w, h * 0.4);
    for (let k = 0; k < 20; k++) radial(R() * w, R() * h, w * (0.05 + R() * 0.12), '24,20,18', 0.5); });
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

// ------------------------------------------------------------------ geometrias
function comCor(g) { const n = g.attributes.position.count, c = new Float32Array(n * 3).fill(1); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g; }
function geoBloco() { // pedra/saco irregular: icosaedro com cantos deslocados (mesmo deslocamento para o mesmo canto), base achatada
  const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = hu(x * 7, y * 7, z * 7) * 0.3 + 0.85; p.setXYZ(i, x * k, Math.max(-0.32, y * k), z * k); }
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) + 0.5, p.getZ(i) * 0.6 + p.getY(i) * 0.5 + 0.5);
  g.computeVertexNormals(); return comCor(g);
}
function juntar(gs) {
  let n = 0, ni = 0; for (const g of gs) { n += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), Cc = new Float32Array(n * 3), I = new Uint16Array(ni); let o = 0, oi = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); Cc.set(g.attributes.color.array, o * 3);
    for (let k = 0; k < g.index.count; k++) I[oi + k] = g.index.array[k] + o; o += g.attributes.position.count; oi += g.index.count; }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  m.setAttribute('uv', new THREE.BufferAttribute(U, 2)); m.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); m.setIndex(new THREE.BufferAttribute(I, 1)); return m;
}

// ------------------------------------------------------------------ materiais
function matSolido(L, atlas) {
  const m = L >= 1 ? new THREE.MeshStandardMaterial({ map: atlas, vertexColors: true, roughness: 0.9, metalness: 0 }) : new THREE.MeshLambertMaterial({ map: atlas, vertexColors: true });
  encadearShader(m, 'apoc_cel', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + clamp(uv, 0.0, 1.0) * aCel.zw;');
  });
  return m;
}
// carcaças: malha do carro base (carro_base.js, atributo aParte) + dano por instância (aDano):
//  x = amassado da frente 0–1, y = amassado de trás 0–1, z = bits (DANO.*), w = semente 0–1. Faces chapadas (flatShading): o amassado
//  ganha luz certa sem recalcular normais. Vidro quebrado = recorte no fragmento (cacos em volta da moldura).
export const DANO = { vidro: 1, semVidro: 2, semPneu: 4, murcho: 8, portaE: 16, portaD: 32, mala: 64, ladoE: 128, teto: 256 };
export function matCarro(L, atlas) {
  const o = { map: atlas, vertexColors: true, flatShading: true, side: THREE.DoubleSide };
  const m = L >= 1 ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.85, metalness: 0.1 }) : new THREE.MeshLambertMaterial(o);
  encadearShader(m, 'apoc_carro', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel; attribute vec4 aDano; attribute float aParte; varying vec3 vPzL; varying float vPzP; varying vec4 vPzD;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + clamp(uv, 0.0, 1.0) * aCel.zw;')
      // só a pintura (e portas/tampa) leva a cor do carro; pneu, aro, vidro, faróis ficam com a cor própria (aro queimado = ferrugem escura)
      .replace('#include <color_vertex>', `#include <color_vertex>
  if (!(aParte < 0.5 || (aParte > 3.5 && aParte < 8.5))) { vColor.rgb = color.rgb; if (abs(aParte - 1.0) > 0.5) vMapUv = aCel.xy + vec2(0.36, 0.9) * aCel.zw; if ((int(aDano.z + 0.5) & 4) != 0) vColor.rgb = vec3(0.16, 0.1, 0.07); }`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { int f = int(aDano.z + 0.5); float sd = aDano.w, p = aParte; vPzL = transformed; vPzP = p; vPzD = aDano;
    // rodas: sem pneu (queimado: só o aro, menor) ou pneu murcho (achata embaixo)
    if (abs(p - 2.0) < 0.5 || abs(p - 9.0) < 0.5) { vec3 c = vec3(sign(transformed.x) * 0.77, 0.31, sign(transformed.z) * 1.25);
      if ((f & 4) != 0) transformed = c + (transformed - c) * (abs(p - 2.0) < 0.5 ? vec3(0.0) : vec3(0.6, 0.66, 0.66));
      else if ((f & 8) != 0 && transformed.y < 0.19) { transformed.y = 0.19 - (0.19 - transformed.y) * 0.3; transformed.x += sign(transformed.x) * 0.035; } }
    // portas da frente abertas (dobradiça na borda da frente) e tampa da mala aberta
    if ((f & 16) != 0 && abs(p - 4.0) < 0.5) { float a = -(0.65 + sd * 0.6); vec3 r = transformed - vec3(0.885, 0.62, 0.86); transformed = vec3(0.885, 0.62, 0.86) + vec3(r.x * cos(a) + r.z * sin(a), r.y, -r.x * sin(a) + r.z * cos(a)); }
    if ((f & 32) != 0 && abs(p - 5.0) < 0.5) { float a = 0.5 + fract(sd * 7.0) * 0.7; vec3 r = transformed - vec3(-0.885, 0.62, 0.86); transformed = vec3(-0.885, 0.62, 0.86) + vec3(r.x * cos(a) + r.z * sin(a), r.y, -r.x * sin(a) + r.z * cos(a)); }
    if ((f & 64) != 0 && abs(p - 8.0) < 0.5) { float b = 0.9 + sd * 0.4; vec3 r = transformed - vec3(0.0, 0.93, -1.42); transformed = vec3(0.0, 0.93, -1.42) + vec3(r.x, r.y * cos(b) - r.z * sin(b), r.y * sin(b) + r.z * cos(b)); }
    // teto afundado (capotado / queimado)
    if ((f & 256) != 0 && transformed.y > 0.95) transformed.y = 0.95 + (transformed.y - 0.95) * 0.42 + sin(transformed.z * 7.0 + sd * 20.0) * 0.03;
    // lateral esquerda amassada (batida de lado)
    if ((f & 128) != 0 && transformed.x > 0.4) { float zc = (sd - 0.5) * 1.8; transformed.x -= 0.3 * exp(-pow(transformed.z - zc, 2.0) / 0.7) * smoothstep(0.2, 0.6, transformed.y) * (1.0 - smoothstep(1.0, 1.4, transformed.y)); }
    // frente e traseira amassadas: encurta, o capô dobra para baixo, chapa enrugada e torta
    for (int k = 0; k < 2; k++) { float cf = k == 0 ? aDano.x : aDano.y, sg = k == 0 ? 1.0 : -1.0; if (cf <= 0.0) continue;
      float Lz = 1.5 * cf, z0 = 2.15 - Lz, zz = transformed.z * sg;
      if (zz > z0) { float d = zz - z0, t = d / Lz, n = sin(transformed.x * 11.0 + sd * 40.0 + float(k) * 3.0) * 0.5 + sin(transformed.y * 17.0 + transformed.x * 5.0 + sd * 13.0) * 0.5;
        zz = z0 + d * (1.0 - 0.55 * cf) + n * 0.12 * t * cf;
        transformed.y -= t * 0.48 * cf * smoothstep(0.3, 0.95, transformed.y); transformed.y += n * 0.13 * t * cf + abs(sin(transformed.x * 4.0 + sd * 9.0)) * 0.12 * t * cf * step(0.8, transformed.y);
        transformed.x = transformed.x * (1.0 - 0.12 * t * cf) + (sd - 0.5) * 0.8 * t * cf;
        transformed.z = zz * sg; } } }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPzL; varying float vPzP; varying vec4 vPzD;')
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
  if (abs(vPzP - 1.0) < 0.5) { int f = int(vPzD.z + 0.5);
    if ((f & 2) != 0) discard;
    if ((f & 1) != 0) { vec3 q = vPzL * vec3(1.0, 1.0, 1.0) + vPzD.w * 31.0; vec3 a = floor(vec3(q.x * 3.5 + q.y * 2.5, q.y * 5.0 - q.z * 2.0, q.z * 3.5 + q.x * 1.5));
      float n = fract(sin(dot(a, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
      float borda = 1.0 - smoothstep(0.0, 0.14, min(vPzL.y - 0.9, 1.4 - vPzL.y));
      if (n + borda * 0.7 < 0.72) discard; } }`);
  });
  return m;
}
// r3: carcaças do Meshy (A sedã batido à esquerda do atlas, B hatch enferrujado à direita; tools/apocalipse/preparar_carros.py).
// A cor da instância só pinta a lataria clara do A (texels claros e sem saturação); no B (azul enferrujado) entra fraca.
// Queimado (bit semPneu): tudo vira carvão com manchas de ferrugem; pó por cima no teto/capô. Sem amassado no shader (já vem no modelo).
function matCarcaca(L, tex) {
  const o = { map: tex, side: THREE.DoubleSide };
  const m = L >= 1 ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.82, metalness: 0.12 }) : new THREE.MeshLambertMaterial(o);
  encadearShader(m, 'apoc_carcaca', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aDano; varying vec3 vPzL; varying vec4 vPzD; varying float vPzUp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPzL = position; vPzD = aDano; vPzUp = normal.y;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPzL; varying vec4 vPzD; varying float vPzUp;')
      .replace('#include <color_fragment>', `{
  vec3 t = diffuseColor.rgb; float lum = dot(t, vec3(0.299, 0.587, 0.114)), sat = max(t.r, max(t.g, t.b)) - min(t.r, min(t.g, t.b));
  #ifdef USE_COLOR
  float pinta = vMapUv.x < 0.5 ? smoothstep(0.5, 0.75, lum) * (1.0 - smoothstep(0.06, 0.2, sat)) : 0.25;
  diffuseColor.rgb = mix(t, t * vColor.rgb, pinta);
  #endif
  int f = int(vPzD.z + 0.5); vec3 q = vPzL * vec3(2.2, 1.9, 2.0) + vPzD.w * 17.0;
  // ruído suave (seno de 3 frequências, sem blocos): manchas de ferrugem/carvão orgânicas
  float n = 0.5 + 0.25 * sin(q.x * 3.1 + sin(q.z * 2.3)) * sin(q.z * 2.7 + q.y * 1.3) + 0.25 * sin(q.y * 5.3 + q.x * 4.1 + sin(q.z * 6.7));
  if ((f & 4) != 0) { vec3 carvao = vec3(0.085, 0.072, 0.064) * (0.55 + lum * 1.3) * (0.8 + n * 0.4);
    diffuseColor.rgb = mix(carvao, vec3(0.32, 0.16, 0.08) * (0.55 + lum * 0.8), smoothstep(0.66, 0.82, n) * 0.7); }
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.6, 0.56, 0.48), smoothstep(0.55, 0.95, vPzUp) * (0.18 + n * 0.12)); }`);
  });
  return m;
}
// fumaça ao longe: quadros sempre de frente para a câmera que sobem, crescem, derivam com o vento e somem (aUp = fase da baforada).
// Iluminada (Lambert, normal para cima: escura à noite), sem névoa (a coluna aparece por cima da bruma, como de verdade).
function matFumaca(atlas, UT) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, transparent: true, depthWrite: false, fog: false, color: 0xffffff });
  encadearShader(m, 'apoc_fumaca', (sh) => {
    sh.uniforms.pzT = UT;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel; attribute float aUp; uniform float pzT; varying float vPzA;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + uv * aCel.zw;')
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);\n#ifdef USE_TANGENT\nvec3 objectTangent = vec3(1.0, 0.0, 0.0);\n#endif')
      .replace('#include <project_vertex>', `vec4 pzC = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  float ph = fract(pzT * 0.022 + aUp), sz = length(instanceMatrix[0].xyz) * (0.6 + ph * 2.6), an = aUp * 6.2831 + ph * 1.5;
  vec3 c = pzC.xyz + vec3(ph * ph * 14.0, ph * 46.0, ph * ph * 5.0);
  vec2 q = mat2(cos(an), sin(an), -sin(an), cos(an)) * position.xy * sz;
  vec4 mvPosition = viewMatrix * vec4(c, 1.0); mvPosition.xy += q;
  gl_Position = projectionMatrix * mvPosition;
  vPzA = smoothstep(0.0, 0.1, ph) * (1.0 - ph) * 0.95;`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPzA;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vPzA;');
  });
  m.renderOrder = 6;
  return m;
}
function matPlanos(L, atlas, U, U1) { // aUp: 0–1 = normal puxada para cima; +2 = some no raio da classe 1 (senão, no da classe 2)
  const o = { map: atlas, alphaTest: 0.5, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }; // papel/folhas no asfalto (−2/−2)
  const m = L >= 1 ? new THREE.MeshStandardMaterial({ ...o, roughness: 0.95, metalness: 0 }) : new THREE.MeshLambertMaterial(o);
  encadearShader(m, 'apoc_planos', (sh) => {
    sh.uniforms.pzApoc = U; sh.uniforms.pzApoc1 = U1;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel; attribute float aUp; uniform vec4 pzApoc; uniform vec4 pzApoc1;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + uv * aCel.zw;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mix(objectNormal, vec3(0.0, 1.0, 0.0), aUp > 1.5 ? aUp - 2.0 : aUp));')
      // some no fim do raio (encolhe para a base), como o capim da natureza.js
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 pzO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; float pzD = distance(pzO.xz, pzApoc.xy);
    float pzR = aUp > 1.5 ? pzApoc1.z : pzApoc.z; transformed *= 1.0 - smoothstep(pzR * 0.82, pzR, pzD); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal = normalize( vNormal );');
  });
  return m;
}
// decalque multiplicativo: cor final = destino × textura (branco = sem efeito). Sem luz, sem névoa, sem gradação (fog_fragment do atmos
// aplica a gradação sempre: aqui ela sai), sem tone mapping. Some (vai para branco) no fim do raio.
// poeira: Lambert transparente (recebe a luz do dia/noite), alfa = textura × força (aUp) × some no fim do raio da classe 1
function matPoeira(atlas, U) {
  const m = new THREE.MeshLambertMaterial({ map: atlas, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); // asfalto usa −2/−2 (materials.js): precisa ser mais forte
  encadearShader(m, 'apoc_poeira', (sh) => {
    sh.uniforms.pzApoc = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel; attribute float aUp; uniform vec4 pzApoc; varying float vPzA;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + uv * aCel.zw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 pzO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vPzA = (1.0 - smoothstep(pzApoc.z * 0.75, pzApoc.z, distance(pzO.xz, pzApoc.xy))) * aUp; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPzA;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.a *= vPzA;');
  });
  return m;
}
function matManchas(atlas, U) {
  const m = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, depthWrite: false, fog: false, toneMapped: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
    polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }); // mais forte que o asfalto (−2/−2), como as marcas da praça
  encadearShader(m, 'apoc_manchas', (sh) => {
    sh.uniforms.pzApoc = U;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aCel; attribute float aUp; uniform vec4 pzApoc; varying float vPzF;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv = aCel.xy + uv * aCel.zw;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 pzO = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz; vPzF = (1.0 - smoothstep(pzApoc.w * 0.75, pzApoc.w, distance(pzO.xz, pzApoc.xy))) * aUp; }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vPzF;')
      .replace('#include <fog_fragment>', '').replace('#include <tonemapping_fragment>', '')
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n  gl_FragColor = vec4(mix(vec3(1.0), gl_FragColor.rgb, vPzF), 1.0);');
  });
  m.renderOrder = 5;
  return m;
}

// ------------------------------------------------------------------ malha instanciada com atributos extras
class Lote {
  constructor(scene, geo, mat, cap, nome, extras) {
    this.geo = geo.clone(); this.cap = cap;
    this.cel = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.cel.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aCel', this.cel);
    if (extras === true) { this.up = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); this.up.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aUp', this.up); }
    if (extras === 'dano') { this.dano = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.dano.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aDano', this.dano); }
    this.mesh = new THREE.InstancedMesh(this.geo, mat, cap); this.mesh.name = 'apocalipse:' + nome; this.nome = nome;
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0; this.mesh.frustumCulled = false; scene.add(this.mesh); this.n = 0;
  }
  // streaming-v1: raio por instância (fim do pontilhado) para os sólidos (classes diferentes na mesma malha)
  comRaio(U) { this.raio = new THREE.InstancedBufferAttribute(new Float32Array(this.cap).fill(1e4), 1); this.raio.setUsage(THREE.DynamicDrawUsage); this.geo.setAttribute('aPzR', this.raio);
    marcarDesv(this.mesh, U, true, { attr: 'aPzR', faixa: FAIXA_SOL }); return this; }
  comeca() { this.n = 0; }
  poe(it, mat) {
    if (this.n >= this.cap) return false; const k = this.n++;
    this.mesh.instanceMatrix.array.set(mat || it.m, k * 16); this.cel.array.set(it.cel, k * 4); this.mesh.instanceColor.array.set(it.cor, k * 3); if (this.up) this.up.array[k] = it.up || 0;
    if (this.dano) this.dano.array.set(it.dano || ZERO4, k * 4);
    if (this.raio) this.raio.array[k] = it.rF || 1e4;
    return true;
  }
  fecha() {
    const n = this.n; this.mesh.count = n; this.mesh.visible = n > 0;
    for (const [a, s] of [[this.mesh.instanceMatrix, 16], [this.cel, 4], [this.mesh.instanceColor, 3], [this.up, 1], [this.dano, 4], [this.raio, 1]]) { if (!a) continue; a.clearUpdateRanges(); a.addUpdateRange(0, Math.max(1, n) * s); a.needsUpdate = true; }
  }
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const PI = Math.PI;
const ZERO4 = new Float32Array(4);

export class Apocalipse {
  constructor(G, modo = 'amostra') {
    const t0 = performance.now();
    this.G = G; const W = this.W = G.world; this.modo = modo; this.L = G.Q.level; const L = this.L;
    this.map = W.map; this.roads = W.map.roads; this.ligado = true;
    const S = L >= 1 ? 1024 : 768; this.S = S;
    this.atlas = desenhaAtlas(S); this.cel = {}; for (const k in CEL) this.cel[k] = celUV(k, S);
    this.U = { value: new THREE.Vector4(0, 0, RAIO[2][L], RAIO[2][L]) }; this.U1 = { value: new THREE.Vector4(0, 0, RAIO[1][L], RAIO[1][L]) };
    const sc = G.scene, sh = G.Q.sombra ?? L >= 1;
    this.matSol = matSolido(L, this.atlas); this.matPla = matPlanos(L, this.atlas, this.U, this.U1); this.matMan = matManchas(this.atlas, this.U); this.matPoe = matPoeira(this.atlas, this.U1); this.matCar = matCarro(L, this.atlas);
    this.UD = { value: new THREE.Vector4(0, 0, 0, 0) }; // streaming-v1: pontilhado dos sólidos (raio vem do atributo aPzR de cada instância)
    const oD = { chave: 'apocDesv', atributo: 'aPzR', faixa: FAIXA_SOL }; desvanecer(this.matSol, this.UD, oD); desvanecer(this.matCar, this.UD, oD); this.oD = oD;
    const quad = new THREE.PlaneGeometry(1, 1), cil = comCor(new THREE.CylinderGeometry(0.5, 0.5, 1, L >= 1 ? 10 : 7, 1));
    this.lotes = {
      poeira: new Lote(sc, quad, this.matPoe, CAP.poeira[L], 'poeira', true),
      manchas: new Lote(sc, quad, this.matMan, CAP.manchas[L], 'manchas', true),
      planos: new Lote(sc, quad, this.matPla, CAP.planos[L], 'planos', true),
      caixas: new Lote(sc, comCor(new THREE.BoxGeometry(1, 1, 1)), this.matSol, CAP.caixas[L], 'caixas'),
      cil: new Lote(sc, cil, this.matSol, CAP.cil[L], 'cilindros'),
      blocos: new Lote(sc, geoBloco(), this.matSol, CAP.blocos[L], 'blocos'),
      carros: new Lote(sc, geoCarroUnico(), this.matCar, CAP.carros[L], 'carros', 'dano'),
    };
    for (const k of ['caixas', 'cil', 'blocos', 'carros']) this.lotes[k].comRaio(this.UD);
    for (const k of ['manchas', 'planos', 'poeira']) marcarDesv(this.lotes[k].mesh, k === 'poeira' ? this.U1 : this.U, true, { apoc: k });
    this.lotes.manchas.mesh.renderOrder = 5; this.lotes.poeira.mesh.renderOrder = 4;
    // colunas de fumaça de 2–3 prédios queimados (fixas; 1 chamada de desenho; nunca refeitas)
    this.UT = { value: 0 }; this.fumaca = new Lote(sc, quad, matFumaca(this.atlas, this.UT), 48, 'fumaca', true); this.fumaca.mesh.renderOrder = 6;
    for (const k of ['caixas', 'cil', 'blocos', 'carros']) { this.lotes[k].mesh.castShadow = sh && (k === 'carros' || k === 'caixas'); this.lotes[k].mesh.receiveShadow = sh; }
    this.lotes.planos.mesh.receiveShadow = sh;
    // r3: carcaças do Meshy (baixadas sem travar o jogo; até chegarem — ou se falharem — ficam as carcaças procedurais)
    this.carM = null; if (!G.semCarcacasMeshy) this._carregarCarcacas(L, sc, sh);
    // estado
    this.celulas = new Map(); // índice do setor → { itens: [], cols: [] }
    this.feitoTrecho = new Set(); this.feitoPredio = new Set(); this.feitoLote = new Set();
    this.fila = []; this.tarefas = []; this.fx = 1e9; this.fz = 1e9; this.cx = 1e9; this.cz = 1e9; this.colX = 1e9; this.colZ = 1e9; this.comCol = new Map(); this.vivos = []; this.chkT = 0; this.sujo = true;
    this.est = { itens: 0, desenhados: {}, refazMs: 0, gerarMs: 0, celulas: 0, colisores: 0, inicioMs: 0 };
    this.corpo = null; this.ocultos = new Set();
    this._prepara();
    this._fazFumaca();
    this.est.inicioMs = +(performance.now() - t0).toFixed(2);
  }

  // ---------------------------------------------------------------- dados de apoio (uma vez)
  _prepara() {
    const W = this.W, map = this.map;
    // tipo de cada rua: principal (avenida/rua de ligação) e/ou comercial (≥ 35% de lojas entre os prédios que dão para ela)
    const cont = this.roads.map(() => [0, 0]);
    for (const b of W.buildings) { const r = W.nearestRoad(b.cx, b.cz, 60); if (r.i < 0) continue; cont[r.i][1]++; if (b.info && b.info.isShop) cont[r.i][0]++; }
    this.tipoRua = this.roads.map((r, i) => ({ principal: PRINCIPAL.has(r[0]), comercial: cont[i][0] >= 4 && cont[i][0] / Math.max(1, cont[i][1]) >= 0.35, servico: NO_WALK.has(r[0]) }));
    // trechos de 48 m de cada rua (comprimento acumulado)
    this.compr = this.roads.map(r => { const p = r[2], a = [0]; for (let i = 1; i < p.length; i++) a.push(a[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); return a; });
    // obstáculos fixos que nada sólido pode invadir (grade de 8 m): carros do mapa, árvores, postes, ponto de ônibus, início
    this.obst = new Map(); const ob = (x, z, r) => { const k = Math.floor(x / 8) * 10007 + Math.floor(z / 8); let l = this.obst.get(k); if (!l) this.obst.set(k, l = []); const o = [x, z, r]; l.push(o); return o; };
    for (const c of map.cars) ob(c[0], c[1], 2.7);
    for (const t of W.trees) ob(t.x, t.z, 1.1);
    this.postes = new Map(); // postes de luz (mesma entrada do obstáculo: o carro batido no poste ignora só ele)
    for (const l of (this.G.roads && this.G.roads.lamps) || []) { const o = ob(l[0], l[1], 0.7), k = Math.floor(l[0] / 8) * 10007 + Math.floor(l[1] / 8); let g = this.postes.get(k); if (!g) this.postes.set(k, g = []); g.push(o); }
    const P = this.G.praca; if (P && P.dados && P.dados.onibus) { ob(P.dados.onibus.x, P.dados.onibus.z, 9); ob(P.dados.onibus.bx, P.dados.onibus.bz, 6); }
    const praj = window.__pz && window.__pz.praca; if (praj && praj.onibus) { ob(praj.onibus.x, praj.onibus.z, 9); ob(praj.onibus.bx, praj.onibus.bz, 6); }
    if (P && P.taxiCars) for (const t of P.taxiCars) { const p = t.body ? t.body.translation() : t; if (p && Number.isFinite(p.x)) ob(p.x, p.z, 3); }
    if (P && P.cols) for (const c of P.cols) ob(c.x, c.z, c.t === 'c' ? c.r + 0.3 : Math.hypot(c.hx, c.hz) + 0.3); // colisores da praça (balizadores, quiosque, bancos…)
    const [sx, sz] = map.spawn; ob(sx, sz, 9);
    // fachadas da praça (letreiros): não pôr nada nas paredes da frente desses prédios
    this.fachPraca = new Map(); for (const f of (P && P.fach) || []) this.fachPraca.set(f.b.id, new Set(((f.tag && f.tag.chs) || []).map(c => c.e)));
    // carros do mapa na área: cor de largado (poeira) ou queimado — só cor da instância, estado do carro não muda
    this.corCarro = new Map(); const cm = W.carMesh, cc = new THREE.Color();
    if (cm && cm.instanceColor) for (const car of W.cars) {
      const c = map.cars[car.i]; if (!this.naArea(c[0], c[1])) continue;
      cm.getColorAt(car.i, cc); this.corCarro.set(car.i, cc.clone());
    }
    this._pintaCarros(true);
    this.onibus = this.modo === 'tudo' || this.modo === 'amostra' ? this._achaOnibus() : null;
  }
  _pintaCarros(on) {
    const W = this.W, cm = W.carMesh; if (!cm || !cm.instanceColor) return; const cc = new THREE.Color();
    for (const [i, orig] of this.corCarro) {
      const car = W.cars[i]; if (car.burnt) continue; // queimado pelo jogo: fica como o jogo deixou
      if (!on) cc.copy(orig);
      else if (hu(i, 71) < 0.22) cc.setRGB(0.11, 0.1, 0.095);
      else { cc.copy(orig).lerp(_c3.setRGB(0.42, 0.39, 0.34), 0.45).multiplyScalar(0.82); }
      cm.setColorAt(i, cc);
    }
    cm.instanceColor.needsUpdate = true;
  }

  naArea(x, z) {
    if (this.modo === 'tudo') return true;
    const d0 = Math.hypot(x - PRACA_C[0], z - PRACA_C[1]); if (d0 < R_PRACA) return true; if (d0 > R_AMOSTRA) return false;
    const r = this.W.nearestRoad(x, z, 26); return r.i >= 0 && RUAS_AMOSTRA.includes(r.i) && r.d < 24;
  }
  _livre(x, z, r, ign) { // longe de obstáculos fixos (ign = um obstáculo a ignorar: o poste em que o carro bateu)
    const gx = Math.floor(x / 8), gz = Math.floor(z / 8);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = this.obst.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const o of l) if (o !== ign && Math.hypot(o[0] - x, o[1] - z) < o[2] + r) return false; }
    const P = this.G.praca; if (P && P.chaoY) for (const [ox, oz] of [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]]) if (P.chaoY(x + ox, z + oz) > 0) return false;
    return true;
  }
  // portas externas perto (lista por setor, calculada uma vez): faixa de 2,2 m para fora e 1,2 m para cada lado ficam livres
  _portas(c) {
    if (c.portas) return c.portas; const out = [];
    for (const b of c.blds) for (const d of b.doors || []) { if (d.inner) continue; const n = this._normalFora(d, b); if (n) out.push([d.x, d.z, n[0], n[1]]); }
    return (c.portas = out);
  }
  _naPorta(x, z, r = 0) {
    const W = this.W, c0 = W.cellNear(x, z);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
      for (const [px, pz, nx, nz] of this._portas(W.cells[Z * W.NX + X])) { const vx = x - px, vz = z - pz, f = vx * nx + vz * nz, l = Math.abs(-vx * nz + vz * nx);
        if (f > -0.6 - r && f < 2.4 + r && l < 1.2 + r) return true; } }
    return false;
  }
  _normalFora(ch, b) { // −z local = lado de fora da parede; confere pelo polígono (muro: lado da rua)
    _v.set(0, 0, -1).applyQuaternion(ch.q); let nx = _v.x, nz = _v.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
    if (ch.muro) { const r1 = this.W.nearestRoad(ch.x + nx, ch.z + nz, 40).d, r2 = this.W.nearestRoad(ch.x - nx, ch.z - nz, 40).d; return r1 <= r2 ? [nx, nz] : [-nx, -nz]; }
    const dentro = (s) => pipT(ch.x + nx * s, ch.z + nz * s, b.poly);
    if (dentro(0.6) && !dentro(-0.6)) return [-nx, -nz];
    if (!dentro(0.6)) return [nx, nz];
    return null;
  }
  // chão desenhado em (x, z): asfalto / calçada / terra (praça e lugares estranhos: null = não pôr nada)
  alturaChao(x, z) {
    const W = this.W, r = W.nearestRoad(x, z, 30);
    if (r.i >= 0) { const R0 = this.roads[r.i], hw = R0[1] / 2;
      if (r.d < hw - 0.15) return { y: Y_RUA[R0[0]] ?? 0.04, onde: 'rua', ri: r.i, d: r.d };
      if (r.d < hw + 0.25) return null; // meio-fio
      if (!NO_WALK.has(R0[0]) && r.d < hw + SW) return this._calcadaOk(x, z, r.i) ? { y: CURB, onde: 'calcada', ri: r.i, d: r.d } : null;
      if (r.d < hw + SW + 0.3) return null; }
    const P = this.G.praca; if (P && P.chaoY && P.chaoY(x, z) > 0) return null;
    if (W.insideBuilding(x, z, 0.3)) return null;
    return { y: 0, onde: 'terra', ri: r.i, d: r.d };
  }
  _calcadaOk(x, z, ri) { // mesma regra do roads.js (corta onde cruza outra rua ou entra em prédio)
    const W = this.W, G = 32, gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = W.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, rj] of l) { if (rj === ri) continue; const hw = this.roads[rj][1] / 2, vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2)); if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < hw + 0.8) return false; } }
    return !W.insideBuilding(x, z, 0.2);
  }
  _longeDeCruzamento(x, z, ri, folga) { // nenhuma OUTRA rua a menos de meia largura + folga
    const W = this.W, G = 32, gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) { const l = W.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, rj] of l) { if (rj === ri) continue; const hw = this.roads[rj][1] / 2, vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2)); if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < hw + folga) return false; } }
    return true;
  }

  // ---------------------------------------------------------------- itens
  _celDe(x, z) { const W = this.W, cx = Math.floor((x + W.W / 2) / CELULA), cz = Math.floor((z + W.H / 2) / CELULA); return cz * W.NX + cx; }
  _bolsa(x, z) { const k = this._celDe(x, z); let c = this.celulas.get(k); if (!c) this.celulas.set(k, c = { itens: [], cols: [], carros: [] }); return c; }
  // lote: 'manchas'|'planos'|'caixas'|'cil'|'blocos'|'carros'; rot = [rx, ry, rz] (ordem YXZ) ou um Quaternion; esc = [sx, sy, sz]
  _poe(lote, x, y, z, rot, esc, cel, cor, classe, extra) {
    if (Array.isArray(rot)) _q.setFromEuler(_e.set(rot[0], rot[1], rot[2], 'YXZ')); else _q.copy(rot);
    _m.compose(_p.set(x, y, z), _q, _s.set(esc[0], esc[1], esc[2]));
    const it = { l: lote, x, z, m: new Float32Array(_m.elements), cel: this.cel[cel], cor: Array.isArray(cor) ? cor : [((cor >> 16) & 255) / 255, ((cor >> 8) & 255) / 255, (cor & 255) / 255], c: classe, up: 0 };
    if (extra) Object.assign(it, extra);
    this._bolsa(x, z).itens.push(it); this.est.itens++;
    return it;
  }
  _decalChao(x, y, z, ry, w, h, cel, cor = 0xffffff, classe = 2, forca = 1) { return this._poe('manchas', x, y + 0.012, z, [-PI / 2, ry, 0], [w, h, 1], cel, cor, classe, { up: forca }); }
  _poeira(x, y, z, ry, w, h, cel, forca, classe = 1) { return this._poe('poeira', x, y + 0.008, z, [-PI / 2, ry, 0], [w, h, 1], cel, COR_POEIRA, classe, { up: forca }); }
  _planoChao(x, y, z, ry, w, h, cel, cor = 0xffffff, classe = 2) { return this._poe('planos', x, y + 0.02, z, [-PI / 2, ry, 0], [w, h, 1], cel, cor, classe, { up: classe < 2 ? 3 : 1 }); }
  _tufo(x, y, z, a, h, cel, cor = 0xffffff, classe = 2) { // 2 quadros cruzados, base no chão, normal para cima
    for (const da of [0, PI / 2]) this._poe('planos', x, y + h / 2 - 0.02, z, [0, a + da, 0], [h * 1.1, h, 1], cel, cor, classe, { up: classe < 2 ? 3 : 1 });
  }
  _colisor(x, y, z, hx, hy, hz, ry) { const c = { x, y, z, hx, hy, hz, ry }; this._bolsa(x, z).cols.push(c); return c; }

  // ---------------------------------------------------------------- geração por setor (pedida perto do jogador)
  // tarefas de um setor (cada uma pequena: 1 trecho de rua, 1 prédio ou o chão do setor), na ordem fixa; o resultado não depende da ordem
  _tarefas(ci) {
    const W = this.W, c = W.cells[ci], out = []; if (!c) return out;
    const x0 = c.cx * CELULA - W.W / 2, z0 = c.cz * CELULA - W.H / 2;
    const G = 32, vis = new Set();
    for (let gx = Math.floor(x0 / G) - 1; gx <= Math.floor((x0 + CELULA) / G) + 1; gx++) for (let gz = Math.floor(z0 / G) - 1; gz <= Math.floor((z0 + CELULA) / G) + 1; gz++) {
      const l = W.roadGrid.get(gx * 10007 + gz); if (!l) continue;
      for (const [, , ri] of l) { if (vis.has(ri)) continue; vis.add(ri);
        const p = this.roads[ri][2], A = this.compr[ri];
        for (let i = 0; i < p.length - 1; i++) { const q0 = p[i], q1 = p[i + 1];
          if (Math.max(q0[0], q1[0]) < x0 - 30 || Math.min(q0[0], q1[0]) > x0 + CELULA + 30 || Math.max(q0[1], q1[1]) < z0 - 30 || Math.min(q0[1], q1[1]) > z0 + CELULA + 30) continue;
          for (let k = Math.floor(A[i] / CELULA); k <= Math.floor(A[i + 1] / CELULA); k++) for (let pt = 0; pt < 4; pt++) if (!this.feitoTrecho.has((ri * 4096 + k) * 4 + pt)) out.push(['t', ri, k, pt]); } }
    }
    for (const b of c.blds) if (!this.feitoPredio.has(b.id)) out.push(['p', b]);
    if (!this.feitoLote.has(ci)) out.push(['l', ci, x0, z0]);
    return out;
  }
  _faz(t) { if (t[0] === 't') this._gerarTrecho(t[1], t[2], t[3]); else if (t[0] === 'p') this._gerarPredio(t[1]); else this._gerarBaldio(t[1], t[2], t[3]); }
  _gerarCelula(ci) { for (const t of this._tarefas(ci)) this._faz(t); }
  // ponto da rua no comprimento s: posição, direção, normal
  _naRua(ri, s) {
    const p = this.roads[ri][2], A = this.compr[ri]; let i = 0; while (i < p.length - 2 && A[i + 1] < s) i++;
    const L = A[i + 1] - A[i] || 1, t = Math.max(0, Math.min(1, (s - A[i]) / L)), dx = (p[i + 1][0] - p[i][0]) / L, dz = (p[i + 1][1] - p[i][1]) / L;
    return { x: p[i][0] + (p[i + 1][0] - p[i][0]) * t, z: p[i][1] + (p[i + 1][1] - p[i][1]) * t, dx, dz, nx: -dz, nz: dx, ry: Math.atan2(dx, dz) };
  }

  // um trecho de 48 m vira 4 tarefas (parte 0: carcaças e poste; partes 1–3: miúdos de cada terço) — nenhuma tarefa longa num quadro
  _gerarTrecho(ri, k, parte = 0) {
    const key = (ri * 4096 + k) * 4 + parte; if (this.feitoTrecho.has(key)) return; this.feitoTrecho.add(key);
    const R0 = this.roads[ri], tipo = R0[0], hw = R0[1] / 2, T = this.tipoRua[ri], Ltot = this.compr[ri][this.compr[ri].length - 1];
    if (tipo === 'motorway' || tipo === 'motorway_l' || tipo === 'pedestrian') return; // BR-101 e calçadão: fora desta etapa
    const s0 = k * CELULA, s1 = Math.min(Ltot, s0 + CELULA); if (s1 <= s0) return;
    const yR = Y_RUA[tipo] ?? 0.04, D = DENS[this.L], res = !T.principal && !T.comercial, H = (...a) => hu(ri, ...a);
    // --- 1. carcaças: engavetamento (principal), largados junto ao meio-fio (comercial/residencial), barricada (comercial/principal)
    // três vagas por trecho (centros em s0+8..12, s0+22..26, s0+36..40: um grupo nunca chega na vaga do trecho vizinho); barricada só na 1ª
    this._locais = [];
    const bus = parte === 0 && this.onibus && this.onibus.ri === ri && this.onibus.k === k;
    if (bus) this._onibus(this.onibus, yR);
    if (parte === 0 && !T.servico && Ltot > 30) for (const j of [0, 1, 2]) { if (bus) break;
      const kk = k + j / 3, sM = s0 + 8 + j * 14 + H(kk, 1) * 4; if (sM > s1 - 6) continue; const q = this._naRua(ri, sM);
      if (this.naArea(q.x, q.z) && this._longeDeCruzamento(q.x, q.z, ri, 7)) {
        const u = H(kk, 2);
        if (T.principal && u < 0.62) this._engavetamento(ri, kk, q, hw, yR, j);
        else if (T.comercial && u < 0.92) (j === 0 && H(kk, 3) < 0.45 ? this._barricada(ri, kk, q, hw, yR, j) : this._largado(ri, kk, q, hw, yR, 2, j));
        else if (T.principal && u < 0.97) this._largado(ri, kk, q, hw, yR, 2, j);
        else if (u < (res ? 0.85 : 0.7)) this._largado(ri, kk, q, hw, yR, 1 + (H(kk, 4) < 0.55 ? 1 : 0), j);
      }
    }
    // --- 2. miúdos a cada 3 m: asfalto (rachadura, buraco com mato, mancha), meio-fio/calçada (capim, lixo, papel, folhas, entulho)
    const a0 = parte ? s0 + (parte - 1) * 16 : s1, a1 = parte ? Math.min(s1, s0 + parte * 16) : s1;
    for (let s = Math.ceil(a0 / 3) * 3; s < a1; s += 3) {
      const q = this._naRua(ri, s); if (!this.naArea(q.x, q.z)) continue;
      const h = (...a) => H(s, ...a);
      // asfalto envelhecido: poeira/terra larga atravessando a pista (some a faixa pintada limpa), a cada 9 m
      if (s % 9 === 0 && h(40) < 0.75) { const c = this.alturaChao(q.x, q.z); if (c && c.onde === 'rua' && c.ri === ri) this._poeira(q.x + q.nx * (h(41) - 0.5) * hw * 0.6, c.y, q.z + q.nz * (h(41) - 0.5) * hw * 0.6, q.ry + (h(42) - 0.5) * 0.5, hw * 2 * (0.8 + h(43) * 0.4), 6 + h(44) * 6, 'poeira', 0.55 + h(45) * 0.35); }
      // areia/terra acumulada junto ao meio-fio (os dois lados)
      for (const side of [1, -1]) if (h(46, side) < 0.55) { const d = hw - 0.45, x = q.x + q.nx * side * d, z = q.z + q.nz * side * d, c = this.alturaChao(x, z); if (c && c.onde === 'rua' && c.ri === ri) this._poeira(x, c.y, z, q.ry + (h(47, side) - 0.5) * 0.2, 1.1 + h(48, side) * 0.6, 3 + h(49, side) * 2, 'areia', 0.7 + h(50, side) * 0.3, 2); }
      // asfalto
      if (h(1) < 0.8 * D) { const off = (h(2) - 0.5) * (hw * 2 - 1.2), x = q.x + q.nx * off, z = q.z + q.nz * off, c = this.alturaChao(x, z);
        if (c && c.onde === 'rua' && c.ri === ri) { const t = h(3);
          if (t < 0.32) { this._decalChao(x, c.y, z, q.ry + h(4) * 2, 2 + h(5) * 2.6, 1.5 + h(6) * 2, 'rachadura', 0xffffff, 2, 1);
            if (h(7) < (res ? 0.7 : 0.4)) for (let j = 0; j < 1 + Math.floor(h(8) * 3); j++) this._tufo(x + (h(9 + j) - 0.5) * 1.2, c.y, z + (h(12 + j) - 0.5) * 1.2, h(15 + j) * 6, 0.18 + h(18 + j) * 0.22, h(21 + j) < 0.5 ? 'erva' : 'capimAlto'); }
          else if (t < 0.48) { const r = 0.8 + h(4) * 1.1; this._decalChao(x, c.y, z, h(5) * 6, r * 1.3, r, 'buraco', 0xffffff, 2, 1);
            if (h(6) < 0.6) this._tufo(x + 0.2, c.y - 0.02, z, h(7) * 6, 0.25 + h(8) * 0.25, 'capimAlto'); }
          else if (t < 0.6) this._decalChao(x, c.y, z, h(4) * 6, 1.4 + h(5) * 1.6, 1.2 + h(6) * 1.2, 'oleo', 0xffffff, 2, 0.9);
          else if (t < 0.72) this._decalChao(x, c.y, z, h(4) * 6, 2.2 + h(5) * 2.5, 1.6 + h(6) * 1.8, 'poca', 0xffffff, 2, 0.9);
          else if (t < 0.8) this._decalChao(x, c.y, z, q.ry + (h(4) - 0.5) * 0.4, 1.3, 4 + h(5) * 5, 'pneuMarca', 0xffffff, 2, 0.7);
          else if (t < 0.86) this._decalChao(x, c.y, z, h(4) * 6, 1.2, 1.2, 'sangue', 0xffffff, 2, 0.8);
          else if (t < 0.89) this._decalChao(x, c.y, z, q.ry + (h(4) - 0.5) * 1.2, 1.1, 3.2 + h(5) * 2, 'arrasto', 0xffffff, 2, 0.85);
          else if (t < 0.93) this._entulho(x, c.y, z, h(4), 0.3 + h(5) * 0.4); // entulho caído no asfalto (sem colisor)
          else if (t < 0.95) this._pneu(x, c.y, z, h(4));
          else this._decalChao(x, c.y, z, h(4) * 6, 2 + h(5) * 2, 2 + h(6) * 2, 'sujeira', 0xffffff, 2, 0.8); } }
      // lixo espalhado no meio da rua; rua de bairro: mato crescendo na junta do meio da pista
      if (h(60) < 0.45 * D) { const off = (h(61) - 0.5) * (hw * 2 - 1.5), x = q.x + q.nx * off + q.dx * h(62) * 2, z = q.z + q.nz * off + q.dz * h(62) * 2, c = this.alturaChao(x, z);
        if (c && c.onde === 'rua' && c.ri === ri) this._planoChao(x, c.y, z, h(63) * 6, 0.9 + h(64) * 0.5, 0.9 + h(64) * 0.5, h(65) < 0.4 ? 'papel' : h(65) < 0.75 ? 'lixo' : 'folhas'); }
      if (res && !T.servico && h(70) < 0.55 * D) { const off = (h(71) - 0.5) * 1.2, x = q.x + q.nx * off, z = q.z + q.nz * off, c = this.alturaChao(x, z);
        if (c && c.onde === 'rua' && c.ri === ri) for (let j = 0; j < 1 + Math.floor(h(72) * 3); j++) this._tufo(x + q.dx * (h(73 + j) - 0.5) * 2.4, c.y, z + q.dz * (h(76 + j) - 0.5) * 2.4, h(79 + j) * 6, 0.3 + h(82 + j) * 0.45, h(85 + j) < 0.3 ? 'capimSeco' : h(85 + j) < 0.55 ? 'erva' : 'capimAlto'); }
      // os dois lados: junto ao meio-fio (sarjeta, lado da rua) e calçada
      for (const side of [1, -1]) {
        const hs = (...a) => h(side, ...a);
        // sarjeta: folhas, papel, mato que nasce na junta do meio-fio
        if (hs(1) < (res ? 0.85 : 0.7) * D) { const d = hw - 0.35, x = q.x + q.nx * side * d, z = q.z + q.nz * side * d, c = this.alturaChao(x, z);
          if (c && c.onde === 'rua' && c.ri === ri && this._livre(x, z, 0.3)) { const t = hs(2);
            if (t < 0.45) this._tufo(x, c.y, z, hs(3) * 6, 0.22 + hs(4) * (res ? 0.45 : 0.3), hs(5) < 0.3 ? 'capimSeco' : 'capimAlto');
            else if (t < 0.7) this._planoChao(x, c.y, z, hs(3) * 6, 0.9, 0.9, 'folhas');
            else if (!res && t < 0.88) this._planoChao(x, c.y, z, hs(3) * 6, 0.8, 0.8, 'papel');
            else this._planoChao(x, c.y, z, hs(3) * 6, 0.7, 0.7, 'lixo'); } }
        if (NO_WALK.has(tipo)) continue;
        // calçada: capim na junta com o muro/fachada, sacos de lixo, entulho, papel, cacos (comercial)
        if (hs(10) < (res ? 0.9 : 0.7) * D) { const d = hw + SW - 0.3, x = q.x + q.nx * side * d, z = q.z + q.nz * side * d, c = this.alturaChao(x, z);
          if (c && c.onde === 'calcada' && c.ri === ri) this._tufo(x, c.y, z, hs(11) * 6, 0.3 + hs(12) * (res ? 0.6 : 0.35), hs(13) < 0.25 ? 'mato' : hs(13) < 0.4 ? 'capimSeco' : 'capimAlto'); }
        if (hs(20) < 0.5 * D) { const d = hw + 0.5 + hs(21) * (SW - 1.1), x = q.x + q.nx * side * d, z = q.z + q.nz * side * d, c = this.alturaChao(x, z);
          if (c && c.onde === 'calcada' && c.ri === ri && this._livre(x, z, 0.6) && !this._naPorta(x, z, 0.2)) { const t = hs(22);
            if (t < 0.32) this._sacosLixo(x, c.y, z, H(s, side, 23));
            else if (t < 0.58) this._entulho(x, c.y, z, H(s, side, 24), 0.5 + hs(27) * 0.4);
            else if (t < 0.7) this._planoChao(x, c.y, z, hs(25) * 6, 1.1, 1.1, T.comercial ? 'cacos' : 'folhas');
            else if (t < 0.85) this._planoChao(x, c.y, z, hs(25) * 6, 1, 1, 'papel');
            else this._pneu(x, c.y, z, H(s, side, 26)); } }
        if (hs(30) < 0.35 * D) { const d = hw + 0.4 + hs(31) * (SW - 0.8), x = q.x + q.nx * side * d, z = q.z + q.nz * side * d, c = this.alturaChao(x, z);
          if (c && c.onde === 'calcada' && c.ri === ri) this._decalChao(x, c.y, z, hs(32) * 6, 1.3 + hs(33), 1.1 + hs(34), hs(35) < 0.5 ? 'sujeira' : hs(35) < 0.8 ? 'rachadura' : 'musgo', 0xffffff, 2, 0.8); }
      }
    }
    // --- caçamba de entulho tombada (comercial/principal), lixo espalhado em volta
    if (parte === 0 && !T.servico && !bus && (T.comercial || T.principal) && H(k, 50) < 0.4) this._cacamba(ri, k, hw, yR, s0, s1);
    // --- 3. poste caído com fio (principal/comercial), 1 a cada ~5 trechos
    if (parte === 0 && !T.servico && H(k, 40) < (T.principal || T.comercial ? 0.45 : 0.3)) {
      const q = this._naRua(ri, s0 + 10 + H(k, 41) * (CELULA - 20)), side = H(k, 42) < 0.5 ? 1 : -1, d = hw + 0.9;
      const bx = q.x + q.nx * side * d, bz = q.z + q.nz * side * d, c = this.alturaChao(bx, bz);
      if (c && c.onde === 'calcada' && this.naArea(bx, bz) && this._livre(bx, bz, 1) && !this._naPorta(bx, bz, 1) && this._longeDeCruzamento(bx, bz, ri, 6)) {
        // cai para dentro da rua, inclinado, ocupando no máximo 1/3 da largura (passa-se por cima: 18 cm, sem colisor)
        const ang = Math.atan2(q.dx, q.dz) + side * (0.55 + H(k, 43) * 0.3) * (H(k, 44) < 0.5 ? 1 : -1), L = 6.5, ux = Math.sin(ang), uz = Math.cos(ang);
        const cx = bx + ux * L / 2 * 0.98, cz = bz + uz * L / 2 * 0.98;
        // o poste deita para o lado da rua (a ponta não pode passar do meio da rua)
        const tip = this.W.nearestRoad(bx + ux * L, bz + uz * L, 30);
        if (tip.i === ri && tip.d > hw * 0.25) {
          this._poe('cil', cx, c.y + 0.1, cz, [PI / 2, ang, 0], [0.2, L, 0.2], 'poste', 0xdedad2, 1);
          this._poe('caixas', bx + ux * (L - 0.5), c.y + 0.12, bz + uz * (L - 0.5), [0, ang + PI / 2, 0], [1.3, 0.08, 0.08], 'poste', 0x8a8a84, 1); // braço da luminária
          for (const o of [-0.25, 0.3]) { const ex = bx + ux * L + q.dx * 5 + o, ez = bz + uz * L + q.dz * 5 - o, mx = (bx + ux * L + ex) / 2, mz = (bz + uz * L + ez) / 2, l = Math.hypot(ex - bx - ux * L, ez - bz - uz * L);
            this._poe('caixas', mx, c.y + 0.03, mz, [0, Math.atan2(ex - bx - ux * L, ez - bz - uz * L), 0], [0.025, 0.025, l], 'pneu', 0x222222, 2); }
          this._entulho(bx, c.y, bz, H(k, 45), 0.35); }
      }
    }
  }

  // variante de dano (sorteada pela semente do lugar). tipo: inteiro | batido | queimado | ferrugem | capotado
  _variante(s, tipo) {
    const o = { tipo, f: 0, cf: 0, ct: 0, sd: s() };
    if (tipo === 'batido') { const u = s(); if (u < 0.55) o.cf = 0.6 + s() * 0.4; else if (u < 0.8) o.ct = 0.55 + s() * 0.45; else { o.cf = 0.45 + s() * 0.4; o.ct = 0.35 + s() * 0.4; }
      o.f |= s() < 0.7 ? DANO.vidro : DANO.semVidro; if (s() < 0.3) o.f |= DANO.ladoE; if (s() < 0.35) o.f |= DANO.murcho; if (s() < 0.45) o.f |= DANO.portaE; if (s() < 0.25) o.f |= DANO.portaD; if (s() < 0.15) o.f |= DANO.mala; }
    else if (tipo === 'queimado') { o.f = DANO.semVidro | DANO.semPneu | (s() < 0.6 ? DANO.teto : 0) | (s() < 0.3 ? DANO.portaE : 0); if (s() < 0.35) o.cf = 0.3 + s() * 0.5; }
    else if (tipo === 'ferrugem') o.f = DANO.murcho | (s() < 0.6 ? DANO.vidro : 0) | (s() < 0.35 ? DANO.portaE : 0) | (s() < 0.25 ? DANO.mala : 0);
    else if (tipo === 'capotado') { o.f = DANO.teto | DANO.vidro | (s() < 0.5 ? DANO.semPneu : 0) | (s() < 0.4 ? DANO.portaD : 0); if (s() < 0.5) o.cf = 0.3 + s() * 0.5; o.capota = s() < 0.5 ? 'teto' : 'lado'; o.lado = s() < 0.5 ? 1 : -1; }
    return o;
  }
  _tipoCarro(s, T) { // mistura por tipo de rua
    const u = s(), p = T.principal ? [0.2, 0.48, 0.7, 0.85] : T.comercial ? [0.22, 0.5, 0.72, 0.87] : [0.3, 0.47, 0.64, 0.89];
    return u < p[0] ? 'inteiro' : u < p[1] ? 'batido' : u < p[2] ? 'queimado' : u < p[3] ? 'ferrugem' : 'capotado';
  }
  // comprimento do carro amassado (frente zf, traseira zr no eixo do carro)
  // modelo do Meshy de cada carro (sem sorteio novo): A = sedã batido (girado quando a batida é atrás), B = hatch abandonado
  _mod(v) { const mod = v.tipo === 'batido' ? 0 : v.tipo === 'inteiro' || v.tipo === 'ferrugem' ? 1 : v.sd < 0.55 ? 0 : 1; return { mod, gira: mod === 0 && v.ct > v.cf }; }
  // comprimento do carro amassado (frente zf, traseira zr no eixo do carro) — usado para POSICIONAR (não mudar: ids e lugares dos carros)
  _zf(v) { return 2.14 - 0.825 * v.cf * v.cf; } _zr(v) { return -2.14 + 0.825 * v.ct * v.ct; } // = ponta do amassado do shader (2,15 − 1,5·c·0,55·c)
  // carcaça em (x, z) de frente ry (x, z = centro do retângulo ocupado no chão). estado: 0 civil, 2 viatura, 3 resgate.
  // v = _variante(). id estável (listaCarros). Colisor do tamanho do carro amassado / capotado.
  _carro(x, y, z, ry, estado, cor, s, v, id) {
    const T = v.tipo, f = v.f, cel = T === 'queimado' ? 'carroQueimado' : estado === 2 ? 'carroPolicia' : estado === 3 ? 'carroAmbulancia' : T === 'ferrugem' ? 'carroFerrugem' : 'carroSujo';
    const van = estado === 3 && !v.capota, sy = van ? 1.25 : 1, sz = van ? 1.08 : 1;
    const corF = T === 'queimado' ? [0.9, 0.86, 0.82] : estado >= 2 ? [0.95, 0.95, 0.95] : T === 'ferrugem' ? cor.map((c, i) => c * 0.45 + [0.75, 0.7, 0.62][i] * 0.55) : cor;
    const drop = f & DANO.semPneu ? 0.1 : f & DANO.murcho ? 0.13 : 0, cy = Math.cos(ry), sy0 = Math.sin(ry);
    const dano = new Float32Array([v.cf, v.ct, f, v.sd]), ex = { dano, carId: id };
    // r3b: no engavetamento o colisor recua 0,45 m em cada ponta amassada (as carcaças se encaixam na batida): entre um carro e o próximo
    // fica um vão de ~0,95 m por onde zumbi (raio 0,3) e jogador passam — antes a fila de colisores encostados virava muro e prendia zumbi
    const eng = this._grupo && this._grupo[0] === 'e', zf = this._zf(v) * sz, zr = this._zr(v) * sz;
    const zfC = zf - (eng && v.cf > 0.3 ? 0.45 : 0) * sz, zrC = zr + (eng && v.ct > 0.3 ? 0.45 : 0) * sz, zc = (zfC + zrC) / 2, hz = (zfC - zrC) / 2;
    if (this._locais) this._locais.push([x, z, this._grupo]);
    // r3: modelo do Meshy (sem sorteio novo: usa a semente já sorteada) — A = sedã batido, B = hatch abandonado
    { const m = this._mod(v); ex.mod = m.mod; ex.gira = m.gira; } const hxC = ex.mod ? 0.85 : 0.88; // meia largura da carcaça
    let col;
    if (v.capota === 'teto') {
      const pt = (s() - 0.5) * 0.06, tb = (s() - 0.5) * 0.08; ex.pz = [x, y, z, ry, pt, tb, 't', 0];
      this._poe('carros', x, y + 1.13, z, [pt, ry, PI + tb], [1, 1, 1], cel, corF, 0, ex);
      col = this._colisor(x - sy0 * zc, y + 0.58, z - cy * zc, hxC, 0.58, hz, ry);
    } else if (v.capota === 'lado') {
      const l = v.lado, ox = l * 0.71; // centro do retângulo no chão: desloca 0,71 m no eixo x do carro
      ex.pz = [x, y, z, ry, 0, 0, 'l', l];
      this._poe('carros', x + cy * ox, y + 0.89, z - sy0 * ox, [0, ry, l * PI / 2], [1, 1, 1], cel, corF, 0, ex);
      col = this._colisor(x + sy0 * zc, y + 0.9, z + cy * zc, 0.71, 0.9, hz, ry);
    } else {
      const tomb = f & DANO.murcho ? (s() - 0.5) * 0.06 : 0; ex.pz = [x, y, z, ry, (v.cf - v.ct) * 0.03, tomb, 'n', 0];
      this._poe('carros', x, y - drop, z, [(v.cf - v.ct) * 0.03, ry, tomb], [1, sy, sz], cel, corF, 0, ex);
      col = this._colisor(x + sy0 * zc, y + 0.75 * sy - drop, z + cy * zc, hxC, 0.62 * sy, hz, ry);
    }
    col.carId = id;
    const dn = T === 'inteiro' ? 0 : T === 'batido' ? 1 : T === 'queimado' ? 2 : T === 'capotado' ? 3 : 4;
    this._bolsa(x, z).carros.push({ id, x: +x.toFixed(2), y: +y.toFixed(3), z: +z.toFixed(2), ry: +ry.toFixed(4), dano: dn, tipo: T, estado, cor: corF.map(c => +c.toFixed(3)), capota: v.capota || null });
    // chão em volta
    if (T === 'queimado') { this._decalChao(x, y, z, ry, 3.6, 5.8, 'queimado', 0xffffff, 1, 1); for (let k = 0; k < 2; k++) this._planoChao(x + (s() - 0.5) * 3, y, z + (s() - 0.5) * 3, s() * 6, 1.2, 1.2, 'cacos'); }
    else if (T !== 'inteiro' && s() < 0.8) { const fz = v.cf > v.ct ? zf + 0.6 : zr - 0.6; this._planoChao(x + sy0 * fz + (s() - 0.5), y, z + cy * fz + (s() - 0.5), s() * 6, 1.4, 1.4, 'cacos'); }
    if (T !== 'inteiro' && s() < 0.5) this._decalChao(x + (s() - 0.5), y, z + (s() - 0.5), s() * 6, 2, 1.6, 'oleo', 0xffffff, 1, 0.95);
    if (T === 'batido' && v.cf > 0.5 && s() < 0.6) this._entulho(x + sy0 * (zf + 0.8), y, z + cy * (zf + 0.8), s(), 0.2);
  }
  _ok(x, z, r, ign) { const c = this.alturaChao(x, z); return c && c.onde === 'rua' && this._livre(x, z, r, ign) && !this._naPorta(x, z, r); }
  _corCarro(s) { const P = [[0.8, 0.8, 0.8], [0.25, 0.25, 0.27], [0.55, 0.16, 0.14], [0.2, 0.3, 0.5], [0.62, 0.62, 0.6], [0.3, 0.42, 0.32], [0.7, 0.58, 0.3]]; return P[Math.floor(s() * P.length)]; }
  // retângulo do carro (centro x, z; ±0,9 × ±2,1) livre de obstáculos/portas, dentro da rua ri e longe dos outros carros do trecho
  _cabe(x, z, ry, ri, hw, o = {}) {
    const cy = Math.cos(ry), sy = Math.sin(ry), e = this.est; e.carTent = (e.carTent || 0) + 1;
    if (!this._ok(x, z, 1.2, o.ign)) { e.carFalhaCentro = (e.carFalhaCentro || 0) + 1; return false; }
    for (const [a, b] of [[0.9, 2.1], [-0.9, 2.1], [0.9, -2.1], [-0.9, -2.1], [0, 2.1], [0, -2.1]]) { const px = x + cy * a + sy * b, pz = z - sy * a + cy * b;
      if (!this._livre(px, pz, 0.3, o.ign) || this._naPorta(px, pz, 0.3)) { e.carFalhaObst = (e.carFalhaObst || 0) + 1; return false; }
      if (o.frenteFora && b > 0) continue; // batido no poste: a frente pode passar do meio-fio
      const r = this.W.nearestRoad(px, pz, 20); if (r.i !== ri || r.d > hw + 0.15) { e.carFalhaBorda = (e.carFalhaBorda || 0) + 1; return false; } }
    if (this._locais) for (const [ox, oz, g] of this._locais) if ((g == null || g !== o.grupo) && Math.hypot(ox - x, oz - z) < 4.2) { e.carFalhaVizinho = (e.carFalhaVizinho || 0) + 1; return false; }
    e.carOk = (e.carOk || 0) + 1; return true;
  }
  _id(ri, k, slot, n) { return `r${ri}k${Math.floor(k)}v${slot}n${n}`; }
  // engavetamento: 2–4 carros em fila, um batido na traseira do outro (encostados), ocupando UM lado; o outro lado fica livre
  _engavetamento(ri, k, q, hw, y, slot) {
    const s = rnd(hu(ri, k, 101)), side = s() < 0.5 ? 1 : -1, n = 2 + Math.floor(s() * 2.6), off = hw - 1.5, base = q.ry + (s() < 0.5 ? 0 : PI), fw = base === q.ry ? 1 : -1;
    const grupo = `e${ri}_${k}`; let ant = null, along = (n - 1) / 2 * 3.2 * fw, feitos = 0;
    for (let j = 0; j < n; j++) {
      const ult = j === n - 1, prim = j === 0, u = s();
      const v = u < 0.18 ? this._variante(s, 'queimado') : u < 0.3 && !prim ? this._variante(s, 'capotado') : this._variante(s, 'batido');
      if (v.tipo !== 'capotado') { v.cf = prim ? (s() < 0.5 ? 0.5 + s() * 0.4 : 0) : 0.6 + s() * 0.4; v.ct = ult ? 0 : 0.5 + s() * 0.5; }
      const yaw = base + (s() - 0.5) * (v.capota ? 1.2 : 0.45);
      if (ant) along -= fw * (-this._zr(ant) + this._zf(v) + 0.05);
      const lat = off + (s() - 0.5) * 0.5, x = q.x + q.dx * along + q.nx * side * lat, z = q.z + q.dz * along + q.nz * side * lat;
      if (!this._cabe(x, z, yaw, ri, hw, { grupo })) { ant = null; along -= fw * 1.5; continue; }
      this._grupo = grupo; this._carro(x, y, z, yaw, s() < 0.08 ? 2 : 0, this._corCarro(s), s, v, this._id(ri, k, slot, j)); this._grupo = null; feitos++;
      ant = v; }
    if (feitos) { this._decalChao(q.x + q.nx * side * off * 0.5, y, q.z + q.nz * side * off * 0.5, q.ry, 1.4, 9, 'pneuMarca', 0xffffff, 1, 0.85);
      this._entulho(q.x + q.nx * side * (off - 2.4), y, q.z + q.nz * side * (off - 2.4), s(), 0.35);
      for (let j = 0; j < 3; j++) this._planoChao(q.x + q.dx * (s() - 0.5) * 8 + q.nx * side * (off - 1.5 - s()), y, q.z + q.dz * (s() - 0.5) * 8 + q.nz * side * (off - 1.5 - s()), s() * 6, 1.3, 1.3, 'cacos'); }
  }
  _largado(ri, k, q, hw, y, n, slot) { // carro(s) largado(s) junto ao meio-fio (o 1º às vezes batido no poste)
    const s = rnd(hu(ri, k, 202)), T = this.tipoRua[ri];
    for (let j = 0; j < n; j++) {
      if (j === 0 && hw >= 3.4 && s() < 0.45 && this._contraPoste(ri, k, q, hw, y, slot)) continue;
      const side = s() < 0.5 ? 1 : -1, off = hw - 1.15, ds = (j - (n - 1) / 2) * 9 + (s() - 0.5) * 3, x = q.x + q.dx * ds + q.nx * side * off, z = q.z + q.dz * ds + q.nz * side * off;
      const v = this._variante(s, this._tipoCarro(s, T)), ry = q.ry + (s() < 0.5 ? 0 : PI) + (s() - 0.5) * (v.capota ? 0.8 : 0.25);
      if (hw < 2.9 || !this._cabe(x, z, ry, ri, hw)) continue; // rua de 5,8 m: sobram ≥ 3,7 m livres
      const u = s(), est = v.capota ? 0 : u < 0.06 ? 2 : u < 0.1 ? 3 : 0;
      this._carro(x, y, z, ry, est, this._corCarro(s), s, v, this._id(ri, k, slot, j));
    }
  }
  // batido de frente num poste de luz da calçada (o poste é do mundo: o carro encosta nele, amassado na frente)
  _contraPoste(ri, k, q, hw, y, slot) {
    const lp = this._postePerto(q.x, q.z, 12); if (!lp) return false;
    const vx = lp[0] - q.x, vz = lp[1] - q.z, t = vx * q.dx + vz * q.dz, lat = vx * q.nx + vz * q.nz, side = Math.sign(lat);
    if (Math.abs(t) > 10 || Math.abs(Math.abs(lat) - (hw + 0.45)) > 0.6) return false;
    const s = rnd(hu(ri, k, 404)), dir = s() < 0.5 ? 1 : -1, ang = 0.42 + s() * 0.2;
    const ry = Math.atan2(q.dx * dir, q.dz * dir) - dir * side * ang; // vira para o lado do poste
    const v = this._variante(s, s() < 0.25 ? 'queimado' : 'batido'); v.cf = 0.75 + s() * 0.25; v.ct = 0;
    const zf = this._zf(v), fx = Math.sin(ry), fz = Math.cos(ry), x = lp[0] - fx * (zf + 0.2), z = lp[1] - fz * (zf + 0.2);
    if (!this._cabe(x, z, ry, ri, hw, { ign: lp, frenteFora: true })) return false;
    this._carro(x, y, z, ry, 0, this._corCarro(s), s, v, this._id(ri, k, slot, 'p'));
    this._entulho(lp[0] - fx * 0.3, CURB, lp[1] - fz * 0.3, s(), 0.15);
    return true;
  }
  _postePerto(x, z, r) { let best = null, bd = r; const gx = Math.floor(x / 8), gz = Math.floor(z / 8), n = Math.ceil(r / 8);
    for (let dx = -n; dx <= n; dx++) for (let dz = -n; dz <= n; dz++) for (const l of this.postes.get((gx + dx) * 10007 + gz + dz) || []) { const d = Math.hypot(l[0] - x, l[1] - z); if (d < bd) { bd = d; best = l; } }
    return best; }
  _barricada(ri, k, q, hw, y, slot) { // sacos de areia + tábuas + móveis + tambor (+ carro de través/de lado) de UM meio-fio até no máx. largura − 2,6 m
    const s = rnd(hu(ri, k, 303)), side = s() < 0.5 ? 1 : -1, livre = 2.6, comp = Math.max(0, Math.min(hw * 2 - livre, hw * 2 * (0.5 + s() * 0.2)));
    if (comp < 2) return;
    const yaw = q.ry; // x local = ao longo da fileira (atravessada na rua, na direção da normal)
    // centro da fileira: começa no meio-fio do lado `side` e vai até `comp`
    const c0 = hw - 0.4 - comp / 2, cx = q.x + q.nx * side * c0, cz = q.z + q.nz * side * c0;
    const pts = [[cx, cz], [q.x + q.nx * side * (hw - 0.6), q.z + q.nz * side * (hw - 0.6)], [q.x + q.nx * side * (hw - 0.4 - comp), q.z + q.nz * side * (hw - 0.4 - comp)]];
    if (!pts.every(([x, z]) => this._ok(x, z, 0.4))) return;
    // sacos de areia: 2 camadas (blocos achatados), um pouco desalinhados
    const n = Math.max(2, Math.round(comp / 0.62));
    for (let cam = 0; cam < 2; cam++) for (let j = 0; j < n - cam; j++) {
      const t = (j + 0.5 + cam * 0.5) / n - 0.5, x = cx + q.nx * side * t * comp + q.dx * (s() - 0.5) * 0.08, z = cz + q.nz * side * t * comp + q.dz * (s() - 0.5) * 0.08;
      this._poe('blocos', x, y + 0.13 + cam * 0.24, z, [(s() - 0.5) * 0.1, yaw + (s() - 0.5) * 0.25, (s() - 0.5) * 0.1], [0.66, 0.36, 0.42], 'sacoAreia', 0xffffff, 0);
    }
    // tábuas apoiadas atrás + tambor numa ponta
    for (let j = 0; j < Math.min(5, Math.floor(comp / 0.8)); j++) { const t = (j + 0.5) / Math.floor(comp / 0.8) - 0.5, x = cx + q.nx * side * t * comp - q.dx * 0.32, z = cz + q.nz * side * t * comp - q.dz * 0.32;
      this._poe('caixas', x, y + 0.7, z, [0.38 + (s() - 0.5) * 0.2, yaw + (s() - 0.5) * 0.3, (s() - 0.5) * 0.15], [0.22, 1.5, 0.035], 'madeira', 0xffffff, 1); }
    // móveis empilhados atrás dos sacos (sofá, guarda-roupa deitado, geladeira) — dentro da faixa da fileira
    for (let j = 0; j < 2; j++) { const t = (s() - 0.5) * 0.7, x = cx + q.nx * side * t * comp - q.dx * 0.95, z = cz + q.nz * side * t * comp - q.dz * 0.95, u = s();
      if (u < 0.4) this._sofa(x, y, z, yaw + (s() - 0.5) * 0.5, s);
      else if (u < 0.7) this._poe('caixas', x, y + 0.3, z, [0, yaw + (s() - 0.5) * 0.4, 0], [1.6, 0.6, 0.55], 'compensado', 0x9a7a5a, 0);
      else this._poe('caixas', x, y + 0.36, z, [PI / 2 * 0.97, yaw + (s() - 0.5) * 0.6, 0], [0.62, 1.6, 0.66], 'ferrugem', 0xd8d4cc, 0); }
    this._colisor(cx - q.dx * 0.95, y + 0.4, cz - q.dz * 0.95, comp / 2 * 0.85, 0.4, 0.45, yaw);
    const tx = cx - q.nx * side * (comp / 2 - 0.4) + q.dx * 0.9, tz = cz - q.nz * side * (comp / 2 - 0.4) + q.dz * 0.9;
    if (this._ok(tx, tz, 0.3)) { this._poe('cil', tx, y + 0.45, tz, [0, s() * 6, 0], [0.58, 0.9, 0.58], 'tambor', s() < 0.5 ? 0xffffff : 0xb05a40, 1); this._colisor(tx, y + 0.45, tz, 0.29, 0.45, 0.29, 0); }
    this._colisor(cx, y + 0.42, cz, comp / 2, 0.42, 0.3, yaw); // eixo x local = ao longo da fileira
    // carro de través atrás da fileira (às vezes, queimado ou tombado de lado), do mesmo lado
    if (s() < 0.7) { const ds = 5.5, ry = q.ry + PI / 2 * (0.75 + s() * 0.2), xr = q.x - q.dx * ds + q.nx * side * (hw - 2.35), zr = q.z - q.dz * ds + q.nz * side * (hw - 2.35);
      const v = this._variante(s, s() < 0.5 ? 'queimado' : s() < 0.5 ? 'capotado' : 'ferrugem'); if (v.capota) v.capota = 'lado';
      if (this._cabe(xr, zr, ry, ri, hw)) this._carro(xr, y, zr, ry, 0, this._corCarro(s), s, v, this._id(ri, k, slot, 'b')); }
    this._decalChao(cx, y, cz, s() * 6, comp + 1.5, 3, 'sujeira', 0xffffff, 1, 0.8);
    this._planoChao(cx + q.dx * 1.2, y, cz + q.dz * 1.2, s() * 6, 1.4, 1.4, 'papel', 0xffffff, 1);
  }
  // caçamba virada junto ao meio-fio (colisor baixo; fica na faixa de estacionamento)
  _cacamba(ri, k, hw, y, s0, s1) {
    const s = rnd(hu(ri, k, 505)), sM = s0 + 6 + s() * (s1 - s0 - 12); if (sM > s1 - 4) return;
    const q = this._naRua(ri, sM), side = s() < 0.5 ? 1 : -1, off = hw - 1.0, x = q.x + q.nx * side * off, z = q.z + q.nz * side * off, ry = q.ry + (s() - 0.5) * 0.5;
    if (!this.naArea(x, z) || !this._longeDeCruzamento(x, z, ri, 6)) return;
    const c = Math.cos(ry), sn = Math.sin(ry);
    for (const [a, b] of [[0.7, 1.1], [-0.7, 1.1], [0.7, -1.1], [-0.7, -1.1], [0, 0]]) { const px = x + c * a + sn * b, pz = z - sn * a + c * b; if (!this._ok(px, pz, 0.25)) return; }
    if (this._locais) for (const [ox, oz] of this._locais) if (Math.hypot(ox - x, oz - z) < 4) return;
    if (this._locais) this._locais.push([x, z, null]);
    // de lado: comprimento ao longo da rua, boca virada para a calçada
    this._poe('caixas', x, y + 0.62, z, [0, ry, side * PI / 2 * 0.94], [1.15, 1.25, 1.9], 'cacamba', 0xffffff, 0);
    this._poe('caixas', x - c * side * 1.05, y + 0.04, z + sn * side * 1.05, [0, ry + (s() - 0.5) * 0.4, (s() - 0.5) * 0.1], [1.25, 0.05, 1.9], 'cacamba', 0xd0d0d0, 1);
    this._colisor(x, y + 0.6, z, 0.65, 0.6, 0.97, ry);
    const ox = x - c * side * 2, oz = z + sn * side * 2;
    this._sacosLixo(x - c * side * 1.7 + sn * 0.8, y, z + sn * side * 1.7 + c * 0.8, s());
    for (let j = 0; j < 3; j++) this._planoChao(ox + (s() - 0.5) * 2.4, y, oz + (s() - 0.5) * 2.4, s() * 6, 1.1, 1.1, s() < 0.5 ? 'lixo' : 'papel', 0xffffff, 1);
    this._entulho(x - c * side * 1.4 - sn * 1.2, y, z + sn * side * 1.4 - c * 1.2, s(), 0.35);
  }
  // ônibus batido (marco da amostra): atravessado num lado da avenida, frente baixa e amassada, janelas estouradas, meio queimado
  _achaOnibus() {
    for (const ri of RUAS_AMOSTRA) { const R0 = this.roads[ri], hw = R0[1] / 2; if (!this.tipoRua[ri].principal || hw < 4.5) continue;
      const Lt = this.compr[ri][this.compr[ri].length - 1];
      for (let k = 0; (k + 1) * CELULA < Lt; k++) for (const side of [1, -1]) {
        const q = this._naRua(ri, k * CELULA + 24), off = hw - 2.0, ry = q.ry + side * 0.05, x = q.x + q.nx * side * off, z = q.z + q.nz * side * off;
        if (!this.naArea(x, z) || !this._longeDeCruzamento(x, z, ri, 8)) continue;
        const c = Math.cos(ry), sn = Math.sin(ry); let ok = true;
        for (const a of [-1.35, 0, 1.35]) for (const b of [-5.8, -3, 0, 3, 5.8]) { const px = x + c * a + sn * b, pz = z - sn * a + c * b, r = this.W.nearestRoad(px, pz, 20);
          if (!this._ok(px, pz, 0.05) || r.i !== ri || r.d > hw + 0.1) { ok = false; break; } }
        if (ok) return { ri, k, x, z, ry, side };
      } }
    return null;
  }
  // prédios queimados com fumaça: entre 80 e 220 m da praça, dentro da amostra, ≥ 110 m um do outro (menor hash primeiro)
  _fazFumaca() {
    const W = this.W, n = this.L === 0 ? 2 : 3, cand = [];
    for (const b of W.buildings) { const d = Math.hypot(b.cx - PRACA_C[0], b.cz - PRACA_C[1]); if (d < 50 || d > 170 || !this.naArea(b.cx, b.cz)) continue; cand.push([hu(b.id, 909), b]); }
    cand.sort((a, b) => a[0] - b[0]); this.fumacaIds = new Set(); this.fumacaPos = [];
    for (const [, b] of cand) { if (this.fumacaPos.length >= n) break; if (this.fumacaPos.some(([x, z]) => Math.hypot(x - b.cx, z - b.cz) < 80)) continue;
      this.fumacaIds.add(b.id); this.fumacaPos.push([b.cx, b.cz, (b.h || b.FL * 3 || 6) + 1]); }
    const F = this.fumaca; F.comeca(); const nP = this.L === 0 ? 11 : 15;
    this.fumacaPos.forEach(([x, z, y], j) => { for (let k = 0; k < nP; k++) { const it = { m: new Float32Array(_m.compose(_p.set(x + (hu(j, k, 1) - 0.5) * 3, y, z + (hu(j, k, 2) - 0.5) * 3), _q.identity(), _s.setScalar(6 + hu(j, k, 3) * 4)).elements),
      cel: this.cel.fumaca, cor: [0.42, 0.4, 0.39], up: k / nP + hu(j, k, 4) * 0.05 }; F.poe(it); } });
    F.fecha();
  }
  _onibus(o, y) {
    const s = rnd(hu(o.ri, o.k, 606)), { x, z, ry } = o, c = Math.cos(ry), sn = Math.sin(ry), at = (a, b) => [x + c * a + sn * b, z - sn * a + c * b];
    if (this._locais) this._locais.push([x, z, null], [...at(0, 4.5), null], [...at(0, -4.5), null]);
    const pit = 0.045; // frente afundada (roda dianteira quebrada)
    this._poe('caixas', x, y + 1.72, z, [pit, ry, 0.03], [2.5, 2.6, 11], 'onibus', 0xffffff, 0);
    let p = at(0, 5.56); this._poe('caixas', p[0], y + 1.25, p[1], [pit + 0.3, ry, 0.05], [2.4, 1.6, 0.25], 'carroQueimado', 0xffffff, 0); // frente amassada
    p = at(0, -5.4); this._poe('caixas', p[0], y + 0.55, p[1], [0, ry, 0], [2.4, 0.3, 0.3], 'pneu', 0x444444, 0);
    for (const [a, b, ok] of [[1.1, 3.6, false], [-1.1, 3.6, true], [1.1, -3.4, true], [-1.1, -3.4, true]]) { if (!ok) continue; p = at(a, b);
      this._poe('cil', p[0], y + 0.48, p[1], [0, ry, PI / 2], [1.0, 0.3, 1.0], 'pneu', 0xffffff, 0); }
    this._colisor(x, y + 1.45, z, 1.28, 1.45, 5.6, ry);
    // chão: queimado embaixo da frente, cacos, entulho e papel em volta, marca de pneu de quem freou
    p = at(0, 3); this._decalChao(p[0], y, p[1], ry, 4, 6, 'queimado', 0xffffff, 0, 1);
    for (let j = 0; j < 6; j++) { p = at((s() - 0.5) * 5, (s() - 0.5) * 13); this._planoChao(p[0], y, p[1], s() * 6, 1.4, 1.4, j % 2 ? 'cacos' : 'papel', 0xffffff, 1); }
    p = at(0.6, 6.8); this._entulho(p[0], y, p[1], s(), 0.6);
    p = at(0, -9); this._decalChao(p[0], y, p[1], ry, 1.6, 8, 'pneuMarca', 0xffffff, 1, 0.9);
    // fuligem subindo do teto (meio queimado)
    p = at(0, 2.5); this._poe('manchas', p[0], y + 3.03, p[1], [-PI / 2, ry, 0], [2.4, 6, 1], 'queimado', 0xffffff, 0, { up: 1 });
  }
  _sofa(x, y, z, ry, s) { const cor = [0x7a5a4a, 0x4a5a6a, 0x6a6a4a][Math.floor(s() * 3)], c = Math.cos(ry), sn = Math.sin(ry);
    this._poe('caixas', x, y + 0.22, z, [0, ry, 0], [1.8, 0.44, 0.8], 'lona', cor, 0);
    this._poe('caixas', x - sn * 0.32, y + 0.6, z - c * 0.32, [-0.15, ry, 0], [1.8, 0.6, 0.18], 'lona', cor, 0);
    for (const l of [-1, 1]) this._poe('caixas', x + c * l * 0.85, y + 0.5, z - sn * l * 0.85, [0, ry, 0], [0.18, 0.4, 0.8], 'lona', cor, 0); }
  _sacosLixo(x, y, z, sd) { const s = rnd(sd), n = 2 + Math.floor(s() * 4), cores = [0x46464c, 0x3a4c32, 0x34445c, 0x5c5c62];
    for (let j = 0; j < n; j++) { const a = s() * 6.28, r = s() * 0.45, sc = 0.45 + s() * 0.3, px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, rot = [(s() - 0.5) * 0.5, s() * 6, (s() - 0.5) * 0.5], cor = cores[Math.floor(s() * cores.length)];
      if (!this._naPorta(px, pz, sc / 2)) this._poe('blocos', px, y + sc * 0.3, pz, rot, [sc, sc * 0.85, sc * 0.9], 'sacoLixo', cor, 1); }
    this._planoChao(x + 0.3, y, z - 0.2, s() * 6, 0.9, 0.9, 'lixo'); }
  _entulho(x, y, z, sd, tam) { const s = rnd(sd), n = 4 + Math.floor(s() * 5 * tam + 2), tij = s() < 0.4, porta = (px, pz, r) => this._naPorta(px, pz, r); // peça que cairia na faixa de uma porta: não vai
    { const r0 = 0.7 * tam + 0.2, a = s() * 6; if (!porta(x, z, r0)) this._poe('blocos', x, y + 0.04 * tam, z, [0, a, 0], [1.4 * tam + 0.4, 0.28 * tam, 1.1 * tam + 0.4], tij ? 'tijolo' : 'entulho', 0xffffff, 1); }
    for (let j = 0; j < n; j++) { const a = s() * 6.28, r = s() * (0.4 + tam), sc = 0.12 + s() * 0.28 * (0.5 + tam), rx = s() * 3, ry = s() * 6, rz = s() * 3, sy = sc * (0.5 + s() * 0.6), c = s() < 0.35 ? 'tijolo' : 'entulho';
      const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r; if (!porta(px, pz, sc / 2)) this._poe('blocos', px, y + sc * 0.3, pz, [rx, ry, rz], [sc, sy, sc], c, 0xffffff, 1); }
    if (s() < 0.5) { const px = x + (s() - 0.5), pz = z + (s() - 0.5), ry = s() * 6, rz = (s() - 0.5) * 0.3, l = 1.2 + s(); this._poe('caixas', px, y + 0.06, pz, [0.1, ry, rz], [0.14, 0.04, l], 'madeira', 0xffffff, 1); }
    this._decalChao(x, y, z, s() * 6, 1.6 + tam * 1.5, 1.6 + tam * 1.5, 'sujeira', 0xffffff, 2, 0.8); }
  _pneu(x, y, z, sd) { const s = rnd(sd), deitado = s() < 0.6;
    if (deitado) this._poe('cil', x, y + 0.11, z, [0, s() * 6, 0], [0.62, 0.22, 0.62], 'pneu', 0xffffff, 1);
    else this._poe('cil', x, y + 0.3, z, [PI / 2, s() * 6, (s() - 0.5) * 0.4], [0.62, 0.22, 0.62], 'pneu', 0xffffff, 1);
    if (s() < 0.4) this._poe('cil', x + 0.3, y + 0.33, z + 0.1, [0.15, s() * 6, 0.1], [0.62, 0.22, 0.62], 'pneu', 0xffffff, 1); }

  // ---------------------------------------------------------------- prédios (fachadas)
  _gerarPredio(b) {
    if (this.feitoPredio.has(b.id)) return; this.feitoPredio.add(b.id);
    if (!this.naArea(b.cx, b.cz)) return;
    const W = this.W, H = (...a) => hu(b.id, 777, ...a), loja = !!(b.info && b.info.isShop), queimado = H(1) < 0.22 || this.fumacaIds.has(b.id), saqueado = loja && H(2) < 0.75;
    const res = !loja, fach = this.fachPraca.get(b.id), desabou = H(3) < 0.35; // desabou: um canto do prédio caiu (desenho + entulho no chão)
    // paredes externas: térreo, 1º e 2º andar (2º: só janelas/fuligem), muros; marca as pontas de cada face (cantos)
    const lista = [];
    for (const e of b.edges) for (let i = 0; i < e.ns; i++) for (let f = 0; f < Math.min(3, b.FL); f++) { const ch = W.chunks[e.ids[i * b.FL + f]]; if (ch) lista.push([ch, i === 0 || i === e.ns - 1, f === b.FL - 1]); }
    for (const ch of b.muro || []) lista.push([ch, false, true]);
    let cantoFeito = false;
    for (const [ch, canto, topo] of lista) {
      if (ch.kind !== 0 || !ch.alive) continue;
      if (fach && !ch.muro && fach.has(ch.e)) continue; // frente com letreiro da praça
      const n = this._normalFora(ch, b); if (!n) continue;
      if (!ch.muro && W.insideBuilding(ch.x + n[0] * 0.7, ch.z + n[1] * 0.7, 0)) continue; // encostada no vizinho
      const h = (...a) => H(ch.id, ...a), t = ch.t, ehJanela = t === 'win' || t === 'winB', ehLoja = t === 'shop', alto = ch.f >= 2;
      const fx = (u, v, dz = 0.012) => { _v.set(u * ch.sx, v * ch.sy, 0).applyQuaternion(ch.q); return [ch.x + _v.x + n[0] * (ch.sz / 2 + dz), ch.y + _v.y, ch.z + _v.z + n[1] * (ch.sz / 2 + dz)]; };
      const ryF = Math.atan2(n[0], n[1]); // o quadro (+z) olha para fora
      const dec = (u, v, w, hh, cel, forca = 1, classe = 2) => { const p = fx(u, v); return this._poe('manchas', p[0], p[1], p[2], [0, ryF, 0], [w, hh, 1], cel, 0xffffff, classe, { up: forca, ch }); };
      const chao = (u, dist, r = 0.3) => { const p = fx(u, -0.5, dist), c = this.alturaChao(p[0], p[2]); return c && c.onde !== 'rua' && !this._naPorta(p[0], p[2], r) ? [p[0], c.y, p[2]] : null; };
      if (alto && !ehJanela) continue;
      if (t === 'door') { // porta arrombada (desenho) + lascas finas no chão (sem colisor)
        if (h(1) < 0.45) { dec(0, 0, ch.sx * 0.95, ch.sy * 0.98, 'portaArrombada', 1, 1);
          const p = fx(0.1, -0.5, 0.5); const c = this.alturaChao(p[0], p[2]); if (c) for (let j = 0; j < 3; j++) this._poe('caixas', p[0] + (h(2 + j) - 0.5) * 0.9, c.y + 0.02, p[2] + (h(5 + j) - 0.5) * 0.9, [0, h(8 + j) * 6, 0], [0.1, 0.03, 0.5 + h(11 + j) * 0.5], 'madeira', 0xffffff, 2); }
        else if (h(1) < 0.7) dec(0, 0.42, ch.sx * 0.9, ch.sy * 0.2, 'escorrido', 0.8);
        continue; }
      if (t === 'roll') { if (h(1) < 0.75) dec(0, 0, ch.sx * 0.98, ch.sy * 0.98, 'portaoAmassado', 1, 1); continue; }
      // umidade na base (quase todas) e escorrido do alto
      if (ch.f === 0 && h(2) < (res ? 0.75 : 0.55)) dec((h(3) - 0.5) * 0.2, -0.5 + 0.2, ch.sx * (0.7 + h(4) * 0.3), ch.sy * 0.42, 'umidade', 0.9);
      if (h(5) < 0.45) dec((h(6) - 0.5) * 0.3, 0.32, ch.sx * 0.8, ch.sy * 0.38, 'escorrido', 0.85);
      // canto que desabou (1 por prédio, no 1º andar da ponta de uma face): desenho grande + monte de entulho no chão embaixo
      if (desabou && !cantoFeito && canto && ch.f === Math.min(1, b.FL - 1) && !ch.muro && h(60) < 0.6) { cantoFeito = true;
        dec(0, 0.05, ch.sx * 1.05, ch.sy * 1.05, 'cantoDesabado', 1, 1); if (ch.f > 0) dec(0, -0.9, ch.sx, ch.sy * 0.6, 'rachaParede', 1, 1);
        const g = chao(0, 1.1, 0.3); if (g) { this._entulho(g[0], g[1], g[2], h(61), 1.1); const g2 = chao(0.3, 2.2, 0.3); if (g2) this._entulho(g2[0], g2[1], g2[2], h(62), 0.6); } }
      if (ehJanela) {
        const [x0, x1, y0, y1] = [-0.25, 0.25, -0.1, 0.3];
        const tapa = !alto && h(7) < (saqueado ? 0.4 : res ? 0.28 : 0.3), quebra = !tapa && h(8) < (queimado ? 0.97 : alto ? 0.6 : 0.78);
        if (quebra) { const p = fx((x0 + x1) / 2, (y0 + y1) / 2, 0.02); // vão escuro recortado com cacos (lido de longe) + trincas em volta
          this._poe('planos', p[0], p[1], p[2], [0, ryF, 0], [ch.sx * (x1 - x0) * 1.02, ch.sy * (y1 - y0) * 1.02, 1], 'janelaQuebrada', 0xffffff, 1, { up: 2, ch });
          if (h(9) < 0.5) dec((x0 + x1) / 2, (y0 + y1) / 2, ch.sx * (x1 - x0) * 1.4, ch.sy * (y1 - y0) * 1.4, 'vidroQuebrado', 0.8); }
        if (tapa) { // tábuas pregadas por fora (3–4, uma às vezes em diagonal)
          const nT = 3 + (h(9) < 0.5 ? 1 : 0), wJ = ch.sx * (x1 - x0), hJ = ch.sy * (y1 - y0);
          for (let j = 0; j < nT; j++) { const diag = j === nT - 1 && h(10) < 0.5, v = y0 + (y1 - y0) * (j + 0.5) / nT, p = fx((h(11 + j) - 0.5) * 0.03, diag ? (y0 + y1) / 2 : v, 0.03);
            _q.setFromAxisAngle(UP, ryF); if (diag || h(15 + j) < 0.4) _q.multiply(_q2.setFromAxisAngle(_v.set(0, 0, 1), diag ? Math.atan2(hJ, wJ) * (h(20) < 0.5 ? 1 : -1) : (h(16 + j) - 0.5) * 0.15));
            this._poe('caixas', p[0], p[1], p[2], _q, [diag ? Math.hypot(wJ, hJ) * 1.02 : wJ * 1.15, 0.17 + h(21 + j) * 0.06, 0.025], h(25) < 0.4 ? 'compensado' : 'madeira', 0xffffff, 1, { ch }); }
        }
        // fuligem subindo da janela: prédio queimado (quase todas) ou janela quebrada (algumas)
        if ((queimado && h(12) < 0.9) || (quebra && h(13) < 0.25)) dec(0, y1 + 0.3, ch.sx * 0.75, ch.sy * 0.8, 'fuligem', 1, 1);
        // cacos na calçada embaixo da janela quebrada do térreo
        if (quebra && ch.f === 0 && h(14) < 0.5) { const g = chao(0, 0.6); if (g) this._planoChao(g[0], g[1], g[2], h(15) * 6, 1.2, 1, 'cacos', 0xffffff, 2); }
      } else if (ehLoja) {
        if (saqueado) { const p = fx(0, -0.02, 0.02); this._poe('planos', p[0], p[1], p[2], [0, ryF, 0], [ch.sx * 0.86, ch.sy * 0.74, 1], 'janelaQuebrada', 0xffffff, 1, { up: 2, ch });
          const g = chao(0, 0.9); if (g) { this._planoChao(g[0], g[1], g[2], h(13) * 6, 1.8, 1.4, 'cacos', 0xffffff, 1); if (h(14) < 0.8) this._planoChao(g[0] + n[0] * 0.8, g[1], g[2] + n[1] * 0.8, h(15) * 6, 1.4, 1.4, h(16) < 0.5 ? 'papel' : 'lixo', 0xffffff, 1);
            if (h(17) < 0.5 && this._livre(g[0], g[2], 0.6)) this._poe('caixas', g[0] + n[0] * 0.3, g[1] + 0.18, g[2] + n[1] * 0.3, [0, h(18) * 6, (h(19) - 0.5) * 0.3], [0.5, 0.36, 0.4], 'compensado', 0xd8c49a, 1); } }
        // letreiro caído: placa deitada na calçada, encostada na fachada (fora da faixa da porta)
        if (ch.f === 0 && h(40) < 0.3) { const g = chao(0.2, 0.45, Math.min(ch.sx * 0.9, 3) / 2 + 0.2); if (g && this._livre(g[0], g[2], 0.5)) this._poe('caixas', g[0], g[1] + 0.55, g[2], [-0.35 - h(41) * 0.2, ryF, (h(42) - 0.5) * 0.3], [Math.min(ch.sx * 0.9, 3), 0.75, 0.05], 'placaCaida', 0xffffff, 1); }
        if (queimado) { dec(0, 0.45, ch.sx, ch.sy * 0.9, 'queimadoParede', 1, 1); dec(0, 0.9, ch.sx * 0.9, ch.sy, 'fuligem', 1, 1); }
      } else { // parede lisa / muro: pichação, descascado, musgo, rachadura, buraco, trepadeira
        const u = h(30);
        if (ch.f === 0 && u < (ch.muro ? 0.3 : 0.16) * (loja ? 1.3 : 1)) { const g = h(31), cel = g < 0.22 ? 'grafSocorro' : g < 0.38 ? 'grafAjuda' : g < 0.56 ? 'grafX' : g < 0.72 ? 'grafSeta' : g < 0.86 ? 'grafCirculo' : 'grafContagem';
          const larg = cel === 'grafSocorro' || cel === 'grafAjuda'; dec((h(32) - 0.5) * 0.2, ch.muro ? 0 : -0.08, larg ? Math.min(ch.sx * 0.9, 2.4) : 1, larg ? Math.min(ch.sx * 0.9, 2.4) / 2 : 1, cel, 0.95); }
        else if (u < 0.36) dec((h(33) - 0.5) * 0.5, (h(34) - 0.5) * 0.4, 1.2 + h(35) * 1.4, 1.2 + h(36) * 1.2, 'descascado', 0.95);
        else if (u < 0.5) dec((h(33) - 0.5) * 0.5, (h(34) - 0.5) * 0.4, 1.4 + h(35) * 1.2, 1.4 + h(36) * 1.2, 'rachaParede', 0.95);
        else if (u < 0.62 && !ch.muro && ch.sx > 1.6) { const r = 1.2 + h(37) * 1.2; dec((h(33) - 0.5) * 0.3, ch.f === 0 ? -0.12 : 0, r, r, 'buracoParede', 1, 1); // buraco na parede + entulho embaixo
          const g = chao(0, 0.6, 0.3); if (g) this._entulho(g[0], g[1], g[2], h(38), ch.f === 0 ? 0.5 : 0.7); }
        if (queimado && h(38) < 0.6) dec(0, 0.2, ch.sx, ch.sy * 0.9, 'queimadoParede', 0.95, 1);
        if (ch.f === 0 && h(39) < (res ? 0.3 : 0.12)) dec((h(40) - 0.5) * 0.4, -0.3, 1.4, 1.1, 'musgo', 0.85);
        // trepadeira subindo: 1–2 quadros recortados encostados na parede
        if (ch.f === 0 && h(41) < (res ? 0.32 : 0.12)) { const w = 1.2 + h(42) * 1.0, hh = Math.min(ch.sy * (ch.muro ? 1 : 1.8), 4.2);
          for (let j = 0; j < (h(43) < 0.5 ? 1 : 2); j++) { const p = fx((h(44 + j) - 0.5) * 0.5, -0.5 + hh / ch.sy / 2, 0.03);
            this._poe('planos', p[0], p[1], p[2], [0, ryF, 0], [w, hh, 1], h(46) < 0.5 ? 'trepadeira' : 'trepadeira2', 0xffffff, 2, { ch }); } }
      }
      // calha caída encostada (térreo de casa com laje)
      if (ch.f === 0 && !ch.muro && t === 'plain' && h(50) < 0.1) { const g = chao(0.3, 0.25, 0.3);
        if (g) this._poe('cil', g[0], g[1] + 1.2, g[2], [0.32, ryF + PI / 2, 0], [0.11, 2.6, 0.11], 'cano', 0xe8e6e0, 1); }
    }
    // portão do muro: folha caída no chão do lado de dentro (baixa, sem colisor) — nunca no vão de passagem
    if (b.muro && b.muro.length > 2 && H(60) < 0.35) {
      const m0 = b.muro[0], n = this._normalFora(m0, b);
      if (n) { const ed = b.edges.find(e => Math.abs(e.ry - m0.ry) < 1e-3) || null; void ed;
        const p = [m0.x - n[0] * 1.1, m0.z - n[1] * 1.1]; const c = this.alturaChao(p[0], p[1]);
        if (c && c.onde === 'terra' && !this._naPorta(p[0], p[1], 0.5)) this._poe('caixas', p[0], c.y + 0.03, p[1], [PI / 2 - 0.04, Math.atan2(n[0], n[1]) + PI / 2 + (H(61) - 0.5) * 0.4, 0], [1.6, 1.4, 0.04], 'ferrugem', 0xffffff, 1); }
    }
  }

  // ---------------------------------------------------------------- terrenos baldios / chão de terra (zonas vazias): mato alto e entulho
  _gerarBaldio(ci, x0, z0) {
    if (this.feitoLote.has(ci)) return; this.feitoLote.add(ci);
    const nat = this.W.nat; if (!nat || !nat.tipoChao) return;
    const D = DENS[this.L];
    for (let gx = 0; gx < CELULA; gx += 4) for (let gz = 0; gz < CELULA; gz += 4) {
      const x = x0 + gx + hu(ci, gx, gz, 1) * 4, z = z0 + gz + hu(ci, gx, gz, 2) * 4; if (!this.naArea(x, z)) continue;
      const tp = nat.tipoChao(x, z); if (!tp || tp > 4) continue; // 1 gramado, 2 baldio, 3 mato alto, 4 terra
      const c = this.alturaChao(x, z); if (!c || c.onde !== 'terra' || c.d < 7) continue;
      if (this.W.insideBuilding(x, z, 4) || !this._livre(x, z, 0.8) || this._naPorta(x, z, 1)) continue;
      const h = (...a) => hu(ci, gx, gz, ...a), u = h(3);
      if (u < 0.55 * D) for (let j = 0; j < 2 + Math.floor(h(4) * 3); j++) this._tufo(x + (h(5 + j) - 0.5) * 3, 0, z + (h(10 + j) - 0.5) * 3, h(15 + j) * 6, 0.6 + h(20 + j) * (tp === 3 ? 0.9 : 0.5), h(25 + j) < 0.3 ? 'capimSeco' : h(25 + j) < 0.45 ? 'mato' : 'capimAlto', 0xffffff, 1);
      else if (u < 0.62) this._entulho(x, 0, z, h(30), 0.6);
      else if (u < 0.67) this._sacosLixo(x, 0, z, h(31));
      else if (u < 0.71) this._pneu(x, 0, z, h(32));
      else if (u < 0.73) { this._poe('cil', x, 0.45, z, [h(33) < 0.5 ? 0 : PI / 2, h(34) * 6, 0], [0.58, 0.9, 0.58], 'tambor', 0xffffff, 1); }
      else if (u < 0.8) this._planoChao(x, 0, z, h(35) * 6, 1.3, 1.3, h(36) < 0.5 ? 'folhas' : 'lixo');
    }
  }

  // ---------------------------------------------------------------- quadro a quadro
  update(cam, real) {
    if (!this.ligado) return;
    this.UT.value += real || 0;
    const x = cam.position.x, z = cam.position.z, L = this.L, W = this.W;
    this.U.value.x = this.U1.value.x = x; this.U.value.y = this.U1.value.y = z; // streaming-v1: faixa dos planos/decalques pela câmera
    // direção e velocidade do movimento (para gerar à frente; dirigindo anda 12+ m/s)
    if (this._px !== undefined && real > 0) { const vx = (x - this._px) / real, vz = (z - this._pz) / real, k = Math.min(1, real * 2); this._vx = (this._vx || 0) * (1 - k) + vx * k; this._vz = (this._vz || 0) * (1 - k) + vz * k; }
    this._px = x; this._pz = z;
    // setores a gerar (perto primeiro, com bônus na direção do movimento), em tarefas pequenas com orçamento de tempo por quadro
    const R0 = RAIO_SEL(0, L), t0 = performance.now(), vel = Math.hypot(this._vx || 0, this._vz || 0);
    if (Math.hypot(x - this.fx, z - this.fz) > 8) {
      this.fx = x; this.fz = z; this.fila = [];
      const ext = R0 + GER_EXTRA, c0 = W.cellNear(x, z), r = Math.ceil(ext / CELULA), ux = vel > 1 ? this._vx / vel : 0, uz = vel > 1 ? this._vz / vel : 0;
      for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
        const ci = Z * W.NX + X; if (this._feito(ci)) continue; const c = W.cells[ci], d = W._rectDist(c, x, z); if (d > ext) continue;
        const frente = (c.center ? (c.center.x - x) * ux + (c.center.z - z) * uz : 0); this.fila.push([d - Math.max(0, frente) * 0.5, ci, d]); }
      this.fila.sort((a, b) => b[0] - a[0]); // as tarefas do setor em andamento continuam
    }
    // atrasado (setor ainda não gerado entrando no raio de desenho): fatia maior até alcançar
    const atras = this.fila.length && this.fila[this.fila.length - 1][2] < R0 + 12 + vel * 2;
    const orc = (this.G.mobile ? 1.2 : 2) * (atras ? 3 : 1);
    this.est.atrasado = (this.est.atrasado || 0) + (atras ? 1 : 0);
    while (performance.now() - t0 < orc) {
      if (!this.tarefas.length) { if (!this.fila.length) break; const [, ci] = this.fila.pop(); if (this._feito(ci)) continue; this._feitas.add(ci); this.tarefas = this._tarefas(ci).reverse(); this.sujo = true; continue; }
      this._faz(this.tarefas.pop()); this.sujo = true; this.est.tarefas = (this.est.tarefas || 0) + 1;
    }
    this.est.gerarMs = performance.now() - t0;
    // refaz o que está desenhado ao andar 5 m (ou quando algo novo foi gerado / uma parede com decalque caiu)
    this.chkT -= real || 0;
    if (this.chkT <= 0) { this.chkT = 0.5; for (const it of this.vivos) { const ch = it.ch; if (!ch.alive || ch.fractured || (it.cel === this.cel.vidroQuebrado && ch.vidroQuebrado)) { this.sujo = true; break; } } }
    if (this.sujo || Math.hypot(x - this.cx, z - this.cz) > 5) this._refaz(x, z);
    if (Math.hypot(x - this.colX, z - this.colZ) > 4) this._colisores(x, z);
  }
  _feito(ci) { if (!this._feitas) this._feitas = new Set(); return this._feitas.has(ci); }
  // r3: carcaças do Meshy. ?carcacas=0 mantém as procedurais (para comparar). Leve: modelos ≤ 2.200 triângulos e atlas 1024 × 512.
  async _carregarCarcacas(L, sc, sh) {
    try {
      if (typeof location !== 'undefined' && new URLSearchParams(location.search).get('carcacas') === '0') return;
      const { img, txt: T } = await baixarCarcacas(L); // streaming-v1: normalmente já baixado na tela "Montando a cidade…"
      const geo = {};
      for (const k of ['a', 'b']) {
        const txt = T[k];
        const d = lerGLB(base64ParaBuffer(txt)), g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(d.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(d.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(d.U, 2));
        g.setIndex(new THREE.BufferAttribute(d.I, 1)); g.computeBoundingBox(); geo[k] = g;
      }
      const tex = new THREE.Texture(img); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = L >= 1 ? 8 : 2; tex.needsUpdate = true;
      const mat = desvanecer(matCarcaca(L, tex), this.UD, this.oD), cap = CAP.carros[L];
      for (const [k, nome] of [['a', 'carA'], ['b', 'carB']]) {
        const lo = new Lote(sc, geo[k], mat, cap, 'carcaca_' + k, 'dano').comRaio(this.UD); lo.mesh.castShadow = sh; lo.mesh.receiveShadow = sh; lo.mesh.visible = false; this.lotes[nome] = lo;
        geo[k].dispose(); // o Lote guardou um clone
      }
      const bA = geo.a.boundingBox, bB = geo.b.boundingBox;
      this.carM = { a: { H: bA.max.y, W: bA.max.x - bA.min.x }, b: { H: bB.max.y, W: bB.max.x - bB.min.x } };
      this.sujo = true; this.est.carcacas = 'meshy';
    } catch (e) { console.warn('apocalipse: carcaças do Meshy indisponíveis, ficam as procedurais', e); this.carM = null; }
  }
  // matriz da carcaça do Meshy para o item do carro (pose guardada em _carro; A batido de trás = A girado 180°)
  _matCarM(it) {
    if (it.mM) return it.mM;
    const [x, y, z, ry, pit, tomb, capota, lado] = it.pz, M = this.carM[it.mod ? 'b' : 'a'];
    if (capota === 't') { _q.setFromEuler(_e.set(pit, ry, PI + tomb, 'YXZ')); _p.set(x, y + M.H - 0.04, z); }
    else if (capota === 'l') { const ox = lado * M.H / 2; _q.setFromEuler(_e.set(0, ry, lado * PI / 2, 'YXZ')); _p.set(x + Math.cos(ry) * ox, y + M.W / 2 - 0.06, z - Math.sin(ry) * ox); }
    else { _q.setFromEuler(_e.set(pit, ry + (it.gira ? PI : 0), tomb, 'YXZ')); _p.set(x, y, z); }
    _m.compose(_p, _q, _s.set(1, 1, 1)); it.mM = new Float32Array(_m.elements); return it.mM;
  }
  _refaz(x, z) {
    const t0 = performance.now(), W = this.W, L = this.L; this.cx = x; this.cz = z; this.sujo = false;
    const R = [RAIO_SEL(0, L), RAIO_SEL(1, L), RAIO_SEL(2, L)], R2 = R.map(r => r * r);
    for (const k in this.lotes) this.lotes[k].comeca();
    this.vivos = [];
    const c0 = W.cellNear(x, z), r = Math.ceil(R[0] / CELULA) + 1;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
      const cel = this.celulas.get(Z * W.NX + X); if (!cel) continue;
      if (W._rectDist(W.cells[Z * W.NX + X], x, z) > R[0]) continue;
      for (const it of cel.itens) { const ddx = it.x - x, ddz = it.z - z; if (ddx * ddx + ddz * ddz > R2[it.c]) continue;
        if (it.carId && this.ocultos.has(it.carId)) continue;
        it.rF = R[it.c] - DESVIO;
        if (it.ch) { const ch = it.ch; if (!ch.alive || ch.fractured || (it.cel === this.cel.vidroQuebrado && ch.vidroQuebrado)) continue; this.vivos.push(it); }
        if (it.l === 'carros' && this.carM) this.lotes[it.mod ? 'carB' : 'carA'].poe(it, this._matCarM(it)); else this.lotes[it.l].poe(it); } }
    for (const k in this.lotes) { this.lotes[k].fecha(); this.est.desenhados[k] = this.lotes[k].n; }
    this.U.value.z = this.U.value.w = R[2] - DESVIO; this.U1.value.z = this.U1.value.w = R[1] - DESVIO; // centro = câmera (update)
    this.est.refazMs = performance.now() - t0; this.est.celulas = this.celulas.size;
  }
  _colisores(x, z) {
    this.colX = x; this.colZ = z; const W = this.W, { R, rw } = W;
    if (!this.corpo) this.corpo = rw.createRigidBody(R.RigidBodyDesc.fixed());
    const rc = this.rCol || R_COL; for (const [c, col] of this.comCol) if (Math.hypot(c.x - x, c.z - z) > rc + (R_COL_SAI - R_COL)) { W.owner.delete(col.handle); rw.removeCollider(col, false); this.comCol.delete(c); }
    const c0 = W.cellNear(x, z), r = Math.ceil(rc / CELULA) + 1;
    for (let dz = -r; dz <= r; dz++) for (let dx = -r; dx <= r; dx++) { const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
      const cel = this.celulas.get(Z * W.NX + X); if (!cel) continue;
      for (const c of cel.cols) { if (this.comCol.has(c) || Math.hypot(c.x - x, c.z - z) > rc || (c.carId && this.ocultos.has(c.carId))) continue;
        _q.setFromAxisAngle(UP, c.ry);
        const rb = c.carId ? Math.min(0.25, c.hx * 0.4, c.hy * 0.4) : 0; // r3b: carro com quina arredondada (o zumbi desliza em volta)
        const col = rw.createCollider((rb ? R.ColliderDesc.roundCuboid(c.hx - rb, c.hy - rb, c.hz - rb, rb) : R.ColliderDesc.cuboid(c.hx, c.hy, c.hz)).setTranslation(c.x, c.y, c.z).setRotation({ x: _q.x, y: _q.y, z: _q.z, w: _q.w }).setFriction(0.7), this.corpo);
        W.owner.set(col.handle, { type: 'landmark', ref: { nome: 'destroço (apocalipse)', apoc: true } }); this.comCol.set(c, col); } }
    this.est.colisores = this.comCol.size;
  }
  // liga/desliga (comparação antes × depois na mesma cena; testes)
  ligar(on) {
    on = !!on; if (on === this.ligado) return; this.ligado = on;
    for (const k in this.lotes) this.lotes[k].mesh.visible = on; this.fumaca.mesh.visible = on;
    if (!on) { const W = this.W; for (const [c, col] of this.comCol) { W.owner.delete(col.handle); W.rw.removeCollider(col, false); } this.comCol.clear(); this.colX = 1e9; }
    else { this.cx = 1e9; this.sujo = true; }
    this._pintaCarros(on);
  }
  // streaming-v1: na tela de carregamento, gera em volta do ponto inicial (o que se vê de cara já pronto, sem aparecer na frente)
  gerarInicio(x, z) { this.gerarPerto(x, z, RAIO_SEL(0, this.L) + 30); }
  // gera tudo até o raio (testes/capturas)
  gerarPerto(x, z, r) { const W = this.W, c0 = W.cellNear(x, z), n = Math.ceil(r / CELULA) + 1;
    for (let dz = -n; dz <= n; dz++) for (let dx = -n; dx <= n; dx++) { const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
      const ci = Z * W.NX + X; if (!this._feito(ci) && W._rectDist(W.cells[ci], x, z) <= r) { this._gerarCelula(ci); this._feitas.add(ci); } }
    this.sujo = true; this.colX = 1e9; }
  // assinatura de tudo o que já foi gerado (teste de determinismo)
  assinatura() { let h = 0, n = 0, nc = 0; const ks = [...this.celulas.keys()].sort((a, b) => a - b);
    for (const k of ks) { const c = this.celulas.get(k); const its = c.itens.map(it => it.l + ':' + Array.from(it.m).map(v => v.toFixed(3)).join(',') + ':' + it.cel.join(',') + (it.dano ? ':' + Array.from(it.dano).map(v => v.toFixed(3)).join(',') : '')).sort();
      for (const s of its) { for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0; n++; }
      for (const cc of c.cols.map(o => [o.x, o.y, o.z, o.hx, o.hy, o.hz, o.ry].map(v => v.toFixed(3)).join(',')).sort()) { for (let i = 0; i < cc.length; i++) h = (Math.imul(h, 31) + cc.charCodeAt(i)) | 0; nc++; } }
    return { hash: h >>> 0, itens: n, colisores: nc, celulas: ks.length }; }
  // carcaças geradas até agora (ou de toda a amostra, com gerar = true): [{ id, x, y, z, ry, dano, tipo, estado, cor, capota }]
  // dano: 0 inteiro (só sujo), 1 batido/amassado, 2 queimado, 3 capotado/de lado, 4 enferrujado com pneu murcho. id estável (rua, trecho, vaga, nº)
  listaCarros(gerar = false) {
    if (gerar) { if (this.modo === 'tudo') throw new Error('listaCarros(true) só na amostra'); this.gerarPerto(PRACA_C[0], PRACA_C[1], R_AMOSTRA + 30); }
    const out = []; for (const k of [...this.celulas.keys()].sort((a, b) => a - b)) for (const c of this.celulas.get(k).carros) out.push({ ...c, oculto: this.ocultos.has(c.id) });
    return out.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  }
  // tira (ou devolve) a carcaça e o colisor de um carro (para o agente de veículos pôr o carro dirigível no lugar)
  ocultarCarro(id, ocultar = true) {
    if (ocultar) this.ocultos.add(id); else this.ocultos.delete(id);
    const W = this.W; for (const [c, col] of this.comCol) if (c.carId === id) { W.owner.delete(col.handle); W.rw.removeCollider(col, false); this.comCol.delete(c); }
    this.sujo = true; this.colX = 1e9; return true;
  }
  // zera o que foi gerado (teste)
  reiniciar() { const W = this.W; for (const [, col] of this.comCol) { W.owner.delete(col.handle); W.rw.removeCollider(col, false); } this.comCol.clear();
    this.celulas.clear(); this.feitoTrecho.clear(); this.feitoPredio.clear(); this.feitoLote.clear(); this._feitas = new Set(); this.fila = []; this.tarefas = []; this.fx = 1e9; this.cx = 1e9; this.colX = 1e9; this.est.itens = 0; this.sujo = true; }
}
const _c3 = new THREE.Color();
function pipT(x, z, poly) { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], b = poly[j]; if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; }
