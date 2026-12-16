// destroco-v1 — DESTROÇO DE MÓVEIS E ELETRODOMÉSTICOS (geladeira, fogão, armário, sofá, bicicleta do quintal…).
// Bug (relato do usuário, v31): "quando eu quebro uma geladeira, um fogão, ele vira um pedaço de parede reta branca e cria parede
// invisível do lado". Causa (medida em test/destroco/destroco_movel.js): o móvel de metal ia para World._shatter → _peca('metal') →
// pool 'chapa' com a escala z = profundidade × 8 (feita para a espessura de uma porta de 5 cm). Geladeira de 0,66 m de fundo → escala
// z 5,3 → colisor dinâmico de 0,65 × 0,85 × 5,3 m (a chapa desenhada ocupa ~1/10 disso); ao dormir ele virava corpo FIXO e, fundido no
// entulho, deixava um colisor ESTÁTICO do mesmo tamanho sem malha (até 24 no Leve). A cor era a média única do móvel (branco).
// Correção (só para móveis; paredes, casas, portas e praça seguem no World._shatter de sempre):
// - vários pedaços de tamanhos variados com a FORMA do material (chapa dobrada para metal, tábua para madeira, lasca para plástico e
//   louça), na cor das partes do próprio móvel (paleta por área: cor do vértice × cor média da textura do atlas de interior);
// - colisor = caixa da malha desenhada (bbox da geometria do pool × escala × 0,9): nunca maior que o visual;
// - corpos dinâmicos leves (densidade 200), baixos depois de assentar (chapa 3–5 cm, lasca ≤ 0,3 m): o jogador sobe por cima (autostep
//   0,55 m) ou empurra (o controlador aplica impulso em corpo dinâmico); NUNCA viram corpo fixo nem colisor de entulho;
// - parado e com o jogador a > 3 m (ou velho/longe): vai para a malha única de entulho SEM colisor; teto de corpos por qualidade.
import * as THREE from 'three';
import { REG as REG_INT, gerarPeca } from './kit_moveis.js';
import { LIM } from './destrocos.js';

export const LIM_MOVEL = {
  corpos: [12, 24, 36],       // corpos de destroço de móvel ao mesmo tempo (o mais velho vira entulho sem colisor)
  porQuebra: [6, 8, 10],      // corpos por móvel quebrado (o resto sai "leve", sem Rapier)
  retalhos: [6, 10, 14],      // pedacinhos leves (sem Rapier) por móvel
  assenta: 4,                 // s parado antes de virar entulho (se o jogador estiver a > LONGE)
  longe: 3,                   // m
  velho: 14,                  // s: corpo que não dorme vira leve (cai e vira entulho) se o jogador estiver longe
  pisa: 0.45,                 // s encostado e andando contra o pedaço: ele é pisado (vira entulho sem colisor)
};
const DENS = 200;
const ATLAS = 2048;

// cor média (sRGB) de cada região do atlas de interior (medida nas folhas tex/int/*.webp; ver destroco-v1 no PROJECT_STATE)
const COR_TEX = { madeira: '#b88b5d', madeira_esc: '#5e3c24', melamina: '#e1ded6', tecido: '#dadada', estofado: '#d0d0d0', metal: '#c2c2c2',
  pintado: '#d9d7d5', liso: '#e8e9e4', tijolo: '#a6673f', cimento: '#c2c1c1', terracota: '#ad613d', folha: '#46762f', borracha: '#30302f',
  papelao: '#aa885d', colchao: '#aab9ca', miudos: '#89847d', tela: '#181c21', tela_tubo: '#3b463f', livros: '#8a8177', grade: '#333433',
  fogao: '#989a96', painel: '#cfd0d4', espelho: '#aeb7be', relogio: '#e7e4da', correio: '#a3a6a4', teclado: '#868685', rotulo: '#b05931',
  jornal: '#b1aca0', lousa: '#2a4437', inox_porta: '#acb1b1', estampa: '#b39d9f', bebidas: '#735e46' };
const texLin = {}; for (const [k, h] of Object.entries(COR_TEX)) texLin[k] = new THREE.Color(h); // THREE.Color(hex) já converte sRGB → linear
const REGS = Object.entries(REG_INT);
function regiaoDe(u, v) {
  const x = u * ATLAS, y = (1 - v) * ATLAS;
  for (const [n, r] of REGS) if (x >= r[0] && x <= r[0] + r[2] && y >= r[1] && y <= r[1] + r[3]) {
    if (r[2] === 256 && r[0] >= 1024 && r[1] < 1024) continue; // quadros: preferir região menor se houver (não há sobreposição real)
    return n;
  }
  return null;
}
function corTex(nome) {
  if (!nome) return null; if (texLin[nome]) return texLin[nome];
  if (nome.startsWith('quadro')) return texLin.livros; if (/^(tapete|colcha|cortina|sofa|cartaz)/.test(nome)) return texLin.estofado;
  return null; // célula de modelo do Meshy: sem média confiável (a peça usa a versão procedural)
}

