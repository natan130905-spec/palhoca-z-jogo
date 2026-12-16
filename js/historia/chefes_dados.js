// historia-v1 — os 9 zumbis com nome (chefes únicos, um por área de sobreviventes). Dados puros (sem three.js).
// Etapa 1: só o Gordão da Rodoviária está no jogo. Os outros 8 estão listados (nome, área, habilidade) para as próximas etapas
// (`pronto: false` = planejado; nada deles existe no jogo ainda).
export const CHEFES = {
  gordao: {
    id: 'gordao', nome: 'Gordão da Rodoviária', pronto: true,
    vida: 1600,
    // dano por lugar (dano_local.js): cabeça não mata de 1 tiro; barriga (tronco) segura 25 % do dano; membros aguentam muito mais
    perfil: { cabeca: 2.0, cabecaCorpo: 1.5, torso: 1, braco: 0.5, perna: 0.6, hpBraco: 380, hpPerna: 480, armadura: { torso: 0.75 } },
    esc: [1.45, 1.18],                 // escala do corpo (largura, altura) sobre as medidas do zumbi comum
    // historia-v2: modelo do Meshy (1,8 m no arquivo → ×1,15 = 2,07 m). Meias medidas das caixas de acerto (tronco x, tronco z,
    // cabeça, braço, perna). Enquanto o arquivo não chega (ou se falhar), fica o Gordão de caixas da Etapa 1.
    modelo: { arquivo: 'gordao', escala: 1.15, largura: [0.33, 0.29, 0.14, 0.085, 0.12] },
    capsula: [0.55, 0.6, 0.25],        // meia-altura, raio, deslocamento do centro (corpo físico em pés + 0,9 m)
    cadaver: [0.45, 1.0, 0.35],
    cores: { pele: 0x93a283, regata: 0xd9d3bd, calca: 0x3d4046, chinelo: 0x2f7a43, pochete: 0x2a2a2e, mancha: 0x8a7a52 },
    andar: 0.9, perseguir: 1.55,       // m/s
    golpe: { alcance: 2.0, dano: 22, intervalo: 1.6 },
    // ARROTO: carrega 1,1 s (barriga infla, som), depois um cone de 11 m à frente empurra longe e deixa a tela verde
    arroto: { raio: 11, cone: 0.25, intervalo: 7, carga: 1.1, empurra: 22, pulo: 4.5, dano: 8, verde: 4 },
  },
  // historia-v2: Vovó — malha do Hyper3D (Higgsfield) + esqueleto e clipes do Meshy (rig por cópia da Dona Marta, clipes do Gordão)
  vovo: {
    id: 'vovo', nome: 'Vovó da Chinelada', curto: 'Vovó', artigo: 'a', pronto: true,
    vida: 1200,
    // mais frágil que o Gordão, sem armadura; cabeça ×2,5 (morre com ~5 tiros de pistola na cabeça)
    perfil: { cabeca: 2.5, cabecaCorpo: 1.5, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 260, hpPerna: 340, armadura: {} },
    esc: [1.25, 0.98],
    modelo: { arquivo: 'vovo', escala: 1.12, largura: [0.25, 0.27, 0.12, 0.075, 0.11] },
    capsula: [0.5, 0.5, 0.2],
    cadaver: [0.4, 0.85, 0.3],
    cores: { pele: 0x9aa58f, regata: 0x9b6f7a, calca: 0x6e5c62, chinelo: 0xd2607e, pochete: 0xcdbb9a, mancha: 0x7a5a3a },
    andar: 1.0, perseguir: 1.75,
    golpe: { alcance: 1.9, dano: 16, intervalo: 1.3 },
    // CHINELO: mira perfeita (lê para onde o jogador está indo), voa reto a 17 m/s; parede segura. Acerto = dano + tontura
    // (tela tremendo e jogador a 55 % da velocidade por 2,2 s). Ela grita quando vê o jogador pela primeira vez.
    chinelo: { alcance: 24, minimo: 3.5, intervalo: 2.8, carga: 0.55, vel: 17, dano: 9, tontura: 2.2, lento: 0.55 },
    clipeCarga: 'ataque',
  },
  // historia-v3 (chefes-1): mesmo caminho da Vovó (imagem → Hyper3D → esqueleto por cópia → clipes do Gordão)
  tiozao: {
    id: 'tiozao', nome: 'Tiozão do Churrasco', curto: 'Tiozão', pronto: true,
    vida: 1500,
    perfil: { cabeca: 2.2, cabecaCorpo: 1.5, torso: 1, braco: 0.5, perna: 0.6, hpBraco: 320, hpPerna: 420, armadura: {} },
    esc: [1.4, 1.1],
    modelo: { arquivo: 'tiozao', escala: 1.1, largura: [0.31, 0.27, 0.13, 0.085, 0.12] },
    capsula: [0.55, 0.55, 0.25], cadaver: [0.45, 1.0, 0.35],
    cores: { pele: 0x93a283, regata: 0xb3332b, calca: 0x2f4f8a, chinelo: 0x222222, pochete: 0xb3332b, mancha: 0x5a2a1a },
    andar: 0.95, perseguir: 1.6,
    golpe: { alcance: 2.0, dano: 18, intervalo: 1.5 },
    // ESPETOS: 3 em leque (o do meio com mira na frente do jogador), voam a 20 m/s; acerto = dano + queimadura (tela laranja, 3 s)
    espeto: { alcance: 20, minimo: 3, intervalo: 3.2, carga: 0.7, vel: 20, dano: 8, queima: 3, n: 3, abre: 0.13 },
    // BRASA: de perto (< 2,8 m) queima a cada 0,5 s
    brasa: { raio: 2.8, dano: 4, cada: 0.5 },
    clipeCarga: 'ataque',
  },
  motoboy: {
    id: 'motoboy', nome: 'Motoboy Zumbi', curto: 'Motoboy', pronto: true,
    vida: 1100,
    perfil: { cabeca: 1.6, cabecaCorpo: 1.3, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 240, hpPerna: 300, armadura: { cabeca: 0.3 } }, // capacete segura 30 %
    esc: [1.15, 1.02],
    modelo: { arquivo: 'motoboy', escala: 1.08, largura: [0.24, 0.24, 0.14, 0.07, 0.1] },
    capsula: [0.55, 0.45, 0.2], cadaver: [0.4, 0.9, 0.3],
    cores: { pele: 0x93a283, regata: 0xd9772a, calca: 0x2b3446, chinelo: 0x222222, pochete: 0x777777, mancha: 0x5a2a1a },
    andar: 1.3, perseguir: 3.0,
    golpe: { alcance: 1.8, dano: 12, intervalo: 1.0 },
    // INVESTIDA: buzina 0,8 s parado (aviso), corre reto a 12 m/s por até 1,7 s; pegou = atropela (dano, joga longe, tonto);
    // bateu na parede = fica zonzo 2,5 s; sem perna não investe
    investida: { alcance: 26, minimo: 5, intervalo: 5.5, buzina: 0.8, vel: 12, dur: 1.7, dano: 24, empurra: 16, pulo: 4, tontura: 1.4, zonzo: 1.0, bateu: 2.5 },
  },
  locutor: {
    id: 'locutor', nome: 'Locutor do Carro de Som', curto: 'Locutor', pronto: true,
    vida: 1300,
    perfil: { cabeca: 2.4, cabecaCorpo: 1.5, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 260, hpPerna: 340, armadura: {} },
    esc: [1.15, 1.06],
    modelo: { arquivo: 'locutor', escala: 1.1, largura: [0.24, 0.22, 0.13, 0.07, 0.1] },
    capsula: [0.55, 0.45, 0.2], cadaver: [0.4, 0.9, 0.3],
    cores: { pele: 0x93a283, regata: 0xe0b62a, calca: 0xdedbd0, chinelo: 0x6a4020, pochete: 0x333333, mancha: 0x5a2a1a },
    andar: 1.0, perseguir: 1.7,
    golpe: { alcance: 1.9, dano: 14, intervalo: 1.3 },
    // MEGAFONE: carrega 1 s gritando; o anúncio chama TODOS os zumbis num raio de 90 m (barulho do jogo) e mais 4 de longe
    // (até 12 por luta). Quem está na frente dele a < 7 m fica tonto.
    megafone: { alcance: 40, intervalo: 9, carga: 1.0, raio: 90, chama: 4, max: 12, perto: 7, tontura: 1.4 },
    clipeCarga: 'grito',
  },
  // historia-v3 (chefes-2)
  pescador: {
    id: 'pescador', nome: 'Pescador da Pinheira', curto: 'Pescador', pronto: true,
    vida: 1300,
    perfil: { cabeca: 2.4, cabecaCorpo: 1.5, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 270, hpPerna: 340, armadura: {} },
    esc: [1.15, 1.02],
    modelo: { arquivo: 'pescador', escala: 1.06, largura: [0.24, 0.22, 0.14, 0.07, 0.1] },
    capsula: [0.55, 0.45, 0.2], cadaver: [0.4, 0.9, 0.3],
    cores: { pele: 0x93a283, regata: 0x8a7a52, calca: 0xc8b48a, chinelo: 0xd8b020, pochete: 0x8a7a52, mancha: 0x5a2a1a },
    andar: 1.0, perseguir: 1.8,
    golpe: { alcance: 1.9, dano: 15, intervalo: 1.2 },
    // REDE: carrega 0,8 s, joga em arco (13 m/s); pegou = jogador PRESO 3 s (não anda; a tela mostra a rede) e ele vem bater
    rede: { alcance: 16, minimo: 3, intervalo: 6, carga: 0.8, vel: 13, preso: 3, dano: 4 },
    clipeCarga: 'ataque',
  },
  surfista: {
    id: 'surfista', nome: 'Surfista da Guarda', curto: 'Surfista', pronto: true,
    vida: 1250,
    perfil: { cabeca: 2.3, cabecaCorpo: 1.5, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 280, hpPerna: 360, armadura: {} },
    esc: [1.2, 1.08],
    modelo: { arquivo: 'surfista', escala: 1.08, largura: [0.25, 0.2, 0.13, 0.075, 0.11] },
    capsula: [0.55, 0.45, 0.2], cadaver: [0.4, 0.95, 0.3],
    cores: { pele: 0x93a283, regata: 0x222222, calca: 0x1f8a8a, chinelo: 0x93a283, pochete: 0x222222, mancha: 0x5a2a1a },
    andar: 1.1, perseguir: 2.0,
    golpe: { alcance: 1.9, dano: 15, intervalo: 1.2 },
    // PRANCHA: rema 0,7 s ("Aloha!"), desliza a 10 m/s por até 2,6 s virando devagar para o jogador; pegou = DERRUBA (dano, voa,
    // 2,5 s no chão: muito lento e tela tremendo); bateu = cai da prancha 2 s; sem perna não surfa
    prancha: { alcance: 30, minimo: 6, intervalo: 6.5, rema: 0.7, vel: 10, dur: 2.6, curva: 0.9, dano: 18, empurra: 12, pulo: 5, derruba: 2.5, lento: 0.25, caiu: 2 },
  },
  cobrador: {
    id: 'cobrador', nome: 'Cobrador do Ônibus', curto: 'Cobrador', pronto: true,
    vida: 1000,
    perfil: { cabeca: 2.5, cabecaCorpo: 1.5, torso: 1, braco: 0.55, perna: 0.65, hpBraco: 230, hpPerna: 300, armadura: {} },
    esc: [1.1, 1.02],
    modelo: { arquivo: 'cobrador', escala: 1.06, largura: [0.22, 0.18, 0.13, 0.065, 0.1] },
    capsula: [0.55, 0.42, 0.2], cadaver: [0.4, 0.9, 0.3],
    cores: { pele: 0x93a283, regata: 0x8ab0d8, calca: 0x4a4a50, chinelo: 0x222222, pochete: 0x6a4020, mancha: 0x5a2a1a },
    andar: 1.2, perseguir: 2.6,
    golpe: { alcance: 1.8, dano: 10, intervalo: 1.1 },
    // PASSAGEM!: colado no jogador grita e ROUBA uma pilha do inventário (munição/comida/remédio primeiro; nunca a arma na mão) e
    // FOGE (3,4 m/s) dentro da área; volta depois de 18 s. Matar devolve. O roubo fica no save (volta com ele se o jogo recarregar).
    roubo: { alcance: 2.0, foge: 3.4, tempo: 18, area: 40 },
  },
  // historia-v3 (chefes-3): o mais forte. Tronco "blindado" (tiras de couro e anilhas no peito): bala no tronco tira só 30 %.
  fortao: {
    id: 'fortao', nome: 'Fortão da Academia', curto: 'Fortão', pronto: true,
    vida: 2600,
    perfil: { cabeca: 1.8, cabecaCorpo: 1.4, torso: 1, braco: 0.45, perna: 0.55, hpBraco: 600, hpPerna: 750, armadura: { torso: 0.7 } },
    esc: [1.55, 1.15],
    modelo: { arquivo: 'fortao', escala: 1.12, largura: [0.34, 0.24, 0.14, 0.1, 0.13] },
    capsula: [0.6, 0.62, 0.25], cadaver: [0.5, 1.05, 0.4],
    cores: { pele: 0x93a283, regata: 0x777777, calca: 0x1a1a1a, chinelo: 0xeeeeee, pochete: 0x3a2a1a, mancha: 0x5a2a1a },
    andar: 0.85, perseguir: 1.45,
    golpe: { alcance: 2.1, dano: 30, intervalo: 1.7 },
    // ARREMESSO: alterna entulho e anilha, em arco (mira onde o jogador vai estar); acerto direto 24, a queda espalha (2,2 m, 14)
    arremesso: { alcance: 22, minimo: 4, intervalo: 4, carga: 0.9, vel: 14, dano: 24, area: 2.2, areaDano: 14, empurra: 7 },
    clipeCarga: 'ataque',
  },
};
