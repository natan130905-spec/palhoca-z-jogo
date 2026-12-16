// carro-interior-v1 — partes "vivas" da cabine do carro em uso:
//  - quadro de instrumentos (canvas 512×192 → textura do plano 'quadro'): velocímetro, gasolina, condição do motor (ponteiros) e luzes de aviso
//    (bateria, gasolina na reserva, motor/condição baixa, freio de mão, pneu furado) — só desenhos, sem texto/marca; redesenha a ~10 Hz e só se mudou;
//  - multimídia (canvas 512×288 → plano 'tela'): tela inicial do rádio (relógio do jogo, música, volume, toque para abrir) — desliga com o motor;
//  - brilho do painel à noite no interior (BRILHO do material do carro), faróis (lentes acesas + mancha no chão), freio de mão, porta-luvas e quebra-sóis.
// Canvas criados uma vez (as texturas entram nos materiais antes do aquecimento dos sombreadores: nada compila ao entrar no carro).
import * as THREE from 'three';
import { BRILHO } from './veiculos_modelo.js';
import { TANQUE, VEL_MAX } from './veiculos_dados.js';

let _cv = null;
// canvas + texturas (chamado por materiaisCarro antes de aquecer)
export function texturasCabine() {
  if (_cv) return _cv;
  if (typeof document === 'undefined') return (_cv = { quadro: null, tela: null });
  const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2; return { c, x: c.getContext('2d'), t }; };
  _cv = { quadro: mk(512, 192), tela: mk(512, 288) };
  desenhaQuadro(_cv.quadro, { kmh: 0, comb: 0, cond: 1, avisos: {}, ligado: false });
  desenhaTela(_cv.tela, { ligado: false });
  return _cv;
}