// paleta por área: até 3 cores { c (final = vértice × textura), cv (só vértice), reg, w (fração da área) }
export function paletaMovel(pc, t) {
  if (pc._pal) return pc._pal;
  let fonte = pc;
  if (pc.meshy && t) { try { const m = gerarPeca(t.tipo, t.v || 0, 'M', t.o || {}); if (m && !m.meshy) fonte = m; } catch (e) { /* fica a P */ } }
  if (fonte !== pc && fonte._pal) return (pc._pal = fonte._pal);
  const P = fonte.pos, C = fonte.cor, U = fonte.uv, n = fonte.vertices, bins = new Map(); let tot = 0;
  for (let i = 0; i + 2 < n; i += 3) {
    const a = i * 3, b = a + 3, c = a + 6;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    const area = 0.5 * Math.hypot(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx); if (!(area > 0)) continue;
    const uc = (U[i * 2] + U[i * 2 + 2] + U[i * 2 + 4]) / 3, vc = (U[i * 2 + 1] + U[i * 2 + 3] + U[i * 2 + 5]) / 3, reg = regiaoDe(uc, vc), tx = corTex(reg);
    const vr = (C[a] + C[b] + C[c]) / 3, vg = (C[a + 1] + C[b + 1] + C[c + 1]) / 3, vb = (C[a + 2] + C[b + 2] + C[c + 2]) / 3;
    const fr = vr * (tx ? tx.r : 0.8), fg = vg * (tx ? tx.g : 0.8), fb = vb * (tx ? tx.b : 0.8);
    const k = Math.round(Math.pow(fr, 1 / 2.2) * 4) + ',' + Math.round(Math.pow(fg, 1 / 2.2) * 4) + ',' + Math.round(Math.pow(fb, 1 / 2.2) * 4);
    let e = bins.get(k); if (!e) bins.set(k, e = { w: 0, r: 0, g: 0, b: 0, vr: 0, vg: 0, vb: 0, regs: new Map() });
    e.w += area; e.r += fr * area; e.g += fg * area; e.b += fb * area; e.vr += vr * area; e.vg += vg * area; e.vb += vb * area; e.regs.set(reg, (e.regs.get(reg) || 0) + area); tot += area;
  }
  const L = [...bins.values()].sort((x, y) => y.w - x.w).slice(0, 3).filter((e, i) => i === 0 || e.w / tot > 0.03);
  const pal = L.map(e => ({ c: new THREE.Color(e.r / e.w, e.g / e.w, e.b / e.w), cv: new THREE.Color(e.vr / e.w, e.vg / e.w, e.vb / e.w),
    reg: [...e.regs.entries()].sort((x, y) => y[1] - x[1])[0][0], w: e.w / tot }));
  if (!pal.length) pal.push({ c: new THREE.Color(0.7, 0.7, 0.7), cv: new THREE.Color(1, 1, 1), reg: null, w: 1 });
  return (pc._pal = fonte._pal = pal);
}

// caixa da geometria de um pool (unidade): o colisor segue a malha desenhada, não o cubo unitário
function caixaPool(pool) {
  if (pool._bb) return pool._bb; const g = pool.mesh.geometry; g.computeBoundingBox(); return (pool._bb = g.boundingBox.clone());
}

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), Y90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI / 2),
  X90 = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);

