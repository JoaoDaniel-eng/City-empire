// sinuca.js — Sinuca bola 8 simplificado + física avançada (v1.7.0 LOCAL).
// Lógica pura, estado JSON serializável e determinístico (mesma engine JS;
// determinismo bit-exato multiplataforma NÃO é garantido em JS puro —
// Math.exp/pow/hypot variam entre engines; ver README v1.7.0).
//
// ATRIBUIÇÃO / LICENÇAS (Fase 0): os resolvedores de física desta versão
// foram REIMPLEMENTADOS em JS idiomático, nas unidades do jogo, a partir
// das fórmulas publicadas na literatura e nos projetos OpenBilliards
// (Meta Platforms, Inc. and affiliates — licença MIT) e pooltool
// (Copyright (c) Evan Kiefl and contributors — Apache License 2.0), do
// qual os resolvedores do OpenBilliards derivam. Trechos adaptados dessas
// fórmulas foram MODIFICADOS para o Capotou em 2026 (Apache 2.0 §4b).
// Textos completos das licenças e do NOTICE em THIRD_PARTY_NOTICES.md na
// raiz do projeto e na tela "Créditos / Sobre" dentro do jogo (arquivo
// único). Citação científica: Kiefl (2024), JOSS 9(101), 7301,
// doi:10.21105/joss.07301. Nenhuma marca OpenBilliards/pooltool é usada
// como nome do jogo nem sugere endosso. Fonte citada por função abaixo.
//
// GEOMETRIA (unidades próprias): mesa 360×640, tabela (rail) de 40 em volta.
// O retângulo entre as faces das tabelas é 280×560 (2:1 exato), então o
// mapeamento pra cena 3D é ISOTRÓPICO: 1 unidade = 1,14m/280 ≈ 4,07 mm
// (feltro físico 1,14×2,28 m). Bola R=8 un. (Ø ≈ 65 mm), área de centros
// x∈[48,312], y∈[48,592]. Origem no canto superior esquerdo, x pra
// direita, y pra BAIXO (tela). Ângulo de tacada: 0 = +x, positivo gira em
// direção a +y. Caçapas nos cantos do retângulo das tabelas e no meio das
// laterais, com "mandíbulas" (jaw circles) nas bocas — a bola pode raspar
// na mandíbula e sair (mesmo resolvedor da tabela, normal radial).
//
// FÍSICA AVANÇADA v1.7.0 (modelo clássico de bola sólida, I = 2/5·m·R²;
// plano em docs/fisica-avancada-auditoria-plano.md, Fases 0–5; Fase 6
// massé/elevação NÃO implementada — decisão pendente do Daniel):
// - Estado da bola: {x,y,vx,vy, wx,wy,wz, pocketed} — wx,wy = rotação
//   horizontal (follow/draw/rolamento), wz = giro vertical (english).
//   Sem z/vz: sem jump, sem massé aéreo, sem bola no ar.
// - Timestep fixo de 1/480 s com acumulador + CCD bola-bola dentro do
//   subpasso (tempo exato de contato por quadrática p/ pares próximos):
//   contato resolvido no instante exato, sem penetração nem troca de
//   sinal do throw em alta velocidade.
// - Feltro em 3 regimes (pooltool/OpenBilliards, evolve.rs): DESLIZAMENTO
//   μs≈0,20 (slideAccel=480 un/s²) oposto ao deslizamento do ponto de
//   contato; ROLAMENTO Coulomb puro (sem termo viscoso) rollDecel=75
//   un/s² (μr≈0,031 — compromisso de ritmo p/ mesa curta: o real 0,01
//   faria a tacada durar ~28 s; 75 é o topo da faixa 55–75 do plano,
//   escolhido p/ manter o ritmo jogável e a parada previsível v²);
//   giro lateral wz com decaimento LINEAR α=10,9 rad/s² (spinning,
//   u_sp de Kiefl) com clamp em zero. Spinning residual NÃO segura a
//   tacada: ballsMoving ignora wz sozinho (só translação/deslizamento).
// - Bola-bola: impulso de massas iguais, restituição 0,96, momento
//   exato; throw de Alciatore (TP A-5/A-14 via pooltool ball_ball.rs)
//   μ(v)=0,009951+0,108·exp(−1,088·v_ms), regimes stick/slip com teto
//   1/7 do deslizamento superficial (gearing english cancela o throw),
//   Δω coerente nas duas bolas.
// - Tabela Han 2005 c/ correções de Kiefl (pooltool cushion.rs):
//   contato no nariz acima do centro (sinθ=0,27), regimes grip/slip,
//   e0=0,82, μ_tabela=0,19; follow/draw e english afetam o rebote.
//   Mandíbulas usam o MESMO resolvedor com normal radial.
// - Caçapas SEM sucção: geometria de boca/mandíbula + captura por
//   posição, velocidade e ângulo de entrada; generosidade casual num
//   parâmetro só (pocketForgiveness).
// - Tacada com squirt por endmass (Alciatore TP A-31 via pooltool
//   strike.rs): ψ(a)≈1,8° no english máximo, direção inicial desviando
//   pro lado oposto do efeito; mira (aimGuide) mira no ângulo efetivo e
//   desenha a seta do alvo já com o throw estimado; predictShot herda
//   tudo (mesmo strikeCue/stepper — a mira É o mesmo modelo).
// - Registro de sessão em createShot {versão física, ângulo, power,
//   spin, posições iniciais} p/ replay/depuração. A sinuca NÃO é online
//   (só o Capote é, por código de sala); se um dia for, o desenho é o
//   SERVIDOR simular com este mesmo sinuca.js em Node e devolver
//   eventos/estado — nada de confiar em re-simulação cruzada bit-exata.
//
// Regras simplificadas (inalteradas): mesa aberta até encaçapar a 1ª bola
// (define lisas/listradas); falta = encaçapar a branca, não acertar bola,
// acertar primeiro bola do grupo errado (ou a 8 com mesa aberta); falta
// passa a vez e dá bola na mão; encaçapar bola do próprio grupo sem falta
// continua jogando; bola 8 só depois de limpar o grupo — 8 cedo, 8 com
// falta ou 8+scratch = derrota. Sem regra de tabela após contato.

import { nextRandom } from './rng.js';

export const TABLE_W = 360;
export const TABLE_H = 640;
export const RAIL = 40;
export const BALL_R = 8;
export const POCKET_R = 14;
export const TABLE = { W: TABLE_W, H: TABLE_H, rail: RAIL, ballR: BALL_R, pocketR: POCKET_R };

// Geometria compartilhada com a cena 3D (transform único, isotrópico).
export const POOL_GEOM = {
  cushionW: TABLE_W - RAIL * 2,          // 280 un. entre faces laterais
  cushionH: TABLE_H - RAIL * 2,          // 560 un. entre faces de fundo
  centerX: TABLE_W / 2, centerY: TABLE_H / 2,
  mouthHalf: 23,                          // meia-abertura da boca da caçapa
  jawR: 3,                              // raio das mandíbulas
};

export const PHYSICS_VERSION = 'fisica-1.7.0';
export const UNIT_M = 1.14 / 280; // 1 un. ≈ 4,07 mm (feltro 1,14×2,28 m)

export const PHYSICS = {
  dt: 1 / 480,                 // timestep fixo (CCD dentro do subpasso)
  restitutionBall: 0.96,       // bola-bola (literatura: 0,95)
  slideAccel: 480,             // deslizamento μs≈0,20 (un/s²)
  rollDecel: 75,               // rolamento Coulomb puro μr≈0,031 (un/s²)
  spinDecayAlpha: 10.9,        // decaimento LINEAR do wz (rad/s², Kiefl)
  railE0: 0.82,                // restituição da tabela Han (e0)
  railMu: 0.19,                // atrito bola-tabela (Han/Kiefl)
  railSinTheta: 0.27,          // contato acima do centro: sinθ (Han)
  pocketForgiveness: 1.0,      // generosidade casual da caçapa (1 parâmetro)
  squirtMaxDeg: 1.8,           // squirt no english máximo |a|=0,5 (TP A-31)
  stopSpeed: 7,                // abaixo disso (rolando) a bola para de vez
  maxSpeed: 1900,
};

