// City Empire — Fase 26: simulação universal e evolução de
// longuíssimo prazo (cliente offline determinístico). CAMADA TEMPORAL
// sobre o que já existe — não duplica eras (F9/F18), calendário/mundo
// vivo (F10), história (F9/F15/F19), regiões (F20/F25), recursos/
// reservas (F13/F14/F23) nem civilizações (F15/F19/F21): acrescenta
// eras UNIVERSAIS condicionadas pelo estado do universo, evolução
// simplificada de estrelas/regiões/galáxias, recursos em escalas
// extensas com conservação, surgimento/transformação de civilizações
// simuladas (declínio com recuperação, nunca destruição do progresso
// do jogador), linha do tempo universal consultável e controle de
// velocidade temporal local (sem vantagem multiplayer; o servidor
// mantém o tempo autoritativo do mundo compartilhado). Agregado por
// intervalos resumidos com tetos de processamento; nunca simula cada
// objeto; offline dentro do teto de 8h; migração apenas aditiva
// (state.deepTime26, _v26). ~Zero jogadores reais declarado.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS }
  from './world.js';
import { COSMOS_RESOURCES, civilizationClassification }
  from './cosmos.js';
import { ensureCivilizations } from './civilizations.js';
import { ensureReg25, REG25_REGION_DEFS } from './regions25.js';

