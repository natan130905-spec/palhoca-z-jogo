// Etapa 5 — MOBÍLIA no jogo (PLANO §4–5): gera a mobília (mobilia.js) dos prédios perto do jogador em fatias de tempo, desenha TUDO
// numa malha só (1 chamada de desenho; buffers pré-alocados, sem mergeGeometries) com o atlas de interior e 1 material compilado na
// abertura, cria/remove colisores por raio (sólido = caixa estática; sensor = só tiro/golpe) e cuida da quebra.
// Níveis por qualidade: casa perto = peças P (completas); até R1 = peças M (simplificadas, sem miudezas).
// Prédios grandes (> 400 m²): os itens são agrupados em zonas de 12 m e só as zonas perto são desenhadas/colidem.
import * as THREE from 'three';
import { mobiliarGen, extras, peca, noMundo, caixaGirada } from './mobilia.js';
import { descrever } from './planta.js';
import { DESLOC_PAREDE } from './detalhe.js';
import { materialMobilia } from '../destrocos.js';
import { ATLAS_ARQUIVOS, montarAtlas, texturaAtlas, materialInterior, tetoCache } from '../kit_moveis.js';
import { bufQ, malhaQ, q8, qu16, meia, crescer, capInicial } from './vertq.js';

const R_MOB = [28, 40, 40];                         // gera a mobília (dados) de prédios a ≤ 40 m (como a planta; Leve 28 m desde o QA final)
const R0 = [7, 10, 14], MAXP = [1, 2, 3];          // interior P (perto)
const R1 = [20, 28, 34], MAXM = [5, 8, 12];        // interior M (médio) — mesmos raios das divisórias
const R_ZONA_P = [9, 12, 16], R_ZONA = [18, 24, 30], MAXZ = [6, 9, 12];
const CAP = [140000, 260000, 380000];              // vértices da malha fundida (D0: 25 B/vértice → Leve 140 mil ≈ 3,3 MB; antes 44 B ≈ 6,2 MB)
// peça do catálogo com colide 'nao' (não muda o catálogo: ele também decide o lugar dos móveis) só pode ser quebrada se não for chata.
// QA da correção: ela NÃO ganha colisor no Rapier (um sensor segurava o tiro no zumbi atrás da cortina e entrava na visão dos zumbis,
// e ocupava o teto de colisores dos sólidos). Fica só uma caixa leve (_naoBox) que o golpe/tiro do jogador testa (raioNao) DEPOIS do
// Rapier e da mira assistida: zumbi atrás da peça continua sendo atingido; zumbis, USAR e física não veem a peça.
export const sensorNao = (pc) => { const c = pc && pc.caixa; return !!c && c.y1 - c.y0 >= 0.12 && Math.max(c.x1 - c.x0, c.z1 - c.z0) >= 0.15; };
// raio × caixa girada só em y (b: centro x,y,z, meias-medidas hx,hy,hz, co/si do giro). Devolve a distância ou -1.
export function raioCaixa(o, f, b, maxT) {
  const dx = o.x - b.x, dy = o.y - b.y, dz = o.z - b.z;
  const lo = [dx * b.co - dz * b.si, dy, dx * b.si + dz * b.co], ld = [f.x * b.co - f.z * b.si, f.y, f.x * b.si + f.z * b.co], h = [b.hx, b.hy, b.hz];
  let t0 = 0, t1 = maxT;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(ld[i]) < 1e-9) { if (Math.abs(lo[i]) > h[i]) return -1; continue; }
    let a = (-h[i] - lo[i]) / ld[i], c = (h[i] - lo[i]) / ld[i]; if (a > c) { const s = a; a = c; c = s; }
    if (a > t0) t0 = a; if (c < t1) t1 = c; if (t0 > t1) return -1;
  }
  return t0;
}
// caixa de uma peça 'nao' no mundo (centro, meias-medidas e giro), para raioCaixa
export function caixaNao(c, x, y, z, ry) { const co = Math.cos(ry), si = Math.sin(ry), mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2;
  return { x: x + mx * co + mz * si, y: y + (c.y0 + c.y1) / 2, z: z - mx * si + mz * co, hx: Math.max(0.02, (c.x1 - c.x0) / 2), hy: Math.max(0.02, (c.y1 - c.y0) / 2), hz: Math.max(0.02, (c.z1 - c.z0) / 2), co, si }; }
const R_COL = 10, R_COL_FORA = 16, MAX_COL = 130, COL_Q = 30;
const HP_PADRAO = 20;
const TETO_KIT = [3, 4, 6].map(m => m * 1048576); // D0: teto do cache de peças do kit (LRU; antes sem teto: 7,2 MB no QA2 do Leve)
const _q = new THREE.Quaternion(), _p = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

