// City Empire — testes da Fase 21 (civilizações ultraavançadas e
// pós-planetárias): estágios por capacidades reais/tetos, sociedade
// distribuída/autossuficiência, economia avançada/conservação, IA
// civilizacional (modelos/limites/controle), distância social,
// cultura divergente/integração, administração regional/delegação,
// desafios/respostas, NPCs sem vantagem, determinismo, migração/save,
// offline 8h, multiplayer autoritativo (escrow/idempotência/opt-in/
// backup), simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as ex from '../src/core/expansion.js';
import * as pp from '../src/core/postplanetary.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, buildWorldView,
  validateWorldState } from '../server/world.mjs';
import { ensurePostPlanetaryState, tickPostPlanetary,
  postPlanetaryView, postStageForCiv, POST_STAGES_SERVER }
  from '../server/postplanetary.mjs';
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

test('F21 catálogos, estágios e honestidade', () => {
  assert.equal(pp.POST21_STAGES.length, 7);
  assert.equal(Object.keys(pp.POST21_AI_MODELS).length, 3);
  assert.equal(Object.keys(pp.POST21_AI_DOMAINS).length, 8);
  assert.equal(Object.keys(pp.POST21_INSTITUTIONS).length, 6);
  assert.equal(Object.keys(pp.POST21_CHALLENGES).length, 7);
  assert.equal(Object.keys(pp.POST21_INVESTMENTS).length, 5);
  assert.equal(Object.values(pp.POST21_CAPACITY_WEIGHTS)
    .reduce((a, v) => a + v, 0), 100);
  for (const stage of pp.POST21_STAGES.slice(1)) {
    assert.ok(stage.unlocks.length > 10, stage.id);
    assert.ok(Object.keys(stage.req).length >= 3, stage.id);
  }
  const panel = pp.postPanel(advancedState(), NOW);
  assert.match(panel.honestyNote, /zero jogadores reais/i);
  assert.match(panel.honestyNote, /nunca gasta gemas/i);
  assert.match(panel.honestyNote, /nada destrói/i);
  assert.equal(panel.npcStages.length, 6);
  assert.ok(panel.npcStages.every((n) => n.simulated));
});

test('F21 estágios por capacidades reais, fórmula e tetos', () => {
  const fresh = createState(NOW);
  ensureEmpire(fresh, NOW);
  const freshStage = pp.postPlanetaryStage(fresh, NOW);
  assert.equal(freshStage.index, 0);
  assert.ok(freshStage.score <= 29, 'teto sem colônia fora da origem');
  assert.ok(freshStage.caps.length >= 1);
  assert.match(freshStage.formula, /ponderada/);
  const s = advancedState();
  const stage = pp.postPlanetaryStage(s, NOW);
  assert.ok(stage.index >= 3, JSON.stringify(stage.have));
  assert.ok(stage.score >= 58);
  // Sem colônia interestelar, teto volta (marco real, não só nota).
  const noDistant = advancedState();
  noDistant.cosmos.distantColonies = [];
  const capped = pp.postPlanetaryStage(noDistant, NOW);
  assert.ok(capped.score <= 44);
  assert.ok(capped.index <= 1);
  // Desbloqueio real: instituição exige estágio; novato não constrói.
  assert.equal(pp.buildPostInstitution(fresh, 'comunidade', 'origem',
    NOW).ok, false);
  assert.equal(pp.setPostPlanetaryAi(fresh, { enabled: true }, NOW).ok,
    false);
});

test('F21 sociedade distribuída e autossuficiência', () => {
  const s = advancedState();
  const nodes = pp.postPlanetaryNodes(s, NOW);
  const kinds = new Set(nodes.map((n) => n.kind));
  assert.ok(kinds.has('origem'));
  assert.ok(kinds.has('colonia_planetaria'));
  assert.ok(kinds.has('habitat_artificial'));
  assert.ok(kinds.has('colonia_autonoma'));
  const society = pp.postPlanetarySociety(s, NOW);
  assert.ok(society.offWorldPopulation > 0);
  assert.ok(society.distributedSharePct > 0);
  assert.ok(society.originDependence < 100);
  // Nó distante depende mais que habitat próximo; instituição e
  // autonomia reduzem a dependência (capacidades reais).
  const distant = nodes.find((n) => n.kind === 'colonia_autonoma');
  const habitat = nodes.find((n) => n.kind === 'habitat_artificial');
  assert.ok(distant.originDependence > habitat.originDependence);
  const before = distant.originDependence;
  assert.equal(pp.buildPostInstitution(s, 'comunidade', distant.id,
    NOW).ok, true);
  const after = pp.postPlanetaryNodes(s, NOW)
    .find((n) => n.id === distant.id).originDependence;
  assert.ok(after < before, `${before} -> ${after}`);
});

