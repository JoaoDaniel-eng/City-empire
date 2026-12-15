// City Empire — testes da Fase 28 (economia, sociedade e governança
// em escala universal): mercados inter-regionais com conservação,
// integração econômica, governança federada, políticas públicas,
// desenvolvimento humano que não segue automaticamente a economia,
// cultura/intercâmbio, crises de governança com causa e recuperação,
// painel universal com filtros, determinismo, migração/save, offline
// 8h, servidor autoritativo com escrow/idempotência/cleanup, backup
// v24, simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as u28 from '../src/core/universal28.js';
import { civStepDays } from '../src/core/civilizations.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureUniversal28State, tickUniversal28, universal28View,
  UNI28_KINDS_SERVER } from '../server/universal28.mjs';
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
const rich = () => {
  const s = createState(NOW);
  s.coins = 20000000;
  u28.ensureUniversal28(s, NOW);
  return s;
};

test('F28 honestidade, catálogos e limites declarados', () => {
  assert.match(u28.UNI28_HONESTY, /conservação testada/i);
  assert.match(u28.UNI28_HONESTY, /zero jogadores reais/i);
  assert.match(u28.UNI28_HONESTY, /não garante desenvolvimento/i);
  assert.equal(Object.keys(u28.UNI28_POLICY_AREAS).length, 11);
  assert.equal(Object.keys(u28.UNI28_GOV_LEVELS).length, 7);
  assert.equal(Object.keys(u28.UNI28_AGREEMENT_KINDS).length, 7);
  assert.equal(u28.UNI28_LIMITS.sanctionCapPct, 15);
  const s = rich();
  const panel = u28.uni28Panel(s, NOW);
  assert.equal(panel.civilizations.length, 6);
  assert.ok(panel.civilizations.every((c) => c.simulated));
  assert.equal(panel.markets.length, 9);
  assert.ok(panel.markets.every((m) => m.quotes.length === 6));
});

test('F28 mercado inter-regional: cotação completa e características', () => {
  const s = rich();
  const q = u28.uni28MarketQuote(s, 'origem', 'alimentos', NOW);
  assert.ok(q.price > 0 && q.supply > 0 && q.demand > 0);
  assert.ok(q.logisticsPct >= 0.01 && q.taxPct > 0);
  assert.ok(q.restriction && q.competition > 0 && q.infra > 0);
  assert.ok(q.dependency >= 0 && q.opportunity >= 0);
  const far = u28.uni28Panel(s, NOW).markets
    .sort((a, b) => b.distance - a.distance)[0];
  assert.ok(far.logisticsPct >= q.logisticsPct,
    'distância aumenta logística');
});

test('F28 compra e venda conservam moedas e estoque', () => {
  const s = rich();
  const coinsBefore = s.coins;
  const treasuriesBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  const foodBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.stocks.alimentos, 0);
  const buy = u28.uni28MarketTrade(s, 'origem', 'alimentos', 'buy', 500, NOW);
  assert.equal(buy.ok, true, JSON.stringify(buy));
  assert.equal(s.universal28.inventory.alimentos, 500);
  const foodAfterBuy = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.stocks.alimentos, 0);
  assert.ok(Math.abs((foodBefore - foodAfterBuy) - 500) < 0.01,
    'estoque transferido, não criado');
  const sell = u28.uni28MarketTrade(s, 'origem', 'alimentos', 'sell', 500, NOW);
  assert.equal(sell.ok, true, JSON.stringify(sell));
  assert.equal(s.universal28.inventory.alimentos, 0);
  const treasuriesAfter = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  const sinks = s.universal28.finance.logisticsSink
    + s.universal28.finance.feesSink;
  assert.ok(sinks > 0, 'logística/taxa são sinks declarados');
  assert.ok(Math.abs((coinsBefore - s.coins)
    + (treasuriesBefore - treasuriesAfter) - sinks) <= 2,
  'moedas conservadas menos sinks declarados');
});

