// Palhoça Z — inicialização, ciclo dia/noite, loop principal e qualidade adaptativa.
import { RUIDO } from './zumbi_sentidos.js'; // zumbis-v1
import * as THREE from 'three';
import RAPIER from 'rapier';
import { World } from './world.js';
import { Zombies } from './zombies.js';
import { Player, WEAPONS } from './player.js';
import { Input, HUD } from './ui.js';
import { FX } from './fx.js';
import { Audio } from './audio.js';
import { SkySystem } from './sky.js';
import { buildRoads } from './roads.js';
import { makeMaterials, TEX_FILES } from './materials.js';
import { Diag } from './diag.js';
import { GameClock } from './clock.js';
import { Interact } from './interact.js';
import { InventoryUI } from './invui.js';
import { BuildMode } from './build.js';
import { installAtmos, atmosUpdate, atmosQuadro, ATM } from './atmos.js';
import { Vento } from './vento.js';
import { BR_FILES, HOUSE_GLOW } from './houses.js';
import { Marcos, prefetchMarcos } from './marcos.js';
import { Praca } from './praca.js';
import { carregarCidade } from './cidade_p1.js';
import { Apocalipse, modoApocalipse, baixarCarcacas } from './apocalipse.js';
import { baixarItens } from './pickups.js'; // streaming-v1 // apocalipse-v1: cidade abandonada (camada de decoração; ?apoc=0 desliga)
import { carregarModelosP2 } from './kit_moveis.js';
import { qualidade, adaptJanela, periodoTela } from './qualidade.js';
import { AjusteVisual } from './ajuste.js';
import { DiretorArte } from './diretor.js';
import { Visao } from './visao.js';
import { PisoVisual } from './piso.js';
import { Maos } from './maos.js';
import { ArmaFogo } from './armas_jogo.js';
import { ObjetosMao } from './objetos_mao.js'; // maos-v24: taco, marreta e itens de mão v28
import { IDS_ACESSORIOS } from './acessorios.js';
import { MapaCelular } from './mapa_celular.js'; // mapa-v1: item Celular (app Mapa)
import { Historia, preBaixarHistoria } from './historia/historia.js'; // historia-v1: abertura, rádio/missões, base, zumbis com nome
import { Sobrevivencia } from './sobrevivencia/sobrev.js'; // sobrevivencia-v1: revistar móveis, cozinhar, vômito, base
import { Veiculos } from './veiculos.js'; // veiculos-v1: carros dirigíveis
const moonLuz = (el) => Math.max(0, Math.min(1, -el * 3)); // lua alta: um pouco de luz para os zumbis

import { Mina } from './mineracao/terreno.js'; import { Ferramentas } from './mineracao/ferramentas.js'; // mineracao-v1: cavar o chão (pá/picareta)
import { registrarPecasMin } from './mineracao/receitas_min.js'; import { SonsInv, ligarInventario } from './mineracao/sons_inv.js'; import { Fabricacao } from './mineracao/fabricacao.js'; // mineracao-v1

const $ = (id) => document.getElementById(id);
// armas-v2: munição de outros calibres nas caixas de madeira: [item, mínimo] (sorteia mínimo..2×mínimo−1)
const CAIXA_MUNICAO = [['municao_38', 6], ['municao_45', 5], ['cartucho_12', 4], ['municao_556', 8], ['municao_762', 4], ['municao_9mm_pf', 6], ['municao_9mm_exp', 6], ['cartucho_12_balote', 3]];
const mobile = matchMedia('(pointer: coarse)').matches || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
if (mobile) document.body.classList.add('mobile');
$(mobile ? 'helpDesk' : 'helpMob').hidden = true;

// Etapa 7 · L0: chaves de teste da página de medição (test/etapa7/medir.html), lidas do endereço (?pz7={json}). Sem ?pz7= nada muda.
// window.pz7.lotes.<lote> = liga/desliga de cada lote (os lotes da Etapa 7 leem daqui); sombraLeve = protótipo de sombra do Leve
// (mapa único N², ±20 m; nasce na abertura, por isso vem no endereço e a página recarrega o jogo para trocar).
window.pz7 = (() => { let o = {}; try { const q = new URLSearchParams(location.search).get('pz7'); if (q) o = JSON.parse(q) || {}; } catch (e) {} o.lotes = o.lotes || {}; return o; })();
let level = mobile ? 0 : 1;
try { const s = localStorage.getItem('pz_quality'); if (s !== null) level = +s; } catch (e) {}
$('quality').value = String(level);
const loadTxt = (t) => $('loadTxt').textContent = t;

// grafico-pausa: a qualidade nasce com o jogo (materiais Lambert × PBR, sombras, LOD, limites de peças, modelos e antialias do
// contexto WebGL são criados no construtor do Game). Trocar no menu de pausa = salvar (save existente: relógio + inventário),
// guardar o ponto de retorno (posição, mira, vida, fome, fôlego, arma, lanterna, abates), mostrar "Aplicando gráfico…" e recarregar a
// página; ao voltar, o jogo começa sozinho na qualidade nova e no mesmo ponto. O registro vale 10 min e é apagado ao ser lido.
const RET_KEY = 'pz_retorno_v1';
let txtCarga = ''; // linha de status do menu depois de carregar (volta quando o aviso de troca de gráficos some)
function avisoGrafico(on) {
  let a = $('avisoGrafico');
  if (!a && on) {
    a = document.createElement('div'); a.id = 'avisoGrafico'; a.setAttribute('role', 'status');
    a.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:rgba(8,10,12,.92);color:#f2f2f2;font:600 20px system-ui,sans-serif;letter-spacing:.04em';
    a.textContent = 'Aplicando gráfico…'; document.body.appendChild(a);
  }
  if (a) a.hidden = !on;
}
// v35: "Novo jogo" — apaga o progresso (relógio, mochila, mundo, baús, base, carros, história, celular) e recomeça com a abertura.
// O botão marca no sessionStorage e recarrega; a limpeza roda aqui, antes de qualquer coisa ler o save. Preferências (gráficos,
// mira, campo de visão, rádio do YouTube, recorde) continuam.
const SAVES_JOGO = ['pz_clock_v1', 'pz_inv_v1', 'pz_historia_v1', 'pz_marcadores_v1', 'pz_celular_dado_v1', 'pz_celular_app_v1', RET_KEY];
try { if (sessionStorage.getItem('pz_novo') === '1') { sessionStorage.removeItem('pz_novo'); for (const k of SAVES_JOGO) localStorage.removeItem(k); } } catch (e) {}
const temSave = () => { try { return SAVES_JOGO.slice(0, 3).some(k => localStorage.getItem(k) !== null); } catch (e) { return false; } };
let retorno = null;
try {
  const s = JSON.parse(localStorage.getItem(RET_KEY) || 'null'); localStorage.removeItem(RET_KEY);
  if (s && s.v === 1 && Date.now() - s.savedAt < 600000 && s.savedAt <= Date.now() && [0, 1, 2].includes(s.q)) retorno = s;
} catch (e) {}
if (retorno) { level = retorno.q; $('quality').value = String(level); avisoGrafico(true); }

function loadImage(url) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
}

