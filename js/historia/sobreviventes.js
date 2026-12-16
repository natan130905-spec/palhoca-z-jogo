// historia-v1 — sobreviventes (NPC simples): de pé/parados, ou seguindo o jogador pelo MESMO caminho que ele andou (trilha de pontos:
// não atravessam parede que o jogador não atravessou). Sem física, sem IA, sem dano (por enquanto). 5 malhas instanciadas no total.
import * as THREE from 'three';
import { carregarPersonagem, Personagem } from './chefe_modelo.js';
// historia-v2: com `modelo` (marta/junior/valdir) a pessoa vira um personagem do Meshy com clipes (andar, correr, pose de base, dor,
// ajoelhar/morrer) + camada no código (olhar em volta nervoso, gesticular ao falar, tremer encolhido). Tem vida (mais que o
// jogador), se encolhe perto de zumbi, fala com legenda quando o jogador chega perto, e na base alterna parado / sentado / olhando.
const VIDA = 300;
const FALAS = {
  'Dona Marta': { esperando: 'Ai, meu filho, você veio mesmo! Deus te abençoe.', segue: 'Vai devagar que a velha aqui não corre muito!', base: 'Vou ver se acho alguma coisa pra gente comer.', medo: 'Ai, meu Deus! Zumbi!' },
  'Júnior': { esperando: 'Caramba, você derrubou o gordão sozinho!', segue: 'Bora, bora! Tô logo atrás.', base: 'Vou ficar de olho na janela, pode deixar.', medo: 'Zumbi! Zumbi! Atira nele!' },
  'Tião': { esperando: 'Fala, caçador! Achei que eu ia virar janta de zumbi.', segue: 'Tô na sua cola!', base: 'Vou ver se arrumo um gerador pra gente.', medo: 'Zumbi! Sai pra lá!' },
  'Seu Valdir': { esperando: 'Bom trabalho, caçador. A gente tá pronto.', segue: 'Fica de olho nas esquinas, rapaz.', base: 'Essa porta aguenta. Descansa um pouco.', medo: 'Cuidado! Tem um vindo!' },
};

const MAX = 32, _m = new THREE.Matrix4(), _b = new THREE.Matrix4(), _l = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(),
  _s = new THREE.Vector3(1, 1, 1), _e = new THREE.Euler(), _y = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();

