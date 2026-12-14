// City Empire — testes da Fase 10 (universo persistente do servidor).
// Mundo global em world_state/world_history/world_player/world_contributions,
// avanço preguiçoso pelo relógio do servidor, tick determinístico e
// operações validadas contra a cidade sincronizada (trade/projetos/preparo).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES } from '../server/backup.mjs';
import { SCHEMA_VERSION } from '../server/db.mjs';
import {
  WORLD_DAY_MS, MAX_CATCHUP_DAYS, WORLD_COMMODITIES, TRADE_SAVE_MAP,
  HISTORY_CATEGORIES, createWorldState, tickWorldDays, calendarOf,
  validateWorldState, getSaveStock, adjustSaveStock, preparednessPointsFor,
  relationLabel,
} from '../server/world.mjs';
import { NPC_CIVILIZATIONS } from '../src/core/world.js';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

// ---------- simulação pura ----------
test('criação: 6 civilizações da Fase 9, cidades, mercados e calendário/estações', () => {
  const s = createWorldState({});
  assert.equal(s.civilizations.length, 6);
  assert.deepEqual(s.civilizations.map((c) => c.id), NPC_CIVILIZATIONS.map((c) => c.id));
  assert.deepEqual(s.civilizations.map((c) => c.name), NPC_CIVILIZATIONS.map((c) => c.name));
  assert.deepEqual(s.civilizations.map((c) => c.capital), NPC_CIVILIZATIONS.map((c) => c.capital));
  assert.equal(s.cities.length, 18, '3 cidades vivas por civilização');
  for (const civ of s.civilizations) {
    assert.equal(s.cities.filter((c) => c.civId === civ.id).length, 3);
    assert.ok(civ.population > 0 && civ.objective && civ.government && civ.era);
  }
  assert.deepEqual(Object.keys(s.markets).sort(), Object.keys(WORLD_COMMODITIES).sort());
  assert.equal(s.relations.length, 15);
  assert.equal(validateWorldState(s).ok, true, validateWorldState(s).problems.join('; '));
  assert.equal(WORLD_DAY_MS, 3600000, '1 dia do mundo = 1 hora real');
  let cal = calendarOf(s, {});
  assert.deepEqual([cal.day, cal.dayOfMonth, cal.month, cal.year, cal.season],
    [0, 1, 1, 1, 'primavera']);
  tickWorldDays(s, 90);
  cal = calendarOf(s, {});
  assert.deepEqual([cal.day, cal.month, cal.season], [90, 4, 'verao']);
  assert.match(s.seasonal.note, /energia/i, 'efeito sazonal documentado no estado');
  tickWorldDays(s, 270);
  cal = calendarOf(s, {});
  assert.deepEqual([cal.day, cal.year, cal.season], [360, 2, 'primavera'],
    'ano de 360 dias (12×30), estações de 90');
});

test('determinismo: mesma seed + mesmos dias = mesmo estado (inclusive em lotes)', () => {
  const a = createWorldState({ seed: 'teste-det' });
  const b = createWorldState({ seed: 'teste-det' });
  tickWorldDays(a, 180);
  tickWorldDays(b, 60); tickWorldDays(b, 120);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
  const c = createWorldState({ seed: 'outra-seed' });
  tickWorldDays(c, 180);
  assert.notEqual(JSON.stringify(a), JSON.stringify(c));
});

test('escala: 6 e 30 civilizações, desempenho do tick com folga', () => {
  const s6 = createWorldState({});
  let t = Date.now(); tickWorldDays(s6, 365);
  const ms6 = Date.now() - t;
  const s30 = createWorldState({ civCount: 30 });
  assert.equal(s30.civilizations.length, 30);
  assert.equal(s30.cities.length, 90);
  assert.equal(s30.relations.length, 435);
  t = Date.now(); tickWorldDays(s30, 365);
  const ms30 = Date.now() - t;
  console.log(`tick 365 dias: 6 civs=${ms6}ms, 30 civs=${ms30}ms`);
  assert.ok(ms6 < 2000, `6 civs lento demais: ${ms6}ms`);
  assert.ok(ms30 < 5000, `30 civs lento demais: ${ms30}ms`);
  assert.equal(validateWorldState(s30).ok, true, validateWorldState(s30).problems.join('; '));
});