// um destroço com corpo dinâmico (kind 'movel'); null se passou do teto (quem chama faz o leve)
function corpo(W, pool, x, y, z, q, s, c, dir, force, mat) {
  const L = W.Q.level, R = W.R, rw = W.rw;
  let nM = 0; for (const d of W.debris) if (d.kind === 'movel') nM++;
  if (nM >= LIM_MOVEL.corpos[L]) { const o = maisVelhoMovel(W); if (o) { W._corpoParaLeve(o); W.est.movelTeto = (W.est.movelTeto || 0) + 1; } }
  while (pool.room() < 1) { const o = W._maisVelho(pool) || W._oldest(pool); if (!o) return null; if (o.body) W._removeItem(o); else W._fundeLeve(o); }
  const bb = caixaPool(pool), k = 0.9;
  const hx = Math.max(0.012, (bb.max.x - bb.min.x) * s[0] / 2 * k), hy = Math.max(0.012, (bb.max.y - bb.min.y) * s[1] / 2 * k), hz = Math.max(0.012, (bb.max.z - bb.min.z) * s[2] / 2 * k);
  const cx = (bb.max.x + bb.min.x) / 2 * s[0], cy = (bb.max.y + bb.min.y) / 2 * s[1], cz = (bb.max.z + bb.min.z) / 2 * s[2];
  const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(x, y, z).setRotation(q).setLinearDamping(0.25).setAngularDamping(0.6).setCanSleep(true));
  const col = rw.createCollider(R.ColliderDesc.cuboid(hx, hy, hz).setTranslation(cx, cy, cz).setDensity(DENS).setFriction(0.8).setRestitution(0.05), body);
  const inst = pool.alloc();
  const it = { raio: Math.hypot(hx, hz), body, col, parts: [{ inst, o: [0, 0, 0], s, col: c, cv: null, enc: true }], t: W.time, kind: 'movel', prev: 0, sleep: false, pool, vol: 8 * hx * hy * hz, i: W.debris.length, mat };
  pool.mesh.setColorAt(inst, c); pool.mesh.instanceColor.needsUpdate = true;
  W.owner.set(col.handle, { type: 'debris', ref: it });
  if (dir || force) {
    const m = body.mass(), f = (force || 2) * 0.1, d = dir || { x: 0, y: 0, z: 0 };
    body.applyImpulse({ x: (d.x + (Math.random() - 0.5) * 0.8) * f * m, y: (Math.max(0, d.y) + 0.2 + Math.random() * 0.3) * f * m, z: (d.z + (Math.random() - 0.5) * 0.8) * f * m }, true);
    body.applyTorqueImpulse({ x: (Math.random() - 0.5) * m * 0.3, y: (Math.random() - 0.5) * m * 0.3, z: (Math.random() - 0.5) * m * 0.3 }, true);
  }
  W.debris.push(it); pool.items++; W._itemMatrix(it); W.debrisCount++; W.est.corpos++; W.est.movel = (W.est.movel || 0) + 1;
  return it;
}
function maisVelhoMovel(W) { let o = null; for (const d of W.debris) if (d.kind === 'movel' && (!o || d.t < o.t)) o = d; return o; }

