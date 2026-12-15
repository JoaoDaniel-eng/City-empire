// City Empire — testes da Fase 18 (tecnologias do futuro/transformação).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState } from '../src/core/sim.js';
import {
  FUTURE18_BRANCHES as FUTURE_BRANCHES, FUTURE18_SYSTEMS as FUTURE_SYSTEMS,
  FUTURE18_ERAS as FUTURE_ERAS, FUTURE18_AI_DOMAINS as FUTURE_AI_DOMAINS,
  futurePanel, ensureFuture, futureStepDays, startFutureResearch,
  cancelFutureResearch, deployFutureSystem, investFutureWorkforce,
  setFutureAiControls, refreshFutureRecommendations, acceptFutureRecommendation,
  dismissFutureRecommendation, runFutureAutomation,
  advanceFutureEra, setFutureVisualMode, futureVisual,
} from '../src/core/future.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, buildWorldView,
  validateWorldState } from '../server/world.mjs';
import { ensureFutureState, tickFuture, futureView } from '../server/future.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 12);
function advancedState(coins = 50_000_000) {
  const s = createState(NOW);
  s.coins = coins;
  s.gems = 500;
  s.population = 8000;
  s.world.eraIndex = 8;
  s.world.science.points = 10000;
  s.world.science.done = ['ia_1', 'robotica_1', 'biotec_1',
    'computacao_1', 'energia_1', 'engenharia_2'];
  ensureEmpire(s, NOW);
  return s;
}
function setBranches(s, level) {
  ensureFuture(s, NOW);
  for (const id of Object.keys(FUTURE_BRANCHES)) s.future.branches[id] = level;
  futureStepDays(s, 1, NOW);
}

test('F18 painel, catálogos e honestidade', () => {
  const panel = futurePanel(advancedState(), NOW);
  assert.equal(Object.keys(FUTURE_BRANCHES).length, 8);
  assert.equal(FUTURE_ERAS.length, 5);
  assert.equal(Object.keys(FUTURE_AI_DOMAINS).length, 8);
  assert.ok(FUTURE_SYSTEMS.length >= 39);
  assert.match(panel.honestyNote, /zero jogadores reais/i);
  assert.match(panel.techFormula, /IA/);
  assert.ok(panel.civs.every((c) => c.simulated));
  for (const value of Object.values(panel.indices)) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 100);
  }
});

test('F18 gating: era, ciência prévia, moedas e duplicidade', () => {
  const early = createState(NOW);
  early.coins = 1e9;
  early.world.science.points = 10000;
  assert.equal(startFutureResearch(early, 'ia', NOW).ok, false);
  const s = advancedState();
  s.world.science.done = [];
  assert.equal(startFutureResearch(s, 'ia', NOW).ok, false);
  s.world.science.done = ['ia_1'];
  assert.equal(startFutureResearch(s, 'ia', NOW).ok, true);
  assert.equal(startFutureResearch(s, 'ia', NOW).ok, false);
  const poor = advancedState(10);
  assert.equal(startFutureResearch(poor, 'robotica', NOW).ok, false);
});

test('F18 pesquisa gradual, limite simultâneo, pausa e cancelamento', () => {
  const s = advancedState();
  assert.equal(startFutureResearch(s, 'ia', NOW).ok, true);
  assert.equal(startFutureResearch(s, 'robotica', NOW).ok, true);
  assert.equal(startFutureResearch(s, 'computacao', NOW).ok, true);
  assert.equal(startFutureResearch(s, 'energia', NOW).ok, false);
  futureStepDays(s, 10, NOW);
  assert.equal(s.future.branches.ia, 0);
  s.coins = 0;
  futureStepDays(s, 3, NOW);
  assert.equal(s.future.research.find((r) => r.branch === 'ia').paused, true);
  const daysLeft = s.future.research.find((r) => r.branch === 'ia').daysLeft;
  futureStepDays(s, 3, NOW);
  assert.equal(s.future.research.find((r) => r.branch === 'ia').daysLeft, daysLeft);
  s.coins = 10_000_000;
  futureStepDays(s, 100, NOW);
  assert.equal(s.future.branches.ia, 1);
  assert.equal(startFutureResearch(s, 'energia', NOW).ok, true);
  assert.equal(cancelFutureResearch(s, 'energia', NOW).ok, true);
  assert.equal(s.future.branches.energia, 0);
});

