// City Empire — testes da Fase 15 (civilizações autônomas e IA avançada):
// personalidade afetando decisão, economia com limites/sem vantagem,
// sociedade, diplomacia proposta/aceite/rompimento, liderança/reforma,
// objetivo adaptável, história só de eventos reais, interação do jogador
// (offline e servidor), determinismo, simulação longa multi-civilização,
// migração/save, backup v11, multiplayer/idempotência e desempenho.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState,
  buildWorldView } from '../server/world.mjs';
import { CIV_PERSONALITIES, CIV_BASE_RULES, evaluateProposal,
  ensureCivilizationState } from '../server/civilizations.mjs';
import { createState, placeBuilding, serializeState, deserializeState,
  applyOffline } from '../src/core/sim.js';
import * as cv from '../src/core/civilizations.js';

const HOUR = 3600_000;

// ---------- motor do servidor ----------
test('F15 identidade: 6 civs existentes evoluídas, bandeira/personalidade/lideranças', () => {
  const s = createWorldState({});
  assert.equal(s.civilizations.length, 6);
  const personalities = new Set();
  for (const civ of s.civilizations) {
    assert.equal(civ.simulated, true);
    assert.ok(CIV_PERSONALITIES[civ.personality], civ.personality);
    personalities.add(civ.personality);
    assert.equal(civ.flag.colors.length, 3);
    assert.ok(civ.flag.pattern && civ.flag.symbol);
    assert.ok(civ.historyText.length > 20);
    assert.ok(civ.cultureTraits.length >= 2);
    assert.equal(civ.leaders.length, 7, 'líder/ministros/diplomata/admin/empresário/regional');
    assert.ok(civ.leaders.every((l) => l.name && l.title));
    assert.ok(civ.territory.areaKm2 > 0);
    assert.ok(civ.goal && civ.goal.name);
    assert.ok(civ.treasury > 0 && civ.debt === 0);
    for (const v of Object.values(civ.stocks)) assert.ok(v >= 0);
  }
  assert.ok(personalities.size >= 5, 'personalidades distintas');
  assert.equal(Object.keys(CIV_PERSONALITIES).length, 9,
    'comercial/industrial/científica/expansionista/diplomática/ambientalista/tecnológica/isolacionista/equilibrada');
});

test('F15 personalidade afeta decisão de forma mensurável', () => {
  const s = createWorldState({});
  tickWorldDays(s, 720);
  const byId = Object.fromEntries(s.civilizations.map((c) => [c.id, c]));
  // Científica investe em ciência/tecnologia mais que a isolacionista.
  assert.ok(byId.nova_tecnica.technology > byId.alto_serra.technology,
    `${byId.nova_tecnica.technology} vs ${byId.alto_serra.technology}`);
  // Comercial mantém imposto menor que a isolacionista.
  assert.ok(byId.porto_claro.taxRate < byId.alto_serra.taxRate);
  // Decisões registradas citam a personalidade/investimento real.
  assert.ok(s.civilizations.every((c) => c.decisions.length > 0));
  // Proposta: diplomática aceita aliança onde isolacionista recusa.
  const dip = evaluateProposal(byId.ilhas_livres, 'alianca', { relation: 0 });
  const iso = evaluateProposal(byId.alto_serra, 'alianca', { relation: 0 });
  assert.ok(dip.score > iso.score);
  assert.equal(dip.accepted, true);
  assert.equal(iso.accepted, false);
});

