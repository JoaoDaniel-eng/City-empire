// controles.test.js — controles de tacada v1.9.0 (lógica pura):
// Ctrl+mouse (velocidade -> força, cancelamentos), barra lateral
// (puxar/soltar/cancelar), mira fina e migração dos ajustes no save.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic/index.js';

test('curva Ctrl+mouse: lento=suave, rápido=forte, quebra=1, abaixo do mínimo=0', () => {
  assert.equal(L.mouseVelocityToPower(0), 0);
  assert.equal(L.mouseVelocityToPower(69), 0, 'abaixo da velocidade mínima não taca');
  const suave = L.mouseVelocityToPower(150);
  const media = L.mouseVelocityToPower(600);
  const forte = L.mouseVelocityToPower(1600);
  assert.ok(suave >= 0.02 && suave < 0.15, `toque suave ${suave}`);
  assert.ok(media > 0.35 && media < 0.55, `média ${media}`);
  assert.ok(forte > 0.75 && forte < 0.9, `forte ${forte}`);
  assert.equal(L.mouseVelocityToPower(3000), 1, 'quebra');
  assert.equal(L.mouseVelocityToPower(9000), 1);
  // monotônica e sensibilidade escala a velocidade efetiva
  let prev = 0;
  for (let v = 70; v <= 3000; v += 70) {
    const p = L.mouseVelocityToPower(v);
    assert.ok(p >= prev, `monotônica em ${v}`);
    prev = p;
  }
  assert.ok(L.mouseVelocityToPower(600, 1.45) > media, 'sensibilidade rápida força mais');
  assert.ok(L.mouseVelocityToPower(600, 0.7) < media, 'sensibilidade suave força menos');
  console.log('  curva px/s->força:', [100, 150, 300, 600, 1000, 1600, 2400, 3000]
    .map(v => `${v}=${Math.round(L.mouseVelocityToPower(v) * 100)}%`).join(' '));
});

test('gesto Ctrl: recuar e avançar rápido taca com força da velocidade final', () => {
  const g = L.createMouseStroke(1);
  // recua 200px em 400ms, pausa curta, avança 200px em 200ms (1000px/s)
  let ev = g.move(0, 0);
  for (let i = 1; i <= 10; i++) ev = g.move(i * 20, i * 40);
  assert.equal(ev.type, 'pull');
  assert.ok(Math.abs(ev.pullFrac - 200 / 260) < 1e-9);
  for (let i = 1; i <= 10; i++) ev = g.move(200 - i * 20, 400 + i * 20);
  assert.equal(ev.type, 'contact');
  assert.ok(ev.velocity > 800 && ev.velocity < 1300, `velocidade final ${ev.velocity}`);
  assert.ok(ev.power > 0.5 && ev.power < 0.75, `força ${ev.power}`);
});

test('gesto Ctrl: avanço lento demais cancela (não vira tacada acidental)', () => {
  const g = L.createMouseStroke(1);
  g.move(0, 0);
  for (let i = 1; i <= 5; i++) g.move(i * 20, i * 40); // recua 100px
  let ev;
  for (let i = 1; i <= 10; i++) ev = g.move(100 - i * 10, 200 + i * 200); // 50px/s
  assert.equal(ev.type, 'cancel-slow');
  assert.equal(ev.power, 0);
});

test('gesto Ctrl: sem recuo mínimo não há contato; recuar e parar expira', () => {
  const g = L.createMouseStroke(1);
  g.move(0, 0); g.move(10, 50);
  const ev = g.move(0, 80); // voltou sem recuar o mínimo
  assert.notEqual(ev.type, 'contact');
  const g2 = L.createMouseStroke(1);
  g2.move(0, 0); g2.move(150, 300);
  assert.equal(g2.idleExpired(300 + L.SHOT_CONTROL.idleResetMs - 1, 150), false);
  assert.equal(g2.idleExpired(300 + L.SHOT_CONTROL.idleResetMs, 150), true);
});

test('barra lateral: puxar carrega proporcional, soltar taca, topo cancela', () => {
  const b = L.createBarStroke(1);
  assert.equal(b.pull(0).power, 0);
  const meio = b.pull(130); // metade da viagem (260px)
  assert.ok(Math.abs(meio.frac - 0.5) < 1e-9);
  assert.ok(meio.power > 0.4 && meio.power < 0.55, `meia barra ${meio.power}`);
  const rel = b.release();
  assert.equal(rel.type, 'shoot');
  assert.equal(rel.power, meio.power);

  const b2 = L.createBarStroke(1);
  b2.pull(200);
  b2.pull(4); // voltou ao topo antes de soltar
  assert.equal(b2.release().type, 'cancel');

  const b3 = L.createBarStroke(1);
  b3.pull(6); // toque acidental curto
  assert.equal(b3.release().type, 'cancel');

  const b4 = L.createBarStroke(1);
  const max = b4.pull(400);
  assert.equal(max.frac, 1);
  assert.equal(max.power, 1);
  assert.equal(max.hitMax, true, 'vibração na força máxima (uma vez)');
  assert.equal(b4.pull(400).hitMax, false);
  // sensibilidade: viagem menor = carrega mais rápido
  assert.ok(L.createBarStroke(1.45).pull(130).frac > 0.5);
  assert.ok(L.createBarStroke(0.7).pull(130).frac < 0.5);
  console.log('  barra frac->força:', [0.1, 0.25, 0.5, 0.75, 1]
    .map(f => `${Math.round(f * 100)}%=${Math.round(L.barPullToPower(f) * 100)}%`).join(' '));
});

