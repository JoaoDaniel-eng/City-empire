// Testes da mira 3D completa + câmera: previsão (mesmo stepper) vs
// resultado real, obstáculos, custo da previsão e colisão da câmera.
// Rodar: node --test testes/mira.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic/sinuca.js';
import { BotecoWorld, POOL_3D } from '../src/three/world.js';
import { BALL_COLORS } from '../src/three/textures.js';
import * as THREE from 'three';
import { readFileSync } from 'node:fs';

const ball = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, wx: 0, wy: 0, wz: 0, pocketed: false });

// Roda a tacada real e devolve onde branca/alvo estavam no 1º contato.
function actualContact(balls, angle, power, spin) {
  const sim = balls.map((b) => ({ ...b }));
  const cue = sim.find((b) => b.id === 0);
  L.strikeCue(cue, angle, power, spin);
  for (let i = 0; i < 480 * 4 && L.ballsMoving(sim); i++) {
    const evs = L.stepPhysics(sim, L.PHYSICS.dt);
    const hit = evs.find((e) => e.type === 'hit' && (e.a === 0 || e.b === 0));
    if (hit) return { ghost: { x: cue.x, y: cue.y }, targetId: hit.a === 0 ? hit.b : hit.a, sim };
  }
  return { ghost: null, targetId: null, sim };
}

const scenarios = [
  ['frontal', [ball(0, 180, 420), ball(1, 180, 300)], -Math.PI / 2, 0.45, null],
  ['corte', [ball(0, 120, 450), ball(3, 210, 260), ball(9, 90, 180)],
    Math.atan2(260 - 450, 210 - 120) + 0.035, 0.55, null],
  ['follow', [ball(0, 180, 420), ball(1, 180, 300)], -Math.PI / 2, 0.45, { a: 0, b: 0.45 }],
  ['draw', [ball(0, 180, 420), ball(1, 180, 300)], -Math.PI / 2, 0.45, { a: 0, b: -0.45 }],
  ['english', [ball(0, 180, 460), ball(5, 200, 240)], Math.atan2(240 - 460, 200 - 180), 0.6, { a: 0.45, b: 0.1 }],
];

test('mira: previsão bate com a tacada real (fantasma e alvo)', () => {
  for (const [name, balls, angle, power, spin] of scenarios) {
    const pred = L.predictShot(balls, angle, power, spin);
    const actual = actualContact(balls, angle, power, spin);
    assert.equal(pred.targetId, actual.targetId, `${name}: mesmo alvo`);
    assert.ok(pred.ghost && actual.ghost, `${name}: contato existe`);
    const dev = Math.hypot(pred.ghost.x - actual.ghost.x, pred.ghost.y - actual.ghost.y);
    assert.ok(dev < 1.5, `${name}: desvio do fantasma ${dev.toFixed(2)} un. (< 1,5)`);
    assert.ok(pred.cuePath.length > 3, `${name}: trajetória da branca desenhada`);
    assert.ok(pred.targetPath.length > 2, `${name}: trajetória do alvo desenhada`);
  }
});

test('mira: follow/draw/english mudam a previsão de verdade', () => {
  const balls = [ball(0, 180, 420), ball(1, 180, 300)];
  const follow = L.predictShot(balls, -Math.PI / 2, 0.45, { a: 0, b: 0.45 });
  const draw = L.predictShot(balls, -Math.PI / 2, 0.45, { a: 0, b: -0.45 });
  const followEnd = follow.cuePath[follow.cuePath.length - 1];
  const drawEnd = draw.cuePath[draw.cuePath.length - 1];
  assert.ok(followEnd.y < drawEnd.y - 40,
    `follow termina à frente do draw (${followEnd.y.toFixed(0)} vs ${drawEnd.y.toFixed(0)})`);
});

