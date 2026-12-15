// City Empire — testes da Fase 14 (megaconstruções cósmicas, engenharia
// planetária e civilizações interestelares): classificação por capacidades,
// megaprojetos em etapas/cancelamento, terraformação gradual/confirmação,
// energia produção/perdas/falta proporcional, expansão interestelar
// limitada/distância, cadeias/conservação, automação com limites,
// diplomacia, governança, sociedade, eventos, interface (painel),
// save/migração/recuperação, multiplayer autoritativo/idempotência,
// desempenho e simulação longa de décadas.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { COSMOS_PROJECT_KINDS, COSMOS_SYSTEMS_SERVER } from '../server/cosmos.mjs';
import { createState, placeBuilding, serializeState, deserializeState,
  applyOffline, accrue, claimAchievement, achievementProgress } from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';

const HOUR = 3600_000;
const DAY = 24 * HOUR;

function cosmosState({ era = 8, coins = 900_000_000, points = 30000 } = {}) {
  const now = Date.now();
  const s = createState(now);
  s.world.eraIndex = era;
  s.world.science.done.push('espaco_1', 'espaco_2');
  s.world.science.points = points;
  s.world.science.totalEarned = 50000;
  s.coins = coins;
  placeBuilding(s, 'centro_espacial', 1, 1, now - HOUR);
  placeBuilding(s, 'plataforma_satelites', 4, 1, now - HOUR);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.world.stocks.alimentos = 200000;
  s.world.stocks.espacial = 20000;
  s.stock = { raw: 200000, goods: 200000 };
  assert.equal(sp.foundSpaceAgency(s, {}, now).ok, true);
  s.space.tech.done.push('propulsao', 'habitats', 'energia_eficiente', 'reciclagem',
    'agricultura_controlada', 'automacao_espacial', 'robotica_espacial',
    'comunicacao_avancada', 'construcao_extraterrestre', 'ia_missoes');
  for (const dest of ['lua', 'marte', 'asteroides']) {
    s.space.explored[dest] = { missions: 3, knowledge: 90, firstAt: now };
    assert.equal(sp.foundColony(s, dest, {}, now).ok, true, dest);
  }
  for (const sat of ['comunicacao', 'cientifico', 'estacao', 'rede_interplanetaria']) {
    s.space.satellites[sat] = 6;
  }
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  s.space.counters.prestige = 200;
  s.managers = Array.from({ length: 8 }, (_, i) => ({ uid: `m${i}` }));
  co.ensureCosmos(s, now);
  return { s, now };
}
function stockMaterials(s, qty = 3000) {
  const c = co.ensureCosmos(s, s.lastTick);
  for (const r of co.COSMOS_RESOURCES) c.resources[r.id] = qty;
  return c;
}
function advancedState() {
  const { s, now } = cosmosState();
  stockMaterials(s, 5000);
  // Capacidades altas via ativos reais do estado (fontes, megas, ciência).
  const c = s.cosmos;
  c.energySources = { reator_eficiente: 10, coletores_solares: 10, fusao: 6,
    rede_orbital: 4, armazenamento: 8, distribuicao: 4, automacao_energetica: 4 };
  c.built = { elevador_espacial: 1, plataforma_energia_orbital: 1, anel_orbital: 1,
    estacao_gigante: 1 };
  c.counters.megaBuilt = 4;
  s.world.science.done.push(...Array.from({ length: 18 }, (_, i) => `proj_${i}`));
  return { s, now };
}

// ---------- cliente offline ----------
test('F14 gating: escala cósmica fechada no início e sem agência', () => {
  const now = Date.now();
  const s = createState(now);
  assert.equal(co.cosmosUnlocked(s, now).ok, false);
  assert.equal(co.startMegaproject(s, 'elevador_espacial', now).ok, false);
  assert.equal(co.buildEnergySource(s, 'coletores_solares', now).ok, false);
  assert.equal(co.exploreStarSystem(s, 'auriga', now).ok, false);
  const panel = co.cosmosPanel(s, now);
  assert.equal(panel.gate.ok, false);
  assert.equal(panel.classification.index, 0, 'começa planetária');
});

