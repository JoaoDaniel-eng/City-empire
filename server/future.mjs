// City Empire — Fase 18: tecnologias do futuro e transformação das
// civilizações (servidor autoritativo).
//
// Evolui as civilizações autônomas EXISTENTES (Fase 15), os ecossistemas
// (Fase 16) e a sociedade/trabalho (Fase 17) sem duplicar: cada
// civilização simulada pesquisa 8 ramos do futuro em patamares graduais
// (IA supervisionada, robótica, biotecnologia fictícia/abstrata,
// computação, energia futura, indústria, transporte e urbanismo),
// implanta sistemas agregados, equilibra energia e transição do trabalho
// e pode alcançar 5 novas eras além da Futurista Avançada. O estado vive
// no world_state (campo aditivo state.futureTech, migração na leitura);
// projetos do jogador vivem nas tabelas fut_* (migração v14 aditiva).
//
// Princípios inegociáveis:
//  - determinístico por regras (RNG semeado por seed+dia), sem API
//    externa; AGREGADO — nunca robô/habitante a habitante;
//  - IA das civilizações recomenda/organiza por regras; nenhuma decisão
//    estratégica do jogador é tomada pelo servidor, nada gasta gemas ou
//    dinheiro real e nenhum progresso é destruído;
//  - biotecnologia é fictícia e abstrata (índices), sem instruções reais;
//  - interação do jogador autoritativa: projetos tecnológicos conjuntos
//    com escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (padrão das Fases 11–17); ~zero jogadores
//    reais declarado.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { CIV_PERSONALITIES } from './civilizations.mjs';

