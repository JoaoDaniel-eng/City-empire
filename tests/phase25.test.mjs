// City Empire — testes da Fase 25 (camada regional/de rede):
// regiões administráveis sobre F20/F21, estruturas F14/F22 agrupadas
// sem catálogo novo, upgrades/impacto ambiental, redes de habitats,
// energia regional/reservas/gargalos/crise limitada, projetos de rede
// em etapas com risco financeiro, comércio inter-regional com
// conservação, painel consolidado F14+F22+rede, NPCs sem vantagem,
// determinismo, migração/save, offline 8h, backup v21, servidor
// escrow/idempotência/comércio/cleanup, simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as pp from '../src/core/postplanetary.js';
import * as rg from '../src/core/regions25.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureRegions25State, tickRegions25, regions25View,
  REG25_KINDS_SERVER } from '../server/regions25.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 12);
function advancedState() {
  const s = createState(NOW);
  s.world.eraIndex = 8;
  s.world.science.done.push('espaco_1', 'espaco_2',
    ...Array.from({ length: 22 }, (_, i) => `proj_${i}`));
  s.world.science.points = 30000;
  s.world.science.totalEarned = 50000;
  s.coins = 900_000_000;
  s.population = 80000;
  placeBuilding(s, 'centro_espacial', 1, 1, NOW - 3600_000);
  placeBuilding(s, 'plataforma_satelites', 4, 1, NOW - 3600_000);
  for (const b of s.buildings) b.readyAt = NOW - 1000;
  s.world.stocks.alimentos = 200000;
  s.world.stocks.espacial = 20000;
  s.stock = { raw: 200000, goods: 200000 };
  assert.equal(sp.foundSpaceAgency(s, {}, NOW).ok, true);
  s.space.tech.done.push('propulsao', 'habitats', 'energia_eficiente',
    'reciclagem', 'agricultura_controlada', 'automacao_espacial',
    'robotica_espacial', 'comunicacao_avancada',
    'construcao_extraterrestre', 'ia_missoes');
  for (const dest of ['lua', 'marte', 'asteroides']) {
    s.space.explored[dest] = { missions: 3, knowledge: 90, firstAt: NOW };
    assert.equal(sp.foundColony(s, dest, {}, NOW).ok, true, dest);
  }
  for (const sat of ['comunicacao', 'cientifico', 'estacao',
    'rede_interplanetaria']) s.space.satellites[sat] = 6;
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  s.managers = Array.from({ length: 8 }, (_, i) => ({ uid: `m${i}` }));
  ensureEmpire(s, NOW);
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 5000;
  s.cosmos.energySources = { reator_eficiente: 10, coletores_solares: 10,
    fusao: 6, rede_orbital: 4, armazenamento: 8, distribuicao: 4,
    automacao_energetica: 4 };
  s.cosmos.built = { elevador_espacial: 1, plataforma_energia_orbital: 1,
    anel_orbital: 1, estacao_gigante: 1, cidade_orbital: 1,
    habitat_artificial: 1 };
  s.cosmos.counters.megaBuilt = 6;
  for (const sys of co.STAR_SYSTEMS.slice(1, 6)) {
    s.cosmos.systems[sys.id] = { explored: true, knowledge: 90,
      exploringDaysLeft: 0 };
  }
  for (const sys of co.STAR_SYSTEMS.slice(1, 4)) {
    assert.equal(co.foundDistantColony(s, sys.id, {}, NOW).ok, true,
      sys.id);
  }
  // Presença F20 em duas regiões + estrutura F22 construída (fixture
  // direta no estado, como saves reais de quem concluiu a obra).
  s.expansion = s.expansion || {};
  const ex = rg.ensureReg25(s, NOW); // garante camada; presença abaixo
  assert.ok(ex);
  s.expansion.regions = s.expansion.regions || {};
  s.expansion.regions.corredor_comercial = { knowledge: 80,
    surveyed: true, charted: true, rivalInterest: 30, shared: false };
  s.expansion.regions.aglomerado_aurora = { knowledge: 70,
    surveyed: true, charted: true, rivalInterest: 30, shared: false };
  delete s.expansion._v20;
  s.megastructures22 = s.megastructures22 || {};
  s.megastructures22.built = [
    { id: 'built-habitat-1', kind: 'habitat_gigantesco',
      name: '🏝️ Habitat gigantesco', pop: 40000, satisfaction: 70,
      efficiency: 0.95 },
    { id: 'built-enxame-1', kind: 'enxame_coletores',
      name: '☀️ Enxame de coletores solares', pop: 0,
      satisfaction: 60, efficiency: 0.95 },
  ];
  delete s.megastructures22._v22;
  return s;
}
const finiteTree = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteTree);
  if (value && typeof value === 'object') {
    return Object.values(value).every(finiteTree);
  }
  return true;
};
function administered(s) {
  assert.equal(rg.administerRegion25(s, 'origem', {}, NOW).ok, true);
  assert.equal(rg.administerRegion25(s, 'corredor_comercial', {},
    NOW).ok, true);
  return s;
}

