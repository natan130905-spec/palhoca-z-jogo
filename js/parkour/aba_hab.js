// parkour-v1 — aba HABILIDADES do inventário (HTML puro a partir de game.pk). 4 cartões: nível, barra de XP, de onde vem o XP,
// o que o próximo nível dá; Agilidade lista os movimentos (liberado/travado); Inteligência lista as peças da base travadas.
import { HAB_IDS, NOMES, COMO, MOVIMENTOS, NIVEL_PECA, progresso, ganhosDoNivel } from './habilidades.js';
import { PECAS } from '../sobrevivencia/base_dados.js';

export const ROUPAS_PANO = ['camiseta', 'moletom', 'calca_jeans', 'jaqueta_couro', 'luvas'];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pct = (x) => Math.round((1 - x) * 100);

export function htmlHabilidades(pk) {
  const H = pk.hab, out = [];
  for (const id of HAB_IDS) {
    const p = progresso(id, H.xp[id] || 0), n = p.nivel;
    const ef = id === 'agi' ? `Fôlego ao correr −${pct(H.folego)}% · velocidade +${String(Math.round((H.velocidade - 1) * 1000) / 10).replace(".", ",")}%`
      : id === 'for' ? `Golpe +${Math.round((H.golpe - 1) * 100)}% · chute +${Math.round((H.chute - 1) * 100)}% · fôlego do golpe −${pct(H.folegoGolpe)}%`
        : id === 'int' ? `Peças da base liberadas: ${Object.entries(NIVEL_PECA).filter(([, v]) => n >= v).length} de ${Object.keys(NIVEL_PECA).length} avançadas`
          : `Recuo −${pct(H.recuo)}% · recarga −${pct(H.recarga)}% · dispersão −${pct(H.dispersao)}%`;
    let lista = '';
    if (id === 'agi') lista = '<ul>' + MOVIMENTOS.map(m => { const ok = n >= m.nivel;
      return `<li class="${ok ? '' : 'lock'}"><span>${ok ? 'OK' : 'N' + m.nivel}</span><div>${esc(m.nome)}<em>${esc(ok ? m.desc : 'Agilidade nível ' + m.nivel)}</em></div></li>`; }).join('') + '</ul>';
    if (id === 'int') lista = '<ul>' + Object.entries(NIVEL_PECA).map(([t, v]) => { const ok = n >= v, nome = PECAS[t]?.nome || t;
      return `<li class="${ok ? '' : 'lock'}"><span>${ok ? 'OK' : 'N' + v}</span><div>${esc(nome)}</div></li>`; }).join('') + '</ul>';
    const prox = p.max ? 'Nível máximo' : 'Próximo nível: ' + ganhosDoNivel(id, n + 1).join(' · ');
    out.push(`<div class="pnl hab" data-hab="${id}"><h3>${NOMES[id]}<b>Nível ${n}</b></h3>
<div class="bar" role="progressbar" aria-label="${NOMES[id]}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(p.frac * 100)}"><i style="width:${(p.frac * 100).toFixed(1)}%"></i></div>
<div class="xp"><span>${Math.floor(p.xp)} XP</span><span>${p.max ? 'máx.' : p.ate + ' XP'}</span></div>
<p>${esc(COMO[id])}</p><div class="ef">${esc(ef)}</div>${lista}<div class="prox">${esc(prox)}</div></div>`);
  }
  const F = pk.fer; if (F && F.ferido) out.push(`<div class="pnl hab" data-hab="mao"><h3>Mão cortada<b>${Math.round(F.sev * 100)}%</b></h3><p>${F.enf ? 'Enfaixada: sarando.' : 'Sangrando: use uma bandagem.'} Segura mal: a mira treme, recarga mais lenta, golpe mais fraco e pode soltar a arma em ação pesada.</p></div>`);
  return out.join('');
}