test('F14 classificação por capacidades reais com tetos por marcos', () => {
  const { s, now } = cosmosState();
  const cls = co.civilizationClassification(s, now);
  assert.equal(Object.keys(cls.capacities).length, 9);
  assert.ok(cls.score > 0 && cls.score <= 61, `teto sem colônia interestelar: ${cls.score}`);
  assert.ok(cls.caps.some((c) => /interestelar/.test(c)));
  assert.match(cls.formula, /capacidades/);
  const adv = advancedState();
  const clsAdv = co.civilizationClassification(adv.s, adv.now);
  assert.ok(clsAdv.index >= 2, `avançado ao menos multiplanetária: ${clsAdv.current.name} ${clsAdv.score}`);
  // Sem colônia alguma o teto cai, mesmo com recursos.
  const bare = cosmosState();
  bare.s.space.colonies = [];
  stockMaterials(bare.s, 9000);
  assert.ok(co.civilizationClassification(bare.s, bare.now).score <= 31);
});

test('F14 cadeias de recursos conservam estoque (sem duplicação/inflação)', () => {
  const { s, now } = cosmosState();
  const espacialBefore = s.world.stocks.espacial;
  assert.equal(co.convertCosmosResource(s, 'refino_raros', 10, now).ok, true);
  assert.equal(s.world.stocks.espacial, espacialBefore - 200);
  assert.equal(s.cosmos.resources.minerais_raros, 60);
  assert.equal(co.convertCosmosResource(s, 'ligas_avancadas', 5, now).ok, true);
  assert.equal(s.cosmos.resources.minerais_raros, 10);
  assert.equal(s.cosmos.resources.materiais_avancados, 40);
  assert.equal(co.convertCosmosResource(s, 'modulos_construcao', 5, now).ok, true);
  assert.equal(s.cosmos.resources.construcao_espacial, 30);
  assert.equal(co.convertCosmosResource(s, 'refino_raros', 100, now).ok, true);
  const coinsBefore = s.coins;
  const sale = co.sellCosmosResource(s, 'minerais_raros', 10, now);
  assert.equal(sale.ok, true);
  assert.equal(s.coins, coinsBefore + sale.revenue);
  assert.equal(co.convertCosmosResource(s, 'receita_x', 1, now).ok, false);
  s.world.stocks.espacial = 0;
  assert.equal(co.convertCosmosResource(s, 'refino_raros', 1, now).ok, false,
    'sem entrada não cria recurso');
  assert.equal(co.COSMOS_RESOURCES.length, 7);
  for (const r of co.COSMOS_RESOURCES) assert.ok(r.use && r.origin && r.price > 0);
});

test('F14 megaprojeto em etapas: financiar, suspender, cancelar com regra', () => {
  const { s, now } = advancedState();
  const started = co.startMegaproject(s, 'cidade_orbital', now);
  assert.equal(started.ok, true, JSON.stringify(started));
  const project = started.project;
  assert.equal(project.status, 'active');
  assert.equal(co.fundMegaprojectStage(s, project.id, now).ok, false,
    'etapa já financiada');
  co.cosmosStepHours(s, 24 * 30, now + 30 * DAY);
  const after = s.cosmos.megaprojects.find((p) => p.id === project.id);
  assert.ok(after.stage >= 2 || after.status === 'awaiting',
    `avançou de etapa: ${JSON.stringify(after)}`);
  if (after.status === 'awaiting') {
    assert.equal(co.fundMegaprojectStage(s, project.id, now).ok, true);
  }
  assert.equal(co.setMegaprojectStatus(s, project.id, 'suspend', now).ok, true);
  const progress = s.cosmos.megaprojects[0].progressHours;
  co.cosmosStepHours(s, 24 * 10, now + 40 * DAY);
  assert.equal(s.cosmos.megaprojects[0].progressHours, progress,
    'suspenso não avança nem perde progresso');
  assert.equal(co.setMegaprojectStatus(s, project.id, 'resume', now).ok, true);
  assert.equal(co.reorderMegaproject(s, project.id, 9, now).project.priority, 9);
  const materialsBefore = s.cosmos.resources.construcao_espacial;
  const cancelled = co.setMegaprojectStatus(s, project.id, 'cancel', now);
  assert.equal(cancelled.ok, true);
  assert.match(cancelled.note, /moedas gastas não voltam/);
  assert.ok(s.cosmos.resources.construcao_espacial >= materialsBefore,
    'materiais não construídos retornam');
  assert.equal(s.cosmos.megaprojects.length, 0);
});

