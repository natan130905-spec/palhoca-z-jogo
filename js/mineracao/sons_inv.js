// mineracao-v1: sons do inventário ("um barulho gostosinho… de mexer nos objetos"). Tudo SINTETIZADO aqui (Web Audio: osciladores e
// ruído filtrado com envelopes curtos) — nenhuma gravação, nada copiado de jogo nenhum. Ideia: cliques macios para andar na grade,
// "tum" com peso ao pegar e pousar, camada do material por cima (metal, pano, vidro, madeira, pacote de comida, terra/pedra),
// catraca ao girar, zíper/fecho da mochila ao abrir/fechar, acorde curto ao fabricar e zumbido grave de erro. Volume num ganho próprio
// (0,85) que entra no mestre do jogo (mesmo limitador dos outros sons). Vibração curta no celular onde o jogo já vibrava.
import { ITEMS } from '../items.js';

/** classe de material do item (camada do som) */
export function materialDe(id) {
  const d = ITEMS[id]; if (!d) return 'madeira';
  if (['agua', 'refrigerante', 'remedio', 'vidro', 'leite', 'leite_azedo'].includes(id)) return 'vidro';
  if (['terra', 'argila', 'areia', 'saco_areia'].includes(id)) return 'terra';
  if (['pedra', 'cascalho', 'carvao', 'tijolo', 'cimento', 'argamassa'].includes(id)) return 'pedra';
  if (['tabua', 'taco', 'martelo'].includes(id)) return 'madeira';
  if (d.cat === 'roupa' || ['bandagem', 'corda', 'camiseta'].includes(id)) return 'pano';
  if (d.cat === 'comida') return id.startsWith('lata') || id.startsWith('feijao') ? 'metal' : 'comida';
  if (['arma', 'municao', 'acessorio', 'ferramenta', 'explosivo'].includes(d.cat) || ['chapa_metal', 'sucata', 'pregos', 'pecas_carro', 'bateria_carro', 'combustivel'].includes(id)) return 'metal';
  return 'madeira';
}

