// Testes da física da sinuca (v1.2): conservação, spin, atrito, timestep,
// tunneling, raspão, caçapas, guia, bola na mão e quebra.
// Rodar: node --test testes/fisica.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic/sinuca.js';
import { mulberry32 } from '../src/logic/rng.js';

const ball = (id, x, y, vx = 0, vy = 0) =>
  ({ id, x, y, vx, vy, wx: 0, wy: 0, wz: 0, pocketed: false });
const momentum = (balls) => balls.reduce(
  (acc, b) => [acc[0] + b.vx, acc[1] + b.vy], [0, 0]);
const kinetic = (balls) => balls.reduce(
  (acc, b) => acc + 0.5 * (b.vx * b.vx + b.vy * b.vy), 0);

function runUntilStop(balls, maxSeconds = 25) {
  let t = 0;
  while (L.ballsMoving(balls) && t < maxSeconds) {
    L.stepPhysics(balls, L.PHYSICS.dt);
    t += L.PHYSICS.dt;
  }
  return t;
}

// Colisão isolada: avança até o primeiro hit e devolve antes/depois.
function collide(balls) {
  const before = { p: momentum(balls), ke: kinetic(balls) };
  for (let i = 0; i < 480 * 3; i++) {
    const evs = L.stepPhysics(balls, L.PHYSICS.dt);
    if (evs.some((e) => e.type === 'hit'))
      return { before, after: { p: momentum(balls), ke: kinetic(balls) } };
  }
  throw new Error('colisão não aconteceu');
}

test('física: conservação de momento e energia sem ganho (frontal e cortes)', () => {
  for (const cutDeg of [0, 30, 45, 60]) {
    const offset = Math.sin((cutDeg * Math.PI) / 180) * L.BALL_R * 2;
    const balls = [ball(0, 120, 320, 600, 0), ball(1, 190, 320 + offset)];
    // sem atrito antes do contato: aproxima as bolas
    balls[1].x = 120 + Math.sqrt((2 * L.BALL_R + 6) ** 2 - offset ** 2);
    const { before, after } = collide(balls);
    assert.ok(Math.abs(after.p[0] - before.p[0]) < 12, `momento x corte ${cutDeg}`);
    assert.ok(Math.abs(after.p[1] - before.p[1]) < 12, `momento y corte ${cutDeg}`);
    assert.ok(after.ke <= before.ke * 1.001, `energia não ganha corte ${cutDeg}`);
    assert.ok(after.ke > before.ke * 0.8, `energia razoável corte ${cutDeg}`);
  }
});

test('física: transferência conforme ângulo — frontal transfere quase tudo, corte fino pouco', () => {
  const frontal = [ball(0, 150, 320, 600, 0), ball(1, 172, 320)];
  collide(frontal);
  assert.ok(Math.abs(frontal[0].vx) < 40, `branca quase para no frontal (${frontal[0].vx})`);
  assert.ok(frontal[1].vx > 540, `alvo sai forte (${frontal[1].vx})`);

  const fino = [ball(0, 150, 320, 600, 0), ball(1, 158, 320 + 15.2)];
  collide(fino);
  assert.ok(fino[0].vx > 480, `branca mantém velocidade no corte fino (${fino[0].vx})`);
  assert.ok(Math.hypot(fino[1].vx, fino[1].vy) < 260, 'alvo sai devagar no corte fino');
});

test('física: alvo em movimento e velocidades diferentes conservam momento', () => {
  const balls = [ball(0, 140, 300, 700, 120), ball(1, 168, 308, -150, 40)];
  const { before, after } = collide(balls);
  assert.ok(Math.abs(after.p[0] - before.p[0]) < 14);
  assert.ok(Math.abs(after.p[1] - before.p[1]) < 14);
  assert.ok(after.ke <= before.ke * 1.001);
});