test('F14 megaconstrução conclui, beneficia e registra legado/conquista', () => {
  const { s, now } = advancedState();
  const started = co.startMegaproject(s, 'elevador_espacial', now);
  assert.equal(started.ok, true, JSON.stringify(started));
  let guard = 0;
  while (s.cosmos.megaprojects.length && guard++ < 40) {
    const p = s.cosmos.megaprojects[0];
    if (p.status === 'awaiting') {
      assert.equal(co.fundMegaprojectStage(s, p.id, now).ok, true);
    }
    co.cosmosStepHours(s, 24 * 20, now + guard * 20 * DAY);
  }
  assert.ok((s.cosmos.built.elevador_espacial || 0) >= 2, 'concluiu sobre o já existente');
  assert.ok(s.cosmos.counters.megaBuilt >= 5);
  assert.ok(s.world.history.some((h) => /Megaconstrução concluída/.test(h.title)));
  const progress = achievementProgress(s,
    { metric: 'cosmosMega', target: 1 }, now);
  assert.equal(progress.done, true);
  assert.equal(co.MEGASTRUCTURES.length, 9);
});

test('F14 energia: produção/perdas/armazenamento e falta proporcional', () => {
  const { s, now } = cosmosState();
  stockMaterials(s, 1000);
  const before = co.energyBalance(s);
  assert.equal(co.buildEnergySource(s, 'coletores_solares', now).ok, true);
  assert.equal(co.buildEnergySource(s, 'armazenamento', now).ok, true);
  const after = co.energyBalance(s);
  assert.ok(after.production > before.production);
  assert.ok(after.storageCap > before.storageCap);
  assert.ok(after.losses > 0 && after.lossRate <= 0.12);
  // Demanda absurda via muitas megaconstruções: fator cai mas nunca < 0,4.
  s.cosmos.built = { pesquisa_colossal: 20, complexo_industrial_espacial: 20 };
  s.cosmos.energy.stored = 0;
  co.cosmosStepHours(s, 24, now + DAY);
  assert.ok(s.cosmos.energy.shortageFactor >= 0.4);
  assert.ok(s.cosmos.energy.shortageFactor < 1, 'falta registrada');
  assert.ok(s.coins >= 0, 'manutenção nunca deixa tesouro negativo');
});

test('F14 engenharia planetária gradual, confirmação e reversão parcial', () => {
  const { s, now } = advancedState();
  const noConfirm = co.startTerraform(s, 'controle_climatico', 'marte', {}, now);
  assert.equal(noConfirm.ok, false);
  assert.equal(noConfirm.needsConfirmation, true, 'irreversível exige confirmação explícita');
  const started = co.startTerraform(s, 'recuperacao_ambiental', 'lua', {}, now);
  assert.equal(started.ok, true, JSON.stringify(started));
  co.cosmosStepHours(s, 24 * 30, now + 30 * DAY);
  const project = s.cosmos.terraform[0];
  assert.ok(project.progress > 0 && project.progress < 100,
    `gradual, não instantâneo: ${project.progress}%`);
  const reversed = co.setTerraformStatus(s, project.id, 'reverse', now);
  assert.equal(reversed.ok, true);
  assert.ok(s.cosmos.terraform[0].progress < project.progress + 25);
  const irreversible = co.startTerraform(s, 'areas_habitaveis', 'marte',
    { confirm: true }, now);
  assert.equal(irreversible.ok, true, JSON.stringify(irreversible));
  assert.equal(co.setTerraformStatus(s, irreversible.project.id, 'reverse', now).ok,
    false, 'irreversível confirmado não reverte');
  co.cosmosStepHours(s, 24 * 400, now + 400 * DAY);
  assert.ok(s.cosmos.counters.terraformed >= 1);
  assert.ok((s.cosmos.habitability.lua || 0) > 0
    || (s.cosmos.habitability.marte || 0) > 0);
});

