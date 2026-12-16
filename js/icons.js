// Ícones próprios do Palhoça Z (SVG de traço simples, sem imagens externas).
import { ARMAS, CALIBRES } from './armas_dados.js';
import { ACESSORIOS } from './acessorios.js';
import { ART_SV } from './sobrevivencia/itens_sv.js';
import { ART_VEIC } from './veiculos_dados.js'; // veiculos-v1
import { ART_MIN } from './mineracao/itens_min.js'; // mineracao-v1
const P = {
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  food: '<path d="M7 3v8M5 3v5a2 2 0 0 0 4 0V3M7 11v10M16 3c-2 1-3 4-3 7h3v11"/>',
  lung: '<path d="M4 16c3 0 5-1 7-3M3 11c3 0 6-1 8-4M5 6c3 0 5 0 7-2"/><path d="M14 8h4a3 3 0 1 0-3-3M13 13h6a3 3 0 1 1-3 3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.4 1.4M17.6 17.6L19 19M5 19l1.4-1.4M17.6 6.4L19 5"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  bag: '<path d="M6 8h12l1 12H5L6 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2M9 13h6"/>',
  menu: '<path d="M5 7h14M5 12h14M5 17h14"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  atk: '<path d="M4 20L15 9"/><path d="M14 4l6 6-3 1-4-4 1-3z"/><path d="M6 15l3 3"/>',
  jump: '<path d="M6 14l6-6 6 6M6 19l6-6 6 6"/>',
  run: '<circle cx="14" cy="4.5" r="1.8"/><path d="M9 21l3-6-3-3 3-5 4 3 3 1M12 15l4 2 1 4M9 12l-4 1"/>',
  agachar: '<circle cx="12" cy="6" r="2"/><path d="M8 21l2-5 4-1 1-4-4-1-3 3M14 15l3 6M7 21h3"/>',
  olho: '<path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>',
  light: '<path d="M4 10h8l4-3v10l-4-3H4z"/><path d="M19 8l2-1M19 12h2M19 16l2 1"/>',
  hand: '<path d="M8 13V6a1.5 1.5 0 0 1 3 0v6M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-1a5 5 0 0 1-4-2l-3-4a1.5 1.5 0 0 1 2.3-2L8 14"/>',
  door: '<rect x="6" y="3" width="12" height="18" rx="1"/><path d="M15 12h.01"/>',
  chest: '<rect x="3" y="9" width="18" height="11" rx="1"/><path d="M3 9c0-3 2-5 5-5h8c3 0 5 2 5 5M10 12h4v3h-4z"/>',
  diag: '<circle cx="12" cy="10" r="3"/><path d="M12 21s-7-6-7-11a7 7 0 0 1 14 0c0 5-7 11-7 11z"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  arr: '<path d="M5 12h14M13 6l6 6-6 6"/>', arrl: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  bat: '<path d="M5 20l3-3M8 17l10-12a1.8 1.8 0 0 1 2.5 2.5L8.6 17.8z"/>',
  ham: '<rect x="3" y="4" width="11" height="6" rx="1"/><path d="M10 10l9 10"/>',
  gun: '<path d="M3 8h17v4h-8l-1 2h-3l-1 5H4l1-7H3z"/><path d="M14 12v2"/>',
  ammo: '<path d="M6 21V10l2-4 2 4v11zM14 21V10l2-4 2 4v11zM6 13h4M14 13h4"/>',
  dyn: '<rect x="5" y="9" width="5" height="12" rx="1"/><rect x="10" y="9" width="5" height="12" rx="1"/><path d="M10 9c0-3 3-5 6-4M17 4l1-1M19 6h1"/>',
  apple: '<path d="M12 7c-2-1.6-6-1.2-6.6 2.6C4.8 13.6 7.4 20 10 20c1 0 1.3-.5 2-.5s1 .5 2 .5c2.6 0 5.2-6.4 4.6-10.4C18 5.8 14 5.4 12 7z"/><path d="M12 7c0-2 .6-3 1.6-4M13 4.6c1.4-.8 3-.6 3.6.2-1 .8-2.4.9-3.6-.2"/>',
  banana: '<path d="M4 9c1 6 6 10 13 9 2-.3 3-1.4 3-2.2-5 1.2-10-1.4-12.6-7.4z"/><path d="M4 9l.4-2.4M5.4 11.6c3 3.6 7.4 5 11.6 4.2"/>',
  can: '<ellipse cx="12" cy="6" rx="6" ry="2"/><path d="M6 6v12c0 1.1 2.7 2 6 2s6-.9 6-2V6M6 11h12"/>',
  water: '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z"/><path d="M8 13h8"/>',
  band: '<rect x="3" y="8" width="18" height="8" rx="4" transform="rotate(-30 12 12)"/><path d="M10.5 11h3M12 9.5v3"/>',
  plank: '<path d="M3 15l14-8 4 2-14 8z"/><path d="M7 13l2 1M11 11l2 1"/>',
  nail: '<path d="M8 4h8M12 4v14l-1 3M12 18l1 3"/>',
  box: '<rect x="4" y="6" width="16" height="14" rx="1"/><path d="M4 10h16"/>',
  hammer: '<path d="M14 4l4 4-2 2-4-4z"/><path d="M12 6c-2-2-5-2-7 0l3 1"/><path d="M14 8L5 20"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.3-5.7"/><path d="M20 4v5h-5"/>',
  check: '<path d="M5 12l5 5 9-10"/>',
  mira: '<circle cx="12" cy="12" r="7"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/><circle cx="12" cy="12" r="1"/>',
  rec: '<path d="M9 4h6v16H9z"/><path d="M9 8h6M9 12h6"/><path d="M19 9a6 6 0 0 1 0 6M5 9a6 6 0 0 0 0 6"/>',
  build: '<rect x="4" y="11" width="16" height="9" rx="1"/><path d="M4 11c0-3 2-5 5-5h6c3 0 5 2 5 5M10 14h4"/><path d="M12 2v3M9 3l1 2M15 3l-1 2"/>',
};
// ícone de cada item do catálogo (items.js)
export const ITEM_ICON = { taco: 'bat', marreta: 'ham', pistola: 'gun', municao_9mm: 'ammo', dinamite: 'dyn', lata_feijao: 'can', agua: 'water', maca: 'apple', banana: 'banana', bandagem: 'band', tabua: 'plank', pregos: 'nail', martelo: 'hammer' };
export function icon(name, cls = 'ic') { return `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${P[name] || P.box}</svg>`; }
export function itemIconLinha(id) { return icon(ITEM_ICON[id] || 'box'); } // ícone antigo de traço (fica disponível)
// ---------------------------------------------------------------------------------------------------------------
// HUD v2: ícones COLORIDOS dos itens (desenho próprio, feito no código; sem imagens externas, sem marca).
// Cada desenho usa a caixa do item na grade, deitado: 24 unidades por célula (taco 4×1 → 96×24). Na grade o item
// girado gira o desenho junto (CSS). Contorno escuro comum + 2–3 tons por material (madeira, aço, latão, comida).
const O = 'stroke="#14120e" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
const ART = {
  // mapa-v1: celular genérico (sem marca): corpo de bordas retas, ilha no alto, tela com um mapa simples
  celular: [1, 2, `<rect x="4.5" y="3" width="15" height="42" rx="3.2" fill="#2a2e34" ${O}/><rect x="6" y="5.5" width="12" height="37" rx="1.6" fill="#dfe6d8"/>
    <path d="M6 18l12-4M6 30l12 5M11 5.5v37" stroke="#f4f1e8" stroke-width="1.6"/><path d="M8 9h3v4H8zM13 21h4v5h-4zM7 34h3v4H7z" fill="#c2b49c"/>
    <path d="M12.6 25.6l2.4-6 2.4 6-2.4-1.4z" fill="#e8b923" stroke="#14120e" stroke-width=".7"/><rect x="10" y="6.4" width="4" height="1.5" rx=".75" fill="#14120e"/>`],
  taco: [4, 1, `<path d="M6 9.5h3.5l27-1.6C52 7 70 5.2 84 5.2c5 0 8 3 8 6.8s-3 6.8-8 6.8c-14 0-32-1.8-47.5-2.7L9.5 14.5H6z" fill="#b98352" ${O}/>
    <path d="M40 8.4C56 7.4 72 6 84 6c3 0 5 1.2 6 3-9-.6-28 0-50 1.4z" fill="#dcae78"/>
    <path d="M9.5 9.4l20-1.2v7.6l-20-1.2z" fill="#3a3f47" ${O}/><path d="M13 9.2l2.6 5.6M18 8.9l2.6 6.2M23 8.6l2.6 6.8" stroke="#565d68" stroke-width="1"/>
    <rect x="2.5" y="7.6" width="4.5" height="8.8" rx="1.6" fill="#8c5d33" ${O}/>`],
  marreta: [4, 2, `<path d="M4 21.5h60v5H4z" fill="#b98352" ${O}/><path d="M5 22.3h58v1.4H5z" fill="#dcae78"/>
    <path d="M4 21.5h14v5H4z" fill="#30353c" ${O}/>
    <path d="M62 8h24a3 3 0 0 1 3 3v26a3 3 0 0 1-3 3H62z" fill="#6c757e" ${O}/><path d="M64 10h21v6H64z" fill="#aeb8c0"/>
    <path d="M86 8h4.5a2 2 0 0 1 2 2v28a2 2 0 0 1-2 2H86z" fill="#4a5158" ${O}/><path d="M66 31h17" stroke="#535b63" stroke-width="1.2"/>`],
  pistola: [2, 2, `<path d="M5 12h37a2 2 0 0 1 2 2v7H5z" fill="#4b525b" ${O}/><path d="M7 13.5h33v2.2H7z" fill="#7d8792"/>
    <path d="M30 13.2h1.6v7h-1.6zM34 13.2h1.6v7h-1.6zM38 13.2h1.6v7h-1.6z" fill="#353a41"/>
    <path d="M9 21h29l-1 4H25l-2 3c-1 1.5-3 1.6-4 .4l-1 13.6c-.2 1.8-1.6 3-3.4 3H9.6C8 45 7 43.6 7.4 42z" fill="#2c3137" ${O}/>
    <path d="M18.5 28.5c2 3.5 5 4 7.5 1.5" fill="none" ${O}/><path d="M21.8 27.6l.8 3.2" stroke="#c9a227" stroke-width="1.6"/>
    <path d="M10 31l5-.6M9.6 35l5-.6M9.2 39l5-.6" stroke="#464c54" stroke-width="1"/><rect x="40.5" y="10.4" width="2.6" height="2" rx=".6" fill="#202428"/>`],
  municao_9mm: [1, 1, `<g ${O}><path d="M3.5 22V11c0-3 1.4-5.5 2.8-6.5 1.4 1 2.8 3.5 2.8 6.5v11z" fill="#d9a63a"/><path d="M9.7 22V11c0-3 1.4-5.5 2.8-6.5 1.4 1 2.8 3.5 2.8 6.5v11z" fill="#d9a63a"/><path d="M15.9 22V11c0-3 1.4-5.5 2.8-6.5 1.4 1 2.8 3.5 2.8 6.5v11z" fill="#d9a63a"/></g>
    <path d="M4.2 10.4c.2-2.6 1.1-4.6 2.1-5.4 1 .8 1.9 2.8 2.1 5.4zM10.4 10.4c.2-2.6 1.1-4.6 2.1-5.4 1 .8 1.9 2.8 2.1 5.4zM16.6 10.4c.2-2.6 1.1-4.6 2.1-5.4 1 .8 1.9 2.8 2.1 5.4z" fill="#b8682e"/>
    <path d="M4.6 12v9M10.8 12v9M17 12v9" stroke="#f3d58a" stroke-width="1"/>`],
  lata_feijao: [1, 1, `<path d="M5 6h14v13.5c0 1.4-3.1 2.5-7 2.5s-7-1.1-7-2.5z" fill="#b44d2e" ${O}/><path d="M5 9.5h14v8H5z" fill="#e8c86a" ${O}/>
    <ellipse cx="12" cy="6" rx="7" ry="2.3" fill="#c9ced2" ${O}/><ellipse cx="12" cy="13.5" rx="3" ry="2" fill="#7a3b1c"/><path d="M6.5 10v7" stroke="#fff3c4" stroke-width="1.2"/>`],
  agua: [1, 2, `<rect x="8.5" y="2.5" width="7" height="5" rx="1" fill="#2f6fb0" ${O}/><path d="M9 7.5h6l3.5 6v29a2.5 2.5 0 0 1-2.5 2.5H8a2.5 2.5 0 0 1-2.5-2.5v-29z" fill="#8cc8e6" fill-opacity=".9" ${O}/>
    <path d="M5.5 22h13v10h-13z" fill="#e9f4fa" ${O}/><path d="M8 24.5h8M8 27.5h5" stroke="#2f6fb0" stroke-width="1.2"/><path d="M7.5 15v5M7.5 35v5" stroke="#d8f0fb" stroke-width="1.3"/>`],
  maca: [1, 1, `<path d="M12 7.5c-2-1.6-6.4-1.3-7 2.8-.6 4.2 2.3 10.7 5 10.7 1 0 1.3-.5 2-.5s1 .5 2 .5c2.7 0 5.6-6.5 5-10.7-.6-4.1-5-4.4-7-2.8z" fill="#d0302a" ${O}/>
    <path d="M7.4 10c.6-1.4 1.8-1.8 2.6-1.6" stroke="#ff9a8a" stroke-width="1.3" fill="none"/><path d="M12 7.5c0-2 .6-3 1.6-4" stroke="#6b4423" stroke-width="1.5" fill="none"/>
    <path d="M13.3 4.6c1.5-.9 3.3-.6 4 .3-1.1.9-2.7 1-4-.3z" fill="#6aa84f" ${O}/>`],
  banana: [1, 1, `<path d="M3.5 8.5c1 6.5 6.5 11 14 10 2.1-.3 3.2-1.5 3.2-2.3-5.3 1.3-10.6-1.5-13.4-7.9z" fill="#ecc834" ${O}/>
    <path d="M6 11c2.4 3.6 6 5.4 10.5 5.4" stroke="#fff0a0" stroke-width="1.2" fill="none"/><path d="M3.5 8.5l.5-2.6" stroke="#5a4320" stroke-width="2"/><path d="M20.6 16.2l.8.7" stroke="#5a4320" stroke-width="2"/>`],
  bandagem: [1, 1, `<rect x="3" y="7" width="18" height="10" rx="2.5" fill="#efe7d4" ${O} transform="rotate(-28 12 12)"/>
    <rect x="8.5" y="8.5" width="7" height="7" rx="1" fill="#f7f2e6" transform="rotate(-28 12 12)"/><path d="M12 9.6v4.8M9.6 12h4.8" stroke="#c8322a" stroke-width="2" transform="rotate(-28 12 12)"/>`],
  dinamite: [1, 2, `<path d="M12 9c0-3 2-5 5-5" stroke="#5a5550" stroke-width="1.6" fill="none"/><circle cx="18" cy="3.8" r="2.2" fill="#ffcf4a"/><circle cx="18" cy="3.8" r="1" fill="#fff4c2"/>
    <rect x="4" y="9" width="8" height="35" rx="2" fill="#c8322a" ${O}/><rect x="12" y="9" width="8" height="35" rx="2" fill="#d9443a" ${O}/>
    <path d="M3.5 17h17v4h-17zM3.5 32h17v4h-17z" fill="#2b2b2b" ${O}/><path d="M6 23v7M14 23v7" stroke="#ff8a7a" stroke-width="1.2"/>`],
  tabua: [3, 1, `<path d="M2.5 6.5h67v11h-67z" fill="#c4945e" ${O}/><path d="M3.5 7.5h65v2.4h-65z" fill="#e2b984"/>
    <path d="M8 12.5c10-1.6 18 1.6 28 0s18-1.4 30 .3M14 15.5c8-.8 14 .6 22 0" stroke="#8d6136" stroke-width="1" fill="none"/>
    <ellipse cx="46" cy="12.6" rx="3" ry="1.6" fill="none" stroke="#8d6136" stroke-width="1"/><circle cx="6.5" cy="12" r=".9" fill="#3a3a3a"/><circle cx="65.5" cy="12" r=".9" fill="#3a3a3a"/>`],
  pregos: [1, 1, `<g ${O}><path d="M4 5.5h6v1.8H4z" fill="#b9bec3"/><path d="M6.2 7.3h1.6v11.5L7 20.5l-.8-1.7z" fill="#9aa1a7"/>
    <path d="M11 8.5h6v1.8h-6z" fill="#b9bec3"/><path d="M13.2 10.3h1.6v9.5L14 21.5l-.8-1.7z" fill="#9aa1a7"/></g>
    <path d="M15 4.5l5 1.5-.5 1.7-5-1.5z" fill="#c9ced2" ${O}/><path d="M17.3 6.6l-2.6 9" stroke="#14120e" stroke-width="1.6"/><path d="M17.3 6.6l-2.6 9" stroke="#9aa1a7" stroke-width=".8"/>`],
  martelo: [3, 1, `<path d="M3 10.2h48v4.6H3z" fill="#b98352" ${O}/><path d="M4 11h46v1.3H4z" fill="#dcae78"/><path d="M3 10.2h11v4.6H3z" fill="#c8322a" ${O}/>
    <path d="M50 4h9v17h-9z" fill="#6c757e" ${O}/><path d="M59 6.5h6a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6z" fill="#8a939c" ${O}/>
    <path d="M50 4c-4 0-7 1.6-8.5 3.5L50 9z" fill="#4a5158" ${O}/><path d="M51.5 5.5h6v3h-6z" fill="#aeb8c0"/>`],
};
// armas-v2: armas e acessórios da fase 1 = imagem do render (tools/armas2/icones.py, fundo transparente, 48 px por célula);
// munição = cápsulas desenhadas com a cor do calibre/tipo (cartucho 12 = cápsulas de plástico com base de latão)
for (const [id, a] of Object.entries(ARMAS)) ART[id === 'pistola_9' ? 'pistola' : id] = [a.grade[0], a.grade[1], `<image href="tex/armas/ic_${id}.webp" width="${a.grade[0] * 24}" height="${a.grade[1] * 24}"/>`];
for (const [id, a] of Object.entries(ACESSORIOS)) ART[id] = [a.grade[0], a.grade[1], `<image href="tex/armas/ic_${id}.webp" width="${a.grade[0] * 24}" height="${a.grade[1] * 24}"/>`];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
for (const [cal, c] of Object.entries(CALIBRES)) for (const [tipo, id] of Object.entries(c.municao)) {
  if (id === 'municao_9mm') continue;
  const ponta = tipo === 'perfurante' ? '#5c6670' : tipo === 'expansiva' ? '#c0603a' : '#b8682e', corpo = cal === '12' ? (tipo === 'perfurante' ? '#2f5f9a' : '#b0302a') : hex(c.cor);
  const cap = (x) => cal === '12'
    ? `<path d="M${x} 22V9h5.6v13z" fill="${corpo}"/><path d="M${x} 22v-4h5.6v4z" fill="#d9a63a"/>`
    : `<path d="M${x} 22V11c0-3 1.4-5.5 2.8-6.5 1.4 1 2.8 3.5 2.8 6.5v11z" fill="${corpo}"/><path d="M${x + 0.7} 10.4c.2-2.6 1.1-4.6 2.1-5.4 1 .8 1.9 2.8 2.1 5.4z" fill="${ponta}"/>`;
  ART[id] = [1, 1, `<g ${O}>${cap(3.5)}${cap(9.7)}${cap(15.9)}</g>${tipo !== 'comum' ? `<path d="M3 21.5h18" stroke="${ponta}" stroke-width="2"/>` : ''}`];
}
for (const [id, a] of Object.entries(ART_VEIC)) if (!ART[id]) ART[id] = a; // veiculos-v1
const ART_BOX = [1, 1, `<rect x="4" y="6" width="16" height="14" rx="1.5" fill="#8a7a5a" ${O}/><path d="M4 10h16" ${O}/>`];
Object.assign(ART, ART_SV); // sobrevivencia-v1: desenhos dos itens novos
for (const [id, a] of Object.entries(ART_MIN)) if (!ART[id]) ART[id] = a; // mineracao-v1
export function itemArt(id) { return ART[id] || ART_BOX; }
// desenho colorido do item na proporção da grade (w×h células); cls extra opcional
export function itemSvg(id, cls = 'iart') { const [w, h, body] = itemArt(id); return `<svg viewBox="0 0 ${w * 24} ${h * 24}" class="${cls}" aria-hidden="true" preserveAspectRatio="xMidYMid meet">${body}</svg>`; }
// ícone colorido quadrado (barra rápida, pílula, listas): itens compridos ficam na diagonal para caber
export function itemIcon(id) { const [w, h] = itemArt(id), long = Math.max(w, h) / Math.min(w, h);
  return itemSvg(id, long >= 2 ? 'iart diag' + (w < h ? ' tall' : '') : 'iart'); }