test('mercado estável, crise energética propaga p/ industriais e escassez sobe alimentos', () => {
  const control = createWorldState({ seed: 'mercado' });
  tickWorldDays(control, 180);
  for (const m of Object.values(control.markets)) {
    assert.ok(m.price > m.basePrice * 0.5 && m.price < m.basePrice * 1.8,
      `${m.id} estável: ${m.price} (base ${m.basePrice})`);
    assert.equal(m.history.length, 60, 'histórico de 60 pontos');
  }
  const shocked = createWorldState({ seed: 'mercado' });
  tickWorldDays(shocked, 150);
  shocked.markets.energia.shockSupply = 0.4; // crise energética
  shocked.markets.alimentos.shockSupply = 0.5; // escassez
  tickWorldDays(shocked, 30);
  assert.ok(shocked.markets.energia.price > control.markets.energia.price * 1.3,
    `energia sobe na crise: ${shocked.markets.energia.price} vs ${control.markets.energia.price}`);
  assert.ok(shocked.markets.industriais.price > control.markets.industriais.price,
    `custo industrial propaga: ${shocked.markets.industriais.price} vs ${control.markets.industriais.price}`);
  assert.ok(shocked.markets.alimentos.price > control.markets.alimentos.price,
    'escassez sobe alimentos');
});

test('crescimento populacional, relações evoluindo e embargo diplomático', () => {
  const s = createWorldState({});
  const pop0 = s.civilizations.reduce((sum, c) => sum + c.population, 0);
  const scores0 = s.relations.map((r) => r.score);
  tickWorldDays(s, 360);
  const pop1 = s.civilizations.reduce((sum, c) => sum + c.population, 0);
  assert.ok(pop1 > pop0, `população cresce: ${pop0} -> ${pop1}`);
  assert.ok(s.relations.some((r, i) => Math.abs(r.score - scores0[i]) > 1),
    'relações evoluem com o tempo');
  for (const city of s.cities) {
    assert.ok(city.population > 0 && Array.isArray(city.problems) && city.level >= 1);
  }
  // conflito: relação hostil vira embargo registrado no histórico
  const conflict = createWorldState({});
  const rel = conflict.relations[0];
  rel.score = -85; rel.treaties = []; rel.lastTreatyDay = -1000;
  const { history } = tickWorldDays(conflict, 15);
  assert.ok(rel.treaties.includes('embargo'), 'embargo aplicado');
  assert.equal(relationLabel(rel.score, rel.treaties), 'embargo');
  assert.ok(history.some((h) => h.category === 'diplomacia' && /Embargo/.test(h.title)));
});

test('evento ambiental, catástrofe rara/limitada e recuperação de crise', () => {
  const env = createWorldState({});
  env.environment.pollution = 90;
  const { history } = tickWorldDays(env, 1);
  assert.ok(history.some((h) => h.category === 'ambiente'),
    'poluição alta gera alerta ambiental no histórico');

  const long = createWorldState({});
  const run = tickWorldDays(long, 3600); // 10 anos de mundo
  const disasters = run.history.filter((h) => h.category === 'desastre');
  console.log(`catástrofes em 3600 dias: ${disasters.length}`);
  assert.ok(disasters.length <= Math.ceil(3600 / 240),
    `catástrofe rara (cooldown 240d): ${disasters.length}`);
  for (let i = 1; i < disasters.length; i++) {
    assert.ok(disasters[i].day - disasters[i - 1].day >= 240, 'intervalo mínimo respeitado');
  }
  assert.equal(validateWorldState(long).ok, true, validateWorldState(long).problems.join('; '));
  for (const h of run.history) {
    assert.ok(HISTORY_CATEGORIES.includes(h.category), `categoria válida: ${h.category}`);
    assert.ok(h.title && h.day > 0);
  }

  // impacto diário limitado + recuperação: crise forçada termina e cidades recuperam
  const s = createWorldState({});
  const civ = s.civilizations[0];
  civ.crisis = { kind: 'desastre', severity: 2, startedDay: 0, endsDay: 5 };
  for (const city of s.cities.filter((c) => c.civId === civ.id)) city.crisis = 'desastre';
  const popBefore = civ.population;
  tickWorldDays(s, 6);
  assert.equal(civ.crisis, null, 'crise termina');
  assert.ok(civ.population > popBefore * 0.99, 'sem destruição de população');
  const city = s.cities.find((c) => c.civId === civ.id);
  assert.ok(city.recovery > 0, 'recuperação em andamento');
  tickWorldDays(s, 60);
  assert.equal(city.recovery, 0, 'recuperação conclui');
});

