// City Empire — testes da Fase 5 (módulos 5.1 império local + 5.2 online
// no servidor local). Sem deploy: contas de teste contra o backend real
// em porta efêmera, banco em memória.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  createState, placeBuilding, computeStats, accrue, applyOffline,
  serializeState, deserializeState, placementCost, empireSummary, empireCities,
  foundCity, foundCityCost, switchCity, generateTerrain, internalPrice,
  createTradeRoute, deleteTradeRoute, processTradeRoutes, createScenario,
  startScenario, scenarioProgress, checkScenario, setDifficulty, setPolicy,
  setCityTheme, setCitySpecialization, maybeTriggerNarrative, resolveNarrative,
  startSpaceMission, claimSpaceMission, syncActiveCity,
} from '../src/core/sim.js';
import { BUILDINGS, BALANCE } from '../src/data/buildings.js';
import { createApp } from '../server/app.mjs';

const T0 = 1_700_000_000_000;
const MIN = 60000;

function capital({ coins = 200000, population = 120 } = {}) {
  const s = createState(T0);
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  placeBuilding(s, 'mercado', 5, 5, T0);
  placeBuilding(s, 'usina', 6, 0, T0);
  // torres prontas = moradia suficiente p/ a população dos testes
  for (let i = 0; i < 8; i++) {
    s.buildings.push({ id: 5000 + i, type: 'torre_residencial', x: i % 4 * 2, y: Math.floor(i / 4) * 2,
      level: 1, rotation: 0, stored: 0, placedAt: T0, readyAt: T0, invested: 4500 });
  }
  for (const b of s.buildings) { b.readyAt = T0; b.stored = 0; }
  s.population = population;
  s.coins = coins;
  s.lastTick = T0; s.lastSeen = T0; s.maxSeen = T0;
  return s;
}
function foundSecond(s, name = 'Porto Azul') {
  const r = foundCity(s, { name, specialization: 'comercial', terrainFeature: 'litoral', theme: 'moderno', emblem: '⚓' }, T0);
  assert.equal(r.ok, true, r.error);
  return r;
}

test('5.1 catálogo futurista: 53 edifícios, era nível 7+', () => {
  assert.equal(Object.keys(BUILDINGS).length, 53);
  for (const id of ['centro_ia', 'fabrica_robotica', 'laboratorio_bio', 'usina_fusao',
    'torre_telecom', 'centro_espacial', 'plataforma_satelites']) {
    assert.ok(BUILDINGS[id], id);
    assert.equal(BUILDINGS[id].category, 'Futurista');
    assert.ok(BUILDINGS[id].unlockLevel >= 7);
  }
});

test('5.1 fundar 2ª cidade: custo, nível exigido, tesouro compartilhado', () => {
  const poor = capital({ coins: 100 });
  assert.equal(foundCity(poor, { name: 'X' }, T0).ok, false); // sem moedas
  const young = capital({ population: 10 });
  assert.equal(foundCity(young, { name: 'X' }, T0).ok, false); // nível baixo
  const s = capital();
  const before = s.coins;
  assert.deepEqual(foundCityCost(s), { cost: 12000, requiredLevel: 3 });
  foundSecond(s);
  assert.equal(s.coins, before - 12000);
  assert.equal(s.cityName, 'Porto Azul'); // alterna para a nova
  assert.equal(s.citySpecialization, 'comercial');
  assert.equal(s.terrain.feature, 'litoral');
  const summary = empireSummary(s, T0);
  assert.equal(summary.cityCount, 2);
  assert.ok(summary.population >= 120);
  assert.equal(summary.coins, s.coins);
  // nome duplicado recusado
  assert.equal(foundCity(s, { name: 'Porto Azul' }, T0).ok, false);
});

test('5.1 alternar cidades preserva edifícios, estoque e população', () => {
  const s = capital();
  s.stock.goods = 77;
  const capitalBuildings = s.buildings.length;
  foundSecond(s);
  assert.equal(s.buildings.length, 0); // cidade nova começa vazia
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  placeBuilding(s, 'residencia', 1, 1, T0);
  s.stock.raw = 33;
  const cities = empireCities(s, T0);
  const cap = cities.find((c) => c.name !== 'Porto Azul');
  const r = switchCity(s, cap.id, T0);
  assert.equal(r.ok, true);
  assert.equal(s.buildings.length, capitalBuildings);
  assert.equal(s.stock.goods, 77);
  assert.equal(s.population, 120);
  const porto = empireCities(s, T0).find((c) => c.name === 'Porto Azul');
  switchCity(s, porto.id, T0);
  assert.equal(s.buildings.length, 2);
  assert.equal(s.stock.raw, 33);
});

