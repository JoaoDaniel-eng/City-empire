// City Empire — testes da Fase 17 (sociedade avançada, cultura e
// desenvolvimento humano): classes/grupos/comunidades e mobilidade
// social, cultura por civilização e do jogador, crenças fictícias
// opcionais sem privilégio nem penalidade, educação→produtividade/
// inovação, saúde e qualidade de vida ligadas ao ambiente, mercado de
// trabalho/automação/desemprego tecnológico/requalificação,
// entretenimento/turismo/patrimônio, participação popular afetando
// decisões, simulação longa sem NaN, migração/save, backup v13,
// servidor autoritativo/escrow/idempotência e desempenho.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState,
  buildWorldView } from '../server/world.mjs';
import { ensureHumanState, humanGlobalIndices } from '../server/human.mjs';
import { createState, placeBuilding, serializeState, deserializeState,
  applyOffline } from '../src/core/sim.js';
import * as hum from '../src/core/human.js';

const HOUR = 3600_000;
let idSeq = 5000;
function addBuildings(s, type, count, level = 2) {
  for (let i = 0; i < count; i++) {
    s.buildings.push({ id: idSeq++, type, x: 0, y: 0, level,
      readyAt: 0, stored: 0, invested: 0, region: 'centro' });
  }
}
function basicCity(pop = 6000) {
  const now = Date.now();
  const s = createState(now);
  s.coins = 300000; s.population = pop;
  addBuildings(s, 'residencia', 60);
  addBuildings(s, 'mercado', 10);
  addBuildings(s, 'fazenda', 8);
  addBuildings(s, 'oficina', 6);
  return s;
}
function equippedCity(pop = 6000) {
  const s = basicCity(pop);
  addBuildings(s, 'predio_residencial', 20);
  addBuildings(s, 'condominio', 6);
  for (const [type, n] of [['escola', 6], ['universidade', 3],
    ['hospital', 2], ['posto', 4], ['museu', 3], ['cinema', 3],
    ['estadio', 1], ['hotel', 4], ['delegacia', 4], ['centro_social', 3],
    ['parque', 6], ['shopping', 2], ['terminal_onibus', 3], ['monumento_fundadores', 2]]) {
    addBuildings(s, type, n);
  }
  return s;
}
function assertIndexRanges(panel) {
  for (const [field, value] of Object.entries(panel.indices)) {
    assert.ok(Number.isFinite(value) && value >= 0 && value <= 100,
      `indices.${field}=${value}`);
  }
  assert.ok(panel.lifeExpectancy >= 45 && panel.lifeExpectancy <= 95);
  const classes = panel.classes.baixa + panel.classes.media + panel.classes.alta;
  assert.ok(Math.abs(classes - 100) < 1, `classes somam ${classes}`);
  const shares = Object.values(panel.beliefs.shares)
    .reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(shares - 100) < 1.5, `crenças somam ${shares}`);
  for (const p of panel.professions) {
    for (const f of ['share', 'demand', 'wage', 'displaced']) {
      assert.ok(Number.isFinite(p[f]) && p[f] >= 0, `${p.id}.${f}=${p[f]}`);
    }
    assert.ok(p.share <= 100 && p.demand <= 100 && p.displaced <= 95);
  }
  assert.ok(panel.causes.length >= 1, 'causa identificável');
}

// ---------- motor offline ----------
test('F17 painel: índices compostos, 9 grupos, classes, comunidades, profissões', () => {
  const now = Date.now();
  const panel = hum.humanPanel(equippedCity(), now);
  assertIndexRanges(panel);
  assert.equal(panel.groups.length, 9, 'reusa os 9 grupos populacionais');
  assert.equal(panel.communities.length, 6);
  assert.equal(panel.professions.length, 12);
  assert.equal(panel.civs.length, 6);
  assert.ok(panel.developmentFormula.includes('Educação'));
  assert.ok(panel.honestyNote.includes('~zero'));
  assert.ok(panel.honestyNote.includes('fictícias'));
  assert.ok(panel.investments.length === 6);
  assert.ok(panel.programCatalog.length >= 10);
});

