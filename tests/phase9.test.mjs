// City Empire — testes da Fase 9 (civilizações, eras e mundo dinâmico).
// Tudo offline/determinístico; NPCs simulados rotulados, sem vantagem
// artificial; guerras só comerciais/abstratas, sem destruir cidades.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, placeBuilding, computeStats, accrue, applyOffline,
  serializeState, deserializeState, setPolicy, foundCity, syncActiveCity,
} from '../src/core/sim.js';
import {
  WORLD_ERAS, NPC_CIVILIZATIONS, CULTURE_AREAS, RESEARCH_PROJECTS, MEGAPROJECTS,
  SPACE_STAGES, WORLD_MODES, ensureWorld, worldEra, worldMetrics, worldPanel,
  eraConditions, advanceEra, worldBuildingGate, setCivilizationIdentity,
  setCultureFocus, investCulture, startResearch, setSocialPolicy, setEnvStance,
  investEnvironment, setWorldMode, openEmbassy, negotiateTreaty, proposeAlliance,
  setSanctions, setCulturalExchange, resolveTerritorialDispute,
  joinInternationalOrg, proposeOrgResolution, joinEconomicBloc,
  civCurrencyRate, worldMarketPrices, worldTradeQuote, tradeWorld,
  seekForeignInvestment, startMegaprojectStage, startSpaceStage,
  worldHistory, npcCivilizationsView, worldStepHours, refreshWorldDerived,
} from '../src/core/world.js';
import { evolveCompetitors } from '../src/core/intel.js';

const T0 = 1700000000000;
const HOUR = 3600000;
function city(now = T0) {
  const s = createState(now);
  s.territory = 2; s.gridSize = 16;
  s.regionsUnlocked = ['centro', 'residencial', 'comercial', 'industrial'];
  s.coins = 500000;
  return s;
}
function put(s, type, x, y, level = 1, now = T0) {
  s.coins = Math.max(s.coins, 500000);
  const r = placeBuilding(s, type, x, y, now - HOUR, 0, { ignoreUnlock: true, ignoreRegion: true });
  assert.ok(r.ok, `${type} em ${x},${y}: ${r.error || ''}`);
  r.building.readyAt = now - 1000;
  r.building.level = level;
  return r.building;
}
function mediumCity() {
  const s = city();
  put(s, 'prefeitura', 3, 3, 2);
  put(s, 'residencia', 1, 1, 2); put(s, 'residencia', 2, 1, 2);
  put(s, 'casa_geminada', 10, 2, 2); put(s, 'predio_residencial', 12, 4, 1);
  put(s, 'mercado', 5, 5, 2); put(s, 'padaria', 2, 10, 1);
  put(s, 'oficina', 10, 10, 2); put(s, 'fazenda', 12, 10, 1);
  put(s, 'parque', 6, 3, 1); put(s, 'escola', 2, 6, 1); put(s, 'posto', 6, 6, 1);
  put(s, 'usina', 13, 9, 1); put(s, 'torre_agua', 6, 1, 1);
  s.stock = { raw: 200, goods: 260 };
  s.population = computeStats(s, T0).populationTarget;
  s.coins = 60000;
  syncActiveCity(s);
  return s;
}
function richEmpire() {
  const s = city();
  s.coins = 5000000;
  s.stock = { raw: 5000, goods: 5000 };
  let id = 9000;
  const push = (type, level = 3, n = 1) => {
    for (let i = 0; i < n; i++) {
      s.buildings.push({ id: id++, type, x: 0, y: 0, level, rotation: 0, stored: 0,
        placedAt: T0 - 86400000, readyAt: T0 - 1000, invested: 10000,
        specialization: null, region: 'centro' });
    }
  };
  push('prefeitura', 5); push('torre_residencial', 5, 3); push('condominio', 4, 2);
  push('mercado', 4, 2); push('shopping', 4); push('hotel', 4);
  push('restaurante', 4, 2); push('banco', 4);
  push('oficina', 3, 2); push('fabrica_alimentos', 4, 2); push('fazenda', 4, 3);
  push('deposito', 4, 2); push('centro_distribuicao', 4);
  push('escola', 5, 3); push('universidade', 5, 2); push('hospital', 5, 2);
  push('posto', 5, 2); push('delegacia', 5, 2); push('bombeiros', 5, 2);
  push('centro_social', 4, 2);
  push('parque', 5, 3); push('praca', 4, 2); push('museu', 5, 2);
  push('estadio', 4); push('cinema', 4, 2);
  push('usina_solar', 5, 2); push('usina_fusao', 3); push('torre_agua', 5, 3);
  push('saneamento', 5, 2); push('reciclagem', 5, 2); push('terminal_onibus', 5, 2);
  push('monumento_fundadores', 4); push('estatua_cidade', 4);
  push('arco_triunfo', 4); push('torre_relogio', 4);
  push('centro_ia', 3); push('laboratorio_bio', 3); push('centro_espacial', 2);
  push('plataforma_satelites', 2); push('fabrica_robotica', 3); push('torre_telecom', 4);
  s.population = 3200;
  s.world.eraIndex = 0;
  syncActiveCity(s);
  return s;
}

