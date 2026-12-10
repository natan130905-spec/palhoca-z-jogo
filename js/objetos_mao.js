// maos-v24 (assets v28, game/models/maos_v28/LEIA.md): objetos de mão com malha e textura de verdade, no lugar das formas feitas no código.
// - Taco e marreta: o .glb entra no grupo de player.viewModels() (bat = vm[0], ham = vm[1]) com escala 1 e sem rotação (mesmo espaço do
//   grupo antigo; os nós mao_direita/mao_esquerda batem com os p das pegadas 0 e 1 de maos.js). As formas antigas só somem quando o .glb chega.
// - Lata, garrafa (agua), maçã e bandagem: a malha fica presa ao osso item_<nome> das mãos (a origem do .glb = ponto de pega = origem do osso),
//   então aparece e some junto com o osso (escala 0 = escondido). O item antigo (dentro da malha das mãos) é recolhido a um ponto
//   (peso de pele 0: triângulos de área zero), na malha que estiver em uso (a V3 do Blender troca a malha e os ossos quando carrega).
// Mesmo carregador das armas (ModelosArmas: .glb.txt + imagens ao lado; Leve = Lambert com _leve_cor.jpg; Alto = PBR com o reflexo das armas).
import { ModelosArmas } from './armas_modelos.js';

export const ITENS_V28 = { lata: 'lata', agua: 'garrafa', maca: 'maca', bandagem: 'bandagem' }; // item de maos.js → arquivo
// contato.mjs (mão × item, limite 3 mm): a maçã nova tem covinhas e lóbulos um pouco maiores que a elipse antiga (dedo mínimo entrava 4,9 mm)
// e a garrafa, nervuras (polegar 3,4 mm): encolhe só o necessário, em volta do ponto de pega
export const AJUSTE_V28 = { maca: [0.93, 0.93, 0.93], agua: [0.96, 1, 0.96] };

// maos-v25 (pedido do usuário: "listras do taco fortes demais"): os veios escuros da textura v28 (cor do taco) são puxados 60 % para a
// cor média da madeira clara, uma vez, ao carregar. Só os tons médios (veio); a fita do cabo (bem escura) e o claro ficam iguais.
// Sem mexer no arquivo do asset (game/models/maos_v28). Desvio-padrão do brilho da textura Leve: 39 → 36 (veios bem mais suaves; a fita segura o valor).
export function suavizaVeio(g, k = 0.6) {
  const feitos = new Set();
  g.traverse(o => { const m = o.isMesh && o.material, t = m && m.map, im = t && t.image; if (!im || feitos.has(t) || !(im.width > 0)) return; feitos.add(t);
    try {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d', { willReadFrequently: true });
      x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
      let r = 0, gg = 0, b = 0, n = 0; // cor média da madeira clara (brilho > 150)
      for (let i = 0; i < p.length; i += 4) { const L = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; if (L > 150) { r += p[i]; gg += p[i + 1]; b += p[i + 2]; n++; } }
      if (!n) return; r /= n; gg /= n; b /= n;
      const ss = (a, z, v) => { const s = Math.min(1, Math.max(0, (v - a) / (z - a))); return s * s * (3 - 2 * s); };
      for (let i = 0; i < p.length; i += 4) { const L = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2], w = k * ss(62, 100, L) * (1 - ss(185, 215, L));
        if (w > 0) { p[i] += (r - p[i]) * w; p[i + 1] += (gg - p[i + 1]) * w; p[i + 2] += (b - p[i + 2]) * w; } }
      x.putImageData(d, 0, 0); t.image = c; t.needsUpdate = true; t.userData.veioSuave = k;
    } catch (e) { console.warn('taco: veio não suavizado', e); } });
}

export class ObjetosMao {
  constructor(player, maos, level, { itens = true } = {}) {
    this.P = player; this.maos = maos; this.nivel = level === 0 ? 'leve' : 'alto';
    this.M = new ModelosArmas(this.nivel, 'models/armas/', { txt: true, v25: null, forma: 'models/maos_v28/' });
    this.cenas = {}; this.prontos = 0; this.erros = []; this._ossos = null; this.itens = itens;
    this._mao('taco', player.vm[0]); this._mao('marreta', player.vm[1]);
    if (itens) for (const n in ITENS_V28) this._carrega(ITENS_V28[n]).then(c => { if (AJUSTE_V28[n]) c.scale.fromArray(AJUSTE_V28[n]); this.cenas[n] = c; this._ossos = null; }, () => {});
  }
  _carrega(nome) {
    return this.M.arma(nome).then(cena => { const g = cena.clone();
      g.traverse(o => { if (o.isMesh) { o.material = this.M._material(o.material); o.castShadow = o.receiveShadow = false; } });
      g.name = 'v28:' + nome; this.prontos++; return g; }, (e) => { this.erros.push(nome + ': ' + (e && e.message || e)); throw e; });
  }
  _mao(nome, grupo) {
    if (!grupo) return;
    this._carrega(nome).then(g => { if (nome === 'taco') suavizaVeio(g); for (const c of grupo.children) c.visible = false; grupo.add(g); }, () => {}); // falhou: fica a forma antiga
  }
  // a cada quadro: se a malha das mãos mudou (V2.1 → V3), prende os itens nos ossos novos e recolhe os itens antigos dessa malha
  quadro() {
    const H = this.maos; if (!H || !H.ossosList || !this.itens) return;
    if (this._ossos !== H.ossosList) {
      this._ossos = H.ossosList;
      for (const n in this.cenas) { const b = H.ossosList[H.itemOsso[n]]; if (!b) continue; const c = this.cenas[n];
        if (c.parent !== b) { c.removeFromParent(); b.add(c); } this._recolhe(H.mesh, H.itemOsso[n]); }
    }
    const vis = !!(H.mesh && H.mesh.visible); for (const n in this.cenas) this.cenas[n].visible = vis;
  }
  _recolhe(mesh, bi) {
    const g = mesh && mesh.geometry; if (!g || !g.attributes.skinIndex) return;
    const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let n = 0;
    for (let v = 0; v < si.count; v++) if (si.getX(v) === bi && sw.getX(v) > 0.99) { sw.setXYZW(v, 0, 0, 0, 0); n++; }
    if (n) sw.needsUpdate = true;
    if (n) (this.recolhidos || (this.recolhidos = {}))[bi] = n; // 2ª passada na mesma malha não acha nada (já recolhido)
  }
}
