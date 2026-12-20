// sinuca.js — Sinuca bola 8 simplificado (porte da Etapa 1) + física.
// Lógica pura, estado JSON.
//
// GEOMETRIA (unidades próprias, as mesmas da Etapa 1 — a cena 3D usa estas
// coordenadas e escala como quiser): mesa TABLE_W×TABLE_H = 360×640, com
// tabela (rail) de 26 em volta; área jogável x∈[37,323], y∈[37,603].
// Origem no canto superior esquerdo, x pra direita, y pra BAIXO (tela).
// Ângulo de tacada em radianos: 0 = +x, positivo gira em direção a +y.
// power é normalizado 0..1 (velocidade inicial ≈ 150 + power×950 un/s).
// Bolas: id 0 = branca, 1–7 lisas, 8 = preta, 9–15 listradas.
//
// Regras simplificadas (Etapa 1): mesa aberta até encaçapar a 1ª bola
// (define lisas/listradas); falta = encaçapar a branca, não acertar bola,
// acertar primeiro bola do grupo errado (ou a 8 com mesa aberta); falta
// passa a vez e dá bola na mão; encaçapar bola do próprio grupo sem falta
// continua jogando; bola 8 só depois de limpar o grupo — 8 cedo ou com
// falta na tacada = derrota. Bolas encaçapadas ficam fora (mesmo do grupo
// adversário). Sem regra de tabela após contato.

import { nextRandom } from './rng.js';

export const TABLE_W = 360;
export const TABLE_H = 640;
export const RAIL = 26;
export const BALL_R = 11;
export const POCKET_R = 18;
export const TABLE = { W: TABLE_W, H: TABLE_H, rail: RAIL, ballR: BALL_R, pocketR: POCKET_R };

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
    { x: rail, y: rail }, { x: W - rail, y: rail },
    { x: rail - 4, y: H / 2 }, { x: W - rail + 4, y: H / 2 },
    { x: rail, y: H - rail }, { x: W - rail, y: H - rail },
  ];
}
export const POCKETS = pockets();

export function rackBalls() {
  const balls = [{ id: 0, x: TABLE.W / 2, y: TABLE.H * 0.72, vx: 0, vy: 0, pocketed: false }];
  const order = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 15, 7];
  const r = TABLE.ballR, apexX = TABLE.W / 2, apexY = TABLE.H * 0.30;
  let k = 0;
  for (let row = 0; row < 5; row++)
    for (let i = 0; i <= row; i++)
      balls.push({ id: order[k++], x: apexX + (i - row / 2) * (r * 2 + 0.6), y: apexY - row * (r * 1.74), vx: 0, vy: 0, pocketed: false });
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
  return balls.some((b) => !b.pocketed && (b.vx !== 0 || b.vy !== 0));
}

/**
 * Um passo de física (muta as bolas, devolve eventos).
 * events: {type:'hit',a,b,impact} {type:'rail',id,impact} {type:'pocket',id}
 */
export function stepPhysics(balls, dt) {
  const events = [];
  const { W, H, rail, ballR, pocketR } = TABLE;
  const minX = rail + ballR, maxX = W - rail - ballR, minY = rail + ballR, maxY = H - rail - ballR;
  const pk = pockets();
  for (const b of balls) {
    if (b.pocketed) continue;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 0) {
      const dec = 130 * dt + sp * 0.55 * dt; // atrito do pano
      const ns = Math.max(0, sp - dec);
      if (ns < 6) { b.vx = 0; b.vy = 0; } else { b.vx *= ns / sp; b.vy *= ns / sp; }
    }
    for (const p of pk) {
      if (Math.hypot(b.x - p.x, b.y - p.y) < pocketR) {
        b.pocketed = true; b.vx = 0; b.vy = 0;
        events.push({ type: 'pocket', id: b.id });
        break;
      }
    }
    if (b.pocketed) continue;
    if (b.x < minX) { b.x = minX; if (b.vx < 0) { events.push({ type: 'rail', id: b.id, impact: -b.vx }); b.vx = -b.vx * 0.78; } }
    if (b.x > maxX) { b.x = maxX; if (b.vx > 0) { events.push({ type: 'rail', id: b.id, impact: b.vx }); b.vx = -b.vx * 0.78; } }
    if (b.y < minY) { b.y = minY; if (b.vy < 0) { events.push({ type: 'rail', id: b.id, impact: -b.vy }); b.vy = -b.vy * 0.78; } }
    if (b.y > maxY) { b.y = maxY; if (b.vy > 0) { events.push({ type: 'rail', id: b.id, impact: b.vy }); b.vy = -b.vy * 0.78; } }
  }
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i]; if (a.pocketed) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j]; if (b.pocketed) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy, min = ballR * 2;
      if (d2 > 0 && d2 < min * min) {
        const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, overlap = (min - d) / 2;
        a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
        const rvx = b.vx - a.vx, rvy = b.vy - a.vy, vn = rvx * nx + rvy * ny;
        if (vn < 0) {
          const rest = 0.96, imp = -(1 + rest) * vn / 2;
          a.vx -= imp * nx; a.vy -= imp * ny; b.vx += imp * nx; b.vy += imp * ny;
          events.push({ type: 'hit', a: a.id, b: b.id, impact: -vn });
        }
      }
    }
  }
  return events;
}