test('F21 economia avançada, conservação e investimentos', () => {
  const s = advancedState();
  const economy = pp.postPlanetaryEconomy(s, NOW);
  assert.ok(economy.productivity > 0 && economy.productivity <= 100);
  assert.ok(economy.efficiency > 0 && economy.efficiency <= 100);
  assert.match(economy.note, /[Cc]onservação/);
  // Tick consome insumos reais (sem dinheiro grátis ilimitado).
  const energeticosBefore = s.cosmos.resources.energeticos;
  const componentesBefore = s.cosmos.resources.componentes;
  pp.postStepDays(s, 30, NOW);
  assert.ok(s.cosmos.resources.energeticos < energeticosBefore);
  assert.ok(s.cosmos.resources.componentes < componentesBefore);
  assert.ok(s.cosmos.resources.energeticos >= 0);
  // Investimento: teto, prazo, retorno com teto, cancelamento 90%.
  assert.equal(pp.investPost(s, 'servicos_cientificos', 1000,
    'origem', NOW).ok, false, 'abaixo do mínimo');
  assert.equal(pp.investPost(s, 'servicos_cientificos', 999_000_000,
    'origem', NOW).ok, false, 'acima do teto do estágio');
  const coinsBefore = s.coins;
  const inv = pp.investPost(s, 'servicos_cientificos', 200000,
    'origem', NOW);
  assert.equal(inv.ok, true, JSON.stringify(inv));
  assert.equal(s.coins, coinsBefore - 200000);
  const cancel = pp.cancelPostInvestment(s, inv.investment.id, NOW);
  assert.equal(cancel.refund, 180000);
  const inv2 = pp.investPost(s, 'servicos_cientificos', 200000,
    'origem', NOW);
  assert.equal(inv2.ok, true);
  const coinsMid = s.coins;
  pp.postStepDays(s, 130, NOW);
  const matured = s.postplanetary.investments
    .find((i) => i.id === inv2.investment.id);
  assert.equal(matured.status, 'matured');
  assert.equal(matured.payout, 224000, 'retorno com teto de 12%');
  assert.ok(s.coins > coinsMid);
});

test('F21 IA civilizacional: modelos, limites e controle do jogador', () => {
  const s = advancedState();
  const gemsBefore = s.gems;
  // Modelo acima do estágio é recusado (estágio 3 libera autônoma).
  assert.equal(pp.setPostPlanetaryAi(s,
    { model: 'autonoma_limitada', enabled: true, dailyCap: 50000,
      reserveCoins: 100000 }, NOW).ok, true);
  const recs = pp.refreshPostRecommendations(s, NOW);
  assert.ok(recs.length >= 1);
  for (const rec of recs) {
    assert.ok(rec.cause.length > 10, 'causa explicada');
    assert.ok(rec.expected.length > 10, 'efeito esperado explicado');
    assert.ok(pp.POST21_AI_DOMAINS[rec.domain]);
  }
  // Aceitar recomendação executa com aprovação; dispensar some.
  const advice = recs.find((r) => r.action.kind === 'advice');
  if (advice) {
    assert.equal(pp.acceptPostRecommendation(s, advice.id, NOW).ok,
      false, 'estratégia é só do jogador');
    assert.equal(pp.dismissPostRecommendation(s, advice.id, NOW).ok,
      true);
  }
  // Autônoma limitada respeita teto diário e reserva; sem gemas.
  const coinsBefore = s.coins;
  const run = pp.runPostAutomation(s, NOW);
  assert.equal(run.ok, true);
  assert.ok(s.postplanetary.ai.spentWindow.spent <= 50000);
  assert.ok(s.coins >= coinsBefore - 50000);
  assert.equal(s.gems, gemsBefore, 'IA nunca gasta gemas');
  assert.ok(s.postplanetary.ai.history.length >= 1, 'histórico auditável');
  // Desligar é imediato e para tudo.
  assert.equal(pp.setPostPlanetaryAi(s, { enabled: false }, NOW).ok, true);
  const off = pp.runPostAutomation(s, NOW);
  assert.equal(off.actions, 0);
  // Domínio desligado filtra recomendações.
  pp.setPostPlanetaryAi(s, { enabled: true,
    domains: { infraestrutura: false, logistica: false,
      territorio: false, economia: false, governo: false } }, NOW);
  const filtered = pp.refreshPostRecommendations(s, NOW);
  assert.ok(filtered.every((r) => !['infraestrutura', 'logistica',
    'territorio', 'economia', 'governo'].includes(r.domain)));
});