test('mira: nenhuma linha atravessa bola ou tabela; bloqueio é respeitado', () => {
  // bola bloqueando o caminho: a previsão acerta a bloqueadora, não o alvo
  const balls = [ball(0, 180, 500), ball(11, 180, 380), ball(3, 180, 240)];
  const pred = L.predictShot(balls, -Math.PI / 2, 0.6, null);
  assert.equal(pred.targetId, 11, 'primeiro contato é a bola que bloqueia');
  for (const p of pred.cuePath) {
    assert.ok(p.x >= L.RAIL - 6 && p.x <= L.TABLE_W - L.RAIL + 6, 'dentro da mesa (x)');
    assert.ok(p.y >= L.RAIL - 6 && p.y <= L.TABLE_H - L.RAIL + 6, 'dentro da mesa (y)');
    const dBlock = Math.hypot(p.x - 180, p.y - 380);
    assert.ok(dBlock >= L.BALL_R * 2 - 2.5 || p.y > 380,
      'linha não atravessa a bola bloqueadora');
  }
  // mira livre pra tabela: caminho para no rebote, sem sair da mesa
  const livre = L.predictShot([ball(0, 180, 320)], 0.4, 0.7, null);
  assert.equal(livre.targetId, null);
  assert.ok(livre.cuePath.every((p) =>
    p.x <= L.TABLE_W - L.RAIL + 6 && p.y <= L.TABLE_H - L.RAIL + 6));
});

test('mira: caçapa prevista quando a tacada encaçapa', () => {
  const balls = [ball(0, 118, 118), ball(1, 62, 62), ball(8, 300, 500)];
  const pred = L.predictShot(balls, Math.atan2(62 - 118, 62 - 118), 0.5, null);
  assert.ok(pred.pocketed.includes(1), 'previsão mostra a bola caindo');
});

test('mira: custo da previsão medido (orçamento da mira)', () => {
  const s = L.createPoolState();
  for (let i = 0; i < 6; i++) L.predictShot(s.balls, -Math.PI / 2 + i * 0.01, 0.65, null); // aquece o JIT
  const t0 = performance.now();
  const N = 10;
  for (let i = 0; i < N; i++)
    L.predictShot(s.balls, -Math.PI / 2 + i * 0.002, 0.65, { a: 0.2, b: 0.3 });
  const perCall = (performance.now() - t0) / N;
  console.log(`  previsão da quebra: ${perCall.toFixed(1)} ms/chamada (headless; guia instantâneo responde no frame, previsão refina com throttle de 55 ms)`);
  assert.ok(perCall < 40, 'previsão dentro do orçamento');
});

test('v1.9.2: mesa e bolas +25% proporcionais, caçapa sem anel', () => {
  // mesmo fator na mesa e na bola: proporção bola/mesa idêntica à v1.9.1
  assert.equal(POOL_3D.grow, 1.25);
  assert.ok(Math.abs(POOL_3D.w - 1.425) < 1e-9 && Math.abs(POOL_3D.l - 2.85) < 1e-9);
  assert.ok(Math.abs(POOL_3D.ballR * 2 - 0.0814) < 0.001, 'bola Ø~81mm');
  assert.ok(Math.abs((POOL_3D.ballR * 2) / POOL_3D.w - (16 / 280)) < 1e-9,
    'razão bola/feltro igual à lógica (16/280 un.)');
  // anel da caçapa removido da fonte (aro metálico + lábio de couro)
  const world = readFileSync(new URL('../src/three/world.js', import.meta.url), 'utf8');
  assert.ok(!world.includes('poolRimMat') && !world.includes('pocketLeather'),
    'sem aro/lábio ao redor da caçapa');
});

