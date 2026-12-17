// Marcos 3D de Palhoça (Etapa 4): modelos GLB gerados (Meshy), carregados SÓ perto do jogador e liberados longe.
// - Um arquivo = 1 InstancedMesh (os 4 refletores do estádio e os 3 postos são 1 chamada de desenho cada).
// - Colisão: caixas simples calculadas da própria malha (o que fica na altura do corpo, 0,2–1,9 m), num corpo fixo à parte.
//   Não entram nos setores de física, no save nem nas mesas. Correção da prévia ("tudo quebra"): cada marco tem vida (hp); quebrou →
//   a instância some, os colisores dele saem e caem destroços do conjunto comum do mundo (o estado vale até recarregar a página).
// - Igreja Matriz: envolve o prédio do kit #12 (mesma pegada, real do OSM). As paredes do kit continuam lá dentro
//   (colisão, portas, quebra, mesas e loot iguais); o modelo é só a "casca" de fora, sem colisor próprio. A casca some quando
//   menos de 60% das peças do prédio do kit ficam de pé (senão ficaria uma igreja inteira em volta de um prédio desmoronado).
// Lugares: tools/etapa4_marcos/lugar.mjs (retângulo livre de prédio, rua + calçada + muro, árvore e carro).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { desvanecer } from './desvanecer.js';
// streaming-v1: (1) o arquivo baixado fica guardado (texto) — liberar longe e voltar NÃO baixa de novo; (2) prefetch() baixa todos em
// segundo plano logo no começo (um por vez, o mais perto do início primeiro); (3) a textura sobe para a GPU e o programa compila ANTES
// de o marco entrar na cena; (4) se mesmo assim ele ficar pronto já dentro da visão (rede lenta), entra em PONTILHADO em 0,6 s.
const T_FADE = 0.6;
const TXT = new Map(), BAIXANDO = new Map(); // arquivo → texto (base64) já baixado / download em andamento (vale para a página toda)
function texto(file) {
  if (TXT.has(file)) return Promise.resolve(TXT.get(file));
  if (!BAIXANDO.has(file)) BAIXANDO.set(file, fetch('models/' + file + '.txt').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.text(); })
    .then((t) => { TXT.set(file, t); BAIXANDO.delete(file); return t; }, (e) => { BAIXANDO.delete(file); throw e; }));
  return BAIXANDO.get(file);
}
// main.js chama na tela inicial (depois do que é preciso para o botão Jogar): baixa todos os marcos, um por vez, o mais perto do
// início (praça) primeiro, mais as texturas .jpg ao lado (ficam no cache do navegador / service worker)
let _pref = null;
export function prefetchMarcos(x = 176, z = -2) {
  if (_pref) return _pref;
  const fs = [...new Set(DEFS.slice().sort((a, b) => Math.hypot((a.x ?? 116) - x, (a.z ?? -24) - z) - Math.hypot((b.x ?? 116) - x, (b.z ?? -24) - z)).map(d => d.file))];
  return (_pref = fs.reduce((pr, f) => pr.then(() => texto(f).then((t) => imagensGlb(t).forEach((u) => fetch('models/' + u).catch(() => {}))).catch(() => {})), Promise.resolve()));
}
// integracao-7: os marcos a menos de r m de (x, z), já baixados (a cena de abertura passa pela igreja e pela praça)
export function prefetchMarcosPerto(x, z, r) {
  const fs = [...new Set(DEFS.filter(d => Math.hypot((d.x ?? 116) - x, (d.z ?? -24) - z) < r).map(d => d.file))];
  return Promise.all(fs.map((f) => texto(f).then((t) => Promise.all(imagensGlb(t).map((u) => fetch('models/' + u).catch(() => {}))))));
}
// nomes das imagens externas (uri) do GLB em base64 (só o cabeçalho JSON)
function imagensGlb(t) {
  try { const cab = atob(t.slice(0, 32)); const n = cab.charCodeAt(12) | cab.charCodeAt(13) << 8 | cab.charCodeAt(14) << 16 | cab.charCodeAt(15) << 24;
    const tam = Math.ceil((20 + n) / 3) * 4, j = JSON.parse(atob(t.slice(0, tam)).slice(20, 20 + n));
    return (j.images || []).map(im => im.uri).filter(Boolean); } catch (e) { return []; }
}