test('física: independência de FPS — mesma tacada a 30/60/120 Hz, mesmo resultado', () => {
  const results = [1 / 30, 1 / 60, 1 / 120].map((frameDt) => {
    const s = L.createPoolState();
    const r = L.simulateShot(s, -Math.PI / 2 + 0.01, 0.9,
      { spin: { a: 0.25, b: 0.3 }, frameDt });
    return {
      pocketed: r.pocketed, foul: r.foul, firstContact: r.firstContact,
      balls: s.balls.map((b) => [b.x, b.y, b.pocketed]),
    };
  });
  for (let i = 1; i < results.length; i++) {
    assert.deepEqual(results[i].pocketed, results[0].pocketed);
    assert.equal(results[i].firstContact, results[0].firstContact);
    results[i].balls.forEach((b, k) => {
      assert.ok(Math.abs(b[0] - results[0].balls[k][0]) < 0.6, `bola ${k} x`);
      assert.ok(Math.abs(b[1] - results[0].balls[k][1]) < 0.6, `bola ${k} y`);
      assert.equal(b[2], results[0].balls[k][2]);
    });
  }
});

test('física: sem tunneling em tacada máxima contra bola e tabela', () => {
  const balls = [ball(0, 80, 320), ball(1, 280, 320)];
  L.strikeCue(balls[0], 0, 1);
  let hit = false, maxCueX = 0;
  for (let i = 0; i < 480 * 4 && L.ballsMoving(balls); i++) {
    const evs = L.stepPhysics(balls, L.PHYSICS.dt);
    if (evs.some((e) => e.type === 'hit')) hit = true;
    if (!hit) maxCueX = Math.max(maxCueX, balls[0].x);
    assert.ok(balls[0].x <= L.TABLE_W - L.RAIL + 6.01, 'branca não escapa');
    assert.ok(balls[1].x <= L.TABLE_W - L.RAIL + 6.01, 'alvo não escapa');
  }
  assert.ok(hit, 'contato registrado');
  assert.ok(maxCueX < 280, 'branca não atravessou o alvo');
});

test('física: atrito — distâncias livres monotônicas, toque suave, parada completa', () => {
  const distances = [];
  for (const p of [0.05, 0.25, 0.5, 0.75, 1]) {
    const b = ball(0, 180, 320);
    L.strikeCue(b, 0, p);
    let dist = 0, t = 0;
    while (L.ballsMoving([b]) && t < 30) {
      const px = b.x, py = b.y;
      L.stepPhysics([b], L.PHYSICS.dt);
      dist += Math.hypot(b.x - px, b.y - py);
      b.x = 180; b.y = 320; // mesa infinita: mede só o atrito
      t += L.PHYSICS.dt;
    }
    assert.equal(b.vx, 0); assert.equal(b.vy, 0);
    // mesa infinita sem tabela: força máxima livre dura ~19s (v1.7.0);
    // na mesa real as tabelas dissipam e a tacada acaba bem antes.
    assert.ok(t < 21, `para em tempo finito (${t}s)`);
    distances.push(dist);
  }
  for (let i = 1; i < distances.length; i++)
    assert.ok(distances[i] > distances[i - 1], 'distância cresce com a força');
  assert.ok(distances[0] < 45, `toque suave anda pouco (${distances[0].toFixed(0)} un.)`);
  // v1.7.0: rolamento Coulomb puro 75 un/s² (antes 130+viscoso) — a
  // distância livre de meia força cresce de propósito (feltro realista,
  // parada ∝ v²); âncora nova medida, não afrouxamento silencioso.
  assert.ok(distances[2] < 560 * 3.6, 'meia força sob controle');
});

test('física: follow avança após frontal, draw volta, centro desliza e rola', () => {
  // Mede a EXCURSÃO da branca (menor y alcançado): com o feltro v1.7.0
  // o alvo rebate na tabela e pode voltar a bater na branca, então a
  // posição final não mede mais follow/draw — a excursão mede.
  const scenario = (spin) => {
    const balls = [ball(0, 180, 420), ball(1, 180, 300)];
    L.strikeCue(balls[0], -Math.PI / 2, 0.45, spin);
    let minY = balls[0].y, t = 0;
    while (L.ballsMoving(balls) && t < 25) {
      L.stepPhysics(balls, L.PHYSICS.dt); t += L.PHYSICS.dt;
      minY = Math.min(minY, balls[0].y);
    }
    return { balls, minY };
  };
  const follow = scenario({ a: 0, b: 0.45 });
  const draw = scenario({ a: 0, b: -0.45 });
  const centro = scenario(null);
  assert.ok(follow.minY < 250, `follow avança além do contato (minY=${follow.minY.toFixed(0)})`);
  assert.ok(draw.minY > 300, `draw não avança além do contato (minY=${draw.minY.toFixed(0)})`);
  assert.ok(centro.minY > follow.minY && centro.minY < draw.minY,
    'centro fica entre follow e draw');
});

