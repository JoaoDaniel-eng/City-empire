// Testes da física avançada da sinuca v1.7.0 LOCAL (Fases 0–5 do plano
// em docs/fisica-avancada-auditoria-plano.md; Fase 6 massé/elevação é
// decisão pendente do Daniel e NÃO está implementada).
// Os 12 cenários do Daniel com números medidos nesta implementação.
// Rodar: node --test testes/fisica-avancada.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as L from '../src/logic/sinuca.js';
import { THIRD_PARTY_CREDITS } from '../src/credits.js';

const ball = (id, x, y, vx = 0, vy = 0) =>
  ({ id, x, y, vx, vy, wx: 0, wy: 0, wz: 0, pocketed: false });
const deg = (r) => (r * 180) / Math.PI;
const speed = (b) => Math.hypot(b.vx, b.vy);
function untilEvent(balls, type, maxSteps = 480 * 5) {
  for (let i = 0; i < maxSteps; i++) {
    const evs = L.stepPhysics(balls, L.PHYSICS.dt);
    if (evs.some((e) => e.type === type)) return evs;
  }
  throw new Error(`evento ${type} não aconteceu`);
}
function runStop(balls, maxSeconds = 30) {
  let t = 0;
  while (L.ballsMoving(balls) && t < maxSeconds) {
    L.stepPhysics(balls, L.PHYSICS.dt);
    t += L.PHYSICS.dt;
  }
  return t;
}
// Throw medido: desvio da direção do alvo em relação à linha de centros
// no contato (CCD => normal exata), corte e velocidade dados.
function throwDeg(cutDeg, v, wz = 0) {
  const off = Math.sin((cutDeg * Math.PI) / 180) * L.BALL_R * 2;
  const bs = [ball(0, 120, 320, v, 0),
    ball(1, 120 + Math.sqrt(22 ** 2 - off ** 2), 320 + off)];
  bs[0].wz = wz;
  untilEvent(bs, 'hit');
  const nAng = Math.atan2(off, Math.sqrt(16 ** 2 - off ** 2));
  return deg(Math.atan2(bs[1].vy, bs[1].vx) - nAng);
}

test('fase 0: avisos MIT/Apache/NOTICE no projeto e no jogo; versão 1.11.0 (legibilidade do Capote, sobre pointer lock 1.10.3/mesa e bolas 1.10.2/personagens 1.10.0/HUD 1.9.1/física 1.7.0)', () => {
  const notices = readFileSync(new URL('../THIRD_PARTY_NOTICES.md', import.meta.url), 'utf8');
  for (const txt of [notices, THIRD_PARTY_CREDITS]) {
    assert.ok(txt.includes('Meta Platforms, Inc. and affiliates'), 'copyright MIT Meta');
    assert.ok(txt.includes('MIT License'), 'texto MIT');
    assert.ok(txt.includes('Evan Kiefl and contributors'), 'copyright pooltool');
    assert.ok(txt.includes('Apache License'), 'texto Apache 2.0');
    assert.ok(txt.includes('NOTICE'), 'NOTICE reproduzido');
    assert.ok(txt.includes('MODIFICADOS para o Capotou em 2026'), 'marcação de modificação §4b');
    assert.ok(txt.includes('10.21105/joss.07301'), 'citação Kiefl 2024');
    assert.ok(txt.includes('CC0 1.0'), 'kit de UI CC0 registrado');
    assert.ok(txt.includes('SIL Open Font License'), 'fontes OFL registradas');
  }
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '1.11.0');
  const server = readFileSync(new URL('../servidor/server.js', import.meta.url), 'utf8');
  assert.ok(server.includes("version: '1.11.0'"), 'health do servidor 1.11.0');
  assert.equal(L.PHYSICS_VERSION, 'fisica-1.7.0');
});

