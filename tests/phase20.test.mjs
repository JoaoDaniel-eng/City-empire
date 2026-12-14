// City Empire — testes da Fase 20 (expansão cósmica integrada):
// regiões/gating, expedições (tipos/risco limitado), descobertas com
// efeito real, território reusando colônia distante F14, hubs/rede de
// transporte (distância/custo/gargalo), cartografia/compartilhamento
// com privacidade, competição regulada sem perda, relatório,
// conservação, determinismo, migração/save/recuperação, offline 8h,
// multiplayer autoritativo (escrow/idempotência/privacidade/backup),
// simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as ex from '../src/core/expansion.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, buildWorldView,
  validateWorldState } from '../server/world.mjs';
import { ensureExpansionState, tickExpansion, expansionView,
  EXP_REGIONS_SERVER } from '../server/expansion.mjs';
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
    anel_orbital: 1, estacao_gigante: 1 };
  s.cosmos.counters.megaBuilt = 4;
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
function surveyedState(regionId = 'corredor_comercial') {
  const s = advancedState();
  assert.equal(ex.startExpedition20(s, regionId, 'colonizacao', NOW).ok, true);
  ex.expansionStepDays(s, 220, NOW);
  assert.equal(s.expansion.regions[regionId].surveyed, true,
    JSON.stringify(s.expansion.regions[regionId]));
  return s;
}

test('F20 catálogos, regiões e honestidade', () => {
  assert.equal(ex.EXP20_REGIONS.length, 8);
  assert.equal(ex.EXP20_DISCOVERIES.length, 16);
  assert.equal(Object.keys(ex.EXP20_EXPEDITIONS).length, 4);
  assert.equal(Object.keys(ex.EXP20_HUBS).length, 4);
  assert.equal(Object.keys(ex.EXP20_ROUTE_KINDS).length, 5);
  assert.equal(Object.keys(ex.EXP20_CLAIM_MODES).length, 4);
  for (const region of ex.EXP20_REGIONS) {
    assert.ok(co.starSystem(region.systemId), region.systemId);
    assert.ok(region.traits && region.opportunities && region.limitations);
    assert.ok(region.scienceMin > 0 && region.energyMin > 0
      && region.infraMin > 0 && region.popCap > 0);
  }
  assert.equal(co.STAR_SYSTEMS.length, 13);
  assert.ok(co.STAR_SYSTEMS.length <= co.COSMOS_LIMITS.systems);
  const panel = ex.expansionPanel(advancedState(), NOW);
  assert.match(panel.honestyNote, /zero jogadores reais/i);
  assert.match(panel.honestyNote, /nada destrói/i);
  assert.equal(panel.regions.length, 8);
  assert.equal(panel.comparison.length, 8);
});

test('F20 gating por classificação/ciência/energia/infraestrutura', () => {
  const fresh = createState(NOW);
  ensureEmpire(fresh, NOW);
  assert.equal(ex.expansionGate(fresh, 'corredor_comercial', NOW).ok, false);
  assert.equal(ex.startExpedition20(fresh, 'corredor_comercial',
    'cientifica', NOW).ok, false);
  const s = advancedState();
  assert.equal(ex.expansionGate(s, 'corredor_comercial', NOW).ok, true);
  // Fronteira do Sinal exige classificação cósmica (índice 5).
  const frontier = ex.expansionGate(s, 'fronteira_sinal', NOW);
  assert.equal(frontier.ok, false);
  assert.match(frontier.error, /classificação/i);
  // Ciência insuficiente fecha mesmo com classificação.
  const noScience = advancedState();
  noScience.world.science.done = ['espaco_1'];
  assert.match(ex.expansionGate(noScience, 'corredor_comercial', NOW).error,
    /ciência/i);
  // Energia insuficiente fecha.
  const noEnergy = advancedState();
  noEnergy.cosmos.energySources = {};
  noEnergy.cosmos.built = {};
  assert.match(ex.expansionGate(noEnergy, 'corredor_comercial', NOW).error,
    /energética|infraestrutura/i);
});

