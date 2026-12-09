// Mapa do celular (mapa-v1) — dados do mapa, sem desenho e sem Three.js (roda no navegador e no Node).
// Só LÊ os dados do jogo (map.json, grade do chão natureza_chao.png, natureza.json, praca.json); não muda nada neles.
//
// 1) numerarPredios(map): número estável de cada prédio (1…N), pela ORDEM DE LEITURA do mapa: faixas de 40 m de norte para sul,
//    dentro da faixa de oeste para leste (centro de área do prédio). Depende só do map.json: mesmo map.json = mesmos números.
// 2) detectarZonas(map, chao, ext): áreas vazias (mato, gramado, terra, pavimento sem nada em cima), com contorno (polígono que
//    segue a borda, com buracos), composição, árvores/carros dentro, rua mais próxima e uma sugestão de uso. Determinístico.
//    É usado só pela ferramenta de documentação (tools/mapa) e pelo modo de revisão escondido do celular (?revisao=1).
//
// Mundo: x = leste, z = sul (norte = −z), metros, origem no centro do recorte (map.size).

// ---------------------------------------------------------------- utilidades
export function centroPoligono(p) {
  let a = 0, cx = 0, cz = 0;
  for (let i = 0, n = p.length; i < n; i++) {
    const [x0, z0] = p[i], [x1, z1] = p[(i + 1) % n], c = x0 * z1 - x1 * z0;
    a += c; cx += (x0 + x1) * c; cz += (z0 + z1) * c;
  }
  if (Math.abs(a) < 1e-9) { let sx = 0, sz = 0; for (const q of p) { sx += q[0]; sz += q[1]; } return [sx / p.length, sz / p.length, 0]; }
  return [cx / (3 * a), cz / (3 * a), Math.abs(a / 2)];
}
export function dentroPoligono(x, z, p) {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, zi] = p[i], [xj, zj] = p[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) d = !d;
  }
  return d;
}
function distSeg2(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az, l = dx * dx + dz * dz;
  let t = l > 0 ? ((px - ax) * dx + (pz - az) * dz) / l : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
  const ex = ax + dx * t - px, ez = az + dz * t - pz; return ex * ex + ez * ez;
}

// ---------------------------------------------------------------- 1. números dos prédios
export const FAIXA_NUMEROS = 40; // metros por faixa de leitura (norte → sul)
export function numerarPredios(map) {
  const B = map.buildings, H = map.size[1], n = B.length;
  const cen = new Float64Array(n * 3), ordem = [];
  for (let i = 0; i < n; i++) { const c = centroPoligono(B[i].p); cen[i * 3] = c[0]; cen[i * 3 + 1] = c[1]; cen[i * 3 + 2] = c[2]; ordem.push(i); }
  const faixa = (i) => Math.floor((cen[i * 3 + 1] + H / 2) / FAIXA_NUMEROS);
  ordem.sort((a, b) => faixa(a) - faixa(b) || cen[a * 3] - cen[b * 3] || a - b);
  const num = new Int32Array(n); ordem.forEach((i, k) => { num[i] = k + 1; });
  return { num, ordem, cen };
}

// ---------------------------------------------------------------- 2. zonas vazias
// Tipos da grade do chão (natureza_chao.png, passo 2 m): 0 nada (prédio, rua, calçada, cimentado, água), 1 gramado, 2 baldio
// (terra com capim), 3 mato alto, 4 terra, 5 margem de rio. Aqui viram: gramado, terra, mato, pavimento (0 fora de prédio, rua,
// calçada, rio e praça = cimentado/estacionamento/quadra sem nada em cima).
export const TIPOS_ZONA = ['mato', 'gramado', 'terra', 'pavimento'];
export const PARAM_ZONAS = {
  afastPredio: 5,       // m: o que fica a menos disso de um prédio é quintal/entorno da casa, não zona
  calcada: 2.5,         // m de calçada de cada lado da rua (a largura da rua vem do map.json)
  margemRio: 1.5,       // m além da metade da largura do rio
  areaMinVerde: 200,    // m² mínimos de uma zona com chão de terra/mato/grama
  areaMinPav: 400,      // m² mínimos de uma zona só de pavimento
  aberturaVerde: 1,     // células (2 m) de "abertura" (tira tiras finas) do chão de terra/mato/grama
  aberturaPav: 2,       // idem do pavimento (tira calçadas e faixas de cimentado junto das casas)
  simplificar: 0.9,     // m de tolerância do contorno (Douglas-Peucker)
  faixaZonas: 100,      // m por faixa de leitura dos números das zonas (norte → sul, oeste → leste)
};