test('F18 robótica por setor: produtividade, custo, energia e trabalho', () => {
  const s = advancedState();
  setBranches(s, 5);
  const sectors = FUTURE_SYSTEMS.filter((x) => x.branch === 'robotica');
  assert.equal(sectors.length, 8);
  for (const system of sectors) {
    assert.equal(deployFutureSystem(s, system.id, NOW).ok, true, system.id);
  }
  futureStepDays(s, 30, NOW);
  assert.ok(s.future.indices.robotics > 20);
  assert.ok(s.future.indices.productivity > 25);
  assert.ok(s.future.energy.demand > 0);
  assert.ok(s.future.indices.laborDisplacement > 0);
  const twin = advancedState();
  setBranches(twin, 5);
  for (const system of sectors) deployFutureSystem(twin, system.id, NOW);
  futureStepDays(twin, 30, NOW);
  for (let i = 0; i < 5; i++) assert.equal(investFutureWorkforce(s, NOW).ok, true);
  futureStepDays(s, 240, NOW);
  futureStepDays(twin, 240, NOW);
  assert.ok(s.future.indices.laborDisplacement
    < twin.future.indices.laborDisplacement,
  `com requalificação ${s.future.indices.laborDisplacement} < sem ${twin.future.indices.laborDisplacement}`);
  assert.ok(s.future.labor.requalifiedShare > 0);
});

