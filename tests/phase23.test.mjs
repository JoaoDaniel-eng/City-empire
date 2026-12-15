// City Empire — testes da Fase 23 (fenômenos cósmicos e ciência
// avançada): gating/oportunidades/risco limitado, centros
// especialização/capacidade, pesquisa em etapas/benefícios,
// descobertas raras condições/não repetição, materiais conservação,
// colaborativa offline e no servidor (divisão/IP/escrow/
// simultaneidade), eventos, centro de conhecimento, NPCs sem
// vantagem, determinismo, migração/save, offline 8h, backup v19,
// simulação longa e desempenho.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createState, ensureEmpire, migrateState, applyOffline,
  getMetric, placeBuilding, serializeState, deserializeState }
  from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as pp from '../src/core/postplanetary.js';
import * as ph from '../src/core/phenomena.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { createWorldState, tickWorldDays, validateWorldState }
  from '../server/world.mjs';
import { ensurePhenomenaState, tickPhenomena, phenomenaView,
  PHEN23_KINDS_SERVER } from '../server/phenomena.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';

const NOW = Date.UTC(2026, 11, 14, 12);
function advancedState() {
  const s = createState(NOW);
  s.world.eraIndex = 8;
  s.world.science.done.push('espaco_1', 'espaco_2',
    ...Array.from({ length: 22 }, (_, i) => `proj_${i}`));
  s.world.science.points = 30000;
  s.world.science.totalEarned = 50000;
  s.coins = 900_000_000;
  s.population = 80000;
  placeBuilding(s, 'centro_espacial', 1, 1, NOW - 3600_000);
  placeBuilding(s, 'plataforma_satelites', 4, 1, NOW - 3600_000);
  for (const b of s.buildings) b.readyAt = NOW - 1000;
  s.world.stocks.alimentos = 200000;
  s.world.stocks.espacial = 20000;
  s.stock = { raw: 200000, goods: 200000 };
  assert.equal(sp.foundSpaceAgency(s, {}, NOW).ok, true);
  s.space.tech.done.push('propulsao', 'habitats', 'energia_eficiente',
    'reciclagem', 'agricultura_controlada', 'automacao_espacial',
    'robotica_espacial', 'comunicacao_avancada',
    'construcao_extraterrestre', 'ia_missoes');
  for (const dest of ['lua', 'marte', 'asteroides']) {
    s.space.explored[dest] = { missions: 3, knowledge: 90, firstAt: NOW };
    assert.equal(sp.foundColony(s, dest, {}, NOW).ok, true, dest);
  }
  for (const sat of ['comunicacao', 'cientifico', 'estacao',
    'rede_interplanetaria']) s.space.satellites[sat] = 6;
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  s.managers = Array.from({ length: 8 }, (_, i) => ({ uid: `m${i}` }));
  ensureEmpire(s, NOW);
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 5000;
  s.cosmos.energySources = { reator_eficiente: 10, coletores_solares: 10,
    fusao: 6, rede_orbital: 4, armazenamento: 8, distribuicao: 4,
    automacao_energetica: 4 };
  s.cosmos.built = { elevador_espacial: 1, plataforma_energia_orbital: 1,
    anel_orbital: 1, estacao_gigante: 1, cidade_orbital: 1,
    habitat_artificial: 1 };
  s.cosmos.counters.megaBuilt = 6;
  for (const sys of co.STAR_SYSTEMS.slice(1, 6)) {
    s.cosmos.systems[sys.id] = { explored: true, knowledge: 90,
      exploringDaysLeft: 0 };
  }
  for (const sys of co.STAR_SYSTEMS.slice(1, 4)) {
    assert.equal(co.foundDistantColony(s, sys.id, {}, NOW).ok, true,
      sys.id);
  }
  return s;
}
function buildCenters(s) {
  const builds = [
    ['observatorio_avancado', 'astronomia'],
    ['laboratorio_alta_energia', 'fisica'],
    ['centro_pesquisa_cosmica', 'materiais'],
    ['plataforma_analise_orbital', 'computacao'],
    ['centro_pesquisa_cosmica', 'biologia'],
    ['observatorio_avancado', 'planetarios'],
    ['laboratorio_alta_energia', 'energia'],
  ];
  for (const [kind, spec] of builds) {
    const built = ph.buildPhen23Center(s, kind, { spec }, NOW);
    assert.equal(built.ok, true, `${kind}/${spec}: ${built.error}`);
  }
  return s;
}
function completeMission(s, phenomenonId, kind = 'analise', opts = {}) {
  const started = ph.startPhen23Mission(s, phenomenonId, kind, opts, NOW);
  assert.equal(started.ok, true, JSON.stringify(started.error));
  for (let i = 0; i < 20 && s.phenomena23.missions
    .some((m) => m.id === started.mission.id); i++) {
    ph.phen23StepDays(s, 60, NOW);
  }
  assert.ok(!s.phenomena23.missions
    .some((m) => m.id === started.mission.id), 'missão concluída');
  return started;
}
function completeResearch(s, researchId) {
  if (!s.phenomena23.research.some((r) => r.id === researchId)) {
    const started = ph.startPhen23Research(s, researchId, NOW);
    assert.equal(started.ok, true, JSON.stringify(started.error));
  }
  for (let i = 0; i < 40 && s.phenomena23.research
    .some((r) => r.id === researchId); i++) {
    const current = s.phenomena23.research.find((r) => r.id === researchId);
    if (current.status === 'awaiting') {
      assert.equal(ph.fundPhen23ResearchStage(s, researchId, NOW).ok,
        true);
    }
    ph.phen23StepDays(s, 90, NOW);
  }
  assert.ok(s.phenomena23.researchDone.includes(researchId),
    `${researchId} concluída`);
}
const finiteTree = (value) => {
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(finiteTree);
  if (value && typeof value === 'object') {
    return Object.values(value).every(finiteTree);
  }
  return true;
};