/** μ(v) do throw entre bolas — Alciatore TP A-5/A-14 via pooltool
 *  (ball_ball.rs, Apache 2.0, adaptado): v = velocidade superficial
 *  relativa no contato em m/s. Cai de ~0,118 (v→0) a ~0,01 (v alto). */
export function throwMu(vMs) {
  return 0.009951 + 0.108 * Math.exp(-1.088 * Math.max(0, vMs));
}

/** Ângulo de squirt ψ(a) em radianos — endmass do taco, Alciatore
 *  TP A-31 via pooltool (strike.rs, Apache 2.0, adaptado p/ calibração
 *  casual): ψ(0,5)=squirtMaxDeg, forma atan (cresce e satura). */
export function squirtAngle(a) {
  const k = Math.tan((PHYSICS.squirtMaxDeg * Math.PI) / 180) / 0.5;
  return Math.atan(k * a); // sinal de `a`; direção desvia p/ o oposto
}

/** Raio efetivo de captura da caçapa (un.) p/ velocidade e alinhamento
 *  de entrada: encolhe com a velocidade (bola rápida mal centrada bate
 *  na mandíbula e sai) e com entrada tangencial. Sem sucção — é só o
 *  critério de captura sobre a geometria boca/mandíbula existente.
 *  `toward` = cosseno entre velocidade e direção ao centro da caçapa. */
export function pocketCaptureRadius(speed, toward = 1) {
  const base = Math.max(8.5, Math.min(15.5, 16.5 - speed * 0.0042));
  const angleFactor = 0.6 + 0.4 * Math.max(0, Math.min(1, toward));
  return base * angleFactor * PHYSICS.pocketForgiveness;
}

/** Velocidade inicial da branca a partir da força normalizada 0..1. */
export function cueSpeed(power) {
  const p = Math.max(0, Math.min(1, power));
  return 70 + 1830 * Math.pow(p, 1.55);
}

const BALL_COLORS = { 1: '#f7c948', 2: '#2456c8', 3: '#d92b2b', 4: '#6d2fa0', 5: '#f07f13', 6: '#1d8a4e', 7: '#8a2b2b', 8: '#191919' };
export function ballColor(id) { return id === 0 ? '#ffffff' : BALL_COLORS[id > 8 ? id - 8 : id] || '#fff'; }
export function groupOf(id) {
  if (id >= 1 && id <= 7) return 'lisas';
  if (id >= 9 && id <= 15) return 'listradas';
  return null;
}

export function pockets() {
  const { W, H, rail } = TABLE;
  return [
    { x: rail, y: rail, corner: true }, { x: W - rail, y: rail, corner: true },
    { x: rail, y: H / 2, corner: false }, { x: W - rail, y: H / 2, corner: false },
    { x: rail, y: H - rail, corner: true }, { x: W - rail, y: H - rail, corner: true },
  ];
}
export const POCKETS = pockets();

// Mandíbulas: círculos nas pontas das tabelas que formam a boca da caçapa.
export function pocketJaws() {
  const { W, H, rail } = TABLE;
  const m = POOL_GEOM.mouthHalf;
  const jaws = [];
  for (const p of pockets()) {
    if (p.corner) {
      const sx = p.x < W / 2 ? 1 : -1, sy = p.y < H / 2 ? 1 : -1;
      jaws.push({ x: p.x + sx * m, y: p.y }, { x: p.x, y: p.y + sy * m });
    } else {
      jaws.push({ x: p.x, y: p.y - m }, { x: p.x, y: p.y + m });
    }
  }
  return jaws;
}
const JAWS = pocketJaws();

function freshBall(id, x, y) {
  return { id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocketed: false };
}

export function rackBalls() {
  const balls = [freshBall(0, TABLE.W / 2, TABLE.H * 0.72)];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7];
  const r = TABLE.ballR, apexX = TABLE.W / 2, apexY = TABLE.H * 0.30;
  let k = 0;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++)
      balls.push(freshBall(order[k++],
        apexX + (i - row / 2) * (r * 2),
        apexY - row * (r * Math.sqrt(3))));
  return balls;
}

export function createPoolState({ players = [{ name: 'Você' }, { name: 'Seu Nestor', isBot: true }] } = {}) {
  return {
    game: 'sinuca',
    phase: 'jogando', // 'jogando' | 'fim'
    balls: rackBalls(),
    turn: 0,
    groups: [null, null], // [grupo do jogador 0, grupo do jogador 1] | mesa aberta
    ballInHand: false,
    winner: null,
    shotCount: 0,
    players: players.map((p, i) => ({ id: p.id ?? `p${i}`, name: p.name ?? `Jogador ${i + 1}`, isBot: !!p.isBot })),
    log: [],
  };
}

export function ballsMoving(balls) {
  // Spinning residual (wz sozinho, bola parada girando) NÃO segura a
  // tacada — com decaimento linear de 10,9 rad/s² ele duraria segundos.
  // Conta translação e deslizamento horizontal (draw/follow com v≈0
  // ainda vai gerar movimento pelo atrito do feltro).
  return balls.some((b) => {
    if (b.pocketed) return false;
    if (b.vx !== 0 || b.vy !== 0) return true;
    const ux = -BALL_R * (b.wy || 0), uy = BALL_R * (b.wx || 0);
    return Math.hypot(ux, uy) > 2;
  });
}

function ensureSpin(b) {
  if (b.wx === undefined) { b.wx = 0; b.wy = 0; b.wz = 0; }
}

/**
 * Aplica a tacada na branca: velocidade pela força e rotação pelo ponto de
 * contato spin={a,b} (a=lateral direita +, b=superior +, em raios da bola,
 * limitado ao círculo de miscue 0,5). Sem spin = tacada no centro (a bola
 * desliza e depois rola, como no real).
 */
export function strikeCue(cue, angle, power, spin = null) {
  ensureSpin(cue);
  let a = spin ? (spin.a || 0) : 0;
  let b = spin ? (spin.b || 0) : 0;
  const m = Math.hypot(a, b);
  if (m > 0.5) { a *= 0.5 / m; b *= 0.5 / m; }
  const speed = cueSpeed(power) * (1 - 0.12 * (a * a + b * b) / 0.25);
  // Squirt (TP A-31): com english a branca sai desviada pro lado OPOSTO
  // do efeito — a>0 (direita) desvia pra esquerda do ângulo mirado.
  const squirt = squirtAngle(a);
  const effAngle = angle - squirt;
  const fx = Math.cos(effAngle), fy = Math.sin(effAngle);
  const rx = -Math.sin(angle), ry = Math.cos(angle); // direita de quem mira
  cue.vx = fx * speed; cue.vy = fy * speed;
  // ω horizontal ao longo do eixo "direita": b=0,4 => rolamento puro imediato
  const wFollow = (2.5 * b * speed) / BALL_R;
  cue.wx = rx * wFollow; cue.wy = ry * wFollow;
  cue.wz = (2.5 * a * speed) / BALL_R;
  return { speed, a, b, squirt, effectiveAngle: effAngle };
}

/**
 * Um subpasso de física (muta as bolas, devolve eventos).
 * events: {type:'hit',a,b,impact} {type:'rail',id,impact} {type:'pocket',id}
 * dt maior que o timestep fixo é subdividido automaticamente.
 */
