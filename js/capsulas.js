// maos-v24 — CÁPSULAS (estojos) ejetadas: a cada tiro (pistola, submetralhadora, carabina, fuzil semiautomático) uma cápsula sai pela
// janela de ejeção para a direita e para cima, gira, cai, quica no chão e some depois de uns segundos. Escopeta de bomba e fuzil de
// ferrolho ejetam na AÇÃO (bombada/ferrolho), o revólver não ejeta no tiro (as 6 caem juntas ao abrir o tambor na recarga) e a dupla
// solta os 2 cartuchos ao abrir os canos.
// Barato no Leve: pool FIXO (não cresce: a mais velha é reaproveitada), uma geometria e um material compartilhados, sem física de verdade:
// queda simples + quique na altura do chão sob os pés (o jogador está em pé no chão; com o chão mais alto/baixo a cápsula some antes).
// Som: amostra por piso no 1º quique (v27), tilintar sintetizado baixo nos seguintes.
// v27: malhas de verdade por calibre (game/models/capsulas/capsula_<cal>.glb.txt: eixo +z, origem no meio, escala 1; o cartucho 12 vira
// UMA geometria com cor por vértice — plástico + base de latão, 1 chamada de desenho). Até carregar: o cilindro escalado de antes.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const N_CAPSULAS = 16;
const G_ = 9.8;
// medidas (m): comprimento, raio, cor (latão; cartucho de escopeta = plástico vermelho com base de latão: só a cor muda)
const TIPO = { '9mm': [0.019, 0.0049, 0xb08a3c], '38': [0.029, 0.0048, 0xb08a3c], '45': [0.023, 0.006, 0xb08a3c], '12': [0.065, 0.0105, 0x8a2a22],
  '556': [0.045, 0.0048, 0xb08a3c], '762': [0.051, 0.006, 0xb08a3c] };

