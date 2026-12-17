// intro-v1 — fumaça e fogo baratos: 2 malhas instanciadas de quadrados virados para a câmera (fumaça normal, fogo aditivo),
// textura de canvas 64² (borrão redondo), sem luz nova (luz nova recompila todos os materiais → travada no celular).
// Emissores: { x, y, z, taxa (puffs/s), fogo (0..1), ate (tempo de jogo), raio, cor }. Partículas sobem, abrem e somem.
import * as THREE from 'three';

const MAXF = 72, MAXG = 28;
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function textura() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 2, 32, 32, 31); gr.addColorStop(0, 'rgba(255,255,255,0.85)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export class Fumaca {
  constructor(G) {
    this.G = G; const tex = textura(), geo = new THREE.PlaneGeometry(1, 1);
    const mk = (n, op) => { const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, fog: true, ...op }), n);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.setColorAt(0, _c.set(1, 1, 1)); m.instanceColor.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.visible = false; m.renderOrder = 6; G.scene.add(m); return m; };
    this.mf = mk(MAXF, { opacity: 0.45 }); this.mg = mk(MAXG, { blending: THREE.AdditiveBlending, opacity: 0.9 });
    this.pf = []; this.pg = []; this.em = [];
  }
  emissor(o) { const e = Object.assign({ y: 0.9, taxa: 3, fogo: 0, raio: 0.35, ate: Infinity, cor: 0x3a3632, acc: 0 }, o); this.em.push(e); return e; }
  // puff isolado (poeira da batida, por exemplo)
  puff(x, y, z, n = 4, cor = 0x8a847a, tam = 1.4) { for (let k = 0; k < n; k++) this._f(x + (Math.random() - 0.5) * 0.8, y, z + (Math.random() - 0.5) * 0.8, cor, tam, 0.6, 1.6); }
  _f(x, y, z, cor, tam, sobe, vida) { if (this.pf.length >= MAXF) this.pf.shift(); this.pf.push({ x, y, z, vx: (Math.random() - 0.5) * 0.4, vy: sobe * (0.7 + Math.random() * 0.6), vz: (Math.random() - 0.5) * 0.4, t: 0, vida, tam, cor, gi: Math.random() * 6 }); }
  update(dt, cam) {
    const T = this.G.time;
    for (const e of this.em) { if (T > e.ate) continue; e.acc += dt * e.taxa;
      while (e.acc >= 1) { e.acc -= 1; this._f(e.x + (Math.random() - 0.5) * e.raio, e.y, e.z + (Math.random() - 0.5) * e.raio, e.cor, e.tam || 1.1, e.sobe || 1.1, e.vida || 3.2);
        if (e.fogo > 0 && Math.random() < e.fogo && this.pg.length < MAXG) this.pg.push({ x: e.x + (Math.random() - 0.5) * e.raio, y: e.y - 0.15, z: e.z + (Math.random() - 0.5) * e.raio, vy: 0.9 + Math.random() * 0.7, t: 0, vida: 0.45 + Math.random() * 0.35, tam: 0.45 + Math.random() * 0.35 }); } }
    this.em = this.em.filter(e => T <= e.ate || false);
    const q = cam.quaternion;
    let n = 0; for (let i = this.pf.length - 1; i >= 0; i--) { const p = this.pf[i]; p.t += dt; if (p.t > p.vida) { this.pf.splice(i, 1); continue; } }
    for (const p of this.pf) { const k = p.t / p.vida; p.x += (p.vx + 0.25) * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.vy *= 1 - dt * 0.15;
      const s = p.tam * (0.6 + k * 2.2); _m.compose(_p.set(p.x, p.y, p.z), q, _s.set(s, s, s)); this.mf.setMatrixAt(n, _m);
      const a = Math.sin(Math.min(1, k * 1.4) * Math.PI) * (1 - k * 0.3); _c.set(p.cor).multiplyScalar(0.55 + 0.45 * a); this.mf.setColorAt(n, _c); n++; }
    this.mf.count = n; this.mf.visible = n > 0; if (n) { this.mf.instanceMatrix.needsUpdate = true; this.mf.instanceColor.needsUpdate = true; }
    let m = 0; for (let i = this.pg.length - 1; i >= 0; i--) { const p = this.pg[i]; p.t += dt; if (p.t > p.vida) this.pg.splice(i, 1); }
    for (const p of this.pg) { const k = p.t / p.vida; p.y += p.vy * dt; const s = p.tam * (1 - k * 0.6); _m.compose(_p.set(p.x, p.y, p.z), q, _s.set(s, s * 1.3, s)); this.mg.setMatrixAt(m, _m);
      _c.setRGB(1.0, 0.55 - 0.3 * k, 0.12).multiplyScalar(1 - k); this.mg.setColorAt(m, _c); m++; }
    this.mg.count = m; this.mg.visible = m > 0; if (m) { this.mg.instanceMatrix.needsUpdate = true; this.mg.instanceColor.needsUpdate = true; }
  }
  get vivos() { return this.pf.length + this.pg.length + this.em.filter(e => this.G.time <= e.ate).length; }
}