test('F21 distância/comunicação afetam sociedade e administração', () => {
  const s = advancedState();
  const nodes = pp.postPlanetaryNodes(s, NOW);
  const near = nodes.find((n) => n.id === 'espaco:col-lua');
  const far = [...nodes].sort((a, b) => b.distance - a.distance)[0];
  assert.ok(far.latency > near.latency);
  assert.ok(far.adminEfficiency < near.adminEfficiency);
  // Hub de comunicação (Fase 20) reduz latência de todos os nós.
  const latencyBefore = far.latency;
  s.expansion.hubs.push({ id: 'hub-com-teste',
    regionId: 'corredor_comercial', kind: 'comunicacao', level: 3,
    builtDay: 0 });
  const latencyAfter = pp.postPlanetaryNodes(s, NOW)
    .find((n) => n.id === far.id).latency;
  assert.ok(latencyAfter < latencyBefore,
    `${latencyBefore} -> ${latencyAfter}`);
});

test('F21 cultura divergente, integração e tensão administrável', () => {
  const s = advancedState();
  const nodes = pp.postPlanetaryNodes(s, NOW)
    .filter((n) => n.kind !== 'origem');
  // Identidades reais diferentes entre nós.
  const traits = new Set(nodes.map((n) => n.culture.traits.tradicao
    + n.culture.traits.arquitetura));
  assert.ok(traits.size >= 3);
  const target = [...nodes].sort((a, b) => b.distance - a.distance)[0];
  const integrationBefore = target.culture.integration;
  assert.equal(pp.cultureActionPost(s, 'intercambio', target.id,
    NOW).ok, true);
  assert.equal(pp.cultureActionPost(s, 'patrimonio', target.id,
    NOW).ok, true);
  const after = pp.postPlanetaryNodes(s, NOW)
    .find((n) => n.id === target.id);
  assert.ok(after.culture.integration > integrationBefore);
  assert.equal(after.culture.heritage, 1);
  // Ao longo do tempo a divergência evolui (não é só visual).
  const divergenceBefore = after.culture.divergence;
  pp.postStepDays(s, 360, NOW);
  const later = pp.postPlanetaryNodes(s, NOW)
    .find((n) => n.id === target.id);
  assert.notEqual(later.culture.divergence, divergenceBefore);
  assert.ok(later.culture.tension >= 0 && later.culture.tension <= 100);
});

