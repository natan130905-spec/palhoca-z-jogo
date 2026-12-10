# Armas v26: forma nova (Meshy) com peças móveis, pontos e material v25

**Estado:** implementado, conferido por render fora do jogo. **Não foi integrado nem testado no jogo** (isso é com o agente das
mãos). A pegada das mãos (`test/armas2/contato.mjs`) foi calculada sobre a malha antiga e **precisa ser refeita** sobre esta.

## O que substitui o quê

| Arquivo v26 (esta pasta) | Substitui | Conteúdo |
|---|---|---|
| `<arma>_alto.glb` / `.glb.txt` | `armas_v25/<arma>_alto.glb(.txt)` | malha nova ~10 mil tri, peças separadas, pontos; material PBR (cor + normal + ORM) |
| `<arma>_alto_cor.jpg` | `armas_v25/<arma>_alto_cor.jpg` | **mapa normal** 1024 (o nome confuso é herdado: `_cor` = normal) |
| `<arma>_alto_cor1.jpg` | `armas_v25/<arma>_alto_cor1.jpg` | **cor** 1024 |
| `<arma>_alto_cor2.jpg` | `armas_v25/<arma>_alto_cor2.jpg` | **ORM** 1024 (R = oclusão, G = rugosidade, B = metal) |
| `<arma>_leve.glb` / `.glb.txt` | `armas/<arma>_leve.glb(.txt)` | malha reduzida (2 893–2 927 tri), mesmas peças e pontos, 1 cor |
| `<arma>_leve_cor.jpg` | `armas_v25/<arma>_leve_cor.jpg` | cor 512 com a sombra (AO, frestas) e o brilho de borda pintados (Lambert) |

Diferente do v25, o **Leve agora tem malha própria** (a do v25 era a malha antiga). Ler os dois níveis desta pasta.
Acessórios continuam em `armas/acessorios_*.glb`.

Pesos: Alto 0,82–1,02 MB por arma (`.glb` com imagens) ou 0,94–1,14 MB de `.glb.txt` + 3 JPG (o base64 da geometria pesa
~0,48 MB); Leve ~0,21 MB de `.glb.txt` + 42–58 KB de JPG. O Alto ficou ~2× o v25 em geometria (10 mil tri contra 1–2 mil); o Leve tem até 2,9 mil tri contra ~1 mil antes.

## Estrutura do glb (igual à das armas atuais)

- Cena → 1 nó raiz com o nome da arma (malha do **corpo**). `armas_modelos.js` pega o 1º filho da cena como raiz: continua valendo.
- Filhos da raiz:
  - **peças móveis** (nó com malha própria; a origem do nó é o **pivô**; a malha está em coordenadas relativas ao pivô):
    `ferrolho`, `gatilho`, `cao`, `tambor`, `telha`, `canos`, `pente_padrao`, `coronha_padrao`, `cano_padrao`.
  - **pontos** (vazios): novos `boca_cano`, `ejecao`, `mira`, `cabo_mao_dir`, `apoio_mao_esq` (e `carga` onde entra cartucho), e os
    **compatíveis** com o código atual: `boca`, `mao_direita`, `mao_esquerda` (= mesmos lugares), `pente`, `cano`, `coronha`,
    `trilho_baixo`, `trilho_lateral`. A **rotação** dos encaixes de acessório (`pente`, `trilho_*`) foi copiada do modelo antigo.
- Eixos (igual ao jogo): x = direita, y = cima, cano para −z, eixo do cano em x = 0, y = 0, `boca_cano` no z mínimo atual. Unidade: metro
  (as tabelas abaixo estão em cm). Comprimento, boca e eixo do cano iguais aos da arma atual; escala do Meshy ajustada a isso.
- `ESCONDE` continua funcionando: `pente_padrao`, `coronha_padrao` e `cano_padrao` têm esses nomes.
- Um material só por arma (Alto: PBR com `occlusionTexture` e `metallicRoughnessTexture` no mesmo ORM; Leve: só `baseColorTexture`).
  `montar({juntar:true})` continua dando 1 chamada de desenho para a arma.

## O que o agente das mãos precisa mudar (não fiz: é `game/js/*` e `test/*`)

1. **Carregar Alto e Leve desta pasta** (`_fonte()` de `armas_modelos.js`; hoje o Leve vem de `armas/`).
2. **Animação por nó:** hoje `armas_anim.js` acha as peças por predicado de triângulo (PARTES). Aqui cada peça é um nó com pivô;
   dá para animar o nó direto (com `juntar:false`) ou continuar juntando e usar as faixas de índice por peça (ver `userData.faixas`).
