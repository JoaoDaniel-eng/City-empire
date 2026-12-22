// sinuca.js — Sinuca bola 8 simplificado + física realista (v1.2).
// Lógica pura, estado JSON serializável e determinístico.
//
// GEOMETRIA (unidades próprias): mesa 360×640, tabela (rail) de 40 em volta.
// O retângulo entre as faces das tabelas é 280×560 (2:1 exato), então o
// mapeamento pra cena 3D é ISOTRÓPICO: 1 unidade = 1,14m/280 ≈ 4,07 mm.
// Bola R=8 un. (Ø ≈ 65 mm), área de centros x∈[48,312], y∈[48,592].
// Origem no canto superior esquerdo, x pra direita, y pra BAIXO (tela).
// Ângulo de tacada: 0 = +x, positivo gira em direção a +y.
// Caçapas nos cantos do retângulo das tabelas e no meio das laterais, com
// "mandíbulas" (jaw circles) nas bocas — a bola pode raspar e sair.
//
// FÍSICA (modelo clássico de bola sólida, I = 2/5·m·R²):
// - Estado da bola: {x,y,vx,vy, wx,wy,wz, pocketed} — wx,wy = rotação
//   horizontal (follow/draw/rolamento), wz = giro vertical (efeito lateral).
//   Campos de spin opcionais (default 0) p/ compatibilidade com saves/testes.
// - Timestep fixo de 1/480 s com acumulador: resultado idêntico a qualquer
//   taxa de renderização (30/60/120 Hz), sem tunneling (vel. máx. ≈ 1900
//   un/s = 4 un/passo, janela de detecção = 16 un.).
// - Atrito com o feltro em dois regimes: DESLIZAMENTO (atrito cinético
//   μs·g ≈ 420 un/s² oposto ao deslizamento do ponto de contato — é o que
//   faz follow avançar e draw voltar depois do contato) até a rotação casar
//   com a translação; depois ROLAMENTO (desaceleração progressiva
//   130 + 0,22·v un/s² até a parada completa, sem tremedeira).
// - Giro lateral (wz) decai por atrito próprio (τ ≈ 1,1 s + corte seco) e
//   atua na tabela (efeito de tabela) e no throw entre bolas.
// - Bola-bola: impulso de massas iguais, restituição 0,96, conservação de
//   quantidade de movimento; transferência conforme o ângulo de impacto
//   (frontal transfere quase tudo, corte fino transfere pouco); throw por
//   atrito entre bolas pequeno e limitado (μ=0,06 do impulso normal).
// - Tabela: restituição 0,75, atrito tangencial μ=0,18 do impulso normal
//   com influência do giro lateral no ângulo de saída, sem ganhar energia.
// - Tacada: velocidade = 70 + 1830·power^1,55 un/s (toque suave de verdade
//   no início do slider); ponto de contato (a=lateral, b=vertical, em raios,
//   limite de miscue 0,5) gera ω = (5b/2)(v/R) de follow/draw e
//   wz = (5a/2)(v/R) de efeito lateral, como no impacto real do taco.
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