export class SonsInv {
  constructor(game) { this.g = game; this.n = 0; this.ultimo = {}; this.log = null; }
  get A() { return this.g.audio; }
  _ok() { const A = this.A; if (!A || !A.ctx) return false; if (!this.out || this._m !== A.master) { this._m = A.master; this.out = A.ctx.createGain(); this.out.gain.value = 0.85; this.out.connect(A.master); } return true; } // contexto/saída novos (ex.: vídeo offline) refazem a ligação
  _marca(k) { this.n++; this.ultimo[k] = (this.ultimo[k] || 0) + 1; if (this.log) this.log.push([+(this.A.ctx.currentTime).toFixed(3), k]); }
  // ---- blocos
  _tom(t, dur, f0, f1, g, tipo = 'sine', at = 0.003) {
    const c = this.A.ctx, o = c.createOscillator(), v = c.createGain(); o.type = tipo; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + at); v.gain.exponentialRampToValueAtTime(0.0008, t + dur); o.connect(v); v.connect(this.out); o.start(t); o.stop(t + dur + 0.03);
  }
  _ru(t, dur, f, q, g, tipo = 'bandpass', at = 0.002, taxa = 1) {
    const A = this.A, c = A.ctx, s = c.createBufferSource(); s.buffer = A.noiseBuf; s.playbackRate.value = taxa;
    const fi = c.createBiquadFilter(); fi.type = tipo; fi.frequency.value = f; fi.Q.value = q; const v = c.createGain();
    v.gain.setValueAtTime(0, t); v.gain.linearRampToValueAtTime(g, t + at); v.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.connect(fi); fi.connect(v); v.connect(this.out); s.start(t, Math.random() * 0.6); s.stop(t + dur + 0.03);
  }
  _j(k = 0.06) { return 1 + (Math.random() * 2 - 1) * k; } // variação de tom (nada soa igual duas vezes)
  _camada(t, mat, k = 1) {
    const j = this._j();
    switch (mat) {
      case 'metal': this._tom(t, 0.22, 1720 * j, 1690 * j, 0.05 * k, 'triangle'); this._tom(t, 0.16, 2790 * j, 2760 * j, 0.03 * k, 'triangle'); this._ru(t, 0.05, 4200, 1.2, 0.05 * k, 'highpass'); break;
      case 'pano': this._ru(t, 0.16, 950 * j, 0.6, 0.13 * k, 'bandpass', 0.025, 0.8); this._ru(t + 0.04, 0.12, 2200 * j, 0.8, 0.05 * k, 'bandpass', 0.02); break;
      case 'vidro': this._tom(t, 0.32, 3150 * j, 3120 * j, 0.055 * k); this._tom(t + 0.004, 0.22, 4720 * j, 4700 * j, 0.025 * k); this._ru(t, 0.03, 5000, 1, 0.04 * k, 'highpass'); break;
      case 'madeira': this._ru(t, 0.07, 1150 * j, 3.2, 0.2 * k, 'bandpass'); this._tom(t, 0.07, 430 * j, 380 * j, 0.09 * k, 'triangle'); break;
      case 'comida': this._ru(t, 0.05, 3000 * j, 0.9, 0.08 * k, 'highpass'); this._ru(t + 0.05, 0.06, 2600 * j, 0.9, 0.06 * k, 'highpass'); this._ru(t + 0.02, 0.1, 900, 0.7, 0.05 * k, 'bandpass', 0.01); break;
      case 'terra': this._ru(t, 0.22, 700 * j, 0.6, 0.16 * k, 'lowpass', 0.02, 0.7); this._ru(t + 0.02, 0.18, 2600 * j, 0.6, 0.04 * k, 'bandpass', 0.03, 1.2); break;
      case 'pedra': this._tom(t, 0.06, 980 * j, 820 * j, 0.06 * k, 'triangle'); this._ru(t, 0.08, 1600 * j, 1.5, 0.14 * k, 'bandpass'); this._ru(t + 0.05, 0.05, 2100 * j, 1.5, 0.06 * k, 'bandpass'); break;
    }
  }
  _tum(t, k = 1, grave = 1) { const j = this._j(0.04); this._tom(t, 0.13, 155 * j * grave, 68 * grave, 0.26 * k); this._ru(t, 0.08, 520 * j, 0.8, 0.16 * k, 'lowpass', 0.002, 0.8); }
  _vib(p) { try { if (this.g.mobile) navigator.vibrate?.(p); } catch (e) {} }
  // ---- eventos
  cursor() { if (!this._ok()) return; const t = this.A.ctx.currentTime, j = this._j(0.05); this._tom(t, 0.028, 2350 * j, 2100 * j, 0.045, 'triangle', 0.001); this._ru(t, 0.014, 3600, 1.2, 0.05, 'highpass', 0.001); this._marca('cursor'); }
  aba() { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._ru(t, 0.05, 2900 * this._j(), 1, 0.08, 'bandpass', 0.004); this._tom(t, 0.03, 1500, 1300, 0.03, 'triangle', 0.001); this._marca('aba'); }
  pegar(id) { if (!this._ok()) return; const t = this.A.ctx.currentTime, m = materialDe(id); this._ru(t, 0.03, 1800, 1, 0.05, 'bandpass', 0.001); this._tum(t + 0.012, 1); this._camada(t + 0.02, m, 1); this._vib(12); this._marca('pegar:' + m); }
  soltar(id) { if (!this._ok()) return; const t = this.A.ctx.currentTime, m = materialDe(id); this._tum(t, 0.85, 0.82); this._camada(t + 0.008, m, 0.7); this._ru(t + 0.05, 0.04, 2400, 1, 0.03, 'bandpass'); this._vib(8); this._marca('soltar:' + m); }
  girar() { if (!this._ok()) return; const t = this.A.ctx.currentTime; for (let k = 0; k < 3; k++) { this._tom(t + k * 0.042, 0.022, 2900 - k * 260, 2500 - k * 200, 0.04, 'square', 0.001); this._ru(t + k * 0.042, 0.02, 3800, 2, 0.04, 'bandpass', 0.001); }
    this._ru(t, 0.14, 1400, 0.7, 0.05, 'bandpass', 0.04); this._marca('girar'); }
  trocar(id) { if (!this._ok()) return; const t = this.A.ctx.currentTime, m = materialDe(id); this._tum(t, 0.7, 0.9); this._camada(t + 0.01, m, 0.6); this._tum(t + 0.075, 0.55, 1.15); this._ru(t + 0.04, 0.06, 1800, 1, 0.05, 'bandpass'); this._marca('trocar'); }
  abrir() { if (!this._ok()) return; const t = this.A.ctx.currentTime; // zíper subindo + aba de lona
    for (let k = 0; k < 9; k++) this._ru(t + k * 0.03 + Math.random() * 0.006, 0.026, 1900 + k * 210, 2.4, 0.075, 'bandpass', 0.001);
    this._ru(t + 0.27, 0.18, 600, 0.7, 0.16, 'lowpass', 0.02, 0.7); this._tum(t + 0.3, 0.55, 0.8); this._vib(14); this._marca('abrir'); }
  fechar() { if (!this._ok()) return; const t = this.A.ctx.currentTime; // aba descendo + zíper fechando + fecho
    this._ru(t, 0.14, 650, 0.7, 0.14, 'lowpass', 0.02, 0.7);
    for (let k = 0; k < 7; k++) this._ru(t + 0.05 + k * 0.026, 0.024, 3300 - k * 200, 2.4, 0.07, 'bandpass', 0.001);
    this._tom(t + 0.25, 0.04, 1250, 1150, 0.06, 'triangle', 0.001); this._tom(t + 0.262, 0.05, 1880, 1820, 0.045, 'triangle', 0.001); this._tum(t + 0.25, 0.5, 1.1); this._marca('fechar'); }
  erro() { if (!this._ok()) return; const t = this.A.ctx.currentTime; for (const d of [0, 0.115]) { this._tom(t + d, 0.09, 148, 140, 0.05, 'square', 0.004); this._tom(t + d, 0.09, 153, 144, 0.035, 'sawtooth', 0.004); } this._vib([16, 50, 16]); this._marca('erro'); }
  segura() { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._tom(t, 0.5, 260, 520, 0.035, 'triangle', 0.08); this._ru(t, 0.5, 900, 0.8, 0.03, 'bandpass', 0.2, 0.9); this._marca('segura'); }
  carrega() { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._ru(t, 0.03, 2600, 2, 0.05, 'bandpass', 0.001); this._marca('carrega'); }
  cancela() { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._tom(t, 0.12, 420, 230, 0.04, 'triangle', 0.003); this._marca('cancela'); }
  confirma() { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._tom(t, 0.03, 2000, 1800, 0.05, 'triangle', 0.001); this._tum(t + 0.01, 0.6, 1); this._marca('confirma'); }
  criar(id) { if (!this._ok()) return; const t = this.A.ctx.currentTime; this._tum(t, 1, 0.95); this._camada(t + 0.01, materialDe(id), 1);
    [659.3, 987.8, 1318.5].forEach((f, k) => { this._tom(t + 0.07 + k * 0.065, 0.42, f, f * 0.998, 0.07, 'triangle', 0.004); this._tom(t + 0.07 + k * 0.065, 0.3, f * 2.01, f * 2, 0.018, 'sine', 0.004); });
    this._vib([10, 30, 22]); this._marca('criar'); }
  /** material que caiu na mochila ao cavar */
  material(mat) { if (!this._ok()) return; const t = this.A.ctx.currentTime, m = mat === 'pedra' || mat === 'asfalto' || mat === 'concreto' || mat === 'cascalho' ? 'pedra' : 'terra'; this._tum(t, 0.6, 0.9); this._camada(t + 0.01, m, 0.8); this._marca('cavado'); }
}