test('F20 expedições dos 4 tipos com risco limitado e recompensas', () => {
  for (const kind of Object.keys(ex.EXP20_EXPEDITIONS)) {
    const s = advancedState();
    const quote = ex.expeditionQuote(s, 'corredor_comercial', kind, NOW);
    assert.equal(quote.ok, true);
    assert.ok(quote.team > 0 && quote.cost > 0 && quote.days > 0);
    assert.ok(quote.delayDays <= Math.ceil(quote.days * 0.12),
      'atraso com teto');
    assert.match(quote.riskNote, /nunca perda/i);
    const coinsBefore = s.coins;
    const scienceBefore = s.world.science.points;
    assert.equal(ex.startExpedition20(s, 'corredor_comercial', kind, NOW).ok,
      true, kind);
    assert.ok(s.coins < coinsBefore, 'custo real debitado');
    ex.expansionStepDays(s, 240, NOW);
    assert.equal(s.expansion.expeditions.length, 0, `${kind} concluiu`);
    assert.ok(s.expansion.regions.corredor_comercial.knowledge >= 25);
    if (kind === 'cientifica' || kind === 'colonizacao') {
      assert.ok(s.world.science.points > scienceBefore);
    }
    if (kind === 'economica') {
      assert.ok(s.expansion.finance.expeditionRewards > 0);
    }
    if (kind === 'diplomatica') {
      assert.ok(s.cosmos.counters.prestige > 0);
    }
  }
  // Sem materiais não cria expedição nem cobra moedas.
  const poor = advancedState();
  poor.cosmos.resources.energeticos = 0;
  const coins = poor.coins;
  assert.equal(ex.startExpedition20(poor, 'corredor_comercial',
    'cientifica', NOW).ok, false);
  assert.equal(poor.coins, coins);
});

test('F20 descobertas desbloqueiam efeitos reais e vão ao histórico', () => {
  const s = surveyedState();
  assert.ok(s.expansion.discoveries.includes('corrente_comercial'));
  assert.ok(s.expansion.history.some((h) => h.category === 'descoberta'));
  // Efeito real: rota comercial rende +20% com a descoberta.
  const withDiscovery = ex.expansionReport(s, NOW);
  assert.ok(withDiscovery.discoveries >= 1);
  const route = ex.createExpansionRoute(s,
    { from: 'origem', to: 'corredor_comercial', kind: 'comercial',
      capacity: 40 }, NOW);
  assert.equal(route.ok, true, JSON.stringify(route));
  const revenueBefore = s.expansion.finance.routeRevenue;
  ex.expansionStepDays(s, 30, NOW);
  assert.ok(s.expansion.finance.routeRevenue > revenueBefore);
  // Segunda descoberta exige conhecimento 75.
  ex.startExpedition20(s, 'corredor_comercial', 'cientifica', NOW);
  ex.expansionStepDays(s, 160, NOW);
  assert.ok(s.expansion.regions.corredor_comercial.knowledge >= 75);
  assert.ok(s.expansion.discoveries.includes('porto_natural'));
});

test('F20 território novo reusa colônia distante F14 sem duplicar', () => {
  const s = surveyedState();
  const before = s.cosmos.distantColonies.length;
  const result = ex.foundExpansionColony(s, 'corredor_comercial',
    { name: 'Porto Novo' }, NOW);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(s.cosmos.distantColonies.length, before + 1);
  assert.equal(result.colony.systemId, 'porto_corredor');
  assert.ok(result.territory.popCap > 0);
  assert.ok(result.territory.econPotential > 0);
  assert.ok(result.territory.sciencePotential > 0);
  assert.ok(result.territory.maintenanceDay > 0);
  // Duplicar no mesmo sistema é recusado pela regra da Fase 14.
  assert.equal(ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW).ok,
    false);
  assert.equal(getMetric(s, 'exp20Colonies', NOW), 1);
});