3. **Refazer a pegada e as poses** com `cabo_mao_dir` / `apoio_mao_esq` e rodar `test/armas2/contato.mjs` sobre esta malha.
4. `liberar()` já solta `aoMap`/`roughnessMap`/`metalnessMap` (maos-v24): ok. O envMap (`reflexo()`) vale igual.
5. Conferir os encaixes de acessório (`trilho_*`, `coronha`, `cano`, `pente`): posição vinda da forma nova (boca) ou do modelo antigo
   (trilhos, coronha); com a forma nova, o trilho de baixo e a coronha podem ficar alguns milímetros fora. Conferir no jogo.

## Limites conhecidos (não esconder)

- **Buracos nos cortes:** as peças foram cortadas da malha única do Meshy (não são sólidos fechados). Onde a peça sai do lugar
  (ferrolho recuando, pente saindo, canos abrindo) aparece uma abertura na malha do corpo; o interior não foi modelado.
- **Pente das pistolas:** só a parte de baixo (base e começo do pente) é peça; o resto fica dentro do cabo, que é sólido.
- **escopeta_dupla (v26b)**: agora é de **dois canos lado a lado** de verdade (refeita por imagem de referência). Ficou do comprimento
  da arma atual (42 cm), por isso os canos ficaram finos (largura total 2,6 cm contra 4,2 cm da atual). Não tem cão externo
  (é do tipo "sem cão"); a alavanca de abrir em cima fica no corpo. `canos` (canos + fuste de madeira + fita entre os canos) abre no pino da dobradiça. `boca_cano` fica no meio
  dos dois canos; cada cano está em x = ±0,65 cm (para o clarão/fumaça de cada tiro).
- **fuzil_ferrolho (v26b)**: agora tem cara de fuzil de ferrolho, com a **alavanca do ferrolho à direita** e visível (o modelo foi
  espelhado para a alavanca ficar à direita). `ferrolho` = alavanca + corpo do ferrolho + traseira (peças que o Meshy já separou).
- **fuzil_precisao (v26b)**: só o material mudou (mais claro: luminância média de dia 71 → 97; o v25 era 115 com a coronha bege clara).
- **escopeta_bomba**: o guarda-mato tem forma de alavanca. 11,75% da textura foi apagada (letreiro em relevo na telha), por isso
  a telha tem menos detalhe.
- **Letreiros apagados:** o Meshy pôs textos/logos (ex.: no ferrolho da pistola_9, na lateral da submetralhadora, numa placa da
  carabina, na escopeta_bomba). Foram apagados na cor, normal e rugosidade, e o relevo foi alisado na geometria onde era
  relevo (escopeta_bomba, submetralhadora). Na submetralhadora sobra uma sombra fraca, ilegível. As duas armas refeitas no v26b
  (dupla e ferrolho) vieram sem texto. Nenhum texto foi adicionado.
- **Leve:** a redução (Blender, "collapse") deixa poucas manchas pequenas onde o UV ficou esticado (ex.: 1 mancha escura no ferrolho e
  1 clara no cabo da pistola_9). Visíveis só de perto.
- A traseira do ferrolho da pistola_9 era uma placa redonda clara (metal polido do Meshy), visível na 1ª pessoa. **maos-v24:
  escurecida para 38%** na cor do Alto (`_alto_cor1.jpg`) e do Leve (`_leve_cor.jpg`) e nas mesmas imagens embutidas nos `.glb`
  (`tools/armas2/v26/placa.py` e `glb_troca_imagem.py`).
- Metal por peça (piso): pistolas 9 e compacta = ferrolho e gatilho de aço, armação de polímero; carabina/precisão = receptor
  meio-metal, coronha polímero, cano aço; revólver, .45, escopetas e ferrolho = todo o não-madeira é aço; submetralhadora = mapa do Meshy (quase tudo aço).
- Renders são fora do jogo (página própria com a luz do viewmodel, de dia e de noite, com envMap). Não medem o jogo no Redmi.

## Como foi feito (refazer)

Scripts em `tools/armas_v26/` (precisam dos glb do Meshy, que ficaram fora do repositório por peso; ids no registro
`docs/armas2/GERACOES_V24.md`):
`meshy_baixar.sh` → `alinhar.py` (escala/rotação/posição iguais à arma atual) → `pecas.py` + `pecas.json` (peças, pivôs, pontos,
caixas de relevo a alisar) → `texturas.py` (apaga letreiros, tira o laranja da madeira) → `tools/armas_v25/assar_ao.mjs` (AO)
→ `piso.py` + `material.py` (material v25 com piso de metal por peça) → `decimar.py` (bpy, Leve) → `montar.py` → renders com
`tools/armas_v25/render_jogo.mjs` → `folhas.py`.

