// City Empire — testes da Fase 13 (exploração espacial, colônias e
// civilização interplanetária): programa administrável, desbloqueio
// progressivo, missões, orbital, fundação/crescimento, produção/consumo,
// mineração/transporte, comércio, integração sem duplicação, governança,
// sociedade extraterrestre, eventos, conquistas, multiplayer autoritativo,
// save/migração/recuperação, offline no teto, desempenho e simulação longa.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { SPACE_PROJECT_KINDS, SPACE_DESTINATIONS_SERVER } from '../server/space.mjs';
import { createState, placeBuilding, serializeState, deserializeState,
  applyOffline, accrue, claimAchievement, achievementProgress } from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import { refreshWorldDerived } from '../src/core/world.js';

const HOUR = 3600_000;
const DAY = 24 * HOUR;

function spaceState({ era = 8, coins = 20_000_000, points = 9000 } = {}) {
  const now = Date.now();
  const s = createState(now);
  s.world.eraIndex = era;
  s.world.science.done.push('espaco_1', 'espaco_2');
  s.world.science.points = points;
  s.coins = coins;
  placeBuilding(s, 'centro_espacial', 1, 1, now - HOUR);
  placeBuilding(s, 'plataforma_satelites', 4, 1, now - HOUR);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.world.stocks.alimentos = 20000;
  s.stock = { raw: 5000, goods: 5000 };
  return { s, now };
}
function foundedState(opts) {
  const { s, now } = spaceState(opts);
  assert.equal(sp.foundSpaceAgency(s, {}, now).ok, true);
  return { s, now };
}
function withTechs(s, techs) {
  for (const t of techs) if (!s.space.tech.done.includes(t)) s.space.tech.done.push(t);
}
function exploredColony(s, now, destId = 'lua', name) {
  withTechs(s, ['propulsao', 'habitats', 'energia_eficiente', 'reciclagem',
    'agricultura_controlada', 'automacao_espacial', 'robotica_espacial',
    'comunicacao_avancada', 'construcao_extraterrestre', 'ia_missoes']);
  s.space.explored[destId] = { missions: 2, knowledge: 60, firstAt: now };
  const result = sp.foundColony(s, destId, { name }, now);
  assert.equal(result.ok, true, JSON.stringify(result));
  return result.colony;
}

// ---------- cliente offline ----------
test('F13 gating inicial: nada espacial avançado no começo do jogo', () => {
  const now = Date.now();
  const s = createState(now);
  assert.equal(sp.spaceUnlocked(s, now).ok, false);
  assert.equal(sp.foundSpaceAgency(s, {}, now).ok, false);
  assert.equal(sp.launchSatellite(s, 'comunicacao', now).ok, false);
  assert.equal(sp.startSpaceMission13(s, 'sonda', 'lua', now).ok, false);
  assert.equal(sp.foundColony(s, 'lua', {}, now).ok, false);
  for (const dest of sp.SPACE_DESTINATIONS) {
    assert.equal(sp.destinationGate(s, dest.id, now, { forColony: true }).ok, false,
      `${dest.id} gated no início`);
  }
  const panel = sp.spacePanel(s, now);
  assert.equal(panel.founded, false);
  assert.match(panel.gate.error, /Era da Exploração Espacial/);
});

test('F13 programa espacial administrável: agência, orçamento, instalações, trade-offs', () => {
  const { s, now } = spaceState({ era: 6 });
  const founded = sp.foundSpaceAgency(s, { name: 'Agência Aurora' }, now);
  assert.equal(founded.ok, true);
  assert.equal(sp.foundSpaceAgency(s, {}, now).ok, false, 'não funda duas vezes');
  const agency = sp.setSpaceAgency(s,
    { budgetPerDay: 3000, privateShare: 50, priority: 'ciencia' }, now);
  assert.equal(agency.ok, true);
  assert.match(agency.note, /trade-off/);
  assert.equal(sp.setSpaceAgency(s, { priority: 'invalida' }, now).ok, false);
  assert.equal(sp.setSpaceAgency(s, { privateShare: 99 }, now).agency.privateShare, 60,
    'investimento privado limitado a 60%');
  sp.setSpaceAgency(s, { privateShare: 20, priority: 'equilibrada' }, now);
  for (const facility of sp.SPACE_FACILITIES) {
    const up = sp.upgradeSpaceFacility(s, facility.id, now);
    assert.equal(up.ok, true, facility.id);
    assert.equal(up.level, 1);
  }
  const panel = sp.spacePanel(s, now);
  assert.ok(panel.staff > 200, `funcionários agregados: ${panel.staff}`);
  assert.ok(panel.upkeepPerDay > 0);
  s.coins = 10;
  assert.equal(sp.upgradeSpaceFacility(s, 'pesquisa', now).ok, false,
    'sem moedas não amplia');
});

