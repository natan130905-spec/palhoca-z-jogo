// Etapa 5 — QUINTAIS no jogo (PLANO §4, §5, §9): gera o quintal (quintal.js) das casas perto do jogador em fatias de tempo, desenha
// TODOS os quintais perto numa malha só (1 chamada; buffers pré-alocados, sem mergeGeometries) com o atlas e o MESMO material da
// mobília (nenhum programa novo), cria/remove colisores por raio (sólido = caixa estática; sensor = só tiro/golpe) e cuida da quebra.
// Níveis: quintal perto = peças P (calçada em placas com junta, tufos, modelo do Meshy); até R1 = peças M (calçada vira chão de cimento).
import * as THREE from 'three';
import { temQuintal, entradaQuintal, gerarQuintalGen, pecaQ, malhaChao } from './quintal.js';
import { colisoresNoMundo } from '../kit_moveis.js';
import { bufQ, malhaQ, quantizar, copiarPecaQ, crescer, capInicial } from './vertq.js';
import { sensorNao, raioCaixa, caixaNao } from './mobilia_jogo.js';
import { materialMobilia } from '../destrocos.js';
import { desvanecer } from '../desvanecer.js';
import { clonarComGanchos } from '../shaderutil.js';

const RP = [7, 12, 18], MAXP = [1, 2, 4];          // quintal P (distância do jogador ao lote)
const RM = [18, 30, 45], MAXM = [3, 7, 12];        // quintal M
const CAP = [24000, 60000, 110000];                // vértices da malha fundida (D0: 25 B/vértice → Leve 24 mil ≈ 0,6 MB; antes 44 B ≈ 1 MB)
const R_COL = 10, R_COL_FORA = 16, MAX_COL = 40, COL_Q = 15;
const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
const corMedia = (pc) => { if (pc._cm) return pc._cm; let r = 0, g = 0, b = 0, n = 0; for (let i = 0; i < pc.cor.length; i += 30) { r += pc.cor[i]; g += pc.cor[i + 1]; b += pc.cor[i + 2]; n++; } return (pc._cm = new THREE.Color(r / n, g / n, b / n)); };
export const noNivel = (it, nivel) => nivel === 'P' || !(it.so || it.piso);
const dLote = (Q, x, z) => Math.hypot(Math.max(Q.bb[0] - x, 0, x - Q.bb[1]), Math.max(Q.bb[2] - z, 0, z - Q.bb[3]));

export class Quintais {
  constructor(I) {
    this.I = I; const W = (this.W = I.W), L = (this.L = I.Q.level);
    this.dados = new Map(); this.quebrado = new Map(); this.hp = new Map(); this.bufs = new Map(); this.cols = new Map(); this.naoBox = new Map(); this._snC = new WeakMap(); // naoBox: caixas leves das peças 'nao' perto (ver mobilia_jogo sensorNao)
    this.nCols = 0; this.job = null; this.bjob = null; this.alvo = null; this.alvoAtual = null; this.chave = ''; this.dirty = false; this._estr = 0;
    this.stats = { descartes: 0, descartesTotal: 0, quintais: 0, msQ: 0, msQMax: 0, passoMax: 0, unidades: 0, tri: 0, colisores: 0, quebrados: 0, recomposicoes: 0 };
    const N = (this.cap = CAP[L]); this.capAtual = this.capIni = capInicial(N); this.stats.capAtual = this.capAtual; const { g, aPos, aNor, aUv, aCor } = malhaQ(THREE, this.capAtual); this.aPos = aPos; this.aNor = aNor; this.aUv = aUv; this.aCor = aCor; // D0: cresce sob demanda
    g.setDrawRange(0, 3); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    // streaming-v1: o quintal entra em PONTILHADO (por pixel) entre RM − 5 e RM, em vez de surgir inteiro a RM (18 m no Leve) na frente
    // do jogador. Material: cópia do da mobília (mesmo atlas) + o trecho do desvanecer = 1 programa a mais, compilado no aquecimento.
    this.UD = { value: new THREE.Vector4(0, 0, RM[L] - 5, RM[L]) };
    this.mesh = new THREE.Mesh(g, desvanecer(clonarComGanchos(I.mob.mat), this.UD, { modo: 'fragmento', chave: 'quintal' })); this.mesh.name = 'int_quintais'; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false;
    this.mesh.castShadow = L >= 1; this.mesh.receiveShadow = L >= 1; // PLANO §9: no Médio/Alto o quintal projeta sombra
    this._aquecer = 4; W.scene.add(this.mesh); // visível (triângulo nulo) nos primeiros quadros: a variante de sombra compila na abertura
  }

