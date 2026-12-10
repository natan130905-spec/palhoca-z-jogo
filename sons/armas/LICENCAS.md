# Sons das armas — origem e licença

**Origem:** todos gerados por IA no Higgsfield, modelo **`mirelo_text_to_audio`** (Mirelo SFX, provedor FAL), em **2026-12-09**,
pela conta do responsável (plano pago), com autorização explícita de gasto (teto 20 créditos; gasto 12,28). Nenhum som de banco
de terceiros (o catálogo Epidemic Sound do Higgsfield **não** foi usado: a licença dele cobre só vídeo). Nenhuma voz ou música.
Uso em jogo: conforme os termos do Higgsfield para conteúdo gerado pelo usuário em plano pago (conferir os termos vigentes antes
de publicar comercialmente — o texto jurídico não foi verificado aqui).

**Montagem:** cada som final é uma montagem de 1 a 4 trechos gerados (disparo + camada de estalo agudo + camada de grave),
com recorte no ataque, fade, saturação leve, passa-alta 30 Hz e normalização: `tools/sons_armas/montar.py` +
`tools/sons_armas/receitas.json` (os brutos `gNN` = jobs abaixo; os MP3 brutos não foram versionados). Registro de todas as
gerações (inclusive descartadas) e créditos: `docs/armas2/GERACOES_V24.md`.

**Formato:** Ogg Opus, mono, 48 kHz, 64 kbit/s; pico −0,9 a −1,3 dBFS medido **depois** de decodificar (o Opus passa do pico do
WAV; o script corrige); ataque em ≤1 ms (sem silêncio no começo). 25 arquivos, 176 KB no total. `sons_armas.json` traz as medidas.
Ogg Opus toca no Chrome/Android (Redmi). No Safari só iOS 17+/macOS 14+ — para iPhone antigo, gerar .m4a/.mp3 a partir do mesmo script.

**Análise (sem ouvir):** colunas = duração (s), pico (dBFS), RMS (dBFS), início do ataque (ms), fração da energia dos primeiros
50 ms acima de 3 kHz (estalo) e abaixo de 200 Hz (grave). Voz/música: o espectro médio de cada arquivo não tem pico tonal entre
250 Hz e 4 kHz (a maior saliência fica na borda grave ~150–250 Hz, que é o corpo do tiro) — sem sinal de voz ou música. Os
espectrogramas de todos foram olhados: um disparo por arquivo (pistola_c e submetralhadora_b têm um reflexo curto logo depois).

