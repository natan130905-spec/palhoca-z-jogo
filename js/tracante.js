// maos-v26 — TRAÇANTE leve: um risco fino e claro que acompanha cada bala no ar (balística de armas_jogo.js). A cada quadro a bala desenha o
// trecho que andou desde o quadro anterior (então o risco faz a mesma curva da queda e do vento) e some 1 quadro depois de parar.
// Barato: UMA malha (fita virada para a câmera, 4 vértices por bala), pool fixo, cor por vértice com transparência, sem textura, sem sombra,
// invisível (sem chamada de desenho) quando não há bala no ar.
// Saída da arma: o 1º trecho nasce na boca do cano (posição na tela da arma) e converge para a linha real da bala em ~CONVERGE metros.
import * as THREE from 'three';

const CONVERGE = 10;   // m: depois disso o risco está exatamente na trajetória
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _t = new THREE.Vector3();

export class Tracantes {
  constructor(scene, max = 64) {
    this.max = max; this.n = 0;
    this.pos = new Float32Array(max * 4 * 3); this.col = new Float32Array(max * 4 * 4);
    const idx = new Uint16Array(max * 6);
    for (let i = 0; i < max; i++) { const v = i * 4, k = i * 6; idx[k] = v; idx[k + 1] = v + 1; idx[k + 2] = v + 2; idx[k + 3] = v + 2; idx[k + 4] = v + 1; idx[k + 5] = v + 3; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    this.geo = g;
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, toneMapped: false, side: THREE.DoubleSide }));
    this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.renderOrder = 5; this.mesh.name = 'tracantes';
    scene.add(this.mesh);
    this.desenhados = 0; // testes: quantos riscos já foram desenhados
  }
  inicio() { this.n = 0; }
  // um risco de a (cauda) até b (cabeça); cam = posição da câmera; k = brilho 0..1
  risco(a, b, cam, k = 1) {
    if (this.n >= this.max) return;
    _s.subVectors(b, a); const L = _s.length(); if (L < 1e-4) return;
    _t.subVectors(b, cam); const d = _t.length();
    _s.cross(_t); const sl = _s.length(); if (sl < 1e-8) return;
    // largura: ~1,2 cm perto, cresce com a distância para continuar com ~1,5 px na tela do celular
    const w = Math.max(0.006, d * 0.0016); _s.multiplyScalar(w / sl);
    const i = this.n++, p = this.pos, c = this.col, o = i * 12;
    p[o] = a.x - _s.x; p[o + 1] = a.y - _s.y; p[o + 2] = a.z - _s.z;
    p[o + 3] = a.x + _s.x; p[o + 4] = a.y + _s.y; p[o + 5] = a.z + _s.z;
    p[o + 6] = b.x - _s.x; p[o + 7] = b.y - _s.y; p[o + 8] = b.z - _s.z;
    p[o + 9] = b.x + _s.x; p[o + 10] = b.y + _s.y; p[o + 11] = b.z + _s.z;
    // cauda transparente, cabeça amarelo-clara opaca (cor normal, não aditiva: aparece também contra o céu claro do dia)
    const q = i * 16; for (let v = 0; v < 4; v++) { const cab = v >= 2, k4 = q + v * 4;
      c[k4] = 1.0; c[k4 + 1] = cab ? 0.9 : 0.7; c[k4 + 2] = cab ? 0.5 : 0.25; c[k4 + 3] = cab ? 0.95 * k : 0; }
    this.desenhados++;
  }
  fim() {
    this.geo.setDrawRange(0, this.n * 6); this.mesh.visible = this.n > 0;
    if (this.n) { this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true; }
  }
  // posição visual de um ponto da bala: soma o desvio da boca do cano (vis) que some em CONVERGE metros
  static visual(out, p, vis, dist) { const k = Math.max(0, 1 - dist / CONVERGE); return out.copy(p).addScaledVector(vis, k); }
}
export const TRACANTE_CONVERGE = CONVERGE;
