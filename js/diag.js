// Modo de diagnóstico geográfico: só LÊ o estado do jogo (não altera mapa, prédios nem mecânicas).
// Mostra coordenadas do mundo, latitude/longitude, rumo, rua, referências reais do OSM e permite teletransporte.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const CARD = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];
const card = (deg) => CARD[Math.round(((deg % 360) + 360) % 360 / 45) % 8];
const norm = (d) => ((d % 360) + 360) % 360;
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
// tipos de via do OSM (o mapa guarda só os 10 primeiros caracteres)
const ROAD = { residentia: 'residencial', primary: 'avenida principal', secondary: 'via secundária', tertiary: 'via terciária', service: 'acesso / serviço',
  pedestrian: 'calçadão', motorway: 'rodovia', motorway_l: 'acesso à rodovia', trunk: 'rodovia', trunk_link: 'acesso à rodovia', unclassifi: 'via local',
  living_str: 'rua residencial', primary_li: 'acesso', secondary_: 'acesso', tertiary_l: 'acesso', track: 'estrada de terra' };

export class Diag {
  constructor(game, lm, mobile) {
    this.g = game; this.on = false; this.mobile = mobile; this.t = 0; this.listOpen = false; this.sheetOpen = false;
    const map = game.world.map;
    [this.W, this.S, this.E, this.N] = map.bbox; [this.WM, this.HM] = map.size;
    const merc = (lat) => { const s = Math.sin(lat * Math.PI / 180); return Math.log((1 + s) / (1 - s)) / 2; };
    this.MN = merc(this.N); this.MS = merc(this.S); this.merc = merc;
    this.pts = (lm && lm.pontos) || [];
    this.osmB = (lm && lm.predios_osm) || [];
    this.src = lm ? lm.fonte : 'OpenStreetMap';
    // Mapa v2 (Etapa 6): todos os prédios são reais (Overture). `src` diz de onde veio a forma: o = OpenStreetMap,
    // g = Google Open Buildings, m = Microsoft. `real` = os que vieram do OSM (mantido para os testes antigos).
    this.real = new Set();
    for (const b of game.world.buildings) if (b.src === 'o' || (!b.src && b.kind !== 'house')) this.real.add(b);
    this.cmp = $('cmp').getContext('2d');
    this.labels = []; this.copyTxt = '';
    $('dCopy').addEventListener('click', () => this.copy());
    $('dGo').addEventListener('click', () => this.openList());
    $('dNorth')?.addEventListener('click', () => { const h = this.g.hud; h.northUp = !h.northUp; $('dNorth').textContent = 'Minimapa: ' + (h.northUp ? 'norte fixo' : 'gira'); });
    $('tpClose').addEventListener('click', () => this.closeList());
    $('tpSearch').addEventListener('input', () => this.fillList());
    $('bDiag').addEventListener('touchstart', (e) => { e.preventDefault(); this.toggle(); }, { passive: false });
    $('bDiag').addEventListener('click', () => this.toggle());
    // celular: o painel completo mora numa tela de detalhes com rolagem; na tela do jogo fica só a faixa compacta
    if (mobile) $('diagSheetBody').appendChild($('diag'));
    $('dMore').addEventListener('click', () => this.openSheet());
    $('dSheetClose').addEventListener('click', () => this.closeSheet());
    // controles de teste do relógio
    $('dH1').addEventListener('click', () => { this.g.clock.addHours(1); this.t = 0; });
    $('dH6').addEventListener('click', () => { this.g.clock.addHours(6); this.t = 0; });
    $('dFast').addEventListener('click', () => this.toggleFast());
    addEventListener('keydown', (e) => { if (!this.on || !this.g.running) return; if (e.code === 'KeyT') this.g.clock.addHours(1); if (e.code === 'KeyY') this.toggleFast(); });
  }

  toggleFast() { const c = this.g.clock; c.speed = c.speed > 1 ? 1 : 60; $('dFast').textContent = c.speed > 1 ? 'Velocidade normal' : 'Acelerar ×60'; }
  get modal() { return this.listOpen || this.sheetOpen; }
  // enquanto uma tela do diagnóstico está aberta, nenhum comando chega ao jogador
  _block() {
    const i = this.g.input;
    i.enabled = false; i.attack = false; i.jump = false; i.bomb = false; i.use = false; i.next = false; i.light = false; i.pick = -1;
    i.move.x = 0; i.move.y = 0; i.lookDX = 0; i.lookDY = 0;
    const st = document.getElementById('stick'); if (st) st.style.display = 'none';
  }
  _unblock() { if (!this.modal && this.g.running) this.g.input.enabled = true; }
  openSheet() {
    this.sheetOpen = true; this._block(); this.t = 0;
    $('diagSheet').hidden = false; $('diagSheet').scrollTop = 0;
    for (const l of this.labels) l.hidden = true;
  }
  closeSheet() {
    if (!this.sheetOpen) return;
    this.sheetOpen = false; $('diagSheet').hidden = true; this._unblock();
  }

