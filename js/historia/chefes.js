// historia-v1 — chefes (zumbis com nome) no mundo: criação, malha própria (procedural, cores por vértice, 1 material + 1 do coto)
// e a IA do Gordão da Rodoviária. Os chefes entram na MESMA lista dos zumbis (zombies.js): física, sentidos, dano por lugar, cadáver
// e desenho distante continuam os de sempre; aqui ficam só o que é deles (corpo maior, golpe, habilidade).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CHEFES } from './chefes_dados.js';
import { pose, novasMatrizes, COTO } from './zumbi_pose.js';
import { carregarPersonagem, Personagem } from './chefe_modelo.js';
import { instalarNovos } from './chefes_novos.js';

const _M = novasMatrizes(), _b = new THREE.Matrix4(), _l = new THREE.Matrix4(), _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _c = new THREE.Color(), _Zp = new THREE.Vector3(0, 0, 1), _qI = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();

// caixa/esfera com cor por vértice, no espaço da parte
function caixa(w, h, d, x, y, z, cor) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return pinta(g, cor); }
function bola(r, x, y, z, sx, sy, sz, cor) { const g = new THREE.SphereGeometry(r, 10, 7); g.scale(sx, sy, sz); g.translate(x, y, z); return pinta(g, cor); }
function pinta(g, cor) { g = g.index ? g.toNonIndexed() : g; const n = g.attributes.position.count, a = new Float32Array(n * 3); _c.set(cor);
  for (let i = 0; i < n; i++) { a[i * 3] = _c.r; a[i * 3 + 1] = _c.g; a[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); delete g.attributes.uv; return g; }

// Gordão: regata manchada curta, barriga de fora, pochete, papada, bermuda azul, canelas e chinelos. 6 partes = 6 malhas.
function geometriasGordao(C) {
  const torso = mergeGeometries([
    caixa(0.5, 0.42, 0.28, 0, 0.12, 0, C.regata),            // regata (curta)
    caixa(0.2, 0.12, 0.02, -0.08, 0.16, 0.145, C.mancha),    // mancha de molho
    caixa(0.5, 0.26, 0.26, 0, -0.2, 0, C.pele),              // cintura
    bola(0.3, 0, -0.12, 0.1, 0.95, 0.85, 0.85, C.pele),      // barriga para a frente
    caixa(0.5, 0.06, 0.29, 0, -0.32, 0, C.calca),            // cós da bermuda
    caixa(0.2, 0.1, 0.08, 0.1, -0.28, 0.27, C.pochete),      // pochete
  ]);
  const cabeca = mergeGeometries([
    caixa(0.28, 0.3, 0.28, 0, 0, 0, C.pele),
    caixa(0.26, 0.09, 0.2, 0, -0.17, 0.03, C.pele),          // papada
    caixa(0.2, 0.03, 0.02, 0, 0.0, 0.145, 0x2a1d17),          // sobrancelha
    caixa(0.24, 0.04, 0.04, 0, -0.08, 0.14, 0x5a2b2b),        // boca aberta
  ]);
  const braco = mergeGeometries([caixa(0.16, 0.2, 0.15, 0, -0.08, 0, C.regata), caixa(0.14, 0.5, 0.14, 0, -0.41, 0, C.pele)]);
  const perna = mergeGeometries([caixa(0.21, 0.42, 0.21, 0, -0.21, 0, C.calca), caixa(0.16, 0.4, 0.16, 0, -0.62, 0, C.pele),
    caixa(0.18, 0.04, 0.3, 0, -0.83, 0.05, C.chinelo)]);
  return [torso, cabeca, braco, braco, perna, perna];
}

export class Chefes {
  constructor(G, sons) {
    this.G = G; this.sons = sons;
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.matCoto = new THREE.MeshLambertMaterial({ color: 0x4a0b0b });
    this.modelos = {}; // id → { raiz, partes[6] }
    this.chinelos = []; this.mChinelo = null; // historia-v2: chinelos da Vovó (no ar ou no chão; 1 malha instanciada)
    const Z = G.zombies; const ant = Z.aoDesenhar; Z.aoDesenhar = (dt, player, vd) => { ant?.(dt, player, vd); this.desenhar(dt, player, vd); };
  }
  _modelo(id) {
    if (this.modelos[id]) return this.modelos[id];
    const D = CHEFES[id], geos = geometriasGordao(D.cores), raiz = new THREE.Group(); raiz.name = 'chefe_' + id;
    const partes = geos.map((g) => { const m = new THREE.Mesh(g, this.mat); m.matrixAutoUpdate = false; m.castShadow = this.G.Q.level > 0; raiz.add(m); return m; });
    raiz.visible = false; this.G.scene.add(raiz);
    return (this.modelos[id] = { raiz, partes });
  }
  // cria o chefe na lista de zumbis (perto de x, z)
  criar(id, x, z) {
    const D = CHEFES[id], Z = this.G.zombies;
    const c = Z._make(x, z);
    Object.assign(c, { hp: D.vida, vidaMax: D.vida, runner: false, speed: D.andar, chefe: { id, nome: D.nome, perfil: D.perfil, esc: D.esc, capsula: D.capsula, cadaver: D.cadaver, cores: { pele: D.cores.pele, calca: D.cores.calca }, ctl: this } });
    c.hab = { cd: 4, carga: 0, golpe: 0, gemido: 3 };
    if (id === 'cobrador' && this.G.historia?.s?.roubo) c.hab.roubo = this.G.historia.s.roubo; // roubo gravado volta com ele
    Z.list.push(c); this._modelo(id);
    if (D.modelo) this._personagem(c, D);
    return c;
  }
  // historia-v2: personagem do Meshy (carrega em segundo plano; até chegar, fica o de caixas)
  _personagem(c, D) {
    const leve = this.G.Q.level === 0;
    carregarPersonagem(D.modelo.arquivo, leve).then((base) => {
      if (c.removido) return;
      const P = c.chefe.pers = new Personagem(this.G, base, D.modelo); this.tris = base.tris; (this.pers || (this.pers = new Set())).add(c);
      c.poseOsso = (M) => P.matrizes(M, c.corte);
      for (const k in c.corte || {}) if (c.corte[k]) P.cortar(k);
      P.tocar('andar');
    }).catch((e) => console.warn('chefe: modelo', D.modelo.arquivo, e.message));
  }
  // ---------------------------------------------------------------- IA (por passo dos zumbis ativos; true = já cuidou do movimento)
  quadro(a, dt, player, Z) {
    const D = CHEFES[a.chefe.id]; if (a.chefe.id === 'vovo') return this._vovo(a, dt, player, D);
    const f = this['_' + a.chefe.id]; if (a.chefe.id !== 'gordao') return f ? f.call(this, a, dt, player, D) : false;
    const body = a.body, v = body.linvel(), H = a.hab, B = D.arroto, G = this.G;
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (H.gemido <= 0 && d < 40) { H.gemido = 5 + Math.random() * 4; this.sons?.gemidoGrande(body.translation()); }
    if (a.stagger > 0) a.stagger -= dt;
    const vira = (tx, tz, k) => { const ty = Math.atan2(tx, tz); let dy = ty - a.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; a.yaw += dy * Math.min(1, dt * k); };
    // arroto: carregando (parado, virado para o jogador, barriga inflando) → solta
    if (H.carga > 0) {
      H.carga -= dt; vira(dx, dz, 5); body.setLinvel({ x: 0, y: Math.min(v.y, 3), z: 0 }, true); a.phase += dt * 0.5;
      if (H.carga <= 0) this._arroto(a, D, player);
      return true;
    }
    const persegue = a.state === 'chase';
    if (persegue && H.cd <= 0 && d < B.raio * 0.85 && d > 1.2 && G.player && !G.player.dead) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random() * 2; this.sons?.carga(body.translation(), B.carga); G.historia?.aviso?.('O Gordão está enchendo a barriga…', 1.2);
      return true;
    }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  }
  // andar/perseguir (igual aos outros, mais lento) — perna cortada: rasteja; perto: golpe (braço cortado = golpe mais fraco)
  _mover(a, dt, player, D, dx, dz, d, vira) {
    const body = a.body, v = body.linvel(), H = a.hab, G = this.G, persegue = a.state === 'chase';
    let spd = 0, mx = 0, mz = 0;
    if (persegue) { spd = D.perseguir; mx = dx / d; mz = dz / d; }
    else if (a.state === 'noise' && a.target) { const tx = a.target.x - a.x, tz = a.target.z - a.z, td = Math.hypot(tx, tz) || 1; spd = D.andar; mx = tx / td; mz = tz / td; if (td < 2) { a.state = 'idle'; a.target = null; } }
    if (a.rasteja) spd *= 0.4;
    if (persegue && d < D.golpe.alcance && Math.abs(player.pos.y - a.y) < 1.8) {
      spd *= 0.1;
      if (H.golpe <= 0) { H.golpe = D.golpe.intervalo; a.chefe.animT = { nome: 'ataque', t: G.time }; const k = (a.corte ? ((a.corte.bracoE ? 0 : 1) + (a.corte.bracoD ? 0 : 1)) / 2 : 1); player.hurt(Math.round(D.golpe.dano * Math.max(0.3, k)), a); G.shake(0.25); this.sons?.pisada(body.translation()); }
    }
    body.setLinvel({ x: mx * spd, y: Math.min(v.y, 3), z: mz * spd }, true);
    if (spd > 0.05) vira(mx, mz, 4);
    a.phase += dt * Math.hypot(v.x, v.z) * 2.4;
  }
  // ---------------------------------------------------------------- Vovó da Chinelada
  _vovo(a, dt, player, D) {
    const body = a.body, v = body.linvel(), H = a.hab, B = D.chinelo, G = this.G;
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    const vira = (tx, tz, k) => { const ty = Math.atan2(tx, tz); let dy = ty - a.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; a.yaw += dy * Math.min(1, dt * k); };
    const persegue = a.state === 'chase';
    // grito ao ver o jogador pela 1ª vez (parada 1,2 s, clipe de grito)
    if (persegue && !H.gritou && d < 30) { H.gritou = true; H.grito = 1.2; this.sons?.gritoVovo?.(body.translation()); G.historia?.aviso?.('VOLTA AQUI, MENINO!', 1.6); }
    if (H.grito > 0) { H.grito -= dt; vira(dx, dz, 5); body.setLinvel({ x: 0, y: Math.min(v.y, 3), z: 0 }, true); return true; }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoVovo?.(body.translation()); }
    // carga do arremesso: parada, virada para o jogador; no fim solta o chinelo (se os dois braços foram cortados, não joga mais)
    if (H.carga > 0) {
      H.carga -= dt; vira(dx, dz, 8); body.setLinvel({ x: 0, y: Math.min(v.y, 3), z: 0 }, true);
      if (H.carga <= 0) this._jogarChinelo(a, D, player);
      return true;
    }
    const temBraco = !(a.corte && a.corte.bracoE && a.corte.bracoD);
    if (persegue && temBraco && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random() * 1.2; a.chefe.animT = { nome: 'ataque', t: G.time };
      return true;
    }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  }
  // linha de visão (cabeça dela → peito do jogador), sem parede no meio
  _ve(a, player) {
    const G = this.G, R = player.R; if (!R || !G.rw) return true;
    const o = { x: a.x, y: a.y + 1.45, z: a.z }, t = { x: player.pos.x, y: player.pos.y + 1.2, z: player.pos.z };
    const dx = t.x - o.x, dy = t.y - o.y, dz = t.z - o.z, L = Math.hypot(dx, dy, dz) || 1;
    o.x += dx / L * 0.7; o.y += dy / L * 0.7; o.z += dz / L * 0.7;
    const h = G.rw.castRay(new R.Ray(o, { x: dx / L, y: dy / L, z: dz / L }), L - 1.0, true, undefined, undefined, player.col, a.body);
    return !h;
  }
  // mira perfeita: mira no ponto onde o jogador VAI estar (velocidade medida a cada quadro), voa reto
  _jogarChinelo(a, D, player) {
    const B = D.chinelo, G = this.G, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const o = new THREE.Vector3(a.x + fx * 0.55 + fz * 0.25, a.y + 1.45, a.z + fz * 0.55 - fx * 0.25);
    const pv = this._velJog || { x: 0, z: 0 }; let alvo = new THREE.Vector3(player.pos.x, player.pos.y + 1.15, player.pos.z);
    for (let k = 0; k < 3; k++) { const t = alvo.distanceTo(o) / B.vel; alvo.set(player.pos.x + pv.x * t, player.pos.y + 1.15, player.pos.z + pv.z * t); }
    const vel = alvo.sub(o).normalize().multiplyScalar(B.vel);
    this.chinelos.push({ p: o, v: vel, t: 0, voando: true, giro: Math.random() * 6, dono: a, dano: B.dano, tontura: B.tontura, lento: B.lento });
    if (this.chinelos.length > 12) this.chinelos.shift();
    this.sons?.zunido?.(o); this.arremessos = (this.arremessos || 0) + 1;
  }
  _chinelosPasso(dt, player) {
    const G = this.G, R = player.R;
    // velocidade do jogador (para a mira)
    if (this._pj) { const k = Math.min(1, dt * 8), vx = (player.pos.x - this._pj.x) / Math.max(dt, 1e-3), vz = (player.pos.z - this._pj.z) / Math.max(dt, 1e-3);
      if (Math.hypot(vx, vz) < 15) { const V = this._velJog || (this._velJog = { x: 0, z: 0 }); V.x += (vx - V.x) * k; V.z += (vz - V.z) * k; } }
    this._pj = { x: player.pos.x, z: player.pos.z };
    for (const c of this.chinelos) {
      c.t += dt;
      if (!c.voando) continue;
      const passo = c.v.clone().multiplyScalar(dt), L = passo.length();
      // parede/chão no caminho: cai ali
      if (R && G.rw && L > 0) { const h = G.rw.castRay(new R.Ray(c.p, { x: passo.x / L, y: passo.y / L, z: passo.z / L }), L, true, undefined, undefined, player.col, c.dono.body);
        if (h) { c.p.addScaledVector(passo, (h.timeOfImpact ?? h.toi) / L * 0.95); c.voando = false; c.t = 0; if (c.aoPousar) c.aoPousar(c, player); else this.sons?.tapa?.(c.p, 0.4); continue; } }
      // jogador: segmento passa a < 0,55 m do peito
      const q = new THREE.Vector3(player.pos.x, player.pos.y + 1.15, player.pos.z), w = q.clone().sub(c.p), u = Math.max(0, Math.min(1, w.dot(passo) / (L * L || 1)));
      if (!player.dead && w.sub(passo.clone().multiplyScalar(u)).length() < (c.raio || 0.55)) {
        if (c.aoAcertar) { c.aoAcertar(c, q, player); c.voando = false; c.t = 0; c.p.set(q.x, player.pos.y + 0.05, q.z); continue; }
        player.hurt(c.dano, c.dono); G.shake(0.5); this.sons?.tapa?.(q, 1);
        G.historia?.tontura?.(c.tontura, c.lento); G.historia?.aviso?.('CHINELADA!', 1.2);
        this.acertos = (this.acertos || 0) + 1; c.voando = false; c.t = 0; c.p.set(q.x, player.pos.y + 0.05, q.z); continue;
      }
      c.p.add(passo); c.giro += dt * 22; if (c.grav) c.v.y -= c.grav * dt;
      if (c.t > 3) { c.voando = false; c.t = 0; }
    }
    // no chão: some depois de 6 s
    this.chinelos = this.chinelos.filter(c => c.voando || c.t < 6);
    if (!this.chinelos.length && !this.mProj) return;
    // uma malha instanciada por tipo (chinelo, espeto…); o espeto voa alinhado com a velocidade
    const M0 = this.mProj || (this.mProj = {}), n = {};
    for (const c of this.chinelos) {
      const tipo = c.tipo || 'chinelo', M = M0[tipo] || (M0[tipo] = this._malhaProj(tipo)); if (!M) continue; const i = n[tipo] = (n[tipo] || 0);
      if (c.alinha) { if (c.voando) c.q = (c.q || new THREE.Quaternion()).setFromUnitVectors(_Zp, _w.copy(c.v).normalize()); }
      const q = c.alinha ? (c.q || _qI) : _q2.setFromEuler(_e.set(c.voando ? c.giro : 0, c.voando ? c.giro * 0.3 : c.giro, 0));
      if (!c.voando) { const y = this.G.piso ? Math.max(c.p.y - 0.6, this.G.piso.y(c.p.x, c.p.z) || 0) : c.p.y; c.p.y = Math.max(y, c.p.y - dt * 6); }
      if (i < M.instanceMatrix.count) M.setMatrixAt(i, _b.compose(c.p, q, _w.set(1, 1, 1))); n[tipo] = i + 1;
    }
    for (const t in M0) { const M = M0[t]; M.count = Math.min(n[t] || 0, 12); M.visible = M.count > 0; M.instanceMatrix.needsUpdate = true; }
    this.mChinelo = M0.chinelo || this.mChinelo;
  }
  _malhaProj(tipo) {
    let g;
    if (tipo === 'chinelo') { const sola = new THREE.BoxGeometry(0.11, 0.025, 0.27), tira = new THREE.BoxGeometry(0.09, 0.03, 0.025); tira.translate(0, 0.025, 0.03);
      g = mergeGeometries([pinta(sola, 0xd2607e), pinta(tira, 0xf0f0f0)]); }
    else if (tipo === 'espeto') { // palito + 3 pedaços de carne + ponta em brasa (ao longo de +z)
      const pal = new THREE.BoxGeometry(0.018, 0.018, 0.62), ps = [pinta(pal, 0x8a6a40)];
      for (let k = 0; k < 3; k++) ps.push(caixa(0.055, 0.05, 0.06, 0, 0, -0.05 + k * 0.09, k === 1 ? 0x6b2a18 : 0x7d3a1e));
      ps.push(caixa(0.03, 0.03, 0.06, 0, 0, 0.29, 0xff7a1a)); g = mergeGeometries(ps); }
    else if (tipo === 'anilha') { const d = new THREE.CylinderGeometry(0.23, 0.23, 0.05, 14); d.rotateX(Math.PI / 2); const f = new THREE.CylinderGeometry(0.03, 0.03, 0.06, 8); f.rotateX(Math.PI / 2);
      g = mergeGeometries([pinta(d, 0x1d1d1f), pinta(f, 0x9a9a9a)]); }
    else if (tipo === 'entulho') { const a1 = new THREE.BoxGeometry(0.42, 0.3, 0.36); a1.rotateZ(0.3); const a2 = new THREE.BoxGeometry(0.26, 0.22, 0.3); a2.rotateY(0.6); a2.translate(0.16, 0.12, 0.05);
      const fe = new THREE.BoxGeometry(0.02, 0.02, 0.5); fe.translate(-0.1, 0.1, 0); g = mergeGeometries([pinta(a1, 0x8d8a84), pinta(a2, 0x77736c), pinta(fe, 0x6a3a22)]); }
    else if (tipo === 'rede') { // malha de pesca: 6 + 6 cordas finas num quadrado de 1,3 m
      const ps = []; for (let k = 0; k < 6; k++) { const o = -0.6 + k * 0.24; ps.push(caixa(1.3, 0.015, 0.02, 0, 0, o, 0xb9a77a), caixa(0.02, 0.015, 1.3, o, 0, 0, 0xb9a77a)); }
      ps.push(caixa(0.06, 0.06, 0.06, 0.62, 0, 0.62, 0x777777), caixa(0.06, 0.06, 0.06, -0.62, 0, -0.62, 0x777777)); g = mergeGeometries(ps); }
    else if (this.malhaExtra) g = this.malhaExtra(tipo);
    if (!g) return null;
    const M = new THREE.InstancedMesh(g, tipo === 'espeto' ? this.matBrasa || (this.matBrasa = new THREE.MeshBasicMaterial({ vertexColors: true })) : this.mat, 12);
    M.frustumCulled = false; M.count = 0; this.G.scene.add(M); return M;
  }
  _arroto(a, D, player) {
    const B = D.arroto, G = this.G, p = a.body.translation(), fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    this.sons?.arroto(p, 1); G.shake(0.35, p);
    // nuvem verde em cone (partículas do fx.js, poucas)
    for (let k = 0; k < 4; k++) { _v.set(p.x + fx * (1 + k * 2), p.y + 0.9 - k * 0.15, p.z + fz * (1 + k * 2)); G.fx.burst(_v, 6, 0x7fae3a, 2.5 + k, 0.3, 0.2); }
    const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 1, frente = (dx * fx + dz * fz) / d;
    a.hab.ultimo = { t: G.time, d, frente, acertou: false };
    if (d < B.raio && frente > B.cone && !player.dead) {
      const k = 1 - 0.5 * d / B.raio; // mais perto = mais longe voa
      player.empurrar(dx / d * B.empurra * k, dz / d * B.empurra * k, B.pulo * k);
      player.hurt(B.dano, a); G.historia?.telaVerde?.(B.verde); a.hab.ultimo.acertou = true;
      G.historia?.aviso?.('ARROTO!', 1.4);
    }
    this.arrotos = (this.arrotos || 0) + 1;
  }
  aoDano(z, dmg, res) { const P = z.chefe.pers; if (P && res && res.cortou) P.cortar(res.cortou);
    if (P && !(z.chefe.animT && this.G.time - z.chefe.animT.t < 1.4)) z.chefe.animT = { nome: 'dor', t: this.G.time };
    return dmg; }
  aoMorrer(z) { if (z.hab && z.hab.roubo) { this.G.historia?.devolver?.(z.hab.roubo); z.hab.roubo = null; } this.G.historia?.chefeMorreu?.(z); if (this.mPrancha) this.mPrancha.visible = false; }
  // ---------------------------------------------------------------- desenho (depois do desenho dos zumbis comuns)
  desenhar(dt, player, vd) {
    const vis = {};
    if (this.chinelos.length || this._pj || this.G.zombies.list.some(z => z.chefe && z.chefe.id !== 'gordao')) this._chinelosPasso(dt, player);
    for (const z of this.G.zombies.list) {
      if (!z.chefe) continue; const md = this.modelos[z.chefe.id]; if (!md) continue;
      if (Math.hypot(z.x - player.pos.x, z.z - player.pos.z) > vd) continue;
      if (z.chefe.pers) { this._desenharPers(z, dt); continue; }
      vis[z.chefe.id] = true; const esc = z.chefe.esc;
      if (z.dead) {
        const p = z.body.translation(), r = z.body.rotation();
        const zz = { x: 0, y: 0, z: 0, yaw: 0, phase: 0, state: 'idle', corte: z.corte };
        pose(zz, _M, esc); _b.compose(_v.set(p.x, p.y, p.z), new THREE.Quaternion(r.x, r.y, r.z, r.w), _w.set(1, 1, 1)).multiply(_l.makeTranslation(0, -0.9 * esc[1], 0));
        for (let i = 0; i < 6; i++) _M[i].premultiply(_b);
      } else {
        pose(z, _M, esc);
        // barriga inflando no arroto: tronco engorda até +18 %
        if (z.chefe.id === 'gordao' && z.hab && z.hab.carga > 0) { const k = 1 + 0.18 * (1 - z.hab.carga / CHEFES[z.chefe.id].arroto.carga); _M[0].multiply(_l.makeScale(k, 1 + (k - 1) * 0.3, k)); }
      }
      const C = z.corte;
      for (let i = 0; i < 6; i++) { const m = md.partes[i]; m.matrix.copy(_M[i]); m.matrixWorldNeedsUpdate = true;
        const cortado = C && C[['torso', 'cabeca', 'bracoE', 'bracoD', 'pernaE', 'pernaD'][i]]; m.material = cortado ? this.matCoto : this.mat; }
    }
    for (const id in this.modelos) this.modelos[id].raiz.visible = !!vis[id];
    if (this.pers) for (const c of this.pers) if (!this.G.zombies.list.includes(c)) { c.chefe.pers.remover(); c.chefe.pers = null; c.removido = true; this.pers.delete(c); }
  }
  // historia-v2: escolhe o clipe pelo estado (morto, arroto, golpe, dor, rastejando, andando) e posa os ossos
  _desenharPers(z, dt) {
    const P = z.chefe.pers, H = z.hab || {}, D = CHEFES[z.chefe.id], ev = z.chefe.animT, t = this.G.time;
    let x = z.x, y = z.y, zz = z.z;
    if (z.dead) {
      if (z.chefe.mortoY === undefined) z.chefe.mortoY = z.y;
      const p = z.body ? z.body.translation() : null; if (p) { x = p.x; zz = p.z; } y = z.chefe.mortoY;
      if (z.rasteja) P.tocar('rasteja', { vel: 0 }); // já está de bruços: para onde está (a morte de pé faria ele levantar antes de cair)
      else P.tocar('morte', { uma: true, fade: 0.15 });
    } else if (H.grito > 0 || H.buzina > 0) P.tocar('grito', { vel: 1.2, fade: 0.15 });
    else if (H.investida > 0 || H.foge > 0) P.tocar(P.acoes.corre ? 'corre' : 'andar', { vel: H.foge > 0 ? 1.1 : 1.6, fade: 0.1 });
    else if (H.surfa > 0) P.tocar('ataque', { vel: 0, t: 0.35, fade: 0.15 }); // em cima da prancha: braços abertos, parado
    else if (H.rema > 0) P.tocar('grito', { vel: 1.4, fade: 0.1 });
    else if (H.zonzo > 0) P.tocar('dor', { vel: 0.5, fade: 0.2 });
    else if (H.carga > 0 && D.clipeCarga === 'ataque') P.tocar('ataque', { vel: 1.0 / Math.max(0.3, (D.chinelo || D.espeto || D.rede || D.arremesso || { carga: 0.7 }).carga) * 0.75, fade: 0.1 });
    else if (H.carga > 0 && D.clipeCarga === 'grito') P.tocar('grito', { vel: 1.1, fade: 0.15 });
    else if (H.carga > 0) P.tocar('arroto', { vel: 1.35, fade: 0.15 });
    else if (ev && ev.nome === 'ataque' && t - ev.t < 1.0) P.tocar('ataque', { vel: 1.3, fade: 0.12 });
    else if (z.rasteja) { const v = z.body ? z.body.linvel() : { x: 0, z: 0 }; P.tocar('rasteja', { vel: -Math.max(0.35, Math.hypot(v.x, v.z) * 1.4), fade: 0.3 }); }
    else if (ev && ev.nome === 'dor' && t - ev.t < 0.45) P.tocar('dor', { vel: 1.6, fade: 0.08 });
    else { const v = z.body ? z.body.linvel() : { x: 0, z: 0 }, s = Math.hypot(v.x, v.z); P.tocar('andar', { vel: Math.max(0.25, s / D.andar * 0.9) }); }
    P.passo(dt, x, y, zz, z.yaw);
  }
}
instalarNovos(Chefes);
export { COTO };
