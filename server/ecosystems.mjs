// City Empire — Fase 16: ecossistemas complexos, biodiversidade e
// equilíbrio ambiental (servidor autoritativo).
//
// Evolui o ambiente global EXISTENTE do mundo vivo (Fase 10:
// state.environment) sem duplicar: o índice global continua sendo a
// referência e passa a ser alimentado por um ecossistema regional
// agregado por civilização simulada (Fase 15, mesmos ids/regiões) e por
// ecossistemas extraterrestres por destino (Fases 13/14). O estado vive
// no world_state (campo aditivo state.ecosystems, migração na leitura);
// projetos/áreas protegidas do jogador vivem nas tabelas eco_*
// (migração v12 apenas aditiva).
//
// Princípios inegociáveis:
//  - determinístico por regras (RNG semeado por seed+dia), sem API
//    externa; AGREGADO por grupos (vegetação, polinizadores,
//    herbívoros, predadores, aquáticos, costeiros) — nunca organismo
//    a organismo;
//  - cadeias ecológicas com limites estáveis (aproximação amortecida a
//    alvos logísticos + refúgios de áreas protegidas/corredores): sem
//    extinção em cascata inevitável, sem explosão infinita, causas
//    identificáveis no relatório;
//  - civilizações autônomas afetam e sofrem o ambiente conforme a
//    personalidade (Fase 15); clima gradual ligado ao calendário/
//    estações do mundo vivo (Fase 10);
//  - vida extraterrestre NUNCA presumida: só onde a simulação
//    justifica, sempre rotulada fictícia;
//  - interação do jogador autoritativa: projetos de sustentabilidade
//    com escrow da cidade sincronizada validada, áreas protegidas com
//    limite econômico local declarado, idempotência com fingerprint e
//    mutex (mesmo padrão das Fases 11–15); nada destrói cidade nem
//    rouba progresso; ~zero jogadores reais declarado.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { CIV_PERSONALITIES } from './civilizations.mjs';

export const ECO_GROUPS = {
  vegetacao: '🌿 Vegetação', polinizadores: '🐝 Polinizadores',
  herbivoros: '🦌 Herbívoros', predadores: '🐺 Predadores',
  aquaticos: '🐟 Aquáticos', costeiros: '🦀 Costeiros',
};
// Características por civilização/região existente (bioma da Fase 10).
export const ECO_REGION_PROFILES = {
  vila_ferro: { humidity: 45, water: 52, vegetation: 48, soil: 50,
    resources: 82, coastal: 0, baseTemp: 16,
    species: ['pinheiro de pedra', 'cabra do planalto', 'falcão das minas'] },
  porto_claro: { humidity: 78, water: 84, vegetation: 58, soil: 55,
    resources: 60, coastal: 92, baseTemp: 22,
    species: ['mangue vermelho', 'caranguejo azul da baía', 'garça dos portos'] },
  vale_verde: { humidity: 80, water: 88, vegetation: 86, soil: 78,
    resources: 74, coastal: 10, baseTemp: 19,
    species: ['jequitibá do vale', 'onça-pintada do vale', 'beija-flor esmeralda'] },
  nova_tecnica: { humidity: 55, water: 60, vegetation: 52, soil: 58,
    resources: 55, coastal: 5, baseTemp: 18,
    species: ['grama dos campi', 'coruja dos laboratórios'] },
  alto_serra: { humidity: 58, water: 66, vegetation: 55, soil: 52,
    resources: 62, coastal: 0, baseTemp: 9,
    species: ['pinheiro serrano', 'cabra montesa da serra', 'águia da cordilheira'] },
  ilhas_livres: { humidity: 84, water: 90, vegetation: 72, soil: 60,
    resources: 66, coastal: 98, baseTemp: 25,
    species: ['palmeira serena', 'tartaruga das ilhas', 'coral sereno'] },
};
const GENERATED_PROFILE = { humidity: 62, water: 66, vegetation: 60,
  soil: 60, resources: 64, coastal: 30, baseTemp: 18,
  species: ['espécies regionais agregadas'] };