export function detectarZonas(map, chao, ext = {}) {
  const P = { ...PARAM_ZONAS, ...(ext.param || {}) };
  const { nx, nz, p: passo, a: tipo } = chao, N = nx * nz;
  const W = map.size[0], H = map.size[1], ox = -W / 2, oz = -H / 2;
  const cxOf = (i) => ox + (i + 0.5) * passo, czOf = (j) => oz + (j + 0.5) * passo;
  const celula = (x, z) => { const i = Math.floor((x - ox) / passo), j = Math.floor((z - oz) / passo); return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i; };
  // pinta células cujo centro cai numa faixa de raio r em volta de uma polilinha
  const faixa = (m, pts, r) => {
    const r2 = r * r;
    for (let s = 0; s + 1 < pts.length; s++) {
      const [ax, az] = pts[s], [bx, bz] = pts[s + 1];
      const i0 = Math.max(0, Math.floor((Math.min(ax, bx) - r - ox) / passo)), i1 = Math.min(nx - 1, Math.floor((Math.max(ax, bx) + r - ox) / passo));
      const j0 = Math.max(0, Math.floor((Math.min(az, bz) - r - oz) / passo)), j1 = Math.min(nz - 1, Math.floor((Math.max(az, bz) + r - oz) / passo));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (distSeg2(cxOf(i), czOf(j), ax, az, bx, bz) <= r2) m[j * nx + i] = 1;
    }
  };
  const poligono = (m, pts) => {
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const [x, z] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const i0 = Math.max(0, Math.floor((x0 - ox) / passo)), i1 = Math.min(nx - 1, Math.floor((x1 - ox) / passo));
    const j0 = Math.max(0, Math.floor((z0 - oz) / passo)), j1 = Math.min(nz - 1, Math.floor((z1 - oz) / passo));
    let algum = false;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (dentroPoligono(cxOf(i), czOf(j), pts)) { m[j * nx + i] = 1; algum = true; }
    if (!algum) { const k = celula((x0 + x1) / 2, (z0 + z1) / 2); if (k >= 0) m[k] = 1; } // prédio menor que a célula
  };
  // 1. o que tem em cima: prédios, ruas + calçadas, rios, praça
  const pred = new Uint8Array(N), ocup = new Uint8Array(N);
  for (const b of map.buildings) poligono(pred, b.p);
  for (const r of map.roads) faixa(ocup, r[2], r[1] / 2 + P.calcada);
  for (const rio of ext.rios || []) faixa(ocup, rio.p, rio.w / 2 + P.margemRio);
  for (const pi of (ext.praca && ext.praca.piso) || []) if (pi.p && pi.p.length > 2) poligono(ocup, pi.p);
  // 2. distância até o prédio mais próximo (chanfro 3-4, em metros)
  const INF = 1e9, dist = new Float32Array(N);
  for (let k = 0; k < N; k++) dist[k] = pred[k] ? 0 : INF;
  const d1 = passo, d2 = passo * Math.SQRT2;
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; let d = dist[k];
    if (i > 0 && dist[k - 1] + d1 < d) d = dist[k - 1] + d1;
    if (j > 0) { if (dist[k - nx] + d1 < d) d = dist[k - nx] + d1; if (i > 0 && dist[k - nx - 1] + d2 < d) d = dist[k - nx - 1] + d2; if (i < nx - 1 && dist[k - nx + 1] + d2 < d) d = dist[k - nx + 1] + d2; }
    dist[k] = d; }
  for (let j = nz - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; let d = dist[k];
    if (i < nx - 1 && dist[k + 1] + d1 < d) d = dist[k + 1] + d1;
    if (j < nz - 1) { if (dist[k + nx] + d1 < d) d = dist[k + nx] + d1; if (i < nx - 1 && dist[k + nx + 1] + d2 < d) d = dist[k + nx + 1] + d2; if (i > 0 && dist[k + nx - 1] + d2 < d) d = dist[k + nx - 1] + d2; }
    dist[k] = d; }
  // 3. tipo de cada célula: 1 mato, 2 gramado, 3 terra, 4 pavimento (0 = não é zona)
  const cls = new Uint8Array(N);
  for (let k = 0; k < N; k++) {
    if (pred[k] || dist[k] < P.afastPredio) continue;
    const t = tipo[k];
    if (t === 3 || t === 5) cls[k] = 1; else if (t === 1) cls[k] = 2; else if (t === 2 || t === 4) cls[k] = 3;
    else if (t === 0 && !ocup[k]) cls[k] = 4;
    if (ocup[k] && cls[k] !== 1) cls[k] = 0; // rua/calçada/rio/praça por cima (o mato da margem do rio fica)
  }
  // 4. abertura (erosão + dilatação dentro do candidato): tira tiras finas e quinas soltas
  const abrir = (m, r) => {
    let a = m;
    for (let s = 0; s < r; s++) { const b = new Uint8Array(N);
      for (let j = 1; j < nz - 1; j++) for (let i = 1; i < nx - 1; i++) { const k = j * nx + i; b[k] = a[k] && a[k - 1] && a[k + 1] && a[k - nx] && a[k + nx] ? 1 : 0; } a = b; }
    for (let s = 0; s < r; s++) { const b = Uint8Array.from(a);
      for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; if (a[k] || !m[k]) continue;
        if ((i > 0 && a[k - 1]) || (i < nx - 1 && a[k + 1]) || (j > 0 && a[k - nx]) || (j < nz - 1 && a[k + nx])) b[k] = 1; } a = b; }
    return a;
  };
  const verde = new Uint8Array(N), pav = new Uint8Array(N);
  for (let k = 0; k < N; k++) { if (cls[k] >= 1 && cls[k] <= 3) verde[k] = 1; else if (cls[k] === 4) pav[k] = 1; }
  const v2 = abrir(verde, P.aberturaVerde), p2 = abrir(pav, P.aberturaPav), cand = new Uint8Array(N);
  for (let k = 0; k < N; k++) cand[k] = v2[k] || p2[k] ? 1 : 0;
  // 5. componentes (4 vizinhos)
  const lab = new Int32Array(N), fila = new Int32Array(N), comps = [];
  for (let k0 = 0; k0 < N; k0++) {
    if (!cand[k0] || lab[k0]) continue;
    const id = comps.length + 1; let ini = 0, fim = 0; fila[fim++] = k0; lab[k0] = id;
    const c = { id, cel: [], conta: [0, 0, 0, 0, 0] };
    while (ini < fim) { const k = fila[ini++]; c.cel.push(k); c.conta[cls[k]]++;
      const i = k % nx, j = (k - i) / nx;
      if (i > 0 && cand[k - 1] && !lab[k - 1]) { lab[k - 1] = id; fila[fim++] = k - 1; }
      if (i < nx - 1 && cand[k + 1] && !lab[k + 1]) { lab[k + 1] = id; fila[fim++] = k + 1; }
      if (j > 0 && cand[k - nx] && !lab[k - nx]) { lab[k - nx] = id; fila[fim++] = k - nx; }
      if (j < nz - 1 && cand[k + nx] && !lab[k + nx]) { lab[k + nx] = id; fila[fim++] = k + nx; } }
    comps.push(c);
  }
  const ac = passo * passo;
  const boas = comps.filter(c => { const area = c.cel.length * ac, pavA = c.conta[4] * ac; return area - pavA >= P.areaMinVerde || (area >= P.areaMinPav && pavA >= area / 2); });
  // 6. contorno, centro, composição e o que tem dentro
  const arv = [];
  for (const t of map.trees || []) arv.push(t[0], t[1]);
  for (const t of ext.arvores || []) arv.push(t[0], t[1]);
  const novoLab = new Int32Array(N), zonas = [];
  boas.forEach((c, n) => { for (const k of c.cel) novoLab[k] = n + 1; });
  boas.forEach((c, n) => {
    let sx = 0, sz = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const k of c.cel) { const i = k % nx, j = (k - i) / nx, x = cxOf(i), z = czOf(j); sx += x; sz += z; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const area = c.cel.length * ac, comp = { mato: c.conta[1] * ac / area, gramado: c.conta[2] * ac / area, terra: c.conta[3] * ac / area, pavimento: c.conta[4] * ac / area };
    const tipoZ = TIPOS_ZONA.reduce((a, b) => comp[b] > comp[a] ? b : a, 'mato');
    let cx = sx / c.cel.length, cz = sz / c.cel.length;
    if (novoLab[celula(cx, cz)] !== n + 1) { // centro fora da zona (forma de L, anel): usa a célula da zona mais perto do centro
      let best = 1e18, bk = c.cel[0]; for (const k of c.cel) { const i = k % nx, j = (k - i) / nx, d = (cxOf(i) - cx) ** 2 + (czOf(j) - cz) ** 2; if (d < best) { best = d; bk = k; } }
      const i = bk % nx, j = (bk - i) / nx; cx = cxOf(i); cz = czOf(j);
    }
    zonas.push({ lab: n + 1, tipo: tipoZ, area: Math.round(area), cx: +cx.toFixed(1), cz: +cz.toFixed(1), caixa: [x0 - passo / 2, z0 - passo / 2, x1 + passo / 2, z1 + passo / 2].map(v => +v.toFixed(1)),
      comp, arvores: 0, carros: 0, rua: '', distRua: 0, aneis: contornos(novoLab, nx, nz, n + 1, c.cel, ox, oz, passo, P.simplificar) });
  });
  for (let k = 0; k < arv.length; k += 2) { const c = celula(arv[k], arv[k + 1]); if (c >= 0 && novoLab[c]) zonas[novoLab[c] - 1].arvores++; }
  for (const car of map.cars || []) { const c = celula(car[0], car[1]); if (c >= 0 && novoLab[c]) zonas[novoLab[c] - 1].carros++; }
  for (const z of zonas) { // rua com nome mais próxima do centro
    let best = 1e18, nome = '';
    for (const r of map.roads) { if (!r[3]) continue; const pts = r[2]; for (let s = 0; s + 1 < pts.length; s++) { const d = distSeg2(z.cx, z.cz, pts[s][0], pts[s][1], pts[s + 1][0], pts[s + 1][1]); if (d < best) { best = d; nome = r[3]; } } }
    z.rua = nome; z.distRua = Math.round(Math.sqrt(best));
  }
  // 7. números (ordem de leitura) e sugestão
  const H2 = H / 2;
  zonas.sort((a, b) => Math.floor((a.cz + H2) / P.faixaZonas) - Math.floor((b.cz + H2) / P.faixaZonas) || a.cx - b.cx || a.cz - b.cz);
  const porLab = new Int32Array(zonas.length + 1);
  zonas.forEach((z, k) => { z.n = k + 1; z.id = 'Z' + (k + 1); porLab[z.lab] = k + 1; z.hoje = descreverHoje(z); z.sugestao = sugerir(z, ext); });
  const rotulo = new Int32Array(N); for (let k = 0; k < N; k++) if (novoLab[k]) rotulo[k] = porLab[novoLab[k]];
  for (const z of zonas) delete z.lab;
  return { zonas, rotulo, cls, nx, nz, passo, ox, oz, param: P };
}