test('F13 desbloqueio progressivo e árvore tecnológica espacial integrada à ciência', () => {
  const { s, now } = foundedState({ era: 6 });
  // Cadeia de pré-requisitos + era + pool de pontos compartilhado.
  assert.equal(sp.startSpaceTech(s, 'habitats', now).ok, false, 'exige propulsão antes');
  assert.equal(sp.startSpaceTech(s, 'ia_missoes', now).ok, false, 'era tardia gated');
  const pointsBefore = s.world.science.points;
  assert.equal(sp.startSpaceTech(s, 'propulsao', now).ok, true);
  assert.equal(s.world.science.points, pointsBefore - 220, 'pontos do mesmo pool');
  assert.equal(sp.startSpaceTech(s, 'energia_eficiente', now).ok, false,
    'uma tecnologia por vez');
  sp.spaceStepHours(s, 60, now + 60 * HOUR);
  assert.ok(s.space.tech.done.includes('propulsao'));
  // Destinos profundos gated por tecnologia mesmo na era final.
  s.world.eraIndex = 8;
  assert.equal(sp.destinationGate(s, 'europa', now).ok, false);
  assert.equal(sp.destinationGate(s, 'auriga', now).ok, false);
  assert.equal(sp.destinationGate(s, 'lua', now).ok, true, 'sonda à Lua antes de habitats');
  assert.equal(sp.destinationGate(s, 'lua', now, { forColony: true }).ok, false,
    'colônia lunar exige habitats');
  assert.equal(sp.SPACE_DESTINATIONS.length, 8);
  assert.equal(sp.SPACE_TECHS.length, 10);
});

test('F13 missões: custo/duração/risco limitado, conclusão sem perda punitiva', () => {
  const { s, now } = foundedState();
  const quote = sp.missionQuote(s, 'sonda', 'lua', now);
  assert.equal(quote.ok, true);
  assert.ok(quote.cost > 0 && quote.hours > 0);
  assert.ok(quote.riskPct >= 2 && quote.riskPct <= 30, 'risco administrativo limitado');
  const coinsBefore = s.coins;
  const started = sp.startSpaceMission13(s, 'sonda', 'lua', now);
  assert.equal(started.ok, true);
  assert.equal(s.coins, coinsBefore - quote.cost);
  sp.spaceStepHours(s, 24 * 20, now + 20 * DAY);
  const run = s.space.missions[0];
  assert.equal(run.status, 'done', 'missão nunca falha: no máximo atrasa/custa extra');
  assert.ok(run.extraCost <= Math.round(run.cost * 0.15) + 1, 'custo extra ≤15%');
  assert.equal(s.space.explored.lua.missions, 1);
  assert.ok(s.space.explored.lua.knowledge >= 20);
  assert.ok(s.space.reports.length >= 1, 'relatório científico gerado');
  assert.equal(s.space.counters.missionsDone, 1);
  // Limite de missões simultâneas (controle de missões amplia).
  for (let i = 0; i < 2; i++) {
    assert.equal(sp.startSpaceMission13(s, 'ciencia', 'orbita', now).ok, true);
  }
  assert.equal(sp.startSpaceMission13(s, 'ciencia', 'orbita', now).ok, false,
    'limite simultâneo respeitado');
});

test('F13 orbital: satélites/estações com benefícios reais limitados e manutenção', () => {
  const { s, now } = foundedState({ era: 6 });
  assert.equal(sp.launchSatellite(s, 'rede_interplanetaria', now).ok, false,
    'rede interplanetária é era 7+');
  for (const id of ['comunicacao', 'meteorologico', 'cientifico', 'navegacao',
    'observacao', 'estacao']) {
    assert.equal(sp.launchSatellite(s, id, now).ok, true, id);
  }
  const factors = sp.spaceFactors(s, now);
  assert.ok(factors.trade > 0 && factors.trade <= 0.07);
  assert.ok(factors.research > 0 && factors.research <= 0.08);
  assert.ok(factors.satisfaction > 0 && factors.satisfaction <= 3);
  // Fatores entram nos derivados do mundo (integração, com tetos).
  const derived = refreshWorldDerived(s, now);
  assert.ok(derived.tradeMult > 1 || derived.researchMult > 1);
  const coinsBefore = s.coins;
  const pointsBefore = s.world.science.points;
  sp.spaceStepHours(s, 24 * 10, now + 10 * DAY);
  assert.ok(s.space.finance.revenue > 0, 'receita orbital registrada');
  assert.ok(s.space.finance.costs > 0, 'manutenção/orçamento registrados');
  assert.ok(s.world.science.points > pointsBefore, 'ciência orbital no pool');
  assert.ok(Number.isFinite(s.coins) && s.coins !== coinsBefore);
});