// copia a peça (Float32 do kit) para buffers compactos (vertq.js: normal Int8, UV Uint16, cor meia-precisão) com giro completo (y = ry, depois x = tombada, z = quadro torto: p' = Ry·Rx·Rz·p + t)
function copiar(pc, dst, off, x, y, z, ry, tomb, roll) {
  const cy = Math.cos(ry), sy = Math.sin(ry), ct = Math.cos(tomb || 0), st = Math.sin(tomb || 0), cr = Math.cos(roll || 0), sr = Math.sin(roll || 0);
  const { pos, nor, uv, cor } = pc, n = pc.vertices, simples = !tomb && !roll;
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = (off + i) * 3;
    for (let k = 0; k < 2; k++) {
      const src = k ? nor : pos; let px = src[a], py = src[a + 1], pz = src[a + 2];
      if (!simples) { const x1 = px * cr - py * sr, y1 = px * sr + py * cr; const y2 = y1 * ct - pz * st, z2 = y1 * st + pz * ct; px = x1; py = y2; pz = z2; }
      const wx = px * cy + pz * sy, wz = -px * sy + pz * cy;
      if (k) { dst.nor[b] = q8(wx); dst.nor[b + 1] = q8(py); dst.nor[b + 2] = q8(wz); } else { dst.pos[b] = wx + x; dst.pos[b + 1] = py + y; dst.pos[b + 2] = wz + z; }
    }
    dst.cor[b] = meia(cor[a]); dst.cor[b + 1] = meia(cor[a + 1]); dst.cor[b + 2] = meia(cor[a + 2]);
    dst.uv[(off + i) * 2] = qu16(uv[i * 2]); dst.uv[(off + i) * 2 + 1] = qu16(uv[i * 2 + 1]);
  }
  return off + n;
}
const corMedia = (pc) => { if (pc._cm) return pc._cm; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < pc.cor.length; i += 30) { r += pc.cor[i]; g += pc.cor[i + 1]; b += pc.cor[i + 2]; n++; }
  return (pc._cm = new THREE.Color(r / n, g / n, b / n)); };