export const FUT_BRANCHES = {
  ia: { name: '🤖 Inteligência artificial avançada',
    tiers: ['Assistentes administrativos', 'Planejamento urbano assistido',
      'Gestão econômica inteligente', 'Administração de colônias',
      'Cognição civilizacional supervisionada'] },
  robotica: { name: '🦾 Robótica',
    tiers: ['Robôs industriais', 'Construção e agricultura',
      'Transporte e mineração', 'Serviços públicos e manutenção',
      'Robótica planetária'] },
  biotecnologia: { name: '🧬 Biotecnologia fictícia',
    tiers: ['Agricultura regenerativa abstrata', 'Recuperação ambiental',
      'Medicina preventiva avançada', 'Alimentos e habitats vivos',
      'Materiais biológicos'] },
  computacao: { name: '💻 Computação avançada',
    tiers: ['Centros de processamento', 'Redes de dados',
      'Computação distribuída', 'Automação administrativa',
      'Malha computacional planetária'] },
  energia: { name: '⚡ Energia futura',
    tiers: ['Redes inteligentes', 'Armazenamento avançado',
      'Fusão compacta fictícia', 'Energia orbital integrada',
      'Distribuição automatizada'] },
  industria: { name: '🏭 Indústria transformada',
    tiers: ['Fábricas automatizadas', 'Cadeias circulares',
      'Manufatura de precisão', 'Indústria orbital',
      'Síntese e reciclagem total'] },
  transporte: { name: '🚄 Transporte avançado',
    tiers: ['Redes automatizadas', 'Alta velocidade continental',
      'Transporte orbital', 'Logística interplanetária',
      'Corredores interestelares fictícios'] },
  urbanismo: { name: '🌆 Cidades do futuro',
    tiers: ['Edifícios inteligentes', 'Distritos tecnológicos',
      'Infraestrutura adaptativa', 'Ambiente urbano integrado',
      'Arquitetura civilizacional viva'] },
};
export const FUT_ERAS = [
  { index: 9, id: 'cognicao_distribuida', name: 'Era da Cognição Distribuída',
    emoji: '💠', techMin: 30,
    desc: 'Assistentes e redes de dados sob comando humano.',
    identity: 'Distritos tecnológicos e serviços digitais universais.' },
  { index: 10, id: 'robotica_planetaria', name: 'Era da Robótica Planetária',
    emoji: '🦾', techMin: 45,
    desc: 'Robôs em indústria, construção, agricultura, transporte, mineração e serviços.',
    identity: 'Frotas autônomas supervisionadas e manutenção distribuída.' },
  { index: 11, id: 'regeneracao_biotecnologica',
    name: 'Era da Regeneração Biotecnológica', emoji: '🧬', techMin: 58,
    desc: 'Biotecnologia fictícia/abstrata regenera ambiente, alimentos e habitats.',
    identity: 'Cidades-jardim e habitats vivos.' },
  { index: 12, id: 'energia_estelar', name: 'Era da Energia Estelar',
    emoji: '🌟', techMin: 70,
    desc: 'Fusão fictícia, energia orbital e distribuição automatizada.',
    identity: 'Redes luminosas planetárias e portos orbitais.' },
  { index: 13, id: 'harmonia_transplanetaria',
    name: 'Era da Harmonia Transplanetária', emoji: '♾️', techMin: 82,
    desc: 'Civilização extremamente avançada em vários mundos, com controle humano.',
    identity: 'Arquitetura viva e ambiente integrado.' },
];
export const FUT_PROJECT_KINDS = {
  ia_supervisionada: { name: '🤖 IA supervisionada e governança',
    branch: 'ia', fx: { ai: 7, computing: 4 },
    desc: 'Assistentes com limites, histórico e intervenção humana.' },
  robotica_transicao: { name: '🦾 Robótica com transição justa',
    branch: 'robotica', fx: { robotics: 7, laborDisplacement: -4 },
    desc: 'Automação por setor com requalificação financiada.' },
  biotec_regenerativa: { name: '🧬 Biotecnologia regenerativa fictícia',
    branch: 'biotecnologia', fx: { biotech: 7, circularity: 3 },
    desc: 'Agricultura, ambiente e habitats em modelo abstrato.' },
  computacao_eficiente: { name: '💻 Computação eficiente',
    branch: 'computacao', fx: { computing: 7, energyFuture: 3 },
    desc: 'Processamento e redes com custo energético controlado.' },
  energia_futura: { name: '⚡ Energia futura compartilhada',
    branch: 'energia', fx: { energyFuture: 8 },
    desc: 'Fusão fictícia, armazenamento e rede inteligente.' },
  industria_circular: { name: '♻️ Indústria circular',
    branch: 'industria', fx: { industryFuture: 6, circularity: 8 },
    desc: 'Cadeias complexas com conservação de recursos.' },
  transporte_avancado: { name: '🚄 Transporte avançado',
    branch: 'transporte', fx: { transportFuture: 8 },
    desc: 'Redes automatizadas e alta velocidade por progressão.' },
  cidades_futuro: { name: '🌆 Distritos tecnológicos',
    branch: 'urbanismo', fx: { urbanFuture: 7, visualTransformation: 6 },
    desc: 'Arquitetura futurista e ambiente urbano integrado.' },
};
export const FUT_LIMITS = { series: 36, eventCooldownDays: 25 };
const FUT_INDEX_KEYS = ['techIndex', 'ai', 'robotics', 'biotech',
  'computing', 'energyFuture', 'industryFuture', 'transportFuture',
  'urbanFuture', 'automation', 'productivity', 'circularity',
  'visualTransformation', 'laborDisplacement', 'requalificationNeed',
  'forecastConfidence'];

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
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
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

