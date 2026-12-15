// Verificação visual Fase 29: consolidação/auditoria (offline) +
// diagnóstico no servidor em mobile 390×844, servidor local
// temporário com contas/save de demonstração semeados pelas APIs reais.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase25.mjs
// Nota honesta: o Chromium sandbox deste ambiente não tem rede (nem
// localhost), então a página abre via file:// e a aba Online recebe,
// por injeção, o payload REAL de /api/universal28/overview obtido do
// servidor local semeado — captura visual da UI real, sem fingir rede.
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync, copyFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as cv from '../src/core/civilizations.js';
import * as eco from '../src/core/ecosystems.js';
import * as hum from '../src/core/human.js';
import * as fut from '../src/core/future.js';
import * as uni from '../src/core/universe.js';
import * as exp from '../src/core/expansion.js';
import * as pp from '../src/core/postplanetary.js';
import * as mg from '../src/core/megastructures.js';
import * as ph from '../src/core/phenomena.js';
import * as gv from '../src/core/governance.js';
import * as rg from '../src/core/regions25.js';
import * as dt26 from '../src/core/deeptime26.js';
import * as au27 from '../src/core/autonomy27.js';
import * as u28 from '../src/core/universal28.js';
import * as c29 from '../src/core/consolidation29.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'ce-f29-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups') });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
console.log('servidor de captura em', base);

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
}
async function tryStep(label, fn) {
  try { const out = await fn(); console.log('seed ok:', label); return out; }
  catch (error) { console.log('seed pulado:', label, '-', error.message); return null; }
}

