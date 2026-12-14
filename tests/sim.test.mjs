import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, placeBuilding, canPlace, collectBuilding, upgradeBuilding, upgradeCost,
  demolishBuilding, moveBuilding, expandTerritory, expansionCost, computeStats,
  computeOffline, applyOffline, accrue, serializeState, deserializeState,
  claimMission, speedUpWithGems, placementCost, rotateBuilding, renameCity,
  regionAt, unlockRegion, isRegionUnlocked, regionAffinityMult, isUnlocked,
  setSpecialization, effectiveValue, buildingProfitPerMin, recruitManager,
  dismissManager, assignManager, upgradeManagerStar, managerBonusValue,
  maybeTriggerCrisis, resolveCrisis, dailyMissions, weeklyMissions,
  claimPeriodMission, achievementProgress, claimAchievement, eventProgress,
  claimEventStage, exchangeEventTokens, simulateChainAndFinance,
} from '../src/core/sim.js';
import { BUILDINGS, CATEGORIES, REGIONS } from '../src/data/buildings.js';

const T0 = 1_700_000_000_000;
const ready = (state, b) => { b.readyAt = T0; return b; };

test('estado inicial: 5000 moedas, 100 gemas, grade 8x8', () => {
  const s = createState(T0);
  assert.equal(s.coins, 5000);
  assert.equal(s.gems, 100);
  assert.equal(s.gridSize, 8);
});

test('prefeitura e primeira residência são gratuitas; segunda residência custa', () => {
  const s = createState(T0);
  assert.equal(placementCost(s, 'prefeitura'), 0);
  assert.equal(placeBuilding(s, 'prefeitura', 3, 3, T0).ok, true);
  assert.equal(s.coins, 5000);
  assert.equal(placeBuilding(s, 'residencia', 1, 1, T0).cost, 0);
  assert.equal(s.coins, 5000);
  assert.equal(placeBuilding(s, 'residencia', 2, 1, T0).cost, 150);
  assert.equal(s.coins, 4850);
});

test('primeiro comércio é comprado com moedas', () => {
  const s = createState(T0);
  const r = placeBuilding(s, 'mercado', 1, 1, T0);
  assert.equal(r.ok, true);
  assert.equal(r.cost, 300);
  assert.equal(s.coins, 4700);
});

test('sobreposição e fora da grade são bloqueados (incl. prefeitura 2x2)', () => {
  const s = createState(T0);
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  assert.equal(canPlace(s, 'residencia', 4, 4).ok, false); // dentro do 2x2
  assert.equal(canPlace(s, 'residencia', 3, 3).ok, false);
  assert.equal(canPlace(s, 'residencia', 8, 0).ok, false); // fora
  assert.equal(canPlace(s, 'prefeitura', 0, 0).ok, false); // única
  assert.equal(placeBuilding(s, 'residencia', 3, 3, T0).ok, false);
});

test('sem moedas não constrói', () => {
  const s = createState(T0);
  s.coins = 10;
  assert.equal(placeBuilding(s, 'mercado', 1, 1, T0).ok, false);
  assert.equal(s.buildings.length, 0);
});

test('produção acumula com o tempo e respeita o teto de estoque', () => {
  const s = createState(T0);
  const m = ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  s.lastTick = T0;
  accrue(s, T0 + 10 * 60000); // 10 min
  assert.ok(m.stored > 25 && m.stored <= 120, `stored=${m.stored}`); // sem energia, produtividade cai
  accrue(s, T0 + 10000 * 60000);
  assert.equal(m.stored, 120); // teto (cap nível 1)
});

test('edifício em construção não produz', () => {
  const s = createState(T0);
  const m = placeBuilding(s, 'mercado', 1, 1, T0).building; // pronto em +10s
  s.lastTick = T0;
  accrue(s, T0 + 5000);
  assert.equal(m.stored, 0);
});

test('coleta transfere moedas e zera o acumulado', () => {
  const s = createState(T0);
  const m = ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  m.stored = 55.7;
  const before = s.coins;
  const r = collectBuilding(s, m.id, T0);
  assert.equal(r.amount, 55);
  assert.equal(s.coins, before + 55);
  assert.ok(m.stored < 1);
  assert.equal(s.stats.collected, 55);
});

test('melhoria: custo crescente, nível sobe após temporizador, rendimento maior', () => {
  const s = createState(T0);
  const m = ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  const c1 = upgradeCost(m);
  const r = upgradeBuilding(s, m.id, T0);
  assert.equal(r.ok, true);
  assert.equal(m.level, 1); // ainda melhorando
  accrue(s, T0 + 60000);
  assert.equal(m.level, 2);
  assert.ok(upgradeCost(m) > c1);
});

test('demolição devolve 50% do investido; prefeitura é protegida', () => {
  const s = createState(T0);
  const p = placeBuilding(s, 'prefeitura', 3, 3, T0).building;
  const m = placeBuilding(s, 'mercado', 1, 1, T0).building;
  assert.equal(demolishBuilding(s, p.id).ok, false);
  const before = s.coins;
  const r = demolishBuilding(s, m.id);
  assert.equal(r.refund, 150);
  assert.equal(s.coins, before + 150);
  assert.equal(s.buildings.length, 1);
});

test('mover edifício respeita ocupação', () => {
  const s = createState(T0);
  const a = placeBuilding(s, 'residencia', 1, 1, T0).building;
  placeBuilding(s, 'mercado', 2, 2, T0);
  assert.equal(moveBuilding(s, a.id, 2, 2).ok, false);
  assert.equal(moveBuilding(s, a.id, 5, 5).ok, true);
  assert.deepEqual([a.x, a.y], [5, 5]);
});