test('F23 catálogos, honestidade e regras', () => {
  assert.equal(ph.PHEN23_PHENOMENA.length, 10);
  const types = new Set(ph.PHEN23_PHENOMENA.map((p) => p.type));
  for (const type of ['buraco negro', 'estrela de nêutrons',
    'supernova', 'nebulosa', 'sistema binário', 'pulsar',
    'ondas gravitacionais', 'alta energia']) {
    assert.ok(types.has(type), type);
  }
  assert.equal(ph.PHEN23_CENTERS.length, 6);
  assert.equal(ph.PHEN23_RESEARCH.length, 16);
  assert.equal(Object.keys(ph.PHEN23_AREAS).length, 8);
  for (const area of Object.keys(ph.PHEN23_AREAS)) {
    assert.equal(ph.PHEN23_RESEARCH.filter((r) => r.area === area)
      .length, 2, area);
  }
  assert.equal(ph.PHEN23_DISCOVERIES.length, 8);
  assert.equal(ph.PHEN23_MATERIALS.length, 5);
  assert.equal(ph.PHEN23_JOINT.length, 4);
  assert.ok(ph.PHEN23_EVENTS.length >= 6);
  assert.match(ph.PHEN23_HONESTY, /zero jogadores reais/i);
  assert.match(ph.PHEN23_HONESTY, /sem combate/i);
  assert.match(ph.PHEN23_CANCEL_RULE, /90%/);
  assert.match(ph.PHEN23_IP_RULE, /propriedade intelectual fictícia/i);
  for (const def of ph.PHEN23_PHENOMENA) {
    assert.ok(def.distance > 0 && def.reserve > 0 && def.risk > 0);
    assert.ok(ph.phen23MaterialDef(def.material), def.id);
  }
  for (const def of ph.PHEN23_MATERIALS) {
    assert.ok(def.origin && def.rarity && def.applications
      && def.availability && def.extraction, def.id);
  }
});

test('F23 gating fenômenos: estágio/ciência/energia/equipamento/teto', () => {
  const fresh = createState(NOW);
  assert.equal(ph.phen23PhenomenonGate(fresh, 'binario_aurora', NOW).ok,
    false);
  const s = advancedState();
  assert.ok(pp.postPlanetaryStage(s, NOW).index >= 3);
  const noEquipment = ph.phen23PhenomenonGate(s, 'binario_aurora', NOW);
  assert.equal(noEquipment.ok, false);
  assert.ok(noEquipment.missing.some((m) => /equipamento/.test(m)));
  buildCenters(s);
  assert.equal(ph.phen23PhenomenonGate(s, 'binario_aurora', NOW).ok,
    true);
  assert.equal(ph.phen23PhenomenonGate(s, 'nebulosa_serena_profunda',
    NOW).ok, true);
  const quasar = ph.phen23PhenomenonGate(s, 'quasar_longe', NOW);
  assert.equal(quasar.ok, false, 'quasar exige estágio 5');
  assert.ok(quasar.missing.some((m) => /estágio/.test(m)));
  // Teto de 2 missões simultâneas no mesmo fenômeno.
  assert.equal(ph.startPhen23Mission(s, 'binario_aurora',
    'observacao', {}, NOW).ok, true);
  assert.equal(ph.startPhen23Mission(s, 'binario_aurora',
    'observacao', {}, NOW).ok, true);
  const capped = ph.phen23PhenomenonGate(s, 'binario_aurora', NOW);
  assert.equal(capped.ok, false);
  assert.ok(capped.missing.some((m) => /teto/.test(m)));
});

