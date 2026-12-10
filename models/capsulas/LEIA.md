# Cápsulas 3D (v27)

Feitas aqui, sem IA e sem crédito, por revolução de um perfil com medidas reais (bpy). Script: `tools/capsulas_v27/capsulas.py`.
Para refazer: `<python com bpy> tools/capsulas_v27/capsulas.py game/models/capsulas`.

| Arquivo | Calibre | Comprimento × diâmetro | Triângulos | Materiais |
|---|---|---|---|---|
| `capsula_9mm.glb(.txt)` | 9 mm (pistola, submetralhadora, compacta) | 19,2 × 9,9 mm | 192 | latão |
| `capsula_45.glb(.txt)` | .45 | 22,8 × 12 mm | 192 | latão |
| `capsula_38.glb(.txt)` | .38 (revólver, com aro) | 29,3 × 11,2 mm | 144 | latão |
| `capsula_556.glb(.txt)` | 5.56 (carabina) | 44,7 × 9,5 mm, com ombro e pescoço | 180 | latão |
| `capsula_762.glb(.txt)` | 7.62×51 (ferrolho, precisão) | 51 × 11,9 mm, com ombro e pescoço | 180 | latão |
| `capsula_12.glb(.txt)` | 12 (deflagrado, boca aberta) | 66 × 22,4 mm | 192 | plástico vermelho + base de latão |

- **Eixo e origem:** igual ao `CylinderGeometry` girado de `game/js/capsulas.js`. O eixo é **+z** (boca em +z, base em −z), a origem fica no meio do comprimento e a unidade é o metro. Use escala 1, sem o `scale.set(raio, raio, comp)` de hoje.
- **Formato:** glb sem textura e sem UV, com normais suaves e quinas vivas (canaleta, aro, ombro). O `.glb.txt` é o mesmo glb em base64, como o das armas. São de 5 a 8 KB cada.
- **Materiais:** `latao` (cor 0,80/0,58/0,27, metálico 1, rugosidade 0,32) e `plastico` (0,55/0,07/0,05, rugosidade 0,55). No Leve basta trocar por Lambert com a mesma cor.
- O cartucho 12 tem 2 materiais, então são 2 chamadas de desenho por cartucho. Se pesar, use só a geometria com uma cor por vértice, ou o cilindro atual.

Antes e depois: `docs/armas2/V27_CAPSULAS.jpg` (render no Blender, não no jogo). Não foi testado dentro do jogo.
