// Materiais realistas a partir das texturas do ambientCG. Modo Leve usa Lambert (barato), Médio/Alto usam PBR.
import * as THREE from 'three';
import { roadMaterial } from './roads.js';
import { buildAtlas, tintable, glassify, BR_FILES, mascaraJanelas } from './houses.js';
import { encadearShader } from './shaderutil.js';

export const TEX_FILES = (level) => {
  const base = ['asphalt_c', 'paving_c', 'plaster_c', 'roofg_c', 'concrete_c'];
  return level >= 1 ? base.concat(['asphalt_n', 'asphalt_r', 'paving_n', 'paving_r', 'plaster_n', 'plaster_r', 'roof_n']) : base;
};

function canvasFrom(img, size) {
  const c = document.createElement('canvas'); c.width = c.height = size;
  const g = c.getContext('2d'); if (img) g.drawImage(img, 0, 0, size, size);
  return [c, g];
}

// parede: reboco + janela com moldura, peitoril e sujeira escorrida
function wallTextures(I, STD) {
  const S = 512;
  const [cc, g] = canvasFrom(I.plaster_c, S);
  // sujeira: escurece embaixo e escorre abaixo da janela
  let gr = g.createLinearGradient(0, S * 0.8, 0, S); gr.addColorStop(0, 'rgba(60,50,35,0)'); gr.addColorStop(1, 'rgba(60,50,35,.35)');
  g.fillStyle = gr; g.fillRect(0, 0, S, S);
  gr = g.createLinearGradient(0, S * 0.66, 0, S * 0.9); gr.addColorStop(0, 'rgba(50,45,35,.22)'); gr.addColorStop(1, 'rgba(50,45,35,0)');
  g.fillStyle = gr; g.fillRect(S * 0.27, S * 0.66, S * 0.46, S * 0.24);
  const wx = S * 0.27, wy = S * 0.22, ww = S * 0.46, wh = S * 0.42;
  g.fillStyle = '#d9d6cf'; g.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);            // moldura
  g.fillStyle = '#c9c5bb'; g.fillRect(wx - 16, wy + wh + 6, ww + 32, 12);              // peitoril
  gr = g.createLinearGradient(0, wy, 0, wy + wh); gr.addColorStop(0, '#5d6b78'); gr.addColorStop(0.5, '#2a333b'); gr.addColorStop(1, '#1b2127');
  g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);                                         // vidro
  g.fillStyle = 'rgba(255,255,255,.08)'; g.beginPath(); g.moveTo(wx, wy + wh * 0.6); g.lineTo(wx + ww * 0.45, wy); g.lineTo(wx + ww * 0.6, wy); g.lineTo(wx, wy + wh * 0.85); g.fill();
  g.fillStyle = '#e4e1da'; g.fillRect(wx + ww / 2 - 5, wy, 10, wh); g.fillRect(wx, wy + wh * 0.38, ww, 8); // caixilhos
  const map = new THREE.CanvasTexture(cc); map.colorSpace = THREE.SRGBColorSpace;
  const out = { map };
  if (STD) {
    const [rc, rg] = canvasFrom(I.plaster_r, S);
    rg.fillStyle = '#777'; rg.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    rg.fillStyle = '#080808'; rg.fillRect(wx, wy, ww, wh);
    rg.fillStyle = '#777'; rg.fillRect(wx + ww / 2 - 5, wy, 10, wh); rg.fillRect(wx, wy + wh * 0.38, ww, 8);
    const [nc, ng] = canvasFrom(I.plaster_n, S);
    ng.fillStyle = 'rgb(128,128,255)'; ng.fillRect(wx - 10, wy - 10, ww + 20, wh + 20);
    out.roughnessMap = new THREE.CanvasTexture(rc); out.normalMap = new THREE.CanvasTexture(nc);
    // metalness map: vidro reflete mais (usamos canal B)
    const [mc, mg] = canvasFrom(null, 64); mg.fillStyle = '#000'; mg.fillRect(0, 0, 64, 64);
    mg.fillStyle = '#4a4a4a'; mg.fillRect(64 * 0.27, 64 * 0.22, 64 * 0.46, 64 * 0.42);
    out.metalnessMap = new THREE.CanvasTexture(mc);
  }
  return out;
}