  tick(px, pz, fim) {
    const I = this.I, t0 = performance.now();
    if (this._aquecer > 0 && --this._aquecer === 0 && !this.alvoAtual) this.mesh.visible = false;
    if (I._listaN !== this._listaN || this.dirty) { this._listaN = I._listaN; this._selecionar(px, pz); }
    // fatia: usa a sobra da fatia dos interiores; com quintal perto faltando, ganha um mínimo de 0,15 ms
    const falta = (this.alvo && this.alvo !== this.alvoAtual) || (I.perto || []).some(q => q.d <= RM[this.L] && temQuintal(q.b) && !this.dados.has(q.b.id));
    const fimJ = falta ? Math.max(fim, t0 + 0.15) : fim;
    while (performance.now() < fimJ) {
      if (this.bjob) { const ts = performance.now(), r = this.bjob.it.next(), dt = performance.now() - ts; if (dt > this.stats.passoMax) { this.stats.passoMax = dt; this.stats.passoMaxDe = 'desenho ' + this.bjob.chave; } if (r.done) { this.bufs.set(this.bjob.chave, r.value); this.bjob = null; } continue; }
      const f = this.alvo && this.alvo.find(u => !this.bufs.has(u.ch));
      if (f) { this.bjob = { chave: f.ch, it: this._montar(f) }; continue; }
      if (this.alvo && this.alvo !== this.alvoAtual) { this._compor(this.alvo); continue; }
      if (!this.job) { const it = (I.perto || []).find(q => q.d <= RM[this.L] + 10 && temQuintal(q.b) && !this.dados.has(q.b.id)); if (!it) break; this._iniciar(it.b); }
      const J = this.job, ts = performance.now(), r = J.it.next(), dt = performance.now() - ts; J.ms += dt;
      if (dt > this.stats.passoMax) { this.stats.passoMax = dt; this.stats.passoMaxDe = 'quintal #' + J.b.id; }
      if (r.done) { this.job = null; this._pronto(J.b, r.value, J.ms); }
    }
    this._colisores(px, pz);
    if (++this._estr % 30 === 0) this._estrutura();
    if (this.dados.size > 90) { const keep = new Set((I.perto || []).map(q => q.b.id)); for (const id of [...this.dados.keys()]) if (!keep.has(id) && !this.cols.has(id)) this.dados.delete(id); }
    this.stats.ms = performance.now() - t0;
  }
  _iniciar(b) { const ts = performance.now(); const E = entradaQuintal(this.W, b); this.job = { b, it: gerarQuintalGen(E), ms: performance.now() - ts }; }
  _pronto(b, Q, ms) { this.stats.quintais++; this.stats.msQ += ms; this.stats.msQMax = Math.max(this.stats.msQMax, ms); this.dados.set(b.id, Q); this.dirty = true; }
  quintalDe(bid) { if (!this.dados.has(bid)) { const b = this.W.buildings[bid]; const it = gerarQuintalGen(entradaQuintal(this.W, b)); let r; do r = it.next(); while (!r.done); this._pronto(b, r.value, 0); } return this.dados.get(bid); }

