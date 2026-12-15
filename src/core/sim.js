// City Empire — núcleo de simulação/economia (puro, sem DOM/Canvas, testável)
// Fase 1 preservada + Fase 2: regiões, economia avançada, cadeia produtiva,
// população por classes/necessidades, gestores, serviços, ambiente/crises,
// missões diárias/semanais, conquistas e eventos locais.
import {
  BALANCE, BUILDINGS, MISSIONS, REGIONS, SPECIALIZATIONS, SPECIALIZATION_OPTIONS,
  MANAGER_RARITIES, MANAGER_TEMPLATES, CRISES, PERIOD_MISSION_TEMPLATES,
  ACHIEVEMENTS, LOCAL_EVENTS, EVENT_STAGES,
  CITY_SPECIALIZATIONS, CITY_THEMES, DIFFICULTIES, POLICIES, CHARACTERS,
  NARRATIVE_EVENTS, SPACE_MISSIONS, TRADE_RESOURCES,
} from '../data/buildings.js';
// Fase 8: inteligência determinística offline (assistente/economia/automação).
// Import circular controlado: intel.js só chama funções daqui em tempo de
// execução (nunca na carga do módulo), e vice-versa.
import {
  ensureIntel, intelNormalizeCityFields, intelEconomyFactors,
  intelCityTick, intelEmpireTick, intelOffline, intelPolicyBefore,
  intelRecordPolicy,
} from './intel.js';
// Fase 9: civilizações, eras e mundo (import circular controlado, só
// chamadas em tempo de execução — mesmo padrão da Fase 8).
import {
  ensureWorld, worldFactors, worldBuildingGate, worldBuildCostMult,
  worldEmpireTick, worldOffline, worldRecordHistory,
} from './world.js';
// Fase 13: programa espacial/colônias (import circular controlado, só
// chamadas em tempo de execução — mesmo padrão das Fases 8/9).
import {
  ensureSpace, spaceEmpireTick, spaceOffline, spaceMetric,
} from './space.js';
// Fase 14: megaconstruções/engenharia planetária/interestelar (mesmo
// padrão de import circular controlado das Fases 8/9/13).
import {
  ensureCosmos, cosmosEmpireTick, cosmosOffline, cosmosMetric,
} from './cosmos.js';
// Fase 15: civilizações autônomas offline (mesmo padrão de import circular).
import {
  ensureCivilizations, civEmpireTick, civOffline, civMetric,
} from './civilizations.js';
// Fase 16: ecossistemas/biodiversidade/clima offline (mesmo padrão).
import {
  ensureEcosystems, ecoEmpireTick, ecoOffline, ecoMetric,
} from './ecosystems.js';
// Fase 17: sociedade avançada/cultura/desenvolvimento humano (mesmo padrão).
import {
  ensureHuman, humanEmpireTick, humanOffline, humanMetric,
} from './human.js';
// Fase 18: tecnologias do futuro/transformação das civilizações (mesmo padrão).
import {
  ensureFuture, futureEmpireTick, futureOffline, futureMetric,
} from './future.js';
// Fase 19: universo vivo/história dinâmica/consolidação (mesmo padrão).
import {
  ensureUniverse, universeEmpireTick, universeOffline, universeMetric,
} from './universe.js';
// Fase 20: expansão cósmica integrada (mesmo padrão de import circular).
import {
  ensureExpansion, expansionEmpireTick, expansionOffline, expansionMetric,
} from './expansion.js';
// Fase 21: civilizações ultraavançadas/pós-planetárias (mesmo padrão).
import {
  ensurePostPlanetary, postEmpireTick, postOffline, postMetric,
} from './postplanetary.js';
// Fase 22: megaconstruções cósmicas/escala astronômica (mesmo padrão).
import {
  ensureMega22, mega22EmpireTick, mega22Offline, mega22Metric,
} from './megastructures.js';
// Fase 23: fenômenos cósmicos/ciência avançada (mesmo padrão).
import {
  ensurePhen23, phen23EmpireTick, phen23Offline, phen23Metric,
} from './phenomena.js';
// Fase 24: governança cósmica/ordem universal (mesmo padrão).
import {
  ensureGov24, gov24EmpireTick, gov24Offline, gov24Metric,
} from './governance.js';
// Fase 25: camada regional/de rede sobre estruturas existentes.
import {
  ensureReg25, reg25EmpireTick, reg25Offline, reg25Metric,
} from './regions25.js';
// Fase 26: simulação universal de longuíssimo prazo (mesmo padrão).
import {
  ensureDeep26, deep26EmpireTick, deep26Offline, deep26Metric,
} from './deeptime26.js';
// Fase 27: autonomia total do universo (mesmo padrão de import circular).
import {
  ensureAutonomy27, auto27EmpireTick, auto27Offline, auto27Metric,
} from './autonomy27.js';
// Fase 28: economia/sociedade/governança universal (mesmo padrão).
import {
  ensureUniversal28, uni28EmpireTick, uni28Offline, uni28Metric,
} from './universal28.js';
// Fase 29: consolidação/integração/otimização (auditoria transversal,
// reparo não-destrutivo, compactação e perfil adaptativo).
import {
  ensureConsolidation29, con29EmpireTick, con29Offline, con29Metric,
} from './consolidation29.js';
// Pontos fracos adiados (1.25.0-beta): revelação progressiva de painéis e
// métricas locais de sessão inicial (módulo puro, sem import circular).
import { ensureOnboarding, recordOnboardingMetric } from './onboarding.js';

