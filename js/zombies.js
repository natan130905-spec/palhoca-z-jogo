// Zumbis: física só perto do jogador; longe ficam "dormindo" (posição simples, custo quase zero).
import * as THREE from 'three';
import { pose, raiz, raioPartes, partePerto, novasMatrizes, CAIXAS, COTO } from './historia/zumbi_pose.js'; // historia-v1: dano por lugar
import { aplicar as aplicarDanoLocal, fatorAtaque, fatorAndar } from './historia/dano_local.js';
import { POP, VISAO, ATENCAO, GANHO_SOM, PAREDE, DENTRO, ABATE, capDe, alcanceVisao, ganhoVisao, noCone, intensidade, porTras } from './zumbi_sentidos.js'; // zumbis-v1
import { criarMalhas, aparencia } from './zumbi_visual.js'; // zumbis-v1

const _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _c = new THREE.Color(), _e = new THREE.Euler(), _v = new THREE.Vector3();
const MAX_PEDACOS = 24; // historia-v1: braços/pernas caídos no chão (pool fixo)
const _M = novasMatrizes(), _dir = new THREE.Vector3(), _o = new THREE.Vector3(), _e2 = new THREE.Vector3();

export class Zombies {
  constructor(ctx) {
    Object.assign(this, ctx); // scene, rw, R, world, game, Q, audio, fx
    const L = this.Q.level;
    // zumbis-v1: população em volta do jogador (POP em zumbi_sentidos.js): Leve 70 (91 à noite), Médio 105, Alto 160 vivos perto.
    // max = teto da lista (população da noite + folga para a história e os chefes)
    this.max = capDe(L, true) + 24;
    this.maxActive = POP.ativos[L];
    this.list = []; this.active = 0; this.kills = 0; this.notado = 0;
    this.vis = criarMalhas(this.scene, this.max, MAX_PEDACOS); // perto: tronco, cabeça, braços, pernas; longe: corpo único; pedaços
    this.mTorso = this.vis.torso; this.mHead = this.vis.head; this.mArm = this.vis.arm; this.mLeg = this.vis.leg; this.mLonge = this.vis.longe; // nomes antigos (testes)
    this.losI = 0; this.groanCd = 0;
    this.pedacos = [];
    this.danoLocal = true; // false = regra antiga (comparação de desempenho/testes)
  }

  _make(x, z) {
    const r = Math.random(), A = aparencia();
    const z0 = {
      x, y: 0, z, yaw: Math.random() * 6.28, hp: 100, state: 'idle', body: null, col: null, phase: Math.random() * 6,
      speed: 0.9 + Math.random() * 0.7, runner: r < (this.game.night ? 0.25 : 0.08), target: null, stuck: 0, side: 0, sideT: 0,
      seen: -99, atk: 0, stagger: 0, dead: false, deadT: 0, wander: Math.random() * 5, losT: Math.random(), pound: 0,
      shirt: A.camisa, pants: A.calca, skin: A.pele,
      // zumbis-v1: aparência (cores/estilo no sombreador), porte, jeito de andar; atenção (0 calmo → 1 persegue)
      ap: A.ap, esc: A.esc, manca: A.manca, bracoCaido: A.bracoCaido, inclina: A.inclina, alerta: 0, bl: 0, atkA: 0,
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
    this.list = []; this.pedacos.length = 0; this.active = 0;
    // zumbis-v1: a população do dia já espalhada em volta (25 m até o raio), mais alguns perto para ação logo de cara
    const L = this.Q.level, cap = capDe(L, this.game.night);
    for (let i = 0; i < cap - 6; i++) { const p = this._pontoAnel(px, pz, 25, POP.raio[L], 0, 0) || this._roadPoint(30, px, pz); if (p) { const z = this._make(p[0], p[1]); z.pop = true; this.list.push(z); } }
    for (let i = 0; i < 6; i++) { const a = Math.random() * 6.28, d = 22 + Math.random() * 15; const z = this._make(px + Math.cos(a) * d, pz + Math.sin(a) * d); z.pop = true; this.list.push(z); }
  }

  _activate(z) {
    const { R, rw } = this;
    z.body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(z.x, z.y + 0.9, z.z).lockRotations().setLinearDamping(0.2).setCanSleep(false));
    z.col = rw.createCollider(this._colDesc(z), z.body);
    this.world.owner.set(z.col.handle, { type: 'zombie', ref: z });
    this.active++;
  }
  // historia-v1: cápsula de pé (de sempre), baixa (rastejando: 0–0,8 m) ou a do chefe (maior); o corpo continua em pés + 0,9 m
  _colDesc(z) {
    const R = this.R, c = z.chefe && z.chefe.capsula;
    if (z.rasteja) return R.ColliderDesc.capsule(0.1, 0.3).setTranslation(0, -0.5, 0).setDensity(110).setFriction(0.1);
    if (c) return R.ColliderDesc.capsule(c[0], c[1]).setTranslation(0, c[2], 0).setDensity(110).setFriction(0.1);
    return R.ColliderDesc.capsule(0.55, 0.3).setDensity(110).setFriction(0.1);
  }
  _trocaColisor(z) {
    if (!z.body || !z.col) return;
    this.world.owner.delete(z.col.handle); this.rw.removeCollider(z.col, false);
    z.col = this.rw.createCollider(this._colDesc(z), z.body); this.world.owner.set(z.col.handle, { type: 'zombie', ref: z });
  }
  _deactivate(z) {
    if (!z.body) return;
    const p = z.body.translation(); z.x = p.x; z.y = Math.max(this.game.mina ? this.game.mina.topo(p.x, p.z) : 0, p.y - 0.9); z.z = p.z; // integracao-6: no buraco cavado fica no fundo (não volta a y = 0)
    this.world.owner.delete(z.col.handle); this.rw.removeRigidBody(z.body); z.body = null; z.col = null;
    if (!z.dead) this.active--;
  }
  _remove(z) { if (z.body) this._deactivate(z); }

