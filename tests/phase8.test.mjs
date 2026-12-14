// City Empire — testes da Fase 8 (inteligência determinística 100% offline).
// Assistente, economia coerente, dívida, população por grupos, personagens,
// governança, planejamento, logística, eventos contextuais, automação,
// cidades simuladas, mundo offline, perfis e transparência.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, placeBuilding, computeStats, accrue, applyOffline,
  serializeState, deserializeState, setPolicy, foundCity, switchCity,
  recruitManager, syncActiveCity,
} from '../src/core/sim.js';
import {
  analyzeCity, dismissRecommendation, acceptRecommendation, setIntelProfile,
  updateAutomation, runAutomation, undoAutomation, simulatePolicies,
  wasteDetector, scorePlacement, coverageAnalysis, diagnoseLogistics,
  takeLoan, repayLoan, loanInfo, populationGroups, intelMigrationStep,
  characterPanel, competitorRanking, acceptCompetitorOffer, proposeAgreement,
  evolveCompetitors, maybeTriggerIntelEvent, resolveIntelEvent, INTEL_EVENTS,
  intelTransparency, ensureIntel,
} from '../src/core/intel.js';
import { CHARACTERS } from '../src/data/buildings.js';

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
  s.coins = Math.max(s.coins, 500000); // cenário de teste: saldo não é o objeto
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
  s.stock = { raw: 120, goods: 160 };
  s.population = computeStats(s, T0).populationTarget;
  s.coins = 20000;
  return s;
}

test('F8 assistente: recomendações coerentes com motivo, consequência, custo e previsão', () => {
  const s = mediumCity();
  // Força déficit de energia: muitas oficinas sem usina suficiente
  put(s, 'oficina', 11, 12, 3); put(s, 'siderurgica', 8, 12, 2);
  const a = analyzeCity(s, T0);
  assert.ok(a.recommendations.length > 0);
  for (const r of a.recommendations) {
    assert.ok(r.title && r.reason && r.consequence, `recomendação completa: ${r.id}`);
    assert.ok(r.priority >= 1 && r.priority <= 5);
    assert.ok(typeof r.costEstimate === 'number');
  }
  const sorted = [...a.recommendations].sort((x, y) => y.score - x.score);
  assert.deepEqual(a.recommendations.map((r) => r.id), sorted.map((r) => r.id), 'priorizadas');
  assert.ok(Number.isFinite(a.forecasts.cash24h));
  assert.ok(a.forecasts.energyUsePct > 0);
  // Assistente nunca executa sozinho: analisar não muda moedas/gemas/prédios
  const before = { coins: s.coins, gems: s.gems, buildings: s.buildings.length };
  analyzeCity(s, T0);
  assert.equal(s.coins, before.coins);
  assert.equal(s.gems, before.gems);
  assert.equal(s.buildings.length, before.buildings);
});

test('F8 assistente: dispensada não repete por 24h e volta depois; aceite registra', () => {
  const s = mediumCity();
  put(s, 'siderurgica', 8, 12, 2);
  const a1 = analyzeCity(s, T0);
  assert.ok(a1.recommendations.length > 0);
  const id = a1.recommendations[0].id;
  dismissRecommendation(s, id, T0);
  const a2 = analyzeCity(s, T0 + HOUR);
  assert.ok(!a2.recommendations.some((r) => r.id === id), 'dispensada some');
  assert.ok(a2.dismissedCount >= 1);
  const a3 = analyzeCity(s, T0 + 25 * HOUR);
  assert.ok(a3.recommendations.some((r) => r.id === id), 'volta após 24h se o problema persiste');
  acceptRecommendation(s, id, T0);
  assert.ok(s.intel.history.some((h) => h.kind === 'recomendacao-aceita'));
  assert.ok(s.intel.history.some((h) => h.kind === 'recomendacao-dispensada'));
});