test('5.1 limite de 4 cidades', () => {
  const s = capital({ coins: 1000000, population: 1200 }); // capital nível 8
  for (const name of ['Cidade B', 'Cidade C', 'Cidade D']) {
    const r = foundCity(s, { name }, T0);
    assert.equal(r.ok, true, `${name}: ${r.error}`);
  }
  assert.equal(empireSummary(s, T0).cityCount, 4);
  assert.equal(foundCityCost(s), null);
  assert.equal(foundCity(s, { name: 'Cidade E' }, T0).ok, false);
});

test('5.1 cidade inativa produz no tick e offline sem duplicar', () => {
  const s = capital();
  foundSecond(s);
  // volta à capital; Porto Azul fica inativa (sem edifícios produtivos,
  // então damos um mercado a ela antes de sair)
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  const m = placeBuilding(s, 'mercado', 5, 5, T0).building;
  m.readyAt = T0;
  const cap = empireCities(s, T0).find((c) => c.name !== 'Porto Azul');
  switchCity(s, cap.id, T0);
  s.lastTick = T0;
  accrue(s, T0 + 30 * MIN);
  const porto = empireCities(s, T0 + 30 * MIN).find((c) => c.name === 'Porto Azul');
  assert.ok(porto.buildings >= 2);
  const snap = s.empire.cities.find((c) => c.name === 'Porto Azul');
  const storedAfterTick = snap.buildings.find((b) => b.type === 'mercado').stored;
  assert.ok(storedAfterTick > 0, `mercado inativo produziu ${storedAfterTick}`);
  // offline: 4h fora, depois alternar não duplica a mesma janela
  const off = applyOffline(s, T0 + 30 * MIN + 4 * 3600_000);
  assert.ok(off);
  const storedAfterOffline = s.empire.cities.find((c) => c.name === 'Porto Azul')
    .buildings.find((b) => b.type === 'mercado').stored;
  assert.ok(storedAfterOffline >= storedAfterTick);
  switchCity(s, porto.id, T0 + 30 * MIN + 4 * 3600_000);
  const storedAfterSwitch = s.buildings.find((b) => b.type === 'mercado').stored;
  assert.ok(storedAfterSwitch <= storedAfterOffline + 1,
    `sem duplicar: ${storedAfterSwitch} vs ${storedAfterOffline}`);
});

test('5.1 migração de save v2 vira capital sem perder nada', () => {
  const s = capital();
  const v3 = JSON.parse(serializeState(s, T0));
  const v2 = { ...v3, version: 2 };
  delete v2.empire; delete v2.policies; delete v2.cityTheme;
  delete v2.citySpecialization; delete v2.terrain; delete v2.spaceMissions;
  const restored = deserializeState(JSON.stringify(v2), T0).state;
  assert.ok(restored);
  assert.equal(restored.cityName, s.cityName);
  assert.equal(restored.buildings.length, s.buildings.length);
  assert.equal(restored.coins, s.coins);
  assert.equal(empireSummary(restored, T0).cityCount, 1);
  // round-trip v3 com 2 cidades
  foundSecond(s);
  const back = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(empireSummary(back, T0).cityCount, 2);
  assert.equal(back.cityName, 'Porto Azul');
});

test('5.1 comércio interno move estoque, cobra logística+taxa, respeita limites', () => {
  const s = capital();
  s.stock.goods = 200;
  foundSecond(s);
  const cities = empireCities(s, T0);
  const cap = cities.find((c) => c.name !== 'Porto Azul');
  const porto = cities.find((c) => c.name === 'Porto Azul');
  assert.equal(createTradeRoute(s, { fromCityId: cap.id, toCityId: cap.id, resource: 'goods', perMin: 5 }, T0).ok, false);
  const r = createTradeRoute(s, { fromCityId: cap.id, toCityId: porto.id, resource: 'goods', perMin: 10 }, T0);
  assert.equal(r.ok, true, r.error);
  const coinsBefore = s.coins;
  const moved = processTradeRoutes(s, 10, T0 + 10 * MIN); // 100 unidades
  assert.equal(Math.round(moved.moved), 100);
  assert.ok(moved.cost > 0 && s.coins === coinsBefore - moved.cost);
  const after = empireCities(s, T0);
  assert.equal(Math.round(after.find((c) => c.id === cap.id).stock.goods), 100);
  assert.equal(Math.round(after.find((c) => c.id === porto.id).stock.goods), 100);
  // sem estoque na origem, não move nem cobra
  const coins2 = s.coins;
  processTradeRoutes(s, 100, T0 + 200 * MIN);
  const after2 = empireCities(s, T0);
  assert.ok(after2.find((c) => c.id === cap.id).stock.goods >= 0);
  assert.ok(s.coins <= coins2);
  assert.equal(deleteTradeRoute(s, r.route.id).ok, true);
});