test('F18 biotecnologia apenas fictícia/abstrata', async () => {
  const bio = FUTURE_SYSTEMS.filter((x) => x.branch === 'biotecnologia');
  assert.equal(bio.length, 6);
  assert.ok(bio.every((x) => /fict|abstrat|agregad|ecossistema|habitat|material/i
    .test(`${x.name} ${x.desc}`)));
  const source = await readFile(new URL('../src/core/future.js', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /CRISPR|DNA|genoma|sequencia|protocolo laboratorial/i);
  const s = advancedState();
  setBranches(s, 5);
  for (const system of bio) assert.equal(deployFutureSystem(s, system.id, NOW).ok, true);
  futureStepDays(s, 60, NOW);
  assert.ok(s.future.indices.biotech > 20);
  assert.ok(s.future.derivedCache.env > 0);
});

test('F18 computação tem custo energético e gera ciência limitada', () => {
  const s = advancedState();
  setBranches(s, 5);
  const points = s.world.science.points;
  for (const system of FUTURE_SYSTEMS.filter((x) => x.branch === 'computacao')) {
    assert.equal(deployFutureSystem(s, system.id, NOW).ok, true);
  }
  futureStepDays(s, 30, NOW);
  assert.ok(s.future.energy.demand >= 60);
  assert.ok(s.world.science.points > points);
  assert.ok(s.future.indices.computing > 20);
});

test('F18 energia futura integrada e falta proporcional sem colapso', () => {
  const s = advancedState();
  setBranches(s, 5);
  for (const system of FUTURE_SYSTEMS.filter((x) => x.branch === 'energia')) {
    assert.equal(deployFutureSystem(s, system.id, NOW).ok, true);
  }
  futureStepDays(s, 30, NOW);
  assert.ok(s.future.energy.supply > 200);
  assert.ok(s.future.energy.storageCap > 4000);
  assert.ok(s.cosmos.energy.stored >= 0);
  // Demanda extrema sem oferta: fator limitado, nunca zero/colapso.
  for (const system of FUTURE_SYSTEMS.filter((x) => x.energy > 0)) {
    s.future.systems[system.id] = 5;
  }
  for (const system of FUTURE_SYSTEMS.filter((x) => x.branch === 'energia')) {
    s.future.systems[system.id] = 0;
  }
  futureStepDays(s, 1, NOW);
  assert.ok(s.future.energy.shortageFactor >= 0.35);
  assert.ok(s.future.energy.shortageFactor < 1);
});

test('F18 indústria circular conserva recursos com perda declarada', () => {
  const s = advancedState();
  setBranches(s, 5);
  s.stock.raw = 10000;
  s.space.colonies.push({ id: 'lua_ind', stage: 2, population: 100, status: 'active' });
  s.stock.materiais_avancados = 1000;
  s.stock.componentes = 0;
  for (const system of FUTURE_SYSTEMS.filter((x) => x.branch === 'industria')) {
    assert.equal(deployFutureSystem(s, system.id, NOW).ok, true);
  }
  const before = s.stock.materiais_avancados;
  futureStepDays(s, 90, NOW);
  const c = s.future.counters;
  assert.ok(c.convertedRaw > 0);
  assert.ok(c.convertedGoods <= c.convertedRaw * 0.73);
  assert.ok(s.stock.materiais_avancados <= before);
  assert.ok(s.future.indices.circularity > 20);
});

test('F18 transporte respeita progressão e colônias', () => {
  const s = advancedState();
  setBranches(s, 5);
  assert.equal(deployFutureSystem(s, 'tra_orbital', NOW).ok, false);
  s.space.colonies.push({ id: 'lua_teste', name: 'Lua', kind: 'moon',
    stage: 2, population: 100, status: 'active' });
  assert.equal(deployFutureSystem(s, 'tra_orbital', NOW).ok, true);
  assert.equal(deployFutureSystem(s, 'tra_interestelar', NOW).ok, false);
  s.cosmos.distantColonies.push({ id: 'estrela_teste', name: 'Estrela',
    stage: 2, population: 100, status: 'active' });
  assert.equal(deployFutureSystem(s, 'tra_interestelar', NOW).ok, true);
});

test('F18 IA recomenda sem executar estratégia sozinha; intervenção funciona', () => {
  const s = advancedState();
  setBranches(s, 2);
  const branchesBefore = { ...s.future.branches };
  const systemsBefore = { ...s.future.systems };
  const recs = refreshFutureRecommendations(s, NOW);
  assert.ok(recs.length > 0);
  assert.deepEqual(s.future.branches, branchesBefore);
  assert.deepEqual(s.future.systems, systemsBefore);
  assert.ok(recs.every((r) => r.reason && r.effect && r.risk));
  const gems = s.gems;
  const dismissed = dismissFutureRecommendation(s, recs[0].id, NOW);
  assert.equal(dismissed.ok, true);
  assert.ok(!refreshFutureRecommendations(s, NOW).some((r) => r.id === recs[0].id));
  const next = refreshFutureRecommendations(s, NOW)[0];
  if (next) {
    const accepted = acceptFutureRecommendation(s, next.id, NOW);
    assert.equal(accepted.ok, true);
    assert.equal(s.gems, gems);
  }
  assert.ok(s.future.ai.history.length >= 1);
});

test('F18 controles da IA: teto, reserva, domínios e desligar', () => {
  const s = advancedState();
  setBranches(s, 3);
  let result = runFutureAutomation(s, NOW);
  assert.equal(result.skipped, 'desligada');
  assert.equal(setFutureAiControls(s, { enabled: true, dailyCap: 1500,
    reserve: s.coins - 1000, maxOperationalCost: 5000,
    priority: 'fiscal' }, NOW).ok, true);
  result = runFutureAutomation(s, NOW);
  assert.ok(result.spentToday <= 1000);
  assert.equal(result.gemsUsed, 0);
  assert.equal(setFutureAiControls(s, { enabled: false }, NOW).ok, true);
  assert.equal(runFutureAutomation(s, NOW).skipped, 'desligada');
  assert.equal(setFutureAiControls(s, { domains: { logistica: false } }, NOW).ok, true);
  assert.equal(s.future.ai.domains.logistica, false);
});

test('F18 previsões determinísticas com confiança e fatores', () => {
  const a = advancedState();
  const b = advancedState();
  setBranches(a, 3); setBranches(b, 3);
  assert.deepEqual(futurePanel(a, NOW).forecasts, futurePanel(b, NOW).forecasts);
  const f = futurePanel(a, NOW).forecasts;
  assert.deepEqual(f.horizons.map((h) => h.days), [30, 90, 360]);
  assert.match(f.note, /projeção do jogo/i);
});

test('F18 novas eras graduais, sem regressão e com identidade própria', () => {
  const s = advancedState();
  assert.equal(advanceFutureEra(s, NOW).ok, false);
  setBranches(s, 5);
  for (const system of FUTURE_SYSTEMS) s.future.systems[system.id] = 5;
  s.space.colonies.push({ id: 'lua', stage: 3, population: 1000, status: 'active' });
  s.cosmos.distantColonies.push({ id: 'estrela', stage: 3, population: 1000, status: 'active' });
  futureStepDays(s, 900, NOW);
  let advanced = 0;
  while (advanceFutureEra(s, NOW).ok) advanced++;
  assert.equal(advanced, 5);
  assert.equal(s.future.highestEra, 13);
  assert.equal(s.world.eraIndex, 13);
  futureStepDays(s, 30, NOW);
  assert.equal(s.future.highestEra, 13);
  for (const era of FUTURE_ERAS) {
    assert.ok(era.identity && era.constructions.length >= 3
      && era.technologies.length >= 3 && era.resources.length >= 3
      && era.needs.length >= 3 && era.challenges.length >= 2
      && era.opportunities.length >= 2 && era.palette);
  }
});

test('F18 visual gradual por era e opção clássica', () => {
  const s = advancedState();
  setBranches(s, 5);
  for (const system of FUTURE_SYSTEMS.filter((x) => x.branch === 'urbanismo')) {
    s.future.systems[system.id] = 5;
  }
  s.future.highestEra = 11;
  futureStepDays(s, 1, NOW);
  const visual = futureVisual(s);
  assert.ok(visual && visual.intensity > 0.5);
  assert.ok(visual.smartBuildings > 0);
  assert.equal(setFutureVisualMode(s, 'classico', NOW).ok, true);
  assert.equal(futureVisual(s), null);
  assert.equal(setFutureVisualMode(s, 'futurista', NOW).ok, true);
  assert.ok(futureVisual(s));
});

test('F18 migração/save adulterado, offline 8h e métricas/conquistas', () => {
  const old = createState(NOW);
  delete old.future;
  const migrated = migrateState(JSON.parse(JSON.stringify(old)));
  assert.ok(migrated.future);
  const bad = advancedState();
  bad.future = { branches: { ia: 99 }, systems: { rob_industria: -3 },
    ai: { dailyCap: -10 }, highestEra: 99, indices: { techIndex: NaN } };
  const clean = migrateState(JSON.parse(JSON.stringify(bad)));
  assert.ok(clean.future.branches.ia <= 5);
  assert.ok(clean.future.highestEra <= 13);
  assert.ok(Number.isFinite(clean.future.indices.techIndex));
  const s = advancedState();
  const day = s.future.day;
  const result = applyOffline(s, NOW + 48 * 3600_000);
  assert.ok(s.future.day - day <= 1.01);
  assert.ok(result.worldSummary.some((line) => /Tecnologias do futuro/.test(line)));
  assert.ok(getMetric(s, 'fut18Tech', NOW) >= 0);
  assert.ok(ACHIEVEMENTS.some((a) => a.id === 'a_fut_nova_era'));
});

test('F18 simulação longa cliente sem NaN/ciclos impossíveis', () => {
  const s = advancedState();
  setBranches(s, 5);
  for (const system of FUTURE_SYSTEMS) s.future.systems[system.id] = 3;
  futureStepDays(s, 3650, NOW);
  for (const value of Object.values(s.future.indices)) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 100);
  }
  assert.ok(s.coins >= 0 && s.gems === 500);
  assert.ok(s.future.series.length <= 40);
  assert.ok(s.future.history.length <= 80);
});

