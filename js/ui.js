// Entrada (toque, teclado e mouse) e HUD (o minimapa saiu da tela no maos-v28: o mapa é o do celular).
import { icon, itemIcon } from './icons.js';
import { ITEMS, CATS } from './items.js';
const $ = (id) => document.getElementById(id);
const LBL = ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'];

export class Input {
  constructor(canvas, mobile) {
    this.move = { x: 0, y: 0 }; this.lookDX = 0; this.lookDY = 0;
    this.attack = false; this.jump = false; this.run = false; this.next = false; this.pick = -1; this.hot = -1; this.bomb = false; this.light = false; this.use = false;
    this.aim = false; this.reload = false; this.tipoMun = false; // armas-v2: mirar (botão direito / MIRA), recarregar (R / REC), tipo de munição (X)
    this.keys = {}; this.mobile = mobile; this.enabled = false; this.sensMul = 1; this._touchLook = mobile;
    this.locked = false;
    if (mobile) this._touch();
    this._desktop(canvas);
  }
  // sensibilidade: mouse 0,0024 rad/px (padrão de PC); toque = 200° para arrastar a largura da tela (antes 0,0058 rad/px =
  // ~290° no Redmi). Os dois vezes o ajuste "Mira" do menu (sensMul).
  get sens() { return 0.0024 * this.sensMul; }
  get touchSens() { return (200 * Math.PI / 180) / Math.max(320, innerWidth, innerHeight) * this.sensMul; }
  // entrada do olhar do quadro: soma de todos os eventos desde o último quadro, lida uma vez por quadro (player.update).
  // Toque: curva leve — movimentos lentos/médios (< 400 px/s) ficam lineares (precisão); arrastos rápidos ganham até +35%
  // (virar sem precisar arrastar a tela inteira).
  takeLook(dt) {
    let dx = this.lookDX, dy = this.lookDY; this.lookDX = this.lookDY = 0;
    const touch = this._touchLook;
    if (touch && dt > 0 && (dx || dy)) { const g = this.lookGain(Math.hypot(dx, dy) / this.touchSens / dt); dx *= g; dy *= g; }
    return { dx, dy, touch };
  }
  lookGain(pxs) { const t = Math.max(0, Math.min(1, (pxs - 400) / 1200)); return 1 + 0.35 * t * t * (3 - 2 * t); }
  _desktop(canvas) {
    addEventListener('keydown', (e) => {
      if (!this.enabled) return;
      this.keys[e.code] = true;
      if (e.code === 'Space') this.jump = true;
      if (e.code === 'KeyQ') this.next = true;
      const dg = /^Digit([1-6])$/.exec(e.code); if (dg) this.hot = +dg[1] - 1; // barra rápida 1–6
      if (e.code === 'KeyG') this.bomb = true;
      if (e.code === 'KeyF') this.light = true;
      if (e.code === 'KeyE') this.use = true;
      if (e.code === 'KeyR') this.reload = true;
      if (e.code === 'KeyX') this.tipoMun = true;
      if (e.code === 'KeyC' && !e.repeat) this.teclaC = true; // integracao-6: C correndo = deslizar (parkour-v1), senão agachar liga/desliga (zumbis-v1) — decide o player.js
      this._keys();
    });
    addEventListener('keyup', (e) => { this.keys[e.code] = false; this._keys(); });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || this.mobile) return;
      if (!this.locked) { try { const r = canvas.requestPointerLock?.(); r?.catch?.(() => {}); } catch (err) {} }
      if (e.button === 0) this.attack = true;
      if (e.button === 2) this.aim = true;
    });
    addEventListener('mouseup', (e) => { if (this.mobile) return; if (e.button === 0) this.attack = false; if (e.button === 2) this.aim = false; });
    addEventListener('mousemove', (e) => {
      if (!this.enabled || this.mobile) return;
      if (this.locked || e.buttons & 2) { this._touchLook = false; this.lookDX += e.movementX * this.sens; this.lookDY += e.movementY * this.sens; }
    });
    // PC: clicar na pílula com o cursor livre também usa (com o mouse travado vale a tecla E)
    $('pickHint').addEventListener('click', () => { if (this.enabled && !this.mobile) this.use = true; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('wheel', (e) => { if (this.enabled) this.next = true; });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; this.onLock?.(this.locked); });
  }
  _keys() {
    const k = this.keys;
    if (this.mobile && !Object.values(k).some(Boolean)) return;
    this.move.x = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0);
    this.move.y = (k.KeyW ? 1 : 0) - (k.KeyS ? 1 : 0);
    this.run = !!(k.ShiftLeft || k.ShiftRight);
  }
  _touch() {
    const sz = $('stickZone'), lz = $('lookZone'), stick = $('stick'), knob = $('knob');
    let sid = null, ox = 0, oy = 0; const lk = new Map();
    const opt = { passive: false };
    sz.addEventListener('touchstart', (e) => {
      e.preventDefault(); const t = e.changedTouches[0]; sid = t.identifier; ox = t.clientX; oy = t.clientY;
      stick.style.display = 'block'; $('joyHint').style.display = 'none'; stick.style.left = ox + 'px'; stick.style.top = oy + 'px'; knob.style.transform = '';
    }, opt);
    const smove = (e) => {
      for (const t of e.changedTouches) if (t.identifier === sid) {
        e.preventDefault();
        let dx = t.clientX - ox, dy = t.clientY - oy; const d = Math.hypot(dx, dy), R = 50;
        if (d > R) { dx = dx / d * R; dy = dy / d * R; }
        knob.style.transform = `translate(${dx}px, ${dy}px)`;
        this.move.x = dx / R; this.move.y = -dy / R;
        if (d > R * 1.6 && dy < 0) { this.run = true; this._stickRun = true; }
      }
    };
    const send = (e) => {
      for (const t of e.changedTouches) if (t.identifier === sid) {
        sid = null; stick.style.display = 'none'; $('joyHint').style.display = ''; this.move.x = this.move.y = 0; this._stickRun = false;
        if (!$('bRun').classList.contains('on')) this.run = false;
      }
    };
    sz.addEventListener('touchmove', smove, opt); sz.addEventListener('touchend', send); sz.addEventListener('touchcancel', send);
    lz.addEventListener('touchstart', (e) => { e.preventDefault(); for (const t of e.changedTouches) lk.set(t.identifier, [t.clientX, t.clientY]); }, opt);
    lz.addEventListener('touchmove', (e) => {
      e.preventDefault();
      for (const t of e.changedTouches) {
        const p = lk.get(t.identifier); if (!p) continue;
        this._touchLook = true; const ts = this.touchSens; this.lookDX += (t.clientX - p[0]) * ts; this.lookDY += (t.clientY - p[1]) * ts;
        p[0] = t.clientX; p[1] = t.clientY;
      }
    }, opt);
    const lend = (e) => { for (const t of e.changedTouches) lk.delete(t.identifier); };
    lz.addEventListener('touchend', lend); lz.addEventListener('touchcancel', lend);
    // botões: arrastar o dedo sobre o botão de ataque também mira
    const btn = (id, down, up) => {
      const el = $(id); let bid = null, bx = 0, by = 0;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; bid = t.identifier; bx = t.clientX; by = t.clientY; el.classList.add('press'); down(); }, opt);
      el.addEventListener('touchmove', (e) => {
        e.preventDefault();
        for (const t of e.changedTouches) if (t.identifier === bid && id === 'bAtk') {
          this._touchLook = true; const ts = this.touchSens; this.lookDX += (t.clientX - bx) * ts; this.lookDY += (t.clientY - by) * ts; bx = t.clientX; by = t.clientY;
        }
      }, opt);
      const end = (e) => { for (const t of e.changedTouches) if (t.identifier === bid) { bid = null; el.classList.remove('press'); up?.(); } };
      el.addEventListener('touchend', end); el.addEventListener('touchcancel', end);
    };
    btn('bAtk', () => this.attack = true, () => this.attack = false);
    btn('bJump', () => this.jump = true);
    // armas-v2: MIRA liga/desliga (segurar a mira com o polegar atrapalha o olhar); REC recarrega
    btn('bMira', () => { this.aim = !this.aim; $('bMira').classList.toggle('on', this.aim); });
    btn('bRec', () => this.reload = true);
    // HUD v2: a pílula de ação (#pickHint) é o botão de USAR. Toque curto = usar; se o dedo arrastar (> 12 px), vira mira
    // (não rouba o olhar de quem começa a arrastar em cima dela).
    { const el = $('pickHint'); let pid = null, px = 0, py = 0, moved = false;
      el.addEventListener('touchstart', (e) => { e.preventDefault(); const t = e.changedTouches[0]; pid = t.identifier; px = t.clientX; py = t.clientY; moved = false; el.classList.add('press'); }, opt);
      el.addEventListener('touchmove', (e) => { e.preventDefault();
        for (const t of e.changedTouches) if (t.identifier === pid) {
          if (!moved && Math.hypot(t.clientX - px, t.clientY - py) > 12) { moved = true; el.classList.remove('press'); }
          if (moved) { this._touchLook = true; const ts = this.touchSens; this.lookDX += (t.clientX - px) * ts; this.lookDY += (t.clientY - py) * ts; px = t.clientX; py = t.clientY; }
        } }, opt);
      const pend = (e) => { for (const t of e.changedTouches) if (t.identifier === pid) { pid = null; el.classList.remove('press'); if (!moved && e.type === 'touchend' && this.enabled) this.use = true; } };
      el.addEventListener('touchend', pend); el.addEventListener('touchcancel', pend); }
    btn('bBomb', () => this.bomb = true);
    btn('bAgachar', () => { this.agachar = true; }); // zumbis-v1: agachar liga/desliga (o destaque segue o jogador, HUD.update)
    btn('bLight', () => { this.light = true; });
    // CORRER (cidade parte 2): toque curto liga/desliga (como antes); segurar = corre enquanto o dedo estiver no botão. Pode segurar
    // CORRER com um dedo e apertar ATACAR com outro: um botão não mexe no outro (cada um segue o seu próprio toque).
    let runT0 = 0, runEra = false;
    btn('bRun', () => { runT0 = performance.now(); runEra = $('bRun').classList.contains('on'); $('bRun').classList.add('on'); this.run = true; },
      () => { const segurou = performance.now() - runT0 > 350; if (segurou || runEra) { $('bRun').classList.remove('on'); if (!this._stickRun) this.run = false; } });
  }
}