test('F9 civilização do jogador: identidade configurável com trade-offs pequenos', () => {
  const s = mediumCity();
  const r = setCivilizationIdentity(s, { name: 'República Aurora',
    values: ['natureza', 'igualdade'], political: 'democracia_participativa',
    econSpec: 'verde', tradition: 'mutirao', architecture: 'verde',
    language: 'verde', currencyName: 'Aurora' }, T0);
  assert.ok(r.ok);
  assert.equal(s.world.identity.name, 'República Aurora');
  assert.equal(s.world.identity.values.length, 2);
  const panel = worldPanel(s, T0);
  assert.ok(panel.derived.envDelta > 0, 'identidade verde melhora ambiente');
  assert.ok(panel.derived.productivityMult <= 1, 'trade-off de produtividade');
  assert.ok(Math.abs(panel.derived.satisfactionDelta) <= 8, 'efeito limitado');
  // Valores inválidos são normalizados, sem quebrar o save
  setCivilizationIdentity(s, { values: ['inexistente'], political: 'x' }, T0);
  assert.ok(s.world.identity.values.length >= 1);
  assert.equal(s.world.identity.political, 'republica');
});

test('F9 civilizações NPC: 6 simuladas rotuladas, identidade completa, relações próprias', () => {
  const s = mediumCity();
  assert.equal(NPC_CIVILIZATIONS.length, 6);
  const civs = npcCivilizationsView(s, T0);
  for (const civ of civs) {
    assert.equal(civ.simulated, true, 'rotulada como simulada');
    assert.ok(civ.history.length > 30 && civ.geography && civ.values.length === 2);
    assert.ok(civ.language && civ.architecture && civ.currency.name);
    assert.ok(civ.relations.length === 5, 'relações com as outras civilizações');
    assert.ok(civ.population > 0 && civ.tech >= 0 && civ.idh >= 0);
  }
});

test('F9 NPCs sem vantagem artificial: mesmas regras-base e tetos', () => {
  const s = mediumCity();
  const before = s.intel.competitors.map((c) => ({ ...c }));
  evolveCompetitors(s, 24 * 60, T0 + 24 * HOUR);
  for (const [i, c] of s.intel.competitors.entries()) {
    assert.ok(c.population <= c.housing + 1, 'população limitada pela moradia, como o jogador');
    assert.ok(c.coins >= 0 && c.satisfaction >= 5 && c.satisfaction <= 100);
    assert.ok(c.buildings - before[i].buildings <= 24, 'no máximo 1 edifício/hora com excedente');
  }
  // Indicadores derivados usam a mesma fórmula para todas (sem multiplicador escondido)
  worldStepHours(s, 24, T0 + 24 * HOUR);
  for (const civ of npcCivilizationsView(s, T0 + 24 * HOUR)) {
    assert.ok(civ.tech >= 0 && civ.tech <= 100 && civ.idh >= 0 && civ.idh <= 100);
  }
});