**v26b** (escopeta_dupla e fuzil_ferrolho): imagem de referência gerada no Higgsfield (`gpt_image_2_6`, sem marca) → Meshy
**image-to-3D** `meshy-t2.5` (smart topology, textura 2K PBR) → mesmo fluxo. Em `pecas.json` as peças podem ser pegas por
`componentes` (partes soltas que o Meshy já separou) e `tirar` (caixas que ficam no corpo). fuzil_precisao: `material.py` com
alvo de brilho próprio (`ALVO_ARMA`).

Imagens: `docs/armas2/ANTES_DEPOIS_V26_DIA.jpg`, `ANTES_DEPOIS_V26_NOITE.jpg`, `ANTES_DEPOIS_V26_LEVE.jpg` (já com as 3 armas do
v26b), `ANTES_DEPOIS_V26B.jpg` (v25 × v26 × v26b das 3 armas refeitas), `V26B_REFERENCIAS.jpg` (referências do Higgsfield),
`V26_PECAS_CURTAS.jpg` / `V26_PECAS_LONGAS.jpg` (cada peça numa cor; dupla e ferrolho ali são os antigos — os novos estão em
`V26B_PECAS_DUPLA.png` e `V26B_PECAS_FERROLHO.png`).

## Peças, pivôs e pontos por arma

Pivô e pontos em cm, no espaço da arma (x direita, y cima, −z frente). "rot" = o vazio tem rotação (copiada do encaixe antigo).

### pistola_9

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `pistola_9` (corpo, raiz) | (0.0, 0.0, 0.0) | 8348 | 2420 | fixo (corpo) |
| `ferrolho` | (-0.0, 0.4, 1.4) | 1263 | 365 | desliza +z (recuo do ferrolho) ~2,5 cm |
| `gatilho` | (0.0, -3.2, -7.4) | 155 | 48 | gira em torno de x (~15°) |
| `pente_padrao` | (-0.0, -12.2, -0.9) | 234 | 66 | sai pelo eixo do poço do cabo (para baixo, inclinado como o cabo) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -18.8); `ejecao` (1.5, 0.4, -8.2); `mira` (0.0, 2.0, -0.2); `cabo_mao_dir` (0.0, -6.5, -1.0); `apoio_mao_esq` (-1.2, -7.0, -3.1); `trilho_baixo` (0.0, -2.8, -15.0) rot; `boca` (0.0, 0.0, -18.8); `mao_direita` (0.0, -6.5, -1.0); `mao_esquerda` (-1.2, -7.0, -3.1); `cano` (0.0, 0.0, -18.8); `pente` (-0.0, -12.2, -0.9) rot

### pistola_compacta

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `pistola_compacta` (corpo, raiz) | (0.0, 0.0, 0.0) | 5936 | 1659 | fixo (corpo) |
| `ferrolho` | (-0.0, 0.2, 0.5) | 3425 | 957 | desliza +z ~2 cm |
| `gatilho` | (0.0, -2.8, -7.3) | 306 | 85 | gira em x |
| `pente_padrao` | (0.0, -10.0, -0.8) | 707 | 197 | sai pelo poço do cabo |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -15.4); `ejecao` (1.4, 0.3, -7.2); `mira` (0.0, 1.5, -1.7); `cabo_mao_dir` (0.0, -6.0, -1.0); `apoio_mao_esq` (-1.2, -6.5, -2.8); `trilho_baixo` (0.0, -2.6, -13.0) rot; `boca` (0.0, 0.0, -15.4); `mao_direita` (0.0, -6.0, -1.0); `mao_esquerda` (-1.2, -6.5, -2.8); `cano` (0.0, 0.0, -15.4); `pente` (0.0, -10.0, -0.8) rot

### revolver_38

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `revolver_38` (corpo, raiz) | (0.0, 0.0, 0.0) | 7268 | 2137 | fixo (corpo) |
| `tambor` | (-0.0, -0.7, -3.8) | 2279 | 670 | gira em torno de z (60° por tiro); para recarga sai para a esquerda (-x) |
| `cao` | (0.0, -0.6, -0.9) | 168 | 49 | gira em x (armar ~35° para trás) |
| `gatilho` | (0.0, -3.0, -2.6) | 141 | 48 | gira em x |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -15.2); `ejecao` (1.6, -0.7, -3.6); `mira` (0.0, 1.3, -1.6); `cabo_mao_dir` (0.0, -4.8, 2.3); `apoio_mao_esq` (-1.2, -5.8, 1.0); `carga` (0.0, -0.7, -2.2); `boca` (0.0, 0.0, -15.2); `mao_direita` (0.0, -4.8, 2.3); `mao_esquerda` (-1.2, -5.8, 1.0); `cano` (0.0, 0.0, -15.2)