test('F15 economia com limites: sem recursos ilimitados nem vantagem injusta', () => {
  const s = createWorldState({});
  // Tesouro zerado: nenhuma civ consegue investir/colonizar do nada.
  for (const civ of s.civilizations) { civ.treasury = 0; civ.debt = 0; }
  tickWorldDays(s, 90);
  for (const civ of s.civilizations) {
    assert.ok(civ.treasury >= 0 && civ.debt >= 0);
    assert.equal(civ.colonies.length, 0, 'sem tesouro, sem colônia fingida');
    for (const v of Object.values(civ.stocks)) {
      assert.ok(v >= 0 && v <= CIV_BASE_RULES.stockCap, 'estoque limitado');
    }
    assert.ok(civ.taxRate >= CIV_BASE_RULES.taxRateMin
      && civ.taxRate <= CIV_BASE_RULES.taxRateMax);
  }
  // Mesmas regras-base exportadas p/ todas.
  assert.ok(CIV_BASE_RULES.treasuryCap > 0 && CIV_BASE_RULES.debtCap > 0);
  assert.equal(validateWorldState(s).ok, true);
});

test('F15 sociedade autônoma: emprego/educação/saúde/qualidade reagem', () => {
  const s = createWorldState({});
  tickWorldDays(s, 360);
  for (const civ of s.civilizations) {
    const soc = civ.society;
    for (const f of ['employment', 'unemployment', 'education', 'health',
      'inequality', 'satisfaction', 'qol', 'socialDev']) {
      assert.ok(soc[f] >= 0 && soc[f] <= 100, `${civ.id}.${f}`);
    }
    assert.ok(Math.abs(soc.employment + soc.unemployment - 100) < 0.01);
  }
  // Crise derruba emprego/satisfação da civ afetada.
  const civ = s.civilizations[0];
  const beforeEmp = civ.society.employment;
  civ.crisis = { kind: 'economica', severity: 3, startedDay: s.day,
    endsDay: s.day + 60 };
  tickWorldDays(s, 30);
  assert.ok(civ.society.employment < beforeEmp, 'cidade/sociedade reage à crise');
  assert.ok(s.cities.filter((c) => c.civId === civ.id)
    .every((c) => Array.isArray(c.needs)), 'cidades expõem necessidades');
});

test('F15 diplomacia entre civs: tratados, ajuda com transferência, rompimento', () => {
  const s = createWorldState({});
  // Relações altas + personalidades abertas geram tratados reais.
  for (const rel of s.relations) { rel.score = 80; rel.treaties = []; }
  const { history } = tickWorldDays(s, 180);
  const treatyCount = s.relations.reduce((n, r) => n + r.treaties.length, 0);
  assert.ok(treatyCount > 0, 'tratados nascem da simulação');
  assert.ok(history.some((h) => h.category === 'diplomacia'));
  // Relações frias rompem tratados (sem destruição).
  for (const rel of s.relations) rel.score = -20;
  const before = s.relations.reduce((n, r) => n + r.treaties.length, 0);
  tickWorldDays(s, 360);
  const afterCount = s.relations.reduce((n, r) => n + r.treaties.length, 0);
  assert.ok(afterCount < before, 'rompimento acontece');
  assert.equal(validateWorldState(s).ok, true);
});

test('F15 liderança/reforma e objetivo adaptável registrados', () => {
  const s = createWorldState({});
  const civ = s.civilizations[0];
  const leaderBefore = civ.leaders[0].name;
  civ.leaders = civ.leaders.map((l) => ({ ...l, sinceDay: -1000 }));
  civ.goal = { kind: 'lideranca_economica', name: 'Liderança econômica',
    emoji: '💰', startedDay: 0, target: 68, progressPct: 0, adapted: false,
    completedCount: 0 };
  civ.debt = civ.treasury * 3 + 100000; // dívida grave adapta o objetivo
  const { history } = tickWorldDays(s, 31);
  assert.notEqual(civ.leaders[0].name, leaderBefore, 'liderança muda');
  assert.ok(history.some((h) => h.category === 'lideranca'));
  assert.equal(civ.goal.kind, 'recuperacao', 'objetivo adaptado à dívida');
  assert.ok(history.some((h) => h.category === 'objetivo'));
});