const pct = (v) => Math.round(v * 100) + '%';
function descreverHoje(z) {
  const partes = [];
  const nomes = { mato: 'mato', gramado: 'gramado', terra: 'terra/capim baixo', pavimento: 'cimentado/asfalto sem nada' };
  for (const t of TIPOS_ZONA.slice().sort((a, b) => z.comp[b] - z.comp[a])) if (z.comp[t] >= 0.1) partes.push(`${nomes[t]} ${pct(z.comp[t])}`);
  let s = partes.join(', ');
  s += z.arvores ? `; ${z.arvores} árvore${z.arvores > 1 ? 's' : ''}` : '; sem árvores';
  if (z.carros) s += `; ${z.carros} carro${z.carros > 1 ? 's' : ''}`;
  return s;
}
// sugestão automática (ponto de partida para o responsável decidir; não é decisão)
function sugerir(z, ext) {
  const a = z.area, c = z.comp, perto = ext.praca && ext.praca.eixo && Math.hypot(z.cx - ext.praca.eixo.o[0], z.cz - ext.praca.eixo.o[1]) < 160;
  if (c.pavimento >= 0.5) return z.carros ? 'estacionamento (já tem carros): manter, pôr lixeira e poste' : a > 1500 ? 'estacionamento ou feira (barracas)' : 'pátio cimentado: bancos de prefeitura, lixeira, poste';
  if (c.mato >= 0.6 && a >= 5000) return 'mata/mato fechado: manter (área natural), trilha de terra e cerca na beira da rua';
  if (c.mato >= 0.5) return a >= 1500 ? 'terreno baldio com mato alto: mato, entulho, cerca de arame' : 'mato alto: moita, entulho, placa "vende-se"';
  if (perto && a < 4000) return 'pracinha com bancos de prefeitura, lixeiras e postes (perto da Praça 7 de Setembro)';
  if (c.gramado >= 0.5) return a >= 3000 ? 'parque: gramado, árvores, bancos, caminhos, parquinho' : 'praça de bairro: bancos de prefeitura, árvores e lixeira';
  if (a >= 3000) return 'campinho de terra (traves) ou terreno baldio cercado';
  return 'terreno baldio: capim, entulho, muro baixo; ou praça pequena com bancos';
}