// streaming-v1: barra de progresso da tela inicial (arquivos prontos / total conhecido)
const barra = { n: 0, tot: 0 };
function barraPoe(n, tot) { const b = $('loadBar'); if (!b) return; b.hidden = false; b.firstElementChild.style.width = Math.min(100, tot ? n / tot * 100 : 0).toFixed(1) + '%'; }
const conta = (p) => p.finally(() => barraPoe(++barra.n, barra.tot));
async function boot() {
  try {
    loadTxt('Carregando física…');
    barra.tot = 9 + TEX_FILES(2).length + BR_FILES.length; barraPoe(0, barra.tot); // total previsto (física, mapa, chão, minimapa, texturas, kit, 3 json, natureza ×2)
    const [_, map, img] = await Promise.all([
      conta(RAPIER.init()),
      conta(fetch('data/map.json').then(r => r.json()).then(m => (loadTxt('Mapa de Palhoça carregado…'), m))),
      conta(loadImage('data/ground.jpg')),
    ]);
    // minimapa: mapa desenhado (tools/build_map_v2.py); sem ele, usa o chão
    const mini = await conta(loadImage('data/minimap.jpg')).catch(() => img);
    loadTxt('Carregando texturas…');
    const names = TEX_FILES(2), tex = {};
    await Promise.all(names.map(n => conta(loadImage('tex/' + n + '.jpg')).then(i => tex[n] = i)));
    // kit brasileiro das casas (Etapa 4): vira o atlas das casas; se faltar algum, o atlas usa cor chapada
    await Promise.all(BR_FILES.map(n => conta(loadImage('tex/br/' + n + '.webp')).then(i => tex[n] = i, () => console.warn('textura do kit faltando', n))));
    let landmarks = null;
    try { landmarks = await conta(fetch('data/landmarks.json')).then(r => r.json()); } catch (e) { console.warn('landmarks.json indisponível', e); }
    let praca = null; // Etapa 6: disposição da Praça 7 de Setembro (tools/etapa6/praca_layout.py); sem ela, a praça fica só com o chão
    try { praca = await conta(fetch('data/praca.json')).then(r => r.json()); } catch (e) { console.warn('praca.json indisponível', e); }
    let fratura = null; // Cidade parte 3: fratura pré-calculada das paredes (tools/cidade/fratura.mjs); sem ela, a parede racha em quadrados
    try { fratura = await conta(fetch('data/fratura.json')).then(r => r.json()); } catch (e) { console.warn('fratura.json indisponível', e); }
    let natureza = null, naturezaChao = null; // Vegetação (2026-12-07): matas, rios e chão do capim (tools/vegetacao/natureza.py); sem eles, só as árvores do mapa
    try { [natureza, naturezaChao] = await Promise.all([conta(fetch('data/natureza.json')).then(r => r.json()), conta(loadImage('data/natureza_chao.png'))]); } catch (e) { console.warn('natureza indisponível', e); }
    window.__pz = { map, img, mini, tex, landmarks, praca, fratura, natureza, naturezaChao };
    $('play').disabled = false; $('play').textContent = 'Jogar'; barraPoe(1, 1);
    // streaming-v1: o resto do mundo que só é usado mais tarde (marcos 3D: ~4,8 MB) começa a baixar já, em segundo plano
    try { const sp = map.spawn || [176, -2]; prefetchMarcos(sp[0], sp[1]); } catch (e) {}
    loadTxt(txtCarga = `${map.buildings.length} construções · ${map.roads.length} ruas · ${map.trees.length} árvores`);
    if (retorno) iniciar(); // grafico-pausa: recarregou para trocar os gráficos → entra sozinho
  } catch (e) {
    console.error(e);
    avisoGrafico(false);
    loadTxt('Não foi possível carregar o jogo: ' + (e.message || e));
  }
}
boot();

