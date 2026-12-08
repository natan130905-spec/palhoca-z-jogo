// Etapa 5 — gerente dos interiores (PLANO §4–5): gera as plantas perto do jogador (por raio, em fatias de tempo, determinístico
// pelo id do prédio), desenha divisórias/escadas/forro em 3 malhas instanciadas com o material das casas (nenhum programa novo,
// nada recompila), cria/remove colisores por raio, quebra divisórias (hp) e abre o vão da escada na laje (A2).
// A estrutura das casas, as mesas e o loot não mudam: as plantas são uma camada separada (fora de b.cell.chunks).
import * as THREE from 'three';
import { descrever, gerarPlantaGen, paraMundo, ESP } from './planta.js';
import { COLLIDERS } from '../houses.js';
import { Mobilia } from './mobilia_jogo.js';
import { Detalhe } from './detalhe_jogo.js';
import { Quintais } from './quintal_jogo.js';

const R_PLANTA = [28, 40, 40], R_COL = 12, R_COL_FORA = 20, R_LIBERA = 90;   // m (borda do contorno), PLANO §10.3
const R_DESENHO = [20, 28, 34], MAX_CASAS = [5, 8, 12];               // PLANO §4.1 (interior M)
// QA final: no Leve as plantas (dados) só até 28 m (antes 40 m; o desenho vai até 20 m) — menos memória e CPU no Redmi (QA2: +35 MB no fim)
const MAX_COL = 150, COL_POR_QUADRO = 40;
const HP_DIV = 45;
const COR_DIV = new THREE.Color(0.93, 0.92, 0.89), COR_GUARDA = new THREE.Color(0.86, 0.84, 0.8), COR_CORRIMAO = new THREE.Color(0.22, 0.2, 0.19);
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _mb = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
const yaw = (a) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });

export class Interiores {
  constructor(W) {
    this.W = W; this.Q = W.Q;
    this.plantas = new Map();      // id do prédio → planta (dados)
    this.estado = new Map();       // id → { hp: Map(chave → hp), quebrado: Set(chave), removido } (memória da quebra)
    this.cols = new Map();         // id → [colisores]
    this.nCols = 0; this.job = null; this.fila = []; this.desenho = []; this._chave = ''; this.dirty = false;
    this._t = 0; this._px = 1e9; this._pz = 1e9; this._chk = 0;
    this.stats = { plantas: 0, geradas: 0, msGeracao: 0, msMax: 0, desenhadas: 0, colisores: 0, sincronas: 0, vaos: 0, quebradas: 0 };
    const T = W.T, mat = W.mats.house, sh = this.Q.level >= 1;
    const mk = (geo, cap, nome) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.setColorAt(0, COR_DIV); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.castShadow = false; m.receiveShadow = sh; m.name = nome; m.visible = false; W.scene.add(m); return m; };
    this.mLiso = mk(T.plain, 900, 'int_liso');      // divisórias lisas, guarda-corpos, corrimãos
    this.mPorta = mk(T.door, 200, 'int_porta');     // divisórias com porta (vão + batente)
    this.mLaje = mk(T.slab, 900, 'int_laje');       // degraus, patamar, forro dos prédios altos
    this.mob = new Mobilia(this);                    // mobília dos cômodos (1 malha fundida, atlas de interior)
    this.det = new Detalhe(this);                    // detalhe 3D: piso em peças, reboco com buracos, fachada e quinas (1 malha fundida)
    this.qt = new Quintais(this);                    // quintais: chão, calçada, muro de divisa, portão e objetos (1 malha fundida, material da mobília)
  }

  // D0: resumo para o DIAG e os testes — casas/quintais/grupos que não couberam na malha fundida (agora e desde a abertura) e uso das malhas
  resumoMemoria() { const L = [this.mob, this.det, this.qt], st = (s) => s.stats;
    return { descartes: L.reduce((a, s) => a + (st(s).descartes || 0), 0), descartesTotal: L.reduce((a, s) => a + (st(s).descartesTotal || 0), 0),
      vertices: L.map(s => st(s).vertices || 0), alocado: L.map(s => s.capAtual || s.cap), cap: L.map(s => s.cap), plantas: this.plantas.size, mobilias: this.mob.dados.size }; }

  // ---------------------------------------------------------------- por quadro (depois das mesas)
  tick(px, pz, frameMs) {
    const t0 = performance.now(), W = this.W;
    const budget = Math.min(this.Q.level === 0 ? 1.0 : 1.5, Math.max(0.6, (frameMs || 16) * 0.08)); // plantas + mobília juntas (PLANO §4.2: Leve ≤ 1 ms)
    this._t += Math.min(0.1, (frameMs || 16) / 1000);
    if (this._t > 0.3 || Math.hypot(px - this._px, pz - this._pz) > 3) { this._t = 0; this._px = px; this._pz = pz; this._lista(px, pz); }
    // regra dura: prédio a ≤ 8 m sem planta termina agora (registra o custo)
    for (const it of this.perto || []) if (it.d <= 8 && !this.plantas.has(it.b.id)) { const ts = performance.now(); this._gerarJa(it.b); this.stats.sincronas++; this.stats.msSincMax = Math.max(this.stats.msSincMax || 0, performance.now() - ts); }
    // geração em fatias
    const end = t0 + budget;
    while (performance.now() < end) {
      if (!this.job) { let it; while ((it = this.fila.shift()) && this.plantas.has(it.b.id)); if (!it) break; this._iniciar(it.b); if (!this.job) continue; }
      const J = this.job, ts = performance.now(); let r;
      do r = J.it.next(); while (!r.done && performance.now() < end);
      J.ms += performance.now() - ts; this.stats.fatiaMax = Math.max(this.stats.fatiaMax || 0, performance.now() - ts);
      if (r.done) { this.job = null; this._pronta(J.b, r.value, J.ms); }
    }
    this._colisores();
    if (++this._chk % 30 === 0) this._estrutura();
    this._desenho(px, pz);
    this.mob.tick(px, pz, end);
    this.det.tick(px, pz, end);
    this.qt.tick(px, pz, end);
    this.stats.ms = performance.now() - t0;
  }

  _dist(b, x, z) { const [x0, x1, z0, z1] = b.bb; return Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1)); }
  _lista(px, pz) {
    const W = this.W, c0 = W.cellNear(px, pz), out = [];
    for (let dz = -2; dz <= 2; dz++) for (let dx = -2; dx <= 2; dx++) {
      const X = c0.cx + dx, Z = c0.cz + dz; if (X < 0 || Z < 0 || X >= W.NX || Z >= W.NZ) continue;
      for (const b of W.cells[Z * W.NX + X].blds) { const d = this._dist(b, px, pz); if (d <= R_LIBERA) out.push({ b, d }); }
    }
    out.sort((a, b) => a.d - b.d);
    this.perto = out; this._listaN = (this._listaN || 0) + 1;
    this.fila = out.filter(it => it.d <= R_PLANTA[this.Q.level] && !this.plantas.has(it.b.id));
    // libera longe (a planta é refeita igual quando voltar; a quebra fica em this.estado)
    if (this.plantas.size > (this.Q.level === 0 ? 60 : 140)) { const keep = new Set(out.map(it => it.b.id)); for (const id of [...this.plantas.keys()]) if (!keep.has(id) && !this.cols.has(id)) this.plantas.delete(id); }
  }
  _iniciar(b) {
    if (!b.tblReady) this.W._genTables(b); // a planta é desenhada em volta das mesas (âncoras)
    const d = descrever(this.W, b);
    this.job = { b, it: gerarPlantaGen(d), ms: 0 };
  }
  _gerarJa(b) {
    const J = this.job && this.job.b === b ? this.job : (this._iniciar(b), this.job);
    const ts = performance.now(); let r; do r = J.it.next(); while (!r.done);
    this.job = null; this._pronta(b, r.value, J.ms + performance.now() - ts);
  }
  _pronta(b, P, ms) {
    this.plantas.set(b.id, P); this.stats.geradas++; this.stats.msGeracao += ms; this.stats.msMax = Math.max(this.stats.msMax, ms);
    P.ms = ms;
    // A2: vão da escada na laje (peça marcada como já destruída, sem destroço; o carregador de setores ignora peça morta)
    for (const e of P.escadas) { const ch = this.W.chunks[e.laje]; if (ch && ch.alive) { this.W.abrirVaoEscada(ch); this.stats.vaos++; } }
    // laje de apoio de cada divisória dos andares de cima (se todas caírem, a divisória cai junto)
    for (const a of P.andares) if (a.f > 0) for (const w of a.divisorias) for (const sg of w.segs) {
      const m = (sg.a0 + sg.a1) / 2, [x, z] = paraMundo(P.eixo, w.o === 'T' ? m : w.c, w.o === 'T' ? w.c : m);
      sg.lajes = b.slabs.filter(s => s.f === a.f && Math.abs((x - s.x) * P.eixo.ux + (z - s.z) * P.eixo.uz) <= s.sx / 2 + 0.05 && Math.abs((x - s.x) * P.eixo.vx + (z - s.z) * P.eixo.vz) <= s.sz / 2 + 0.05).map(s => s.id);
    }
    this._recortarDiv(b, P);
    if (!this.estado.has(b.id)) this.estado.set(b.id, { hp: new Map(), quebrado: new Set(), removido: false });
    this.stats.plantas = this.plantas.size; this.dirty = true;
  }
  // Correção da prévia (bug 5): divisória que passa do contorno do prédio (planta aberta em L, parede antiga encostando) é encurtada
  // no desenho e no colisor até as pontas ficarem dentro (a planta e a mobília não mudam: só sg.c0/c1 = trecho desenhado).
  _recortarDiv(b, P) {
    const poly = b.poly, pip = (x, z) => { let c = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const a = poly[i], q = poly[j]; if ((a[1] > z) !== (q[1] > z) && x < (q[0] - a[0]) * (z - a[1]) / (q[1] - a[1]) + a[0]) c = !c; } return c; };
    const ptW = (w, m) => paraMundo(P.eixo, w.o === 'T' ? m : w.c, w.o === 'T' ? w.c : m);
    for (const a of P.andares) for (const w of a.divisorias) for (const sg of w.segs) {
      let c0 = sg.a0, c1 = sg.a1;
      while (c1 - c0 > 0.3 && !pip(...ptW(w, c0))) c0 += 0.05;
      while (c1 - c0 > 0.3 && !pip(...ptW(w, c1))) c1 -= 0.05;
      if (c0 !== sg.a0 || c1 !== sg.a1) { sg.c0 = c0; sg.c1 = c1; if (c1 - c0 <= 0.3) sg.fora = true; this.stats.divRecortadas = (this.stats.divRecortadas || 0) + 1; }
    }
  }
  // geração completa e imediata (testes, ferramentas)
  plantaDe(bid) { const b = this.W.buildings[bid]; if (!this.plantas.has(bid)) this._gerarJa(b); return this.plantas.get(bid); }

  // ---------------------------------------------------------------- colisores (≤ 12 m; removidos > 20 m)
  _colisores() {
    if (!this.perto) return;
    let novos = 0;
    for (const it of this.perto) {
      const id = it.b.id, has = this.cols.has(id);
      if (has && it.d > R_COL_FORA) this._tirarCols(id);
      else if (!has && it.d <= R_COL && this.plantas.has(id) && novos < COL_POR_QUADRO && this.nCols < MAX_COL) novos += this._porCols(it.b);
    }
    for (const id of [...this.cols.keys()]) if (!this.perto.some(it => it.b.id === id)) this._tirarCols(id); // saiu da lista (teleporte)
    this.stats.colisores = this.nCols;
  }
  _corpo() { const W = this.W; if (!W.staticBody) W.staticBody = W.rw.createRigidBody(W.R.RigidBodyDesc.fixed()); return W.staticBody; }
  _cuboid(list, hx, hy, hz, x, y, z, q, own) {
    const W = this.W, c = W.rw.createCollider(W.R.ColliderDesc.cuboid(Math.max(0.01, hx), Math.max(0.01, hy), Math.max(0.01, hz)).setTranslation(x, y, z).setRotation(q).setFriction(0.7), this._corpo());
    W.owner.set(c.handle, own); list.push(c); this.nCols++; return c;
  }
  _porCols(b) {
    const P = this.plantas.get(b.id), E = this.estado.get(b.id), list = [];
    this.cols.set(b.id, list);
    if (!P || E.removido) return 0;
    for (const a of P.andares) for (const w of a.divisorias) for (const sg of w.segs) if (!sg.fora && !E.quebrado.has(w.id + ':' + sg.k)) this._colsSeg(b, P, w, sg, list);
    for (const e of P.escadas) this._colsEscada(b, P, e, list);
    return list.length;
  }
  _segXf(P, w, sg) { // centro (mundo), giro e tamanho de um trecho
    const a0 = sg.c0 ?? sg.a0, a1 = sg.c1 ?? sg.a1, m = (a0 + a1) / 2, L = a1 - a0, H = w.y1 - w.y0;
    const [x, z] = paraMundo(P.eixo, w.o === 'T' ? m : w.c, w.o === 'T' ? w.c : m);
    return { x, y: (w.y0 + w.y1) / 2, z, ry: P.eixo.ry + (w.o === 'T' ? 0 : Math.PI / 2), L, H };
  }
  _colsSeg(b, P, w, sg, list) {
    const X = this._segXf(P, w, sg), q = yaw(X.ry), own = { type: 'divisoria', ref: { b: b.id, w, sg } };
    sg.cols = [];
    const boxes = sg.t === 'porta' ? COLLIDERS.door : [[0, 0, 0, 0.5, 0.5, 0.5]];
    const c = Math.cos(X.ry), s = Math.sin(X.ry);
    for (const bx of boxes) { const lx = bx[0] * X.L, ly = bx[1] * X.H;
      this._desencaixar(X.x + lx * c, X.y + ly, X.z - lx * s, bx[3] * X.L, bx[4] * X.H, bx[5] * ESP, c, s);
      sg.cols.push(this._cuboid(list, bx[3] * X.L, bx[4] * X.H, bx[5] * ESP, X.x + lx * c, X.y + ly, X.z - lx * s, q, own)); }
  }
  // colisor novo nascendo em cima do jogador (carregou o save parado onde havia um trecho quebrado — a quebra não vai para o save —,
  // nasceu/teleportou dentro de casa): empurra o jogador para o lado em que ele já está, para fora da caixa (senão fica preso).
  _desencaixar(cx, cy, cz, hx, hy, hz, c, s) {
    const P = this.W.game && this.W.game.player; if (!P || !P.body) return;
    const t = P.body.translation(), dx = t.x - cx, dz = t.z - cz, lx = dx * c - dz * s, lz = dx * s + dz * c, RJ = 0.33;
    if (Math.abs(lx) >= hx + RJ || Math.abs(lz) >= hz + RJ || Math.abs(t.y - cy) >= hy + 0.83) return;
    const k = (lz >= 0 ? 1 : -1) * (hz + RJ + 0.03) - lz, n = { x: t.x + k * s, y: t.y, z: t.z + k * c };
    P.body.setTranslation(n, true); P.body.setNextKinematicTranslation(n); if (P.pos) P.pos.set(n.x, P.pos.y, n.z);
    this.stats.desencaixes = (this.stats.desencaixes || 0) + 1;
  }
  _colsEscada(b, P, e, list) {
    const E = P.eixo, own = { type: 'escada', ref: { b: b.id, e } }, qy = yaw(E.ry);
    const box = (r, y0, y1) => { const [x, z] = paraMundo(E, (r[0] + r[1]) / 2, (r[2] + r[3]) / 2); this._cuboid(list, (r[1] - r[0]) / 2, (y1 - y0) / 2, (r[3] - r[2]) / 2, x, (y0 + y1) / 2, z, qy, own); };
    for (const k of e.g.blocos) box(k.r, k.guarda ? e.e.base : k.y0, k.y1);
    for (const r of e.guardas || []) box(r, e.yCima, e.yCima + 1.0);
    for (const rp of e.g.rampas) { const q = this._qRampa(E, rp), [x, z] = paraMundo(E, rp.c[0], rp.c[1]); this._cuboid(list, rp.meia[0], rp.meia[1], rp.meia[2], x, rp.c[2], z, q, own); }
  }
  _qRampa(E, rp) { // base: x = subida da rampa, y = normal, z = lateral
    const dx = rp.dir[0] * E.ux + rp.dir[1] * E.vx, dz = rp.dir[0] * E.uz + rp.dir[1] * E.vz, c = Math.cos(rp.ang), s = Math.sin(rp.ang);
    _x.set(dx * c, s, dz * c); _y.set(-dx * s, c, -dz * s); _z.crossVectors(_x, _y);
    _q.setFromRotationMatrix(_mb.makeBasis(_x, _y, _z)); return { x: _q.x, y: _q.y, z: _q.z, w: _q.w };
  }
  _tirarCols(id) {
    const list = this.cols.get(id); if (!list) return;
    const W = this.W; for (const c of list) { W.owner.delete(c.handle); W.rw.removeCollider(c, false); this.nCols--; }
    this.cols.delete(id);
    const P = this.plantas.get(id); if (P) for (const a of P.andares) for (const w of a.divisorias) for (const sg of w.segs) sg.cols = null;
  }

  // ---------------------------------------------------------------- desenho (casas a ≤ R_DESENHO, no máximo MAX_CASAS)
  _desenho(px, pz) {
    if (!this.perto) return;
    const L = this.Q.level, sel = [];
    for (const it of this.perto) { if (it.d > R_DESENHO[L] || sel.length >= MAX_CASAS[L]) break; const P = this.plantas.get(it.b.id); if (P && !this.estado.get(it.b.id).removido) sel.push(it.b.id); }
    const chave = sel.join(',');
    if (chave === this._chave && !this.dirty) return;
    this._chave = chave; this.dirty = false; this.desenho = sel; this._montar(sel);
  }
  _montar(sel) {
    const ml = this.mLiso, mp = this.mPorta, mj = this.mLaje; let nl = 0, np = 0, nj = 0;
    const put = (m, n, x, y, z, ry, sx, sy, sz, col) => { if (n >= m.instanceMatrix.count) return n;
      m.setMatrixAt(n, _m.compose(_p.set(x, y, z), _q.setFromAxisAngle(UP, ry), _s.set(sx, sy, sz))); m.setColorAt(n, col); return n + 1; };
    for (const id of sel) {
      const P = this.plantas.get(id), E = this.estado.get(id), eixo = P.eixo;
      for (const a of P.andares) for (const w of a.divisorias) for (const sg of w.segs) {
        if (sg.fora || E.quebrado.has(w.id + ':' + sg.k)) continue;
        const X = this._segXf(P, w, sg);
        if (sg.t === 'porta') np = put(mp, np, X.x, X.y, X.z, X.ry, X.L, X.H, ESP, COR_DIV); else nl = put(ml, nl, X.x, X.y, X.z, X.ry, X.L, X.H, ESP, COR_DIV);
      }
      for (const e of P.escadas) {
        const rect = (m, n, r, y0, y1, col) => { const [x, z] = paraMundo(eixo, (r[0] + r[1]) / 2, (r[2] + r[3]) / 2); return put(m, n, x, (y0 + y1) / 2, z, eixo.ry, r[1] - r[0], y1 - y0, r[3] - r[2], col); };
        for (const dg of e.g.degraus) nj = rect(mj, nj, dg.r, dg.y0, dg.y1, COR_DIV);
        for (const k of e.g.blocos) if (k.guarda) nl = rect(ml, nl, k.r, e.e.base, k.y1, COR_GUARDA);
        for (const r of e.guardas || []) nl = rect(ml, nl, r, e.yCima, e.yCima + 1.0, COR_GUARDA);
        for (const c of e.g.corrimaos) { // barra inclinada
          const [x0, z0] = paraMundo(eixo, c.p0[0], c.p0[1]), [x1, z1] = paraMundo(eixo, c.p1[0], c.p1[1]);
          _v.set(x1 - x0, c.p1[2] - c.p0[2], z1 - z0); const len = _v.length(); _v.normalize();
          if (nl < ml.instanceMatrix.count) { _q.setFromUnitVectors(_x.set(1, 0, 0), _v);
            ml.setMatrixAt(nl, _m.compose(_p.set((x0 + x1) / 2, (c.p0[2] + c.p1[2]) / 2, (z0 + z1) / 2), _q, _s.set(len, 0.05, 0.05))); ml.setColorAt(nl, COR_CORRIMAO); nl++; }
        }
      }
      if (P.forro) { const b = this.W.buildings[id]; for (const f of b.floorTiles) if (mj.instanceMatrix.count > nj) { mj.setMatrixAt(nj, _m.compose(_p.set(f.x, P.forro.y, f.z), f.q, _s.set(f.sx + 0.02, 0.1, f.sz + 0.02))); mj.setColorAt(nj, COR_DIV); nj++; } }
    }
    for (const [m, n] of [[ml, nl], [mp, np], [mj, nj]]) {
      m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true;
      if (n) m.computeBoundingSphere();
    }
    this.stats.desenhadas = sel.length; this.stats.instancias = nl + np + nj;
  }

  // ---------------------------------------------------------------- dano e quebra
  // golpe/tiro do jogador nas peças sem colisão (mobília e quintal 'nao' não chatas; caixas leves fora do Rapier)
  raioNao(o, f, maxT) { const a = this.mob.raioNao(o, f, maxT), b = this.qt.raioNao(o, f, a ? a.t : maxT); return b || a; }
  hit(own, dmg, point, dir, force) {
    const W = this.W;
    if (own.type === 'escada') { W.fx.burst(point, 5, 0xcfc8b8, 2, 0.15); return false; } // indestrutível nesta etapa
    if (own.type === 'movel') return this.mob.hit(own, dmg, point, dir, force);
    if (own.type === 'quintal' || own.type === 'muroq') return this.qt.hit(own, dmg, point, dir, force);
    const { b, w, sg } = own.ref, E = this.estado.get(b); if (!E) return false;
    const key = w.id + ':' + sg.k; if (E.quebrado.has(key)) return false;
    const hp = (E.hp.has(key) ? E.hp.get(key) : HP_DIV) - dmg; E.hp.set(key, hp);
    W.fx.burst(point, 6, 0xd8d4c8, 3, 0.18);
    if (hp > 0) return false;
    this._quebrar(b, w, sg, dir, force);
    return true;
  }
  _quebrar(bid, w, sg, dir, force) {
    const W = this.W, E = this.estado.get(bid), P = this.plantas.get(bid), key = w.id + ':' + sg.k;
    if (E.quebrado.has(key)) return; E.quebrado.add(key); this.stats.quebradas++;
    const list = this.cols.get(bid);
    if (sg.cols) { for (const c of sg.cols) { W.owner.delete(c.handle); W.rw.removeCollider(c, true); this.nCols--; if (list) { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); } } sg.cols = null; }
    if (P) { const X = this._segXf(P, w, sg), q = new THREE.Quaternion().setFromAxisAngle(UP, X.ry);
      W._wakeNear(X.x, X.y, X.z, X.L * 0.6 + 1);
      _p.set(X.x, X.y, X.z); W.audio.crumble?.(_p, 0.8); W.fx.burst(_p, 12, 0xd8d4c8, 4, 0.3);
      W._shatter(X.x, X.y, X.z, q, X.L, X.H, ESP, COR_DIV.clone(), true, dir || null, force || 0, 'alvenaria'); }
    this.mob.onDivisoria(bid, w, sg); // quadro/armário pendurado no trecho cai junto
    this.det.verificar();             // o reboco do trecho some junto
    this.dirty = true;
  }
  explode(pos, radius, power) {
    this.mob.explode(pos, radius, power);
    this.qt.explode(pos, radius, power);
    for (const id of this.desenho.concat([...this.cols.keys()])) {
      const P = this.plantas.get(id), E = this.estado.get(id); if (!P || !E) continue;
      for (const a of P.andares) for (const w of a.divisorias) for (const sg of w.segs) {
        const key = w.id + ':' + sg.k; if (sg.fora || E.quebrado.has(key)) continue;
        const X = this._segXf(P, w, sg), d = Math.hypot(X.x - pos.x, X.y - pos.y, X.z - pos.z) - X.L / 2; if (d > radius) continue;
        const k = 1 - Math.max(0, d) / radius, hp = (E.hp.has(key) ? E.hp.get(key) : HP_DIV) - power * 1.6 * k; E.hp.set(key, hp);
        if (hp <= 0) this._quebrar(id, w, sg, _v.set(X.x - pos.x, X.y - pos.y + 1, X.z - pos.z).normalize().clone(), 9 * k + 3);
      }
    }
  }
  // estrutura: prédio desabado (≥ 50% das peças mortas) perde o interior; divisória de andar de cima sem laje cai
  _estrutura() {
    const W = this.W;
    for (const id of new Set(this.desenho.concat([...this.cols.keys()]))) {
      const P = this.plantas.get(id), E = this.estado.get(id), b = W.buildings[id]; if (!P || !E || E.removido) continue;
      const tot = b._chs ? b._chs.length : 0;
      if (tot && b.alive < tot * 0.5) { E.removido = true; this._tirarCols(id); this.dirty = true; continue; }
      for (const a of P.andares) if (a.f > 0) for (const w of a.divisorias) for (const sg of w.segs)
        if (sg.lajes && sg.lajes.length && !E.quebrado.has(w.id + ':' + sg.k) && sg.lajes.every(sid => !W.chunks[sid].alive || W.chunks[sid].poco)) this._quebrar(id, w, sg, null, 0);
    }
  }
}
