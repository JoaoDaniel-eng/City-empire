// City Empire — testes da Fase 19 (universo vivo/história dinâmica/
// simulação civilizacional avançada + consolidação do pacote 15–19).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState } from '../src/core/sim.js';
import {
  UNI19_DIMENSIONS, UNI19_ORGS, UNI19_HISTORY_CATEGORIES,
  ensureUniverse, universePanel, universeStepDays, universeTimeline,
  universeIntelligence, universeCompare, universeIntegrationCheck,
  setUniverseSettings, fundUniverseRecovery, joinUniverseOrg,
  leaveUniverseOrg, contributeUniverseProgram, voteUniverseResolution,
} from '../src/core/universe.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, buildWorldView,
  validateWorldState } from '../server/world.mjs';
import { ensureUniverseState, tickUniverse, universeView,
  universeTimeline as serverTimeline } from '../server/universe.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 12);
function baseState(coins = 50_000_000) {
  const s = createState(NOW);
  s.coins = coins;
  s.gems = 500;
  ensureEmpire(s, NOW);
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

test('F19 painel, catálogos, dimensões e honestidade', () => {
  const panel = universePanel(baseState(), NOW);
  assert.equal(Object.keys(UNI19_DIMENSIONS).length, 8);
  assert.equal(UNI19_ORGS.length, 5);
  assert.ok(Object.keys(UNI19_HISTORY_CATEGORIES).length >= 13);
  assert.match(panel.honestyNote, /zero jogadores reais/i);
  assert.match(panel.integrityNote, /vantagem competitiva/i);
  assert.equal(panel.civs.length, 6);
  assert.ok(panel.civs.every((c) => c.simulated));
  for (const civ of panel.civs) {
    assert.ok(civ.vitality >= 0 && civ.vitality <= 100);
    for (const v of Object.values(civ.dimensions)) {
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 100);
    }
  }
  assert.ok(panel.historyCount >= 7, 'fundação das 6 civs + jogador');
});

test('F19 universo evolui na ausência (offline no teto de 8h)', () => {
  const s = baseState();
  s.lastSeen = NOW - 72 * 3600_000;
  s.maxSeen = s.lastSeen;
  s.lastTick = s.lastSeen;
  const result = applyOffline(s, NOW);
  assert.ok(result.worldSummary.some((line) => /Universo vivo/.test(line)));
  // Teto de 8h: no máximo 1 dia civilizacional por janela offline.
  assert.ok(s.universe.day <= 1, `day=${s.universe.day}`);
  assert.ok(s.universe.hourCarry <= 8.01);
});

test('F19 história completa consultável com filtros e busca', () => {
  const s = baseState();
  universeStepDays(s, 1800, NOW);
  const all = universeTimeline(s, {}, NOW);
  assert.ok(all.length > 30);
  assert.ok(all.every((h) => h.title && h.cause !== undefined));
  const foundations = universeTimeline(s, { category: 'fundacao' }, NOW);
  assert.equal(foundations.length, 7);
  const byCiv = universeTimeline(s, { civId: 'nova_tecnica' }, NOW);
  assert.ok(byCiv.every((h) => h.civId === 'nova_tecnica'));
  const search = universeTimeline(s, { query: 'fundação' }, NOW);
  assert.ok(search.length >= 7);
  const years = universeTimeline(s, { fromYear: 2, toYear: 3 }, NOW);
  assert.ok(years.every((h) => h.year >= 2 && h.year <= 3));
  const categories = new Set(s.universe.history.map((h) => h.category));
  for (const expected of ['fundacao', 'organizacao', 'tratado']) {
    assert.ok(categories.has(expected), expected);
  }
});

test('F19 acontecimento emergente com causa identificável', () => {
  const s = baseState();
  // Força interação economia×diplomacia: líder comercial destacado.
  s.civilizations.civs.nova_tecnica.trade = 90;
  for (const [id, civ] of Object.entries(s.civilizations.civs)) {
    if (id !== 'nova_tecnica') civ.trade = 40;
  }
  universeStepDays(s, 120, NOW);
  const emergent = s.universe.history
    .filter((h) => h.category === 'emergente');
  assert.ok(emergent.length >= 1, JSON.stringify(s.universe.counters));
  assert.match(emergent[0].cause, /Comércio|interação/);
  assert.ok(s.universe.counters.emergent >= 1);
});

