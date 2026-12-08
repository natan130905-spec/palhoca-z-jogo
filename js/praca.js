// Etapa 6 · Praça 7 de Setembro e lojas em volta (procedural, sem textura baixada e sem pixel do Street View).
// Disposição: game/data/praca.json (tools/etapa6/praca_layout.py: piso, bordas, faixas, fiação, semáforos, ciclofaixa, táxis,
// ônibus) + as posições do RELATORIO §7 da pesquisa, em coordenadas locais da praça (u ao longo da praça, de oeste para leste;
// v para o sul). A descrição das fotos do jogador fica em PRACA_REFERENCIA_JOGADOR.md (fora do jogo).
//
// Desenho (tudo fundido, montado uma vez na abertura):
//   piso   1 malha: paver espinha de peixe (textura de canvas que se repete), faixas terracota e emborrachado por cor de vértice
//   coisas 1 malha: todos os objetos sólidos com o atlas de canvas (madeira, telha, grama, grelha, piso tátil, lona, pastilha,
//          letreiros com nomes fictícios…) × cor de vértice. Fachadas das lojas também (somem se o prédio for danificado)
//   luzes  1 malha: lâmpadas dos varais, do quiosque, dos postes e dos semáforos (cor sobe à noite, como os postes da rua)
//   vidro  1 malha transparente: vidro do quiosque, lona plástica das tendas, vidro do abrigo de ônibus
//   táxi   1 malha instanciada: placa "TÁXI" em cima dos táxis do ponto (segue o carro, que continua empurrável)
// Colisão: caixas e cilindros num corpo fixo próprio, tipo 'praca'. Correção da prévia ("tudo quebra"): cada objeto sólido
// (frade, poste, banco, tenda, quiosque, ônibus…) é um registro com faixa de vértices e colisores próprios; quebrou → some (posições
// zeradas, como as fachadas), os colisores saem e caem destroços do conjunto comum do mundo. Não entram nos setores, no save nem nas mesas. Palmeiras: são as árvores do mapa (world.js desenha a copa de palmeira).
import * as THREE from 'three';
import { cidadeCarregada, montarCidadeP1, meioFioPraca, texturaCidade, Malha, temModelo, topoModelo, caixaModelo, modelo, modeloPartes, componentesModelo, modeloTris } from './cidade_p1.js';
const MAT_P = { madeira: 'madeira', metal: 'metal', concreto: 'concreto', vidro: 'vidro' }; // parte 3: material do objeto → destroço

// ------------------------------------------------------------------ atlas de canvas (1024²) — regiões [x0, y0, x1, y1] em px
const A = {
  white: [4, 4, 60, 60], woodD: [64, 0, 192, 128], deck: [192, 0, 320, 128], telha: [320, 0, 448, 128], grama: [448, 0, 576, 128],
  grelha: [576, 0, 704, 128], tatil: [704, 0, 832, 128], pedra: [832, 0, 960, 128], metal: [964, 4, 1020, 60], concreto: [964, 68, 1020, 124],
  lona0: [0, 128, 128, 256], lona1: [128, 128, 256, 256], lona2: [256, 128, 384, 256], roupas: [384, 128, 512, 256], frutas: [512, 128, 640, 256],
  pastV: [640, 128, 768, 256], pastB: [768, 128, 896, 256], azul: [896, 128, 1024, 256],
  letreiro: [0, 256, 512, 320], guarda: [512, 256, 768, 320], aquilo: [768, 256, 896, 320], taxi: [896, 256, 1024, 320],
  cavalete: [0, 320, 128, 384], onibus: [128, 320, 384, 384], anuncio: [384, 320, 512, 384], vitrine: [512, 320, 640, 384],
  enrolar: [640, 320, 768, 384], placa: [768, 320, 832, 384], pontoBus: [832, 320, 896, 384], brinquedo: [896, 320, 1024, 384],
  janelaBus: [0, 384, 256, 448], cardapio: [256, 384, 384, 448],
};
const SIGN0 = 448, SIGN_H = 64, SIGN_N = 18; // letreiros das lojas: 2 colunas × 9 linhas de 512 × 64
const signReg = (i) => [(i % 2) * 512, SIGN0 + (i >> 1) * SIGN_H, (i % 2) * 512 + 512, SIGN0 + (i >> 1) * SIGN_H + SIGN_H];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Lojas com placa (nomes fictícios; sem marca real e sem imitar logotipo). Cores [fundo, letra, faixa].
const ESTILO = {
  'Tudo a Dez': ['#1d4fa8', '#ffe14a', '#2a7d3a', 'nota'], 'Galeria Estação do Povo': ['#c8322c', '#ffffff', '#f2c230'],
  'Tem-Tudo Lar & Cozinha': ['#f2a516', '#7a1d12', '#ffffff'], 'Peça Certa Autopeças': ['#202a36', '#ffcc00', '#d33a2c'],
  'MegaLar Eletro & Móveis': ['#0f5fb5', '#ffffff', '#f7d117'], 'Pequeno Mundo Moda Infantil': ['#f6a6c8', '#5b2a86', '#8fd3f4'],
  'Casa Sul Eletro': ['#e8edf2', '#0f4c81', '#e03c31'], 'Moda Feirão': ['#7b1fa2', '#ffffff', '#ffd54f'],
  'Brechó Linha & Agulha': ['#efe3c8', '#6b3e26', '#b85c38'], 'Vitrine Jeans': ['#1f3b73', '#ffffff', '#89a7d6'],
  'Salgadaria Quentinho': ['#e65100', '#fff3c4', '#ffb300'], 'Lanchonete Passagem': ['#c62828', '#ffffff', '#ffca28'],
  'Pizzaria Massa Boa': ['#1b5e20', '#ffffff', '#d32f2f'], 'Burguê Rápido': ['#ffb300', '#4e2600', '#d84315'],
  'Essência da Ilha Cosméticos': ['#f3e5f5', '#6a1b9a', '#ce93d8'], 'Perfumaria Flor de Maio': ['#fce4ec', '#ad1457', '#f48fb1'],
  'Farmácia Bem-Estar': ['#ffffff', '#00897b', '#e53935'], 'Hotel Morro Azul': ['#0d47a1', '#ffffff', '#64b5f6'],
  'Sorriso Centro Odontologia': ['#e0f7fa', '#006064', '#4dd0e1'], 'Mercado Bom Preço Sul': ['#2e7d32', '#ffffff', '#fdd835'],
  'Biblioteca Municipal': ['#eceff1', '#37474f', '#90a4ae'], 'Agência Postal': ['#fdd835', '#1a237e', '#1a237e'],
};
const GENERICOS = ['Ótica Boa Visão', 'Barbearia Navalha', 'Compro Ouro Centro', 'Clínica Dente Feliz', 'Cursos Futuro Já', 'Café Ponto Certo',
  'Celular & Cia', 'Calçados Passo Leve', 'Lanches da Esquina', 'Variedades Tudo Aqui'];
const GEN_COR = [['#263238', '#ffeb3b', '#ff7043'], ['#3e2723', '#ffcc80', '#8d6e63'], ['#ffd600', '#212121', '#212121'], ['#e3f2fd', '#1565c0', '#42a5f5'],
  ['#004d40', '#ffffff', '#26a69a'], ['#4e342e', '#ffe0b2', '#a1887f'], ['#212121', '#00e5ff', '#00e5ff'], ['#bf360c', '#ffffff', '#ff8a65'], ['#f57f17', '#ffffff', '#c62828'], ['#283593', '#ffffff', '#ef5350']];