// Save local de demonstração com programa espacial avançado (mesmas funções
// do jogo): agência, satélites, colônias Lua/Marte, rotas e missão ativa.
function demoSave() {
  const now = Date.now();
  const s = createState(now);
  s.world.eraIndex = 8;
  s.world.science.done.push('espaco_1', 'espaco_2');
  s.world.science.points = 4000;
  s.coins = 9000000;
  s.population = 3200;
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'centro_espacial', 1, 5, now - 3600_000);
  placeBuilding(s, 'plataforma_satelites', 4, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.world.stocks.alimentos = 8000;
  s.stock = { raw: 4000, goods: 4000 };
  sp.foundSpaceAgency(s, { name: 'Agência Aurora' }, now);
  for (const t of ['propulsao', 'habitats', 'energia_eficiente', 'reciclagem',
    'agricultura_controlada', 'automacao_espacial', 'robotica_espacial']) {
    s.space.tech.done.push(t);
  }
  for (const id of ['comunicacao', 'comunicacao', 'meteorologico', 'cientifico',
    'navegacao', 'observacao', 'estacao']) sp.launchSatellite(s, id, now);
  for (const dest of ['lua', 'marte']) {
    s.space.explored[dest] = { missions: 3, knowledge: 70, firstAt: now };
  }
  const lua = sp.foundColony(s, 'lua', { name: 'Nova Aurora Lunar' }, now).colony;
  const marte = sp.foundColony(s, 'marte', { name: 'Porto Vermelho' }, now).colony;
  for (const colony of [lua, marte]) {
    colony.pop = colony.destId === 'lua' ? 520 : 260;
    colony.housing = 900;
    sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 40 }, now);
    sp.createSpaceRoute(s, { from: colony.id, to: 'terra', kind: 'carga', capacity: 40 }, now);
  }
  sp.startSpaceMission13(s, 'tripulada', 'asteroides', now);
  sp.spaceStepHours(s, 24 * 30, now + 30 * 24 * 3600_000);
  // Fase 14 na demo: classificação, recursos, energia, megaprojeto e
  // sistema Auriga explorado com colônia distante (só captura).
  s.coins = 90000000;
  s.world.stocks.espacial = 20000;
  s.world.science.points = 20000;
  s.world.science.totalEarned = 50000;
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  co.ensureCosmos(s, now);
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 4000;
  s.cosmos.energySources = { reator_eficiente: 8, coletores_solares: 8, fusao: 4,
    rede_orbital: 3, armazenamento: 6, distribuicao: 2, automacao_energetica: 2 };
  s.cosmos.built = { elevador_espacial: 1, plataforma_energia_orbital: 1 };
  s.cosmos.counters.megaBuilt = 2;
  co.startMegaproject(s, 'anel_orbital', now);
  co.startTerraform(s, 'recuperacao_ambiental', 'lua', {}, now);
  s.cosmos.systems.auriga = { explored: true, knowledge: 80, exploringDaysLeft: 0 };
  co.foundDistantColony(s, 'auriga', { name: 'Nova Auriga' }, now);
  co.createInterstellarRoute(s, s.cosmos.distantColonies[0].id, 40, now);
  co.cosmosStepHours(s, 24 * 60, now + 60 * 24 * 3600_000);
  // Fase 15 na demo: civilizações autônomas evoluídas + proposta/projeto.
  cv.civStepDays(s, 720, now);
  cv.proposeToCivilization(s, 'porto_claro', 'tratado_comercial', 0, now);
  const jointDemo = cv.createJointProjectLocal(s, 'ilhas_livres', 'ambiente',
    'Restauração Serena', 200000, now);
  if (jointDemo.ok) cv.contributeJointLocal(s, jointDemo.project.id, 30000, now);
  // Fase 16 na demo: ecossistemas evoluídos, projetos, áreas protegidas,
  // evento pendente e estudo de Auriga (vida fictícia rotulada).
  eco.ecoStepDays(s, 720, now);
  eco.createProtectedArea(s, 'parque_natural', 'vale_central', now);
  eco.createProtectedArea(s, 'corredor_ecologico', 'floresta_vale', now);
  eco.startEcoProject(s, 'reflorestamento', 'vale_central', now);
  eco.startEcoProject(s, 'energia_limpa', 'vale_central', now);
  s.space.explored.auriga = { missions: 4, knowledge: 80, firstAt: now };
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.ecoStepDays(s, 60, now);
  if (!s.ecosystems.events.pending) {
    s.ecosystems.regions.vale_central.groups.predadores = 9;
    eco.ecoStepDays(s, 3, now);
  }
  // Fase 17 na demo: sociedade/cultura evoluídas, investimentos,
  // programas, rota turística, festival e consulta pendente.
  hum.humanStepDays(s, 720, now);
  hum.investHumanArea(s, 'educacao', now);
  hum.investHumanArea(s, 'saude', now);
  hum.investHumanArea(s, 'cultura', now);
  hum.startHumanProgram(s, 'requalificacao', now);
  hum.startHumanProgram(s, 'circuito_festivais', now);
  hum.addTourismRoute(s, 'cultural', now);
  hum.celebrateFestival(s, now);
  hum.humanStepDays(s, 180, now);
  hum.callConsultation(s, 'educacao', now);
  // Fase 18 na demo: ramos/sistemas do futuro, IA supervisionada ligada
  // pelo jogador, recomendações e nova era (só captura).
  s.world.science.done.push('ia_1', 'robotica_1', 'biotec_1',
    'computacao_1', 'energia_1', 'engenharia_2');
  s.world.science.points = 20000;
  s.coins = 90000000;
  fut.ensureFuture(s, now);
  for (const id of Object.keys(fut.FUTURE18_BRANCHES)) {
    s.future.branches[id] = 4;
  }
  for (const system of fut.FUTURE18_SYSTEMS) {
    if (system.minLevel <= 3) s.future.systems[system.id] = 3;
  }
  fut.setFutureAiControls(s, { enabled: true, priority: 'inovacao',
    dailyCap: 20000, reserve: 1000000, maxOperationalCost: 8000 }, now);
  fut.futureStepDays(s, 540, now);
  fut.refreshFutureRecommendations(s, now);
  fut.advanceFutureEra(s, now);
  // Fase 19 na demo: universo vivo evoluído, organizações com adesão/
  // contribuição/voto e ajuda de recuperação (só captura).
  s.coins = 90000000;
  uni.universeStepDays(s, 1080, now);
  uni.joinUniverseOrg(s, 'assembleia', now);
  uni.joinUniverseOrg(s, 'fundo_humanitario', now);
  uni.contributeUniverseProgram(s, 'assembleia', 20000, now);
  const openOrg = Object.entries(s.universe.orgs)
    .find(([, org]) => org.resolution && !org.resolution.result);
  if (openOrg) {
    uni.joinUniverseOrg(s, openOrg[0], now);
    uni.voteUniverseResolution(s, openOrg[0], true, now);
  }
  uni.fundUniverseRecovery(s, 'vila_ferro', 15000, now);
  // Fase 20 na demo: regiões pesquisadas, território, hubs, rotas,
  // cartografia com opt-in e competição regulada (só captura).
  s.coins = 90000000;
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 4000;
  exp.startExpedition20(s, 'corredor_comercial', 'colonizacao', now);
  exp.startExpedition20(s, 'aglomerado_aurora', 'cientifica', now);
  exp.expansionStepDays(s, 240, now);
  exp.chartRegion20(s, 'corredor_comercial', now);
  exp.foundExpansionColony(s, 'corredor_comercial',
    { name: 'Porto Novo' }, now);
  exp.buildExpansionHub(s, 'corredor_comercial', 'logistico', now);
  exp.buildExpansionHub(s, 'corredor_comercial', 'conexao', now);
  exp.createExpansionRoute(s, { from: 'origem',
    to: 'corredor_comercial', kind: 'comercial', capacity: 40,
    marked: true }, now);
  exp.createExpansionRoute(s, { from: 'corredor_comercial', to: 'origem',
    kind: 'recursos', capacity: 40 }, now);
  exp.setCartographySharing20(s, { shareOptIn: true }, now);
  exp.shareCartography20(s, 'corredor_comercial',
    co.COSMOS_PARTNERS[0], now);
  exp.claimOpportunity20(s, 'corredor_comercial', 'mediacao', now);
  exp.startExpedition20(s, 'cinturao_forja', 'economica', now);
  exp.expansionStepDays(s, 45, now);
  // Fase 21 na demo: habitats/cidade orbital, mais sistemas/colônias
  // distantes, instituições, governo regional, IA e investimento.
  s.coins = 90000000;
  s.population = 80000;
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 4000;
  s.cosmos.built = { ...s.cosmos.built, anel_orbital: 1,
    cidade_orbital: 1, habitat_artificial: 1, estacao_gigante: 1,
    complexo_industrial_espacial: 1 };
  s.cosmos.counters.megaBuilt = 7;
  for (const sys of co.STAR_SYSTEMS.slice(1, 7)) {
    s.cosmos.systems[sys.id] = { explored: true, knowledge: 90,
      exploringDaysLeft: 0 };
  }
  for (const sys of co.STAR_SYSTEMS.slice(2, 5)) {
    if (!s.cosmos.distantColonies.some((c) => c.systemId === sys.id)) {
      co.foundDistantColony(s, sys.id, {}, now);
    }
  }
  const nodes21 = pp.postPlanetaryNodes(s, now)
    .filter((n) => n.kind !== 'origem');
  pp.buildPostInstitution(s, 'rede_cultural', nodes21[0].id, now);
  pp.buildPostInstitution(s, 'instituto_cientifico', nodes21[1].id, now);
  pp.buildPostInstitution(s, 'comunidade',
    nodes21[nodes21.length - 1].id, now);
  pp.cultureActionPost(s, 'festival', nodes21[0].id, now);
  const region21 = pp.createPostRegion(s,
    { name: 'Região dos Portos',
      nodeIds: nodes21.slice(0, 4).map((n) => n.id),
      policy: 'ciencia', specialty: 'logistica' }, now);
  if (region21.ok) {
    pp.updatePostRegion(s, region21.region.id,
      { delegateEnabled: true, delegateLimit: 50000 }, now);
  }
  pp.investPost(s, 'servicos_cientificos', 200000, 'origem', now);
  pp.setPostPlanetaryAi(s, { enabled: true, model: 'administrativa',
    dailyCap: 120000, reserveCoins: 100000 }, now);
  pp.postStepDays(s, 400, now);
  pp.refreshPostRecommendations(s, now);
  // Fase 22 na demo: ciência/energia suficientes, enxame + habitat
  // gigantesco concluídos por etapas reais, rede cósmica e projeto
  // colaborativo em andamento (só captura).
  s.coins = 900000000;
  s.world.science.done.push(...Array.from({ length: 24 },
    (_, i) => `demo22_${i}`));
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 8000;
  const buildDemo22 = (kind, opts = {}) => {
    const planned = mg.planMega22(s, kind, opts, now);
    if (!planned.ok) { console.log('demo22 pulado', kind, planned.error); return null; }
    for (let i = 0; i < 40 && s.megastructures22.projects
      .some((p) => p.id === planned.project.id); i++) {
      const current = s.megastructures22.projects
        .find((p) => p.id === planned.project.id);
      if (current.status === 'planning' || current.status === 'awaiting') {
        mg.fundMega22Stage(s, planned.project.id, now);
      }
      mg.mega22StepDays(s, 120, now);
    }
    return s.megastructures22.built.find((b) => b.kind === kind) || null;
  };
  const enxameDemo = buildDemo22('enxame_coletores');
  const habitatDemo = buildDemo22('habitat_gigantesco');
  if (habitatDemo) {
    mg.createMega22Link(s, { from: habitatDemo.id, to: 'origem',
      kind: 'energia', capacity: 600 }, now);
    mg.createMega22Link(s, { from: habitatDemo.id, to: 'origem',
      kind: 'abastecimento', capacity: 400 }, now);
    mg.setMega22Admin(s, habitatDemo.id, { serviceLevel: 2 }, now);
  }
  const partners22 = mg.mega22Participants(s, now)
    .filter((x) => x.kind === 'colonia').slice(0, 2).map((x) => x.id);
  const simulated22 = mg.mega22Participants(s, now)
    .find((x) => x.kind === 'simulada');
  const project22 = mg.planMega22(s, 'rede_estacoes',
    { participants: [...partners22, simulated22.id] }, now);
  if (project22.ok) {
    mg.contributeMega22(s, project22.project.id, 500000, now);
    mg.fundMega22Stage(s, project22.project.id, now);
    mg.mega22StepDays(s, 90, now);
  }
  console.log('demo22:', enxameDemo ? 'enxame ok' : 'sem enxame',
    habitatDemo ? 'habitat ok' : 'sem habitat',
    'projetos', s.megastructures22.projects.length);

  // Fase 23 na demo: centros científicos, missões, pesquisa,
  // materiais e projeto de ciência colaborativa (só captura).
  s.coins = 900000000;
  for (const [kind, spec] of [['observatorio_avancado', 'astronomia'],
    ['laboratorio_alta_energia', 'fisica'],
    ['centro_pesquisa_cosmica', 'materiais'],
    ['plataforma_analise_orbital', 'computacao'],
    ['centro_pesquisa_cosmica', 'biologia']]) {
    const built = ph.buildPhen23Center(s, kind, { spec }, now);
    if (!built.ok) console.log('demo23 centro pulado', kind, built.error);
  }
  const completeMission23 = (phenomenon, kind) => {
    const started = ph.startPhen23Mission(s, phenomenon, kind, {}, now);
    if (!started.ok) { console.log('demo23 missão pulada', phenomenon, started.error); return; }
    for (let i = 0; i < 10 && s.phenomena23.missions
      .some((m) => m.id === started.mission.id); i++) {
      ph.phen23StepDays(s, 60, now);
    }
  };
  completeMission23('binario_aurora', 'analise');
  completeMission23('binario_aurora', 'coleta');
  completeMission23('nebulosa_serena_profunda', 'coleta');
  ph.startPhen23Mission(s, 'pulsar_farol', 'observacao', {}, now);
  const research23 = ph.startPhen23Research(s, 'astronomia_avancada_1', now);
  if (research23.ok) {
    for (let i = 0; i < 20 && s.phenomena23.research
      .some((r) => r.id === 'astronomia_avancada_1'); i++) {
      const current = s.phenomena23.research
        .find((r) => r.id === 'astronomia_avancada_1');
      if (current.status === 'awaiting') {
        ph.fundPhen23ResearchStage(s, 'astronomia_avancada_1', now);
      }
      ph.phen23StepDays(s, 90, now);
    }
  }
  const partners23 = ph.phen23Participants(s, now)
    .filter((x) => x.kind === 'colonia').slice(0, 2).map((x) => x.id);
  const simulated23 = ph.phen23Participants(s, now)
    .find((x) => x.kind === 'simulada');
  const joint23 = ph.planPhen23Joint(s, 'atlas_fenomenos',
    { participants: [...partners23, simulated23.id] }, now);
  if (joint23.ok) {
    ph.contributePhen23Joint(s, joint23.project.id, 500000, now);
    ph.fundPhen23JointStage(s, joint23.project.id, now);
    ph.phen23StepDays(s, 90, now);
  }
  console.log('demo23: centros', s.phenomena23.centers.length,
    'missões', s.phenomena23.counters.missionsDone,
    'pesquisas', s.phenomena23.researchDone.length,
    'materiais', JSON.stringify(s.phenomena23.materials));
  // Fase 24 na demo: adesão, lei aprovada, fundo, projeto coletivo,
  // tratado e assembleia aberta (só captura).
  s.coins = 900000000;
  gv.joinGov24Org(s, 'org_ciencia_farol', {}, now);
  gv.joinGov24Org(s, 'org_federacao_aurora', {}, now);
  const lei24 = gv.proposeGov24(s, 'org_ciencia_farol', 'lei',
    { lawId: 'cooperacao_cientifica_aberta' }, now);
  if (lei24.ok) gv.voteGov24(s, lei24.proposal.id, 'sim', now);
  gv.gov24StepDays(s, 30, now);
  gv.contributeGov24Fund(s, 'org_ciencia_farol', 1000000, now);
  const proj24 = gv.createGov24Project(s, 'org_ciencia_farol',
    'centro_cientifico', now);
  if (proj24.ok) {
    gv.contributeGov24Project(s, proj24.project.id, 5000000, now);
  }
  gv.proposeGov24Treaty(s, 'porto_claro', 'cientifico', {}, now);
  const orc24 = gv.proposeGov24(s, 'org_federacao_aurora',
    'orcamento', { amount: 2000000 }, now);
  if (orc24.ok) gv.voteGov24(s, orc24.proposal.id, 'sim', now);
  gv.gov24StepDays(s, 60, now);
  console.log('demo24: orgs', s.governance24.orgs.length,
    'leis', s.governance24.laws.filter((l) => l.status === 'enacted').length,
    'projetos', s.governance24.projects.length,
    'tratados', s.governance24.treaties.length,
    'prestígio', s.governance24.prestige);
  // Fase 25 na demo: regiões administradas, rede de habitats,
  // projeto temporal, comércio inter-regional e reserva (só captura).
  s.coins = 900000000;
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 8000;
  rg.administerRegion25(s, 'origem', { focus: 'energia',
    reserveTarget: 20000 }, now);
  rg.administerRegion25(s, 'corredor_comercial',
    { focus: 'comercio', reserveTarget: 10000 }, now);
  const habitats25 = rg.reg25Structures(s, now)
    .filter((x) => x.habitat && x.regionId === 'origem');
  if (habitats25.length >= 2) {
    rg.createHabitatNetwork25(s, 'origem',
      habitats25.map((h) => h.key), now);
  }
  const enxame25 = rg.reg25Structures(s, now)
    .find((x) => x.kind === 'enxame_coletores');
  if (enxame25) rg.upgradeStructure25(s, enxame25.key, now);
  const rede25 = rg.planNetworkProject25(s, 'rede_energia_regional',
    'origem', {}, now);
  if (rede25.ok) {
    rg.contributeNetwork25(s, rede25.project.id, 500000, now);
    rg.fundNetworkStage25(s, rede25.project.id, now);
  }
  rg.moveRegionalStock25(s, 'origem', 'componentes', 200, 'deposit',
    now);
  rg.createTradeContract25(s, { from: 'origem',
    to: 'corredor_comercial', resource: 'componentes', qtyDay: 5 },
  now);
  rg.reg25StepDays(s, 120, now);
  console.log('demo25: regiões',
    Object.keys(s.regions25.administered).length,
    'redes habitats', s.regions25.habitatNetworks.length,
    'projetos', s.regions25.projects.length,
    'contratos', s.regions25.contracts.length,
    'reserva origem', Math.round(
      s.regions25.administered.origem.reserve));
  // Fase 26 na demo: tempo universal resumido, adaptação estelar e
  // velocidade acelerada (só captura).
  s.coins = 900000000;
  dt26.simulateDeepPeriod26(s, 240, now);
  dt26.adaptStarRegion26(s, 'origem', now);
  dt26.setDeepSpeed26(s, 'acelerada', now);
  console.log('demo26: ano universal',
    Math.floor(s.deepTime26.epochDay / 360) + 1,
    'era', s.deepTime26.eraIndex,
    'timeline', s.deepTime26.timeline.length,
    'civs', Object.keys(s.deepTime26.civs).length);
  // Fase 27 na demo: 3 anos de decisões autônomas com ecossistemas.
  for (let i = 0; i < 12; i++) {
    cv.civStepDays(s, 90, now);
    eco.ecoStepDays(s, 90, now);
    au27.auto27StepDays(s, 90, now);
  }
  console.log('demo27: decisões', s.autonomy27.counters.decisions,
    'diplomáticas', s.autonomy27.counters.diplomatic,
    'emergentes', s.autonomy27.emergent.length,
    'personalidades', Object.values(s.autonomy27.agents)
      .map((a) => a.personality).join(','));
  // Fase 28 na demo: políticas, orçamento, mercados, acordos,
  // crédito, intercâmbio e sociedade universal evoluída.
  s.coins = 900000000;
  u28.ensureUniversal28(s, now);
  u28.uni28SetPolicy(s, 'educacao', 2, now);
  u28.uni28SetPolicy(s, 'saude', 1, now);
  u28.uni28SetPolicy(s, 'distribuicao', 1, now);
  u28.uni28SetPolicy(s, 'ambiente', 1, now);
  u28.uni28ContributeBudget(s, 5000000, now);
  u28.uni28MarketTrade(s, 'origem', 'alimentos', 'buy', 500, now);
  u28.uni28MarketTrade(s, 'origem', 'tecnologicos', 'buy', 100, now);
  u28.uni28ProposeAgreement(s, 'porto_claro', 'mercado_integrado', now);
  u28.uni28ProposeAgreement(s, 'vale_verde', 'tratado_comercial', now);
  u28.uni28Lend(s, 'ilhas_livres', 500000, now);
  u28.uni28CulturalExchange(s, 'porto_claro', now);
  u28.uni28StepDays(s, 720, now);
  console.log('demo28: desenvolvimento',
    u28.uni28Panel(s, now).totals.development,
    'acordos', s.universal28.counters.agreements,
    'crises', s.universal28.counters.crises,
    'preço', s.universal28.priceIndex);
  // Fase 29 na demo: auditoria + compactação reais sobre o save maduro.
  const run29 = c29.con29RunAudit(s, now, { repair: true });
  console.log('demo29: auditoria ok', run29.ok,
    'save KB', Math.round(run29.record.saveBytes / 1024),
    'compactou KB', Math.round(run29.record.bytesSaved / 1024));
  s.coins = 9000000; // dentro do limite plausível do servidor
  s.lastSeen = now; s.maxSeen = now; s.lastTick = now;
  return serializeState(s, now);
}
const saveJson = demoSave();