  _selecionar(px, pz) {
    const I = this.I, L = this.L, out = []; let nP = 0, nM = 0; this.dirty = false;
    for (const it of I.perto || []) { const Q = this.dados.get(it.b.id); if (!Q || Q.vazio) continue; const d = dLote(Q, px, pz); if (d > RM[L]) continue; out.push({ b: it.b, Q, d }); }
    out.sort((a, b) => a.d - b.d);
    const sel = []; for (const u of out) { let nivel = null; if (u.d <= RP[L] && nP < MAXP[L]) { nivel = 'P'; nP++; } else if (nM < MAXM[L]) { nivel = 'M'; nM++; } if (!nivel) continue; u.nivel = nivel; u.ch = u.b.id + ':' + nivel + ':' + (this.quebrado.get(u.b.id)?.size || 0); sel.push(u); }
    const chave = sel.map(u => u.ch).join(',');
    if (chave !== this.chave) { this.chave = chave; this.alvo = sel; }
  }
  *_montar(u) {
    const { Q, nivel } = u, q = this.quebrado.get(u.b.id), lista = [];
    const chao = malhaChao(Q, nivel); yield;
    for (const it of Q.itens) { if (!noNivel(it, nivel) || (q && q.has(it.k))) continue; const pc = pecaQ(it, nivel); if (pc) lista.push([it, pc]); if (lista.length % 3 === 0) yield; }
    let n = chao.n; for (const [, pc] of lista) n += pc.vertices;
    const B = bufQ(n); quantizar(chao, B, 0); let off = chao.n, k = 0; // D0: buffers compactos (vertq.js)
    for (const [it, pc] of lista) { off = copiarPecaQ(pc, B, off, { x: it.x, y: it.y, z: it.z, ry: it.ry }); if (++k % 3 === 0) yield; }
    return B;
  }
  _compor(alvo) {
    const ts = performance.now(), N = this.cap; let n = 0; const usadas = [], fora = [];
    const sel = []; for (const u of alvo) { const B = this.bufs.get(u.ch); if (!B) continue; if (n + B.n > N) { fora.push(u.ch); continue; } sel.push(B); n += B.n; usadas.push(u); }
    crescer(THREE, this, n); n = 0;
    for (const B of sel) { this.aPos.array.set(B.pos, n * 3); this.aNor.array.set(B.nor, n * 3); this.aUv.array.set(B.uv, n * 2); this.aCor.array.set(B.cor, n * 3); n += B.n; }
    this.mesh.geometry.setDrawRange(0, n);
    for (const [a, k] of [[this.aPos, 3], [this.aNor, 3], [this.aUv, 2], [this.aCor, 3]]) { a.clearUpdateRanges(); if (n) a.addUpdateRange(0, n * k); a.needsUpdate = true; }
    this.mesh.visible = n > 0 || this._aquecer > 0;
    this.alvoAtual = alvo; this.desenho = usadas; this.stats.descartes = fora.length; if (fora.length) { this.stats.descartesTotal = (this.stats.descartesTotal || 0) + fora.length; this.stats.descartadas = fora.slice(0, 8); } this.stats.unidades = usadas.length; this.stats.tri = n / 3; this.stats.vertices = n; this.stats.recomposicoes++;
    this.stats.composMs = performance.now() - ts; this.stats.composMax = Math.max(this.stats.composMax || 0, this.stats.composMs);
    const vivo = new Set(alvo.map(u => u.ch)); if (this.bufs.size > alvo.length + 6) for (const k of [...this.bufs.keys()]) if (!vivo.has(k)) { this.bufs.delete(k); if (this.bufs.size <= alvo.length + 3) break; }
  }