test('mira fina: arrasto lento gira menos por pixel que arrasto rápido', () => {
  const lento = L.fineAimDelta(10, 200, 1);  // 0,05 px/ms
  const rapido = L.fineAimDelta(10, 10, 1);  // 1 px/ms
  assert.ok(lento > 0 && lento < rapido / 2, `lento ${lento} rápido ${rapido}`);
  assert.ok(Math.abs(L.fineAimDelta(-10, 200, 1) + lento) < 1e-12, 'sinal acompanha o arrasto');
});

test('pointer lock: arrasto longo gira >360° sem travar na borda (v1.10.1)', () => {
  // Com lock, clientX fica parado na borda (1279 numa tela de 1280) e o
  // delta vem de movementX: acumular além da largura da tela gira sem parar.
  let angle = 0, totalPx = 0;
  const prev = { x: 1279, y: 400 };
  for (let i = 0; i < 200; i++) {
    const { dx, dy } = L.dragDelta(
      { clientX: 1279, clientY: 400, movementX: 40, movementY: 0 }, prev, true);
    assert.equal(dx, 40);
    assert.equal(dy, 0);
    totalPx += dx;
    angle += L.fineAimDelta(dx, 16, 1); // mesma sensibilidade do arrasto
  }
  assert.ok(totalPx > 1280 * 4, `acumulou ${totalPx}px (>> largura da tela)`);
  assert.ok(angle > Math.PI * 2, `girou ${(angle * 57.3).toFixed(0)}° (>360°)`);
  console.log(`  pointer lock: ${totalPx}px acumulados = ${(angle * 57.3).toFixed(0)}° de giro contínuo`);
  // sentido inverso também acumula (girar pro outro lado sem limite)
  let back = 0;
  for (let i = 0; i < 200; i++) {
    const { dx } = L.dragDelta(
      { clientX: 0, clientY: 400, movementX: -40, movementY: 0 }, prev, true);
    back += L.fineAimDelta(dx, 16, 1);
  }
  assert.ok(back < -Math.PI * 2, `giro inverso ${(back * 57.3).toFixed(0)}°`);
});

test('sem pointer lock (negado): fallback usa clientX/Y como antes', () => {
  const prev = { x: 100, y: 200 };
  // movementX presente mas lock desligado: vale a diferença de clientX
  assert.deepEqual(
    L.dragDelta({ clientX: 130, clientY: 190, movementX: 999, movementY: 999 }, prev, false),
    { dx: 30, dy: -10 });
  // na borda sem lock o delta zera (comportamento antigo, sem quebrar)
  assert.deepEqual(
    L.dragDelta({ clientX: 1279, clientY: 400, movementX: 40, movementY: 0 },
      { x: 1279, y: 400 }, false),
    { dx: 0, dy: 0 });
});

test('save: ajustes novos com padrão e migração segura de save antigo', () => {
  const d = L.defaultSave();
  assert.equal(d.settings.shotSens, 1);
  assert.equal(d.settings.barSens, 1);
  assert.equal(d.settings.shotBarSide, 'direita');
  // save da v1.8 (sem as chaves) ganha os padrões sem perder o resto
  const antigo = L.sanitizeSave({ version: 3, tampinhas: 123,
    settings: { quality: 'baixa', aimSens: 1.6 } });
  assert.equal(antigo.tampinhas, 123);
  assert.equal(antigo.settings.aimSens, 1.6);
  assert.equal(antigo.settings.shotSens, 1);
  assert.equal(antigo.settings.shotBarSide, 'direita');
  // valores válidos persistem; inválidos são saneados
  const novo = L.sanitizeSave({ version: 3,
    settings: { shotSens: 1.45, barSens: 0.7, shotBarSide: 'esquerda' } });
  assert.equal(novo.settings.shotSens, 1.45);
  assert.equal(novo.settings.barSens, 0.7);
  assert.equal(novo.settings.shotBarSide, 'esquerda');
  const lixo = L.sanitizeSave({ version: 3,
    settings: { shotSens: 99, barSens: 'x', shotBarSide: 'meio' } });
  assert.equal(lixo.settings.shotSens, 2.5);
  assert.equal(lixo.settings.barSens, 1);
  assert.equal(lixo.settings.shotBarSide, 'direita');
});
