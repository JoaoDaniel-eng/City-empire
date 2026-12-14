// City Empire — testes da Fase 16 (ecossistemas complexos,
// biodiversidade e equilíbrio ambiental): ecossistema reagindo, cadeia
// ecológica estável, impacto urbano mensurável, clima gradual/estações/
// extremos, sustentabilidade custo-benefício, área protegida limitando
// e beneficiando, extraterrestre sem vida presumida, eventos por
// condição, relatório/histórico, simulação longa multi-região/planeta,
// migração/save, backup v12, servidor/escrow/idempotência e desempenho.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState,
  buildWorldView } from '../server/world.mjs';
import { ensureEcosystemState, ecoGlobalIndices }
  from '../server/ecosystems.mjs';
import { createState, placeBuilding, serializeState, deserializeState,
  applyOffline } from '../src/core/sim.js';
import * as eco from '../src/core/ecosystems.js';

const HOUR = 3600_000;
function assertRegionRanges(panel) {
  for (const r of panel.regions) {
    for (const f of ['water', 'vegetation', 'soil', 'resources',
      'biodiversity', 'pollution', 'emissions', 'health', 'humidity',
      'precip', 'urbanShare']) {
      assert.ok(Number.isFinite(r[f]) && r[f] >= 0 && r[f] <= 100,
        `${r.id}.${f}=${r[f]}`);
    }
    assert.ok(r.protectedShare >= 0 && r.protectedShare <= 60);
    for (const [g, v] of Object.entries(r.groups)) {
      assert.ok(Number.isFinite(v) && v >= 0 && v <= 100, `${r.id}.${g}=${v}`);
    }
    assert.ok(r.causes.length >= 1, 'causa identificável');
  }
}
function cityWith(type, count, pop = 2500) {
  const now = Date.now();
  const s = createState(now);
  s.coins = 200000; s.population = pop;
  for (let i = 0; i < count; i++) {
    s.buildings.push({ id: 900 + i, type, x: 0, y: 0, level: 2,
      readyAt: 0, stored: 0, invested: 0, region: 'industrial' });
  }
  for (let i = 0; i < 40; i++) {
    s.buildings.push({ id: 1200 + i, type: 'residencia', x: 0, y: 0,
      level: 2, readyAt: 0, stored: 0, invested: 0, region: 'residencial' });
  }
  return s;
}

// ---------- motor offline ----------
test('F16 regiões: 7 ecossistemas com espécies próprias e índices completos', () => {
  const s = createState(Date.now());
  const panel = eco.ecosystemsPanel(s, Date.now());
  assert.equal(panel.regions.length, 7);
  assert.equal(panel.regions[0].id, 'vale_central');
  for (const r of panel.regions) {
    assert.ok(r.species.length >= 3, r.id);
    assert.ok(Number.isFinite(r.temperature));
    assert.equal(Object.keys(r.groups).length, 6);
  }
  // Costeiro só onde faz sentido.
  assert.equal(panel.regions.find((r) => r.id === 'serra_alta')
    .groups.costeiros, 0);
  assert.ok(panel.regions.find((r) => r.id === 'arquipelago')
    .groups.costeiros > 40);
  for (const f of ['biodiversity', 'air', 'water', 'soil', 'emissions',
    'vegetation', 'sustainability', 'resources']) {
    assert.ok(panel.indices[f] >= 0 && panel.indices[f] <= 100, f);
  }
  assertRegionRanges(panel);
});

test('F16 ecossistema reage: desmatamento/polução derrubam, proteção recupera', () => {
  const now = Date.now();
  const hurt = createState(now); hurt.coins = 500000;
  eco.ensureEcosystems(hurt, now);
  hurt.ecosystems.regions.vale_central.pollution = 90;
  hurt.ecosystems.regions.vale_central.vegetation = 25;
  eco.ecoStepDays(hurt, 360, now);
  const hurtHome = eco.ecosystemsPanel(hurt, now).regions[0];
  const healed = createState(now); healed.coins = 500000;
  eco.ensureEcosystems(healed, now);
  healed.ecosystems.regions.vale_central.pollution = 90;
  healed.ecosystems.regions.vale_central.vegetation = 25;
  eco.createProtectedArea(healed, 'reserva', 'vale_central', now);
  eco.startEcoProject(healed, 'reflorestamento', 'vale_central', now);
  eco.startEcoProject(healed, 'tratamento_agua', 'vale_central', now);
  eco.ecoStepDays(healed, 360, now);
  const healedHome = eco.ecosystemsPanel(healed, now).regions[0];
  assert.ok(healedHome.biodiversity > hurtHome.biodiversity,
    `${healedHome.biodiversity} > ${hurtHome.biodiversity}`);
  assert.ok(healedHome.vegetation > hurtHome.vegetation);
  assert.ok(healedHome.health > hurtHome.health);
});

