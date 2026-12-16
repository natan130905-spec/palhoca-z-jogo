// Jogador em primeira pessoa: controlador cinemático do Rapier, armas e dinamite.
import { poseGolpe } from './golpe.js';
import * as THREE from 'three';
import { RUIDO } from './zumbi_sentidos.js'; // zumbis-v1

export const WEAPONS = [
  { name: 'Taco', melee: true, range: 2.5, dmg: 36, chunk: 16, force: 3.5, cd: 0.5, stam: 6, hitAt: 0.13, rad: 0.45 },
  { name: 'Marreta', melee: true, range: 2.7, dmg: 75, chunk: 60, force: 10, cd: 1.0, stam: 15, hitAt: 0.28, rad: 0.85 },
  { name: 'Pistola', melee: false, range: 120, dmg: 55, chunk: 14, force: 4, cd: 0.3, stam: 0, hitAt: 0, rad: 0.15 },
];

const _v = new THREE.Vector3(), _f = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Quaternion();
const _r = new THREE.Vector3(), _d = new THREE.Vector3(), _g = new THREE.Vector3(), UPV = new THREE.Vector3(0, 1, 0);
const CONE = [[0, -0.28], [0.26, 0], [-0.26, 0], [0.22, -0.3], [-0.22, -0.3], [0, -0.6]]; // golpe largo: [giro para o lado, para baixo] em rad
// escala-v1: velocidades e passos em medida de gente (antes andar 3,8 m/s com passo de 1,31 m: "anda como gigante").
// Andar 1,8 m/s a 2,4 passos/s = 0,75 m por passo; correr 6,0 m/s a 3,3 passos/s (antes 6,8 no código, 6,73 medido em regime). Joystick pela metade: metade da velocidade e passos mais curtos.
const _qi = new THREE.Quaternion(), _ei = new THREE.Euler(); // maos-v24: _inercia
export const AGACHADO_VEL = 0.5; // zumbis-v1: agachado anda a 0,9 m/s
export const ANDAR = 1.8, CORRER = 6.0, PASSOS_ANDAR = 2.4, PASSOS_CORRER = 3.3;

// modelos da arma na mão (as mãos de caixa saíram: os braços de maos.js seguram as armas)
export function viewModels() {
  const wood = new THREE.MeshLambertMaterial({ color: 0x9a6b3c });
  const steel = new THREE.MeshLambertMaterial({ color: 0x55585c });
  const black = new THREE.MeshLambertMaterial({ color: 0x1c1c1e });
  const bat = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.016, 0.7, 10), wood); b1.position.y = 0.27; bat.add(b1); // V3.1: cabo mais fino (era 0,045/0,022): a mão fecha de verdade
  const ham = new THREE.Group();
  const h1 = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.8, 8), wood); h1.position.y = 0.3; ham.add(h1); // V3.1: cabo mais fino (era 0,022)
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.075, 0.19), steel); h2.position.y = 0.7; ham.add(h2); // V2.1: cabeça proporcional ao cabo (era 0,13×0,13×0,3)
  const gun = new THREE.Group();
  const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 0.22), black); g1.position.set(0, 0.06, -0.08); gun.add(g1);
  const g2 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.115, 0.05), black); g2.rotation.x = 0.25; gun.add(g2); // V3.1: cabo com medida de pistola (era 0,045 × 0,12 × 0,06)
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffd070 }));
  flash.position.set(0, 0.06, -0.24); flash.visible = false; gun.add(flash); gun.userData.flash = flash;
  return [bat, ham, gun];
}