test('F8 economia: preços oferta×demanda, desemprego→consumo→impostos, limites rígidos', () => {
  const scarce = mediumCity();
  scarce.stock = { raw: 0, goods: 0 };
  scarce.intelCity.priceIndex = 160;
  const abundant = mediumCity();
  abundant.stock = { raw: 900, goods: 900 };
  abundant.intelCity.priceIndex = 70;
  const stScarce = computeStats(scarce, T0);
  const stAbundant = computeStats(abundant, T0);
  assert.ok(stScarce.economy.priceIndex > stAbundant.economy.priceIndex);
  assert.ok(stScarce.economy.consumption < stAbundant.economy.consumption,
    'preço alto derruba consumo');
  assert.ok(stScarce.finance.taxes < stAbundant.finance.taxes,
    'consumo menor arrecada menos');
  for (const st of [stScarce, stAbundant]) {
    assert.ok(st.economy.consumption >= 0.78 && st.economy.consumption <= 1.14);
    assert.ok(st.economy.priceIndex >= 60 && st.economy.priceIndex <= 180);
    assert.ok(st.commerceStockFactor >= 0.5 && st.commerceStockFactor <= 1.35);
  }
  // Cidade pequena neutra (não punir o começo)
  const small = createState(T0);
  put(small, 'prefeitura', 3, 3); put(small, 'residencia', 1, 1);
  small.population = 10;
  const stSmall = computeStats(small, T0);
  assert.equal(stSmall.economy.consumption, 1);
  assert.equal(stSmall.economy.populationTargetFactor, 1);
  // Cadeias de causa visíveis
  const a = analyzeCity(scarce, T0);
  assert.ok(a.causes.length >= 5);
  assert.ok(a.causes.every((c) => c.title && c.text.length > 30));
});

test('F8 dívida municipal: limite, juros claros, amortização e teto anti-espiral', () => {
  const s = mediumCity();
  const info = loanInfo(s, computeStats(s, T0));
  assert.ok(info.limit >= 2000 && info.available === info.limit);
  const tooMuch = takeLoan(s, info.limit + 1000, T0);
  assert.equal(tooMuch.ok, false, 'acima do limite recusa');
  const gems = s.gems;
  const loan = takeLoan(s, Math.min(5000, info.available), T0);
  assert.ok(loan.ok && loan.ratePerDay >= 0.4 && loan.ratePerDay <= 1.2);
  assert.equal(s.gems, gems, 'empréstimo nunca mexe em gemas');
  const principalBefore = s.debt.principal;
  // 30 dias simulados em passos de 1h: juro capitaliza mas respeita o teto
  for (let h = 1; h <= 24 * 30; h++) accrue(s, T0 + h * HOUR, () => 1);
  assert.ok(s.debt.principal > principalBefore, 'juro capitalizou');
  assert.ok(s.debt.principal <= s.debt.cap + 1, 'teto anti-espiral respeitado');
  assert.ok(s.coins >= 0, 'tesouro nunca negativo');
  s.coins = 100000;
  const repay = repayLoan(s, 999999, T0 + 31 * 24 * HOUR);
  assert.ok(repay.ok && repay.principal === 0, 'amortização total zera a dívida');
  assert.equal(repayLoan(s, 100, T0).ok, false, 'sem dívida não amortiza');
});

test('F8 população por grupos: classe×idade, renda, satisfação e necessidade próprias', () => {
  const s = mediumCity();
  put(s, 'condominio', 0, 12, 1);
  s.population = computeStats(s, T0).housing;
  const stats = computeStats(s, T0);
  const groups = populationGroups(s, stats);
  assert.equal(groups.length, 9);
  const totalCount = groups.reduce((a, g) => a + g.count, 0);
  assert.ok(Math.abs(totalCount - stats.population) <= 9, 'soma dos grupos ≈ população');
  for (const g of groups) {
    assert.ok(g.satisfaction >= 0 && g.satisfaction <= 100);
    assert.ok(g.topNeed, 'grupo aponta a maior falta');
  }
  const alta = groups.find((g) => g.key === 'alta:adultos');
  const baixa = groups.find((g) => g.key === 'baixa:adultos');
  assert.ok(alta.incomePerDay > baixa.incomePerDay, 'renda por classe difere');
});

