// City Empire — universo persistente do servidor (Fase 10).
//
// Um único mundo global, compartilhado por todos os jogadores, que continua
// existindo com o servidor desligado/sem ninguém online: o estado fica em
// `world_state` (id=1) e o tempo avança de forma PREGUIÇOSA — ao acessar
// /api/world (ou qualquer operação do mundo), os dias decorridos desde
// `sim_at` são simulados em lote limitado (máx. 720 dias por chamada; o
// restante aparece como `pendingDays`). Não há loop contínuo nem relógio do
// cliente envolvido: só o relógio do servidor (Date.now no app) conta.
//
// Calendário: 1 dia do mundo = 1 hora real (WORLD_DAY_MS, configurável por
// env p/ testes), ano de 360 dias (12 meses × 30), estações de 90 dias com
// efeitos leves e documentados nos mercados (ver SEASON_EFFECTS /
// state.seasonal). Pausado: `sim_at` (e `epoch_at`, para manter
// sim_at − epoch_at = dia × WORLD_DAY_MS) acompanham o "agora" a cada
// acesso, então retomar nunca gera um salto acumulado.
//
// Tick diário DETERMINÍSTICO: RNG semeado por (seed do mundo + dia), sem
// Math.random no tick. Mesma seed + mesmos dias = mesmo estado, sempre.
// Civilizações NPC são as 6 da Fase 9 (mesmos ids/nomes/capitais), com
// estrutura orientada a dados (createWorldState({ civCount }) gera mais,
// ex.: 30, p/ teste de escala) e os mesmos coeficientes-base para todas —
// sem vantagem artificial escondida. Tudo com clamp, sem NaN/Infinity.
//
// Concorrência: mutex em processo (fila) serializa avanço e operações;
// a persistência usa update otimista por revision (WHERE revision = ?),
// então uma segunda instância detecta o conflito em vez de duplicar tick.
// Cache em memória invalidado por (revision, sim_at, epoch_at, paused,
// updated_at) conferidos no banco a cada acesso.
//
// Integridade: validateWorldState() é usado no admin e nos testes. Estado
// corrompido no banco gera erro claro (500, code 'world_corrupt') e NUNCA
// é apagado/sobrescrito silenciosamente.
//
// Exportações p/ testes e p/ o app:
//   WORLD_DAY_MS, MAX_CATCHUP_DAYS, WORLD_COMMODITIES, TRADE_SAVE_MAP,
//   createWorldState({seed, civCount}), tickWorldDays(state, days),
//   calendarOf(state, meta), relationLabel(score, treaties),
//   validateWorldState(state), buildWorldView(state, meta, extras),
//   getSaveStock(save, resource), adjustSaveStock(save, resource, delta),
//   preparednessPointsFor(coins, current), createWorldService(db, opts).
//
// Mapeamento de estoque do trade (save real conferido): o save guarda
// `stock.raw`/`stock.goods` (cidade ativa, sincronizado com
// empire.cities[ativa].stock) e `world.stocks.{alimentos,tech,espacial}`
// (Fase 9). As 6 commodities do universo mapeiam assim (TRADE_SAVE_MAP):
//   alimentos        -> save.world.stocks.alimentos
//   energia          -> save.world.stocks.energia   (chave nova, aditiva;
//                       ensureWorld da Fase 9 preserva chaves extras)
//   materias_primas  -> save.stock.raw
//   industriais      -> save.stock.goods
//   tecnologicos     -> save.world.stocks.tech
//   estrategicos     -> save.world.stocks.espacial

import { ensureCivilizationState, tickCivilizations, civilizationView }
  from './civilizations.mjs';
import { ensureEcosystemState, tickEcosystems, ecosystemView }
  from './ecosystems.mjs';
import { ensureHumanState, tickHuman, humanView } from './human.mjs';
import { ensureFutureState, tickFuture, futureView } from './future.mjs';
import { ensureUniverseState, tickUniverse, universeView } from './universe.mjs';
import { ensureExpansionState, tickExpansion, expansionView } from './expansion.mjs';
import { ensurePostPlanetaryState, tickPostPlanetary, postPlanetaryView }
  from './postplanetary.mjs';
import { tickMegastructures, megastructuresView }
  from './megastructures.mjs';
import { ensurePhenomenaState, tickPhenomena, phenomenaView }
  from './phenomena.mjs';
import { ensureGovernanceState, tickGovernance, governanceView }
  from './governance.mjs';
import { ensureRegions25State, tickRegions25, regions25View }
  from './regions25.mjs';
import { ensureDeepTime26State, tickDeepTime26, deepTime26View }
  from './deeptime26.mjs';
import { ensureAutonomy27State, tickAutonomy27, autonomy27View }
  from './autonomy27.mjs';
import { ensureUniversal28State, tickUniversal28, universal28View }
  from './universal28.mjs';

export const WORLD_DAY_MS = Math.max(1,
  Math.floor(Number(process.env.WORLD_DAY_MS) || 3600000));
export const MAX_CATCHUP_DAYS = 720;
export const WORLD_YEAR_DAYS = 360;
export const HISTORY_CATEGORIES = ['economia', 'comercio', 'diplomacia',
  'ambiente', 'tecnologia', 'politica', 'sociedade', 'desastre', 'projeto',
  'cultura', 'fundacao', 'lideranca', 'objetivo', 'colonizacao',
  'emergente', 'autonomia', 'governanca'];

const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
  'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const SEASONS = [
  { id: 'primavera', name: 'Primavera' }, { id: 'verao', name: 'Verão' },
  { id: 'outono', name: 'Outono' }, { id: 'inverno', name: 'Inverno' },
];
// Efeitos sazonais leves (fatores sobre oferta/demanda-alvo dos mercados):
// agricultura (alimentos), energia (calor/frio) e turismo — sem commodity
// própria, o turismo entra como demanda de industriais (bens de consumo).
const SEASON_EFFECTS = {
  primavera: { alimentos: { supply: 1.05 }, energia: { demand: 0.97 } },
  verao: { alimentos: { supply: 1.10 }, energia: { demand: 1.12 },
    industriais: { demand: 1.06 } },
  outono: { alimentos: { supply: 1.08 }, energia: { demand: 1.03 } },
  inverno: { alimentos: { supply: 0.92 }, energia: { demand: 1.15 },
    materias_primas: { demand: 1.05 } },
};
const SEASON_NOTES = {
  primavera: 'Plantio e clima ameno: oferta de alimentos +5%, demanda de energia −3%.',
  verao: 'Colheita e calor: alimentos +10% de oferta, energia +12% e turismo (industriais) +6% de demanda.',
  outono: 'Safra principal: oferta de alimentos +8%, energia +3% de demanda.',
  inverno: 'Frio: alimentos −8% de oferta, energia +15% e matérias-primas +5% de demanda.',
};

export const WORLD_COMMODITIES = {
  alimentos: { id: 'alimentos', name: 'Alimentos', emoji: '🌾', basePrice: 4 },
  energia: { id: 'energia', name: 'Energia', emoji: '⚡', basePrice: 6 },
  materias_primas: { id: 'materias_primas', name: 'Matérias-primas', emoji: '🪵', basePrice: 2 },
  industriais: { id: 'industriais', name: 'Produtos industriais', emoji: '📦', basePrice: 5 },
  tecnologicos: { id: 'tecnologicos', name: 'Produtos tecnológicos', emoji: '💠', basePrice: 40 },
  estrategicos: { id: 'estrategicos', name: 'Recursos estratégicos', emoji: '☄️', basePrice: 120 },
};
export const TRADE_SAVE_MAP = {
  alimentos: { kind: 'worldStock', key: 'alimentos' },
  energia: { kind: 'worldStock', key: 'energia' },
  materias_primas: { kind: 'stock', key: 'raw' },
  industriais: { kind: 'stock', key: 'goods' },
  tecnologicos: { kind: 'worldStock', key: 'tech' },
  estrategicos: { kind: 'worldStock', key: 'espacial' },
};
const STOCK_CAP = 1_000_000;

export function getSaveStock(save, resource) {
  const map = TRADE_SAVE_MAP[resource];
  if (!map || !save) return 0;
  const raw = map.kind === 'stock'
    ? (save.stock && save.stock[map.key])
    : (save.world && save.world.stocks && save.world.stocks[map.key]);
  const n = Number(raw);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : 0;
}

export function adjustSaveStock(save, resource, delta) {
  const map = TRADE_SAVE_MAP[resource];
  if (!map) throw new Error(`Recurso desconhecido: ${resource}`);
  const next = Math.min(STOCK_CAP, Math.max(0, getSaveStock(save, resource) + delta));
  if (map.kind === 'stock') {
    if (!save.stock) save.stock = { raw: 0, goods: 0 };
    save.stock[map.key] = next;
    const active = save.empire && Array.isArray(save.empire.cities)
      && save.empire.cities.find((c) => c.id === save.empire.activeCityId);
    if (active) {
      if (!active.stock) active.stock = { raw: 0, goods: 0 };
      active.stock[map.key] = next;
    }
  } else {
    if (!save.world || typeof save.world !== 'object') save.world = {};
    if (!save.world.stocks || typeof save.world.stocks !== 'object') save.world.stocks = {};
    save.world.stocks[map.key] = next;
    delete save.world._v9; // cliente renormaliza o mundo local ao carregar
  }
  return next;
}

// Preparo p/ catástrofes: custo crescente por ponto (200 + 40×nível atual).
export function preparednessPointCost(current) {
  return 200 + 40 * Math.max(0, Math.floor(current));
}
export function preparednessPointsFor(coins, current) {
  let level = Math.min(100, Math.max(0, Math.floor(current)));
  let budget = Math.floor(coins);
  let spent = 0;
  while (level < 100) {
    const cost = preparednessPointCost(level);
    if (budget < cost) break;
    budget -= cost; spent += cost; level += 1;
  }
  return { preparedness: level, points: level - Math.floor(current), spent };
}

