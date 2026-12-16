// Carro base (sedã compacto genérico, sem marca, placa em branco) — feito em código, low-poly (~500 triângulos).
// Usado de 2 jeitos:
//  1. `pecasCarro()` → peças separadas com pivô (carroceria, 4 rodas no centro da roda, 4 portas na dobradiça, tampa do porta-malas na
//     dobradiça). `test/apocalipse/exportar_carro.mjs` grava isto em game/models/carros/carro_base.glb para o agente de veículos.
//  2. `geoCarroUnico()` → tudo numa malha só (atributo aParte = código da peça) para a camada apocalipse desenhar dezenas de carcaças
//     numa chamada de desenho, com amassado/vidro quebrado/pneu murcho/porta aberta feitos no shader por instância.
// Eixos: frente = +z, cima = +y, lado esquerdo (motorista no Brasil) = +x. Chão em y = 0. Medidas em metros.
import * as THREE from 'three';

export const CARRO = { comp: 4.2, larg: 1.76, alt: 1.42, entreEixos: 2.5, rodaR: 0.31, rodaL: 0.2, rodaX: 0.77, rodaZ: 1.25 };
// códigos de peça (aParte)
export const PARTE = { pintura: 0, vidro: 1, pneu: 2, interior: 3, porta_de: 4, porta_dd: 5, porta_te: 6, porta_td: 7, tampa_mala: 8, aro: 9, farol: 10, lanterna: 11, plastico: 12, placa: 13 };
// cores de base por peça (a pintura é branca: a cor do carro vem da instância/material)
const COR = { 0: [1, 1, 1], 1: [0.16, 0.19, 0.22], 2: [0.07, 0.07, 0.07], 3: [0.05, 0.05, 0.05], 4: [1, 1, 1], 5: [1, 1, 1], 6: [1, 1, 1], 7: [1, 1, 1], 8: [1, 1, 1],
  9: [0.55, 0.56, 0.58], 10: [0.92, 0.9, 0.78], 11: [0.65, 0.08, 0.06], 12: [0.14, 0.14, 0.15], 13: [0.9, 0.9, 0.88] };

// perfil lateral (z, y) da parte de baixo, com caixas de roda
function perfilBaixo() {
  const { rodaZ } = CARRO, a = 0.37, s = new THREE.Shape();
  s.moveTo(-2.1, 0.3); s.lineTo(-rodaZ - a, 0.3); s.absarc(-rodaZ, 0.31, a, Math.PI, 0, true); s.lineTo(rodaZ - a, 0.3); s.absarc(rodaZ, 0.31, a, Math.PI, 0, true);
  s.lineTo(2.1, 0.3); s.lineTo(2.14, 0.55); s.lineTo(2.06, 0.78); s.lineTo(0.95, 0.9); s.lineTo(-1.4, 0.92); s.lineTo(-2.06, 0.88); s.lineTo(-2.13, 0.6); s.lineTo(-2.1, 0.3);
  return s;
}
function perfilCabine() { const s = new THREE.Shape(); s.moveTo(0.95, 0.89); s.lineTo(0.2, 1.4); s.lineTo(-0.95, 1.42); s.lineTo(-1.42, 0.91); s.lineTo(0.95, 0.89); return s; }
// extrusão do perfil (z, y) na largura (eixo x), centrada
function extrusao(shape, larg, seg = 3) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: larg, bevelEnabled: false, curveSegments: seg });
  g.rotateY(-Math.PI / 2); g.translate(larg / 2, 0, 0); return g.index ? g.toNonIndexed() : g;
}
const caixa = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z).toNonIndexed();