function defaultCivFuture(civ) {
  const tech = clamp(num(civ.technology, 40), 0, 100);
  const base = clamp(8 + tech * 0.42, 0, 100);
  return {
    civId: civ.id,
    techIndex: base, ai: base * 0.85, robotics: base * 0.8,
    biotech: base * 0.65, computing: base * 0.9,
    energyFuture: base * 0.7, industryFuture: base * 0.85,
    transportFuture: base * 0.75, urbanFuture: base * 0.7,
    automation: base, productivity: 35 + base * 0.3,
    circularity: 22, visualTransformation: base * 0.6,
    laborDisplacement: 3, requalificationNeed: 25,
    forecastConfidence: 40,
    branches: Object.fromEntries(Object.keys(FUT_BRANCHES).map((id) => [id, 0])),
    branchProgress: Object.fromEntries(
      Object.keys(FUT_BRANCHES).map((id) => [id, 0])),
    systemsDeployed: 0, eraIndex: 8,
    energy: { supply: 30, demand: 18, shortageFactor: 1 },
    causes: [],
  };
}
function cleanCivFuture(raw, civ) {
  const base = defaultCivFuture(civ);
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base, civId: civ.id };
  for (const k of FUT_INDEX_KEYS) out[k] = clamp(num(r[k], base[k]), 0, 100);
  out.branches = {};
  out.branchProgress = {};
  for (const id of Object.keys(FUT_BRANCHES)) {
    out.branches[id] = clamp(Math.floor(num(r.branches && r.branches[id])), 0, 5);
    out.branchProgress[id] = clamp(
      num(r.branchProgress && r.branchProgress[id]), 0, 10000);
  }
  out.systemsDeployed = clamp(Math.floor(num(r.systemsDeployed)), 0, 10000);
  out.eraIndex = clamp(Math.floor(num(r.eraIndex, 8)), 8, 13);
  const en = r.energy && typeof r.energy === 'object' ? r.energy : {};
  out.energy = { supply: clamp(num(en.supply, 30), 0, 1e9),
    demand: clamp(num(en.demand, 18), 0, 1e9),
    shortageFactor: clamp(num(en.shortageFactor, 1), 0.35, 1) };
  out.causes = (Array.isArray(r.causes) ? r.causes : [])
    .filter((c) => typeof c === 'string').slice(0, 4);
  return out;
}

export function ensureFutureState(state) {
  if (!state || typeof state !== 'object') return state;
  const fresh = !state.futureTech || typeof state.futureTech !== 'object';
  if (fresh) state.futureTech = {};
  const fut = state.futureTech;
  fut.civs = fut.civs && typeof fut.civs === 'object' ? fut.civs : {};
  for (const civ of state.civilizations || []) {
    fut.civs[civ.id] = cleanCivFuture(fut.civs[civ.id], civ);
  }
  fut.series = (Array.isArray(fut.series) ? fut.series : [])
    .filter((s) => s && Number.isFinite(Number(s.techIndex)))
    .slice(-FUT_LIMITS.series).map((s) => ({
      day: Math.max(0, Math.floor(num(s.day))),
      techIndex: clamp(num(s.techIndex), 0, 100),
      ai: clamp(num(s.ai), 0, 100),
      robotics: clamp(num(s.robotics), 0, 100),
      energyFuture: clamp(num(s.energyFuture), 0, 100),
      laborDisplacement: clamp(num(s.laborDisplacement), 0, 100),
    }));
  fut.lastEventDay = Math.floor(num(fut.lastEventDay, -10000));
  fut.counters = { events: 0, researchCompleted: 0, erasAdvanced: 0,
    ...(fut.counters && typeof fut.counters === 'object'
      ? fut.counters : {}) };
  return state;
}

export function futureGlobalIndices(state) {
  ensureFutureState(state);
  const civs = Object.values(state.futureTech.civs);
  const pick = (k) => round2(avg(civs, (c) => c[k]));
  return Object.fromEntries(FUT_INDEX_KEYS.map((k) => [k, pick(k)]));
}

