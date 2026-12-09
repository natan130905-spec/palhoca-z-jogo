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

export class ModelosArmas {
  constructor(nivel = 'leve', base = 'models/armas/', { txt = false } = {}) {
    this.nivel = nivel; this.base = base; this.txt = txt; this.loader = new GLTFLoader(); this.cache = new Map(); this.mats = new Map(); this.pedidos = [];
  }
  _carrega(arq) {
    if (!this.cache.has(arq)) {
      this.pedidos.push(arq);
      const p = this.txt
        ? fetch(this.base + arq + '.txt').then(r => { if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + arq + '.txt'); return r.text(); }).then(t => {
            const s = atob(t.trim()), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i);
            return new Promise((ok, falha) => this.loader.parse(u.buffer, this.base, ok, falha)); })
        : this.loader.loadAsync(this.base + arq);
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
      for (const k of ['map', 'normalMap']) if (m[k]) m[k].dispose(); const l = this.mats.get(m); if (l) { l.dispose(); this.mats.delete(m); } m.dispose(); }), () => {});
  }
  // Leve: troca o PBR do .glb por Lambert com a mesma textura (igual ao resto do jogo no Leve)
  _material(m) {
    if (this.nivel !== 'leve') return m;
    if (!this.mats.has(m)) this.mats.set(m, new THREE.MeshLambertMaterial({ map: m.map, name: m.name }));
    return this.mats.get(m);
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
    raiz.traverse(o => { if (o.isMesh && !escondidas.has(o.name)) partes.push({ geo: o.geometry, mat: o.material, matriz: new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld), nome: o.name, slot: slotDe(o.name) }); });
    for (const s of SLOTS) {
      const aid = cfg[s]; if (!aid) continue;
      if (!ACESSORIOS[aid].visivel) continue; // carregador rápido: só muda os números
      const fonte = accs.get(`${aid}__${id}`) || accs.get(aid);
      if (!fonte) { avisos.push(`sem modelo: ${aid}`); continue; }
      if (!encaixes[s]) { avisos.push(`sem encaixe ${s} em ${id}`); continue; }
      partes.push({ geo: fonte.geometry, mat: fonte.material, matriz: encaixes[s].clone(), nome: aid, slot: s });
    }
    const grupo = new THREE.Group(); grupo.name = `arma:${id}`;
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
