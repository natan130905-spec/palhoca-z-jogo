// sobrevivencia-c: minijogos curtos (2–6 s), de tocar, sempre opcionais: "Pular" (ou não tocar) resolve sozinho com um resultado menor.
//   calor  (cozinhar): segure o marcador na faixa verde tocando. bem cozido / normal / queimado / cru.
//   tempo  (móvel emperrado, cordão do gerador, pregos da barricada): um cursor vai e volta; toque quando ele passar na faixa verde.
//   gazua  (sobrevivencia-d, fechaduras): a gazua vai e volta dentro da fechadura; quando passa no ponto do pino ela acende — toque
//          para assentar o pino. A barra de TENSÃO enche sozinha (e mais a cada toque errado); cheia = a gazua escapa (falhou).
//          Fechadura difícil = mais pinos, ponto menor, gazua mais rápida. resultado 'ok' | 'falhou' | 'pulou'.
// O tempo anda com o dt do jogo (sobrev.update): parar o jogo para o minijogo. Mexer-se cancela (a ação continua sendo do sobrev).
// Entrada: botão grande (toque/clique), Espaço ou E. Teste: mini.tocar() pelo código.

const CSS = `
#svMini{position:fixed;left:50%;bottom:max(14px,env(safe-area-inset-bottom));transform:translateX(-50%);z-index:36;width:min(560px,92vw);
 background:rgba(14,16,18,.86);border:1px solid rgba(255,255,255,.16);border-radius:14px;padding:9px 12px 12px;color:#f1ede4;font:600 13px/1.25 system-ui,sans-serif;
 user-select:none;-webkit-user-select:none;touch-action:none}
#svMini .tt{display:flex;align-items:baseline;gap:8px;margin-bottom:7px}#svMini .tt b{font-size:14px}#svMini .tt em{font-style:normal;color:#b9b2a2;font-weight:500;font-size:12px}
#svMini .tt .pl{margin-left:auto;min-width:64px;min-height:36px;border-radius:9px;border:1px solid #4a4e54;background:#2a2d31;color:#e9e4d8;font:600 13px system-ui}
#svMini .tr{position:relative;height:26px;border-radius:8px;background:#2b2e32;overflow:hidden;border:1px solid #3c4046}
#svMini .vd{position:absolute;top:0;bottom:0;background:rgba(70,190,90,.55);border-left:2px solid #5fe07a;border-right:2px solid #5fe07a}
#svMini .vm{position:absolute;top:0;bottom:0;right:0;background:rgba(210,60,40,.45)}
#svMini .mk{position:absolute;top:-3px;bottom:-3px;width:8px;margin-left:-4px;border-radius:4px;background:#ffe27a;box-shadow:0 0 6px #ffcf40}
#svMini .rs{display:flex;gap:6px;margin:7px 0 0;min-height:16px;font-size:12px;color:#cfc8b8}#svMini .rs i{width:14px;height:14px;border-radius:50%;background:#3a3d42;display:inline-block}
#svMini .rs i.ok{background:#5fe07a}#svMini .rs i.no{background:#e0503a}
#svMini .bt{display:block;width:100%;min-height:64px;margin-top:8px;border-radius:12px;border:0;background:#e8b923;color:#1b1d20;font:800 18px system-ui;letter-spacing:.5px}
#svMini .bt:active{transform:scale(.98);background:#ffd24a}
#svMini.fim .bt{background:#3a3d42;color:#cfc8b8}
#svMini .vd.f{background:rgba(70,190,90,.26);border-color:rgba(95,224,122,.55)}#svMini .mk.q{background:#8dffa8;box-shadow:0 0 12px #5fe07a}
#svMini .ts{height:7px;margin-top:6px;border-radius:4px;background:#2b2e32;overflow:hidden}#svMini .ts i{display:block;height:100%;width:0;background:linear-gradient(90deg,#e8b923,#e0503a)}
#svMini .rs b.pn{width:11px;height:18px;border-radius:3px 3px 1px 1px;background:#3a3d42;display:inline-block;transform:translateY(5px);transition:transform .12s}#svMini .rs b.pn.ok{background:#e8b923;transform:none}`;

