// Atmosfera (Etapa 4, inspirada nos mods de luz do RDR2 — só ideias, nenhum código deles):
//  - névoa de altura exponencial com brilho quente na direção do sol (troca a névoa linear do three);
//  - gradação de cor no fim de cada material (saturação, contraste, sombras frias / luzes quentes, vinheta; grão só Médio/Alto);
//  - tudo por uniforms compartilhados: nada recompila durante o jogo (mesma regra do PROJECT_STATE §9).
// Custo: Leve calcula a névoa no VÉRTICE (2 valores por vértice) e faz só a gradação por pixel (≈ 12 instruções, sem passe novo);
// Médio/Alto calculam a névoa por pixel e somam grão. Nenhum passe de tela cheia, nenhuma chamada de desenho nova.
import * as THREE from 'three';

// valores compartilhados: objetos simples (o three não os clona ao montar os uniforms → um único objeto vale para todos os materiais)
export const ATM = {
  fogP: { x: 30, y: 110, z: 1.6, w: 0.02 },      // perto (início), longe (fim = corte da visão), densidade, queda com a altura (1/m)
  sunDir: { x: 0, y: 1, z: 0, w: 0.5 },          // direção do sol (do observador para o sol); w = força do brilho na névoa
  sunCol: { x: 1, y: 0.8, z: 0.55 },             // cor do brilho na névoa (mesmo espaço do fogColor)
  gradeA: { x: 0, y: 0, z: 0, w: 0 },            // x saturação (+), y contraste (+), z vinheta, w grão     (0 = neutro)
  gradeB: { x: 0, y: 0, z: 0, w: 0 },            // x 1/largura, y 1/altura (pixels do desenho), z tempo
  // maos-v23: x, y = deslocamento (px) do canvas desenhado dentro da tela inteira. 0 no canvas do jogo; o canvas HD do celular (celular3d.js
  // _hd) desenha só um pedaço da tela: sem isso a vinheta saía com o centro errado e pintava de PRETO o alto do canvas (dedos e vidro)
  gradeD: { x: 0, y: 0, z: 0, w: 0 },
  lift: { x: 0, y: 0, z: 0 },                    // tom somado nas sombras (frio)
  gain: { x: 0, y: 0, z: 0 },                    // ganho nas luzes (quente) — 0 = neutro
  // Ajuste Visual (ajuste.js): z = 1 liga o trecho abaixo; com z = 0 (padrão) o shader segue exatamente o caminho de antes
  gradeC: { x: 0, y: 0, z: 0, w: 0 },            // x curva "pé" (sombras), y curva "ombro" (luzes), z ligado
  tint: { x: 1, y: 1, z: 1 },                    // temperatura/matiz (multiplica a cor final)
  // Etapa 7 · L0 (base para os lotes; nenhum shader de hoje lê estes dois, então a imagem não muda):
  tempo: { x: 0, y: 0 },                         // pzTempo: x = relógio VISUAL em segundos (vento, folhas, pássaros); y = 1 congelado
  wind: { x: 1, y: 0, z: 0.35, w: 0 },           // pzWind: x, y = direção do vento no chão (x leste, y sul; unitária), z = força 0..1
                                                 //   (base + rajada), w = tempo do vento (= pzTempo.x; fase das ondas)
};

// ---------------------------------------------------------------- Etapa 7 · L0: relógio visual e vento (1× por quadro, em atmosQuadro)
// O relógio visual é SÓ aparência: não é o relógio do dia/noite (clock.js) nem G.time. dt negativo, NaN ou infinito não faz ele voltar
// (o 1º quadro do rAF pode vir com carimbo anterior: bug visto no main.js loop na Etapa 5). Congelado (capturas/medição), não anda.
export const VENTO = { base: 0.35, rajada: 0.3, dir: 0.6, giro: 0.35 }; // força base, amplitude das rajadas, direção média (rad), giro lento (rad)
export function tempoVisual(dt) {
  const T = ATM.tempo;
  if (T.y > 0.5 || !(dt > 0) || !Number.isFinite(dt)) return T.x;
  T.x += Math.min(dt, 0.25);                     // pausa longa da aba não dá salto grande no vento
  return T.x;
}
export function congelarTempo(seg) { ATM.tempo.x = +seg || 0; ATM.tempo.y = 1; ventoAtualiza(); }
export function soltarTempo() { ATM.tempo.y = 0; }
// rajadas: soma de senos com períodos não múltiplos (determinística pelo tempo: tempo congelado = vento congelado)
export function ventoAtualiza() {
  const t = ATM.tempo.x, V = VENTO, w = ATM.wind;
  const r = 0.5 + 0.5 * (0.55 * Math.sin(t * 0.37) + 0.3 * Math.sin(t * 0.93 + 1.7) + 0.15 * Math.sin(t * 2.11 + 4.1));
  const a = V.dir + V.giro * Math.sin(t * 0.021);
  w.x = Math.cos(a); w.y = Math.sin(a); w.z = Math.max(0, Math.min(1, V.base + V.rajada * (r * r - 0.33))); w.w = t;
  return w;
}
export function atmosQuadro(dt) { tempoVisual(dt); ventoAtualiza(); }
// trecho GLSL para os lotes (L2 vento, L7 grama, L11 pássaros): declarar junto com o gancho via encadearShader.
// highp EXPLÍCITO (revisão do bloco 1): pzTempo cresce sem limite (segundos de jogo). Em mediump (fp16, ~3 dígitos) sin(pzTempo·k) travaria em
// poucos minutos; em highp (fp32) o passo em 24 h de jogo (86.400 s) é ~0,008 s — sem degrau visível. O WebGL2 (GLSL ES 3.00) garante highp no
// vértice e no fragmento, e o three já usa highp por padrão; o highp aqui só impede que um material com precision 'mediump' rebaixe estes dois.
// Não voltamos o tempo a zero em ciclos (mod): cada volta seria um salto na fase do vento.
export const PZ_VENTO_GLSL = 'uniform highp vec2 pzTempo; uniform highp vec4 pzWind;\n';