// ------------------------------------------------------------------------------------------------ quadro de instrumentos
function mostrador(x, cx, cy, r, a0, a1, marcas, grossas, vermelho) {
  const g = x.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r); g.addColorStop(0, '#1b1f22'); g.addColorStop(1, '#070809');
  x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill();
  x.strokeStyle = '#3a4045'; x.lineWidth = 3; x.beginPath(); x.arc(cx, cy, r - 1.5, 0, 7); x.stroke();
  for (let i = 0; i <= marcas; i++) { const a = a0 + (a1 - a0) * i / marcas, gr = i % grossas === 0, ver = vermelho !== undefined && i / marcas >= vermelho;
    x.strokeStyle = ver ? '#d0392b' : gr ? '#e9e4d8' : '#8c8a84'; x.lineWidth = gr ? 3.2 : 1.6; const r0 = r - (gr ? 17 : 11), r1 = r - 5;
    x.beginPath(); x.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0); x.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1); x.stroke(); }
}
function ponteiro(x, cx, cy, r, a, cor = '#ff5a2a') {
  x.save(); x.shadowColor = cor; x.shadowBlur = 6; x.strokeStyle = cor; x.lineWidth = 3.5; x.lineCap = 'round';
  x.beginPath(); x.moveTo(cx - Math.cos(a) * 10, cy - Math.sin(a) * 10); x.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); x.stroke(); x.restore();
  x.fillStyle = '#2a2d30'; x.beginPath(); x.arc(cx, cy, 8, 0, 7); x.fill();
}
// ícones de aviso (desenhos simples, sem letras)
function icone(x, tipo, cx, cy, on) {
  const cor = on ? (tipo === 'comb' || tipo === 'pneu' ? '#ffb020' : '#ff3b2a') : '#1c1f21';
  x.save(); x.strokeStyle = cor; x.fillStyle = cor; x.lineWidth = 2.4; if (on) { x.shadowColor = cor; x.shadowBlur = 8; }
  if (tipo === 'bat') { x.strokeRect(cx - 11, cy - 6, 22, 13); x.fillRect(cx - 8, cy - 9, 4, 3); x.fillRect(cx + 4, cy - 9, 4, 3); }
  if (tipo === 'comb') { x.strokeRect(cx - 9, cy - 9, 11, 18); x.beginPath(); x.moveTo(cx + 2, cy - 4); x.lineTo(cx + 8, cy); x.lineTo(cx + 8, cy + 7); x.stroke(); }
  if (tipo === 'motor') { x.beginPath(); x.moveTo(cx - 12, cy + 6); x.lineTo(cx - 12, cy - 4); x.lineTo(cx - 5, cy - 4); x.lineTo(cx - 3, cy - 8); x.lineTo(cx + 5, cy - 8); x.lineTo(cx + 7, cy - 4); x.lineTo(cx + 12, cy - 4); x.lineTo(cx + 12, cy + 6); x.closePath(); x.stroke(); }
  if (tipo === 'freio') { x.beginPath(); x.arc(cx, cy, 8, 0, 7); x.stroke(); x.beginPath(); x.arc(cx, cy, 12, -0.9, 0.9); x.stroke(); x.beginPath(); x.arc(cx, cy, 12, Math.PI - 0.9, Math.PI + 0.9); x.stroke(); }
  if (tipo === 'pneu') { x.beginPath(); x.arc(cx, cy + 2, 10, Math.PI * 0.85, Math.PI * 2.15); x.stroke(); x.fillRect(cx - 1.2, cy - 5, 2.4, 6); x.fillRect(cx - 1.2, cy + 3, 2.4, 2.4); }
  x.restore();
}
export function desenhaQuadro(Q, s) {
  const x = Q.x, W = 512, H = 192; x.fillStyle = '#050606'; x.fillRect(0, 0, W, H);
  const luz = s.ligado ? 1 : 0.25; x.globalAlpha = luz;
  // velocímetro (esquerda): 0..160 km/h em 240°
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25; mostrador(x, 118, 98, 86, a0, a1, 32, 4, 0.82);
  ponteiro(x, 118, 98, 70, a0 + (a1 - a0) * Math.min(1, s.kmh / 160));
  // direita: gasolina (meia-lua de cima) e condição do motor (meia-lua de baixo)
  mostrador(x, 394, 98, 86, Math.PI * 1.15, Math.PI * 1.85, 8, 4, undefined);
  x.fillStyle = '#d0392b'; x.beginPath(); x.arc(394 + Math.cos(Math.PI * 1.15) * 72, 98 + Math.sin(Math.PI * 1.15) * 72, 4, 0, 7); x.fill(); // reserva
  ponteiro(x, 394, 98, 66, Math.PI * 1.15 + Math.PI * 0.7 * s.comb, '#ffb020');
  x.strokeStyle = '#8c8a84'; x.lineWidth = 2; for (let i = 0; i <= 6; i++) { const a = Math.PI * 0.15 + Math.PI * 0.7 * i / 6; x.beginPath(); x.moveTo(394 + Math.cos(a) * 64, 98 + Math.sin(a) * 64); x.lineTo(394 + Math.cos(a) * 76, 98 + Math.sin(a) * 76); x.stroke(); }
  x.strokeStyle = '#d0392b'; x.lineWidth = 4; x.beginPath(); x.arc(394, 98, 70, Math.PI * 0.72, Math.PI * 0.85); x.stroke(); // vermelho = motor ruim
  ponteiro(x, 394, 98, 60, Math.PI * 0.85 - Math.PI * 0.7 * s.cond, '#7fd0ff');
  // avisos no meio
  x.globalAlpha = 1; const A = s.avisos || {};
  icone(x, 'bat', 256, 40, A.bat); icone(x, 'comb', 256, 76, A.comb); icone(x, 'motor', 256, 112, A.motor); icone(x, 'freio', 256, 150, A.freio); icone(x, 'pneu', 222, 150, A.pneu);
  // barrinha de marcha/indicador de ré (seta)
  if (s.re) { x.fillStyle = '#e9e4d8'; x.beginPath(); x.moveTo(290, 150); x.lineTo(304, 140); x.lineTo(304, 160); x.closePath(); x.fill(); }
  if (!s.ligado) { x.fillStyle = 'rgba(0,0,0,0.45)'; x.fillRect(0, 0, W, H); }
  Q.t.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------------ multimídia
function icPlay(x, cx, cy, s, tocando) {
  x.fillStyle = '#f4f1ea';
  if (tocando) { x.fillRect(cx - s * 0.5, cy - s * 0.6, s * 0.35, s * 1.2); x.fillRect(cx + s * 0.15, cy - s * 0.6, s * 0.35, s * 1.2); }
  else { x.beginPath(); x.moveTo(cx - s * 0.45, cy - s * 0.65); x.lineTo(cx + s * 0.6, cy); x.lineTo(cx - s * 0.45, cy + s * 0.65); x.closePath(); x.fill(); }
}
export function desenhaTela(T, s) {
  const x = T.x, W = 512, H = 288;
  if (!s.ligado) { x.fillStyle = '#020303'; x.fillRect(0, 0, W, H); const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, 'rgba(255,255,255,0.07)'); g.addColorStop(0.5, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); T.t.needsUpdate = true; return; }
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#10171d'); g.addColorStop(1, '#06090b'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  // relógio do jogo
  x.fillStyle = '#f4f1ea'; x.font = '600 64px system-ui, sans-serif'; x.textBaseline = 'alphabetic'; x.textAlign = 'left'; x.fillText(s.hora || '--:--', 26, 82);
  x.font = '500 20px system-ui, sans-serif'; x.fillStyle = 'rgba(244,241,234,0.6)'; x.fillText(s.dia || '', 30, 112);
  // ondas (rádio) no canto
  x.strokeStyle = s.tocando ? '#5fd38a' : 'rgba(244,241,234,0.35)'; x.lineWidth = 4;
  for (let i = 1; i <= 3; i++) { x.beginPath(); x.arc(452, 70, i * 13, -Math.PI * 0.25, Math.PI * 0.25); x.stroke(); x.beginPath(); x.arc(452, 70, i * 13, Math.PI * 0.75, Math.PI * 1.25); x.stroke(); }
  x.fillStyle = x.strokeStyle; x.beginPath(); x.arc(452, 70, 5, 0, 7); x.fill();
  // faixa da música
  x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(18, 136, W - 36, 90);
  icPlay(x, 62, 181, 22, s.tocando);
  x.fillStyle = '#f4f1ea'; x.font = '600 24px system-ui, sans-serif'; let tit = s.titulo || 'Rádio — toque para colar um link'; while (x.measureText(tit).width > 360 && tit.length > 4) tit = tit.slice(0, -2);
  if (tit !== (s.titulo || 'Rádio — toque para colar um link')) tit += '…'; x.fillText(tit, 104, 176);
  x.font = '500 18px system-ui, sans-serif'; x.fillStyle = 'rgba(244,241,234,0.6)'; x.fillText(s.sub || (s.titulo ? (s.tocando ? 'tocando' : 'pausado') : 'YouTube · link de vídeo ou música'), 104, 204);
  // volume
  x.fillStyle = 'rgba(244,241,234,0.25)'; x.fillRect(30, 250, W - 60, 8); x.fillStyle = '#5fd38a'; x.fillRect(30, 250, (W - 60) * (s.vol ?? 0.5), 8);
  T.t.needsUpdate = true;
}