test('F23 centros: especialização/capacidade/equipes/nível/teto', () => {
  const s = buildCenters(advancedState());
  const capacity = ph.phen23Capacity(s, NOW);
  assert.ok(capacity.slots >= 14, `slots ${capacity.slots}`);
  assert.ok(capacity.teams > 2000);
  assert.ok(capacity.researcherPool > 0);
  assert.equal(capacity.byArea.astronomia.specialized, true);
  assert.equal(capacity.byArea.biologia.specialized, true);
  assert.equal(capacity.byArea.engenharia.centers, 0);
  const center = s.phenomena23.centers[0];
  const coinsBefore = s.coins;
  const upgraded = ph.upgradePhen23Center(s, center.id, NOW);
  assert.equal(upgraded.ok, true);
  assert.equal(center.level, 2);
  assert.ok(s.coins < coinsBefore);
  assert.ok(ph.phen23Capacity(s, NOW).slots > capacity.slots);
  assert.equal(ph.setPhen23CenterSpec(s, center.id, 'planetarios',
    NOW).ok, true);
  assert.equal(ph.setPhen23CenterSpec(s, center.id, 'fisica', NOW).ok,
    false, 'especialização fora das áreas do centro');
  // Energia dos centros entra na rede cósmica F14.
  const bal = co.energyBalance(s, s.cosmos);
  assert.ok(bal.consumption > 425, `consumo ${bal.consumption}`);
  // Teto por tipo de centro.
  const s2 = advancedState();
  for (let i = 0; i < 4; i++) {
    assert.equal(ph.buildPhen23Center(s2, 'observatorio_avancado',
      { spec: 'astronomia' }, NOW).ok, true);
  }
  const capped = ph.phen23CenterGate(s2, 'observatorio_avancado', NOW);
  assert.equal(capped.ok, false);
  assert.ok(capped.missing.some((m) => /teto/.test(m)));
});

test('F23 missões: oportunidades, risco limitado e shares', () => {
  const s = buildCenters(advancedState());
  const quote = ph.phen23MissionQuote(s, 'binario_aurora', 'coleta',
    NOW);
  assert.equal(quote.ok, true);
  assert.ok(quote.risk >= 5 && quote.risk <= 85);
  assert.match(quote.note, /no máximo/i);
  const scienceBefore = s.world.science.points;
  const reserveBefore = s.phenomena23.phenomena.binario_aurora.reserve;
  const partners = ph.phen23Participants(s, NOW)
    .filter((x) => x.kind === 'colonia').slice(0, 1).map((x) => x.id);
  const simulated = ph.phen23Participants(s, NOW)
    .find((x) => x.kind === 'simulada');
  const started = completeMission(s, 'binario_aurora', 'coleta',
    { participants: [...partners, simulated.id] });
  const rec = s.phenomena23.phenomena.binario_aurora;
  assert.equal(rec.missionsDone, 1);
  assert.ok(rec.knowledge > 0 && rec.knowledge <= 100);
  assert.ok(s.world.science.points > scienceBefore,
    'ciência entra no pool existente');
  assert.ok(s.phenomena23.materials.poeira_nebular_rara > 0,
    'coleta gera material novo');
  assert.ok(rec.reserve <= reserveBefore, 'reserva finita consumida');
  assert.ok(s.phenomena23.finance.payouts > 0,
    'parceira simulada recebe share da receita');
  const shareTotal = started.shares
    .reduce((sum, x) => sum + x.sharePct, 0);
  assert.ok(Math.abs(shareTotal - 100) < 0.5);
  assert.ok(s.phenomena23.prestige > 0);
  // Suspender/retomar/cancelar preserva conhecimento.
  const m2 = ph.startPhen23Mission(s, 'nebulosa_serena_profunda',
    'observacao', {}, NOW);
  assert.equal(m2.ok, true);
  ph.phen23StepDays(s, 10, NOW);
  const progress = s.phenomena23.missions[0].progressDays;
  assert.equal(ph.setPhen23MissionStatus(s, m2.mission.id, 'suspend',
    NOW).ok, true);
  ph.phen23StepDays(s, 10, NOW);
  assert.equal(s.phenomena23.missions[0].progressDays, progress);
  assert.equal(ph.setPhen23MissionStatus(s, m2.mission.id, 'resume',
    NOW).ok, true);
  assert.equal(ph.setPhen23MissionStatus(s, m2.mission.id, 'cancel',
    NOW).ok, true);
  assert.ok(s.phenomena23.phenomena.binario_aurora.knowledge > 0);
});

test('F23 pesquisa longa em etapas com benefícios concretos', () => {
  const s = buildCenters(advancedState());
  const pointsBefore = s.world.science.points;
  const gate2 = ph.phen23ResearchGate(s, 'astronomia_avancada_2', NOW);
  assert.equal(gate2.ok, false, 'patamar 2 exige patamar 1');
  const startedAstro = ph.startPhen23Research(s,
    'astronomia_avancada_1', NOW);
  assert.equal(startedAstro.ok, true);
  assert.equal(s.world.science.points,
    pointsBefore - ph.phen23ResearchDef('astronomia_avancada_1').points,
    'pontos do pool existente foram investidos');
  completeResearch(s, 'astronomia_avancada_1');
  assert.equal(ph.phen23Effects(s, NOW).observationScience, 1.25);
  assert.equal(ph.startPhen23Research(s, 'astronomia_avancada_1',
    NOW).ok, false, 'não repete pesquisa concluída');
  completeResearch(s, 'astronomia_avancada_2');
  assert.ok(ph.phen23Effects(s, NOW).missionRisk < 1,
    'equipamento reduz risco');
  // Suspender/cancelar com regra declarada.
  const started = ph.startPhen23Research(s, 'computacao_avancada_1',
    NOW);
  assert.equal(started.ok, true);
  assert.match(started.cancelRule, /não\s+devolve pontos/);
  assert.equal(ph.fundPhen23ResearchStage(s,
    'computacao_avancada_1', NOW).ok, true);
  assert.equal(ph.setPhen23ResearchStatus(s, 'computacao_avancada_1',
    'suspend', NOW).ok, true);
  assert.equal(ph.setPhen23ResearchStatus(s, 'computacao_avancada_1',
    'resume', NOW).ok, true);
  assert.equal(ph.setPhen23ResearchStatus(s, 'computacao_avancada_1',
    'cancel', NOW).ok, true);
  assert.ok(!s.phenomena23.researchDone
    .includes('computacao_avancada_1'));
});