const BRANCH_WEIGHTS = {
  ia: (w) => (w.technology || 1) * 0.7 + (w.science || 1) * 0.5,
  robotica: (w) => (w.industry || 1) * 0.8 + (w.technology || 1) * 0.4,
  biotecnologia: (w) => (w.environment || 1) * 0.7 + (w.science || 1) * 0.5,
  computacao: (w) => (w.technology || 1) * 0.8 + (w.science || 1) * 0.4,
  energia: (w) => (w.industry || 1) * 0.5 + (w.environment || 1) * 0.5,
  industria: (w) => (w.industry || 1) * 0.9 + (w.trade || 1) * 0.3,
  transporte: (w) => (w.trade || 1) * 0.7 + (w.expansion || 1) * 0.5,
  urbanismo: (w) => (w.social || 1) * 0.5 + (w.culture || 1) * 0.5,
};

export function tickFuture(state, history) {
  ensureFutureState(state);
  const fut = state.futureTech;
  const day = state.day;
  for (const civ of state.civilizations) {
    const rec = fut.civs[civ.id];
    const personality = CIV_PERSONALITIES[civ.personality]
      || CIV_PERSONALITIES.equilibrada;
    const weights = personality.weights || {};
    const society = civ.society || {};
    const human = state.humanDev && state.humanDev.civs
      ? state.humanDev.civs[civ.id] : null;
    const ecoRegion = state.ecosystems && state.ecosystems.regions
      ? state.ecosystems.regions[civ.id] : null;
    const envHealth = ecoRegion ? num(ecoRegion.health, 60) : 60;
    const colonies = Array.isArray(civ.colonies) ? civ.colonies.length : 0;
    // Pesquisa gradual por ramo: progresso diário por tecnologia,
    // educação, economia e personalidade; patamar sobe com limiar
    // crescente — nunca de uma vez, nunca regride.
    for (const branchId of Object.keys(FUT_BRANCHES)) {
      const level = rec.branches[branchId];
      if (level >= 5) continue;
      const gain = (0.10 + num(civ.technology, 40) / 900
        + num(society.education, 50) / 1600
        + num(civ.economy, 50) / 2400)
        * BRANCH_WEIGHTS[branchId](weights);
      rec.branchProgress[branchId] = round2(
        rec.branchProgress[branchId] + gain);
      const threshold = 55 * (1 + level * 0.85);
      if (rec.branchProgress[branchId] >= threshold) {
        rec.branchProgress[branchId] = 0;
        rec.branches[branchId] = level + 1;
        rec.systemsDeployed += 2 + level;
        fut.counters.researchCompleted += 1;
        history.push({ day, category: 'tecnologia', region: civ.region,
          civId: civ.id,
          title: `${FUT_BRANCHES[branchId].name}: ${FUT_BRANCHES[branchId].tiers[level]} em ${civ.capital}`,
          body: `Patamar ${level + 1}/5 alcançado por pesquisa gradual (civilização simulada). Sistemas implantados com custo energético e impacto no trabalho declarados.` });
      }
    }
    const b = rec.branches;
    const branchScore = (id) => b[id] * 16
      + num(civ.technology, 40) * 0.22;
    const requal = human ? num(human.requalification, 35) : 35;
    const supply = 24 + b.energia * 22 + num(civ.infrastructure, 50) * 0.25
      + colonies * 8;
    const demand = 14 + b.computacao * 7 + b.robotica * 6
      + b.industria * 5 + colonies * 7
      + num(civ.population, 10000) / 9000;
    rec.energy = { supply: round2(supply), demand: round2(demand),
      shortageFactor: round2(clamp(supply / Math.max(1, demand), 0.35, 1)) };
    const targets = {
      ai: branchScore('ia') + (weights.technology || 1) * 5,
      robotics: branchScore('robotica') + (weights.industry || 1) * 4,
      biotech: branchScore('biotecnologia') + (envHealth - 55) * 0.18,
      computing: branchScore('computacao'),
      energyFuture: branchScore('energia') + supply / 9,
      industryFuture: branchScore('industria'),
      transportFuture: branchScore('transporte') + colonies * 5,
      urbanFuture: branchScore('urbanismo') + num(civ.culture, 50) * 0.14,
    };
    for (const k of Object.keys(targets)) {
      targets[k] = clamp(8 + targets[k] * 0.82, 0, 100);
    }
    targets.automation = clamp(targets.robotics * 0.45
      + targets.ai * 0.3 + targets.computing * 0.25, 0, 100);
    targets.productivity = clamp(32 + targets.automation * 0.42
      - (1 - rec.energy.shortageFactor) * 20, 0, 100);
    targets.circularity = clamp(20 + b.industria * 9
      + b.biotecnologia * 5, 0, 100);
    targets.visualTransformation = clamp(10 + b.urbanismo * 13
      + Math.max(0, rec.eraIndex - 8) * 7, 0, 100);
    targets.laborDisplacement = clamp(
      Math.max(0, targets.automation - 34) * 0.34 - requal * 0.13, 0, 60);
    targets.requalificationNeed = clamp(
      targets.laborDisplacement * 1.5 + Math.max(0, 55 - requal) * 0.4,
      0, 100);
    targets.forecastConfidence = clamp(36 + targets.ai * 0.34
      + targets.computing * 0.24, 0, 96);
    targets.techIndex = clamp(
      (targets.ai + targets.robotics + targets.biotech
        + targets.computing + targets.energyFuture
        + targets.industryFuture + targets.transportFuture
        + targets.urbanFuture) / 8
      + Object.values(b).reduce((a, v) => a + v, 0) * 0.5, 0, 100);
    for (const k of FUT_INDEX_KEYS) {
      rec[k] = round2(approach(rec[k], targets[k], 0.02));
    }
    const eraTarget = [...FUT_ERAS].reverse()
      .find((e) => rec.techIndex >= e.techMin);
    const newEra = eraTarget ? eraTarget.index : 8;
    if (newEra > rec.eraIndex) {
      rec.eraIndex = newEra;
      fut.counters.erasAdvanced += 1;
      history.push({ day, category: 'tecnologia', region: civ.region,
        civId: civ.id,
        title: `${eraTarget.emoji} ${civ.name} entrou na ${eraTarget.name}`,
        body: `${eraTarget.desc} Identidade: ${eraTarget.identity} (civilização simulada; eras anteriores preservadas).` });
    }
    const causes = [];
    if (rec.energy.shortageFactor < 0.92) {
      causes.push('energia futura apertada limita computação/robótica');
    }
    if (rec.laborDisplacement > 12) {
      causes.push(`deslocamento tecnológico ${Math.round(rec.laborDisplacement)}%: requalificação necessária`);
    }
    if (rec.techIndex >= 45) {
      causes.push('base tecnológica ampla: ramos se reforçam');
    }
    if (rec.biotech > 55) {
      causes.push('biotecnologia fictícia apoia ambiente e saúde agregados');
    }
    if (!causes.length) causes.push('progressão tecnológica gradual estável');
    rec.causes = causes.slice(0, 4);
    civ.technology = clamp(num(civ.technology, 40)
      + clamp((rec.techIndex - num(civ.technology, 40)) / 1800,
        -0.015, 0.015), 0, 100);
  }
  if (day - fut.lastEventDay >= FUT_LIMITS.eventCooldownDays) {
    const rng = rngFor(state.seed, day, 'future-event');
    const candidates = [];
    for (const civ of state.civilizations) {
      const rec = fut.civs[civ.id];
      if (rec.ai > 55) {
        candidates.push({ weight: 1, civ,
          title: `Assistentes de IA supervisionados expandem em ${civ.capital}`,
          body: 'Recomendações com motivos e histórico; decisões estratégicas continuam humanas (civilização simulada).' });
      }
      if (rec.laborDisplacement > 14) {
        candidates.push({ weight: 3, civ,
          title: `Robótica cobra transição justa em ${civ.capital}`,
          body: `Deslocamento em ${Math.round(rec.laborDisplacement)}%: requalificação converte atividades substituídas em profissões novas.` });
      }
      if (rec.energyFuture > 60) {
        candidates.push({ weight: 1, civ,
          title: `Energia futura sustenta distritos de ${civ.capital}`,
          body: 'Fusão fictícia, armazenamento e rede inteligente reduzem perdas e falta proporcional.' });
      }
      if (rec.visualTransformation > 55) {
        candidates.push({ weight: 1, civ,
          title: `Distritos tecnológicos transformam ${civ.capital}`,
          body: 'Edifícios inteligentes, transporte automatizado e ambiente integrado mudam a paisagem gradualmente.' });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => (b.weight + rng()) - (a.weight + rng()));
      const chosen = candidates[0];
      fut.lastEventDay = day;
      fut.counters.events += 1;
      history.push({ day, category: 'tecnologia',
        region: chosen.civ.region, civId: chosen.civ.id,
        title: chosen.title, body: chosen.body });
    }
  }
  if (day % 30 === 0) {
    const sample = futureGlobalIndices(state);
    fut.series.push({ day, techIndex: sample.techIndex, ai: sample.ai,
      robotics: sample.robotics, energyFuture: sample.energyFuture,
      laborDisplacement: sample.laborDisplacement });
    if (fut.series.length > FUT_LIMITS.series) {
      fut.series = fut.series.slice(-FUT_LIMITS.series);
    }
  }
}