export const PHYSICS = {
  dt: 1 / 480,                 // timestep fixo
  restitutionBall: 0.96,
  restitutionRail: 0.75,
  restitutionJaw: 0.7,
  slideAccel: 420,             // atrito cinético feltro (un/s²)
  rollDecel: 130,               // rolamento: termo constante (un/s²)
  rollViscous: 0.22,           // rolamento: termo proporcional a v (1/s)
  spinDecayTau: 1.1,           // decaimento do giro lateral (s)
  ballFriction: 0.06,          // throw entre bolas (fração do impulso normal)
  railFriction: 0.18,          // atrito na tabela (fração do impulso normal)
  stopSpeed: 7,                // abaixo disso (rolando) a bola para de vez
  maxSpeed: 1900,
};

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
  return balls.some((b) => !b.pocketed &&
    (b.vx !== 0 || b.vy !== 0 || Math.abs(b.wz || 0) > 0.5));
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
  const fx = Math.cos(angle), fy = Math.sin(angle);
  const rx = -fy, ry = fx; // direita do jogador mirando na direção f
  cue.vx = fx * speed; cue.vy = fy * speed;
  // ω horizontal ao longo do eixo "direita": b=0,4 => rolamento puro imediato
  const wFollow = (2.5 * b * speed) / BALL_R;
  cue.wx = rx * wFollow; cue.wy = ry * wFollow;
  cue.wz = (2.5 * a * speed) / BALL_R;
  return { speed, a, b };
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
  const { W, H, rail, ballR, pocketR } = TABLE;
  const minX = rail + ballR, maxX = W - rail - ballR;
  const minY = rail + ballR, maxY = H - rail - ballR;
  const mouth = POOL_GEOM.mouthHalf;

  for (const b of balls) {
    if (b.pocketed) continue;
    ensureSpin(b);
    integrateFriction(b, dt);
    b.x += b.vx * dt; b.y += b.vy * dt;

    // Caçapas: captura por distância do centro; em velocidade alta só cai
    // se passar perto do centro (raspão rápido na borda pode não cair).
    let captured = false;
    for (const p of POCKETS) {
      const dx = p.x - b.x, dy = p.y - b.y;
      const d = Math.hypot(dx, dy);
      const sp = Math.hypot(b.vx, b.vy);
      if (d < pocketR && (sp < 1150 || d < pocketR * 0.68)) {
        b.pocketed = true; b.vx = 0; b.vy = 0; b.wx = 0; b.wy = 0; b.wz = 0;
        events.push({ type: 'pocket', id: b.id });
        captured = true;
        break;
      }
      // Sucção suave da boca: dentro do raio de influência e indo pra
      // caçapa, a bola é puxada pro centro (como ao passar da borda).
      if (d < pocketR + 7 && d > 0.01 && sp > 0) {
        const toward = (b.vx * dx + b.vy * dy) / (sp * d);
        if (toward > 0.35) {
          const pull = 520 * dt;
          b.vx += (dx / d) * pull; b.vy += (dy / d) * pull;
        }
      }
    }
    if (captured) continue;

    // Mandíbulas da boca (círculos): raspar nelas desvia a bola.
    for (const j of JAWS) {
      const dx = b.x - j.x, dy = b.y - j.y;
      const min = ballR + POOL_GEOM.jawR;
      const d2 = dx * dx + dy * dy;
      if (d2 < min * min && d2 > 0) {
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
        b.x = j.x + nx * min; b.y = j.y + ny * min;
        const vn = b.vx * nx + b.vy * ny;
        if (vn < 0) {
          const e = PHYSICS.restitutionJaw;
          b.vx -= (1 + e) * vn * nx; b.vy -= (1 + e) * vn * ny;
          events.push({ type: 'rail', id: b.id, impact: -vn });
        }
      }
    }

    // Tabelas: só fora das bocas das caçapas (sem parede invisível).
    const nearSidePocket = Math.abs(b.y - H / 2) < mouth;
    const nearEndPocketY = b.y < rail + mouth || b.y > H - rail - mouth;
    const nearEndPocketX = b.x < rail + mouth || b.x > W - rail - mouth;
    if (b.x < minX && !nearSidePocket && !nearEndPocketY) {
      b.x = minX; railBounce(b, -1, 0, events);
    } else if (b.x > maxX && !nearSidePocket && !nearEndPocketY) {
      b.x = maxX; railBounce(b, 1, 0, events);
    }
    if (b.y < minY && !nearEndPocketX) {
      b.y = minY; railBounce(b, 0, -1, events);
    } else if (b.y > maxY && !nearEndPocketX) {
      b.y = maxY; railBounce(b, 0, 1, events);
    }
    // Segurança absoluta: nunca escapar da mesa pelas bocas.
    if (b.x < rail - 6) { b.x = rail - 6; if (b.vx < 0) b.vx = -b.vx * 0.5; }
    if (b.x > W - rail + 6) { b.x = W - rail + 6; if (b.vx > 0) b.vx = -b.vx * 0.5; }
    if (b.y < rail - 6) { b.y = rail - 6; if (b.vy < 0) b.vy = -b.vy * 0.5; }
    if (b.y > H - rail + 6) { b.y = H - rail + 6; if (b.vy > 0) b.vy = -b.vy * 0.5; }
  }

  // Colisões bola-bola (impulso, massas iguais).
  const min = ballR * 2;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.pocketed) continue;
      let dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min) continue;
      let d = Math.sqrt(d2), nx, ny;
      if (d < 1e-9) {
        // Sobreposição exata: normal pela velocidade relativa (ou +x).
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
        const rm = Math.hypot(rvx, rvy);
        if (rm > 0) { nx = rvx / rm; ny = rvy / rm; } else { nx = 1; ny = 0; }
        d = 0;
      } else { nx = dx / d; ny = dy / d; }
      const overlap = (min - d) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rvx = b.vx - a.vx, rvy = b.vy - a.vy;
      const vn = rvx * nx + rvy * ny;
      const relSpeed = Math.hypot(rvx, rvy);
      if (vn < 0) {
        const e = PHYSICS.restitutionBall;
        const imp = (-(1 + e) * vn) / 2; // impulso por unidade de massa
        a.vx -= imp * nx; a.vy -= imp * ny;
        b.vx += imp * nx; b.vy += imp * ny;
        applyThrow(a, b, nx, ny, imp);
        events.push({ type: 'hit', a: a.id, b: b.id, impact: -vn });
      } else if (relSpeed > 25 && overlap > 0.05) {
        // Contato raspante: as bolas se tocaram e se empurraram mesmo sem
        // aproximação normal neste subpasso — registra o contato (senão
        // vira falta injusta de "não acertou nenhuma bola").
        events.push({ type: 'hit', a: a.id, b: b.id, impact: Math.max(0, -vn) });
      }
    }
  }
}

