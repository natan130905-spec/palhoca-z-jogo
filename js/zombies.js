// Zumbis: física só perto do jogador; longe ficam "dormindo" (posição simples, custo quase zero).
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const SHIRTS = [0x6b2a2a, 0x2d4a6b, 0x4a5a3a, 0x8a8a7a, 0x3a3a3a, 0x7a6a3a, 0x5a3a6a, 0xa0a090, 0x2a5a5a];
const PANTS = [0x2a2f3a, 0x3a3226, 0x1e1e1e, 0x4a4a5a, 0x5a4630];
const SKIN = [0x8fa08a, 0x9aa78a, 0x7f8f7a, 0xa3a090, 0x80907f];
const ACT_R = 58;

export class Zombies {
  constructor(ctx) {
    Object.assign(this, ctx); // scene, rw, R, world, game, Q, audio, fx
    this.max = [130, 200, 300][this.Q.level];
    this.maxActive = [28, 42, 64][this.Q.level];
    this.list = []; this.active = 0; this.kills = 0;
    const mat = new THREE.MeshLambertMaterial();
    const leg = new THREE.BoxGeometry(0.2, 0.85, 0.2); leg.translate(0, -0.425, 0);
    const arm = new THREE.BoxGeometry(0.14, 0.66, 0.14); arm.translate(0, -0.33, 0);
    const mk = (g, n) => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.setColorAt(0, _c.set(1, 1, 1)); this.scene.add(m); return m; };
    this.mTorso = mk(new THREE.BoxGeometry(0.5, 0.66, 0.28), this.max);
    this.mHead = mk(new THREE.BoxGeometry(0.28, 0.3, 0.28), this.max);
    this.mArm = mk(arm, this.max * 2);
    this.mLeg = mk(leg, this.max * 2);
    this.losI = 0; this.groanCd = 0;
  }

  _make(x, z) {
    const r = Math.random();
    const z0 = {
      x, y: 0, z, yaw: Math.random() * 6.28, hp: 100, state: 'idle', body: null, col: null, phase: Math.random() * 6,
      speed: 0.9 + Math.random() * 0.7, runner: r < (this.game.night ? 0.25 : 0.08), target: null, stuck: 0, side: 0, sideT: 0,
      seen: -99, atk: 0, stagger: 0, dead: false, deadT: 0, wander: Math.random() * 5, losT: Math.random(), pound: 0,
      shirt: SHIRTS[(Math.random() * SHIRTS.length) | 0], pants: PANTS[(Math.random() * PANTS.length) | 0], skin: SKIN[(Math.random() * SKIN.length) | 0],
    };
    return z0;
  }

  _roadPoint(minD, px, pz) {
    const P = this.world.roadPts;
    for (let k = 0; k < 40; k++) {
      const q = P[(Math.random() * P.length) | 0];
      const x = q[0] + (Math.random() - .5) * 3, z = q[1] + (Math.random() - .5) * 3;
      if (Math.hypot(x - px, z - pz) > minD) return [x, z];
    }
    return null;
  }

  spawnInitial(px, pz) {
    for (const z of this.list) this._remove(z);
    this.list = [];
    const n = Math.floor(this.max * 0.6);
    for (let i = 0; i < n; i++) { const p = this._roadPoint(30, px, pz); if (p) this.list.push(this._make(p[0], p[1])); }
    // alguns perto, para ação logo de cara (mas não em cima do jogador)
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = 22 + Math.random() * 15; this.list.push(this._make(px + Math.cos(a) * d, pz + Math.sin(a) * d)); }
  }

  _activate(z) {
    const { R, rw } = this;
    z.body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(z.x, z.y + 0.9, z.z).lockRotations().setLinearDamping(0.2).setCanSleep(false));
    z.col = rw.createCollider(R.ColliderDesc.capsule(0.55, 0.3).setDensity(110).setFriction(0.1), z.body);
    this.world.owner.set(z.col.handle, { type: 'zombie', ref: z });
    this.active++;
  }
  _deactivate(z) {
    if (!z.body) return;
    const p = z.body.translation(); z.x = p.x; z.y = Math.max(0, p.y - 0.9); z.z = p.z;
    this.world.owner.delete(z.col.handle); this.rw.removeRigidBody(z.body); z.body = null; z.col = null;
    if (!z.dead) this.active--;
  }
  _remove(z) { if (z.body) this._deactivate(z); }

  noise(pos, r) {
    for (const z of this.list) {
      if (z.dead || z.state === 'chase') continue;
      const d = Math.hypot(z.x - pos.x, z.z - pos.z);
      if (d < r) { z.state = 'noise'; z.target = { x: pos.x + (Math.random() - .5) * 6, z: pos.z + (Math.random() - .5) * 6 }; }
    }
  }

  damage(z, dmg, dir, force, point) {
    if (z.dead) return;
    z.hp -= dmg; z.stagger = 0.35; z.state = 'chase'; z.seen = this.game.time;
    this.fx.blood(point || _p.set(z.x, 1.4, z.z));
    this.audio.flesh(point);
    if (z.body) {
      const m = z.body.mass();
      z.body.applyImpulse({ x: dir.x * force * m * 0.6, y: force * m * 0.12, z: dir.z * force * m * 0.6 }, true);
    }
    if (z.hp <= 0) this._kill(z, dir, force);
  }

  _kill(z, dir, force) {
    const { R, rw } = this;
    let pos = { x: z.x, y: z.y + 0.9, z: z.z }, vel = { x: 0, y: 0, z: 0 };
    if (z.body) { pos = z.body.translation(); vel = z.body.linvel(); this.world.owner.delete(z.col.handle); rw.removeRigidBody(z.body); this.active--; }
    z.dead = true; z.deadT = 0; z.state = 'dead';
    // o corpo vira uma caixa física que tomba
    z.body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(new THREE.Quaternion().setFromEuler(_e.set(0, z.yaw, 0)))
      .setLinvel(vel.x, vel.y, vel.z).setAngularDamping(0.5).setCanSleep(true));
    z.col = rw.createCollider(R.ColliderDesc.cuboid(0.26, 0.86, 0.16).setDensity(150).setFriction(0.9), z.body);
    this.world.owner.set(z.col.handle, { type: 'corpse', ref: z });
    const m = z.body.mass(), f = Math.min(force, 12);
    z.body.applyImpulseAtPoint({ x: dir.x * f * m * 0.5, y: f * m * 0.1, z: dir.z * f * m * 0.5 }, { x: pos.x, y: pos.y + 0.6, z: pos.z }, true);
    this.kills++; this.game.onKill();
  }

  explode(pos, radius, power) {
    for (const z of this.list) {
      const zp = z.body ? z.body.translation() : { x: z.x, y: 0.9, z: z.z };
      const dx = zp.x - pos.x, dz = zp.z - pos.z, d = Math.hypot(dx, zp.y - pos.y, dz);
      if (d > radius) continue;
      const k = 1 - d / radius;
      const dir = _v.set(dx, 0.5, dz).normalize().clone();
      if (!z.dead) this.damage(z, power * k * 1.2, dir, 14 * k + 4, new THREE.Vector3(zp.x, zp.y, zp.z));
      else if (z.body) { const m = z.body.mass(); z.body.applyImpulse({ x: dir.x * 10 * k * m, y: 8 * k * m, z: dir.z * 10 * k * m }, true); }
    }
  }

  // ----------------------------------------------------------------------------------------
  update(dt, player, viewDist) {
    const g = this.game, px = player.pos.x, pz = player.pos.z, night = g.night;
    const sight = night ? 13 : 26;
    this.groanCd -= dt;
    const actives = [];
    // população: à noite aparecem mais
    const target = Math.floor(this.max * (night ? 1 : 0.6));
    let alive = 0; for (const z of this.list) if (!z.dead) alive++;
    if (alive < target && Math.random() < dt * (night ? 2 : 0.5)) {
      const p = this._roadPoint(75, px, pz);
      if (p && this.list.length < this.max) this.list.push(this._make(p[0], p[1]));
    }

    for (let k = this.list.length - 1; k >= 0; k--) {
      const z = this.list[k];
      if (z.dead) {
        z.deadT += dt;
        if (z.deadT > 25) { this.world.owner.delete(z.col.handle); this.rw.removeRigidBody(z.body); this.list.splice(k, 1); }
        continue;
      }
      let x = z.x, zz = z.z;
      if (z.body) { const t = z.body.translation(); x = t.x; zz = t.z; z.x = x; z.z = zz; z.y = t.y - 0.9; }
      const dx = px - x, dz = pz - zz, d = Math.hypot(dx, dz);
      if (!z.body && d < ACT_R && this.active < this.maxActive && this.world.cellAt(z.x, z.z)?.loaded) this._activate(z); // só com as paredes do setor prontas
      else if (z.body && d > ACT_R + 14) this._deactivate(z);

      // sentidos
      z.losT -= dt;
      if (d < sight && z.losT <= 0) {
        z.losT = 0.4 + Math.random() * 0.3;
        if (this._canSee(z, player)) { z.state = 'chase'; z.seen = g.time; }
      }
      if (d < (player.running ? 11 : 4) && z.state !== 'chase') { z.state = 'chase'; z.seen = g.time; }
      if (z.state === 'chase' && g.time - z.seen > 6) { z.state = 'noise'; z.target = { x: player.pos.x, z: player.pos.z }; }

      // alvo
      let tx = null, tz = null, spd = 0;
      if (z.state === 'chase') { tx = px; tz = pz; spd = (z.runner ? 3.6 : z.speed * 1.5) * (night ? 1.2 : 1); }
      else if (z.state === 'noise' && z.target) {
        tx = z.target.x; tz = z.target.z; spd = z.speed * 1.2;
        if (Math.hypot(tx - x, tz - zz) < 2) { z.state = 'idle'; z.target = null; }
      } else {
        z.wander -= dt;
        if (z.wander < 0) { z.wander = 4 + Math.random() * 8; z.target = Math.random() < 0.5 ? { x: x + (Math.random() - .5) * 14, z: zz + (Math.random() - .5) * 14 } : null; }
        if (z.target) { tx = z.target.x; tz = z.target.z; spd = z.speed * 0.45; if (Math.hypot(tx - x, tz - zz) < 1) z.target = null; }
      }

      let mvx = 0, mvz = 0;
      if (tx !== null) {
        const ddx = tx - x, ddz = tz - zz, dd = Math.hypot(ddx, ddz) || 1;
        mvx = ddx / dd; mvz = ddz / dd;
        if (z.sideT > 0) { z.sideT -= dt; const sx = -mvz * z.side, sz = mvx * z.side; mvx = mvx * 0.3 + sx; mvz = mvz * 0.3 + sz; }
      }

      if (z.body) {
        actives.push(z);
        z._mvx = mvx; z._mvz = mvz; z._spd = spd; z._d = d;
      } else if (spd > 0 && d > 40) {
        // longe: anda em linha reta sem física
        z.x += mvx * spd * dt; z.z += mvz * spd * dt;
        if (mvx || mvz) z.yaw = Math.atan2(mvx, mvz);
        z.phase += dt * spd * 3.2;
      }
    }

    // separação + movimento físico
    for (let i = 0; i < actives.length; i++) {
      const a = actives[i];
      let sx = 0, sz = 0;
      for (let j = 0; j < actives.length; j++) {
        if (i === j) continue; const b = actives[j];
        const dx = a.x - b.x, dz = a.z - b.z, d2 = dx * dx + dz * dz;
        if (d2 < 0.8 && d2 > 1e-4) { const d = Math.sqrt(d2); sx += dx / d * (0.9 - d); sz += dz / d * (0.9 - d); }
      }
      const body = a.body, v = body.linvel();
      a.atk -= dt;
      if (a.stagger > 0) { a.stagger -= dt; a.phase += dt * 2; continue; }
      let mvx = a._mvx + sx * 1.5, mvz = a._mvz + sz * 1.5;
      const ml = Math.hypot(mvx, mvz);
      if (ml > 1) { mvx /= ml; mvz /= ml; }
      // ataque ao jogador
      const dy = Math.abs(player.pos.y - a.y);
      if (a.state === 'chase' && a._d < 1.45 && dy < 1.6) {
        mvx *= 0.1; mvz *= 0.1;
        if (a.atk <= 0) { a.atk = 1.15; player.hurt(this.game.night ? 15 : 11, a); }
      }
      const spd = a._spd;
      body.setLinvel({ x: mvx * spd, y: Math.min(v.y, 3), z: mvz * spd }, true);
      if (ml > 0.1) {
        const ty = Math.atan2(a._mvx || mvx, a._mvz || mvz);
        let dyaw = ty - a.yaw; while (dyaw > Math.PI) dyaw -= 6.283; while (dyaw < -Math.PI) dyaw += 6.283;
        a.yaw += dyaw * Math.min(1, dt * 6);
      }
      const hs = Math.hypot(v.x, v.z);
      a.phase += dt * hs * 3.2;
      // preso? então bate no que estiver na frente (paredes, caixas, carros)
      if (spd > 0.5 && hs < 0.35 && a._d > 1.6) {
        a.stuck += dt;
        if (a.stuck > 0.7) {
          a.pound -= dt;
          if (a.pound <= 0) {
            a.pound = 1.1;
            const hit = this._ray(a.x, a.y + 1.2, a.z, Math.sin(a.yaw), 0, Math.cos(a.yaw), 1.1, a.col);
            const o = hit && this.world.owner.get(hit.collider.handle);
            if (o && (o.type === 'chunk' || o.type === 'sub' || o.type === 'door' || o.type === 'divisoria' || o.type === 'muroq') && (a.state === 'chase' || a.state === 'noise')) {
              this.world.hitStatic(o, 13, _p.set(a.x + Math.sin(a.yaw) * 0.6, a.y + 1.2, a.z + Math.cos(a.yaw) * 0.6), _v.set(Math.sin(a.yaw), 0, Math.cos(a.yaw)), 2, 0.4);
              this.audio.hit(_p);
            } else if (o && o.type === 'crate') this.world.breakCrate(o.ref);
            else { a.side = Math.random() < 0.5 ? 1 : -1; a.sideT = 1.2; a.stuck = 0; }
          }
        }
      } else a.stuck = Math.max(0, a.stuck - dt * 2);
      if (this.groanCd <= 0 && a._d < 25 && Math.random() < dt * 0.4) { this.audio.groan(a.body.translation()); this.groanCd = 0.8; }
    }
    this._crush();
    this._render(player, viewDist);
  }

  // destroços pesados e carros em alta velocidade esmagam zumbis
  _crush() {
    const movers = [];
    for (const d of this.world.debris) if (!d.sleep && d.prev > 5 && d.vol > 0.4) movers.push(d.body);
    for (const c of this.world.cars) if (!c.sleep) { const v = c.body.linvel(); if (Math.hypot(v.x, v.y, v.z) > 5) movers.push(c.body); }
    if (!movers.length) return;
    for (const z of this.list) {
      if (z.dead || !z.body) continue;
      for (const b of movers) {
        const p = b.translation(), dx = p.x - z.x, dz = p.z - z.z;
        if (dx * dx + dz * dz < 1.6 && Math.abs(p.y - (z.y + 0.9)) < 1.4) {
          const v = b.linvel();
          this.damage(z, 120, _v.set(v.x, 0, v.z).normalize().clone(), 6, new THREE.Vector3(z.x, z.y + 1, z.z)); break;
        }
      }
    }
  }

  _ray(x, y, z, dx, dy, dz, len, exclude) {
    const R = this.R;
    const ray = new R.Ray({ x, y, z }, { x: dx, y: dy, z: dz });
    return this.rw.castRay(ray, len, true, undefined, undefined, exclude, undefined);
  }

  _canSee(z, player) {
    const hx = z.x, hy = z.y + 1.55, hz = z.z;
    const ex = player.pos.x, ey = player.pos.y + 1.5, ez = player.pos.z;
    const dx = ex - hx, dy = ey - hy, dz = ez - hz, d = Math.hypot(dx, dy, dz);
    const hit = this._ray(hx, hy, hz, dx / d, dy / d, dz / d, d, z.col || undefined);
    if (!hit) return true;
    return hit.collider.handle === player.col.handle || (hit.timeOfImpact ?? hit.toi) > d - 0.5;
  }

  _render(player, viewDist) {
    let n = 0;
    const vd2 = viewDist * viewDist;
    for (const z of this.list) {
      const dx = z.x - player.pos.x, dz = z.z - player.pos.z;
      if (dx * dx + dz * dz > vd2) continue;
      if (z.dead) {
        const p = z.body.translation(), r = z.body.rotation();
        _b.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), _s.set(1, 1, 1)).multiply(_l.makeTranslation(0, -0.9, 0));
      } else {
        _b.compose(_p.set(z.x, z.y, z.z), _q.setFromAxisAngle(_v.set(0, 1, 0), z.yaw), _s.set(1, 1, 1));
      }
      const sw = Math.sin(z.phase), lean = z.dead ? 0 : (z.state === 'chase' ? 0.22 : 0.1);
      this.mTorso.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.18, 0), _q.setFromEuler(_e.set(lean, 0, 0)), _s.set(1, 1, 1))));
      this.mHead.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.66, 0.1 + lean * 0.4), _q.setFromEuler(_e.set(0.15, Math.sin(z.phase * 0.5) * 0.2, Math.sin(z.phase * 0.37) * 0.15)), _s)));
      const armA = z.dead ? 0 : -1.35 + (z.state === 'chase' ? Math.sin(z.phase * 2) * 0.15 : 0.35);
      for (let s = 0; s < 2; s++) {
        const sg = s ? 1 : -1;
        this.mArm.setMatrixAt(n * 2 + s, _m.multiplyMatrices(_b, _l.compose(_p.set(0.32 * sg, 1.45, 0.05), _q.setFromEuler(_e.set(armA + sw * 0.15 * sg, 0, 0.08 * sg)), _s)));
        this.mLeg.setMatrixAt(n * 2 + s, _m.multiplyMatrices(_b, _l.compose(_p.set(0.12 * sg, 0.86, 0), _q.setFromEuler(_e.set(z.dead ? 0 : sw * 0.6 * sg, 0, 0)), _s)));
      }
      this.mTorso.setColorAt(n, _c.set(z.shirt)); this.mHead.setColorAt(n, _c.set(z.skin));
      this.mArm.setColorAt(n * 2, _c); this.mArm.setColorAt(n * 2 + 1, _c);
      this.mLeg.setColorAt(n * 2, _c.set(z.pants)); this.mLeg.setColorAt(n * 2 + 1, _c);
      n++;
    }
    for (const m of [this.mTorso, this.mHead]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
    for (const m of [this.mArm, this.mLeg]) { m.count = n * 2; m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; }
  }
}