test('F21 administração regional, orçamentos e delegação auditada', () => {
  const s = advancedState();
  const nodes = pp.postPlanetaryNodes(s, NOW)
    .filter((n) => n.kind !== 'origem');
  const first = pp.createPostRegion(s,
    { name: 'Região dos Portos', nodeIds: nodes.slice(0, 3).map((n) => n.id),
      policy: 'ciencia', specialty: 'logistica', budgetShare: 60 }, NOW);
  assert.equal(first.ok, true, JSON.stringify(first));
  // Sobreposição recusada; segunda região normaliza orçamentos p/ 100%.
  assert.equal(pp.createPostRegion(s,
    { nodeIds: [nodes[0].id] }, NOW).ok, false);
  const second = pp.createPostRegion(s,
    { name: 'Região Distante',
      nodeIds: nodes.slice(3, 6).map((n) => n.id), budgetShare: 40 }, NOW);
  assert.equal(second.ok, true);
  const indicators = pp.postRegionIndicators(s, NOW);
  assert.equal(indicators.length, 2);
  const budgetSum = indicators.reduce((sum, r) => sum + r.budgetShare, 0);
  assert.ok(Math.abs(budgetSum - 100) < 0.5, `orçamentos somam ${budgetSum}`);
  for (const region of indicators) {
    assert.ok(region.population >= 0);
    assert.ok(region.policyName && region.specialtyName);
  }
  // Delegação com limite + auditoria (estágio 3 libera).
  assert.equal(pp.updatePostRegion(s, first.region.id,
    { delegateEnabled: true, delegateLimit: 30000 }, NOW).ok, true);
  pp.setPostPlanetaryAi(s, { enabled: true, model: 'administrativa',
    reserveCoins: 1000 }, NOW);
  const auditBefore = s.postplanetary.regions[0].audit.length;
  const run = pp.runPostAutomation(s, NOW);
  assert.ok(run.actions >= 1);
  const region = s.postplanetary.regions[0];
  assert.ok(region.delegateSpentWindow.spent <= 30000, 'teto mensal');
  assert.ok(region.audit.length > auditBefore, 'auditoria registrada');
  assert.match(region.audit.at(-1).text, /teto mensal/);
});

test('F21 desafios avançados: indicadores, causas e trade-offs', () => {
  const s = advancedState();
  const challenges = pp.postPlanetaryChallenges(s, NOW);
  assert.equal(challenges.length, 7);
  for (const challenge of challenges) {
    assert.ok(challenge.value >= 0 && challenge.value <= 100);
    assert.ok(challenge.cause.length > 10, challenge.id);
    assert.equal(challenge.responses.length, 2);
    for (const response of challenge.responses) {
      assert.ok(response.tradeoff.length > 10, 'trade-off declarado');
      assert.ok(response.reduction <= 20, 'sem punição desproporcional');
    }
  }
  const worst = [...challenges].sort((a, b) => b.value - a.value)[0];
  const response = worst.responses[0];
  const coinsBefore = s.coins;
  const result = pp.respondPostChallenge(s, worst.id, response.id, NOW);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(s.coins, coinsBefore - response.coins);
  const after = pp.postPlanetaryChallenges(s, NOW)
    .find((c) => c.id === worst.id);
  assert.ok(after.value <= worst.value - response.reduction + 0.01);
  assert.ok(after.activeResponse);
  // Segunda resposta simultânea é recusada (sem empilhar).
  assert.equal(pp.respondPostChallenge(s, worst.id,
    worst.responses[1].id, NOW).ok, false);
});

test('F21 NPCs simulados nos mesmos estágios, sem vantagem', () => {
  const s = advancedState();
  const npcs = pp.npcPostPlanetaryStages(s, NOW);
  assert.equal(npcs.length, 6);
  for (const npc of npcs) {
    assert.equal(npc.simulated, true);
    assert.ok(npc.score >= 0 && npc.score <= 100);
    if (!npc.colonies) assert.ok(npc.score <= 29, 'mesmo teto do jogador');
    assert.match(npc.note, /sem vantagem injusta/);
  }
  // Servidor: mesma fórmula/tetos; colônia simulada só com tecnologia.
  const world = createWorldState({ seed: 'post21-test' });
  ensurePostPlanetaryState(world);
  const view0 = postPlanetaryView(world);
  assert.equal(view0.civilizations.length, 6);
  assert.ok(view0.civilizations.every((c) => c.simulated));
  for (const civ of world.civilizations) civ.technology = 90;
  tickWorldDays(world, 400);
  const view1 = postPlanetaryView(world);
  assert.ok(view1.counters.simulatedColonies >= 1,
    'NPC funda colônia com tecnologia real');
  assert.ok(view1.civilizations.some((c) => c.colonies >= 1));
  assert.equal(validateWorldState(world).ok, true);
  const computed = postStageForCiv(
    { technology: 100, infrastructure: 100, trade: 100, resources: 100,
      culture: 100 }, 0);
  assert.ok(computed.score <= 29, 'teto sem colônia vale p/ NPC também');
});

