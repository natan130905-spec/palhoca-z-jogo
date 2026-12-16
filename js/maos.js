// Personagem · V2/V3 — braços e mãos em 1ª pessoa, com animações (só apresentação: nenhuma regra do jogo muda aqui).
// - Modelo feito no código (sem arquivo): ombro/deltoide e manga curta de camiseta preta, antebraço e mão de pele (cor ajustável, a mesma
//   do nariz), 5 dedos com 2 segmentos, relógio genérico no pulso esquerdo (sem marca). Itens seguráveis (maçã, banana, lata, garrafa,
//   bandagem, carregador, dinamite e uma caixa genérica para o resto) e a faixa do curativo ficam na MESMA malha.
// - Uma SkinnedMesh só, com pesos rígidos (cada vértice preso a 1 osso) e cores por vértice → 1 chamada de desenho para os 2 braços +
//   item na mão. Os ossos ficam todos no grupo da câmera da arma (vmRoot) e recebem a pose pronta a cada quadro (sem hierarquia, sem
//   matriz inversa de bind: na pose de bind todos os ossos estão na origem). Item escondido = osso com escala 0 (triângulos degenerados).
// - Pose: as mãos seguem a pegada definida em cada arma (a arma continua com o balanço, golpe e recuo de antes; os braços vão junto),
//   cotovelo por IK de 2 ossos, ombros nos cantos de baixo da tela com o mesmo passo/respiração/atraso ao virar dos ombros da V1b.
// - Animações por quadros-chave próprios (interpolação suave entre chaves, sem AnimationMixer): trocar arma, pegar item, comer, beber,
//   curativo, usar (porta/persiana/baú), arremessar dinamite, recarregar. Ligadas aos eventos que já existem (setWeapon, USAR, barra rápida/
//   inventário, BOMBA, munição que entra com a pistola na mão).
// - Leve: Phong (brilho leve), até ~4,5 mil triângulos, sem sombra. Médio/Alto: PBR (MeshStandard), mais segmentos. V2.1: formas redondas,
//   nós dos dedos, unhas, tom de pele com variação no shader, manga grafite com dobras, relógio com mostrador.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { ITEMS } from './items.js';
import { PELE_PADRAO } from './corpo.js';
import { PEGADA } from './armas_pegada.js'; // armas-v2.1: poses dos dedos de cada arma de fogo (Blender, tools/armas2/pegadas.py)

const V3 = THREE.Vector3, Q4 = THREE.Quaternion, M4 = THREE.Matrix4;
const ss = (t) => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;

// ------------------------------------------------------------------ construção da malha
class Malha {
  constructor() { this.pos = []; this.cor = []; this.tec = []; this.osso = []; this.idx = []; this.peleMul = []; this.bri = []; }
  get nv() { return this.pos.length / 3; }
  // superfície de revolução ao longo de -Z: perfil = [[z, r, (dx), (dy)], ...]; r = 0 nas pontas vira polo (1 vértice)
  // op: { ex, ey (achata x/y), n (lados), cor: [r,g,b] ou fn(i, a, z) → [r,g,b], pele: multiplicador (vértice segue a cor da pele),
  //       tec: 1 tecido, m: Matrix4 aplicada à peça, espelho, rf: fn(i, a) → multiplicador do raio (dobras, músculo), bri: brilho especular }
  tubo(osso, perfil, op = {}) {
    const n = op.n || 8, ex = op.ex ?? 1, ey = op.ey ?? 1, base = this.nv, aneis = [];
    const pt = new V3();
    for (let i = 0; i < perfil.length; i++) {
      const [z, r, dx = 0, dy = 0, exI = 1, eyI = 1] = perfil[i]; const anel = []; // V3: exI/eyI = achatamento próprio do anel
      const k = r <= 0 ? 1 : n;
      for (let j = 0; j < k; j++) {
        const a = j / n * Math.PI * 2, rr = op.rf ? r * op.rf(i, a) : r; pt.set(dx + Math.cos(a) * rr * ex * exI, dy + Math.sin(a) * rr * ey * eyI, z);
        if (op.m) pt.applyMatrix4(op.m);
        anel.push(this._v(osso, pt, typeof op.cor === 'function' ? op.cor(i, a, z) : op.cor || [1, 1, 1], op.pele, op.tec, op.bri));
      }
      aneis.push(anel);
    }
    const tri = (a, b, c) => this.idx.push(a, b, c);
    for (let i = 0; i < aneis.length - 1; i++) {
      const A = aneis[i], B = aneis[i + 1];
      for (let j = 0; j < n; j++) {
        const j1 = (j + 1) % n;
        if (A.length === 1) tri(A[0], B[j], B[j1]);
        else if (B.length === 1) tri(A[j], B[0], A[j1]);
        else { tri(A[j], B[j], A[j1]); tri(A[j1], B[j], B[j1]); }
      }
    }
    if (op.espelho) this._espelha(base);
    return this;
  }
  // caixa (8 cantos repetidos por face para cantos duros) centrada na origem, tamanho s
  caixa(osso, s, cor, m, bri) {
    const h = [s[0] / 2, s[1] / 2, s[2] / 2], p = new V3();
    const faces = [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [0, 0, 1], [1, 0, 0]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]];
    for (const [nn, u, v] of faces) {
      const b = this.nv;
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        p.set((nn[0] + u[0] * su + v[0] * sv) * h[0], (nn[1] + u[1] * su + v[1] * sv) * h[1], (nn[2] + u[2] * su + v[2] * sv) * h[2]);
        if (m) p.applyMatrix4(m);
        this._v(osso, p, cor, 0, 0, bri);
      }
      this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    return this;
  }
  _v(osso, p, cor, pele, tec, bri) {
    this.pos.push(p.x, p.y, p.z); this.cor.push(cor[0], cor[1], cor[2]); this.tec.push(tec || 0); this.osso.push(osso);
    this.peleMul.push(pele || 0); this.bri.push(bri ?? (tec ? 0 : pele ? 0.45 : 0.6)); return this.nv - 1;
  }
  _espelha(base) {
    for (let v = base; v < this.nv; v++) this.pos[v * 3] = -this.pos[v * 3];
    // a lista de triângulos desta peça começa no primeiro índice que referencia >= base
    for (let t = this._iBase(base); t < this.idx.length; t += 3) { const a = this.idx[t + 1]; this.idx[t + 1] = this.idx[t + 2]; this.idx[t + 2] = a; }
  }
  _iBase(base) { let t = this.idx.length - 3; while (t >= 0 && this.idx[t] >= base && this.idx[t + 1] >= base && this.idx[t + 2] >= base) t -= 3; return t + 3; }
  geometria() {
    const g = new THREE.BufferGeometry(), nv = this.nv;
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.cor, 3));
    g.setAttribute('aTec', new THREE.Float32BufferAttribute(this.tec, 1));
    g.setAttribute('aBri', new THREE.Float32BufferAttribute(this.bri, 1)); // força do brilho (pele leve, unha mais, tecido nada)
    g.setAttribute('aPele', new THREE.Float32BufferAttribute(this.peleMul, 1)); // 1 = pele (recebe a variação de tom no shader)
    const si = new Uint16Array(nv * 4), sw = new Float32Array(nv * 4);
    for (let v = 0; v < nv; v++) { si[v * 4] = this.osso[v]; sw[v * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    g.setIndex(nv > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : new THREE.Uint16BufferAttribute(this.idx, 1));
    g.computeVertexNormals();
    return g;
  }
}

// cores (lineares)
const C = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
// V2.1: tecido grafite (não preto puro: lê à noite), bainha um pouco mais clara; mostrador claro no relógio
const TECIDO = C(0x4a4b52), TECIDO_ESC = C(0x34353b), COSTURA = C(0x2a2a30), BAINHA = C(0x5c5d65);
const RELOGIO_PULSEIRA = C(0x232326), RELOGIO_ARO = C(0x9a9da2), RELOGIO_MOSTRADOR = C(0xdedbd0), RELOGIO_PONTEIRO = C(0x18181a), RELOGIO_MARCA = C(0x404044);
// tons da pele (multiplicam a cor escolhida): unha mais clara e rosada, nós dos dedos rosados, palma mais clara, dorso um pouco mais escuro
const UNHA = [1.22, 1.0, 0.98], UNHA_PONTA = [1.32, 1.2, 1.12], NO_DEDO = [1.06, 0.84, 0.86], PALMA = [1.07, 1.0, 0.98], DORSO = [0.96, 0.95, 0.96];
const VAO = 0.8; // sombra entre os dedos (lados da base do dedo)

// dedos da mão DIREITA (polegar em -X; palma para baixo, dedos para -Z); a esquerda é espelhada
const DEDOS = [
  { b: [-0.027, -0.004, -0.088], L: [0.041, 0.040], r: 0.0094, ab: 0.06 },  // indicador
  { b: [-0.009, -0.003, -0.093], L: [0.045, 0.043], r: 0.0097, ab: 0.0 },   // médio
  { b: [0.009, -0.004, -0.090], L: [0.042, 0.039], r: 0.0091, ab: -0.05 },  // anelar
  { b: [0.026, -0.006, -0.083], L: [0.033, 0.031], r: 0.0080, ab: -0.12 },  // mínimo
];
const POLEGAR = { b: [-0.029, -0.011, -0.024], L: [0.040, 0.034], r: [0.0118, 0.0102] };
const L_BRACO = 0.17, L_ANTE = 0.24; // comprimentos (braço "de vista": ombro posto no canto de baixo da tela)
// ponto de pega dos itens na palma e centro do cabo das armas (espaço da mão direita; a esquerda espelha x): V2.1 e V3
const PEGA_ITEM = [0, -0.042, -0.066], PEGA_ITEM3 = [0.004, -0.05, -0.075];
const CABO = [0, -0.012, -0.072], CABO3 = [0.002, -0.024, -0.09];

// poses dos dedos: [c1, c2] por dedo (indicador, médio, anelar, mínimo) + polegar [giro, baixo, c1, c2]
const POSES = {
  aberta: { d: [[0.12, 0.12], [0.1, 0.12], [0.12, 0.14], [0.16, 0.16]], p: [0.45, 0.25, 0.1, 0.1] },
  relaxada: { d: [[0.45, 0.55], [0.5, 0.6], [0.58, 0.65], [0.66, 0.7]], p: [0.55, 0.35, 0.25, 0.3] },
  // V2.1: punho fecha os dedos em volta do cabo e o polegar por cima (antes o polegar abria para fora: giro +0,95)
  punho: { d: [[1.6, 1.7], [1.62, 1.72], [1.62, 1.72], [1.55, 1.7]], p: [-0.3, -0.2, 0.4, 0.6] },
  gatilho: { d: [[0.45, 0.35], [1.45, 1.6], [1.45, 1.6], [1.4, 1.55]], p: [0.75, 0.45, 0.2, 0.25] },
  apoio: { d: [[1.1, 1.1], [1.15, 1.15], [1.2, 1.2], [1.2, 1.2]], p: [0.7, 0.55, 0.2, 0.2] },
  segura: { d: [[0.85, 0.75], [0.9, 0.8], [0.95, 0.85], [1.0, 0.9]], p: [-0.6, 0.5, 0.3, 0.35] },
  concha: { d: [[1.05, 0.85], [1.1, 0.9], [1.1, 0.9], [1.05, 0.9]], p: [-1.3, 0.9, 0.3, 0.4] }, // V2.1: fruta na palma, polegar por cima
  empurra: { d: [[-0.05, 0.05], [-0.05, 0.05], [-0.03, 0.08], [0.0, 0.1]], p: [0.35, 0.15, 0.05, 0.05] },
};
// V3 (malha do Blender, 3 falanges): mesmos nomes e o mesmo formato de 12 números, outro significado/ajuste —
// dedo [base (MCP), meio (PIP)] com a ponta (DIP) = K_DIP × meio; polegar [giro, baixo] no metacarpo (CMC) + [c1 (MCP), c2 (IP)].
// 0 = pose de repouso da malha (MakeHuman: dedos quase retos, polegar solto para baixo).
const K_DIP = 0.72;
const POSES3 = {
  aberta: { d: [[0.05, 0.08], [0.05, 0.08], [0.06, 0.1], [0.08, 0.12]], p: [0.1, 0.05, 0.05, 0.1] },
  relaxada: { d: [[0.35, 0.5], [0.42, 0.55], [0.5, 0.6], [0.58, 0.65]], p: [0.15, 0.1, 0.2, 0.3] },
  punho: { d: [[1.5, 1.65], [1.55, 1.7], [1.55, 1.7], [1.5, 1.65]], p: [-0.3, 0.9, 0.5, 0.4] }, // polegar por cima dos dedos
  gatilho: { d: [[0.4, 0.35], [1.4, 1.6], [1.45, 1.6], [1.4, 1.55]], p: [0.2, 0.4, 0.2, 0.25] },
  apoio: { d: [[0.85, 0.9], [0.9, 0.95], [0.95, 1.0], [0.95, 1.0]], p: [0.1, 0.5, 0.2, 0.2] },
  segura: { d: [[0.8, 0.7], [0.85, 0.75], [0.9, 0.8], [0.95, 0.85]], p: [-0.3, 0.6, 0.3, 0.35] },
  concha: { d: [[0.95, 0.8], [1.0, 0.85], [1.0, 0.85], [0.95, 0.85]], p: [-0.5, 0.9, 0.3, 0.4] },
  empurra: { d: [[-0.1, 0.02], [-0.1, 0.02], [-0.08, 0.04], [-0.05, 0.06]], p: [0.25, 0.0, 0.05, 0.05] },
};
// V3.1: poses feitas no Blender (extras do .glb, passo F de tools/maos3): por pose, a rotação local de cada osso dos dedos
// (15 quaternions [x, y, z, w] na ordem d0a..d3c, pa, pb, pc → 60 números), H = objeto na mão (cabo/item) e K = mão de apoio.
// Nomes que uma tabela não tem caem no mais parecido (ex.: a V2.1 não tem 'marreta').
// armas-v2.2: puxa o cotovelo para o pulso não dobrar de lado (ver _braco3). Teste: window.PZ_POLO = { D, E } antes de carregar
const POLO_PULSO = Object.assign({ D: 0.8, E: 0.8 }, (typeof window !== 'undefined' && window.PZ_POLO) || {});
// maos-v23: cotovelo escolhido por LIMITES ANATÔMICOS (ver _poloAnatomico). Teste/comparação: window.PZ_ANATOMIA = false desliga
const ANATOMIA = !(typeof window !== 'undefined' && window.PZ_ANATOMIA === false);
// limites (graus) usados pelo IK, um pouco mais justos que os do teste (test/maos/articulacoes.mjs: cotovelo ≤ 145, giro ±80, pulso
// flexão 70 / extensão 60 / radial 20 / ulnar 35) para sobrar margem
export const ANAT = { flex: 140, pron: 72, pFlex: 62, pExt: 52, pRad: 15, pUln: 30 };
const ROLOS = [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]; // giros da mão em volta do cabo testados (graus)
// deslocamentos da âncora do ombro testados (D; x espelha na E). Para cima/fora = ombro levantado ao mirar (o cotovelo sobe e o antebraço
// fica atrás da arma, como de verdade); para trás/baixo = ombro recolhido. Custo pelo tamanho (ver _escolheAnat)
const OMBRO_OFF = (typeof window !== 'undefined' && window.PZ_OMBRO_OFF) || [[0, 0, 0], [0, 0, 0.04], [0, 0, 0.08], [0, -0.04, 0], [0, -0.04, 0.05], [0.04, 0, 0],
  [0.04, -0.03, 0.04], [-0.03, 0, 0], [0, 0.03, 0], [0, 0, -0.04], [-0.03, -0.03, 0.03], [0, 0.08, 0], [0.05, 0.08, 0], [0, 0.06, -0.06], [0.06, 0, -0.06],
  [0, 0.12, 0], [0.08, 0.1, -0.05], [-0.05, 0.08, 0], [0, 0.1, -0.1], [0, -0.1, 0.1], [0.1, 0, 0], [-0.08, 0, 0]];
// limites aplicados à mão SOLTA (sem pegada rígida) quando nem o cotovelo nem o ombro resolvem: um pouco dentro dos do teste
const LIM_SOLTA = { pron: 76, pFlex: 66, pExt: 56, pRad: 17, pUln: 32 };
// maos-v26 (pedido do usuário: "braço esquerdo nitidamente quebrado"): o cotovelo ESQUERDO ficava quase no meio da tela e alto (x ≈ −2 cm,
// y ≈ −7 cm na pistola: o braço fazia uma "corcova" na frente do rosto). Custo para o cotovelo E ir para baixo e para fora (como o
// direito, que fica em x ≈ +30 cm, y ≈ −20 cm). O direito não muda. Teste: window.PZ_COT_E = { x, y, k }
const COT_E = Object.assign({ x: -0.3, y: -0.22, k: 20000 }, (typeof window !== 'undefined' && window.PZ_COT_E) || {});
// maos-v26: quanto a mão de apoio (esquerda, arma de fogo) pode girar no pulso para não passar do limite (0 = rígida). Teste: window.PZ_APOIO_LIVRE
const APOIO_LIVRE = (typeof window !== "undefined" && window.PZ_APOIO_LIVRE !== undefined) ? window.PZ_APOIO_LIVRE : 0.5;
const MARRETA_LIVRE = 0.5; // maos-v26: folga do pulso nas duas mãos da marreta (ver _limitaPulso)
const ALIAS_POSE = { marreta: 'punho', dinamite: 'segura', curativo: 'segura', carregador: 'segura', faca: 'punho', vazia: 'relaxada',
  taco_D: 'punho', taco_E: 'punho', marreta_D: 'marreta', marreta_E: 'marreta', garrafa: 'segura' }; // armas-v2.2: poses novas (malha de verdade) caem nas antigas se faltar