test('F23 descobertas raras: condições reais e não repetição', () => {
  const s = buildCenters(advancedState());
  const early = ph.phen23DiscoveryCheck(s, 'orbita_perfeita', NOW);
  assert.equal(early.ok, false);
  assert.ok(early.conditions.length >= 5);
  assert.ok(early.missing.length >= 3);
  completeResearch(s, 'astronomia_avancada_1');
  for (let i = 0; i < 3; i++) {
    completeMission(s, 'binario_aurora', 'analise');
  }
  const rec = s.phenomena23.phenomena.binario_aurora;
  assert.ok(rec.knowledge >= 45, `conhecimento ${rec.knowledge}`);
  assert.ok(rec.missionsDone >= 2);
  const check = ph.phen23DiscoveryCheck(s, 'orbita_perfeita', NOW);
  assert.equal(check.ok, true, JSON.stringify(check.missing));
  const prestigeBefore = s.phenomena23.prestige;
  const claimed = ph.claimPhen23Discovery(s, 'orbita_perfeita', {}, NOW);
  assert.equal(claimed.ok, true, JSON.stringify(claimed));
  assert.ok(s.phenomena23.prestige > prestigeBefore);
  assert.equal(ph.phen23Effects(s, NOW).missionSpeed, 0.9,
    'efeito único aplicado');
  assert.equal(ph.claimPhen23Discovery(s, 'orbita_perfeita', {},
    NOW).ok, false, 'não repetitiva');
  // Descoberta com cooperação exige projeto conjunto.
  const coop = ph.phen23DiscoveryCheck(s, 'eco_gravitacional', NOW);
  assert.ok(coop.conditions.some((c) => c.id === 'cooperacao'
    && !c.ok));
});

test('F23 materiais: conservação, mercado com teto e indústria', () => {
  const s = buildCenters(advancedState());
  s.phenomena23.materials.liga_neutrons_ficticia = 10;
  s.phenomena23.materials.poeira_nebular_rara = 30;
  const construcaoBefore = s.cosmos.resources.construcao_espacial;
  const processed = ph.processPhen23Material(s,
    'liga_neutrons_ficticia', 2, NOW);
  assert.equal(processed.ok, true, JSON.stringify(processed));
  assert.ok(processed.outputValue < processed.inputValue,
    'conservação: saída menor em valor que entrada');
  assert.ok(s.cosmos.resources.construcao_espacial
    > construcaoBefore, 'gera recurso de megaconstruções F14/F22');
  assert.equal(s.phenomena23.materials.liga_neutrons_ficticia, 6);
  for (const def of ph.PHEN23_MATERIALS) {
    const inputValue = def.price * def.processing.batch
      + Object.entries(def.processing.inputs).reduce((sum, [k, v]) =>
        sum + v * co.cosmosResource(k).price, 0);
    const outputValue = Object.entries(def.processing.outputs)
      .reduce((sum, [k, v]) => sum + (v + 1)
        * co.cosmosResource(k).price, 0);
    assert.ok(outputValue < inputValue,
      `${def.id} conserva mesmo com bônus de processamento`);
  }
  const coinsBefore = s.coins;
  const sold = ph.sellPhen23Material(s, 'poeira_nebular_rara', 50, NOW);
  assert.equal(sold.ok, true);
  assert.equal(sold.amount, ph.PHEN23_LIMITS.sellCapDayPerMaterial,
    'teto diário de venda');
  assert.ok(s.coins > coinsBefore);
  assert.equal(ph.sellPhen23Material(s, 'poeira_nebular_rara', 1,
    NOW).ok, false, 'teto diário bloqueia inflação');
  ph.phen23StepDays(s, 1, NOW);
  assert.equal(ph.sellPhen23Material(s, 'poeira_nebular_rara', 1,
    NOW).ok, true, 'novo dia libera o teto');
});

