// Melhoria de gráficos: lógica visual testável (detalhe por zoom/qualidade,
// variação determinística, mistura de cores, projeção isométrica).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  visualDetailLevel, gfxHash, gfxMix, isoToWorld, worldToTile,
} from '../src/ui/render.js';

test('detalhe visual escala com zoom e qualidade (Economia reduz)', () => {
  assert.equal(visualDetailLevel(0.42, 'alta'), 0); // longe: essencial
  assert.equal(visualDetailLevel(0.7, 'alta'), 1);
  assert.equal(visualDetailLevel(1.7, 'alta'), 2); // perto: detalhe fino
  assert.equal(visualDetailLevel(1.7, 'media'), 2);
  assert.equal(visualDetailLevel(0.7, 'media'), 1);
  assert.equal(visualDetailLevel(1.7, 'baixa'), 0); // Economia sempre essencial
  assert.equal(visualDetailLevel(0.42, 'baixa'), 0);
});

test('variação visual é determinística e fica em 0..1', () => {
  for (let x = -3; x < 20; x++) {
    for (let y = -3; y < 20; y++) {
      const v = gfxHash(x, y, 3);
      assert.ok(v >= 0 && v < 1, `hash fora do intervalo: ${v}`);
      assert.equal(v, gfxHash(x, y, 3)); // estável entre quadros/saves
    }
  }
  assert.notEqual(gfxHash(1, 2, 3), gfxHash(2, 1, 3));
});

test('mistura de cores respeita extremos e alfa', () => {
  assert.equal(gfxMix('#000000', '#ffffff', 0), 'rgba(0,0,0,1)');
  assert.equal(gfxMix('#000000', '#ffffff', 1), 'rgba(255,255,255,1)');
  assert.equal(gfxMix('#000000', '#ffffff', 0.5, 0.5), 'rgba(128,128,128,0.5)');
  assert.equal(gfxMix('rgba(70,130,190,0.85)', '#ffffff', 0), 'rgba(70,130,190,1)');
});

test('projeção isométrica ida e volta preserva o terreno', () => {
  for (const [x, y] of [[0, 0], [3, 5], [15, 15], [7, 1]]) {
    const w = isoToWorld(x + 0.5, y + 0.5);
    assert.deepEqual(worldToTile(w.x, w.y), { x, y });
  }
});