test('v1.10.2: mesa/bolas do standalone, cosméticos trocando, física intacta', () => {
  // tamanho aprovado não muda
  assert.equal(POOL_3D.grow, 1.25);
  assert.ok(Math.abs(POOL_3D.w - 1.425) < 1e-9 && Math.abs(POOL_3D.l - 2.85) < 1e-9);
  const world = readFileSync(new URL('../src/three/world.js', import.meta.url), 'utf8');
  const textures = readFileSync(new URL('../src/three/textures.js', import.meta.url), 'utf8');
  // feltro liso + borracha + madeira escura exatos do standalone
  assert.ok(world.includes('POOL_FELT_VERDE = 0x14663a'), 'feltro 0x14663a');
  assert.ok(world.includes('POOL_CUSH_VERDE = 0x14632f'), 'borracha 0x14632f');
  assert.ok(world.includes('poolWoodMaps(0x5a3a20)'), 'madeira 0x5a3a20');
  assert.ok(textures.includes('export function poolWoodMaps'), 'algoritmo couro portado');
  assert.ok(world.includes('roughness: 0.18'), 'bolas roughness 0,18');
  // sem rede/diamantes/marcações na mesa nova; caçapa preta rente sem anel
  assert.ok(!world.includes('netMat') && !world.includes('sightMat')
    && !world.includes('headLine'), 'mesa limpa, sem rede/diamantes/marcações');
  // bolas: branca/preta/vermelha/azul exatas do standalone, listradas
  // seguem o matiz das lisas (leitura do bola 8 daqui)
  assert.equal(BALL_COLORS[0], '#f7f4ec');
  assert.equal(BALL_COLORS[8], '#151515');
  assert.equal(BALL_COLORS[3], '#c62f22');
  assert.equal(BALL_COLORS[2], '#2456b8');
  for (let id = 9; id <= 15; id++) assert.equal(BALL_COLORS[id], BALL_COLORS[id - 8]);
  // cosméticos de feltro/mesa continuam trocando de verdade
  const w = Object.create(BotecoWorld.prototype);
  const mat = () => ({ color: new THREE.Color(0), sheenColor: new THREE.Color(0) });
  w.feltMat = mat(); w.vinteumFeltMat = mat(); w.poolFeltMat = mat();
  w.setFelt('verde');
  assert.equal(w.poolFeltMat.color.getHex(), 0x14663a, 'verde = standalone');
  assert.equal(w.feltMat.color.getHex(), 0x1e6e46, 'mesa de cartas intacta');
  w.setFelt('azul');
  assert.equal(w.poolFeltMat.color.getHex(), 0x1e4a7a, 'feltro azul troca');
  w.setFelt('verde');
  assert.equal(w.poolFeltMat.color.getHex(), 0x14663a, 'volta ao verde standalone');
  const dark = { map: 'dark' }, light = { map: 'light' };
  w._poolWoodDarkMaps = { map: dark, normalMap: dark, roughnessMap: dark };
  w._poolWoodLightMaps = { map: light, normalMap: light, roughnessMap: light };
  w.poolWoodMat = mat(); w.poolWoodDarkMat = mat(); w.poolCushMat = mat();
  w.setTableStyle('classica');
  assert.equal(w.poolWoodMat.map, dark);
  assert.equal(w.poolWoodMat.color.getHex(), 0xffffff, 'clássica sem tingimento');
  assert.equal(w.poolCushMat.color.getHex(), 0x14632f);
  w.setTableStyle('rustica');
  assert.equal(w.poolWoodMat.map, light, 'rústica troca o mapa');
  assert.equal(w.poolCushMat.color.getHex(), 0x2e7d4f);
  w.setTableStyle('noite');
  assert.equal(w.poolWoodMat.map, dark);
  assert.notEqual(w.poolWoodMat.color.getHex(), 0xffffff, 'noite tinge');
  w.setTableStyle('classica');
  assert.equal(w.poolWoodMat.color.getHex(), 0xffffff, 'volta à clássica standalone');
});

test('câmera: clamp nunca deixa entrar na mesa nem sair da sala', () => {
  const world = Object.create(BotecoWorld.prototype);
  const cases = [
    { x: 4.9, y: 0.9, z: 0.15 },   // dentro da mesa
    { x: 30, y: 9, z: 30 },        // fora da sala
    { x: -30, y: 0.2, z: -30 },
    { x: 4.9, y: 1.1, z: 0.15 },   // sobre o feltro, baixo demais
  ];
  for (const c of cases) {
    const v = { ...c };
    // _clampPoolCam usa apenas campos x/y/z
    const clamped = world._clampPoolCam(Object.assign(
      { x: v.x, y: v.y, z: v.z }, {}));
    assert.ok(clamped.x >= -7.6 && clamped.x <= 7.6);
    assert.ok(clamped.y >= 1.02 && clamped.y <= 4.05); // abaixo do teto do salão
    assert.ok(clamped.z >= -5.6 && clamped.z <= 6.3);
    const insideTable = Math.abs(clamped.x - 4.9) < 1.425 / 2 + 0.22 &&
      Math.abs(clamped.z - 0.15) < 2.85 / 2 + 0.22; // mesa +25% (v1.9.2)
    if (insideTable) assert.ok(clamped.y >= 0.84 + 0.34, 'acima da mesa');
  }
});

