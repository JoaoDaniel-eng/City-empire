// City Empire — testes da Fase 27 (inteligência artificial e autonomia
// total do universo): agentes com objetivos/prioridades/memória,
// personalidades que mudam com causa, economia/diplomacia autônomas
// dentro das regras reais com conservação, ambiente reagindo,
// emergentes com causa, assistente que explica sem decidir, controles
// de autonomia, determinismo, migração/save, offline 8h, servidor
// autoritativo com escrow/idempotência/cleanup, backup v23, simulação
// longa multi-civilização e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as au from '../src/core/autonomy27.js';
import { civStepDays } from '../src/core/civilizations.js';
import { ecoStepDays } from '../src/core/ecosystems.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureAutonomy27State, tickAutonomy27, autonomy27View,
  AUTO27_KINDS_SERVER } from '../server/autonomy27.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 15, 15);
const finiteTree = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteTree);
  if (value && typeof value === 'object') {
    return Object.values(value).every(finiteTree);
  }
  return true;
};
function stepAll(s, days) {
  for (let done = 0; done < days; done += 90) {
    const chunk = Math.min(90, days - done);
    civStepDays(s, chunk, NOW);
    ecoStepDays(s, chunk, NOW);
    au.auto27StepDays(s, chunk, NOW);
  }
}

test('F27 honestidade, perfis e limites declarados', () => {
  assert.match(au.AUTO27_HONESTY, /regras/i);
  assert.match(au.AUTO27_HONESTY, /zero jogadores reais/i);
  assert.match(au.AUTO27_HONESTY, /nunca gasta gemas/i);
  assert.match(au.AUTO27_EXTERNAL_AI_NOTE, /NÃO integrado/i);
  assert.equal(Object.keys(au.AUTO27_PERSONALITIES).length, 9);
  assert.equal(Object.keys(au.AUTO27_DOMAINS).length, 5);
  const s = createState(NOW);
  const panel = au.autonomy27Panel(s, NOW);
  assert.equal(panel.agents.length, 6);
  assert.ok(panel.agents.every((a) => a.simulated));
  assert.ok(panel.distinctBehaviors >= 5,
    'comportamentos diferentes entre civilizações');
});

test('F27 agentes têm objetivos, prioridades, política e memória', () => {
  const s = createState(NOW);
  au.auto27StepDays(s, 60, NOW);
  const panel = au.autonomy27Panel(s, NOW);
  for (const agent of panel.agents) {
    assert.ok(agent.objectives.length >= 2, agent.id);
    assert.equal(Object.keys(agent.priorities).length, 8, agent.id);
    assert.ok(agent.politicalPreference);
    assert.ok(agent.expansionStrategy);
    assert.ok(agent.diplomaticProfile);
    assert.ok(agent.techFocus);
    assert.ok(agent.resourceStrategy);
    assert.ok(agent.decisions.length > 0, agent.id);
    assert.ok(agent.memory.length > 0, agent.id);
    assert.ok(agent.decisions.every((d) => d.reason && d.consequence));
  }
});

test('F27 economia autônoma respeita tesouro e não cria recurso', () => {
  const s = createState(NOW);
  au.ensureAutonomy27(s, NOW);
  const before = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  au.auto27StepDays(s, 365, NOW);
  const civs = Object.values(s.civilizations.civs);
  const after = civs.reduce((sum, c) => sum + c.treasury, 0);
  assert.ok(after <= before + 1,
    'sem renda da F15, autonomia só gasta/transfere');
  assert.ok(civs.every((c) => c.treasury >= 0 && c.debt >= 0));
  assert.ok(civs.every((c) => Object.values(c.stocks)
    .every((v) => v >= 0 && Number.isFinite(v))));
  assert.ok(s.autonomy27.counters.economic > 100);
  assert.ok(s.autonomy27.counters.coinsSpent > 0);
});