// Atrito com o feltro: deslizamento -> rolamento -> parada completa.
function integrateFriction(b, dt) {
  const R = BALL_R;
  // Deslizamento do ponto de contato: u = v - ω×(contato) no plano.
  // Rolamento puro: wx = -vy/R, wy = vx/R  =>  u = (vx - R·wy, vy + R·wx).
  const ux = b.vx - R * b.wy, uy = b.vy + R * b.wx;
  const slip = Math.hypot(ux, uy);
  const speed = Math.hypot(b.vx, b.vy);
  if (slip > 1.5) {
    // Atrito cinético oposto ao deslizamento; o deslizamento decai a
    // 3,5×a (translação + rotação), com teto pra não passar do rolamento.
    const a = PHYSICS.slideAccel;
    const scale = Math.min(1, slip / (3.5 * a * dt));
    const ax = -a * (ux / slip) * scale, ay = -a * (uy / slip) * scale;
    b.vx += ax * dt; b.vy += ay * dt;
    b.wx += (2.5 / R) * ay * dt;
    b.wy -= (2.5 / R) * ax * dt;
  } else if (speed > 0) {
    // Rolamento: desaceleração progressiva até parar de vez.
    const dec = (PHYSICS.rollDecel + PHYSICS.rollViscous * speed) * dt;
    const ns = speed - dec;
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
  // Giro lateral decai por atrito próprio e morre em tempo finito.
  if (b.wz !== 0) {
    b.wz *= Math.exp(-dt / PHYSICS.spinDecayTau);
    if (Math.abs(b.wz) < 0.6) b.wz = 0;
  }
}

// Throw: atrito tangencial entre bolas (pequeno, limitado, conserva momento).
function applyThrow(a, b, nx, ny, normalImpulse) {
  const R = BALL_R;
  const tx = -ny, ty = nx; // tangente
  // Velocidade superficial relativa no contato (inclui giro lateral).
  const surfA = (a.vx * tx + a.vy * ty) - R * a.wz;
  const surfB = (b.vx * tx + b.vy * ty) + R * b.wz;
  const rel = surfB - surfA;
  if (Math.abs(rel) < 1) return;
  const maxThrow = PHYSICS.ballFriction * normalImpulse * 2;
  const jt = Math.max(-maxThrow, Math.min(maxThrow, -rel * 0.18));
  a.vx -= jt * tx; a.vy -= jt * ty;
  b.vx += jt * tx; b.vy += jt * ty;
  a.wz -= (2.5 / R) * jt;
  b.wz -= (2.5 / R) * jt;
}

// Rebote na tabela: restituição + atrito tangencial + efeito do giro lateral.
// (nx,ny) = normal externa (pra onde a bola estava indo).
function railBounce(b, nx, ny, events) {
  const vn = b.vx * nx + b.vy * ny;
  if (vn <= 0) return;
  const e = PHYSICS.restitutionRail;
  const tx = -ny, ty = nx;
  const vt = b.vx * tx + b.vy * ty;
  // Deslizamento tangencial do ponto de contato com a tabela.
  const slipT = vt - BALL_R * b.wz;
  const maxFriction = PHYSICS.railFriction * (1 + e) * vn;
  let dvt = -Math.sign(slipT) * Math.min(maxFriction, Math.abs(slipT) * 0.55);
  if (!Number.isFinite(dvt)) dvt = 0;
  const vnOut = -e * vn;
  b.vx = nx * vnOut + tx * (vt + dvt);
  b.vy = ny * vnOut + ty * (vt + dvt);
  b.wz -= (2.5 / BALL_R) * dvt;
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
export function aimRay(balls, x, y, dx, dy, ignoreId = 0) {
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
  // Caçapas: se o centro passa perto o bastante do centro da caçapa, a
  // física captura — a linha termina dentro da caçapa, não na tabela.
  POCKETS.forEach((pk, pocketIndex) => {
    const ox = pk.x - x, oy = pk.y - y;
    const proj = ox * dx + oy * dy;
    if (proj <= 0) return;
    const perp2 = ox * ox + oy * oy - proj * proj;
    const cap = POCKET_R * 0.92;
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
 */
export function aimGuide(balls, angle) {
  const cue = balls.find((b) => b.id === 0);
  const dx = Math.cos(angle), dy = Math.sin(angle);
  const hit = aimRay(balls, cue.x, cue.y, dx, dy, 0);
  if (hit.type === 'ball') {
    const gx = hit.end.x, gy = hit.end.y;
    let tx = hit.ball.x - gx, ty = hit.ball.y - gy;
    const tm = Math.hypot(tx, ty) || 1; tx /= tm; ty /= tm;
    let px = -ty, py = tx;
    if (px * dx + py * dy < 0) { px = -px; py = -py; }
    // Seta do alvo: até 84 un. ou o primeiro obstáculo (sem atravessar nada).
    const arrow = aimRay(balls, hit.ball.x, hit.ball.y, tx, ty, hit.ball.id);
    const arrowLen = Math.min(84, arrow.t);
    return {
      end: { x: gx, y: gy }, ghost: { x: gx, y: gy },
      contactPoint: { x: (gx + hit.ball.x) / 2, y: (gy + hit.ball.y) / 2 },
      targetId: hit.ball.id, targetPos: { x: hit.ball.x, y: hit.ball.y },
      targetDir: { x: tx, y: ty }, tangentDir: { x: px, y: py },
      targetArrowEnd: { x: hit.ball.x + tx * arrowLen, y: hit.ball.y + ty * arrowLen },
      targetArrowType: arrow.type,
      endType: 'ball', hitRail: false, distance: hit.t,
    };
  }
  return {
    end: hit.end, ghost: null, contactPoint: null,
    targetId: null, targetPos: null, targetDir: null, tangentDir: null,
    targetArrowEnd: null, targetArrowType: null,
    endType: hit.type, pocketIndex: hit.pocketIndex ?? null,
    hitRail: hit.type === 'rail' || hit.type === 'jaw', distance: hit.t,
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
  strikeCue(cue, angle, power, opts.spin || null);

  let acc = 0, elapsed = 0, finished = false;
  const session = {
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
          ok: true, training: true, pocketed: session.pocketed,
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
      state.log.push({ type: 'shot', pocketed: session.pocketed, foul: result.foul, reason: result.reason });
      session.result = {
        ok: true, events: session.events, pocketed: session.pocketed,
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
 * bloqueado (branca->fantasma e alvo->caçapa). Sem efeito (spin) por desenho.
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
      const gx = t.x - (dx / distTP) * BALL_R * 2;
      const gy = t.y - (dy / distTP) * BALL_R * 2;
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
  const power = Math.max(0.18, Math.min(0.85, 0.16 + best.dist / 1100));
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