test('5.1 preço interno sobe na escassez e cai no excedente', () => {
  const s = capital();
  s.stock.goods = 0; syncActiveCity(s);
  const scarce = internalPrice(s, 'goods', T0);
  s.stock.goods = 5000; syncActiveCity(s);
  const plenty = internalPrice(s, 'goods', T0);
  assert.ok(scarce > plenty, `${scarce} > ${plenty}`);
});

test('5.1 terreno procedural reproduzível pela semente, com bônus real', () => {
  const a = generateTerrain('porto-azul', 'rio');
  const b = generateTerrain('porto-azul', 'rio');
  assert.deepEqual(a, b);
  const c = generateTerrain('outra-semente', 'rio');
  assert.notDeepEqual(a.features, c.features);
  assert.ok(a.features.length > 0);
  const s = capital();
  s.terrain = generateTerrain('x', 'jazida');
  const withDeposit = computeStats(s, T0);
  s.terrain = generateTerrain('x', 'planicie');
  const plain = computeStats(s, T0);
  assert.ok(withDeposit.rawRate >= plain.rawRate);
});

test('5.1 cenário: criar, jogar, concluir com recompensa uma vez', () => {
  const s = capital();
  const created = createScenario(s, { name: 'Corrida', startCoins: 7000, startGems: 5,
    gridSize: 8, objectiveType: 'buildings', target: 2, difficulty: 'facil' }, T0);
  assert.equal(created.ok, true, created.error);
  const coinsBefore = s.coins; const gemsBefore = s.gems;
  const started = startScenario(s, created.scenario.id, T0);
  assert.equal(started.ok, true, started.error);
  assert.equal(s.coins, coinsBefore + 7000);
  assert.equal(s.gems, gemsBefore + 5);
  assert.equal(s.empire.difficulty, 'facil');
  placeBuilding(s, 'prefeitura', 3, 3, T0);
  assert.equal(scenarioProgress(s, created.scenario, T0).done, false);
  placeBuilding(s, 'residencia', 1, 1, T0);
  const done = checkScenario(s, T0);
  assert.ok(done && done.rewardClaimed);
  assert.equal(s.coins, coinsBefore + 7000 + BALANCE.scenarioRewardCoins);
  assert.equal(checkScenario(s, T0), null); // não paga duas vezes
});

test('5.1 dificuldade afeta custo e produção; crises reduzidas persistem', () => {
  const s = capital();
  const normalCost = placementCost(s, 'mercado');
  setDifficulty(s, 'facil', true);
  assert.ok(placementCost(s, 'mercado') < normalCost);
  const easyProd = computeStats(s, T0).productivity;
  setDifficulty(s, 'dificil', false);
  assert.ok(placementCost(s, 'mercado') > normalCost);
  assert.ok(computeStats(s, T0).productivity < easyProd);
  setDifficulty(s, 'normal', true);
  const back = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(back.empire.crisisReduced, true);
});

test('5.1 políticas: imposto alto arrecada mais e derruba aprovação', () => {
  const s = capital();
  setPolicy(s, 'taxRate', 'baixa');
  const low = computeStats(s, T0);
  setPolicy(s, 'taxRate', 'alta');
  const high = computeStats(s, T0);
  assert.ok(high.finance.taxes > low.finance.taxes);
  assert.ok(high.approval < low.approval);
  assert.ok(high.satisfaction <= low.satisfaction);
  setPolicy(s, 'incentive', 'verde');
  const green = computeStats(s, T0);
  assert.ok(green.pollution <= high.pollution);
  assert.equal(setPolicy(s, 'taxRate', 'invalida').ok, false);
});

