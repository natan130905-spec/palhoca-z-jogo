// Etapa 5 — Plantas dos prédios (PLANO §1–4): cômodos, divisórias com portas, corredor, escada em L e vão na laje.
// Só dados (sem three.js): roda no navegador e no Node. Determinístico pelo id do prédio (semente própria INT_SEED):
// não usa o sorteio da cidade (`rnd` de genBuilding), não depende da qualidade gráfica, da ordem de geração nem do que
// já foi quebrado (lê a estrutura original das peças, vivas ou mortas).
// Tudo no referencial da casa: s = eixo u (aresta mais longa), t = eixo v (perpendicular), como em genBuilding (`b.info`).
// Mesas e caixas são ÂNCORAS: a planta é desenhada em volta delas (as mesas não mudam: g1/g2/h1 iguais).

export const INT_SEED = 0x1a7e5101;
export const PLANTA_VER = 1;
const G = 0.2, RAD = 0.33, RAD2 = 0.43, LOST_MAX = 0.1;   // grade 0,2 m e raio do jogador (régua do g2); RAD2: folga extra em volta de mesas/caixas/escada
const SEP = 0.95;                                // divisória a ≥ 0,95 m de mesa, caixa e vão de escada (sem fresta onde o jogador mal passa)
const WT = 0.22;                                // espessura da parede externa (houses.js)
const IW = 0.07;                                // meia espessura da parede interna existente (0,14 m)
export const ESP = 0.10;                        // espessura das divisórias novas
export const LARG = 1.0;                        // vão das portas internas (o jogador tem 0,66 m de diâmetro; folga p/ a grade girada)
const SEG_PORTA = LARG / 0.4;                   // largura do painel com porta (furo do modelo T.door = 40% da largura)
const COLS = { door: [[-0.35, 0, 0, 0.15, 0.5, 0.5], [0.35, 0, 0, 0.15, 0.5, 0.5], [0, 0.35, 0, 0.2, 0.15, 0.5]], gable: [[0, -0.25, 0, 0.38, 0.25, 0.5]] };
const HOLEW = { win: 0.25, winB: 0.25, door: 0.2, shop: 0.44, roll: 0.44 };

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export function hashId(id, k = 0) { let n = Math.imul((id | 0) ^ INT_SEED, 0x85ebca6b) ^ Math.imul(k + 1, 0x27d4eb2f); n ^= n >>> 13; n = Math.imul(n, 0xc2b2ae35); n ^= n >>> 16; return n >>> 0; }
const drain = (it) => { let r; do r = it.next(); while (!r.done); return r.value; };
const ov = (a, b, m = 0) => a[0] < b[1] + m && b[0] < a[1] + m && a[2] < b[3] + m && b[2] < a[3] + m; // retângulos [s0,s1,t0,t1]
const area = (r) => (r[1] - r[0]) * (r[3] - r[2]);
const sep = (a, b) => Math.max(0, b[0] - a[1], a[0] - b[1], b[2] - a[3], a[2] - b[3]); // distância de Chebyshev entre retângulos

// ------------------------------------------------------------------ tipo do prédio (mesma regra do censo / loot)
export function tipoDe(b) {
  const k = b.kind, i = b.info;
  if (i.isApt || b.F >= 4) return 'alto';
  if (k === 'warehouse' || k === 'industrial') return 'galpao';
  if (['church', 'chapel', 'school', 'public', 'grandstand', 'stadium'].includes(k)) return 'publico';
  if (i.isShop) return 'comercio';
  return 'casa';
}