test('cenário 1: frontal — transferência, spin decide a branca, throw ≈ 0 sem english', () => {
  const frontal = (spin) => {
    const bs = [ball(0, 180, 420), ball(1, 180, 300)];
    // compensa o squirt pra tacada ser frontal de verdade
    const ang = -Math.PI / 2 + (spin ? L.squirtAngle(spin.a || 0) : 0);
    L.strikeCue(bs[0], ang, 0.45, spin);
    untilEvent(bs, 'hit');
    return bs;
  };
  const centro = frontal(null);
  assert.ok(speed(centro[0]) < 25, `branca quase para (${speed(centro[0]).toFixed(0)})`);
  assert.ok(speed(centro[1]) > 450, `alvo sai forte (${speed(centro[1]).toFixed(0)})`);
  assert.ok(Math.abs(deg(Math.atan2(centro[1].vy, centro[1].vx) + Math.PI / 2)) < 0.1,
    'throw ≈ 0 sem english');
  const follow = frontal({ a: 0, b: 0.45 });
  const draw = frontal({ a: 0, b: -0.45 });
  assert.ok(speed(follow[1]) > speed(centro[1]), 'follow chega rolando, transfere mais');
  assert.ok(speed(draw[1]) < speed(centro[1]), 'draw chega deslizando pra trás, transfere menos');
  // english frontal: throw pequeno (antes 6,8°; agora ~1°)
  const eng = frontal({ a: 0.45, b: 0 });
  const dev = Math.abs(deg(Math.atan2(eng[1].vy, eng[1].vx) + Math.PI / 2));
  assert.ok(dev > 0.3 && dev < 2, `throw de english frontal ${dev.toFixed(2)}° (≤ ~2°)`);
});

test('cenário 2: cortes 15/30/45/60 — throw × velocidade monótono, pico 4–6° lento', () => {
  const speeds = [150, 400, 900, 1600];
  for (const cut of [15, 30, 45, 60]) {
    const throws = speeds.map((v) => Math.abs(throwDeg(cut, v)));
    for (let i = 1; i < throws.length; i++)
      assert.ok(throws[i] <= throws[i - 1] + 1e-9,
        `corte ${cut}°: throw cai com a velocidade (${throws.map((t) => t.toFixed(2)).join(' > ')})`);
    assert.ok(throws[3] < 1.7, `corte ${cut}° rápido: throw pequeno (${throws[3].toFixed(2)}°)`);
  }
  const pico = Math.max(...[15, 30, 45, 60].map((c) => Math.abs(throwDeg(c, 150))));
  assert.ok(pico >= 4 && pico <= 6, `pico lento ${pico.toFixed(2)}° dentro de 4–6°`);
  // sem troca de sinal em alta velocidade (CCD): sinal constante
  for (const cut of [30, 45, 60]) {
    const signs = speeds.map((v) => Math.sign(throwDeg(cut, v)));
    assert.ok(signs.every((s) => s === signs[0]), `corte ${cut}° sem troca de sinal`);
  }
  // separação stun ≈ 90° (medido ~83° com restituição/throw)
  const bs = [ball(0, 110, 420), ball(1, 215, 300)];
  L.strikeCue(bs[0], Math.atan2(-120, 105) + 0.03, 0.4, null);
  untilEvent(bs, 'hit');
  const sep = Math.abs(deg(Math.atan2(bs[0].vy, bs[0].vx) - Math.atan2(bs[1].vy, bs[1].vx)));
  assert.ok(sep > 75 && sep < 95, `separação stun ${sep.toFixed(1)}°`);
});