test('população: alvo é metade sem emprego e cheio com emprego; chegada é gradual', () => {
  const s = createState(T0);
  ready(s, placeBuilding(s, 'residencia', 1, 1, T0).building);
  let st = computeStats(s, T0);
  assert.equal(st.housing, 10);
  assert.equal(st.populationTarget, 5);
  assert.equal(st.population, 0); // ninguém chega instantaneamente
  ready(s, placeBuilding(s, 'mercado', 2, 1, T0).building); // 6 empregos
  st = computeStats(s, T0);
  assert.equal(st.populationTarget, 10);
  s.lastTick = T0;
  accrue(s, T0 + 60000); // 1 min: chegam alguns, não todos
  st = computeStats(s, T0 + 60000);
  assert.ok(st.population > 0 && st.population < 10, `pop=${st.population}`);
  accrue(s, T0 + 60 * 60000); // tempo de sobra: enche até a capacidade, sem passar
  st = computeStats(s, T0 + 60 * 60000);
  assert.equal(st.population, 10);
  assert.ok(st.population <= st.housing);
});

test('satisfação sobe com parque e cai sem energia', () => {
  const s = createState(T0);
  ready(s, placeBuilding(s, 'residencia', 1, 1, T0).building);
  ready(s, placeBuilding(s, 'mercado', 2, 1, T0).building);
  const base = computeStats(s, T0).satisfaction;
  ready(s, placeBuilding(s, 'parque', 3, 1, T0).building);
  assert.ok(computeStats(s, T0).satisfaction > base);
  const s2 = createState(T0);
  for (let i = 0; i < 5; i++) ready(s2, placeBuilding(s2, 'oficina', i, 0, T0).building);
  assert.equal(computeStats(s2, T0).energyDeficit, true); // 5*8=40 > 0
});

test('expansão territorial cobra, amplia a grade e tem limite', () => {
  const s = createState(T0);
  assert.equal(expansionCost(s), 800);
  assert.equal(expandTerritory(s).ok, true);
  assert.equal(s.gridSize, 12);
  assert.equal(s.coins, 4200);
  assert.equal(canPlace(s, 'residencia', 11, 11).ok, true);
  expandTerritory(s);
  assert.equal(s.gridSize, 16);
  assert.equal(expandTerritory(s).ok, false); // limite da Fase 1
});

test('progresso offline respeita o teto de 8h', () => {
  const s = createState(T0);
  ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  s.lastSeen = T0;
  const eightH = computeOffline(s, T0 + 8 * 3600 * 1000);
  const twentyH = computeOffline(s, T0 + 20 * 3600 * 1000);
  assert.ok(eightH.coins > 0);
  assert.equal(twentyH.coins, eightH.coins); // teto aplicado
  assert.equal(twentyH.capped, true);
  const before = s.coins;
  applyOffline(s, T0 + 20 * 3600 * 1000);
  assert.equal(s.coins, before + eightH.coins);
});

test('relógio do aparelho: voltar o relógio não gera ganho offline repetido', () => {
  const s = createState(T0);
  ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  // Avança o relógio 20h: ganha só o teto de 8h, uma vez.
  const first = applyOffline(s, T0 + 20 * 3600 * 1000);
  assert.ok(first.coins > 0);
  const afterFirst = s.coins;
  // Volta o relógio para T0 e "espera" de novo: nenhum ganho novo.
  const rollback = applyOffline(s, T0);
  assert.equal(rollback.coins, 0);
  assert.equal(rollback.clockRollback, true);
  const again = applyOffline(s, T0 + 8 * 3600 * 1000);
  assert.equal(again.coins, 0); // ainda abaixo do maior horário já visto
  assert.equal(s.coins, afterFirst);
});

test('save: serializa e restaura; corrompido recupera estado novo', () => {
  const s = createState(T0);
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  s.coins = 4321;
  const restored = deserializeState(serializeState(s, T0), T0);
  assert.equal(restored.recovered, false);
  assert.equal(restored.state.coins, 4321);
  assert.equal(restored.state.buildings.length, 1);
  const corrupt = deserializeState('{isso nao e json', T0);
  assert.equal(corrupt.recovered, true);
  assert.equal(corrupt.state.coins, 5000);
  const wrongVersion = deserializeState(JSON.stringify({ version: 99 }), T0);
  assert.equal(wrongVersion.recovered, true);
});

test('missões: conclui, resgata uma vez, paga recompensa', () => {
  const s = createState(T0);
  assert.equal(claimMission(s, 'm_residencia', T0).ok, false);
  placeBuilding(s, 'residencia', 1, 1, T0);
  const before = s.coins;
  const r = claimMission(s, 'm_residencia', T0);
  assert.equal(r.ok, true);
  assert.equal(s.coins, before + 150);
  assert.equal(claimMission(s, 'm_residencia', T0).ok, false);
});

test('acelerar construção com gemas', () => {
  const s = createState(T0);
  const u = placeBuilding(s, 'usina', 1, 1, T0).building; // 30s
  const r = speedUpWithGems(s, u.id, T0);
  assert.equal(r.ok, true);
  assert.equal(r.cost, 1);
  assert.equal(s.gems, 99);
  assert.ok(u.readyAt <= T0);
});

test('girar edifício: 4 direções, persiste no save e não quebra a grade', () => {
  const s = createState(T0);
  const m = placeBuilding(s, 'mercado', 1, 1, T0, 1).building;
  assert.equal(m.rotation, 1); // rotação escolhida no posicionamento
  assert.equal(rotateBuilding(s, m.id).rotation, 2);
  assert.equal(rotateBuilding(s, m.id).rotation, 3);
  assert.equal(rotateBuilding(s, m.id).rotation, 0); // volta ao início
  assert.equal(rotateBuilding(s, m.id, -1).rotation, 3);
  assert.equal(rotateBuilding(s, 9999).ok, false);
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.buildings[0].rotation, 3);
  // girar não libera sobreposição
  assert.equal(placeBuilding(s, 'residencia', 1, 1, T0).ok, false);
});