test('F23 colaborativa offline: divisão/IP/escrow/licenciamento', () => {
  const s = buildCenters(advancedState());
  const partners = ph.phen23Participants(s, NOW)
    .filter((x) => x.kind === 'colonia').slice(0, 2).map((x) => x.id);
  const simulated = ph.phen23Participants(s, NOW)
    .find((x) => x.kind === 'simulada');
  assert.equal(ph.planPhen23Joint(s, 'atlas_fenomenos', {}, NOW).ok,
    false, 'exige parceiro');
  const planned = ph.planPhen23Joint(s, 'atlas_fenomenos',
    { participants: [...partners, simulated.id] }, NOW);
  assert.equal(planned.ok, true, JSON.stringify(planned));
  assert.match(planned.ipRule, /shares/);
  const project = planned.project;
  const coinsBefore = s.coins;
  assert.equal(ph.contributePhen23Joint(s, project.id, 1000000,
    NOW).ok, true);
  assert.equal(s.coins, coinsBefore - 1000000);
  for (let i = 0; i < 30 && s.phenomena23.joint
    .some((j) => j.id === project.id); i++) {
    const current = s.phenomena23.joint.find((j) => j.id === project.id);
    if (current.status === 'planning' || current.status === 'awaiting') {
      assert.equal(ph.fundPhen23JointStage(s, project.id, NOW).ok, true);
    }
    ph.phen23StepDays(s, 90, NOW);
  }
  assert.equal(s.phenomena23.jointDone.length, 1);
  const done = s.phenomena23.jointDone[0];
  const shares = ph.phen23Panel(s, NOW).jointDone[0].shares;
  assert.ok(Math.abs(shares.reduce((sum, x) => sum + x.sharePct, 0)
    - 100) < 0.5);
  assert.ok(shares.some((x) => x.kind === 'simulada'
    && x.ipSharePct > 0), 'IP fictícia da simulada nas shares');
  const licensingBefore = s.phenomena23.finance.licensing;
  ph.phen23StepDays(s, 30, NOW);
  assert.ok(s.phenomena23.finance.licensing > licensingBefore,
    'licenciamento diário dividido');
  assert.ok(s.phenomena23.finance.payouts > 0);
  // Cancelar devolve 90% do escrow não gasto.
  const p2 = ph.planPhen23Joint(s, 'rede_pulsares',
    { participants: [simulated.id] }, NOW).project;
  ph.contributePhen23Joint(s, p2.id, 1000000, NOW);
  const cancelled = ph.setPhen23JointStatus(s, p2.id, 'cancel', NOW);
  assert.equal(cancelled.ok, true);
  assert.equal(cancelled.refundCoins, 900000);
});

test('F23 eventos científicos contextuais espaçados', () => {
  const s = buildCenters(advancedState());
  let pending = null;
  for (let i = 0; i < 180 && !pending; i++) {
    ph.phen23StepDays(s, 1, NOW);
    pending = s.phenomena23.pendingEvent;
  }
  assert.ok(pending, 'evento contextual disparou');
  const def = ph.phen23EventDef(pending.id);
  const scienceBefore = s.world.science.points;
  const result = ph.respondPhen23Event(s, def.options[0].id, NOW);
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(s.phenomena23.pendingEvent, null);
  assert.ok(s.phenomena23.counters.events >= 1);
  if (def.options[0].science) {
    assert.ok(s.world.science.points >= scienceBefore);
  }
  assert.equal(ph.respondPhen23Event(s, def.options[0].id, NOW).ok,
    false, 'sem evento pendente não responde');
});

test('F23 centro de conhecimento: busca e filtros', () => {
  const s = buildCenters(advancedState());
  completeMission(s, 'binario_aurora', 'observacao');
  const all = ph.phen23Knowledge(s, {}, NOW);
  assert.ok(all.total > 40);
  const pulsar = ph.phen23Knowledge(s, { query: 'pulsar' }, NOW);
  assert.ok(pulsar.entries.length >= 1);
  assert.ok(pulsar.entries.every((e) =>
    `${e.title} ${e.body}`.toLowerCase().includes('pulsar')));
  const materials = ph.phen23Knowledge(s,
    { category: 'material' }, NOW);
  assert.equal(materials.entries.length, 5);
  const institutions = ph.phen23Knowledge(s,
    { category: 'instituicao' }, NOW);
  assert.ok(institutions.entries.length >= 7,
    'centros próprios + instituições simuladas');
  const researchers = ph.phen23Knowledge(s,
    { category: 'pesquisadores' }, NOW);
  assert.equal(researchers.entries.length, 8);
  const none = ph.phen23Knowledge(s, { query: 'xyz-inexistente' },
    NOW);
  assert.equal(none.entries.length, 0);
});

test('F23 NPCs simulados sob mesmas regras/tetos', () => {
  const s = advancedState();
  ph.phen23StepDays(s, 3600, NOW);
  const npc = ph.npcPhen23(s, NOW);
  assert.equal(npc.length, 6);
  for (const civ of npc) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.centers <= 24 && civ.research <= 16
      && civ.discoveries <= 8 && civ.phenomenaKnown <= 10, civ.id);
  }
  const world = createWorldState({ seed: 'phen23-npc' });
  tickWorldDays(world, 3600);
  const view = phenomenaView(world);
  assert.equal(view.civilizations.length, 6);
  for (const civ of view.civilizations) {
    assert.equal(civ.simulated, true);
    assert.ok(civ.centers <= 24 && civ.discoveries <= 8);
  }
  assert.equal(validateWorldState(world).ok, true,
    JSON.stringify(validateWorldState(world).problems));
});