/** liga os sons aos métodos do inventário (embrulho na instância; o invui.js não muda) */
export function ligarInventario(U, S) {
  if (!U || !S) return;
  const envolve = (nome, fn) => { const o = U[nome]; if (typeof o !== 'function') return; const b = o.bind(U); U[nome] = function (...a) { return fn(b, a); }; };
  envolve('toggle', (b, a) => { const antes = U.open; const r = b(...a); if (!U.loading && U.open !== antes) (U.open ? S.abrir() : S.fechar()); return r; });
  envolve('setTab', (b, a) => { const antes = U.tab, r = b(...a); if (U.open && U.tab !== antes) S.aba(); return r; });
  envolve('_select', (b, a) => { const antesSel = U.sel, antesC = U.selC, antesHold = U.hold; const r = b(...a); const e = U.sel >= 0 ? U._cont(U.selC).slots[U.sel] : null;
    if (U.hold && e && !(antesHold && antesSel === U.sel && antesC === U.selC)) S.pegar(e.id); else if (U.sel !== antesSel || U.selC !== antesC || !e) S.cursor(); return r; });
  envolve('placeAt', (b, a) => { const src = U._cont(U.selC), e = src && U.sel >= 0 ? src.slots[U.sel] : null, id = e && e.id, pv = U._preview(a[0], a[1]), cruz = a[0] !== U.selC;
    const r = b(...a); if (r && id) { if (pv && pv.junta || cruz) S.trocar(id); else S.soltar(id); } return r; });
  envolve('rotateHold', (b, a) => { const antes = U.holdR, r = b(...a); if (U.holdR !== antes) S.girar(); return r; });
  envolve('_nao', (b, a) => { S.erro(); return b(...a); });
  envolve('cancelHold', (b, a) => { const e = U.sel >= 0 && U.hold ? U._cont(U.selC).slots[U.sel] : null; const r = b(...a); if (e) S.soltar(e.id); return r; });
  envolve('_equipar', (b, a) => { const r = b(...a); if (a[0]) S.trocar(a[0].id); return r; });
}