const GRADE_GLSL = /* glsl */`
uniform vec4 pzGradeA; uniform vec4 pzGradeB; uniform vec4 pzGradeD; uniform vec3 pzLift; uniform vec3 pzGain; uniform vec4 pzGradeC; uniform vec3 pzTint;
vec3 pzGrade(vec3 c) {
  if (pzGradeC.z > 0.5) {                                      // Ajuste Visual: temperatura/matiz e curva de tons (uniform → mesmo ramo na tela toda)
    c *= pzTint;
    vec3 k = clamp(c, 0.0, 1.0), m = 1.0 - k;
    c -= pzGradeC.x * 1.5 * k * m * m;                         // pé: + aprofunda as sombras, − levanta
    c -= pzGradeC.y * 1.5 * k * k * m;                         // ombro: + suaviza as luzes, − realça
  }
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, 1.0 + pzGradeA.x);                       // saturação
  c = (c - 0.5) * (1.0 + pzGradeA.y) + 0.5;                    // contraste em torno do meio-tom
  float hl = smoothstep(0.08, 0.75, l);
  c += pzLift * (1.0 - hl);                                    // sombras frias
  c *= 1.0 + pzGain * hl;                                      // luzes quentes
  vec2 q = (gl_FragCoord.xy + pzGradeD.xy) * pzGradeB.xy - 0.5;
  c *= 1.0 - pzGradeA.z * dot(q, q) * 2.0;                     // vinheta (0 no centro, -z nos cantos)
#ifdef PZ_GRAIN
  float g = fract(sin(dot(gl_FragCoord.xy + fract(pzGradeB.z) * 97.0, vec2(12.9898, 78.233))) * 43758.5453);
  c += (g - 0.5) * pzGradeA.w;
#endif
  return max(c, 0.0);
}
`;

// névoa: f = 1 - exp(-dens * (d - perto) / (longe - perto)), menor no alto (prédios/topo de árvore) e 1 no limite da visão
const FOG_FN = /* glsl */`
uniform vec4 pzFogP; uniform vec4 pzSunDir; uniform vec3 pzSunCol;
vec2 pzFog(vec3 rel, float depth) {
  float span = max(1.0, pzFogP.y - pzFogP.x);
  float f = 1.0 - exp(-pzFogP.z * max(0.0, depth - pzFogP.x) / span);
  f *= exp(-pzFogP.w * max(0.0, cameraPosition.y + rel.y));
  f = max(f, smoothstep(pzFogP.y * 0.8, pzFogP.y, depth));
  float s = max(dot(rel / max(length(rel), 0.001), pzSunDir.xyz), 0.0);
  s = s * s; s = s * s; s = s * s;                             // s^8: brilho concentrado em volta do sol
  return vec2(clamp(f, 0.0, 1.0), s * pzSunDir.w);
}
`;