test('F23 determinismo, migração/save e offline 8h', () => {
  const run = () => {
    const s = buildCenters(advancedState());
    ph.startPhen23Mission(s, 'binario_aurora', 'coleta', {}, NOW);
    ph.startPhen23Research(s, 'astronomia_avancada_1', NOW);
    ph.fundPhen23ResearchStage(s, 'astronomia_avancada_1', NOW);
    ph.phen23StepDays(s, 365, NOW);
    return s;
  };
  const a = run(); const b = run();
  assert.equal(JSON.stringify(a.phenomena23),
    JSON.stringify(b.phenomena23), 'determinístico');
  assert.equal(a.coins, b.coins);
  // Save antigo sem a camada ganha padrões; valores absurdos clampam.
  const old = advancedState();
  delete old.phenomena23;
  const migrated = migrateState(JSON.parse(serializeState(old)), NOW);
  assert.equal(ph.ensurePhen23(migrated, NOW).centers.length, 0);
  const corrupt = advancedState();
  corrupt.phenomena23 = { centers: [{ kind: 'observatorio_avancado',
    level: 99 }], materials: { poeira_nebular_rara: -5 },
    phenomena: { binario_aurora: { knowledge: 500, reserve: 99999 } },
    prestige: -10 };
  const fixed = migrateState(JSON.parse(serializeState(corrupt)), NOW);
  const phState = ph.ensurePhen23(fixed, NOW);
  assert.equal(phState.centers[0].level, 3);
  assert.equal(phState.materials.poeira_nebular_rara, 0);
  assert.equal(phState.phenomena.binario_aurora.knowledge, 100);
  assert.ok(phState.phenomena.binario_aurora.reserve <= 700);
  assert.equal(phState.prestige, 0);
  // Roundtrip preserva a camada.
  const back = deserializeState(serializeState(a), NOW + 1000);
  assert.equal(back.recovered, false);
  assert.equal(back.state.phenomena23.centers.length,
    a.phenomena23.centers.length);
  // Offline: teto de 8h = no máximo 1 dia da camada por janela.
  const off = buildCenters(advancedState());
  ph.startPhen23Mission(off, 'binario_aurora', 'observacao', {}, NOW);
  off.lastSeen = NOW - 72 * 3600_000;
  off.maxSeen = NOW - 72 * 3600_000;
  off.lastTick = NOW - 72 * 3600_000;
  const dayBefore = off.phenomena23.day;
  const result = applyOffline(off, NOW);
  assert.ok(off.phenomena23.day - dayBefore <= 1,
    `offline avançou ${off.phenomena23.day - dayBefore} dia(s)`);
  assert.ok((result.worldSummary || []).some((l) =>
    /Fenômenos|Centros\/missões/.test(l)));
});

test('F23 conquistas e métricas', () => {
  const s = buildCenters(advancedState());
  completeMission(s, 'binario_aurora', 'observacao');
  assert.ok(getMetric(s, 'phen23Centers', NOW) >= 2);
  assert.equal(getMetric(s, 'phen23Missions', NOW), 1);
  assert.ok(getMetric(s, 'phen23Knowledge', NOW) > 0);
  for (const id of ['a_phen23_centro', 'a_phen23_missoes',
    'a_phen23_pesquisa', 'a_phen23_descoberta',
    'a_phen23_colaborativa']) {
    assert.ok(ACHIEVEMENTS.some((a) => a.id === id), id);
  }
});

test('F23 simulação longa sem NaN/negativo/ciclos e desempenho', () => {
  const s = buildCenters(advancedState());
  ph.startPhen23Mission(s, 'binario_aurora', 'coleta', {}, NOW);
  ph.startPhen23Mission(s, 'pulsar_farol', 'analise', {}, NOW);
  ph.startPhen23Research(s, 'astronomia_avancada_1', NOW);
  ph.fundPhen23ResearchStage(s, 'astronomia_avancada_1', NOW);
  const partners = ph.phen23Participants(s, NOW)
    .filter((x) => x.kind === 'simulada').slice(0, 1).map((x) => x.id);
  const joint = ph.planPhen23Joint(s, 'atlas_fenomenos',
    { participants: partners }, NOW).project;
  ph.fundPhen23JointStage(s, joint.id, NOW);
  const started = Date.now();
  ph.phen23StepDays(s, 3650, NOW);
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 8000, `3650 dias em ${elapsed}ms`);
  assert.equal(finiteTree(s.phenomena23), true);
  assert.ok(s.coins >= 0);
  for (const value of Object.values(s.phenomena23.materials)) {
    assert.ok(value >= 0);
  }
  for (const rec of Object.values(s.phenomena23.phenomena)) {
    assert.ok(rec.reserve >= 0 && rec.knowledge >= 0
      && rec.knowledge <= 100);
  }
  assert.ok(s.phenomena23.history.length
    <= ph.PHEN23_LIMITS.history);
  const panelStarted = Date.now();
  for (let i = 0; i < 20; i++) ph.phen23Panel(s, NOW);
  const panelMs = (Date.now() - panelStarted) / 20;
  assert.ok(panelMs < 50, `painel ${panelMs.toFixed(2)}ms/chamada`);
  const world = createWorldState({ seed: 'phen23-long' });
  tickWorldDays(world, 3600);
  assert.equal(finiteTree(world.phenomena23), true);
  assert.ok(world.phenomena23.history.length <= 200);
});