export function stepPhysics(balls, dt) {
  const events = [];
  let remaining = dt;
  while (remaining > 1e-12) {
    const h = Math.min(PHYSICS.dt, remaining);
    substep(balls, h, events);
    remaining -= h;
  }
  return events;
}

/** Avança exatamente `seconds` em subpassos fixos (sem acumulador). */
export function advancePhysics(balls, seconds) {
  return stepPhysics(balls, seconds);
}

function substep(balls, dt, events) {
  const { W, H, rail, ballR } = TABLE;
  const minX = rail + ballR, maxX = W - rail - ballR;
  const minY = rail + ballR, maxY = H - rail - ballR;
  const mouth = POOL_GEOM.mouthHalf;

  for (const b of balls) {
    if (b.pocketed) continue;
    ensureSpin(b);
    integrateFriction(b, dt);
  }

  // Movimento com CCD bola-bola: avança até o instante EXATO do próximo
  // contato (quadrática p/ pares próximos), resolve, continua o resto do
  // subpasso. Sem penetração => normal exata, throw sem troca de sinal
  // em alta velocidade. 480 Hz mantido; só pares próximos pagam a conta.
  let remaining = dt;
  let guard = 0;
  while (remaining > 1e-12 && guard++ < 96) {
    const hit = earliestBallContact(balls, remaining);
    const advance = hit ? Math.min(hit.t, remaining) : remaining;
    if (advance > 0) {
      for (const b of balls) {
        if (b.pocketed) continue;
        b.x += b.vx * advance; b.y += b.vy * advance;
      }
      remaining -= advance;
    }
    if (!hit) break;
    resolveBallBall(hit.a, hit.b, events);
    if (advance === 0 && remaining > 1e-12) {
      // Contato em t=0 resolvido (velocidade normal já separando);
      // o próximo scan avança o tempo — guard evita laço infinito.
      continue;
    }
  }
  if (remaining > 1e-12) {
    // Guard estourado (cluster extremo): avança o resto e resolve
    // sobreposições pelo caminho clássico — nunca trava nem explode.
    for (const b of balls) {
      if (b.pocketed) continue;
      b.x += b.vx * remaining; b.y += b.vy * remaining;
    }
    resolveOverlaps(balls, events);
  }

  for (const b of balls) {
    if (b.pocketed) continue;
    // Caçapas SEM sucção: captura por posição dentro do raio efetivo
    // (velocidade + ângulo de entrada); fora dele quem decide é a
    // geometria da boca/mandíbula abaixo.
    let captured = false;
    const sp = Math.hypot(b.vx, b.vy);
    for (const pk of POCKETS) {
      const dx = pk.x - b.x, dy = pk.y - b.y;
      const d = Math.hypot(dx, dy);
      if (d > POCKET_R + 4) continue;
      const toward = sp > 0 && d > 0.01 ? (b.vx * dx + b.vy * dy) / (sp * d) : 1;
      if (toward < -0.2 && d > 7) continue; // saindo da boca: não captura
      if (d < pocketCaptureRadius(sp, toward)) {
        b.pocketed = true; b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; b.wz = 0;
        events.push({ type: 'pocket', id: b.id });
        captured = true;
        break;
      }
    }
    if (captured) continue;

    // Mandíbulas da boca: mesmo resolvedor Han da tabela, normal radial
    // (n = direção da bola pro centro da mandíbula, pra onde ela entra).
    for (const j of JAWS) {
      const dx = b.x - j.x, dy = b.y - j.y;
      const min = ballR + POOL_GEOM.jawR;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0) {
        const d = Math.sqrt(d2), ux = dx / d, uy = dy / d;
        b.x = j.x + ux * min; b.y = j.y + uy * min;
        resolveCushion(b, -ux, -uy, events);
      }
    }

    // Tabelas: só fora das bocas das caçapas (sem parede invisível).
    const nearSidePocket = Math.abs(b.y - H / 2) < mouth;
    const nearEndPocketY = b.y < rail + mouth || b.y > H - rail - mouth;
    const nearEndPocketX = b.x < rail + mouth || b.x > W - rail - mouth;
    if (b.x < minX && !nearSidePocket && !nearEndPocketY) {
      b.x = minX; resolveCushion(b, -1, 0, events);
    } else if (b.x > maxX && !nearSidePocket && !nearEndPocketY) {
      b.x = maxX; resolveCushion(b, 1, 0, events);
    }
    if (b.y < minY && !nearEndPocketX) {
      b.y = minY; resolveCushion(b, 0, -1, events);
    } else if (b.y > maxY && !nearEndPocketX) {
      b.y = maxY; resolveCushion(b, 0, 1, events);
    }
    // Segurança absoluta: nunca escapar da mesa pelas bocas.
    if (b.x < rail - 6) { b.x = rail - 6; if (b.vx < 0) b.vx = -b.vx * 0.5; }
    if (b.x > W - rail + 6) { b.x = W - rail + 6; if (b.vx > 0) b.vx = -b.vx * 0.5; }
    if (b.y < rail - 6) { b.y = rail - 6; if (b.vy < 0) b.vy = -b.vy * 0.5; }
    if (b.y > H - rail + 6) { b.y = H - rail + 6; if (b.vy > 0) b.vy = -b.vy * 0.5; }
  }
}

// CCD: menor t ∈ [0, dt] em que dois centros ficam a 2R se aproximando.
// Quadrática |d + rv·t|² = (2R)²; broadphase por distância alcançável.
function earliestBallContact(balls, dt) {
  const min = BALL_R * 2, min2 = min * min;
  let best = null;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.pocketed) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const reach = min + (Math.abs(rvx) + Math.abs(rvy)) * dt;
      if (dx > reach || dx < -reach || dy > reach || dy < -reach) continue;
      const d2 = dx * dx + dy * dy;
      const approaching = dx * rvx + dy * rvy;
      if (d2 <= min2) {
        // Já tocando/sobrepostas: contato agora se aproximando (ou
        // sobreposição real, que precisa separar mesmo sem aproximação).
        if (approaching < -1e-9 || d2 < (min - 0.02) * (min - 0.02)) {
          if (!best || 0 < best.t) best = { t: 0, a, b };
        }
        continue;
      }
      if (approaching >= 0) continue;
      const qa = rvx * rvx + rvy * rvy;
      if (qa < 1e-12) continue;
      const qb = 2 * approaching;
      const qc = d2 - min2;
      const disc = qb * qb - 4 * qa * qc;
      if (disc < 0) continue;
      const t = (-qb - Math.sqrt(disc)) / (2 * qa);
      if (t < 0 || t > dt) continue;
      if (!best || t < best.t) best = { t, a, b };
    }
  }
  return best;
}

// Resolve um contato bola-bola no instante exato: impulso normal de
// massas iguais (momento exato) + throw Alciatore μ(v) stick/slip.
function resolveBallBall(a, b, events) {
  const min = BALL_R * 2;
  let dx = b.x - a.x, dy = b.y - a.y;
  let d = Math.hypot(dx, dy), nx, ny;
  if (d < 1e-9) {
    const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
    const rm = Math.hypot(rvx, rvy);
    if (rm > 0) { nx = rvx / rm; ny = rvy / rm; } else { nx = 1; ny = 0; }
    d = 0;
  } else { nx = dx / d; ny = dy / d; }
  if (d < min) { // separa sobreposição residual (spawn/cluster)
    const overlap = (min - d) / 2;
    a.x -= nx * overlap; a.y -= ny * overlap;
    b.x += nx * overlap; b.y += ny * overlap;
  }
  const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn >= 0) {
    // Raspão sem aproximação normal neste instante: registra o contato
    // (senão vira falta injusta de "não acertou nenhuma bola").
    if (Math.hypot(rvx, rvy) > 25)
      events.push({ type: 'hit', a: a.id, b: b.id, impact: 0 });
    return;
  }
  const e = PHYSICS.restitutionBall;
  const imp = (-(1 + e) * vn) / 2; // impulso normal por unidade de massa
  a.vx -= imp * nx; a.vy -= imp * ny;
  b.vx += imp * nx; b.vy += imp * ny;
  applyThrow(a, b, nx, ny, imp);
  events.push({ type: 'hit', a: a.id, b: b.id, impact: -vn });
}