test('cenário 3: várias bolas/quebra — sem ganho de energia, sem tunneling, rack estável', () => {
  const rack = L.rackBalls();
  for (let i = 0; i < 480; i++) L.stepPhysics(rack, L.PHYSICS.dt);
  assert.ok(rack.every((b) => b.vx === 0 && b.vy === 0), 'rack parado fica parado');
  let encaixapou = 0;
  for (let i = 0; i < 30; i++) {
    const s = L.createPoolState();
    const r = L.simulateShot(s, -Math.PI / 2 + (i - 15) * 0.002, 1);
    if (r.pocketed.length) encaixapou++;
    assert.ok(s.balls.every((b) =>
      b.x >= L.RAIL - 6.01 && b.x <= L.TABLE_W - L.RAIL + 6.01 &&
      b.y >= L.RAIL - 6.01 && b.y <= L.TABLE_H - L.RAIL + 6.01),
      'nenhuma bola fora da mesa após a quebra');
    assert.ok(s.balls.every((b) => Number.isFinite(b.x) && Number.isFinite(b.y)));
  }
  assert.ok(encaixapou >= 1, `quebra encaçapa às vezes (${encaixapou}/30)`);
  // energia total (translação + rotação) nunca ganha numa quebra
  const energy = (balls) => balls.reduce((acc, b) => b.pocketed ? acc :
    acc + 0.5 * (b.vx ** 2 + b.vy ** 2) +
    0.2 * L.BALL_R ** 2 * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2), 0);
  const s = L.createPoolState();
  L.strikeCue(s.balls[0], -Math.PI / 2 + 0.01, 1, { a: 0.2, b: 0.3 });
  let ePrev = energy(s.balls);
  let guard = 0;
  while (L.ballsMoving(s.balls) && guard++ < 480 * 30) {
    L.stepPhysics(s.balls, L.PHYSICS.dt);
    const e = energy(s.balls);
    assert.ok(e <= ePrev * 1.001 + 1, `energia não ganha (${ePrev.toFixed(0)} -> ${e.toFixed(0)})`);
    ePrev = e;
  }
});

test('cenário 4: tabela perpendicular — v_out/v_in rolando/deslizando/follow/draw', () => {
  const railRatio = (setup) => {
    const bs = [ball(0, 295, 260)];
    setup(bs[0]);
    let pre = null;
    for (let i = 0; i < 480 * 5; i++) {
      pre = bs[0].vx;
      const evs = L.stepPhysics(bs, L.PHYSICS.dt);
      if (evs.some((e) => e.type === 'rail')) break;
    }
    return Math.abs(bs[0].vx) / pre;
  };
  for (const v of [200, 600, 1200, 1800]) {
    const r = railRatio((b) => { b.vx = v; b.wy = v / L.BALL_R; });
    assert.ok(Math.abs(r - 0.82) < 0.02, `rolando v=${v}: v_out/v_in=${r.toFixed(3)} (≈e0=0,82)`);
  }
  const deslizando = railRatio((b) => { b.vx = 600; });
  const follow = railRatio((b) => { b.vx = 600; b.wy = 1200 / L.BALL_R; });
  const draw = railRatio((b) => { b.vx = 600; b.wy = -600 / L.BALL_R; });
  assert.ok(deslizando < 0.75, `deslizando morre mais (${deslizando.toFixed(3)})`);
  assert.ok(follow > 0.9, `follow rebote vivo (${follow.toFixed(3)})`);
  assert.ok(draw < 0.6, `draw morre na tabela (${draw.toFixed(3)})`);
  assert.ok(follow > deslizando && deslizando > draw, 'ordem follow > deslizando > draw');
});

