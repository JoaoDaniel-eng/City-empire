// City Empire — testes da Fase 4 (i18n, tutorial, configurações,
// balanceamento de longo prazo e endpoint de compra sem Google).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, serializeState, deserializeState, updateSettings,
  normalizeSettings, skipTutorial, advanceTutorial } from '../src/core/sim.js';
import { STRINGS, BUILDING_I18N, MISSION_I18N, LANGUAGES,
  setLanguage, t, buildingName, buildingDesc } from '../src/data/i18n.js';
import { BUILDINGS, MISSIONS, ACHIEVEMENTS } from '../src/data/buildings.js';
import { runBalanceSim } from '../tools/balance-sim.mjs';
import { createApp } from '../server/app.mjs';

const T0 = 1_700_000_000_000;

test('i18n: toda chave existe nos 3 idiomas', () => {
  const base = Object.keys(STRINGS['pt-BR']).sort();
  for (const lang of LANGUAGES) {
    assert.deepEqual(Object.keys(STRINGS[lang.id]).sort(), base, `chaves divergentes em ${lang.id}`);
    for (const key of base) assert.ok(STRINGS[lang.id][key].length > 0, `${lang.id}.${key} vazia`);
  }
});

test('i18n: 53 edifícios e missões/conquistas traduzidos EN/ES', () => {
  assert.equal(Object.keys(BUILDINGS).length, 53);
  for (const def of Object.values(BUILDINGS)) {
    assert.ok(BUILDING_I18N[def.id], `sem tradução: ${def.id}`);
    assert.equal(BUILDING_I18N[def.id].length, 4);
    for (const text of BUILDING_I18N[def.id]) assert.ok(text.length > 2);
  }
  for (const m of [...MISSIONS, ...ACHIEVEMENTS]) {
    assert.ok(MISSION_I18N[m.id], `sem tradução de missão: ${m.id}`);
  }
  setLanguage('en');
  assert.equal(buildingName(BUILDINGS.prefeitura), 'City Hall');
  assert.match(buildingDesc(BUILDINGS.mercado), /commerce/i);
  assert.equal(t('build'), '🏗️ Build');
  setLanguage('es');
  assert.equal(buildingName(BUILDINGS.prefeitura), 'Ayuntamiento');
  assert.equal(t('missions'), '🎯 Misiones');
  setLanguage('pt-BR');
  assert.equal(buildingName(BUILDINGS.prefeitura), 'Prefeitura');
  assert.equal(setLanguage('xx'), 'pt-BR'); // idioma inválido cai no padrão
});

test('tutorial: pular persiste, avançar conclui, veterano não é forçado', () => {
  const fresh = createState(T0);
  assert.equal(fresh.tutorial.introSeen, false);
  advanceTutorial(fresh, 1);
  assert.equal(fresh.tutorial.introSeen, true);
  assert.equal(fresh.tutorialDone, false);
  skipTutorial(fresh);
  const restored = deserializeState(serializeState(fresh, T0), T0).state;
  assert.equal(restored.tutorialDone, true);
  assert.equal(restored.tutorial.skipped, true);

  const s2 = createState(T0);
  advanceTutorial(s2, 5);
  assert.equal(s2.tutorialDone, true);

  // Save antigo (sem tutorial/settings) com cidade construída: não força intro.
  const legacy = createState(T0);
  legacy.buildings.push({ id: 1, type: 'prefeitura', x: 3, y: 3, level: 1, stored: 0, invested: 0, placedAt: T0, readyAt: T0 });
  delete legacy.tutorial; delete legacy.settings; legacy.tutorialDone = false;
  const migrated = deserializeState(JSON.stringify(legacy), T0).state;
  assert.equal(migrated.tutorial.introSeen, true);
  assert.equal(migrated.tutorialDone, true);
});