test('construir sem moedas: impede, não desconta e não registra no ledger', () => {
  const s = createState(T0);
  s.coins = 100;
  const r = placeBuilding(s, 'mercado', 1, 1, T0); // custa 300
  assert.equal(r.ok, false);
  assert.equal(s.coins, 100);
  assert.equal(s.buildings.length, 0);
  assert.equal(s.ledger.length, 0);
  // melhorar/expandir sem saldo também não descontam
  const res = placeBuilding(s, 'residencia', 0, 0, T0).building; // grátis
  ready(s, res);
  assert.equal(upgradeBuilding(s, res.id, T0).ok, false); // custa 270 > 100
  assert.equal(s.coins, 100);
  assert.equal(expandTerritory(s, T0).ok, false);
  assert.equal(s.coins, 100);
  assert.equal(s.gridSize, 8);
});

test('ledger registra construir, coletar, melhorar, demolir, expandir, acelerar, missão e offline', () => {
  const s = createState(T0);
  const pref = placeBuilding(s, 'prefeitura', 3, 3, T0).building;
  const res = placeBuilding(s, 'residencia', 1, 1, T0).building;
  const mer = placeBuilding(s, 'mercado', 2, 1, T0).building;
  ready(s, pref); ready(s, res); ready(s, mer);
  mer.stored = 40;
  collectBuilding(s, mer.id, T0);
  upgradeBuilding(s, mer.id, T0);
  const par = placeBuilding(s, 'parque', 0, 1, T0).building;
  demolishBuilding(s, par.id, T0);
  expandTerritory(s, T0);
  const usi = placeBuilding(s, 'usina', 0, 0, T0).building;
  speedUpWithGems(s, usi.id, T0);
  claimMission(s, 'm_prefeitura', T0);
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  applyOffline(s, T0 + 2 * 3600 * 1000);
  const types = s.ledger.map((e) => e.type);
  for (const t of ['build', 'collect', 'upgrade', 'demolish', 'expand', 'speedup', 'mission', 'offline']) {
    assert.ok(types.includes(t), `ledger sem ${t}: ${types.join(',')}`);
  }
  const collect = s.ledger.find((e) => e.type === 'collect');
  assert.equal(collect.coins, 40);
  const speedup = s.ledger.find((e) => e.type === 'speedup');
  assert.ok(speedup.gems < 0);
  // persiste no save
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.ledger.length, s.ledger.length);
});

test('ledger guarda no máximo as últimas 50 movimentações', () => {
  const s = createState(T0);
  for (let i = 0; i < 60; i++) {
    const b = placeBuilding(s, 'parque', i % 8, Math.floor(i / 8) % 8, T0 + i);
    if (b.ok) demolishBuilding(s, b.building.id, T0 + i);
    s.coins = 100000;
  }
  assert.ok(s.ledger.length <= 50, `ledger=${s.ledger.length}`);
});

test('nome da cidade: padrão, renomear, validar e persistir', () => {
  const s = createState(T0);
  assert.equal(s.cityName, 'Nova Aurora');
  assert.equal(renameCity(s, '  Teresópolis   Nova ').cityName, 'Teresópolis Nova');
  assert.equal(renameCity(s, '   ').ok, false);
  assert.equal(s.cityName, 'Teresópolis Nova');
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.cityName, 'Teresópolis Nova');
});

test('economia não duplica: coletar 2x e aplicar offline 2x creditam uma vez só', () => {
  const s = createState(T0);
  const mer = ready(s, placeBuilding(s, 'mercado', 1, 1, T0).building);
  mer.stored = 50;
  const before = s.coins;
  assert.equal(collectBuilding(s, mer.id, T0).amount, 50);
  assert.equal(collectBuilding(s, mer.id, T0).ok, false); // segunda coleta: nada
  assert.equal(s.coins, before + 50);
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  const off1 = applyOffline(s, T0 + 4 * 3600 * 1000);
  assert.ok(off1.coins > 0);
  const afterOff = s.coins;
  const off2 = applyOffline(s, T0 + 4 * 3600 * 1000); // mesmo instante de novo
  assert.equal(off2.coins, 0);
  assert.equal(s.coins, afterOff);
  // tick logo após o offline não reconta o período fechado
  const storedBefore = mer.stored;
  accrue(s, T0 + 4 * 3600 * 1000);
  assert.equal(mer.stored, storedBefore);
});

test('população offline cresce sem duplicar ao reabrir', () => {
  const s = createState(T0);
  ready(s, placeBuilding(s, 'residencia', 1, 1, T0).building);
  ready(s, placeBuilding(s, 'mercado', 2, 1, T0).building);
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  applyOffline(s, T0 + 3600 * 1000); // 1h fora
  const pop = computeStats(s, T0 + 3600 * 1000).population;
  assert.equal(pop, 10); // encheu até a capacidade
  applyOffline(s, T0 + 3600 * 1000); // reabrir de novo não duplica
  assert.equal(computeStats(s, T0 + 3600 * 1000).population, 10);
});

test('save antigo sem rotation/ledger/cityName/population carrega (migração)', () => {
  const old = {
    version: 1, coins: 4321, gems: 77, territory: 0, gridSize: 8,
    buildings: [
      { id: 1, type: 'prefeitura', x: 3, y: 3, level: 1, pendingLevel: 0, placedAt: T0, readyAt: T0, stored: 0, invested: 0 },
      { id: 2, type: 'residencia', x: 1, y: 1, level: 2, pendingLevel: 0, placedAt: T0, readyAt: T0, stored: 5, invested: 150 },
    ],
    freeResidenceUsed: true, missionsClaimed: [],
    stats: { built: 2, collected: 0, upgraded: 1, expansions: 0, demolished: 0, builtByType: {} },
    tutorialDone: true, soundOn: true, createdAt: T0, lastSeen: T0, lastTick: T0, maxSeen: T0,
  };
  const r = deserializeState(JSON.stringify(old), T0);
  assert.equal(r.recovered, false);
  assert.equal(r.state.coins, 4321); // progresso preservado
  assert.equal(r.state.buildings[0].rotation, 0);
  assert.deepEqual(r.state.ledger, []);
  assert.equal(r.state.cityName, 'Nova Aurora');
  // residência nível 2 = 16 de moradia; prefeitura 4 empregos -> alvo 16*0,75 = 12
  assert.equal(r.state.population, 12);
  assert.equal(computeStats(r.state, T0).population, 12);
});