test('F16 cadeia ecológica estável: sem cascata inevitável nem explosão', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 100000;
  eco.ensureEcosystems(s, now);
  // Choque: predadores quase somem, herbívoros explodem.
  const home = s.ecosystems.regions.vale_central;
  home.groups.predadores = 2; home.groups.herbivoros = 95;
  home.groups.polinizadores = 5;
  eco.ecoStepDays(s, 3600, now); // 10 anos
  const panel = eco.ecosystemsPanel(s, now);
  assertRegionRanges(panel);
  const after = panel.regions[0];
  assert.ok(after.groups.predadores > 10,
    `predadores se recuperam: ${after.groups.predadores}`);
  assert.ok(after.groups.herbivoros < 95, 'herbívoros voltam ao equilíbrio');
  assert.ok(after.groups.polinizadores > 15, 'polinizadores se recuperam');
  assert.ok(after.biodiversity > 25, 'sem extinção em cascata');
});

test('F16 impacto urbano mensurável com consequências proporcionais', () => {
  const now = Date.now();
  const dirty = cityWith('siderurgica', 12);
  const clean = cityWith('parque', 12);
  eco.ecoStepDays(dirty, 720, now);
  eco.ecoStepDays(clean, 720, now);
  const dirtyPanel = eco.ecosystemsPanel(dirty, now);
  const cleanPanel = eco.ecosystemsPanel(clean, now);
  assert.ok(dirtyPanel.playerPressure.pollution
    > cleanPanel.playerPressure.pollution + 40);
  assert.ok(dirtyPanel.playerPressure.emissions
    > cleanPanel.playerPressure.emissions + 20);
  assert.ok(dirtyPanel.regions[0].biodiversity
    < cleanPanel.regions[0].biodiversity - 10);
  assert.ok(dirtyPanel.regions[0].health < cleanPanel.regions[0].health - 15);
  assert.ok(dirtyPanel.derived.satisfaction
    < cleanPanel.derived.satisfaction, 'satisfação sofre');
  assert.ok(dirtyPanel.derived.maintenance
    > cleanPanel.derived.maintenance, 'custos sobem');
  assert.ok(dirtyPanel.derived.tourism < cleanPanel.derived.tourism);
  assert.ok(dirtyPanel.regions[0].causes.some((c) => /poluição/.test(c)),
    'causa identificável');
});

test('F16 clima gradual: estações, anomalia por emissões e extremos', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 100000;
  const temps = [];
  for (let season = 0; season < 4; season++) {
    eco.ecoStepDays(s, 90, now);
    temps.push(eco.ecosystemsPanel(s, now).regions[0].temperature);
  }
  assert.ok(Math.max(...temps) - Math.min(...temps) >= 5,
    `estações mudam a temperatura: ${temps}`);
  // Emissões altas empurram a anomalia devagar (gradual, sem salto).
  const dirty = cityWith('siderurgica', 16);
  const before = eco.ensureEcosystems(dirty, now).climateAnomaly;
  eco.ecoStepDays(dirty, 360, now);
  const anomaly = dirty.ecosystems.climateAnomaly;
  assert.ok(anomaly > before, 'anomalia sobe com emissões');
  assert.ok(anomaly - before < 0.6, 'subida gradual em 1 ano');
  // Extremo: seca sustentada gera estresse e evento por condição.
  const dry = createState(now); dry.coins = 100000;
  eco.ensureEcosystems(dry, now);
  // Condições reais de seca: clima quente + desmatamento sustentados.
  dry.ecosystems.climateAnomaly = 2.4;
  dry.ecosystems.regions.vale_central.vegetation = 15;
  dry.ecosystems.regions.vale_central.water = 18;
  dry.ecosystems.regions.vale_central.precip = 15;
  eco.ecoStepDays(dry, 240, now);
  const dryPanel = eco.ecosystemsPanel(dry, now);
  assert.ok(dryPanel.regions[0].stress.drought > 40,
    `seca registrada: ${dryPanel.regions[0].stress.drought}`);
  assert.ok(dryPanel.derived.agriculture
    < eco.ecosystemsPanel(createState(now), now).derived.agriculture + 0.2);
});

