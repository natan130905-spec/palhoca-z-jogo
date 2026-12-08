// Decoração densa · D0 — vértice compacto das malhas fundidas dos interiores (mobília, detalhe 3D, quintais) e dos caches `bufs`.
// Antes: 44 bytes por vértice (posição, normal, UV e cor em Float32). Agora: 25 bytes, sem shader novo e sem mudar a matriz:
//   posição Float32 ×3 (12 B, igual) · normal Int8 normalizado ×3 (3 B) · UV Uint16 normalizado ×2 (4 B) · cor meia-precisão ×3 (6 B).
// - Normal: n·127 arredondado (WebGL2 lê como n/127; erro ≤ 0,4% no cosseno da luz).
// - UV: u·65535 (os UV dos atlas ficam em 0..1, conferido no kit_node e na sonda do D0; passo 1/65535 ≪ 1 texel de 2048).
// - Cor: meia-precisão (HALF_FLOAT, Float16BufferAttribute do three) e não Uint8 como o plano dizia: o detalhe 3D tem cor de vértice
//   acima de 1 (até 1,06, que o Uint8 normalizado cortaria) e cores muito escuras (0,01–0,1: buracos e juntas), onde o passo de 1/255
//   linear vira 2–3 níveis de cor na tela (sRGB). Meia-precisão: erro relativo ≤ 0,05% → < 0,2 nível. Custa 1 B a mais que o plano.
// Só dados + three (quem chama passa THREE); as funções de conversão não dependem do three (testes no Node).

// float32 → float16 (bits), arredondando para o mais perto (valores normais e subnormais; sem NaN/infinito na entrada)
const _f = new Float32Array(1), _u = new Uint32Array(_f.buffer);
export function meia(v) {
  _f[0] = v; const x = _u[0], s = (x >>> 16) & 0x8000; let e = ((x >>> 23) & 0xff) - 127 + 15, m = x & 0x7fffff;
  if (e >= 31) return s | 0x7bff;                                   // maior valor finito (não acontece com cor)
  if (e <= 0) { if (e < -10) return s; m = (m | 0x800000) >> (1 - e); return s | ((m + 0x1000) >> 13); }
  const h = s | (e << 10) | (m >> 13); return (m & 0x1fff) > 0x1000 || ((m & 0x1fff) === 0x1000 && (h & 1)) ? h + 1 : h;
}
const _ft = new Float32Array(1), _ut = new Uint32Array(_ft.buffer);
export function deMeia(h) { const s = (h & 0x8000) << 16, e = (h >> 10) & 0x1f, m = h & 0x3ff;
  if (e === 0) return (s ? -1 : 1) * m * 5.960464477539063e-8;
  _ut[0] = s | ((e - 15 + 127) << 23) | (m << 13); return _ft[0]; }
export const q8 = (x) => Math.round((x > 1 ? 1 : x < -1 ? -1 : x) * 127);
export const qu16 = (u) => Math.round((u > 1 ? 1 : u < 0 ? 0 : u) * 65535);
export const BYTES_VERTICE = 25;