// ------------------------------------------------------------------ descrição do prédio (lida do mundo, só números)
// Usa TODAS as peças do prédio (vivas ou não) e todas as caixas: a planta não muda com a destruição.
export function descrever(W, b) {
  const i = b.info, { ux, uz, vx, vz } = i, axisRy = Math.atan2(-uz, ux);
  const L = (x, z) => [x * ux + z * uz, x * vx + z * vz];
  const n = b.poly.length;
  let rect = n === 4;
  if (rect) for (let e = 0; e < 4; e++) { const a = b.poly[e], q = b.poly[(e + 1) % 4], dx = q[0] - a[0], dz = q[1] - a[1], l = Math.hypot(dx, dz) || 1;
    const du = Math.abs((dx * ux + dz * uz) / l), dv = Math.abs((dx * vx + dz * vz) / l); if (Math.max(du, dv) < 0.9994) rect = false; }
  const F = b.F, h = b.h;
  const d = { id: b.id, tipo: tipoDe(b), kind: b.kind, rect, F, h, area: i.area, eixo: { ux, uz, vx, vz, ry: axisRy },
    S0: i.s0, S1: i.s1, T0: i.t0, T1: i.t1, pitched: !!b.pitched,
    paredes: [], furos: [], portasExt: [], inner: null, mesas: [], caixas: [], lajes: [], total: 0 };
  for (let f = 0; f < F; f++) { d.paredes.push([]); d.furos.push([]); }
  const chs = b._chs || (b._chs = b.cell.chunks.filter(c => c.b === b.id));
  d.total = chs.length;
  for (const ch of chs) {
    if (ch.kind === 2 && ch.t === 'slab') { const [s, t] = L(ch.x, ch.z); d.lajes.push({ id: ch.id, f: ch.f, gi: ch.gi, gj: ch.gj, s, t, ds: ch.sx - 0.02, dt: ch.sz - 0.02 }); continue; }
    if (ch.kind !== 0 || ch.muro || ch.t === 'gable' || ch.f >= F) continue;
    const [cs, ct] = L(ch.x, ch.z), ca = Math.cos(ch.ry), sa = Math.sin(ch.ry);
    const xs = ca * ux - sa * uz, xt = ca * vx - sa * vz;          // eixo x da peça no referencial (s, t)
    const zs = sa * ux + ca * uz, zt = sa * vx + ca * vz;          // eixo z da peça
    const alongS = Math.abs(xs) > 0.7;
    const y0 = ch.f * h + (ch.f ? 0.1 : 0);                        // piso do andar (laje: topo em f·h + 0,1)
    for (const bx of COLS[ch.t] || [[0, 0, 0, 0.5, 0.5, 0.5]]) {
      if (ch.y + (bx[1] - bx[4]) * ch.sy > y0 + 1.7) continue;     // acima da cabeça
      const lx = bx[0] * ch.sx, lz = bx[2] * ch.sz, hx = bx[3] * ch.sx, hz = bx[5] * ch.sz;
      const s = cs + lx * xs + lz * zs, t = ct + lx * xt + lz * zt;
      const hs = alongS ? hx : hz, ht = alongS ? hz : hx;
      d.paredes[ch.f].push([s - hs, s + hs, t - ht, t + ht]);
    }
    if (ch.inner) continue;
    const hw = HOLEW[ch.t];
    if (hw) { // furo na parede externa (janela, porta, vitrine, porta de aço) no andar da peça
      const lado = alongS ? (ct < (i.t0 + i.t1) / 2 ? 't0' : 't1') : (cs < (i.s0 + i.s1) / 2 ? 's0' : 's1');
      const c = alongS ? cs : ct, w = hw * ch.sx;
      d.furos[ch.f].push({ lado, a: c - w - 0.1, b: c + w + 0.1, t: ch.t });
      if (ch.f === 0 && (ch.t === 'door' || ch.t === 'roll' || ch.t === 'shop')) {
        // área de passagem: vão + 0,25 m de cada lado, 1,2 m para dentro (como as mesas)
        const r = lado === 't0' ? [c - w - 0.25, c + w + 0.25, i.t0, i.t0 + WT + 1.2] : lado === 't1' ? [c - w - 0.25, c + w + 0.25, i.t1 - WT - 1.2, i.t1]
          : lado === 's0' ? [i.s0, i.s0 + WT + 1.2, c - w - 0.25, c + w + 0.25] : [i.s1 - WT - 1.2, i.s1, c - w - 0.25, c + w + 0.25];
        const pt = lado === 't0' ? [c, i.t0] : lado === 't1' ? [c, i.t1] : lado === 's0' ? [i.s0, c] : [i.s1, c];
        d.portasExt.push({ lado, c, w, t: ch.t, ret: r, s: pt[0], tt: pt[1], entrada: ch.t === 'door' });
      }
    }
  }
  if (b.inner && b.inner.length) {
    const { ns, ids } = b.inner[0], Lw = i.t1 - i.t0 - WT * 2, sl = Lw / ns;
    let sm = 0, k = 0; for (const id of ids) if (id >= 0) { const c = W.chunks[id]; sm += L(c.x, c.z)[0]; k++; }
    sm /= k || 1;
    const abre = [];
    for (let f = 0; f < F; f++) { const o = []; for (let p = 0; p < ns; p++) { const id = ids[p * F + f], tc = i.t0 + WT + (p + 0.5) * sl;
        if (id < 0) o.push([tc - sl / 2, tc + sl / 2]); else if (W.chunks[id].t === 'door') o.push([tc - 0.2 * sl, tc + 0.2 * sl]);
        else if (W.chunks[id].cortePorta) { // destroco-v1: painel cortado atrás da porta externa — o corte é um vão (nada pendurado/encostado nele)
          const c = W.chunks[id], ct = L(c.x, c.z)[1], a0 = ct - c.sx / 2, a1 = ct + c.sx / 2;
          if (a0 - (tc - sl / 2) > 0.02) o.push([tc - sl / 2, a0]); if (tc + sl / 2 - a1 > 0.02) o.push([a1, tc + sl / 2]); } }
      abre.push(o); }
    d.inner = { s: sm, abre, sl, ns };
  }
  const yawLocal = (ry) => Math.abs(Math.cos(ry - axisRy)) > 0.7;
  for (const t of b.tables || []) { const [s, tt] = L(t.x, t.z), al = yawLocal(t.ry), hs = (al ? t.w : t.d) / 2, ht = (al ? t.d : t.w) / 2;
    d.mesas.push({ id: t.id, ret: [s - hs, s + hs, tt - ht, tt + ht], longoS: (al ? t.w : t.d) >= (al ? t.d : t.w) }); }
  for (const k of b.cell.crates) if (k.b === b.id) { const [s, t] = L(k.x, k.z); d.caixas.push([s - 0.57, s + 0.57, t - 0.57, t + 0.57]); }
  return d;
}

