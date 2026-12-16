// sobrevivencia-v1 — itens novos (comida crua/cozida/estragada, roupas, remédio, materiais de construção).
// Só dados: items.js junta ao catálogo (Object.assign) e icons.js junta os desenhos. Sem three.js.
// use.food = fome; use.risco = chance de VÔMITO ao comer (cozinha.js); use.hp = vida; use.enjoo = tira o enjoo (remédio).
// cozinhar = id do item que sai do fogão. estragada = mostra "estragada" no nome/ficha.
export const CATS_SV = {
  roupa: { name: 'Roupa', color: '#5f8f8a' },
};

const C = (name, cat, stack, abbr, color, size, grid, extra = {}) => ({ name, cat, stack, abbr, color, size, grid, ...extra });
export const ITENS_SV = {
  // ---------------------------------------------------------------- comida (crua → cozida; estragada)
  carne_crua:      C('Carne crua', 'comida', 5, 'CRN', 0xb8323a, [0.16, 0.04, 0.12], [1, 1], { use: { food: 18, risco: 0.45 }, cozinhar: 'carne_assada', perecivel: 'carne_estragada' }),
  carne_assada:    C('Carne assada', 'comida', 5, 'ASS', 0x7a4422, [0.16, 0.05, 0.12], [1, 1], { use: { food: 42, risco: 0.02 } }),
  carne_estragada: C('Carne estragada', 'comida', 5, 'EST', 0x6d7a3a, [0.16, 0.04, 0.12], [1, 1], { use: { food: 10, risco: 0.85 }, cozinhar: 'carne_passada', estragada: true }),
  carne_passada:   C('Carne passada (cozida)', 'comida', 5, 'PAS', 0x5a4a2a, [0.16, 0.05, 0.12], [1, 1], { use: { food: 25, risco: 0.3 }, estragada: true }),
  frango_cru:      C('Frango cru', 'comida', 5, 'FRG', 0xe8b8a0, [0.18, 0.08, 0.12], [1, 1], { use: { food: 15, risco: 0.55 }, cozinhar: 'frango_assado', perecivel: 'carne_estragada' }),
  frango_assado:   C('Frango assado', 'comida', 5, 'FRA', 0xb8752e, [0.18, 0.08, 0.12], [1, 1], { use: { food: 38, risco: 0.02 } }),
  lata_estufada:   C('Lata estufada', 'comida', 10, 'LTE', 0x8a6a3a, [0.1, 0.13, 0.1], [1, 1], { use: { food: 20, risco: 0.7 }, cozinhar: 'feijao_passado', estragada: true }),
  feijao_quente:   C('Feijão quente', 'comida', 10, 'FJQ', 0x6b3a1c, [0.1, 0.1, 0.1], [1, 1], { use: { food: 45, risco: 0 } }),
  feijao_passado:  C('Feijão passado (fervido)', 'comida', 10, 'FJP', 0x5a4a30, [0.1, 0.1, 0.1], [1, 1], { use: { food: 28, risco: 0.25 }, estragada: true }),
  miojo:           C('Macarrão instantâneo', 'comida', 10, 'MIO', 0xe0b030, [0.12, 0.05, 0.1], [1, 1], { use: { food: 10, risco: 0 }, cozinhar: 'miojo_pronto' }),
  miojo_pronto:    C('Macarrão pronto', 'comida', 10, 'MAC', 0xf0d070, [0.12, 0.06, 0.12], [1, 1], { use: { food: 32, risco: 0 } }),
  pao:             C('Pão', 'comida', 10, 'PAO', 0xd49a52, [0.14, 0.07, 0.08], [1, 1], { use: { food: 16, risco: 0 }, perecivel: 'pao_mofado' }),
  pao_mofado:      C('Pão mofado', 'comida', 10, 'MOF', 0x7f8a5a, [0.14, 0.07, 0.08], [1, 1], { use: { food: 8, risco: 0.6 }, estragada: true }),
  leite:           C('Caixa de leite', 'comida', 5, 'LEI', 0xf2f2ee, [0.07, 0.2, 0.07], [1, 2], { use: { food: 14, risco: 0 }, perecivel: 'leite_azedo' }),
  leite_azedo:     C('Leite azedo', 'comida', 5, 'AZD', 0xd8d8b0, [0.07, 0.2, 0.07], [1, 2], { use: { food: 6, risco: 0.75 }, estragada: true }),
  refrigerante:    C('Refrigerante', 'comida', 5, 'REF', 0x8a1e1e, [0.07, 0.24, 0.07], [1, 2], { use: { food: 9, risco: 0 } }),
  // sobrevivencia-c: resultado do minijogo de cozinhar (queimado); os "bem cozidos" são gerados no fim do arquivo
  comida_queimada: C('Comida queimada', 'comida', 10, 'QMD', 0x2e2620, [0.14, 0.05, 0.12], [1, 1], { use: { food: 9, risco: 0 } }),
  // ---------------------------------------------------------------- remédio
  remedio:         C('Remédio (enjoo/dor)', 'medico', 10, 'REM', 0xffffff, [0.08, 0.03, 0.05], [1, 1], { use: { hp: 12, enjoo: true } }),
  // ---------------------------------------------------------------- roupas (só guardar; vestir é PLANEJADO)
  camiseta:        C('Camiseta', 'roupa', 1, 'CAM', 0x3a6ea8, [0.35, 0.03, 0.3], [2, 2], { roupa: 'tronco', protecao: 0 }),
  moletom:         C('Moletom', 'roupa', 1, 'MOL', 0x55595e, [0.4, 0.05, 0.35], [2, 2], { roupa: 'tronco', protecao: 1 }),
  jaqueta_couro:   C('Jaqueta de couro', 'roupa', 1, 'JAQ', 0x3a2a1e, [0.45, 0.06, 0.4], [2, 2], { roupa: 'tronco', protecao: 3 }),
  calca_jeans:     C('Calça jeans', 'roupa', 1, 'JNS', 0x2e4a78, [0.25, 0.04, 0.5], [1, 3], { roupa: 'pernas', protecao: 2 }),
  bone:            C('Boné', 'roupa', 1, 'BON', 0xc8322a, [0.2, 0.1, 0.25], [1, 1], { roupa: 'cabeca', protecao: 0 }),
  botas:           C('Botas', 'roupa', 1, 'BOT', 0x4a3424, [0.3, 0.2, 0.28], [2, 2], { roupa: 'pes', protecao: 2 }),
  luvas:           C('Luvas de trabalho', 'roupa', 1, 'LUV', 0xb88a3a, [0.2, 0.04, 0.15], [1, 1], { roupa: 'maos', protecao: 1 }),
  capacete_moto:   C('Capacete de moto', 'roupa', 1, 'CAP', 0x22262a, [0.3, 0.28, 0.32], [2, 2], { roupa: 'cabeca', protecao: 4 }),
  // ---------------------------------------------------------------- materiais de construção (Etapa B)
  chapa_metal:     C('Chapa de metal', 'material', 10, 'CHP', 0x8c939a, [0.6, 0.02, 0.4], [2, 2]),
  tijolo:          C('Tijolo', 'material', 20, 'TIJ', 0xb0583a, [0.2, 0.06, 0.1], [1, 1]),
  saco_areia:      C('Saco de areia', 'material', 5, 'SAC', 0xc2ad7a, [0.5, 0.15, 0.3], [2, 1]),
  corda:           C('Corda', 'material', 10, 'CRD', 0xc8a868, [0.2, 0.06, 0.2], [1, 1]),
  sucata:          C('Sucata', 'material', 30, 'SUC', 0x6a6560, [0.2, 0.08, 0.15], [1, 1]),
  combustivel:     C('Galão de combustível', 'material', 5, 'GAL', 0xc0301e, [0.2, 0.3, 0.12], [1, 2]),
  // ---------------------------------------------------------------- sobrevivencia-d: fechaduras
  gazua:           C('Gazua', 'ferramenta', 5, 'GZA', 0x9aa0a6, [0.12, 0.01, 0.03], [1, 1], { gazua: true }),
  // ---------------------------------------------------------------- parkour-v1: pano (roupa rasgada) e escada de mão
  pano:            C('Pano rasgado', 'material', 10, 'PAN', 0xb9b2a2, [0.18, 0.02, 0.14], [1, 1], { pano: true }),
  escada_mao:      C('Escada de mão', 'ferramenta', 1, 'ESC', 0x9a6b3c, [0.45, 0.06, 2.6], [1, 4], { escadaMao: true }),
};