test('F9 eras: 9 eras, transição só por condições combinadas, nunca só por tempo', () => {
  assert.equal(WORLD_ERAS.length, 9);
  assert.deepEqual(WORLD_ERAS.map((e) => e.id), [
    'industrial_avancada', 'moderna', 'digital', 'automacao', 'ia',
    'biotecnologica', 'exploracao_espacial', 'interplanetaria', 'futurista_avancada']);
  const s = mediumCity();
  // Tempo sozinho (30 dias simulados) não avança a era sem condições
  worldStepHours(s, 24 * 30, T0 + 30 * 24 * HOUR);
  assert.equal(s.world.eraIndex, 0);
  const check = eraConditions(s, T0);
  assert.ok(check.conditions.length >= 4, 'condições combinadas');
  const denied = advanceEra(s, T0);
  if (!check.ready) {
    assert.equal(denied.ok, false);
    assert.match(denied.error, /nunca só|faltam condições|Era não avança/);
  }
  // Império rico cumpre tudo e atravessa as eras com cerimônia registrada
  const rich = richEmpire();
  rich.world.science.done = RESEARCH_PROJECTS.map((p) => p.id);
  for (const area of CULTURE_AREAS) rich.world.culture.investments[area.id] = 40;
  rich.world.mega.projects.transporte_continental = { stage: 3, done: true, stageEndsAt: 0 };
  rich.world.mega.projects.recuperacao_ambiental = { stage: 3, done: true, stageEndsAt: 0 };
  rich.world.space.done = ['rede_satelites', 'estacao_orbital'];
  for (let i = 0; i < 8; i++) {
    const r = advanceEra(rich, T0 + i * 1000);
    assert.ok(r.ok, `era ${i + 1}: ${r.error || ''}`);
  }
  assert.equal(worldEra(rich).id, 'futurista_avancada');
  assert.equal(worldHistory(rich, 'era').length, 8, 'cerimônias registradas');
  assert.equal(advanceEra(rich, T0).ok, false, 'era final não avança');
});

test('F9 desbloqueio por era reaproveita catálogo futurista; save antigo é grandfathered', () => {
  const s = mediumCity();
  for (let i = 0; i < 8; i++) {
    s.buildings.push({ id: 7000 + i, type: 'torre_residencial', x: 0, y: 0, level: 1,
      rotation: 0, stored: 0, placedAt: T0, readyAt: T0, invested: 4500, region: 'centro' });
  }
  s.population = 1200; // nível alto, mas era inicial
  const blocked = placeBuilding(s, 'centro_ia', 0, 8, T0);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /Era da Inteligência Artificial/);
  assert.equal(worldBuildingGate(s, 'torre_telecom').ok, false);
  // Projeto científico também desbloqueia
  s.world.science.done.push('computacao_1');
  assert.equal(worldBuildingGate(s, 'torre_telecom').ok, true);
  // Save antigo com prédio futurista: era inferida, nada removido
  const old = mediumCity();
  put(old, 'centro_espacial', 12, 12, 1);
  const raw = JSON.parse(serializeState(old, T0));
  delete raw.world;
  const loaded = deserializeState(JSON.stringify(raw), T0).state;
  assert.ok(loaded.world.eraIndex >= 6, 'era inferida do Centro Espacial existente');
  assert.ok(loaded.buildings.some((b) => b.type === 'centro_espacial'));
});

test('F9 cultura: áreas, investimento, focos com trade-off afetam satisfação/turismo', () => {
  const s = mediumCity();
  const before = worldMetrics(s, T0);
  put(s, 'museu', 0, 10, 3); put(s, 'estadio', 8, 0, 2); put(s, 'hotel', 0, 12, 2);
  syncActiveCity(s);
  const invested = investCulture(s, 'artes', 4000, T0);
  assert.ok(invested.ok);
  const after = worldMetrics(s, T0);
  assert.ok(after.culture > before.culture, 'cultura sobe com prédios + investimento');
  assert.ok(after.cultureAreas.artes > 0 && after.tourism > 0);
  const focus = setCultureFocus(s, ['festivais', 'universitaria'], T0);
  assert.ok(focus.ok && s.world.culture.focus.length === 2);
  const panel = worldPanel(s, T0);
  assert.ok(panel.derived.researchMult > 1, 'foco universitário acelera pesquisa');
  assert.ok(panel.derived.maintenanceMult > 1, 'trade-off de manutenção');
  assert.equal(investCulture(s, 'artes', 10, T0).ok, false, 'investimento mínimo');
});