test('configurações: persistem, normalizam e respeitam legado soundOn', () => {
  const s = createState(T0);
  updateSettings(s, { language: 'es', quality: 'baixa', batterySaver: true,
    animations: false, uiScale: 1.3, contrast: true, music: false, vibration: false });
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.settings.language, 'es');
  assert.equal(restored.settings.quality, 'baixa');
  assert.equal(restored.settings.batterySaver, true);
  assert.equal(restored.settings.animations, false);
  assert.equal(restored.settings.uiScale, 1.3);
  assert.equal(restored.settings.contrast, true);
  assert.equal(restored.settings.music, false);
  assert.equal(restored.settings.vibration, false);
  // valores inválidos voltam ao padrão
  const bad = normalizeSettings({ language: 'fr', quality: 'ultra', uiScale: 9 });
  assert.equal(bad.language, 'pt-BR');
  assert.equal(bad.quality, 'alta');
  assert.equal(bad.uiScale, 1);
  // legado: soundOn=false sem settings desliga música e efeitos
  const legacy = normalizeSettings(null, false);
  assert.equal(legacy.music, false);
  assert.equal(legacy.sfx, false);
});

test('balanceamento: 14 dias sem dinheiro real, sem parede, sem inflação absurda', () => {
  const r = runBalanceSim(14);
  assert.ok(r.cityLevel >= 5, `nível em 14d: ${r.cityLevel}`);
  assert.ok(r.buildings >= 40, `edifícios em 14d: ${r.buildings}`);
  assert.equal(r.regionsUnlocked, 4);
  assert.ok(r.coins > 0, 'tesouro não pode travar em zero');
  assert.ok(r.coins < 5_000_000, `inflação absurda: ${r.coins}`);
  assert.ok(r.gems >= 100, 'gemas só de missões, sem compra');
  assert.ok(r.firstExpansionHours <= 24, `1ª expansão em ${r.firstExpansionHours}h`);
  const level6 = r.milestones.find((m) => m.level === 6);
  assert.ok(level6 && level6.hours < 14 * 24, 'nível 6 alcançável em 14 dias');
});

test('compra: endpoint rejeita inválido, não credita e não duplica', async () => {
  const app = await createApp({ dbPath: ':memory:', adminEmail: 'a@b.co', adminPassword: 'senha-admin-123' });
  await new Promise((resolve) => app.server.listen(0, resolve));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const api = async (path, { method = 'GET', token, body } = {}) => {
    const res = await fetch(base + path, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    const guest = await api('/api/auth/guest', { method: 'POST', body: {} });
    const token = guest.data.token;
    assert.ok(token);
    // sem login
    assert.equal((await api('/api/purchases/verify', { method: 'POST',
      body: { productId: 'gems_small', purchaseToken: 'x'.repeat(40) } })).status, 401);
    // produto desconhecido
    assert.equal((await api('/api/purchases/verify', { method: 'POST', token,
      body: { productId: 'hack', purchaseToken: 'x'.repeat(40) } })).status, 400);
    // token em formato inválido
    assert.equal((await api('/api/purchases/verify', { method: 'POST', token,
      body: { productId: 'gems_small', purchaseToken: 'curto' } })).status, 400);
    // token bem-formado: registrado, NÃO creditado (Google não conectado)
    const purchaseToken = 'token-de-teste-bem-formado-1234567890';
    const first = await api('/api/purchases/verify', { method: 'POST', token,
      body: { productId: 'gems_small', purchaseToken, orderId: 'GPA.0000-0000' } });
    assert.equal(first.status, 501);
    assert.equal(first.data.credited, false);
    // duplicado: idempotente, continua sem creditar
    const dup = await api('/api/purchases/verify', { method: 'POST', token,
      body: { productId: 'gems_small', purchaseToken } });
    assert.equal(dup.status, 200);
    assert.equal(dup.data.duplicate, true);
    assert.equal(dup.data.credited, false);
    // versão honesta
    const version = await api('/api/version');
    assert.equal(version.data.version, '1.13.0-beta');
    assert.equal(version.data.features.purchases, false);
  } finally {
    await new Promise((resolve) => app.server.close(resolve));
    await app.db.close();
  }
});