// Fallback clássico de sobreposição (só se o guard do CCD estourar).
function resolveOverlaps(balls, events) {
  const min = BALL_R * 2;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.pocketed) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      if (dx * dx + dy * dy < min * min) resolveBallBall(a, b, events);
    }
  }
}

// Atrito com o feltro em 3 regimes — pooltool/OpenBilliards evolve.rs
// (Apache 2.0, reimplementado): deslizamento μs, rolamento μr Coulomb
// puro, spinning com decaimento linear de wz.
function integrateFriction(b, dt) {
  const R = BALL_R;
  // Deslizamento do ponto de contato: u = v - ω×(contato) no plano.
  // Rolamento puro: wx = -vy/R, wy = vx/R  =>  u = (vx - R·wy, vy + R·wx).
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx;
  const slip = Math.hypot(ux, uy);
  const speed = Math.hypot(b.vx, b.vy);
  if (slip > 1.5) {
    // DESLIZAMENTO: atrito cinético μs·g oposto ao deslizamento; o
    // deslizamento decai a 3,5×a (translação + rotação, Coriolis),
    // com teto pra não passar do rolamento. Tacada no centro entra em
    // rolamento a 5/7·v0, como manda a teoria.
    const acc = PHYSICS.slideAccel;
    const scale = Math.min(1, slip / (3.5 * acc * dt));
    const ax = -acc * (ux / slip) * scale, ay = -acc * (uy / slip) * scale;
    b.vx += ax * dt; b.vy += ay * dt;
    b.wx += (2.5 / R) * ay * dt;
    b.wy -= (2.5 / R) * ax * dt;
  } else if (speed > 0) {
    // ROLAMENTO: Coulomb puro (desaceleração constante μr·g, sem termo
    // viscoso) — distância de parada ∝ v², safety previsível.
    const ns = speed - PHYSICS.rollDecel * dt;
    if (ns < PHYSICS.stopSpeed) {
      b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0;
    } else {
      const k = ns / speed;
      b.vx *= k; b.vy *= k;
      b.wx = -b.vy / R; b.wy = b.vx / R; // mantém rolamento puro
    }
  } else {
    b.wx = 0; b.wy = 0;
  }
  // SPINNING: giro lateral decai LINEAR (torque de atrito de spinning
  // ≈ constante, α = 5·u_sp·g/(2R) ≈ 10,9 rad/s² — Kiefl), clamp em 0.
  if (b.wz !== 0) {
    const dec = PHYSICS.spinDecayAlpha * dt;
    b.wz = Math.abs(b.wz) <= dec ? 0 : b.wz - Math.sign(b.wz) * dec;
  }
}

// Throw entre bolas — Alciatore TP A-5/A-14 via pooltool ball_ball.rs
// (Apache 2.0, reimplementado): μ(v) dependente da velocidade
// superficial relativa, regimes stick/slip com teto 1/7.
// Convenção de sinal do jogo: wz>0 = giro anti-horário visto de cima
// (english direito, como no visual 3D); superfície de A no contato anda
// −R·wz na tangente t, a de B anda +R·wz. rel = surfB − surfA;
// Δrel = 7·jt (translação dos
// dois lados + Δω dos dois lados), daí o stick jt = −rel/7 — gearing
// english (rel=0) cancela o throw exatamente.
function applyThrow(a, b, nx, ny, normalImpulse) {
  const R = BALL_R;
  const tx = -ny, ty = nx; // tangente
  const surfA = (a.vx * tx + a.vy * ty) - R * a.wz;
  const surfB = (b.vx * tx + b.vy * ty) + R * b.wz;
  const rel = surfB - surfA;
  if (Math.abs(rel) < 1) return;
  const mu = throwMu(Math.abs(rel) * UNIT_M);
  const jtSlip = -Math.sign(rel) * mu * normalImpulse;
  const jtStick = -rel / 7;
  const jt = Math.abs(jtStick) <= Math.abs(jtSlip) ? jtStick : jtSlip;
  a.vx -= jt * tx; a.vy -= jt * ty;
  b.vx += jt * tx; b.vy += jt * ty;
  a.wz += (2.5 / R) * jt;
  b.wz += (2.5 / R) * jt;
}

// Rebote na tabela/mandíbula — Han 2005 com correções de Kiefl, via
// pooltool cushion.rs (Apache 2.0, reimplementado e simplificado p/ 2D
// sem vz): o nariz da tabela toca ACIMA do centro (sinθ=0,27), então a
// velocidade normal do ponto de contato é un = vn + sinθ·R·ωt — follow
// (ωt a favor) rebote mais vivo, draw (ωt contra) morre na tabela,
// deslizando sem spin rebote mais morto que rolando. Restituição e0
// sobre un com a bola saindo rolando na componente normal (contato com
// o feltro mantido durante o impacto, como em Han): vn' = −e0·un/(1+sinθ).
// Tangencial: deslizamento do contato ut = vt − R(cosθ·wz + sinθ·ωn);
// grip zera ut (jt = −ut/3,5: translação + Δωz/Δωn) se couber no cone
// de atrito μ·Pn, senão slip com jt = −sign(ut)·μ·Pn.
// (nx,ny) = normal externa (pra onde a bola estava indo: pra dentro da
// tabela/mandíbula). Sem ganho de energia: e0<1 e atrito dissipa.
function resolveCushion(b, nx, ny, events) {
  const R = BALL_R;
  const vn = b.vx * nx + b.vy * ny;
  if (vn <= 0) return;
  const tx = -ny, ty = nx;
  const vt = b.vx * tx + b.vy * ty;
  const wn = b.wx * nx + b.wy * ny;   // spin horizontal ao longo da normal
  const wt = b.wx * tx + b.wy * ty;   // spin horizontal ao longo da tangente
  const s = PHYSICS.railSinTheta;
  const c = Math.sqrt(1 - s * s);
  const un = vn + s * R * wt;         // vel. normal do ponto de contato
  const e0 = PHYSICS.railE0;
  let vnOut;
  let pn; // impulso normal estimado (p/ o cone de atrito)
  if (un > 0) {
    vnOut = (-e0 * un) / (1 + s);
    pn = ((1 + e0) * un) / (1 + s);
  } else {
    // Draw tão forte que o ponto de contato já se afasta: sem impulso
    // normal (a tabela não puxa), a bola para na face e o atrito do
    // feltro puxa de volta pelo spin.
    vnOut = 0;
    pn = vn;
  }
  const ut = vt - R * (c * b.wz + s * wn);
  const jtGrip = -ut / 3.5;
  const jtMax = PHYSICS.railMu * pn;
  const jt = Math.max(-jtMax, Math.min(jtMax, jtGrip));
  const vtOut = vt + jt;
  b.vx = nx * vnOut + tx * vtOut;
  b.vy = ny * vnOut + ty * vtOut;
  // Spin depois: ωt casa com o rolamento da componente normal; english
  // e ωn recebem o torque do atrito tangencial no ponto de contato.
  const wtOut = vnOut / R;
  const wnOut = wn - (2.5 * s / R) * jt;
  b.wx = nx * wnOut + tx * wtOut;
  b.wy = ny * wnOut + ty * wtOut;
  b.wz -= (2.5 * c / R) * jt;
  events.push({ type: 'rail', id: b.id, impact: vn });
}