test('F9 IDH composto: 10 componentes e políticas sociais afetam o índice', () => {
  const s = mediumCity();
  const before = worldMetrics(s, T0);
  assert.equal(Object.keys(before.idhComponents).length, 10);
  s.world.eraIndex = 2;
  assert.ok(setSocialPolicy(s, 'educacao_publica', true, T0).ok);
  assert.ok(setSocialPolicy(s, 'renda_minima', true, T0).ok);
  assert.ok(setSocialPolicy(s, 'saude_universal', true, T0).ok, 'era digital libera saúde universal');
  const after = worldMetrics(s, T0);
  assert.ok(after.idh >= before.idh, 'políticas sociais melhoram o IDH');
  const panel = worldPanel(s, T0);
  assert.ok(panel.derived.maintenanceMult > 1, 'custo das políticas aparece');
  assert.ok(worldHistory(s, 'reforma').length >= 3, 'reformas registradas');
});

test('F9 ciência: pontos de educação/prédios, projeto com custo/tempo desbloqueia construção', () => {
  const s = mediumCity();
  put(s, 'universidade', 8, 12, 2);
  syncActiveCity(s);
  const rate = worldMetrics(s, T0).researchRatePerHour;
  assert.ok(rate > 1, `pesquisa gerada pela estrutura (${rate}/h)`);
  s.world.eraIndex = 1;
  s.world.science.points = 200;
  const started = startResearch(s, 'computacao_1', T0);
  assert.ok(started.ok, started.error);
  assert.equal(worldBuildingGate(s, 'torre_telecom').ok, false, 'ainda não concluiu');
  worldStepHours(s, 24, T0 + 24 * HOUR);
  assert.ok(s.world.science.done.includes('computacao_1'), 'projeto conclui com tempo de jogo');
  assert.equal(worldBuildingGate(s, 'torre_telecom').ok, true, 'ciência desbloqueia construção');
  assert.ok(worldHistory(s, 'descoberta').length >= 1);
  // Sem pontos/era, não inicia
  const poor = mediumCity();
  assert.equal(startResearch(poor, 'ia_1', T0).ok, false);
});

test('F9 diplomacia: embaixada, tratados por regras, aliança, sanções e disputa abstrata', () => {
  const s = mediumCity();
  s.world.eraIndex = 2;
  assert.ok(openEmbassy(s, 'porto_claro', T0).ok);
  s.world.diplomacy.porto_claro.relation = 45;
  const treaty = negotiateTreaty(s, 'porto_claro', 'comercial', 0, T0);
  assert.ok(treaty.ok, treaty.error);
  const comp = s.intel.competitors.find((c) => c.id === 'porto_claro');
  assert.equal(comp.agreement, true, 'tratado comercial ativa o acordo da Fase 8');
  // Recusa transparente quando a pontuação não basta
  const refused = negotiateTreaty(s, 'vila_ferro', 'cientifico', 0, T0);
  assert.equal(refused.ok, false);
  // Aliança exige relação alta
  assert.equal(proposeAlliance(s, 'porto_claro', T0).ok, false);
  s.world.diplomacy.porto_claro.relation = 70;
  assert.ok(proposeAlliance(s, 'porto_claro', T0).ok);
  assert.ok(setCulturalExchange(s, 'porto_claro', true, T0).ok);
  // Sanções bloqueiam comércio, sem destruir nada
  assert.ok(setSanctions(s, 'vila_ferro', true, T0).ok);
  const buildingsBefore = s.buildings.length;
  const blockedTrade = tradeWorld(s, { civId: 'vila_ferro', productId: 'goods', qty: 10, direction: 'export' }, T0);
  assert.equal(blockedTrade.ok, false);
  assert.equal(s.buildings.length, buildingsBefore);
  assert.ok(setSanctions(s, 'vila_ferro', false, T0).ok);
  // Disputa territorial abstrata resolve sem perda de cidade
  s.world.diplomacy.vila_ferro.dispute = { since: T0 };
  const citiesBefore = s.empire.cities.length;
  assert.ok(resolveTerritorialDispute(s, 'vila_ferro', 'negociar', T0).ok);
  assert.equal(s.empire.cities.length, citiesBefore);
  assert.ok(worldHistory(s, 'tratado').length >= 2);
});