function makeAtlas(signs) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d');
  const R = rng(99);
  const box = (r, col) => { g.fillStyle = col; g.fillRect(r[0], r[1], r[2] - r[0], r[3] - r[1]); };
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 1024, 1024);
  // madeira escura (tábuas verticais) e deque (tábuas horizontais com frestas)
  box(A.woodD, '#5a3a24');
  for (let x = A.woodD[0]; x < A.woodD[2]; x += 16) { g.fillStyle = `rgb(${78 + R() * 22 | 0},${50 + R() * 14 | 0},${30 + R() * 10 | 0})`; g.fillRect(x + 1, 0, 14, 128); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(x, 0, 1, 128); for (let k = 0; k < 6; k++) { g.fillStyle = 'rgba(40,20,10,.25)'; g.fillRect(x + 2 + R() * 10, R() * 128, 1, 10 + R() * 30); } }
  box(A.deck, '#a77a4e');
  for (let y = A.deck[1]; y < A.deck[3]; y += 16) { g.fillStyle = `rgb(${150 + R() * 30 | 0},${104 + R() * 22 | 0},${62 + R() * 16 | 0})`; g.fillRect(A.deck[0], y + 2, 128, 12); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(90,55,30,.3)'; g.fillRect(A.deck[0] + R() * 120, y + 4 + R() * 8, 8 + R() * 30, 1); } }
  // telha colonial
  box(A.telha, '#a4512f');
  for (let y = 0; y < 128; y += 16) for (let x = 0; x < 128; x += 16) { const gr = g.createLinearGradient(A.telha[0] + x, 0, A.telha[0] + x + 16, 0); const k = 0.85 + R() * 0.3; gr.addColorStop(0, `rgb(${120 * k | 0},${52 * k | 0},${30 * k | 0})`); gr.addColorStop(0.5, `rgb(${196 * k | 0},${98 * k | 0},${60 * k | 0})`); gr.addColorStop(1, `rgb(${120 * k | 0},${52 * k | 0},${30 * k | 0})`); g.fillStyle = gr; g.fillRect(A.telha[0] + x, A.telha[1] + y, 16, 15); g.fillStyle = 'rgba(0,0,0,.35)'; g.fillRect(A.telha[0] + x, A.telha[1] + y + 14, 16, 2); }
  // grama sintética
  box(A.grama, '#3f8f3a');
  for (let k = 0; k < 2600; k++) { g.fillStyle = R() < 0.5 ? '#5aab45' : '#2f7a2c'; g.fillRect(A.grama[0] + R() * 128, A.grama[1] + R() * 128, 1, 2 + R() * 3); }
  // grelha de ferro da canaleta
  box(A.grelha, '#2b2b2b'); g.fillStyle = '#555'; for (let x = 0; x < 128; x += 10) g.fillRect(A.grelha[0] + x, 0, 4, 128); g.fillRect(A.grelha[0], 0, 128, 6); g.fillRect(A.grelha[0], 122, 128, 6);
  // piso tátil (alerta: bolinhas)
  box(A.tatil, '#b4473a'); for (let y = 8; y < 128; y += 16) for (let x = 8; x < 128; x += 16) { g.fillStyle = '#cc5a4a'; g.beginPath(); g.arc(A.tatil[0] + x, y, 5, 0, 7); g.fill(); g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.arc(A.tatil[0] + x + 1.5, y + 1.5, 5, 0, 1.6); g.fill(); }
  // pedra (murinho)
  box(A.pedra, '#7d7466');
  for (let y = 0; y < 128; y += 22) for (let x = -(y % 44 ? 18 : 0); x < 128; x += 36) { const k = 0.75 + R() * 0.45; g.fillStyle = `rgb(${132 * k | 0},${124 * k | 0},${110 * k | 0})`; g.beginPath(); g.ellipse(A.pedra[0] + x + 18, y + 11, 16 + R() * 3, 9 + R() * 2, 0, 0, 7); g.fill(); }
  box(A.metal, '#c4c8cc'); box(A.concreto, '#b9b6ae');
  for (let k = 0; k < 300; k++) { g.fillStyle = R() < .5 ? 'rgba(0,0,0,.08)' : 'rgba(255,255,255,.1)'; g.fillRect(A.concreto[0] + R() * 56, A.concreto[1] + R() * 56, 2, 2); }
  // lonas das tendas (verde, azul, laranja) com listras
  [['#2e8b3d', '#3fae52'], ['#1f5fa8', '#3b80cf'], ['#e26a1b', '#f39236']].forEach(([a, b], i) => { const r = A['lona' + i]; box(r, a); g.fillStyle = b; for (let x = 0; x < 128; x += 32) g.fillRect(r[0] + x, r[1], 16, 128); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(r[0], r[1] + 112, 128, 16); });
  // roupas penduradas (camisetas e calças coloridas)
  box(A.roupas, '#e9e4dc');
  const pal = ['#d32f2f', '#1976d2', '#388e3c', '#fbc02d', '#7b1fa2', '#f57c00', '#455a64', '#c2185b', '#00897b', '#5d4037'];
  for (let i = 0; i < 8; i++) { const x = A.roupas[0] + i * 16, col = pal[(i * 3) % pal.length]; g.fillStyle = col; g.fillRect(x + 2, A.roupas[1] + 10, 12, 50); g.fillRect(x, A.roupas[1] + 10, 16, 14); g.fillStyle = pal[(i * 7 + 2) % pal.length]; g.fillRect(x + 3, A.roupas[1] + 70, 5, 52); g.fillRect(x + 9, A.roupas[1] + 70, 5, 52); g.fillRect(x + 3, A.roupas[1] + 70, 11, 12); }
  g.fillStyle = '#777'; g.fillRect(A.roupas[0], A.roupas[1] + 6, 128, 3); g.fillRect(A.roupas[0], A.roupas[1] + 66, 128, 3);
  // frutas em caixotes
  box(A.frutas, '#8d6e4a');
  const fr = ['#e53935', '#fdd835', '#fb8c00', '#7cb342', '#8e24aa', '#ffee58'];
  for (let cx = 0; cx < 4; cx++) for (let cy = 0; cy < 2; cy++) { const x0 = A.frutas[0] + cx * 32, y0 = A.frutas[1] + cy * 64; g.fillStyle = '#6d4c33'; g.fillRect(x0 + 1, y0 + 1, 30, 62); const col = fr[(cx + cy * 4) % fr.length]; for (let k = 0; k < 28; k++) { g.fillStyle = col; g.beginPath(); g.arc(x0 + 5 + R() * 22, y0 + 6 + R() * 50, 4 + R() * 2, 0, 7); g.fill(); g.fillStyle = 'rgba(255,255,255,.35)'; g.fillRect(x0 + 5 + R() * 22, y0 + 6 + R() * 50, 2, 2); } }
  // pastilhas (vermelha e bege) e azulejo azul
  const past = (r, a, b) => { box(r, a); for (let y = 0; y < 128; y += 8) for (let x = 0; x < 128; x += 8) { g.fillStyle = R() < 0.5 ? a : b; g.fillRect(r[0] + x + 1, r[1] + y + 1, 7, 7); } };
  past(A.pastV, '#9e2f24', '#b8432f'); past(A.pastB, '#d9c7a3', '#cbb88f');
  box(A.azul, '#f4f4f4'); for (let y = 0; y < 128; y += 32) for (let x = 0; x < 128; x += 32) { g.strokeStyle = '#2b5fa8'; g.lineWidth = 3; g.strokeRect(A.azul[0] + x + 3, A.azul[1] + y + 3, 26, 26); g.beginPath(); g.arc(A.azul[0] + x + 16, A.azul[1] + y + 16, 7, 0, 7); g.stroke(); }
  // textos
  const txt = (r, s, col, px, font = 'bold', y = 0.5) => { g.fillStyle = col; g.font = `${font} ${px}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const w = r[2] - r[0]; let p = px; while (g.measureText(s).width > w * 0.92 && p > 8) { p -= 2; g.font = `${font} ${p}px sans-serif`; } g.fillText(s, (r[0] + r[2]) / 2, r[1] + (r[3] - r[1]) * y); };
  box(A.letreiro, '#2a1d14'); g.strokeStyle = '#c9a25a'; g.lineWidth = 3; g.strokeRect(A.letreiro[0] + 6, A.letreiro[1] + 6, 500, 52);
  txt(A.letreiro, 'Café & Restaurante da Praça', '#e8c88a', 36, 'bold italic');
  box(A.guarda, '#8a9198'); g.fillStyle = '#1d3f7a'; g.fillRect(A.guarda[0], A.guarda[1] + 44, 256, 12); txt([A.guarda[0], A.guarda[1], A.guarda[2], A.guarda[1] + 44], 'GUARDA MUNICIPAL', '#ffffff', 26);
  box(A.aquilo, '#c62828'); txt(A.aquilo, 'A quilo', '#ffffff', 34, 'bold italic');
  box(A.taxi, '#f2f2f2'); txt(A.taxi, 'TÁXI', '#1a1a1a', 40);
  box(A.cavalete, '#1f2b22'); g.strokeStyle = '#b08850'; g.lineWidth = 4; g.strokeRect(A.cavalete[0] + 2, A.cavalete[1] + 2, 124, 60);
  txt([A.cavalete[0], A.cavalete[1] + 4, A.cavalete[2], A.cavalete[1] + 22], 'SALGADOS', '#ffffff', 16); txt([A.cavalete[0], A.cavalete[1] + 22, A.cavalete[2], A.cavalete[1] + 42], 'R$ 4,00', '#ffe082', 15); txt([A.cavalete[0], A.cavalete[1] + 42, A.cavalete[2], A.cavalete[1] + 62], 'R$ 6,00', '#ffe082', 15);
  // lateral do ônibus (verde e branco, com janelas) e anúncio do abrigo
  box(A.onibus, '#f2f2f2'); g.fillStyle = '#1e7d3a'; g.fillRect(A.onibus[0], A.onibus[1] + 40, 256, 24); g.fillStyle = '#8bc34a'; g.fillRect(A.onibus[0], A.onibus[1] + 36, 256, 4);
  g.fillStyle = '#26323a'; for (let x = 8; x < 240; x += 34) g.fillRect(A.onibus[0] + x, A.onibus[1] + 6, 30, 24);
  box(A.janelaBus, '#26323a'); g.fillStyle = '#5c7380'; for (let x = 0; x < 256; x += 64) g.fillRect(A.janelaBus[0] + x + 4, A.janelaBus[1] + 6, 56, 52);
  box(A.anuncio, '#fafafa'); g.fillStyle = '#ff7043'; g.fillRect(A.anuncio[0] + 6, A.anuncio[1] + 6, 116, 30); txt([A.anuncio[0], A.anuncio[1] + 6, A.anuncio[2], A.anuncio[1] + 36], 'FEIRA NA PRAÇA', '#ffffff', 16); txt([A.anuncio[0], A.anuncio[1] + 36, A.anuncio[2], A.anuncio[1] + 60], 'sábados 8h–13h', '#333', 13);
  // vitrine (vidro escuro com prateleiras) e porta de enrolar
  box(A.vitrine, '#2c3a44'); for (let y = 14; y < 64; y += 16) { g.fillStyle = '#7d8c94'; g.fillRect(A.vitrine[0] + 4, A.vitrine[1] + y, 120, 2); for (let k = 0; k < 10; k++) { g.fillStyle = pal[(k + y) % pal.length]; g.fillRect(A.vitrine[0] + 6 + k * 12, A.vitrine[1] + y - 9, 8, 9); } }
  g.fillStyle = 'rgba(255,255,255,.12)'; g.beginPath(); g.moveTo(A.vitrine[0] + 20, A.vitrine[1]); g.lineTo(A.vitrine[0] + 50, A.vitrine[1]); g.lineTo(A.vitrine[0] + 20, A.vitrine[3]); g.lineTo(A.vitrine[0], A.vitrine[3]); g.fill();
  box(A.enrolar, '#9aa0a4'); for (let y = 0; y < 64; y += 4) { g.fillStyle = '#7d8387'; g.fillRect(A.enrolar[0], A.enrolar[1] + y, 128, 1); }
  box(A.placa, '#6d5a2c'); g.fillStyle = '#c9a55a'; g.fillRect(A.placa[0] + 6, A.placa[1] + 6, 52, 52); g.fillStyle = '#6d5a2c'; for (let y = 16; y < 56; y += 8) g.fillRect(A.placa[0] + 12, A.placa[1] + y, 40, 2);
  box(A.pontoBus, '#1565c0'); txt(A.pontoBus, 'ÔNIBUS', '#ffffff', 14);
  // brinquedos (faixas coloridas) e cardápio
  ['#e53935', '#fdd835', '#1e88e5', '#43a047'].forEach((c, i) => box([A.brinquedo[0] + i * 32, A.brinquedo[1], A.brinquedo[0] + i * 32 + 32, A.brinquedo[3]], c));
  box(A.cardapio, '#fdf6e3'); txt([A.cardapio[0], A.cardapio[1], A.cardapio[2], A.cardapio[1] + 20], 'CARDÁPIO', '#7a2e1d', 14);
  for (let y = 24; y < 60; y += 7) { g.fillStyle = '#9e8f7a'; g.fillRect(A.cardapio[0] + 10, A.cardapio[1] + y, 108, 2); }
  // letreiros das lojas
  signs.forEach((s, i) => {
    const r = signReg(i), [bg, fg, fx, extra] = s.cor;
    box(r, bg); g.fillStyle = fx; g.fillRect(r[0], r[3] - 8, 512, 8); g.fillRect(r[0], r[1], 512, 4);
    let x0 = r[0];
    if (extra === 'nota') { g.fillStyle = '#7fbf6a'; g.fillRect(r[0] + 12, r[1] + 12, 78, 38); g.strokeStyle = '#2f6b2a'; g.lineWidth = 2; g.strokeRect(r[0] + 15, r[1] + 15, 72, 32); g.fillStyle = '#2f6b2a'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('R$10', r[0] + 51, r[1] + 32); x0 = r[0] + 90; }
    txt([x0, r[1] + 2, r[2], r[3] - 8], s.nome, fg, 40);
  });
  return c;
}

// textura do piso: paver de concreto 10 × 20 cm em espinha de peixe (90°), 2 m × 2 m por repetição (período de 40 cm)
function makePaver() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = rng(7), w = 25.6;
  g.fillStyle = '#6e6c68'; g.fillRect(0, 0, 512, 512);
  const brick = (x, y, bw, bh) => { const k = 0.86 + R() * 0.2; g.fillStyle = `rgb(${206 * k | 0},${203 * k | 0},${196 * k | 0})`; g.fillRect(x + 1, y + 1, bw - 2, bh - 2); g.fillStyle = 'rgba(255,255,255,.08)'; g.fillRect(x + 1, y + 1, bw - 2, 2); };
  // rede (1,1)·w e (2,−2)·w; cada célula tem um tijolo deitado [0,2w]×[0,w] e um em pé [2w,3w]×[−w,w]
  for (let i = -30; i < 30; i++) for (let j = -12; j < 12; j++) {
    const ox = (i + 2 * j) * w, oy = (i - 2 * j) * w;
    for (const [x, y, bw, bh] of [[ox, oy, 2 * w, w], [ox + 2 * w, oy - w, w, 2 * w]]) {
      for (const dx of [0, -512, 512]) for (const dy of [0, -512, 512]) { const X = x + dx, Y = y + dy; if (X > -60 && X < 512 && Y > -60 && Y < 512) brick(X, Y, bw, bh); }
    }
  }
  for (let k = 0; k < 900; k++) { g.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.06)' : 'rgba(255,255,255,.05)'; g.fillRect(R() * 512, R() * 512, 2 + R() * 3, 2 + R() * 3); }
  return c;
}

// ------------------------------------------------------------------ construtor de malha (cores de vértice + região do atlas)
const _m = new THREE.Matrix4(), _n = new THREE.Matrix3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _c = new THREE.Color();
const UP = new THREE.Vector3(0, 1, 0);
const T_BOX = new THREE.BoxGeometry(1, 1, 1), T_PLANE = new THREE.PlaneGeometry(1, 1);
const T_CYL = { 6: new THREE.CylinderGeometry(1, 1, 1, 6, 1), 8: new THREE.CylinderGeometry(1, 1, 1, 8, 1), 12: new THREE.CylinderGeometry(1, 1, 1, 12, 1) };
const T_BALL = new THREE.OctahedronGeometry(1, 0);
// barra fina (fios, braços): caixa sem as tampas das pontas (8 triângulos em vez de 12)
const T_BAR = (() => { const g = new THREE.BoxGeometry(1, 1, 1), I = Array.from(g.index.array); g.setIndex(I.slice(0, 12).concat(I.slice(24))); return g; })();
class Kit {
  constructor() { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.tags = []; }
  get nv() { return this.p.length / 3; }
  // copia um molde transformado por m, com UV dentro da região r (px do atlas) e cor col (THREE.Color ou hex)
  add(tpl, m, r, col, uvs) {
    const P = tpl.attributes.position, N = tpl.attributes.normal, U = tpl.attributes.uv, base = this.nv;
    _n.getNormalMatrix(m); _c.set(col ?? 0xffffff);
    const u0 = r ? r[0] / 1024 : 0, v0 = r ? 1 - r[3] / 1024 : 0, du = r ? (r[2] - r[0]) / 1024 : 1, dv = r ? (r[3] - r[1]) / 1024 : 1;
    for (let k = 0; k < P.count; k++) {
      _v.fromBufferAttribute(P, k).applyMatrix4(m); this.p.push(_v.x, _v.y, _v.z);
      _w.fromBufferAttribute(N, k).applyMatrix3(_n).normalize(); this.n.push(_w.x, _w.y, _w.z);
      const uu = uvs ? uvs[k * 2] : U.getX(k), vv = uvs ? uvs[k * 2 + 1] : U.getY(k);
      this.uv.push(u0 + (0.03 + uu * 0.94) * du, v0 + (0.03 + vv * 0.94) * dv);
      this.c.push(_c.r, _c.g, _c.b);
    }
    if (tpl.index) { const I = tpl.index.array; for (let k = 0; k < I.length; k++) this.i.push(base + I[k]); }
    else for (let k = 0; k < P.count; k++) this.i.push(base + k);
  }
  // caixa: centro (x, y, z), tamanho, giro em y (ry) e, opcionalmente, matriz pai
  box(x, y, z, sx, sy, sz, ry, r, col, par) { _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, ry || 0), _s.set(sx, sy, sz)); if (par) _m.premultiply(par); this.add(T_BOX, _m, r, col); }
  cyl(x, y, z, rad, h, seg, r, col, par, rad2) { _m.compose(_v.set(x, y + h / 2, z), _q.identity(), _s.set(rad, h, rad)); if (par) _m.premultiply(par); const t = T_CYL[seg] || T_CYL[8]; if (rad2 !== undefined) return this.cone(x, y, z, rad, rad2, h, seg, r, col, par); this.add(t, _m, r, col); }
  cone(x, y, z, r0, r1, h, seg, r, col, par) { const g = new THREE.CylinderGeometry(r1, r0, h, seg, 1); _m.compose(_v.set(x, y + h / 2, z), _q.identity(), _s.set(1, 1, 1)); if (par) _m.premultiply(par); this.add(g, _m, r, col); g.dispose(); }
  ball(x, y, z, rad, col) { _m.compose(_v.set(x, y, z), _q.identity(), _s.set(rad, rad, rad)); this.add(T_BALL, _m, A.white, col); }
  // plano vertical virado para +z local (letreiros); par = matriz do objeto
  plane(x, y, z, w, h, ry, r, col, par) { _m.compose(_v.set(x, y, z), _q.setFromAxisAngle(UP, ry || 0), _s.set(w, h, 1)); if (par) _m.premultiply(par); this.add(T_PLANE, _m, r, col); }
  // barra entre dois pontos (fios, braços, cabos) com espessura t
  bar(a, b, t, r, col) {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz); if (L < 1e-3) return;
    _q.setFromUnitVectors(UP, _w.set(dx / L, dy / L, dz / L));
    _m.compose(_v.set((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), _q, _s.set(t, L, t)); this.add(T_BAR, _m, r, col);
  }
  // polígono plano (até 4 pontos 3D, ordem anti-horária vista de fora), uv [0..1] por ponto
  // away: ponto 3D do lado de dentro; a face fica virada para longe dele (inverte a ordem se precisar)
  poly(pts, uvs, r, col, away) {
    let a = pts[0], b = pts[1], c = pts[2];
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); _w.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]); _v.cross(_w).normalize();
    if (away) { let mx = 0, my = 0, mz = 0; for (const p of pts) { mx += p[0]; my += p[1]; mz += p[2]; } const k = pts.length;
      if (_v.x * (mx / k - away[0]) + _v.y * (my / k - away[1]) + _v.z * (mz / k - away[2]) < 0) { pts = pts.slice().reverse(); uvs = uvs.slice().reverse(); _v.negate(); } }
    const base = this.nv; _c.set(col ?? 0xffffff);
    const u0 = r[0] / 1024, v0 = 1 - r[3] / 1024, du = (r[2] - r[0]) / 1024, dv = (r[3] - r[1]) / 1024;
    pts.forEach((p, k) => { this.p.push(p[0], p[1], p[2]); this.n.push(_v.x, _v.y, _v.z); this.uv.push(u0 + (0.03 + uvs[k][0] * 0.94) * du, v0 + (0.03 + uvs[k][1] * 0.94) * dv); this.c.push(_c.r, _c.g, _c.b); });
    for (let k = 1; k < pts.length - 1; k++) this.i.push(base, base + k, base + k + 1);
  }
  tag(id) { const t = { id, s: this.nv, e: this.nv }; this.tags.push(t); return t; }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.setIndex(this.nv > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    return g;
  }
}

const Y0 = 0.16; // piso da praça na altura da calçada (meio-fio de 15 cm); o chão físico continua em 0 (como as calçadas)

export class Praca {
  constructor(game, data) {
    const t0 = performance.now();
    this.g = game; this.W = game.world; this.Q = game.Q; this.data = data; this.ok = !!data;
    this.cols = []; this.lamps = 0; this.counts = {};
    if (!data) return;
    this.W.chaoVisual = (x, z) => this.chaoY(x, z); // parte 3: entulho assenta no piso desenhado, não embaixo dele
    const e = data.eixo; this.O = e.o; this.TH = e.th; this.CO = Math.cos(e.th); this.SI = Math.sin(e.th);
    const [sx, sz] = this.W.map.spawn; this.spawn = [sx, sz];
    this.kit = new Kit(); this.luz = new Kit(); this.vid = new Kit(); this.floor = new Kit(); this.marca = new Kit();
    this.mod = new Malha(); this.chao = new Malha(); // Cidade parte 1: modelos do Meshy + meio-fio / chão do trecho do abrigo (cidade_p1.js)
    this.R = rng(2026);
    const prof = this.prof = {}; let tp = performance.now();
    for (const k of ['_signs', '_piso', '_bordas', '_quiosque', '_relogio', '_verde', '_parquinho', '_feira', '_varais', '_postes', '_mobiliario', '_ruas',
      '_fiacao', '_onibus', '_fachadas', '_meshes', '_colliders', '_taxis']) { this[k](); if (this.kit) this._fecha(); const t = performance.now(); prof[k.slice(1)] = +(t - tp).toFixed(1); tp = t; }
    this.buildMs = performance.now() - t0;
    this.t = 0;
    const dg = game.diag;
    if (dg && dg.pts) { const [lat, lon] = dg.xz2ll(this.O[0], this.O[1]); dg.pts.push({ name: 'Praça 7 de Setembro (quiosque, feira, parquinho)', cat: 'Marco 3D', x: this.O[0], z: this.O[1], lat, lon }); }
  }
  // local da praça → mundo
  w(u, v) { return [this.O[0] + u * this.CO - v * this.SI, this.O[1] + u * this.SI + v * this.CO]; }
  loc(x, z) { const dx = x - this.O[0], dz = z - this.O[1]; return [dx * this.CO + dz * this.SI, -dx * this.SI + dz * this.CO]; }
  // matriz de um objeto em (u, v) local, girado r em relação ao eixo da praça
  M(u, v, r = 0, y = 0) { const [x, z] = this.w(u, v); return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, -this.TH + r), new THREE.Vector3(1, 1, 1)); }
  // Cidade parte 3: altura do chão DESENHADO (piso da praça em Y0, deque do quiosque em Y0 + 0,14). O chão físico fica em 0; sem isto os
  // pedacinhos de entulho assentavam em 0 e sumiam embaixo do piso/deque. Usado por world._chao (via W.chaoVisual). 0 fora da praça.
  chaoY(x, z) {
    const D = this._deque; if (D) { _v.set(x, 0, z).applyMatrix4(D.inv); if (Math.abs(_v.x) < D.hx && Math.abs(_v.z) < D.hz) return D.y; }
    const den = (pol) => { let c = false; for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) { const a = pol[i], b = pol[j];
      if ((a[1] > z) !== (b[1] > z) && x < (b[0] - a[0]) * (z - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    for (const q of this._pisoPol || []) if (x >= q.b[0] && x <= q.b[1] && z >= q.b[2] && z <= q.b[3] && den(q.p) && !q.h.some(den)) return Y0;
    return 0;
  }
  Mw(x, z, ry, y = 0) { return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, ry), new THREE.Vector3(1, 1, 1)); }
  // perto do início (mesa e itens dos testes): nada sólido a menos de 7 m
  livre(x, z, r = 7) { return Math.hypot(x - this.spawn[0], z - this.spawn[1]) > r; }
  // dentro do leito de uma rua de carro (+ folga)? (postes e contêineres não podem ficar lá)
  naRua(x, z, folga = 0.4) { const nr = this.W.nearestRoad(x, z, 20); if (nr.i < 0) return false; const r = this.W.map.roads[nr.i]; return r[0] !== 'pedestrian' && nr.d < r[1] / 2 + folga; }
  // colisores: caixa (centro local de uma matriz) ou cilindro
  colBox(par, x, y, z, hx, hy, hz, ry = 0) {
    _v.set(x, y, z).applyMatrix4(par); const q = new THREE.Quaternion().setFromRotationMatrix(par).multiply(new THREE.Quaternion().setFromAxisAngle(UP, ry));
    this.cols.push({ t: 'b', x: _v.x, y: _v.y, z: _v.z, hx, hy, hz, q: { x: q.x, y: q.y, z: q.z, w: q.w } });
  }
  colCyl(x, z, r, h) { this.cols.push({ t: 'c', x, y: h / 2, z, r, hh: h / 2 }); }
  // objeto quebrável: tudo o que for desenhado (kit, luz, vidro) e todo colisor criado entre obj() e _fecha() pertence a ele
  obj(nome, hp, mat = 'metal', cor = 0x777777, loot = false) {
    this._fecha(); if (!this.objs) this.objs = [];
    this._o = { nome, hp, hp0: hp, mat, cor, loot, k0: this.kit.nv, l0: this.luz.nv, v0: this.vid.nv, m0: this.mod ? this.mod.nv : 0, c0: this.cols.length, deps: [], gone: false };
    return this._o;
  }
  _fecha() {
    const o = this._o; if (!o) return; this._o = null;
    o.k1 = this.kit.nv; o.l1 = this.luz.nv; o.v1 = this.vid.nv; o.m1 = this.mod ? this.mod.nv : 0; o.c1 = this.cols.length;
    if (o.c1 > o.c0) this.objs.push(o);
  }

  _signs() {
    // lojas com placa: nomes fictícios do map.json (n) e, para completar, comércio sem nome a até 120 m do centro da praça
    const W = this.W, list = [];
    for (const b of W.buildings) {
      const d = Math.hypot(b.cx - this.O[0], b.cz - this.O[1]);
      if (b.nome && d < 160) list.push({ b, d, nome: b.nome, cor: ESTILO[b.nome] || GEN_COR[b.id % GEN_COR.length] });
    }
    list.sort((a, b) => a.d - b.d);
    let gi = 0;
    const gen = W.buildings.filter(b => !b.nome && ['retail', 'commercial', 'supermarket'].includes(b.kind) && Math.hypot(b.cx - this.O[0], b.cz - this.O[1]) < 120)
      .sort((a, b) => Math.hypot(a.cx - this.O[0], a.cz - this.O[1]) - Math.hypot(b.cx - this.O[0], b.cz - this.O[1]));
    for (const b of gen) { if (list.length >= SIGN_N) break; list.push({ b, d: 0, nome: GENERICOS[gi % GENERICOS.length], cor: GEN_COR[gi % GEN_COR.length] }); gi++; }
    this.signs = list.slice(0, SIGN_N);
    this.atlasCanvas = makeAtlas(this.signs);
  }

  // ---------------------------------------------------------------- piso (praca.json: pedaços já recortados das ruas e prédios)
  _piso() {
    const F = this.floor, cor = [0xffffff, 0xd8875e, 0x3f86b8], CO = this.CO, SI = this.SI, O = this.O;
    let tri = 0; this._pisoPol = [];
    for (const pc of this.data.piso) {
      { const xs = pc.p.map(q => q[0]), zs = pc.p.map(q => q[1]); this._pisoPol.push({ p: pc.p, h: pc.h || [], b: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }); }
      const ctr = pc.p.map(q => new THREE.Vector2(q[0], q[1])), holes = (pc.h || []).map(h => h.map(q => new THREE.Vector2(q[0], q[1])));
      if (THREE.ShapeUtils.isClockWise(ctr)) ctr.reverse();
      for (const h of holes) if (!THREE.ShapeUtils.isClockWise(h)) h.reverse();
      const faces = THREE.ShapeUtils.triangulateShape(ctr, holes), all = ctr.concat(...holes), base = F.nv;
      _c.set(cor[pc.c]);
      for (const v of all) {
        const dx = v.x - O[0], dz = v.y - O[1], uu = dx * CO + dz * SI, vv = -dx * SI + dz * CO; // UV alinhada ao eixo da praça (2 m por repetição)
        F.p.push(v.x, Y0, v.y); F.n.push(0, 1, 0); F.c.push(_c.r, _c.g, _c.b);
        if (pc.c === 2) F.uv.push(0.06, 0.06); else F.uv.push(uu / 2, vv / 2);
      }
      for (const f of faces) F.i.push(base + f[0], base + f[2], base + f[1]); // shape xy → chão xz: inverte a ordem (face para cima)
      tri += faces.length;
    }
    this.counts.pisoTri = tri;
  }

  // ---------------------------------------------------------------- bordas junto à rua: frades, canaletas com grelha, piso tátil
  _bordas() {
    const K = this.kit, f = this.data.faixas, sem = this.data.semaforos;
    let nf = 0;
    const longe = (x, z) => f.every(c => { const dx = x - c.x, dz = z - c.z, along = Math.abs(dx * c.ux + dz * c.uz); return along > 2.4 || Math.hypot(dx, dz) > c.w; }) && sem.every(s => Math.hypot(x - s.x, z - s.z) > 1.2);
    for (const [x1, z1, x2, z2, nx, nz] of this.data.bordas) {
      const L = Math.hypot(x2 - x1, z2 - z1), ux = (x2 - x1) / L, uz = (z2 - z1) / L, ry = Math.atan2(ux, uz);
      for (let s = 0.75; s < L - 0.5; s += 1.5) { // frades a cada 1,5 m
        const x = x1 + ux * s + nx * 0.55, z = z1 + uz * s + nz * 0.55;
        if (!longe(x, z) || !this.livre(x, z, 4)) continue;
        this.obj('frade', 60, 'concreto', 0x55595d); const sg = this.Q.level === 0 ? 6 : 8; K.cyl(x, Y0, z, 0.11, 0.72, sg, A.concreto, 0x55595d); K.cyl(x, Y0 + 0.72, z, 0.125, 0.06, sg, A.metal, 0x34373a);
        this.colCyl(x, z, 0.12, 0.9); this._fecha(); nf++;
      }
      for (let s = 2; s < L - 1.5; s += 7) { // canaleta: grelha de ferro de 1,2 m junto ao meio-fio
        const x = x1 + ux * (s + 0.6) + nx * 0.22, z = z1 + uz * (s + 0.6) + nz * 0.22;
        K.box(x, Y0 + 0.01, z, 0.3, 0.02, 1.2, ry, A.grelha, 0xffffff);
      }
      for (let s = 0.4; s < L - 0.4; s += 1.0) { // piso tátil de alerta, faixa de 40 cm a 1,1 m da borda
        const x = x1 + ux * (s + 0.5) + nx * 1.1, z = z1 + uz * (s + 0.5) + nz * 1.1;
        if (!longe(x, z)) continue;
        K.box(x, Y0 + 0.01, z, 0.4, 0.02, 1.0, ry, A.tatil, 0xffffff);
      }
    }
    this.counts.frades = nf;
  }

  // ---------------------------------------------------------------- quiosque-restaurante de madeira + módulo da Guarda Municipal
  _quiosque() {
    // Cidade parte 2 (pedido C): o quiosque quebra POR PARTES. Antes era 1 objeto de 900 de vida (15 golpes de marreta, 57 de taco).
    // Agora: 12 pilares (110 = 2 golpes de marreta), telhado (400), parede do fundo (180), 2 muretas com vidro (120), 3 seções de
    // balcão (120), cavalete (30), 8 mesas (60), Guarda (240) e 2 floreiras (80). Com 4 pilares no chão o telhado CAI (update →
    // _telhadoCai): desce até o chão, leva junto o que ficou em pé embaixo dele (pilares, paredes, balcão) e vira um monte quebrável.
    // Com os modelos do Meshy (cidade_p1.js, células 10–13 e 16) o telhado, o balcão, as mesas, a Guarda e as floreiras são os modelos;
    // sem eles, o desenho procedural de antes, dividido nas mesmas partes.
    const K = this.kit, Lz = this.luz, V = this.vid, P = this.M(30, -1, 0, Y0); this.quiosque = { u: 30, v: -1 };
    const dark = 0xc29a76, hx = 4.5, hz = 7.0, H = 3.1;
    const pt = (x, y, z) => { _v.set(x, y, z).applyMatrix4(P); return [_v.x, _v.y, _v.z]; };
    const sub = (x, y, z, ry = 0) => new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z));
    this._fecha();
    K.box(0, 0.07, 0, 2 * hx + 0.4, 0.14, 2 * hz + 0.4, 0, A.deck, 0xffffff, P); // deque do piso: fixo (é chão, fora dos objetos)
    this._deque = { inv: P.clone().invert(), hx: hx + 0.2, hz: hz + 0.2, y: Y0 + 0.14 };
    // pilares (cada um um objeto)
    const posts = [];
    for (const z of [-hz, -hz / 3, hz / 3, hz]) for (const x of [-hx, hx]) posts.push([x, z]);
    for (const x of [-hx / 3, hx / 3]) for (const z of [-hz, hz]) posts.push([x, z]);
    const pilares = [];
    for (const [x, z] of posts) { const o = this.obj('pilar do quiosque', 110, 'madeira', dark); o.inclina = true; K.box(x, 0.14 + H / 2, z, 0.22, H, 0.22, 0, A.woodD, dark, P); this.colBox(P, x, H / 2, z, 0.12, H / 2, 0.12); this._fecha(); pilares.push(o); }
    // telhado: vigas + telhas (modelo ou procedural) + letreiro + lâmpadas; colisor fino na altura do telhado (tiro de baixo acerta)
    const tel = this.obj('telhado do quiosque', 400, 'madeira', 0xb5562f, true);
    for (const z of [-hz, hz]) K.box(0, H + 0.1, z, 2 * hx + 0.3, 0.26, 0.24, 0, A.woodD, dark, P);
    for (const x of [-hx, hx]) K.box(x, H + 0.1, 0, 0.24, 0.26, 2 * hz + 0.3, 0, A.woodD, dark, P);
    const ex = hx + 1.2, ez = hz + 1.2, y0 = H + 0.23, rise = ex * Math.tan(0.44), y1 = y0 + rise, rz = ez - ex;
    // telhado do Meshy 1,6× mais alto (caimento ~36°): visto do chão aparecem as telhas, não só a forração escura de baixo
    if (!this._mdP('telhado', sub(0, y0 - 0.12, 0).multiply(new THREE.Matrix4().makeScale(1, 1.6, 1)), 4, 'xz')) {
      const c0 = pt(-ex, y0, -ez), c1 = pt(ex, y0, -ez), c2 = pt(ex, y0, ez), c3 = pt(-ex, y0, ez), r0 = pt(0, y1, -rz), r1 = pt(0, y1, rz);
      const dentro = pt(0, y0 - 3, 0), acima = pt(0, y1 + 6, 0), tri = [[0, 0], [1, 0], [0.5, 1]], trap = [[0, 0], [1, 0], [0.8, 1], [0.2, 1]];
      for (const [f, uv] of [[[c3, c2, r1], tri], [[c1, c0, r0], tri], [[c2, c1, r0, r1], trap], [[c0, c3, r1, r0], trap]]) {
        K.poly(f, uv, A.telha, 0xffffff, dentro); K.poly(f, uv, A.woodD, 0xe0c4a4, acima); } // telha por cima, forro por baixo
      for (const z of [-ez, ez]) K.box(0, y0 - 0.06, z, 2 * ex, 0.14, 0.06, 0, A.woodD, dark, P); for (const x of [-ex, ex]) K.box(x, y0 - 0.06, 0, 0.06, 0.14, 2 * ez, 0, A.woodD, dark, P);
      K.bar(r0, r1, 0.18, A.telha, 0xc07050);
    }
    K.box(-hx - 0.2, H + 0.65, 1.2, 0.12, 0.8, 7.0, 0, A.white, 0x2a1d14, P);              // letreiro escuro na frente (oeste)
    K.plane(-hx - 0.27, H + 0.65, 1.2, 6.8, 0.72, -Math.PI / 2, A.letreiro, 0xffffff, P);
    K.box(-hx - 0.05, 2.35, 5.4, 0.06, 0.5, 1.1, 0, A.white, 0xa01e1e, P); K.plane(-hx - 0.09, 2.35, 5.4, 1.06, 0.46, -Math.PI / 2, A.aquilo, 0xffffff, P); // placa "A quilo" (pendurada na viga)
    for (const x of [-2.9, -0.6, 1.6]) for (const z of [-4.6, 0, 4.7]) { Lz.box(x, H - 0.45, z, 0.18, 0.12, 0.18, 0, null, 0xfff1c4, P); K.bar(pt(x, H - 0.39, z), pt(x, H + 0.05, z), 0.02, A.metal, 0x222222); }
    this.lamps += 9;
    this.colBox(P, 0, H + 0.75, 0, ex - 0.4, 0.55, ez - 0.4);
    this._fecha();
    // parede do fundo (leste) com o cardápio, e placa "A quilo" na frente (presa na parede)
    // parede do fundo em 5 painéis (cada um com o seu colisor: quebrou um, abre um vão)
    const fundo = [], lp = 2 * hz / 5;
    for (let k = 0; k < 5; k++) { const zc = -hz + lp * (k + 0.5); fundo.push(this.obj('parede do quiosque', 90, 'madeira', 0xd0a682));
      K.box(hx, 0.14 + H / 2, zc, 0.14, H, lp, 0, A.woodD, 0xd0a682, P); this.colBox(P, hx, H / 2, zc, 0.1, H / 2, lp / 2);
      if (k === 1) K.plane(hx - 0.08, 1.9, -3.5, 1.2, 0.6, -Math.PI / 2, A.cardapio, 0xffffff, P);
      this._fecha(); }
    // laterais: mureta de madeira + vidro (cada lado um objeto)
    // laterais em 3 trechos cada (mureta de madeira + vidro; cada trecho com o seu colisor)
    const muretas = [], lm = 2 * hx / 3;
    for (const z of [-hz, hz]) for (let k = 0; k < 3; k++) { const xc = -hx + lm * (k + 0.5); muretas.push(this.obj('mureta do quiosque', 60, 'vidro', dark));
      K.box(xc, 0.14 + 0.5, z, lm, 1.0, 0.12, 0, A.woodD, dark, P);
      V.box(xc, 0.14 + 1.0 + (H - 1.0) / 2, z, lm - 0.08, H - 1.0, 0.03, 0, A.white, 0xbfd8e0, P);
      this.colBox(P, xc, H / 2, z, lm / 2, H / 2, 0.1); this._fecha(); }
    // balcão de buffet: 3 seções de 3 m (frente para oeste, para as mesas)
    const balcoes = [];
    for (const zc of [-2.5, 0.5, 3.5]) { balcoes.push(this.obj('balcão do quiosque', 120, 'madeira', 0xb48a66));
      if (!this._mdP('balcao', sub(2.9, 0.14, zc, -Math.PI / 2), 2, 'x')) {
        K.box(2.9, 0.14 + 0.5, zc, 0.8, 1.0, 3.0, 0, A.woodD, 0xb48a66, P); K.box(2.9, 1.17, zc, 0.9, 0.06, 3.03, 0, A.white, 0xd9d4c8, P);
        V.box(2.55, 1.45, zc, 0.02, 0.5, 2.93, 0, A.white, 0xd0e4ea, P);
        for (let k = 0; k < 2; k++) K.box(2.9, 1.24, zc - 0.75 + k * 1.5, 0.5, 0.08, 1.1, 0, A.white, [0x8d6e63, 0xe0c27a, 0x7cb342, 0xd84315, 0xfff3e0, 0xa1887f][(balcoes.length - 1) * 2 + k], P);
      }
      this.colBox(P, 2.9, 0.6, zc, 0.45, 0.6, 1.5); this._fecha(); }
    // cavalete de salgados na frente
    this.obj('cavalete', 30, 'madeira', 0x8a6a3c);
    { const C = this.M(30 - hx - 1.6, 3.2, Math.PI / 2, Y0), q4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
      K.poly([pt2(C, -0.3, 0, -0.2), pt2(C, 0.3, 0, -0.2), pt2(C, 0.3, 1.0, 0), pt2(C, -0.3, 1.0, 0)], q4, A.cavalete, 0xffffff, pt2(C, 0, 0.5, 0.5));
      K.poly([pt2(C, 0.3, 0, 0.2), pt2(C, -0.3, 0, 0.2), pt2(C, -0.3, 1.0, 0), pt2(C, 0.3, 1.0, 0)], q4, A.cavalete, 0xffffff, pt2(C, 0, 0.5, -0.5));
      this.colBox(C, 0, 0.5, 0, 0.3, 0.5, 0.22); }
    this._fecha();
    // telhado cai com 4 pilares no chão; o que estiver embaixo e em pé cai junto
    this.telhadoQ = { o: tel, pilares, leva: [...pilares, ...fundo, ...muretas, ...balcoes], P, H, caiu: false };
    // mesas e cadeiras de madeira dentro (frente aberta a oeste); comida estragada em cima (decoração, some com a mesa — pedido G).
    // Correções p3: a mesa e cada uma das 4 cadeiras são objetos PRÓPRIOS (antes o conjunto era 1 objeto: acertar uma cadeira
    // quebrava a mesa e as 4 cadeiras juntas e os destroços saíam todos do centro da mesa). Com o modelo, as peças soltas do modelo
    // (componentesModelo) viram os objetos; o colisor de cada cadeira é a caixa da sua peça.
    const mesaM = temModelo('mesa'), topo = mesaM ? topoModelo('mesa', 0.3) : 0.74, comidas = ['comida_pipoca', 'comida_refri', 'comida_prato'];
    const pecas = mesaM ? componentesModelo('mesa') : null, iMesa = pecas ? pecas.reduce((b, q, i) => Math.hypot(q.c[0], q.c[2]) < Math.hypot(pecas[b].c[0], pecas[b].c[2]) ? i : b, 0) : -1;
    let nm = 0;
    for (const x of [-2.9, -0.6]) for (const z of [-4.6, -1.5, 1.6, 4.7]) {
      const Ms = sub(x, 0.14, z, (nm % 2) * Math.PI / 2);
      this.obj('mesa do quiosque', 60, 'madeira', 0xb88a5c);
      if (pecas) this.counts.triMeshy = (this.counts.triMeshy || 0) + modeloTris(this.mod, 'mesa', Ms, pecas[iMesa].tris);
      else { K.box(x, 0.14 + 0.74, z, 0.9, 0.05, 0.9, 0, A.deck, 0xb88a5c, P); K.box(x, 0.14 + 0.37, z, 0.1, 0.74, 0.1, 0, A.woodD, dark, P); K.box(x, 0.16, z, 0.5, 0.04, 0.5, 0, A.woodD, dark, P); }
      // 1 a 2 itens de comida por mesa (sem sortear do R da praça: o resto do desenho não muda)
      for (let k = 0; k < 1 + (nm % 2); k++) { const c = comidas[(nm + k * 2) % 3]; this._md(c, sub(x + (k ? 0.18 : -0.12), 0.14 + topo + 0.005, z + (k ? -0.15 : 0.1), nm * 1.3 + k)); }
      this.colBox(P, x, 0.45, z, 0.48, 0.45, 0.48); this._fecha();
      if (pecas) for (let i = 0; i < pecas.length; i++) { if (i === iMesa) continue; const q = pecas[i];
        this.obj('cadeira do quiosque', 25, 'madeira', 0xa87a50); this.counts.triMeshy += modeloTris(this.mod, 'mesa', Ms, q.tris);
        this.colBox(Ms, (q.lo[0] + q.hi[0]) / 2, (q.lo[1] + q.hi[1]) / 2, (q.lo[2] + q.hi[2]) / 2, (q.hi[0] - q.lo[0]) / 2 * 0.9, (q.hi[1] - q.lo[1]) / 2, (q.hi[2] - q.lo[2]) / 2 * 0.9); this._fecha(); }
      else for (const [dx, dz, r] of [[0.65, 0, 0], [-0.65, 0, 0], [0, 0.65, 1], [0, -0.65, 1]]) {
        this.obj('cadeira do quiosque', 25, 'madeira', 0xa87a50);
        const cx = x + dx, cz = z + dz; K.box(cx, 0.14 + 0.45, cz, 0.42, 0.04, 0.42, 0, A.deck, 0xa87a50, P);
        for (const [a, b] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) K.box(cx + a, 0.14 + 0.22, cz + b, 0.04, 0.45, 0.04, 0, A.woodD, dark, P);
        const bx = r ? 0 : Math.sign(dx) * 0.2, bz = r ? Math.sign(dz) * 0.2 : 0; K.box(cx + bx, 0.14 + 0.72, cz + bz, r ? 0.42 : 0.04, 0.5, r ? 0.04 : 0.42, 0, A.woodD, dark, P);
        this.colBox(P, cx, 0.5, cz, 0.22, 0.5, 0.22); this._fecha();
      }
      nm++;
    }
    // módulo da Guarda Municipal (contêiner cinza colado no lado oeste, ao norte)
    // Correções p3 (a Guarda quebrada ficava estranha): o modelo é uma casca oca de uma face → com o lado de dentro (escuro); a placa
    // e a lâmpada pertencem aos pedaços (a placa cai com o 1º pedaço, a lâmpada com o pedaço dela) em vez de ficarem no ar; 1 colisor
    // por pedaço (antes a caixa inteira 3,4×2,7×5,4 continuava sólida e invisível depois dos pedaços saírem); chapas grandes no chão.
    this.obj('guarda', 240, 'metal', 0x9aa1a8, true);
    const G = this.M(23.4, -4.9, 0, Y0), og = this._o;
    if (this._mdP('guarda', G, 3, 'z', 0.42)) { const k0 = this.kit.nv; K.plane(-1.74, 2.25, 0, 3.0, 0.75, -Math.PI / 2, A.guarda, 0xffffff, G);
      og.chapas = true; og.decos = [{ m: 'kit', a: k0, b: this.kit.nv, todas: true }]; }
    else {
      K.box(0, 1.35, 0, 3.4, 2.7, 5.4, 0, A.white, 0x9aa1a8, G); K.box(0, 2.76, 0, 3.6, 0.12, 5.6, 0, A.concreto, 0xa4aab0, G);
      K.plane(-1.71, 2.25, 0, 3.0, 0.75, -Math.PI / 2, A.guarda, 0xffffff, G);
      K.box(-1.72, 1.05, 1.4, 0.04, 2.0, 0.9, 0, A.white, 0x56606a, G); K.box(-1.72, 1.4, -1.0, 0.04, 0.9, 1.6, 0, A.vitrine, 0x8899a6, G);
      K.box(0, 1.35, 2.71, 3.0, 0.25, 0.02, 0, A.white, 0x1d3f7a, G);
    }
    const l0 = this.luz.nv; Lz.box(-1.75, 2.62, 1.4, 0.06, 0.1, 0.25, 0, null, 0x9ec8ff, G); this.lamps++;
    if (og.partes) { const [z0, z1] = caixaModelo('guarda').filter((_, i) => i % 3 === 2), np = og.partes.length; // pedaços em ordem no eixo z local
      const perto = (z) => og.partes[Math.max(0, Math.min(np - 1, Math.floor((z - z0) / (z1 - z0) * np)))];
      og.decos.push({ m: 'luz', a: l0, b: this.luz.nv, p: perto(1.4) });
      for (const zc of [-1.8, 0, 1.8]) { const c0 = this.cols.length; this.colBox(G, 0, 1.35, zc, 1.7, 1.35, 0.9); this.cols[c0].parte = perto(zc); } }
    else this.colBox(G, 0, 1.35, 0, 1.7, 1.35, 2.7);
    this._fecha();
    // floreiras na frente (objeto próprio cada uma); o R da praça é sorteado igual com ou sem modelo (o resto do desenho não muda)
    for (const z of [-1.0, 7.4]) { this.obj('floreira', 80, 'concreto', 0xc9c4b8); const F = this.M(30 - hx - 0.9, z - 1, 0, Y0); const md = this._mdP('floreira', F, 2, 'z');
      if (!md) K.box(0, 0.3, 0, 0.8, 0.6, 1.6, 0, A.concreto, 0xc9c4b8, F);
      for (let k = 0; k < 7; k++) { const a = this.R(), b = this.R(), c = this.R(); if (!md) K.ball(...pt3(F, (a - 0.5) * 0.5, 0.75 + b * 0.15, (c - 0.5) * 1.3), 0.16, [0xd81b60, 0xfdd835, 0xffffff, 0x8e24aa, 0x43a047][k % 5]); }
      this.colBox(F, 0, 0.3, 0, 0.4, 0.3, 0.8); this._fecha(); }
  }
  // colisor = caixa do modelo (k encolhe no plano: a caixa do modelo inclui pontas finas)
  _colModelo(nome, M, k = 0.92) { const b = caixaModelo(nome); this.colBox(M, (b[0] + b[3]) / 2, (b[1] + b[4]) / 2, (b[2] + b[5]) / 2, (b[3] - b[0]) / 2 * k, (b[4] - b[1]) / 2, (b[5] - b[2]) / 2 * k); }
  // modelo em n pedaços (quebra aos poucos: cada golpe/tiro tira o pedaço mais perto do acerto, como as paredes das casas)
  _mdP(nome, M, n, eixo, interno = 0) { if (!temModelo(nome)) return false; const ps = modeloPartes(this.mod, nome, M, n, eixo, interno); const o = this._o;
    if (o) o.partes = (o.partes || []).concat(ps); this.counts.triMeshy = (this.counts.triMeshy || 0) + ps.reduce((a, q) => a + q.tri, 0); return true; }
  // modelo do Meshy da praça (cidade_p1.js) na malha 'cidade'; sem o modelo → false (a peça usa o procedural)
  _md(nome, M, col) { if (!temModelo(nome)) return false; this.counts.triMeshy = (this.counts.triMeshy || 0) + modelo(this.mod, nome, M, col); return true; }

  // ---------------------------------------------------------------- relógio de sol (modelo em marcos.js): base com marcas + bancos de deque
  _relogio() {
    const K = this.kit, c = this.loc(174.9, -18.9); this.relogio = c;
    const P = this.M(c[0], c[1], 0, Y0);
    K.cyl(0, 0, 0, 3.4, 0.05, 12, A.concreto, 0xe8e6e0, P);
    for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2; K.box(Math.cos(a) * 2.9, 0.055, Math.sin(a) * 2.9, 0.5, 0.012, 0.08, -a, A.white, 0x3b3b3b, P); }
    let nb = 0;
    for (let k = 0; k < 6; k++) {
      const a = k * Math.PI / 3, x = Math.cos(a) * 6.5, z = Math.sin(a) * 6.5, B = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromAxisAngle(UP, -a), new THREE.Vector3(1, 1, 1)));
      const banco = (bx, bz, lx, lz) => { this.obj('banco', 150, 'concreto', 0x8d8a84); K.box(bx, 0.39, bz, lx, 0.08, lz, 0, A.deck, 0xffffff, B); K.box(bx, 0.17, bz, lx - 0.25, 0.34, lz - 0.25, 0, A.concreto, 0x8d8a84, B); this.colBox(B, bx, 0.22, bz, lx / 2, 0.22, lz / 2); this._fecha(); };
      banco(0, 0, 1.2, 3.0); nb++;
      if (k === 1 || k === 4) banco(0.9, 1.9, 3.0, 1.2); // em L
      if (k % 2 === 0) { const L = new THREE.Vector3(1.2, 0, -2.0).applyMatrix4(B); this._lixeiraMadeira(L.x, L.z); }
    }
    this.counts.bancos = nb;
  }
  _lixeiraMadeira(x, z) {
    const K = this.kit; if (!this.livre(x, z, 4)) return;
    this.obj('lixeira', 60, 'madeira', 0x9a6b42, true);
    if (!this._md('lixeira_madeira', this.Mw(x, z, (x * 7.13 + z * 3.7) % 6.28, Y0))) { K.cyl(x, Y0, z, 0.28, 0.85, 8, A.deck, 0x9a6b42); K.cyl(x, Y0 + 0.85, z, 0.3, 0.1, 8, A.woodD, 0xb08a6a); }
    this.colCyl(x, z, 0.3, 0.95); this._fecha();
  }

  // ---------------------------------------------------------------- canteiros com palmeira, árvores com murinho de pedra, memorial
  _verde() {
    const K = this.kit;
    let nc = 0;
    for (const t of this.W.map.trees) {
      const [u, v] = this.loc(t[0], t[1]); if (Math.abs(u) > 72 || Math.abs(v) > 18) continue;
      const P = this.M(u, v, 0, Y0);
      if (t[3] === 1) { // canteiro de 3 × 3 m: grama sintética com meio-fio branco
        K.box(0, 0.03, 0, 2.7, 0.06, 2.7, 0, A.grama, 0xffffff, P);
        for (const [x, z, lx, lz] of [[0, -1.42, 3.0, 0.16], [0, 1.42, 3.0, 0.16], [-1.42, 0, 0.16, 2.7], [1.42, 0, 0.16, 2.7]]) K.box(x, 0.1, z, lx, 0.2, lz, 0, A.white, 0xf4f4f0, P);
        nc++;
      } else { // árvore grande de copa larga: canteiro redondo com murinho de pedra (o do meio, perto dos bancos, só meio-fio)
        const muro = Math.abs(u - this.relogio[0]) > 10;
        if (muro) this.obj('mureta', 300, 'concreto', 0x8a8a80);
        K.cyl(0, 0.0, 0, muro ? 1.95 : 1.3, 0.07, 12, A.grama, 0xc0d8a0, P);
        if (muro) for (let k = 0; k < 12; k++) { const a = k / 12 * Math.PI * 2, a1 = (k + 1) / 12 * Math.PI * 2; const pa = [Math.cos(a) * 2.1, Math.sin(a) * 2.1], pb = [Math.cos(a1) * 2.1, Math.sin(a1) * 2.1];
          K.box((pa[0] + pb[0]) / 2, 0.24, (pa[1] + pb[1]) / 2, 0.32, 0.48, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) + 0.12, Math.atan2(pb[0] - pa[0], pb[1] - pa[1]), A.pedra, 0xffffff, P);
          this.colBox(P, (pa[0] + pb[0]) / 2, 0.24, (pa[1] + pb[1]) / 2, 0.16, 0.24, Math.hypot(pb[0] - pa[0], pb[1] - pa[1]) / 2 + 0.06, Math.atan2(pb[0] - pa[0], pb[1] - pa[1])); }
        this._fecha();
        if (!muro) for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2; K.box(Math.cos(a) * 1.35, 0.1, Math.sin(a) * 1.35, 0.14, 0.2, 0.9, -a, A.white, 0xf4f4f0, P); }
      }
    }
    this.counts.canteiros = nc;
    // memorial (pedestal de granito com placa)
    this.obj('memorial', 400, 'concreto', 0x5d5a57);
    const [mu, mv] = this.loc(228.9, -4.6), P = this.M(mu, mv, 0, Y0);
    K.box(0, 0.12, 0, 1.6, 0.24, 1.6, 0, A.concreto, 0x9e9a92, P); K.box(0, 0.75, 0, 0.9, 1.1, 0.9, 0, A.concreto, 0x5d5a57, P);
    K.plane(-0.46, 0.85, 0, 0.5, 0.5, -Math.PI / 2, A.placa, 0xffffff, P); K.box(0, 1.5, 0, 0.5, 0.4, 0.4, 0, A.metal, 0x7a6a3a, P);
    this.colBox(P, 0, 0.8, 0, 0.8, 0.8, 0.8); this._fecha();
  }

  // ---------------------------------------------------------------- parquinho colorido (piso emborrachado vem do praca.json)
  _parquinho() {
    const K = this.kit, pq = this.data.parquinho.map(q => this.loc(q[0], q[1]));
    let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9; for (const [u, v] of pq) { u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const cu = (u0 + u1) / 2, cv = (v0 + v1) / 2, P = this.M(cu, cv, 0, Y0), hw = (u1 - u0) / 2, hd = (v1 - v0) / 2;
    // cerquinha baixa
    for (const [x, z, lx, lz] of [[0, -hd, 2 * hw, 0.06], [0, hd, 2 * hw - 3, 0.06], [-hw, 0, 0.06, 2 * hd], [hw, 0, 0.06, 2 * hd]]) { K.box(x, 0.5, z, lx, 0.05, lz, 0, A.white, 0x1e88e5, P); K.box(x, 0.12, z, lx, 0.05, lz, 0, A.white, 0x1e88e5, P); }
    for (let s = -hw; s <= hw; s += 1.2) for (const z of [-hd, hd]) if (z < 0 || Math.abs(s) > 1.5) K.box(s, 0.27, z, 0.05, 0.54, 0.05, 0, A.white, 0xfdd835, P);
    // escorregador com torre
    // Cidade parte 2: brinquedos do Meshy (cidade_p1.js, células 14, 15, 17–19) com colisor na caixa do modelo; vidas para 3–6 golpes
    // de marreta (60): escorregador 250, balanço 200, gangorra 150, gira-gira 220, casinha 200
    this.obj('escorregador', 250, 'metal', 0xe53935);
    const E = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeTranslation(-hw + 4, 0, -1));
    const EM = new THREE.Matrix4().multiplyMatrices(E, new THREE.Matrix4().makeTranslation(1.1, 0, 0));
    if (this._mdP('escorregador', EM, 3, 'x')) this._colModelo('escorregador', EM); else {
    for (const [x, z] of [[-0.8, -0.8], [0.8, -0.8], [-0.8, 0.8], [0.8, 0.8]]) K.box(x, 1.1, z, 0.12, 2.2, 0.12, 0, A.white, 0xe53935, E);
    K.box(0, 1.25, 0, 1.8, 0.1, 1.8, 0, A.white, 0xfdd835, E); for (const [a, b] of [[[-0.9, -0.9], [0.9, -0.9]], [[0.9, -0.9], [0.9, 0.9]], [[0.9, 0.9], [-0.9, 0.9]], [[-0.9, 0.9], [-0.9, -0.9]]])
      K.poly([pt3(E, a[0], 2.2, a[1]), pt3(E, b[0], 2.2, b[1]), pt3(E, 0, 2.9, 0)], [[0, 0], [1, 0], [0.5, 1]], A.brinquedo, 0xffffff, pt3(E, 0, 1.5, 0));
    const esc = [pt3(E, 0.9, 1.3, -0.35), pt3(E, 3.6, 0.15, -0.35), pt3(E, 3.6, 0.15, 0.35), pt3(E, 0.9, 1.3, 0.35)], q4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
    K.poly(esc, q4, A.white, 0x1e88e5, pt3(E, 2, -3, 0)); K.poly(esc.map(q => [q[0], q[1] - 0.03, q[2]]), q4, A.white, 0x1565c0, pt3(E, 2, 5, 0));
    for (let k = 0; k < 4; k++) K.box(-1.2, 0.2 + k * 0.3, 0, 0.5, 0.05, 0.3, 0, A.white, 0x43a047, E);
    this.colBox(E, 0, 1.1, 0, 0.95, 1.1, 0.95); }
    this._fecha();
    // balanço
    this.obj('balanco', 200, 'metal', 0xfdd835);
    const B = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeTranslation(1.5, 0, -hd + 2.5));
    if (this._mdP('balanco', B, 3, 'x')) { const b = caixaModelo('balanco'), lx = (b[3] - b[0]) / 2, lz = (b[5] - b[2]) / 2; // 2 cavaletes + travessa + assentos (golpe pega em qualquer parte)
      for (const x of [-lx + 0.1, lx - 0.1]) this.colBox(B, x, 1.1, 0, 0.1, 1.1, Math.min(lz, 0.95)); this.colBox(B, 0, 2.2, 0, lx, 0.1, 0.1); this.colBox(B, 0, 1.3, 0, lx - 0.4, 0.85, 0.2); // assentos + correntes (0,45–2,15 m)
    } else {
    for (const x of [-1.8, 1.8]) { K.bar(pt3(B, x, 0, -0.9), pt3(B, x, 2.3, 0), 0.08, A.white, 0xfdd835); K.bar(pt3(B, x, 0, 0.9), pt3(B, x, 2.3, 0), 0.08, A.white, 0xfdd835); this.colBox(B, x, 1.1, 0, 0.08, 1.1, 0.9); }
    K.bar(pt3(B, -1.85, 2.3, 0), pt3(B, 1.85, 2.3, 0), 0.09, A.white, 0xe53935);
    for (const x of [-0.8, 0.8]) { K.bar(pt3(B, x - 0.2, 2.3, 0), pt3(B, x - 0.2, 0.55, 0), 0.02, A.metal, 0x333333); K.bar(pt3(B, x + 0.2, 2.3, 0), pt3(B, x + 0.2, 0.55, 0), 0.02, A.metal, 0x333333); K.box(x, 0.52, 0, 0.5, 0.05, 0.22, 0, A.white, 0x212121, B); }
    this.colBox(B, 0, 2.3, 0, 1.85, 0.1, 0.1); this.colBox(B, 0, 1.3, 0, 1.0, 0.85, 0.2); } // travessa e assentos também (golpe largo pega)
    this._fecha();
    // gangorra, gira-gira e casinha
    this.obj('gangorra', 150, 'metal', 0x43a047); // QA: era parte do gira-gira e não tinha colisor (caixa baixa sólida, como os outros brinquedos)
    const G = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeTranslation(hw - 4, 0, 2.5));
    if (this._mdP('gangorra', G, 2, 'x')) this._colModelo('gangorra', G); else {
    K.box(0, 0.25, 0, 0.3, 0.5, 0.3, 0, A.white, 0x6d4c41, G); K.box(0, 0.5, 0, 3.2, 0.08, 0.25, 0.12, A.white, 0x43a047, G);
    for (const x of [-1.4, 1.4]) K.box(x, 0.75, 0, 0.05, 0.3, 0.4, 0, A.white, 0xe53935, G);
    this.colBox(G, 0, 0.5, 0, 1.6, 0.4, 0.2); }
    this._fecha();
    this.obj('gira-gira', 220, 'metal', 0x777777);
    const R = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeTranslation(hw - 4, 0, -2.2));
    if (this._mdP('giragira', R, 4, 'xz')) { const b = caixaModelo('giragira'); this.colCyl(...pt2xz(R, 0, 0), Math.min(1.25, (b[3] - b[0]) / 2), Math.max(0.9, b[4] - b[1])); } else {
    K.cyl(0, 0, 0, 1.2, 0.18, 12, A.brinquedo, 0xffffff, R); K.cyl(0, 0.18, 0, 0.06, 0.8, 6, A.metal, 0x777777, R);
    for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2; K.bar(pt3(R, 0, 0.95, 0), pt3(R, Math.cos(a) * 1.1, 0.7, Math.sin(a) * 1.1), 0.04, A.white, 0xfdd835); }
    this.colCyl(...pt2xz(R, 0, 0), 1.2, 1.0); } // colisor até as alças (antes 40 cm: o golpe passava por cima)
    this._fecha();
    this.obj('casinha', 200, 'madeira', 0xffcc80);
    const C = new THREE.Matrix4().multiplyMatrices(P, new THREE.Matrix4().makeTranslation(0.5, 0, 2.3));
    if (this._mdP('casinha', C, 3, 'x')) this._colModelo('casinha', C); else {
    K.box(0, 0.75, 0, 1.6, 1.5, 1.4, 0, A.white, 0xffcc80, C); for (const s of [-1, 1]) { const f = [pt3(C, -0.9, 1.5, 0.8 * s), pt3(C, 0.9, 1.5, 0.8 * s), pt3(C, 0.9, 2.2, 0), pt3(C, -0.9, 2.2, 0)], q4 = [[0, 0], [1, 0], [1, 1], [0, 1]];
      K.poly(f, q4, A.white, 0xd84315, pt3(C, 0, 0.5, 0)); K.poly(f, q4, A.white, 0x8f2d10, pt3(C, 0, 6, 0)); }
    K.box(0, 0.5, 0.71, 0.5, 0.9, 0.02, 0, A.white, 0x5d4037, C);
    this.colBox(C, 0, 0.75, 0, 0.8, 0.75, 0.7); }
    this._fecha();
    // bancos de praça em volta
    for (const s of [-1, 1]) { const x = s * (hw + 1.4); this._bancoComum(...this.w(cu + x, cv), -this.TH + Math.PI / 2); }
  }
  _bancoComum(x, z, ry) {
    const K = this.kit, B = this.Mw(x, z, ry, Y0); this.obj('banco', 120, 'madeira', 0x8a6a3c);
    for (let k = 0; k < 3; k++) K.box(0, 0.45, -0.18 + k * 0.17, 1.8, 0.04, 0.12, 0, A.deck, 0xffffff, B);
    for (let k = 0; k < 2; k++) K.box(0, 0.65 + k * 0.15, 0.3, 1.8, 0.1, 0.03, 0, A.deck, 0xffffff, B);
    for (const sx of [-0.75, 0.75]) { K.box(sx, 0.22, 0, 0.06, 0.45, 0.55, 0, A.metal, 0x2c2c2c, B); K.box(sx, 0.62, 0.32, 0.06, 0.45, 0.05, 0, A.metal, 0x2c2c2c, B); }
    this.colBox(B, 0, 0.3, 0, 0.9, 0.3, 0.3); this._fecha();
  }

  // ---------------------------------------------------------------- tendas de feira (roupas, frutas, comida) com lona transparente
  _feira() {
    const K = this.kit, V = this.vid;
    const pts = [[130.7, -26.5], [135.1, -25.3], [139.5, -24.2], [132.7, -34.2], [137.1, -33.1], [141.4, -32.0]];
    pts.forEach(([x, z], i) => {
      const [u, v] = this.loc(x, z), vm = pts.reduce((a, q) => a + this.loc(q[0], q[1])[1], 0) / pts.length; // frente virada para o corredor do meio
      const P = this.M(u, v, v < vm ? 0 : Math.PI, Y0), lona = A['lona' + (i % 3)];
      this.obj('tenda', 200, 'madeira', 0xb0b4b8, true);
      for (const [px, pz] of [[-1.45, -1.45], [1.45, -1.45], [-1.45, 1.45], [1.45, 1.45]]) { K.box(px, 1.15, pz, 0.05, 2.3, 0.05, 0, A.metal, 0xb0b4b8, P); this.colBox(P, px, 1.15, pz, 0.05, 1.15, 0.05); }
      const p = (a, b, c) => pt3(P, a, b, c);
      for (const [a, b] of [[[-1.6, -1.6], [1.6, -1.6]], [[1.6, -1.6], [1.6, 1.6]], [[1.6, 1.6], [-1.6, 1.6]], [[-1.6, 1.6], [-1.6, -1.6]]]) {
        const f = [p(a[0], 2.3, a[1]), p(b[0], 2.3, b[1]), p(0, 3.0, 0)]; K.poly(f, [[0, 0], [1, 0], [0.5, 1]], lona, 0xffffff, p(0, 1, 0)); K.poly(f, [[0, 0], [1, 0], [0.5, 1]], lona, 0x999999, p(0, 6, 0)); }
      for (const s of [-1, 1]) K.box(0, 2.18, s * 1.6, 3.2, 0.22, 0.02, 0, lona, 0xffffff, P);
      V.box(0, 1.2, -1.45, 2.9, 2.2, 0.02, 0, A.white, 0xe8f0f2, P); // lona plástica transparente no fundo
      if (i % 3 === 1) { // banca de frutas
        K.box(0, 0.42, 0.9, 2.6, 0.84, 0.9, 0, A.woodD, 0x9b7653, P); K.poly([p(-1.3, 1.1, 0.45), p(1.3, 1.1, 0.45), p(1.3, 0.86, 1.35), p(-1.3, 0.86, 1.35)], [[0, 1], [1, 1], [1, 0], [0, 0]], A.frutas, 0xffffff, p(0, 0, -1));
        this.colBox(P, 0, 0.5, 0.9, 1.3, 0.5, 0.45);
      } else { // roupas penduradas + mesa de comida/roupa dobrada
        K.bar(p(-1.4, 2.0, 0.0), p(1.4, 2.0, 0.0), 0.03, A.metal, 0x888888);
        K.box(0, 1.45, 0.0, 2.6, 1.1, 0.04, 0, A.roupas, 0xffffff, P);
        K.box(0, 0.4, 1.0, 2.2, 0.8, 0.7, 0, A.white, 0x37474f, P); K.box(0, 0.83, 1.0, 2.2, 0.06, 0.7, 0, A.roupas, 0xffffff, P);
        this.colBox(P, 0, 0.45, 1.0, 1.1, 0.45, 0.35);
      }
      this._fecha();
    });
    this.counts.tendas = pts.length;
    // bicicletário coberto junto à Barão
    this.obj('bicicletario', 300, 'metal', 0x5c6670);
    const [bu, bv] = this.loc(123.5, -31), P = this.M(bu + 1.2, bv, 0, Y0);
    for (const [x, z] of [[-1.6, -5], [1.6, -5], [-1.6, 5], [1.6, 5]]) { K.box(x, 1.25, z, 0.1, 2.5, 0.1, 0, A.metal, 0x5c6670, P); this.colBox(P, x, 1.25, z, 0.06, 1.25, 0.06); }
    K.box(0, 2.55, 0, 3.8, 0.08, 11, 0, A.metal, 0x8a949c, P);
    for (let k = -4; k <= 4; k += 2) { K.bar(pt3(P, -0.6, 0, k), pt3(P, -0.6, 0.8, k), 0.05, A.metal, 0x9aa3ab); K.bar(pt3(P, 0.6, 0, k), pt3(P, 0.6, 0.8, k), 0.05, A.metal, 0x9aa3ab); K.bar(pt3(P, -0.6, 0.8, k), pt3(P, 0.6, 0.8, k), 0.05, A.metal, 0x9aa3ab); }
  }

  // ---------------------------------------------------------------- varais de lâmpadas entre as palmeiras (acesos à noite)
  _varais() {
    const K = this.kit, Lz = this.luz, palms = [];
    for (const t of this.W.map.trees) if (t[3] === 1) { const [u, v] = this.loc(t[0], t[1]); if (Math.abs(u) < 72 && Math.abs(v) < 16) palms.push({ u, v, x: t[0], z: t[1] }); }
    const N = palms.filter(p => p.v < 0), S = palms.filter(p => p.v > 0);
    const roof = { u0: 20.5, u1: 35.8, v0: -9.4, v1: 7.4 };
    const cruza = (a, b) => { for (let k = 0; k <= 20; k++) { const t = k / 20, u = a.u + (b.u - a.u) * t, v = a.v + (b.v - a.v) * t; if (u > roof.u0 && u < roof.u1 && v > roof.v0 && v < roof.v1) return true; } return false; };
    const pairs = [];
    for (const n of N) for (const s of S) if (Math.abs(s.u - n.u) < 13.5 && Math.abs(s.u - n.u) > 1 && !cruza(n, s)) pairs.push([n, s]);
    let nb = 0;
    const H = 5.0, cols = [0xffd27a, 0xffe6a8, 0xffb35c];
    this.varais = [];
    for (const [a, b] of pairs) {
      const vr = { k0: K.nv, l0: Lz.nv, a: [a.x, a.z], b: [b.x, b.z] }; this.varais.push(vr);
      const L = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(6, Math.round(L / 1.6)), sag = 0.05 * L;
      let prev = null;
      for (let k = 0; k <= n; k++) {
        const t = k / n, x = a.x + (b.x - a.x) * t, z = a.z + (b.z - a.z) * t, y = H + Y0 - sag * 4 * t * (1 - t), q = [x, y, z];
        if (prev) K.bar(prev, q, 0.018, A.metal, 0x1a1a1a);
        prev = q;
        if (k > 0 && k < n) for (let j = 0; j < 2; j++) { const tt = (k - 0.5 + j * 0.5) / n; if (j === 0 && k === 1) continue; const xx = a.x + (b.x - a.x) * tt, zz = a.z + (b.z - a.z) * tt, yy = H + Y0 - sag * 4 * tt * (1 - tt) - 0.12;
          Lz.ball(xx, yy, zz, 0.07, cols[(k + j) % 3]); nb++; }
      }
      vr.k1 = K.nv; vr.l1 = Lz.nv;
    }
    this.counts.lampadasVaral = nb; this.lamps += nb; this.counts.varais = pairs.length;
  }

  // ---------------------------------------------------------------- postes curvos da praça + 2 postes altos com câmera
  _postes() {
    const K = this.kit, Lz = this.luz;
    const lista = [];
    for (let u = -54; u <= 64; u += 18) { lista.push([u, -10.6 + (u > 40 ? 1.4 : 0)]); lista.push([u + 9, 13.0]); }
    let np = 0;
    for (const [u, v] of lista) {
      const [x, z] = this.w(u, v);
      if (!this.livre(x, z, 5) || this._ocupado(u, v) || this.naRua(x, z)) continue;
      const P = this.M(u, v, v < 0 ? Math.PI / 2 : -Math.PI / 2, Y0); this.obj('poste', 200, 'metal', 0x2f3438);
      K.cyl(0, 0, 0, 0.09, 4.2, 8, A.metal, 0x2f3438, P);
      const arc = [[0, 4.2, 0], [0.15, 4.65, 0], [0.45, 4.9, 0], [0.85, 4.95, 0]].map(q => pt3(P, ...q));
      for (let k = 0; k < 3; k++) K.bar(arc[k], arc[k + 1], 0.07, A.metal, 0x2f3438);
      K.box(0.95, 4.86, 0, 0.42, 0.14, 0.26, 0, A.metal, 0x2f3438, P); Lz.box(0.95, 4.78, 0, 0.34, 0.04, 0.2, 0, null, 0xfff0c8, P);
      this.colCyl(x, z, 0.12, 4.2); this._fecha(); np++; this.lamps++;
    }
    for (const [u, v] of [[-57, 4], [40, -6.5]]) { // postes altos com câmera de segurança
      const [x, z] = this.w(u, v), P = this.M(u, v, 0, Y0); this.obj('poste alto', 350, 'concreto', 0x9c9c9c);
      K.cyl(0, 0, 0, 0.13, 8, 8, A.concreto, 0x9c9c9c, P, 0.09);
      K.box(0, 7.4, 0.25, 0.08, 0.08, 0.5, 0, A.metal, 0x333333, P); K.box(0, 7.3, 0.5, 0.18, 0.18, 0.32, 0.3, A.white, 0xeeeeee, P); K.ball(...pt3(P, 0, 7.15, 0.5), 0.09, 0x222222);
      K.box(0, 6.6, -0.18, 0.3, 0.4, 0.15, 0, A.white, 0xdddddd, P);
      this.colCyl(x, z, 0.15, 3); this._fecha(); np++;
    }
    this.counts.postes = np;
  }
  // área já usada por algo grande (quiosque, relógio, parquinho, tendas)? coordenadas locais
  _ocupado(u, v) {
    if (!this.arvL) { this.arvL = []; for (const t of this.W.map.trees) { const [a, b] = this.loc(t[0], t[1]); if (Math.abs(a) < 75 && Math.abs(b) < 20) this.arvL.push([a, b, t[3] === 1 ? 2.2 : 2.6]); } }
    for (const [a, b, r] of this.arvL) if (Math.hypot(u - a, v - b) < r) return true;
    if (u > 19 && u < 37 && v > -10.5 && v < 8.5) return true;
    if (this.relogio && Math.hypot(u - this.relogio[0], v - this.relogio[1]) < 8.5) return true;
    if (u > -43 && u < -17 && v > -13 && v < 0.5) return true;
    if (u < -42 && v > -12 && v < -1) return true;
    return false;
  }

  // ---------------------------------------------------------------- lixo (contêineres pretos), patinetes, placa do táxi
  _mobiliario() {
    const K = this.kit;
    let nc = 0;
    for (const [u, v] of [[-50, -11.2], [-14, -11.6], [14, -11.2], [42, -10.2], [62, -9.4], [-56, 12.3], [-24, 12.6], [6, 12.6], [40, 12.6], [58, 11.6]]) {
      const [x, z] = this.w(u, v); if (!this.livre(x, z, 5) || this._ocupado(u, v) || this.naRua(x, z, 1)) continue;
      const P = this.M(u, v, 0, Y0); this.obj('conteiner de lixo', 150, 'metal', 0x1d1f21, true);
      if (!this._mdP('conteiner', this.M(u, v, v > 0 ? Math.PI : 0, Y0), 2, 'x')) { // parte 2: contêiner do Meshy, frente (alça/tampa) para a praça
      K.box(0, 0.62, 0, 1.25, 1.0, 0.8, 0, A.white, 0x1d1f21, P); K.box(0, 1.15, -0.05, 1.3, 0.08, 0.9, -0, A.white, 0x2a2c2e, P);
      K.box(0, 0.95, 0.42, 1.0, 0.06, 0.06, 0, A.metal, 0x111111, P);
      for (const [a, b] of [[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]]) K.cyl(a, 0, b, 0.06, 0.12, 6, A.metal, 0x111111, P); }
      this.colBox(P, 0, 0.6, 0, 0.64, 0.6, 0.42); this._fecha(); nc++;
    }
    this.counts.conteineres = nc;
    // patinetes elétricos estacionados (QA: caixa sólida fina = o golpe acerta e quebra; sensor seguraria o tiro no zumbi atrás)
    for (let k = 0; k < 5; k++) {
      const P = this.M(14 + k * 0.7, 5.5, 0.15 * (k % 2 ? 1 : -1), Y0), c = k % 2 ? 0x2e7d32 : 0x263238; this.obj('patinete', 30, 'metal', c);
      K.box(0, 0.12, 0, 0.16, 0.05, 1.0, 0, A.white, c, P); K.cyl(0, 0, -0.45, 0.09, 0.05, 6, A.metal, 0x111111, P); K.cyl(0, 0, 0.45, 0.09, 0.05, 6, A.metal, 0x111111, P);
      K.bar(pt3(P, 0, 0.14, -0.45), pt3(P, 0, 1.1, -0.5), 0.04, A.metal, c); K.bar(pt3(P, -0.25, 1.1, -0.5), pt3(P, 0.25, 1.1, -0.5), 0.03, A.metal, 0x111111);
      this.colBox(P, 0, 0.55, -0.1, 0.12, 0.55, 0.5); this._fecha();
    }
    // placa do ponto de táxi na calçada, no meio das vagas
    const tx = this.data.taxi; if (tx.length) {
      const m = tx[Math.floor(tx.length / 2)], [u, v] = this.loc(m.x, m.z), [x, z] = this.w(u, v + 3.6), P = this.M(u, v + 3.6, Math.PI / 2, Y0); this.obj('placa do táxi', 80, 'metal', 0x8a8f94);
      K.cyl(0, 0, 0, 0.05, 2.6, 6, A.metal, 0x8a8f94, P); K.box(0, 2.45, 0, 0.04, 0.45, 0.9, 0, A.white, 0x1a1a1a, P); K.plane(0.03, 2.45, 0, 0.86, 0.42, Math.PI / 2, A.taxi, 0xffffff, P); K.plane(-0.03, 2.45, 0, 0.86, 0.42, -Math.PI / 2, A.taxi, 0xffffff, P);
      this.colCyl(x, z, 0.08, 2.6); this._fecha();
    }
  }

  // ---------------------------------------------------------------- faixas de pedestre, ciclofaixa, vagas de táxi, semáforos
  // Pintura no asfalto (faixa de pedestre, ciclofaixa, vagas): malha própria 'marcas' com polygonOffset MAIS FORTE que o do asfalto
  // (materials.js: road −2/−2). Antes ficava na malha 'coisas' sem offset, 1,7 cm acima da rua: o offset do asfalto cresce com a
  // distância e o ângulo rasante e cobria a pintura além de ~4 m — só um pedaço perto da câmera aparecia e "andava junto".
  _ruas() {
    const K = this.marca, Lz = this.luz;
    const yRua = (w) => (w >= 10 ? 0.055 : 0.04) + 0.012;
    for (const f of this.data.faixas) { // listras de 0,5 m (paralelas à rua), 3 m de comprimento
      const nx = -f.uz, nz = f.ux, n = Math.floor((f.w - 0.8) / 1.0), ry = Math.atan2(f.ux, f.uz);
      for (let k = 0; k < n; k++) { const o = -((n - 1) / 2) + k; K.box(f.x + nx * o, yRua(f.w), f.z + nz * o, 0.5, 0.01, 3.0, ry, A.white, 0xf2f2ee); }
    }
    const c = this.data.ciclo; // ciclofaixa vermelha (1,5 m) na Barão
    for (let k = 0; k < c.length - 1; k++) { const a = c[k], b = c[k + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ry = Math.atan2(b[0] - a[0], b[1] - a[1]);
      K.box((a[0] + b[0]) / 2, 0.055 + 0.011, (a[1] + b[1]) / 2, 1.5, 0.008, L + 0.05, ry, A.white, 0xb3342b);
      if (k % 2 === 0) { const ox = Math.cos(ry) * 0.85, oz = -Math.sin(ry) * 0.85; K.box((a[0] + b[0]) / 2 - ox, 0.055 + 0.012, (a[1] + b[1]) / 2 - oz, 0.12, 0.008, L * 0.6, ry, A.white, 0xf2f2ee); } }
    for (const t of this.data.taxi) { // vagas do táxi: contorno amarelo
      const P = this.Mw(t.x, t.z, t.ry, 0.04 + 0.012);
      for (const [x, z, lx, lz] of [[-1.2, 0, 0.1, 5.6], [1.2, 0, 0.1, 5.6], [0, -2.8, 2.5, 0.1], [0, 2.8, 2.5, 0.1]]) K.box(x, 0, z, lx, 0.008, lz, 0, A.white, 0xf2c200, P);
    }
    for (const s of this.data.semaforos) { // poste, braço longo sobre a rua e grupo focal (luz verde acesa)
      const K = this.kit, P = this.Mw(s.x, s.z, s.ry, 0); this.obj('semáforo', 250, 'metal', 0x3c4146);
      K.cyl(0, 0, 0, 0.11, 5.8, 8, A.metal, 0x3c4146, P);
      K.bar(pt3(P, 0, 5.5, 0), pt3(P, 0, 5.5, s.L + 0.8), 0.09, A.metal, 0x3c4146); K.bar(pt3(P, 0, 4.6, 0), pt3(P, 0, 5.45, 1.6), 0.05, A.metal, 0x3c4146);
      K.box(0, 4.95, s.L, 0.36, 1.05, 0.3, 0, A.white, 0x1b1b1b, P);
      for (const sx of [-1, 1]) { for (let k = 0; k < 2; k++) K.box(sx * 0.19, 5.27 - k * 0.32, s.L, 0.02, 0.2, 0.2, 0, A.white, [0x3a0d0d, 0x3a320d][k], P);
        Lz.box(sx * 0.195, 4.63, s.L, 0.02, 0.21, 0.21, 0, null, 0x39ff6a, P); this.lamps++; } // grupo focal: luz verde acesa dos dois lados
      K.box(0, 2.6, -0.2, 0.28, 0.6, 0.22, 0, A.white, 0x1b1b1b, P); Lz.box(0, 2.7, -0.32, 0.16, 0.16, 0.02, Math.PI, null, 0xff5a3c, P);
      this.colCyl(s.x, s.z, 0.13, 3); this._fecha();
    }
  }

  // ---------------------------------------------------------------- fiação aérea: postes de concreto, travessas, transformadores, cabos
  _fiacao() {
    const K = this.kit;
    let np = 0;
    for (const line of this.data.fiacao) {
      const tops = [], postes = [];
      line.forEach((p, i) => {
        const nxt = line[Math.min(line.length - 1, i + 1)], prv = line[Math.max(0, i - 1)], ry = Math.atan2(nxt[0] - prv[0], nxt[1] - prv[1]) + Math.PI / 2;
        const P = this.Mw(p[0], p[1], ry, 0); postes.push(this.obj('poste de luz', 400, 'concreto', 0xb7b3aa));
        K.cyl(0, 0, 0, 0.16, 9.2, 6, A.concreto, 0xb7b3aa, P, 0.1);
        K.box(0, 8.6, 0, 1.9, 0.12, 0.12, 0, A.concreto, 0xa9a59c, P); K.box(0, 7.4, 0, 1.2, 0.1, 0.1, 0, A.concreto, 0xa9a59c, P);
        if (np % 3 === 1) { K.cyl(0.3, 6.2, 0.25, 0.32, 1.05, 8, A.metal, 0x7c8388, P); K.box(0.3, 7.32, 0.25, 0.5, 0.1, 0.5, 0, A.metal, 0x5f666b, P); }
        K.box(0, 5.8, 0.12, 0.22, 0.3, 0.1, 0, A.metal, 0x444444, P); // caixa da operadora
        tops.push([-0.85, 0, 0.85].map(o => pt3(P, o, 8.68, 0)).concat([pt3(P, -0.5, 7.47, 0), pt3(P, 0.5, 7.47, 0), pt3(P, 0, 5.95, 0.14)]));
        this.colCyl(p[0], p[1], 0.16, 3); this._fecha(); np++;
      });
      const fios = this.Q.level === 0 ? [0, 1, 2, 5] : [0, 1, 2, 3, 4, 5], n = this.Q.level === 0 ? 4 : 6; // Leve: 4 fios em 4 trechos
      for (let i = 0; i < tops.length - 1; i++) { const d = { k0: K.nv }; for (const w of fios) {
        const a = tops[i][w], b = tops[i + 1][w], L = Math.hypot(b[0] - a[0], b[2] - a[2]), sag = (w === 5 ? 0.9 : 0.5) * L / 30;
        let prev = a; for (let k = 1; k <= n; k++) { const t = k / n, q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t]; K.bar(prev, q, w === 5 ? 0.05 : 0.025, A.metal, 0x161616); prev = q; }
      } d.k1 = K.nv; postes[i].deps.push(d); postes[i + 1].deps.push(d); } // cabos do vão caem com qualquer um dos 2 postes
    }
    this.counts.postesFiacao = np;
  }

  // ---------------------------------------------------------------- abrigo de ônibus e ônibus verde e branco parado
  _onibus() {
    const K = this.kit, V = this.vid, o = this.data.onibus; if (!o) return;
    // Cidade parte 1: abrigo, ônibus e rua em volta com modelos do Meshy (sem os arquivos, segue o procedural abaixo)
    if (cidadeCarregada()) { try { this.cid = montarCidadeP1(this); } catch (e) { console.error('cidade parte 1', e); this.cid = null; }
      try { this.meioFio = meioFioPraca(this, 95, 48, this.cid); } catch (e) { console.error('meio-fio', e); } // parte 2 (pedido E)
      if (this.cid) return; }
    const ry = o.ry, back = Math.atan2(o.nx, o.nz);
    this.obj('abrigo de ônibus', 300, 'vidro', 0x6d7780);
    const P = this.Mw(o.x, o.z, back, 0.15); // z local = para fora da rua (fundo do abrigo)
    for (const x of [-1.9, 1.9]) { K.box(x, 1.2, 0.6, 0.08, 2.4, 0.08, 0, A.metal, 0x6d7780, P); this.colBox(P, x, 1.2, 0.6, 0.06, 1.2, 0.06); }
    K.box(0, 2.45, 0.1, 4.2, 0.1, 1.8, 0, A.metal, 0x8e99a2, P); V.box(0, 1.35, 0.62, 3.7, 1.9, 0.02, 0, A.white, 0xcfe3ea, P); this.colBox(P, 0, 1.2, 0.62, 1.9, 1.2, 0.05);
    K.box(-1.95, 1.3, 0.1, 0.1, 1.6, 1.1, 0, A.white, 0xeeeeee, P); K.plane(-2.01, 1.3, 0.1, 1.05, 1.5, -Math.PI / 2, A.anuncio, 0xffffff, P);
    K.box(0.5, 0.45, 0.4, 2.2, 0.05, 0.4, 0, A.metal, 0x9aa3ab, P);
    this.placaPontoBus(P);
    this._fecha();
    // ônibus (12 × 2,5 × 3 m), parado na faixa junto ao abrigo
    this.obj('ônibus', 1500, 'metal', 0x1e7d3a);
    const B = this.Mw(o.bx, o.bz, ry, 0);
    K.box(0, 1.75, 0, 2.5, 2.4, 11.6, 0, A.white, 0xf2f2f2, B); K.box(0, 0.75, 0, 2.52, 0.5, 11.62, 0, A.white, 0x1e7d3a, B);
    K.box(0, 1.15, 0, 2.53, 0.12, 11.63, 0, A.white, 0x8bc34a, B);
    for (const s of [-1, 1]) K.plane(s * 1.27, 2.1, 0, 10.8, 0.9, s * Math.PI / 2, A.janelaBus, 0xffffff, B);
    K.plane(0, 2.05, 5.81, 2.3, 1.2, 0, A.janelaBus, 0xffffff, B); K.box(0, 2.85, 5.82, 1.6, 0.25, 0.02, 0, A.white, 0x111111, B);
    K.plane(0, 2.05, -5.81, 2.2, 0.9, Math.PI, A.janelaBus, 0xffffff, B);
    for (const z of [-3.8, 3.6]) for (const s of [-1, 1]) { const W = new THREE.Matrix4().multiplyMatrices(B, new THREE.Matrix4().makeRotationZ(Math.PI / 2).setPosition(s * 1.12, 0.5, z)); K.cyl(0, -0.15, 0, 0.5, 0.3, 12, A.metal, 0x151515, W); }
    this.colBox(B, 0, 1.55, 0, 1.25, 1.55, 5.8); this._fecha();
  }

  // placa "ÔNIBUS" no poste ao lado do abrigo (P = quadro do abrigo: z local = fundo)
  placaPontoBus(P) { const K = this.kit; K.cyl(2.6, 0, -0.4, 0.04, 2.5, 6, A.metal, 0x8a8f94, P); K.plane(2.6, 2.35, -0.37, 0.5, 0.25, 0, A.pontoBus, 0xffffff, P); K.plane(2.6, 2.35, -0.43, 0.5, 0.25, Math.PI, A.pontoBus, 0xffffff, P); }

  // ---------------------------------------------------------------- lojas em volta: pastilha, marquise, placa com nome fictício
  _fachadas() {
    const K = this.kit, W = this.W; this.fach = [];
    const ids = new Set(this.signs.map(s => s.b.id)), porPredio = new Map(); // paredes dos prédios com placa: 1 passada só
    for (const c of W.chunks) if (c.kind === 0 && c.y < 5.5 && ids.has(c.b)) { let l = porPredio.get(c.b); if (!l) porPredio.set(c.b, l = []); l.push(c); }
    this.signs.forEach((s, i) => {
      const b = s.b, poly = b.poly, n = poly.length;
      let front = -1, bestD = 1e9; // mesma regra do kit (houses.js): a aresta ≥ 3,5 m mais perto de uma rua
      for (let e = 0; e < n; e++) { const a = poly[e], q = poly[(e + 1) % n], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 3.5) continue; const d = W.nearestRoad((a[0] + q[0]) / 2, (a[1] + q[1]) / 2, 60).d; if (d < bestD) { bestD = d; front = e; } }
      if (front < 0) return;
      const a = poly[front], q = poly[(front + 1) % n], L = Math.hypot(q[0] - a[0], q[1] - a[1]), ux = (q[0] - a[0]) / L, uz = (q[1] - a[1]) / L;
      let ox = uz, oz = -ux; const mx = (a[0] + q[0]) / 2, mz = (a[1] + q[1]) / 2;
      if (W.insideBuilding(mx + ox * 0.4, mz + oz * 0.4)) { ox = -ox; oz = -oz; }
      const ry = Math.atan2(ox, oz), P = this.Mw(mx, mz, ry, 0); // z local = para fora da fachada, x local = ao longo
      const F = b.F || 1, h = b.h || 3, top = F * h + 1.2, tag = K.tag(b.id), past = [A.pastV, A.pastB, A.azul][b.id % 3];
      const lp = Math.min(L - 0.3, 14);
      K.box(0, 3.55, 0.05, lp, 1.2, 0.1, 0, past, 0xffffff, P);                               // faixa de pastilha atrás da placa
      for (const s2 of [-1, 1]) K.box(s2 * (lp / 2 - 0.22), top / 2, 0.06, 0.44, top, 0.12, 0, past, 0xffffff, P); // pilastras
      const sw = Math.min(lp - 1.2, 9.5);
      K.box(0, 3.55, 0.16, sw + 0.1, 0.86, 0.1, 0, A.white, 0x222222, P); K.plane(0, 3.55, 0.215, sw, 0.8, 0, signReg(i), 0xffffff, P);
      K.box(0, 2.93, 0.75, lp - 0.1, 0.13, 1.4, 0, A.concreto, 0xdedad2, P);                // marquise
      K.box(0, 2.84, 1.44, lp - 0.1, 0.1, 0.03, 0, A.white, new THREE.Color(s.cor[2]).getHex(), P);
      tag.e = K.nv; tag.b = b;
      tag.chs = (porPredio.get(b.id) || []).filter(c => c.e === front); // paredes da frente (térreo e 1º andar)
      this.fach.push({ b, nome: s.nome, x: mx, z: mz, L, tag });
    });
    this.counts.fachadas = this.fach.length;
  }

  // ---------------------------------------------------------------- malhas e materiais
  _meshes() {
    const STD = this.Q.level >= 1, sh = STD, scene = this.g.scene;
    const atlas = new THREE.CanvasTexture(this.atlasCanvas); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = STD ? 4 : 2;
    const paver = new THREE.CanvasTexture(makePaver()); paver.colorSpace = THREE.SRGBColorSpace; paver.wrapS = paver.wrapT = THREE.RepeatWrapping; paver.anisotropy = STD ? 8 : 4;
    const mk = (o) => STD ? new THREE.MeshStandardMaterial({ roughness: 0.82, metalness: 0, envMapIntensity: 0.5, ...o }) : new THREE.MeshLambertMaterial(o);
    this.mats = {
      kit: mk({ map: atlas, vertexColors: true }),
      floor: mk({ map: paver, vertexColors: true, ...(STD ? { roughness: 0.92 } : {}) }),
      vid: mk({ vertexColors: true, transparent: true, opacity: 0.32, depthWrite: false, ...(STD ? { roughness: 0.12 } : {}) }),
      luz: new THREE.MeshBasicMaterial({ vertexColors: true }),
    };
    this.meshes = [];
    const add = (kit, mat, name, cast) => { const g = kit.geo(); if (!g) return null; const m = new THREE.Mesh(g, mat); m.name = 'praca:' + name; m.castShadow = sh && cast; m.receiveShadow = sh && name !== 'luz'; scene.add(m); this.meshes.push(m); return m; };
    this.floorMesh = add(this.floor, this.mats.floor, 'piso', false);
    this.kitMesh = add(this.kit, this.mats.kit, 'coisas', true);
    this.luzMesh = add(this.luz, this.mats.luz, 'luzes', false);
    this.vidMesh = add(this.vid, this.mats.vid, 'vidro', false);
    if (this.vidMesh) this.vidMesh.renderOrder = 2;
    this.mats.marca = mk({ map: atlas, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    this.marcaMesh = add(this.marca, this.mats.marca, 'marcas', false);
    if (this.marcaMesh) this.marcaMesh.renderOrder = 1; // depois do asfalto (roads.js renderOrder 1, criado antes)
    // Cidade parte 1: modelos (opaca, sombra no Médio/Alto) e chão do trecho (transparente, offset mais forte que o do asfalto −2/−2)
    const tc = (this.cid || (this.mod && this.mod.nv)) ? texturaCidade(STD) : null;
    if (tc) {
      this.mats.cid = mk({ map: tc, vertexColors: true });
      this.mats.cidChao = mk({ map: tc, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, ...(STD ? { roughness: 0.95 } : {}) });
      this.modMesh = add(this.mod, this.mats.cid, 'cidade', true);
      this.chaoMesh = add(this.chao, this.mats.cidChao, 'cidade_chao', false);
      if (this.chaoMesh) this.chaoMesh.renderOrder = 1;
    }
    let tri = 0; for (const m of this.meshes) tri += m.geometry.index.count / 3; this.counts.triangulos = tri;
    this.counts.vertices = this.meshes.reduce((a, m) => a + m.geometry.attributes.position.count, 0);
    this.kit = this.luz = this.vid = this.floor = this.marca = this.mod = this.chao = null; // libera os arrays de montagem
  }
  _colliders() {
    const W = this.W, rw = this.g.rw, R = this.g.player ? this.g.player.R : W.R;
    this.body = rw.createRigidBody(R.RigidBodyDesc.fixed());
    this.colRefs = [];
    const ref = { id: 'praca', nome: 'Praça 7 de Setembro', x: this.O[0], z: this.O[1] };
    const dono = new Array(this.cols.length).fill(null); for (const o of this.objs || []) for (let i = o.c0; i < o.c1; i++) dono[i] = o;
    this.cols.forEach((c, i) => {
      const d = c.t === 'b' ? R.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(c.x, c.y, c.z).setRotation(c.q) : R.ColliderDesc.cylinder(c.hh, c.r).setTranslation(c.x, c.y, c.z);
      const col = rw.createCollider(d, this.body); this.colRefs.push(col);
      W.owner.set(col.handle, dono[i] ? { type: 'praca', ref: dono[i] } : { type: 'landmark', ref });
    });
    // caixa de cada objeto (pelos colisores): centro para explosão e destroços
    for (const o of this.objs || []) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9;
      for (let i = o.c0; i < o.c1; i++) { const c = this.cols[i]; let ex, ey, ez; // meia-medida da caixa girada nos eixos do mundo (QA: antes max(hx,hz) nos dois eixos)
        if (c.t === 'b') { const e = _m.makeRotationFromQuaternion(_q.set(c.q.x, c.q.y, c.q.z, c.q.w)).elements, h = [c.hx, c.hy, c.hz];
          ex = Math.abs(e[0]) * h[0] + Math.abs(e[4]) * h[1] + Math.abs(e[8]) * h[2]; ey = Math.abs(e[1]) * h[0] + Math.abs(e[5]) * h[1] + Math.abs(e[9]) * h[2]; ez = Math.abs(e[2]) * h[0] + Math.abs(e[6]) * h[1] + Math.abs(e[10]) * h[2]; }
        else { ex = ez = c.r; ey = c.hh; }
        x0 = Math.min(x0, c.x - ex); x1 = Math.max(x1, c.x + ex); y0 = Math.min(y0, c.y - ey); y1 = Math.max(y1, c.y + ey); z0 = Math.min(z0, c.z - ez); z1 = Math.max(z1, c.z + ez); }
      o.x = (x0 + x1) / 2; o.y = (y0 + y1) / 2; o.z = (z0 + z1) / 2; o.sx = x1 - x0; o.sy = y1 - y0; o.sz = z1 - z0; }
    this.counts.colisores = this.colRefs.length; this.counts.objetos = (this.objs || []).length;
  }
  // placas "TÁXI" em cima dos táxis do ponto (os carros continuam empurráveis; a placa acompanha o corpo)
  _taxis() {
    const W = this.W, list = [];
    for (const t of this.data.taxi) { let best = null; for (const car of W.cars) { const p = car.body.translation(), d = Math.hypot(p.x - t.x, p.z - t.z); if (d < 1 && (!best || d < best.d)) best = { d, car }; } if (best) list.push(best.car); }
    this.taxiCars = list; this.counts.taxis = list.length;
    if (!list.length) return;
    const k = new Kit(); k.box(0, 0, 0, 0.62, 0.2, 0.18, 0, A.white, 0xf2f2f2); k.plane(0, 0, 0.091, 0.58, 0.18, 0, A.taxi, 0xffffff); k.plane(0, 0, -0.091, 0.58, 0.18, Math.PI, A.taxi, 0xffffff);
    const g = k.geo(); g.translate(0, 1.77, -0.2); // teto do carro (world.js carGeometry: 1,67 m)
    this.taxiMesh = new THREE.InstancedMesh(g, this.mats.kit, list.length); this.taxiMesh.name = 'praca:taxi'; this.taxiMesh.frustumCulled = false;
    this.taxiMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.g.scene.add(this.taxiMesh); this._taxiSync(true);
  }
  _taxiSync(force) {
    const M = this.taxiMesh; if (!M) return; let ch = false;
    this.taxiCars.forEach((car, i) => { if (car.burnt) { if (!car._placaFora) { car._placaFora = true; M.setMatrixAt(i, _m.makeScale(0, 0, 0)); ch = true; } return; } // táxi queimado: a placa some (QA)
      if (!force && car.body.isSleeping()) return; const p = car.body.translation(), r = car.body.rotation(); M.setMatrixAt(i, _m.compose(_v.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1))); ch = true; });
    if (ch) M.instanceMatrix.needsUpdate = true;
  }
  // por quadro: visibilidade pela distância, luzes à noite, placa dos táxis; a cada 0,5 s: fachada de prédio danificado some
  update(dt, cam, viewDist, night) {
    if (!this.ok) return;
    const cx = cam.x, cz = cam.z;
    for (const m of this.meshes) { const bs = m.geometry.boundingSphere; m.visible = Math.hypot(bs.center.x - cx, bs.center.z - cz) - bs.radius < viewDist; }
    if (this.taxiMesh) { this.taxiMesh.visible = Math.hypot(this.O[0] - cx, this.O[1] - cz) < viewDist + 80; if (this.taxiMesh.visible) this._taxiSync(false); }
    const k = night ? 2.6 : 0.42; this.mats.luz.color.setRGB(k, k, k);
    if (this.telhadoQ && !this.telhadoQ.fim) this._telhadoCai(dt);
    this.t -= dt; if (this.t > 0) return; this.t = 0.5;
    this._varaisCaidos();
    const pos = this.kitMesh && this.kitMesh.geometry.attributes.position;
    if (!pos) return;
    for (const f of this.fach) {
      const t = f.tag; if (t.gone || !t.chs.some(c => !c.alive || c.fractured)) continue; // parede da frente quebrada ou rachada
      t.gone = true; pos.array.fill(0, t.s * 3, t.e * 3); pos.addUpdateRange(t.s * 3, (t.e - t.s) * 3); pos.needsUpdate = true;
    }
  }
  // ---------------------------------------------------------------- quebra (correção da prévia: "tudo quebra")
  hit(o, dmg, point, dir, force, semLoot = false) {
    if (!o || o.gone) return false;
    o.hp -= dmg;
    this.g.fx.burst(point, 6, o.cor, 3, 0.18);
    if (o.hp > 0) { if (o.partes) this._lasca(o, point, dir); if (o.inclina || (o.mat === 'metal' && o.sx * o.sy * o.sz < 1.5)) this._inclina(o, dir); return false; } // parte 3: metal entorta antes de quebrar
    this.quebrar(o, dir, force, semLoot); return true;
  }
  // Parte 2 (pedido C reforçado): quebra aos poucos. A vida perdida tira pedaços (faixas de vértices do modelo) proporcionalmente:
  // pedaço mais perto do acerto primeiro, com lascas (destroços pequenos); o último pedaço só sai quando a vida acaba (quebrar).
  _lasca(o, point, dir) {
    const n = o.partes.length, alvo = Math.min(n - 1, Math.floor((1 - o.hp / o.hp0) * n + 1e-6)); o.tirados = o.tirados || 0;
    const W = this.W, col = new THREE.Color(o.cor);
    while (o.tirados < alvo) {
      let best = null, bd = 1e9; for (const p of o.partes) { if (p.fora) continue; const d = point ? Math.hypot(p.c[0] - point.x, p.c[1] - point.y, p.c[2] - point.z) : 0; if (d < bd) { bd = d; best = p; } }
      if (!best) break; best.fora = true; o.tirados++;
      const cx = this._caixa(this.modMesh, best.m0, best.m1) || { c: best.c, s: [0.4, 0.4, 0.4] }; // tamanho do pedaço antes de sumir do desenho
      this._zera(this.modMesh, best.m0, best.m1);
      this._soltaParte(o, best, cx, dir);
      const T = this.telhadoQ, oo = T && T.o === o && T.orig && this.modMesh && T.orig[this.modMesh.uuid]; // telhado caindo: não volta o pedaço
      if (oo) oo.p.fill(0, (best.m0 - oo.a) * 3, (best.m1 - oo.a) * 3);
      // lascas do lado de trás (no sentido do golpe), para não ficarem entre o jogador e a peça e "comerem" o golpe seguinte
      const dx = dir ? dir.x : 0, dz = dir ? dir.z : 0, dl = Math.hypot(dx, dz) || 1;
      // parte 3: o pedaço não some — desfaz em muitos pedacinhos do material, no lugar dele (um pouco para trás), que caem e viram entulho
      if (W.desfaz) W.desfaz(MAT_P[o.mat] || 'lasca', cx.c[0] + dx / dl * 0.15, Math.max(0.2, cx.c[1]), cx.c[2] + dz / dl * 0.15, Math.min(cx.s[0], 2.5), Math.min(cx.s[1], 2.5), Math.min(cx.s[2], 2.5), col.clone(), null, _w.set(dx / dl, 0.4, dz / dl).clone(), 2, undefined, false);
      else for (let k = 0; k < 2 && W.debrisPlain.room() > 4; k++) { const sz = 0.1 + Math.random() * 0.14;
        W._spawnDebris(best.c[0] + dx / dl * 0.6 + (Math.random() - 0.5) * 0.3, Math.max(0.25, best.c[1]), best.c[2] + dz / dl * 0.6 + (Math.random() - 0.5) * 0.3, _q.setFromAxisAngle(UP, Math.random() * 6.28).clone(), sz, sz * 0.7, sz, col.clone(), W.debrisPlain, _w.set(dx / dl, 0.6, dz / dl).clone(), 2, false, MAT_P[o.mat] || 'lasca'); }
      this.g.fx.burst(new THREE.Vector3(best.c[0], best.c[1], best.c[2]), 10, o.cor, 3, 0.22);
      const A2 = this.g.audio; if (A2) { if (o.mat === 'madeira') A2.wood(point); else if (o.mat === 'concreto') A2.crumble(point); else A2.metal(point); }
    }
  }
  // Correções p3: o que pertence ao pedaço sai com ele — colisor do pedaço (cols[i].parte), decoração (placa: com o 1º pedaço que
  // sai; lâmpada: com o pedaço dela) e, em contêiner de metal (o.chapas), 2 chapas grandes dobradas no chão em vez de só farelo.
  _soltaParte(o, parte, cx, dir) {
    const W = this.W, rw = this.g.rw;
    for (let i = o.c0; i < o.c1; i++) { const col = this.colRefs[i]; if (!col || this.cols[i].parte !== parte) continue; W.owner.delete(col.handle); rw.removeCollider(col, false); this.colRefs[i] = null; }
    for (const d of o.decos || []) { if (d.fora || !(d.todas || d.p === parte)) continue; d.fora = true; const m = d.m === 'luz' ? this.luzMesh : this.kitMesh, b = this._caixa(m, d.a, d.b); this._zera(m, d.a, d.b);
      if (b && W.desfaz) W.desfaz('metal', b.c[0], Math.max(0.3, b.c[1]), b.c[2], Math.min(b.s[0], 1), Math.min(b.s[1], 1), Math.min(b.s[2], 1), new THREE.Color(d.m === 'luz' ? 0x9ec8ff : 0xd8d8d8), null, _w.set(0, -0.5, 0).clone(), 1.5, undefined, false, 6); }
    if (o.chapas) this._chapas(o, cx, dir);
  }
  _chapas(o, cx, dir) {
    const W = this.W, pool = W.pools && W.pools.chapa; if (!pool || !W._leve) return; const c = new THREE.Color(o.cor), d = dir ? _w.set(dir.x, 0.3, dir.z).clone() : null;
    for (let k = 0; k < 2; k++) { if (pool.room() < 1) break; const R = Math.random;
      W._leve(pool, cx.c[0] + (R() - 0.5) * cx.s[0] * 0.5, Math.max(0.5, cx.c[1]), cx.c[2] + (R() - 0.5) * cx.s[2] * 0.5, _q.setFromEuler(new THREE.Euler(R() * 6.3, R() * 6.3, R() * 6.3)).clone(),
        [0.7 + R() * 0.4, 0.5 + R() * 0.4, 0.012], c, d, 1.5); }
  }
  // pilar: cada golpe racha e entorta (gira em volta do pé, para o lado do golpe), até quebrar
  _inclina(o, dir) {
    if (!o.eixo) { const d = dir || _w.set(1, 0, 0); o.eixo = new THREE.Vector3(d.z, 0, -d.x); if (o.eixo.lengthSq() < 1e-6) o.eixo.set(1, 0, 0); o.eixo.normalize(); }
    const ang = (1 - o.hp / o.hp0) * (o.inclina ? 0.16 : 0.22), R = new THREE.Matrix4().makeTranslation(o.x, Y0, o.z).multiply(new THREE.Matrix4().makeRotationAxis(o.eixo, ang)).multiply(new THREE.Matrix4().makeTranslation(-o.x, -Y0, -o.z));
    // parte 3: vale para o kit e para o modelo (lixeira/grade de metal do Meshy); pedaços já tirados (zerados) continuam zerados
    for (const [m, a0, a1, k] of [[this.kitMesh, o.k0, o.k1, 'orig'], [this.modMesh, o.m0, o.m1, 'origM']]) {
      if (!m || !(a1 > a0)) continue; const pos = m.geometry.attributes.position, a = pos.array;
      if (!o[k]) o[k] = a.slice(a0 * 3, a1 * 3); const O = o[k];
      for (let i = 0; i < O.length; i += 3) { if (a[a0 * 3 + i] === 0 && a[a0 * 3 + i + 1] === 0 && a[a0 * 3 + i + 2] === 0) continue; _v.set(O[i], O[i + 1], O[i + 2]).applyMatrix4(R); a[a0 * 3 + i] = _v.x; a[a0 * 3 + i + 1] = _v.y; a[a0 * 3 + i + 2] = _v.z; }
      pos.addUpdateRange(a0 * 3, O.length); pos.needsUpdate = true;
    }
    this.g.fx.burst(new THREE.Vector3(o.x, 1.2, o.z), 8, 0x8a6a4a, 3, 0.18);
  }
  // caixa (centro e medida) de uma faixa de vértices ainda desenhada (vértices zerados não contam)
  _caixa(mesh, a, b) {
    if (!mesh || b <= a) return null; const A = mesh.geometry.attributes.position.array; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, n = 0;
    for (let i = a * 3; i < b * 3; i += 3) { const x = A[i], y = A[i + 1], z = A[i + 2]; if (x === 0 && y === 0 && z === 0) continue; n++;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    return n ? { c: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], s: [Math.max(0.08, x1 - x0), Math.max(0.08, y1 - y0), Math.max(0.08, z1 - z0)] } : null;
  }
  _zera(mesh, a, b) {
    if (!mesh || b <= a) return; const pos = mesh.geometry.attributes.position;
    pos.array.fill(0, a * 3, b * 3); pos.addUpdateRange(a * 3, (b - a) * 3); pos.needsUpdate = true;
  }
  quebrar(o, dir, force = 3, semLoot = false) {
    if (!o || o.gone) return; o.gone = true; o.hp = 0;
    const W = this.W, rw = this.g.rw;
    for (let i = o.c0; i < o.c1; i++) { const col = this.colRefs[i]; if (!col) continue; W.owner.delete(col.handle); rw.removeCollider(col, false); this.colRefs[i] = null; }
    const restos = o.partes ? o.partes.filter(q => !q.fora).map(q => this._caixa(this.modMesh, q.m0, q.m1)).filter(Boolean) : null; // pedaços ainda em pé
    this._zera(this.kitMesh, o.k0, o.k1); this._zera(this.luzMesh, o.l0, o.l1); this._zera(this.vidMesh, o.v0, o.v1); this._zera(this.modMesh, o.m0, o.m1);
    for (const d of o.deps) if (!d.gone) { d.gone = true; this._zera(this.kitMesh, d.k0, d.k1); } // cabos do vão
    if (o.chapas && restos) for (const b of restos) this._chapas(o, b, dir);
    // destroços: blocos do tamanho do objeto, no conjunto comum (com limite) do mundo
    const p = new THREE.Vector3(o.x, o.y, o.z), big = o.sx * o.sy * o.sz, n = Math.max(2, Math.min(8, Math.round(2 + big * 0.6)));
    const dv = dir ? _w.copy(dir) : _w.set(0, 1, 0), col = new THREE.Color(o.cor);
    this.g.fx.burst(p, 14, o.cor, 4, 0.25);
    // parte 3: destroço no material do objeto (madeira → tábuas, metal → chapa/barra entortada, vidro → cacos, concreto → pedra)
    const mp = MAT_P[o.mat] || 'lasca', nm = mp === 'metal' ? Math.min(3, n) : mp === 'vidro' ? 1 : n;
    if (mp === 'vidro') W._cacos(null, o.x, Math.max(0.5, o.y), o.z, Math.min(o.sx, 2), Math.min(o.sy, 2), dv.clone(), force);
    // parte 3: o objeto inteiro se desfaz em muitos pedacinhos do material (mesmo sistema das casas e móveis); vidro: + caixilho de metal
    // só pedacinhos leves (sem corpos médios do Rapier: assentariam no chão físico, embaixo do piso desenhado). Objeto inteiro de 1 bloco
    // é cortado ao meio no lado maior (2 chamadas → o dobro de pedacinhos, cada uma com o teto LIM.miudos da qualidade).
    const bs = restos && restos.length ? restos.slice(0, 6) : W.desfaz ? [{ c: [o.x, o.y, o.z], s: [Math.min(o.sx, 4), Math.min(o.sy, 3), Math.min(o.sz, 4)] }] : null;
    if (bs && bs.length === 1 && Math.max(...bs[0].s) > 0.6) { const b0 = bs[0], k = b0.s.indexOf(Math.max(...b0.s)), h = b0.s[k] / 2;
      bs.length = 0; for (const sg of [-1, 1]) { const c = b0.c.slice(), sz = b0.s.slice(); c[k] += sg * h / 2; sz[k] = h; bs.push({ c, s: sz }); } }
    if (W.desfaz && bs) for (const b of bs) W.desfaz(mp === 'vidro' ? 'metal' : mp, b.c[0], Math.max(0.2, b.c[1]), b.c[2], Math.min(b.s[0], 2.5), Math.min(b.s[1], 2.5), Math.min(b.s[2], 2.5), col.clone(), null, dv.clone(), force, undefined, false);
    else for (let k = 0; k < nm; k++) {
      const sx = Math.max(0.08, Math.min(o.sx, 1.6) * (0.25 + Math.random() * 0.3)), sy = Math.max(0.08, Math.min(o.sy, 1.6) * (0.25 + Math.random() * 0.3)), sz = Math.max(0.08, Math.min(o.sz, 1.6) * (0.25 + Math.random() * 0.3));
      W._spawnDebris(o.x + (Math.random() - 0.5) * o.sx * 0.7, Math.max(0.2, o.y - o.sy * 0.3 + Math.random() * o.sy * 0.6), o.z + (Math.random() - 0.5) * o.sz * 0.7,
        _q.setFromAxisAngle(UP, Math.random() * 6.28).clone(), sx, sy, mp === 'madeira' ? Math.min(sz, 0.06) : sz, col.clone(), W.debrisPlain, dv.clone(), force, false, mp === 'vidro' ? 'metal' : mp);
    }
    const A2 = this.g.audio; if (A2) { if (o.mat === 'madeira') A2.wood(p); else if (o.mat === 'concreto') A2.crumble(p); else if (o.mat === 'vidro') { A2.glass(p); A2.metal(p); } else A2.metal(p); }
    if (o.loot && !semLoot) this.g.loot(p); // QA: explosão não rende loot (antes uma dinamite na praça enchia o inventário de longe)
    this.quebrados = (this.quebrados || 0) + 1;
  }
  explode(pos, radius, power) {
    if (!this.objs) return;
    for (const o of this.objs) { if (o.gone) continue; const d = Math.hypot(Math.max(0, Math.abs(o.x - pos.x) - o.sx / 2), Math.max(0, Math.abs(o.y - pos.y) - o.sy / 2), Math.max(0, Math.abs(o.z - pos.z) - o.sz / 2)); if (d > radius) continue;
      const k = 1 - Math.max(0, d) / radius; this.hit(o, power * 1.6 * k, _v.set(o.x, o.y, o.z).clone(), _w.set(o.x - pos.x, 1, o.z - pos.z).normalize().clone(), 9 * k + 3, true); }
  }
  // Cidade parte 2: telhado do quiosque cai com 4 pilares no chão (desce 0,8 s com um leve giro para o lado que cedeu, até as
  // bordas encostarem no deque), quebra o que ainda estava em pé embaixo e vira um monte baixo (colisor novo, ainda quebrável)
  _telhadoCai(dt) {
    const T = this.telhadoQ, o = T.o;
    if (o.gone) { T.fim = true; return; }
    if (!T.caiu) {
      const caidos = T.pilares.filter(p => p.gone); if (caidos.length < 4) return;
      T.caiu = true; T.t = 0; T.dur = 0.8;
      // lado que cedeu (média dos pilares caídos, no local do quiosque) → giro em torno do eixo z/x local
      let sx = 0, sz = 0; const inv = new THREE.Matrix4().copy(T.P).invert();
      for (const p of caidos) { _v.set(p.x, 0, p.z).applyMatrix4(inv); sx += _v.x; sz += _v.z; }
      T.gx = Math.sign(sx) * Math.min(0.06, Math.abs(sx) / caidos.length * 0.015); T.gz = Math.sign(sz) * Math.min(0.03, Math.abs(sz) / caidos.length * 0.005); // rad (borda baixa ~35 cm)
      T.inv = inv; T.orig = {};
      for (const [m, a, b] of [[this.kitMesh, o.k0, o.k1], [this.modMesh, o.m0, o.m1], [this.luzMesh, o.l0, o.l1]]) if (m && b > a) T.orig[m.uuid] = { m, a, b, p: m.geometry.attributes.position.array.slice(a * 3, b * 3) };
      for (const d of T.leva) if (!d.gone) this.quebrar(d, _w.set(0, -1, 0).clone(), 2, true); // o que estava em pé embaixo cai junto
      const A2 = this.g.audio, c = new THREE.Vector3(o.x, 2, o.z); if (A2) { A2.wood(c); A2.crumble(c); }
    }
    T.t = Math.min(T.dur, T.t + dt); const f = T.t / T.dur, e = f * f; // cai acelerando
    const drop = (T.H - 0.35) * e, M = new THREE.Matrix4().multiplyMatrices(T.P, new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(T.gz * e, 0, -T.gx * e)).setPosition(0, -drop, 0)).multiply(T.inv); // bordas param a ~0,4–1,1 m (em cima dos escombros)
    for (const k in T.orig) { const { m, a, p } = T.orig[k], pos = m.geometry.attributes.position, arr = pos.array;
      for (let i = 0; i < p.length; i += 3) { if (p[i] === 0 && p[i + 1] === 0 && p[i + 2] === 0) continue; _v.set(p[i], p[i + 1], p[i + 2]).applyMatrix4(M); arr[a * 3 + i] = _v.x; arr[a * 3 + i + 1] = Math.max(_v.y, Y0 + 0.03); arr[a * 3 + i + 2] = _v.z; } // placa/lâmpadas penduradas amassam no piso (não atravessam)
      pos.addUpdateRange(a * 3, p.length); pos.needsUpdate = true; }
    if (f < 1) return;
    T.fim = true; this.g.fx.burst(new THREE.Vector3(o.x, 0.6, o.z), 24, 0x9a8a78, 5, 0.3);
    // colisor do telhado vai para o chão (monte de 1,2 m); o objeto continua quebrável
    const W = this.W, rw = this.g.rw, R = this.g.player ? this.g.player.R : W.R;
    for (let i = o.c0; i < o.c1; i++) { const col = this.colRefs[i]; if (!col) continue; const c = this.cols[i];
      W.owner.delete(col.handle); rw.removeCollider(col, false);
      c.y = Y0 + 0.6; c.hy = 0.6; const d = R.ColliderDesc.cuboid(c.hx, c.hy, c.hz).setTranslation(c.x, c.y, c.z).setRotation(c.q);
      const nc = rw.createCollider(d, this.body); this.colRefs[i] = nc; W.owner.set(nc.handle, { type: 'praca', ref: o }); }
    o.y = Y0 + 0.6; o.sy = 1.2; o.caido = true;
  }
  // varal de lâmpadas: cai quando uma das 2 palmeiras que o seguram é derrubada
  _varaisCaidos() {
    if (!this.varais || !this.varais.length) return;
    if (!this._vTrees) { const T = this.W.trees || [], f = (q) => T.find(t => Math.abs(t.x - q[0]) < 0.01 && Math.abs(t.z - q[1]) < 0.01) || null; for (const v of this.varais) { v.ta = f(v.a); v.tb = f(v.b); } this._vTrees = true; }
    for (const v of this.varais) if (!v.gone && ((v.ta && !v.ta.alive) || (v.tb && !v.tb.alive))) {
      v.gone = true; this._zera(this.kitMesh, v.k0, v.k1); this._zera(this.luzMesh, v.l0, v.l1);
      const m = new THREE.Vector3((v.a[0] + v.b[0]) / 2, 4, (v.a[1] + v.b[1]) / 2); this.g.fx.burst(m, 10, 0xffd27a, 3, 0.12); if (this.g.audio) this.g.audio.glass(m);
    }
  }
  // para testes/diagnóstico
  info() { return { ok: this.ok, ms: +(this.buildMs || 0).toFixed(1), prof: this.prof, ...this.counts, lampadas: this.lamps, malhas: this.meshes ? this.meshes.length + (this.taxiMesh ? 1 : 0) : 0, lojas: (this.fach || []).map(f => f.nome), quebrados: this.quebrados || 0, cidade: this.cid || null, meioFio: this.meioFio || null }; }
}

// pontos locais de uma matriz → mundo
function pt3(P, x, y, z) { _v.set(x, y, z).applyMatrix4(P); return [_v.x, _v.y, _v.z]; }
function pt2(P, x, y, z) { return pt3(P, x, y, z); }
function pt2xz(P, x, z) { _v.set(x, 0, z).applyMatrix4(P); return [_v.x, _v.z]; }
