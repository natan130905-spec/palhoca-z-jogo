// historia-v2 — personagem do Meshy (malha com pele + esqueleto de 24 ossos + clipes) para os chefes e sobreviventes.
// Arquivos: models/historia/<nome>.glb.txt (Médio/Alto) ou <nome>_leve.glb.txt (Leve) + <nome>_cor.jpg / _cor_leve.jpg
// (tools/historia/meshy_personagem.py). Os clipes só mexem em rotação (e no quadril): a escala dos ossos fica livre para o corte.
// - caixas de acerto por parte (as 6 do zumbi_pose.js) calculadas dos OSSOS a cada quadro → dano por parte igual ao dos outros;
// - membro cortado = osso do antebraço / da canela com escala ~0 (some com a mão / o pé) + tampa vermelho-escura no coto;
// - um AnimationMixer por personagem, troca de clipe com transição curta.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { CAIXAS, COTO } from './zumbi_pose.js';

const BASE = 'models/historia/';
const cache = new Map(); // arquivo → Promise<{ cena, clipes, tris }>
function b64(txt) { const s = atob(txt.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u.buffer; }

export function carregarPersonagem(nome, leve) {
  const arq = nome + (leve ? '_leve' : '');
  if (!cache.has(arq)) cache.set(arq, fetch(BASE + arq + '.glb.txt').then((r) => { if (!r.ok) throw new Error('sem ' + arq + ' ' + r.status); return r.text(); })
    .then((t) => new Promise((ok, falha) => new GLTFLoader().parse(b64(t), BASE, ok, falha))).then((g) => {
      let tris = 0;
      g.scene.traverse((o) => { if (o.isSkinnedMesh) { tris += o.geometry.index.count / 3; const m0 = o.material;
        o.material = new THREE.MeshLambertMaterial({ map: m0.map, side: THREE.FrontSide }); o.frustumCulled = false; } });
      return { cena: g.scene, clipes: g.animations, tris };
    }));
  return cache.get(arq);
}

// partes → ossos (início, fim) e meia-largura / meia-profundidade da caixa em metros (escala 1 do personagem)
const OSSOS = [['Hips', 'neck'], ['Head', 'head_end'], ['LeftArm', 'LeftHand'], ['RightArm', 'RightHand'], ['LeftUpLeg', 'LeftFoot'], ['RightUpLeg', 'RightFoot']];
const CORTE = { bracoE: ['LeftForeArm', 'LeftArm'], bracoD: ['RightForeArm', 'RightArm'], pernaE: ['LeftLeg', 'LeftUpLeg'], pernaD: ['RightLeg', 'RightUpLeg'] };
const _X = new THREE.Vector3(1, 0, 0), _Z = new THREE.Vector3(0, 0, 1), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _qy = new THREE.Quaternion(),
  _s = new THREE.Vector3(), _baixo = new THREE.Vector3(0, -1, 0), _cima = new THREE.Vector3(0, 1, 0), _y = new THREE.Vector3(0, 1, 0);

export class Personagem {
  // dados: { escala, largura: [tronco x, tronco z, cabeça, braço, perna] (meias medidas em m) }
  constructor(G, base, dados) {
    this.G = G; this.d = dados; this.raiz = SkeletonUtils.clone(base.cena); this.raiz.scale.setScalar(dados.escala || 1);
    this.osso = {}; this.raiz.traverse((o) => { if (o.isBone || o.type === 'Object3D') this.osso[o.name] = o; if (o.isSkinnedMesh) { this.malha = o; o.castShadow = G.Q.level > 0; } });
    // tinta (historia-v3): o mesmo modelo com outro tom (sobrevivente repetido não parece gêmeo)
    if (dados.tinta && this.malha) { this.malha.material = this.malha.material.clone(); this.malha.material.color.set(dados.tinta); }
    this.mix = new THREE.AnimationMixer(this.raiz); this.acoes = {};
    for (const c of base.clipes) this.acoes[c.name] = this.mix.clipAction(c);
    this.atual = null; this.cortes = {};
    // pedaços do corte (antebraço+mão, canela+pé), feitos no tools/historia/meshy_personagem.py: saem da cena e esperam o corte
    this.pecas = {}; this.caindo = []; const tira = [];
    this.raiz.traverse((o) => { if (o.isMesh && !o.isSkinnedMesh && o.name.startsWith('peca_')) { this.pecas[o.name.slice(5)] = { geo: o.geometry, osso: o.userData.osso, c: o.userData.centro }; tira.push(o); } });
    for (const o of tira) o.parent.remove(o);
    G.scene.add(this.raiz);
  }
  // troca de clipe (vezes: 1 = toca uma vez e para no fim)
  // t = começa nesse tempo (com vel 0: pose parada daquele quadro, ex. ajoelhado no meio da 'morte')
  tocar(nome, { fade = 0.2, vel = 1, uma = false, t } = {}) {
    const a = this.acoes[nome]; if (!a) return;
    a.timeScale = vel;
    if (this.atual === a && (t === undefined || this.tAtual === t)) { // mesmo clipe: só passa a 'uma vez' (ex.: ajoelhado → cai morto dali)
      if (uma && a.loop !== THREE.LoopOnce) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } return; }
    a.reset(); a.setLoop(uma ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = uma;
    if (vel < 0) a.time = a.getClip().duration;
    if (t !== undefined) a.time = t; this.tAtual = t;
    a.play(); if (this.atual) a.crossFadeFrom(this.atual, fade, false);
    this.atual = a; this.nomeAtual = nome;
  }
  // o pedaço cortado cai do lugar exato do membro (osso × inverso do bind × bind da pele × centro) e fica no chão
  soltarPeca(parte, dir, chao) {
    const pc = this.pecas[parte], b = this.osso[pc && pc.osso], sk = this.malha && this.malha.skeleton; if (!pc || !b || !sk) return false;
    const i = sk.bones.indexOf(b); if (i < 0) return false;
    const M = new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]).multiply(this.malha.bindMatrix).multiply(new THREE.Matrix4().makeTranslation(pc.c[0], pc.c[1], pc.c[2]));
    const m = new THREE.Mesh(pc.geo, this.malha.material); m.matrixAutoUpdate = false; m.castShadow = this.malha.castShadow; this.G.scene.add(m);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); M.decompose(p, q, s);
    this.caindo.push({ m, p, q, s, v: new THREE.Vector3(dir.x * 2.2 + (Math.random() - 0.5), 1.6, dir.z * 2.2 + (Math.random() - 0.5)),
      w: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3), chao: chao + (parte.startsWith('perna') ? 0.09 : 0.06), parado: false });
    return true;
  }
  _pecasPasso(dt) {
    for (const c of this.caindo) { if (c.parado) continue;
      c.v.y -= 9.8 * dt; c.p.addScaledVector(c.v, dt); _q.setFromEuler(new THREE.Euler(c.w.x * dt, c.w.y * dt, c.w.z * dt)); c.q.premultiply(_q);
      if (c.p.y <= c.chao) { c.p.y = c.chao; c.v.multiplyScalar(0.3); c.v.y = Math.abs(c.v.y) * 0.2; c.w.multiplyScalar(0.4); if (c.v.lengthSq() < 0.05) c.parado = true; }
      c.m.matrix.compose(c.p, c.q, c.s); c.m.matrixWorldNeedsUpdate = true; }
  }
  passo(dt, x, y, z, yaw) {
    if (this.caindo.length) this._pecasPasso(dt);
    this.raiz.position.set(x, y, z); this.raiz.rotation.set(0, yaw, 0);
    this.mix.update(dt);
    if (this.aposMix) this.aposMix(dt); // camada feita no código por cima do clipe (olhar em volta, falar, tremer)
    for (const p in this.cortes) { const o = this.osso[CORTE[p][0]]; if (o) o.scale.setScalar(0.001); }
    this.raiz.updateMatrixWorld(true);
  }
  cortar(parte) {
    const c = CORTE[parte]; if (!c || this.cortes[parte]) return; this.cortes[parte] = true;
    const filho = this.osso[c[0]], pai = this.osso[c[1]]; if (!filho || !pai) return;
    // tampa do coto: no lugar da junta (cotovelo / joelho), filha do osso de cima (unidades do osso = cm do Meshy)
    const k = parte.startsWith('perna') ? 7.5 : 5.5;
    const tampa = new THREE.Mesh(Personagem.geoTampa || (Personagem.geoTampa = new THREE.SphereGeometry(1, 8, 6)), Personagem.matTampa || (Personagem.matTampa = new THREE.MeshLambertMaterial({ color: 0x4a0b0b })));
    tampa.position.copy(filho.position); tampa.scale.set(k, k * 0.55, k); pai.add(tampa);
  }
  // matrizes das 6 caixas de acerto (mesmo formato do zumbi_pose.pose) a partir dos ossos já posados
  matrizes(M, corte) {
    const L = this.d.largura, e = this.raiz.scale.x; _qy.setFromAxisAngle(_y, this.raiz.rotation.y);
    for (let i = 0; i < 6; i++) {
      const [na, nb] = OSSOS[i], A = this.osso[na], B = this.osso[nb]; if (!A || !B) continue;
      A.getWorldPosition(_a); B.getWorldPosition(_b); _d.subVectors(_b, _a); const len = Math.max(0.05, _d.length()); _d.divideScalar(len);
      const c = CAIXAS[i];
      if (i < 2) { // tronco / cabeça: caixa centrada entre os dois ossos, larguras na frente do personagem
        _d.applyQuaternion(_q.copy(_qy).invert()); _q.setFromUnitVectors(_cima, _d).premultiply(_qy);
        const hx = i === 0 ? L[0] : L[2], hz = i === 0 ? L[1] : L[2];
        M[i].compose(_a.add(_b).multiplyScalar(0.5), _q, _s.set(hx * e / c[0], len / (c[2] - c[1]), hz * e / c[3]));
      } else { // membro pendurado do pivô (caixa do y=0 para baixo)
        const h = i < 4 ? L[3] : L[4], cort = corte && corte[['', '', 'bracoE', 'bracoD', 'pernaE', 'pernaD'][i]];
        _q.setFromUnitVectors(_baixo, _d);
        M[i].compose(_a, _q, _s.set(h * e / c[0], len / -c[1] * (cort ? COTO * 2.2 : 1), h * e / c[3]));
      }
    }
    return M;
  }
  // gira um osso no espaço dele por cima da pose do clipe (eixo local x/y/z, ângulo em rad)
  girar(nome, eixo, ang) { const o = this.osso[nome]; if (!o || !ang) return; _q.setFromAxisAngle(eixo === 'x' ? _X : eixo === 'y' ? _y : _Z, ang); o.quaternion.multiply(_q); }
  remover() { this.G.scene.remove(this.raiz); this.mix.stopAllAction(); for (const c of this.caindo) this.G.scene.remove(c.m); this.caindo.length = 0; }
}