test('F16 sustentabilidade: custo, manutenção, benefício e pausa sem moedas', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 100000;
  const started = eco.startEcoProject(s, 'energia_limpa', 'vale_central', now);
  assert.equal(started.ok, true);
  assert.equal(s.coins, 100000 - 20000);
  const emissionsBefore = eco.ecosystemsPanel(s, now).regions[0].emissions;
  eco.ecoStepDays(s, 130, now);
  const panel = eco.ecosystemsPanel(s, now);
  assert.equal(panel.counters.projectsCompleted, 1);
  assert.equal(panel.projects.length, 0);
  assert.ok(s.coins < 80000, 'manutenção diária debitada');
  assert.ok(panel.regions[0].emissions <= emissionsBefore + 12);
  // Sem moedas p/ manutenção: pausa, nunca negativiza.
  const broke = createState(now); broke.coins = 20000;
  eco.startEcoProject(broke, 'energia_limpa', 'vale_central', now);
  assert.equal(broke.coins, 0);
  eco.ecoStepDays(broke, 30, now);
  assert.equal(broke.coins, 0);
  assert.equal(eco.ecosystemsPanel(broke, now).projects[0].paused, true);
  // Duplicado e região inválida recusados.
  assert.equal(eco.startEcoProject(s, 'reciclagem', 'narnia', now).ok, false);
});

test('F16 área protegida limita economia e beneficia ambiente/turismo/ciência', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 200000;
  const scienceBefore = s.world.science.points;
  const created = eco.createProtectedArea(s, 'parque_natural',
    'vale_central', now);
  assert.equal(created.ok, true);
  assert.equal(created.econLimitPct, 1.2);
  const panel = eco.ecosystemsPanel(s, now);
  assert.equal(panel.derived.econLimitPct, 1.2, 'limite declarado');
  assert.ok(panel.regions[0].protectedShare >= 14);
  eco.createProtectedArea(s, 'centro_pesquisa', 'vale_central', now);
  eco.ecoStepDays(s, 90, now);
  assert.ok(s.world.science.points > scienceBefore, 'ciência de campo');
  const removed = eco.removeProtectedArea(s, created.area.id, now);
  assert.equal(removed.ok, true);
  assert.ok(eco.ecosystemsPanel(s, now).derived.econLimitPct < 1.2);
  // Teto de participação protegida respeitado.
  const capped = createState(now); capped.coins = 1000000;
  let last;
  for (let i = 0; i < 10; i++) {
    last = eco.createProtectedArea(capped, 'reserva', 'vale_central', now);
  }
  assert.equal(last.ok, false);
  assert.ok(eco.ecosystemsPanel(capped, now).regions[0].protectedShare <= 60);
});