test('F15 história só de eventos reais + determinismo', () => {
  const a = createWorldState({ seed: 'f15-det' });
  const b = createWorldState({ seed: 'f15-det' });
  const ha = tickWorldDays(a, 720).history;
  const hb = tickWorldDays(b, 720).history;
  assert.deepEqual(ha, hb, 'mesma seed = mesma cronologia');
  assert.deepEqual(
    a.civilizations.map((c) => [c.id, Math.round(c.treasury), c.goal.kind]),
    b.civilizations.map((c) => [c.id, Math.round(c.treasury), c.goal.kind]));
  for (const entry of ha) {
    assert.ok(entry.day >= 1 && entry.day <= 720);
    assert.ok(entry.title && entry.category);
  }
  // Sem tick, sem história inventada.
  const fresh = createWorldState({});
  assert.equal(fresh.day, 0);
});

test('F15 simulação longa multi-civilização sem NaN/negativo/ciclo impossível', () => {
  const s = createWorldState({});
  const t0 = Date.now();
  const { history } = tickWorldDays(s, 365 * 30);
  const ms = Date.now() - t0;
  console.log(`mundo 30 anos (6 civs): ${ms}ms, história ${history.length}`);
  assert.equal(validateWorldState(s).ok, true,
    JSON.stringify(validateWorldState(s).problems));
  for (const civ of s.civilizations) {
    assert.ok(Number.isFinite(civ.treasury) && civ.treasury >= 0);
    assert.ok(civ.colonies.length <= CIV_BASE_RULES.maxColoniesPerCiv);
    assert.ok(civ.series.length <= CIV_BASE_RULES.seriesCap);
  }
  assert.ok(s.cities.length <= 36, 'cidades com teto');
});

test('F15 desempenho: tick com 6 e 30 civilizações medido', () => {
  const s6 = createWorldState({});
  let t0 = Date.now();
  tickWorldDays(s6, 365);
  const ms6 = Date.now() - t0;
  const s30 = createWorldState({ civCount: 30 });
  t0 = Date.now();
  tickWorldDays(s30, 365);
  const ms30 = Date.now() - t0;
  console.log(`tick 365d: 6 civs ${ms6}ms · 30 civs ${ms30}ms`);
  assert.equal(validateWorldState(s30).ok, true);
  assert.ok(ms6 < 5000 && ms30 < 15000, 'dentro do orçamento do servidor free');
  const view = buildWorldView(s6, { revision: 1, serverNow: Date.now() });
  assert.equal(view.civilizations.length, 6);
  assert.ok(view.civilizations.every((c) => c.simulated && c.flag && c.goal));
});

test('F15 migração aditiva do estado antigo do mundo (sem campos novos)', () => {
  const s = createWorldState({});
  // Simula estado pré-Fase 15 removendo os campos novos.
  for (const civ of s.civilizations) {
    delete civ.personality; delete civ.flag; delete civ.treasury;
    delete civ.stocks; delete civ.society; delete civ.leaders;
    delete civ.goal; delete civ.colonies; delete civ.series;
  }
  ensureCivilizationState(s);
  assert.equal(validateWorldState(s).ok, true);
  tickWorldDays(s, 60);
  assert.equal(validateWorldState(s).ok, true);
});

// ---------- cliente offline ----------
test('F15 cliente: painel completo, bandeira por código e gráficos (série)', () => {
  const now = Date.now();
  const s = createState(now);
  cv.civStepDays(s, 400, now);
  const panel = cv.civilizationsPanel(s, now);
  assert.equal(panel.civs.length, 6);
  for (const civ of panel.civs) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.flagSvg.includes('<svg'), 'bandeira gerada por código');
    assert.ok(civ.leaders.length === 7);
    assert.ok(civ.series.length >= 10, 'série p/ gráfico');
    assert.ok(civ.goal.progressPct >= 0 && civ.goal.progressPct <= 100);
  }
  assert.ok(panel.chronology.length > 0, 'cronologia de eventos reais');
  const filtered = cv.civChronology(s, { category: 'lideranca' }, now);
  assert.ok(filtered.every((e) => e.category === 'lideranca'));
});