test('validateWorldState detecta inconsistências', () => {
  const s = createWorldState({});
  s.civilizations.push({ ...s.civilizations[0] });
  s.relations.push({ a: 'vila_ferro', b: 'fantasma', score: 0, treaties: [] });
  s.markets.energia.price = -1;
  s.environment.water = Number.NaN;
  const check = validateWorldState(s);
  assert.equal(check.ok, false);
  assert.ok(check.problems.length >= 4, check.problems.join('; '));
});

test('mapeamento de estoque do trade (save real) e custo de preparo', () => {
  const save = { stock: { raw: 100, goods: 50 },
    world: { stocks: { alimentos: 10, tech: 5, espacial: 3, energia: 7 } },
    empire: { activeCityId: 'cidade-1',
      cities: [{ id: 'cidade-1', stock: { raw: 100, goods: 50 } }] } };
  assert.equal(TRADE_SAVE_MAP.materias_primas.key, 'raw');
  assert.equal(TRADE_SAVE_MAP.industriais.key, 'goods');
  assert.equal(getSaveStock(save, 'materias_primas'), 100);
  assert.equal(getSaveStock(save, 'industriais'), 50);
  assert.equal(getSaveStock(save, 'alimentos'), 10);
  assert.equal(getSaveStock(save, 'tecnologicos'), 5);
  assert.equal(getSaveStock(save, 'estrategicos'), 3);
  assert.equal(getSaveStock(save, 'energia'), 7);
  adjustSaveStock(save, 'materias_primas', -30);
  assert.equal(save.stock.raw, 70);
  assert.equal(save.empire.cities[0].stock.raw, 70, 'cidade ativa sincronizada');
  adjustSaveStock(save, 'energia', 13);
  assert.equal(save.world.stocks.energia, 20);
  const fresh = {};
  adjustSaveStock(fresh, 'alimentos', 5);
  assert.equal(fresh.world.stocks.alimentos, 5, 'save antigo ganha a estrutura');
  // custo crescente: 200, 240, 280... 1000 moedas a partir de 0 = 3 pontos (720)
  assert.deepEqual(preparednessPointsFor(1000, 0),
    { preparedness: 3, points: 3, spent: 720 });
  assert.equal(preparednessPointsFor(199, 0).spent, 0);
  assert.equal(preparednessPointsFor(10_000_000, 99).preparedness, 100, 'teto 100');
});

// ---------- API ----------
let app; let base; let server;
const ADMIN = { email: 'admin@cityempire.test', password: 'senha-admin-forte' };
let adminToken; let userA; let userB;

