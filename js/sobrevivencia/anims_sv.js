// sobrevivencia-c: animações das mãos para as ações de sobrevivência (mesmo formato de quadros-chave do maos.js).
// Registradas no ANIMS do maos.js por registrarAnim (1 linha exportada lá). Poses montadas a partir das que já passam no teste de
// articulações (pegar, usar, comer); test/sobrevivencia/c_articulacoes.mjs confere cada uma.
// As de ação longa (revistar, panela) NÃO voltam ao repouso no fim: quem chama estica a duração (vel) para durar mais que a barra e,
// ao terminar ou cancelar, chama soltar() — uma volta suave a partir da pose atual (sem "pulo").
import { registrarAnim } from '../maos.js';

const REP_D = [0.2, -0.36, -0.3], REP_E = [-0.22, -0.36, -0.3];
// alcance (pegar) e empurrar (usar), já aprovados
const ALC_R = [-0.35, 0.2, 0.35], EMP_R = [1.35, 0.25, 0.1];
const REP_RD = [0.3, 0.3, 0.6], REP_RE = [0.3, 0.2, 0.3]; // giros de repouso das mãos livres (os de comer/beber: começo e fim aprovados)

export const ANIMS_SV = {
  // revistar: a esquerda empurra a porta/gaveta, a direita entra e remexe; depois as duas remexem alternando
  sv_revistar: { dur: 2.4, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: ALC_R, fD: ['aberta', 'aberta', 0], pE: REP_E, rE: REP_RE, fE: ['relaxada', 'aberta', 0], iv: 0 },
    { t: 0.12, baixa: 0.5, lE: 0.5, pE: REP_E, rE: REP_RE }, // começo como o comer/beber aprovados: a esquerda solta da arma ainda no repouso, depois vai
    { t: 0.3, baixa: 1, lE: 1, lD: 0.4, pE: [-0.1, -0.12, -0.4], rE: EMP_R, fE: ['relaxada', 'empurra', 1] },
    { t: 0.45, pE: [-0.075, -0.1, -0.52] }, // empurra/abre
    { t: 0.62, lD: 1, pD: [0.07, -0.19, -0.5], fD: ['aberta', 'aberta', 0], pE: [-0.12, -0.15, -0.44] },
    { t: 0.85, pD: [0.035, -0.215, -0.53], fD: ['aberta', 'segura', 0.7], pE: [-0.1, -0.19, -0.5], fE: ['relaxada', 'empurra', 0.4] },
    { t: 1.1, pD: [0.095, -0.2, -0.49], fD: ['aberta', 'segura', 0.25], pE: [-0.06, -0.21, -0.52], fE: ['relaxada', 'empurra', 0.9] },
    { t: 1.35, pD: [0.05, -0.225, -0.535], fD: ['aberta', 'segura', 0.8], pE: [-0.11, -0.18, -0.47], fE: ['relaxada', 'empurra', 0.3] },
    { t: 1.6, pD: [0.085, -0.19, -0.5], fD: ['aberta', 'segura', 0.2], pE: [-0.07, -0.2, -0.51], fE: ['relaxada', 'empurra', 0.8] },
    { t: 1.85, pD: [0.04, -0.22, -0.53], fD: ['aberta', 'segura', 0.75], pE: [-0.1, -0.19, -0.49], fE: ['relaxada', 'empurra', 0.35] },
    { t: 2.1, pD: [0.09, -0.2, -0.5], fD: ['aberta', 'segura', 0.3], pE: [-0.065, -0.205, -0.515], fE: ['relaxada', 'empurra', 0.85] },
    { t: 2.4, pD: [0.06, -0.21, -0.52], fD: ['aberta', 'segura', 0.6], pE: [-0.1, -0.19, -0.49] }] },
  // panela: a direita segura a panela à frente (item), a esquerda mexe em círculos por cima
  sv_panela: { dur: 3.6, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: ALC_R, fD: ['aberta', 'aberta', 0], pE: REP_E, rE: REP_RE, fE: ['relaxada', 'aberta', 0], iv: 0 },
    { t: 0.12, baixa: 0.5, lE: 0.5, pE: REP_E, rE: REP_RE }, // começo como o comer/beber aprovados
    { t: 0.3, baixa: 1, lD: 1, lE: 0.6, pD: [0.08, -0.21, -0.47], rD: ALC_R, fD: ['aberta', 'concha', 1], iv: 1, pE: REP_E, rE: REP_RE },
    ...Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 2; return { t: 0.55 + i * 0.25, lE: 1, pE: [-0.035 + 0.028 * Math.cos(a), -0.2 + 0.012 * Math.sin(a), -0.5 + 0.025 * Math.sin(a)], rE: EMP_R, fE: ['relaxada', 'segura', 0.8] }; }),
    { t: 3.6, pD: [0.08, -0.205, -0.47] }] },
  // martelo: 2 batidas (a esquerda segura o prego/tábua) e volta ao repouso
  sv_martelo: { dur: 1.25, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: [0, 0.2, 0.4], fD: ['segura', 'segura', 0], pE: REP_E, rE: REP_RE, fE: ['relaxada', 'aberta', 0], iv: 1 },
    { t: 0.12, baixa: 0.5, lE: 0.5, pE: REP_E, rE: REP_RE }, // começo como o comer/beber aprovados: a esquerda solta da arma ainda no repouso, depois vai
    { t: 0.22, baixa: 1, lD: 1, lE: 1, pD: [0.12, -0.12, -0.38], rD: [-0.5, 0.2, 0.4], pE: [-0.14, -0.25, -0.46], rE: EMP_R, fE: ['relaxada', 'segura', 0.6] },
    { t: 0.32, pD: [0.075, -0.215, -0.5], rD: [0.35, 0.2, 0.4] }, // bate
    { t: 0.42, pD: [0.09, -0.2, -0.47], rD: [0.15, 0.2, 0.4] },
    { t: 0.58, pD: [0.12, -0.12, -0.38], rD: [-0.5, 0.2, 0.4] },
    { t: 0.72, pD: [0.075, -0.215, -0.5], rD: [0.35, 0.2, 0.4] }, // bate
    { t: 0.84, pD: [0.1, -0.2, -0.45], rD: [0.1, 0.2, 0.4], pE: [-0.15, -0.26, -0.45] },
    { t: 1.0, pD: REP_D, rD: [0, 0.2, 0.4], iv: 1, baixa: 1, lD: 1, pE: REP_E, lE: 1 }, { t: 1.01, iv: 0 },
    { t: 1.25, baixa: 0, lD: 0, lE: 0 }] },
  // vômito: as mãos vão para a frente e para baixo (apoio nos joelhos), tremem nos espasmos e voltam
  sv_vomito: { dur: 2.3, k: [
    { t: 0, baixa: 0, lD: 0, lE: 0, pD: REP_D, rD: [0.3, 0.3, 0.6], fD: ['relaxada', 'aberta', 0], pE: REP_E, rE: [0.3, 0.2, 0.3], fE: ['relaxada', 'aberta', 0], iv: 0 },
    { t: 0.12, baixa: 0.5, lE: 0.5, pE: REP_E, rE: REP_RE }, // começo como o comer/beber aprovados: a esquerda solta da arma ainda no repouso, depois vai
    { t: 0.32, baixa: 1, lD: 1, lE: 1, pD: [0.13, -0.3, -0.42], pE: [-0.13, -0.3, -0.42], fD: ['relaxada', 'aberta', 0.7], fE: ['relaxada', 'aberta', 0.7] },
    { t: 0.6, pD: [0.125, -0.31, -0.43], pE: [-0.125, -0.31, -0.43] }, { t: 0.75, pD: [0.13, -0.295, -0.41], pE: [-0.13, -0.295, -0.41] },
    { t: 1.0, pD: [0.125, -0.31, -0.43], pE: [-0.125, -0.31, -0.43] }, { t: 1.15, pD: [0.13, -0.295, -0.41], pE: [-0.13, -0.295, -0.41] },
    { t: 1.4, pD: [0.125, -0.31, -0.43], pE: [-0.125, -0.31, -0.43] },
    { t: 1.9, pD: REP_D, pE: REP_E, baixa: 1, lD: 1, lE: 1 },
    { t: 2.3, baixa: 0, lD: 0, lE: 0 }] },
};
for (const n in ANIMS_SV) registrarAnim(n, ANIMS_SV[n]);