test('F18 servidor: migração aditiva, civilizações e simulação longa', () => {
  const state = createWorldState();
  delete state.futureTech;
  ensureFutureState(state);
  assert.equal(Object.keys(state.futureTech.civs).length, 6);
  const before = futureView(state).indices.techIndex;
  for (let i = 0; i < 3650; i++) tickFuture(state, []);
  const view = futureView(state);
  assert.ok(view.indices.techIndex >= before);
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.civilizations.every((c) => c.simulated
    && c.eraIndex >= 8 && c.eraIndex <= 13));
  assert.ok(view.series.length <= 40);
  assert.equal(validateWorldState(state).ok, true);
});

test('F18 servidor escala com 30 civilizações agregadas', () => {
  const state = createWorldState({ civCount: 30 });
  ensureFutureState(state);
  const started = performance.now();
  for (let i = 0; i < 365; i++) tickFuture(state, []);
  const elapsed = performance.now() - started;
  assert.equal(Object.keys(state.futureTech.civs).length, 30);
  assert.ok(elapsed < 5000, `365 dias/30 civs em ${elapsed.toFixed(0)}ms`);
});

let app; let server; let baseUrl; let adminToken; let userA;
const ADMIN = { email: 'admin18@exemplo.com', password: 'senha-admin-123' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 500000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10;
  s.stock = { raw: 2000, goods: 1000 };
  return JSON.parse(serializeState(s, now));
}
async function register(email, save = makeSave()) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  if (save) {
    const sync = await api('/api/sync', { method: 'POST',
      token: reg.data.token,
      body: { save, baseRevision: 0, idempotencyKey: `sync-${email}` } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
  }
  return reg.data;
}
async function coinsOf(token) {
  return (await api('/api/sync', { token })).data.save.coins;
}

test('F18 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.26.0-beta');
  assert.equal(BETA_VERSION, '1.26.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana18@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.26.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.futureTechnologies, true);
  const report = await api('/api/future-technologies/report');
  assert.equal(report.status, 200, JSON.stringify(report.data).slice(0, 300));
  assert.equal(report.data.futureTechnologies.civilizations.length, 6);
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const civ = await api('/api/future-technologies/civilizations/nova_tecnica');
  assert.equal(civ.status, 200);
  assert.equal(civ.data.civilization.simulated, true);
  const world = await api('/api/world');
  assert.ok(world.data.futureTechnologies);
  const overview = await api('/api/future-technologies/overview',
    { token: userA.token });
  assert.equal(overview.status, 200);
  assert.ok(overview.data.me);
  assert.equal((await api('/api/future-technologies/overview')).status, 401);
  const summary = await api('/api/admin/future-technologies/summary',
    { token: adminToken });
  assert.equal(summary.status, 200, JSON.stringify(summary.data).slice(0, 200));
  assert.equal(summary.data.civilizations.length, 6);
  assert.equal((await api('/api/admin/future-technologies/summary',
    { token: userA.token })).status, 403);
});

