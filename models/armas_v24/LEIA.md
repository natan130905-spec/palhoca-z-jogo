# Texturas v24 das armas (mais realistas) — o que substitui o quê

Só **texturas de cor** novas. **Malha, escala, UV e encaixes não mudaram** (os `.glb` / `.glb.txt` continuam os de
`game/models/armas/`). A pegada das mãos continua valendo: `test/armas2/contato.mjs` → "tudo OK (59 casos)" (rodado em 2026-12-09).

## Troca (mesmo nome de arquivo, basta copiar por cima ou apontar a pasta)

| Arquivo novo (`armas_v24/`) | Substitui (`armas/`) | O que é | Tamanho |
|---|---|---|---|
| `<arma>_alto_cor1.jpg` | `<arma>_alto_cor1.jpg` | cor do nível Alto (PBR) | 1024 px, 114–185 KB |
| `<arma>_leve_cor.jpg` | `<arma>_leve_cor.jpg` | cor do nível Leve (Lambert) | 512 px, 30–53 KB |
| `<arma>_alto_rugosidade_meshy.jpg` | — (não existe hoje) | rugosidade do Meshy, **opcional**; o jogo hoje não usa | 512 px, ~20–28 KB |

Atenção ao nome confuso que já existe: no Alto, `<arma>_alto_cor.jpg` é o **mapa normal** (imagem 0 do GLB) e
`<arma>_alto_cor1.jpg` é a **cor** (imagem 1). Por isso o arquivo novo do Alto se chama `_cor1.jpg`. O normal **não** foi trocado.

Armas: pistola_9, pistola_compacta, revolver_38, pistola_45, submetralhadora, escopeta_bomba, escopeta_dupla, carabina,
fuzil_ferrolho, fuzil_precisao. Os acessórios (`acessorios_*`) não foram mexidos.

Peso: o Alto ficou maior que o atual (~78 KB → ~114–185 KB por arma) porque agora tem riscos, grão e manchas; o Leve passou de
~24–35 KB para ~30–53 KB. Se precisar baixar, regravar o JPEG com qualidade 70 tira ~30 %.

## Como foi feito

1. Meshy Retexture (2K, `enable_original_uv=true`) sobre o `_alto.glb` atual de cada arma; conferido que o UV devolvido é
   idêntico vértice a vértice (`tools/armas_v24/uvcheck.py`, erro 0 em todas).
2. A textura crua do Meshy errava material em lugares (peças pretas viraram laranja, manchas escuras na madeira, guarda-mão
   preto virou marrom) e escurecia tudo. Então a cor final = **cor/tom de cada peça do original** × **detalhe do Meshy**
   (riscos, borda gasta, grão de madeira, pontilhado, sujeira) + **pontos pequenos de ferrugem** só em metal
   (`tools/armas_v24/posproc.py`). Áreas grandes alaranjadas do Meshy são descartadas.
3. Leve: a textura Alta final foi reassentada no UV do Leve localmente (`tools/armas_v24/assentar.py`; sem Blender, que não
   está instalado). Validação: reassentar a cor Alta antiga no Leve reproduz a cor Leve antiga com erro mediano 1/255.
4. Nenhuma marca, logo, texto ou gravação (pedido nos prompts e conferido nos renders).

Antes/depois: `docs/armas2/ANTES_DEPOIS_V24_ARMAS.jpg` (Alto e Leve) e `docs/armas2/ANTES_DEPOIS_V24_PISTOLAS.jpg` (close).
Renders com three.js 0.170 em SwiftShader, luz neutra (não é a luz do jogo). Créditos: `docs/armas2/GERACOES_V24.md`.

## Limites
- Melhora é moderada: as armas continuam escuras e de forma simples; o ganho é desgaste/grão/sujeira, não forma nova.
- `fuzil_precisao`: o Meshy desenhou riscos grandes na coronha bege (parecem arranhões/rachaduras, não são texto).
- Não testado no jogo em si nem no Redmi (quem integra deve rodar as capturas de `test/armas2`).
