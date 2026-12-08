// Céu físico (dispersão atmosférica) + nuvens animadas + mistura com a neblina no horizonte.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { atmosUniforms, GRADE_SRC } from './atmos.js';

// direção do sol pela hora (Palhoça, lat. −27,6°): nasce a LESTE (+x), passa ao NORTE (−z) e se põe a OESTE (−x).
// A altura (el) é a mesma conta de sempre → os horários de claro/escuro e a regra de dia/noite não mudam.
export function sunDirAt(tod, out = new THREE.Vector3()) {
  const H = (tod - 0.5) * Math.PI * 2;                 // ângulo horário: 0 ao meio-dia
  const el = Math.sin((tod - 0.25) * Math.PI * 2);     // = cos(H)
  return out.set(-Math.sin(H) * 0.8, el, -0.42).normalize();
}

function patch(mat, octaves, main = false) {
  mat.uniforms.uTime = { value: 0 };
  mat.uniforms.uCover = { value: 0.45 };
  mat.uniforms.uNight = { value: 0 };
  mat.uniforms.uFog = { value: new THREE.Color() };
  mat.uniforms.uCloud = { value: new THREE.Color(1, 1, 1) };
  mat.uniforms.uDark = { value: 0 };
  mat.uniforms.uMoon = { value: new THREE.Vector3(0, -1, 0) };
  mat.uniforms.uMoonK = { value: 0 };
  mat.uniforms.uMtn = { value: null };
  mat.uniforms.uMtnP = { value: new THREE.Vector4(0.12, 0.42, 0.11, 0) }; // azimute do centro (rad, 0 = sul), meia largura (rad), altura do topo (dir.y), força
  mat.uniforms.uMtnC = { value: new THREE.Color(1, 1, 1) };             // luz sobre o morro (segue o dia)
  Object.assign(mat.uniforms, atmosUniforms());
  const head = (main ? GRADE_SRC : '') + `
    uniform float uTime, uCover, uNight, uDark, uMoonK; uniform vec3 uFog, uCloud, uMoon;
    uniform sampler2D uMtn; uniform vec4 uMtnP; uniform vec3 uMtnC;
    float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
    float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < ${octaves}; i++) { s += a * vn(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
    void main() {`;
  const tail = `
      vec3 col = retColor;
      // céu de dia mais azul e menos "lavado" no alto (o horizonte continua claro e quente)
      { float sl = dot(col, vec3(0.2126, 0.7152, 0.0722)); float up = smoothstep(0.02, 0.45, direction.y) * (1.0 - uNight);
        col = mix(vec3(sl), col, 1.0 + 0.6 * up) * (1.0 - 0.22 * up); }
      col = mix(col, vec3(0.012, 0.018, 0.036), uNight);
      // lua: disco + brilho em volta (barato: só uma conta por pixel do céu)
      float md = dot(direction, uMoon);
      col += vec3(0.85, 0.9, 1.0) * (smoothstep(0.99955, 0.9997, md) * 1.6 + pow(max(md, 0.0), 300.0) * 0.18 + pow(max(md, 0.0), 12.0) * 0.03) * uMoonK * (1.0 - uCover * 0.7);
      // estrelas
      if (uNight > 0.3 && direction.y > 0.05) { float st = step(0.9985, h21(floor(direction.xz / (direction.y + 0.3) * 260.0))); col += st * (uNight - 0.3) * (1.0 - uCover) * 1.4; }
      if (direction.y > -0.05) {
        vec2 cuv = direction.xz / (max(direction.y, 0.0) + 0.1) * 0.9 + vec2(uTime * 0.006, uTime * 0.0025);
        float n = fbm(cuv);
        float c = smoothstep(1.0 - uCover, 1.0 - uCover + 0.32, n);
        float sh = fbm(cuv * 1.9 + 3.7);
        vec3 cc = mix(uCloud, uCloud * (0.45 - uDark * 0.2), clamp(sh * 1.3 - 0.2 + uDark, 0.0, 1.0));
        col = mix(col, cc, c * smoothstep(-0.02, 0.12, direction.y));
        col = mix(col, uCloud * 0.6, uDark * 0.75);
      }
      col = mix(uFog, col, smoothstep(-0.01, 0.16, direction.y));
      // Morro do Cambirela no horizonte (sul): faixa com recorte, azulada pela distância (perspectiva aérea)
      if (uMtnP.w > 0.0 && direction.y > -0.02 && direction.y < uMtnP.z) {
        float az = atan(direction.x, direction.z) - uMtnP.x;
        float mu = az / (2.0 * uMtnP.y) + 0.5;
        if (mu > 0.0 && mu < 1.0) {
          vec4 m = texture2D(uMtn, vec2(mu, (direction.y + 0.02) / (uMtnP.z + 0.02)));
          vec3 mc = mix(m.rgb * uMtnC, uFog, 0.5);
          col = mix(col, mc, m.a * uMtnP.w);
        }
      }
      gl_FragColor = vec4(col, 1.0);`;
  mat.fragmentShader = mat.fragmentShader.replace('void main() {', head).replace('gl_FragColor = vec4( retColor, 1.0 );', tail);
  if (main) mat.fragmentShader = mat.fragmentShader.replace('#include <colorspace_fragment>', '#include <colorspace_fragment>\n      gl_FragColor.rgb = pzGrade(gl_FragColor.rgb);');
}