test('F16 extraterrestre: sem vida presumida; estudo/terraformação justificam', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 500000;
  eco.ecoStepDays(s, 720, now);
  let panel = eco.ecosystemsPanel(s, now);
  for (const p of panel.planets) {
    assert.equal(p.lifeStatus, 'sem_vida_conhecida', p.destId);
    assert.equal(p.biodiversity, 0);
    assert.equal(p.fictional, true);
  }
  // Sem exploração, estudo é recusado.
  assert.equal(eco.studyPlanetEcosystem(s, 'auriga', now).ok, false);
  // Com exploração + estudo, a vida fictícia de Auriga é descoberta.
  s.space.explored.auriga = { missions: 4, knowledge: 80, firstAt: now };
  assert.equal(eco.studyPlanetEcosystem(s, 'auriga', now).ok, true);
  assert.equal(eco.studyPlanetEcosystem(s, 'auriga', now).ok, true);
  eco.ecoStepDays(s, 30, now);
  panel = eco.ecosystemsPanel(s, now);
  const auriga = panel.planets.find((p) => p.destId === 'auriga');
  assert.equal(auriga.lifeStatus, 'ecossistema_ficticio');
  assert.ok(auriga.biodiversity > 0);
  // Marte continua sem vida mesmo estudado (não presumida).
  s.space.explored.marte = { missions: 4, knowledge: 90, firstAt: now };
  eco.studyPlanetEcosystem(s, 'marte', now);
  eco.studyPlanetEcosystem(s, 'marte', now);
  eco.ecoStepDays(s, 30, now);
  assert.equal(eco.ecosystemsPanel(s, now).planets
    .find((p) => p.destId === 'marte').lifeStatus, 'sem_vida_conhecida');
  // Ecossistema introduzido exige colônia + habitabilidade reais.
  s.space.colonies.push({ id: 'col-marte', destId: 'marte', pop: 800 });
  s.cosmos.habitability.marte = 70;
  eco.ecoStepDays(s, 720, now);
  const marte = eco.ecosystemsPanel(s, now).planets
    .find((p) => p.destId === 'marte');
  assert.equal(marte.lifeStatus, 'introduzido');
  assert.ok(marte.vegetation > 5, 'crescimento gradual');
});

test('F16 eventos por condição real, espaçados, com decisão e consequência', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 200000;
  eco.ensureEcosystems(s, now);
  s.ecosystems.regions.vale_central.groups.predadores = 8;
  eco.ecoStepDays(s, 5, now);
  let panel = eco.ecosystemsPanel(s, now);
  assert.ok(panel.pendingEvent, 'evento gerado por condição');
  assert.equal(panel.pendingEvent.kind, 'risco_extincao');
  const coinsBefore = s.coins;
  const resolved = eco.resolveEcoEvent(s, 'proteger', now);
  assert.equal(resolved.ok, true);
  assert.ok(s.coins < coinsBefore, 'decisão tem custo real');
  assert.equal(eco.ecosystemsPanel(s, now).pendingEvent, null);
  assert.equal(eco.ecosystemsPanel(s, now).counters.eventsResolved, 1);
  // Cooldown: nenhum evento novo nos próximos dias.
  s.ecosystems.regions.vale_central.groups.predadores = 5;
  eco.ecoStepDays(s, 10, now);
  panel = eco.ecosystemsPanel(s, now);
  assert.equal(panel.pendingEvent, null, 'eventos espaçados');
});

test('F16 relatório/histórico: série mensal, causas e integração ao ambiente global', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 100000;
  eco.ecoStepDays(s, 720, now);
  const panel = eco.ecosystemsPanel(s, now);
  assert.ok(panel.series.length >= 20, `série: ${panel.series.length}`);
  assert.ok(panel.series.length <= 36, 'série com teto');
  assert.ok(panel.causes.length >= 1);
  // Ambiente global da Fase 9 acompanha os ecossistemas (sem duplicar).
  assert.ok(Math.abs(s.world.env.biodiversity
    - panel.indices.biodiversity) < 25);
  assert.ok(panel.honestyNote.includes('~zero'));
});

test('F16 simulação longa multi-região/planeta sem NaN nem fora de faixa', () => {
  const now = Date.now();
  const s = cityWith('siderurgica', 8);
  s.coins = 1000000;
  s.space.explored.auriga = { missions: 4, knowledge: 80, firstAt: now };
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.createProtectedArea(s, 'corredor_ecologico', 'vale_central', now);
  const t0 = Date.now();
  eco.ecoStepDays(s, 36500, now); // 100 anos
  const elapsed = Date.now() - t0;
  const panel = eco.ecosystemsPanel(s, now);
  assertRegionRanges(panel);
  for (const p of panel.planets) {
    for (const f of ['water', 'resources', 'habitability', 'vegetation',
      'fauna', 'biodiversity', 'pollution']) {
      assert.ok(Number.isFinite(p[f]) && p[f] >= 0 && p[f] <= 100,
        `${p.destId}.${f}`);
    }
  }
  assert.ok(panel.indices.biodiversity > 5, 'sem colapso total');
  assert.ok(elapsed < 15000, `100 anos em ${elapsed}ms`);
});

