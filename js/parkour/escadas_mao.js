// parkour-v1 (pedido extra) — ESCADA DE MÃO: fabricada com tábuas e pregos (invui: receita), encostada em qualquer parede de casa/prédio
// (ou parede da base) até a beirada do telhado. Subir/descer com o analógico ou W/S, as duas mãos nos degraus (maos_pk.poseEscada, mão
// sobre mão), sai lá em cima no telhado com um movimento roteirizado (como a escalada). Pular solta da escada.
// SEM colisor: a escada é só desenho (1 malha por escada, mesclada) — zumbi não sobe (a IA deles não foi mexida: eles não têm como).
// Dá para recolher (volta para a mochila). Salva em pz_inv_v1.sv.pk.esc.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { poseEscada } from './maos_pk.js';

const cl = (v, a, b) => Math.max(a, Math.min(b, v));
const ss = (x) => { x = cl(x, 0, 1); return x * x * (3 - 2 * x); };
const lerp = (a, b, t) => a + (b - a) * t;
const LARG = 0.46, DEGRAU = 0.3, VEL = 1.1, AFASTA = 0.4, MAX = 12;
export const ESCADA = { hMin: 1.5, hMax: 8, alcance: 3.2, larg: LARG, degrau: DEGRAU, vel: VEL };
let _mat = null;