  // mesma transformação usada para gerar o mapa (inversa): mundo -> lat/lon
  xz2ll(x, z) {
    const u = x / this.WM + 0.5, v = z / this.HM + 0.5;
    const lon = this.W + u * (this.E - this.W);
    const m = this.MN - v * (this.MN - this.MS);
    return [Math.atan(Math.sinh(m)) * 180 / Math.PI, lon];
  }
  ll2xz(lat, lon) {
    const u = (lon - this.W) / (this.E - this.W), v = (this.MN - this.merc(lat)) / (this.MN - this.MS);
    return [(u - 0.5) * this.WM, (v - 0.5) * this.HM];
  }
  inside(x, z) { return Math.abs(x) <= this.WM / 2 && Math.abs(z) <= this.HM / 2; }
  heading() { return norm(-this.g.player.yaw * 180 / Math.PI); }       // 0 = norte, 90 = leste
  bearing(dx, dz) { return norm(Math.atan2(dx, -dz) * 180 / Math.PI); } // de onde estou até o ponto

  toggle(force) {
    this.on = force ?? !this.on;
    this.g.debug = this.on;
    document.body.classList.toggle('diag', this.on);
    for (const id of ['diag', 'compass']) $(id).hidden = !this.on;
    $('bDiag').classList.toggle('on', this.on);
    if (!this.on) { this.closeList(); this.closeSheet(); for (const l of this.labels) l.hidden = true; }
  }

  nearestLandmarks(x, z, n) {
    return this.pts.map(p => ({ p, d: Math.hypot(p.x - x, p.z - z) })).sort((a, b) => a.d - b.d).slice(0, n);
  }

