// City Empire — testes da Fase 26 (simulação universal de
// longuíssimo prazo): eras universais pelo estado (não só tempo),
// estrelas/regiões/galáxias abstratas com piso de habitabilidade,
// recursos finitos com conservação/substituição, civilizações que
// surgem/declinam/se transformam e se recuperam sem apagar progresso,
// linha do tempo só de eventos reais, velocidade temporal local com
// teto de processamento, determinismo, migração/save, offline 8h,
// servidor autoritativo com escrow/idempotência/cleanup, backup v22,
// simulação de longuíssimo prazo e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as dt from '../src/core/deeptime26.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureDeepTime26State, tickDeepTime26, deepTime26View,
  DEEP26_KINDS_SERVER } from '../server/deeptime26.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 18);
const finiteTree = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteTree);
  if (value && typeof value === 'object') {
    return Object.values(value).every(finiteTree);
  }
  return true;
};
function advancedState() {
  const s = createState(NOW);
  s.coins = 900_000_000;
  s.world.eraIndex = 8;
  s.world.science.done.push(...Array.from({ length: 24 },
    (_, i) => `proj_${i}`));
  ensureEmpire(s, NOW);
  // Presença/administração regional real da Fase 25 (fixture de save).
  s.regions25 = s.regions25 || {};
  s.regions25.administered = Object.fromEntries(
    ['origem', 'corredor_comercial', 'aglomerado_aurora',
      'cinturao_forja', 'nebulosa_serena', 'jardim_interestelar',
      'vale_observatorio', 'oceano_mare_azul']
      .map((id) => [id, { focus: 'equilibrio', reserve: 0,
        reserveTarget: 0, stock: {}, environment: 70 }]));
  s.regions25.counters = { ...(s.regions25.counters || {}),
    networks: 3 };
  delete s.regions25._v25;
  s.cosmos = s.cosmos || {};
  s.cosmos.counters = { ...(s.cosmos.counters || {}), megaBuilt: 8 };
  s.cosmos.built = { elevador_espacial: 1, anel_orbital: 1,
    cidade_orbital: 1, habitat_artificial: 1, estacao_gigante: 1,
    plataforma_energia_orbital: 1 };
  s.cosmos.energySources = { reator_eficiente: 10,
    coletores_solares: 10, fusao: 6, rede_orbital: 4,
    armazenamento: 8, distribuicao: 4, automacao_energetica: 4 };
  s.cosmos.resources = { minerais_raros: 5000,
    materiais_avancados: 5000, construcao_espacial: 5000,
    energeticos: 5000, componentes: 5000, biologicos: 5000,
    cientificos: 5000 };
  s.world.science.totalEarned = 50000;
  s.managers = Array.from({ length: 8 }, (_, i) => ({ uid: `m${i}` }));
  s.megastructures22 = s.megastructures22 || {};
  s.megastructures22.built = [{ id: 'b1', kind: 'habitat_gigantesco' },
    { id: 'b2', kind: 'anel_habitacional' }];
  delete s.megastructures22._v22;
  return s;
}

test('F26 honestidade, eras e limites declarados', () => {
  assert.match(dt.DEEP26_HONESTY, /estado do universo/i);
  assert.match(dt.DEEP26_HONESTY, /zero jogadores reais/i);
  assert.match(dt.DEEP26_HONESTY, /não dá vantagem multiplayer/i);
  assert.equal(dt.DEEP26_ERAS.length, 7);
  assert.equal(dt.DEEP26_GALAXIES.length, 3);
  assert.equal(Object.keys(dt.DEEP26_SPEEDS).length, 4);
  const s = createState(NOW);
  const panel = dt.deep26Panel(s, NOW);
  assert.equal(panel.compare.regions.length, 9);
  assert.equal(panel.report.resources.length, 7);
  assert.ok(panel.compare.civs.every((c) => c.id === 'jogador'
    || c.simulated));
});

test('F26 era universal não avança só com tempo', () => {
  const s = createState(NOW);
  dt.simulateDeepPeriod26(s, 240, NOW);
  assert.equal(s.deepTime26.eraIndex, 0,
    'sem estado (regiões/classificação), 240 anos não mudam a era');
  const check = dt.deep26EraCheck(s, NOW);
  assert.equal(check.ready, false);
  assert.ok(check.conditions.some((c) => !c.ok));
});

