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

// maos-v27: miras com janela (medidas em m, no espaço do encaixe 'mira'; -z = para a frente). y = centro da janela = altura da linha de visada
// (armas_jogo.js usa JANELA[..].y como VISADA). w × h = janela vazada; L = comprimento; teto = aro da frente onde fica o vidro.
export const JANELA = Object.freeze({
  mira_ponto: Object.freeze({ y: 0.03, w: 0.021, h: 0.022, L: 0.04, parede: 0.0035, teto: 0.008, holo: false }),
  mira_holo: Object.freeze({ y: 0.034, w: 0.029, h: 0.024, L: 0.07, parede: 0.004, teto: 0.012, holo: true, anel: 0.0045 }) });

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
  // maos-v27: mira de ponto vermelho / holográfica com JANELA: o modelo do atlas era um bloco fechado (sem vidro) e o ponto era só um desenho
  // da tela (CSS) em cima dele — mirando, o jogador via um bloco preto com um ponto. Aqui a mira é feita de caixas finas: base, paredes e
  // teto em volta de uma janela vazada; vidro transparente levemente azulado na frente e o ponto (ou o círculo da holo) NO VIDRO, no centro
  // da janela = linha de visada (VISADA, armas_jogo.js). 3 malhas a mais (carcaça, vidro, retícula) só com essas miras.
  _janela(aid, id, M) {
    const J = JANELA[aid], meshes = [], lv = this.nivel === 'leve', cx = 0, zf = -J.L / 2, zt = J.L / 2;
    const y0 = J.y - J.h / 2, y1 = J.y + J.h / 2, a = J.w / 2, e = J.parede, caixa = (x0, x1, ya, yb, za, zb) => {
      const g = new THREE.BoxGeometry(x1 - x0, yb - ya, zb - za); g.translate((x0 + x1) / 2, (ya + yb) / 2, (za + zb) / 2); return g; };
    const pecas = [caixa(cx - a - e, cx + a + e, 0, y0, zf, zt), // base (trilho + corpo, abaixo da janela)
      caixa(cx - a - e, cx - a, y0, y1 + e, zf, zt), caixa(cx + a, cx + a + e, y0, y1 + e, zf, zt), // paredes
      caixa(cx - a, cx + a, y1, y1 + e, zf, zf + J.teto), // teto da frente (aro do vidro)
      caixa(cx - a, cx + a, y1, y1 + e * 0.8, zt - 0.004, zt), // aro de trás
      caixa(cx - a - e - 0.001, cx - a - e, J.y - 0.004, J.y + 0.004, -0.004, 0.006)]; // botão (lado esquerdo)
    const nao = (g) => g.index ? g.toNonIndexed() : g;
    const carc = mergeGeometries(pecas.map(nao), false); carc.applyMatrix4(M);
    const mats = this._matJanela || (this._matJanela = {
      carc: lv ? new THREE.MeshLambertMaterial({ color: 0x3a3f45 }) : new THREE.MeshStandardMaterial({ color: 0x3a3f45, roughness: 0.5, metalness: 0.45 }),
      vidro: new THREE.MeshBasicMaterial({ color: 0x9cc6da, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide }),
      ponto: new THREE.MeshBasicMaterial({ color: 0xff2a18, transparent: true, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }),
      brilho: new THREE.MeshBasicMaterial({ color: 0xff3a24, transparent: true, opacity: 0.28, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }) });
    if (!lv && !this.pbr?.has(mats.carc)) this._material(mats.carc); // reflexo do ambiente igual às armas
    const mc = new THREE.Mesh(carc, mats.carc); mc.name = 'mira_janela:' + aid; mc.userData.janela = 'carcaca'; meshes.push(mc);
    const zv = zf + J.teto * 0.5; // vidro dentro do aro da frente
    const gv = new THREE.PlaneGeometry(J.w, J.h); gv.translate(cx, J.y, zv); gv.applyMatrix4(M);
    const mv = new THREE.Mesh(gv, mats.vidro); mv.name = 'mira_vidro:' + aid; mv.userData.janela = 'vidro'; mv.renderOrder = 2; meshes.push(mv);
    // retícula: ponto (2 MOA, maior na pistola: o olho fica mais longe) e brilho; holo = ponto + círculo
    const r = (id.startsWith('pistola') ? 0.0013 : 0.0009) * (J.holo ? 0.8 : 1), zp = zv + 0.0004, ret = [];
    const disco = (rr) => { const g = new THREE.CircleGeometry(rr, 20); g.translate(cx, J.y, zp); return g; };
    ret.push(disco(r)); if (J.holo) { const g = new THREE.RingGeometry(J.anel - 0.0005, J.anel, 40); g.translate(cx, J.y, zp); ret.push(g); }
    const gp = mergeGeometries(ret.map(nao), false); gp.applyMatrix4(M);
    const mp = new THREE.Mesh(gp, mats.ponto); mp.name = 'mira_ponto_vidro:' + aid; mp.userData.janela = 'ponto'; mp.renderOrder = 4; meshes.push(mp);
    const gb = disco(r * 2.6); gb.translate(0, 0, -0.0001); gb.applyMatrix4(M);
    const mb = new THREE.Mesh(gb, mats.brilho); mb.name = 'mira_brilho:' + aid; mb.userData.janela = 'brilho'; mb.renderOrder = 3; meshes.push(mb);
    for (const m of meshes) m.userData.semPartes = true;
    return meshes;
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
    const janelas = [];
    const pivos = {}; for (const p of partes) if (MOVEIS.includes(p.nome)) pivos[p.nome] = new THREE.Vector3().setFromMatrixPosition(p.matriz); // v26: pivô = origem do nó da peça
    for (const s of SLOTS) {
      const aid = cfg[s]; if (!aid) continue;
      if (!ACESSORIOS[aid].visivel) continue; // carregador rápido: só muda os números
      const fonte = accs.get(`${aid}__${id}`) || accs.get(aid);
      if (!fonte) { avisos.push(`sem modelo: ${aid}`); continue; }
      if (!encaixes[s]) { avisos.push(`sem encaixe ${s} em ${id}`); continue; }
      if (JANELA[aid]) { janelas.push({ aid, matriz: encaixes[s].clone() }); continue; } // maos-v27: mira com janela de vidro (feita aqui, abaixo)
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
    for (const J of janelas) for (const mesh of this._janela(J.aid, id, J.matriz)) { grupo.add(mesh); triangulos += tri(mesh.geometry); }
    const pontos = {}; for (const [k, m] of Object.entries(encaixes)) { const o = new THREE.Object3D(); o.name = k; m.decompose(o.position, o.quaternion, o.scale); pontos[k] = o; }
    return { grupo, encaixes: pontos, triangulos, malhas: grupo.children.length, avisos };
  }
}