// ---- v1.3.1: os 8 cenários obrigatórios da mira (guia instantâneo +
// previsão segmentada pelo mesmo stepper) ----
test('mira v1.3.1 cenário 1: sem obstáculos, linha para na tabela e rebote aparece', () => {
  const balls = [ball(0, 180, 480), ball(8, 90, 150)];
  const angle = -Math.PI / 2 + 0.62;
  const g = L.aimGuide(balls, angle);
  assert.equal(g.targetId, null);
  assert.ok(['rail', 'jaw', 'pocket'].includes(g.endType), `fim em ${g.endType}`);
  const pred = L.predictShot(balls, angle, 0.6, { a: -0.3, b: 0 });
  assert.ok(pred.cuePrePath.length > 2, 'trecho até a tabela');
  assert.ok(pred.cueReboundPath.length > 1, 'trecho de rebote desenhado');
  for (const p of [...pred.cuePrePath, ...pred.cueReboundPath]) {
    assert.ok(p.x >= L.RAIL - 6.5 && p.x <= L.TABLE_W - L.RAIL + 6.5);
    assert.ok(p.y >= L.RAIL - 6.5 && p.y <= L.TABLE_H - L.RAIL + 6.5);
  }
});

test('mira v1.3.1 cenário 2: direto em outra bola, fantasma exata a 2R', () => {
  const balls = [ball(0, 180, 430), ball(1, 180, 300)];
  const g = L.aimGuide(balls, -Math.PI / 2);
  assert.equal(g.targetId, 1);
  assert.ok(Math.abs(Math.hypot(g.ghost.x - 180, g.ghost.y - 300) - L.BALL_R * 2) < 1e-6,
    'fantasma a exatamente 2R do centro do alvo');
  assert.deepEqual(g.contactPoint, { x: 180, y: 308 });
  assert.ok(Math.abs(g.targetDir.y + 1) < 1e-9, 'alvo sai pra frente');
  const pred = L.predictShot(balls, -Math.PI / 2, 0.45, null);
  assert.ok(Math.hypot(pred.ghost.x - g.ghost.x, pred.ghost.y - g.ghost.y) < 1.5);
  assert.ok(pred.targetMainPath.length > 2, 'trajetória do alvo');
});

test('mira v1.3.1 cenário 3: em ângulo, direção do alvo e pós-colisão', () => {
  const balls = [ball(0, 110, 470), ball(3, 215, 300), ball(11, 90, 200)];
  const angle = Math.atan2(300 - 470, 215 - 110) + 0.045;
  // v1.7.0: guia recebe power/spin (squirt) — mesma tacada da previsão.
  const g = L.aimGuide(balls, angle, { power: 0.55, spin: { a: 0.25, b: 0.2 } });
  assert.equal(g.targetId, 3);
  const pred = L.predictShot(balls, angle, 0.55, { a: 0.25, b: 0.2 });
  assert.equal(pred.targetId, 3);
  assert.ok(pred.cuePostPath.length > 1, 'branca pós-colisão desenhada');
  assert.ok(pred.targetMainPath.length > 1, 'alvo pós-colisão desenhado');
  const dev = Math.hypot(pred.ghost.x - g.ghost.x, pred.ghost.y - g.ghost.y);
  assert.ok(dev < 2, `fantasma guia×previsão desvia ${dev.toFixed(2)} un.`);
});

test('mira v1.3.1 cenário 4: várias alinhadas, primeiro contato é a bloqueadora', () => {
  const balls = [ball(0, 180, 520), ball(11, 180, 400), ball(3, 180, 300), ball(8, 180, 200)];
  const g = L.aimGuide(balls, -Math.PI / 2);
  assert.equal(g.targetId, 11, 'identifica a primeira bola, não a de trás');
  assert.ok(g.targetArrowEnd.y > 300 + L.BALL_R * 2 - 0.5,
    'seta do alvo para antes da próxima bola (não atravessa)');
  const pred = L.predictShot(balls, -Math.PI / 2, 0.6, null);
  assert.equal(pred.targetId, 11);
});