async function makePlayer(email, name) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: name, consent: true } });
  const save = JSON.parse(saveJson);
  save.world.stocks.espacial = 40;
  await api('/api/sync', { token: reg.token, method: 'POST',
    body: { save, baseRevision: 0, idempotencyKey: `shot-${email}` } });
  return reg;
}
const ana = await makePlayer('ana@captura.test', 'Ana Prefeita');
const bruno = await makePlayer('bruno@captura.test', 'Bruno Prefeito');
await tryStep('privacidade universal', () => api(
  '/api/universal28/privacy',
  { token: ana.token, method: 'POST',
    body: { rankingOptIn: true } }));
const proj25 = await tryStep('projeto universal', () => api(
  '/api/universal28/projects',
  { token: ana.token, method: 'POST',
    body: { kind: 'fundo_estabilizacao',
      coins: 1000000, goalCoins: 6000000,
      idempotencyKey: 'shot-uni28-project' } }));
if (proj25) {
  await tryStep('contribuição universal', () => api(
    `/api/universal28/projects/${proj25.project.id}/contribute`,
    { token: bruno.token, method: 'POST',
      body: { coins: 500000, idempotencyKey: 'shot-uni28-contrib' } }));
}

// CDP por pipe (fd 3/4): o Chromium sandbox deste ambiente não expõe
// porta de depuração; pipe funciona nele e no Chromium comum.
const overviewReal = await api('/api/universal28/overview',
  { token: ana.token }).catch(() => null);