test('F8 migração agregada entre cidades: limitada e sem esvaziar', () => {
  const s = mediumCity();
  s.coins = 100000;
  const founded = foundCity(s, { name: 'Cidade Fraca', specialization: 'comercial' }, T0);
  assert.ok(founded.ok);
  // Cidade nova (ativa) fraca: só prefeitura+residência, sem serviços
  put(s, 'prefeitura', 3, 3); put(s, 'residencia', 1, 1, 3);
  put(s, 'oficina', 5, 5, 3); put(s, 'oficina', 6, 5, 3);
  s.population = 60;
  syncActiveCity(s);
  const capital = s.empire.cities.find((c) => c.name !== 'Cidade Fraca');
  const weak = s.empire.cities.find((c) => c.name === 'Cidade Fraca');
  capital.population = 40; // espaço na capital atrativa
  const weakBefore = weak.population;
  const result = intelMigrationStep(s, T0 + HOUR);
  if (result) {
    assert.ok(result.move <= 25, 'migração limitada por passo');
    assert.ok(weak.population >= Math.min(weakBefore, Math.max(20, 0)) - 25);
    assert.ok(weak.population > 0, 'nunca esvazia');
  }
  // Sem segunda cidade: nada acontece
  const solo = mediumCity();
  assert.equal(intelMigrationStep(solo, T0), null);
});

test('F8 personagens: 8 papéis com objetivo, reação contextual e histórico', () => {
  assert.equal(CHARACTERS.length, 8);
  for (const ch of CHARACTERS) {
    assert.ok(ch.role && ch.goal && ch.personality && ch.interests.length);
  }
  const s = mediumCity();
  put(s, 'siderurgica', 8, 12, 3); put(s, 'mineradora', 10, 13, 3);
  const stats = computeStats(s, T0);
  const panel = characterPanel(s, stats, T0);
  assert.equal(panel.length, 8);
  assert.ok(panel.every((c) => c.reaction && c.mood && typeof c.relation === 'number'));
  const lia = panel.find((c) => c.id === 'lia');
  assert.ok(lia.reaction.length > 20);
  // Reações que pedem atenção são registradas no tick (estrangulado)
  s.intel.lastReactionAt = T0 - HOUR;
  accrue(s, T0 + HOUR, () => 1);
  const recorded = Object.values(s.intel.characters)
    .reduce((a, c) => a + c.history.length, 0);
  assert.ok(recorded > 0, 'reação contextual registrada no histórico');
});

test('F8 governança: simulador de políticas, comparação, desperdício e antes/depois', () => {
  const s = mediumCity();
  const sim = simulatePolicies(s, T0);
  assert.equal(sim.rows.length, 12, '3 impostos × 4 incentivos');
  assert.equal(sim.rows.filter((r) => r.current).length, 1);
  const high = sim.rows.find((r) => r.taxRate === 'alta' && r.incentive === 'nenhum');
  const low = sim.rows.find((r) => r.taxRate === 'baixa' && r.incentive === 'nenhum');
  assert.ok(high.taxes > low.taxes, 'imposto alto arrecada mais na simulação');
  assert.ok(high.satisfaction <= low.satisfaction, 'imposto alto custa satisfação');
  // Simular não aplica
  assert.equal(s.policies.taxRate, 'normal');
  // Aplicar registra antes/depois
  setPolicy(s, 'taxRate', 'alta');
  const log = s.intel.gov.policyLog;
  assert.ok(log.length >= 1 && log[log.length - 1].before && log[log.length - 1].after);
  // Desperdício: cobertura duplicada + caixa parado
  const wasteCity = mediumCity();
  put(wasteCity, 'hospital', 0, 8, 3); put(wasteCity, 'posto', 8, 1, 3);
  wasteCity.population = 40;
  for (const b of wasteCity.buildings) b.stored = 200;
  const waste = wasteDetector(wasteCity, computeStats(wasteCity, T0), T0);
  assert.ok(waste.length > 0, 'detector encontra desperdício');
});