// ================= Fase 2 =================
const richCity = (pop = 0) => {
  const s = createState(T0);
  s.coins = 100000;
  s.territory = 2; s.gridSize = 16;
  s.regionsUnlocked = ['centro', 'residencial', 'comercial', 'industrial'];
  if (pop) {
    // moradia suficiente p/ população/nível desejados
    let placed = 0;
    for (let y = 0; y < 8 && placed * 10 < pop; y++) {
      for (let x = 0; x < 8 && placed * 10 < pop; x++) {
        const r = placeBuilding(s, 'residencia', x, y, T0, 0, { ignoreUnlock: true });
        if (r.ok) { ready(s, r.building); placed++; }
      }
    }
    s.population = pop;
  }
  return s;
};
const putReady = (s, type, x, y, opts = {}) => {
  const r = placeBuilding(s, type, x, y, T0, 0, { ignoreUnlock: true, ignoreRegion: true, ...opts });
  assert.equal(r.ok, true, `${type} em ${x},${y}: ${r.error || ''}`);
  return ready(s, r.building);
};

test('F2 catálogo: 40+ edifícios nas 7 categorias, funções distintas', () => {
  const all = Object.values(BUILDINGS);
  assert.ok(all.length >= 40, `catálogo=${all.length}`);
  for (const cat of CATEGORIES) {
    const inCat = all.filter((d) => d.category === cat.id);
    assert.ok(inCat.length >= 4, `${cat.id}=${inCat.length}`);
  }
  for (const d of all) {
    assert.ok(d.name && d.desc && d.emoji, d.id);
    assert.ok(d.cost >= 0 && d.buildSec > 0 && d.unlockLevel >= 1, d.id);
    assert.ok(d.maintenance >= 0, d.id);
    const hasFunction = d.rate || d.housing || d.serviceCap || d.rawRate || d.processRate
      || d.storageCap || d.logisticsCap || d.energy || d.water || d.green;
    assert.ok(hasFunction, `${d.id} sem função`);
  }
  assert.ok(all.some((d) => d.size === 2), 'precisa de edifícios 2x2');
  assert.ok(all.some((d) => d.unlockLevel >= 5), 'desbloqueios progressivos');
});

test('F2 desbloqueio por nível: bloqueado não constrói, liberado constrói', () => {
  const s = createState(T0);
  s.coins = 100000;
  assert.equal(isUnlocked(s, 'shopping', T0), false); // nível 5
  const blocked = placeBuilding(s, 'shopping', 0, 0, T0);
  assert.equal(blocked.ok, false);
  assert.match(blocked.error, /nível 5/);
  const s2 = richCity(500); // nível 6
  assert.ok(computeStats(s2, T0).cityLevel >= 5);
  assert.equal(isUnlocked(s2, 'shopping', T0), true);
  const ok = placeBuilding(s2, 'shopping', 10, 10, T0);
  assert.equal(ok.ok, true, ok.error);
});

test('F2 regiões: quadrantes, trava de construção, desbloqueio e afinidade +25%', () => {
  assert.equal(regionAt(1, 1), 'centro');
  assert.equal(regionAt(10, 1), 'residencial');
  assert.equal(regionAt(1, 10), 'comercial');
  assert.equal(regionAt(10, 10), 'industrial');
  const s = createState(T0);
  s.coins = 100000; s.territory = 1; s.gridSize = 12;
  // região residencial ainda bloqueada: não constrói lá
  const locked = placeBuilding(s, 'residencia', 10, 1, T0);
  assert.equal(locked.ok, false);
  assert.match(locked.error, /Área residencial/);
  // desbloqueio exige nível 2
  assert.equal(unlockRegion(s, 'residencial', T0).ok, false);
  // sobe população p/ nível 2 (20 hab) com moradia no centro
  putReady(s, 'residencia', 0, 0); putReady(s, 'residencia', 1, 0); putReady(s, 'mercado', 2, 0);
  s.population = 20;
  const before = s.coins;
  const r = unlockRegion(s, 'residencial', T0);
  assert.equal(r.ok, true, r.error);
  assert.equal(s.coins, before - 600);
  assert.equal(isRegionUnlocked(s, 'residencial'), true);
  // construir na região certa: moradia com afinidade +25%
  const casa = putReady(s, 'residencia', 10, 1);
  assert.equal(regionAffinityMult(s, casa), 1.25);
  assert.equal(effectiveValue(s, casa, 'housing'), 10 * 1.25);
  const casaCentro = getBuildingSafe(s, 0, 0);
  assert.equal(regionAffinityMult(s, casaCentro), 1); // sem punição, só sem bônus
  function getBuildingSafe(state, x, y) { return state.buildings.find((b) => b.x === x && b.y === y); }
});

test('F2 especialização no nível 3: escolha entre 2 bônus, persiste', () => {
  const s = richCity();
  const m = putReady(s, 'mercado', 1, 1);
  assert.equal(setSpecialization(s, m.id, 'produtividade').ok, false); // nível 1
  m.level = 3;
  assert.equal(setSpecialization(s, m.id, 'capacidade').ok, false); // não é opção comercial
  const baseRate = effectiveValue(s, m, 'rate');
  assert.equal(setSpecialization(s, m.id, 'produtividade').ok, true);
  assert.ok(effectiveValue(s, m, 'rate') > baseRate);
  assert.equal(setSpecialization(s, m.id, 'eficiencia').ok, false); // já especializado
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.buildings.find((b) => b.id === m.id).specialization, 'produtividade');
});

