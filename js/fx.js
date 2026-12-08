// Partículas baratas (um único THREE.Points) + clarão de explosão.
import * as THREE from 'three';

export class FX {
  constructor(scene, max = 600) {
    this.max = max;
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3);
    this.vel = new Float32Array(max * 3); this.life = new Float32Array(max); this.grav = new Float32Array(max);
    this.n = 0; this.head = 0;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.geo = g;
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(g, new THREE.PointsMaterial({ size: 0.35, vertexColors: true, map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    for (let i = 0; i < max; i++) this.pos[i * 3 + 1] = -999;
    // clarões
    const fm = new THREE.MeshBasicMaterial({ color: 0xffb040, transparent: true, opacity: 0.9, depthWrite: false });
    this.flash = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), fm); this.flash.visible = false; this.flashT = 0;
    scene.add(this.flash);
    // Cidade parte 3: pó da quebra (nuvem lenta, pontos grandes e translúcidos; mesmo programa dos pontos de cima, só outro tamanho)
    const DM = this.dmax = 160; this.dpos = new Float32Array(DM * 3).fill(-999); this.dcol = new Float32Array(DM * 3); this.dvel = new Float32Array(DM * 3); this.dlife = new Float32Array(DM); this.dhead = 0; this.dvivos = 0;
    const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.BufferAttribute(this.dpos, 3).setUsage(THREE.DynamicDrawUsage)); dg.setAttribute('color', new THREE.BufferAttribute(this.dcol, 3).setUsage(THREE.DynamicDrawUsage)); this.dgeo = dg;
    this.dustPts = new THREE.Points(dg, new THREE.PointsMaterial({ size: 1.6, vertexColors: true, map: this.points.material.map, transparent: true, opacity: 0.32, depthWrite: false }));
    this.dustPts.frustumCulled = false; this.dustPts.name = 'po'; this.dustPts.visible = false; scene.add(this.dustPts); // só desenha com pó vivo (sem chamada a mais parado)
    this._c = new THREE.Color();
  }
  burst(p, n, color, speed = 3, up = 0.2, grav = 1) {
    const c = this._c.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.head; this.head = (this.head + 1) % this.max;
      this.pos[i * 3] = p.x; this.pos[i * 3 + 1] = p.y; this.pos[i * 3 + 2] = p.z;
      const v = speed * (0.3 + Math.random() * 0.7);
      this.vel[i * 3] = (Math.random() - .5) * v; this.vel[i * 3 + 1] = (Math.random() * 0.8 + up) * v; this.vel[i * 3 + 2] = (Math.random() - .5) * v;
      const s = 0.8 + Math.random() * 0.4;
      this.col[i * 3] = c.r * s; this.col[i * 3 + 1] = c.g * s; this.col[i * 3 + 2] = c.b * s;
      this.life[i] = 0.6 + Math.random() * 0.8; this.grav[i] = grav;
    }
  }
  dust(p, n, color, raio = 1) {
    const c = this._c.set(color);
    for (let k = 0; k < n; k++) {
      const i = this.dhead; this.dhead = (this.dhead + 1) % this.dmax;
      this.dpos[i * 3] = p.x + (Math.random() - .5) * raio; this.dpos[i * 3 + 1] = p.y + (Math.random() - .5) * raio * 0.6; this.dpos[i * 3 + 2] = p.z + (Math.random() - .5) * raio;
      this.dvel[i * 3] = (Math.random() - .5) * 0.8; this.dvel[i * 3 + 1] = 0.15 + Math.random() * 0.35; this.dvel[i * 3 + 2] = (Math.random() - .5) * 0.8;
      const s = 0.9 + Math.random() * 0.2; this.dcol[i * 3] = c.r * s; this.dcol[i * 3 + 1] = c.g * s; this.dcol[i * 3 + 2] = c.b * s;
      if (this.dlife[i] <= 0) this.dvivos++; this.dlife[i] = 1.4 + Math.random() * 1.2;
    }
    this.dustPts.visible = true;
  }
  blood(p, dir) { this.burst(p, 10, 0x7a0d0d, 3.5, 0.1); }
  explosion(p, r) {
    this.flash.position.copy(p); this.flash.scale.setScalar(0.5); this.flash.visible = true; this.flashT = 0.35; this.flashR = r;
    this.burst(p, 60, 0xff9a30, 12, 0.3, 0.3);
    this.burst(p, 70, 0x555048, 7, 0.5, 0.15);
  }
  update(dt) {
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) { this.pos[i * 3 + 1] = -999; continue; }
      this.vel[i * 3 + 1] -= 9.8 * this.grav[i] * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      if (this.pos[i * 3 + 1] < 0.03) { this.pos[i * 3 + 1] = 0.03; this.vel[i * 3] *= 0.5; this.vel[i * 3 + 2] *= 0.5; this.vel[i * 3 + 1] = 0; }
    }
    this.geo.attributes.position.needsUpdate = true; this.geo.attributes.color.needsUpdate = true;
    if (this.dvivos > 0) {
      for (let i = 0; i < this.dmax; i++) {
        if (this.dlife[i] <= 0) continue;
        this.dlife[i] -= dt; if (this.dlife[i] <= 0) { this.dpos[i * 3 + 1] = -999; this.dvivos--; continue; }
        const f = 1 - dt * 0.9; this.dvel[i * 3] *= f; this.dvel[i * 3 + 2] *= f; this.dvel[i * 3 + 1] *= f;
        this.dpos[i * 3] += this.dvel[i * 3] * dt; this.dpos[i * 3 + 1] += this.dvel[i * 3 + 1] * dt; this.dpos[i * 3 + 2] += this.dvel[i * 3 + 2] * dt;
      }
      this.dgeo.attributes.position.needsUpdate = true; this.dgeo.attributes.color.needsUpdate = true;
      if (this.dvivos <= 0) this.dustPts.visible = false;
    }
    if (this.flashT > 0) {
      this.flashT -= dt; const k = 1 - this.flashT / 0.35;
      this.flash.scale.setScalar(this.flashR * (0.3 + k)); this.flash.material.opacity = 0.9 * (1 - k);
      if (this.flashT <= 0) this.flash.visible = false;
    }
  }
}