// descrições curtas (ficha do item)
export const DESC_SV = {
  carne_crua: 'Crua dá risco de vômito. Cozinhe no fogão.', carne_assada: 'Cozida no fogo. Mata bem a fome.',
  carne_estragada: 'Estragada! Grande risco de vômito. Cozinhar reduz o risco.', carne_passada: 'Estava estragada; cozida ainda tem algum risco.',
  frango_cru: 'Cru dá risco de vômito. Cozinhe no fogão.', frango_assado: 'Cozido no fogo.',
  lata_estufada: 'Lata estufada: estragada. Ferver reduz o risco.', feijao_quente: 'Feijão esquentado no fogão.', feijao_passado: 'Lata estufada fervida: ainda arrisca.',
  miojo: 'Cru mata pouco a fome. Cozinhe no fogão.', miojo_pronto: 'Pronto para comer.',
  pao: 'Pão amanhecido.', pao_mofado: 'Mofado: risco de vômito.', leite: 'Caixinha de leite.', leite_azedo: 'Azedo: risco de vômito.', refrigerante: 'Sem gás, mas doce.',
  remedio: 'Tira o enjoo e alivia a dor.',
  camiseta: 'Roupa. Vestir ainda não existe (planejado).', moletom: 'Roupa. Vestir ainda não existe (planejado).', jaqueta_couro: 'Couro grosso. Vestir: planejado.',
  calca_jeans: 'Roupa. Vestir: planejado.', bone: 'Roupa. Vestir: planejado.', botas: 'Calçado. Vestir: planejado.', luvas: 'Luvas. Vestir: planejado.', capacete_moto: 'Proteção da cabeça. Vestir: planejado.',
  chapa_metal: 'Material de construção.', tijolo: 'Material de construção.', saco_areia: 'Barricada resistente.', corda: 'Material de construção.', sucata: 'Restos de metal.', combustivel: 'Gasolina para o gerador.',
  gazua: 'Abre portas e móveis trancados (minijogo). Quebra às vezes: cada unidade é uma gazua.',
  pano: 'Pedaço de roupa rasgada. Limpa os cacos de vidro da janela antes de pular (USAR na janela quebrada).',
  escada_mao: 'Encoste numa parede de casa ou prédio (USAR na barra rápida/mochila e mire na parede). Sobe até o telhado. Recolha com USAR.',
};