export class Player {
  constructor(ctx) {
    Object.assign(this, ctx); // camera, rw, R, world, zombies, game, input, audio, fx, vmScene
    const { R, rw } = this;
    this.pos = new THREE.Vector3(); this.yaw = 0; this.pitch = 0; this.vy = 0;
    this.eye = new THREE.Vector3(); this._prev = new THREE.Vector3(); this._cur = new THREE.Vector3(); // interpolação da câmera
    this.body = rw.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 1, 0).setCanSleep(false));
    this.col = rw.createCollider(R.ColliderDesc.capsule(0.5, 0.33), this.body);
    this.cc = rw.createCharacterController(0.03);
    this.cc.enableAutostep(0.55, 0.15, true);
    this.cc.enableSnapToGround(0.4);
    this.cc.setMaxSlopeClimbAngle(55 * Math.PI / 180);
    this.cc.setApplyImpulsesToDynamicBodies(true);
    try { this.cc.setCharacterMass(85); } catch (e) {}
    this.vm = viewModels(); this.vmRoot = new THREE.Group(); this.vm.forEach(m => { m.visible = false; this.vmRoot.add(m); });
    this.vmScene.add(this.vmRoot);
    this.flashlight = new THREE.SpotLight(0xfff2d0, 0, 38, 0.5, 0.5, 1.2);
    this.camera.add(this.flashlight); this.camera.add(this.flashlight.target); this.flashlight.target.position.set(0, -0.3, -5);
    this.bombs = []; this.reset(0, 0);
  }

  reset(x, z) {
    this.hp = 100; this.stam = 100; this.food = 100; this.ammo = 12; this.dyn = 3; this.w = 0; this.cd = 0; this.swingT = -1;
    this.light = false; this.dead = false; this.running = false; this.agachado = false; this.agK = 0; this.vy = 0; this.bob = 0; this.hurtT = 0;
    this.tYaw = undefined; this.hvx = this.hvz = 0; this.hsS = 0; this.landT = undefined; this.mx = this.mz = 0; this.moving = false;
    this.pos.set(x, 0, z); this.body.setTranslation({ x, y: 0.85 + 0.05, z }, true); this.body.setNextKinematicTranslation({ x, y: 0.9, z });
    this._prev.set(x, 0.9, z); this._cur.set(x, 0.9, z); this.eye.set(x, 0.9, z);
    this.setWeapon(0, true);
  }

  // semAnim: reinício (sem guardar/sacar). Com os braços (maos.js) o modelo mostrado troca no meio da animação; a arma do jogo troca na hora.
  setWeapon(i, semAnim) {
    const de = this.w; this.w = i;
    // armas-v2: índice 2 = arma de fogo; qual delas (uid do item) fica em this.fogo. Sem uma válida, pega a primeira da mochila.
    if (i === 2 && this.fogo && !this.fogo.entrada()) { const u = this.game.invUI?.primeiraArmaFogo?.(); if (u) this.fogo.equipar(u); }
    if (i !== 2 && this.fogo) this.fogo.soltarZoom(this.camera);
    if (this.maos) { if (semAnim) this.maos.imediato(i); else if (i !== de) this.maos.trocar(i); }
    else this.vm.forEach((m, k) => m.visible = k === i);
    this.game.hudWeapon();
  }

  // armas-v2: equipa a arma de fogo do item (uid). Trocar entre duas armas de fogo também guarda uma e saca a outra.
  equiparArma(uid, semAnim) {
    if (!this.fogo) return;
    const muda = uid !== this.fogo.uid; this.fogo.equipar(uid);
    if (this.w !== 2) this.setWeapon(2, semAnim);
    else { if (muda && this.maos && !semAnim) { this.maos.trocar(2); this.fogo.trocando = true; } this.game.hudWeapon(); }
  }

  // historia-v1: empurrão de fora (m/s na horizontal + pulo opcional), aplicado nos passos de física
  empurrar(vx, vz, vy = 0) { this.empX = (this.empX || 0) + vx; this.empZ = (this.empZ || 0) + vz; if (vy > 0 && this.vy < vy) { this.vy = vy; this.grounded = false; } }
  hurt(dmg, from) {
    if (this.dead) return;
    if (this.dirigindo) dmg = this.dirigindo.absorver(dmg, from); // veiculos-v1: dentro do carro a lataria segura parte do golpe
    this.hp -= dmg; this.hurtT = 0.4; this.audio.hurt(); this.game.flashHurt();
    this.game.shake(0.12);
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.game.gameOver(); }
  }

  // ---- por quadro, ANTES dos passos de física: olhar, ações, intenção de movimento
  update(dt) {
    const inp = this.input;
    // olhar: a entrada do quadro (soma de todos os eventos de toque/mouse) é aplicada uma vez aqui
    if (this.tYaw === undefined) { this.tYaw = this.yaw; this.tPitch = this.pitch; }
    if (Math.abs(this.tYaw - this.yaw) > 1.5) this.tYaw = this.yaw; // teleporte / reinício
    const lk = inp.takeLook(dt);
    const zm = this.fogo && this.w === 2 ? this.fogo.zoomAtual : 1; // mirando com zoom: o olhar fica mais fino na mesma proporção
    this.tYaw -= lk.dx / zm; this.tPitch -= lk.dy / zm;
    this.tPitch = Math.max(-1.5, Math.min(1.5, this.tPitch));
    // suavização leve, menos de 1 quadro de atraso (antes k = 22: 45 ms de constante, mira 46–58 ms atrás do dedo):
    // toque 16 ms (o toque chega a 120–180 Hz, fora do ritmo da tela); mouse 8 ms (só tira o serrilhado de mouse 125 Hz)
    { const kl = 1 - Math.exp(-dt * (lk.touch ? 60 : 120)); this.yaw += (this.tYaw - this.yaw) * kl; this.pitch += (this.tPitch - this.pitch) * kl; }
    if (inp.use) { inp.use = false; this._use(); }
    // trocar arma / luz
    if (inp.next) { inp.next = false; this._proxima(); } // só armas que estão no inventário (armas-v2: cada arma de fogo é uma parada)
    if (inp.pick >= 0) { if (this.game.hasWeapon(inp.pick)) this.setWeapon(inp.pick); inp.pick = -1; }
    if (inp.light) { inp.light = false; this.light = !this.light; }
    this.flashlight.intensity = this.light ? 40 : 0;

    // intenção de movimento (aplicada nos passos fixos de física, em step())
    let mx = inp.move.x, mz = inp.move.y; if (this.dirigindo || this.game.veiculos?.reparo) { mx = mz = 0; inp.bomb = false; } // veiculos-v1: dirigindo, as teclas/joystick vão para o carro
    const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
    const moving = ml > 0.1;
    this.mx = mx; this.mz = mz; this.moving = moving; this.ml = Math.min(1, ml); // escala-v1: quanto o joystick está empurrado (cadência dos passos)
    // correr + atacar (pedido do responsável, cidade parte 2): quem já está correndo continua até o fôlego acabar (> 0); o golpe não
    // derruba o correr (ver late(): o custo do golpe correndo não leva o fôlego abaixo de 2)
    this.running = inp.run && moving && (this.stam > 1 || (this.running && this.stam > 0));
    if (this.running) this.stam -= 16 * dt * (this.game.pk?.folego ?? 1); else this.stam = Math.min(100, this.stam + 11 * dt);
    if (this.stam < 0) this.stam = 0;
    // zumbis-v1: agachar (C / botão AGACHAR): mais quieto e mais devagar; correr ou pular levanta
    if (inp.teclaC) { inp.teclaC = false; if (this.running && this.game.pk) inp.desl = true; else inp.agachar = true; } // integracao-6: tecla C (ui.js)
    if (inp.agachar) { inp.agachar = false; this.agachado = !this.agachado && !this.dirigindo; }
    if (this.agachado && (this.running || this.dirigindo)) this.agachado = false;
    if (this.agachado && inp.jump) { inp.jump = false; this.agachado = false; }
    this.agK = (this.agK || 0) + ((this.agachado ? 1 : 0) - (this.agK || 0)) * Math.min(1, dt * 9);

    // fome e vida
    this.food = Math.max(0, this.food - dt * 0.17);
    if (this.food <= 0) this.hp -= dt * 0.6; else if (this.food > 55 && this.hp < 100 && !this.game.pk?.sangrando) this.hp = Math.min(100, this.hp + dt * 0.35);
    if (this.hp <= 0 && !this.dead) { this.hp = 0; this.dead = true; this.game.gameOver(); }
  }

  // ---- passo fixo (1/60 s), chamado logo antes de cada rw.step(): move o controlador do Rapier
  step(h) {
    if (this.dirigindo) { this.dirigindo.passoJogador(this); return; } // veiculos-v1: o corpo vai no banco do carro
    if (this.game.pk && this.game.pk.passo(this, h)) return; // parkour-v1: salto/escalada/janela/escada de mão movem o corpo (caminho roteirizado)
    const inp = this.input, { R } = this;
    const speed = (this.running ? CORRER * (this.game.pk?.velocidade ?? 1) : this.agachado ? ANDAR * AGACHADO_VEL : ANDAR) * (this.world.nat ? this.world.nat.fatorAndar(this.pos.x, this.pos.z) : 1) * (this.fatorExtra ?? 1), mx = this.mx || 0, mz = this.mz || 0; // vegetação: água rasa do riacho = 55% — historia: fatorExtra (tontura da chinelada) — parkour: Agilidade na corrida — zumbis: agachado mais lento
    const sy = Math.sin(this.yaw), cy = Math.cos(this.yaw);
    // mz positivo = para frente (direção -z da câmera)
    let tvx = (mx * cy - mz * sy) * speed, tvz = (-mx * sy - mz * cy) * speed;
    if (this.hold) { tvx = tvz = 0; this.hvx = this.hvz = 0; }
    // rampa curta: 0 → andar em ~0,06 s, correr em ~0,19 s; freio em ~0,04–0,12 s (tira o "tranco" de 1 quadro)
    const dvx = tvx - (this.hvx || 0), dvz = tvz - (this.hvz || 0), dl = Math.hypot(dvx, dvz);
    const acc = (Math.hypot(tvx, tvz) >= Math.hypot(this.hvx || 0, this.hvz || 0) ? 32 : 48) * h;
    if (dl <= acc) { this.hvx = tvx; this.hvz = tvz; } else { this.hvx = (this.hvx || 0) + dvx / dl * acc; this.hvz = (this.hvz || 0) + dvz / dl * acc; }
    if (this.deslV) { this.hvx = this.deslV.x; this.hvz = this.deslV.z; } // parkour-v1: deslizando (velocidade da corrida, freando)
    this.vy -= 22 * h;
    if (inp.jump) { inp.jump = false; if (this.grounded && !this.game.pk?.pular(this)) { this.vy = 7; } } // parkour-v1: perto de obstáculo/janela/escada vira movimento
    const desired = { x: this.hvx * h, y: this.vy * h, z: this.hvz * h };
    if (this.empX || this.empZ) { // historia-v1: empurrão (arroto do Gordão etc.), some aos poucos
      desired.x += this.empX * h; desired.z += this.empZ * h; const k = Math.exp(-h * 2.4); this.empX *= k; this.empZ *= k;
      if (Math.abs(this.empX) + Math.abs(this.empZ) < 0.05) this.empX = this.empZ = 0; }
    if (this.hold) { desired.x = desired.y = desired.z = 0; this.vy = 0; } // colisões do entorno ainda carregando
    this.cc.computeColliderMovement(this.col, desired, R.QueryFilterFlags.EXCLUDE_SENSORS);
    let mv = this.cc.computedMovement();
    // defesa (Etapa 5): movimento ou posição não finitos derrubavam o jogo ("reading 'cz'" em cellNear, visto 2× no MB1, causa não
    // confirmada). Movimento NaN → fica parado neste passo; corpo NaN → volta ao último ponto válido. Conta e guarda o 1º caso p/ testes.
    { const tt = this.body.translation(), okMv = Number.isFinite(mv.x + mv.y + mv.z), okT = Number.isFinite(tt.x + tt.y + tt.z);
      if (!okMv || !okT) { this.nanFix = (this.nanFix || 0) + 1; if (!this.nanInfo) this.nanInfo = { mv: [mv.x, mv.y, mv.z], body: [tt.x, tt.y, tt.z], desired: [desired.x, desired.y, desired.z], hv: [this.hvx, this.vy, this.hvz] };
        if (!okMv) mv = { x: 0, y: 0, z: 0 };
        if (!okT && this._okPos) { this.body.setTranslation(this._okPos, true); this.hvx = this.hvz = 0; this.vy = 0; } } }
    this.grounded = this.cc.computedGrounded();
    if (this.grounded && this.vy < 0) this.vy = -1;
    if (mv.y > desired.y + 0.001 && this.vy > 0 && mv.y < desired.y * 0.5) this.vy = 0;
    const t = this.body.translation();
    const np = { x: t.x + mv.x, y: t.y + mv.y, z: t.z + mv.z };
    { const ch = 0.86 + (this.game.mina ? this.game.mina.chaoMin(np.x, np.z) : 0); if (np.y < ch) { np.y = ch; if (this.vy < 0) this.vy = -1; this.grounded = true; } } // mineracao-v1: buraco cavado deixa descer
    // escala-v1: piso desenhado sem colisão (casas 0,106 m, praça 0,16, deque 0,30 — piso.js): os pés ficam nele, não 10–16 cm abaixo.
    // Sobe no máximo 3,5 cm por passo de física (10 cm em 3 passos = 50 ms), como um degrau, sem tranco na câmera.
    { const pv = this.game.piso ? this.game.piso.y(np.x, np.z) : 0;
      if (pv > 0 && np.y < 0.86 + pv && np.y > 0.86 + pv - 0.45) { np.y = Math.min(0.86 + pv, Math.max(np.y, t.y) + 0.035); if (this.vy < 0) this.vy = -1; this.grounded = true; } }
    if (!Number.isFinite(np.x + np.y + np.z)) { np.x = this._okPos ? this._okPos.x : 0; np.y = this._okPos ? this._okPos.y : 0.9; np.z = this._okPos ? this._okPos.z : 0; }
    else (this._okPos || (this._okPos = { x: 0, y: 0, z: 0 })).x = np.x, this._okPos.y = np.y, this._okPos.z = np.z;
    this.body.setNextKinematicTranslation(np);
    this.pos.set(np.x, np.y - 0.83, np.z);
    // estados para a interpolação da câmera: onde o corpo está (fim do passo anterior; já inclui teleportes) e onde estará
    this._prev.set(t.x, t.y, t.z); this._cur.set(np.x, np.y, np.z);
  }

  // Q / roda do mouse: Taco → Marreta → cada arma de fogo da mochila (na ordem da grade) → Taco
  _proxima() {
    const lista = []; if (this.game.hasWeapon(0)) lista.push([0]); if (this.game.hasWeapon(1)) lista.push([1]);
    for (const u of this.game.invUI?.armasFogo?.() || []) lista.push([2, u]);
    if (!lista.length) return;
    const k = lista.findIndex(o => o[0] === this.w && (o[0] !== 2 || o[1] === this.fogo?.uid)), n = lista[(k + 1) % lista.length];
    if (n[0] === 2) this.equiparArma(n[1]); else this.setWeapon(n[0]);
  }

  // ---- por quadro, DEPOIS dos passos: câmera interpolada (alfa = fração do próximo passo já decorrida), ataque, viewmodel
  late(dt, alpha = 1) {
    const inp = this.input;
    { const t = this.body.translation(); // teleporte (diagnóstico, testes, reinício) sem passo ainda: sem interpolar
      if (Math.abs(t.x - this._cur.x) + Math.abs(t.y - this._cur.y) + Math.abs(t.z - this._cur.z) > 1) { this._prev.set(t.x, t.y, t.z); this._cur.copy(this._prev); } }
    const eye = this.eye.lerpVectors(this._prev, this._cur, Number.isFinite(alpha) ? Math.max(0, Math.min(1, alpha)) : 1);
    // câmera
    const B = this.bobMul ?? 1, moving = this.moving;
    const hs = moving && this.grounded ? (this.running ? 1.7 : this.agachado ? 0.7 : 1) : 0;
    this.hsS = (this.hsS || 0) + (hs - (this.hsS || 0)) * Math.min(1, dt * 7); // balanço entra e sai aos poucos
    const hsS = this.hsS;
    // escala-v1: o balanço avança π por passo (sobe-desce da câmera = sin(2·bob), um por pé); cadência de andar → correr pela mistura `run`.
    // Som de passo em CADA pé, no ponto mais baixo do balanço (antes: 1 som a cada 2 passos, com o balanço a 2,9 passos/s andando).
    const runC = Math.min(1, Math.max(0, hsS - 1) / 0.7), cad = Math.min(1, hsS) * PASSOS_ANDAR * (0.6 + 0.4 * (this.ml ?? 1)) + runC * (PASSOS_CORRER - PASSOS_ANDAR);
    const pb = this.bob; this.bob += dt * cad * Math.PI;
    if (hs && Math.floor((this.bob - 0.75 * Math.PI) / Math.PI) > Math.floor((pb - 0.75 * Math.PI) / Math.PI)) { if (!this.agachado) this.audio.step(this.running); this.game.passo?.(); } // zumbis-v1: passo = barulho
    const cam = this.camera;
    this.breathT = (this.breathT || 0) + dt * (1.4 + (1 - this.stam / 100) * 2.2);
    const tired = 1 - this.stam / 100, br = Math.sin(this.breathT), bB = 0.4 + 0.6 * B;
    const run = Math.min(1, Math.max(0, hsS - 1) / 0.7); // 0 andando → 1 correndo (contínuo)
    this.roll = (this.roll || 0) + ((-(this.mx || 0) * 0.012 * (moving ? 1 : 0) + Math.sin(this.bob) * 0.006 * hsS) * B - (this.roll || 0)) * Math.min(1, dt * 6);
    if (!this.grounded) this.air = (this.air || 0) + dt; else { if ((this.air || 0) > 0.35) { this.landT = 0; this.game.passo?.('pouso'); } this.air = 0; }
    if (this.landT !== undefined) { this.landT += dt; if (this.landT > 0.3) this.landT = undefined; }
    const land = this.landT !== undefined ? Math.sin(Math.PI * this.landT / 0.3) * 0.06 * bB : 0; // afunda e volta, sem tranco
    const bobY = Math.sin(this.bob * 2) * (0.014 + 0.014 * run) * Math.min(1, hsS) * B, bobX = Math.cos(this.bob) * (0.009 + 0.009 * run) * Math.min(1, hsS) * B;
    if (this.dirigindo) { this.pitch = Math.max(-1.1, Math.min(0.6, this.pitch)); this.tPitch = Math.max(-1.1, Math.min(0.6, this.tPitch)); this.dirigindo.camera(cam, alpha, dt); } // veiculos-v1
    else {
    cam.position.set(eye.x + Math.cos(this.yaw) * bobX, eye.y + 0.72 + bobY + br * 0.004 * (1 + tired * 2) * bB - land - 0.45 * (this.agK || 0), eye.z - Math.sin(this.yaw) * bobX);
    cam.rotation.set(this.pitch + br * 0.0025 * (1 + tired * 3) * bB, this.yaw + Math.sin(this.breathT * 0.5) * 0.0015 * bB, this.roll, 'YXZ');
    }
    if (tired > 0.55 && br > 0.98 && !this._breathed) { this.audio.breath(tired); this._breathed = true; } else if (br < 0) this._breathed = false;
    this.game.applyShake(cam, dt);
    this.audio.listener = { x: cam.position.x, y: cam.position.y, z: cam.position.z };
    // maos-v25: áudio 3D — ouvinte na câmera; reverberação rua/dentro (mesma detecção do eco do tiro, a cada 0,5 s); passos dos zumbis (só lê a posição)
    if (this.audio.ouvinte) { cam.updateMatrixWorld(); this.audio.ouvinte(cam); this._ambT = (this._ambT || 0) - dt;
      if (this._ambT <= 0 && this.fogo && this.fogo._ambiente) { this._ambT = 0.5; this.audio.ambiente(this.fogo._ambiente(cam.position)); }
      this.audio.passosZumbis(this.zombies && this.zombies.list, dt); }

    // armas-v2: arma de fogo (tiro, mira, recarga) em armas_jogo.js; zoom da mira por último na câmera
    if (this.fogo) this.fogo.avancarBalas(dt); // maos-v26: balas no ar voam mesmo sem a arma na mão
    if (this.fogo) { if (this.w === 2 && !this.dirigindo) { this.fogo.late(dt, inp, cam); this.fogo.zoom(cam, this.fogo.status()); this.fogo.camKick(cam); } else { this.fogo.soltarZoom(cam); inp.aim = false; inp.reload = false; inp.tipoMun = false; } }
    // ataque
    this.cd -= dt;
    const W = WEAPONS[this.w];
    if (this.w === 2 && this.fogo) { /* tiro tratado acima */ }
    else if (inp.attack && this.cd <= 0 && !this.dead && !this.dirigindo) {
      if (!W.melee && this.ammo <= 0) { this.audio.empty(); this.cd = 0.35; this.game.toast('Sem munição: troque de arma'); }
      else if (this.stam >= W.stam * 0.5 || this.running) {
        // correndo: o golpe sai mesmo com pouco fôlego e não tira o fôlego abaixo de 2 (o correr não desliga ao atacar)
        const custo = W.stam * (W.melee ? this.game.pk?.folegoGolpe ?? 1 : 1); // parkour-v1: Força gasta menos fôlego no golpe
        this.cd = W.cd; this.swingT = 0; this.stam = this.running ? Math.max(Math.min(this.stam, 2), this.stam - custo) : this.stam - custo; this.hitDone = false;
        this.golpes = (this.golpes || 0) + 1; if (this.running) this.golpesCorrendo = (this.golpesCorrendo || 0) + 1; // contadores para testes
        if (W.melee) this.audio.swing();
        else { this.ammo--; this.audio.shot(); this.game.noise(cam.position, RUIDO.tiroAntigo, { tipo: 'tiro', jogador: true }); this.vm[2].userData.flash.visible = true; this._hit(W); this.hitDone = true; this.game.hudWeapon(); }
      }
    }
    if (this.swingT >= 0) {
      this.swingT += dt;
      if (!this.hitDone && this.swingT >= W.hitAt) { this.hitDone = true; this._hit(W); }
      if (this.swingT > 0.05 && !this.fogo) this.vm[2].userData.flash.visible = false;
      if (this.swingT > W.cd) this.swingT = -1;
    }
    if (inp.bomb) { inp.bomb = false; this._throw(); }
    this._updateBombs(dt);
    this._viewModel(dt, hsS * B);
  }

  // maos-v24: INÉRCIA da arma (e das mãos, que seguem a pegada): mola amortecida puxada pelo giro da câmera (a arma fica para trás e
  // volta), pelo pulo (sobe na subida, cai na descida) e pela aterrissagem (afunda e assenta). Peso por arma: pistola leve e rápida,
  // marreta/escopeta/fuzil mais lentas e mais fundas. Mirando quase some (a visada fica estável). test/maos/saltos.mjs
  _inercia(dt, iv, m) {
    const S = this._in || (this._in = { x: 0, y: 0, vx: 0, vy: 0, yaw: this.yaw || 0, pitch: this.pitch || 0 });
    const cls = iv === 2 && this.fogo && this.fogo.mont ? this.fogo.mont.classe : null;
    const peso = iv === 0 ? 1.0 : iv === 1 ? 1.7 : ({ pistola: 0.7, revolver: 0.75, smg: 1.0, escopeta: 1.35, fuzil: 1.3 })[cls] || 1.0;
    let dy = (this.yaw || 0) - S.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const dp = (this.pitch || 0) - S.pitch;
    S.yaw = this.yaw || 0; S.pitch = this.pitch || 0;
    const h = Math.max(1e-3, dt), cl = (v, a) => Math.max(-a, Math.min(a, v));
    const pouso = this.landT !== undefined ? Math.sin(Math.PI * Math.min(1, this.landT / 0.3)) : 0;
    const tx = cl(-dy / h * 0.006 * peso, 0.035), ty = cl(dp / h * 0.004 * peso, 0.025) + (this.grounded === false ? cl(-(this.vy || 0) * 0.0025 * peso, 0.02) : 0) - 0.022 * peso * pouso;
    const w = 13 / Math.sqrt(peso), z = 0.75, n = Math.max(1, Math.ceil(h / (1 / 120))), d = Math.min(h, 0.1) / n;
    for (let i = 0; i < n; i++) { S.vx += (w * w * (tx - S.x) - 2 * z * w * S.vx) * d; S.vy += (w * w * (ty - S.y) - 2 * z * w * S.vy) * d; S.x += S.vx * d; S.y += S.vy * d; }
    const k = iv === 2 && this.fogo ? 1 - 0.75 * Math.min(1, this.fogo.mira || 0) : 1;
    m.position.x += S.x * k; m.position.y += S.y * k;
    _qi.setFromEuler(_ei.set(S.y * 1.2 * k, S.x * 1.4 * k, S.x * 1.8 * k, 'XYZ')); m.quaternion.premultiply(_qi);
  }

  _hit(W) {
    // parkour-v1: Força (e mão cortada) mudam o dano do golpe; o que acertou dá XP e, com a mão machucada, pode soltar a arma
    const pk = this.game.pk; if (W.melee && pk) { const k = pk.fatorGolpe(); if (k !== 1) W = { ...W, dmg: W.dmg * k, chunk: W.chunk * k }; }
    const tipo = this._hit0(W); if (W.melee && pk && tipo) pk.golpeu(W, tipo); return tipo;
  }
  _hit0(W) {
    const cam = this.camera, R = this.R;
    const o = cam.position, f = _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const ray = new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: f.x, y: f.y, z: f.z });
    let hit = this.rw.castRay(ray, W.range, true, undefined, undefined, this.col, undefined);
    let toi = hit ? (hit.timeOfImpact ?? hit.toi) : W.range;
    let own = hit ? this.world.owner.get(hit.collider.handle) : null;
    if (own && own.type === 'landmark') own = null; // sobra sem registro de quebra (só faísca); marcos e praça agora são 'marco'/'praca'
    // golpe: lasca solta (destroço) na frente não "come" o golpe — o raio do meio passa por ela e acerta a peça atrás, se houver
    if (W.melee && own && own.type === 'debris') {
      const sem = (c) => { const q = this.world.owner.get(c.handle); return !q || q.type !== 'debris'; };
      const h3 = this.rw.castRay(ray, W.range, true, undefined, undefined, this.col, undefined, sem), o3 = h3 && this.world.owner.get(h3.collider.handle);
      if (o3 && o3.type !== 'landmark' && o3.type !== 'corpse') { hit = h3; own = o3; toi = h3.timeOfImpact ?? h3.toi; }
    }
    // Cidade parte 2 (pedido C): golpe LARGO. O taco/marreta varre um arco: se o raio do meio da mira não pegou nada quebrável, testa
    // mais 6 raios (para os lados e para baixo, até o alcance da arma) e fica com o acerto mais perto. Pega coisas finas ou baixas
    // fora do centro da tela (balanço, gira-gira, pilar, gangorra) — antes só o raio do meio contava e o golpe "passava" por elas.
    if (W.melee && !own) {
      _r.set(1, 0, 0).applyQuaternion(cam.quaternion);
      for (const [ay, ap] of CONE) {
        _d.copy(f).applyAxisAngle(_r, ap).applyAxisAngle(UPV, ay);
        const h2 = this.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _d.x, y: _d.y, z: _d.z }), W.range, true, undefined, undefined, this.col, undefined);
        if (!h2) continue; const o2 = this.world.owner.get(h2.collider.handle); if (!o2 || o2.type === 'landmark' || o2.type === 'debris' || o2.type === 'corpse') continue;
        const t2 = h2.timeOfImpact ?? h2.toi; if (own && t2 >= toi) continue;
        own = o2; hit = h2; toi = t2; _g.copy(_d);
      }
      if (own) f.copy(_g); // o ponto do acerto e o empurrão seguem o raio que pegou
    }
    // mira assistida: zumbi dentro de um cone estreito ganha prioridade
    if (!own || own.type !== 'zombie') {
      let best = null, bestA = W.melee ? 0.45 : 0.06;
      for (const z of this.zombies.list) {
        if (z.dead) continue;
        _v.set(z.x - o.x, z.y + 1.3 - o.y, z.z - o.z); const d = _v.length();
        if (d > (W.melee ? W.range + 0.4 : W.range) || d > toi + 0.6) continue;
        const a = _v.normalize().angleTo(f);
        if (a < bestA) { bestA = a; best = z; }
      }
      if (best) { own = { type: 'zombie', ref: best }; toi = Math.hypot(best.x - o.x, best.z - o.z); }
    }
    // peças sem colisão (cortina, quadro, varal…): caixas leves fora do Rapier, testadas só aqui e só se nenhum zumbi foi escolhido
    if (!own || own.type !== 'zombie') { const rn = this.world.interiores?.raioNao?.(o, f, toi); if (rn) { own = rn.own; toi = rn.t; hit = null; } }
    const pt = _p.copy(o).addScaledVector(f, toi).clone();
    const dir = f.clone();
    if (!own) { if (!W.melee && hit) this.fx.burst(pt, 4, 0xaaaaaa, 2, 0.2); return null; }
    const ref = own.ref;
    this.game.hitMarker();
    switch (own.type) {
      case 'zombie': this.zombies.damage(ref, W.dmg * (0.85 + Math.random() * 0.3), dir, W.force, pt, { fonte: W.melee ? 'corpo' : 'fogo0' }); break; // historia-v1: dano por lugar
      case 'chunk': case 'sub': case 'door': case 'divisoria': case 'escada': case 'movel': case 'quintal': case 'muroq': case 'base': this.audio.hit(pt); this.world.hitStatic(own, W.chunk, pt, dir, W.force, W.rad); break;
      case 'tree': this.audio.hit(pt); this.world.hitTree(ref, W.chunk, dir, W.force); break;
      case 'crate': this.world.breakCrate(ref); break;
      case 'car': this.world.hitCar(ref, pt, dir, W.force, true, W.chunk); break;
      case 'veiculo': this.game.veiculos?.golpe(ref, W.chunk, pt, dir, W.force); break; // veiculos-v1
      case 'table': this.audio.hit(pt); this.world.hitTable(ref, W.chunk, pt, dir, W.force); break; // correção da prévia: tudo quebra
      case 'posteRua': this.world.hitPoste(ref, W.chunk, pt, dir, W.force); break;
      case 'praca': this.audio.hit(pt); if (this.game.praca) this.game.praca.hit(ref, W.chunk, pt, dir, W.force); break;
      case 'marco': this.audio.hit(pt); if (this.game.marcos) this.game.marcos.hit(ref, W.chunk, pt, dir, W.force); break;
      case 'debris': case 'corpse': {
        if (own.type === 'debris') this.world.wake(ref);
        const b = hit.collider.parent(); if (b) { const m = b.mass(); b.applyImpulseAtPoint({ x: dir.x * W.force * m * 0.5, y: (dir.y + 0.4) * W.force * m * 0.5, z: dir.z * W.force * m * 0.5 }, pt, true); }
        this.audio.hit(pt); this.fx.burst(pt, 4, 0xbbbbbb, 2); break;
      }
    }
    if (W.melee) this.game.shake(W.force * 0.012);
    return own.type; // maos-v25: o que o golpe pegou (coronhada: som surdo só se acertou)
  }

  _use() {
    if (this.game.veiculos?.usarDirigindo()) return; // veiculos-v1: dentro do carro, USAR/E = sair
    // item, baú ou porta: o mesmo alvo mostrado no aviso da tela (interact.js); nada através de paredes
    if (this.game.interact) { this.game.interact.use(); return; }
    if (this.game.invUI?.tryPickup()) return;
    this.game.invUI?.tryOpenChest();
  }

  _throw() {
    if (this.dyn <= 0) { this.game.toast('Sem dinamite'); return; }
    this.dyn--; this.game.hudWeapon();
    const { R, rw } = this, cam = this.camera;
    const f = _f.set(0, 0.12, -1).applyQuaternion(cam.quaternion).normalize();
    const p = cam.position.clone().addScaledVector(f, 0.7);
    const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(p.x, p.y, p.z).setLinvel(f.x * 15, f.y * 15 + 2, f.z * 15).setAngvel({ x: 5, y: 2, z: 1 }).setCcdEnabled(true));
    rw.createCollider(R.ColliderDesc.cuboid(0.04, 0.04, 0.12).setDensity(800).setRestitution(0.3).setFriction(0.6), body);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.24, 8), new THREE.MeshBasicMaterial({ color: 0xc42a1a }));
    mesh.geometry.rotateX(Math.PI / 2);
    this.scene.add(mesh);
    this.bombs.push({ body, mesh, t: 2.6 });
    this.audio.swing();
    this.maos?.gesto('arremessar');
  }

  _updateBombs(dt) {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const b = this.bombs[i]; b.t -= dt;
      const p = b.body.translation(), r = b.body.rotation();
      b.mesh.position.set(p.x, p.y, p.z); b.mesh.quaternion.set(r.x, r.y, r.z, r.w);
      if (Math.random() < dt * 30) this.fx.burst(b.mesh.position, 1, 0xffd060, 1, 0.5, 0.2);
      if (b.t <= 0) {
        this.rw.removeRigidBody(b.body); this.scene.remove(b.mesh); this.bombs.splice(i, 1);
        this.game.explosion(new THREE.Vector3(p.x, p.y, p.z));
      }
    }
  }

  _viewModel(dt, hs) {
    this.game.pk?.antesVM(this, dt); // parkour-v1: câmera do movimento e pose das mãos (beiral/peitoril/degrau) antes da arma
    const M = this.maos, iv = M ? M.avancar(dt, this) : this.w; // com os braços: a arma mostrada pode estar atrás da do jogo (trocando)
    this.objMao?.quadro(); // maos-v24 (v28): itens de mão presos aos ossos da malha em uso
    const W = WEAPONS[iv], m = this.vm[iv];
    const cam = this.camera;
    this.vmRoot.position.copy(cam.position); this.vmRoot.quaternion.copy(cam.quaternion);
    // maos-v24: balanço e postura de corrida das mãos/arma por mola (velocidade contínua): parar de correr não dá tranco (saltos.mjs)
    const sv = this._sv || (this._sv = { h: hs, hv: 0, r: 0, rv: 0 }), rT = Math.min(1, Math.max(0, (this.hsS || 0) - 1) / 0.7), wS = 9, nS = Math.max(1, Math.ceil(dt * 120)), dS = Math.min(dt, 0.1) / nS;
    for (let i = 0; i < nS; i++) { sv.hv += (wS * wS * (hs - sv.h) - 2 * wS * sv.hv) * dS; sv.h += sv.hv * dS; sv.rv += (wS * wS * (rT - sv.r) - 2 * wS * sv.rv) * dS; sv.r += sv.rv * dS; }
    this.hsV = Math.max(0, sv.h); this.runS = Math.min(1, Math.max(0, sv.r)); hs = this.hsV;
    const cb = Math.cos(this.bob), bobX = Math.sin(this.bob) * 0.02 * hs, bobY = (Math.sqrt(cb * cb + 0.36) - 0.6) / 0.5662 * 0.02 * hs; // |cos| com a ponta arredondada (pisada sem tranco)
    let rx = 0, ry = 0, rz = 0, ox = 0, oy = 0, oz = 0;
    if (this.swingT >= 0 && iv === this.w) {
      const k = this.swingT / Math.max(0.2, W.cd);
      if (W.melee) {
        const wind = W.hitAt;
        if (this.swingT < wind) { const a = this.swingT / wind; rx = 0.9 * a; rz = 0.5 * a; ox = 0.05 * a; oy = 0.08 * a; }
        else { const a = Math.min(1, (this.swingT - wind) / 0.12); const back = Math.min(1, Math.max(0, (k - 0.5) * 2));
          rx = 0.9 - 2.4 * a + 1.5 * back; rz = 0.5 - 1.3 * a + 0.8 * back; ox = 0.05 - 0.35 * a + 0.3 * back; oy = 0.08 - 0.15 * a + 0.07 * back; }
      } else { const a = Math.max(0, 1 - this.swingT * 8); rx = 0.35 * a; oz = 0.06 * a; }
    }
    if (!M) {
      if (W.name === 'Pistola') m.position.set(0.22 + bobX + ox, -0.22 - bobY + oy, -0.45 + oz);
      else m.position.set(0.4 + bobX + ox, -0.5 - bobY + oy, -0.62 + oz);
      m.rotation.set(-0.15 + rx + (W.melee ? 0.55 : 0), 0.1 + ry, -0.45 + rz + (W.melee ? 0 : 0.45), 'XYZ');
      return;
    }
    // V2: arma mais para dentro da tela (fora dos botões da direita; em pé, mais ao centro), segurada pelas mãos; correndo, mais baixa
    const kx = Math.min(1, Math.max(0.5, this.camera.aspect / 1.9)), run = this.runS;
    // V3.1: armas (e as mãos que as seguram) mais perto da câmera e um pouco mais altas: o detalhe das mãos aparece no celular,
    // acima da barra rápida e à esquerda dos botões (Redmi 873×393 deitado), sem cobrir a mira
    if (iv === 2 && this.fogo) this.fogo.pose(m, this, bobX, bobY, run, kx, M);
    else if (W.name === 'Pistola') { m.position.set(0.1 * kx + bobX + ox, -0.098 - bobY + oy - 0.03 * run, -0.355 + oz); m.rotation.set(rx + 0.04 - 0.25 * run, 0.05 + ry, rz - 0.1 * run, 'XYZ'); }
    else if (W.melee) poseGolpe(m, iv, this.swingT >= 0 && iv === this.w ? this.swingT : -1, { kx, bobX, bobY, run, resp: Math.sin(this.breathT || 0) * 0.003 }); // armas-v2.1: golpe por quadros-chave (golpe.js)
    this._inercia(dt, iv, m);
    if (!(iv === 2 && this.fogo)) M.posArma(m); // armas de fogo: guardar/sacar dentro de ArmaFogo.pose (armas-v2.1)
    this.vm.forEach((v, k) => v.visible = k === iv && M.baixa < 0.97 && !(k === 2 && this.fogo && this.fogo.escondeVm) && !this.dirigindo); // veiculos-v1: mãos no volante, arma guardada
    M.atualizar(this, m, iv, this.game.visao);
    if (iv === 2 && this.fogo && this.fogo._lun) M.mesh.visible = false; // luneta cobrindo a tela: sem braços
  }
}