export class EscadasMao {
  constructor(pk) { this.pk = pk; this.g = pk.g; this.lista = []; this.sub = null; this.stats = { colocadas: 0, recolhidas: 0, subidas: 0, saidas: 0, descidas: 0, recusas: {} }; }
  get subindo() { return !!this.sub; }
  // ---------------------------------------------------------------- malha (trilhos + degraus, 1 geometria)
  _malha(e) {
    const H = e.top.y - e.foot.y, a = Math.hypot(e.top.x - e.foot.x, e.top.z - e.foot.z), L = Math.hypot(H, a) + 0.35, gs = [];
    for (const s of [-1, 1]) { const g = new THREE.BoxGeometry(0.05, L, 0.07); g.translate(s * LARG / 2, L / 2, 0); gs.push(g); }
    for (let y = DEGRAU; y < L - 0.1; y += DEGRAU) { const g = new THREE.BoxGeometry(LARG, 0.035, 0.04); g.translate(0, y, 0); gs.push(g); }
    const geo = mergeGeometries(gs); gs.forEach(g => g.dispose());
    _mat = _mat || new THREE.MeshLambertMaterial({ color: 0x9a6b3c });
    const m = new THREE.Mesh(geo, _mat); m.name = 'pk_escada'; m.castShadow = false; m.receiveShadow = false;
    // base no pé; eixo y da malha = ao longo da escada (inclinada para a parede)
    m.position.set(e.foot.x, e.foot.y, e.foot.z);
    const ang = Math.atan2(a, H), yaw = Math.atan2(e.n.x, e.n.z); // n = normal da parede (para fora)
    m.rotation.set(-ang, yaw, 0, 'YXZ'); m.updateMatrixWorld(true); return m;
  }
  _add(e) { if (this.g.scene) { e.mesh = this._malha(e); this.g.scene.add(e.mesh); } this.lista.push(e); return e; }
  _rem(e) { const i = this.lista.indexOf(e); if (i >= 0) this.lista.splice(i, 1); if (e.mesh) { this.g.scene?.remove(e.mesh); e.mesh.geometry.dispose(); e.mesh = null; } }
  // ---------------------------------------------------------------- colocar (usar o item escada_mao)
  // mira numa parede vertical a até 3,2 m: acha o topo dela (raios horizontais de 20 em 20 cm), o chão no pé e o telhado do outro lado
  medir(o, f) {
    const pk = this.pk, r = pk.ray(o, f, ESCADA.alcance); if (!r) return { recusa: 'Mire numa parede perto' };
    if (Math.abs(r.n.y) > 0.3) return { recusa: 'Mire numa parede (de pé)' };
    const nx = r.n.x, nz = r.n.z, nl = Math.hypot(nx, nz), n = { x: nx / nl, z: nz / nl };
    const hx = o.x + f.x * r.t, hz = o.z + f.z * r.t, gy = pk.chao(hx + n.x * 0.3, hz + n.z * 0.3, o.y + 0.3, 4);
    if (!(gy > -1e8)) return { recusa: 'Sem chão firme aqui' };
    let top = -1; // primeira altura em que o raio horizontal (de fora para a parede) não bate mais
    for (let y = gy + 0.6; y < gy + ESCADA.hMax + 1.2; y += 0.2) { const h = pk.ray({ x: hx + n.x * 0.3, y, z: hz + n.z * 0.3 }, { x: -n.x, y: 0, z: -n.z }, 0.7); if (!h) { top = y; break; } }
    if (top < 0) return { recusa: 'Parede alta demais para a escada (máx. 8 m)' };
    const d = pk.ray({ x: hx - n.x * 0.12, y: top + 0.3, z: hz - n.z * 0.12 }, { x: 0, y: -1, z: 0 }, 0.8), ty = d ? top + 0.3 - d.t : top - 0.1, H = ty - gy;
    if (H < ESCADA.hMin) return { recusa: 'Parede baixa: dá para pular ou escalar' };
    if (H > ESCADA.hMax) return { recusa: 'Parede alta demais para a escada (máx. 8 m)' };
    // chão do outro lado (telhado/laje/topo do muro): a 0,6 m para dentro, até 1,4 m abaixo da beirada (platibanda)
    const lx = hx - n.x * 0.65, lz = hz - n.z * 0.65, ry = pk.chao(lx, lz, ty + 1.2, 2.7);
    if (!(ry > ty - 1.45 && ry < ty + 0.35)) return { recusa: 'Lá em cima não tem onde ficar de pé' };
    const L = { x: lx, y: ry + 0.87, z: lz }; if (!pk.cabe(L)) return { recusa: 'Sem espaço lá em cima' };
    const a = cl(H * 0.22, 0.5, 1.4), foot = { x: hx + n.x * a, y: gy, z: hz + n.z * a }, gy2 = pk.chao(foot.x, foot.z, gy + 1, 2);
    if (!(Math.abs(gy2 - gy) < 0.35)) return { recusa: 'Chão torto no pé da escada' };
    for (const e of this.lista) if (Math.hypot(e.foot.x - foot.x, e.foot.z - foot.z) < 0.8) return { recusa: 'Já tem uma escada aqui' };
    return { foot, top: { x: hx, y: ty + 0.05, z: hz }, n, L, H };
  }
  colocar() {
    const G = this.g, U = G.invUI, cam = G.camera; if (!U || !cam) return false;
    if (this.lista.length >= MAX) { G.toast?.(`Máximo de ${MAX} escadas no mapa`, 2); return false; }
    const f = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), o = cam.position, m = this.medir({ x: o.x, y: o.y, z: o.z }, { x: f.x, y: f.y, z: f.z });
    if (m.recusa) { this.stats.recusas[m.recusa] = (this.stats.recusas[m.recusa] || 0) + 1; G.toast?.(m.recusa, 2); return false; }
    if (!U.inv.count('escada_mao')) return false;
    U._tx(() => U.inv.take('escada_mao', 1));
    this._add({ foot: m.foot, top: m.top, n: m.n, L: m.L }); this.stats.colocadas++;
    G.toast?.(`Escada encostada (${m.H.toFixed(1)} m). USAR na escada para subir.`, 2.2); G.hud?.feed?.('Escada de mão colocada');
    const A = G.audio; if (A?.ctx) { A.wood?.(m.foot); setTimeout(() => A.wood?.(m.top), 140); } G.noise?.(m.foot, 6);
    return true;
  }
  recolher(e) {
    const G = this.g, U = G.invUI; if (this.sub) return false;
    const sobra = U._tx(() => U.inv.add('escada_mao', 1)); if (!sobra) { G.toast?.('Mochila cheia', 1.6); return false; }
    this._rem(e); this.stats.recolhidas++; G.hud?.feed?.('+ Escada de mão'); G.audio?.wood?.(e.foot); return true;
  }
  // ---------------------------------------------------------------- subir / descer
  _alt(e) { return e.top.y - e.foot.y; }
  // ponto do corpo na escada a s metros de altura (centro da cápsula, um pouco afastado para fora)
  _ponto(e, s) { const H = this._alt(e), k = cl(s / H, 0, 1), x = lerp(e.foot.x, e.top.x, k) + e.n.x * AFASTA, z = lerp(e.foot.z, e.top.z, k) + e.n.z * AFASTA; return { x, y: e.foot.y + s + 0.86, z }; }
  _yaw(e) { return Math.atan2(e.n.x, e.n.z); } // de frente para a parede
  entrar(P, e, s = 0, w0 = 0) {
    this.sub = { e, s, t: 0, w0 }; this.stats.subidas++; P.hvx = P.hvz = 0; P.vy = 0; P.deslV = null;
    const A = this.g.audio; if (A?.ctx) A.wood?.(this._ponto(e, s));
  }
  sair(P, empurra = 0) {
    const sb = this.sub; if (!sb) return; this.sub = null; const e = sb.e; P.vy = 0;
    P.hvx = e.n.x * empurra; P.hvz = e.n.z * empurra; P.grounded = false;
  }
  // pulo: perto do pé da escada e de frente para ela = sobe; já na escada = solta
  pular(P) {
    if (this.sub) { this.sair(P, 2.2); return true; }
    const e = this._perto(P); if (!e) return false; this.entrar(P, e, 0); return true;
  }
  _perto(P) {
    for (const e of this.lista) { const dx = P.pos.x - e.foot.x, dz = P.pos.z - e.foot.z; if (Math.hypot(dx, dz) > 1.3 || Math.abs(P.pos.y - e.foot.y) > 0.6) continue;
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); if (fx * -e.n.x + fz * -e.n.z > 0.5) return e; }
    return null;
  }
  passo(P, h) {
    const sb = this.sub, e = sb.e, H = this._alt(e); sb.t += h;
    const mz = P.mz || 0, v = Math.abs(mz) > 0.15 ? mz * VEL : 0, s0 = sb.s;
    sb.s = cl(sb.s + v * h, 0, H - 0.75);
    if (v !== 0) { sb.som = (sb.som || 0) + Math.abs(sb.s - s0); if (sb.som > DEGRAU) { sb.som = 0; const A = this.g.audio; if (A?.ctx) A.noise(0.07, 700, 2, 0.06, 'bandpass', 0.004, 1); } }
    // topo: continua subindo = sai para o telhado; pé: continua descendo = desce
    if (sb.s >= H - 0.76 && mz > 0.5) { this.sub = null; this.stats.saidas++; const c = P.body.translation();
      this.pk.iniciar(P, { tipo: 'saida', e, c0: { x: c.x, y: c.y, z: c.z }, L: e.L, th: e.top.y, borda: e.top, f: { x: -e.n.x, y: 0, z: -e.n.z } }); return this.pk.passo(P, 0); }
    if (sb.s <= 0.001 && mz < -0.5) { this.sair(P, 0.6); return false; }
    const t = P.body.translation(), np = this._ponto(e, sb.s);
    // entra suave do ponto onde estava até a escada: no mínimo 0,35 s e no máximo ~1,8 m/s de média (USAR de 2–3 m não "teleporta" a câmera)
    if (!sb.p0) { sb.p0 = { x: t.x, y: t.y, z: t.z }; sb.ent = Math.max(0.35, Math.hypot(np.x - t.x, np.y - t.y, np.z - t.z) / 1.8); }
    const k = ss(sb.t / sb.ent); if (k < 1) { const a = sb.p0; np.x = lerp(a.x, np.x, k); np.y = lerp(a.y, np.y, k); np.z = lerp(a.z, np.z, k); }
    P.body.setNextKinematicTranslation(np); P.pos.set(np.x, np.y - 0.83, np.z); P._prev.set(t.x, t.y, t.z); P._cur.set(np.x, np.y, np.z);
    P._okPos = { x: np.x, y: np.y, z: np.z }; P.vy = 0; P.hvx = P.hvz = 0; P.grounded = true; P.air = 0;
    // olhar: até ±0,6 rad para os lados da parede
    const y0 = this._yaw(e); let dy = Math.atan2(Math.sin(P.yaw - y0), Math.cos(P.yaw - y0)); if (Math.abs(dy) > 0.6) { dy = Math.sign(dy) * 0.6; P.yaw = y0 + dy; if (Number.isFinite(P.tYaw)) P.tYaw = P.yaw; }
    return true;
  }
  poseMaos() { const sb = this.sub; if (!sb) return null; return poseEscada(sb.s / DEGRAU, Math.max(sb.w0, Math.min(1, sb.t / 0.5))); }
  // saída no topo (ou entrada por cima, desce = true): caminho do corpo + mãos na beirada
  caminhoSaida(m) {
    const { c0, L, e } = m, top = e.top, f = m.f, sx = -f.z, sz = f.x;
    if (m.desce) { const B = this._ponto(e, this._alt(e) - 0.8), U = { x: top.x + e.n.x * 0.15, y: Math.max(c0.y, top.y + 0.95), z: top.z + e.n.z * 0.15 };
      const pos = (u) => { if (u < 0.4) { const k = ss(u / 0.4); return { x: lerp(c0.x, U.x, k), y: lerp(c0.y, U.y, k), z: lerp(c0.z, U.z, k) }; }
        const k = ss((u - 0.4) / 0.6); return { x: lerp(U.x, B.x, k), y: lerp(U.y, B.y, k), z: lerp(U.z, B.z, k) }; };
      const ap = (s) => ({ x: top.x - f.x * 0.05 + sx * s, y: top.y, z: top.z - f.z * 0.05 + sz * s });
      return { pos, dur: 1.15, apoio: [ap(0.25), ap(-0.25)] }; }
    const U = { x: top.x - e.n.x * 0.1, y: top.y + 1.0, z: top.z - e.n.z * 0.1 }, yU = Math.max(c0.y, U.y);
    const pos = (u) => { if (u < 0.55) { const k = ss(u / 0.55); return { x: lerp(c0.x, U.x, ss((u - 0.2) / 0.35)), y: lerp(c0.y, yU, k), z: lerp(c0.z, U.z, ss((u - 0.2) / 0.35)) }; }
      const k = ss((u - 0.55) / 0.45); return { x: lerp(U.x, L.x, k), y: lerp(yU, L.y, k), z: lerp(U.z, L.z, k) }; };
    const ap = (s) => ({ x: top.x - f.x * 0.08 + sx * s, y: top.y, z: top.z - f.z * 0.08 + sz * s });
    return { pos, dur: 1.15, apoio: [ap(0.25), ap(-0.25)] };
  }
  // descer pelo telhado: chega na beirada perto do topo da escada
  descer(P, e) { const c = P.body.translation(); this.stats.descidas++;
    this.pk.iniciar(P, { tipo: 'saida', desce: true, e, c0: { x: c.x, y: c.y, z: c.z }, L: this._ponto(e, this._alt(e) - 0.8), th: e.top.y, borda: e.top, f: { x: e.n.x, y: 0, z: e.n.z } }); }
  // ---------------------------------------------------------------- USAR
  // a escada não tem colisor: distância do raio da mira ao segmento pé→topo
  alvo(o, f, tw) {
    const P = this.g.player; if (!P || this.sub || this.pk.mov) return null;
    let best = null, bd = 9, bt = 0;
    for (const e of this.lista) {
      if (Math.hypot(e.foot.x - o.x, e.foot.z - o.z) > 4 && Math.hypot(e.top.x - o.x, e.top.z - o.z) > 3) continue;
      // em cima (telhado): a ponta da escada fica abaixo da beirada, então a mira pode passar um pouco mais longe (0,7 m)
      const tol = P.pos.y > e.top.y - 0.6 ? 0.7 : 0.4, r = distRaioSeg(o, f, e.foot, e.top); if (r.t > 2.8 || r.t > tw + 0.35 || r.d > tol || r.d > bd) continue; bd = r.d; best = e; bt = r.k;
    }
    if (!best) return null; const e = best, self = this, emCima = P.pos.y > e.top.y - 0.6;
    const baixo = !emCima && bt * (e.top.y - e.foot.y) < 0.9 && (P.pitch ?? 0) < -0.45; // mirando o pé (até 0,9 m de altura) olhando para baixo
    return { key: 'esc' + this.lista.indexOf(e), valido: (oo) => self.lista.includes(e) && !self.sub && Math.hypot(e.foot.x - oo.x, e.foot.z - oo.z) < 4.2,
      rotulo: () => emCima ? { k: 'escD', verbo: 'Descer a escada', sub: 'escada de mão' } : baixo ? { k: 'escR', verbo: 'Recolher escada', sub: 'volta para a mochila' } : { k: 'escS', verbo: 'Subir a escada', sub: 'frente/trás para subir e descer · pular solta' },
      usar: () => { if (emCima) self.descer(P, e); else if (baixo) self.recolher(e); else self.entrar(P, e, 0); } };
  }
  update() {}
  // ---------------------------------------------------------------- save
  toJSON() { const r = (v) => +v.toFixed(3); return this.lista.map(e => ({ f: [r(e.foot.x), r(e.foot.y), r(e.foot.z)], t: [r(e.top.x), r(e.top.y), r(e.top.z)], n: [r(e.n.x), r(e.n.z)], l: [r(e.L.x), r(e.L.y), r(e.L.z)] })); }
  load(a) {
    for (const e of [...this.lista]) this._rem(e); this.sub = null;
    if (!Array.isArray(a)) return;
    for (const o of a.slice(0, MAX)) { if (!o || !Array.isArray(o.f) || !Array.isArray(o.t)) continue; const v = (q) => ({ x: +q[0], y: +q[1], z: +q[2] });
      const e = { foot: v(o.f), top: v(o.t), n: { x: +o.n[0], z: +o.n[1] }, L: v(o.l) }; if (![e.foot.x, e.top.y, e.n.x, e.L.y].every(Number.isFinite)) continue; this._add(e); }
  }
}
// distância entre o raio (o + f·t, t ≥ 0) e o segmento a→b: { d, t (no raio), k (0..1 no segmento) }
export function distRaioSeg(o, f, a, b) {
  const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z, wx = o.x - a.x, wy = o.y - a.y, wz = o.z - a.z;
  const A = f.x * f.x + f.y * f.y + f.z * f.z, B = f.x * ux + f.y * uy + f.z * uz, C = ux * ux + uy * uy + uz * uz, D = f.x * wx + f.y * wy + f.z * wz, E = ux * wx + uy * wy + uz * wz;
  const den = A * C - B * B; let t = den > 1e-9 ? (B * E - C * D) / den : 0, k = den > 1e-9 ? (A * E - B * D) / den : 0;
  k = cl(k, 0, 1); t = Math.max(0, (B * k - D) / A); k = cl((B * t + E) / C, 0, 1);
  const px = o.x + f.x * t - (a.x + ux * k), py = o.y + f.y * t - (a.y + uy * k), pz = o.z + f.z * t - (a.z + uz * k);
  return { d: Math.hypot(px, py, pz), t, k };
}