test('F2 economia: impostos, salários, manutenção e líquido no tick e no ledger', () => {
  const s = richCity();
  putReady(s, 'prefeitura', 3, 3);
  putReady(s, 'residencia', 1, 1);
  const mer = putReady(s, 'mercado', 2, 1);
  s.population = 10;
  const st = computeStats(s, T0);
  assert.ok(st.finance.taxes > 0, 'impostos');
  assert.ok(st.finance.salaries > 0, 'salários');
  assert.ok(st.finance.maintenance > 0, 'manutenção');
  assert.ok(Math.abs(st.finance.net - (st.finance.taxes - st.finance.salaries - st.finance.maintenance)) < 1e-9);
  const coinsBefore = s.coins;
  s.lastTick = T0;
  accrue(s, T0 + 10 * 60000); // 10 min: liquida finanças + produção acumulada
  assert.ok(mer.stored > 0);
  assert.ok(s.stats.taxesPaid > 0 && s.stats.salariesPaid > 0 && s.stats.maintenancePaid > 0);
  assert.ok(s.ledger.some((e) => e.type === 'finance'), 'ledger agregado de orçamento');
  assert.ok(Number.isInteger(s.coins), 'moedas inteiras');
  assert.ok(s.coins !== coinsBefore || st.finance.net === 0);
  // lucratividade por edifício
  assert.ok(buildingProfitPerMin(s, mer, st) > 0);
  const parque = putReady(s, 'parque', 5, 5);
  assert.ok(buildingProfitPerMin(s, parque, computeStats(s, T0)) < 0); // custo público
});

test('F2 tesouro com piso: líquido negativo não gera espiral de dívida', () => {
  const s = richCity();
  for (let i = 0; i < 6; i++) putReady(s, 'parque', i, 0); // só manutenção/salário, sem receita
  s.coins = 5;
  s.lastTick = T0;
  accrue(s, T0 + 60 * 60000);
  assert.ok(s.coins >= 0, `coins=${s.coins}`);
  assert.ok(s.treasuryDeficit > 0, 'déficit registrado, não dívida crescente');
});

test('F2 cadeia produtiva: matéria-prima -> produto -> comércio, com estoque', () => {
  const s = richCity();
  putReady(s, 'fazenda', 10, 10);
  putReady(s, 'fabrica_alimentos', 12, 12);
  putReady(s, 'mercado', 2, 10);
  putReady(s, 'deposito', 10, 13);
  s.lastTick = T0;
  accrue(s, T0 + 30 * 60000);
  assert.ok(s.stats.rawProduced > 0, 'matéria-prima produzida');
  assert.ok(s.stats.goodsProduced > 0, 'produtos processados');
  assert.ok(s.stock.raw >= 0 && s.stock.goods >= 0, 'estoque nunca negativo');
  const st = computeStats(s, T0 + 30 * 60000);
  assert.ok(s.stock.raw <= st.storageCap && s.stock.goods <= st.storageCap, 'respeita capacidade');
  // comércio com estoque vende melhor que sem estoque
  const semEstoque = richCity();
  const m1 = putReady(semEstoque, 'mercado', 2, 10);
  semEstoque.lastTick = T0;
  accrue(semEstoque, T0 + 30 * 60000);
  const comEstoque = richCity();
  comEstoque.stock.goods = 500;
  const m2 = putReady(comEstoque, 'mercado', 2, 10);
  comEstoque.lastTick = T0;
  accrue(comEstoque, T0 + 30 * 60000);
  assert.ok(m2.stored > m1.stored, `com estoque ${m2.stored} > sem ${m1.stored}`);
  assert.ok(m1.stored > 0, 'sem estoque ainda vende (reduzido, não zero)');
});

test('F2 armazenamento e logística limitam a cadeia', () => {
  const s = richCity();
  putReady(s, 'mineradora', 10, 10); // raw 10/min
  putReady(s, 'siderurgica', 12, 12); // processa 22/min, mas logística base é 8/min
  const st = computeStats(s, T0);
  assert.equal(st.logisticsCap, 8);
  s.lastTick = T0;
  accrue(s, T0 + 10 * 60000);
  // processado limitado pela logística: no máximo 8/min * 10min (+ margem)
  assert.ok(s.stats.goodsProduced <= 80 + 1, `goods=${s.stats.goodsProduced}`);
  // depósito + garagem aumentam estoque e logística
  const capBefore = st.storageCap;
  putReady(s, 'deposito', 10, 13);
  putReady(s, 'garagem_caminhoes', 11, 13);
  const st2 = computeStats(s, T0);
  assert.ok(st2.storageCap > capBefore);
  assert.ok(st2.logisticsCap > 8);
  // estoque respeita teto mesmo com produção longa
  s.lastTick = T0 + 10 * 60000;
  accrue(s, T0 + 100000 * 60000);
  assert.ok(s.stock.raw <= st2.storageCap && s.stock.goods <= st2.storageCap);
});