test('5.1 tema e especialização persistem e especialização dá bônus', () => {
  const s = capital();
  assert.equal(setCityTheme(s, 'futurista').ok, true);
  assert.equal(setCitySpecialization(s, 'comercial').ok, true);
  const commercial = computeStats(s, T0).finance.revenueRate;
  setCitySpecialization(s, 'capital');
  const plain = computeStats(s, T0).finance.revenueRate;
  assert.ok(commercial > plain, `${commercial} > ${plain}`);
  const back = deserializeState(serializeState(s, T0), T0).state;
  assert.equal(back.cityTheme, 'futurista');
});

test('5.1 futurista: IA/automação/satélite têm efeito mensurável', () => {
  const s = capital({ population: 1200 });
  s.gridSize = 16; s.regionsUnlocked = ['centro', 'residencial', 'comercial', 'industrial'];
  s.world.eraIndex = 4; // Fase 9: catálogo futurista exige a era correspondente
  const base = computeStats(s, T0);
  const ia = placeBuilding(s, 'centro_ia', 0, 8, T0);
  assert.equal(ia.ok, true, ia.error);
  ia.building.readyAt = T0;
  const robot = placeBuilding(s, 'fabrica_robotica', 3, 8, T0);
  robot.building.readyAt = T0;
  const sat = placeBuilding(s, 'plataforma_satelites', 6, 8, T0);
  // nível 8 exige população 1700 p/ desbloquear via UI; aqui forçamos o
  // edifício pronto para medir o efeito (desbloqueio é regra de placement)
  if (!sat.ok) {
    s.buildings.push({ id: 9999, type: 'plataforma_satelites', x: 6, y: 8, level: 1,
      rotation: 0, stored: 0, placedAt: T0, readyAt: T0, invested: 0 });
  } else sat.building.readyAt = T0;
  const after = computeStats(s, T0);
  assert.ok(after.tech.aiBoost > 0);
  assert.ok(after.tech.automation > 0);
  assert.ok(after.tech.satellite > 0);
  assert.ok(after.productivity > base.productivity);
  assert.ok(after.logisticsCap > base.logisticsCap);
});

test('5.1 programa espacial: exige base, temporizador e recompensa única', () => {
  const s = capital({ population: 2000 });
  assert.equal(startSpaceMission(s, 'satelite_comunicacao', T0).ok, false); // sem centro espacial
  s.buildings.push({ id: 9001, type: 'centro_espacial', x: 0, y: 4, level: 1,
    rotation: 0, stored: 0, placedAt: T0, readyAt: T0, invested: 0 });
  const coinsBefore = s.coins;
  const r = startSpaceMission(s, 'satelite_comunicacao', T0);
  assert.equal(r.ok, true, r.error);
  assert.equal(s.coins, coinsBefore - 8000);
  assert.equal(startSpaceMission(s, 'satelite_comunicacao', T0).ok, false); // já em andamento
  assert.equal(claimSpaceMission(s, r.run.uid, T0 + 60 * MIN).ok, false); // cedo demais
  const claim = claimSpaceMission(s, r.run.uid, T0 + 121 * MIN);
  assert.equal(claim.ok, true, claim.error);
  assert.equal(s.coins, coinsBefore - 8000 + 12000);
  assert.equal(s.spaceResources, 1);
  assert.equal(claimSpaceMission(s, r.run.uid, T0 + 122 * MIN).ok, false); // uma vez só
});

test('5.1 narrativa: decisão altera relações e não repete', () => {
  const s = capital();
  const event = maybeTriggerNarrative(s, T0, () => 0, 60);
  assert.ok(event, 'evento disparou com rng forçado');
  const coinsBefore = s.coins;
  const r = resolveNarrative(s, event.options[0].id, T0);
  assert.equal(r.ok, true, r.error);
  assert.equal(s.coins, coinsBefore + (event.options[0].coins || 0));
  assert.equal(s.empire.narrative.history.length, 1);
  assert.equal(resolveNarrative(s, event.options[0].id, T0).ok, false);
  const relations = Object.values(s.empire.characters).reduce((a, v) => a + Math.abs(v), 0);
  assert.ok(relations > 0);
});

