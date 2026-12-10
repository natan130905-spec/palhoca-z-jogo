// Fase 1 (armas-v1): carrega os .glb das armas (game/models/armas) e monta os acessórios nos encaixes (empties do Blender).
// Fase 2 (armas-v2): usado pelo jogo (armas_jogo.js). O artifact do claude.ai não serve .glb (igual às mãos e aos marcos): com
// { txt: true } lê <arquivo>.glb.txt (GLB em base64 sem imagem) + _cor.jpg/_cor1.jpg (tools/pub/glb_para_artifact.py game/models/armas).
// Só a arma equipada fica carregada: liberar(id) solta geometria, material e textura da arma anterior.
// Nível: 'leve' (Leve, Lambert, textura 512, sem normal) ou 'alto' (Médio/Alto, PBR, cor + normal 1024).
// montar() pode juntar tudo o que usa o mesmo material numa malha só: arma (+ pente/coronha/cano padrão) = 1 chamada,
// acessórios (atlas único) = 1 chamada → arma montada = 2 chamadas de desenho, qualquer que seja a configuração.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ACESSORIOS, SLOTS, validarConfig } from './acessorios.js';

export const ESCONDE = { pente: 'pente_padrao', coronha: 'coronha_padrao', cano: 'cano_padrao' }; // peça padrão que sai quando o slot recebe acessório
export const ENCAIXES_EXTRA = ['boca', 'mao_direita', 'mao_esquerda'];
export const MOVEIS = ['ferrolho', 'gatilho', 'cao', 'tambor', 'telha', 'canos']; // v26: peças móveis (nós com malha própria; faixas do índice em userData.faixas)