test('F26 era universal avança pelo estado do universo', () => {
  const s = advancedState();
  const before = dt.deep26EraCheck(s, NOW);
  assert.ok(before.metrics.regions >= 8);
  dt.simulateDeepPeriod26(s, 5, NOW);
  assert.ok(s.deepTime26.eraIndex >= 1,
    `era deveria avançar, ficou ${s.deepTime26.eraIndex} `
    + JSON.stringify(before.metrics));
  assert.ok(s.deepTime26.timeline
    .some((e) => e.category === 'era'));
  assert.ok(s.deepTime26.prestige > 0);
});

test('F26 estrelas/regiões evoluem com piso e adaptação administrável', () => {
  const s = advancedState();
  dt.simulateDeepPeriod26(s, 240, NOW);
  for (const st of Object.values(s.deepTime26.stars)) {
    assert.ok(st.habitability >= 35, 'piso de habitabilidade');
    assert.ok(st.luminosity > 0 && st.luminosity <= 8);
    assert.ok(['estavel', 'variavel', 'expansao_lenta', 'adaptacao']
      .includes(st.phase));
  }
  const coinsBefore = s.coins;
  const adapted = dt.adaptStarRegion26(s, 'origem', NOW);
  assert.equal(adapted.ok, true, adapted.error);
  assert.ok(s.coins < coinsBefore);
  assert.equal(dt.adaptStarRegion26(s, 'inexistente', NOW).ok, false);
  const poor = createState(NOW);
  poor.coins = 0;
  assert.equal(dt.adaptStarRegion26(poor, 'origem', NOW).ok, false);
});

test('F26 recursos finitos com conservação e valor por escassez', () => {
  const s = advancedState();
  dt.simulateDeepPeriod26(s, 240, NOW);
  for (const r of dt.deep26Report(s, NOW).resources) {
    assert.ok(Math.abs(r.conservation) <= 1,
      `${r.id} conservação ${r.conservation}`);
    assert.ok(r.reserve >= 0 && r.extracted > 0);
    assert.ok(r.valueIndex >= 20 && r.valueIndex <= 600);
    assert.ok(r.reservePct <= 100);
  }
});

test('F26 civilizações reagem, decidem e nunca somem', () => {
  const s = advancedState();
  dt.simulateDeepPeriod26(s, 240, NOW);
  const civs = Object.values(s.deepTime26.civs);
  assert.ok(civs.length >= 7);
  for (const civ of civs) {
    assert.ok(civ.vitality >= 1 && civ.vitality <= 100);
    assert.ok(['ascensao', 'estavel', 'declinio', 'transformacao',
      'recuperacao'].includes(civ.phase));
  }
  assert.ok(s.deepTime26.counters.decisions > 0);
  assert.ok(civs.some((c) => c.decisions.length > 0
    && c.decisions[0].cause));
  assert.ok(s.deepTime26.civs.jogador, 'jogador nunca é apagado');
});

test('F26 velocidade temporal local: pausar e tetos de processamento', () => {
  const s = advancedState();
  assert.equal(dt.setDeepSpeed26(s, 'pausado', NOW).ok, true);
  const epoch = s.deepTime26.epochDay;
  dt.deep26EmpireTick(s, 1440 * 30, NOW);
  assert.equal(s.deepTime26.epochDay, epoch, 'pausado não avança');
  assert.equal(dt.setDeepSpeed26(s, 'muito_acelerada', NOW).ok, true);
  dt.deep26EmpireTick(s, 1440, NOW);
  assert.ok(s.deepTime26.epochDay > epoch);
  assert.equal(dt.setDeepSpeed26(s, 'warp', NOW).ok, false);
  const capped = dt.simulateDeepPeriod26(s, 100000, NOW);
  assert.equal(capped.years, dt.DEEP26_LIMITS.maxYearsPerCall);
});

