// City Empire — testes da Fase 22 (megaconstruções cósmicas e escala
// astronômica): gating/tetos, etapas/materiais/mão de obra,
// colaborativo offline e no servidor (escrow/benefícios proporcionais/
// reembolso/simultaneidade), engenharia estelar eficiência/perdas,
// habitat população/serviços sem duplicar, redes gargalo, economia
// conservação/rentabilidade, legado, NPCs sem vantagem, determinismo,
// migração/save, offline 8h, backup v18, simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as pp from '../src/core/postplanetary.js';
import * as mg from '../src/core/megastructures.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensureMegastructuresState, tickMegastructures,
  megastructuresView, MEGA22_KINDS_SERVER }
  from '../server/megastructures.mjs';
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


function buildFast(s, kind, opts = {}) {
  const planned = mg.planMega22(s, kind, opts, NOW);
  assert.equal(planned.ok, true, JSON.stringify(planned));
  const project = planned.project;
  for (let i = 0; i < 40 && s.megastructures22.projects
    .some((p) => p.id === project.id); i++) {
    const current = s.megastructures22.projects
      .find((p) => p.id === project.id);
    if (current.status === 'planning' || current.status === 'awaiting') {
      const funded = mg.fundMega22Stage(s, project.id, NOW);
      assert.equal(funded.ok, true, JSON.stringify(funded));
    }
    mg.mega22StepDays(s, 120, NOW);
  }
  const built = s.megastructures22.built.find((b) => b.kind === kind);
  assert.ok(built, `${kind} concluída`);
  return built;
}

test('F22 catálogo, honestidade e regra de cancelamento', () => {
  assert.equal(mg.MEGA22_CATALOG.length, 8);
  const ids = mg.MEGA22_CATALOG.map((d) => d.id);
  for (const id of ['esfera_coleta_energetica', 'enxame_coletores',
    'habitat_gigantesco', 'anel_habitacional', 'rede_estacoes',
    'complexo_industrial_orbital', 'plataforma_pesquisa_cosmica',
    'centro_energetico_estelar']) assert.ok(ids.includes(id), id);
  assert.match(mg.MEGA22_HONESTY, /zero jogadores reais/i);
  assert.match(mg.MEGA22_HONESTY, /sem energia infinita/i);
  assert.match(mg.MEGA22_CANCEL_RULE, /90%/);
  assert.equal(Object.keys(mg.MEGA22_LINK_KINDS).length, 6);
  for (const def of mg.MEGA22_CATALOG) {
    assert.ok(def.cap >= 1 && def.stages >= 6 && def.labor > 0);
    assert.ok(def.coins > 0 && Object.keys(def.materials).length >= 2);
  }
});

test('F22 gating por estágio/classificação/ciência/energia e teto', () => {
  const fresh = createState(NOW);
  const blocked = mg.mega22Gate(fresh, 'enxame_coletores', NOW);
  assert.equal(blocked.ok, false);
  assert.ok(blocked.error.length > 10);
  const s = advancedState();
  assert.ok(pp.postPlanetaryStage(s, NOW).index >= 3,
    `estágio ${pp.postPlanetaryStage(s, NOW).index}`);
  assert.equal(mg.mega22Gate(s, 'enxame_coletores', NOW).ok, true,
    JSON.stringify(mg.mega22Gate(s, 'enxame_coletores', NOW).missing));
  assert.equal(mg.mega22Gate(s, 'habitat_gigantesco', NOW).ok, true,
    JSON.stringify(mg.mega22Gate(s, 'habitat_gigantesco', NOW).missing));
  const esfera = mg.mega22Gate(s, 'esfera_coleta_energetica', NOW);
  assert.equal(esfera.ok, false, 'esfera exige estágio 5');
  assert.ok(esfera.missing.some((m) => /estágio/.test(m)));
  // Teto rígido: preenche o cap do enxame e o gate fecha.
  const m = mg.ensureMega22(s, NOW);
  for (let i = 0; i < 3; i++) {
    m.built.push({ id: `cap-${i}`, kind: 'enxame_coletores',
      name: 'Enxame', location: 'origem', builtDay: 0,
      participants: [], admin: 'Você', serviceLevel: 1,
      maintenanceLevel: 1, priority: 5, pop: 0, satisfaction: 60,
      efficiency: 0.9, cumulativeRevenue: 0, cumulativeCosts: 0,
      lastNetDay: 0 });
  }
  const capped = mg.mega22Gate(s, 'enxame_coletores', NOW);
  assert.equal(capped.ok, false);
  assert.ok(capped.missing.some((x) => /teto/.test(x)));
});