test('F13 colônias: fundação gated, evolução base→posto→vila→cidade', () => {
  const { s, now } = foundedState();
  withTechs(s, ['propulsao', 'habitats']);
  assert.equal(sp.foundColony(s, 'lua', {}, now).ok, false,
    'sem exploração prévia não funda');
  s.space.explored.lua = { missions: 1, knowledge: 25, firstAt: now };
  const foodBefore = s.world.stocks.alimentos;
  const founded = sp.foundColony(s, 'lua', { name: 'Nova Aurora Lunar' }, now);
  assert.equal(founded.ok, true, JSON.stringify(founded));
  assert.ok(s.world.stocks.alimentos < foodBefore, 'suprimentos reais da Terra');
  assert.equal(sp.colonyStage(founded.colony).id, 'base');
  assert.equal(sp.foundColony(s, 'lua', {}, now).ok, false, 'uma colônia por destino');
  // Crescimento agregado com moradia + rota de passageiros.
  const colony = founded.colony;
  for (let i = 0; i < 6; i++) sp.upgradeColony(s, colony.id, 'habitacao', now);
  sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'passageiros', capacity: 60 }, now);
  sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 60 }, now);
  sp.spaceStepHours(s, 24 * 180, now + 180 * DAY);
  assert.ok(colony.pop > 120, `população cresceu: ${colony.pop}`);
  assert.notEqual(sp.colonyStage(colony).id, 'base', 'evoluiu de estágio');
  assert.ok(colony.pop <= colony.housing * 1.15 + 1, 'população limitada pela moradia');
});

test('F13 produção/consumo, escassez administrável e migração de retorno', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'marte');
  colony.stocks.alimentos = 0;
  colony.stocks.agua = 0;
  colony.foodCap = 0;
  colony.waterCap = 0;
  const popBefore = colony.pop;
  const lines = sp.spaceStepHours(s, 24 * 30, now + 30 * DAY);
  assert.ok(colony.crisis, 'escassez gera crise administrável');
  assert.ok(lines.some((l) => l.includes('escassez')));
  assert.ok(s.space.colonies.length === 1, 'colônia nunca é apagada');
  assert.ok(colony.pop >= 10, 'população nunca é zerada (retorno voluntário)');
  assert.ok(colony.pop <= popBefore + 1, 'escassez não faz crescer');
  // Resolver com suprimentos reais encerra a crise.
  colony.foodCap = 200; colony.waterCap = 200;
  colony.stocks.alimentos = 5000; colony.stocks.agua = 5000;
  sp.spaceStepHours(s, 24 * 5, now + 35 * DAY);
  assert.equal(colony.crisis, null, 'crise resolvida com suprimentos');
});

test('F13 mineração extraterrestre, processamento, transporte e gargalo', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'asteroides');
  colony.miningLevel = 5;
  const reserveBefore = s.space.mining.asteroides.reserve;
  const route = sp.createSpaceRoute(s,
    { from: colony.id, to: 'terra', kind: 'carga', capacity: 5 }, now);
  assert.equal(route.ok, true, JSON.stringify(route));
  const espacialBefore = s.world.stocks.espacial;
  sp.spaceStepHours(s, 24 * 90, now + 90 * DAY);
  assert.ok(s.space.mining.asteroides.reserve < reserveBefore, 'reserva esgota gradualmente');
  assert.ok(s.space.counters.minedTotal > 100, 'mineração registrada');
  assert.ok(s.world.stocks.espacial > espacialBefore,
    'processados chegam à Terra como recurso extraterrestre');
  assert.ok(route.route.totalMoved > 0, 'rota transportou carga real');
  assert.equal(route.route.bottleneck, true, 'gargalo visível com capacidade baixa');
  assert.ok(s.space.mining.asteroides.reserve >= 0, 'reserva nunca negativa');
});