test('F26 linha do tempo só de eventos reais e comparações', () => {
  const s = advancedState();
  dt.simulateDeepPeriod26(s, 100, NOW);
  const timeline = dt.deep26Timeline(s, {}, NOW);
  assert.ok(timeline.length > 0);
  assert.ok(timeline.every((e) => e.title && e.source));
  const erasOnly = dt.deep26Timeline(s, { category: 'era' }, NOW);
  assert.ok(erasOnly.every((e) => e.category === 'era'));
  const compare = dt.deep26Compare(s, NOW);
  assert.equal(compare.regions.length, 9);
  assert.ok(compare.civs.length >= 7);
  assert.ok(compare.last && compare.last.epochDay > 0);
});

test('F26 determinismo: mesma semente, mesmo universo', () => {
  const a = advancedState();
  const b = advancedState();
  dt.simulateDeepPeriod26(a, 120, NOW);
  dt.simulateDeepPeriod26(b, 120, NOW);
  assert.equal(a.deepTime26.epochDay, b.deepTime26.epochDay);
  assert.equal(a.deepTime26.eraIndex, b.deepTime26.eraIndex);
  assert.deepEqual(
    Object.values(a.deepTime26.civs).map((c) => Math.round(c.vitality)),
    Object.values(b.deepTime26.civs).map((c) => Math.round(c.vitality)));
  assert.equal(finiteTree(a.deepTime26), true);
});

test('F26 migração/save aditivo e renormalização anti-adulteração', () => {
  const s = advancedState();
  dt.simulateDeepPeriod26(s, 30, NOW);
  const json = serializeState(s);
  const back = deserializeState(json, NOW);
  assert.equal(back.recovered, false);
  assert.ok(back.state.deepTime26.epochDay > 0);
  const tampered = JSON.parse(json);
  tampered.deepTime26.eraIndex = 99;
  tampered.deepTime26.resources.minerais_raros.reserve = 1e15;
  tampered.deepTime26.stars.origem.habitability = -50;
  const fixed = migrateState(tampered, NOW);
  dt.ensureDeep26(fixed, NOW);
  assert.ok(fixed.deepTime26.eraIndex <= 6);
  assert.ok(fixed.deepTime26.stars.origem.habitability >= 35);
  const rec = fixed.deepTime26.resources.minerais_raros;
  assert.ok(rec.reserve <= rec.initial + rec.regenerated
    + rec.discovered - rec.extracted + 1);
});

test('F26 offline dentro do teto de 8h e métricas/conquistas', () => {
  const s = advancedState();
  s.lastTick = NOW - 72 * 3600_000;
  s.maxSeen = NOW - 72 * 3600_000;
  s.lastSeen = NOW - 72 * 3600_000;
  const result = applyOffline(s, NOW);
  assert.ok(result.worldSummary
    .some((line) => /Tempo universal/.test(line)));
  assert.ok(getMetric(s, 'deep26Years', NOW) >= 0);
  const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith('a_deep26_'));
  assert.equal(ids.length, 5);
  for (const a of ids) {
    assert.ok(Number.isFinite(getMetric(s, a.metric, NOW)), a.id);
  }
});

test('F26 simulação de longuíssimo prazo: desempenho e sanidade', () => {
  const s = advancedState();
  const started = Date.now();
  for (let i = 0; i < 10; i++) dt.simulateDeepPeriod26(s, 240, NOW);
  const elapsed = Date.now() - started;
  assert.equal(Math.floor(s.deepTime26.epochDay / 360), 2400);
  assert.equal(finiteTree(s.deepTime26), true);
  assert.ok(s.deepTime26.timeline.length
    <= dt.DEEP26_LIMITS.timeline);
  for (const r of dt.deep26Report(s, NOW).resources) {
    assert.ok(Math.abs(r.conservation) <= 1, r.id);
    assert.ok(r.reserve >= 0);
  }
  assert.ok(elapsed < 15000, `2400 anos em ${elapsed}ms`);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin26@exemplo.com',
  password: 'senha-admin-26' };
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

test('F26 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.23.0-beta');
  assert.equal(BETA_VERSION, '1.23.0-beta');
  assert.equal(SCHEMA_VERSION, 24);
  assert.equal(Object.keys(DEEP26_KINDS_SERVER).length, 4);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1',
    resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana26@exemplo.com');
  userB = await register('bia26@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.23.0-beta');
  assert.equal(health.data.schemaVersion, 24);
  const version = await api('/api/version');
  assert.equal(version.data.features.universalTime, true);
  const report = await api('/api/deeptime26/report');
  assert.equal(report.status, 200, JSON.stringify(report.data));
  assert.equal(report.data.deepTime26.civilizations.length, 6);
  assert.ok(report.data.deepTime26.civilizations
    .every((c) => c.simulated));
  assert.ok(report.data.deepTime26.resources
    .every((r) => Math.abs(r.conservation) <= 1));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const world = await api('/api/world');
  assert.ok(world.data.deepTime26);
  assert.equal((await api('/api/deeptime26/overview')).status, 401);
  const summary = await api('/api/admin/deeptime26/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/deeptime26/summary',
    { token: userA.token })).status, 403);
});