/**
 * Raio analítico da mira com a MESMA geometria da física (raio das bolas,
 * faces das tabelas, bocas e mandíbulas das caçapas): primeiro obstáculo
 * no caminho de um centro de bola saindo de (x,y) na direção (dx,dy).
 * É a camada instantânea da mira (responde no mesmo frame do arrasto);
 * a previsão completa (predictShot) roda o stepper e refina pós-colisão.
 * -> {t, type:'ball'|'rail'|'pocket'|'jaw', ball?, pocket?, end:{x,y}}
 */
export function aimRay(balls, x, y, dx, dy, ignoreId = 0, speed = 600) {
  const minX = RAIL + BALL_R, maxX = TABLE_W - RAIL - BALL_R;
  const minY = RAIL + BALL_R, maxY = TABLE_H - RAIL - BALL_R;
  const mouth = POOL_GEOM.mouthHalf;
  let best = null;
  const consider = (t, type, extra = {}) => {
    if (Number.isFinite(t) && t > 0.01 && (!best || t < best.t))
      best = { t, type, ...extra };
  };
  // Bolas: contato quando os centros ficam a 2R.
  for (const b of balls) {
    if (b.pocketed || b.id === ignoreId) continue;
    const ox = b.x - x, oy = b.y - y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const min = BALL_R * 2;
    if (perp2 >= min * min) continue;
    consider(proj - Math.sqrt(min * min - perp2), 'ball', { ball: b });
  }
  // Mandíbulas das bocas: círculos de raio jawR, contato a R+jawR.
  for (const j of JAWS) {
    const ox = j.x - x, oy = j.y - y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) continue;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const min = BALL_R + POOL_GEOM.jawR;
    if (perp2 >= min * min) continue;
    consider(proj - Math.sqrt(min * min - perp2), 'jaw', { jaw: j });
  }
  // Caçapas: captura prevista = MESMO raio efetivo da física à
  // velocidade estimada de chegada (sem sucção): centro passando dentro
  // dele cai; fora, quem para é mandíbula/tabela.
  POCKETS.forEach((pk, pocketIndex) => {
    const ox = pk.x - x, oy = pk.y - y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) return;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const cap = pocketCaptureRadius(speed, 0.92) * 0.98;
    if (perp2 >= cap * cap) return;
    consider(proj - Math.sqrt(cap * cap - perp2), 'pocket', { pocket: pk, pocketIndex });
  });
  // Tabelas: face física, exceto nas bocas (aí quem para é caçapa/mandíbula
  // ou o limite de segurança da física, RAIL-6).
  const railHit = (t, cross, pocketsOnRail) => {
    if (!Number.isFinite(t) || t <= 0.01) return;
    const inMouth = pocketsOnRail.some((c) => Math.abs(cross - c) < mouth);
    if (!inMouth) consider(t, 'rail');
  };
  if (dx > 1e-9) railHit((maxX - x) / dx, y + dy * ((maxX - x) / dx), [RAIL, TABLE_H / 2, TABLE_H - RAIL]);
  if (dx < -1e-9) railHit((minX - x) / dx, y + dy * ((minX - x) / dx), [RAIL, TABLE_H / 2, TABLE_H - RAIL]);
  if (dy > 1e-9) railHit((maxY - y) / dy, x + dx * ((maxY - y) / dy), [RAIL, TABLE_W - RAIL]);
  if (dy < -1e-9) railHit((minY - y) / dy, x + dx * ((minY - y) / dy), [RAIL, TABLE_W - RAIL]);
  if (!best) {
    // Saindo pela boca sem capturar: limite de segurança da física.
    let t = Infinity;
    if (dx > 1e-9) t = Math.min(t, (TABLE_W - RAIL + 6 - x) / dx);
    if (dx < -1e-9) t = Math.min(t, (RAIL - 6 - x) / dx);
    if (dy > 1e-9) t = Math.min(t, (TABLE_H - RAIL + 6 - y) / dy);
    if (dy < -1e-9) t = Math.min(t, (RAIL - 6 - y) / dy);
    best = { t: Math.max(0, t), type: 'rail' };
  }
  best.end = best.type === 'pocket'
    ? { x: best.pocket.x, y: best.pocket.y }
    : { x: x + dx * best.t, y: y + dy * best.t };
  return best;
}

/**
 * Guia de mira instantâneo: linha da branca até o primeiro contato (bola,
 * tabela, mandíbula ou caçapa), bola fantasma EXATA no contato (centros a
 * 2R), ponto de contato, direção inicial do alvo e seta do alvo já
 * cortada pelo primeiro obstáculo. Mesma geometria da partida.
 * v1.7.0: recebe {power, spin} — mira no ÂNGULO EFETIVO (squirt do
 * english aplicado, igual ao strikeCue) e a seta do alvo já gira pelo
 * throw estimado (Alciatore μ(v) stick/slip à velocidade de impacto
 * estimada). Sem opts, assume power 0,5 sem efeito (compatibilidade).
 */
export function aimGuide(balls, angle, opts = {}) {
  const power = opts.power ?? 0.5;
  const spin = opts.spin || null;
  let a = spin ? (spin.a || 0) : 0;
  let b = spin ? (spin.b || 0) : 0;
  const m = Math.hypot(a, b);
  if (m > 0.5) { a *= 0.5 / m; b *= 0.5 / m; }
  const squirt = squirtAngle(a);
  const effAngle = angle - squirt;
  const cue = balls.find((bb) => bb.id === 0);
  const dx = Math.cos(effAngle), dy = Math.sin(effAngle);
  const v0 = cueSpeed(power);
  const hit = aimRay(balls, cue.x, cue.y, dx, dy, 0, v0 * 0.85);
  if (hit.type === 'ball') {
    const gx = hit.end.x, gy = hit.end.y;
    let tx = hit.ball.x - gx, ty = hit.ball.y - gy;
    const tm = Math.hypot(tx, ty) || 1; tx /= tm; ty /= tm;
    let px = -ty, py = tx;
    if (px * dx + py * dy < 0) { px = -px; py = -py; }
    // Throw estimado: velocidade de impacto aprox. pelo atrito do feltro
    // (deslizando decai forte, rolando devagar), rel superficial com o
    // english residual, jt stick/slip igual ao resolvedor.
    const decEff = PHYSICS.rollDecel +
      (PHYSICS.slideAccel - PHYSICS.rollDecel) *
      Math.max(0, Math.min(1, 1 - b / 0.4));
    const vImp = Math.sqrt(Math.max(60 * 60, v0 * v0 - 2 * decEff * hit.t));
    const tX = -ty, tY = tx; // tangente do contato
    const wz0 = (2.5 * a * v0) / BALL_R;
    const travelT = hit.t / Math.max(80, (v0 + vImp) / 2);
    const wzImp = Math.sign(wz0) *
      Math.max(0, Math.abs(wz0) - PHYSICS.spinDecayAlpha * travelT);
    const surfCue = vImp * (dx * tX + dy * tY) - BALL_R * wzImp;
    const surfTgt = BALL_R * (hit.ball.wz || 0);
    const rel = surfTgt - surfCue;
    const imp = 0.98 * vImp * Math.max(0.02, dx * tx + dy * ty);
    const jtSlip = -Math.sign(rel) * throwMu(Math.abs(rel) * UNIT_M) * imp;
    const jtStick = -rel / 7;
    const jt = Math.abs(jtStick) <= Math.abs(jtSlip) ? jtStick : jtSlip;
    const throwAngle = Math.atan2(jt, imp);
    const cosT = Math.cos(throwAngle), sinT = Math.sin(throwAngle);
    const dirX = tx * cosT + tX * sinT, dirY = ty * cosT + tY * sinT;
    // Seta do alvo (com throw): até 84 un. ou o primeiro obstáculo.
    const arrow = aimRay(balls, hit.ball.x, hit.ball.y, dirX, dirY,
      hit.ball.id, imp * 0.9);
    const arrowLen = Math.min(84, arrow.t);
    return {
      end: { x: gx, y: gy }, ghost: { x: gx, y: gy },
      contactPoint: { x: (gx + hit.ball.x) / 2, y: (gy + hit.ball.y) / 2 },
      targetId: hit.ball.id, targetPos: { x: hit.ball.x, y: hit.ball.y },
      targetDir: { x: dirX, y: dirY }, tangentDir: { x: px, y: py },
      targetArrowEnd: { x: hit.ball.x + dirX * arrowLen, y: hit.ball.y + dirY * arrowLen },
      targetArrowType: arrow.type,
      endType: 'ball', hitRail: false, distance: hit.t,
      aimAngle: angle, effectiveAngle: effAngle, squirt,
      throwAngle, impactSpeed: vImp,
    };
  }
  return {
    end: hit.end, ghost: null, contactPoint: null,
    targetId: null, targetPos: null, targetDir: null, tangentDir: null,
    targetArrowEnd: null, targetArrowType: null,
    endType: hit.type, pocketIndex: hit.pocketIndex ?? null,
    hitRail: hit.type === 'rail' || hit.type === 'jaw', distance: hit.t,
    aimAngle: angle, effectiveAngle: effAngle, squirt,
    throwAngle: 0, impactSpeed: v0,
  };
}

