# Objetos de mão v28 (taco, marreta...)

Não substituem nenhum arquivo: hoje o taco e a marreta são feitos na hora com `CylinderGeometry`/`BoxGeometry` em
`game/js/player.js` (`viewModels()`). Esta pasta traz os modelos que podem ocupar o lugar deles.

Processo:
1. **Malha:** feita aqui no Blender (`tools/mao_v28/malhas.py`), por revolução de um perfil. É limpa e tem UV próprio.
2. **Textura:** retextura do Meshy sobre essa malha, mantendo o UV original (`enable_original_uv`), em 2K com PBR.
3. **Material:** o mesmo padrão das armas v26, montado por `tools/mao_v28/montar.py`. A textura 0 é o normal, a 1 é a cor e a 2 é o ORM (R = AO assado, G = rugosidade, B = metal).
   O Leve usa só a cor, já com o AO pintado, para usar com Lambert.

Formato igual ao das armas: `<obj>_alto.glb` (imagens embutidas) e `<obj>_alto.glb.txt` (base64, imagens por uri `_alto_cor.jpg` normal,
`_alto_cor1.jpg` cor, `_alto_cor2.jpg` ORM, 1024 px); `<obj>_leve.glb(.txt)` + `<obj>_leve_cor.jpg` (512 px).

## Taco
- **Espaço:** o mesmo do grupo `bat` atual. O eixo do cabo é **+y**, a ponta grossa fica em cima e a origem é a mesma (o cone atual vai de y = −0,08 a 0,62).
  O taco novo vai de −0,080 a 0,622, com raio máximo de 0,037 (o atual chegava a 0,040 na ponta reta).
- **Zona das mãos (y de −0,066 a 0,13):** o raio é **idêntico** ao do cone atual, e a pegada foi calculada nesse cone. Conferido nos dois níveis: em y = −0,03 o raio é 0,0177 e em y = 0,062 é 0,0209.
- **Pomo:** fica em y de −0,080 a −0,072, com raio de 0,0195 (3 mm a mais que o cabo). Fica abaixo da mão esquerda, mas pode encostar no dedo mínimo: conferir no jogo.
- **Nós (vazios, filhos da raiz `taco`):** `mao_direita` (0; 0,062; 0), `mao_esquerda` (0; −0,03; 0) e `ponta` (0; 0,6218; 0). São os mesmos `p` de `maos.js` (pegada 0).
- **Triângulos:** Alto 9.600, Leve 2.408.
- **Aparência:** madeira clara com veios, fita preta gasta no cabo e manchas. Sem texto nem marca (conferi a textura inteira).
- **Antes e depois:** `docs/armas2/V28_TACO_ANTES_DEPOIS.jpg` (render com a luz da arma do jogo, de dia e de noite; não é dentro do jogo).

## Marreta
- **Espaço:** o mesmo do grupo `ham` atual. O cabo fica no eixo **+y** e vai de y = −0,10 a 0,668 (o fim fica dentro da cabeça).
  A cabeça mantém a medida do `BoxGeometry` atual: 0,075 × 0,075 × 0,19, com centro em y = 0,70 e o lado longo em z. As quinas são chanfradas e a ponta do cabo aparece em cima da cabeça.
- **Zona das mãos (y de −0,08 a 0,26):** o raio é **0,016**, idêntico ao cilindro atual. Daí até a cabeça o cabo engrossa até 0,020. A ponta de baixo tem um pequeno alargamento (raio 0,0186 em y de −0,10 a −0,087).
- **Nós:** `mao_direita` (0; 0,13; 0), `mao_esquerda` (0; 0; 0) e `cabeca` (0; 0,70; 0). São os mesmos `p` de `maos.js` (pegada 1).
- **Triângulos:** Alto 9.212, Leve 2.396.
- **Material:** cabo de madeira e cabeça de aço escuro, gasto e com ferrugem. O metal foi limitado a 0,55 e a cor da cabeça clareada em 1,3× para a luz sem reflexo do viewmodel.
  O Meshy desenhou uns rabiscos pequenos no cabo (u de 0 a 0,47, v de 0,58 a 0,76), e eles foram apagados.
- **Limite:** a cabeça continua escura. No Leve, as quinas chanfradas mostram listras esticadas da textura, visíveis de perto.
- **Antes e depois:** `docs/armas2/V28_MARRETA_ANTES_DEPOIS.jpg`.

## Itens de comer, beber e curar (lata, garrafa, maçã, bandagem)
Hoje esses itens são feitos dentro da malha das mãos em `maos.js`, com cores por vértice e cada um no seu osso `item_<nome>`.
Os arquivos daqui são malhas separadas, com **as mesmas medidas, a mesma origem (o ponto de pega, que é a origem do osso) e o mesmo eixo** dos itens de `maos.js`.
Para usar, prenda a malha ao osso `item_<nome>` e esconda o item antigo, ou mantenha o antigo no Leve.

| Arquivo | Medidas e eixo | Nós | Triângulos (Alto / Leve) |
|---|---|---|---|
| `lata_*` | cilindro com r 0,033 e y de −0,05 a 0,05, eixo y, centro na origem, com bordas de lata | `pega` (0,0,0), `tampa` (0; 0,05; 0) | 1.600 / 616 |
| `garrafa_*` | corpo com r 0,030 e y de −0,10 a 0,045, ombro, gargalo com r 0,013 e tampa com r 0,0145 até y 0,115, eixo y | `pega`, `tampa` (0; 0,115; 0) | 5.280 / 1.584 |
| `maca_*` | raio de cerca de 0,032, y de −0,029 a 0,030, com covinhas em cima e embaixo e cabinho até y 0,042 | `pega` | 4.448 / 1.500 |
| `bandagem_*` | rolo com r 0,028, comprimento 0,052 no **eixo x** (como em maos.js) e miolo de papelão com r 0,009 | `pega` | 1.920 / 616 |

- **Textura:** retextura do Meshy sobre a malha feita aqui, mantendo o UV, com o mesmo padrão de material do taco.
- **Lata:** o Meshy escreveu letras no rótulo (algo como "BROWN beans" e letras miúdas). A faixa inteira do rótulo (v de 0,225 a 0,765) foi **trocada** por um rótulo vermelho liso com grão e manchas. Não sobrou letra.
- **Garrafa:** é opaca (plástico azulado com nervuras), sem transparência, o que é mais barato no Redmi.
- **Bandagem:** parece um rolo de gaze branca e pode lembrar um rolo de papel.
- **Antes e depois:** `docs/armas2/V28_ITENS_ANTES_DEPOIS.jpg`. O "antes" é uma aproximação dos itens de `maos.js` (mesmas cores e medidas), não a malha exata das mãos.
- **Não fiz:** banana, dinamite e carregador, que não estavam no pedido.