test('física: efeito lateral altera a saída da tabela pro lado certo e decai', () => {
  const railShot = (a) => {
    const balls = [ball(0, 180, 220)];
    L.strikeCue(balls[0], 0, 0.5, { a, b: 0.4 }); // pra direita, rolando
    // avança até rebater na tabela direita e medir vy logo depois
    for (let i = 0; i < 480 * 4; i++) {
      const evs = L.stepPhysics(balls, L.PHYSICS.dt);
      if (evs.some((e) => e.type === 'rail')) return balls[0];
    }
    throw new Error('não bateu na tabela');
  };
  const semEfeito = railShot(0);
  const direita = railShot(0.45);
  const esquerda = railShot(-0.45);
  assert.ok(Math.abs(semEfeito.vy) < 25, `sem efeito sai reto (vy=${semEfeito.vy.toFixed(0)})`);
  assert.ok(direita.vy > semEfeito.vy + 30, `efeito direito empurra pra baixo (vy=${direita.vy.toFixed(0)})`);
  assert.ok(esquerda.vy < semEfeito.vy - 30, `efeito esquerdo empurra pra cima (vy=${esquerda.vy.toFixed(0)})`);

  // v1.7.0: spinning residual NÃO segura a tacada (ballsMoving ignora
  // wz sozinho) e decai LINEAR a 10,9 rad/s² com clamp em zero.
  const spinning = ball(0, 180, 320);
  spinning.wz = 40;
  assert.equal(L.ballsMoving([spinning]), false, 'giro residual não segura a tacada');
  for (let i = 0; i < 480; i++) L.stepPhysics([spinning], L.PHYSICS.dt);
  assert.ok(Math.abs(spinning.wz - (40 - 10.9)) < 0.05,
    `decaimento linear 1s: 40 -> ${spinning.wz.toFixed(2)}`);
  for (let i = 0; i < 480 * 4; i++) L.stepPhysics([spinning], L.PHYSICS.dt);
  assert.equal(spinning.wz, 0, 'giro morre em tempo finito (clamp)');
});

test('física: raspão registra contato; sobreposição exata resolve sem explodir', () => {
  let hits = 0;
  for (let fase = 0; fase < 20; fase++) {
    const balls = [ball(0, 100 + fase * 0.19, 320, 1100, 0),
      ball(1, 200, 320 + L.BALL_R * 2 - 0.4)];
    let hit = false;
    for (let i = 0; i < 480 && L.ballsMoving(balls); i++)
      if (L.stepPhysics(balls, L.PHYSICS.dt).some((e) => e.type === 'hit')) hit = true;
    if (hit) hits++;
  }
  assert.equal(hits, 20, 'todo raspão registra contato');

  const overlap = [ball(0, 180, 320, 300, 0), ball(1, 180, 320)];
  const ke0 = kinetic(overlap);
  runUntilStop(overlap);
  assert.ok(Math.hypot(overlap[0].x - overlap[1].x, overlap[0].y - overlap[1].y) >= 0);
  assert.ok(kinetic(overlap) <= ke0);
});

test('física: rack estável sem explosão; quebra encaçapa às vezes', () => {
  const rack = L.rackBalls();
  const ke0 = kinetic(rack);
  for (let i = 0; i < 480; i++) L.stepPhysics(rack, L.PHYSICS.dt);
  assert.ok(kinetic(rack) <= ke0 + 1e-9, 'rack parado não ganha energia');
  assert.ok(rack.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y)));

  let comBola = 0;
  for (let i = 0; i < 60; i++) {
    const s = L.createPoolState();
    const r = L.simulateShot(s, -Math.PI / 2 + (i - 30) * 0.0016, 1);
    if (r.pocketed.length) comBola++;
    assert.ok(s.balls.every((b) =>
      b.x >= L.RAIL - 6.01 && b.x <= L.TABLE_W - L.RAIL + 6.01 &&
      b.y >= L.RAIL - 6.01 && b.y <= L.TABLE_H - L.RAIL + 6.01),
      'nenhuma bola fora da mesa após a quebra');
  }
  assert.ok(comBola >= 3, `quebra encaçapa em parte das tentativas (${comBola}/60)`);
});