const healthReal = await api('/health').catch(() => null);
const versionReal = await api('/api/version').catch(() => null);
console.log('overview real p/ captura online:',
  overviewReal ? 'ok' : 'indisponível');
mkdirSync('/tmp/ce-chrome-profile29', { recursive: true });
// O sandbox só enxerga o próprio perfil: build copiado p/ dentro dele.
copyFileSync(join(root, 'index.html'), '/tmp/ce-chrome-profile29/index.html');
const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-pipe',
  '--user-data-dir=/tmp/ce-chrome-profile29', 'about:blank'],
  { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
let pipeBuffer = '';
chrome.stdio[4].setEncoding('utf8');
chrome.stdio[4].on('data', (chunk) => {
  pipeBuffer += chunk;
  let idx;
  while ((idx = pipeBuffer.indexOf('\0')) >= 0) {
    const raw = pipeBuffer.slice(0, idx);
    pipeBuffer = pipeBuffer.slice(idx + 1);
    if (!raw) continue;
    const msg = JSON.parse(raw);
    if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      consoleErrors.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description
        || msg.params.exceptionDetails.text));
    }
  }
});
const ws = { send: (text) => chrome.stdio[3].write(text + '\0') };
await sleep(1200);
let sessionId = null;
const send = (method, params = {}) => new Promise((resolve) => {
  const id = nextId++;
  pending.set(id, resolve);
  ws.send(JSON.stringify(sessionId
    ? { id, method, params, sessionId } : { id, method, params }));
});
// Pipe CDP é nível-browser: anexa à página (flatten) antes dos comandos.
const targets = await send('Target.getTargets');
const pageTarget = (targets.result?.targetInfos || [])
  .find((t) => t.type === 'page');