// ------------------------------------------------------------------ grade de circulação (referencial local)
class Grade {
  constructor(d) {
    this.x0 = d.S0 - 0.4; this.z0 = d.T0 - 0.4;
    this.nx = Math.ceil((d.S1 - this.x0 + 0.4) / G) + 1; this.nz = Math.ceil((d.T1 - this.z0 + 0.4) / G) + 1;
    const N = this.nx * this.nz; this.N = N;
    this.dentro = new Uint8Array(N);
    for (let j = 0; j < this.nz; j++) { const t = this.z0 + j * G; if (t < d.T0 || t > d.T1) continue;
      for (let i = 0; i < this.nx; i++) { const s = this.x0 + i * G; if (s >= d.S0 && s <= d.S1) this.dentro[j * this.nx + i] = 1; } }
  }
  carimbo(m, r, pad) {
    const i0 = Math.max(0, Math.ceil((r[0] - pad - this.x0) / G - 1e-9)), i1 = Math.min(this.nx - 1, Math.floor((r[1] + pad - this.x0) / G + 1e-9));
    const j0 = Math.max(0, Math.ceil((r[2] - pad - this.z0) / G - 1e-9)), j1 = Math.min(this.nz - 1, Math.floor((r[3] + pad - this.z0) / G + 1e-9));
    for (let j = j0; j <= j1; j++) m.fill(0, j * this.nx + i0, j * this.nx + i1 + 1);
  }
  idx(s, t) { const i = Math.round((s - this.x0) / G), j = Math.round((t - this.z0) / G); return i >= 0 && j >= 0 && i < this.nx && j < this.nz ? j * this.nx + i : -1; }
  inunda(m, seeds) {
    const nx = this.nx, N = this.N, seen = new Uint8Array(N), st = [];
    for (const k of seeds) if (k >= 0 && m[k] && !seen[k]) { seen[k] = 1; st.push(k); }
    while (st.length) { const k = st.pop(), i = k % nx;
      if (i + 1 < nx && m[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; st.push(k + 1); }
      if (i > 0 && m[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; st.push(k - 1); }
      if (k + nx < N && m[k + nx] && !seen[k + nx]) { seen[k + nx] = 1; st.push(k + nx); }
      if (k >= nx && m[k - nx] && !seen[k - nx]) { seen[k - nx] = 1; st.push(k - nx); } }
    return seen;
  }
  conta(R, r) { let n = 0; // células alcançadas dentro do retângulo
    const i0 = Math.max(0, Math.ceil((r[0] - this.x0) / G)), i1 = Math.min(this.nx - 1, Math.floor((r[1] - this.x0) / G));
    const j0 = Math.max(0, Math.ceil((r[2] - this.z0) / G)), j1 = Math.min(this.nz - 1, Math.floor((r[3] - this.z0) / G));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) n += R[j * this.nx + i];
    return n; }
}

// caixas (local) de uma divisória para a circulação: trecho cheio = 1 caixa; vão de porta livre
export function caixasDivisoria(w) {
  const out = [], e = ESP / 2, run = w.o === 'T' ? (a0, a1) => [a0, a1, w.c - e, w.c + e] : (a0, a1) => [w.c - e, w.c + e, a0, a1];
  let a = w.a0;
  for (const p of [...w.portas].sort((x, y) => x.pos - y.pos)) { const p0 = p.pos - p.larg / 2, p1 = p.pos + p.larg / 2; if (p0 > a) out.push(run(a, p0)); a = Math.max(a, p1); }
  if (w.a1 > a) out.push(run(a, w.a1));
  return out;
}

// ------------------------------------------------------------------ escada em L (geometria no referencial local)
// Canto do patamar O; e1 = do canto para dentro da placa ao longo do 1º lance; e2 = ao longo do 2º lance.
// 1º lance: a ∈ [w, L1], c ∈ [0, w], sobe de a = L1 (base) até a = w (meia altura); patamar a,c ∈ [0, w];
// 2º lance: a ∈ [0, w], c ∈ [w, L2], sobe até a altura cheia em c = L2 (saída no andar de cima).
export function geometriaEscada(e) {
  const { O, e1, e2, L1, L2, w, base, H } = e;
  const P = (a, c) => [O[0] + e1[0] * a + e2[0] * c, O[1] + e1[1] * a + e2[1] * c];
  const R = (a0, a1, c0, c1) => { const p = P(a0, c0), q = P(a1, c1); return [Math.min(p[0], q[0]), Math.max(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[1], q[1])]; };
  const out = { blocos: [], rampas: [], guardas: [], degraus: [], corrimaos: [] };
  out.lance1 = R(w, L1, 0, w); out.patamar = R(0, w, 0, w); out.lance2 = R(0, w, w, L2); out.placa = R(0, L1, 0, L2);
  out.entrada = P(L1 + 0.5, w / 2); out.saida = P(w / 2, L2 + 0.5);
  out.zonaEntrada = R(L1, L1 + 0.8, 0, w); out.zonaSaida = R(0, w, L2, L2 + 0.8);
  // colisores: rampa 1 (inclinada), bloco do patamar + base do 2º lance (maciço até meia altura), rampa 2, guarda lateral do 2º lance
  const h2 = H / 2, th = 0.25;
  const rampa = (a0, c0, a1, c1, y0, y1, larg) => { // linha do topo de (a0,c0,y0) a (a1,c1,y1); largura perpendicular
    const p0 = P(a0, c0), p1 = P(a1, c1), dh = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]), dy = y1 - y0, Ls = Math.hypot(dh, dy);
    const dir = [(p1[0] - p0[0]) / dh, (p1[1] - p0[1]) / dh], ang = Math.atan2(dy, dh), nh = -Math.sin(ang), nv = Math.cos(ang);
    const mx = (p0[0] + p1[0]) / 2 - dir[0] * nh * th / 2, mt = (p0[1] + p1[1]) / 2 - dir[1] * nh * th / 2, my = (y0 + y1) / 2 - nv * th / 2;
    return { c: [mx, mt, my], dir, ang, meia: [Ls / 2, th / 2, larg / 2] };
  };
  out.rampas.push(rampa(L1 + 0.12, w / 2, w, w / 2, base - 0.12 * (h2 / (L1 - w)), base + h2, w));
  out.rampas.push(rampa(w / 2, w, w / 2, L2, base + h2, base + H, w));
  out.blocos.push({ r: R(0, w, 0, L2), y0: base, y1: base + h2 });
  out.blocos.push({ r: R(w, w + 0.06, w, L2), y0: base + h2, y1: base + H + 1.0, guarda: true }); // guarda lateral do 2º lance (vazio do vão)
  // degraus (desenho): maciços do piso até o topo de cada degrau
  const n1 = Math.max(5, Math.round(h2 / 0.18)), n2 = n1, r1 = (L1 - w) / n1, r2 = (L2 - w) / n2;
  for (let k = 0; k < n1; k++) out.degraus.push({ r: R(L1 - (k + 1) * r1, L1 - k * r1, 0, w), y0: base, y1: base + (k + 1) * h2 / n1 });
  out.degraus.push({ r: R(0, w, 0, w), y0: base, y1: base + h2 });
  for (let k = 0; k < n2; k++) out.degraus.push({ r: R(0, w, w + k * r2, w + (k + 1) * r2), y0: base, y1: base + h2 + (k + 1) * h2 / n2 });
  // corrimãos (desenho): lado aberto de cada lance, a 0,9 m dos degraus
  out.corrimaos.push({ p0: [...P(L1, w - 0.03), base + 0.9], p1: [...P(w, w - 0.03), base + h2 + 0.9] });
  out.corrimaos.push({ p0: [...P(w + 0.03, w), base + h2 + 0.9], p1: [...P(w + 0.03, L2), base + H + 0.9] });
  return out;
}

// ------------------------------------------------------------------ gerador
const ROTULO_PUBLICO = { church: 'igreja', chapel: 'igreja', school: 'escola', grandstand: 'arquibancada', stadium: 'arquibancada', public: 'atendimento' };

export function gerarPlanta(d) { return drain(gerarPlantaGen(d)); }