test('F22 etapas: materiais/mão de obra/orçamento e conclusão', () => {
  const s = advancedState();
  const coinsBefore = s.coins;
  const matsBefore = s.cosmos.resources.construcao_espacial;
  const planned = mg.planMega22(s, 'enxame_coletores', {}, NOW);
  assert.equal(planned.ok, true, JSON.stringify(planned));
  assert.equal(planned.project.status, 'planning');
  assert.match(planned.cancelRule, /90%/);
  const workforce = mg.mega22Workforce(s, NOW);
  assert.ok(workforce.pool > 0 && workforce.factor <= 1);
  const funded = mg.fundMega22Stage(s, planned.project.id, NOW);
  assert.equal(funded.ok, true, JSON.stringify(funded));
  assert.ok(s.coins < coinsBefore, 'etapa cobra moedas');
  assert.ok(s.cosmos.resources.construcao_espacial < matsBefore,
    'etapa consome materiais cósmicos reais');
  assert.equal(mg.fundMega22Stage(s, planned.project.id, NOW).ok, false,
    'não financia etapa já em obra');
  mg.mega22StepDays(s, 60, NOW);
  const project = s.megastructures22.projects
    .find((p) => p.id === planned.project.id);
  assert.ok(project.stage >= 2 || project.status === 'awaiting',
    'etapa avança com o tempo/mão de obra');
  // Sem materiais, financiamento falha sem cobrar moedas.
  const s2 = advancedState();
  const p2 = mg.planMega22(s2, 'rede_estacoes', {}, NOW).project;
  s2.cosmos.resources.construcao_espacial = 0;
  const coins2 = s2.coins;
  assert.equal(mg.fundMega22Stage(s2, p2.id, NOW).ok, false);
  assert.equal(s2.coins, coins2);
});

test('F22 colaborativo offline: shares, escrow e benefícios', () => {
  const s = advancedState();
  const partners = mg.mega22Participants(s, NOW)
    .filter((x) => x.kind === 'colonia').slice(0, 2).map((x) => x.id);
  const simulated = mg.mega22Participants(s, NOW)
    .find((x) => x.kind === 'simulada');
  const built = buildFast(s, 'rede_estacoes',
    { participants: [...partners, simulated.id] });
  const shares = mg.mega22Panel(s, NOW).built
    .find((b) => b.id === built.id).shares;
  const total = shares.reduce((sum, x) => sum + x.sharePct, 0);
  assert.ok(Math.abs(total - 100) < 0.5, `shares somam ${total}`);
  assert.ok(shares.some((x) => x.kind === 'simulada'
    && x.sharePct > 0), 'simulada cofinanciou e tem share');
  assert.ok(s.megastructures22.legacy.length >= 1);
  assert.ok(s.megastructures22.prestige > 0);
  // Escrow: contribuir e cancelar devolve 90% do não gasto.
  const s2 = advancedState();
  const project = mg.planMega22(s2, 'enxame_coletores', {}, NOW).project;
  const coinsBefore = s2.coins;
  assert.equal(mg.contributeMega22(s2, project.id, 1000000, NOW).ok, true);
  assert.equal(s2.coins, coinsBefore - 1000000);
  const cancelled = mg.setMega22ProjectStatus(s2, project.id, 'cancel', NOW);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refundCoins, 900000);
  assert.equal(s2.coins, coinsBefore - 100000);
});