test('cenário 5: tabela em ângulo — saída × incidência, dispersão rolando×deslizando', () => {
  const exitAngle = (incDeg, mode) => {
    const a = (incDeg * Math.PI) / 180, v = 700;
    const bs = [ball(0, 285, 170, v * Math.cos(a), v * Math.sin(a))];
    if (mode === 'rolando') { bs[0].wx = -bs[0].vy / 8; bs[0].wy = bs[0].vx / 8; }
    if (mode === 'follow') { bs[0].wx = (-bs[0].vy / 8) * 1.8; bs[0].wy = (bs[0].vx / 8) * 1.8; }
    if (mode === 'draw') { bs[0].wx = bs[0].vy / 8; bs[0].wy = -bs[0].vx / 8; }
    untilEvent(bs, 'rail');
    return deg(Math.atan2(Math.abs(bs[0].vy), Math.abs(bs[0].vx)));
  };
  let maxDisp = 0;
  for (const inc of [15, 30, 45, 60]) {
    const rol = exitAngle(inc, 'rolando');
    const des = exitAngle(inc, 'deslizando');
    maxDisp = Math.max(maxDisp, Math.abs(des - rol));
    assert.ok(des > rol, `incidência ${inc}°: deslizando sai mais rasante (${des.toFixed(1)}° > ${rol.toFixed(1)}°)`);
    assert.ok(exitAngle(inc, 'follow') < rol, `incidência ${inc}°: follow sai mais perpendicular`);
    assert.ok(exitAngle(inc, 'draw') > des, `incidência ${inc}°: draw sai mais rasante que deslizando`);
  }
  // dispersão medida ~9° (literatura/Jewett ~14° em mesa de torneio;
  // aqui e0/μ de boteco — número honesto, não forçado)
  assert.ok(maxDisp > 5 && maxDisp < 16, `dispersão máx rolando×deslizando ${maxDisp.toFixed(1)}°`);
});

test('cenário 6: tacada fraca — toque suave anda pouco, para em tempo finito, lag ∝ v²', () => {
  const freeRun = (power) => {
    const b = ball(0, 180, 320);
    L.strikeCue(b, 0, power, { a: 0, b: 0.4 }); // rolando: só rolamento
    let dist = 0, t = 0;
    while (L.ballsMoving([b]) && t < 30) {
      const px = b.x, py = b.y;
      L.stepPhysics([b], L.PHYSICS.dt);
      dist += Math.hypot(b.x - px, b.y - py);
      b.x = 180; b.y = 320;
      t += L.PHYSICS.dt;
    }
    return { dist, t };
  };
  const fraca = freeRun(0.05);
  assert.ok(fraca.dist < 60, `toque suave anda pouco (${fraca.dist.toFixed(0)} un.)`);
  assert.ok(fraca.t < 2, `para rápido (${fraca.t.toFixed(2)}s)`);
  // rolamento Coulomb puro: distância ∝ v² (lag previsível)
  const d1 = freeRun(0.25).dist, d2 = freeRun(0.5).dist;
  const v1 = L.cueSpeed(0.25), v2 = L.cueSpeed(0.5);
  const ratioDist = d2 / d1, ratioV2 = (v2 / v1) ** 2;
  assert.ok(Math.abs(ratioDist / ratioV2 - 1) < 0.25,
    `distância ∝ v² (dist×${ratioDist.toFixed(2)} vs v²×${ratioV2.toFixed(2)})`);
});

test('cenário 7: tacada forte — sem tunneling/artefato, throw pequeno', () => {
  const bs = [ball(0, 80, 320), ball(1, 280, 320)];
  L.strikeCue(bs[0], 0, 1);
  let hit = false, maxCueX = 0;
  for (let i = 0; i < 480 * 6 && L.ballsMoving(bs); i++) {
    const evs = L.stepPhysics(bs, L.PHYSICS.dt);
    if (evs.some((e) => e.type === 'hit')) hit = true;
    if (!hit) maxCueX = Math.max(maxCueX, bs[0].x);
    assert.ok(bs[0].x <= L.TABLE_W - L.RAIL + 6.01, 'branca não escapa');
  }
  assert.ok(hit && maxCueX < 280, 'contato registrado sem atravessar o alvo');
  assert.ok(Math.abs(throwDeg(45, 1600)) < 1, 'throw forte < 1°');
  assert.ok(Math.abs(throwDeg(45, 1900)) < 1, 'throw máximo < 1°, sem artefato');
});