let installed = -1;
export function installAtmos(level) {
  if (installed === level) return; installed = level;
  const vert = level === 0; // Leve: névoa no vértice
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = `#ifdef USE_FOG\n varying float vFogDepth; varying vec3 vFogRel;\n${vert ? 'varying vec2 vFogK;\n' + FOG_FN : ''}#endif\n`;
  C.fog_vertex = `#ifdef USE_FOG\n vFogDepth = - mvPosition.z;\n vFogRel = (vec4(mvPosition.xyz, 0.0) * viewMatrix).xyz;\n${vert ? ' vFogK = pzFog(vFogRel, vFogDepth);\n' : ''}#endif\n`;
  C.fog_pars_fragment = `${level >= 1 ? '#define PZ_GRAIN\n' : ''}${GRADE_GLSL}#ifdef USE_FOG\n uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;\n varying float vFogDepth; varying vec3 vFogRel;\n${vert ? ' varying vec2 vFogK; uniform vec3 pzSunCol;\n' : FOG_FN}#endif\n`;
  C.fog_fragment = `#ifdef USE_FOG\n${vert ? ' vec2 fk = vFogK;\n' : ' vec2 fk = pzFog(vFogRel, vFogDepth);\n'} gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(fogColor, pzSunCol, clamp(fk.y, 0.0, 1.0)), fk.x);\n#endif\n gl_FragColor.rgb = pzGrade(gl_FragColor.rgb);\n`;
  // uniforms em todos os materiais prontos do three (o valor é o MESMO objeto → atualizar ATM atualiza todos)
  const U = atmosUniforms();
  for (const k in THREE.ShaderLib) Object.assign(THREE.ShaderLib[k].uniforms, U);
}
export const atmosUniforms = () => ({
  pzFogP: { value: ATM.fogP }, pzSunDir: { value: ATM.sunDir }, pzSunCol: { value: ATM.sunCol },
  pzGradeA: { value: ATM.gradeA }, pzGradeB: { value: ATM.gradeB }, pzGradeD: { value: ATM.gradeD }, pzLift: { value: ATM.lift }, pzGain: { value: ATM.gain },
  pzGradeC: { value: ATM.gradeC }, pzTint: { value: ATM.tint },
  pzTempo: { value: ATM.tempo }, pzWind: { value: ATM.wind },     // L0: sem declaração em shader nenhum ainda (o three ignora)
});
export const GRADE_SRC = GRADE_GLSL;

// ---------------------------------------------------------------- tabela por hora (timecycle) — só aparência; a regra de dia/noite não muda
// el = altura do sol (-1..1), day 0..1, dusk 0..1 (perto do horizonte), W = clima
const _c = new THREE.Color();
export function atmosUpdate(G, el, day, dusk, W, fog) {
  const Q = G.Q, r = G.renderer, night = 1 - day;
  // névoa: começa mais longe (meio do caminho limpo, "ar" só no fundo), mais densa com tempo encoberto; queda com a altura
  ATM.fogP.x = fog.near; ATM.fogP.y = fog.far;
  ATM.fogP.z = (1.25 + W.cover * 0.9 + W.dark * 0.8) * (1 - 0.4 * night);
  ATM.fogP.w = 0.018 * (1 - W.dark * 0.6);
  // brilho do sol na névoa: quente, forte no fim de tarde; some à noite e com tempo fechado
  const sd = G.skySys.sunDir; ATM.sunDir.x = sd.x; ATM.sunDir.y = sd.y; ATM.sunDir.z = sd.z;
  _c.setRGB(1.0, 0.78 - dusk * 0.18, 0.52 - dusk * 0.25).multiplyScalar(0.15 + 0.85 * day);
  ATM.sunCol.x = _c.r; ATM.sunCol.y = _c.g; ATM.sunCol.z = _c.b;
  ATM.sunDir.w = THREE.MathUtils.smoothstep(el, -0.06, 0.1) * (0.35 + dusk * 0.5) * (1 - W.dark * 0.9) * (1 - W.cover * 0.5);
  // gradação: um pouco mais de cor e contraste de dia; sombras frias e luzes quentes (mais forte na hora dourada); vinheta leve
  const gA = ATM.gradeA;
  gA.x = (0.16 + dusk * 0.1) * day;
  gA.y = 0.06 * day;
  gA.z = 0.28;
  gA.w = Q.level >= 1 ? 0.022 : 0;
  ATM.lift.x = -0.004 * day; ATM.lift.y = 0.002 * day; ATM.lift.z = 0.018 * day;
  ATM.gain.x = 0.05 * day + dusk * 0.06; ATM.gain.y = 0.02 * day + dusk * 0.01; ATM.gain.z = -0.03 * day - dusk * 0.05;
  // exposição por hora: Médio/Alto têm reflexo do céu (PBR) e ficavam lavados de dia; à noite sobe para manter o brilho 22–25/255
  r.toneMappingExposure = Q.level === 0 ? 0.99 - 0.04 * day : 1.14 - 0.28 * day;
  const cv = r.domElement; ATM.gradeB.x = 1 / Math.max(1, cv.width); ATM.gradeB.y = 1 / Math.max(1, cv.height); ATM.gradeB.z = G.time;
}