test('F14 expansão interestelar limitada, distância e rotas', () => {
  const { s, now } = advancedState();
  const explore = co.exploreStarSystem(s, 'auriga', now);
  assert.equal(explore.ok, true, JSON.stringify(explore));
  assert.ok(explore.days > 30, 'distância vira tempo');
  assert.equal(co.foundDistantColony(s, 'auriga', {}, now).ok, false,
    'não coloniza antes de explorar');
  co.cosmosStepHours(s, 24 * 200, now + 200 * DAY);
  assert.equal(s.cosmos.systems.auriga.explored, true);
  const colony = co.foundDistantColony(s, 'auriga', { name: 'Nova Auriga' }, now);
  assert.equal(colony.ok, true, JSON.stringify(colony));
  const route = co.createInterstellarRoute(s, colony.colony.id, 30, now);
  assert.equal(route.ok, true);
  assert.equal(route.distance, 18);
  co.cosmosStepHours(s, 24 * 60, now + 260 * DAY);
  assert.ok(s.cosmos.interstellarRoutes[0].totalMoved > 0, 'rota move carga');
  assert.ok(s.cosmos.distantColonies[0].pop > 0);
  assert.equal(co.foundDistantColony(s, 'auriga', {}, now).ok, false,
    'uma colônia por sistema');
  assert.ok(co.STAR_SYSTEMS.length <= co.COSMOS_LIMITS.systems);
});

test('F14 automação cósmica com limites, histórico e sem gemas', () => {
  const { s, now } = advancedState();
  const gemsBefore = s.gems;
  assert.equal(co.setCosmosAutomation(s, { enabled: true,
    maxDailySpend: 10_000_000, reserveCoins: 0,
    domains: { producao: true } }, now).ok, true);
  const started = co.startMegaproject(s, 'estacao_gigante', now);
  assert.equal(started.ok, true);
  // Avança até aguardar etapa; automação financia dentro do teto.
  let guard = 0;
  while (s.cosmos.megaprojects.length
      && s.cosmos.megaprojects[0].status === 'active' && guard++ < 20) {
    co.cosmosStepHours(s, 24 * 15, now + guard * 15 * DAY);
  }
  if (s.cosmos.megaprojects.length) {
    co.cosmosStepHours(s, 24, now + 400 * DAY);
    assert.ok(s.cosmos.automation.history.length >= 1,
      'automação registrou ação');
  }
  assert.equal(s.gems, gemsBefore, 'automação nunca gasta gemas');
  assert.ok(s.cosmos.automation.spentToday <= s.cosmos.automation.maxDailySpend);
  assert.ok(Array.isArray(s.cosmos.automation.bottlenecks));
});

test('F14 governança, sociedade, diplomacia e descobertas', () => {
  const { s, now } = advancedState();
  const gov = co.setCosmosGovernance(s, { model: 'confederado', taxRate: 20,
    regionalBudget: { terra: 20, colonias: 30, interestelar: 50 },
    legislation: { mineracao: 'preservacao', ambiente: 'protecao', comercio: 'aberto' } }, now);
  assert.equal(gov.ok, true);
  const sum = Object.values(gov.governance.regionalBudget).reduce((a, v) => a + v, 0);
  assert.ok(Math.abs(sum - 100) < 1, 'orçamento regional normalizado');
  assert.equal(co.setCosmosGovernance(s, { model: 'x' }, now).ok, false);
  const society = co.cosmosSociety(s, now);
  assert.ok(society.population > 0 && society.adminCapacity > 0);
  assert.ok(society.stability >= 0 && society.stability <= 100);
  const agreement = co.proposeCosmosAgreement(s,
    'Tecnocracia de Nova Técnica (simulada)', 'alianca_interestelar', now);
  assert.equal(agreement.ok, true);
  assert.equal(agreement.agreement.simulated, true, 'parceira rotulada simulada');
  const pointsBefore = s.world.science.points;
  assert.equal(co.startCosmosDiscovery(s, 'astronomia_profunda', now).ok, true);
  assert.ok(s.world.science.points < pointsBefore, 'mesmo pool de ciência');
  co.cosmosStepHours(s, 24 * 120, now + 120 * DAY);
  assert.ok(s.cosmos.discoveries.done.includes('astronomia_profunda'));
  assert.equal(co.COSMOS_DISCOVERIES.length, 9);
});