test('F13 economia interplanetária: comércio, contratos, delegação e conservação', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua');
  colony.stocks.processados = 200;
  const espacialBefore = s.world.stocks.espacial;
  const trade = sp.spaceTrade(s, { colonyId: colony.id, direction: 'export', qty: 100 }, now);
  assert.equal(trade.ok, true, JSON.stringify(trade));
  assert.equal(colony.stocks.processados, 100, 'estoque só muda de lugar');
  assert.ok(Math.abs((s.world.stocks.espacial - espacialBefore) - 10) < 0.001,
    '10 processados = 1 espacial (conservação)');
  const foodBefore = s.world.stocks.alimentos;
  const colonyFoodBefore = colony.stocks.alimentos;
  const imp = sp.spaceTrade(s, { colonyId: colony.id, direction: 'import', qty: 50 }, now);
  assert.equal(imp.ok, true);
  assert.equal(foodBefore - s.world.stocks.alimentos, 50);
  assert.equal(colony.stocks.alimentos - colonyFoodBefore, 50, 'sem duplicação');
  const contract = sp.signSpaceContract(s, 'orbital_express', now);
  assert.equal(contract.ok, true);
  assert.equal(sp.signSpaceContract(s, 'orbital_express', now).ok, false);
  // Delegação limitada vende excedente dentro do teto.
  colony.stocks.processados = 500;
  sp.setSpaceDelegation(s, { enabled: true, autoSell: true, maxDailySpend: 900 }, now);
  sp.spaceStepHours(s, 24, now + DAY);
  assert.ok(colony.stocks.processados < 500, 'delegação vendeu excedente');
  assert.ok(colony.stocks.processados >= 50, 'reserva mínima preservada');
});

test('F13 integração sem duplicação e migração do legado espacial', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua');
  sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 40 }, now);
  const totalFood = () => s.world.stocks.alimentos
    + s.space.colonies.reduce((sum, c) => sum + c.stocks.alimentos, 0);
  colony.foodCap = 0; // sem produção: só consumo + transferência
  const before = totalFood();
  sp.spaceStepHours(s, 24 * 10, now + 10 * DAY);
  assert.ok(totalFood() <= before + 0.001,
    `alimentos não nascem do nada (${before} → ${totalFood()})`);
  // Legado Fase 9: etapas concluídas viram ativos/conhecimento.
  const legacy = spaceState({ era: 7 }).s;
  legacy.world.space.done.push('rede_satelites', 'estacao_orbital', 'base_lunar');
  legacy.spaceMissions = [{ uid: 'm1', missionId: 'satelite_comunicacao', claimed: true }];
  delete legacy.space;
  const migrated = sp.ensureSpace(legacy, now);
  assert.equal(migrated.founded, true);
  assert.ok(migrated.satellites.comunicacao >= 2);
  assert.ok(migrated.satellites.estacao >= 1);
  assert.ok(migrated.explored.lua.knowledge >= 50);
  assert.ok(migrated.tech.done.includes('habitats'));
  assert.ok(migrated.counters.missionsDone >= 1);
});

test('F13 governança interplanetária: impostos, autonomia e regulação', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua');
  colony.pop = 300; colony.housing = 600; colony.balance = 100000;
  sp.setSpaceGovernance(s, { centralization: 'centralizada', taxRate: 25,
    miningRegulation: 'livre', distribution: 'produtividade' }, now);
  const coinsBefore = s.coins;
  sp.spaceStepHours(s, 24 * 30, now + 30 * DAY);
  assert.ok(colony.totalTaxes > 0, 'imposto espacial transferido ao tesouro');
  assert.ok(s.space.finance.taxes > 0);
  assert.ok(Number.isFinite(s.coins) && s.coins !== coinsBefore);
  const satCentral = colony.satisfaction;
  sp.setSpaceGovernance(s, { centralization: 'autonomista', taxRate: 0,
    miningRegulation: 'preservacao', distribution: 'igualitaria' }, now);
  sp.setColonyPolicy(s, colony.id, { autonomy: 90, spec: 'pesquisa' }, now);
  sp.spaceStepHours(s, 24 * 60, now + 90 * DAY);
  assert.ok(colony.satisfaction >= satCentral - 1,
    'autonomia/imposto menor não piora satisfação');
  assert.equal(sp.setSpaceGovernance(s, { taxRate: 99 }, now).governance.taxRate, 35,
    'imposto limitado');
});

test('F13 sociedade extraterrestre agregada e especializações', () => {
  const { s, now } = foundedState();
  const mining = exploredColony(s, now, 'asteroides');
  const research = exploredColony(s, now, 'lua');
  sp.setColonyPolicy(s, mining.id, { spec: 'mineracao' }, now);
  sp.setColonyPolicy(s, research.id, { spec: 'pesquisa' }, now);
  const pointsBefore = s.world.science.points;
  sp.spaceStepHours(s, 24 * 120, now + 120 * DAY);
  for (const colony of [mining, research]) {
    for (const field of ['satisfaction', 'health', 'education', 'culture', 'inequality']) {
      assert.ok(colony[field] >= 0 && colony[field] <= 100,
        `${field} agregado em 0–100: ${colony[field]}`);
    }
  }
  assert.ok(s.world.science.points > pointsBefore, 'pesquisa colonial no pool');
  assert.ok(s.space.counters.minedTotal > 0);
  const panel = sp.spacePanel(s, now);
  assert.ok(panel.populationTotal > 0);
  assert.ok(panel.tips.length >= 0);
});