test('5.1 desempenho: tick com 4 cidades continua rápido', () => {
  const s = capital({ coins: 1000000, population: 1200 });
  for (const name of ['B', 'C', 'D']) {
    foundCity(s, { name }, T0);
    placeBuilding(s, 'prefeitura', 3, 3, T0);
    for (let i = 0; i < 6; i++) placeBuilding(s, 'residencia', i, 0, T0);
    placeBuilding(s, 'mercado', 5, 5, T0);
    for (const b of s.buildings) b.readyAt = T0;
  }
  assert.equal(empireSummary(s, T0).cityCount, 4);
  s.lastTick = T0;
  const start = performance.now();
  for (let i = 1; i <= 60; i++) accrue(s, T0 + i * MIN);
  const elapsed = performance.now() - start;
  assert.ok(elapsed < 2000, `60 ticks com 4 cidades: ${elapsed.toFixed(1)}ms`);
});

// ---------------- 5.2 servidor local ----------------
let server; let base;
const ADMIN = { email: 'admin5@cityempire.test', password: 'senha-admin-forte' };
before(async () => {
  const app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
let seq = 0;
async function registerUser(name) {
  seq += 1;
  const r = await api('/api/auth/register', { method: 'POST', body: {
    email: `fase5-${seq}@exemplo.com`, password: 'senha-forte-123',
    displayName: `${name} ${seq}`, consent: true } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data;
}
function makeSave({ coins = 5000, goods = 0, raw = 0, collected = 0, cityName = 'Nova Aurora' } = {}) {
  const now = Date.now();
  const s = createState(now);
  s.cityName = cityName;
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10;
  s.stock.goods = goods; s.stock.raw = raw;
  s.stats.collected = collected;
  syncActiveCity(s);
  return JSON.parse(serializeState(s, now));
}
async function syncUser(user, save) {
  const current = await api('/api/sync', { token: user.token });
  const revision = current.data.hasCity ? current.data.revision : 0;
  const r = await api('/api/sync', { method: 'POST', token: user.token,
    body: { save, baseRevision: revision, idempotencyKey: `k-${Math.random()}` } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  return r.data;
}
async function befriend(a, b) {
  const req = await api('/api/friends/request', { method: 'POST', token: a.token, body: { userId: b.user.id } });
  assert.equal(req.status, 201, JSON.stringify(req.data));
  const list = await api('/api/friends', { token: b.token });
  const incoming = list.data.incoming[0];
  const acc = await api(`/api/friends/${incoming.id}/accept`, { method: 'POST', token: b.token, body: {} });
  assert.equal(acc.status, 200, JSON.stringify(acc.data));
}

test('5.2 alianças: criar, pedir, convidar, papéis e permissões', async () => {
  const leader = await registerUser('Lider');
  const member = await registerUser('Membro');
  const outsider = await registerUser('Fora');
  const created = await api('/api/alliances', { method: 'POST', token: leader.token,
    body: { name: 'Guardiões do Vale', symbol: '🛡️', description: 'Teste' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const allianceId = created.data.alliance.id;
  assert.equal(created.data.alliance.myRole, 'leader');
  // segunda aliança do mesmo jogador é recusada
  assert.equal((await api('/api/alliances', { method: 'POST', token: leader.token,
    body: { name: 'Outra' } })).status, 409);
  // não-membro não vê interno (membros/pedidos)
  const publicView = await api(`/api/alliances/${allianceId}`, { token: outsider.token });
  assert.equal(publicView.status, 200);
  assert.equal(publicView.data.alliance.mission, null); // interno oculto
  assert.ok(publicView.data.alliance.members.every((m) => m.userId === undefined));
  // pedido de entrada + aceite por oficial/líder
  const join = await api(`/api/alliances/${allianceId}/request`, { method: 'POST', token: member.token, body: {} });
  assert.equal(join.status, 201, JSON.stringify(join.data));
  const leaderView = await api('/api/alliances', { token: leader.token });
  const joinRequests = leaderView.data.requests.filter((q) => q.kind === 'request');
  assert.equal(joinRequests.length, 1);
  const accept = await api(`/api/alliances/requests/${joinRequests[0].id}/accept`,
    { method: 'POST', token: leader.token, body: {} });
  assert.equal(accept.status, 200, JSON.stringify(accept.data));
  // membro comum não expulsa nem promove
  assert.equal((await api(`/api/alliances/${allianceId}/members/${leader.user.id}/kick`, { method: 'POST',
    token: member.token, body: {} })).status, 403);
  assert.equal((await api(`/api/alliances/${allianceId}/members/${member.user.id}/promote`, { method: 'POST',
    token: member.token, body: {} })).status, 403);
  // líder promove a oficial, oficial convida, líder rebaixa e expulsa
  assert.equal((await api(`/api/alliances/${allianceId}/members/${member.user.id}/promote`, { method: 'POST',
    token: leader.token, body: {} })).status, 200);
  const invite = await api(`/api/alliances/${allianceId}/invite`, { method: 'POST',
    token: member.token, body: { userId: outsider.user.id } });
  assert.equal(invite.status, 201, JSON.stringify(invite.data));
  const outsiderView = await api('/api/alliances', { token: outsider.token });
  const invites = outsiderView.data.requests.filter((q) => q.kind === 'invite');
  assert.equal(invites.length, 1);
  const acceptInvite = await api(
    `/api/alliances/requests/${invites[0].id}/accept`,
    { method: 'POST', token: outsider.token, body: {} });
  assert.equal(acceptInvite.status, 200, JSON.stringify(acceptInvite.data));
  // transferir liderança e sair
  assert.equal((await api(`/api/alliances/${allianceId}/members/${member.user.id}/transfer`, { method: 'POST',
    token: leader.token, body: {} })).status, 200);
  assert.equal((await api(`/api/alliances/${allianceId}/leave`, { method: 'POST',
    token: leader.token, body: {} })).status, 200);
  // novo líder expulsa o terceiro
  assert.equal((await api(`/api/alliances/${allianceId}/members/${outsider.user.id}/kick`, { method: 'POST',
    token: member.token, body: { userId: outsider.user.id } })).status, 200);
  const ranking = await api('/api/alliances', { token: leader.token });
  assert.ok(ranking.data.alliances.some((a) => a.id === allianceId));
});

test('5.2 missão coletiva de aliança com recompensa idempotente', async () => {
  const a = await registerUser('MissaoA');
  const b = await registerUser('MissaoB');
  const created = await api('/api/alliances', { method: 'POST', token: a.token, body: { name: 'Coletores Unidos' } });
  const id = created.data.alliance.id;
  await api(`/api/alliances/${id}/invite`, { method: 'POST', token: a.token, body: { userId: b.user.id } });
  const invites = (await api('/api/alliances', { token: b.token })).data.requests.filter((q) => q.kind === 'invite');
  await api(`/api/alliances/requests/${invites[0].id}/accept`, { method: 'POST', token: b.token, body: {} });
  await syncUser(a, makeSave({ collected: 60000 }));
  await syncUser(b, makeSave({ collected: 60000 }));
  const detail = await api(`/api/alliances/${id}`, { token: a.token });
  assert.equal(detail.data.alliance.mission.done, true, JSON.stringify(detail.data.alliance.mission));
  const coinsBefore = (await api('/api/sync', { token: a.token })).data.save.coins;
  const claim = await api(`/api/alliances/${id}/mission/claim`, { method: 'POST', token: a.token, body: {} });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  const coinsAfter = (await api('/api/sync', { token: a.token })).data.save.coins;
  assert.equal(coinsAfter, coinsBefore + 2000);
  const again = await api(`/api/alliances/${id}/mission/claim`, { method: 'POST', token: a.token, body: {} });
  assert.equal(again.status, 409); // idempotente
});

test('5.2 marketplace: escrow, compra com taxa, cancelamento devolve', async () => {
  const seller = await registerUser('Vendedor');
  const buyer = await registerUser('Comprador');
  await syncUser(seller, makeSave({ coins: 1000, goods: 100 }));
  await syncUser(buyer, makeSave({ coins: 5000, goods: 0 }));
  // limites anti-abuso
  assert.equal((await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 10, price: 5 } })).status, 400); // preço/unidade baixo demais
  assert.equal((await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 9999, price: 30000 } })).status, 409); // estoque insuficiente
  const offer = await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 50, price: 300 } });
  assert.equal(offer.status, 201, JSON.stringify(offer.data));
  const sellerSave = (await api('/api/sync', { token: seller.token })).data.save;
  assert.equal(sellerSave.stock.goods, 50); // 50 em reserva (escrow)
  // própria oferta não pode ser comprada
  assert.equal((await api(`/api/marketplace/offers/${offer.data.id}/buy`,
    { method: 'POST', token: seller.token, body: {} })).status, 400);
  const buy = await api(`/api/marketplace/offers/${offer.data.id}/buy`,
    { method: 'POST', token: buyer.token, body: {} });
  assert.equal(buy.status, 200, JSON.stringify(buy.data));
  assert.equal(buy.data.tax, 15); // 5% de 300
  const buyerSave = (await api('/api/sync', { token: buyer.token })).data.save;
  assert.equal(buyerSave.coins, 4700);
  assert.equal(buyerSave.stock.goods, 50);
  const sellerAfter = (await api('/api/sync', { token: seller.token })).data.save;
  assert.equal(sellerAfter.coins, 1000 + 285);
  // comprar de novo falha (vendida uma vez só)
  assert.equal((await api(`/api/marketplace/offers/${offer.data.id}/buy`,
    { method: 'POST', token: buyer.token, body: {} })).status, 409);
  // cancelar devolve o escrow
  const offer2 = await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 20, price: 120 } });
  assert.equal(offer2.status, 201);
  assert.equal((await api(`/api/marketplace/offers/${offer2.data.id}/cancel`,
    { method: 'POST', token: seller.token, body: {} })).status, 200);
  assert.equal((await api('/api/sync', { token: seller.token })).data.save.stock.goods, 50);
  const market = await api('/api/marketplace', { token: buyer.token });
  assert.equal(market.data.history.length, 1);
});