export class SkySystem {
  constructor(scene, renderer, Q) {
    this.Q = Q;
    this.sky = new Sky();
    patch(this.sky.material, Q.level === 0 ? 3 : 5, true);
    this.sky.material.depthWrite = false; this.sky.renderOrder = -10; this.sky.frustumCulled = false;
    const u = this.sky.material.uniforms;
    u.turbidity.value = 3; u.rayleigh.value = 2.2; u.mieCoefficient.value = 0.0035; u.mieDirectionalG.value = 0.86;
    // Cambirela: carrega sem travar; até chegar, a faixa fica desligada (força 0). Leve: textura reduzida à metade.
    new THREE.TextureLoader().load('tex/br/cambirela_horizonte.webp', (t) => {
      t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter;
      if (Q.level === 0 && t.image && t.image.width > 700) { const c = document.createElement('canvas'); c.width = t.image.width >> 1; c.height = t.image.height >> 1; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; }
      u.uMtn.value = t; u.uMtnP.value.w = 1;
    }, undefined, () => {});
    scene.add(this.sky);
    this.sunDirAt = (tod) => sunDirAt(tod); // usado pelas ferramentas de captura
    this.sunDir = new THREE.Vector3(); this.moonDir = new THREE.Vector3(0, -1, 0); this.envAt = 0;
    // mapa de ambiente para reflexos (vidros, carros) — só nos modos médio/alto
    if (Q.level >= 1) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.envScene = new THREE.Scene();
      this.envSky = new Sky(); patch(this.envSky.material, 3); this.envSky.scale.setScalar(50);
      this.envSky.material.uniforms = this.sky.material.uniforms; // mesmos parâmetros
      this.envScene.add(this.envSky);
      this.envT = -1; this.envRT = null;
    }
  }
  // weather: { cover 0..1, dark 0..1 }
  update(dt, time, tod, weather, camera, scene, moonK = 0) {
    const u = this.sky.material.uniforms;
    const el = Math.sin((tod - 0.25) * Math.PI * 2);
    sunDirAt(tod, this.sunDir);
    u.sunPosition.value.copy(this.sunDir);
    u.uTime.value = time;
    u.uCover.value = weather.cover;
    u.uDark.value = weather.dark;
    const day = THREE.MathUtils.smoothstep(el, -0.12, 0.15);
    u.uNight.value = 1 - day;
    u.turbidity.value = 2.6 + weather.cover * 8;
    u.uMtnC.value.setRGB(0.55, 0.62, 0.6).multiplyScalar(0.08 + 0.92 * day * (1 - weather.dark * 0.5));
    const dusk = Math.max(0, 1 - Math.abs(el) * 4);
    u.uCloud.value.setRGB(1, 0.96 - dusk * 0.25, 0.92 - dusk * 0.4).multiplyScalar(0.05 + 0.95 * day + 0.12 * moonK);
    // lua no lado oposto ao sol, um pouco inclinada
    this.moonDir.set(-this.sunDir.x, -this.sunDir.y, -this.sunDir.z * 0.6 + 0.35).normalize();
    u.uMoon.value.copy(this.moonDir); u.uMoonK.value = moonK;
    u.uFog.value.copy(scene.fog.color);
    this.sky.position.copy(camera.position);
    this.sky.scale.setScalar(camera.far * 1.05);
    const nowMs = performance.now();
    if (this.pmrem && nowMs - this.envAt > 2000 && (Math.abs(tod - this.envT) > 0.015 || this.envW !== weather.cover)) { // reflexos: no máximo a cada 2 s
      this.envAt = nowMs;
      this.envT = tod; this.envW = weather.cover;
      const old = this.envRT;
      this.envRT = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
      scene.environment = this.envRT.texture;
      if (old) old.dispose();
    }
    return { day, dusk, el };
  }
}