test('cenário 8: topspin (follow) — avança após frontal e na tabela', () => {
  const bs = [ball(0, 180, 420), ball(1, 180, 300)];
  L.strikeCue(bs[0], -Math.PI / 2, 0.45, { a: 0, b: 0.45 });
  let minY = 420, t = 0;
  while (L.ballsMoving(bs) && t < 25) {
    L.stepPhysics(bs, L.PHYSICS.dt); t += L.PHYSICS.dt;
    minY = Math.min(minY, bs[0].y);
  }
  assert.ok(minY < 250, `follow avança além do contato (minY=${minY.toFixed(0)})`);
});

test('cenário 9: backspin (draw) — volta após frontal, morre na tabela', () => {
  const bs = [ball(0, 180, 420), ball(1, 180, 300)];
  L.strikeCue(bs[0], -Math.PI / 2, 0.45, { a: 0, b: -0.45 });
  untilEvent(bs, 'hit');
  for (let i = 0; i < 240; i++) L.stepPhysics(bs, L.PHYSICS.dt); // 0,5 s
  assert.ok(bs[0].vy > 40, `draw puxa de volta (vy=${bs[0].vy.toFixed(0)} após 0,5s)`);
  assert.ok(bs[0].y > 330, `branca voltou pra trás do contato (y=${bs[0].y.toFixed(0)})`);
});

test('cenário 10: sidespin — squirt, throw ≤ ~2°, gearing cancela, kick, decaimento linear', () => {
  // squirt: ~1,8° no máximo, lado oposto do english
  const b = ball(0, 180, 320);
  const st = L.strikeCue(b, 0, 0.5, { a: 0.5, b: 0 });
  assert.ok(Math.abs(deg(st.squirt) - 1.8) < 0.05, `squirt máx ${deg(st.squirt).toFixed(2)}°`);
  assert.ok(b.vy < 0, 'english direito desvia a branca pra esquerda');
  const b2 = ball(0, 180, 320);
  L.strikeCue(b2, 0, 0.5, { a: -0.5, b: 0 });
  assert.ok(b2.vy > 0, 'english esquerdo desvia pra direita');
  assert.ok(Math.abs(deg(L.squirtAngle(0.25)) - 0.9) < 0.05, 'squirt meio english ~0,9°');
  // gearing english cancela o throw (corte 30°, rel superficial = 0)
  const vt = -300 * Math.sin(Math.PI / 6); // vt da branca no contato
  assert.ok(Math.abs(throwDeg(30, 300, vt / 8)) < 0.35,
    `gearing cancela (throw ${throwDeg(30, 300, vt / 8).toFixed(2)}°)`);
  assert.ok(Math.abs(throwDeg(30, 300, 0)) > 2, 'sem english o throw existe');
  // kick na tabela pro lado do english, mais forte que sem efeito
  const kick = (a) => {
    const bs = [ball(0, 180, 220)];
    L.strikeCue(bs[0], 0, 0.5, { a, b: 0.4 });
    untilEvent(bs, 'rail');
    return bs[0].vy;
  };
  assert.ok(kick(0.45) > 60, `kick english direito (${kick(0.45).toFixed(0)})`);
  assert.ok(kick(-0.45) < -60, `kick english esquerdo (${kick(-0.45).toFixed(0)})`);
  assert.ok(Math.abs(kick(0)) < 5, 'sem english sai reto');
  // decaimento linear do wz + spinning residual não segura a tacada
  const spin = ball(0, 180, 320);
  spin.wz = 100;
  assert.equal(L.ballsMoving([spin]), false);
  for (let i = 0; i < 480; i++) L.stepPhysics([spin], L.PHYSICS.dt);
  assert.ok(Math.abs(spin.wz - 89.1) < 0.05, `wz 100 -> ${spin.wz.toFixed(2)} em 1s (linear)`);
  for (let i = 0; i < 480; i++) L.stepPhysics([spin], L.PHYSICS.dt);
  assert.ok(Math.abs(spin.wz - 78.2) < 0.05, 'segundo segundo cai o mesmo tanto (linear, não exponencial)');
});