test('F17 serviços reais sobem educação/saúde/cultura/mobilidade/desenvolvimento', () => {
  const now = Date.now();
  const basic = basicCity(); hum.humanStepDays(basic, 720, now);
  const equipped = equippedCity(); hum.humanStepDays(equipped, 720, now);
  const a = hum.humanPanel(basic, now); const b = hum.humanPanel(equipped, now);
  for (const f of ['education', 'health', 'cultureVitality', 'mobility',
    'development', 'qol', 'tourism']) {
    assert.ok(b.indices[f] > a.indices[f], `${f}: ${b.indices[f]} > ${a.indices[f]}`);
  }
  assert.ok(b.lifeExpectancy > a.lifeExpectancy);
  assertIndexRanges(b);
});

test('F17 mobilidade social: educação/moradia movem classes com soma conservada', () => {
  const now = Date.now();
  const s = equippedCity(8000);
  hum.ensureHuman(s, now);
  const before = { ...s.human.classes };
  hum.investHumanArea(s, 'educacao', now);
  hum.investHumanArea(s, 'educacao', now);
  hum.startHumanProgram(s, 'bolsas_tecnicas', now);
  hum.humanStepDays(s, 1440, now);
  const panel = hum.humanPanel(s, now);
  assertIndexRanges(panel);
  assert.ok(panel.indices.mobility > 50, `mobilidade ${panel.indices.mobility}`);
  assert.ok(panel.classes.baixa < before.baixa + 5,
    `classe baixa ${before.baixa} -> ${panel.classes.baixa}`);
  assert.ok(panel.classes.alta >= before.alta - 2);
});

test('F17 cultura por civilização e identidade do jogador são distintas e completas', () => {
  const now = Date.now();
  const panel = hum.humanPanel(equippedCity(), now);
  const festivals = new Set(panel.civs.map((c) => c.festival));
  const languages = new Set(panel.civs.map((c) => c.language));
  assert.equal(festivals.size, 6, 'cada civilização tem festival próprio');
  assert.equal(languages.size, 6, 'cada civilização tem identificador linguístico');
  for (const c of panel.civs) {
    for (const f of ['monument', 'gastronomy', 'arts', 'music', 'customs',
      'heritage', 'architecture', 'tradition']) {
      assert.ok(c[f] && c[f].length > 3, `${c.id}.${f}`);
    }
    assert.ok(c.development >= 0 && c.development <= 100);
  }
  for (const f of ['name', 'language', 'tradition', 'architecture',
    'festival', 'gastronomy', 'arts', 'music', 'customs']) {
    assert.ok(panel.culture[f], `culture.${f}`);
  }
  // Monumento construído entra na identidade.
  assert.ok(panel.culture.monument.includes('Monumento') ||
    panel.culture.monument.length > 5);
});

test('F17 crenças opcionais: plural padrão, troca livre, sem privilégio nem penalidade', () => {
  const now = Date.now();
  const results = {};
  for (const stance of ['plural', 'rio', 'semente', 'farol', 'tecelagem',
    'estrela', 'praca']) {
    const s = equippedCity(6000);
    hum.ensureHuman(s, now);
    if (stance !== 'plural') {
      const coinsBefore = s.coins;
      const r = hum.setBeliefStance(s, stance, now);
      assert.equal(r.ok, true);
      assert.equal(s.coins, coinsBefore, 'troca de postura é gratuita');
    }
    hum.humanStepDays(s, 720, now);
    const panel = hum.humanPanel(s, now);
    results[stance] = panel;
    assertIndexRanges(panel);
    assert.ok(panel.beliefs.shares.sem_tradicao > 5,
      'quem não adota tradição mantém presença relevante');
  }
  // Igualdade mecânica exata: nenhum índice muda com a postura.
  const base = results.plural.indices;
  for (const stance of Object.keys(results)) {
    for (const [field, value] of Object.entries(base)) {
      assert.ok(Math.abs(results[stance].indices[field] - value) < 0.01,
        `${stance}.${field}: ${results[stance].indices[field]} vs ${value}`);
    }
  }
  // Mas a identidade cultural muda (festival/instituições).
  assert.notEqual(results.rio.culture.festival, results.plural.culture.festival);
  assert.ok(results.plural.beliefs.note.includes('sem privilégio'));
});

