import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { ARCHETYPES, CAST_MODELS, resolveModel } from '../src/three/archetypes.js';
import { CAST } from '../src/three/cast.js';

test('v1.10.0: 5 modelos novos, elenco mapeado, GLBs válidos no projeto', () => {
  assert.deepEqual(Object.keys(ARCHETYPES).sort(),
    ['bartender', 'businessman', 'old_woman', 'punk', 'regular']);
  for (const m of CAST) {
    assert.ok(CAST_MODELS[m.id], `papel ${m.id} mapeado`);
    const r = resolveModel(m);
    assert.equal(r.id, m.model);
    assert.ok(r.height >= 1.55 && r.height <= 1.85, `${m.id} altura humana`);
  }
  for (const [id, a] of Object.entries(ARCHETYPES)) {
    const path = new URL(`../assets/personagens/${a.file}`, import.meta.url);
    assert.ok(existsSync(path), `${a.file} existe`);
    const buf = readFileSync(path);
    assert.equal(buf.toString('ascii', 0, 4), 'glTF', `${id} magic GLB`);
    assert.equal(buf.readUInt32LE(4), 2, `${id} glTF 2.0`);
    assert.equal(buf.readUInt32LE(8), buf.length, `${id} tamanho declarado`);
    const jsonLen = buf.readUInt32LE(12);
    const gltf = JSON.parse(buf.toString('utf8', 20, 20 + jsonLen));
    assert.ok(gltf.skins?.[0]?.joints?.length >= 15, `${id} rig humanoid`);
    const names = gltf.nodes.map((n) => n.name);
    for (const bone of ['Hips', 'Head', 'UpperArm.L', 'Hand.R', 'Foot.L'])
      assert.ok(names.includes(bone), `${id} bone ${bone}`);
    assert.ok(gltf.materials.every((m) => m.pbrMetallicRoughness?.baseColorTexture
      && m.normalTexture && m.pbrMetallicRoughness?.metallicRoughnessTexture),
    `${id} materiais PBR completos`);
    assert.ok(statSync(path).size < 1024 * 1024, `${id} < 1MB`);
  }
});