test('F14 eventos cósmicos espaçados com alternativas', () => {
  const { s, now } = advancedState();
  s.cosmos.events.pending = { id: 'descoberta_astronomica', at: now };
  const pointsBefore = s.world.science.points;
  const resolved = co.resolveCosmosEvent(s, 'estudar', now);
  assert.equal(resolved.ok, true);
  assert.ok(s.world.science.points > pointsBefore);
  assert.equal(s.cosmos.events.pending, null);
  assert.equal(co.resolveCosmosEvent(s, 'estudar', now).ok, false);
  assert.equal(co.COSMOS_EVENTS.length, 8);
});

test('F14 painel cósmico completo p/ interface vertical', () => {
  const { s, now } = advancedState();
  const panel = co.cosmosPanel(s, now);
  assert.equal(panel.gate.ok, true);
  assert.equal(panel.systems.length, 13); // 5 da F14 + 8 regiões da F20
  assert.equal(panel.megastructures.length, 9);
  assert.equal(panel.resources.length, 7);
  assert.ok(panel.classification.capacities.energia >= 0);
  assert.ok(panel.energy.production > 0);
  assert.ok(panel.society.adminCapacity > 0);
  assert.ok(panel.tips.length >= 1);
});

test('F14 save/migração/recuperação e offline no teto', () => {
  const { s, now } = advancedState();
  co.startMegaproject(s, 'elevador_espacial', now);
  const saved = serializeState(s, now);
  const { state: loaded, recovered } = deserializeState(saved, now);
  assert.equal(recovered, false);
  assert.ok(loaded.cosmos.megaprojects.length >= 1, 'megaprojeto persiste');
  assert.ok(loaded.cosmos.resources.minerais_raros > 0);
  // Save antigo sem cosmos ganha padrões sem perder nada.
  const raw = JSON.parse(saved);
  delete raw.cosmos;
  const legacy = deserializeState(JSON.stringify(raw), now);
  assert.equal(legacy.recovered, false);
  assert.ok(legacy.state.cosmos && legacy.state.cosmos.energy);
  // Save adulterado é normalizado com tetos.
  const tampered = JSON.parse(saved);
  tampered.cosmos.resources.minerais_raros = 1e12;
  tampered.cosmos.distantColonies = Array.from({ length: 50 },
    () => ({ systemId: 'auriga', pop: 1e9 }));
  const clean = deserializeState(JSON.stringify(tampered), now);
  assert.ok(clean.state.cosmos.resources.minerais_raros <= 1e7);
  assert.ok(clean.state.cosmos.distantColonies.length <= co.COSMOS_LIMITS.distantColonies);
  // Offline longo respeita o teto do jogo (não simula décadas de uma vez).
  const offlineState = advancedState().s;
  offlineState.lastSeen = now - 30 * DAY;
  offlineState.maxSeen = now - 30 * DAY;
  const result = applyOffline(offlineState, now);
  assert.ok(result.effectiveMs <= 8 * HOUR + 60000,
    `teto offline: ${result.effectiveMs}ms`);
});

test('F14 desempenho e simulação longa de décadas sem ciclos impossíveis', () => {
  const { s, now } = advancedState();
  co.exploreStarSystem(s, 'auriga', now);
  co.cosmosStepHours(s, 24 * 200, now + 200 * DAY);
  co.foundDistantColony(s, 'auriga', {}, now);
  co.createInterstellarRoute(s, s.cosmos.distantColonies[0].id, 40, now);
  co.startTerraform(s, 'recuperacao_ambiental', 'lua', {}, now);
  const started = Date.now();
  co.cosmosStepHours(s, 24 * 365 * 30, now + 30 * 365 * DAY);
  const elapsed = Date.now() - started;
  console.log(`simulação cósmica de 30 anos: ${elapsed}ms`);
  assert.ok(elapsed < 5000, `lento demais: ${elapsed}ms`);
  assert.ok(Number.isFinite(s.coins) && s.coins >= 0);
  for (const v of Object.values(s.cosmos.resources)) {
    assert.ok(Number.isFinite(v) && v >= 0, 'estoque válido');
  }
  assert.ok(s.cosmos.energy.stored >= 0);
  assert.ok(s.cosmos.distantColonies[0].pop >= 0);
  const panelStart = Date.now();
  co.cosmosPanel(s, now);
  console.log(`painel cósmico: ${Date.now() - panelStart}ms`);
});