test('F26 servidor: projeto temporal escrow/idempotência/conclusão', async () => {
  const before = await coinsOf(userA.token);
  const body = { kind: 'arquivo_universal', coins: 1000000,
    goalCoins: 2000000, idempotencyKey: 'deep26-proj-1' };
  const created = await api('/api/deeptime26/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const project = created.data.project;
  assert.equal(project.escrowCoins, 1000000);
  assert.equal(await coinsOf(userA.token), before - 1000000);
  const replay = await api('/api/deeptime26/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), before - 1000000);
  const conflict = await api('/api/deeptime26/projects',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 2000000 } });
  assert.equal(conflict.status, 409);
  const suspended = await api(
    `/api/deeptime26/projects/${project.id}/suspend`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(suspended.data.project.status, 'suspended');
  const blocked = await api(
    `/api/deeptime26/projects/${project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 1000000, idempotencyKey: 'deep26-c0' } });
  assert.equal(blocked.status, 409);
  await api(`/api/deeptime26/projects/${project.id}/resume`,
    { method: 'POST', token: userA.token, body: {} });
  const contrib = await api(
    `/api/deeptime26/projects/${project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 1000000, idempotencyKey: 'deep26-c1' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(contrib.data.project.status, 'completed');
  assert.equal(Object.keys(contrib.data.prestige).length, 2);
  assert.ok(Math.abs(contrib.data.project.shares
    .reduce((s, x) => s + x.sharePct, 0) - 100) < 0.1);
});

test('F26 servidor: cancelar devolve 90%; overview e ranking opt-in', async () => {
  const created = await api('/api/deeptime26/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'observatorio_temporal', coins: 1000000,
        goalCoins: 10000000, idempotencyKey: 'deep26-cancel' } });
  assert.equal(created.status, 201);
  const before = await coinsOf(userB.token);
  const cancelled = await api(
    `/api/deeptime26/projects/${created.data.project.id}/cancel`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(cancelled.data.project.status, 'cancelled');
  assert.equal(await coinsOf(userB.token), before + 900000);
  const overview = await api('/api/deeptime26/overview',
    { token: userA.token });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.ranking.length, 0,
    'ranking vazio sem opt-in');
  await api('/api/deeptime26/privacy', { method: 'POST',
    token: userA.token, body: { rankingOptIn: true } });
  const after = await api('/api/deeptime26/overview',
    { token: userA.token });
  assert.equal(after.data.ranking.length, 1);
});

test('F26 mundo vivo: tick mensal, conservação e validação', () => {
  const world = createWorldState(NOW);
  ensureDeepTime26State(world);
  tickWorldDays(world, 720);
  const view = deepTime26View(world);
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.epochDay > 0);
  assert.ok(view.resources
    .every((r) => Math.abs(r.conservation) <= 1));
  assert.ok(view.stars.every((s) => s.habitability >= 35));
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
  assert.equal(finiteTree(world.deepTime26), true);
});

test('F26 backup v22 inclui tabelas deep26 e restaura', async () => {
  for (const table of ['deep26_settings', 'deep26_profiles',
    'deep26_projects', 'deep26_contributions', 'deep26_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 24);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb(':memory:');
  const restored = await restoreBackup(fresh, backup);
  assert.ok(restored.ok !== false, JSON.stringify(restored));
  const rows = await fresh.all('SELECT * FROM deep26_projects');
  assert.ok(rows.length >= 2);
  if (fresh.close) await fresh.close();
  server.close();
});