export class Mobilia {
  constructor(I) {
    this.I = I; const W = (this.W = I.W), Q = (this.Q = I.Q), L = Q.level;
    tetoCache(TETO_KIT[L]);
    this.dados = new Map();     // id do prédio → mobília (dados) + transformações no mundo
    this.quebrado = new Map();  // id → Set(k) (memória da quebra; não vai para o save, como a destruição)
    this.hp = new Map();        // id → Map(k → hp)
    this.aberto = new Map();    // parte 3: id → Map(k → aberta) das cortinas/persianas que o jogador abriu/fechou (USAR)
    this.versaoT = new Map();   // id → nº de vezes que algo mudou de estado (entra na chave da unidade: recompõe o desenho)
    this.bufs = new Map();      // chave da unidade + nível → buffers prontos
    this.cols = new Map();      // id → Map(k → [colisores])
    this.naoBox = new Map();    // id → Map(k → caixa) das peças "nao" perto (só para o tiro/golpe do jogador; sem Rapier)
    this._snC = new WeakMap();  // item → pode quebrar (sensorNao), fora do item: o item não muda (MB1 compara a mobília do jogo com a de fora)
    this.nCols = 0; this.job = null; this.bjob = null; this.alvo = null; this.chave = ''; this.dirty = false; this._t = 0; this._estr = 0;
    this.stats = { descartes: 0, descartesTotal: 0, mobilias: 0, itens: 0, msMob: 0, msMobMax: 0, passoMax: 0, sincronas: 0, unidades: 0, tri: 0, colisores: 0, quebrados: 0, recomposicoes: 0, bufMs: 0 };
    // atlas de interior: canvas cinza já com o tamanho final (o desenho das folhas chega depois sem recompilar nada)
    const tam = L === 0 ? 1024 : 2048;
    this.canvas = montarAtlas([], tam);
    this.tex = texturaAtlas(THREE, this.canvas, L === 0 ? 2 : 4);
    this.mat = materialInterior(THREE, this.tex, L);
    this.mat.name = 'interior';
    this._carregarAtlas(tam);
    // malha fundida única (buffers pré-alocados)
    const N = CAP[L]; this.cap = N; this.capAtual = this.capIni = capInicial(N); this.stats.capAtual = this.capAtual; // D0: nasce com 1/4 do teto e cresce (vertq.crescer)
    const { g, aPos, aNor, aUv, aCor } = malhaQ(THREE, this.capAtual); this.aPos = aPos; this.aNor = aNor; this.aUv = aUv; this.aCor = aCor;
    g.setDrawRange(0, 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.name = 'int_moveis'; this.mesh.frustumCulled = false;
    this.mesh.castShadow = false; this.mesh.receiveShadow = L >= 1; this.mesh.matrixAutoUpdate = false;
    this._aquecer = 4; // visível nos primeiros quadros (triângulo nulo): o programa compila na abertura
    W.scene.add(this.mesh);
  }
  _carregarAtlas(tam) {
    if (typeof Image === 'undefined') return;
    const imgs = []; let n = 0;
    ATLAS_ARQUIVOS.forEach((f, i) => { const im = new Image(); im.onload = () => { imgs[i] = im; if (++n === ATLAS_ARQUIVOS.length) this._atlasPronto(imgs, tam); };
      im.onerror = () => { if (++n === ATLAS_ARQUIVOS.length) this._atlasPronto(imgs, tam); }; im.src = f.arq; });
  }
  _atlasPronto(imgs, tam) { const c = montarAtlas(imgs, tam); this.canvas.getContext('2d').drawImage(c, 0, 0); this.tex.needsUpdate = true; this.atlasOk = imgs.filter(Boolean).length; }

  // ---------------------------------------------------------------- por quadro (chamado pelo gerente dos interiores)
  tick(px, pz, fim) {
    const I = this.I, W = this.W, t0 = performance.now();
    if (this._aquecer > 0 && --this._aquecer === 0 && !this.alvoAtual) this.mesh.visible = false;
    // regra dura: jogador dentro (≤ 3 m) de prédio com planta e sem mobília → gera agora (registra o custo)
    for (const it of I.perto || []) { if (it.d > 3) break; if (!this.dados.has(it.b.id) && I.plantas.has(it.b.id)) { const ts = performance.now(); this._gerarJa(it.b); this.stats.sincronas++; this.stats.msSincMax = Math.max(this.stats.msSincMax || 0, performance.now() - ts); } }
    // seleção do desenho (a cada lista nova do gerente ou quebra)
    if (I._listaN !== this._listaN || this.dirty) { this._listaN = I._listaN; this._selecionar(px, pz); }
    // fatias: buffers do desenho primeiro (o que já está perto), depois a mobília dos prédios que estão chegando
    const fimJ = this.alvo && this.alvo !== this.alvoAtual ? Math.max(fim, t0 + 0.25) : fim; // só o desenho do que já está perto ganha um mínimo; o resto usa a sobra da fatia
    while (performance.now() < fimJ) {
      if (this.bjob) { const ts = performance.now(); const r = this.bjob.it.next(); const dt = performance.now() - ts; this.stats.bufMs += dt; this.stats.nPassos = (this.stats.nPassos || 0) + 1; if (dt > 4) this.stats.passos4 = (this.stats.passos4 || 0) + 1; if (dt > this.stats.passoMax) { this.stats.passoMax = dt; this.stats.passoMaxDe = 'desenho ' + this.bjob.chave; } if (r.done) { this.bufs.set(this.bjob.chave, r.value); this.bjob = null; } continue; }
      const falta = this.alvo && this.alvo.find(u => !this.bufs.has(u.ch));
      if (falta) { this.bjob = { chave: falta.ch, it: this._montarUnidade(falta) }; continue; }
      if (this.alvo && this.alvo !== this.alvoAtual) { this._compor(this.alvo); continue; }
      if (!this.job) { const it = (I.perto || []).find(q => q.d <= R_MOB[this.Q.level] && !this.dados.has(q.b.id) && I.plantas.has(q.b.id)); if (!it) break; this._iniciar(it.b); }
      const J = this.job, ts = performance.now(); const r = J.it.next(); const dt = performance.now() - ts; J.ms += dt; this.stats.nPassos = (this.stats.nPassos || 0) + 1; if (dt > 4) this.stats.passos4 = (this.stats.passos4 || 0) + 1; if (dt > this.stats.passoMax) { this.stats.passoMax = dt; this.stats.passoMaxDe = 'mobília #' + J.b.id; }
      if (r.done) { this.job = null; this._pronta(J.b, r.value, J.ms); }
    }
    this._colisores(px, pz);
    if (++this._estr % 30 === 0) this._estrutura();
    // libera os dados de prédios longe (> 90 m, fora da lista do gerente): a mobília é refeita igual ao voltar; quebra e hp ficam
    // em this.quebrado/this.hp (QA: antes os dados cresciam sem limite ao andar pela cidade)
    if (this.dados.size > (this.Q.level === 0 ? 60 : 140) && this._listaLib !== I._listaN) { this._listaLib = I._listaN; const keep = new Set((I.perto || []).map(q => q.b.id));
      for (const id of [...this.dados.keys()]) if (!keep.has(id) && !this.cols.has(id) && !(this.job && this.job.b.id === id)) this.dados.delete(id); }
    this.stats.mobDados = this.dados.size;
    this.stats.ms = performance.now() - t0;
  }
  _iniciar(b) { const P = this.I.plantas.get(b.id); this.job = { b, it: mobiliarGen(descrever(this.W, b), P, extras(b)), ms: 0 }; }
  _gerarJa(b) { const J = this.job && this.job.b === b ? this.job : (this._iniciar(b), this.job); const ts = performance.now(); let r; do r = J.it.next(); while (!r.done); this.job = null; this._pronta(b, r.value, J.ms + performance.now() - ts); }
  _pronta(b, M, ms) {
    const P = this.I.plantas.get(b.id), E = P.eixo, W = this.W;
    this.stats.mobilias++; this.stats.itens += M.itens.length; this.stats.msMob += ms; this.stats.msMobMax = Math.max(this.stats.msMobMax, ms);
    // transformações no mundo + o que segura cada peça (parede externa / laje), para a peça cair junto
    const chs = b._chs || [], yawQ = (q) => 2 * Math.atan2(q.y, q.w);
    for (const it of M.itens) { const w = noMundo(it, E); it.x = w.x; it.wz = w.z; it.wry = w.ry;
      if (it.parede && it.parede.ext) { const pc = peca(it), c = pc.caixa, co = Math.cos(w.ry), si = Math.sin(w.ry), cx = (c.x0 + c.x1) / 2, bx = w.x + cx * co + (c.z0 - 0.08) * si, bz = w.z - cx * si + (c.z0 - 0.08) * co;
        for (const ch of chs) if (ch.kind === 0 && ch.f === it.f && !ch.inner && !ch.muro) { const a = yawQ(ch.q), dx = bx - ch.x, dz = bz - ch.z; if (Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) <= ch.sx / 2 + 0.02 && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) <= ch.sz / 2 + 0.06) { it.ch = ch.id; break; } } }
      if (it.f > 0) for (const s of b.slabs || []) if (s.f === it.f) { const dx = it.x - s.x, dz = it.wz - s.z; if (Math.abs(dx * E.ux + dz * E.uz) <= s.sx / 2 + 0.01 && Math.abs(dx * E.vx + dz * E.vz) <= s.sz / 2 + 0.01) { it.laje = s.id; break; } }
    }
    if (M.zonas) { const zs = new Map(); for (const it of M.itens) { const z = zs.get(it.z) || zs.set(it.z, { z: it.z, x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9 }).get(it.z); z.x0 = Math.min(z.x0, it.x); z.x1 = Math.max(z.x1, it.x); z.z0 = Math.min(z.z0, it.wz); z.z1 = Math.max(z.z1, it.wz); } M.listaZonas = [...zs.values()]; }
    this.dados.set(b.id, M); this.dirty = true;
  }
  // dados prontos (para testes e ferramentas): gera na hora se faltar
  mobiliaDe(bid) { const I = this.I, b = this.W.buildings[bid]; I.plantaDe(bid); if (!this.dados.has(bid)) this._gerarJa(b); return this.dados.get(bid); }

  // ---------------------------------------------------------------- seleção: unidades (casa inteira ou zona de prédio grande) e nível
  _selecionar(px, pz) {
    const I = this.I, L = this.Q.level, out = []; let nP = 0, nM = 0, nZ = 0;
    this.dirty = false;
    for (const it of I.perto || []) {
      if (it.d > R1[L]) break; const M = this.dados.get(it.b.id), E = I.estado.get(it.b.id); if (!M || !E || E.removido) continue;
      if (!M.zonas) { let nivel = null; if (it.d <= R0[L] && nP < MAXP[L]) { nivel = 'P'; nP++; } else if (nM < MAXM[L]) { nivel = 'M'; nM++; } if (nivel) out.push({ b: it.b, M, zona: null, nivel, d: it.d, ch: it.b.id + ':' + nivel + ':' + this._versao(it.b.id) }); continue; }
      for (const z of M.listaZonas) { const d = Math.hypot(Math.max(z.x0 - px, 0, px - z.x1), Math.max(z.z0 - pz, 0, pz - z.z1)); if (d > R_ZONA[L] || nZ >= MAXZ[L]) continue; nZ++;
        const nivel = d <= R_ZONA_P[L] ? 'P' : 'M'; out.push({ b: it.b, M, zona: z.z, nivel, d, ch: it.b.id + '/' + z.z + ':' + nivel + ':' + this._versao(it.b.id) }); }
    }
    out.sort((a, b) => a.d - b.d);
    const chave = out.map(u => u.ch).join(',');
    if (chave !== this.chave) { this.chave = chave; this.alvo = out; }
  }
  _versao(bid) { const q = this.quebrado.get(bid); return (q ? q.size : 0) + '.' + (this.versaoT.get(bid) || 0); }
  // parte 3: item com o estado do jogador aplicado (cortina/persiana aberta ou fechada)
  _comEstado(bid, it) { const A = this.aberto.get(bid); if (!A || !A.has(it.k)) return it; return { ...it, o: { ...(it.o || {}), aberta: A.get(it.k) } }; }
  static abrivel(t) { return t && (t.tipo === 'cortina' || t.tipo === 'persiana'); }
  // aberta atual (estado do jogador, ou o da geração: cortina 0,25–0,6 = "meio aberta" conta como aberta)
  aberta(bid, k) { const A = this.aberto.get(bid); if (A && A.has(k)) return A.get(k) >= 0.5; const M = this.dados.get(bid), t = M && M.itens[k]; if (!t) return false; const o = t.o || {}; if (o.aberta !== undefined) return o.aberta >= 0.5;
    return t.tipo === 'persiana' ? peca(t).caixa.y1 - peca(t).caixa.y0 < 0.8 : true; }
  // USAR: abre/fecha a cortina ou persiana k do prédio bid (aberta = true/false; sem valor = inverte). Devolve o novo estado.
  alternar(bid, k, aberta) {
    const M = this.dados.get(bid), t = M && M.itens[k]; if (!Mobilia.abrivel(t)) return null; const q = this.quebrado.get(bid); if (q && q.has(k)) return null;
    const nova = aberta === undefined ? !this.aberta(bid, k) : !!aberta;
    const A = this.aberto.get(bid) || this.aberto.set(bid, new Map()).get(bid); A.set(k, t.tipo === 'persiana' ? (nova ? 1 : 0) : (nova ? 0.88 : 0));
    this.versaoT.set(bid, (this.versaoT.get(bid) || 0) + 1); this.stats.alternadas = (this.stats.alternadas || 0) + 1;
    const nb = this.naoBox.get(bid); if (nb && nb.has(k)) { nb.delete(k); this._nao(bid, t, true, false); } // caixa do tiro acompanha o pano/lâminas
    const p = new THREE.Vector3(t.x, t.y + 1.2, t.wz); if (t.tipo === 'persiana') this.W.audio.noise?.(0.35, 2400, 1.2, 0.12 * this.W.audio.vol(p, 15), 'bandpass', 0.01, 1.4); else this.W.audio.noise?.(0.4, 700, 0.8, 0.1 * this.W.audio.vol(p, 15), 'lowpass', 0.05, 0.8);
    this.dirty = true;
    return nova;
  }
  // alvo do USAR: cortina/persiana na mira (caixa leve), mais perto que maxT. { b, k, t (distância), tipo } ou null
  alvoUsar(o, f, maxT) {
    let best = null;
    for (const [bid, nb] of this.naoBox) { const M = this.dados.get(bid); if (!M) continue;
      for (const [k, b] of nb) { const it = M.itens[k]; if (!Mobilia.abrivel(it)) continue; const t = raioCaixa(o, f, b.usar || b, best ? best.t : maxT); if (t >= 0) best = { b: bid, k, t, tipo: it.tipo }; } }
    return best;
  }
  // buffers de uma unidade (em passos: gera as peças, conta, copia)
  *_montarUnidade(u) {
    const { M, nivel } = u, q = this.quebrado.get(u.b.id), lista = [];
    for (const it of M.itens) { if (u.zona !== null && it.z !== u.zona) continue; if (q && q.has(it.k)) continue; if (nivel === 'M' && it.so) continue;
      const pc = peca(this._comEstado(u.b.id, it), nivel); if (pc) lista.push([it, pc]); yield; } // 1 peça por passo (a 1ª vez de cada tipo/variante gera a peça)
    let n = 0; for (const [, pc] of lista) n += pc.vertices;
    const B = Object.assign(bufQ(n), { x0: 1e9, x1: -1e9, z0: 1e9, z1: -1e9, y0: 1e9, y1: -1e9 });
    let off = 0, k = 0;
    for (const [it, pc] of lista) { const dp = pc.apoio === 'parede' ? DESLOC_PAREDE : 0; // pendurado: para fora do reboco novo (detalhe.js, 1,2 cm)
      off = copiar(pc, B, off, it.x + Math.sin(it.wry) * dp, it.y, it.wz + Math.cos(it.wry) * dp, it.wry, it.tomb, it.roll);
      B.x0 = Math.min(B.x0, it.x); B.x1 = Math.max(B.x1, it.x); B.z0 = Math.min(B.z0, it.wz); B.z1 = Math.max(B.z1, it.wz); B.y0 = Math.min(B.y0, it.y); B.y1 = Math.max(B.y1, it.y + 2.5);
      if (++k % 4 === 0) yield; }
    return B;
  }
  _compor(alvo) {
    const ts = performance.now(), N = this.cap; let n = 0; const usadas = [], fora = [], sel = [];
    for (const u of alvo) { const B = this.bufs.get(u.ch); if (!B) continue;
      if (n + B.n > N) { fora.push(u.ch); continue; } // D0: não descarta em silêncio (contador + lista no DIAG e nos testes)
      sel.push(B); n += B.n; usadas.push(u); }
    crescer(THREE, this, n); n = 0; // D0: a malha cresce antes de copiar, se precisar
    for (const B of sel) { this.aPos.array.set(B.pos, n * 3); this.aNor.array.set(B.nor, n * 3); this.aUv.array.set(B.uv, n * 2); this.aCor.array.set(B.cor, n * 3); n += B.n; }
    const g = this.mesh.geometry; g.setDrawRange(0, n);
    for (const [a, k] of [[this.aPos, 3], [this.aNor, 3], [this.aUv, 2], [this.aCor, 3]]) { a.clearUpdateRanges(); if (n) a.addUpdateRange(0, n * k); a.needsUpdate = true; }
    this.mesh.visible = n > 0 || this._aquecer > 0;
    this.alvoAtual = alvo; this.stats.unidades = usadas.length; this.stats.tri = n / 3; this.stats.vertices = n; this.stats.recomposicoes++;
    this.stats.composMs = performance.now() - ts; this.stats.composMax = Math.max(this.stats.composMax || 0, this.stats.composMs);
    this.desenho = usadas; this._contarDescartes(fora);
    // libera buffers que não estão no desenho (guarda alguns para voltar rápido)
    const vivo = new Set(alvo.map(u => u.ch)); if (this.bufs.size > alvo.length + 6) for (const k of [...this.bufs.keys()]) if (!vivo.has(k)) { this.bufs.delete(k); if (this.bufs.size <= alvo.length + 3) break; }
  }

  // D0: unidades (casa ou zona) que não couberam na malha fundida: descartes = agora; descartesTotal = composições com descarte desde
  // a abertura; descartadas = chaves da última vez (para achar o prédio). Antes o `_compor` só pulava a casa, sem aviso.
  _contarDescartes(fora) { this.stats.descartes = fora.length; if (fora.length) { this.stats.descartesTotal = (this.stats.descartesTotal || 0) + fora.length; this.stats.descartadas = fora.slice(0, 8); } }

  // ---------------------------------------------------------------- colisores (prédio a ≤ 10 m; removidos a > 16 m; teto 130)
  _colisores(px, pz) {
    const I = this.I; let novos = 0;
    const perto = new Set();
    for (const it of I.perto || []) {
      if (it.d > R_COL_FORA) break; const id = it.b.id; perto.add(id);
      const M = this.dados.get(id), E = I.estado.get(id); if (!M || !E || E.removido) { if (this.cols.has(id)) this._tirar(id); continue; }
      let mp = this.cols.get(id);
      if (it.d > R_COL && !M.zonas && !mp) continue; // casa: cria a ≤ 10 m e só tira a > 16 m (antes tirava a > 10 m: cria/tira em vaivém na divisa; QA)
      if (!mp) this.cols.set(id, mp = new Map());
      const q = this.quebrado.get(id);
      for (const t of M.itens) {
        if (q && q.has(t.k)) continue;
        const dz = M.zonas ? Math.hypot(t.x - px, t.wz - pz) : 0;
        if (t.col === 'nao') { let sn = this._snC.get(t); if (sn === undefined) this._snC.set(t, sn = sensorNao(peca(t))); if (sn) this._nao(id, t, !M.zonas || dz <= R_COL, M.zonas && dz > R_COL_FORA); continue; } // caixa leve, sem Rapier (ver sensorNao)
        const tem = mp.has(t.k);
        if (M.zonas && tem && dz > R_COL_FORA) { this._tirarItem(id, t.k); continue; }
        if (tem || (M.zonas && dz > R_COL)) continue;
        if (novos >= COL_Q || this.nCols >= MAX_COL) break;
        mp.set(t.k, this._criar(id, t)); novos += mp.get(t.k).length;
      }
    }
    for (const id of [...this.cols.keys()]) if (!perto.has(id)) this._tirar(id);
    this.stats.colisores = this.nCols;
  }
  _criar(bid, t) {
    const W = this.W, I = this.I, pc = peca(t), own = { type: 'movel', ref: { b: bid, k: t.k } }, list = [], co = Math.cos(t.wry), si = Math.sin(t.wry), q = yaw(t.wry);
    const caixas = t.tomb ? (() => { const c = caixaGirada(pc.caixa, t.tomb, t.roll || 0); return [{ x: (c.x0 + c.x1) / 2, y: (c.y0 + c.y1) / 2, z: (c.z0 + c.z1) / 2, sx: c.x1 - c.x0, sy: c.y1 - c.y0, sz: c.z1 - c.z0 }]; })() : pc.colisores;
    for (const k of caixas) {
      const x = t.x + k.x * co + k.z * si, z = t.wz - k.x * si + k.z * co, y = t.y + k.y, hx = Math.max(0.02, k.sx / 2), hy = Math.max(0.02, k.sy / 2), hz = Math.max(0.02, k.sz / 2);
      let d = W.R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(q).setFriction(0.7);
      if (t.col === 'sensor') d = d.setSensor(true); else I._desencaixar(x, y, z, hx, hy, hz, Math.cos(t.wry), Math.sin(t.wry));
      const c = W.rw.createCollider(d, I._corpo()); W.owner.set(c.handle, own); list.push(c); this.nCols++;
    }
    return list;
  }
  // peça 'nao' perto: guarda/tira a caixa leve (não conta no teto de colisores, não entra no Rapier)
  _nao(bid, t, criar, tirar) {
    let nb = this.naoBox.get(bid); if (tirar) { if (nb) nb.delete(t.k); return; } if (!criar || (nb && nb.has(t.k))) return;
    if (!nb) this.naoBox.set(bid, nb = new Map());
    const pc = peca(this._comEstado(bid, t)), c = t.tomb || t.roll ? caixaGirada(pc.caixa, t.tomb || 0, t.roll || 0) : pc.caixa;
    const b = caixaNao(c, t.x, t.y, t.wz, t.wry);
    // Correções p3 (persiana não abria com USAR): o USAR mira a peça na extensão FECHADA (cobre a janela inteira). A persiana recolhida
    // (metade nasce assim) tinha caixa de 6,8 cm de fundo só no alto da janela: mirar a janela não achava nada (44% do vão coberto).
    // O golpe/tiro (raioNao) continua com a caixa justa da peça como está.
    if (Mobilia.abrivel(t) && !t.tomb && !t.roll) { const f = peca({ ...t, o: { ...(t.o || {}), aberta: 0 } }); if (f) { const u = caixaNao(f.caixa, t.x, t.y, t.wz, t.wry); u.hz = Math.max(u.hz, 0.06); b.usar = u; } }
    nb.set(t.k, b);
  }
  // raio do golpe/tiro do jogador contra as caixas 'nao' perto: { own, t } da mais próxima antes de maxT, ou null
  raioNao(o, f, maxT) {
    let best = null;
    for (const [bid, nb] of this.naoBox) for (const [k, b] of nb) { const t = raioCaixa(o, f, b, best ? best.t : maxT); if (t >= 0) best = { own: { type: 'movel', ref: { b: bid, k } }, t }; }
    return best;
  }
  _tirarItem(bid, k) { this.naoBox.get(bid)?.delete(k); const mp = this.cols.get(bid); if (!mp) return; const L = mp.get(k); if (!L) return; const W = this.W; for (const c of L) { W.owner.delete(c.handle); W.rw.removeCollider(c, true); this.nCols--; } mp.delete(k); }
  _tirar(bid) { this.naoBox.delete(bid); const mp = this.cols.get(bid); if (!mp) return; for (const k of [...mp.keys()]) this._tirarItem(bid, k); this.cols.delete(bid); }

  // ---------------------------------------------------------------- dano e quebra
  hit(own, dmg, point, dir, force) {
    const W = this.W, { b, k } = own.ref, M = this.dados.get(b); if (!M) return false; const t = M.itens[k]; if (!t) return false;
    const pc = peca(t), hpM = this.hp.get(b) || this.hp.set(b, new Map()).get(b), hp = (hpM.has(k) ? hpM.get(k) : (pc.hp || HP_PADRAO)) - dmg; hpM.set(k, hp);
    W.fx.burst(point, 5, corMedia(pc).getHex(), 2, 0.15);
    if (hp > 0) return false;
    this.quebrar(b, k, dir, force, true); return true;
  }
  quebrar(bid, k, dir, force, destroco) {
    const W = this.W, M = this.dados.get(bid); if (!M) return; const t = M.itens[k]; if (!t) return;
    const q = this.quebrado.get(bid) || this.quebrado.set(bid, new Set()).get(bid); if (q.has(k)) return; q.add(k); this.stats.quebrados++;
    this._tirarItem(bid, k);
    if (destroco) { const pc = peca(t), c = t.tomb || t.roll ? caixaGirada(pc.caixa, t.tomb || 0, t.roll || 0) : pc.caixa, co = Math.cos(t.wry), si = Math.sin(t.wry), cx = (c.x0 + c.x1) / 2, cz = (c.z0 + c.z1) / 2;
      _p.set(t.x + cx * co + cz * si, t.y + (c.y0 + c.y1) / 2, t.wz - cx * si + cz * co); _q.setFromAxisAngle(UP, t.wry);
      if (pc.quebra === 'louca') W.audio.glass?.(_p); else W.audio.crumble?.(_p, 0.5);
      W.fx.burst(_p, 10, corMedia(pc).getHex(), 3, 0.25);
      const sx = Math.max(0.05, c.x1 - c.x0), sy = Math.max(0.05, c.y1 - c.y0), sz = Math.max(0.05, c.z1 - c.z0);
      if (t.tipo === 'persiana' || t.tipo === 'cortina') W._quebraPano?.(t.tipo, _p.x, c.y1 + t.y, _p.z, _q.clone(), sx, sy, corMedia(pc).clone(), dir || null, force || 0); // parte 3: lâminas caem / pano rasga e cai
      else if (sx * sy * sz > 0.004) { if (W._quebraMovel) W._quebraMovel({ x: _p.x, y: _p.y, z: _p.z, q: _q.clone(), sx, sy, sz, pc, t, mat: materialMobilia(pc, t.tipo), dir: dir || null, force: force || 0 }); // destroco-v1: pedaços na forma/cor do móvel, sem parede invisível
        else W._shatter(_p.x, _p.y, _p.z, _q.clone(), sx, sy, sz, corMedia(pc).clone(), false, dir || null, force || 0, materialMobilia(pc, t.tipo)); }
      W._wakeNear?.(_p.x, _p.y, _p.z, Math.max(sx, sz) + 1); }
    // o que estava em cima cai junto
    for (const o of M.itens) if (o.pai === k) this.quebrar(bid, o.k, dir, force, false);
    this.dirty = true;
  }
  explode(pos, radius, power) {
    for (const [bid, M] of this.dados) { const E = this.I.estado.get(bid); if (!E) continue;
      const b = this.W.buildings[bid], [x0, x1, z0, z1] = b.bb; if (pos.x < x0 - radius || pos.x > x1 + radius || pos.z < z0 - radius || pos.z > z1 + radius) continue;
      const q = this.quebrado.get(bid);
      for (const t of M.itens) { if (q && q.has(t.k)) continue; const d = Math.hypot(t.x - pos.x, t.y + 0.4 - pos.y, t.wz - pos.z); if (d > radius) continue;
        const k = 1 - d / radius, hpM = this.hp.get(bid) || this.hp.set(bid, new Map()).get(bid), pc = peca(t), hp = (hpM.has(t.k) ? hpM.get(t.k) : (pc.hp || HP_PADRAO)) - power * 1.6 * k; hpM.set(t.k, hp);
        if (hp <= 0) this.quebrar(bid, t.k, new THREE.Vector3(t.x - pos.x, t.y - pos.y + 1, t.wz - pos.z).normalize(), 9 * k + 3, t.col !== 'nao' && k > 0.3); }
    }
  }
  // divisória quebrou: o que estava pendurado nela cai (sem destroço)
  onDivisoria(bid, w, sg) {
    const M = this.dados.get(bid); if (!M) return;
    for (const t of M.itens) if (t.parede && t.parede.w === w.id && t.f === w.f && t.parede.a !== undefined && t.parede.a >= sg.a0 - 0.05 && t.parede.a <= sg.a1 + 0.05) this.quebrar(bid, t.k, null, 0, false);
  }
  // parede externa caiu (peça pendurada nela cai) / laje caiu (o que estava em cima cai)
  _estrutura() {
    const W = this.W;
    for (const u of this.desenho || []) { const M = u.M, bid = u.b.id, q = this.quebrado.get(bid);
      for (const t of M.itens) { if (q && q.has(t.k)) continue;
        if (t.ch !== undefined && W.chunks[t.ch] && !W.chunks[t.ch].alive) this.quebrar(bid, t.k, null, 0, false);
        else if (t.laje !== undefined && W.chunks[t.laje] && !W.chunks[t.laje].alive && !W.chunks[t.laje].poco) this.quebrar(bid, t.k, null, 0, t.col !== 'nao'); } }
  }
}