export function* gerarPlantaGen(d) {
  const rnd = rng(hashId(d.id, 1));
  const WHY = {}, why = (k) => { WHY[k] = (WHY[k] || 0) + 1; };
  const P = { id: d.id, ver: PLANTA_VER, tipo: d.tipo, aberta: false, modelo: '', andares: [], escadas: [], mesasNoComodo: {}, avisos: [], eixo: d.eixo, F: d.F, h: d.h };
  const Si = [d.S0 + WT, d.S1 - WT], Ti = [d.T0 + WT, d.T1 - WT]; // vão livre interno
  P.interno = [Si[0], Si[1], Ti[0], Ti[1]];
  const baseY = (f) => f * d.h + (f ? 0.1 : 0);
  const sala = (r, tipo) => ({ id: 0, tipo, ret: r });
  const simples = (tipo) => { // planta "aberta": sem divisórias (prédio grande, não retangular, alto, galpão, público)
    P.aberta = true; P.modelo = 'aberta';
    for (let f = 0; f < d.F; f++) P.andares.push({ f, y: baseY(f), alcancavel: f === 0, comodos: [sala(P.interno, f === 0 ? tipo : 'oco')], divisorias: [], perda: 0 });
    if (d.tipo === 'alto') P.forro = { y: d.h - 0.06 };
  };
  if (d.tipo === 'alto') { simples('portaria'); return fim(); }
  if (d.tipo === 'galpao') { simples('galpao'); return fim(); }
  if (d.tipo === 'publico') { simples(ROTULO_PUBLICO[d.kind] || 'atendimento'); return fim(); }
  if (!d.rect) { simples(d.tipo === 'comercio' ? 'salao' : 'sala'); P.avisos.push('contorno não retangular: planta aberta'); return fim(); }
  if (d.area > 400) { simples('salao'); P.avisos.push('mais de 400 m²: salão (zonas ficam para o kit)'); return fim(); }

  const G0 = new Grade(d);
  // ----- obstáculos fixos por andar
  const inner = d.inner, iw = inner ? [inner.s - IW, inner.s + IW] : null;
  const zonasPortaInterna = (f) => !inner ? [] : inner.abre[f].map(([a, b]) => [inner.s - IW - 1.0, inner.s + IW + 1.0, a - 0.1, b + 0.1]);
  const escadaDe = new Map(); // andar de baixo → escada
  // máscaras de um andar: estrutura (paredes do andar) e "com tudo" (estrutura + mesas + caixas + escadas)
  const estrutura = (f) => { const m = G0.dentro.slice(); for (const r of d.paredes[f]) G0.carimbo(m, r, RAD);
    const ab = escadaDe.get(f - 1); if (ab) { G0.carimbo(m, ab.g.placa, RAD); } // vão da escada que chega (guarda-corpo em volta)
    return m; };
  const obstaculosFixos = (f) => { const L = [];
    if (f === 0) { for (const t of d.mesas) L.push(t.ret); for (const c of d.caixas) L.push(c); }
    const e = escadaDe.get(f); if (e) { L.push(e.g.lance1, e.g.patamar, e.g.lance2); }
    return L; };
  const sementes = (f, m) => {
    if (f === 0) { const s = []; for (const p of d.portasExt) if (p.entrada) {
        const nn = p.lado === 't0' ? [0, 1] : p.lado === 't1' ? [0, -1] : p.lado === 's0' ? [1, 0] : [-1, 0];
        for (let k = -1.2; k <= 1.2001; k += G / 2) { const q = G0.idx(p.s + nn[0] * k, p.tt + nn[1] * k); if (q >= 0 && m[q]) s.push(q); } }
      if (s.length) return s;
      let best = -1, bn = 0; const lab = new Uint8Array(G0.N); // sem porta útil: maior área livre (como furniture.js)
      for (let k = 0; k < G0.N; k++) if (m[k] && !lab[k]) { const R = G0.inunda(m, [k]); let n = 0; for (let q = 0; q < G0.N; q++) if (R[q]) { lab[q] = 1; n++; } if (n > bn) { bn = n; best = k; } }
      return best >= 0 ? [best] : []; }
    const e = escadaDe.get(f - 1); if (!e) return [];
    const q = G0.idx(e.g.saida[0], e.g.saida[1]); return q >= 0 ? [q] : [];
  };
  // avaliação de um andar: perda de área alcançável (m²) em relação à estrutura sozinha + alcance de cada retângulo pedido
  const cacheBase = new Map();
  const avalia = (f, walls, extra) => {
    // estrutura, entradas e alcance da estrutura sozinha só mudam com a escada: guardados por andar
    const ck = f + ':' + (escadaDe.get(f - 1) ? escadaDe.get(f - 1).laje : '-');
    let C = cacheBase.get(ck); if (!C) { const mb0 = estrutura(f), sd = sementes(f, mb0); C = { mb: mb0, sd, Rb: G0.inunda(mb0, sd) }; cacheBase.set(ck, C); }
    const mb = C.mb, Rb = C.Rb;
    // obstáculos novos com folga extra (RAD2): fresta em que o jogador mal passa conta como fechada (canto ruim)
    const m = mb.slice(); for (const r of obstaculosFixos(f)) G0.carimbo(m, r, RAD2); for (const r of extra || []) G0.carimbo(m, r, RAD2);
    for (const w of walls) for (const r of caixasDivisoria(w)) G0.carimbo(m, r, RAD);
    const R = G0.inunda(m, C.sd);
    let lost = 0; for (let k = 0; k < G0.N; k++) if (Rb[k] && m[k] && !R[k]) lost++;
    return { lost: lost * G * G, R, Rb, m };
  };
  // mesa com um lado longo alcançável (faixa até 0,6 m da borda)
  const ladoLivre = (R, t) => { const r = t.ret, o = 0.6;
    const faixas = t.longoS ? [[r[0] + 0.15, r[1] - 0.15, r[2] - o, r[2] - 0.2], [r[0] + 0.15, r[1] - 0.15, r[3] + 0.2, r[3] + o]]
      : [[r[0] - o, r[0] - 0.2, r[2] + 0.15, r[3] - 0.15], [r[1] + 0.2, r[1] + o, r[2] + 0.15, r[3] - 0.15]];
    return faixas.some(q => G0.conta(R, q) >= 2); };

  // ----- 1) escadas (sobrados com laje entre andares)
  const doorHalf = (() => { const p = d.portasExt.find(q => q.entrada) || d.portasExt[0]; if (!p || !inner) return 0; return p.s < inner.s ? -1 : 1; })();
  for (let k = 0; k + 1 < d.F; k++) {
    // placa recortada pelo vão livre interno (as placas da borda passam por cima da parede externa)
    const lajes = d.lajes.filter(q => q.f === k + 1).map(q => { const r = [Math.max(Si[0], q.s - q.ds / 2), Math.min(Si[1], q.s + q.ds / 2), Math.max(Ti[0], q.t - q.dt / 2), Math.min(Ti[1], q.t + q.dt / 2)];
      return { ...q, r, ds: r[1] - r[0], dt: r[3] - r[2] }; }).filter(q => q.ds >= 2.3 && q.dt >= 2.3);
    if (!lajes.length) { P.avisos.push(`andar ${k + 1}: sem placa de laje ≥ 2,3 m para a escada`); break; }
    const cand = [];
    const ab = escadaDe.get(k - 1);
    for (const q of lajes) {
      const r = q.r;
      if (iw && r[0] < iw[1] + 0.12 && r[1] > iw[0] - 0.12) continue; // não pode cruzar a parede interna
      if (ab && ov(r, ab.g.placa, 0.05)) continue;                     // escada de cima fora do vão da de baixo
      const ext = { s0: Math.abs(r[0] - Si[0]) < 0.35, s1: Math.abs(r[1] - Si[1]) < 0.35, t0: Math.abs(r[2] - Ti[0]) < 0.35, t1: Math.abs(r[3] - Ti[1]) < 0.35 };
      for (const cs of [0, 1]) for (const ct of [0, 1]) for (const first of ['s', 't']) {
        const O = [cs ? r[1] : r[0], ct ? r[3] : r[2]], es = cs ? -1 : 1, et = ct ? -1 : 1;
        const ex1 = first === 's', e1 = ex1 ? [es, 0] : [0, et], e2 = ex1 ? [0, et] : [es, 0];
        const L1 = ex1 ? q.ds : q.dt, L2 = ex1 ? q.dt : q.ds, w = Math.min(L1, L2) >= 2.7 ? 0.9 : 0.8;
        // lado do 1º lance (c = 0) e lado do 2º lance (a = 0) encostados em parede externa = melhor
        const sideC0 = ex1 ? (ct ? ext.t1 : ext.t0) : (cs ? ext.s1 : ext.s0), sideA0 = ex1 ? (cs ? ext.s1 : ext.s0) : (ct ? ext.t1 : ext.t0);
        if (!sideC0 && !sideA0) continue;
        const ladoB = inner ? ((q.s < inner.s ? -1 : 1) !== doorHalf ? 1 : 0) : 0;
        const score = (sideC0 ? 2 : 0) + (sideA0 ? 2 : 0) + ladoB + rnd() * 0.5;
        cand.push({ score, laje: q, e: { O, e1, e2, L1, L2, w, base: baseY(k), H: d.h * (k + 1) + 0.1 - baseY(k) } });
      }
    }
    cand.sort((a, b) => b.score - a.score);
    let escolhida = null, tent = 0;
    const tem = (r, f) => { for (const t of (f === 0 ? d.mesas.map(x => x.ret) : [])) if (ov(r, t, 0.3)) return true;
      if (f === 0) { for (const c of d.caixas) if (ov(r, c, 0.2)) return true; for (const p of d.portasExt) if (ov(r, p.ret)) return true; }
      for (const z of zonasPortaInterna(f)) if (ov(r, z)) return true; return false; };
    for (const c of cand) {
      if (++tent > 40) break;
      const g = geometriaEscada(c.e);
      const inside = (r) => r[0] >= Si[0] - 1e-6 && r[1] <= Si[1] + 1e-6 && r[2] >= Ti[0] - 1e-6 && r[3] <= Ti[1] + 1e-6;
      if (!inside(g.zonaEntrada) || !inside(g.zonaSaida)) { why('fora'); continue; }
      if (iw && (ov(g.zonaEntrada, [iw[0], iw[1], -1e9, 1e9]) || ov(g.zonaSaida, [iw[0], iw[1], -1e9, 1e9]))) { why('interna'); continue; }
      const solido = [g.lance1, g.patamar, g.lance2];
      if (solido.some(r => tem(r, k)) || tem(g.zonaEntrada, k)) { why('obstaculo'); continue; }
      if (ab && (ov(g.zonaEntrada, ab.g.placa, 0.35))) { why('vao'); continue; }
      const esc = { de: k, para: k + 1, laje: c.laje.id, placaGi: c.laje.gi, placaGj: c.laje.gj, g, e: c.e };
      escadaDe.set(k, esc);
      // térreo/andar de baixo: entrada alcançável e sem área perdida; andar de cima: alcançável a partir da saída
      const A = avalia(k, [], []), A0 = (() => { escadaDe.delete(k); const x = avalia(k, [], []); escadaDe.set(k, esc); return x; })();
      const qe = G0.idx(g.entrada[0], g.entrada[1]);
      const okBaixo = qe >= 0 && A.R[qe] && (A.lost - A0.lost) < LOST_MAX && (k > 0 || d.mesas.every(t => !ladoLivre(A0.R, t) || ladoLivre(A.R, t)));
      let okCima = false;
      if (okBaixo) { const mc = estrutura(k + 1), sc = sementes(k + 1, mc); if (sc.length && mc[sc[0]]) { const Rc = G0.inunda(mc, sc); let n = 0; for (let q = 0; q < G0.N; q++) n += Rc[q]; okCima = n * G * G > 6; } }
      yield;
      if (okBaixo && okCima) { escolhida = esc; break; }
      why(okBaixo ? 'cima' : (qe >= 0 && A.R[qe]) ? 'perda' : 'entrada');
      escadaDe.delete(k);
    }
    if (!escolhida) { P.avisos.push(`andar ${k + 1}: nenhuma placa serve para a escada (${cand.length} candidatas)`); break; }
    // guarda-corpo em volta do vão no andar de cima: bordas da placa que não encostam em parede externa, menos a saída
    { const p = escolhida.g.placa, zs = escolhida.g.zonaSaida, T = 0.08, gs = [];
      const borda = (fixo, a0, a1, lado) => { // lado: 's0','s1','t0','t1'
        const toca = lado[0] === 's' ? Math.abs((lado === 's0' ? zs[1] : zs[0]) - fixo) < 0.01 : Math.abs((lado === 't0' ? zs[3] : zs[2]) - fixo) < 0.01;
        const ivs = toca ? (lado[0] === 's' ? [[a0, zs[2]], [zs[3], a1]] : [[a0, zs[0]], [zs[1], a1]]) : [[a0, a1]];
        for (const [x0, x1] of ivs) { if (x1 - x0 < 0.05) continue;
          gs.push(lado === 's0' ? [fixo, fixo + T, x0, x1] : lado === 's1' ? [fixo - T, fixo, x0, x1] : lado === 't0' ? [x0, x1, fixo, fixo + T] : [x0, x1, fixo - T, fixo]); } };
      if (Math.abs(p[0] - Si[0]) > 0.35) borda(p[0], p[2], p[3], 's0');
      if (Math.abs(p[1] - Si[1]) > 0.35) borda(p[1], p[2], p[3], 's1');
      if (Math.abs(p[2] - Ti[0]) > 0.35) borda(p[2], p[0], p[1], 't0');
      if (Math.abs(p[3] - Ti[1]) > 0.35) borda(p[3], p[0], p[1], 't1');
      escolhida.guardas = gs; escolhida.yCima = baseY(k + 1); }
    P.escadas.push(escolhida);
  }

  // ----- 2) cômodos de cada andar
  const metades = (() => { if (!inner) return [[Si[0], Si[1]]]; return [[Si[0], inner.s - IW], [inner.s + IW, Si[1]]]; })();
  const casa = d.tipo === 'casa', loja = d.tipo === 'comercio', sobrado = P.escadas.length > 0;
  // checagens geométricas de uma divisória (antes da grade)
  const furoEm = (f, lado, a, b) => d.furos[f].some(h => h.lado === lado && h.a < b && a < h.b);
  const okParede = (f, w, extras) => {
    const e = ESP / 2, r = w.o === 'T' ? [w.a0, w.a1, w.c - e, w.c + e] : [w.c - e, w.c + e, w.a0, w.a1];
    if (w.a1 - w.a0 < 0.6) return why('p_curta'), false;
    // mesas, caixas e escada: passagem folgada (≥ 0,95 m) até a divisória; menos que isso vira fresta onde o jogador (0,66 m)
    // mal passa: canto ruim (e a régua girada do g2 conta como área perdida)
    for (const o of obstaculosFixos(f)) { const sp = sep(r, o), mesa = f === 0 && d.mesas.some(t => t.ret === o);
      if (sp < SEP) return why('p_obst'), false; }
    if (f === 0) for (const p of d.portasExt) if (ov(r, p.ret)) return why('p_pext'), false;
    for (const z of zonasPortaInterna(f)) if (ov(r, z)) return why('p_pint'), false;
    const ab = escadaDe.get(f - 1); if (ab && (sep(r, ab.g.placa) < SEP || ov(r, ab.g.zonaSaida, 0.2))) return why('p_vao'), false;
    const es = escadaDe.get(f); if (es && ov(r, es.g.zonaEntrada, 0.2)) return why('p_esc'), false;
    // pontas: em parede externa, fora de janelas/portas; na parede interna, fora dos vãos
    for (const [a, sgn] of [[w.a0, -1], [w.a1, 1]]) {
      if (w.o === 'S') { // corre em t: pontas em t
        if (Math.abs(a - Ti[0]) < 0.05 && furoEm(f, 't0', w.c - e, w.c + e)) return why('p_jan'), false;
        if (Math.abs(a - Ti[1]) < 0.05 && furoEm(f, 't1', w.c - e, w.c + e)) return why('p_jan'), false;
      } else {
        if (Math.abs(a - Si[0]) < 0.05 && furoEm(f, 's0', w.c - e, w.c + e)) return why('p_jan'), false;
        if (Math.abs(a - Si[1]) < 0.05 && furoEm(f, 's1', w.c - e, w.c + e)) return why('p_jan'), false;
        if (inner && Math.abs(a - (inner.s + sgn * -IW)) < 0.05 && inner.abre[f].some(([p, q]) => w.c + e > p - 0.1 && w.c - e < q + 0.1)) return why('p_vint'), false;
      }
    }
    for (const x of extras || []) if (x !== w && w.o === x.o && Math.abs(w.c - x.c) < 0.8 && w.a0 < x.a1 && x.a0 < w.a1) return why('p_perto'), false;
    return true;
  };
  // escolhe a posição da porta na divisória: vão livre de mesas/caixas/escada, longe das pontas e das junções
  const porPorta = (f, w, juncoes, pref) => {
    const L = w.a1 - w.a0;
    const vao = L < SEG_PORTA + 0.1; // parede curta: só o vão (sem batente)
    const half = vao ? LARG / 2 + 0.08 : SEG_PORTA / 2;
    const lo = w.a0 + half, hi = w.a1 - half; if (hi < lo) return null;
    const mid = pref !== undefined ? Math.min(hi, Math.max(lo, pref)) : (lo + hi) / 2;
    const obs = obstaculosFixos(f).concat(f === 0 ? d.mesas.map(t => t.ret) : []);
    const ab = escadaDe.get(f - 1); if (ab) obs.push(ab.g.placa);
    for (let k = 0; k < 60; k++) {
      const pos = mid + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.1; if (pos < lo - 1e-6 || pos > hi + 1e-6) continue;
      if (juncoes.some(j => Math.abs(j - pos) < half + ESP)) continue;
      const z = w.o === 'T' ? [pos - 0.5, pos + 0.5, w.c - 0.8, w.c + 0.8] : [w.c - 0.8, w.c + 0.8, pos - 0.5, pos + 0.5];
      if (obs.some(o => ov(z, o, 0.05))) continue;
      return { pos, larg: LARG, vao };
    }
    return null;
  };
  // modelos de uma metade (retângulo [s0,s1,t0,t1]); lado da parede interna: -1 (s0), +1 (s1) ou 0
  const modelos = (f, r, ladoInt, papel) => {
    const out = [], S = r[1] - r[0], T = r[3] - r[2];
    const shifts = [0]; for (let k = 1; k <= 12; k++) shifts.push(k * 0.1, -k * 0.1);
    const split2 = (tipos, frac, opts = {}) => {
      // corta na dimensão maior; tipos[0] fica do lado "lo" se loFirst
      for (const alongS of (S >= T ? [true, false] : [false, true])) {
      const len = alongS ? S : T, base = alongS ? r[0] : r[2]; if (len < 3.4) continue;
      for (const sh of shifts) {
        const c = base + len * frac + sh; if (c - base < 1.5 || base + len - c < 1.5) continue;
        const w = alongS ? { f, o: 'S', c, a0: r[2], a1: r[3], portas: [] } : { f, o: 'T', c, a0: r[0], a1: r[1], portas: [] };
        const A = alongS ? [r[0], c - ESP / 2, r[2], r[3]] : [r[0], r[1], r[2], c - ESP / 2], B = alongS ? [c + ESP / 2, r[1], r[2], r[3]] : [r[0], r[1], c + ESP / 2, r[3]];
        const [ta, tb] = opts.ordem ? opts.ordem(A, B, tipos) : tipos;
        out.push({ nome: 'split2', walls: [w], rooms: [[A, ta], [B, tb]], americana: opts.americana });
      } }
    };
    const corredor = (k, tipos) => {
      if (!ladoInt) return;
      for (const cw of [1.05, 1.2, 0.95]) {
        const D = S - cw - ESP; if (D < 2.5) continue;
        const cWall = ladoInt < 0 ? r[0] + cw + ESP / 2 : r[1] - cw - ESP / 2;
        const sx0 = ladoInt < 0 ? cWall + ESP / 2 : r[0], sx1 = ladoInt < 0 ? r[1] : cWall - ESP / 2;
        const corr = ladoInt < 0 ? [r[0], cWall - ESP / 2, r[2], r[3]] : [cWall + ESP / 2, r[1], r[2], r[3]];
        const banho = tipos.includes('banheiro') ? 1.7 : 0, resto = T - banho - (k - 1) * ESP, qk = tipos.length - (banho ? 1 : 0);
        if (resto / qk < 2.4 && qk) continue;
        for (const sh of [0, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8]) {
          const larg = []; for (const tp of tipos) larg.push(tp === 'banheiro' ? banho : resto / qk);
          if (k >= 2) { larg[0] += sh; larg[1] -= sh; if (larg[0] < (tipos[0] === 'banheiro' ? 1.4 : 2.3) || larg[1] < (tipos[1] === 'banheiro' ? 1.4 : 2.3)) continue; }
          const walls = [{ f, o: 'S', c: cWall, a0: r[2], a1: r[3], portas: [] }], rooms = [[corr, 'corredor']];
          let t = r[2];
          for (let q = 0; q < k; q++) { const t1 = q === k - 1 ? r[3] : t + larg[q];
            rooms.push([[sx0, sx1, t, t1], tipos[q]]);
            if (q < k - 1) walls.push({ f, o: 'T', c: t1 + ESP / 2, a0: ladoInt < 0 ? cWall : sx0, a1: ladoInt < 0 ? sx1 : cWall, portas: [] });
            t = t1 + ESP; }
          out.push({ nome: 'corredor' + k, walls, rooms, corredor: true });
          if (k < 2) break;
        }
      }
    };
    if (papel === 'social') {
      // sala (lado da porta) + cozinha; casa grande: + área de serviço
      const ordem = (A, B, tp) => { const p = d.portasExt.find(q => q.entrada); if (!p) return tp;
        const cA = [(A[0] + A[1]) / 2, (A[2] + A[3]) / 2], cB = [(B[0] + B[1]) / 2, (B[2] + B[3]) / 2];
        return Math.hypot(cA[0] - p.s, cA[1] - p.tt) <= Math.hypot(cB[0] - p.s, cB[1] - p.tt) ? tp : [tp[1], tp[0]]; };
      if (S * T >= 20 && Math.max(S, T) >= 4.6) { const fr = rnd() < 0.5 ? 0.58 : 0.42, am = rnd() < 0.4; split2(['sala', 'cozinha'], fr, { ordem, americana: am }); split2(['sala', 'cozinha'], 1 - fr, { ordem, americana: am }); }
    } else if (papel === 'loja') {
      const ordem = (A, B, tp) => { const p = d.portasExt.find(q => q.entrada); if (!p) return tp;
        const cA = [(A[0] + A[1]) / 2, (A[2] + A[3]) / 2], cB = [(B[0] + B[1]) / 2, (B[2] + B[3]) / 2];
        return Math.hypot(cA[0] - p.s, cA[1] - p.tt) <= Math.hypot(cB[0] - p.s, cB[1] - p.tt) ? tp : [tp[1], tp[0]]; };
      if (S * T >= 30 && Math.max(S, T) >= 5) { split2(['salao', 'estoque'], 0.7, { ordem }); split2(['salao', 'estoque'], 0.3, { ordem }); }
    } else if (papel === 'servico') { // térreo do sobrado: cozinha + lavabo/área de serviço
      if (S * T >= 14 && Math.max(S, T) >= 4) for (const fr of [0.68, 0.32]) split2(['cozinha', 'servico'], fr, { ordem: (A, B, tp) => area(A) >= area(B) ? tp : [tp[1], tp[0]] });
    } else if (papel === 'estoque') {
      if (S * T >= 16 && Math.max(S, T) >= 4) for (const fr of [0.75, 0.25]) split2(['estoque', 'banheiro'], fr, { ordem: (A, B, tp) => area(A) >= area(B) ? tp : [tp[1], tp[0]] });
    } else { // íntima: corredor + quartos + banheiro; ou 2 cômodos; ou 1
      if (T >= 2.4 * 2 + 1.7 + 2 * ESP) corredor(3, ['quarto', 'quarto', 'banheiro']);
      if (T >= 2.4 + 1.6 + ESP) corredor(2, ['quarto', 'banheiro']);
      if (S * T >= 12 && Math.max(S, T) >= 4) for (const fr of [0.7, 0.3, 0.5]) split2([fr === 0.5 ? 'quarto' : 'quarto', fr === 0.5 ? 'quarto' : 'banheiro'], fr, { ordem: (A, B, tp) => area(A) >= area(B) ? tp : [tp[1], tp[0]] });
    }
    out.push({ nome: 'nenhuma', walls: [], rooms: [[r, papel === 'social' ? 'sala_cozinha' : papel === 'loja' ? 'salao' : papel === 'servico' ? 'cozinha' : papel === 'estoque' ? 'estoque' : 'quarto']] });
    return out;
  };
  // portas de um modelo: corredor = uma porta por cômodo na parede do corredor; split = uma porta (ou vão largo "americana")
  const portasDoModelo = (f, mdl) => {
    if (!mdl.walls.length) return true;
    if (mdl.corredor) {
      const cw = mdl.walls[0], juncoes = mdl.walls.slice(1).map(w => w.c);
      for (let q = 1; q < mdl.rooms.length; q++) { const rr = mdl.rooms[q][0];
        const sub = { ...cw, a0: Math.max(cw.a0, rr[2]), a1: Math.min(cw.a1, rr[3]) };
        const p = porPorta(f, sub, juncoes); if (!p) return false; cw.portas.push(p); }
      for (const w of mdl.walls.slice(1)) w.portas = [];
      return true;
    }
    for (const w of mdl.walls) {
      if (mdl.americana) { // cozinha americana: vão largo (1,6 m) no meio, sem batente
        const L = w.a1 - w.a0; if (L >= 3.2) { const p = porPorta(f, w, []); if (p) { w.portas.push({ pos: p.pos, larg: 1.6, vao: true }); continue; } } }
      const p = porPorta(f, w, []); if (!p) return false; w.portas.push(p);
    }
    return true;
  };
  for (let f = 0; f < d.F; f++) {
    const andar = { f, y: baseY(f), alcancavel: f === 0 || escadaDe.has(f - 1), comodos: [], divisorias: [], perda: 0, escada: escadaDe.get(f) ? P.escadas.indexOf(escadaDe.get(f)) : -1 };
    P.andares.push(andar);
    if (!andar.alcancavel) { for (const hm of metades) andar.comodos.push({ id: andar.comodos.length, tipo: 'inacessivel', ret: [hm[0], hm[1], Ti[0], Ti[1]] }); continue; }
    // papéis das metades
    const papeis = metades.map((hm, k) => {
      if (loja) return f > 0 ? 'deposito' : metades.length === 1 ? 'loja' : ((hm[0] + hm[1]) / 2 < (inner ? inner.s : 0) ? -1 : 1) === doorHalf ? 'loja' : 'estoque';
      if (!casa) return 'nenhum';
      if (metades.length === 1) return f === 0 ? 'social' : 'intima';
      const lado = k === 0 ? -1 : 1;
      if (f === 0) return lado === doorHalf ? 'social' : (sobrado ? 'servico' : 'intima');
      return 'intima';
    });
    const ordemMetades = metades.map((_, k) => k).sort((a, b) => (papeis[a] === 'social' || papeis[a] === 'loja' ? -1 : 0) - (papeis[b] === 'social' || papeis[b] === 'loja' ? -1 : 0));
    const aceitas = new Array(metades.length).fill(null);
    const base = avalia(f, [], []);
    const mesasOkBase = f === 0 ? d.mesas.map(t => ladoLivre(base.R, t)) : [];
    for (const k of ordemMetades) {
      const hm = metades[k], r = [hm[0], hm[1], Ti[0], Ti[1]];
      const ladoInt = !inner ? 0 : (k === 0 ? 1 : -1); // metade de baixo: parede interna no lado s1
      const papel = papeis[k];
      const lista = papel === 'deposito' || papel === 'nenhum' ? [{ nome: 'nenhuma', walls: [], rooms: [[r, papel === 'deposito' ? 'deposito' : 'sala']] }] : modelos(f, r, ladoInt, papel);
      let ok = null, n = 0;
      for (const mdl of lista) {
        const outras = aceitas.filter(Boolean).flatMap(a => a.walls);
        if (!mdl.walls.every(w => okParede(f, w, outras.concat(mdl.walls)))) { why('m_parede'); continue; }
        for (const w of mdl.walls) w.portas = [];
        if (!portasDoModelo(f, mdl)) { why('m_porta'); continue; }
        const A = avalia(f, outras.concat(mdl.walls), []);
        yield; n++;
        if (A.lost - base.lost >= LOST_MAX && mdl.walls.length) { why('m_perda'); continue; }
        const roomsOk = mdl.rooms.every(([rr]) => G0.conta(A.R, rr) >= 8);
        if (!roomsOk && mdl.walls.length) { why('m_comodo'); continue; }
        const prevOk = aceitas.filter(Boolean).every(a => a.rooms.every(([rr]) => G0.conta(A.R, rr) >= 8 || G0.conta(base.R, rr) < 8));
        if (!prevOk && mdl.walls.length) { why('m_prev'); continue; }
        if (f === 0 && mdl.walls.length && !d.mesas.every((t, q) => !mesasOkBase[q] || ladoLivre(A.R, t))) { why('m_mesa'); continue; }
        const es = escadaDe.get(f); if (es && mdl.walls.length) { const qe = G0.idx(es.g.entrada[0], es.g.entrada[1]); if (!(qe >= 0 && A.R[qe])) continue; }
        ok = mdl; break;
      }
      aceitas[k] = ok;
      if (ok && ok.nome === 'nenhuma' && lista.length > 1) P.avisos.push(`andar ${f}: metade ${k} sem divisória (nenhum modelo coube)`);
    }
    for (const a of aceitas) if (a) { for (const w of a.walls) andar.divisorias.push(w); for (const [rr, tp] of a.rooms) andar.comodos.push({ id: andar.comodos.length, tipo: tp, ret: rr }); }
    const fin = avalia(f, andar.divisorias, []);
    andar.perda = +(fin.lost - base.lost).toFixed(3);
    andar.modelos = aceitas.map(a => a ? a.nome : '-');
  }
  P.modelo = P.andares.map(a => (a.modelos || ['-']).join('+')).join('/');
  return fim();

  function fim() {
    if (d.debug) P.why = WHY;
    // cada mesa no cômodo onde caiu
    const a0 = P.andares[0];
    for (const t of d.mesas) { const cs = (t.ret[0] + t.ret[1]) / 2, ct = (t.ret[2] + t.ret[3]) / 2;
      // cômodo que contém o centro; mesa atravessando o vão da parede interna fica no cômodo mais próximo
      let c = null, dm = 1e9; if (a0) for (const q of a0.comodos) { const dd = Math.hypot(Math.max(q.ret[0] - cs, 0, cs - q.ret[1]), Math.max(q.ret[2] - ct, 0, ct - q.ret[3])); if (dd < dm) { dm = dd; c = q; } }
      P.mesasNoComodo[t.id] = c && dm < 0.5 ? c.id : -1; }
    // segmentos de desenho/colisão de cada divisória (painel liso, painel com porta, vão aberto)
    let seq = 0;
    for (const a of P.andares) {
      const yTop = a.f + 1 < d.F ? (a.f + 1) * d.h - 0.1 : d.F * d.h;
      for (const w of a.divisorias) { w.id = seq++; w.y0 = a.y; w.y1 = yTop; w.segs = segmentos(w); }
    }
    return P;
  }
}

// trechos de uma divisória: 'liso' (painel cheio), 'porta' (painel T.door de 2,25 m com vão de 0,9 m), vão sem painel
export function segmentos(w) {
  const out = []; let a = w.a0, k = 0;
  for (const p of [...w.portas].sort((x, y) => x.pos - y.pos)) {
    if (p.vao) { const p0 = p.pos - p.larg / 2; if (p0 - a > 0.04) out.push({ k: k++, t: 'liso', a0: a, a1: p0 }); a = p.pos + p.larg / 2; continue; }
    const s0 = p.pos - SEG_PORTA / 2; if (s0 - a > 0.04) out.push({ k: k++, t: 'liso', a0: a, a1: s0 });
    out.push({ k: k++, t: 'porta', a0: s0, a1: s0 + SEG_PORTA }); a = s0 + SEG_PORTA;
  }
  if (w.a1 - a > 0.04) out.push({ k: k++, t: 'liso', a0: a, a1: w.a1 });
  return out;
}

// local (s, t) → mundo (x, z)
export const paraMundo = (eixo, s, t) => [s * eixo.ux + t * eixo.vx, s * eixo.uz + t * eixo.vz];