test('cenário 11: perto das caçapas — centro/borda × velocidade × ângulo, sem sucção', () => {
  // caçapa lateral esquerda (40,320): aproximação reta com desvio dy
  const attempt = (dy, v) => {
    const bs = [ball(1, 140, 320 + dy, -v, 0)];
    let t = 0;
    while (L.ballsMoving(bs) && t < 4) {
      L.stepPhysics(bs, L.PHYSICS.dt); t += L.PHYSICS.dt;
      if (bs[0].x > 200) break;
    }
    return bs[0].pocketed;
  };
  for (const v of [200, 600, 1200, 1800]) {
    assert.equal(attempt(0, v), true, `centro cai a ${v}`);
    assert.equal(attempt(6, v), true, `dy=6 cai a ${v}`);
    assert.equal(attempt(20, v), false, `dy=20 (2,5R) nunca cai a ${v} — sem sucção`);
  }
  // velocidade decide na borda: dy=10/12 cai devagar, rejeita rápido
  assert.equal(attempt(10, 200), true);
  assert.equal(attempt(10, 1800), false, 'bola torta rápida não cai (mandíbula rejeita)');
  assert.equal(attempt(12, 200), true);
  assert.equal(attempt(12, 1200), false);
  assert.equal(attempt(16, 200), false, 'dy=16 devagar não é sugada (antes caía)');
  // ângulo de entrada: diagonal centrada cai; guia prevê centro e rejeita longe
  const diag = [ball(1, 118, 118, -420, -420)];
  runStop(diag);
  assert.equal(diag[0].pocketed, true, 'diagonal no canto cai');
  const gCentro = L.aimGuide([ball(0, 180, 320), ball(8, 90, 150)], Math.PI,
    { power: 0.5, spin: null });
  assert.equal(gCentro.endType, 'pocket', 'guia prevê a caçapa central');
  const gLonge = L.aimGuide([ball(0, 180, 340)], Math.PI, { power: 0.5, spin: null });
  assert.notEqual(gLonge.endType, 'pocket', 'guia não promete caçapa com desvio de 20');
  // raio de captura encolhe com velocidade e ângulo tangencial
  assert.ok(L.pocketCaptureRadius(200, 1) > L.pocketCaptureRadius(1800, 1));
  assert.ok(L.pocketCaptureRadius(600, 1) > L.pocketCaptureRadius(600, 0));
});

test('cenário 12: sequências — momento/energia, determinismo, registro, custo', () => {
  // momento exato no contato isolado (CCD), inclusive com throw/english
  const bs = [ball(0, 140, 300, 700, 120), ball(1, 168, 308, -150, 40)];
  bs[0].wz = 60;
  const p0 = [bs[0].vx + bs[1].vx, bs[0].vy + bs[1].vy];
  untilEvent(bs, 'hit');
  const p1 = [bs[0].vx + bs[1].vx, bs[0].vy + bs[1].vy];
  assert.ok(Math.abs(p1[0] - p0[0]) < 8 && Math.abs(p1[1] - p0[1]) < 8,
    'momento conservado (só atrito do feltro antes do contato)');
  // determinismo repetido bit-idêntico na mesma engine
  const run = () => {
    const s = L.createPoolState();
    const r = L.simulateShot(s, -Math.PI / 2 + 0.013, 0.95, { spin: { a: 0.2, b: 0.3 } });
    return { json: JSON.stringify(s.balls.map((b) => [b.x, b.y, b.pocketed])), r };
  };
  const r1 = run(), r2 = run();
  assert.equal(r1.json, r2.json, 'mesma tacada, mesmo resultado bit a bit (mesma engine)');
  // registro de sessão completo
  const rec = r1.r.record;
  assert.equal(rec.physicsVersion, 'fisica-1.7.0');
  assert.equal(rec.power, 0.95);
  assert.deepEqual(rec.spin, { a: 0.2, b: 0.3 });
  assert.equal(rec.initialPositions.length, 16);
  assert.ok(rec.initialPositions.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y)));
  // custo: subpasso e previsão medidos (headless, esta VM)
  const s = L.createPoolState();
  L.strikeCue(s.balls[0], -Math.PI / 2, 1);
  const t0 = performance.now();
  let steps = 0;
  while (L.ballsMoving(s.balls) && steps < 480 * 30) {
    L.stepPhysics(s.balls, L.PHYSICS.dt);
    steps++;
  }
  const ms = performance.now() - t0;
  console.log(`  v1.7.0 quebra: ${steps} subpassos em ${ms.toFixed(1)} ms ` +
    `(${(ms / steps * 1000).toFixed(1)} µs/subpasso, duração simulada ${(steps / 480).toFixed(2)}s)`);
  assert.ok(ms / steps < 0.5, 'subpasso barato o bastante pro celular');
  const s2 = L.createPoolState();
  for (let i = 0; i < 6; i++) L.predictShot(s2.balls, -Math.PI / 2 + i * 0.01, 0.65, null);
  const tp = performance.now();
  for (let i = 0; i < 10; i++)
    L.predictShot(s2.balls, -Math.PI / 2 + i * 0.002, 0.65, { a: 0.2, b: 0.3 });
  const perCall = (performance.now() - tp) / 10;
  console.log(`  v1.7.0 previsão da quebra: ${perCall.toFixed(1)} ms/chamada (headless)`);
  assert.ok(perCall < 40, 'previsão dentro do orçamento');
});