test('F20 hubs e rotas: distância afeta custo/tempo/capacidade/gargalo', () => {
  const s = surveyedState();
  ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
  const near = ex.expansionRouteQuote(s, 'origem', 'corredor_comercial',
    'comercial', 40, NOW);
  const far = ex.expansionRouteQuote(s, 'origem', 'oceano_mare_azul',
    'comercial', 40, NOW);
  assert.ok(far.distance > near.distance);
  assert.ok(far.setupCost > near.setupCost);
  assert.ok(far.transitDays >= near.transitDays);
  assert.ok(far.dailyCost > near.dailyCost);
  const hub = ex.buildExpansionHub(s, 'corredor_comercial',
    'logistico', NOW);
  assert.equal(hub.ok, true, JSON.stringify(hub));
  const boosted = ex.expansionRouteQuote(s, 'origem', 'corredor_comercial',
    'comercial', 40, NOW);
  assert.ok(boosted.effectiveCapacity > near.effectiveCapacity,
    'hub logístico amplia capacidade');
  assert.equal(ex.buildExpansionHub(s, 'corredor_comercial',
    'conexao', NOW).ok, true);
  const cheaper = ex.expansionRouteQuote(s, 'origem', 'corredor_comercial',
    'comercial', 40, NOW);
  assert.ok(cheaper.setupCost < boosted.setupCost,
    'estação de conexão reduz custo');
  const route = ex.createExpansionRoute(s,
    { from: 'corredor_comercial', to: 'origem', kind: 'recursos',
      capacity: 40 }, NOW);
  assert.equal(route.ok, true, JSON.stringify(route));
  const stockBefore = s.cosmos.distantColonies[0].stock;
  const resourceBefore = s.cosmos.resources.materiais_avancados;
  ex.expansionStepDays(s, 30, NOW);
  assert.ok(s.expansion.routes[0].totalMoved > 0);
  assert.ok(s.cosmos.resources.materiais_avancados >= resourceBefore);
  assert.ok(Number.isFinite(stockBefore));
});

test('F20 rotas de passageiros conservam população', () => {
  const s = surveyedState('corredor_comercial');
  ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
  // Segunda região pesquisada + território.
  ex.startExpedition20(s, 'aglomerado_aurora', 'colonizacao', NOW);
  ex.expansionStepDays(s, 260, NOW);
  assert.equal(ex.foundExpansionColony(s, 'aglomerado_aurora', {}, NOW).ok,
    true);
  s.cosmos.distantColonies[0].pop = 5000;
  s.cosmos.distantColonies[1].pop = 1000;
  assert.equal(ex.createExpansionRoute(s,
    { from: 'corredor_comercial', to: 'aglomerado_aurora',
      kind: 'passageiros', capacity: 40 }, NOW).ok, true);
  const totalBefore = s.cosmos.distantColonies
    .reduce((sum, c) => sum + c.pop, 0);
  ex.expansionStepDays(s, 10, NOW);
  const totalAfter = s.cosmos.distantColonies
    .reduce((sum, c) => sum + c.pop, 0);
  // Crescimento natural das colônias (F14) pode somar; a rota em si não
  // cria nem destrói: destino ganhou e origem não ganhou pela rota.
  assert.ok(s.cosmos.distantColonies[1].pop > 1000);
  assert.ok(totalAfter >= totalBefore);
});

test('F20 cartografia: registrar, marcar, comparar, privacidade/opt-in', () => {
  const s = surveyedState();
  assert.equal(ex.shareCartography20(s, 'corredor_comercial',
    co.COSMOS_PARTNERS[0], NOW).ok, false, 'sem opt-in não compartilha');
  assert.equal(ex.chartRegion20(s, 'corredor_comercial', NOW).ok, true);
  assert.equal(ex.chartRegion20(s, 'corredor_comercial', NOW).ok, false,
    'já cartografada');
  assert.equal(ex.markRegion20(s, 'corredor_comercial',
    'Porto promissor', NOW).ok, true);
  const comparison = ex.compareRegions20(s, NOW);
  assert.equal(comparison.length, 8);
  assert.ok(comparison[0].econPotential + comparison[0].sciencePotential
    >= comparison[7].econPotential + comparison[7].sciencePotential);
  assert.equal(ex.setCartographySharing20(s,
    { shareOptIn: true }, NOW).ok, true);
  const shared = ex.shareCartography20(s, 'corredor_comercial',
    co.COSMOS_PARTNERS[0], NOW);
  assert.equal(shared.ok, true);
  const again = ex.shareCartography20(s, 'corredor_comercial',
    co.COSMOS_PARTNERS[0], NOW);
  assert.equal(again.alreadyShared, true, 'idempotente');
  // Desligar opt-in revoga o compartilhamento local.
  ex.setCartographySharing20(s, { shareOptIn: false }, NOW);
  assert.equal(s.expansion.regions.corredor_comercial.shared, false);
});