test('F16 determinismo: mesma seed/estado, mesmo resultado', () => {
  const now = Date.now();
  const a = createState(now); a.coins = 100000;
  const b = createState(now); b.coins = 100000;
  eco.ecoStepDays(a, 720, now);
  eco.ecoStepDays(b, 720, now);
  assert.deepEqual(eco.ecosystemsPanel(a, now).indices,
    eco.ecosystemsPanel(b, now).indices);
  assert.deepEqual(eco.ecosystemsPanel(a, now).regions.map((r) => r.groups),
    eco.ecosystemsPanel(b, now).regions.map((r) => r.groups));
});

test('F16 migração/save: save antigo ganha ecossistemas; adulterado renormaliza', () => {
  const now = Date.now();
  const s = createState(now); s.coins = 50000;
  eco.createProtectedArea(s, 'parque_natural', 'vale_central', now);
  const json = serializeState(s, now);
  const restored = deserializeState(json, now).state;
  assert.equal(restored.ecosystems.protectedAreas.length, 1);
  assert.equal(restored.ecosystems.regions.vale_central.protectedShare,
    s.ecosystems.regions.vale_central.protectedShare);
  // Save sem o campo (Fase 15) migra sem perder a cidade.
  const legacy = JSON.parse(json);
  delete legacy.ecosystems;
  const migrated = deserializeState(JSON.stringify(legacy), now).state;
  assert.ok(migrated.ecosystems.regions.vale_central);
  assert.equal(migrated.coins, s.coins);
  // Save adulterado é renormalizado p/ dentro das faixas.
  const tampered = JSON.parse(json);
  tampered.ecosystems.regions.vale_central.biodiversity = 99999;
  tampered.ecosystems.regions.vale_central.protectedShare = 500;
  tampered.ecosystems.planets.marte.lifeStatus = 'sem_vida_conhecida';
  tampered.ecosystems.planets.marte.biodiversity = 88;
  const cleaned = deserializeState(JSON.stringify(tampered), now).state;
  assert.ok(cleaned.ecosystems.regions.vale_central.biodiversity <= 100);
  assert.ok(cleaned.ecosystems.regions.vale_central.protectedShare <= 60);
  assert.equal(cleaned.ecosystems.planets.marte.biodiversity, 0);
});

test('F16 offline dentro do teto de 8h', () => {
  const now = Date.now();
  const s = createState(now - 30 * 24 * HOUR);
  s.lastSeen = now - 30 * 24 * HOUR;
  s.maxSeen = s.lastSeen;
  const result = applyOffline(s, now);
  assert.equal(result.capped, true);
  assert.ok(s.ecosystems.day <= 1, 'ecossistemas dentro do teto offline');
});

// ---------- motor do servidor ----------
test('F16 servidor: regiões por civilização, personalidade afeta pressão', () => {
  const s = createWorldState({});
  assert.ok(s.ecosystems.regions.vale_verde);
  tickWorldDays(s, 720);
  assert.equal(validateWorldState(s).ok, true,
    JSON.stringify(validateWorldState(s).problems));
  const view = buildWorldView(s, { revision: 1, serverNow: Date.now() });
  assert.equal(view.ecosystems.regions.length, 6);
  const byId = Object.fromEntries(view.ecosystems.regions
    .map((r) => [r.civId, r]));
  // Ambientalista protege mais e sofre menos que a industrial.
  assert.ok(byId.vale_verde.biodiversity > byId.vila_ferro.biodiversity,
    `${byId.vale_verde.biodiversity} > ${byId.vila_ferro.biodiversity}`);
  assert.ok(byId.vale_verde.health > byId.vila_ferro.health);
  assert.ok(byId.vila_ferro.pressure.pollution
    > byId.vale_verde.pressure.pollution);
  assert.ok(view.ecosystems.indices.biodiversity > 5);
  for (const p of view.ecosystems.planets) {
    assert.equal(p.lifeStatus, 'sem_vida_conhecida', p.destId);
    assert.equal(p.fictional, true);
  }
});