  // zumbis-v1: barulho com alcance e queda. r = raio a céu aberto; op.tipo: 'passo' | 'tiro' | 'golpe' | outro; op.jogador = vem do
  // jogador (pode virar perseguição); op.dentro = fonte dentro de casa. Parede entre a fonte e o zumbi (raio do Rapier, só nos que têm
  // corpo físico, até 24 por barulho): raio × PAREDE. Intensidade = 1 − d/raio; atenção += intensidade × ganho do tipo.
  noise(pos, r, op = {}) {
    if (!(r > 0)) return;
    const tipo = op.tipo || 'outro', ganho = GANHO_SOM[tipo] ?? GANHO_SOM.outro, sy = pos.y ?? 1.2;
    const rr = r * (op.dentro ? DENTRO : 1); let raios = 0; this.ruidos = (this.ruidos || 0) + 1;
    for (const z of this.list) {
      if (z.dead) continue;
      const d = Math.hypot(z.x - pos.x, z.z - pos.z);
      if (z.chefe) { if (d < r && z.state !== 'chase') { z.state = 'noise'; z.target = { x: pos.x + (Math.random() - .5) * 6, z: pos.z + (Math.random() - .5) * 6 }; } continue; } // regra antiga
      if (d >= rr) continue;
      let ef = rr;
      if (z.body && d > 2 && raios < 24) { raios++; if (this._parede(pos.x, sy, pos.z, z, d)) ef *= PAREDE; }
      const I = intensidade(d, ef); if (I <= 0) continue;
      this._alerta(z, I * ganho, pos.x, pos.z, !!op.jogador, I > 0.55);
      z.ouviu = (z.ouviu || 0) + 1;
    }
  }
  // tem parede/teto entre a fonte e a cabeça do zumbi? (ignora zumbis, cadáveres e o jogador)
  _parede(x, y, zz, z, d) {
    const hx = z.x, hy = z.y + 1.5, hz = z.z, dx = hx - x, dy = hy - y, dz = hz - zz, L = Math.hypot(dx, dy, dz) || 1;
    const R = this.R, ray = new R.Ray({ x, y, z: zz }, { x: dx / L, y: dy / L, z: dz / L }), W = this.world;
    const hit = this.rw.castRay(ray, L - 0.5, true, undefined, undefined, this.game.player?.col, undefined, (c) => { const o = W.owner.get(c.handle); return !o || (o.type !== 'zombie' && o.type !== 'corpse'); });
    return !!hit;
  }

  // op.fonte: 'fogo' (padrão: armas_jogo.js), 'fogo0' (pistola antiga), 'corpo' (taco/marreta/coronhada), 'explosao'
  damage(z, dmg, dir, force, point, op) {
    if (z.dead) return;
    const fonte = (op && op.fonte) || 'fogo';
    // historia-v1: cada bala pega o mesmo zumbi uma vez só (caixa do braço + cápsula; colisor trocado ao cortar a perna).
    // A bala em voo é a do _passoBala (embrulhado em _ganchoMembros, sem mudar o armas_jogo.js); bagos da escopeta = balas diferentes.
    const bala = this._bala; if (bala && fonte === 'fogo') { if (!bala._hz || bala._hzId !== bala.id) { bala._hz = new Set(); bala._hzId = bala.id; } // o objeto da bala é reaproveitado (pool): vale o id
      const zs = bala._hz; if (zs.has(z)) return; zs.add(z); }
    let res = null;
    // zumbis-v1: abate silencioso — agachado, por trás, zumbi sem perceber, taco ou marreta: morre sem barulho
    const P = this.game.player;
    if (fonte === 'corpo' && !z.chefe && P && P.agachado && (P.w === 0 || P.w === 1) && z.state !== 'chase' && z.alerta < ATENCAO.suspeito
      && Math.hypot(P.pos.x - z.x, P.pos.z - z.z) < ABATE.dist && porTras(z.yaw, z.x, z.z, P.pos.x, P.pos.z)) {
      this.abatesSilenciosos = (this.abatesSilenciosos || 0) + 1; z.silencioso = true;
      this.fx.blood(point || _p.set(z.x, 1.5, z.z)); this.audio.flesh(point);
      z.hp = 0; this._kill(z, dir, 1.5); this.ultimo = { parte: 'cabeca', cortou: null, morte: true, chefe: false, fonte, silencioso: true };
      this.game.toast?.('Abate silencioso', 1.2); return;
    }
    if (fonte === 'corpo' && P) this.game.noise?.(point || P.pos, 7, { tipo: 'golpe', jogador: true }); // pancada faz barulho (pouco)
    if (this.danoLocal && point) {
      // parte atingida: o raio do acerto (direção do tiro/golpe) contra as caixas da pose atual; sem caixa no caminho = a mais perto
      pose(z, _M, z.chefe ? z.chefe.esc : z.esc);
      _dir.copy(dir); if (_dir.lengthSq() < 1e-8) _dir.set(0, 0, 1); _dir.normalize();
      _o.copy(point).addScaledVector(_dir, -0.8);
      const h = fonte === 'explosao' ? null : raioPartes(_M, _o, _dir, 2.2);
      const parte = fonte === 'explosao' ? null : h ? h.parte : partePerto(_M, point);
      const ja = fonte === 'fogo' && point.y > z.y + 1.5; // armas_jogo.js já multiplicou como cabeça (multCabeca)
      res = aplicarDanoLocal(z, parte, dmg, fonte, ja);
      dmg = res.dano;
    }
    if (z.chefe && z.chefe.ctl && z.chefe.ctl.aoDano) dmg = z.chefe.ctl.aoDano(z, dmg, res) ?? dmg;
    z.hp -= dmg; z.stagger = z.chefe ? 0.08 : 0.35; z.state = 'chase'; z.seen = this.game.time;
    this.fx.blood(point || _p.set(z.x, 1.4, z.z));
    this.audio.flesh(point);
    if (z.body) {
      const m = z.body.mass(), k = z.chefe ? 0.15 : 1;
      z.body.applyImpulse({ x: dir.x * force * m * 0.6 * k, y: force * m * 0.12 * k, z: dir.z * force * m * 0.6 * k }, true);
    }
    if (res && res.cortou) this._cortar(z, res.cortou, dir);
    if (z.hp <= 0) this._kill(z, dir, force);
    this.ultimo = res ? { parte: res.parte, cortou: res.cortou, morte: z.dead, chefe: !!z.chefe, fonte } : null;
    if (res) this.game.historia?.aoAcertar?.(this.ultimo, z);
  }