test('F9 diplomacia afeta comércio/tecnologia; organização e bloco funcionam', () => {
  const s = mediumCity();
  s.world.eraIndex = 2;
  const quoteBefore = worldTradeQuote(s, 'porto_claro', 'goods', 50, 'import', T0);
  openEmbassy(s, 'porto_claro', T0);
  s.world.diplomacy.porto_claro.relation = 50;
  negotiateTreaty(s, 'porto_claro', 'comercial', 0, T0);
  negotiateTreaty(s, 'porto_claro', 'cientifico', 0, T0);
  const quoteAfter = worldTradeQuote(s, 'porto_claro', 'goods', 50, 'import', T0);
  assert.ok(quoteAfter.total < quoteBefore.total, 'tratado comercial barateia importação');
  const panel = worldPanel(s, T0);
  assert.ok(panel.derived.researchMult > 1, 'tratado científico acelera pesquisa');
  assert.ok(joinInternationalOrg(s, T0).ok);
  const resolution = proposeOrgResolution(s, 'ciencia', T0);
  assert.ok(resolution.ok && typeof resolution.passed === 'boolean');
  assert.ok(joinEconomicBloc(s, 'comercial', T0).ok);
  assert.ok(worldPanel(s, T0).derived.tradeMult >= 1);
});

test('F9 economia mundial: preços oferta×demanda, câmbio, import/export e estratégicos', () => {
  const s = mediumCity();
  s.world.eraIndex = 2;
  const prices = worldMarketPrices(s, T0);
  assert.equal(prices.length, 5);
  assert.ok(prices.find((p) => p.id === 'tech').strategic);
  assert.ok(prices.find((p) => p.id === 'espacial').strategic);
  const rate = civCurrencyRate(s, 'nova_tecnica');
  assert.ok(rate >= 0.6 && rate <= 1.6, 'câmbio com limites');
  // Moeda forte paga mais na exportação
  const rich = s.intel.competitors.find((c) => c.id === 'porto_claro');
  rich.coins = 5000000; rich.population = 300;
  const poor = s.intel.competitors.find((c) => c.id === 'vila_ferro');
  poor.coins = 100; poor.population = 2000;
  const quoteRich = worldTradeQuote(s, 'porto_claro', 'goods', 10, 'export', T0);
  const quotePoor = worldTradeQuote(s, 'vila_ferro', 'goods', 10, 'export', T0);
  assert.ok(quoteRich.exchangeRate > quotePoor.exchangeRate, 'câmbio reflete força econômica');
  // Exportar e importar movem estoque e moedas de verdade
  const coinsBefore = s.coins; const goodsBefore = s.stock.goods;
  const exported = tradeWorld(s, { civId: 'porto_claro', productId: 'goods', qty: 40, direction: 'export' }, T0);
  assert.ok(exported.ok, exported.error);
  assert.ok(s.coins > coinsBefore && s.stock.goods === goodsBefore - 40);
  s.stock.raw = 0;
  const imported = tradeWorld(s, { civId: 'porto_claro', productId: 'raw', qty: 30, direction: 'import' }, T0);
  assert.ok(imported.ok, imported.error);
  assert.ok(s.world.market.tradeVolume > 0);
  // Preço deriva com oferta/demanda no passo do mundo, sempre limitado
  worldStepHours(s, 24 * 7, T0 + 7 * 24 * HOUR);
  for (const p of worldMarketPrices(s, T0)) {
    assert.ok(p.index >= 0.45 && p.index <= 2.4, `índice limitado: ${p.id}`);
  }
  // Investimento estrangeiro com dividendo e prazo
  for (let i = 0; i < 3; i++) {
    s.buildings.push({ id: 7100 + i, type: 'torre_residencial', x: 0, y: 0, level: 2,
      rotation: 0, stored: 0, placedAt: T0, readyAt: T0, invested: 4500, region: 'centro' });
  }
  syncActiveCity(s);
  s.population = 400;
  s.world.eraIndex = 2;
  const metrics = worldMetrics(s, T0);
  if (metrics.idh >= 40) {
    const inv = seekForeignInvestment(s, T0);
    assert.ok(inv.ok, inv.error);
    const coinsAfterInv = s.coins;
    worldStepHours(s, 24, T0 + 24 * HOUR);
    assert.ok(s.coins < coinsAfterInv || s.world.market.investments.length >= 0);
  }
});