// ---------- servidor / multiplayer ----------
let app; let server; let base; let adminToken;
let A; let B; let C;
const ADMIN = { email: 'admin@exemplo.com', password: 'senha-admin-123' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave({ coins = 500000 } = {}) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - HOUR);
  placeBuilding(s, 'residencia', 1, 1, now - HOUR);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10; s.stock = { raw: 2000, goods: 1000 };
  return JSON.parse(serializeState(s, now));
}
async function register(email, save = makeSave()) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  if (save) {
    const sync = await api('/api/sync', { method: 'POST', token: reg.data.token,
      body: { save, baseRevision: 0, idempotencyKey: `sync-${email}` } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
  }
  return reg.data;
}
async function coinsOf(token) {
  const pull = await api('/api/sync', { token });
  return pull.data.save.coins;
}
async function overview(token) {
  const ov = await api('/api/cosmos/overview', { token });
  assert.equal(ov.status, 200, JSON.stringify(ov.data));
  return ov.data;
}
before(async () => {
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login', { method: 'POST', body: ADMIN })).data.token;
  A = await register('ana@exemplo.com');
  B = await register('bruno@exemplo.com');
  C = await register('carla@exemplo.com', null);
});
after(async () => { server.close(); await app.db.close(); });

test('F14 servidor: versão 1.17.0-beta, schema v18, feature e mapa público', async () => {
  assert.equal(BETA_VERSION, '1.24.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.24.0-beta');
  assert.equal(version.data.features.cosmicCooperation, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 25);
  const map = await api('/api/cosmos/map');
  assert.equal(map.status, 200, JSON.stringify(map.data));
  assert.equal(map.data.systems.length, COSMOS_SYSTEMS_SERVER.length);
  assert.ok(map.data.systems.every((s) => s.fictional === true),
    'sistemas fictícios rotulados');
  assert.equal((await api('/api/cosmos/overview')).status, 401);
  const ov = await overview(A.token);
  assert.ok(ov.me.hasSyncedCity);
  assert.ok(ov.civilizations.every((c) => c.simulated === true));
  assert.ok(ov.planned.length >= 1, 'pendências declaradas');
});

test('F14 multiplayer: megaprojeto coletivo com escrow/idempotência/prestígio', async () => {
  const created = await api('/api/cosmos/projects', { method: 'POST', token: A.token,
    body: { kind: 'anel_orbital_compartilhado', system: 'origem',
      title: 'Anel Orbital Aurora', goalCoins: 30000, durationDays: 60,
      idempotencyKey: 'f14-create-a' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const coinsA = await coinsOf(A.token);
  const contrib = await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 20000, idempotencyKey: 'f14-contrib-a' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(await coinsOf(A.token), coinsA - 20000);
  const replay = await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 20000, idempotencyKey: 'f14-contrib-a' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), coinsA - 20000, 'replay não debita de novo');
  const conflict = await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 999, idempotencyKey: 'f14-contrib-a' } });
  assert.equal(conflict.status, 409);
  const noCity = await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: C.token, body: { coins: 100 } });
  assert.equal(noCity.status, 409, 'sem cidade sincronizada não contribui');
  const coinsB = await coinsOf(B.token);
  const done = await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: B.token,
      body: { coins: 10000, idempotencyKey: 'f14-contrib-b' } });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.completed, true);
  assert.equal(await coinsOf(B.token), coinsB - 10000);
  const ovA = await overview(A.token);
  assert.ok(ovA.me.prestige > 0, 'prestígio cósmico por fatia');
  assert.equal(ovA.projects.find((p) => p.id === projectId).status, 'completed');
  assert.ok(Object.keys(COSMOS_PROJECT_KINDS).length >= 5);
});