test('F19 crise ambiental gera migração conservada e recuperação', () => {
  const s = baseState();
  // Ambiente degradado numa civ, saudável noutra (fontes Fases 9/16).
  s.world.civs.vila_ferro.env = 5;
  s.ecosystems.regions.planalto_mineral.health = 5;
  s.world.civs.vale_verde.env = 95;
  s.ecosystems.regions.floresta_vale.health = 95;
  ensureUniverse(s, NOW);
  s.universe.civs.vila_ferro.dimensions.ambiente = 20;
  s.universe.civs.vale_verde.dimensions.ambiente = 90;
  const totalBefore = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.population, 0);
  universeStepDays(s, 200, NOW);
  const totalAfter = Object.values(s.civilizations.civs)
    .reduce((sum, c) => sum + c.population, 0);
  assert.equal(Math.round(totalAfter), Math.round(totalBefore),
    'migração conserva a população total');
  assert.ok(s.universe.civs.vila_ferro.migrationNet <= 0);
  assert.ok(s.universe.history.some((h) => h.category === 'crise'
    || h.category === 'recuperacao'
    || /migração/i.test(h.title)));
});

test('F19 declínio tem recuperação/reconstrução sem destruição', () => {
  const s = baseState();
  ensureUniverse(s, NOW);
  const rec = s.universe.civs.alto_serra;
  for (const key of Object.keys(rec.dimensions)) rec.dimensions[key] = 30;
  rec.dimensions.governo = 80;
  rec.dimensions.administracao = 80;
  rec.vitality = 38;
  rec.trend = -5;
  universeStepDays(s, 720, NOW);
  assert.ok(s.universe.civs.alto_serra.vitality > 38,
    'vitalidade se recupera em vez de colapsar');
  assert.ok(s.civilizations.civs.alto_serra.population > 0);
  // Ajuda financiada pelo jogador acelera e fica registrada.
  const coinsBefore = s.coins;
  const help = fundUniverseRecovery(s, 'alto_serra', 20000, NOW);
  assert.equal(help.ok, true);
  assert.equal(s.coins, coinsBefore - 20000);
  assert.ok(s.universe.history.some((h) => /Ajuda de recuperação/.test(h.title)));
  assert.equal(fundUniverseRecovery(s, 'alto_serra', 10, NOW).ok, false);
  assert.equal(fundUniverseRecovery(s, 'inexistente', 5000, NOW).ok, false);
});

test('F19 inteligência estratégica global explicada', () => {
  const s = baseState();
  s.civilizations.civs.vila_ferro.debt = 5_000_000;
  s.civilizations.civs.vila_ferro.treasury = 100_000;
  s.civilizations.civs.porto_claro.stocks.alimentos = 0;
  const intel = universeIntelligence(s, NOW);
  assert.ok(Number.isFinite(intel.inequality));
  assert.equal(intel.concentration.length, 6);
  const shareSum = intel.concentration
    .reduce((sum, c) => sum + c.sharePct, 0);
  assert.ok(Math.abs(shareSum - 100) < 1, `shareSum=${shareSum}`);
  assert.ok(intel.systemicRisks.some((r) => /Dívida/.test(r)));
  assert.ok(intel.opportunities.some(
    (o) => o.kind === 'exportar_alimentos' && o.reason.length > 10));
  assert.ok(intel.techTrend.leader);
  assert.match(intel.note, /regras determinísticas/);
});