  // o que está no centro da tela (raio de 250 m)
  lookAt() {
    const g = this.g, cam = g.camera, R = g.player.R;
    const o = cam.position; _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    const hit = g.rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: _f.x, y: _f.y, z: _f.z }), 250, true, undefined, undefined, g.player.col, undefined);
    if (!hit) return 'nada (até 250 m)';
    const d = (hit.timeOfImpact ?? hit.toi).toFixed(1);
    const own = g.world.owner.get(hit.collider.handle);
    if (!own) return `chão / limite · ${d} m`;
    const T = { tree: 'árvore', car: 'carro', crate: 'caixa', zombie: 'zumbi', corpse: 'corpo', debris: 'destroço' };
    if (T[own.type]) return `${T[own.type]} · ${d} m`;
    if (own.type === 'landmark') return `<b class="ok">marco 3D</b> · ${own.ref.nome} · ${d} m`;
    const ch = own.type === 'sub' ? own.ref.parent : own.type === 'door' ? own.ref.panel : own.ref;
    const b = ch && g.world.buildings[ch.b];
    if (!b) { const N = { praca: 'praça', marco: 'marco', posteRua: 'poste', table: 'mesa' }; return `${N[own.type] || own.type}${own.ref && own.ref.nome ? ' · ' + own.ref.nome : ''} · ${d} m`; } // dono sem prédio (praça, marco, poste, mesa)
    const FONTE = { o: 'OpenStreetMap', g: 'Google Open Buildings', m: 'Microsoft' };
    const fonte = b.src ? FONTE[b.src] : (this.real.has(b) ? 'OpenStreetMap' : null);
    const nome = b.nome ? ` · ${b.nome}` : '';
    return `<b class="${fonte ? 'ok' : 'gen'}">prédio ${fonte ? 'real · ' + fonte : 'GERADO'}</b>${nome} · ${b.kind}${b.uso ? ' (' + b.uso + ')' : ''} · ${b.F} and. · ${d} m`;
  }

  update(dt) {
    if (!this.on) return;
    if (this.modal) this._block();
    const g = this.g, P = g.player, cam = g.camera;
    const x = P.pos.x, z = P.pos.z, y = P.pos.y;
    const hd = this.heading();
    this._compass(hd);
    if (this.modal) { for (const l of this.labels) l.hidden = true; } else this._labels(x, z);
    this.t -= dt; if (this.t > 0) return; this.t = 0.2;
    const [lat, lon] = this.xz2ll(x, z);
    const ins = this.inside(x, z);
    const r = g.world.nearestRoad(x, z, 80); const road = g.world.map.roads[r.i];
    const street = road ? `${road[3] || '(sem nome no OSM)'} <span>· ${r.d.toFixed(0)} m · ${ROAD[road[0]] || road[0]}</span>` : '—';
    const near = this.nearestLandmarks(x, z, 3);
    const lmTxt = near.map(({ p, d }) => { const b = this.bearing(p.x - x, p.z - z); return `${p.name} <span>· ${p.cat} · ${d.toFixed(0)} m ao ${card(b)} (${b.toFixed(0)}°)</span>`; }).join('<br>');
    $('dLat').textContent = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
    $('dMiniLL').textContent = `${lat.toFixed(5)}, ${lon.toFixed(5)} · ${hd.toFixed(0)}° ${card(hd)}${ins ? '' : ' · fora da área'}`;
    $('dMiniRoad').textContent = road ? (road[3] || 'rua sem nome no OSM') + (near[0] ? ` · ${near[0].p.name} ${near[0].d.toFixed(0)} m` : '') : '';
    $('dWarn').hidden = ins;
    $('dXYZ').textContent = `x ${x.toFixed(1)} · y ${y.toFixed(1)} · z ${z.toFixed(1)} m`;
    { const I = g.world.interiores, el = $('dInt'); if (I && el && I.resumoMemoria) { const m = I.resumoMemoria(), k = (v) => (v / 1000).toFixed(1); // D0
      el.textContent = `descartadas agora ${m.descartes} · desde a abertura ${m.descartesTotal} · vértices mil (usados/alocados/teto) móveis ${k(m.vertices[0])}/${k(m.alocado[0])}/${k(m.cap[0])}, detalhe ${k(m.vertices[1])}/${k(m.alocado[1])}/${k(m.cap[1])}, quintal ${k(m.vertices[2])}/${k(m.alocado[2])}/${k(m.cap[2])} · plantas ${m.plantas}, mobílias ${m.mobilias}`; } }
    { const c = g.clock; $('dClock').textContent = `Dia ${c.day} (${c.cycleDay}º do ciclo de 7) · ${c.hhmm} · ${c.phase}${c.isNight ? ' · noite' : ''} · dia = ${c.dayMinutes} min reais${c.speed > 1 ? ` · ×${c.speed}` : ''}`; }
    $('dHead').textContent = `${hd.toFixed(0)}° ${card(hd)}`;
    $('dRoad').innerHTML = street;
    $('dLm').innerHTML = lmTxt || '—';
    $('dLook').innerHTML = this.lookAt();
    $('dOsm').href = `https://www.openstreetmap.org/?mlat=${lat.toFixed(6)}&mlon=${lon.toFixed(6)}#map=19/${lat.toFixed(6)}/${lon.toFixed(6)}`;
    this.copyTxt = `Palhoça Z · ${lat.toFixed(6)}, ${lon.toFixed(6)} · rumo ${hd.toFixed(0)}° ${card(hd)} · mundo x=${x.toFixed(1)} z=${z.toFixed(1)} · rua: ${road ? road[3] || 'sem nome' : '—'} · perto de: ${near[0] ? near[0].p.name + ' (' + near[0].d.toFixed(0) + ' m)' : '—'}`;
  }

  _compass(hd) {
    const cv = this.cmp.canvas, dpr = Math.min(2, devicePixelRatio || 1);
    const cw = Math.max(60, Math.round(cv.clientWidth * dpr)), chh = Math.max(16, Math.round(cv.clientHeight * dpr));
    if (cv.width !== cw || cv.height !== chh) { cv.width = cw; cv.height = chh; }
    const c = this.cmp, Wd = cw, Hd = chh, span = 120; // graus visíveis
    c.clearRect(0, 0, Wd, Hd);
    c.fillStyle = 'rgba(17,20,15,.72)'; c.fillRect(0, 0, Wd, Hd);
    c.textAlign = 'center'; c.textBaseline = 'middle';
    const fs = Math.round(Hd * 0.36), compact = this.mobile;
    for (let a = Math.floor((hd - span / 2) / 15) * 15; a <= hd + span / 2; a += 15) {
      const px = Wd / 2 + (a - hd) / span * Wd, A = norm(a), major = A % 45 === 0;
      c.fillStyle = 'rgba(233,228,212,.85)';
      if (compact) c.fillRect(px - dpr / 2, 0, dpr, major ? Hd * 0.25 : Hd * 0.15);
      else c.fillRect(px - 1, major ? Hd * 0.1 : Hd * 0.21, 2, major ? Hd * 0.29 : Hd * 0.14);
      if (major) { c.font = (A % 90 === 0 ? 'bold ' : '') + `${compact ? Math.round(Hd * 0.55) : fs}px system-ui, sans-serif`; c.fillStyle = A === 0 ? '#ff5a4a' : '#e9e4d4'; c.fillText(card(A), px, compact ? Hd * 0.62 : Hd * 0.68); }
    }
    const tw = Math.max(5, Hd * 0.14);
    c.fillStyle = '#e8b923'; c.beginPath(); c.moveTo(Wd / 2 - tw, 0); c.lineTo(Wd / 2 + tw, 0); c.lineTo(Wd / 2, tw * 1.3); c.fill();
    $('cmpDeg').textContent = `${hd.toFixed(0)}°`;
  }

  // nomes flutuantes sobre os pontos reais num raio de 150 m (atravessam paredes de propósito)
  _labels(x, z) {
    const g = this.g, cam = g.camera, near = this.nearestLandmarks(x, z, this.mobile ? 5 : 10).filter(a => a.d < 150);
    while (this.labels.length < 10) { const d = document.createElement('div'); d.className = 'dlabel'; d.hidden = true; $('dlabels').appendChild(d); this.labels.push(d); }
    const w = innerWidth, h = innerHeight;
    this.labels.forEach((el, i) => {
      const a = near[i]; if (!a) { el.hidden = true; return; }
      _v.set(a.p.x, 7, a.p.z).project(cam);
      if (_v.z > 1 || Math.abs(_v.x) > 1.1 || Math.abs(_v.y) > 1.1) { el.hidden = true; return; }
      if (this.mobile && (Math.abs(_v.x) > 0.42 || _v.y > 0.55 || _v.y < -0.15)) { el.hidden = true; return; }
      el.hidden = false;
      el.textContent = `${a.p.name} · ${a.d.toFixed(0)} m`;
      el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w}px, ${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%, -100%)`;
    });
  }

  copy() {
    const t = this.copyTxt, box = $('dCopyBox');
    const fallback = () => { box.hidden = false; box.value = t; box.focus(); box.select(); $('dCopy').textContent = 'Selecionado: copie'; };
    try {
      navigator.clipboard.writeText(t).then(() => { $('dCopy').textContent = 'Copiado'; box.hidden = true; setTimeout(() => $('dCopy').textContent = 'Copiar ponto', 1500); }, fallback);
    } catch (e) { fallback(); }
  }

  // ---------------------------------------------------------- teletransporte
  openList() {
    this.listOpen = true; this._block();
    try { document.exitPointerLock?.(); } catch (e) {}
    $('tpList').hidden = false; $('tpSearch').value = ''; this.fillList();
  }
  closeList() {
    if (!this.listOpen) return;
    this.listOpen = false; $('tpList').hidden = true;
    this._unblock();
  }
  fillList() {
    const q = $('tpSearch').value.trim().toLowerCase(), P = this.g.player;
    const [sx, sz] = this.g.world.map.spawn;
    const [sl, so] = this.xz2ll(sx, sz);
    const items = [{ name: 'Ponto inicial (Praça 7 de Setembro)', cat: 'Início', x: sx, z: sz, lat: sl, lon: so }].concat(this.pts)
      .filter(p => !q || (p.name + ' ' + p.cat).toLowerCase().includes(q));
    const ul = $('tpItems'); ul.textContent = '';
    for (const p of items) {
      const li = document.createElement('button'); li.type = 'button'; li.className = 'tpItem';
      const d = Math.hypot(p.x - P.pos.x, p.z - P.pos.z);
      li.innerHTML = `<b></b><span></span>`;
      li.firstChild.textContent = p.name;
      li.lastChild.textContent = `${p.cat} · ${d.toFixed(0)} m · ${p.lat.toFixed(5)}, ${p.lon.toFixed(5)}`;
      li.addEventListener('click', () => { this.teleport(p); this.closeList(); this.closeSheet(); });
      ul.appendChild(li);
    }
  }
  // vai até a rua mais próxima do ponto (para não nascer dentro de parede) e olha para ele
  teleport(p) {
    const g = this.g, P = g.player, W = g.world;
    let best = null, bd = 1e9;
    for (const q of W.roadPts) { const d = Math.hypot(q[0] - p.x, q[1] - p.z); if (d < bd) { bd = d; best = q; } }
    const [x, z] = best && bd < 90 ? best : [p.x, p.z];
    W.ready = false; // o jogo segura o jogador até as colisões do destino ficarem prontas
    P.body.setTranslation({ x, y: 0.9, z }, true); P.body.setNextKinematicTranslation({ x, y: 0.9, z });
    P.pos.set(x, 0.07, z); P.vy = 0;
    const dx = p.x - x, dz = p.z - z;
    if (Math.hypot(dx, dz) > 0.5) { P.yaw = P.tYaw = Math.atan2(-dx, -dz); }
    P.pitch = P.tPitch = 0.05;
    this.t = 0;
    g.toast(`Teletransporte: ${p.name}`, 2.5);
  }
}