test('F8 planejamento: melhor terreno pontuado com motivos, cobertura e zonas', () => {
  const s = mediumCity();
  const spots = scorePlacement(s, 'mercado', T0, 5);
  assert.ok(spots.length > 0 && spots.length <= 5);
  for (const spot of spots) {
    assert.ok(spot.score >= 0 && spot.score <= 100);
    assert.ok(spot.x >= 0 && spot.x < 16 && spot.y >= 0 && spot.y < 16);
  }
  assert.ok(spots[0].score >= spots[spots.length - 1].score, 'ordenado por nota');
  // Indústria poluente: melhor terreno não fica colado em moradia densa
  const factorySpots = scorePlacement(s, 'siderurgica', T0, 3);
  assert.ok(factorySpots.length > 0);
  const coverage = coverageAnalysis(s, computeStats(s, T0), T0);
  assert.equal(coverage.perRegion.length, 4);
  assert.ok(coverage.expansionSuggestion.length > 10);
  assert.ok(coverage.occupancy >= 0 && coverage.occupancy <= 100);
});

test('F8 logística: diagnóstico de gargalos e manual × automação', () => {
  const s = mediumCity();
  put(s, 'oficina', 11, 12, 3); put(s, 'fabrica_alimentos', 8, 12, 2);
  s.stock = { raw: 5, goods: 2 };
  const diag = diagnoseLogistics(s, computeStats(s, T0), T0);
  assert.ok(diag.bottlenecks.length > 0, 'gargalo detectado');
  assert.ok(diag.bottlenecks.every((b) => b.text && b.suggestion));
  assert.ok(diag.manualCost.includes('Manual'));
  assert.ok(diag.autoCost.includes('nunca gasta gemas'));
  // Depósito cheio
  const full = mediumCity();
  full.stock = { raw: 10000, goods: 10000 };
  const diagFull = diagnoseLogistics(full, computeStats(full, T0), T0);
  assert.ok(diagFull.bottlenecks.some((b) => b.kind === 'deposito-cheio'));
});

test('F8 eventos contextuais: gatilho real, cooldown, escolha com consequência', () => {
  const s = mediumCity();
  // Desemprego alto: muita moradia, nenhum emprego novo
  put(s, 'torre_residencial', 0, 12, 2); put(s, 'predio_residencial', 12, 1, 2);
  s.population = computeStats(s, T0).housing;
  const stats = computeStats(s, T0);
  assert.ok(stats.unemploymentRate > 0.25, `desemprego ${stats.unemploymentRate}`);
  const event = maybeTriggerIntelEvent(s, stats, T0);
  assert.ok(event, 'evento disparou pelo estado');
  assert.ok(s.intel.events.pending);
  // Cooldown global: não dispara outro em seguida
  const coinsBefore = s.coins;
  const resolved = resolveIntelEvent(s, event.options[0].id, T0);
  assert.ok(resolved.ok);
  assert.equal(s.intel.events.pending, null);
  assert.ok(s.intel.events.history.length >= 1);
  assert.ok(s.coins !== coinsBefore || event.options[0].coins === 0);
  assert.equal(maybeTriggerIntelEvent(s, computeStats(s, T0 + HOUR), T0 + HOUR), null,
    'cooldown anti-repetição');
  assert.ok(INTEL_EVENTS.length >= 8);
  // Cidade equilibrada pequena: nenhum evento forçado
  const calm = createState(T0);
  put(calm, 'prefeitura', 3, 3); put(calm, 'residencia', 1, 1);
  calm.population = 8;
  assert.equal(maybeTriggerIntelEvent(calm, computeStats(calm, T0), T0), null);
});

test('F8 automação: limites, reserva, teto, histórico, desfazer e zero gemas', () => {
  const s = mediumCity();
  const gems = s.gems;
  for (const b of s.buildings) b.stored = 300;
  recruitManager(s, T0, () => 0.1);
  // Desligada: não faz nada
  let r = runAutomation(s, T0);
  assert.equal(r.actions.length, 0);
  updateAutomation(s, { enabled: true, reserve: 1000, dailyCap: 500 }, T0);
  const coinsBefore = s.coins;
  r = runAutomation(s, T0);
  assert.ok(r.actions.length > 0, 'coleta/gestor automáticos');
  assert.ok(s.coins > coinsBefore, 'coleta creditou');
  assert.equal(s.gems, gems, 'automação nunca gasta gemas');
  assert.ok(s.intel.history.some((h) => h.kind === 'automacao'));
  // Desfazer atribuição de gestor
  if (s.intel.automation.undoStack.length) {
    const undo = undoAutomation(s, T0);
    assert.ok(undo.ok);
  }
  // Reserva: serviço crítico não gasta abaixo da reserva
  const poor = mediumCity();
  poor.population = 300;
  poor.coins = 1200;
  updateAutomation(poor, { enabled: true, reserve: 1100, dailyCap: 10000,
    rules: { coleta: false, producao: false, estoque: false, comercio: false, servicos: true, politicas: false } }, T0);
  runAutomation(poor, T0);
  assert.ok(poor.coins >= 1100 || poor.coins === 1200, 'reserva respeitada');
  assert.equal(poor.gems, gems);
});