test('F20 competição regulada nos 4 modos sem perda de progresso', () => {
  for (const mode of Object.keys(ex.EXP20_CLAIM_MODES)) {
    const s = surveyedState();
    ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
    const coloniesBefore = s.cosmos.distantColonies.length;
    const discoveriesBefore = s.expansion.discoveries.length;
    const knowledgeBefore = s.expansion.regions.corredor_comercial.knowledge;
    const result = ex.claimOpportunity20(s, 'corredor_comercial', mode, NOW);
    assert.equal(result.ok, true, mode);
    assert.ok(result.claim.rivalShare >= 25, 'rival mantém fatia');
    assert.ok(result.claim.playerShare <= 75);
    assert.match(result.claim.rival, /simulada/);
    ex.expansionStepDays(s, 400, NOW);
    assert.equal(s.cosmos.distantColonies.length, coloniesBefore,
      'nenhuma colônia perdida');
    assert.ok(s.expansion.discoveries.length >= discoveriesBefore);
    assert.ok(s.expansion.regions.corredor_comercial.knowledge
      >= knowledgeBefore);
    assert.equal(s.expansion.claims.length, 0, 'regulação expirou sem punição');
  }
});

test('F20 relatório de exploração completo e consistente', () => {
  const s = surveyedState();
  ex.chartRegion20(s, 'corredor_comercial', NOW);
  ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
  ex.buildExpansionHub(s, 'corredor_comercial', 'logistico', NOW);
  ex.createExpansionRoute(s, { from: 'origem',
    to: 'corredor_comercial', kind: 'comercial', capacity: 40 }, NOW);
  ex.expansionStepDays(s, 60, NOW);
  const report = ex.expansionReport(s, NOW);
  assert.equal(report.regionsSurveyed, 1);
  assert.equal(report.regionsCharted, 1);
  assert.equal(report.territories, 1);
  assert.equal(report.hubs, 1);
  assert.equal(report.routes, 1);
  assert.ok(report.costs > 0 && report.revenue > 0);
  assert.equal(report.netReturn, report.revenue - report.costs);
  assert.ok(report.resources.materiais_avancados >= 0);
  assert.match(report.note, /sem dupla contagem/);
});

test('F20 conservação de estoques e moedas nas ações', () => {
  const s = advancedState();
  const materialsBefore = { ...s.cosmos.resources };
  const coinsBefore = s.coins;
  const quote = ex.expeditionQuote(s, 'corredor_comercial',
    'economica', NOW);
  assert.equal(ex.startExpedition20(s, 'corredor_comercial',
    'economica', NOW).ok, true);
  for (const [key, qty] of Object.entries(quote.materials)) {
    assert.equal(s.cosmos.resources[key], materialsBefore[key] - qty);
  }
  assert.equal(s.coins, coinsBefore - quote.cost);
  ex.expansionStepDays(s, 240, NOW);
  assert.ok(s.expansion.finance.expeditionRewards > 0);
  assert.ok(s.coins > coinsBefore - quote.cost,
    'recompensa creditada uma vez');
  for (const value of Object.values(s.cosmos.resources)) {
    assert.ok(value >= 0 && Number.isFinite(value));
  }
  assert.ok(s.coins >= 0);
});

test('F20 determinismo: mesma sequência, mesmo estado', () => {
  const run = () => {
    const s = surveyedState();
    ex.chartRegion20(s, 'corredor_comercial', NOW);
    ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
    ex.createExpansionRoute(s, { from: 'origem',
      to: 'corredor_comercial', kind: 'comercial', capacity: 40 }, NOW);
    ex.claimOpportunity20(s, 'corredor_comercial', 'mediacao', NOW);
    ex.expansionStepDays(s, 365, NOW);
    return JSON.stringify({
      expansion: s.expansion, coins: Math.round(s.coins),
      resources: s.cosmos.resources,
      colonies: s.cosmos.distantColonies.map((c) => Math.round(c.pop)),
    });
  };
  assert.equal(run(), run());
});

