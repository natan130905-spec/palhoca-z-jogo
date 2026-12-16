// parkour-v1 — JANELAS: cacos que ficam no batente depois de quebrar o vidro, limpar com um PANO (USAR, ~2 s, um pouco de barulho)
// e pular a janela (parkour.js). Pular sem limpar = mão cortada (ferimento.js). A janela das casas (peça 'win'/'winB' de houses.js) tem
// colisor inteiro (o vão não é passável pela física): a travessia é um caminho roteirizado do corpo cinemático.
// Cacos: 1 malha instanciada (triângulos finos, transparentes) só para as janelas quebradas e sujas a até 14 m (no máximo 6 janelas);
// nenhuma janela perto = malha escondida (0 chamadas de desenho a mais).
import * as THREE from 'three';
import { HOLES } from '../houses.js';

const MAXJ = 6, POR = 11, _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _m = new THREE.Matrix4(), _n = new THREE.Vector3();
const rr = (k) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const JANELA = new Set(['win', 'winB']);

export class JanelasPK {
  constructor(pk) {
    this.pk = pk; this.g = pk.g; this.quebradas = new Set(); this.stats = { limpas: 0, cortes: 0, travessias: 0, semVidro: 0 };
    const W = this.g.world;
    if (W && W.quebraVidro && !W._pkJan) { W._pkJan = true; const orig = W.quebraVidro.bind(W); // vê cada janela que quebra (golpe, tiro, explosão)
      W.quebraVidro = (ch, ...r) => { const ok = orig(ch, ...r); if (ok && ch && JANELA.has(ch.t)) { this.quebradas.add(ch); this._sujo = true; } return ok; }; }
    if (this.g.scene) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.08, 1, 0], 3)); g.computeVertexNormals();
      this.mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xd4e9f0, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false }), MAXJ * POR);
      this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.name = 'pk_cacos'; this.mesh.renderOrder = 2; this.g.scene.add(this.mesh);
    }
    this._t = 0;
  }
  sujo(ch) { return !!(ch && ch.vidroQuebrado && !ch.pkLimpa && ch.alive !== false && !ch.fractured); }
  // geometria do vão: centro, eixos (u = ao longo da parede, n = normal), meia largura, peitoril e topo (mundo)
  vao(ch) { const g = ch.v || ch, h = HOLES[ch.t]; const q = ch.q; const u = new THREE.Vector3(1, 0, 0).applyQuaternion(q), n = new THREE.Vector3(0, 0, 1).applyQuaternion(q);
    const cx = (h[0] + h[1]) / 2 * g.sx, c = new THREE.Vector3(g.x, g.y, g.z).addScaledVector(u, cx);
    return { c, u, n, hw: (h[1] - h[0]) / 2 * g.sx, y0: g.y + h[2] * g.sy, y1: g.y + h[3] * g.sy, esp: g.sz || 0.2 }; }
  update(dt) {
    this._t -= dt; if (!this.mesh || this._t > 0) return; this._t = 0.25;
    const P = this.g.player; if (!P) return; const lista = [];
    for (const ch of this.quebradas) { if (!this.sujo(ch)) { if (!ch.vidroQuebrado || ch.alive === false) this.quebradas.delete(ch); continue; }
      const g = ch.v || ch, d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < 14) lista.push([d, ch]); }
    lista.sort((a, b) => a[0] - b[0]); let n = 0;
    for (const [, ch] of lista.slice(0, MAXJ)) { const V = this.vao(ch), id = ch.id || 1;
      for (let k = 0; k < POR; k++) { // borda: 0 baixo (para cima), 1 cima (para baixo), 2 esquerda, 3 direita
        const b = k < 4 ? 0 : k < 6 ? 1 : k < 9 ? 2 : 3, s = rr(id * 13 + k), L = 0.07 + 0.16 * rr(id * 7 + k * 3), w = 0.05 + 0.06 * rr(id * 5 + k);
        let ux, y, ang; if (b === 0) { ux = (s - 0.5) * 1.8 * V.hw; y = V.y0; ang = 0; } else if (b === 1) { ux = (s - 0.5) * 1.8 * V.hw; y = V.y1; ang = Math.PI; }
        else { ux = b === 2 ? -V.hw : V.hw; y = V.y0 + (0.1 + 0.8 * s) * (V.y1 - V.y0); ang = b === 2 ? -Math.PI / 2 : Math.PI / 2; }
        _p.copy(V.c).addScaledVector(V.u, ux); _p.y = y;
        _q.copy(ch.q).multiply(_q2.setFromEuler(_e.set((rr(k + id) - 0.5) * 0.5, (rr(k * 2 + id) - 0.5) * 0.6, ang + (rr(k * 3 + id) - 0.5) * 0.7)));
        this.mesh.setMatrixAt(n++, _m.compose(_p, _q, _s.set(w, L, 1))); } }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = true;
  }
  // ---------------------------------------------------------------- pular (parkour.detectar)
  detectar(P, c, y0, d) {
    const r = this.pk.ray({ x: c.x, y: y0 + 1.35, z: c.z }, d, 1.5); if (!r || !r.own || r.own.type !== 'chunk' || !JANELA.has(r.own.ref.t)) return null;
    const ch = r.own.ref, V = this.vao(ch), hp = { x: c.x + d.x * r.t, z: c.z + d.z * r.t };
    const lu = (hp.x - V.c.x) * V.u.x + (hp.z - V.c.z) * V.u.z, sill = V.y0 - y0;
    if (Math.abs(lu) > V.hw + 0.05) return null; // bateu na parede ao lado do vão
    if (sill < 0.3 || sill > 1.6 || V.y1 - V.y0 < 0.85) return { recusa: 'Janela alta demais para pular' };
    if (!ch.vidroQuebrado) { this.stats.semVidro++; return { recusa: 'Quebre o vidro antes de pular (golpe ou tiro na janela)' }; }
    if (!this.pk.hab.liberado('janela')) return { recusa: 'Pular janela: Agilidade nível 4' };
    const lado = Math.sign((c.x - V.c.x) * V.n.x + (c.z - V.c.z) * V.n.z) || 1, luC = Math.max(-V.hw + 0.3, Math.min(V.hw - 0.3, lu));
    const base = V.c.clone().addScaledVector(V.u, luC), fora = 0.5 * V.esp + 0.55;
    const lx = base.x - V.n.x * lado * fora, lz = base.z - V.n.z * lado * fora, gy = this.pk.chao(lx, lz, V.y0 + 0.3, V.y0 + 0.3 - y0 + 1.9);
    if (!(gy > y0 - 1.9 && gy < V.y0 - 0.25)) return { recusa: 'Sem chão do outro lado da janela' };
    const L = { x: lx, y: gy + 0.86, z: lz }; if (!this.pk.cabe(L)) return { recusa: 'Tem algo atrás da janela' };
    const f = { x: -V.n.x * lado, y: 0, z: -V.n.z * lado };
    return { tipo: 'janela', ch, V, lado, base: { x: base.x, z: base.z }, c0: { x: c.x, y: c.y, z: c.z }, L, sill: V.y0, f, limpa: !this.sujo(ch) };
  }
  caminho(m) {
    const { c0, L, f, base, sill, V } = m, perto = 0.5 * V.esp + 0.42, yP = Math.max(c0.y, sill + 0.55 - 0.72 + 0.05);
    const A = { x: base.x - f.x * perto, z: base.z - f.z * perto }, B = { x: base.x + f.x * perto, z: base.z + f.z * perto };
    const lerp = (a, b, t) => a + (b - a) * t, ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
    const pos = (u) => { if (u < 0.3) { const k = ss(u / 0.3); return { x: lerp(c0.x, A.x, k), y: lerp(c0.y, yP, k), z: lerp(c0.z, A.z, k) }; }
      if (u < 0.72) { const k = ss((u - 0.3) / 0.42); return { x: lerp(A.x, B.x, k), y: yP + 0.06 * Math.sin(Math.PI * k), z: lerp(A.z, B.z, k) }; }
      const k = ss((u - 0.72) / 0.28); return { x: lerp(B.x, L.x, k), y: lerp(yP, L.y, k), z: lerp(B.z, L.z, k) }; };
    const sx = -f.z, sz = f.x, ap = (s) => ({ x: base.x - f.x * (0.5 * V.esp) + sx * s, y: sill, z: base.z - f.z * (0.5 * V.esp) + sz * s });
    return { pos, dur: 1.35, apoio: [ap(0.25), ap(-0.25)] };
  }
  // no meio da travessia (mãos no peitoril): com cacos, corta a mão
  passou(m) { this.stats.travessias++; if (!m.limpa && this.sujo(m.ch)) { this.stats.cortes++; this.pk.fer.cortar(0.5 + 0.25 * Math.random()); } }
  depois() {}
  // ---------------------------------------------------------------- limpar (USAR)
  alvo(o, f, tw, own) {
    if (!own || own.type !== 'chunk' || !JANELA.has(own.ref.t) || tw > 2.4) return null; const ch = own.ref; if (!this.sujo(ch)) return null;
    const G = this.g, self = this, V = this.vao(ch);
    return { key: 'jl' + ch.id, valido: (oo) => self.sujo(ch) && Math.hypot(V.c.x - oo.x, V.c.z - oo.z) < 3.2,
      rotulo: () => { const n = G.invUI.inv.count('pano'); return n ? { k: 'jl' + ch.id + 'p', verbo: 'Limpar cacos', sub: `janela · pano (${n})` } : { k: 'jl' + ch.id + 'x', verbo: 'Cacos de vidro', sub: 'precisa de pano: rasgue uma roupa' }; },
      usar: () => self.limpar(ch) };
  }
  limpar(ch) {
    const G = this.g, U = G.invUI, P = G.player; if (!U.inv.count('pano')) { G.toast('Sem pano: rasgue uma roupa (Fabricação).', 2); return false; }
    const V = this.vao(ch), foco = { x: V.c.x, y: V.y0 + 0.3, z: V.c.z }, A = G.audio;
    const ok = this.pk.sv.iniciar({ titulo: 'Limpando os cacos', sub: 'pano', dur: 2.2, x: P.pos.x, z: P.pos.z, raio: 3, anim: 'limpar', foco, passoSom: 0.45,
      som: () => { if (A && A.ctx) { A.noise(0.3, 2600, 1.2, 0.1, 'bandpass', 0.04, 0.9); if (Math.random() < 0.5) A.tone(0.08, 3200 + Math.random() * 900, 2900, 0.03, 'triangle'); } G.noise?.(foco, 9); },
      fim: () => { ch.pkLimpa = true; this.stats.limpas++; U._tx(() => U.inv.take('pano', 1)); G.hud?.feed?.('Janela limpa: dá para pular sem se cortar'); G.toast?.('Cacos limpos (o pano ficou rasgado)', 1.6); this._t = 0;
        const M = P.maos; if (M && M.anim && M.anim.nome === 'pk_limpar') M.t = Math.max(M.t, 2.05); },
      cancelou: () => { const M = P.maos; if (M && M.anim && M.anim.nome === 'pk_limpar') M.t = Math.max(M.t, 2.05); } });
    if (ok && P.maos) { P.maos.anim = null; P.maos.fila.length = 0; P.maos.tocar('pk_limpar', { item: 'pano', vel: 2.05 / 2.35 }); }
    return ok;
  }
}