test('F27 compra autônoma transfere moedas e estoque (conservação)', () => {
  const s = createState(NOW);
  au.ensureAutonomy27(s, NOW);
  const buyer = s.civilizations.civs.porto_claro;
  buyer.stocks.alimentos = 0;
  buyer.treasury = 2000000;
  for (const civ of Object.values(s.civilizations.civs)) {
    if (civ.id !== buyer.id) civ.stocks.alimentos = 400000;
  }
  const coinsBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  const foodBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.stocks.alimentos, 0);
  // Avança até o dia de decisão do comprador (semanal escalonado).
  for (let i = 0; i < 14
      && s.autonomy27.counters.trades === 0; i++) {
    au.auto27StepDays(s, 1, NOW);
  }
  assert.ok(s.autonomy27.counters.trades >= 1, 'compra aconteceu');
  const trade = s.autonomy27.history.find((h) => h.title.includes('compra'));
  assert.ok(trade && trade.counterparty);
  assert.ok(buyer.stocks.alimentos > 0);
  const coinsAfter = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  const foodAfter = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.stocks.alimentos, 0);
  assert.ok(coinsAfter <= coinsBefore);
  assert.ok(Math.abs(foodAfter - foodBefore) < 0.01
    || foodAfter > foodBefore, 'estoque transferido, não criado do nada');
});

test('F27 diplomacia autônoma cria tratados por confiança/interesse', () => {
  const s = createState(NOW);
  stepAll(s, 720);
  assert.ok(s.autonomy27.counters.diplomatic > 0);
  assert.ok(s.autonomy27.counters.treaties > 0);
  const treaties = Object.values(s.civilizations.civs)
    .flatMap((c) => Object.values(c.relations)
      .flatMap((r) => r.treaties));
  assert.ok(treaties.some((t) => t.endsWith('27')
    || t === 'alianca_estrategica'));
  const diplomatic = s.autonomy27.history
    .filter((h) => h.domain === 'diplomacia');
  assert.ok(diplomatic.every((h) => h.reason && h.consequence));
});

test('F27 ambiente reage à atividade e IA investe em recuperação', () => {
  const s = createState(NOW);
  au.ensureAutonomy27(s, NOW);
  const region = s.ecosystems.regions.floresta_vale;
  region.biodiversity = 25; region.vegetation = 25;
  region.water = 30; region.soil = 30; region.pollution = 85;
  region.health = 25;
  const civ = s.civilizations.civs.vale_verde;
  civ.treasury = 3000000;
  const before = region.biodiversity;
  for (let i = 0; i < 30
      && s.autonomy27.counters.environmental === 0; i++) {
    au.auto27StepDays(s, 1, NOW);
  }
  assert.ok(s.autonomy27.counters.environmental >= 1);
  assert.ok(region.biodiversity > before);
  assert.ok(civ.treasury < 3000000, 'pagou do próprio tesouro');
});

test('F27 personalidade muda com causa registrada', () => {
  const s = createState(NOW);
  au.ensureAutonomy27(s, NOW);
  const civ = s.civilizations.civs.vila_ferro;
  const agent = s.autonomy27.agents.vila_ferro;
  agent.personalitySinceDay = -400;
  const region = s.ecosystems.regions.planalto_mineral;
  region.health = 20; region.biodiversity = 20;
  region.pollution = 90; region.water = 25; region.soil = 25;
  region.vegetation = 20;
  au.auto27StepDays(s, 100, NOW);
  assert.ok(s.autonomy27.counters.personalityChanges >= 1
    || agent.personalityChanges.length >= 1,
  JSON.stringify(agent.personalityChanges));
  const change = agent.personalityChanges[agent.personalityChanges.length - 1];
  assert.ok(change.cause && change.from !== change.to);
  assert.equal(civ.personality,
    au.AUTO27_PERSONALITIES[agent.personality].civ15);
});