  // ---------------------------------------------------------------- colisores (lote a ≤ 10 m; removidos a > 16 m; teto 40)
  _colisores(px, pz) {
    let novos = 0; const perto = new Set();
    for (const it of this.I.perto || []) { const id = it.b.id, Q = this.dados.get(id); if (!Q || Q.vazio) continue; const d = dLote(Q, px, pz);
      if (d > R_COL_FORA) continue; perto.add(id); let mp = this.cols.get(id);
      if (d > R_COL) continue; if (!mp) this.cols.set(id, mp = new Map());
      const q = this.quebrado.get(id);
      for (const t of Q.itens) { if (q && q.has(t.k)) continue;
        let sn = this._snC.get(t); if (sn === undefined) { const pc = pecaQ(t, 'P'); this._snC.set(t, sn = t.col === 'nao' || pc.colide === 'nao' ? (sensorNao(pc) ? 1 : 0) : -1); } // cache fora do item (QT1 compara o quintal do jogo com o de fora)
        if (sn >= 0) { if (sn) this._nao(id, t); continue; } // caixa leve, sem Rapier
        if (mp.has(t.k)) continue; if (novos >= COL_Q || this.nCols >= MAX_COL) break; const l = this._criar(id, t); mp.set(t.k, l); novos += l.length; } }
    for (const id of [...this.cols.keys()]) if (!perto.has(id)) this._tirar(id);
    this.stats.colisores = this.nCols;
  }
  _criar(bid, t) {
    const W = this.W, I = this.I, pc = pecaQ(t, 'P'), own = { type: t.tipo === 'muro_divisa' ? 'muroq' : 'quintal', ref: { b: bid, k: t.k } }, list = [];
    for (const c of colisoresNoMundo(pc, { x: t.x, y: t.y, z: t.z, ry: t.ry })) {
      let d = W.R.ColliderDesc.cuboid(Math.max(0.02, c.hx), Math.max(0.02, c.hy), Math.max(0.02, c.hz)).setTranslation(c.x, c.y, c.z).setRotation(yaw(c.ry)).setFriction(0.7);
      if (pc.colide === 'sensor') d = d.setSensor(true); else I._desencaixar(c.x, c.y, c.z, c.hx, c.hy, c.hz, Math.cos(c.ry), Math.sin(c.ry));
      const col = W.rw.createCollider(d, I._corpo()); W.owner.set(col.handle, own); list.push(col); this.nCols++; }
    return list;
  }
  _nao(bid, t) { let nb = this.naoBox.get(bid); if (nb && nb.has(t.k)) return; if (!nb) this.naoBox.set(bid, nb = new Map()); nb.set(t.k, caixaNao(pecaQ(t, 'P').caixa, t.x, t.y, t.z, t.ry)); }
  raioNao(o, f, maxT) { let best = null;
    for (const [bid, nb] of this.naoBox) for (const [k, b] of nb) { const t = raioCaixa(o, f, b, best ? best.t : maxT); if (t >= 0) best = { own: { type: 'quintal', ref: { b: bid, k } }, t }; }
    return best; }
  _tirarItem(bid, k) { this.naoBox.get(bid)?.delete(k); const mp = this.cols.get(bid); if (!mp) return; const L = mp.get(k); if (!L) return; for (const c of L) { this.W.owner.delete(c.handle); this.W.rw.removeCollider(c, true); this.nCols--; } mp.delete(k); }
  _tirar(bid) { this.naoBox.delete(bid); const mp = this.cols.get(bid); if (!mp) return; for (const k of [...mp.keys()]) this._tirarItem(bid, k); this.cols.delete(bid); }