test('F2 população: classes, vagas, desemprego, salário e necessidades', () => {
  const s = richCity();
  putReady(s, 'residencia', 0, 0);       // baixa 10
  putReady(s, 'casa_geminada', 10, 0);   // média 22 (região residencial +25%)
  putReady(s, 'mansao', 12, 2);          // alta 12
  putReady(s, 'mercado', 2, 10);         // empregos + comida
  s.population = 40;
  const st = computeStats(s, T0);
  assert.ok(st.populationByClass.baixa > 0 && st.populationByClass.media > 0 && st.populationByClass.alta > 0,
    JSON.stringify(st.populationByClass));
  assert.ok(st.jobs > 0 && st.vacancies >= 0 && st.unemployed >= 0);
  assert.ok(st.avgSalary > 0);
  for (const need of ['moradia', 'alimentacao', 'saude', 'educacao', 'seguranca', 'lazer',
    'transporte', 'emprego', 'comercio', 'meioAmbiente']) {
    assert.ok(typeof st.needs[need] === 'number' && st.needs[need] >= 0 && st.needs[need] <= 100, need);
  }
  // sem escola/posto, educação e saúde ficam baixas; construindo, sobem
  assert.equal(st.needs.educacao, 0);
  putReady(s, 'escola', 1, 1); putReady(s, 'posto', 2, 1);
  const st2 = computeStats(s, T0);
  assert.ok(st2.needs.educacao > 0 && st2.needs.saude > 0);
  assert.ok(st2.satisfaction >= st.satisfaction);
  // distribuição por região soma ~ população
  const regionSum = Object.values(st.populationByRegion).reduce((a, v) => a + v, 0);
  assert.ok(Math.abs(regionSum - st.population) <= 4);
});

test('F2 gestores: recrutar com RNG semeado, duplicata vira fragmentos, demitir', () => {
  const s = richCity();
  const seq = [0.1, 0]; // comum, primeiro do pool (Ana)
  let i = 0;
  const rng = () => seq[i++ % seq.length];
  const r1 = recruitManager(s, T0, rng);
  assert.equal(r1.ok, true);
  assert.equal(r1.manager.rarity, 'comum');
  assert.equal(s.managers.length, 1);
  const r2 = recruitManager(s, T0, rng); // mesma Ana -> duplicata
  assert.equal(r2.duplicate, true);
  assert.equal(s.managers.length, 1);
  assert.ok(r1.manager.fragments > 0);
  // fragmentos suficientes sobem estrela
  r1.manager.fragments = 30;
  assert.equal(upgradeManagerStar(s, r1.manager.uid).ok, true);
  assert.equal(r1.manager.stars, 1);
  // XP/nível sobem com o tempo atribuído
  assignManager(s, r1.manager.uid, { kind: 'category', value: 'Comercial' });
  s.lastTick = T0;
  accrue(s, T0 + 200 * 60000);
  assert.ok(r1.manager.level >= 2, `nível=${r1.manager.level}`);
  assert.equal(dismissManager(s, r1.manager.uid, T0).ok, true);
  assert.equal(s.managers.length, 0);
  // sem moedas não recruta
  s.coins = 10;
  assert.equal(recruitManager(s, T0, rng).ok, false);
});

test('F2 bônus de gestor é mensurável na produção e nas finanças', () => {
  const s = richCity();
  const mer = putReady(s, 'mercado', 2, 10);
  const baseRate = effectiveValue(s, mer, 'rate');
  const seq = [0.1, 0]; let i = 0;
  const r = recruitManager(s, T0, () => seq[i++ % seq.length]); // Ana: +produção comercial
  // sem atribuição, bônus inativo
  assert.equal(effectiveValue(s, mer, 'rate'), baseRate);
  assignManager(s, r.manager.uid, { kind: 'category', value: 'Comercial' });
  const boosted = effectiveValue(s, mer, 'rate');
  assert.ok(boosted > baseRate, `${boosted} > ${baseRate}`);
  assert.ok(Math.abs(boosted / baseRate - (1 + managerBonusValue(r.manager))) < 0.01);
  // gestor de impostos aumenta arrecadação
  const s2 = richCity();
  putReady(s2, 'residencia', 0, 0); s2.population = 10;
  const taxesBefore = computeStats(s2, T0).finance.taxes;
  const seq2 = [0.9, 0]; let j = 0; // rara (0.55+0.25=0.80..0.92), primeira rara = Gabi Finanças
  const g = recruitManager(s2, T0, () => seq2[j++ % seq2.length]);
  assert.equal(g.manager.skill.kind, 'tax');
  assignManager(s2, g.manager.uid, { kind: 'function', value: 'tax' });
  assert.ok(computeStats(s2, T0).finance.taxes > taxesBefore);
});

test('F2 serviços: cobertura por tipo e influência regional', () => {
  const s = richCity();
  putReady(s, 'residencia', 0, 0);
  s.population = 10;
  let st = computeStats(s, T0);
  assert.equal(st.serviceCoverage.saude, 0);
  putReady(s, 'posto', 1, 0); // centro: afinidade de serviços +25%
  st = computeStats(s, T0);
  assert.ok(st.serviceCap.saude >= 75, `cap=${st.serviceCap.saude}`); // 60 * 1.25
  assert.equal(st.serviceCoverage.saude, 100);
  assert.ok(st.serviceByRegion.centro.saude > 0);
  for (const t of ['seguranca', 'bombeiros', 'agua', 'saneamento', 'transporte', 'limpeza']) {
    assert.ok(typeof st.serviceCoverage[t] === 'number', t);
  }
  putReady(s, 'delegacia', 2, 0); putReady(s, 'bombeiros', 3, 0);
  putReady(s, 'torre_agua', 4, 0); putReady(s, 'saneamento', 5, 0);
  putReady(s, 'terminal_onibus', 6, 0); putReady(s, 'reciclagem', 7, 0);
  st = computeStats(s, T0);
  for (const t of ['seguranca', 'bombeiros', 'agua', 'saneamento', 'transporte', 'limpeza']) {
    assert.ok(st.serviceCoverage[t] > 0, `${t}=${st.serviceCoverage[t]}`);
  }
});