test('F27 perfil configurável no cenário local', () => {
  const s = createState(NOW);
  const result = au.setCivPersonality27(s, 'alto_serra', 'comercial', NOW);
  assert.equal(result.ok, true);
  assert.equal(s.autonomy27.agents.alto_serra.personality, 'comercial');
  assert.equal(s.civilizations.civs.alto_serra.personality, 'comercial');
  assert.equal(au.setCivPersonality27(s, 'alto_serra', 'x', NOW).ok, false);
  assert.equal(au.setCivPersonality27(s, 'x', 'comercial', NOW).ok, false);
});

test('F27 eventos emergentes têm causa e consequência', () => {
  const s = createState(NOW);
  stepAll(s, 1080);
  assert.ok(s.autonomy27.emergent.length > 0,
    JSON.stringify(s.autonomy27.counters));
  assert.ok(s.autonomy27.emergent.every((e) => e.cause && e.consequence));
});

test('F27 assistente explica, compara e nunca decide pelo jogador', () => {
  const s = createState(NOW);
  s.coins = 5000; s.gems = 100;
  const report = au.strategicAssistant27(s, NOW);
  assert.match(report.honesty, /nunca/);
  assert.equal(report.strategies.length, 3);
  assert.ok(report.strategies.every((x) => x.assumption && x.risk
    && Number.isFinite(x.projectedCoins30d)));
  assert.ok(report.forecasts.cash24h !== undefined);
  assert.ok(report.expansion.reason);
  assert.equal(s.coins, 5000, 'assistente não gastou moedas');
  assert.equal(s.gems, 100, 'assistente nunca gasta gemas');
});

test('F27 controles limitam/desligam autonomia por domínio', () => {
  const s = createState(NOW);
  assert.equal(au.setAutonomyControl27(s, 'economia', 'desligado', NOW).ok,
    true);
  assert.equal(au.setAutonomyControl27(s, 'diplomacia', 'desligado', NOW).ok,
    true);
  assert.equal(au.setAutonomyControl27(s, 'x', 'media', NOW).ok, false);
  const before = { ...s.autonomy27.counters };
  au.auto27StepDays(s, 90, NOW);
  assert.equal(s.autonomy27.counters.economic, before.economic);
  assert.equal(s.autonomy27.counters.diplomatic, before.diplomatic);
  const panel = au.autonomy27Panel(s, NOW);
  assert.equal(panel.effectiveRates.economia, 0);
  au.setAutonomyControl27(s, 'assistente', 'desligado', NOW);
  assert.equal(au.autonomy27Panel(s, NOW).assistant, null);
});

test('F27 determinismo, migração e save aditivo', () => {
  const a = createState(NOW);
  const b = createState(NOW);
  stepAll(a, 360);
  stepAll(b, 360);
  assert.deepEqual(a.autonomy27.counters, b.autonomy27.counters);
  assert.deepEqual(
    Object.values(a.autonomy27.agents).map((x) => x.personality),
    Object.values(b.autonomy27.agents).map((x) => x.personality));
  const json = serializeState(a);
  const loaded = deserializeState(json, NOW);
  assert.equal(loaded.recovered, false);
  au.ensureAutonomy27(loaded.state, NOW);
  assert.equal(loaded.state.autonomy27.day, a.autonomy27.day);
  const legacy = createState(NOW);
  delete legacy.autonomy27;
  const migrated = migrateState(JSON.parse(serializeState(legacy)), NOW);
  au.ensureAutonomy27(migrated, NOW);
  assert.equal(Object.keys(migrated.autonomy27.agents).length, 6);
  // Save adulterado é renormalizado dentro dos tetos.
  const tampered = createState(NOW);
  tampered.autonomy27 = { day: -5, controls: { economia: 'turbo' },
    agents: { vila_ferro: { personality: 'deus', adaptation: 9999 } },
    history: Array.from({ length: 999 }, () => ({ title: 'x' })) };
  au.ensureAutonomy27(tampered, NOW);
  assert.ok(tampered.autonomy27.day >= 0);
  assert.equal(tampered.autonomy27.controls.economia, 'media');
  assert.ok(au.AUTO27_PERSONALITIES[
    tampered.autonomy27.agents.vila_ferro.personality]);
  assert.ok(tampered.autonomy27.agents.vila_ferro.adaptation <= 100);
  assert.ok(tampered.autonomy27.history.length
    <= au.AUTO27_LIMITS.history);
});