test('F25 honestidade, sem catálogo novo e regra de cancelamento', () => {
  assert.match(rg.REG25_HONESTY, /não cria estruturas gigantes novas/i);
  assert.match(rg.REG25_HONESTY, /zero jogadores reais/i);
  assert.match(rg.REG25_CANCEL_RULE, /90%/);
  assert.equal(rg.REG25_NETWORK_PROJECTS.length, 6);
  assert.equal(rg.REG25_REGION_DEFS.length, 9);
  const s = administered(advancedState());
  const structures = rg.reg25Structures(s, NOW);
  // Só estruturas F14/F22 existentes — nenhuma inventada pela F25.
  assert.ok(structures.every((x) => x.source === 'F14'
    || x.source === 'F22'));
  assert.equal(structures.length, 8);
});

test('F25 gating: sem presença/era não administra; com presença sim', () => {
  const fresh = createState(NOW);
  assert.equal(rg.administerRegion25(fresh, 'origem', {}, NOW).ok,
    false);
  const s = advancedState();
  const noPresence = rg.administerRegion25(s, 'fronteira_sinal', {},
    NOW);
  assert.equal(noPresence.ok, false);
  assert.match(noPresence.error, /presença/i);
  administered(s);
  assert.equal(rg.administerRegion25(s, 'origem', {}, NOW).ok, false,
    'duplicar administração é recusado');
  assert.equal(getMetric(s, 'reg25Regions', NOW), 2);
});

test('F25 energia regional: produção/consumo/perdas/reserva/gargalo', () => {
  const s = administered(advancedState());
  const before = rg.reg25RegionReport(s, 'origem', NOW);
  assert.ok(before.energy.production > 0);
  assert.ok(before.energy.consumption > 0);
  assert.ok(before.energy.losses >= 0);
  assert.ok(before.energy.bottleneck.length > 3);
  rg.reg25StepDays(s, 30, NOW);
  const after = rg.reg25RegionReport(s, 'origem', NOW);
  assert.ok(after.energy.reserve > 0, 'reserva estratégica carrega');
  assert.ok(after.energy.reserve <= after.energy.reserveCap + 1);
  assert.equal(finiteTree(after.energy), true);
});

test('F25 crise de abastecimento limitada (fator mínimo 0,4)', () => {
  const s = administered(advancedState());
  // Atribui estrutura consumidora à região sem produção e sem reserva.
  const habitat = rg.reg25Structures(s, NOW)
    .find((x) => x.kind === 'habitat_gigantesco');
  assert.equal(rg.assignStructure25(s, habitat.key,
    'corredor_comercial', NOW).ok, true);
  const report = rg.reg25RegionReport(s, 'corredor_comercial', NOW);
  assert.ok(report.energy.surplus < 0);
  assert.ok(report.energy.crisisFactor >= 0.4);
  assert.ok(report.energy.crisisFactor < 1);
  rg.reg25StepDays(s, 5, NOW);
  assert.ok(s.regions25.counters.crises > 0);
  assert.ok(s.coins > 0, 'sem colapso punitivo');
});

