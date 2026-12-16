// veiculos-v1 — física do carro com o controlador de veículo do Rapier (DynamicRayCastVehicleController: 4 rodas por raio).
// Sem three.js: os testes de node usam este arquivo direto. Eixos do carro (iguais ao carro do mapa, world.carGeometry):
// +z = frente, +y = cima, +x = ESQUERDA do motorista (olhando para +z). Motorista à esquerda (Brasil).
// Origem do corpo = chão, no meio do carro, com a suspensão em repouso.
import { VEL_MAX, VEL_RE } from './veiculos_dados.js';

export const GEO = { // carro-interior-v1: medidas de um sedã médio de verdade (veiculos_modelo.js DIM: 4,62 × 1,82 × 1,46 m, entre-eixos 2,72, roda 0,66 m)
  meia: [0.9, 0.31, 2.28], yCaixa: 0.63,                  // parte de baixo
  cab: [0.76, 0.24, 1.18], yCab: 1.2, zCab: -0.28,        // cabine
  rodas: [[0.79, 1.36], [-0.79, 1.36], [0.79, -1.36], [-0.79, -1.36]], // 0 dianteira esq., 1 dianteira dir., 2 traseira esq., 3 traseira dir.
  raio: 0.33, yCon: 0.51, curso: 0.26,
  massa: 1250,
};
export const FORCA = 4700, FREIO = 22, FREIO_MAO = 30, VOLANTE_MAX = 0.6;
let BK = 1; export function _bk(v) { BK = v; }

export function criarCarro(R, rw, pose) {
  const q = pose.q || [0, Math.sin((pose.ry || 0) / 2), 0, Math.cos((pose.ry || 0) / 2)];
  const body = rw.createRigidBody(R.RigidBodyDesc.dynamic().setTranslation(pose.x, pose.y ?? 0, pose.z).setRotation({ x: q[0], y: q[1], z: q[2], w: q[3] })
    .setLinearDamping(0.05).setAngularDamping(0.6).setCanSleep(true).setCcdEnabled(true));
  const m = GEO.massa, [w, h, d] = GEO.meia;
  // massa e inércia de caixa, com o centro de massa baixo (não capota fácil); a cabine não tem massa
  const I = { x: m / 12 * (4 * h * h + 4 * d * d), y: m / 12 * (4 * w * w + 4 * d * d), z: m / 12 * (4 * w * w + 4 * h * h) * 1.6 };
  const c1 = rw.createCollider(R.ColliderDesc.cuboid(w, h, d).setTranslation(0, GEO.yCaixa, 0).setFriction(0.5).setRestitution(0.05)
    .setMassProperties(m, { x: 0, y: 0.38, z: 0.05 }, I, { x: 0, y: 0, z: 0, w: 1 }).setActiveEvents(R.ActiveEvents.COLLISION_EVENTS), body);
  const c2 = rw.createCollider(R.ColliderDesc.cuboid(...GEO.cab).setTranslation(0, GEO.yCab, GEO.zCab).setDensity(0).setFriction(0.5), body);
  const vc = rw.createVehicleController(body);
  vc.indexUpAxis = 1; vc.setIndexForwardAxis = 2; // (0.21: o setter chama-se setIndexForwardAxis)
  for (let i = 0; i < 4; i++) {
    const [x, z] = GEO.rodas[i];
    vc.addWheel({ x, y: GEO.yCon, z }, { x: 0, y: -1, z: 0 }, { x: -1, y: 0, z: 0 }, GEO.curso, GEO.raio);
    vc.setWheelSuspensionStiffness(i, 32); vc.setWheelSuspensionCompression(i, 2.6); vc.setWheelSuspensionRelaxation(i, 3.4);
    vc.setWheelMaxSuspensionTravel(i, 0.22); vc.setWheelMaxSuspensionForce(i, 40000);
    vc.setWheelFrictionSlip(i, 2.2); vc.setWheelSideFrictionStiffness(i, 1.0);
  }
  return { body, c1, c2, vc, vol: 0, dir: 0, vAnt: null, rodaGiro: [0, 0, 0, 0] };
}
export function removerCarro(rw, f) { try { rw.removeVehicleController(f.vc); } catch (e) {} try { rw.removeRigidBody(f.body); } catch (e) {} }

// velocidade para a frente (m/s, com sinal) e lateral
export function velocidades(f) {
  const v = f.body.linvel(), r = f.body.rotation();
  // frente = +z local girado
  const fx = 2 * (r.x * r.z + r.w * r.y), fz = 1 - 2 * (r.x * r.x + r.y * r.y);
  const fl = Math.hypot(fx, fz) || 1;
  return { frente: (v.x * fx + v.z * fz) / fl, total: Math.hypot(v.x, v.y, v.z), v };
}

// um passo fixo de controle (antes de rw.step). c = { acel 0..1, re 0..1 (freio/ré), volante −1..1 (+ = esquerda), mao }
// k = { motor: bool, forca: 0..1 (condição), pneu: índice do pneu furado ou −1, travado: bool (área não pronta → freia) }
export function controlar(f, c, k, h, R) {
  const vc = f.vc, vel = velocidades(f), vf = vel.frente;
  // volante suave (direção hidráulica): menos ângulo em velocidade
  const fur = k.pneu >= 0 && k.pneu <= 3, puxa = fur ? (k.pneu % 2 === 0 ? 0.09 : -0.09) * Math.min(1, Math.abs(vf) / 4) : 0; // pneu furado: puxa para o lado dele
  const alvo = Math.max(-1, Math.min(1, c.volante || 0)) * VOLANTE_MAX / (1 + Math.abs(vf) / 11) + puxa;
  f.dir += (alvo - f.dir) * Math.min(1, h * 9);
  let motor = 0, freio = 0, freioTras = 0;
  const acel = k.motor ? (c.acel || 0) : 0, re = c.re || 0;
  if (k.travado) freio = FREIO * 2;
  else {
    const lim = VEL_MAX * (k.limite ?? 1) * (fur ? 0.45 : 1), fz = (k.forca ?? 1) * (fur ? 0.6 : 1); // furado: devagar e fraco
    if (acel > 0.02 && vf > -0.8) motor = vf < lim ? FORCA * acel * fz : 0;
    else if (acel > 0.02) freio = FREIO * acel; // andando de ré e acelerou: freia primeiro
    if (re > 0.02) { if (vf > 0.8) freio = Math.max(freio, FREIO * re); else if (k.motor && vf > -VEL_RE) motor = -FORCA * 0.6 * re * fz; }
    if (acel <= 0.02 && re <= 0.02) freio = Math.abs(vf) < 0.6 ? FREIO * 0.6 : 3.5; // solto: rola e para devagar; parado: segura
    if (c.mao) freioTras = FREIO_MAO;
  }
  for (let i = 0; i < 4; i++) {
    vc.setWheelSteering(i, i < 2 ? f.dir : 0);
    vc.setWheelEngineForce(i, i < 2 ? motor / 2 : 0); // tração dianteira
    vc.setWheelBrake(i, (freio + (i >= 2 ? freioTras : 0)) * BK);
    // pneu furado: pouco atrito naquela roda (puxa para o lado) e meio raio a menos no desenho
    vc.setWheelFrictionSlip(i, k.pneu === i ? 0.7 : 2.2);
  }
  vc.updateVehicle(h, R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_KINEMATIC | R.QueryFilterFlags.EXCLUDE_SENSORS);
  for (let i = 0; i < 4; i++) f.rodaGiro[i] = vc.wheelRotation(i) || 0;
  return vf;
}