test('F13 eventos espaciais contextuais espaçados com alternativas', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua');
  sp.launchSatellite(s, 'comunicacao', now);
  // Evento pendente determinístico p/ testar resolução e efeitos.
  s.space.events.pending = { id: 'descoberta_cientifica', at: now, colonyId: colony.id };
  const prestigeBefore = s.space.counters.prestige;
  const resolved = sp.resolveSpaceEvent(s, 'publicar', now);
  assert.equal(resolved.ok, true);
  assert.ok(s.space.counters.prestige > prestigeBefore);
  assert.equal(s.space.events.pending, null);
  assert.equal(sp.resolveSpaceEvent(s, 'publicar', now).ok, false, 'sem evento pendente');
  // Cooldown: evento não nasce em sequência imediata.
  s.space.events.lastAt = now;
  sp.spaceStepHours(s, 24 * 3, now + 3 * DAY);
  assert.equal(s.space.events.pending, null, 'eventos espaçados (cooldown)');
  assert.ok(sp.SPACE_EVENTS.length >= 8);
  for (const event of sp.SPACE_EVENTS) assert.ok(event.options.length >= 2);
});

test('F13 conquistas espaciais no sistema existente', () => {
  const { s, now } = foundedState();
  sp.launchSatellite(s, 'comunicacao', now);
  const achievement = { id: 'a_esp_primeiro_satelite', metric: 'spaceSatellites', target: 1 };
  assert.equal(achievementProgress(s, achievement, now).done, true);
  const coinsBefore = s.coins;
  const claimed = claimAchievement(s, 'a_esp_primeiro_satelite', now);
  assert.equal(claimed.ok, true, JSON.stringify(claimed));
  assert.ok(s.coins > coinsBefore);
  assert.equal(claimAchievement(s, 'a_esp_primeiro_satelite', now).ok, false,
    'recompensa uma vez só');
  assert.equal(sp.spaceMetric(s, 'spaceMultiplanetary'), 0);
});

test('F13 save/migração/recuperação: antigo, adulterado e round-trip', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua', 'Colônia Persistente');
  sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 25 }, now);
  const json = serializeState(s, now);
  const back = deserializeState(json, now);
  assert.equal(back.recovered, false);
  assert.equal(back.state.space.colonies.length, 1);
  assert.equal(back.state.space.colonies[0].name, 'Colônia Persistente');
  assert.equal(back.state.space.routes.length, 1);
  // Save antigo sem state.space migra sem perder a cidade.
  const old = JSON.parse(json);
  delete old.space;
  const migrated = deserializeState(JSON.stringify(old), now);
  assert.equal(migrated.recovered, false);
  assert.ok(migrated.state.space, 'campo aditivo criado');
  assert.equal(migrated.state.buildings.length, s.buildings.length);
  // Save adulterado é normalizado com tetos.
  const tampered = JSON.parse(json);
  tampered.space.colonies[0].pop = 1e12;
  tampered.space.satellites = { comunicacao: 9999 };
  tampered.space.agency.budgetPerDay = 1e12;
  tampered.space.routes.push({ id: 'x', from: 'terra', to: 'inexistente', kind: 'carga' });
  const clean = deserializeState(JSON.stringify(tampered), now).state;
  assert.ok(clean.space.colonies[0].pop <= 200000);
  assert.ok(clean.space.satellites.comunicacao <= 40);
  assert.ok(clean.space.agency.budgetPerDay <= 200000);
  assert.ok(!clean.space.routes.some((r) => r.to === 'inexistente'));
  // JSON corrompido recupera sem travar.
  assert.equal(deserializeState('{quebrado', now).recovered, true);
});

test('F13 offline dentro do teto de 8h, sem duplicar', () => {
  const { s, now } = foundedState();
  const colony = exploredColony(s, now, 'lua');
  sp.startSpaceMission13(s, 'sonda', 'marte', now);
  const later = now + 72 * HOUR; // 3 dias fora: teto de 8h vale
  s.lastSeen = now; s.maxSeen = now; s.lastTick = now;
  const popBefore = colony.pop;
  const result = applyOffline(s, later);
  assert.equal(result.capped, true);
  assert.ok(result.effectiveMs <= 8 * HOUR);
  assert.ok(colony.pop <= popBefore * 1.2 + 5,
    `crescimento offline limitado pelo teto (${popBefore} → ${colony.pop})`);
  const countersAfter = { ...s.space.counters };
  const again = applyOffline(s, later);
  assert.equal(again.elapsedMs, 0, 'segunda chamada não duplica');
  assert.deepEqual(s.space.counters.missionsDone, countersAfter.missionsDone);
});