const NUM = ['baixa', 'lD', 'lE', 'pD', 'pE', 'rD', 'rE', 'fD', 'fE', 'inc'];
// volta suave das mãos a partir da pose em que estão (cancelar/terminar no meio): 0,35 s
export function soltar(M) {
  if (!M || !M.anim || !/^sv_/.test(M.anim.nome) || M.anim.nome === 'sv_solta') return false;
  const o = M.o || {}, k0 = { t: 0, iv: 0 }; for (const c of NUM) if (o[c] !== undefined) k0[c] = Array.isArray(o[c]) ? o[c].slice() : o[c];
  // volta pelo mesmo caminho das animações aprovadas: primeiro as mãos vão ao repouso (ainda livres), depois soltam para a arma
  registrarAnim('sv_solta', { dur: 0.5, k: [k0, { t: 0.28, pD: REP_D, pE: REP_E, rE: REP_RE, lD: Math.min(1, k0.lD ?? 0), lE: Math.min(1, k0.lE ?? 0) }, { t: 0.5, baixa: 0, lD: 0, lE: 0 }] });
  M.fila.length = 0; M.anim = { nome: 'sv_solta' }; M.t = 0; return true;
}
// começa já (substitui outra animação de ação que esteja tocando)
export function tocarJa(M, nome, extra = {}) {
  if (!M) return false;
  if (M.anim && /^sv_/.test(M.anim.nome)) { M.fila.length = 0; M.anim = null; }
  return M.tocar(nome, extra);
}