test('F22 suspender/retomar preserva progresso', () => {
  const s = advancedState();
  const project = mg.planMega22(s, 'enxame_coletores', {}, NOW).project;
  mg.fundMega22Stage(s, project.id, NOW);
  mg.mega22StepDays(s, 10, NOW);
  const progress = s.megastructures22.projects[0].progressDays;
  assert.ok(progress > 0);
  assert.equal(mg.setMega22ProjectStatus(s, project.id, 'suspend', NOW).ok,
    true);
  mg.mega22StepDays(s, 30, NOW);
  assert.equal(s.megastructures22.projects[0].progressDays, progress,
    'suspenso não avança');
  assert.equal(mg.setMega22ProjectStatus(s, project.id, 'resume', NOW).ok,
    true);
  mg.mega22StepDays(s, 10, NOW);
  assert.ok(s.megastructures22.projects[0].progressDays > progress
    || s.megastructures22.projects[0].stage > 1);
});

test('F22 engenharia estelar: eficiência/perdas/teto sem infinito', () => {
  const s = advancedState();
  const gridBefore = co.energyBalance(s, s.cosmos).production;
  buildFast(s, 'enxame_coletores');
  const stellar = mg.mega22StellarReport(s, NOW);
  assert.equal(stellar.grossProduction, 900);
  assert.ok(stellar.delivered > 0 && stellar.delivered < 900,
    'eficiência/perdas reduzem a entrega');
  assert.ok(stellar.soldPerDay <= mg.MEGA22_LIMITS.energySaleCapDay);
  assert.ok(co.energyBalance(s, s.cosmos).production > gridBefore,
    'produção entra na rede cósmica existente');
  mg.mega22StepDays(s, 90, NOW);
  assert.ok(s.coins >= 0 && Number.isFinite(s.coins));
  const after = mg.mega22StellarReport(s, NOW);
  assert.ok(after.saleRevenueDay
    <= mg.MEGA22_LIMITS.energySaleCapDay * mg.MEGA22_LIMITS.energyPrice);
});

test('F22 habitat gigantesco: população/serviços sem duplicar', () => {
  const s = advancedState();
  const cityPopBefore = s.population;
  const colonyPopBefore = s.space.colonies
    .reduce((sum, c) => sum + c.pop, 0);
  const built = buildFast(s, 'habitat_gigantesco');
  const popAtBuild = built.pop;
  assert.ok(popAtBuild > 0 && popAtBuild <= 120000);
  mg.mega22StepDays(s, 365, NOW);
  const after = s.megastructures22.built.find((b) => b.id === built.id);
  assert.ok(after.pop > popAtBuild, 'população do habitat cresce');
  assert.ok(after.pop <= 120000, 'respeita a capacidade');
  assert.equal(s.population, cityPopBefore,
    'população da cidade não é duplicada');
  assert.equal(s.space.colonies.reduce((sum, c) => sum + c.pop, 0),
    colonyPopBefore, 'colônias não são duplicadas');
  const view = mg.mega22Panel(s, NOW).built
    .find((b) => b.id === built.id).habitat;
  for (const key of ['moradia', 'alimentos', 'energia', 'agua',
    'saude', 'educacao', 'lazer', 'administracao']) {
    assert.ok(view.services[key] >= 0 && view.services[key] <= 100, key);
  }
  assert.equal(mg.setMega22Admin(s, built.id,
    { serviceLevel: 2 }, NOW).ok, true);
});

test('F22 redes cósmicas: distância/capacidade/gargalo/custo', () => {
  const s = advancedState();
  const built = buildFast(s, 'habitat_gigantesco',
    { location: 'origem' });
  // Sem rede e fora da origem haveria gargalo; com rede pequena, idem.
  built.location = 'distante:x';
  let report = mg.mega22NetworkReport(s, NOW);
  assert.ok(report.structures[0].bottleneck < 1, 'sem rede = gargalo');
  const coinsBefore = s.coins;
  const link = mg.createMega22Link(s,
    { from: built.id, to: 'origem', kind: 'energia', capacity: 50 }, NOW);
  assert.equal(link.ok, true, JSON.stringify(link));
  assert.ok(s.coins < coinsBefore && link.link.upkeepDay > 0);
  assert.ok(link.link.distance > 0);
  report = mg.mega22NetworkReport(s, NOW);
  assert.ok(report.structures[0].bottleneck < 1,
    'capacidade pequena mantém gargalo');
  const big = mg.createMega22Link(s,
    { from: built.id, to: 'origem', kind: 'logistica', capacity: 3000 },
    NOW);
  assert.equal(big.ok, true);
  report = mg.mega22NetworkReport(s, NOW);
  assert.equal(report.structures[0].bottleneck, 1,
    'capacidade suficiente resolve o gargalo');
  assert.equal(mg.createMega22Link(s,
    { from: built.id, to: 'origem', kind: 'logistica', capacity: 100 },
    NOW).ok, false, 'sem duplicar rede do mesmo tipo');
});