| Arquivo | Uso sugerido | Dur. | Pico | RMS | Ataque ms | >3 kHz | <200 Hz | Brutos (job Higgsfield) |
|---|---|---|---|---|---|---|---|---|
| `carabina_a.ogg` | Carabina 5,56 (1) | 0.869 | -1.2 | -15.95 | 0.3 | 0.257 | 0.125 | g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`), g12 (`b36088a0-b793-4539-8826-87348421b796`), g28 (`88ef881b-bfb6-4aaf-908d-39943a0b8fcf`) |
| `carabina_b.ogg` | Carabina 5,56 (2) | 0.869 | -0.97 | -15.56 | 0.1 | 0.098 | 0.442 | g12 (`b36088a0-b793-4539-8826-87348421b796`), g14 (`813596ee-c85c-42fe-88aa-79bff31de6d5`), g28 (`88ef881b-bfb6-4aaf-908d-39943a0b8fcf`) |
| `cauda_rua_a.ogg` | Cauda de eco de rua (tocar junto, mais baixo, ao ar livre) | 1.007 | -1.3 | -27.41 | 0.2 | 0.491 | 0.028 | g00 (`9b5a2323-a19f-4007-85f8-bdb26ac2f5b6`) |
| `cauda_rua_b.ogg` | Cauda grave/rolante (fuzis, ao ar livre) | 0.836 | -1.07 | -19.74 | 0.2 | 0.037 | 0.667 | g12 (`b36088a0-b793-4539-8826-87348421b796`) |
| `escopeta_bomba_a.ogg` | Escopeta de bomba (1) | 0.998 | -1.1 | -15.15 | 0.4 | 0.282 | 0.016 | g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`), g27 (`15d8871f-3cc0-4555-b484-220e55fd92cc`) |
| `escopeta_bomba_acao.ogg` | Ação da bomba (ida e volta) | 0.949 | -0.94 | -23.05 | 1.0 | 0.403 | 0.008 | g18 (`37499964-8080-4d89-b04b-2e59b0c83500`) |
| `escopeta_bomba_b.ogg` | Escopeta de bomba (2) | 1.026 | -1.11 | -13.13 | 0.1 | 0.187 | 0.039 | g14 (`813596ee-c85c-42fe-88aa-79bff31de6d5`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`) |
| `escopeta_bomba_c.ogg` | Escopeta de bomba (3) | 1.02 | -1.06 | -14.65 | 0.0 | 0.119 | 0.267 | g07 (`6f32608a-955f-4e2b-91ab-25d906165bc1`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `escopeta_dupla.ogg` | Escopeta dupla | 1.132 | -1.29 | -16.97 | 0.4 | 0.187 | 0.079 | g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g27 (`15d8871f-3cc0-4555-b484-220e55fd92cc`) |
| `ferrolho.ogg` | Ciclo do ferrolho | 1.118 | -1.09 | -29.2 | 0.6 | 0.534 | 0.002 | g19 (`0a95b362-3ce5-4880-96aa-ed1296c642f0`) |
| `fuzil_ferrolho.ogg` | Fuzil de ferrolho 7,62 | 1.102 | -1.16 | -16.43 | 0.1 | 0.16 | 0.168 | g12 (`b36088a0-b793-4539-8826-87348421b796`), g14 (`813596ee-c85c-42fe-88aa-79bff31de6d5`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g28 (`88ef881b-bfb6-4aaf-908d-39943a0b8fcf`) |
| `fuzil_precisao.ogg` | Fuzil de precisão 7,62 | 0.993 | -1.04 | -16.14 | 0.2 | 0.204 | 0.144 | g07 (`6f32608a-955f-4e2b-91ab-25d906165bc1`), g12 (`b36088a0-b793-4539-8826-87348421b796`), g28 (`88ef881b-bfb6-4aaf-908d-39943a0b8fcf`) |
| `gatilho_vazio.ogg` | Clique de gatilho vazio | 0.284 | -1.11 | -28.18 | 0.9 | 0.749 | 0.0 | g17 (`0cc5f78d-7de1-4518-8c29-33b05e1fa283`) |
| `gatilho_vazio_b.ogg` | Clique de gatilho vazio (2) | 0.197 | -1.23 | -27.67 | 0.7 | 0.865 | 0.0 | g30 (`8acd6ac8-882b-48d2-8570-2e165584f1f5`) |
| `pistola_45.ogg` | Pistola .45 | 0.45 | -0.91 | -19.83 | 0.2 | 0.018 | 0.577 | g14 (`813596ee-c85c-42fe-88aa-79bff31de6d5`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `pistola_a.ogg` | Pistola 9 mm (variação 1) | 0.415 | -1.27 | -18.0 | 0.6 | 0.074 | 0.143 | g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `pistola_b.ogg` | Pistola 9 mm (variação 2) | 0.757 | -1.04 | -16.06 | 0.2 | 0.009 | 0.359 | g14 (`813596ee-c85c-42fe-88aa-79bff31de6d5`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `pistola_c.ogg` | Pistola 9 mm (variação 3) | 0.351 | -1.16 | -20.24 | 0.2 | 0.275 | 0.211 | g07 (`6f32608a-955f-4e2b-91ab-25d906165bc1`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `pistola_compacta.ogg` | Pistola compacta | 0.379 | -1.17 | -18.52 | 0.8 | 0.082 | 0.134 | g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `pistola_d.ogg` | Pistola 9 mm (variação 4, com reflexos de rua) | 0.859 | -1.2 | -19.78 | 0.8 | 0.22 | 0.527 | g00 (`9b5a2323-a19f-4007-85f8-bdb26ac2f5b6`), g02 (`ac6b487b-6d06-42cc-9c32-34603d053834`) |
| `revolver_38_a.ogg` | Revólver .38 (1) | 0.899 | -1.11 | -17.62 | 0.4 | 0.226 | 0.416 | g00 (`9b5a2323-a19f-4007-85f8-bdb26ac2f5b6`), g13 (`edeff84c-e548-4431-bd0b-02842983301e`), g15 (`6fc7bc7b-ba8f-474e-86b2-b2120062b230`) |
| `revolver_38_b.ogg` | Revólver .38 (2) | 0.433 | -1.05 | -20.51 | 0.5 | 0.268 | 0.33 | g01 (`d6ca022d-51ec-4abc-b758-ec3b864c789b`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `submetralhadora_a.ogg` | Submetralhadora (1, curto p/ rajada) | 0.304 | -0.9 | -17.91 | 0.6 | 0.205 | 0.083 | g01 (`d6ca022d-51ec-4abc-b758-ec3b864c789b`), g23 (`b87431b1-5688-4941-8577-72f1d687ecf7`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `submetralhadora_b.ogg` | Submetralhadora (2) | 0.313 | -1.23 | -17.9 | 0.4 | 0.325 | 0.233 | g01 (`d6ca022d-51ec-4abc-b758-ec3b864c789b`), g25 (`96d27f9c-bbb2-48c0-9886-27e680a8454f`) |
| `troca_pente.ogg` | Troca de pente (pistola; provisório p/ as outras) | 1.134 | -0.99 | -33.0 | 0.9 | 0.373 | 0.261 | g24 (`707449c0-b52b-414e-a0ef-47593a331fc1`) |

Sugestão de uso (para quem integra): sortear entre as variações `_a/_b/_c` da mesma arma e variar a altura ±4 %; ao ar livre,
tocar `cauda_rua_a` (pistolas/revólver/submetralhadora) ou `cauda_rua_b` (fuzis/escopetas) junto, uns 8–10 dB abaixo.
**v26b (2026-12-10), mesmo modelo `mirelo_text_to_audio`, 6 gerações de 3 s (4,5 créditos):**

| Arquivo | Uso sugerido | Dur. | Pico | RMS | Ataque ms | >3 kHz | <200 Hz | Brutos (job Higgsfield) |
|---|---|---|---|---|---|---|---|---|
| `troca_pente_fuzil_a.ogg` | Troca de pente de fuzil/carabina (sequência inteira: sai, entra e trava) | 2.493 | -1.08 | -25.78 | 0.9 | 0.626 | 0.018 | h01 (`f1f1b8ab-4f66-4b19-8765-3896d732ddec`) |
| `troca_pente_fuzil_b.ogg` | Troca de pente de fuzil, mais curta (sai, cliques, trava) | 1.733 | -1.28 | -24.46 | 0.9 | 0.613 | 0.02 | h01, h02 (`918567e3-54af-49a9-bd68-6dfb28ea2d54`) |
| `cauda_rua_limpa_a.ogg` | Cauda de eco de rua **sem o estampido** (ao ar livre, junto com o tiro) | 1.945 | -0.94 | -14.97 | 0.8 | 0.001 | 0.7 | h04 (`6a4b4876-1445-46a5-b66b-6403397f1b7a`) |
| `cauda_rua_limpa_b.ogg` | Cauda de eco de rua, mais grave (fuzis/escopetas) | 1.76 | -1.07 | -17.0 | 0.7 | 0.007 | 0.833 | h05 (`25f5898e-9888-4153-b58a-801b836c97b5`) |

As caudas "limpas" não têm estalo: quase nenhuma energia acima de 3 kHz no começo, e o pico chega devagar (~130 ms). É só o
rolar grave do eco, que cai até o silêncio. Use as caudas uns 8–12 dB abaixo do tiro, começando junto com ele ou até 30 ms depois.
Receita: `tools/sons_armas/receitas_v26b.json`. Os brutos h00 (`c018fd6b-3049-4926-a87d-38fe288b779b`, começa com um baque forte)
e h03 (`76334a12-42b7-4206-abe4-011176fa62e6`, ronco contínuo, sem queda) foram descartados, e h02 entrou só com os cliques.
A sequência das trocas de pente foi lida no espectrograma (sem ouvir): um deslizar metálico, depois cliques secos, sem tiro, voz ou música.

**v27 (2026-12-10), mesmo modelo `mirelo_text_to_audio`, 16 gerações (11 de 3 s e 5 de 2 s; 11,0 créditos: 8,0 conferidos no saldo + 3,0 estimados). Sons das mecânicas novas:**

| Arquivo | Uso sugerido | Dur. | Pico | RMS | Ataque ms | >3 kHz | <200 Hz | Brutos (job Higgsfield) |
|---|---|---|---|---|---|---|---|---|
| `capsula_asfalto_a.ogg` | Cápsula de latão (9 mm/.38/5.56) caindo no asfalto (1) | 0.44 | -1.25 | -28.39 | 0.8 | 0.782 | 0.0 | v27_s12 (`3bb953b7-3674-4187-8608-dfdf425e44c3`) |
| `capsula_asfalto_b.ogg` | Cápsula de latão no asfalto (2, com quique) | 0.593 | -1.17 | -28.84 | 1.0 | 0.581 | 0.041 | v27_s12 (`3bb953b7-3674-4187-8608-dfdf425e44c3`) |
| `capsula_asfalto_c.ogg` | Cápsula de latão no asfalto (3, curta) | 0.351 | -1.15 | -25.46 | 1.0 | 0.291 | 0.001 | v27_s00 (`eeeb8d1f-90e5-4128-afb4-8113291f8a62`) |
| `capsula_piso_a.ogg` | Cápsula de latão em piso/cerâmica/concreto (1) | 0.314 | -1.07 | -19.12 | 1.0 | 0.426 | 0.001 | v27_s01 (`a6c166de-9445-4c5f-bb83-12cb83decb58`) |
| `capsula_piso_b.ogg` | Cápsula de latão em piso (2) | 0.331 | -1.09 | -25.28 | 0.9 | 0.659 | 0.0 | v27_s01 (`a6c166de-9445-4c5f-bb83-12cb83decb58`) |
| `capsula_piso_c.ogg` | Cápsula de latão em piso (3) | 0.26 | -0.97 | -22.46 | 0.9 | 0.705 | 0.003 | v27_s01 (`a6c166de-9445-4c5f-bb83-12cb83decb58`) |
| `capsula_madeira_a.ogg` | Cápsula de latão em madeira (1) | 0.3 | -1.28 | -20.18 | 0.7 | 0.004 | 0.137 | v27_s13 (`57db5ae7-0ce7-427d-9e2e-d7bd357b41de`) |
| `capsula_madeira_b.ogg` | Cápsula de latão em madeira (2) | 0.218 | -0.99 | -21.12 | 0.7 | 0.022 | 0.11 | v27_s13 (`57db5ae7-0ce7-427d-9e2e-d7bd357b41de`) |
| `capsula_madeira_c.ogg` | Cápsula de latão em madeira (3) | 0.373 | -1.17 | -19.72 | 1.0 | 0.001 | 0.277 | v27_s13 (`57db5ae7-0ce7-427d-9e2e-d7bd357b41de`) |
| `capsula_escopeta_asfalto_a.ogg` | Cartucho de escopeta no asfalto (1, mais grave) | 0.614 | -1.07 | -25.13 | 0.8 | 0.521 | 0.058 | v27_s03 (`60c9f0ba-c61a-4ff4-9511-eaf0343fbefb`) |
| `capsula_escopeta_asfalto_b.ogg` | Cartucho de escopeta no asfalto (2) | 0.327 | -1.18 | -23.43 | 0.9 | 0.449 | 0.329 | v27_s03 (`60c9f0ba-c61a-4ff4-9511-eaf0343fbefb`) |
| `capsula_escopeta_madeira_a.ogg` | Cartucho de escopeta em madeira/piso (1) | 0.311 | -0.96 | -23.11 | 0.8 | 0.009 | 0.011 | v27_s04 (`2d138cda-11a5-4874-9e46-293e9536ec9b`) |
| `capsula_escopeta_madeira_b.ogg` | Cartucho de escopeta em madeira/piso (2) | 0.406 | -0.97 | -23.39 | 0.9 | 0.0 | 0.154 | v27_s04 (`2d138cda-11a5-4874-9e46-293e9536ec9b`) |
| `tambor_girar.ogg` | Tambor do revólver girando (catraca; fundo com chiado baixo) | 0.485 | -1.14 | -31.63 | 0.8 | 0.811 | 0.005 | v27_s05 (`0ad43da3-6458-448a-83ad-dc81000984c1`) |
| `tambor_abrir.ogg` | Tambor do revólver abrindo | 0.268 | -1.19 | -20.64 | 0.9 | 0.383 | 0.0 | v27_s06 (`3e4afc35-878d-4517-8235-f342c6b3d420`) |
| `tambor_fechar.ogg` | Tambor do revólver fechando | 0.354 | -0.94 | -22.45 | 0.8 | 0.188 | 0.003 | v27_s06 (`3e4afc35-878d-4517-8235-f342c6b3d420`) |
| `cao_armar_a.ogg` | Cão do revólver sendo armado (1) | 0.273 | -1.23 | -31.22 | 0.9 | 0.989 | 0.0 | v27_s07 (`3211319c-c169-4370-b672-475c97c932e9`) |
| `cao_armar_b.ogg` | Cão sendo armado (2) | 0.288 | -1.3 | -31.83 | 0.8 | 0.989 | 0.004 | v27_s07 (`3211319c-c169-4370-b672-475c97c932e9`) |
| `ferrolho_trava_aberto.ogg` | Ferrolho/corrediça travando aberta no fim do pente (chiado curto, menos “clique”) | 0.19 | -1.01 | -24.25 | 0.4 | 0.972 | 0.0 | v27_s08 (`fb9d2955-a350-4377-b2b2-c2242aaebbf7`) |
| `ferrolho_trava_aberto_b.ogg` | Ferrolho travando aberto (2, com dois toques) | 0.333 | -1.29 | -27.34 | 1.0 | 0.766 | 0.0 | v27_s08 (`fb9d2955-a350-4377-b2b2-c2242aaebbf7`) |
| `engasgo_clique.ogg` | Engasgo: clique seco do gatilho sem disparo | 0.221 | -1.24 | -27.24 | 0.9 | 0.901 | 0.001 | v27_s09 (`a611e419-52d4-4379-adb0-369488346529`) |
| `destravar.ogg` | Destravar: tapa no pente + puxar e soltar o ferrolho | 0.789 | -1.13 | -32.02 | 0.5 | 0.458 | 0.029 | v27_s09 (`a611e419-52d4-4379-adb0-369488346529`) |
| `dupla_abrir.ogg` | Escopeta dupla: canos abrindo (basculando) | 0.678 | -1.12 | -26.4 | 0.8 | 0.257 | 0.016 | v27_s10 (`d7b7de4e-c233-45f1-a050-0e2eadc1a7c0`) |
| `dupla_fechar.ogg` | Escopeta dupla: canos fechando (trava) | 0.439 | -1.0 | -24.84 | 1.0 | 0.431 | 0.001 | v27_s15 (`ce399b6a-54f7-49a5-a6a0-0dcd4014e48c`) |
| `alavanca_ferrolho.ogg` | Fuzil de ferrolho: alavanca sobe, recua, avança e desce (ciclo inteiro) | 0.739 | -1.23 | -33.56 | 0.7 | 0.825 | 0.023 | v27_s11 (`0d4e934d-f248-437b-8ce0-9acba9699f32`) |

Receita: `tools/sons_armas/receitas_v27.json`. Todos Ogg Opus mono 48 kHz, 64 kbit/s, pico entre −1,3 e −0,9 dBFS, ataque em menos de 1,1 ms.
Descartados: v27_s02 (cápsula em madeira, baixo demais, só 2 batidas no chiado), v27_s14 (tambor girando: só chiado, sem cliques).
Do v27_s00 (asfalto) só entrou a batida aguda em 1,05 s; as outras eram baques graves, não de cápsula.
Sugestão: cápsula toca 0,3–0,6 s depois do tiro, sortear entre `_a/_b/_c` da superfície, altura ±6 %, volume 12–18 dB abaixo do tiro.
Cápsulas de 5.56/7.62 podem usar as mesmas de latão com altura −8 %.