test('5.2 marketplace: compra simultânea vende uma vez só, sem saldo negativo', async () => {
  const seller = await registerUser('CorridaVende');
  const b1 = await registerUser('Corrida1');
  const b2 = await registerUser('Corrida2');
  await syncUser(seller, makeSave({ coins: 0, goods: 40 }));
  await syncUser(b1, makeSave({ coins: 1000 }));
  await syncUser(b2, makeSave({ coins: 1000 }));
  const offer = await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 40, price: 200 } });
  const id = offer.data.id;
  const [r1, r2] = await Promise.all([
    api(`/api/marketplace/offers/${id}/buy`, { method: 'POST', token: b1.token, body: {} }),
    api(`/api/marketplace/offers/${id}/buy`, { method: 'POST', token: b2.token, body: {} }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409], JSON.stringify([r1.data, r2.data]));
  const saves = await Promise.all([b1, b2].map(async (u) =>
    (await api('/api/sync', { token: u.token })).data.save));
  assert.equal(saves.reduce((a, s) => a + s.stock.goods, 0), 40); // sem duplicar
  assert.ok(saves.every((s) => s.coins >= 0));
  // comprador sem saldo não compra
  const broke = await registerUser('SemSaldo');
  await syncUser(broke, makeSave({ coins: 10, goods: 0 }));
  await syncUser(seller, makeSave({ coins: 0, goods: 30 }));
  const offer2 = await api('/api/marketplace/offers', { method: 'POST', token: seller.token,
    body: { resource: 'goods', quantity: 30, price: 200 } });
  assert.equal((await api(`/api/marketplace/offers/${offer2.data.id}/buy`,
    { method: 'POST', token: broke.token, body: {} })).status, 409);
});