async function api(path, { method = 'GET', token, body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave({ coins = 50000, raw = 1000, goods = 1000,
  stocks = { alimentos: 500, energia: 100, tech: 50, espacial: 10 } } = {}) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10; s.stock = { raw, goods };
  const save = JSON.parse(serializeState(s, now));
  save.world = { stocks };
  return save;
}
async function register(email, save) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: email, consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  if (save) {
    const sync = await api('/api/sync', { method: 'POST', token: reg.data.token,
      body: { save, baseRevision: 0, idempotencyKey: `sync-${email}` } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
  }
  return reg.data;
}

before(async () => {
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  const login = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  adminToken = login.data.token;
  userA = await register('a@exemplo.com', makeSave({ coins: 1_000_000 }));
  userB = await register('b@exemplo.com', makeSave({ coins: 5000, raw: 0, goods: 0,
    stocks: { alimentos: 0, energia: 0, tech: 0, espacial: 0 } }));
});
after(async () => { server.close(); await app.db.close(); });

test('versão 1.10.0-beta, schema v11 e /api/world público/autenticado no contrato', async () => {
  assert.equal(BETA_VERSION, '1.10.0-beta');
  assert.equal(SCHEMA_VERSION, 11);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 11);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.10.0-beta');
  assert.equal(version.data.features.persistentWorld, true);

  const pub = await api('/api/world');
  assert.equal(pub.status, 200);
  const w = pub.data;
  assert.equal(w.ok, true);
  assert.equal(w.player, null, 'público sem player');
  for (const field of ['revision', 'serverNow', 'calendar', 'civilizations',
    'cities', 'markets', 'relations', 'events', 'environment', 'projects',
    'news', 'history', 'changesSince']) assert.ok(field in w, `campo ${field}`);
  for (const field of ['day', 'dayOfMonth', 'month', 'monthName', 'year', 'season',
    'seasonName', 'cycle', 'cycleName', 'epochAt', 'simAt', 'pendingDays',
    'paused', 'dayLengthMs']) assert.ok(field in w.calendar, `calendar.${field}`);
  assert.equal(w.calendar.dayLengthMs, WORLD_DAY_MS);
  assert.equal(w.civilizations.length, 6);
  assert.ok(w.civilizations.every((c) => c.simulated === true));
  assert.equal(w.cities.length, 18);
  assert.equal(w.markets.length, 6);
  assert.ok(w.markets.every((m) => Array.isArray(m.history) && m.price > 0));
  assert.ok(w.relations.every((r) => r.label && Array.isArray(r.treaties)));
  assert.ok(w.projects.length >= 3 && w.projects.every((p) => p.goal > 0));

  const auth = await api('/api/world', { token: userA.token });
  assert.deepEqual(auth.data.player,
    { preparedness: 0, lastRevision: 0, contributions: {}, claimedProjects: [] });
});

test('relógio do cliente (header/query/body falsos) não afeta o mundo', async () => {
  const beforeDay = (await api('/api/world')).data.calendar.day;
  const fake = await api('/api/world?now=99999999999999&serverNow=1',
    { headers: { 'x-client-now': '99999999999999', 'x-server-now': '1' } });
  assert.equal(fake.data.calendar.day, beforeDay);
  const seen = await api('/api/world/seen', { method: 'POST', token: userA.token,
    body: { revision: fake.data.revision, serverNow: 99999999999999, now: 1 } });
  assert.equal(seen.status, 200);
  assert.equal((await api('/api/world')).data.calendar.day, beforeDay);
});

test('trade: validações, sem save/saldo/estoque, buy/sell e idempotência', async () => {
  const noAuth = await api('/api/world/trade', { method: 'POST',
    body: { resource: 'alimentos', quantity: 1, side: 'buy', idempotencyKey: 'x' } });
  assert.equal(noAuth.status, 401);
  const noKey = await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'alimentos', quantity: 1, side: 'buy' } });
  assert.equal(noKey.status, 400);
  for (const body of [
    { resource: 'ouro', quantity: 1, side: 'buy', idempotencyKey: 'bad1' },
    { resource: 'alimentos', quantity: 0, side: 'buy', idempotencyKey: 'bad2' },
    { resource: 'alimentos', quantity: 501, side: 'buy', idempotencyKey: 'bad3' },
    { resource: 'alimentos', quantity: 1.5, side: 'buy', idempotencyKey: 'bad4' },
    { resource: 'alimentos', quantity: 1, side: 'hold', idempotencyKey: 'bad5' },
  ]) {
    assert.equal((await api('/api/world/trade',
      { method: 'POST', token: userA.token, body })).status, 400, JSON.stringify(body));
  }
  const noSave = await register('semsave@exemplo.com', null);
  const semSave = await api('/api/world/trade', { method: 'POST', token: noSave.token,
    body: { resource: 'alimentos', quantity: 1, side: 'buy', idempotencyKey: 'ns1' } });
  assert.equal(semSave.status, 409);
  assert.match(semSave.data.error, /Sincronize/);

  const semSaldo = await api('/api/world/trade', { method: 'POST', token: userB.token,
    body: { resource: 'estrategicos', quantity: 500, side: 'buy', idempotencyKey: 'ss1' } });
  assert.equal(semSaldo.status, 409);
  const semEstoque = await api('/api/world/trade', { method: 'POST', token: userB.token,
    body: { resource: 'alimentos', quantity: 10, side: 'sell', idempotencyKey: 'se1' } });
  assert.equal(semEstoque.status, 409);

  const buy = await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'energia', quantity: 10, side: 'buy', idempotencyKey: 'buy1' } });
  assert.equal(buy.status, 200, JSON.stringify(buy.data));
  assert.equal(buy.data.stock, 110, 'energia entra em world.stocks.energia');
  assert.equal(buy.data.total, Math.round(buy.data.unitPrice * 10));
  const replay = await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'energia', quantity: 10, side: 'buy', idempotencyKey: 'buy1' } });
  assert.deepEqual(replay.data, buy.data, 'mesma chave não duplica');
  const conflict = await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'energia', quantity: 11, side: 'buy', idempotencyKey: 'buy1' } });
  assert.equal(conflict.status, 409, 'mesma chave, outros parâmetros');

  const sell = await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'materias_primas', quantity: 100, side: 'sell', idempotencyKey: 'sell1' } });
  assert.equal(sell.status, 200);
  assert.equal(sell.data.stock, 900, 'materias_primas sai de stock.raw');
  const pulled = await api('/api/sync', { token: userA.token });
  assert.equal(pulled.data.save.stock.raw, 900);
  assert.equal(pulled.data.save.world.stocks.energia, 110);
  const audit = await app.db.get(
    "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'world.trade'");
  assert.equal(Number(audit.n), 2, 'trade auditado (replay não audita de novo)');
});