// buffers compactos de n vértices
export function bufQ(n) { return { pos: new Float32Array(n * 3), nor: new Int8Array(n * 3), uv: new Uint16Array(n * 2), cor: new Uint16Array(n * 3), n }; }
// converte buffers Float32 {pos, nor, uv, cor, n} (detalhe.js, quintal.js) para o formato compacto (a posição é a mesma)
export function quantizar(B, dst = bufQ(B.n), off = 0) {
  const n = B.n; dst.pos.set(B.pos.subarray(0, n * 3), off * 3);
  for (let i = 0, j = off * 3; i < n * 3; i++, j++) { dst.nor[j] = q8(B.nor[i]); dst.cor[j] = meia(B.cor[i]); }
  for (let i = 0, j = off * 2; i < n * 2; i++, j++) dst.uv[j] = qu16(B.uv[i]);
  return dst;
}
// malha fundida pré-alocada com N vértices no formato compacto (atributos dinâmicos; o desenho começa com 3 vértices nulos)
export function malhaQ(THREE, N) {
  const g = new THREE.BufferGeometry(), un = (a) => { a.setUsage(THREE.DynamicDrawUsage); return a; };
  const aPos = un(new THREE.BufferAttribute(new Float32Array(N * 3), 3));
  const aNor = un(new THREE.BufferAttribute(new Int8Array(N * 3), 3, true));
  const aUv = un(new THREE.BufferAttribute(new Uint16Array(N * 2), 2, true));
  const aCor = un(new THREE.Float16BufferAttribute(new Uint16Array(N * 3), 3));
  g.setAttribute('position', aPos); g.setAttribute('normal', aNor); g.setAttribute('uv', aUv); g.setAttribute('color', aCor);
  return { g, aPos, aNor, aUv, aCor };
}
// peça do kit (Float32) → buffers compactos com giro em y e escala (= copiarPeca do kit_moveis.js); devolve o novo deslocamento
export function copiarPecaQ(peca, dst, desl, t = {}) {
  const c = Math.cos(t.ry || 0), s = Math.sin(t.ry || 0), k = t.s || 1, X = t.x || 0, Y = t.y || 0, Z = t.z || 0;
  const { pos, nor, uv, cor } = peca, n = peca.vertices;
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = (desl + i) * 3, px = pos[a] * k, pz = pos[a + 2] * k;
    dst.pos[b] = px * c + pz * s + X; dst.pos[b + 1] = pos[a + 1] * k + Y; dst.pos[b + 2] = -px * s + pz * c + Z;
    dst.nor[b] = q8(nor[a] * c + nor[a + 2] * s); dst.nor[b + 1] = q8(nor[a + 1]); dst.nor[b + 2] = q8(-nor[a] * s + nor[a + 2] * c);
    dst.cor[b] = meia(cor[a]); dst.cor[b + 1] = meia(cor[a + 1]); dst.cor[b + 2] = meia(cor[a + 2]);
    dst.uv[(desl + i) * 2] = qu16(uv[i * 2]); dst.uv[(desl + i) * 2 + 1] = qu16(uv[i * 2 + 1]);
  }
  return desl + n;
}

// Malha fundida que CRESCE (e encolhe) sob demanda (D0): nasce com `ini` vértices e, quando a composição precisa de mais, troca a geometria por
// uma maior (×1,5, múltiplo de 4096, até o teto `cap` de sempre). A geometria velha é liberada (dispose: buffers da GPU e VAO).
// Não recompila nada (o programa depende do material e dos tipos dos atributos, que são os mesmos). Nunca encolhe.
// `s` é o sistema (mobília/detalhe/quintal) com s.mesh, s.cap, s.capAtual, s.aPos/aNor/aUv/aCor e s.stats.
// Também ENCOLHE (desde a medição do QA2: entrar num comércio/galpão levava a malha ao teto e ela ficava lá): se a composição usa menos
// de 1/3 do alocado por mais de 15 s desde a última troca, volta para 1,5 × o usado (nunca abaixo do tamanho inicial).
const ENCOLHE_MS = 15000;
export function crescer(THREE, s, n, agora = (typeof performance !== 'undefined' ? performance.now() : Date.now())) {
  let novo;
  // folga de 25% sobre o pedido (revisão do bloco 1): sem ela, um pedido > 1,5 × o atual alocava EXATAMENTE n e o próximo aumento pequeno
  // trocava a geometria de novo (cada troca reenvia o buffer inteiro para a GPU)
  if (n > s.capAtual) novo = Math.min(s.cap, Math.max(Math.ceil(n * 1.25 / 4096) * 4096, Math.ceil(s.capAtual * 1.5 / 4096) * 4096));
  else if (n * 3 < s.capAtual && s.capAtual > s.capIni && agora - (s._tTroca || 0) > ENCOLHE_MS) novo = Math.max(s.capIni, Math.ceil(n * 1.5 / 4096) * 4096);
  if (!novo || novo === s.capAtual) return false;
  const encolheu = novo < s.capAtual; s._tTroca = agora;
  const velha = s.mesh.geometry, { g, aPos, aNor, aUv, aCor } = malhaQ(THREE, novo);
  g.setDrawRange(velha.drawRange.start, Math.min(velha.drawRange.count, novo)); g.boundingSphere = velha.boundingSphere;
  s.mesh.geometry = g; velha.dispose();
  s.aPos = aPos; s.aNor = aNor; s.aUv = aUv; s.aCor = aCor; s.capAtual = novo;
  s.stats.capAtual = novo; if (encolheu) s.stats.encolhimentos = (s.stats.encolhimentos || 0) + 1; else { s.stats.crescimentos = (s.stats.crescimentos || 0) + 1; s.stats.capMax = Math.max(s.stats.capMax || 0, novo); }
  return true;
}
export const capInicial = (cap) => Math.min(cap, Math.ceil(cap / 4 / 4096) * 4096);