// ---------- servidor autoritativo ----------
let app; let server; let baseUrl; let adminToken; let userA; let userB;
const ADMIN = { email: 'admin23@exemplo.com', password: 'senha-admin-23' };
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave(coins = 5000000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  ensureEmpire(s, now);
  s.postplanetary = { stageIndex: 3 };
  s.phenomena23 = { prestige: 30,
    counters: { centersBuilt: 2, discoveries: 1, researchDone: 3 } };
  s.world.science.points = 100;
  return JSON.parse(serializeState(s));
}
async function register(email) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const sync = await api('/api/sync', { method: 'POST',
    token: reg.data.token,
    body: { save: makeSave(), baseRevision: 0,
      idempotencyKey: `sync-${email}` } });
  assert.equal(sync.status, 200, JSON.stringify(sync.data));
  return reg.data;
}
async function coinsOf(token) {
  return (await api('/api/sync', { token })).data.save.coins;
}
async function scienceOf(token) {
  const save = (await api('/api/sync', { token })).data.save;
  return save.world.science.points;
}

test('F23 versão/schema/endpoints públicos e admin', async () => {
  assert.equal(CLIENT_VERSION, '1.26.0-beta');
  assert.equal(BETA_VERSION, '1.26.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  assert.equal(Object.keys(PHEN23_KINDS_SERVER).length, 4);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  userA = await register('ana23@exemplo.com');
  userB = await register('bia23@exemplo.com');
  const health = await api('/health');
  assert.equal(health.data.version, '1.26.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.cosmicPhenomena, true);
  const report = await api('/api/phenomena/report');
  assert.equal(report.status, 200);
  assert.equal(report.data.phenomena.civilizations.length, 6);
  assert.ok(report.data.phenomena.civilizations
    .every((c) => c.simulated));
  assert.match(report.data.honestyNote, /zero jogadores reais/i);
  assert.match(report.data.phenomena.cancelRule, /90%/);
  assert.match(report.data.phenomena.ipRule, /propriedade intelectual/i);
  const civId = report.data.phenomena.civilizations[0].id;
  const civ = await api(`/api/phenomena/civilizations/${civId}`);
  assert.equal(civ.status, 200);
  assert.equal((await api(
    '/api/phenomena/civilizations/inexistente')).status, 404);
  const world = await api('/api/world');
  assert.ok(world.data.phenomena);
  assert.equal((await api('/api/phenomena/overview')).status, 401);
  const summary = await api('/api/admin/phenomena/summary',
    { token: adminToken });
  assert.equal(summary.status, 200);
  assert.equal((await api('/api/admin/phenomena/summary',
    { token: userA.token })).status, 403);
});

test('F23 colaborativa servidor: escrow/idempotência/divisão/IP', async () => {
  const beforeCoins = await coinsOf(userA.token);
  const body = { kind: 'atlas_fenomenos', coins: 300000,
    goalCoins: 1000000, idempotencyKey: 'phen23-project-1' };
  const created = await api('/api/phenomena/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.equal(created.data.project.escrowCoins, 300000);
  assert.equal(await coinsOf(userA.token), beforeCoins - 300000);
  const replay = await api('/api/phenomena/projects',
    { method: 'POST', token: userA.token, body });
  assert.equal(replay.status, 200, 'replay idempotente');
  assert.equal(await coinsOf(userA.token), beforeCoins - 300000);
  const conflict = await api('/api/phenomena/projects',
    { method: 'POST', token: userA.token,
      body: { ...body, coins: 400000 } });
  assert.equal(conflict.status, 409);
  let overview = await api('/api/phenomena/overview',
    { token: userA.token });
  assert.equal(overview.data.me.declaredStage, 3);
  assert.equal(overview.data.me.declaredCenters, 2);
  assert.equal(overview.data.me.declaredDiscoveries, 1);
  assert.equal(overview.data.ranking.length, 0, 'sem opt-in, sem ranking');
  assert.match(overview.data.ipRule, /shares/);
  const scienceBeforeA = await scienceOf(userA.token);
  const scienceBeforeB = await scienceOf(userB.token);
  // Simultaneidade: duas contribuições concorrentes somam no escrow.
  const projectId = created.data.project.id;
  const [c1, c2] = await Promise.all([
    api(`/api/phenomena/projects/${projectId}/contribute`,
      { method: 'POST', token: userB.token,
        body: { coins: 400000, idempotencyKey: 'phen23-contrib-1' } }),
    api(`/api/phenomena/projects/${projectId}/contribute`,
      { method: 'POST', token: userA.token,
        body: { coins: 400000, idempotencyKey: 'phen23-contrib-2' } }),
  ]);
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  assert.equal(c2.status, 200, JSON.stringify(c2.data));
  overview = await api('/api/phenomena/overview',
    { token: userA.token });
  const project = overview.data.projects.find((p) => p.id === projectId);
  assert.equal(project.status, 'completed');
  assert.equal(project.escrowCoins, 1100000);
  const shareTotal = project.shares
    .reduce((sum, x) => sum + x.sharePct, 0);
  assert.ok(Math.abs(shareTotal - 100) < 0.5);
  assert.ok(project.shares.every((x) => x.ipSharePct === x.sharePct),
    'IP fictícia nas mesmas shares');
  // Divisão proporcional: A contribuiu 700k, B 400k.
  const overviewB = await api('/api/phenomena/overview',
    { token: userB.token });
  assert.ok(overview.data.me.prestige > overviewB.data.me.prestige,
    'prestígio proporcional');
  const scienceGainA = await scienceOf(userA.token) - scienceBeforeA;
  const scienceGainB = await scienceOf(userB.token) - scienceBeforeB;
  assert.ok(scienceGainA > scienceGainB && scienceGainB > 0,
    `ciência dividida A=${scienceGainA} B=${scienceGainB}`);
  assert.ok(Math.abs(scienceGainA + scienceGainB - 900) <= 2,
    'ciência total do projeto dividida sem criar do nada');
  await api('/api/phenomena/privacy', { method: 'POST',
    token: userA.token, body: { rankingOptIn: true } });
  overview = await api('/api/phenomena/overview',
    { token: userB.token });
  assert.equal(overview.data.ranking.length, 1);
});

test('F23 suspender/retomar/cancelar com reembolso declarado', async () => {
  const created = await api('/api/phenomena/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'rede_pulsares', coins: 200000,
        goalCoins: 5000000, idempotencyKey: 'phen23-project-2' } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const projectId = created.data.project.id;
  assert.equal((await api(
    `/api/phenomena/projects/${projectId}/suspend`,
    { method: 'POST', token: userA.token, body: {} })).status, 403,
    'só o dono administra');
  const suspended = await api(
    `/api/phenomena/projects/${projectId}/suspend`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(suspended.status, 200);
  assert.equal(suspended.data.project.status, 'suspended');
  assert.equal((await api(
    `/api/phenomena/projects/${projectId}/contribute`,
    { method: 'POST', token: userA.token,
      body: { coins: 10000, idempotencyKey: 'phen23-contrib-x' } }))
    .status, 409, 'suspenso não recebe contribuição');
  const resumed = await api(
    `/api/phenomena/projects/${projectId}/resume`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(resumed.data.project.status, 'open');
  const coinsMid = await coinsOf(userB.token);
  const cancelled = await api(
    `/api/phenomena/projects/${projectId}/cancel`,
    { method: 'POST', token: userB.token, body: {} });
  assert.equal(cancelled.status, 200);
  assert.equal(await coinsOf(userB.token),
    coinsMid + Math.floor(200000 * 0.9));
});

test('F23 cleanup devolve escrow próprio e de projetos alheios', async () => {
  const owned = await api('/api/phenomena/projects',
    { method: 'POST', token: userB.token,
      body: { kind: 'banco_materiais_exoticos', coins: 150000,
        goalCoins: 9000000, idempotencyKey: 'phen23-project-3' } });
  assert.equal(owned.status, 201);
  const others = await api('/api/phenomena/projects',
    { method: 'POST', token: userA.token,
      body: { kind: 'interferometro_galactico', coins: 100000,
        goalCoins: 9000000, idempotencyKey: 'phen23-project-4' } });
  assert.equal(others.status, 201);
  const contrib = await api(
    `/api/phenomena/projects/${others.data.project.id}/contribute`,
    { method: 'POST', token: userB.token,
      body: { coins: 100000, idempotencyKey: 'phen23-contrib-3' } });
  assert.equal(contrib.status, 200);
  const deleted = await api('/api/me', { method: 'DELETE',
    token: userB.token, body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const ownedRow = await app.db.get(
    'SELECT status FROM phen23_projects WHERE id = ?',
    [owned.data.project.id]);
  assert.equal(ownedRow.status, 'cancelled');
  const remaining = await app.db.get(
    `SELECT COALESCE(SUM(coins),0) AS total
     FROM phen23_contributions WHERE project_id = ?`,
    [others.data.project.id]);
  assert.equal(Number(remaining.total), 100000,
    'contribuição do excluído saiu do escrow alheio');
  const profiles = await app.db.get(
    'SELECT COUNT(*) AS n FROM phen23_profiles WHERE user_id = ?',
    [userB.user.id]);
  assert.equal(Number(profiles.n), 0);
});

test('F23 backup v19 inclui tabelas phen23_* e restaura', async () => {
  for (const table of ['phen23_settings', 'phen23_profiles',
    'phen23_projects', 'phen23_contributions', 'phen23_history']) {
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
  server.close();
});