test('F25 upgrade de estrutura existente e impacto ambiental', () => {
  const s = administered(advancedState());
  const before = rg.reg25Structures(s, NOW)
    .find((x) => x.kind === 'enxame_coletores');
  const coinsBefore = s.coins;
  const up = rg.upgradeStructure25(s, before.key, NOW);
  assert.equal(up.ok, true, JSON.stringify(up));
  assert.ok(s.coins < coinsBefore);
  const after = rg.reg25Structures(s, NOW)
    .find((x) => x.key === before.key);
  assert.equal(after.level, 1);
  assert.ok(after.energyProd > before.energyProd);
  assert.ok(after.envImpact < before.envImpact);
  assert.equal(getMetric(s, 'reg25Upgrades', NOW), 1);
});

test('F25 rede de habitats interligados exige 2 habitats reais', () => {
  const s = administered(advancedState());
  const habitats = rg.reg25Structures(s, NOW).filter((x) => x.habitat
    && x.regionId === 'origem');
  assert.ok(habitats.length >= 2);
  const one = rg.createHabitatNetwork25(s, 'origem',
    [habitats[0].key], NOW);
  assert.equal(one.ok, false);
  const net = rg.createHabitatNetwork25(s, 'origem',
    habitats.slice(0, 3).map((h) => h.key), NOW);
  assert.equal(net.ok, true, JSON.stringify(net));
  assert.equal(rg.createHabitatNetwork25(s, 'origem',
    habitats.slice(0, 2).map((h) => h.key), NOW).ok, false,
    'habitat já em rede não duplica');
  assert.equal(rg.upgradeHabitatNetwork25(s, net.network.id, NOW).ok,
    true);
  assert.equal(getMetric(s, 'reg25HabitatNetworks', NOW), 1);
});

test('F25 projeto de rede em etapas até concluir e beneficiar', () => {
  const s = administered(advancedState());
  const planned = rg.planNetworkProject25(s, 'rede_energia_regional',
    'origem', {}, NOW);
  assert.equal(planned.ok, true, JSON.stringify(planned));
  const lossBefore = rg.reg25RegionReport(s, 'origem', NOW)
    .energy.lossRate;
  for (let i = 0; i < 30 && s.regions25.projects.length; i++) {
    const p = s.regions25.projects[0];
    if (p.status === 'planning' || p.status === 'awaiting') {
      assert.equal(rg.fundNetworkStage25(s, p.id, NOW).ok, true);
    }
    rg.reg25StepDays(s, 60, NOW);
  }
  assert.equal(s.regions25.builtNetworks.length, 1);
  const lossAfter = rg.reg25RegionReport(s, 'origem', NOW)
    .energy.lossRate;
  assert.ok(lossAfter < lossBefore, 'rede reduz perdas de verdade');
  assert.equal(getMetric(s, 'reg25Networks', NOW), 1);
});

test('F25 suspender/cancelar projeto de rede com reembolso da regra', () => {
  const s = administered(advancedState());
  const planned = rg.planNetworkProject25(s, 'corredor_transporte',
    'origem', {}, NOW);
  assert.equal(planned.ok, true);
  assert.equal(rg.contributeNetwork25(s, planned.project.id, 1000000,
    NOW).ok, true);
  assert.equal(rg.fundNetworkStage25(s, planned.project.id, NOW).ok,
    true);
  assert.equal(rg.setNetworkProjectStatus25(s, planned.project.id,
    'suspend', NOW).ok, true);
  assert.equal(rg.setNetworkProjectStatus25(s, planned.project.id,
    'resume', NOW).ok, true);
  const coinsBefore = s.coins;
  const escrow = s.regions25.projects[0].escrow;
  const cancelled = rg.setNetworkProjectStatus25(s, planned.project.id,
    'cancel', NOW);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refund, Math.floor(escrow * 0.9));
  assert.equal(s.coins, coinsBefore + cancelled.refund);
  assert.equal(s.regions25.projects.length, 0);
});

test('F25 risco financeiro alto exige confirmação explícita', () => {
  const s = administered(advancedState());
  s.coins = 1000000;
  const risk = rg.reg25Risk(s, 10000000, NOW);
  assert.ok(risk.score >= 40);
  const blocked = rg.planNetworkProject25(s,
    'corredor_transporte', 'origem', {}, NOW);
  if (risk.requiresConfirm) {
    assert.equal(blocked.ok, false);
    assert.match(blocked.error, /confirme/i);
    assert.equal(rg.planNetworkProject25(s,
      'corredor_transporte', 'origem',
      { confirmRisk: true }, NOW).ok, true);
  } else {
    assert.equal(blocked.ok, true);
  }
});

