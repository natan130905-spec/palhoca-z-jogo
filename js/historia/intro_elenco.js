// intro-v1 — ELENCO da cena de abertura: tudo roteirizado (nada parado esperando a câmera).
// - zumbis-ator: mesma aparência e mesma pose dos zumbis do jogo (zumbi_visual.js + zumbi_pose.js), malhas próprias (8 no máx.),
//   SEM IA e sem física: seguem "chaves" de posição no tempo; podem levar pancada de carro (voam girando e caem deitados);
// - pessoas: personagens do Meshy já usados nos sobreviventes (marta/junior/valdir/tiao com outra tinta), clipe por chave;
// - carros: o sedã do jogo (veiculos_modelo.js), sem física, com rodas girando.
// Chaves: [{ t, x, z, c: clipe/estado, olha: [x, z] }] — posição linear entre chaves; fora do intervalo o ator não aparece.
import * as THREE from 'three';
import { criarMalhas, aparencia } from '../zumbi_visual.js';
import { pose, novasMatrizes } from './zumbi_pose.js';
import { carregarPersonagem, Personagem } from './chefe_modelo.js';
import { montarCarro, liberarCarro } from '../veiculos_modelo.js';

const MAXZ = 8;
const _M = novasMatrizes(), _W = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler();
const lerpAng = (a, b, k) => { let d = b - a; while (d > Math.PI) d -= 6.283; while (d < -Math.PI) d += 6.283; return a + d * k; };

function chaveEm(K, t) { // posição/estado entre as chaves
  if (t < K[0].t || t > K[K.length - 1].t) return null;
  let i = 1; while (i < K.length - 1 && K[i].t < t) i++;
  const a = K[i - 1], b = K[i], k = (t - a.t) / ((b.t - a.t) || 1);
  return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k, c: a.c, olha: a.olha, a, b, k };
}