test('F19 organizações: adesão, programa, votação anti-manipulação', () => {
  const s = baseState();
  assert.equal(contributeUniverseProgram(s, 'assembleia', 5000, NOW).ok, false);
  assert.equal(joinUniverseOrg(s, 'assembleia', NOW).ok, true);
  assert.equal(joinUniverseOrg(s, 'assembleia', NOW).ok, false);
  const coinsBefore = s.coins;
  const contribution = contributeUniverseProgram(s, 'assembleia', 5000, NOW);
  assert.equal(contribution.ok, true);
  assert.equal(s.coins, coinsBefore - 5000);
  // Resolução nasce no tick; voto único, sem troca.
  universeStepDays(s, 2, NOW);
  const orgWithResolution = Object.entries(s.universe.orgs)
    .find(([, org]) => org.resolution && !org.resolution.result);
  assert.ok(orgWithResolution, 'resolução periódica gerada');
  const [orgId] = orgWithResolution;
  if (orgId !== 'assembleia') joinUniverseOrg(s, orgId, NOW);
  assert.equal(voteUniverseResolution(s, orgId, true, NOW).ok, true);
  assert.equal(voteUniverseResolution(s, orgId, false, NOW).ok, false);
  assert.equal(s.universe.counters.votes, 1);
  universeStepDays(s, 40, NOW);
  const resolved = s.universe.orgs[orgId].resolution;
  assert.ok(['aprovada', 'rejeitada'].includes(resolved.result));
  assert.equal(leaveUniverseOrg(s, 'assembleia', NOW).ok, true);
  assert.equal(leaveUniverseOrg(s, 'assembleia', NOW).ok, false);
});

test('F19 centro de informações: rankings e comparação de períodos', () => {
  const s = baseState();
  universeStepDays(s, 720, NOW);
  const panel = universePanel(s, NOW);
  for (const key of ['vitalidade', 'historico', 'populacao', 'economia',
    'tecnologia', 'ambiente', 'diplomacia', 'conquistas']) {
    assert.equal(panel.rankings[key].length, 6, key);
    assert.equal(panel.rankings[key][0].position, 1);
  }
  assert.ok(panel.series.length >= 12);
  const comparison = universeCompare(s, 360, NOW);
  assert.equal(comparison.ok, true);
  assert.ok(comparison.toDay > comparison.fromDay);
  assert.ok(Number.isFinite(comparison.vitality.delta));
});

test('F19 personalização com limites e sem vantagem competitiva', () => {
  const s = baseState();
  const result = setUniverseSettings(s, {
    simSpeed: 4, civCount: 3, difficulty: 'desafiadora',
    eventIntensity: 2, economicComplexity: 'complexa',
    eventFrequency: 'alta', aiAutonomy: 'alta',
    hack: 'vantagem', coins: 1e9,
  }, NOW);
  assert.equal(result.ok, true);
  assert.equal(result.settings.simSpeed, 4);
  assert.equal(result.settings.civCount, 3);
  assert.equal(result.settings.hack, undefined);
  assert.match(result.integrityNote, /não.*mundo compartilhado/i);
  // Valores fora dos limites voltam ao padrão seguro.
  const clamped = setUniverseSettings(s, { simSpeed: 999, civCount: 50,
    difficulty: 'impossivel' }, NOW);
  assert.equal(clamped.settings.simSpeed, 4, 'inválido mantém o atual válido');
  assert.equal(clamped.settings.civCount, 3);
  // Personalização não cria moedas nem altera o save econômico.
  const coinsBefore = s.coins;
  setUniverseSettings(s, { simSpeed: 0.5 }, NOW);
  assert.equal(s.coins, coinsBefore);
  // civCount congela civs só na camada local.
  setUniverseSettings(s, { civCount: 3 }, NOW);
  const frozenBefore = s.universe.civs.ilhas_livres.vitality;
  universeStepDays(s, 90, NOW);
  assert.equal(s.universe.civs.ilhas_livres.vitality, frozenBefore);
});