test('F28 políticas públicas têm efeitos mensuráveis e trade-offs', () => {
  const a = rich();
  const b = rich();
  u28.uni28SetPolicy(b, 'educacao', 2, NOW);
  u28.uni28SetPolicy(b, 'saude', 2, NOW);
  u28.uni28SetPolicy(b, 'distribuicao', 2, NOW);
  u28.uni28SetPolicy(b, 'direitos', 2, NOW);
  u28.uni28StepDays(a, 720, NOW);
  u28.uni28StepDays(b, 720, NOW);
  const pa = u28.uni28Panel(a, NOW);
  const pb = u28.uni28Panel(b, NOW);
  assert.ok(pb.totals.development > pa.totals.development,
    'políticas sociais elevam desenvolvimento');
  assert.ok(pb.totals.inequality < pa.totals.inequality,
    'distribuição reduz desigualdade');
  assert.equal(b.universal28.counters.policiesChanged, 4);
});

test('F28 crescimento econômico não garante desenvolvimento social', () => {
  const s = rich();
  for (const civ of Object.values(s.civilizations.civs)) {
    civ.economy = 98;
    civ.society.education = 25;
    civ.society.health = 25;
    civ.society.inequality = 85;
  }
  u28.uni28SetPolicy(s, 'distribuicao', -2, NOW);
  u28.uni28SetPolicy(s, 'educacao', -2, NOW);
  u28.uni28StepDays(s, 720, NOW);
  const panel = u28.uni28Panel(s, NOW);
  assert.ok(panel.totals.economy > 90);
  assert.ok(panel.totals.development < 55,
    `desenvolvimento ${panel.totals.development} não segue economia`);
});

test('F28 governança federada: orçamento, competências e limites', () => {
  const s = rich();
  const view = u28.uni28BudgetView(s, NOW);
  assert.equal(view.length, 7);
  assert.ok(view.every((l) => l.competence && l.scope));
  assert.ok(Math.abs(view.reduce((sum, l) => sum + l.sharePct, 0)
    - 100) < 0.5, 'pesos normalizados');
  const coinsBefore = s.coins;
  const contrib = u28.uni28ContributeBudget(s, 1000000, NOW);
  assert.equal(contrib.ok, true);
  assert.equal(s.coins, coinsBefore - 1000000);
  u28.uni28StepDays(s, 360, NOW);
  assert.ok(s.universal28.budget.spentTotal > 0);
  assert.ok(s.universal28.budget.pool >= 0, 'sem orçamento negativo');
  assert.equal(u28.uni28SetBudgetShare(s, 'central', 40, NOW).ok, true);
});

test('F28 integração econômica: acordo, tarifa, fluxo e encerramento', () => {
  const s = rich();
  const tariffBefore = s.universal28.tariffs.porto_claro;
  const result = u28.uni28ProposeAgreement(
    s, 'porto_claro', 'mercado_integrado', NOW);
  assert.equal(result.ok, true);
  if (!result.accepted) {
    // Confiança baixa pode recusar sem penalidade; força relação e repete.
    s.civilizations.civs.porto_claro.approval = 95;
    const retry = u28.uni28ProposeAgreement(
      s, 'porto_claro', 'tratado_comercial', NOW);
    assert.equal(retry.accepted, true, JSON.stringify(retry));
  }
  const active = s.universal28.agreements
    .find((a) => a.status === 'active');
  assert.ok(active);
  assert.ok(s.universal28.tariffs.porto_claro <= tariffBefore);
  const treasuriesBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  u28.uni28StepDays(s, 360, NOW);
  assert.ok(active.flowTotal > 0, 'fluxo de integração aconteceu');
  assert.ok(s.universal28.finance.tariffsCollected >= 0);
  const treasuriesAfter = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.treasury, 0);
  assert.ok(treasuriesAfter <= treasuriesBefore + 1,
    'fluxo transfere entre tesouros, não cria moedas');
  assert.equal(u28.uni28EndAgreement(s, active.id, NOW).ok, true);
  assert.equal(active.status, 'ended');
});

