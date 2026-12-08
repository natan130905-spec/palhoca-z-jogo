// Ruas 3D a partir do OSM: asfalto com faixas pintadas, calçadas com meio-fio e postes.
import * as THREE from 'three';
import { encadearShader } from './shaderutil.js';

const TILE = 96;
const MARK = { primary: 1, secondary: 1, tertiary: 1, primary_li: 1, secondary_: 1, tertiary_l: 1, motorway: 2, trunk: 2, motorway_l: 2, trunk_link: 2 };
const NO_WALK = new Set(['motorway', 'trunk', 'motorway_l', 'trunk_link', 'service', 'track', 'pedestrian']);
const SW = 2.4, CURB = 0.15;

class Builder {
  constructor(extra) { this.p = []; this.n = []; this.uv = []; this.c = []; this.i = []; this.ex = extra ? [] : null; this.ex2 = extra ? [] : null; }
  v(x, y, z, nx, ny, nz, u, w, col, e, e2) {
    this.p.push(x, y, z); this.n.push(nx, ny, nz); this.uv.push(u, w); if (col !== undefined) this.c.push(col, col, col);
    if (this.ex) { this.ex.push(e[0], e[1], e[2], e[3]); this.ex2.push(e2); }
    return this.p.length / 3 - 1;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  geo() {
    if (!this.i.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    if (this.ex) { g.setAttribute('aRoad', new THREE.Float32BufferAttribute(this.ex, 4)); g.setAttribute('aHW', new THREE.Float32BufferAttribute(this.ex2, 1)); }
    g.setIndex(this.i.length > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere();
    return g;
  }
}

function roadMaterial(base) {
  encadearShader(base, 'rua', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aRoad; attribute float aHW; varying vec4 vRoad; varying float vHW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoad = aRoad; vHW = aHW;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vRoad; varying float vHW;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        {
          float ac = vRoad.x, al = vRoad.y, mk = vRoad.z, len = vRoad.w;
          float endF = smoothstep(4.0, 8.0, min(al, len - al));
          float paint = 0.0; vec3 pc = vec3(0.92);
          float fw = fwidth(ac) * 1.2 + 0.01;
          if (mk > 0.5 && mk < 1.5) {
            float center = (1.0 - smoothstep(0.07, 0.07 + fw, abs(ac))) * step(fract(al / 8.0), 0.55);
            float edge = 1.0 - smoothstep(0.06, 0.06 + fw, abs(abs(ac) - (vHW - 0.4)));
            paint = max(center, edge);
            pc = center > 0.5 ? vec3(0.95, 0.72, 0.12) : vec3(0.92);
          } else if (mk > 1.5) {
            float fromL = ac + vHW;
            float ln = abs(fromL - 3.6 * floor(fromL / 3.6 + 0.5));
            float lane = (1.0 - smoothstep(0.07, 0.07 + fw, ln)) * step(fract(al / 10.0), 0.4) * step(1.0, fromL) * step(1.0, vHW * 2.0 - fromL);
            float edge = 1.0 - smoothstep(0.08, 0.08 + fw, abs(abs(ac) - (vHW - 0.5)));
            paint = max(lane, edge);
          }
          paint *= endF;
          // desgaste: a tinta falha conforme a textura do asfalto
          paint *= smoothstep(0.08, 0.2, diffuseColor.r + 0.1);
          diffuseColor.rgb = mix(diffuseColor.rgb, pc, paint * 0.85);
        }`);
  });
  return base;
}

export function buildRoads(world, scene, T, Q, mats) {
  const roads = world.map.roads, W = world.W, H = world.H;
  const nx = Math.ceil(W / TILE), nz = Math.ceil(H / TILE);
  const tiles = new Map();
  const tile = (x, z) => {
    const k = Math.max(0, Math.min(nx - 1, Math.floor((x + W / 2) / TILE))) + Math.max(0, Math.min(nz - 1, Math.floor((z + H / 2) / TILE))) * nx;
    let t = tiles.get(k); if (!t) tiles.set(k, t = { road: new Builder(true), walk: new Builder(false) }); return t;
  };
  const yOf = { motorway: 0.06, trunk: 0.06, primary: 0.055, secondary: 0.05, tertiary: 0.045 };
  const lamps = [];
  // distância de um ponto à rua mais próxima que NÃO seja a própria
  const otherRoad = (x, z, self, pad) => {
    const G = 32, gx = Math.floor(x / G), gz = Math.floor(z / G);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) {
      const l = world.roadGrid.get((gx + dx) * 10007 + gz + dz); if (!l) continue;
      for (const [a, b, ri] of l) {
        if (ri === self) continue;
        const hw = roads[ri][1] / 2;
        const vx = b[0] - a[0], vz = b[1] - a[1], L2 = vx * vx + vz * vz || 1;
        const t = Math.max(0, Math.min(1, ((x - a[0]) * vx + (z - a[1]) * vz) / L2));
        if (Math.hypot(a[0] + vx * t - x, a[1] + vz * t - z) < hw + pad) return true;
      }
    }
    return false;
  };

  roads.forEach((r, ri) => {
    const type = r[0], w = r[1], p = r[2]; if (p.length < 2) return;
    const hw = w / 2, mark = MARK[type] || 0, y = yOf[type] ?? 0.04;
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]);
    // normais nos vértices (com junta em meia-esquadria)
    const N = p.map((q, i) => {
      const a = p[Math.max(0, i - 1)], b = p[Math.min(p.length - 1, i + 1)];
      let n1x = 0, n1z = 0, n2x = 0, n2z = 0;
      if (i > 0) { const dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1; n1x = -dz / l; n1z = dx / l; }
      if (i < p.length - 1) { const dx = b[0] - q[0], dz = b[1] - q[1], l = Math.hypot(dx, dz) || 1; n2x = -dz / l; n2z = dx / l; }
      if (i === 0) { n1x = n2x; n1z = n2z; } if (i === p.length - 1) { n2x = n1x; n2z = n1z; }
      let mx = n1x + n2x, mz = n1z + n2z; const ml = Math.hypot(mx, mz) || 1; mx /= ml; mz /= ml;
      const k = 1 / Math.max(0.5, mx * n1x + mz * n1z);
      return [mx * k, mz * k];
    });
    // asfalto
    let along = 0;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const t = tile((a[0] + b[0]) / 2, (a[1] + b[1]) / 2).road;
      const na = N[i], nb = N[i + 1];
      const ex = (s, al) => [s * hw, al, mark, len];
      const v0 = t.v(a[0] + na[0] * hw, y, a[1] + na[1] * hw, 0, 1, 0, (a[0] + na[0] * hw) / 5, (a[1] + na[1] * hw) / 5, undefined, ex(1, along), hw);
      const v1 = t.v(a[0] - na[0] * hw, y, a[1] - na[1] * hw, 0, 1, 0, (a[0] - na[0] * hw) / 5, (a[1] - na[1] * hw) / 5, undefined, ex(-1, along), hw);
      const v2 = t.v(b[0] - nb[0] * hw, y, b[1] - nb[1] * hw, 0, 1, 0, (b[0] - nb[0] * hw) / 5, (b[1] - nb[1] * hw) / 5, undefined, ex(-1, along + L), hw);
      const v3 = t.v(b[0] + nb[0] * hw, y, b[1] + nb[1] * hw, 0, 1, 0, (b[0] + nb[0] * hw) / 5, (b[1] + nb[1] * hw) / 5, undefined, ex(1, along + L), hw);
      t.quad(v0, v3, v2, v1);
      along += L;
    }
    // remendo redondo nas pontas para fechar cruzamentos
    for (const e of [p[0], p[p.length - 1]]) {
      const t = tile(e[0], e[1]).road, seg = 10;
      const c = t.v(e[0], y - 0.002, e[1], 0, 1, 0, e[0] / 5, e[1] / 5, undefined, [0, 0, 0, len], hw);
      const ring = [];
      for (let k = 0; k <= seg; k++) { const an = k / seg * Math.PI * 2; const x = e[0] + Math.cos(an) * hw, z = e[1] + Math.sin(an) * hw; ring.push(t.v(x, y - 0.002, z, 0, 1, 0, x / 5, z / 5, undefined, [0, 0, 0, len], hw)); }
      for (let k = 0; k < seg; k++) t.i.push(c, ring[k + 1], ring[k]);
    }
    if (NO_WALK.has(type)) return;
    // calçadas: amostra a cada 1,5 m e corta onde cruza outra rua
    for (const side of [1, -1]) {
      let prev = null; along = 0;
      for (let i = 0; i < p.length - 1; i++) {
        const a = p[i], b = p[i + 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, snx = -dz, snz = dx;
        const steps = Math.max(1, Math.ceil(L / 2.5));
        for (let k = (i === 0 ? 0 : 1); k <= steps; k++) {
          const s = k / steps * L, x = a[0] + dx * s, z = a[1] + dz * s;
          let n0 = snx, n1 = snz, sc = 1;
          if (k === 0) { n0 = N[i][0]; n1 = N[i][1]; } else if (k === steps) { n0 = N[i + 1][0]; n1 = N[i + 1][1]; }
          const mid = hw + SW / 2;
          const qx = x + n0 * side * mid, qz = z + n1 * side * mid;
          const ok = !otherRoad(qx, qz, ri, 0.6) && !otherRoad(x + n0 * side * (hw + 0.3), z + n1 * side * (hw + 0.3), ri, 0.2) && !world.insideBuilding(qx, qz) && !world.insideBuilding(x + n0 * side * (hw + SW - 0.2), z + n1 * side * (hw + SW - 0.2));
          if (!ok) { prev = null; continue; }
          const t = tile(x, z).walk;
          const ix = x + n0 * side * hw, iz = z + n1 * side * hw, ox = x + n0 * side * (hw + SW), oz = z + n1 * side * (hw + SW);
          const fnx = -n0 * side, fnz = -n1 * side; // face do meio-fio aponta para a rua
          const cur = {
            cb: t.v(ix, 0.02, iz, fnx, 0, fnz, 0.02, 0.02, 0.7),
            ct: t.v(ix, CURB, iz, fnx, 0, fnz, 0.02, 0.02, 0.8),
            it: t.v(ix, CURB, iz, 0, 1, 0, ix / 2.2, iz / 2.2, 0.95),
            ot: t.v(ox, CURB, oz, 0, 1, 0, ox / 2.2, oz / 2.2, 0.95), t,
          };
          if (prev && prev.t === t) {
            if (side > 0) { t.quad(prev.cb, prev.ct, cur.ct, cur.cb); t.quad(prev.it, prev.ot, cur.ot, cur.it); }
            else { t.quad(prev.cb, cur.cb, cur.ct, prev.ct); t.quad(prev.it, cur.it, cur.ot, prev.ot); }
          }
          prev = cur;
          if (mark && side === (ri % 2 ? 1 : -1) && Math.floor((along + s) / 32) !== Math.floor((along + s - 1.5) / 32)) lamps.push([x + n0 * side * (hw + 0.45), z + n1 * side * (hw + 0.45), Math.atan2(-n0 * side, -n1 * side)]);
        }
        along += L;
      }
    }
  });

  const out = [];
  const roadMat = mats.road, walkMat = mats.walk;
  for (const t of tiles.values()) {
    const rg = t.road.geo(); if (rg) { const m = new THREE.Mesh(rg, roadMat); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); out.push(m); }
    const wg = t.walk.geo(); if (wg) { const m = new THREE.Mesh(wg, walkMat); m.receiveShadow = true; scene.add(m); out.push(m); }
  }
  // postes de luz
  const poleG = new THREE.CylinderGeometry(0.07, 0.1, 7, 6); poleG.translate(0, 3.5, 0);
  const armG = new THREE.BoxGeometry(0.08, 0.08, 1.6); armG.translate(0, 6.9, 0.75);
  const headG = new THREE.BoxGeometry(0.28, 0.12, 0.55); headG.translate(0, 6.85, 1.5);
  const merged = mergeSimple([poleG, armG]);
  const poles = new THREE.InstancedMesh(merged, mats.metal, Math.max(1, lamps.length));
  const heads = new THREE.InstancedMesh(headG, new THREE.MeshBasicMaterial({ color: 0x555555 }), Math.max(1, lamps.length));
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), pos = new THREE.Vector3();
  lamps.forEach((l, i) => { m4.compose(pos.set(l[0], 0, l[1]), q.setFromAxisAngle(up, l[2]), one); poles.setMatrixAt(i, m4); heads.setMatrixAt(i, m4); });
  poles.castShadow = true; poles.computeBoundingSphere(); heads.computeBoundingSphere();
  scene.add(poles, heads);
  return { meshes: out, lamps, lampHeads: heads, poles };
}

function mergeSimple(gs) {
  let n = 0, ni = 0; for (const g of gs) { n += g.attributes.position.count; ni += g.index.count; }
  const P = new Float32Array(n * 3), Nn = new Float32Array(n * 3), U = new Float32Array(n * 2), I = new Uint16Array(ni);
  let o = 0, oi = 0;
  for (const g of gs) { P.set(g.attributes.position.array, o * 3); Nn.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2); for (let k = 0; k < g.index.count; k++) I[oi + k] = g.index.array[k] + o; o += g.attributes.position.count; oi += g.index.count; }
  const m = new THREE.BufferGeometry();
  m.setAttribute('position', new THREE.BufferAttribute(P, 3)); m.setAttribute('normal', new THREE.BufferAttribute(Nn, 3)); m.setAttribute('uv', new THREE.BufferAttribute(U, 2)); m.setIndex(new THREE.BufferAttribute(I, 1));
  return m;
}

export { roadMaterial };