test('F19 integração cruzada dos sistemas (auditoria item 10)', () => {
  const s = baseState();
  universeStepDays(s, 360, NOW);
  const checks = universeIntegrationCheck(s, NOW);
  assert.ok(checks.length >= 15);
  const failed = checks.filter((c) => !c.ok);
  assert.deepEqual(failed, [],
    `sistemas desconectados: ${JSON.stringify(failed)}`);
  // Dimensões respondem às fontes: tecnologia alta na Fase 18 sobe a
  // dimensão tecnologia do universo.
  const twin = baseState();
  twin.future.civs.nova_tecnica.techIndex = 95;
  twin.civilizations.civs.nova_tecnica.technology = 95;
  delete twin.universe;
  ensureUniverse(twin, NOW);
  assert.ok(twin.universe.civs.nova_tecnica.dimensions.tecnologia
    > s.universe.civs.nova_tecnica.dimensions.tecnologia);
});

test('F19 migração/save adulterado, métricas e conquistas', () => {
  const s = baseState();
  universeStepDays(s, 90, NOW);
  const restored = migrateState(JSON.parse(serializeState(s)), NOW);
  assert.equal(restored.universe._v19, 1);
  assert.equal(restored.universe.day, s.universe.day);
  const tampered = baseState();
  tampered.universe = { _v19: 1, day: 'x', civs: { vila_ferro: {
    dimensions: { economia: 9999 }, vitality: Number.NaN } },
  history: [{ title: 42 }], settings: { simSpeed: 999 } };
  delete tampered.universe._v19;
  ensureUniverse(tampered, NOW);
  assert.ok(finiteTree(tampered.universe));
  assert.ok(tampered.universe.civs.vila_ferro.dimensions.economia <= 100);
  assert.equal(tampered.universe.settings.simSpeed, 1);
  for (const id of ['a_uni_historia', 'a_uni_emergente',
    'a_uni_organizacoes', 'a_uni_voto']) {
    assert.ok(ACHIEVEMENTS.some((a) => a.id === id), id);
  }
  assert.ok(getMetric(s, 'uni19History', NOW) >= 7);
  assert.ok(getMetric(s, 'uni19Vitality', NOW) > 0);
});

test('F19 simulação longa multi-civilização sem NaN/estoque negativo', () => {
  const s = baseState();
  universeStepDays(s, 3600, NOW); // 10 anos
  assert.ok(finiteTree(s.universe));
  for (const civ of Object.values(s.civilizations.civs)) {
    assert.ok(civ.population > 0);
    assert.ok(civ.treasury >= 0 && civ.debt >= 0);
    for (const stock of Object.values(civ.stocks)) assert.ok(stock >= 0);
  }
  assert.ok(s.universe.history.length <= 400);
  assert.ok(s.universe.series.length <= 60);
  assert.ok(s.universe.counters.emergent >= 5);
  assert.ok(s.universe.counters.resolutions >= 10);
});

test('F19 determinismo: mesma seed, mesmo universo', () => {
  const a = baseState(); const b = baseState();
  universeStepDays(a, 720, NOW);
  universeStepDays(b, 720, NOW);
  assert.deepEqual(
    Object.values(a.universe.civs).map((c) => c.vitality),
    Object.values(b.universe.civs).map((c) => c.vitality));
  assert.equal(a.universe.history.length, b.universe.history.length);
  assert.deepEqual(a.universe.counters, b.universe.counters);
});

test('F19 servidor: universo evolui na ausência e valida', () => {
  const state = createWorldState({ seed: 'f19' });
  tickWorldDays(state, 3600); // 10 anos sem jogador
  const validation = validateWorldState(state);
  assert.equal(validation.ok, true, validation.problems.join('; '));
  const view = buildWorldView(state,
    { revision: 1, serverNow: NOW }, { history: [] });
  assert.ok(view.universe);
  assert.equal(view.universe.civilizations.length, 6);
  assert.ok(view.universe.historyCount > 50);
  assert.ok(view.universe.counters.emergent >= 5);
  assert.ok(view.universe.organizations
    .every((o) => o.resolutionsDone >= 1));
  for (const civ of state.civilizations) {
    assert.ok(civ.population > 0);
    for (const stock of Object.values(civ.stocks)) assert.ok(stock >= 0);
  }
  const timeline = serverTimeline(state, { category: 'fundacao' });
  assert.equal(timeline.length, 6);
  assert.ok(serverTimeline(state, { query: 'resolução' }).length >= 1);
});