test('F17 educação afeta produtividade, inovação (ciência) e derived limitado', () => {
  const now = Date.now();
  const basic = basicCity(); hum.humanStepDays(basic, 720, now);
  const equipped = equippedCity();
  hum.investHumanArea(equipped, 'educacao', now);
  hum.startHumanProgram(equipped, 'pesquisa_aplicada', now);
  hum.startHumanProgram(equipped, 'intercambio_academico', now);
  hum.humanStepDays(equipped, 720, now);
  const a = basic.human.derivedCache; const b = equipped.human.derivedCache;
  assert.ok(b.productivity > a.productivity,
    `produtividade ${b.productivity} > ${a.productivity}`);
  assert.ok(b.research > a.research);
  assert.ok(b.satisfaction > a.satisfaction);
  assert.ok(b.idh > a.idh);
  for (const cache of [a, b]) {
    assert.ok(cache.productivity >= -0.03 && cache.productivity <= 0.04);
    assert.ok(cache.research >= 0 && cache.research <= 0.05);
    assert.ok(cache.satisfaction >= -2 && cache.satisfaction <= 3);
    assert.ok(cache.idh >= -2 && cache.idh <= 4);
  }
  assert.ok(equipped.world.science.points > 0,
    'educação/pesquisa geram ciência no pool existente');
});

test('F17 saúde ligada ao ambiente: poluição derruba saúde e expectativa de vida', () => {
  const now = Date.now();
  const clean = equippedCity();
  clean.ecosystems = { regions: { vale_central:
    { health: 85, biodiversity: 80, pollution: 10, protectedShare: 20 } } };
  hum.humanStepDays(clean, 720, now);
  const dirty = equippedCity();
  // Poluição do ecossistema regional (Fase 16) alimenta a saúde.
  addBuildings(dirty, 'siderurgica', 30, 3);
  dirty.ecosystems = { regions: { vale_central:
    { health: 25, biodiversity: 20, pollution: 92, protectedShare: 0 } } };
  hum.humanStepDays(dirty, 720, now);
  const a = hum.humanPanel(clean, now); const b = hum.humanPanel(dirty, now);
  assert.ok(b.indices.health < a.indices.health,
    `saúde ${b.indices.health} < ${a.indices.health}`);
  assert.ok(b.lifeExpectancy <= a.lifeExpectancy);
  // Prevenção e investimento recuperam parte.
  hum.investHumanArea(dirty, 'saude', now);
  hum.investHumanArea(dirty, 'saude', now);
  hum.startHumanProgram(dirty, 'prevencao_comunitaria', now);
  hum.humanStepDays(dirty, 720, now);
  const c = hum.humanPanel(dirty, now);
  assert.ok(c.indices.health > b.indices.health,
    `prevenção recupera: ${c.indices.health} > ${b.indices.health}`);
});