test('F16 servidor: migração aditiva de world_state antigo (sem ecosystems)', () => {
  const s = createWorldState({});
  delete s.ecosystems;
  const envBefore = { ...s.environment };
  ensureEcosystemState(s);
  assert.ok(s.ecosystems.regions.porto_claro);
  assert.deepEqual(s.environment, envBefore, 'ambiente global preservado');
  tickWorldDays(s, 90);
  assert.equal(validateWorldState(s).ok, true);
  assert.ok(ecoGlobalIndices(s).biodiversity > 0);
});

test('F16 servidor: simulação longa 30 anos + escala 30 civs sem NaN', () => {
  const s = createWorldState({});
  const t0 = Date.now();
  const { history } = tickWorldDays(s, 365 * 30);
  const elapsed = Date.now() - t0;
  assert.equal(validateWorldState(s).ok, true,
    JSON.stringify(validateWorldState(s).problems.slice(0, 3)));
  assert.ok(history.some((h) => h.category === 'ambiente'),
    'eventos ambientais de condições reais no histórico');
  assert.ok(elapsed < 20000, `30 anos em ${elapsed}ms`);
  const big = createWorldState({ civCount: 30 });
  const t1 = Date.now();
  tickWorldDays(big, 365);
  assert.equal(validateWorldState(big).ok, true);
  assert.equal(Object.keys(big.ecosystems.regions).length, 30);
  assert.ok(Date.now() - t1 < 20000, 'escala 30 civs');
});