test('mira v1.7.0: guia no ângulo efetivo, seta com throw, previsão herda squirt', () => {
  const balls = [ball(0, 180, 460), ball(5, 200, 240)];
  const angle = Math.atan2(240 - 460, 200 - 180);
  const spin = { a: 0.45, b: 0.1 };
  const g = L.aimGuide(balls, angle, { power: 0.6, spin });
  assert.ok(Math.abs(g.effectiveAngle - (angle - L.squirtAngle(0.45))) < 1e-9,
    'guia mira no ângulo efetivo (squirt)');
  assert.ok(Math.abs(deg(g.squirt) - 1.62) < 0.05, `squirt do guia ${deg(g.squirt).toFixed(2)}°`);
  const pred = L.predictShot(balls, angle, 0.6, spin);
  assert.equal(pred.targetId, g.targetId, 'guia e previsão acham o mesmo alvo');
  if (g.ghost && pred.ghost) {
    const dev = Math.hypot(pred.ghost.x - g.ghost.x, pred.ghost.y - g.ghost.y);
    assert.ok(dev < 2, `fantasma guia×previsão desvia ${dev.toFixed(2)} un.`);
  }
  // seta do alvo com throw: corte lento desvia a seta da linha de centros
  const cutBalls = [ball(0, 120, 420), ball(3, 215, 300)];
  const cutAngle = Math.atan2(300 - 420, 215 - 120) + 0.05;
  const gc = L.aimGuide(cutBalls, cutAngle, { power: 0.25, spin: null });
  assert.ok(Math.abs(deg(gc.throwAngle)) > 0.5,
    `throw estimado na seta (${deg(gc.throwAngle).toFixed(2)}°)`);
});

test('bot v1.7.0: compensa throw e encaçapa cenário simples; power recalibrado', () => {
  let ok = 0;
  for (let i = 0; i < 20; i++) {
    const s = L.createPoolState();
    s.balls = [ball(0, 180, 500), ball(3, 150, 300), ball(8, 300, 120)];
    s.groups = ['lisas', 'listradas'];
    const aim = L.botAim(s, 1, () => 0.5);
    assert.ok(aim.power <= 0.78, 'power do bot recalibrado pro feltro novo');
    const r = L.simulateShot(s, aim.angle, aim.power, {});
    if (r.pocketed.includes(3)) ok++;
  }
  assert.ok(ok >= 15, `bot encaçapa ${ok}/20 no cenário simples (skill máxima)`);
});