test('F19 servidor escala com 30 civilizações agregadas', () => {
  const state = createWorldState({ seed: 'f19-escala', civCount: 30 });
  tickWorldDays(state, 360);
  assert.equal(validateWorldState(state).ok, true);
  const view = universeView(state);
  assert.equal(view.civilizations.length, 30);
  assert.ok(finiteTree(state.universe19));
});

test('F19 servidor: migração aditiva sobre estado antigo', () => {
  const state = createWorldState({ seed: 'f19-migracao' });
  tickWorldDays(state, 60);
  delete state.universe19; // simula mundo salvo antes da Fase 19
  const u = ensureUniverseState(state);
  assert.equal(Object.keys(u.civs).length, 6);
  assert.ok(u.history.length >= 6);
  tickUniverse(state, []);
  assert.equal(validateWorldState(state).ok, true);
});

// ---------- servidor HTTP ----------
let app; let server; let baseUrl; let adminToken; let userA;
const ADMIN = { email: 'admin19@exemplo.com', password: 'senha-admin-123' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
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
async function register(email, save = makeSave()) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  if (save) {
    const sync = await api('/api/sync', { method: 'POST',
      token: reg.data.token,
      body: { save, baseRevision: 0, idempotencyKey: `sync-${email}` } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
  }
  return reg.data;
}
async function coinsOf(token) {
  return (await api('/api/sync', { token })).data.save.coins;
}

test('F19 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.25.0-beta');
  assert.equal(BETA_VERSION, '1.25.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana19@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.25.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.livingUniverse, true);
  const report = await api('/api/universe/report');
  assert.equal(report.status, 200, JSON.stringify(report.data).slice(0, 300));
  assert.equal(report.data.universe.civilizations.length, 6);
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  assert.ok(report.data.intelligence);
  const civ = await api('/api/universe/civilizations/nova_tecnica');
  assert.equal(civ.status, 200);
  assert.equal(civ.data.civilization.simulated, true);
  const timeline = await api('/api/universe/timeline?category=fundacao');
  assert.equal(timeline.status, 200);
  assert.ok(timeline.data.timeline.length >= 6);
  const orgs = await api('/api/universe/organizations');
  assert.equal(orgs.data.organizations.length, 5);
  const world = await api('/api/world');
  assert.ok(world.data.universe);
  const overview = await api('/api/universe/overview',
    { token: userA.token });
  assert.equal(overview.status, 200);
  assert.ok(overview.data.me);
  assert.equal((await api('/api/universe/overview')).status, 401);
  const summary = await api('/api/admin/universe/summary',
    { token: adminToken });
  assert.equal(summary.status, 200, JSON.stringify(summary.data).slice(0, 200));
  assert.equal(summary.data.civilizations.length, 6);
  assert.equal((await api('/api/admin/universe/summary',
    { token: userA.token })).status, 403);
});

test('F19 multiplayer: adesão, voto único e personalização sem vantagem', async () => {
  const join = await api('/api/universe/organizations/assembleia/join',
    { method: 'POST', token: userA.token, body: {} });
  assert.equal(join.status, 200, JSON.stringify(join.data));
  assert.ok(join.data.memberships.includes('assembleia'));
  // Avança o mundo p/ existir resolução aberta em alguma organização.
  const advance = await api('/api/admin/world/control', {
    method: 'POST', token: adminToken,
    body: { action: 'advance', days: 200 } });
  assert.equal(advance.status, 200, JSON.stringify(advance.data).slice(0, 200));
  const orgs = await api('/api/universe/organizations',
    { token: userA.token });
  const open = orgs.data.organizations
    .find((o) => o.resolution && !o.resolution.result);
  assert.ok(open, 'resolução aberta após avanço do mundo');
  await api(`/api/universe/organizations/${open.id}/join`,
    { method: 'POST', token: userA.token, body: {} });
  const vote = await api(`/api/universe/resolutions/${open.id}/vote`, {
    method: 'POST', token: userA.token, body: { approve: true } });
  assert.equal(vote.status, 200, JSON.stringify(vote.data));
  const secondVote = await api(`/api/universe/resolutions/${open.id}/vote`, {
    method: 'POST', token: userA.token, body: { approve: false } });
  assert.equal(secondVote.status, 409, 'voto único anti-manipulação');
  const settings = await api('/api/universe/settings', {
    method: 'POST', token: userA.token,
    body: { settings: { simSpeed: 4, civCount: 3, difficulty: 'pacifica',
      hack: true } } });
  assert.equal(settings.status, 200);
  assert.equal(settings.data.appliedToSharedWorld, false);
  assert.equal(settings.data.settings.simSpeed, 4);
  assert.equal(settings.data.settings.hack, undefined);
  assert.match(settings.data.integrityNote, /vantagem competitiva/);
});

test('F19 escrow/idempotência/conclusão com efeito real e cleanup', async () => {
  await api('/api/universe/organizations/fundo_humanitario/join',
    { method: 'POST', token: userA.token, body: {} });
  const beforeCoins = await coinsOf(userA.token);
  const before = await api('/api/universe/civilizations/vila_ferro');
  const created = await api('/api/universe/programs', {
    method: 'POST', token: userA.token,
    body: { orgId: 'fundo_humanitario', civId: 'vila_ferro',
      title: 'Reconstrução conjunta', goalCoins: 100000,
      idempotencyKey: 'uni19-program-1' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const programId = created.data.program.id;
  const contribution = { coins: 100000, idempotencyKey: 'uni19-contrib-1' };
  const paid = await api(`/api/universe/programs/${programId}/contribute`,
    { method: 'POST', token: userA.token, body: contribution });
  assert.equal(paid.status, 200, JSON.stringify(paid.data));
  assert.equal(paid.data.program.status, 'completed');
  const replay = await api(`/api/universe/programs/${programId}/contribute`,
    { method: 'POST', token: userA.token, body: contribution });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(userA.token), beforeCoins - 100000,
    'idempotência não cobra duas vezes');
  const after = await api('/api/universe/civilizations/vila_ferro');
  assert.ok(after.data.civilization.dimensions.populacao
    >= before.data.civilization.dimensions.populacao);
  const overview = await api('/api/universe/overview',
    { token: userA.token });
  assert.ok(overview.data.me.prestige > 0);
  // Cleanup: excluir conta devolve escrow de programa aberto.
  const userB = await register('bia19@exemplo.com');
  await api('/api/universe/organizations/camara_comercio/join',
    { method: 'POST', token: userB.token, body: {} });
  const second = await api('/api/universe/programs', {
    method: 'POST', token: userB.token,
    body: { orgId: 'camara_comercio', title: 'Rotas justas',
      goalCoins: 100000, idempotencyKey: 'uni19-program-2' } });
  assert.equal(second.status, 201, JSON.stringify(second.data));
  await api(`/api/universe/programs/${second.data.program.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 50000, idempotencyKey: 'uni19-contrib-2' } });
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const program = await app.db.get(
    'SELECT status FROM uni_programs WHERE id = ?', [second.data.program.id]);
  assert.equal(program.status, 'cancelled');
});

test('F19 backup v15 inclui tabelas uni_* e restaura', async () => {
  for (const table of ['uni_settings', 'uni_profiles', 'uni_memberships',
    'uni_programs', 'uni_contributions', 'uni_votes', 'uni_history']) {
    assert.ok(BACKUP_TABLES.includes(table), table);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  assert.equal((await restoreBackup(fresh, backup)).ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  await fresh.close();
  server.close();
  await app.db.close();
});

test('F19 desempenho cliente/servidor', () => {
  const s = baseState();
  let started = performance.now();
  universeStepDays(s, 360, NOW);
  const clientMs = performance.now() - started;
  assert.ok(clientMs < 5000, `cliente 360d: ${clientMs.toFixed(0)}ms`);
  const state = createWorldState({ seed: 'f19-perf' });
  started = performance.now();
  tickWorldDays(state, 360);
  const serverMs = performance.now() - started;
  assert.ok(serverMs < 15000, `servidor 360d: ${serverMs.toFixed(0)}ms`);
});