export class Sobreviventes {
  constructor(G) {
    this.G = G; this.lista = []; this.trilha = []; this.passo = 0.45;
    const mat = new THREE.MeshLambertMaterial();
    const mk = (g, n) => { const m = new THREE.InstancedMesh(g, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.count = 0; m.setColorAt(0, _c.set(1, 1, 1)); m.visible = false; G.scene.add(m); return m; };
    const perna = new THREE.BoxGeometry(0.16, 0.82, 0.18); perna.translate(0, -0.41, 0);
    const braco = new THREE.BoxGeometry(0.11, 0.62, 0.12); braco.translate(0, -0.31, 0);
    this.mT = mk(new THREE.BoxGeometry(0.42, 0.6, 0.24), MAX); this.mH = mk(new THREE.BoxGeometry(0.24, 0.27, 0.25), MAX);
    this.mC = mk(new THREE.BoxGeometry(0.26, 0.09, 0.27), MAX); // cabelo
    this.mA = mk(braco, MAX * 2); this.mL = mk(perna, MAX * 2);
  }
  // pessoas = [{ id, nome, roupa, calca, pele, cabelo, baixo, x, z, yaw, modo: 'parado'|'segue' }]
  adicionar(o) { const s = Object.assign({ y: 0, yaw: 0, fase: Math.random() * 6, modo: 'parado', vel: 0, vis: true, hp: VIDA, vidaMax: VIDA, medo: 0, falaT: 0, atv: 0, atvT: 4 + Math.random() * 6 }, o); this.lista.push(s);
    if (s.modelo) carregarPersonagem(s.modelo, this.G.Q.level === 0).then((b) => { if (!this.lista.includes(s)) return;
      s.pers = new Personagem(this.G, b, { escala: s.escala || 1, tinta: s.tinta, largura: [0.2, 0.13, 0.11, 0.05, 0.07] }); s.pers.aposMix = (dt) => this._camada(s, dt); s.pers.raiz.visible = false; }).catch((e) => console.warn('sobrevivente', s.modelo, e.message));
    return s; }
  remover(f) { for (const s of this.lista) if (f(s)) s.pers?.remover(); this.lista = this.lista.filter(s => !f(s)); }
  limpar() { for (const s of this.lista) s.pers?.remover(); this.lista.length = 0; }
  // trilha do jogador (só enquanto alguém segue)
  _trilha(P) {
    const T = this.trilha, x = P.pos.x, z = P.pos.z, y = P.pos.y, u = T[T.length - 1];
    if (!u || Math.hypot(x - u[0], z - u[2]) >= this.passo) { T.push([x, y, z]); if (T.length > 400) T.shift(); }
    if (u && Math.hypot(x - u[0], z - u[2]) > 25) { T.length = 0; T.push([x, y, z]); } // teleporte: recomeça
  }
  update(dt, P, vd) {
    const seguem = this.lista.filter(s => s.modo === 'segue');
    if (seguem.length) this._trilha(P); else this.trilha.length = 0;
    // cada um segue um ponto da trilha a (1,8 + 1,1·k) m atrás do jogador, medido ao longo do caminho
    const T = this.trilha;
    seguem.forEach((s, k) => {
      if (s.morto) return;
      if (s.medo > 0) { s.vel = 0; return; } // encolhido: espera o zumbi sair de perto
      const atras = 1.8 + 1.1 * k; let acc = Math.hypot(P.pos.x - T[T.length - 1][0], P.pos.z - T[T.length - 1][2]), i = T.length - 1;
      while (i > 0 && acc < atras) { acc += Math.hypot(T[i][0] - T[i - 1][0], T[i][2] - T[i - 1][2]); i--; }
      const alvo = T[Math.max(0, i)], dx = alvo[0] - s.x, dz = alvo[2] - s.z, d = Math.hypot(dx, dz);
      if (d > 30) { s.x = alvo[0]; s.z = alvo[2]; s.y = alvo[1]; } // longe demais (teleporte, reinício): aparece no ponto
      const v = Math.min(d / Math.max(dt, 1e-3), d > 3 ? 5.5 : 3.2); s.vel += (v - s.vel) * Math.min(1, dt * 6);
      if (d > 0.05) { const st = Math.min(d, s.vel * dt); s.x += dx / d * st; s.z += dz / d * st; s.y += (alvo[1] - s.y) * Math.min(1, dt * 8);
        const ty = Math.atan2(dx, dz); let dy = ty - s.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; s.yaw += dy * Math.min(1, dt * 8); }
      s.fase += dt * s.vel * 3.4;
    });
    for (const s of this.lista) if (s.modo !== 'segue') { s.vel = 0; s.fase += dt * 0.8; }
    this._vida(dt, P);
    this._desenhar(P, vd);
    for (const s of this.lista) if (s.pers) this._pose(s, dt, P, vd);
  }
  // vida: zumbi colado tira vida (8/s); longe de zumbi por 5 s recupera; medo = zumbi a menos de 6 m
  _vida(dt, P) {
    const Z = this.G.zombies, H = this.G.historia, t = this.G.time;
    for (const s of this.lista) {
      if (s.morto || !s.vis) continue; let dmin = 1e9;
      for (const z of Z.list) { if (z.dead) continue; const d = Math.hypot(z.x - s.x, z.z - s.z); if (d < dmin) dmin = d; }
      s.perigo = dmin;
      if (dmin < 6) { if (s.medo <= 0 && s.modo !== 'parado' || s.medo <= 0 && dmin < 4) this._dizer(s, 'medo', 12); s.medo = 1.5; } else s.medo = Math.max(0, s.medo - dt);
      if (dmin < 1.2) { s.hp -= 8 * dt; s.calmo = 0; s.dorT = t; } else { s.calmo = (s.calmo || 0) + dt; if (s.calmo > 5) s.hp = Math.min(s.vidaMax, s.hp + 4 * dt); }
      if (s.hp <= 0) { s.hp = 0; s.morto = true; s.modo = 'parado'; H?.sobreviventeMorreu?.(s); }
    }
  }
  _dizer(s, chave, cd = 20) { const f = FALAS[s.nome]; if (!f || !f[chave]) return; const t = this.G.time, k = '_f' + chave;
    if (s[k] && t - s[k] < cd) return; s[k] = t; s.falaT = 3.2; this.G.historia?.legenda?.(s.nome, f[chave]); }
  // clipe por estado + legenda quando o jogador chega perto
  _pose(s, dt, P, vd) {
    const Pe = s.pers, d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); Pe.raiz.visible = s.vis && d < vd;
    if (!Pe.raiz.visible) return;
    s.falaT = Math.max(0, s.falaT - dt);
    if (!s.morto && d < 3.5 && s.medo <= 0) { const m = this.G.historia?.s?.m?.[s.missao]; this._dizer(s, m?.grupo === 'base' ? 'base' : s.modo === 'segue' ? 'segue' : 'esperando', 25); }
    const naBase = this.G.historia?.s?.m?.[s.missao]?.grupo === 'base';
    if (s.morto) Pe.tocar('morte', { uma: true, fade: 0.2 });
    else if (s.dorT && this.G.time - s.dorT < 0.4) Pe.tocar('dor', { vel: 1.5, fade: 0.1 });
    else if (s.medo > 0 && s.vel < 0.3) Pe.tocar('morte', { vel: 0, t: 1.1, fade: 0.25 }); // encolhido, ajoelhado
    else if (s.vel > 3) Pe.tocar('corre', { vel: Math.min(1.4, s.vel / 4.5), fade: 0.2 });
    else if (s.vel > 0.25) Pe.tocar('anda', { vel: Math.min(1.6, s.vel / 1.3), fade: 0.2 });
    else if (naBase && s.falaT <= 0) { // base: troca de atividade a cada 6–14 s (parado olhando, sentado, parado de costas)
      s.atvT -= dt; if (s.atvT <= 0) { s.atv = (s.atv + 1 + (Math.random() * 2 | 0)) % 3; s.atvT = 6 + Math.random() * 8; if (s.atv === 2) s.yaw += Math.PI * (0.5 + Math.random()); }
      if (s.atv === 1) Pe.tocar('morte', { vel: 0, t: 1.25, fade: 0.5 }); else Pe.tocar('base', { vel: 0, t: 0, fade: 0.4 });
    } else Pe.tocar('base', { vel: 0, t: 0, fade: 0.3 });
    Pe.passo(dt, s.x, s.y, s.z, s.yaw);
  }
  // camada no código por cima do clipe: olhar em volta (nervoso fora da base), gesticular falando, tremer com medo, respirar
  _camada(s, dt) {
    const Pe = s.pers, t = this.G.time + s.fase * 3, n = Pe.nomeAtual; if (s.morto) return;
    if (n === 'base') {
      const nerv = this.G.historia?.s?.m?.[s.missao]?.grupo === 'base' ? 0.35 : 0.9;
      Pe.girar('Head', 'y', Math.sin(t * 0.45 * nerv * 2) * 0.55 + Math.sin(t * 1.7) * 0.08 * nerv);
      Pe.girar('Spine01', 'x', Math.sin(t * 1.6) * 0.025);
      if (s.falaT > 0) { Pe.girar('Head', 'x', Math.sin(t * 7) * 0.07); Pe.girar('RightForeArm', 'z', -0.5 - Math.sin(t * 3.1) * 0.35); Pe.girar('LeftForeArm', 'z', 0.3 + Math.sin(t * 2.3) * 0.25); }
    } else if (n === 'morte' && s.medo > 0) { Pe.girar('Spine', 'x', Math.sin(t * 31) * 0.02); Pe.girar('Head', 'y', Math.sin(t * 2.2) * 0.4); }
  }
  _desenhar(P, vd) {
    let n = 0;
    for (const s of this.lista) {
      if (s.pers || !s.vis || n >= MAX || Math.hypot(s.x - P.pos.x, s.z - P.pos.z) > vd) continue;
      const k = s.baixo ? 0.78 : 1, anda = Math.min(1, s.vel / 2.5), sw = Math.sin(s.fase) * 0.55 * anda, resp = s.modo === 'segue' ? 0 : Math.sin(s.fase) * 0.012;
      _b.compose(_p.set(s.x, s.y, s.z), _q.setFromAxisAngle(_y, s.yaw), _s.set(k, k, k));
      this.mT.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.12 + resp, 0), _q.identity(), _s.set(1, 1, 1))));
      this.mH.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.58 + resp, 0.01), _q.setFromEuler(_e.set(0, Math.sin(s.fase * 0.3) * 0.25 * (1 - anda), 0)), _s)));
      this.mC.setMatrixAt(n, _m.multiplyMatrices(_b, _l.compose(_p.set(0, 1.74 + resp, 0), _q, _s)));
      for (let j = 0; j < 2; j++) { const sg = j ? 1 : -1;
        this.mA.setMatrixAt(n * 2 + j, _m.multiplyMatrices(_b, _l.compose(_p.set(0.27 * sg, 1.4 + resp, 0), _q.setFromEuler(_e.set(-sw * sg * 0.8, 0, 0.06 * sg)), _s)));
        this.mL.setMatrixAt(n * 2 + j, _m.multiplyMatrices(_b, _l.compose(_p.set(0.11 * sg, 0.82, 0), _q.setFromEuler(_e.set(sw * sg, 0, 0)), _s))); }
      this.mT.setColorAt(n, _c.set(s.roupa)); this.mH.setColorAt(n, _c.set(s.pele)); this.mC.setColorAt(n, _c.set(s.cabelo));
      this.mA.setColorAt(n * 2, _c.set(s.pele)); this.mA.setColorAt(n * 2 + 1, _c); this.mL.setColorAt(n * 2, _c.set(s.calca)); this.mL.setColorAt(n * 2 + 1, _c);
      n++;
    }
    for (const [m, c] of [[this.mT, n], [this.mH, n], [this.mC, n], [this.mA, n * 2], [this.mL, n * 2]]) { m.count = c; m.visible = c > 0; if (c) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }
    this.desenhados = n;
  }
}