test('F14 multiplayer: acordos, organização supraplanetária e voto', async () => {
  const ov = await overview(A.token);
  const civ = ov.civilizations[0];
  const civAgreement = await api('/api/cosmos/agreements',
    { method: 'POST', token: A.token,
      body: { kind: 'alianca_interestelar', system: 'auriga',
        counterpartyType: 'civ', counterpartyId: civ.id } });
  assert.equal(civAgreement.status, 201, JSON.stringify(civAgreement.data));
  assert.equal(civAgreement.data.agreement.status, 'active');
  const proposal = await api('/api/cosmos/agreements',
    { method: 'POST', token: A.token,
      body: { kind: 'tratado_economico', system: 'origem',
        counterpartyType: 'player', counterpartyId: B.user.id } });
  assert.equal(proposal.status, 201);
  const agreementId = proposal.data.agreement.id;
  assert.equal(proposal.data.agreement.status, 'pending');
  const coinsB = await coinsOf(B.token);
  const accepted = await api(`/api/cosmos/agreements/${agreementId}/accept`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(accepted.status, 200);
  assert.equal(await coinsOf(B.token), coinsB, 'acordo não transfere recursos');
  const resolution = await api('/api/cosmos/resolutions',
    { method: 'POST', token: A.token,
      body: { title: 'Proteger rotas interestelares', kind: 'comercio',
        durationDays: 14 } });
  assert.equal(resolution.status, 201, JSON.stringify(resolution.data));
  const resolutionId = resolution.data.resolution.id;
  const vote = await api(`/api/cosmos/resolutions/${resolutionId}/vote`,
    { method: 'POST', token: B.token, body: { support: true } });
  assert.equal(vote.status, 200, JSON.stringify(vote.data));
  const closed = await api(`/api/cosmos/resolutions/${resolutionId}/close`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(closed.status, 200, JSON.stringify(closed.data));
  assert.equal(await coinsOf(B.token), coinsB,
    'resolução nunca transfere recursos');
});

test('F14 servidor: cancelamento devolve escrow, admin, backup v11, exclusão', async () => {
  const created = await api('/api/cosmos/projects', { method: 'POST', token: A.token,
    body: { kind: 'terraformacao_conjunta', system: 'auriga',
      title: 'Terraformação conjunta', goalCoins: 100000, durationDays: 60 } });
  const projectId = created.data.project.id;
  const coinsB = await coinsOf(B.token);
  await api(`/api/cosmos/projects/${projectId}/contribute`,
    { method: 'POST', token: B.token, body: { coins: 7000 } });
  assert.equal(await coinsOf(B.token), coinsB - 7000);
  const forbidden = await api(`/api/cosmos/projects/${projectId}/cancel`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(forbidden.status, 403);
  const cancelled = await api(`/api/cosmos/projects/${projectId}/cancel`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(await coinsOf(B.token), coinsB, 'escrow devolvido integralmente');
  const adminOv = await api('/api/admin/cosmos/overview', { token: adminToken });
  assert.equal(adminOv.status, 200, JSON.stringify(adminOv.data));
  assert.equal((await api('/api/admin/cosmos/overview', { token: A.token })).status, 403);
  for (const table of ['cosmos_projects', 'cosmos_contributions',
    'cosmos_agreements', 'cosmos_resolutions', 'cosmos_votes',
    'cosmos_history', 'cosmos_profiles']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const migrations = await fresh.all('SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  await fresh.close();
  // Exclusão de conta devolve escrow aos contribuintes.
  const D = await register('diego@exemplo.com');
  const created2 = await api('/api/cosmos/projects', { method: 'POST', token: D.token,
    body: { kind: 'pesquisa_cosmica', system: 'origem',
      title: 'Pesquisa cósmica Aurora', goalCoins: 100000, durationDays: 60 } });
  const project2 = created2.data.project.id;
  const coinsA = await coinsOf(A.token);
  await api(`/api/cosmos/projects/${project2}/contribute`,
    { method: 'POST', token: A.token, body: { coins: 6000 } });
  assert.equal(await coinsOf(A.token), coinsA - 6000);
  const del = await api('/api/me', { method: 'DELETE', token: D.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  assert.equal(await coinsOf(A.token), coinsA,
    'contribuinte recebe escrow de volta na exclusão do dono');
});