let POSES_ATIVAS = POSES; const _poseCache = new Map();
// testes/ajuste: troca uma pose dos dedos (usado pelo visualizador test/maos/ver.mjs) — vale para a tabela em uso (V2.1 ou V3)
export function definirPose(nome, v) { POSES_ATIVAS[nome] = v; _poseCache.delete(POSES_ATIVAS); }
const POSE_ARR = (nome) => { let c = _poseCache.get(POSES_ATIVAS); if (!c) _poseCache.set(POSES_ATIVAS, c = {});
  return c[nome] || (c[nome] = (() => { const P = POSES_ATIVAS[nome] || POSES_ATIVAS[ALIAS_POSE[nome]] || POSES_ATIVAS.relaxada; return P.q ? Array.from(P.q) : [...P.d.flat(), ...P.p]; })()); }; // só leitura

// pegadas: em coordenadas do modelo da arma. eixo = cabo (unidade), ponto no cabo, costas da mão, raio do cabo
const PEGADAS = [
  // 0 Taco (armas-v2.1): duas mãos no cabo, esquerda embaixo (junto da ponta), direita logo acima; polegares para a cabeça do taco
  // armas-v2.2: poses taco_D/taco_E (tools/armas2/pegadas.py, dedos fechados na malha de verdade do taco, polegar em volta do cabo)
  { D: { p: [0, 0.062, 0], eixo: [0, 1, 0], costas: [0.6, 0, 0.8], r: 0.02, pose: 'taco_D' }, E: { p: [0, -0.03, 0], eixo: [0, 1, 0], costas: [-0.2, 0, 1], r: 0.018, pose: 'taco_E', rola: true } },
  // 1 Marreta: duas mãos no cabo (esquerda na ponta, direita mais perto da cabeça)
  { D: { p: [0, 0.13, 0], eixo: [0, 1, 0], costas: [0.2, 0, 1], r: 0.017, pose: 'marreta_D', rola: true }, E: { p: [0, 0.0, 0], eixo: [0, 1, 0], costas: [-0.3, 0, 1], r: 0.017, pose: 'marreta_E', rola: true } },
  // 2 Pistola: direita no cabo com o indicador no gatilho, esquerda por baixo/em volta
  { D: { p: [0, -0.005, 0.004], p3: [0, 0, 0], eixo: [0, Math.cos(0.25), Math.sin(0.25)], costas: [1, 0, 0], r: 0.018, pose: 'gatilho' },
    E: { p: [-0.012, -0.03, 0.012], eixo: [0, Math.cos(0.25), Math.sin(0.25)], costas: [-0.85, -0.2, 0.5], r: 0.034, pose: 'apoio', apoio: true } }, // V3.1: E = mão direita · K
];

// itens seguráveis (osso próprio cada): modelo por id; o resto usa a caixa genérica com a cor/tamanho do catálogo
const MODELO_ITEM = { maca: 'maca', banana: 'banana', lata_feijao: 'lata', agua: 'agua', bandagem: 'bandagem', municao_9mm: 'carregador', dinamite: 'dinamite' };
const ITENS = ['maca', 'banana', 'lata', 'agua', 'bandagem', 'carregador', 'dinamite', 'caixa'];
// V3.1: pose de segurar (do Blender) de cada item; nas animações, 'segura'/'concha' viram a pose do item que está na mão
const POSE_ITEM = { maca: 'concha', banana: 'concha', lata: 'segura', agua: 'garrafa', caixa: 'segura', bandagem: 'curativo', carregador: 'carregador', dinamite: 'dinamite' };

// ------------------------------------------------------------------ animações (quadros-chave)
// canais: baixa (arma guardada 0..1), lD/lE (mão livre da pegada 0..1), pD/pE (pulso no espaço da câmera), rD/rE (giro da mão, Euler XYZ),
// fD/fE (pose dos dedos: [nomeA, nomeB, mistura]), item (nome do modelo), iv (item visível 0/1), mao ('D'|'E' que segura o item),
// faixa (0..1), troca (1 = já trocou o modelo da arma). Chaves sem um canal herdam o valor da chave anterior.
const REPOUSO_D = [0.2, -0.36, -0.3], REPOUSO_E = [-0.22, -0.36, -0.3];
const REPOUSO3_E = [0.3, -0.3, -0.4]; // V3.1: giro da mão esquerda livre (com o taco): dorso e relógio virados para a câmera
const ANIMS = {
  trocar: { dur: 0.55, k: [
    { t: 0, baixa: 0, troca: 0 }, { t: 0.24, baixa: 1, troca: 0 }, { t: 0.25, baixa: 1, troca: 1 }, { t: 0.55, baixa: 0, troca: 1 }] },
  pegar: { dur: 0.95, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REPOUSO_D, rD: [0, 0, 0], fD: ['aberta', 'aberta', 0], pE: REPOUSO_E, rE: [0.3, 0.2, 0.3], fE: ['relaxada', 'relaxada', 0], iv: 0 },
    { t: 0.2, baixa: 1, lD: 0.4, lE: 0.6, pE: [-0.17, -0.23, -0.36] }, // armas-v2.1: a esquerda solta da arma e acompanha (relaxada, à vista)
    { t: 0.36, lD: 1, pD: [0.07, -0.19, -0.5], rD: [-0.35, 0.2, 0.35], fD: ['aberta', 'aberta', 0], iv: 0 },
    { t: 0.46, pD: [0.06, -0.2, -0.49], rD: [-0.35, 0.2, 0.35], fD: ['aberta', 'concha', 1], iv: 1 },
    { t: 0.5, lE: 1, pE: [-0.15, -0.21, -0.35], rE: [0.45, 0.3, 0.4] },
    { t: 0.6, pD: [0.12, -0.15, -0.36], rD: [0.55, 0.15, 3.0], iv: 1 }, // V2b: mostra o item na palma
    { t: 0.66, pD: [0.12, -0.155, -0.36] },
    { t: 0.8, pD: [0.24, -0.38, -0.24], rD: [0.2, 0.4, 0.6], iv: 1, lE: 1, pE: [-0.16, -0.22, -0.36] },
    { t: 0.83, iv: 0, baixa: 1, lD: 1 },
    { t: 0.95, baixa: 0, lD: 0, lE: 0 }] },
  // armas-v2.1: comer/beber/curativo refeitos — o item vem à BOCA (embaixo do centro, perto da câmera), mordidas/goles com ritmo, e a mão
  // esquerda não fica parada: sobe relaxada até o peito e acompanha (balança um pouco a cada mordida/gole)
  comer: { dur: 1.75, k: [ // palma para cima mostrando a fruta, depois à boca com 3 mordidas
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REPOUSO_D, rD: [0.3, 0.3, 0.6], fD: ['concha', 'concha', 0], pE: REPOUSO_E, rE: [0.3, 0.2, 0.3], fE: ['relaxada', 'relaxada', 0], iv: 1 },
    { t: 0.2, baixa: 1, lD: 0.5, lE: 0.5 },
    { t: 0.42, lD: 1, lE: 1, pD: [0.11, -0.16, -0.34], rD: [0.6, 0.15, 3.0], pE: [-0.15, -0.215, -0.34], rE: [0.55, 0.35, 0.45] },
    { t: 0.62, pD: [0.035, -0.118, -0.215], rD: [1.15, 0.05, 3.0], pE: [-0.14, -0.2, -0.33] },
    { t: 0.74, pD: [0.05, -0.135, -0.25], pE: [-0.145, -0.207, -0.335] },
    { t: 0.88, pD: [0.035, -0.118, -0.215], pE: [-0.14, -0.2, -0.33] }, { t: 1.0, pD: [0.05, -0.135, -0.25], pE: [-0.145, -0.207, -0.335] },
    { t: 1.14, pD: [0.035, -0.118, -0.215], pE: [-0.14, -0.2, -0.33] }, { t: 1.3, pD: [0.11, -0.16, -0.33], rD: [0.65, 0.15, 3.0], pE: [-0.15, -0.215, -0.34] },
    { t: 1.48, pD: REPOUSO_D, rD: [0.3, 0.3, 0.6], iv: 1, baixa: 1, lD: 1, pE: REPOUSO_E, lE: 1 }, { t: 1.49, iv: 0 },
    { t: 1.75, baixa: 0, lD: 0, lE: 0 }] },
  beber: { dur: 1.75, k: [ // garrafa em pé, sobe até a boca e inclina (fundo para cima) em dois goles
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REPOUSO_D, rD: [0, 0.2, 1.4], fD: ['segura', 'segura', 0], pE: REPOUSO_E, rE: [0.3, 0.2, 0.3], fE: ['relaxada', 'relaxada', 0], iv: 1 },
    { t: 0.2, baixa: 1, lD: 0.5, lE: 0.5 },
    { t: 0.45, lD: 1, lE: 1, pD: [0.075, -0.15, -0.28], rD: [0.1, 0.25, 1.45], pE: [-0.15, -0.215, -0.34], rE: [0.55, 0.35, 0.45] },
    { t: 0.68, pD: [0.035, -0.11, -0.22], rD: [1.15, 0.25, 1.45], pE: [-0.14, -0.2, -0.33] },
    { t: 0.9, pD: [0.033, -0.104, -0.215], rD: [1.3, 0.25, 1.45], pE: [-0.145, -0.207, -0.335] },
    { t: 1.15, pD: [0.03, -0.098, -0.21], rD: [1.45, 0.25, 1.45], pE: [-0.14, -0.2, -0.33] },
    { t: 1.42, pD: REPOUSO_D, rD: [0, 0.2, 1.4], iv: 1, baixa: 1, lD: 1, pE: REPOUSO_E, lE: 1 }, { t: 1.43, iv: 0 },
    { t: 1.75, baixa: 0, lD: 0, lE: 0 }] },
  curativo: { dur: 2.3, k: [ // antebraço esquerdo na frente (acima da barra rápida), a direita dá voltas com o rolo em volta do pulso
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REPOUSO_D, pE: REPOUSO_E, rD: [0.3, 0.3, 0.8], rE: [0, 0, 0], fD: ['segura', 'segura', 0], fE: ['relaxada', 'relaxada', 0], iv: 1, faixa: 0 },
    { t: 0.22, baixa: 1, lD: 0.4, lE: 0.4 },
    { t: 0.5, lD: 1, lE: 1, pE: [-0.035, -0.02, -0.33], rE: [0.15, 0.5, 0.25], pD: [0.07, 0.0, -0.31], rD: [0.4, 0.4, 1.0] },
    { t: 0.55, volta: 0, faixa: 0 },
    { t: 1.15, pE: [-0.04, -0.012, -0.33] },
    { t: 1.75, volta: 2.5, faixa: 1, pE: [-0.035, -0.02, -0.33] },
    { t: 1.85, pD: [0.16, -0.25, -0.28], iv: 1, lD: 1 }, { t: 1.86, iv: 0 },
    { t: 2.0, pE: [-0.06, -0.05, -0.32], rE: [0.5, 0.9, 0.4] }, // olha a faixa (gira o pulso)
    { t: 2.12, pE: [-0.1, -0.2, -0.36], rE: [-0.2, 0.3, 0.6], lE: 1, baixa: 1 },
    { t: 2.3, baixa: 0, lD: 0, lE: 0, pE: REPOUSO_E }] },
  usar: { dur: 0.55, k: [
    { t: 0, lE: 0, pE: REPOUSO_E, rE: [0, 0, 0], fE: ['relaxada', 'aberta', 0] },
    { t: 0.16, lE: 1, pE: [-0.1, -0.12, -0.4], rE: [1.35, 0.25, 0.1], fE: ['relaxada', 'empurra', 1] },
    { t: 0.28, pE: [-0.07, -0.1, -0.52] },
    { t: 0.4, pE: [-0.12, -0.16, -0.38], lE: 1 },
    { t: 0.55, lE: 0, pE: REPOUSO_E }] },
  arremessar: { dur: 0.7, k: [
    { t: 0, lE: 0, pE: REPOUSO_E, rE: [0, 0, -0.4], fE: ['segura', 'segura', 0], iv: 1 },
    { t: 0.22, lE: 1, pE: [-0.22, -0.08, -0.34], rE: [0.9, 0.2, -0.5] },
    { t: 0.36, pE: [-0.06, -0.06, -0.58], rE: [-0.5, 0, -0.3], iv: 1, fE: ['segura', 'aberta', 0] },
    { t: 0.37, iv: 0, fE: ['segura', 'aberta', 1] },
    { t: 0.55, pE: [-0.1, -0.22, -0.45], lE: 1 },
    { t: 0.7, lE: 0, pE: REPOUSO_E }] },
  recarregar: { dur: 1.3, k: [
    { t: 0, inc: 0, lE: 0, pE: REPOUSO_E, rE: [0.6, 0, 0], fE: ['segura', 'segura', 0], iv: 0 },
    { t: 0.2, inc: 1, lE: 0.5 },
    { t: 0.42, lE: 1, pE: [-0.1, -0.11, -0.34], rE: [0.45, -0.1, 0.1], iv: 1 }, // V2.1: carregador à vista, acima da barra rápida (V3.1: mais alto)
    { t: 0.66, pE: [0.055, -0.165, -0.37], rE: [0.35, -0.2, 0.2] },
    { t: 0.76, pE: [0.065, -0.145, -0.38], fE: ['segura', 'segura', 0] }, { t: 0.77, iv: 0, fE: ['segura', 'aberta', 1] }, // V3.1: segura o carregador até soltar
    { t: 0.9, pE: [0.0, -0.18, -0.37] },
    { t: 1.05, inc: 1, lE: 1 },
    { t: 1.3, inc: 0, lE: 0 }] },
  // armas-v2: uma bala/cartucho por vez (revólver, escopeta, ferrolho): a mão esquerda leva a bala até a arma e volta
  cartucho: { dur: 0.45, k: [
    { t: 0, lE: 0, pE: REPOUSO_E, rE: [0.6, 0, 0], fE: ['segura', 'segura', 0], iv: 0, inc: 0 },
    { t: 0.08, lE: 0.7, inc: 0.5 },
    { t: 0.16, lE: 1, pE: [-0.06, -0.15, -0.34], rE: [0.45, -0.1, 0.1], iv: 1 },
    { t: 0.3, pE: [0.04, -0.15, -0.36], rE: [0.35, -0.2, 0.2], fE: ['segura', 'segura', 0] }, { t: 0.31, iv: 0, fE: ['segura', 'aberta', 1] },
    { t: 0.45, lE: 0, inc: 0 }] },
};

export const registrarAnim = (nome, def) => { ANIMS[nome] = def; };
export const animDur = (nome) => ANIMS[nome] ? ANIMS[nome].dur : 0; // parkour-v1
// parkour-v1: sangue na mão esquerda (mão cortada no vidro). aSang = quanto o vértice é da mão/dedos esquerdos (pelos pesos da pele);
// uSang (0..1) = gravidade × visível. Manchas por ruído na posição de repouso (vLoc), sem textura nova, mesma malha e mesmo draw call.
function sangueShader(s, u) {
  s.uniforms.uSang = u;
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aSang; varying float vSang;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSang = aSang;');
  s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uSang; varying float vSang;')
    .replace('#include <normal_fragment_begin>', `{ float sg = vSang * uSang; if (sg > 0.003) {
    float n1 = pzN(vLoc * 55.0), n2 = pzN(vLoc * 210.0 + 3.0), n3 = pzN(vLoc * 22.0 + 11.0);
    float m = smoothstep(0.66 - 0.42 * sg, 0.74 - 0.38 * sg, 0.55 * n1 + 0.3 * n2 + 0.15 * n3);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.32, 0.02, 0.025) * (0.75 + 0.5 * n2), m * min(1.0, 0.45 + sg)); } }
#include <normal_fragment_begin>`);
} // sobrevivencia-c: animações de ação (revistar, panela, martelo, vômito) em js/sobrevivencia/anims_sv.js
const dedosNum = (v, tr) => { const A = POSE_ARR(tr?.[v[0]] || v[0]), B = POSE_ARR(tr?.[v[1]] || v[1]); return A.map((x, i) => lerp(x, B[i], v[2])); };
function amostra(anim, t, tr) {
  const k = anim.k, o = {};
  // herda: para cada canal, a última chave com t <= tempo e a próxima chave com o canal
  const canais = anim._canais || (anim._canais = [...new Set(k.flatMap(x => Object.keys(x)))].filter(c => c !== 't'));
  for (const c of canais) {
    let a = null, b = null;
    for (const x of k) { if (!(c in x)) continue; if (x.t <= t) a = x; else { b = x; break; } }
    if (!a) a = b; if (!b) b = a; if (!a) continue;
    const va = a[c], vb = b[c];
    const u = b.t > a.t ? ss((t - a.t) / (b.t - a.t)) : 1;
    if (typeof va === 'number') o[c] = (c === 'iv' || c === 'troca') ? (t >= b.t ? vb : va) : lerp(va, vb, u);
    else if (Array.isArray(va) && typeof va[0] === 'number') o[c] = va.map((v, i) => lerp(v, vb[i], u));
    else if (Array.isArray(va)) { const fa = dedosNum(va, tr), fb = dedosNum(vb, tr); o[c] = fa.map((v, i) => lerp(v, fb[i], u)); } // dedos: [poseA, poseB, mistura] → 12 (ou 60) números
    else o[c] = va;
  }
  return o;
}