test('F25 comércio inter-regional conserva recurso e gera margem', () => {
  const s = administered(advancedState());
  const totalOf = () => (s.cosmos.resources.componentes || 0)
    + Object.values(s.regions25.administered)
      .reduce((sum, r) => sum + (r.stock.componentes || 0), 0);
  assert.equal(rg.moveRegionalStock25(s, 'origem', 'componentes', 200,
    'deposit', NOW).ok, true);
  const totalBefore = totalOf();
  const contract = rg.createTradeContract25(s, { from: 'origem',
    to: 'corredor_comercial', resource: 'componentes', qtyDay: 5 },
  NOW);
  assert.equal(contract.ok, true, JSON.stringify(contract));
  rg.reg25StepDays(s, 10, NOW);
  assert.equal(totalOf(), totalBefore, 'recurso conservado');
  assert.ok(s.regions25.contracts[0].moved > 0);
  assert.ok(s.regions25.finance.fees > 0, 'taxa declarada registrada');
  assert.equal(rg.setTradeContract25(s, contract.contract.id, 'end',
    NOW).ok, true);
  assert.equal(rg.moveRegionalStock25(s, 'corredor_comercial',
    'componentes', 10, 'withdraw', NOW).ok, true);
  assert.equal(totalOf(), totalBefore);
});

test('F25 painel consolidado agrega F14+F22+rede com previsão/retorno', () => {
  const s = administered(advancedState());
  s.cosmos.megaprojects.push({ id: 'mega-teste',
    kind: 'elevador_espacial', stage: 2, progressHours: 100,
    status: 'active', priority: 7, spentCoins: 100000,
    startedAt: NOW, participants: 2 });
  s.megastructures22.projects = [{ id: 'mega22-teste',
    kind: 'rede_estacoes', name: '🛰️ Rede de estações cósmicas',
    location: 'origem', status: 'awaiting', stage: 1,
    progressDays: 0, escrow: 0, spentCoins: 0, participants: [],
    admin: 'Você', plannedDay: 0, delays: 0, priority: 5 }];
  delete s.megastructures22._v22;
  assert.equal(rg.planNetworkProject25(s, 'rede_comunicacao_avancada',
    'origem', {}, NOW).ok, true);
  const consolidated = rg.reg25ConsolidatedProjects(s, NOW);
  assert.equal(consolidated.length, 3);
  assert.deepEqual(consolidated.map((p) => p.source).sort(),
    ['f14', 'f22', 'rede25']);
  for (const p of consolidated) {
    assert.ok(p.pct >= 0 && p.pct <= 100);
    assert.ok(p.futureCost >= 0 && p.etaDays >= 0);
    assert.ok(p.responsible && p.problems);
  }
  assert.equal(rg.prioritizeProject25(s, 'f14', 'mega-teste', 9,
    NOW).ok, true);
  assert.equal(rg.actConsolidatedProject25(s, 'f14', 'mega-teste',
    'suspend', NOW).ok, true);
});

test('F25 NPCs simulados rotulados nos mesmos tetos', () => {
  const s = administered(advancedState());
  const npc = rg.npcReg25(s, NOW);
  assert.equal(npc.length, 6);
  for (const civ of npc) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.regions <= 9 && civ.networks <= 8);
    assert.ok(civ.reserve <= 200000);
  }
});

test('F25 determinismo, migração/save e offline no teto', () => {
  const a = administered(advancedState());
  const b = administered(advancedState());
  rg.reg25StepDays(a, 90, NOW);
  rg.reg25StepDays(b, 90, NOW);
  assert.equal(a.regions25.day, b.regions25.day);
  assert.equal(a.coins, b.coins);
  const json = serializeState(a);
  const loaded = deserializeState(json, NOW);
  assert.equal(loaded.recovered, false);
  assert.equal(Object.keys(loaded.state.regions25.administered)
    .length, 2);
  const migrated = migrateState(JSON.parse(json), NOW);
  assert.ok(migrated.regions25);
  const offline = applyOffline(a, NOW + 48 * 3600 * 1000);
  assert.ok(offline.capped);
  assert.equal(finiteTree(a.regions25), true);
});