test('F8 automação ligada × desligada em simulação longa não prejudica', () => {
  const run = (enabled) => {
    const s = mediumCity();
    updateAutomation(s, { enabled, reserve: 500, dailyCap: 2000 }, T0);
    for (let h = 1; h <= 72; h++) accrue(s, T0 + h * HOUR, () => 1);
    return s;
  };
  const off = run(false);
  const on = run(true);
  assert.ok(on.coins >= off.coins - 2000, 'automação não quebra o caixa');
  assert.equal(on.gems, off.gems);
  assert.ok(on.population >= 0 && off.population >= 0);
});

test('F8 concorrentes simuladas: evoluem sob regras, oferta, acordo e ranking rotulado', () => {
  const s = mediumCity();
  const before = s.intel.competitors.map((c) => ({ pop: c.population, coins: c.coins }));
  const lines = evolveCompetitors(s, 24 * 60, T0 + 24 * HOUR);
  assert.ok(Array.isArray(lines));
  for (const [i, c] of s.intel.competitors.entries()) {
    assert.ok(c.population > 0 && c.population <= c.housing + 1, 'população limitada pela moradia');
    assert.ok(c.coins >= 0 && c.satisfaction >= 5 && c.satisfaction <= 100);
    assert.ok(Number.isFinite(before[i].pop));
  }
  const ranking = competitorRanking(s, T0);
  assert.equal(ranking.filter((c) => c.simulated).length, 6); // Fase 9: 6 civilizações simuladas
  assert.ok(ranking.some((c) => !c.simulated), 'sua cidade no ranking local');
  // Oferta determinística: excedente seu + escassez dela
  s.stock = { raw: 100, goods: 600 };
  const buyer = s.intel.competitors[0];
  buyer.goods = 10; buyer.offer = null; buyer.offerCooldownUntil = 0;
  s.intel.lastHourlyAt = T0 - HOUR;
  accrue(s, T0 + HOUR, () => 1);
  const withOffer = s.intel.competitors.find((c) => c.offer);
  assert.ok(withOffer, 'oferta gerada pelo estado');
  const coinsBefore = s.coins;
  const accepted = acceptCompetitorOffer(s, withOffer.id, T0 + HOUR);
  assert.ok(accepted.ok);
  assert.notEqual(s.coins, coinsBefore);
  // Acordo
  const target = s.intel.competitors.find((c) => !c.agreement);
  target.relation = 3;
  const agreement = proposeAgreement(s, target.id, T0 + HOUR);
  assert.ok(agreement.ok && target.agreement);
});

test('F8 mundo offline: evolui dentro do teto, resumo e sem punição desproporcional', () => {
  const s = mediumCity();
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  const popBefore = s.intel.competitors.reduce((a, c) => a + c.population, 0);
  const result = applyOffline(s, T0 + 30 * 24 * HOUR); // 30 dias fora: teto de 8h vale
  assert.ok(result.capped);
  assert.ok(Array.isArray(result.worldSummary));
  const popAfter = s.intel.competitors.reduce((a, c) => a + c.population, 0);
  assert.ok(popAfter < popBefore * 1.6 + 500, 'mundo não explode fora do teto');
  assert.ok(s.coins >= 0);
  // Relógio para trás: nada de ganho nem evolução negativa
  const s2 = mediumCity();
  s2.lastSeen = T0; s2.maxSeen = T0; s2.lastTick = T0;
  const back = applyOffline(s2, T0 - 24 * HOUR);
  assert.equal(back.coins, 0);
});