// ---------- servidor / multiplayer ----------
let app; let server; let base; let adminToken;
let A; let C;
const ADMIN = { email: 'admin@exemplo.com', password: 'senha-admin-123' };
async function api(path, { method = 'GET', token, body } = {}) {
  let res;
  try {
    res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    if (method !== 'GET') throw err;
    res = await fetch(base + path, {
      headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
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
  A = await register('ana16@exemplo.com');
  C = await register('carla16@exemplo.com', null);
});
after(async () => { server.close(); await app.db.close(); });

test('F16 servidor: versão 1.11.0-beta, schema v12, endpoints públicos', async () => {
  assert.equal(BETA_VERSION, '1.11.0-beta');
  assert.equal(SCHEMA_VERSION, 12);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.11.0-beta');
  assert.equal(version.data.features.ecosystems, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 12);
  const report = await api('/api/ecosystems/report');
  assert.equal(report.status, 200, JSON.stringify(report.data).slice(0, 300));
  assert.equal(report.data.ecosystems.regions.length, 6);
  assert.ok(report.data.honestyNote.includes('~zero'));
  const region = await api('/api/ecosystems/regions/vale_verde');
  assert.equal(region.status, 200);
  assert.equal(region.data.region.civId, 'vale_verde');
  assert.ok(region.data.region.species.length >= 3);
  const world = await api('/api/world');
  assert.equal(world.status, 200);
  assert.ok(world.data.ecosystems.indices.biodiversity >= 0);
  const overview = await api('/api/ecosystems/overview', { token: A.token });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.me.hasSyncedCity, true);
  assert.equal((await api('/api/ecosystems/overview')).status, 401);
});

test('F16 servidor: projeto com escrow, idempotência, conclusão e efeito real', async () => {
  const beforeCoins = await coinsOf(A.token);
  const bioBefore = (await api('/api/ecosystems/regions/vila_ferro'))
    .data.region.biodiversity;
  const created = await api('/api/ecosystems/projects', {
    method: 'POST', token: A.token,
    body: { civId: 'vila_ferro', kind: 'protecao_especies',
      title: 'Proteger o planalto', goalCoins: 40000,
      idempotencyKey: 'eco-proj-1' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const contrib = await api(`/api/ecosystems/projects/${projectId}/contribute`, {
    method: 'POST', token: A.token,
    body: { coins: 40000, idempotencyKey: 'eco-contrib-1' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(contrib.data.project.status, 'completed');
  assert.ok(contrib.data.prestige > 0);
  assert.equal(await coinsOf(A.token), beforeCoins - 40000,
    'escrow debitado uma vez');
  // Replay idempotente não debita de novo.
  const replay = await api(`/api/ecosystems/projects/${projectId}/contribute`, {
    method: 'POST', token: A.token,
    body: { coins: 40000, idempotencyKey: 'eco-contrib-1' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), beforeCoins - 40000);
  const bioAfter = (await api('/api/ecosystems/regions/vila_ferro'))
    .data.region.biodiversity;
  assert.ok(bioAfter > bioBefore, `biodiversidade ${bioBefore} -> ${bioAfter}`);
  // Sem cidade sincronizada não investe.
  const noCity = await api('/api/ecosystems/projects', {
    method: 'POST', token: C.token,
    body: { civId: 'vale_verde', kind: 'reflorestamento',
      title: 'Sem cidade', goalCoins: 5000 } });
  assert.equal(noCity.status, 409);
});

test('F16 servidor: área protegida limita, beneficia, remove e respeita teto', async () => {
  const beforeCoins = await coinsOf(A.token);
  const shareBefore = (await api('/api/ecosystems/regions/porto_claro'))
    .data.region.protectedShare;
  const created = await api('/api/ecosystems/protected-areas', {
    method: 'POST', token: A.token,
    body: { civId: 'porto_claro', kind: 'parque_natural',
      idempotencyKey: 'eco-prot-1' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.protectedArea.econLimitPct, 1.2);
  assert.equal(await coinsOf(A.token), beforeCoins - 15000);
  const shareAfter = (await api('/api/ecosystems/regions/porto_claro'))
    .data.region.protectedShare;
  assert.ok(shareAfter >= shareBefore + 7.9, `${shareBefore} -> ${shareAfter}`);
  // Replay não cobra de novo nem duplica participação.
  const replay = await api('/api/ecosystems/protected-areas', {
    method: 'POST', token: A.token,
    body: { civId: 'porto_claro', kind: 'parque_natural',
      idempotencyKey: 'eco-prot-1' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), beforeCoins - 15000);
  const removed = await api(
    `/api/ecosystems/protected-areas/${created.data.protectedArea.id}/remove`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(removed.status, 200);
  const shareRemoved = (await api('/api/ecosystems/regions/porto_claro'))
    .data.region.protectedShare;
  assert.ok(shareRemoved <= shareAfter - 7.9);
});

test('F16 servidor: admin, backup v12 com tabelas novas e exclusão de conta', async () => {
  const summary = await api('/api/admin/ecosystems/summary',
    { token: adminToken });
  assert.equal(summary.status, 200, JSON.stringify(summary.data).slice(0, 200));
  assert.equal(summary.data.regions.length, 6);
  assert.equal((await api('/api/admin/ecosystems/summary',
    { token: A.token })).status, 403);
  for (const table of ['eco_settings', 'eco_profiles', 'eco_projects',
    'eco_contributions', 'eco_protected_areas', 'eco_history']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 12);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 12);
  await fresh.close();
  // Exclusão devolve escrow do projeto aberto e remove área protegida.
  const D = await register('diego16@exemplo.com');
  const created = await api('/api/ecosystems/projects', {
    method: 'POST', token: D.token,
    body: { civId: 'vale_verde', kind: 'reflorestamento',
      title: 'Projeto do Diego', goalCoins: 90000,
      idempotencyKey: 'eco-diego-proj' } });
  const projectId = created.data.project.id;
  await api(`/api/ecosystems/projects/${projectId}/contribute`, {
    method: 'POST', token: D.token,
    body: { coins: 30000, idempotencyKey: 'eco-diego-contrib' } });
  await api('/api/ecosystems/protected-areas', {
    method: 'POST', token: D.token,
    body: { civId: 'vale_verde', kind: 'reserva',
      idempotencyKey: 'eco-diego-prot' } });
  const shareWithDiego = (await api('/api/ecosystems/regions/vale_verde'))
    .data.region.protectedShare;
  const deleted = await api('/api/me', { method: 'DELETE', token: D.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const shareAfter = (await api('/api/ecosystems/regions/vale_verde'))
    .data.region.protectedShare;
  assert.ok(shareAfter <= shareWithDiego - 9.9,
    'participação protegida revertida na exclusão');
  const project = await app.db.get(
    'SELECT status FROM eco_projects WHERE id = ?', [projectId]);
  assert.equal(project.status, 'cancelled');
});
