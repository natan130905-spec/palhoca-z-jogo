# Sons reais das armas — origem e licença (maos-v25)

**Origem:** gravações reais de armas do [Freesound](https://freesound.org), **todas com licença CC0 1.0** (domínio público:
uso comercial, modificação e publicação em jogo na web permitidos, sem exigir crédito). A licença de cada som foi conferida na
página dele (link abaixo) em 2026-12-10. Baixadas as prévias HQ (Ogg), sem conta. Nada de Epidemic Sound, nada só para vídeo,
nada CC-BY-NC, nenhum som tirado de jogo. O crédito aos autores fica aqui por cortesia.

**Montagem** (`tools/armas2/sons_reais.py`, receitas no próprio script): recorte do disparo; camadas = corpo gravado + estalo
(primeiros 8 ms realçados acima de 1,5 kHz) + soco grave sintetizado curto (40–125 Hz) + clique mecânico gravado (pistolas, carabina,
submetralhadora); EQ +3 dB em ~220 Hz e ~3 kHz, passa-alta 35 Hz; compressão paralela forte; saturação leve (tanh); depois de 50 ms
a cauda volta a cair como na gravação e some com τ por arma. Mecânica: recortes com fade. Formato: Ogg Opus mono 48 kHz 64 kbit/s,
pico −1 dBFS medido depois de decodificar. Medidas de cada arquivo: `sons_reais.json`.