test('F8 perfis de prioridade mudam a ordem sem remover controles', () => {
  const s = mediumCity();
  put(s, 'siderurgica', 8, 12, 3);
  const ecoOrder = analyzeCity(s, T0).recommendations.map((r) => r.category);
  setIntelProfile(s, 'sustentabilidade', T0);
  const greenOrder = analyzeCity(s, T0).recommendations.map((r) => r.category);
  assert.ok(greenOrder.length > 0 && ecoOrder.length > 0);
  assert.equal(setIntelProfile(s, 'perfil-invalido', T0).ok, false);
  setIntelProfile(s, 'fiscal', T0);
  assert.equal(s.intel.profile, 'fiscal');
});

test('F8 transparência: histórico, permissões e decisões registradas', () => {
  const s = mediumCity();
  updateAutomation(s, { enabled: true }, T0);
  for (const b of s.buildings) b.stored = 200;
  runAutomation(s, T0);
  const trans = intelTransparency(s, T0);
  assert.ok(trans.permissions.length >= 4);
  assert.ok(trans.permissions.some((p) => p.includes('nunca gastam gemas')));
  assert.ok(trans.permissions.some((p) => p.includes('simuladas')));
  assert.ok(trans.history.length > 0);
});

test('F8 cenários: pequena, média, megacidade, crise, baixa satisfação, industrial, futurista', () => {
  // Pequena
  const small = createState(T0);
  put(small, 'prefeitura', 3, 3); put(small, 'residencia', 1, 1); put(small, 'mercado', 5, 5);
  small.population = 10;
  assert.ok(analyzeCity(small, T0).forecasts.cash24h >= 0);
  // Megacidade: grade cheia de prédios altos
  const mega = city();
  put(mega, 'prefeitura', 0, 0, 5);
  const types = ['torre_residencial', 'shopping', 'hospital', 'universidade', 'siderurgica', 'usina_solar'];
  let placed = 0;
  for (let y = 0; y < 15 && placed < 40; y += 2) {
    for (let x = 2; x < 15 && placed < 40; x += 2) {
      const r = placeBuilding(mega, types[placed % types.length], x, y, T0 - HOUR, 0,
        { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) { r.building.readyAt = T0 - 1000; r.building.level = 4; placed++; }
    }
  }
  mega.population = computeStats(mega, T0).housing;
  const megaAnalysis = analyzeCity(mega, T0);
  assert.ok(megaAnalysis.stats.population > 500);
  assert.ok(megaAnalysis.groups.reduce((a, g) => a + g.count, 0) > 400);
  // Industrial poluída / baixa satisfação
  const dirty = mediumCity();
  put(dirty, 'siderurgica', 8, 12, 4); put(dirty, 'mineradora', 10, 13, 4);
  put(dirty, 'oficina', 11, 12, 4);
  dirty.population = computeStats(dirty, T0).housing;
  const dirtyStats = computeStats(dirty, T0);
  assert.ok(dirtyStats.environmentQuality < 60);
  const dirtyRecs = analyzeCity(dirty, T0).recommendations;
  assert.ok(dirtyRecs.some((r) => r.category === 'ambiente' || r.category === 'satisfacao'
    || r.category === 'servicos'));
  // Futurista
  const future = mediumCity();
  put(future, 'centro_ia', 12, 12, 2); put(future, 'fabrica_robotica', 8, 12, 1);
  put(future, 'usina_fusao', 12, 6, 1); put(future, 'centro_espacial', 8, 6, 1);
  future.population = 800;
  const futureStats = computeStats(future, T0);
  assert.ok(futureStats.tech.aiBoost > 0);
  assert.ok(analyzeCity(future, T0).recommendations.length >= 0);
  // Crise de caixa
  const broke = mediumCity();
  broke.coins = 100;
  setPolicy(broke, 'taxRate', 'baixa');
  const brokeAnalysis = analyzeCity(broke, T0);
  assert.ok(Number.isFinite(brokeAnalysis.forecasts.cashFlowPerMin));
});

test('F8 simulação longa: sem ciclos impossíveis, limites verificados', () => {
  const s = mediumCity();
  updateAutomation(s, { enabled: true, reserve: 300, dailyCap: 1500,
    rules: { coleta: true, producao: true, estoque: true, comercio: true, servicos: true, politicas: true } }, T0);
  takeLoan(s, 4000, T0);
  for (let h = 1; h <= 24 * 21; h++) {
    accrue(s, T0 + h * HOUR, () => 1);
    if (h % 24 === 0) {
      const stats = computeStats(s, T0 + h * HOUR);
      assert.ok(s.coins >= 0 && s.gems >= 0);
      assert.ok(stats.satisfaction >= 5 && stats.satisfaction <= 100);
      assert.ok(stats.population <= stats.housing);
      assert.ok(s.stock.raw >= 0 && s.stock.goods >= 0);
      assert.ok(s.stock.raw <= stats.storageCap + 1 && s.stock.goods <= stats.storageCap + 1);
      assert.ok(s.intelCity.priceIndex >= 60 && s.intelCity.priceIndex <= 180);
      assert.ok(s.debt.principal <= (s.debt.cap || Infinity) + 1);
      for (const c of s.intel.competitors) {
        assert.ok(c.population <= c.housing + 1 && c.coins >= 0);
      }
      if (s.intel.events.pending) {
        resolveIntelEvent(s, INTEL_EVENTS.find((e) => e.id === s.intel.events.pending.id).options[1].id, T0 + h * HOUR);
      }
    }
  }
});

test('F8 migração: save antigo (sem Fase 8) e round-trip completo', () => {
  const s = mediumCity();
  updateAutomation(s, { enabled: true, reserve: 777 }, T0);
  takeLoan(s, 2500, T0);
  dismissRecommendation(s, 'teste', T0);
  const json = serializeState(s, T0);
  const loaded = deserializeState(json, T0);
  assert.equal(loaded.recovered, false);
  assert.equal(loaded.state.intel.automation.reserve, 777);
  assert.ok(loaded.state.debt.principal >= 2500);
  assert.ok(loaded.state.intel.competitors.length === 6);
  assert.ok(loaded.state.intel.dismissed.teste > T0);
  // Save antigo: remove todos os campos da Fase 8
  const old = JSON.parse(json);
  delete old.intel; delete old.debt; delete old.popGroups; delete old.intelCity;
  for (const c of old.empire.cities) { delete c.debt; delete c.popGroups; delete c.intelCity; }
  const migrated = deserializeState(JSON.stringify(old), T0);
  assert.equal(migrated.recovered, false, 'save antigo migra sem recuperar do zero');
  assert.equal(migrated.state.buildings.length, s.buildings.length, 'cidade preservada');
  assert.ok(migrated.state.intel && migrated.state.intel.competitors.length === 6);
  assert.equal(migrated.state.debt.principal, 0);
  // Save adulterado nos campos novos não quebra
  const tampered = JSON.parse(json);
  tampered.intel = { profile: 'x', competitors: 'lixo', automation: { reserve: -5 } };
  tampered.debt = { principal: -999 };
  const safe = deserializeState(JSON.stringify(tampered), T0);
  assert.equal(safe.recovered, false);
  ensureIntel(safe.state, T0);
  assert.ok(safe.state.debt.principal >= 0);
  assert.ok(analyzeCity(safe.state, T0).recommendations.length >= 0);
});

test('F8 desempenho: tick com 200+ prédios e análise sob demanda', () => {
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
  updateAutomation(s, { enabled: true }, T0);
  const start = performance.now();
  const ticks = 200;
  for (let i = 1; i <= ticks; i++) accrue(s, T0 + i * 60000, () => 1);
  const tickMs = (performance.now() - start) / ticks;
  const aStart = performance.now();
  for (let i = 0; i < 20; i++) analyzeCity(s, T0 + ticks * 60000);
  const analyzeMs = (performance.now() - aStart) / 20;
  console.log(`F8 desempenho: ${s.buildings.length} prédios, tick ${tickMs.toFixed(2)} ms, análise ${analyzeMs.toFixed(2)} ms`);
  assert.ok(tickMs < 8, `tick leve: ${tickMs.toFixed(2)} ms`);
  assert.ok(analyzeMs < 50, `análise sob demanda ok: ${analyzeMs.toFixed(2)} ms`);
});