test('F28 sanções abstratas respeitam teto coordenado de 15%', () => {
  const s = rich();
  assert.equal(u28.uni28Sanction(s, 'vila_ferro', 3, NOW).ok, true);
  assert.equal(u28.uni28Sanction(s, 'vila_ferro', 3, NOW).ok, false,
    'teto de 15% bloqueia excesso');
  const total = s.universal28.sanctions
    .filter((x) => x.status === 'active')
    .reduce((sum, x) => sum + x.impactPct, 0);
  assert.ok(total <= 15);
  const sanction = s.universal28.sanctions[0];
  assert.equal(u28.uni28LiftSanction(s, sanction.id, NOW).ok, true);
  assert.equal(u28.uni28SetTariff(s, 'vila_ferro', 0.9, NOW).rate, 0.25,
    'tarifa limitada a 25%');
});

test('F28 crédito universal paga do tesouro e declara risco', () => {
  const s = rich();
  const civ = s.civilizations.civs.vale_verde;
  civ.treasury = 5000000;
  const coinsBefore = s.coins;
  const lend = u28.uni28Lend(s, 'vale_verde', 500000, NOW);
  assert.equal(lend.ok, true);
  assert.equal(s.coins, coinsBefore - 500000);
  assert.ok(lend.credit.annualRate >= 0.03
    && lend.credit.annualRate <= 0.18);
  u28.uni28StepDays(s, 720, NOW);
  assert.ok(lend.credit.repaid > 0, 'pagamentos aconteceram');
  assert.ok(s.coins > coinsBefore - 500000);
  assert.ok(civ.treasury >= 0);
});

test('F28 cultura e intercâmbio sem privilégio de crença', () => {
  const s = rich();
  const panel = u28.uni28Panel(s, NOW);
  assert.ok(panel.civilizations.every((c) => c.culture.festival
    && c.culture.monument && /sem privilégio/.test(c.culture.note)));
  const result = u28.uni28CulturalExchange(s, 'porto_claro', NOW);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(u28.uni28CulturalExchange(s, 'porto_claro', NOW).ok,
    false, 'cooldown cultural respeitado');
  assert.ok(s.universal28.culture.porto_claro.exchanges >= 1);
});

test('F28 crises nascem de causas e se recuperam sem destruição', () => {
  const s = rich();
  const civ = s.civilizations.civs.vila_ferro;
  civ.debt = 15000000;
  civ.treasury = 100000;
  civ.approval = 20;
  s.universal28.society.vila_ferro.inequality = 85;
  const buildingsBefore = s.buildings.length;
  u28.uni28StepDays(s, 90, NOW);
  const crises = s.universal28.crises
    .filter((c) => c.status === 'active');
  assert.ok(crises.length >= 1, 'crise detectada por causa');
  assert.ok(crises.every((c) => c.cause));
  const response = u28.uni28RespondCrisis(
    s, crises[0].id, 'reforma', NOW);
  assert.equal(response.ok, true);
  assert.equal(s.universal28.counters.reforms, 1);
  u28.uni28StepDays(s, 720, NOW);
  assert.equal(s.buildings.length, buildingsBefore,
    'nenhuma destruição de progresso');
  assert.ok(s.universal28.counters.crisesResolved >= 1);
});

test('F28 painel universal com filtros e séries', () => {
  const s = rich();
  u28.uni28StepDays(s, 360, NOW);
  const all = u28.uni28Panel(s, NOW);
  assert.ok(all.series.length > 0);
  assert.ok(all.totals.population > 0);
  const byCiv = u28.uni28Panel(s, NOW, { civId: 'porto_claro' });
  assert.equal(byCiv.civilizations.length, 1);
  const byRegion = u28.uni28Panel(s, NOW, { regionId: 'origem' });
  assert.equal(byRegion.markets.length, 1);
  const byPeriod = u28.uni28Panel(s, NOW, { periodDays: 30 });
  assert.ok(byPeriod.series.length <= all.series.length);
});

