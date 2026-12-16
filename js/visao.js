// Personagem · V1 — visão em 1ª pessoa ("a tela do celular é o olho do personagem").
// - Campo de visão: 90° na horizontal (deitado; escala-v1, era 100°), com opção no menu 80/90/100/105 (pz_fov); o vertical sai da
//   proporção da tela, preso entre 40° e 75° (era 58°: obrigava ≥ 102° nos celulares deitados e 106° nos de 2,4:1).
// - Visão periférica: a partir de ~35–47° do centro a 90° (rampa proporcional ao campo escolhido; era 40–54° a 100°) a imagem fica embaçada.
//   Médio/Alto: desfoque de verdade — copia só as 2 faixas laterais da tela (copyTexSubImage2D), gera mipmaps e desenha a faixa
//   borrada por cima (5 amostras num nível baixo do mipmap) com máscara pelo ângulo. Nenhum passe de tela inteira.
//   Leve (Redmi Note 11 / Adreno 610): só uma névoa escura e suave nas laterais (2 quads com mistura, sem textura, sem cópia).
// - Nariz e ombros: malhas 3D em corpo.js (V1b), iluminadas pela cena; aqui só ligam/desligam e entram na ordem do desenho.
// Opções no menu (salvas no aparelho): pz_nariz (nariz) e pz_desfoque (desfoque lateral). Ligados por padrão.
// Ordem: mundo → ombros (desenharAntes) → arma → leitura do Ajuste/Diretor → faixas → nariz (desenhar). A leitura do Ajuste agora vê os ombros.
import * as THREE from 'three';
import { Corpo } from './corpo.js';

const DEG = Math.PI / 180;
export const FOV_H = 90;              // horizontal padrão (graus, tela deitada). escala-v1: era 100 (o mundo parecia pequeno)
export const FOV_OPCOES = [80, 90, 100, 105]; // menu "Campo de visão" (pz_fov)
export const FOV_V_MIN = 40, FOV_V_MAX = 75;  // escala-v1: mínimo era 58 (alargava telas compridas acima do escolhido)
export const PERIF_A0 = 35, PERIF_A1 = 47; // rampa da máscara periférica a 90° (graus a partir do centro); escala com o campo escolhido
// antes da escala-v1 (100° H, vertical 58–75°): base para manter o nariz do mesmo tamanho na tela (corpo.js)
const FOV_H_V0 = 100, FOV_V_MIN_V0 = 58;

// vertical (graus) para uma proporção largura/altura e um horizontal desejado
export function fovVertical(aspect, fovH = FOV_H, vMin = FOV_V_MIN) {
  const v = 2 * Math.atan(Math.tan(fovH / 2 * DEG) / Math.max(0.1, aspect)) / DEG;
  return Math.min(FOV_V_MAX, Math.max(vMin, v));
}
export const fovVerticalAntigo = (aspect) => fovVertical(aspect, FOV_H_V0, FOV_V_MIN_V0);
function lerFov() { try { const v = +localStorage.getItem('pz_fov'); return FOV_OPCOES.includes(v) ? v : FOV_H; } catch (e) { return FOV_H; } }
export const fovHorizontal = (vfov, aspect) => 2 * Math.atan(Math.tan(vfov / 2 * DEG) * aspect) / DEG;

const VERT = /* glsl */`
uniform vec4 rect; // x0, y0, x1, y1 em NDC
void main() { vec2 t = position.xy * 0.5 + 0.5; gl_Position = vec4(mix(rect.xy, rect.zw, t), 0.0, 1.0); }`;

// máscara periférica pelo ângulo real do pixel (tanH/tanV = tangentes da metade do campo de visão)
const MASK = /* glsl */`
uniform vec2 res; uniform vec2 tanHV; uniform vec2 rampa;
float perif() {
  vec2 n = gl_FragCoord.xy / res * 2.0 - 1.0;
  float ang = atan(length(n * tanHV));
  return smoothstep(rampa.x, rampa.y, ang);
}`;

const FRAG_REAL = /* glsl */`
uniform sampler2D faixa; uniform vec2 faixaOrig; uniform vec2 faixaTam; uniform float lodMax; uniform float nevoa;
${MASK}
void main() {
  float m = perif();
  if (m < 0.004) discard;
  vec2 uv = (gl_FragCoord.xy - faixaOrig) / faixaTam;
  float lod = m * lodMax;
  vec2 d = exp2(lod) * 0.75 / faixaTam;
  vec3 c = textureLod(faixa, uv, lod).rgb * 0.36;
  c += textureLod(faixa, uv + vec2( d.x,  d.y), lod).rgb * 0.16;
  c += textureLod(faixa, uv + vec2(-d.x,  d.y), lod).rgb * 0.16;
  c += textureLod(faixa, uv + vec2( d.x, -d.y), lod).rgb * 0.16;
  c += textureLod(faixa, uv + vec2(-d.x, -d.y), lod).rgb * 0.16;
  c *= 1.0 - nevoa * m;
  gl_FragColor = vec4(c, min(1.0, m * 1.15));
}`;