export class Elenco {
  constructor(G) {
    this.G = G; this.leve = G.Q.level === 0;
    this.zs = []; this.pessoas = []; this.carros = [];
    this.vis = criarMalhas(G.scene, MAXZ, 1);
    for (const k of ['torso', 'head', 'arm', 'leg', 'longe', 'pedB', 'pedP']) this.vis[k].name = 'introZumbi';
    this.modelos = {}; // nome → base carregada
    for (const n of ['marta', 'junior', 'valdir', 'tiao']) carregarPersonagem(n, this.leve).then((b) => { this.modelos[n] = b; }).catch((e) => console.warn('intro: sem modelo', n, e.message));
  }
  get prontos() { return ['marta', 'junior', 'valdir', 'tiao'].every(n => this.modelos[n]); }
  // ---------------------------------------------------------------- zumbis
  zumbi(K, op = {}) {
    const A = aparencia(), z = { x: K[0].x, y: 0, z: K[0].z, yaw: 0, phase: Math.random() * 6, state: 'idle', bl: op.bl ?? 0.2, atkA: 0, ocio: 0,
      ap: A.ap, esc: A.esc, manca: op.manca ?? A.manca, bracoCaido: A.bracoCaido, inclina: A.inclina, K, op, vivo: false, voo: null, deitado: null, atkT: 0 };
    if (op.camisa) { const c = new THREE.Color(op.camisa); z.ap[0] = Math.pow(c.r, 2.2) * 1.15; z.ap[1] = Math.pow(c.g, 2.2) * 1.15; z.ap[2] = Math.pow(c.b, 2.2) * 1.15; }
    this.zs.push(z); return z;
  }
  // pancada (carro): sai voando na direção dir com giro e cai deitado
  bater(z, dx, dz, forca = 1) {
    if (z.voo || z.deitado) return false; const l = Math.hypot(dx, dz) || 1;
    z.voo = { vx: dx / l * 6.5 * forca, vy: 3.4 * forca, vz: dz / l * 6.5 * forca, rx: 0, rz: 0, wx: -7 * forca, wz: (Math.random() - 0.5) * 6, t: 0 };
    this.batidas = (this.batidas || 0) + 1; return true;
  }
  _zQuadro(z, t, dt) {
    if (z.voo) { const v = z.voo; v.t += dt; v.vy -= 9.8 * dt; z.x += v.vx * dt; z.y += v.vy * dt; z.z += v.vz * dt; v.rx += v.wx * dt; v.rz += v.wz * dt;
      if (z.y <= 0 && v.t > 0.15) { z.y = 0; z.deitado = { yaw: z.yaw + v.rz * 0.3, t: 0 }; z.voo = null; this.G.historia?.sons?.pancada?.({ x: z.x, y: 0.3, z: z.z }); } z.vivo = true; return; }
    if (z.deitado) { z.deitado.t += dt; z.vivo = t <= z.K[z.K.length - 1].t + 60; return; }
    const c = chaveEm(z.K, t); z.vivo = !!c; if (!c) return;
    const dx = c.x - z.x, dz = c.z - z.z, v = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
    z.x = c.x; z.z = c.z; z.y = this._chao(z.x, z.z);
    const alvoYaw = c.olha ? Math.atan2(c.olha[0] - z.x, c.olha[1] - z.z) : v > 0.2 ? Math.atan2(dx, dz) : z.yaw;
    z.yaw = lerpAng(z.yaw, alvoYaw, Math.min(1, dt * 8));
    z.phase += dt * Math.max(v, c.c === 'ataca' ? 1.2 : 0.6) * 3.2; z.ocio += dt;
    const corre = c.c === 'corre' || c.c === 'ataca'; z.state = corre ? 'chase' : 'idle'; z.bl += ((corre ? 1 : 0.25) - z.bl) * Math.min(1, dt * 3);
    if (c.c === 'ataca') { z.atkT -= dt; if (z.atkT <= 0) { z.atkT = 0.75 + Math.random() * 0.3; z.atkA = 1; } }
    if (z.atkA > 0) z.atkA = Math.max(0, z.atkA - dt * 2.2);
  }
  _zDesenha(cam) {
    const V = this.vis, aT = V.torso.geometry.getAttribute('iZ').array, aH = V.head.geometry.getAttribute('iZ').array, aA = V.arm.geometry.getAttribute('iZ').array, aL = V.leg.geometry.getAttribute('iZ').array;
    let n = 0;
    for (const z of this.zs) {
      if (!z.vivo || n >= MAXZ) continue;
      if (z.voo || z.deitado) { // pose de pé na origem, depois a matriz do voo / deitado (de costas no chão)
        const x = z.x, y = z.y, zz = z.z, yaw = z.yaw; z.x = 0; z.y = 0; z.z = 0; z.yaw = 0; z.state = 'chase'; pose(z, _M, z.esc); z.x = x; z.y = y; z.z = zz; z.yaw = yaw;
        if (z.voo) _e.set(z.voo.rx, yaw, z.voo.rz, 'YXZ'); else _e.set(-Math.PI / 2, z.deitado.yaw, 0, 'YXZ');
        _W.compose(_p.set(x, z.deitado ? y + 0.16 : y + 0.9, zz), _q.setFromEuler(_e), _s.set(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(0, -0.9, 0));
        for (let i = 0; i < 6; i++) _M[i].premultiply(_W);
      } else pose(z, _M, z.esc);
      V.torso.setMatrixAt(n, _M[0]); V.head.setMatrixAt(n, _M[1]); V.arm.setMatrixAt(n * 2, _M[2]); V.arm.setMatrixAt(n * 2 + 1, _M[3]); V.leg.setMatrixAt(n * 2, _M[4]); V.leg.setMatrixAt(n * 2 + 1, _M[5]);
      aT.set(z.ap, n * 16); aH.set(z.ap, n * 16); aA.set(z.ap, n * 32); aA.set(z.ap, n * 32 + 16); aA[n * 32 + 15] = 0; aA[n * 32 + 31] = 0; aL.set(z.ap, n * 32); aL.set(z.ap, n * 32 + 16); aL[n * 32 + 15] = 0; aL[n * 32 + 31] = 0;
      n++;
    }
    for (const m of [V.torso, V.head]) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('iZ').needsUpdate = true; }
    for (const m of [V.arm, V.leg]) { m.count = n * 2; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('iZ').needsUpdate = true; }
    V.longe.count = 0; V.longe.visible = false; V.pedB.visible = V.pedP.visible = false;
    this.zVisiveis = n;
  }
  // ---------------------------------------------------------------- pessoas
  pessoa(modelo, K, op = {}) { const s = { modelo, K, op, x: K[0].x, y: 0, z: K[0].z, yaw: op.yaw || 0, pers: null, vivo: false, voo: null, clipe: null }; this.pessoas.push(s); return s; }
  _pQuadro(s, t, dt) {
    const c = chaveEm(s.K, t), vivo = !!c || (s.caiu && t < s.K[s.K.length - 1].t + 30);
    if (!vivo) { if (s.pers) s.pers.raiz.visible = false; s.vivo = false; return; }
    if (!s.pers) { const b = this.modelos[s.modelo]; if (!b) return; s.pers = new Personagem(this.G, b, { escala: s.op.escala || 1, tinta: s.op.tinta, largura: [0.2, 0.13, 0.11, 0.05, 0.07] }); s.pers.raiz.name = 'introPessoa'; }
    s.vivo = true; s.pers.raiz.visible = true;
    let clipe = 'base', vel = 1;
    if (c) {
      const dx = c.x - s.x, dz = c.z - s.z, v = Math.hypot(dx, dz) / Math.max(dt, 1e-3);
      s.x = c.x; s.z = c.z; s.y = this._chao(s.x, s.z);
      const alvo = c.olha ? Math.atan2(c.olha[0] - s.x, c.olha[1] - s.z) : v > 0.2 ? Math.atan2(dx, dz) : s.yaw;
      s.yaw = lerpAng(s.yaw, alvo, Math.min(1, dt * 9));
      clipe = c.c || (v > 2.6 ? 'corre' : v > 0.2 ? 'anda' : 'base'); vel = clipe === 'corre' ? Math.min(1.45, Math.max(0.8, v / 4.2)) : clipe === 'anda' ? Math.min(1.5, Math.max(0.6, v / 1.3)) : 1;
      if (clipe === 'morte') s.caiu = true;
    } else clipe = 'morte';
    if (clipe === 'morte') s.pers.tocar('morte', { uma: true, fade: 0.15 });
    else if (clipe === 'dor') s.pers.tocar('dor', { vel: 1.3, fade: 0.12 });
    else s.pers.tocar(clipe, { vel, fade: 0.2 });
    s.pers.passo(dt, s.x, s.y, s.z, s.yaw);
  }
  // ---------------------------------------------------------------- carros
  carro(cor, op = {}) {
    const raiz = montarCarro(cor, this.G.Q.level), u = raiz.userData; u.det.visible = !op.lod; u.lod.visible = !!op.lod; raiz.name = 'introCarro';
    raiz.traverse((o) => { if (o.isMesh) { o.castShadow = this.G.Q.level > 0; } });
    const c = { raiz, x: 0, z: 0, yaw: 0, v: 0, ester: 0, pitch: 0, roll: 0, rodas: ['roda_de', 'roda_dd', 'roda_te', 'roda_td'].map(n => u.nos[n]).filter(Boolean) };
    this.G.scene.add(raiz); this.carros.push(c); return c;
  }
  pose(c, x, z, yaw, v, dt) { c.x = x; c.z = z; c.yaw = yaw; c.v = v; const r = c.raiz; r.position.set(x, this._chao(x, z) * 0 + 0.0, z); r.rotation.set(c.pitch, yaw, c.roll, 'YXZ');
    for (const w of c.rodas) { const g = w.userData; if (g.rola) g.rola.rotation.x += v * dt / 0.33; if (g.giro && (w.name === 'roda_de' || w.name === 'roda_dd')) g.giro.rotation.y = c.ester; } }
  // caixa do carro no chão (centro, frente, meia largura/compr.) — para o teste de "ninguém atravessa o carro"
  caixa(c, folga = 0) { const f = [Math.sin(c.yaw), Math.cos(c.yaw)]; return { x: c.x, z: c.z, f, r: [-f[1], f[0]], hw: 0.91 + folga, hl: 2.31 + folga }; }
  dentro(cx, x, z, raio = 0.3) { const dx = x - cx.x, dz = z - cx.z, a = dx * cx.f[0] + dz * cx.f[1], b = dx * cx.r[0] + dz * cx.r[1]; return Math.abs(a) < cx.hl + raio && Math.abs(b) < cx.hw + raio; }
  // ---------------------------------------------------------------- quadro
  update(t, dt, cam) {
    for (const z of this.zs) this._zQuadro(z, t, dt);
    for (const s of this.pessoas) this._pQuadro(s, t, dt);
    // ninguém atravessa um carro: quem encosta na caixa de um carro andando leva a pancada (zumbi voa; pessoa é empurrada para fora)
    for (const c of this.carros) { if (c.v < 1 || c.fantasma) continue; const cx = this.caixa(c, 0.05);
      for (const z of this.zs) if (z.vivo && !z.voo && !z.deitado && this.dentro(cx, z.x, z.z)) { this.bater(z, cx.f[0] + (Math.random() - 0.5) * 0.5, cx.f[1] + (Math.random() - 0.5) * 0.5, Math.min(1.3, c.v / 8)); this.atropelos = (this.atropelos || 0) + 1; }
      for (const s of this.pessoas) if (s.vivo && this.dentro(cx, s.x, s.z)) { const dx = s.x - cx.x, dz = s.z - cx.z, b = dx * cx.r[0] + dz * cx.r[1], sg = b >= 0 ? 1 : -1; s.x += cx.r[0] * sg * 0.15; s.z += cx.r[1] * sg * 0.15; this.empurroes = (this.empurroes || 0) + 1; } }
    this._zDesenha(cam);
  }
  _chao(x, z) { const P = this.G.piso; return P ? Math.max(0, P.y(x, z) || 0) : 0; }
  // tira os atores (os carros podem ficar: viram os carros batidos)
  limparAtores() {
    for (const s of this.pessoas) s.pers?.remover(); this.pessoas.length = 0; this.zs.length = 0;
    for (const k of ['torso', 'head', 'arm', 'leg', 'longe', 'pedB', 'pedP']) { const m = this.vis[k]; this.G.scene.remove(m); m.geometry.dispose(); m.dispose?.(); }
    for (const m of this.vis.materiais) m.dispose();
  }
  removerCarro(c) { this.G.scene.remove(c.raiz); liberarCarro(c.raiz); this.carros = this.carros.filter(o => o !== c); }
}