/**
 * Avalia a tacada (porte da Etapa 1).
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
    const legalEight = !open && state.clearedBefore && !shot.scratch;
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
 * Simula a tacada inteira no estado (física em passos fixos até parar),
 * aplica as regras e atualiza turno/grupos/bola na mão/vencedor.
 * opts.cuePos {x,y}: onde recolocar a branca se houver bola na mão.
 * -> {ok, events, pocketed, foul, reason, winner, continueTurn, firstContact, scratch}
 */
export function simulateShot(state, angle, power, opts = {}) {
  if (state.phase !== 'jogando') return { ok: false, error: 'partida encerrada', events: [] };
  const cue = state.balls.find((b) => b.id === 0);
  if (state.ballInHand && opts.cuePos) {
    cue.x = Math.max(RAIL + BALL_R, Math.min(TABLE_W - RAIL - BALL_R, opts.cuePos.x));
    cue.y = Math.max(RAIL + BALL_R, Math.min(TABLE_H - RAIL - BALL_R, opts.cuePos.y));
    cue.pocketed = false;
  }
  if (cue.pocketed) { cue.pocketed = false; cue.x = TABLE_W / 2; cue.y = TABLE_H * 0.72; }
  const clearedBefore = clearedGroup(state, state.turn);
  const speed = 150 + Math.max(0, Math.min(1, power)) * 950;
  cue.vx = Math.cos(angle) * speed;
  cue.vy = Math.sin(angle) * speed;

  const events = [];
  let firstContact = null;
  const pocketed = [];
  let scratch = false;
  const dt = 1 / 240;
  for (let step = 0; step < 240 * 30 && ballsMoving(state.balls); step++) {
    for (const ev of stepPhysics(state.balls, dt)) {
      events.push(ev);
      if (ev.type === 'hit' && firstContact === null && (ev.a === 0 || ev.b === 0))
        firstContact = ev.a === 0 ? ev.b : ev.a;
      if (ev.type === 'pocket') {
        if (ev.id === 0) scratch = true;
        else pocketed.push(ev.id);
      }
    }
  }
  for (const b of state.balls) { b.vx = 0; b.vy = 0; }

  const result = evaluateShot(
    { groups: state.groups, turn: state.turn, clearedBefore },
    { firstContact, pocketed, scratch });
  state.shotCount++;
  if (result.assign) state.groups = result.assign;
  state.ballInHand = result.foul && result.winner === null;
  if (result.winner !== null) {
    state.winner = result.winner;
    state.phase = 'fim';
  } else if (!result.continueTurn) {
    state.turn = 1 - state.turn;
  }
  if (scratch) { // branca volta pra mesa (bola na mão do próximo)
    cue.pocketed = false; cue.x = TABLE_W / 2; cue.y = TABLE_H * 0.72; cue.vx = 0; cue.vy = 0;
  }
  state.log.push({ type: 'shot', pocketed, foul: result.foul, reason: result.reason });
  return { ok: true, events, pocketed, firstContact, scratch, ...result };
}

/**
 * Mira do bot: escolhe bola legal + caçapa pelo método da bola fantasma
 * (ghost ball), com erro de ângulo conforme a skill (0..1).
 * -> {angle, power, targetId, pocketIndex}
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

  let best = null;
  for (const t of targets) {
    pockets().forEach((p, pocketIndex) => {
      const dx = p.x - t.x, dy = p.y - t.y;
      const distTP = Math.hypot(dx, dy);
      // Bola fantasma: onde a branca deve estar no contato.
      const gx = t.x - (dx / distTP) * BALL_R * 2;
      const gy = t.y - (dy / distTP) * BALL_R * 2;
      const distCG = Math.hypot(gx - cue.x, gy - cue.y);
      // Ângulo de corte: quanto mais reto, melhor.
      const cut = Math.abs(Math.atan2(gy - cue.y, gx - cue.x) - Math.atan2(dy, dx));
      const cutPenalty = Math.min(cut, Math.PI * 2 - cut);
      const score = distCG + distTP * 0.7 + cutPenalty * 260;
      if (!best || score < best.score)
        best = { score, target: t, pocketIndex, gx, gy, dist: distCG + distTP };
    });
  }
  let angle = Math.atan2(best.gy - cue.y, best.gx - cue.x);
  const errScale = (1 - Math.max(0, Math.min(1, skill))) * 0.055;
  const gauss = (nextRandom(null, rng) + nextRandom(null, rng) + nextRandom(null, rng) - 1.5) / 1.5;
  angle += gauss * errScale;
  const power = Math.max(0.22, Math.min(0.9, 0.25 + best.dist / 900));
  return { angle, power, targetId: best.target.id, pocketIndex: best.pocketIndex };
}