test('F2 meio ambiente: poluição derruba, verde/reciclagem recuperam', () => {
  const s = richCity();
  const clean = computeStats(s, T0).environmentQuality;
  putReady(s, 'mineradora', 10, 10);
  putReady(s, 'siderurgica', 12, 12);
  const dirty = computeStats(s, T0);
  assert.ok(dirty.environmentQuality < clean);
  assert.ok(dirty.pollution > 0);
  putReady(s, 'parque', 0, 0); putReady(s, 'reciclagem', 1, 0); putReady(s, 'usina_solar', 2, 2);
  const better = computeStats(s, T0);
  assert.ok(better.environmentQuality > dirty.environmentQuality);
  assert.ok(better.needs.meioAmbiente > dirty.needs.meioAmbiente);
});

test('F2 crises: gatilho com RNG semeado, decisão com efeito e cooldown', () => {
  const s = richCity(100);
  s.coins = 5000;
  const crisis = maybeTriggerCrisis(s, T0, () => 0, 60); // rng 0 = sempre dispara
  assert.ok(crisis, 'crise disparou');
  assert.ok(s.crisis);
  // segunda crise não dispara com uma ativa / em cooldown
  assert.equal(maybeTriggerCrisis(s, T0 + 60000, () => 0, 60), null);
  const option = crisis.options[0];
  const coinsBefore = s.coins;
  const r = resolveCrisis(s, option.id, T0);
  assert.equal(r.ok, true);
  assert.equal(s.coins, coinsBefore + option.coins);
  assert.equal(s.crisis, null);
  assert.equal(s.stats.crisesResolved, 1);
  assert.ok(s.activeEffects.length >= 1);
  // cidade pequena não tem crise
  const small = createState(T0);
  assert.equal(maybeTriggerCrisis(small, T0, () => 0, 60), null);
});

test('F2 missões diárias/semanais resetam por período e pagam uma vez', () => {
  const s = richCity();
  const daily = dailyMissions(s, T0);
  assert.equal(daily.length, 3);
  assert.equal(weeklyMissions(s, T0).length, 3);
  // cumpre a primeira diária mexendo na métrica dela
  const target = daily[0];
  if (target.metric === 'population') {
    putReady(s, 'residencia', 0, 0); putReady(s, 'residencia', 1, 0);
    putReady(s, 'residencia', 2, 0); putReady(s, 'mercado', 3, 0);
    s.population = target.target;
  } else {
    s.stats[target.metric] = (s.stats[target.metric] || 0) + target.target;
  }
  const after = dailyMissions(s, T0).find((m) => m.templateId === target.templateId);
  assert.equal(after.done, true, JSON.stringify(after));
  const coinsBefore = s.coins;
  assert.equal(claimPeriodMission(s, 'daily', target.templateId, T0).ok, true);
  assert.ok(s.coins > coinsBefore);
  assert.equal(claimPeriodMission(s, 'daily', target.templateId, T0).ok, false); // uma vez só
  // no dia seguinte, reseta (nova chave, baseline novo, sem resgate)
  const tomorrow = T0 + 24 * 3600 * 1000;
  const next = dailyMissions(s, tomorrow);
  assert.ok(next.every((m) => !m.claimed));
});

test('F2 conquistas e evento local com fichas e colecionável', () => {
  const s = richCity();
  putReady(s, 'parque', 0, 0);
  const ach = achievementProgress(s, { id: 'a_primeira_obra', metric: 'built', target: 1 }, T0);
  assert.equal(ach.done, true);
  assert.equal(claimAchievement(s, 'a_primeira_obra', T0).ok, true);
  assert.equal(claimAchievement(s, 'a_primeira_obra', T0).ok, false);
  // evento local: etapas por baseline do mês
  let ev = eventProgress(s, T0);
  assert.ok(ev.event.name);
  assert.equal(ev.stages.length, 3);
  s.stats.collected += 500;
  ev = eventProgress(s, T0);
  assert.equal(ev.stages[0].done, true);
  const claim = claimEventStage(s, 'e1', T0);
  assert.equal(claim.ok, true);
  assert.ok(s.eventTokens >= 20);
  s.stats.built += 3; s.stats.goodsProduced += 300;
  assert.equal(claimEventStage(s, 'e2', T0).ok, true);
  const final = claimEventStage(s, 'e3', T0);
  assert.equal(final.ok, true);
  assert.ok(final.collectible && s.collectibles.includes(final.collectible));
  const exchange = exchangeEventTokens(s, T0);
  assert.equal(exchange.ok, true);
  assert.ok(exchange.coins > 0 && s.eventTokens === 0);
});

test('F2 save completo: round-trip de todos os sistemas novos', () => {
  const s = richCity(50);
  putReady(s, 'mercado', 2, 10);
  const fab = putReady(s, 'fabrica_alimentos', 12, 12);
  fab.level = 3; fab.specialization = 'produtividade';
  s.stock = { raw: 33, goods: 77 };
  s.eventTokens = 42; s.collectibles = ['🏆 Troféu X'];
  const seq = [0.1, 0]; let i = 0;
  const r = recruitManager(s, T0, () => seq[i++ % seq.length]);
  assignManager(s, r.manager.uid, { kind: 'category', value: 'Comercial' });
  s.achievementsClaimed = ['a_primeira_obra'];
  const restored = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(restored.version, 3);
  assert.deepEqual(restored.regionsUnlocked, s.regionsUnlocked);
  assert.deepEqual(restored.stock, { raw: 33, goods: 77 });
  assert.equal(restored.eventTokens, 42);
  assert.deepEqual(restored.collectibles, ['🏆 Troféu X']);
  assert.equal(restored.managers.length, 1);
  assert.equal(restored.managers[0].assignedTo.value, 'Comercial');
  assert.equal(restored.buildings.find((b) => b.id === fab.id).specialization, 'produtividade');
  assert.deepEqual(restored.achievementsClaimed, ['a_primeira_obra']);
});