test('F28 inflação limitada e simulação longa estável', () => {
  const s = rich();
  const started = Date.now();
  for (let done = 0; done < 3650; done += 365) {
    civStepDays(s, 365, NOW);
    u28.uni28StepDays(s, 365, NOW);
  }
  const elapsed = Date.now() - started;
  assert.ok(s.universal28.priceIndex >= 0.5
    && s.universal28.priceIndex <= 2, 'índice limitado');
  assert.equal(finiteTree(s.universal28), true);
  assert.ok(Object.values(s.civilizations.civs)
    .every((c) => c.treasury >= 0 && c.debt >= 0
      && Object.values(c.stocks).every((v) => v >= 0)));
  assert.ok(s.universal28.history.length
    <= u28.UNI28_LIMITS.history);
  assert.ok(elapsed < 15000, `10 anos em ${elapsed}ms`);
});

test('F28 determinismo, migração/save e offline no teto', () => {
  const a = rich(); const b = rich();
  u28.uni28StepDays(a, 720, NOW);
  u28.uni28StepDays(b, 720, NOW);
  assert.equal(a.universal28.priceIndex, b.universal28.priceIndex);
  assert.deepEqual(a.universal28.counters, b.universal28.counters);
  const saved = JSON.parse(serializeState(a));
  assert.ok(saved.universal28);
  const restored = deserializeState(JSON.stringify(saved), NOW).state;
  assert.ok(restored.universal28);
  assert.equal(restored.universal28.day, a.universal28.day);
  const legacy = createState(NOW);
  delete legacy.universal28;
  const migrated = migrateState(
    JSON.parse(JSON.stringify(legacy)), NOW);
  assert.ok(migrated);
  const offlineState = rich();
  offlineState.lastTick = NOW - 48 * 3600_000;
  offlineState.maxSeen = NOW - 48 * 3600_000;
  const result = applyOffline(offlineState, NOW);
  assert.ok(result);
  assert.ok(offlineState.universal28.day <= 31,
    'offline respeita teto de 8h (sem salto de dias)');
});

test('F28 conquistas e métricas', () => {
  const ids = ACHIEVEMENTS.filter((a) => a.id.startsWith('a_uni28_'));
  assert.equal(ids.length, 5);
  const s = rich();
  u28.uni28MarketTrade(s, 'origem', 'alimentos', 'buy', 10, NOW);
  assert.equal(getMetric(s, 'uni28Trades', NOW), 1);
  assert.ok(getMetric(s, 'uni28Development', NOW) > 0);
});

// ---------- servidor ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin28@exemplo.com', password: 'senha-admin-28' };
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

test('F28 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.26.0-beta');
  assert.equal(BETA_VERSION, '1.26.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  assert.equal(Object.keys(UNI28_KINDS_SERVER).length, 4);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana28@exemplo.com');
  userB = await register('bia28@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.26.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.universalGovernance, true);
  const report = await api('/api/universal28/report');
  assert.equal(report.status, 200, JSON.stringify(report.data));
  assert.equal(report.data.universal28.civilizations.length, 6);
  assert.ok(report.data.universal28.civilizations
    .every((c) => c.simulated && c.development >= 0));
  assert.ok(report.data.universal28.markets.length >= 6);
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const world = await api('/api/world');
  assert.ok(world.data.universal28);
  assert.equal((await api('/api/universal28/overview')).status, 401);
  const summary = await api('/api/admin/universal28/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/universal28/summary',
    { token: userA.token })).status, 403);
});

