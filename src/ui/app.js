// City Empire — interface, entrada (toque/pinça), HUD, menus, tutorial e sons
import { BUILDINGS, BUILD_ORDER, MISSIONS, BALANCE, CATEGORIES, REGIONS, SPECIALIZATIONS,
  SPECIALIZATION_OPTIONS, ACHIEVEMENTS, CRISES, MANAGER_RARITIES, CITY_SPECIALIZATIONS,
  CITY_THEMES, DIFFICULTIES, POLICIES, CHARACTERS, NARRATIVE_EVENTS, SPACE_MISSIONS,
  TRADE_RESOURCES } from '../data/buildings.js';
import {
  createState, placeBuilding, canPlace, collectBuilding, upgradeBuilding, upgradeCost,
  demolishBuilding, moveBuilding, expandTerritory, expansionCost, computeStats,
  applyOffline, accrue, serializeState, deserializeState, claimMission, missionProgress,
  speedUpWithGems, speedUpCost, placementCost, buildingAt, getBuilding, isReady, scaled, countType,
  rotateBuilding, renameCity, isUnlocked, regionDef, buildingRegion, isRegionUnlocked, unlockRegion,
  regionAffinityMult, setSpecialization, effectiveValue, buildingProfitPerMin, buildingMaintenance,
  recruitManager, dismissManager, assignManager, upgradeManagerStar, starCost, managerBonusValue,
  rarityDef, resolveCrisis, dailyMissions, weeklyMissions, claimPeriodMission,
  achievementProgress, claimAchievement, eventProgress, claimEventStage, exchangeEventTokens,
  normalizeSettings, updateSettings, skipTutorial, advanceTutorial,
  empireSummary, foundCityCost, foundCity, switchCity, internalPrice, createTradeRoute,
  deleteTradeRoute, createScenario, startScenario, scenarioProgress, setDifficulty,
  setPolicy, setCityTheme, setCitySpecialization, resolveNarrative, startSpaceMission,
  claimSpaceMission, generateTerrain,
} from '../core/sim.js';
import {
  INTEL_PROFILES, AUTOMATION_RULES, INTEL_EVENTS, analyzeCity, scorePlacement,
  dismissRecommendation, acceptRecommendation, setIntelProfile, updateAutomation,
  runAutomation, undoAutomation, simulatePolicies, takeLoan, repayLoan,
  competitorRanking, acceptCompetitorOffer, declineCompetitorOffer,
  proposeAgreement, resolveIntelEvent, intelTransparency,
} from '../core/intel.js';
import {
  WORLD_ERAS, WORLD_MODES, WORLD_BLOCS, WORLD_PRODUCTS, CULTURE_AREAS, CULTURE_FOCI,
  SCIENCE_AREAS, RESEARCH_PROJECTS, SOCIAL_POLICIES, ENV_STANCES, MEGAPROJECTS,
  SPACE_STAGES, HISTORY_KINDS, CIV_VALUE_OPTIONS, CIV_POLITICAL, CIV_ECON_SPEC,
  CIV_TRADITIONS, CIV_ARCHITECTURES, CIV_LANGUAGES,
  worldPanel, worldHistory, worldTradeQuote, advanceEra, setCivilizationIdentity,
  setCultureFocus, investCulture, startResearch, setSocialPolicy, setEnvStance,
  investEnvironment, setWorldMode, setWorldVisualTheme, openEmbassy, negotiateTreaty,
  proposeAlliance, setSanctions, setCulturalExchange, resolveTerritorialDispute,
  joinInternationalOrg, proposeOrgResolution, joinEconomicBloc, tradeWorld,
  seekForeignInvestment, startMegaprojectStage, startSpaceStage,
} from '../core/world.js';
import {
  SPACE_DESTINATIONS, SPACE_FACILITIES, SPACE_PRIORITIES, SPACE_SATELLITES,
  SPACE_TECHS, SPACE_MISSION_KINDS, COLONY_SPECS, SPACE_GOVERNANCE,
  SPACE_ROUTE_KINDS, SPACE_COMPANIES, spacePanel, missionQuote,
  foundSpaceAgency, setSpaceAgency, upgradeSpaceFacility, startSpaceTech,
  launchSatellite, startSpaceMission13, foundColony, upgradeColony,
  setColonyPolicy, createSpaceRoute, updateSpaceRoute, deleteSpaceRoute,
  setSpaceGovernance, setSpaceDelegation, signSpaceContract, spaceTrade,
  resolveSpaceEvent,
} from '../core/space.js';
import { drawScene, isoToWorld, worldToTile, TILE_W, TILE_H } from './render.js';
import {
  CIV_CLASSES, COSMOS_RESOURCES, COSMOS_RECIPES, MEGASTRUCTURES, TERRAFORM_TYPES,
  ENERGY_SOURCES, COSMOS_DISCOVERIES, COSMOS_GOV_MODELS, COSMOS_AUTOMATION_DOMAINS,
  cosmosPanel, convertCosmosResource, sellCosmosResource, startMegaproject,
  fundMegaprojectStage, setMegaprojectStatus, reorderMegaproject, buildEnergySource,
  startTerraform, setTerraformStatus, exploreStarSystem, foundDistantColony,
  createInterstellarRoute, setCosmosAutomation, setCosmosGovernance,
  startCosmosDiscovery, proposeCosmosAgreement, endCosmosAgreement, resolveCosmosEvent,
} from '../core/cosmos.js';
import { formatWorldMirrorAge, worldMirrorAge, makeIdempotencyKey } from '../core/online.js';
import {
  civilizationsPanel, proposeToCivilization, createJointProjectLocal,
  contributeJointLocal, cancelJointLocal,
} from '../core/civilizations.js';
import {
  ecosystemsPanel, startEcoProject, cancelEcoProject, createProtectedArea,
  removeProtectedArea, resolveEcoEvent, studyPlanetEcosystem,
} from '../core/ecosystems.js';
import {
  humanPanel, investHumanArea, startHumanProgram, cancelHumanProgram,
  setBeliefStance, celebrateFestival, addTourismRoute, removeTourismRoute,
  callConsultation, decideConsultation, respondDemand,
} from '../core/human.js';
import {
  futurePanel, startFutureResearch, cancelFutureResearch,
  deployFutureSystem, investFutureWorkforce, setFutureVisualMode,
  setFutureAiControls, acceptFutureRecommendation,
  dismissFutureRecommendation, runFutureAutomation, advanceFutureEra,
} from '../core/future.js';
import {
  universePanel, universeTimeline, setUniverseSettings,
  fundUniverseRecovery, joinUniverseOrg, leaveUniverseOrg,
  contributeUniverseProgram, voteUniverseResolution,
} from '../core/universe.js';
import {
  expansionPanel, startExpedition20, chartRegion20, markRegion20,
  foundExpansionColony, buildExpansionHub, createExpansionRoute,
  markExpansionRoute, setCartographySharing20, shareCartography20,
  claimOpportunity20,
} from '../core/expansion.js';
import {
  postPanel, buildPostInstitution, cultureActionPost, investPost,
  cancelPostInvestment, createPostRegion, updatePostRegion,
  setPostPlanetaryAi, acceptPostRecommendation,
  dismissPostRecommendation, respondPostChallenge,
} from '../core/postplanetary.js';
import {
  mega22Panel, planMega22, contributeMega22, fundMega22Stage,
  setMega22ProjectStatus, setMega22Admin, createMega22Link,
} from '../core/megastructures.js';
import {
  phen23Panel, phen23Knowledge, buildPhen23Center,
  upgradePhen23Center, setPhen23CenterSpec, startPhen23Mission,
  setPhen23MissionStatus, startPhen23Research,
  fundPhen23ResearchStage, setPhen23ResearchStatus,
  claimPhen23Discovery, sellPhen23Material, processPhen23Material,
  planPhen23Joint, contributePhen23Joint, fundPhen23JointStage,
  setPhen23JointStatus, respondPhen23Event,
} from '../core/phenomena.js';
import {
  gov24Panel, joinGov24Org, leaveGov24Org, foundGov24Org,
  setGov24DuesConsent, contributeGov24Fund, investGov24Fund,
  proposeGov24, voteGov24, closeGov24Proposal, createGov24Project,
  contributeGov24Project, fundGov24ProjectFromFund,
  cancelGov24Project, proposeGov24Treaty, respondGov24Treaty,
  endGov24Treaty, applyGov24Sanction, liftGov24Sanction,
  openGov24Dispute, resolveGov24Dispute, appealGov24Flag,
} from '../core/governance.js';
import {
  reg25Panel, administerRegion25, configureRegion25,
  assignStructure25, upgradeStructure25, createHabitatNetwork25,
  upgradeHabitatNetwork25, planNetworkProject25, contributeNetwork25,
  fundNetworkStage25, setNetworkProjectStatus25, prioritizeProject25,
  moveRegionalStock25, createTradeContract25, setTradeContract25,
  actConsolidatedProject25,
} from '../core/regions25.js';
import {
  deep26Panel, setDeepSpeed26, simulateDeepPeriod26,
  adaptStarRegion26,
} from '../core/deeptime26.js';
import {
  autonomy27Panel, setAutonomyControl27, setCivPersonality27,
} from '../core/autonomy27.js';
import {
  uni28Panel, uni28MarketTrade, uni28SetPolicy, uni28SetBudgetShare,
  uni28ContributeBudget, uni28ProposeAgreement, uni28EndAgreement,
  uni28SetTariff, uni28Sanction, uni28LiftSanction, uni28Lend,
  uni28CulturalExchange, uni28RespondCrisis,
} from '../core/universal28.js';
import {
  con29Panel, con29SetLevel, con29RunAudit, con29Profile,
} from '../core/consolidation29.js';
import { LANGUAGES, setLanguage, getLanguage, t, buildingName, buildingDesc, missionText, categoryName } from '../data/i18n.js';
import {
  ensureOnboarding, isGroupVisible, isWorldTabVisible, visibleWorldTabs, WORLD_TAB_GROUP,
  refreshUnlocks, markAnnounced, nextLockedGroup, setShowAllPanels, panelGroup,
  onboardingMetricsSummary, setOnboardingMetricsEnabled, clearOnboardingMetrics,
} from '../core/onboarding.js';

const SAVE_KEY = 'cityEmpireSaveV1';
const SAVE_BACKUP_KEY = 'cityEmpireSaveV1Backup'; // Fase 29: slot rotativo anti-corrupção
const $ = (id) => document.getElementById(id);
const canvas = $('game');
const ctx = canvas.getContext('2d');

let state;
let camera = { x: 0, y: 0, zoom: 1 };
let selectedId = null;
let placing = null;      // { type, x, y, valid } ou { moveId, type, x, y, valid }
let pendingOffline = null;
let recoveredSave = false;
let audioCtx = null;

function fmt(n) { return Math.floor(n).toLocaleString(getLanguage()); }
function settings() { return normalizeSettings(state && state.settings, state && state.soundOn); }
function isDemo() { const q = new URLSearchParams(location.search); return q.has('demo') && q.has('dev'); }
function vibrate(pattern) {
  try { if (settings().vibration && navigator.vibrate) navigator.vibrate(pattern || 18); } catch (e) { /* opcional */ }
}
function applySettings() {
  if (!state) return;
  state.settings = settings();
  setLanguage(state.settings.language);
  document.documentElement.lang = state.settings.language;
  const app = document.getElementById('app');
  if (app) {
    app.style.setProperty('--ui-scale', state.settings.uiScale);
    app.classList.toggle('high-contrast', !!state.settings.contrast);
  }
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  const tt = $('tutorial-title'); if (tt) tt.textContent = t('tutorialWelcome');
  refreshTitle();
  if (state.settings.music) startMusic(); else stopMusic();
}

// ---------- Sons (WebAudio, opcionais) ----------
function beep(freq, dur, delay) {
  if (!settings().sfx) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    const t = audioCtx.currentTime + (delay || 0);
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine'; osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(gain); gain.connect(audioCtx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch (e) { /* som é opcional */ }
}
let musicTimer = null; let musicStep = 0;
function startMusic() {
  if (musicTimer || !settings().music) return;
  const notes = [262, 330, 392, 330, 294, 370, 440, 370];
  const playNote = () => {
    if (!settings().music) { stopMusic(); return; }
    try {
      audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (audioCtx.state === 'suspended') return; // aguarda gesto do jogador
      const osc = audioCtx.createOscillator(); const gain = audioCtx.createGain();
      osc.type = 'triangle'; osc.frequency.value = notes[musicStep++ % notes.length];
      gain.gain.setValueAtTime(0.035, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.55);
      osc.connect(gain); gain.connect(audioCtx.destination);
      osc.start(); osc.stop(audioCtx.currentTime + 0.6);
    } catch (e) { /* música opcional */ }
  };
  musicTimer = setInterval(playNote, 620);
}
function stopMusic() { if (musicTimer) { clearInterval(musicTimer); musicTimer = null; } }
const sfx = {
  coin: () => { beep(988, 0.12); beep(1319, 0.18, 0.08); },
  build: () => { beep(523, 0.12); beep(659, 0.12, 0.1); beep(784, 0.2, 0.2); },
  error: () => beep(196, 0.2),
  pop: () => beep(740, 0.07),
};

// ---------- Persistência ----------
function save() {
  if (isDemo()) return; // demo de captura (?demo=1&dev=1) nunca grava no save do jogador
  try {
    // Fase 29: o save anterior válido vira backup antes de sobrescrever;
    // se o principal corromper, load() recupera do backup em vez de
    // começar do zero e sobrescrever o progresso.
    const prev = localStorage.getItem(SAVE_KEY);
    if (prev) {
      try { JSON.parse(prev); localStorage.setItem(SAVE_BACKUP_KEY, prev); }
      catch (e) { /* anterior já corrompido: preserva o backup antigo */ }
    }
    localStorage.setItem(SAVE_KEY, serializeState(state, Date.now()));
  } catch (e) { /* sem espaço */ }
}
function load() {
  const now = Date.now();
  const params = new URLSearchParams(location.search);
  if (params.has('demo') && params.has('dev')) { state = demoState(now); return; }
  let raw = null;
  try { raw = localStorage.getItem(SAVE_KEY); } catch (e) { /* ignore */ }
  let loaded = deserializeState(raw, now);
  if (loaded.recovered) {
    // Fase 29: principal corrompido → tenta o backup rotativo.
    let backupRaw = null;
    try { backupRaw = localStorage.getItem(SAVE_BACKUP_KEY); } catch (e) { /* ignore */ }
    const fromBackup = deserializeState(backupRaw, now);
    if (!fromBackup.recovered && !fromBackup.fresh) loaded = fromBackup;
  }
  state = loaded.state;
  recoveredSave = loaded.recovered;
  if (!loaded.fresh && !loaded.recovered) {
    const off = applyOffline(state, now);
    if (off.elapsedMs > 5 * 60000 && off.coins > 0) pendingOffline = off;
  }
  state.lastTick = now;
}

// Cidade de demonstração apenas para captura/verificação visual (?demo=1), não é o save do jogador.
function demoState(now) {
  const s = createState(now);
  s.territory = 2; s.gridSize = 16;
  s.regionsUnlocked = ['centro', 'residencial', 'comercial', 'industrial'];
  s.coins = 999999; // demo: saldo p/ montar a cidade de captura (resetado abaixo)
  const put = (type, x, y, level, stored, rotation) => {
    const r = placeBuilding(s, type, x, y, now - 3600000, rotation || 0, { ignoreUnlock: true, ignoreRegion: true });
    if (r.ok) { r.building.readyAt = now - 1000; r.building.level = level || 1; r.building.stored = stored || 0; }
    return r.building;
  };
  put('prefeitura', 3, 3, 3, 40);
  put('residencia', 1, 2, 3, 12, 1); put('residencia', 2, 1, 2, 20, 2);
  put('casa_geminada', 10, 2, 2, 15); put('predio_residencial', 12, 4, 2, 30);
  put('mercado', 5, 5, 4, 85, 1); put('padaria', 2, 10, 2, 40); put('loja_roupas', 5, 11, 1, 25);
  put('oficina', 1, 5, 2, 60); put('fazenda', 10, 10, 2, 20); put('fabrica_alimentos', 12, 12, 2, 90);
  put('deposito', 10, 13, 1, 10);
  put('parque', 6, 3, 2, 0, 1); put('escola', 2, 6, 2, 15); put('posto', 6, 6, 1, 0);
  put('delegacia', 0, 6, 1, 0); put('usina', 13, 9, 2, 30); put('torre_agua', 6, 1, 1, 0);
  put('monumento_fundadores', 0, 0, 1, 20);
  const obra = put('residencia', 0, 3, 1, 0);
  if (obra) { obra.placedAt = now - 2000; obra.readyAt = now + 25000; }
  s.coins = 12450; s.gems = 96; s.eventTokens = 35; s.tutorialDone = true;
  s.tutorial = { step: 99, done: true, skipped: false, introSeen: true };
  setShowAllPanels(s, true); // demo de captura: todos os painéis visíveis
  s.lastTick = now; s.lastSeen = now; s.maxSeen = now;
  s.stock = { raw: 180, goods: 240 };
  s.population = computeStats(s, now).populationTarget;
  // gestores de demonstração (só p/ captura; demo nunca grava no save)
  let seed = 0.42;
  const rng = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
  recruitManager(s, now, rng); recruitManager(s, now, rng); recruitManager(s, now, rng);
  if (s.managers[0]) assignManager(s, s.managers[0].uid, s.managers[0].skill.category ? { kind: 'category', value: s.managers[0].skill.category } : { kind: 'function', value: s.managers[0].skill.kind });
  if (s.managers[1]) { s.managers[1].fragments = 24; assignManager(s, s.managers[1].uid, { kind: 'function', value: s.managers[1].skill.kind }); }
  // Fase 5 na demo: era futurista, terreno procedural e império com
  // 2 cidades + rota de comércio (só captura; demo nunca grava save).
  s.coins = 999999;
  put('centro_ia', 14, 4, 2, 60);
  put('centro_espacial', 14, 7, 1, 30);
  put('plataforma_satelites', 11, 9, 1, 20);
  s.terrain = generateTerrain('nova-aurora-demo', 'rio');
  s.citySeed = 'nova-aurora-demo';
  s.coins = 85000; s.population = 500;
  const founded = foundCity(s, { name: 'Porto Azul', specialization: 'turistica',
    terrainFeature: 'litoral', theme: 'moderno', emblem: '⚓' }, now);
  if (founded.ok) {
    const put2 = (type, x, y, level) => {
      const r = placeBuilding(s, type, x, y, now - 3600000, 0, { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) { r.building.readyAt = now - 1000; r.building.level = level || 1; }
    };
    put2('prefeitura', 3, 3, 2); put2('residencia', 1, 1, 2); put2('mercado', 5, 5, 2);
    put2('hotel', 6, 2, 1); put2('parque', 2, 5, 1);
    s.population = 90; s.stock = { raw: 60, goods: 40 };
    const cities = empireSummary(s, now).cities;
    const capital = cities.find((c) => c.name !== 'Porto Azul');
    const porto = cities.find((c) => c.name === 'Porto Azul');
    createTradeRoute(s, { fromCityId: capital.id, toCityId: porto.id, resource: 'goods', perMin: 5 }, now);
    switchCity(s, capital.id, now);
  }
  // Fase 9 na demo: civilização na Era da Exploração Espacial (inferida dos
  // prédios futuristas), com ciência/cultura/diplomacia reais p/ captura.
  s.coins = 250000;
  s.world.eraIndex = 6; // demo: Era da Exploração Espacial (prédios futuristas da captura)
  setCivilizationIdentity(s, { name: 'Império de Nova Aurora',
    values: ['inovacao', 'conhecimento'], political: 'republica',
    econSpec: 'tecnologica', tradition: 'bibliotecas', architecture: 'futurista',
    language: 'aurorano', currencyName: 'Aurora' }, now);
  s.world.science.points = 900;
  s.world.science.done = ['engenharia_1', 'medicina_1', 'computacao_1', 'robotica_1',
    'ia_1', 'energia_1', 'materiais_1', 'espaco_1'];
  setCultureFocus(s, ['universitaria', 'festivais'], now);
  investCulture(s, 'artes', 4000, now);
  investCulture(s, 'educacao', 4000, now);
  openEmbassy(s, 'nova_tecnica', now);
  s.world.diplomacy.nova_tecnica.relation = 55;
  negotiateTreaty(s, 'nova_tecnica', 'cientifico', 0, now);
  openEmbassy(s, 'porto_claro', now);
  s.world.diplomacy.porto_claro.relation = 40;
  negotiateTreaty(s, 'porto_claro', 'comercial', 0, now);
  s.world.stocks = { tech: 120, alimentos: 300, espacial: 6 };
  s.stock = { raw: 220, goods: 320 };
  s.coins = 12450;
  return s;
}

// ---------- Câmera ----------
function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  const q = state ? settings().quality : 'alta';
  const dpr = Math.min(window.devicePixelRatio || 1, q === 'baixa' ? 1 : q === 'media' ? 1.5 : 2);
  canvas.width = rect.width * dpr;
  canvas.height = rect.height * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  canvas._w = rect.width; canvas._h = rect.height;
}
function centerCamera() {
  const g = state.gridSize;
  const c = isoToWorld(g / 2, g / 2);
  camera.zoom = Math.max(0.5, Math.min(1.15, ((canvas._w || 390) / (g * TILE_W)) * 1.3));
  camera.x = (canvas._w || 390) / 2 - c.x * camera.zoom;
  camera.y = (canvas._h || 700) * 0.46 - c.y * camera.zoom;
  clampCamera();
}
// Limites da câmera: o mapa nunca sai totalmente da tela ao arrastar/zoom.
function clampCamera() {
  const g = state.gridSize;
  const w = canvas._w || 390, h = canvas._h || 700;
  const minX = isoToWorld(0, g).x, maxX = isoToWorld(g, 0).x;
  const minY = isoToWorld(0, 0).y - 170, maxY = isoToWorld(g, g).y;
  const margin = 90;
  const clampAxis = (value, worldMin, worldMax, screen) => {
    const lo = screen - margin - worldMax * camera.zoom;
    const hi = margin - worldMin * camera.zoom;
    if (lo > hi) return (lo + hi) / 2; // mapa menor que a tela: centraliza o eixo
    return Math.max(lo, Math.min(hi, value));
  };
  camera.x = clampAxis(camera.x, minX, maxX, w);
  camera.y = clampAxis(camera.y, minY, maxY, h);
}
function screenToTile(sx, sy) {
  const wx = (sx - camera.x) / camera.zoom;
  const wy = (sy - camera.y) / camera.zoom;
  return worldToTile(wx, wy);
}

// ---------- HUD / tutorial ----------
function updateHUD() {
  const now = Date.now();
  const st = computeStats(state, now);
  $('hud-coins').textContent = fmt(state.coins);
  $('hud-gems').textContent = fmt(state.gems);
  $('hud-pop').textContent = `${fmt(st.population)}/${fmt(st.housing)}`;
  $('hud-level').textContent = st.cityLevel;
  $('hud-city-name').textContent = state.cityName || BALANCE.defaultCityName;
  $('hud-satisfaction').textContent = st.satisfaction + '%';
  $('hud-rate').textContent = `${fmt(st.totalRate * st.productivity)}/min`;
  $('btn-sound').textContent = settings().sfx ? '🔊' : '🔇';
  const claimable = MISSIONS.filter((m) => { const p = missionProgress(state, m, now); return p.done && !p.claimed; }).length
    + dailyMissions(state, now).filter((m) => m.done && !m.claimed).length
    + weeklyMissions(state, now).filter((m) => m.done && !m.claimed).length
    + ACHIEVEMENTS.filter((a) => { const p = achievementProgress(state, a, now); return p.done && !p.claimed; }).length
    + eventProgress(state, now).stages.filter((m) => m.done && !m.claimed).length;
  const badge = $('mission-badge');
  badge.textContent = claimable;
  badge.style.display = claimable ? 'inline-block' : 'none';
  updateTutorial(st);
  checkUnlockAnnouncements(st);
}

function tutorialText() {
  if (state.tutorialDone || (state.tutorial && state.tutorial.done)) return null;
  if (countType(state, 'prefeitura') === 0) return t('tutCityHall');
  if (countType(state, 'residencia') === 0) return t('tutHouse');
  if (countType(state, 'mercado') === 0) return t('tutMarket');
  if (state.stats.collected === 0) return t('tutCollect');
  if ((state.stats.upgraded || 0) === 0) return t('tutUpgrade');
  advanceTutorial(state, 5);
  return t('tutDone');
}
function updateTutorial() {
  const el = $('tutorial');
  if (placing) { el.className = ''; return; }
  const text = tutorialText();
  if (!text) { el.className = ''; return; }
  $('tutorial-text').innerHTML = text;
  el.className = 'show';
}

// ---------- Revelação progressiva (1.25) ----------
// Jogador novo vê cidade/construção/missões/tutorial; painéis avançados
// aparecem por marcos reais, com aviso amigável. Veterano/mostrar-tudo
// mantém tudo visível (ver src/core/onboarding.js).
function groupLabel(groupId) { return t(`group_${groupId}`); }
function unlockReqText(groupId) {
  const group = panelGroup(groupId);
  if (!group) return '';
  return t('unlockReqLevel', { level: group.req.cityLevel, population: fmt(group.req.population) });
}
function lockedPanelHtml(groupId) {
  return `<div class="manager-card"><div class="head"><div>
    <div class="name">${t('lockedPanelTitle')}</div>
    <div class="desc">${t('lockedPanelBody', { req: unlockReqText(groupId) })}</div>
    </div></div></div>`;
}
function applyPanelVisibility(st) {
  if (!state) return;
  const stats = st || computeStats(state, Date.now());
  const show = (id, groupId) => {
    const el = $(id);
    if (el) el.style.display = isGroupVisible(state, groupId, stats) ? '' : 'none';
  };
  show('btn-intel', 'assistente'); show('city-intel', 'assistente');
  show('btn-world', 'mundo'); show('city-world', 'mundo');
  show('btn-online', 'online'); show('city-online', 'online');
  show('city-empire', 'imperio');
}
let unlockAnnounceQueue = [];
function checkUnlockAnnouncements(st) {
  const newly = refreshUnlocks(state, st, Date.now());
  for (const id of newly) if (!unlockAnnounceQueue.includes(id)) unlockAnnounceQueue.push(id);
  applyPanelVisibility(st);
  // Um aviso por vez, só dentro do jogo (não atrás da tela inicial).
  if (!unlockAnnounceQueue.length) return;
  if (!$('title').classList.contains('hidden')) return;
  const id = unlockAnnounceQueue.shift();
  markAnnounced(state, id);
  sfx.build();
  toast(t('unlockToast', { panel: groupLabel(id) }), 5200);
  save();
}

// ---------- Toast ----------
let toastTimer = null;
function toast(msg, durationMs) {
  const el = $('toast');
  el.textContent = msg;
  el.className = 'show';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.className = ''; }, durationMs || 2600);
}

// ---------- Folhas e modais ----------
function openSheet(id) { closeSheets(); $(id).classList.add('open'); }
function closeSheets() { document.querySelectorAll('.sheet').forEach((s) => s.classList.remove('open')); }
function openModal(id) { $(id).classList.add('open'); }
function closeModal(id) { $(id).classList.remove('open'); }

let buildCategory = 'Todas';
function renderBuildMenu() {
  const now = Date.now();
  const tabs = $('build-tabs');
  tabs.innerHTML = '';
  for (const cat of [{ id: 'Todas', emoji: '🏙️' }, ...CATEGORIES]) {
    const btn = document.createElement('button');
    btn.className = 'tab' + (buildCategory === cat.id ? ' active' : '');
    btn.textContent = `${cat.emoji} ${cat.id === 'Todas' ? t('all') : categoryName(cat.id)}`;
    btn.onclick = () => { buildCategory = cat.id; sfx.pop(); renderBuildMenu(); };
    tabs.appendChild(btn);
  }
  const query = ($('build-search').value || '').trim().toLowerCase();
  const grid = $('build-grid');
  grid.innerHTML = '';
  const level = computeStats(state, now).cityLevel;
  for (const type of BUILD_ORDER) {
    const def = BUILDINGS[type];
    if (buildCategory !== 'Todas' && def.category !== buildCategory) continue;
    if (query && !`${def.name} ${buildingName(def)} ${def.category} ${categoryName(def.category)} ${def.desc} ${buildingDesc(def)}`.toLowerCase().includes(query)) continue;
    const cost = placementCost(state, type);
    const uniqueTaken = def.unique && countType(state, type) > 0;
    const locked = !isUnlocked(state, type, now);
    const btn = document.createElement('button');
    btn.className = 'build-card' + (locked ? ' locked' : '');
    btn.dataset.type = type;
    btn.disabled = uniqueTaken || locked || state.coins < cost;
    const meta = [];
    if (def.rate) meta.push(`🪙 ${def.rate}/min`);
    if (def.housing) meta.push(`👥 ${def.housing}`);
    if (def.jobs) meta.push(`💼 ${def.jobs}`);
    if (def.energy) meta.push(`⚡ +${def.energy}`);
    if (def.water) meta.push(`💧 +${def.water}`);
    if (def.rawRate) meta.push(`🌾 ${def.rawRate} matéria/min`);
    if (def.processRate) meta.push(`🏭 processa ${def.processRate}/min`);
    if (def.storageCap) meta.push(`📦 estoque ${def.storageCap}`);
    if (def.logisticsCap) meta.push(`🚚 logística ${def.logisticsCap}/min`);
    if (def.serviceCap) meta.push(`🛡️ cobertura ${def.serviceCap}`);
    if (def.satisfaction) meta.push(`😊 ${def.satisfaction > 0 ? '+' : ''}${def.satisfaction}`);
    if (def.pollution) meta.push(`🏭 poluição ${def.pollution}`);
    if (def.green) meta.push(`🌿 verde ${def.green}`);
    btn.innerHTML = `<div class="emoji">${def.emoji}</div>
      <div class="name">${buildingName(def)}</div>
      <div class="desc">${buildingDesc(def)}</div>
      <div class="meta">${meta.join(' · ') || '—'} · ⏱️ ${def.buildSec}s · ${def.size}×${def.size}</div>
      ${locked ? `<div class="lock">${t('lockedAt', { level: def.unlockLevel, current: level })}</div>` : ''}
      <div class="cost ${cost === 0 ? 'free' : ''}">${uniqueTaken ? t('alreadyBuilt') : cost === 0 ? t('free') : '🪙 ' + fmt(cost)}</div>`;
    btn.onclick = () => { sfx.pop(); startPlacing(type); };
    grid.appendChild(btn);
  }
  if (!grid.children.length) grid.innerHTML = `<p class="empty-note">${t('noBuildingFound')}</p>`;
}
$('build-search').addEventListener('input', renderBuildMenu);

function missionRow(title, desc, current, target, rewardText, canClaim, claimed, onClaim) {
  const div = document.createElement('div');
  div.className = 'mission' + (claimed ? ' claimed' : '');
  const pct = Math.min(100, Math.round((current / target) * 100));
  div.innerHTML = `<div class="info">
      <div class="title">${title}</div>
      <div class="desc">${desc} (${fmt(Math.min(current, target))}/${fmt(target)})</div>
      <div class="bar"><i style="width:${pct}%"></i></div>
    </div>`;
  const btn = document.createElement('button');
  btn.textContent = claimed ? t('claimed') : rewardText;
  btn.className = canClaim ? 'ready' : '';
  btn.disabled = !canClaim;
  btn.onclick = onClaim;
  div.appendChild(btn);
  return div;
}
function renderMissions() {
  const now = Date.now();
  const list = $('mission-list');
  list.innerHTML = '';
  const section = (title) => {
    const h = document.createElement('div');
    h.className = 'section-title'; h.textContent = title;
    list.appendChild(h);
  };
  const reward = (c, g) => `🪙 ${fmt(c)}${g ? ' 💎 ' + g : ''}`;
  section(t('permanentMissions'));
  for (const m of MISSIONS) {
    const p = missionProgress(state, m, now);
    list.appendChild(missionRow(missionText(m).title, missionText(m).desc, p.current, p.target, reward(m.rewardCoins, m.rewardGems),
      p.done && !p.claimed, p.claimed, () => {
        const r = claimMission(state, m.id, Date.now());
        if (r.ok) { sfx.coin(); toast(`Recompensa: +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
      }));
  }
  for (const [kind, label, fn] of [['daily', t('dailyMissions'), dailyMissions],
                                   ['weekly', t('weeklyMissions'), weeklyMissions]]) {
    section(label);
    for (const m of fn(state, now)) {
      list.appendChild(missionRow(m.title, m.desc, m.current, m.target, reward(m.rewardCoins, m.rewardGems),
        m.done && !m.claimed, m.claimed, () => {
          const r = claimPeriodMission(state, kind, m.templateId, Date.now());
          if (r.ok) { sfx.coin(); toast(`Recompensa: +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
        }));
    }
  }
  section(t('achievements'));
  for (const a of ACHIEVEMENTS) {
    const p = achievementProgress(state, a, now);
    list.appendChild(missionRow(missionText(a).title, missionText(a).desc, p.current, p.target, reward(a.rewardCoins, a.rewardGems),
      p.done && !p.claimed, p.claimed, () => {
        const r = claimAchievement(state, a.id, Date.now());
        if (r.ok) { sfx.coin(); toast(`Conquista! +${fmt(r.rewardCoins)} moedas!`); save(); renderMissions(); updateHUD(); }
      }));
  }
  const ev = eventProgress(state, now);
  section(`${ev.event.name} — evento local`);
  const note = document.createElement('p');
  note.className = 'sub';
  note.innerHTML = `Evento <b>local</b> da estação (sem servidor; eventos online são da Fase 3).<br>` +
    `🎟️ Fichas de evento: <b>${fmt(ev.tokens)}</b>` +
    (ev.collectibles.length ? `<br>🏆 Colecionáveis: ${ev.collectibles.join(' · ')}` : '');
  list.appendChild(note);
  for (const stage of ev.stages) {
    list.appendChild(missionRow(stage.title, stage.desc, stage.current, stage.target,
      `🎟️ ${stage.tokens} fichas`, stage.done && !stage.claimed, stage.claimed, () => {
        const r = claimEventStage(state, stage.id, Date.now());
        if (r.ok) {
          sfx.coin();
          toast(r.collectible ? `Colecionável ganho: ${r.collectible}!` : `+${r.tokens} fichas de evento!`);
          save(); renderMissions(); updateHUD();
        }
      }));
  }
  const exchange = document.createElement('button');
  exchange.className = 'act-btn primary';
  exchange.style.width = '100%';
  exchange.textContent = `🎟️ Trocar fichas por moedas (10 fichas = 🪙 150)`;
  exchange.disabled = ev.tokens < 10;
  exchange.onclick = () => {
    const r = exchangeEventTokens(state, Date.now());
    if (r.ok) { sfx.coin(); toast(`+${fmt(r.coins)} moedas pelas fichas!`); save(); renderMissions(); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  list.appendChild(exchange);
}

function renderCityPanel() {
  const now = Date.now();
  const st = computeStats(state, now);
  $('city-name-input').value = state.cityName || BALANCE.defaultCityName;
  $('city-stats').innerHTML =
    `👥 População: <b>${fmt(st.population)}</b> de <b>${fmt(st.housing)}</b> vagas (alvo ${fmt(st.populationTarget)})<br>` +
    `😊 Satisfação: <b>${st.satisfaction}%</b> · 💼 Empregos: <b>${fmt(st.jobs)}</b><br>` +
    `🪙 Produção: <b>${fmt(st.totalRate * st.productivity)}/min</b> · 💰 Líquido: <b>${st.finance.net >= 0 ? '+' : '−'}${fmt(Math.abs(st.finance.net))}/min</b><br>` +
    `⚡ Energia: <b>${fmt(st.energyUse)}/${fmt(st.energy)}</b>${st.energyDeficit ? ' ⚠️ déficit!' : ''} · 💧 Água: <b>${fmt(st.waterUse)}/${fmt(st.water)}</b>${st.waterDeficit ? ' ⚠️ déficit!' : ''}<br>` +
    `🌿 Meio ambiente: <b>${st.environmentQuality}%</b> · 📦 Estoque: <b>${fmt(st.stock.goods)} produtos / ${fmt(st.stock.raw)} matéria-prima</b><br>` +
    `🏙️ Nível da cidade: <b>${st.cityLevel}</b> · 🗺️ Território: <b>${state.gridSize}×${state.gridSize}</b> · Edifícios: <b>${state.buildings.length}</b>`;
}

function renderUpgrades() {
  const now = Date.now();
  const list = $('upgrade-list');
  list.innerHTML = '';
  const candidates = state.buildings
    .filter((b) => b.level < BALANCE.maxLevel)
    .sort((a, b) => upgradeCost(a) - upgradeCost(b));
  if (!candidates.length) {
    list.innerHTML = '<p class="empty-note">Nenhum edifício para melhorar ainda.<br>Construa algo primeiro! 🏗️</p>';
    return;
  }
  for (const b of candidates) {
    const def = BUILDINGS[b.type];
    const constructing = !isReady(b, now);
    const cost = upgradeCost(b);
    const div = document.createElement('div');
    div.className = 'upgrade-row';
    const gain = def.rate ? `🪙 ${scaled(b, 'rate')} → ${Math.round(def.rate * Math.pow(BALANCE.levelScale, b.level))}/min`
      : def.housing ? `👥 ${scaled(b, 'housing')} → ${Math.round(def.housing * Math.pow(BALANCE.levelScale, b.level))} moradores`
      : def.category;
    div.innerHTML = `<div class="emoji">${def.emoji}</div>
      <div class="info"><div class="name">${def.name} · Nível ${b.level} → ${b.level + 1}</div>
      <div class="desc">${constructing ? '🔨 Em obra…' : gain}</div></div>`;
    const btn = document.createElement('button');
    btn.textContent = `⬆️ 🪙 ${fmt(cost)}`;
    btn.disabled = constructing || state.coins < cost;
    btn.onclick = () => {
      const r = upgradeBuilding(state, b.id, Date.now());
      if (r.ok) { sfx.build(); toast(`${def.name} melhorando para o nível ${r.newLevel}!`); save(); renderUpgrades(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    div.appendChild(btn);
    list.appendChild(div);
  }
}

function renderLedger() {
  const list = $('ledger-list');
  list.innerHTML = '';
  const entries = [...(state.ledger || [])].reverse();
  if (!entries.length) {
    list.innerHTML = '<p class="empty-note">Nenhuma movimentação ainda.<br>Construa ou colete moedas para começar. 🪙</p>';
    return;
  }
  for (const e of entries) {
    const div = document.createElement('div');
    div.className = 'ledger-row';
    const when = e.t ? new Date(e.t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
    const parts = [];
    if (e.coins) parts.push(`${e.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(e.coins))}`);
    if (e.gems) parts.push(`${e.gems > 0 ? '+' : '−'}💎 ${fmt(Math.abs(e.gems))}`);
    const main = e.coins || e.gems;
    div.innerHTML = `<div class="info"><div class="desc">${e.desc}</div><div class="when">${when}</div></div>
      <div class="amount ${main > 0 ? 'pos' : main < 0 ? 'neg' : ''}">${parts.join('<br>') || 'grátis'}</div>`;
    list.appendChild(div);
  }
}

function renderBuildingPanel(b) {
  const now = Date.now();
  const def = BUILDINGS[b.type];
  const constructing = !isReady(b, now);
  $('panel-title').textContent = `${def.emoji} ${buildingName(def)} · ${t('level')} ${b.level}`;
  const region = regionDef(buildingRegion(b));
  const affinity = regionAffinityMult(state, b) > 1;
  const rows = [`🏷️ ${categoryName(def.category)} · 🧭 Frente: ${['Sul', 'Sudoeste', 'Sudeste', 'Norte'][b.rotation || 0]}`,
    `🗺️ Região: ${region.emoji} ${region.name}${affinity ? ' ✨ afinidade +25%' : ''}`];
  if (constructing) rows.push(b.pendingLevel ? `🔨 Estado: melhorando para o nível ${b.pendingLevel}… ${Math.ceil((b.readyAt - now) / 1000)}s` : `🔨 Estado: em construção… ${Math.ceil((b.readyAt - now) / 1000)}s`);
  else rows.push('✅ Estado: funcionando');
  if (def.rate) rows.push(`🪙 Produção: ${scaled(b, 'rate')}/min · guardado: ${fmt(b.stored)}/${scaled(b, 'cap')}`);
  if (def.housing) rows.push(`👥 Moradores: até ${scaled(b, 'housing')}`);
  if (def.jobs) rows.push(`💼 Empregos: ${scaled(b, 'jobs')}`);
  if (def.energy) rows.push(`⚡ Energia gerada: ${scaled(b, 'energy')}`);
  if (def.energyUse) rows.push(`🔌 Consome energia: ${scaled(b, 'energyUse')}`);
  if (def.satisfaction) rows.push(`😊 Satisfação: ${def.satisfaction > 0 ? '+' : ''}${def.satisfaction}`);
  if (def.rawRate) rows.push(`🌾 Matéria-prima: ${scaled(b, 'rawRate')}/min`);
  if (def.processRate) rows.push(`🏭 Processa: ${scaled(b, 'processRate')} matéria-prima/min → produtos`);
  if (def.goodsUse) rows.push(`📦 Consome produtos: ${scaled(b, 'goodsUse')}/min`);
  if (def.storageCap) rows.push(`📦 Capacidade de estoque: +${fmt(effectiveValue(state, b, 'storageCap'))}`);
  if (def.logisticsCap) rows.push(`🚚 Logística: +${fmt(effectiveValue(state, b, 'logisticsCap'))} unid./min`);
  if (def.serviceType) rows.push(`🛡️ Serviço (${def.serviceType}): cobertura p/ ${fmt(effectiveValue(state, b, 'serviceCap'))} moradores`);
  if (def.pollution) rows.push(`🏭 Poluição: ${scaled(b, 'pollution')}`);
  if (def.green) rows.push(`🌿 Área verde: ${scaled(b, 'green')}`);
  const stNow = computeStats(state, now);
  const profit = buildingProfitPerMin(state, b, stNow);
  rows.push(`🧾 Manutenção: 🪙 ${buildingMaintenance(state, b).toFixed(1)}/min · Lucro estimado: <b>${profit >= 0 ? '+' : '−'}🪙 ${Math.abs(profit).toFixed(1)}/min</b>`);
  if (b.specialization) rows.push(`🎖️ Especialização: ${SPECIALIZATIONS[b.specialization].name} (${SPECIALIZATIONS[b.specialization].desc})`);
  $('panel-stats').innerHTML = rows.join('<br>');
  const specBox = $('panel-spec');
  specBox.innerHTML = '';
  if (!b.specialization && b.level >= BALANCE.specializationLevel && !constructing) {
    const title = document.createElement('p');
    title.className = 'section-title';
    title.textContent = '🎖️ Escolha a especialização deste edifício:';
    specBox.appendChild(title);
    const row = document.createElement('div');
    row.className = 'spec-row';
    for (const specId of SPECIALIZATION_OPTIONS[def.category] || []) {
      const spec = SPECIALIZATIONS[specId];
      const btn = document.createElement('button');
      btn.innerHTML = `${spec.name}<br><small>${spec.desc}</small>`;
      btn.onclick = () => {
        const r = setSpecialization(state, b.id, specId);
        if (r.ok) { sfx.coin(); toast(`Especialização: ${spec.name}!`); save(); renderBuildingPanel(b); updateHUD(); }
        else { sfx.error(); toast(r.error); }
      };
      row.appendChild(btn);
    }
    specBox.appendChild(row);
  } else if (!b.specialization) {
    specBox.innerHTML = `<p class="sub">🎖️ Especialização libera no nível ${BALANCE.specializationLevel}.</p>`;
  }
  const collectBtn = $('panel-collect');
  collectBtn.disabled = constructing || Math.floor(b.stored) <= 0;
  collectBtn.textContent = `🪙 Coletar ${fmt(b.stored)}`;
  collectBtn.onclick = () => doCollect(b.id, true);
  const upBtn = $('panel-upgrade');
  if (b.level >= BALANCE.maxLevel) { upBtn.disabled = true; upBtn.textContent = '⭐ Nível máximo'; }
  else { upBtn.disabled = constructing || state.coins < upgradeCost(b); upBtn.textContent = `⬆️ Melhorar · 🪙 ${fmt(upgradeCost(b))}`; }
  upBtn.onclick = () => {
    const r = upgradeBuilding(state, b.id, Date.now());
    if (r.ok) { sfx.build(); toast(`Melhorando para o nível ${r.newLevel}!`); save(); renderBuildingPanel(b); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  const speedBtn = $('panel-speed');
  speedBtn.style.display = constructing ? 'block' : 'none';
  speedBtn.textContent = `💎 Acelerar · ${speedUpCost(b, now)} gemas`;
  speedBtn.onclick = () => {
    const r = speedUpWithGems(state, b.id, Date.now());
    if (r.ok) { sfx.build(); toast('Pronto! ⚡'); save(); renderBuildingPanel(b); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  $('panel-move').onclick = () => { closeSheets(); startMoving(b); };
  $('panel-rotate').onclick = () => {
    const r = rotateBuilding(state, b.id);
    if (r.ok) { sfx.pop(); save(); renderBuildingPanel(b); }
    else { sfx.error(); toast(r.error); }
  };
  const demoBtn = $('panel-demolish');
  demoBtn.disabled = b.type === 'prefeitura';
  demoBtn.textContent = b.type === 'prefeitura' ? '🏛️ Não demolível' : `🧨 Demolir · +🪙 ${fmt(b.invested * BALANCE.demolishRefundRate)}`;
  demoBtn.onclick = () => {
    const r = demolishBuilding(state, b.id, Date.now());
    if (r.ok) { sfx.pop(); toast(`Demolido. Reembolso de ${fmt(r.refund)} moedas.`); selectedId = null; closeSheets(); save(); updateHUD(); }
    else { sfx.error(); toast(r.error); }
  };
  openSheet('sheet-building');
}

function doCollect(id, keepPanel) {
  const r = collectBuilding(state, id, Date.now());
  if (r.ok) {
    sfx.coin(); vibrate(24);
    toast(`+${fmt(r.amount)} moedas 🪙`);
    save(); updateHUD();
    if (keepPanel) { const b = getBuilding(state, id); if (b) renderBuildingPanel(b); }
  } else if (keepPanel) { toast(r.error); }
  return r.ok;
}

// ---------- Posicionamento / mover ----------
function startPlacing(type) {
  closeSheets();
  const g = state.gridSize;
  // começa num terreno livre perto do centro (nunca sobre outro edifício)
  let spot = { x: Math.floor(g / 2), y: Math.floor(g / 2) };
  outer: for (let r = 0; r < g; r++) {
    for (let y = 0; y < g; y++) for (let x = 0; x < g; x++) {
      if (Math.max(Math.abs(x - spot.x), Math.abs(y - spot.y)) !== r) continue;
      if (canPlace(state, type, x, y).ok) { spot = { x, y }; break outer; }
    }
  }
  placing = { type, x: spot.x, y: spot.y, valid: false, moveId: null, rotation: 0 };
  refreshGhost();
  $('place-text').textContent = `${BUILDINGS[type].emoji} Toque no terreno para posicionar: ${BUILDINGS[type].name} · 🔄 gira a frente`;
  $('place-confirm').textContent = placementCost(state, type) === 0 ? '✅ Construir grátis' : `✅ Construir · 🪙 ${fmt(placementCost(state, type))}`;
  $('placebar').className = 'show';
}
function startMoving(b) {
  placing = { type: b.type, x: b.x, y: b.y, valid: true, moveId: b.id, rotation: b.rotation || 0 };
  $('place-text').textContent = `↔️ Toque no novo local de: ${BUILDINGS[b.type].name}`;
  $('place-confirm').textContent = '✅ Mover para cá';
  $('placebar').className = 'show';
}
function refreshGhost() {
  if (!placing) return;
  placing.valid = canPlace(state, placing.type, placing.x, placing.y, placing.moveId).ok;
  $('place-confirm').disabled = !placing.valid;
  $('place-confirm').style.opacity = placing.valid ? '1' : '.45';
}
function endPlacing() { placing = null; intelHighlight = null; $('placebar').className = ''; }
$('place-cancel').onclick = () => { sfx.pop(); endPlacing(); };
$('place-rotate').onclick = () => {
  if (!placing) return;
  placing.rotation = ((placing.rotation || 0) + 1) % 4;
  refreshGhost();
  sfx.pop();
};
$('place-confirm').onclick = () => {
  if (!placing || !placing.valid) return;
  if (placing.moveId) {
    const r = moveBuilding(state, placing.moveId, placing.x, placing.y);
    if (r.ok) {
      const b = getBuilding(state, placing.moveId);
      if (b) b.rotation = placing.rotation || 0;
      sfx.build(); toast('Edifício movido!');
    } else { sfx.error(); toast(r.error); }
  } else {
    const r = placeBuilding(state, placing.type, placing.x, placing.y, Date.now(), placing.rotation || 0);
    if (r.ok) {
      sfx.build();
      toast(r.cost === 0 ? `${BUILDINGS[placing.type].name} construída grátis! 🎉` : `${BUILDINGS[placing.type].name} em construção! 🔨`);
      selectedId = r.building.id;
    } else { sfx.error(); toast(r.error); }
  }
  endPlacing(); save(); updateHUD();
};

// ---------- Entrada: arrastar, pinça, toque ----------
const pointers = new Map();
let dragStart = null;
let pinchDist = 0;
let moved = false;

canvas.addEventListener('pointerdown', (e) => {
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* ponteiro sintético/sem captura */ }
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 1) { dragStart = { x: e.clientX, y: e.clientY, camX: camera.x, camY: camera.y }; moved = false; }
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    if (pinchDist > 0) {
      const rect = canvas.getBoundingClientRect();
      zoomAt((a.x + b.x) / 2 - rect.left, (a.y + b.y) / 2 - rect.top, camera.zoom * (d / pinchDist));
    }
    pinchDist = d;
    moved = true;
  } else if (dragStart) {
    const dx = e.clientX - dragStart.x, dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 8) moved = true;
    if (moved && !placing) { camera.x = dragStart.camX + dx; camera.y = dragStart.camY + dy; clampCamera(); }
  }
});
canvas.addEventListener('pointerup', (e) => {
  pointers.delete(e.pointerId);
  if (!moved && pointers.size === 0) {
    const rect = canvas.getBoundingClientRect();
    handleTap(e.clientX - rect.left, e.clientY - rect.top);
  }
  if (pointers.size === 0) dragStart = null;
});
canvas.addEventListener('pointercancel', (e) => { pointers.delete(e.pointerId); dragStart = null; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = canvas.getBoundingClientRect();
  zoomAt(e.clientX - rect.left, e.clientY - rect.top, camera.zoom * (e.deltaY < 0 ? 1.12 : 0.89));
}, { passive: false });

function zoomAt(sx, sy, newZoom) {
  newZoom = Math.max(0.45, Math.min(2.4, newZoom));
  const wx = (sx - camera.x) / camera.zoom;
  const wy = (sy - camera.y) / camera.zoom;
  camera.zoom = newZoom;
  camera.x = sx - wx * newZoom;
  camera.y = sy - wy * newZoom;
  clampCamera();
}

function handleTap(sx, sy) {
  const tile = screenToTile(sx, sy);
  if (placing) {
    const def = BUILDINGS[placing.type];
    placing.x = Math.max(0, Math.min(state.gridSize - def.size, tile.x - Math.floor(def.size / 2)));
    placing.y = Math.max(0, Math.min(state.gridSize - def.size, tile.y - Math.floor(def.size / 2)));
    refreshGhost();
    sfx.pop();
    return;
  }
  const b = buildingAt(state, tile.x, tile.y);
  if (!b) { selectedId = null; closeSheets(); return; }
  selectedId = b.id;
  accrue(state, Date.now());
  if (isReady(b, Date.now()) && b.stored >= 5) { doCollect(b.id, false); return; }
  sfx.pop();
  renderBuildingPanel(b);
}

// ---------- Botões principais ----------
$('btn-build').onclick = () => { sfx.pop(); renderBuildMenu(); openSheet('sheet-build'); };
$('btn-missions').onclick = () => { sfx.pop(); renderMissions(); openSheet('sheet-missions'); };
$('btn-expand').onclick = () => {
  sfx.pop();
  const cost = expansionCost(state);
  if (cost === null) { toast('Território máximo (16×16) atingido. Desbloqueie as regiões em Relatórios → Regiões!'); return; }
  const next = BALANCE.territorySizes[state.territory + 1];
  $('expand-text').innerHTML = `Ampliar a cidade de <b>${state.gridSize}×${state.gridSize}</b> para <b>${next}×${next}</b> terrenos por <b>🪙 ${fmt(cost)}</b>?<br>Você tem 🪙 ${fmt(state.coins)}.`;
  $('expand-confirm').disabled = state.coins < cost;
  $('expand-confirm').style.opacity = state.coins < cost ? '.45' : '1';
  openModal('modal-expand');
};
$('expand-confirm').onclick = () => {
  const r = expandTerritory(state, Date.now());
  closeModal('modal-expand');
  if (r.ok) { sfx.build(); toast(`Território expandido para ${r.gridSize}×${r.gridSize}! 🗺️`); centerCamera(); save(); updateHUD(); }
  else { sfx.error(); toast(r.error); }
};
$('expand-cancel').onclick = () => closeModal('modal-expand');
$('btn-center').onclick = () => { sfx.pop(); centerCamera(); };
$('btn-sound').onclick = () => { updateSettings(state, { sfx: !settings().sfx }); save(); applySettings(); updateHUD(); if (settings().sfx) sfx.pop(); };
function openSettings() {
  const st = computeStats(state, Date.now());
  const cfg = settings();
  $('settings-text').innerHTML =
    `🏛️ <b>${state.cityName || BALANCE.defaultCityName}</b> · ${t('level')} ${st.cityLevel}<br>` +
    `👥 <b>${fmt(st.population)}/${fmt(st.housing)}</b> · 😊 ${st.satisfaction}%<br>` +
    t('settingsSavedNote');
  const box = $('settings-controls');
  box.innerHTML = '';
  const row = (label, control) => {
    const div = document.createElement('div'); div.className = 'setting-row';
    const span = document.createElement('span'); span.textContent = label;
    div.appendChild(span); div.appendChild(control); box.appendChild(div);
  };
  const select = (value, options, onChange) => {
    const sel = document.createElement('select');
    for (const [v, label] of options) {
      const opt = document.createElement('option'); opt.value = v; opt.textContent = label;
      if (String(v) === String(value)) opt.selected = true;
      sel.appendChild(opt);
    }
    sel.onchange = () => onChange(sel.value);
    return sel;
  };
  const toggle = (value, onChange) => {
    const btn = document.createElement('button');
    btn.className = 'toggle' + (value ? ' on' : '');
    btn.textContent = value ? t('on') : t('off');
    btn.onclick = () => onChange(!value);
    return btn;
  };
  const apply = (patch) => {
    updateSettings(state, patch); save(); applySettings(); resize(); updateHUD(); openSettings();
  };
  row(t('language'), select(cfg.language, LANGUAGES.map((l) => [l.id, `${l.flag} ${l.name}`]),
    (v) => apply({ language: v })));
  const ob = ensureOnboarding(state, Date.now());
  row(t('showAllPanels'), toggle(ob.showAll, (v) => {
    setShowAllPanels(state, v); save(); applyPanelVisibility(); openSettings();
  }));
  row(t('music'), toggle(cfg.music, (v) => apply({ music: v })));
  row(t('sfx'), toggle(cfg.sfx, (v) => apply({ sfx: v })));
  row(t('vibration'), toggle(cfg.vibration, (v) => { apply({ vibration: v }); if (v) vibrate(30); }));
  row(t('quality'), select(cfg.quality,
    [['alta', t('qualityHigh')], ['media', t('qualityMedium')], ['baixa', t('qualityLow')]],
    (v) => apply({ quality: v })));
  row(t('animations'), toggle(cfg.animations, (v) => apply({ animations: v })));
  row(t('batterySaver'), toggle(cfg.batterySaver, (v) => apply({ batterySaver: v })));
  row(t('uiScale'), select(cfg.uiScale,
    [[0.9, '90%'], [1, '100%'], [1.15, '115%'], [1.3, '130%']],
    (v) => apply({ uiScale: Number(v) })));
  row(t('contrast'), toggle(cfg.contrast, (v) => apply({ contrast: v })));
  // 1.25: revelação progressiva + métricas locais da sessão inicial.
  const metrics = onboardingMetricsSummary(state);
  row(t('metricsToggle'), toggle(metrics.enabled, (v) => {
    setOnboardingMetricsEnabled(state, v, Date.now()); save(); openSettings();
  }));
  const fmtSec = (sec) => (sec === null ? t('metricsPending')
    : sec < 60 ? `${sec}s` : sec < 3600 ? `${Math.floor(sec / 60)}min ${sec % 60}s`
      : `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}min`);
  const journey = document.createElement('div');
  journey.className = 'setting-row';
  journey.innerHTML = `<span>${t('metricsTitle')}<br><small>${t('metricsNote')}<br>`
    + `${t('metricsFirstBuilding')}: <b>${fmtSec(metrics.firstBuildingSec)}</b> · `
    + `${t('metricsFirstCollect')}: <b>${fmtSec(metrics.firstCollectSec)}</b> · `
    + `${t('metricsFirstLevel')}: <b>${fmtSec(metrics.firstLevelSec)}</b></small></span>`;
  const clearBtn = document.createElement('button');
  clearBtn.className = 'toggle'; clearBtn.textContent = t('metricsClear');
  clearBtn.onclick = () => {
    clearOnboardingMetrics(state, Date.now()); save(); toast(t('metricsCleared')); openSettings();
  };
  journey.appendChild(clearBtn);
  box.appendChild(journey);
  openModal('modal-settings');
}
$('btn-settings').onclick = () => { sfx.pop(); openSettings(); };
$('btn-title-settings').onclick = () => { sfx.pop(); openSettings(); };
$('settings-close').onclick = () => closeModal('modal-settings');
$('btn-upgrades').onclick = () => { sfx.pop(); renderUpgrades(); openSheet('sheet-upgrades'); };
$('btn-reports').onclick = () => { sfx.pop(); renderReportsHome(); };
$('city-finance').onclick = () => { sfx.pop(); renderReport('finance'); };
$('city-managers').onclick = () => { sfx.pop(); renderManagers(); };
$('city-regions').onclick = () => { sfx.pop(); renderReport('regions'); };
$('city-reports').onclick = () => { sfx.pop(); renderReportsHome(); };
$('city-empire').onclick = () => { sfx.pop(); renderEmpire(); openSheet('sheet-empire'); };
$('btn-intel').onclick = () => { sfx.pop(); openIntel('assistente'); };
$('city-intel').onclick = () => { sfx.pop(); openIntel('assistente'); };
$('btn-world').onclick = () => { sfx.pop(); openWorld('vivo'); };
$('city-world').onclick = () => { sfx.pop(); openWorld('vivo'); };
$('hud-city').onclick = () => { sfx.pop(); renderCityPanel(); openSheet('sheet-city'); };
$('city-name-save').onclick = () => {
  const r = renameCity(state, $('city-name-input').value);
  if (r.ok) { sfx.coin(); toast(`Cidade renomeada para ${r.cityName}! 🏛️`); save(); updateHUD(); renderCityPanel(); refreshTitle(); }
  else { sfx.error(); toast(r.error); }
};
$('city-expand').onclick = () => { closeSheets(); $('btn-expand').click(); };
$('city-ledger').onclick = () => { sfx.pop(); renderLedger(); openSheet('sheet-ledger'); };
$('city-upgrades').onclick = () => { sfx.pop(); renderUpgrades(); openSheet('sheet-upgrades'); };
$('city-settings').onclick = () => { closeSheets(); openSettings(); };
$('settings-reset').onclick = () => {
  if (confirm('Apagar a cidade e começar do zero? Isso não tem volta.')) {
    const keepSettings = settings();
    state = createState(Date.now());
    updateSettings(state, keepSettings);
    selectedId = null; endPlacing(); closeModal('modal-settings'); applySettings();
    save(); centerCamera(); updateHUD(); refreshTitle();
    toast('Nova cidade fundada! 🏙️');
  }
};
$('zoom-in').onclick = () => zoomAt(canvas._w / 2, canvas._h / 2, camera.zoom * 1.25);
$('zoom-out').onclick = () => zoomAt(canvas._w / 2, canvas._h / 2, camera.zoom * 0.8);
$('tutorial-close').onclick = () => { skipTutorial(state); save(); updateTutorial(); };
document.querySelectorAll('.sheet .close').forEach((btn) => { btn.onclick = () => closeSheets(); });
$('offline-ok').onclick = () => { closeModal('modal-offline'); sfx.coin(); };


// ---------- Introdução com a Marta (pulável; veterano não é forçado) ----------
let introStep = 0;
function showIntro() {
  const steps = [t('intro1'), t('intro2'), t('intro3')];
  introStep = Math.min(introStep, steps.length - 1);
  $('intro-title').textContent = t('introTitle');
  $('intro-guide').textContent = t('guideName');
  $('intro-text').textContent = steps[introStep];
  $('intro-next').textContent = introStep >= steps.length - 1 ? t('introStart') : t('introNext');
  $('intro-skip').textContent = t('introSkip');
  $('intro-dots').innerHTML = steps.map((_, i) => `<i class="${i === introStep ? 'active' : ''}"></i>`).join('');
  openModal('modal-intro');
}
function closeIntro(skipped) {
  closeModal('modal-intro');
  // 1.25: pular a introdução não mata o tutorial guiado — a Marta segue
  // indicando o próximo passo (construir→produzir→coletar→melhorar).
  // Quem quer dispensar de vez usa o ✕ do balão do tutorial.
  advanceTutorial(state, 1);
  save(); updateHUD();
}
$('intro-next').onclick = () => {
  sfx.pop();
  if (introStep >= 2) closeIntro(false);
  else { introStep++; showIntro(); }
};
$('intro-skip').onclick = () => closeIntro(true);

// ---------- Tela inicial ----------
function refreshTitle() {
  const hasCity = state.buildings.length > 0;
  $('btn-play').textContent = hasCity ? t('continueCity') : t('play');
  const label = $('title-city');
  label.style.display = hasCity ? 'block' : 'none';
  if (hasCity) label.textContent = `🏛️ ${state.cityName || BALANCE.defaultCityName} · 🪙 ${fmt(state.coins)}`;
}
function startGame() {
  $('title').classList.add('hidden');
  sfx.build();
  centerCamera();
  updateHUD();
  if (recoveredSave) { toast('Save anterior estava corrompido e foi recuperado com uma cidade nova.'); recoveredSave = false; }
  if (!state.tutorialDone && !(state.tutorial && state.tutorial.introSeen) && state.buildings.length === 0) {
    introStep = 0; showIntro();
  }
  if (pendingOffline) {
    const hours = Math.floor(pendingOffline.effectiveMs / 3600000);
    const mins = Math.floor((pendingOffline.effectiveMs % 3600000) / 60000);
    $('offline-text').innerHTML = `Sua cidade trabalhou por <b>${hours}h ${mins}min</b>${pendingOffline.capped ? ' (teto offline de 8h)' : ''} enquanto você estava fora:`
      + (pendingOffline.worldSummary && pendingOffline.worldSummary.length
        ? `<br><br>🌐 <b>O mundo também andou:</b><br>${pendingOffline.worldSummary.map(escHtml).join('<br>')}` : '');
    $('offline-gain').textContent = `+🪙 ${fmt(pendingOffline.coins)}`;
    openModal('modal-offline');
    pendingOffline = null;
    save();
  }
}
$('btn-play').onclick = startGame;
$('btn-new').onclick = () => {
  if (state.buildings.length === 0 || confirm('Começar uma cidade nova? O progresso atual será apagado.')) {
    const keepSettings = settings();
    state = createState(Date.now());
    updateSettings(state, keepSettings);
    save(); applySettings();
    startGame();
  }
};

// ---------- Central de relatórios (Fase 2) ----------
const NEED_LABELS = {
  moradia: '🏠 Moradia', alimentacao: '🍽️ Alimentação', saude: '🏥 Saúde',
  educacao: '🎓 Educação', seguranca: '🚓 Segurança', lazer: '🌳 Lazer',
  transporte: '🚌 Transporte', emprego: '💼 Emprego', comercio: '🛒 Comércio',
  meioAmbiente: '🌿 Meio ambiente',
};
const SERVICE_LABELS = {
  saude: '🏥 Saúde', educacao: '🎓 Educação', seguranca: '🚓 Segurança',
  bombeiros: '🚒 Bombeiros', agua: '💧 Água', saneamento: '🚰 Saneamento',
  transporte: '🚌 Transporte', limpeza: '♻️ Limpeza urbana', lazer: '🌳 Lazer',
};
function needBar(label, value) {
  const cls = value < 40 ? 'bad' : value < 70 ? 'low' : '';
  return `<div class="need-row"><span class="label">${label}</span>` +
    `<span class="bar"><i class="${cls}" style="width:${Math.max(0, Math.min(100, value))}%"></i></span>` +
    `<span class="val">${Math.round(value)}%</span></div>`;
}
function openReport(title, sub, bodyHtml) {
  $('report-title').textContent = title;
  $('report-sub').innerHTML = sub;
  $('report-body').innerHTML = bodyHtml;
  openSheet('sheet-report');
}
function renderReportsHome() {
  const st0 = computeStats(state, Date.now());
  const items = [
    ['💰 Financeiro', 'finance'], ['👥 População', 'population'],
    ['🏭 Produção e estoques', 'production'], ['🛡️ Serviços públicos', 'services'],
    ['🧑‍💼 Gestores', 'managers'], ['🗺️ Regiões', 'regions'],
    ['🏙️ Desenvolvimento', 'development'], ['🧾 Histórico', 'ledger'],
    ...(isGroupVisible(state, 'assistente', st0) ? [['🧠 Assistente do Prefeito', 'intel']] : []),
    ...(isGroupVisible(state, 'mundo', st0) ? [['🌍 Painel Global', 'world']] : []),
  ];
  const nextGroup = nextLockedGroup(state, st0);
  openReport('📊 Central de relatórios', 'A situação da sua cidade, sem sobrecarregar a tela.',
    `<div class="report-grid">${items.map(([label, id]) =>
      `<button class="act-btn" data-report="${id}">${label}</button>`).join('')}</div>`
    + (nextGroup ? `<p class="online-note">${t('nextPanelHint', {
        panel: groupLabel(nextGroup.id), req: unlockReqText(nextGroup.id) })}</p>` : ''));
  document.querySelectorAll('[data-report]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); renderReport(btn.dataset.report); };
  });
}
function renderReport(kind) {
  if (kind === 'intel') { openIntel('assistente'); return; }
  if (kind === 'world') { openWorld('vivo'); return; }
  const now = Date.now();
  const st = computeStats(state, now);
  if (kind === 'ledger') { renderLedger(); openSheet('sheet-ledger'); return; }
  if (kind === 'finance') {
    const f = st.finance;
    const profits = state.buildings.filter((b) => isReady(b, now))
      .map((b) => ({ b, profit: buildingProfitPerMin(state, b, st) }))
      .sort((a, b2) => b2.profit - a.profit);
    const row = ({ b, profit }) => `<div class="ledger-row"><div class="info">
      <div class="desc">${BUILDINGS[b.type].emoji} ${BUILDINGS[b.type].name} · Nv. ${b.level}</div>
      <div class="when">manutenção 🪙 ${buildingMaintenance(state, b).toFixed(1)}/min</div></div>
      <div class="amount ${profit >= 0 ? 'pos' : 'neg'}">${profit >= 0 ? '+' : '−'}🪙 ${Math.abs(profit).toFixed(1)}/min</div></div>`;
    openReport('💰 Painel financeiro', 'Orçamento municipal por minuto (impostos − salários − manutenção).',
      `<p class="stat-rows">
        📈 Receita de produção: <b>🪙 ${fmt(f.revenueRate)}/min</b> (coletável nos edifícios)<br>
        🏛️ Impostos: <b>+🪙 ${f.taxes.toFixed(1)}/min</b><br>
        💼 Salários (${fmt(st.jobs)} empregos): <b>−🪙 ${f.salaries.toFixed(1)}/min</b><br>
        🧾 Manutenção: <b>−🪙 ${f.maintenance.toFixed(1)}/min</b><br>
        💰 Líquido do orçamento: <b>${f.net >= 0 ? '+' : '−'}🪙 ${Math.abs(f.net).toFixed(1)}/min</b><br>
        🪙 Tesouro: <b>${fmt(state.coins)}</b>${state.treasuryDeficit > 0 ? ` · déficit acumulado absorvido: 🪙 ${fmt(state.treasuryDeficit)}` : ''}
      </p>
      <div class="section-title">🏆 Edifícios mais lucrativos</div>
      ${profits.slice(0, 5).map(row).join('') || '<p class="empty-note">Nenhum edifício pronto ainda.</p>'}
      <div class="section-title">⚠️ Menos lucrativos (custo de serviço público é normal)</div>
      ${profits.slice(-5).reverse().map(row).join('')}`);
    return;
  }
  if (kind === 'population') {
    const problems = Object.entries(st.needs).sort((a, b) => a[1] - b[1]).slice(0, 3);
    openReport('👥 População e necessidades',
      `Satisfação geral <b>${st.satisfaction}%</b> — influencia migração e produtividade.`,
      `<p class="stat-rows">
        👥 População: <b>${fmt(st.population)}</b> / ${fmt(st.housing)} vagas (alvo ${fmt(st.populationTarget)})<br>
        🏠 Classes — baixa: <b>${fmt(st.populationByClass.baixa)}</b> · média: <b>${fmt(st.populationByClass.media)}</b> · alta: <b>${fmt(st.populationByClass.alta)}</b><br>
        💼 Empregos: <b>${fmt(st.jobs)}</b> · vagas abertas: <b>${fmt(st.vacancies)}</b> · desempregados: <b>${fmt(st.unemployed)}</b> (${Math.round(st.unemploymentRate * 100)}%)<br>
        💵 Salário médio de referência: <b>🪙 ${fmt(st.avgSalary)}/dia</b> por emprego<br>
        🗺️ Por região — centro: ${fmt(st.populationByRegion.centro)} · residencial: ${fmt(st.populationByRegion.residencial)} · comercial: ${fmt(st.populationByRegion.comercial)} · industrial: ${fmt(st.populationByRegion.industrial)}
      </p>
      <div class="section-title">Necessidades da população</div>
      ${Object.entries(st.needs).map(([k, v]) => needBar(NEED_LABELS[k] || k, v)).join('')}
      <div class="section-title">⚠️ Maiores problemas agora</div>
      <p class="stat-rows">${problems.map(([k, v]) => `${NEED_LABELS[k]}: <b>${Math.round(v)}%</b>`).join(' · ')}</p>`);
    return;
  }
  if (kind === 'production') {
    openReport('🏭 Produção, estoques e logística',
      'Cadeia: matéria-prima → processamento → produtos → comércio.',
      `<p class="stat-rows">
        🌾 Matéria-prima: <b>${fmt(st.stock.raw)}</b> em estoque · produção <b>${st.rawRate.toFixed(1)}/min</b><br>
        📦 Produtos: <b>${fmt(st.stock.goods)}</b> em estoque · processamento <b>${st.processRate.toFixed(1)}/min</b><br>
        🛒 Demanda do comércio: <b>${st.goodsDemand.toFixed(1)} produtos/min</b> · vendas a <b>${Math.round(st.commerceStockFactor * 100)}%</b> ${st.commerceStockFactor >= 1 ? '✅ com estoque' : '⚠️ estoque baixo reduz vendas'}<br>
        🏬 Capacidade de armazenamento: <b>${fmt(st.storageCap)}</b> (depósitos aumentam)<br>
        🚚 Capacidade logística (caminhões): <b>${fmt(st.logisticsCap)} unid./min</b> — limita processamento + entregas<br>
        📊 Total produzido na história: <b>${fmt(state.stats.goodsProduced || 0)} produtos</b> · ${fmt(state.stats.rawProduced || 0)} de matéria-prima
      </p>
      ${needBar('📦 Estoque de produtos', st.storageCap ? (st.stock.goods / st.storageCap) * 100 : 0)}
      ${needBar('🌾 Estoque de matéria-prima', st.storageCap ? (st.stock.raw / st.storageCap) * 100 : 0)}`);
    return;
  }
  if (kind === 'services') {
    openReport('🛡️ Serviços públicos',
      'Cobertura = capacidade do serviço ÷ população. Qualidade sobe com o nível dos edifícios.',
      `${Object.entries(SERVICE_LABELS).map(([k, label]) => needBar(label, st.serviceCoverage[k] || 0)).join('')}
      <p class="stat-rows" style="margin-top:10px">
        ⚡ Energia: <b>${fmt(st.energyUse)}/${fmt(st.energy)}</b>${st.energyDeficit ? ' ⚠️ déficit derruba a produção!' : ' ✅'}<br>
        💧 Água: <b>${fmt(st.waterUse)}/${fmt(st.water)}</b>${st.waterDeficit ? ' ⚠️ déficit!' : ' ✅'}<br>
        🌿 Meio ambiente: <b>${st.environmentQuality}%</b> (poluição ${fmt(st.pollution)} × verde ${fmt(st.green)} — parques e reciclagem ajudam)
      </p>`);
    return;
  }
  if (kind === 'regions') {
    const body = REGIONS.map((region) => {
      const unlocked = isRegionUnlocked(state, region.id);
      const req = region.unlock;
      const count = state.buildings.filter((b) => buildingRegion(b) === region.id).length;
      return `<div class="manager-card"><div class="head"><div class="emoji">${region.emoji}</div>
        <div><div class="name">${region.name} ${unlocked ? '✅' : '🔒'}</div>
        <div class="desc">${region.desc}<br>Edifícios aqui: <b>${count}</b> · população: <b>${fmt(st.populationByRegion[region.id] || 0)}</b>
        ${unlocked ? '' : `<br>Requisitos: expansão ${req.territory} do território · nível ${req.cityLevel} da cidade · 🪙 ${fmt(req.cost)}`}</div></div></div>
        ${unlocked ? '' : `<div class="actions"><button data-unlock-region="${region.id}">🔓 Desbloquear · 🪙 ${fmt(req.cost)}</button></div>`}
      </div>`;
    }).join('');
    openReport('🗺️ Regiões da cidade',
      'Edifício da categoria certa na região certa rende +25% (sem punição fora dela). Expanda o território para revelar novas regiões.',
      body);
    document.querySelectorAll('[data-unlock-region]').forEach((btn) => {
      btn.onclick = () => {
        const r = unlockRegion(state, btn.dataset.unlockRegion, Date.now());
        if (r.ok) { sfx.build(); toast(`${r.region.name} desbloqueada! 🎉`); save(); updateHUD(); renderReport('regions'); }
        else { sfx.error(); toast(r.error); }
      };
    });
    return;
  }
  if (kind === 'managers') { renderManagers(); return; }
  // development
  const nextThreshold = BALANCE.cityLevelThresholds[st.cityLevel - 1];
  openReport('🏙️ Desenvolvimento',
    'Progressão da cidade e próximos desbloqueios.',
    `<p class="stat-rows">
      🏙️ Nível da cidade: <b>${st.cityLevel}</b>${nextThreshold ? ` · próximo nível com <b>${fmt(nextThreshold)} habitantes</b> (faltam ${fmt(Math.max(0, nextThreshold - st.population))})` : ' · nível máximo'}<br>
      👥 População: <b>${fmt(st.population)}</b> · 😊 satisfação <b>${st.satisfaction}%</b> · produtividade <b>${Math.round(st.productivity * 100)}%</b><br>
      🏗️ Edifícios: <b>${state.buildings.length}</b> de 53 tipos no catálogo · 🗺️ regiões abertas: <b>${(state.regionsUnlocked || []).length}/4</b><br>
      🧑‍💼 Gestores: <b>${(state.managers || []).length}</b> · 🎟️ fichas de evento: <b>${fmt(state.eventTokens || 0)}</b><br>
      🏆 Colecionáveis: <b>${(state.collectibles || []).join(' · ') || 'nenhum ainda'}</b>
    </p>
    <div class="section-title">🔓 Próximos edifícios a desbloquear</div>
    <p class="stat-rows">${Object.values(BUILDINGS).filter((d) => d.unlockLevel > st.cityLevel)
      .sort((a, b) => a.unlockLevel - b.unlockLevel).slice(0, 6)
      .map((d) => `${d.emoji} ${d.name} — nível ${d.unlockLevel}`).join('<br>') || 'Catálogo completo desbloqueado! 🎉'}</p>`);
}
function renderManagers() {
  const now = Date.now();
  const managers = state.managers || [];
  const cards = managers.map((m) => {
    const rarity = rarityDef(m.rarity);
    const bonusPct = Math.round(managerBonusValue(m) * 100);
    const assignLabel = m.assignedTo
      ? (m.assignedTo.kind === 'category' ? `categoria ${m.assignedTo.value}`
        : m.assignedTo.kind === 'region' ? `região ${regionDef(m.assignedTo.value)?.name || m.assignedTo.value}`
        : `função ${{production:'produção',maintenance:'manutenção',logistics:'logística',satisfaction:'satisfação',service:'serviços',tax:'impostos'}[m.assignedTo.value] || m.assignedTo.value}`)
      : 'sem atribuição (bônus inativo)';
    return `<div class="manager-card"><div class="head"><div class="emoji">${m.emoji}</div>
      <div><div class="name">${m.name} ${'⭐'.repeat(m.stars || 0)}</div>
      <div class="desc">${rarity.emoji} ${rarity.name} · nível ${m.level} (XP ${Math.floor(m.xp)}/${100 * m.level}) · 🧩 ${m.fragments || 0} fragmentos<br>
      Habilidade: <b>${m.skill.label} +${bonusPct}%</b><br>Atribuição: <b>${assignLabel}</b></div></div></div>
      <div class="actions">
        <button data-assign="${m.uid}">🎯 Atribuir</button>
        <button data-star="${m.uid}" ${(m.fragments || 0) < starCost(m) || (m.stars || 0) >= 5 ? 'disabled' : ''}>⭐ Estrela (${starCost(m)} 🧩)</button>
        <button data-dismiss="${m.uid}">👋 Demitir</button>
      </div></div>`;
  }).join('');
  openReport('🧑‍💼 Gestores',
    `Recrutar custa 🪙 ${fmt(BALANCE.managerRecruitCost)}. Chances: ${MANAGER_RARITIES.map((r) => `${r.emoji} ${r.name} ${Math.round(r.chance * 100)}%`).join(' · ')}. Duplicata vira fragmentos.`,
    `<button class="act-btn primary" id="manager-recruit" style="width:100%;margin-bottom:12px" ${state.coins < BALANCE.managerRecruitCost ? 'disabled' : ''}>
       🎲 Recrutar gestor · 🪙 ${fmt(BALANCE.managerRecruitCost)}</button>
     ${cards || '<p class="empty-note">Nenhum gestor ainda.<br>Recrute o primeiro para bônus reais na economia! 🧑‍💼</p>'}`);
  $('manager-recruit').onclick = () => {
    const r = recruitManager(state, Date.now());
    if (r.ok) {
      sfx.coin();
      toast(r.duplicate ? `${r.manager.name} já estava no time: +${r.fragments} fragmentos 🧩`
        : `${r.manager.emoji} ${r.manager.name} contratado(a)!`);
      save(); updateHUD(); renderManagers();
    } else { sfx.error(); toast(r.error); }
  };
  document.querySelectorAll('[data-dismiss]').forEach((btn) => {
    btn.onclick = () => {
      if (confirm('Demitir este gestor?')) {
        dismissManager(state, Number(btn.dataset.dismiss), Date.now());
        save(); updateHUD(); renderManagers();
      }
    };
  });
  document.querySelectorAll('[data-star]').forEach((btn) => {
    btn.onclick = () => {
      const r = upgradeManagerStar(state, Number(btn.dataset.star));
      if (r.ok) { sfx.coin(); toast(`⭐ Gestor agora tem ${r.stars} estrela(s)!`); save(); renderManagers(); }
      else { sfx.error(); toast(r.error); }
    };
  });
  document.querySelectorAll('[data-assign]').forEach((btn) => {
    btn.onclick = () => {
      const m = (state.managers || []).find((x) => x.uid === Number(btn.dataset.assign));
      if (!m) return;
      // Cicla atribuições úteis: categoria da habilidade → região centro → função → nenhuma
      const options = [
        m.skill.category ? { kind: 'category', value: m.skill.category } : { kind: 'category', value: 'Comercial' },
        { kind: 'region', value: 'centro' },
        { kind: 'region', value: 'industrial' },
        { kind: 'function', value: m.skill.kind },
        null,
      ];
      const current = JSON.stringify(m.assignedTo);
      const idx = options.findIndex((o) => JSON.stringify(o) === current);
      const next = options[(idx + 1) % options.length];
      assignManager(state, m.uid, next);
      sfx.pop(); save(); renderManagers();
    };
  });
}

// ---------- Crises (modal de decisão) ----------
let crisisShownFor = null;
function checkCrisis() {
  if (!state.crisis) { crisisShownFor = null; return; }
  const key = state.crisis.id + state.crisis.startedAt;
  if (crisisShownFor === key) return;
  const crisis = CRISES.find((c) => c.id === state.crisis.id);
  if (!crisis) return;
  crisisShownFor = key;
  $('crisis-emoji').textContent = crisis.emoji;
  $('crisis-title').textContent = crisis.title;
  $('crisis-desc').textContent = crisis.desc;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of crisis.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label;
    btn.onclick = () => {
      const r = resolveCrisis(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão tomada, prefeito! 🏛️'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}


// ---------- Fase 5.1: Painel do Império ----------
function escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function optionsHtml(items, current, valueKey = 'id', labelKey = 'name') {
  return items.map((item) => {
    const value = typeof item === 'string' ? item : item[valueKey];
    const label = typeof item === 'string' ? item : item[labelKey];
    return `<option value="${escHtml(value)}" ${value === current ? 'selected' : ''}>${escHtml(label)}</option>`;
  }).join('');
}
// Fase 7: temas cosméticos de fidelidade aparecem com 🔒 até o servidor
// confirmar o desbloqueio (Online → Recompensas guarda a lista local).
// Se a cidade já usa o tema, ele continua selecionável (save compatível).
function themeOptionsHtml(current) {
  let unlocked = [];
  try { unlocked = JSON.parse(localStorage.getItem('cityEmpireCosmetics') || '[]'); } catch { unlocked = []; }
  return CITY_THEMES.map((theme) => {
    const locked = theme.loyaltyDays && theme.id !== current && !unlocked.includes(theme.id);
    const label = locked
      ? `🔒 ${theme.name} (marco de ${theme.loyaltyDays} dias de conta)`
      : theme.name;
    return `<option value="${escHtml(theme.id)}" ${theme.id === current ? 'selected' : ''} ${locked ? 'disabled' : ''}>${escHtml(label)}</option>`;
  }).join('');
}
function renderEmpire() {
  const now = Date.now();
  if (!isGroupVisible(state, 'imperio', computeStats(state, now))) {
    $('empire-body').innerHTML = lockedPanelHtml('imperio');
    return;
  }
  const summary = empireSummary(state, now);
  const st = computeStats(state, now);
  const found = foundCityCost(state);
  const cities = summary.cities;
  const routes = state.empire.tradeRoutes || [];
  const scenarios = state.empire.scenarios || [];
  const characters = CHARACTERS.map((c) => `${c.emoji} ${escHtml(c.name)}: relação <b>${state.empire.characters[c.id] || 0}</b>`).join('<br>');
  const spaceRuns = state.spaceMissions || [];
  const body = $('empire-body');
  body.innerHTML = `
    <p class="stat-rows">
      👑 Cidades: <b>${summary.cityCount}/${summary.maxCities}</b> · 👥 População total: <b>${fmt(summary.population)}</b><br>
      💰 Patrimônio: <b>🪙 ${fmt(summary.patrimony)}</b> · Tesouro compartilhado: <b>🪙 ${fmt(summary.coins)}</b> · 💎 ${fmt(summary.gems)} · 🎟️ ${fmt(summary.eventTokens)}<br>
      📈 Produção do império: <b>🪙 ${summary.productionPerMin}/min</b> · Líquido orçamentário: <b>${summary.financeNetPerMin >= 0 ? '+' : '−'}🪙 ${Math.abs(summary.financeNetPerMin)}/min</b><br>
      🚚 Rotas internas: <b>${summary.tradeRoutes}</b> · já moveram <b>${fmt(summary.tradeMoved)} unidades</b><br>
      🎚️ Dificuldade: <b>${escHtml(DIFFICULTIES[summary.difficulty].name)}</b>${summary.crisisReduced ? ' · crises reduzidas' : ''} · Cidade ativa: <b>${escHtml(state.cityName)}</b>
    </p>
    <div class="section-title">🏙️ Suas cidades</div>
    ${cities.map((c) => `<div class="manager-card"><div class="head"><div class="emoji">${escHtml(c.emblem || '🏙️')}</div>
      <div><div class="name">${escHtml(c.name)} ${c.active ? '✅ ativa' : ''} · Nv. ${c.level}</div>
      <div class="desc">${escHtml((CITY_SPECIALIZATIONS.find((s) => s.id === c.specialization) || {}).name || c.specialization)} · terreno ${escHtml(c.terrain && c.terrain.feature || 'planicie')} (semente ${escHtml(c.terrain && c.terrain.seed || '-')})<br>
      👥 ${fmt(c.population)}/${fmt(c.housing)} · 😊 ${c.satisfaction}% · 🏗️ ${c.buildings} edifícios · 🪙 ${c.productionPerMin}/min · líquido ${c.financeNetPerMin}/min<br>
      Estoque: 🪵 ${fmt(c.stock.raw || 0)} · 📦 ${fmt(c.stock.goods || 0)} · patrimônio 🪙 ${fmt(c.patrimony)}</div></div></div>
      ${c.active ? '' : `<div class="actions"><button data-switch-city="${escHtml(c.id)}">Viajar para ${escHtml(c.name)}</button></div>`}
    </div>`).join('')}
    <div class="section-title">🌱 Fundar nova cidade</div>
    ${found ? `<p class="stat-rows">Custo: <b>🪙 ${fmt(found.cost)}</b> · exige uma cidade no nível <b>${found.requiredLevel}</b>. A nova cidade nasce com prefeitura e residência gratuitas, estoque próprio e o mesmo tesouro.</p>
    <label class="field-label">Nome</label><input class="online-input" id="empire-new-name" maxlength="24" placeholder="Ex.: Porto Azul">
    <label class="field-label">Especialização</label><select class="online-input" id="empire-new-spec">${optionsHtml(CITY_SPECIALIZATIONS.filter((s) => s.id !== 'capital'), 'comercial')}</select>
    <label class="field-label">Terreno (semente reproduzível)</label><select class="online-input" id="empire-new-terrain">
      ${optionsHtml([['planicie','🌾 Planície'],['rio','🌊 Rio'],['floresta','🌲 Floresta'],['montanha','⛰️ Montanha'],['litoral','🏖️ Litoral'],['jazida','💎 Jazida']].map(([id,name]) => ({id,name})), 'rio')}</select>
    <label class="field-label">Tema visual</label><select class="online-input" id="empire-new-theme">${themeOptionsHtml('classico')}</select>
    <label class="field-label">Emblema</label><input class="online-input" id="empire-new-emblem" maxlength="4" value="🏙️">
    <div class="online-row"><button class="act-btn primary" id="empire-found">Fundar cidade · 🪙 ${fmt(found.cost)}</button></div>`
    : '<p class="stat-rows">Império completo: 4 cidades. 🎉</p>'}
    <div class="section-title">🚚 Comércio interno</div>
    <p class="stat-rows">Preços internos agora: 🪵 matéria-prima <b>🪙 ${internalPrice(state, 'raw', now)}</b> · 📦 produtos <b>🪙 ${internalPrice(state, 'goods', now)}</b> (sobem na escassez, caem no excedente). Custo por unidade: logística 🪙 ${BALANCE.tradeLogisticsCostPerUnit} + taxa de ${Math.round(BALANCE.tradeTaxRate * 100)}% do preço, pagos do tesouro.</p>
    ${routes.length ? routes.map((r) => {
      const from = cities.find((c) => c.id === r.fromCityId); const to = cities.find((c) => c.id === r.toCityId);
      return `<div class="ledger-row"><div class="info"><div class="desc">${TRADE_RESOURCES[r.resource].emoji} ${escHtml(from ? from.name : '?')} → ${escHtml(to ? to.name : '?')} · ${r.perMin}/min</div>
      <div class="when">movido: ${fmt(r.totalMoved || 0)} · custo total 🪙 ${fmt(r.totalCost || 0)}</div></div>
      <button class="act-btn" data-delete-route="${escHtml(r.id)}">Excluir</button></div>`;
    }).join('') : '<p class="empty-note">Nenhuma rota ainda. Funde uma segunda cidade e ligue os estoques.</p>'}
    ${cities.length > 1 ? `<label class="field-label">Origem</label><select class="online-input" id="trade-from">${optionsHtml(cities, state.empire.activeCityId, 'id', 'name')}</select>
    <label class="field-label">Destino</label><select class="online-input" id="trade-to">${optionsHtml(cities, (cities.find((c) => !c.active) || cities[0]).id, 'id', 'name')}</select>
    <label class="field-label">Recurso</label><select class="online-input" id="trade-resource">${optionsHtml(Object.values(TRADE_RESOURCES), 'goods')}</select>
    <label class="field-label">Quantidade por minuto (máx. ${BALANCE.tradeRouteMaxPerMin})</label><input class="online-input" id="trade-permin" type="number" min="1" max="${BALANCE.tradeRouteMaxPerMin}" value="5">
    <div class="online-row"><button class="act-btn primary" id="trade-create">Criar rota</button></div>` : ''}
    <div class="section-title">🏛️ Governo de ${escHtml(state.cityName)}</div>
    <p class="stat-rows">Aprovação: <b>${Math.round(st.approval)}%</b> · governança <b>${Math.round(st.governance ?? st.approval)}%</b> · satisfação ${st.satisfaction}% · impostos 🪙 ${st.finance.taxes.toFixed(1)}/min</p>
    <label class="field-label">Impostos</label><select class="online-input" id="policy-tax">${optionsHtml(POLICIES.taxRate, state.policies.taxRate)}</select>
    <label class="field-label">Incentivo</label><select class="online-input" id="policy-incentive">${optionsHtml(POLICIES.incentive, state.policies.incentive)}</select>
    <label class="field-label">Especialização da cidade</label><select class="online-input" id="city-spec">${optionsHtml(CITY_SPECIALIZATIONS, state.citySpecialization)}</select>
    <label class="field-label">Tema de fachadas</label><select class="online-input" id="city-theme">${themeOptionsHtml(state.cityTheme)}</select>
    <div class="section-title">🎚️ Dificuldade do império</div>
    <label class="field-label">Modo</label><select class="online-input" id="empire-difficulty">${optionsHtml(Object.values(DIFFICULTIES), summary.difficulty)}</select>
    <label class="online-check"><input type="checkbox" id="empire-crisis-reduced" ${summary.crisisReduced ? 'checked' : ''}> Crises reduzidas (chance ×0,4)</label>
    <div class="section-title">🎯 Cenários personalizados</div>
    ${scenarios.length ? scenarios.map((sc) => {
      const p = scenarioProgress(state, sc, now);
      return `<div class="manager-card"><div class="head"><div class="emoji">🎯</div><div>
      <div class="name">${escHtml(sc.name)} ${sc.rewardClaimed ? '✅ concluído' : p.started ? '▶️ em andamento' : ''}</div>
      <div class="desc">Objetivo: ${escHtml(sc.objectiveType)} ≥ ${fmt(sc.target)} · progresso ${fmt(p.current)}/${fmt(sc.target)}<br>
      Começa com 🪙 ${fmt(sc.startCoins)} · 💎 ${fmt(sc.startGems)} · grade ${sc.gridSize}×${sc.gridSize} · ${escHtml(DIFFICULTIES[sc.difficulty].name)} · recompensa 🪙 ${fmt(BALANCE.scenarioRewardCoins)} + 💎 ${BALANCE.scenarioRewardGems}</div></div></div>
      <div class="actions"><button data-start-scenario="${escHtml(sc.id)}">${p.started ? 'Continuar cenário' : 'Jogar cenário'}</button></div></div>`;
    }).join('') : '<p class="empty-note">Nenhum cenário criado. Compartilhar com a comunidade aguarda o servidor no ar.</p>'}
    <label class="field-label">Nome do cenário</label><input class="online-input" id="scenario-name" maxlength="32" placeholder="Ex.: Corrida dos 500">
    <label class="field-label">Moedas iniciais</label><input class="online-input" id="scenario-coins" type="number" value="5000">
    <label class="field-label">Gemas iniciais</label><input class="online-input" id="scenario-gems" type="number" value="0">
    <label class="field-label">Grade</label><select class="online-input" id="scenario-grid">${optionsHtml(BALANCE.territorySizes.map((n) => ({ id: String(n), name: `${n}×${n}` })), '8')}</select>
    <label class="field-label">Objetivo</label><select class="online-input" id="scenario-objective">${optionsHtml([
      {id:'population',name:'👥 População'},{id:'production',name:'📈 Produção/min'},{id:'coins',name:'🪙 Tesouro'},{id:'buildings',name:'🏗️ Edifícios'}], 'population')}</select>
    <label class="field-label">Meta</label><input class="online-input" id="scenario-target" type="number" value="300">
    <label class="field-label">Dificuldade</label><select class="online-input" id="scenario-difficulty">${optionsHtml(Object.values(DIFFICULTIES), 'normal')}</select>
    <div class="online-row"><button class="act-btn primary" id="scenario-create">Criar cenário</button></div>
    <div class="section-title">🚀 Era futurista e programa espacial</div>
    <p class="stat-rows">Catálogo: <b>${Object.keys(BUILDINGS).length} edifícios</b> em 8 categorias. IA +${Math.round((st.tech.aiBoost || 0) * 100)}% produtividade · automação −${Math.round((st.tech.automation || 0) * 100)}% salários/manutenção · satélites +${Math.round((st.tech.satellite || 0) * 100)}% logística.<br>
    Recursos extraterrestres coletados: <b>${state.spaceResources || 0}</b> · missões concluídas: <b>${spaceRuns.filter((m) => m.claimed).length}</b></p>
    ${SPACE_MISSIONS.map((m) => {
      const run = spaceRuns.find((r) => r.missionId === m.id && !r.claimed);
      const ready = run && now >= run.readyAt;
      return `<div class="manager-card"><div class="head"><div class="emoji">🚀</div><div>
      <div class="name">${escHtml(m.name)}</div>
      <div class="desc">${escHtml(m.desc)}<br>Requer ${escHtml(BUILDINGS[m.requires].name)} · custo 🪙 ${fmt(m.costCoins)} · ${m.durationMin} min · recompensa 🪙 ${fmt(m.rewardCoins)} + 💎 ${m.rewardGems}
      ${run ? `<br>${ready ? '✅ Pronta para resgatar!' : `⏳ Termina em ${Math.ceil((run.readyAt - now) / 60000)} min`}` : ''}</div></div></div>
      <div class="actions">${run
        ? `<button data-claim-space="${escHtml(run.uid)}" ${ready ? '' : 'disabled'}>Resgatar recompensa</button>`
        : `<button data-start-space="${escHtml(m.id)}">Lançar missão</button>`}</div></div>`;
    }).join('')}
    <div class="section-title">🎭 Conselheiros</div>
    <p class="stat-rows">${characters}</p>
    ${state.empire.narrative.pending ? '<p class="stat-rows">⚠️ Há uma decisão esperando você — feche este painel para decidir.</p>' : ''}
    <p class="online-note">Tesouro, gemas e fichas são do império inteiro. Estoque, edifícios, gestores, políticas e missões são de cada cidade. Cidades inativas produzem com o mesmo teto offline, sem duplicar.</p>`;
  body.querySelectorAll('[data-switch-city]').forEach((btn) => {
    btn.onclick = () => {
      const r = switchCity(state, btn.dataset.switchCity, Date.now());
      if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`Bem-vindo a ${state.cityName}! 🏙️`); }
      else { sfx.error(); toast(r.error); }
    };
  });
  const foundBtn = $('empire-found');
  if (foundBtn) foundBtn.onclick = () => {
    const r = foundCity(state, {
      name: $('empire-new-name').value, specialization: $('empire-new-spec').value,
      terrainFeature: $('empire-new-terrain').value, theme: $('empire-new-theme').value,
      emblem: $('empire-new-emblem').value || '🏙️',
    }, Date.now());
    if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`${state.cityName} fundada! 🎉`); }
    else { sfx.error(); toast(r.error); }
  };
  body.querySelectorAll('[data-delete-route]').forEach((btn) => {
    btn.onclick = () => { deleteTradeRoute(state, btn.dataset.deleteRoute); save(); renderEmpire(); };
  });
  const tradeBtn = $('trade-create');
  if (tradeBtn) tradeBtn.onclick = () => {
    const r = createTradeRoute(state, {
      fromCityId: $('trade-from').value, toCityId: $('trade-to').value,
      resource: $('trade-resource').value, perMin: Number($('trade-permin').value),
    }, Date.now());
    if (r.ok) { sfx.coin(); toast(`Rota criada! Preço interno atual 🪙 ${r.price}.`); save(); renderEmpire(); }
    else { sfx.error(); toast(r.error); }
  };
  $('policy-tax').onchange = (e) => { setPolicy(state, 'taxRate', e.target.value); save(); updateHUD(); renderEmpire(); };
  $('policy-incentive').onchange = (e) => { setPolicy(state, 'incentive', e.target.value); save(); updateHUD(); renderEmpire(); };
  $('city-spec').onchange = (e) => { setCitySpecialization(state, e.target.value); save(); updateHUD(); renderEmpire(); };
  $('city-theme').onchange = (e) => { setCityTheme(state, e.target.value); save(); renderEmpire(); };
  $('empire-difficulty').onchange = (e) => { setDifficulty(state, e.target.value); save(); updateHUD(); renderEmpire(); };
  $('empire-crisis-reduced').onchange = (e) => { setDifficulty(state, state.empire.difficulty, e.target.checked); save(); renderEmpire(); };
  $('scenario-create').onclick = () => {
    const r = createScenario(state, {
      name: $('scenario-name').value, startCoins: Number($('scenario-coins').value),
      startGems: Number($('scenario-gems').value), gridSize: Number($('scenario-grid').value),
      objectiveType: $('scenario-objective').value, target: Number($('scenario-target').value),
      difficulty: $('scenario-difficulty').value,
    }, Date.now());
    if (r.ok) { sfx.coin(); toast('Cenário criado! 🎯'); save(); renderEmpire(); }
    else { sfx.error(); toast(r.error); }
  };
  body.querySelectorAll('[data-start-scenario]').forEach((btn) => {
    btn.onclick = () => {
      const r = startScenario(state, btn.dataset.startScenario, Date.now());
      if (r.ok) { sfx.build(); selectedId = null; endPlacing(); save(); centerCamera(); updateHUD(); refreshTitle(); renderEmpire(); toast(`Cenário em andamento em ${state.cityName}! 🎯`); }
      else { sfx.error(); toast(r.error); }
    };
  });
  body.querySelectorAll('[data-start-space]').forEach((btn) => {
    btn.onclick = () => {
      const r = startSpaceMission(state, btn.dataset.startSpace, Date.now());
      if (r.ok) { sfx.build(); toast('Missão lançada! 🚀'); save(); updateHUD(); renderEmpire(); }
      else { sfx.error(); toast(r.error); }
    };
  });
  body.querySelectorAll('[data-claim-space]').forEach((btn) => {
    btn.onclick = () => {
      const r = claimSpaceMission(state, btn.dataset.claimSpace, Date.now());
      if (r.ok) { sfx.coin(); toast(`+🪙 ${fmt(r.rewardCoins)} +💎 ${r.rewardGems} da missão espacial!`); save(); updateHUD(); renderEmpire(); }
      else { sfx.error(); toast(r.error); }
    };
  });
}
let narrativeShownFor = null;
function checkNarrative() {
  const pending = state.empire && state.empire.narrative && state.empire.narrative.pending;
  if (!pending) { narrativeShownFor = null; return; }
  const key = pending.id + pending.startedAt;
  if (narrativeShownFor === key) return;
  const event = NARRATIVE_EVENTS.find((e) => e.id === pending.id);
  if (!event) return;
  const character = CHARACTERS.find((c) => c.id === event.character) || CHARACTERS[0];
  narrativeShownFor = key;
  $('crisis-emoji').textContent = character.emoji;
  $('crisis-title').textContent = event.title;
  $('crisis-desc').textContent = `${character.name}: ${event.desc}`;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of event.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label + (option.coins ? ` (${option.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(option.coins))})` : '');
    btn.onclick = () => {
      const r = resolveNarrative(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão registrada, prefeito! 🎭'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}


// ---------- Fase 8: Assistente do Prefeito / Inteligência offline ----------
let intelTab = 'assistente';
let intelPlanType = 'mercado';
let intelHighlight = null;
const INTEL_TABS = [
  ['assistente', '🧠 Assistente'], ['economia', '🏷️ Economia'],
  ['populacao', '👥 População'], ['governo', '🏛️ Governo'],
  ['planejamento', '🗺️ Planejamento'], ['logistica', '🚚 Logística'],
  ['automacao', '🤖 Automação'], ['mundo', '🌐 Mundo'],
];
function openIntel(tab) {
  if (tab) intelTab = tab;
  if (!isGroupVisible(state, 'assistente', computeStats(state, Date.now()))) {
    $('intel-tabs').innerHTML = '';
    $('intel-body').innerHTML = lockedPanelHtml('assistente');
    openSheet('sheet-intel');
    return;
  }
  renderIntel();
  openSheet('sheet-intel');
}
function intelCard(title, body, actions) {
  return `<div class="manager-card"><div class="head"><div><div class="name">${title}</div>
    <div class="desc">${body}</div></div></div>${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
function renderIntel() {
  const now = Date.now();
  accrue(state, now);
  const a = analyzeCity(state, now);
  const st = a.stats; const eco = a.economy;
  $('intel-tabs').innerHTML = INTEL_TABS.map(([id, label]) =>
    `<button class="tab ${intelTab === id ? 'active' : ''}" data-intel-tab="${id}">${label}</button>`).join('');
  document.querySelectorAll('[data-intel-tab]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); intelTab = btn.dataset.intelTab; renderIntel(); };
  });
  const body = $('intel-body');
  if (intelTab === 'assistente') {
    const f = a.forecasts;
    const recs = a.recommendations.length ? a.recommendations.map((r) => intelCard(
      `${'⭐'.repeat(Math.min(5, r.priority))} ${escHtml(r.title)}`,
      `<b>Motivo:</b> ${escHtml(r.reason)}<br><b>Consequência esperada:</b> ${escHtml(r.consequence)}`
      + (r.costEstimate ? `<br><b>Custo estimado:</b> 🪙 ${fmt(r.costEstimate)} (você tem 🪙 ${fmt(state.coins)})` : ''),
      `${r.action ? `<button data-rec-accept="${r.id}">✅ Fazer isso</button>` : ''}
       <button data-rec-dismiss="${r.id}">🙈 Dispensar por 24h</button>`)).join('')
      : '<p class="empty-note">🎉 Nenhuma recomendação urgente. A cidade está equilibrada no perfil atual.</p>';
    body.innerHTML = `
      <p class="stat-rows">👩‍💼 <b>Marta analisa, você decide.</b> Nada aqui é executado sem seu toque; dispensadas somem por 24h${a.dismissedCount ? ` (${a.dismissedCount} dispensada(s) agora)` : ''}.</p>
      <label class="field-label" for="intel-profile">Perfil de prioridade</label>
      <select id="intel-profile" class="intel-select">${Object.values(INTEL_PROFILES).map((p) =>
        `<option value="${p.id}" ${state.intel.profile === p.id ? 'selected' : ''}>${p.name} — ${p.desc}</option>`).join('')}</select>
      <div class="section-title">🔮 Previsões no ritmo atual</div>
      <p class="stat-rows">
        💰 Fluxo total: <b>${f.cashFlowPerMin >= 0 ? '+' : '−'}🪙 ${Math.abs(f.cashFlowPerMin)}/min</b>
        (orçamento ${f.budgetNetPerMin >= 0 ? '+' : '−'}${Math.abs(f.budgetNetPerMin)} + produção coletável ${f.collectablePerMin})<br>
        🪙 Caixa em 1h: <b>${fmt(f.cash1h)}</b> · 6h: <b>${fmt(f.cash6h)}</b> · 24h: <b>${fmt(f.cash24h)}</b>
        ${f.cashZeroInHours ? `<br>⚠️ Nesse ritmo o caixa zera em <b>${f.cashZeroInHours}h</b>.` : ''}<br>
        ⚡ Energia em <b>${f.energyUsePct}%</b> da capacidade ·
        👥 alvo populacional <b>${fmt(f.populationTarget)}</b>${f.housingEtaHours ? ` · moradia lota em ~<b>${f.housingEtaHours}h</b>` : ''}
        ${f.satisfactionTrend !== null ? `<br>😊 Satisfação ${f.satisfactionTrend >= 0 ? 'subiu' : 'caiu'} ${Math.abs(f.satisfactionTrend)} pts no período registrado.` : ''}
      </p>
      <div class="section-title">📌 Recomendações priorizadas (${a.profile.name})</div>
      ${recs}`;
    $('intel-profile').onchange = (e) => {
      setIntelProfile(state, e.target.value, Date.now());
      save(); renderIntel();
    };
    body.querySelectorAll('[data-rec-dismiss]').forEach((btn) => {
      btn.onclick = () => { dismissRecommendation(state, btn.dataset.recDismiss, Date.now()); save(); renderIntel(); };
    });
    body.querySelectorAll('[data-rec-accept]').forEach((btn) => {
      btn.onclick = () => {
        const r = a.recommendations.find((x) => x.id === btn.dataset.recAccept);
        if (!r || !r.action) return;
        acceptRecommendation(state, r.id, Date.now());
        save();
        if (r.action.kind === 'build') {
          const spots = scorePlacement(state, r.action.type, Date.now(), 1);
          if (spots.length) startPlacingAt(r.action.type, spots[0].x, spots[0].y);
          else startPlacing(r.action.type);
        } else if (r.action.kind === 'repay') {
          const res = repayLoan(state, Math.min(a.loan.principal, Math.floor(state.coins * 0.5)), Date.now());
          toast(res.ok ? `Dívida amortizada: 🪙 ${fmt(res.amount)}.` : res.error);
          save(); updateHUD(); renderIntel();
        } else if (r.action.kind === 'panel') {
          intelTab = r.action.tab; renderIntel();
        }
      };
    });
    return;
  }
  if (intelTab === 'economia') {
    const loan = a.loan;
    body.innerHTML = `
      <p class="stat-rows">
        🏷️ Índice de preços: <b>${eco.priceIndex}</b> (${eco.inflation >= 0 ? '+' : ''}${eco.inflation} vs. neutro 100) ·
        consumo <b>${Math.round(eco.consumption * 100)}%</b> · demanda externa <b>${Math.round(state.intel.world.demandIndex * 100)}%</b><br>
        💼 Desemprego <b>${Math.round(st.unemploymentRate * 100)}%</b> · salário real <b>🪙 ${eco.realWage}/dia</b> ·
        atratividade <b>${eco.attractiveness ?? '—'}</b> (simuladas ${eco.competitorAttractiveness ?? '—'})
      </p>
      <div class="section-title">🔗 Cadeias de causa (por que isso acontece)</div>
      ${a.causes.map((c) => intelCard(c.title, escHtml(c.text))).join('')}
      <div class="section-title">🏦 Dívida pública / empréstimo municipal</div>
      <p class="stat-rows">
        Dívida atual: <b>🪙 ${fmt(loan.principal)}</b> · limite de crédito <b>🪙 ${fmt(loan.limit)}</b> ·
        disponível <b>🪙 ${fmt(loan.available)}</b><br>
        Juros: <b>${loan.currentRatePerDay || loan.ratePerDay}%/dia</b> capitalizados com teto de 150% do limite
        (🪙 ${fmt(loan.interestPerDay)}/dia agora) · nota de crédito <b>${loan.creditScore}/100</b><br>
        <span class="online-note">Empréstimo é moeda do jogo, sem dinheiro real e sem gemas. Só entra se você tocar.</span>
      </p>
      <div class="row-flex">
        <input id="loan-amount" type="number" min="100" step="100" value="3000" aria-label="Valor do empréstimo">
        <button class="act-btn primary" id="loan-take">Pegar empréstimo</button>
        <button class="act-btn" id="loan-repay" ${loan.principal ? '' : 'disabled'}>Amortizar</button>
      </div>`;
    $('loan-take').onclick = () => {
      const r = takeLoan(state, Number($('loan-amount').value), Date.now());
      toast(r.ok ? `Empréstimo de 🪙 ${fmt(r.amount)} a ${r.ratePerDay}%/dia.` : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
    $('loan-repay').onclick = () => {
      const r = repayLoan(state, Number($('loan-amount').value), Date.now());
      toast(r.ok ? `Amortizado 🪙 ${fmt(r.amount)}; restam 🪙 ${fmt(r.principal)}.` : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
    return;
  }
  if (intelTab === 'populacao') {
    const needName = (k) => (NEED_LABELS[k] || k);
    body.innerHTML = `
      <p class="stat-rows">👥 <b>${fmt(st.population)}</b> moradores · satisfação dos grupos <b>${eco.groupSatisfaction ?? st.satisfaction}%</b> ·
      atratividade <b>${eco.attractiveness ?? '—'}</b> vs. cidades simuladas <b>${eco.competitorAttractiveness ?? '—'}</b>
      (migração externa move o alvo em ${Math.round(((eco.populationTargetFactor || 1) - 1) * 100)}%).</p>
      <div class="section-title">🧑‍🤝‍🧑 Grupos (classe × faixa etária)</div>
      ${a.groups.filter((g) => g.count > 0 || g.share > 0.01).map((g) =>
        needBar(`${g.name} · ${fmt(g.count)} · renda 🪙${fmt(g.incomePerDay)}/dia · falta ${needName(g.topNeed)}`, g.satisfaction)).join('')}
      <div class="section-title">🧳 Migração entre suas cidades</div>
      <p class="stat-rows">${(state.intelCity.migrationLog || []).slice(-4).reverse()
        .map((m) => escHtml(m.text)).join('<br>') || 'Nenhuma migração registrada ainda. Com 2+ cidades, moradores se movem (com limite, sem esvaziar) para a mais atrativa em segurança, poluição, empregos e serviços.'}</p>`;
    return;
  }
  if (intelTab === 'governo') {
    const sim = simulatePolicies(state, now);
    const best = [...sim.rows].sort((x, y) => (y.net + y.satisfaction / 4) - (x.net + x.satisfaction / 4))[0];
    const trans = intelTransparency(state, now);
    body.innerHTML = `
      <p class="stat-rows">Atual: impostos <b>🪙 ${sim.current.taxes}/min</b> · líquido <b>${sim.current.net}/min</b> ·
      satisfação <b>${sim.current.satisfaction}%</b> · aprovação <b>${sim.current.approval}%</b> ·
      alvo populacional <b>${fmt(sim.current.populationTarget)}</b>.<br>
      <span class="online-note">Simulação antes de aplicar: nada muda até você tocar em Aplicar.</span></p>
      <div class="section-title">⚖️ Comparar políticas (estimativa)</div>
      ${sim.rows.map((r) => intelCard(
        `${r.current ? '✅ ' : ''}${escHtml(r.label)}${best && r.taxRate === best.taxRate && r.incentive === best.incentive ? ' · ⭐ melhor equilíbrio' : ''}`,
        `Impostos 🪙 ${r.taxes}/min · líquido ${r.net}/min (${r.deltaNet >= 0 ? '+' : ''}${r.deltaNet}) · `
        + `satisfação ${r.satisfaction}% (${r.deltaSatisfaction >= 0 ? '+' : ''}${r.deltaSatisfaction}) · `
        + `aprovação ${r.approval}% · alvo pop. ${fmt(r.populationTarget)}`,
        r.current ? '' : `<button data-policy-apply="${r.taxRate}|${r.incentive}">Aplicar esta política</button>`)).join('')}
      <div class="section-title">🕵️ Detector de desperdícios</div>
      ${a.waste.length ? a.waste.map((w) => intelCard(`⚠️ ${escHtml(w.text)}`, escHtml(w.suggestion))).join('')
        : '<p class="empty-note">Nenhum desperdício relevante detectado. 👏</p>'}
      <div class="section-title">📈 Antes/depois e efeitos no tempo</div>
      <p class="stat-rows">${trans.policyLog.slice(0, 5).map((p) =>
        `${new Date(p.t).toLocaleDateString(getLanguage())} · ${p.kind}: ${p.from} → ${p.to}`
        + (p.before ? `<br>&nbsp;&nbsp;antes: impostos ${p.before.taxes}/min, satisfação ${p.before.satisfaction}%` : '')
        + `<br>&nbsp;&nbsp;depois: impostos ${p.after.taxes}/min, satisfação ${p.after.satisfaction}%, aprovação ${p.after.approval}%`).join('<br>')
        || 'Nenhuma mudança de política registrada ainda.'}</p>
      <p class="stat-rows">${trans.snapshots.slice(-6).map((s) =>
        `${new Date(s.t).toLocaleDateString(getLanguage())}: pop. ${fmt(s.population)} · satisfação ${s.satisfaction}% · líquido ${s.net}/min · preços ${s.priceIndex} · dívida 🪙 ${fmt(s.debt)}`).join('<br>')
        || 'Indicadores históricos aparecem após algumas horas de jogo.'}</p>`;
    body.querySelectorAll('[data-policy-apply]').forEach((btn) => {
      btn.onclick = () => {
        const [tax, inc] = btn.dataset.policyApply.split('|');
        if (state.policies.taxRate !== tax) setPolicy(state, 'taxRate', tax);
        if (state.policies.incentive !== inc) setPolicy(state, 'incentive', inc);
        sfx.build(); toast('Política aplicada e registrada (antes/depois no histórico).');
        save(); updateHUD(); renderIntel();
      };
    });
    return;
  }
  if (intelTab === 'planejamento') {
    const unlocked = BUILD_ORDER.filter((type) => isUnlocked(state, type, now) && type !== 'prefeitura');
    if (!unlocked.includes(intelPlanType)) intelPlanType = unlocked[0] || 'residencia';
    const spots = scorePlacement(state, intelPlanType, now, 5);
    const def = BUILDINGS[intelPlanType];
    body.innerHTML = `
      <p class="stat-rows">Escolha o edifício e veja os melhores terrenos (afinidade, cobertura, poluição, proximidade).
      <b>Você constrói manualmente</b> — o destaque só mostra onde.</p>
      <select id="plan-type" class="intel-select">${unlocked.map((type) =>
        `<option value="${type}" ${type === intelPlanType ? 'selected' : ''}>${BUILDINGS[type].emoji} ${BUILDINGS[type].name} · 🪙 ${fmt(placementCost(state, type))}</option>`).join('')}</select>
      <div class="section-title">📍 Melhores terrenos para ${def.emoji} ${def.name}</div>
      ${spots.length ? spots.map((s, i) => intelCard(
        `${i === 0 ? '🥇' : '📍'} Terreno (${s.x}, ${s.y}) · ${escHtml(s.regionName)} · nota ${s.score}/100`,
        escHtml(s.reasons.join(' · ') || 'terreno equilibrado'),
        `<button data-plan-spot="${s.x}|${s.y}">Ver no mapa e posicionar</button>`)).join('')
        : '<p class="empty-note">Nenhum terreno livre em região desbloqueada para este edifício.</p>'}
      <div class="section-title">🗺️ Cobertura e zonas</div>
      ${a.coverage.perRegion.map((r) => `<p class="stat-rows">${r.emoji} <b>${r.name}</b> ${r.unlocked ? '' : '🔒'} ·
        pop. ${fmt(r.population)} · ${r.buildings} edifícios${r.worstService && r.population ? ` · serviço mais fraco: ${r.worstService.k} ${r.worstService.pct}%` : ''}</p>`).join('')}
      ${a.coverage.inadequate.length ? `<p class="stat-rows">⚠️ Zonas inadequadas:<br>${a.coverage.inadequate.map(escHtml).join('<br>')}</p>` : ''}
      <p class="stat-rows">🧭 ${escHtml(a.coverage.expansionSuggestion)}</p>`;
    $('plan-type').onchange = (e) => { intelPlanType = e.target.value; renderIntel(); };
    body.querySelectorAll('[data-plan-spot]').forEach((btn) => {
      btn.onclick = () => {
        const [x, y] = btn.dataset.planSpot.split('|').map(Number);
        startPlacingAt(intelPlanType, x, y);
      };
    });
    return;
  }
  if (intelTab === 'logistica') {
    const d = a.logistics;
    body.innerHTML = `
      <p class="stat-rows">🚚 Frota <b>${fmt(st.logisticsCap)} unid./min</b> · fator logístico <b>${Math.round(d.logisticsFactor * 100)}%</b> ·
      depósito <b>${d.storagePct}%</b> · matéria-prima <b>${fmt(st.stock.raw)}</b> · produtos <b>${fmt(st.stock.goods)}</b></p>
      <div class="section-title">🔍 Gargalos diagnosticados</div>
      ${d.bottlenecks.length ? d.bottlenecks.map((b) => intelCard(
        `${'⚠️'.repeat(Math.min(3, Math.ceil(b.severity / 2)))} ${escHtml(b.text)}`,
        `<b>Otimização:</b> ${escHtml(b.suggestion)}`,
        b.building && isUnlocked(state, b.building, now)
          ? `<button data-log-build="${b.building}">Posicionar ${BUILDINGS[b.building].emoji} ${BUILDINGS[b.building].name}</button>` : '')).join('')
        : '<p class="empty-note">🎉 Nenhum gargalo: a cadeia flui dentro da capacidade.</p>'}
      <div class="section-title">⚖️ Manual × automação</div>
      <p class="stat-rows">${escHtml(d.manualCost)}<br>${escHtml(d.autoCost)}</p>`;
    body.querySelectorAll('[data-log-build]').forEach((btn) => {
      btn.onclick = () => {
        const spots = scorePlacement(state, btn.dataset.logBuild, Date.now(), 1);
        if (spots.length) startPlacingAt(btn.dataset.logBuild, spots[0].x, spots[0].y);
        else startPlacing(btn.dataset.logBuild);
      };
    });
    return;
  }
  if (intelTab === 'automacao') {
    const auto = state.intel.automation;
    const trans = intelTransparency(state, now);
    body.innerHTML = `
      <p class="stat-rows">Automação só roda com sua permissão, com teto e reserva.
      <b>Nunca gasta gemas.</b> Gasto de hoje: <b>🪙 ${fmt(auto.window.spent)}</b> de 🪙 ${fmt(auto.dailyCap)}.</p>
      <label class="online-check"><input type="checkbox" id="auto-enabled" ${auto.enabled ? 'checked' : ''}>
        <b>Automação geral ${auto.enabled ? 'LIGADA' : 'desligada'}</b></label>
      <div class="row-flex">
        <label>Reserva mínima 🪙<input id="auto-reserve" type="number" min="0" step="100" value="${auto.reserve}"></label>
        <label>Teto diário 🪙<input id="auto-cap" type="number" min="0" step="100" value="${auto.dailyCap}"></label>
        <button class="act-btn primary" id="auto-save-limits">Salvar limites</button>
      </div>
      <div class="section-title">Regras (liga/desliga por regra)</div>
      ${Object.values(AUTOMATION_RULES).map((r) => `
        <label class="online-check"><input type="checkbox" data-auto-rule="${r.id}" ${auto.rules[r.id] ? 'checked' : ''}>
          <b>${r.name}</b><br><span class="online-note">${r.desc}</span></label>`).join('')}
      <div class="panel-actions">
        <button class="act-btn" id="auto-run-now">▶️ Executar agora (teste)</button>
        <button class="act-btn" id="auto-undo" ${auto.undoStack.length ? '' : 'disabled'}>↩️ Desfazer última ação</button>
      </div>
      <div class="section-title">🧾 Histórico e transparência</div>
      <p class="stat-rows">${trans.permissions.map(escHtml).join('<br>')}</p>
      <p class="stat-rows">${trans.history.slice(0, 15).map((h) =>
        `${new Date(h.t).toLocaleString(getLanguage())} · ${escHtml(h.text)}`).join('<br>')
        || 'Nenhuma decisão automatizada ou recomendação registrada ainda.'}</p>`;
    $('auto-enabled').onchange = (e) => { updateAutomation(state, { enabled: e.target.checked }, Date.now()); save(); renderIntel(); };
    $('auto-save-limits').onclick = () => {
      updateAutomation(state, { reserve: Number($('auto-reserve').value), dailyCap: Number($('auto-cap').value) }, Date.now());
      toast('Limites de automação salvos.'); save(); renderIntel();
    };
    body.querySelectorAll('[data-auto-rule]').forEach((chk) => {
      chk.onchange = () => {
        updateAutomation(state, { rules: { [chk.dataset.autoRule]: chk.checked } }, Date.now());
        save(); renderIntel();
      };
    });
    $('auto-run-now').onclick = () => {
      const r = runAutomation(state, Date.now(), { force: true });
      toast(r.actions.length ? `Automação: ${r.actions.length} ação(ões) executada(s).` : 'Automação: nada a fazer agora.');
      save(); updateHUD(); renderIntel();
    };
    $('auto-undo').onclick = () => {
      const r = undoAutomation(state, Date.now());
      toast(r.ok ? `Desfeito: ${r.undone}` : r.error);
      save(); updateHUD(); renderIntel();
    };
    return;
  }
  // mundo: concorrentes simuladas, personagens, eventos
  const ranking = competitorRanking(state, now);
  body.innerHTML = `
    <p class="stat-rows">🌐 Demanda externa <b>${Math.round(state.intel.world.demandIndex * 100)}%</b>.
    As cidades abaixo marcadas <b>(simulada)</b> são cidades simuladas offline sob as mesmas regras-base —
    <b>não são jogadores reais</b> (ranking online de verdade fica no painel Online).</p>
    <div class="section-title">🏆 Ranking local (suas cidades × cidades simuladas)</div>
    ${ranking.map((c, i) => intelCard(
      `${i + 1}. ${c.emoji} ${escHtml(c.name)}${c.simulated ? ' <small>(simulada)</small>' : ' <small>(sua)</small>'}`,
      `Pop. ${fmt(c.population)} · ${c.buildings} edifícios · satisfação ${c.satisfaction}% · patrimônio 🪙 ${fmt(c.patrimony)}`
      + (c.simulated ? `<br>Relação ${c.relation}${c.agreement ? ' · 🤝 acordo ativo' : ''} · ${escHtml(c.desc || '')}` : '')
      + (c.offer ? `<br><b>Oferta:</b> ${c.offer.kind === 'buy' ? 'comprar de você' : 'vender para você'} ${c.offer.qty} produtos por 🪙 ${fmt(c.offer.total)}.` : ''),
      c.simulated ? `${c.offer ? `<button data-offer-accept="${c.id}">✅ Aceitar oferta</button><button data-offer-decline="${c.id}">Recusar</button>` : ''}
        ${c.agreement ? '' : `<button data-agreement="${c.id}">🤝 Propor acordo${c.relation >= 2 ? ' (grátis)' : ' · 🪙 1.000'}</button>`}` : '')).join('')}
    <div class="section-title">🎭 Personagens da cidade</div>
    ${a.characters.map((ch) => intelCard(
      `${ch.emoji} ${escHtml(ch.name)} · relação ${ch.relation} · ${escHtml(ch.mood)}`,
      `<i>${escHtml(ch.personality)}</i><br><b>Objetivo:</b> ${escHtml(ch.goal)}<br>“${escHtml(ch.reaction)}”`
      + (ch.history.length ? `<br><span class="online-note">Histórico: ${ch.history.map((h) => escHtml(h.key)).join(' · ')}</span>` : ''))).join('')}
    <div class="section-title">📰 Eventos contextuais recentes</div>
    <p class="stat-rows">${intelTransparency(state, now).eventsHistory.slice(0, 8)
      .map((e) => `${new Date(e.t).toLocaleDateString(getLanguage())} · ${escHtml(e.id)} → ${escHtml(e.optionId)}`).join('<br>')
      || 'Nenhum evento contextual ainda: eles nascem do estado real da cidade (desemprego, poluição, caixa, turismo…).'}</p>`;
  body.querySelectorAll('[data-offer-accept]').forEach((btn) => {
    btn.onclick = () => {
      const r = acceptCompetitorOffer(state, btn.dataset.offerAccept, Date.now());
      toast(r.ok ? 'Oferta aceita! 🤝' : r.error);
      if (r.ok) sfx.coin(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
  });
  body.querySelectorAll('[data-offer-decline]').forEach((btn) => {
    btn.onclick = () => { declineCompetitorOffer(state, btn.dataset.offerDecline, Date.now()); save(); renderIntel(); };
  });
  body.querySelectorAll('[data-agreement]').forEach((btn) => {
    btn.onclick = () => {
      const r = proposeAgreement(state, btn.dataset.agreement, Date.now());
      toast(r.ok ? 'Acordo assinado! Demanda externa +2%.' : r.error);
      if (r.ok) sfx.build(); else sfx.error();
      save(); updateHUD(); renderIntel();
    };
  });
}
function startPlacingAt(type, x, y) {
  closeSheets();
  placing = { type, x, y, valid: false, moveId: null, rotation: 0 };
  intelHighlight = [{ x, y, size: BUILDINGS[type].size }];
  refreshGhost();
  const c = isoToWorld(x + BUILDINGS[type].size / 2, y + BUILDINGS[type].size / 2);
  camera.x = (canvas._w || 390) / 2 - c.x * camera.zoom;
  camera.y = (canvas._h || 700) * 0.46 - c.y * camera.zoom;
  clampCamera();
  $('place-text').textContent = `📍 Terreno sugerido pela análise: ${BUILDINGS[type].emoji} ${BUILDINGS[type].name} — toque para ajustar, você confirma.`;
  $('place-confirm').textContent = placementCost(state, type) === 0
    ? '✅ Construir grátis' : `✅ Construir · 🪙 ${fmt(placementCost(state, type))}`;
  $('placebar').className = 'show';
}
let intelEventShownFor = null;
function checkIntelEvent() {
  const pending = state.intel && state.intel.events && state.intel.events.pending;
  if (!pending) { intelEventShownFor = null; return; }
  if ($('modal-crisis').classList.contains('open')) return;
  const key = pending.id + pending.startedAt;
  if (intelEventShownFor === key) return;
  const event = INTEL_EVENTS.find((e) => e.id === pending.id);
  if (!event) return;
  const character = CHARACTERS.find((c) => c.id === event.character) || CHARACTERS[0];
  intelEventShownFor = key;
  $('crisis-emoji').textContent = event.emoji;
  $('crisis-title').textContent = event.title;
  $('crisis-desc').textContent = `${character.name}: ${event.desc}`;
  const box = $('crisis-options');
  box.innerHTML = '';
  for (const option of event.options) {
    const btn = document.createElement('button');
    btn.textContent = option.label
      + (option.coins ? ` (${option.coins > 0 ? '+' : '−'}🪙 ${fmt(Math.abs(option.coins))})` : '');
    btn.onclick = () => {
      const r = resolveIntelEvent(state, option.id, Date.now());
      if (r.ok) { closeModal('modal-crisis'); sfx.build(); toast('Decisão registrada, prefeito! 🧠'); save(); updateHUD(); }
      else { sfx.error(); toast(r.error); }
    };
    box.appendChild(btn);
  }
  openModal('modal-crisis');
}


// ---------- Fase 9: Painel Global (civilizações, eras e mundo) ----------
let worldTab = 'vivo';
let worldHistoryFilter = 'todas';
let worldTradeForm = { civId: 'porto_claro', productId: 'goods', qty: 50, direction: 'export' };
const WORLD_TABS = [
  ['vivo', '🌍 Mundo vivo'], ['resumo', '🏠 Resumo local'], ['civilizacoes', '👑 Civilizações'],
  ['autonomas', '🏳️ Civilizações autônomas'], ['ecossistemas', '🌿 Ecossistemas'],
  ['sociedade17', '👥 Sociedade & cultura'], ['futuro18', '🚀 Futuro'],
  ['universo19', '🌌 Universo'], ['expansao20', '🗺️ Expansão cósmica'],
  ['posplanetaria21', '🌌 Pós-planetária'],
  ['megaconstrucoes22', '🏗️ Megaconstruções'],
  ['fenomenos23', '🔭 Fenômenos & ciência'],
  ['governanca24', '🏛️ Governança cósmica'],
  ['regioes25', '🕸️ Regiões & redes'],
  ['tempo26', '🌠 Tempo universal'],
  ['autonomia27', '🤖 Autonomia'],
  ['universal28', '🌌 Universal'],
  ['consolidacao29', '🧩 Consolidação'],
  ['eras', '🌅 Eras & Ciência'], ['cultura', '🎭 Cultura & IDH'],
  ['diplomacia', '🤝 Diplomacia'], ['mercado', '🌐 Mercado'],
  ['ambiente', '🌿 Ambiente'], ['projetos', '🏗️ Projetos & Espaço'],
  ['espaco', '🚀 Espaço'], ['cosmico', '🌌 Cósmico'],
  ['historia', '📜 História'],
];
function openWorld(tab) {
  if (tab) worldTab = tab;
  renderWorld();
  openSheet('sheet-world');
}
function worldCard(title, body, actions) {
  return `<div class="manager-card"><div class="head"><div><div class="name">${title}</div>`
    + `<div class="desc">${body}</div></div></div>`
    + `${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}
function worldAct(result, successMsg) {
  if (result && result.ok) { sfx.build(); if (successMsg) toast(successMsg); }
  else { sfx.error(); toast((result && result.error) || 'Não foi possível.'); }
  save(); updateHUD(); renderWorld();
}
function worldMapSvg(panel) {
  const relColor = (rel) => rel >= 40 ? '#2b8a3e' : rel >= 10 ? '#74c69d'
    : rel > -10 ? '#fab005' : rel > -40 ? '#f08c00' : '#e03131';
  const markers = panel.civs.map((civ) => {
    const x = civ.mapX; const y = civ.mapY * 0.72;
    return `<g><circle cx="${x}" cy="${y}" r="3.4" fill="${civ.color}" stroke="${relColor(civ.diplomacy.relation)}" stroke-width="1.4"/>`
      + `<text x="${x}" y="${y + 1.2}" font-size="3.4" text-anchor="middle">${civ.emoji}</text>`
      + `<text x="${x}" y="${y + 7}" font-size="3.1" text-anchor="middle" fill="#1b3a2a" font-weight="bold">${escHtml(civ.capital)}</text>`
      + `<text x="${x}" y="${y + 10.4}" font-size="2.5" text-anchor="middle" fill="#456">(simulada) · relação ${Math.round(civ.diplomacy.relation)}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 74" style="width:100%;height:auto;background:linear-gradient(#a5d8ff,#d3f9d8);border-radius:14px" role="img" aria-label="Mapa mundial estilizado com as civilizações simuladas">
    <ellipse cx="26" cy="26" rx="24" ry="15" fill="#8ce99a"/>
    <ellipse cx="58" cy="20" rx="26" ry="13" fill="#69db7c"/>
    <ellipse cx="76" cy="52" rx="22" ry="15" fill="#8ce99a"/>
    <ellipse cx="34" cy="56" rx="20" ry="12" fill="#69db7c"/>
    <path d="M8 44 Q30 36 50 44 T94 40" stroke="#4dabf7" stroke-width="2.4" fill="none" opacity="0.7"/>
    <g><circle cx="48" cy="36" r="4" fill="#ffd43b" stroke="#e8590c" stroke-width="1.6"/>
    <text x="48" y="37.4" font-size="4" text-anchor="middle">👑</text>
    <text x="48" y="29.5" font-size="3.2" text-anchor="middle" fill="#7a3b00" font-weight="bold">Você 👑</text></g>
    ${markers}
  </svg>
  <p class="online-note">Mapa estilizado: anel verde = relação boa, vermelho = guerra comercial abstrata. `
  + `As civilizações marcadas <b>(simulada)</b> são simuladas offline — <b>não são jogadores reais</b>.</p>`;
}
// ---------- Fase 15: civilizações autônomas (espelho offline) ----------
let civ15Selected = 'porto_claro';
let civ15ChronologyFilter = '';
function civSparkline(series, field, label) {
  const points = (series || []).map((s) => Number(s[field])).filter(Number.isFinite);
  if (points.length < 2) {
    return `<p class="online-note">${label}: série ainda curta (amostra a cada 30 dias simulados).</p>`;
  }
  const min = Math.min(...points); const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, i) => `${(i / (points.length - 1)) * 118 + 1},${30 - ((p - min) / span) * 26}`).join(' ');
  return `<svg viewBox="0 0 120 34" preserveAspectRatio="none" style="width:100%;height:44px" role="img" aria-label="Gráfico de ${label}">
    <polyline points="${coords}" fill="none" stroke="#1971c2" stroke-width="2"/></svg>
    <span class="online-note">${label}: mín ${fmt(min)} · máx ${fmt(max)} · atual ${fmt(points[points.length - 1])}</span>`;
}
function renderCivilizations(body, now) {
  const panel = civilizationsPanel(state, now);
  const civ = panel.civs.find((c) => c.id === civ15Selected) || panel.civs[0];
  const chronology = panel.chronology
    .filter((e) => !civ15ChronologyFilter || e.category === civ15ChronologyFilter)
    .slice(0, 30);
  let html = `<p class="stat-rows">🏳️ <b>Civilizações autônomas</b> — dia ${fmt(panel.day)} · ano ${panel.year} do espelho offline.<br>
    <span class="online-note">${escHtml(panel.honestyNote)}</span><br>
    Suas propostas aceitas: <b>${panel.counters.proposalsAccepted}</b> · tratados: <b>${panel.counters.treaties}</b>
    · projetos conjuntos concluídos: <b>${panel.counters.jointCompleted}</b></p>
    <div class="section-title">🌍 As 6 civilizações (simuladas)</div>
    ${panel.civs.map((c) => `<div class="manager-card"><div class="head">
      <div>${c.flagSvg}</div>
      <div><div class="name">${c.emoji} ${escHtml(c.name)} <small>(simulada)</small></div>
      <div class="desc">${c.personalityEmoji} <b>${escHtml(c.personalityName)}</b> · capital ${escHtml(c.capital)}
      · 👥 ${fmt(c.population)} · relação com você <b>${c.relationWithYou}</b><br>
      ${c.goal.emoji} Objetivo: <b>${escHtml(c.goal.name)}</b> (${Math.round(c.goal.progressPct)}%)
      · 🏦 tesouro 🪙 ${fmt(c.treasury)}${c.debt ? ` · dívida 🪙 ${fmt(c.debt)}` : ''}
      · 🪐 ${c.colonies.length} colônia(s)${c.crisis ? ` · ⚠️ crise ${escHtml(c.crisis.kind)}` : ''}</div></div></div>
      <div class="actions"><button data-civ15-select="${c.id}" class="${c.id === civ.id ? 'primary' : ''}">🔎 Detalhes</button></div>
    </div>`).join('')}`;
  html += `<div class="section-title">${civ.emoji} ${escHtml(civ.name)} em detalhe (simulada)</div>
    <p class="stat-rows">${civ.flagSvg}<br><i>${escHtml(civ.history)}</i><br>
    🏛️ Governo: <b>${escHtml(civ.political)}</b> · líder: <b>${escHtml(civ.leaders[0].name)}</b>
    · 🗺️ território ${fmt(civ.territoryKm2)} km² · cidades: ${civ.cities.map(escHtml).join(', ')}<br>
    🎭 Cultura: ${civ.traits.map(escHtml).join(', ')} · idioma ${escHtml(civ.language)}
    · moeda ${escHtml(civ.currency.name)} ${civ.currency.symbol}<br>
    💰 Economia ${Math.round(civ.economy)} · 🏗️ infraestrutura ${Math.round(civ.infrastructure)}
    · 🔬 tecnologia ${Math.round(civ.technology)} · 🎭 cultura ${Math.round(civ.culture)}
    · ⚓ comércio ${Math.round(civ.trade)} · 😊 aprovação ${Math.round(civ.approval)}%<br>
    🏦 Tesouro 🪙 ${fmt(civ.treasury)} · dívida 🪙 ${fmt(civ.debt)} · imposto ${Math.round(civ.taxRate * 100)}%
    · reputação ${Math.round(civ.reputation)}<br>
    📦 Estoques: ${Object.entries(civ.stocks).map(([k, v]) => `${escHtml(k)} ${fmt(v)}`).join(' · ')}<br>
    👥 Sociedade: emprego ${Math.round(civ.society.employment)}% · desemprego ${Math.round(civ.society.unemployment)}%
    · educação ${Math.round(civ.society.education)} · saúde ${Math.round(civ.society.health)}
    · desigualdade ${Math.round(civ.society.inequality)} · qualidade de vida ${Math.round(civ.society.qol)}
    · migração líquida/dia ${fmt(civ.society.migrationNet)}<br>
    ${civ.goal.emoji} <b>Objetivo estratégico:</b> ${escHtml(civ.goal.name)} — ${Math.round(civ.goal.progressPct)}%
    (concluídos: ${civ.goal.completedCount || 0})${civ.goal.adapted ? ' · adaptado por crise/dívida' : ''}<br>
    🪐 Colônias planetárias: ${civ.colonies.length
      ? civ.colonies.map((col) => `${escHtml(col.name)} (${fmt(col.population)} hab.)`).join(', ')
      : 'nenhuma ainda (exige tecnologia e tesouro reais)'}<br>
    <span class="online-note">Relações: ${civ.relations.map((r) => `${escHtml(r.name)} ${r.score}${r.treaties.length ? ` [${r.treaties.join(', ')}]` : ''}`).join(' · ')}</span></p>
    ${needBar(`🎯 ${escHtml(civ.goal.name)}`, civ.goal.progressPct)}
    ${civSparkline(civ.series, 'economy', 'Economia')}
    ${civSparkline(civ.series, 'qol', 'Qualidade de vida')}
    <div class="section-title">👑 Lideranças</div>
    <p class="stat-rows">${civ.leaders.map((l) => `${escHtml(l.title)}: <b>${escHtml(l.name)}</b>`).join('<br>')}</p>
    <div class="section-title">🧭 Decisões recentes</div>
    <p class="stat-rows">${civ.decisions.length
      ? civ.decisions.map((d) => `Dia ${fmt(d.day)} · ${escHtml(d.detail)}`).join('<br>')
      : 'Sem decisões registradas ainda — elas acontecem em ciclos semanais.'}</p>`;
  html += `<div class="section-title">🤝 Enviar proposta para ${escHtml(civ.name)}</div>
    <label class="field-label">Tipo de proposta</label>
    <select class="online-input" id="civ15-proposal-kind">${Object.entries(panel.proposalKinds)
      .map(([id, label]) => `<option value="${id}">${escHtml(label)}</option>`).join('')}</select>
    <label class="field-label">Valor (só p/ ajuda, em moedas)</label>
    <input class="online-input" id="civ15-proposal-amount" type="number" min="0" value="10000">
    <div class="panel-actions"><button class="act-btn primary" id="civ15-propose">Enviar proposta</button></div>
    <p class="online-note">A resposta segue regras: personalidade, relação, reputação e interesses reais
    (tesouro/estoques). Ajuda transfere moedas de verdade.</p>
    ${panel.proposals.length ? `<p class="stat-rows">${panel.proposals.slice(0, 5)
      .map((p) => `${p.status === 'accepted' ? '✅' : '❌'} ${escHtml(panel.proposalKinds[p.kind] || p.kind)} — ${escHtml(p.response)}`).join('<br>')}</p>` : ''}
    <div class="section-title">🏗️ Projeto conjunto com ${escHtml(civ.name)}</div>
    <label class="field-label">Tipo</label>
    <select class="online-input" id="civ15-joint-kind">${Object.entries(panel.jointKinds)
      .map(([id, label]) => `<option value="${id}">${escHtml(label)}</option>`).join('')}</select>
    <label class="field-label">Título</label>
    <input class="online-input" id="civ15-joint-title" maxlength="80" placeholder="Ex.: Corredor comercial conjunto">
    <label class="field-label">Meta (moedas; a civilização entra com até metade do tesouro dela)</label>
    <input class="online-input" id="civ15-joint-goal" type="number" min="1000" value="200000">
    <div class="panel-actions"><button class="act-btn primary" id="civ15-joint-create">Propor projeto conjunto</button></div>
    ${panel.jointProjects.map((project) => {
      const funded = project.fundedPlayer + project.fundedCiv;
      return `<div class="manager-card"><div class="head"><div>
        <div class="name">${escHtml(project.title)} · ${escHtml(panel.jointKinds[project.kind] || project.kind)}</div>
        <div class="desc">Status <b>${escHtml(project.status)}</b> · meta 🪙 ${fmt(project.goalCoins)}
        · financiado 🪙 ${fmt(funded)} (você 🪙 ${fmt(project.fundedPlayer)} · civilização 🪙 ${fmt(project.fundedCiv)})</div></div></div>
        ${project.status === 'open' ? `<div class="actions">
          <button data-civ15-joint-contribute="${project.id}">Contribuir 🪙 50 mil (escrow)</button>
          <button data-civ15-joint-cancel="${project.id}">Cancelar e devolver escrow</button></div>` : ''}
      </div>`;
    }).join('')}
    <div class="section-title">📜 Cronologia do universo (só eventos reais)</div>
    <label class="field-label">Filtrar por categoria</label>
    <select class="online-input" id="civ15-chronology-filter">
      <option value="">Todas</option>
      ${['diplomacia', 'lideranca', 'objetivo', 'colonizacao', 'sociedade', 'projeto']
        .map((cat) => `<option value="${cat}" ${civ15ChronologyFilter === cat ? 'selected' : ''}>${cat}</option>`).join('')}
    </select>
    <p class="stat-rows">${chronology.length
      ? chronology.map((e) => `Ano ${e.year} · dia ${fmt(e.day)} · <b>${escHtml(e.title)}</b><br><span class="online-note">${escHtml(e.body)}</span>`).join('<br>')
      : 'Nenhum evento nesta categoria ainda.'}</p>`;
  body.innerHTML = html;
  body.querySelectorAll('[data-civ15-select]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); civ15Selected = btn.dataset.civ15Select; renderWorld(); };
  });
  $('civ15-propose').onclick = () => {
    const result = proposeToCivilization(state, civ.id,
      $('civ15-proposal-kind').value,
      Number($('civ15-proposal-amount').value) || 0, Date.now());
    worldAct(result, result.ok ? result.response : null);
  };
  $('civ15-joint-create').onclick = () => {
    const result = createJointProjectLocal(state, civ.id,
      $('civ15-joint-kind').value, $('civ15-joint-title').value,
      Number($('civ15-joint-goal').value) || 0, Date.now());
    worldAct(result, result.ok ? 'Projeto conjunto aberto com escrow dos dois lados! 🤝' : null);
  };
  body.querySelectorAll('[data-civ15-joint-contribute]').forEach((btn) => {
    btn.onclick = () => worldAct(
      contributeJointLocal(state, btn.dataset.civ15JointContribute, 50000, Date.now()),
      'Contribuição registrada em escrow.');
  });
  body.querySelectorAll('[data-civ15-joint-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(
      cancelJointLocal(state, btn.dataset.civ15JointCancel, Date.now()),
      'Projeto cancelado; escrow devolvido aos dois lados.');
  });
  $('civ15-chronology-filter').onchange = (event) => {
    civ15ChronologyFilter = event.target.value; renderWorld();
  };
}

// ---------- Fase 16: ecossistemas/biodiversidade/clima (offline) ----------
let eco16Region = 'vale_central';
function renderEcosystems(body, now) {
  const panel = ecosystemsPanel(state, now);
  const region = panel.regions.find((r) => r.id === eco16Region)
    || panel.regions[0];
  const idx = panel.indices;
  let html = `<p class="stat-rows">🌿 <b>Ecossistemas e equilíbrio ambiental</b>
    — dia ${fmt(panel.day)} · ano ${panel.year} · estação: <b>${escHtml(panel.season.name)}</b>
    · anomalia climática <b>${idx.climateAnomaly >= 0 ? '+' : ''}${idx.climateAnomaly}°C</b> (simulada)<br>
    <span class="online-note">${escHtml(panel.honestyNote)}</span></p>
    <div class="section-title">📊 Relatório ambiental</div>
    ${needBar('🦋 Biodiversidade média', idx.biodiversity)}
    ${needBar('🌬️ Qualidade do ar', idx.air)}
    ${needBar('💧 Água', idx.water)}
    ${needBar('🌱 Solo', idx.soil)}
    ${needBar('🌳 Cobertura vegetal', idx.vegetation)}
    ${needBar('🏭 Emissões (menor é melhor)', idx.emissions)}
    ${needBar('♻️ Sustentabilidade', idx.sustainability)}
    ${needBar('🛡️ Áreas protegidas (média)', idx.protectedShare)}
    <p class="stat-rows">Recursos naturais: <b>${Math.round(idx.resources)}/100</b>
    · renováveis: <b>${Math.round(idx.renewableShare)}%</b>
    · saúde média dos ecossistemas: <b>${Math.round(idx.health)}/100</b><br>
    <b>Causas:</b> ${panel.causes.map(escHtml).join(' ')}</p>
    ${civSparkline(panel.series, 'biodiversity', 'Biodiversidade (histórico)')}
    ${civSparkline(panel.series, 'sustainability', 'Sustentabilidade (histórico)')}
    <p class="stat-rows">🏙️ <b>Impacto das suas cidades:</b> poluição
    <b>${Math.round(panel.playerPressure.pollution)}</b> · emissões
    <b>${Math.round(panel.playerPressure.emissions)}</b> · uso de água
    <b>${Math.round(panel.playerPressure.waterUse)}</b> · desmatamento
    <b>${Math.round(panel.playerPressure.deforestation)}</b> · resíduos
    <b>${Math.round(panel.playerPressure.waste)}</b> · ocupação urbana
    <b>${Math.round(panel.playerPressure.urbanShare)}%</b><br>
    Consequências limitadas: satisfação ${panel.derived.satisfaction >= 0 ? '+' : ''}${panel.derived.satisfaction}
    · saúde ${panel.derived.health >= 0 ? '+' : ''}${panel.derived.health}
    · agricultura ×${panel.derived.agriculture} · turismo ×${panel.derived.tourism}
    ${panel.derived.econLimitPct ? `· limite econômico local das áreas protegidas: −${panel.derived.econLimitPct}%` : ''}</p>`;
  if (panel.pendingEvent) {
    const ev = panel.pendingEvent;
    html += `<div class="section-title">⚠️ Evento ambiental: ${escHtml(ev.def.name)}</div>
      <p class="stat-rows">Região: <b>${escHtml(ev.regionName)}</b> — condição real da simulação.
      Escolha a resposta:</p>
      <div class="panel-actions">${ev.def.options.map((o) =>
        `<button class="act-btn" data-eco16-event="${o.id}">${escHtml(o.label)}${o.coins ? ` (🪙 ${fmt(-o.coins)})` : ''}</button>`).join('')}</div>`;
  }
  html += `<div class="section-title">🗺️ Ecossistemas por região</div>
    ${panel.regions.map((r) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${r.emoji} ${escHtml(r.name)}${r.owner !== 'player' ? ' <small>(civilização simulada)</small>' : ''}</div>
      <div class="desc">${escHtml(r.biome)} · 🌡️ ${r.temperature}°C · 💧 água ${Math.round(r.water)}
      · 🌳 vegetação ${Math.round(r.vegetation)} · 🦋 biodiversidade <b>${Math.round(r.biodiversity)}</b>
      · saúde <b>${Math.round(r.health)}</b> · 🛡️ protegido ${Math.round(r.protectedShare)}%<br>
      Espécies/características: ${r.species.map(escHtml).join(', ')} · riqueza agregada ≈ ${r.speciesRichness}<br>
      <span class="online-note">${r.causes.map(escHtml).join(' · ')}</span></div></div></div>
      <div class="actions"><button data-eco16-region="${r.id}" class="${r.id === region.id ? 'primary' : ''}">🔎 Detalhes</button></div>
    </div>`).join('')}`;
  html += `<div class="section-title">${region.emoji} ${escHtml(region.name)} em detalhe</div>
    <p class="stat-rows">🌡️ Temperatura <b>${region.temperature}°C</b> · umidade ${Math.round(region.humidity)}%
    · precipitação ${Math.round(region.precip)} · solo ${Math.round(region.soil)}
    · recursos ${Math.round(region.resources)} · poluição ${Math.round(region.pollution)}
    · emissões ${Math.round(region.emissions)} · ocupação urbana ${Math.round(region.urbanShare)}%<br>
    Estresses: seca ${Math.round(region.stress.drought)} · enchente ${Math.round(region.stress.flood)}
    · calor ${Math.round(region.stress.heat)}<br>
    Pressão humana: poluição ${Math.round(region.pressure.pollution)} · emissões ${Math.round(region.pressure.emissions)}
    · água ${Math.round(region.pressure.waterUse)} · desmatamento ${Math.round(region.pressure.deforestation)}
    · resíduos ${Math.round(region.pressure.waste)}</p>
    <div class="section-title">🔗 Cadeia ecológica (grupos agregados)</div>
    ${Object.entries(region.groups).map(([g, v]) =>
      needBar(region.groupLabels[g], v)).join('')}
    <p class="online-note">Vegetação alimenta herbívoros e polinizadores; predadores
    equilibram herbívoros; água limpa sustenta aquáticos/costeiros. Refúgios e
    corredores impedem colapso em cascata — tudo agregado, sem simular indivíduo a indivíduo.</p>`;
  html += `<div class="section-title">♻️ Projetos de sustentabilidade</div>
    ${panel.projects.length ? panel.projects.map((p) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(p.def.name)}</div>
      <div class="desc">${p.regionId === 'global' ? 'Global' : escHtml((panel.regions.find((r) => r.id === p.regionId) || {}).name || p.regionId)}
      · faltam <b>${Math.ceil(p.daysLeft)} dias</b> · manutenção 🪙 ${p.def.upkeepDay}/dia${p.paused ? ' · ⏸️ pausado (sem moedas p/ manutenção)' : ''}</div>
      </div></div><div class="actions"><button data-eco16-cancel="${p.id}">Cancelar projeto</button></div></div>`).join('')
      : '<p class="stat-rows">Nenhum projeto ativo. Sustentabilidade tem custo e benefício mensuráveis:</p>'}
    <label class="field-label">Projeto</label>
    <select class="online-input" id="eco16-project-kind">${panel.projectCatalog
      .map((p) => `<option value="${p.id}">${escHtml(p.name)} — 🪙 ${fmt(p.coins)} + ${p.upkeepDay}/dia · ${p.days} dias</option>`).join('')}</select>
    <label class="field-label">Região (projetos globais ignoram)</label>
    <select class="online-input" id="eco16-project-region">${panel.regions
      .map((r) => `<option value="${r.id}" ${r.id === region.id ? 'selected' : ''}>${r.emoji} ${escHtml(r.name)}</option>`).join('')}</select>
    <div class="panel-actions"><button class="act-btn primary" id="eco16-project-start">Iniciar projeto</button></div>`;
  html += `<div class="section-title">🛡️ Áreas protegidas</div>
    ${panel.protectedAreas.length ? panel.protectedAreas.map((a) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(a.def.name)} — ${escHtml(a.regionName)}</div>
      <div class="desc">+${a.def.share}% protegido · limite econômico local −${a.def.econLimitPct}%
      · manutenção 🪙 ${a.def.upkeepDay}/dia · turismo/ciência incluídos</div>
      </div></div><div class="actions"><button data-eco16-remove="${a.id}">Remover proteção</button></div></div>`).join('')
      : '<p class="stat-rows">Nenhuma área protegida criada por você ainda.</p>'}
    <label class="field-label">Tipo de proteção</label>
    <select class="online-input" id="eco16-protected-kind">${panel.protectedCatalog
      .map((p) => `<option value="${p.id}">${escHtml(p.name)} — 🪙 ${fmt(p.coins)} · +${p.share}% · limite −${p.econLimitPct}%</option>`).join('')}</select>
    <label class="field-label">Região</label>
    <select class="online-input" id="eco16-protected-region">${panel.regions
      .map((r) => `<option value="${r.id}" ${r.id === region.id ? 'selected' : ''}>${r.emoji} ${escHtml(r.name)}</option>`).join('')}</select>
    <div class="panel-actions"><button class="act-btn primary" id="eco16-protected-create">Criar área protegida</button></div>`;
  html += `<div class="section-title">🪐 Ecossistemas extraterrestres (ficção rotulada)</div>
    ${panel.planets.map((p) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${p.emoji} ${escHtml(p.name)} <small>(fictício)</small></div>
      <div class="desc">${escHtml(p.note)}<br>
      🌡️ ${p.temperature}°C · 💧 água ${Math.round(p.water)} · habitabilidade ${Math.round(p.habitability)}
      · recursos ${Math.round(p.resources)} · conhecimento ${Math.round(p.knowledge)} · estudo ${Math.round(p.studied)}%<br>
      Vida: <b>${escHtml(p.lifeStatus.replaceAll('_', ' '))}</b>${p.lifeStatus !== 'sem_vida_conhecida'
        ? ` · vegetação ${Math.round(p.vegetation)} · fauna ${Math.round(p.fauna)} · biodiversidade ${Math.round(p.biodiversity)}`
        : ' — nenhuma vida presumida'}${p.colonyPop ? ` · colônia ${fmt(p.colonyPop)} hab.` : ''}</div>
      </div></div><div class="actions"><button data-eco16-study="${p.destId}">🔭 Estudar ambiente (🪙 8.000)</button></div></div>`).join('')}`;
  html += `<div class="section-title">📜 Histórico ambiental</div>
    <p class="stat-rows">${panel.history.length
      ? panel.history.slice(0, 20).map((h) =>
        `Dia ${fmt(h.day)} · <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.detail)}</span>`).join('<br>')
      : 'Sem eventos ainda: projetos, proteções, clima e espécies aparecem aqui.'}</p>
    <p class="online-note">Projetos concluídos: ${panel.counters.projectsCompleted}
    · áreas protegidas criadas: ${panel.counters.protectedCreated}
    · eventos resolvidos: ${panel.counters.eventsResolved}
    · espécies recuperadas: ${panel.counters.speciesRecovered}
    · planetas estudados: ${panel.counters.planetsStudied}</p>`;
  body.innerHTML = html;
  body.querySelectorAll('[data-eco16-region]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); eco16Region = btn.dataset.eco16Region; renderWorld(); };
  });
  body.querySelectorAll('[data-eco16-event]').forEach((btn) => {
    btn.onclick = () => {
      const result = resolveEcoEvent(state, btn.dataset.eco16Event, Date.now());
      worldAct(result, result.ok ? result.option.note : null);
    };
  });
  $('eco16-project-start').onclick = () => {
    const result = startEcoProject(state, $('eco16-project-kind').value,
      $('eco16-project-region').value, Date.now());
    worldAct(result, result.ok ? 'Projeto de sustentabilidade iniciado! 🌿' : null);
  };
  body.querySelectorAll('[data-eco16-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(
      cancelEcoProject(state, btn.dataset.eco16Cancel, Date.now()),
      'Projeto cancelado; manutenção encerrada.');
  });
  $('eco16-protected-create').onclick = () => {
    const result = createProtectedArea(state, $('eco16-protected-kind').value,
      $('eco16-protected-region').value, Date.now());
    worldAct(result, result.ok
      ? `Área protegida criada! Limite econômico local −${result.econLimitPct}% declarado. 🛡️` : null);
  };
  body.querySelectorAll('[data-eco16-remove]').forEach((btn) => {
    btn.onclick = () => worldAct(
      removeProtectedArea(state, btn.dataset.eco16Remove, Date.now()),
      'Proteção removida (sem reembolso).');
  });
  body.querySelectorAll('[data-eco16-study]').forEach((btn) => {
    btn.onclick = () => {
      const result = studyPlanetEcosystem(state, btn.dataset.eco16Study, Date.now());
      worldAct(result, result.ok ? 'Estudo ambiental registrado! 🔭' : null);
    };
  });
}

// ---------- Fase 17: sociedade, cultura e desenvolvimento humano (offline) ----------
let hum17Civ = 'porto_claro';
function renderHuman17(body, now) {
  const panel = humanPanel(state, now);
  const i = panel.indices;
  const civ = panel.civs.find((c) => c.id === hum17Civ) || panel.civs[0];
  let html = `<p class="stat-rows">👥 <b>Sociedade avançada, cultura e desenvolvimento humano</b>
    — dia ${fmt(panel.day)} · ano ${panel.year} do espelho offline.<br>
    <span class="online-note">${escHtml(panel.honestyNote)}</span></p>
    <div class="section-title">📈 Desenvolvimento humano (composto transparente)</div>
    ${needBar('📈 Desenvolvimento humano', i.development)}
    ${needBar('🎓 Educação e conhecimento', i.education)}
    ${needBar('🏥 Saúde', i.health)}
    ${needBar('💚 Bem-estar / qualidade de vida', i.qol)}
    ${needBar('🧭 Mobilidade social', i.mobility)}
    ${needBar('🎭 Cultura e entretenimento', i.cultureVitality)}
    ${needBar('🤝 Coesão social', i.cohesion)}
    ${needBar('🗳️ Participação popular', i.participation)}
    ${needBar('🧳 Turismo e patrimônio', i.tourism)}
    ${needBar('💼 Qualidade do trabalho', i.laborQuality)}
    <p class="stat-rows">Fórmula: ${escHtml(panel.developmentFormula)}.<br>
    Expectativa de vida agregada: <b>${Math.round(panel.lifeExpectancy)} anos</b>
    · IDH existente (Fase 9): <b>${panel.idh}/100</b>
    · aprovação <b>${Math.round(i.approval)}%</b> · confiança <b>${Math.round(i.trust)}%</b>
    · desigualdade <b>${Math.round(i.inequality)}</b> (menor é melhor)
    · desemprego tecnológico <b>${Math.round(i.techUnemployment)}%</b>
    · requalificação <b>${Math.round(i.requalification)}</b><br>
    <b>Causas:</b> ${panel.causes.map(escHtml).join(' ')}</p>
    ${civSparkline(panel.series, 'development', 'Desenvolvimento humano (histórico)')}
    ${civSparkline(panel.series, 'trust', 'Confiança (histórico)')}`;
  html += `<div class="section-title">👨‍👩‍👧 Classes, grupos e comunidades</div>
    <p class="stat-rows">Classes (evoluem com moradia + mobilidade): baixa
    <b>${Math.round(panel.classes.baixa)}%</b> · média <b>${Math.round(panel.classes.media)}%</b>
    · alta <b>${Math.round(panel.classes.alta)}%</b><br>
    ${panel.communities.map((c) => `${escHtml(c.name)}: <b>${Math.round(c.satisfaction)}%</b>`).join(' · ')}</p>
    ${panel.groups.map((g) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(g.name)} · ${fmt(g.count)} moradores (${Math.round(g.share * 100)}%)</div>
      <div class="desc">Satisfação <b>${g.satisfaction}%</b> · renda ref. 🪙 ${fmt(g.incomePerDay)}/dia
      · necessidade mais cobrada: <b>${escHtml(g.topNeed || '—')}</b></div></div></div></div>`).join('')}`;
  const culture = panel.culture;
  html += `<div class="section-title">🎭 Sua identidade cultural</div>
    <p class="stat-rows">👑 <b>${escHtml(culture.name)}</b> · língua (identificador fictício):
    <b>${escHtml(culture.language)}</b> · tradição: <b>${escHtml(culture.tradition)}</b>
    · arquitetura: <b>${escHtml(culture.architecture)}</b><br>
    🎪 Festival: <b>${escHtml(culture.festival)}</b> · 🗿 monumento: <b>${escHtml(culture.monument)}</b>
    · patrimônio <b>${Math.round(culture.heritageScore)}/100</b><br>
    🍽️ Gastronomia representativa: ${escHtml(culture.gastronomy)}<br>
    🎨 Artes: ${escHtml(culture.arts)} · 🎵 música: ${escHtml(culture.music)}<br>
    🏺 Costumes: ${escHtml(culture.customs)}<br>
    Índice de cultura existente: <b>${panel.cultureIndex}/100</b> (11 áreas da Fase 9 alimentam esta simulação).</p>
    <div class="panel-actions"><button class="act-btn primary" id="hum17-festival"
      ${panel.festival.nextInDays > 0 ? 'disabled' : ''}>🎪 Celebrar festival${panel.festival.nextInDays > 0 ? ` (em ${panel.festival.nextInDays} dias)` : ''}</button></div>`;
  html += `<div class="section-title">🕊️ Crenças e filosofias (opcionais, fictícias)</div>
    <p class="stat-rows">${escHtml(panel.beliefs.note)}<br>
    Postura atual: <b>${escHtml((panel.beliefs.stances.find((s) => s.id === panel.beliefs.stance) || {}).name || panel.beliefs.stance)}</b>
    · instituições: ${escHtml(culture.institutions)}<br>
    ${panel.beliefs.catalog.map((b) => `${escHtml(b.name)}: <b>${Math.round(panel.beliefs.shares[b.id] || 0)}%</b>`).join(' · ')}
    · sem tradição: <b>${Math.round(panel.beliefs.shares.sem_tradicao || 0)}%</b></p>
    <label class="field-label">Postura cultural (livre, sem custo, sem privilégio)</label>
    <select class="online-input" id="hum17-stance">${panel.beliefs.stances
      .map((s) => `<option value="${s.id}" ${s.id === panel.beliefs.stance ? 'selected' : ''}>${escHtml(s.name)}</option>`).join('')}</select>
    <div class="panel-actions"><button class="act-btn" id="hum17-stance-apply">Aplicar postura</button></div>`;
  html += `<div class="section-title">🏗️ Investimentos sociais por área (níveis)</div>
    ${panel.investments.map((a) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(a.name)} · nível ${a.level}/5</div>
      <div class="desc">${escHtml(a.desc)}<br>Manutenção atual 🪙 ${fmt(a.upkeepDay)}/dia
      ${a.nextCost ? `· próximo nível 🪙 ${fmt(a.nextCost)}` : '· nível máximo'}</div></div></div>
      ${a.nextCost ? `<div class="actions"><button data-hum17-invest="${a.id}">Investir nível ${a.level + 1}</button></div>` : ''}
    </div>`).join('')}`;
  html += `<div class="section-title">👥 Programas sociais e culturais</div>
    ${panel.programs.length ? panel.programs.map((p) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(p.def.name)}</div>
      <div class="desc">Faltam <b>${Math.ceil(p.daysLeft)} dias</b> · manutenção 🪙 ${p.def.upkeepDay}/dia${p.paused ? ' · ⏸️ pausado (sem moedas p/ manutenção)' : ''}</div>
      </div></div><div class="actions"><button data-hum17-cancel="${p.id}">Cancelar programa</button></div></div>`).join('')
      : '<p class="stat-rows">Nenhum programa ativo. Educação, saúde, requalificação, cultura, participação e turismo têm custo e benefício mensuráveis:</p>'}
    <label class="field-label">Programa</label>
    <select class="online-input" id="hum17-program-kind">${panel.programCatalog
      .map((p) => `<option value="${p.id}">${escHtml(p.name)} — 🪙 ${fmt(p.coins)} + ${p.upkeepDay}/dia · ${p.days} dias</option>`).join('')}</select>
    <div class="panel-actions"><button class="act-btn primary" id="hum17-program-start">Iniciar programa</button></div>`;
  html += `<div class="section-title">💼 Mercado de trabalho e automação</div>
    <p class="stat-rows">Automação agregada: <b>${Math.round(panel.automation)}/100</b>
    · tecnologia substitui atividades expostas e cria profissões qualificadas;
    requalificação reduz o deslocamento.</p>
    ${panel.professions.map((p) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(p.name)} · ${Math.round(p.share)}% da força de trabalho (${fmt(p.workers)})</div>
      <div class="desc">Qualificação: ${escHtml(p.skill)} · demanda <b>${Math.round(p.demand)}/100</b>
      · salário índice <b>${Math.round(p.wage)}</b> · exposição à automação ${Math.round(p.automation * 100)}%
      · deslocados pela automação: <b>${Math.round(p.displaced)}%</b> (${fmt(p.displacedWorkers)})</div>
      </div></div></div>`).join('')}`;
  const part = panel.participation;
  html += `<div class="section-title">🗳️ Participação popular</div>
    <p class="stat-rows">Aprovação <b>${Math.round(i.approval)}%</b> · confiança <b>${Math.round(i.trust)}%</b>
    · reclamações acumuladas <b>${fmt(part.complaints)}</b><br>
    ${part.polls.length ? `Última pesquisa (dia ${fmt(part.polls[0].day)}): <b>${escHtml(panel.participation.topics[part.polls[0].topic].name)}</b> com apoio de <b>${Math.round(part.polls[0].support)}%</b> e participação de ${Math.round(part.polls[0].turnout)}%.`
      : 'Pesquisas de opinião mensais aparecem com população suficiente.'}</p>`;
  if (part.consultation) {
    html += `<div class="manager-card"><div class="head"><div>
      <div class="name">🗳️ Consulta pendente: ${escHtml(part.consultation.topicName)}</div>
      <div class="desc">Apoio <b>${Math.round(part.consultation.support)}%</b> · participação ${Math.round(part.consultation.turnout)}%.
      Adotar implanta a política por 90 dias (🪙 4.500); recusar apoio alto corrói a confiança de forma explicada.</div>
      </div></div><div class="actions">
      <button class="primary" data-hum17-consult="adopt">Adotar política</button>
      <button data-hum17-consult="reject">Não adotar</button></div></div>`;
  } else {
    html += `<label class="field-label">Abrir consulta popular (🪙 1.800)</label>
      <select class="online-input" id="hum17-topic">${Object.entries(part.topics)
        .map(([id, def]) => `<option value="${id}">${escHtml(def.name)}</option>`).join('')}</select>
      <div class="panel-actions"><button class="act-btn" id="hum17-consult-call">Abrir consulta</button></div>`;
  }
  html += part.demands.length
    ? part.demands.map((d) => `<div class="manager-card"><div class="head"><div>
        <div class="name">🤝 Demanda: ${escHtml(d.topicName)} · gravidade ${Math.round(d.severity)}</div>
        <div class="desc">${escHtml(d.community || 'Comunidade')} · aberta há ${d.ageDays} dias.
        Ignorar por muito tempo corrói a confiança aos poucos — sem punição arbitrária.</div>
        </div></div><div class="actions">
        <button class="primary" data-hum17-demand="${d.id}" data-hum17-option="investir">Investir na solução</button>
        <button data-hum17-demand="${d.id}" data-hum17-option="plano">Plano público</button>
        <button data-hum17-demand="${d.id}" data-hum17-option="dialogo">Diálogo</button></div></div>`).join('')
    : '<p class="stat-rows">Nenhuma demanda comunitária aberta.</p>';
  html += `<div class="section-title">🧳 Turismo e patrimônio</div>
    ${panel.tourism.types.map((t) => needBar(`${t.name} — ${t.desc}`, t.index)).join('')}
    <p class="stat-rows">Visitantes/dia: <b>${fmt(Math.round(panel.tourism.visitorsDay))}</b>
    · receita local/dia: <b>🪙 ${fmt(panel.tourism.revenueDay)}</b>
    · total histórico: ${fmt(panel.tourism.totalVisitors)} visitantes · 🪙 ${fmt(panel.tourism.totalRevenue)}</p>
    ${panel.tourism.routes.map((r) => `<div class="manager-card"><div class="head"><div>
      <div class="name">🧳 Rota ativa: ${escHtml(panel.tourism.types.find((t) => t.id === r.type).name)}</div>
      <div class="desc">Manutenção 🪙 22/dia incluída no orçamento social.</div></div></div>
      <div class="actions"><button data-hum17-route-remove="${r.id}">Encerrar rota</button></div></div>`).join('')}
    <label class="field-label">Nova rota turística (🪙 9.000)</label>
    <select class="online-input" id="hum17-route-type">${panel.tourism.types
      .map((t) => `<option value="${t.id}">${escHtml(t.name)}</option>`).join('')}</select>
    <div class="panel-actions"><button class="act-btn" id="hum17-route-add">Criar rota</button></div>`;
  html += `<div class="section-title">🌍 Cultura e sociedade das civilizações (simuladas)</div>
    ${panel.civs.map((c) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${c.symbol} ${escHtml(c.name)} <small>(simulada)</small> · desenvolvimento <b>${Math.round(c.development)}</b></div>
      <div class="desc">🎪 ${escHtml(c.festival)} · 🗿 ${escHtml(c.monument)} · língua ${escHtml(c.language)}<br>
      🎓 educação ${Math.round(c.education)} · 🏥 saúde ${Math.round(c.health)}
      · 🎭 cultura ${Math.round(c.culture)} · 🧳 turismo ${Math.round(c.tourism)}
      · confiança ${Math.round(c.trust)} · mobilidade ${Math.round(c.mobility)}</div></div></div>
      <div class="actions"><button data-hum17-civ="${c.id}" class="${c.id === civ.id ? 'primary' : ''}">🔎 Detalhes</button></div>
    </div>`).join('')}
    <div class="section-title">${civ.symbol} ${escHtml(civ.name)} em detalhe (simulada)</div>
    <p class="stat-rows">Capital ${escHtml(civ.capital)} · tradição ${escHtml(civ.tradition)}
    · arquitetura ${escHtml(civ.architecture)} · língua ${escHtml(civ.language)} (identificador fictício)<br>
    🎪 Festival: <b>${escHtml(civ.festival)}</b> · 🗿 monumento: <b>${escHtml(civ.monument)}</b><br>
    🍽️ Gastronomia representativa: ${escHtml(civ.gastronomy)}<br>
    🎨 Artes: ${escHtml(civ.arts)} · 🎵 música: ${escHtml(civ.music)}<br>
    🏺 Costumes: ${escHtml(civ.customs)} · patrimônio: ${escHtml(civ.heritage)}<br>
    🕊️ ${escHtml(civ.beliefName)} — ${escHtml(civ.beliefNote)}.</p>`;
  html += `<div class="section-title">📜 Histórico social e cultural</div>
    <p class="stat-rows">${panel.history.length
      ? panel.history.slice(0, 20).map((h) =>
        `Dia ${fmt(h.day)} · <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.detail)}</span>`).join('<br>')
      : 'Sem eventos ainda: programas, festivais, consultas e demandas aparecem aqui.'}</p>
    <p class="online-note">Programas concluídos: ${panel.counters.programsCompleted}
    · consultas decididas: ${panel.counters.consultations}
    · demandas resolvidas: ${panel.counters.demandsResolved}
    · festivais: ${panel.counters.festivals}
    · pesquisas de opinião: ${panel.counters.pollsHeld}</p>`;
  body.innerHTML = html;
  body.querySelectorAll('[data-hum17-invest]').forEach((btn) => {
    btn.onclick = () => worldAct(
      investHumanArea(state, btn.dataset.hum17Invest, Date.now()),
      'Investimento social aplicado! 👥');
  });
  $('hum17-program-start').onclick = () => worldAct(
    startHumanProgram(state, $('hum17-program-kind').value, Date.now()),
    'Programa social iniciado! 👥');
  body.querySelectorAll('[data-hum17-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(
      cancelHumanProgram(state, btn.dataset.hum17Cancel, Date.now()),
      'Programa cancelado; manutenção encerrada.');
  });
  $('hum17-stance-apply').onclick = () => worldAct(
    setBeliefStance(state, $('hum17-stance').value, Date.now()),
    'Postura cultural atualizada — sem privilégio nem penalidade. 🕊️');
  $('hum17-festival').onclick = () => {
    const result = celebrateFestival(state, Date.now());
    worldAct(result, result.ok ? `${result.name} celebrado! 🎪` : null);
  };
  const consultCall = $('hum17-consult-call');
  if (consultCall) consultCall.onclick = () => worldAct(
    callConsultation(state, $('hum17-topic').value, Date.now()),
    'Consulta popular aberta! 🗳️');
  body.querySelectorAll('[data-hum17-consult]').forEach((btn) => {
    btn.onclick = () => worldAct(
      decideConsultation(state, btn.dataset.hum17Consult === 'adopt', Date.now()),
      'Decisão registrada com consequência explicada. 🗳️');
  });
  body.querySelectorAll('[data-hum17-demand]').forEach((btn) => {
    btn.onclick = () => worldAct(
      respondDemand(state, btn.dataset.hum17Demand, btn.dataset.hum17Option, Date.now()),
      'Demanda comunitária respondida! 🤝');
  });
  $('hum17-route-add').onclick = () => worldAct(
    addTourismRoute(state, $('hum17-route-type').value, Date.now()),
    'Rota turística criada! 🧳');
  body.querySelectorAll('[data-hum17-route-remove]').forEach((btn) => {
    btn.onclick = () => worldAct(
      removeTourismRoute(state, btn.dataset.hum17RouteRemove, Date.now()),
      'Rota encerrada (sem reembolso).');
  });
  body.querySelectorAll('[data-hum17-civ]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); hum17Civ = btn.dataset.hum17Civ; renderWorld(); };
  });
}


// ---------- Fase 18: tecnologias do futuro (offline) ----------
let fut18Civ = 'nova_tecnica';
function renderFuture18(body, now) {
  const panel = futurePanel(state, now);
  const i = panel.indices;
  const civ = panel.civs.find((c) => c.id === fut18Civ) || panel.civs[0];
  let html = `<p class="stat-rows">🚀 <b>Tecnologias do futuro e transformação das civilizações</b>
    — dia ${fmt(panel.day)} · ano ${panel.year} do espelho offline.<br>
    <span class="online-note">${escHtml(panel.honestyNote)}</span></p>
    <div class="section-title">📈 Índice tecnológico composto</div>
    ${needBar('📈 Índice tecnológico', i.techIndex)}
    ${needBar('🤖 IA avançada supervisionada', i.ai)}
    ${needBar('🦾 Robótica', i.robotics)}
    ${needBar('🧬 Biotecnologia fictícia/abstrata', i.biotech)}
    ${needBar('💻 Computação avançada', i.computing)}
    ${needBar('⚡ Energia futura', i.energyFuture)}
    ${needBar('🏭 Indústria transformada', i.industryFuture)}
    ${needBar('🚄 Transporte avançado', i.transportFuture)}
    ${needBar('🌆 Cidades do futuro', i.urbanFuture)}
    <p class="stat-rows">Fórmula: ${escHtml(panel.techFormula)}<br>
    Automação <b>${Math.round(i.automation)}</b> · produtividade futura
    <b>${Math.round(i.productivity)}</b> · circularidade <b>${Math.round(i.circularity)}</b>
    · transformação visual <b>${Math.round(i.visualTransformation)}</b><br>
    <b>Causas:</b> ${panel.causes.map(escHtml).join(' ')}</p>
    ${civSparkline(panel.series, 'techIndex', 'Índice tecnológico (histórico)')}`;
  html += `<div class="section-title">♾️ Novas eras civilizacionais</div>
    <p class="stat-rows">Era atual: <b>${escHtml(panel.era.emoji || '')} ${escHtml(panel.era.name)}</b>
    · classificação: <b>${escHtml(panel.classification.label)}</b> (${panel.classification.score} pts)<br>
    <span class="online-note">${escHtml(panel.classification.note)}</span></p>
    ${panel.nextEra ? `<p class="stat-rows">Próxima: <b>${panel.nextEra.emoji} ${escHtml(panel.nextEra.name)}</b>
      — ${escHtml(panel.nextEra.desc)}<br>Identidade: ${escHtml(panel.nextEra.identity)}<br>
      Construções: ${panel.nextEra.constructions.map(escHtml).join(' · ')}<br>
      Tecnologias: ${panel.nextEra.technologies.map(escHtml).join(' · ')}<br>
      Recursos: ${panel.nextEra.resources.map(escHtml).join(' · ')}<br>
      Necessidades: ${panel.nextEra.needs.map(escHtml).join(' · ')}<br>
      Desafios: ${panel.nextEra.challenges.map(escHtml).join(' · ')}<br>
      Oportunidades: ${panel.nextEra.opportunities.map(escHtml).join(' · ')}</p>
      ${panel.eraConditions.map((c) => needBar(`${c.ok ? '✅' : '⏳'} ${c.label} (${fmt(c.current)}/${fmt(c.target)})`,
        Math.min(100, (c.current / Math.max(1, c.target)) * 100))).join('')}
      <div class="panel-actions"><button class="act-btn primary" id="fut18-era"
        ${panel.eraReady ? '' : 'disabled'}>🎉 Celebrar transição para a ${escHtml(panel.nextEra.name)}</button></div>`
      : '<p class="stat-rows">♾️ Era mais avançada alcançada — legado civilizacional completo.</p>'}
    ${panel.eras.map((era) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${era.emoji} ${escHtml(era.name)} ${panel.highestEra >= era.index ? '✅' : ''}</div>
      <div class="desc">${escHtml(era.desc)}<br>${escHtml(era.identity)}</div>
      </div></div></div>`).join('')}
    <div class="section-title">🎨 Transformação visual das cidades</div>
    <p class="stat-rows">Arquitetura futurista, edifícios inteligentes, transporte
    automatizado, infraestrutura avançada, ambiente integrado e distritos
    tecnológicos aparecem gradualmente. O visual clássico continua disponível.</p>
    <div class="panel-actions">
      <button class="act-btn ${panel.visualMode === 'automatico' ? 'primary' : ''}" data-fut18-visual="automatico">🌅 Automático por era</button>
      <button class="act-btn ${panel.visualMode === 'futurista' ? 'primary' : ''}" data-fut18-visual="futurista">🌌 Futurista</button>
      <button class="act-btn ${panel.visualMode === 'classico' ? 'primary' : ''}" data-fut18-visual="classico">🎨 Clássico</button>
    </div>`;
  html += `<div class="section-title">🔬 Ramos de pesquisa do futuro (gradual)</div>
    <p class="stat-rows">Pontos de pesquisa existentes: <b>${fmt(panel.sciencePoints)}</b>.
    Máximo de 3 pesquisas simultâneas; cada patamar exige era, ciência e moedas.</p>
    ${panel.branches.map((branch) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(branch.name)} · patamar ${branch.level}/5</div>
      <div class="desc">${escHtml(branch.desc)}<br>
      ${branch.level > 0 ? `Atual: <b>${escHtml(branch.tiers[branch.level - 1])}</b><br>` : ''}
      ${branch.active ? `⏳ Pesquisando <b>${escHtml(branch.nextTier)}</b>: faltam ${Math.ceil(branch.active.daysLeft)} dias${branch.active.paused ? ' · pausada (manutenção)' : ''}`
        : branch.nextTier ? `Próximo: <b>${escHtml(branch.nextTier)}</b> · 🪙 ${fmt(branch.cost.coins)} + ${branch.cost.science} pts · ~${branch.cost.days} dias · manutenção 🪙 ${branch.cost.upkeepDay}/dia`
          : 'Patamar máximo alcançado.'}</div></div></div>
      <div class="actions">${branch.active
        ? `<button data-fut18-research-cancel="${branch.id}">Cancelar pesquisa</button>`
        : branch.nextTier
          ? `<button class="primary" data-fut18-research="${branch.id}">Pesquisar patamar ${branch.level + 1}</button>` : ''}</div>
    </div>`).join('')}`;
  html += `<div class="section-title">🤖 IA avançada — você no comando</div>
    <p class="stat-rows">Assistentes administrativos, planejamento urbano,
    gestão econômica, automação industrial, administração de colônias,
    tendências, previsões e logística — por regras determinísticas, com
    motivos, histórico e desligar imediato. <b>Estratégia nunca é decidida
    sozinha.</b></p>
    ${panel.ai.permissions.map((p) => `<p class="stat-rows">• ${escHtml(p)}</p>`).join('')}
    <label class="online-check"><input type="checkbox" id="fut18-ai-enabled"
      ${panel.ai.enabled ? 'checked' : ''}> Ligar automação operacional pré-aprovada</label>
    <label class="field-label">Prioridade</label>
    <select class="online-input" id="fut18-ai-priority">${Object.entries(panel.ai.priorities)
      .map(([id, name]) => `<option value="${id}" ${panel.ai.priority === id ? 'selected' : ''}>${escHtml(name)}</option>`).join('')}</select>
    <label class="field-label">Teto operacional diário (moedas)</label>
    <input class="online-input" id="fut18-ai-cap" type="number" min="0" value="${panel.ai.dailyCap}">
    <label class="field-label">Reserva mínima (moedas)</label>
    <input class="online-input" id="fut18-ai-reserve" type="number" min="0" value="${panel.ai.reserve}">
    <label class="field-label">Custo máximo por rotina (moedas)</label>
    <input class="online-input" id="fut18-ai-maxcost" type="number" min="0" value="${panel.ai.maxOperationalCost}">
    ${Object.entries(panel.ai.domainCatalog).map(([id, def]) => `
      <label class="online-check"><input type="checkbox" data-fut18-ai-domain="${id}"
        ${panel.ai.domains[id] ? 'checked' : ''}> ${escHtml(def.name)} — ${escHtml(def.desc)}</label>`).join('')}
    <div class="panel-actions">
      <button class="act-btn primary" id="fut18-ai-save">Salvar limites da IA</button>
      <button class="act-btn" id="fut18-ai-run">▶️ Rodar rotinas operacionais agora</button>
    </div>
    <div class="section-title">💡 Recomendações com motivos (aceitar é decisão sua)</div>
    ${panel.recommendations.length ? panel.recommendations.map((rec) => `
      <div class="manager-card"><div class="head"><div>
        <div class="name">${escHtml(rec.title)} <small>· risco ${escHtml(rec.risk)}</small></div>
        <div class="desc"><b>Motivo:</b> ${escHtml(rec.reason)}<br>
        <b>Efeito esperado:</b> ${escHtml(rec.effect)}
        ${rec.costCoins ? `<br>Custo: 🪙 ${fmt(rec.costCoins)}${rec.costScience ? ` + ${rec.costScience} pts de pesquisa` : ''}` : ''}</div>
      </div></div><div class="actions">
        <button class="primary" data-fut18-rec-accept="${rec.id}">Aceitar e executar</button>
        <button data-fut18-rec-dismiss="${rec.id}">Dispensar</button>
      </div></div>`).join('')
      : '<p class="stat-rows">Nenhuma recomendação agora.</p>'}
    <div class="section-title">🌦️ Previsões e tendências</div>
    <p class="stat-rows">Confiança do modelo: <b>${panel.forecasts.confidence}%</b> ·
    ${escHtml(panel.forecasts.note)}<br>
    ${panel.forecasts.drivers.map(escHtml).join('<br>')}</p>
    ${panel.forecasts.horizons.map((h) => `<p class="stat-rows">
      Em ${h.days} dias: índice tecnológico <b>${h.techIndex}</b> ·
      energia líquida <b>${h.energyNet}</b> · deslocamento <b>${h.laborDisplacement}%</b><br>
      <span class="online-note">${escHtml(h.cashFlowNote)}</span></p>`).join('')}
    <div class="section-title">📜 Histórico da IA</div>
    <p class="stat-rows">${panel.ai.history.length
      ? [...panel.ai.history].reverse().slice(0, 16).map((h) =>
        `Dia ${fmt(h.day)} · <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.detail)}</span>`).join('<br>')
      : 'Sem ações ainda: recomendações aceitas/dispensadas e rotinas operacionais aparecem aqui.'}</p>`;
  html += `<div class="section-title">⚡ Energia futura e computação</div>
    <p class="stat-rows">Oferta <b>${Math.round(panel.energy.supply)}</b> ·
    demanda <b>${Math.round(panel.energy.demand)}</b> · perdas
    <b>${Math.round(panel.energy.losses)}</b> · líquido <b>${Math.round(panel.energy.net)}</b><br>
    Armazenamento <b>${fmt(Math.round(panel.energy.storage))}/${fmt(panel.energy.storageCap)}</b>
    · fator de atendimento <b>${Math.round(panel.energy.shortageFactor * 100)}%</b>
    (falta proporcional, sem colapso; integrada à Fase 14).</p>
    <div class="section-title">💼 Robótica, trabalho e transição justa</div>
    <p class="stat-rows">Deslocamento tecnológico <b>${Math.round(i.laborDisplacement)}%</b>
    · requalificação <b>${Math.round(panel.labor.requalifiedShare)}</b>
    · necessidade <b>${Math.round(i.requalificationNeed)}</b>
    · programa nível <b>${panel.labor.trainingLevel}/10</b><br>
    Ligado às profissões da Fase 17: automação substitui atividades expostas
    e cria demanda qualificada.</p>
    <div class="panel-actions"><button class="act-btn primary" id="fut18-workforce">
      💼 Financiar requalificação (nível ${panel.labor.trainingLevel + 1})</button></div>`;
  const groups = [
    ['robotica', '🦾 Robótica por setor'],
    ['biotecnologia', '🧬 Biotecnologia fictícia/abstrata'],
    ['computacao', '💻 Computação avançada'],
    ['energia', '⚡ Energia futura'],
    ['industria', '🏭 Indústria transformada'],
    ['transporte', '🚄 Transporte avançado'],
    ['urbanismo', '🌆 Distritos e cidades do futuro'],
  ];
  for (const [branchId, title] of groups) {
    html += `<div class="section-title">${title}</div>`
      + panel.systems.filter((s) => s.branch === branchId)
        .map((system) => `<div class="manager-card"><div class="head"><div>
          <div class="name">${escHtml(system.name)} · nível ${system.level}/5</div>
          <div class="desc">${escHtml(system.desc)}<br>
          Ramo ${escHtml(system.branchName)} patamar ${system.branchLevel}/${system.minLevel}
          · energia/dia ${system.energy || 0}
          ${system.supply ? ` · oferta +${system.supply}` : ''}
          ${system.displaced ? ` · exposição do trabalho ${Math.round(system.displaced * 100)}%` : ''}
          ${system.cost ? `<br>Próximo nível: 🪙 ${fmt(system.cost.coins)}`
            + `${Object.keys(system.cost.materials).length
              ? ` + materiais ${Object.entries(system.cost.materials)
                .map(([k, v]) => `${k} ×${v}`).join(', ')}` : ''}`
            + ` · manutenção 🪙 ${system.cost.upkeepDay}/dia` : ' · nível máximo'}
          ${system.locked ? '<br>🔒 Pesquise o ramo antes de implantar.' : ''}</div>
        </div></div>
        ${system.cost ? `<div class="actions"><button class="primary"
          data-fut18-system="${system.id}" ${system.locked ? 'disabled' : ''}>
          Implantar nível ${system.level + 1}</button></div>` : ''}
      </div>`).join('');
  }
  html += `<div class="section-title">🌍 Tecnologias das civilizações (simuladas)</div>
    ${panel.civs.map((c) => `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(c.name)} <small>(simulada)</small> · índice <b>${Math.round(c.techIndex)}</b></div>
      <div class="desc">${escHtml(c.eraName)} · 🤖 IA ${Math.round(c.ai)}
      · 🦾 robótica ${Math.round(c.robotics)} · 🧬 biotecnologia ${Math.round(c.biotech)}
      · ⚡ energia ${Math.round(c.energyFuture)} · deslocamento ${Math.round(c.laborDisplacement)}%</div>
      </div></div><div class="actions">
      <button data-fut18-civ="${c.id}" class="${c.id === civ.id ? 'primary' : ''}">🔎 Detalhes</button>
      </div></div>`).join('')}
    <p class="stat-rows"><b>${escHtml(civ.name)}</b> (${escHtml(civ.capital)}):
    ${escHtml(civ.eraName)} · índice tecnológico ${Math.round(civ.techIndex)} ·
    automação ${Math.round(civ.automation)} · circularidade ${Math.round(civ.circularity)} ·
    transformação visual ${Math.round(civ.visualTransformation)}.</p>
    <div class="section-title">📜 Histórico tecnológico</div>
    <p class="stat-rows">${panel.history.length
      ? panel.history.slice(0, 20).map((h) =>
        `Dia ${fmt(h.day)} · <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.detail)}</span>`).join('<br>')
      : 'Sem eventos ainda: pesquisas, sistemas, eras e recomendações aparecem aqui.'}</p>
    <p class="online-note">Pesquisas concluídas: ${panel.counters.researchCompleted}
    · sistemas implantados: ${panel.counters.systemsDeployed}
    · recomendações aceitas: ${panel.counters.recommendationsAccepted}
    · rotinas operacionais: ${panel.counters.automationActions}
    · eras novas: ${panel.counters.erasAdvanced}</p>`;
  body.innerHTML = html;
  const eraBtn = $('fut18-era');
  if (eraBtn) eraBtn.onclick = () => {
    const result = advanceFutureEra(state, Date.now());
    worldAct(result, result.ok ? `🎉 Nova era: ${result.era.name}!` : null);
  };
  body.querySelectorAll('[data-fut18-visual]').forEach((btn) => {
    btn.onclick = () => worldAct(
      setFutureVisualMode(state, btn.dataset.fut18Visual, Date.now()),
      'Visual das cidades atualizado.');
  });
  body.querySelectorAll('[data-fut18-research]').forEach((btn) => {
    btn.onclick = () => worldAct(
      startFutureResearch(state, btn.dataset.fut18Research, Date.now()),
      'Pesquisa do futuro iniciada! 🔬');
  });
  body.querySelectorAll('[data-fut18-research-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(
      cancelFutureResearch(state, btn.dataset.fut18ResearchCancel, Date.now()),
      'Pesquisa cancelada; patamares concluídos ficam.');
  });
  body.querySelectorAll('[data-fut18-system]').forEach((btn) => {
    btn.onclick = () => worldAct(
      deployFutureSystem(state, btn.dataset.fut18System, Date.now()),
      'Sistema do futuro implantado! 🚀');
  });
  $('fut18-workforce').onclick = () => worldAct(
    investFutureWorkforce(state, Date.now()),
    'Requalificação financiada — transição justa! 💼');
  $('fut18-ai-save').onclick = () => {
    const domains = {};
    body.querySelectorAll('[data-fut18-ai-domain]').forEach((input) => {
      domains[input.dataset.fut18AiDomain] = input.checked;
    });
    worldAct(setFutureAiControls(state, {
      enabled: $('fut18-ai-enabled').checked,
      priority: $('fut18-ai-priority').value,
      dailyCap: Number($('fut18-ai-cap').value) || 0,
      reserve: Number($('fut18-ai-reserve').value) || 0,
      maxOperationalCost: Number($('fut18-ai-maxcost').value) || 0,
      domains,
    }, Date.now()), 'Limites da IA salvos — você no comando. 🤖');
  };
  $('fut18-ai-run').onclick = () => {
    const result = runFutureAutomation(state, Date.now());
    worldAct(result, result.skipped
      ? 'Automação desligada: ligue e salve os limites primeiro.'
      : `Rotinas operacionais executadas: ${result.actions.length}.`);
  };
  body.querySelectorAll('[data-fut18-rec-accept]').forEach((btn) => {
    btn.onclick = () => worldAct(
      acceptFutureRecommendation(state, btn.dataset.fut18RecAccept, Date.now()),
      'Recomendação aceita e executada por você. ✅');
  });
  body.querySelectorAll('[data-fut18-rec-dismiss]').forEach((btn) => {
    btn.onclick = () => worldAct(
      dismissFutureRecommendation(state, btn.dataset.fut18RecDismiss, Date.now()),
      'Recomendação dispensada. 🙈');
  });
  body.querySelectorAll('[data-fut18-civ]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); fut18Civ = btn.dataset.fut18Civ; renderWorld(); };
  });
}


// ---------- Fase 10: aba 🌍 Mundo vivo (servidor, com espelho offline) ----------
// O estado global vive no servidor; aqui só mostramos o retrato recebido
// (ou o espelho local rotulado com a idade) e pedimos ações com
// idempotencyKey. Sem servidor/conta, nada é fingido: as abas locais da
// Fase 9 continuam funcionando offline do mesmo jeito.
let liveWorldState = {
  data: null, mirror: null, fromMirror: false, loading: false,
  loadedOnce: false, error: null, changes: [],
  category: '', region: '',
  trade: { resource: '', side: 'buy', qty: 10 },
  amounts: {}, prepCoins: 1000, busyKey: null, pendingKeys: {},
};
function lwArr(value) { return Array.isArray(value) ? value : []; }
function lwNum(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return escHtml(value ?? '—');
  return Number.isInteger(n) ? fmt(n) : n.toFixed(2).replace(/\.?0+$/, '');
}
function lwVal(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'number') return lwNum(Math.round(value * 10) / 10);
  if (typeof value === 'boolean') return value ? 'sim' : 'não';
  if (Array.isArray(value)) return value.map((v) => lwVal(v)).join(', ') || '—';
  if (typeof value === 'object') {
    return Object.entries(value).slice(0, 4)
      .map(([k, v]) => `${escHtml(k)}: ${lwVal(v)}`).join(' · ') || '—';
  }
  return escHtml(value);
}
function lwSparkline(history) {
  const points = lwArr(history).map(Number).filter(Number.isFinite);
  if (points.length < 2) return '<p class="online-note">Histórico de preços ainda curto para o gráfico.</p>';
  const min = Math.min(...points); const max = Math.max(...points);
  const span = max - min || 1;
  const coords = points.map((p, i) => `${(i / (points.length - 1)) * 118 + 1},${30 - ((p - min) / span) * 26}`).join(' ');
  return `<svg class="live-world-spark" viewBox="0 0 120 34" preserveAspectRatio="none" role="img"
    aria-label="Mini-gráfico do histórico de preços">
    <polyline points="${coords}" fill="none" stroke="#1971c2" stroke-width="2"/></svg>
    <span class="online-note">histórico: mín 🪙 ${lwNum(min)} · máx 🪙 ${lwNum(max)}</span>`;
}
function lwTrend(market) {
  const trend = market.trend;
  if (typeof trend === 'number' && Number.isFinite(trend)) {
    if (trend > 0) return `📈 subindo (${trend > 1 ? '+' : ''}${lwNum(trend)}${Math.abs(trend) <= 1 ? '' : '%'})`;
    if (trend < 0) return `📉 caindo (${lwNum(trend)}${Math.abs(trend) <= 1 ? '' : '%'})`;
    return '➡️ estável';
  }
  const text = String(trend || '').toLowerCase();
  if (/up|alta|sub/.test(text)) return '📈 em alta';
  if (/down|baixa|cai|queda/.test(text)) return '📉 em queda';
  if (text) return `➡️ ${escHtml(trend)}`;
  return '➡️ sem tendência informada';
}
function lwContribution(player, projectId) {
  if (!player || !player.contributions) return 0;
  const value = player.contributions[projectId];
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object') return Number(value.coins) || 0;
  return Number(value) || 0;
}
async function loadLiveWorldPanel() {
  if (liveWorldState.loading) return;
  liveWorldState.loading = true;
  if (!liveWorldState.data) {
    const mirror = liveWorldMirror();
    if (mirror) {
      liveWorldState.data = mirror.data;
      liveWorldState.mirror = mirror;
      liveWorldState.fromMirror = true;
    }
  }
  if (worldTab === 'vivo') renderWorld();
  let result;
  try {
    result = await liveWorldLoad({
      category: liveWorldState.category || undefined,
      region: liveWorldState.region || undefined,
      historyLimit: 60,
    });
  } catch {
    result = { ok: false, data: liveWorldState.data, fromMirror: liveWorldState.fromMirror,
      mirror: liveWorldState.mirror, changes: [],
      error: 'Servidor do mundo vivo indisponível agora.' };
  }
  liveWorldState.loading = false;
  liveWorldState.loadedOnce = true;
  if (result.data) {
    liveWorldState.data = result.data;
    liveWorldState.fromMirror = result.fromMirror;
    liveWorldState.mirror = result.mirror;
  }
  liveWorldState.error = result.ok ? null : result.error;
  liveWorldState.changes = result.changes || [];
  if (worldTab === 'vivo') renderWorld();
}
async function runLiveWorldAction(key, action, successMsg) {
  if (liveWorldState.busyKey) return;
  liveWorldState.busyKey = key;
  // A chave é gerada uma vez por intenção e reaproveitada em retry após
  // falha: o servidor reconhece a repetição e não duplica o efeito.
  if (!liveWorldState.pendingKeys[key]) {
    liveWorldState.pendingKeys[key] = makeIdempotencyKey(key);
  }
  const idempotencyKey = liveWorldState.pendingKeys[key];
  if (worldTab === 'vivo') renderWorld();
  let result;
  try {
    result = await liveWorldAct((client) => action(client, idempotencyKey));
  } catch {
    result = { ok: false, error: 'A ação não foi concluída. Tente de novo — a mesma chave de segurança é reaproveitada.' };
  }
  liveWorldState.busyKey = null;
  if (result.ok) {
    delete liveWorldState.pendingKeys[key];
    sfx.coin();
    const serverMsg = result.data && (result.data.message || result.data.msg);
    toast(serverMsg || successMsg, 4500);
    if (!result.adopted) {
      toast('Ação registrada no servidor. Sincronize no 🌐 Online para ver o efeito na sua cidade.', 6000);
    }
    await loadLiveWorldPanel();
  } else {
    sfx.error();
    toast(result.error || 'Não foi possível concluir a ação no mundo vivo.', 6000);
    if (worldTab === 'vivo') renderWorld();
  }
}
function renderLiveWorld(body) {
  const lw = liveWorldState;
  if (!lw.loadedOnce && !lw.loading) loadLiveWorldPanel();
  const session = liveWorldSessionInfo();
  const data = lw.data;
  const busy = !!lw.busyKey;
  const ageText = lw.mirror ? formatWorldMirrorAge(worldMirrorAge(lw.mirror, Date.now())) : '';
  const statusLine = !data
    ? (lw.loading ? '🔄 Buscando o mundo vivo no servidor…' : '📴 Sem retrato do mundo vivo neste aparelho ainda.')
    : lw.fromMirror
      ? `📴 <b>Espelho ${ageText === 'agora mesmo' ? 'de agora mesmo' : `de ${ageText.replace(/^há /, '')} atrás`}</b>`
        + ` (revisão ${lwNum(data.revision)}) — offline ou servidor indisponível; o mundo local continua nas outras abas.`
      : `🟢 <b>Atualizado agora</b> do servidor · revisão ${lwNum(data.revision)}`
        + `${lw.loading ? ' · 🔄 atualizando…' : ''}`;
  let html = `<p class="stat-rows">🌍 <b>Mundo vivo</b> — civilizações, cidades, mercados e eventos
    simulados pelo servidor, avançando mesmo com você fora do jogo. Suas ações aqui usam a
    <b>cidade sincronizada</b> e exigem conta; nada é alterado direto no estado global pelo aparelho.<br>
    ${statusLine}</p>
    <div class="panel-actions">
      <button class="act-btn primary" id="lw-refresh" ${lw.loading ? 'disabled' : ''}>🔄 Atualizar mundo</button>
      <button class="act-btn" id="lw-goto-local">🏠 Mundo local (offline)</button>
    </div>`;
  if (lw.error && data) {
    html += `<p class="stat-rows">⚠️ Não consegui atualizar agora: ${escHtml(lw.error)}
      Mostrando ${lw.fromMirror ? 'o espelho salvo' : 'o último retrato recebido'}.</p>`;
  }
  if (!data) {
    html += worldCard('📴 Mundo vivo indisponível por enquanto',
      `${session.apiUrl
        ? 'O servidor não respondeu e ainda não há espelho salvo neste aparelho.'
        : 'Nenhum servidor está configurado neste aparelho (arquivo único ou hospedagem estática). '
          + 'Informe a URL do servidor no painel 🌐 Online para ver o mundo vivo.'}<br>`
      + 'Isso não trava nada: o <b>mundo local da Fase 9</b> (civilizações simuladas offline, eras, '
      + 'diplomacia, mercado e história) continua completo nas outras abas deste painel.');
    body.innerHTML = html;
    $('lw-refresh').onclick = () => { sfx.pop(); loadLiveWorldPanel(); };
    $('lw-goto-local').onclick = () => { worldTab = 'resumo'; renderWorld(); };
    return;
  }

  const cal = data.calendar || {};
  const civs = lwArr(data.civilizations);
  const cities = lwArr(data.cities);
  const markets = lwArr(data.markets);
  const relations = lwArr(data.relations);
  const events = lwArr(data.events);
  const projects = lwArr(data.projects);
  const news = lwArr(data.news);
  const history = lwArr(data.history);
  const env = data.environment || {};
  const player = data.player || null;
  const civName = (id) => {
    const civ = civs.find((c) => String(c.id) === String(id));
    return civ ? `${civ.emoji || ''} ${escHtml(civ.name || id)}` : escHtml(id ?? '—');
  };
  const actionDisabled = busy || !session.hasToken;
  const authNote = session.hasToken ? ''
    : '<p class="stat-rows">🔐 Você está vendo o mundo sem conta. Para negociar, contribuir, '
      + 'resgatar recompensas e investir em preparo, entre no painel <b>🌐 Online</b> '
      + '(pode ser como convidado) e sincronize sua cidade.</p>';

  // Resumo primeiro: calendário, revisão e o que mudou.
  html += `<div class="section-title">📅 Calendário mundial</div>
    <p class="stat-rows">🗓️ <b>${lwNum(cal.dayOfMonth)} de ${escHtml(cal.monthName || '—')} de ${lwNum(cal.year)}</b>
    · ${escHtml(cal.seasonName || cal.season || '—')} · ciclo ${escHtml(cal.cycleName || cal.cycle || '—')}<br>
    Dia absoluto do mundo: <b>${lwNum(cal.day)}</b> · revisão <b>${lwNum(data.revision)}</b>
    ${cal.paused ? '· ⏸️ <b>calendário pausado no servidor</b>' : ''}
    ${Number(cal.pendingDays) > 0 ? `· ⏳ ${lwNum(cal.pendingDays)} dia(s) aguardando processamento` : ''}<br>
    👑 ${civs.length} civilização(ões) simulada(s) · 🏙️ ${cities.length} cidade(s) viva(s) ·
    ⚡ ${events.length} evento(s) ativo(s) · 🏗️ ${projects.filter((p) => !p.completed).length} projeto(s) global(is) em andamento</p>`;
  if (lw.changes.length) {
    html += `<div class="section-title">📰 O que mudou desde sua última visita</div>
      <p class="stat-rows">${lw.changes.map((change) => `• ${escHtml(change)}`).join('<br>')}</p>`;
  }
  html += authNote;

  // Civilizações do servidor (simuladas, rotuladas).
  html += `<div class="section-title">👑 Civilizações do servidor <small>(simuladas)</small></div>`;
  html += civs.length ? civs.map((civ) => worldCard(
    `${escHtml(civ.emoji || '👑')} ${escHtml(civ.name || civ.id)} <small>(simulada)</small>`,
    `🏙️ Capital: <b>${escHtml(civ.capital || '—')}</b> · 🗺️ ${escHtml(civ.region || '—')}`
    + `${civ.continent ? ` · ${escHtml(civ.continent)}` : ''}${civ.biome ? ` · ${escHtml(civ.biome)}` : ''}<br>`
    + `👥 População ${lwNum(civ.population)} · 🌅 era ${lwVal(civ.era)} · 😊 aprovação ${lwVal(civ.approval)}<br>`
    + `💰 Economia ${lwVal(civ.economy)} · 🏛️ governo ${lwVal(civ.government)} · 🎭 cultura ${lwVal(civ.culture)}<br>`
    + `🏗️ Infraestrutura ${lwVal(civ.infrastructure)} · 🔬 tecnologia ${lwVal(civ.technology)} · `
    + `⛏️ recursos ${lwVal(civ.resources)} · 🚢 comércio ${lwVal(civ.trade)}`
    + `${civ.objective ? `<br>🎯 Objetivo: ${escHtml(civ.objective)}` : ''}`,
  )).join('') : '<p class="empty-note">O servidor não enviou civilizações neste retrato.</p>';

  // Cidades vivas.
  const topCities = [...cities]
    .sort((a, b) => (Number(b.population) || 0) - (Number(a.population) || 0)).slice(0, 12);
  html += `<div class="section-title">🏙️ Cidades vivas${cities.length > topCities.length
    ? ` <small>(maiores ${topCities.length} de ${cities.length})</small>` : ''}</div>`;
  html += topCities.length ? topCities.map((city) => worldCard(
    `🏙️ ${escHtml(city.name || city.id)}${city.level ? ` · Nv. ${lwNum(city.level)}` : ''}`,
    `${civName(city.civId)} · 👥 ${lwNum(city.population)} · 📈 desenvolvimento ${lwVal(city.development)}`
    + ` · 🏗️ infraestrutura ${lwVal(city.infrastructure)}`
    + `${city.problems ? `<br>⚠️ Problemas: ${lwVal(city.problems)}` : ''}`
    + `${city.crisis ? `<br>🚨 Crise: ${lwVal(city.crisis)}` : ''}`
    + `${city.recovery ? `<br>🌱 Recuperação: ${lwVal(city.recovery)}` : ''}`,
  )).join('') : '<p class="empty-note">O servidor não enviou cidades neste retrato.</p>';

  // Mercados com tendência, mini-gráfico e formulário de trade.
  html += '<div class="section-title">🌐 Mercados mundiais</div>';
  html += markets.length ? markets.map((market) => worldCard(
    `${escHtml(market.emoji || '📦')} ${escHtml(market.name || market.id)}`,
    `Preço atual: <b>🪙 ${lwNum(market.price)}</b>`
    + `${market.basePrice !== undefined ? ` · base 🪙 ${lwNum(market.basePrice)}` : ''} · ${lwTrend(market)}<br>`
    + `📦 Oferta ${lwVal(market.supply)} · 🛒 demanda ${lwVal(market.demand)}`
    + lwSparkline(market.history),
  )).join('') : '<p class="empty-note">O servidor não enviou mercados neste retrato.</p>';
  if (markets.length) {
    if (!markets.some((m) => String(m.id) === String(lw.trade.resource))) {
      lw.trade.resource = markets[0].id;
    }
    const chosen = markets.find((m) => String(m.id) === String(lw.trade.resource)) || markets[0];
    const estimate = (Number(chosen.price) || 0) * Math.max(1, Number(lw.trade.qty) || 1);
    html += `<div class="section-title">🚢 Negociar no mercado mundial</div>
      <p class="stat-rows">Compra e venda usam o <b>save sincronizado</b> no servidor e exigem
      conta + sincronização. O servidor confere preço, saldo e estoque — o aparelho não decide nada.</p>
      <label class="field-label" for="lw-trade-resource">Commodity</label>
      <select id="lw-trade-resource" class="intel-select">${markets.map((market) =>
        `<option value="${escHtml(market.id)}" ${String(market.id) === String(lw.trade.resource) ? 'selected' : ''}>`
        + `${escHtml(market.emoji || '📦')} ${escHtml(market.name || market.id)} · 🪙 ${lwNum(market.price)}</option>`).join('')}</select>
      <label class="field-label" for="lw-trade-side">Operação</label>
      <select id="lw-trade-side" class="intel-select">
        <option value="buy" ${lw.trade.side === 'buy' ? 'selected' : ''}>📥 Comprar</option>
        <option value="sell" ${lw.trade.side === 'sell' ? 'selected' : ''}>📤 Vender</option>
      </select>
      <label class="field-label" for="lw-trade-qty">Quantidade</label>
      <input class="online-input" id="lw-trade-qty" type="number" min="1" value="${escHtml(lw.trade.qty)}">
      <p class="stat-rows">Estimativa pelo preço atual: <b>🪙 ${lwNum(estimate)}</b>
      (o valor final é o do servidor no momento da operação).</p>
      <div class="panel-actions"><button class="act-btn primary" id="lw-trade-execute"
        ${actionDisabled ? 'disabled' : ''}>${busy ? '⏳ Processando…' : '✅ Executar negociação'}</button></div>`;
  }

  // Relações entre civilizações.
  const topRelations = [...relations]
    .sort((a, b) => Math.abs(Number(b.score) || 0) - Math.abs(Number(a.score) || 0)).slice(0, 10);
  html += '<div class="section-title">🤝 Relações entre civilizações</div>';
  html += topRelations.length ? topRelations.map((rel) => worldCard(
    `${civName(rel.a)} ↔ ${civName(rel.b)}`,
    `Relação <b>${lwVal(rel.score)}</b>${rel.label ? ` (${escHtml(rel.label)})` : ''}`
    + `${lwArr(rel.treaties).length ? `<br>📜 Tratados: ${lwVal(rel.treaties)}` : ''}`,
  )).join('') : '<p class="empty-note">Sem relações informadas neste retrato.</p>';

  // Eventos ativos.
  html += '<div class="section-title">⚡ Eventos mundiais ativos</div>';
  html += events.length ? events.map((event) => worldCard(
    `${escHtml(event.title || event.kind || 'Evento mundial')}`,
    `${event.body ? `${escHtml(event.body)}<br>` : ''}`
    + `${event.region ? `🗺️ ${escHtml(event.region)} · ` : ''}`
    + `${event.civId ? `${civName(event.civId)} · ` : ''}`
    + `${event.severity !== undefined ? `gravidade ${lwVal(event.severity)} · ` : ''}`
    + `dia ${lwNum(event.startedDay)}${event.endsDay ? ` até o dia ${lwNum(event.endsDay)}` : ''}`,
  )).join('') : '<p class="empty-note">Nenhum evento mundial ativo agora.</p>';

  // Ambiente global.
  const envBars = [['💧 Água', env.water], ['🦋 Biodiversidade', env.biodiversity],
    ['🌳 Vegetação', env.vegetation], ['🌱 Solo', env.soil],
    ['♻️ Sustentabilidade', env.sustainability]]
    .filter(([, value]) => Number.isFinite(Number(value)));
  html += `<div class="section-title">🌿 Ambiente global</div>
    <p class="stat-rows">🌡️ Clima: <b>${lwVal(env.climate)}</b>`
    + `${env.temperature !== undefined ? ` · temperatura ${lwVal(env.temperature)}` : ''}`
    + `${env.pollution !== undefined ? ` · 🏭 poluição ${lwVal(env.pollution)}` : ''}</p>`
    + envBars.map(([label, value]) => needBar(label, Math.max(0, Math.min(100, Number(value))))).join('');

  // Projetos globais: contribuir e resgatar.
  html += '<div class="section-title">🏗️ Projetos globais</div>';
  html += projects.length ? projects.map((project) => {
    const goal = Number(project.goal) || 0;
    const progress = Number(project.progress) || 0;
    const pct = goal > 0 ? Math.min(100, (progress / goal) * 100) : (project.completed ? 100 : 0);
    const mine = lwContribution(player, project.id);
    const claimed = player && lwArr(player.claimedProjects)
      .some((id) => String(id) === String(project.id));
    let actions = '';
    if (project.completed) {
      actions = claimed
        ? '<button disabled>✅ Recompensa já resgatada</button>'
        : `<button data-lw-claim="${escHtml(project.id)}" ${actionDisabled ? 'disabled' : ''}>`
          + `🎁 Resgatar 🪙 ${lwNum(project.rewardCoins || 0)}`
          + `${project.rewardGems ? ` + 💎 ${lwNum(project.rewardGems)}` : ''}</button>`;
    } else {
      actions = `<input class="online-input" type="number" min="1"
          data-lw-amount="${escHtml(project.id)}" value="${escHtml(lw.amounts[project.id] || 1000)}"
          aria-label="Moedas para contribuir">
        <button data-lw-contribute="${escHtml(project.id)}" ${actionDisabled ? 'disabled' : ''}>`
        + `${busy ? '⏳ Processando…' : '🤝 Contribuir moedas'}</button>`;
    }
    return worldCard(
      `${project.completed ? '🏆' : escHtml(project.emoji || '🏗️')} ${escHtml(project.name || project.id)}`
      + `${project.completed ? ' · concluído' : ''}`,
      `${project.desc ? `${escHtml(project.desc)}<br>` : ''}`
      + needBar(`Progresso 🪙 ${fmt(progress)}/${fmt(goal)}`, pct)
      + `🎁 Recompensa: 🪙 ${lwNum(project.rewardCoins || 0)}`
      + `${project.rewardGems ? ` + 💎 ${lwNum(project.rewardGems)}` : ''}`
      + `${player ? `<br>Sua contribuição: <b>🪙 ${fmt(mine)}</b>` : ''}`,
      actions);
  }).join('') : '<p class="empty-note">Nenhum projeto global neste retrato.</p>';

  // Preparo para catástrofes.
  const preparedness = player ? player.preparedness : null;
  const prepLevel = preparedness && typeof preparedness === 'object'
    ? (preparedness.level ?? preparedness.value ?? preparedness.score)
    : preparedness;
  html += `<div class="section-title">🛡️ Preparo para catástrofes</div>
    <p class="stat-rows">${player
      ? `Seu nível de preparo: <b>${lwVal(prepLevel)}</b>`
        + `${preparedness && typeof preparedness === 'object' && preparedness.invested !== undefined
          ? ` · investido 🪙 ${lwNum(preparedness.invested)}` : ''}. `
      : 'Entre com sua conta para ver e aumentar seu preparo. '}`
    + `Investir moedas do save sincronizado aumenta sua proteção quando um evento mundial atingir sua região.</p>
    <label class="field-label" for="lw-prep-coins">Moedas para investir</label>
    <input class="online-input" id="lw-prep-coins" type="number" min="1" value="${escHtml(lw.prepCoins)}">
    <div class="panel-actions"><button class="act-btn primary" id="lw-prep-execute"
      ${actionDisabled ? 'disabled' : ''}>${busy ? '⏳ Processando…' : '🛡️ Investir em preparo'}</button></div>`;

  // Notícias relevantes.
  html += '<div class="section-title">📰 Notícias do mundo vivo</div>';
  html += news.length ? news.slice(0, 6).map((entry) => worldCard(
    `📰 ${escHtml(entry.title || 'Notícia mundial')}`,
    `${entry.body ? `${escHtml(entry.body)}<br>` : ''}`
    + `<span class="online-note">${entry.day !== undefined ? `dia ${lwNum(entry.day)}` : ''}`
    + `${entry.year !== undefined ? ` · ano ${lwNum(entry.year)}` : ''}`
    + `${entry.region ? ` · 🗺️ ${escHtml(entry.region)}` : ''}</span>`,
  )).join('') : '<p class="empty-note">Sem notícias neste retrato.</p>';

  // Linha do tempo mundial com filtros por categoria e região.
  const categories = [...new Set([...history, ...news, ...lwArr(data.changesSince)]
    .map((entry) => entry && entry.category).filter(Boolean).map(String))];
  if (lw.category && !categories.includes(lw.category)) categories.push(lw.category);
  const regions = [...new Set([...civs.map((civ) => civ.region),
    ...history.map((entry) => entry && entry.region)].filter(Boolean).map(String))];
  if (lw.region && !regions.includes(lw.region)) regions.push(lw.region);
  const visibleHistory = history.filter((entry) => entry
    && (!lw.category || String(entry.category) === lw.category)
    && (!lw.region || String(entry.region) === lw.region)).slice(0, 30);
  html += `<div class="section-title">📜 Linha do tempo mundial</div>
    <label class="field-label" for="lw-history-category">Categoria</label>
    <select id="lw-history-category" class="intel-select">
      <option value="" ${!lw.category ? 'selected' : ''}>📜 Todas as categorias</option>
      ${categories.map((category) => `<option value="${escHtml(category)}"
        ${lw.category === category ? 'selected' : ''}>${escHtml(category)}</option>`).join('')}
    </select>
    <label class="field-label" for="lw-history-region">Região</label>
    <select id="lw-history-region" class="intel-select">
      <option value="" ${!lw.region ? 'selected' : ''}>🗺️ Todas as regiões</option>
      ${regions.map((region) => `<option value="${escHtml(region)}"
        ${lw.region === region ? 'selected' : ''}>${escHtml(region)}</option>`).join('')}
    </select>`;
  html += visibleHistory.length ? visibleHistory.map((entry) => worldCard(
    `📜 ${escHtml(entry.title || 'Registro mundial')}`,
    `${entry.body ? `${escHtml(entry.body)}<br>` : ''}`
    + `<span class="online-note">${entry.day !== undefined ? `dia ${lwNum(entry.day)}` : ''}`
    + `${entry.year !== undefined ? ` · ano ${lwNum(entry.year)}` : ''}`
    + `${entry.category ? ` · ${escHtml(entry.category)}` : ''}`
    + `${entry.region ? ` · 🗺️ ${escHtml(entry.region)}` : ''}`
    + `${entry.civId ? ` · ${civName(entry.civId)}` : ''}</span>`,
  )).join('') : '<p class="empty-note">Nenhum registro com esses filtros neste retrato.</p>';

  body.innerHTML = html;

  $('lw-refresh').onclick = () => { sfx.pop(); loadLiveWorldPanel(); };
  $('lw-goto-local').onclick = () => { worldTab = 'resumo'; renderWorld(); };
  const tradeExecute = $('lw-trade-execute');
  if (tradeExecute) {
    const syncTradeForm = () => {
      lw.trade = {
        resource: $('lw-trade-resource').value,
        side: $('lw-trade-side').value,
        qty: Math.max(1, Math.floor(Number($('lw-trade-qty').value) || 1)),
      };
    };
    for (const id of ['lw-trade-resource', 'lw-trade-side', 'lw-trade-qty']) {
      $(id).onchange = () => { syncTradeForm(); renderWorld(); };
    }
    tradeExecute.onclick = () => {
      syncTradeForm();
      const { resource, side, qty } = lw.trade;
      runLiveWorldAction(`world-trade-${resource}-${side}-${qty}`,
        (client, idempotencyKey) => client.worldTrade({ resource, quantity: qty, side, idempotencyKey }),
        side === 'buy' ? '📥 Compra feita no mercado mundial!' : '📤 Venda feita no mercado mundial!');
    };
  }
  body.querySelectorAll('[data-lw-contribute]').forEach((btn) => {
    btn.onclick = () => {
      const projectId = btn.dataset.lwContribute;
      const input = [...body.querySelectorAll('[data-lw-amount]')]
        .find((el) => el.dataset.lwAmount === projectId);
      const coins = Math.max(1, Math.floor(Number(input && input.value) || 0));
      lw.amounts[projectId] = coins;
      runLiveWorldAction(`world-contribute-${projectId}-${coins}`,
        (client, idempotencyKey) => client.worldContribute(projectId, { coins, idempotencyKey }),
        `🤝 Contribuição de 🪙 ${fmt(coins)} registrada no projeto global!`);
    };
  });
  body.querySelectorAll('[data-lw-claim]').forEach((btn) => {
    btn.onclick = () => {
      const projectId = btn.dataset.lwClaim;
      runLiveWorldAction(`world-claim-${projectId}`,
        (client, idempotencyKey) => client.worldClaim(projectId, { idempotencyKey }),
        '🎁 Recompensa do projeto global resgatada!');
    };
  });
  const prepExecute = $('lw-prep-execute');
  if (prepExecute) {
    prepExecute.onclick = () => {
      const coins = Math.max(1, Math.floor(Number($('lw-prep-coins').value) || 0));
      lw.prepCoins = coins;
      runLiveWorldAction(`world-preparedness-${coins}`,
        (client, idempotencyKey) => client.worldPreparedness({ coins, idempotencyKey }),
        `🛡️ Preparo reforçado com 🪙 ${fmt(coins)}!`);
    };
  }
  $('lw-history-category').onchange = (event) => {
    lw.category = event.target.value; loadLiveWorldPanel();
  };
  $('lw-history-region').onchange = (event) => {
    lw.region = event.target.value; loadLiveWorldPanel();
  };
}

// ---------- Fase 19: universo vivo e história dinâmica (offline) ----------
let uni19TimelineFilter = 'todas';
let uni19TimelineQuery = '';
function renderUniverse19(body, now) {
  const p = universePanel(state, now);
  const bar = (label, value) => needBar(label, Math.round(value));
  let html = `<p class="stat-rows">🌌 <b>Universo vivo, história dinâmica e simulação civilizacional</b>
    · ano ${p.year} (dia ${fmt(p.day)}) · vitalidade média <b>${Math.round(p.global.vitality)}</b>
    · população das civilizações simuladas <b>${fmt(p.global.population)}</b>
    · ${p.historyCount} acontecimentos registrados</p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    <div class="section-title">👑 Civilizações: vitalidade, fase histórica e dimensões</div>`;
  for (const civ of p.civs) {
    html += `<div class="manager-card"><div class="head"><div>
      <div class="name">${civ.emoji} ${escHtml(civ.name)} ${civ.active ? '' : '(congelada no espelho local)'}</div>
      <div class="desc">Capital ${escHtml(civ.capital)} · 👥 ${fmt(civ.population)} · 🏙️ ${civ.cities} cidades
      · 🛰️ ${civ.colonies} colônias (${civ.autonomousColonies} autônomas) · 🏆 ${civ.achievements} registros históricos</div>
      <div class="desc"><b>${escHtml(civ.phaseName)}</b> · vitalidade <b>${Math.round(civ.vitality)}</b>
      (tendência ${civ.trend >= 0 ? '+' : ''}${civ.trend}/30d · pico ${Math.round(civ.peakVitality)} · vale ${Math.round(civ.troughVitality)})
      · mais forte ${escHtml(civ.strongest.name)} ${Math.round(civ.strongest.value)}
      · mais fraca ${escHtml(civ.weakest.name)} ${Math.round(civ.weakest.value)}
      ${civ.migrationNet ? `· migração líquida ${civ.migrationNet > 0 ? '+' : ''}${fmt(civ.migrationNet)}` : ''}</div>
      ${civ.recovery.active ? `<div class="desc">🛠️ Recuperação/reconstrução em andamento: ${Math.round(civ.recovery.progress)}% (sem destruição permanente)</div>` : ''}
      </div></div>
      ${Object.entries(p.dimensionsCatalog).map(([key, def]) => bar(def.name, civ.dimensions[key])).join('')}
      <div class="actions"><button class="act-btn" data-uni19-recovery="${civ.id}">🕊️ Ajudar recuperação (🪙 10.000)</button></div>
    </div>`;
  }
  const intel = p.intelligence;
  html += `<div class="section-title">🧠 Inteligência estratégica global</div>
    <p class="stat-rows">⚖️ Desigualdade de vitalidade: <b>${intel.inequality}</b> pontos
    · 🌡️ desequilíbrio ambiental: <b>${intel.envSpread}</b>
    · 🔬 líder tecnológico: <b>${escHtml(intel.techTrend.leader)}</b> (${Math.round(intel.techTrend.leaderTech)}, média ${Math.round(intel.techTrend.averageTech)})<br>
    ${intel.crises.length ? `⚠️ Crises/declínios regionais: ${intel.crises.map((c) => `${escHtml(c.name)} (${escHtml(c.phase)}, ponto fraco ${escHtml(c.weakest)})`).join('; ')}<br>` : '✅ Nenhuma civilização em crise/declínio agora.<br>'}
    ${intel.disputes.length ? `⚔️ Disputas diplomáticas: ${intel.disputes.map((d) => `${escHtml(d.aName)} × ${escHtml(d.bName)} (${d.score})`).join('; ')}<br>` : ''}
    ⛏️ Concentração de recursos: ${intel.concentration.map((c) => `${escHtml(c.name)} ${c.sharePct}%`).join(' · ')}<br>
    ${intel.systemicRisks.map((r) => escHtml(r)).join('<br>')}</p>
    <p class="online-note">${escHtml(intel.note)}</p>`;
  if (intel.opportunities.length) {
    html += `<div class="section-title">💡 Oportunidades explicadas</div>`
      + intel.opportunities.map((o) => worldCard(escHtml(o.title), escHtml(o.reason))).join('');
  }
  html += `<div class="section-title">🌐 Organizações globais (programas e votação anti-manipulação)</div>`;
  for (const org of p.organizations) {
    const res = org.resolution;
    html += `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(org.name)} ${org.playerMember ? '✅ membro' : ''}</div>
      <div class="desc">${escHtml(org.desc)}</div>
      <div class="desc">Indicador ${escHtml(org.dimensionName)}: <b>${Math.round(org.indicator)}</b>
      · programa "${escHtml(org.programTitle)}" rodada ${org.program.round}: ${org.programProgressPct}% de 🪙 ${fmt(org.program.goal)}
      (${org.program.completedRounds} rodadas concluídas)</div>
      ${res ? `<div class="desc">🗳️ Resolução: "${escHtml(res.title)}" — ${res.result ? `resultado: <b>${escHtml(res.result)}</b>` : `votação até o dia ${fmt(res.endsDay)}${res.playerVote === null ? '' : ` · seu voto: ${res.playerVote ? 'sim' : 'não'}`}`}</div>` : ''}
      <div class="desc">${escHtml(org.antiManipulation)}</div>
      </div></div>
      ${bar('Programa coletivo', org.programProgressPct)}
      <div class="actions">
      ${org.playerMember
        ? `<button class="act-btn" data-uni19-contribute="${org.id}">💰 Contribuir 🪙 5.000</button>
           ${res && !res.result && res.playerVote === null ? `<button class="act-btn primary" data-uni19-vote-yes="${org.id}">🗳️ Votar sim</button>
           <button class="act-btn" data-uni19-vote-no="${org.id}">Votar não</button>` : ''}
           <button class="act-btn" data-uni19-leave="${org.id}">Sair</button>`
        : `<button class="act-btn primary" data-uni19-join="${org.id}">Aderir</button>`}
      </div></div>`;
  }
  html += `<div class="section-title">🏆 Centro de informações: rankings</div>
    <p class="stat-rows">${Object.entries({
      vitalidade: '📈 Vitalidade', historico: '🏛️ Pico histórico',
      populacao: '👥 População', economia: '💰 Economia',
      tecnologia: '🔬 Tecnologia', ambiente: '🌿 Ambiente',
      diplomacia: '🤝 Diplomacia', conquistas: '🏆 Registros históricos',
    }).map(([key, label]) => `${label}: ${p.rankings[key].slice(0, 3)
      .map((r) => `${r.position}º ${escHtml(r.name)} (${fmt(r.value)})`).join(' · ')}`).join('<br>')}</p>`;
  if (p.comparison.ok) {
    const c = p.comparison;
    html += `<p class="stat-rows">📊 Comparação de períodos (ano ${c.fromYear} → ${c.toYear}):
      vitalidade ${c.vitality.from} → ${c.vitality.to} (${c.vitality.delta >= 0 ? '+' : ''}${c.vitality.delta})
      · população ${fmt(c.population.from)} → ${fmt(c.population.to)}
      · economia ${c.economia.from} → ${c.economia.to}
      · tecnologia ${c.tecnologia.from} → ${c.tecnologia.to}
      · ambiente ${c.ambiente.from} → ${c.ambiente.to}
      · desigualdade ${c.inequality.from} → ${c.inequality.to}</p>`;
  }
  if (p.series.length) {
    html += `<div class="section-title">📈 Vitalidade média do universo (série)</div>`
      + p.series.slice(-12).map((s) => bar(`Ano ${Math.floor(s.day / 360) + 1} · dia ${fmt(s.day)}`, s.vitality)).join('');
  }
  const timeline = universeTimeline(state, {
    category: uni19TimelineFilter === 'todas' ? null : uni19TimelineFilter,
    query: uni19TimelineQuery,
  }, now).slice(0, 40);
  html += `<div class="section-title">📜 Linha do tempo do universo (filtros e busca)</div>
    <div class="online-row">
      <select id="uni19-timeline-category" class="online-input">
        <option value="todas">Todas as categorias</option>
        ${Object.entries(p.historyCategories).map(([id, label]) =>
          `<option value="${id}" ${uni19TimelineFilter === id ? 'selected' : ''}>${escHtml(label)}</option>`).join('')}
      </select>
      <input id="uni19-timeline-query" class="online-input" placeholder="Buscar na história…" value="${escHtml(uni19TimelineQuery)}">
    </div>`
    + (timeline.length ? timeline.map((h) => worldCard(
      `${escHtml(p.historyCategories[h.category] || h.category)} · ano ${h.year} — ${escHtml(h.title)}`,
      `${escHtml(h.body)}${h.cause ? `<br><i>Causa: ${escHtml(h.cause)}</i>` : ''}`)).join('')
      : '<p class="online-note">Nenhum acontecimento com esse filtro/busca.</p>');
  html += `<div class="section-title">🎚️ Personalização do universo local</div>
    <p class="online-note">${escHtml(p.integrityNote)}</p>`
    + Object.entries(p.settingsCatalog).map(([key, def]) => `
      <label class="field-label" for="uni19-setting-${key}">${escHtml(def.name)}</label>
      <select id="uni19-setting-${key}" class="online-input" data-uni19-setting="${key}">
        ${def.options.map((opt) => `<option value="${opt}" ${String(p.settings[key]) === String(opt) ? 'selected' : ''}>${opt}</option>`).join('')}
      </select><p class="online-note">${escHtml(def.desc)}</p>`).join('');
  html += `<div class="section-title">🧩 Auditoria de integração dos sistemas</div>
    <p class="stat-rows">${p.integration.map((i) =>
      `${i.ok ? '✅' : '⚠️'} ${escHtml(i.name)} — ${escHtml(i.note)}`).join('<br>')}</p>`;
  body.innerHTML = html;
  body.querySelectorAll('[data-uni19-recovery]').forEach((btn) => {
    btn.onclick = () => worldAct(
      fundUniverseRecovery(state, btn.dataset.uni19Recovery, 10000, Date.now()),
      'Ajuda de recuperação enviada! 🕊️');
  });
  body.querySelectorAll('[data-uni19-join]').forEach((btn) => {
    btn.onclick = () => worldAct(
      joinUniverseOrg(state, btn.dataset.uni19Join, Date.now()),
      'Adesão registrada! 🌐');
  });
  body.querySelectorAll('[data-uni19-leave]').forEach((btn) => {
    btn.onclick = () => worldAct(
      leaveUniverseOrg(state, btn.dataset.uni19Leave, Date.now()),
      'Você saiu da organização.');
  });
  body.querySelectorAll('[data-uni19-contribute]').forEach((btn) => {
    btn.onclick = () => worldAct(
      contributeUniverseProgram(state, btn.dataset.uni19Contribute, 5000, Date.now()),
      'Contribuição registrada! 💰');
  });
  body.querySelectorAll('[data-uni19-vote-yes]').forEach((btn) => {
    btn.onclick = () => worldAct(
      voteUniverseResolution(state, btn.dataset.uni19VoteYes, true, Date.now()),
      'Voto registrado! 🗳️');
  });
  body.querySelectorAll('[data-uni19-vote-no]').forEach((btn) => {
    btn.onclick = () => worldAct(
      voteUniverseResolution(state, btn.dataset.uni19VoteNo, false, Date.now()),
      'Voto registrado! 🗳️');
  });
  body.querySelectorAll('[data-uni19-setting]').forEach((sel) => {
    sel.onchange = () => {
      const key = sel.dataset.uni19Setting;
      const numeric = ['simSpeed', 'civCount', 'eventIntensity'].includes(key);
      worldAct(setUniverseSettings(state,
        { [key]: numeric ? Number(sel.value) : sel.value }, Date.now()),
      'Personalização local aplicada (sem vantagem competitiva).');
    };
  });
  const catSel = $('uni19-timeline-category');
  if (catSel) catSel.onchange = () => { uni19TimelineFilter = catSel.value; renderWorld(); };
  const queryInput = $('uni19-timeline-query');
  if (queryInput) queryInput.onchange = () => { uni19TimelineQuery = queryInput.value; renderWorld(); };
}

// ---------- Fase 20: expansão cósmica integrada (offline) ----------
function expansionMapSvg(p) {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const x = ((i * 37) % 100); const y = ((i * 53) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.12}" fill="#e7f5ff" opacity="0.75"/>`;
  }).join('');
  const pos = (id) => id === 'origem' ? { x: 50, y: 62 }
    : p.regions.find((r) => r.id === id);
  const routeLines = p.routes.map((r) => {
    const a = pos(r.from); const b = pos(r.to);
    if (!a || !b) return '';
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${r.bottleneck ? '#ffa94d' : '#69db7c'}" stroke-width="${r.marked ? 1.1 : 0.6}" stroke-dasharray="1.8 1.2" opacity="0.9"><title>${escHtml(r.kindName)} ${escHtml(r.from)} → ${escHtml(r.to)}</title></line>`;
  }).join('');
  const bodies = p.regions.map((r) => {
    const locked = !r.gate.ok;
    return `<g opacity="${locked ? 0.45 : 1}">
      <circle cx="${r.x}" cy="${r.y}" r="${r.territory ? 5.2 : 4.2}" fill="#1b2a4a"
        stroke="${r.territory ? '#ffd43b' : r.state.charted ? '#69db7c' : '#b197fc'}"
        stroke-width="${r.territory ? 1.4 : 0.9}"/>
      <text x="${r.x}" y="${r.y + 1.6}" font-size="4" text-anchor="middle">${r.name.split(' ')[0]}</text>
      <text x="${r.x}" y="${r.y + 8.6}" font-size="2.7" text-anchor="middle" fill="#e7f5ff" font-weight="bold">${escHtml(r.name.slice(2))}${locked ? ' 🔒' : ''}</text>
      <text x="${r.x}" y="${r.y + 11.8}" font-size="2.2" text-anchor="middle" fill="#d0bfff">${r.territory ? `${escHtml(r.territory.colony.name)} · 👥 ${fmt(r.territory.colony.pop)}` : `conhecimento ${Math.round(r.state.knowledge)}% · dist. ${r.distance}`}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 104" style="width:100%;height:auto;background:linear-gradient(#070b1f,#1b1040 60%,#2b1a5e);border-radius:14px" role="img" aria-label="Mapa da expansão cósmica com regiões, territórios e rotas">
    ${stars}${routeLines}
    <g><circle cx="50" cy="62" r="4.4" fill="#1b2a4a" stroke="#ffd43b" stroke-width="1.2"/>
    <text x="50" y="63.6" font-size="4" text-anchor="middle">🌍</text>
    <text x="50" y="70.4" font-size="2.7" text-anchor="middle" fill="#e7f5ff" font-weight="bold">Origem</text></g>
    ${bodies}
  </svg>
  <p class="online-note">Mapa vertical da expansão: anel dourado = território seu,
  verde = região cartografada, linha verde = rota da rede (laranja = gargalo),
  🔒 = requisito de classificação/ciência/energia/infraestrutura.</p>`;
}
function renderExpansion20(body, now) {
  const p = expansionPanel(state, now);
  const rep = p.report;
  let html = `<p class="stat-rows">🧭 <b>Expansão cósmica integrada</b>
    · dia ${fmt(p.day)} · ${escHtml(p.classification.current.name)} (${p.classification.score} pts)
    · ciência ${p.scienceDone} projetos · energia ${fmt(p.energy.production)}/dia
    · infraestrutura ${p.infra}</p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    ${p.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${expansionMapSvg(p)}
    <div class="section-title">📊 Relatório de exploração</div>
    <p class="stat-rows">Regiões conhecidas <b>${rep.regionsKnown}/8</b>
    · pesquisadas <b>${rep.regionsSurveyed}</b> · cartografadas <b>${rep.regionsCharted}</b>
    · expedições ativas <b>${rep.activeExpeditions}</b> · descobertas <b>${rep.discoveries}/16</b><br>
    Territórios <b>${rep.territories}</b> (👥 ${fmt(rep.territoryPopulation)})
    · hubs <b>${rep.hubs}</b> · rotas <b>${rep.routes}</b> (${rep.bottlenecks} com gargalo)
    · regulações ativas <b>${rep.activeClaims}</b><br>
    Custos 🪙 ${fmt(rep.costs)} · receitas 🪙 ${fmt(rep.revenue)}
    · retorno líquido 🪙 <b>${fmt(rep.netReturn)}</b>
    · manutenção 🪙 ${fmt(rep.maintenance)} · rotas 🪙 ${fmt(rep.routeRevenue)}
    · expedições 🪙 ${fmt(rep.expeditionRewards)}<br>
    <span class="online-note">${escHtml(rep.note)}</span></p>`;
  if (p.expeditions.length) {
    html += `<div class="section-title">🚀 Expedições ativas</div>`
      + p.expeditions.map((e) => worldCard(
        `${escHtml(e.kindName)} → ${escHtml(e.regionName)}`,
        `Equipe agregada ${e.team} · faltam ${Math.ceil(e.daysLeft)} dias`
        + `${e.delayDays ? ` (inclui atraso abstrato de ${e.delayDays}d, com teto)` : ''}`
        + ` · custo 🪙 ${fmt(e.cost)}`,
        '') + needBar('Progresso da expedição', e.progressPct)).join('');
  }
  html += `<div class="section-title">🌌 Regiões interestelares</div>`;
  for (const r of p.regions) {
    const expeditionButtons = Object.entries(p.expeditionKinds)
      .map(([kind, def]) => {
        const q = r.quotes.find((x) => x.kind === kind);
        return `<button class="act-btn" data-exp20-expedition="${r.id}:${kind}" ${r.gate.ok ? '' : 'disabled'}>${escHtml(def.name)} · 🪙 ${fmt(q.cost)} · ${q.totalDays}d</button>`;
      }).join('');
    const hubButtons = Object.entries(p.hubKinds)
      .map(([kind, def]) => `<button class="act-btn" data-exp20-hub="${r.id}:${kind}" ${r.gate.ok ? '' : 'disabled'}>${escHtml(def.name)}</button>`).join('');
    const claimButtons = Object.entries(p.claimModes)
      .map(([mode, def]) => `<button class="act-btn" data-exp20-claim="${r.id}:${mode}" ${r.gate.ok && !r.claim ? '' : 'disabled'}>${escHtml(def.name)}</button>`).join('');
    html += `<div class="manager-card"><div class="head"><div>
      <div class="name">${escHtml(r.name)} <span class="online-note">(${escHtml(r.kind)} · ficção)</span></div>
      <div class="desc">${escHtml(r.traits)}<br>
      💡 ${escHtml(r.opportunities)}<br>⚠️ ${escHtml(r.limitations)}<br>
      Sistema ${escHtml(r.system.name)} · distância ${r.distance} · habitabilidade ${r.habitability}%
      · recurso ${escHtml(r.resourceName)} · capacidade 👥 ${fmt(r.popCap)}
      · potencial econômico ${r.econPotential} · científico ${r.sciencePotential}<br>
      Conhecimento <b>${Math.round(r.state.knowledge)}/100</b>
      ${r.state.surveyed ? '· ✅ pesquisada' : ''}${r.state.charted ? '· 🗺️ cartografada' : ''}
      ${r.state.shared ? '· 🤝 mapa compartilhado (opt-in)' : ''}
      · rival ${escHtml(r.rival)} interesse ${Math.round(r.state.rivalInterest)}
      ${r.claim ? `<br>⚖️ Regulação ativa: ${escHtml(p.claimModes[r.claim.mode].name)} até o dia ${fmt(r.claim.endsDay)} (sua fatia ${r.claim.playerShare}% · rival ${r.claim.rivalShare}%)` : ''}
      ${r.territory ? `<br>🏙️ Território <b>${escHtml(r.territory.colony.name)}</b>: 👥 ${fmt(r.territory.colony.pop)}/${fmt(r.territory.popCap)} · satisfação ${r.territory.colony.satisfaction}% · logística ${r.territory.logistics} · manutenção 🪙 ${fmt(r.territory.maintenanceDay)}/dia` : ''}
      ${r.hubs.length ? `<br>Hubs: ${r.hubs.map((h) => `${escHtml(p.hubKinds[h.kind].name)} nv.${h.level}`).join(' · ')}` : ''}
      <br>Descobertas: ${r.discoveries.map((d) => `${d.found ? '✅' : '🔒'} ${escHtml(d.name)} (${escHtml(d.effect)})`).join('<br>')}
      ${r.gate.ok ? '' : `<br><span class="online-note">🔒 ${escHtml(r.gate.error)} Requer ciência ${r.scienceMin}, energia ${r.energyMin}/dia, infraestrutura ${r.infraMin}.</span>`}
      </div></div></div>
      ${needBar('Conhecimento da região', r.state.knowledge)}
      <div class="actions">${expeditionButtons}</div>
      <div class="actions">
        <button class="act-btn" data-exp20-chart="${r.id}" ${r.gate.ok && !r.state.charted ? '' : 'disabled'}>🗺️ Cartografar (🪙 50.000)</button>
        <button class="act-btn" data-exp20-mark="${r.id}">📍 Marcar no mapa</button>
        <button class="act-btn primary" data-exp20-colony="${r.id}" ${r.gate.ok && r.state.surveyed && !r.territory ? '' : 'disabled'}>🏙️ Fundar território</button>
        <button class="act-btn" data-exp20-share="${r.id}" ${r.state.charted ? '' : 'disabled'}>🤝 Compartilhar mapa (aliada simulada)</button>
      </div>
      <div class="actions">${hubButtons}</div>
      <div class="actions">${claimButtons}</div>
    </div>`;
  }
  html += `<div class="section-title">🛰️ Rede de transporte interestelar</div>
    <p class="online-note">Distância afeta custo de abertura, custo diário, tempo de trânsito e fluxo. Hub logístico amplia capacidade; estação de conexão reduz custo/tempo; gargalo é declarado, nunca punição escondida.</p>
    <label class="field-label" for="exp20-route-from">De</label>
    <select id="exp20-route-from" class="online-input">
      <option value="origem">🌍 Origem</option>
      ${p.regions.map((r) => `<option value="${r.id}">${escHtml(r.name)}</option>`).join('')}
    </select>
    <label class="field-label" for="exp20-route-to">Para</label>
    <select id="exp20-route-to" class="online-input">
      ${p.regions.map((r) => `<option value="${r.id}">${escHtml(r.name)}</option>`).join('')}
      <option value="origem">🌍 Origem</option>
    </select>
    <label class="field-label" for="exp20-route-kind">Tipo de rota</label>
    <select id="exp20-route-kind" class="online-input">
      ${Object.entries(p.routeKinds).map(([id, def]) => `<option value="${id}">${escHtml(def.name)} — ${escHtml(def.desc)}</option>`).join('')}
    </select>
    <label class="field-label" for="exp20-route-cap">Capacidade nominal/dia</label>
    <input id="exp20-route-cap" class="online-input" type="number" min="1" max="200" value="40">
    <div class="panel-actions"><button class="act-btn primary" id="exp20-route-create">🛰️ Abrir rota</button></div>`
    + (p.routes.length ? p.routes.map((r) => worldCard(
      `${escHtml(r.kindName)} · ${escHtml(r.from)} → ${escHtml(r.to)}${r.marked ? ' 📍' : ''}`,
      `Distância ${r.quote.distance} · trânsito ${r.quote.transitDays}d · capacidade efetiva ${r.quote.effectiveCapacity}/dia`
      + ` · fluxo recente ${r.lastFlow}/dia${r.bottleneck ? ' · ⚠️ gargalo' : ''}`
      + `<br>Movido ${fmt(r.totalMoved)} · custo 🪙 ${fmt(r.totalCost)} · receita 🪙 ${fmt(r.totalRevenue)}`,
      `<button class="act-btn" data-exp20-route-mark="${r.id}">${r.marked ? 'Desmarcar rota' : '📍 Marcar rota'}</button>`)).join('')
      : '<p class="online-note">Nenhuma rota da rede ainda. Cartografe/pesquise uma região e abra a primeira.</p>');
  html += `<div class="section-title">🗺️ Cartografia cósmica e privacidade</div>
    <p class="stat-rows">Compartilhamento: <b>${p.cartography.shareOptIn ? 'ligado (opt-in)' : 'desligado (privacidade padrão)'}</b>
    ${p.cartography.sharedWith.length ? `· compartilhado com ${p.cartography.sharedWith.map(escHtml).join(', ')}` : ''}
    ${p.marks.length ? `<br>Marcos: ${p.marks.map((m) => `📍 ${escHtml(m.label)} (${escHtml(m.regionId)}, dia ${fmt(m.day)})`).join(' · ')}` : ''}</p>
    <div class="panel-actions">
      <button class="act-btn" id="exp20-share-toggle">${p.cartography.shareOptIn ? 'Desligar compartilhamento' : 'Ligar compartilhamento (opt-in)'}</button>
    </div>
    <div class="section-title">⚖️ Comparação de regiões</div>
    <p class="stat-rows">${p.comparison.map((r) => `${escHtml(r.name)}: distância ${r.distance} · ${escHtml(r.resource)} · econômico ${r.econPotential} · científico ${r.sciencePotential} · conhecimento ${r.knowledge}% · rival ${Math.round(r.rivalInterest)}`).join('<br>')}</p>
    <div class="section-title">🔭 Descobertas astronômicas</div>`
    + p.discoveries.map((d) => worldCard(
      `${d.found ? '✅' : '🔒'} ${escHtml(d.name)}`,
      `${escHtml(d.kind)} em ${escHtml(d.regionName)} · conhecimento ${d.knowledge}+<br>${escHtml(d.effect)}`,
      '')).join('')
    + `<div class="section-title">📜 Histórico da expansão</div>`
    + (p.history.length ? p.history.slice(0, 25).map((h) => worldCard(
      `Dia ${fmt(h.day)} — ${escHtml(h.title)}`, escHtml(h.body), '')).join('')
      : '<p class="online-note">Nenhum registro ainda: envie a primeira expedição.</p>');
  body.innerHTML = html;
  body.querySelectorAll('[data-exp20-expedition]').forEach((btn) => {
    btn.onclick = () => {
      const [regionId, kind] = btn.dataset.exp20Expedition.split(':');
      worldAct(startExpedition20(state, regionId, kind, Date.now()),
        'Expedição enviada! 🚀');
    };
  });
  body.querySelectorAll('[data-exp20-chart]').forEach((btn) => {
    btn.onclick = () => worldAct(
      chartRegion20(state, btn.dataset.exp20Chart, Date.now()),
      'Região cartografada! 🗺️');
  });
  body.querySelectorAll('[data-exp20-mark]').forEach((btn) => {
    btn.onclick = () => worldAct(
      markRegion20(state, btn.dataset.exp20Mark,
        'Marco de interesse', Date.now()), 'Marco registrado! 📍');
  });
  body.querySelectorAll('[data-exp20-colony]').forEach((btn) => {
    btn.onclick = () => worldAct(
      foundExpansionColony(state, btn.dataset.exp20Colony, {}, Date.now()),
      'Território fundado! 🏙️');
  });
  body.querySelectorAll('[data-exp20-share]').forEach((btn) => {
    btn.onclick = () => worldAct(
      shareCartography20(state, btn.dataset.exp20Share,
        p.partners[0], Date.now()), 'Mapa compartilhado com opt-in! 🤝');
  });
  body.querySelectorAll('[data-exp20-hub]').forEach((btn) => {
    btn.onclick = () => {
      const [regionId, kind] = btn.dataset.exp20Hub.split(':');
      worldAct(buildExpansionHub(state, regionId, kind, Date.now()),
        'Hub construído/atualizado! 🛰️');
    };
  });
  body.querySelectorAll('[data-exp20-claim]').forEach((btn) => {
    btn.onclick = () => {
      const [regionId, mode] = btn.dataset.exp20Claim.split(':');
      worldAct(claimOpportunity20(state, regionId, mode, Date.now()),
        'Competição regulada registrada! ⚖️');
    };
  });
  body.querySelectorAll('[data-exp20-route-mark]').forEach((btn) => {
    btn.onclick = () => {
      const route = p.routes.find((r) => r.id === btn.dataset.exp20RouteMark);
      worldAct(markExpansionRoute(state, btn.dataset.exp20RouteMark,
        !(route && route.marked), Date.now()), 'Rota marcada no mapa! 📍');
    };
  });
  const routeCreate = $('exp20-route-create');
  if (routeCreate) routeCreate.onclick = () => worldAct(
    createExpansionRoute(state, {
      from: $('exp20-route-from').value, to: $('exp20-route-to').value,
      kind: $('exp20-route-kind').value,
      capacity: Number($('exp20-route-cap').value) || 40,
    }, Date.now()), 'Rota interestelar aberta! 🛰️');
  const shareToggle = $('exp20-share-toggle');
  if (shareToggle) shareToggle.onclick = () => worldAct(
    setCartographySharing20(state,
      { shareOptIn: !p.cartography.shareOptIn }, Date.now()),
    p.cartography.shareOptIn
      ? 'Compartilhamento desligado (mapas voltaram a privados).'
      : 'Compartilhamento ligado por opt-in.');
}

// Fase 21: civilização pós-planetária (aba vertical no Painel Global).
function post21MapSvg(p) {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const x = ((i * 41) % 100); const y = ((i * 59) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.12}" fill="#e7f5ff" opacity="0.75"/>`;
  }).join('');
  const off = p.nodes.filter((n) => n.kind !== 'origem');
  const pos = (node, i) => {
    const angle = (i / Math.max(1, off.length)) * Math.PI * 2;
    const radius = 14 + Math.min(30, node.distance * 0.32);
    return { x: 50 + Math.cos(angle) * radius * 1.25,
      y: 52 + Math.sin(angle) * radius };
  };
  const lines = off.map((node, i) => {
    const q = pos(node, i);
    const color = node.originDependence >= 50 ? '#ffa94d'
      : node.originDependence >= 25 ? '#ffd43b' : '#69db7c';
    return `<line x1="50" y1="52" x2="${q.x}" y2="${q.y}" stroke="${color}" stroke-width="0.6" stroke-dasharray="1.8 1.2" opacity="0.9"><title>${escHtml(node.name)} · dependência da origem ${node.originDependence}% · latência ${node.latency}</title></line>`;
  }).join('');
  const bodies = off.map((node, i) => {
    const q = pos(node, i);
    return `<g><circle cx="${q.x}" cy="${q.y}" r="4.4" fill="#1b2a4a"
      stroke="${node.culture.tension >= 45 ? '#ff8787' : '#b197fc'}" stroke-width="0.9"/>
      <text x="${q.x}" y="${q.y + 1.6}" font-size="4" text-anchor="middle">${node.name.split(' ')[0]}</text>
      <text x="${q.x}" y="${q.y + 8.6}" font-size="2.5" text-anchor="middle" fill="#e7f5ff" font-weight="bold">${escHtml(node.name.slice(2, 26))}</text>
      <text x="${q.x}" y="${q.y + 11.8}" font-size="2.1" text-anchor="middle" fill="#d0bfff">👥 ${fmt(node.pop)} · autossuf. ${Math.round(node.selfSufficiency)}%</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 104" style="width:100%;height:auto;background:linear-gradient(#070b1f,#1b1040 60%,#2b1a5e);border-radius:14px" role="img" aria-label="Mapa da sociedade pós-planetária distribuída">
    ${stars}${lines}
    <g><circle cx="50" cy="52" r="4.8" fill="#1b2a4a" stroke="#ffd43b" stroke-width="1.2"/>
    <text x="50" y="53.6" font-size="4" text-anchor="middle">🌍</text>
    <text x="50" y="61" font-size="2.7" text-anchor="middle" fill="#e7f5ff" font-weight="bold">Origem</text></g>
    ${bodies}
  </svg>
  <p class="online-note">Mapa da sociedade distribuída: distância do centro ≈ distância real do nó;
  linha verde = baixa dependência da origem, laranja = alta; anel vermelho = tensão cultural alta.</p>`;
}
// ---------- Fase 22: megaconstruções cósmicas (offline) ----------
function mega22MapSvg(p) {
  const stars = Array.from({ length: 80 }, (_, i) => {
    const x = ((i * 37) % 100); const y = ((i * 53) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.12}" fill="#fff3bf" opacity="0.8"/>`;
  }).join('');
  const items = [...p.built.map((b) => ({ name: b.name, dist: b.def.distance, done: true })),
    ...p.projects.map((pr) => ({ name: pr.name, dist: pr.def.distance, done: false }))];
  const pos = (item, i) => {
    const angle = (i / Math.max(1, items.length)) * Math.PI * 2 - Math.PI / 2;
    const radius = 12 + Math.min(32, item.dist * 0.38);
    return { x: 50 + Math.cos(angle) * radius * 1.2, y: 50 + Math.sin(angle) * radius };
  };
  const lines = items.map((item, i) => {
    const q = pos(item, i);
    return `<line x1="50" y1="50" x2="${q.x}" y2="${q.y}" stroke="${item.done ? '#ffd43b' : '#74c0fc'}" stroke-width="0.7" stroke-dasharray="2 1.4" opacity="0.9"/>`;
  }).join('');
  const bodies = items.map((item, i) => {
    const q = pos(item, i);
    return `<g><circle cx="${q.x}" cy="${q.y}" r="5" fill="#1b2a4a" stroke="${item.done ? '#ffd43b' : '#74c0fc'}" stroke-width="1"/>`
      + `<text x="${q.x}" y="${q.y + 1.8}" font-size="4.4" text-anchor="middle">${item.name.split(' ')[0]}</text>`
      + `<text x="${q.x}" y="${q.y + 9.4}" font-size="2.4" text-anchor="middle" fill="#ffe8cc">${escHtml(item.name.slice(2, 30))}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" style="width:100%;height:auto;background:radial-gradient(circle at 50% 50%,#3b2f63,#070b1f 70%);border-radius:14px" role="img" aria-label="Mapa das megaconstruções cósmicas">`
    + `${stars}${lines}<circle cx="50" cy="50" r="6" fill="#f08c00" stroke="#ffd43b" stroke-width="1.4"/>`
    + `<text x="50" y="52" font-size="5" text-anchor="middle">☀️</text>`
    + `<text x="50" y="62" font-size="2.8" text-anchor="middle" fill="#ffe8cc">Estrela / origem</text>${bodies}</svg>`
    + `<p class="online-note">Mapa de escala astronômica: distância do centro ≈ distância da estrutura; `
    + `dourado = concluída, azul = em projeto. Estruturas fictícias do jogo.</p>`;
}
function renderMega22(body, now) {
  const p = mega22Panel(state, now);
  const rep = p.report;
  const enc = (v) => encodeURIComponent(v);
  let html = `<p class="stat-rows">🏗️ <b>Megaconstruções cósmicas</b>
    · dia ${fmt(p.day)} · concluídas <b>${rep.built}</b>
    · projetos <b>${rep.projects}</b> · redes <b>${rep.links}</b>
    · prestígio <b>${fmt(p.prestige)}</b> (não comprável)</p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    <p class="online-note">⚠️ ${escHtml(p.cancelRule)}</p>
    ${p.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${mega22MapSvg(p)}
    <div class="section-title">📊 Relatório / economia</div>
    <p class="stat-rows">Habitats gigantescos 👥 <b>${fmt(rep.habitatPop)}</b>
    / ${fmt(rep.habitatCapacity)} · energia estelar entregue ⚡ <b>${fmt(rep.energyDelivered)}/dia</b>
    · excedente vendido ${fmt(rep.energySoldPerDay)}/dia (teto ${fmt(p.stellar.saleCapDay)})
    <br>Receitas 🪙 ${fmt(rep.finance.revenue)} · custos 🪙 ${fmt(rep.finance.costs)}
    · manutenção 🪙 ${fmt(rep.finance.maintenance)} · pagamentos a parceiros 🪙 ${fmt(rep.finance.payouts)}
    · líquido 🪙 <b>${fmt(rep.netReturn)}</b><br>
    <span class="online-note">${escHtml(rep.note)} ${escHtml(p.economy.note)}</span></p>
    <div class="section-title">🌟 Engenharia estelar</div>
    <p class="stat-rows">Produção bruta ⚡ ${fmt(p.stellar.grossProduction)}
    · entregue <b>${fmt(p.stellar.delivered)}</b> · consumo das mega ${fmt(p.stellar.consumedByMega)}
    · excedente ${fmt(p.stellar.surplus)} · venda 🪙 ${fmt(p.stellar.saleRevenueDay)}/dia
    <br>Rede cósmica total: produção ${fmt(p.stellar.gridProduction)}
    · consumo ${fmt(p.stellar.gridConsumption)} · perdas ${fmt(p.stellar.gridLosses)}
    · líquido ${fmt(p.stellar.gridNet)}<br>
    <span class="online-note">${escHtml(p.stellar.note)}</span></p>
    <p class="stat-rows">👷 Mão de obra agregada: pool <b>${fmt(p.workforce.pool)}</b>
    · alocada ${fmt(p.workforce.allocated)} · livre ${fmt(p.workforce.free)}
    · ritmo ${Math.round(p.workforce.factor * 100)}%<br>
    <span class="online-note">${escHtml(p.workforce.note)}</span></p>`;
  html += `<div class="section-title">🏗️ Catálogo (escala astronômica)</div>`;
  for (const def of p.catalog) {
    const g = def.gate;
    const mats = Object.entries(def.materials)
      .map(([k, v]) => `${k} ${fmt(v)}`).join(' · ');
    html += worldCard(`${escHtml(def.name)} <span class="online-note">(${def.built}/${def.cap})</span>`,
      `${escHtml(def.capacity)} · ${escHtml(def.benefit)}<br>
       Orçamento 🪙 <b>${fmt(def.coins)}</b> · ${def.stages} etapas × ${def.stageDays} dias
       · etapa 🪙 ${fmt(g.quote.stage.coins)}<br>
       Materiais: ${escHtml(mats)}<br>
       Mão de obra ${fmt(def.labor)} (automação ${Math.round(def.automation * 100)}%)
       · manutenção 🪙 ${fmt(def.upkeepDay)}/dia · energia +${fmt(def.energyProd)}/−${fmt(def.energyUse)}
       ${def.popCapacity ? `· capacidade 👥 ${fmt(def.popCapacity)}` : ''}
       · prestígio +${def.prestige}<br>
       Risco administrativo: ${escHtml(def.risk)}<br>
       Requisitos: estágio ${def.stageMin} · classificação ${def.classMin}
       · ciência ${def.scienceMin} · energia ${fmt(def.energyProdMin)}/dia
       ${g.ok ? '· ✅ liberada' : `<br>⛔ ${escHtml(g.error)}`}`,
      `<button class="act-btn primary" data-mega22-plan="${def.id}" ${g.ok ? '' : 'disabled'}>Planejar</button>
       <button class="act-btn" data-mega22-plan-coop="${def.id}" ${g.ok ? '' : 'disabled'}>Planejar colaborativo (colônias + simulada)</button>`);
  }
  html += `<div class="section-title">🚧 Projetos em andamento</div>`;
  if (!p.projects.length) {
    html += `<p class="online-note">Nenhum projeto. Planeje uma estrutura liberada acima; o financiamento é por etapa (moedas + materiais).</p>`;
  }
  for (const project of p.projects) {
    const shares = project.shares.map((s) =>
      `${escHtml(s.name)} ${s.sharePct}%`).join(' · ');
    html += worldCard(escHtml(project.name),
      `Status <b>${escHtml(project.status)}</b> · etapa ${project.stage}/${project.def.stages}
       · progresso ${project.progressPct}% · ETA ~${fmt(project.etaDays)} dias
       · risco administrativo ${project.risk}/100 · atrasos ${project.delays}<br>
       Escrow 🪙 ${fmt(project.escrow)} · gasto 🪙 ${fmt(project.spentCoins)}
       · próxima etapa 🪙 ${fmt(project.stageQuote.coins)} + materiais<br>
       Participantes/benefícios proporcionais: ${shares || '—'}<br>
       <span class="online-note">${escHtml(p.cancelRule)}</span>`,
      `${project.status === 'planning' || project.status === 'awaiting'
        ? `<button class="act-btn primary" data-mega22-fund="${enc(project.id)}">Financiar etapa ${project.stage}</button>` : ''}
       <button class="act-btn" data-mega22-contribute="${enc(project.id)}">Contribuir escrow 🪙 500.000</button>
       ${project.status === 'active' ? `<button class="act-btn" data-mega22-suspend="${enc(project.id)}">Suspender</button>` : ''}
       ${project.status === 'suspended' ? `<button class="act-btn primary" data-mega22-resume="${enc(project.id)}">Retomar</button>` : ''}
       <button class="act-btn" data-mega22-cancel="${enc(project.id)}">Cancelar (regra acima)</button>`);
  }
  html += `<div class="section-title">✅ Estruturas concluídas / administração</div>`;
  if (!p.built.length) html += `<p class="online-note">Nenhuma estrutura concluída ainda.</p>`;
  for (const b of p.built) {
    const eco = b.economy || {};
    const hab = b.habitat;
    html += worldCard(escHtml(b.name),
      `Administrador: ${escHtml(b.admin)} · eficiência ${Math.round(b.efficiency * 100)}%
       · líquido ontem 🪙 ${fmt(b.lastNetDay)} · acumulado 🪙 ${fmt(eco.cumulativeNet || 0)}
       (payback ${eco.paybackPct || 0}%)<br>
       Benefícios proporcionais: ${b.shares.map((s) => `${escHtml(s.name)} ${s.sharePct}%`).join(' · ')}
       ${hab ? `<br>👥 Habitat: ${fmt(hab.pop)}/${fmt(hab.capacity)} (${hab.occupancyPct}%)
         · satisfação ${hab.satisfaction} · serviços ${escHtml(hab.serviceName)}<br>
         Moradia ${hab.services.moradia} · alimentos ${hab.services.alimentos}
         · energia ${hab.services.energia} · água ${hab.services.agua}
         · saúde ${hab.services.saude} · educação ${hab.services.educacao}
         · lazer ${hab.services.lazer} · administração ${hab.services.administracao}<br>
         <span class="online-note">${escHtml(hab.note)}</span>` : ''}`,
      `<button class="act-btn" data-mega22-service="${enc(b.id)}">Serviços: ${escHtml(p.serviceLevels[b.serviceLevel].name)} (alternar)</button>
       <button class="act-btn" data-mega22-maintenance="${enc(b.id)}">Manutenção nível ${b.maintenanceLevel} (alternar)</button>
       ${Object.entries(p.linkKinds).map(([kind, def]) =>
         `<button class="act-btn" data-mega22-link="${enc(b.id)}|${kind}">${escHtml(def.name)} ↔ origem</button>`).join('')}`);
  }
  html += `<div class="section-title">🕸️ Redes cósmicas</div>
    <p class="stat-rows">Manutenção das redes 🪙 ${fmt(p.network.upkeepDay)}/dia<br>
    <span class="online-note">${escHtml(p.network.note)}</span></p>`
    + (p.network.links.map((l) => `<p class="stat-rows">${escHtml(l.kindName)}:
      ${escHtml(l.from)} ↔ ${escHtml(l.to)} · distância ${l.distance}
      · capacidade ${fmt(l.capacity)}/dia · manutenção 🪙 ${fmt(l.upkeepDay)}/dia</p>`).join('')
      || '<p class="online-note">Nenhuma rede criada. Conecte estruturas concluídas à origem nos botões acima.</p>')
    + p.network.structures.map((s) => `<p class="stat-rows">${escHtml(s.name)}:
      demanda ${fmt(s.demand)} · capacidade ${fmt(s.capacity)} · fluxo ${fmt(s.flow)}
      · gargalo ${Math.round(s.bottleneck * 100)}% — ${escHtml(s.note)}</p>`).join('');
  html += `<div class="section-title">🏛️ Legado / monumentos</div>`
    + (p.legacy.map((l) => `<p class="stat-rows">🏛️ <b>${escHtml(l.name)}</b>
      · dia ${fmt(l.day)} · prestígio +${l.prestige} · administrador ${escHtml(l.admin)}<br>
      Fundadores/financiadores: ${l.founders.map(escHtml).join(', ')}</p>`).join('')
      || '<p class="online-note">Nenhum monumento registrado ainda.</p>');
  html += `<div class="section-title">🏳️ Civilizações simuladas</div>
    <p class="online-note">Simuladas e rotuladas, mesmo catálogo/tetos/gating, sem vantagem. ~Zero jogadores reais; cooperação real fica em Online → Megaconstruções.</p>`
    + p.npc.map((civ) => `<p class="stat-rows"><b>${escHtml(civ.name)}</b> (simulada)
      · tecnologia ${civ.technology} · concluídas ${civ.builtCount}
      ${civ.built.length ? `(${civ.built.map(escHtml).join(', ')})` : ''}
      ${civ.project ? `· em obra: ${escHtml(civ.project.name)} etapa ${civ.project.stage}/${civ.project.stages}` : ''}
      · prestígio ${civ.prestige}</p>`).join('');
  if (p.series.length) {
    html += `<div class="section-title">📈 Série mensal</div>`
      + p.series.slice(0, 8).map((s) => `<p class="stat-rows">Dia ${fmt(s.day)}:
        concluídas ${s.built} · habitat 👥 ${fmt(s.habitatPop)}
        · energia entregue ${fmt(s.energyDelivered)} · líquido/dia 🪙 ${fmt(s.netDay)}</p>`).join('');
  }
  html += `<div class="section-title">📜 Histórico</div>`
    + (p.history.slice(0, 20).map((h) => `<p class="stat-rows">Dia ${fmt(h.day)} —
      <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>');
  body.innerHTML = html;
  const dec = (v) => decodeURIComponent(v);
  body.querySelectorAll('[data-mega22-plan]').forEach((btn) => {
    btn.onclick = () => worldAct(planMega22(state, btn.dataset.mega22Plan, {}, Date.now()),
      'Projeto planejado. Financie a primeira etapa. 🏗️');
  });
  body.querySelectorAll('[data-mega22-plan-coop]').forEach((btn) => {
    btn.onclick = () => {
      const partners = p.participants
        .filter((x) => x.kind === 'colonia' || x.kind === 'cidade')
        .slice(0, 3).map((x) => x.id);
      const simulated = p.participants.find((x) => x.kind === 'simulada');
      if (simulated) partners.push(simulated.id);
      worldAct(planMega22(state, btn.dataset.mega22PlanCoop,
        { participants: partners }, Date.now()),
      'Projeto colaborativo planejado (benefícios proporcionais). 🤝');
    };
  });
  body.querySelectorAll('[data-mega22-fund]').forEach((btn) => {
    btn.onclick = () => worldAct(fundMega22Stage(state,
      dec(btn.dataset.mega22Fund), Date.now()), 'Etapa financiada e em obra. 🚧');
  });
  body.querySelectorAll('[data-mega22-contribute]').forEach((btn) => {
    btn.onclick = () => worldAct(contributeMega22(state,
      dec(btn.dataset.mega22Contribute), 500000, Date.now()),
    'Contribuição em escrow registrada. 💰');
  });
  body.querySelectorAll('[data-mega22-suspend]').forEach((btn) => {
    btn.onclick = () => worldAct(setMega22ProjectStatus(state,
      dec(btn.dataset.mega22Suspend), 'suspend', Date.now()),
    'Projeto suspenso (progresso preservado). ⏸️');
  });
  body.querySelectorAll('[data-mega22-resume]').forEach((btn) => {
    btn.onclick = () => worldAct(setMega22ProjectStatus(state,
      dec(btn.dataset.mega22Resume), 'resume', Date.now()), 'Projeto retomado. ▶️');
  });
  body.querySelectorAll('[data-mega22-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(setMega22ProjectStatus(state,
      dec(btn.dataset.mega22Cancel), 'cancel', Date.now()),
    'Projeto cancelado conforme a regra exibida.');
  });
  body.querySelectorAll('[data-mega22-service]').forEach((btn) => {
    btn.onclick = () => {
      const b = p.built.find((x) => x.id === dec(btn.dataset.mega22Service));
      worldAct(setMega22Admin(state, b.id,
        { serviceLevel: (b.serviceLevel + 1) % 3 }, Date.now()),
      'Nível de serviços ajustado.');
    };
  });
  body.querySelectorAll('[data-mega22-maintenance]').forEach((btn) => {
    btn.onclick = () => {
      const b = p.built.find((x) => x.id === dec(btn.dataset.mega22Maintenance));
      worldAct(setMega22Admin(state, b.id,
        { maintenanceLevel: (b.maintenanceLevel + 1) % 3 }, Date.now()),
      'Nível de manutenção ajustado.');
    };
  });
  body.querySelectorAll('[data-mega22-link]').forEach((btn) => {
    btn.onclick = () => {
      const [from, kind] = btn.dataset.mega22Link.split('|');
      worldAct(createMega22Link(state,
        { from: dec(from), to: 'origem', kind, capacity: 400 }, Date.now()),
      'Rede cósmica criada. 🕸️');
    };
  });
}

// ---------- Fase 23: fenômenos cósmicos e ciência avançada (offline) ----------
let phen23KnowledgeQuery = '';
let phen23KnowledgeCategory = 'todas';
function phen23MapSvg(p) {
  const stars = Array.from({ length: 90 }, (_, i) => {
    const x = ((i * 41) % 100); const y = ((i * 59) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.12}" fill="#fff3bf" opacity="0.8"/>`;
  }).join('');
  const bodies = p.phenomena.map((def) => {
    const known = def.record.knowledge >= 30;
    const color = def.gate.ok ? '#69db7c' : known ? '#ffd43b' : '#868e96';
    return `<g><circle cx="${def.x}" cy="${def.y}" r="4.6" fill="#1b2a4a" stroke="${color}" stroke-width="0.9"/>`
      + `<text x="${def.x}" y="${def.y + 1.7}" font-size="4.2" text-anchor="middle">${def.name.split(' ')[0]}</text>`
      + `<text x="${def.x}" y="${def.y + 8.8}" font-size="2.3" text-anchor="middle" fill="#e7f5ff">${escHtml(def.name.slice(2, 30))}</text>`
      + `<text x="${def.x}" y="${def.y + 11.8}" font-size="2.1" text-anchor="middle" fill="#d0bfff">conhec. ${Math.floor(def.record.knowledge)}/100 · dist. ${def.distance}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 104" style="width:100%;height:auto;background:radial-gradient(circle at 50% 50%,#2b1a5e,#070b1f 72%);border-radius:14px" role="img" aria-label="Mapa de fenômenos cósmicos fictícios">`
    + `${stars}${bodies}</svg>`
    + `<p class="online-note">Mapa de fenômenos fictícios/inspirados: verde = liberado p/ missão, `
    + `amarelo = conhecido (≥30), cinza = gating pendente (requisitos nos cartões abaixo).</p>`;
}
function renderPhen23(body, now) {
  const p = phen23Panel(state, now);
  const rep = p.report;
  const enc = (v) => encodeURIComponent(v);
  const mats = (obj) => Object.entries(obj || {})
    .map(([k, v]) => `${k} ${fmt(v)}`).join(' · ') || '—';
  let html = `<p class="stat-rows">🔭 <b>Fenômenos cósmicos & ciência avançada</b>
    · dia ${fmt(p.day)} · centros <b>${rep.centers}</b>
    · missões ativas <b>${rep.missions}</b>
    · pesquisas <b>${rep.researchDone}</b> concluídas
    · descobertas raras <b>${rep.discoveries}</b>
    · prestígio <b>${fmt(p.prestige)}</b> (não comprável)
    <br>Pontos de ciência (pool existente): <b>${fmt(p.sciencePoints)}</b>
    · conhecimento total de fenômenos <b>${fmt(rep.knowledgeTotal)}/1000</b></p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    <p class="online-note">⚠️ ${escHtml(p.cancelRule)}</p>
    <p class="online-note">📜 ${escHtml(p.ipRule)}</p>
    ${p.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${phen23MapSvg(p)}`;
  if (p.pendingEvent) {
    const ev = p.pendingEvent;
    html += `<div class="section-title">✨ Evento científico</div>`
      + worldCard(escHtml(ev.def.name),
        `${escHtml(ev.def.desc)}<br><span class="online-note">Janela até o dia ${fmt(ev.expiresDay)}; expirar não pune.</span>`,
        ev.def.options.map((o) => `<button class="act-btn primary" data-phen23-event="${o.id}">${escHtml(o.label)}${o.coins ? ` (🪙 ${fmt(o.coins)})` : ''}${o.science ? ` · +${o.science} ciência` : ''}${o.prestige ? ` · +${o.prestige} prestígio` : ''}</button>`).join(''));
  }
  html += `<div class="section-title">📊 Relatório / capacidade</div>
    <p class="stat-rows">Capacidade dos centros: <b>${rep.capacity.used}/${rep.capacity.slots}</b> slots
    · equipes agregadas ${fmt(rep.capacity.teams)} (pool populacional ${fmt(rep.capacity.researcherPool)},
    fator ${Math.round(rep.capacity.teamFactor * 100)}%)<br>
    Receitas 🪙 ${fmt(rep.finance.revenue)} · custos 🪙 ${fmt(rep.finance.costs)}
    · manutenção 🪙 ${fmt(rep.finance.maintenance)} · pagamentos 🪙 ${fmt(rep.finance.payouts)}
    · licenciamento 🪙 ${fmt(rep.finance.licensing)} · líquido 🪙 <b>${fmt(rep.netReturn)}</b><br>
    <span class="online-note">${escHtml(rep.note)} ${escHtml(rep.capacity.note)}</span></p>`;
  html += `<div class="section-title">🌌 Fenômenos exploráveis (ficção)</div>`;
  for (const def of p.phenomena) {
    const q = def.quotes.observacao;
    html += worldCard(`${escHtml(def.name)} <span class="online-note">(${escHtml(def.type)} · ${escHtml(p.areas[def.area].name)})</span>`,
      `${escHtml(def.characteristics)}<br>Oportunidade: ${escHtml(def.opportunity)}<br>
       Distância ${def.distance} · conhecimento <b>${Math.floor(def.record.knowledge)}/100</b>
       · missões ${def.record.missionsDone} · reserva ${fmt(def.record.reserve)}/${fmt(def.reserve)}
       (${escHtml(def.materialDef.name)})<br>
       Missão de observação: 🪙 ${fmt(q.coins)} · ${q.totalDays} dias · materiais ${escHtml(mats(q.materials))}
       · risco abstrato ${q.risk}/100 (teto atraso 15%/custo 5%)<br>
       Risco: ${escHtml(def.riskNote)}<br>
       Requisitos: estágio ${def.stageMin} · classificação ${def.classMin} · ciência ${def.scienceMin}
       · energia ${fmt(def.energyMin)}/dia · equipamento ${escHtml(p.areas[def.area].name)}
       ${def.gate.ok ? '· ✅ liberado' : `<br>⛔ ${escHtml(def.gate.error)}`}`,
      Object.entries(p.missionKinds).map(([kind, kd]) =>
        `<button class="act-btn ${kind === 'observacao' ? 'primary' : ''}" data-phen23-mission="${def.id}|${kind}" ${def.gate.ok ? '' : 'disabled'}>${escHtml(kd.name)} 🪙 ${fmt(def.quotes[kind].coins)}</button>`).join('')
      + `<button class="act-btn" data-phen23-mission-coop="${def.id}" ${def.gate.ok ? '' : 'disabled'}>🤝 Observação colaborativa (colônias + simulada)</button>`);
  }
  html += `<div class="section-title">🚀 Missões ativas</div>`
    + (p.missions.map((m) => worldCard(escHtml(m.def.name),
      `${escHtml(m.kindDef.name)} · ${escHtml(m.status)} · progresso ${m.progressPct}%
       (${Math.floor(m.progressDays)}/${m.totalDays} dias) · risco ${m.risk}/100<br>
       Participantes/shares: ${m.shares.map((s) => `${escHtml(s.name)} ${s.sharePct}%`).join(' · ')}`,
      `${m.status === 'active' ? `<button class="act-btn" data-phen23-mission-suspend="${enc(m.id)}">Suspender</button>` : `<button class="act-btn primary" data-phen23-mission-resume="${enc(m.id)}">Retomar</button>`}
       <button class="act-btn" data-phen23-mission-cancel="${enc(m.id)}">Cancelar</button>`)).join('')
      || '<p class="online-note">Nenhuma missão ativa. Libere um fenômeno construindo o centro especializado da área.</p>');
  html += `<div class="section-title">🧪 Centros científicos avançados</div>`;
  for (const def of p.centersCatalog) {
    html += worldCard(`${escHtml(def.name)} <span class="online-note">(${def.gate.count}/${def.cap} · ${escHtml(def.kind)})</span>`,
      `${escHtml(def.benefit)}<br>Áreas: ${def.areas.map((a) => escHtml(p.areas[a].name)).join(' · ')}<br>
       Custo 🪙 <b>${fmt(def.coins)}</b> · materiais ${escHtml(mats(def.materials))}
       · capacidade ${def.capacity} slots · equipes ${fmt(def.teams)}
       · manutenção 🪙 ${fmt(def.upkeepDay)}/dia · energia ${def.energyUse}/dia (rede F14)
       · ciência +${def.scienceDay}/dia · serviços 🪙 ${fmt(def.revenueDay)}/dia<br>
       Requisitos: estágio ${def.stageMin} · classificação ${def.classMin} · ciência ${def.scienceMin}
       ${def.gate.ok ? '· ✅ liberado' : `<br>⛔ ${escHtml(def.gate.error)}`}`,
      def.areas.slice(0, 4).map((area) =>
        `<button class="act-btn primary" data-phen23-build="${def.id}|${area}" ${def.gate.ok ? '' : 'disabled'}>Construir (${escHtml(p.areas[area].name)})</button>`).join(''));
  }
  html += `<div class="section-title">🏛️ Centros construídos</div>`
    + (p.centers.map((c) => worldCard(`${escHtml(c.name)} <span class="online-note">nível ${c.level}</span>`,
      `Especialização <b>${escHtml(p.areas[c.spec].name)}</b> · local ${escHtml(c.location)}
       · eficiência ${Math.round(c.efficiency * 100)}% · líquido ontem 🪙 ${fmt(c.lastNetDay)}
       · acumulado 🪙 ${fmt(c.cumulativeRevenue - c.cumulativeCosts)}`,
      `<button class="act-btn" data-phen23-upgrade="${enc(c.id)}" ${c.level >= 3 ? 'disabled' : ''}>Melhorar p/ nível ${Math.min(3, c.level + 1)}</button>`
      + c.def.areas.slice(0, 4).map((area) =>
        `<button class="act-btn" data-phen23-spec="${enc(c.id)}|${area}">Especializar: ${escHtml(p.areas[area].name)}</button>`).join(''))).join('')
      || '<p class="online-note">Nenhum centro construído ainda.</p>');
  html += `<div class="section-title">🔬 Pesquisa longa em etapas (8 áreas)</div>`;
  for (const def of p.researchCatalog) {
    html += worldCard(`${escHtml(def.name)} <span class="online-note">(${escHtml(p.areas[def.area].name)} · patamar ${def.tier})</span>`,
      `Benefício concreto: ${escHtml(def.benefit)}<br>
       ${def.points} pontos do pool de ciência existente · ${def.stages} etapas × ${def.stageDays} dias
       · etapa 🪙 ${fmt(def.stageQuote.coins)} + ${escHtml(mats(def.stageQuote.materials))}
       ${def.requires ? `· requer pesquisa anterior` : ''}
       ${def.done ? '· ✅ concluída (benefício ativo)' : def.gate.ok ? '· ✅ liberada' : `<br>⛔ ${escHtml(def.gate.error)}`}`,
      def.done ? '' : `<button class="act-btn primary" data-phen23-research="${def.id}" ${def.gate.ok ? '' : 'disabled'}>Iniciar pesquisa</button>`);
  }
  html += `<div class="section-title">🧬 Pesquisas em andamento</div>`
    + (p.research.map((r) => worldCard(escHtml(r.def.name),
      `${escHtml(r.status)} · etapa ${r.stage}/${r.def.stages} · progresso ${r.progressPct}%
       · próxima etapa 🪙 ${fmt(r.stageQuote.coins)} + ${escHtml(mats(r.stageQuote.materials))}<br>
       <span class="online-note">${escHtml(p.cancelRule)}</span>`,
      `${r.status === 'awaiting' ? `<button class="act-btn primary" data-phen23-fund-research="${r.id}">Financiar etapa ${r.stage}</button>` : ''}
       ${r.status === 'active' ? `<button class="act-btn" data-phen23-suspend-research="${r.id}">Suspender</button>` : ''}
       ${r.status === 'suspended' ? `<button class="act-btn primary" data-phen23-resume-research="${r.id}">Retomar</button>` : ''}
       <button class="act-btn" data-phen23-cancel-research="${r.id}">Cancelar</button>`)).join('')
      || '<p class="online-note">Nenhuma pesquisa em andamento.</p>');
  html += `<div class="section-title">✨ Descobertas raras (não repetitivas)</div>`;
  for (const def of p.discoveries) {
    const check = def.check;
    html += worldCard(`${escHtml(def.name)}${check.done ? ' ✅' : ''}`,
      `Efeito único limitado: ${escHtml(def.effect)}<br>
       Investimento 🪙 ${fmt(check.investment)} · prestígio +${def.prestige} (não comprável)<br>
       Condições reais: ${check.conditions.map((c) => `${c.ok ? '✅' : '⬜'} ${escHtml(c.label)}`).join('<br>')}`,
      check.done ? '' : `<button class="act-btn primary" data-phen23-discovery="${def.id}" ${check.ok ? '' : 'disabled'}>Registrar descoberta</button>`);
  }
  html += `<div class="section-title">💎 Materiais de alta tecnologia (fictícios)</div>`;
  for (const def of p.materials) {
    html += worldCard(`${escHtml(def.name)} <span class="online-note">estoque ${fmt(def.stock)}</span>`,
      `Raridade ${escHtml(def.rarity)} · valor 🪙 ${fmt(def.price)} · origem: ${escHtml(def.origin)}<br>
       Aplicações: ${escHtml(def.applications)} Disponibilidade: ${escHtml(def.availability)}<br>
       Extração: ${escHtml(def.extraction)}<br>
       Processamento: ${def.processing.batch} un. + ${escHtml(mats(def.processing.inputs))}
       → ${escHtml(mats(def.processing.outputs))} (recursos cósmicos p/ indústria/megaconstruções; conservação)
       · vendas hoje ${def.soldToday}/${def.sellCapDay} (teto diário)`,
      `<button class="act-btn" data-phen23-sell="${def.id}">Vender 5 (mercado, spread 10%)</button>
       <button class="act-btn primary" data-phen23-process="${def.id}">Processar 1 lote</button>`);
  }
  html += `<div class="section-title">🤝 Ciência colaborativa (simuladas rotuladas)</div>
    <p class="online-note">${escHtml(p.ipRule)} Jogadores reais: Online → 🔭 Fenômenos (servidor, escrow).</p>`;
  for (const def of p.jointCatalog) {
    html += worldCard(escHtml(def.name),
      `${escHtml(def.desc)}<br>Meta 🪙 ${fmt(def.goalCoins)} · ${def.stages} etapas × ${def.stageDays} dias
       · ciência ${fmt(def.science)} e prestígio ${def.prestige} divididos nas shares
       · licenciamento 🪙 ${fmt(def.licenseDay)}/dia dividido · área ${escHtml(p.areas[def.area].name)}`,
      `<button class="act-btn primary" data-phen23-joint-plan="${def.id}">Planejar com colônias + simulada</button>`);
  }
  html += p.joint.map((j) => worldCard(escHtml(j.name),
    `${escHtml(j.status)} · etapa ${j.stage}/${j.def.stages} · progresso ${j.progressPct}%
     · escrow 🪙 ${fmt(j.escrow)} · gasto 🪙 ${fmt(j.spentCoins)}<br>
     Custos/resultados/IP: ${j.shares.map((s) => `${escHtml(s.name)} ${s.sharePct}%`).join(' · ')}<br>
     <span class="online-note">${escHtml(p.cancelRule)}</span>`,
    `${j.status === 'planning' || j.status === 'awaiting' ? `<button class="act-btn primary" data-phen23-joint-fund="${enc(j.id)}">Financiar etapa ${j.stage}</button>` : ''}
     <button class="act-btn" data-phen23-joint-contribute="${enc(j.id)}">Contribuir escrow 🪙 500.000</button>
     ${j.status === 'active' ? `<button class="act-btn" data-phen23-joint-suspend="${enc(j.id)}">Suspender</button>` : ''}
     ${j.status === 'suspended' ? `<button class="act-btn primary" data-phen23-joint-resume="${enc(j.id)}">Retomar</button>` : ''}
     <button class="act-btn" data-phen23-joint-cancel="${enc(j.id)}">Cancelar (90%)</button>`)).join('');
  if (p.jointDone.length) {
    html += `<div class="section-title">📜 Projetos conjuntos concluídos / IP</div>`
      + p.jointDone.map((j) => `<p class="stat-rows">🤝 <b>${escHtml(j.name)}</b> · dia ${fmt(j.day)}
        · prestígio +${j.prestige} · IP/licenciamento: ${j.shares.map((s) => `${escHtml(s.name)} ${s.sharePct}%`).join(' · ')}</p>`).join('');
  }
  const knowledge = phen23Knowledge(state,
    { query: phen23KnowledgeQuery, category: phen23KnowledgeCategory }, now);
  html += `<div class="section-title">📚 Centro de conhecimento</div>
    <p class="online-note">${escHtml(knowledge.note)} ${knowledge.entries.length}/${knowledge.total} registros.</p>
    <div class="online-row">
      <input class="online-input" id="phen23-knowledge-q" placeholder="Buscar (ex.: pulsar, material, instituição)" value="${escHtml(phen23KnowledgeQuery)}">
      <button class="act-btn primary" id="phen23-knowledge-search">Buscar</button>
    </div>
    <div class="online-row">${knowledge.categories.map((cat) =>
      `<button class="act-btn ${phen23KnowledgeCategory === cat ? 'primary' : ''}" data-phen23-knowledge-cat="${cat}">${cat}</button>`).join('')}</div>`
    + knowledge.entries.slice(0, 30).map((e) =>
      `<p class="stat-rows"><span class="online-note">[${escHtml(e.category)}]</span> <b>${escHtml(e.title)}</b><br>
       <span class="online-note">${escHtml(e.body)}</span></p>`).join('');
  html += `<div class="section-title">🏳️ Civilizações simuladas</div>
    <p class="online-note">Simuladas e rotuladas, mesmo catálogo/tetos/gating, sem vantagem. ~Zero jogadores reais; cooperação real fica em Online → 🔭 Fenômenos.</p>`
    + p.npc.map((civ) => `<p class="stat-rows"><b>${escHtml(civ.name)}</b> (simulada)
      · tecnologia ${civ.technology} · centros ${civ.centers} · pesquisas ${civ.research}
      · descobertas ${civ.discoveries} · fenômenos conhecidos ${civ.phenomenaKnown}
      · prestígio ${civ.prestige}</p>`).join('');
  if (p.series.length) {
    html += `<div class="section-title">📈 Série mensal</div>`
      + p.series.slice(0, 8).map((s) => `<p class="stat-rows">Dia ${fmt(s.day)}:
        centros ${s.centers} · conhecimento ${fmt(s.knowledge)}
        · descobertas ${s.discoveries} · líquido/dia 🪙 ${fmt(s.netDay)}</p>`).join('');
  }
  html += `<div class="section-title">📜 Histórico</div>`
    + (p.history.slice(0, 20).map((h) => `<p class="stat-rows">Dia ${fmt(h.day)} —
      <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>');
  body.innerHTML = html;
  const dec = (v) => decodeURIComponent(v);
  const coopPartners = () => {
    const partners = p.participants
      .filter((x) => x.kind === 'colonia' || x.kind === 'cidade')
      .slice(0, 3).map((x) => x.id);
    const simulated = p.participants.find((x) => x.kind === 'simulada');
    if (simulated) partners.push(simulated.id);
    return partners;
  };
  body.querySelectorAll('[data-phen23-event]').forEach((btn) => {
    btn.onclick = () => worldAct(respondPhen23Event(state,
      btn.dataset.phen23Event, Date.now()), 'Evento científico decidido. ✨');
  });
  body.querySelectorAll('[data-phen23-mission]').forEach((btn) => {
    btn.onclick = () => {
      const [id, kind] = btn.dataset.phen23Mission.split('|');
      worldAct(startPhen23Mission(state, id, kind, {}, Date.now()),
        'Missão científica iniciada. 🚀');
    };
  });
  body.querySelectorAll('[data-phen23-mission-coop]').forEach((btn) => {
    btn.onclick = () => worldAct(startPhen23Mission(state,
      btn.dataset.phen23MissionCoop, 'observacao',
      { participants: coopPartners() }, Date.now()),
    'Missão colaborativa iniciada (shares transparentes). 🤝');
  });
  for (const [attr, action, msg] of [
    ['phen23MissionSuspend', 'suspend', 'Missão suspensa. ⏸️'],
    ['phen23MissionResume', 'resume', 'Missão retomada. ▶️'],
    ['phen23MissionCancel', 'cancel', 'Missão cancelada.']]) {
    body.querySelectorAll(`[data-${attr.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`)
      .forEach((btn) => {
        btn.onclick = () => worldAct(setPhen23MissionStatus(state,
          dec(btn.dataset[attr]), action, Date.now()), msg);
      });
  }
  body.querySelectorAll('[data-phen23-build]').forEach((btn) => {
    btn.onclick = () => {
      const [kind, spec] = btn.dataset.phen23Build.split('|');
      worldAct(buildPhen23Center(state, kind, { spec }, Date.now()),
        'Centro científico construído. 🧪');
    };
  });
  body.querySelectorAll('[data-phen23-upgrade]').forEach((btn) => {
    btn.onclick = () => worldAct(upgradePhen23Center(state,
      dec(btn.dataset.phen23Upgrade), Date.now()),
    'Centro melhorado. ⬆️');
  });
  body.querySelectorAll('[data-phen23-spec]').forEach((btn) => {
    btn.onclick = () => {
      const [id, spec] = btn.dataset.phen23Spec.split('|');
      worldAct(setPhen23CenterSpec(state, dec(id), spec, Date.now()),
        'Especialização ajustada.');
    };
  });
  body.querySelectorAll('[data-phen23-research]').forEach((btn) => {
    btn.onclick = () => worldAct(startPhen23Research(state,
      btn.dataset.phen23Research, Date.now()),
    'Pesquisa iniciada: financie a primeira etapa. 🔬');
  });
  body.querySelectorAll('[data-phen23-fund-research]').forEach((btn) => {
    btn.onclick = () => worldAct(fundPhen23ResearchStage(state,
      btn.dataset.phen23FundResearch, Date.now()),
    'Etapa de pesquisa financiada. 🧪');
  });
  for (const [attr, action, msg] of [
    ['phen23SuspendResearch', 'suspend', 'Pesquisa suspensa. ⏸️'],
    ['phen23ResumeResearch', 'resume', 'Pesquisa retomada. ▶️'],
    ['phen23CancelResearch', 'cancel', 'Pesquisa cancelada (regra exibida).']]) {
    body.querySelectorAll(`[data-${attr.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`)
      .forEach((btn) => {
        btn.onclick = () => worldAct(setPhen23ResearchStatus(state,
          btn.dataset[attr], action, Date.now()), msg);
      });
  }
  body.querySelectorAll('[data-phen23-discovery]').forEach((btn) => {
    btn.onclick = () => worldAct(claimPhen23Discovery(state,
      btn.dataset.phen23Discovery,
      { participants: coopPartners() }, Date.now()),
    'Descoberta rara registrada! ✨');
  });
  body.querySelectorAll('[data-phen23-sell]').forEach((btn) => {
    btn.onclick = () => worldAct(sellPhen23Material(state,
      btn.dataset.phen23Sell, 5, Date.now()), 'Material vendido. 💰');
  });
  body.querySelectorAll('[data-phen23-process]').forEach((btn) => {
    btn.onclick = () => worldAct(processPhen23Material(state,
      btn.dataset.phen23Process, 1, Date.now()),
    'Material processado (conservação). 🏭');
  });
  body.querySelectorAll('[data-phen23-joint-plan]').forEach((btn) => {
    btn.onclick = () => worldAct(planPhen23Joint(state,
      btn.dataset.phen23JointPlan,
      { participants: coopPartners() }, Date.now()),
    'Projeto conjunto planejado (IP proporcional). 🤝');
  });
  body.querySelectorAll('[data-phen23-joint-fund]').forEach((btn) => {
    btn.onclick = () => worldAct(fundPhen23JointStage(state,
      dec(btn.dataset.phen23JointFund), Date.now()),
    'Etapa conjunta financiada. 🤝');
  });
  body.querySelectorAll('[data-phen23-joint-contribute]').forEach((btn) => {
    btn.onclick = () => worldAct(contributePhen23Joint(state,
      dec(btn.dataset.phen23JointContribute), 500000, Date.now()),
    'Contribuição em escrow registrada. 💰');
  });
  for (const [attr, action, msg] of [
    ['phen23JointSuspend', 'suspend', 'Projeto conjunto suspenso. ⏸️'],
    ['phen23JointResume', 'resume', 'Projeto conjunto retomado. ▶️'],
    ['phen23JointCancel', 'cancel', 'Projeto cancelado (reembolso 90%).']]) {
    body.querySelectorAll(`[data-${attr.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}]`)
      .forEach((btn) => {
        btn.onclick = () => worldAct(setPhen23JointStatus(state,
          dec(btn.dataset[attr]), action, Date.now()), msg);
      });
  }
  const searchBtn = body.querySelector('#phen23-knowledge-search');
  if (searchBtn) {
    searchBtn.onclick = () => {
      phen23KnowledgeQuery = body.querySelector('#phen23-knowledge-q').value;
      renderWorld();
    };
  }
  body.querySelectorAll('[data-phen23-knowledge-cat]').forEach((btn) => {
    btn.onclick = () => {
      phen23KnowledgeCategory = btn.dataset.phen23KnowledgeCat;
      renderWorld();
    };
  });
}


// ---------- Fase 24: governança cósmica e ordem universal (offline) ----------
function renderGov24(body, now) {
  const p = gov24Panel(state, now);
  const rep = p.report;
  const enc = (v) => encodeURIComponent(v);
  let html = `<p class="stat-rows">🏛️ <b>Governança cósmica & ordem universal</b>
    · dia ${fmt(p.day)} · organizações <b>${rep.organizations}</b>
    (suas <b>${rep.myOrganizations}</b>) · leis vigentes <b>${rep.lawsActive}</b>
    · assembleias abertas <b>${rep.proposalsOpen}</b>
    · projetos coletivos <b>${rep.projectsActive}</b> ativos/${rep.projectsDone} concluídos
    · tratados <b>${rep.treatiesActive}</b> · prestígio <b>${fmt(p.prestige)}</b> (não comprável)<br>
    ⚖️ Estabilidade universal <b>${rep.stability}/100</b> · fundos coletivos 🪙 <b>${fmt(rep.fundTotal)}</b>
    · efeitos diários: receita 🪙 ${fmt(p.effects.benefitDay)} − custos 🪙 ${fmt(p.effects.costDay)}
    = líquido 🪙 <b>${fmt(p.effects.netDay)}</b>${p.effects.scienceDay ? ` · +${p.effects.scienceDay} ciência/dia` : ''}</p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    <p class="online-note">🗳️ ${escHtml(p.voteRule)}</p>
    <p class="online-note">💰 ${escHtml(p.fundRule)}</p>
    <p class="online-note">🛡️ ${escHtml(p.securityRule)}</p>
    ${p.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    <div class="section-title">✅ Consentimento de cotas</div>
    <p class="stat-rows">Cotas automáticas: <b>${p.consent.autoDues ? `autorizadas até 🪙 ${fmt(p.consent.duesCapDay)}/dia` : 'desligadas (nada é debitado sem você)'}</b></p>
    <div class="panel-actions">
      <button class="act-btn primary" id="gov24-dues-on">Autorizar cotas até 🪙 20.000/dia</button>
      <button class="act-btn" id="gov24-dues-off">Desligar cotas automáticas</button>
    </div>`;
  html += `<div class="section-title">🏛️ Organizações interestelares</div>`;
  for (const org of p.organizations) {
    const weights = org.weights.map((w) => {
      const member = org.members.find((m) => m.id === w.memberId);
      return `${escHtml(member ? member.name : w.memberId)} · ${escHtml(member ? member.representative : '')} · peso ${w.cappedWeight} (${w.sharePct}%)`;
    }).join('<br>');
    const myActions = org.mine
      ? `<button class="act-btn primary" data-gov24-contribute="${enc(org.id)}">Contribuir 🪙 500.000 ao fundo</button>
         <button class="act-btn" data-gov24-budget="${enc(org.id)}">Propor orçamento 🪙 2.000.000</button>
         <button class="act-btn" data-gov24-election="${enc(org.id)}">Propor minha eleição</button>
         ${org.def.lawAreas.map((area) => {
           const law = p.lawsCatalog.find((l) => l.area === area
             && !org.laws.some((x) => x.lawId === l.id && x.status === 'enacted'));
           return law ? `<button class="act-btn" data-gov24-law="${enc(org.id)}|${law.id}">Propor lei: ${escHtml(law.name)}</button>` : '';
         }).join('')}
         ${org.laws.filter((l) => l.status === 'enacted').map((l) =>
           `<button class="act-btn" data-gov24-revoke="${enc(org.id)}|${l.lawId}">Propor revogação: ${escHtml(l.def.name)}</button>`).join('')}
         ${org.def.projectKinds.map((kind) =>
           `<button class="act-btn" data-gov24-project-create="${enc(org.id)}|${kind}">Projeto: ${escHtml(p.projectKinds[kind].name)}</button>`).join('')}
         <button class="act-btn" data-gov24-invest="${enc(org.id)}">Investir 🪙 500.000 do fundo (autorizado)</button>
         <button class="act-btn" data-gov24-leave="${enc(org.id)}">Sair</button>`
      : `<button class="act-btn primary" data-gov24-join="${enc(org.id)}" ${org.gate.ok ? '' : 'disabled'}>Aderir com representante</button>`;
    html += worldCard(`${escHtml(org.name)} <span class="online-note">(${escHtml(org.def.name)}${org.mine ? ' · você é membro' : ''})</span>`,
      `“${escHtml(org.motto)}” · Objetivo: ${escHtml(org.objective)}<br>
       Regras: ${org.rules.map(escHtml).join(' · ')}<br>
       Liderança: <b>${escHtml((org.members.find((m) => m.id === org.leaderId) || {}).name || org.leaderId)}</b>
       (mandato desde o dia ${fmt(org.leaderSinceDay)}, ${org.leaderTerms} mandato(s), máx 2)
       · quórum ${org.quorumPct}% · maioria ${org.approvalPct}% · prazo ${org.voteDays} dias
       · cota 🪙 ${fmt(org.duesDay)}/dia (só com consentimento)<br>
       💰 Fundo coletivo 🪙 <b>${fmt(org.fund.balance)}</b> · orçamento autorizado 🪙 ${fmt(org.fund.authorizedBudget)}
       · estabilidade <b>${org.stabilityInfo.score}/100</b> · maior peso ${org.stabilityInfo.maxWeightSharePct}% (teto 25%)<br>
       Membros/representantes/pesos:<br>${weights}
       ${org.gate.ok || org.mine ? '' : `<br>⛔ Requer: ${escHtml(org.gate.missing.join('; '))}`}
       ${org.ledger.length ? `<br><span class="online-note">Ledger recente: ${org.ledger.slice(0, 4).map((e) => `dia ${fmt(e.day)} ${escHtml(e.kind)} ${e.amount >= 0 ? '+' : ''}🪙 ${fmt(e.amount)} → saldo 🪙 ${fmt(e.balanceAfter)}`).join(' · ')}</span>` : ''}`,
      myActions);
  }
  html += `<div class="section-title">🌱 Fundar organização</div>
    <div class="panel-actions">${Object.entries(p.orgTypes).map(([type, def]) =>
      `<button class="act-btn" data-gov24-found="${type}">Fundar ${escHtml(def.name)} · 🪙 ${fmt(def.foundingCost)} ao fundo</button>`).join('')}</div>
    <p class="online-note">A contribuição fundadora entra no fundo coletivo (ledger); civilizações simuladas afins podem aderir sob as mesmas regras.</p>`;
  html += `<div class="section-title">🗳️ Assembleias e votações</div>`
    + (p.proposals.map((proposal) => worldCard(
      `${escHtml(proposal.title)} <span class="online-note">(${escHtml(proposal.orgName)} · ${escHtml(proposal.status)})</span>`,
      `Prazo até o dia ${fmt(proposal.endsDay)} · placar sim ${proposal.tally ? proposal.tally.yes : 0}
       × não ${proposal.tally ? proposal.tally.no : 0} × abstenção ${proposal.tally ? proposal.tally.abstain : 0}
       · quórum ${proposal.tally ? proposal.tally.quorumPct : 0}%/${proposal.tally ? proposal.tally.quorumNeededPct : 0}%
       · maioria ${proposal.tally ? proposal.tally.approvalPct : 0}%/${proposal.tally ? proposal.tally.approvalNeededPct : 0}%
       ${proposal.myVote ? `· seu voto: <b>${escHtml(proposal.myVote)}</b>` : ''}
       ${proposal.result ? `<br>${escHtml(proposal.result)}` : ''}
       <br><span class="online-note">Votar nunca transfere recursos; orçamento aprovado só autoriza gasto futuro.</span>`,
      proposal.status === 'open'
        ? `<button class="act-btn primary" data-gov24-vote="${enc(proposal.id)}|sim">Votar sim</button>
           <button class="act-btn" data-gov24-vote="${enc(proposal.id)}|nao">Votar não</button>
           <button class="act-btn" data-gov24-vote="${enc(proposal.id)}|abstencao">Abstenção</button>
           <button class="act-btn" data-gov24-close="${enc(proposal.id)}">Encerrar (prazo/todos votaram)</button>`
        : '')).join('')
      || '<p class="online-note">Nenhuma assembleia ainda. Adira a uma organização e proponha uma lei, orçamento ou projeto.</p>');
  html += `<div class="section-title">📜 Legislação interestelar</div>`
    + (p.laws.map((law) => `<p class="stat-rows"><b>${escHtml(law.def.name)}</b>
      (${escHtml(p.lawAreas[law.def.area])} · ${escHtml(law.orgName)} · ${escHtml(law.status)}
      · vigência até o dia ${fmt(law.expiresDay)})<br>
      <span class="online-note">${escHtml(law.def.desc)} Consequências: ${escHtml(law.explanation)}</span></p>`).join('')
      || '<p class="online-note">Nenhuma lei registrada.</p>');
  html += `<div class="section-title">🏗️ Projetos de interesse coletivo</div>`
    + (p.projects.map((project) => worldCard(
      `${escHtml(project.name)} <span class="online-note">(${escHtml(project.orgName)} · ${escHtml(project.status)})</span>`,
      `${escHtml(project.def.desc)}<br>Escrow 🪙 ${fmt(project.escrow)} de 🪙 ${fmt(project.goalCoins)}
       (${project.progressPct}%) · gasto 🪙 ${fmt(project.spent)} · benefícios pagos 🪙 ${fmt(project.benefitPaid)}
       (teto 125% da meta)<br>Shares: ${project.shares.map((s) => `${escHtml(s.id)} ${s.sharePct}%`).join(' · ') || '—'}`,
      project.status === 'planning'
        ? `<button class="act-btn primary" data-gov24-project-contribute="${enc(project.id)}">Contribuir escrow 🪙 1.000.000</button>
           <button class="act-btn" data-gov24-project-fund="${enc(project.id)}">Financiar 🪙 1.000.000 do fundo autorizado</button>
           <button class="act-btn" data-gov24-project-cancel="${enc(project.id)}">Cancelar (reembolso 90%)</button>`
        : '')).join('')
      || '<p class="online-note">Nenhum projeto coletivo ainda.</p>');
  html += `<div class="section-title">🤝 Diplomacia avançada</div>`;
  for (const civ of p.npc) {
    html += worldCard(`${escHtml(civ.name)} <span class="online-note">(simulada · relação ${civ.relation})</span>`,
      `Organizações ${civ.organizations} · lideranças ${civ.leaderships} · contribuído 🪙 ${fmt(civ.contributed)} · prestígio ${civ.prestige}<br>
       <span class="online-note">${escHtml(civ.note)}</span>`,
      `${Object.entries(p.treatyKinds).map(([kind, def]) =>
        `<button class="act-btn" data-gov24-treaty="${civ.id}|${kind}">${escHtml(def.name)}</button>`).join('')}
       <button class="act-btn" data-gov24-dispute="${civ.id}">Abrir disputa diplomática</button>
       <button class="act-btn" data-gov24-sanction="${civ.id}">Sanção abstrata nível 1 (4%, reversível)</button>`);
  }
  if (p.treaties.length) {
    html += `<div class="section-title">📜 Tratados</div>`
      + p.treaties.map((t) => worldCard(
        `${escHtml(t.def.name)} — ${escHtml(t.civName)} (simulada) <span class="online-note">(${escHtml(t.status)})</span>`,
        `Termos: ${t.terms.durationDays} dias · custo 🪙 ${fmt(t.terms.dailyCost)}/dia · benefício 🪙 ${fmt(t.terms.dailyBenefit)}/dia
         ${t.terms.scienceDay ? `· +${t.terms.scienceDay} ciência/dia` : ''}
         ${t.counterTerms ? `<br>Contraproposta: ${t.counterTerms.durationDays} dias · custo 🪙 ${fmt(t.counterTerms.dailyCost)}/dia · benefício 🪙 ${fmt(t.counterTerms.dailyBenefit)}/dia` : ''}
         <br><span class="online-note">${escHtml(t.note || t.def.desc)}</span>`,
        t.status === 'counter'
          ? `<button class="act-btn primary" data-gov24-treaty-accept="${enc(t.id)}">Aceitar contraproposta</button>
             <button class="act-btn" data-gov24-treaty-reject="${enc(t.id)}">Recusar</button>`
          : t.status === 'active'
            ? `<button class="act-btn" data-gov24-treaty-end="${enc(t.id)}">Encerrar tratado</button>` : '')).join('');
  }
  if (p.sanctions.length) {
    html += `<div class="section-title">⚖️ Sanções abstratas (teto coordenado 15%)</div>`
      + p.sanctions.map((s) => `<p class="stat-rows">${escHtml(s.fromId)} → ${escHtml(s.toId)}
        · ${s.pct}% · ${escHtml(s.status)} · até o dia ${fmt(s.endsDay)} · custo acumulado 🪙 ${fmt(s.totalCost)}
        ${s.status === 'active' ? `<button class="act-btn" data-gov24-sanction-lift="${enc(s.id)}">Levantar (reverter)</button>` : ''}</p>`).join('');
  }
  if (p.disputes.length) {
    html += `<div class="section-title">🕊️ Disputas (resolução sempre diplomática)</div>`
      + p.disputes.map((d) => worldCard(
        `${escHtml(d.topic)} — ${escHtml(d.civName)} (simulada) <span class="online-note">(${escHtml(d.status)})</span>`,
        escHtml(d.resolution || 'Negocie, peça mediação, arbitragem ou administração compartilhada.'),
        d.status !== 'resolved'
          ? `<button class="act-btn primary" data-gov24-dispute-resolve="${enc(d.id)}|negociar">Negociar 50%</button>
             <button class="act-btn" data-gov24-dispute-resolve="${enc(d.id)}|mediacao">Mediação</button>
             <button class="act-btn" data-gov24-dispute-resolve="${enc(d.id)}|arbitragem">Arbitragem</button>
             <button class="act-btn" data-gov24-dispute-resolve="${enc(d.id)}|compartilhada">Administração compartilhada</button>`
          : '')).join('');
  }
  html += `<div class="section-title">🛡️ Segurança e apelações</div>`
    + (p.security.flags.map((flag) => `<p class="stat-rows"><b>${escHtml(flag.kind)}</b>
      · ${escHtml(flag.status)} · dia ${fmt(flag.day)}<br>
      <span class="online-note">${escHtml(flag.detail)}</span>
      ${flag.status === 'open' ? `<button class="act-btn" data-gov24-appeal="${enc(flag.id)}">Apelar</button>` : ''}</p>`).join('')
      || '<p class="online-note">Nenhuma sinalização. Heurísticas só sinalizam para revisão, sem punição automática.</p>');
  if (p.series.length) {
    html += `<div class="section-title">📈 Série mensal de estabilidade</div>`
      + p.series.slice(0, 8).map((s) => `<p class="stat-rows">Dia ${fmt(s.day)}:
        estabilidade ${s.stability}/100 · fundos 🪙 ${fmt(s.fundTotal)} · leis ${s.laws}</p>`).join('');
  }
  html += `<div class="section-title">📜 Histórico diplomático completo</div>`
    + (p.history.slice(0, 30).map((h) => `<p class="stat-rows">Dia ${fmt(h.day)}
      <span class="online-note">[${escHtml(h.category)}]</span> <b>${escHtml(h.title)}</b><br>
      <span class="online-note">${escHtml(h.body)}</span></p>`).join('')
      || '<p class="online-note">Sem registros ainda.</p>')
    + `<p class="online-note">Governança entre jogadores reais: Online → 🏛️ Governança (servidor autoritativo, escrow/idempotência). ~Zero jogadores reais hoje.</p>`;
  body.innerHTML = html;
  const dec = (v) => decodeURIComponent(v);
  const bind = (selector, fn) => body.querySelectorAll(selector)
    .forEach((btn) => { btn.onclick = () => fn(btn); });
  const duesOn = body.querySelector('#gov24-dues-on');
  if (duesOn) duesOn.onclick = () => worldAct(
    setGov24DuesConsent(state, true, 20000, Date.now()),
    'Cotas consentidas com teto. ✅');
  const duesOff = body.querySelector('#gov24-dues-off');
  if (duesOff) duesOff.onclick = () => worldAct(
    setGov24DuesConsent(state, false, 0, Date.now()),
    'Cotas automáticas desligadas.');
  bind('[data-gov24-join]', (btn) => worldAct(joinGov24Org(state,
    dec(btn.dataset.gov24Join), {}, Date.now()), 'Adesão registrada. 🏛️'));
  bind('[data-gov24-leave]', (btn) => worldAct(leaveGov24Org(state,
    dec(btn.dataset.gov24Leave), Date.now()), 'Saída registrada.'));
  bind('[data-gov24-found]', (btn) => worldAct(foundGov24Org(state,
    btn.dataset.gov24Found, {}, Date.now()), 'Organização fundada! 🏛️'));
  bind('[data-gov24-contribute]', (btn) => worldAct(
    contributeGov24Fund(state, dec(btn.dataset.gov24Contribute),
      500000, Date.now()), 'Contribuição ao fundo registrada. 💰'));
  bind('[data-gov24-budget]', (btn) => worldAct(proposeGov24(state,
    dec(btn.dataset.gov24Budget), 'orcamento',
    { amount: 2000000 }, Date.now()), 'Orçamento em assembleia. 🗳️'));
  bind('[data-gov24-election]', (btn) => worldAct(proposeGov24(state,
    dec(btn.dataset.gov24Election), 'eleicao',
    { candidateId: 'voce' }, Date.now()), 'Eleição em assembleia. 🗳️'));
  bind('[data-gov24-law]', (btn) => {
    const [orgId, lawId] = btn.dataset.gov24Law.split('|');
    worldAct(proposeGov24(state, dec(orgId), 'lei', { lawId },
      Date.now()), 'Lei em assembleia. 📜');
  });
  bind('[data-gov24-revoke]', (btn) => {
    const [orgId, lawId] = btn.dataset.gov24Revoke.split('|');
    worldAct(proposeGov24(state, dec(orgId), 'revogacao', { lawId },
      Date.now()), 'Revogação em assembleia. ↩️');
  });
  bind('[data-gov24-project-create]', (btn) => {
    const [orgId, kind] = btn.dataset.gov24ProjectCreate.split('|');
    worldAct(createGov24Project(state, dec(orgId), kind, Date.now()),
      'Projeto coletivo criado. 🏗️');
  });
  bind('[data-gov24-invest]', (btn) => worldAct(investGov24Fund(state,
    dec(btn.dataset.gov24Invest), 500000, Date.now()),
    'Investimento do fundo registrado. 📈'));
  bind('[data-gov24-vote]', (btn) => {
    const [proposalId, vote] = btn.dataset.gov24Vote.split('|');
    worldAct(voteGov24(state, dec(proposalId), vote, Date.now()),
      'Voto registrado (sem transferir recursos). 🗳️');
  });
  bind('[data-gov24-close]', (btn) => worldAct(
    closeGov24Proposal(state, dec(btn.dataset.gov24Close), Date.now()),
    'Assembleia encerrada. 🏛️'));
  bind('[data-gov24-project-contribute]', (btn) => worldAct(
    contributeGov24Project(state,
      dec(btn.dataset.gov24ProjectContribute), 1000000, Date.now()),
    'Escrow do projeto registrado. 💰'));
  bind('[data-gov24-project-fund]', (btn) => worldAct(
    fundGov24ProjectFromFund(state,
      dec(btn.dataset.gov24ProjectFund), 1000000, Date.now()),
    'Fundo financiou dentro do orçamento autorizado. 💰'));
  bind('[data-gov24-project-cancel]', (btn) => worldAct(
    cancelGov24Project(state, dec(btn.dataset.gov24ProjectCancel),
      Date.now()), 'Projeto cancelado (reembolso 90%).'));
  bind('[data-gov24-treaty]', (btn) => {
    const [civId, kind] = btn.dataset.gov24Treaty.split('|');
    worldAct(proposeGov24Treaty(state, civId, kind, {}, Date.now()),
      'Proposta diplomática enviada. 🤝');
  });
  bind('[data-gov24-treaty-accept]', (btn) => worldAct(
    respondGov24Treaty(state, dec(btn.dataset.gov24TreatyAccept),
      true, Date.now()), 'Tratado assinado. 📜'));
  bind('[data-gov24-treaty-reject]', (btn) => worldAct(
    respondGov24Treaty(state, dec(btn.dataset.gov24TreatyReject),
      false, Date.now()), 'Contraproposta recusada.'));
  bind('[data-gov24-treaty-end]', (btn) => worldAct(
    endGov24Treaty(state, dec(btn.dataset.gov24TreatyEnd), Date.now()),
    'Tratado encerrado diplomaticamente.'));
  bind('[data-gov24-dispute]', (btn) => worldAct(openGov24Dispute(
    state, btn.dataset.gov24Dispute, 'rota comercial compartilhada',
    Date.now()), 'Disputa aberta (resolução diplomática). 🕊️'));
  bind('[data-gov24-dispute-resolve]', (btn) => {
    const [disputeId, mode] = btn.dataset.gov24DisputeResolve
      .split('|');
    worldAct(resolveGov24Dispute(state, dec(disputeId), mode, 50,
      Date.now()), 'Resolução diplomática registrada. 🕊️');
  });
  bind('[data-gov24-sanction]', (btn) => worldAct(
    applyGov24Sanction(state, btn.dataset.gov24Sanction, 1, {},
      Date.now()), 'Sanção abstrata aplicada (reversível). ⚖️'));
  bind('[data-gov24-sanction-lift]', (btn) => worldAct(
    liftGov24Sanction(state, dec(btn.dataset.gov24SanctionLift),
      Date.now()), 'Sanção levantada. ⚖️'));
  bind('[data-gov24-appeal]', (btn) => worldAct(appealGov24Flag(state,
    dec(btn.dataset.gov24Appeal),
    'Solicito revisão: ação legítima dentro das regras.',
    Date.now()), 'Apelação registrada (sem punição automática). 🛡️'));
}

function renderPost21(body, now) {
  const p = postPanel(state, now);
  const st = p.stage;
  const rep = p.report;
  const enc = (v) => encodeURIComponent(v);
  let html = `<p class="stat-rows">🌌 <b>Civilização pós-planetária</b>
    · dia ${fmt(p.day)} · <b>${escHtml(st.current.name)}</b> (${st.score} pts)
    · classificação F14: ${escHtml(st.classification.current.name)}</p>
    <p class="online-note">${escHtml(p.honestyNote)}</p>
    ${p.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${post21MapSvg(p)}
    <div class="section-title">♾️ Estágio civilizacional (capacidades reais)</div>
    <p class="stat-rows">${escHtml(st.formula)}<br>
    ${st.caps.map((c) => `⛔ ${escHtml(c)}`).join('<br>')}
    ${st.next ? `<br>Próximo: <b>${escHtml(st.next.name)}</b> — nota ${st.next.minScore} (faltam ${st.scoreMissing} pts)${st.missing.length ? ` · marcos faltando: ${st.missing.map((m) => `${escHtml(m.key)} ${m.have}/${m.need}`).join(', ')}` : ''}<br><span class="online-note">Desbloqueia: ${escHtml(st.next.unlocks)}</span>` : '<br>Estágio máximo alcançado.'}</p>`
    + Object.entries(st.capacities).map(([key, value]) =>
      needBar(`${st.capacityLabels[key]} (peso ${st.weights[key]}%)`, value)).join('')
    + `<p class="stat-rows">${p.stages.map((s) => `${s.index <= st.index ? '✅' : '🔒'} ${escHtml(s.name)} <span class="online-note">(${s.minScore} pts)</span>`).join('<br>')}</p>
    <div class="section-title">📊 Relatório pós-planetário</div>
    <p class="stat-rows">Nós <b>${rep.nodes}</b> · população total 👥 <b>${fmt(rep.totalPopulation)}</b>
    · fora da origem 👥 <b>${fmt(rep.offWorldPopulation)}</b> (${rep.distributedSharePct}%)
    · dependência da origem <b>${rep.originDependence}%</b><br>
    Produtividade <b>${rep.productivity}/100</b> · eficiência <b>${rep.efficiency}/100</b>
    · instituições <b>${rep.institutions}</b> · governos regionais <b>${rep.regions}</b>
    · investimentos ativos <b>${rep.activeInvestments}</b><br>
    Receitas 🪙 ${fmt(rep.revenue)} · custos 🪙 ${fmt(rep.costs)}
    · líquido 🪙 <b>${fmt(rep.netReturn)}</b><br>
    <span class="online-note">${escHtml(rep.note)}</span></p>
    <div class="section-title">👥 Sociedade distribuída</div>
    <p class="stat-rows">Autossuficiência média <b>${p.society.selfSufficiency}/100</b>
    · satisfação ${p.society.satisfaction} · educação ${p.society.education}
    · desigualdade ${p.society.inequality} · tensão cultural ${p.society.culturalTension}
    · latência média ${p.society.avgLatency} · identidades ${p.society.identities}<br>
    <span class="online-note">${escHtml(p.society.note)}</span></p>`;
  for (const node of p.nodes) {
    const institutionButtons = Object.entries(p.institutionKinds)
      .map(([kind, def]) => `<button class="act-btn" data-post21-inst="${enc(node.id)}|${kind}" ${st.index >= def.stageMin ? '' : 'disabled'}>${escHtml(def.name)} · 🪙 ${fmt(def.coins)}</button>`).join('');
    const cultureButtons = node.kind === 'origem' ? ''
      : Object.entries(p.cultureActions)
        .map(([action, def]) => `<button class="act-btn" data-post21-culture="${enc(node.id)}|${action}" ${st.index >= 1 ? '' : 'disabled'}>${escHtml(def.name)} · 🪙 ${fmt(def.coins)}</button>`).join('');
    html += worldCard(escHtml(node.name),
      `👥 ${fmt(node.pop)} · distância ${node.distance} · latência ${node.latency}`
      + ` · autossuficiência ${node.selfSufficiency}% · dependência da origem ${node.originDependence}%<br>`
      + `Satisfação ${Math.round(node.satisfaction)} · educação ${Math.round(node.education)}`
      + ` · autonomia ${Math.round(node.autonomy)} · eficiência administrativa ${node.adminEfficiency}%`
      + ` · instituições ${node.institutions}<br>`
      + `🎭 Identidade (${escHtml(node.culture.label)}): ${escHtml(node.culture.traits.tradicao)}; `
      + `${escHtml(node.culture.traits.arquitetura)}; ${escHtml(node.culture.traits.arte)}; `
      + `filosofia: ${escHtml(node.culture.traits.filosofia)}<br>`
      + `Divergência ${node.culture.divergence} · integração ${node.culture.integration}`
      + ` · tensão ${node.culture.tension} · patrimônio ${node.culture.heritage}`
      + `${node.note ? `<br><span class="online-note">${escHtml(node.note)}</span>` : ''}`,
      institutionButtons + cultureButtons)
      + needBar('Autossuficiência', node.selfSufficiency);
  }
  html += `<div class="section-title">🤖 IA civilizacional (você no controle)</div>
    <p class="stat-rows">Estado: <b>${p.ai.enabled ? 'ligada' : 'desligada'}</b>
    · modelo <b>${escHtml(p.ai.models[p.ai.model].name)}</b>
    · teto diário 🪙 ${fmt(p.ai.dailyCap)} · reserva 🪙 ${fmt(p.ai.reserveCoins)}
    · gasto hoje 🪙 ${fmt(p.ai.spentWindow.spent)}<br>
    <span class="online-note">${escHtml(p.ai.models[p.ai.model].desc)}
    Nunca gasta gemas, nunca decide estratégia, histórico auditável abaixo.</span></p>
    <div class="panel-actions">
      <button class="act-btn primary" id="post21-ai-toggle">${p.ai.enabled ? 'Desligar IA' : 'Ligar IA'}</button>
      ${Object.entries(p.ai.models).map(([model, def]) => `<button class="act-btn" data-post21-ai-model="${model}" ${st.index >= def.stageMin ? '' : 'disabled'}>${escHtml(def.name)}${p.ai.model === model ? ' ✓' : ''}</button>`).join('')}
    </div>
    <p class="stat-rows">Domínios: ${Object.entries(p.ai.domains).map(([id, label]) => `<button class="act-btn" data-post21-ai-domain="${id}">${escHtml(label)} ${p.ai.domains[id] ? '✓' : '✗'}</button>`).join(' ')}</p>`;
  if (p.recommendations.length) {
    html += `<div class="section-title">🧠 Recomendações explicadas</div>`
      + p.recommendations.map((rec) => worldCard(
        `${escHtml(p.ai.domains[rec.domain])} — ${escHtml(rec.title)}`,
        `Causa: ${escHtml(rec.cause)}<br>Esperado: ${escHtml(rec.expected)}<br>Custo 🪙 ${fmt(rec.cost)}`,
        `<button class="act-btn primary" data-post21-rec-accept="${enc(rec.id)}">Aceitar e executar</button>`
        + `<button class="act-btn" data-post21-rec-dismiss="${enc(rec.id)}">Dispensar</button>`)).join('');
  }
  if (p.ai.history.length) {
    html += `<div class="section-title">🧾 Histórico da IA (auditoria)</div>`
      + [...p.ai.history].reverse().slice(0, 10)
        .map((h) => `<p class="stat-rows">Dia ${fmt(h.day)} — ${escHtml(h.text)}${h.cost ? ` (🪙 ${fmt(h.cost)})` : ''}</p>`).join('');
  }
  html += `<div class="section-title">🏛️ Governos regionais e delegação</div>`;
  const assigned = new Set(p.regions.flatMap((r) => r.nodeIds));
  const unassigned = p.nodes.filter((n) => n.kind !== 'origem'
    && !assigned.has(n.id));
  html += `<div class="panel-actions"><button class="act-btn primary" id="post21-region-create" ${st.index >= 2 && unassigned.length ? '' : 'disabled'}>Criar governo regional (nós livres: ${unassigned.length}) · 🪙 200.000</button></div>
    <p class="online-note">Cria uma região com os nós fora da origem ainda sem governo; depois ajuste política, orçamento, especialidade e delegação com teto/auditoria. Descentralização sem sobreposição.</p>`;
  for (const region of p.regions) {
    html += worldCard(`🏛️ ${escHtml(region.name)}`,
      `Nós: ${region.nodes.map(escHtml).join(', ')} · 👥 ${fmt(region.population)}<br>`
      + `Orçamento independente ${region.budgetShare}% · política ${escHtml(region.policyName)}`
      + ` · gestor: ${escHtml(region.specialtyName)}<br>`
      + `Satisfação ${region.satisfaction} · educação ${region.education}`
      + ` · autossuficiência ${region.selfSufficiency}% · dependência ${region.originDependence}%`
      + ` · tensão ${region.culturalTension} · latência ${region.avgLatency}<br>`
      + `Delegação: ${region.delegateEnabled ? `ligada, teto mensal 🪙 ${fmt(region.delegateLimit)} (gasto 🪙 ${fmt(region.delegateSpentWindow.spent)})` : 'desligada'}`,
      Object.entries(p.regionPolicies).map(([policy, def]) =>
        `<button class="act-btn" data-post21-region-policy="${enc(region.id)}|${policy}">${escHtml(def.name)}${region.policy === policy ? ' ✓' : ''}</button>`).join('')
      + `<button class="act-btn" data-post21-region-delegate="${enc(region.id)}">${region.delegateEnabled ? 'Desligar delegação' : 'Ligar delegação (teto 🪙 50.000/mês)'}</button>`)
      + [...region.audit].reverse().slice(0, 4)
        .map((a) => `<p class="stat-rows">🧾 Dia ${fmt(a.day)} — ${escHtml(a.text)}${a.cost ? ` (🪙 ${fmt(a.cost)})` : ''}</p>`).join('');
  }
  html += `<div class="section-title">📈 Economia avançada e investimentos</div>
    <p class="stat-rows">Produtividade <b>${p.economy.productivity}/100</b>
    · eficiência <b>${p.economy.efficiency}/100</b>
    · participação automatizada ${p.economy.automatedSharePct}%
    · produção em habitats ${fmt(p.economy.habitatProduction)}/dia<br>
    Recursos raros em estoque ${fmt(p.economy.rareResources)}
    · serviços científicos nível ${p.economy.scientificServices}
    · energia ${fmt(p.economy.energyProduction)}/dia (saldo ${fmt(p.economy.energyBalance)})
    · comércio de alta tecnologia acumulado 🪙 ${fmt(p.economy.highTechTrade)}<br>
    <span class="online-note">${escHtml(p.economy.note)}</span></p>
    <div class="panel-actions">${Object.entries(p.investmentKinds)
      .map(([kind, def]) => `<button class="act-btn" data-post21-invest="${kind}" ${st.index >= def.stageMin ? '' : 'disabled'}>${escHtml(def.name)} · 🪙 ${fmt(def.minCoins)} · ${def.days}d · +${def.returnPct}%</button>`).join('')}</div>`;
  if (p.investments.length) {
    html += [...p.investments].reverse().slice(0, 8).map((inv) => worldCard(
      escHtml(inv.name),
      `Principal 🪙 ${fmt(inv.principal)} · início dia ${fmt(inv.startedDay)}`
      + ` · maturidade dia ${fmt(inv.maturesDay)} · estado ${escHtml(inv.status)}`
      + `${inv.payout ? ` · pago 🪙 ${fmt(inv.payout)}` : ''}`,
      inv.status === 'active'
        ? `<button class="act-btn" data-post21-invest-cancel="${enc(inv.id)}">Cancelar (reembolso 90%)</button>` : '')).join('');
  }
  html += `<div class="section-title">⚠️ Desafios avançados (causas e respostas)</div>`;
  for (const challenge of p.challenges) {
    html += worldCard(`${escHtml(challenge.name)} — ${challenge.value}/100 (${escHtml(challenge.level)})`,
      `${escHtml(challenge.desc)}<br>Causa: ${escHtml(challenge.cause)}`
      + `${challenge.activeResponse ? `<br>Resposta ativa: −${challenge.activeResponse.reduction} até o dia ${fmt(challenge.activeResponse.untilDay)}. Trade-off: ${escHtml(challenge.activeResponse.tradeoff)}` : ''}`,
      challenge.responses.map((r) =>
        `<button class="act-btn" data-post21-challenge="${challenge.id}|${r.id}" ${st.index >= 1 && !challenge.activeResponse ? '' : 'disabled'}>${escHtml(r.name)} · 🪙 ${fmt(r.coins)} · −${r.reduction}/${r.days}d</button>`).join(''))
      + needBar(challenge.name, challenge.value);
  }
  html += `<div class="section-title">🏳️ Civilizações simuladas nos mesmos estágios</div>
    <p class="online-note">Simuladas e rotuladas, mesma fórmula/tetos, sem vantagem injusta. ~Zero jogadores reais hoje; cooperação/ranking reais ficam na aba Online → Pós-planetária (opt-in).</p>`
    + p.npcStages.map((npc) => worldCard(
      `${escHtml(npc.name)} (simulada)`,
      `${escHtml(npc.stage)} · ${npc.score} pts · colônias ${npc.colonies}`
      + `${npc.personality ? ` · personalidade ${escHtml(npc.personality)}` : ''}`,
      '') + needBar('Nota pós-planetária', npc.score)).join('');
  if (p.series.length) {
    html += `<div class="section-title">📈 Série mensal</div>`
      + p.series.slice(0, 8).map((s) => `<p class="stat-rows">Dia ${fmt(s.day)} — nota ${s.score} · estágio ${s.stage} · produtividade ${s.productivity} · eficiência ${s.efficiency} · dependência ${s.dependence}% · tensão ${s.tension}</p>`).join('');
  }
  if (p.history.length) {
    html += `<div class="section-title">📜 Histórico pós-planetário</div>`
      + p.history.slice(0, 15).map((h) => `<p class="stat-rows">Dia ${fmt(h.day)} — <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.body)}</span></p>`).join('');
  }
  body.innerHTML = html;
  const dec = (v) => decodeURIComponent(v);
  body.querySelectorAll('[data-post21-inst]').forEach((btn) => {
    btn.onclick = () => {
      const [nodeId, kind] = btn.dataset.post21Inst.split('|');
      worldAct(buildPostInstitution(state, kind, dec(nodeId), Date.now()),
        'Instituição interestelar construída/ampliada.');
    };
  });
  body.querySelectorAll('[data-post21-culture]').forEach((btn) => {
    btn.onclick = () => {
      const [nodeId, action] = btn.dataset.post21Culture.split('|');
      worldAct(cultureActionPost(state, action, dec(nodeId), Date.now()),
        'Ação cultural interestelar realizada.');
    };
  });
  const aiToggle = $('post21-ai-toggle');
  if (aiToggle) aiToggle.onclick = () => worldAct(
    setPostPlanetaryAi(state, { enabled: !p.ai.enabled }, Date.now()),
    p.ai.enabled ? 'IA civilizacional desligada.' : 'IA civilizacional ligada.');
  body.querySelectorAll('[data-post21-ai-model]').forEach((btn) => {
    btn.onclick = () => worldAct(setPostPlanetaryAi(state,
      { model: btn.dataset.post21AiModel }, Date.now()),
    'Modelo de IA atualizado.');
  });
  body.querySelectorAll('[data-post21-ai-domain]').forEach((btn) => {
    btn.onclick = () => {
      const domain = btn.dataset.post21AiDomain;
      worldAct(setPostPlanetaryAi(state,
        { domains: { [domain]: !p.ai.domains[domain] } }, Date.now()),
      'Domínio da IA atualizado.');
    };
  });
  body.querySelectorAll('[data-post21-rec-accept]').forEach((btn) => {
    btn.onclick = () => worldAct(acceptPostRecommendation(state,
      dec(btn.dataset.post21RecAccept), Date.now()),
    'Recomendação executada com sua aprovação.');
  });
  body.querySelectorAll('[data-post21-rec-dismiss]').forEach((btn) => {
    btn.onclick = () => worldAct(dismissPostRecommendation(state,
      dec(btn.dataset.post21RecDismiss), Date.now()),
    'Recomendação dispensada.');
  });
  const regionCreate = $('post21-region-create');
  if (regionCreate) regionCreate.onclick = () => worldAct(
    createPostRegion(state, { nodeIds: unassigned.map((n) => n.id) },
      Date.now()), 'Governo regional criado.');
  body.querySelectorAll('[data-post21-region-policy]').forEach((btn) => {
    btn.onclick = () => {
      const [regionId, policy] = btn.dataset.post21RegionPolicy.split('|');
      worldAct(updatePostRegion(state, dec(regionId), { policy },
        Date.now()), 'Política regional atualizada.');
    };
  });
  body.querySelectorAll('[data-post21-region-delegate]').forEach((btn) => {
    btn.onclick = () => {
      const region = p.regions.find(
        (r) => r.id === dec(btn.dataset.post21RegionDelegate));
      worldAct(updatePostRegion(state, region.id,
        { delegateEnabled: !region.delegateEnabled,
          delegateLimit: 50000 }, Date.now()),
      'Delegação regional atualizada.');
    };
  });
  body.querySelectorAll('[data-post21-invest]').forEach((btn) => {
    btn.onclick = () => {
      const def = p.investmentKinds[btn.dataset.post21Invest];
      worldAct(investPost(state, btn.dataset.post21Invest,
        def.minCoins, 'origem', Date.now()),
      'Investimento interestelar iniciado.');
    };
  });
  body.querySelectorAll('[data-post21-invest-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(cancelPostInvestment(state,
      dec(btn.dataset.post21InvestCancel), Date.now()),
    'Investimento cancelado com reembolso de 90%.');
  });
  body.querySelectorAll('[data-post21-challenge]').forEach((btn) => {
    btn.onclick = () => {
      const [challengeId, responseId] = btn.dataset.post21Challenge.split('|');
      worldAct(respondPostChallenge(state, challengeId, responseId,
        Date.now()), 'Resposta ao desafio aplicada (trade-off declarado).');
    };
  });
}


function reg25MapSvg(p) {
  const stars = Array.from({ length: 70 }, (_, i) => {
    const x = ((i * 41) % 100); const y = ((i * 59) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.12}" fill="#fff3bf" opacity="0.8"/>`;
  }).join('');
  const pos = (r, i) => {
    if (r.id === 'origem') return { x: 50, y: 50 };
    const angle = (i / Math.max(1, p.regions.length - 1)) * Math.PI * 2
      - Math.PI / 2;
    const radius = 16 + Math.min(30, r.def.distance * 0.55);
    return { x: 50 + Math.cos(angle) * radius * 1.25,
      y: 50 + Math.sin(angle) * radius };
  };
  const lines = p.contracts.filter((c) => c.status === 'active')
    .map((c) => {
      const a = pos(p.regions.find((r) => r.id === c.from),
        p.regions.findIndex((r) => r.id === c.from));
      const b = pos(p.regions.find((r) => r.id === c.to),
        p.regions.findIndex((r) => r.id === c.to));
      return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#69db7c" stroke-width="0.8" stroke-dasharray="2 1.4"/>`;
    }).join('');
  const bodies = p.regions.map((r, i) => {
    const q = pos(r, i);
    const color = r.administered ? '#ffd43b'
      : r.presence.present ? '#74c0fc' : '#868e96';
    return `<g><circle cx="${q.x}" cy="${q.y}" r="${r.id === 'origem' ? 6 : 4.6}" fill="#1b2a4a" stroke="${color}" stroke-width="1.1"/>`
      + `<text x="${q.x}" y="${q.y + 1.8}" font-size="4.2" text-anchor="middle">${r.def.name.split(' ')[0]}</text>`
      + `<text x="${q.x}" y="${q.y + 9}" font-size="2.3" text-anchor="middle" fill="#ffe8cc">${escHtml(r.def.name.slice(2, 24))}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" style="width:100%;height:auto;background:radial-gradient(circle at 50% 50%,#17365d,#070b1f 70%);border-radius:14px" role="img" aria-label="Mapa das regiões cósmicas administradas">`
    + `${stars}${lines}${bodies}</svg>`
    + `<p class="online-note">Dourado = região administrada; azul = presença sem administração; `
    + `cinza = sem presença; verde tracejado = contrato comercial ativo. Regiões fictícias do jogo.</p>`;
}
function renderReg25(body, now) {
  const p = reg25Panel(state, now);
  const rep = p.report;
  const enc = (v) => encodeURIComponent(v);
  let html = `<p class="stat-rows">🕸️ <b>Regiões & redes cósmicas</b>
    · dia ${fmt(rep.day)} · regiões administradas <b>${rep.administered}</b>
    · estruturas agrupadas <b>${rep.structures}</b> · redes concluídas <b>${rep.networks}</b><br>
    🔋 Reserva estratégica total <b>${fmt(rep.totalReserve)}</b>
    · crises de energia <b>${rep.crises}</b>
    · risco financeiro <b>${rep.risk.level} (${rep.risk.score}/100)</b>
    · prestígio regional <b>${fmt(rep.prestige)}</b></p>
    <p class="online-note">${escHtml(p.honesty)}</p>
    ${reg25MapSvg(p)}`;
  if (!p.gate.ok) {
    html += `<p class="stat-rows">🔒 ${escHtml(p.gate.error)}</p>`;
  }
  html += `<div class="section-title">🌌 Regiões cósmicas (estrutura → rede → região)</div>`;
  html += p.regions.map((r) => {
    const e = r.energy;
    const focusOpts = Object.entries(p.foci).map(([id, f]) =>
      `<option value="${id}" ${r.config && r.config.focus === id ? 'selected' : ''}>${f.name}</option>`).join('');
    const actions = r.administered
      ? `<select class="online-input" data-reg25-focus="${r.id}">${focusOpts}</select>
         <button class="act-btn" data-reg25-reserve="${r.id}">Reserva alvo: ${fmt(e.reserveTarget)} (alternar)</button>
         <button class="act-btn" data-reg25-trade-toggle="${r.id}">Comércio: ${r.config.trade ? 'ligado' : 'desligado'}</button>
         <button class="act-btn" data-reg25-deposit="${r.id}">Depositar 20 ${escHtml(r.def.resource)}</button>
         <button class="act-btn" data-reg25-withdraw="${r.id}">Retirar 20 ${escHtml(r.def.resource)}</button>`
      : `<button class="act-btn primary" data-reg25-administer="${r.id}" ${r.presence.present && p.gate.ok ? '' : 'disabled'}>Administrar região</button>`;
    return worldCard(`${r.def.name} ${r.administered ? '· administrada' : ''}`,
      `${escHtml(r.def.kind)} · ${escHtml(r.def.traits)}<br>`
      + (r.presence.present
        ? `Presença: ${escHtml(r.presence.reasons.join(', '))}.<br>`
        : 'Sem presença: explore/cartografe na aba Expansão cósmica.<br>')
      + `🏗️ ${r.structureCount} estruturas (${r.habitats} habitats) · 👥 ${fmt(r.population)} · empregos ${fmt(r.jobs)}<br>`
      + `⚡ produção ${fmt(e.production)} · consumo ${fmt(e.consumption)} · perdas ${fmt(e.losses)} (${Math.round(e.lossRate * 100)}%) · saldo <b>${fmt(e.surplus)}</b><br>`
      + `🔋 reserva <b>${fmt(e.reserve)}/${fmt(e.reserveTarget)}</b> · gargalo: <b>${escHtml(e.bottleneck)}</b>`
      + `${e.crisisFactor < 1 ? ` · crise: operações a ${Math.round(e.crisisFactor * 100)}%` : ''}<br>`
      + `🌿 impacto ambiental ${r.envImpact} · índice ${r.envIndex == null ? '—' : Math.round(r.envIndex)}`
      + ` · receita/dia 🪙 ${fmt(r.revenueDay)} · manutenção/dia 🪙 ${fmt(r.upkeepDay)} · líquido 🪙 ${fmt(r.netDay)}<br>`
      + `📦 estoque regional: ${Object.entries(r.stock).filter(([, v]) => v > 0).map(([k, v]) => `${k} ${fmt(v)}`).join(' · ') || 'vazio'}`
      + ` · saldo comercial 🪙 ${fmt(r.tradeBalance)}`,
      actions);
  }).join('');
  html += `<div class="section-title">🏗️ Estruturas existentes: atribuição, upgrades e impacto</div>`
    + `<p class="online-note">Nenhuma estrutura nova: são as megaconstruções F14/F22 agrupadas por região. `
    + `Upgrade: produção/receita/ciência +12% por nível, manutenção/energia +8%, impacto −10%.</p>`;
  html += p.structures.length ? p.structures.map((s) => {
    const regionOpts = p.regions.filter((r) => r.administered)
      .map((r) => `<option value="${r.id}" ${s.regionId === r.id ? 'selected' : ''}>${r.def.name}</option>`).join('');
    return worldCard(`${s.name} <span class="online-note">(${s.source} · nível ${s.level})</span>`,
      `Região: <b>${escHtml((p.regions.find((r) => r.id === s.regionId) || {}).def?.name || s.regionId)}</b>`
      + ` · ⚡ +${fmt(s.energyProd)}/−${fmt(s.energyUse)} · receita/dia 🪙 ${fmt(s.revenueDay)}`
      + ` · manutenção/dia 🪙 ${fmt(s.upkeepDay)} · equipe ${fmt(s.staff)} · 🌿 impacto ${s.envImpact}`
      + `${s.habitat ? ` · habitat${s.pop ? ` · 👥 ${fmt(s.pop)}` : ''}` : ''}`,
      `${regionOpts ? `<select class="online-input" data-reg25-assign="${enc(s.key)}">${regionOpts}</select>` : ''}
       <button class="act-btn" data-reg25-upgrade="${enc(s.key)}" ${s.upgradeCost ? '' : 'disabled'}>${s.upgradeCost ? `Upgrade 🪙 ${fmt(s.upgradeCost)}` : 'Upgrade máximo'}</button>`);
  }).join('') : '<p class="stat-rows">Nenhuma megaconstrução construída ainda (abas Cósmico/Megaconstruções).</p>';
  html += `<div class="section-title">🏝️ Redes de habitats interligados</div>`;
  html += p.regions.filter((r) => r.administered).map((r) => {
    const free = p.structures.filter((s) => s.habitat
      && s.regionId === r.id
      && !p.habitatNetworks.some((n) => n.members.includes(s.key)));
    return worldCard(`Interligar habitats — ${r.def.name}`,
      free.length >= 2
        ? `${free.length} habitats livres nesta região: ${free.map((s) => escHtml(s.name)).join(', ')}.`
        : `Precisa de 2+ habitats livres atribuídos à região (tem ${free.length}).`,
      `<button class="act-btn primary" data-reg25-habnet="${r.id}" ${free.length >= 2 ? '' : 'disabled'}>Criar rede com os habitats livres</button>`);
  }).join('')
    + p.habitatNetworks.map((n) => worldCard(
      `🏝️ Rede de habitats nível ${n.level} — ${escHtml((p.regions.find((r) => r.id === n.regionId) || {}).def?.name || n.regionId)}`,
      `${n.members.length} habitats interligados: satisfação/abastecimento compartilhados, impacto ambiental menor.`,
      `<button class="act-btn" data-reg25-habnet-upgrade="${enc(n.id)}" ${n.level >= 3 ? 'disabled' : ''}>Melhorar rede</button>`)).join('');
  html += `<div class="section-title">🧭 Projetos de rede (infraestrutura entre estruturas)</div>`
    + `<p class="online-note">${escHtml(p.cancelRule)}</p>`;
  html += p.networkProjects.map((def) => {
    const regionOpts = p.regions.filter((r) => r.administered)
      .map((r) => `<option value="${r.id}">${r.def.name}</option>`).join('');
    return worldCard(def.name,
      `${escHtml(def.benefit)}<br>🪙 ${fmt(def.coins)} em ${def.stages} etapas de ${def.stageDays} dias`
      + ` · manutenção/dia 🪙 ${fmt(def.upkeepDay)} · mão de obra ${fmt(def.labor)}`
      + ` · risco: ${escHtml(def.risk)}`,
      `${regionOpts ? `<select class="online-input" id="reg25-region-${def.id}">${regionOpts}</select>
        <button class="act-btn primary" data-reg25-plan="${def.id}">Planejar na região</button>` : '<span class="online-note">Administre uma região primeiro.</span>'}`);
  }).join('');
  html += p.projects.map((pr) => worldCard(
    `${pr.def.name} — ${escHtml((p.regions.find((r) => r.id === pr.regionId) || {}).def?.name || pr.regionId)}`,
    `Etapa ${pr.stage}/${pr.def.stages} · ${pr.status} · progresso ${Math.floor(pr.progressDays)}/${pr.def.stageDays} dias`
    + ` · escrow 🪙 ${fmt(pr.escrow)} · gasto 🪙 ${fmt(pr.spentCoins)} · prioridade ${pr.priority} · responsável ${escHtml(pr.admin)}`,
    `${pr.status !== 'active' && pr.status !== 'suspended' ? `<button class="act-btn primary" data-reg25-fund="${enc(pr.id)}">Financiar etapa ${pr.stage}</button>` : ''}
     <button class="act-btn" data-reg25-contribute="${enc(pr.id)}">Contribuir escrow 🪙 500.000</button>
     ${pr.status === 'active' ? `<button class="act-btn" data-reg25-suspend="${enc(pr.id)}">Suspender</button>` : ''}
     ${pr.status === 'suspended' ? `<button class="act-btn primary" data-reg25-resume="${enc(pr.id)}">Retomar</button>` : ''}
     <button class="act-btn" data-reg25-priority="${enc(pr.id)}">Prioridade (alternar)</button>
     <button class="act-btn" data-reg25-cancel="${enc(pr.id)}">Cancelar (regra acima)</button>`)).join('')
    + p.builtNetworks.map((n) => worldCard(
      `✅ ${n.def.name} — ${escHtml((p.regions.find((r) => r.id === n.regionId) || {}).def?.name || n.regionId)}`,
      `${escHtml(n.def.benefit)} Manutenção/dia 🪙 ${fmt(n.def.upkeepDay)} · líquido acumulado 🪙 ${fmt(n.cumulativeNet)}.`,
      '')).join('');
  html += `<div class="section-title">⚓ Comércio entre regiões (recurso conservado)</div>`;
  const adminRegions = p.regions.filter((r) => r.administered);
  if (adminRegions.length >= 2) {
    const opts = adminRegions.map((r) =>
      `<option value="${r.id}">${r.def.name}</option>`).join('');
    html += worldCard('Novo contrato inter-regional',
      'Move o recurso da região de origem do estoque regional de origem para o de destino; margem por eficiência de alocação menos logística e taxa de 2%.',
      `<select class="online-input" id="reg25-trade-from">${opts}</select>
       <select class="online-input" id="reg25-trade-to">${opts}</select>
       <select class="online-input" id="reg25-trade-resource">${['minerais_raros', 'materiais_avancados', 'construcao_espacial', 'energeticos', 'componentes', 'biologicos', 'cientificos'].map((r) => `<option value="${r}">${r}</option>`).join('')}</select>
       <button class="act-btn primary" data-reg25-trade-create="1">Criar contrato (5/dia)</button>`);
  } else {
    html += '<p class="stat-rows">Administre ao menos 2 regiões para comerciar entre elas.</p>';
  }
  html += p.contracts.map((c) => worldCard(
    `⚓ ${escHtml(c.resource)}: ${escHtml((p.regions.find((r) => r.id === c.from) || {}).def?.name || c.from)} → ${escHtml((p.regions.find((r) => r.id === c.to) || {}).def?.name || c.to)}`,
    `${c.qtyDay}/dia · ${c.status} · movido ${fmt(c.moved)} · margem acumulada 🪙 ${fmt(c.margin)}`,
    `${c.status === 'active' ? `<button class="act-btn" data-reg25-contract-pause="${enc(c.id)}">Pausar</button>` : `<button class="act-btn primary" data-reg25-contract-resume="${enc(c.id)}">Retomar</button>`}
     <button class="act-btn" data-reg25-contract-end="${enc(c.id)}">Encerrar (sem multa)</button>`)).join('');
  html += `<div class="section-title">📋 Painel consolidado de megaprojetos (F14 + F22 + rede)</div>`;
  html += p.consolidated.length ? p.consolidated.map((pr) => worldCard(
    `${pr.name} <span class="online-note">(${pr.source.toUpperCase()} · ${pr.pct}%)</span>`,
    `Etapa ${pr.stage}/${pr.stages} · ${pr.status} · custo futuro 🪙 ${fmt(pr.futureCost)}`
    + ` · previsão ${fmt(pr.etaDays)} dias · retorno esperado/dia 🪙 ${fmt(pr.expectedReturnDay)}`
    + ` · responsável ${escHtml(pr.responsible)} · prioridade ${pr.priority} · problema: ${escHtml(pr.problems)}`,
    `${pr.status === 'active' ? `<button class="act-btn" data-reg25-cons-suspend="${pr.source}|${enc(pr.id)}">Suspender</button>` : ''}
     ${pr.status === 'suspended' ? `<button class="act-btn primary" data-reg25-cons-resume="${pr.source}|${enc(pr.id)}">Retomar</button>` : ''}
     <button class="act-btn" data-reg25-cons-priority="${pr.source}|${enc(pr.id)}|${pr.priority}">Prioridade (alternar)</button>`)).join('')
    : '<p class="stat-rows">Nenhum megaprojeto em andamento.</p>';
  html += `<div class="section-title">🏳️ Civilizações simuladas (mesmos tetos)</div>`
    + p.npc.map((c) => worldCard(`${escHtml(c.name)} (simulada)`,
      `${c.regions} regiões administradas · ${c.networks} redes · reserva estratégica ${fmt(c.reserve)}. ${escHtml(c.note)}`,
      '')).join('');
  html += `<div class="section-title">📜 Histórico regional</div>`
    + (p.history.length ? p.history.map((h) =>
      `<p class="stat-rows">Dia ${fmt(h.day)} — <b>${escHtml(h.title)}</b><br><span class="online-note">${escHtml(h.body)}</span></p>`).join('')
      : '<p class="stat-rows">Sem eventos regionais ainda.</p>');
  body.innerHTML = html;
  const dec = (v) => decodeURIComponent(v);
  body.querySelectorAll('[data-reg25-administer]').forEach((btn) => {
    btn.onclick = () => worldAct(
      administerRegion25(state, btn.dataset.reg25Administer, {}, Date.now()),
      'Região administrada. 🕸️');
  });
  body.querySelectorAll('[data-reg25-focus]').forEach((sel) => {
    sel.onchange = () => worldAct(configureRegion25(state,
      sel.dataset.reg25Focus, { focus: sel.value }, Date.now()),
    'Foco regional atualizado.');
  });
  body.querySelectorAll('[data-reg25-reserve]').forEach((btn) => {
    btn.onclick = () => {
      const r = p.regions.find((x) => x.id === btn.dataset.reg25Reserve);
      const next = r.energy.reserveTarget >= 20000 ? 2000
        : r.energy.reserveTarget >= 10000 ? 20000
          : r.energy.reserveTarget >= 5000 ? 10000 : 5000;
      worldAct(configureRegion25(state, r.id,
        { reserveTarget: next }, Date.now()), 'Reserva alvo atualizada. 🔋');
    };
  });
  body.querySelectorAll('[data-reg25-trade-toggle]').forEach((btn) => {
    btn.onclick = () => {
      const r = p.regions.find((x) => x.id === btn.dataset.reg25TradeToggle);
      worldAct(configureRegion25(state, r.id,
        { trade: !r.config.trade }, Date.now()), 'Comércio regional atualizado.');
    };
  });
  body.querySelectorAll('[data-reg25-deposit]').forEach((btn) => {
    btn.onclick = () => {
      const r = p.regions.find((x) => x.id === btn.dataset.reg25Deposit);
      worldAct(moveRegionalStock25(state, r.id, r.def.resource, 20,
        'deposit', Date.now()), 'Estoque regional abastecido. 📦');
    };
  });
  body.querySelectorAll('[data-reg25-withdraw]').forEach((btn) => {
    btn.onclick = () => {
      const r = p.regions.find((x) => x.id === btn.dataset.reg25Withdraw);
      worldAct(moveRegionalStock25(state, r.id, r.def.resource, 20,
        'withdraw', Date.now()), 'Estoque devolvido ao global. 📦');
    };
  });
  body.querySelectorAll('[data-reg25-assign]').forEach((sel) => {
    sel.onchange = () => worldAct(assignStructure25(state,
      dec(sel.dataset.reg25Assign), sel.value, Date.now()),
    'Estrutura atribuída à região.');
  });
  body.querySelectorAll('[data-reg25-upgrade]').forEach((btn) => {
    btn.onclick = () => worldAct(upgradeStructure25(state,
      dec(btn.dataset.reg25Upgrade), Date.now()), 'Upgrade aplicado. ⬆️');
  });
  body.querySelectorAll('[data-reg25-habnet]').forEach((btn) => {
    btn.onclick = () => {
      const regionId = btn.dataset.reg25Habnet;
      const members = p.structures.filter((s) => s.habitat
        && s.regionId === regionId
        && !p.habitatNetworks.some((n) => n.members.includes(s.key)))
        .map((s) => s.key);
      worldAct(createHabitatNetwork25(state, regionId, members,
        Date.now()), 'Rede de habitats criada. 🏝️');
    };
  });
  body.querySelectorAll('[data-reg25-habnet-upgrade]').forEach((btn) => {
    btn.onclick = () => worldAct(upgradeHabitatNetwork25(state,
      dec(btn.dataset.reg25HabnetUpgrade), Date.now()), 'Rede melhorada.');
  });
  body.querySelectorAll('[data-reg25-plan]').forEach((btn) => {
    btn.onclick = () => {
      const sel = document.getElementById(
        `reg25-region-${btn.dataset.reg25Plan}`);
      const result = planNetworkProject25(state, btn.dataset.reg25Plan,
        sel ? sel.value : 'origem', {}, Date.now());
      if (!result.ok && result.risk && result.risk.requiresConfirm
        && confirm(`${result.error}\n\nPlanejar mesmo assim?`)) {
        worldAct(planNetworkProject25(state, btn.dataset.reg25Plan,
          sel ? sel.value : 'origem', { confirmRisk: true }, Date.now()),
        'Projeto de rede planejado (risco confirmado). 🧭');
        return;
      }
      worldAct(result, 'Projeto de rede planejado. 🧭');
    };
  });
  body.querySelectorAll('[data-reg25-fund]').forEach((btn) => {
    btn.onclick = () => worldAct(fundNetworkStage25(state,
      dec(btn.dataset.reg25Fund), Date.now()), 'Etapa financiada e em obra. 🚧');
  });
  body.querySelectorAll('[data-reg25-contribute]').forEach((btn) => {
    btn.onclick = () => worldAct(contributeNetwork25(state,
      dec(btn.dataset.reg25Contribute), 500000, Date.now()),
    'Escrow contribuído.');
  });
  body.querySelectorAll('[data-reg25-suspend]').forEach((btn) => {
    btn.onclick = () => worldAct(setNetworkProjectStatus25(state,
      dec(btn.dataset.reg25Suspend), 'suspend', Date.now()),
    'Projeto suspenso (regra declarada).');
  });
  body.querySelectorAll('[data-reg25-resume]').forEach((btn) => {
    btn.onclick = () => worldAct(setNetworkProjectStatus25(state,
      dec(btn.dataset.reg25Resume), 'resume', Date.now()),
    'Projeto retomado. ▶️');
  });
  body.querySelectorAll('[data-reg25-cancel]').forEach((btn) => {
    btn.onclick = () => worldAct(setNetworkProjectStatus25(state,
      dec(btn.dataset.reg25Cancel), 'cancel', Date.now()),
    'Projeto cancelado com reembolso da regra.');
  });
  body.querySelectorAll('[data-reg25-priority]').forEach((btn) => {
    btn.onclick = () => {
      const pr = p.projects.find((x) => x.id === dec(btn.dataset.reg25Priority));
      worldAct(prioritizeProject25(state, 'rede25', pr.id,
        pr.priority >= 9 ? 1 : pr.priority + 2, Date.now()),
      'Prioridade atualizada.');
    };
  });
  const tradeCreate = body.querySelector('[data-reg25-trade-create]');
  if (tradeCreate) {
    tradeCreate.onclick = () => worldAct(createTradeContract25(state, {
      from: document.getElementById('reg25-trade-from').value,
      to: document.getElementById('reg25-trade-to').value,
      resource: document.getElementById('reg25-trade-resource').value,
      qtyDay: 5,
    }, Date.now()), 'Contrato inter-regional criado. ⚓');
  }
  body.querySelectorAll('[data-reg25-contract-pause]').forEach((btn) => {
    btn.onclick = () => worldAct(setTradeContract25(state,
      dec(btn.dataset.reg25ContractPause), 'pause', Date.now()),
    'Contrato pausado.');
  });
  body.querySelectorAll('[data-reg25-contract-resume]').forEach((btn) => {
    btn.onclick = () => worldAct(setTradeContract25(state,
      dec(btn.dataset.reg25ContractResume), 'resume', Date.now()),
    'Contrato retomado.');
  });
  body.querySelectorAll('[data-reg25-contract-end]').forEach((btn) => {
    btn.onclick = () => worldAct(setTradeContract25(state,
      dec(btn.dataset.reg25ContractEnd), 'end', Date.now()),
    'Contrato encerrado sem multa.');
  });
  body.querySelectorAll('[data-reg25-cons-suspend]').forEach((btn) => {
    btn.onclick = () => {
      const [source, id] = btn.dataset.reg25ConsSuspend.split('|');
      worldAct(actConsolidatedProject25(state, source, dec(id),
        'suspend', Date.now()), 'Projeto suspenso.');
    };
  });
  body.querySelectorAll('[data-reg25-cons-resume]').forEach((btn) => {
    btn.onclick = () => {
      const [source, id] = btn.dataset.reg25ConsResume.split('|');
      worldAct(actConsolidatedProject25(state, source, dec(id),
        'resume', Date.now()), 'Projeto retomado.');
    };
  });
  body.querySelectorAll('[data-reg25-cons-priority]').forEach((btn) => {
    btn.onclick = () => {
      const [source, id, priority] = btn.dataset.reg25ConsPriority
        .split('|');
      worldAct(prioritizeProject25(state, source, dec(id),
        Number(priority) >= 9 ? 1 : Number(priority) + 2, Date.now()),
      'Prioridade atualizada.');
    };
  });
}

function deep26MapSvg(p) {
  const stars = Array.from({ length: 80 }, (_, i) => {
    const x = ((i * 37) % 100); const y = ((i * 53) % 100);
    return `<circle cx="${x}" cy="${y}" r="${0.2 + (i % 3) * 0.14}" fill="#fff3bf" opacity="0.85"/>`;
  }).join('');
  const bodies = p.compare.regions.map((r, i) => {
    const angle = (i / Math.max(1, p.compare.regions.length)) * Math.PI * 2 - Math.PI / 2;
    const radius = r.id === 'origem' ? 0 : 30;
    const x = 50 + Math.cos(angle) * radius * 1.3;
    const y = 50 + Math.sin(angle) * radius;
    const color = r.star.adaptationNeed > 55 ? '#ff8787'
      : r.habitability >= 65 ? '#69db7c' : '#ffd43b';
    return `<g><circle cx="${x}" cy="${y}" r="${3 + r.star.luminosity}" fill="#1b2a4a" stroke="${color}" stroke-width="1.1"/>`
      + `<text x="${x}" y="${y + 1.8}" font-size="4" text-anchor="middle">⭐</text>`
      + `<text x="${x}" y="${y + 10}" font-size="2.3" text-anchor="middle" fill="#ffe8cc">${escHtml(r.name.slice(2, 22))}</text></g>`;
  }).join('');
  return `<svg viewBox="0 0 100 100" style="width:100%;height:auto;background:radial-gradient(circle at 50% 50%,#241547,#070b1f 72%);border-radius:14px" role="img" aria-label="Mapa temporal das regiões e estrelas">${stars}${bodies}</svg>`
    + '<p class="online-note">Verde = habitável; amarelo = atenção; vermelho = adaptação estelar recomendada. Modelos abstratos fictícios.</p>';
}
function renderDeep26(body, now) {
  const p = deep26Panel(state, now);
  const rep = p.report;
  const speedOpts = Object.entries(p.speeds).map(([id, d]) =>
    `<option value="${id}" ${rep.speed === id ? 'selected' : ''}>${d.name} — ${d.desc}</option>`).join('');
  let html = `<p class="stat-rows">🌠 <b>Tempo universal</b> · ano universal <b>${fmt(rep.year)}</b>`
    + ` · ${rep.era.name} (${rep.era.index + 1}/7) · prestígio temporal <b>${fmt(rep.prestige)}</b><br>`
    + `Efeitos da era: pesquisa ×${rep.era.effects.research} · comércio ×${rep.era.effects.trade}`
    + ` · energia ×${rep.era.effects.energy} · regeneração ×${rep.era.effects.regen}`
    + ` · manutenção ×${rep.era.effects.maintenance}</p>`
    + `<p class="online-note">${escHtml(p.honesty)}</p>${deep26MapSvg(p)}`
    + '<div class="section-title">⏳ Velocidade temporal (local, sem vantagem multiplayer)</div>'
    + `<select class="online-input" id="deep26-speed">${speedOpts}</select>`
    + '<div class="panel-actions">'
    + '<button class="act-btn" data-deep26-sim="10">Resumir 10 anos</button>'
    + '<button class="act-btn" data-deep26-sim="50">Resumir 50 anos</button>'
    + '<button class="act-btn primary" data-deep26-sim="100">Resumir 100 anos</button></div>'
    + '<p class="online-note">Períodos longos usam processamento resumido com teto (máx. 240 anos por chamada) e afetam só a camada temporal.</p>';
  html += '<div class="section-title">🌅 Eras universais (pelo estado do universo)</div>';
  html += p.eras.map((era, i) => worldCard(
    `${i <= rep.era.index ? '✅' : '⏳'} ${era.name}`,
    `${escHtml(era.desc)}<br><span class="online-note">Pesquisa ×${era.effects.research} · comércio ×${era.effects.trade} · energia ×${era.effects.energy} · regeneração ×${era.effects.regen}</span>`)).join('');
  if (rep.nextEra) {
    html += `<p class="stat-rows">Próxima: <b>${rep.nextEra.name}</b></p>`
      + rep.conditions.map((c) => needBar(
        `${c.ok ? '✅' : '⏳'} ${c.label} (${fmt(c.current)}/${fmt(c.target)})`,
        Math.min(100, c.current / Math.max(1, c.target) * 100))).join('');
  }
  html += '<div class="section-title">⭐ Estrelas, regiões e galáxias</div>';
  html += p.galaxies.map((g) => `<p class="stat-rows">${g.name} — <span class="online-note">${escHtml(g.desc)}</span></p>`).join('');
  html += p.compare.regions.map((r) => worldCard(
    `${escHtml(r.name)} · ${escHtml(r.star.type)}`,
    `Luminosidade <b>${r.star.luminosity}</b> (base ${r.star.baseLuminosity}) · fase <b>${r.star.phase}</b>`
    + ` · habitabilidade <b>${Math.round(r.habitability)}/100</b> · energia disponível <b>${Math.round(r.star.energyAvailable)}/100</b>`
    + ` · necessidade de adaptação <b>${Math.round(r.star.adaptationNeed)}/100</b> (adaptação ${Math.round(r.star.adaptation)}/100)<br>`
    + `Riqueza ${Math.round(r.resourceRichness)} · dificuldade ${Math.round(r.difficulty)} · concentração ${Math.round(r.concentration)}`
    + ` · avanço ${Math.round(r.advancement)} · declínio ${Math.round(r.decline)} · isolamento ${Math.round(r.isolation)}`
    + ` · extremos ${Math.round(r.extremes)} · ambiente ${Math.round(r.environment)}`,
    `<button class="act-btn" data-deep26-adapt="${r.id}">Adaptar infraestrutura à estrela</button>`)).join('');
  html += '<div class="section-title">💎 Recursos em escalas extensas (conservação)</div>';
  html += rep.resources.map((r) => worldCard(r.name,
    `Reserva <b>${r.reservePct}%</b> · extraído ${fmt(r.extracted)} · regenerado ${fmt(r.regenerated)}`
    + ` · descoberto ${fmt(r.discovered)} · substituição tecnológica ${Math.round(r.substituted)}%<br>`
    + `Índice de valor <b>${Math.round(r.valueIndex)}</b> · dependência <b>${Math.round(r.dependence)}/100</b>`
    + ` · conservação (deve ser 0): <b>${fmt(r.conservation)}</b>`)).join('');
  html += '<div class="section-title">👑 Civilizações no tempo (simuladas rotuladas)</div>';
  html += p.compare.civs.map((c) => worldCard(
    `${escHtml(c.name)}${c.simulated ? ' (simulada)' : ''}${c.emergent ? ' 🌱 emergente' : ''}`,
    `Vitalidade <b>${Math.round(c.vitality)}/100</b> · fase <b>${c.phase}</b> · organização: ${escHtml(c.organization)}`
    + ` · adaptações ${fmt(c.adaptations)}`
    + (c.decisions.length ? `<br><span class="online-note">Última decisão: ${escHtml(c.decisions[c.decisions.length - 1].title)} (${escHtml(c.decisions[c.decisions.length - 1].cause)})</span>` : ''))).join('');
  html += '<div class="section-title">📜 Linha do tempo universal (só eventos reais)</div>';
  html += p.timeline.length ? p.timeline.map((e) => worldCard(
    `${escHtml(e.title)}`,
    `<span class="online-note">Ano universal ${fmt(e.year)} · ${escHtml(e.category)} · fonte ${escHtml(e.source)}</span><br>${escHtml(e.detail)}`)).join('')
    : '<p class="stat-rows">Nenhum acontecimento universal registrado ainda.</p>';
  body.innerHTML = html;
  const speed = $('deep26-speed');
  if (speed) speed.onchange = () => worldAct(
    setDeepSpeed26(state, speed.value, Date.now()),
    'Velocidade temporal local atualizada.');
  body.querySelectorAll('[data-deep26-sim]').forEach((btn) => {
    btn.onclick = () => worldAct(
      simulateDeepPeriod26(state, Number(btn.dataset.deep26Sim), Date.now()),
      'Período universal resumido simulado. 🌠');
  });
  body.querySelectorAll('[data-deep26-adapt]').forEach((btn) => {
    btn.onclick = () => worldAct(
      adaptStarRegion26(state, btn.dataset.deep26Adapt, Date.now()),
      'Região adaptada à estrela. ⭐');
  });
}


function renderAuto27(body, now) {
  const p = autonomy27Panel(state, now);
  let html = `<p class="stat-rows">🤖 <b>Autonomia total do universo</b> · dia autônomo <b>${fmt(p.day)}</b>`
    + ` · comportamentos distintos <b>${p.distinctBehaviors}/6</b> · decisões registradas <b>${fmt(p.counters.decisions)}</b></p>`
    + `<p class="online-note">${escHtml(p.honesty)}</p>`
    + `<p class="online-note">${escHtml(p.externalAiNote)}</p>`;
  html += '<div class="section-title">🎛️ Controle de autonomia (você manda)</div>';
  html += Object.entries(p.domains).map(([domain, label]) => {
    const opts = Object.entries(p.levels).map(([id, def]) =>
      `<option value="${id}" ${p.controls[domain] === id ? 'selected' : ''}>${def.name} — ${def.desc}</option>`).join('');
    return `<label class="field-label">${label} (taxa efetiva ×${p.effectiveRates[domain]})</label>`
      + `<select class="online-input" data-auto27-control="${domain}">${opts}</select>`;
  }).join('');
  html += '<p class="online-note">Desligar um domínio para as decisões autônomas dele. O teto da Fase 19 também é respeitado. Controles são locais e não alteram o mundo compartilhado.</p>';
  if (p.assistant) {
    const a = p.assistant;
    html += '<div class="section-title">🧭 Assistente estratégico (explica, nunca decide por você)</div>';
    html += worldCard('📊 Desempenho e previsão',
      `População <b>${fmt(a.performance.population)}</b> · satisfação <b>${a.performance.satisfaction}%</b>`
      + ` · caixa 🪙 <b>${fmt(a.performance.coins)}</b> · fluxo 🪙 <b>${a.performance.cashFlowPerMin}/min</b><br>`
      + `Previsão no ritmo atual: 1h 🪙 ${fmt(a.forecasts.cash1h)} · 6h 🪙 ${fmt(a.forecasts.cash6h)} · 24h 🪙 ${fmt(a.forecasts.cash24h)}`
      + ` · sustentabilidade ${Math.round(a.performance.sustainability)}/100<br>`
      + `<span class="online-note">${escHtml(a.honesty)}</span>`);
    html += a.problems.map((r) => worldCard(`⚠️ ${escHtml(r.title)}`,
      `${escHtml(r.reason)}<br><span class="online-note">Se agir: ${escHtml(r.consequence)}`
      + `${r.costEstimate ? ` · custo estimado 🪙 ${fmt(r.costEstimate)}` : ''}</span>`)).join('');
    html += a.risks.map((r) => worldCard(`🚨 ${escHtml(r.title)}`,
      `${escHtml(r.reason)}<br><span class="online-note">${escHtml(r.action)}</span>`)).join('');
    html += '<div class="section-title">♟️ Comparação de estratégias (projeção abstrata de 30 dias)</div>';
    html += a.strategies.map((s) => worldCard(s.name,
      `${escHtml(s.assumption)}<br>Caixa projetado: 🪙 <b>${fmt(s.projectedCoins30d)}</b>`
      + ` · risco: ${escHtml(s.risk)}`)).join('');
    html += worldCard(a.expansion.recommended
      ? '🗺️ Expansão recomendada' : '🗺️ Expansão ainda não',
    escHtml(a.expansion.reason));
  } else {
    html += '<p class="stat-rows">🧭 Assistente estratégico desligado por você.</p>';
  }
  html += '<div class="section-title">👑 Agentes civilizacionais (simulados rotulados)</div>';
  html += p.agents.map((agent) => {
    const persOpts = Object.entries(p.personalities).map(([id, def]) =>
      `<option value="${id}" ${agent.personality === id ? 'selected' : ''}>${def.name}</option>`).join('');
    const priorities = Object.entries(agent.priorities)
      .sort((a, b) => b[1] - a[1]).slice(0, 4)
      .map(([k, v]) => `${k} ${Math.round(v)}`).join(' · ');
    return worldCard(`${escHtml(agent.name)} (simulada) — ${escHtml(agent.personalityName)}`,
      `Objetivos: ${agent.objectives.map((o) => escHtml(o.title)).join(' · ')}<br>`
      + `Prioridades: ${priorities}<br>`
      + `Política: ${escHtml(agent.politicalPreference)} · expansão: ${escHtml(agent.expansionStrategy)}`
      + ` · diplomacia: ${escHtml(agent.diplomaticProfile)} · tecnologia: ${escHtml(agent.techFocus)}<br>`
      + `Recursos: ${escHtml(agent.resourceStrategy)} · adaptação <b>${Math.round(agent.adaptation)}/100</b>`
      + ` · ambiente <b>${agent.environmentHealth === null ? '—' : Math.round(agent.environmentHealth)}/100</b>`
      + ` · tesouro 🪙 ${fmt(agent.treasury)} · dívida 🪙 ${fmt(agent.debt)}<br>`
      + (agent.decisions.length
        ? `<span class="online-note">Última decisão: ${escHtml(agent.decisions[0].title)} — ${escHtml(agent.decisions[0].reason)}</span><br>` : '')
      + (agent.memory.length
        ? `<span class="online-note">Memória: ${escHtml(agent.memory[0].text)}</span>` : ''),
      `<label class="field-label">Perfil (cenário local)</label>`
      + `<select class="online-input" data-auto27-personality="${agent.id}">${persOpts}</select>`);
  }).join('');
  html += '<div class="section-title">✨ Eventos emergentes (causa identificável)</div>';
  html += p.emergent.length ? p.emergent.map((e) => worldCard(
    escHtml(e.title),
    `<span class="online-note">Dia ${fmt(e.day)} · ${escHtml(e.kind)}</span><br>`
    + `Causa: ${escHtml(e.cause)}<br>Consequência: ${escHtml(e.consequence)}`)).join('')
    : '<p class="stat-rows">Nenhum evento emergente ainda — eles nascem da interação entre sistemas.</p>';
  html += '<div class="section-title">🔍 Transparência: decisões recentes das IAs</div>';
  html += p.history.length ? p.history.slice(0, 25).map((h) => worldCard(
    escHtml(h.title),
    `<span class="online-note">Dia ${fmt(h.day)} · ${escHtml(h.domain)}`
    + `${h.coins ? ` · 🪙 ${fmt(h.coins)}` : ''}</span><br>`
    + `Motivo: ${escHtml(h.reason)}<br>Resultado: ${escHtml(h.consequence)}`)).join('')
    : '<p class="stat-rows">Nenhuma decisão registrada ainda.</p>';
  body.innerHTML = html;
  body.querySelectorAll('[data-auto27-control]').forEach((sel) => {
    sel.onchange = () => worldAct(
      setAutonomyControl27(state, sel.dataset.auto27Control, sel.value,
        Date.now()), 'Controle de autonomia atualizado. 🎛️');
  });
  body.querySelectorAll('[data-auto27-personality]').forEach((sel) => {
    sel.onchange = () => worldAct(
      setCivPersonality27(state, sel.dataset.auto27Personality, sel.value,
        Date.now()), 'Perfil do cenário local atualizado. 🎭');
  });
}


function renderUni28(body, now) {
  const p = uni28Panel(state, now);
  const t = p.totals;
  let html = `<p class="stat-rows">🌌 <b>Administração universal</b> · ano <b>${p.year}</b>`
    + ` · população total <b>${fmt(t.population)}</b> · desenvolvimento <b>${Math.round(t.development)}/100</b>`
    + ` · desigualdade <b>${Math.round(t.inequality)}/100</b> · estabilidade <b>${Math.round(t.stability)}/100</b><br>`
    + `Índice de preços <b>${p.priceIndex}</b> · inflação anual <b>${p.inflationAnnualPct}%</b>`
    + ` · ambiente <b>${t.environment}/100</b> · acordos ativos <b>${t.activeAgreements}</b>`
    + ` · crises ativas <b>${t.activeCrises}</b></p>`
    + `<p class="online-note">${escHtml(p.honesty)}</p>`
    + `<p class="online-note">${escHtml(p.formula)}</p>`;
  html += '<div class="section-title">🏛️ Governança federada (7 níveis, orçamento seu)</div>';
  html += worldCard(`💰 Fundo orçamentário: 🪙 ${fmt(p.budget.pool)}`,
    `Gasto acumulado 🪙 ${fmt(p.budget.spentTotal)}. Sem fundo, a efetividade cai — sem endividar você.`,
    '<button class="act-btn primary" data-uni28-budget="250000">Reservar 🪙 250.000</button>');
  html += p.budget.levels.map((l) => worldCard(`${l.name} — ${l.sharePct}%`,
    `${escHtml(l.scope)} · competências: ${escHtml(l.competence)} · orçamento diário estimado 🪙 ${fmt(l.dailyBudget)}`,
    `<label class="field-label">Peso no orçamento (0–60)</label>`
    + `<select class="online-input" data-uni28-share="${l.id}">`
    + [0, 5, 10, 15, 20, 30, 40, 60].map((v) =>
      `<option value="${v}" ${Math.round(l.sharePct) === v ? 'selected' : ''}>${v}</option>`).join('')
    + '</select>')).join('');
  html += '<div class="section-title">📜 Políticas públicas (efeitos e trade-offs)</div>';
  html += p.policies.map((pol) => worldCard(`${pol.name} — nível ${pol.level > 0 ? '+' : ''}${pol.level}`,
    escHtml(pol.desc),
    `<select class="online-input" data-uni28-policy="${pol.id}">`
    + [-2, -1, 0, 1, 2].map((v) =>
      `<option value="${v}" ${pol.level === v ? 'selected' : ''}>${v > 0 ? '+' : ''}${v}</option>`).join('')
    + '</select>')).join('');
  html += '<div class="section-title">🌐 Mercados inter-regionais (oferta, demanda, logística)</div>';
  html += p.markets.map((m) => {
    const quotes = m.quotes.map((q) =>
      `${q.commodityName} 🪙${q.price} (escassez ${q.scarcity}, oportunidade ${q.opportunity})`).join('<br>');
    return worldCard(`${escHtml(m.regionName)} — ${escHtml(m.kind)}`,
      `${escHtml(m.traits || '')}<br>Distância ${m.distance} · logística ${(m.logisticsPct * 100).toFixed(1)}%`
      + ` · taxa ${(m.taxPct * 100).toFixed(1)}% · ${escHtml(m.restriction)} · concorrência ${m.competition}`
      + ` · infraestrutura ${m.infra} · volume 🪙 ${fmt(m.volume)}<br>${quotes}`,
      `<button class="act-btn" data-uni28-buy="${m.regionId}:alimentos">Comprar 100 🌾</button>`
      + `<button class="act-btn" data-uni28-sell="${m.regionId}:alimentos">Vender 100 🌾</button>`
      + `<button class="act-btn" data-uni28-buy="${m.regionId}:tecnologicos">Comprar 50 💠</button>`);
  }).join('');
  html += `<p class="stat-rows">📦 Inventário universal: ${Object.entries(p.inventory)
    .map(([k, v]) => `${k} ${fmt(v)}`).join(' · ')}</p>`;
  html += '<div class="section-title">👑 Civilizações, sociedade e cultura (simuladas rotuladas)</div>';
  html += p.civilizations.map((c) => worldCard(
    `${c.emoji} ${escHtml(c.name)} (simulada) — ${escHtml(c.capital)}`,
    `População ${fmt(c.population)} · economia ${c.economy} · tecnologia ${c.technology}`
    + ` · tesouro 🪙 ${fmt(c.treasury)} · dívida 🪙 ${fmt(c.debt)} · imposto ${(c.taxRate * 100).toFixed(0)}%<br>`
    + `Desenvolvimento <b>${c.society.development}</b> · educação ${c.society.education} · saúde ${c.society.health}`
    + ` · emprego ${c.society.employment} · desigualdade ${c.society.inequality} · mobilidade ${c.society.mobility}`
    + ` · habitação ${c.society.housing} · segurança ${c.society.security} · cultura ${c.society.culture}`
    + ` · serviços ${c.society.services} · estabilidade ${c.society.stability} · corrupção ${c.society.corruption}<br>`
    + `🎭 ${escHtml(c.culture.festival || '')} · ${escHtml(c.culture.monument || '')} · ${escHtml(c.culture.arts || '')}`
    + ` · integração ${c.culture.integration} · tensão ${c.culture.tension}<br>`
    + `<span class="online-note">${escHtml(c.culture.note)} · tarifa ${(c.tariff * 100).toFixed(1)}%`
    + `${c.sanctionPct ? ` · sanção abstrata ${c.sanctionPct}%` : ''}</span>`,
    `<button class="act-btn" data-uni28-agree="${c.id}:tratado_comercial">📜 Tratado</button>`
    + `<button class="act-btn" data-uni28-agree="${c.id}:mercado_integrado">🔗 Mercado integrado</button>`
    + `<button class="act-btn" data-uni28-agree="${c.id}:bloco_economico">🧱 Bloco</button>`
    + `<button class="act-btn" data-uni28-lend="${c.id}">🏦 Emprestar 🪙 250.000</button>`
    + `<button class="act-btn" data-uni28-exchange="${c.id}">🎭 Intercâmbio</button>`
    + `<button class="act-btn" data-uni28-sanction="${c.id}">🚫 Sanção abstrata</button>`)).join('');
  html += '<div class="section-title">🔗 Acordos, crédito e sanções</div>';
  html += p.agreements.length ? p.agreements.map((a) => worldCard(
    `${escHtml(a.kindName)} — ${escHtml(a.civId)} (${escHtml(a.status)})`,
    `Fluxo acumulado 🪙 ${fmt(a.flowTotal)} · risco: ${escHtml(a.risk)}`,
    a.status === 'active'
      ? `<button class="act-btn" data-uni28-end="${a.id}">Encerrar sem multa</button>` : '')).join('')
    : '<p class="stat-rows">Nenhum acordo ainda — proponha um tratado acima.</p>';
  html += p.credits.map((c) => worldCard(
    `🏦 Crédito a ${escHtml(c.civId)} (${escHtml(c.status)})`,
    `Principal 🪙 ${fmt(c.principal)} · saldo 🪙 ${fmt(c.outstanding)} · taxa ${(c.annualRate * 100).toFixed(1)}%/ano`
    + ` · recebido 🪙 ${fmt(c.repaid)}${c.lost ? ` · perda declarada 🪙 ${fmt(c.lost)}` : ''}`)).join('');
  html += p.sanctions.filter((s) => s.status === 'active').map((s) => worldCard(
    `🚫 Sanção abstrata a ${escHtml(s.civId)} — ${s.impactPct}%`,
    'Dentro do teto coordenado de 15%; temporária e reversível.',
    `<button class="act-btn" data-uni28-lift="${s.id}">Levantar sanção</button>`)).join('');
  html += '<div class="section-title">🚨 Crises de governança (causa identificável)</div>';
  html += p.crises.length ? p.crises.map((c) => worldCard(
    `${escHtml(c.kindName)}${c.civId ? ` — ${escHtml(c.civId)}` : ''} (${escHtml(c.status)})`,
    `Causa: ${escHtml(c.cause)}<br>Severidade ${Math.round(c.severity * 100)}% · respostas ${c.responses || 0}`,
    c.status === 'active'
      ? `<button class="act-btn primary" data-uni28-crisis="${c.id}:reforma">Reforma 🪙 250.000</button>`
        + `<button class="act-btn" data-uni28-crisis="${c.id}:apoio">Apoio 🪙 120.000</button>`
        + `<button class="act-btn" data-uni28-crisis="${c.id}:mediacao">Mediação 🪙 60.000</button>` : '')).join('')
    : '<p class="stat-rows">Nenhuma crise registrada — elas nascem de causas nos sistemas, não de sorteio constante.</p>';
  html += '<div class="section-title">🔍 Histórico universal recente</div>';
  html += p.history.length ? p.history.slice(0, 25).map((h) => worldCard(
    escHtml(h.title),
    `<span class="online-note">Dia ${fmt(h.day)} · ${escHtml(h.category)}</span><br>`
    + `Motivo: ${escHtml(h.reason)}<br>Resultado: ${escHtml(h.consequence)}`)).join('')
    : '<p class="stat-rows">Nenhum registro ainda.</p>';
  body.innerHTML = html;
  const bind = (selector, fn, msg) => {
    body.querySelectorAll(selector).forEach((el) => {
      el.onclick = () => worldAct(fn(el), msg);
    });
  };
  bind('[data-uni28-budget]', (el) =>
    uni28ContributeBudget(state, Number(el.dataset.uni28Budget), Date.now()),
    'Orçamento federado reforçado. 🏛️');
  bind('[data-uni28-buy]', (el) => {
    const [regionId, commodity] = el.dataset.uni28Buy.split(':');
    return uni28MarketTrade(state, regionId, commodity, 'buy',
      commodity === 'alimentos' ? 100 : 50, Date.now());
  }, 'Compra inter-regional concluída. 🌐');
  bind('[data-uni28-sell]', (el) => {
    const [regionId, commodity] = el.dataset.uni28Sell.split(':');
    return uni28MarketTrade(state, regionId, commodity, 'sell', 100, Date.now());
  }, 'Venda inter-regional concluída. 🌐');
  bind('[data-uni28-agree]', (el) => {
    const [civId, kind] = el.dataset.uni28Agree.split(':');
    return uni28ProposeAgreement(state, civId, kind, Date.now());
  }, 'Proposta de integração respondida. 🔗');
  bind('[data-uni28-end]', (el) =>
    uni28EndAgreement(state, Number(el.dataset.uni28End), Date.now()),
    'Acordo encerrado sem multa. 🔗');
  bind('[data-uni28-lend]', (el) =>
    uni28Lend(state, el.dataset.uni28Lend, 250000, Date.now()),
    'Crédito universal concedido. 🏦');
  bind('[data-uni28-exchange]', (el) =>
    uni28CulturalExchange(state, el.dataset.uni28Exchange, Date.now()),
    'Intercâmbio cultural realizado. 🎭');
  bind('[data-uni28-sanction]', (el) =>
    uni28Sanction(state, el.dataset.uni28Sanction, 1, Date.now()),
    'Sanção abstrata aplicada dentro do teto. 🚫');
  bind('[data-uni28-lift]', (el) =>
    uni28LiftSanction(state, Number(el.dataset.uni28Lift), Date.now()),
    'Sanção levantada. 🕊️');
  bind('[data-uni28-crisis]', (el) => {
    const [id, option] = el.dataset.uni28Crisis.split(':');
    return uni28RespondCrisis(state, Number(id), option, Date.now());
  }, 'Resposta à crise aplicada. 🏛️');
  body.querySelectorAll('[data-uni28-policy]').forEach((sel) => {
    sel.onchange = () => worldAct(
      uni28SetPolicy(state, sel.dataset.uni28Policy, Number(sel.value),
        Date.now()), 'Política pública atualizada. 📜');
  });
  body.querySelectorAll('[data-uni28-share]').forEach((sel) => {
    sel.onchange = () => worldAct(
      uni28SetBudgetShare(state, sel.dataset.uni28Share,
        Number(sel.value), Date.now()), 'Peso orçamentário atualizado. 🏛️');
  });
}


// ---------- Fase 29: consolidação (auditoria do próprio save) ----------
function renderCon29(body, now) {
  const hints = { hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory };
  const p = con29Panel(state, now, hints);
  const a = p.audit;
  const statusLabel = { validado: '✅ validado', parcial: '🟡 parcial',
    'nao-validado': '⚪ não validado', pendente: '⏳ pendente',
    planejado: '🗓️ planejado' };
  let html = `<p class="stat-rows">🧩 <b>Consolidação e otimização</b> · perfil `
    + `<b>${escHtml(p.profile.name)}</b> · save ~<b>${fmt(Math.round(a.saveBytes / 1024))} KB</b>`
    + ` · auditoria <b>${a.ok ? 'íntegra ✅' : 'com pendências ⚠️'}</b><br>`
    + `<span class="online-note">${escHtml(p.honesty)}</span></p>`;
  html += '<div class="section-title">⚙️ Nível de desempenho (simulação adaptativa)</div>';
  html += worldCard(`Atual: ${escHtml(p.profile.name)}`,
    escHtml(p.profile.desc) + ' Perto detalhado, longe agregado; '
    + 'mudar o nível não muda regras, economia nem progresso.',
    `<select class="online-input" id="con29-level">`
    + [['auto', 'Automático (dispositivo)'], ['completo', 'Completo'],
      ['equilibrado', 'Equilibrado'], ['economia', 'Economia']]
      .map(([v, label]) => `<option value="${v}" ${p.profile.level === v ? 'selected' : ''}>${label}</option>`).join('')
    + '</select>');
  html += '<div class="section-title">🔎 Auditoria do seu save</div>';
  html += worldCard(a.ok ? '✅ Sem erros de integridade' : '⚠️ Pendências encontradas',
    (a.issues.length ? a.issues.map((i) => `${i.severity === 'erro' ? '⛔' : '⚠️'} ${escHtml(i.detail)}`).join('<br>')
      : 'Recursos finitos, IDs únicos, tetos econômicos respeitados.')
    + `<br><span class="online-note">Auditorias: ${p.counters.audits} · reparos: ${p.counters.repairs}`
    + ` · compactações: ${p.counters.compactions} · economizados ~${fmt(Math.round(p.counters.bytesSaved / 1024))} KB</span>`,
    '<button class="act-btn primary" id="con29-audit">Auditar e reparar (sem apagar nada)</button>');
  if (a.sizes.length) {
    html += '<div class="section-title">💾 Maiores subsistemas do save</div>';
    html += a.sizes.map((r) => worldCard(escHtml(r.key),
      `~${fmt(Math.round(r.bytes / 1024))} KB`)).join('');
  }
  html += '<div class="section-title">🗺️ Sistemas do jogo (classificação honesta)</div>';
  html += a.systems.map((sys) => worldCard(
    `${escHtml(sys.name)} — ${statusLabel[sys.status] || sys.status}`,
    escHtml(sys.evidence))).join('');
  if (p.audits.length) {
    html += '<div class="section-title">📜 Auditorias recentes</div>';
    html += p.audits.slice(0, 8).map((r) => worldCard(
      `Dia ${fmt(r.day)} — ${r.ok ? '✅ íntegra' : '⚠️ pendências'}`,
      `Save ~${fmt(Math.round(r.saveBytes / 1024))} KB · erros ${r.errors} · avisos ${r.warnings}`
      + `${r.bytesSaved ? ` · compactou ~${fmt(Math.round(r.bytesSaved / 1024))} KB` : ''}`)).join('');
  }
  body.innerHTML = html;
  const levelSel = $('con29-level');
  if (levelSel) levelSel.onchange = () => worldAct(
    con29SetLevel(state, levelSel.value, Date.now()),
    'Nível de desempenho atualizado. ⚙️');
  const auditBtn = $('con29-audit');
  if (auditBtn) auditBtn.onclick = () => {
    const run = con29RunAudit(state, Date.now(), { repair: true });
    worldAct({ ok: true }, run.ok
      ? 'Auditoria íntegra. 🧩' : 'Auditoria com pendências registradas. ⚠️');
  };
}

function renderWorld() {
  const now = Date.now();
  accrue(state, now);
  const stW = computeStats(state, now);
  const tabsW = visibleWorldTabs(state, WORLD_TABS, stW);
  $('world-tabs').innerHTML = tabsW.map(([id, label]) =>
    `<button class="tab ${worldTab === id ? 'active' : ''}" data-world-tab="${id}">${label}</button>`).join('');
  document.querySelectorAll('[data-world-tab]').forEach((btn) => {
    btn.onclick = () => { sfx.pop(); worldTab = btn.dataset.worldTab; renderWorld(); };
  });
  const body = $('world-body');
  if (!isWorldTabVisible(state, worldTab, stW)) {
    // Aba ainda bloqueada: explica o marco em vez de fingir que não existe.
    body.innerHTML = lockedPanelHtml(WORLD_TAB_GROUP[worldTab] || 'mundo');
    return;
  }
  if (worldTab === 'vivo') { renderLiveWorld(body); return; }
  if (worldTab === 'espaco') { renderSpace(body, now); return; }
  if (worldTab === 'cosmico') { renderCosmos(body, now); return; }
  if (worldTab === 'autonomas') { renderCivilizations(body, now); return; }
  if (worldTab === 'ecossistemas') { renderEcosystems(body, now); return; }
  if (worldTab === 'sociedade17') { renderHuman17(body, now); return; }
  if (worldTab === 'futuro18') { renderFuture18(body, now); return; }
  if (worldTab === 'universo19') { renderUniverse19(body, now); return; }
  if (worldTab === 'expansao20') { renderExpansion20(body, now); return; }
  if (worldTab === 'posplanetaria21') { renderPost21(body, now); return; }
  if (worldTab === 'megaconstrucoes22') { renderMega22(body, now); return; }
  if (worldTab === 'fenomenos23') { renderPhen23(body, now); return; }
  if (worldTab === 'governanca24') { renderGov24(body, now); return; }
  if (worldTab === 'regioes25') { renderReg25(body, now); return; }
  if (worldTab === 'tempo26') { renderDeep26(body, now); return; }
  if (worldTab === 'autonomia27') { renderAuto27(body, now); return; }
  if (worldTab === 'universal28') { renderUni28(body, now); return; }
  if (worldTab === 'consolidacao29') { renderCon29(body, now); return; }
  // Fase 29 (lazy init): painel do mundo só é calculado nas abas que
  // o usam — abas de camada têm painel próprio e não pagam este custo.
  const panel = worldPanel(state, now);
  const m = panel.metrics;
  if (worldTab === 'resumo') {
    const next = panel.eraCheck.next;
    body.innerHTML = `
      <p class="stat-rows">👑 <b>${escHtml(panel.identity.name)}</b> · ${panel.era.emoji} <b>${escHtml(panel.era.name)}</b>
      (${panel.era.index + 1}/9) · moeda: ${escHtml(panel.identity.currencyName)} 🪙<br>
      ${escHtml(panel.era.desc)}<br><span class="online-note">Desbloqueios da era: ${escHtml(panel.era.unlocks)}</span></p>
      ${worldMapSvg(panel)}
      <div class="section-title">📊 Indicadores da sua civilização</div>
      <p class="stat-rows">
        👥 População do império: <b>${fmt(m.population)}</b> em ${m.cities} cidade(s) · 🏗️ ${m.buildings} edifícios · 💰 patrimônio 🪙 ${fmt(m.patrimony)}<br>
        📈 IDH: <b>${m.idh}/100</b> · 🎭 cultura <b>${m.culture}/100</b> · 🧳 turismo cultural <b>${m.tourism}/100</b> · 😊 satisfação <b>${m.satisfaction}%</b><br>
        🔬 Ciência: <b>${panel.science.done.length} projetos</b> · ${fmt(panel.science.points)} pontos (+${panel.science.ratePerHour}/h)<br>
        🌿 Ambiente local <b>${m.environment}%</b> · biodiversidade global <b>${Math.round(panel.env.biodiversity)}%</b> · clima <b>+${panel.env.climate.toFixed(2)}°C</b> (simulado)<br>
        🌐 Comércio mundial acumulado: <b>🪙 ${fmt(panel.market.tradeVolume)}</b> · exportações 🪙 ${fmt(panel.market.exports)} · importações 🪙 ${fmt(panel.market.imports)}
        ${panel.market.crisis ? `<br>⚠️ <b>${escHtml(panel.market.crisis.name)}</b> em andamento (preços afetados, sem destruição).` : ''}
      </p>
      ${next ? `<div class="section-title">🌅 Próxima era: ${next.emoji} ${escHtml(next.name)}</div>
      ${panel.eraCheck.conditions.map((c) => needBar(`${c.ok ? '✅' : '⏳'} ${c.label} (${fmt(c.current)}/${fmt(c.target)})`,
        Math.min(100, (c.current / Math.max(1, c.target)) * 100))).join('')}
      <p class="online-note">Era avança por condições combinadas — nunca só por tempo.</p>
      <div class="panel-actions"><button class="act-btn primary" id="world-advance-era" ${panel.eraCheck.ready ? '' : 'disabled'}>
        🎉 Celebrar transição para a ${escHtml(next.name)}</button></div>`
      : '<p class="stat-rows">🌌 Era final alcançada: sua civilização é futurista avançada.</p>'}
      <div class="section-title">🎯 Modo de simulação e legado</div>
      <label class="field-label" for="world-mode">Modo (trocar não apaga progresso)</label>
      <select id="world-mode" class="intel-select">${WORLD_MODES.map((mode) =>
        `<option value="${mode.id}" ${panel.mode.mode.id === mode.id ? 'selected' : ''}>${mode.name} — ${mode.desc}</option>`).join('')}</select>
      <p class="stat-rows">🏆 Legado: <b>${panel.mode.legacyPoints} pontos</b><br>
      ${panel.mode.goals.map((g) => `${g.done ? '✅' : '⏳'} ${escHtml(g.label)} (${fmt(g.current)}/${fmt(g.target)})`).join('<br>')}</p>
      <div class="section-title">🎨 Identidade visual das eras</div>
      <p class="stat-rows">A paleta do mapa muda gradualmente a cada era (céu, gramado, janelas; satélites na era espacial),
      mantendo o cartoon moderno.</p>
      <div class="panel-actions">
        <button class="act-btn ${panel.visualTheme === 'era' ? 'primary' : ''}" data-world-visual="era">🌅 Tema da era atual</button>
        <button class="act-btn ${panel.visualTheme === 'classico' ? 'primary' : ''}" data-world-visual="classico">🎨 Tema clássico</button>
      </div>
      <div class="section-title">👥 Jogadores reais (servidor)</div>
      <p class="stat-rows">Rankings de desenvolvimento e eventos mundiais do servidor já existem no painel
      <b>🌐 Online</b> (opcional, com conta). Cooperação diplomática entre jogadores reais está
      <b>planejada</b>: o backend atual não tem negociação segura entre contas, então não fingimos que ela existe.
      Tudo nesta tela funciona offline contra civilizações simuladas.</p>
      <div class="section-title">📰 Notícias do mundo simulado</div>
      <p class="stat-rows">${panel.news.slice(0, 6).map((n) => escHtml(n.text)).join('<br>')
        || 'Sem notícias ainda: alianças, crises e eras das civilizações simuladas aparecem aqui.'}</p>`;
    const advance = $('world-advance-era');
    if (advance) advance.onclick = () => {
      const r = advanceEra(state, Date.now());
      worldAct(r, r.ok ? `🎉 Nova era: ${r.era.name}!` : null);
    };
    $('world-mode').onchange = (e) => worldAct(setWorldMode(state, e.target.value, null, Date.now()),
      'Modo de simulação atualizado (progresso preservado).');
    body.querySelectorAll('[data-world-visual]').forEach((btn) => {
      btn.onclick = () => worldAct(setWorldVisualTheme(state, btn.dataset.worldVisual, Date.now()),
        'Tema visual atualizado.');
    });
    return;
  }
  if (worldTab === 'civilizacoes') {
    const idn = panel.identity;
    const select = (id, items, current) => `<select id="${id}" class="intel-select">${items.map((item) =>
      `<option value="${item.id}" ${item.id === current ? 'selected' : ''}>${escHtml(item.name)}${item.desc ? ` — ${escHtml(item.desc)}` : ''}</option>`).join('')}</select>`;
    body.innerHTML = `
      <div class="section-title">👑 Identidade da sua civilização</div>
      <p class="stat-rows">Diferenças funcionais e visuais com efeitos pequenos e trade-offs — sem vantagem injusta.</p>
      <label class="field-label">Nome da civilização</label>
      <input class="online-input" id="civ-name" maxlength="40" value="${escHtml(idn.name)}">
      <label class="field-label">Valor principal</label>${select('civ-value-1', CIV_VALUE_OPTIONS, idn.values[0])}
      <label class="field-label">Valor secundário</label>${select('civ-value-2', CIV_VALUE_OPTIONS, idn.values[1] || idn.values[0])}
      <label class="field-label">Estrutura política</label>${select('civ-political', CIV_POLITICAL, idn.political)}
      <label class="field-label">Especialização econômica</label>${select('civ-econ', CIV_ECON_SPEC, idn.econSpec)}
      <label class="field-label">Tradição</label>${select('civ-tradition', CIV_TRADITIONS, idn.tradition)}
      <label class="field-label">Arquitetura / tema</label>${select('civ-arch', CIV_ARCHITECTURES, idn.architecture)}
      <label class="field-label">Idioma</label>${select('civ-language', CIV_LANGUAGES, idn.language)}
      <label class="field-label">Nome da moeda</label>
      <input class="online-input" id="civ-currency" maxlength="30" value="${escHtml(idn.currencyName)}">
      <div class="panel-actions"><button class="act-btn primary" id="civ-save">💾 Salvar identidade</button></div>
      <div class="section-title">🌍 Civilizações simuladas (não são jogadores reais)</div>
      ${panel.civs.map((civ) => worldCard(
        `${civ.emoji} ${escHtml(civ.name)} <small>(simulada)</small>`,
        `<i>${escHtml(civ.history)}</i><br>
         🏙️ Capital: <b>${escHtml(civ.capital)}</b> · 👥 ${fmt(civ.population)} · 🏗️ ${civ.buildings} edifícios · 😊 ${civ.satisfaction}%<br>
         ${civ.era.emoji} ${escHtml(civ.era.name)} · 🔬 tecnologia ${civ.tech} · 🎭 cultura ${civ.culture} · 📈 IDH ${civ.idh} · 🌿 ambiente ${civ.env}<br>
         🧭 Valores: ${civ.values.join(', ')} · especialização: ${escHtml(civ.econSpec)} · idioma: ${escHtml(civ.language)}<br>
         🗺️ ${escHtml(civ.geography)}<br>
         💱 Moeda ${escHtml(civ.currency.name)} ${civ.currency.symbol}: câmbio <b>${civ.exchangeRate}</b> (1 ${escHtml(civ.currency.name)} ≈ 🪙 ${civ.exchangeRate})<br>
         🤝 Relação com você: <b>${Math.round(civ.diplomacy.relation)}</b> (${escHtml(civ.relationLabel)})
         ${civ.crisis ? `<br>⚠️ Crise ${escHtml(civ.crisis.kind)} em andamento.` : ''}<br>
         <span class="online-note">Relações dela: ${civ.relations.map((r) => `${escHtml(r.name)} ${r.value} (${escHtml(r.label)})`).join(' · ')}</span>`,
        `<button data-world-goto-diplomacy="${civ.id}">🤝 Diplomacia</button>`)).join('')}`;
    $('civ-save').onclick = () => {
      const values = [...new Set([$('civ-value-1').value, $('civ-value-2').value])];
      worldAct(setCivilizationIdentity(state, {
        name: $('civ-name').value, values, political: $('civ-political').value,
        econSpec: $('civ-econ').value, tradition: $('civ-tradition').value,
        architecture: $('civ-arch').value, language: $('civ-language').value,
        currencyName: $('civ-currency').value,
      }, Date.now()), 'Identidade civilizacional salva! 👑');
    };
    body.querySelectorAll('[data-world-goto-diplomacy]').forEach((btn) => {
      btn.onclick = () => { worldTab = 'diplomacia'; renderWorld(); };
    });
    return;
  }
  if (worldTab === 'eras') {
    const active = panel.science.active
      ? RESEARCH_PROJECTS.find((p) => p.id === panel.science.active.id) : null;
    body.innerHTML = `
      <div class="section-title">🌅 Linha das eras</div>
      ${WORLD_ERAS.map((era, i) => worldCard(
        `${i < panel.era.index ? '✅' : i === panel.era.index ? '📍' : '🔒'} ${era.emoji} ${escHtml(era.name)}`,
        `${escHtml(era.desc)}<br><span class="online-note">Desbloqueios: ${escHtml(era.unlocks)}</span>`)).join('')}
      <div class="section-title">🔬 Ciência e inovação</div>
      <p class="stat-rows">Pontos de pesquisa: <b>${fmt(panel.science.points)}</b>
      (+${panel.science.ratePerHour}/h de escolas, universidade, laboratórios e população) ·
      projetos concluídos: <b>${panel.science.done.length}/${RESEARCH_PROJECTS.length}</b><br>
      <span class="online-note">Conforme o GDD, a árvore não trava o básico: ela desbloqueia o avançado
      (construções futuristas, políticas, megaprojetos e espaço) e acelera a civilização.</span>
      ${active ? `<br>⏳ Em andamento: <b>${escHtml(active.name)}</b> — ${Math.floor(panel.science.active.progressHours)}/${active.hours}h de jogo.` : ''}</p>
      ${SCIENCE_AREAS.map((area) => `
        <div class="section-title">${area.name}</div>
        ${RESEARCH_PROJECTS.filter((p) => p.area === area.id).map((p) => {
          const done = panel.science.done.includes(p.id);
          const isActive = active && active.id === p.id;
          return worldCard(`${done ? '✅' : isActive ? '⏳' : '🔬'} ${escHtml(p.name)}`,
            `${escHtml(p.effect)}<br>Custo: <b>${p.points} pontos</b> + 🪙 ${fmt(p.coins)} · tempo ${p.hours}h · `
            + `era mínima: ${WORLD_ERAS[p.era].emoji} ${escHtml(WORLD_ERAS[p.era].name)}`
            + `${p.requires ? ` · requer ${escHtml(RESEARCH_PROJECTS.find((x) => x.id === p.requires).name)}` : ''}`,
            done || isActive ? '' : `<button data-research="${p.id}">Iniciar projeto</button>`);
        }).join('')}`).join('')}`;
    body.querySelectorAll('[data-research]').forEach((btn) => {
      btn.onclick = () => worldAct(startResearch(state, btn.dataset.research, Date.now()),
        'Projeto científico iniciado! 🔬');
    });
    return;
  }
  if (worldTab === 'cultura') {
    body.innerHTML = `
      <div class="section-title">🎭 Cultura e identidade (índice ${m.culture}/100)</div>
      <p class="stat-rows">Cultura nasce de prédios reais + investimento; afeta satisfação, turismo,
      economia e identidade regional, com trade-offs nos focos.</p>
      ${CULTURE_AREAS.map((area) => `
        ${needBar(`${area.name}`, panel.culture.areas[area.id] || 0)}
        <div class="panel-actions" style="margin:-4px 0 8px">
          <button class="act-btn" data-culture-invest="${area.id}">Investir 🪙 1.000 em ${area.name}</button>
        </div>`).join('')}
      <div class="section-title">🎯 Focos culturais (escolha até 2)</div>
      ${CULTURE_FOCI.map((focus) => `
        <label class="online-check"><input type="checkbox" data-culture-focus="${focus.id}"
          ${panel.culture.focus.includes(focus.id) ? 'checked' : ''}>
          <b>${focus.name}</b><br><span class="online-note">${escHtml(focus.desc)}</span></label>`).join('')}
      <div class="section-title">📈 Desenvolvimento social — IDH ${m.idh}/100</div>
      ${Object.entries(m.idhComponents).map(([key, value]) => needBar(
        { educacao: '🎓 Educação', saude: '🏥 Saúde', igualdade: '⚖️ Igualdade entre classes',
          mobilidadeSocial: '🪜 Mobilidade social', qualidadeVida: '😊 Qualidade de vida',
          seguranca: '🛡️ Segurança', habitacao: '🏠 Habitação', cultura: '🎭 Cultura',
          emprego: '💼 Emprego', expectativaVida: '⏳ Expectativa de vida' }[key] || key, value)).join('')}
      <div class="section-title">🏛️ Políticas sociais (trade-offs reais)</div>
      ${SOCIAL_POLICIES.map((policy) => `
        <label class="online-check"><input type="checkbox" data-social-policy="${policy.id}"
          ${panel.social.policies[policy.id] ? 'checked' : ''}>
          <b>${policy.name}</b><br><span class="online-note">${escHtml(policy.desc)}</span></label>`).join('')}`;
    body.querySelectorAll('[data-culture-invest]').forEach((btn) => {
      btn.onclick = () => worldAct(investCulture(state, btn.dataset.cultureInvest, 1000, Date.now()),
        'Investimento cultural aplicado! 🎭');
    });
    body.querySelectorAll('[data-culture-focus]').forEach((chk) => {
      chk.onchange = () => {
        const selected = [...body.querySelectorAll('[data-culture-focus]:checked')]
          .map((x) => x.dataset.cultureFocus);
        if (selected.length > 2) { toast('Escolha no máximo 2 focos culturais.'); renderWorld(); return; }
        worldAct(setCultureFocus(state, selected, Date.now()), 'Focos culturais atualizados.');
      };
    });
    body.querySelectorAll('[data-social-policy]').forEach((chk) => {
      chk.onchange = () => worldAct(
        setSocialPolicy(state, chk.dataset.socialPolicy, chk.checked, Date.now()),
        'Política social atualizada e registrada.');
    });
    return;
  }
  if (worldTab === 'diplomacia') {
    body.innerHTML = `
      <p class="stat-rows">Diplomacia com civilizações <b>simuladas</b>: tratados afetam comércio,
      tecnologia e ambiente. Sanções e disputas são abstratas — nenhuma cidade é destruída.</p>
      <div class="section-title">🌐 Organização internacional e blocos</div>
      ${worldCard('🌐 Liga das Civilizações',
        panel.org.member
          ? 'Você é membro. Resoluções de clima, comércio e ciência votadas pelas civilizações simuladas.'
          : 'Organização internacional simples (Era Moderna+): relações melhores e resoluções conjuntas.',
        panel.org.member
          ? `<button data-org-resolution="clima">🌿 Propor resolução pelo clima</button>
             <button data-org-resolution="comercio">⚓ Livre comércio</button>
             <button data-org-resolution="ciencia">🔬 Ciência aberta</button>`
          : '<button data-org-join="1">Entrar na Liga · 🪙 4.000</button>')}
      ${WORLD_BLOCS.map((bloc) => worldCard(
        `${bloc.name}${panel.market.bloc === bloc.id ? ' ✅ seu bloco' : ''}`,
        `${escHtml(bloc.desc)}<br>Membros simulados: ${panel.civs.filter((c) => c.bloc === bloc.id)
          .map((c) => escHtml(c.name)).join(', ')}`,
        panel.market.bloc === bloc.id ? '' : `<button data-bloc-join="${bloc.id}">Entrar neste bloco</button>`)).join('')}
      <div class="section-title">🤝 Relações por civilização simulada</div>
      ${panel.civs.map((civ) => {
        const d = civ.diplomacy;
        return worldCard(`${civ.emoji} ${escHtml(civ.name)} <small>(simulada)</small>`,
          `Relação <b>${Math.round(d.relation)}</b> (${escHtml(civ.relationLabel)}) · `
          + `${d.embassy ? '🏛️ embaixada aberta' : 'sem embaixada'} · `
          + `tratados: ${['comercial', 'cientifico', 'ambiental'].filter((k) => d.treaties[k]).join(', ') || 'nenhum'}`
          + `${d.alliance ? ' · 🤝 aliança' : ''}${d.exchange ? ' · 🎭 intercâmbio' : ''}`
          + `${d.sanctions ? ' · 🚫 sanções suas ativas' : ''}`
          + `${d.dispute ? '<br>🗺️ <b>Disputa territorial abstrata ativa</b> (fronteira no papel; nenhuma cidade muda de dono).' : ''}`,
          `${d.embassy ? '' : `<button data-embassy="${civ.id}">🏛️ Abrir embaixada · 🪙 2.500</button>`}
           ${d.treaties.comercial ? '' : `<button data-treaty="${civ.id}|comercial">📜 Tratado comercial</button>`}
           ${d.treaties.cientifico ? '' : `<button data-treaty="${civ.id}|cientifico">🔬 Tratado científico</button>`}
           ${d.treaties.ambiental ? '' : `<button data-treaty="${civ.id}|ambiental">🌿 Tratado ambiental</button>`}
           ${d.alliance ? '' : `<button data-alliance="${civ.id}">🤝 Propor aliança (relação ≥ 60)</button>`}
           <button data-exchange="${civ.id}">${d.exchange ? 'Encerrar intercâmbio cultural' : '🎭 Intercâmbio cultural · 🪙 800'}</button>
           <button data-sanctions="${civ.id}">${d.sanctions ? '🕊️ Levantar sanções' : '🚫 Impor sanções (abstratas)'}</button>
           ${d.dispute ? `<button data-dispute="${civ.id}|negociar">🗺️ Negociar fronteira · 🪙 2.000</button>
             <button data-dispute="${civ.id}|ignorar">Ignorar disputa</button>` : ''}`);
      }).join('')}`;
    const join = body.querySelector('[data-org-join]');
    if (join) join.onclick = () => worldAct(joinInternationalOrg(state, Date.now()), 'Bem-vindo à Liga! 🌐');
    body.querySelectorAll('[data-org-resolution]').forEach((btn) => {
      btn.onclick = () => {
        const r = proposeOrgResolution(state, btn.dataset.orgResolution, Date.now());
        worldAct(r, r.ok ? (r.passed ? 'Resolução aprovada na Liga! 🎉' : 'Resolução rejeitada na Liga.') : null);
      };
    });
    body.querySelectorAll('[data-bloc-join]').forEach((btn) => {
      btn.onclick = () => worldAct(joinEconomicBloc(state, btn.dataset.blocJoin, Date.now()),
        'Bloco econômico atualizado.');
    });
    body.querySelectorAll('[data-embassy]').forEach((btn) => {
      btn.onclick = () => worldAct(openEmbassy(state, btn.dataset.embassy, Date.now()), 'Embaixada aberta! 🏛️');
    });
    body.querySelectorAll('[data-treaty]').forEach((btn) => {
      btn.onclick = () => {
        const [civId, kind] = btn.dataset.treaty.split('|');
        worldAct(negotiateTreaty(state, civId, kind, 0, Date.now()), 'Tratado assinado! 📜');
      };
    });
    body.querySelectorAll('[data-alliance]').forEach((btn) => {
      btn.onclick = () => worldAct(proposeAlliance(state, btn.dataset.alliance, Date.now()), 'Aliança formada! 🤝');
    });
    body.querySelectorAll('[data-exchange]').forEach((btn) => {
      const civ = panel.civs.find((c) => c.id === btn.dataset.exchange);
      btn.onclick = () => worldAct(
        setCulturalExchange(state, btn.dataset.exchange, !(civ && civ.diplomacy.exchange), Date.now()),
        'Intercâmbio cultural atualizado.');
    });
    body.querySelectorAll('[data-sanctions]').forEach((btn) => {
      const civ = panel.civs.find((c) => c.id === btn.dataset.sanctions);
      btn.onclick = () => worldAct(
        setSanctions(state, btn.dataset.sanctions, !(civ && civ.diplomacy.sanctions), Date.now()),
        'Sanções atualizadas (guerra comercial abstrata).');
    });
    body.querySelectorAll('[data-dispute]').forEach((btn) => {
      btn.onclick = () => {
        const [civId, option] = btn.dataset.dispute.split('|');
        worldAct(resolveTerritorialDispute(state, civId, option, Date.now()), 'Disputa tratada.');
      };
    });
    return;
  }
  if (worldTab === 'mercado') {
    const quote = worldTradeQuote(state, worldTradeForm.civId, worldTradeForm.productId,
      worldTradeForm.qty, worldTradeForm.direction, now);
    body.innerHTML = `
      <p class="stat-rows">Preços por oferta × demanda global; câmbio transparente por civilização.
      Interdependência sem travar o jogo solo/offline: importar sempre é possível pelo preço do dia
      (exceto sanções que você mesmo impôs).</p>
      ${panel.market.crisis ? `<p class="stat-rows">⚠️ <b>${escHtml(panel.market.crisis.name)}</b> afetando preços temporariamente.</p>` : ''}
      <div class="section-title">🏷️ Mercados internacionais</div>
      ${panel.market.prices.map((p) => worldCard(
        `${p.emoji} ${escHtml(p.name)}${p.strategic ? ' ⭐ estratégico' : ''}`,
        `Índice mundial <b>${p.index}</b> · preço base 🪙 ${p.price}/unidade · seu estoque: <b>${fmt(p.stock)}</b>`)).join('')}
      <div class="section-title">🚢 Importação / exportação</div>
      <label class="field-label">Civilização simulada</label>
      <select id="trade-civ" class="intel-select">${panel.civs.map((civ) =>
        `<option value="${civ.id}" ${worldTradeForm.civId === civ.id ? 'selected' : ''}>${civ.emoji} ${escHtml(civ.name)} (simulada) · câmbio ${civ.exchangeRate} · relação ${Math.round(civ.diplomacy.relation)}</option>`).join('')}</select>
      <label class="field-label">Produto</label>
      <select id="trade-product" class="intel-select">${Object.values(WORLD_PRODUCTS).map((p) =>
        `<option value="${p.id}" ${worldTradeForm.productId === p.id ? 'selected' : ''}>${p.emoji} ${p.name}${p.strategic ? ' ⭐' : ''}</option>`).join('')}</select>
      <label class="field-label">Direção</label>
      <select id="trade-direction" class="intel-select">
        <option value="export" ${worldTradeForm.direction === 'export' ? 'selected' : ''}>📤 Exportar (vender)</option>
        <option value="import" ${worldTradeForm.direction === 'import' ? 'selected' : ''}>📥 Importar (comprar)</option>
      </select>
      <label class="field-label">Quantidade</label>
      <input class="online-input" id="trade-qty" type="number" min="1" value="${worldTradeForm.qty}">
      <p class="stat-rows">${quote.ok
        ? `Cotação transparente: índice mundial ${quote.marketIndex} × câmbio ${quote.exchangeRate} `
          + `× tratados/bloco = <b>🪙 ${quote.unitPrice}/unidade</b>, total <b>🪙 ${fmt(quote.total)}</b>.`
        : escHtml(quote.error || '')}</p>
      <div class="panel-actions"><button class="act-btn primary" id="trade-execute">✅ Executar comércio</button></div>
      <div class="section-title">💼 Investimento estrangeiro</div>
      <p class="stat-rows">${panel.market.investments.length
        ? panel.market.investments.map((deal) => `🪙 ${fmt(deal.principal)} por ${Math.ceil(deal.daysLeft)} dias restantes, dividendo ${deal.dailyDividendPct}%/dia`).join('<br>')
        : 'Nenhum investimento ativo. Investidores simulados pedem população ≥ 200 e IDH ≥ 40.'}</p>
      <div class="panel-actions"><button class="act-btn" id="trade-investment">💼 Buscar investimento estrangeiro</button></div>
      <p class="online-note">Estoques do império: 💠 tecnologia ${fmt(panel.stocks.tech)} · 🌾 alimentos ${fmt(panel.stocks.alimentos)} · ☄️ recursos extraterrestres ${fmt(panel.stocks.espacial)}.
      Matéria-prima e produtos usam o estoque da cidade ativa (comércio interno continua no Painel do Império).</p>`;
    const syncForm = () => {
      worldTradeForm = { civId: $('trade-civ').value, productId: $('trade-product').value,
        direction: $('trade-direction').value, qty: Math.max(1, Number($('trade-qty').value) || 1) };
      renderWorld();
    };
    for (const id of ['trade-civ', 'trade-product', 'trade-direction', 'trade-qty']) {
      $(id).onchange = syncForm;
    }
    $('trade-execute').onclick = () => {
      worldTradeForm = { civId: $('trade-civ').value, productId: $('trade-product').value,
        direction: $('trade-direction').value, qty: Math.max(1, Number($('trade-qty').value) || 1) };
      const r = tradeWorld(state, worldTradeForm, Date.now());
      worldAct(r, r.ok ? `Comércio feito: 🪙 ${fmt(r.total)}.` : null);
    };
    $('trade-investment').onclick = () => {
      const r = seekForeignInvestment(state, Date.now());
      worldAct(r, r.ok ? `Investimento de 🪙 ${fmt(r.deal.principal)} recebido!` : null);
    };
    return;
  }
  if (worldTab === 'ambiente') {
    const env = panel.env;
    body.innerHTML = `
      <p class="stat-rows">Ambiente global compartilhado com as civilizações simuladas:
      poluição acumulada e clima respondem devagar (longo prazo); preservação e renováveis recuperam.</p>
      ${needBar('🌡️ Clima (aquecimento simulado)', Math.min(100, Math.max(0, (env.climate + 0.5) / 4.5 * 100)))}
      <p class="stat-rows">Aquecimento: <b>+${env.climate.toFixed(2)}°C</b> · sustentabilidade: <b>${Math.round(env.sustainability)}/100</b></p>
      ${needBar('🦋 Biodiversidade', env.biodiversity)}
      ${needBar('⛏️ Recursos naturais', env.naturalResources)}
      ${needBar('🏭 Poluição acumulada', env.accumulatedPollution)}
      ${needBar('🌳 Preservação', env.preservation)}
      ${needBar('☀️ Energia renovável', env.renewableShare)}
      ${needBar('🪓 Desmatamento', env.deforestation)}
      ${needBar('💧 Água', env.water)}
      ${needBar('🦋 Recuperação de ecossistemas', env.ecosystemRecovery)}
      <div class="section-title">🧭 Postura ambiental</div>
      <select id="env-stance" class="intel-select">${ENV_STANCES.map((stance) =>
        `<option value="${stance.id}" ${env.stance === stance.id ? 'selected' : ''}>${stance.name} — ${escHtml(stance.desc)}</option>`).join('')}</select>
      <div class="section-title">🌱 Investimentos ambientais</div>
      <div class="panel-actions">
        <button class="act-btn" data-env-invest="reflorestar">🌳 Reflorestar · 🪙 3.000</button>
        <button class="act-btn" data-env-invest="limpar_rios">💧 Limpar rios · 🪙 2.500</button>
        <button class="act-btn" data-env-invest="energia_limpa">☀️ Renováveis · 🪙 5.000</button>
        <button class="act-btn" data-env-invest="recuperar_ecossistema">🦋 Ecossistemas · 🪙 6.000</button>
      </div>
      <p class="online-note">Tratados ambientais e o Pacto Verde aceleram a recuperação;
      exploração acelera a produção hoje e cobra do clima amanhã.</p>`;
    $('env-stance').onchange = (e) => worldAct(setEnvStance(state, e.target.value, Date.now()),
      'Postura ambiental registrada.');
    body.querySelectorAll('[data-env-invest]').forEach((btn) => {
      btn.onclick = () => worldAct(investEnvironment(state, btn.dataset.envInvest, Date.now()),
        'Investimento ambiental aplicado! 🌿');
    });
    return;
  }
  if (worldTab === 'projetos') {
    body.innerHTML = `
      <div class="section-title">🏗️ Megaprojetos (longo prazo, por etapas)</div>
      <p class="stat-rows">Custo alto, requisitos de era/ciência, materiais das suas cidades e
      cooperação diplomática opcional (−20% com aliada/tratado científico). Benefícios permanentes e equilibrados.</p>
      ${panel.mega.map((mega) => {
        const progress = mega.progress;
        const stage = mega.stages[progress.stage];
        const running = progress.stageEndsAt > now;
        return worldCard(`${progress.done ? '🏆' : '🏗️'} ${escHtml(mega.name)}`,
          `${escHtml(mega.desc)}<br>Era: ${WORLD_ERAS[mega.era].emoji} ${escHtml(WORLD_ERAS[mega.era].name)}`
          + `${mega.project ? ` · projeto: ${escHtml(RESEARCH_PROJECTS.find((p) => p.id === mega.project).name)}` : ''}<br>`
          + `Etapas: ${mega.stages.map((s, i) => `${i < progress.stage ? '✅' : i === progress.stage && running ? '⏳' : '▫️'} ${escHtml(s.name)}`).join(' → ')}<br>`
          + `<b>Benefício:</b> ${escHtml(mega.benefit)}`
          + `${stage && !progress.done ? `<br>Próxima etapa: 🪙 ${fmt(stage.coins)} + ${Object.entries(stage.materials)
              .map(([k, v]) => `${WORLD_PRODUCTS[k].emoji} ${v}`).join(' + ')} · ${stage.hours}h de jogo` : ''}`
          + `${running ? `<br>⏳ Termina em ${Math.ceil((progress.stageEndsAt - now) / 3600000)}h de jogo.` : ''}`,
          progress.done || running ? ''
            : `<button data-mega-start="${mega.id}">Iniciar etapa ${progress.stage + 1}</button>
               <button data-mega-coop="${mega.id}">Iniciar com cooperação diplomática (−20%)</button>`);
      }).join('')}
      <div class="section-title">🚀 Exploração espacial expandida (tardia)</div>
      <p class="stat-rows">Satélites → estação orbital → Lua → bases planetárias → mineração espacial →
      colônias → comércio interplanetário. Exige era, ciência, base espacial e investimento elevado;
      recursos extraterrestres entram no mercado mundial. As missões espaciais clássicas continuam no Painel do Império.</p>
      ${SPACE_STAGES.map((stage) => {
        const done = panel.space.done.includes(stage.id);
        const running = panel.space.active && panel.space.active.id === stage.id;
        return worldCard(`${done ? '✅' : running ? '⏳' : '🚀'} ${escHtml(stage.name)}`,
          `${escHtml(stage.desc)}<br>Era: ${WORLD_ERAS[stage.era].emoji} ${escHtml(WORLD_ERAS[stage.era].name)}`
          + ` · projeto: ${escHtml(RESEARCH_PROJECTS.find((p) => p.id === stage.project).name)}`
          + ` · custo 🪙 ${fmt(stage.coins)} · ${stage.hours}h · retorno ☄️ +${stage.yieldEspacial}`
          + `${running ? `<br>⏳ Termina em ${Math.ceil((panel.space.active.endsAt - now) / 3600000)}h de jogo.` : ''}`,
          done || running ? '' : `<button data-space-start="${stage.id}">Lançar etapa</button>`);
      }).join('')}`;
    body.querySelectorAll('[data-mega-start]').forEach((btn) => {
      btn.onclick = () => worldAct(startMegaprojectStage(state, btn.dataset.megaStart, {}, Date.now()),
        'Etapa do megaprojeto iniciada! 🏗️');
    });
    body.querySelectorAll('[data-mega-coop]').forEach((btn) => {
      btn.onclick = () => {
        const ally = panel.civs.find((c) => c.diplomacy.alliance || c.diplomacy.treaties.cientifico);
        if (!ally) { sfx.error(); toast('Cooperação exige aliança ou tratado científico com uma civilização simulada.'); return; }
        worldAct(startMegaprojectStage(state, btn.dataset.megaCoop,
          { cooperateWith: ally.id }, Date.now()), `Etapa iniciada com cooperação de ${ally.name} (simulada)!`);
      };
    });
    body.querySelectorAll('[data-space-start]').forEach((btn) => {
      btn.onclick = () => worldAct(startSpaceStage(state, btn.dataset.spaceStart, Date.now()),
        'Etapa espacial lançada! 🚀');
    });
    return;
  }
  // história: linha do tempo navegável, só eventos reais
  const entries = worldHistory(state, worldHistoryFilter);
  body.innerHTML = `
    <p class="stat-rows">Arquivo histórico persistente gerado <b>somente de eventos reais do jogo</b>:
    fundação, grandes construções, crises, descobertas, guerras comerciais abstratas, tratados,
    reformas, conquistas tecnológicas, mudanças de era e mais.</p>
    <label class="field-label" for="history-filter">Filtrar por tipo</label>
    <select id="history-filter" class="intel-select">
      <option value="todas" ${worldHistoryFilter === 'todas' ? 'selected' : ''}>📜 Todos os eventos (${panel.history.length})</option>
      ${Object.entries(HISTORY_KINDS).map(([kind, label]) =>
        `<option value="${kind}" ${worldHistoryFilter === kind ? 'selected' : ''}>${label}</option>`).join('')}
    </select>
    <div class="section-title">📜 Linha do tempo (${entries.length})</div>
    ${entries.length ? entries.map((entry) => worldCard(
      `${escHtml(entry.title)}`,
      `${HISTORY_KINDS[entry.kind] || entry.kind} · ${new Date(entry.t).toLocaleString(getLanguage())}`
      + ` · ${WORLD_ERAS[entry.era] ? WORLD_ERAS[entry.era].emoji + ' ' + escHtml(WORLD_ERAS[entry.era].name) : ''}`
      + `${entry.detail ? `<br>${escHtml(entry.detail)}` : ''}`)).join('')
      : '<p class="empty-note">Nenhum evento deste tipo ainda. Jogue e a história se escreve sozinha — só com fatos reais.</p>'}`;
  $('history-filter').onchange = (e) => { worldHistoryFilter = e.target.value; renderWorld(); };
}
let worldEraToastFor = null;
function checkWorldEra() {
  const ready = state.world && state.world.eraReady;
  const key = ready ? `era-${state.world.eraIndex}` : null;
  if (!key || worldEraToastFor === key) return;
  worldEraToastFor = key;
  toast('🌅 Sua civilização pode avançar de era! Veja no Painel Global 🌍.');
}

// ---------- Fase 13: aba 🚀 Espaço (offline, mapa estelar) ----------
let spaceSubTab = 'mapa';
const SPACE_SUBTABS = [
  ['mapa', '✨ Mapa estelar'], ['agencia', '🏛️ Agência'], ['missoes', '🚀 Missões'],
  ['colonias', '🏙️ Colônias'], ['economia', '💰 Economia & rotas'],
  ['governanca', '⚖️ Governança'], ['conquistas', '🏆 Conquistas'],
];
function spaceStarMap(panel) {
  const earth = { x: 50, y: 58 };
  const routes = panel.routes.map((route) => {
    const endpoint = (id) => {
      if (id === 'terra') return earth;
      const colony = panel.colonies.find((c) => c.id === id);
      return colony ? { x: colony.dest.x, y: colony.dest.y * 0.82 } : earth;
    };
    const a = endpoint(route.from); const b = endpoint(route.to);
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" `
      + `stroke="${route.bottleneck ? '#e03131' : '#74c0fc'}" stroke-width="0.7" `
      + `stroke-dasharray="1.6 1.2" opacity="0.85"><title>Rota ${escHtml(route.kind)}`
      + `${route.bottleneck ? ' (gargalo!)' : ''}</title></line>`;
  }).join('');
  const stars = Array.from({ length: 60 }, (_, i) => {
    const x = ((i * 37) % 100); const y = ((i * 53) % 82);
    return `<circle cx="${x}" cy="${y}" r="${0.25 + (i % 3) * 0.14}" fill="#e7f5ff" opacity="0.8"/>`;
  }).join('');
  const bodies = panel.destinations.filter((d) => d.id !== 'orbita').map((dest) => {
    const y = dest.y * 0.82;
    const colony = dest.colony;
    const locked = !dest.gate.ok;
    return `<g opacity="${locked ? 0.45 : 1}">
      <circle cx="${dest.x}" cy="${y}" r="${colony ? 4.6 : 3.6}" fill="${dest.color}" `
      + `stroke="${colony ? '#ffd43b' : '#ffffff'}" stroke-width="${colony ? 1.4 : 0.7}"/>`
      + `<text x="${dest.x}" y="${y + 1.4}" font-size="3.6" text-anchor="middle">${dest.emoji}</text>`
      + `<text x="${dest.x}" y="${y + 8}" font-size="3" text-anchor="middle" fill="#e7f5ff" font-weight="bold">${escHtml(dest.name)}${locked ? ' 🔒' : ''}</text>`
      + `<text x="${dest.x}" y="${y + 11.4}" font-size="2.4" text-anchor="middle" fill="#a5d8ff">`
      + `${colony ? `${escHtml(colony.name)} · 👥 ${fmt(colony.pop)}` : `conhecimento ${Math.floor(dest.explored.knowledge)}%`}</text></g>`;
  }).join('');
  const sats = Object.values(panel.satellites).reduce((a, v) => a + v, 0);
  return `<svg viewBox="0 0 100 82" style="width:100%;height:auto;background:linear-gradient(#0b1026,#1b2a4a 60%,#243b6b);border-radius:14px" role="img" aria-label="Mapa estelar estilizado com destinos, colônias e rotas">
    ${stars}${routes}
    <circle cx="${earth.x}" cy="${earth.y}" r="7.5" fill="none" stroke="#74c0fc" stroke-width="0.5" stroke-dasharray="1.4 1.4"/>
    <circle cx="${earth.x}" cy="${earth.y}" r="5.2" fill="#4dabf7" stroke="#d0ebff" stroke-width="1"/>
    <text x="${earth.x}" y="${earth.y + 1.8}" font-size="4.6" text-anchor="middle">🌍</text>
    <text x="${earth.x}" y="${earth.y + 11}" font-size="3.1" text-anchor="middle" fill="#e7f5ff" font-weight="bold">Terra · 🛰️ ${sats} ativos orbitais</text>
    ${bodies}
  </svg>
  <p class="online-note">Mapa estelar estilizado (vertical): anel dourado = colônia sua, `
  + `linha tracejada = rota (vermelha = gargalo), 🔒 = destino ainda gated por era/tecnologia. `
  + `Alterne entre cidade 🏙️, Painel Global 🌍 e esta visão espacial 🚀.</p>`;
}
function renderSpace(body, now) {
  const panel = spacePanel(state, now);
  const subTabs = `<div class="online-tabs">${SPACE_SUBTABS.map(([id, label]) =>
    `<button data-space-tab="${id}" class="${spaceSubTab === id ? 'active' : ''}">${label}</button>`).join('')}</div>`;
  const bindSubTabs = () => {
    body.querySelectorAll('[data-space-tab]').forEach((btn) => {
      btn.onclick = () => { sfx.pop(); spaceSubTab = btn.dataset.spaceTab; renderWorld(); };
    });
  };
  if (!panel.founded) {
    body.innerHTML = subTabs + `
      <div class="section-title">🚀 Programa espacial administrável</div>
      <p class="stat-rows">Agência com orçamento e instalações, satélites com benefícios reais
      limitados, missões a 8 destinos, colônias administráveis, rotas, mineração de reservas
      finitas, economia e governança interplanetárias — tudo <b>offline</b> e agregado.
      Risco é só administrativo (atraso/custo extra limitado): nada é destruído.</p>
      ${panel.gate.ok
        ? `<p class="stat-rows">✅ Pré-requisitos cumpridos (${escHtml(panel.era.name)}).
           Fundar custa 🪙 20.000 e exige Centro Espacial/Plataforma de Satélites ou o projeto Programa orbital.</p>
           <label class="field-label">Nome da agência</label>
           <input class="online-input" id="space-agency-name" maxlength="40" value="Agência Espacial Imperial">
           <div class="panel-actions"><button class="act-btn primary" id="space-found">🚀 Fundar agência espacial · 🪙 20.000</button></div>`
        : `<p class="stat-rows">🔒 ${escHtml(panel.gate.error)}</p>
           ${spaceStarMap(panel)}
           <p class="online-note">As etapas espaciais clássicas continuam em 🏗️ Projetos &amp; Espaço;
           quando a agência abrir, elas viram conhecimento e ativos iniciais (nada é cobrado de novo).</p>`}
      ${panel.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}`;
    bindSubTabs();
    const found = $('space-found');
    if (found) found.onclick = () => worldAct(
      foundSpaceAgency(state, { name: $('space-agency-name').value }, Date.now()),
      'Agência espacial fundada! 🚀');
    return;
  }
  const eventHtml = panel.event ? `
    <div class="section-title">${escHtml(panel.event.name)}</div>
    <p class="stat-rows">${escHtml(panel.event.desc)}</p>
    <div class="panel-actions">${panel.event.options.map((option) =>
      `<button class="act-btn" data-space-event="${option.id}">${escHtml(option.label)}`
      + `${option.coins ? ` · 🪙 ${fmt(option.coins)}` : ''}</button>`).join('')}</div>` : '';
  const header = `
    <p class="stat-rows">🚀 <b>${escHtml(panel.agency.name)}</b> · ${panel.era.emoji} ${escHtml(panel.era.name)}
    · 👥 colonos: <b>${fmt(panel.populationTotal)}</b> em ${panel.colonies.length} colônia(s)
    · 🏅 prestígio espacial: <b>${fmt(panel.counters.prestige)}</b><br>
    💰 Orçamento 🪙 ${fmt(panel.agency.budgetPerDay)}/dia (privado ${Math.round(panel.agency.privateShare)}%)
    · manutenção 🪙 ${fmt(panel.upkeepPerDay)}/dia · funcionários agregados: ${fmt(panel.staff)}<br>
    📈 Finanças espaciais acumuladas: receita 🪙 ${fmt(panel.finance.revenue)} ·
    custos 🪙 ${fmt(panel.finance.costs)} · impostos coloniais 🪙 ${fmt(panel.finance.taxes)}</p>
    ${panel.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${eventHtml}`;
  let html = subTabs + header;
  if (spaceSubTab === 'mapa') {
    html += spaceStarMap(panel)
      + `<div class="section-title">🪐 Destinos</div>`
      + panel.destinations.map((dest) => worldCard(
        `${dest.emoji} ${escHtml(dest.name)}${dest.colony ? ` · ${escHtml(dest.colony.name)}` : ''}`,
        `${escHtml(dest.env)}<br>Potencial: ${escHtml(dest.potential)}<br>`
        + `Infraestrutura: ${escHtml(dest.infra)} · dificuldade ${dest.difficulty}/5 · distância ${dest.distance}<br>`
        + `Conhecimento: <b>${Math.floor(dest.explored.knowledge)}%</b> (${dest.explored.missions} missões)`
        + `${dest.reserveLeft ? ` · reserva mineral: <b>${fmt(dest.reserveLeft)}</b>` : ''}`
        + `${dest.colony ? `<br>👥 ${fmt(dest.colony.pop)} · 😊 ${Math.round(dest.colony.satisfaction)}% · ${escHtml(dest.colony.stage.name)}` : ''}`
        + `${dest.colonyGate.ok ? '' : `<br><span class="online-note">🔒 Colônia: ${escHtml(dest.colonyGate.error)}</span>`}`)).join('')
      + `<div class="section-title">🔭 Relatórios científicos</div>`
      + (panel.reports.slice(0, 6).map((r) => worldCard(escHtml(r.title),
          `${new Date(r.t).toLocaleString(getLanguage())} · ${escHtml(r.detail)}`)).join('')
        || '<p class="empty-note">Nenhum relatório ainda: conclua missões para gerar ciência.</p>');
  } else if (spaceSubTab === 'agencia') {
    html += `
      <div class="section-title">🏛️ Agência e orçamento</div>
      <label class="field-label">Nome</label>
      <input class="online-input" id="space-name" maxlength="40" value="${escHtml(panel.agency.name)}">
      <label class="field-label">Orçamento por dia (🪙)</label>
      <input class="online-input" id="space-budget" type="number" min="0" max="200000" value="${Math.round(panel.agency.budgetPerDay)}">
      <label class="field-label">Investimento privado (% do orçamento, máx. 60)</label>
      <input class="online-input" id="space-private" type="number" min="0" max="60" value="${Math.round(panel.agency.privateShare)}">
      <label class="field-label">Prioridade</label>
      <select class="online-input" id="space-priority">${Object.entries(SPACE_PRIORITIES).map(([id, p]) =>
        `<option value="${id}" ${panel.agency.priority === id ? 'selected' : ''}>${p.name} — ${escHtml(p.desc)}</option>`).join('')}</select>
      <div class="panel-actions"><button class="act-btn primary" id="space-agency-save">💾 Salvar agência</button></div>
      <p class="online-note">Orçamento maior acelera missões/pesquisa; privado reduz custo público,
      mas acima de 40% reduz satisfação colonial. Manutenção atual: 🪙 ${fmt(panel.upkeepPerDay)}/dia.</p>
      <div class="section-title">🏗️ Instalações (estruturas com níveis)</div>
      ${SPACE_FACILITIES.map((facility) => {
        const level = panel.agency.facilities[facility.id] || 0;
        const cost = Math.round(facility.baseCost * Math.pow(1.8, level));
        return worldCard(`${escHtml(facility.name)} · nível ${level}/5`,
          `${escHtml(facility.desc)}<br>Funcionários: ${facility.staff * Math.max(1, level)} · manutenção 🪙 ${fmt(facility.upkeepDay * level)}/dia`,
          level >= 5 ? '' : `<button data-space-facility="${facility.id}">Ampliar · 🪙 ${fmt(cost)}</button>`);
      }).join('')}
      <div class="section-title">🛰️ Ativos orbitais</div>
      <p class="stat-rows">Benefícios limitados aplicados à economia/ciência/logística/clima:
      comércio +${Math.round(panel.factors.trade * 100)}% · pesquisa +${Math.round(panel.factors.research * 100)}%
      · satisfação +${panel.factors.satisfaction} · ambiente +${panel.factors.env}.</p>
      ${SPACE_SATELLITES.map((sat) => worldCard(
        `${escHtml(sat.name)} · ${panel.satellites[sat.id] || 0} ativo(s)`,
        `${escHtml(sat.benefit)}<br>Era: ${WORLD_ERAS[sat.era].emoji} ${escHtml(WORLD_ERAS[sat.era].name)}`
        + ` · manutenção 🪙 ${fmt(sat.upkeepDay)}/dia cada${sat.revenueDay ? ` · receita até 🪙 ${fmt(sat.revenueDay)}/dia` : ''}`,
        `<button data-space-sat="${sat.id}">Lançar · 🪙 ${fmt(sat.cost)}</button>`)).join('')}
      <div class="section-title">🔬 Árvore tecnológica espacial</div>
      <p class="stat-rows">Pontos de ciência (mesmo pool): <b>${fmt(panel.tech.sciencePoints)}</b>
      ${panel.tech.active ? `· em andamento: <b>${escHtml(SPACE_TECHS.find((t) => t.id === panel.tech.active.id).name)}</b> (${Math.floor(panel.tech.active.progressHours)}h)` : ''}</p>
      ${SPACE_TECHS.map((tech) => {
        const done = panel.tech.done.includes(tech.id);
        const active = panel.tech.active && panel.tech.active.id === tech.id;
        return worldCard(`${done ? '✅' : active ? '⏳' : '🔬'} ${escHtml(tech.name)}`,
          `${escHtml(tech.effect)}<br>Era: ${WORLD_ERAS[tech.era].emoji} ${escHtml(WORLD_ERAS[tech.era].name)}`
          + `${tech.requires ? ` · requer ${escHtml(SPACE_TECHS.find((t) => t.id === tech.requires).name)}` : ''}`
          + ` · ${tech.points} pts + 🪙 ${fmt(tech.coins)} · ${tech.hours}h`,
          done || active ? '' : `<button data-space-tech="${tech.id}">Pesquisar</button>`);
      }).join('')}`;
  } else if (spaceSubTab === 'missoes') {
    const active = panel.missions.filter((m) => m.status === 'active');
    html += `
      <div class="section-title">🚀 Missões em andamento (${active.length})</div>
      ${active.map((m) => {
        const dest = SPACE_DESTINATIONS.find((d) => d.id === m.destId);
        return worldCard(`${escHtml(SPACE_MISSION_KINDS[m.kind].name)} → ${dest.emoji} ${escHtml(dest.name)}`,
          `Termina em ~${Math.max(0, Math.ceil((m.endsAt - now) / 3600000))}h de jogo`
          + `${m.delayed ? ' · ⏳ atraso administrativo (sem perdas)' : ''} · custo 🪙 ${fmt(m.cost)}`);
      }).join('') || '<p class="empty-note">Nenhuma missão ativa. Lance uma abaixo.</p>'}
      <div class="section-title">🧭 Lançar missão</div>
      <label class="field-label">Tipo</label>
      <select class="online-input" id="space-mission-kind">${Object.entries(SPACE_MISSION_KINDS).map(([id, k]) =>
        `<option value="${id}">${k.name} — ${escHtml(k.reward)}</option>`).join('')}</select>
      <label class="field-label">Destino</label>
      <select class="online-input" id="space-mission-dest">${panel.destinations.map((dest) =>
        `<option value="${dest.id}">${dest.emoji} ${escHtml(dest.name)}${dest.gate.ok ? '' : ' 🔒'}</option>`).join('')}</select>
      <p class="stat-rows" id="space-mission-quote"></p>
      <div class="panel-actions"><button class="act-btn primary" id="space-mission-start">🚀 Lançar missão</button></div>
      <p class="online-note">Risco é só administrativo (atraso ou custo extra ≤15%, mostrado na cotação):
      missão nunca falha nem perde carga. As 3 missões clássicas continuam no Painel do Império.</p>
      <div class="section-title">📜 Missões concluídas recentes</div>
      ${panel.missions.filter((m) => m.status === 'done').slice(-6).reverse().map((m) => {
        const dest = SPACE_DESTINATIONS.find((d) => d.id === m.destId);
        return worldCard(`✅ ${escHtml(SPACE_MISSION_KINDS[m.kind].name)} → ${dest.emoji} ${escHtml(dest.name)}`,
          `Custo 🪙 ${fmt(m.cost)}${m.extraCost ? ` + extra 🪙 ${fmt(m.extraCost)}` : ''}`);
      }).join('') || '<p class="empty-note">Nenhuma ainda.</p>'}`;
  } else if (spaceSubTab === 'colonias') {
    html += `<div class="section-title">🏙️ Colônias administráveis (${panel.colonies.length}/8)</div>`
      + panel.colonies.map((colony) => `
        ${worldCard(`${colony.dest.emoji} ${escHtml(colony.name)} · ${escHtml(colony.stage.name)}`,
          `👥 ${fmt(colony.pop)} colonos (moradia ${fmt(colony.housing)}) · 😊 satisfação ${Math.round(colony.satisfaction)}%`
          + ` · 🏥 saúde ${Math.round(colony.health)} · 🎓 educação ${Math.round(colony.education)}`
          + ` · 🎭 cultura ${Math.round(colony.culture)} · ⚖️ desigualdade ${Math.round(colony.inequality)}<br>`
          + `Especialização: ${escHtml(COLONY_SPECS[colony.spec].name)} · autonomia ${Math.round(colony.autonomy)}%`
          + ` · administração Nv. ${colony.adminLevel} · mineração Nv. ${colony.miningLevel}<br>`
          + `Estoques: 🌾 ${fmt(colony.stocks.alimentos)} · 💧 ${fmt(colony.stocks.agua)} · ⛏️ ${fmt(colony.stocks.minerais)}`
          + ` · ☄️ processados ${fmt(colony.stocks.processados)} · 📦 ${fmt(colony.stocks.goods)}`
          + ` · reserva do destino: ${fmt(colony.reserveLeft)}<br>`
          + `Caixa próprio 🪙 ${fmt(colony.balance)} · lucro/dia 🪙 ${fmt(colony.lastProfitDay)}`
          + ` · impostos pagos 🪙 ${fmt(colony.totalTaxes)}`
          + `${colony.crisis ? '<br>⚠️ <b>Escassez administrável</b>: envie suprimentos ou amplie produção (migração de retorno, sem apagamento).' : ''}`,
          `<button data-colony-upgrade="${colony.id}:habitacao">🏠 Habitação</button>
           <button data-colony-upgrade="${colony.id}:alimentos">🌱 Alimentos</button>
           <button data-colony-upgrade="${colony.id}:agua">💧 Água</button>
           <button data-colony-upgrade="${colony.id}:energia">⚡ Energia</button>
           <button data-colony-upgrade="${colony.id}:medicina">🏥 Medicina</button>
           <button data-colony-upgrade="${colony.id}:pesquisa">🔬 Pesquisa</button>
           <button data-colony-upgrade="${colony.id}:mineracao">⛏️ Mineração</button>
           <button data-colony-upgrade="${colony.id}:administracao">🏛️ Administração</button>`)}
        <label class="field-label">Especialização de ${escHtml(colony.name)}</label>
        <select class="online-input" data-colony-spec="${colony.id}">${Object.entries(COLONY_SPECS).map(([id, spec]) =>
          `<option value="${id}" ${colony.spec === id ? 'selected' : ''}>${spec.name} — ${escHtml(spec.desc)}</option>`).join('')}</select>
        <label class="field-label">Autonomia (%)</label>
        <input class="online-input" type="number" min="0" max="100" value="${Math.round(colony.autonomy)}" data-colony-autonomy="${colony.id}">`)
        .join('')
      + `<div class="section-title">🌱 Fundar nova colônia</div>
        <label class="field-label">Destino</label>
        <select class="online-input" id="space-colony-dest">${panel.destinations.filter((d) => d.colony).map((dest) =>
          `<option value="${dest.id}">${dest.emoji} ${escHtml(dest.name)}${dest.colony ? ' (já tem colônia)' : dest.colonyGate.ok ? '' : ' 🔒'}</option>`).join('')}</select>
        <label class="field-label">Nome</label>
        <input class="online-input" id="space-colony-name" maxlength="32" placeholder="Ex.: Nova Aurora">
        <div class="panel-actions"><button class="act-btn primary" id="space-colony-found">🏙️ Fundar colônia</button></div>
        <p class="online-note">Exige exploração prévia, tecnologia do destino e investimento alto;
        suprimentos reais saem do estoque terrestre. Evolução: base → posto → vila → cidade extraterrestre.</p>`;
  } else if (spaceSubTab === 'economia') {
    const endpointName = (id) => id === 'terra' ? '🌍 Terra'
      : escHtml((panel.colonies.find((c) => c.id === id) || {}).name || id);
    html += `
      <div class="section-title">🛣️ Rotas interplanetárias (${panel.routes.length}/24)</div>
      ${panel.routes.map((route) => worldCard(
        `${escHtml(SPACE_ROUTE_KINDS[route.kind].name)}: ${endpointName(route.from)} → ${endpointName(route.to)}`,
        `Distância ${route.distance} · capacidade ${route.capacity}/dia · movido ${fmt(route.totalMoved)}`
        + ` · custo acumulado 🪙 ${fmt(route.totalCost)} · lucro/dia 🪙 ${fmt(route.lastProfitDay)}`
        + `${route.bottleneck ? '<br>⚠️ <b>Gargalo</b>: demanda acima da capacidade.' : ''}`
        + `<br>Automação: ${route.auto ? 'ligada' : 'desligada'}`,
        `<button data-route-cap="${route.id}">+10 capacidade/dia</button>
         <button data-route-auto="${route.id}">${route.auto ? 'Pausar automação' : 'Retomar automação'}</button>
         <button data-route-del="${route.id}">Encerrar rota</button>`)).join('')
        || '<p class="empty-note">Nenhuma rota. Funde uma colônia e abra rotas de suprimentos/carga.</p>'}
      <div class="section-title">➕ Nova rota</div>
      <label class="field-label">Tipo</label>
      <select class="online-input" id="space-route-kind">${Object.entries(SPACE_ROUTE_KINDS).map(([id, k]) =>
        `<option value="${id}">${k.name} — ${escHtml(k.desc)}</option>`).join('')}</select>
      <label class="field-label">Origem</label>
      <select class="online-input" id="space-route-from"><option value="terra">🌍 Terra</option>
        ${panel.colonies.map((c) => `<option value="${c.id}">${c.dest.emoji} ${escHtml(c.name)}</option>`).join('')}</select>
      <label class="field-label">Destino</label>
      <select class="online-input" id="space-route-to">
        ${panel.colonies.map((c) => `<option value="${c.id}">${c.dest.emoji} ${escHtml(c.name)}</option>`).join('')}
        <option value="terra">🌍 Terra</option></select>
      <label class="field-label">Capacidade/dia</label>
      <input class="online-input" id="space-route-cap" type="number" min="1" max="200" value="30">
      <div class="panel-actions"><button class="act-btn primary" id="space-route-create">🛣️ Abrir rota</button></div>
      <div class="section-title">💱 Comércio interplanetário manual</div>
      <label class="field-label">Colônia</label>
      <select class="online-input" id="space-trade-colony">${panel.colonies.map((c) =>
        `<option value="${c.id}">${c.dest.emoji} ${escHtml(c.name)} (processados ${fmt(c.stocks.processados)})</option>`).join('')}</select>
      <label class="field-label">Quantidade</label>
      <input class="online-input" id="space-trade-qty" type="number" min="1" value="50">
      <div class="panel-actions">
        <button class="act-btn" id="space-trade-export">☄️ Vender processados p/ Terra</button>
        <button class="act-btn" id="space-trade-import">🌾 Comprar alimentos da Terra</button>
      </div>
      <p class="online-note">10 processados = 1 recurso extraterrestre no estoque mundial
      (mesma commodity do mercado/marketplace). Estoques só mudam de lugar — sem duplicação.</p>
      <div class="section-title">💼 Contratos com empresas abstratas</div>
      ${SPACE_COMPANIES.map((company) => {
        const active = panel.contracts.find((c) => c.companyId === company.id);
        return worldCard(escHtml(company.name),
          active ? `Ativo: 🪙 ${fmt(active.revenueDay)}/dia por ${Math.ceil(active.daysLeft)} dias.`
            : 'Investimento privado abstrato com prazo de 30 dias (receita limitada).',
          active ? '' : `<button data-space-contract="${company.id}">Assinar contrato</button>`);
      }).join('')}
      <div class="section-title">🤖 Gestão delegada (com limites)</div>
      <label class="online-check"><input type="checkbox" id="space-deleg-enabled" ${panel.delegation.enabled ? 'checked' : ''}>
        Ativar gestão delegada</label>
      <label class="online-check"><input type="checkbox" id="space-deleg-supply" ${panel.delegation.autoSupply ? 'checked' : ''}>
        Suprimento automático pelas rotas</label>
      <label class="online-check"><input type="checkbox" id="space-deleg-sell" ${panel.delegation.autoSell ? 'checked' : ''}>
        Vender excedente processado</label>
      <label class="field-label">Limite diário de venda delegada (🪙)</label>
      <input class="online-input" id="space-deleg-max" type="number" min="0" max="100000" value="${Math.round(panel.delegation.maxDailySpend)}">
      <div class="panel-actions"><button class="act-btn" id="space-deleg-save">Salvar delegação</button></div>
      <p class="online-note">Delegação nunca funda colônia, nunca gasta gemas e registra tudo no ledger.</p>`;
  } else if (spaceSubTab === 'governanca') {
    html += `
      <div class="section-title">⚖️ Governança interplanetária</div>
      <label class="field-label">Centralização × autonomia</label>
      <select class="online-input" id="space-gov-central">${Object.entries(SPACE_GOVERNANCE.centralizacao).map(([id, label]) =>
        `<option value="${id}" ${panel.governance.centralization === id ? 'selected' : ''}>${label}</option>`).join('')}</select>
      <label class="field-label">Regulação de mineração</label>
      <select class="online-input" id="space-gov-mining">${Object.entries(SPACE_GOVERNANCE.miningRegulation).map(([id, label]) =>
        `<option value="${id}" ${panel.governance.miningRegulation === id ? 'selected' : ''}>${label}</option>`).join('')}</select>
      <label class="field-label">Imposto espacial sobre receita colonial (%)</label>
      <input class="online-input" id="space-gov-tax" type="number" min="0" max="35" value="${Math.round(panel.governance.taxRate)}">
      <label class="field-label">Distribuição</label>
      <select class="online-input" id="space-gov-dist">
        <option value="necessidade" ${panel.governance.distribution === 'necessidade' ? 'selected' : ''}>Por necessidade</option>
        <option value="igualitaria" ${panel.governance.distribution === 'igualitaria' ? 'selected' : ''}>Igualitária (desigualdade −)</option>
        <option value="produtividade" ${panel.governance.distribution === 'produtividade' ? 'selected' : ''}>Por produtividade (desigualdade +)</option>
      </select>
      <div class="panel-actions"><button class="act-btn primary" id="space-gov-save">💾 Salvar governança</button></div>
      <p class="online-note">Consequências reais: imposto alto arrecada e reduz satisfação/atração;
      autonomia local aumenta satisfação e reduz imposto efetivo; mineração livre acelera e esgota reservas;
      preservação protege reservas e satisfação. Governos locais = autonomia por colônia (aba Colônias).
      Tratados e acordos entre impérios ficam na aba 🚀 Coop. espacial do painel Online (servidor).</p>
      <div class="section-title">🏙️ Relações entre colônias</div>
      ${panel.colonies.length > 1
        ? panel.colonies.map((c) => worldCard(`${c.dest.emoji} ${escHtml(c.name)}`,
            `Autonomia ${Math.round(c.autonomy)}% · satisfação ${Math.round(c.satisfaction)}% · `
            + `rotas ligadas: ${panel.routes.filter((r) => r.from === c.id || r.to === c.id).length}`)).join('')
        : '<p class="empty-note">Com 2+ colônias, rotas entre elas ligam economias e sociedades.</p>'}`;
  } else if (spaceSubTab === 'conquistas') {
    const spaceAchievements = ACHIEVEMENTS.filter((a) => a.metric.startsWith('space'));
    html += `<div class="section-title">🏆 Conquistas espaciais</div>
      <p class="stat-rows">Prestígio espacial: <b>${fmt(panel.counters.prestige)}</b> ·
      missões ${fmt(panel.counters.missionsDone)} · satélites ${fmt(panel.counters.satellitesLaunched)} ·
      minerado ${fmt(panel.counters.minedTotal)} · comércio 🪙 ${fmt(panel.counters.tradeVolume)}</p>`
      + spaceAchievements.map((achievement) => {
        const progress = achievementProgress(state, achievement, now);
        return worldCard(`${progress.claimed ? '✅' : progress.done ? '🎁' : '🏆'} ${escHtml(achievement.title)}`,
          `${escHtml(achievement.desc)} · ${fmt(progress.current)}/${fmt(progress.target)}`
          + ` · recompensa 🪙 ${fmt(achievement.rewardCoins)} + 💎 ${achievement.rewardGems}`,
          progress.done && !progress.claimed
            ? `<button data-space-achievement="${achievement.id}">Resgatar</button>` : '');
      }).join('');
  }
  body.innerHTML = html;
  bindSubTabs();
  body.querySelectorAll('[data-space-event]').forEach((btn) => {
    btn.onclick = () => worldAct(resolveSpaceEvent(state, btn.dataset.spaceEvent, Date.now()),
      'Evento espacial resolvido.');
  });
  const agencySave = $('space-agency-save');
  if (agencySave) agencySave.onclick = () => worldAct(setSpaceAgency(state, {
    name: $('space-name').value, budgetPerDay: Number($('space-budget').value),
    privateShare: Number($('space-private').value), priority: $('space-priority').value,
  }, Date.now()), 'Agência atualizada! 🏛️');
  body.querySelectorAll('[data-space-facility]').forEach((btn) => {
    btn.onclick = () => worldAct(upgradeSpaceFacility(state, btn.dataset.spaceFacility, Date.now()),
      'Instalação ampliada! 🏗️');
  });
  body.querySelectorAll('[data-space-sat]').forEach((btn) => {
    btn.onclick = () => worldAct(launchSatellite(state, btn.dataset.spaceSat, Date.now()),
      'Ativo orbital lançado! 🛰️');
  });
  body.querySelectorAll('[data-space-tech]').forEach((btn) => {
    btn.onclick = () => worldAct(startSpaceTech(state, btn.dataset.spaceTech, Date.now()),
      'Tecnologia espacial iniciada! 🔬');
  });
  const missionQuoteEl = $('space-mission-quote');
  const syncMissionQuote = () => {
    if (!missionQuoteEl) return;
    const quote = missionQuote(state, $('space-mission-kind').value,
      $('space-mission-dest').value, Date.now());
    missionQuoteEl.innerHTML = quote.ok
      ? `Cotação: 🪙 <b>${fmt(quote.cost)}</b> · ${quote.hours}h de jogo · `
        + `risco administrativo <b>${quote.riskPct}%</b> (atraso ou custo extra ≤15%).<br>${escHtml(quote.reward)}`
      : escHtml(quote.error || '');
  };
  if (missionQuoteEl) {
    $('space-mission-kind').onchange = syncMissionQuote;
    $('space-mission-dest').onchange = syncMissionQuote;
    syncMissionQuote();
    $('space-mission-start').onclick = () => worldAct(
      startSpaceMission13(state, $('space-mission-kind').value,
        $('space-mission-dest').value, Date.now()), 'Missão lançada! 🚀');
  }
  body.querySelectorAll('[data-colony-upgrade]').forEach((btn) => {
    btn.onclick = () => {
      const [colonyId, upgradeId] = btn.dataset.colonyUpgrade.split(':');
      worldAct(upgradeColony(state, colonyId, upgradeId, Date.now()), 'Colônia ampliada! 🏙️');
    };
  });
  body.querySelectorAll('[data-colony-spec]').forEach((select) => {
    select.onchange = () => worldAct(
      setColonyPolicy(state, select.dataset.colonySpec, { spec: select.value }, Date.now()),
      'Especialização atualizada.');
  });
  body.querySelectorAll('[data-colony-autonomy]').forEach((input) => {
    input.onchange = () => worldAct(
      setColonyPolicy(state, input.dataset.colonyAutonomy,
        { autonomy: Number(input.value) }, Date.now()), 'Autonomia atualizada.');
  });
  const colonyFound = $('space-colony-found');
  if (colonyFound) colonyFound.onclick = () => worldAct(
    foundColony(state, $('space-colony-dest').value,
      { name: $('space-colony-name').value }, Date.now()), 'Colônia fundada! 🏙️');
  const routeCreate = $('space-route-create');
  if (routeCreate) routeCreate.onclick = () => worldAct(createSpaceRoute(state, {
    kind: $('space-route-kind').value, from: $('space-route-from').value,
    to: $('space-route-to').value, capacity: Number($('space-route-cap').value),
  }, Date.now()), 'Rota aberta! 🛣️');
  body.querySelectorAll('[data-route-cap]').forEach((btn) => {
    btn.onclick = () => {
      const route = panel.routes.find((r) => r.id === btn.dataset.routeCap);
      worldAct(updateSpaceRoute(state, btn.dataset.routeCap,
        { capacity: (route ? route.capacity : 0) + 10 }, Date.now()), 'Capacidade ampliada.');
    };
  });
  body.querySelectorAll('[data-route-auto]').forEach((btn) => {
    btn.onclick = () => {
      const route = panel.routes.find((r) => r.id === btn.dataset.routeAuto);
      worldAct(updateSpaceRoute(state, btn.dataset.routeAuto,
        { auto: !(route && route.auto) }, Date.now()), 'Automação da rota atualizada.');
    };
  });
  body.querySelectorAll('[data-route-del]').forEach((btn) => {
    btn.onclick = () => worldAct(deleteSpaceRoute(state, btn.dataset.routeDel, Date.now()),
      'Rota encerrada (colônias preservadas).');
  });
  const tradeExport = $('space-trade-export');
  if (tradeExport) tradeExport.onclick = () => worldAct(spaceTrade(state, {
    colonyId: $('space-trade-colony').value, direction: 'export',
    qty: Number($('space-trade-qty').value) }, Date.now()), 'Comércio interplanetário feito! ☄️');
  const tradeImport = $('space-trade-import');
  if (tradeImport) tradeImport.onclick = () => worldAct(spaceTrade(state, {
    colonyId: $('space-trade-colony').value, direction: 'import',
    qty: Number($('space-trade-qty').value) }, Date.now()), 'Suprimentos enviados! 🌾');
  body.querySelectorAll('[data-space-contract]').forEach((btn) => {
    btn.onclick = () => worldAct(signSpaceContract(state, btn.dataset.spaceContract, Date.now()),
      'Contrato assinado! 💼');
  });
  const delegSave = $('space-deleg-save');
  if (delegSave) delegSave.onclick = () => worldAct(setSpaceDelegation(state, {
    enabled: $('space-deleg-enabled').checked, autoSupply: $('space-deleg-supply').checked,
    autoSell: $('space-deleg-sell').checked, maxDailySpend: Number($('space-deleg-max').value),
  }, Date.now()), 'Delegação atualizada.');
  const govSave = $('space-gov-save');
  if (govSave) govSave.onclick = () => worldAct(setSpaceGovernance(state, {
    centralization: $('space-gov-central').value, miningRegulation: $('space-gov-mining').value,
    taxRate: Number($('space-gov-tax').value), distribution: $('space-gov-dist').value,
  }, Date.now()), 'Governança atualizada! ⚖️');
  body.querySelectorAll('[data-space-achievement]').forEach((btn) => {
    btn.onclick = () => worldAct(claimAchievement(state, btn.dataset.spaceAchievement, Date.now()),
      'Conquista espacial resgatada! 🏆');
  });
}

// ---------- Fase 14: aba 🌌 Cósmico (offline, mapa cósmico) ----------
let cosmosSubTab = 'mapa';
const COSMOS_SUBTABS = [
  ['mapa', '🌌 Mapa cósmico'], ['mega', '🏗️ Megaprojetos'], ['energia', '⚡ Energia'],
  ['planetas', '🪐 Engenharia planetária'], ['interestelar', '✨ Interestelar'],
  ['governanca', '⚖️ Governança & sociedade'], ['conquistas', '🏆 Conquistas'],
];
function cosmosMapSvg(panel) {
  const stars = Array.from({ length: 80 }, (_, i) => {
    const x = ((i * 41) % 100); const y = ((i * 59) % 84);
    return `<circle cx="${x}" cy="${y}" r="${0.22 + (i % 3) * 0.13}" fill="#e7f5ff" opacity="0.8"/>`;
  }).join('');
  const origin = panel.systems[0];
  const lines = panel.systems.slice(1).map((sys) => {
    const explored = sys.state.explored;
    return `<line x1="${origin.x}" y1="${origin.y}" x2="${sys.x}" y2="${sys.y}" `
      + `stroke="${explored ? '#b197fc' : '#495057'}" stroke-width="0.7" `
      + `stroke-dasharray="1.6 1.2" opacity="0.9"><title>Rota p/ ${escHtml(sys.name)} `
      + `(distância ${sys.distance})</title></line>`;
  }).join('');
  const bodies = panel.systems.map((sys) => {
    const locked = !sys.gate.ok && sys.id !== 'origem';
    const colony = sys.colony;
    return `<g opacity="${locked ? 0.45 : 1}">
      <circle cx="${sys.x}" cy="${sys.y}" r="${colony ? 5 : 4}" fill="#1b2a4a"
        stroke="${colony ? '#ffd43b' : '#b197fc'}" stroke-width="${colony ? 1.4 : 0.8}"/>
      <text x="${sys.x}" y="${sys.y + 1.6}" font-size="4" text-anchor="middle">${sys.name.split(' ')[0]}</text>
      <text x="${sys.x}" y="${sys.y + 8.4}" font-size="2.9" text-anchor="middle" fill="#e7f5ff" font-weight="bold">${escHtml(sys.name.slice(2))}${locked ? ' 🔒' : ''}</text>
      <text x="${sys.x}" y="${sys.y + 11.6}" font-size="2.3" text-anchor="middle" fill="#d0bfff">${colony ? `${escHtml(colony.name)} · 👥 ${fmt(colony.pop)}` : sys.state.explored ? `explorado · distância ${sys.distance}` : sys.state.exploringDaysLeft > 0 ? `explorando (${Math.ceil(sys.state.exploringDaysLeft)}d)` : `distância ${sys.distance}`}</text></g>`;
  }).join('');
  const mega = Object.entries(panel.megastructures.reduce((acc, m) => {
    if (m.built) acc[m.id] = m.built; return acc;
  }, {})).length;
  return `<svg viewBox="0 0 100 84" style="width:100%;height:auto;background:linear-gradient(#070b1f,#1b1040 60%,#2b1a5e);border-radius:14px" role="img" aria-label="Mapa cósmico com sistemas estelares, colônias e rotas">
    ${stars}${lines}${bodies}
  </svg>
  <p class="online-note">Mapa cósmico vertical: anel dourado = colônia interestelar sua,
  linha roxa = sistema explorado, 🔒 = classificação insuficiente.
  Megaconstruções concluídas: <b>${mega}</b> tipos · alterne cidade 🏙️ / planeta 🌍 / sistema 🚀 / interestelar 🌌 pelas abas.</p>`;
}
function renderCosmos(body, now) {
  const panel = cosmosPanel(state, now);
  const subTabs = `<div class="online-tabs">${COSMOS_SUBTABS.map(([id, label]) =>
    `<button data-cosmos-tab="${id}" class="${cosmosSubTab === id ? 'active' : ''}">${label}</button>`).join('')}</div>`;
  const bindSubTabs = () => {
    body.querySelectorAll('[data-cosmos-tab]').forEach((btn) => {
      btn.onclick = () => { sfx.pop(); cosmosSubTab = btn.dataset.cosmosTab; renderWorld(); };
    });
  };
  const cls = panel.classification;
  const header = `
    <p class="stat-rows">🌌 <b>${escHtml(cls.current.name)}</b> · ${cls.score} pts
    ${cls.next ? `· próxima: ${escHtml(cls.next.name)} (${cls.next.min} pts)` : '· classificação máxima'}
    · 🏅 prestígio cósmico: <b>${fmt(panel.counters.prestige)}</b><br>
    <span class="online-note">${escHtml(cls.formula)} ${escHtml(cls.caps.join(' '))}</span><br>
    ${Object.entries(cls.capacities).map(([k, v]) =>
      `${escHtml(panel.capacityLabels[k])} <b>${Math.round(v)}</b>`).join(' · ')}<br>
    ⚡ Energia: produção <b>${fmt(panel.energy.production)}/dia</b> · consumo ${fmt(panel.energy.consumption)}/dia
    · perdas ${fmt(panel.energy.losses)}/dia · armazenado ${fmt(panel.energy.stored)}/${fmt(panel.energy.capacity)}
    ${panel.energy.shortageFactor < 0.95 ? `· ⚠️ <b>${Math.round(panel.energy.shortageFactor * 100)}% da demanda</b>` : ''}</p>
    ${panel.tips.map((tip) => `<p class="stat-rows">${escHtml(tip)}</p>`).join('')}
    ${panel.event ? `<div class="section-title">${escHtml(panel.event.name)}</div>
      <p class="stat-rows">${escHtml(panel.event.desc)}</p>
      <div class="panel-actions">${panel.event.options.map((option) =>
        `<button class="act-btn" data-cosmos-event="${option.id}">${escHtml(option.label)}${option.coins ? ` · 🪙 ${fmt(option.coins)}` : ''}</button>`).join('')}</div>` : ''}`;
  if (!panel.gate.ok) {
    body.innerHTML = subTabs + header
      + `<p class="stat-rows">🔒 ${escHtml(panel.gate.error)}</p>` + cosmosMapSvg(panel);
    bindSubTabs();
    return;
  }
  let html = subTabs + header;
  if (cosmosSubTab === 'mapa') {
    html += cosmosMapSvg(panel)
      + `<div class="section-title">✨ Sistemas estelares (fictícios, limitados)</div>`
      + panel.systems.map((sys) => worldCard(
        `${escHtml(sys.name)}${sys.colony ? ` · ${escHtml(sys.colony.name)}` : ''}`,
        `${escHtml(sys.planets)}<br>Recursos: ${escHtml(sys.resources)} · habitabilidade ${sys.habitability}%`
        + ` · distância ${sys.distance} · conhecimento ${Math.floor(sys.state.knowledge)}%`
        + `${sys.gate.ok ? '' : `<br><span class="online-note">🔒 ${escHtml(sys.gate.error)}</span>`}`,
        sys.id !== 'origem' && !sys.state.explored && sys.state.exploringDaysLeft <= 0
          ? `<button data-cosmos-explore="${sys.id}">Explorar sistema</button>` : '')).join('')
      + `<div class="section-title">⛏️ Recursos avançados & cadeias</div>`
      + panel.resources.map((r) => worldCard(`${escHtml(r.name)} · <b>${fmt(r.stock)}</b>`,
        `Origem: ${escHtml(r.origin)}<br>Uso: ${escHtml(r.use)} · preço de referência 🪙 ${fmt(r.price)}`,
        `<button data-cosmos-sell="${r.id}">Vender 10</button>`)).join('')
      + panel.recipes.map((recipe) => worldCard(escHtml(recipe.name),
        `${Object.entries(recipe.inputs).map(([k, v]) => `${v} ${k}`).join(' + ')} → `
        + `${Object.entries(recipe.outputs).map(([k, v]) => `${v} ${k}`).join(' + ')} (perda de processo)`,
        `<button data-cosmos-recipe="${recipe.id}">Converter 1 lote</button>
         <button data-cosmos-recipe10="${recipe.id}">×10</button>`)).join('');
  } else if (cosmosSubTab === 'mega') {
    html += `<div class="section-title">🏗️ Megaprojetos em andamento (${panel.megaprojects.length})</div>`
      + (panel.megaprojects.map((p) => worldCard(
        `${escHtml(p.def.name)} · etapa ${p.stage}/${p.def.stages} · ${p.progressPct}%`,
        `Estado: <b>${p.status === 'active' ? 'em obra' : p.status === 'awaiting' ? 'aguardando financiamento' : 'suspenso'}</b>`
        + ` · prioridade ${p.priority} · participantes ${p.participants} cidades/colônias`
        + ` · gasto 🪙 ${fmt(p.spentCoins)}<br>Próxima etapa: 🪙 ${fmt(p.stageCost.coins)} + `
        + `${Object.entries(p.stageCost.materials).map(([k, v]) => `${v} ${k}`).join(', ')}`
        + `<br>Benefício: ${escHtml(p.def.benefit)} · manutenção futura 🪙 ${fmt(p.def.upkeepDay)}/dia`
        + ` · energia ${p.def.energyUse}/dia · funcionários ${fmt(p.def.staff)}`,
        `${p.status === 'awaiting' ? `<button data-mega-fund="${p.id}">Financiar etapa</button>` : ''}
         ${p.status === 'active' ? `<button data-mega-suspend="${p.id}">Suspender</button>` : ''}
         ${p.status === 'suspended' ? `<button data-mega-resume="${p.id}">Retomar</button>` : ''}
         <button data-mega-priority="${p.id}">Prioridade +</button>
         <button data-mega-cancel="${p.id}">Cancelar</button>`)).join('')
        || '<p class="empty-note">Nenhum megaprojeto em obra. Inicie um abaixo.</p>')
      + `<p class="online-note">Regras: suspender preserva progresso; cancelar não devolve moedas gastas,
        mas devolve os materiais ainda não construídos da etapa atual.</p>`
      + `<div class="section-title">🌌 Megaconstruções disponíveis</div>`
      + panel.megastructures.map((m) => worldCard(
        `${escHtml(m.name)} · ${m.built} concluída(s)${m.coop ? ' · 🤝 cooperação' : ''}`,
        `${escHtml(m.benefit)}<br>Capacidade: ${escHtml(m.capacity)} · ${m.stages} etapas de ${m.stageHours}h`
        + ` · total 🪙 ${fmt(m.coins)} + ${Object.entries(m.materials).map(([k, v]) => `${v} ${k}`).join(', ')}`
        + `<br>Manutenção 🪙 ${fmt(m.upkeepDay)}/dia · energia ${m.energyUse}/dia · funcionários ${fmt(m.staff)}`
        + `${m.gate.ok ? '' : `<br><span class="online-note">🔒 ${escHtml(m.gate.error)}</span>`}`,
        `<button data-mega-start="${m.id}">Iniciar megaprojeto</button>`)).join('');
  } else if (cosmosSubTab === 'energia') {
    html += `<div class="section-title">⚡ Economia energética cósmica</div>
      <p class="stat-rows">Produção <b>${fmt(panel.energy.production)}/dia</b> · consumo ${fmt(panel.energy.consumption)}/dia
      · perdas ${fmt(panel.energy.losses)}/dia (${Math.round(panel.energy.lossRate * 100)}%)
      · saldo ${fmt(panel.energy.net)}/dia · armazenado ${fmt(panel.energy.stored)}/${fmt(panel.energy.capacity)}<br>
      Falta de energia reduz operações proporcionalmente (mínimo 40%) — nunca colapso punitivo.</p>`
      + panel.energy.sources.map((src) => worldCard(
        `${escHtml(src.name)} · ${src.count} ativa(s)`,
        `${escHtml(src.desc)}<br>${src.production ? `Produção ${src.production}/dia · ` : ''}`
        + `${src.storage ? `Armazenamento +${fmt(src.storage)} · ` : ''}manutenção 🪙 ${fmt(src.upkeepDay)}/dia`
        + ` · materiais: ${Object.entries(src.materials).map(([k, v]) => `${v} ${k}`).join(', ')}`
        + `${src.gate.ok ? '' : `<br><span class="online-note">🔒 ${escHtml(src.gate.error)}</span>`}`,
        `<button data-energy-build="${src.id}">Construir · 🪙 ${fmt(src.coins)}</button>`)).join('');
  } else if (cosmosSubTab === 'planetas') {
    html += `<div class="section-title">🪐 Engenharia planetária em andamento</div>`
      + (panel.terraform.map((t) => worldCard(
        `${escHtml(t.def.name)} → ${escHtml(t.targetName)} · ${Math.floor(t.progress)}%`,
        `${escHtml(t.def.desc)}<br>Estado: ${t.status} · habitabilidade +${t.def.habitability} ao concluir`
        + `${t.def.irreversible ? ' · ⚠️ irreversível (confirmado)' : ' · reversível parcialmente'}`,
        `${t.status === 'active' ? `<button data-terra-suspend="${t.id}">Suspender</button>` : ''}
         ${t.status === 'suspended' ? `<button data-terra-resume="${t.id}">Retomar</button>` : ''}
         ${!t.def.irreversible && t.status !== 'done' ? `<button data-terra-reverse="${t.id}">Reverter 25%</button>` : ''}`)).join('')
        || '<p class="empty-note">Nenhum projeto planetário. Transformações são graduais, em dias de simulação.</p>')
      + `<div class="section-title">🌱 Novo projeto planetário</div>
        <label class="field-label">Tipo</label>
        <select class="online-input" id="cosmos-terra-type">${panel.terraformTypes.map((t) =>
          `<option value="${t.id}">${t.name} — 🪙 ${fmt(t.coins)} · ${t.days} dias${t.irreversible ? ' · ⚠️ IRREVERSÍVEL' : ''}</option>`).join('')}</select>
        <label class="field-label">Destino (colônia ou sistema explorado)</label>
        <select class="online-input" id="cosmos-terra-target">
          ${panel.destinations.map((d) => `<option value="${d.id}">${d.emoji} ${escHtml(d.name)}</option>`).join('')}
          ${panel.systems.filter((s) => s.id !== 'origem').map((s) =>
            `<option value="${s.id}">${escHtml(s.name)}</option>`).join('')}
        </select>
        <label class="online-check"><input type="checkbox" id="cosmos-terra-confirm">
          Confirmo explicitamente projetos irreversíveis</label>
        <div class="panel-actions"><button class="act-btn primary" id="cosmos-terra-start">🪐 Iniciar engenharia planetária</button></div>
        <p class="online-note">Sem a confirmação acima, projeto irreversível não começa. Custos, limites,
        riscos e consequências aparecem no cartão do projeto; progresso é gradual.</p>`;
  } else if (cosmosSubTab === 'interestelar') {
    html += `<div class="section-title">✨ Colônias distantes (${panel.distantColonies.length}/10)</div>`
      + (panel.distantColonies.map((c) => worldCard(
        `${escHtml(c.system.name)} · ${escHtml(c.name)}`,
        `👥 ${fmt(c.pop)} · 😊 ${Math.round(c.satisfaction)}% · cultura ${escHtml(c.culture)}`
        + ` · autonomia ${Math.round(c.autonomy)}% · 🎓 ${Math.round(c.education)}`
        + ` · ⚖️ desigualdade ${Math.round(c.inequality)}<br>Caixa 🪙 ${fmt(c.balance)}`
        + ` · estoque exportável ${fmt(c.stock)} · distância ${c.system.distance}`)).join('')
        || '<p class="empty-note">Nenhuma colônia interestelar. Explore um sistema e funde (classificação exigida).</p>')
      + `<div class="section-title">🌱 Fundar colônia distante</div>
        <label class="field-label">Sistema explorado</label>
        <select class="online-input" id="cosmos-distant-system">${panel.systems.filter((s) => s.id !== 'origem').map((s) =>
          `<option value="${s.id}">${escHtml(s.name)}${s.state.explored ? '' : ' 🔒 não explorado'}${s.colony ? ' (já tem colônia)' : ''}</option>`).join('')}</select>
        <label class="field-label">Nome</label>
        <input class="online-input" id="cosmos-distant-name" maxlength="32" placeholder="Ex.: Nova Serena">
        <div class="panel-actions"><button class="act-btn primary" id="cosmos-distant-found">✨ Fundar colônia distante</button></div>
        <div class="section-title">🧭 Rotas interestelares (${panel.interstellarRoutes.length}/12)</div>`
      + (panel.interstellarRoutes.map((r) => worldCard(
        `🌍 Origem → ${escHtml(r.colony ? r.colony.name : r.colonyId)}`,
        `Capacidade ${r.capacity}/dia · movido ${fmt(r.totalMoved)} · custo 🪙 ${fmt(r.totalCost)}`
        + `${r.bottleneck ? '<br>⚠️ <b>Gargalo</b>: estoque acima da capacidade.' : ''}`)).join('')
        || '<p class="empty-note">Nenhuma rota interestelar.</p>')
      + `<label class="field-label">Colônia distante</label>
        <select class="online-input" id="cosmos-route-colony">${panel.distantColonies.map((c) =>
          `<option value="${c.id}">${escHtml(c.name)}</option>`).join('')}</select>
        <label class="field-label">Capacidade/dia</label>
        <input class="online-input" id="cosmos-route-cap" type="number" min="1" max="200" value="30">
        <div class="panel-actions"><button class="act-btn" id="cosmos-route-create">🧭 Abrir rota interestelar</button></div>
        <p class="online-note">Distância afeta tempo, comunicação e custo. Expansão tem tetos rígidos:
        4 colônias distantes e 12 rotas — nunca ilimitada.</p>
        <div class="section-title">🔭 Descobertas de longo prazo</div>
        <p class="stat-rows">Pontos de ciência: <b>${fmt(panel.discoveries.sciencePoints)}</b>
        ${panel.discoveries.active ? `· em andamento: <b>${escHtml(panel.discoveries.active.def.name)}</b> (${Math.floor(panel.discoveries.active.progressDays)}/${panel.discoveries.active.def.days} dias)` : ''}</p>`
      + panel.discoveries.catalog.map((d) => {
        const done = panel.discoveries.done.includes(d.id);
        const active = panel.discoveries.active && panel.discoveries.active.id === d.id;
        return worldCard(`${done ? '✅' : active ? '⏳' : '🔭'} ${escHtml(d.name)}`,
          `${escHtml(d.effect)}<br>${d.points} pts + 🪙 ${fmt(d.coins)} · ${d.days} dias`,
          done || active ? '' : `<button data-cosmos-discovery="${d.id}">Pesquisar</button>`);
      }).join('');
  } else if (cosmosSubTab === 'governanca') {
    const soc = panel.society;
    html += `<div class="section-title">⚖️ Governança interestelar</div>
      <label class="field-label">Modelo administrativo</label>
      <select class="online-input" id="cosmos-gov-model">${Object.entries(COSMOS_GOV_MODELS).map(([id, m]) =>
        `<option value="${id}" ${panel.governance.model === id ? 'selected' : ''}>${m.name} — ${escHtml(m.desc)}</option>`).join('')}</select>
      <label class="field-label">Imposto cósmico (%)</label>
      <input class="online-input" id="cosmos-gov-tax" type="number" min="0" max="35" value="${Math.round(panel.governance.taxRate)}">
      <label class="field-label">Orçamento regional — Terra / Colônias / Interestelar (%)</label>
      <div class="online-row">
        <input class="online-input" id="cosmos-budget-terra" type="number" value="${Math.round(panel.governance.regionalBudget.terra)}">
        <input class="online-input" id="cosmos-budget-colonias" type="number" value="${Math.round(panel.governance.regionalBudget.colonias)}">
        <input class="online-input" id="cosmos-budget-interestelar" type="number" value="${Math.round(panel.governance.regionalBudget.interestelar)}">
      </div>
      <label class="field-label">Legislação — mineração / ambiente / comércio</label>
      <div class="online-row">
        <select class="online-input" id="cosmos-law-mineracao">
          ${['livre', 'regulada', 'preservacao'].map((v) => `<option value="${v}" ${panel.governance.legislation.mineracao === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select class="online-input" id="cosmos-law-ambiente">
          ${['protecao', 'equilibrio', 'exploracao'].map((v) => `<option value="${v}" ${panel.governance.legislation.ambiente === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select class="online-input" id="cosmos-law-comercio">
          ${['aberto', 'protecionista', 'livre'].map((v) => `<option value="${v}" ${panel.governance.legislation.comercio === v ? 'selected' : ''}>${v}</option>`).join('')}</select>
      </div>
      <div class="panel-actions"><button class="act-btn primary" id="cosmos-gov-save">💾 Salvar governança</button></div>
      <div class="section-title">👥 Sociedade interestelar</div>
      <p class="stat-rows">População fora da Terra: <b>${fmt(soc.population)}</b> em ${soc.groups} região(ões)
      · 😊 ${Math.round(soc.satisfaction)}% · autonomia ${Math.round(soc.autonomy)}%
      · 🎓 ${Math.round(soc.education)} · ⚖️ desigualdade ${Math.round(soc.inequality)}
      · diversidade cultural ${soc.diversity} · diferença regional ${Math.round(soc.regionalGap)} pts<br>
      Complexidade administrativa: <b>${soc.adminLoad}/${soc.adminCapacity}</b>
      ${soc.adminOverload ? '⚠️ <b>sobrecarga</b>: recrute gestores/estruturas' : '✅ sob controle'}
      · estabilidade ${Math.round(soc.stability)}%</p>
      <div class="section-title">🤖 Automação cósmica (limites seus)</div>
      <label class="online-check"><input type="checkbox" id="cosmos-auto-enabled" ${panel.automation.enabled ? 'checked' : ''}> Ativar automação cósmica</label>
      ${Object.entries(COSMOS_AUTOMATION_DOMAINS).map(([id, label]) =>
        `<label class="online-check"><input type="checkbox" data-cosmos-auto-domain="${id}" ${panel.automation.domains[id] ? 'checked' : ''}> ${label}</label>`).join('')}
      <label class="field-label">Teto diário de gasto (🪙)</label>
      <input class="online-input" id="cosmos-auto-max" type="number" min="0" value="${Math.round(panel.automation.maxDailySpend)}">
      <label class="field-label">Reserva mínima intocável (🪙)</label>
      <input class="online-input" id="cosmos-auto-reserve" type="number" min="0" value="${Math.round(panel.automation.reserveCoins)}">
      <div class="panel-actions"><button class="act-btn" id="cosmos-auto-save">Salvar automação</button></div>
      <p class="online-note">Automação nunca gasta gemas, nunca funda colônia/megaprojeto e nunca decide estratégia.
      Gasto hoje: 🪙 ${fmt(panel.automation.spentToday)}.</p>
      ${panel.automation.bottlenecks.map((b) => `<p class="stat-rows">🔎 ${escHtml(b)}</p>`).join('')}
      ${panel.automation.history.slice(0, 6).map((h) =>
        `<p class="online-note">${new Date(h.t).toLocaleString(getLanguage())} · ${escHtml(h.text)}</p>`).join('')}
      <div class="section-title">🤝 Diplomacia interestelar (simuladas rotuladas)</div>
      ${panel.agreements.filter((a) => a.status === 'active').map((a) => worldCard(
        `${escHtml(a.kind)} · ${escHtml(a.partner)}`, 'Acordo ativo com histórico e consequências persistentes.',
        `<button data-cosmos-agreement-end="${a.id}">Encerrar</button>`)).join('')
        || '<p class="empty-note">Nenhum acordo interestelar ativo. Cooperação entre jogadores reais: aba 🌌 Coop. cósmica no Online.</p>'}
      <label class="field-label">Parceira simulada</label>
      <select class="online-input" id="cosmos-agreement-partner">${panel.partners.map((p) =>
        `<option value="${escHtml(p)}">${escHtml(p)}</option>`).join('')}</select>
      <label class="field-label">Tipo</label>
      <select class="online-input" id="cosmos-agreement-kind">
        <option value="alianca_interestelar">🤝 Aliança interestelar</option>
        <option value="tratado_economico">💰 Tratado econômico</option>
        <option value="cooperacao_cientifica">🔬 Cooperação científica</option>
        <option value="exploracao_conjunta">🧭 Exploração conjunta</option>
        <option value="disputa_comercial">⚖️ Disputa comercial (mediação abstrata)</option>
      </select>
      <div class="panel-actions"><button class="act-btn" id="cosmos-agreement-propose">Propor acordo</button></div>`;
  } else if (cosmosSubTab === 'conquistas') {
    const cosmosAchievements = ACHIEVEMENTS.filter((a) => a.metric.startsWith('cosmos'));
    html += `<div class="section-title">🏆 Legado cósmico</div>
      <p class="stat-rows">Classificação: <b>${escHtml(cls.current.name)}</b> (${cls.score} pts)
      · prestígio cósmico ${fmt(panel.counters.prestige)}
      · megaconstruções ${fmt(panel.counters.megaBuilt)}
      · planetas transformados ${fmt(panel.counters.terraformed)}
      · sistemas explorados ${fmt(panel.counters.systemsExplored)}</p>`
      + panel.classes.map((c, i) => worldCard(
        `${i <= cls.index ? '✅' : '🔒'} ${escHtml(c.name)} · ${c.min} pts`,
        escHtml(c.unlocks))).join('')
      + cosmosAchievements.map((achievement) => {
        const progress = achievementProgress(state, achievement, now);
        return worldCard(`${progress.claimed ? '✅' : progress.done ? '🎁' : '🏆'} ${escHtml(achievement.title)}`,
          `${escHtml(achievement.desc)} · ${fmt(progress.current)}/${fmt(progress.target)}`
          + ` · recompensa 🪙 ${fmt(achievement.rewardCoins)} + 💎 ${achievement.rewardGems}`,
          progress.done && !progress.claimed
            ? `<button data-cosmos-achievement="${achievement.id}">Resgatar</button>` : '');
      }).join('')
      + `<div class="section-title">📜 Histórico de classificação</div>`
      + (panel.classHistory.map((h) => worldCard(
          escHtml(panel.classes[h.index].name),
          `${new Date(h.at).toLocaleString(getLanguage())} · ${h.score} pts`)).join('')
        || '<p class="empty-note">Suba de classificação para registrar o legado.</p>');
  }
  body.innerHTML = html;
  bindSubTabs();
  const bind = (selector, fn) => body.querySelectorAll(selector).forEach((btn) => {
    btn.onclick = () => fn(btn);
  });
  bind('[data-cosmos-event]', (btn) => worldAct(
    resolveCosmosEvent(state, btn.dataset.cosmosEvent, Date.now()), 'Evento cósmico resolvido.'));
  bind('[data-cosmos-explore]', (btn) => worldAct(
    exploreStarSystem(state, btn.dataset.cosmosExplore, Date.now()), 'Exploração interestelar iniciada! ✨'));
  bind('[data-cosmos-sell]', (btn) => worldAct(
    sellCosmosResource(state, btn.dataset.cosmosSell, 10, Date.now()), 'Recurso vendido.'));
  bind('[data-cosmos-recipe]', (btn) => worldAct(
    convertCosmosResource(state, btn.dataset.cosmosRecipe, 1, Date.now()), 'Conversão feita.'));
  bind('[data-cosmos-recipe10]', (btn) => worldAct(
    convertCosmosResource(state, btn.dataset.cosmosRecipe10, 10, Date.now()), 'Conversão ×10 feita.'));
  bind('[data-mega-start]', (btn) => worldAct(
    startMegaproject(state, btn.dataset.megaStart, Date.now()), 'Megaprojeto iniciado! 🌌'));
  bind('[data-mega-fund]', (btn) => worldAct(
    fundMegaprojectStage(state, btn.dataset.megaFund, Date.now()), 'Etapa financiada! 🏗️'));
  bind('[data-mega-suspend]', (btn) => worldAct(
    setMegaprojectStatus(state, btn.dataset.megaSuspend, 'suspend', Date.now()), 'Megaprojeto suspenso.'));
  bind('[data-mega-resume]', (btn) => worldAct(
    setMegaprojectStatus(state, btn.dataset.megaResume, 'resume', Date.now()), 'Megaprojeto retomado.'));
  bind('[data-mega-cancel]', (btn) => worldAct(
    setMegaprojectStatus(state, btn.dataset.megaCancel, 'cancel', Date.now()), 'Megaprojeto cancelado.'));
  bind('[data-mega-priority]', (btn) => {
    const project = panel.megaprojects.find((p) => p.id === btn.dataset.megaPriority);
    worldAct(reorderMegaproject(state, btn.dataset.megaPriority,
      Math.min(9, (project ? project.priority : 5) + 1), Date.now()), 'Prioridade atualizada.');
  });
  bind('[data-energy-build]', (btn) => worldAct(
    buildEnergySource(state, btn.dataset.energyBuild, Date.now()), 'Energia avançada construída! ⚡'));
  bind('[data-terra-suspend]', (btn) => worldAct(
    setTerraformStatus(state, btn.dataset.terraSuspend, 'suspend', Date.now()), 'Projeto suspenso.'));
  bind('[data-terra-resume]', (btn) => worldAct(
    setTerraformStatus(state, btn.dataset.terraResume, 'resume', Date.now()), 'Projeto retomado.'));
  bind('[data-terra-reverse]', (btn) => worldAct(
    setTerraformStatus(state, btn.dataset.terraReverse, 'reverse', Date.now()), 'Reversão parcial aplicada.'));
  bind('[data-cosmos-discovery]', (btn) => worldAct(
    startCosmosDiscovery(state, btn.dataset.cosmosDiscovery, Date.now()), 'Descoberta iniciada! 🔭'));
  bind('[data-cosmos-agreement-end]', (btn) => worldAct(
    endCosmosAgreement(state, btn.dataset.cosmosAgreementEnd, Date.now()), 'Acordo encerrado.'));
  bind('[data-cosmos-achievement]', (btn) => worldAct(
    claimAchievement(state, btn.dataset.cosmosAchievement, Date.now()), 'Conquista cósmica resgatada! 🏆'));
  const terraStart = $('cosmos-terra-start');
  if (terraStart) terraStart.onclick = () => worldAct(startTerraform(state,
    $('cosmos-terra-type').value, $('cosmos-terra-target').value,
    { confirm: $('cosmos-terra-confirm').checked }, Date.now()),
    'Engenharia planetária iniciada! 🪐');
  const distantFound = $('cosmos-distant-found');
  if (distantFound) distantFound.onclick = () => worldAct(foundDistantColony(state,
    $('cosmos-distant-system').value, { name: $('cosmos-distant-name').value }, Date.now()),
    'Colônia interestelar fundada! ✨');
  const routeCreate = $('cosmos-route-create');
  if (routeCreate) routeCreate.onclick = () => worldAct(createInterstellarRoute(state,
    $('cosmos-route-colony').value, Number($('cosmos-route-cap').value), Date.now()),
    'Rota interestelar aberta! 🧭');
  const govSave = $('cosmos-gov-save');
  if (govSave) govSave.onclick = () => worldAct(setCosmosGovernance(state, {
    model: $('cosmos-gov-model').value, taxRate: Number($('cosmos-gov-tax').value),
    regionalBudget: { terra: Number($('cosmos-budget-terra').value),
      colonias: Number($('cosmos-budget-colonias').value),
      interestelar: Number($('cosmos-budget-interestelar').value) },
    legislation: { mineracao: $('cosmos-law-mineracao').value,
      ambiente: $('cosmos-law-ambiente').value,
      comercio: $('cosmos-law-comercio').value },
  }, Date.now()), 'Governança cósmica atualizada! ⚖️');
  const autoSave = $('cosmos-auto-save');
  if (autoSave) autoSave.onclick = () => {
    const domains = {};
    body.querySelectorAll('[data-cosmos-auto-domain]').forEach((input) => {
      domains[input.dataset.cosmosAutoDomain] = input.checked;
    });
    worldAct(setCosmosAutomation(state, {
      enabled: $('cosmos-auto-enabled').checked,
      maxDailySpend: Number($('cosmos-auto-max').value),
      reserveCoins: Number($('cosmos-auto-reserve').value), domains,
    }, Date.now()), 'Automação cósmica atualizada.');
  };
  const agreementPropose = $('cosmos-agreement-propose');
  if (agreementPropose) agreementPropose.onclick = () => worldAct(proposeCosmosAgreement(state,
    $('cosmos-agreement-partner').value, $('cosmos-agreement-kind').value, Date.now()),
    'Proposta enviada.');
}


// ---------- Loop principal ----------
let lastHud = 0;
let lastSave = 0;
let lastFrame = 0;
function loop(timeMs) {
  const cfg = settings();
  // Fase 29: perfil adaptativo (dispositivo + escolha do jogador)
  // limita quadros/HUD sem mudar regras nem economia.
  const profile29 = con29Profile(state, Date.now(), {
    hardwareConcurrency: navigator.hardwareConcurrency,
    deviceMemory: navigator.deviceMemory });
  const minFrameMs = cfg.batterySaver ? 66
    : Math.max(cfg.quality === 'baixa' ? 33 : 0, profile29.frameMs);
  if (minFrameMs && timeMs - lastFrame < minFrameMs) { requestAnimationFrame(loop); return; }
  lastFrame = timeMs;
  const now = Date.now();
  accrue(state, now);
  drawScene(ctx, { width: canvas._w || 390, height: canvas._h || 700 }, state, camera, {
    now, timeMs, selectedId, quality: cfg.quality, animations: cfg.animations && !cfg.batterySaver,
    ghost: placing ? { type: placing.type, x: placing.x, y: placing.y, valid: placing.valid, rotation: placing.rotation || 0 } : null,
    highlight: placing ? intelHighlight : null,
  });
  if (now - lastHud > profile29.hudMs) { lastHud = now; if ($('title').classList.contains('hidden')) { updateHUD(); checkCrisis(); checkNarrative(); checkIntelEvent(); checkWorldEra(); } }
  if (now - lastSave > 5000) { lastSave = now; if (!isDemo()) save(); }
  requestAnimationFrame(loop);
}

document.addEventListener('pointerdown', () => { if (settings().music) { try { audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)(); audioCtx.resume(); } catch (e) {} startMusic(); } }, { once: true });
load();
applySettings();
resize();
window.addEventListener('resize', resize);
centerCamera();
refreshTitle();
if (isDemo()) $('title').classList.add('hidden');
updateHUD();
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('beforeunload', save);
requestAnimationFrame(loop);