test('F17 trabalho: automação desloca, cria demanda qualificada, requalificação compensa', () => {
  const now = Date.now();
  const plain = equippedCity(9000);
  addBuildings(plain, 'fabrica_robotica', 6, 3);
  addBuildings(plain, 'centro_ia', 3, 3);
  hum.humanStepDays(plain, 1080, now);
  const a = hum.humanPanel(plain, now);
  assert.ok(a.automation > 40, `automação ${a.automation}`);
  const industria = a.professions.find((p) => p.id === 'industria');
  const tecnologia = a.professions.find((p) => p.id === 'tecnologia');
  assert.ok(industria.displaced > 10,
    `indústria deslocada ${industria.displaced}%`);
  assert.ok(tecnologia.demand > 60,
    `demanda qualificada criada: ${tecnologia.demand}`);
  assert.ok(a.indices.techUnemployment > 2);
  const trained = equippedCity(9000);
  addBuildings(trained, 'fabrica_robotica', 6, 3);
  addBuildings(trained, 'centro_ia', 3, 3);
  hum.investHumanArea(trained, 'trabalho', now);
  hum.investHumanArea(trained, 'trabalho', now);
  hum.startHumanProgram(trained, 'requalificacao', now);
  hum.humanStepDays(trained, 1080, now);
  const b = hum.humanPanel(trained, now);
  assert.ok(b.indices.requalification > a.indices.requalification);
  assert.ok(b.indices.techUnemployment < a.indices.techUnemployment,
    `desemprego tecnológico ${b.indices.techUnemployment} < ${a.indices.techUnemployment}`);
  assert.ok(b.indices.laborQuality >= a.indices.laborQuality);
  for (const p of b.professions) assert.ok(p.wage > 40 && p.wage < 320);
});

test('F17 entretenimento e turismo: 4 tipos, rotas, visitantes e receita limitados', () => {
  const now = Date.now();
  const s = equippedCity(9000);
  addBuildings(s, 'parque_aquatico', 2);
  addBuildings(s, 'centro_espacial', 1, 3);
  hum.investHumanArea(s, 'cultura', now);
  hum.investHumanArea(s, 'turismo', now);
  const route = hum.addTourismRoute(s, 'cultural', now);
  assert.equal(route.ok, true);
  assert.equal(hum.addTourismRoute(s, 'cultural', now).ok, false,
    'uma rota por tipo');
  hum.humanStepDays(s, 720, now);
  const panel = hum.humanPanel(s, now);
  assert.equal(panel.tourism.types.length, 4);
  assert.deepEqual(panel.tourism.types.map((t) => t.id),
    ['cultural', 'historico', 'natural', 'espacial']);
  assert.ok(panel.tourism.visitorsDay > 0);
  assert.ok(panel.tourism.revenueDay > 0);
  assert.ok(panel.tourism.totalRevenue > 0);
  assert.ok(panel.tourism.visitorsDay <= 9000 * 0.25,
    'visitantes limitados pela população');
  assert.ok(panel.indices.cultureVitality > 45);
  const basic = basicCity(9000); hum.humanStepDays(basic, 720, now);
  assert.ok(panel.indices.tourism >
    hum.humanPanel(basic, now).indices.tourism);
  assert.equal(hum.removeTourismRoute(s, route.route.id, now).ok, true);
});

test('F17 participação popular afeta decisão: consulta adotada/recusada e demanda', () => {
  const now = Date.now();
  const adopted = equippedCity(8000);
  hum.humanStepDays(adopted, 90, now);
  const trustBefore = adopted.human.indices.trust;
  const call = hum.callConsultation(adopted, 'educacao', now);
  assert.equal(call.ok, true);
  assert.ok(call.consultation.support > 0);
  const decided = hum.decideConsultation(adopted, true, now);
  assert.equal(decided.ok, true);
  assert.ok(adopted.human.boosts.educacao > 0,
    'adotar implanta política real por 90 dias');
  assert.ok(adopted.human.indices.trust >= trustBefore);
  assert.equal(adopted.human.counters.consultations, 1);
  // Recusar apoio alto corrói confiança de forma explicada e limitada.
  const rejected = equippedCity(8000);
  hum.humanStepDays(rejected, 90, now);
  hum.callConsultation(rejected, 'saude', now);
  rejected.human.participation.consultation.support = 80;
  const trustR = rejected.human.indices.trust;
  const rej = hum.decideConsultation(rejected, false, now);
  assert.equal(rej.ok, true);
  assert.equal(rej.trustDelta, -3, 'consequência explicada e proporcional');
  assert.ok(rejected.human.indices.trust < trustR);
  assert.ok(rejected.human.indices.trust >= trustR - 3.01,
    'consequência limitada, nunca punição arbitrária');
  // Demanda comunitária respondida com investimento.
  const needy = basicCity(8000);
  hum.humanStepDays(needy, 400, now);
  assert.ok(needy.human.participation.demands.length >= 1,
    'condições fracas geram demanda real');
  const demand = needy.human.participation.demands[0];
  const coinsBefore = needy.coins;
  const resp = hum.respondDemand(needy, demand.id, 'investir', now);
  assert.equal(resp.ok, true);
  assert.ok(needy.coins < coinsBefore);
  assert.equal(needy.human.counters.demandsResolved, 1);
  // Pesquisas de opinião mensais registradas.
  assert.ok(needy.human.participation.polls.length >= 1);
});