if (!pageTarget) { console.error('sem página no Chromium'); process.exit(1); }
const attached = await send('Target.attachToTarget',
  { targetId: pageTarget.targetId, flatten: true });
sessionId = attached.result?.sessionId;
if (!sessionId) { console.error('attach CDP falhou'); process.exit(1); }
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'screenshots', name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', name);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
const session = JSON.stringify({ token: ana.token, user: ana.user, revision: 1, apiUrl: base });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('cityEmpireOnlineV1', ${JSON.stringify(session)});`
    + `localStorage.setItem('cityEmpireSaveV1', ${JSON.stringify(saveJson)});`
    + (overviewReal
      ? `const __ov = ${JSON.stringify(overviewReal)};`
        + `const __health = ${JSON.stringify(healthReal)};`
        + `const __version = ${JSON.stringify(versionReal)};`
        + `const __fetch = window.fetch.bind(window);`
        + `window.fetch = (url, opts) => { const u = String(url);`
        + ` const payload = u.includes('/api/universal28/overview') ? __ov`
        + ` : u.endsWith('/health') ? __health`
        + ` : u.includes('/api/version') ? __version : null;`
        + ` return payload ? Promise.resolve(new Response(`
        + ` JSON.stringify(payload), { status: 200,`
        + ` headers: { 'Content-Type': 'application/json' } }))`
        + ` : __fetch(url, opts); };`
      : ''),
});
// Sem ?demo: o save de demonstração semeado no localStorage é o carregado.
await send('Page.navigate', { url: 'file:///tmp/ce-chrome-profile29/index.html' });
await sleep(2800);
await evaluate("document.getElementById('title').classList.add('hidden')");
await evaluate("document.getElementById('btn-world').click()");
await sleep(900);
const tabFound = await evaluate(
  "!!document.querySelector('[data-world-tab=\"consolidacao29\"]')");
console.log('aba Consolidação presente:', tabFound);
if (tabFound) {
  await evaluate("document.querySelector('[data-world-tab=\"consolidacao29\"]').click()");
  await sleep(900);
}
console.log('consolidacao29:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 340).replace(/\\n/g, ' | ')"));
await shot('fase29-consolidacao-mobile.png');
await evaluate(`(() => { let el = document.getElementById('world-body');
  while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
  if (el) el.scrollTop = 2200; return el ? el.className : 'none'; })()`);
await sleep(600);
console.log('detalhe:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 300).replace(/\\n/g, ' | ')"));
await shot('fase29-sistemas-mobile.png');
await evaluate(`(() => { let el = document.getElementById('world-body');
  while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
  if (el) el.scrollTop = 100000; })()`);
await sleep(600);
await shot('fase29-auditorias-mobile.png');
// Autonomia no painel Online (servidor).
await evaluate("document.querySelector('#sheet-world .close-btn, #sheet-world [data-close]')?.click()");
await sleep(400);
await evaluate("document.getElementById('btn-online').click()");
await sleep(1500);
const coopTab = await evaluate(
  "!!document.querySelector('[data-online-tab=\"universal\"]')");
console.log('aba Universal (online) presente:', coopTab);
if (coopTab) {
  await evaluate("document.querySelector('[data-online-tab=\"universal\"]').click()");
  for (let i = 0; i < 20; i++) {
    const text = await evaluate(
      "document.getElementById('online-body').innerText") || '';
    if (text.includes('governança universal (servidor)') || text.includes('ainda não tem')
      || text.includes('indisponível')) break;
    await sleep(400);
  }
}
console.log('online:', await evaluate(
  "document.getElementById('online-body').innerText.slice(0, 340).replace(/\\n/g, ' | ')"));
await shot('fase29-online-mobile.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