/**
 * Posição válida pra bola na mão: dentro dos limites, sem sobrepor outra
 * bola e fora da boca de qualquer caçapa.
 */
export function validCuePlacement(balls, x, y) {
  if (x < RAIL + BALL_R || x > TABLE_W - RAIL - BALL_R) return false;
  if (y < RAIL + BALL_R || y > TABLE_H - RAIL - BALL_R) return false;
  for (const p of POCKETS)
    if (Math.hypot(x - p.x, y - p.y) < POCKET_R + 2) return false;
  for (const b of balls) {
    if (b.pocketed || b.id === 0) continue;
    if (Math.hypot(x - b.x, y - b.y) < BALL_R * 2 + 0.5) return false;
  }
  return true;
}

/** Acha uma posição válida perto do ponto pedido (busca em espiral). */
export function findCuePlacement(balls, x, y) {
  const cx = Math.max(RAIL + BALL_R, Math.min(TABLE_W - RAIL - BALL_R, x));
  const cy = Math.max(RAIL + BALL_R, Math.min(TABLE_H - RAIL - BALL_R, y));
  if (validCuePlacement(balls, cx, cy)) return { x: cx, y: cy };
  for (let r = 4; r <= 220; r += 4) {
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      const px = cx + Math.cos(a) * r, py = cy + Math.sin(a) * r;
      if (validCuePlacement(balls, px, py)) return { x: px, y: py };
    }
  }
  return { x: TABLE_W / 2, y: TABLE_H * 0.72 };
}

/**
 * Avalia a tacada (regras inalteradas).
 * state: {groups:[g0,g1]|null, turn, clearedBefore}
 * shot: {firstContact:id|null, pocketed:[ids sem a branca], scratch:bool}
 * -> {foul, reason, assign, continueTurn, winner:0|1|null, pocketedOwn, eightDown}
 */
export function evaluateShot(state, shot) {
  const turn = state.turn, other = 1 - turn;
  const groups = state.groups;
  const open = !groups || !groups[0];
  const myGroup = open ? null : groups[turn];
  const pocketed = shot.pocketed.slice();
  const eightDown = pocketed.includes(8);

  let foul = false, reason = '';
  if (shot.scratch) { foul = true; reason = 'encaixapou a branca'; }
  else if (shot.firstContact === null || shot.firstContact === undefined) {
    foul = true; reason = 'não acertou nenhuma bola';
  } else if (open && shot.firstContact === 8) {
    foul = true; reason = 'acertou a bola 8 primeiro com a mesa aberta';
  } else if (!open) {
    const fcGroup = groupOf(shot.firstContact);
    const legalFirst = state.clearedBefore ? shot.firstContact === 8 : fcGroup === myGroup;
    if (!legalFirst) { foul = true; reason = 'acertou primeiro uma bola do grupo errado'; }
  }

  if (eightDown) {
    // Bola 8 só vence limpa: grupo limpo antes, sem falta de qualquer tipo
    // (contato errado, sem contato, mesa aberta) e sem encaçapar a branca.
    const legalEight = !open && state.clearedBefore && !foul;
    return { foul, reason, assign: null, continueTurn: false,
      winner: legalEight ? turn : other, pocketedOwn: 0, eightDown: true };
  }

  let assign = null;
  if (open && !foul) {
    const first = pocketed.find((id) => groupOf(id));
    if (first) {
      const g = groupOf(first);
      const otherG = g === 'lisas' ? 'listradas' : 'lisas';
      assign = turn === 0 ? [g, otherG] : [otherG, g];
    }
  }
  const effectiveGroup = assign ? assign[turn] : myGroup;
  const pocketedOwn = effectiveGroup
    ? pocketed.filter((id) => groupOf(id) === effectiveGroup).length : 0;
  return { foul, reason, assign, continueTurn: !foul && pocketedOwn > 0,
    winner: null, pocketedOwn, eightDown: false };
}

export function clearedGroup(state, playerIdx) {
  const g = state.groups?.[playerIdx];
  if (!g) return false;
  return state.balls.every((b) => groupOf(b.id) !== g || b.pocketed);
}

/**
 * Sessão de tacada compartilhada entre o jogo real (animação) e os testes:
 * um único stepper com acumulador de timestep fixo. `advance(frameDt)`
 * avança a física pelo tempo de um quadro de renderização (com teto
 * anti-espiral) e devolve os eventos; `done` quando tudo para; `finish()`
 * aplica as regras uma única vez e devolve o resultado.
 * opts: {spin:{a,b}, cuePos:{x,y}, training:bool}
 */