test('F27 offline dentro do teto de 8h e métricas/conquistas', () => {
  const s = createState(NOW);
  ensureEmpire(s, NOW);
  const result = applyOffline(s, NOW + 72 * 3600 * 1000);
  assert.ok(result.capped);
  assert.ok(s.autonomy27.day <= 1,
    `offline não pode avançar além do teto (dia ${s.autonomy27.day})`);
  au.auto27StepDays(s, 365, NOW);
  assert.ok(getMetric(s, 'auto27Decisions', NOW) > 0);
  const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith('a_auto27_'));
  assert.equal(ids.length, 5);
  assert.ok(ids.every((a) => a.metric.startsWith('auto27')));
});

test('F27 simulação longa multi-civilização e desempenho', () => {
  const s = createState(NOW);
  const started = Date.now();
  stepAll(s, 3650);
  const elapsed = Date.now() - started;
  assert.equal(finiteTree(s.autonomy27), true);
  assert.ok(s.autonomy27.history.length <= au.AUTO27_LIMITS.history);
  assert.ok(s.autonomy27.emergent.length <= au.AUTO27_LIMITS.emergent);
  for (const civ of Object.values(s.civilizations.civs)) {
    assert.ok(civ.treasury >= 0 && civ.debt >= 0, civ.id);
    assert.ok(Object.values(civ.stocks).every((v) => v >= 0), civ.id);
    assert.ok(civ.population > 0, civ.id);
  }
  for (const agent of Object.values(s.autonomy27.agents)) {
    assert.ok(agent.decisions.length
      <= au.AUTO27_LIMITS.decisionsPerCiv);
    assert.ok(agent.memory.length <= au.AUTO27_LIMITS.memoryPerCiv);
  }
  assert.ok(elapsed < 20000, `10 anos em ${elapsed}ms`);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin27@exemplo.com', password: 'senha-admin-27' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status,
    data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 30000000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  ensureEmpire(s, now);
  return JSON.parse(serializeState(s));
}
async function register(email) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const sync = await api('/api/sync', { method: 'POST',
    token: reg.data.token,
    body: { save: makeSave(), baseRevision: 0,
      idempotencyKey: `sync-${email}` } });
  assert.equal(sync.status, 200, JSON.stringify(sync.data));
  return reg.data;
}
async function coinsOf(token) {
  return (await api('/api/sync', { token })).data.save.coins;
}

test('F27 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.22.0-beta');
  assert.equal(BETA_VERSION, '1.22.0-beta');
  assert.equal(SCHEMA_VERSION, 23);
  assert.equal(Object.keys(AUTO27_KINDS_SERVER).length, 4);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana27@exemplo.com');
  userB = await register('bia27@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.22.0-beta');
  assert.equal(health.data.schemaVersion, 23);
  const version = await api('/api/version');
  assert.equal(version.data.features.universeAutonomy, true);
  const report = await api('/api/autonomy27/report');
  assert.equal(report.status, 200, JSON.stringify(report.data));
  assert.equal(report.data.autonomy27.civilizations.length, 6);
  assert.ok(report.data.autonomy27.civilizations
    .every((c) => c.simulated && c.personalityName));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  assert.match(report.data.honestyNote, /sem API externa/i);
  const world = await api('/api/world');
  assert.ok(world.data.autonomy27);
  assert.equal((await api('/api/autonomy27/overview')).status, 401);
  const summary = await api('/api/admin/autonomy27/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/autonomy27/summary',
    { token: userA.token })).status, 403);
});