// lista de peças: { nome, parte, geo (no espaço do carro), pivo: [x, y, z] }
export function pecasCarro() {
  const C = CARRO, P = PARTE, out = [];
  const add = (nome, parte, geo, pivo = [0, 0, 0]) => { out.push({ nome, parte, geo, pivo }); return geo; };
  // carroceria de baixo (pintura)
  add('carroceria', P.pintura, extrusao(perfilBaixo(), C.larg - 0.04, 3));
  // cabine: teto = pintura, o resto (laterais, para-brisa, vigia) = vidro — separa por normal de cada triângulo
  { const g = extrusao(perfilCabine(), 1.48, 1), pos = g.attributes.position, n = pos.count / 3, teto = [], vid = [];
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < n; t++) { a.fromBufferAttribute(pos, t * 3); b.fromBufferAttribute(pos, t * 3 + 1); c.fromBufferAttribute(pos, t * 3 + 2);
      const nn = b.clone().sub(a).cross(c.clone().sub(a)).normalize(); (nn.y > 0.95 ? teto : vid).push(t); }
    const sub = (lista) => { const p = new Float32Array(lista.length * 9); lista.forEach((t, i) => { for (let k = 0; k < 9; k++) p[i * 9 + k] = pos.array[t * 9 + k]; });
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(p, 3)); gg.computeVertexNormals(); return gg; };
    add('teto', P.pintura, sub(teto)); add('vidros', P.vidro, sub(vid)); }
  // colunas A, B, C (pintura, um pouco para fora do vidro) e retrovisores
  for (const sx of [1, -1]) {
    const x = sx * 0.755;
    const col = (z0, y0, z1, y1) => { const L = Math.hypot(z1 - z0, y1 - y0), g = new THREE.BoxGeometry(0.05, L, 0.09); g.rotateX(Math.atan2(z1 - z0, y1 - y0)); g.translate(x, (y0 + y1) / 2, (z0 + z1) / 2); return g.toNonIndexed(); };
    add('coluna', P.pintura, col(0.93, 0.9, 0.2, 1.4)); add('coluna', P.pintura, col(-0.25, 0.9, -0.25, 1.41)); add('coluna', P.pintura, col(-1.4, 0.92, -0.95, 1.42));
    add('retrovisor', P.plastico, caixa(0.14, 0.09, 0.12, sx * 0.93, 0.98, 0.78));
  }
  // interior escuro (aparece quando o vidro quebra) e bancos simples
  add('interior', P.interior, caixa(1.36, 0.42, 1.15, 0, 1.11, -0.375));
  // para-choques, faróis, lanternas, placas em branco
  add('parachoque', P.plastico, caixa(1.72, 0.2, 0.14, 0, 0.42, 2.12)); add('parachoque', P.plastico, caixa(1.72, 0.2, 0.14, 0, 0.42, -2.12));
  for (const sx of [1, -1]) { add('farol', P.farol, caixa(0.36, 0.12, 0.06, sx * 0.62, 0.68, 2.1)); add('lanterna', P.lanterna, caixa(0.34, 0.12, 0.06, sx * 0.62, 0.72, -2.11)); }
  add('placa', P.placa, caixa(0.4, 0.13, 0.02, 0, 0.42, 2.2)); add('placa', P.placa, caixa(0.4, 0.13, 0.02, 0, 0.62, -2.15));
  // portas (painel fino por fora da lateral; pivô na dobradiça = borda da frente, meia altura)
  const xP = C.larg / 2 + 0.005;
  for (const [nome, parte, sx, z0, z1] of [['porta_de', P.porta_de, 1, -0.06, 0.86], ['porta_dd', P.porta_dd, -1, -0.06, 0.86], ['porta_te', P.porta_te, 1, -0.86, -0.08], ['porta_td', P.porta_td, -1, -0.86, -0.08]])
    add(nome, parte, caixa(0.04, 0.56, z1 - z0, sx * xP, 0.62, (z0 + z1) / 2), [sx * xP, 0.62, z1]);
  // tampa do porta-malas (pivô na borda de dentro, junto da vigia)
  add('tampa_mala', P.tampa_mala, caixa(1.6, 0.04, 0.64, 0, 0.93, -1.74), [0, 0.93, -1.42]);
  // rodas: pneu (lateral do cilindro) + aro (tampas); pivô no centro
  for (const [nome, sx, sz] of [['roda_de', 1, 1], ['roda_dd', -1, 1], ['roda_te', 1, -1], ['roda_td', -1, -1]]) {
    const x = sx * C.rodaX, z = sz * C.rodaZ, y = C.rodaR, cil = new THREE.CylinderGeometry(C.rodaR, C.rodaR, C.rodaL, 10, 1);
    cil.rotateZ(Math.PI / 2); cil.translate(x, y, z); const g = cil.toNonIndexed();
    // grupos do cilindro: 0 lateral (pneu), 1 e 2 tampas (aro)
    const gr = cil.groups, pos = g.attributes.position, pn = [], ar = [];
    for (const { start, count, materialIndex } of gr) for (let i = start; i < start + count; i++) (materialIndex === 0 ? pn : ar).push(i);
    const sub = (idx) => { const p = new Float32Array(idx.length * 3); idx.forEach((v, i) => { p[i * 3] = pos.getX(v); p[i * 3 + 1] = pos.getY(v); p[i * 3 + 2] = pos.getZ(v); });
      const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(p, 3)); gg.computeVertexNormals(); return gg; };
    add(nome, P.pneu, sub(pn), [x, y, z]); add(nome + '_aro', P.aro, sub(ar), [x, y, z]);
  }
  for (const p of out) { if (!p.geo.attributes.normal) p.geo.computeVertexNormals(); uvCarro(p.geo, p.parte); }
  return out;
}
// UV no padrão das células de carro do atlas da camada: 0–0,72 pintura (barro embaixo), 0,76–0,98 vidro; o resto no meio da pintura
function uvCarro(g, parte) {
  const pos = g.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i), y = pos.getY(i), x = pos.getX(i);
    let u, v;
    if (parte === PARTE.vidro) { u = 0.77 + ((z + 1.5) / 2.6) * 0.2; v = Math.min(1, Math.max(0, (y - 0.85) / 0.6)); }
    else if (parte === PARTE.pintura || (parte >= 4 && parte <= 8)) { u = 0.02 + ((z + (Math.abs(x) > 0.8 ? 0 : x * 0.3) + 2.15) / 4.3) * 0.68; v = Math.min(1, Math.max(0, (y - 0.25) / 1.2)); }
    else { u = 0.36; v = 0.55; }
    uv[i * 2] = u; uv[i * 2 + 1] = v; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