test('F22 economia: conservação, rentabilidade e legado', () => {
  const s = advancedState();
  const built = buildFast(s, 'complexo_industrial_orbital');
  const mineraisBefore = s.cosmos.resources.minerais_raros;
  const materiaisBefore = s.cosmos.resources.materiais_avancados;
  mg.mega22StepDays(s, 30, NOW);
  assert.ok(s.cosmos.resources.minerais_raros < mineraisBefore,
    'consome insumo real');
  assert.ok(s.cosmos.resources.materiais_avancados > materiaisBefore,
    'produz saída com conservação');
  const economy = mg.mega22EconomyReport(s, NOW);
  const row = economy.structures.find((x) => x.id === built.id);
  assert.ok(row.invested > 0 && row.cumulativeCosts > 0);
  assert.ok(Number.isFinite(row.paybackPct));
  const legacy = s.megastructures22.legacy[0];
  assert.ok(legacy.founders.length >= 1 && legacy.prestige > 0);
  assert.ok(legacy.funders[0].contributed > 0);
});

test('F22 NPCs simulados sob mesmas regras/tetos', () => {
  const s = advancedState();
  const npc = mg.npcMega22(s, NOW);
  assert.equal(npc.length, 6);
  assert.ok(npc.every((c) => c.simulated));
  mg.mega22StepDays(s, 3600, NOW);
  const after = mg.npcMega22(s, NOW);
  for (const civ of after) {
    assert.ok(civ.builtCount <= 16);
    const counts = {};
    for (const name of civ.built) counts[name] = (counts[name] || 0) + 1;
    for (const def of mg.MEGA22_CATALOG) {
      assert.ok((counts[def.name] || 0) <= def.cap,
        `${civ.name} respeita teto de ${def.id}`);
    }
  }
  // Servidor: mesmo catálogo/tetos no mundo vivo.
  const world = createWorldState({ seed: 'mega22-npc' });
  tickWorldDays(world, 3600);
  const view = megastructuresView(world);
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.civilizations.every((c) => c.simulated));
  assert.equal(validateWorldState(world).ok, true);
});

test('F22 determinismo, migração/save e offline 8h', () => {
  const a = advancedState(); const b = advancedState();
  buildFast(a, 'enxame_coletores');
  buildFast(b, 'enxame_coletores');
  mg.mega22StepDays(a, 365, NOW);
  mg.mega22StepDays(b, 365, NOW);
  assert.equal(JSON.stringify(a.megastructures22),
    JSON.stringify(b.megastructures22));
  const old = advancedState();
  delete old.megastructures22;
  const migrated = migrateState(JSON.parse(serializeState(old)), NOW);
  assert.ok(migrated.coins > 0);
  assert.equal(mg.ensureMega22(migrated, NOW).built.length, 0);
  assert.equal(finiteTree(mg.mega22Panel(migrated, NOW).report), true);
  const restored = deserializeState(serializeState(a), NOW).state;
  assert.equal(restored.megastructures22.built.length, 1);
  const s = advancedState();
  buildFast(s, 'enxame_coletores');
  const dayBefore = s.megastructures22.day;
  s.lastSeen = NOW; s.maxSeen = NOW; s.lastTick = NOW;
  const result = applyOffline(s, NOW + 72 * 3600 * 1000);
  assert.ok(s.megastructures22.day - dayBefore <= 1,
    'offline avança no máximo 1 dia da camada');
  assert.ok(result.worldSummary.some((line) => /megaconstru/i.test(line)));
});