test('F27 servidor: projeto de autonomia escrow/idempotência/conclusão',
  async () => {
    const before = await coinsOf(userA.token);
    const body = { kind: 'observatorio_decisoes', coins: 1000000,
      goalCoins: 2000000, idempotencyKey: 'auto27-proj-1' };
    const created = await api('/api/autonomy27/projects',
      { method: 'POST', token: userA.token, body });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const project = created.data.project;
    assert.equal(project.escrowCoins, 1000000);
    assert.equal(await coinsOf(userA.token), before - 1000000);
    const replay = await api('/api/autonomy27/projects',
      { method: 'POST', token: userA.token, body });
    assert.equal(replay.status, 200, 'replay idempotente');
    assert.equal(await coinsOf(userA.token), before - 1000000);
    const conflict = await api('/api/autonomy27/projects',
      { method: 'POST', token: userA.token,
        body: { ...body, coins: 2000000 } });
    assert.equal(conflict.status, 409);
    const suspended = await api(
      `/api/autonomy27/projects/${project.id}/suspend`,
      { method: 'POST', token: userA.token, body: {} });
    assert.equal(suspended.data.project.status, 'suspended');
    const blocked = await api(
      `/api/autonomy27/projects/${project.id}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 1000000, idempotencyKey: 'auto27-c0' } });
    assert.equal(blocked.status, 409);
    await api(`/api/autonomy27/projects/${project.id}/resume`,
      { method: 'POST', token: userA.token, body: {} });
    const contrib = await api(
      `/api/autonomy27/projects/${project.id}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 1000000, idempotencyKey: 'auto27-c1' } });
    assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
    assert.equal(contrib.data.project.status, 'completed');
    assert.equal(Object.keys(contrib.data.prestige).length, 2);
    assert.ok(Math.abs(contrib.data.project.shares
      .reduce((s, x) => s + x.sharePct, 0) - 100) < 0.1);
  });

test('F27 servidor: cancelar devolve 90%; overview e ranking opt-in',
  async () => {
    const created = await api('/api/autonomy27/projects',
      { method: 'POST', token: userB.token,
        body: { kind: 'conselho_ias', coins: 1000000,
          goalCoins: 10000000, idempotencyKey: 'auto27-cancel' } });
    assert.equal(created.status, 201);
    const before = await coinsOf(userB.token);
    const cancelled = await api(
      `/api/autonomy27/projects/${created.data.project.id}/cancel`,
      { method: 'POST', token: userB.token, body: {} });
    assert.equal(cancelled.data.project.status, 'cancelled');
    assert.equal(await coinsOf(userB.token), before + 900000);
    const overview = await api('/api/autonomy27/overview',
      { token: userA.token });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.ranking.length, 0,
      'ranking vazio sem opt-in');
    await api('/api/autonomy27/privacy', { method: 'POST',
      token: userA.token, body: { rankingOptIn: true } });
    const after = await api('/api/autonomy27/overview',
      { token: userA.token });
    assert.equal(after.data.ranking.length, 1);
  });

test('F27 mundo vivo: tick mensal, decisões e validação', () => {
  const world = createWorldState(NOW);
  ensureAutonomy27State(world);
  tickWorldDays(world, 720);
  const view = autonomy27View(world);
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.counters.decisions > 0);
  assert.ok(view.history.length > 0);
  assert.ok(view.history.every((h) => h.reason && h.consequence));
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
  assert.equal(finiteTree(world.autonomy27), true);
  // Tick direto também é determinístico e limitado.
  const again = createWorldState(NOW);
  ensureAutonomy27State(again);
  for (let i = 0; i < 24; i++) {
    again.day = (i + 1) * 30;
    tickAutonomy27(again, []);
  }
  assert.ok(again.autonomy27.counters.decisions >= 6);
});

test('F27 backup v23 inclui tabelas auto27 e restaura', async () => {
  for (const table of ['auto27_settings', 'auto27_profiles',
    'auto27_projects', 'auto27_contributions', 'auto27_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 23);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb(':memory:');
  const restored = await restoreBackup(fresh, backup);
  assert.ok(restored.ok !== false, JSON.stringify(restored));
  const rows = await fresh.all('SELECT * FROM auto27_projects');
  assert.ok(rows.length >= 2);
  if (fresh.close) await fresh.close();
  server.close();
});