test('F13 desempenho: tick megacidade+colônias, mapa estelar e simulação longa', () => {
  const { s, now } = foundedState();
  // Megacidade: 200 edifícios agregados + 3 colônias + rotas.
  const types = ['residencia', 'mercado', 'usina', 'escola', 'hospital', 'parque'];
  for (let i = 0; i < 200; i++) {
    s.buildings.push({ id: 1000 + i, type: types[i % types.length],
      x: i % 16, y: Math.floor(i / 16) % 16, level: 3, stored: 0,
      readyAt: now - 1000, placedAt: now - DAY, invested: 1000, rotation: 0,
      specialization: null, region: 'centro' });
  }
  s.population = 5000;
  for (const dest of ['lua', 'marte', 'asteroides']) {
    const colony = exploredColony(s, now, dest);
    sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 40 }, now);
    sp.createSpaceRoute(s, { from: colony.id, to: 'terra', kind: 'carga', capacity: 40 }, now);
  }
  let started = performance.now();
  accrue(s, now + HOUR);
  const tickMs = performance.now() - started;
  started = performance.now();
  const panel = sp.spacePanel(s, now);
  const panelMs = performance.now() - started;
  console.log(`tick megacidade+colônias: ${tickMs.toFixed(1)}ms; painel/mapa estelar: ${panelMs.toFixed(1)}ms`);
  assert.ok(tickMs < 2000, `tick lento: ${tickMs}ms`);
  assert.ok(panelMs < 500, `painel lento: ${panelMs}ms`);
  assert.equal(panel.destinations.length, 8);
  // Simulação longa multiplanetária: 3 anos sem ciclos impossíveis.
  started = performance.now();
  sp.spaceStepHours(s, 24 * 365 * 3, now + 3 * 365 * DAY);
  const longMs = performance.now() - started;
  console.log(`simulação longa 3 anos: ${longMs.toFixed(1)}ms`);
  assert.ok(longMs < 5000);
  for (const colony of s.space.colonies) {
    assert.ok(Number.isFinite(colony.pop) && colony.pop >= 10);
    assert.ok(colony.pop <= colony.housing * 1.15 + 1);
    for (const value of Object.values(colony.stocks)) {
      assert.ok(Number.isFinite(value) && value >= 0 && value <= 1e6);
    }
    assert.ok(colony.satisfaction >= 0 && colony.satisfaction <= 100);
  }
  for (const mining of Object.values(s.space.mining)) {
    assert.ok(mining.reserve >= 0 && Number.isFinite(mining.extracted));
  }
  assert.ok(Number.isFinite(s.coins) && s.coins >= 0, 'tesouro nunca negativo/NaN');
});

// ---------- servidor multiplayer ----------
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
function makeSave({ coins = 500000, estrategicos = 50 } = {}) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - HOUR);
  placeBuilding(s, 'residencia', 1, 1, now - HOUR);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10; s.stock = { raw: 2000, goods: 1000 };
  const save = JSON.parse(serializeState(s, now));
  save.world = { stocks: { alimentos: 500, energia: 100, tech: 50, espacial: estrategicos } };
  return save;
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
  const ov = await api('/api/space/overview', { token });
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
  C = await register('carla@exemplo.com', null); // sem cidade sincronizada
});
after(async () => { server.close(); await app.db.close(); });

test('F13 servidor: versão 1.17.0-beta, schema v18, feature e mapa público', async () => {
  assert.equal(BETA_VERSION, '1.25.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.25.0-beta');
  assert.equal(version.data.features.spaceCooperation, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 25);
  const map = await api('/api/space/map');
  assert.equal(map.status, 200, JSON.stringify(map.data));
  assert.equal(map.data.destinations.length, SPACE_DESTINATIONS_SERVER.length);
  assert.match(map.data.honestyNote, /simuladas/);
  assert.equal((await api('/api/space/overview')).status, 401, 'overview exige login');
  const ov = await overview(A.token);
  assert.ok(ov.me.hasSyncedCity);
  assert.ok(ov.civilizations.every((c) => c.simulated === true),
    'civilizações rotuladas como simuladas');
  assert.ok(ov.planned.length >= 1, 'pendências declaradas, não fingidas');
});