export const ECO_PLANETS = {
  lua: { name: 'Lua', emoji: '🌙', baseTemp: -20, water: 18, resources: 55,
    habitability: 22, nativeLife: null,
    note: 'Regolito e gelo polar; nenhum sinal de vida conhecido.' },
  marte: { name: 'Marte', emoji: '🔴', baseTemp: -35, water: 26, resources: 62,
    habitability: 30, nativeLife: null,
    note: 'Atmosfera fina e gelo subsuperficial; vida não presumida.' },
  asteroides: { name: 'Cinturão de asteroides', emoji: '☄️', baseTemp: -60,
    water: 8, resources: 88, habitability: 10, nativeLife: null,
    note: 'Corpos rochosos sem atmosfera; sem ecossistema natural.' },
  ceres: { name: 'Ceres', emoji: '⚪', baseTemp: -70, water: 64, resources: 58,
    habitability: 18, nativeLife: null,
    note: 'Gelo abundante; nenhum sinal de vida conhecido.' },
  europa: { name: 'Europa', emoji: '🧊', baseTemp: -80, water: 92,
    resources: 48, habitability: 34, nativeLife: 'microbiana_ficticia',
    note: 'Oceano sob o gelo (destino do jogo): vida fictícia só com estudo profundo.' },
  tita: { name: 'Titã', emoji: '🟠', baseTemp: -90, water: 55, resources: 66,
    habitability: 26, nativeLife: null,
    note: 'Lagos de hidrocarbonetos; química exótica, vida não presumida.' },
  auriga: { name: 'Sistema Auriga', emoji: '✨', baseTemp: 17, water: 74,
    resources: 78, habitability: 65, nativeLife: 'ecossistema_ficticio',
    note: 'Planeta temperado fictício: ecossistema próprio só após estudo suficiente.' },
};
export const ECO_PROJECT_KINDS = {
  reflorestamento: { name: '🌳 Reflorestamento', fx: { vegetation: 6, soil: 2, biodiversity: 4 },
    desc: 'Cobertura vegetal, solo e biodiversidade sobem ao concluir.' },
  reciclagem: { name: '♻️ Reciclagem e resíduos', fx: { pollution: -6, soil: 2 },
    desc: 'Menos resíduos no solo e na água.' },
  energia_limpa: { name: '☀️ Energia limpa', fx: { emissions: -7, pollution: -3 },
    desc: 'Emissões e poluição do ar caem.' },
  protecao_especies: { name: '🦋 Proteção de espécies', fx: { biodiversity: 7, fauna: 4 },
    desc: 'Grupos em risco se recuperam.' },
  recuperacao_solos: { name: '🌱 Recuperação de solos', fx: { soil: 7, vegetation: 2 },
    desc: 'Solo e agricultura agradecem.' },
  tratamento_agua: { name: '💧 Tratamento de água', fx: { water: 7, pollution: -2 },
    desc: 'Qualidade da água e vida aquática sobem.' },
  agricultura_sustentavel: { name: '🌾 Agricultura sustentável',
    fx: { soil: 4, water: 3, biodiversity: 3 },
    desc: 'Comida com menos impacto.' },
  corredores_ecologicos: { name: '🦋 Corredores ecológicos',
    fx: { biodiversity: 5, vegetation: 3 },
    desc: 'Habitat conectado: migração e recuperação mais rápidas.' },
};
export const ECO_PROTECTED_KINDS = {
  parque_natural: { name: '🏞️ Parque natural', coins: 15000, share: 8,
    econLimitPct: 1.2, desc: 'Turismo e biodiversidade, com limite local de expansão.' },
  reserva: { name: '🦉 Reserva integral', coins: 18000, share: 10,
    econLimitPct: 1.8, desc: 'Proteção máxima; atividade econômica local bem limitada.' },
  area_protegida: { name: '🌿 Área de proteção ambiental', coins: 9000,
    share: 6, econLimitPct: 0.8, desc: 'Uso sustentável regrado.' },
  corredor_ecologico: { name: '🦋 Corredor ecológico', coins: 12000, share: 5,
    econLimitPct: 0.6, desc: 'Liga fragmentos de habitat.' },
  centro_pesquisa: { name: '🔬 Centro de pesquisa ecológica', coins: 16000,
    share: 3, econLimitPct: 0.3, desc: 'Ciência de campo contínua.' },
  programa_preservacao: { name: '🐢 Programa de preservação', coins: 7000,
    share: 2, econLimitPct: 0.2, desc: 'Equipes protegem ninhos e nascentes.' },
};
export const ECO_LIMITS = { protectedShareMax: 60, series: 36,
  eventCooldownDays: 20 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2 = (v) => Math.round(v * 100) / 100;
const approach = (current, target, rate) =>
  clamp(current + (clamp(target, 0, 100) - current) * clamp(rate, 0, 1), 0, 100);
const avg = (rows, fn) => rows.length
  ? rows.reduce((s, r) => s + fn(r), 0) / rows.length : 0;
function hashSeed(text) {
  let h = 2166136261; const s = String(text);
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
const profileOf = (civId) => ECO_REGION_PROFILES[civId] || GENERATED_PROFILE;

function defaultRegion(civ, env) {
  const def = profileOf(civ.id);
  const bio = clamp(num(env && env.biodiversity, 70), 0, 100);
  const veg = clamp(def.vegetation * 0.7 + bio * 0.3, 0, 100);
  return {
    civId: civ.id, region: civ.region, biome: civ.biome,
    temperature: def.baseTemp, humidity: def.humidity, precip: 55,
    water: def.water, vegetation: veg, soil: def.soil,
    resources: def.resources,
    biodiversity: clamp(bio * 0.6 + veg * 0.4, 0, 100),
    pollution: clamp(num(env && env.pollution, 34), 0, 100),
    emissions: 32, urbanShare: 22,
    protectedShare: civ.id === 'vale_verde' ? 18 : 6,
    groups: { vegetacao: veg, polinizadores: clamp(veg * 0.85, 0, 100),
      herbivoros: clamp(veg * 0.75, 0, 100),
      predadores: clamp(veg * 0.55, 0, 100),
      aquaticos: clamp(def.water * 0.8, 0, 100),
      costeiros: clamp(def.coastal * 0.8, 0, 100) },
    stress: { drought: 0, flood: 0, heat: 0 }, causes: [], health: 65,
  };
}
function cleanRegion(raw, civ, env) {
  const def = profileOf(civ.id);
  const base = defaultRegion(civ, env);
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base, civId: civ.id, region: civ.region, biome: civ.biome };
  out.temperature = clamp(num(r.temperature, base.temperature), -40, 55);
  for (const f of ['humidity', 'precip', 'water', 'vegetation', 'soil',
    'resources', 'biodiversity', 'pollution', 'emissions', 'urbanShare',
    'health']) out[f] = clamp(num(r[f], base[f]), 0, 100);
  out.protectedShare = clamp(num(r.protectedShare, base.protectedShare),
    0, ECO_LIMITS.protectedShareMax);
  out.groups = {};
  for (const g of Object.keys(ECO_GROUPS)) {
    out.groups[g] = clamp(num(r.groups && r.groups[g], base.groups[g]), 0, 100);
  }
  if (def.coastal === 0) out.groups.costeiros = 0;
  out.stress = { drought: clamp(num(r.stress && r.stress.drought), 0, 100),
    flood: clamp(num(r.stress && r.stress.flood), 0, 100),
    heat: clamp(num(r.stress && r.stress.heat), 0, 100) };
  out.causes = (Array.isArray(r.causes) ? r.causes : [])
    .filter((c) => typeof c === 'string').slice(0, 4);
  return out;
}
function cleanPlanet(raw, destId) {
  const def = ECO_PLANETS[destId];
  const p = raw && typeof raw === 'object' ? raw : {};
  const out = { destId, temperature: clamp(num(p.temperature, def.baseTemp), -160, 80),
    water: clamp(num(p.water, def.water), 0, 100),
    resources: clamp(num(p.resources, def.resources), 0, 100),
    habitability: clamp(num(p.habitability, def.habitability), 0, 100),
    vegetation: clamp(num(p.vegetation), 0, 100),
    fauna: clamp(num(p.fauna), 0, 100),
    biodiversity: clamp(num(p.biodiversity), 0, 100),
    pollution: clamp(num(p.pollution), 0, 100),
    studied: clamp(num(p.studied), 0, 100),
    lifeStatus: ['sem_vida_conhecida', 'microbiana_ficticia',
      'ecossistema_ficticio', 'introduzido'].includes(p.lifeStatus)
      ? p.lifeStatus : 'sem_vida_conhecida',
    causes: [def.note] };
  if (out.lifeStatus === 'sem_vida_conhecida') {
    out.vegetation = 0; out.fauna = 0; out.biodiversity = 0;
  }
  return out;
}

// Migração aditiva do world_state (chamada na criação/leitura/tick).
export function ensureEcosystemState(state) {
  if (!state || typeof state !== 'object') return state;
  const fresh = !state.ecosystems || typeof state.ecosystems !== 'object';
  if (fresh) state.ecosystems = {};
  const eco = state.ecosystems;
  eco.climateAnomaly = clamp(num(eco.climateAnomaly,
    state.environment ? state.environment.climate : 0.4), -0.5, 4);
  eco.regions = eco.regions && typeof eco.regions === 'object' ? eco.regions : {};
  for (const civ of state.civilizations || []) {
    eco.regions[civ.id] = cleanRegion(eco.regions[civ.id], civ,
      state.environment);
  }
  eco.planets = eco.planets && typeof eco.planets === 'object' ? eco.planets : {};
  for (const destId of Object.keys(ECO_PLANETS)) {
    eco.planets[destId] = cleanPlanet(eco.planets[destId], destId);
  }
  eco.series = (Array.isArray(eco.series) ? eco.series : [])
    .filter((s) => s && Number.isFinite(Number(s.biodiversity)))
    .slice(-ECO_LIMITS.series).map((s) => ({
      day: Math.max(0, Math.floor(num(s.day))),
      biodiversity: clamp(num(s.biodiversity), 0, 100),
      air: clamp(num(s.air), 0, 100), water: clamp(num(s.water), 0, 100),
      soil: clamp(num(s.soil), 0, 100),
      emissions: clamp(num(s.emissions), 0, 100),
      vegetation: clamp(num(s.vegetation), 0, 100),
      sustainability: clamp(num(s.sustainability), 0, 100),
    }));
  eco.lastEventDay = Math.floor(num(eco.lastEventDay, -10000));
  eco.counters = { events: 0, speciesRecovered: 0,
    ...(eco.counters && typeof eco.counters === 'object' ? eco.counters : {}) };
  return state;
}
export function ecoGlobalIndices(state) {
  ensureEcosystemState(state);
  const regions = Object.values(state.ecosystems.regions);
  const biodiversity = avg(regions, (r) => r.biodiversity);
  const vegetation = avg(regions, (r) => r.vegetation);
  const water = avg(regions, (r) => r.water);
  const soil = avg(regions, (r) => r.soil);
  const pollution = avg(regions, (r) => r.pollution);
  const emissions = avg(regions, (r) => r.emissions);
  const resources = avg(regions, (r) => r.resources);
  const sustainability = clamp((biodiversity + water + soil + vegetation
    + (100 - pollution) + (100 - emissions)) / 6, 0, 100);
  return { biodiversity: round2(biodiversity),
    vegetation: round2(vegetation), water: round2(water),
    soil: round2(soil), air: round2(100 - pollution),
    pollution: round2(pollution), emissions: round2(emissions),
    resources: round2(resources), sustainability: round2(sustainability),
    climateAnomaly: round2(state.ecosystems.climateAnomaly),
    protectedShare: round2(avg(regions, (r) => r.protectedShare)),
    health: round2(avg(regions, (r) => r.health)) };
}
function civPressure(civ) {
  const personality = CIV_PERSONALITIES[civ.personality]
    || CIV_PERSONALITIES.equilibrada;
  const envW = personality.weights.environment;
  const industryW = personality.weights.industry;
  const scale = clamp(num(civ.population, 1000000) / 1600000, 0.4, 2.2);
  const economy = num(civ.economy, 50);
  return {
    pollution: clamp((14 + economy * 0.42 * industryW - envW * 7) * scale, 2, 100),
    emissions: clamp((12 + economy * 0.4 * industryW - envW * 6
      - num(civ.technology, 40) * 0.08) * scale, 2, 100),
    waterUse: clamp((16 + economy * 0.3) * scale - envW * 4, 2, 100),
    deforestation: clamp((20
      + (civ.personality === 'expansionista' ? 16 : 0) - envW * 8) * scale, 0, 100),
    waste: clamp((14 + economy * 0.32 - envW * 5) * scale, 2, 100),
    urbanShare: clamp(12 + economy * 0.35 * scale, 4, 85),
    envWeight: envW,
  };
}

// Tick diário (chamado no fim do tick do mundo vivo).
export function tickEcosystems(state, history) {
  ensureEcosystemState(state);
  const eco = state.ecosystems;
  const day = state.day;
  const season = state.seasonal ? state.seasonal.season : 'primavera';
  const seasonTemp = { primavera: 0, verao: 4, outono: -1, inverno: -5 }[season] || 0;
  const seasonPrecip = { primavera: 1.1, verao: 0.85, outono: 1.0, inverno: 0.95 }[season] || 1;
  for (const civ of state.civilizations) {
    const def = profileOf(civ.id);
    const r = eco.regions[civ.id];
    const pressure = civPressure(civ);
    const refuge = r.protectedShare;
    r.temperature = round2(def.baseTemp + seasonTemp + eco.climateAnomaly
      + (r.urbanShare - 20) * 0.012);
    r.precip = approach(r.precip,
      30 + r.humidity * 0.55 * seasonPrecip - eco.climateAnomaly * 4
        - r.stress.drought * 0.2, 0.03);
    r.humidity = approach(r.humidity,
      def.humidity + (r.vegetation - 55) * 0.18 - eco.climateAnomaly * 2, 0.01);
    r.stress.drought = clamp(r.stress.drought
      + (r.precip < 38 && r.water < 48 ? 0.55 : -0.45), 0, 100);
    r.stress.flood = clamp(r.stress.flood
      + (r.precip > 82 && r.soil < 55 ? 0.5 : -0.5), 0, 100);
    r.stress.heat = clamp(r.stress.heat
      + (r.temperature > def.baseTemp + 6.5 ? 0.5 : -0.45), 0, 100);
    r.pollution = approach(r.pollution, pressure.pollution - refuge * 0.25, 0.012);
    r.emissions = approach(r.emissions, pressure.emissions - refuge * 0.12, 0.012);
    r.urbanShare = approach(r.urbanShare, pressure.urbanShare, 0.008);
    r.water = approach(r.water,
      def.water + r.precip * 0.22 - pressure.waterUse * 0.34
        - r.pollution * 0.16 - r.stress.drought * 0.22 + refuge * 0.18, 0.012);
    r.soil = approach(r.soil,
      def.soil + r.vegetation * 0.22 - pressure.deforestation * 0.26
        - r.pollution * 0.14 - r.stress.flood * 0.12 + refuge * 0.2, 0.01);
    r.resources = approach(r.resources,
      def.resources + r.soil * 0.15 - pressure.waterUse * 0.12
        - r.urbanShare * 0.18 + refuge * 0.22, 0.006);
    // Cadeias ecológicas agregadas (alvos logísticos amortecidos).
    const g = r.groups;
    const climateStress = (r.stress.drought + r.stress.flood
      + r.stress.heat) / 3;
    const habitat = clamp(r.water * 0.3 + r.soil * 0.25
      + (100 - r.pollution) * 0.3 + refuge * 0.35, 0, 100);
    g.vegetacao = approach(g.vegetacao,
      def.vegetation * 0.55 + habitat * 0.45
        - pressure.deforestation * 0.3 - g.herbivoros * 0.08
        - climateStress * 0.18 + g.polinizadores * 0.08, 0.014);
    r.vegetation = approach(r.vegetation, g.vegetacao, 0.05);
    g.polinizadores = approach(g.polinizadores,
      g.vegetacao * 0.95 + refuge * 0.3 - r.pollution * 0.18
        - climateStress * 0.12, 0.02);
    g.herbivoros = approach(g.herbivoros,
      g.vegetacao * 0.98 - g.predadores * 0.14 + refuge * 0.22
        - r.urbanShare * 0.12, 0.018);
    g.predadores = approach(g.predadores,
      g.herbivoros * 0.96 + refuge * 0.3 - r.urbanShare * 0.1
        - r.pollution * 0.06, 0.014);
    g.aquaticos = approach(g.aquaticos,
      r.water * 0.85 + (100 - r.pollution) * 0.18 + refuge * 0.18
        - climateStress * 0.1, 0.016);
    if (def.coastal > 0) {
      g.costeiros = approach(g.costeiros,
        def.coastal * 0.62 + r.water * 0.34 - r.pollution * 0.2
          + refuge * 0.25 - r.stress.flood * 0.08, 0.016);
    } else g.costeiros = 0;
    const floor = clamp(2 + refuge * 0.12, 2, 14);
    for (const key of Object.keys(g)) {
      if (key === 'costeiros' && def.coastal === 0) continue;
      if (g[key] < floor && habitat > 18) g[key] = approach(g[key], floor, 0.03);
    }
    const applicable = Object.keys(g)
      .filter((k) => k !== 'costeiros' || def.coastal > 0);
    const groupAvg = avg(applicable, (k) => g[k]);
    const weakest = Math.min(...applicable.map((k) => g[k]));
    r.biodiversity = approach(r.biodiversity,
      groupAvg * 0.78 + weakest * 0.14 + refuge * 0.24, 0.02);
    r.health = round2(clamp((r.biodiversity + r.water + r.soil
      + r.vegetation + (100 - r.pollution)) / 5 - climateStress * 0.12, 0, 100));
    const causes = [];
    if (r.pollution > 55) causes.push(`poluição alta (${Math.round(r.pollution)}) pressiona ar, água e fauna`);
    if (pressure.deforestation > 45) causes.push('desmatamento/expansão reduz habitat');
    if (r.stress.drought > 45) causes.push('seca sustentada reduz água e agricultura');
    if (r.stress.flood > 45) causes.push('enchentes frequentes erodem o solo');
    if (r.stress.heat > 45) causes.push('calor extremo estressa espécies e cidades');
    if (refuge >= 18) causes.push(`áreas protegidas (${Math.round(r.protectedShare)}%) sustentam refúgios`);
    if (g.polinizadores < 35) causes.push('polinizadores fracos limitam regeneração e agricultura');
    if (!causes.length) causes.push('equilíbrio estável: pressões e regeneração se compensam');
    r.causes = causes.slice(0, 4);
    // A civilização sofre o ambiente (efeito pequeno e limitado) e
    // reage conforme a personalidade: ambientalista protege mais.
    if (civ.society) {
      civ.society.qol = clamp(num(civ.society.qol, 55)
        + clamp((r.health - 55) / 900, -0.03, 0.03), 0, 100);
    }
    if (day % 90 === 0 && pressure.envWeight >= 1.8
        && r.protectedShare < 30) {
      r.protectedShare = clamp(r.protectedShare + 1,
        0, ECO_LIMITS.protectedShareMax);
    }
    // Consequência econômica proporcional: agricultura/turismo via
    // recursos e aprovação (limitado, sem destruição).
    civ.resources = clamp(num(civ.resources, 50)
      + clamp((r.health - 55) / 2500, -0.01, 0.01), 0, 100);
  }
  const idx = ecoGlobalIndices(state);
  eco.climateAnomaly = clamp(eco.climateAnomaly
    + (idx.emissions - 38) * 0.000012 - (idx.vegetation - 58) * 0.000006,
    -0.5, 4);
  // Integração com o ambiente global existente (mistura suave).
  const env = state.environment;
  if (env) {
    env.biodiversity = clamp(env.biodiversity
      + (idx.biodiversity - env.biodiversity) * 0.08, 0, 100);
    env.water = clamp(env.water + (idx.water - env.water) * 0.08, 0, 100);
    env.vegetation = clamp(env.vegetation
      + (idx.vegetation - env.vegetation) * 0.08, 0, 100);
    env.soil = clamp(env.soil + (idx.soil - env.soil) * 0.08, 0, 100);
    env.pollution = clamp(env.pollution
      + (idx.pollution - env.pollution) * 0.08, 0, 100);
    env.climate = clamp(env.climate
      + (eco.climateAnomaly - env.climate) * 0.1, -0.5, 4);
    env.sustainability = clamp(env.sustainability
      + (idx.sustainability - env.sustainability) * 0.08, 0, 100);
  }
  // Planetas: colônias das civilizações pressionam; vida só justificada.
  const colonyCount = {};
  for (const civ of state.civilizations) {
    for (const colony of civ.colonies || []) {
      const key = String(colony.destId || colony.destination || '')
        .toLowerCase();
      if (ECO_PLANETS[key]) colonyCount[key] = (colonyCount[key] || 0) + 1;
    }
  }
  for (const destId of Object.keys(ECO_PLANETS)) {
    const def = ECO_PLANETS[destId];
    const p = eco.planets[destId];
    const colonies = colonyCount[destId] || 0;
    p.pollution = approach(p.pollution, clamp(colonies * 9, 0, 70), 0.01);
    p.resources = approach(p.resources,
      def.resources - colonies * 4 + p.habitability * 0.08, 0.004);
    if (p.lifeStatus === 'sem_vida_conhecida' && def.nativeLife
        && p.studied >= 70) {
      p.lifeStatus = def.nativeLife;
      p.biodiversity = def.nativeLife === 'ecossistema_ficticio' ? 42 : 18;
      p.vegetation = def.nativeLife === 'ecossistema_ficticio' ? 46 : 4;
      p.fauna = def.nativeLife === 'ecossistema_ficticio' ? 38 : 6;
      history.push({ day, category: 'ambiente', region: null, civId: null,
        title: `Vida fictícia descoberta em ${def.name} (ficção do jogo)`,
        body: 'Estudo de ambiente desconhecido revelou um ecossistema próprio, rotulado fictício; vida não é presumida em outros mundos.' });
    }
    if (p.lifeStatus !== 'sem_vida_conhecida') {
      const capacity = clamp(p.habitability * 0.75 + p.water * 0.25
        - p.pollution * 0.3, 3, 96);
      p.vegetation = approach(p.vegetation, capacity, 0.008);
      p.fauna = approach(p.fauna, p.vegetation * 0.8, 0.006);
      p.biodiversity = approach(p.biodiversity,
        (p.vegetation + p.fauna) / 2, 0.008);
    }
  }
  // Eventos ambientais de condições reais, espaçados.
  if (day - eco.lastEventDay >= ECO_LIMITS.eventCooldownDays) {
    const rng = rngFor(state.seed, day, 'eco-event');
    const candidates = [];
    for (const civ of state.civilizations) {
      const def = profileOf(civ.id);
      const r = eco.regions[civ.id];
      const applicable = Object.keys(r.groups)
        .filter((k) => k !== 'costeiros' || def.coastal > 0);
      const weakest = applicable.reduce((a, b) =>
        (r.groups[a] <= r.groups[b] ? a : b));
      if (r.groups[weakest] < 22) {
        candidates.push({ weight: 3, civ, title: `Grupo em risco de extinção local em ${r.region}`,
          body: `${ECO_GROUPS[weakest]} em nível crítico (${Math.round(r.groups[weakest])}); refúgios e corredores podem recuperar o grupo sem colapso em cascata.` });
      }
      if (r.stress.drought > 62) {
        candidates.push({ weight: 3, civ, title: `Seca regional em ${r.region}`,
          body: 'Precipitação e água baixas por período sustentado pressionam agricultura e ecossistemas.' });
      }
      if (r.stress.flood > 62) {
        candidates.push({ weight: 3, civ, title: `Enchentes frequentes em ${r.region}`,
          body: 'Solo saturado e erosão pedem mata ciliar e drenagem.' });
      }
      if (r.water < 34) {
        candidates.push({ weight: 3, civ, title: `Escassez de água em ${r.region}`,
          body: 'Qualidade/disponibilidade da água em nível crítico.' });
      }
      if (r.biodiversity > 72 && r.health > 68) {
        candidates.push({ weight: 1, civ, title: `Recuperação de espécies em ${r.region}`,
          body: 'Biodiversidade e saúde do ecossistema em alta sustentada.' });
      }
      if (r.health > 74 && r.protectedShare >= 14) {
        candidates.push({ weight: 1, civ, title: `Ecossistema em recuperação em ${r.region}`,
          body: 'Áreas protegidas e equilíbrio ecológico geram turismo de natureza e ciência.' });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => (b.weight + rng()) - (a.weight + rng()));
      const chosen = candidates[0];
      eco.lastEventDay = day;
      eco.counters.events += 1;
      if (/Recuperação/.test(chosen.title)) eco.counters.speciesRecovered += 1;
      history.push({ day, category: 'ambiente', region: chosen.civ.region,
        civId: chosen.civ.id, title: chosen.title, body: chosen.body });
    }
  }
  if (day % 30 === 0) {
    const sample = ecoGlobalIndices(state);
    eco.series.push({ day, biodiversity: sample.biodiversity,
      air: sample.air, water: sample.water, soil: sample.soil,
      emissions: sample.emissions, vegetation: sample.vegetation,
      sustainability: sample.sustainability });
    if (eco.series.length > ECO_LIMITS.series) {
      eco.series = eco.series.slice(-ECO_LIMITS.series);
    }
  }
}

export function ecosystemView(state) {
  ensureEcosystemState(state);
  const eco = state.ecosystems;
  const indices = ecoGlobalIndices(state);
  const regions = state.civilizations.map((civ) => {
    const def = profileOf(civ.id);
    const r = eco.regions[civ.id];
    const pressure = civPressure(civ);
    return { civId: civ.id, civName: civ.name, simulated: true,
      personality: civ.personality, region: r.region, biome: r.biome,
      species: def.species,
      temperature: round2(r.temperature), humidity: round2(r.humidity),
      precip: round2(r.precip), water: round2(r.water),
      vegetation: round2(r.vegetation), soil: round2(r.soil),
      resources: round2(r.resources),
      biodiversity: round2(r.biodiversity),
      pollution: round2(r.pollution), emissions: round2(r.emissions),
      urbanShare: round2(r.urbanShare),
      protectedShare: round2(r.protectedShare), health: round2(r.health),
      groups: Object.fromEntries(Object.entries(r.groups)
        .map(([k, v]) => [k, round2(v)])),
      groupLabels: ECO_GROUPS,
      stress: { drought: round2(r.stress.drought),
        flood: round2(r.stress.flood), heat: round2(r.stress.heat) },
      pressure: { pollution: round2(pressure.pollution),
        emissions: round2(pressure.emissions),
        waterUse: round2(pressure.waterUse),
        deforestation: round2(pressure.deforestation),
        waste: round2(pressure.waste) },
      speciesRichness: Math.round(clamp(r.biodiversity * 2.4
        + r.protectedShare * 1.2, 0, 320)),
      causes: r.causes };
  });
  const planets = Object.keys(ECO_PLANETS).map((destId) => {
    const def = ECO_PLANETS[destId];
    const p = eco.planets[destId];
    return { destId, name: def.name, emoji: def.emoji, note: def.note,
      fictional: true, temperature: round2(p.temperature),
      water: round2(p.water), resources: round2(p.resources),
      habitability: round2(p.habitability),
      vegetation: round2(p.vegetation), fauna: round2(p.fauna),
      biodiversity: round2(p.biodiversity),
      pollution: round2(p.pollution), studied: round2(p.studied),
      lifeStatus: p.lifeStatus };
  });
  const causes = [];
  if (indices.pollution > 50) causes.push('Poluição média alta: indústria e resíduos pressionam ar e água.');
  if (indices.emissions > 50) causes.push('Emissões altas: a anomalia climática sobe devagar.');
  if (indices.biodiversity < 45) causes.push('Biodiversidade baixa: habitat fragmentado pede proteção.');
  if (indices.protectedShare >= 16) causes.push('Rede de áreas protegidas sustenta refúgios e turismo de natureza.');
  if (!causes.length) causes.push('Equilíbrio geral estável no momento.');
  return { indices, regions, planets, series: eco.series,
    counters: eco.counters, causes,
    projectKinds: ECO_PROJECT_KINDS, protectedKinds: ECO_PROTECTED_KINDS };
}

const HONESTY_NOTE = 'Ecossistemas agregados por regras determinísticas '
  + 'no servidor: regiões das 6 civilizações SIMULADAS (personalidade '
  + 'afeta pressão e reação), clima ligado ao calendário do mundo vivo '
  + 'e vida extraterrestre fictícia rotulada — nunca presumida. Hoje '
  + 'há ~zero jogadores reais; projetos e áreas protegidas são '
  + 'validados com escrow da cidade sincronizada e idempotência; '
  + 'nada destrói cidade nem rouba progresso.';

function ecoError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

// ---------- serviço de interação do jogador ----------
export function createEcosystemsService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 5,
    projectGoalMax: 10000000, maxProtectedPerPlayer: 12 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM eco_settings');
      for (const r of rows) {
        if (r.key in out && Number.isFinite(Number(r.value))) {
          out[r.key] = Number(r.value);
        }
      }
    } catch { /* tabela ainda inexistente: padrão seguro */ }
    return out;
  }
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?', [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, Date.now());
    if (!check.ok) return null;
    const row = await db.get('SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
    [JSON.stringify(check.state), revision, check.summary.cityName,
      check.metrics.level, check.metrics.population, check.metrics.development,
      check.metrics.economy, check.metrics.achievements, Date.now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'ecosystems', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'ecosystems', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw ecoError(409,
        'Sincronize sua cidade antes de investir em ecossistemas.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM eco_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO eco_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM eco_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO eco_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `eco:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw ecoError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `eco:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw ecoError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw ecoError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  // Muta o ecossistema de uma região sob o lock do mundo vivo.
  async function mutateRegion(civId, fn) {
    let outcome;
    await world.mutate(Date.now(), async ({ state }) => {
      ensureEcosystemState(state);
      const civ = state.civilizations.find((c) => c.id === civId);
      if (!civ) throw ecoError(404, 'Região não encontrada.', 'region_not_found');
      outcome = fn(state.ecosystems.regions[civId], civ, state);
      return { result: outcome, changed: !!(outcome && outcome.changed),
        history: (outcome && outcome.history) || [] };
    });
    return outcome;
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM eco_contributions WHERE project_id = ?',
      [project.id]);
    const funded = contributions.reduce((s, c) => s + (Number(c.coins) || 0), 0);
    return { id: project.id, civId: project.civ_id, kind: project.kind,
      kindLabel: ECO_PROJECT_KINDS[project.kind].name, title: project.title,
      ownerId: project.owner_id, mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), fundedCoins: funded,
      progressPct: project.goal_coins > 0
        ? round2(clamp(funded / project.goal_coins * 100, 0, 100)) : 0,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      note: 'Escrow da cidade sincronizada; cancelamento/expiração devolve tudo.' };
  }
  async function refundProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM eco_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0) + (Number(c.coins) || 0));
    }
    for (const [userId, coins] of byUser) {
      if (coins <= 0) continue;
      const loaded = await loadSave(userId);
      if (!loaded) continue;
      loaded.save.coins = Math.floor(loaded.save.coins) + coins;
      await storeSave(userId, loaded.save,
        `Devolução de escrow do projeto ambiental ${project.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Projeto ambiental "${project.title}" ${status === 'expired' ? 'venceu sem meta' : 'foi cancelado'}; sua contribuição voltou.`);
    }
    await db.run('UPDATE eco_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto', `Projeto ambiental ${status}: ${project.title}`,
      'Escrow devolvido.', project.owner_id);
  }
  async function completeProject(project) {
    const view = await projectView(project, null);
    const prestige = Math.max(5, Math.round(16 + Math.sqrt(view.fundedCoins) / 5));
    await ensureProfile(project.owner_id);
    await db.run(`UPDATE eco_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [prestige, Date.now(), project.owner_id]);
    const fx = ECO_PROJECT_KINDS[project.kind].fx;
    await mutateRegion(project.civ_id, (region, civ, state) => {
      const dim = (current) => (100 - current) / 100;
      if (fx.vegetation) region.vegetation = clamp(region.vegetation
        + fx.vegetation * dim(region.vegetation), 0, 100);
      if (fx.water) region.water = clamp(region.water
        + fx.water * dim(region.water), 0, 100);
      if (fx.soil) region.soil = clamp(region.soil
        + fx.soil * dim(region.soil), 0, 100);
      if (fx.biodiversity) region.biodiversity = clamp(region.biodiversity
        + fx.biodiversity * dim(region.biodiversity), 0, 100);
      if (fx.pollution) region.pollution = clamp(region.pollution
        + fx.pollution * (region.pollution / 100), 0, 100);
      if (fx.emissions) region.emissions = clamp(region.emissions
        + fx.emissions * (region.emissions / 100), 0, 100);
      if (fx.fauna) {
        for (const key of ['herbivoros', 'predadores', 'aquaticos',
          'polinizadores']) {
          region.groups[key] = clamp(region.groups[key]
            + fx.fauna * dim(region.groups[key]), 0, 100);
        }
      }
      if (project.kind === 'corredores_ecologicos') {
        region.protectedShare = clamp(region.protectedShare + 3,
          0, ECO_LIMITS.protectedShareMax);
      }
      return { changed: true, history: [{ day: state.day,
        category: 'ambiente', region: civ.region, civId: civ.id,
        title: `Projeto ambiental concluído em ${region.region}: ${project.title}`,
        body: `${ECO_PROJECT_KINDS[project.kind].desc} Financiado por jogador real com escrow validado.` }] };
    });
    await db.run(`UPDATE eco_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [Date.now(), project.id]);
    await history('projeto', `Projeto ambiental concluído: ${project.title}`,
      `Prestígio ambiental +${prestige}.`, project.owner_id);
    await notify(db, project.owner_id, 'reward', 'Projeto ambiental concluído',
      `"${project.title}" atingiu a meta. Prestígio ambiental +${prestige}.`);
    return prestige;
  }
  async function expireDue() {
    const expired = await db.all(
      `SELECT * FROM eco_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of expired) await refundProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM eco_projects WHERE owner_id = ?
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const protectedAreas = await db.all(
      `SELECT * FROM eco_protected_areas WHERE owner_id = ? AND status = 'active'
       ORDER BY id DESC LIMIT 30`, [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM eco_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, ecosystems: view.ecosystems,
      projects: await Promise.all(projects.map((p) => projectView(p, user.id))),
      protectedAreas: protectedAreas.map((a) => ({ id: a.id,
        civId: a.civ_id, kind: a.kind,
        kindLabel: ECO_PROTECTED_KINDS[a.kind].name,
        share: Number(a.share), econLimitPct: Number(a.econ_limit_pct),
        status: a.status, createdAt: a.created_at })),
      ranking: ranking.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, body, user, cfg, url }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/ecosystems'
        || path === '/api/ecosystems/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        environment: view.environment, ecosystems: view.ecosystems });
    }
    const regionMatch = path.match(/^\/api\/ecosystems\/regions\/([a-z0-9_]+)$/);
    if (method === 'GET' && regionMatch) {
      const view = await worldView();
      const region = view.ecosystems.regions
        .find((r) => r.civId === regionMatch[1]);
      if (!region) throw ecoError(404, 'Região não encontrada.', 'region_not_found');
      const chronology = await db.all(`SELECT id, world_day AS day, category,
        title, body FROM world_history WHERE civ_id = ? AND category = 'ambiente'
        ORDER BY id DESC LIMIT 40`, [region.civId]);
      return ok({ honestyNote: HONESTY_NOTE, region,
        chronology: chronology.map((r) => ({ ...r,
          year: Math.floor(r.day / 360) + 1 })) });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/ecosystems/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/ecosystems/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['eco_projects', 'eco_contributions',
          'eco_protected_areas', 'eco_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          indices: view.ecosystems.indices,
          regions: view.ecosystems.regions.map((r) => ({
            civId: r.civId, region: r.region,
            biodiversity: r.biodiversity, health: r.health,
            protectedShare: r.protectedShare, simulated: true })),
          counts, settings: cfg });
      }
      throw ecoError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/ecosystems/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/ecosystems/projects') {
      const civId = cleanText(body.civId, 60);
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80);
      const goalCoins = clamp(int(body.goalCoins), 1000, cfg.projectGoalMax);
      if (!ECO_PROJECT_KINDS[kind]) throw ecoError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      if (title.length < 3) throw ecoError(400, 'Dê um título ao projeto ambiental.', 'bad_title');
      ensureCleanText(title);
      const fingerprint = JSON.stringify({ civId, kind, title, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      await requireSave(user.id);
      const view = await worldView();
      if (!view.ecosystems.regions.some((r) => r.civId === civId)) {
        throw ecoError(404, 'Região não encontrada.', 'region_not_found');
      }
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM eco_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw ecoError(409, 'Limite de projetos ambientais abertos atingido.', 'limit');
      }
      const inserted = await db.run(`INSERT INTO eco_projects
        (owner_id, civ_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, civId, kind, title, goalCoins,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      const project = await db.get('SELECT * FROM eco_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto', `Projeto ambiental aberto: ${title}`,
        ECO_PROJECT_KINDS[kind].desc, user.id);
      await audit(db, user.id, 'ecosystems.project.create', `${civId} ${title}`);
      const payload = { ok: true, project: await projectView(project, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/ecosystems\/projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM eco_projects WHERE id = ?', [projectId]);
      if (!project) throw ecoError(404, 'Projeto ambiental não encontrado.', 'not_found');
      if (action === 'contribute') {
        // Replay idempotente vale mesmo se a contribuição concluiu o projeto.
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectGoalMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (project.status !== 'open') {
        throw ecoError(409, 'Projeto ambiental já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw ecoError(403, 'Só o dono cancela o projeto ambiental.', 'forbidden');
        }
        await refundProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM eco_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectGoalMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw ecoError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto ambiental ${projectId} (escrow)`) === null) {
        throw ecoError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO eco_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      let view = await projectView(project, user.id);
      let prestige = null;
      if (view.fundedCoins >= view.goalCoins) {
        prestige = await completeProject(project);
        view = await projectView(await db.get(
          'SELECT * FROM eco_projects WHERE id = ?', [projectId]), user.id);
      }
      await audit(db, user.id, 'ecosystems.project.contribute',
        `${projectId} 🪙${coins}`);
      const payload = { ok: true, project: view, prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/ecosystems/protected-areas') {
      const civId = cleanText(body.civId, 60);
      const kind = cleanText(body.kind, 40);
      const def = ECO_PROTECTED_KINDS[kind];
      if (!def) throw ecoError(400, 'Tipo de proteção desconhecido.', 'bad_kind');
      const fingerprint = JSON.stringify({ civId, kind });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < def.coins) {
        throw ecoError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      const active = Number((await db.get(
        `SELECT COUNT(*) AS n FROM eco_protected_areas
         WHERE owner_id = ? AND status = 'active'`, [user.id])).n);
      if (active >= cfg.maxProtectedPerPlayer) {
        throw ecoError(409, 'Limite de áreas protegidas atingido.', 'limit');
      }
      // Aplica no mundo primeiro (valida teto da região); se o débito
      // falhar depois, reverte a participação protegida.
      await mutateRegion(civId, (region, civ, state) => {
        if (region.protectedShare + def.share > ECO_LIMITS.protectedShareMax) {
          throw ecoError(409,
            `A região já tem ${Math.round(region.protectedShare)}% protegido (teto ${ECO_LIMITS.protectedShareMax}%).`,
            'protected_cap');
        }
        region.protectedShare = clamp(region.protectedShare + def.share,
          0, ECO_LIMITS.protectedShareMax);
        return { changed: true, history: [{ day: state.day,
          category: 'ambiente', region: civ.region, civId: civ.id,
          title: `${def.name}: nova área em ${region.region}`,
          body: `${def.desc} Limite econômico local declarado: −${def.econLimitPct}% de atividade na região.` }] };
      });
      loaded.save.coins = Math.floor(loaded.save.coins) - def.coins;
      if (await storeSave(user.id, loaded.save,
        `Área protegida ${kind} em ${civId}`) === null) {
        await mutateRegion(civId, (region) => {
          region.protectedShare = clamp(region.protectedShare - def.share,
            0, ECO_LIMITS.protectedShareMax);
          return { changed: true };
        });
        throw ecoError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO eco_protected_areas
        (owner_id, civ_id, kind, share, econ_limit_pct, status, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?)`,
      [user.id, civId, kind, def.share, def.econLimitPct, Date.now()]);
      await ensureProfile(user.id);
      await db.run(`UPDATE eco_profiles SET prestige = prestige + 8,
        updated_at = ? WHERE user_id = ?`, [Date.now(), user.id]);
      await history('protecao', `${def.name} criada`,
        `Região ${civId}; limite econômico local −${def.econLimitPct}%.`, user.id);
      await audit(db, user.id, 'ecosystems.protected.create', `${civId} ${kind}`);
      const payload = { ok: true, protectedArea: {
        id: inserted.lastInsertRowid, civId, kind, kindLabel: def.name,
        share: def.share, econLimitPct: def.econLimitPct, cost: def.coins } };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const protectedMatch = path.match(
      /^\/api\/ecosystems\/protected-areas\/(\d+)\/remove$/);
    if (method === 'POST' && protectedMatch) {
      const areaId = int(protectedMatch[1]);
      const area = await db.get(
        'SELECT * FROM eco_protected_areas WHERE id = ?', [areaId]);
      if (!area || area.status !== 'active') {
        throw ecoError(404, 'Área protegida não encontrada.', 'not_found');
      }
      if (area.owner_id !== user.id) {
        throw ecoError(403, 'Só o dono remove a área protegida.', 'forbidden');
      }
      await mutateRegion(area.civ_id, (region) => {
        region.protectedShare = clamp(
          region.protectedShare - Number(area.share),
          0, ECO_LIMITS.protectedShareMax);
        return { changed: true };
      });
      await db.run(`UPDATE eco_protected_areas SET status = 'removed',
        removed_at = ? WHERE id = ?`, [Date.now(), areaId]);
      await history('protecao', 'Área protegida removida',
        'Proteção encerrada sem reembolso; o limite econômico local cessa.',
        user.id);
      return ok({ removed: areaId });
    }
    if (method === 'POST' && path === '/api/ecosystems/ranking') {
      await ensureProfile(user.id);
      await db.run(`UPDATE eco_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [body.optIn ? 1 : 0, Date.now(), user.id]);
      return ok({ rankingOptIn: !!body.optIn });
    }
    throw ecoError(404, 'Rota de ecossistemas não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isEco = path.startsWith('/api/ecosystems');
    const isAdmin = path.startsWith('/api/admin/ecosystems/');
    if (!isEco && !isAdmin) return null;
    try {
      // Sem transação externa: mutateRegion usa o lock+transação do
      // mundo vivo (aninhar transações quebraria SQLite/Postgres). O
      // mutex do serviço serializa e cada passo tem compensação.
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, cfg, url });
      });
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message, ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }

  async function cleanupUser(userId) {
    return withLock(async () => {
      const open = await db.all(
        `SELECT * FROM eco_projects WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const project of open) await refundProject(project, 'cancelled');
      const areas = await db.all(
        `SELECT * FROM eco_protected_areas
         WHERE owner_id = ? AND status = 'active'`, [userId]);
      for (const area of areas) {
        try {
          await mutateRegion(area.civ_id, (region) => {
            region.protectedShare = clamp(
              region.protectedShare - Number(area.share),
              0, ECO_LIMITS.protectedShareMax);
            return { changed: true };
          });
        } catch { /* região pode não existir mais: segue a limpeza */ }
        await db.run(`UPDATE eco_protected_areas SET status = 'removed',
          removed_at = ? WHERE id = ?`, [Date.now(), area.id]);
      }
      await db.run('DELETE FROM eco_profiles WHERE user_id = ?', [userId]);
      // Projetos encerrados e histórico agregado permanecem (sem dado
      // pessoal novo); contribuições viram registro histórico do escrow.
    });
  }
  return { handle, cleanupUser, settings };
}