// contornos de uma zona: anéis em metros (o 1º é o de fora; os outros são buracos), simplificados
function contornos(lab, nx, nz, id, cel, ox, oz, passo, tol) {
  const em = (i, j) => i >= 0 && j >= 0 && i < nx && j < nz && lab[j * nx + i] === id;
  const V = nx + 1, saida = new Map(); // vértice → lista de arestas [destino, dx, dz]
  const add = (i0, j0, i1, j1) => { const k = j0 * V + i0; let l = saida.get(k); if (!l) saida.set(k, l = []); l.push([j1 * V + i1, i1 - i0, j1 - j0]); };
  for (const k of cel) { const i = k % nx, j = (k - i) / nx;
    if (!em(i, j - 1)) add(i, j, i + 1, j); if (!em(i + 1, j)) add(i + 1, j, i + 1, j + 1);
    if (!em(i, j + 1)) add(i + 1, j + 1, i, j + 1); if (!em(i - 1, j)) add(i, j + 1, i, j); }
  const aneis = [];
  for (const [k0, l0] of saida) {
    while (l0.length) {
      const anel = []; let k = k0, e = l0.pop();
      for (;;) {
        anel.push(k); k = e[0]; if (k === k0) break; // fecha ao voltar ao início
        const l = saida.get(k); if (!l || !l.length) break;
        let bi = 0, bc = -9; for (let q = 0; q < l.length; q++) { const c = e[1] * l[q][2] - e[2] * l[q][1]; if (c > bc) { bc = c; bi = q; } } // na quina dupla vira para o lado da zona
        e = l.splice(bi, 1)[0];
      }
      if (anel.length >= 4) aneis.push(anel.map(v => { const i = v % V, j = (v - i) / V; return [ox + i * passo, oz + j * passo]; }));
    }
  }
  const area = (r) => { let s = 0; for (let q = 0; q < r.length; q++) { const a = r[q], b = r[(q + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
  const fora = aneis.filter(r => area(r) > 0).sort((a, b) => area(b) - area(a)), buracos = aneis.filter(r => area(r) < -16).sort((a, b) => area(a) - area(b));
  return [...fora, ...buracos].map(r => simplificar(r, tol).map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]));
}
function simplificar(r, tol) {
  // tira pontos colineares, depois Douglas-Peucker no anel fechado (âncoras: 1º ponto e o mais distante dele)
  let q = r.filter((p, i) => { const a = r[(i - 1 + r.length) % r.length], b = r[(i + 1) % r.length]; return (p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0]) !== 0; });
  if (q.length < 4) return q;
  let far = 0, fd = -1; for (let i = 1; i < q.length; i++) { const d = (q[i][0] - q[0][0]) ** 2 + (q[i][1] - q[0][1]) ** 2; if (d > fd) { fd = d; far = i; } }
  const dp = (pts) => { if (pts.length < 3) return pts; const a = pts[0], b = pts[pts.length - 1]; let mi = 0, md = -1;
    for (let i = 1; i < pts.length - 1; i++) { const d = distSeg2(pts[i][0], pts[i][1], a[0], a[1], b[0], b[1]); if (d > md) { md = d; mi = i; } }
    if (md <= tol * tol) return [a, b]; const l = dp(pts.slice(0, mi + 1)), rr = dp(pts.slice(mi)); return l.slice(0, -1).concat(rr); };
  const s1 = dp(q.slice(0, far + 1)), s2 = dp(q.slice(far).concat([q[0]]));
  const out = s1.slice(0, -1).concat(s2.slice(0, -1));
  return out.length >= 3 ? out : q;
}