// Quebra de móvel/eletrodoméstico/objeto de quintal. o = { x, y, z (centro), q (giro do móvel), sx, sy, sz (caixa local), pc, t (item),
// mat (materialMobilia), dir, force }
export function quebraMovel(W, o) {
  const L = W.Q.level, R = Math.random, { x, y, z, sx, sy, sz, pc, t, mat } = o, q = o.q.clone(), dir = o.dir ? new THREE.Vector3(o.dir.x, o.dir.y, o.dir.z) : null, force = o.force || 0;
  const pal = paletaMovel(pc, t), cor = (i) => pal[Math.min(i, pal.length - 1)], vol = sx * sy * sz;
  const P = (lx, ly, lz) => { _v.set(lx, ly, lz).applyQuaternion(q); return [x + _v.x, y + _v.y, z + _v.z]; };
  const pl = W.game && W.game.player, dj = pl ? Math.hypot(x - pl.pos.x, z - pl.pos.z) : 0, perto = dj < LIM.raioFis[L];
  let nCorpos = 0; const pecas = [];
  const add = (pool, lx, ly, lz, qq, s, c) => pecas.push({ pool, p: P(lx, ly, lz), q: qq, s, c });
  const jit = (c, a = 0.08) => c.clone().multiplyScalar(1 - a + R() * a * 2);
  if (mat === 'vidro') { W._cacos(null, x, y, z, Math.max(sx, sz), sy, dir, force, q); return { corpos: 0, leves: 0 }; }
  if (mat === 'metal' || mat === 'aluminio' || mat === 'ferro') {
    // chapas dobradas das faces (porta, lateral, tampo/fundo) + miolo escuro (lasca) — tamanhos variados, cor das partes
    const pool = W.pools.chapa, bb = caixaPool(pool), bw = bb.max.x - bb.min.x, esp = () => (0.03 + R() * 0.02) / (bb.max.z - bb.min.z > 0.15 ? 0.1 : (bb.max.z - bb.min.z));
    const face = (w, h) => [Math.min(1.1, w) / bw, Math.min(1.1, h), esp()];
    const corpoC = cor(0).c;
    if (vol > 0.08) {
      // as chapas já saem DEITADAS, empilhadas e abertas em leque para a frente do móvel (lado do cômodo): nada fica em pé encostado
      // na parede como placa (teste da v1: chapa em pé de 0,9 m segurava o jogador); pilha de 4–5 chapas de 3–5 cm ≈ 0,25 m (autostep 0,55)
      const faces = []; // [largura, comprimento]
      for (const fh of (sy > 1.1 ? [0.62, 0.3] : [0.5])) { const k = 0.8 + R() * 0.15; faces.push([sx * k, sy * fh * k]); }
      for (let l = 0; l < 2; l++) { const k = 0.6 + R() * 0.3; faces.push([sz * k, sy * (0.35 + R() * 0.2)]); }
      { const k = 0.7 + R() * 0.2; faces.push([sx * k, sz * k]); }
      const yb = -sy / 2;
      faces.forEach(([w, h], i) => { const qq = q.clone().multiply(_q.setFromAxisAngle(_v.set(0, 1, 0), (R() - 0.5) * 0.9)).multiply(X90);
        add(pool, (R() - 0.5) * sx * 0.3, yb + 0.05 + i * 0.075, sz * 0.05 + i * 0.1, qq, face(w, h), jit(corpoC)); });
      const nMiolo = L ? 3 : 2, yTopo = yb + 0.1 + faces.length * 0.075;
      for (let i = 0; i < nMiolo; i++) { const m = 0.14 + R() * 0.16; add(W.pools.lasca, ((i + 0.5) / nMiolo - 0.5) * sx * 0.7, yTopo + m * 0.6, -sz * 0.15 + R() * sz * 0.3, _q.setFromEuler(_e.set(R() * 6.3, R() * 6.3, R() * 6.3)).clone(), [m, m * (0.6 + R() * 0.4), m * (0.7 + R() * 0.3)], jit(cor(1 + (i % 2)).c)); }
    } else {
      for (let i = 0; i < 2; i++) add(pool, (i - 0.5) * sx * 0.4, 0, 0, q.clone().multiply(i ? Y90 : _q.identity()), face(Math.max(sx, sz) * (0.6 + R() * 0.3), sy * (0.6 + R() * 0.3)), jit(corpoC));
      const m = Math.min(0.25, Math.cbrt(vol) * 0.6); add(W.pools.lasca, 0, 0, 0, q.clone(), [m, m * 0.7, m * 0.8], jit(cor(1).c));
    }
  } else if (mat === 'madeira' || mat === 'tecido') {
    if (mat === 'tecido') W._peca('tecido', x, y, z, q, sx, sy, Math.min(sz, 0.1), cor(0).c.clone(), null, dir, force * 0.3); // pano rasgado (leve, sem Rapier)
    // tábuas finas (2–3 cm) em camadas pela altura do móvel; madeira com textura de madeira → pool 'tabua'; melamina/pintado → 'lamina'
    const madeiraTex = (r) => r === 'madeira' || r === 'madeira_esc';
    const base = mat === 'tecido' ? { c: new THREE.Color(0x6a4a30), cv: new THREE.Color(0x6a4a30), reg: 'madeira' } : cor(0);
    const n = Math.max(2, Math.min(L ? 6 : 5, Math.round(2 + Math.cbrt(vol) * 4))), lmax = Math.max(sx, sz);
    for (let i = 0; i < n; i++) {
      const pt = mat === 'tecido' ? base : cor(i % 3 === 2 ? 1 : 0), tab = madeiraTex(pt.reg), pool = tab ? W.pools.tabua : W.pools.lamina;
      const len = Math.min(1.2, lmax * (0.45 + R() * 0.5)), lar = Math.min(0.35, Math.max(0.08, Math.min(sx, sz) * (0.3 + R() * 0.5))), esp = 0.02 + R() * 0.012;
      const qq = q.clone().multiply(sx >= sz ? _q.identity() : Y90).multiply(_q.setFromEuler(_e.set((R() - 0.5) * 0.3, (R() - 0.5) * 0.4, (R() - 0.5) * 0.3)));
      const c = tab ? W._corDe(W.pools.tabua, pt.cv) : pt.c.clone();
      add(pool, (R() - 0.5) * sx * 0.3, -sy / 2 + (i + 0.5) * sy / n, (R() - 0.5) * sz * 0.3, qq, [len, esp, lar], jit(c, 0.05));
    }
  } else { // plástico, louça, cerâmica, pedra de quintal etc.: lascas irregulares de tamanhos variados
    const n = Math.max(2, Math.min(L ? 5 : 4, Math.round(2 + Math.cbrt(vol) * 4)));
    for (let i = 0; i < n; i++) { const m = Math.min(0.3, Math.cbrt(vol) * (0.35 + R() * 0.3)) + 0.04;
      add(W.pools.lasca, (R() - 0.5) * sx * 0.5, -sy / 2 + (i + 0.5) * sy / n, (R() - 0.5) * sz * 0.5, _q.setFromEuler(_e.set(R() * 6.3, R() * 6.3, R() * 6.3)).clone(), [m, m * (0.5 + R() * 0.4), m * (0.6 + R() * 0.4)], jit(cor(i % pal.length).c)); }
  }
  // cria: corpo dinâmico perto do jogador (até o teto por quebra), o resto leve (cai sem Rapier e vira entulho sem colisor)
  let nLeves = 0;
  for (const pz of pecas) {
    const it = perto && nCorpos < LIM_MOVEL.porQuebra[L] ? corpo(W, pz.pool, pz.p[0], pz.p[1], pz.p[2], pz.q, pz.s, pz.c, dir, force, mat) : null;
    if (it) nCorpos++; else if (W._leve(pz.pool, pz.p[0], pz.p[1], pz.p[2], pz.q, pz.s, pz.c, dir, force)) nLeves++;
  }
  // retalhos/farelo (leves) nas cores da paleta
  const nr = LIM_MOVEL.retalhos[L], matR = mat === 'tecido' ? 'madeira' : mat;
  for (let i = 0; i < pal.length && i < 2; i++) nLeves += W.desfaz(matR, x, y, z, sx, sy, sz, (matR === 'madeira' ? cor(i).cv : cor(i).c).clone(), null, dir, force, q, false, Math.ceil(nr / Math.min(2, pal.length))) || 0;
  if (mat === 'metal' || mat === 'aluminio' || mat === 'ferro') W.audio.metal?.(new THREE.Vector3(x, y, z)); else if (mat === 'madeira') W.audio.wood?.(new THREE.Vector3(x, y, z));
  W.est.quebraMovel = (W.est.quebraMovel || 0) + 1;
  return { corpos: nCorpos, leves: nLeves };
}