const DEFS = [
  { id: 'igreja', nome: 'Igreja Matriz Senhor Bom Jesus de Nazaré', file: 'igreja_matriz.glb', bld: 12, frente: [116.1, -23.7], alcance: 320, colisao: false }, // fachada para a Av. Barão do Rio Branco
  { id: 'estatua', nome: 'Réplica da Estátua da Liberdade (loja de departamentos)', file: 'estatua_replica.glb', x: 89.2, z: -317.5, ry: -2.601, alcance: 340 },
  { id: 'relogio', nome: 'Relógio de sol · Praça 7 de Setembro', file: 'relogio_sol.glb', x: 174.9, z: -18.9, ry: -0.231, s: [1.3, 1.3, 1.3], alcance: 100 },
  { id: 'posto1', nome: 'Posto de combustível', file: 'posto_cobertura.glb', x: 201.8, z: -404.6, ry: -1.759, s: [1.4, 1, 1.4], alcance: 160 },
  { id: 'posto2', nome: 'Posto de combustível', file: 'posto_cobertura.glb', x: 50.5, z: -341.8, ry: 2.961, s: [1.4, 1, 1.4], alcance: 160 },
  { id: 'posto3', nome: 'Posto de combustível', file: 'posto_cobertura.glb', x: -322.6, z: -24.9, ry: 1.167, s: [1.4, 1, 1.4], alcance: 160 },
  { id: 'refletor0', nome: 'Estádio Renato Silveira (refletor)', file: 'refletor_estadio.glb', x: 406.3, z: -40.6, alcance: 320, mira: [428, -54.7] },
  { id: 'refletor1', nome: 'Estádio Renato Silveira (refletor)', file: 'refletor_estadio.glb', x: 432.9, z: -34.0, alcance: 320, mira: [428, -54.7] },
  { id: 'refletor2', nome: 'Estádio Renato Silveira (refletor)', file: 'refletor_estadio.glb', x: 422.0, z: -73.4, alcance: 320, mira: [428, -54.7] },
  { id: 'refletor3', nome: 'Estádio Renato Silveira (refletor)', file: 'refletor_estadio.glb', x: 447.1, z: -64.5, alcance: 320, mira: [428, -54.7] },
  { id: 'bombeiros', nome: 'Caminhão dos Bombeiros', file: 'caminhao_bombeiros.glb', x: 7.7, z: 253.9, ry: 1.264 + Math.PI / 2, s: [1.25, 1.25, 1.25], alcance: 130 },
];

const HP = { estatua: 800, relogio: 300, posto: 1500, refletor: 700, bombeiros: 1200 };
const ZERO = new THREE.Matrix4().makeScale(0, 0, 0);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0);