// armas-v2.1: PONTA DOS OMBROS. Na vida real a ponta do ombro só aparece no extremo da periferia, como uma borda arredondada, escura e fora
// de foco. Antes era o deltoide da malha (elipsoide de 5,6 cm a 24 cm do olho): inteiro e nítido, mais para dentro da tela. Agora: 2 quadros
// pequenos presos aos cantos de baixo (espaço da tela, unidade = meia altura), com um deltoide arredondado cujo centro fica FORA do canto (só a
// ponta entra), borda bem desfocada, quase preto com um leve brilho na crista, e a sombra do corpo no canto. Segue passo/respiração/giro pelos
// mesmos números dos ossos dos ombros (que continuam sendo a âncora do IK dos braços: as poses não mudam).
const PONTA = { qw: 0.85, qh: 0.95, c: [0.04, -1.2], r: [0.64, 0.42], giro: -0.45 };
function criaPontas() {
  const g = new THREE.BufferGeometry(), lado = [], uv = [], ix = [];
  for (const s of [-1, 1]) { const b = lado.length; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { lado.push(s); uv.push(u, v); } ix.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(24), 3)); // a posição sai do shader (espaço da tela)
  g.setAttribute('lado', new THREE.Float32BufferAttribute(lado, 1)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uAsp: { value: 2 }, uOffE: { value: new THREE.Vector2() }, uOffD: { value: new THREE.Vector2() }, uLuz: { value: 1 }, uAlfa: { value: 1 } },
    vertexShader: `attribute float lado; varying vec2 vP; varying float vL; uniform float uAsp;
      void main() { vP = vec2(uAsp - uv.x * ${PONTA.qw.toFixed(3)}, -1.0 + uv.y * ${PONTA.qh.toFixed(3)}); vL = lado; gl_Position = vec4(lado * vP.x / uAsp, vP.y, 0.0, 1.0); }`,
    fragmentShader: `varying vec2 vP; varying float vL; uniform float uAsp, uLuz, uAlfa; uniform vec2 uOffE, uOffD;
      void main() {
        vec2 c = vec2(uAsp + ${PONTA.c[0].toFixed(3)}, ${PONTA.c[1].toFixed(3)}) + (vL > 0.0 ? uOffD : uOffE);
        vec2 q = vP - c; float ca = cos(${PONTA.giro.toFixed(3)}), sa = sin(${PONTA.giro.toFixed(3)}); q = vec2(ca * q.x - sa * q.y, sa * q.x + ca * q.y);
        float d = length(q / vec2(${PONTA.r[0].toFixed(3)}, ${PONTA.r[1].toFixed(3)}));
        float m = (1.0 - smoothstep(0.55, 1.12, d)) * 0.94;                       // deltoide fora de foco (borda larga e suave)
        float rim = smoothstep(0.45, 0.8, d) * (1.0 - smoothstep(0.8, 1.05, d)) * clamp(q.y * 4.0 + 0.5, 0.0, 1.0); // crista pega um pouco de luz
        vec3 cor = vec3(0.13, 0.13, 0.145) * (0.7 + 1.1 * rim) * uLuz;            // camiseta grafite na sombra
        float v = (1.0 - smoothstep(0.0, 1.0, length((vP - vec2(uAsp, -1.0)) / vec2(0.6, 0.5)))) * 0.25; // sombra do corpo no canto
        float a = m + v * (1.0 - m);
        gl_FragColor = vec4(a > 0.001 ? cor * m / a : vec3(0.0), a * uAlfa);
      }` });
  const me = new THREE.Mesh(g, mat); me.name = 'pontas_ombros'; me.frustumCulled = false; me.renderOrder = 998; return me;
}

// ------------------------------------------------------------------ classe
export class Maos {
  constructor(game, level, vm) {
    this.g = game; this.level = level; this.vm = vm; this.real = level >= 1;
    this.pele = new THREE.Color(PELE_PADRAO);
    this.raiz = new THREE.Group(); this.raiz.name = 'maos1p';
    this._montar();
    this.armaVisivel = 0; this.fila = []; this.anim = null; this.t = 0; this.faixaT = 0; this.tPronto = 0; this.ammo0 = null;
    this.mostrarOmbros = true; this.contagem = {}; this.yawLento = null;
    this.baixa = 0; this.inc = 0;
    // luz do sol/lua também na cena da arma (antes só havia a luz do céu): mãos e arma com volume
    this.sol = new THREE.DirectionalLight(0xffffff, 0); this.sol.name = 'maos_sol';
    game.vmScene.add(this.sol, this.sol.target);
    // armas-v2.1: ponta dos ombros (borda escura e desfocada nos cantos de baixo); some junto com os braços (luneta, morte)
    this.pontas = criaPontas(); game.vmScene.add(this.pontas);
    this.pontas.onBeforeRender = () => { const u = this.pontas.material.uniforms; if (u && u.uAlfa) u.uAlfa.value = this.mesh && this.mesh.visible ? 1 : 0; }; // integracao-3: tolera material trocado (testes)
    this._tmp = { a: new V3(), b: new V3(), c: new V3(), d: new V3(), q: new Q4(), q2: new Q4(), m: new M4(), m2: new M4(), e: new THREE.Euler() };
    // V3: malha modelada no Blender (.glb). Até carregar (ou se falhar) fica a V2.1 feita no código. '#maos21' no endereço força a V2.1.
    this.versao = 'v21'; this.v3 = false; this.erroV3 = null;
    const forcar21 = typeof location !== 'undefined' && /maos21/.test(location.hash);
    this.carregando = forcar21 ? Promise.resolve(false) : this._carregarV3();
  }

