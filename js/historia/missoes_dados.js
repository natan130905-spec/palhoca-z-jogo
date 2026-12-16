// historia-v1 — missões (dados puros). Cada missão = uma área com sobreviventes + um zumbi com nome.
// Coordenadas no mundo do jogo (x leste, z sul, m). A "Rodoviária" é um lugar do jogo (não é a rodoviária real): galpões grandes perto
// da Rua José Alfredo de Brum, ~180 m a oeste da Praça.
export const MISSOES = {
  rodoviaria: {
    id: 'rodoviaria', titulo: 'Rodoviária', chefe: 'gordao',
    centro: [-6, 8], raio: 32,            // área que precisa ficar limpa
    grupo: [
      { nome: 'Dona Marta', modelo: 'marta', roupa: 0x7a3d6b, calca: 0x3b3b46, pele: 0xc9a07e, cabelo: 0xb8b8b0 },
      { nome: 'Júnior', modelo: 'junior', roupa: 0xd8a12a, calca: 0x2f3f6a, pele: 0x9c6b4a, cabelo: 0x1b1410, baixo: true },
      { nome: 'Seu Valdir', modelo: 'valdir', roupa: 0x3a6a4a, calca: 0x4a3c2a, pele: 0xb98a66, cabelo: 0x6a6a66 },
    ],
    quem: 'Dona Marta',
    resumo: 'Dona Marta, o neto e o Seu Valdir estão presos na Rodoviária. Um zumbi gordo e enorme não deixa ninguém sair.',
    chamada: [
      ['Dona Marta', '…alguém na escuta? Aqui é a Dona Marta.'],
      ['Dona Marta', 'Vi o seu carro bater lá perto da praça. Tá vivo, moço?'],
      ['Dona Marta', 'Eu, meu neto Júnior e o Seu Valdir estamos presos na Rodoviária, a oeste da praça.'],
      ['Dona Marta', 'Tem um zumbi enorme lá. Um gordão… e quando ele arrota, joga a gente longe!'],
      ['Dona Marta', 'Arruma um lugar seguro pra gente e vem buscar a gente. Por favor.'],
    ],
    // falas por etapa (rádio curto)
    falas: {
      perto: ['Dona Marta', 'Tô vendo você da janela! Cuidado com o gordão!'],
      chefeMorto: ['Dona Marta', 'Ele caiu! Meu Deus, ele caiu! Limpa o resto que a gente desce.'],
      limpo: ['Seu Valdir', 'Tá limpo! Estamos aqui na frente do galpão.'],
      semBase: ['Dona Marta', 'Pra onde a gente vai? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Júnior', 'Bora! A gente vai atrás de você.'],
      chegou: ['Dona Marta', 'Graças a Deus. Obrigada, caçador. A gente fica aqui na base.'],
    },
  },
  // historia-v2: 2ª missão (chama ~20 s depois da Rodoviária concluída). Área na Rua Caetano Silveira de Matos, ~150 m a leste da praça.
  caetano: {
    id: 'caetano', titulo: 'Oficina da Rua Caetano', chefe: 'vovo',
    centro: [300, -90], raio: 30,
    grupo: [
      { nome: 'Tião', modelo: 'tiao', roupa: 0x35506e, calca: 0x2b2b30, pele: 0xa8795a, cabelo: 0x1b1410 },
    ],
    quem: 'Tião',
    resumo: 'O Tião está trancado na oficina da Rua Caetano. Na rua, a vizinha virou zumbi: a Vovó da Chinelada, que joga chinelo e não erra.',
    chamada: [
      ['Tião', 'Alô, alô! Aqui é o Tião, da oficina da Rua Caetano. Soube que você tirou o pessoal da Rodoviária!'],
      ['Tião', 'Tô trancado na oficina. Lá fora tem a vizinha… virou zumbi. A gente chama ela de Vovó da Chinelada.'],
      ['Tião', 'Ela joga chinelo, cara. E não erra! Cada chinelada deixa a gente tonto.'],
      ['Tião', 'Quando ela levantar o braço, sai da frente ou se esconde atrás de alguma coisa. Vem me buscar!'],
    ],
    falas: {
      perto: ['Tião', 'Ela tá aí na rua! Cuidado com o chinelo!'],
      chefeMorto: ['Tião', 'Derrubou a Vovó! Nunca pensei que ia ver isso.'],
      limpo: ['Tião', 'Tá limpo? Tô saindo da oficina, me espera.'],
      semBase: ['Tião', 'Pra onde eu vou? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Tião', 'Bora! Tô na sua cola.'],
      chegou: ['Tião', 'Valeu, caçador! Se precisar de conserto, é comigo.'],
    },
  },
  // historia-v3 (chefes-1): missões 3 a 5. Os sobreviventes reaproveitam modelos já feitos com outro tom (tinta) e escala.
  churrasco: {
    id: 'churrasco', titulo: 'Churrasquinho da José Maria da Luz', chefe: 'tiozao',
    centro: [212, 91], raio: 30,
    grupo: [{ nome: 'Dona Cida', modelo: 'marta', tinta: 0xe8d2bc, escala: 1.03, roupa: 0x6a8a3a, calca: 0x3b3b46, pele: 0xb98a66, cabelo: 0x3a2a20 }],
    quem: 'Dona Cida',
    resumo: 'A Dona Cida está escondida no bar da Rua José Maria da Luz. O dono do churrasquinho virou zumbi e joga espeto em brasa.',
    chamada: [
      ['Dona Cida', 'Oi? Funciona isso? Aqui é a Dona Cida, do bar da José Maria da Luz, pertinho da praça.'],
      ['Dona Cida', 'O Tiozão do churrasquinho… ele virou. E continua na churrasqueira, acredita?'],
      ['Dona Cida', 'Ele joga os espetos em brasa! Três de uma vez. E se chegar perto dele, queima.'],
      ['Dona Cida', 'Não fica colado nele, moço. Me tira daqui!'],
    ],
    falas: {
      perto: ['Dona Cida', 'Ele tá na rua! Cuidado com os espetos!'],
      chefeMorto: ['Dona Cida', 'Acabou o churrasco! Graças a Deus.'],
      limpo: ['Dona Cida', 'Tá limpo? Tô saindo do bar.'],
      semBase: ['Dona Cida', 'Pra onde eu vou? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Dona Cida', 'Vamos! Eu vou atrás de você.'],
      chegou: ['Dona Cida', 'Obrigada, caçador. Se arrumar carvão, eu cozinho pra todo mundo.'],
    },
  },
  avenida: {
    id: 'avenida', titulo: 'Avenida Barão do Rio Branco', chefe: 'motoboy',
    centro: [37, 363], raio: 32,
    grupo: [{ nome: 'Paulinho', modelo: 'junior', tinta: 0xd9cfc4, escala: 1.07, roupa: 0x8a2a2a, calca: 0x2f3f6a, pele: 0x9c6b4a, cabelo: 0x1b1410 }],
    quem: 'Paulinho',
    resumo: 'O Paulinho está preso numa loja da Avenida Barão do Rio Branco. Um motoboy zumbi corre a avenida inteira e atropela quem aparece.',
    chamada: [
      ['Paulinho', 'Ei! Caçador! É o Paulinho. Tô trancado numa loja da Avenida Barão do Rio Branco.'],
      ['Paulinho', 'Tem um motoboy zumbi aqui fora. Ele não tem moto, mas corre que nem uma!'],
      ['Paulinho', 'Quando ele buzinar, sai da frente! Ele vem reto e atropela.'],
      ['Paulinho', 'Se ele bater num poste fica zonzo. Aí é a sua chance.'],
    ],
    falas: {
      perto: ['Paulinho', 'Ele tá na avenida! Escuta a buzina!'],
      chefeMorto: ['Paulinho', 'Entrega cancelada! Valeu!'],
      limpo: ['Paulinho', 'Limpou? Tô abrindo a porta da loja.'],
      semBase: ['Paulinho', 'E agora, vou pra onde? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Paulinho', 'Partiu. Tô atrás de você.'],
      chegou: ['Paulinho', 'Firmeza. Daqui eu vigio a rua pra vocês.'],
    },
  },
  carrosom: {
    id: 'carrosom', titulo: 'Rua Capitão Augusto Vidal', chefe: 'locutor',
    centro: [20, 558], raio: 32,
    grupo: [{ nome: 'Seu Lauro', modelo: 'valdir', tinta: 0xdcd6cc, escala: 0.97, roupa: 0x3a4a6a, calca: 0x4a3c2a, pele: 0xb98a66, cabelo: 0xd0d0d0 }],
    quem: 'Seu Lauro',
    resumo: 'O Seu Lauro está no sobrado da Rua Capitão Augusto Vidal. Lá fora, o locutor do carro de som chama todos os zumbis do bairro no alto-falante.',
    chamada: [
      ['Seu Lauro', 'Alô. Aqui é o Seu Lauro, da Capitão Augusto Vidal, lá no sul da cidade.'],
      ['Seu Lauro', 'Sabe o locutor do carro de som? Virou zumbi. E não larga o megafone.'],
      ['Seu Lauro', 'Cada vez que ele grita, vem zumbi do bairro inteiro. Não deixa ele falar muito!'],
      ['Seu Lauro', 'Derruba ele primeiro, depois a gente vê o resto.'],
    ],
    falas: {
      perto: ['Seu Lauro', 'Tô ouvindo ele daqui! Acaba com essa propaganda!'],
      chefeMorto: ['Seu Lauro', 'Silêncio, finalmente!'],
      limpo: ['Seu Lauro', 'Acho que limpou. Tô descendo.'],
      semBase: ['Seu Lauro', 'Pra onde a gente vai? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Seu Lauro', 'Vai na frente, eu acompanho.'],
      chegou: ['Seu Lauro', 'Lugar bom. Obrigado, filho.'],
    },
  },
  // historia-v3 (chefes-2)
  peixaria: {
    id: 'peixaria', titulo: 'Peixaria da Rua Ervino Scheidt', chefe: 'pescador',
    centro: [370, 424], raio: 30,
    grupo: [{ nome: 'Dona Zefa', modelo: 'marta', tinta: 0xd4dce6, escala: 0.98, roupa: 0x2a5a8a, calca: 0x3b3b46, pele: 0xb98a66, cabelo: 0xe0e0e0 }],
    quem: 'Dona Zefa',
    resumo: 'A Dona Zefa está presa na peixaria da Rua Ervino Scheidt. O pescador que vinha da Pinheira virou zumbi e joga a rede em quem aparece.',
    chamada: [
      ['Dona Zefa', 'Alô? É a Dona Zefa, da peixaria da Rua Ervino Scheidt.'],
      ['Dona Zefa', 'O pescador que traz o peixe da Pinheira chegou… morto. Mas andando!'],
      ['Dona Zefa', 'Ele joga a rede, moço. Quem cai na rede não consegue sair do lugar.'],
      ['Dona Zefa', 'Se ele levantar o braço, corre de lado. Vem logo, por favor.'],
    ],
    falas: {
      perto: ['Dona Zefa', 'Olha a rede! Não fica parado!'],
      chefeMorto: ['Dona Zefa', 'Pegou o pescador! Hoje o peixe é você que leva.'],
      limpo: ['Dona Zefa', 'Tá limpo? Tô saindo pelos fundos.'],
      semBase: ['Dona Zefa', 'Pra onde eu vou? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Dona Zefa', 'Vai na frente, meu filho.'],
      chegou: ['Dona Zefa', 'Que alívio. Obrigada, caçador.'],
    },
  },
  nelson: {
    id: 'nelson', titulo: 'Avenida Prefeito Nelson Martins', chefe: 'surfista',
    centro: [-87, 508], raio: 34,
    grupo: [{ nome: 'Bia', modelo: 'junior', tinta: 0xe6d6cc, escala: 1.0, roupa: 0x6a3a8a, calca: 0x2f3f6a, pele: 0x9c6b4a, cabelo: 0x1b1410 }],
    quem: 'Bia',
    resumo: 'A Bia está no posto da Avenida Prefeito Nelson Martins. Um surfista zumbi desce a avenida na prancha e derruba quem estiver no caminho.',
    chamada: [
      ['Bia', 'Oi! Aqui é a Bia, tô escondida no posto da Avenida Prefeito Nelson Martins.'],
      ['Bia', 'Tem um surfista zumbi aqui. Ele veio da Guarda… e trouxe a prancha.'],
      ['Bia', 'Ele grita "aloha" e desce a avenida deslizando. Se pegar você, derruba.'],
      ['Bia', 'Ele vira devagar. Sai pro lado na hora certa!'],
    ],
    falas: {
      perto: ['Bia', 'Ele tá vindo na prancha! Sai do meio da rua!'],
      chefeMorto: ['Bia', 'Acabou a onda dele!'],
      limpo: ['Bia', 'Limpou! Tô saindo do posto.'],
      semBase: ['Bia', 'E agora? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Bia', 'Bora, tô atrás.'],
      chegou: ['Bia', 'Valeu demais! Aqui dá pra respirar.'],
    },
  },
  pagani: {
    id: 'pagani', titulo: 'Ponto de ônibus da Av. Atílio Pedro Pagani', chefe: 'cobrador',
    centro: [-153, -372], raio: 34,
    grupo: [{ nome: 'Seu Nico', modelo: 'tiao', tinta: 0xdcd2c8, escala: 0.96, roupa: 0x6a5a3a, calca: 0x2b2b30, pele: 0xa8795a, cabelo: 0x9a9a9a }],
    quem: 'Seu Nico',
    resumo: 'O Seu Nico está no ponto de ônibus da Avenida Atílio Pedro Pagani. O cobrador do ônibus virou zumbi e rouba o que a pessoa carrega.',
    chamada: [
      ['Seu Nico', 'Alô, alô. Seu Nico falando, do ponto de ônibus da Atílio Pedro Pagani.'],
      ['Seu Nico', 'O cobrador do ônibus virou zumbi. E continua cobrando!'],
      ['Seu Nico', 'Ele grita "passagem!", arranca alguma coisa da sua mochila e sai correndo.'],
      ['Seu Nico', 'Não deixa ele chegar perto. Se ele levar, só matando pra pegar de volta.'],
    ],
    falas: {
      perto: ['Seu Nico', 'Segura a mochila! Ele tá aí!'],
      chefeMorto: ['Seu Nico', 'Ninguém mais paga passagem pra ele!'],
      limpo: ['Seu Nico', 'Limpo? Tô saindo do abrigo.'],
      semBase: ['Seu Nico', 'Pra onde a gente vai? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Seu Nico', 'Pode ir, eu acompanho.'],
      chegou: ['Seu Nico', 'Obrigado, rapaz. Fico de olho na porta.'],
    },
  },
  // historia-v3 (chefes-3)
  academia: {
    id: 'academia', titulo: 'Academia da Rua José Afonso Harger', chefe: 'fortao',
    centro: [-24, -177], raio: 32,
    grupo: [{ nome: 'Rafa', modelo: 'tiao', tinta: 0xe2d8ce, escala: 1.04, roupa: 0x2a2a2a, calca: 0x2b2b30, pele: 0x9c6b4a, cabelo: 0x1b1410 }],
    quem: 'Rafa',
    resumo: 'O Rafa, professor da academia da Rua José Afonso Harger, está trancado no vestiário. O Fortão da academia virou zumbi e arremessa entulho e anilhas.',
    chamada: [
      ['Rafa', 'Fala, caçador. Aqui é o Rafa, da academia da Rua José Afonso Harger.'],
      ['Rafa', 'O Fortão, o maior aluno da academia… virou. E continua treinando: joga entulho e anilha longe!'],
      ['Rafa', 'Tiro no peito quase não pega, ele amarrou anilha no corpo. Mira na cabeça ou nas pernas.'],
      ['Rafa', 'Onde a anilha cai, espalha. Não fica perto da queda.'],
    ],
    falas: {
      perto: ['Rafa', 'Olha pra cima! Vem anilha aí!'],
      chefeMorto: ['Rafa', 'Derrubou o Fortão! Isso que é treino!'],
      limpo: ['Rafa', 'Limpou? Tô saindo do vestiário.'],
      semBase: ['Rafa', 'Pra onde eu vou? Escolhe uma base no celular: Rádio → Escolher base.'],
      seguindo: ['Rafa', 'Bora, no seu ritmo.'],
      chegou: ['Rafa', 'Valeu! Aqui eu monto um treino pra galera.'],
    },
  },
};
export const ORDEM = ['rodoviaria', 'caetano', 'churrasco', 'avenida', 'carrosom', 'peixaria', 'nelson', 'pagani', 'academia'];