test('F2 compatibilidade: save da Fase 1 (v1) migra sem perder a cidade', () => {
  const fase1 = {
    version: 1, coins: 7777, gems: 55, territory: 1, gridSize: 12,
    cityName: 'Cidade Antiga', population: 18,
    ledger: [{ t: T0, type: 'collect', desc: 'Coleta: Mercado', coins: 40, gems: 0 }],
    buildings: [
      { id: 1, type: 'prefeitura', x: 3, y: 3, level: 2, pendingLevel: 0, rotation: 1, placedAt: T0, readyAt: T0, stored: 10, invested: 0 },
      { id: 2, type: 'residencia', x: 10, y: 1, level: 1, pendingLevel: 0, rotation: 0, placedAt: T0, readyAt: T0, stored: 0, invested: 150 },
      { id: 3, type: 'mercado', x: 1, y: 10, level: 3, pendingLevel: 0, rotation: 2, placedAt: T0, readyAt: T0, stored: 30, invested: 900 },
    ],
    freeResidenceUsed: true, missionsClaimed: ['m_prefeitura'],
    stats: { built: 3, collected: 500, upgraded: 3, expansions: 1, demolished: 0, builtByType: { prefeitura: 1 } },
    tutorialDone: true, soundOn: false, createdAt: T0, lastSeen: T0, lastTick: T0, maxSeen: T0,
  };
  const r = deserializeState(JSON.stringify(fase1), T0);
  assert.equal(r.recovered, false);
  assert.equal(r.state.version, 3);
  assert.equal(r.state.coins, 7777);
  assert.equal(r.state.cityName, 'Cidade Antiga');
  assert.equal(r.state.buildings.length, 3);
  // regiões com edifícios da Fase 1 já vêm desbloqueadas (nada fica preso)
  assert.ok(r.state.regionsUnlocked.includes('centro'));
  assert.ok(r.state.regionsUnlocked.includes('residencial'));
  assert.ok(r.state.regionsUnlocked.includes('comercial'));
  assert.deepEqual(r.state.stock, { raw: 0, goods: 0 });
  assert.deepEqual(r.state.managers, []);
  // e o jogo continua jogável a partir do save migrado
  const st = computeStats(r.state, T0);
  assert.ok(st.housing > 0);
  r.state.lastTick = T0;
  accrue(r.state, T0 + 5 * 60000);
});

test('F2 offline com cadeia/finanças não duplica nem negativiza estoque', () => {
  const s = richCity();
  putReady(s, 'fazenda', 10, 10);
  putReady(s, 'fabrica_alimentos', 12, 12);
  putReady(s, 'mercado', 2, 10);
  s.lastSeen = T0; s.maxSeen = T0; s.lastTick = T0;
  const off1 = applyOffline(s, T0 + 8 * 3600 * 1000);
  assert.ok(off1.coins > 0);
  assert.ok(s.stock.raw >= 0 && s.stock.goods >= 0);
  const coinsAfter = s.coins;
  const goodsAfter = s.stats.goodsProduced;
  const off2 = applyOffline(s, T0 + 8 * 3600 * 1000); // reabrir no mesmo instante
  assert.equal(off2.coins, 0);
  assert.equal(s.coins, coinsAfter);
  assert.equal(s.stats.goodsProduced, goodsAfter);
});

test('F2 desempenho: tick com 200 edifícios é leve', () => {
  const s = richCity();
  const types = ['residencia', 'mercado', 'oficina', 'parque', 'escola'];
  let placed = 0;
  for (let y = 0; y < 16 && placed < 200; y++) {
    for (let x = 0; x < 16 && placed < 200; x++) {
      const r = placeBuilding(s, types[placed % types.length], x, y, T0, 0,
        { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) { ready(s, r.building); placed++; }
    }
  }
  assert.equal(placed, 200);
  s.population = 500;
  s.lastTick = T0;
  const start = performance.now();
  const TICKS = 100;
  for (let i = 1; i <= TICKS; i++) accrue(s, T0 + i * 1000, () => 0.99);
  const elapsed = performance.now() - start;
  const perTick = elapsed / TICKS;
  console.log(`  [perf] tick com 200 edifícios: ${perTick.toFixed(3)} ms/tick (${TICKS} ticks)`);
  assert.ok(perTick < 16, `tick lento demais: ${perTick}ms`);
});

test('F2 balanceamento: cidade inicial progride sem compras e sem líquido negativo estrutural', () => {
  // Simulação de sanidade: prefeitura+residência+mercado (início real do jogo),
  // 2h de jogo com coleta periódica. Mede se dá p/ pagar a 1ª expansão (800)
  // e se o líquido do orçamento não é um buraco sem fundo.
  const s = createState(T0);
  const pref = putReady(s, 'prefeitura', 3, 3);
  const res = putReady(s, 'residencia', 1, 1);
  const mer = putReady(s, 'mercado', 2, 1);
  assert.equal(s.coins, 4700); // 5000 - 300 do mercado
  let collected = 0;
  s.lastTick = T0;
  for (let min = 5; min <= 120; min += 5) {
    accrue(s, T0 + min * 60000, () => 0.99);
    for (const b of [pref, res, mer]) {
      const r = collectBuilding(s, b.id, T0 + min * 60000);
      if (r.ok) collected += r.amount;
    }
  }
  const st = computeStats(s, T0 + 120 * 60000);
  console.log(`  [balance] 2h cidade inicial: coletado=${collected} moedas, saldo=${Math.floor(s.coins)}, ` +
    `pop=${st.population}, líquido orçamento=${st.finance.net.toFixed(2)}/min, produção=${(st.totalRate * st.productivity).toFixed(1)}/min`);
  assert.ok(collected > 800, `coletado em 2h deveria pagar a expansão: ${collected}`);
  assert.ok(s.coins > 4700, 'saldo cresce jogando, sem compras reais');
  assert.ok(st.finance.net > -2, `líquido estrutural ok: ${st.finance.net}`);
});