export function futureView(state) {
  ensureFutureState(state);
  const fut = state.futureTech;
  const indices = futureGlobalIndices(state);
  const civilizations = state.civilizations.map((civ) => {
    const rec = fut.civs[civ.id];
    const era = FUT_ERAS.find((e) => e.index === rec.eraIndex);
    return { civId: civ.id, civName: civ.name, simulated: true,
      personality: civ.personality, capital: civ.capital,
      region: civ.region,
      eraIndex: rec.eraIndex,
      eraName: era ? era.name : 'Era Futurista Avançada',
      indices: Object.fromEntries(FUT_INDEX_KEYS.map((k) => [k, round2(rec[k])])),
      branches: Object.entries(FUT_BRANCHES).map(([id, def]) => ({
        id, name: def.name, level: rec.branches[id],
        tier: rec.branches[id] > 0 ? def.tiers[rec.branches[id] - 1] : null,
        nextTier: def.tiers[rec.branches[id]] || null })),
      systemsDeployed: rec.systemsDeployed,
      energy: rec.energy, causes: rec.causes };
  });
  const causes = [];
  if (indices.laborDisplacement > 12) {
    causes.push('Automação desloca atividades: requalificação é a alavanca de transição justa.');
  }
  if (indices.techIndex >= 45) {
    causes.push('Base tecnológica ampla entre as civilizações simuladas.');
  }
  if (!causes.length) {
    causes.push('Progressão tecnológica gradual e estável entre as civilizações simuladas.');
  }
  return { indices, civilizations, series: fut.series,
    counters: fut.counters, causes, eras: FUT_ERAS,
    branches: FUT_BRANCHES, projectKinds: FUT_PROJECT_KINDS,
    techFormula: 'Índice tecnológico = média de IA, robótica, '
      + 'biotecnologia fictícia, computação, energia, indústria, '
      + 'transporte e urbanismo + patamares pesquisados (com teto).' };
}