let G = null;
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement && G && !G.running && !$('menu').hidden) { try { document.exitPointerLock(); } catch (e) {} } }); // menu de pausa aberto = cursor livre
$('quality').addEventListener('change', () => { try { localStorage.setItem('pz_quality', $('quality').value); } catch (e) {} avisoQualidade(); });
// grafico-pausa: no menu de pausa, escolher outra qualidade avisa que Continuar vai salvar e recarregar
function avisoQualidade() {
  if (!G) return;
  const muda = +$('quality').value !== G.Q.level;
  $('play').textContent = muda ? 'Aplicar e continuar' : 'Continuar';
  loadTxt(muda ? 'Para trocar os gráficos o jogo salva e recarrega (posição, inventário e hora continuam; paredes quebradas e zumbis recomeçam).' : txtCarga);
}
let dayMinutes = 30;
try { const d = +localStorage.getItem('pz_daymin'); if (d >= 1 && d <= 240) dayMinutes = d; } catch (e) {}
$('daylen').value = String(dayMinutes);
$('daylen').addEventListener('change', () => { dayMinutes = +$('daylen').value; try { localStorage.setItem('pz_daymin', String(dayMinutes)); } catch (e) {} if (G) G.clock.dayMinutes = dayMinutes; });
// controles (menu inicial/pausa): sensibilidade da mira e balanço da câmera; valem na hora, salvos no aparelho
const ctl = { sens: 1, bob: 1 };
try { const v = +localStorage.getItem('pz_sens'); if (v >= 0.25 && v <= 3) ctl.sens = v; } catch (e) {}
try { const v = localStorage.getItem('pz_bob'); if (v !== null && +v >= 0 && +v <= 1) ctl.bob = +v; } catch (e) {}
$('sensSel').value = String(ctl.sens); $('bobSel').value = String(ctl.bob);
const applyCtl = () => { if (G) { G.input.sensMul = ctl.sens; G.player.bobMul = ctl.bob; } };
// Personagem V1: nariz e desfoque lateral (visao.js); ligados por padrão, valem na hora, salvos no aparelho
const lerLiga = (k) => { try { return localStorage.getItem(k) !== '0'; } catch (e) { return true; } };
$('narizSel').value = lerLiga('pz_nariz') ? '1' : '0'; $('desfSel').value = lerLiga('pz_desfoque') ? '1' : '0';
$('narizSel').addEventListener('change', () => { const v = $('narizSel').value === '1'; if (G?.visao) G.visao.setNariz(v); else try { localStorage.setItem('pz_nariz', v ? '1' : '0'); } catch (e) {} });
$('desfSel').addEventListener('change', () => { const v = $('desfSel').value === '1'; if (G?.visao) G.visao.setDesfoque(v); else try { localStorage.setItem('pz_desfoque', v ? '1' : '0'); } catch (e) {} });
// escala-v1: campo de visão (80/90/100/105, padrão 90); vale na hora, salvo no aparelho (pz_fov)
try { const v = localStorage.getItem('pz_fov'); $('fovSel').value = ['80', '90', '100', '105'].includes(v) ? v : '90'; } catch (e) { $('fovSel').value = '90'; }
$('fovSel').addEventListener('change', () => { const v = +$('fovSel').value; if (G?.visao) G.visao.setFov(v); else try { localStorage.setItem('pz_fov', String(v)); } catch (e) {} });
$('sensSel').addEventListener('change', () => { ctl.sens = +$('sensSel').value; try { localStorage.setItem('pz_sens', String(ctl.sens)); } catch (e) {} applyCtl(); });
// Diretor de Arte (Etapa 4b): desligado por padrão (decisão do jogador, 2026-12-02); desligado = imagem exatamente o padrão do jogo
try { $('dirSel').value = localStorage.getItem('pz_diretor') === '1' ? '1' : '0'; } catch (e) {}
$('dirSel').addEventListener('change', () => { const v = $('dirSel').value === '1'; try { localStorage.setItem('pz_diretor', v ? '1' : '0'); } catch (e) {} G?.diretor?.ligar(v); });
// Vegetação (2026-12-07): densidade (capim e raio das árvores com folhas) e vento visível (riscos); valem na hora, salvos no aparelho
try { const v = localStorage.getItem('pz_veg'); $('vegSel').value = v === '0' || v === '2' ? v : '1'; } catch (e) {}
$('ventoSel').value = lerLiga('pz_vento') ? '1' : '0';
$('vegSel').addEventListener('change', () => { const v = +$('vegSel').value; if (G?.world?.nat) G.world.nat.setDensidade(v); else try { localStorage.setItem('pz_veg', String(v)); } catch (e) {} });
$('ventoSel').addEventListener('change', () => { const v = $('ventoSel').value === '1'; if (G?.world?.nat) G.world.nat.setVento(v); else try { localStorage.setItem('pz_vento', v ? '1' : '0'); } catch (e) {} });
$('bobSel').addEventListener('change', () => { ctl.bob = +$('bobSel').value; try { localStorage.setItem('pz_bob', String(ctl.bob)); } catch (e) {} applyCtl(); });
$('play').addEventListener('click', () => {
  if (G) { // menu de pausa: mesma qualidade = continua na hora; outra = salva e recarrega (grafico-pausa)
    const q = +$('quality').value;
    if (q === G.Q.level || !G.aplicarGrafico(q)) G.resume();
    return;
  }
  iniciar();
});
const telaCheia = () => {
  try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch?.(() => {}); } catch (e) {}
  try { screen.orientation?.lock?.('landscape')?.catch?.(() => {}); } catch (e) {}
};
function iniciar() {
  level = +$('quality').value;
  $('play').disabled = true; $('play').textContent = 'Montando a cidade…';
  if (mobile) {
    // tela cheia só com um gesto do jogador: depois de recarregar sozinho, pede no primeiro toque
    if (retorno) { const f = () => { removeEventListener('touchend', f, true); removeEventListener('click', f, true); telaCheia(); }; addEventListener('touchend', f, true); addEventListener('click', f, true); }
    else telaCheia();
  }
  // Cidade parte 1: modelos do abrigo/ônibus/rua do nível escolhido (Leve = versões ≤ 400 tri); sem eles a praça usa o procedural
  // Cidade parte 2: móveis/comida do Meshy (Médio/Alto) e lixeira de casa (todos) no kit; sem eles a peça fica procedural
  const lerTxt = (c) => fetch(c).then(r => { if (!r.ok) throw new Error(r.status); return r.text(); });
  barra.n = 0; barra.tot = 4; barraPoe(0, 4); // streaming-v1: barra da montagem (modelos da cidade, modelos P2, construção do mundo)
  Promise.all([conta(carregarCidade(level)), conta(carregarModelosP2(level, lerTxt).catch(() => [])), conta(Promise.all([modoApocalipse() ? baixarCarcacas(level).catch(() => null) : null, baixarItens(level), preBaixarHistoria(level).catch(() => null)]))]).finally(() => setTimeout(() => { try { G = new Game(level, dayMinutes); window.__game = G; applyCtl(); barraPoe(4, 4); setTimeout(() => { const b = $('loadBar'); if (b) b.hidden = true; }, 400); } catch (e) { console.error(e); avisoGrafico(false); loadTxt('Erro: ' + e.message); } }, 30));
}
$('again').addEventListener('click', () => G && G.restart());
$('novoJogo').hidden = !temSave();
$('novoJogo').addEventListener('click', () => {
  if (!confirm('Começar um jogo novo do zero?\n\nVocê perde a mochila, a base, os carros e o progresso da história. A abertura começa de novo.')) return;
  try { sessionStorage.setItem('pz_novo', '1'); } catch (e) {}
  if (G) { G.running = false; if (G.invUI) G.invUI.loading = true; } // não grava mais nada antes de recarregar
  location.reload();
});

