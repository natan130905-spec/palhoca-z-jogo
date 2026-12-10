# Clarão de boca (v27)

Sprites **procedurais**, feitos aqui com `tools/clarao_v27/clarao.py` (numpy + PIL). Não usam IA nem crédito, e não há licença de terceiros.
Para refazer: `python3 tools/clarao_v27/clarao.py game/tex/clarao`. As sementes são fixas, então sai igual.

| Arquivo | Tamanho | Vista |
|---|---|---|
| `clarao_<tipo>_lado_a.png`, `_lado_b.png` | 256×128 | de lado: a boca do cano fica na borda **esquerda**, no meio da altura, e a chama vai para a direita |
| `clarao_<tipo>_frente_a.png`, `_frente_b.png` | 128×128 | de frente: o centro da imagem é o eixo do cano |

Os tipos são `pistola` (curto e largo, também serve para revólver e submetralhadora), `fuzil` (longo e fino, com 4 pontas de quebra-chamas na vista de frente; serve para carabina, ferrolho e precisão) e `escopeta` (largo, com faíscas).

**Formato:** PNG RGBA, cada arquivo entre 7 e 21 KB (148 KB os 12). O RGB já vem multiplicado pela intensidade sobre fundo preto, então serve direto para
`AdditiveBlending`, que é o modo usado hoje em `armas_jogo.js`. O alfa é a intensidade, para quem preferir mistura normal.

**Como encaixar (sugestão para o agente das mãos):**
- Os 2 planos de lado: use `PlaneGeometry(w, w/2)` com `translate(w/2, 0, 0)` (a boca na origem). Gire para a chama seguir −z.
- O plano de frente: um quadrado centrado.
- Sorteie `_a`/`_b` a cada tiro e gire o plano de frente ao acaso, como já é feito.
- `map` com `colorSpace = SRGBColorSpace`, `depthWrite: false` e cor branca no material: a textura já traz a cor.

Limite: não foi testado dentro do jogo. Só conferi a folha de imagens (`docs/armas2/V27_CLARAO.jpg`).