const HONESTY_NOTE = 'Tecnologias do futuro por regras determinísticas '
  + 'no servidor: as 6 civilizações são SIMULADAS, a IA recomenda e '
  + 'organiza sem retirar controle estratégico de ninguém, '
  + 'biotecnologia é fictícia e abstrata e nada gasta gemas ou '
  + 'dinheiro real. Hoje há ~zero jogadores reais; projetos '
  + 'tecnológicos conjuntos são validados com escrow da cidade '
  + 'sincronizada e idempotência; nada destrói cidade nem rouba progresso.';

function futError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createFutureService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 5,
    projectGoalMax: 10000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM fut_settings');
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
      VALUES (?, ?, 'future-technologies', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'future-technologies', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw futError(409,
        'Sincronize sua cidade antes de investir em tecnologias do futuro.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM fut_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO fut_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM fut_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO fut_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `fut:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw futError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `fut:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw futError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw futError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function mutateCiv(civId, fn) {
    let outcome;
    await world.mutate(Date.now(), async ({ state }) => {
      ensureFutureState(state);
      const civ = state.civilizations.find((c) => c.id === civId);
      if (!civ) throw futError(404, 'Civilização não encontrada.', 'civ_not_found');
      outcome = fn(state.futureTech.civs[civId], civ, state);
      return { result: outcome, changed: !!(outcome && outcome.changed),
        history: (outcome && outcome.history) || [] };
    });
    return outcome;
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM fut_contributions WHERE project_id = ?',
      [project.id]);
    const funded = contributions.reduce((s, c) => s + (Number(c.coins) || 0), 0);
    return { id: project.id, civId: project.civ_id, kind: project.kind,
      kindLabel: FUT_PROJECT_KINDS[project.kind].name, title: project.title,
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
      'SELECT * FROM fut_contributions WHERE project_id = ?', [project.id]);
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
        `Devolução de escrow do projeto tecnológico ${project.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Projeto tecnológico "${project.title}" ${status === 'expired' ? 'venceu sem meta' : 'foi cancelado'}; sua contribuição voltou.`);
    }
    await db.run('UPDATE fut_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto', `Projeto tecnológico ${status}: ${project.title}`,
      'Escrow devolvido.', project.owner_id);
  }
  async function completeProject(project) {
    const view = await projectView(project, null);
    const prestige = Math.max(5, Math.round(16 + Math.sqrt(view.fundedCoins) / 5));
    await ensureProfile(project.owner_id);
    await db.run(`UPDATE fut_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [prestige, Date.now(), project.owner_id]);
    const def = FUT_PROJECT_KINDS[project.kind];
    await mutateCiv(project.civ_id, (rec, civ, state) => {
      for (const [k, v] of Object.entries(def.fx)) {
        if (FUT_INDEX_KEYS.includes(k)) {
          rec[k] = clamp(rec[k] + v * (100 - rec[k]) / 100, 0, 100);
        }
      }
      rec.branchProgress[def.branch] = clamp(
        rec.branchProgress[def.branch] + 18, 0, 10000);
      rec.systemsDeployed += 2;
      rec.techIndex = clamp((rec.ai + rec.robotics + rec.biotech
        + rec.computing + rec.energyFuture + rec.industryFuture
        + rec.transportFuture + rec.urbanFuture) / 8
        + Object.values(rec.branches).reduce((a, x) => a + x, 0) * 0.5,
      0, 100);
      return { changed: true, history: [{ day: state.day,
        category: 'tecnologia', region: civ.region, civId: civ.id,
        title: `Projeto tecnológico concluído em ${civ.capital}: ${project.title}`,
        body: `${def.desc} Financiado por jogador real com escrow validado.` }] };
    });
    await db.run(`UPDATE fut_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [Date.now(), project.id]);
    await history('projeto', `Projeto tecnológico concluído: ${project.title}`,
      `Prestígio tecnológico +${prestige}.`, project.owner_id);
    await notify(db, project.owner_id, 'reward', 'Projeto tecnológico concluído',
      `"${project.title}" atingiu a meta. Prestígio tecnológico +${prestige}.`);
    return prestige;
  }
  async function expireDue() {
    const expired = await db.all(
      `SELECT * FROM fut_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of expired) await refundProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM fut_projects WHERE owner_id = ?
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM fut_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, futureTechnologies: view.futureTechnologies,
      projects: await Promise.all(projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/future-technologies'
        || path === '/api/future-technologies/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        futureTechnologies: view.futureTechnologies });
    }
    const civMatch = path.match(
      /^\/api\/future-technologies\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.futureTechnologies.civilizations
        .find((c) => c.civId === civMatch[1]);
      if (!civ) throw futError(404, 'Civilização não encontrada.', 'civ_not_found');
      const chronology = await db.all(`SELECT id, world_day AS day, category,
        title, body FROM world_history WHERE civ_id = ?
        AND category = 'tecnologia' ORDER BY id DESC LIMIT 40`, [civ.civId]);
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        chronology: chronology.map((r) => ({ ...r,
          year: Math.floor(r.day / 360) + 1 })) });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/future-technologies/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/future-technologies/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['fut_projects', 'fut_contributions', 'fut_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          indices: view.futureTechnologies.indices,
          civilizations: view.futureTechnologies.civilizations.map((c) => ({
            civId: c.civId, capital: c.capital, eraName: c.eraName,
            techIndex: c.indices.techIndex, simulated: true })),
          counts, settings: cfg });
      }
      throw futError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/future-technologies/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/future-technologies/projects') {
      const civId = cleanText(body.civId, 60);
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80);
      const goalCoins = clamp(int(body.goalCoins), 1000, cfg.projectGoalMax);
      if (!FUT_PROJECT_KINDS[kind]) throw futError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      if (title.length < 3) throw futError(400, 'Dê um título ao projeto tecnológico.', 'bad_title');
      ensureCleanText(title);
      const fingerprint = JSON.stringify({ civId, kind, title, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      await requireSave(user.id);
      const view = await worldView();
      if (!view.futureTechnologies.civilizations.some((c) => c.civId === civId)) {
        throw futError(404, 'Civilização não encontrada.', 'civ_not_found');
      }
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM fut_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw futError(409, 'Limite de projetos tecnológicos abertos atingido.', 'limit');
      }
      const inserted = await db.run(`INSERT INTO fut_projects
        (owner_id, civ_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, civId, kind, title, goalCoins,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      const project = await db.get('SELECT * FROM fut_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto', `Projeto tecnológico aberto: ${title}`,
        FUT_PROJECT_KINDS[kind].desc, user.id);
      await audit(db, user.id, 'future.project.create', `${civId} ${title}`);
      const payload = { ok: true, project: await projectView(project, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/future-technologies\/projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM fut_projects WHERE id = ?', [projectId]);
      if (!project) throw futError(404, 'Projeto tecnológico não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectGoalMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (project.status !== 'open') {
        throw futError(409, 'Projeto tecnológico já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw futError(403, 'Só o dono cancela o projeto tecnológico.', 'forbidden');
        }
        await refundProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM fut_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectGoalMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw futError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto tecnológico ${projectId} (escrow)`) === null) {
        throw futError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO fut_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      let view = await projectView(project, user.id);
      let prestige = null;
      if (view.fundedCoins >= view.goalCoins) {
        prestige = await completeProject(project);
        view = await projectView(await db.get(
          'SELECT * FROM fut_projects WHERE id = ?', [projectId]), user.id);
      }
      await audit(db, user.id, 'future.project.contribute',
        `${projectId} 🪙${coins}`);
      const payload = { ok: true, project: view, prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/future-technologies/ranking') {
      await ensureProfile(user.id);
      await db.run(`UPDATE fut_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [body.optIn ? 1 : 0, Date.now(), user.id]);
      return ok({ rankingOptIn: !!body.optIn });
    }
    throw futError(404, 'Rota de tecnologias do futuro não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isFut = path.startsWith('/api/future-technologies');
    const isAdmin = path.startsWith('/api/admin/future-technologies/');
    if (!isFut && !isAdmin) return null;
    try {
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
        `SELECT * FROM fut_projects WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const project of open) await refundProject(project, 'cancelled');
      await db.run('DELETE FROM fut_profiles WHERE user_id = ?', [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