test('F17 festival, programas e investimentos: custo, manutenção, pausa sem moedas', () => {
  const now = Date.now();
  const s = basicCity(800);
  const coins0 = s.coins;
  const fest = hum.celebrateFestival(s, now);
  assert.equal(fest.ok, true);
  assert.ok(s.coins < coins0);
  assert.equal(hum.celebrateFestival(s, now).ok, false, 'cooldown de 90 dias');
  const inv = hum.investHumanArea(s, 'educacao', now);
  assert.equal(inv.ok, true);
  assert.equal(inv.level, 1);
  const prog = hum.startHumanProgram(s, 'saude_mental', now);
  assert.equal(prog.ok, true);
  assert.equal(hum.startHumanProgram(s, 'saude_mental', now).ok, false,
    'sem duplicar programa ativo');
  // Sem moedas: programa pausa e manutenção não negativiza nem apaga progresso.
  s.coins = 0;
  hum.humanStepDays(s, 60, now);
  assert.ok(s.coins >= 0);
  assert.ok(s.human.programs.length >= 1, 'progresso preservado');
  const panel = hum.humanPanel(s, now);
  assert.equal(panel.programs[0].paused, true);
  assert.equal(hum.cancelHumanProgram(s, prog.program.id, now).ok, true);
  assert.equal(hum.investHumanArea(s, 'area_inexistente', now).ok, false);
});

test('F17 determinismo e simulação longa 100 anos sem NaN nem ciclos impossíveis', () => {
  const now = Date.now();
  const run = () => {
    const s = equippedCity(10000);
    hum.investHumanArea(s, 'educacao', now);
    hum.startHumanProgram(s, 'requalificacao', now);
    hum.humanStepDays(s, 36500, now);
    return s;
  };
  const t0 = Date.now();
  const a = run();
  const elapsed = Date.now() - t0;
  const b = run();
  assert.equal(a.human.indices.development, b.human.indices.development,
    'determinístico');
  const panel = hum.humanPanel(a, now);
  assertIndexRanges(panel);
  assert.ok(panel.series.length <= 36);
  assert.ok(panel.history.length <= 60);
  assert.ok(panel.participation.demands.length <= 5);
  assert.ok(elapsed < 15000, `100 anos cliente em ${elapsed}ms`);
  console.log(`F17 desempenho: 100 anos cliente ${elapsed}ms`);
});

test('F17 migração de save antigo e renormalização de save adulterado', () => {
  const now = Date.now();
  const s = equippedCity(5000);
  hum.investHumanArea(s, 'cultura', now);
  hum.setBeliefStance(s, 'farol', now);
  hum.humanStepDays(s, 180, now);
  const json = serializeState(s, now);
  const restored = deserializeState(json, now).state;
  assert.equal(restored.human.belief.stance, 'farol');
  assert.equal(restored.human.investments.cultura, 1);
  const legacy = JSON.parse(json);
  delete legacy.human;
  const migrated = deserializeState(JSON.stringify(legacy), now).state;
  assert.ok(migrated.human.indices.development > 0);
  assert.equal(migrated.coins, s.coins, 'cidade preservada na migração');
  const tampered = JSON.parse(json);
  tampered.human.indices.education = 99999;
  tampered.human.classes = { baixa: 500, media: -20, alta: 300 };
  tampered.human.belief.shares = { rio: 900 };
  tampered.human.investments.educacao = 99;
  tampered.human.lifeExpectancy = 400;
  const cleaned = deserializeState(JSON.stringify(tampered), now).state;
  assertIndexRanges(hum.humanPanel(cleaned, now));
  assert.ok(cleaned.human.investments.educacao <= 5);
});