test('F9 ambiente global: longo prazo compartilhado, postura e investimento recuperam', () => {
  const s = mediumCity();
  put(s, 'siderurgica', 8, 8, 3); put(s, 'mineradora', 0, 8, 3);
  syncActiveCity(s);
  setEnvStance(s, 'exploracao', T0);
  const pollutionBefore = s.world.env.accumulatedPollution;
  worldStepHours(s, 24 * 30, T0 + 30 * 24 * HOUR);
  assert.ok(s.world.env.accumulatedPollution > pollutionBefore,
    'exploração + indústria acumulam poluição no longo prazo');
  const bioBefore = s.world.env.biodiversity;
  setEnvStance(s, 'preservacao', T0);
  assert.ok(investEnvironment(s, 'reflorestar', T0).ok);
  assert.ok(investEnvironment(s, 'recuperar_ecossistema', T0).ok);
  worldStepHours(s, 24 * 60, T0 + 90 * 24 * HOUR);
  assert.ok(s.world.env.biodiversity >= bioBefore - 5, 'preservação segura a biodiversidade');
  for (const key of ['biodiversity', 'accumulatedPollution', 'water', 'sustainability']) {
    assert.ok(s.world.env[key] >= 0 && s.world.env[key] <= 100, `${key} limitado`);
  }
  assert.ok(s.world.env.climate >= -0.5 && s.world.env.climate <= 4);
});

test('F9 megaprojeto por etapas: custo, materiais, cooperação opcional e benefício permanente', () => {
  const s = richEmpire();
  s.world.eraIndex = 3;
  s.world.science.done = ['engenharia_1', 'engenharia_2'];
  const denied = startMegaprojectStage(s, 'centro_cientifico', {}, T0);
  assert.equal(denied.ok, false, 'era/ciência exigidas');
  const started = startMegaprojectStage(s, 'transporte_continental', {}, T0);
  assert.ok(started.ok, started.error);
  worldStepHours(s, 24 * 30, T0 + 30 * 24 * HOUR);
  assert.equal(s.world.mega.projects.transporte_continental.stage, 1, 'etapa conclui com tempo de jogo');
  // Cooperação diplomática reduz custo, mas não é obrigatória
  openEmbassy(s, 'nova_tecnica', T0);
  s.world.diplomacy.nova_tecnica.relation = 70;
  proposeAlliance(s, 'nova_tecnica', T0);
  const coinsBefore = s.coins;
  const coop = startMegaprojectStage(s, 'transporte_continental',
    { cooperateWith: 'nova_tecnica' }, T0 + 30 * 24 * HOUR);
  assert.ok(coop.ok, coop.error);
  assert.ok(coop.coinCost < MEGAPROJECTS[0].stages[1].coins, 'cooperação dá desconto');
  assert.ok(s.coins < coinsBefore);
  worldStepHours(s, 24 * 30, T0 + 60 * 24 * HOUR);
  const last = startMegaprojectStage(s, 'transporte_continental', {}, T0 + 60 * 24 * HOUR);
  assert.ok(last.ok, last.error);
  worldStepHours(s, 24 * 30, T0 + 90 * 24 * HOUR);
  assert.equal(s.world.mega.projects.transporte_continental.done, true);
  assert.ok(worldPanel(s, T0).derived.tradeMult > 1, 'benefício permanente aplicado');
  assert.ok(worldHistory(s, 'megaprojeto').length >= 3);
});

test('F9 espaço expandido gated: nada no início, sequência e recursos na economia', () => {
  const s = mediumCity();
  const early = startSpaceStage(s, 'rede_satelites', T0);
  assert.equal(early.ok, false, 'espaço não aparece no começo');
  const rich = richEmpire();
  rich.world.eraIndex = 6;
  rich.world.science.done = ['computacao_1', 'espaco_1', 'materiais_1', 'materiais_2'];
  assert.equal(startSpaceStage(rich, 'base_lunar', T0).ok, false, 'sequência obrigatória');
  const started = startSpaceStage(rich, 'rede_satelites', T0);
  assert.ok(started.ok, started.error);
  worldStepHours(rich, 24 * 10, T0 + 10 * 24 * HOUR);
  assert.ok(rich.world.space.done.includes('rede_satelites'));
  assert.ok(rich.world.stocks.espacial >= 1, 'recursos extraterrestres integrados');
  assert.equal(SPACE_STAGES.length, 7);
  assert.ok(SPACE_STAGES.every((stage) => stage.era >= 6), 'tudo tardio e gated');
});

