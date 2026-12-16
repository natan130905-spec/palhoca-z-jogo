// mineracao-v1 — itens novos: ferramentas de cavar (pá, picareta), materiais do chão (terra, argila, areia, cascalho, pedra,
// carvão) e o que se fabrica com eles (vidro, cimento, argamassa). Só dados: items.js junta ao catálogo e icons.js junta os
// desenhos (24 unidades por célula da grade, contorno escuro comum, como icons.js/itens_sv.js). Sem three.js.
// Ferramentas: weapon 1 (mesmo lugar da marreta: duas mãos no cabo, golpe por quadros-chave) + ferramenta = 'pa' | 'picareta'.
// O jogador guarda em player.item1 qual item do grupo 1 está na mão (marreta, pá ou picareta).
const C = (name, cat, stack, abbr, color, size, grid, extra = {}) => ({ name, cat, stack, abbr, color, size, grid, ...extra });

export const ITENS_MIN = {
  pa:        C('Pá', 'ferramenta', 1, 'PÁ', 0x8a6a42, [1.05, 0.06, 0.24], [4, 1], { weapon: 1, ferramenta: 'pa' }),
  picareta:  C('Picareta', 'ferramenta', 1, 'PIC', 0x6a6f74, [0.95, 0.08, 0.5], [4, 2], { weapon: 1, ferramenta: 'picareta' }),
  terra:     C('Terra', 'material', 40, 'TER', 0x6b4a2e, [0.25, 0.12, 0.25], [1, 1], { chao: true }),
  argila:    C('Argila', 'material', 30, 'ARG', 0xa8673e, [0.22, 0.12, 0.2], [1, 1], { chao: true }),
  areia:     C('Areia', 'material', 30, 'ARE', 0xd8c28a, [0.25, 0.12, 0.25], [1, 1], { chao: true }),
  cascalho:  C('Cascalho', 'material', 30, 'CAS', 0x8d8a83, [0.22, 0.12, 0.22], [1, 1], { chao: true }),
  pedra:     C('Pedra', 'material', 20, 'PED', 0x77736d, [0.2, 0.14, 0.18], [1, 1], { chao: true }),
  carvao:    C('Carvão', 'material', 30, 'CAR', 0x26221f, [0.12, 0.08, 0.12], [1, 1], { chao: true }),
  vidro:     C('Vidro', 'material', 10, 'VID', 0x9fd0d8, [0.3, 0.01, 0.3], [1, 1]),
  cimento:   C('Cimento', 'material', 10, 'CIM', 0xb9b6ad, [0.3, 0.12, 0.2], [1, 1]),
  argamassa: C('Argamassa', 'material', 20, 'ARM', 0x9a958a, [0.2, 0.12, 0.2], [1, 1]),
};

export const DESC_MIN = {
  pa: 'Cava terra, areia e argila (uma camada por golpe). Também serve de arma. Segure na mão e golpeie o chão.',
  picareta: 'Quebra asfalto, calçada, cascalho e pedra. Mais lenta na terra fofa. Também serve de arma.',
  terra: 'Terra do quintal. Tapa buraco (USAR no buraco com terra na mochila) e vira saco de areia.',
  argila: 'Barro vermelho. No fogo vira tijolo.',
  areia: 'Areia (Palhoça é beira-mar). Sacos de areia, argamassa e, no forno, vidro.',
  cascalho: 'Pedrisco. Bom para argamassa e para firmar estacas.',
  pedra: 'Pedra do fundo do buraco. Parede de pedra, forno e fogueira de pedra.',
  carvao: 'Carvão achado na terra. Fogo mais quente: forno, tijolo e vidro.',
  vidro: 'Vidro fundido no forno. Janela de vidro na base.',
  cimento: 'Pedra queimada e moída. Junto com areia vira argamassa.',
  argamassa: 'Massa para assentar pedra e tijolo.',
};