| Freesound | Título | Autor | Licença | Arquivos do jogo |
|---|---|---|---|---|
| [201672](https://freesound.org/people/Franki-01234/sounds/201672/) | MP5 submachine gun down the block.aif | Franki-01234 | CC0 1.0 | submetralhadora_2, submetralhadora_3 |
| [210102](https://freesound.org/people/GrayJoy/sounds/210102/) | Brass bullet shell casing drop onto concrete, multiple takes | GrayJoy | CC0 1.0 | capsula_concreto_1, capsula_concreto_2, capsula_concreto_3, capsula_concreto_4 |
| [240698](https://freesound.org/people/ajoyce86/sounds/240698/) | Revolver Cocking.wav | ajoyce86 | CC0 1.0 | cao_1, cao_2 |
| [267895](https://freesound.org/people/rammbostein/sounds/267895/) | Mosin Nagant Bolt (fast).wav | rammbostein | CC0 1.0 | ferrolho_abre_2, ferrolho_fecha_2 |
| [276600](https://freesound.org/people/insanity54/sounds/276600/) | body_hit.wav | insanity54 | CC0 1.0 | coronhada_3 |
| [371440](https://freesound.org/people/morganpurkis/sounds/371440/) | Single Pistol Gunshot 2.wav | morganpurkis | CC0 1.0 | pistola_9_2 |
| [390663](https://freesound.org/people/morganpurkis/sounds/390663/) | Submachine Gun.wav | morganpurkis | CC0 1.0 | submetralhadora_1 |
| [392229](https://freesound.org/people/morganpurkis/sounds/392229/) | Single Pistol Gunshot 3.3.wav | morganpurkis | CC0 1.0 | pistola_9_3 |
| [410551](https://freesound.org/people/straget/sounds/410551/) | Shotgun kaliber 20 compressed the spike by 12 dB wav | straget | CC0 1.0 | escopeta_bomba_3 |
| [427595](https://freesound.org/people/michorvath/sounds/427595/) | 20 gauge shotgun gunshot | michorvath | CC0 1.0 | escopeta_bomba_2, escopeta_dupla_1 |
| [427597](https://freesound.org/people/michorvath/sounds/427597/) | AR15 rifle shot from 50 yards away | michorvath | CC0 1.0 | carabina_2 |
| [460859](https://freesound.org/people/MPierluissi/sounds/460859/) | BLLTShel_30CAL BULLET DROP_MP.wav | MPierluissi | CC0 1.0 | capsula_fuzil_1, capsula_fuzil_2 |
| [501560](https://freesound.org/people/shelbyshark/sounds/501560/) | Single Action Revolver Cylinder Spinning.wav | shelbyshark | CC0 1.0 | tambor_girar |
| [508247](https://freesound.org/people/shelbyshark/sounds/508247/) | 9mmFiringEmptyChamber.wav | shelbyshark | CC0 1.0 | vazio_2 |
| [569309](https://freesound.org/people/Kobrakon47/sounds/569309/) | Saiga 12k Gunshot(12ga).mp3 | Kobrakon47 | CC0 1.0 | escopeta_bomba_1, escopeta_dupla_2 |
| [616757](https://freesound.org/people/oneshotofficial/sounds/616757/) | MP5A3 Reload | oneshotofficial | CC0 1.0 | ferrolho_fuzil_3, pente_fuzil_entra_3, pente_fuzil_sai_3 |
| [620929](https://freesound.org/people/Metrolynn/sounds/620929/) | empty shotgun shells/casings hitting ground bouncing | Metrolynn | CC0 1.0 | capsula_escopeta |
| [674568](https://freesound.org/people/serøutōnin--deprivəd/sounds/674568/) | 9mm Handgun Being Dry Fired | serøutōnin--deprivəd | CC0 1.0 | vazio_1 |
| [674569](https://freesound.org/people/serøutōnin--deprivəd/sounds/674569/) | Browning Hi-Power handgun being reloaded while empty. Full sequence | serøutōnin--deprivəd | CC0 1.0 | ferrolho_solta_3, pente_entra_2 |
| [677160](https://freesound.org/people/serøutōnin--deprivəd/sounds/677160/) | Uzi submachine gun being reloaded while empty. Full sequence | serøutōnin--deprivəd | CC0 1.0 | ferrolho_fuzil_2, pente_fuzil_entra_2, pente_fuzil_sai_2 |
| [683175](https://freesound.org/people/Shark_Anthony/sounds/683175/) | 357 Magnum Revolver Gunshot with Tail | Shark_Anthony | CC0 1.0 | revolver_38_2 |
| [683186](https://freesound.org/people/Shark_Anthony/sounds/683186/) | 357 Magnum Revolver Gunshot | Shark_Anthony | CC0 1.0 | revolver_38_1 |
| [693124](https://freesound.org/people/serøutōnin--deprivəd/sounds/693124/) | Makarov 9mm Handgun being reloaded while empty. Full sequence | serøutōnin--deprivəd | CC0 1.0 | ferrolho_solta_2, pente_entra_1, pente_sai_2 |
| [693125](https://freesound.org/people/serøutōnin--deprivəd/sounds/693125/) | 22lr Revolver ejecting bullets from cylinder | serøutōnin--deprivəd | CC0 1.0 | capsulas_tambor |
| [702662](https://freesound.org/people/areniporgen/sounds/702662/) | Remington 870 pull up and dry fire | areniporgen | CC0 1.0 | vazio_fuzil_2 |
| [710084](https://freesound.org/people/felix.blume/sounds/710084/) | Rifle gunshot, one shot | felix.blume | CC0 1.0 | fuzil_ferrolho_3, fuzil_precisao_2 |
| [719243](https://freesound.org/people/serøutōnin--deprivəd/sounds/719243/) | A small pistol's magazine being removed | serøutōnin--deprivəd | CC0 1.0 | pente_sai_1 |
| [725397](https://freesound.org/people/serøutōnin--deprivəd/sounds/725397/) | An M16 Rifle being reloaded while empty; full sequence | serøutōnin--deprivəd | CC0 1.0 | ferrolho_fuzil_1, pente_fuzil_entra_1, pente_fuzil_sai_1 |
| [725402](https://freesound.org/people/serøutōnin--deprivəd/sounds/725402/) | A rifle being dry fired once | serøutōnin--deprivəd | CC0 1.0 | vazio_fuzil_1 |
| [731942](https://freesound.org/people/DledeSOUND/sounds/731942/) | 9mm Pistol Gunshots | DledeSOUND | CC0 1.0 | pistola_compacta_2, pistola_compacta_3 |
| [755495](https://freesound.org/people/TotallyPhilip/sounds/755495/) | Remington 870 12 gauge shotgun pump racking cha chock | TotallyPhilip | CC0 1.0 | bomba_1, bomba_2 |
| [773737](https://freesound.org/people/qubodup/sounds/773737/) | Punch 1 | qubodup | CC0 1.0 | coronhada_1 |
| [773738](https://freesound.org/people/qubodup/sounds/773738/) | Punch 2 | qubodup | CC0 1.0 | coronhada_2 |
| [802673](https://freesound.org/people/Walking.With.Microphones/sounds/802673/) | Mauser 98k - bolt-action mechanism sound | Walking.With.Microphones | CC0 1.0 | ferrolho_abre_1, ferrolho_fecha_1 |
| [803497](https://freesound.org/people/mahecic/sounds/803497/) | Pocket Pistol gunshot 2 (Outside of room) | mahecic | CC0 1.0 | pistola_compacta_1 |
| [828786](https://freesound.org/people/areniporgen/sounds/828786/) | Glock 19X | areniporgen | CC0 1.0 | pistola_9_1 |
| [835199](https://freesound.org/people/C-V/sounds/835199/) | .45 Auto Gunshots | C-V | CC0 1.0 | pistola_45_1, pistola_45_2, pistola_45_3 |
| [835200](https://freesound.org/people/C-V/sounds/835200/) | Revolver Gunshots | C-V | CC0 1.0 | revolver_38_3, revolver_38_4 |
| [844181](https://freesound.org/people/qubodup/sounds/844181/) | R870 Pump 4 | qubodup | CC0 1.0 | bomba_3 |
| [854486](https://freesound.org/people/serøutōnin--deprivəd/sounds/854486/) | A small pistol's slide being released \\ bright sounding | serøutōnin--deprivəd | CC0 1.0 | ferrolho_solta_1 |
| [855652](https://freesound.org/people/serøutōnin--deprivəd/sounds/855652/) | A Glock handgun being shot 3x // punchy hollywood-esque sounding shots w/ airy forest reverb | serøutōnin--deprivəd | CC0 1.0 | pistola_9_4 |
| [855841](https://freesound.org/people/serøutōnin--deprivəd/sounds/855841/) | An AK-47 being shot // has distinctive metallic kalashnikov-esque report | serøutōnin--deprivəd | CC0 1.0 | fuzil_ferrolho_1 |
| [855842](https://freesound.org/people/serøutōnin--deprivəd/sounds/855842/) | An AK-47 being shot // has distinctive metallic kalashnikov-esque report // punchy sounding | serøutōnin--deprivəd | CC0 1.0 | fuzil_ferrolho_2 |
| [855843](https://freesound.org/people/serøutōnin--deprivəd/sounds/855843/) | An AK-47 being shot // has distinctive metallic kalashnikov-esque report // punchy sounding w/ distant trailing reverb | serøutōnin--deprivəd | CC0 1.0 | fuzil_precisao_1 |
| [881371](https://freesound.org/people/serøutōnin--deprivəd/sounds/881371/) | A .22LR Revolver being reloaded individually with bullets // cylinder shut at the end | serøutōnin--deprivəd | CC0 1.0 | bala_entra_1, bala_entra_2 |
| [881733](https://freesound.org/people/serøutōnin--deprivəd/sounds/881733/) | An M16 Assault Rifle being shot once with crackly tail // one take | serøutōnin--deprivəd | CC0 1.0 | carabina_1 |
| [882671](https://freesound.org/people/serøutōnin--deprivəd/sounds/882671/) | A SPAS 12 shotgun being loaded with 3 shells and cocked | serøutōnin--deprivəd | CC0 1.0 | cartucho_entra_1, cartucho_entra_2 |

Sons de IA que continuam (sem gravação real boa achada): tambor abrir/fechar, ferrolho preso aberto (trava), engasgo, destravar,
canos da dupla abrir/fechar, cápsula em piso/madeira — ver `game/sons/armas/LICENCAS.md`.