  // ---------------------------------------------------------------- dano e quebra (memória por casa; não vai para o save)
  hit(own, dmg, point, dir, force) {
    const W = this.W, { b, k } = own.ref, Q = this.dados.get(b); if (!Q) return false; const t = Q.itens[k]; if (!t) return false;
    const pc = pecaQ(t, 'P'), hpM = this.hp.get(b) || this.hp.set(b, new Map()).get(b), hp = (hpM.has(k) ? hpM.get(k) : (pc.hp || 20)) - dmg; hpM.set(k, hp);
    W.fx.burst(point, 5, corMedia(pc).getHex(), 2, 0.15);
    if (hp > 0) return false;
    this.quebrar(b, k, dir, force, true); return true;
  }
  quebrar(bid, k, dir, force, destroco) {
    const W = this.W, Q = this.dados.get(bid); if (!Q) return; const t = Q.itens[k]; if (!t) return;
    const q = this.quebrado.get(bid) || this.quebrado.set(bid, new Set()).get(bid); if (q.has(k)) return; q.add(k); this.stats.quebrados++;
    this._tirarItem(bid, k);
    if (destroco) { const pc = pecaQ(t, 'P'), c = pc.caixa, co = Math.cos(t.ry), si = Math.sin(t.ry), mx = (c.x0 + c.x1) / 2, mz = (c.z0 + c.z1) / 2;
      _p.set(t.x + mx * co + mz * si, t.y + (c.y0 + c.y1) / 2, t.z - mx * si + mz * co); _q.setFromAxisAngle(UP, t.ry);
      if (pc.quebra === 'louca') W.audio.glass?.(_p); else W.audio.crumble?.(_p, t.tipo === 'muro_divisa' ? 0.8 : 0.5);
      W.fx.burst(_p, t.tipo === 'muro_divisa' ? 12 : 9, corMedia(pc).getHex(), 3, 0.25);
      const sx = Math.max(0.05, c.x1 - c.x0), sy = Math.max(0.05, c.y1 - c.y0), sz = Math.max(0.05, c.z1 - c.z0);
      if (sx * sy * sz > 0.004 && t.tipo !== 'muro_divisa' && W._quebraMovel) W._quebraMovel({ x: _p.x, y: _p.y, z: _p.z, q: _q.clone(), sx, sy, sz, pc, t, mat: materialMobilia(pc, t.tipo), dir: dir || null, force: force || 0 }); // destroco-v1
      else if (sx * sy * sz > 0.004) W._shatter(_p.x, _p.y, _p.z, _q.clone(), sx, sy, sz, corMedia(pc).clone(), t.tipo === 'muro_divisa', dir || null, force || 0, t.tipo === 'muro_divisa' ? 'alvenaria' : materialMobilia(pc, t.tipo));
      W._wakeNear?.(_p.x, _p.y, _p.z, Math.max(sx, sz) + 1); }
    this.dirty = true;
  }
  explode(pos, radius, power) {
    for (const [bid, Q] of this.dados) { if (Q.vazio || dLote(Q, pos.x, pos.z) > radius) continue; const q = this.quebrado.get(bid);
      for (const t of Q.itens) { if (q && q.has(t.k)) continue; const d = Math.hypot(t.x - pos.x, t.y + 0.4 - pos.y, t.z - pos.z); if (d > radius) continue;
        const k = 1 - d / radius, hpM = this.hp.get(bid) || this.hp.set(bid, new Map()).get(bid), pc = pecaQ(t, 'P'), hp = (hpM.has(t.k) ? hpM.get(t.k) : (pc.hp || 20)) - power * 1.6 * k; hpM.set(t.k, hp);
        if (hp <= 0) this.quebrar(bid, t.k, new THREE.Vector3(t.x - pos.x, t.y - pos.y + 1, t.z - pos.z).normalize(), 9 * k + 3, t.col !== 'nao' && k > 0.3 && !t.piso); } }
  }
  // laje caiu → a caixa d'água em cima cai; muro da frente caiu perto do portão → a folha cai
  _estrutura() {
    const W = this.W;
    for (const u of this.desenho || []) { const bid = u.b.id, Q = u.Q, q = this.quebrado.get(bid), b = W.buildings[bid];
      for (const t of Q.itens) { if (q && q.has(t.k)) continue;
        if (t.laje !== undefined && W.chunks[t.laje] && !W.chunks[t.laje].alive) this.quebrar(bid, t.k, null, 0, true);
        else if (t.portao && (b.muro || []).some(ch => !ch.alive && Math.hypot(ch.x - t.x, ch.z - t.z) < 2.2)) this.quebrar(bid, t.k, null, 0, true); } }
  }
}