### pistola_45

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `pistola_45` (corpo, raiz) | (0.0, 0.0, 0.0) | 6156 | 1747 | fixo (corpo) |
| `cao` | (0.0, -0.8, -0.3) | 137 | 48 | gira em x (armado/batido) |
| `ferrolho` | (-0.0, 0.2, 2.0) | 3304 | 936 | desliza +z ~2,5 cm |
| `gatilho` | (0.0, -2.7, -7.0) | 205 | 58 | desliza +z ~0,3 cm (gatilho reto) |
| `pente_padrao` | (0.0, -10.2, -0.4) | 403 | 113 | sai pelo poço do cabo |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -21.4); `ejecao` (1.5, 0.2, -8.7); `mira` (0.0, 1.4, -2.4); `cabo_mao_dir` (0.0, -6.5, -1.5); `apoio_mao_esq` (-1.2, -7.0, -3.1); `trilho_baixo` (0.0, -2.9, -15.0) rot; `boca` (0.0, 0.0, -21.4); `mao_direita` (0.0, -6.5, -1.5); `mao_esquerda` (-1.2, -7.0, -3.1); `cano` (0.0, 0.0, -21.4); `pente` (0.0, -10.2, -0.5) rot

### submetralhadora

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `submetralhadora` (corpo, raiz) | (0.0, 0.0, 0.0) | 8247 | 2342 | fixo (corpo) |
| `pente_padrao` | (-0.1, -5.2, -1.3) | 369 | 104 | sai para baixo pelo poço |
| `gatilho` | (0.0, -5.0, 5.6) | 72 | 48 | gira em x |
| `coronha_padrao` | (0.0, 0.0, 19.5) | 1519 | 430 | fixa (some quando entra a coronha tática) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -34.5); `ejecao` (2.2, 1.0, -0.7); `mira` (0.0, 3.5, -1.0); `cabo_mao_dir` (0.0, -9.5, 12.5); `apoio_mao_esq` (0.0, -4.5, -16.0); `trilho_baixo` (0.0, -5.2, -20.0) rot; `trilho_lateral` (2.4, -1.5, -20.0) rot; `coronha` (0.0, 0.5, 19.5); `boca` (0.0, 0.0, -34.5); `mao_direita` (0.0, -9.5, 12.5); `mao_esquerda` (0.0, -4.5, -16.0); `cano` (0.0, 0.0, -34.5); `pente` (-0.1, -5.2, -1.3) rot

### escopeta_bomba

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `escopeta_bomba` (corpo, raiz) | (0.0, 0.0, 0.0) | 5645 | 1577 | fixo (corpo) |
| `telha` | (0.0, -2.9, -28.7) | 3025 | 845 | ação de bomba: desliza +z 6,5 cm e volta |
| `gatilho` | (0.0, -5.0, 2.4) | 196 | 53 | gira em x |
| `pente_padrao` | (0.0, -3.9, -59.7) | 476 | 133 | tampa do tubo (some com o extensor de tubo) |
| `coronha_padrao` | (0.0, -1.0, 13.0) | 1026 | 285 | fixa (some com a coronha tática) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -66.0); `ejecao` (2.0, 0.3, -9.7); `mira` (0.0, 1.8, -8.0); `cabo_mao_dir` (0.0, -6.5, 8.0); `apoio_mao_esq` (0.0, -4.6, -28.0); `coronha` (0.0, -1.0, 13.0); `pente` (0.0, -4.0, -59.5); `carga` (0.0, -3.8, -8.0); `boca` (0.0, 0.0, -66.0); `mao_direita` (0.0, -6.5, 8.0); `mao_esquerda` (0.0, -4.6, -28.0); `cano` (0.0, 0.0, -66.0); `trilho_lateral` (1.9, -1.2, -53.0) rot