test('F13 multiplayer: projeto conjunto com escrow, idempotência e prestígio', async () => {
  const created = await api('/api/space/projects', { method: 'POST', token: A.token,
    body: { kind: 'estacao_compartilhada', destination: 'orbita',
      title: 'Estação Aurora compartilhada', goalCoins: 30000, durationDays: 30 } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const coinsA = await coinsOf(A.token);
  const contrib = await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 20000, idempotencyKey: 'f13-contrib-a' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(await coinsOf(A.token), coinsA - 20000, 'escrow debitado da cidade');
  // Replay idempotente não debita de novo; chave com outros parâmetros conflita.
  const replay = await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 20000, idempotencyKey: 'f13-contrib-a' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), coinsA - 20000);
  const conflict = await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 999, idempotencyKey: 'f13-contrib-a' } });
  assert.equal(conflict.status, 409);
  // Sem cidade sincronizada não contribui.
  const noCity = await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: C.token, body: { coins: 100 } });
  assert.equal(noCity.status, 409);
  // Bruno completa a meta: prestígio proporcional, sem moeda criada.
  const coinsB = await coinsOf(B.token);
  const done = await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: B.token,
      body: { coins: 10000, resource: 'estrategicos', qty: 5,
        idempotencyKey: 'f13-contrib-b' } });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.completed, true);
  assert.equal(done.data.awards.length, 2);
  const shareSum = done.data.awards.reduce((s, a) => s + a.sharePct, 0);
  assert.ok(Math.abs(shareSum - 100) < 0.1, 'fatias somam 100%');
  assert.equal(await coinsOf(B.token), coinsB - 10000);
  const ovA = await overview(A.token);
  assert.ok(ovA.me.prestige > 0, 'prestígio distribuído');
  const project = ovA.projects.find((p) => p.id === projectId);
  assert.equal(project.status, 'completed');
  assert.equal(project.contributors.length, 2, 'propriedade/contribuição claras');
});

test('F13 multiplayer: cancelamento e vencimento devolvem escrow integral', async () => {
  const created = await api('/api/space/projects', { method: 'POST', token: A.token,
    body: { kind: 'ciencia_conjunta', destination: 'lua',
      title: 'Ciência lunar conjunta', goalCoins: 100000, durationDays: 30 } });
  const projectId = created.data.project.id;
  const coinsB = await coinsOf(B.token);
  await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: B.token, body: { coins: 7000 } });
  assert.equal(await coinsOf(B.token), coinsB - 7000);
  const forbidden = await api(`/api/space/projects/${projectId}/cancel`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(forbidden.status, 403, 'só o dono cancela');
  const cancelled = await api(`/api/space/projects/${projectId}/cancel`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(await coinsOf(B.token), coinsB, 'escrow devolvido integralmente');
  // Vencimento: força ends_at no passado e o overview expira com devolução.
  const created2 = await api('/api/space/projects', { method: 'POST', token: A.token,
    body: { kind: 'competicao_cientifica', destination: 'marte',
      title: 'Corrida científica a Marte', goalCoins: 100000, durationDays: 30 } });
  const project2 = created2.data.project.id;
  const coinsA = await coinsOf(A.token);
  await api(`/api/space/projects/${project2}/contribute`,
    { method: 'POST', token: A.token, body: { coins: 4000 } });
  await app.db.run('UPDATE space_projects SET ends_at = ? WHERE id = ?',
    [Date.now() - 1000, project2]);
  const ov = await overview(A.token);
  assert.equal(ov.projects.find((p) => p.id === project2).status, 'expired');
  assert.equal(await coinsOf(A.token), coinsA, 'vencimento devolve escrow');
});