export class ModelosArmas {
  // maos-v24: material v25 (game/models/armas_v25, LEIA.md lá): Alto = .glb novo (cor + normal + ORM: oclusão/rugosidade/metal); Leve =
  // mesma malha de armas/ com a cor nova (sombra das frestas pintada). Acessórios continuam em armas/. v25 = null volta ao material antigo.
  // maos-v24 (v26): FORMA nova das 10 armas (game/models/armas_v26, LEIA.md lá): Alto e Leve dessa pasta, com peças móveis (nós com pivô:
  // ferrolho, gatilho, cao, tambor, telha, canos) e pontos (ejecao, mira, cabo_mao_dir, apoio_mao_esq, carga). forma = null volta à v25.
  constructor(nivel = 'leve', base = 'models/armas/', { txt = false, v25 = 'models/armas_v25/', forma = 'models/armas_v26/' } = {}) {
    this.nivel = nivel; this.base = base; this.txt = txt; this.v25 = v25; this.forma = forma; this.loader = new GLTFLoader(); this.cache = new Map(); this.mats = new Map(); this.pedidos = [];
  }
  // de onde vem o arquivo e as imagens dele
  _fonte(arq) {
    if (this.forma && !arq.startsWith('acessorios_')) return { arq: this.forma, img: this.forma };
    const arma = this.v25 && !arq.startsWith('acessorios_');
    return { arq: arma && arq.includes('_alto.') ? this.v25 : this.base, img: arma ? this.v25 : this.base };
  }
  _carrega(arq) {
    if (!this.cache.has(arq)) {
      this.pedidos.push(arq);
      const F = this._fonte(arq);
      const p = this.txt
        ? fetch(F.arq + arq + '.txt').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + arq + '.txt'); return r.text(); }).then(t => {
            const s = atob(t.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
            return new Promise((ok, falha) => this.loader.parse(u.buffer, F.img, ok, falha)); })
        : this.loader.loadAsync(F.arq + arq);
      const c = p.then(g => { g.scene.updateMatrixWorld(true); return g.scene; });
      c.catch(() => this.cache.delete(arq)); // falhou: deixa tentar de novo
      this.cache.set(arq, c);
    }
    return this.cache.get(arq);
  }
  // solta da memória (GPU e CPU) o .glb de uma arma; os acessórios ficam (um arquivo só, pequeno)
  liberar(id) {
    const arq = `${id}_${this.nivel}.glb`, c = this.cache.get(arq); if (!c) return; this.cache.delete(arq);
    c.then(cena => cena.traverse(o => { if (!o.isMesh) return; o.geometry.dispose(); const m = o.material;
      const tx = new Set(); for (const k of ['map', 'normalMap', 'aoMap', 'roughnessMap', 'metalnessMap']) if (m[k]) tx.add(m[k]); for (const t of tx) t.dispose(); /* maos-v24: ORM (v25) também */ const l = this.mats.get(m); if (l) { l.dispose(); this.mats.delete(m); } this.pbr?.delete(m); m.dispose(); }), () => {});
  }
  // Leve: troca o PBR do .glb por Lambert com a mesma textura (igual ao resto do jogo no Leve)
  _material(m) {
    if (this.nivel !== 'leve') { (this.pbr || (this.pbr = new Set())).add(m); if (this.env) { m.envMap = this.env; m.envMapIntensity = this.envK; m.needsUpdate = true; } return m; }
    if (!this.mats.has(m)) this.mats.set(m, new THREE.MeshLambertMaterial({ map: m.map, name: m.name }));
    return this.mats.get(m);
  }
  // maos-v24: reflexo do ambiente no metal (Alto; o Leve é Lambert): envMap pequeno (PMREM do RoomEnvironment, main.js) só nas armas —
  // as mãos (pele aprovada) não mudam. k segue o dia (≈0,6 de dia, ≈0,18 à noite, + lanterna); chamado a cada quadro, só mexe se mudou
  reflexo(env, k) {
    if (!this.pbr || (env === this.env && Math.abs(k - (this.envK ?? -1)) < 0.005)) { this.env = env; this.envK = k; return; }
    const novo = env !== this.env; this.env = env; this.envK = k;
    for (const m of this.pbr) { m.envMap = env; m.envMapIntensity = k; if (novo) m.needsUpdate = true; }
  }
  arma(id) { return this._carrega(`${id}_${this.nivel}.glb`); }
  async acessorios() {
    const cena = await this._carrega(`acessorios_${this.nivel}.glb`), m = new Map();
    cena.traverse(o => { if (o.isMesh) m.set(o.name, o); });
    return m;
  }

  /** Monta a arma com a configuração {slot: acessório}. Devolve { grupo, encaixes, triangulos, malhas, avisos }. */
  async montar(id, cfg = {}, { juntar = true } = {}) {
    const v = validarConfig(id, cfg); if (!v.ok) throw new Error(v.erros.join('; '));
    const [cena, accs] = await Promise.all([this.arma(id), this.acessorios()]);
    const raiz = cena.children.find(o => o.isMesh) || cena.children[0];
    const encaixes = {}, avisos = [], partes = []; // partes: { geo, mat, matriz }
    raiz.updateMatrixWorld(true);
    const inv = new THREE.Matrix4().copy(raiz.matrixWorld).invert();
    raiz.traverse(o => { if (!o.isMesh && o !== raiz) encaixes[o.name] = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld); });
    const escondidas = new Set(SLOTS.filter(s => cfg[s] && ESCONDE[s] && ACESSORIOS[cfg[s]].visivel).map(s => ESCONDE[s]));
    const slotDe = (n) => (Object.entries(ESCONDE).find(([, v]) => v === n) || [])[0]; // armas-v2.1: peça padrão → slot (o pente anima na recarga)
    raiz.traverse(o => { if (o.isMesh && !escondidas.has(o.name)) partes.push({ geo: o.geometry, mat: o.material, matriz: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), nome: o.name, slot: slotDe(o.name) || (MOVEIS.includes(o.name) ? o.name : undefined) }); });
    const pivos = {}; for (const p of partes) if (MOVEIS.includes(p.nome)) pivos[p.nome] = new THREE.Vector3().setFromMatrixPosition(p.matriz); // v26: pivô = origem do nó da peça
    for (const s of SLOTS) {
      const aid = cfg[s]; if (!aid) continue;
      if (!ACESSORIOS[aid].visivel) continue; // carregador rápido: só muda os números
      const fonte = accs.get(`${aid}__${id}`) || accs.get(aid);
      if (!fonte) { avisos.push(`sem modelo: ${aid}`); continue; }
      if (!encaixes[s]) { avisos.push(`sem encaixe ${s} em ${id}`); continue; }
      partes.push({ geo: fonte.geometry, mat: fonte.material, matriz: encaixes[s].clone(), nome: aid, slot: s });
    }
    const grupo = new THREE.Group(); grupo.name = `arma:${id}`; grupo.userData.pivos = pivos;
    let triangulos = 0;
    const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
    if (juntar) {
      const porMat = new Map();
      for (const p of partes) { if (!porMat.has(p.mat)) porMat.set(p.mat, []); porMat.get(p.mat).push(p); }
      for (const [mat, ps] of porMat) {
        const geos = ps.map(p => { const g = p.geo.clone(); g.applyMatrix4(p.matriz); return g; });
        const g = geos.length > 1 ? mergeGeometries(geos, false) : geos[0];
        if (!g) { avisos.push('falha ao juntar ' + ps.map(p => p.nome).join(',')); continue; }
        const mesh = new THREE.Mesh(g, this._material(mat)); mesh.name = ps.map(p => p.nome).join('+'); grupo.add(mesh); triangulos += tri(g);
        // faixas do índice de cada slot (armas-v2.1: o pente vira peça solta na recarga, armas_anim.js)
        const fx = {}; let off = 0; geos.forEach((q, i) => { const c = q.index ? q.index.count : q.attributes.position.count; const sl = ps[i].slot; if (sl) (fx[sl] = fx[sl] || []).push([off, c]); off += c; });
        mesh.userData.faixas = fx;
      }
    } else {
      for (const p of partes) {
        const mesh = new THREE.Mesh(p.geo, this._material(p.mat)); mesh.name = p.nome; mesh.matrixAutoUpdate = false; mesh.matrix.copy(p.matriz); grupo.add(mesh); triangulos += tri(p.geo);
      }
    }
    const pontos = {}; for (const [k, m] of Object.entries(encaixes)) { const o = new THREE.Object3D(); o.name = k; m.decompose(o.position, o.quaternion, o.scale); pontos[k] = o; }
    return { grupo, encaixes: pontos, triangulos, malhas: grupo.children.length, avisos };
  }
}