  // historia-v1: membro cortado — o pedaço cai (caixa no pool, sem física) e fica o coto; perna = passa a rastejar (colisor baixo)
  _cortar(z, parte, dir) {
    const i = { bracoE: 2, bracoD: 3, pernaE: 4, pernaD: 5 }[parte];
    const c = CAIXAS[i], esc = z.chefe ? z.chefe.esc : z.esc;
    z.corte[parte] = false; pose(z, _M, esc); z.corte[parte] = true; // matriz do membro inteiro, antes de encolher
    const m = _M[i].clone(); m.multiply(new THREE.Matrix4().makeTranslation(0, c[1] * (1 + COTO) / 2, 0)); // centro do pedaço que sai (do coto até a ponta)
    const P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(); m.decompose(P, Q, S);
    const cor = z.chefe ? (i < 4 ? z.chefe.cores.pele : z.chefe.cores.calca) : (i < 4 ? z.skin : z.pants);
    const tam = [c[0] * 2 * S.x, (c[2] - c[1]) * (1 - COTO) * S.y, c[3] * 2 * S.z];
    if (z.chefe && z.chefe.pers && z.chefe.pers.soltarPeca(parte, dir, z.y)) { /* historia-v2: pedaço de verdade do modelo do Meshy */ }
    else { if (this.pedacos.length >= MAX_PEDACOS) this.pedacos.shift();
    // zumbis-v1: o pedaço é o braço/perna modelado (mesmas cores do zumbi; ponta de cima em carne)
    const ap = new Float32Array(z.ap || new Float32Array(16)); if (!z.ap) { _c.set(cor); ap[0] = ap[4] = ap[8] = _c.r; ap[1] = ap[5] = ap[9] = _c.g; ap[2] = ap[6] = ap[10] = _c.b; ap[3] = 0.62; ap[7] = 0.8; } ap[15] = 2;
    this.pedacos.push({ p: P, q: Q, tam, cor, perna: i >= 4, comp: -c[1], ap, esc: S.y, v: new THREE.Vector3(dir.x * 2.2 + (Math.random() - .5), 1.6, dir.z * 2.2 + (Math.random() - .5)),
      w: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 4 - 2, Math.random() * 6 - 3), chao: z.y + tam[0] * 0.5, t: 0, parado: false }); }
    this.fx.burst(P, 8, 0x5a0808, 2.2, 0.2); // pouco sangue (pedido: sem exagero)
    if (parte === 'pernaE' || parte === 'pernaD') { if (!z.rasteja) { z.rasteja = true; this._trocaColisor(z); } }
    this.cortes = (this.cortes || 0) + 1;
  }

  _kill(z, dir, force) {
    const { R, rw } = this;
    let pos = { x: z.x, y: z.y + 0.9, z: z.z }, vel = { x: 0, y: 0, z: 0 };
    if (z.body) { pos = z.body.translation(); vel = z.body.linvel(); this.world.owner.delete(z.col.handle); rw.removeRigidBody(z.body); this.active--; }
    z.dead = true; z.deadT = 0; z.state = 'dead';
    // o corpo vira uma caixa física que tomba
    z.body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pos.x, pos.y, pos.z).setRotation(new THREE.Quaternion().setFromEuler(_e.set(0, z.yaw, 0)))
      .setLinvel(vel.x, vel.y, vel.z).setAngularDamping(0.5).setCanSleep(true));
    const cc = z.chefe && z.chefe.cadaver; // historia-v1: cadáver do chefe é maior
    z.col = rw.createCollider(R.ColliderDesc.cuboid(cc ? cc[0] : 0.26, cc ? cc[1] : 0.86, cc ? cc[2] : 0.16).setDensity(150).setFriction(0.9), z.body);
    this.world.owner.set(z.col.handle, { type: 'corpse', ref: z });
    const m = z.body.mass(), f = Math.min(force, 12);
    z.body.applyImpulseAtPoint({ x: dir.x * f * m * 0.5, y: f * m * 0.1, z: dir.z * f * m * 0.5 }, { x: pos.x, y: pos.y + 0.6, z: pos.z }, true);
    this.kills++; this.game.onKill();
    if (z.chefe && z.chefe.ctl && z.chefe.ctl.aoMorrer) z.chefe.ctl.aoMorrer(z);
  }

  explode(pos, radius, power) {
    for (const z of this.list) {
      const zp = z.body ? z.body.translation() : { x: z.x, y: 0.9, z: z.z };
      const dx = zp.x - pos.x, dz = zp.z - pos.z, d = Math.hypot(dx, zp.y - pos.y, dz);
      if (d > radius) continue;
      const k = 1 - d / radius;
      const dir = _v.set(dx, 0.5, dz).normalize().clone();
      if (!z.dead) this.damage(z, power * k * 1.2, dir, 14 * k + 4, new THREE.Vector3(zp.x, zp.y, zp.z), { fonte: 'explosao' });
      else if (z.body) { const m = z.body.mass(); z.body.applyImpulse({ x: dir.x * 10 * k * m, y: 8 * k * m, z: dir.z * 10 * k * m }, true); }
    }
  }

  // ----------------------------------------------------------------------------------------
  // historia-v1: tiro/golpe nas caixas das partes que saem da cápsula (braços esticados para a frente, cabeça do que rasteja).
  // Entra pelo gancho raioNao do world.interiores (o mesmo dos móveis sem colisor): o armas_jogo.js e o player.js não mudam.
  _ganchoMembros() {
    const F = this.game.player && this.game.player.fogo;
    if (F && F._passoBala && !F._hz) { F._hz = true; const p0 = F._passoBala.bind(F); F._passoBala = (b, w) => { this._bala = b; try { return p0(b, w); } finally { this._bala = null; } }; }
    const I = this.world.interiores;
    if (I && I.raioNao && !I._membros) { I._membros = true; const r0 = I.raioNao.bind(I); I.raioNao = (o, f, maxT) => { const a = r0(o, f, maxT); const b = this.raioMembros(o, f, a ? a.t : maxT); return b || a; }; }
    this._ganchoOk = !!(F && F._hz && I && I._membros);
  }
  raioMembros(o, f, maxT) {
    let best = null; const ex = o.x + f.x * maxT, ez = o.z + f.z * maxT;
    const mx = Math.min(o.x, ex) - 1.3, Mx = Math.max(o.x, ex) + 1.3, mz = Math.min(o.z, ez) - 1.3, Mz = Math.max(o.z, ez) + 1.3;
    for (const z of this.list) {
      if (z.dead || !z.col || z.x < mx || z.x > Mx || z.z < mz || z.z > Mz) continue;
      if (this._raioCapsula(z, o, f, maxT)) continue; // a cápsula já pega este raio (Rapier): só as partes que saem dela contam aqui
      pose(z, _M, z.chefe ? z.chefe.esc : z.esc); const h = raioPartes(_M, o, f, best ? best.t : maxT, 0);
      if (h && h.t > 0 && (!best || h.t < best.t)) best = { t: h.t, own: { type: 'zombie', ref: z } };
    }
    return best;
  }

  // o raio (o + t·f, 0..maxT) passa a menos do raio da cápsula do eixo dela? (mesmas medidas do _colDesc)
  _raioCapsula(z, o, f, maxT) {
    const c = z.chefe && z.chefe.capsula, hh = z.rasteja ? 0.1 : c ? c[0] : 0.55, r = z.rasteja ? 0.3 : c ? c[1] : 0.3, ty = z.rasteja ? -0.5 : c ? c[2] : 0;
    const q = z.body ? z.body.translation() : { x: z.x, y: z.y + 0.9, z: z.z };
    // distância entre o segmento do raio e o eixo vertical da cápsula (y de cy-hh a cy+hh)
    const cy = q.y + ty, wx = o.x - q.x, wz = o.z - q.z; let best = 1e9;
    for (let k = 0; k <= 8; k++) { const t = maxT * k / 8, px = wx + f.x * t, pz = wz + f.z * t, py = o.y + f.y * t, dy = Math.max(0, Math.abs(py - cy) - hh); const d = px * px + pz * pz + dy * dy; if (d < best) best = d; }
    // refino: ponto mais perto no plano xz
    const a = f.x * f.x + f.z * f.z; if (a > 1e-9) { const t = Math.max(0, Math.min(maxT, -(wx * f.x + wz * f.z) / a)), px = wx + f.x * t, pz = wz + f.z * t, py = o.y + f.y * t, dy = Math.max(0, Math.abs(py - cy) - hh); best = Math.min(best, px * px + pz * pz + dy * dy); }
    return best < r * r;
  }

  update(dt, player, viewDist) {
    if (!this._ganchoOk) this._ganchoMembros();
    const g = this.game, px = player.pos.x, pz = player.pos.z, night = g.night, L = this.Q.level;
    this.groanCd -= dt; this.quadro = (this.quadro || 0) + 1;
    const actives = [];
    this._populacao(dt, px, pz, night, player);
    this._percebe = this._estadoJogador(player);
    // quem ganha corpo físico: a cada 0,35 s; com vaga livre, todo quadro (zumbi novo perto ganha corpo já, como antes; custo ~0,02 ms)
    if ((this._ativT = (this._ativT || 0) - dt) <= 0 || this.active < this.maxActive) { this._ativT = 0.35; this._escolheAtivos(px, pz); }
    let notado = 0;

    for (let k = this.list.length - 1; k >= 0; k--) {
      const z = this.list[k];
      if (z.dead) {
        z.deadT += dt;
        if (z.deadT > (z.chefe ? 90 : 25)) { this.world.owner.delete(z.col.handle); this.rw.removeRigidBody(z.body); this.list.splice(k, 1); }
        continue;
      }
      if (z.pop && !z.body && z.state !== 'chase' && Math.hypot(z.x - px, z.z - pz) > POP.despawn[L]) { this.list.splice(k, 1); this.sumiram = (this.sumiram || 0) + 1; continue; } // zumbis-v1: longe some (outro nasce perto)
      let x = z.x, zz = z.z;
      if (z.body) { const t = z.body.translation(); x = t.x; zz = t.z; z.x = x; z.z = zz; z.y = t.y - 0.9; }
      const dx = px - x, dz = pz - zz, d = Math.hypot(dx, dz);
      if (z.chefe) { this._quadroChefe(z, dt, d, player, actives); continue; } // historia-v1: chefes com a regra antiga (fora do escopo)
      // zumbis-v1: longe e sem física = IA 1 vez a cada POP.logicaLonge quadros (com o tempo somado)
      let dtz = dt;
      if (!z.body && d > POP.raioAtivo[L] && z.state !== 'chase') { z.acc = (z.acc || 0) + dt; if ((this.quadro + k) % POP.logicaLonge) continue; dtz = z.acc; z.acc = 0; }
      this._sentidos(z, dtz, d, dx, dz, player);
      if (z.state === 'chase') notado = 1; else if (d < 45 && z.alerta > notado) notado = Math.min(0.99, z.alerta);
      z.bl += ((z.state === 'chase' ? 1 : z.state === 'noise' ? 0.45 : 0) - z.bl) * Math.min(1, dtz * 2.5); // mistura de pose (sem pulo entre estados)
      z.ocio = (z.ocio || 0) + dtz; if (z.atkA > 0) z.atkA = Math.max(0, z.atkA - dtz * 2.2);

      // alvo
      let tx = null, tz = null, spd = 0;
      if (z.state === 'chase') {
        // vê/ouve o jogador há pouco: vai nele; senão vai ao último lugar onde o percebeu (não sabe onde ele está agora)
        if (g.time - z.seen < ATENCAO.memoria) { tx = px; tz = pz; z._pgD = undefined; } // segue o jogador um instante; o "último lugar" (ultX) só muda quando vê/ouve
        else { tx = z.ultX ?? px; tz = z.ultZ ?? pz; const dl = Math.hypot(tx - x, tz - zz);
          // sem progresso para o último lugar por 3 s (preso num muro/carro, sem caminho): desiste ali e procura em volta
          if (z._pgD === undefined || dl < z._pgD - 0.5) { z._pgD = dl; z._pgT = 0; } else z._pgT += dtz;
          if (dl < 1.6 || z._pgT > 3) { z._pgD = undefined; z.state = 'noise'; z.alerta = 0.7; z.busca = ATENCAO.busca; z.target = null; this.despistes = (this.despistes || 0) + 1; } }
        spd = (z.runner ? 3.6 : z.speed * 1.5) * (night ? 1.2 : 1);
      } else if (z.state === 'noise') {
        if (z.target) { tx = z.target.x; tz = z.target.z; spd = z.speed * (z.pressa ? 1.45 : 1.15);
          if (Math.hypot(tx - x, tz - zz) < 1.8) { z.target = null; z.pressa = false; z.busca = Math.max(z.busca || 0, ATENCAO.busca * 0.6); } }
        else { // chegou: procura em volta (passos curtos), a atenção cai; esqueceu = volta a vagar
          z.busca = (z.busca || 0) - dtz; z.wander -= dtz;
          if (z.wander < 0) { z.wander = 1.5 + Math.random() * 2; z.alvoBusca = { x: x + (Math.random() - .5) * 8, z: zz + (Math.random() - .5) * 8 }; }
          if (z.alvoBusca) { tx = z.alvoBusca.x; tz = z.alvoBusca.z; spd = z.speed * 0.55; if (Math.hypot(tx - x, tz - zz) < 0.8) z.alvoBusca = null; }
          if (z.busca <= 0 && z.alerta < ATENCAO.suspeito) { z.state = 'idle'; z.alvoBusca = null; }
        }
      } else {
        z.wander -= dtz;
        if (z.wander < 0) { z.wander = 4 + Math.random() * 8; z.target = Math.random() < 0.5 ? { x: x + (Math.random() - .5) * 14, z: zz + (Math.random() - .5) * 14 } : null; }
        if (z.target) { tx = z.target.x; tz = z.target.z; spd = z.speed * 0.45; if (Math.hypot(tx - x, tz - zz) < 1) z.target = null; }
      }
      if (z.corte && spd) spd *= fatorAndar(z); // historia-v1: perna cortada = rasteja

      let mvx = 0, mvz = 0;
      if (tx !== null) {
        const ddx = tx - x, ddz = tz - zz, dd = Math.hypot(ddx, ddz) || 1;
        mvx = ddx / dd; mvz = ddz / dd;
        if (z.sideT > 0) { z.sideT -= dtz; const sx = -mvz * z.side, sz = mvx * z.side; mvx = mvx * 0.3 + sx; mvz = mvz * 0.3 + sz; }
      } else if (z.olharX !== undefined && z.state !== 'idle') { // parado desconfiado: vira para onde percebeu algo
        const ty = Math.atan2(z.olharX - x, z.olharZ - zz); let dy = ty - z.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; z.yaw += dy * Math.min(1, dtz * 3); }

      if (z.body) {
        actives.push(z);
        z._mvx = mvx; z._mvz = mvz; z._spd = spd; z._d = d;
      } else if (spd > 0) {
        // sem física (longe, ou sem vaga de física): anda em linha reta
        z.x += mvx * spd * dtz; z.z += mvz * spd * dtz;
        if (mvx || mvz) z.yaw = Math.atan2(mvx, mvz);
        z.phase += dtz * spd * 3.2;
      }
    }
    this.notado = notado;
    this._fisica(actives, dt, player);
    this._crush();
    this._render(player, viewDist);
    this._pedacosQuadro(dt);
    this.aoDesenhar?.(dt, player, viewDist); // historia-v1: chefes (malha própria)
  }

  // historia-v1: chefe = regra antiga de sentidos e alvo (sem mudança; IA própria em chefe.ctl.quadro)
  _quadroChefe(z, dt, d, player, actives) {
    const g = this.game, px = player.pos.x, pz = player.pos.z, night = g.night, sight = night ? 13 : 26, x = z.x, zz = z.z;
    if (!z.body && d < 58 && this.world.cellAt(z.x, z.z)?.loaded) this._activate(z);
    else if (z.body && d > 72) this._deactivate(z);
    z.losT -= dt;
    if (d < sight && z.losT <= 0) { z.losT = 0.4 + Math.random() * 0.3; if (this._canSee(z, player)) { z.state = 'chase'; z.seen = g.time; } }
    if (d < (player.running ? 11 : 4) && z.state !== 'chase') { z.state = 'chase'; z.seen = g.time; }
    if (z.state === 'chase' && g.time - z.seen > 6) { z.state = 'noise'; z.target = { x: player.pos.x, z: player.pos.z }; }
    let tx = null, tz = null, spd = 0;
    if (z.state === 'chase') { tx = px; tz = pz; spd = (z.runner ? 3.6 : z.speed * 1.5) * (night ? 1.2 : 1); }
    else if (z.state === 'noise' && z.target) { tx = z.target.x; tz = z.target.z; spd = z.speed * 1.2; if (Math.hypot(tx - x, tz - zz) < 2) { z.state = 'idle'; z.target = null; } }
    else { z.wander -= dt;
      if (z.wander < 0) { z.wander = 4 + Math.random() * 8; z.target = Math.random() < 0.5 ? { x: x + (Math.random() - .5) * 14, z: zz + (Math.random() - .5) * 14 } : null; }
      if (z.target) { tx = z.target.x; tz = z.target.z; spd = z.speed * 0.45; if (Math.hypot(tx - x, tz - zz) < 1) z.target = null; } }
    if (z.corte && spd) spd *= fatorAndar(z);
    let mvx = 0, mvz = 0;
    if (tx !== null) { const ddx = tx - x, ddz = tz - zz, dd = Math.hypot(ddx, ddz) || 1; mvx = ddx / dd; mvz = ddz / dd;
      if (z.sideT > 0) { z.sideT -= dt; const sx = -mvz * z.side, sz = mvx * z.side; mvx = mvx * 0.3 + sx; mvz = mvz * 0.3 + sz; } }
    if (z.body) { actives.push(z); z._mvx = mvx; z._mvz = mvz; z._spd = spd; z._d = d; }
    else if (spd > 0 && d > 40) { z.x += mvx * spd * dt; z.z += mvz * spd * dt; if (mvx || mvz) z.yaw = Math.atan2(mvx, mvz); z.phase += dt * spd * 3.2; }
  }

  // ---- zumbis-v1: estado do jogador para os sentidos (uma vez por quadro)
  _estadoJogador(P) {
    const g = this.game, dentro = !!(g.hud && g.hud.indoor);
    const parado = !P.moving && !P.dirigindo, ag = !!P.agachado && !P.dirigindo;
    const luz = g.luzZumbi ?? (g.night ? 0 : 1);
    return { luz, dentro, agachado: ag, parado, lanterna: !!P.light, alcance: alcanceVisao(luz, { lanterna: P.light, dentro, agachado: ag, parado }), olhoY: P.pos.y + (ag ? 1.0 : 1.5) };
  }

  // ---- zumbis-v1: visão em cone + atenção. Atenção ≥ 1 persegue; ≥ suspeito investiga (vai ao último lugar visto)
  _sentidos(z, dt, d, dx, dz, player) {
    const S = this._percebe, g = this.game;
    if (z.state !== 'chase') z.alerta = Math.max(0, z.alerta - ATENCAO.queda * dt);
    if (d < (S.agachado ? VISAO.toqueAgachado : VISAO.toque) && !player.dirigindo) { this._alerta(z, 1, player.pos.x, player.pos.z, true); return; }
    // em perseguição com contato recente: olha em volta (360°) e enxerga mais longe; perdeu o contato: só o cone alerta e o alcance normal
    const caca = z.state === 'chase', contato = caca && g.time - z.seen < ATENCAO.memoria, R = S.alcance * (contato ? VISAO.perseguindo : 1);
    z.losT -= dt;
    if (d < R && z.losT <= 0) {
      const iv = 0.28 + Math.random() * 0.17, passou = iv + Math.max(0, -z.losT); z.losT = iv;
      const cone = contato ? 4 : caca || z.state === 'noise' || z.alerta >= ATENCAO.suspeito ? VISAO.coneAlerta : VISAO.cone;
      if ((cone > 3 || noCone(z.yaw, dx, dz, cone)) && this._canSee(z, player, S.olhoY)) {
        z.vendo = true;
        if (caca) { z.seen = g.time; z.ultX = player.pos.x; z.ultZ = player.pos.z; }
        else this._alerta(z, ganhoVisao(d, R) * Math.min(0.6, passou), player.pos.x, player.pos.z, true);
      } else z.vendo = false;
    } else if (d >= R) z.vendo = false;
  }
  // soma atenção a partir de um estímulo em (x, z). doJogador: o estímulo é o jogador (vira perseguição se encher)
  _alerta(z, ganho, x, zz, doJogador, pressa) {
    if (z.chefe || z.dead) return;
    const g = this.game;
    if (z.state === 'chase') { if (doJogador) { z.seen = g.time; z.ultX = x; z.ultZ = zz; } else if (ganho > 0.5) { z.ultX = x; z.ultZ = zz; } return; }
    z.alerta = Math.min(1, z.alerta + ganho); z.olharX = x; z.olharZ = zz;
    if (z.alerta >= 1 && doJogador) {
      z.state = 'chase'; z.seen = g.time; z.ultX = x; z.ultZ = zz; z.target = null;
      if (this.groanCd <= 0 && z.body) { this.audio.groan(z.body.translation()); this.groanCd = 0.5; }
    } else if (z.alerta >= ATENCAO.suspeito) {
      // investiga: anda até perto de onde veio (erro proporcional à distância)
      const e = Math.min(6, Math.hypot(x - z.x, zz - z.z) * 0.12 + (doJogador ? 0.3 : 1));
      z.state = 'noise'; z.busca = ATENCAO.busca; z.pressa = !!pressa || z.alerta > 0.75;
      z.target = { x: x + (Math.random() - .5) * 2 * e, z: zz + (Math.random() - .5) * 2 * e };
    }
  }

  // ---- zumbis-v1: escolhe quem tem corpo físico: os mais perto (chefe sempre), dentro do raio ativo, com o setor carregado
  _escolheAtivos(px, pz) {
    const L = this.Q.level, Ra = POP.raioAtivo[L], cand = [];
    for (const z of this.list) { if (z.dead || z.chefe) continue; const d = Math.hypot(z.x - px, z.z - pz); z._da = d;
      if (z.body && d > Ra + 14) this._deactivate(z); else if (d < Ra) cand.push(z); }
    cand.sort((a, b) => a._da - b._da);
    let livres = this.maxActive - this.active;
    for (let i = 0; i < cand.length; i++) {
      const z = cand[i]; if (z.body) continue;
      if (livres <= 0) { // troca: o ativo mais longe (que não persegue) cede a vaga se este está bem mais perto
        let pior = null; for (let j = cand.length - 1; j > i; j--) { const o = cand[j]; if (o.body && o.state !== 'chase' && !(o.y < -0.3) && o._da > z._da + 8) { pior = o; break; } } // integracao-6: zumbi caído num buraco (y < −0,3) não cede a vaga
        if (!pior) break; this._deactivate(pior); livres++;
      }
      if (this.world.cellAt(z.x, z.z)?.loaded) { this._activate(z); livres--; }
    }
  }

  // ---- zumbis-v1: população em volta do jogador (nasce no anel fora da vista; some longe em update). Cap pela qualidade.
  _populacao(dt, px, pz, night, player) {
    if (this.semPop) return; // testes que isolam o jogador (zumbis mandados para longe) desligam a população
    const L = this.Q.level, cap = this.capPop = capDe(L, night);
    this._popT = (this._popT || 0) - dt; if (this._popT > 0) return; this._popT = 0.25;
    let n = 0; for (const z of this.list) if (!z.dead && z.pop) n++;
    this.nPop = n;
    if (n >= cap || this.list.length >= this.max) return;
    // até 3 por vez; de preferência atrás da câmera (sem aparecer do nada na frente)
    const fx = -Math.sin(player.yaw || 0), fz = -Math.cos(player.yaw || 0);
    for (let k = 0; k < 3 && n < cap && this.list.length < this.max; k++) {
      const p = this._pontoAnel(px, pz, POP.nasceMin[L], POP.raio[L], fx, fz); if (!p) break;
      const z = this._make(p[0], p[1]); z.pop = true; this.list.push(z); n++; this.nasceram = (this.nasceram || 0) + 1;
    }
  }
  _pontoAnel(px, pz, r0, r1, fx, fz) {
    const P = this._ptsPerto(px, pz, r1); if (!P.length) return null;
    let melhor = null;
    for (let t = 0; t < 30; t++) {
      const q = P[(Math.random() * P.length) | 0], x = q[0] + (Math.random() - .5) * 3, z = q[1] + (Math.random() - .5) * 3, d = Math.hypot(x - px, z - pz);
      if (d < r0 || d > r1) continue;
      const frente = ((x - px) * fx + (z - pz) * fz) / d; // > 0,5 = na frente da câmera
      if (frente < 0.3) return [x, z]; if (!melhor) melhor = [x, z];
    }
    return melhor;
  }
  // pontos de rua até r1+6 m do jogador (lista em cache; refeita quando ele anda 15 m). Antes sorteava do mapa todo e quase nunca caía no anel.
  _ptsPerto(px, pz, r1) {
    const c = this._ptsC;
    if (c && c.r === r1 && Math.hypot(px - c.x, pz - c.z) < 15) return c.l;
    const P = this.world.roadPts || [], R = r1 + 6, l = [];
    for (const q of P) { const dx = q[0] - px, dz = q[1] - pz; if (dx * dx + dz * dz < R * R) l.push(q); }
    this._ptsC = { x: px, z: pz, r: r1, l };
    return l;
  }

  // ---- separação + movimento físico (igual a antes; ataque marca a pose de bote)
  _fisica(actives, dt, player) {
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
      if (a.chefe && a.chefe.ctl && a.chefe.ctl.quadro(a, dt, player, this)) continue; // historia-v1: chefe com IA própria (habilidade, ataque)
      if (a.stagger > 0) { a.stagger -= dt; a.phase += dt * 2; continue; }
      let mvx = a._mvx + sx * 1.5, mvz = a._mvz + sz * 1.5;
      const ml = Math.hypot(mvx, mvz);
      if (ml > 1) { mvx /= ml; mvz /= ml; }
      // ataque ao jogador
      const dy = Math.abs(player.pos.y - a.y);
      if (a.state === 'chase' && a._d < 1.45 && dy < 1.6) {
        mvx *= 0.1; mvz *= 0.1;
        if (a.atk <= 0) { a.atk = 1.15; a.atkA = 1; player.hurt((this.game.night ? 15 : 11) * (a.corte ? fatorAtaque(a) : 1), a); }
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
              this.audio.hit(_p); a.atkA = 1;
            } else if (o && o.type === 'crate') this.world.breakCrate(o.ref);
            else { a.side = Math.random() < 0.5 ? 1 : -1; a.sideT = 1.2; a.stuck = 0; }
          }
        }
      } else a.stuck = Math.max(0, a.stuck - dt * 2);
      if (this.groanCd <= 0 && a._d < 25 && Math.random() < dt * 0.4) { this.audio.groan(a.body.translation()); this.groanCd = 0.8; }
    }
  }

  // historia-v1: pedaços caindo (gravidade simples até o chão do zumbi, giro amortecido) e deitados; somem em 30 s
  _pedacosQuadro(dt) {
    const L = this.pedacos, V = this.vis; let nb = 0, np = 0;
    for (let k = L.length - 1; k >= 0; k--) { const q = L[k]; q.t += dt; if (q.t > 30) L.splice(k, 1); }
    for (const q of L) {
      if (!q.parado) {
        q.v.y -= 9.8 * dt; q.p.addScaledVector(q.v, dt);
        _q.setFromEuler(_e.set(q.w.x * dt, q.w.y * dt, q.w.z * dt)); q.q.premultiply(_q);
        if (q.p.y <= q.chao) { q.p.y = q.chao; if (Math.abs(q.v.y) < 1.2) { q.parado = true; // deita: eixo comprido na horizontal
            _v.set(0, 1, 0).applyQuaternion(q.q); _v.y = 0; if (_v.lengthSq() < 1e-4) _v.set(1, 0, 0); _v.normalize();
            q.q.setFromUnitVectors(_e2.set(0, 1, 0), _v); } else { q.v.y *= -0.3; q.v.x *= 0.5; q.v.z *= 0.5; q.w.multiplyScalar(0.5); } }
      }
      // malha do membro inteiro (pivô no ombro/quadril): o centro dela (y = −comp/2) vai no centro do pedaço
      const M = q.perna ? V.pedP : V.pedB, i = q.perna ? np++ : nb++;
      _m.compose(q.p, q.q, _s.set(1, q.esc || 1, 1)).multiply(_l.makeTranslation(0, q.comp * 0.5, 0)); _s.set(1, 1, 1);
      M.setMatrixAt(i, _m); M.geometry.getAttribute('iZ').array.set(q.ap, i * 16);
    }
    for (const [M, n] of [[V.pedB, nb], [V.pedP, np]]) { M.count = n; if (n || M._n) { M.instanceMatrix.needsUpdate = true; M.geometry.getAttribute('iZ').needsUpdate = true; } M._n = n; M.visible = n > 0; }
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
          this.damage(z, 120, _v.set(v.x, 0, v.z).normalize().clone(), 6, new THREE.Vector3(z.x, z.y + 1, z.z), { fonte: 'explosao' }); break;
        }
      }
    }
  }

  _ray(x, y, z, dx, dy, dz, len, exclude) {
    const R = this.R;
    const ray = new R.Ray({ x, y, z }, { x: dx, y: dy, z: dz });
    return this.rw.castRay(ray, len, true, undefined, undefined, exclude, undefined);
  }

  _canSee(z, player, olhoY) {
    const hx = z.x, hy = z.y + 1.55, hz = z.z;
    const ex = player.pos.x, ey = olhoY ?? player.pos.y + 1.5, ez = player.pos.z;
    const dx = ex - hx, dy = ey - hy, dz = ez - hz, d = Math.hypot(dx, dy, dz);
    const hit = this._ray(hx, hy, hz, dx / d, dy / d, dz / d, d, z.col || undefined);
    if (!hit) return true;
    return hit.collider.handle === player.col.handle || (hit.timeOfImpact ?? hit.toi) > d - 0.5;
  }

  // zumbis-v1: perto = 6 partes (pose completa, mesma do dano por parte); longe = corpo único (1 matriz, pernas balançam no sombreador).
  // Morto, rastejando, sem membro ou no modo antigo (lod = false) = sempre perto.
  _render(player, viewDist) {
    const V = this.vis, L = this.Q.level, vd2 = viewDist * viewDist, pr = this.lod === false ? 1e9 : POP.perto[L], pr2 = pr * pr;
    const aT = V.torso.geometry.getAttribute('iZ').array, aH = V.head.geometry.getAttribute('iZ').array, aA = V.arm.geometry.getAttribute('iZ').array,
      aL = V.leg.geometry.getAttribute('iZ').array, aF = V.longe.geometry.getAttribute('iZ').array;
    let n = 0, nf = 0;
    for (const z of this.list) {
      if (z.chefe) continue; // historia-v1: chefes têm malha própria (chefes.js)
      const dx = z.x - player.pos.x, dz = z.z - player.pos.z, d2 = dx * dx + dz * dz;
      if (d2 > vd2) continue;
      const C = z.corte, ap = z.ap;
      if (!z.dead && !z.rasteja && !C && d2 > pr2) {
        raiz(z, _b, z.esc); V.longe.setMatrixAt(nf, _b); aF.set(ap, nf * 16); aF[nf * 16 + 15] = z.phase; nf++; continue;
      }
      if (z.dead) {
        const p = z.body.translation(), r = z.body.rotation(), e = z.esc;
        _b.compose(_p.set(p.x, p.y, p.z), _q.set(r.x, r.y, r.z, r.w), e ? _s.set(e[0], e[1], e[0]) : _s.set(1, 1, 1)).multiply(_l.makeTranslation(0, -0.9, 0)); _s.set(1, 1, 1);
        this.mTorso.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.18, 0), _q.identity(), _s)));
        this.mHead.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.66, 0.1), _q.setFromEuler(_e.set(0.15, 0, 0)), _s)));
        for (let s = 0; s < 2; s++) {
          const sg = s ? 1 : -1;
          this.mArm.setMatrixAt(n * 2 + s, _m.multiplyMatrices(_b, _l.compose(_p.set(0.32 * sg, 1.45, 0.05), _q.setFromEuler(_e.set(0, 0, 0.08 * sg)), _s.set(1, C && C[s ? 'bracoD' : 'bracoE'] ? COTO : 1, 1)))); _s.set(1, 1, 1);
          this.mLeg.setMatrixAt(n * 2 + s, _m.multiplyMatrices(_b, _l.compose(_p.set(0.12 * sg, 0.86, 0), _q.identity(), _s.set(1, C && C[s ? 'pernaD' : 'pernaE'] ? COTO : 1, 1)))); _s.set(1, 1, 1);
        }
      } else {
        pose(z, _M, z.esc); // historia-v1: mesma pose do teste de acerto por parte (de pé ou rastejando; cotos encolhidos)
        this.mTorso.setMatrixAt(n, _M[0]); this.mHead.setMatrixAt(n, _M[1]);
        this.mArm.setMatrixAt(n * 2, _M[2]); this.mArm.setMatrixAt(n * 2 + 1, _M[3]);
        this.mLeg.setMatrixAt(n * 2, _M[4]); this.mLeg.setMatrixAt(n * 2 + 1, _M[5]);
      }
      aT.set(ap, n * 16); aH.set(ap, n * 16);
      aA.set(ap, n * 32); aA.set(ap, n * 32 + 16); aA[n * 32 + 15] = C && C.bracoE ? 1 : 0; aA[n * 32 + 31] = C && C.bracoD ? 1 : 0;
      aL.set(ap, n * 32); aL.set(ap, n * 32 + 16); aL[n * 32 + 15] = C && C.pernaE ? 1 : 0; aL[n * 32 + 31] = C && C.pernaD ? 1 : 0;
      n++;
    }
    for (const m of [this.mTorso, this.mHead]) { m.count = n; m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('iZ').needsUpdate = true; }
    for (const m of [this.mArm, this.mLeg]) { m.count = n * 2; m.instanceMatrix.needsUpdate = true; m.geometry.getAttribute('iZ').needsUpdate = true; }
    V.longe.count = nf; V.longe.visible = nf > 0; if (nf) { V.longe.instanceMatrix.needsUpdate = true; V.longe.geometry.getAttribute('iZ').needsUpdate = true; }
    this.nPerto = n; this.nLonge = nf;
  }
  // números para os testes de desempenho
  desempenho() { let ag = 0, sus = 0, caca = 0; for (const z of this.list) { if (z.dead || z.chefe) continue; if (z.state === 'chase') caca++; else if (z.alerta >= ATENCAO.suspeito) sus++; else ag++; }
    return { perto: this.nPerto, longe: this.nLonge, ativos: this.active, pop: this.nPop, cap: this.capPop, calmos: ag, suspeitos: sus, perseguindo: caca, nasceram: this.nasceram || 0, sumiram: this.sumiram || 0 }; }
}