test('F21 determinismo, migração/save e offline no teto de 8h', () => {
  const a = advancedState();
  const b = advancedState();
  pp.postStepDays(a, 720, NOW);
  pp.postStepDays(b, 720, NOW);
  assert.equal(JSON.stringify(a.postplanetary),
    JSON.stringify(b.postplanetary), 'mesma sequência, mesmo estado');
  // Save antigo sem a camada migra sem perder progresso.
  const old = advancedState();
  delete old.postplanetary;
  const migrated = migrateState(JSON.parse(serializeState(old)), NOW);
  assert.ok(migrated.coins > 0);
  assert.equal(pp.postPlanetaryStage(migrated, NOW).index >= 3, true);
  // Save com a camada sobrevive a serializar/deserializar.
  const withLayer = advancedState();
  pp.buildPostInstitution(withLayer, 'rede_cultural',
    pp.postPlanetaryNodes(withLayer, NOW)
      .find((n) => n.kind !== 'origem').id, NOW);
  const restored = deserializeState(serializeState(withLayer), NOW).state;
  assert.equal(restored.postplanetary.institutions.length, 1);
  // Offline: no máximo 1 dia da camada por janela de 8h.
  const s = advancedState();
  pp.postStepDays(s, 1, NOW);
  const dayBefore = s.postplanetary.day;
  s.lastSeen = NOW;
  s.maxSeen = NOW;
  s.lastTick = NOW;
  const result = applyOffline(s, NOW + 72 * 3600 * 1000);
  assert.ok(s.postplanetary.day - dayBefore <= 1,
    `offline avançou ${s.postplanetary.day - dayBefore} dia(s)`);
  assert.ok(result.worldSummary.some((line) => /pós-planetária/i.test(line)));
});

test('F21 conquistas e métricas', () => {
  const s = advancedState();
  assert.ok(getMetric(s, 'post21Stage', NOW) >= 3);
  const ids = ACHIEVEMENTS.filter((a) => a.metric.startsWith('post21'));
  assert.equal(ids.length, 5);
  pp.buildPostInstitution(s, 'comunidade', 'origem', NOW);
  assert.equal(getMetric(s, 'post21Institutions', NOW), 1);
});

