# Material v25 das armas ("sombra" assada + metal/rugosidade por peça) — o que substitui o quê

**Malha, nós, UV, escala e animação NÃO mudaram** (conferido: hash de todos os acessores + nós/malhas igual ao de
`game/models/armas/<arma>_alto.glb`, nas 10 armas, no `.glb` e no `.glb.txt`). A pegada das mãos continua valendo.
Só mudam as imagens e o material do Alto. Gerado por `tools/armas_v25/` (sem créditos pagos).

## Troca

| Arquivo novo (`armas_v25/`) | Substitui (`armas/`) | O que é | Tamanho |
|---|---|---|---|
| `<arma>_alto.glb` | `<arma>_alto.glb` | Alto com material novo (imagens embutidas) | 0,5–0,9 MB |
| `<arma>_alto.glb.txt` | `<arma>_alto.glb.txt` | o mesmo, formato do artifact (base64, imagens por uri) | ~120–200 KB |
| `<arma>_alto_cor.jpg` | `<arma>_alto_cor.jpg` | **mapa normal** reforçado (serrilhas, vincos) + relevo fino CC0 | 1024 px |
| `<arma>_alto_cor1.jpg` | `<arma>_alto_cor1.jpg` | **cor** (aço mais claro, bordas gastas, sujeira nas frestas, ferrugem pontual) | 1024 px |
| `<arma>_alto_cor2.jpg` | — (novo) | **ORM**: R = oclusão (AO), G = rugosidade, B = metal | 1024 px |
| `<arma>_leve_cor.jpg` | `<arma>_leve_cor.jpg` | cor do Leve com AO, frestas e brilho de borda **pintados** (Lambert não tem reflexo) | 512 px, 40–60 KB (hoje 24–35 KB) |

O `_leve.glb`/`.glb.txt` **não muda** (use o de `armas/`). Os nomes seguem o padrão do `glb_para_artifact.py`
(imagem 0 → `_cor.jpg`, 1 → `_cor1.jpg`, 2 → `_cor2.jpg`), então o carregador `txt:true` resolve o `_cor2.jpg` sozinho.

## O que muda no material (para o agente das mãos)

- Alto: o GLTFLoader já monta `aoMap`, `roughnessMap` e `metalnessMap` (a mesma textura ORM) com `metalness = roughness = 1`.
  No three r170 o `aoMap` usa o UV 0 — **não precisa de uv2**. Nada a mudar no carregamento.
- **`liberar()` em `armas_modelos.js` só descarta `map` e `normalMap`.** Inclua `aoMap`, `roughnessMap`, `metalnessMap`
  (é a mesma textura; descartar uma vez basta) — senão a ORM vaza a cada troca de arma.
- **Maior ganho visível: pôr um envMap na cena da arma (`vmScene`)**. Hoje ela não tem `environment`, então metal sem reflexo
  fica preto e chapado. Sugestão: PMREM pequeno de `RoomEnvironment` (ou do céu já usado na cena principal), criado uma vez,
  `vmScene.environment = ...` com `environmentIntensity` ~0,6 de dia e ~0,18 de noite (seguir o fator `dia`). Custa uma
  textura cúbica pequena e nenhuma luz a mais. Sem ele o v25 já fica bem mais legível que hoje; com ele, o aço lê como aço.
- Leve: continua `MeshLambertMaterial({map})`, só troca a imagem. Zero custo novo no Redmi.

## Medições (render com luz do viewmodel: hemisfério + sol × 0,55, ACES, exposição 0,86 dia / 1,14 noite)

Luminância média dos pixels da arma (0–255), pistola_9, vista de perto:

| | dia | noite |
|---|---|---|
| hoje (v23) | 10 (94 % quase preto) | 1 (100 %) |
| v25 sem envMap | 29 (22 %) | 4 (98 %) |
| v25 com envMap | 70 (6 %) | 28 (14 %) |

Imagens: `docs/armas2/ANTES_DEPOIS_V25_TODAS.jpg`, `docs/armas2/ANTES_DEPOIS_V25_PISTOLA9.jpg`, `docs/armas2/DIAGNOSTICO_V25.jpg`.

## Como refazer

```
NODE_PATH=$(npm root -g) node tools/armas_v25/assar_ao.mjs 1024 256 game/models/armas/<arma>_alto.glb ao.png   # AO no UV (navegador headless)
python3 tools/armas_v25/material.py <arma> game/models/armas game/models/armas_v24 <meshy_r> ao.png <saida> <tmp>
python3 tools/armas_v25/montar_glb.py game/models/armas/<arma>_alto.glb <arma> <saida>
python3 tools/armas_v24/assentar.py game/models/armas/<arma>_alto.glb <tmp>/<arma>_leve_fonte.jpg game/models/armas/<arma>_leve.glb 512 <saida>/<arma>_leve_cor.jpg
```
`<meshy_r>` = mapas metal/rugosidade do Retexture v24 (não versionados; ficam na pasta temporária da sessão).
Licenças: `LICENCAS.md` desta pasta.