// desenhos (24 unidades por célula da grade, como icons.js)
const O = 'stroke="#14120e" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round"';
const carne = (f, g) => `<path d="M4 9c2-4 10-5 15-2 3 2 2 8-2 10-5 2-12 2-13-3z" fill="${f}" ${O}/><path d="M8 11c3-1 6-1 8 1" stroke="${g}" stroke-width="1.4" fill="none"/><circle cx="15" cy="9.5" r="1.6" fill="#f2ead8" ${O}/>`;
const lata = (f, t) => `<path d="M5 6h14v13.5c0 1.4-3.1 2.5-7 2.5s-7-1.1-7-2.5z" fill="${f}" ${O}/><path d="M5 9.5h14v8H5z" fill="${t}" ${O}/><ellipse cx="12" cy="6" rx="7" ry="2.3" fill="#c9ced2" ${O}/>`;
const mofo = '<circle cx="9" cy="10" r="1.6" fill="#7fae4a"/><circle cx="14" cy="13" r="1.3" fill="#7fae4a"/><circle cx="11" cy="15" r="1" fill="#5d8a32"/>';
const roupa = (f, w = 2, h = 2) => `<path d="M${w * 6} ${h * 3}l${w * 3} -1h${w * 6}l${w * 3} 1 ${w * 4} ${h * 5} -${w * 3} ${h * 2} -${w * 1.5} -${h * 1.5}v${h * 12}h-${w * 12}v-${h * 12}l-${w * 1.5} ${h * 1.5} -${w * 3} -${h * 2}z" fill="${f}" ${O}/>`;
export const ART_SV = {
  carne_crua: [1, 1, carne('#c23a40', '#f0a0a0')], carne_assada: [1, 1, carne('#7a4422', '#b8752e')], carne_estragada: [1, 1, carne('#6d7a3a', '#a0a860') + mofo],
  carne_passada: [1, 1, carne('#5a4a2a', '#8a7a4a')], frango_cru: [1, 1, carne('#ecbca2', '#fff0e0')], frango_assado: [1, 1, carne('#b8752e', '#e0a050')],
  lata_estufada: [1, 1, lata('#8a6a3a', '#b8b070') + '<path d="M5 6c3-3 11-3 14 0" fill="none" stroke="#c8322a" stroke-width="1.5"/>'],
  feijao_quente: [1, 1, `<path d="M3 11h18l-2 8H5z" fill="#4a5158" ${O}/><ellipse cx="12" cy="11" rx="9" ry="2.5" fill="#6b3a1c" ${O}/><path d="M9 7c-1-2 1-3 0-5M14 7c-1-2 1-3 0-5" stroke="#dfe6ee" stroke-width="1.2" fill="none"/>`],
  feijao_passado: [1, 1, `<path d="M3 11h18l-2 8H5z" fill="#4a5158" ${O}/><ellipse cx="12" cy="11" rx="9" ry="2.5" fill="#5a4a30" ${O}/>` + mofo],
  miojo: [1, 1, `<rect x="3" y="6" width="18" height="12" rx="2" fill="#e0b030" ${O}/><path d="M6 10c2-2 4 2 6 0s4 2 6 0" stroke="#c8322a" stroke-width="1.4" fill="none"/>`],
  miojo_pronto: [1, 1, `<path d="M3 11h18l-2 8H5z" fill="#e9e4d4" ${O}/><path d="M5 11c2-3 4 1 6-1s4 2 7-1" stroke="#e0b030" stroke-width="1.6" fill="none"/>`],
  pao: [1, 1, `<path d="M3 15c0-6 4-9 9-9s9 3 9 9z" fill="#d49a52" ${O}/><path d="M8 9l2 3M12 8l2 3M16 9l1 3" stroke="#a06a2a" stroke-width="1.2"/>`],
  pao_mofado: [1, 1, `<path d="M3 15c0-6 4-9 9-9s9 3 9 9z" fill="#a8925a" ${O}/>` + mofo],
  leite: [1, 2, `<path d="M6 8l3-4h6l3 4v34H6z" fill="#f2f2ee" ${O}/><path d="M6 18h12v12H6z" fill="#3a6ea8" ${O}/>`],
  leite_azedo: [1, 2, `<path d="M6 8l3-4h6l3 4v34H6z" fill="#d8d8b0" ${O}/><path d="M6 18h12v12H6z" fill="#6a7a4a" ${O}/>` + '<circle cx="12" cy="36" r="2" fill="#7fae4a"/>'],
  refrigerante: [1, 2, `<path d="M9 3h6v5l3 5v29a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V13l3-5z" fill="#8a1e1e" ${O}/><path d="M6 22h12v8H6z" fill="#f2f2ee" ${O}/>`],
  remedio: [1, 1, `<rect x="3" y="7" width="18" height="10" rx="2" fill="#f2f2ee" ${O}/><path d="M12 9v6M9 12h6" stroke="#2f8f5a" stroke-width="2"/>`],
  camiseta: [2, 2, roupa('#3a6ea8')], moletom: [2, 2, roupa('#55595e')], jaqueta_couro: [2, 2, roupa('#3a2a1e') + '<path d="M24 8v34" stroke="#c9a227" stroke-width="1.2"/>'],
  calca_jeans: [1, 3, `<path d="M3 4h18l1 64h-7l-3-44-3 44H2z" fill="#2e4a78" ${O}/><path d="M3 9h18" stroke="#c9a227" stroke-width="1"/>`],
  bone: [1, 1, `<path d="M4 15c0-6 3-9 8-9s8 3 8 9z" fill="#c8322a" ${O}/><path d="M12 15h10l-1 2H12z" fill="#8a1e1e" ${O}/>`],
  botas: [2, 2, `<path d="M8 6h12v24l14 4c3 1 4 4 4 8H8z" fill="#4a3424" ${O}/><path d="M8 40h30" stroke="#14120e" stroke-width="3"/>`],
  luvas: [1, 1, `<path d="M6 20V9c0-1 2-1 2 0v6V6c0-1 2-1 2 0v9V5c0-1 2-1 2 0v10V7c0-1 2-1 2 0v9l2-3c1-1 3 0 2 1l-4 7c-1 2-2 3-4 3H9c-2 0-3-2-3-4z" fill="#b88a3a" ${O}/>`],
  capacete_moto: [2, 2, `<path d="M6 30c0-14 8-22 18-22s18 8 18 22v8H6z" fill="#22262a" ${O}/><path d="M16 22h26v10H16z" fill="#4a6a8a" fill-opacity=".8" ${O}/>`],
  chapa_metal: [2, 2, `<path d="M4 10l36-4 4 32-36 4z" fill="#8c939a" ${O}/><path d="M10 12l28-3M11 20l28-3M12 28l28-3" stroke="#aeb8c0" stroke-width="1.2"/>`],
  tijolo: [1, 1, `<path d="M2 8h20v10H2z" fill="#b0583a" ${O}/><path d="M2 13h20M12 8v5M7 13v5M17 13v5" stroke="#7a3a24" stroke-width="1"/>`],
  saco_areia: [2, 1, `<path d="M4 8c8-4 32-4 40 0v9c-8 4-32 4-40 0z" fill="#c2ad7a" ${O}/><path d="M10 6v14M38 6v14" stroke="#8a7a4a" stroke-width="1.2"/>`],
  corda: [1, 1, `<circle cx="12" cy="12" r="8" fill="none" stroke="#14120e" stroke-width="4.6"/><circle cx="12" cy="12" r="8" fill="none" stroke="#c8a868" stroke-width="3"/><circle cx="12" cy="12" r="4" fill="none" stroke="#c8a868" stroke-width="2"/>`],
  sucata: [1, 1, `<path d="M3 16l6-8 5 3 7-4-2 11-9 2z" fill="#6a6560" ${O}/><path d="M8 13l8-2" stroke="#9a948c" stroke-width="1.3"/>`],
  pano: [1, 1, `<path d="M4 6l7-2 9 3-2 6 2 6-9 2-8-3 2-6z" fill="#cfc7b4" stroke="#14120e" stroke-width="1.4"/><path d="M6 10l11 1M5 15l12 1" stroke="#8f8774" stroke-width="1"/><path d="M18 7l3-1M19 13l3 1M18 19l2 2" stroke="#cfc7b4" stroke-width="1.2"/>`],
  escada_mao: [1, 4, `<path d="M6 4v88M18 4v88" stroke="#14120e" stroke-width="4.6" stroke-linecap="round"/><path d="M6 4v88M18 4v88" stroke="#b07a46" stroke-width="2.8" stroke-linecap="round"/>${Array.from({ length: 9 }, (_, k) => `<path d="M6 ${10 + k * 10}h12" stroke="#14120e" stroke-width="3.2"/><path d="M6 ${10 + k * 10}h12" stroke="#d09a60" stroke-width="1.8"/>`).join('')}`],
  gazua: [1, 1, `<path d="M3 18l11-11" stroke="#14120e" stroke-width="3.4" stroke-linecap="round"/><path d="M3 18l11-11" stroke="#c9ced2" stroke-width="1.8" stroke-linecap="round"/><path d="M14 7l3-1 1 2 2-1" fill="none" stroke="#c9ced2" stroke-width="1.6"/><path d="M7 21l12-12" stroke="#14120e" stroke-width="3" stroke-linecap="round"/><path d="M7 21l12-12" stroke="#8a9096" stroke-width="1.5" stroke-linecap="round"/><path d="M19 9l2 2" stroke="#8a9096" stroke-width="1.5"/>`],
  combustivel: [1, 2, `<path d="M5 10h12l3 4v28H5z" fill="#c0301e" ${O}/><path d="M8 5h6v5H8z" fill="#2b2b2b" ${O}/><path d="M8 20h9v10H8z" fill="#e8c86a" ${O}/>`],
};

// sobrevivencia-c: "bem cozido" (minijogo do fogão acertado): mata ~30% mais fome que o cozido normal
for (const id of ['carne_assada', 'frango_assado', 'feijao_quente', 'miojo_pronto']) { const d = ITENS_SV[id]; if (!d) continue;
  ITENS_SV[id + '_bem'] = { ...d, name: d.name + ' (bem cozido)', abbr: d.abbr.slice(0, 2) + '+', use: { ...d.use, food: Math.round(d.use.food * 1.3), risco: 0 } };
  DESC_SV[id + '_bem'] = 'No ponto certo: mata mais a fome.'; if (ART_SV[id]) ART_SV[id + '_bem'] = ART_SV[id]; }
DESC_SV.comida_queimada = 'Passou do ponto. Mata pouca fome.';
ART_SV.comida_queimada = [1, 1, `<path d="M4 15c0-5 4-8 8-8s8 3 8 8c0 3-4 4-8 4s-8-1-8-4z" fill="#2e2620" ${O}/><path d="M9 6c-1-2 1-3 0-5M14 6c-1-2 1-3 0-5" stroke="#8a8a8a" stroke-width="1.2" fill="none"/>`];