export class Capsulas {
  constructor(scene, audio, nivel = 'leve') {
    this.audio = audio; this.lista = []; this.criadas = 0; this.ejetadas = 0;
    const geo = new THREE.CylinderGeometry(1, 1, 1, nivel === 'leve' ? 6 : 10); geo.rotateX(Math.PI / 2); this.cil = geo; // eixo da cápsula = z
    const mat = (vc) => nivel === 'leve' ? new THREE.MeshLambertMaterial({ color: 0xffffff, vertexColors: vc }) : new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.85, roughness: 0.35, vertexColors: vc });
    this.mat = mat(false); this.matCal = mat(true);
    this.grupo = new THREE.Group(); this.grupo.name = 'capsulas'; scene.add(this.grupo);
    // maos-v29: desenho instanciado — 1 InstancedMesh por forma (cilindro provisório + 1 por calibre), em vez de 1 malha (e 1 material) por
    // cápsula: com 14 cápsulas no ar eram 14 chamadas de desenho; agora 1 por calibre em uso. O movimento continua igual, em c.m (Object3D
    // com .geometry/.visible, como a malha de antes): a cada quadro as matrizes das cápsulas vivas vão para a instância da sua forma.
    this.inst = { cil: this._instancia(geo, this.mat, 'cil') };
    for (const cal of Object.keys(TIPO)) this.inst[cal] = this._instancia(geo, this.matCal, cal); // geometria do calibre entra ao carregar
    this.geos = {}; this._carrega(); // v27
    for (let i = 0; i < N_CAPSULAS; i++) {
      const m = new THREE.Object3D(); m.visible = false; m.geometry = geo; this.criadas++;
      this.lista.push({ m, v: new THREE.Vector3(), w: new THREE.Vector3(), vida: 0, chao: 0, quiques: 0, k: 'cil', cor: 0xb08a3c });
    }
    this._i = 0;
  }
  _instancia(geo, mat, nome) {
    const im = new THREE.InstancedMesh(geo, mat, N_CAPSULAS); im.name = 'capsulas:' + nome; im.count = 0; im.visible = false; im.frustumCulled = false;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (nome === 'cil') { im.setColorAt(0, _c.set(0xffffff)); im.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    this.grupo.add(im); return im;
  }
  // maos-v29: matrizes das cápsulas vivas → instâncias (chamado no fim de update e ao ejetar)
  _desenha() {
    for (const k in this.inst) this.inst[k].count = 0;
    for (const c of this.lista) {
      if (c.vida <= 0 || !c.m.visible) continue;
      const im = this.inst[c.k], i = im.count++; c.m.updateMatrix(); im.setMatrixAt(i, c.m.matrix); if (c.k === 'cil') im.setColorAt(i, _c.set(c.cor));
    }
    for (const k in this.inst) { const im = this.inst[k]; im.visible = im.count > 0; if (im.count) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } }
  }
  // v27: baixa as 6 malhas (≈40 KB) uma vez; cada uma vira uma geometria com cor por vértice (a cor do material de cada parte)
  _carrega(base = 'models/capsulas/') {
    const L = new GLTFLoader();
    for (const cal of Object.keys(TIPO)) fetch(base + 'capsula_' + cal + '.glb.txt').then(r => r.ok ? r.text() : Promise.reject(r.status)).then(t => {
      const b = atob(t.trim()), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
      return new Promise((ok, falha) => L.parse(u.buffer, '', ok, falha)); }).then(g => {
      g.scene.updateMatrixWorld(true); const partes = [];
      g.scene.traverse(o => { if (!o.isMesh) return; const ms = Array.isArray(o.material) ? o.material : [o.material], geo0 = o.geometry;
        const grupos = geo0.groups.length ? geo0.groups : [{ start: 0, count: (geo0.index ? geo0.index.count : geo0.attributes.position.count), materialIndex: 0 }];
        for (const gr of grupos) { let q = geo0.index ? geo0.clone() : geo0.clone(); if (q.index) { q.setIndex(Array.from(q.index.array.slice(gr.start, gr.start + gr.count))); q = q.toNonIndexed(); }
          q.applyMatrix4(o.matrixWorld); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
          const c = (ms[gr.materialIndex] || ms[0]).color, n = q.attributes.position.count, cor = new Float32Array(n * 3);
          for (let i = 0; i < n; i++) { cor[i * 3] = c.r; cor[i * 3 + 1] = c.g; cor[i * 3 + 2] = c.b; } q.setAttribute('color', new THREE.BufferAttribute(cor, 3)); q.groups = []; partes.push(q); } });
      const geo = partes.length > 1 ? mergeGeometries(partes) : partes[0]; if (geo) { this.geos[cal] = geo; this.inst[cal].geometry = geo; } }).catch(() => {});
  }
  // p = ponto de saída (mundo), dir = direção da ejeção (mundo, normalizada), cal = calibre; vBase = velocidade do jogador (mundo)
  ejeta(p, dir, cal, chao, vBase) {
    const c = this.lista[this._i]; this._i = (this._i + 1) % this.lista.length; this.ejetadas++;
    const T = TIPO[cal] || TIPO['9mm'], m = c.m;
    const gv = this.geos[cal]; // v27: malha do calibre (escala 1, cor por vértice) ou o cilindro de antes
    if (gv) { m.geometry = gv; m.scale.set(1, 1, 1); c.k = cal; } // v29: instância do calibre (cor por vértice)
    else { m.geometry = this.cil; m.scale.set(T[1], T[1], T[0]); c.k = 'cil'; c.cor = T[2]; } // cilindro provisório, cor por instância
    m.position.copy(p); m.visible = true;
    m.quaternion.setFromUnitVectors(_z.set(0, 0, 1), dir);
    const sp = cal === '12' ? 1.6 : 2.6 + Math.random() * 0.8;
    c.v.copy(dir).multiplyScalar(sp); c.v.y += 1.2 + Math.random() * 0.6; if (vBase) c.v.add(vBase);
    c.w.set((Math.random() - 0.5) * 30, (Math.random() - 0.5) * 10, 20 + Math.random() * 20);
    c.vida = 3.5; c.chao = chao; c.quiques = 0; c.giro = 0; c.r = T[1]; c.s0 = gv ? 1 : T[1]; c.cart = cal === '12'; c.piso = this.piso || 'asfalto'; // v27: piso do som
    this._desenha();
  }
  update(dt) {
    for (const c of this.lista) {
      if (c.vida <= 0) continue;
      c.vida -= dt; const m = c.m;
      if (c.vida <= 0) { m.visible = false; continue; }
      c.v.y -= G_ * dt; m.position.addScaledVector(c.v, dt);
      _q.setFromEuler(_e.set(c.w.x * dt, c.w.y * dt, c.w.z * dt)); m.quaternion.multiply(_q);
      const r = (c.r || m.scale.x) * m.scale.x / (c.s0 || m.scale.x); // raio da cápsula (encolhe junto no fim)
      if (m.position.y < c.chao + r) {
        m.position.y = c.chao + r;
        if (c.v.y < -0.6) { if (c.quiques < 3 && this.audio && this.audio.capsula) this.audio.capsula(m.position, Math.min(1, -c.v.y / 4), c.cart, c.piso, c.quiques === 0); c.quiques++; }
        c.v.y = -c.v.y * 0.35; c.v.x *= 0.55; c.v.z *= 0.55; c.w.multiplyScalar(0.5);
        if (Math.abs(c.v.y) < 0.25) { c.v.y = 0; c.w.set(0, 0, 0); c.v.multiplyScalar(0.5); m.quaternion.setFromAxisAngle(_y, c.giro || (c.giro = Math.random() * 6.28)); } // deitada no chão (eixo z na horizontal)
      }
      if (c.vida < 0.5) m.scale.multiplyScalar(Math.max(0.0001, 1 - dt * 6)); // some encolhendo no fim
    }
    this._desenha();
  }
  get visiveis() { let n = 0; for (const c of this.lista) if (c.vida > 0) n++; return n; }
}
const _z = new THREE.Vector3(), _y = new THREE.Vector3(0, 1, 0), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _c = new THREE.Color();