test('F18 escrow/idempotência/conclusão com efeito real e cleanup', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const before = await api('/api/future-technologies/civilizations/nova_tecnica');
  const created = await api('/api/future-technologies/projects', {
    method: 'POST', token: userA.token,
    body: { civId: 'nova_tecnica', kind: 'robotica_transicao',
      title: 'Robótica justa', goalCoins: 100000,
      idempotencyKey: 'fut18-project-1' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const contribution = { coins: 100000, idempotencyKey: 'fut18-contrib-1' };
  const paid = await api(
    `/api/future-technologies/projects/${projectId}/contribute`,
    { method: 'POST', token: userA.token, body: contribution });
  assert.equal(paid.status, 200, JSON.stringify(paid.data));
  assert.equal(paid.data.project.status, 'completed');
  const replay = await api(
    `/api/future-technologies/projects/${projectId}/contribute`,
    { method: 'POST', token: userA.token, body: contribution });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(userA.token), beforeCoins - 100000);
  const after = await api('/api/future-technologies/civilizations/nova_tecnica');
  assert.ok(after.data.civilization.indices.robotics
    > before.data.civilization.indices.robotics);
  const overview = await api('/api/future-technologies/overview',
    { token: userA.token });
  assert.ok(overview.data.me.prestige > 0);
  const userB = await register('bia18@exemplo.com');
  const second = await api('/api/future-technologies/projects', {
    method: 'POST', token: userB.token,
    body: { civId: 'porto_claro', kind: 'energia_futura', title: 'Fusão',
      goalCoins: 100000, idempotencyKey: 'fut18-project-2' } });
  assert.equal(second.status, 201, JSON.stringify(second.data));
  await api(`/api/future-technologies/projects/${second.data.project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 50000, idempotencyKey: 'fut18-contrib-2' } });
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const project = await app.db.get(
    'SELECT status FROM fut_projects WHERE id = ?', [second.data.project.id]);
  assert.equal(project.status, 'cancelled');
});

test('F18 backup v15 inclui tabelas fut_* e restaura', async () => {
  for (const table of ['fut_settings', 'fut_profiles', 'fut_projects',
    'fut_contributions', 'fut_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  assert.equal((await restoreBackup(fresh, backup)).ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  await fresh.close();
  server.close();
  await app.db.close();
});

test('F18 desempenho cliente/servidor', () => {
  const s = advancedState();
  setBranches(s, 5);
  let started = performance.now();
  futureStepDays(s, 365, NOW);
  const clientMs = performance.now() - started;
  assert.ok(clientMs < 3000, `cliente 365 dias em ${clientMs.toFixed(0)}ms`);
  const state = createWorldState();
  started = performance.now();
  tickWorldDays(state, 365);
  const serverMs = performance.now() - started;
  assert.ok(serverMs < 10000, `servidor 365 dias em ${serverMs.toFixed(0)}ms`);
  assert.equal(validateWorldState(state).ok, true);
  const view = buildWorldView(state, { revision: 1, serverNow: NOW });
  assert.ok(view.futureTechnologies);
});