  _montar() {
    const real = this.real, N = real ? 14 : 9, Nd = real ? 9 : 6; // V2.1: mais lados (formas redondas)
    const M = new Malha(), ossos = []; this.ossos = {};
    const osso = (nome) => { const b = new THREE.Bone(); b.name = nome; ossos.push(b); this.ossos[nome] = ossos.length - 1; return ossos.length - 1; };
    const m4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new V3(x, y, z), new Q4().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
    const elip = (o, c, r, cor, op = {}) => { // elipsoide (raios r) centrado em c, com giro opcional
      const n = op.n || N, an = Math.max(4, Math.round(n * 0.6)), perf = [];
      for (let i = 0; i <= an; i++) { const th = Math.PI * i / an; perf.push([Math.cos(th), i === 0 || i === an ? 0 : Math.sin(th)]); }
      const m = m4(c[0], c[1], c[2], op.rx || 0, op.ry || 0, op.rz || 0, r[0], r[1], r[2]);
      M.tubo(o, perf, { ...op, n, m, cor });
    };
    for (const lado of ['D', 'E']) {
      const esp = lado === 'E';
      // ombro: deltoide + começo da gola, tecido grafite com dobras (costura na crista)
      const iO = osso('ombro' + lado);
      elip(iO, [0, 0, 0], [0.056, 0.046, 0.054], (i, a) => { const crista = Math.abs(Math.cos(a)) < 0.1 && Math.sin(a) > 0; const dobra = 0.88 + 0.14 * Math.sin(i * 1.7 + a * 3); return crista ? COSTURA : TECIDO.map(v => v * dobra); }, { tec: 1, rz: -0.35, espelho: esp, n: real ? 16 : 11 });
      elip(iO, [-0.055, 0.01, 0.02], [0.06, 0.022, 0.04], TECIDO_ESC, { tec: 1, rz: 0.28, espelho: esp, n: real ? 10 : 6 });
      // braço: manga curta com dobras (raio ondulado + claro/escuro nas dobras) e bainha dobrada mais clara; pele saindo da manga
      const iB = osso('braco' + lado), dob = (i, a) => i >= 2 && i <= 5 ? 1 + 0.045 * Math.sin(a * 3 + i * 1.9) + 0.025 * Math.sin(a * 7 - i) : 1;
      M.tubo(iB, [[0.03, 0], [0.012, 0.045], [0, 0.052], [-0.035, 0.056], [-0.07, 0.058], [-0.1, 0.059], [-0.112, 0.062], [-0.124, 0.061], [-0.127, 0.053], [-0.122, 0.045]],
        { n: N + 2, rf: dob, cor: (i, a) => i >= 6 ? (i === 7 ? BAINHA : COSTURA) : TECIDO.map(v => v * (0.86 + 0.2 * Math.max(0, Math.sin(a * 3 + i * 1.9)))), tec: 1, espelho: esp });
      M.tubo(iB, [[-0.08, 0], [-0.09, 0.041], [-0.15, 0.039], [-0.172, 0.036], [-0.19, 0]], { n: N, cor: [1, 1, 1], pele: 1, espelho: esp });
      // antebraço: músculo perto do cotovelo (em cima/fora), afinando até o pulso achatado; osso do pulso (ulna) de leve
      const iA = osso('ante' + lado);
      const musc = (i, a) => 1 + (i >= 2 && i <= 5 ? 0.09 * Math.max(0, Math.cos(a - 1.0)) * Math.sin(Math.PI * (i - 1) / 5) : 0) + (i === 8 ? 0.07 * Math.max(0, Math.cos(a - 0.3)) : 0);
      M.tubo(iA, [[0.022, 0], [0.014, 0.031], [0, 0.037], [-0.035, 0.0405], [-0.07, 0.0395], [-0.11, 0.035], [-0.155, 0.03], [-0.195, 0.0255], [-0.222, 0.0228], [-0.24, 0.0222], [-0.252, 0.0205], [-0.26, 0]],
        { n: N + 1, ex: 1.12, ey: 0.84, rf: musc, cor: (i, a) => { const s = i <= 2 ? 0.94 : 1, d = Math.sin(a) > 0.2 ? 0.97 : 1.03; return [s * d, s * d * 0.995, s * d]; }, pele: 1, espelho: esp });
      if (esp) { // relógio no pulso esquerdo (pulseira, aro de metal, mostrador claro com marcas e ponteiros) — genérico, sem marca
        M.tubo(iA, [[-0.197, 0.0258], [-0.199, 0.0288], [-0.217, 0.0288], [-0.219, 0.0258]], { n: N + 1, ex: 1.14, ey: 0.88, cor: RELOGIO_PULSEIRA, bri: 0.3 });
        const caixa = (z0, z1, r, cor, cap, bri) => M.tubo(iA, cap ? [[z1, 0], [z1, r], [z0, r], [z0, 0]] : [[z1, r], [z0, r]], { n: real ? 16 : 10, cor, bri, m: m4(0, 0, -0.208, -Math.PI / 2, 0, 0) });
        caixa(0.0262, 0.0342, 0.0178, RELOGIO_ARO, true, 1.6);
        caixa(0.0343, 0.0345, 0.0148, RELOGIO_MOSTRADOR, true, 0.9);
        for (let h = 0; h < 4; h++) { const an = h * Math.PI / 2; M.caixa(iA, [0.0022, 0.0006, 0.0042], RELOGIO_MARCA, m4(Math.sin(an) * 0.0118, 0.0349, -0.208 - Math.cos(an) * 0.0118, 0, an, 0), 0.2); }
        M.caixa(iA, [0.0019, 0.0008, 0.0115], RELOGIO_PONTEIRO, m4(0.0016, 0.0352, -0.2125, 0, -0.35, 0), 0.2); // minutos
        M.caixa(iA, [0.0021, 0.0008, 0.0075], RELOGIO_PONTEIRO, m4(-0.0022, 0.0353, -0.2055, 0, 1.1, 0), 0.2); // horas
      }
      // mão: palma com volume (mais grossa no "calcanhar" e na base do polegar), dorso com tendões leves, nós dos dedos rosados
      const iM = osso('mao' + lado);
      const palmaR = (i, a) => { const baixo = Math.sin(a) < 0; return 1 + (baixo ? 0.18 * Math.max(0, -Math.sin(a)) * (i >= 2 && i <= 4 ? 1 : 0.4) : 0.05 * Math.sin(a * 8) * (i >= 3 && i <= 5 ? 1 : 0)); };
      M.tubo(iM, [[0.008, 0], [0.003, 0.0215], [-0.012, 0.03], [-0.032, 0.038], [-0.055, 0.0425], [-0.076, 0.0428], [-0.088, 0.039], [-0.096, 0.031], [-0.1, 0]],
        { n: N + 5, ex: 1, ey: 0.42, rf: palmaR, cor: (i, a) => Math.sin(a) < -0.3 ? PALMA : i >= 6 ? NO_DEDO.map((v, k) => (v + DORSO[k]) / 2) : DORSO, pele: 1, espelho: esp, m: m4(0, -0.004, 0) });
      M.tubo(iM, [[-0.012, 0], [-0.019, 0.0135], [-0.048, 0.013], [-0.058, 0]], { n: Nd + 1, cor: PALMA, pele: 1, espelho: esp, m: m4(-0.022, -0.012, 0, 0, 0.35, 0) }); // eminência do polegar
      DEDOS.forEach((d) => elip(iM, [d.b[0], d.b[1] + 0.0105, d.b[2] + 0.005], [d.r * 0.95, d.r * 0.62, d.r * 0.85], NO_DEDO, { pele: 1, espelho: esp, n: real ? 8 : 6 })); // nós dos dedos
      // dedos (2 segmentos): base com junta arredondada, cintura, dobra do meio (falange do meio) no 2º segmento, ponta redonda e unha
      const seg = (o, L, r, ponta) => {
        const perf = ponta
          ? [[r * 0.8, 0], [r * 0.55, r * 0.82], [0, r * 1.02], [-L * 0.22, r * 0.9], [-L * 0.42, r * 0.95], [-L * 0.55, r * 0.86], [-L * 0.85, r * 0.84], [-L, r * 0.78], [-L - r * 0.4, r * 0.6], [-L - r * 0.72, 0]]
          : [[r * 0.8, 0], [r * 0.5, r * 0.86], [0, r * 1.06], [-L * 0.3, r * 0.92], [-L * 0.7, r * 0.9], [-L, r * 0.98], [-L - r * 0.45, r * 0.8], [-L - r * 0.8, 0]];
        M.tubo(o, perf, { n: Nd, ey: 0.86, pele: 1, espelho: esp,
          cor: (i, a) => { const lado = Math.abs(Math.cos(a)), base = !ponta && i <= 2 ? 1 - (1 - VAO) * lado * lado : 1, cima = Math.sin(a) > 0.3;
            const dobra = (ponta && (i === 4 || i === 5)) || (!ponta && i === 5) ? (cima ? NO_DEDO : [0.88, 0.84, 0.84]) : (Math.sin(a) < -0.3 ? PALMA : [1, 1, 1]);
            const pon = ponta && i >= 8 ? [1.04, 0.95, 0.94] : [1, 1, 1]; return dobra.map((v, k) => v * base * pon[k]); } });
        if (ponta) M.tubo(o, [[-L * 0.58, 0], [-L * 0.62, r * 0.55], [-L - r * 0.38, r * 0.62], [-L - r * 0.62, 0]], { n: real ? 8 : 5, ex: 1.02, ey: 0.3,
          cor: (i) => i >= 2 ? UNHA_PONTA : UNHA, pele: 1, bri: 1.4, espelho: esp, m: m4(0, r * 0.74, 0) });
      };
      DEDOS.forEach((d, k) => { seg(osso(`d${k}a${lado}`), d.L[0], d.r, false); seg(osso(`d${k}b${lado}`), d.L[1], d.r * 0.9, true); });
      seg(osso('pa' + lado), POLEGAR.L[0], POLEGAR.r[0], false); seg(osso('pb' + lado), POLEGAR.L[1], POLEGAR.r[1], true);
      // faixa do curativo (só a mão esquerda é enfaixada)
      if (esp) { const iF = osso('faixa');
        const W = C(0xe6e1d6), W2 = C(0xcfc8ba);
        M.tubo(iF, [[0.012, 0.0285], [0.0, 0.0305], [-0.03, 0.0465], [-0.062, 0.0485], [-0.074, 0.0465]], { n: N + 4, ex: 1, ey: 0.47, cor: (i, a) => (i + Math.round(a * 2)) % 2 ? W : W2, espelho: true, m: m4(0, -0.004, 0) }); }
    }
    // itens (osso próprio cada; origem = ponto de pega)
    this.itemOsso = {};
    const io = (nome) => { const i = osso('item_' + nome); this.itemOsso[nome] = i; return i; };
    { const i = io('maca'); elip(i, [0, 0, 0], [0.032, 0.03, 0.032], (k, a) => a > 2.2 && a < 3.4 ? C(0xd0a020) : C(0xb3201a), { rx: Math.PI / 2 });
      M.tubo(i, [[0, 0.0025], [-0.018, 0.002]], { n: 4, cor: C(0x4a3018), m: m4(0, 0.025, 0, Math.PI / 2, 0, 0.2) }); }
    { const i = io('banana'), per = []; const n = 9; for (let k = 0; k <= n; k++) { const u = k / n, z = 0.095 - 0.19 * u, r = k === 0 || k === n ? 0 : 0.017 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.002; per.push([z, r, 0, 0.035 * (1 - Math.pow(2 * u - 1, 2))]); }
      M.tubo(i, per, { n: real ? 7 : 5, cor: (k) => k <= 1 || k >= n - 1 ? C(0x5a4010) : C(0xe0b828) }); }
    { const i = io('lata'); M.tubo(i, [[0.05, 0], [0.05, 0.031], [0.046, 0.033], [-0.046, 0.033], [-0.05, 0.031], [-0.05, 0]], { n: N, cor: (k) => k === 0 || k >= 4 || k === 1 ? C(0xa8acb0) : C(0xa8381e), m: m4(0, 0, 0, -Math.PI / 2, 0, 0) }); }
    { const i = io('agua'); M.tubo(i, [[0.09, 0], [0.09, 0.03], [-0.06, 0.03], [-0.085, 0.013], [-0.105, 0.012], [-0.106, 0.014], [-0.125, 0.014], [-0.125, 0]], { n: N, cor: (k) => k >= 5 ? C(0x2050a0) : C(0x9ccbe0), m: m4(0, -0.01, 0, Math.PI / 2, 0, 0) }); }
    { const i = io('bandagem'); M.tubo(i, [[0.026, 0], [0.026, 0.028], [-0.026, 0.028], [-0.026, 0]], { n: N, cor: (k) => k === 1 || k === 2 ? C(0xe8e4d8) : C(0xc8c0b0), m: m4(0, 0, 0, 0, Math.PI / 2, 0) }); }
    { const i = io('carregador'); M.caixa(i, [0.022, 0.085, 0.032], C(0x2a2a2c)); M.caixa(i, [0.016, 0.01, 0.024], C(0xc9a227), m4(0, 0.047, 0)); }
    { const i = io('dinamite'); M.tubo(i, [[0.09, 0], [0.09, 0.019], [-0.09, 0.019], [-0.09, 0]], { n: real ? 10 : 6, cor: C(0xc42a1a), m: m4(0, 0, 0, 0, Math.PI / 2, 0) });
      M.tubo(i, [[0, 0.0022], [-0.035, 0.0018]], { n: 4, cor: C(0xd8c890), m: m4(0.09, 0, 0, 0, -Math.PI / 2 + 0.4, 0) }); }
    { const i = io('caixa'); this.caixaV0 = M.nv; M.caixa(i, [1, 1, 1], [1, 1, 1]); this.caixaV1 = M.nv; }

    const g = this.geo = M.geometria();
    this.peleMul = Float32Array.from(M.peleMul); this.corBase = Float32Array.from(M.cor);
    this.ossosList = ossos;
    for (const b of ossos) this.raiz.add(b);
    // V2.1: Leve = Phong (brilho leve na pele/unha, barato), Médio/Alto = PBR. Tom da pele com variação sutil feita no shader (ruído na posição
    // do vértice no osso = "textura" procedural sem arquivo): manchas leves, poros, mais vermelho nas bordas (luz atravessando a pele).
    const mat = this.real ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0 })
      : new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 22, specular: 0x2a2826 });
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTec; attribute float aBri; attribute float aPele; varying float vTec; varying float vBri; varying float vPele; varying vec3 vLoc;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTec = aTec; vBri = aBri; vPele = aPele; vLoc = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vTec; varying float vBri; varying float vPele; varying vec3 vLoc;
float pzH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float pzN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pzH(i), pzH(i + vec3(1,0,0)), f.x), mix(pzH(i + vec3(0,1,0)), pzH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pzH(i + vec3(0,0,1)), pzH(i + vec3(1,0,1)), f.x), mix(pzH(i + vec3(0,1,1)), pzH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
  if (vPele > 0.5) { // pele: manchas largas (tom), poros finos, um pouco menos saturada
    float nl = pzN(vLoc * 38.0), nm = pzN(vLoc * 130.0 + 7.0), nf = pzN(vLoc * 480.0);
    diffuseColor.rgb *= 1.0 + 0.13 * (nl - 0.5) + 0.07 * (nm - 0.5) + 0.06 * (nf - 0.5);
    diffuseColor.rgb *= vec3(1.0 + 0.05 * (nm - 0.5), 1.0, 1.0 - 0.04 * (nl - 0.5)); // manchas mais rosadas / mais amareladas
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(1.06, 0.97, 0.95), 0.2); // menos laranja chapado (o tom escolhido continua o mesmo)
  } else if (vTec > 0.5) diffuseColor.rgb *= 0.9 + 0.2 * pzN(vLoc * 900.0); // trama do tecido`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directSpecular *= vBri; reflectedLight.indirectSpecular *= vBri;')
        .replace('#include <opaque_fragment>', `
  float frM = abs(dot(normalize(normal), normalize(vViewPosition)));
  outgoingLight *= 1.0 + vTec * 1.8 * pow(1.0 - frM, 2.0);   // tecido: brilho na borda, separa a roupa do fundo
  outgoingLight += vTec * diffuseColor.rgb * 0.22 * pow(1.0 - frM, 1.5); // e um pouco de luz própria na borda (lê à noite)
  outgoingLight *= mix(1.0, 0.82 + 0.18 * frM, vPele);      // pele: borda um pouco mais escura (volume)
  outgoingLight.r *= 1.0 + vPele * 0.1 * pow(1.0 - frM, 2.0); // e mais quente na borda (luz atravessando)
  #include <opaque_fragment>`);
    };
    { const ob = mat.onBeforeCompile, uS = this.uSang || (this.uSang = { value: 0 }); mat.onBeforeCompile = (sh) => { ob(sh); sangueShader(sh, uS); }; } // parkour-v1
    mat.customProgramCacheKey = () => 'pz_maos21_' + (this.real ? 1 : 0);
    this.mat = mat;
    const mesh = this.mesh = new THREE.SkinnedMesh(g, mat);
    mesh.name = 'bracos'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    const sk = new THREE.Skeleton(ossos, ossos.map(() => new M4()));
    mesh.bind(sk, new M4());
    this.raiz.add(mesh);
    this.tri = g.index.count / 3;
    this._marcaSangue(g); // parkour-v1
    this.setPele(this.pele);
    for (const n of ITENS) this.ossosList[this.itemOsso[n]].scale.setScalar(0);
    this.ossosList[this.ossos.faixa].scale.setScalar(0);
  }

  // ---------------------------------------------------------------- V3: malha do Blender (.glb)
  // O artifact do claude.ai não serve .glb (igual aos marcos, §10d): o modelo vai como GLB em base64 (.glb.txt) e as texturas como
  // _cor.jpg/_cor1.jpg ao lado (tools/pub/glb_para_artifact.py game/models/maos). O .glb original fica no repositório como fonte.
  _carregarV3() {
    const url = `models/maos/maos_v3_${this.real ? 'alto' : 'leve'}.glb.txt`;
    return new Promise((ok) => {
      const falha = (e) => { this.erroV3 = String(e && e.message || e); console.warn('maos V3: .glb.txt não carregou, fica a V2.1:', this.erroV3); ok(false); };
      fetch(url).then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return r.text(); }).then((t) => {
        const s = atob(t.trim()), u = new Uint8Array(s.length);
        for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
        new GLTFLoader().parse(u.buffer, 'models/maos/', (gltf) => { try { this._montarV3(gltf); ok(true); } catch (e) { falha(e); } }, falha);
      }).catch(falha);
    });
  }

  _montarV3(gltf) {
    let sm = null, ex = null;
    gltf.scene.traverse((o) => { if (o.isSkinnedMesh && !sm) sm = o; if (o.userData && o.userData.maos3 && !ex) ex = JSON.parse(o.userData.maos3); });
    if (!sm || !ex) throw new Error('glb sem SkinnedMesh ou sem dados maos3');
    const real = this.real, N = real ? 14 : 9;
    // ossos (mesma ordem para os dois lados) + faixa + itens
    const nomes = [];
    for (const L of ['D', 'E']) {
      nomes.push('ombro' + L, 'braco' + L, 'ante' + L, 'mao' + L);
      for (let k = 0; k < 4; k++) for (const s of 'abc') nomes.push(`d${k}${s}${L}`);
      for (const s of 'abc') nomes.push(`p${s}${L}`);
    }
    nomes.push('faixa'); for (const n of ITENS) nomes.push('item_' + n);
    const idx = {}; nomes.forEach((n, i) => { idx[n] = i; });
    // frames de bind (convenção do jogo); esquerda = espelho em X (Mx·F·Mx, rotação própria)
    const Mx = new M4().makeScale(-1, 1, 1), B = {};
    for (const n in ex.frames) { const f = ex.frames[n]; const m = new M4().set(...f[0], ...f[1], ...f[2], ...f[3]); B[n] = m; B[n.replace(/D$/, 'E')] = Mx.clone().multiply(m).multiply(Mx); }
    const Bm = nomes.map(n => B[n] || new M4());
    // relativos pai → filho (dedos e polegar) para a pose por FK
    this.rel3 = {};
    for (const L of ['D', 'E']) for (let k = 0; k < 5; k++) {
      const cad = k < 4 ? ['a', 'b', 'c'].map(s => `d${k}${s}${L}`) : ['a', 'b', 'c'].map(s => `p${s}${L}`);
      let pai = 'mao' + L;
      for (const n of cad) { this.rel3[n] = B[pai].clone().invert().multiply(B[n]); pai = n; }
    }
    this.L_ANTE3 = ex.L_ANTE; this.L_BRACO3 = ex.L_BRACO;
    // ---- peças feitas no código (manga, ombro, relógio, faixa, itens) no espaço do osso; depois levadas ao espaço do modelo pelo frame
    const M = new Malha();
    const m4 = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) => new M4().compose(new V3(x, y, z), new Q4().setFromEuler(new THREE.Euler(rx, ry, rz)), new V3(sx, sy, sz));
    const elip = (o, c, r, cor, op = {}) => {
      const n = op.n || N, an = Math.max(4, Math.round(n * 0.6)), perf = [];
      for (let i = 0; i <= an; i++) { const th = Math.PI * i / an; perf.push([Math.cos(th), i === 0 || i === an ? 0 : Math.sin(th)]); }
      M.tubo(o, perf, { ...op, n, m: m4(c[0], c[1], c[2], op.rx || 0, op.ry || 0, op.rz || 0, r[0], r[1], r[2]), cor });
    };
    const La = ex.L_ANTE;
    for (const lado of ['D', 'E']) {
      const esp = lado === 'E';
      const iO = idx['ombro' + lado];
      elip(iO, [0, 0, 0], [0.056, 0.046, 0.054], (i, a) => { const crista = Math.abs(Math.cos(a)) < 0.1 && Math.sin(a) > 0; const dobra = 0.88 + 0.14 * Math.sin(i * 1.7 + a * 3); return crista ? COSTURA : TECIDO.map(v => v * dobra); }, { tec: 1, rz: -0.35, espelho: esp, n: real ? 16 : 11 });
      elip(iO, [-0.055, 0.01, 0.02], [0.06, 0.022, 0.04], TECIDO_ESC, { tec: 1, rz: 0.28, espelho: esp, n: real ? 10 : 6 });
      const iB = idx['braco' + lado], dob = (i, a) => i >= 2 && i <= 5 ? 1 + 0.045 * Math.sin(a * 3 + i * 1.9) + 0.025 * Math.sin(a * 7 - i) : 1;
      M.tubo(iB, [[0.03, 0], [0.012, 0.045], [0, 0.052], [-0.035, 0.056], [-0.07, 0.058], [-0.1, 0.059], [-0.112, 0.062], [-0.124, 0.061], [-0.127, 0.053], [-0.122, 0.045]],
        { n: N + 2, rf: dob, cor: (i, a) => i >= 6 ? (i === 7 ? BAINHA : COSTURA) : TECIDO.map(v => v * (0.86 + 0.2 * Math.max(0, Math.sin(a * 3 + i * 1.9)))), tec: 1, espelho: esp });
      if (esp) { // relógio no pulso esquerdo, ajustado à seção real do pulso da malha (frame do antebraço; esquerda = x espelhado)
        const iA = idx.anteE, an = (d) => { const R = ex.relogio; let a = R[0]; for (const r of R) if (Math.abs(r[0] - d) < Math.abs(a[0] - d)) a = r; return a; };
        const r1 = an(0.026), r2 = an(0.042), rm = an(0.034), fol = 0.0026;
        M.tubo(iA, [[-(La - 0.024), 0, -r1[1], r1[2]], [-(La - 0.026), 1, -r1[1], r1[2], r1[3] + fol, r1[4] + fol], [-(La - 0.044), 1, -r2[1], r2[2], r2[3] + fol, r2[4] + fol], [-(La - 0.046), 0, -r2[1], r2[2]]],
          { n: real ? 20 : 12, cor: RELOGIO_PULSEIRA, bri: 0.3, rf: (i, a) => i === 0 || i === 3 ? 0 : Math.pow(Math.pow(Math.abs(Math.cos(a)), 3) + Math.pow(Math.abs(Math.sin(a)), 3), -1 / 3) }); // superelipse: o pulso é quase retangular
        const yF = rm[2] + rm[4] + fol, zF = -(La - 0.034), xF = -rm[1];
        const caixa = (z0, z1, r, cor, cap, bri) => M.tubo(iA, cap ? [[z1, 0], [z1, r], [z0, r], [z0, 0]] : [[z1, r], [z0, r]], { n: real ? 16 : 10, cor, bri, m: m4(xF, yF - 0.0262, zF, -Math.PI / 2, 0, 0) });
        caixa(0.0262 - 0.002, 0.0342, 0.0165, RELOGIO_ARO, true, 1.6);
        caixa(0.0343, 0.0345, 0.0137, RELOGIO_MOSTRADOR, true, 0.9);
        const yM = yF + 0.0083;
        for (let h = 0; h < 4; h++) { const a = h * Math.PI / 2; M.caixa(iA, [0.002, 0.0006, 0.0038], RELOGIO_MARCA, m4(xF + Math.sin(a) * 0.011, yM + 0.0004, zF - Math.cos(a) * 0.011, 0, a, 0), 0.2); }
        M.caixa(iA, [0.0018, 0.0008, 0.0106], RELOGIO_PONTEIRO, m4(xF + 0.0015, yM + 0.0007, zF - 0.0045, 0, -0.35, 0), 0.2);
        M.caixa(iA, [0.002, 0.0008, 0.007], RELOGIO_PONTEIRO, m4(xF - 0.002, yM + 0.0008, zF + 0.0025, 0, 1.1, 0), 0.2);
        // faixa do curativo: seções reais da palma (sem o polegar), um pouco por fora
        const W = C(0xe6e1d6), W2 = C(0xcfc8ba), f2 = 0.0032, Pa = ex.palma;
        M.tubo(idx.faixa, Pa.map(([z, cx, cy, rx, ry]) => [z, 1, cx, cy, rx + f2, ry + f2]), { n: N + 4, cor: (i, a) => (i + Math.round(a * 2)) % 2 ? W : W2, espelho: true });
      }
    }
    const itemIdx = {}; for (const n of ITENS) itemIdx[n] = idx['item_' + n];
    { const i = itemIdx.maca; elip(i, [0, 0, 0], [0.032, 0.03, 0.032], (k, a) => a > 2.2 && a < 3.4 ? C(0xd0a020) : C(0xb3201a), { rx: Math.PI / 2 });
      M.tubo(i, [[0, 0.0025], [-0.018, 0.002]], { n: 4, cor: C(0x4a3018), m: m4(0, 0.025, 0, Math.PI / 2, 0, 0.2) }); }
    { const i = itemIdx.banana, per = []; const n = 9; for (let k = 0; k <= n; k++) { const u = k / n, z = 0.095 - 0.19 * u, r = k === 0 || k === n ? 0 : 0.017 * Math.sin(Math.PI * Math.min(1, u * 1.15)) + 0.002; per.push([z, r, 0, 0.035 * (1 - Math.pow(2 * u - 1, 2))]); }
      M.tubo(i, per, { n: real ? 7 : 5, cor: (k) => k <= 1 || k >= n - 1 ? C(0x5a4010) : C(0xe0b828) }); }
    M.tubo(itemIdx.lata, [[0.05, 0], [0.05, 0.031], [0.046, 0.033], [-0.046, 0.033], [-0.05, 0.031], [-0.05, 0]], { n: N, cor: (k) => k === 0 || k >= 4 || k === 1 ? C(0xa8acb0) : C(0xa8381e), m: m4(0, 0, 0, -Math.PI / 2, 0, 0) });
    M.tubo(itemIdx.agua, [[0.09, 0], [0.09, 0.03], [-0.06, 0.03], [-0.085, 0.013], [-0.105, 0.012], [-0.106, 0.014], [-0.125, 0.014], [-0.125, 0]], { n: N, cor: (k) => k >= 5 ? C(0x2050a0) : C(0x9ccbe0), m: m4(0, -0.01, 0, Math.PI / 2, 0, 0) });
    M.tubo(itemIdx.bandagem, [[0.026, 0], [0.026, 0.028], [-0.026, 0.028], [-0.026, 0]], { n: N, cor: (k) => k === 1 || k === 2 ? C(0xe8e4d8) : C(0xc8c0b0), m: m4(0, 0, 0, 0, Math.PI / 2, 0) });
    { const i = itemIdx.carregador; M.caixa(i, [0.022, 0.085, 0.032], C(0x2a2a2c)); M.caixa(i, [0.016, 0.01, 0.024], C(0xc9a227), m4(0, 0.047, 0)); }
    { const i = itemIdx.dinamite; M.tubo(i, [[0.09, 0], [0.09, 0.019], [-0.09, 0.019], [-0.09, 0]], { n: real ? 10 : 6, cor: C(0xc42a1a), m: m4(0, 0, 0, 0, Math.PI / 2, 0) });
      M.tubo(i, [[0, 0.0022], [-0.035, 0.0018]], { n: 4, cor: C(0xd8c890), m: m4(0.09, 0, 0, 0, -Math.PI / 2 + 0.4, 0) }); }
    const caixaV0 = M.nv; M.caixa(itemIdx.caixa, [1, 1, 1], [1, 1, 1]); const caixaV1 = M.nv;
    // normais das peças do código (no espaço do osso)
    const g0 = new THREE.BufferGeometry(); g0.setAttribute('position', new THREE.Float32BufferAttribute(M.pos, 3)); g0.setIndex(M.idx); g0.computeVertexNormals();
    const nP = g0.attributes.normal.array; g0.dispose();
    // ---- junta: peças do código + braço direito do .glb + braço esquerdo espelhado
    const sg = sm.geometry, pA = sg.attributes.position, nA = sg.attributes.normal, uA = sg.attributes.uv, jA = sg.attributes.skinIndex, wA = sg.attributes.skinWeight;
    const iA = sg.index, np = M.nv, na = pA.count, nt = np + 2 * na;
    const pos = new Float32Array(nt * 3), nor = new Float32Array(nt * 3), uv = new Float32Array(nt * 2), col = new Float32Array(nt * 3);
    const tec = new Float32Array(nt), bri = new Float32Array(nt), pel = new Float32Array(nt), si = new Uint16Array(nt * 4), sw = new Float32Array(nt * 4);
    const v = new V3(), nn = new V3(), uvN = ex.uvNeutro || [0.5, 0.985];
    for (let i = 0; i < np; i++) {
      const b = M.osso[i], m = Bm[b];
      v.fromArray(M.pos, i * 3).applyMatrix4(m).toArray(pos, i * 3); nn.fromArray(nP, i * 3).transformDirection(m).toArray(nor, i * 3);
      uv[i * 2] = uvN[0]; uv[i * 2 + 1] = uvN[1]; col[i * 3] = M.cor[i * 3]; col[i * 3 + 1] = M.cor[i * 3 + 1]; col[i * 3 + 2] = M.cor[i * 3 + 2];
      tec[i] = M.tec[i]; bri[i] = M.bri[i]; pel[i] = M.peleMul[i]; si[i * 4] = b; sw[i * 4] = 1;
    }
    sm.updateMatrixWorld(true); const bm = sm.bindMatrix || sm.matrixWorld;
    const jD = sm.skeleton.bones.map(b => { const k = idx[b.name]; if (k === undefined) throw new Error('osso desconhecido no glb: ' + b.name); return k; });
    const jE = sm.skeleton.bones.map(b => idx[b.name.replace(/D$/, 'E')]);
    for (let lado = 0; lado < 2; lado++) {
      const o = np + lado * na, sx = lado ? -1 : 1, jm = lado ? jE : jD;
      for (let i = 0; i < na; i++) {
        const k = o + i;
        v.fromBufferAttribute(pA, i).applyMatrix4(bm); pos[k * 3] = v.x * sx; pos[k * 3 + 1] = v.y; pos[k * 3 + 2] = v.z;
        nn.fromBufferAttribute(nA, i).transformDirection(bm); nor[k * 3] = nn.x * sx; nor[k * 3 + 1] = nn.y; nor[k * 3 + 2] = nn.z;
        uv[k * 2] = uA.getX(i); uv[k * 2 + 1] = uA.getY(i); col[k * 3] = col[k * 3 + 1] = col[k * 3 + 2] = 1; bri[k] = 0.45; pel[k] = 1;
        for (let c = 0; c < 4; c++) { si[k * 4 + c] = jm[jA.getComponent(i, c)]; sw[k * 4 + c] = wA.getComponent(i, c); }
      }
    }
    const nIdx = M.idx.length + 2 * iA.count, ind = nt > 65535 ? new Uint32Array(nIdx) : new Uint16Array(nIdx);
    ind.set(M.idx);
    for (let t = 0; t < iA.count; t += 3) { const a = iA.getX(t), b = iA.getX(t + 1), c = iA.getX(t + 2), o = M.idx.length;
      ind[o + t] = a + np; ind[o + t + 1] = b + np; ind[o + t + 2] = c + np;
      const o2 = o + iA.count; ind[o2 + t] = a + np + na; ind[o2 + t + 1] = c + np + na; ind[o2 + t + 2] = b + np + na; } // espelho: inverte a volta
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('aTec', new THREE.BufferAttribute(tec, 1)); g.setAttribute('aBri', new THREE.BufferAttribute(bri, 1)); g.setAttribute('aPele', new THREE.BufferAttribute(pel, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
    g.setIndex(new THREE.BufferAttribute(ind, 1));
    // ---- material: 1 só (cor = tom × cor da pele por vértice; normal assada da escultura)
    const gm = sm.material, mapa = gm.map, nmap = gm.normalMap;
    if (mapa) { mapa.colorSpace = THREE.NoColorSpace; mapa.anisotropy = real ? 4 : 1; }
    const base = { vertexColors: true, map: mapa || null, normalMap: nmap || null, normalScale: gm.normalScale ? gm.normalScale.clone().multiplyScalar(1.2) : new THREE.Vector2(1.2, -1.2) }; // o GLTFLoader já inverte y (tangente por derivada)
    const mat = real ? new THREE.MeshStandardMaterial({ ...base, roughness: 0.52, metalness: 0 }) : new THREE.MeshPhongMaterial({ ...base, shininess: 20, specular: 0x262422 });
    const tomEsc = (ex.tomEsc || 2).toFixed(2);
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aTec; attribute float aBri; attribute float aPele; varying float vTec; varying float vBri; varying float vPele; varying vec3 vLoc;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTec = aTec; vBri = aBri; vPele = aPele; vLoc = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying float vTec; varying float vBri; varying float vPele; varying vec3 vLoc;
float pzH(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
float pzN(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(pzH(i), pzH(i + vec3(1,0,0)), f.x), mix(pzH(i + vec3(0,1,0)), pzH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(pzH(i + vec3(0,0,1)), pzH(i + vec3(1,0,1)), f.x), mix(pzH(i + vec3(0,1,1)), pzH(i + vec3(1,1,1)), f.x), f.y), f.z); }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= ' + tomEsc + '; // mapa de TOM (128 = neutro)')
        .replace('#include <color_fragment>', `#include <color_fragment>
  if (vPele > 0.5) { // pele: um pouco menos saturada (sai do laranja chapado; o tom escolhido continua o mesmo)
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(lum) * vec3(1.08, 0.96, 0.92), 0.3);
  } else if (vTec > 0.5) diffuseColor.rgb *= 0.9 + 0.2 * pzN(vLoc * 900.0); // trama do tecido`)
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n  reflectedLight.directSpecular *= vBri; reflectedLight.indirectSpecular *= vBri;')
        .replace('#include <opaque_fragment>', `
  float frM = abs(dot(normalize(normal), normalize(vViewPosition)));
  outgoingLight *= 1.0 + vTec * 1.8 * pow(1.0 - frM, 2.0);
  outgoingLight += vTec * diffuseColor.rgb * 0.22 * pow(1.0 - frM, 1.5);
  outgoingLight *= mix(1.0, 0.86 + 0.14 * frM, vPele);
  outgoingLight.r *= 1.0 + vPele * 0.12 * pow(1.0 - frM, 2.0); // borda mais quente (luz atravessando a pele)
  outgoingLight += vPele * diffuseColor.rgb * 0.03; // V3.1: piso de luz na pele (à noite fica escura, mas com forma)
  #include <opaque_fragment>`);
    };
    { const ob = mat.onBeforeCompile, uS = this.uSang || (this.uSang = { value: 0 }); mat.onBeforeCompile = (sh) => { ob(sh); sangueShader(sh, uS); }; } // parkour-v1
    mat.customProgramCacheKey = () => 'pz_maos3_' + (real ? 1 : 0);
    // ---- troca a malha (a V2.1 sai) e os ossos
    const ossos = nomes.map(n => { const b = new THREE.Bone(); b.name = n; return b; });
    const mesh = new THREE.SkinnedMesh(g, mat);
    mesh.name = 'bracos'; mesh.frustumCulled = false; mesh.castShadow = false; mesh.receiveShadow = false;
    mesh.bind(new THREE.Skeleton(ossos, Bm.map(m => m.clone().invert())), new M4());
    const velho = this.mesh, vossos = this.ossosList;
    // copia a pose atual dos ossos de mesmo nome (sem pulo no quadro da troca)
    for (const b of ossos) { const o = vossos[this.ossos[b.name]]; if (o) { b.position.copy(o.position); b.quaternion.copy(o.quaternion); b.scale.copy(o.scale); } }
    this.raiz.remove(velho); for (const b of vossos) this.raiz.remove(b);
    for (const b of ossos) this.raiz.add(b); this.raiz.add(mesh);
    mesh.visible = velho.visible;
    velho.geometry.dispose(); velho.material.dispose(); velho.skeleton.dispose();
    this.mesh = mesh; this.geo = g; this.mat = mat; this.ossosList = ossos; this.ossos = idx; this.itemOsso = itemIdx;
    this.caixaV0 = caixaV0; this.caixaV1 = caixaV1; this.peleMul = pel.slice(); this.corBase = col.slice();
    this._marcaSangue(g); // parkour-v1
    this.tri = ind.length / 3; this.v3 = true; this.versao = 'v3'; POSES_ATIVAS = POSES3;
    // V3.1: poses de segurar do Blender (rotação local por osso + H do objeto na mão + K da mão de apoio)
    this.poseQ = false; this.H3 = {}; this.K3 = null;
    if (ex.poses && ex.poses.poses) {
      const tab = {}, ordem = ex.poses.ordem, esperado = [0, 1, 2, 3].flatMap(k => 'abc'.split('').map(s => `d${k}${s}D`)).concat(['paD', 'pbD', 'pcD']);
      if (ordem.join() !== esperado.join()) throw new Error('poses do glb com ordem de ossos diferente');
      for (const n in ex.poses.poses) { const P = ex.poses.poses[n]; tab[n] = { q: Float32Array.from(P.q) };
        if (P.H) this.H3[n] = new M4().fromArray(P.H); if (P.K) this.K3 = new M4().fromArray(P.K); }
      // armas-v2.1: + poses das armas de fogo (gat_<arma>, apo_<arma>, pen_<arma>, bala, puxa), mesma convenção
      this.K3p = {};
      for (const n in PEGADA.poses) { const P = PEGADA.poses[n]; tab[n] = { q: Float32Array.from(P.q) };
        if (P.H) this.H3[n] = new M4().fromArray(P.H); if (P.K) this.K3p[n] = new M4().fromArray(P.K); }
      POSES_ATIVAS = tab; this.poseQ = true; this.versao = 'v3.1';
    }
    this.setPele(this.pele);
    for (const n of ITENS) ossos[itemIdx[n]].scale.setScalar(0);
    ossos[idx.faixa].scale.setScalar(0);
    for (const n of ['d0c', 'd1c', 'd2c', 'd3c', 'pc']) for (const L of 'DE') ossos[idx[n + L]].scale.setScalar(1);
    this._fk = this._fk || { W: new M4(), A: new M4(), R: new M4(), Rx: new M4(), s: new V3(1, 1, 1) };
  }

  // maos-v23 (correção do usuário: "o cotovelo pode aparecer; o problema é dobrar além do que um braço real dobra"). Com ombro e pulso
  // fixos o cotovelo pode estar em qualquer ponto de um círculo (centro C no eixo ombro→pulso, raio h). Cada ponto dá um braço, um antebraço
  // (que leva o giro da mão: o rig não torce no pulso) e um pulso. Escolhe o ângulo que deixa o braço dentro dos LIMITES ANATÔMICOS (ANAT):
  // giro do antebraço (pronação/supinação a partir do neutro, polegar para cima), flexão/extensão e desvio do pulso, cotovelo sem cruzar a
  // linha do nariz; entre os possíveis, o mais perto do preferido (`pole`: fora/baixo + puxão do pulso da v2.2) e do quadro anterior (sem
  // saltos). 48 amostras + refino. Espaço da raiz das mãos (= câmera). Mão: dedos −z, palma −y, polegar −x (D) / +x (E, espelho).
  // geometria do braço para uma âncora de ombro S e um pulso W: direção, centro/raio do círculo do cotovelo e o pole preferido (v2.2)
  _geoBraco(L, S, W, q, G) {
    const sgn = L === 'D' ? 1 : -1, d = G.dir.subVectors(W, S); let dist = d.length(); d.divideScalar(Math.max(1e-5, dist));
    let L1 = this.L_BRACO3, L2 = this.L_ANTE3; const max = (L1 + L2) * 0.999;
    let esc = 1; if (dist > max) { esc = dist / max; L1 *= esc; L2 *= esc; }
    dist = Math.max(Math.abs(L1 - L2) + 1e-3, dist);
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pole = G.pole.set(sgn * 0.9, -1, 0.25); pole.addScaledVector(d, -pole.dot(d)).normalize();
    // armas-v2.2: o cotovelo vai para o ponto do círculo possível mais perto de onde o antebraço continua a mão (pulso sem dobrar de lado)
    const kp = POLO_PULSO[L];
    if (kp > 0) { const v = G.v.set(0, 0, 1).applyQuaternion(q).multiplyScalar(L2).add(W).sub(S).addScaledVector(d, -a);
      v.addScaledVector(d, -v.dot(d)); if (v.lengthSq() > 1e-8) { v.normalize(); pole.multiplyScalar(1 - kp).addScaledVector(v, kp); pole.addScaledVector(d, -pole.dot(d)).normalize(); } }
    G.a = a; G.h = h; G.esc = esc; return G;
  }
  // âncora do ombro (maos-v23): braço esticado demais → acompanha a mão até o braço ficar ≤ 95 % esticado; mão perto demais do ombro
  // (o cotovelo dobraria além de ANAT.flex) → recua na linha mão→ombro. `off` = deslocamento extra (ombro/escápula: para trás, para baixo,
  // para fora — o ombro de verdade se move alguns centímetros). Só a âncora interna do IK: as pontas dos ombros (criaPontas) não mudam.
  _ancora(S0, W, off, out) {
    out.copy(S0); if (off) out.add(off); if (!ANATOMIA) return out;
    const dd = this._tmpAn || (this._tmpAn = new V3()); dd.subVectors(W, out); const n = dd.length();
    const L1 = this.L_BRACO3, L2 = this.L_ANTE3, alc = (L1 + L2) * 0.95, dmin = Math.sqrt(L1 * L1 + L2 * L2 - 2 * L1 * L2 * Math.cos((180 - ANAT.flex) * Math.PI / 180));
    if (n > alc) out.copy(W).addScaledVector(dd, -alc / n); else if (n < dmin && n > 1e-5) out.copy(W).addScaledVector(dd, -dmin / n);
    return out;
  }
  // custo anatômico do melhor cotovelo no círculo (ver comentário acima); grava em G.pole o pole escolhido. `suave` = peso do quadro anterior
  _poloAnatomico(L, S, W, q, G, suave = 1, nAm = 48) {
    const dir = G.dir, a = G.a, h = G.h, pole = G.pole;
    if (h < 1e-4) return 0;
    const sgn = L === 'D' ? 1 : -1, R = this._an || (this._an = { u: new V3(), w: new V3(), c: new V3(), e: new V3(), dU: new V3(), dF: new V3(), f: new V3(), pf: new V3(), rd: new V3(), x: new V3(),
      dH: new V3(), pal: new V3(), pol: new V3(), p: new V3(), ant: {} });
    // frame da mão pela GEOMETRIA do bind (igual ao teste): dedos = pulso → base do médio; palma = normal (indicador, mínimo); polegar = mínimo → indicador
    const HL = this._hl || (this._hl = {}), hl = HL[L] || (HL[L] = (() => { const pos = (n) => new V3().setFromMatrixPosition(this.rel3[n + L]);
      const v0 = pos('d0a'), v3 = pos('d3a'); return { dH: pos('d1a').normalize(), pal: new V3().crossVectors(v0, v3).multiplyScalar(sgn).normalize(), pol: v0.clone().sub(v3).normalize() }; })());
    R.dH.copy(hl.dH).applyQuaternion(q); R.pal.copy(hl.pal).applyQuaternion(q); R.pol.copy(hl.pol).applyQuaternion(q);
    const u = R.u.copy(pole), w = R.w.crossVectors(dir, u).normalize(), C = R.c.copy(S).addScaledVector(dir, a), ant = R.ant[L], G2 = 180 / Math.PI;
    const ex = (v, lim) => Math.max(0, v - lim);
    const info = (f) => {
      const cs = Math.cos(f), sn = Math.sin(f), E = R.e.copy(C).addScaledVector(u, h * cs).addScaledVector(w, h * sn);
      const dU = R.dU.subVectors(E, S).normalize(), dF = R.dF.subVectors(W, E).normalize();
      const pf = R.pf.copy(R.pal).addScaledVector(dF, -R.pal.dot(dF)); if (pf.lengthSq() < 1e-8) pf.copy(R.pol).cross(dF); pf.normalize();
      const fs = R.f.copy(dU).negate().addScaledVector(dF, dU.dot(dF)); let pr = 0;
      if (fs.lengthSq() > 1e-6) { fs.normalize(); const ax = R.x.copy(dF).multiplyScalar(-sgn); pr = Math.atan2(R.p.crossVectors(fs, pf).dot(ax), fs.dot(pf)) * G2 - 90; if (pr < -180) pr += 360; }
      const rd = R.rd.crossVectors(pf, dF).normalize(); if (rd.dot(R.pol) < 0) rd.negate();
      const hf = Math.atan2(R.dH.dot(pf), R.dH.dot(dF)) * G2, hd = Math.atan2(R.dH.dot(rd), R.dH.dot(dF)) * G2;
      return { cs, E, pr, hf, hd };
    };
    const custo = (f) => {
      const I = info(f), A = ANAT;
      let c = ex(Math.abs(I.pr), A.pron) ** 2 + ex(I.hf, A.pFlex) ** 2 + ex(-I.hf, A.pExt) ** 2 + ex(I.hd, A.pRad) ** 2 + ex(-I.hd, A.pUln) ** 2;
      c += 4e6 * Math.max(0, -sgn * I.E.x) ** 2;                      // cotovelo não cruza a linha do nariz (x do próprio lado)
      if (I.E.z < -0.05 && I.E.y > 0) c += 400;                       // nem fica à frente do rosto acima dos olhos
      if (sgn < 0 && COT_E.k && this._cotE) c += COT_E.k * Math.min(Math.max(0, I.E.x - COT_E.x), Math.max(0, I.E.y - COT_E.y)) ** 2; // maos-v26: cotovelo E fora do canto alto/do meio (baixo OU para fora)
      c += 30 * (1 - I.cs);                                           // preferido (fora/baixo + pulso reto)
      if (ant) c += 60 * suave * (1 - R.p.subVectors(I.E, C).normalize().dot(ant)); // sem salto entre quadros
      return c;
    };
    let fb = 0, cb = custo(0);
    for (let i = 1; i < nAm; i++) { const f = i / nAm * 2 * Math.PI, c = custo(f); if (c < cb) { cb = c; fb = f; } }
    for (let i = -6; i <= 6; i++) { const f = fb + i / 6 * (Math.PI / nAm), c = custo(f); if (c < cb) { cb = c; fb = f; } }
    if (fb !== 0) pole.copy(u).multiplyScalar(Math.cos(fb)).addScaledVector(w, Math.sin(fb));
    G.info = info(fb); return cb;
  }

  // maos-v23: escolhe, nesta ordem, (1) o giro da mão em volta do cabo (só pegadas `rola`: taco e marreta — a mão desliza em volta de um
  // cabo redondo sem soltar) e (2) um deslocamento pequeno da âncora do ombro (escápula: até ~8 cm), os dois pelo custo anatômico do
  // melhor cotovelo, com custo para sair do autorado e para mudar de um quadro para o outro. Devolve a âncora; G fica com o braço final.
  _escolheAnat(L, S0, alvo, G) {
    const sgn = L === 'D' ? 1 : -1, W = alvo.p, X = this._ea || (this._ea = { S: new V3(), off: new V3(), q: new Q4(), p: new V3(), r: new Q4(), prev: {} });
    const prev = X.prev[L] || (X.prev[L] = { rolo: 0, off: new V3() }), cab = alvo.cabo;
    if (cab) {
      const q0 = X.q2 || (X.q2 = new Q4()); q0.copy(alvo.q); const p0 = X.p2 || (X.p2 = new V3()); p0.copy(W);
      let best = Infinity, rb = 0;
      for (const r of ROLOS) { if (Math.abs(r) > cab.max) continue;
        X.r.setFromAxisAngle(cab.ax, r * Math.PI / 180); X.q.copy(X.r).multiply(q0); X.p.copy(p0).sub(cab.c).applyQuaternion(X.r).add(cab.c);
        const S = this._ancora(S0, X.p, prev.off, X.S); this._geoBraco(L, S, X.p, X.q, G);
        const c = this._poloAnatomico(L, S, X.p, X.q, G, 0, 24) + 0.02 * r * r + 0.03 * (r - prev.rolo) ** 2;
        if (c < best) { best = c; rb = r; }
      }
      prev.rolo = rb;
      const k = alvo.kRolo ?? 1; if (rb && k > 0) { X.r.setFromAxisAngle(cab.ax, rb * k * Math.PI / 180); alvo.q.copy(X.r).multiply(q0); W.copy(p0).sub(cab.c).applyQuaternion(X.r).add(cab.c); }
    } else prev.rolo = 0;
    let best = Infinity, ob = OMBRO_OFF[0];
    for (const of of OMBRO_OFF) {
      X.off.set(of[0] * sgn, of[1], of[2]); const S = this._ancora(S0, W, X.off, X.S); this._geoBraco(L, S, W, alvo.q, G);
      const c = this._poloAnatomico(L, S, W, alvo.q, G, 0, 24) + 3000 * X.off.lengthSq() + 6000 * X.off.distanceToSquared(prev.off);
      if (c < best) { best = c; ob = of; }
    }
    // sem saltos: a âncora anda no máximo 1 cm por quadro em direção à escolhida
    X.off.set(ob[0] * sgn, ob[1], ob[2]).sub(prev.off); const n = X.off.length(); if (n > 0.01) X.off.multiplyScalar(0.01 / n); prev.off.add(X.off);
    const S = this._ancora(S0, W, prev.off, X.S); this._geoBraco(L, S, W, alvo.q, G);
    let c = this._poloAnatomico(L, S, W, alvo.q, G, 1, 48);
    // mão solta (sem pegada rígida: livre = 0…1): o que sobrar fora dos limites é corrigido girando a MÃO no pulso (o item vai junto)
    const lv = alvo.livre || 0;
    if (lv > 0.001) for (let it = 0; it < 6; it++) { if (!this._limitaPulso(L, alvo.q, G.info, lv, alvo.tp)) break;
      this._geoBraco(L, S, W, alvo.q, G); c = this._poloAnatomico(L, S, W, alvo.q, G, 1, 48); }
    const an = this._an; if (an) (an.ant[L] || (an.ant[L] = new V3())).copy(G.pole);
    const I = G.info; this._anInfo = this._anInfo || {};
    // carro-interior-v1: + flexão do cotovelo (ângulo braço × antebraço, 0 = reto) e a distância ombro → pulso (testes de articulação)
    if (I) { const dU = X.p.subVectors(I.E, S).normalize(), dF = (X.p3 || (X.p3 = new V3())).subVectors(W, I.E).normalize();
      this._anInfo[L] = { custo: +c.toFixed(2), giro: +I.pr.toFixed(1), pulso: +I.hf.toFixed(1), desvio: +I.hd.toFixed(1), rolo: prev.rolo, ombro: prev.off.toArray().map(v => +v.toFixed(3)),
        cot: +(Math.acos(Math.max(-1, Math.min(1, dU.dot(dF)))) * 180 / Math.PI).toFixed(1), dist: +S.distanceTo(W).toFixed(3), S: S.toArray().map(v => +v.toFixed(3)), E: I.E.toArray().map(v => +v.toFixed(3)) }; }
    return S;
  }

  // gira a mão no pulso (peso w) para o giro do antebraço e o pulso ficarem dentro de LIM_SOLTA; usa os vetores do último info() de
  // _poloAnatomico (antebraço dF, palma pf, lado do polegar rd, dedos dH). Devolve true se girou
  _limitaPulso(L, q, I, w, tp0 = 0) {
    if (!I) return false;
    const R = this._an, A = LIM_SOLTA, Z = this._lp || (this._lp = { q: new Q4(), q2: new Q4(), v: new V3(), i: new Q4() });
    let mudou = false; const DG = Math.PI / 180;
    // maos-v26: na ESQUERDA (e na marreta: tp0), giro do antebraço até 2° além de LIM_SOLTA (ainda dentro do teste: 80°) não trava a correção do pulso
    const tp = L === 'E' ? 2 : tp0, ex = Math.abs(I.pr) > A.pron + tp ? (Math.abs(I.pr) - A.pron) * Math.sign(I.pr) : 0;
    if (ex) { // giro do antebraço (que leva a mão): volta em torno do antebraço
      const sgn = L === 'D' ? 1 : -1; Z.q.setFromAxisAngle(Z.v.copy(R.dF).multiplyScalar(-sgn), -ex * DG); mudou = true;
      Z.q2.copy(Z.i).slerp(Z.q, w); q.premultiply(Z.q2); }
    const hf = Math.min(A.pFlex, Math.max(-A.pExt, I.hf)), hd = Math.min(A.pRad, Math.max(-A.pUln, I.hd));
    if (!ex && (hf !== I.hf || hd !== I.hd)) {
      const alvo = Z.v.copy(R.dF).addScaledVector(R.pf, Math.tan(hf * DG)).addScaledVector(R.rd, Math.tan(hd * DG)).normalize();
      Z.q.setFromUnitVectors(R.dH, alvo); Z.q2.copy(Z.i).slerp(Z.q, w); q.premultiply(Z.q2); mudou = true; }
    return mudou;
  }

  // V3: IK de 2 ossos (ombro → cotovelo → pulso) com os comprimentos da malha; dedos e polegar por FK a partir do bind (3 falanges)
  _braco3(L, S0, alvo) {
    const T = this._tmp, sgn = L === 'D' ? 1 : -1, b = this.ossosList, o = this.ossos, F = this._fk;
    const W = alvo.p;
    const R = this._r || (this._r = { dir: new V3(), base: new V3(), p2: new V3(), q: new Q4(), z: new V3(), x: new V3(), y: new V3() });
    const G = this._G || (this._G = { dir: new V3(), pole: new V3(), v: new V3() }), Sx = this._S3 || (this._S3 = new V3());
    let S;
    if (ANATOMIA) S = this._escolheAnat(L, S0, alvo, G); else { S = Sx.copy(S0); this._geoBraco(L, S, W, alvo.q, G); }
    const dir = G.dir, a = G.a, h = G.h, esc = G.esc, pole = G.pole;
    const E = T.c.copy(S).addScaledVector(dir, a).addScaledVector(pole, h);
    const yMao = T.d.set(0, 1, 0).applyQuaternion(alvo.q);
    const ba = b[o['ante' + L]]; this._seg(ba, E, W, yMao, esc);
    // braço: mesmo giro do antebraço (x = x do antebraço), sem torção no cotovelo
    { const z = R.z.subVectors(S, E).normalize(), x = R.x.set(1, 0, 0).applyQuaternion(ba.quaternion); x.addScaledVector(z, -x.dot(z)).normalize();
      const y = R.y.crossVectors(z, x); const bb = b[o['braco' + L]]; bb.position.copy(S); bb.quaternion.setFromRotationMatrix(T.m.makeBasis(x, y, z)); bb.scale.set(1, 1, esc); }
    const bm = b[o['mao' + L]]; bm.position.copy(W); bm.quaternion.copy(alvo.q); bm.scale.setScalar(1);
    const f = alvo.f, Wm = F.W.compose(W, alvo.q, F.s), rel = this.rel3;
    const poe = (nome, M) => { const bo = b[o[nome]]; M.decompose(bo.position, bo.quaternion, T.a); bo.scale.setScalar(1); };
    if (this.poseQ) { // V3.1: rotação local de cada falange (quaternions misturados e normalizados); esquerda = espelho (x, -y, -z, w)
      const q = T.q2;
      for (let c = 0; c < 5; c++) {
        F.A.copy(Wm);
        for (let s = 0; s < 3; s++) { const i = (c * 3 + s) * 4, nome = (c < 4 ? `d${c}` : 'p') + 'abc'[s] + L;
          q.set(f[i], sgn * f[i + 1], sgn * f[i + 2], f[i + 3]).normalize();
          F.A.multiply(rel[nome]).multiply(F.R.makeRotationFromQuaternion(q)); poe(nome, F.A); }
      }
      return;
    }
    for (let k = 0; k < 4; k++) {
      const c1 = f[k * 2], c2 = f[k * 2 + 1], ang = [c1, c2, c2 * K_DIP];
      F.A.copy(Wm);
      for (let s = 0; s < 3; s++) { const nome = `d${k}${'abc'[s]}${L}`; F.A.multiply(rel[nome]).multiply(F.Rx.makeRotationX(-ang[s])); poe(nome, F.A); }
    }
    const gy = f[8], gp = f[9], c1 = f[10], c2 = f[11];
    F.A.copy(Wm).multiply(rel['pa' + L]).multiply(F.R.makeRotationFromEuler(T.e.set(-gp, gy * sgn, 0, 'YXZ'))); poe('pa' + L, F.A);
    F.A.multiply(rel['pb' + L]).multiply(F.Rx.makeRotationX(-c1)); poe('pb' + L, F.A);
    F.A.multiply(rel['pc' + L]).multiply(F.Rx.makeRotationX(-c2)); poe('pc' + L, F.A);
  }

  // parkour-v1: peso de cada vértice na mão/dedos ESQUERDOS (o antebraço perto do pulso pega um pouco: o sangue escorre)
  _marcaSangue(g) {
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; if (!si || !sw) return;
    const k = new Map(); for (const n in this.ossos) { if (n === 'maoE' || /^(d[0-3][abc]|p[abc])E$/.test(n)) k.set(this.ossos[n], 1); else if (n === 'anteE') k.set(this.ossos[n], 0.12); }
    const a = new Float32Array(si.count);
    for (let v = 0; v < si.count; v++) { let s = 0; for (let c = 0; c < 4; c++) { const w = k.get(si.getComponent(v, c)); if (w) s += w * sw.getComponent(v, c); } a[v] = Math.min(1, s); }
    g.setAttribute('aSang', new THREE.BufferAttribute(a, 1));
  }
  setPele(c) {
    this.pele.set(c); const cor = this.geo.attributes.color, a = cor.array, b = this.corBase, pm = this.peleMul, p = this.pele;
    for (let v = 0; v < pm.length; v++) if (pm[v]) { a[v * 3] = p.r * b[v * 3]; a[v * 3 + 1] = p.g * b[v * 3 + 1]; a[v * 3 + 2] = p.b * b[v * 3 + 2]; }
    cor.needsUpdate = true;
  }
  _corCaixa(hex) {
    const cor = this.geo.attributes.color, c = new THREE.Color(hex);
    for (let v = this.caixaV0; v < this.caixaV1; v++) cor.setXYZ(v, c.r, c.g, c.b);
    cor.needsUpdate = true;
  }

  // ---------------------------------------------------------------- eventos (chamados pelo jogo)
  tocar(nome, extra = {}) {
    if (!ANIMS[nome]) return false;
    this.contagem[nome] = (this.contagem[nome] || 0) + 1;
    const a = { nome, ...extra };
    // ação nova: trocar e usar podem esperar; o resto entra na fila (no máximo 3 esperando)
    if (!this.anim) this._inicia(a); else if (this.fila.length < 3) this.fila.push(a);
    return true;
  }
  _inicia(a) {
    this.anim = a; this.t = 0;
    if (a.item) { const mod = MODELO_ITEM[a.item] || 'caixa'; a.mod = mod;
      if (mod === 'caixa') { const d = ITEMS[a.item]; this._corCaixa(d ? d.color : 0x888888); const s = d ? d.size : [0.1, 0.1, 0.1]; a.esc = a.escItem || s.map(v => Math.min(0.22, Math.max(0.03, v))); } } // armas-v2: escItem = tamanho de uma bala/cartucho
  }
  trocar(para) { if (this.anim?.nome === 'trocar') { this.anim.para = para; return; } this.tocar('trocar', { para }); }
  pegar(id) { this.tocar('pegar', { item: id }); }
  usarItem(id) {
    const d = ITEMS[id]; if (!d || !d.use) return;
    if (d.use.hp) { this.tocar('curativo', { item: id }); this.faixaT = 45; }
    else this.tocar(id === 'agua' || id === 'lata_feijao' ? 'beber' : 'comer', { item: id }); // armas-v2.1: a lata vai à boca inclinada (como a garrafa)
  }
  gesto(nome) { if (nome === 'arremessar') this.tocar('arremessar', { item: 'dinamite' }); else this.tocar(nome === 'usar' ? 'usar' : nome); }
  // dur = segundos da recarga do jogo (a animação de 1,3 s estica ou encolhe para caber)
  recarregar(dur) { this.tocar('recarregar', { item: 'municao_9mm', vel: dur > 0 ? ANIMS.recarregar.dur / dur : 1 }); }
  imediato(i) { this.armaVisivel = i; } // reinício: sem animação

  // ---------------------------------------------------------------- por quadro (Player._viewModel)
  // offset da arma (guardar/sacar e inclinar para recarregar): aplicado ao modelo visível depois da pose de antes
  posArma(m) {
    const b = this.baixa, inc = this.inc;
    if (b > 0) { m.position.y -= 0.34 * b; m.position.z += 0.12 * b; m.position.x += 0.06 * b; m.rotation.x -= 0.7 * b; m.rotation.z -= 0.3 * b; }
    if (inc > 0) { m.rotation.z += 0.55 * inc; m.rotation.x += 0.25 * inc; m.position.x -= 0.04 * inc; m.position.y += 0.03 * inc; m.position.z += 0.03 * inc; } // V2.1: sobe para a mão esquerda aparecer
  }
  // antes da pose da arma: avança o tempo das animações e decide qual arma aparece
  avancar(dt, P) {
    this.tPronto += dt; this._dtA = Math.min(0.1, dt); // maos-v26: passo do quadro (soltaCorre)
    // armas-v2: a recarga agora é do jogo (armas_jogo.js chama recarregar com o tempo de verdade); pegar munição não anima mais
    if (this.faixaT > 0) this.faixaT -= dt;
    let o = {};
    if (this.anim) {
      this.t += dt * (this.anim.vel || 1); const A = ANIMS[this.anim.nome];
      o = amostra(A, Math.min(this.t, A.dur), this.poseQ && this.anim.mod ? this._troca(this.anim.mod) : null);
      if (this.anim.nome === 'trocar' && o.troca >= 1 && this.anim.para !== undefined) this.armaVisivel = this.anim.para;
      if (this.t >= A.dur) { if (this.anim.nome === 'trocar' && this.anim.para !== undefined) this.armaVisivel = this.anim.para; this.anim = this.fila.shift() || null; if (this.anim) this._inicia(this.anim); }
    }
    // a arma mostrada acompanha a do jogo quando nada está tocando (ex.: setWeapon sem animação)
    if (!this.anim && this.fila.length === 0 && this.armaVisivel !== P.w) this.armaVisivel = P.w;
    // parkour-v1: pose das mãos dos movimentos de parkour/escada (parkour/maos_pk.js), no espaço da câmera, misturada por pk.w
    const pk = this.pk; if (pk && pk.w > 0.001) { const w = Math.min(1, pk.w); o = Object.assign({}, o); o.baixa = Math.max(o.baixa || 0, w);
      for (const L of ['D', 'E']) { if (!pk[L]) continue; o['l' + L] = Math.max(o['l' + L] || 0, w); o['p' + L] = pk[L]; o['r' + L] = pk['r' + L]; o['f' + L] = dedosNum(pk['f' + L], null); } }
    this.o = o; this.baixa = o.baixa || 0; this.inc = o.inc || 0;
    return this.armaVisivel;
  }

  // depois da pose da arma: ossos
  atualizar(P, m, iv, visao) {
    const T = this._tmp, G = this.g, o = this.o || {};
    this.mesh.visible = !P.dead && !(P.dirigindo && P.dirigindo.camModo); // veiculos-v1: 3ª pessoa no carro = sem mãos
    if (P.dead) return;
    this.raiz.position.copy(P.vmRoot.position); this.raiz.quaternion.copy(P.vmRoot.quaternion);
    this.raiz.updateMatrix(); // os ossos são filhos da raiz (que acompanha a câmera)
    // luz: sol/lua com a mesma direção do mundo
    if (G.sun) { this.sol.position.copy(P.vmRoot.position).add(T.a.copy(G.sun.position).sub(G.sun.target.position).normalize());
      this.sol.target.position.copy(P.vmRoot.position); this.sol.color.copy(G.sun.color); this.sol.intensity = G.sun.intensity * (this.real ? 0.55 : this.poseQ ? 0.62 : 0.45); } // V3.1: Leve um pouco mais de sol direto (pele com volume, não chapada)
    const cam = G.vmCam || G.camera, asp = cam.aspect || 2, tanV = Math.tan((cam.fov || 65) / 2 * Math.PI / 180);
        const kx = Math.min(1, Math.max(0.5, asp / 1.9));
    // ---- ombros (cantos de baixo, para dentro no celular: fora dos botões da direita)
    const B = P.bobMul ?? 1, hs = Math.min(1, (P.hsV ?? P.hsS ?? 0) / B || 0), run = P.runS ?? Math.min(1, Math.max(0, (P.hsS || 0) - 1) / 0.7), ph = P.bob || 0;
    const resp = Math.sin(P.breathT || 0) * (0.0055 + 0.006 * (1 - (P.stam ?? 100) / 100));
    const comum = Math.sin(ph * 2) * (0.005 + 0.006 * run) * hs * B + resp, bal = Math.sin(ph) * (0.008 + 0.016 * run) * hs * B;
    const yaw = P.yaw || 0; if (this.yawLento === null) this.yawLento = yaw;
    let dy = yaw - this.yawLento; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.yawLento += dy * Math.min(1, (this._dt || 0.016) * 8);
    const atraso = Math.max(-0.035, Math.min(0.035, -dy * 0.18));
    const zS = -0.24, hV = -zS * tanV, hH = hV * asp, mob = !!G.mobile;
    // celular deitado: direito entre a barra rápida e os botões (antes ficava atrás deles), esquerdo mais para fora (o controle é transparente)
    const fx = asp < 1 ? 0.78 : mob ? 0.42 : 0.6, fxE = asp < 1 ? 0.78 : mob ? 0.6 : 0.6;
    // armas-v2.1: o ombro (âncora do IK) fica ABAIXO e um pouco atrás da borda de baixo da vista, como nas poses das armas de fogo (ombros em
    // armas_jogo.js: y −0,22…−0,26, z −0,08…−0,2). Antes ficava 2,2 cm abaixo da borda a 24 cm do olho e o braço de cima (manga) subia para dentro
    // da tela: um bloco escuro nítido que parecia o ombro inteiro. Agora só o antebraço entra; a ponta do ombro é a borda desfocada (criaPontas).
    const zO = -0.18, ombro = [hH * fx, -hV - 0.08 + (asp < 1 ? -0.01 : 0)];
    const S = this._S || (this._S = { D: new V3(), E: new V3() }); // reaproveitados (sem lixo por quadro)
    S.D.set(ombro[0] + atraso - 0.012 * run, ombro[1] + comum - bal, zO + 0.01 * run); S.E.set(-hH * fxE + atraso + 0.012 * run, ombro[1] + comum + bal, zO + 0.01 * run);
    // armas-v2.1: arma de fogo na mão: ombros da pose da arma (direito perto da coronha, esquerdo mais para dentro e baixo: o antebraço sobe de baixo)
    const of = iv === 2 && this.ombrosFogo;
    if (of) { S.D.set(of.D.x + atraso, of.D.y + comum - bal, of.D.z); S.E.set(of.E.x + atraso, of.E.y + comum + bal, of.E.z); }
    const omb = this.pegadaExtra && this.pegadaExtra.ombros; if (omb) { S.D.copy(omb.D); S.E.copy(omb.E); } // carro-interior-v1: dirigindo = ombros do corpo no banco (veiculos.maos)
    const mostra = this.mostrarOmbros && (!visao || (visao.ligado && visao.ombros)) && !omb;
    // armas-v2.1: o deltoide da malha não aparece mais (era o "ombro inteiro e nítido"); o osso continua como âncora do IK. No lugar: a ponta
    // desfocada no extremo do canto, que anda com o mesmo passo/respiração/giro (deslocamento em meia-altura da tela; esquerda espelhada em x)
    for (const L of ['D', 'E']) { const b = this.ossosList[this.ossos['ombro' + L]]; b.position.copy(S[L]); b.quaternion.identity(); b.scale.setScalar(0); }
    if (this.pontas) { const U = this.pontas.material.uniforms, k = 1 / hV;
      this.pontas.visible = mostra; U.uAsp.value = asp;
      U.uOffD.value.set((atraso - 0.012 * run) * k, (comum - bal) * k * 1.4); U.uOffE.value.set((-atraso - 0.012 * run) * k, (comum + bal) * k * 1.4);
      const si = G.sun ? G.sun.intensity : 2; U.uLuz.value = 0.35 + 0.65 * Math.min(1, Math.max(0, si / 2.2)); }
    const ps = this._pose || (this._pose = {}); ps.ombroD = S.D.y; ps.ombroE = S.E.y; ps.atraso = atraso; ps.x = ombro[0]; // lido por `pose` (cópia)
    // ---- alvos das mãos: pegada da arma (no modelo) ou repouso; misturado com a animação
    m.updateMatrix();
    let peg2 = null; const peg0 = (iv === 2 && this.pegadaFogo) || PEGADAS[iv] || PEGADAS[0]; // armas-v2: pegada da arma de fogo montada (armas_jogo.js)
    // maos-v26: marreta — a mão da frente (D) anda no cabo (golpe.js: m.userData.mD = posição no cabo; parado 40 cm da mão de trás)
    if (iv === 1 && m.userData.mD !== undefined) { const pm = this._pegM || (this._pegM = { D: { ...PEGADAS[1].D, p: [...PEGADAS[1].D.p] }, E: PEGADAS[1].E }); pm.D.p[1] = m.userData.mD; peg2 = pm; }
    const ext = this.pegadaExtra; // veiculos-v1: dirigindo — mãos no volante (m = matriz do aro no espaço da câmera)
    const peg = (ext && ext.peg) || peg2 || peg0;
    // maos-v26: correndo com arma curta (armas_jogo.js: soltaCorre) a mão de apoio solta devagar (~1,4 s para ir/voltar: sem salto de quadro)
    { const d = (this.soltaCorre || 0) - (this._soltaC || 0), v = (this._dtA || 0.016) / 1.4; this._soltaC = (this._soltaC || 0) + Math.max(-v, Math.min(v, d)); }
    for (const L of ['D', 'E']) {
      const pg = peg[L];
      const alvo = this._alvo(L) || (this._alvos = this._alvos || {}, this._alvos[L] = { p: new V3(), q: new Q4(), f: new Float32Array(60) });
      alvo.cabo = null; alvo.livre = pg ? 0 : 1;
      if (pg && pg.apoio && this.poseQ && (this.K3p?.[pg.pose] || this.K3)) this._apoio(alvo, pg.pose); // V3.1: mão de apoio = mão direita · K (do Blender)
      else if (pg) this._pegada(ext && ext.peg ? ext.m : m, pg, L === 'D', alvo);
      // carro-interior-v1: ação da mão na cabine (chave, freio de mão, porta-luvas, quebra-sol, botão do vidro, multimídia, buzina…):
      // veiculos.js dá o ponto (espaço da câmera), a direção dos dedos e a pose; a mão sai do volante e volta com peso w (suave)
      const ac = ext && ext.acao && ext.acao[L];
      if (ac && ac.w > 0) this._acaoCabine(L, alvo, ac);
      // maos-v26: a mão de APOIO da arma de fogo (esquerda) não é rígida: o pulso que passar do limite gira a mão até metade do excesso
      // (a palma continua no mesmo ponto; só a mão inclina uns graus no cabo/guarda-mão). A direita (gatilho) não muda.
      // Arma longa: só correndo (parada/andando, girar a mão trocava o cotovelo e o braço entrava de lado na tela)
      if (L === 'E' && pg && iv === 2) alvo.livre = APOIO_LIVRE * (pg.apoio ? 1 : run);
      alvo.tp = iv === 1 ? 2 : 0; if (iv === 1 && pg) alvo.livre = MARRETA_LIVRE; // maos-v26: marreta — o pulso que passar do limite gira a mão uns graus no cabo (o taco não muda)
      if (L === 'E') this._cotE = !!(pg && iv === 2); // custo COT_E só com a mão esquerda na arma de fogo (itens/celular/taco não mudam)
      // maos-v25: coronhada de arma curta — a mão esquerda solta a arma e vai para o repouso (antes seguia a arma girada e o braço tapava a tela)
      // (vai para baixo, fora da tela: o repouso normal deixava o braço passar perto da câmera)
      const solta = L === 'E' && pg ? Math.max(this.soltaE || 0, this._soltaC || 0) : 0;
      if (solta > 0) { const sp = solta * solta * (3 - 2 * solta); alvo.p.x -= 0.08 * sp; alvo.p.y -= 0.32 * sp; alvo.p.z += 0.06 * sp; alvo.livre = Math.max(alvo.livre, sp);
        const fa = POSE_ARR('relaxada'); for (let i = 0; i < fa.length; i++) alvo.f[i] = lerp(alvo.f[i], fa[i], sp); }
      if (!pg) { // mão sem pegada (esquerda livre): pronta, embaixo à esquerda, viva — respira, balança ao andar e "bombeia" ao correr
        // armas-v2.1: antes ficava parada (só um seno pequeno); agora segue o passo (lado e altura), o atraso do giro da câmera e a respiração
        const v31 = this.poseQ, sw = Math.sin(ph), sw2 = Math.sin(ph * 2);
        alvo.p.set((v31 ? -0.275 : -0.32) * kx + 0.012 * sw * hs * B * kx + atraso * 0.6, (v31 ? -0.135 : -0.165) - (P.swingT >= 0 ? 0.02 : 0) + sw2 * 0.008 * hs * B + resp * 1.4 - 0.04 * run,
          (v31 ? -0.37 : -0.42) + 0.03 * run + 0.045 * sw * run);
        const r = v31 ? (this.ajusteE || REPOUSO3_E) : [-0.1, -0.3, 0.22];
        alvo.q.setFromEuler(T.e.set(r[0] + 0.08 * sw * hs * B + 0.25 * run * sw, r[1] - resp * 3, r[2] + 0.05 * sw2 * hs * B));
        const fa = POSE_ARR('relaxada'), fb = POSE_ARR('punho'), kf = 0.25 * run + 0.06 * (0.5 + 0.5 * Math.sin((P.breathT || 0) * 0.5)); // correndo, fecha um pouco
        for (let i = 0; i < fa.length; i++) alvo.f[i] = lerp(fa[i], fb[i], kf);
      }
      // armas-v2.1: animação da arma de fogo (armas_anim.js): a mão vai para a peça/pente/bala (alvo já no espaço da câmera)
      const ov = iv === 2 && this.fogoMaos && this.fogoMaos[L];
      if (ov && ov.w > 0) { alvo.p.lerp(ov.p, ov.w); alvo.q.slerp(ov.q, ov.w); const fa = POSE_ARR(ov.pose); for (let i = 0; i < fa.length; i++) alvo.f[i] = lerp(alvo.f[i], fa[i], ov.w); }
      const l = o['l' + L] || 0;
      if (l > 0) {
        const pa = o['p' + L] || (L === 'D' ? REPOUSO_D : REPOUSO_E), ra = o['r' + L] || [0, 0, 0];
        T.b.set(pa[0] * kx, pa[1], pa[2]);
        if (L === 'D' && o.volta !== undefined && this.anim?.nome === 'curativo' && this.t > 0.5) { // voltas da bandagem em torno da mão esquerda
          const ang = o.volta * Math.PI * 2; const pe = o.pE || REPOUSO_E;
          T.b.set(pe[0] * kx + 0.075 * Math.cos(ang) + 0.03, pe[1] + 0.05 * Math.sin(ang), pe[2] + 0.04 * Math.sin(ang) + 0.01);
        }
        // armas-v2.1: mão em animação também respira e acompanha o passo (não fica dura no meio da ação)
        T.b.x += (L === 'D' ? -bal : bal) * 0.5 * kx; T.b.y += comum * 0.8;
        T.q.setFromEuler(T.e.set(ra[0], L === 'D' ? ra[1] : -ra[1], L === 'D' ? -ra[2] : ra[2]));
        // parkour-v1: a mão LIVRE (sem pegada) vai do repouso dela mesma direto ao apoio (m); a da pegada passa pelo REPOUSO (maos_pk.js)
        const pk = this.pk, pa2 = !pg && pk && pk.w > 0.001 && pk['a' + L];
        if (pa2) { const r2 = pk['ra' + L], m2 = pk.m ?? 1, q2 = this._qPk || (this._qPk = new Q4());
          T.b.set(pa2[0] * kx, pa2[1], pa2[2]).sub(alvo.p).multiplyScalar(m2).add(alvo.p);
          q2.setFromEuler(T.e.set(r2[0], L === 'D' ? r2[1] : -r2[1], L === 'D' ? -r2[2] : r2[2])); T.q.copy(alvo.q).slerp(q2, m2); }
        alvo.p.lerp(T.b, l);
        alvo.q.slerp(T.q, l);
        const fp = o['f' + L]; if (fp) for (let i = 0; i < fp.length; i++) alvo.f[i] = lerp(alvo.f[i], fp[i], l);
      }
      alvo.kRolo = alvo.cabo ? Math.max(0, 1 - l) * (1 - (ov ? ov.w : 0)) * (1 - solta) : 0; // giro no cabo some aos poucos quando a mão sai do cabo
      if (pg && l > 0) alvo.livre = Math.max(alvo.livre, l * (1 - (ov ? ov.w : 0)));
      // parkour-v1: durante o movimento a mão está solta de vez (livre = 1): com livre = l pequeno (início/fim da mistura) o pulso que passava do
      // limite só era corrigido em parte e aparecia torto (desvio ulnar ~40°) por 1–2 quadros
      // e solta devagar depois (0,4 s): cortar de 1 para 0 no último quadro fazia o pulso pular de volta para o limite da pegada
      { const lp = this._lvPk || (this._lvPk = { D: 0, E: 0 });
        lp[L] = this.pk && this.pk.w > 0.001 && this.pk[L] || l > 0 && this.anim && ANIMS[this.anim.nome]?.livre ? 1 : Math.max(0, lp[L] - (this._dtA || 0.016) / 0.4);
        if (lp[L] > 0) alvo.livre = Math.max(alvo.livre, lp[L]); }
      if (this.v3) this._braco3(L, S[L], alvo); else this._braco(L, S[L], alvo);
    }
    // ---- item na mão e faixa
    for (const n of ITENS) this.ossosList[this.itemOsso[n]].scale.setScalar(0);
    const a = this.anim;
    if (a && a.mod && o.iv) {
      const L = a.nome === 'arremessar' || a.nome === 'recarregar' ? 'E' : 'D', b = this.ossosList[this.itemOsso[a.mod]], mao = this._alvo(L);
      // ponto da pega na palma (abaixo da palma, no meio dos dedos)
      const Hi = this.poseQ && this.H3[POSE_ITEM[a.mod]];
      const pi = this.v3 ? PEGA_ITEM3 : PEGA_ITEM; b.position.copy(T.c.set(L === 'D' ? pi[0] : -pi[0], pi[1], pi[2]).applyQuaternion(mao.q).add(mao.p)); b.quaternion.copy(mao.q);
      if (!Hi && (a.mod === 'agua' || a.mod === 'lata')) b.quaternion.multiply(T.q.setFromAxisAngle(T.d.set(0, 0, 1), L === 'D' ? Math.PI / 2 : -Math.PI / 2)); // em pé na mão: tampa para o lado do polegar
      if (Hi) { // V3.1: item posto na mão como no Blender (os dedos foram fechados em volta dele)
        T.m.compose(mao.p, mao.q, T.d.set(1, 1, 1)).multiply(L === 'D' ? Hi : this._esp(Hi, T.m2)); T.m.decompose(b.position, b.quaternion, T.d);
      } else if (this.v3 && a.mod === 'carregador') { // V3: o carregador sai da frente do punho (à vista), apontando para a arma
        b.position.copy(T.c.set(0, -0.035, -0.095).applyQuaternion(mao.q).add(mao.p)); b.quaternion.multiply(T.q.setFromAxisAngle(T.d.set(1, 0, 0), -Math.PI / 2)); }
      if (a.mod === 'caixa') b.scale.set(a.esc[0], a.esc[1], a.esc[2]); else b.scale.setScalar(1);
      if (a.mod === 'maca' && a.nome === 'comer') { const mord = Math.min(3, Math.floor(Math.max(0, this.t - 0.62) / 0.26)); b.scale.setScalar(1 - 0.12 * mord); } // cada mordida diminui um pouco
    }
    const fx2 = Math.max(o.faixa || 0, this.faixaT > 0 && !(a && a.nome === 'curativo') ? 1 : 0);
    const bf = this.ossosList[this.ossos.faixa], me = this._alvo('E');
    if (fx2 > 0.01) { bf.position.copy(me.p); bf.quaternion.copy(me.q); bf.scale.set(0.9 + 0.1 * fx2, 0.9 + 0.1 * fx2, Math.max(0.05, fx2)); } else bf.scale.setScalar(0);
    for (const b of this.ossosList) b.updateMatrix();
    this._dt = 0.016;
  }

  // pose dos ombros (para testes/diagnóstico): cópia arredondada, criada só quando alguém lê
  get pose() { const p = this._pose; return p ? { ombroD: +p.ombroD.toFixed(4), ombroE: +p.ombroE.toFixed(4), atraso: +p.atraso.toFixed(4), x: +p.x.toFixed(3) } : null; }

  _alvo(L) { return this._alvos && this._alvos[L]; }

  // pegada no cabo: eixo X da mão ao longo do cabo (direita: dedo mínimo embaixo), costas da mão para fora, cabo dentro do punho
  _pegada(m, pg, dir, alvo) {
    const T = this._tmp;
    const H = this.poseQ && this.H3[pg.pose];
    if (H && pg.G) { // armas-v2.1: frame do objeto pronto (no espaço da arma): mão = arma · G · H⁻¹ (esquerda: G já espelhado, H espelhado)
      T.m.copy(pg.G).multiply(T.m2.copy(dir ? H : this._esp(H, T.m2)).invert());
      T.m2.multiplyMatrices(m.matrix, T.m); T.m2.decompose(alvo.p, alvo.q, T.d);
      alvo.f.set(POSE_ARR(pg.pose)); return;
    }
    if (H) { // V3.1: mão = frame do cabo (eixo, costas, ponto) · H⁻¹ (H = cabo na mão, medido no Blender); esquerda espelha H
      const X = T.a.fromArray(pg.eixo).multiplyScalar(dir ? -1 : 1).normalize();
      const Y = T.b.fromArray(pg.costas); Y.addScaledVector(X, -Y.dot(X)).normalize();
      const Z = T.c.crossVectors(X, Y), p = pg.p3 || pg.p;
      T.m.makeBasis(X, Y, Z).setPosition(p[0], p[1], p[2]);
      if (pg.rola) { const cb = alvo._cab || (alvo._cab = { c: new V3(), ax: new V3() }); cb.c.set(pg.p[0], pg.p[1], pg.p[2]).applyMatrix4(m.matrix);
        cb.ax.fromArray(pg.eixo).transformDirection(m.matrix); cb.max = 180; alvo.cabo = cb; }
      T.m.multiply(T.m2.copy(dir ? H : this._esp(H, T.m2)).invert());
      T.m2.multiplyMatrices(m.matrix, T.m); T.m2.decompose(alvo.p, alvo.q, T.d);
      alvo.f.set(POSE_ARR(pg.pose)); return;
    }
    const X = T.a.fromArray(pg.eixo).multiplyScalar(dir ? -1 : 1).normalize();
    const Y = T.b.fromArray(pg.costas); Y.addScaledVector(X, -Y.dot(X)).normalize();
    const Z = T.c.crossVectors(X, Y);
    T.m.makeBasis(X, Y, Z);
    const oc = this.v3 ? CABO3 : CABO;
    const off = T.d.set(dir ? oc[0] : -oc[0], oc[1] - pg.r, oc[2]).applyMatrix4(T.m); // centro do cabo no espaço da mão
    T.m.setPosition(pg.p[0] - off.x, pg.p[1] - off.y, pg.p[2] - off.z);
    T.m2.multiplyMatrices(m.matrix, T.m);
    T.m2.decompose(alvo.p, alvo.q, T.d);
    alvo.f.set(POSE_ARR(pg.pose));
  }

  // carro-interior-v1: leva a mão do volante até a peça da cabine. Gira a mão o mínimo para os dedos apontarem em ac.dir (sem torcer o punho:
  // o rolo da pegada do volante fica) e põe o PULSO a ac.alc antes do ponto, para a ponta dos dedos/palma chegar na peça. Dedos na pose ac.pose.
  _acaoCabine(L, alvo, ac) {
    const T = this._acT || (this._acT = { d: new V3(), q: new Q4(), q2: new Q4(), p: new V3() }), w = ac.w;
    let dl = null; if (this.rel3 && this.rel3['d1a' + L]) dl = T.d.setFromMatrixPosition(this.rel3['d1a' + L]).normalize(); else dl = T.d.set(0, 0, -1);
    if (ac.palma && this.rel3 && this.rel3['d0a' + L]) {
      // carro-interior-v1: orientação inteira pela peça — dedos em ac.dir e a palma virada para ac.palma (o frame da mão é o do bind:
      // dedos = pulso → base do médio; palma = normal do plano indicador/mínimo, como no teste de articulações)
      const sg = L === 'D' ? 1 : -1, pos = (n) => new V3().setFromMatrixPosition(this.rel3[n + L]);
      const HF = this._hf || (this._hf = {}), hf = HF[L] || (HF[L] = (() => { const d = pos('d1a').normalize(), pl = new V3().crossVectors(pos('d0a'), pos('d3a')).multiplyScalar(sg);
        pl.addScaledVector(d, -pl.dot(d)).normalize(); return new THREE.Matrix4().makeBasis(d, pl, new V3().crossVectors(d, pl)); })());
      const d2 = ac.dir, p2 = T.p.copy(ac.palma).addScaledVector(d2, -ac.palma.dot(d2)).normalize();
      const M2 = (this._hm || (this._hm = new THREE.Matrix4())).makeBasis(d2, p2, new V3().crossVectors(d2, p2)), Mt = (this._ht || (this._ht = new THREE.Matrix4())).copy(hf).transpose();
      T.q2.setFromRotationMatrix(M2.multiply(Mt)); // q · (frame do bind) = frame pedido
    } else {
    const df = dl.clone().applyQuaternion(alvo.q).normalize();
    T.q2.setFromUnitVectors(df, ac.dir).multiply(alvo.q); // mão girada (dedos para a peça)
    }
    if (ac.rolo) T.q2.premultiply(T.q.setFromAxisAngle(ac.dir, ac.rolo));
    T.p.copy(ac.p).addScaledVector(ac.dir, -ac.alc);
    alvo.p.lerp(T.p, w); alvo.q.slerp(T.q2, w);
    const fa = POSE_ARR(ac.pose); for (let i = 0; i < fa.length; i++) alvo.f[i] = lerp(alvo.f[i], fa[i], w);
    alvo.cabo = null; alvo.livre = Math.max(alvo.livre || 0, 0.55 * w);
  }

  // V3.1: mão de apoio da pistola = mão direita (já posta) · K (frame da mão esquerda no frame da direita, do Blender)
  _apoio(alvo, pose) {
    const T = this._tmp, d = this._alvo('D'), K = (pose && this.K3p?.[pose]) || this.K3;
    T.m.compose(d.p, d.q, T.d.set(1, 1, 1)).multiply(K); T.m.decompose(alvo.p, alvo.q, T.d);
    alvo.f.set(POSE_ARR(pose && this.K3p?.[pose] ? pose : 'apoio'));
  }
  // espelho em X de uma matriz rígida (Mx · H · Mx): lado esquerdo
  _esp(H, out) { const e = out.copy(H).elements; e[1] = -e[1]; e[2] = -e[2]; e[4] = -e[4]; e[8] = -e[8]; e[12] = -e[12]; return out; }
  _troca(mod) { const p = POSE_ITEM[mod]; if (!p) return null; const c = this._trocaC || (this._trocaC = {}); return c[p] || (c[p] = { segura: p, concha: p }); }

  // IK de 2 ossos (ombro → cotovelo → pulso), mão no alvo, dedos pela pose
  _braco(L, S, alvo) {
    const T = this._tmp, sgn = L === 'D' ? 1 : -1, b = this.ossosList, o = this.ossos;
    const W = alvo.p, d = T.a.subVectors(W, S); let dist = d.length(); const R = this._r || (this._r = { dir: new V3(), base: new V3(), p2: new V3(), q: new Q4(), z: new V3(), x: new V3(), y: new V3() });
    const dir = R.dir.copy(d).divideScalar(Math.max(1e-5, dist));
    let L1 = L_BRACO, L2 = L_ANTE; const max = (L1 + L2) * 0.999;
    let esc = 1; if (dist > max) { esc = dist / max; L1 *= esc; L2 *= esc; }
    dist = Math.max(Math.abs(L1 - L2) + 1e-3, dist);
    const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
    const pole = T.b.set(sgn * 0.9, -1, 0.25); pole.addScaledVector(dir, -pole.dot(dir)).normalize();
    const E = T.c.copy(S).addScaledVector(dir, a).addScaledVector(pole, h);
    this._seg(b[o['braco' + L]], S, E, T.d.set(0, 0, 1), esc);
    const yMao = T.d.set(0, 1, 0).applyQuaternion(alvo.q);
    this._seg(b[o['ante' + L]], E, W, yMao, esc);
    const bm = b[o['mao' + L]]; bm.position.copy(W); bm.quaternion.copy(alvo.q); bm.scale.setScalar(1);
    // dedos
    const f = alvo.f, base = R.base, q1 = T.q, q2 = T.q2, e = T.e, qe = R.q;
    for (let k = 0; k < DEDOS.length; k++) { const dd = DEDOS[k];
      base.set(dd.b[0] * sgn, dd.b[1], dd.b[2]).applyQuaternion(alvo.q).add(W);
      q1.copy(alvo.q).multiply(qe.setFromEuler(e.set(-f[k * 2], dd.ab * sgn, 0, 'YXZ')));
      const ba = b[o[`d${k}a${L}`]]; ba.position.copy(base); ba.quaternion.copy(q1);
      const p2 = R.p2.set(0, 0, -dd.L[0]).applyQuaternion(q1).add(base);
      q2.copy(q1).multiply(qe.setFromEuler(e.set(-f[k * 2 + 1], 0, 0)));
      const bb = b[o[`d${k}b${L}`]]; bb.position.copy(p2); bb.quaternion.copy(q2);
    }
    const gy = f[8], gp = f[9], c1 = f[10], c2 = f[11];
    base.set(POLEGAR.b[0] * sgn, POLEGAR.b[1], POLEGAR.b[2]).applyQuaternion(alvo.q).add(W);
    q1.copy(alvo.q).multiply(qe.setFromEuler(e.set(-gp - c1, gy * sgn, -0.6 * sgn, 'YXZ')));
    const pa = b[o['pa' + L]]; pa.position.copy(base); pa.quaternion.copy(q1);
    const p2 = R.p2.set(0, 0, -POLEGAR.L[0]).applyQuaternion(q1).add(base);
    q2.copy(q1).multiply(qe.setFromEuler(e.set(-c2, 0, 0)));
    const pb = b[o['pb' + L]]; pb.position.copy(p2); pb.quaternion.copy(q2);
  }

  // osso de segmento: origem em A, eixo -Z apontando para B, "cima" pela dica U; esticado em Z se preciso
  _seg(bone, A, Bp, U, esc) {
    const R = this._r, z = R.z.subVectors(A, Bp).normalize();
    const x = R.x.crossVectors(U, z); if (x.lengthSq() < 1e-6) x.set(1, 0, 0); x.normalize();
    const y = R.y.crossVectors(z, x);
    const m = this._tmp.m.makeBasis(x, y, z);
    bone.position.copy(A); bone.quaternion.setFromRotationMatrix(m); bone.scale.set(1, 1, esc);
  }

  estado() {
    const a = this.anim;
    const vis = ITENS.filter(n => this.ossosList[this.itemOsso[n]].scale.x > 0);
    return { anim: a ? a.nome : null, t: +this.t.toFixed(3), fila: this.fila.map(x => x.nome), armaVisivel: this.armaVisivel, baixa: +this.baixa.toFixed(3),
      itemVisivel: vis, faixa: this.ossosList[this.ossos.faixa].scale.x > 0, visivel: this.mesh.visible, tri: this.tri, ossos: this.ossosList.length,
      chamadas: this.mesh.visible ? 1 : 0, real: this.real, versao: this.versao, posesBlender: !!this.poseQ, erroV3: this.erroV3, pele: '#' + this.pele.getHexString(), contagem: { ...this.contagem }, pose: this.pose,
      ombros: this.pontas ? this.pontas.visible : this.ossosList[this.ossos.ombroD].scale.x > 0 };
  }
}