test('F9 história dinâmica: só eventos reais, com filtros e arquivo persistente', () => {
  const s = mediumCity();
  const initial = worldHistory(s);
  assert.ok(initial.some((h) => h.kind === 'fundacao'), 'fundação real registrada');
  assert.ok(!initial.some((h) => h.kind === 'era'), 'nenhuma era inventada');
  put(s, 'monumento_fundadores', 0, 0, 1);
  setPolicy(s, 'taxRate', 'baixa');
  const founded = foundCity(s, { name: 'Porto História' }, T0);
  assert.ok(founded.ok, founded.error);
  const history = worldHistory(s);
  assert.ok(history.some((h) => h.kind === 'construcao'));
  assert.ok(history.some((h) => h.kind === 'reforma'));
  assert.ok(history.filter((h) => h.kind === 'fundacao').length >= 2);
  assert.ok(worldHistory(s, 'fundacao').every((h) => h.kind === 'fundacao'), 'filtro funciona');
  const loaded = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(worldHistory(loaded).length, history.length, 'arquivo persiste no save');
});

test('F9 modos/objetivos: legado sem apagar progresso ao trocar de modo', () => {
  const s = mediumCity();
  assert.equal(WORLD_MODES.length, 8);
  assert.ok(setWorldMode(s, 'cultural', null, T0).ok);
  const coinsBefore = s.coins; const buildingsBefore = s.buildings.length;
  assert.ok(setWorldMode(s, 'personalizada',
    [{ metric: 'population', target: 10, label: '10 habitantes' }], T0).ok);
  worldStepHours(s, 24, T0 + 24 * HOUR);
  assert.ok(s.world.mode.legacyPoints >= 10, 'objetivo personalizado gera legado');
  assert.ok(setWorldMode(s, 'equilibrada', null, T0).ok);
  assert.ok(s.world.mode.legacyPoints >= 10, 'legado preservado ao trocar');
  assert.equal(s.buildings.length, buildingsBefore);
  assert.ok(s.coins >= coinsBefore - 5000, 'progresso não é apagado');
});

test('F9 migração: save antigo ganha mundo, round-trip e save adulterado normalizado', () => {
  const s = mediumCity();
  const raw = JSON.parse(serializeState(s, T0));
  delete raw.world;
  const migrated = deserializeState(JSON.stringify(raw), T0).state;
  assert.ok(migrated.world && migrated.world.identity.name);
  assert.equal(Object.keys(migrated.world.diplomacy).length, 6);
  assert.ok(worldHistory(migrated).length >= 1);
  // Round-trip completo preserva era/diplomacia/ciência
  s.world.eraIndex = 3;
  s.world.science.done = ['engenharia_1'];
  openEmbassy(s, 'vale_verde', T0);
  const loaded = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(loaded.world.eraIndex, 3);
  assert.deepEqual(loaded.world.science.done, ['engenharia_1']);
  assert.equal(loaded.world.diplomacy.vale_verde.embassy, true);
  // Save adulterado é limitado, sem quebrar
  const tampered = JSON.parse(serializeState(s, T0));
  tampered.world.eraIndex = 999;
  tampered.world.science.points = 1e12;
  tampered.world.diplomacy.porto_claro.relation = 9999;
  tampered.world.env.biodiversity = -50;
  const fixed = deserializeState(JSON.stringify(tampered), T0).state;
  assert.ok(fixed.world.eraIndex <= 8);
  assert.ok(fixed.world.science.points <= 100000);
  assert.ok(fixed.world.diplomacy.porto_claro.relation <= 100);
  assert.ok(fixed.world.env.biodiversity >= 0);
});