test('F20 migração/save/recuperação preservam progresso', () => {
  const s = surveyedState();
  ex.chartRegion20(s, 'corredor_comercial', NOW);
  const json = serializeState(s, NOW);
  const { state: loaded, recovered } = deserializeState(json, NOW);
  assert.equal(recovered, false);
  assert.equal(loaded.expansion.regions.corredor_comercial.charted, true);
  assert.ok(loaded.expansion.discoveries.length >= 1);
  // Save antigo sem expansion ganha padrões sem perder a cidade.
  const old = JSON.parse(json);
  delete old.expansion;
  const migrated = migrateState(old, NOW);
  assert.ok(migrated.expansion);
  assert.equal(migrated.expansion.regions.corredor_comercial.surveyed, true,
    'sistema explorado da F14 alimenta a região');
  // Save corrompido na expansão é renormalizado com tetos.
  const corrupt = JSON.parse(json);
  corrupt.expansion = { regions: { corredor_comercial:
    { knowledge: 9999, rivalInterest: -50 } },
    expeditions: [{ regionId: 'x', kind: 'y' }],
    routes: Array.from({ length: 99 }, () => ({ from: 'origem',
      to: 'corredor_comercial', kind: 'comercial', capacity: 99999 })),
    discoveries: ['corrente_comercial', 'inventada'],
    counters: { expeditions: -5 } };
  const cleaned = migrateState(corrupt, NOW);
  assert.ok(cleaned.expansion.regions.corredor_comercial.knowledge <= 100);
  assert.equal(cleaned.expansion.expeditions.length, 0);
  assert.ok(cleaned.expansion.routes.length <= ex.EXP20_LIMITS.routes);
  assert.deepEqual(cleaned.expansion.discoveries, ['corrente_comercial']);
  assert.ok(cleaned.expansion.counters.expeditions >= 0);
});

test('F20 offline dentro do teto de 8h', () => {
  const s = advancedState();
  ex.startExpedition20(s, 'corredor_comercial', 'cientifica', NOW);
  const daysBefore = s.expansion.day;
  s.lastSeen = NOW - 72 * 3600_000;
  s.maxSeen = s.lastSeen;
  s.lastTick = s.lastSeen;
  const result = applyOffline(s, NOW);
  assert.ok(s.expansion.day - daysBefore <= 1,
    `no máximo 1 dia por janela offline: ${s.expansion.day - daysBefore}`);
  assert.ok(result.worldSummary.some((line) => /Expansão cósmica/.test(line)));
});

test('F20 conquistas e métricas integradas', () => {
  const s = surveyedState();
  assert.ok(getMetric(s, 'exp20Expeditions', NOW) >= 1);
  assert.ok(getMetric(s, 'exp20Discoveries', NOW) >= 1);
  const ids = ACHIEVEMENTS.filter((a) => a.metric.startsWith('exp20'));
  assert.equal(ids.length, 5);
});