test('F22 conquistas e métricas', () => {
  const s = advancedState();
  buildFast(s, 'enxame_coletores');
  assert.equal(getMetric(s, 'mega22Built', NOW), 1);
  assert.ok(getMetric(s, 'mega22Energy', NOW) > 0);
  assert.equal(ACHIEVEMENTS.filter(
    (x) => x.metric.startsWith('mega22')).length, 5);
});

test('F22 simulação longa sem NaN/negativo/ciclos e desempenho', () => {
  const s = advancedState();
  buildFast(s, 'enxame_coletores');
  buildFast(s, 'habitat_gigantesco');
  const started = Date.now();
  mg.mega22StepDays(s, 3650, NOW);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 8000, `3650 dias em ${elapsed}ms`);
  assert.equal(finiteTree(s.megastructures22), true);
  assert.ok(s.coins >= 0);
  for (const value of Object.values(s.cosmos.resources)) {
    assert.ok(value >= 0 && Number.isFinite(value));
  }
  for (const b of s.megastructures22.built) {
    assert.ok(b.pop >= 0 && b.satisfaction >= 0
      && b.satisfaction <= 100);
  }
  const panelStarted = Date.now();
  for (let i = 0; i < 20; i++) mg.mega22Panel(s, NOW);
  const panelMs = (Date.now() - panelStarted) / 20;
  assert.ok(panelMs < 50, `painel ${panelMs.toFixed(2)}ms/chamada`);
  const world = createWorldState({ seed: 'mega22-long' });
  tickWorldDays(world, 3600);
  assert.equal(finiteTree(world.megastructures22), true);
  assert.ok(world.megastructures22.history.length <= 200);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin22@exemplo.com', password: 'senha-admin-22' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 5000000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  ensureEmpire(s, now);
  s.postplanetary = { stageIndex: 3 };
  s.megastructures22 = { prestige: 18, counters: { completed: 1 } };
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

test('F22 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.20.0-beta');
  assert.equal(BETA_VERSION, '1.20.0-beta');
  assert.equal(SCHEMA_VERSION, 21);
  assert.equal(Object.keys(MEGA22_KINDS_SERVER).length, 8);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana22@exemplo.com');
  userB = await register('bia22@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.20.0-beta');
  assert.equal(health.data.schemaVersion, 21);
  const version = await api('/api/version');
  assert.equal(version.data.features.cosmicMegastructures, true);
  const report = await api('/api/megastructures/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.megastructures.civilizations.length, 6);
  assert.ok(report.data.megastructures.civilizations
    .every((c) => c.simulated));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  assert.match(report.data.megastructures.cancelRule, /90%/);
  const civId = report.data.megastructures.civilizations[0].id;
  const civ = await api(`/api/megastructures/civilizations/${civId}`);
  assert.equal(civ.status, 200);
  assert.equal((await api(
    '/api/megastructures/civilizations/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.megastructures);
  assert.equal((await api('/api/megastructures/overview')).status, 401);
  const summary = await api('/api/admin/megastructures/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/megastructures/summary',
    { token: userA.token })).status, 403);
});

test('F22 colaborativo servidor: escrow/idempotência/benefícios', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const body = { kind: 'enxame_coletores', coins: 300000,
    goalCoins: 1000000, idempotencyKey: 'mega22-project-1' };
  const created = await api('/api/megastructures/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.project.escrowCoins, 300000);
  assert.equal(await coinsOf(userA.token), beforeCoins - 300000);
  const replay = await api('/api/megastructures/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), beforeCoins - 300000);
  const conflict = await api('/api/megastructures/projects',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 400000 } });
  assert.equal(conflict.status, 409);
  let overview = await api('/api/megastructures/overview',
    { token: userA.token });
  assert.equal(overview.data.me.declaredStage, 3);
  assert.equal(overview.data.me.declaredBuilt, 1);
  assert.equal(overview.data.ranking.length, 0, 'sem opt-in, sem ranking');
  // Simultaneidade: duas contribuições concorrentes somam no escrow.
  const projectId = created.data.project.id;
  const [c1, c2] = await Promise.all([
    api(`/api/megastructures/projects/${projectId}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 400000, idempotencyKey: 'mega22-contrib-1' } }),
    api(`/api/megastructures/projects/${projectId}/contribute`,
      { method: 'POST', token: userA.token,
        body: { coins: 400000, idempotencyKey: 'mega22-contrib-2' } }),
  ]);
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  assert.equal(c2.status, 200, JSON.stringify(c2.data));
  overview = await api('/api/megastructures/overview',
    { token: userA.token });
  const project = overview.data.projects.find((p) => p.id === projectId);
  assert.equal(project.status, 'completed');
  assert.equal(project.escrowCoins, 1100000);
  const shareTotal = project.shares
    .reduce((sum, x) => sum + x.sharePct, 0);
  assert.ok(Math.abs(shareTotal - 100) < 0.5);
  // Prestígio proporcional: A contribuiu 700k, B 400k.
  const prestigeA = overview.data.me.prestige;
  const overviewB = await api('/api/megastructures/overview',
    { token: userB.token });
  assert.ok(prestigeA > overviewB.data.me.prestige,
    'benefício proporcional à contribuição');
  await api('/api/megastructures/privacy', { method: 'POST',
    token: userA.token, body: { rankingOptIn: true } });
  overview = await api('/api/megastructures/overview',
    { token: userB.token });
  assert.equal(overview.data.ranking.length, 1);
});

test('F22 suspender/retomar/cancelar com reembolso declarado', async () => {
  const created = await api('/api/megastructures/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'rede_estacoes', coins: 200000, goalCoins: 5000000,
        idempotencyKey: 'mega22-project-2' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  assert.equal((await api(
    `/api/megastructures/projects/${projectId}/suspend`,
    { method: 'POST', token: userA.token, body: {} })).status, 403,
    'só o dono administra');
  const suspended = await api(
    `/api/megastructures/projects/${projectId}/suspend`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.data.project.status, 'suspended');
  assert.equal((await api(
    `/api/megastructures/projects/${projectId}/contribute`,
    { method: 'POST', token: userA.token,
      body: { coins: 10000, idempotencyKey: 'mega22-contrib-x' } }))
    .status, 409, 'suspenso não recebe contribuição');
  const resumed = await api(
    `/api/megastructures/projects/${projectId}/resume`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(resumed.data.project.status, 'open');
  const coinsMid = await coinsOf(userB.token);
  const cancelled = await api(
    `/api/megastructures/projects/${projectId}/cancel`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(await coinsOf(userB.token),
    coinsMid + Math.floor(200000 * 0.9));
});

test('F22 cleanup devolve escrow próprio e de projetos alheios', async () => {
  const owned = await api('/api/megastructures/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'habitat_gigantesco', coins: 150000,
        goalCoins: 9000000, idempotencyKey: 'mega22-project-3' } });
  assert.equal(owned.status, 201);
  const others = await api('/api/megastructures/projects',
    { method: 'POST', token: userA.token,
      body: { kind: 'anel_habitacional', coins: 100000,
        goalCoins: 9000000, idempotencyKey: 'mega22-project-4' } });
  assert.equal(others.status, 201);
  const contrib = await api(
    `/api/megastructures/projects/${others.data.project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 100000, idempotencyKey: 'mega22-contrib-3' } });
  assert.equal(contrib.status, 200);
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const ownedRow = await app.db.get(
    'SELECT status FROM mega22_projects WHERE id = ?',
    [owned.data.project.id]);
  assert.equal(ownedRow.status, 'cancelled');
  const remaining = await app.db.get(
    `SELECT COALESCE(SUM(coins),0) AS total
     FROM mega22_contributions WHERE project_id = ?`,
    [others.data.project.id]);
  assert.equal(Number(remaining.total), 100000,
    'contribuição do excluído saiu do escrow alheio');
  const profiles = await app.db.get(
    'SELECT COUNT(*) AS n FROM mega22_profiles WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(profiles.n), 0);
});

test('F22 backup v18 inclui tabelas mega22_* e restaura', async () => {
  for (const table of ['mega22_settings', 'mega22_profiles',
    'mega22_projects', 'mega22_contributions', 'mega22_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 21);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  assert.equal((await restoreBackup(fresh, backup)).ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 20);
  server.close();
});