export class HUD {
  constructor(world, groundImg) {
    this.world = world; this.img = groundImg;
    // maos-v28: o minimapa saiu da tela (o mapa é o do celular, mapa_celular.js); this.mm fica null e só a seta do vento é desenhada (#vento)
    const mm = $('mm'), vt = $('vento'); this.mm = mm ? mm.getContext('2d') : null; this.vt = vt ? vt.getContext('2d') : null;
    this.t = 0; this.streetT = 0; this.msgT = 0; this.fpsT = 0; this.frames = 0;
    this.feedEl = $('feed'); this.cross = $('cross');
    this.cmp = $('hcmp').getContext('2d'); this.menuOpen = false; this.darkT = 0; this.indoor = false; this.hotKey = '';
    for (const el of document.querySelectorAll('[data-ic]')) el.innerHTML = icon(el.dataset.ic);
    const hb = $('hotbar');
    for (let i = 0; i < 6; i++) { const b = document.createElement('button'); b.type = 'button'; b.className = 'hs'; b.dataset.i = i; hb.appendChild(b);
      const act = (e) => { e.preventDefault(); this.game?.invUI?.activateSlot(i); };
      b.addEventListener('touchstart', act, { passive: false }); b.addEventListener('click', act); }
    // menu secundário (≡): lanterna, diagnóstico, pausa
    const tap = (id, fn) => { const el = $(id); el.addEventListener('touchstart', (e) => { e.preventDefault(); fn(); }, { passive: false }); el.addEventListener('click', fn); };
    tap('bMenu', () => this.menu());
    tap('mClose', () => this.menu(false));
    tap('mLight', () => { const P = this.game?.player; if (P) P.light = !P.light; this._menuInfo(); });
    tap('mPause', () => { this.menu(false); this.game?.pause(); });
    for (const ev of ['click', 'touchstart']) $('bDiag').addEventListener(ev, () => setTimeout(() => this.menu(false), 0));
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.menuOpen) { e.stopImmediatePropagation(); this.menu(false); } }, true);
  }
  menu(force) {
    const want = force ?? !this.menuOpen; if (want === this.menuOpen) return;
    this.menuOpen = want; $('menuPop').hidden = !want; $('bMenu').classList.toggle('on', want);
    const G = this.game;
    if (want) { this._menuInfo(); try { document.exitPointerLock?.(); } catch (e) {} }
    else if (G && G.running && !G.invUI?.open && !G.diag?.modal) { G.input.enabled = true; if (!G.input.mobile) { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} } }
  }
  _menuInfo() {
    const G = this.game; if (!G) return; const on = !!G.player?.light;
    $('mLightSt').textContent = on ? 'ligada' : 'desligada'; $('mLight').classList.toggle('on', on);
    $('menuInfo').textContent = `${G.clock.phase} · ${G.zombies.kills} abates`;
  }
  // barra rápida 1–6 = atalhos que apontam para itens da mochila (HUD v2); destaque na arma equipada; ícones coloridos
  hotbar(force) {
    const U = this.game?.invUI, P = this.game?.player; if (!U || !P || !U.atalhos) return;
    const ents = U.atalhos.map((a, i) => U.hotEntry(i));
    const qn = (e) => e ? (ITEMS[e.id].stack > 1 ? U.inv.count(e.id) : 1) : 0;
    const key = ents.map((e, i) => e ? e.id + ':' + qn(e) : U.atalhos[i] ? 'x' + (U.atalhos[i].id || '') : '-').join() + '|' + P.w + '|' + (P.fogo?.uid || '');
    if (key === this.hotKey && !force) return; this.hotKey = key;
    [...$('hotbar').children].forEach((b, i) => { const s = ents[i], d = s && ITEMS[s.id], q = qn(s);
      b.classList.toggle('sel', !!(d && d.weapon !== undefined && d.weapon === P.w && (d.weapon !== 2 || !P.fogo || P.fogo.uid === s.uid)));
      b.innerHTML = `<span class="n">${i + 1}</span>` + (s ? `${itemIcon(s.id)}${q > 1 ? `<span class="q">${q}</span>` : ''}<span class="c" style="background:${CATS[d.cat].color}"></span>` : '');
      b.setAttribute('aria-label', s ? `${i + 1}: ${d.name}${q > 1 ? ' ×' + q : ''}` : `${i + 1}: vazio`); });
  }
  toast(text, dur = 2.2) { const m = $('msg'); if (m.textContent !== text) m.textContent = text; if (m.style.opacity !== '1') m.style.opacity = 1; this.msgT = dur; }
  feed(text) {
    const d = document.createElement('div'); d.textContent = text; this.feedEl.appendChild(d);
    setTimeout(() => d.remove(), 3500); while (this.feedEl.children.length > 4) this.feedEl.firstChild.remove();
  }
  hit(morte) { this.cross.classList.add('hit'); clearTimeout(this._ht); this._ht = setTimeout(() => this.cross.classList.remove('hit'), 120);
    // maos-v26: marcador de acerto — X branco rápido; vermelho quando mata (visível também mirando e na luneta)
    const x = this._hx || (this._hx = document.getElementById('hitx')); if (!x) return; this.hitN = (this.hitN || 0) + 1; this.hitMorte = !!morte;
    x.classList.remove('on', 'morte'); void x.offsetWidth; x.classList.add('on'); if (morte) x.classList.add('morte');
    clearTimeout(this._hxt); this._hxt = setTimeout(() => x.classList.remove('on', 'morte'), morte ? 260 : 160); }
  weapon(p, W) {
    const f = p.w === 2 && p.fogo ? p.fogo.info() : null; // armas-v2: arma de fogo equipada (nome, carregadas/capacidade, reserva, tipo)
    document.body.classList.toggle('fogo', !!f); if (!f) { const bm = $('bMira'); if (bm) bm.classList.remove('on'); }
    if (f) { $('wname').textContent = f.name; $('wammo').textContent = `${f.n}/${f.cap} · ${f.reserva}${f.tipo !== 'comum' || f.tipoCarregado !== 'comum' ? ' · ' + f.nomeTipo.replace(/^(Munição|Cartucho) /, '') : ''}${f.recarregando ? ' · recarregando' : ''}`; }
    else { $('wname').textContent = W.name; $('wammo').textContent = W.melee ? '' : `${p.ammo} balas`; }
    const n = p.dyn; $('bombN').textContent = n; $('bBomb').classList.toggle('hide', !(n > 0)); // BOMBA só com dinamite
    this.hotbar();
  }
  hurt() { const v = $('vig'); v.style.opacity = 1; clearTimeout(this._vt); this._vt = setTimeout(() => v.style.opacity = 0, 250); }
  // escreve no DOM só quando o valor mostrado muda (antes: textos e estilos reescritos todo quadro = 1 layout por quadro)
  _w(key, val, fn) { const c = this._c || (this._c = {}); if (c[key] === val) return; c[key] = val; fn(val); }
  update(dt, p, game, zombies, real = dt) {
    const E = this._el || (this._el = { msg: $('msg'), hpb: $('hpb').firstChild, hpv: $('hpv'), stb: $('stb').firstChild, stv: $('stv'), fdb: $('fdb').firstChild, fdv: $('fdv'), stHp: $('stHp'), stFd: $('stFd'), clk: $('clockTxt'), bLight: $('bLight') });
    this.msgT -= dt; if (this.msgT <= 0 && E.msg.style.opacity !== '0') E.msg.style.opacity = 0;
    const bar = (v) => Math.round(Math.max(0, Math.min(100, v)) * 2) / 200; // 0,5% (abaixo de 1 px na barra)
    this._w('hpb', bar(p.hp), (v) => E.hpb.style.transform = `scaleX(${v})`); this._w('hpv', Math.ceil(p.hp), (v) => E.hpv.textContent = v);
    this._w('stb', bar(p.stam), (v) => E.stb.style.transform = `scaleX(${v})`); this._w('stv', Math.round(p.stam), (v) => E.stv.textContent = v);
    this._w('fdb', bar(p.food), (v) => E.fdb.style.transform = `scaleX(${v})`); this._w('fdv', Math.round(p.food), (v) => E.fdv.textContent = v);
    this._w('hpLow', p.hp < 30, (v) => E.stHp.classList.toggle('low', v)); this._w('fdLow', p.food < 20, (v) => E.stFd.classList.toggle('low', v));
    const ck = game.clock, night = ck.isNight;
    if (night !== this.wasNight) { this.wasNight = night; $('clockIc').innerHTML = icon(night ? 'moon' : 'sun'); }
    this._w('clk', `Dia ${ck.day} · ${ck.hhmm}${ck.speed > 1 ? ` ×${ck.speed}` : ''}`, (v) => E.clk.textContent = v);
    // LUZ: aparece à noite, no lusco-fusco, sob telhado ou com a lanterna ligada (de dia também pelo menu ≡ ou tecla F)
    this.darkT -= real; if (this.darkT <= 0) { this.darkT = 0.4; this.indoor = this._roof(p); }
    const dark = night || ck.phase === 'Pôr do sol' || ck.phase === 'Amanhecer' || ck.phase === 'Madrugada' || this.indoor;
    this._w('lHide', !(dark || p.light), (v) => E.bLight.classList.toggle('hide', v)); this._w('lOn', !!p.light, (v) => E.bLight.classList.toggle('on', v));
    if (this.menuOpen) this._menuInfo();
    // zumbis-v1: quanto você foi notado (olho: some calmo e de pé; cinza agachado sem ninguém notar; amarelo desconfiado; vermelho visto)
    { const n = zombies ? zombies.notado || 0 : 0, ag = !!p.agachado, nv = n >= 1 ? 3 : n >= 0.3 ? 2 : n > 0.05 ? 1 : 0;
      const el = E.furt || (E.furt = $('furt')), fi = E.furtI || (E.furtI = el && el.querySelector('u'));
      if (el) { this._w('fV', !(ag || nv > 0), (v) => el.hidden = v); this._w('fN', nv, (v) => { el.className = 'n' + v; el.setAttribute('aria-label', ['Escondido', 'Quase notado', 'Desconfiado', 'Visto'][v]); });
        this._w('fK', Math.round(Math.min(1, n) * 20) / 20, (v) => fi && (fi.style.transform = `scaleX(${v})`)); }
      this._w('agOn', ag, (v) => E.bAg ? E.bAg.classList.toggle('on', v) : (E.bAg = $('bAgachar')) && E.bAg.classList.toggle('on', v)); }
    if (game.vento && document.body.classList.contains('luneta')) { const V = game.vento, el = this._lunV || (this._lunV = $('lunVento'));
      // seta em relação à câmera (8 direções) + força com 1 casa
      const tx = V.v.x * Math.cos(p.yaw) - V.v.z * Math.sin(p.yaw), ty = V.v.x * Math.sin(p.yaw) + V.v.z * Math.cos(p.yaw), k = Math.round((Math.atan2(tx, -ty) / (Math.PI / 4) + 8)) % 8;
      if (el) this._w('lunV', V.forca < 0.6 ? 'Vento calmo' : `Vento ${'↑↗→↘↓↙←↖'[k]} ${V.forca.toFixed(1).replace('.', ',')} m/s`, (v) => el.textContent = v); }
    this.frames++; this.fpsT += real;
    if (this.fpsT > 1) { const f = game.prof; $('fps').textContent = `${Math.round(this.frames / this.fpsT)} fps` + (game.debug ? ` · fís ${f.phys.toFixed(1)} mundo ${f.world.toFixed(1)} zumb ${f.zomb.toFixed(1)} hud ${f.misc.toFixed(1)} render ${f.render.toFixed(1)} ms · ${game.world.debrisCount} destroços · colisões ${game.world.cells.filter(c => c.loaded).length} setores, fila ${game.world.sstat.pending}, fatia ${game.world.sstat.last.toFixed(1)} ms` : ''); this.frames = 0; this.fpsT = 0; }
    this.streetT -= dt;
    if (this.streetT <= 0) {
      this.streetT = 0.7;
      const r = this.world.nearestRoad(p.pos.x, p.pos.z, 30); const road = this.world.map.roads[r.i];
      const nm = road && road[3] ? road[3] : ''; if ($('street').textContent !== nm) $('street').textContent = nm;
    }
    this.t -= dt; if (this.t > 0) return; this.t = 0.12;
    this._mini(p, zombies); this._compass(p);
  }
  // algo sólido logo acima da cabeça (telhado/laje) = ambiente escuro
  _roof(p) {
    const R = p.R, o = p.camera.position;
    const hit = p.rw.castRay(new R.Ray({ x: o.x, y: o.y + 0.3, z: o.z }, { x: 0, y: 1, z: 0 }), 12, true, undefined, undefined, p.col, undefined);
    return !!hit;
  }
  _compass(p) {
    const g = this.cmp, W = 460, H = 36, ppd = 2.5, hd = ((-p.yaw * 180 / Math.PI) % 360 + 360) % 360;
    g.clearRect(0, 0, W, H); g.textAlign = 'center'; g.textBaseline = 'top'; g.font = '600 20px "Barlow Condensed", "Arial Narrow", sans-serif';
    for (let a = Math.ceil((hd - 92) / 15) * 15; a <= hd + 92; a += 15) {
      const x = W / 2 + (a - hd) * ppd, deg = ((a % 360) + 360) % 360, fade = 1 - Math.abs(x - W / 2) / (W / 2);
      g.globalAlpha = Math.max(0, fade) * 0.95;
      if (deg % 45 === 0) { g.fillStyle = deg === 0 ? '#e8b923' : '#e9e4d4'; g.fillText(LBL[deg / 45], x, 2); }
      else { g.fillStyle = '#e9e4d4'; g.fillRect(x - 1, 24, 2, 10); }
    }
    g.globalAlpha = 1; g.fillStyle = '#e8b923'; g.beginPath(); g.moveTo(W / 2, 26); g.lineTo(W / 2 - 7, 36); g.lineTo(W / 2 + 7, 36); g.closePath(); g.fill();
  }
  // maos-v26: VENTO (vento.js) — seta pequena (maos-v28: no quadrado #vento do topo direito, onde era o minimapa), apontando para onde o vento sopra em relação à
  // câmera (para cima = para a frente); 1 a 3 riscos na cauda = fraco/médio/forte; calmo = só um ponto. Na luneta: força em m/s.
  _vento(g, S, p) {
    const V = this.game?.vento; if (!V) return;
    const n = V.nivel(), cx = 25, cy = S - 25, sy = Math.sin(p.yaw), cy0 = Math.cos(p.yaw);
    g.save(); g.translate(cx, cy); g.fillStyle = 'rgba(0,0,0,.55)'; g.beginPath(); g.arc(0, 0, 18, 0, 6.283); g.fill();
    g.strokeStyle = g.fillStyle = 'rgba(233,228,212,.92)'; g.lineWidth = 2.6; g.lineCap = 'round';
    if (n === 0) { g.beginPath(); g.arc(0, 0, 2.6, 0, 6.283); g.fill(); g.restore(); return; }
    // direção na tela: frente = (−sen yaw, −cos yaw), direita = (cos yaw, −sen yaw) no chão (x leste, z sul)
    const fx = -sy, fz = -cy0, rx = cy0, rz = -sy, wx = V.v.x, wz = V.v.z, tx = wx * rx + wz * rz, ty = -(wx * fx + wz * fz);
    g.rotate(Math.atan2(tx, -ty)); // 0 = para cima
    g.beginPath(); g.moveTo(0, 11); g.lineTo(0, -8); g.stroke();
    g.beginPath(); g.moveTo(0, -13); g.lineTo(-6, -5); g.lineTo(6, -5); g.closePath(); g.fill();
    for (let i = 0; i < n; i++) { const y = 11 - i * 4.5; g.beginPath(); g.moveTo(0, y); g.lineTo(5, y + 3.5); g.stroke(); }
    g.restore();
  }
  _mini(p, zombies) {
    if (this.vt) { this.vt.clearRect(0, 0, this.vt.canvas.width, this.vt.canvas.height); this._vento(this.vt, this.vt.canvas.width, p); } // maos-v28: vento no botão próprio
    if (!this.mm) return;
    const g = this.mm, S = this.mm.canvas.width, R = S / 2, W = this.world.W, H = this.world.H;
    const range = 90; // metros do centro à borda
    const iw = this.img.width, ih = this.img.height, ppm = iw / W;
    g.save(); g.clearRect(0, 0, S, S);
    g.translate(R, R); g.rotate(this.northUp ? 0 : p.yaw); const sc = R / range; g.scale(sc, sc);
    const sx = (p.pos.x + W / 2) * ppm, sz = (p.pos.z + H / 2) * (ih / H);
    g.drawImage(this.img, sx - range * 1.5 * ppm, sz - range * 1.5 * ppm, range * 3 * ppm, range * 3 * ppm, -range * 1.5, -range * 1.5, range * 3, range * 3);
    g.fillStyle = 'rgba(0,0,0,.25)'; g.fillRect(-range * 2, -range * 2, range * 4, range * 4);
    g.fillStyle = '#ff3b2f';
    for (const z of zombies.list) {
      if (z.dead) continue; const dx = z.x - p.pos.x, dz = z.z - p.pos.z;
      if (dx * dx + dz * dz > range * range * 1.2) continue;
      g.fillRect(dx - 2.5, dz - 2.5, 5, 5);
    }
    g.restore();
    g.save(); g.translate(R, R); if (this.northUp) g.rotate(-p.yaw);
    g.fillStyle = '#e8b923'; g.beginPath(); g.moveTo(0, -8); g.lineTo(-5.5, 6); g.lineTo(5.5, 6); g.closePath(); g.fill(); g.restore();
    if (document.body.classList.contains('diag')) { // marca do norte (só no diagnóstico)
      const a = this.northUp ? 0 : p.yaw, nx = R + Math.sin(a) * (R - 16), ny = R - Math.cos(a) * (R - 16);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.beginPath(); g.arc(nx, ny, 10, 0, 6.283); g.fill();
      g.fillStyle = '#ff5a4a'; g.font = 'bold 14px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('N', nx, ny + 1);
    }
  }
}