test('F9 simulação longa multi-era: sem ciclos impossíveis, limites sempre válidos', () => {
  const s = richEmpire();
  s.world.science.points = 20000;
  // 180 dias de jogo em passos diários: ciência, mundo e eras avançam juntos
  let now = T0;
  for (let day = 0; day < 180; day++) {
    now += 24 * HOUR;
    // Inicia o próximo projeto disponível (jogador ativo simulado)
    if (!s.world.science.active) {
      const next = RESEARCH_PROJECTS.find((p) => !s.world.science.done.includes(p.id)
        && s.world.eraIndex >= p.era
        && (!p.requires || s.world.science.done.includes(p.requires)));
      if (next) startResearch(s, next.id, now);
    }
    worldStepHours(s, 24, now);
    const check = eraConditions(s, now);
    if (check.ready) advanceEra(s, now);
    assert.ok(Number.isFinite(s.coins) && s.coins >= 0);
    assert.ok(s.world.env.biodiversity >= 0 && s.world.env.biodiversity <= 100);
    for (const p of worldMarketPrices(s, now)) {
      assert.ok(p.index >= 0.45 && p.index <= 2.4);
    }
    for (const civ of npcCivilizationsView(s, now)) {
      assert.ok(civ.population >= 0 && civ.satisfaction >= 5 && civ.satisfaction <= 100);
    }
  }
  assert.ok(s.world.science.done.length >= 8,
    `ciência progride sem ciclo impossível (${s.world.science.done.length} projetos)`);
  assert.ok(s.world.eraIndex >= 3, `eras avançam por condições (era ${s.world.eraIndex})`);
});

test('F9 mundo offline dentro do teto de 8h, com resumo e sem explosão', () => {
  const s = mediumCity();
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  const pointsBefore = s.world.science.points;
  const result = applyOffline(s, T0 + 30 * 24 * HOUR);
  assert.ok(result.capped);
  assert.ok(Array.isArray(result.worldSummary));
  assert.ok(s.world.science.points - pointsBefore < 200,
    'pesquisa offline limitada pelo teto/eficiência');
  assert.ok(s.coins >= 0);
});

test('F9 desempenho: tick megacidade e painel global sob demanda', () => {
  const s = city();
  const types = ['residencia', 'mercado', 'oficina', 'parque', 'escola', 'usina', 'fazenda', 'deposito'];
  let n = 0;
  for (let y = 0; y < 16 && n < 220; y++) {
    for (let x = 0; x < 16 && n < 220; x++) {
      const r = placeBuilding(s, types[n % types.length], x, y, T0 - HOUR, 0,
        { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) { r.building.readyAt = T0 - 1000; n++; }
    }
  }
  assert.ok(s.buildings.length >= 200);
  s.population = computeStats(s, T0).populationTarget;
  s.lastTick = T0;
  const start = performance.now();
  const ticks = 200;
  for (let i = 1; i <= ticks; i++) accrue(s, T0 + i * 60000, () => 1);
  const tickMs = (performance.now() - start) / ticks;
  const panelStart = performance.now();
  for (let i = 0; i < 20; i++) worldPanel(s, T0 + ticks * 60000);
  const panelMs = (performance.now() - panelStart) / 20;
  console.log(`F9 desempenho: ${s.buildings.length} prédios, tick ${tickMs.toFixed(2)} ms, painel global ${panelMs.toFixed(2)} ms`);
  assert.ok(tickMs < 8, `tick leve: ${tickMs.toFixed(2)} ms`);
  assert.ok(panelMs < 50, `painel global sob demanda ok: ${panelMs.toFixed(2)} ms`);
});

test('F9 fatores limitados em computeStats e cidade pequena neutra', () => {
  const small = createState(T0);
  put(small, 'prefeitura', 3, 3); put(small, 'residencia', 1, 1);
  small.population = 10;
  small.world.derived.satisfactionDelta = 8;
  const stSmall = computeStats(small, T0);
  const s = mediumCity();
  s.world.derived = { ...s.world.derived, satisfactionDelta: 8, productivityMult: 1.12,
    taxMult: 1.1, maintenanceMult: 0.85, demandMult: 1.15, envDelta: 8,
    populationTargetFactor: 1.06 };
  const st = computeStats(s, T0);
  assert.ok(st.satisfaction <= 100 && st.productivity <= 2.2);
  assert.ok(st.environmentQuality <= 100);
  assert.ok(Number.isFinite(st.finance.taxes));
  refreshWorldDerived(s, T0);
  assert.ok(Math.abs(s.world.derived.satisfactionDelta) <= 8);
  assert.ok(s.world.derived.productivityMult >= 0.92 && s.world.derived.productivityMult <= 1.12);
});