// ---------- utilidades determinísticas ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round2 = (v) => Math.round(v * 100) / 100;
function hashSeed(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngFor(seed, day, salt = '') {
  let a = hashSeed(`${seed}|${day}|${salt}`);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- civilizações (Fase 9 + geração orientada a dados) ----------
const BASE_CIVS = [
  { id: 'vila_ferro', name: 'Confederação Ferrífera', emoji: '🏭', capital: 'Vila do Ferro',
    continent: 'Aurora', region: 'Planalto Central', biome: 'planalto mineral',
    government: 'Federação', spec: 'industrial', bloc: 'tecnologica',
    values: ['trabalho', 'tradicao'], cities: ['Forja Alta', 'Minas do Rio'] },
  { id: 'porto_claro', name: 'Liga dos Portos Claros', emoji: '⚓', capital: 'Porto Claro',
    continent: 'Aurora', region: 'Costa Sul', biome: 'litoral',
    government: 'República', spec: 'comercial', bloc: 'comercial',
    values: ['comercio', 'liberdade'], cities: ['Baía Serena', 'Farol do Sul'] },
  { id: 'vale_verde', name: 'Reino do Vale Verde', emoji: '🌿', capital: 'Vale Verde',
    continent: 'Aurora', region: 'Vale Central', biome: 'floresta temperada',
    government: 'Monarquia constitucional', spec: 'verde', bloc: 'verde',
    values: ['natureza', 'igualdade'], cities: ['Nascente Clara', 'Bosque Antigo'] },
  { id: 'nova_tecnica', name: 'Tecnocracia de Nova Técnica', emoji: '🤖', capital: 'Nova Técnica',
    continent: 'Aurora', region: 'Planície Leste', biome: 'planície tecnológica',
    government: 'Tecnocracia', spec: 'tecnologica', bloc: 'tecnologica',
    values: ['inovacao', 'conhecimento'], cities: ['Campus Central', 'Antena Sul'] },
  { id: 'alto_serra', name: 'Principado Alto da Serra', emoji: '⛰️', capital: 'Alto da Serra',
    continent: 'Aurora', region: 'Cordilheira Norte', biome: 'montanha fria',
    government: 'Monarquia constitucional', spec: 'cultural', bloc: 'verde',
    values: ['tradicao', 'natureza'], cities: ['Pedra Fria', 'Festival do Inverno'] },
  { id: 'ilhas_livres', name: 'Confederação das Ilhas Livres', emoji: '🏝️', capital: 'Ilha Serena',
    continent: 'Arquipélago Serena', region: 'Ilhas do Sul', biome: 'arquipélago tropical',
    government: 'Democracia participativa', spec: 'comercial', bloc: 'comercial',
    values: ['liberdade', 'comercio'], cities: ['Praia das Assembleias', 'Ponte Alta'] },
];
const SPEC_PROFILES = {
  industrial: { economy: 62, infrastructure: 58, technology: 48, culture: 40, resources: 66, trade: 55, pop: 1_900_000 },
  comercial: { economy: 64, infrastructure: 56, technology: 46, culture: 52, resources: 44, trade: 72, pop: 1_600_000 },
  verde: { economy: 50, infrastructure: 48, technology: 42, culture: 58, resources: 72, trade: 44, pop: 1_200_000 },
  tecnologica: { economy: 60, infrastructure: 62, technology: 68, culture: 56, resources: 40, trade: 58, pop: 1_400_000 },
  cultural: { economy: 48, infrastructure: 46, technology: 40, culture: 70, resources: 52, trade: 50, pop: 900_000 },
  equilibrada: { economy: 55, infrastructure: 54, technology: 48, culture: 52, resources: 55, trade: 54, pop: 1_300_000 },
};
const OBJECTIVES = {
  economy: 'Fortalecer a economia e o emprego',
  infrastructure: 'Expandir infraestrutura e saneamento',
  technology: 'Avançar em ciência e tecnologia',
  culture: 'Valorizar cultura e educação',
  resources: 'Garantir recursos e alimentos',
  trade: 'Ampliar comércio e rotas',
  approval: 'Recuperar a confiança da população',
};
const ERAS = [
  { min: 0, name: 'Fundação' }, { min: 35, name: 'Expansão' },
  { min: 52, name: 'Industrial' }, { min: 72, name: 'Digital' },
  { min: 88, name: 'Espacial' },
];
const eraOf = (tech) => [...ERAS].reverse().find((e) => tech >= e.min).name;
const GOVERNMENTS = ['República', 'Federação', 'Monarquia constitucional',
  'Democracia participativa', 'Tecnocracia', 'Conselho de cidades'];

function generatedCiv(index) {
  const specs = Object.keys(SPEC_PROFILES);
  const spec = specs[index % specs.length];
  const names = ['Aurora', 'Bruma', 'Cedro', 'Duna', 'Estrela', 'Fonte', 'Granito',
    'Horizonte', 'Íris', 'Jardim', 'Lagoa', 'Monte', 'Névoa', 'Onda', 'Pedra',
    'Quintal', 'Rio', 'Serra', 'Terra', 'Vale', 'Vento', 'Zênite', 'Alvorada',
    'Bosque'];
  const name = names[(index - BASE_CIVS.length) % names.length];
  const suffix = Math.floor((index - BASE_CIVS.length) / names.length) || '';
  const capital = `${name}${suffix ? ` ${suffix + 1}` : ''}`;
  return {
    id: `civ_${index + 1}`, name: `Civilização de ${capital}`,
    emoji: ['🏙️', '🌆', '🏛️', '🌇', '🏘️'][index % 5], capital,
    continent: ['Aurora', 'Boreal', 'Austral'][index % 3],
    region: `Região de ${capital}`,
    biome: ['planície', 'litoral', 'floresta', 'montanha', 'vale fértil'][index % 5],
    government: GOVERNMENTS[index % GOVERNMENTS.length], spec,
    bloc: ['comercial', 'verde', 'tecnologica'][index % 3],
    values: [['trabalho'], ['comercio'], ['natureza'], ['inovacao']][index % 4],
    cities: [`${capital} do Norte`, `${capital} do Sul`],
  };
}

const PROJECT_DEFS = [
  { id: 'rede_ferroviaria', name: 'Rede Ferroviária Continental', emoji: '🚄',
    desc: 'Trilhos ligando capitais e portos das civilizações.', goal: 45000,
    rewardCoins: 5000, rewardGems: 25 },
  { id: 'rede_energia_limpa', name: 'Rede de Energia Limpa', emoji: '☀️',
    desc: 'Geração renovável e armazenamento compartilhados.', goal: 55000,
    rewardCoins: 6500, rewardGems: 30 },
  { id: 'programa_cientifico', name: 'Programa Científico Internacional', emoji: '🔭',
    desc: 'Laboratórios abertos e pesquisa conjunta.', goal: 70000,
    rewardCoins: 8000, rewardGems: 40 },
  { id: 'restauracao_ambiental', name: 'Restauração Ambiental Global', emoji: '🌳',
    desc: 'Reflorestamento, rios limpos e proteção da biodiversidade.', goal: 38000,
    rewardCoins: 4500, rewardGems: 20 },
];

export function createWorldState({ seed = 'city-empire-world', civCount = 6 } = {}) {
  const count = clamp(Math.floor(civCount) || 6, 1, 200);
  const templates = [];
  for (let i = 0; i < count; i++) templates.push(BASE_CIVS[i] || generatedCiv(i));
  const civilizations = templates.map((t) => {
    const rng = rngFor(seed, 0, `civ|${t.id}`);
    const profile = SPEC_PROFILES[t.spec] || SPEC_PROFILES.equilibrada;
    const jitter = () => Math.round((rng() - 0.5) * 12);
    const civ = {
      id: t.id, name: t.name, emoji: t.emoji, capital: t.capital,
      continent: t.continent, region: t.region, biome: t.biome,
      government: t.government, spec: t.spec, bloc: t.bloc, values: [...t.values],
      population: Math.round(profile.pop * (0.8 + rng() * 0.5)),
      economy: clamp(profile.economy + jitter(), 5, 100),
      culture: clamp(profile.culture + jitter(), 0, 100),
      infrastructure: clamp(profile.infrastructure + jitter(), 0, 100),
      technology: clamp(profile.technology + jitter(), 0, 100),
      resources: clamp(profile.resources + jitter(), 0, 100),
      trade: clamp(profile.trade + jitter(), 0, 100),
      approval: clamp(52 + jitter(), 0, 100),
      focus: 'economy', objective: OBJECTIVES.economy,
      crisis: null, recoveryUntilDay: 0, lastGovChangeDay: -10000,
    };
    civ.era = eraOf(civ.technology);
    civ.objective = OBJECTIVES[lowestField(civ)];
    civ.focus = lowestField(civ);
    return civ;
  });
  const cities = [];
  for (const civ of civilizations) {
    const template = templates.find((t) => t.id === civ.id);
    const names = [civ.capital, ...template.cities];
    const shares = [0.46, 0.32, 0.22];
    names.forEach((name, i) => {
      const rng = rngFor(seed, 0, `city|${civ.id}|${i}`);
      const population = Math.round(civ.population * shares[i]);
      const development = clamp(Math.round((civ.economy + civ.infrastructure) / 2
        + (rng() - 0.5) * 14 - i * 4), 0, 100);
      cities.push({
        id: `${civ.id}:${i}`, civId: civ.id, name, population,
        development, infrastructure: clamp(civ.infrastructure - i * 5
          + Math.round((rng() - 0.5) * 10), 0, 100),
        problems: [], crisis: null, recovery: 0,
        level: clamp(1 + Math.floor(development / 12), 1, 10),
      });
    });
  }
  const markets = {};
  for (const def of Object.values(WORLD_COMMODITIES)) {
    markets[def.id] = { id: def.id, name: def.name, emoji: def.emoji,
      price: def.basePrice, basePrice: def.basePrice, supply: 100, demand: 100,
      trend: 0, history: [def.basePrice], shockSupply: 1, shockDemand: 1 };
  }
  const relations = [];
  for (let i = 0; i < civilizations.length; i++) {
    for (let j = i + 1; j < civilizations.length; j++) {
      const a = civilizations[i]; const b = civilizations[j];
      const score = clamp(affinityTarget(a, b), -100, 100);
      relations.push({ a: a.id, b: b.id, score: Math.round(score),
        treaties: score >= 55 ? ['comercial'] : [], lastTreatyDay: 0 });
    }
  }
  const state = {
    version: 1, seed: String(seed), day: 0,
    civilizations, cities, markets, relations,
    events: [], eventSeq: 0,
    environment: { climate: 0.4, temperature: 15.4, water: 72, biodiversity: 70,
      pollution: 34, vegetation: 66, soil: 68, sustainability: 48 },
    projects: PROJECT_DEFS.map((p) => ({ ...p, baseId: p.id, round: 1,
      progress: 0, completed: false, completedDay: null, announced: false })),
    archivedProjects: [],
    cycle: { id: 'estabilidade', sinceDay: 0, pressure: 0 },
    seasonal: seasonalOf(0),
    lastCatastropheDay: -10000, lastGlobalEventDay: -10000, lastEnvAlertDay: -10000,
  };
  // Fase 15: identidade/personalidade/economia/sociedade/lideranças/
  // objetivos das mesmas 6 civilizações (aditivo, sem duplicar).
  ensureCivilizationState(state);
  // Fase 16: ecossistemas regionais/planetários sobre o ambiente
  // global existente (aditivo, sem duplicar).
  ensureEcosystemState(state);
  // Fase 17: sociedade/cultura/desenvolvimento humano por civilização
  // simulada (aditivo, sem duplicar a sociedade da Fase 15).
  ensureHumanState(state);
  // Fase 18: tecnologias do futuro/novas eras por civilização simulada
  // (aditivo, sem duplicar tecnologia/sociedade existentes).
  ensureFutureState(state);
  // Fase 19: universo vivo/história/organizações sobre os sistemas
  // existentes (aditivo, sem duplicar).
  ensureUniverseState(state);
  // Fase 20: expansão cósmica (regiões/interesse simulado, aditivo).
  ensureExpansionState(state);
  // Fase 21: estágios pós-planetários das civilizações simuladas (aditivo).
  ensurePostPlanetaryState(state);
  return state;
}

function lowestField(civ) {
  const fields = ['economy', 'infrastructure', 'technology', 'culture',
    'resources', 'trade', 'approval'];
  return fields.reduce((min, f) => (civ[f] < civ[min] ? f : min), fields[0]);
}
function affinityTarget(a, b) {
  const shared = (a.values || []).filter((v) => (b.values || []).includes(v)).length;
  const opposed = [['natureza', 'trabalho'], ['liberdade', 'tradicao'],
    ['inovacao', 'tradicao']].filter(([x, y]) => ((a.values || []).includes(x)
      && (b.values || []).includes(y)) || ((a.values || []).includes(y)
      && (b.values || []).includes(x))).length;
  return shared * 14 - opposed * 12 + (a.bloc === b.bloc ? 22 : -6)
    + (a.spec === b.spec ? 6 : 0);
}
export function relationLabel(score, treaties = []) {
  if (treaties.includes('embargo')) return 'embargo';
  if (treaties.includes('alianca') || score >= 70) return 'aliado';
  if (score >= 35) return 'amigo';
  if (score <= -60) return 'hostil';
  if (score <= -30) return 'rival';
  return 'neutro';
}
function seasonalOf(day) {
  const season = SEASONS[Math.floor((day % WORLD_YEAR_DAYS) / 90)];
  return { season: season.id, seasonName: season.name,
    effects: SEASON_EFFECTS[season.id], note: SEASON_NOTES[season.id] };
}

export function calendarOf(state, meta = {}) {
  const day = Math.max(0, Math.floor(state.day || 0));
  const dayOfYear = day % WORLD_YEAR_DAYS;
  const month = Math.floor(dayOfYear / 30) + 1;
  const season = SEASONS[Math.floor(dayOfYear / 90)];
  const cycleNames = { expansao: 'Expansão', estabilidade: 'Estabilidade',
    contracao: 'Contração' };
  return {
    day, dayOfMonth: (dayOfYear % 30) + 1, month, monthName: MONTHS[month - 1],
    year: Math.floor(day / WORLD_YEAR_DAYS) + 1,
    season: season.id, seasonName: season.name,
    cycle: state.cycle.id, cycleName: cycleNames[state.cycle.id] || state.cycle.id,
    epochAt: meta.epochAt ?? null, simAt: meta.simAt ?? null,
    pendingDays: meta.pendingDays ?? 0, paused: !!meta.paused,
    dayLengthMs: meta.dayLengthMs ?? WORLD_DAY_MS,
  };
}

// ---------- tick diário ----------
const EVENT_DEFS = [
  { kind: 'crise_energetica', category: 'economia', title: 'Crise energética',
    body: 'Falhas de geração e escassez de combustível pressionam o preço da energia.',
    severity: 2, duration: [14, 40], when: (s) => s.markets.energia.price > s.markets.energia.basePrice * 1.15,
    apply: (s) => { s.markets.energia.shockSupply = Math.min(s.markets.energia.shockSupply, 0.55); } },
  { kind: 'crise_economica', category: 'economia', title: 'Crise econômica global',
    body: 'Mercados retraem e o comércio entre civilizações desacelera.',
    severity: 3, duration: [30, 70], when: (s) => s.cycle.id === 'contracao',
    apply: (s) => { for (const c of s.civilizations) c.economy = clamp(c.economy - 3, 5, 100); } },
  { kind: 'descoberta_cientifica', category: 'tecnologia', title: 'Descoberta científica',
    body: 'Pesquisadores anunciam um avanço compartilhado entre civilizações.',
    severity: 1, duration: [7, 20], when: (s) => avg(s.civilizations, 'technology') > 45,
    apply: (s) => { for (const c of s.civilizations) c.technology = clamp(c.technology + 1.2, 0, 100); } },
  { kind: 'revolucao_tecnologica', category: 'tecnologia', title: 'Revolução tecnológica',
    body: 'Uma nova geração de máquinas e redes transforma a produção.',
    severity: 2, duration: [30, 60], when: (s) => avg(s.civilizations, 'technology') > 60,
    apply: (s) => { s.markets.tecnologicos.shockDemand = Math.max(s.markets.tecnologicos.shockDemand, 1.35); } },
  { kind: 'epidemia', category: 'sociedade', title: 'Epidemia contida',
    body: 'Uma doença fictícia e abstrata exige resposta sanitária coordenada; sem destruição de cidades.',
    severity: 2, duration: [14, 35], when: () => true,
    apply: (s, rng) => { const c = pickCiv(s, rng); if (c && !c.crisis) startCrisis(s, c, 'sanitaria', 2, 21); } },
  { kind: 'clima_extremo', category: 'ambiente', title: 'Clima extremo',
    body: 'Ondas de calor e chuvas fortes afetam colheitas e reservatórios.',
    severity: 2, duration: [10, 30], when: (s) => s.environment.climate > 0.8 || s.environment.water < 55,
    apply: (s) => { s.markets.alimentos.shockSupply = Math.min(s.markets.alimentos.shockSupply, 0.7);
      s.environment.water = clamp(s.environment.water - 3, 0, 100); } },
  { kind: 'escassez', category: 'comercio', title: 'Escassez de alimentos',
    body: 'Estoques baixos elevam o preço dos alimentos nas feiras do mundo.',
    severity: 2, duration: [14, 35], when: (s) => s.markets.alimentos.price > s.markets.alimentos.basePrice * 1.2,
    apply: (s) => { s.markets.alimentos.shockDemand = Math.max(s.markets.alimentos.shockDemand, 1.3); } },
  { kind: 'investimento_global', category: 'economia', title: 'Onda de investimento',
    body: 'Investidores financiam infraestrutura e comércio em várias regiões.',
    severity: 1, duration: [20, 45], when: (s) => s.cycle.id !== 'contracao',
    apply: (s) => { for (const c of s.civilizations) { c.economy = clamp(c.economy + 1.5, 5, 100);
      c.infrastructure = clamp(c.infrastructure + 0.8, 0, 100); } } },
  { kind: 'expansao_comercial', category: 'comercio', title: 'Expansão comercial',
    body: 'Novas rotas e feiras aproximam mercados distantes.',
    severity: 1, duration: [20, 50], when: (s) => avg(s.civilizations, 'trade') > 45,
    apply: (s) => { for (const c of s.civilizations) c.trade = clamp(c.trade + 1.5, 0, 100); } },
  { kind: 'mudanca_politica', category: 'politica', title: 'Mudança política regional',
    body: 'Debates e eleições redesenham prioridades de governo.',
    severity: 1, duration: [10, 30], when: (s) => s.civilizations.some((c) => c.approval < 42),
    apply: (s, rng) => { const c = [...s.civilizations].sort((a, b) => a.approval - b.approval)[0];
      if (c) { c.approval = clamp(c.approval + 4, 0, 100); } void rng; } },
  { kind: 'projeto_internacional', category: 'projeto', title: 'Mutirão internacional',
    body: 'Civilizações reforçam os projetos coletivos em andamento.',
    severity: 1, duration: [7, 21], when: (s) => s.projects.some((p) => !p.completed),
    apply: (s) => { for (const p of s.projects) if (!p.completed) {
      p.progress = Math.min(p.goal, p.progress + p.goal * 0.02); } } },
];
const avg = (rows, field) => rows.length
  ? rows.reduce((sum, r) => sum + r[field], 0) / rows.length : 0;
function pickCiv(state, rng) {
  return state.civilizations[Math.floor(rng() * state.civilizations.length)] || null;
}
function startCrisis(state, civ, kind, severity, durationDays) {
  civ.crisis = { kind, severity: clamp(severity, 1, 3),
    startedDay: state.day, endsDay: state.day + durationDays };
  for (const city of state.cities.filter((c) => c.civId === civ.id)) {
    city.crisis = kind; city.recovery = 0;
  }
}

function tickDay(state, history) {
  state.day += 1;
  const day = state.day;
  const rng = rngFor(state.seed, day, 'tick');
  state.seasonal = seasonalOf(day);
  const season = state.seasonal.season;
  const foodRatio = state.markets.alimentos.price / state.markets.alimentos.basePrice;
  const energyRatio = state.markets.energia.price / state.markets.energia.basePrice;
  const cycleFactor = { expansao: 0.02, estabilidade: 0.004, contracao: -0.02 }[state.cycle.id];

  // --- civilizações: decisão contextual (maior déficit) + regras iguais ---
  for (const civ of state.civilizations) {
    if (day % 30 === 0) { civ.focus = lowestField(civ); civ.objective = OBJECTIVES[civ.focus]; }
    const crisisDrag = civ.crisis ? 0.04 * civ.crisis.severity : 0;
    const invest = 0.03 + (civ.economy / 100) * 0.05;
    if (civ.focus !== 'approval') civ[civ.focus] = clamp(civ[civ.focus] + invest, 0, 100);
    const profile = SPEC_PROFILES[civ.spec] || SPEC_PROFILES.equilibrada;
    for (const field of ['economy', 'infrastructure', 'technology', 'culture', 'resources', 'trade']) {
      const target = clamp(profile[field] + (field === 'technology' ? day / 360 * 2 : 0), 0, 100);
      civ[field] = clamp(civ[field] + (target - civ[field]) * 0.004
        + (rng() - 0.5) * 0.04, field === 'economy' ? 5 : 0, 100);
    }
    civ.economy = clamp(civ.economy + cycleFactor - crisisDrag
      - Math.max(0, energyRatio - 1) * 0.03, 5, 100);
    civ.technology = clamp(civ.technology + (civ.culture / 100) * 0.012, 0, 100);
    civ.resources = clamp(civ.resources
      + (civ.spec === 'verde' ? 0.02 : -0.008)
      + (state.environment.vegetation - 60) * 0.0004, 0, 100);
    const approvalTarget = clamp(28 + civ.economy * 0.32 + civ.infrastructure * 0.18
      + civ.culture * 0.14 - Math.max(0, foodRatio - 1) * 14
      - (civ.crisis ? 7 * civ.crisis.severity : 0), 0, 100);
    civ.approval = clamp(civ.approval + (approvalTarget - civ.approval) * 0.02, 0, 100);
    const growth = clamp(0.00006 + (civ.approval - 50) * 0.000002
      + (civ.economy - 50) * 0.0000015 - Math.max(0, foodRatio - 1.2) * 0.0004
      - (civ.crisis ? 0.00025 * civ.crisis.severity : 0), -0.002, 0.001);
    civ.population = clamp(Math.round(civ.population * (1 + growth)), 1000, 50_000_000);
    const newEra = eraOf(civ.technology);
    if (newEra !== civ.era) {
      civ.era = newEra;
      history.push({ day, category: 'tecnologia', region: civ.region, civId: civ.id,
        title: `${civ.name} entra na era ${newEra}`,
        body: `${civ.capital} consolida avanços e inaugura uma nova etapa histórica.` });
    }
    // crise local rara e limitada
    if (!civ.crisis && day > civ.recoveryUntilDay && rng() < 0.0012
        && state.civilizations.filter((c) => c.crisis).length < 2) {
      const kind = foodRatio > 1.3 ? 'escassez' : energyRatio > 1.3 ? 'energia'
        : state.cycle.id === 'contracao' ? 'economica'
        : state.environment.water < 50 ? 'climatica' : 'sanitaria';
      const severity = 1 + Math.floor(rng() * 2);
      startCrisis(state, civ, kind, severity, 10 + Math.floor(rng() * 20));
      history.push({ day, category: kind === 'climatica' ? 'ambiente' : 'sociedade',
        region: civ.region, civId: civ.id,
        title: `Crise ${kind} em ${civ.name}`,
        body: `${civ.capital} organiza resposta e recuperação ao longo dos próximos dias.` });
    }
    if (civ.crisis && day >= civ.crisis.endsDay) {
      const kind = civ.crisis.kind;
      civ.crisis = null;
      civ.recoveryUntilDay = day + 30;
      for (const city of state.cities.filter((c) => c.civId === civ.id)) {
        city.crisis = null; city.recovery = 35;
      }
      history.push({ day, category: 'sociedade', region: civ.region, civId: civ.id,
        title: `${civ.name} supera crise ${kind}`,
        body: `A recuperação continua nas cidades de ${civ.name}, sem perda permanente de progresso.` });
    }
    // mudança de governo rara, só com aprovação muito baixa e cooldown longo
    if (civ.approval < 26 && day - civ.lastGovChangeDay > 720 && rng() < 0.01) {
      const options = GOVERNMENTS.filter((g) => g !== civ.government);
      civ.government = options[Math.floor(rng() * options.length)];
      civ.lastGovChangeDay = day;
      civ.approval = clamp(civ.approval + 8, 0, 100);
      history.push({ day, category: 'politica', region: civ.region, civId: civ.id,
        title: `Novo governo em ${civ.name}`,
        body: `${civ.capital} adota ${civ.government.toLowerCase()} após período de baixa aprovação.` });
    }
  }

  // --- cidades vivas ---
  const civById = new Map(state.civilizations.map((c) => [c.id, c]));
  for (const city of state.cities) {
    const civ = civById.get(city.civId);
    if (!civ) continue;
    const shareTarget = civ.population * (city.name === civ.capital ? 0.46 : 0.27);
    city.population = clamp(Math.round(city.population
      + (shareTarget - city.population) * 0.01), 100, 25_000_000);
    city.development = clamp(city.development
      + ((civ.economy + civ.infrastructure) / 2 - city.development) * 0.01
      - (city.crisis ? 0.05 : 0) + (city.recovery > 0 ? 0.03 : 0), 0, 100);
    city.infrastructure = clamp(city.infrastructure
      + (civ.infrastructure - city.infrastructure) * 0.012
      - (city.crisis ? 0.04 : 0), 0, 100);
    if (city.recovery > 0) city.recovery = clamp(city.recovery + 2.5, 0, 100);
    if (city.recovery >= 100) city.recovery = 0;
    city.level = clamp(1 + Math.floor(city.development / 12), 1, 10);
    const problems = [];
    if (city.infrastructure < 42) problems.push('infraestrutura sobrecarregada');
    if (foodRatio > 1.35 && civ.resources < 55) problems.push('escassez de alimentos');
    if (state.environment.pollution > 62 && civ.spec === 'industrial') problems.push('poluição elevada');
    if (civ.economy < 38) problems.push('desemprego');
    if (city.crisis) problems.push(`crise ${city.crisis} em recuperação`);
    city.problems = problems.slice(0, 3);
  }

  // --- relações NPC-NPC ---
  for (const rel of state.relations) {
    const a = civById.get(rel.a); const b = civById.get(rel.b);
    if (!a || !b) continue;
    const target = affinityTarget(a, b)
      + ((a.trade + b.trade) / 2 - 50) * 0.25
      - (a.crisis || b.crisis ? 4 : 0);
    rel.score = clamp(rel.score + (target - rel.score) * 0.004
      + (rng() - 0.5) * 0.08, -100, 100);
    if (day % 15 === 0 && day - (rel.lastTreatyDay || 0) >= 45) {
      const before = [...rel.treaties];
      if (rel.score <= -55 && !rel.treaties.includes('embargo')) {
        rel.treaties = ['embargo'];
        history.push({ day, category: 'diplomacia', region: a.region, civId: a.id,
          title: `Embargo entre ${a.name} e ${b.name}`,
          body: 'Tensões comerciais viram embargo; rotas são redirecionadas sem destruição.' });
      } else if (rel.score > -35 && rel.treaties.includes('embargo')) {
        rel.treaties = [];
        history.push({ day, category: 'diplomacia', region: a.region, civId: a.id,
          title: `${a.name} e ${b.name} encerram embargo`,
          body: 'Negociações reabrem o comércio entre as duas civilizações.' });
      } else if (rel.score >= 72 && !rel.treaties.includes('alianca')) {
        rel.treaties = [...new Set([...rel.treaties, 'comercial', 'alianca'])];
        history.push({ day, category: 'diplomacia', region: a.region, civId: a.id,
          title: `Aliança entre ${a.name} e ${b.name}`,
          body: 'Acordos comerciais e científicos aproximam as duas civilizações.' });
      } else if (rel.score >= 50 && !rel.treaties.includes('comercial')
          && !rel.treaties.includes('embargo')) {
        rel.treaties = [...rel.treaties, 'comercial'];
      } else if (rel.score < 25) {
        rel.treaties = rel.treaties.filter((t) => t === 'embargo');
      }
      if (JSON.stringify(before) !== JSON.stringify(rel.treaties)) rel.lastTreatyDay = day;
    }
    rel.score = round2(rel.score);
  }

  // --- ciclo econômico contextual ---
  const avgEconomy = avg(state.civilizations, 'economy');
  state.cycle.pressure = clamp(state.cycle.pressure
    + (avgEconomy - 55) * 0.01 + cycleFactor * 2, -100, 100);
  if (day - state.cycle.sinceDay >= 90) {
    let next = null;
    if (state.cycle.id === 'expansao' && (state.cycle.pressure < 10 || rng() < 0.01)) next = 'estabilidade';
    else if (state.cycle.id === 'estabilidade' && state.cycle.pressure > 35) next = 'expansao';
    else if (state.cycle.id === 'estabilidade' && state.cycle.pressure < -35) next = 'contracao';
    else if (state.cycle.id === 'contracao' && state.cycle.pressure > -10) next = 'estabilidade';
    if (next) {
      state.cycle = { id: next, sinceDay: day, pressure: state.cycle.pressure * 0.4 };
      history.push({ day, category: 'economia', region: null, civId: null,
        title: `Ciclo econômico: ${next}`,
        body: 'O conjunto das civilizações entra em nova fase do ciclo econômico.' });
    }
  }

  // --- acontecimentos globais raros/contextuais + catástrofe limitada ---
  state.events = state.events.filter((e) => day <= e.endsDay);
  if (day - state.lastCatastropheDay >= 240 && rng() < 0.0012
      && state.events.length < 4) {
    const civ = pickCiv(state, rng);
    if (civ) {
      const severity = 1 + Math.floor(rng() * 2); // 1..2, impacto limitado
      const kinds = ['tempestade', 'seca', 'enchente', 'terremoto leve'];
      const kind = kinds[Math.floor(rng() * kinds.length)];
      state.lastCatastropheDay = day;
      civ.population = Math.round(civ.population * (1 - 0.001 * severity));
      civ.infrastructure = clamp(civ.infrastructure - 2 * severity, 0, 100);
      civ.approval = clamp(civ.approval - 2 * severity, 0, 100);
      if (!civ.crisis) startCrisis(state, civ, 'desastre', severity, 20 + severity * 10);
      state.events.push({ id: `ev${++state.eventSeq}`, kind: 'desastre_natural',
        title: `Desastre natural: ${kind} em ${civ.region}`,
        body: `Impacto limitado e recuperação organizada em ${civ.name}; nenhuma cidade é destruída.`,
        region: civ.region, civId: civ.id, startedDay: day,
        endsDay: day + 20 + severity * 10, severity });
      history.push({ day, category: 'desastre', region: civ.region, civId: civ.id,
        title: `Desastre natural em ${civ.region}`,
        body: `${kind} afeta ${civ.name}; a recuperação avança ao longo dos próximos dias.` });
    }
  } else if (day - state.lastGlobalEventDay >= 25 && state.events.length < 4
      && rng() < 0.03) {
    const eligible = EVENT_DEFS.filter((def) => def.when(state)
      && !state.events.some((e) => e.kind === def.kind));
    if (eligible.length) {
      const def = eligible[Math.floor(rng() * eligible.length)];
      const duration = def.duration[0]
        + Math.floor(rng() * (def.duration[1] - def.duration[0] + 1));
      const civ = ['epidemia', 'mudanca_politica'].includes(def.kind)
        ? pickCiv(state, rng) : null;
      def.apply(state, rng);
      state.lastGlobalEventDay = day;
      state.events.push({ id: `ev${++state.eventSeq}`, kind: def.kind,
        title: def.title, body: def.body, region: civ ? civ.region : null,
        civId: civ ? civ.id : null, startedDay: day, endsDay: day + duration,
        severity: def.severity });
      history.push({ day, category: def.category, region: civ ? civ.region : null,
        civId: civ ? civ.id : null, title: def.title, body: def.body });
    }
  }

  // --- ambiente global de longo prazo ---
  const env = state.environment;
  const industrialShare = state.civilizations
    .filter((c) => c.spec === 'industrial').length
    / Math.max(1, state.civilizations.length);
  const pollutionTarget = clamp(30 + industrialShare * 60
    + (avgEconomy - 50) * 0.35 - env.sustainability * 0.2, 0, 100);
  env.pollution = clamp(env.pollution + (pollutionTarget - env.pollution) * 0.01, 0, 100);
  env.climate = clamp(env.climate + (env.pollution - 42) * 0.00004
    - (env.vegetation - 60) * 0.00002, -0.5, 4);
  const seasonTemp = { primavera: 0, verao: 4, outono: -1, inverno: -5 }[season];
  env.temperature = round2(14.5 + env.climate + seasonTemp);
  env.water = clamp(env.water + ((72 - env.climate * 6) - env.water) * 0.008
    + (season === 'primavera' ? 0.02 : season === 'verao' ? -0.03 : 0), 0, 100);
  env.vegetation = clamp(env.vegetation
    + ((74 - env.pollution * 0.35) - env.vegetation) * 0.008, 0, 100);
  env.biodiversity = clamp(env.biodiversity
    + ((env.vegetation * 0.7 + env.water * 0.3 - env.pollution * 0.25)
      - env.biodiversity) * 0.008, 0, 100);
  env.soil = clamp(env.soil + ((env.vegetation * 0.6 + 28) - env.soil) * 0.006, 0, 100);
  const greenShare = state.civilizations.filter((c) => c.spec === 'verde').length
    / Math.max(1, state.civilizations.length);
  env.sustainability = clamp(env.sustainability
    + ((38 + greenShare * 45 + avg(state.civilizations, 'technology') * 0.25)
      - env.sustainability) * 0.006, 0, 100);
  if (env.pollution > 68 && day - state.lastEnvAlertDay >= 180) {
    state.lastEnvAlertDay = day;
    history.push({ day, category: 'ambiente', region: null, civId: null,
      title: 'Alerta ambiental global',
      body: 'Poluição elevada pressiona água, solo e biodiversidade; projetos de restauração ganham prioridade.' });
  }

  // --- projetos internacionais (NPCs contribuem todo dia) ---
  for (const project of state.projects) {
    if (!project.completed) {
      const npcDaily = state.civilizations.reduce(
        (sum, c) => sum + c.economy * 0.9, 0);
      project.progress = Math.min(project.goal, project.progress + npcDaily);
      if (project.progress >= project.goal) {
        project.completed = true;
        project.completedDay = day;
      }
    }
    if (project.completed && !project.announced) {
      project.announced = true;
      if (project.baseId === 'restauracao_ambiental') {
        env.vegetation = clamp(env.vegetation + 3, 0, 100);
        env.biodiversity = clamp(env.biodiversity + 2, 0, 100);
      }
      if (project.baseId === 'rede_energia_limpa') {
        state.markets.energia.shockSupply = Math.max(state.markets.energia.shockSupply, 1.15);
      }
      history.push({ day, category: 'projeto', region: null, civId: null,
        title: `Projeto concluído: ${project.name}`,
        body: 'Contribuições de civilizações e jogadores completaram o projeto coletivo. Recompensas podem ser resgatadas por quem contribuiu.' });
    }
  }
  // rotação: 30 dias após concluir, o projeto volta como nova rodada (id
  // novo); a rodada antiga fica arquivada p/ resgate tardio da recompensa.
  for (let i = 0; i < state.projects.length; i++) {
    const project = state.projects[i];
    if (project.completed && project.completedDay !== null
        && day - project.completedDay >= 30) {
      state.archivedProjects.push(project);
      state.archivedProjects = state.archivedProjects.slice(-12);
      const def = PROJECT_DEFS.find((p) => p.id === project.baseId);
      const round = project.round + 1;
      state.projects[i] = { ...def, id: `${def.id}_r${round}`, baseId: def.id,
        round, goal: Math.round(def.goal * Math.pow(1.15, round - 1)),
        progress: 0, completed: false, completedDay: null, announced: false };
    }
  }

  // --- mercados: oferta/demanda, sazonalidade e propagação entre cadeias ---
  const ratio = (id) => state.markets[id].price / state.markets[id].basePrice;
  const propagation = {
    alimentos: 1 + Math.max(0, ratio('energia') - 1) * 0.10,
    energia: 1,
    materias_primas: 1 + Math.max(0, ratio('industriais') - 1) * 0.12,
    industriais: 1 + Math.max(0, ratio('energia') - 1) * 0.35
      + Math.max(0, ratio('materias_primas') - 1) * 0.15,
    tecnologicos: 1 + Math.max(0, ratio('energia') - 1) * 0.20
      + Math.max(0, ratio('industriais') - 1) * 0.15,
    estrategicos: 1 + Math.max(0, ratio('tecnologicos') - 1) * 0.10,
  };
  const civSupply = {
    alimentos: avg(state.civilizations, 'resources'),
    energia: avg(state.civilizations, 'infrastructure'),
    materias_primas: avg(state.civilizations, 'resources'),
    industriais: avg(state.civilizations, 'economy'),
    tecnologicos: avg(state.civilizations, 'technology'),
    estrategicos: avg(state.civilizations, 'technology'),
  };
  for (const market of Object.values(state.markets)) {
    market.shockSupply = clamp(market.shockSupply
      + (1 - market.shockSupply) * 0.015, 0.3, 1.6);
    market.shockDemand = clamp(market.shockDemand
      + (1 - market.shockDemand) * 0.015, 0.5, 1.8);
    const seasonal = (SEASON_EFFECTS[season] || {})[market.id] || {};
    const supplyTarget = clamp((66 + civSupply[market.id] * 0.5)
      * market.shockSupply * (seasonal.supply || 1)
      * (market.id === 'alimentos' ? clamp(env.water / 72, 0.7, 1.15) : 1), 15, 220);
    const demandTarget = clamp((58 + avgEconomy * 0.5
      + (state.cycle.id === 'expansao' ? 8 : state.cycle.id === 'contracao' ? -8 : 0))
      * market.shockDemand * (seasonal.demand || 1), 15, 220);
    market.supply = round2(clamp(market.supply
      + (supplyTarget - market.supply) * 0.05, 10, 250));
    market.demand = round2(clamp(market.demand
      + (demandTarget - market.demand) * 0.05, 10, 250));
    const targetPrice = market.basePrice
      * clamp(market.demand / Math.max(1, market.supply), 0.4, 2.5)
      * propagation[market.id];
    const previous = market.price;
    market.price = round2(clamp(market.price + (targetPrice - market.price) * 0.25
      + (rng() - 0.5) * market.basePrice * 0.01,
    market.basePrice * 0.35, market.basePrice * 3));
    const ref = market.history[Math.max(0, market.history.length - 8)] || previous;
    market.trend = ref > 0 ? round2((market.price - ref) / ref) : 0;
    market.history.push(market.price);
    if (market.history.length > 60) market.history.splice(0, market.history.length - 60);
  }
  // Fase 15: civilizações autônomas (economia/sociedade/decisões semanais
  // escalonadas/diplomacia e governança mensais) — agregado e determinístico.
  tickCivilizations(state, history);
  // Fase 16: ecossistemas/biodiversidade/clima por região e planeta
  // (agregado, determinístico; alimenta o ambiente global existente).
  tickEcosystems(state, history);
  // Fase 17: sociedade avançada/cultura/desenvolvimento humano
  // (agregado, determinístico; crenças fictícias sem privilégio).
  tickHuman(state, history);
  // Fase 18: tecnologias do futuro/transformação das civilizações
  // (agregado, determinístico; IA supervisionada, sem controle retirado).
  tickFuture(state, history);
  // Fase 19: universo vivo (dimensões/vitalidade/fases históricas,
  // acontecimentos emergentes com causa, organizações e história) —
  // agregado e determinístico, evolui na ausência dentro dos limites.
  tickUniverse(state, history);
  // Fase 20: regiões interestelares e expedições simuladas rotuladas —
  // agregado e determinístico, sem tocar progresso de jogadores.
  tickExpansion(state, history);
  // Fase 21: civilizações simuladas nos estágios pós-planetários —
  // agregado e determinístico, mesmos tetos do jogador.
  tickPostPlanetary(state, history);
  // Fase 22: megaconstruções simuladas no mesmo catálogo/tetos —
  // agregado e determinístico, sem tocar progresso de jogadores.
  tickMegastructures(state, history);
  // Fase 23: fenômenos/ciência das civilizações simuladas no mesmo
  // catálogo/tetos — agregado e determinístico.
  tickPhenomena(state, history);
  // Fase 24: governança cósmica das civilizações simuladas nas
  // mesmas regras/tetos — agregado e determinístico.
  tickGovernance(state, history);
  // Fase 25: regiões/redes das civilizações simuladas nos mesmos
  // tetos — agregado e determinístico.
  tickRegions25(state, history);
  // Fase 26: tempo universal resumido das civilizações simuladas —
  // agregado e determinístico, tempo autoritativo do servidor.
  tickDeepTime26(state, history);
  // Fase 27: autonomia total das civilizações simuladas — decisões
  // mensais explicáveis, agregado e determinístico, sem API externa.
  tickAutonomy27(state, history);
  tickUniversal28(state, history);
}

// Avança `days` dias (mutando `state`) e devolve as entradas de histórico
// geradas pela simulação — histórico SÓ nasce aqui (nunca de ação de jogador).
export function tickWorldDays(state, days) {
  const total = clamp(Math.floor(days) || 0, 0, 100000);
  const history = [];
  for (let i = 0; i < total; i++) tickDay(state, history);
  return { days: total, history };
}

export function validateWorldState(state) {
  const problems = [];
  const bad = (msg) => problems.push(msg);
  if (!state || typeof state !== 'object' || Array.isArray(state)) {
    return { ok: false, problems: ['estado não é um objeto'] };
  }
  if (!Number.isInteger(state.day) || state.day < 0) bad('day inválido');
  const scanFinite = (value, path) => {
    if (typeof value === 'number' && !Number.isFinite(value)) bad(`${path} não é finito`);
    else if (Array.isArray(value)) value.forEach((v, i) => scanFinite(v, `${path}[${i}]`));
    else if (value && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) scanFinite(v, `${path}.${k}`);
    }
  };
  scanFinite(state, 'state');
  const civIds = new Set();
  if (!Array.isArray(state.civilizations) || !state.civilizations.length) {
    bad('civilizations ausente/vazio');
  } else {
    for (const civ of state.civilizations) {
      if (!civ.id || civIds.has(civ.id)) bad(`civilização duplicada/sem id: ${civ.id}`);
      civIds.add(civ.id);
      for (const f of ['economy', 'culture', 'infrastructure', 'technology',
        'resources', 'trade', 'approval']) {
        if (!(civ[f] >= 0 && civ[f] <= 100)) bad(`${civ.id}.${f} fora de 0..100`);
      }
      if (!(civ.population > 0)) bad(`${civ.id}.population inválida`);
      // Fase 15 (quando presentes): limites econômicos/sociais reais.
      if (civ.treasury !== undefined && !(civ.treasury >= 0)) bad(`${civ.id}.treasury inválido`);
      if (civ.debt !== undefined && !(civ.debt >= 0)) bad(`${civ.id}.debt inválida`);
      if (civ.stocks) for (const [k, v] of Object.entries(civ.stocks)) {
        if (!(v >= 0)) bad(`${civ.id}.stocks.${k} negativo`);
      }
      if (civ.society) for (const f of ['employment', 'unemployment',
        'education', 'health', 'inequality', 'satisfaction', 'qol', 'socialDev']) {
        if (civ.society[f] !== undefined
            && !(civ.society[f] >= 0 && civ.society[f] <= 100)) {
          bad(`${civ.id}.society.${f} fora de 0..100`);
        }
      }
      if (civ.goal && !(civ.goal.progressPct >= 0 && civ.goal.progressPct <= 100)) {
        bad(`${civ.id}.goal.progressPct fora de 0..100`);
      }
      if (Array.isArray(civ.series) && civ.series.length > 40) {
        bad(`${civ.id}.series acima do teto`);
      }
    }
  }
  const cityIds = new Set();
  for (const city of state.cities || []) {
    if (!city.id || cityIds.has(city.id)) bad(`cidade duplicada/sem id: ${city.id}`);
    cityIds.add(city.id);
    if (!civIds.has(city.civId)) bad(`cidade ${city.id} com civId órfão`);
    if (!(city.population > 0)) bad(`cidade ${city.id} população inválida`);
    for (const f of ['development', 'infrastructure', 'recovery']) {
      if (!(city[f] >= 0 && city[f] <= 100)) bad(`cidade ${city.id}.${f} fora de 0..100`);
    }
  }
  for (const id of Object.keys(WORLD_COMMODITIES)) {
    const m = state.markets && state.markets[id];
    if (!m) { bad(`mercado ${id} ausente`); continue; }
    if (!(m.price > 0) || !(m.basePrice > 0)) bad(`mercado ${id} preço inválido`);
    if (!Array.isArray(m.history) || m.history.length > 60
        || m.history.some((p) => !(p > 0))) bad(`mercado ${id} histórico inválido`);
    if (!(m.supply > 0 && m.supply <= 300) || !(m.demand > 0 && m.demand <= 300)) {
      bad(`mercado ${id} oferta/demanda fora da faixa`);
    }
  }
  const pairs = new Set();
  for (const rel of state.relations || []) {
    if (!civIds.has(rel.a) || !civIds.has(rel.b) || rel.a === rel.b) {
      bad(`relação órfã: ${rel.a}|${rel.b}`);
    }
    const key = [rel.a, rel.b].sort().join('|');
    if (pairs.has(key)) bad(`relação duplicada: ${key}`);
    pairs.add(key);
    if (!(rel.score >= -100 && rel.score <= 100)) bad(`relação ${key} score fora de -100..100`);
    if (!Array.isArray(rel.treaties)) bad(`relação ${key} treaties inválido`);
  }
  const projectIds = new Set();
  for (const p of [...(state.projects || []), ...(state.archivedProjects || [])]) {
    if (!p.id || projectIds.has(p.id)) bad(`projeto duplicado/sem id: ${p.id}`);
    projectIds.add(p.id);
    if (!(p.goal > 0) || !(p.progress >= 0)) bad(`projeto ${p.id} meta/progresso inválido`);
  }
  for (const e of state.events || []) {
    if (!(e.endsDay >= e.startedDay)) bad(`evento ${e.id} janela inválida`);
    if (e.civId && !civIds.has(e.civId)) bad(`evento ${e.id} civId órfão`);
  }
  const env = state.environment || {};
  for (const f of ['water', 'biodiversity', 'pollution', 'vegetation', 'soil', 'sustainability']) {
    if (!(env[f] >= 0 && env[f] <= 100)) bad(`environment.${f} fora de 0..100`);
  }
  // Fase 16 (quando presente): ecossistemas dentro das faixas.
  if (state.ecosystems && state.ecosystems.regions) {
    for (const [civId, r] of Object.entries(state.ecosystems.regions)) {
      for (const f of ['water', 'vegetation', 'soil', 'resources',
        'biodiversity', 'pollution', 'emissions', 'health']) {
        if (!(r[f] >= 0 && r[f] <= 100)) bad(`ecosystems.${civId}.${f} fora de 0..100`);
      }
      if (!(r.protectedShare >= 0 && r.protectedShare <= 60)) {
        bad(`ecosystems.${civId}.protectedShare fora de 0..60`);
      }
      for (const [g, v] of Object.entries(r.groups || {})) {
        if (!(v >= 0 && v <= 100)) bad(`ecosystems.${civId}.groups.${g} fora de 0..100`);
      }
    }
    for (const [destId, planet] of Object.entries(state.ecosystems.planets || {})) {
      for (const f of ['water', 'resources', 'habitability', 'vegetation',
        'fauna', 'biodiversity', 'pollution']) {
        if (!(planet[f] >= 0 && planet[f] <= 100)) {
          bad(`ecosystems.planets.${destId}.${f} fora de 0..100`);
        }
      }
      if (planet.lifeStatus === 'sem_vida_conhecida'
          && (planet.vegetation > 0 || planet.fauna > 0
            || planet.biodiversity > 0)) {
        bad(`ecosystems.planets.${destId} com vida presumida sem justificativa`);
      }
    }
    if (Array.isArray(state.ecosystems.series)
        && state.ecosystems.series.length > 40) {
      bad('ecosystems.series acima do teto');
    }
  }
  // Fase 17 (quando presente): desenvolvimento humano dentro das faixas;
  // crenças fictícias sem privilégio (postura plural é o padrão).
  if (state.humanDev && state.humanDev.civs) {
    for (const [civId, rec] of Object.entries(state.humanDev.civs)) {
      for (const f of ['education', 'health', 'wellbeing', 'culture',
        'tourism', 'trust', 'approval', 'participation', 'mobility',
        'inequality', 'cohesion', 'laborQuality', 'techUnemployment',
        'requalification', 'development']) {
        if (!(rec[f] >= 0 && rec[f] <= 100)) {
          bad(`humanDev.${civId}.${f} fora de 0..100`);
        }
      }
      if (!(rec.lifeExpectancy >= 45 && rec.lifeExpectancy <= 95)) {
        bad(`humanDev.${civId}.lifeExpectancy fora de 45..95`);
      }
      const classSum = rec.classes
        ? (rec.classes.baixa || 0) + (rec.classes.media || 0)
          + (rec.classes.alta || 0) : 0;
      if (!(classSum > 90 && classSum < 110)) {
        bad(`humanDev.${civId}.classes não soma ~100`);
      }
      const beliefSum = rec.belief && rec.belief.shares
        ? Object.values(rec.belief.shares).reduce((a, v) => a + v, 0) : 0;
      if (!(beliefSum > 90 && beliefSum < 110)) {
        bad(`humanDev.${civId}.belief.shares não soma ~100`);
      }
    }
    if (Array.isArray(state.humanDev.series)
        && state.humanDev.series.length > 40) {
      bad('humanDev.series acima do teto');
    }
  }
  // Fase 18 (quando presente): tecnologias do futuro dentro das faixas;
  // era alcançada entre 8 e 13, ramos 0..5, sem NaN (scanFinite acima).
  if (state.futureTech && state.futureTech.civs) {
    for (const [civId, rec] of Object.entries(state.futureTech.civs)) {
      for (const f of ['techIndex', 'ai', 'robotics', 'biotech',
        'computing', 'energyFuture', 'industryFuture', 'transportFuture',
        'urbanFuture', 'automation', 'productivity', 'circularity',
        'visualTransformation', 'laborDisplacement',
        'requalificationNeed', 'forecastConfidence']) {
        if (!(rec[f] >= 0 && rec[f] <= 100)) {
          bad(`futureTech.${civId}.${f} fora de 0..100`);
        }
      }
      if (!(rec.eraIndex >= 8 && rec.eraIndex <= 13)) {
        bad(`futureTech.${civId}.eraIndex fora de 8..13`);
      }
      for (const [branch, level] of Object.entries(rec.branches || {})) {
        if (!(level >= 0 && level <= 5)) {
          bad(`futureTech.${civId}.branches.${branch} fora de 0..5`);
        }
      }
      if (rec.energy && !(rec.energy.shortageFactor >= 0.35
          && rec.energy.shortageFactor <= 1)) {
        bad(`futureTech.${civId}.energy.shortageFactor fora da faixa`);
      }
    }
    if (Array.isArray(state.futureTech.series)
        && state.futureTech.series.length > 40) {
      bad('futureTech.series acima do teto');
    }
  }
  // Fase 19 (quando presente): universo vivo dentro das faixas; história
  // e séries com teto, dimensões/vitalidade 0..100, sem NaN (scanFinite).
  if (state.universe19 && state.universe19.civs) {
    for (const [civId, rec] of Object.entries(state.universe19.civs)) {
      if (!(rec.vitality >= 0 && rec.vitality <= 100)) {
        bad(`universe19.${civId}.vitality fora de 0..100`);
      }
      for (const [dim, v] of Object.entries(rec.dimensions || {})) {
        if (!(v >= 0 && v <= 100)) {
          bad(`universe19.${civId}.dimensions.${dim} fora de 0..100`);
        }
      }
      if (!['ascensao', 'estabilidade', 'declinio', 'crise',
        'recuperacao'].includes(rec.phase)) {
        bad(`universe19.${civId}.phase inválida`);
      }
      if (Array.isArray(rec.series) && rec.series.length > 40) {
        bad(`universe19.${civId}.series acima do teto`);
      }
    }
    if (Array.isArray(state.universe19.history)
        && state.universe19.history.length > 400) {
      bad('universe19.history acima do teto');
    }
    if (Array.isArray(state.universe19.series)
        && state.universe19.series.length > 60) {
      bad('universe19.series acima do teto');
    }
  }
  // Fase 20 (quando presente): regiões dentro das faixas e tetos.
  if (state.expansion20 && state.expansion20.regions) {
    for (const [regionId, rec] of Object.entries(state.expansion20.regions)) {
      if (!(rec.knowledge >= 0 && rec.knowledge <= 100)) {
        bad(`expansion20.${regionId}.knowledge fora de 0..100`);
      }
      for (const [civId, v] of Object.entries(rec.interest || {})) {
        if (!(v >= 0 && v <= 100)) {
          bad(`expansion20.${regionId}.interest.${civId} fora de 0..100`);
        }
      }
    }
    if (Array.isArray(state.expansion20.history)
        && state.expansion20.history.length > 200) {
      bad('expansion20.history acima do teto');
    }
  }
  // Fase 21 (quando presente): estágios/colônias dentro das faixas.
  if (state.postplanetary21 && state.postplanetary21.civs) {
    for (const [civId, rec] of Object.entries(state.postplanetary21.civs)) {
      if (!(rec.score >= 0 && rec.score <= 100)) {
        bad(`postplanetary21.${civId}.score fora de 0..100`);
      }
      if (!(rec.stageIndex >= 0 && rec.stageIndex <= 6)) {
        bad(`postplanetary21.${civId}.stageIndex fora de 0..6`);
      }
      if (!(rec.colonies >= 0 && rec.colonies <= 6)) {
        bad(`postplanetary21.${civId}.colonies fora de 0..6`);
      }
    }
    if (Array.isArray(state.postplanetary21.history)
        && state.postplanetary21.history.length > 200) {
      bad('postplanetary21.history acima do teto');
    }
  }
  // Fase 22 (quando presente): construções/prestígio dentro das faixas.
  if (state.megastructures22 && state.megastructures22.civs) {
    for (const [civId, rec] of Object.entries(state.megastructures22.civs)) {
      if (!Array.isArray(rec.built) || rec.built.length > 16) {
        bad(`megastructures22.${civId}.built fora do teto`);
      }
      if (!(rec.prestige >= 0)) {
        bad(`megastructures22.${civId}.prestige negativo`);
      }
    }
    if (Array.isArray(state.megastructures22.history)
        && state.megastructures22.history.length > 200) {
      bad('megastructures22.history acima do teto');
    }
  }
  // Fase 23 (quando presente): contadores/prestígio dentro dos tetos.
  if (state.phenomena23 && state.phenomena23.civs) {
    for (const [civId, rec] of Object.entries(state.phenomena23.civs)) {
      if (!(rec.centers >= 0 && rec.centers <= 24)) {
        bad(`phenomena23.${civId}.centers fora do teto`);
      }
      if (!(rec.research >= 0 && rec.research <= 16)) {
        bad(`phenomena23.${civId}.research fora do teto`);
      }
      if (!(rec.discoveries >= 0 && rec.discoveries <= 8)) {
        bad(`phenomena23.${civId}.discoveries fora do teto`);
      }
      if (!(rec.phenomenaKnown >= 0 && rec.phenomenaKnown <= 10)) {
        bad(`phenomena23.${civId}.phenomenaKnown fora do teto`);
      }
      if (!(rec.prestige >= 0)) {
        bad(`phenomena23.${civId}.prestige negativo`);
      }
    }
    if (Array.isArray(state.phenomena23.history)
        && state.phenomena23.history.length > 200) {
      bad('phenomena23.history acima do teto');
    }
  }
  // Fase 24 (quando presente): contadores/prestígio dentro dos tetos.
  if (state.governance24 && state.governance24.civs) {
    for (const [civId, rec] of Object.entries(state.governance24.civs)) {
      if (!(rec.organizations >= 0 && rec.organizations <= 4)) {
        bad(`governance24.${civId}.organizations fora do teto`);
      }
      if (!(rec.laws >= 0 && rec.laws <= 8)) {
        bad(`governance24.${civId}.laws fora do teto`);
      }
      if (!(rec.contributed >= 0)) {
        bad(`governance24.${civId}.contributed negativo`);
      }
      if (!(rec.prestige >= 0)) {
        bad(`governance24.${civId}.prestige negativo`);
      }
    }
    if (Array.isArray(state.governance24.history)
        && state.governance24.history.length > 200) {
      bad('governance24.history acima do teto');
    }
    if (Array.isArray(state.governance24.orgs)) {
      for (const org of state.governance24.orgs) {
        if (!(org.fundBalance >= 0
          && org.fundBalance <= 200000000)) {
          bad(`governance24.${org.id}.fundBalance fora do teto`);
        }
        if (!(org.stability >= 0 && org.stability <= 100)) {
          bad(`governance24.${org.id}.stability fora do teto`);
        }
      }
    }
  }
  // Fase 25 (quando presente): regiões/redes/reserva dentro dos tetos.
  if (state.regions25 && state.regions25.civs) {
    for (const [civId, rec] of Object.entries(state.regions25.civs)) {
      if (!(Array.isArray(rec.built) && rec.built.length <= 16)) {
        bad(`regions25.${civId}.built fora do teto`);
      }
      if (!(rec.regions >= 0 && rec.regions <= 9)) {
        bad(`regions25.${civId}.regions fora do teto`);
      }
      if (!(rec.reserve >= 0 && rec.reserve <= 200000)) {
        bad(`regions25.${civId}.reserve fora do teto`);
      }
      if (!(rec.prestige >= 0)) {
        bad(`regions25.${civId}.prestige negativo`);
      }
    }
    if (Array.isArray(state.regions25.history)
        && state.regions25.history.length > 200) {
      bad('regions25.history acima do teto');
    }
  }
  // Fase 26 (quando presente): tempo universal dentro dos tetos.
  if (state.deepTime26) {
    const dt26 = state.deepTime26;
    if (!(dt26.eraIndex >= 0 && dt26.eraIndex <= 6)) {
      bad('deepTime26.eraIndex fora do teto');
    }
    if (!(dt26.epochDay >= 0)) bad('deepTime26.epochDay negativo');
    if (dt26.civs) {
      for (const [civId, rec] of Object.entries(dt26.civs)) {
        if (!(rec.vitality >= 0 && rec.vitality <= 100)) {
          bad(`deepTime26.${civId}.vitality fora do teto`);
        }
        if (!(rec.prestige >= 0)) {
          bad(`deepTime26.${civId}.prestige negativo`);
        }
      }
    }
    if (dt26.resources) {
      for (const [rid, rec] of Object.entries(dt26.resources)) {
        if (!(rec.reserve >= 0)) bad(`deepTime26.${rid}.reserve negativa`);
        const known = (rec.initial || 0) + (rec.regenerated || 0)
          + (rec.discovered || 0);
        if (rec.reserve > known - (rec.extracted || 0) + 1) {
          bad(`deepTime26.${rid} viola conservação`);
        }
      }
    }
    if (Array.isArray(dt26.history) && dt26.history.length > 200) {
      bad('deepTime26.history acima do teto');
    }
  }
  // Fase 27 (quando presente): autonomia dentro dos tetos.
  if (state.autonomy27) {
    const au27 = state.autonomy27;
    if (au27.agents) {
      for (const [civId, rec] of Object.entries(au27.agents)) {
        if (!(rec.adaptation >= 0 && rec.adaptation <= 100)) {
          bad(`autonomy27.${civId}.adaptation fora do teto`);
        }
        if (!(rec.environment >= 0 && rec.environment <= 100)) {
          bad(`autonomy27.${civId}.environment fora do teto`);
        }
        if (!(rec.prestige >= 0)) {
          bad(`autonomy27.${civId}.prestige negativo`);
        }
        if (Array.isArray(rec.decisions) && rec.decisions.length > 24) {
          bad(`autonomy27.${civId}.decisions acima do teto`);
        }
      }
    }
    if (Array.isArray(au27.history) && au27.history.length > 200) {
      bad('autonomy27.history acima do teto');
    }
  }
  // Fase 28 (quando presente): universal dentro dos tetos.
  if (state.universal28) {
    const u28 = state.universal28;
    if (!(u28.priceIndex >= 0.5 && u28.priceIndex <= 2)) {
      bad('universal28.priceIndex fora do teto');
    }
    if (u28.civs) {
      for (const [civId, rec] of Object.entries(u28.civs)) {
        for (const k of ['development', 'inequality', 'stability',
          'corruption', 'integration', 'tension']) {
          if (!(rec[k] >= 0 && rec[k] <= 100)) {
            bad(`universal28.${civId}.${k} fora do teto`);
          }
        }
        if (!(rec.prestige >= 0)) bad(`universal28.${civId}.prestige negativo`);
        if (Array.isArray(rec.decisions) && rec.decisions.length > 24) {
          bad(`universal28.${civId}.decisions acima do teto`);
        }
      }
    }
    if (Array.isArray(u28.history) && u28.history.length > 200) {
      bad('universal28.history acima do teto');
    }
    if (Array.isArray(u28.crises) && u28.crises.length > 40) {
      bad('universal28.crises acima do teto');
    }
  }
  if (!['expansao', 'estabilidade', 'contracao'].includes(state.cycle && state.cycle.id)) {
    bad('cycle inválido');
  }
  return { ok: problems.length === 0, problems };
}

// ---------- visão pública (contrato /api/world) ----------
export function projectView(p) {
  return { id: p.id, name: p.name, emoji: p.emoji, desc: p.desc, goal: p.goal,
    progress: Math.floor(p.progress), completed: !!p.completed,
    rewardCoins: p.rewardCoins, rewardGems: p.rewardGems };
}
export function buildWorldView(state, meta, { history = [], changesSince = [],
  player = null } = {}) {
  return {
    ok: true,
    revision: meta.revision,
    serverNow: meta.serverNow,
    calendar: calendarOf(state, meta),
    // Fase 15: visão completa da civilização autônoma (bandeira,
    // personalidade, tesouro/estoques, sociedade, lideranças, objetivo,
    // colônias, decisões e série p/ gráficos) — campos antigos preservados.
    civilizations: (ensureCivilizationState(state), state.civilizations)
      .map((c) => civilizationView(c, state)),
    cities: state.cities.map((c) => ({
      id: c.id, civId: c.civId, name: c.name,
      population: Math.round(c.population), development: round2(c.development),
      infrastructure: round2(c.infrastructure), problems: [...c.problems],
      crisis: c.crisis, recovery: round2(c.recovery), level: c.level,
      needs: c.needs || [], qol: c.qol ?? null,
    })),
    markets: Object.values(state.markets).map((m) => ({
      id: m.id, name: m.name, emoji: m.emoji, price: m.price,
      basePrice: m.basePrice, supply: m.supply, demand: m.demand,
      trend: m.trend, history: [...m.history],
    })),
    relations: state.relations.map((r) => ({
      a: r.a, b: r.b, score: round2(r.score),
      label: relationLabel(r.score, r.treaties), treaties: [...r.treaties],
    })),
    events: state.events.map((e) => ({ id: e.id, kind: e.kind, title: e.title,
      body: e.body, region: e.region, civId: e.civId,
      startedDay: e.startedDay, endsDay: e.endsDay, severity: e.severity })),
    environment: Object.fromEntries(Object.entries(state.environment)
      .map(([k, v]) => [k, typeof v === 'number' ? round2(v) : v])),
    // Fase 16: ecossistemas por região/planeta + relatório ambiental.
    ecosystems: ecosystemView(state),
    // Fase 17: sociedade/cultura/desenvolvimento humano por civilização.
    humanDevelopment: humanView(state),
    // Fase 18: tecnologias do futuro/novas eras por civilização.
    futureTechnologies: futureView(state),
    // Fase 19: universo vivo/história/organizações/inteligência global.
    universe: universeView(state),
    // Fase 20: expansão cósmica (regiões, interesse simulado, história).
    expansion: expansionView(state),
    // Fase 21: estágios pós-planetários das civilizações simuladas.
    postplanetary: postPlanetaryView(state),
    // Fase 22: megaconstruções das civilizações simuladas.
    megastructures: megastructuresView(state),
    // Fase 23: fenômenos/ciência das civilizações simuladas.
    phenomena: phenomenaView(state),
    // Fase 24: governança cósmica das civilizações simuladas.
    governance: governanceView(state),
    regions25: regions25View(state),
    deepTime26: deepTime26View(state),
    autonomy27: autonomy27View(state),
    universal28: universal28View(state),
    projects: state.projects.map(projectView),
    news: history.slice(0, 10),
    history,
    changesSince,
    player,
  };
}

// ---------- persistência / serviço ----------
export function createWorldService(db, options = {}) {
  const dayMs = Math.max(1, Math.floor(options.dayMs
    ?? process.env.WORLD_DAY_MS ?? WORLD_DAY_MS) || WORLD_DAY_MS);
  const seed = options.seed || process.env.WORLD_SEED || 'city-empire-world';
  let queue = Promise.resolve();
  let cache = null; // {revision, epochAt, simAt, paused, updatedAt, state}

  function withLock(fn) {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  }
  function corruptError(detail) {
    const err = new Error(`Estado do universo persistente corrompido (${detail}). `
      + 'Nada foi apagado; restaure um backup ou corrija world_state manualmente.');
    err.status = 500; err.code = 'world_corrupt';
    return err;
  }
  function parseState(row) {
    let state;
    try { state = JSON.parse(row.state_json); }
    catch { throw corruptError('state_json não é JSON válido'); }
    ensureCivilizationState(state); // migração aditiva Fase 15
    ensureEcosystemState(state); // migração aditiva Fase 16
    ensureHumanState(state); // migração aditiva Fase 17
    ensureFutureState(state); // migração aditiva Fase 18
    ensureUniverseState(state); // migração aditiva Fase 19
    ensureExpansionState(state); // migração aditiva Fase 20
    ensurePostPlanetaryState(state); // migração aditiva Fase 21
    ensurePhenomenaState(state); // migração aditiva Fase 23
    ensureRegions25State(state); // migração aditiva Fase 25
    ensureDeepTime26State(state); // migração aditiva Fase 26
    ensureAutonomy27State(state); // migração aditiva Fase 27
    ensureUniversal28State(state); // migração aditiva Fase 28
    const check = validateWorldState(state);
    if (!check.ok) throw corruptError(check.problems.slice(0, 5).join('; '));
    return state;
  }
  async function insertHistory(entries, revision, nowMs) {
    for (const e of entries) {
      await db.run(`INSERT INTO world_history
        (revision, world_day, category, region, civ_id, title, body, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [revision, e.day, e.category, e.region ?? null, e.civId ?? null,
          String(e.title).slice(0, 200), String(e.body || '').slice(0, 1000), nowMs]);
    }
  }
  // Persiste com update otimista; dentro da transação corrente (se houver).
  async function persist(snapshot, historyEntries, nowMs) {
    const nextRevision = snapshot.revision + 1;
    const updated = await db.run(`UPDATE world_state SET revision = ?, epoch_at = ?,
      sim_at = ?, paused = ?, state_json = ?, updated_at = ?
      WHERE id = 1 AND revision = ?`,
    [nextRevision, snapshot.epochAt, snapshot.simAt, snapshot.paused ? 1 : 0,
      JSON.stringify(snapshot.state), nowMs, snapshot.revision]);
    if (!updated.changes) {
      cache = null;
      const err = new Error('O universo mudou em outra instância; tente de novo.');
      err.status = 409; err.code = 'world_conflict';
      throw err;
    }
    await insertHistory(historyEntries || [], nextRevision, nowMs);
    snapshot.revision = nextRevision;
    snapshot.updatedAt = nowMs;
    cache = { ...snapshot };
    return nextRevision;
  }

  // Carrega (criando na 1ª vez) e avança preguiçosamente. Deve rodar sob lock.
  async function loadAndAdvance(nowMs) {
    let row = await db.get('SELECT * FROM world_state WHERE id = 1');
    if (!row) {
      const state = createWorldState({ seed });
      const inserted = await db.run(`INSERT OR IGNORE INTO world_state
        (id, revision, epoch_at, sim_at, paused, state_json, updated_at)
        VALUES (1, 1, ?, ?, 0, ?, ?)`,
      [nowMs, nowMs, JSON.stringify(state), nowMs]);
      if (inserted.changes) {
        // Fundação registrada no arquivo histórico mundial (só na criação).
        const founding = [{ day: 0, category: 'fundacao', region: null, civId: null,
          title: '🌍 O universo City Empire começa',
          body: 'O relógio global passa a avançar a partir do tempo do servidor; '
            + 'civilizações simuladas, cidades vivas e mercados evoluem por regras.' },
        ...state.civilizations.map((civ) => ({ day: 0, category: 'fundacao',
          region: civ.region, civId: civ.id,
          title: `${civ.emoji} ${civ.name} entra para a história`,
          body: `Capital ${civ.capital} (civilização simulada). ${civ.historyText || ''}`.trim() }))];
        await insertHistory(founding, 1, nowMs);
      }
      row = await db.get('SELECT * FROM world_state WHERE id = 1');
      cache = null;
    }
    let snapshot;
    if (cache && cache.revision === Number(row.revision)
        && cache.simAt === Number(row.sim_at) && cache.epochAt === Number(row.epoch_at)
        && cache.paused === !!row.paused && cache.updatedAt === Number(row.updated_at)) {
      snapshot = { ...cache, state: cache.state };
    } else {
      snapshot = { revision: Number(row.revision), epochAt: Number(row.epoch_at),
        simAt: Number(row.sim_at), paused: !!row.paused,
        updatedAt: Number(row.updated_at), state: parseState(row) };
      cache = { ...snapshot };
    }
    snapshot.pendingDays = 0;
    if (snapshot.paused) {
      // Pausado não acumula: sim_at/epoch_at acompanham o agora (escrita
      // só quando o desvio passa de 1s, p/ não gravar a cada leitura).
      if (nowMs - snapshot.simAt > 1000) {
        const delta = nowMs - snapshot.simAt;
        snapshot.simAt = nowMs;
        snapshot.epochAt += delta;
        await db.transaction(async () => { await persist(snapshot, [], nowMs); });
      }
      return snapshot;
    }
    const due = Math.floor((nowMs - snapshot.simAt) / dayMs);
    if (due > 0) {
      const advance = Math.min(due, MAX_CATCHUP_DAYS);
      const { history } = tickWorldDays(snapshot.state, advance);
      snapshot.simAt += advance * dayMs;
      snapshot.pendingDays = due - advance;
      try {
        await db.transaction(async () => { await persist(snapshot, history, nowMs); });
      } catch (err) {
        cache = null; // estado em memória pode ter avançado sem persistir
        throw err;
      }
    }
    return snapshot;
  }

  async function playerView(userId) {
    if (!userId) return null;
    const row = await db.get('SELECT * FROM world_player WHERE user_id = ?', [userId]);
    const contributions = await db.all(
      'SELECT project_id, amount, claimed_at FROM world_contributions WHERE user_id = ?',
      [userId]);
    const map = {};
    const claimed = [];
    for (const c of contributions) {
      map[c.project_id] = Number(c.amount);
      if (c.claimed_at) claimed.push(c.project_id);
    }
    return { preparedness: row ? Number(row.preparedness) : 0,
      lastRevision: row ? Number(row.last_revision) : 0,
      contributions: map, claimedProjects: claimed };
  }

  return {
    dayMs,
    invalidateCache() { cache = null; },
    async ensureWorld(nowMs = Date.now()) {
      return withLock(async () => {
        const snap = await loadAndAdvance(nowMs);
        return { revision: snap.revision, epochAt: snap.epochAt, simAt: snap.simAt,
          paused: snap.paused, pendingDays: snap.pendingDays, day: snap.state.day };
      });
    },
    async getWorldView({ nowMs = Date.now(), userId = null, sinceRevision = null,
      category = null, region = null, historyLimit = 50 } = {}) {
      return withLock(async () => {
        const snap = await loadAndAdvance(nowMs);
        const limit = clamp(Math.floor(historyLimit) || 50, 1, 200);
        const filters = [];
        const params = [];
        if (category && HISTORY_CATEGORIES.includes(category)) {
          filters.push('category = ?'); params.push(category);
        }
        if (region) { filters.push('region = ?'); params.push(String(region).slice(0, 120)); }
        const history = await db.all(`SELECT id, world_day AS day, category, region,
          civ_id AS civId, title, body, revision FROM world_history
          ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
          ORDER BY id DESC LIMIT ${limit}`, params);
        let changesSince = [];
        if (sinceRevision !== null && sinceRevision !== undefined
            && Number.isFinite(Number(sinceRevision))) {
          changesSince = await db.all(`SELECT id, world_day AS day, category, region,
            civ_id AS civId, title, body, revision FROM world_history
            WHERE revision > ? ORDER BY id ASC LIMIT 500`,
          [Math.max(0, Math.floor(Number(sinceRevision)))]);
        }
        const withYear = (rows) => rows.map((r) => ({
          ...r, year: Math.floor(r.day / WORLD_YEAR_DAYS) + 1 }));
        return buildWorldView(snap.state, {
          revision: snap.revision, serverNow: nowMs, epochAt: snap.epochAt,
          simAt: snap.simAt, pendingDays: snap.pendingDays, paused: snap.paused,
          dayLengthMs: dayMs,
        }, { history: withYear(history), changesSince: withYear(changesSince),
          player: await playerView(userId) });
      });
    },
    // Operação mutável sob lock + transação: fn({state, revision,
    // nextRevision}) devolve {result, changed, history?}. Se fn lançar,
    // tudo (save, mundo, idempotência) volta atrás na transação.
    async mutate(nowMs, fn) {
      return withLock(async () => {
        const snap = await loadAndAdvance(nowMs);
        let outcome;
        try {
          await db.transaction(async () => {
            outcome = await fn({ state: snap.state, revision: snap.revision,
              nextRevision: snap.revision + 1 });
            if (outcome && outcome.changed) {
              await persist(snap, outcome.history || [], nowMs);
            }
          });
        } catch (err) {
          cache = null; // estado em memória pode ter sido tocado sem persistir
          throw err;
        }
        if (!outcome || !outcome.changed) cache = { ...snap };
        return outcome ? outcome.result : null;
      });
    },
    async setSeen(userId, revision, nowMs = Date.now()) {
      const rev = Math.max(0, Math.floor(Number(revision) || 0));
      await db.run(`INSERT INTO world_player (user_id, last_revision, preparedness, updated_at)
        VALUES (?, ?, 0, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          last_revision = CASE WHEN excluded.last_revision > world_player.last_revision
            THEN excluded.last_revision ELSE world_player.last_revision END,
          updated_at = excluded.updated_at`, [userId, rev, nowMs]);
      const row = await db.get('SELECT last_revision FROM world_player WHERE user_id = ?',
        [userId]);
      return { ok: true, lastRevision: row ? Number(row.last_revision) : rev };
    },
    async adminSummary(nowMs = Date.now()) {
      return withLock(async () => {
        const snap = await loadAndAdvance(nowMs);
        const integrity = validateWorldState(snap.state);
        const count = async (sql) => Number((await db.get(sql)).n);
        return {
          ok: true, revision: snap.revision, serverNow: nowMs,
          calendar: calendarOf(snap.state, { epochAt: snap.epochAt,
            simAt: snap.simAt, pendingDays: snap.pendingDays,
            paused: snap.paused, dayLengthMs: dayMs }),
          paused: snap.paused, pendingDays: snap.pendingDays,
          civilizations: snap.state.civilizations.length,
          cities: snap.state.cities.length,
          population: snap.state.civilizations.reduce((s, c) => s + c.population, 0),
          markets: Object.values(snap.state.markets).map((m) => ({
            id: m.id, name: m.name, price: m.price, basePrice: m.basePrice,
            supply: m.supply, demand: m.demand, trend: m.trend })),
          activeEvents: snap.state.events,
          projects: snap.state.projects.map(projectView),
          environment: Object.fromEntries(Object.entries(snap.state.environment)
            .map(([k, v]) => [k, typeof v === 'number' ? round2(v) : v])),
          cycle: snap.state.cycle.id,
          historyCount: await count('SELECT COUNT(*) AS n FROM world_history'),
          players: await count('SELECT COUNT(*) AS n FROM world_player'),
          contributionsTotal: Number((await db.get(
            'SELECT COALESCE(SUM(amount),0) AS n FROM world_contributions')).n),
          integrity,
        };
      });
    },
    // Controle administrativo auditado pela rota: pause | resume | advance.
    // advance = salto de tempo: simula os dias e desloca epoch_at p/ trás,
    // mantendo sim_at no agora (o mundo continua daí, sem "dever" tempo real).
    async control(action, days, nowMs = Date.now()) {
      return withLock(async () => {
        const snap = await loadAndAdvance(nowMs);
        let history = [];
        if (action === 'pause') snap.paused = true;
        else if (action === 'resume') snap.paused = false;
        else if (action === 'advance') {
          const total = clamp(Math.floor(days) || 0, 1, MAX_CATCHUP_DAYS);
          history = tickWorldDays(snap.state, total).history;
          snap.epochAt -= total * dayMs;
          snap.simAt = Math.min(snap.simAt, nowMs);
          if (!snap.paused) snap.simAt = nowMs - ((nowMs - snap.simAt) % dayMs);
        } else {
          const err = new Error('Ação inválida (pause, resume ou advance).');
          err.status = 400; throw err;
        }
        try {
          await db.transaction(async () => { await persist(snap, history, nowMs); });
        } catch (err) { cache = null; throw err; }
        return { ok: true, action, revision: snap.revision, paused: snap.paused,
          calendar: calendarOf(snap.state, { epochAt: snap.epochAt,
            simAt: snap.simAt, pendingDays: 0, paused: snap.paused,
            dayLengthMs: dayMs }) };
      });
    },
  };
}