test('F15 cliente: proposta aceite/recusa/rompimento e ajuda com transferência', () => {
  const now = Date.now();
  const s = createState(now);
  s.coins = 200000;
  const accepted = cv.proposeToCivilization(s, 'porto_claro',
    'tratado_comercial', 0, now);
  assert.equal(accepted.accepted, true);
  assert.equal(s.world.diplomacy.porto_claro.treaties.comercial, true);
  const refused = cv.proposeToCivilization(s, 'alto_serra', 'alianca', 0, now);
  assert.equal(refused.accepted, false, 'isolacionista recusa aliança');
  const coinsBefore = s.coins;
  const aid = cv.proposeToCivilization(s, 'ilhas_livres',
    'oferecer_ajuda', 10000, now);
  assert.equal(aid.accepted, true);
  assert.equal(s.coins, coinsBefore - 10000, 'ajuda debita de verdade');
  const broken = cv.proposeToCivilization(s, 'porto_claro',
    'romper_tratado', 0, now);
  assert.equal(broken.accepted, true);
  assert.equal(s.world.diplomacy.porto_claro.treaties.comercial, false);
  assert.ok(cv.civMetric(s, 'civ15Treaties', now) >= 1);
});

test('F15 cliente: projeto conjunto com escrow dos dois lados e cancelamento', () => {
  const now = Date.now();
  const s = createState(now);
  s.coins = 500000;
  const created = cv.createJointProjectLocal(s, 'porto_claro', 'comercio',
    'Corredor Aurora', 200000, now);
  assert.equal(created.ok, true, JSON.stringify(created));
  assert.ok(created.project.fundedCiv > 0, 'civ entra com tesouro real');
  const done = cv.contributeJointLocal(s, created.project.id, 100000, now);
  assert.equal(done.completed, true);
  assert.equal(cv.civMetric(s, 'civ15Joint', now), 1);
  const created2 = cv.createJointProjectLocal(s, 'ilhas_livres', 'ambiente',
    'Restauração Serena', 100000, now);
  assert.equal(created2.ok, true, JSON.stringify(created2));
  const coinsBefore = s.coins;
  cv.contributeJointLocal(s, created2.project.id, 10000, now);
  assert.equal(s.coins, coinsBefore - 10000);
  const cancelled = cv.cancelJointLocal(s, created2.project.id, now);
  assert.equal(cancelled.ok, true);
  assert.equal(s.coins, coinsBefore, 'escrow devolvido integralmente');
});

test('F15 cliente: save/migração/offline no teto de 8h', () => {
  const now = Date.now();
  const s = createState(now);
  cv.civStepDays(s, 90, now);
  const dayBefore = s.civilizations.day;
  const serialized = serializeState(s, now);
  const back = deserializeState(serialized, now);
  assert.equal(back.state.civilizations.day, dayBefore);
  assert.equal(Object.keys(back.state.civilizations.civs).length, 6);
  // Save antigo sem o campo ganha padrões sem perder a cidade.
  const parsed = JSON.parse(serialized);
  delete parsed.civilizations;
  const migrated = deserializeState(JSON.stringify(parsed), now);
  assert.equal(Object.keys(migrated.state.civilizations.civs).length, 6);
  // Save adulterado é renormalizado com tetos.
  const tampered = JSON.parse(serialized);
  tampered.civilizations.civs.porto_claro.treasury = -999;
  tampered.civilizations.civs.porto_claro.stocks.alimentos = -5;
  const clean = deserializeState(JSON.stringify(tampered), now);
  assert.ok(clean.state.civilizations.civs.porto_claro.treasury >= 0);
  assert.ok(clean.state.civilizations.civs.porto_claro.stocks.alimentos >= 0);
  // Offline longo não passa do teto (8h × eficiência não gera dias extras).
  const s2 = createState(now - 30 * 24 * HOUR);
  s2.lastSeen = now - 30 * 24 * HOUR;
  s2.maxSeen = s2.lastSeen;
  const result = applyOffline(s2, now);
  assert.equal(result.capped, true);
  assert.ok(s2.civilizations.day <= 1, 'civilizações dentro do teto offline');
});