test('F25 conquistas registradas com métricas reais', () => {
  const ids = ACHIEVEMENTS.filter((x) => x.id.startsWith('a_reg25_'));
  assert.equal(ids.length, 5);
  const s = administered(advancedState());
  for (const ach of ids) {
    assert.ok(Number.isFinite(getMetric(s, ach.metric, NOW)), ach.id);
  }
});

test('F25 simulação longa sem NaN/negativos e desempenho', () => {
  const s = administered(advancedState());
  rg.moveRegionalStock25(s, 'origem', 'energeticos', 500, 'deposit',
    NOW);
  rg.createTradeContract25(s, { from: 'origem',
    to: 'corredor_comercial', resource: 'energeticos', qtyDay: 3 },
  NOW);
  const started = Date.now();
  rg.reg25StepDays(s, 3650, NOW);
  const elapsed = Date.now() - started;
  assert.equal(finiteTree(s.regions25), true);
  for (const rec of Object.values(s.regions25.administered)) {
    assert.ok(rec.reserve >= 0);
    for (const v of Object.values(rec.stock)) assert.ok(v >= 0);
  }
  assert.ok(elapsed < 15000, `10 anos em ${elapsed}ms`);
  const panelStarted = Date.now();
  const panel = rg.reg25Panel(s, NOW);
  assert.ok(Date.now() - panelStarted < 1000, 'painel rápido');
  assert.equal(panel.regions.length, 9);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin25@exemplo.com',
  password: 'senha-admin-25' };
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
  s.postplanetary = { stageIndex: 3 };
  s.regions25 = { prestige: 20,
    administered: { origem: {}, corredor_comercial: {} },
    counters: { networks: 1 } };
  s.cosmos = s.cosmos || {};
  s.cosmos.resources = { componentes: 500, energeticos: 500 };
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
async function resourceOf(token, resource) {
  const save = (await api('/api/sync', { token })).data.save;
  return save.cosmos.resources[resource];
}

test('F25 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.23.0-beta');
  assert.equal(BETA_VERSION, '1.23.0-beta');
  assert.equal(SCHEMA_VERSION, 24);
  assert.equal(Object.keys(REG25_KINDS_SERVER).length, 6);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1',
    resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana25@exemplo.com');
  userB = await register('bia25@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.23.0-beta');
  assert.equal(health.data.schemaVersion, 24);
  const version = await api('/api/version');
  assert.equal(version.data.features.cosmicRegions, true);
  const report = await api('/api/regions25/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.regions25.civilizations.length, 6);
  assert.ok(report.data.regions25.civilizations
    .every((c) => c.simulated && c.regions <= 9));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const civId = report.data.regions25.civilizations[0].id;
  assert.equal((await api(
    `/api/regions25/civilizations/${civId}`)).status, 200);
  assert.equal((await api(
    '/api/regions25/civilizations/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.regions25);
  assert.equal((await api('/api/regions25/overview')).status, 401);
  const summary = await api('/api/admin/regions25/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/regions25/summary',
    { token: userA.token })).status, 403);
});

test('F25 servidor: projeto de rede escrow/idempotência/conclusão', async () => {
  const before = await coinsOf(userA.token);
  const body = { kind: 'rede_energia_regional', regionId: 'origem',
    coins: 1000000, goalCoins: 2000000,
    idempotencyKey: 'reg25-proj-1' };
  const created = await api('/api/regions25/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const project = created.data.project;
  assert.equal(project.regionId, 'origem');
  assert.equal(project.escrowCoins, 1000000);
  assert.equal(await coinsOf(userA.token), before - 1000000);
  const replay = await api('/api/regions25/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), before - 1000000);
  const conflict = await api('/api/regions25/projects',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 2000000 } });
  assert.equal(conflict.status, 409);
  const suspended = await api(
    `/api/regions25/projects/${project.id}/suspend`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(suspended.data.project.status, 'suspended');
  const blocked = await api(
    `/api/regions25/projects/${project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 1000000, idempotencyKey: 'reg25-c0' } });
  assert.equal(blocked.status, 409, 'suspenso pausa contribuições');
  await api(`/api/regions25/projects/${project.id}/resume`,
    { method: 'POST', token: userA.token, body: {} });
  const contrib = await api(
    `/api/regions25/projects/${project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 1000000, idempotencyKey: 'reg25-c1' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(contrib.data.project.status, 'completed');
  assert.ok(Object.values(contrib.data.prestige).every((v) => v > 0));
  assert.equal(Object.keys(contrib.data.prestige).length, 2);
  const shares = contrib.data.project.shares;
  assert.equal(shares.length, 2);
  assert.ok(Math.abs(shares.reduce((s, x) => s + x.sharePct, 0)
    - 100) < 0.1);
});

test('F25 servidor: comércio entre jogadores conserva e cobra taxa', async () => {
  const sellerResBefore = await resourceOf(userA.token, 'componentes');
  const buyerResBefore = await resourceOf(userB.token, 'componentes');
  const sellerCoinsBefore = await coinsOf(userA.token);
  const buyerCoinsBefore = await coinsOf(userB.token);
  const offer = await api('/api/regions25/trade',
    { method: 'POST', token: userA.token,
      body: { resource: 'componentes', qty: 20, priceCoins: 200000,
        regionId: 'origem', idempotencyKey: 'reg25-trade-1' } });
  assert.equal(offer.status, 201, JSON.stringify(offer.data));
  assert.equal(await resourceOf(userA.token, 'componentes'),
    sellerResBefore - 20, 'recurso em escrow');
  const selfBuy = await api(
    `/api/regions25/trade/${offer.data.offer.id}/buy`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(selfBuy.status, 409);
  const bought = await api(
    `/api/regions25/trade/${offer.data.offer.id}/buy`,
    { method: 'POST', token: userB.token,
      body: { idempotencyKey: 'reg25-buy-1' } });
  assert.equal(bought.status, 200, JSON.stringify(bought.data));
  assert.equal(bought.data.offer.fee, 4000);
  assert.equal(await resourceOf(userB.token, 'componentes'),
    buyerResBefore + 20);
  assert.equal(await coinsOf(userB.token), buyerCoinsBefore - 200000);
  assert.equal(await coinsOf(userA.token),
    sellerCoinsBefore + 200000 - 4000);
  const replay = await api(
    `/api/regions25/trade/${offer.data.offer.id}/buy`,
    { method: 'POST', token: userB.token,
      body: { idempotencyKey: 'reg25-buy-1' } });
  assert.equal(replay.status, 200, 'replay idempotente da compra');
  assert.equal(await coinsOf(userB.token), buyerCoinsBefore - 200000);
});

test('F25 servidor: cancelar devolve escrow; cleanup sem prender', async () => {
  const created = await api('/api/regions25/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'corredor_transporte', regionId: 'origem',
        coins: 1000000, goalCoins: 10000000,
        idempotencyKey: 'reg25-proj-cancel' } });
  assert.equal(created.status, 201);
  const before = await coinsOf(userB.token);
  const cancelled = await api(
    `/api/regions25/projects/${created.data.project.id}/cancel`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(cancelled.data.project.status, 'cancelled');
  assert.equal(await coinsOf(userB.token), before + 900000);
  const overview = await api('/api/regions25/overview',
    { token: userA.token });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.me.declaredRegions, 2);
  assert.ok(Array.isArray(overview.data.tradeOffers));
});

test('F25 mundo vivo: tick mensal, tetos e validação', () => {
  const world = createWorldState(NOW);
  ensureRegions25State(world);
  tickWorldDays(world, 360);
  const view = regions25View(world);
  assert.equal(view.civilizations.length, 6);
  for (const civ of view.civilizations) {
    assert.ok(civ.regions <= 9 && civ.reserve <= 200000);
    assert.ok(civ.builtCount <= 16);
  }
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
  assert.equal(finiteTree(world.regions25), true);
});

test('F25 backup v21 inclui tabelas reg25 e restaura', async () => {
  for (const table of ['reg25_settings', 'reg25_profiles',
    'reg25_projects', 'reg25_contributions', 'reg25_trade_offers',
    'reg25_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb(':memory:');
  const restored = await restoreBackup(fresh, backup);
  assert.ok(restored.ok !== false, JSON.stringify(restored));
  const rows = await fresh.all('SELECT * FROM reg25_projects');
  assert.ok(rows.length >= 2);
  if (fresh.close) await fresh.close();
  server.close();
});