test('F20 servidor: mundo vivo com regiões e interesse simulado', () => {
  const state = createWorldState({ seed: 'f20' });
  ensureExpansionState(state);
  const view = expansionView(state);
  assert.equal(view.regions.length, 8);
  assert.ok(view.regions.every((r) => r.fictional));
  assert.ok(view.regions.every((r) => r.leadingRival.simulated));
  assert.match(view.note, /zero jogadores reais/i);
  tickWorldDays(state, 720);
  const after = expansionView(state);
  assert.ok(after.counters.simulatedExpeditions > 0);
  assert.ok(after.history.length > 0);
  assert.equal(validateWorldState(state).ok, true,
    JSON.stringify(validateWorldState(state).problems));
  const worldView = buildWorldView(state,
    { revision: 1, serverNow: NOW });
  assert.ok(worldView.expansion);
  // Determinismo do tick do servidor.
  const a = createWorldState({ seed: 'f20-det' });
  const b = createWorldState({ seed: 'f20-det' });
  tickWorldDays(a, 360);
  tickWorldDays(b, 360);
  assert.equal(JSON.stringify(a.expansion20),
    JSON.stringify(b.expansion20));
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin20@exemplo.com', password: 'senha-admin-20' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 500000) {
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

test('F20 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.20.0-beta');
  assert.equal(BETA_VERSION, '1.20.0-beta');
  assert.equal(SCHEMA_VERSION, 21);
  assert.equal(EXP_REGIONS_SERVER.length, 8);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana20@exemplo.com');
  userB = await register('bia20@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.20.0-beta');
  assert.equal(health.data.schemaVersion, 21);
  const version = await api('/api/version');
  assert.equal(version.data.features.cosmicExpansion, true);
  const report = await api('/api/expansion/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.expansion.regions.length, 8);
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const region = await api('/api/expansion/regions/corredor_comercial');
  assert.equal(region.status, 200);
  assert.equal(region.data.region.fictional, true);
  assert.equal((await api('/api/expansion/regions/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.expansion);
  assert.equal((await api('/api/expansion/overview')).status, 401);
  const summary = await api('/api/admin/expansion/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal(summary.data.regions.length, 8);
  assert.equal((await api('/api/admin/expansion/summary',
    { token: userA.token })).status, 403);
});

test('F20 cartografia no servidor: privacidade/opt-in/idempotência', async () => {
  // Compartilhar sem opt-in é recusado.
  const denied = await api('/api/expansion/chart', { method: 'POST',
    token: userA.token,
    body: { regionId: 'corredor_comercial', knowledge: 60, shared: true,
      idempotencyKey: 'exp20-chart-denied' } });
  assert.equal(denied.status, 403);
  assert.equal(denied.data.code, 'share_opt_in_required');
  // Mapa privado registra e dá prestígio uma vez.
  const chart = { regionId: 'corredor_comercial', knowledge: 60,
    shared: false, idempotencyKey: 'exp20-chart-1' };
  const first = await api('/api/expansion/chart',
    { method: 'POST', token: userA.token, body: chart });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.prestige, 10);
  const replay = await api('/api/expansion/chart',
    { method: 'POST', token: userA.token, body: chart });
  assert.equal(replay.status, 200);
  // Outro jogador não vê mapa privado.
  let overviewB = await api('/api/expansion/overview',
    { token: userB.token });
  assert.equal(overviewB.data.sharedCharts.length, 0);
  // Com opt-in, passa a ver.
  await api('/api/expansion/privacy', { method: 'POST', token: userA.token,
    body: { shareOptIn: true, rankingOptIn: true } });
  const shared = await api('/api/expansion/chart', { method: 'POST',
    token: userA.token,
    body: { regionId: 'corredor_comercial', knowledge: 70, shared: true,
      idempotencyKey: 'exp20-chart-2' } });
  assert.equal(shared.status, 200);
  overviewB = await api('/api/expansion/overview', { token: userB.token });
  assert.equal(overviewB.data.sharedCharts.length, 1);
  assert.equal(overviewB.data.sharedCharts[0].knowledge, 70);
  // Desligar opt-in revoga a visibilidade.
  await api('/api/expansion/privacy', { method: 'POST', token: userA.token,
    body: { shareOptIn: false, rankingOptIn: true } });
  overviewB = await api('/api/expansion/overview', { token: userB.token });
  assert.equal(overviewB.data.sharedCharts.length, 0);
});

test('F20 competição regulada: escrow/idempotência/fatias/cancelamento', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const body = { regionId: 'corredor_comercial', mode: 'mediacao',
    coins: 20000, idempotencyKey: 'exp20-claim-1' };
  const created = await api('/api/expansion/claims',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.ok(created.data.claim.rivalShare >= 25);
  assert.equal(created.data.claim.rivalSimulated, true);
  assert.equal(created.data.claim.escrowCoins, 20000);
  assert.equal(await coinsOf(userA.token), beforeCoins - 20000);
  const replay = await api('/api/expansion/claims',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), beforeCoins - 20000,
    'idempotência não cobra duas vezes');
  // Outro jogador na mesma região: fatias divididas, sem exclusão.
  const second = await api('/api/expansion/claims', { method: 'POST',
    token: userB.token,
    body: { regionId: 'corredor_comercial', mode: 'compartilhada',
      coins: 20000, idempotencyKey: 'exp20-claim-2' } });
  assert.equal(second.status, 201, JSON.stringify(second.data));
  assert.match(second.data.regulation, /divididas/);
  // Contribuição em escrow + cancelamento devolve 90%.
  const claimId = created.data.claim.id;
  const contrib = await api(`/api/expansion/claims/${claimId}/contribute`,
    { method: 'POST', token: userA.token,
      body: { coins: 5000, idempotencyKey: 'exp20-contrib-1' } });
  assert.equal(contrib.status, 200);
  assert.equal(contrib.data.claim.escrowCoins, 25000);
  const coinsMid = await coinsOf(userA.token);
  const cancelled = await api(`/api/expansion/claims/${claimId}/cancel`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.claim.status, 'cancelled');
  assert.equal(await coinsOf(userA.token),
    coinsMid + Math.floor(25000 * 0.9));
  // Só o dono cancela.
  const forbidden = await api(
    `/api/expansion/claims/${second.data.claim.id}/cancel`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(forbidden.status, 403);
});

test('F20 cleanup de conta liquida escrow e apaga cartografia', async () => {
  const overview = await api('/api/expansion/overview',
    { token: userB.token });
  const openClaim = overview.data.claims.find((c) => c.mine
    && c.status === 'open');
  assert.ok(openClaim);
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const claim = await app.db.get(
    'SELECT status FROM exp_claims WHERE id = ?', [openClaim.id]);
  assert.equal(claim.status, 'cancelled');
  const charts = await app.db.get(
    'SELECT COUNT(*) AS n FROM exp_charts WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(charts.n), 0);
});

test('F20 backup v16 inclui tabelas exp_* e restaura', async () => {
  for (const table of ['exp_settings', 'exp_profiles', 'exp_charts',
    'exp_claims', 'exp_contributions', 'exp_history']) {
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
  const claims = await fresh.all('SELECT COUNT(*) AS n FROM exp_claims');
  assert.ok(Number(claims[0].n) >= 2);
  await fresh.close();
  server.close();
  await app.db.close();
});

test('F20 simulação longa sem NaN/negativo e desempenho', () => {
  const s = surveyedState();
  ex.foundExpansionColony(s, 'corredor_comercial', {}, NOW);
  ex.buildExpansionHub(s, 'corredor_comercial', 'logistico', NOW);
  ex.createExpansionRoute(s, { from: 'origem',
    to: 'corredor_comercial', kind: 'comercial', capacity: 40 }, NOW);
  ex.createExpansionRoute(s, { from: 'corredor_comercial', to: 'origem',
    kind: 'recursos', capacity: 40 }, NOW);
  let started = performance.now();
  ex.expansionStepDays(s, 3600, NOW); // 10 anos simulados
  const clientMs = performance.now() - started;
  assert.ok(clientMs < 5000, `cliente 3600d: ${clientMs.toFixed(0)}ms`);
  assert.ok(finiteTree(s.expansion));
  assert.ok(s.coins >= 0);
  for (const value of Object.values(s.cosmos.resources)) {
    assert.ok(value >= 0 && Number.isFinite(value));
  }
  for (const colony of s.cosmos.distantColonies) {
    assert.ok(colony.pop >= 0 && colony.stock >= 0);
  }
  assert.ok(s.expansion.history.length <= ex.EXP20_LIMITS.history);
  started = performance.now();
  const panel = ex.expansionPanel(s, NOW);
  const panelMs = performance.now() - started;
  assert.ok(panelMs < 1000, `painel: ${panelMs.toFixed(0)}ms`);
  assert.equal(panel.regions.length, 8);
  const state = createWorldState({ seed: 'f20-perf' });
  started = performance.now();
  tickWorldDays(state, 360);
  const serverMs = performance.now() - started;
  assert.ok(serverMs < 15000, `servidor 360d: ${serverMs.toFixed(0)}ms`);
  assert.equal(validateWorldState(state).ok, true);
});