test('F28 servidor: projeto universal escrow/idempotência/conclusão',
  async () => {
    const before = await coinsOf(userA.token);
    const body = { kind: 'fundo_estabilizacao', coins: 1000000,
      goalCoins: 2000000, idempotencyKey: 'uni28-proj-1' };
    const created = await api('/api/universal28/projects',
      { method: 'POST', token: userA.token, body });
    assert.equal(created.status, 201, JSON.stringify(created.data));
    const project = created.data.project;
    assert.equal(project.escrowCoins, 1000000);
    assert.equal(await coinsOf(userA.token), before - 1000000);
    const replay = await api('/api/universal28/projects',
      { method: 'POST', token: userA.token, body });
    assert.equal(replay.status, 200, 'replay idempotente');
    assert.equal(await coinsOf(userA.token), before - 1000000);
    const conflict = await api('/api/universal28/projects',
      { method: 'POST', token: userA.token,
        body: { ...body, coins: 2000000 } });
    assert.equal(conflict.status, 409);
    const suspended = await api(
      `/api/universal28/projects/${project.id}/suspend`,
      { method: 'POST', token: userA.token, body: {} });
    assert.equal(suspended.data.project.status, 'suspended');
    const blocked = await api(
      `/api/universal28/projects/${project.id}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 1000000, idempotencyKey: 'uni28-c0' } });
    assert.equal(blocked.status, 409);
    await api(`/api/universal28/projects/${project.id}/resume`,
      { method: 'POST', token: userA.token, body: {} });
    const contrib = await api(
      `/api/universal28/projects/${project.id}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 1000000, idempotencyKey: 'uni28-c1' } });
    assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
    assert.equal(contrib.data.project.status, 'completed');
    assert.equal(Object.keys(contrib.data.prestige).length, 2);
  });

test('F28 servidor: cancelar devolve 90%; overview e ranking opt-in',
  async () => {
    const created = await api('/api/universal28/projects',
      { method: 'POST', token: userB.token,
        body: { kind: 'conselho_federado', coins: 1000000,
          goalCoins: 10000000, idempotencyKey: 'uni28-cancel' } });
    assert.equal(created.status, 201);
    const before = await coinsOf(userB.token);
    const cancelled = await api(
      `/api/universal28/projects/${created.data.project.id}/cancel`,
      { method: 'POST', token: userB.token, body: {} });
    assert.equal(cancelled.data.project.status, 'cancelled');
    assert.equal(await coinsOf(userB.token), before + 900000);
    const overview = await api('/api/universal28/overview',
      { token: userA.token });
    assert.equal(overview.status, 200);
    assert.equal(overview.data.ranking.length, 0,
      'ranking vazio sem opt-in');
    await api('/api/universal28/privacy', { method: 'POST',
      token: userA.token, body: { rankingOptIn: true } });
    const after = await api('/api/universal28/overview',
      { token: userA.token });
    assert.equal(after.data.ranking.length, 1);
  });

test('F28 mundo vivo: tick mensal, crises e validação', () => {
  const world = createWorldState(NOW);
  ensureUniversal28State(world);
  tickWorldDays(world, 720);
  const view = universal28View(world);
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.priceIndex >= 0.5 && view.priceIndex <= 2);
  assert.ok(view.counters.decisions > 0);
  assert.ok(view.history.every((h) => h.reason && h.consequence));
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
  assert.equal(finiteTree(world.universal28), true);
  const again = createWorldState(NOW);
  ensureUniversal28State(again);
  for (let i = 0; i < 24; i++) {
    again.day = (i + 1) * 30;
    tickUniversal28(again, []);
  }
  assert.ok(again.universal28.counters.decisions >= 6);
});

test('F28 backup v24 inclui tabelas uni28 e restaura', async () => {
  for (const table of ['uni28_settings', 'uni28_profiles',
    'uni28_projects', 'uni28_contributions', 'uni28_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb(':memory:');
  const restored = await restoreBackup(fresh, backup);
  assert.ok(restored.ok !== false, JSON.stringify(restored));
  const rows = await fresh.all('SELECT * FROM uni28_projects');
  assert.ok(rows.length >= 2);
  if (fresh.close) await fresh.close();
  server.close();
});