// ------------------------------------------------------------------------------------------------ por quadro (carro em uso)
const _v = new THREE.Vector3();
export class CabineViva {
  constructor(V) { this.V = V; this.T = texturasCabine(); this._q = ''; this._t = ''; this.tq = 0; this.tt = 0; }
  // noite: 0 (dia) .. 1 (noite) pela intensidade do sol
  noite() { const s = this.V.g.sun; const si = s ? s.intensity : 2; return Math.max(0, Math.min(1, 1 - (si - 0.15) / 1.1)); }
  quadro(dt, v, vfrente) {
    const V = this.V, N = v.obj && v.obj.userData.nos, pri = V.camModo === 0, M = V._mats; if (!N) return;
    const noite = this.noite(), lig = v.ligado;
    N.tela.visible = N.quadro.visible = true;
    // brilho do painel no interior (verde-azulado frio do mostrador + âmbar da multimídia)
    const b = noite * (lig ? 1 : 0.25); BRILHO.value.setRGB(0.05 * b, 0.06 * b, 0.075 * b);
    // faróis: noite + motor ligado
    const farol = lig && V.farois; N.luzes.material = farol ? M.luzAcesa : v.obj.userData.pintura; N.feixe.visible = farol; if (farol) N.feixe.material.opacity = 0.55 + 0.45 * noite;
    // freio de mão
    const fm = N.freio_mao; if (fm) { const alvo = V.ctl.mao || !lig ? -0.32 : 0; fm.rotation.x += (alvo - fm.rotation.x) * Math.min(1, dt * 10); }
    // quadro a ~10 Hz (só se mudou)
    if ((this.tq -= dt) <= 0 && this.T.quadro) { this.tq = 0.1;
      const s = v.s, kmh = Math.abs(vfrente) * 3.6, st = { kmh, comb: s.combustivel / TANQUE, cond: s.condicao / 100, ligado: lig || !!s.bateria,
        avisos: { bat: !s.bateria, comb: s.combustivel < TANQUE * 0.12, motor: s.condicao < 35 || (!lig && !!s.bateria), freio: !!V.ctl.mao, pneu: s.pneu >= 0 }, re: vfrente < -0.3 };
      const k = `${Math.round(kmh)}|${(st.comb * 60) | 0}|${(st.cond * 60) | 0}|${st.ligado}|${JSON.stringify(st.avisos)}|${st.re}`;
      if (k !== this._q) { this._q = k; desenhaQuadro(this.T.quadro, st); } }
    // multimídia a ~2 Hz
    if ((this.tt -= dt) <= 0 && this.T.tela) { this.tt = 0.5; const R = V.radio, c = V.g.clock;
      const st = { ligado: lig || (!!v.s.bateria && R && R.tocando), hora: c ? c.hhmm : '', dia: c ? `Dia ${c.day}` : '', titulo: R ? R.titulo : '', tocando: R ? R.tocando : false, vol: R ? R.vol : 0.5, sub: R ? R.sub : '' };
      const k = JSON.stringify(st); if (k !== this._t) { this._t = k; desenhaTela(this.T.tela, st); } }
    void pri; void _v;
  }
  // ao sair: apaga o que só o carro em uso mostra
  sair(v) { const N = v && v.obj && v.obj.userData.nos; BRILHO.value.setRGB(0, 0, 0); if (!N) return; N.tela.visible = N.quadro.visible = false; N.feixe.visible = false; N.luzes.material = v.obj.userData.pintura; }
}
// velocidade máxima (para o mostrador não passar do fim)
export const KMH_MAX = VEL_MAX * 3.6;