### escopeta_dupla (v26b: refeita por imagem)

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `escopeta_dupla` (corpo, raiz) | (0.0, 0.0, 0.0) | 6825 | 2003 | fixo (corpo) |
| `canos` | (0.0, -1.8, -12.9) | 2680 | 785 | dobra (basculante): gira em torno de x no pino da dobradiça, boca desce ~35°, culatra sobe |
| `gatilho` | (0.0, -3.0, -6.3) | 372 | 108 | gira em x (~15°) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -36.0); `ejecao` (0.0, 0.0, -10.3); `mira` (0.0, 1.0, -11.0); `cabo_mao_dir` (0.0, -3.5, -2.5); `apoio_mao_esq` (0.0, -2.0, -19.0); `carga` (0.0, 0.0, -10.3); `boca` (0.0, 0.0, -36.0); `mao_direita` (0.0, -3.5, -2.5); `mao_esquerda` (0.0, -2.0, -19.0)

### carabina

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `carabina` (corpo, raiz) | (0.0, 0.0, 0.0) | 6758 | 1888 | fixo (corpo) |
| `pente_padrao` | (-0.0, -5.9, -4.9) | 248 | 68 | sai para baixo pelo poço (inclinado ~14°) |
| `gatilho` | (0.0, -5.0, 2.2) | 107 | 47 | gira em x |
| `coronha_padrao` | (0.0, 0.0, 12.0) | 2475 | 691 | fixa (some com a coronha tática) |
| `cano_padrao` | (0.0, 0.0, -36.5) | 782 | 217 | fixa (some com silenciador/quebra-chamas) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -52.4); `ejecao` (2.4, 0.8, -3.0); `mira` (0.0, 3.3, -2.0); `cabo_mao_dir` (0.0, -9.0, 9.5); `apoio_mao_esq` (0.0, -2.5, -22.0); `trilho_baixo` (0.0, -2.6, -26.0) rot; `trilho_lateral` (2.4, 0.5, -26.0) rot; `coronha` (0.0, 0.0, 12.0); `cano` (0.0, 0.0, -36.5); `boca` (0.0, 0.0, -52.4); `mao_direita` (0.0, -9.0, 9.5); `mao_esquerda` (0.0, -2.5, -22.0); `pente` (-0.0, -5.9, -4.9)

### fuzil_ferrolho (v26b: refeita por imagem)

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `fuzil_ferrolho` (corpo, raiz) | (0.0, 0.0, 0.0) | 8103 | 2415 | fixo (corpo) |
| `ferrolho` | (0.0, 1.0, 15.0) | 1504 | 448 | alavanca do lado direito: gira ~60° em torno de z (sobe), desliza +z ~8 cm, volta e baixa |
| `gatilho` | (0.0, -5.4, 14.5) | 118 | 48 | gira em x |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -66.0); `ejecao` (1.5, 1.4, 7.0); `mira` (0.0, 2.5, -20.0); `cabo_mao_dir` (0.0, -5.5, 20.5); `apoio_mao_esq` (0.0, -3.0, -15.0); `pente` (0.0, -3.2, 6.0); `carga` (0.0, 1.3, 7.0); `boca` (0.0, 0.0, -66.0); `mao_direita` (0.0, -5.5, 20.5); `mao_esquerda` (0.0, -3.0, -15.0); `cano` (0.0, 0.0, -66.0)

### fuzil_precisao

| Nó (malha) | Pivô (cm) | Tri Alto | Tri Leve | Movimento |
|---|---|---|---|---|
| `fuzil_precisao` (corpo, raiz) | (0.0, 0.0, 0.0) | 6765 | 1870 | fixo (corpo) |
| `pente_padrao` | (0.0, 0.1, -10.1) | 268 | 74 | sai para baixo pelo poço |
| `gatilho` | (0.0, -3.8, -1.0) | 44 | 44 | gira em x |
| `coronha_padrao` | (0.0, 0.0, 7.0) | 2398 | 662 | fixa (some com a coronha tática) |
| `cano_padrao` | (0.0, 0.0, -62.5) | 1006 | 277 | fixa (some com silenciador/quebra-chamas) |

Pontos (vazios, cm): `boca_cano` (0.0, 0.0, -75.5); `ejecao` (2.6, 1.0, -3.0); `mira` (0.0, 5.0, -3.0); `cabo_mao_dir` (0.0, -8.5, 6.0); `apoio_mao_esq` (0.0, -2.0, -30.0); `trilho_baixo` (0.0, -2.4, -36.0) rot; `trilho_lateral` (2.8, 1.5, -40.0) rot; `coronha` (0.0, 0.0, 7.0); `cano` (0.0, 0.0, -62.5); `boca` (0.0, 0.0, -75.5); `mao_direita` (0.0, -8.5, 6.0); `mao_esquerda` (0.0, -2.0, -30.0); `pente` (0.0, 0.1, -10.1)