test('simultaneidade: mesma chave não duplica; vendas concorrentes não negativam', async () => {
  const results = await Promise.all(Array.from({ length: 10 }, () =>
    api('/api/world/trade', { method: 'POST', token: userA.token,
      body: { resource: 'alimentos', quantity: 10, side: 'buy', idempotencyKey: 'conc1' } })));
  assert.ok(results.every((r) => r.status === 200));
  assert.ok(results.every((r) => r.data.stock === results[0].data.stock
    && r.data.coins === results[0].data.coins), 'uma única execução');
  assert.equal(results[0].data.stock, 510, 'alimentos 500 + 10 uma vez só');

  // tecnologicos: estoque 50; 5 vendas de 20 ao mesmo tempo -> só 2 passam
  const sells = await Promise.all(Array.from({ length: 5 }, (_, i) =>
    api('/api/world/trade', { method: 'POST', token: userA.token,
      body: { resource: 'tecnologicos', quantity: 20, side: 'sell',
        idempotencyKey: `conc-sell-${i}` } })));
  assert.equal(sells.filter((r) => r.status === 200).length, 2);
  assert.equal(sells.filter((r) => r.status === 409).length, 3);
  const pulled = await api('/api/sync', { token: userA.token });
  assert.equal(pulled.data.save.world.stocks.tech, 10, 'estoque nunca negativo');
});

test('projetos: contribuir, concluir, claim idempotente e proporcional', async () => {
  const world0 = (await api('/api/world', { token: userA.token })).data;
  const [p1, p2] = world0.projects;
  const badCoins = await api(`/api/world/projects/${p1.id}/contribute`,
    { method: 'POST', token: userA.token, body: { coins: 10001, idempotencyKey: 'pc-bad' } });
  assert.equal(badCoins.status, 400);
  const notFound = await api('/api/world/projects/inexistente/contribute',
    { method: 'POST', token: userA.token, body: { coins: 10, idempotencyKey: 'pc-404' } });
  assert.equal(notFound.status, 404);
  const claimEarly = await api(`/api/world/projects/${p1.id}/claim`,
    { method: 'POST', token: userA.token, body: { idempotencyKey: 'claim-early' } });
  assert.equal(claimEarly.status, 409, 'claim antes de concluir');

  // B contribui pouco no p2 (recompensa proporcional depois)
  const contribB = await api(`/api/world/projects/${p2.id}/contribute`,
    { method: 'POST', token: userB.token, body: { coins: 100, idempotencyKey: 'pc-b1' } });
  assert.equal(contribB.status, 200, JSON.stringify(contribB.data));
  // A completa p1 e p2 com contribuições de 10.000
  for (const project of [p1, p2]) {
    let done = false;
    for (let i = 0; i < 8 && !done; i++) {
      const r = await api(`/api/world/projects/${project.id}/contribute`,
        { method: 'POST', token: userA.token,
          body: { coins: 10000, idempotencyKey: `pc-${project.id}-${i}` } });
      assert.equal(r.status, 200, JSON.stringify(r.data));
      done = r.data.project.completed;
    }
    assert.ok(done, `${project.id} concluído`);
  }
  const replayContrib = await api(`/api/world/projects/${p1.id}/contribute`,
    { method: 'POST', token: userA.token, body: { coins: 10000, idempotencyKey: `pc-${p1.id}-0` } });
  assert.equal(replayContrib.status, 200, 'replay de contribuição não debita de novo');

  const claim = await api(`/api/world/projects/${p1.id}/claim`,
    { method: 'POST', token: userA.token, body: { idempotencyKey: 'claim1' } });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  assert.equal(claim.data.rewardCoins, p1.rewardCoins, 'recompensa integral (≥1000)');
  assert.equal(claim.data.rewardGems, p1.rewardGems);
  const claimReplay = await api(`/api/world/projects/${p1.id}/claim`,
    { method: 'POST', token: userA.token, body: { idempotencyKey: 'claim1' } });
  assert.deepEqual(claimReplay.data, claim.data);
  const claimAgain = await api(`/api/world/projects/${p1.id}/claim`,
    { method: 'POST', token: userA.token, body: { idempotencyKey: 'claim2' } });
  assert.equal(claimAgain.status, 409, 'claim uma única vez');
  const claimB = await api(`/api/world/projects/${p2.id}/claim`,
    { method: 'POST', token: userB.token, body: { idempotencyKey: 'claim-b1' } });
  assert.equal(claimB.status, 200);
  assert.equal(claimB.data.rewardCoins, Math.floor(p2.rewardCoins * 0.1),
    'proporcional p/ contribuição de 100');
  const noContrib = await register('semcontrib@exemplo.com', makeSave({}));
  const claimNone = await api(`/api/world/projects/${p1.id}/claim`,
    { method: 'POST', token: noContrib.token, body: { idempotencyKey: 'claim-none' } });
  assert.equal(claimNone.status, 409, 'sem contribuição, sem recompensa');

  const view = (await api('/api/world', { token: userA.token })).data;
  assert.ok(view.player.contributions[p1.id] >= 40000);
  assert.ok(view.player.claimedProjects.includes(p1.id));
});