// passo de um corpo de destroço de móvel (chamado pelo World.update). Devolve true (o World não faz mais nada com ele).
export function passoMovel(W, d, pl) {
  const tr = d.body.translation();
  if (tr.y < -20) { W._removeItem(d); return true; }
  const dj = pl ? Math.hypot(tr.x - pl.pos.x, tr.z - pl.pos.z) : 1e9;
  // EMPURRAR / PISAR: o jogador andando encostado no pedaço dá um empurrão nele (para longe do jogador); se o pedaço não sai
  // (preso na parede, na pilha ou num móvel) em PISA s, ele é "pisado": perde o corpo e assenta no chão como entulho sem colisor.
  // Assim destroço de móvel nunca segura o jogador (relato do usuário: "não consigo nem empurrar os dejetos pra passar").
  const dt = Math.min(0.1, W.time - (d.tl ?? W.time)); d.tl = W.time;
  if (pl && pl.moving && dj < 0.33 + d.raio + 0.12 && Math.abs(tr.y - (pl.pos.y + 0.4)) < 1.2) {
    const m = d.body.mass(), ux = (tr.x - pl.pos.x) / (dj || 1), uz = (tr.z - pl.pos.z) / (dj || 1);
    d.body.applyImpulse({ x: ux * m * 6 * dt, y: m * 1.5 * dt, z: uz * m * 6 * dt }, true);
    d.empurra = (d.empurra || 0) + dt;
    if (d.empurra > LIM_MOVEL.pisa) { W._corpoParaLeve(d); W.est.movelPisado = (W.est.movelPisado || 0) + 1; return true; }
  } else if (d.empurra) d.empurra = Math.max(0, d.empurra - dt * 0.5);
  if (d.body.isSleeping()) {
    if (!d.sleep) { W._itemMatrix(d); d.sleep = true; d.st = W.time; }
    else if (W.time - d.st > LIM_MOVEL.assenta && dj > LIM_MOVEL.longe) W._fundeCorpo(d); // entulho SEM colisor (ver World._fundeCorpo)
    return true;
  }
  d.sleep = false;
  if (dj > LIM_MOVEL.longe && (W.time - d.t > LIM_MOVEL.velho || dj > LIM.raioFis[W.Q.level] + 8)) { W._corpoParaLeve(d); return true; }
  W._itemMatrix(d);
  return true;
}