const O = 'stroke="#14120e" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
// monte de material (terra/areia/argila/cascalho): forma de pilha com grãos
const monte = (f, l, g) => `<path d="M2.5 19.5c1.5-6 5-11 9.5-12 4.5-.5 8.4 5 9.5 12z" fill="${f}" ${O}/><path d="M6 15c2-3 4-5 6-5.5" stroke="${l}" stroke-width="1.4" fill="none"/>${g}`;
const graos = (c, pts) => pts.map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`).join('');
export const ART_MIN = {
  pa: [4, 1, `<path d="M3 10.4h56v3.2H3z" fill="#9a7048" ${O}/><path d="M4 11h54v1H4z" fill="#c99a66"/>
    <path d="M2 8.5h5.5v7H2z" fill="#2f3338" ${O}/>
    <path d="M58 9.2h6v5.6h-6z" fill="#5d646b" ${O}/>
    <path d="M64 5.5c6-.8 15-1 22-.3 3 .3 4.6 3 4.6 6.8s-1.6 6.5-4.6 6.8c-7 .7-16 .5-22-.3z" fill="#7d868f" ${O}/>
    <path d="M66 7.3c5-.4 12-.6 19-.1" stroke="#b5bec6" stroke-width="1.3" fill="none"/><path d="M84 6.4c2 1.6 2.8 3.4 2.8 5.6" stroke="#4d545b" stroke-width="1.1" fill="none"/>`],
  picareta: [4, 2, `<path d="M8 23h70v3.6H8z" fill="#9a7048" ${O}/><path d="M9 23.6h68v1.1H9z" fill="#c99a66"/><path d="M6 22h6.5v5.6H6z" fill="#2f3338" ${O}/>
    <path d="M74 21.2h8v7.2h-8z" fill="#4a5158" ${O}/>
    <path d="M78 22c-6-8-16-15-26-17.5 9 5.5 17 11.8 21.4 18.4zM78 27.6c-5 7.6-13 14.4-22 17.4 7.5-5.4 14-11.8 17.6-18.4z" fill="#6f7880" ${O}/>
    <path d="M58 8c6 3.2 11 7.4 15 12" stroke="#aeb8c0" stroke-width="1.2" fill="none"/>`],
  terra: [1, 1, monte('#6b4a2e', '#8f6a45', graos('#3e2a1a', [[8, 16, 1], [13, 13, 0.9], [16, 17, 1.1], [11, 18, 0.7]]) + '<path d="M15 9c1-2 2.5-3 4-3" stroke="#5f8a3a" stroke-width="1.3" fill="none"/>')],
  argila: [1, 1, `<path d="M3 17c0-5 4-9 9-9s9 4 9 9c0 2-4 3.5-9 3.5S3 19 3 17z" fill="#b06a3e" ${O}/><path d="M6.5 13.5c2-2.4 5-3.4 8-2.8" stroke="#d99a6a" stroke-width="1.4" fill="none"/><path d="M9 17.5c2 .6 5 .6 7-.4" stroke="#7d4424" stroke-width="1.1" fill="none"/>`],
  areia: [1, 1, monte('#d8c28a', '#f0e2b4', graos('#b39a62', [[7, 17, 0.6], [10, 15, 0.6], [14, 16, 0.6], [17, 18, 0.6], [12, 18.5, 0.6], [9, 12, 0.5]]))],
  cascalho: [1, 1, `<g ${O}><path d="M3 18l2.5-5 4 .5 1.5 4.5-3 2.5z" fill="#8d8a83"/><path d="M10 19l1-5.5 4.5-1.5 3 3-1 4.5z" fill="#a09d95"/><path d="M15 12l2.5-4.5 3.5 1.5-.5 4z" fill="#77746d"/><path d="M6 12l2-4 4 1-1 3.6z" fill="#9b968c"/></g>`],
  pedra: [1, 1, `<path d="M3 16.5l3-8 7-3 6.5 3 2 8-5 4.5H8z" fill="#7a7670" ${O}/><path d="M7 10l5.5-2.4 5 2" stroke="#a7a39b" stroke-width="1.3" fill="none"/><path d="M11 13l2 4M15 12.5l-1.5 3" stroke="#56524d" stroke-width="1" fill="none"/>`],
  carvao: [1, 1, `<g ${O}><path d="M3.5 17l3-6.5 6 .5 1.5 6-4.5 3z" fill="#2a2522"/><path d="M11.5 18l2-7.5 5-1.5 2.5 5-3 5z" fill="#1f1b19"/></g><path d="M6.5 13l3 .5M14 12l3-.8" stroke="#5a524b" stroke-width="1" fill="none"/>`],
  vidro: [1, 1, `<path d="M4 5h16v14H4z" fill="#9fd0d8" fill-opacity=".75" ${O}/><path d="M6.5 15.5l7-8.5M10 16.5l6-7" stroke="#f2fbfd" stroke-width="1.3"/><path d="M14 5l-2 4 3 1-1.5 3" stroke="#14120e" stroke-width=".9" fill="none"/>`],
  cimento: [1, 1, `<path d="M3.5 7.5c5-1.5 12-1.5 17 0v11c-5 1.5-12 1.5-17 0z" fill="#c9c5ba" ${O}/><path d="M3.5 11h17v4h-17z" fill="#8a8678"/><path d="M8 12.5h8" stroke="#e8e4d8" stroke-width="1.2"/>`],
  argamassa: [1, 1, `<path d="M3 14h18l-2 6H5z" fill="#55595e" ${O}/><path d="M4.5 14c1.5-4 4-5.5 7.5-5.5s6 1.5 7.5 5.5z" fill="#9a958a" ${O}/><path d="M8 11.5c2-1 5-1 7 .2" stroke="#c4bfb2" stroke-width="1.2" fill="none"/>`],
};