test('mira v1.3.1 cenário 5: perto das tabelas, linha respeita o limite físico', () => {
  const balls = [ball(0, 58, 320), ball(2, 58, 180)];
  const g = L.aimGuide(balls, -Math.PI / 2);
  assert.equal(g.targetId, 2, 'mira colada na tabela ainda acha o alvo');
  const livre = L.aimGuide([ball(0, 58, 260)], Math.PI);
  assert.equal(livre.endType, 'rail');
  assert.ok(Math.abs(livre.end.x - (L.RAIL + L.BALL_R)) < 1e-6,
    'linha para na face da tabela (centro a R dela)');
  const pred = L.predictShot(balls, -Math.PI / 2, 0.4, null);
  assert.ok(pred.cuePrePath.every((p) => p.x >= L.RAIL + L.BALL_R - 0.5));
});

test('mira v1.3.1 cenário 6: perto das caçapas, boca e captura reconhecidas', () => {
  // branca direto pra caçapa de canto: linha termina dentro da caçapa
  const gPocket = L.aimGuide([ball(0, 150, 150)], Math.atan2(40 - 150, 40 - 150));
  assert.equal(gPocket.endType, 'pocket');
  assert.deepEqual(gPocket.end, { x: L.RAIL, y: L.RAIL });
  // alvo na boca: seta do alvo aponta pra caçapa e a previsão encaçapa
  const balls = [ball(0, 155, 155), ball(1, 84, 84), ball(8, 290, 520)];
  const angle = Math.atan2(84 - 155, 84 - 155);
  const g = L.aimGuide(balls, angle);
  assert.equal(g.targetId, 1);
  assert.equal(g.targetArrowType, 'pocket');
  const pred = L.predictShot(balls, angle, 0.5, null);
  assert.ok(pred.pocketed.includes(1), 'previsão mostra a bola caindo');
  assert.ok(pred.targetMainPath.length > 1);
});

test('mira v1.3.1 cenário 7: mudar a direção atualiza alvo e fantasma na hora', () => {
  const balls = [ball(0, 180, 480), ball(1, 120, 300), ball(2, 240, 300)];
  const left = L.aimGuide(balls, Math.atan2(300 - 480, 120 - 180));
  const right = L.aimGuide(balls, Math.atan2(300 - 480, 240 - 180));
  const middle = L.aimGuide(balls, -Math.PI / 2);
  assert.equal(left.targetId, 1);
  assert.equal(right.targetId, 2);
  assert.equal(middle.targetId, null, 'entre as duas, nenhum alvo');
  assert.ok(Math.hypot(left.ghost.x - right.ghost.x, left.ghost.y - right.ghost.y) > 60,
    'fantasma acompanha a direção');
});

test('mira v1.3.1 cenário 8: intensidades diferentes, mesmo contato, alcances distintos', () => {
  const balls = [ball(0, 180, 380), ball(1, 180, 300)];
  const ghosts = [0.15, 0.5, 1].map((p) => L.predictShot(balls, -Math.PI / 2, p, null).ghost);
  for (const gh of ghosts)
    assert.ok(Math.hypot(gh.x - 180, gh.y - 316) < 1.5, 'contato independe da força');
  const soft = L.predictShot(balls, -Math.PI / 2, 0.15, null);
  const strong = L.predictShot(balls, -Math.PI / 2, 0.9, null);
  const softEnd = soft.targetPath[soft.targetPath.length - 1];
  const strongEnd = strong.targetPath[strong.targetPath.length - 1];
  assert.ok(strongEnd.y < softEnd.y - 60,
    `força maior leva o alvo mais longe (${strongEnd.y.toFixed(0)} vs ${softEnd.y.toFixed(0)})`);
  assert.ok(L.cueSpeed(0.02) < L.cueSpeed(0.5) && L.cueSpeed(0.5) < L.cueSpeed(1));
});