export function createShot(state, angle, power, opts = {}) {
  const cue = state.balls.find((b) => b.id === 0);
  if (state.ballInHand && opts.cuePos) {
    const pos = findCuePlacement(state.balls, opts.cuePos.x, opts.cuePos.y);
    cue.x = pos.x; cue.y = pos.y; cue.pocketed = false;
  }
  if (cue.pocketed) {
    const pos = findCuePlacement(state.balls, TABLE_W / 2, TABLE_H * 0.72);
    cue.pocketed = false; cue.x = pos.x; cue.y = pos.y;
  }
  for (const b of state.balls) ensureSpin(b);
  const clearedBefore = clearedGroup(state, state.turn);
  // Registro da tacada (replay local/depuração): versão da física +
  // parâmetros + posições iniciais. Sinuca não é online; num futuro
  // online o servidor simula com este mesmo sinuca.js a partir daqui.
  const record = {
    physicsVersion: PHYSICS_VERSION,
    angle, power,
    spin: opts.spin ? { a: opts.spin.a || 0, b: opts.spin.b || 0 } : null,
    initialPositions: state.balls.map((b) =>
      ({ id: b.id, x: b.x, y: b.y, pocketed: !!b.pocketed })),
  };
  strikeCue(cue, angle, power, opts.spin || null);

  let acc = 0, elapsed = 0, finished = false;
  const session = {
    record,
    events: [], firstContact: null, pocketed: [], scratch: false,
    get done() { return finished || !ballsMoving(state.balls) || elapsed > 30; },
    advance(frameDt) {
      const out = [];
      if (session.done) return out;
      acc += Math.min(0.05, Math.max(0, frameDt)); // teto anti-espiral
      while (acc >= PHYSICS.dt - 1e-12) {
        acc -= PHYSICS.dt;
        elapsed += PHYSICS.dt;
        for (const ev of stepPhysics(state.balls, PHYSICS.dt)) {
          out.push(ev); session.events.push(ev);
          if (ev.type === 'hit' && session.firstContact === null && (ev.a === 0 || ev.b === 0))
            session.firstContact = ev.a === 0 ? ev.b : ev.a;
          if (ev.type === 'pocket') {
            if (ev.id === 0) session.scratch = true;
            else session.pocketed.push(ev.id);
          }
        }
        if (!ballsMoving(state.balls)) break;
      }
      return out;
    },
    finish() {
      if (finished) return session.result;
      finished = true;
      for (const b of state.balls) { b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; b.wz = 0; }
      if (opts.training) {
        if (session.scratch) {
          const pos = findCuePlacement(state.balls, TABLE_W / 2, TABLE_H * 0.72);
          cue.pocketed = false; cue.x = pos.x; cue.y = pos.y;
        }
        session.result = {
          ok: true, training: true, record, pocketed: session.pocketed,
          firstContact: session.firstContact, scratch: session.scratch,
          foul: false, reason: '', winner: null, continueTurn: true,
        };
        return session.result;
      }
      const result = evaluateShot(
        { groups: state.groups, turn: state.turn, clearedBefore },
        { firstContact: session.firstContact, pocketed: session.pocketed, scratch: session.scratch });
      state.shotCount++;
      if (result.assign) state.groups = result.assign;
      state.ballInHand = result.foul && result.winner === null;
      if (result.winner !== null) {
        state.winner = result.winner;
        state.phase = 'fim';
      } else if (!result.continueTurn) {
        state.turn = 1 - state.turn;
      }
      if (session.scratch) {
        const pos = findCuePlacement(state.balls, TABLE_W / 2, TABLE_H * 0.72);
        cue.pocketed = false; cue.x = pos.x; cue.y = pos.y;
        cue.vx = 0; cue.vy = 0; cue.wx = 0; cue.wy = 0; cue.wz = 0;
      }
      state.log.push({ type: 'shot', pocketed: session.pocketed, foul: result.foul, reason: result.reason, record });
      session.result = {
        ok: true, record, events: session.events, pocketed: session.pocketed,
        firstContact: session.firstContact, scratch: session.scratch, ...result,
      };
      return session.result;
    },
  };
  return session;
}

/**
 * Simula a tacada inteira de uma vez (mesma sessão do jogo real, avançando
 * em quadros de opts.frameDt — padrão 1/60). Resultado idêntico a qualquer
 * taxa de quadros.
 */
export function simulateShot(state, angle, power, opts = {}) {
  if (state.phase !== 'jogando') return { ok: false, error: 'partida encerrada', events: [] };
  const session = createShot(state, angle, power, opts);
  const frameDt = opts.frameDt || 1 / 60;
  let guard = 0;
  while (!session.done && guard++ < 60 * 60) session.advance(frameDt);
  return session.finish();
}

/**
 * Mira do bot: bola fantasma com erro conforme a skill, penalizando caminho
 * bloqueado (branca->fantasma e alvo->caçapa). Sem efeito (spin) por desenho
 * — logo sem squirt pra compensar; compensa o THROW estimado girando a
 * normal do contato no sentido contrário (mesma conta do aimGuide).
 * Power recalibrado pro feltro v1.7.0 (rolamento 75 vs 130+viscoso:
 * a bola anda mais, então menos força pra mesma distância).
 * -> {angle, power, targetId, pocketIndex, spin:null}
 */
export function botAim(state, skill = 0.5, rng) {
  const cue = state.balls.find((b) => b.id === 0);
  const group = state.groups?.[state.turn];
  const cleared = clearedGroup(state, state.turn);
  let targets = state.balls.filter((b) => !b.pocketed && b.id !== 0);
  if (group && cleared) targets = targets.filter((b) => b.id === 8);
  else if (group) targets = targets.filter((b) => groupOf(b.id) === group);
  else targets = targets.filter((b) => b.id !== 8);
  if (!targets.length) targets = state.balls.filter((b) => !b.pocketed && b.id !== 0);

  const blocked = (x1, y1, x2, y2, ignoreId) => {
    const dx = x2 - x1, dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    if (len2 === 0) return false;
    for (const b of state.balls) {
      if (b.pocketed || b.id === 0 || b.id === ignoreId) continue;
      const t = Math.max(0, Math.min(1, ((b.x - x1) * dx + (b.y - y1) * dy) / len2));
      const px = x1 + dx * t, py = y1 + dy * t;
      if (Math.hypot(b.x - px, b.y - py) < BALL_R * 2 - 1) return true;
    }
    return false;
  };

  let best = null;
  for (const t of targets) {
    pockets().forEach((p, pocketIndex) => {
      const dx = p.x - t.x, dy = p.y - t.y;
      const distTP = Math.hypot(dx, dy);
      const ndx = dx / distTP, ndy = dy / distTP;
      // Compensação simples de throw: estima o desvio do alvo e gira a
      // normal do contato pro outro lado, pra direção real (com throw)
      // apontar pra caçapa.
      const distCG0 = Math.hypot(t.x - cue.x, t.y - cue.y);
      const powerEst = Math.max(0.16, Math.min(0.78, 0.13 + (distCG0 + distTP) / 1400));
      const vImp = cueSpeed(powerEst) * 0.78;
      const aimDx = (t.x - cue.x) / (distCG0 || 1), aimDy = (t.y - cue.y) / (distCG0 || 1);
      const vtCue = vImp * (aimDx * -ndy + aimDy * ndx);
      const rel = -vtCue;
      const imp = 0.98 * vImp * Math.max(0.05, aimDx * ndx + aimDy * ndy);
      const jtSlip = -Math.sign(rel) * throwMu(Math.abs(rel) * UNIT_M) * imp;
      const jtStick = -rel / 7;
      const jt = Math.abs(jtStick) <= Math.abs(jtSlip) ? jtStick : jtSlip;
      const throwAngle = Math.atan2(jt, imp);
      const cosT = Math.cos(-throwAngle), sinT = Math.sin(-throwAngle);
      const cnx = ndx * cosT + (-ndy) * sinT, cny = ndy * cosT + ndx * sinT;
      const gx = t.x - cnx * BALL_R * 2;
      const gy = t.y - cny * BALL_R * 2;
      const distCG = Math.hypot(gx - cue.x, gy - cue.y);
      const cut = Math.abs(Math.atan2(gy - cue.y, gx - cue.x) - Math.atan2(dy, dx));
      const cutPenalty = Math.min(cut, Math.PI * 2 - cut);
      let score = distCG + distTP * 0.7 + cutPenalty * 260;
      if (blocked(cue.x, cue.y, gx, gy, t.id)) score += 900;
      if (blocked(t.x, t.y, p.x, p.y, t.id)) score += 700;
      if (!best || score < best.score)
        best = { score, target: t, pocketIndex, gx, gy, dist: distCG + distTP };
    });
  }
  let angle = Math.atan2(best.gy - cue.y, best.gx - cue.x);
  const errScale = (1 - Math.max(0, Math.min(1, skill))) * 0.055;
  const gauss = (nextRandom(null, rng) + nextRandom(null, rng) + nextRandom(null, rng) - 1.5) / 1.5;
  angle += gauss * errScale;
  const power = Math.max(0.16, Math.min(0.78, 0.13 + best.dist / 1400));
  return { angle, power, targetId: best.target.id, pocketIndex: best.pocketIndex, spin: null };
}