test('preparedness: investe com custo crescente, idempotente, aparece no player', async () => {
  const invest = await api('/api/world/preparedness', { method: 'POST', token: userA.token,
    body: { coins: 1000, idempotencyKey: 'prep1' } });
  assert.equal(invest.status, 200, JSON.stringify(invest.data));
  assert.equal(invest.data.preparedness, 3);
  assert.equal(invest.data.spent, 720);
  const replay = await api('/api/world/preparedness', { method: 'POST', token: userA.token,
    body: { coins: 1000, idempotencyKey: 'prep1' } });
  assert.deepEqual(replay.data, invest.data);
  const tooLittle = await api('/api/world/preparedness', { method: 'POST', token: userA.token,
    body: { coins: 100, idempotencyKey: 'prep2' } });
  assert.equal(tooLittle.status, 409, 'abaixo do custo do próximo ponto');
  const view = (await api('/api/world', { token: userA.token })).data;
  assert.equal(view.player.preparedness, 3);
});

test('seen, changesSince e filtros de histórico; histórico só da simulação', async () => {
  const before = (await api('/api/world', { token: userA.token })).data;
  const histBefore = Number((await app.db.get(
    'SELECT COUNT(*) AS n FROM world_history')).n);
  // operação de jogador não cria histórico
  await api('/api/world/trade', { method: 'POST', token: userA.token,
    body: { resource: 'alimentos', quantity: 1, side: 'buy', idempotencyKey: 'hist-check' } });
  const histAfterTrade = Number((await app.db.get(
    'SELECT COUNT(*) AS n FROM world_history')).n);
  assert.equal(histAfterTrade, histBefore, 'trade não gera histórico');

  const advance = await api('/api/admin/world/control', { method: 'POST',
    token: adminToken, body: { action: 'advance', days: 5 } });
  assert.equal(advance.status, 200, JSON.stringify(advance.data));
  assert.equal(advance.data.calendar.day, before.calendar.day + 5);

  const view = (await api(
    `/api/world?sinceRevision=${before.revision}&historyLimit=50`,
    { token: userA.token })).data;
  assert.ok(view.changesSince.length >= 1, 'conclusão de projeto anunciada no tick');
  assert.ok(view.changesSince.every((h) => h.revision > before.revision));
  const ids = view.changesSince.map((h) => h.id);
  assert.deepEqual(ids, [...ids].sort((a, b) => a - b), 'changesSince cronológico');
  assert.ok(view.history.every((h) => h.year >= 1 && h.title));

  const onlyProjects = (await api('/api/world?category=projeto')).data;
  assert.ok(onlyProjects.history.length >= 1);
  assert.ok(onlyProjects.history.every((h) => h.category === 'projeto'));
  const withRegion = view.history.find((h) => h.region);
  if (withRegion) {
    const byRegion = (await api(
      `/api/world?region=${encodeURIComponent(withRegion.region)}`)).data;
    assert.ok(byRegion.history.every((h) => h.region === withRegion.region));
  }
  const seen = await api('/api/world/seen', { method: 'POST', token: userA.token,
    body: { revision: view.revision } });
  assert.equal(seen.data.lastRevision, view.revision);
  const seenOld = await api('/api/world/seen', { method: 'POST', token: userA.token,
    body: { revision: 1 } });
  assert.equal(seenOld.data.lastRevision, view.revision, 'lastRevision nunca volta');
});

