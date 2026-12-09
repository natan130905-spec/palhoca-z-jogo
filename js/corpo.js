// Personagem · V1b — nariz e ombros em 3D, presos à câmera (o que a pessoa vê do próprio corpo).
// - Nariz: malha 3D pequena (pele), desenhada DUAS vezes como na visão binocular: a cópia vista pelo olho esquerdo fica à direita e mostra o
//   lado do nariz voltado para o centro; a do olho direito, à esquerda. Mais perto (embaixo) = mais afastadas; na ponta (mais longe) se juntam
//   → "V de cabeça para baixo" macio, mais sólido embaixo. Sem linha divisória. Iluminado pela luz da cena (sol/lua na mesma direção do
//   mundo, céu/chão, lanterna); escurece à noite. Cor da pele: setPele(hex) (o criador de personagem vai usar).
// - Ombros: deltoide + gola/trapézio de camiseta preta (textura de malha feita no código), nos dois cantos de baixo, iluminados pela cena,
//   com brilho de tecido na borda; seguem respiração, passo, corrida e atrasam um pouco ao virar.
// - Médio/Alto: desenhados numa textura de 1/3 da tela e compostos com desfoque de verdade (ombros pouco, nariz mais: fora de foco).
//   Leve: desenhados direto na tela, borda macia pelo ângulo da superfície (fresnel) — sem passe extra.
// - Ordem: ombros logo depois do mundo (a arma fica na frente); nariz por último (na frente de tudo).
// Medidas no "espaço da tela": a malha é feita em unidades da altura da tela (h = 1) num campo de visão de referência e escalada por quadro.
import * as THREE from 'three';

const DEG = Math.PI / 180;
export const PELE_PADRAO = 0xb47a58;
const D = 0.3;                         // profundidade dos dois (metros na câmera do corpo; perto o bastante, longe do plano de corte 0,01)
const TAN_REF = Math.tan(29 * DEG);    // altura de referência: campo vertical do celular deitado

// ---------- geometria do nariz (h = 1; y = altura acima da borda de baixo; z para a câmera; aNz = (seno do giro, t ao longo do nariz))
function geoNariz() {
  const N = 26, M = 18, pos = [], cor = [], nz = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const cy = -0.16 + 0.52 * t, cz = -0.13 * t;
    let w = 0.135 * (1 - t) + 0.06 * t + 0.022 * Math.exp(-Math.pow((t - 0.8) / 0.09, 2)); // asas do nariz perto da ponta
    if (t > 0.84) w *= Math.sqrt(Math.max(0, 1 - Math.pow((t - 0.84) / 0.16, 2)));        // ponta arredondada
    const d = w * 0.85;
    for (let j = 0; j <= M; j++) {
      const th = -Math.PI / 2 + Math.PI * j / M, s = Math.sin(th), c = Math.cos(th);
      pos.push(w * s, cy - 0.025 * (1 - c), cz + d * c);
      nz.push(s, t);
      const r = THREE.MathUtils.smoothstep(t, 0.68, 1) * 0.12, lado = 1.08 - 0.5 * THREE.MathUtils.smoothstep(Math.abs(s), 0.4, 1);  // lados do nariz na sombra (contorno)
      cor.push(lado * (1 + r * 0.25), lado * (1 - r * 0.35), lado * (1 - r * 0.35)); // ponta um pouco mais vermelha
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) {
    const a = i * (M + 1) + j, b = a + M + 1;
    idx.push(a, a + 1, b, a + 1, b + 1, b); // frente para a câmera (+z)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setAttribute('aNz', new THREE.Float32BufferAttribute(nz, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// ---------- geometria dos ombros: elipsoides (deltoide + gola/trapézio) do lado esquerdo, espelhados para o direito, numa malha só.
// x = para dentro a partir do canto (assinado pelo lado), y = acima da borda de baixo, z para a câmera. aLado = -1 esquerda / +1 direita.
function geoOmbros(seg) {
  const partes = [
    { c: [0.06, -0.10, -0.07], r: [0.21, 0.26, 0.23], rz: -0.55 },  // deltoide (ponta do ombro, braço descendo para fora)
    { c: [-0.06, -0.30, -0.10], r: [0.16, 0.30, 0.18], rz: -0.25 }, // braço (manga) saindo pela borda
    { c: [0.30, -0.13, -0.02], r: [0.30, 0.10, 0.18], rz: -0.32 },  // gola / trapézio descendo para o pescoço
  ];
  const pos = [], nor = [], uv = [], cor = [], lado = [], idx = [];
  const m = new THREE.Matrix4(), mn = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  for (const L of [-1, 1]) for (const P of partes) {
    const s = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.6));
    m.compose(new THREE.Vector3(P.c[0], P.c[1], P.c[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, P.rz)), new THREE.Vector3(...P.r));
    mn.getNormalMatrix(m);
    const base = pos.length / 3, sp = s.attributes.position, sn = s.attributes.normal, su = s.attributes.uv;
    for (let i = 0; i < sp.count; i++) {
      v.fromBufferAttribute(sp, i); const crista = Math.abs(v.z); v.applyMatrix4(m);
      n.fromBufferAttribute(sn, i).applyMatrix3(mn).normalize();
      const x = -L * v.x; // esquerda: para dentro = +x; direita: espelhado
      pos.push(x, v.y, v.z); nor.push(-L * n.x, n.y, n.z); uv.push(su.getX(i) * 6, su.getY(i) * 4); lado.push(L);
      const costura = crista < 0.07 && v.y > -0.1 ? 0.55 : 1; // costura do ombro da camiseta (linha mais escura na crista)
      cor.push(costura, costura, costura);
    }
    const si = s.index.array;
    for (let i = 0; i < si.length; i += 3) { if (L > 0) idx.push(base + si[i], base + si[i + 2], base + si[i + 1]); else idx.push(base + si[i], base + si[i + 1], base + si[i + 2]); }
    s.dispose();
  }
  // esquerda (L = -1) fica como a esfera; direita tem x negado, então a ordem dos triângulos troca
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(cor, 3));
  g.setAttribute('aLado', new THREE.Float32BufferAttribute(lado, 1));
  g.setIndex(idx);
  return g;
}