test('F17 offline dentro do teto de 8h', () => {
  const now = Date.now();
  const s = createState(now - 30 * 24 * HOUR);
  s.lastSeen = now - 30 * 24 * HOUR;
  s.maxSeen = s.lastSeen;
  const result = applyOffline(s, now);
  assert.equal(result.capped, true);
  assert.ok(s.human.day <= 1, 'sociedade dentro do teto offline');
  assert.ok(Array.isArray(result.worldSummary));
});

// ---------- motor do servidor ----------
test('F17 servidor: sociedade/cultura por civilização evolui com causas', () => {
  const s = createWorldState({});
  tickWorldDays(s, 720);
  assert.equal(validateWorldState(s).ok, true,
    JSON.stringify(validateWorldState(s).problems));
  const view = buildWorldView(s, { revision: 1, serverNow: Date.now() });
  assert.equal(view.humanDevelopment.civilizations.length, 6);
  const festivals = new Set(view.humanDevelopment.civilizations
    .map((c) => c.festival));
  assert.equal(festivals.size, 6);
  for (const c of view.humanDevelopment.civilizations) {
    assert.ok(c.indices.development >= 0 && c.indices.development <= 100);
    assert.ok(c.causes.length >= 1);
    assert.ok(c.gastronomy && c.music && c.arts);
    const shares = Object.values(c.belief.shares).reduce((a, b) => a + b, 0);
    assert.ok(Math.abs(shares - 100) < 1.5);
  }
  assert.ok(view.humanDevelopment.indices.development > 5);
  assert.ok(view.humanDevelopment.developmentFormula.includes('Educação'));
});

test('F17 servidor: migração aditiva de world_state antigo (sem humanDev)', () => {
  const s = createWorldState({});
  delete s.humanDev;
  const envBefore = { ...s.environment };
  ensureHumanState(s);
  assert.ok(s.humanDev.civs.porto_claro);
  assert.deepEqual(s.environment, envBefore, 'ambiente preservado');
  tickWorldDays(s, 90);
  assert.equal(validateWorldState(s).ok, true);
  assert.ok(humanGlobalIndices(s).development > 0);
});

test('F17 servidor: simulação longa 30 anos + escala 30 civs sem NaN', () => {
  const s = createWorldState({});
  const t0 = Date.now();
  tickWorldDays(s, 365 * 30);
  const elapsed = Date.now() - t0;
  assert.equal(validateWorldState(s).ok, true,
    JSON.stringify(validateWorldState(s).problems.slice(0, 3)));
  assert.ok(elapsed < 20000, `30 anos em ${elapsed}ms`);
  console.log(`F17 desempenho: 30 anos servidor ${elapsed}ms`);
  const big = createWorldState({ civCount: 30 });
  const t1 = Date.now();
  tickWorldDays(big, 365);
  assert.equal(validateWorldState(big).ok, true);
  assert.equal(Object.keys(big.humanDev.civs).length, 30);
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
  A = await register('ana17@exemplo.com');
  C = await register('carla17@exemplo.com', null);
});
after(async () => { server.close(); await app.db.close(); });