test('admin: resumo+integridade, control só admin e auditado', async () => {
  const denied = await api('/api/admin/world', { token: userA.token });
  assert.equal(denied.status, 403);
  const deniedControl = await api('/api/admin/world/control', { method: 'POST',
    token: userA.token, body: { action: 'pause' } });
  assert.equal(deniedControl.status, 403);
  const summary = await api('/api/admin/world', { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal(summary.data.integrity.ok, true);
  assert.equal(summary.data.civilizations, 6);
  assert.ok(summary.data.historyCount >= 1);
  assert.ok(summary.data.contributionsTotal > 0);
  const badAction = await api('/api/admin/world/control', { method: 'POST',
    token: adminToken, body: { action: 'explode' } });
  assert.equal(badAction.status, 400);
  const audit = await app.db.get(
    "SELECT COUNT(*) AS n FROM audit_log WHERE action = 'admin.world.control'");
  assert.ok(Number(audit.n) >= 1, 'control auditado');
});

test('avanço preguiçoso, catch-up longo limitado (pendingDays) e pausa sem salto', async () => {
  const start = (await api('/api/world')).data;
  // simula 800 dias sem ninguém acessar (relógio do servidor via banco)
  await app.db.run('UPDATE world_state SET sim_at = sim_at - ? WHERE id = 1',
    [800 * WORLD_DAY_MS]);
  const first = (await api('/api/world')).data;
  assert.equal(first.calendar.day, start.calendar.day + MAX_CATCHUP_DAYS,
    'máx. 720 dias por chamada');
  assert.equal(first.calendar.pendingDays, 80, 'restante exposto');
  const second = (await api('/api/world')).data;
  assert.equal(second.calendar.day, start.calendar.day + 800);
  assert.equal(second.calendar.pendingDays, 0);

  // acessos simultâneos não duplicam o tick
  await app.db.run('UPDATE world_state SET sim_at = sim_at - ? WHERE id = 1',
    [5 * WORLD_DAY_MS]);
  const views = await Promise.all(Array.from({ length: 10 }, () => api('/api/world')));
  assert.ok(views.every((v) => v.data.calendar.day === second.calendar.day + 5));
  assert.ok(views.every((v) => v.data.revision === views[0].data.revision));

  // pausa: tempo passa e nada avança; retomar não gera salto
  const paused = await api('/api/admin/world/control', { method: 'POST',
    token: adminToken, body: { action: 'pause' } });
  assert.equal(paused.data.paused, true);
  const dayPaused = paused.data.calendar.day;
  await app.db.run('UPDATE world_state SET sim_at = sim_at - ? WHERE id = 1',
    [10 * WORLD_DAY_MS]);
  const duringPause = (await api('/api/world')).data;
  assert.equal(duringPause.calendar.day, dayPaused);
  assert.equal(duringPause.calendar.paused, true);
  assert.equal(duringPause.calendar.pendingDays, 0);
  await api('/api/admin/world/control', { method: 'POST', token: adminToken,
    body: { action: 'resume' } });
  const afterResume = (await api('/api/world')).data;
  assert.equal(afterResume.calendar.day, dayPaused, 'sem salto acumulado ao retomar');
});

test('backup/restore incluindo o mundo (estado, histórico, jogador, contribuições)', async () => {
  for (const table of ['world_state', 'world_history', 'world_player',
    'world_contributions']) assert.ok(BACKUP_TABLES.includes(table), table);
  const before = (await api('/api/world', { token: userA.token })).data;
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 11);
  assert.equal(verifyBackup(backup).ok, true);
  assert.equal(backup.counts.world_state, 1);
  assert.ok(backup.counts.world_history >= 1);
  assert.ok(backup.counts.world_player >= 1);
  assert.ok(backup.counts.world_contributions >= 1);

  await api('/api/admin/world/control', { method: 'POST', token: adminToken,
    body: { action: 'advance', days: 30 } });
  const advanced = (await api('/api/world')).data;
  assert.equal(advanced.calendar.day, before.calendar.day + 30);

  await restoreBackup(app.db, backup);
  app.world.invalidateCache();
  const restored = (await api('/api/world', { token: userA.token })).data;
  assert.equal(restored.calendar.day, before.calendar.day, 'dia restaurado');
  assert.equal(restored.revision, before.revision, 'revisão restaurada');
  assert.equal(restored.player.preparedness, before.player.preparedness);
  assert.deepEqual(restored.player.contributions, before.player.contributions);
  assert.equal(restored.history.length, before.history.length);
});

test('desempenho de /api/world (cache de estado)', async () => {
  const t = Date.now();
  const N = 20;
  for (let i = 0; i < N; i++) {
    const r = await api('/api/world', { token: userA.token });
    assert.equal(r.status, 200);
  }
  const avg = (Date.now() - t) / N;
  console.log(`/api/world média de ${N} chamadas: ${avg.toFixed(1)}ms`);
  assert.ok(avg < 250, `/api/world lento: ${avg}ms`);
});

test('estado corrompido: erro claro, nunca apagado silenciosamente', async () => {
  const app2 = await createApp({ dbPath: ':memory:', quiet: true });
  await new Promise((resolve) => app2.server.listen(0, '127.0.0.1', resolve));
  const base2 = `http://127.0.0.1:${app2.server.address().port}`;
  try {
    const ok = await fetch(`${base2}/api/world`);
    assert.equal(ok.status, 200);
    await app2.db.run(
      "UPDATE world_state SET state_json = ?, updated_at = updated_at + 1 WHERE id = 1",
      ['{"quebrado":true}']);
    app2.world.invalidateCache();
    const bad = await fetch(`${base2}/api/world`);
    const data = await bad.json();
    assert.equal(bad.status, 500);
    assert.equal(data.code, 'world_corrupt');
    const row = await app2.db.get('SELECT state_json FROM world_state WHERE id = 1');
    assert.equal(row.state_json, '{"quebrado":true}', 'estado preservado p/ correção');
  } finally {
    app2.server.close(); await app2.db.close();
  }
});

test('Postgres (pg-mem): mundo, trade e controle admin no mesmo SQL', async () => {
  const { newDb } = await import('pg-mem');
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pgApp = await createApp({ pgPool: new Pool(), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  await new Promise((resolve) => pgApp.server.listen(0, '127.0.0.1', resolve));
  const pgBase = `http://127.0.0.1:${pgApp.server.address().port}`;
  const pgApi = async (path, { method = 'GET', token, body } = {}) => {
    const res = await fetch(pgBase + path, { method,
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body) });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    assert.equal(pgApp.db.dialect, 'postgres');
    const world = await pgApi('/api/world');
    assert.equal(world.status, 200, JSON.stringify(world.data));
    assert.equal(world.data.civilizations.length, 6);
    const reg = await pgApi('/api/auth/register', { method: 'POST',
      body: { email: 'pg@exemplo.com', password: 'senha-forte-123',
        displayName: 'PG', consent: true } });
    const token = reg.data.token;
    const sync = await pgApi('/api/sync', { method: 'POST', token,
      body: { save: makeSave({ coins: 50000 }), baseRevision: 0, idempotencyKey: 'pg-sync' } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
    const trade = await pgApi('/api/world/trade', { method: 'POST', token,
      body: { resource: 'industriais', quantity: 10, side: 'buy', idempotencyKey: 'pg-trade' } });
    assert.equal(trade.status, 200, JSON.stringify(trade.data));
    assert.equal(trade.data.stock, 1010);
    const contrib = await pgApi(
      `/api/world/projects/${world.data.projects[0].id}/contribute`,
      { method: 'POST', token, body: { coins: 500, idempotencyKey: 'pg-contrib' } });
    assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
    const seen = await pgApi('/api/world/seen', { method: 'POST', token,
      body: { revision: trade.data.revision } });
    assert.equal(seen.status, 200, JSON.stringify(seen.data));
    const login = await pgApi('/api/auth/login', { method: 'POST', body: ADMIN });
    const advance = await pgApi('/api/admin/world/control', { method: 'POST',
      token: login.data.token, body: { action: 'advance', days: 10 } });
    assert.equal(advance.status, 200, JSON.stringify(advance.data));
    assert.equal(advance.data.calendar.day, 10);
    const backup = await exportBackup(pgApp.db);
    assert.equal(backup.counts.world_state, 1);
    assert.equal(backup.schemaVersion, 11);
  } finally {
    pgApp.server.close(); await pgApp.db.close();
  }
});
