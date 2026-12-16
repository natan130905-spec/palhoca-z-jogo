// armas-v2.1: taco e marreta com as DUAS mãos no cabo (punho fechado do Blender, maos.js PEGADAS) e golpe por quadros-chave:
// parado (respira), preparo (arma recua com peso), arco rápido até o impacto (no instante do dano, W.hitAt), seguimento com
// inércia e volta. Cada quadro-chave = posição (espaço da câmera, x × kx) + giro Euler XYZ do modelo; giro interpolado por
// quaternião (slerp), posição por curva suave. 'ease' do trecho que CHEGA na chave: 'in' (acelera: golpe), 'out' (freia), 's' (suave).
import * as THREE from 'three';

const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const EASE = { s: ss, in: (t) => t * t * t, out: (t) => 1 - (1 - t) ** 3, lin: (t) => t };
// tempos em segundos (o golpe do jogo: taco cd 0,5 s / dano em 0,13 s; marreta cd 1,0 s / dano em 0,28 s)
export const MARRETA_PARADO = { p: [-0.04, -0.29, -0.41], a: [0.85, 0.42, -0.3], h: [0.2, -0.34, 0.92] };
export const GOLPES = {
  0: { // taco: preparo para trás à direita, varrida da direita para a esquerda na altura do peito, segue para a esquerda e volta
    // (a = direção do cabo para a ponta, no espaço da câmera; h = dica do "lado de cima" do taco, para o giro em volta do cabo)
    parado: { p: [0.15, -0.115, -0.36], r: [0.16, 0.12, -0.45] },
    k: [
      { t: 0.0, p: [0.15, -0.115, -0.36], r: [0.16, 0.12, -0.45] },
      { t: 0.09, p: [0.14, -0.1, -0.35], a: [0.72, 0.42, 0.55], h: [0, 0.3, 1], ease: 'out' },      // preparo: ponta para trás, à direita
      { t: 0.13, p: [0.04, -0.14, -0.35], a: [-0.95, 0.06, -0.3], h: [0, 1, 0.2], ease: 'in' },     // impacto: taco deitado cruzando o centro
      { t: 0.24, p: [-0.03, -0.17, -0.35], a: [-0.85, 0.05, 0.4], h: [0, 1, 0], ease: 'out' },     // seguimento: sai pela esquerda (v25: menos para trás — pulso esquerdo passava de 150°)
      { t: 0.5, p: [0.15, -0.115, -0.36], r: [0.16, 0.12, -0.45], ease: 's' }],
  },
  1: { // marreta: ergue por cima do ombro (devagar, peso), desce reta no centro, a cabeça "pesa" um instante e sobe de volta
    // maos-v26 (pedido do usuário: "segurando muito na ponta"): pegada real — mão de trás (E) a 10 cm do fim do cabo (origem do modelo),
    // mão da frente (D) bem mais perto da cabeça (mD = posição no cabo, m: 0,40 = 40 cm da outra); no golpe a D desliza para trás até
    // encostar na E (0,1). Parado: cabo inclinado, cabeça para cima e para a frente, mãos afastadas (ref. docs/armas2/ref_animacao/08_marreta).
    parado: { p: MARRETA_PARADO.p, a: MARRETA_PARADO.a, h: MARRETA_PARADO.h, mD: 0.4 },
    k: [
      { t: 0.0, p: MARRETA_PARADO.p, a: MARRETA_PARADO.a, h: MARRETA_PARADO.h, mD: 0.4 },
      { t: 0.2, p: [0.07, -0.07, -0.3], r: [1.15, 0.1, -0.35], ease: 's', mD: 0.34 },     // preparo: cabeça acima/atrás do ombro direito
      { t: 0.28, p: [0.06, -0.24, -0.37], r: [-1.05, 0.0, -0.18], ease: 'in', mD: 0.1 },  // impacto: cabeça na frente; a mão da frente desceu até a de trás
      { t: 0.36, p: [0.06, -0.28, -0.36], r: [-1.2, 0.0, -0.16], ease: 'out', mD: 0.1 },  // peso: afunda um pouco depois do impacto
      { t: 0.62, p: [0.05, -0.25, -0.39], r: [-0.55, 0.1, -0.6], ease: 's', mD: 0.25 },
      { t: 1.0, p: MARRETA_PARADO.p, a: MARRETA_PARADO.a, h: MARRETA_PARADO.h, ease: 's', mD: 0.4 }],
  },
};
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m = new THREE.Matrix4();
// giro da chave: Euler (r) ou base pelo cabo (a = +Y do modelo, h = dica do +Z)
function quat(k, q) {
  if (k.r) return q.setFromEuler(_e.set(k.r[0], k.r[1], k.r[2], 'XYZ'));
  _y.fromArray(k.a).normalize(); _z.fromArray(k.h); _z.addScaledVector(_y, -_z.dot(_y)).normalize(); _x.crossVectors(_y, _z);
  return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z));
}
/** pose do taco/marreta (iv 0/1) no espaço da câmera: m.position / m.quaternion. sw = tempo do golpe (s, < 0 = parado). */
export function poseGolpe(m, iv, sw, { kx = 1, bobX = 0, bobY = 0, run = 0, resp = 0 } = {}) {
  const G = GOLPES[iv]; if (!G) return false;
  let p, q = m.quaternion;
  if (sw >= 0) {
    const K = G.k; let i = 0; while (i < K.length - 2 && sw >= K[i + 1].t) i++;
    const a = K[i], b = K[i + 1], u = (EASE[b.ease] || ss)(Math.max(0, Math.min(1, (sw - a.t) / (b.t - a.t))));
    p = [a.p[0] + (b.p[0] - a.p[0]) * u, a.p[1] + (b.p[1] - a.p[1]) * u, a.p[2] + (b.p[2] - a.p[2]) * u];
    quat(a, _q1); quat(b, _q2);
    q.copy(_q1).slerp(_q2, u);
    if (a.mD !== undefined) m.userData.mD = a.mD + ((b.mD ?? a.mD) - a.mD) * u;
  } else { const P0 = G.parado; p = P0.p;
    if (P0.r) q.setFromEuler(_e.set(P0.r[0] - resp * 0.6, P0.r[1], P0.r[2], 'XYZ')); else { quat(P0, q); q.premultiply(_q1.setFromAxisAngle(_x.set(1, 0, 0), -resp * 0.6)); }
    if (P0.mD !== undefined) m.userData.mD = P0.mD; }
  m.position.set(p[0] * kx + bobX, p[1] - bobY - 0.03 * run + resp, p[2]);
  if (run > 0) { _q1.setFromEuler(_e.set(-0.25 * run, 0.2 * run, 0.15 * run, 'XYZ')); q.premultiply(_q1); } // correndo: arma mais baixa e para dentro
  return true;
}