test('5.2 mensagens só entre amigos; bloqueio impede', async () => {
  const a = await registerUser('ConversaA');
  const b = await registerUser('ConversaB');
  assert.equal((await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'oi' } })).status, 403);
  await befriend(a, b);
  const sent = await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'Olá, prefeito!' } });
  assert.equal(sent.status, 201, JSON.stringify(sent.data));
  const inbox = await api(`/api/messages/${a.user.id}`, { token: b.token });
  assert.ok(inbox.data.messages.some((m) => m.body === 'Olá, prefeito!'));
  await api(`/api/players/${a.user.id}/block`, { method: 'POST', token: b.token, body: {} });
  assert.equal((await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'ainda aí?' } })).status, 403);
});

test('5.2 ligas: entrar, pontuar, encerrar com divisão e resgate único', async () => {
  const admin = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  assert.equal(admin.status, 200, JSON.stringify(admin.data));
  const players = [];
  for (let i = 0; i < 4; i++) {
    const u = await registerUser(`Liga${i}`);
    await syncUser(u, makeSave({ collected: 1000 * (i + 1) }));
    const join = await api('/api/leagues/join', { method: 'POST', token: u.token, body: {} });
    assert.equal(join.status, 200, JSON.stringify(join.data));
    players.push(u);
  }
  const leagues = await api('/api/leagues', { token: players[0].token });
  assert.ok(leagues.data.season);
  assert.ok(leagues.data.entries.length >= 4);
  const seasonId = leagues.data.season.id;
  // jogador comum não encerra temporada
  assert.equal((await api(`/api/admin/seasons/${seasonId}/close`,
    { method: 'POST', token: players[0].token, body: {} })).status, 403);
  const close = await api(`/api/admin/seasons/${seasonId}/close`,
    { method: 'POST', token: admin.data.token, body: {} });
  assert.equal(close.status, 200, JSON.stringify(close.data));
  const claim = await api('/api/leagues/claim', { method: 'POST', token: players[3].token, body: {} });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  assert.ok(claim.data.rewardCoins > 0);
  assert.equal((await api('/api/leagues/claim',
    { method: 'POST', token: players[3].token, body: {} })).status, 409);
});