export function makeMaterials(I, Q, renderer, groundTex, W, H) {
  const STD = Q.level >= 1;
  const aniso = Math.min(renderer.capabilities.getMaxAnisotropy(), STD ? 8 : 4);
  const tex = (name, srgb = true) => {
    const im = I[name]; if (!im) return null;
    const t = new THREE.Texture(im); t.needsUpdate = true; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
  };
  const M = (o) => {
    if (STD) return new THREE.MeshStandardMaterial(o);
    const { normalMap, roughnessMap, metalnessMap, roughness, metalness, normalScale, envMapIntensity, ...rest } = o;
    return new THREE.MeshLambertMaterial(rest);
  };
  const mats = {};
  const wt = wallTextures(I, STD);
  for (const k in wt) wt[k].anisotropy = aniso;
  mats.wall = M({ ...wt, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(0.8, 0.8), envMapIntensity: 0.9 });
  mats.wallFar = new THREE.MeshLambertMaterial({ map: wt.map });
  const at = buildAtlas(I, STD); for (const k in at) at[k].anisotropy = aniso;
  // Etapa 4c: máscara do vidro (só a faixa das janelas do atlas: u 0,5–1 e v 0,875–1 → 0–1 com repeat 2 × 8)
  let vidro = null;
  // parte 3: máscara DESENHADA junto com as janelas (houses.js desenhaJanela); Leve 512 × 128, Médio/Alto 1024 × 256
  { vidro = new THREE.CanvasTexture(mascaraJanelas(STD ? 1024 : 512)); vidro.repeat.set(2, 8); vidro.offset.set(-1, -7); vidro.anisotropy = aniso; }
  for (const n of BR_FILES) delete I[n]; // fotos do kit já estão no atlas: libera a memória das imagens
  mats.house = tintable(M({ ...at, roughness: 1, metalness: 1, normalScale: new THREE.Vector2(0.7, 0.7), envMapIntensity: 0.9 }));
  // vidro das janelas: mesmo atlas (mesma foto e variantes) + máscara; sem normal (vidro liso), reflexo do céu no Médio/Alto
  { const { normalMap, ...semNormal } = at;
    mats.glass = glassify(tintable(M({ ...semNormal, alphaMap: vidro, roughness: 1, metalness: 1, envMapIntensity: 1.1 })), Q.level); }
  mats.roof = M({ map: tex('roofg_c'), normalMap: tex('roof_n', false), roughness: 0.85, metalness: 0 });
  mats.plain = M({ map: tex('concrete_c'), roughness: 0.95, metalness: 0 });
  // LOD longe: foto neutra (a mesma do concreto) × cor média da telha/laje (houses.js farRoofColor). Revisão: no Médio/Alto é PBR
  // como o telhado de perto (rugosidade 0,9, reflexo do céu 0,9); em Lambert a laje de longe saía ~20% mais escura e sem o tom do céu
  // (medido: test/etapa6/lod_telhado.js). No Leve continua Lambert (perto e longe já batiam).
  mats.roofFar = M({ map: mats.plain.map, roughness: 0.9, metalness: 0, envMapIntensity: 0.9 });
  // Revisão (vista de cima): de longe a caixa do telhado era cor lisa (parecia plástico). Desenho barato no shader, em metros da
  // própria peça (uv × escala da instância): telha colonial = fiadas a cada 0,40 m + canais a cada 0,22 m; fibrocimento = ondas a
  // cada 0,18 m; laje = nada. A variante sai da cor da instância (colonial é bem mais vermelha que verde). Some suavemente quando a
  // fiada fica menor que um pixel (fwidth), e a média do desenho é ~1 (não muda a cor média do telhado). Sem textura nem chamada a mais.
  encadearShader(mats.roofFar, 'telhadoLonge', (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPzM; varying vec3 vPzC;')
      .replace('#include <uv_vertex>', `#include <uv_vertex>
  vPzM = uv; vPzC = vec3(1.0);
#ifdef USE_INSTANCING
  vPzM = uv * vec2(length(instanceMatrix[0].xyz), length(instanceMatrix[2].xyz));
#endif
#ifdef USE_INSTANCING_COLOR
  vPzC = instanceColor;
#endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPzM; varying vec3 vPzC;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  { float pzK = 1.0;
    if (vPzC.r > vPzC.g * 1.8) { // colonial
      float a = fract(vPzM.y / 0.40), wa = fwidth(vPzM.y / 0.40);
      float b = 0.5 + 0.5 * cos(6.2832 * vPzM.x / 0.22), wb = fwidth(vPzM.x / 0.22);
      float t = (1.0 - 0.35 * smoothstep(0.55, 0.95, a)) / 0.9125 * (0.8 + 0.2 * b) / 0.9; // médias 0,9125 e 0,9 → média ~1
      pzK = mix(t, 1.0, clamp(max(wa, wb * 0.6) * 2.0 - 0.4, 0.0, 1.0));
    } else if (vPzC.g < 0.7) { // fibrocimento (cinza médio: tinta 0,8–1,15 × 0,42; a laje fica ≥ 0,84)
      float c = 0.5 + 0.5 * cos(6.2832 * vPzM.x / 0.18), wc = fwidth(vPzM.x / 0.18);
      pzK = mix(0.85 + 0.3 * c, 1.0, clamp(wc * 2.0 - 0.4, 0.0, 1.0));
    }
    diffuseColor.rgb *= pzK; }`);
  });
  mats.road = roadMaterial(M({ map: tex('asphalt_c'), normalMap: tex('asphalt_n', false), roughnessMap: tex('asphalt_r', false), roughness: 1, metalness: 0, color: new THREE.Color(1.9, 1.9, 1.9), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mats.walk = M({ map: tex('paving_c'), normalMap: tex('paving_n', false), roughnessMap: tex('paving_r', false), roughness: 1, metalness: 0, vertexColors: true, side: THREE.DoubleSide });
  mats.metal = M({ color: 0x8a8d90, roughness: 0.45, metalness: 0.6 });
  mats.car = M({ vertexColors: true, roughness: 0.32, metalness: 0.45, envMapIntensity: 1.2 });
  mats.leaf = M({ color: 0xffffff, flatShading: true, roughness: 0.9, metalness: 0 });
  mats.bark = M({ color: 0x5b4532, roughness: 1, metalness: 0 });
  // chão: satélite + detalhe de concreto repetido
  groundTex.colorSpace = THREE.SRGBColorSpace; groundTex.anisotropy = aniso;
  const det = tex('concrete_c');
  const gm = M({ map: groundTex, roughness: 0.95, metalness: 0 });
  encadearShader(gm, 'chao', (sh) => {
    sh.uniforms.detailMap = { value: det }; sh.uniforms.detailRep = { value: new THREE.Vector2(W / 4, H / 4) };
    sh.fragmentShader = 'uniform sampler2D detailMap; uniform vec2 detailRep;\n' + sh.fragmentShader.replace('#include <map_fragment>',
      '#include <map_fragment>\n float dd = dot(texture2D(detailMap, vMapUv * detailRep).rgb, vec3(0.333)) * 0.6 + dot(texture2D(detailMap, vMapUv * detailRep * 0.21).rgb, vec3(0.333)) * 0.4;\n diffuseColor.rgb *= 0.5 + dd * 0.75;');
  });
  mats.ground = gm;
  return mats;
}