let _css = false;
export class Minijogo {
  // o = { tipo: 'calor'|'tempo', titulo, sub, botao, dur, alvos (tempo: quantos acertos), tentativas, largura (faixa verde), vel, som(evento) }
  constructor(sv, o) {
    this.sv = sv; this.g = sv.g; this.o = o; this.t = 0; this.feito = false; this.resultado = null; this.toques = 0; this.acertos = 0; this.erros = 0; this.marcas = [];
    if (o.tipo === 'calor') { this.h = 0.3; this.verde = [0.45, 0.72]; this.tVerde = 0; this.tVerm = 0; this.somaH = 0; }
    else if (o.tipo === 'gazua') { this.c = 0; this.dir = 1; this.pinos = o.pinos || 3; this.assentados = 0; this.tensao = 0; this._zona(); }
    else { this.c = 0; this.dir = 1; const w = o.largura || 0.16, c0 = 0.35 + this._r() * 0.35; this.verde = [c0, c0 + w]; }
    this.el = null; if (typeof document !== 'undefined') this._dom();
  }
  _zona() { const w = this.o.largura || 0.15, c0 = 0.1 + this._r() * (0.8 - w); this.verde = [c0, c0 + w];
    if (this.el) this.el.querySelector('.vd').style.left = (c0 * 100) + '%'; }
  _r() { const s = (this._s = ((this._s || 12345) * 16807) % 2147483647); return s / 2147483647; }
  _dom() {
    if (!_css) { const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st); _css = true; }
    const o = this.o, el = (this.el = document.createElement('div')); el.id = 'svMini';
    el.innerHTML = `<div class="tt"><b>${o.titulo}</b><em>${o.sub || ''}</em><button class="pl" type="button">Pular</button></div>
      <div class="tr"><div class="vd"></div>${o.tipo === 'calor' ? '<div class="vm"></div>' : ''}<div class="mk"></div></div>${o.tipo === 'gazua' ? '<div class="ts"><i></i></div>' : ''}
      <div class="rs"></div><button class="bt" type="button">${o.botao || 'TOCAR'}</button>`;
    document.body.appendChild(el);
    const vd = el.querySelector('.vd'); vd.style.left = (this.verde[0] * 100) + '%'; vd.style.width = ((this.verde[1] - this.verde[0]) * 100) + '%';
    if (o.tipo === 'calor') el.querySelector('.vm').style.left = '88%';
    if (o.tipo === 'gazua') { vd.classList.add('f'); this.ts = el.querySelector('.ts i'); el.querySelector('.pl').textContent = o.pular || 'Pular'; }
    this.mk = el.querySelector('.mk'); this.rs = el.querySelector('.rs');
    const toque = (e) => { e.preventDefault(); e.stopPropagation(); this.tocar(); };
    el.querySelector('.bt').addEventListener('pointerdown', toque);
    el.querySelector('.pl').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.pular(); });
    el.addEventListener('pointerdown', (e) => e.stopPropagation()); el.addEventListener('touchstart', (e) => e.stopPropagation(), { passive: true });
    this._kb = (e) => { if (e.repeat || this.feito) return; if (e.code === 'Space' || e.code === 'KeyE') { e.preventDefault(); e.stopImmediatePropagation(); this.tocar(); } };
    addEventListener('keydown', this._kb, true);
    this._marcas();
  }
  _marcas() { if (!this.rs) return; const o = this.o;
    if (o.tipo === 'calor') { this.rs.textContent = o.dica || 'Toque para esquentar · fique no verde'; return; }
    if (o.tipo === 'gazua') { let h = ''; for (let i = 0; i < this.pinos; i++) h += `<b class="pn${i < this.assentados ? ' ok' : ''}"></b>`; this.rs.innerHTML = h + `<span>${o.dica || ''}</span>`; return; }
    const n = o.alvos || 1, max = o.tentativas || n; let h = ''; for (let i = 0; i < max; i++) h += `<i class="${this.marcas[i] || ''}"></i>`; this.rs.innerHTML = h + `<span>${o.dica || ''}</span>`; }
  tocar() {
    if (this.feito) return; this.toques++; const o = this.o;
    if (o.tipo === 'calor') { this.h = Math.min(1, this.h + 0.15); o.som && o.som('toque'); return; }
    if (o.tipo === 'gazua') { const ok = this.c >= this.verde[0] && this.c <= this.verde[1];
      if (ok) { this.acertos++; this.assentados++; o.som && o.som('pino'); if (this.assentados >= this.pinos) { this._marcas(); return this._fim(); } this._zona(); }
      else { this.erros++; this.tensao += o.erro ?? 0.2; o.som && o.som('erro'); if (this.tensao >= 1) return this._fim(); }
      this._marcas(); return; }
    const ok = this.c >= this.verde[0] && this.c <= this.verde[1];
    if (ok) this.acertos++; else this.erros++; this.marcas.push(ok ? 'ok' : 'no'); this._marcas(); o.som && o.som(ok ? 'acerto' : 'erro');
    // novo lugar da faixa a cada toque (prego seguinte)
    const w = this.verde[1] - this.verde[0], c0 = 0.15 + this._r() * (0.7 - w); this.verde = [c0, c0 + w];
    if (this.el) { const vd = this.el.querySelector('.vd'); vd.style.left = (c0 * 100) + '%'; }
    if (this.acertos >= (o.alvos || 1) || this.marcas.length >= (o.tentativas || o.alvos || 1)) this._fim();
  }
  pular() { if (this.feito) return; this.pulou = true; this.o.som && this.o.som('pular'); this._fim(); }
  update(dt) {
    if (this.feito) return; const o = this.o; this.t += dt;
    if (o.tipo === 'calor') { // esfria sozinho (com um pouco de variação); tocar esquenta
      this.h = Math.max(0, this.h - dt * (0.16 + 0.08 * Math.sin(this.t * 2.3)));
      if (this.h >= this.verde[0] && this.h <= this.verde[1]) this.tVerde += dt; if (this.h >= 0.88) this.tVerm += dt; this.somaH += this.h * dt;
      if (this.mk) this.mk.style.left = (this.h * 100).toFixed(1) + '%';
      if (this.tVerm > 1.0 || this.t >= (o.dur || 5)) this._fim();
    } else if (o.tipo === 'gazua') {
      this.c += this.dir * dt * (o.vel ?? 1); if (this.c > 1) { this.c = 2 - this.c; this.dir = -1; } if (this.c < 0) { this.c = -this.c; this.dir = 1; }
      this.tensao += dt / (o.dur || 7); const q = this.c >= this.verde[0] && this.c <= this.verde[1];
      if (this.mk) { this.mk.style.left = (this.c * 100).toFixed(1) + '%'; this.mk.classList.toggle('q', q); } if (this.ts) this.ts.style.width = Math.min(100, this.tensao * 100).toFixed(1) + '%';
      if (this.tensao >= 1) this._fim();
    } else {
      this.c += this.dir * dt * (o.vel || 1.1); if (this.c > 1) { this.c = 2 - this.c; this.dir = -1; } if (this.c < 0) { this.c = -this.c; this.dir = 1; }
      if (this.mk) this.mk.style.left = (this.c * 100).toFixed(1) + '%';
      if (this.t >= (o.dur || 5)) this._fim();
    }
  }
  _fim() {
    if (this.feito) return; this.feito = true; const o = this.o;
    if (o.tipo === 'calor') {
      const f = this.tVerde / Math.max(0.5, this.t), med = this.somaH / Math.max(0.5, this.t);
      this.resultado = this.pulou || this.toques === 0 ? 'normal' : this.tVerm > 1.0 ? 'queimado' : f >= 0.5 ? 'bem' : med < 0.36 ? 'cru' : 'normal';
    } else if (o.tipo === 'gazua') this.resultado = this.pulou ? 'pulou' : this.assentados >= this.pinos ? 'ok' : 'falhou';
    else this.resultado = this.pulou ? 'pulou' : this.acertos;
    if (this.el) this.el.classList.add('fim');
    this.fechar();
  }
  fechar() { if (this._kb) { removeEventListener('keydown', this._kb, true); this._kb = null; } if (this.el) { this.el.remove(); this.el = null; } }
}