// ---------- servidor / multiplayer ----------
let app; let server; let base; let adminToken;
let A; let C;
const ADMIN = { email: 'admin@exemplo.com', password: 'senha-admin-123' };
async function api(path, { method = 'GET', token, body } = {}) {
  const init = {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  };
  let res;
  try { res = await fetch(base + path, init); } catch (err) {
    // Socket keep-alive pode expirar durante simulações longas que
    // bloqueiam o event loop; GET idempotente tenta uma vez de novo.
    if (method !== 'GET') throw err;
    res = await fetch(base + path, init);
  }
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
before(async () => {
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  A = await register('ana15@exemplo.com');
  C = await register('carla15@exemplo.com', null);
});
after(async () => { server.close(); await app.db.close(); });

test('F15 servidor: versão atual, schema >= v11, endpoints públicos', async () => {
  assert.ok(BETA_VERSION >= '1.18.0-beta');
  assert.ok(SCHEMA_VERSION >= 11);
  const version = await api('/api/version');
  assert.equal(version.data.version, BETA_VERSION);
  assert.equal(version.data.features.autonomousCivilizations, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, SCHEMA_VERSION);
  const list = await api('/api/civilizations');
  assert.equal(list.status, 200, JSON.stringify(list.data));
  assert.equal(list.data.civilizations.length, 6);
  assert.ok(list.data.civilizations.every((c) => c.simulated === true
    && c.flag && c.personality && c.leaders.length === 7 && c.goal));
  const detail = await api('/api/civilizations/porto_claro');
  assert.equal(detail.status, 200);
  assert.equal(detail.data.civilization.id, 'porto_claro');
  assert.ok(Array.isArray(detail.data.chronology));
  const history = await api('/api/civilizations/history?category=fundacao');
  assert.equal(history.status, 200);
  assert.ok(history.data.history.length >= 1, 'fundação na cronologia');
  assert.equal((await api('/api/civilizations/overview')).status, 401);
  const world = await api('/api/world');
  assert.equal(world.status, 200);
  assert.ok(world.data.civilizations[0].treasury !== undefined,
    '/api/world expõe a civilização autônoma');
});

test('F15 servidor: proposta aceite/recusa, ajuda e idempotência', async () => {
  const coinsBefore = await coinsOf(A.token);
  const aid = await api('/api/civilizations/ilhas_livres/propose',
    { method: 'POST', token: A.token,
      body: { kind: 'oferecer_ajuda', amount: 10000,
        idempotencyKey: 'f15-aid-a' } });
  assert.equal(aid.status, 200, JSON.stringify(aid.data));
  assert.equal(aid.data.accepted, true);
  assert.equal(await coinsOf(A.token), coinsBefore - 10000);
  const replay = await api('/api/civilizations/ilhas_livres/propose',
    { method: 'POST', token: A.token,
      body: { kind: 'oferecer_ajuda', amount: 10000,
        idempotencyKey: 'f15-aid-a' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), coinsBefore - 10000,
    'replay não debita de novo');
  const conflict = await api('/api/civilizations/ilhas_livres/propose',
    { method: 'POST', token: A.token,
      body: { kind: 'oferecer_ajuda', amount: 999,
        idempotencyKey: 'f15-aid-a' } });
  assert.equal(conflict.status, 409);
  const treaty = await api('/api/civilizations/porto_claro/propose',
    { method: 'POST', token: A.token, body: { kind: 'tratado_comercial' } });
  assert.equal(treaty.data.accepted, true, JSON.stringify(treaty.data));
  assert.ok(treaty.data.relation.treaties.includes('comercial'));
  const refused = await api('/api/civilizations/alto_serra/propose',
    { method: 'POST', token: A.token, body: { kind: 'alianca' } });
  assert.equal(refused.data.accepted, false, 'isolacionista recusa no servidor');
  const broken = await api('/api/civilizations/porto_claro/propose',
    { method: 'POST', token: A.token, body: { kind: 'romper_tratado' } });
  assert.equal(broken.data.accepted, true);
  assert.equal(broken.data.relation.treaties.length, 0);
  const noCity = await api('/api/civilizations/ilhas_livres/propose',
    { method: 'POST', token: C.token,
      body: { kind: 'oferecer_ajuda', amount: 1000 } });
  assert.equal(noCity.status, 409, 'sem cidade sincronizada não transfere');
});

test('F15 servidor: projeto conjunto escrow dos dois lados, conclusão e cancelamento', async () => {
  const created = await api('/api/civilizations/joint-projects',
    { method: 'POST', token: A.token,
      body: { civId: 'porto_claro', kind: 'comercio',
        title: 'Corredor Comercial Aurora', goalCoins: 200000,
        idempotencyKey: 'f15-joint-a' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.ok(created.data.project.fundedCiv > 0,
    'civilização entra com tesouro real em escrow');
  const projectId = created.data.project.id;
  const coinsBefore = await coinsOf(A.token);
  const done = await api(
    `/api/civilizations/joint-projects/${projectId}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 100000, idempotencyKey: 'f15-joint-contrib' } });
  assert.equal(done.status, 200, JSON.stringify(done.data));
  assert.equal(done.data.project.status, 'completed');
  assert.ok(done.data.prestige > 0);
  assert.equal(await coinsOf(A.token), coinsBefore - 100000);
  const ov = await api('/api/civilizations/overview', { token: A.token });
  assert.ok(ov.data.me.prestige > 0);
  // Cancelamento devolve escrow ao jogador e ao tesouro da civ.
  const created2 = await api('/api/civilizations/joint-projects',
    { method: 'POST', token: A.token,
      body: { civId: 'ilhas_livres', kind: 'ambiente',
        title: 'Restauração Serena', goalCoins: 100000 } });
  assert.equal(created2.status, 201, JSON.stringify(created2.data));
  const project2 = created2.data.project.id;
  const coins2 = await coinsOf(A.token);
  await api(`/api/civilizations/joint-projects/${project2}/contribute`,
    { method: 'POST', token: A.token, body: { coins: 7000 } });
  assert.equal(await coinsOf(A.token), coins2 - 7000);
  const cancelled = await api(
    `/api/civilizations/joint-projects/${project2}/cancel`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(await coinsOf(A.token), coins2, 'escrow devolvido');
});

test('F15 servidor: admin, backup v11 com tabelas novas e exclusão de conta', async () => {
  const admin = await api('/api/admin/civilizations/summary',
    { token: adminToken });
  assert.equal(admin.status, 200, JSON.stringify(admin.data));
  assert.equal(admin.data.civilizations.length, 6);
  assert.equal((await api('/api/admin/civilizations/summary',
    { token: A.token })).status, 403);
  for (const table of ['civ_settings', 'civ_profiles',
    'civ_player_relations', 'civ_proposals', 'civ_joint_projects',
    'civ_joint_contributions', 'civ_history']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, SCHEMA_VERSION);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), SCHEMA_VERSION);
  await fresh.close();
  // Exclusão devolve escrow do projeto aberto do dono.
  const D = await register('diego15@exemplo.com');
  const created = await api('/api/civilizations/joint-projects',
    { method: 'POST', token: D.token,
      body: { civId: 'porto_claro', kind: 'infraestrutura',
        title: 'Ponte Aurora', goalCoins: 100000 } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const coinsD = await coinsOf(D.token);
  await api(`/api/civilizations/joint-projects/${created.data.project.id}/contribute`,
    { method: 'POST', token: D.token, body: { coins: 5000 } });
  assert.equal(await coinsOf(D.token), coinsD - 5000);
  const del = await api('/api/me', { method: 'DELETE', token: D.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  const ov = await api('/api/civilizations/overview', { token: A.token });
  assert.ok(!ov.data.jointProjects.some((p) => p.id === created.data.project.id
    && p.status === 'open'), 'projeto do excluído não fica aberto');
});