export class Marcos {
  constructor(game) {
    this.g = game; this.W = game.world; this.Q = game.Q;
    this.loader = new GLTFLoader();
    this.files = new Map(); // arquivo → { defs, state: 'off'|'loading'|'on', mesh, cols: [], promise }
    for (const d of DEFS) {
      d.alcance = Math.min(d.alcance, this.Q.viewDist + 110); // Leve baixa menos (só o que logo pode aparecer)
      if (d.id === 'igreja' && this.W.map.marcos && Number.isInteger(this.W.map.marcos.igreja)) d.bld = this.W.map.marcos.igreja; // mapa v2: índice gravado pelo gerador
      if (d.bld !== undefined) this._fitBuilding(d);
      if (d.mira) d.ry = Math.atan2(d.mira[0] - d.x, d.mira[1] - d.z);
      d.hp = HP[d.id.replace(/\d+$/, '')] || 800; d.gone = false;
      let f = this.files.get(d.file); if (!f) this.files.set(d.file, f = { file: d.file, defs: [], state: 'off', mesh: null, cols: [], promise: null });
      f.defs.push(d);
    }
    this.list = DEFS; this.t = 0; this.body = null; 
    // nomes no diagnóstico (rótulos, lista de teletransporte, "o que está na mira")
    const dg = game.diag;
    if (dg && dg.pts) for (const d of DEFS) { if (d.id.startsWith('refletor') && d.id !== 'refletor0') continue; const [lat, lon] = dg.xz2ll(d.x, d.z); dg.pts.push({ name: d.nome, cat: 'Marco 3D', x: d.x, z: d.z, lat, lon }); }
  }
  // igreja: centro, ângulo e escala pela caixa orientada do prédio do kit (pegada real do OSM); fachada virada para a rua mais perto
  _fitBuilding(d) {
    const P = this.W.map.buildings[d.bld].p, n = P.length; let best = null; // índice do map.json (o do mundo pode ser outro)
    for (let e = 0; e < n; e++) {
      const a = P[e], q = P[(e + 1) % n], L = Math.hypot(q[0] - a[0], q[1] - a[1]); if (L < 1) continue;
      const ux = (q[0] - a[0]) / L, uz = (q[1] - a[1]) / L;
      let s0 = 1e9, s1 = -1e9, t0 = 1e9, t1 = -1e9;
      for (const p of P) { const s = p[0] * ux + p[1] * uz, t = -p[0] * uz + p[1] * ux; s0 = Math.min(s0, s); s1 = Math.max(s1, s); t0 = Math.min(t0, t); t1 = Math.max(t1, t); }
      const A = (s1 - s0) * (t1 - t0);
      if (!best || A < best.A) best = { A, ux, uz, ls: s1 - s0, lt: t1 - t0, cs: (s0 + s1) / 2, ct: (t0 + t1) / 2 };
    }
    let { ux, uz, ls, lt, cs, ct } = best;
    if (lt > ls) { [ls, lt] = [lt, ls]; const t = ux; ux = -uz; uz = t; const c = cs; cs = ct; ct = -c; } // eixo longo em u
    d.x = cs * ux - ct * uz; d.z = cs * uz + ct * ux;
    // o modelo tem 15,4 m (x) × 27,1 m (z): z do modelo vai no eixo longo; +3% para as paredes do kit ficarem por dentro
    let fx = ux, fz = uz;
    const e1 = [d.x + ux * ls / 2, d.z + uz * ls / 2], e2 = [d.x - ux * ls / 2, d.z - uz * ls / 2];
    const dist = (e) => d.frente ? Math.hypot(e[0] - d.frente[0], e[1] - d.frente[1]) : this.W.nearestRoad(e[0], e[1], 80).d;
    if (dist(e2) < dist(e1)) { fx = -ux; fz = -uz; }
    d.ry = Math.atan2(fx, fz);
    d.s = [lt / 15.4 * 1.06, 1.45, ls / 27.1 * 1.04];
  }
  // carrega/libera conforme a distância (a cada 0,5 s) e mostra só o que está dentro da visão
  update(dt, px, pz, viewDist) {
    this.t -= dt;
    if (this.t <= 0) {
      this.t = 0.5;
      for (const f of this.files.values()) {
        let dmin = 1e9, alc = 0; for (const d of f.defs) { dmin = Math.min(dmin, Math.hypot(d.x - px, d.z - pz)); alc = Math.max(alc, d.alcance); }
        f.dmin = dmin;
        if (dmin < alc && (f.state === 'off' || f.state === 'err' && TXT.has(f.file))) this._load(f);
        else if (dmin > alc + 90 && f.state === 'on') this._unload(f);
      }
      this._igreja();
    }
    for (const f of this.files.values()) if (f.mesh) {
      let vis = false; for (const d of f.defs) if (Math.hypot(d.x - px, d.z - pz) < viewDist + d.rad) { vis = true; break; }
      f.mesh.visible = vis;
      const u = f.U.value; if (u.x < 1) u.x = vis ? Math.min(1, u.x + dt / T_FADE) : 1; // pronto fora da visão = inteiro de uma vez
    }
  }
  // para as ferramentas de captura: carrega tudo que fica perto de (x, z) e espera
  preload(x, z) {
    const ps = [];
    for (const f of this.files.values()) { if (f.defs.some(d => Math.hypot(d.x - x, d.z - z) < d.alcance)) { if (f.state === 'off') this._load(f); if (f.promise) ps.push(f.promise); } }
    return Promise.all(ps);
  }
  _load(f) {
    f.state = 'loading';
    // O artifact do claude.ai não serve .glb: o modelo vai como GLB em base64 (.glb.txt) e a textura como .jpg ao lado
    // (gerados por tools/pub/glb_para_artifact.py a partir dos .glb originais).
    const falhou = (e) => { console.warn('marco não carregou', f.file, e?.message || e); f.state = 'err'; };
    f.promise = texto(f.file)
      .then((t) => {
        const s = atob(t.trim()), u = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
        return new Promise((ok, erro) => this.loader.parse(u.buffer, 'models/', ok, erro));
      })
      .then((gltf) => { try { return this._build(f, gltf); } catch (e) { console.warn('marco', f.file, e); f.state = 'off'; } }, falhou);
  }
  _build(f, gltf) {
    let src = null; gltf.scene.updateMatrixWorld(true); gltf.scene.traverse((o) => { if (o.isMesh && !src) src = o; });
    const geo = src.geometry.clone(); geo.applyMatrix4(src.matrixWorld); geo.computeBoundingBox(); geo.computeBoundingSphere();
    const sm = src.material;
    let mat;
    if (this.Q.level === 0) mat = new THREE.MeshLambertMaterial({ map: sm.map || null, color: sm.color || 0xffffff }); // Leve: sem PBR
    else { mat = sm; mat.roughness = Math.max(0.75, mat.roughness ?? 1); mat.metalness = 0; mat.envMapIntensity = 0.6; }
    if (mat.map) { mat.map.anisotropy = this.Q.level === 0 ? 2 : 4; }
    if (this.Q.level === 0 && sm !== mat) sm.dispose();
    f.U = { value: new THREE.Vector4(0, 0, 0, 0) }; desvanecer(mat, f.U, { modo: 'valor', chave: 'marco' });
    const mesh = new THREE.InstancedMesh(geo, mat, f.defs.length);
    f.defs.forEach((d, i) => {
      const s = d.s || [1, 1, 1];
      _m.compose(_p.set(d.x, 0, d.z), _q.setFromAxisAngle(_y, d.ry || 0), _s.set(s[0], s[1], s[2]));
      mesh.setMatrixAt(i, d.gone ? ZERO : _m);
      const bb = geo.boundingBox; d.rad = Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * Math.max(s[0], s[2]) / 2;
      d.alt = (bb.max.y - bb.min.y) * s[1];
    });
    mesh.computeBoundingSphere();
    mesh.castShadow = mesh.receiveShadow = this.Q.level >= 1;
    mesh.name = 'marco:' + f.file; mesh.userData.pzFade = { u: f.U, valor: true };
    // textura na GPU e programa compilado antes de entrar na cena (sem engasgo na 1ª vez que aparece)
    const R = this.g.renderer, sc = this.g.scene, pronto = () => { if (f.state !== 'loading') { mesh.geometry.dispose(); mesh.material.map?.dispose(); mesh.material.dispose(); return; } this._entra(f, mesh); };
    try { if (mat.map && R) R.initTexture(mat.map); } catch (e) {}
    if (R && R.compileAsync && this.g.camera) return R.compileAsync(mesh, this.g.camera, sc).then(pronto, pronto);
    pronto();
  }
  _entra(f, mesh) {
    this.g.scene.add(mesh); f.mesh = mesh; f.state = 'on';
    // colisão
    const R = this.g.player.R, rw = this.g.rw;
    if (!this.body) this.body = rw.createRigidBody(R.RigidBodyDesc.fixed());
    const boxes = this._boxes(mesh.geometry);
    for (const d of f.defs) {
      if (d.colisao === false || d.gone) continue;
      const s = d.s || [1, 1, 1], q = _q.setFromAxisAngle(_y, d.ry || 0);
      for (const b of boxes) {
        const c = _p.set(b.cx * s[0], b.cy * s[1], b.cz * s[2]).applyQuaternion(q);
        const col = rw.createCollider(R.ColliderDesc.cuboid(b.hx * s[0], b.hy * s[1], b.hz * s[2]).setTranslation(d.x + c.x, c.y, d.z + c.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }), this.body);
        this.W.owner.set(col.handle, { type: 'marco', ref: d }); f.cols.push(col); col.marco = d;
      }
    }
    f.state = 'on';
  }
  // caixas de colisão: grade de 0,75 m no chão marcando onde há triângulo na altura do corpo; junta células vizinhas em retângulos
  _boxes(geo) {
    const pos = geo.attributes.position, idx = geo.index, bb = geo.boundingBox, C = 0.75;
    const nx = Math.max(1, Math.ceil((bb.max.x - bb.min.x) / C)), nz = Math.max(1, Math.ceil((bb.max.z - bb.min.z) / C));
    const occ = new Uint8Array(nx * nz), top = new Float32Array(nx * nz);
    const n = idx ? idx.count : pos.count, v = [0, 0, 0].map(() => new THREE.Vector3());
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k);
      const y0 = Math.min(v[0].y, v[1].y, v[2].y), y1 = Math.max(v[0].y, v[1].y, v[2].y);
      if (y1 < 0.2 || y0 > 1.9) continue;
      const x0 = Math.min(v[0].x, v[1].x, v[2].x), x1 = Math.max(v[0].x, v[1].x, v[2].x), z0 = Math.min(v[0].z, v[1].z, v[2].z), z1 = Math.max(v[0].z, v[1].z, v[2].z);
      const i0 = Math.max(0, Math.floor((x0 - bb.min.x) / C)), i1 = Math.min(nx - 1, Math.floor((x1 - bb.min.x) / C));
      const j0 = Math.max(0, Math.floor((z0 - bb.min.z) / C)), j1 = Math.min(nz - 1, Math.floor((z1 - bb.min.z) / C));
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) { occ[b * nx + a] = 1; }
    }
    // altura de cada célula ocupada: topo dos triângulos que passam por ela (limitado a 6 m: acima disso não importa)
    for (let i = 0; i < n; i += 3) {
      for (let k = 0; k < 3; k++) v[k].fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k);
      const y1 = Math.min(6, Math.max(v[0].y, v[1].y, v[2].y)), y0 = Math.min(v[0].y, v[1].y, v[2].y); if (y0 > 6) continue;
      const x0 = Math.min(v[0].x, v[1].x, v[2].x), x1 = Math.max(v[0].x, v[1].x, v[2].x), z0 = Math.min(v[0].z, v[1].z, v[2].z), z1 = Math.max(v[0].z, v[1].z, v[2].z);
      const i0 = Math.max(0, Math.floor((x0 - bb.min.x) / C)), i1 = Math.min(nx - 1, Math.floor((x1 - bb.min.x) / C));
      const j0 = Math.max(0, Math.floor((z0 - bb.min.z) / C)), j1 = Math.min(nz - 1, Math.floor((z1 - bb.min.z) / C));
      for (let a = i0; a <= i1; a++) for (let b = j0; b <= j1; b++) if (occ[b * nx + a]) top[b * nx + a] = Math.max(top[b * nx + a], y1);
    }
    const out = [], used = new Uint8Array(nx * nz);
    for (let b = 0; b < nz; b++) for (let a = 0; a < nx; a++) {
      if (!occ[b * nx + a] || used[b * nx + a]) continue;
      let a1 = a; while (a1 + 1 < nx && occ[b * nx + a1 + 1] && !used[b * nx + a1 + 1]) a1++;
      let b1 = b; grow: while (b1 + 1 < nz) { for (let k = a; k <= a1; k++) if (!occ[(b1 + 1) * nx + k] || used[(b1 + 1) * nx + k]) break grow; b1++; }
      let h = 0; for (let j = b; j <= b1; j++) for (let k = a; k <= a1; k++) { used[j * nx + k] = 1; h = Math.max(h, top[j * nx + k]); }
      const x0 = bb.min.x + a * C, x1 = bb.min.x + (a1 + 1) * C, z0 = bb.min.z + b * C, z1 = bb.min.z + (b1 + 1) * C;
      h = Math.max(1.9, h);
      out.push({ cx: (x0 + x1) / 2, cy: h / 2, cz: (z0 + z1) / 2, hx: (x1 - x0) / 2, hy: h / 2, hz: (z1 - z0) / 2 });
    }
    return out;
  }
  // ---------------------------------------------------------------- quebra
  hit(d, dmg, point, dir, force) {
    if (!d || d.gone) return false;
    d.hp -= dmg; this.g.fx.burst(point, 6, 0xbbbbbb, 3, 0.18);
    if (d.hp > 0) return false;
    this.quebrar(d, dir, force); return true;
  }
  quebrar(d, dir, force = 4) {
    if (!d || d.gone) return; d.gone = true; d.hp = 0;
    const f = this.files.get(d.file), W = this.W;
    if (f && f.mesh) { f.mesh.setMatrixAt(f.defs.indexOf(d), ZERO); f.mesh.instanceMatrix.needsUpdate = true; }
    if (f) f.cols = f.cols.filter(c => { if (c.marco !== d) return true; W.owner.delete(c.handle); this.g.rw.removeCollider(c, false); return false; });
    const r = d.rad || 2, h = d.alt || 4, p = new THREE.Vector3(d.x, Math.min(h / 2, 3), d.z), col = new THREE.Color(0x9a9a92), up = dir || new THREE.Vector3(0, 1, 0);
    this.g.fx.burst(p, 20, 0xbbbbbb, 5, 0.3);
    for (let k = 0; k < 10 && W.debrisPlain.room() > 4; k++) {
      const s = 0.25 + Math.random() * Math.min(1.2, r * 0.25);
      W._spawnDebris(d.x + (Math.random() - 0.5) * r, 0.3 + Math.random() * Math.min(h, 5), d.z + (Math.random() - 0.5) * r, new THREE.Quaternion().setFromAxisAngle(_y, Math.random() * 6.28), s, s * (0.5 + Math.random()), s, col.clone(), W.debrisPlain, up, force, false);
    }
    if (this.g.audio) { this.g.audio.crumble(p, 1); this.g.audio.metal(p); }
    this.g.noise && this.g.noise(p, 50);
  }
  explode(pos, radius, power) {
    for (const d of this.list) { if (d.gone || d.colisao === false) continue; const f = this.files.get(d.file); if (!f || f.state !== 'on') continue;
      const dd = Math.hypot(d.x - pos.x, d.z - pos.z) - (d.rad || 1); if (dd > radius) continue;
      const k = 1 - Math.max(0, dd) / radius; this.hit(d, power * 1.6 * k, new THREE.Vector3(d.x, 1, d.z), new THREE.Vector3(d.x - pos.x, 1, d.z - pos.z).normalize(), 9 * k + 3); }
  }
  // casca da igreja: some quando o prédio do kit lá dentro perdeu mais de 40% das peças
  _igreja() {
    for (const d of this.list) { if (d.bld === undefined || d.gone) continue;
      if (!d.chs) d.chs = this.W.chunks.filter(c => c.b === d.bld);
      if (!d.chs.length) continue; let vivas = 0; for (const c of d.chs) if (c.alive) vivas++;
      if (vivas / d.chs.length < 0.6) this.quebrar(d, null, 3); }
  }
  _unload(f) {
    for (const c of f.cols) { this.W.owner.delete(c.handle); this.g.rw.removeCollider(c, true); }
    f.cols = [];
    if (f.mesh) { this.g.scene.remove(f.mesh); f.mesh.geometry.dispose(); const m = f.mesh.material; if (m.map) m.map.dispose(); m.dispose(); f.mesh.dispose?.(); f.mesh = null; }
    f.state = 'off'; f.promise = null;
  }
  // nome do marco mais perto (para o diagnóstico)
  nearest(x, z) { let b = null; for (const d of DEFS) { const dd = Math.hypot(d.x - x, d.z - z); if (!b || dd < b.d) b = { d: dd, nome: d.nome }; } return b; }
}