test('F17 servidor: versão 1.17.0-beta, schema v18, endpoints públicos', async () => {
  assert.equal(BETA_VERSION, '1.25.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.25.0-beta');
  assert.equal(version.data.features.humanDevelopment, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 25);
  const report = await api('/api/human-development/report');
  assert.equal(report.status, 200, JSON.stringify(report.data).slice(0, 300));
  assert.equal(report.data.humanDevelopment.civilizations.length, 6);
  assert.ok(report.data.honestyNote.includes('~zero'));
  const civ = await api('/api/human-development/civilizations/vale_verde');
  assert.equal(civ.status, 200);
  assert.equal(civ.data.civilization.civId, 'vale_verde');
  assert.ok(civ.data.civilization.festival);
  const world = await api('/api/world');
  assert.equal(world.status, 200);
  assert.ok(world.data.humanDevelopment.indices.development >= 0);
  const overview = await api('/api/human-development/overview',
    { token: A.token });
  assert.equal(overview.status, 200);
  assert.equal(overview.data.me.hasSyncedCity, true);
  assert.equal((await api('/api/human-development/overview')).status, 401);
});

test('F17 servidor: projeto social com escrow, idempotência, conclusão e efeito real', async () => {
  const beforeCoins = await coinsOf(A.token);
  const eduBefore = (await api('/api/human-development/civilizations/vila_ferro'))
    .data.civilization.indices.education;
  const created = await api('/api/human-development/projects', {
    method: 'POST', token: A.token,
    body: { civId: 'vila_ferro', kind: 'educacao_tecnica',
      title: 'Bolsas técnicas do planalto', goalCoins: 40000,
      idempotencyKey: 'hum-proj-1' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  const contrib = await api(
    `/api/human-development/projects/${projectId}/contribute`, {
      method: 'POST', token: A.token,
      body: { coins: 40000, idempotencyKey: 'hum-contrib-1' } });
  assert.equal(contrib.status, 200, JSON.stringify(contrib.data));
  assert.equal(contrib.data.project.status, 'completed');
  assert.ok(contrib.data.prestige > 0);
  assert.equal(await coinsOf(A.token), beforeCoins - 40000,
    'escrow debitado uma vez');
  const replay = await api(
    `/api/human-development/projects/${projectId}/contribute`, {
      method: 'POST', token: A.token,
      body: { coins: 40000, idempotencyKey: 'hum-contrib-1' } });
  assert.equal(replay.status, 200);
  assert.equal(await coinsOf(A.token), beforeCoins - 40000);
  const eduAfter = (await api('/api/human-development/civilizations/vila_ferro'))
    .data.civilization.indices.education;
  assert.ok(eduAfter > eduBefore, `educação ${eduBefore} -> ${eduAfter}`);
  const noCity = await api('/api/human-development/projects', {
    method: 'POST', token: C.token,
    body: { civId: 'vale_verde', kind: 'festival_cultural',
      title: 'Sem cidade', goalCoins: 5000 } });
  assert.equal(noCity.status, 409);
});

test('F17 servidor: admin, backup v13 com tabelas novas e exclusão de conta', async () => {
  const summary = await api('/api/admin/human-development/summary',
    { token: adminToken });
  assert.equal(summary.status, 200, JSON.stringify(summary.data).slice(0, 200));
  assert.equal(summary.data.civilizations.length, 6);
  assert.equal((await api('/api/admin/human-development/summary',
    { token: A.token })).status, 403);
  for (const table of ['hum_settings', 'hum_profiles', 'hum_projects',
    'hum_contributions', 'hum_history']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 25);
  await fresh.close();
  const D = await register('diego17@exemplo.com');
  const created = await api('/api/human-development/projects', {
    method: 'POST', token: D.token,
    body: { civId: 'vale_verde', kind: 'bem_estar_comunitario',
      title: 'Projeto do Diego', goalCoins: 90000,
      idempotencyKey: 'hum-diego-proj' } });
  const projectId = created.data.project.id;
  await api(`/api/human-development/projects/${projectId}/contribute`, {
    method: 'POST', token: D.token,
    body: { coins: 30000, idempotencyKey: 'hum-diego-contrib' } });
  const deleted = await api('/api/me', { method: 'DELETE', token: D.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const project = await app.db.get(
    'SELECT status FROM hum_projects WHERE id = ?', [projectId]);
  assert.equal(project.status, 'cancelled', 'escrow devolvido na exclusão');
});