test('F13 multiplayer: acordos entre jogadores e com civilização simulada', async () => {
  const ov = await overview(A.token);
  const civ = ov.civilizations[0];
  const civAgreement = await api('/api/space/agreements',
    { method: 'POST', token: A.token,
      body: { kind: 'exploracao', destination: 'asteroides',
        counterpartyType: 'civ', counterpartyId: civ.id, durationDays: 90 } });
  assert.equal(civAgreement.status, 201, JSON.stringify(civAgreement.data));
  assert.equal(civAgreement.data.agreement.status, 'active');
  assert.equal(civAgreement.data.agreement.counterpartySimulated, true);
  const proposal = await api('/api/space/agreements',
    { method: 'POST', token: A.token,
      body: { kind: 'parceria', destination: 'lua',
        counterpartyType: 'player', counterpartyId: B.user.id, durationDays: 90 } });
  assert.equal(proposal.status, 201);
  const agreementId = proposal.data.agreement.id;
  assert.equal(proposal.data.agreement.status, 'pending');
  const wrongAccept = await api(`/api/space/agreements/${agreementId}/accept`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(wrongAccept.status, 403, 'só a contraparte aceita');
  const prestigeB = (await overview(B.token)).me.prestige;
  const accepted = await api(`/api/space/agreements/${agreementId}/accept`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.agreement.status, 'active');
  assert.ok((await overview(B.token)).me.prestige > prestigeB);
  const ended = await api(`/api/space/agreements/${agreementId}/end`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(ended.data.agreement.status, 'ended', 'encerrar sem penalidade');
});

test('F13 multiplayer: comércio espacial com escrow, taxa e conservação', async () => {
  const ovA = await overview(A.token);
  const estrategicosA = ovA.me.estrategicos;
  const coinsA = await coinsOf(A.token);
  const coinsB = await coinsOf(B.token);
  const created = await api('/api/space/trades', { method: 'POST', token: A.token,
    body: { resource: 'estrategicos', qty: 10, priceCoins: 10000,
      idempotencyKey: 'f13-trade-a' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const tradeId = created.data.trade.id;
  assert.equal((await overview(A.token)).me.estrategicos, estrategicosA - 10,
    'estoque em escrow');
  const selfBuy = await api(`/api/space/trades/${tradeId}/buy`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(selfBuy.status, 400, 'não compra a própria oferta');
  const bought = await api(`/api/space/trades/${tradeId}/buy`,
    { method: 'POST', token: B.token, body: { idempotencyKey: 'f13-buy-b' } });
  assert.equal(bought.status, 200, JSON.stringify(bought.data));
  assert.equal(bought.data.feeCoins, 200, 'taxa de 2% transparente');
  assert.equal(await coinsOf(B.token), coinsB - 10000);
  assert.equal(await coinsOf(A.token), coinsA + 9800, 'vendedor recebe líquido');
  assert.equal((await overview(B.token)).me.estrategicos, 50 - 5 + 10,
    'estoque transferido sem duplicação');
  // Cancelamento devolve escrow.
  const created2 = await api('/api/space/trades', { method: 'POST', token: A.token,
    body: { resource: 'estrategicos', qty: 5, priceCoins: 5000 } });
  const trade2 = created2.data.trade.id;
  const before = (await overview(A.token)).me.estrategicos;
  const cancelled = await api(`/api/space/trades/${trade2}/cancel`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal((await overview(A.token)).me.estrategicos, before + 5);
});

test('F13 servidor: ranking opt-in, admin, backup v9 e desempenho', async () => {
  await api('/api/space/ranking-opt-in', { method: 'PUT', token: A.token,
    body: { optIn: true } });
  const ovB = await overview(B.token);
  assert.ok(ovB.ranking.some((r) => r.userId === A.user.id), 'opt-in aparece');
  assert.ok(!ovB.ranking.some((r) => r.userId === B.user.id),
    'sem opt-in não aparece (privacidade)');
  const adminOv = await api('/api/admin/space/overview', { token: adminToken });
  assert.equal(adminOv.status, 200, JSON.stringify(adminOv.data));
  assert.ok(adminOv.data.counts.projectsCompleted >= 1);
  assert.equal((await api('/api/admin/space/overview', { token: A.token })).status, 403);
  for (const table of ['space_projects', 'space_contributions', 'space_agreements',
    'space_trades', 'space_history', 'space_profiles']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  assert.ok(BACKUP_TABLES.indexOf('space_projects')
    < BACKUP_TABLES.indexOf('space_contributions'), 'pai antes do filho');
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.ok(backup.counts.space_projects >= 1);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const projects = await fresh.all('SELECT id FROM space_projects');
  assert.equal(projects.length, backup.counts.space_projects);
  const migrations = await fresh.all('SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  await fresh.close();
  const started = Date.now();
  await overview(A.token);
  const elapsed = Date.now() - started;
  console.log(`overview cooperação espacial: ${elapsed}ms`);
  assert.ok(elapsed < 2000, `overview lento: ${elapsed}ms`);
});

test('F13 servidor: exclusão de conta devolve escrow e encerra acordos', async () => {
  const D = await register('diego@exemplo.com');
  const created = await api('/api/space/projects', { method: 'POST', token: D.token,
    body: { kind: 'colonizacao_coletiva', destination: 'lua',
      title: 'Colônia coletiva Aurora', goalCoins: 100000, durationDays: 30 } });
  const projectId = created.data.project.id;
  const coinsA = await coinsOf(A.token);
  await api(`/api/space/projects/${projectId}/contribute`,
    { method: 'POST', token: A.token, body: { coins: 6000 } });
  assert.equal(await coinsOf(A.token), coinsA - 6000);
  const del = await api('/api/me', { method: 'DELETE', token: D.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  assert.equal(await coinsOf(A.token), coinsA,
    'contribuinte recebe escrow de volta na exclusão do dono');
  const ov = await overview(A.token);
  assert.equal(ov.projects.find((p) => p.id === projectId).status, 'cancelled');
});