/**
 * Previsão de mira com O MESMO modelo físico da partida: clona as bolas,
 * aplica a tacada (força + efeito) e roda o mesmo stepper fixo.
 * Caminhos segmentados pra mira desenhar cada trecho com sua cor:
 *   cuePrePath      branca até o 1º contato (bola/tabela/caçapa)
 *   cuePostPath     branca depois do contato, até a tabela
 *   cueReboundPath  branca depois de rebater na tabela
 *   targetMainPath  bola alvo depois do contato, até a tabela/caçapa
 *   targetReboundPath alvo depois de rebater
 * Comprimento declarado: até 1,25 s após o contato (ou os trechos de
 * rebote se completarem antes); sem contato, até rebote + trecho pós-tabela
 * ou 2,5 s. Não finge prever a tacada inteira.
 * cuePath/targetPath = concatenação (compatibilidade).
 * -> {cuePath, cuePrePath, cuePostPath, cueReboundPath, targetPath,
 *     targetMainPath, targetReboundPath, targetId, targetPos, ghost,
 *     contactPoint, contactAngle, targetDir, pocketed, cuePocketed,
 *     endType, steps, simSeconds}
 */
export function predictShot(balls, angle, power, spin = null) {
  const sim = balls.map((b) => ({ ...b, wx: b.wx || 0, wy: b.wy || 0, wz: b.wz || 0 }));
  const cue = sim.find((b) => b.id === 0);
  strikeCue(cue, angle, power, spin);
  const paths = {
    cuePre: [{ x: cue.x, y: cue.y }], cuePost: [], cueRebound: [],
    targetMain: [], targetRebound: [],
  };
  const last = { cuePre: paths.cuePre[0], cuePost: null, cueRebound: null,
    targetMain: null, targetRebound: null };
  let targetId = null, targetPos = null, ghost = null, contactPoint = null;
  let contactAngle = null, targetDir = null, endType = null;
  let contactStep = -1, steps = 0;
  let cuePhase = 'cuePre', targetPhase = null;
  let cueReboundDist = 0, targetReboundDist = 0;
  const pocketed = [];
  let cuePocketed = false;
  const maxSteps = Math.round(3.6 / PHYSICS.dt);
  const prevPos = sim.map((b) => ({ x: b.x, y: b.y }));
  const push = (key, x, y, force = false) => {
    const l = last[key];
    if (!l || force || Math.hypot(x - l.x, y - l.y) >= 4) {
      paths[key].push({ x, y });
      last[key] = paths[key][paths[key].length - 1];
      return true;
    }
    return false;
  };
  while (steps < maxSteps && ballsMoving(sim)) {
    sim.forEach((b, i) => { prevPos[i].x = b.x; prevPos[i].y = b.y; });
    const evs = stepPhysics(sim, PHYSICS.dt);
    steps++;
    for (const ev of evs) {
      if (ev.type === 'hit' && targetId === null && (ev.a === 0 || ev.b === 0)) {
        targetId = ev.a === 0 ? ev.b : ev.a;
        const t = sim.find((b) => b.id === targetId);
        // Fantasma exata no instante do contato: alvo onde estava ANTES do
        // subpasso (em tacada forte ele já andou depois do impacto) e
        // centro da branca a 2R dele, na direção do contato.
        const tp = prevPos[sim.indexOf(t)];
        let nx = tp.x - cue.x, ny = tp.y - cue.y;
        const nm = Math.hypot(nx, ny) || 1; nx /= nm; ny /= nm;
        ghost = { x: tp.x - nx * BALL_R * 2, y: tp.y - ny * BALL_R * 2 };
        contactPoint = { x: tp.x - nx * BALL_R, y: tp.y - ny * BALL_R };
        targetPos = { x: tp.x, y: tp.y };
        contactAngle = Math.atan2(ny, nx);
        const tsp = Math.hypot(t.vx, t.vy);
        targetDir = tsp > 1 ? { x: t.vx / tsp, y: t.vy / tsp } : { x: nx, y: ny };
        contactStep = steps;
        endType = 'ball';
        push('cuePre', ghost.x, ghost.y, true);
        cuePhase = 'cuePost';
        push('cuePost', cue.x, cue.y, true);
        targetPhase = 'targetMain';
        push('targetMain', t.x, t.y, true);
      }
      if (ev.type === 'rail') {
        if (ev.id === 0 && cuePhase !== 'cueRebound') {
          if (contactStep < 0 && !endType) endType = 'rail';
          push(cuePhase, cue.x, cue.y, true);
          cuePhase = 'cueRebound';
          push('cueRebound', cue.x, cue.y, true);
        }
        if (targetId !== null && ev.id === targetId && targetPhase === 'targetMain') {
          const t = sim.find((b) => b.id === targetId);
          push('targetMain', t.x, t.y, true);
          targetPhase = 'targetRebound';
          push('targetRebound', t.x, t.y, true);
        }
      }
      if (ev.type === 'pocket') {
        if (ev.id === 0) {
          cuePocketed = true;
          if (contactStep < 0 && !endType) endType = 'pocket';
          const pk = POCKETS.reduce((a, b) =>
            Math.hypot(b.x - cue.x, b.y - cue.y) < Math.hypot(a.x - cue.x, a.y - cue.y) ? b : a);
          push(cuePhase, pk.x, pk.y, true);
        } else if (!pocketed.includes(ev.id)) {
          pocketed.push(ev.id);
          if (ev.id === targetId && targetPhase) {
            const t = sim.find((b) => b.id === targetId);
            const pk = POCKETS.reduce((a, b) =>
              Math.hypot(b.x - t.x, b.y - t.y) < Math.hypot(a.x - t.x, a.y - t.y) ? b : a);
            push(targetPhase, pk.x, pk.y, true);
          }
        }
      }
    }
    // Amostragem dos trechos ativos (a cada ~4 un. de deslocamento).
    if (!cuePocketed) {
      const before = last[cuePhase];
      if (push(cuePhase, cue.x, cue.y) && cuePhase === 'cueRebound' && before)
        cueReboundDist += Math.hypot(cue.x - before.x, cue.y - before.y);
    }
    if (targetId !== null && targetPhase) {
      const t = sim.find((b) => b.id === targetId);
      if (!t.pocketed) {
        const before = last[targetPhase];
        if (push(targetPhase, t.x, t.y) && targetPhase === 'targetRebound' && before)
          targetReboundDist += Math.hypot(t.x - before.x, t.y - before.y);
      }
    }
    // Critérios de parada (comprimento declarado no cabeçalho).
    if (cuePocketed && contactStep < 0) break;
    if (contactStep >= 0) {
      if (steps - contactStep > Math.round(1.25 / PHYSICS.dt)) break;
      const t = sim.find((b) => b.id === targetId);
      const cueDone = cuePocketed || cueReboundDist > 80 ||
        Math.hypot(cue.vx, cue.vy) < 45;
      const tgtDone = !t || t.pocketed || targetReboundDist > 80 ||
        Math.hypot(t.vx, t.vy) < 45;
      if (steps > contactStep + 24 && cueDone && tgtDone) break;
    } else {
      if (cueReboundDist > 110) break;
      if (steps > Math.round(2.5 / PHYSICS.dt)) break;
    }
  }
  if (!cuePocketed) push(cuePhase, cue.x, cue.y, true);
  if (targetId !== null && targetPhase) {
    const t = sim.find((b) => b.id === targetId);
    if (!t.pocketed) push(targetPhase, t.x, t.y, true);
  }
  const cuePath = [...paths.cuePre, ...paths.cuePost.slice(1), ...paths.cueRebound.slice(1)];
  const targetPath = [...paths.targetMain, ...paths.targetRebound.slice(1)];
  return {
    cuePath, cuePrePath: paths.cuePre, cuePostPath: paths.cuePost,
    cueReboundPath: paths.cueRebound,
    targetPath, targetMainPath: paths.targetMain,
    targetReboundPath: paths.targetRebound,
    targetId, targetPos, ghost, contactPoint, contactAngle, targetDir,
    pocketed, cuePocketed, endType: endType || 'stop',
    steps, simSeconds: steps * PHYSICS.dt,
  };
}