test('5.2 diplomacia: tratado comercial reduz a taxa do marketplace', async () => {
  const a = await registerUser('DiploA');
  const b = await registerUser('DiploB');
  await syncUser(a, makeSave({ coins: 5000, goods: 0 }));
  await syncUser(b, makeSave({ coins: 0, goods: 100 }));
  const alA = (await api('/api/alliances', { method: 'POST', token: a.token, body: { name: 'Casa Azul' } })).data.alliance;
  const alB = (await api('/api/alliances', { method: 'POST', token: b.token, body: { name: 'Casa Verde' } })).data.alliance;
  const treaty = await api(`/api/alliances/${alA.id}/diplomacy`, { method: 'POST', token: a.token,
    body: { otherAllianceId: alB.id, relation: 'aliada', treaty: 'comercial' } });
  assert.equal(treaty.status, 200, JSON.stringify(treaty.data));
  const relations = await api('/api/diplomacy', { token: b.token });
  assert.ok(relations.data.relations.some((r) => r.relation === 'aliada' && r.treaty === 'comercial'));
  const offer = await api('/api/marketplace/offers', { method: 'POST', token: b.token,
    body: { resource: 'goods', quantity: 50, price: 300 } });
  const buy = await api(`/api/marketplace/offers/${offer.data.id}/buy`,
    { method: 'POST', token: a.token, body: {} });
  assert.equal(buy.status, 200, JSON.stringify(buy.data));
  assert.equal(buy.data.tax, 7); // metade de 15 (arredondado p/ baixo)
});

test('5.2 comunidade: sugestão, voto, denúncia e moderação', async () => {
  const a = await registerUser('IdeiasA');
  const b = await registerUser('IdeiasB');
  const created = await api('/api/community/suggestions', { method: 'POST', token: a.token,
    body: { title: 'Trens entre cidades', body: 'Ferrovia ligando as cidades do império.' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const id = created.data.id;
  assert.equal((await api(`/api/community/suggestions/${id}/vote`, { method: 'POST', token: b.token, body: {} })).status, 200);
  assert.equal((await api(`/api/community/suggestions/${id}/vote`, { method: 'POST', token: b.token, body: { vote: 1 } })).status, 200); // revotar não duplica
  const list = await api('/api/community/suggestions', { token: a.token });
  assert.equal(list.data.suggestions.find((s) => s.id === id).votes, 1);
  assert.equal((await api(`/api/community/suggestions/${id}/report`, { method: 'POST', token: b.token, body: { reason: 'spam' } })).status, 201);
  const admin = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  assert.equal((await api(`/api/admin/suggestions/${id}/hide`,
    { method: 'POST', token: admin.data.token, body: {} })).status, 200);
  const after = await api('/api/community/suggestions', { token: a.token });
  assert.ok(!after.data.suggestions.some((s) => s.id === id));
});

test('5.2 segurança: rotas novas exigem token e validam entrada', async () => {
  assert.equal((await api('/api/alliances')).status, 401);
  assert.equal((await api('/api/marketplace')).status, 401);
  assert.equal((await api('/api/messages/1')).status, 401);
  const u = await registerUser('Seguro');
  assert.equal((await api('/api/alliances', { method: 'POST', token: u.token, body: { name: '' } })).status, 400);
  assert.equal((await api('/api/marketplace/offers', { method: 'POST', token: u.token,
    body: { resource: 'ouro', quantity: 1, price: 10 } })).status, 400);
  assert.equal((await api('/api/messages', { method: 'POST', token: u.token,
    body: { receiverId: u.user.id, body: 'eu mesmo' } })).status, 400);
});