test('F21 simulação longa sem NaN/negativo e desempenho', () => {
  const s = advancedState();
  pp.setPostPlanetaryAi(s, { enabled: true,
    model: 'autonoma_limitada', dailyCap: 80000,
    reserveCoins: 100000 }, NOW);
  const nodes = pp.postPlanetaryNodes(s, NOW)
    .filter((n) => n.kind !== 'origem');
  pp.createPostRegion(s, { nodeIds: nodes.slice(0, 4).map((n) => n.id) },
    NOW);
  pp.updatePostRegion(s, s.postplanetary.regions[0].id,
    { delegateEnabled: true, delegateLimit: 40000 }, NOW);
  const started = Date.now();
  pp.postStepDays(s, 3650, NOW);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 8000, `3650 dias em ${elapsed}ms`);
  assert.equal(finiteTree(s.postplanetary), true);
  assert.ok(s.coins >= 0);
  for (const value of Object.values(s.cosmos.resources)) {
    assert.ok(value >= 0 && Number.isFinite(value));
  }
  const panelStarted = Date.now();
  for (let i = 0; i < 20; i++) pp.postPanel(s, NOW);
  const panelMs = (Date.now() - panelStarted) / 20;
  assert.ok(panelMs < 50, `painel ${panelMs.toFixed(2)}ms/chamada`);
  // Mundo do servidor: 10 anos sem NaN e dentro dos tetos.
  const world = createWorldState({ seed: 'post21-long' });
  tickWorldDays(world, 3600);
  assert.equal(finiteTree(world.postplanetary21), true);
  assert.equal(validateWorldState(world).ok, true);
  assert.ok(world.postplanetary21.history.length <= 200);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin21@exemplo.com', password: 'senha-admin-21' };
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
  s.postplanetary = { stageIndex: 3 };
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

test('F21 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.19.0-beta');
  assert.equal(BETA_VERSION, '1.19.0-beta');
  assert.equal(SCHEMA_VERSION, 20);
  assert.equal(POST_STAGES_SERVER.length, 7);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana21@exemplo.com');
  userB = await register('bia21@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.19.0-beta');
  assert.equal(health.data.schemaVersion, 20);
  const version = await api('/api/version');
  assert.equal(version.data.features.postPlanetary, true);
  const report = await api('/api/postplanetary/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.postplanetary.civilizations.length, 6);
  assert.ok(report.data.postplanetary.civilizations
    .every((c) => c.simulated));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  const civId = report.data.postplanetary.civilizations[0].id;
  const civ = await api(`/api/postplanetary/civilizations/${civId}`);
  assert.equal(civ.status, 200);
  assert.equal(civ.data.civilization.simulated, true);
  assert.equal((await api(
    '/api/postplanetary/civilizations/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.postplanetary);
  assert.equal((await api('/api/postplanetary/overview')).status, 401);
  const summary = await api('/api/admin/postplanetary/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal(summary.data.civilizations.length, 6);
  assert.equal((await api('/api/admin/postplanetary/summary',
    { token: userA.token })).status, 403);
});

test('F21 projetos conjuntos: escrow/idempotência/conclusão/opt-in', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const body = { kind: 'instituto_conjunto', coins: 20000,
    goalCoins: 40000, idempotencyKey: 'post21-project-1' };
  const created = await api('/api/postplanetary/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.project.status, 'open');
  assert.equal(created.data.project.escrowCoins, 20000);
  assert.equal(await coinsOf(userA.token), beforeCoins - 20000);
  const replay = await api('/api/postplanetary/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), beforeCoins - 20000,
    'idempotência não cobra duas vezes');
  const conflict = await api('/api/postplanetary/projects',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 30000 } });
  assert.equal(conflict.status, 409, 'fingerprint diferente conflita');
  // Ranking: sem opt-in ninguém aparece; com opt-in aparece após prestígio.
  let overview = await api('/api/postplanetary/overview',
    { token: userA.token });
  assert.equal(overview.data.me.declaredStage, 3,
    'estágio lido do save sincronizado');
  assert.equal(overview.data.ranking.length, 0);
  // Contribuição de outro jogador completa a meta e concede prestígio.
  const projectId = created.data.project.id;
  const contrib = await api(
    `/api/postplanetary/projects/${projectId}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 20000, idempotencyKey: 'post21-contrib-1' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(contrib.data.project.status, 'completed');
  assert.ok(contrib.data.prestige[userA.user.id] > 0);
  assert.ok(contrib.data.prestige[userB.user.id] > 0);
  await api('/api/postplanetary/privacy', { method: 'POST',
    token: userA.token, body: { rankingOptIn: true, shareOptIn: false } });
  overview = await api('/api/postplanetary/overview',
    { token: userB.token });
  assert.equal(overview.data.ranking.length, 1,
    'só quem deu opt-in aparece');
  assert.equal(overview.data.ranking[0].stageIndex, 3);
});

test('F21 cancelamento devolve 90% e só o dono cancela', async () => {
  const created = await api('/api/postplanetary/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'rede_cultural', coins: 20000, goalCoins: 90000,
        idempotencyKey: 'post21-project-2' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const forbidden = await api(
    `/api/postplanetary/projects/${projectId}/cancel`,
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(forbidden.status, 403);
  const coinsMid = await coinsOf(userB.token);
  const cancelled = await api(
    `/api/postplanetary/projects/${projectId}/cancel`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.data.project.status, 'cancelled');
  assert.equal(await coinsOf(userB.token),
    coinsMid + Math.floor(20000 * 0.9));
});

test('F21 cleanup de conta liquida escrow e apaga perfil', async () => {
  const created = await api('/api/postplanetary/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'patrimonio', coins: 15000, goalCoins: 80000,
        idempotencyKey: 'post21-project-3' } });
  assert.equal(created.status, 201);
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const project = await app.db.get(
    'SELECT status FROM pp_projects WHERE id = ?',
    [created.data.project.id]);
  assert.equal(project.status, 'cancelled');
  const profiles = await app.db.get(
    'SELECT COUNT(*) AS n FROM pp_profiles WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(profiles.n), 0);
});

test('F21 backup v17 inclui tabelas pp_* e restaura', async () => {
  for (const table of ['pp_settings', 'pp_profiles', 'pp_projects',
    'pp_contributions', 'pp_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 20);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  assert.equal((await restoreBackup(fresh, backup)).ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 20);
  server.close();
});