// textura de malha de camiseta (tons de cinza, multiplica a cor preta do tecido)
function texMalha(px) {
  const c = document.createElement('canvas'); c.width = c.height = px; const x = c.getContext('2d');
  const d = x.createImageData(px, px); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let j = 0; j < px; j++) for (let i = 0; i < px; i++) {
    const nervura = 0.86 + 0.14 * Math.abs(Math.sin(i * Math.PI / 2)) , ponto = 0.92 + 0.08 * Math.sin(j * Math.PI / 2 + (i & 2) * 1.2);
    const v = Math.min(255, (nervura * ponto * (0.9 + 0.1 * rnd())) * 255);
    const k = (j * px + i) * 4; d.data[k] = d.data[k + 1] = d.data[k + 2] = v; d.data[k + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
  return t;
}

// composição com desfoque (Médio/Alto): textura pré-multiplicada, 9 amostras, tom/cor de saída do renderizador
const VERT = /* glsl */`uniform vec4 rect; void main() { vec2 t = position.xy * 0.5 + 0.5; gl_Position = vec4(mix(rect.xy, rect.zw, t), 0.0, 1.0); }`;
const FRAG_COMP = /* glsl */`
uniform sampler2D tex; uniform vec2 res; uniform vec2 texel; uniform float raio;
void main() {
  vec2 uv = gl_FragCoord.xy / res, o = texel * raio;
  vec4 c = texture2D(tex, uv) * 0.2;
  c += (texture2D(tex, uv + vec2(o.x, 0.0)) + texture2D(tex, uv - vec2(o.x, 0.0)) + texture2D(tex, uv + vec2(0.0, o.y)) + texture2D(tex, uv - vec2(0.0, o.y))) * 0.12;
  c += (texture2D(tex, uv + o) + texture2D(tex, uv - o) + texture2D(tex, uv + vec2(o.x, -o.y)) + texture2D(tex, uv + vec2(-o.x, o.y))) * 0.08;
  if (c.a < 0.004) discard;
  gl_FragColor = vec4(c.rgb / c.a, min(1.0, c.a));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Corpo {
  constructor(game, level) {
    this.g = game; this.level = level; this.real = level >= 1;
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(58, 2, 0.01, 5);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1); this.sol = new THREE.DirectionalLight(0xffffff, 1);
    this.lanterna = new THREE.AmbientLight(0xffe2b8, 0); // luz que volta da lanterna acesa (nariz e roupa não somem no escuro)
    this.scene.add(this.hemi, this.sol, this.sol.target, this.lanterna);
    this.pele = new THREE.Color(PELE_PADRAO);
    this.u = { narizPos: { value: new THREE.Vector4(0, 0, -D, 1) }, desloc: { value: 0.12 }, alfaNariz: { value: 1.0 },
      canto: { value: new THREE.Vector3(1, -1, -D) }, escOmb: { value: 1 }, bobE: { value: new THREE.Vector3() }, bobD: { value: new THREE.Vector3() },
      ganhoOmb: { value: level >= 1 ? 1.7 : 1.0 } }; // Médio/Alto: a textura de 1/3 + desfoque apaga a malha e a borda clara; a roupa ganha um pouco de luz
    // nariz: 2 cópias (olho esquerdo / direito)
    const gN = geoNariz();
    this.narizes = [1, -1].map((ladoCopia) => {
      const m = new THREE.MeshLambertMaterial({ color: this.pele, vertexColors: true, transparent: true, depthTest: false, depthWrite: false });
      const uL = { value: ladoCopia };
      m.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uNarizPos: this.u.narizPos, uDesloc: this.u.desloc, uLado: uL, uAlfa: this.u.alfaNariz });
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aNz; uniform vec4 uNarizPos; uniform float uDesloc; uniform float uLado; varying vec2 vNz;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
  vNz = aNz;
  transformed *= uNarizPos.w;
  transformed.x += uLado * uDesloc * uNarizPos.w * clamp((1.0 - aNz.y) / 0.45, 0.0, 1.6); // perto = mais afastadas; na ponta se juntam
  transformed += uNarizPos.xyz;`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uLado; uniform float uAlfa; varying vec2 vNz;')
          .replace('#include <color_fragment>', `#include <color_fragment>
  { float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(1.08, 0.96, 0.92), 0.3); } // V3.1: mesmo tom das mãos V3 (maos.js)`)
          .replace('#include <opaque_fragment>', `
  float fr = abs(dot(normalize(normal), normalize(vViewPosition)));
  outgoingLight *= mix(0.45, 1.1, smoothstep(0.08, 0.75, fr));         // contorno do nariz na sombra, dorso mais claro (dá forma)
  float a = smoothstep(0.03, 0.4, fr);                                   // silhueta macia (fora de foco)
  a *= 1.0 - 0.85 * smoothstep(0.15, 0.85, uLado * vNz.x);              // cada olho vê o lado do nariz voltado para o centro (o lado de fora some)
  a *= mix(1.0, 0.55, smoothstep(0.55, 1.0, vNz.y));                    // mais sólido embaixo, a ponta some aos poucos
  diffuseColor.a *= a * uAlfa;
  #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'pz_nariz31';
      const o = new THREE.Mesh(gN, m); o.frustumCulled = false; o.renderOrder = 10 + (ladoCopia > 0 ? 0 : 1); this.scene.add(o);
      return o;
    });
    // ombros: 1 malha (2 lados)
    this.texMalha = texMalha(this.real ? 128 : 64);
    const mo = new THREE.MeshLambertMaterial({ color: 0x36363c, map: this.texMalha, vertexColors: true, transparent: true });
    mo.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uCanto: this.u.canto, uEsc: this.u.escOmb, uBobE: this.u.bobE, uBobD: this.u.bobD, uGanho: this.u.ganhoOmb });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aLado; uniform vec3 uCanto; uniform float uEsc; uniform vec3 uBobE; uniform vec3 uBobD;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
  transformed *= uEsc;
  transformed += (aLado < 0.0 ? uBobE : uBobD) * uEsc;
  transformed.x += aLado * uCanto.x; transformed.y += uCanto.y; transformed.z += uCanto.z;`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGanho;').replace('#include <opaque_fragment>', `
  float fr = abs(dot(normalize(normal), normalize(vViewPosition)));
  outgoingLight *= uGanho * (1.0 + 2.0 * pow(1.0 - fr, 2.0));                       // brilho de tecido na borda (acompanha a luz)
  diffuseColor.a *= smoothstep(0.0, 0.3, fr);                            // silhueta macia
  #include <opaque_fragment>`);
    };
    mo.customProgramCacheKey = () => 'pz_ombros';
    this.ombros = new THREE.Mesh(geoOmbros(this.real ? 28 : 18), mo); this.ombros.frustumCulled = false; this.ombros.renderOrder = 5; this.scene.add(this.ombros);
    this.mostrarNariz = true; this.mostrarOmbros = true;
    // Médio/Alto: alvos de 1/3 da tela e composição com desfoque
    if (this.real) {
      const opt = { type: THREE.HalfFloatType, depthBuffer: true };
      this.rtO = new THREE.WebGLRenderTarget(4, 4, opt); this.rtN = new THREE.WebGLRenderTarget(4, 4, opt);
      const comp = (rt, raio, rect) => { const m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG_COMP, transparent: true, depthTest: false, depthWrite: false,
          uniforms: { tex: { value: rt.texture }, res: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2() }, raio: { value: raio }, rect: { value: new THREE.Vector4(...rect) } } });
        const o = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); o.frustumCulled = false; const sc = new THREE.Scene(); sc.add(o); return { sc, m }; };
      this.compO = comp(this.rtO, 0.6, [-1, -1, 1, 0.1]);   // ombros: pouco desfoque (a malha e a forma ainda leem)
      this.compN = comp(this.rtN, 1.0, [-0.5, -1, 0.5, 0.25]); // nariz: fora de foco, mas sem virar névoa
      this.camOrto = new THREE.Camera();
    }
    this._cc = new THREE.Color(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._buf = new THREE.Vector2();
    this.yawLento = null; this.pose = { nariz: null, ombros: null };
  }

  setPele(hex) { this.pele.set(hex); for (const n of this.narizes) n.material.color.copy(this.pele); this.aoMudarPele?.(this.pele); } // V2: braços com a mesma pele

  // luz da cena trazida para o espaço da câmera, campo de visão e pose (passo, respiração, atraso ao virar)
  _atualizar() {
    const G = this.g, cam = G.camera, P = G.player, c = this.cam;
    c.fov = cam.fov; c.aspect = cam.aspect; c.updateProjectionMatrix();
    const tanV = Math.tan(cam.fov / 2 * DEG), tanH = tanV * cam.aspect;
    this._q.copy(cam.quaternion).invert();
    // sol/lua: mesma direção do mundo; céu/chão: "para cima" do mundo
    this._v.copy(G.sun.position).sub(G.sun.target.position).normalize().applyQuaternion(this._q);
    this.sol.position.copy(this._v); this.sol.color.copy(G.sun.color); this.sol.intensity = G.sun.intensity * (this.real ? 1.0 : 1.1);
    this.hemi.position.set(0, 1, 0).applyQuaternion(this._q);
    this.hemi.color.copy(G.hemi.color); this.hemi.groundColor.copy(G.hemi.groundColor);
    this.hemi.intensity = G.hemi.intensity * (this.real ? 1.9 : 1.0);
    this.lanterna.intensity = P?.light ? 0.9 : 0; // Médio/Alto: o mundo ainda tem luz do ambiente (PBR)
    // nariz: embaixo no centro, tamanho fixo em ângulo (em pé fica menor na tela)
    // armas-v2.1: mirando, o zoom da câmera (fov menor) não pode aumentar o nariz/ombros (eles não estão "na lente"): tamanho em fração da tela fixo
    const F = P?.fogo, kz = F && F.zoomAtual > 1 && F.fovBase ? tanV / Math.tan(F.fovBase / 2 * DEG) : 1;
    const a = cam.aspect, escN = 2 * D * TAN_REF * Math.min(1, Math.max(0.62, a / 1.3)) * kz;
    this.u.narizPos.value.set(0, -D * tanV, -D, escN);
    // ombros: nos cantos de baixo; em pé (tela estreita) menores
    const escO = 2 * D * TAN_REF * 1.3 * Math.min(1.1, Math.max(0.5, a / 2.0)) * kz;
    this.u.canto.value.set(D * tanH, -D * tanV, -D); this.u.escOmb.value = escO;
    { const kf = G.visao?.fatorCorpo?.() ?? 1; this.u.narizPos.value.w *= kf; this.u.escOmb.value *= kf; } // escala-v1: com o campo de visão novo (90°) o nariz/ombros ficam do mesmo tamanho na tela de antes (100°)
    const B = P?.bobMul ?? 1, hs = Math.min(1, P?.hsS || 0), run = Math.min(1, Math.max(0, (P?.hsS || 0) - 1) / 0.7), ph = P?.bob || 0;
    const resp = Math.sin(P?.breathT || 0) * (0.006 + 0.01 * (1 - (P?.stam ?? 100) / 100));  // respiração: ombros sobem e descem
    const comum = Math.sin(ph * 2) * (0.008 + 0.01 * run) * hs * B + resp;
    const bal = Math.sin(ph) * (0.016 + 0.03 * run) * hs * B;
    const yaw = P?.yaw || 0; if (this.yawLento === null) this.yawLento = yaw;
    let dy = yaw - this.yawLento; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    const agora = performance.now(), dt = Math.min(0.1, Math.max(0, (agora - (this._t || agora)) / 1000)); this._t = agora;
    this.yawLento += dy * Math.min(1, dt * 8);                    // o tronco acompanha a cabeça com atraso
    const atraso = Math.max(-0.07, Math.min(0.07, -dy * 0.35));
    const dentro = 0.035 * run;
    this.u.bobE.value.set(atraso + dentro, comum + bal, 0.02 * run);
    this.u.bobD.value.set(atraso - dentro, comum - bal, 0.02 * run);
    this.pose = { ombroE: +(comum + bal).toFixed(4), ombroD: +(comum - bal).toFixed(4), atraso: +atraso.toFixed(4), escN: +escN.toFixed(4), escO: +escO.toFixed(4) };
  }

  _alvos(r) {
    r.getDrawingBufferSize(this._buf);
    const w = Math.max(4, Math.ceil(this._buf.x / 3)), h = Math.max(4, Math.ceil(this._buf.y / 3));
    if (this.rtO.width !== w || this.rtO.height !== h) { this.rtO.setSize(w, h); this.rtN.setSize(w, h); }
    for (const c of [this.compO, this.compN]) { c.m.uniforms.res.value.copy(this._buf); c.m.uniforms.texel.value.set(1 / w, 1 / h); }
  }

  _passo(r, soOmbros) {
    this.ombros.visible = soOmbros && this.mostrarOmbros;
    for (const n of this.narizes) n.visible = !soOmbros && this.mostrarNariz;
    if (!(soOmbros ? this.mostrarOmbros : this.mostrarNariz)) return false;
    if (!this.real) { r.clearDepth(); r.render(this.scene, this.cam); return true; }
    const rt = soOmbros ? this.rtO : this.rtN, comp = soOmbros ? this.compO : this.compN;
    const cc = r.getClearColor(this._cc), ca = r.getClearAlpha();
    r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear(true, true, false);
    r.render(this.scene, this.cam);
    r.setRenderTarget(null); r.setClearColor(cc, ca);
    r.render(comp.sc, this.camOrto);
    return true;
  }

  // logo depois do mundo (antes da arma)
  antes(r) {
    this._atualizar();
    if (this.real) this._alvos(r);
    return this._passo(r, true);
  }
  // por último (na frente de tudo)
  depois(r) { return this._passo(r, false); }

  info() {
    return { triNariz: this.narizes[0].geometry.index.count / 3, copiasNariz: 2, triOmbros: this.ombros.geometry.index.count / 3, chamadas: (this.mostrarNariz ? 2 : 0) + (this.mostrarOmbros ? 1 : 0) + (this.real ? (this.mostrarNariz ? 1 : 0) + (this.mostrarOmbros ? 1 : 0) : 0),
      real: this.real, pele: '#' + this.pele.getHexString(), pose: this.pose };
  }
}