const clamp26 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num26 = (v, f = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : f);
const round26 = (v) => Math.round(v * 100) / 100;
function hash26(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const DEEP26_LIMITS = { regions: 9, stars: 9, resources: 7,
  civs: 10, emergentCivs: 3, timeline: 260, series: 72,
  decisionsPerCiv: 24, maxStepsPerCall: 240, stepDays: 360,
  maxYearsPerCall: 240, reserveCap: 1e12, prestigeCap: 1e9 };
// 1 dia simulado do jogo = 30 dias universais na velocidade normal
// (a camada temporal é um resumo de longuíssimo prazo, não o relógio
// da cidade). Velocidades são LOCAIS e não dão vantagem competitiva.
export const DEEP26_SPEEDS = {
  pausado: { name: '⏸️ Pausado', mult: 0,
    desc: 'A camada temporal local não avança.' },
  normal: { name: '▶️ Normal', mult: 1,
    desc: '1 dia do jogo ≈ 30 dias universais.' },
  acelerada: { name: '⏩ Acelerada', mult: 10,
    desc: '10× o resumo temporal local.' },
  muito_acelerada: { name: '⏭️ Muito acelerada', mult: 100,
    desc: '100×, sempre por processamento resumido com teto.' },
};
export const DEEP26_HONESTY = 'A Fase 26 é a camada de '
  + 'longuíssimo prazo sobre as eras, regiões, recursos e '
  + 'civilizações existentes — não cria um segundo jogo. Eras '
  + 'universais avançam pelo ESTADO do universo (regiões, '
  + 'megaconstruções, ciência, sustentabilidade, vitalidade), nunca '
  + 'só pelo tempo. Estrelas e galáxias evoluem por modelos '
  + 'matemáticos simplificados e abstratos (sem astrofísica em tempo '
  + 'real e sem punição destrutiva: habitabilidade tem piso e '
  + 'adaptação é administrável). Recursos têm reservas finitas com '
  + 'conservação (extraído + reserva = inicial + regenerado + '
  + 'descoberto). Civilizações simuladas podem surgir, declinar, se '
  + 'transformar e se recuperar; o seu progresso nunca é apagado. '
  + 'A velocidade temporal é local e não dá vantagem multiplayer; '
  + 'no mundo compartilhado o tempo autoritativo é o do servidor. '
  + 'Hoje há ~zero jogadores reais; as outras civilizações são '
  + 'simuladas e rotuladas.';
export const DEEP26_ERAS = [
  { id: 'expansao', name: '🌱 Era de Expansão Universal',
    desc: 'Civilizações ocupam novos sistemas e regiões.',
    effects: { research: 1, trade: 1, energy: 1, regen: 1,
      maintenance: 1 },
    req: {} },
  { id: 'consolidacao', name: '🏛️ Era de Consolidação',
    desc: 'Redes regionais e instituições estabilizam a expansão.',
    effects: { research: 1.05, trade: 1.05, energy: 1, regen: 1.05,
      maintenance: 0.97 },
    req: { regions: 1, classification: 12, sustainability: 35 } },
  { id: 'grandes_civilizacoes', name: '👑 Era das Grandes Civilizações',
    desc: 'Civilizações maduras administram múltiplas regiões.',
    effects: { research: 1.1, trade: 1.1, energy: 1.05, regen: 1.05,
      maintenance: 0.95 },
    req: { regions: 3, classification: 28, civVitality: 45,
      sustainability: 40 } },
  { id: 'integracao_interestelar',
    name: '🕸️ Era de Integração Interestelar',
    desc: 'Regiões e civilizações formam redes econômicas estáveis.',
    effects: { research: 1.15, trade: 1.18, energy: 1.08, regen: 1.1,
      maintenance: 0.93 },
    req: { regions: 5, classification: 42, networks: 2,
      civVitality: 50 } },
  { id: 'megaconstrucoes', name: '🏗️ Era das Megaconstruções Universais',
    desc: 'Estruturas de escala estelar viram infraestrutura comum.',
    effects: { research: 1.2, trade: 1.2, energy: 1.2, regen: 1.1,
      maintenance: 1.05 },
    req: { regions: 5, classification: 55, megastructures: 4,
      sustainability: 45 } },
  { id: 'inteligencia_avancada',
    name: '🤖 Era de Inteligência Avançada',
    desc: 'IA supervisionada coordena redes sem retirar o controle.',
    effects: { research: 1.35, trade: 1.22, energy: 1.15, regen: 1.2,
      maintenance: 0.9 },
    req: { regions: 7, classification: 68, science: 16,
      civVitality: 55, sustainability: 50 } },
  { id: 'transformacoes_cosicas',
    name: '🌠 Era das Transformações Cósmicas',
    desc: 'Civilizações adaptam-se a estrelas e regiões em mudança.',
    effects: { research: 1.45, trade: 1.25, energy: 1.3, regen: 1.35,
      maintenance: 0.92 },
    req: { regions: 8, classification: 80, megastructures: 8,
      science: 20, sustainability: 60, civVitality: 60 } },
];
export const deep26EraDef = (i) => DEEP26_ERAS[
  clamp26(Math.floor(num26(i)), 0, DEEP26_ERAS.length - 1)];
const STAR_TYPES = [
  { type: 'tipo solar', baseLum: 1, drift: 0.02 },
  { type: 'anã vermelha estável', baseLum: 0.35, drift: 0.005 },
  { type: 'estrela jovem brilhante', baseLum: 1.8, drift: 0.06 },
  { type: 'sistema binário', baseLum: 1.4, drift: 0.04 },
  { type: 'gigante azul distante', baseLum: 2.6, drift: 0.09 },
  { type: 'berçário estelar', baseLum: 0.8, drift: 0.03 },
  { type: 'anã laranja', baseLum: 0.6, drift: 0.01 },
  { type: 'estrela variável calma', baseLum: 1.1, drift: 0.05 },
  { type: 'pulsar distante (observado)', baseLum: 0.5, drift: 0.02 },
];
export const DEEP26_GALAXIES = [
  { id: 'braco_origem', name: '🌌 Braço de Origem',
    desc: 'Regiões próximas e conhecidas; exploração mais barata.' },
  { id: 'halo_exterior', name: '✨ Halo Exterior',
    desc: 'Regiões distantes, ricas e mais difíceis de administrar.' },
  { id: 'nuvem_fronteira', name: '🌫️ Nuvem de Fronteira',
    desc: 'Condições especiais e ciência rara; logística lenta.' },
];
const GALAXY_OF = { origem: 'braco_origem',
  corredor_comercial: 'braco_origem', cinturao_forja: 'braco_origem',
  jardim_interestelar: 'braco_origem', aglomerado_aurora: 'halo_exterior',
  oceano_mare_azul: 'halo_exterior', fronteira_sinal: 'halo_exterior',
  nebulosa_serena: 'nuvem_fronteira', vale_observatorio: 'nuvem_fronteira' };
const RESOURCE_SEED = { minerais_raros: 4.2e9, materiais_avancados: 3.1e9,
  construcao_espacial: 2.6e9, energeticos: 5.4e9, componentes: 3.8e9,
  biologicos: 6.2e9, cientificos: 1.9e9 };
const REGEN_RATE = { biologicos: 0.0016, energeticos: 0.0011,
  cientificos: 0.0006, componentes: 0.0002 };
const ORG_FORMS = ['federação regional', 'rede de cidades',
  'comunidade interestelar', 'confederação de habitats',
  'administração distribuída', 'aliança de regiões'];
const EMERGENT_NAMES = ['Pacto das Marés Altas', 'Liga do Amanhecer Lento',
  'Comunidade dos Faróis'];

function defaultDeep26(now) {
  return { v: 1, epochDay: 0, carryDays: 0, speed: 'normal',
    eraIndex: 0, eraSinceEpochDay: 0, prestige: 0,
    stars: {}, regions: {}, resources: {}, civs: {}, emergent: [],
    timeline: [], series: [],
    counters: { eras: 0, adaptations: 0, decisions: 0, emergences: 0,
      transformations: 0, discoveries: 0, simulatedYears: 0,
      scienceYield: 0 },
    lastAt: now || 0 };
}
function seedStarsRegions(dt, seed) {
  REG25_REGION_DEFS.forEach((def, i) => {
    const st = STAR_TYPES[i % STAR_TYPES.length];
    if (!dt.stars[def.id]) {
      dt.stars[def.id] = { regionId: def.id, type: st.type,
        luminosity: round26(st.baseLum
          * (0.9 + hash26(`${seed}|star|${def.id}`) * 0.2)),
        baseLuminosity: st.baseLum, drift: st.drift,
        habitability: Math.round(55
          + hash26(`${seed}|hab|${def.id}`) * 35),
        energyAvailable: Math.round(40
          + hash26(`${seed}|energy|${def.id}`) * 50),
        phase: 'estavel', adaptation: 20, adaptationNeed: 10 };
    }
    if (!dt.regions[def.id]) {
      const h = (k) => hash26(`${seed}|reg26|${def.id}|${k}`);
      dt.regions[def.id] = { id: def.id,
        galaxyId: GALAXY_OF[def.id] || 'braco_origem',
        resourceRichness: Math.round(35 + h('rich') * 60),
        difficulty: Math.round(20 + h('diff') * 65),
        concentration: Math.round(15 + h('conc') * 70),
        advancement: Math.round(20 + h('adv') * 60),
        decline: Math.round(h('decl') * 35),
        isolation: Math.round(10 + h('iso') * 80),
        extremes: Math.round(h('ext') * 70),
        habitability: Math.round(45 + h('hab') * 50),
        environment: Math.round(45 + h('env') * 50) };
    }
  });
}
function seedResources(dt) {
  for (const r of COSMOS_RESOURCES) {
    if (!dt.resources[r.id]) {
      const initial = RESOURCE_SEED[r.id] || 1e9;
      dt.resources[r.id] = { id: r.id, initial, reserve: initial,
        extracted: 0, regenerated: 0, discovered: 0, substituted: 0,
        valueIndex: 100, dependence: 50 };
    }
  }
}
function seedCivs(state, dt, seed) {
  const c15 = ensureCivilizations(state, state.lastTick || 0);
  for (const base of NPC_CIVILIZATIONS) {
    if (!dt.civs[base.id]) {
      const src = (c15.civs && c15.civs[base.id]) || {};
      dt.civs[base.id] = { id: base.id, name: base.name,
        simulated: true, emergent: false,
        vitality: Math.round(clamp26(num26(src.economy, 55), 5, 100)),
        phase: 'estavel',
        organization: ORG_FORMS[Math.floor(
          hash26(`${seed}|org|${base.id}`) * ORG_FORMS.length)],
        adaptations: 0, decisions: [] };
    }
  }
  if (!dt.civs.jogador) {
    dt.civs.jogador = { id: 'jogador', name: 'Sua civilização',
      simulated: false, emergent: false, vitality: 60,
      phase: 'estavel', organization: 'administração do jogador',
      adaptations: 0, decisions: [] };
  }
}
export function ensureDeep26(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.deepTime26 && state.deepTime26._v26 === 1) {
    return state.deepTime26;
  }
  const raw = state.deepTime26 && typeof state.deepTime26 === 'object'
    ? state.deepTime26 : {};
  const dt = { ...defaultDeep26(clock), ...raw };
  dt.epochDay = clamp26(Math.floor(num26(raw.epochDay)), 0, 1e12);
  dt.carryDays = clamp26(num26(raw.carryDays), 0, 1e7);
  dt.speed = DEEP26_SPEEDS[raw.speed] ? raw.speed : 'normal';
  dt.eraIndex = clamp26(Math.floor(num26(raw.eraIndex)), 0,
    DEEP26_ERAS.length - 1);
  dt.eraSinceEpochDay = clamp26(num26(raw.eraSinceEpochDay), 0, 1e12);
  dt.prestige = clamp26(Math.floor(num26(raw.prestige)), 0,
    DEEP26_LIMITS.prestigeCap);
  dt.stars = raw.stars && typeof raw.stars === 'object' ? raw.stars : {};
  dt.regions = raw.regions && typeof raw.regions === 'object'
    ? raw.regions : {};
  dt.resources = raw.resources && typeof raw.resources === 'object'
    ? raw.resources : {};
  dt.civs = raw.civs && typeof raw.civs === 'object' ? raw.civs : {};
  dt.emergent = (Array.isArray(raw.emergent) ? raw.emergent : [])
    .filter((e) => e && typeof e.id === 'string')
    .slice(0, DEEP26_LIMITS.emergentCivs);
  dt.timeline = (Array.isArray(raw.timeline) ? raw.timeline : [])
    .filter((e) => e && typeof e.title === 'string')
    .slice(-DEEP26_LIMITS.timeline).map((e) => ({
      epochDay: clamp26(num26(e.epochDay), 0, 1e12),
      category: String(e.category || 'universo').slice(0, 30),
      title: String(e.title).slice(0, 160),
      detail: String(e.detail || '').slice(0, 320),
      civId: e.civId || null, regionId: e.regionId || null,
      era: clamp26(Math.floor(num26(e.era)), 0, DEEP26_ERAS.length - 1),
    }));
  dt.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && Number.isFinite(s.epochDay))
    .slice(-DEEP26_LIMITS.series);
  dt.counters = { ...defaultDeep26(clock).counters,
    ...(raw.counters && typeof raw.counters === 'object'
      ? raw.counters : {}) };
  for (const k of Object.keys(dt.counters)) {
    dt.counters[k] = clamp26(Math.floor(num26(dt.counters[k])), 0, 1e12);
  }
  const seed = state.citySeed || state.cityName || 'city-empire';
  seedStarsRegions(dt, seed);
  // Renormalização anti-adulteração dos campos numéricos.
  for (const def of REG25_REGION_DEFS) {
    const st = dt.stars[def.id];
    st.luminosity = round26(clamp26(num26(st.luminosity, 1), 0.05, 8));
    st.habitability = clamp26(num26(st.habitability, 60), 35, 100);
    st.energyAvailable = clamp26(num26(st.energyAvailable, 50), 0, 100);
    st.adaptation = clamp26(num26(st.adaptation, 20), 0, 100);
    st.adaptationNeed = clamp26(num26(st.adaptationNeed, 10), 0, 100);
    if (!['estavel', 'variavel', 'expansao_lenta', 'adaptacao']
      .includes(st.phase)) st.phase = 'estavel';
    const rg = dt.regions[def.id];
    for (const f of ['resourceRichness', 'difficulty', 'concentration',
      'advancement', 'decline', 'isolation', 'extremes', 'habitability',
      'environment']) rg[f] = clamp26(num26(rg[f], 50), 0, 100);
    rg.habitability = Math.max(30, rg.habitability);
  }
  seedResources(dt);
  for (const r of COSMOS_RESOURCES) {
    const rec = dt.resources[r.id];
    rec.initial = clamp26(num26(rec.initial, RESOURCE_SEED[r.id]),
      1, DEEP26_LIMITS.reserveCap);
    rec.reserve = clamp26(num26(rec.reserve, rec.initial), 0,
      DEEP26_LIMITS.reserveCap);
    rec.extracted = clamp26(num26(rec.extracted), 0,
      DEEP26_LIMITS.reserveCap);
    rec.regenerated = clamp26(num26(rec.regenerated), 0,
      DEEP26_LIMITS.reserveCap);
    rec.discovered = clamp26(num26(rec.discovered), 0,
      DEEP26_LIMITS.reserveCap);
    rec.substituted = clamp26(num26(rec.substituted), 0, 100);
    rec.valueIndex = clamp26(num26(rec.valueIndex, 100), 20, 600);
    rec.dependence = clamp26(num26(rec.dependence, 50), 0, 100);
    // Conservação imposta na renormalização: reserva nunca excede o
    // total conhecido menos o extraído.
    const known = rec.initial + rec.regenerated + rec.discovered;
    rec.reserve = Math.min(rec.reserve,
      Math.max(0, known - rec.extracted));
  }
  seedCivs(state, dt, seed);
  for (const civ of Object.values(dt.civs)) {
    civ.vitality = clamp26(num26(civ.vitality, 55), 1, 100);
    civ.adaptations = clamp26(Math.floor(num26(civ.adaptations)), 0, 1e6);
    civ.decisions = (Array.isArray(civ.decisions) ? civ.decisions : [])
      .filter((d) => d && typeof d.title === 'string')
      .slice(-DEEP26_LIMITS.decisionsPerCiv);
    if (!['ascensao', 'estavel', 'declinio', 'transformacao',
      'recuperacao'].includes(civ.phase)) civ.phase = 'estavel';
  }
  dt.lastAt = num26(raw.lastAt, clock);
  dt._v26 = 1;
  state.deepTime26 = dt;
  return dt;
}
function record26(dt, category, title, detail, extra = {}) {
  const entry = { epochDay: Math.floor(dt.epochDay), category,
    title: String(title).slice(0, 160),
    detail: String(detail || '').slice(0, 320),
    civId: extra.civId || null, regionId: extra.regionId || null,
    era: dt.eraIndex };
  const last = dt.timeline[dt.timeline.length - 1];
  if (last && last.title === entry.title
    && Math.abs(last.epochDay - entry.epochDay) < 360) return last;
  dt.timeline.push(entry);
  if (dt.timeline.length > DEEP26_LIMITS.timeline) {
    dt.timeline.splice(0, dt.timeline.length - DEEP26_LIMITS.timeline);
  }
  return entry;
}
export function deep26UniverseState(state, now) {
  const dt = ensureDeep26(state, now);
  const rg25 = ensureReg25(state, now);
  const w = ensureWorld(state, now);
  const classification = civilizationClassification(state, now);
  const classScore = clamp26(num26(
    classification && (classification.score ?? classification.index
      ?? classification.value), 0), 0, 100);
  const mega = (state.cosmos && state.cosmos.counters
    ? num26(state.cosmos.counters.megaBuilt) : 0)
    + (state.megastructures22 && Array.isArray(state.megastructures22.built)
      ? state.megastructures22.built.length : 0);
  const civs = Object.values(dt.civs).filter((c) => c.simulated);
  const civVitality = civs.length
    ? civs.reduce((s, c) => s + c.vitality, 0) / civs.length : 50;
  const sustainability = Object.values(dt.regions)
    .reduce((s, r) => s + r.environment, 0)
    / Math.max(1, Object.keys(dt.regions).length);
  return { regions: Object.keys(rg25.administered || {}).length,
    networks: rg25.counters ? num26(rg25.counters.networks) : 0,
    classification: Math.round(classScore),
    megastructures: Math.floor(mega),
    science: w.science && Array.isArray(w.science.done)
      ? w.science.done.length : 0,
    civVitality: Math.round(civVitality),
    sustainability: Math.round(sustainability),
    eraF9: w.eraIndex || 0 };
}
export function deep26EraCheck(state, now) {
  const dt = ensureDeep26(state, now);
  const metrics = deep26UniverseState(state, now);
  const next = DEEP26_ERAS[dt.eraIndex + 1] || null;
  if (!next) return { current: deep26EraDef(dt.eraIndex), next: null,
    conditions: [], ready: false, metrics };
  const labels = { regions: 'Regiões administradas (F25)',
    classification: 'Classificação civilizacional (F14)',
    networks: 'Projetos de rede concluídos (F25)',
    megastructures: 'Megaconstruções (F14+F22)',
    science: 'Projetos científicos (F9)',
    civVitality: 'Vitalidade média das civilizações simuladas',
    sustainability: 'Sustentabilidade média das regiões' };
  const conditions = Object.entries(next.req).map(([key, target]) => ({
    key, label: labels[key] || key,
    current: Math.floor(metrics[key] || 0), target,
    ok: (metrics[key] || 0) >= target }));
  return { current: deep26EraDef(dt.eraIndex),
    next: { index: dt.eraIndex + 1, ...next }, conditions,
    ready: conditions.every((c) => c.ok), metrics };
}
function maybeAdvanceEra26(state, dt, now, lines) {
  let guard = 0;
  while (dt.eraIndex < DEEP26_ERAS.length - 1 && guard++ < 7) {
    const check = deep26EraCheck(state, now);
    if (!check.ready) break;
    dt.eraIndex += 1;
    dt.eraSinceEpochDay = Math.floor(dt.epochDay);
    dt.counters.eras += 1;
    dt.prestige = Math.min(DEEP26_LIMITS.prestigeCap,
      dt.prestige + 50 * dt.eraIndex);
    const era = deep26EraDef(dt.eraIndex);
    record26(dt, 'era', `${era.name} começou`,
      `${era.desc} Transição pelo estado do universo `
      + `(${check.conditions.map((c) => `${c.label} ${c.current}/${c.target}`).join(' · ')}), não só pelo tempo.`);
    worldRecordHistory(state, 'era',
      `${era.name} (era universal)`,
      'A camada de longuíssimo prazo registrou a transição pelo estado do universo.', now);
    lines.push(`🌠 Nova era universal: ${era.name}.`);
  }
}
function stepStarsRegions26(dt, years, lines) {
  for (const def of REG25_REGION_DEFS) {
    const st = dt.stars[def.id];
    const rg = dt.regions[def.id];
    const cycle = Math.sin((dt.epochDay / 36000)
      + hash26(`cycle|${def.id}`) * Math.PI * 2);
    const targetLum = st.baseLuminosity
      * (1 + cycle * st.drift * Math.min(10, years / 10 + 1));
    st.luminosity = round26(clamp26(
      st.luminosity + (targetLum - st.luminosity)
        * Math.min(1, years / 50), 0.05, 8));
    const lumShift = Math.abs(st.luminosity - st.baseLuminosity)
      / Math.max(0.1, st.baseLuminosity);
    st.phase = lumShift > 0.35 ? 'expansao_lenta'
      : lumShift > 0.18 ? 'variavel'
        : st.adaptationNeed > 55 ? 'adaptacao' : 'estavel';
    st.adaptationNeed = clamp26(st.adaptationNeed
      + (lumShift * 60 - st.adaptation * 0.4 - 8) * Math.min(1, years / 20),
    0, 100);
    const pressure = Math.max(0, st.adaptationNeed - st.adaptation);
    st.habitability = clamp26(st.habitability
      + (pressure > 25 ? -Math.min(3, years * 0.05)
        : Math.min(2, years * 0.03)), 35, 100);
    st.energyAvailable = clamp26(30 + st.luminosity * 25
      + st.adaptation * 0.2 - pressure * 0.2, 0, 100);
    // Região/galáxia: características evoluem devagar e com piso.
    rg.advancement = clamp26(rg.advancement
      + (rg.concentration > 60 ? 0.4 : 0.15) * Math.min(10, years)
      - rg.decline * 0.01 * Math.min(10, years), 0, 100);
    rg.decline = clamp26(rg.decline
      + (rg.environment < 40 ? 0.3 : -0.2) * Math.min(10, years), 0, 100);
    rg.environment = clamp26(rg.environment
      + (rg.advancement > 70 && rg.concentration > 70 ? -0.25 : 0.18)
        * Math.min(10, years), 5, 100);
    rg.habitability = clamp26((rg.habitability + st.habitability) / 2
      + (rg.environment - 50) * 0.01, 30, 100);
    rg.concentration = clamp26(rg.concentration
      + (rg.habitability > 65 ? 0.2 : -0.15) * Math.min(10, years),
    0, 100);
    if (st.phase === 'expansao_lenta' && pressure > 40
      && hash26(`star|${def.id}|${Math.floor(dt.epochDay / 3600)}`) < 0.3) {
      record26(dt, 'cosmico',
        `Estrela de ${def.name} exige adaptação`,
        `Luminosidade ${st.luminosity} (base ${st.baseLuminosity}); `
        + 'habitabilidade protegida por piso e adaptação administrável, sem destruição.',
      { regionId: def.id });
      lines.push(`⭐ ${def.name}: estrela em expansão lenta; adaptação recomendada.`);
    }
  }
}
function stepResources26(state, dt, years, era) {
  const rg25 = ensureReg25(state, state.lastTick || 0);
  const administered = Math.max(1,
    Object.keys(rg25.administered || {}).length);
  for (const r of COSMOS_RESOURCES) {
    const rec = dt.resources[r.id];
    const richness = Object.values(dt.regions)
      .reduce((s, x) => s + x.resourceRichness, 0)
      / Math.max(1, Object.keys(dt.regions).length) / 100;
    const demand = rec.initial * 0.00004 * administered
      * (1 - rec.substituted / 200) * richness;
    const extracted = Math.min(rec.reserve, demand * years);
    rec.reserve -= extracted;
    rec.extracted += extracted;
    const regenRate = (REGEN_RATE[r.id] || 0) * era.effects.regen;
    const regenerated = Math.min(rec.initial * 0.02,
      rec.initial * regenRate * years / 100);
    rec.reserve += regenerated;
    rec.regenerated += regenerated;
    // Descoberta rara e determinística: só com ciência/presença, teto.
    const knowledge = state.expansion && state.expansion.regions
      ? Object.values(state.expansion.regions)
        .reduce((s, x) => s + num26(x && x.knowledge), 0) : 0;
    if (knowledge >= 120 && rec.discovered < rec.initial * 0.25
      && hash26(`disc26|${r.id}|${Math.floor(dt.epochDay / 36000)}`) < 0.2) {
      const found = rec.initial * 0.01;
      rec.reserve += found;
      rec.discovered += found;
      dt.counters.discoveries += 1;
      record26(dt, 'descoberta',
        `Nova reserva de ${r.name} catalogada`,
        'Descoberta da cartografia/ciência existente; reserva finita e contabilizada.');
    }
    const scarcity = 1 - rec.reserve
      / Math.max(1, rec.initial + rec.regenerated + rec.discovered);
    rec.valueIndex = clamp26(70 + scarcity * 260
      - rec.substituted * 0.4, 20, 600);
    rec.dependence = clamp26(30 + scarcity * 60
      - rec.substituted * 0.5, 0, 100);
    if (scarcity > 0.55 && rec.substituted < 80) {
      // Substituição tecnológica gradual (ciência existente).
      const science = state.world && state.world.science
        ? (state.world.science.done || []).length : 0;
      rec.substituted = clamp26(rec.substituted
        + Math.min(2, science * 0.05) * Math.min(10, years), 0, 80);
    }
  }
}
function stepCivs26(dt, years, era, lines) {
  const avgEnv = Object.values(dt.regions)
    .reduce((s, r) => s + r.environment, 0)
    / Math.max(1, Object.keys(dt.regions).length);
  const avgHab = Object.values(dt.stars)
    .reduce((s, r) => s + r.habitability, 0)
    / Math.max(1, Object.keys(dt.stars).length);
  for (const civ of Object.values(dt.civs)) {
    const before = civ.phase;
    const drift = ((avgEnv - 50) * 0.02 + (avgHab - 60) * 0.02
      + (era.effects.research - 1) * 4
      + (hash26(`civ26|${civ.id}|${Math.floor(dt.epochDay / 3600)}`)
        - 0.5) * 2) * Math.min(10, years);
    civ.vitality = clamp26(civ.vitality + drift, 1, 100);
    civ.phase = civ.vitality >= 72 ? 'ascensao'
      : civ.vitality >= 45 ? (before === 'declinio' ? 'recuperacao'
        : 'estavel')
        : civ.vitality >= 28 ? 'declinio' : 'transformacao';
    if (civ.phase !== before) {
      dt.counters.transformations += 1;
      if (civ.phase === 'transformacao') {
        civ.organization = ORG_FORMS[Math.floor(hash26(
          `org26|${civ.id}|${Math.floor(dt.epochDay / 3600)}`)
          * ORG_FORMS.length)];
        civ.vitality = Math.max(civ.vitality, 32); // reorganiza, não some
      }
      record26(dt, 'civilizacao',
        `${civ.name}: ${before} → ${civ.phase}`,
        `Vitalidade ${Math.round(civ.vitality)}/100; organização: `
        + `${civ.organization}. Declínio tem recuperação; nada é apagado.`,
      { civId: civ.id });
      if (civ.simulated) {
        lines.push(`👑 ${civ.name} (simulada) entrou em ${civ.phase}.`);
      }
    }
    // Decisão determinística de adaptação (causa identificável).
    if (civ.simulated
      && hash26(`dec26|${civ.id}|${Math.floor(dt.epochDay / 3600)}`) < 0.35) {
      const title = avgEnv < 45 ? 'Conservar recursos e recuperar ambiente'
        : avgHab < 55 ? 'Adaptar habitats às estrelas'
          : civ.vitality < 45 ? 'Reorganizar administração e cooperar'
            : 'Investir em redes regionais';
      civ.decisions.push({ epochDay: Math.floor(dt.epochDay), title,
        cause: `ambiente ${Math.round(avgEnv)}, habitabilidade `
          + `${Math.round(avgHab)}, vitalidade ${Math.round(civ.vitality)}` });
      if (civ.decisions.length > DEEP26_LIMITS.decisionsPerCiv) {
        civ.decisions.splice(0,
          civ.decisions.length - DEEP26_LIMITS.decisionsPerCiv);
      }
      civ.adaptations += 1;
      dt.counters.decisions += 1;
    }
  }
  // Surgimento: nova civilização simulada só com condições reais.
  if (dt.emergent.length < DEEP26_LIMITS.emergentCivs
    && dt.eraIndex >= 2 && avgHab >= 62 && avgEnv >= 50
    && hash26(`emerge26|${Math.floor(dt.epochDay / 36000)}`) < 0.25) {
    const idx = dt.emergent.length;
    const id = `emergente_${idx + 1}`;
    if (!dt.civs[id]) {
      const name = EMERGENT_NAMES[idx % EMERGENT_NAMES.length];
      dt.civs[id] = { id, name, simulated: true, emergent: true,
        vitality: 48, phase: 'ascensao',
        organization: 'comunidade interestelar', adaptations: 0,
        decisions: [] };
      dt.emergent.push({ id, name, epochDay: Math.floor(dt.epochDay) });
      dt.counters.emergences += 1;
      record26(dt, 'fundacao', `Surgiu ${name} (simulada)`,
        'Nova civilização simulada em região habitável e sustentável; '
        + 'rotulada, sem vantagem sobre o jogador.', { civId: id });
      lines.push(`🌱 Nova civilização simulada: ${name}.`);
    }
  }
}
function snapshotSeries26(dt) {
  const civs = Object.values(dt.civs);
  dt.series.push({ epochDay: Math.floor(dt.epochDay),
    era: dt.eraIndex,
    civVitality: Math.round(civs.reduce((s, c) => s + c.vitality, 0)
      / Math.max(1, civs.length)),
    environment: Math.round(Object.values(dt.regions)
      .reduce((s, r) => s + r.environment, 0)
      / Math.max(1, Object.keys(dt.regions).length)),
    reservePct: Math.round(Object.values(dt.resources)
      .reduce((s, r) => s + r.reserve
        / Math.max(1, r.initial + r.regenerated + r.discovered), 0)
      / Math.max(1, Object.keys(dt.resources).length) * 100) });
  if (dt.series.length > DEEP26_LIMITS.series) {
    dt.series.splice(0, dt.series.length - DEEP26_LIMITS.series);
  }
}
// Avanço resumido: passos de 1 ano universal (360 dias), com teto de
// passos por chamada — períodos longos nunca travam o aparelho.
export function deep26StepDays(state, universalDays, now) {
  const dt = ensureDeep26(state, now);
  const lines = [];
  let remaining = clamp26(num26(universalDays), 0,
    DEEP26_LIMITS.maxStepsPerCall * DEEP26_LIMITS.stepDays);
  let steps = 0;
  while (remaining > 0 && steps < DEEP26_LIMITS.maxStepsPerCall) {
    const chunk = Math.min(DEEP26_LIMITS.stepDays, remaining);
    const years = chunk / 360;
    dt.epochDay += chunk;
    remaining -= chunk;
    steps += 1;
    const era = deep26EraDef(dt.eraIndex);
    stepStarsRegions26(dt, years, lines);
    stepResources26(state, dt, years, era);
    stepCivs26(dt, years, era, lines);
    // Rendimento científico pequeno e com teto da camada temporal.
    const w = ensureWorld(state, now);
    if (w.science && dt.eraIndex >= 1) {
      const gain = Math.min(25, Math.round(
        era.effects.research * years * 2));
      if (gain > 0) {
        w.science.points = clamp26(num26(w.science.points) + gain,
          0, 100000);
        dt.counters.scienceYield += gain;
      }
    }
    maybeAdvanceEra26(state, dt, now, lines);
    if (steps % 10 === 0) snapshotSeries26(dt);
  }
  if (steps > 0) snapshotSeries26(dt);
  dt.counters.simulatedYears += Math.floor(steps);
  dt.lastAt = now || dt.lastAt;
  return lines.slice(0, 8);
}
export function simulateDeepPeriod26(state, years, now) {
  const dt = ensureDeep26(state, now);
  const wanted = clamp26(Math.floor(num26(years)), 1,
    DEEP26_LIMITS.maxYearsPerCall);
  const lines = deep26StepDays(state, wanted * 360, now);
  record26(dt, 'universo',
    `Período resumido de ${wanted} ano(s) universais simulado`,
    'Processamento resumido local com teto; sem vantagem multiplayer '
    + 'e sem apagar progresso.');
  return { ok: true, years: wanted, epochDay: Math.floor(dt.epochDay),
    era: deep26EraDef(dt.eraIndex), lines,
    note: 'Simulação resumida local: afeta só a camada temporal '
      + '(eras/estrelas/recursos/civilizações simuladas), com tetos.' };
}
export function setDeepSpeed26(state, speed, now) {
  const dt = ensureDeep26(state, now);
  if (!DEEP26_SPEEDS[speed]) {
    return { ok: false, error: 'Velocidade temporal desconhecida.' };
  }
  dt.speed = speed;
  return { ok: true, speed, def: DEEP26_SPEEDS[speed],
    note: 'Velocidade local da camada temporal; o tempo do mundo '
      + 'compartilhado continua autoritativo no servidor.' };
}
export function adaptStarRegion26(state, regionId, now) {
  const dt = ensureDeep26(state, now);
  const st = dt.stars[regionId];
  const def = REG25_REGION_DEFS.find((r) => r.id === regionId);
  if (!st || !def) return { ok: false, error: 'Região desconhecida.' };
  const cost = 250000 + Math.round(st.adaptationNeed * 5000);
  if (Math.floor(state.coins || 0) < cost) {
    return { ok: false,
      error: `Moedas insuficientes para adaptar ${def.name}: `
        + `🪙 ${cost.toLocaleString('pt-BR')}.` };
  }
  state.coins = Math.floor(state.coins) - cost;
  st.adaptation = clamp26(st.adaptation + 25, 0, 100);
  st.adaptationNeed = clamp26(st.adaptationNeed - 30, 0, 100);
  st.habitability = clamp26(st.habitability + 6, 35, 100);
  dt.civs.jogador.adaptations += 1;
  dt.counters.adaptations += 1;
  addLedger(state, 'deep26', `Adaptação estelar: ${def.name}`,
    -cost, 0, now);
  record26(dt, 'cosmico', `Adaptação concluída em ${def.name}`,
    `Infraestrutura adaptada à estrela (${st.type}); habitabilidade `
    + `${Math.round(st.habitability)}/100.`, { regionId });
  return { ok: true, cost, star: { ...st } };
}
export function deep26Timeline(state, filters = {}, now) {
  const dt = ensureDeep26(state, now);
  const w = ensureWorld(state, now);
  const from = num26(filters.fromEpochDay, 0);
  const to = num26(filters.toEpochDay, Infinity);
  const deep = dt.timeline.map((e) => ({ ...e, source: 'tempo26',
    year: Math.floor(e.epochDay / 360) + 1 }));
  // História real já registrada nas camadas anteriores (F9/F15/F19),
  // normalizada sem inventar eventos.
  const legacy = (w.history || []).map((e) => ({
    epochDay: 0, year: 1, category: e.kind || 'historia',
    title: e.title, detail: e.detail || '', civId: null,
    regionId: null, era: e.era || 0, source: 'historia' }));
  return [...legacy, ...deep]
    .filter((e) => e.epochDay >= from && e.epochDay <= to)
    .filter((e) => !filters.category || e.category === filters.category)
    .filter((e) => !filters.civId || e.civId === filters.civId)
    .filter((e) => !filters.regionId || e.regionId === filters.regionId)
    .slice(-200).reverse();
}
export function deep26Compare(state, now) {
  const dt = ensureDeep26(state, now);
  const first = dt.series[0] || null;
  const last = dt.series[dt.series.length - 1] || null;
  return { first, last,
    regions: REG25_REGION_DEFS.map((def) => ({
      id: def.id, name: def.name, ...dt.regions[def.id],
      star: { ...dt.stars[def.id] } }))
      .sort((a, b) => b.advancement - a.advancement),
    civs: Object.values(dt.civs)
      .map((c) => ({ ...c, decisions: [...c.decisions].slice(-3) }))
      .sort((a, b) => b.vitality - a.vitality) };
}
export function deep26Report(state, now) {
  const dt = ensureDeep26(state, now);
  const check = deep26EraCheck(state, now);
  return { epochDay: Math.floor(dt.epochDay),
    year: Math.floor(dt.epochDay / 360) + 1, speed: dt.speed,
    era: { index: dt.eraIndex, ...deep26EraDef(dt.eraIndex) },
    nextEra: check.next, conditions: check.conditions,
    metrics: check.metrics, prestige: dt.prestige,
    counters: { ...dt.counters },
    resources: COSMOS_RESOURCES.map((r) => {
      const rec = dt.resources[r.id];
      const known = rec.initial + rec.regenerated + rec.discovered;
      return { ...r, ...rec, reservePct: Math.round(
        rec.reserve / Math.max(1, known) * 100),
        conservation: Math.round(known - rec.extracted - rec.reserve) };
    }) };
}
export function deep26Panel(state, now) {
  const dt = ensureDeep26(state, now);
  return { honesty: DEEP26_HONESTY, limits: DEEP26_LIMITS,
    speeds: DEEP26_SPEEDS, eras: DEEP26_ERAS,
    galaxies: DEEP26_GALAXIES, report: deep26Report(state, now),
    compare: deep26Compare(state, now),
    timeline: deep26Timeline(state, {}, now).slice(0, 40),
    series: [...dt.series] };
}
export function deep26EmpireTick(state, dtMin, now) {
  const dt = ensureDeep26(state, now);
  const mult = DEEP26_SPEEDS[dt.speed].mult;
  if (!mult || !(dtMin > 0)) return [];
  // dtMin são minutos simulados do jogo; 1 dia do jogo = 30 dias
  // universais na velocidade normal, sempre resumido e com teto.
  const universalDays = (dtMin / 1440) * 30 * mult;
  dt.carryDays += universalDays;
  if (dt.carryDays < 30) return [];
  const whole = Math.floor(dt.carryDays / 30) * 30;
  dt.carryDays -= whole;
  return deep26StepDays(state, whole, now);
}
export function deep26Offline(state, offlineResult, now) {
  const dt = ensureDeep26(state, now);
  const mult = DEEP26_SPEEDS[dt.speed].mult;
  if (!mult) return [];
  const hours = clamp26(num26(offlineResult
    && offlineResult.effectiveMs) / 3600000, 0, 8); // teto offline 8h
  if (hours <= 0) return [];
  const universalDays = (hours / 24) * 30 * mult;
  const lines = deep26StepDays(state, universalDays, now);
  return lines.length
    ? [`🌠 Tempo universal (resumo offline, teto 8h): ${lines[0]}`]
    : [`🌠 Tempo universal avançou em resumo dentro do teto offline `
      + `(ano universal ${Math.floor(dt.epochDay / 360) + 1}).`];
}
export function deep26Metric(state, metric, now) {
  const dt = ensureDeep26(state, now);
  if (metric === 'deep26Era') return dt.eraIndex;
  if (metric === 'deep26Years') return Math.floor(dt.epochDay / 360);
  if (metric === 'deep26Adaptations') return dt.counters.adaptations;
  if (metric === 'deep26Timeline') return dt.timeline.length;
  if (metric === 'deep26Emergences') return dt.counters.emergences;
  return 0;
}
