// historia-v3 — IA dos chefes novos (lote 1: Tiozão do Churrasco, Motoboy Zumbi, Locutor do Carro de Som).
// Instalados como métodos da classe Chefes (chefes.js chama this['_' + id]); usam o que já existe lá: _mover (andar/golpe/rastejar),
// _ve (linha de visão), _velJog (velocidade do jogador para a mira) e a lista de projéteis (this.chinelos, com `tipo`).
import * as THREE from 'three';

const _v = new THREE.Vector3();
function virador(a, dt) {
  return (tx, tz, k) => { const ty = Math.atan2(tx, tz); let dy = ty - a.yaw; while (dy > Math.PI) dy -= 6.283; while (dy < -Math.PI) dy += 6.283; a.yaw += dy * Math.min(1, dt * k); };
}
function parado(a) { const v = a.body.linvel(); a.body.setLinvel({ x: 0, y: Math.min(v.y, 3), z: 0 }, true); }
const temBraco = (a) => !(a.corte && a.corte.bracoE && a.corte.bracoD);
const temPernas = (a) => !(a.corte && (a.corte.pernaE || a.corte.pernaD));

export function instalarNovos(Chefes) {
  const P = Chefes.prototype;

  // ---------------------------------------------------------------- Tiozão do Churrasco: espetos em brasa em leque + brasa de perto
  P._tiozao = function (a, dt, player, D) {
    const H = a.hab, B = D.espeto, G = this.G, vira = virador(a, dt);
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt; H.brasa = (H.brasa || 0) - dt; H.fagulha = (H.fagulha || 0) - dt;
    if (a.stagger > 0) a.stagger -= dt;
    const persegue = a.state === 'chase';
    if (persegue && !H.gritou && d < 30) { H.gritou = true; H.grito = 1.0; this.sons?.gritoTiozao?.(a.body.translation()); G.historia?.aviso?.('QUEM QUER ESPETINHO?!', 1.6); }
    if (H.grito > 0) { H.grito -= dt; vira(dx, dz, 5); parado(a); return true; }
    if (H.gemido <= 0 && d < 40) { H.gemido = 5 + Math.random() * 4; this.sons?.gemidoGrande?.(a.body.translation()); }
    // fagulhas em volta dele (poucas, só perto do jogador)
    if (H.fagulha <= 0 && d < 30) { H.fagulha = 0.35; _v.set(a.x, a.y + 0.9, a.z); G.fx?.burst?.(_v, 2, 0xff8a2a, 1.2, 0.6, 0.15); }
    // brasa: colado nele queima
    if (d < D.brasa.raio && H.brasa <= 0 && !player.dead && Math.abs(player.pos.y - a.y) < 1.8) {
      H.brasa = D.brasa.cada; player.hurt(D.brasa.dano, a); G.historia?.queimar?.(1.2); this.queimaduras = (this.queimaduras || 0) + 1;
      if (!H.avisoBrasa || G.time - H.avisoBrasa > 2.5) { H.avisoBrasa = G.time; G.historia?.aviso?.('QUEIMANDO!', 1.0); this.sons?.chiadoFogo?.(player.pos); }
    }
    if (H.carga > 0) { H.carga -= dt; vira(dx, dz, 8); parado(a); if (H.carga <= 0) this._jogarEspetos(a, D, player); return true; }
    if (persegue && temBraco(a) && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random(); a.chefe.animT = { nome: 'ataque', t: G.time }; return true;
    }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };
  P._jogarEspetos = function (a, D, player) {
    const B = D.espeto, G = this.G, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const o = new THREE.Vector3(a.x + fx * 0.6 + fz * 0.25, a.y + 1.4, a.z + fz * 0.6 - fx * 0.25);
    const pv = this._velJog || { x: 0, z: 0 }; const alvo = new THREE.Vector3(player.pos.x, player.pos.y + 1.1, player.pos.z);
    for (let k = 0; k < 3; k++) { const t = alvo.distanceTo(o) / B.vel; alvo.set(player.pos.x + pv.x * t, player.pos.y + 1.1, player.pos.z + pv.z * t); }
    const base = alvo.sub(o).normalize(), hist = G.historia, self = this;
    for (let i = 0; i < B.n; i++) {
      const ang = (i - (B.n - 1) / 2) * B.abre, c = Math.cos(ang), s = Math.sin(ang);
      const dir = new THREE.Vector3(base.x * c + base.z * s, base.y, -base.x * s + base.z * c).normalize();
      this.chinelos.push({ tipo: 'espeto', alinha: true, p: o.clone(), v: dir.multiplyScalar(B.vel), t: 0, voando: true, giro: 0, dono: a, raio: 0.5,
        aoAcertar(pr, q, pl) { pl.hurt(B.dano, a); G.shake(0.3); hist?.queimar?.(B.queima); hist?.aviso?.('ESPETADO!', 1.0); self.sons?.chiadoFogo?.(q); self.acertos = (self.acertos || 0) + 1; } });
    }
    while (this.chinelos.length > 12) this.chinelos.shift();
    this.sons?.zunido?.(o); this.arremessos = (this.arremessos || 0) + 1;
  };

  // ---------------------------------------------------------------- Motoboy: buzina, investida reta, atropela; bateu = zonzo
  P._motoboy = function (a, dt, player, D) {
    const H = a.hab, B = D.investida, G = this.G, vira = virador(a, dt), body = a.body;
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    if (H.zonzo > 0) { H.zonzo -= dt; parado(a); a.phase += dt; return true; }
    if (H.buzina > 0) {
      H.buzina -= dt; vira(dx, dz, 10); parado(a);
      if (H.buzina <= 0) { // sai reto para onde o jogador vai estar
        const pv = this._velJog || { x: 0, z: 0 }, t = Math.min(1.2, d / B.vel);
        let tx = player.pos.x + pv.x * t - a.x, tz = player.pos.z + pv.z * t - a.z; const L = Math.hypot(tx, tz) || 1;
        H.dir = { x: tx / L, z: tz / L }; H.investida = B.dur; H.acertou = false; H.tInv = 0; this.sons?.ronco?.(body.translation(), B.dur);
        this.investidas = (this.investidas || 0) + 1;
      }
      return true;
    }
    if (H.investida > 0) {
      H.investida -= dt; H.tInv += dt; const v = body.linvel();
      body.setLinvel({ x: H.dir.x * B.vel, y: Math.min(v.y, 3), z: H.dir.z * B.vel }, true); vira(H.dir.x, H.dir.z, 20); a.phase += dt * 8;
      // pegou o jogador
      if (!H.acertou && !player.dead && d < 1.6 && Math.abs(player.pos.y - a.y) < 1.8) {
        H.acertou = true; player.hurt(B.dano, a); player.empurrar(H.dir.x * B.empurra, H.dir.z * B.empurra, B.pulo);
        G.shake(0.7); G.historia?.tontura?.(B.tontura, 0.5); G.historia?.aviso?.('ATROPELADO!', 1.4); this.sons?.pancada?.(player.pos);
        this.atropelos = (this.atropelos || 0) + 1; H.investida = Math.min(H.investida, 0.3); // passou por cima: freia logo depois
      }
      // bateu em algo (andou bem menos que o pedido): fica zonzo
      const real = Math.hypot(v.x, v.z);
      if (!H.acertou && H.tInv > 0.3 && real < B.vel * 0.35) { H.investida = 0; H.zonzo = B.bateu; this.sons?.pancada?.(body.translation()); G.historia?.aviso?.('O Motoboy bateu!', 1.2); this.batidas = (this.batidas || 0) + 1; }
      else if (H.investida <= 0) H.zonzo = B.zonzo;
      return true;
    }
    const persegue = a.state === 'chase';
    if (persegue && temPernas(a) && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.buzina = B.buzina; H.cd = B.intervalo + Math.random() * 1.5; this.sons?.buzina?.(body.translation()); G.historia?.aviso?.('FOM FOM!', 1.0);
      return true;
    }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoVovo?.(body.translation()); }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };

  // ---------------------------------------------------------------- Locutor: megafone chama os zumbis da região
  const FRASES = ['ATENÇÃO, PALHOÇA! CARNE FRESCA NA RUA!', 'PROMOÇÃO! UM CAÇADOR PELO PREÇO DE DOIS!', 'ALÔ, ALÔ, VIZINHANÇA! TEM GENTE VIVA AQUI!',
    'É HOJE! É AGORA! VEM PRA CÁ, PESSOAL!'];
  P._locutor = function (a, dt, player, D) {
    const H = a.hab, B = D.megafone, G = this.G, vira = virador(a, dt);
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    if (H.carga > 0) { H.carga -= dt; vira(dx, dz, 6); parado(a); if (H.carga <= 0) this._anuncio(a, D, player); return true; }
    const persegue = a.state === 'chase';
    if (persegue && H.cd <= 0 && d < B.alcance && !player.dead) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random() * 2; this.sons?.microfonia?.(a.body.translation()); return true;
    }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoGrande?.(a.body.translation()); }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };
  P._anuncio = function (a, D, player) {
    const B = D.megafone, G = this.G, Z = G.zombies, p = a.body.translation(), H = a.hab;
    H.frase = ((H.frase ?? -1) + 1) % FRASES.length;
    G.historia?.aviso?.(FRASES[H.frase], 2.2); this.sons?.megafone?.(p, 2.0);
    Z.noise({ x: p.x, z: p.z }, B.raio); // todos num raio de 90 m vêm para cá
    // mais alguns "de longe" (fora da tela, 25–35 m dele), até o máximo por luta; já chegam correndo atrás do jogador
    let n = 0; H.chamados = H.chamados || 0;
    for (let k = 0; k < B.chama && H.chamados < B.max && Z.list.length < Z.max + 10; k++) {
      const ang = Math.random() * 6.283, r = 25 + Math.random() * 10, z = Z._make(p.x + Math.cos(ang) * r, p.z + Math.sin(ang) * r);
      z.state = 'noise'; z.target = { x: player.pos.x, z: player.pos.z }; Z.list.push(z); H.chamados++; n++;
    }
    // quem está na frente e perto fica tonto com o grito
    const dx = player.pos.x - p.x, dz = player.pos.z - p.z, d = Math.hypot(dx, dz) || 1, frente = (dx * Math.sin(a.yaw) + dz * Math.cos(a.yaw)) / d;
    if (d < B.perto && frente > 0.3 && !player.dead) { G.historia?.tontura?.(B.tontura, 0.6); G.shake(0.4); }
    this.anuncios = (this.anuncios || 0) + 1; this.chamados = (this.chamados || 0) + n;
  };

  // ---------------------------------------------------------------- Pescador da Pinheira: rede em arco, prende o jogador
  P._pescador = function (a, dt, player, D) {
    const H = a.hab, B = D.rede, G = this.G, vira = virador(a, dt);
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    if (H.carga > 0) { H.carga -= dt; vira(dx, dz, 8); parado(a); if (H.carga <= 0) this._jogarRede(a, D, player); return true; }
    const persegue = a.state === 'chase', preso = G.historia?.presoT > 0;
    if (persegue && !preso && temBraco(a) && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random() * 1.5; a.chefe.animT = { nome: 'ataque', t: G.time }; this.sons?.gemidoGrande?.(a.body.translation()); return true;
    }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoGrande?.(a.body.translation()); }
    // jogador preso: vem correndo bater
    this._mover(a, dt, player, preso ? { ...D, perseguir: D.perseguir * 1.4 } : D, dx, dz, d, vira);
    return true;
  };
  P._jogarRede = function (a, D, player) {
    const B = D.rede, G = this.G, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw), hist = G.historia, self = this;
    const o = new THREE.Vector3(a.x + fx * 0.6, a.y + 1.6, a.z + fz * 0.6);
    const pv = this._velJog || { x: 0, z: 0 }; let tx = player.pos.x, tz = player.pos.z;
    for (let k = 0; k < 3; k++) { const t = Math.hypot(tx - o.x, tz - o.z) / B.vel; tx = player.pos.x + pv.x * t; tz = player.pos.z + pv.z * t; }
    const L = Math.hypot(tx - o.x, tz - o.z) || 1, t = L / B.vel, g = 6, vy = ((player.pos.y + 1.0 - o.y) + 0.5 * g * t * t) / t; // arco que chega no peito
    this.chinelos.push({ tipo: 'rede', p: o, v: new THREE.Vector3((tx - o.x) / L * B.vel, vy, (tz - o.z) / L * B.vel), grav: g, t: 0, voando: true, giro: 0, dono: a, raio: 0.9,
      aoAcertar(pr, q, pl) { pl.hurt(B.dano, a); hist?.prender?.(B.preso); hist?.aviso?.('PRESO NA REDE!', 1.4); self.sons?.rede?.(q); self.acertos = (self.acertos || 0) + 1; } });
    while (this.chinelos.length > 12) this.chinelos.shift();
    this.sons?.zunido?.(o); this.arremessos = (this.arremessos || 0) + 1;
  };

  // ---------------------------------------------------------------- Surfista da Guarda: desliza na prancha pela rua e derruba
  P._surfista = function (a, dt, player, D) {
    const H = a.hab, B = D.prancha, G = this.G, vira = virador(a, dt), body = a.body;
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    this._prancha(a, H.surfa > 0 || H.rema > 0);
    if (H.zonzo > 0) { H.zonzo -= dt; parado(a); return true; }
    if (H.rema > 0) {
      H.rema -= dt; vira(dx, dz, 8); parado(a);
      if (H.rema <= 0) { H.surfa = B.dur; H.acertou = false; H.tS = 0; H.ang = Math.atan2(dx, dz); this.sons?.onda?.(body.translation(), B.dur); this.surfadas = (this.surfadas || 0) + 1; }
      return true;
    }
    if (H.surfa > 0) {
      H.surfa -= dt; H.tS += dt; const v = body.linvel();
      // vira devagar para o jogador (dá para desviar de lado)
      let da = Math.atan2(dx, dz) - H.ang; while (da > Math.PI) da -= 6.283; while (da < -Math.PI) da += 6.283;
      if (!H.acertou) H.ang += Math.max(-B.curva * dt, Math.min(B.curva * dt, da));
      const ux = Math.sin(H.ang), uz = Math.cos(H.ang);
      body.setLinvel({ x: ux * B.vel, y: Math.min(v.y, 3), z: uz * B.vel }, true); a.yaw = H.ang; a.phase += dt;
      if (!H.acertou && !player.dead && d < 1.7 && Math.abs(player.pos.y - a.y) < 1.8) {
        H.acertou = true; player.hurt(B.dano, a); player.empurrar(ux * B.empurra, uz * B.empurra, B.pulo);
        G.shake(0.8); G.historia?.tontura?.(B.derruba, B.lento); G.historia?.derrubar?.(B.derruba); G.historia?.aviso?.('DERRUBADO!', 1.4); this.sons?.pancada?.(player.pos);
        this.derrubadas = (this.derrubadas || 0) + 1; H.surfa = Math.min(H.surfa, 0.4);
      }
      const real = Math.hypot(v.x, v.z);
      if (!H.acertou && H.tS > 0.3 && real < B.vel * 0.35) { H.surfa = 0; H.zonzo = B.caiu; this.sons?.pancada?.(body.translation()); G.historia?.aviso?.('O Surfista caiu da prancha!', 1.2); this.quedas = (this.quedas || 0) + 1; }
      else if (H.surfa <= 0) H.zonzo = 0.6;
      return true;
    }
    const persegue = a.state === 'chase';
    if (persegue && temPernas(a) && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.rema = B.rema; H.cd = B.intervalo + Math.random() * 1.5; this.sons?.aloha?.(body.translation()); G.historia?.aviso?.('ALOHA!', 1.0); return true;
    }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoGrande?.(body.translation()); }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };
  // prancha: uma malha (só um surfista por vez), debaixo dos pés
  P._prancha = function (a, on) {
    let M = this.mPrancha;
    if (!M && !on) return;
    if (!M) {
      const g = new THREE.BoxGeometry(0.52, 0.07, 2.0), cor = new Float32Array(g.attributes.position.count * 3), pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) { const z = pos.getZ(i), faixa = Math.abs(pos.getX(i)) < 0.06; const c = faixa ? [0.1, 0.55, 0.55] : [0.93, 0.92, 0.86];
        cor.set(c, i * 3); if (Math.abs(z) > 0.99) pos.setX(i, pos.getX(i) * 0.45); } // bico e rabeta finos
      g.setAttribute('color', new THREE.BufferAttribute(cor, 3)); g.computeVertexNormals();
      M = this.mPrancha = new THREE.Mesh(g, this.mat); M.castShadow = false; this.G.scene.add(M);
    }
    M.visible = !!on && !a.dead; if (!M.visible) return;
    M.position.set(a.x, a.y + 0.06, a.z); M.rotation.set(0, a.yaw, 0);
  };

  // ---------------------------------------------------------------- Cobrador do Ônibus: "PASSAGEM!", rouba e foge; matar devolve
  P._cobrador = function (a, dt, player, D) {
    const H = a.hab, B = D.roubo, G = this.G, vira = virador(a, dt), body = a.body;
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    if (!H.casa) H.casa = { x: a.x, z: a.z };
    if (H.foge > 0 && !a.rasteja) {
      H.foge -= dt; const v = body.linvel();
      let ux = -dx / d, uz = -dz / d; const cx = H.casa.x - a.x, cz = H.casa.z - a.z, dc = Math.hypot(cx, cz);
      if (dc > B.area * 0.6) { const k = Math.min(1, (dc - B.area * 0.6) / (B.area * 0.4)); ux = ux * (1 - k) + cx / dc * k; uz = uz * (1 - k) + cz / dc * k; const L = Math.hypot(ux, uz) || 1; ux /= L; uz /= L; }
      body.setLinvel({ x: ux * B.foge, y: Math.min(v.y, 3), z: uz * B.foge }, true); vira(ux, uz, 8); a.phase += dt * 6;
      if (!H.riso || G.time - H.riso > 4) { H.riso = G.time; this.sons?.risada?.(body.translation()); }
      if (H.foge <= 0) H.cd = 2;
      return true;
    }
    const persegue = a.state === 'chase';
    if (persegue && !H.roubo && H.cd <= 0 && d < B.alcance && temBraco(a) && !player.dead && Math.abs(player.pos.y - a.y) < 1.8) {
      const it = this._roubar(a);
      H.cd = 3;
      if (it) { H.roubo = it; H.foge = B.tempo; G.historia?.roubado?.(it); this.sons?.passagem?.(body.translation()); G.historia?.aviso?.('PASSAGEM!', 1.6); this.roubos = (this.roubos || 0) + 1; return true; }
    }
    if (H.gemido <= 0 && d < 40) { H.gemido = 6 + Math.random() * 4; this.sons?.gemidoVovo?.(body.translation()); }
    // com o roubo no bolso ele não vem mais atrás: fica rondando longe
    if (H.roubo && !a.rasteja && d < 12) { H.foge = 4; return true; }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };
  const PRIOR = ['municao', 'medico', 'comida', 'explosivo', 'material', 'ferramenta', 'acessorio'];
  P._roubar = function (a) {
    const G = this.G, inv = G.invUI && G.invUI.inv; if (!inv) return null; const P0 = G.player, naMao = P0.fogo && P0.fogo.uid;
    let melhor = -1, nota = 1e9;
    inv.slots.forEach((s, i) => { if (!s || (s.uid && s.uid === naMao)) return; const d = inv.def(s.id); if (!d) return; const k = PRIOR.indexOf(d.cat); const n = k < 0 ? 50 : k; if (n < nota) { nota = n; melhor = i; } });
    if (melhor < 0) return null;
    const out = inv.removeAt(melhor); if (out) out.nome = inv.def(out.id)?.name || out.id; return out;
  };

  // ---------------------------------------------------------------- Fortão da Academia: entulho e anilhas em arco; a queda espalha
  P._fortao = function (a, dt, player, D) {
    const H = a.hab, B = D.arremesso, G = this.G, vira = virador(a, dt);
    const dx = player.pos.x - a.x, dz = player.pos.z - a.z, d = Math.hypot(dx, dz) || 1;
    H.cd -= dt; H.golpe -= dt; H.gemido -= dt;
    if (a.stagger > 0) a.stagger -= dt;
    const persegue = a.state === 'chase';
    if (persegue && !H.gritou && d < 30) { H.gritou = true; H.grito = 1.2; this.sons?.gritoTiozao?.(a.body.translation()); G.historia?.aviso?.('SÓ MAIS UMA SÉRIE!', 1.6); }
    if (H.grito > 0) { H.grito -= dt; vira(dx, dz, 5); parado(a); return true; }
    if (H.gemido <= 0 && d < 40) { H.gemido = 5 + Math.random() * 4; this.sons?.gemidoGrande?.(a.body.translation()); }
    if (H.carga > 0) { H.carga -= dt; vira(dx, dz, 6); parado(a); if (H.carga <= 0) this._arremessar(a, D, player); return true; }
    if (persegue && temBraco(a) && H.cd <= 0 && d < B.alcance && d > B.minimo && !player.dead && this._ve(a, player)) {
      H.carga = B.carga; H.cd = B.intervalo + Math.random() * 1.5; a.chefe.animT = { nome: 'ataque', t: G.time }; return true;
    }
    this._mover(a, dt, player, D, dx, dz, d, vira);
    return true;
  };
  P._arremessar = function (a, D, player) {
    const B = D.arremesso, G = this.G, H = a.hab, hist = G.historia, self = this, fx = Math.sin(a.yaw), fz = Math.cos(a.yaw);
    const tipo = (H.qual = ((H.qual || 0) + 1) % 2) ? 'anilha' : 'entulho';
    const o = new THREE.Vector3(a.x + fx * 0.7, a.y + 2.1, a.z + fz * 0.7);
    const pv = this._velJog || { x: 0, z: 0 }; let tx = player.pos.x, tz = player.pos.z;
    for (let k = 0; k < 3; k++) { const t = Math.hypot(tx - o.x, tz - o.z) / B.vel; tx = player.pos.x + pv.x * t; tz = player.pos.z + pv.z * t; }
    const L = Math.hypot(tx - o.x, tz - o.z) || 1, t = L / B.vel, g = 9, vy = ((player.pos.y + 0.9 - o.y) + 0.5 * g * t * t) / t;
    const solta = (pr) => { // onde cai: espalha (dano menor) — quem estiver perto leva
      const q = player.pos, dd = Math.hypot(q.x - pr.p.x, q.z - pr.p.z); G.shake(0.35, pr.p); self.sons?.pancada?.(pr.p);
      _v.copy(pr.p); G.fx?.burst?.(_v, 8, 0x8d8a84, 3, 0.5, 1);
      if (!pr.acertou && dd < B.area && !player.dead) { pl0(B.areaDano * (1 - 0.5 * dd / B.area), (q.x - pr.p.x) / (dd || 1), (q.z - pr.p.z) / (dd || 1)); self.respingos = (self.respingos || 0) + 1; }
    };
    const pl0 = (dano, ux, uz) => { player.hurt(Math.round(dano), a); player.empurrar(ux * B.empurra, uz * B.empurra, 2); };
    this.chinelos.push({ tipo, p: o, v: new THREE.Vector3((tx - o.x) / L * B.vel, vy, (tz - o.z) / L * B.vel), grav: g, t: 0, voando: true, giro: Math.random() * 6, dono: a, raio: 0.6,
      aoAcertar(pr, q, pl) { pr.acertou = true; pl.hurt(B.dano, a); G.shake(0.6); hist?.aviso?.(tipo === 'anilha' ? 'ANILHADA!' : 'ENTULHO!', 1.2); self.sons?.pancada?.(q); self.acertos = (self.acertos || 0) + 1; },
      aoPousar: solta });
    while (this.chinelos.length > 12) this.chinelos.shift();
    this.sons?.zunido?.(o); this.arremessos = (this.arremessos || 0) + 1; this.tipos = (this.tipos || '') + tipo[0];
  };
}
