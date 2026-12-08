// Etapa 5 — DETALHE 3D no jogo (PLANO §8): piso em peças, reboco com buracos/rachaduras, azulejo, rodapé, fachada e quinas das
// casas PERTO do jogador (nível P), placa de piso com a junta desenhada nas casas a média distância (nível M), nada longe.
// - 1 malha fundida (buffers pré-alocados, sem mergeGeometries), 1 chamada de desenho, atlas de detalhe desenhado na abertura
//   (canvas, sem arquivo novo, sem crédito) e 1 material compilado na abertura (Leve: o mesmo programa da mobília; Médio/Alto:
//   + normal map, aquecido nos primeiros quadros). Nada de colisor: o detalhe é só desenho.
// - Geração em passos (gerarDetalheGen) dentro da fatia dos interiores; troca sem buraco (a composição antiga fica até a nova
//   estar inteira pronta). Cada grupo é desenhado só enquanto a peça que o segura (parede, laje, divisória) está de pé e inteira.
import * as THREE from 'three';
import { entradaDetalhe, gerarDetalheGen, REGD, ATLAS_DET } from './detalhe.js';
import { malhaQ, quantizar, crescer, capInicial } from './vertq.js';

const R0 = [7, 10, 14], MAXP = [1, 2, 3];          // nível P (mesmos raios da mobília)
const R1 = [20, 28, 34], MAXM = [5, 8, 12];        // nível M
const CAP = [66000, 120000, 210000];               // vértices da malha fundida (D0: 25 B/vértice → Leve 66 mil ≈ 1,6 MB; antes 44 B ≈ 2,9 MB)
const ATLAS = [512, 1024, 1024];

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ------------------------------------------------------------------ atlas procedural (cor + altura → normal map no Médio/Alto)
export function desenharAtlas(doc, tam, comNormal) { const it = desenharAtlasGen(doc, tam, comNormal); let r; do r = it.next(); while (!r.done); return r.value; }
// em passos (1 região, ou 1 faixa do normal map, por passo): desenhado nos primeiros quadros dentro da fatia dos interiores, sem travar
// a abertura (bloco longo na abertura dava passo de tempo negativo no 1º quadro → olhar NaN; achado no DT1 Médio)
export function* desenharAtlasGen(doc, tam, comNormal, cvDado, ncDado) {
  const k = tam / ATLAS_DET, cv = cvDado || doc.createElement('canvas'); cv.width = cv.height = tam; const g = cv.getContext('2d');
  const hc = doc.createElement('canvas'); hc.width = hc.height = tam; const hg = hc.getContext('2d', { willReadFrequently: true }); // canvas de CPU: a leitura (getImageData) do canvas na GPU levou 11,7 s num passo (DT1 Médio, sem GPU)
  g.fillStyle = '#808080'; g.fillRect(0, 0, tam, tam); hg.fillStyle = '#808080'; hg.fillRect(0, 0, tam, tam);
  const r = rng(0xde7a51);
  const rgb = (c, v = 0) => `rgb(${Math.max(0, Math.min(255, c[0] + v))},${Math.max(0, Math.min(255, c[1] + v))},${Math.max(0, Math.min(255, c[2] + v))})`;
  const pontos = (x, y, w, h, n, base, amp, tmin, tmax, alt) => { for (let i = 0; i < n; i++) { const v = (r() - 0.5) * 2 * amp, s = (tmin + r() * (tmax - tmin)) * k; g.fillStyle = rgb(base, v); const px = x + r() * w, py = y + r() * h; g.fillRect(px, py, s, s); if (alt) { hg.fillStyle = `rgb(${128 + v * alt | 0},${128 + v * alt | 0},${128 + v * alt | 0})`; hg.fillRect(px, py, s, s); } } };
  const nuvem = (x, y, w, h, n, base, amp, rmin, rmax) => { for (let i = 0; i < n; i++) { const v = (r() - 0.5) * 2 * amp; g.fillStyle = `rgba(${base[0] + v | 0},${base[1] + v | 0},${base[2] + v | 0},0.18)`; g.beginPath(); g.arc(x + r() * w, y + r() * h, (rmin + r() * (rmax - rmin)) * k, 0, 6.283); g.fill(); } };
  const base = { ceramica: [222, 214, 198], azulejo: [242, 244, 242], porcelanato: [196, 192, 186], taco: [150, 100, 60], cimento: [168, 166, 160], argamassa: [150, 144, 132],
    contrapiso: [128, 122, 110], tijolo: [176, 90, 62], reboco: [244, 242, 236], emboco: [178, 168, 150], madeira: [140, 96, 60] };
  // superfícies de uma peça só
  const sup = (nome, x, y, w, h) => {
    const b = base[nome]; g.fillStyle = rgb(b); g.fillRect(x, y, w, h);
    if (nome === 'ceramica') { nuvem(x, y, w, h, 60, b, 14, 6, 26); pontos(x, y, w, h, 900, b, 12, 1, 2.5, 0); }
    else if (nome === 'azulejo') { nuvem(x, y, w, h, 25, b, 8, 10, 40); pontos(x, y, w, h, 200, b, 6, 1, 2, 0); }
    else if (nome === 'porcelanato') { pontos(x, y, w, h, 2500, b, 40, 1, 3, 0); nuvem(x, y, w, h, 20, b, 10, 10, 40); }
    else if (nome === 'taco' || nome === 'madeira') { for (let i = 0; i < 70; i++) { const yy = y + r() * h, v = (r() - 0.5) * 40; g.strokeStyle = rgb(b, v); g.lineWidth = (0.6 + r() * 1.6) * k; g.beginPath(); g.moveTo(x, yy); for (let xx = 0; xx <= w; xx += 8 * k) g.lineTo(x + xx, yy + Math.sin(xx * 0.05 / k + i) * 2 * k); g.stroke(); } }
    else if (nome === 'cimento') { nuvem(x, y, w, h, 120, b, 22, 8, 40); pontos(x, y, w, h, 700, b, 18, 1, 2, 0); }
    else if (nome === 'argamassa' || nome === 'contrapiso' || nome === 'emboco') { pontos(x, y, w, h, 3500, b, 30, 1, 3, 1.2); }
    else if (nome === 'reboco') { nuvem(x, y, w, h, 80, b, 10, 10, 50); pontos(x, y, w, h, 1500, b, 8, 1, 2, 1.5); }
    else if (nome === 'tijolo') { // fiadas de 9 cm (região = 0,9 m), tijolo de 19 cm, argamassa de 1 cm
      const m = [196, 184, 162]; g.fillStyle = rgb(m); g.fillRect(x, y, w, h); hg.fillStyle = 'rgb(70,70,70)'; hg.fillRect(x, y, w, h);
      const fy = h / 10, fx = w / (0.9 / 0.2), ga = Math.max(1, fy * 0.11);
      for (let j = 0; j < 10; j++) for (let i = -1; i < 5; i++) { const xx = x + i * fx + (j % 2) * fx / 2, yy = y + j * fy, v = (r() - 0.5) * 50;
        const x0 = Math.max(x, xx + ga / 2), x1 = Math.min(x + w, xx + fx - ga / 2); if (x1 <= x0) continue;
        g.fillStyle = rgb([b[0] + v, b[1] + v * 0.5, b[2] + v * 0.4]); g.fillRect(x0, yy + ga / 2, x1 - x0, fy - ga); hg.fillStyle = 'rgb(190,190,190)'; hg.fillRect(x0, yy + ga / 2, x1 - x0, fy - ga); }
      pontos(x, y, w, h, 900, [150, 80, 55], 30, 1, 2, 0); }
  };
  // padrão com juntas (placa M): n × n peças da superfície + rejunte
  const padrao = (nome, x, y, w, h, n, m, ga, taco) => {
    const gb = base.argamassa; g.fillStyle = rgb(gb); g.fillRect(x, y, w, h); hg.fillStyle = 'rgb(40,40,40)'; hg.fillRect(x, y, w, h);
    const tw = w / n, th = h / m;
    for (let j = 0; j < m; j++) for (let i = -1; i <= n; i++) { const xx = x + i * tw + (taco && j % 2 ? tw / 2 : 0), yy = y + j * th, x0 = Math.max(x, xx + ga / 2), x1 = Math.min(x + w, xx + tw - ga / 2); if (x1 - x0 < 1) continue;
      g.save(); g.beginPath(); g.rect(x0, yy + ga / 2, x1 - x0, th - ga); g.clip(); sup(nome, x0, yy + ga / 2, x1 - x0, th - ga); g.restore();
      hg.fillStyle = 'rgb(200,200,200)'; hg.fillRect(x0, yy + ga / 2, x1 - x0, th - ga);
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.06})`; g.fillRect(x0, yy + ga / 2, x1 - x0, th - ga); } };
  for (const [nome, [rx, ry, rw, rh]] of Object.entries(REGD)) {
    const x = rx * k, y = ry * k, w = rw * k, h = rh * k; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); hg.save(); hg.beginPath(); hg.rect(x, y, w, h); hg.clip();
    if (nome.startsWith('m_')) { const s = nome.slice(2), ga = Math.max(1, 2.2 * k);
      if (s === 'ceramica') padrao('ceramica', x, y, w, h, 4, 4, ga); else if (s === 'azulejo') padrao('azulejo', x, y, w, h, 6, 6, ga); else if (s === 'porcelanato') padrao('porcelanato', x, y, w, h, 3, 3, ga * 0.8);
      else if (s === 'taco') padrao('taco', x, y, w, h, 4, 20, Math.max(1, 0.8 * k), true); else { sup('cimento', x, y, w, h); g.fillStyle = rgb(base.argamassa, -30); g.fillRect(x, y, w, ga * 1.4); g.fillRect(x, y, ga * 1.4, h); hg.fillStyle = 'rgb(40,40,40)'; hg.fillRect(x, y, w, ga * 1.4); hg.fillRect(x, y, ga * 1.4, h); }
    } else sup(nome, x, y, w, h);
    g.restore(); hg.restore(); yield;
  }
  if (!comNormal) return { cor: cv, normal: null };
  // normal map pela altura (Sobel simples), sem atravessar a borda da região
  const img = hg.getImageData(0, 0, tam, tam); if (!img || !img.data) return { cor: cv, normal: null }; // canvas falso (Node)
  const H = img.data, nc = ncDado || doc.createElement('canvas'); nc.width = nc.height = tam; const ng = nc.getContext('2d'), out = ng.createImageData(tam, tam), O = out.data, reg = 256 * k, S = 2.2;
  const hp = (x, y) => H[(y * tam + x) * 4];
  for (let y = 0; y < tam; y++) { const y0 = Math.floor(y / reg) * reg, ym = Math.max(y0, y - 1), yp = Math.min(y0 + reg - 1, y + 1);
    for (let x = 0; x < tam; x++) { const x0 = Math.floor(x / reg) * reg, xm = Math.max(x0, x - 1), xp = Math.min(x0 + reg - 1, x + 1);
      let nx = -(hp(xp, y) - hp(xm, y)) / 255 * S, ny = (hp(x, yp) - hp(x, ym)) / 255 * S, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const i = (y * tam + x) * 4; O[i] = (nx * 0.5 + 0.5) * 255; O[i + 1] = (ny * 0.5 + 0.5) * 255; O[i + 2] = (nz * 0.5 + 0.5) * 255; O[i + 3] = 255; }
    if (y % 64 === 63) yield; }
  ng.putImageData(out, 0, 0);
  return { cor: cv, normal: nc };
}

export class Detalhe {
  constructor(I) {
    this.I = I; const W = (this.W = I.W), L = (this.Q = I.Q).level;
    this.bufs = new Map(); this.job = null; this.alvo = null; this.alvoAtual = null; this.chave = ''; this.dirty = false; this._n = 0; this.desenho = [];
    this.stats = { descartes: 0, descartesTotal: 0, unidades: 0, tri: 0, vertices: 0, geradas: 0, msGer: 0, passoMax: 0, passoMaxDe: '', recomposicoes: 0, composMax: 0, cortadas: 0, ocultos: 0, atlasMs: 0 };
    const doc = globalThis.document;
    // atlas: canvases criados já (o material compila com mapa e normal map desde a abertura); o desenho vem em passos no tick
    // canvas JÁ no tamanho final: a textura é alocada (texStorage2D, three r170) no 1º envio com o tamanho daquele momento e depois só
    // recebe texSubImage2D — um canvas 4×4 que cresce para 512/1024 nunca chega à GPU (o envio falha e a textura fica preta).
    // QA final: com o canvas 4×4 o reboco e o piso do detalhe saíam PRETOS no jogo (visto nas fotos do DT1 e nas capturas antes/depois).
    const mk = () => { if (!doc) return null; const c = doc.createElement('canvas'); c.width = c.height = ATLAS[L]; return c; };
    const A = { cor: mk(), normal: L >= 1 ? mk() : null };
    this.atlasJob = doc ? desenharAtlasGen(doc, ATLAS[L], L >= 1, A.cor, A.normal) : null; this.atlasOk = !doc;
    const tex = (cv, srgb) => { if (!cv) return null; const t = new THREE.CanvasTexture(cv); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = L === 0 ? 2 : 4; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; return t; };
    this.tex = tex(A && A.cor, true); this.nor = tex(A && A.normal, false);
    // Leve: Lambert com mapa + cor por vértice = o MESMO programa da mobília (nenhum novo); Médio/Alto: + normal map (1 programa, aquecido na abertura)
    this.mat = L >= 1 ? new THREE.MeshStandardMaterial({ map: this.tex, normalMap: this.nor, vertexColors: true, roughness: 0.86, metalness: 0 }) : new THREE.MeshLambertMaterial({ map: this.tex, vertexColors: true });
    this.mat.name = 'detalhe';
    const N = CAP[L]; this.cap = N; this.capAtual = this.capIni = capInicial(N); this.stats.capAtual = this.capAtual; // D0: nasce com 1/4 do teto e cresce
    const { g, aPos, aNor, aUv, aCor } = malhaQ(THREE, this.capAtual); this.aPos = aPos; this.aNor = aNor; this.aUv = aUv; this.aCor = aCor;
    g.setDrawRange(0, 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'int_detalhe'; this.mesh.frustumCulled = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = L >= 1; this.mesh.matrixAutoUpdate = false;
    this._aquecer = 4; // visível nos primeiros quadros (triângulo nulo): o programa compila na abertura
    W.scene.add(this.mesh);
  }

  _andar(b) { const P = this.W.game && this.W.game.player; if (!P || !P.pos) return 0; const [x0, x1, z0, z1] = b.bb;
    if (P.pos.x < x0 || P.pos.x > x1 || P.pos.z < z0 || P.pos.z > z1) return 0; return Math.max(0, Math.min(b.F - 1, Math.floor((P.pos.y - 0.1 + 0.5) / b.h))); }

  tick(px, pz, fim) {
    const I = this.I, t0 = performance.now(), L = this.Q.level;
    if (this._aquecer > 0 && --this._aquecer === 0 && !this.alvoAtual) this.mesh.visible = false;
    if (I._listaN !== this._listaN || this.dirty || (++this._n % 10 === 0)) { this._listaN = I._listaN; this._selecionar(); }
    // setores com colisão perto do jogador têm prioridade: enquanto o mundo não está pronto (teleporte, chegada) o detalhe espera (b4)
    const fimJ = this.W.ready === false ? t0 : this.alvo && this.alvo !== this.alvoAtual ? Math.max(fim, t0 + 0.25) : fim;
    while (this.atlasJob && performance.now() < fimJ) { const ta = performance.now(), r = this.atlasJob.next(); this.stats.atlasMs += performance.now() - ta; this.stats.atlasPassos = (this.stats.atlasPassos || 0) + 1;
      this.stats.atlasPassoMax = Math.max(this.stats.atlasPassoMax || 0, performance.now() - ta);
      if (r.done) { this.atlasJob = null; this.atlasOk = true; this.stats.atlasMs = +this.stats.atlasMs.toFixed(1); if (this.tex) this.tex.needsUpdate = true; if (this.nor) this.nor.needsUpdate = true; } }
    while (performance.now() < fimJ) {
      if (this.job) { const ts = performance.now(), r = this.job.it.next(), dt = performance.now() - ts; this.job.ms += dt; this.stats.msGer += dt;
        if (dt > this.stats.passoMax) { this.stats.passoMax = dt; this.stats.passoMaxDe = this.job.ch; }
        if (r.done) { const D = r.value; D.ms = this.job.ms; for (const gq of D.grupos) Object.assign(gq, quantizar(gq)); // D0: guarda compacto (vertq.js)
           this.bufs.set(this.job.ch, D); this.stats.geradas++; if (D.cortado) this.stats.cortadas++; this.job = null; }
        continue; }
      const falta = this.alvo && this.alvo.find(u => !this.bufs.has(u.ch));
      if (falta) { const b = falta.b, P = I.plantas.get(b.id); if (!P) { this.alvo = this.alvo.filter(u => u !== falta); continue; }
        this.job = { ch: falta.ch, ms: 0, it: gerarDetalheGen(entradaDetalhe(this.W, b), P, { nivel: falta.nivel, q: L, andar: falta.andar }) }; continue; }
      if (this.alvo && this.alvo !== this.alvoAtual && this.atlasOk) { this._compor(this.alvo); continue; }
      break;
    }
    if (this._n % 5 === 0) this.verificar(); // parede/laje/divisória caiu ou rachou em quadrados: o detalhe dela some
    this.stats.ms = performance.now() - t0;
  }

  // casas P (perto, no máximo MAXP) e M (até R1, no máximo MAXM); só as que já têm planta e não desabaram
  verificar() { if (this.alvoAtual && this._assinatura(this.alvoAtual) !== this._ass) this._compor(this.alvoAtual); }
  _selecionar() {
    const I = this.I, L = this.Q.level, out = []; let nP = 0, nM = 0; this.dirty = false;
    for (const it of I.perto || []) {
      if (it.d > R1[L]) break; const P = I.plantas.get(it.b.id), E = I.estado.get(it.b.id); if (!P || !E || E.removido) continue;
      let nivel = null; if (it.d <= R0[L] && nP < MAXP[L]) { nivel = 'P'; nP++; } else if (nM < MAXM[L]) { nivel = 'M'; nM++; } if (!nivel) continue;
      const andar = nivel === 'P' ? this._andar(it.b) : 0;
      out.push({ b: it.b, nivel, andar, d: it.d, ch: it.b.id + ':' + nivel + (nivel === 'P' ? ':' + andar : '') });
    }
    const chave = out.map(u => u.ch).join(',');
    if (chave !== this.chave) { this.chave = chave; this.alvo = out; if (this.job && !out.some(u => u.ch === this.job.ch)) this.job = null; }
  }
  _vivo(bid, k) {
    if (k === 'p') return true; const W = this.W, c = k.charCodeAt(0);
    if (c === 99 || c === 108) { const ch = W.chunks[+k.slice(2)]; return !!ch && ch.alive && !ch.fractured; } // 'c:' parede, 'l:' laje
    const E = this.I.estado.get(bid); return !E || !E.quebrado.has(k.slice(2));                               // 'd:w:k' divisória
  }
  _assinatura(alvo) { let s = 0; for (const u of alvo) { const D = this.bufs.get(u.ch); if (!D) continue; const E = this.I.estado.get(u.b.id); if (E && E.removido) { s += 1e6; continue; } for (const g of D.grupos) if (!this._vivo(u.b.id, g.chave)) s++; } return s; }
  _compor(alvo) {
    const ts = performance.now(), N = this.cap; let n = 0, ocultos = 0, fora = 0; const usadas = [], foraU = [], sel = [];
    for (const u of alvo) { const D = this.bufs.get(u.ch), E = this.I.estado.get(u.b.id); if (!D || (E && E.removido)) continue; let ok = false, f0 = fora;
      for (const g of D.grupos) { if (!this._vivo(u.b.id, g.chave)) { ocultos++; continue; } if (n + g.n > N) { fora++; continue; } // D0: conta os grupos que não couberam
        sel.push(g); n += g.n; ok = true; }
      if (fora > f0) foraU.push(u.ch); if (ok) usadas.push(u); }
    crescer(THREE, this, n); n = 0; // D0: a malha cresce antes de copiar, se precisar
    for (const g of sel) { this.aPos.array.set(g.pos, n * 3); this.aNor.array.set(g.nor, n * 3); this.aUv.array.set(g.uv, n * 2); this.aCor.array.set(g.cor, n * 3); n += g.n; }
    const geo = this.mesh.geometry; geo.setDrawRange(0, n);
    for (const [a, k] of [[this.aPos, 3], [this.aNor, 3], [this.aUv, 2], [this.aCor, 3]]) { a.clearUpdateRanges(); if (n) a.addUpdateRange(0, n * k); a.needsUpdate = true; }
    this.mesh.visible = (n > 0 && this.atlasOk) || this._aquecer > 0;
    this.alvoAtual = alvo; this._ass = this._assinatura(alvo); this.desenho = usadas;
    this.stats.unidades = usadas.length; this.stats.tri = n / 3; this.stats.vertices = n; this.stats.ocultos = ocultos; this.stats.recomposicoes++;
    this.stats.descartes = foraU.length; this.stats.gruposFora = fora; if (fora) { this.stats.descartesTotal = (this.stats.descartesTotal || 0) + foraU.length; this.stats.descartadas = foraU.slice(0, 8); }
    this.stats.composMs = performance.now() - ts; this.stats.composMax = Math.max(this.stats.composMax, this.stats.composMs);
    const vivo = new Set(alvo.map(u => u.ch)); if (this.bufs.size > alvo.length + 4) for (const k of [...this.bufs.keys()]) if (!vivo.has(k)) { this.bufs.delete(k); if (this.bufs.size <= alvo.length + 2) break; }
  }
}