class Game {
  // tod / day / night continuam disponíveis para os outros módulos, agora vindos do relógio
  get tod() { return this.clock.tod; } set tod(v) { this.clock.tod = ((v % 1) + 1) % 1; }
  get day() { return this.clock.day; } set day(v) { this.clock.day = v; }
  get night() { return this.clock.isNight; } set night(v) {}
  constructor(level, dayMinutes = 30) {
    this.clock = new GameClock({ dayMinutes });
    const { map, img } = window.__pz;
    const Q = this.Q = qualidade(level); // { level, viewDist, maxPR, metaMs } (qualidade.js, QUAL)
    installAtmos(level); // névoa de altura + gradação de cor: antes de qualquer material compilar
    this.audio = new Audio(); this.audio.start();
    const canvas = $('c');
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: level >= 1 && !mobile, powerPreference: 'high-performance' });
    this.pr = Math.min(devicePixelRatio, Q.maxPR); r.setPixelRatio(this.pr);
    r.setSize(innerWidth, innerHeight, false); r.autoClear = false;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    const sombraLeve = level === 0 ? Math.min(2048, Math.max(0, +window.pz7.sombraLeve || 0)) : 0; // protótipo (medição R1); 0 = Leve sem sombra
    Q.sombra = level >= 1 || sombraLeve > 0; // quem projeta/recebe sombra no world.js (Médio/Alto; no Leve só com o protótipo)
    r.shadowMap.enabled = Q.sombra; r.shadowMap.type = level === 2 ? THREE.PCFSoftShadowMap : THREE.PCFShadowMap;
    const scene = this.scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0xa9c3d6, Q.viewDist * 0.35, Q.viewDist);

    const cam = this.camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.08, Q.viewDist + 20);
    scene.add(cam);
    this.hemi = new THREE.HemisphereLight(0xdfe8f0, 0x5a5040, 1.2); scene.add(this.hemi);
    this.sun = new THREE.DirectionalLight(0xfff1dc, 1.6); this.sun.position.set(0.5, 1, 0.3); scene.add(this.sun, this.sun.target);
    if (level >= 1 || sombraLeve) {
      const S = level === 2 ? 55 : level === 1 ? 40 : 20, sh = this.sun.shadow, M = level === 2 ? 2048 : level === 1 ? 1024 : sombraLeve;
      this.sun.castShadow = true; sh.mapSize.set(M, M);
      Object.assign(sh.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 }); sh.camera.updateProjectionMatrix();
      sh.bias = -0.0004; sh.normalBias = 0.04; this.shadowS = S;
    }
    this.weather = { cover: 0.35, dark: 0, name: 'sol' };
    this.vmScene = new THREE.Scene();
    this.vmHemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.5); this.vmScene.add(this.vmHemi);
    this.vmCam = new THREE.PerspectiveCamera(65, innerWidth / innerHeight, 0.01, 5);

    const rw = this.rw = new RAPIER.World({ x: 0, y: -9.81, z: 0 });
    rw.timestep = 1 / 60;
    try { rw.integrationParameters.numSolverIterations = level === 0 ? 2 : 4; } catch (e) {}
    this.fx = new FX(scene, [300, 500, 800][level]);
    const groundTex = new THREE.Texture(img); groundTex.needsUpdate = true;
    this.mats = makeMaterials(window.__pz.tex, Q, r, groundTex, map.size[0], map.size[1]);
    this.skySys = new SkySystem(scene, r, Q);
    this.time = 0; this.shakeA = 0;
    // maos-v26: vento global (balística + vento visual). ?vento=<semente> fixa a sequência; ?vento=<graus>,<m/s> fixa direção e força (testes)
    { let q = null; try { q = new URLSearchParams(location.search).get('vento'); } catch (e) {}
      const fx = q && q.includes(',') ? q.split(',').map(Number) : null;
      this.vento = new Vento(q && !fx ? (+q | 0) : (Math.random() * 1e9) | 0);
      if (fx && fx.every(Number.isFinite)) this.vento.fixo = { dir: fx[0] * Math.PI / 180, forca: Math.max(0, fx[1]) }; }
    this.debug = location.hash === '#debug';
    addEventListener('keydown', (e) => { if (e.code === 'KeyP' && this.diag && this.running) this.diag.toggle(); if (e.code === 'Escape' && this.diag?.modal) this.diag.closeList(); });
    const game = this;
    this.world = new World({ scene, rw, R: RAPIER, map, Q, fx: this.fx, audio: this.audio, game, groundTex, mats: this.mats });
    this.roads = buildRoads(this.world, scene, null, Q, this.mats);
    this.zombies = new Zombies({ scene, rw, R: RAPIER, world: this.world, game, Q, audio: this.audio, fx: this.fx });
    this.input = new Input(canvas, mobile);
    this.input.onLock = (l) => { if (!l && !mobile && this.running && !this.player.dead && !this.diag?.modal && !(this.ajuste?.aberto && !this.ajuste.minimizado) && !this.invUI?.open && !this.hud?.menuOpen && !this.celular?.aberto && !this.build?.active && !this.build?.recentEsc() && !this.sobrev?.ocupado && !this.veiculos?.atual && !document.getElementById('vEscolha')) this.pause(); }; // sobrevivencia-v1 · veiculos-v1: dirigindo no PC o cursor fica livre
    this.hud = new HUD(this.world, window.__pz.mini || img); this.hud.game = this;
    this.player = new Player({ camera: cam, scene, rw, R: RAPIER, world: this.world, zombies: this.zombies, game, input: this.input, audio: this.audio, fx: this.fx, vmScene: this.vmScene });
    this.diag = new Diag(this, window.__pz.landmarks, mobile);
    this.invUI = new InventoryUI(this, mobile);
    this.interact = new Interact(this, mobile);
    this.celular = new MapaCelular(this, mobile); // mapa-v1
    this.build = new BuildMode(this, mobile);
    this.sobrev = new Sobrevivencia(this, mobile); // sobrevivencia-v1 (antes do restart: o save do inventário carrega o estado dela)
    this.marcos = new Marcos(this); // marcos 3D de Palhoça (carregam só perto)
    try { this.praca = new Praca(this, window.__pz.praca); } catch (e) { console.error('praça', e); this.praca = null; } // Etapa 6: praça e lojas em volta
    try { this.piso = new PisoVisual(this.world, this.praca); } catch (e) { console.error('piso', e); this.piso = null; } // escala-v1: pés no piso desenhado (casas/praça)
    { const ma = modoApocalipse(); this.apoc = null; if (ma) try { this.apoc = new Apocalipse(this, ma); } catch (e) { console.error('apocalipse', e); this.apoc = null; } if (this.apoc) try { const [ax, az] = this.world.map.spawn; this.apoc.gerarInicio(ax, az); } catch (e) { console.error('apocalipse: início', e); } } // apocalipse-v1 (só lê o mundo)
    try { this.mina = new Mina(this); this.ferramentas = new Ferramentas(this); this.sobrev.extras.push(this.mina, this.ferramentas); } catch (e) { console.error('mineracao', e); this.mina = null; this.ferramentas = null; } // mineracao-v1 (antes do restart: o save traz os buracos)
    try { registrarPecasMin(); this.sonsInv = new SonsInv(this); ligarInventario(this.invUI, this.sonsInv); this.fab = new Fabricacao(this); } catch (e) { console.error('mineracao: fabricação/sons', e); } // mineracao-v1: peças de pedra/forno, aba Fabricação com desenhos, sons do inventário
    if (location.hash === '#diag') this.diag.toggle(true);
    this.ajuste = new AjusteVisual(this, mobile); // Ajuste Visual (Etapa 4b): sem ajustes não muda nada na imagem
    this.visao = new Visao(this, level, mobile); // Personagem V1: campo de visão, desfoque lateral, nariz e ombros (desenhados por último)
    this.mobile = mobile;
    // Personagem V2/V3: braços e mãos (maos.js) na cena da arma; pele = a mesma do nariz; ombros da V1b passam a ser os destes braços
    this.player.maos = new Maos(this, level, this.player.vm); this.vmScene.add(this.player.maos.raiz); this.player.maos.imediato(this.player.w);
    this.player.fogo = new ArmaFogo(this, this.player, level); // armas-v2: arma de fogo equipada (modelo, tiro, mira, recarga)
    // maos-v25: oclusão do áudio 3D — raio da câmera até a fonte só contra o cenário fixo (zumbis e objetos soltos não tapam o som)
    this.audio.maxHrtf = this.Q.level === 0 ? 6 : 10; // v25: Leve = até 6 fontes HRTF (o resto em equalpower), demais = 10
    { const R = RAPIER, rw = this.rw, cam = this.camera; this.audio.ocluido = (p) => { if (!R || !rw) return false; const o = cam.position, dx = p.x - o.x, dy = (p.y ?? o.y) - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz);
      if (d < 1.5 || d > 80) return false; const h = rw.castRay(new R.Ray({ x: o.x, y: o.y, z: o.z }, { x: dx / d, y: dy / d, z: dz / d }), d - 0.6, true,
        R.QueryFilterFlags.EXCLUDE_SENSORS | R.QueryFilterFlags.EXCLUDE_DYNAMIC | R.QueryFilterFlags.EXCLUDE_KINEMATIC, undefined, this.player.col); return !!h; }; }
    try { this.player.objMao = new ObjetosMao(this.player, this.player.maos, level); } catch (e) { console.error('objetos v28', e); this.player.objMao = null; } // maos-v24 (v28)
    this.visao.corpo.aoMudarPele = (c) => this.player.maos.setPele(c);
    this.visao.nariz = $('narizSel').value === '1'; this.visao.desfoque = $('desfSel').value === '1'; this.visao.fovH = +$('fovSel').value || 90; this.visao.aplicarFov(); // menu = estado real (vale mesmo sem localStorage); escala-v1: campo de visão
    this.diretor = new DiretorArte(this, this.ajuste); // Diretor de Arte: mede a tela algumas vezes por minuto e ajusta pela memória de realismo
    if (location.hash !== '#captura') this.diretor.ligado = $('dirSel').value === '1'; // escolha feita no menu antes de jogar vale mesmo sem localStorage
    $('dirSel').value = this.diretor.ligado ? '1' : '0'; // menu = estado real (#captura começa desligado sem gravar no aparelho)
    if (location.hash === '#visual') this.ajuste.abrir();
    try { this.historia = new Historia(this); } catch (e) { console.error('historia', e); this.historia = null; } // historia-v1
    try { this.veiculos = /[?&]veic=0\b/.test(location.search) ? null : new Veiculos(this); } catch (e) { console.error('veiculos', e); this.veiculos = null; } // veiculos-v1 (antes do restart: o save dos carros vem junto do inventário)
    this.restart(true);
    try { this.historia?.iniciar(); } catch (e) { console.error('historia', e); }
    if (retorno) { this._voltar(retorno); retorno = null; avisoGrafico(false); } // grafico-pausa: mesmo ponto de antes de recarregar
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => { if (document.hidden) this.saveClock(); if (document.hidden && this.running) this.pause(); });
    addEventListener('pagehide', () => this.saveClock());
    // eventos do relógio (base para o ciclo de 7 dias e comportamentos dos zumbis no futuro)
    this.clock.on('day', (d, c) => { this._newWeather(); this.toast(`Dia ${d} · ${this.weather.name}`); this.saveClock(); });
    this.clock.on('phase', (ph) => { if (ph === 'Noite') this.toast('Anoiteceu. Eles estão mais rápidos.'); else if (ph === 'Amanhecer') this.toast('Amanhecendo.'); });
    this.frameAvg = 16; this.prT = 0; this.prof = { phys: 0, world: 0, zomb: 0, render: 0, misc: 0 };
    this.last = performance.now(); this.acc = 0;
    try { navigator.wakeLock?.request('screen').catch(() => {}); } catch (e) {}
    this.loop = this.loop.bind(this);
    requestAnimationFrame(this.loop);
  }

  restart(first) {
    const [sx, sz] = this.world.map.spawn;
    if (this.invUI) { this.invUI.loading = true; this.invUI.toggle(false); }
    this.hud?.menu(false); this.interact?.hide(); if (this.build?.active) this.build._end();
    this.player.reset(sx, sz);
    this.zombies.spawnInitial(sx, sz); this.zombies.kills = 0;
    this.time = 0;
    // continua o horário salvo (só na primeira partida da sessão; após morrer, começa um novo dia 1)
    const saved = first ? GameClock.loadSaved() : null;
    if (saved) { this.clock.setTime(saved.day, saved.tod * 24); if (saved.weather) this.weather = saved.weather; }
    else this.clock.reset();
    this.clockResumed = !!saved; this.saveT = 0;
    this.invUI?.loadOrNew(first);
    $('over').hidden = true; $('menu').hidden = true; $('hud').hidden = false;
    this.running = true; this.input.enabled = true; this.last = performance.now();
    this.hudWeapon();
    const novo = first && this.invUI?.mapReport ? ' · Cidade atualizada: as mesas foram refeitas.' : ''; // save de mapa/mesas antigos
    this.toast((first ? (saved ? `Continuando: Dia ${this.clock.day}, ${this.clock.hhmm}` : 'Praça 7 de Setembro. Ache comida e sobreviva.') : 'De novo. A cidade lembra do que você quebrou.') + novo, novo ? 5 : 3.5);
  }
  saveClock() { if (this.clock && !this.player?.dead) this.clock.save({ weather: this.weather }); }
  pause() {
    this.hud?.menu(false); this.saveClock();
    this.running = false; this.input.enabled = false; this.input.attack = false;
    $('menu').hidden = false; $('play').disabled = false; $('play').textContent = 'Continuar'; $('hud').hidden = true;
    $('quality').value = String(this.Q.level); avisoQualidade(); // grafico-pausa: o menu mostra a qualidade em uso
    // PC: ≡ → Pausar fecha o menu do HUD com o jogo ainda rodando, e isso pede a trava do ponteiro; com o ponteiro travado o clique
    // em Continuar ia para o canvas (defeito anterior, achado no teste grafico_pausa). Solta aqui e, se a trava chegar depois, no evento abaixo.
    if (!mobile) { try { document.exitPointerLock?.(); } catch (e) {} }
  }
  // grafico-pausa: troca de qualidade no menu de pausa. Nada da qualidade dá para trocar ao vivo com segurança (materiais Lambert × PBR,
  // sombras que recompilam todos os shaders, LOD e limites de peças do mundo, modelos da praça/cidade por nível, antialias do contexto),
  // então salva com o save existente (relógio + inventário), guarda o ponto de retorno e recarrega. false = não deu para salvar.
  aplicarGrafico(q) {
    if (this.player.dead || ![0, 1, 2].includes(q)) return false;
    const P = this.player, t = P.body.translation();
    const s = { v: 1, q, savedAt: Date.now(), body: { x: t.x, y: t.y, z: t.z }, pos: { x: P.pos.x, y: P.pos.y, z: P.pos.z },
      yaw: P.yaw, pitch: P.pitch, hp: P.hp, food: P.food, stam: P.stam, w: P.w, arma: P.fogo ? P.fogo.uid : null, luz: !!P.light, kills: this.zombies.kills };
    try {
      localStorage.setItem(RET_KEY, JSON.stringify(s)); localStorage.setItem('pz_quality', String(q));
      if (localStorage.getItem(RET_KEY) === null) throw new Error('sem armazenamento');
    } catch (e) {
      try { localStorage.removeItem(RET_KEY); localStorage.setItem('pz_quality', String(this.Q.level)); } catch (e2) {}
      $('quality').value = String(this.Q.level); avisoQualidade();
      this.toast('Não deu para salvar no aparelho; os gráficos continuam como estavam.', 4);
      return false;
    }
    this.saveClock(); this.invUI?.save();
    $('play').disabled = true; avisoGrafico(true);
    setTimeout(() => location.reload(), 80); // deixa o aviso aparecer antes
    return true;
  }
  _voltar(s) {
    const P = this.player, b = s.body || {}, num = (v, a, z, d) => Number.isFinite(v) ? Math.min(z, Math.max(a, v)) : d;
    if ([b.x, b.y, b.z].every(Number.isFinite) && Math.abs(b.x) < 5000 && Math.abs(b.z) < 5000) {
      this.world.ready = false; // segura o jogador até as colisões do lugar ficarem prontas (igual ao teleporte do diagnóstico)
      P.body.setTranslation({ x: b.x, y: b.y, z: b.z }, true); P.body.setNextKinematicTranslation({ x: b.x, y: b.y, z: b.z });
      const p = s.pos || {}; P.pos.set(b.x, num(p.y, -50, 500, b.y - 0.83), b.z); P.vy = 0;
      P._prev.set(b.x, b.y, b.z); P._cur.set(b.x, b.y, b.z); P.eye.set(b.x, b.y, b.z);
    }
    P.yaw = P.tYaw = num(s.yaw, -1e4, 1e4, P.yaw); P.pitch = P.tPitch = num(s.pitch, -1.6, 1.6, P.pitch);
    P.hp = num(s.hp, 1, 100, P.hp); P.food = num(s.food, 0, 100, P.food); P.stam = num(s.stam, 0, 100, P.stam);
    if (s.w === 2 && typeof s.arma === 'string' && P.fogo && this.invUI.armasFogo().includes(s.arma)) P.equiparArma(s.arma, true); // armas-v2: a mesma arma de fogo
    else if (Number.isInteger(s.w) && s.w !== P.w && this.hasWeapon(s.w)) P.setWeapon(s.w, true);
    P.light = !!s.luz; this.zombies.kills = Math.max(0, s.kills | 0);
    this.hudWeapon();
    this.toast(`Gráficos: ${['Leve', 'Médio', 'Alto'][this.Q.level]} · Dia ${this.clock.day}, ${this.clock.hhmm}`, 3);
  }
  resume() {
    $('menu').hidden = true; $('hud').hidden = false; this.running = true; this.input.enabled = true; this.last = performance.now();
    this.audio.start();
    if (!mobile) { try { $('c').requestPointerLock?.()?.catch?.(() => {}); } catch (e) {} }
  }
  resize() {
    this.renderer.setSize(innerWidth, innerHeight, false);
    this.camera.aspect = this.vmCam.aspect = innerWidth / innerHeight;
    this.camera.updateProjectionMatrix(); this.vmCam.updateProjectionMatrix();
    this.visao?.aplicarFov(); // campo de visão escolhido (padrão 90° na horizontal, escala-v1), vertical pela proporção da tela
  }

  // ------------------------------------------------- eventos usados pelos módulos
  // zumbis-v1: barulho com tipo (op.tipo 'passo' | 'tiro' | 'golpe' | …; op.jogador = vem do jogador). Fonte a menos de 4 m do jogador
  // dentro de casa = abafada (DENTRO). Raios e queda em zumbi_sentidos.js.
  noise(p, r, op = {}) { const P = this.player; const dentro = op.dentro ?? (!!this.hud?.indoor && !!P && Math.hypot(p.x - P.pos.x, p.z - P.pos.z) < 4);
    this.zombies.noise({ x: p.x, y: p.y, z: p.z }, r, { ...op, dentro }); }
  // zumbis-v1: cada passo do jogador faz um barulhinho (agachado quase nada; correndo bem mais; pouso de pulo)
  passo(tipo) { const P = this.player; if (!P || P.dirigindo) return; const R = RUIDO;
    const r = tipo === 'pouso' ? R.pouso : P.agachado ? R.passoAgachado : P.running ? R.passoCorrer : R.passoAndar * (0.55 + 0.45 * (P.ml ?? 1));
    this.passos = (this.passos || 0) + 1; this.zombies.noise({ x: P.pos.x, y: P.pos.y + 0.2, z: P.pos.z }, r, { tipo: 'passo', jogador: true, dentro: !!this.hud?.indoor }); } // direto (não passa pelo game.noise: testes que contam barulhos não veem passos)
  shake(a, from) {
    if (from) { const d = Math.hypot(from.x - this.camera.position.x, from.z - this.camera.position.z); a *= Math.max(0, 1 - d / 60); }
    this.shakeA = Math.min(0.6, this.shakeA + a);
  }
  applyShake(cam, dt) {
    if (this.shakeA <= 0.001) return;
    cam.rotation.x += (Math.random() - .5) * this.shakeA * 0.2; cam.rotation.y += (Math.random() - .5) * this.shakeA * 0.2;
    cam.position.y += (Math.random() - .5) * this.shakeA * 0.15;
    this.shakeA = Math.max(0, this.shakeA - dt * 1.5);
  }
  toast(t, d) { this.hud?.toast(t, d); }
  hitMarker(morte) { this.hud.hit(morte); }
  flashHurt() { this.hud.hurt(); }
  hudWeapon() { if (this.hud && this.player) this.hud.weapon(this.player, WEAPONS[this.player.w]); }
  hasWeapon(i) { return this.invUI ? this.invUI.hasWeapon(i) : true; }
  onKill() { this.hud.feed(`Zumbi abatido · ${this.zombies.kills}`); }
  loot(p) {
    const P = this.player, r = Math.random();
    this.audio.pickup();
    // o saque agora vai para o inventário (o que não couber cai no chão)
    if (r < 0.34) this.invUI.loot(p, Math.random() < 0.7 ? 'lata_feijao' : 'agua', 1);
    else if (r < 0.54) this.invUI.loot(p, 'bandagem', 1);
    else if (r < 0.72) this.invUI.loot(p, 'municao_9mm', 6 + ((Math.random() * 7) | 0));
    else if (r < 0.84) { const m = CAIXA_MUNICAO[(Math.random() * CAIXA_MUNICAO.length) | 0]; this.invUI.loot(p, m[0], m[1] + ((Math.random() * m[1]) | 0)); } // armas-v2: outros calibres
    else if (r < 0.87) this.invUI.loot(p, IDS_ACESSORIOS[(Math.random() * IDS_ACESSORIOS.length) | 0], 1); // armas-v2: acessório (raro)
    else this.invUI.loot(p, 'dinamite', 1);
    this.hudWeapon();
  }
  explosion(p) {
    this.fx.explosion(p, 6); this.audio.boom(p);
    this.world.explode(p, 6.5, 130);
    this.sobrev?.base?.explode(p, 6.5, 130); // sobrevivencia-v1: peças da base
    this.zombies.explode(p, 7.5, 170);
    const d = p.distanceTo(this.camera.position);
    if (d < 7) this.player.hurt(Math.round((1 - d / 7) * 75));
    this.shake(0.9 * Math.max(0.1, 1 - d / 50));
    this.noise(p, RUIDO.explosao, { tipo: 'tiro' }); // zumbis-v1: era 130 m sem queda
  }
  gameOver() {
    this.running = false; this.input.enabled = false;
    GameClock.clearSaved(); InventoryUI.clearSaved();
    try { document.exitPointerLock?.(); } catch (e) {}
    let best = 0; try { best = +(localStorage.getItem('pz_best') || 0); } catch (e) {}
    const score = (this.day - 1) * 24 + Math.floor(this.tod * 24);
    if (score > best) { best = score; try { localStorage.setItem('pz_best', String(best)); } catch (e) {} }
    $('overStats').innerHTML = `<div>Sobreviveu <b>${this.day - 1} dia(s) e ${Math.floor(this.tod * 24)} h</b></div><div>Zumbis abatidos: <b>${this.zombies.kills}</b></div><div>Recorde: <b>${Math.floor(best / 24)}d ${best % 24}h</b></div>`;
    setTimeout(() => { $('over').hidden = false; $('hud').hidden = true; }, 900);
  }

  // ------------------------------------------------- dia e noite
  _newWeather() {
    const r = Math.random();
    this.weather = r < 0.5 ? { cover: 0.3, dark: 0, name: 'sol' } : r < 0.82 ? { cover: 0.68, dark: 0.1, name: 'nublado' } : { cover: 0.97, dark: 0.55, name: 'encoberto' };
  }
  _sky(dt) {
    this.clock.update(dt);
    this.saveT += dt; if (this.saveT > 15) { this.saveT = 0; this.saveClock(); }
    const W = this.weather, STD = this.Q.level >= 1, tod = this.clock.tod;
    const el = Math.sin((tod - 0.25) * Math.PI * 2);           // altura do sol (-1..1)
    const day = THREE.MathUtils.smoothstep(el, -0.12, 0.15);
    this.luzZumbi = Math.min(1, day * (1 - W.dark * 0.5) + moonLuz(el) * 0.15); // zumbis-v1: quanto os zumbis enxergam (0 noite escura → 1 dia)
    const dusk = Math.max(0, 1 - Math.abs(el) * 4) * (1 - W.dark);
    const moonK = THREE.MathUtils.smoothstep(-el, 0.05, 0.35) * (1 - W.dark * 0.6) * (1 - W.cover * 0.4); // lua alta quando o sol está baixo
    // cor da neblina = cor do horizonte; à noite fica azulada e não chega ao preto (dá para enxergar)
    const fog = this.scene.fog.color;
    fog.setRGB(0.62, 0.72, 0.84).lerp(new THREE.Color(0.58, 0.6, 0.63), Math.min(1, W.cover * 0.8 + W.dark * 0.5))
      .lerp(new THREE.Color(0.95, 0.62, 0.38), dusk * 0.45).multiplyScalar(0.03 + 0.97 * day * (1 - W.dark * 0.45));
    fog.lerp(new THREE.Color(0.07, 0.09, 0.14), (1 - day) * 0.85);
    this.skySys.update(dt, this.time, tod, W, this.camera, this.scene, moonK);
    const sd = this.skySys.sunDir, md = this.skySys.moonDir, P = this.player.pos;
    // uma única luz direcional: segue o sol de dia e a lua à noite (as duas ficam fracas perto do horizonte, sem salto)
    const sunK = THREE.MathUtils.smoothstep(el, -0.05, 0.2) * (1 - W.dark * 0.85) * (1 - W.cover * 0.35);
    const useMoon = el < 0;
    const ld = useMoon ? md : sd;
    const up = Math.max(0.12, ld.y);
    this.sun.position.set(P.x + ld.x * 150, up * 150, P.z + ld.z * 150);
    this.sun.target.position.set(P.x, 0, P.z);
    if (this.shadowS) { // encaixa no grid de texels para a sombra não "tremer"
      const step = this.shadowS * 2 / this.sun.shadow.mapSize.x;
      this.sun.target.position.x = Math.round(P.x / step) * step; this.sun.target.position.z = Math.round(P.z / step) * step;
      this.sun.position.x += this.sun.target.position.x - P.x; this.sun.position.z += this.sun.target.position.z - P.z;
    }
    if (useMoon) this.sun.color.setRGB(0.62, 0.72, 1.0); else this.sun.color.setRGB(1, 0.93 - dusk * 0.25, 0.85 - dusk * 0.45);
    if (STD) {
      this.sun.intensity = useMoon ? 0.7 * moonK : 2.6 * sunK;
      this.hemi.intensity = 0.3 + 0.35 * day * (1 - W.dark * 0.3);
      this.scene.environmentIntensity = 0.18 + 0.14 * day;
    } else {
      // Leve (Lambert, sem reflexo do céu): mais luz do céu e do sol para ficar com o mesmo brilho do Médio
      this.sun.intensity = useMoon ? 0.5 * moonK : 0.05 + 2.15 * sunK;
      this.hemi.intensity = 0.42 + 1.45 * day * (1 - W.dark * 0.3);
    }
    // luz ambiente: céu azul de dia, azul-escuro de lua à noite
    this.hemi.color.setRGB(0.75, 0.82, 0.95).lerp(new THREE.Color(0.45, 0.55, 0.85), 1 - day);
    this.hemi.groundColor.setRGB(0.42, 0.37, 0.3).lerp(new THREE.Color(0.12, 0.13, 0.18), 1 - day); // luz que volta do chão: quente
    this.scene.fog.near = this.Q.viewDist * (0.15 + 0.2 * day) * (1 - W.dark * 0.4);
    this.scene.fog.far = this.Q.viewDist * (0.62 + 0.38 * day) * (1 - W.dark * 0.25);
    atmosUpdate(this, el, day, dusk, W, this.scene.fog); // névoa de altura, brilho do sol na névoa, gradação de cor
    this.vmHemi.intensity = 0.35 + 1.1 * day + (this.player.light ? 0.6 : 0);
    // maos-v24: reflexo do metal das armas (só Médio/Alto): o mesmo mapa do céu da cena (sky.js, já segue dia/noite) ou, se não houver,
    // um PMREM do RoomEnvironment feito uma vez; intensidade ≈0,6 de dia, ≈0,18 à noite, + lanterna. Só nos materiais das armas (mãos não mudam)
    const MA = this.player.fogo && this.player.fogo.modelos;
    if (MA && MA.nivel !== 'leve') {
      let env = this.scene.environment;
      if (!env) { if (this.envArmas === undefined) { this.envArmas = null; import('three/addons/environments/RoomEnvironment.js').then(({ RoomEnvironment }) => {
        const pm = new THREE.PMREMGenerator(this.renderer), sala = new RoomEnvironment(); this.envArmas = pm.fromScene(sala, 0.04).texture; sala.dispose?.(); pm.dispose(); }).catch(() => {}); }
        env = this.envArmas; }
      if (env) { const kR = (0.18 + 0.42 * day) * (1 - 0.3 * W.dark) + (this.player.light ? 0.12 : 0); MA.reflexo(env, kR); this.player.objMao?.M.reflexo(env, kR); } // v28: taco/marreta também
    }
    HOUSE_GLOW.value = THREE.MathUtils.smoothstep(-el, -0.02, 0.12) * (0.75 + 0.25 * W.dark); // janelas acesas: entardecer → noite
    const lh = this.roads.lampHeads.material.color;
    if (this.clock.isNight) lh.setRGB(3, 2.4, 1.4); else lh.setRGB(0.35, 0.35, 0.35);
    this.ajuste?.aplicar(); // Ajuste Visual: por cima dos valores da hora (sai na 1ª linha se não houver ajuste)
  }

  loop(now) {
    requestAnimationFrame(this.loop);
    const real = Math.max(0, Math.min(0.1, (now - this.last) / 1000)); this.last = now; // ≥ 0: o carimbo do rAF pode ser anterior a this.last (performance.now() na abertura/continuar); dt negativo fazia a suavização do olhar divergir (yaw → NaN, Etapa 5 QA)
    if (!this.running) { this._render(); return; }
    const dt = Math.min(real, 1 / 20);
    this.time += dt;
    atmosQuadro(dt); // Etapa 7 · L0: relógio visual pzTempo (nunca volta) + vento pzWind, 1× por quadro; não toca no dia/noite
    this.vento.quadro(dt); if (ATM.tempo.y < 0.5) this.vento.visual(ATM.wind); // maos-v26: vento da balística (vento.js) manda no vento visual (tempo congelado das capturas: não mexe)
    this._sky(dt);
    const pf = this.prof, T = () => performance.now();
    let t0 = T();
    // colisões do entorno: carregadas em fatias de tempo real; jogador espera se a área ainda não está pronta
    this.world.streamTick(this.player.pos.x, this.player.pos.z, real * 1000);
    this.world.tablesTick(mobile ? 0.6 : 1.0); // mesas restantes, aos poucos
    this.world.interiores.tick(this.player.pos.x, this.player.pos.z, real * 1000); // Etapa 5: plantas perto (fatia ≤ 1,5 ms)
    this.player.hold = !this.world.ready;
    if (this.invUI.open || this.hud.menuOpen) this.invUI._block(); if (this.diag.modal) this.diag._block(); this.celular.antesDoJogador(); // mapa-v1: celular aberto = sem ataque/mira/pulo/corrida
    this.sobrev.antesDoJogador(); // sobrevivencia-v1: construção da base/menu consomem USAR/clique antes do jogador
    this.build.update(real); // modo de construção: consome USAR/clique antes do jogador // telas abertas: bloqueia antes do movimento
    if (this.player.hold) { this.holdT = (this.holdT || 0) + real; if (this.holdT > 0.15) this.toast('Preparando área…', 0.3); } else this.holdT = 0;
    let tS = T(); pf.stream = (pf.stream || 0) * 0.95 + (tS - t0) * 0.05; t0 = tS;
    // passo fixo + interpolação: o jogador anda DENTRO de cada passo de física de 1/60 s e a câmera é desenhada entre os
    // dois últimos passos (alfa = fração do passo seguinte). Em telas de 90/120/144 Hz não há mais quadro com a câmera parada.
    this.player.update(dt);
    this.veiculos?.antes(dt); // veiculos-v1: pedais/volante → controles do carro
    this.acc += dt; let steps = 0;
    // tolerância de 0,1 ms: numa tela de 60 Hz o acumulador fica exatamente na divisa de 1/60 e o arredondamento faria o
    // alfa pular entre ~0 e ~1 (câmera repetida num quadro e dobrada no outro)
    while (this.acc >= 1 / 60 - 1e-4 && steps < 3) { this.player.step(1 / 60); this.veiculos?.passo(1 / 60); this.rw.step(); this.acc -= 1 / 60; steps++; }
    if (steps === 3) this.acc = Math.min(this.acc, 1 / 60 - 1e-4);
    this.stepsLast = steps;
    this.player.late(dt, this.acc * 60);
    let t1 = T(); pf.phys = pf.phys * 0.95 + (t1 - t0) * 0.05;
    this.world.update(dt);
    let t2 = T(); pf.world = pf.world * 0.95 + (t2 - t1) * 0.05;
    this.zombies.update(dt, this.player, this.Q.viewDist);
    let t3 = T(); pf.zomb = pf.zomb * 0.95 + (t3 - t2) * 0.05;
    this.historia?.update(dt); // historia-v1: missões, sobreviventes, cena de abertura (câmera própria antes da visibilidade do mundo)
    this.veiculos?.quadro(dt); // veiculos-v1: modelos perto, fumaça, barulho do motor, painel
    this.fx.update(dt);
    this.marcos.update(real, this.player.pos.x, this.player.pos.z, this.scene.fog.far + 10);
    if (this.praca) this.praca.update(real, this.camera.position, this.scene.fog.far + 10, this.clock.isNight);
    this.world.updateVisibility(this.camera, this.scene.fog.far + 10);
    if (this.apoc) this.apoc.update(this.camera, real); // apocalipse-v1: gera aos poucos por setor e desenha só perto
    { const cp = this.camera.position, vd = this.scene.fog.far + 60; for (const m of this.roads.meshes) { const bs = m.geometry.boundingSphere; m.visible = Math.hypot(bs.center.x - cp.x, bs.center.z - cp.z) - bs.radius < vd; } }
    this.hud.update(dt, this.player, this, this.zombies, real);
    this.celular.update(real); // mapa-v1
    this.diag.update(real);
    this.invUI.update(dt, this.time);
    this.interact.update(dt);
    this.sobrev.update(dt); // sobrevivencia-v1: barra de revista/cozinha, vômito (mexe na câmera depois do jogador)
    this.diretor.tick();
    let t4 = T();
    this._render();
    let t5 = T(); pf.render = pf.render * 0.95 + (t5 - t4) * 0.05; pf.misc = pf.misc * 0.95 + (t4 - t3) * 0.05;
    this._adapt(real);
  }
  _render() {
    const r = this.renderer;
    if (r.shadowMap.enabled) { // de dia a sombra do sol é atualizada todo quadro; à noite (lua, fraca) 1 a cada 4
      this.shFrame = (this.shFrame || 0) + 1;
      r.shadowMap.autoUpdate = false;
      r.shadowMap.needsUpdate = !this.clock.isNight || this.shFrame % 4 === 0;
    }
    const aj = this.ajuste; aj?.antesDoDesenho(r); // contagem de chamadas só com o painel aberto
    r.clear(); r.render(this.scene, this.camera);
    const v3p = this.veiculos?.atual && this.veiculos.camModo; // veiculos-v1: 3ª pessoa no carro = sem ombros/nariz da 1ª pessoa
    if (!v3p) this.visao?.desenharAntes(r); // Personagem V1b: ombros 3D logo depois do mundo (a arma fica na frente)
    r.clearDepth();
    this.vmCam.position.copy(this.camera.position); this.vmCam.quaternion.copy(this.camera.quaternion);
    { const P = this.player, f = this.veiculos?.atual && !this.veiculos.camModo ? this.camera.fov : 65 + (P && P.w === 2 && P.fogo && P.fogo.fovSoco ? P.fogo.fovSoco() + P.fogo.fovMira() : 0); /* maos-v27: + janela da mira */ if (Math.abs(this.vmCam.fov - f) > 1e-3) { this.vmCam.fov = f; this.vmCam.updateProjectionMatrix(); } } // maos-v25: soco de FOV da arma no contato · veiculos-v1: dirigindo em 1ª pessoa, mãos no volante = mesma projeção do mundo
    r.render(this.vmScene, this.vmCam);
    aj?.depoisDoDesenho(r); // leitura reduzida da tela (medirTela), na mesma tarefa do desenho
    if (!v3p) this.visao?.desenhar(r); // Personagem V1: desfoque/névoa lateral, ombros e nariz por cima de tudo (depois da leitura do Ajuste/Diretor)
  }
  // resolução dinâmica com histerese. Mede o período da tela (10% mais curtos dos últimos 120 quadros, no máximo 16,7 ms) e a média de cada
  // janela de 1 s. Desce 0,1 só depois de 3 janelas seguidas lentas; sobe 0,1 depois de 2 janelas seguidas rápidas. No máximo 1 troca a
  // cada 5 s. Se descer não ajudou (processador é o gargalo, não a GPU), volta e não desce de novo por 30 s. Cada troca realoca o buffer.
  // Etapa 7 · L0: "lento"/"rápido" dependem da meta de quadro da qualidade (QUAL.metaMs; regra em qualidade.js): Médio/Alto (60 fps)
  // seguem a regra de antes (lento > 1,45× período e > 20 ms; rápido < 1,2× período); Leve (meta 33,3 ms) usa lento > 1,15× e
  // rápido < 0,8× max(período, meta), para 30 fps estáveis não derrubarem a resolução. adaptTravado = só mede (página de medição).
  _adapt(real) {
    const ms = real * 1000;
    this.frameAvg = this.frameAvg * 0.95 + ms * 0.05;
    const A = this._ad || (this._ad = { win: 0, n: 0, sum: 0, iv: [], slow: 0, fast: 0, last: 0, block: 0, test: null });
    if (ms > 2 && ms < 100) { A.iv.push(ms); if (A.iv.length > 120) A.iv.shift(); }
    A.sum += ms; A.n++; A.win += real; this.prT = A.win;
    if (A.win < 1) return;
    const avg = A.sum / A.n; A.win = 0; A.sum = 0; A.n = 0; this.prT = 0;
    const period = periodoTela(A.iv); // telas ≥ 60 Hz
    this.displayMs = period; this.windowMs = avg;
    if (this.adaptTravado) return;
    const now = performance.now() / 1000, maxPR = Math.min(devicePixelRatio, this.Q.maxPR), minPR = Math.min(maxPR, 0.6);
    const pr = adaptJanela(A, avg, period, now, this.pr, maxPR, minPR, this.Q.metaMs);
    if (pr !== this.pr) { this.pr = pr; A.last = now; A.slow = A.fast = 0; this.prChanges = (this.prChanges || 0) + 1; this.renderer.setPixelRatio(pr); } // setPixelRatio já chama setSize (1 realocação, antes eram 2)
  }
}