export const SAVE_VERSION = 3;
export const DEFAULT_SETTINGS = {
  language: 'pt-BR', music: true, sfx: true, vibration: true,
  quality: 'alta', animations: true, batterySaver: false,
  uiScale: 1, contrast: false,
};
export function normalizeSettings(raw, legacySoundOn) {
  const out = { ...DEFAULT_SETTINGS, ...(raw && typeof raw === 'object' ? raw : {}) };
  if (!['pt-BR', 'en', 'es'].includes(out.language)) out.language = 'pt-BR';
  if (!['alta', 'media', 'baixa'].includes(out.quality)) out.quality = 'alta';
  for (const k of ['music', 'sfx', 'vibration', 'animations', 'batterySaver', 'contrast']) out[k] = out[k] !== false;
  if (raw == null && legacySoundOn === false) { out.music = false; out.sfx = false; }
  out.uiScale = [0.9, 1, 1.15, 1.3].includes(Number(out.uiScale)) ? Number(out.uiScale) : 1;
  return out;
}
export function updateSettings(state, patch) {
  state.settings = normalizeSettings({ ...(state.settings || {}), ...(patch || {}) });
  state.soundOn = state.settings.sfx || state.settings.music;
  return state.settings;
}
export function skipTutorial(state) {
  state.tutorialDone = true;
  state.tutorial = { step: 99, done: true, skipped: true, introSeen: true };
  return state.tutorial;
}
export function advanceTutorial(state, step) {
  const cur = state.tutorial && typeof state.tutorial === 'object' ? state.tutorial : { step: 0, done: false, skipped: false, introSeen: false };
  cur.step = Math.max(cur.step || 0, step || 0);
  cur.introSeen = true;
  if (cur.step >= 5) { cur.done = true; state.tutorialDone = true; }
  state.tutorial = cur;
  return cur;
}
let nextId = 1;
let nextManagerUid = 1;

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dayKey = (now) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const weekKey = (now) => {
  const d = new Date(now); const day = (d.getDay() + 6) % 7;
  const monday = new Date(d.getFullYear(), d.getMonth(), d.getDate() - day);
  return `sem-${monday.getFullYear()}-${monday.getMonth() + 1}-${monday.getDate()}`;
};
const monthKey = (now) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}`; };
function hashStr(s) { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h; }

export function emptyStats() {
  return { built: 0, collected: 0, upgraded: 0, expansions: 0, demolished: 0, builtByType: {},
    goodsProduced: 0, rawProduced: 0, taxesPaid: 0, salariesPaid: 0, maintenancePaid: 0,
    managersRecruited: 0, crisesResolved: 0 };
}
function statsSnapshot(state) {
  const s = state.stats || {};
  return { built: s.built || 0, collected: s.collected || 0, upgraded: s.upgraded || 0,
    expansions: s.expansions || 0, goodsProduced: s.goodsProduced || 0 };
}

export function createState(now) {
  const state = {
    version: SAVE_VERSION,
    coins: BALANCE.startCoins, gems: BALANCE.startGems, eventTokens: 0,
    territory: 0, gridSize: BALANCE.territorySizes[0],
    cityName: BALANCE.defaultCityName,
    population: 0,
    ledger: [],
    buildings: [],
    freeResidenceUsed: false,
    missionsClaimed: [],
    stats: emptyStats(),
    tutorialDone: false, soundOn: true,
    settings: { ...DEFAULT_SETTINGS },
    tutorial: { step: 0, done: false, skipped: false, introSeen: false },
    onboarding: null, // preenchido abaixo (jogador novo: progressivo)
    createdAt: now, lastSeen: now, lastTick: now, maxSeen: now,
    // Fase 2
    regionsUnlocked: ['centro'],
    stock: { raw: 0, goods: 0 },
    managers: [],
    achievementsClaimed: [],
    collectibles: [],
    period: { dailyKey: dayKey(now), weeklyKey: weekKey(now),
      dailyBaseline: null, weeklyBaseline: null, dailyClaimed: [], weeklyClaimed: [] },
    event: { periodKey: monthKey(now), baseline: null, claimedStages: [] },
    crisis: null, lastCrisisAt: 0, activeEffects: [],
    financeAccum: { minutes: 0, taxes: 0, salaries: 0, maintenance: 0 },
    treasuryDeficit: 0,
  };
  // Fase 5.1 — império (cidade ativa no topo; demais em empire.cities)
  state.citySpecialization = 'capital';
  state.cityTheme = 'classico';
  state.citySeed = 'nova-aurora';
  state.terrain = generateTerrain(state.citySeed, 'planicie');
  state.policies = { taxRate: 'normal', incentive: 'nenhum' };
  state.spaceMissions = [];
  state.spaceResources = 0;
  state.empire = null;
  ensureEmpire(state, now);
  ensureOnboarding(state, now, { fresh: true });
  state.period.dailyBaseline = statsSnapshot(state);
  state.period.weeklyBaseline = statsSnapshot(state);
  state.event.baseline = statsSnapshot(state);
  return state;
}

// ---------- Ledger / nome / rotação (Fase 1) ----------
export function addLedger(state, type, desc, coins, gems, now) {
  if (!Array.isArray(state.ledger)) state.ledger = [];
  state.ledger.push({ t: now ?? state.lastTick ?? 0, type, desc, coins: coins || 0, gems: gems || 0 });
  if (state.ledger.length > BALANCE.ledgerMax) {
    state.ledger = state.ledger.slice(state.ledger.length - BALANCE.ledgerMax);
  }
}
export function renameCity(state, name) {
  const clean = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 24);
  if (!clean) return { ok: false, error: 'O nome da cidade não pode ficar vazio.' };
  state.cityName = clean;
  return { ok: true, cityName: clean };
}
export function normalizeRotation(r) { return ((Math.round(r) || 0) % 4 + 4) % 4; }
export function buildingDef(type) { return BUILDINGS[type] || null; }
export function getBuilding(state, id) { return state.buildings.find((b) => b.id === id) || null; }
export function countType(state, type) { return state.buildings.filter((b) => b.type === type).length; }
export function placementCost(state, type) {
  const def = buildingDef(type);
  if (!def) return Infinity;
  if (type === 'residencia' && !state.freeResidenceUsed) return 0;
  return Math.round(def.cost * difficultyOf(state).costMult * worldBuildCostMult(state));
}

// ---------- Regiões ----------
export function regionAt(x, y) {
  if (x < 8 && y < 8) return 'centro';
  if (x >= 8 && y < 8) return 'residencial';
  if (x < 8 && y >= 8) return 'comercial';
  return 'industrial';
}
export function regionDef(id) { return REGIONS.find((r) => r.id === id) || null; }
export function buildingRegion(b) {
  const def = buildingDef(b.type);
  const size = def ? def.size : 1;
  return b.region || regionAt(b.x + size / 2, b.y + size / 2);
}
export function isRegionUnlocked(state, regionId) {
  return (state.regionsUnlocked || ['centro']).includes(regionId);
}
export function regionAffinityMult(state, b) {
  const def = buildingDef(b.type);
  const region = regionDef(buildingRegion(b));
  if (!def || !region || !isRegionUnlocked(state, region.id)) return 1;
  return region.affinity.includes(def.category) ? BALANCE.regionAffinityBonus : 1;
}
export function unlockRegion(state, regionId, now) {
  const region = regionDef(regionId);
  if (!region) return { ok: false, error: 'Região desconhecida.' };
  if (isRegionUnlocked(state, regionId)) return { ok: false, error: 'Região já desbloqueada.' };
  const req = region.unlock;
  if (state.territory < req.territory) return { ok: false, error: `Expanda o território primeiro (expansão ${req.territory}).` };
  const level = computeStats(state, now).cityLevel;
  if (level < req.cityLevel) return { ok: false, error: `Requer nível ${req.cityLevel} da cidade (atual ${level}).` };
  if (state.coins < req.cost) return { ok: false, error: 'Moedas insuficientes para desbloquear a região.' };
  state.coins -= req.cost;
  state.regionsUnlocked.push(regionId);
  addLedger(state, 'region', `Região desbloqueada: ${region.name}`, -req.cost, 0, now);
  return { ok: true, cost: req.cost, region };
}

// ---------- Grade / construção ----------
export function isInside(state, type, x, y) {
  const def = buildingDef(type);
  if (!def) return false;
  return x >= 0 && y >= 0 && x + def.size <= state.gridSize && y + def.size <= state.gridSize;
}
export function tilesOf(b) {
  const size = buildingDef(b.type).size;
  const tiles = [];
  for (let dx = 0; dx < size; dx++) for (let dy = 0; dy < size; dy++) tiles.push([b.x + dx, b.y + dy]);
  return tiles;
}
export function buildingAt(state, x, y) {
  return state.buildings.find((b) => tilesOf(b).some(([tx, ty]) => tx === x && ty === y)) || null;
}
export function canPlace(state, type, x, y, ignoreId) {
  const def = buildingDef(type);
  if (!def) return { ok: false, error: 'Edifício desconhecido.' };
  if (!isInside(state, type, x, y)) return { ok: false, error: 'Fora do território desbloqueado.' };
  if (def.unique && countType(state, type) > 0 && !ignoreId) return { ok: false, error: 'Você já tem este edifício.' };
  for (let dx = 0; dx < def.size; dx++) {
    for (let dy = 0; dy < def.size; dy++) {
      const occ = buildingAt(state, x + dx, y + dy);
      if (occ && occ.id !== ignoreId) return { ok: false, error: 'Terreno ocupado.' };
    }
  }
  return { ok: true };
}
export function isUnlocked(state, type, now) {
  const def = buildingDef(type);
  if (!def) return false;
  // Fase 9: catálogo futurista também exige a era (ou projeto científico).
  return computeStats(state, now).cityLevel >= (def.unlockLevel || 1)
    && worldBuildingGate(state, type).ok;
}
export function placeBuilding(state, type, x, y, now, rotation, opts = {}) {
  const check = canPlace(state, type, x, y);
  if (!check.ok) return check;
  const def = buildingDef(type);
  if (!opts.ignoreUnlock && computeStats(state, now).cityLevel < (def.unlockLevel || 1)) {
    return { ok: false, error: `${def.name} desbloqueia no nível ${def.unlockLevel} da cidade.` };
  }
  if (!opts.ignoreUnlock) {
    const gate = worldBuildingGate(state, type);
    if (!gate.ok) return { ok: false, error: gate.error };
  }
  const region = regionAt(x + def.size / 2, y + def.size / 2);
  if (!opts.ignoreRegion && !isRegionUnlocked(state, region)) {
    return { ok: false, error: `Desbloqueie a ${regionDef(region).name} para construir aqui.` };
  }
  const cost = placementCost(state, type);
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= cost;
  if (type === 'residencia' && cost === 0) state.freeResidenceUsed = true;
  const b = {
    id: nextId++, type, x, y, level: 1, pendingLevel: 0,
    rotation: normalizeRotation(rotation || 0), region, specialization: null,
    placedAt: now, readyAt: now + def.buildSec * 1000,
    stored: 0, invested: cost,
  };
  state.buildings.push(b);
  if (def.cost >= 9000 || def.category === 'Futurista' || def.category === 'Monumentos') {
    worldRecordHistory(state, 'construcao', `${def.emoji} ${def.name} em ${state.cityName}`,
      'Grande construção registrada no arquivo histórico da civilização.', now);
  }
  state.stats.built++;
  recordOnboardingMetric(state, 'firstBuildingAt', now);
  state.stats.builtByType[type] = (state.stats.builtByType[type] || 0) + 1;
  addLedger(state, 'build', `Construção: ${def.name}${cost === 0 ? ' (grátis)' : ''}`, -cost, 0, now);
  return { ok: true, building: b, cost };
}
export function rotateBuilding(state, id, direction) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  const check = canPlace(state, b.type, b.x, b.y, id);
  if (!check.ok) return check;
  b.rotation = normalizeRotation((b.rotation || 0) + (direction === -1 ? -1 : 1));
  return { ok: true, rotation: b.rotation };
}
export function isReady(b, now) { return now >= b.readyAt; }
export function isConstructing(b, now) { return now < b.readyAt; }
export function scaled(b, field) {
  const def = buildingDef(b.type);
  const base = def[field] || 0;
  if (field === 'satisfaction') return base;
  return Math.round(base * Math.pow(BALANCE.levelScale, b.level - 1));
}
export function setSpecialization(state, id, specId) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  const def = buildingDef(b.type);
  const options = SPECIALIZATION_OPTIONS[def.category] || [];
  if (b.level < BALANCE.specializationLevel) return { ok: false, error: `Especialização libera no nível ${BALANCE.specializationLevel}.` };
  if (!options.includes(specId)) return { ok: false, error: 'Especialização inválida para esta categoria.' };
  if (b.specialization) return { ok: false, error: 'Edifício já especializado.' };
  b.specialization = specId;
  return { ok: true, specialization: SPECIALIZATIONS[specId] };
}

// ---------- Gestores ----------
export function managerTemplate(id) { return MANAGER_TEMPLATES.find((t) => t.id === id) || null; }
export function rarityDef(id) { return MANAGER_RARITIES.find((r) => r.id === id) || MANAGER_RARITIES[0]; }
export function managerBonusValue(m) {
  const base = rarityDef(m.rarity).bonus;
  return base * (1 + (m.level - 1) * 0.05 + (m.stars || 0) * 0.25);
}
export function recruitManager(state, now, rng = Math.random) {
  const cost = BALANCE.managerRecruitCost;
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes para recrutar.' };
  // sorteio de raridade pelas probabilidades documentadas nos dados
  let roll = rng();
  let rarity = MANAGER_RARITIES[0];
  for (const r of MANAGER_RARITIES) { if (roll < r.chance) { rarity = r; break; } roll -= r.chance; }
  const pool = MANAGER_TEMPLATES.filter((t) => t.rarity === rarity.id);
  const template = pool[Math.floor(rng() * pool.length)] || MANAGER_TEMPLATES[0];
  state.coins -= cost;
  state.stats.managersRecruited = (state.stats.managersRecruited || 0) + 1;
  const existing = (state.managers || []).find((m) => m.templateId === template.id);
  if (existing) {
    // duplicata vira fragmentos
    existing.fragments = (existing.fragments || 0) + rarity.fragments;
    addLedger(state, 'manager', `Recrutamento: ${template.name} (duplicata → +${rarity.fragments} fragmentos)`, -cost, 0, now);
    return { ok: true, duplicate: true, manager: existing, fragments: rarity.fragments, cost };
  }
  const manager = {
    uid: nextManagerUid++, templateId: template.id, name: template.name, emoji: template.emoji,
    rarity: template.rarity, level: 1, xp: 0, stars: 0, fragments: 0,
    skill: { ...template.skill }, assignedTo: null,
  };
  state.managers.push(manager);
  addLedger(state, 'manager', `Gestor contratado: ${template.name} (${rarity.name})`, -cost, 0, now);
  return { ok: true, duplicate: false, manager, cost };
}
export function dismissManager(state, uid, now) {
  const before = (state.managers || []).length;
  state.managers = (state.managers || []).filter((m) => m.uid !== uid);
  if (state.managers.length === before) return { ok: false, error: 'Gestor não encontrado.' };
  addLedger(state, 'manager', 'Gestor demitido', 0, 0, now);
  return { ok: true };
}
export function assignManager(state, uid, assignedTo) {
  const m = (state.managers || []).find((x) => x.uid === uid);
  if (!m) return { ok: false, error: 'Gestor não encontrado.' };
  if (assignedTo !== null) {
    const kinds = ['category', 'region', 'function'];
    if (!kinds.includes(assignedTo.kind) || !assignedTo.value) return { ok: false, error: 'Atribuição inválida.' };
  }
  m.assignedTo = assignedTo;
  return { ok: true, manager: m };
}
export function starCost(m) { return 10 + (m.stars || 0) * 10; }
export function upgradeManagerStar(state, uid) {
  const m = (state.managers || []).find((x) => x.uid === uid);
  if (!m) return { ok: false, error: 'Gestor não encontrado.' };
  if ((m.stars || 0) >= 5) return { ok: false, error: 'Estrelas máximas.' };
  const cost = starCost(m);
  if ((m.fragments || 0) < cost) return { ok: false, error: `Precisa de ${cost} fragmentos (tem ${m.fragments || 0}).` };
  m.fragments -= cost;
  m.stars = (m.stars || 0) + 1;
  return { ok: true, stars: m.stars };
}
function managerMatchesBuilding(m, def, regionId) {
  if (!m.assignedTo) return false;
  if (m.assignedTo.kind === 'category') return m.assignedTo.value === def.category;
  if (m.assignedTo.kind === 'region') return m.assignedTo.value === regionId;
  if (m.assignedTo.kind === 'function') return m.assignedTo.value === m.skill.kind;
  return false;
}
// Bônus agregados dos gestores atribuídos.
export function managerBonuses(state) {
  const out = { maintenance: 0, logistics: 0, satisfaction: 0, service: 0, tax: 0 };
  for (const m of state.managers || []) {
    if (!m.assignedTo) continue;
    if (out[m.skill.kind] !== undefined) out[m.skill.kind] += managerBonusValue(m);
  }
  return out;
}
function productionManagerMult(state, def, regionId) {
  let mult = 1;
  for (const m of state.managers || []) {
    if (m.skill.kind !== 'production') continue;
    if (m.skill.category && m.skill.category !== def.category) continue;
    if (managerMatchesBuilding(m, def, regionId)) mult += managerBonusValue(m);
  }
  return mult;
}

// Valor efetivo de um campo com nível + região + especialização (+ gestor p/ rate).
export function effectiveValue(state, b, field) {
  const def = buildingDef(b.type);
  let v = scaled(b, field);
  const spec = b.specialization ? SPECIALIZATIONS[b.specialization] : null;
  if (field === 'rate') {
    v *= regionAffinityMult(state, b);
    v *= categoryBonusMult(state, def.category);
    if (spec && spec.rateMult) v *= spec.rateMult;
    v *= productionManagerMult(state, def, buildingRegion(b));
  } else if (['housing', 'serviceCap', 'storageCap', 'logisticsCap', 'foodCap', 'commerceCap'].includes(field)) {
    v *= regionAffinityMult(state, b);
    if (spec && spec.capacityMult) v *= spec.capacityMult;
    if (field === 'serviceCap' && spec && spec.serviceMult) v *= spec.serviceMult;
  } else if (field === 'maintenance') {
    v = (def.maintenance || 0) * Math.pow(BALANCE.levelScale, b.level - 1);
    if (spec && spec.maintenanceMult) v *= spec.maintenanceMult;
  } else if (field === 'energyUse' || field === 'waterUse') {
    if (spec && spec.useMult) v *= spec.useMult;
  }
  return v;
}
export function buildingMaintenance(state, b) { return effectiveValue(state, b, 'maintenance'); }
export function buildingProfitPerMin(state, b, stats) {
  const def = buildingDef(b.type);
  const revenue = effectiveValue(state, b, 'rate') * (stats ? stats.productivity : 1)
    * (def.goodsUse ? (stats ? stats.commerceStockFactor : 1) : 1);
  const wages = scaled(b, 'jobs') * BALANCE.wagePerJobMin;
  return revenue - buildingMaintenance(state, b) - wages;
}

// ---------- Estatísticas centrais ----------
const SERVICE_TYPES = ['saude', 'educacao', 'seguranca', 'bombeiros', 'agua', 'saneamento', 'transporte', 'limpeza', 'lazer'];
export function computeStats(state, now) {
  const bonuses = managerBonuses(state);
  let housing = 0, jobs = 0, energy = 0, energyUse = 0, water = 0, waterUse = 0;
  let satisfactionSum = 0, totalRate = 0, maintenance = 0;
  let rawRate = 0, processRate = 0, goodsDemand = 0, storageCap = BALANCE.baseStorageCap;
  let logisticsCap = BALANCE.baseLogisticsPerMin, pollution = 0, green = 0;
  let foodCap = 0, commerceCap = 0, commerceRate = 0;
  let aiBoost = 0, automation = 0, satellite = 0;
  const housingByClass = { baixa: 0, media: 0, alta: 0 };
  const housingByRegion = { centro: 0, residencial: 0, comercial: 0, industrial: 0 };
  const serviceCap = {}; const serviceByRegion = {};
  for (const t of SERVICE_TYPES) serviceCap[t] = 0;
  for (const r of REGIONS) { serviceByRegion[r.id] = {}; for (const t of SERVICE_TYPES) serviceByRegion[r.id][t] = 0; }
  const readyBuildings = [];
  for (const b of state.buildings) {
    if (!isReady(b, now)) continue;
    readyBuildings.push(b);
    const def = buildingDef(b.type);
    const regionId = buildingRegion(b);
    const h = effectiveValue(state, b, 'housing');
    housing += h;
    if (def.classTier) housingByClass[def.classTier] += h;
    housingByRegion[regionId] = (housingByRegion[regionId] || 0) + h;
    jobs += scaled(b, 'jobs');
    energy += scaled(b, 'energy'); energyUse += effectiveValue(state, b, 'energyUse');
    water += scaled(b, 'water'); waterUse += effectiveValue(state, b, 'waterUse');
    satisfactionSum += scaled(b, 'satisfaction')
      + (b.specialization && SPECIALIZATIONS[b.specialization].satisfactionAdd || 0);
    const rate = effectiveValue(state, b, 'rate');
    totalRate += rate;
    if (def.category === 'Comercial') commerceRate += rate;
    maintenance += buildingMaintenance(state, b);
    rawRate += scaled(b, 'rawRate') * regionAffinityMult(state, b) * (1 + (citySpecOf(state).rawBonus || 0) + terrainBonus(state, 'raw'));
    processRate += scaled(b, 'processRate') * regionAffinityMult(state, b);
    goodsDemand += scaled(b, 'goodsUse');
    storageCap += effectiveValue(state, b, 'storageCap');
    logisticsCap += effectiveValue(state, b, 'logisticsCap');
    pollution += scaled(b, 'pollution') * pollutionMultOf(state); green += scaled(b, 'green') + terrainBonus(state, 'green');
    foodCap += effectiveValue(state, b, 'foodCap');
    commerceCap += effectiveValue(state, b, 'commerceCap');
    const techScale = 1 + 0.2 * (b.level - 1);
    aiBoost += (def.aiBoost || 0) * techScale;
    automation += (def.automation || 0) * techScale;
    satellite += (def.satellite || 0) * techScale;
    if (def.serviceType) {
      const cap = effectiveValue(state, b, 'serviceCap') * (1 + bonuses.service)
        * (1 + (citySpecOf(state).serviceBonus || 0));
      serviceCap[def.serviceType] = (serviceCap[def.serviceType] || 0) + cap;
      if (serviceByRegion[regionId]) serviceByRegion[regionId][def.serviceType] += cap;
    }
  }
  automation = Math.min(0.4, automation);
  maintenance *= Math.max(0.3, 1 - bonuses.maintenance) * (1 - automation)
    * (policyOf(state, 'incentive').maintenanceMult || 1);
  logisticsCap *= (1 + bonuses.logistics) * (1 + Math.min(0.5, satellite));
  const employmentRatio = housing === 0 ? 0 : Math.min(1, jobs / Math.max(1, housing * 0.5));
  let populationTarget = housing === 0 ? 0 : Math.round(housing * (0.5 + 0.5 * employmentRatio));
  const population = Math.min(housing, Math.floor(state.population || 0));
  const workforce = Math.round(population * 0.5);
  const employed = Math.min(workforce, jobs);
  const vacancies = Math.max(0, jobs - employed);
  const unemployed = Math.max(0, workforce - employed);
  const unemploymentRate = workforce === 0 ? 0 : unemployed / workforce;
  const avgSalary = BALANCE.wagePerJobMin * 60 * 24; // referência diária por emprego
  const energyDeficit = energyUse > energy;
  const waterDeficit = waterUse > water;
  // Fase 9: fatores limitados de civilização/cultura/IDH/ambiente/diplomacia
  // (cacheados, O(1), neutros em cidade pequena — padrão da Fase 8).
  const worldFx = worldFactors(state, population);
  maintenance *= worldFx.maintenanceMult;
  // Meio ambiente: poluição vs verde/reciclagem (+ postura/tratados da Fase 9)
  const environmentQuality = clamp(Math.round(85 - pollution * 1.6 + green * 1.2
    + worldFx.envDelta), 0, 100);
  // Necessidades (0-100), cada uma com fonte real
  const cover = (cap) => population === 0 ? 100 : clamp(Math.round((cap / population) * 100), 0, 100);
  const stock = state.stock || { raw: 0, goods: 0 };
  const needs = {
    moradia: population === 0 ? 100 : clamp(Math.round((housing / Math.max(1, population)) * 100), 0, 100),
    alimentacao: cover(foodCap),
    saude: cover(serviceCap.saude),
    educacao: cover(serviceCap.educacao),
    seguranca: cover(Math.min(serviceCap.seguranca, serviceCap.bombeiros || serviceCap.seguranca)),
    lazer: cover(serviceCap.lazer),
    transporte: population === 0 ? 100 : clamp(Math.round(30 + (serviceCap.transporte / Math.max(1, population)) * 70), 0, 100),
    emprego: Math.round(employmentRatio * 100),
    comercio: cover(commerceCap),
    meioAmbiente: environmentQuality,
  };
  const needsAvg = Object.values(needs).reduce((a, v) => a + v, 0) / Object.keys(needs).length;
  // Fase 8: fatores econômicos coerentes (preços/consumo/grupos/atratividade),
  // neutros em cidade pequena e sempre com limites rígidos (ver intel.js).
  const economy = intelEconomyFactors(state, {
    population, housing, employmentRatio, unemploymentRate, needs,
    environmentQuality, satisfaction: clamp(Math.round(25 + needsAvg * 0.55), 5, 100), stockGoods: stock.goods,
    processRate, goodsDemand, logisticsCap,
    populationByClass: housing > 0 ? {
      baixa: Math.round(population * housingByClass.baixa / housing),
      media: Math.round(population * housingByClass.media / housing),
      alta: Math.round(population * housingByClass.alta / housing),
    } : { baixa: 0, media: 0, alta: 0 },
  });
  populationTarget = Math.min(housing, Math.round(populationTarget * economy.populationTargetFactor
    * worldFx.populationTargetFactor));
  let satisfaction = 25 + needsAvg * 0.55 + clamp(satisfactionSum, -20, 25) * 0.5;
  if (housing > 0) satisfaction += jobs > 0 ? 5 : -10;
  if (energyDeficit) satisfaction -= 15;
  if (waterDeficit) satisfaction -= 8;
  satisfaction += bonuses.satisfaction * 100
    + (citySpecOf(state).satisfaction || 0)
    + (policyOf(state, 'taxRate').satisfaction || 0)
    + (policyOf(state, 'incentive').satisfaction || 0)
    + terrainBonus(state, 'satisfaction');
  satisfaction += economy.satisfactionDelta + worldFx.satisfactionDelta;
  let effectProductivity = 0;
  for (const e of state.activeEffects || []) {
    if (e.until > now) { satisfaction += e.satisfaction || 0; effectProductivity += e.productivity || 0; }
  }
  satisfaction = clamp(Math.round(satisfaction), 5, 100);
  let productivity = (0.7 + (satisfaction / 100) * 0.5 + effectProductivity)
    * (1 + Math.min(0.5, aiBoost)) * difficultyOf(state).productionMult
    * worldFx.productivityMult;
  if (energyDeficit) productivity *= 0.6;
  if (waterDeficit) productivity *= 0.85;
  productivity = clamp(productivity, 0.2, 2.2);
  const cityLevel = 1 + BALANCE.cityLevelThresholds.filter((t) => population >= t).length;
  // Finanças por minuto
  const taxes = (population * BALANCE.taxPerPopMin + commerceRate * BALANCE.commerceTaxRate)
    * (1 + bonuses.tax) * (policyOf(state, 'taxRate').taxMult || 1) * economy.consumption
    * worldFx.taxMult;
  const salaries = jobs * BALANCE.wagePerJobMin * (1 - automation);
  const finance = { taxes, salaries, maintenance, net: taxes - salaries - maintenance,
    revenueRate: totalRate * productivity };
  // Estoque/comércio: fator conforme produtos disponíveis vs demanda
  const commerceStockFactor = goodsDemand === 0 ? 1
    : clamp((BALANCE.commerceNoStockFactor
      + (BALANCE.commerceFullStockFactor - BALANCE.commerceNoStockFactor)
      * clamp(stock.goods / Math.max(1, goodsDemand * 10), 0, 1)) * economy.demandFactor
      * worldFx.demandMult, 0.5, 1.35);
  const populationByClass = { baixa: 0, media: 0, alta: 0 };
  const populationByRegion = { centro: 0, residencial: 0, comercial: 0, industrial: 0 };
  if (housing > 0) {
    for (const k of Object.keys(populationByClass)) populationByClass[k] = Math.round(population * housingByClass[k] / housing);
    for (const k of Object.keys(populationByRegion)) populationByRegion[k] = Math.round(population * (housingByRegion[k] || 0) / housing);
  }
  const serviceCoverage = {};
  for (const t of SERVICE_TYPES) serviceCoverage[t] = cover(serviceCap[t] || 0);
  return {
    housing, jobs, population, populationTarget, energy, energyUse, energyDeficit,
    water, waterUse, waterDeficit, satisfaction, productivity, totalRate, cityLevel,
    employmentRatio, workforce, employed, vacancies, unemployed, unemploymentRate, avgSalary,
    housingByClass, populationByClass, housingByRegion, populationByRegion,
    needs, needsAvg, environmentQuality, pollution, green,
    serviceCap, serviceCoverage, serviceByRegion, foodCap, commerceCap,
    rawRate, processRate, goodsDemand, storageCap, logisticsCap,
    stock: { raw: stock.raw || 0, goods: stock.goods || 0 },
    commerceStockFactor, finance, economy, managerBonuses: bonuses, readyCount: readyBuildings.length,
    tech: { aiBoost, automation, satellite },
    approval: clamp(Math.round(25 + satisfaction * 0.65
      + (policyOf(state, 'taxRate').approval || 0)
      + (policyOf(state, 'incentive').approval || 0)), 0, 100),
    governance: clamp(Math.round((satisfaction + environmentQuality + needsAvg) / 3
      + (policyOf(state, 'incentive').approval || 0)), 0, 100),
    difficulty: difficultyOf(state).id,
    specialization: citySpecOf(state).id,
  };
}

export function movePopulation(state, stats, dtMin) {
  if (dtMin <= 0) return;
  const target = stats.populationTarget;
  const current = state.population || 0;
  if (current === target) return;
  const factor = stats.satisfaction >= 70 ? 1.5 : stats.satisfaction < 40 ? 0.5 : 1;
  const step = BALANCE.populationArrivalPerMin * factor * dtMin;
  state.population = current < target
    ? Math.min(target, current + step)
    : Math.max(target, current - step * 2);
  if (state.population > stats.housing) state.population = stats.housing;
  if (state.population < 0) state.population = 0;
}

// ---------- Cadeia produtiva + finanças (liquidação sem duplicar) ----------
// Simula dtMin minutos: matéria-prima -> processamento -> produtos -> comércio,
// respeitando estoque, capacidade de armazenamento e limite logístico.
// Retorna fatores p/ produção. Não credita moedas de produção (isso é do
// accrue/offline); credita apenas o líquido financeiro (impostos-salários-manutenção).
export function simulateChainAndFinance(state, stats, dtMin, efficiency, now, opts = {}) {
  if (dtMin <= 0) return { commerceFactor: stats.commerceStockFactor, processFactor: 1, financeNet: 0 };
  if (!state.stock) state.stock = { raw: 0, goods: 0 };
  const eff = efficiency === undefined ? 1 : efficiency;
  const logisticsBudget = stats.logisticsCap * dtMin * eff;
  // 1) extração de matéria-prima
  const rawProduced = stats.rawRate * dtMin * eff * stats.productivity;
  state.stock.raw = Math.min(stats.storageCap, state.stock.raw + rawProduced);
  state.stats.rawProduced = (state.stats.rawProduced || 0) + rawProduced;
  // 2) processamento consome matéria-prima e gera produtos (limitado por logística/estoque)
  const processWanted = stats.processRate * dtMin * eff * stats.productivity;
  const spaceGoods = Math.max(0, stats.storageCap - state.stock.goods);
  const processed = Math.max(0, Math.min(processWanted, state.stock.raw, logisticsBudget, spaceGoods));
  state.stock.raw -= processed;
  state.stock.goods += processed;
  state.stats.goodsProduced = (state.stats.goodsProduced || 0) + processed;
  const processFactor = processWanted === 0 ? 1
    : BALANCE.processNoRawFactor + (1 - BALANCE.processNoRawFactor) * clamp(processed / processWanted, 0, 1);
  // 3) comércio consome produtos (restante do orçamento logístico)
  const demand = stats.goodsDemand * dtMin * eff;
  const consumed = Math.max(0, Math.min(demand, state.stock.goods, Math.max(0, logisticsBudget - processed)));
  state.stock.goods -= consumed;
  const fulfillment = demand === 0 ? 1 : clamp(consumed / demand, 0, 1);
  const commerceFactor = demand === 0 ? 1
    : BALANCE.commerceNoStockFactor
      + (BALANCE.commerceFullStockFactor - BALANCE.commerceNoStockFactor) * fulfillment;
  state.stock.raw = clamp(state.stock.raw, 0, stats.storageCap);
  state.stock.goods = clamp(state.stock.goods, 0, stats.storageCap);
  // 4) finanças: impostos - salários - manutenção, com piso de tesouro em 0
  // (sem espiral de falência: o que não dá p/ pagar vira déficit registrado,
  //  não dívida que cresce; produção coletável continua entrando).
  const taxes = stats.finance.taxes * dtMin * eff;
  const salaries = stats.finance.salaries * dtMin * eff;
  const maintenance = stats.finance.maintenance * dtMin * eff;
  const net = taxes - salaries - maintenance;
  if (opts.creditFinance !== false) {
    // Moedas são inteiras: a fração do líquido acumula até virar moeda.
    state.coinFraction = (state.coinFraction || 0) + net;
    const whole = Math.trunc(state.coinFraction);
    state.coinFraction -= whole;
    if (state.coins + whole < 0) {
      state.treasuryDeficit = (state.treasuryDeficit || 0) + (-(state.coins + whole));
      state.coins = 0;
    } else {
      state.coins += whole;
    }
  }
  state.stats.taxesPaid = (state.stats.taxesPaid || 0) + taxes;
  state.stats.salariesPaid = (state.stats.salariesPaid || 0) + salaries;
  state.stats.maintenancePaid = (state.stats.maintenancePaid || 0) + maintenance;
  // ledger agregado a cada N minutos simulados
  if (!state.financeAccum) state.financeAccum = { minutes: 0, taxes: 0, salaries: 0, maintenance: 0 };
  const acc = state.financeAccum;
  acc.minutes += dtMin; acc.taxes += taxes; acc.salaries += salaries; acc.maintenance += maintenance;
  if (acc.minutes >= BALANCE.financeLedgerEveryMin) {
    const aggNet = acc.taxes - acc.salaries - acc.maintenance;
    addLedger(state, 'finance',
      `Orçamento: impostos +${Math.round(acc.taxes)}, salários −${Math.round(acc.salaries)}, manutenção −${Math.round(acc.maintenance)}`,
      Math.round(aggNet), 0, now);
    state.financeAccum = { minutes: 0, taxes: 0, salaries: 0, maintenance: 0 };
  }
  return { commerceFactor, processFactor, financeNet: net, processed, consumed, rawProduced };
}

function gainManagerXp(state, dtMin) {
  for (const m of state.managers || []) {
    m.xp = (m.xp || 0) + dtMin * BALANCE.managerXpPerMin * (m.assignedTo ? 1 : 0.2);
    while (m.xp >= 100 * m.level) { m.xp -= 100 * m.level; m.level++; }
  }
}

// Crises: raras, proporcionais, com decisão administrativa.
export function maybeTriggerCrisis(state, now, rng = Math.random, dtMin = 60, knownStats) {
  if (state.crisis) return null;
  const stats = knownStats || computeStats(state, now);
  if (stats.population < BALANCE.crisisMinPopulation) return null;
  if (now - (state.lastCrisisAt || 0) < BALANCE.crisisCooldownMs) return null;
  const chance = BALANCE.crisisChancePerHour * difficultyOf(state).crisisMult * (state.empire && state.empire.crisisReduced ? 0.4 : 1) * (dtMin / 60);
  if (rng() >= chance) return null;
  const crisis = CRISES[Math.floor(rng() * CRISES.length) % CRISES.length];
  state.crisis = { id: crisis.id, startedAt: now, expiresAt: now + 30 * 60000 };
  state.lastCrisisAt = now;
  return crisis;
}
export function resolveCrisis(state, optionId, now) {
  if (!state.crisis) return { ok: false, error: 'Nenhuma crise ativa.' };
  const crisis = CRISES.find((c) => c.id === state.crisis.id);
  const option = crisis && crisis.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção inválida.' };
  if (option.coins < 0 && state.coins < -option.coins) return { ok: false, error: 'Moedas insuficientes para esta decisão.' };
  state.coins += option.coins;
  if (option.stockLoss && state.stock) {
    state.stock.goods *= (1 - option.stockLoss);
    state.stock.raw *= (1 - option.stockLoss);
  }
  if (!Array.isArray(state.activeEffects)) state.activeEffects = [];
  state.activeEffects.push({
    source: crisis.id, satisfaction: option.satisfaction || 0,
    productivity: option.productivity || 0, until: now + (option.durationMin || 60) * 60000,
  });
  state.crisis = null;
  state.stats.crisesResolved = (state.stats.crisesResolved || 0) + 1;
  worldRecordHistory(state, 'crise', `${crisis.emoji} ${crisis.title}`,
    `Decisão do prefeito: ${option.label}.`, now);
  addLedger(state, 'crisis', `Crise: ${crisis.title} — ${option.label}`, option.coins, 0, now);
  return { ok: true, crisis, option };
}

// Avança a simulação. Retorna minutos simulados.
function accrueCore(state, now, rng) {
  const dtMs = Math.max(0, now - state.lastTick);
  state.lastTick = now;
  if (now > (state.maxSeen || 0)) state.maxSeen = now;
  for (const b of state.buildings) {
    if (b.pendingLevel && now >= b.readyAt) { b.level = b.pendingLevel; b.pendingLevel = 0; }
  }
  state.activeEffects = (state.activeEffects || []).filter((e) => e.until > now);
  if (state.crisis && now > state.crisis.expiresAt) state.crisis = null; // expirou sem decisão
  if (dtMs === 0) return 0;
  const dtMin = dtMs / 60000;
  const stats = computeStats(state, now);
  movePopulation(state, stats, dtMin);
  const chain = simulateChainAndFinance(state, stats, dtMin, 1, now);
  intelCityTick(state, stats, dtMin, now); // Fase 8: preços/dívida/grupos (O(1))
  gainManagerXp(state, dtMin);
  for (const b of state.buildings) {
    if (!isReady(b, now)) continue;
    const def = buildingDef(b.type);
    const cap = scaled(b, 'cap');
    if (cap <= 0) continue;
    let factor = 1;
    if (def.goodsUse) factor = chain.commerceFactor;
    if (def.processRate) factor = chain.processFactor;
    b.stored = Math.min(cap, b.stored + effectiveValue(state, b, 'rate') * dtMin * stats.productivity * factor);
  }
  maybeTriggerCrisis(state, now, rng || Math.random, dtMin, stats);
  ensurePeriods(state, now);
  return dtMin;
}

export function accrue(state, now, rng) {
  const dtMin = accrueCore(state, now, rng);
  if (dtMin > 0) {
    accrueEmpire(state, now, dtMin);
    intelEmpireTick(state, dtMin, now); // Fase 8: estrangulado (5/30/60 min sim.)
    worldEmpireTick(state, dtMin, now); // Fase 9: mundo a cada ≥60 min sim.
    spaceEmpireTick(state, dtMin, now); // Fase 13: espaço a cada ≥60 min sim.
    cosmosEmpireTick(state, dtMin, now); // Fase 14: cósmico a cada ≥60 min sim.
    civEmpireTick(state, dtMin, now); // Fase 15: civilizações autônomas (dia = 24h sim.)
    ecoEmpireTick(state, dtMin, now); // Fase 16: ecossistemas (dia = 24h sim.)
    humanEmpireTick(state, dtMin, now); // Fase 17: sociedade/cultura (dia = 24h sim.)
    futureEmpireTick(state, dtMin, now); // Fase 18: tecnologias do futuro (dia = 24h sim.)
    universeEmpireTick(state, dtMin, now); // Fase 19: universo vivo (dia = 24h sim.)
    expansionEmpireTick(state, dtMin, now); // Fase 20: expansão cósmica (dia = 24h sim.)
    postEmpireTick(state, dtMin, now); // Fase 21: pós-planetária (dia = 24h sim.)
    mega22EmpireTick(state, dtMin, now); // Fase 22: megaconstruções (dia = 24h sim.)
    phen23EmpireTick(state, dtMin, now); // Fase 23: fenômenos/ciência (dia = 24h sim.)
    gov24EmpireTick(state, dtMin, now); // Fase 24: governança cósmica (dia = 24h sim.)
    reg25EmpireTick(state, dtMin, now); // Fase 25: regiões/redes (dia = 24h sim.)
    deep26EmpireTick(state, dtMin, now); // Fase 26: tempo universal resumido
    auto27EmpireTick(state, dtMin, now); // Fase 27: autonomia (semanal/mensal agregado)
    uni28EmpireTick(state, dtMin, now); // Fase 28: universal (mensal agregado)
    con29EmpireTick(state, dtMin, now); // Fase 29: auditoria/compactação por perfil
  }
  return dtMin;
}
export function collectBuilding(state, id, now) {
  accrue(state, now);
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.', amount: 0 };
  const amount = Math.floor(b.stored);
  if (amount <= 0) return { ok: false, error: 'Nada para coletar ainda.', amount: 0 };
  b.stored -= amount;
  state.coins += amount;
  state.stats.collected += amount;
  recordOnboardingMetric(state, 'firstCollectAt', now);
  addLedger(state, 'collect', `Coleta: ${buildingDef(b.type).name}`, amount, 0, now);
  return { ok: true, amount };
}
export function upgradeCost(b) {
  const def = buildingDef(b.type);
  const base = Math.max(def.cost, 150);
  return Math.round(base * BALANCE.upgradeCostMultiplier * b.level);
}
export function upgradeBuilding(state, id, now) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  if (isConstructing(b, now)) return { ok: false, error: 'Aguarde a construção terminar.' };
  if (b.level >= BALANCE.maxLevel) return { ok: false, error: 'Nível máximo atingido.' };
  const cost = Math.round(upgradeCost(b) * difficultyOf(state).costMult);
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= cost;
  b.invested += cost;
  b.pendingLevel = b.level + 1;
  b.readyAt = now + buildingDef(b.type).buildSec * 1000 * b.level;
  state.stats.upgraded++;
  addLedger(state, 'upgrade', `Melhoria: ${buildingDef(b.type).name} → nível ${b.pendingLevel}`, -cost, 0, now);
  return { ok: true, cost, newLevel: b.pendingLevel };
}
export function demolishBuilding(state, id, now) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  if (b.type === 'prefeitura') return { ok: false, error: 'A Prefeitura não pode ser demolida.' };
  const refund = Math.floor(b.invested * BALANCE.demolishRefundRate);
  state.coins += refund;
  state.buildings = state.buildings.filter((x) => x.id !== id);
  state.stats.demolished++;
  addLedger(state, 'demolish', `Demolição: ${buildingDef(b.type).name} (reembolso)`, refund, 0, now);
  return { ok: true, refund };
}
export function moveBuilding(state, id, x, y) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  const check = canPlace(state, b.type, x, y, id);
  if (!check.ok) return check;
  const def = buildingDef(b.type);
  const region = regionAt(x + def.size / 2, y + def.size / 2);
  if (!isRegionUnlocked(state, region)) {
    return { ok: false, error: `Desbloqueie a ${regionDef(region).name} para mover para lá.` };
  }
  b.x = x; b.y = y; b.region = region;
  return { ok: true };
}
export function expansionCost(state) {
  return state.territory < BALANCE.expansionCosts.length ? BALANCE.expansionCosts[state.territory] : null;
}
export function expandTerritory(state, now) {
  const cost = expansionCost(state);
  if (cost === null) return { ok: false, error: 'Território máximo atingido (16×16).' };
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes para expandir.' };
  state.coins -= cost;
  state.territory++;
  state.gridSize = BALANCE.territorySizes[state.territory];
  state.stats.expansions++;
  addLedger(state, 'expand', `Expansão do território para ${state.gridSize}×${state.gridSize}`, -cost, 0, now);
  return { ok: true, cost, gridSize: state.gridSize };
}
export function speedUpCost(b, now) {
  const remainingSec = Math.max(0, Math.ceil((b.readyAt - now) / 1000));
  return Math.ceil(remainingSec / BALANCE.gemSpeedUpSecondsPerGem);
}
export function speedUpWithGems(state, id, now) {
  const b = getBuilding(state, id);
  if (!b) return { ok: false, error: 'Edifício não encontrado.' };
  if (isReady(b, now)) return { ok: false, error: 'Já está pronto.' };
  const cost = speedUpCost(b, now);
  if (state.gems < cost) return { ok: false, error: 'Gemas insuficientes.' };
  state.gems -= cost;
  b.readyAt = now;
  if (b.pendingLevel) { b.level = b.pendingLevel; b.pendingLevel = 0; }
  addLedger(state, 'speedup', `Acelerar obra: ${buildingDef(b.type).name}`, 0, -cost, now);
  return { ok: true, cost };
}

// Progresso offline: teto de 8h, eficiência de 50%, anti-relógio (maxSeen).
// Inclui produção coletável + líquido financeiro do período, sem duplicar:
// applyOffline avança lastSeen/maxSeen/lastTick e roda cadeia/finanças uma vez.
export function computeOffline(state, now) {
  const reference = Math.max(state.lastSeen || 0, state.maxSeen || 0);
  const elapsedMs = Math.max(0, now - reference);
  const capMs = BALANCE.offlineCapHours * 3600 * 1000;
  const effectiveMs = Math.min(elapsedMs, capMs);
  const stats = computeStats(state, now);
  const effMin = effectiveMs / 60000;
  const production = stats.totalRate * effMin * BALANCE.offlineEfficiency * stats.productivity;
  const financeNet = stats.finance.net * effMin * BALANCE.offlineEfficiency;
  const coins = Math.max(0, Math.floor(production + financeNet));
  return { elapsedMs, effectiveMs, capped: elapsedMs > capMs, coins,
    production: Math.floor(production), financeNet: Math.floor(financeNet),
    clockRollback: now < reference - 5 * 60 * 1000 };
}
function applyOfflineCore(state, now) {
  const result = computeOffline(state, now);
  if (result.elapsedMs > 60000) {
    const stats = computeStats(state, now);
    const effMin = (result.effectiveMs / 60000) * BALANCE.offlineEfficiency;
    movePopulation(state, stats, result.effectiveMs / 60000);
    // cadeia + finanças do período offline (uma única vez)
    // Finanças já estão dentro de result.coins: não creditar duas vezes.
    simulateChainAndFinance(state, stats, effMin, 1, now, { creditFinance: false });
    gainManagerXp(state, effMin);
    if (result.coins > 0) state.coins += result.coins;
    if (result.coins > 0) {
      addLedger(state, 'offline', 'Produção e orçamento enquanto você estava fora', result.coins, 0, now);
    }
    ensurePeriods(state, now);
  }
  const reference = Math.max(state.lastSeen || 0, state.maxSeen || 0, now);
  state.lastSeen = reference;
  state.maxSeen = reference;
  state.lastTick = reference;
  return result;
}

export function applyOffline(state, now) {
  ensureEmpire(state, now);
  const result = applyOfflineCore(state, now);
  // Cidades inativas também produzem offline (mesmo teto), uma vez por janela.
  syncActiveCity(state);
  for (const snap of state.empire.cities) {
    if (snap.id === state.empire.activeCityId) continue;
    applyOfflineCity(state, snap, now);
  }
  if (result.elapsedMs > 60000) {
    processTradeRoutes(state, (result.effectiveMs / 60000) * BALANCE.offlineEfficiency, now);
  }
  // Fase 8: mundo dinâmico offline dentro do teto de 8h (concorrentes,
  // demanda, ofertas) + resumo "enquanto você estava fora".
  result.worldSummary = intelOffline(state, result, now);
  // Fase 9: civilizações/eras/ambiente evoluem dentro do mesmo teto offline.
  result.worldSummary = [...(result.worldSummary || []), ...worldOffline(state, result, now)];
  // Fase 13: colônias/missões offline dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...spaceOffline(state, result, now)];
  // Fase 14: megaprojetos/energia/interestelar dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...cosmosOffline(state, result, now)];
  // Fase 15: civilizações autônomas dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...civOffline(state, result, now)];
  // Fase 16: ecossistemas/clima dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...ecoOffline(state, result, now)];
  // Fase 17: sociedade/cultura/desenvolvimento dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...humanOffline(state, result, now)];
  // Fase 18: tecnologias do futuro dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...futureOffline(state, result, now)];
  // Fase 19: universo vivo/história/organizações dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...universeOffline(state, result, now)];
  // Fase 20: expedições/rotas/hubs dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...expansionOffline(state, result, now)];
  // Fase 21: sociedade/economia/IA pós-planetárias dentro do teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...postOffline(state, result, now)];
  // Fase 22: megaconstruções/redes/habitats dentro do teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...mega22Offline(state, result, now)];
  // Fase 23: centros/missões/pesquisa dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...phen23Offline(state, result, now)];
  // Fase 24: assembleias/leis/fundos dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...gov24Offline(state, result, now)];
  // Fase 25: regiões/redes dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...reg25Offline(state, result, now)];
  // Fase 26: tempo universal dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...deep26Offline(state, result, now)];
  // Fase 27: decisões autônomas dentro do mesmo teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...auto27Offline(state, result, now)];
  // Fase 28: mercados/sociedade/governança dentro do teto de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...uni28Offline(state, result, now)];
  // Fase 29: consolidação dentro do mesmo teto offline de 8h.
  result.worldSummary = [...(result.worldSummary || []), ...con29Offline(state, result, now)];
  syncActiveCity(state);
  return result;
}

// ---------- Missões, conquistas, eventos locais ----------
export function getMetric(state, metric, now) {
  const s = state.stats || {};
  if (metric === 'population') return computeStats(state, now).population;
  if (metric === 'cityLevel') return computeStats(state, now).cityLevel;
  if (metric === 'regionsUnlocked') return (state.regionsUnlocked || ['centro']).length;
  if (metric.startsWith('built_')) return (s.builtByType || {})[metric.slice(6)] || 0;
  if (metric.startsWith('space')) return spaceMetric(state, metric); // Fase 13
  if (metric.startsWith('cosmos')) return cosmosMetric(state, metric); // Fase 14
  if (metric.startsWith('civ15')) return civMetric(state, metric); // Fase 15
  if (metric.startsWith('eco16')) return ecoMetric(state, metric, now); // Fase 16
  if (metric.startsWith('hum17')) return humanMetric(state, metric, now); // Fase 17
  if (metric.startsWith('fut18')) return futureMetric(state, metric, now); // Fase 18
  if (metric.startsWith('uni19')) return universeMetric(state, metric, now); // Fase 19
  if (metric.startsWith('exp20')) return expansionMetric(state, metric, now); // Fase 20
  if (metric.startsWith('post21')) return postMetric(state, metric, now); // Fase 21
  if (metric.startsWith('mega22')) return mega22Metric(state, metric, now); // Fase 22
  if (metric.startsWith('phen23')) return phen23Metric(state, metric, now); // Fase 23
  if (metric.startsWith('gov24')) return gov24Metric(state, metric, now); // Fase 24
  if (metric.startsWith('reg25')) return reg25Metric(state, metric, now); // Fase 25
  if (metric.startsWith('deep26')) return deep26Metric(state, metric, now); // Fase 26
  if (metric.startsWith('auto27')) return auto27Metric(state, metric, now); // Fase 27
  if (metric.startsWith('uni28')) return uni28Metric(state, metric, now); // Fase 28
  if (metric.startsWith('con29')) return con29Metric(state, metric, now); // Fase 29
  return s[metric] || 0;
}
export function missionProgress(state, mission, now) {
  const current = getMetric(state, mission.metric, now);
  return { current, target: mission.target, done: current >= mission.target,
    claimed: (state.missionsClaimed || []).includes(mission.id) };
}
export function claimMission(state, missionId, now) {
  const mission = MISSIONS.find((m) => m.id === missionId);
  if (!mission) return { ok: false, error: 'Missão desconhecida.' };
  const p = missionProgress(state, mission, now);
  if (p.claimed) return { ok: false, error: 'Recompensa já resgatada.' };
  if (!p.done) return { ok: false, error: 'Missão ainda não concluída.' };
  state.missionsClaimed.push(missionId);
  state.coins += mission.rewardCoins;
  state.gems += mission.rewardGems;
  addLedger(state, 'mission', `Missão: ${mission.title}`, mission.rewardCoins, mission.rewardGems, now);
  return { ok: true, rewardCoins: mission.rewardCoins, rewardGems: mission.rewardGems };
}

// Períodos diário/semanal/evento: baseline por período, resetam ao virar.
export function ensurePeriods(state, now) {
  if (!state.period) {
    state.period = { dailyKey: dayKey(now), weeklyKey: weekKey(now),
      dailyBaseline: statsSnapshot(state), weeklyBaseline: statsSnapshot(state),
      dailyClaimed: [], weeklyClaimed: [] };
  }
  const p = state.period;
  if (p.dailyKey !== dayKey(now)) {
    p.dailyKey = dayKey(now); p.dailyBaseline = statsSnapshot(state); p.dailyClaimed = [];
  }
  if (p.weeklyKey !== weekKey(now)) {
    p.weeklyKey = weekKey(now); p.weeklyBaseline = statsSnapshot(state); p.weeklyClaimed = [];
  }
  if (!p.dailyBaseline) p.dailyBaseline = statsSnapshot(state);
  if (!p.weeklyBaseline) p.weeklyBaseline = statsSnapshot(state);
  if (!state.event) state.event = { periodKey: monthKey(now), baseline: statsSnapshot(state), claimedStages: [] };
  if (state.event.periodKey !== monthKey(now)) {
    state.event = { periodKey: monthKey(now), baseline: statsSnapshot(state), claimedStages: [] };
  }
  if (!state.event.baseline) state.event.baseline = statsSnapshot(state);
  return state.period;
}
function periodMissions(state, kind, now) {
  ensurePeriods(state, now);
  const key = kind === 'daily' ? state.period.dailyKey : state.period.weeklyKey;
  const baseline = kind === 'daily' ? state.period.dailyBaseline : state.period.weeklyBaseline;
  const claimed = kind === 'daily' ? state.period.dailyClaimed : state.period.weeklyClaimed;
  const start = hashStr(key + kind) % PERIOD_MISSION_TEMPLATES.length;
  const picked = [0, 1, 2].map((i) => PERIOD_MISSION_TEMPLATES[(start + i) % PERIOD_MISSION_TEMPLATES.length]);
  return picked.map((t) => {
    const target = kind === 'daily' ? t.daily : t.weekly;
    const absolute = t.metric === 'population';
    const current = absolute
      ? getMetric(state, t.metric, now)
      : Math.max(0, getMetric(state, t.metric, now) - (baseline[t.metric] || 0));
    return {
      id: `${kind}_${key}_${t.id}`, templateId: t.id, kind,
      title: (kind === 'daily' ? '📅 ' : '🗓️ ') + t.title,
      desc: t.desc.replace('{target}', target),
      metric: t.metric, target, current, done: current >= target,
      claimed: claimed.includes(t.id),
      rewardCoins: t.rewardCoins * (kind === 'weekly' ? 4 : 1),
      rewardGems: t.rewardGems * (kind === 'weekly' ? 3 : 1),
    };
  });
}
export function dailyMissions(state, now) { return periodMissions(state, 'daily', now); }
export function weeklyMissions(state, now) { return periodMissions(state, 'weekly', now); }
export function claimPeriodMission(state, kind, templateId, now) {
  const mission = periodMissions(state, kind, now).find((m) => m.templateId === templateId);
  if (!mission) return { ok: false, error: 'Missão do período não encontrada.' };
  if (mission.claimed) return { ok: false, error: 'Recompensa já resgatada.' };
  if (!mission.done) return { ok: false, error: 'Missão ainda não concluída.' };
  const claimed = kind === 'daily' ? state.period.dailyClaimed : state.period.weeklyClaimed;
  claimed.push(templateId);
  state.coins += mission.rewardCoins;
  state.gems += mission.rewardGems;
  addLedger(state, 'mission', `Missão ${kind === 'daily' ? 'diária' : 'semanal'}: ${mission.title}`,
    mission.rewardCoins, mission.rewardGems, now);
  return { ok: true, rewardCoins: mission.rewardCoins, rewardGems: mission.rewardGems };
}
export function achievementProgress(state, achievement, now) {
  const current = getMetric(state, achievement.metric, now);
  return { current, target: achievement.target, done: current >= achievement.target,
    claimed: (state.achievementsClaimed || []).includes(achievement.id) };
}
export function claimAchievement(state, achievementId, now) {
  const achievement = ACHIEVEMENTS.find((a) => a.id === achievementId);
  if (!achievement) return { ok: false, error: 'Conquista desconhecida.' };
  const p = achievementProgress(state, achievement, now);
  if (p.claimed) return { ok: false, error: 'Recompensa já resgatada.' };
  if (!p.done) return { ok: false, error: 'Conquista ainda não alcançada.' };
  state.achievementsClaimed.push(achievementId);
  state.coins += achievement.rewardCoins;
  state.gems += achievement.rewardGems;
  addLedger(state, 'achievement', `Conquista: ${achievement.title}`, achievement.rewardCoins, achievement.rewardGems, now);
  return { ok: true, rewardCoins: achievement.rewardCoins, rewardGems: achievement.rewardGems };
}
export function activeLocalEvent(now) {
  const month = new Date(now).getMonth() + 1;
  return LOCAL_EVENTS.find((e) => e.months.includes(month)) || LOCAL_EVENTS[0];
}
export function eventProgress(state, now) {
  ensurePeriods(state, now);
  const event = activeLocalEvent(now);
  const baseline = state.event.baseline;
  const stages = EVENT_STAGES.map((stage) => {
    const current = Math.max(0, getMetric(state, stage.metric, now) - (baseline[stage.metric] || 0));
    return { ...stage, current, done: current >= stage.target,
      claimed: state.event.claimedStages.includes(stage.id) };
  });
  return { event, stages, tokens: state.eventTokens || 0, collectibles: state.collectibles || [] };
}
export function claimEventStage(state, stageId, now) {
  const { event, stages } = eventProgress(state, now);
  const stage = stages.find((s) => s.id === stageId);
  if (!stage) return { ok: false, error: 'Etapa do evento não encontrada.' };
  if (stage.claimed) return { ok: false, error: 'Recompensa já resgatada.' };
  if (!stage.done) return { ok: false, error: 'Etapa ainda não concluída.' };
  state.event.claimedStages.push(stageId);
  state.eventTokens = (state.eventTokens || 0) + stage.tokens;
  let collectible = null;
  if (stage.collectible && !(state.collectibles || []).includes(event.collectible)) {
    state.collectibles.push(event.collectible);
    collectible = event.collectible;
  }
  addLedger(state, 'event', `Evento local ${event.name}: ${stage.title} (+${stage.tokens} fichas)`, 0, 0, now);
  return { ok: true, tokens: stage.tokens, collectible };
}
export function exchangeEventTokens(state, now) {
  const tokens = state.eventTokens || 0;
  if (tokens < 10) return { ok: false, error: 'Precisa de pelo menos 10 fichas de evento.' };
  const coins = tokens * 15;
  state.eventTokens = 0;
  state.coins += coins;
  addLedger(state, 'event', `Troca de ${tokens} fichas de evento`, coins, 0, now);
  return { ok: true, coins, tokens };
}

// ---------- Fase 5.1: império (múltiplas cidades) ----------
// O estado de topo é sempre a cidade ATIVA (compatível com Fases 1–4).
// As outras cidades são snapshots completos em state.empire.cities[].
// Tesouro (moedas/gemas/fichas), configurações e tutorial são do império;
// edifícios, população, estoque, gestores, missões e regiões são por cidade.
const CITY_FIELDS = ['territory', 'gridSize', 'cityName', 'population', 'buildings',
  'freeResidenceUsed', 'missionsClaimed', 'stats', 'regionsUnlocked', 'stock',
  'managers', 'achievementsClaimed', 'collectibles', 'period', 'event', 'crisis',
  'lastCrisisAt', 'activeEffects', 'financeAccum', 'treasuryDeficit', 'coinFraction',
  'citySpecialization', 'cityTheme', 'citySeed', 'terrain', 'policies',
  'spaceMissions', 'spaceResources', 'lastTick', 'lastSeen',
  // Fase 8 (por cidade): grupos populacionais, dívida e índice de preços.
  'popGroups', 'debt', 'intelCity'];
let nextCityUid = 1;
let nextRouteUid = 1;
let nextScenarioUid = 1;

export function difficultyOf(state) {
  const id = state && state.empire && state.empire.difficulty;
  return DIFFICULTIES[id] || DIFFICULTIES.normal;
}
export function citySpecOf(state) {
  return CITY_SPECIALIZATIONS.find((s) => s.id === (state && state.citySpecialization))
    || CITY_SPECIALIZATIONS[0];
}
export function policyOf(state, kind) {
  const options = POLICIES[kind] || [];
  const id = state && state.policies && state.policies[kind];
  return options.find((o) => o.id === id) || options[0] || {};
}
function categoryBonusMult(state, category) {
  const spec = citySpecOf(state).categoryBonus || {};
  const pol = policyOf(state, 'incentive').categoryBonus || {};
  return 1 + (spec[category] || 0) + (pol[category] || 0);
}
function pollutionMultOf(state) {
  return (citySpecOf(state).pollutionMult || 1)
    * (policyOf(state, 'incentive').pollutionMult || 1);
}
function terrainBonus(state, kind) {
  const b = state && state.terrain && state.terrain.bonuses;
  return b && typeof b[kind] === 'number' ? b[kind] : 0;
}

// Terreno procedural reproduzível por semente (mesma semente = mesmo mapa).
function seededRng(seed) {
  let h = 2166136261;
  const text = String(seed || 'city-empire');
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); }
  let a = h >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const TERRAIN_FEATURES = {
  planicie: { id: 'planicie', name: '🌾 Planície', desc: 'Terra equilibrada, sem bônus nem penalidade.' },
  rio: { id: 'rio', name: '🏞️ Vale do rio', desc: 'Matéria-prima +15% e +2 satisfação.' },
  floresta: { id: 'floresta', name: '🌲 Floresta', desc: 'Verde extra e +4 satisfação.' },
  montanha: { id: 'montanha', name: '⛰️ Montanhas', desc: 'Matéria-prima +25%, satisfação −2.' },
  litoral: { id: 'litoral', name: '🏖️ Litoral', desc: 'Comércio e lazer +15%, +3 satisfação.' },
  jazida: { id: 'jazida', name: '💎 Jazida mineral', desc: 'Matéria-prima +30%, poluição local.' },
};
export function generateTerrain(seed, feature) {
  const feat = TERRAIN_FEATURES[feature] ? feature : 'planicie';
  const rng = seededRng(`${seed}|${feat}`);
  const kindsByFeature = {
    planicie: ['arvore', 'arvore', 'pedra'],
    rio: ['rio', 'rio', 'arvore', 'arvore'],
    floresta: ['arvore', 'arvore', 'arvore', 'arvore', 'arvore'],
    montanha: ['montanha', 'montanha', 'pedra', 'arvore'],
    litoral: ['praia', 'praia', 'arvore', 'pedra'],
    jazida: ['jazida', 'jazida', 'pedra', 'montanha'],
  };
  const features = [];
  const used = new Set();
  for (const kind of kindsByFeature[feat]) {
    let x = 0; let y = 0; let key = '';
    do { x = Math.floor(rng() * 16); y = Math.floor(rng() * 16); key = `${x},${y}`; } while (used.has(key));
    used.add(key);
    features.push({ kind, x, y });
  }
  const bonuses = { raw: 0, green: 0, satisfaction: 0 };
  if (feat === 'rio') { bonuses.raw = 0.15; bonuses.satisfaction = 2; bonuses.green = 1; }
  if (feat === 'floresta') { bonuses.green = 3; bonuses.satisfaction = 4; }
  if (feat === 'montanha') { bonuses.raw = 0.25; bonuses.satisfaction = -2; }
  if (feat === 'litoral') { bonuses.satisfaction = 3; bonuses.green = 1; }
  if (feat === 'jazida') { bonuses.raw = 0.30; bonuses.satisfaction = -1; }
  return { seed: String(seed || ''), feature: feat, features, bonuses };
}

function snapshotCity(state, meta) {
  const snap = { ...(meta || {}) };
  for (const field of CITY_FIELDS) snap[field] = state[field];
  snap.name = state.cityName;
  return snap;
}
function applyCitySnapshot(state, snap) {
  for (const field of CITY_FIELDS) {
    if (snap[field] !== undefined) state[field] = snap[field];
  }
  state.cityName = snap.name || state.cityName;
}
export function syncActiveCity(state) {
  if (!state.empire || !Array.isArray(state.empire.cities)) return null;
  const snap = state.empire.cities.find((c) => c.id === state.empire.activeCityId)
    || state.empire.cities[0];
  if (!snap) return null;
  const meta = { id: snap.id, emblem: snap.emblem, color: snap.color,
    foundedAt: snap.foundedAt, scenarioId: snap.scenarioId || null };
  Object.assign(snap, snapshotCity(state, meta));
  return snap;
}
function normalizeCitySnapshot(snap, now) {
  if (!snap || typeof snap !== 'object') return null;
  snap.id = snap.id || `cidade-${nextCityUid++}`;
  snap.name = typeof snap.name === 'string' && snap.name.trim() ? snap.name : (snap.cityName || BALANCE.defaultCityName);
  snap.cityName = snap.name;
  snap.emblem = snap.emblem || '🏙️';
  snap.color = snap.color || '#1971c2';
  snap.foundedAt = snap.foundedAt || now;
  snap.buildings = Array.isArray(snap.buildings)
    ? snap.buildings.filter((b) => b && BUILDINGS[b.type]) : [];
  snap.gridSize = BALANCE.territorySizes.includes(snap.gridSize) ? snap.gridSize : 8;
  snap.territory = typeof snap.territory === 'number' ? snap.territory : 0;
  snap.population = Math.max(0, snap.population || 0);
  snap.stock = snap.stock && typeof snap.stock.raw === 'number'
    ? { raw: Math.max(0, snap.stock.raw), goods: Math.max(0, snap.stock.goods || 0) }
    : { raw: 0, goods: 0 };
  snap.stats = { ...emptyStats(), ...(snap.stats || {}) };
  snap.stats.builtByType = snap.stats.builtByType || {};
  snap.managers = Array.isArray(snap.managers) ? snap.managers : [];
  snap.regionsUnlocked = Array.isArray(snap.regionsUnlocked) && snap.regionsUnlocked.length
    ? snap.regionsUnlocked : ['centro'];
  snap.missionsClaimed = Array.isArray(snap.missionsClaimed) ? snap.missionsClaimed : [];
  snap.achievementsClaimed = Array.isArray(snap.achievementsClaimed) ? snap.achievementsClaimed : [];
  snap.collectibles = Array.isArray(snap.collectibles) ? snap.collectibles : [];
  snap.activeEffects = Array.isArray(snap.activeEffects) ? snap.activeEffects : [];
  snap.financeAccum = snap.financeAccum || { minutes: 0, taxes: 0, salaries: 0, maintenance: 0 };
  snap.citySpecialization = CITY_SPECIALIZATIONS.some((s) => s.id === snap.citySpecialization)
    ? snap.citySpecialization : 'capital';
  snap.cityTheme = CITY_THEMES.some((t) => t.id === snap.cityTheme) ? snap.cityTheme : 'classico';
  snap.citySeed = snap.citySeed || snap.name;
  if (!snap.terrain || !Array.isArray(snap.terrain.features)) {
    snap.terrain = generateTerrain(snap.citySeed, 'planicie');
  }
  snap.policies = { taxRate: 'normal', incentive: 'nenhum', ...(snap.policies || {}) };
  snap.spaceMissions = Array.isArray(snap.spaceMissions) ? snap.spaceMissions : [];
  snap.spaceResources = snap.spaceResources || 0;
  snap.lastTick = snap.lastTick || now;
  snap.lastSeen = snap.lastSeen || snap.lastTick;
  intelNormalizeCityFields(snap); // Fase 8
  return snap;
}
export function ensureEmpire(state, now) {
  if (!state.empire || typeof state.empire !== 'object') state.empire = {};
  const e = state.empire;
  if (!Array.isArray(e.cities) || !e.cities.length) {
    e.cities = [snapshotCity(state, {
      id: 'cidade-1', emblem: '🏛️', color: '#1971c2', foundedAt: state.createdAt || now,
    })];
    e.activeCityId = 'cidade-1';
  }
  e.cities = e.cities.map((c) => normalizeCitySnapshot(c, now)).filter(Boolean).slice(0, BALANCE.maxCities);
  if (!e.cities.some((c) => c.id === e.activeCityId)) e.activeCityId = e.cities[0].id;
  e.difficulty = DIFFICULTIES[e.difficulty] ? e.difficulty : 'normal';
  e.crisisReduced = !!e.crisisReduced;
  e.tradeRoutes = Array.isArray(e.tradeRoutes) ? e.tradeRoutes : [];
  e.scenarios = Array.isArray(e.scenarios) ? e.scenarios : [];
  e.characters = e.characters && typeof e.characters === 'object' ? e.characters : {};
  for (const c of CHARACTERS) {
    if (typeof e.characters[c.id] !== 'number') e.characters[c.id] = 0;
  }
  e.narrative = e.narrative && typeof e.narrative === 'object'
    ? e.narrative : { pending: null, lastAt: 0, history: [] };
  if (!Array.isArray(e.narrative.history)) e.narrative.history = [];
  e.lastTradeAt = e.lastTradeAt || now;
  ensureIntel(state, now); // Fase 8: assistente/automação/concorrentes/mundo
  ensureWorld(state, now); // Fase 9: civilizações/eras/história (aditivo)
  ensureSpace(state, now); // Fase 13: agência/colônias (aditivo no save v3)
  ensureCosmos(state, now); // Fase 14: megaconstruções/interestelar (aditivo)
  ensureCivilizations(state, now); // Fase 15: civilizações autônomas (aditivo)
  ensureEcosystems(state, now); // Fase 16: ecossistemas/clima (aditivo)
  ensureHuman(state, now); // Fase 17: sociedade/cultura (aditivo)
  ensureFuture(state, now); // Fase 18: tecnologias do futuro (aditivo)
  ensureUniverse(state, now); // Fase 19: universo vivo (aditivo)
  ensureExpansion(state, now); // Fase 20: expansão cósmica (aditivo)
  nextCityUid = Math.max(nextCityUid,
    ...e.cities.map((c) => (parseInt(String(c.id).split('-')[1], 10) || 0) + 1), 2);
  nextRouteUid = Math.max(nextRouteUid,
    ...e.tradeRoutes.map((r) => (parseInt(String(r.id).split('-')[1], 10) || 0) + 1), 1);
  nextScenarioUid = Math.max(nextScenarioUid,
    ...e.scenarios.map((s) => (parseInt(String(s.id).split('-')[1], 10) || 0) + 1), 1);
  return e;
}
function tempCityState(state, snap) {
  const temp = { ...state };
  applyCitySnapshot(temp, snap);
  temp.coins = state.coins;
  temp.gems = state.gems;
  temp.eventTokens = state.eventTokens;
  temp.ledger = state.ledger;
  temp.empire = state.empire;
  temp.maxSeen = snap.lastSeen || snap.lastTick || state.maxSeen;
  return temp;
}
function writeBackCity(state, snap, temp) {
  const meta = { id: snap.id, emblem: snap.emblem, color: snap.color,
    foundedAt: snap.foundedAt, scenarioId: snap.scenarioId || null };
  Object.assign(snap, snapshotCity(temp, meta));
  state.coins = temp.coins;
  state.gems = temp.gems;
  state.eventTokens = temp.eventTokens;
}
export function empireCities(state, now) {
  ensureEmpire(state, now);
  syncActiveCity(state);
  return state.empire.cities.map((snap) => {
    const stats = computeStats(tempCityState(state, snap), now);
    return { id: snap.id, name: snap.name, emblem: snap.emblem, color: snap.color,
      specialization: snap.citySpecialization, theme: snap.cityTheme,
      terrain: snap.terrain, active: snap.id === state.empire.activeCityId,
      population: stats.population, housing: stats.housing, level: stats.cityLevel,
      satisfaction: stats.satisfaction, productionPerMin: Math.round(stats.finance.revenueRate * 10) / 10,
      financeNetPerMin: Math.round(stats.finance.net * 10) / 10,
      buildings: snap.buildings.length, stock: { ...snap.stock },
      patrimony: snap.buildings.reduce((sum, b) => sum + (b.invested || 0), 0) };
  });
}
export function empireSummary(state, now) {
  const cities = empireCities(state, now);
  const sum = (k) => cities.reduce((a, c) => a + (c[k] || 0), 0);
  return {
    cityCount: cities.length, maxCities: BALANCE.maxCities,
    population: sum('population'), patrimony: sum('patrimony') + state.coins,
    productionPerMin: Math.round(sum('productionPerMin') * 10) / 10,
    financeNetPerMin: Math.round(sum('financeNetPerMin') * 10) / 10,
    coins: state.coins, gems: state.gems, eventTokens: state.eventTokens || 0,
    difficulty: difficultyOf(state).id, crisisReduced: !!state.empire.crisisReduced,
    tradeRoutes: state.empire.tradeRoutes.length,
    tradeMoved: state.empire.tradeRoutes.reduce((a, r) => a + (r.totalMoved || 0), 0),
    cities,
  };
}
export function foundCityCost(state) {
  ensureEmpire(state, state.lastTick || Date.now());
  const idx = state.empire.cities.length;
  if (idx >= BALANCE.maxCities) return null;
  return { cost: BALANCE.foundCityCosts[idx], requiredLevel: BALANCE.foundCityLevels[idx] };
}
export function foundCity(state, opts, now) {
  ensureEmpire(state, now);
  syncActiveCity(state);
  const info = foundCityCost(state);
  if (!info) return { ok: false, error: `O império já tem o máximo de ${BALANCE.maxCities} cidades.` };
  const capitalLevel = Math.max(...empireCities(state, now).map((c) => c.level));
  if (capitalLevel < info.requiredLevel) {
    return { ok: false, error: `Fundar outra cidade exige uma cidade no nível ${info.requiredLevel} (maior nível atual: ${capitalLevel}).` };
  }
  if (state.coins < info.cost) return { ok: false, error: 'Moedas insuficientes para fundar a cidade.' };
  const name = String((opts && opts.name) || '').trim().replace(/\s+/g, ' ').slice(0, 24)
    || `Cidade ${state.empire.cities.length + 1}`;
  if (state.empire.cities.some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, error: 'Já existe uma cidade com esse nome no império.' };
  }
  state.coins -= info.cost;
  const fresh = createState(now);
  fresh.cityName = name;
  fresh.citySpecialization = CITY_SPECIALIZATIONS.some((s) => s.id === (opts && opts.specialization))
    ? opts.specialization : 'comercial';
  fresh.cityTheme = CITY_THEMES.some((t) => t.id === (opts && opts.theme)) ? opts.theme : 'classico';
  fresh.citySeed = String((opts && opts.seed) || name).slice(0, 40);
  fresh.terrain = generateTerrain(fresh.citySeed, opts && opts.terrainFeature);
  fresh.tutorialDone = true;
  const snap = snapshotCity(fresh, {
    id: `cidade-${nextCityUid++}`,
    emblem: String((opts && opts.emblem) || '🏙️').slice(0, 4),
    color: String((opts && opts.color) || '#2b8a3e').slice(0, 16),
    foundedAt: now,
  });
  state.empire.cities.push(normalizeCitySnapshot(snap, now));
  addLedger(state, 'empire', `Fundação da cidade ${name}`, -info.cost, 0, now);
  worldRecordHistory(state, 'fundacao', `🌱 Fundação de ${name}`,
    'Nova cidade do império registrada na linha do tempo da civilização.', now);
  if (!opts || opts.switchTo !== false) switchCity(state, snap.id, now);
  return { ok: true, city: snap, cost: info.cost };
}
export function switchCity(state, cityId, now) {
  ensureEmpire(state, now);
  if (cityId === state.empire.activeCityId) return { ok: true, cityId };
  const target = state.empire.cities.find((c) => c.id === cityId);
  if (!target) return { ok: false, error: 'Cidade não encontrada no império.' };
  accrue(state, now, () => 1);
  syncActiveCity(state);
  state.empire.activeCityId = cityId;
  applyCitySnapshot(state, target);
  // Progresso enquanto estava inativa (teto offline, uma vez por janela).
  const offline = applyOfflineCity(state, target, now);
  syncActiveCity(state);
  return { ok: true, cityId, offline };
}
function applyOfflineCity(state, snap, now) {
  const temp = tempCityState(state, snap);
  const result = applyOfflineCore(temp, now);
  writeBackCity(state, snap, temp);
  if (snap.id === state.empire.activeCityId) applyCitySnapshot(state, snap);
  return result;
}
// Tick do império: cidade ativa + inativas + comércio interno + narrativa.
// Chamado de dentro de accrue() com trava anti-recursão.
function accrueEmpire(state, now, dtMin) {
  const e = state.empire;
  if (!e || e._ticking || dtMin <= 0) return;
  e._ticking = true;
  try {
    syncActiveCity(state);
    for (const snap of e.cities) {
      if (snap.id === e.activeCityId) continue;
      const temp = tempCityState(state, snap);
      accrueCore(temp, now, () => 1);
      temp.lastSeen = now;
      writeBackCity(state, snap, temp);
    }
    processTradeRoutes(state, dtMin, now);
    maybeTriggerNarrative(state, now, Math.random, dtMin);
    checkScenario(state, now);
    syncActiveCity(state);
  } finally {
    e._ticking = false;
  }
}

// ---------- Comércio interno entre cidades ----------
export function internalPrice(state, resource, now) {
  ensureEmpire(state, now || state.lastTick || Date.now());
  syncActiveCity(state);
  const def = TRADE_RESOURCES[resource];
  if (!def) return null;
  const totalStock = state.empire.cities.reduce((a, c) => a + (c.stock[resource] || 0), 0);
  const scarcity = clamp(1.6 - totalStock / 800, 0.6, 1.8);
  return Math.round(def.basePrice * scarcity * 100) / 100;
}
export function createTradeRoute(state, opts, now) {
  ensureEmpire(state, now);
  const { fromCityId, toCityId, resource } = opts || {};
  const perMin = clamp(Number(opts && opts.perMin) || 0, 0, BALANCE.tradeRouteMaxPerMin);
  if (!TRADE_RESOURCES[resource]) return { ok: false, error: 'Recurso inválido.' };
  if (fromCityId === toCityId) return { ok: false, error: 'Origem e destino precisam ser cidades diferentes.' };
  if (!state.empire.cities.some((c) => c.id === fromCityId)
    || !state.empire.cities.some((c) => c.id === toCityId)) {
    return { ok: false, error: 'Cidade de origem ou destino não encontrada.' };
  }
  if (perMin <= 0) return { ok: false, error: 'Quantidade por minuto precisa ser maior que zero.' };
  const route = { id: `rota-${nextRouteUid++}`, fromCityId, toCityId, resource,
    perMin, createdAt: now, totalMoved: 0, totalCost: 0, lastLedgerAt: 0 };
  state.empire.tradeRoutes.push(route);
  return { ok: true, route, price: internalPrice(state, resource, now) };
}
export function deleteTradeRoute(state, routeId) {
  ensureEmpire(state, state.lastTick || Date.now());
  const before = state.empire.tradeRoutes.length;
  state.empire.tradeRoutes = state.empire.tradeRoutes.filter((r) => r.id !== routeId);
  return state.empire.tradeRoutes.length < before
    ? { ok: true } : { ok: false, error: 'Rota não encontrada.' };
}
export function processTradeRoutes(state, dtMin, now) {
  ensureEmpire(state, now);
  if (dtMin <= 0 || !state.empire.tradeRoutes.length) return { moved: 0, cost: 0 };
  syncActiveCity(state);
  let totalMoved = 0; let totalCost = 0;
  for (const route of state.empire.tradeRoutes) {
    const from = state.empire.cities.find((c) => c.id === route.fromCityId);
    const to = state.empire.cities.find((c) => c.id === route.toCityId);
    if (!from || !to) continue;
    const destStats = computeStats(tempCityState(state, to), now);
    const space = Math.max(0, destStats.storageCap - (to.stock[route.resource] || 0));
    let move = Math.min(route.perMin * dtMin, from.stock[route.resource] || 0, space);
    if (move <= 0) continue;
    const price = internalPrice(state, route.resource, now);
    const unitCost = BALANCE.tradeLogisticsCostPerUnit + price * BALANCE.tradeTaxRate;
    if (unitCost > 0 && state.coins < move * unitCost) {
      move = Math.floor(state.coins / unitCost);
      if (move <= 0) continue;
    }
    const cost = Math.round(move * unitCost);
    state.coins -= cost;
    from.stock[route.resource] -= move;
    to.stock[route.resource] = (to.stock[route.resource] || 0) + move;
    route.totalMoved = (route.totalMoved || 0) + move;
    route.totalCost = (route.totalCost || 0) + cost;
    totalMoved += move; totalCost += cost;
    if (now - (route.lastLedgerAt || 0) >= 5 * 60000 && move >= 1) {
      route.lastLedgerAt = now;
      addLedger(state, 'trade',
        `Comércio interno: ${Math.floor(move)} ${TRADE_RESOURCES[route.resource].name} ${from.name} → ${to.name} (logística+taxa)`,
        -cost, 0, now);
    }
  }
  const active = state.empire.cities.find((c) => c.id === state.empire.activeCityId);
  if (active) applyCitySnapshot(state, active);
  state.empire.lastTradeAt = now;
  return { moved: totalMoved, cost: totalCost };
}

// ---------- Cenários personalizados ----------
export function createScenario(state, opts, now) {
  ensureEmpire(state, now);
  const name = String((opts && opts.name) || '').trim().slice(0, 32);
  if (!name) return { ok: false, error: 'Dê um nome ao cenário.' };
  const objectiveType = ['population', 'production', 'coins', 'buildings'].includes(opts && opts.objectiveType)
    ? opts.objectiveType : 'population';
  const scenario = {
    id: `cenario-${nextScenarioUid++}`, name,
    startCoins: clamp(Math.floor(Number(opts.startCoins) || 5000), 0, 100000),
    startGems: clamp(Math.floor(Number(opts.startGems) || 0), 0, 1000),
    gridSize: BALANCE.territorySizes.includes(Number(opts.gridSize)) ? Number(opts.gridSize) : 8,
    objectiveType,
    target: Math.max(1, Math.floor(Number(opts.target) || 100)),
    difficulty: DIFFICULTIES[opts.difficulty] ? opts.difficulty : 'normal',
    createdAt: now, startedCityId: null, completedAt: null, rewardClaimed: false,
  };
  state.empire.scenarios.push(scenario);
  return { ok: true, scenario };
}
export function startScenario(state, scenarioId, now) {
  ensureEmpire(state, now);
  const scenario = state.empire.scenarios.find((s) => s.id === scenarioId);
  if (!scenario) return { ok: false, error: 'Cenário não encontrado.' };
  if (scenario.startedCityId) {
    return switchCity(state, scenario.startedCityId, now).ok
      ? { ok: true, scenario, resumed: true }
      : { ok: false, error: 'A cidade deste cenário não existe mais.' };
  }
  if (state.empire.cities.length >= BALANCE.maxCities) {
    return { ok: false, error: 'Império cheio: o cenário precisa de um espaço de cidade.' };
  }
  syncActiveCity(state);
  const fresh = createState(now);
  fresh.cityName = scenario.name.slice(0, 24);
  fresh.gridSize = scenario.gridSize;
  fresh.territory = BALANCE.territorySizes.indexOf(scenario.gridSize);
  fresh.citySeed = scenario.id;
  fresh.terrain = generateTerrain(scenario.id, 'planicie');
  fresh.tutorialDone = true;
  const snap = normalizeCitySnapshot(snapshotCity(fresh, {
    id: `cidade-${nextCityUid++}`, emblem: '🎯', color: '#7048e8',
    foundedAt: now, scenarioId: scenario.id,
  }), now);
  state.empire.cities.push(snap);
  scenario.startedCityId = snap.id;
  state.empire.difficulty = scenario.difficulty;
  state.coins += scenario.startCoins;
  state.gems += scenario.startGems;
  addLedger(state, 'scenario', `Cenário iniciado: ${scenario.name}`,
    scenario.startCoins, scenario.startGems, now);
  switchCity(state, snap.id, now);
  return { ok: true, scenario, city: snap };
}
export function scenarioProgress(state, scenario, now) {
  ensureEmpire(state, now);
  syncActiveCity(state);
  const snap = state.empire.cities.find((c) => c.id === scenario.startedCityId);
  if (!snap) return { current: 0, target: scenario.target, done: false, started: false };
  const temp = tempCityState(state, snap);
  const stats = computeStats(temp, now);
  const current = scenario.objectiveType === 'population' ? stats.population
    : scenario.objectiveType === 'production' ? Math.floor(stats.finance.revenueRate)
    : scenario.objectiveType === 'coins' ? state.coins
    : snap.buildings.length;
  return { current, target: scenario.target, done: current >= scenario.target, started: true };
}
export function checkScenario(state, now) {
  if (!state.empire) return null;
  syncActiveCity(state);
  for (const scenario of state.empire.scenarios) {
    if (!scenario.startedCityId || scenario.rewardClaimed) continue;
    const progress = scenarioProgress(state, scenario, now);
    if (progress.done) {
      scenario.completedAt = now;
      scenario.rewardClaimed = true;
      state.coins += BALANCE.scenarioRewardCoins;
      state.gems += BALANCE.scenarioRewardGems;
      addLedger(state, 'scenario', `Cenário concluído: ${scenario.name} 🎉`,
        BALANCE.scenarioRewardCoins, BALANCE.scenarioRewardGems, now);
      return scenario;
    }
  }
  return null;
}

// ---------- Dificuldade, políticas, personalização ----------
export function setDifficulty(state, difficultyId, crisisReduced) {
  ensureEmpire(state, state.lastTick || Date.now());
  if (!DIFFICULTIES[difficultyId]) return { ok: false, error: 'Dificuldade inválida.' };
  state.empire.difficulty = difficultyId;
  if (crisisReduced !== undefined) state.empire.crisisReduced = !!crisisReduced;
  return { ok: true, difficulty: difficultyId, crisisReduced: state.empire.crisisReduced };
}
export function setPolicy(state, kind, policyId) {
  if (!POLICIES[kind] || !POLICIES[kind].some((o) => o.id === policyId)) {
    return { ok: false, error: 'Política inválida.' };
  }
  if (!state.policies) state.policies = { taxRate: 'normal', incentive: 'nenhum' };
  const before = state.policies[kind];
  if (before !== policyId) intelPolicyBefore(state, state.lastTick || 0);
  state.policies[kind] = policyId;
  if (before !== policyId) {
    intelRecordPolicy(state, kind, before, policyId, state.lastTick || 0);
    worldRecordHistory(state, 'reforma', `🏛️ Reforma de política (${kind})`,
      `${before} → ${policyId}, com antes/depois registrado pelo assistente.`, state.lastTick || 0);
  }
  syncActiveCity(state);
  return { ok: true, policies: { ...state.policies } };
}
export function setCityTheme(state, themeId) {
  if (!CITY_THEMES.some((t) => t.id === themeId)) return { ok: false, error: 'Tema inválido.' };
  state.cityTheme = themeId;
  syncActiveCity(state);
  return { ok: true, theme: themeId };
}
export function setCitySpecialization(state, specId) {
  if (!CITY_SPECIALIZATIONS.some((s) => s.id === specId)) {
    return { ok: false, error: 'Especialização inválida.' };
  }
  state.citySpecialization = specId;
  syncActiveCity(state);
  return { ok: true, specialization: specId };
}

// ---------- Narrativa e personagens ----------
export function maybeTriggerNarrative(state, now, rng = Math.random, dtMin = 60) {
  ensureEmpire(state, now);
  const n = state.empire.narrative;
  if (n.pending) return null;
  if (computeStats(state, now).population < 50) return null;
  if (now - (n.lastAt || 0) < 6 * 3600 * 1000) return null;
  if (rng() >= 0.2 * (dtMin / 60)) return null;
  const event = NARRATIVE_EVENTS[Math.floor(rng() * NARRATIVE_EVENTS.length) % NARRATIVE_EVENTS.length];
  n.pending = { id: event.id, startedAt: now };
  n.lastAt = now;
  return event;
}
export function resolveNarrative(state, optionId, now) {
  ensureEmpire(state, now);
  const pending = state.empire.narrative.pending;
  if (!pending) return { ok: false, error: 'Nenhuma decisão pendente.' };
  const event = NARRATIVE_EVENTS.find((e) => e.id === pending.id);
  const option = event && event.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção inválida.' };
  if (option.coins < 0 && state.coins < -option.coins) {
    return { ok: false, error: 'Moedas insuficientes para esta decisão.' };
  }
  state.coins += option.coins || 0;
  state.gems += option.gems || 0;
  for (const [who, delta] of Object.entries(option.relation || {})) {
    state.empire.characters[who] = (state.empire.characters[who] || 0) + delta;
  }
  if (!Array.isArray(state.activeEffects)) state.activeEffects = [];
  state.activeEffects.push({ source: event.id, satisfaction: option.satisfaction || 0,
    productivity: option.productivity || 0, until: now + (option.durationMin || 60) * 60000 });
  state.empire.narrative.history.push({ id: event.id, optionId, at: now });
  state.empire.narrative.pending = null;
  addLedger(state, 'narrative', `${event.title} — ${option.label}`,
    option.coins || 0, option.gems || 0, now);
  syncActiveCity(state);
  return { ok: true, event, option };
}

// ---------- Programa espacial ----------
export function startSpaceMission(state, missionId, now) {
  const mission = SPACE_MISSIONS.find((m) => m.id === missionId);
  if (!mission) return { ok: false, error: 'Missão espacial desconhecida.' };
  const hasBase = state.buildings.some((b) => b.type === mission.requires && isReady(b, now));
  if (!hasBase) {
    return { ok: false, error: `Requer ${buildingDef(mission.requires).name} construído e pronto.` };
  }
  if (!Array.isArray(state.spaceMissions)) state.spaceMissions = [];
  if (state.spaceMissions.some((m) => m.missionId === missionId && !m.claimed)) {
    return { ok: false, error: 'Esta missão já está em andamento.' };
  }
  if (state.coins < mission.costCoins) return { ok: false, error: 'Moedas insuficientes para a missão.' };
  state.coins -= mission.costCoins;
  const run = { uid: `${missionId}-${now}`, missionId, startedAt: now,
    readyAt: now + mission.durationMin * 60000, claimed: false };
  state.spaceMissions.push(run);
  addLedger(state, 'space', `Missão espacial lançada: ${mission.name}`, -mission.costCoins, 0, now);
  syncActiveCity(state);
  return { ok: true, run, mission };
}
export function claimSpaceMission(state, uid, now) {
  const run = (state.spaceMissions || []).find((m) => m.uid === uid);
  if (!run) return { ok: false, error: 'Missão não encontrada.' };
  if (run.claimed) return { ok: false, error: 'Recompensa já resgatada.' };
  if (now < run.readyAt) return { ok: false, error: 'A missão ainda está em andamento.' };
  const mission = SPACE_MISSIONS.find((m) => m.id === run.missionId);
  run.claimed = true;
  state.spaceResources = (state.spaceResources || 0) + 1;
  state.coins += mission.rewardCoins;
  state.gems += mission.rewardGems;
  addLedger(state, 'space', `Missão espacial concluída: ${mission.name}`,
    mission.rewardCoins, mission.rewardGems, now);
  worldRecordHistory(state, 'espaco', `🚀 Missão espacial concluída: ${mission.name}`,
    'Programa espacial registrado na história da civilização.', now);
  syncActiveCity(state);
  return { ok: true, mission, rewardCoins: mission.rewardCoins, rewardGems: mission.rewardGems };
}


// ---------- Salvamento / migração ----------
export function serializeState(state, now) {
  ensureEmpire(state, now);
  syncActiveCity(state);
  const reference = Math.max(state.maxSeen || 0, state.lastSeen || 0, now);
  return JSON.stringify({ ...state, version: SAVE_VERSION, lastSeen: reference, lastTick: reference, maxSeen: reference });
}
function isValidState(s) {
  return s && typeof s === 'object' && (s.version === 1 || s.version === 2 || s.version === SAVE_VERSION)
    && typeof s.coins === 'number' && typeof s.gems === 'number'
    && Array.isArray(s.buildings) && typeof s.gridSize === 'number'
    && s.stats && typeof s.stats === 'object';
}
// Migração Fase 1 (v1) -> Fase 2 (v2) e saves ainda mais antigos, sem perder
// a cidade: campos novos ganham padrão; regiões com edifícios já vêm abertas.
export function migrateState(parsed, now) {
  parsed.version = SAVE_VERSION;
  parsed.buildings = parsed.buildings.filter((b) => b && BUILDINGS[b.type] && typeof b.x === 'number' && typeof b.y === 'number');
  parsed.missionsClaimed = Array.isArray(parsed.missionsClaimed) ? parsed.missionsClaimed : [];
  parsed.stats = { ...emptyStats(), ...parsed.stats };
  parsed.stats.builtByType = parsed.stats.builtByType || {};
  for (const b of parsed.buildings) {
    b.rotation = normalizeRotation(b.rotation || 0);
    if (b.specialization === undefined) b.specialization = null;
    if (!b.region) b.region = regionAt(b.x + BUILDINGS[b.type].size / 2, b.y + BUILDINGS[b.type].size / 2);
  }
  parsed.ledger = Array.isArray(parsed.ledger)
    ? parsed.ledger.filter((e) => e && typeof e.desc === 'string').slice(-BALANCE.ledgerMax) : [];
  if (typeof parsed.cityName !== 'string' || !parsed.cityName.trim()) parsed.cityName = BALANCE.defaultCityName;
  if (typeof parsed.population !== 'number' || !(parsed.population >= 0)) {
    parsed.population = computeStats({ ...parsed, population: 0, managers: [], stock: { raw: 0, goods: 0 },
      regionsUnlocked: ['centro'], activeEffects: [] }, now).populationTarget;
  }
  if (!Array.isArray(parsed.regionsUnlocked) || !parsed.regionsUnlocked.length) {
    const unlocked = new Set(['centro']);
    for (const b of parsed.buildings) unlocked.add(b.region);
    parsed.regionsUnlocked = [...unlocked];
  }
  if (!parsed.stock || typeof parsed.stock.raw !== 'number' || typeof parsed.stock.goods !== 'number') {
    parsed.stock = { raw: 0, goods: 0 };
  }
  parsed.stock.raw = Math.max(0, parsed.stock.raw);
  parsed.stock.goods = Math.max(0, parsed.stock.goods);
  parsed.managers = Array.isArray(parsed.managers)
    ? parsed.managers.filter((m) => m && managerTemplate(m.templateId)) : [];
  for (const m of parsed.managers) {
    m.level = m.level || 1; m.xp = m.xp || 0; m.stars = m.stars || 0; m.fragments = m.fragments || 0;
    if (m.assignedTo === undefined) m.assignedTo = null;
    if (!m.skill) m.skill = { ...managerTemplate(m.templateId).skill };
  }
  parsed.eventTokens = typeof parsed.eventTokens === 'number' ? parsed.eventTokens : 0;
  parsed.achievementsClaimed = Array.isArray(parsed.achievementsClaimed) ? parsed.achievementsClaimed : [];
  parsed.collectibles = Array.isArray(parsed.collectibles) ? parsed.collectibles : [];
  parsed.crisis = parsed.crisis && CRISES.some((c) => c.id === parsed.crisis.id) ? parsed.crisis : null;
  parsed.lastCrisisAt = parsed.lastCrisisAt || 0;
  parsed.activeEffects = Array.isArray(parsed.activeEffects) ? parsed.activeEffects : [];
  parsed.financeAccum = parsed.financeAccum || { minutes: 0, taxes: 0, salaries: 0, maintenance: 0 };
  parsed.treasuryDeficit = parsed.treasuryDeficit || 0;
  parsed.settings = normalizeSettings(parsed.settings, parsed.soundOn);
  parsed.soundOn = parsed.settings.sfx || parsed.settings.music;
  if (!parsed.tutorial || typeof parsed.tutorial !== 'object') {
    const veteran = parsed.tutorialDone || parsed.buildings.length > 0;
    parsed.tutorial = { step: veteran ? 99 : 0, done: !!veteran, skipped: false, introSeen: !!veteran };
    if (veteran) parsed.tutorialDone = true;
  } else {
    parsed.tutorial.step = parsed.tutorial.step || 0;
    parsed.tutorial.done = !!parsed.tutorial.done || !!parsed.tutorialDone;
    parsed.tutorial.skipped = !!parsed.tutorial.skipped;
    parsed.tutorial.introSeen = !!parsed.tutorial.introSeen || parsed.tutorial.done;
    if (parsed.tutorial.done) parsed.tutorialDone = true;
  }
  ensurePeriods(parsed, now);
  // Fase 5: save antigo vira a capital do império, sem perder nada.
  if (parsed.citySpecialization === undefined) parsed.citySpecialization = 'capital';
  if (parsed.cityTheme === undefined) parsed.cityTheme = 'classico';
  if (parsed.citySeed === undefined) parsed.citySeed = parsed.cityName;
  if (!parsed.terrain) parsed.terrain = generateTerrain(parsed.citySeed, 'planicie');
  if (!parsed.policies) parsed.policies = { taxRate: 'normal', incentive: 'nenhum' };
  if (!Array.isArray(parsed.spaceMissions)) parsed.spaceMissions = [];
  parsed.spaceResources = parsed.spaceResources || 0;
  intelNormalizeCityFields(parsed); // Fase 8: save antigo ganha padrões
  if (parsed.world && typeof parsed.world === 'object') delete parsed.world._v9; // Fase 9: renormalizar
  if (parsed.space && typeof parsed.space === 'object') delete parsed.space._v13; // Fase 13: renormalizar
  if (parsed.cosmos && typeof parsed.cosmos === 'object') delete parsed.cosmos._v14; // Fase 14: renormalizar
  if (parsed.civilizations && typeof parsed.civilizations === 'object') delete parsed.civilizations._v15; // Fase 15: renormalizar
  if (parsed.ecosystems && typeof parsed.ecosystems === 'object') delete parsed.ecosystems._v16; // Fase 16: renormalizar
  if (parsed.human && typeof parsed.human === 'object') delete parsed.human._v17; // Fase 17: renormalizar
  if (parsed.future && typeof parsed.future === 'object') delete parsed.future._v18; // Fase 18: renormalizar
  if (parsed.universe && typeof parsed.universe === 'object') delete parsed.universe._v19; // Fase 19: renormalizar
  if (parsed.expansion && typeof parsed.expansion === 'object') delete parsed.expansion._v20; // Fase 20: renormalizar
  if (parsed.postplanetary && typeof parsed.postplanetary === 'object') delete parsed.postplanetary._v21; // Fase 21: renormalizar
  if (parsed.megastructures22 && typeof parsed.megastructures22 === 'object') delete parsed.megastructures22._v22; // Fase 22: renormalizar
  if (parsed.phenomena23 && typeof parsed.phenomena23 === 'object') delete parsed.phenomena23._v23; // Fase 23: renormalizar
  if (parsed.governance24 && typeof parsed.governance24 === 'object') delete parsed.governance24._v24; // Fase 24: renormalizar
  if (parsed.regions25 && typeof parsed.regions25 === 'object') delete parsed.regions25._v25; // Fase 25: renormalizar
  if (parsed.deepTime26 && typeof parsed.deepTime26 === 'object') delete parsed.deepTime26._v26; // Fase 26: renormalizar
  if (parsed.autonomy27 && typeof parsed.autonomy27 === 'object') delete parsed.autonomy27._v27; // Fase 27: renormalizar
  if (parsed.universal28 && typeof parsed.universal28 === 'object') delete parsed.universal28._v28; // Fase 28: renormalizar
  if (parsed.consolidation29 && typeof parsed.consolidation29 === 'object') delete parsed.consolidation29._v29; // Fase 29: renormalizar
  // Fase 29 (integridade): recursos centrais sempre finitos e >= 0 na
  // migração — save adulterado/corrompido (ex.: 1e999) não vira infinito.
  for (const k of ['coins', 'gems', 'eventTokens', 'spaceResources']) {
    if (typeof parsed[k] !== 'number' || !Number.isFinite(parsed[k]) || parsed[k] < 0) parsed[k] = 0;
  }
  ensureEmpire(parsed, now); // inclui ensureIntel (campos aditivos no save v3)
  ensureConsolidation29(parsed, now); // Fase 29: consolidação aditiva
  ensureOnboarding(parsed, now); // 1.25: veterano mantém tudo visível
  // A cidade ativa do save é a fonte da verdade no topo.
  const activeSnap = parsed.empire.cities.find((c) => c.id === parsed.empire.activeCityId);
  if (activeSnap && parsed.empire.cities.length === 1) {
    Object.assign(activeSnap, snapshotCity(parsed, {
      id: activeSnap.id, emblem: activeSnap.emblem, color: activeSnap.color,
      foundedAt: activeSnap.foundedAt, scenarioId: activeSnap.scenarioId || null,
    }));
  }
  nextId = Math.max(nextId, ...parsed.buildings.map((b) => (b.id || 0) + 1), 1);
  nextManagerUid = Math.max(nextManagerUid, ...parsed.managers.map((m) => (m.uid || 0) + 1), 1);
  return parsed;
}
export function deserializeState(json, now) {
  if (!json) return { state: createState(now), recovered: false, fresh: true };
  try {
    const parsed = JSON.parse(json);
    if (!isValidState(parsed)) return { state: createState(now), recovered: true, fresh: false };
    return { state: migrateState(parsed, now), recovered: false, fresh: false };
  } catch (e) {
    return { state: createState(now), recovered: true, fresh: false };
  }
}