test('física: caçapa captura no centro, raspão rápido na borda pode não cair', () => {
  const centro = [ball(1, 180, 120, 0, -500)];
  // mira na caçapa do canto superior esquerdo a partir da diagonal
  centro[0].x = 110; centro[0].y = 110; centro[0].vx = -420; centro[0].vy = -420;
  runUntilStop(centro);
  assert.equal(centro[0].pocketed, true, 'bola na diagonal do canto cai');

  // bola rápida raspando a boca lateral por fora não é sugada de longe
  const raspao = [ball(1, 70, 285, 0, 1400)];
  for (let i = 0; i < 480 && raspao[0].y < 380; i++)
    L.stepPhysics(raspao, L.PHYSICS.dt);
  assert.equal(raspao[0].pocketed, false, 'raspão rápido não cai de longe');
});

test('guia de mira: fantasma no contato, direção do alvo e tangente', () => {
  const balls = [ball(0, 180, 420), ball(1, 180, 300), ball(2, 90, 200)];
  const g = L.aimGuide(balls, -Math.PI / 2);
  assert.equal(g.targetId, 1);
  assert.ok(Math.abs(g.ghost.x - 180) < 0.01 && Math.abs(g.ghost.y - 316) < 0.01,
    `fantasma no contato (${g.ghost.x},${g.ghost.y})`);
  assert.ok(Math.abs(g.targetDir.y + 1) < 0.01, 'alvo sai pra frente');
  const livre = L.aimGuide(balls, Math.PI / 2);
  assert.equal(livre.hitRail, true);
  assert.ok(Math.abs(livre.end.y - (L.TABLE_H - L.RAIL - L.BALL_R)) < 0.01,
    'guia para no limite físico da tabela');
});

test('bola na mão: validação de sobreposição, caçapa e limites', () => {
  const balls = [ball(0, 180, 460), ball(1, 180, 300)];
  assert.equal(L.validCuePlacement(balls, 180, 400), true);
  assert.equal(L.validCuePlacement(balls, 180, 305), false, 'sobreposta');
  assert.equal(L.validCuePlacement(balls, 45, 45), false, 'dentro da caçapa');
  assert.equal(L.validCuePlacement(balls, 20, 320), false, 'fora dos limites');
  const pos = L.findCuePlacement(balls, 180, 300);
  assert.equal(L.validCuePlacement(balls, pos.x, pos.y), true, 'acha posição válida');
});

test('bot: não mira através de bola bloqueando quando há alternativa', () => {
  const s = L.createPoolState();
  s.balls = [ball(0, 180, 500), ball(3, 180, 300), ball(11, 180, 400),
    ball(5, 90, 200), ball(8, 300, 120)];
  s.groups = ['lisas', 'listradas'];
  const aim = L.botAim(s, 1, mulberry32(3));
  assert.equal(aim.targetId, 5, 'escolhe a bola livre, não a bloqueada');
});

test('física: custo do passo com 16 bolas (headless)', () => {
  const s = L.createPoolState();
  L.strikeCue(s.balls[0], -Math.PI / 2, 1);
  const t0 = performance.now();
  let steps = 0;
  while (L.ballsMoving(s.balls) && steps < 480 * 20) {
    L.stepPhysics(s.balls, L.PHYSICS.dt);
    steps++;
  }
  const ms = performance.now() - t0;
  console.log(`  quebra completa: ${steps} subpassos em ${ms.toFixed(1)} ms ` +
    `(${(ms / steps * 1000).toFixed(1)} µs/subpasso, headless)`);
  assert.ok(ms / steps < 0.5, 'subpasso barato o bastante pro celular');
});