// tudo numa malha (camada apocalipse): position, normal, uv, color (cor de base da peça) e aParte
export function geoCarroUnico() {
  const ps = pecasCarro(); let n = 0; for (const p of ps) n += p.geo.attributes.position.count;
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3), U = new Float32Array(n * 2), Cc = new Float32Array(n * 3), A = new Float32Array(n);
  let o = 0;
  for (const p of ps) { const g = p.geo, c = g.attributes.position.count, cor = COR[p.parte];
    P.set(g.attributes.position.array, o * 3); N.set(g.attributes.normal.array, o * 3); U.set(g.attributes.uv.array, o * 2);
    for (let i = 0; i < c; i++) { Cc.set(cor, (o + i) * 3); A[o + i] = p.parte; } o += c; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  g.setAttribute('color', new THREE.BufferAttribute(Cc, 3)); g.setAttribute('aParte', new THREE.BufferAttribute(A, 1));
  g.computeBoundingSphere(); return g;
}
// cena com nós separados (para exportar): cada peça vira um nó no pivô; peças de mesmo nome e material viram uma malha só
export function cenaCarroBase(corPintura = 0xb8bcc0) {
  const mats = {}, mat = (parte) => {
    const k = parte >= 4 && parte <= 8 ? 0 : parte; if (mats[k]) return mats[k];
    const nomes = { 0: 'pintura', 1: 'vidro', 2: 'pneu', 3: 'interior', 9: 'aro', 10: 'farol', 11: 'lanterna', 12: 'plastico', 13: 'placa' };
    const c = k === 0 ? corPintura : new THREE.Color(...COR[k]);
    const m = new THREE.MeshStandardMaterial({ name: nomes[k], color: c, roughness: k === 1 ? 0.15 : k === 9 ? 0.4 : 0.7, metalness: k === 9 || k === 0 ? 0.3 : 0, transparent: k === 1, opacity: k === 1 ? 0.75 : 1 });
    return (mats[k] = m);
  };
  const raiz = new THREE.Group(); raiz.name = 'carro_base';
  const corpo = new THREE.Group(); corpo.name = 'carroceria'; raiz.add(corpo);
  const grupos = new Map();
  for (const p of pecasCarro()) {
    const movel = p.nome.startsWith('porta_') || p.nome === 'tampa_mala' || p.nome.startsWith('roda_');
    const nomeNo = movel ? p.nome.replace('_aro', '') : 'carroceria';
    let no = grupos.get(nomeNo);
    if (!no) { if (nomeNo === 'carroceria') no = corpo; else { no = new THREE.Group(); no.name = nomeNo; no.position.set(...p.pivo); raiz.add(no); } grupos.set(nomeNo, no); }
    const g = p.geo.clone(); if (no !== corpo) g.translate(-no.position.x, -no.position.y, -no.position.z);
    const m = new THREE.Mesh(g, mat(p.parte)); m.name = nomeNo + '_' + mat(p.parte).name; no.add(m);
  }
  return raiz;
}