const FRAG_BARATO = /* glsl */`
uniform float nevoa; uniform vec3 cor;
${MASK}
void main() {
  float m = perif();
  if (m < 0.004) discard;
  gl_FragColor = vec4(cor, m * nevoa);
}`;

function lerOpcao(chave) { try { const v = localStorage.getItem(chave); return v === null ? true : v === '1'; } catch (e) { return true; } }

export class Visao {
  constructor(game, level, mobile) {
    this.g = game; this.level = level; this.mobile = mobile;
    this.fovH = lerFov();          // escala-v1: campo de visão horizontal escolhido no menu
    this.nariz = lerOpcao('pz_nariz');
    this.desfoque = lerOpcao('pz_desfoque');
    this.ombros = true;
    this.ligado = true;            // chave geral (testes de custo: false = jogo exatamente como antes, só o campo de visão novo)
    this.modo = level >= 1 ? 'real' : 'barato';
    this.scene = new THREE.Scene();
    this.cam = new THREE.Camera(); // não usada pelos shaders (posição direto em NDC), só para o render()
    this.res = new THREE.Vector2(1, 1);
    this.tanHV = new THREE.Vector2(1, 1);
    this.rampa = new THREE.Vector2(PERIF_A0 * DEG, PERIF_A1 * DEG);
    this.custo = { ms: 0, n: 0 };
    const quad = new THREE.PlaneGeometry(2, 2);
    const mat = (frag, u) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms: { rect: { value: new THREE.Vector4(-1, -1, 1, 1) }, ...u },
      transparent: true, depthTest: false, depthWrite: false, toneMapped: false, fog: false });
    const mk = (m, ordem) => { const o = new THREE.Mesh(quad, m); o.frustumCulled = false; o.renderOrder = ordem; o.matrixAutoUpdate = false; this.scene.add(o); return o; };
    const mascara = () => ({ res: { value: this.res }, tanHV: { value: this.tanHV }, rampa: { value: this.rampa } });
    // faixas laterais
    this.faixas = [0, 1].map((lado) => {
      const m = this.modo === 'real'
        ? mat(FRAG_REAL, { ...mascara(), faixa: { value: null }, faixaOrig: { value: new THREE.Vector2() }, faixaTam: { value: new THREE.Vector2(1, 1) }, lodMax: { value: 3 }, nevoa: { value: 0.1 } })
        : mat(FRAG_BARATO, { ...mascara(), nevoa: { value: 0.4 }, cor: { value: new THREE.Color(0.035, 0.04, 0.05) } });
      if (this.modo === 'real') m.blending = THREE.NormalBlending;
      return { lado, mesh: mk(m, 1), tex: null, w: 0, h: 0, x: 0 };
    });
    // nariz e ombros em 3D (corpo.js)
    this.corpo = new Corpo(game, level);
    this._buf = new THREE.Vector2();
    this.aplicarFov();
  }

  setNariz(v) { this.nariz = !!v; try { localStorage.setItem('pz_nariz', v ? '1' : '0'); } catch (e) {} }
  setDesfoque(v) { this.desfoque = !!v; try { localStorage.setItem('pz_desfoque', v ? '1' : '0'); } catch (e) {} }
  // escala-v1: campo de visão do menu (80/90/100/105); vale na hora e fica salvo no aparelho
  setFov(v) { v = +v; if (!FOV_OPCOES.includes(v)) v = FOV_H; this.fovH = v; try { localStorage.setItem('pz_fov', String(v)); } catch (e) {} this.aplicarFov(); }
  // nariz/ombros (corpo.js): fator para o tamanho na tela ficar igual ao de antes da escala-v1 (vertical antigo da mesma tela)
  fatorCorpo() { return this._kCorpo || 1; }

  // campo de visão da câmera do mundo (a câmera da arma continua com 65°)
  aplicarFov() {
    const cam = this.g.camera, a = innerWidth / Math.max(1, innerHeight);
    cam.fov = fovVertical(a, this.fovH); cam.aspect = a; cam.updateProjectionMatrix();
    this.tanHV.set(Math.tan(fovHorizontal(cam.fov, a) / 2 * DEG), Math.tan(cam.fov / 2 * DEG));
    const k = this.fovH / FOV_H; this.rampa.set(PERIF_A0 * k * DEG, PERIF_A1 * k * DEG); // 90° → 35–47°; 100° → 39–52° (perto dos 40–54° antigos)
    this._kCorpo = Math.tan(cam.fov / 2 * DEG) / Math.tan(fovVerticalAntigo(a) / 2 * DEG);
  }

  estado() {
    const cam = this.g.camera, a = cam.aspect;
    return { ligado: this.ligado, modo: this.modo, nariz: this.nariz, desfoque: this.desfoque, ombros: this.ombros, fovEscolhido: this.fovH,
      rampa: [+(this.rampa.x / DEG).toFixed(1), +(this.rampa.y / DEG).toFixed(1)], kCorpo: +this.fatorCorpo().toFixed(4),
      fovV: +cam.fov.toFixed(2), fovH: +fovHorizontal(cam.fov, a).toFixed(2), aspecto: +a.toFixed(3),
      visiveis: { faixas: this.faixas.filter(f => f.mesh.visible).length, ombros: this.ombros ? 2 : 0, ombrosDe: this.g.player?.maos ? 'maos' : 'corpo', nariz: this.nariz && this.corpo.mostrarNariz },
      corpo: this.corpo.info(),
      faixaPx: this.faixas.map(f => f.w), custoMs: this.custo.n ? +(this.custo.ms / this.custo.n).toFixed(3) : 0 };
  }

  // largura da faixa lateral (fração da tela de cada lado) onde a máscara pode ser > 0 (pior caso: topo/base da tela)
  _fracFaixa() {
    const tH = this.tanHV.x, tV = this.tanHV.y, t0 = Math.tan(this.rampa.x);
    const x = t0 * t0 - tV * tV; // na borda de cima/baixo (|y| = 1)
    const xn = x > 0 ? Math.sqrt(x) / tH : 0;
    return Math.min(0.5, Math.max(0, (1 - xn) / 2) + 0.01);
  }

  _prepFaixas(W, H) {
    const frac = this._fracFaixa(), bw = Math.max(8, Math.ceil(W * frac));
    for (const f of this.faixas) {
      f.x = f.lado === 0 ? 0 : W - bw;
      const u = f.mesh.material.uniforms;
      const x0 = f.x / W * 2 - 1, x1 = (f.x + bw) / W * 2 - 1;
      u.rect.value.set(x0, -1, x1, 1);
      if (this.modo === 'real' && (f.w !== bw || f.h !== H || !f.tex)) {
        f.tex?.dispose();
        const t = new THREE.FramebufferTexture(bw, H);
        t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
        t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
        f.tex = t; u.faixa.value = t; u.faixaOrig.value.set(f.x, 0); u.faixaTam.value.set(bw, H);
      }
      f.w = bw; f.h = H;
    }
  }

  _copiaFaixa(r, f) {
    this._pos = this._pos || new THREE.Vector2();
    r.copyFramebufferToTexture(f.tex, this._pos.set(f.x, 0));
    const gl = r.getContext(), p = r.properties.get(f.tex);
    if (p.__webglTexture) { r.state.bindTexture(gl.TEXTURE_2D, p.__webglTexture); gl.generateMipmap(gl.TEXTURE_2D); r.state.unbindTexture(); }
  }

  // logo depois do mundo, antes da arma (main.js _render): ombros 3D
  desenharAntes(r) {
    if (!this.ligado) return;
    const t0 = performance.now();
    this.corpo.mostrarOmbros = this.ombros && !this.g.player?.maos; this.corpo.mostrarNariz = this.nariz && !this.g.player?.fogo?._lun && !this.g.player?.dirigindo; // V2: com os braços, os ombros são os deles (maos.js)
    this.corpo.antes(r);
    this.custo.ms += performance.now() - t0;
  }

  // fim do desenho do quadro (main.js _render): faixas laterais e nariz 3D
  desenhar(r) {
    if (!this.ligado) return;
    const t0 = performance.now();
    r.getDrawingBufferSize(this._buf);
    const W = this._buf.x, H = this._buf.y;
    this.res.set(W, H);
    const desf = this.desfoque;
    if (desf) this._prepFaixas(W, H);
    for (const f of this.faixas) f.mesh.visible = desf;
    if (desf) {
      if (this.modo === 'real') {
        const lodMax = Math.max(1.5, Math.log2(6 * Math.max(1, W / Math.max(1, innerWidth))) + 0.6);
        for (const f of this.faixas) { this._copiaFaixa(r, f); f.mesh.material.uniforms.lodMax.value = lodMax; }
      }
      r.render(this.scene, this.cam);
    }
    this.corpo.mostrarNariz = this.nariz && !this.g.player?.fogo?._lun && !this.g.player?.dirigindo; // armas-v2: olhando pela luneta, sem nariz (o zoom 4x o aumentava)
    this.corpo.depois(r);
    this.custo.ms += performance.now() - t0; this.custo.n++;
    if (this.custo.n > 600) { this.custo.ms /= 2; this.custo.n /= 2; }
  }
}
