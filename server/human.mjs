// City Empire — Fase 17: sociedade avançada, cultura e desenvolvimento
// humano (servidor autoritativo).
//
// Evolui a sociedade das civilizações autônomas EXISTENTES (Fase 15:
// civ.society/culture/personality) e os ecossistemas regionais (Fase 16)
// sem duplicar: cada civilização simulada ganha identidade cultural
// própria (língua/tradição/arquitetura já existentes + festival,
// monumento, gastronomia, artes, música, costumes e patrimônio),
// crenças/filosofias fictícias opcionais, educação/saúde/trabalho com
// automação e requalificação, turismo por tipo e participação popular
// agregada. O estado vive no world_state (campo aditivo
// state.humanDev, migração na leitura); projetos do jogador vivem nas
// tabelas hum_* (migração v13 apenas aditiva).
//
// Princípios inegociáveis:
//  - determinístico por regras (RNG semeado por seed+dia), sem API
//    externa; AGREGADO (classes/profissões/índices) — nunca habitante a
//    habitante;
//  - crenças/filosofias FICTÍCIAS, diversas e respeitosas, sem
//    caricatura de religiões reais: nenhuma obrigatória, nenhuma
//    privilegiada, não adotar não penaliza; sociedade laica/plural é o
//    padrão e todas as posturas têm o mesmo efeito mecânico (nenhum);
//  - participação popular afeta confiança/aprovação de forma explicada
//    e limitada, nunca punição arbitrária;
//  - interação do jogador autoritativa: projetos sociais/culturais com
//    escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (mesmo padrão das Fases 11–16); nada destrói
//    cidade nem rouba progresso; ~zero jogadores reais declarado.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { CIV_PERSONALITIES } from './civilizations.mjs';

export const HUM_BELIEFS = [
  { id: 'rio', name: '🌊 Tradição do Rio', festival: 'Festa das Águas Claras',
    institution: 'Casa do Rio',
    desc: 'Tradição fictícia ribeirinha: cuidado com as águas e acolhimento.' },
  { id: 'semente', name: '🌱 Filosofia da Semente', festival: 'Festival da Primeira Colheita',
    institution: 'Casa da Semente',
    desc: 'Filosofia fictícia do tempo longo: plantar pensando em quem vem depois.' },
  { id: 'farol', name: '🗼 Caminho do Farol', festival: 'Noite dos Faróis',
    institution: 'Casa do Farol',
    desc: 'Tradição fictícia de portos e estradas: luz partilhada para viajantes.' },
  { id: 'tecelagem', name: '🧶 Tradição da Tecelagem', festival: 'Feira dos Fios Coloridos',
    institution: 'Casa da Tecelagem',
    desc: 'Tradição fictícia de artesãos: cada pessoa é um fio do tecido comum.' },
  { id: 'estrela', name: '✨ Filosofia da Estrela Guia', festival: 'Festival do Céu Aberto',
    institution: 'Casa da Estrela',
    desc: 'Filosofia fictícia da curiosidade e do conhecimento sem medo.' },
  { id: 'praca', name: '🏛️ Ética da Praça Aberta', festival: 'Assembleia da Praça',
    institution: 'Casa da Praça',
    desc: 'Ética cívica fictícia: diálogo público e escuta respeitosa.' },
];
export const HUM_STANCES = [
  { id: 'plural', name: '🕊️ Sociedade laica e plural (padrão)',
    desc: 'Nenhuma tradição oficial ou privilegiada; não adotar nenhuma não penaliza.' },
  ...HUM_BELIEFS.map((b) => ({ id: b.id, name: b.name, desc: b.desc })),
];
export const HUM_CIV_CULTURES = {
  vila_ferro: { festival: 'Festa das Forjas', monument: 'Torre da Primeira Forja',
    gastronomy: 'ensopado de raízes com pão de centeio', arts: 'escultura em ferro e gravura',
    music: 'coros de trabalho e percussão de bigornas', customs: 'mutirões de bairro e feiras de ferramentas',
    heritage: 'minas antigas preservadas como museu', belief: 'tecelagem', color: '#e8590c', symbol: '⛏️' },
  porto_claro: { festival: 'Regata das Marés', monument: 'Farol Maior da Baía',
    gastronomy: 'peixes grelhados e caldos do porto', arts: 'pintura de marinhas e nós decorativos',
    music: 'cantigas de marinheiro e violões de cais', customs: 'feiras ao entardecer e assembleias de pescadores',
    heritage: 'cais histórico e faróis antigos', belief: 'farol', color: '#1971c2', symbol: '⚓' },
  vale_verde: { festival: 'Festival das Nascentes', monument: 'Jequitibá Milenar do Vale',
    gastronomy: 'frutas do vale e queijos de ervas', arts: 'tapeçaria botânica e cerâmica',
    music: 'flautas de bambu e coros da floresta', customs: 'plantio coletivo e guarda das nascentes',
    heritage: 'floresta antiga e trilhas de peregrinação laica', belief: 'semente', color: '#2b8a3e', symbol: '🌿' },
  nova_tecnica: { festival: 'Semana Aberta da Ciência', monument: 'Biblioteca Infinita',
    gastronomy: 'cozinha de laboratório e cafés de campus', arts: 'arte generativa e design industrial',
    music: 'música eletrônica e orquestras de robôs afinados', customs: 'publicar descobertas e debater em praça',
    heritage: 'primeiro campus e arquivo de invenções', belief: 'estrela', color: '#7048e8', symbol: '🔬' },
  alto_serra: { festival: 'Festival de Inverno da Serra', monument: 'Portal de Pedra dos Clãs',
    gastronomy: 'sopas serranas e conservas de montanha', arts: 'talha em madeira e tecelagem de lã',
    music: 'sanfonas, rabecas e cantos de trilha', customs: 'hospitalidade de refúgio e festas de clã abertas',
    heritage: 'vilas de pedra e caminhos antigos', belief: 'rio', color: '#a61e4d', symbol: '🏔️' },
  ilhas_livres: { festival: 'Festa das Pontes', monument: 'Arco das Ilhas',
    gastronomy: 'frutos do mar e doces de coco insular', arts: 'pintura colorida de barcos e cestaria',
    music: 'tambores de praia e coros de remadores', customs: 'assembleias de praia e mutirões de ponte',
    heritage: 'pontes antigas e faróis do arquipélago', belief: 'praca', color: '#0ca678', symbol: '🏝️' },
};
const GENERATED_CULTURE = { festival: 'Festival da Cidade', monument: 'Praça Central',
  gastronomy: 'sabores locais representativos', arts: 'artesanato regional',
  music: 'música comunitária', customs: 'encontros de bairro',
  heritage: 'centro histórico', belief: 'praca', color: '#868e96', symbol: '🏙️' };
export const HUM_PROFESSIONS = [
  { id: 'agricultura', name: '🌾 Agricultura e alimentos', skill: 'basica', automation: 0.55, wageMult: 0.8, base: 9 },
  { id: 'industria', name: '🏭 Indústria e manufatura', skill: 'tecnica', automation: 0.8, wageMult: 1.05, base: 13 },
  { id: 'comercio', name: '🛒 Comércio e vendas', skill: 'basica', automation: 0.45, wageMult: 0.95, base: 15 },
  { id: 'logistica', name: '🚚 Transporte e logística', skill: 'tecnica', automation: 0.65, wageMult: 1.0, base: 9 },
  { id: 'saude', name: '🩺 Saúde e cuidado', skill: 'superior', automation: 0.15, wageMult: 1.35, base: 9 },
  { id: 'educacao', name: '🎓 Educação e formação', skill: 'superior', automation: 0.12, wageMult: 1.2, base: 9 },
  { id: 'tecnologia', name: '💻 Tecnologia e dados', skill: 'especializada', automation: 0.05, wageMult: 1.7, base: 6 },
  { id: 'cultura_criativa', name: '🎨 Cultura e economia criativa', skill: 'tecnica', automation: 0.1, wageMult: 1.1, base: 7 },
  { id: 'servicos_publicos', name: '🏛️ Serviços públicos e segurança', skill: 'tecnica', automation: 0.2, wageMult: 1.05, base: 10 },
  { id: 'turismo', name: '🧳 Turismo e hospitalidade', skill: 'basica', automation: 0.25, wageMult: 0.9, base: 7 },
  { id: 'pesquisa_espacial', name: '🚀 Pesquisa e espaço', skill: 'especializada', automation: 0.04, wageMult: 1.9, base: 3 },
  { id: 'construcao', name: '🏗️ Construção e obras', skill: 'tecnica', automation: 0.35, wageMult: 1.0, base: 10 },
];
export const HUM_PROJECT_KINDS = {
  educacao_tecnica: { name: '🎓 Educação técnica e bolsas', fx: { education: 7, mobility: 5 },
    desc: 'Formação profissional e mobilidade social sobem ao concluir.' },
  intercambio_academico: { name: '🌐 Intercâmbio acadêmico', fx: { education: 5, culture: 4, trust: 2 },
    desc: 'Estudantes circulam; conhecimento e diálogo cultural crescem.' },
  saude_preventiva: { name: '🩺 Saúde preventiva comunitária', fx: { health: 7, wellbeing: 4 },
    desc: 'Prevenção e atendimento nos bairros: expectativa de vida sobe.' },
  requalificacao_automacao: { name: '🦾 Requalificação para a automação',
    fx: { requalification: 12, laborQuality: 6, techUnemployment: -4 },
    desc: 'Transição justa: atividades substituídas viram profissões novas.' },
  festival_cultural: { name: '🎪 Festival cultural conjunto', fx: { culture: 7, tourism: 5, cohesion: 3 },
    desc: 'Música, artes e gastronomia representativa celebradas juntas.' },
  patrimonio_turismo: { name: '🧳 Patrimônio e rotas turísticas', fx: { tourism: 8, culture: 3 },
    desc: 'Monumentos e rotas recebem visitantes com hospedagem local.' },
  participacao_popular: { name: '🗳️ Consultas e ouvidoria popular', fx: { participation: 9, trust: 5 },
    desc: 'Pesquisas de opinião e respostas públicas às demandas.' },
  bem_estar_comunitario: { name: '💚 Bem-estar comunitário', fx: { wellbeing: 7, cohesion: 4, health: 3 },
    desc: 'Centros de convivência e apoio acessível em todos os bairros.' },
};
export const HUM_LIMITS = { series: 36, eventCooldownDays: 25 };
const HUM_INDEX_KEYS = ['education', 'health', 'wellbeing', 'culture',
  'tourism', 'trust', 'approval', 'participation', 'mobility',
  'inequality', 'cohesion', 'laborQuality', 'techUnemployment',
  'requalification', 'development'];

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
const cultureOf = (civId) => HUM_CIV_CULTURES[civId] || GENERATED_CULTURE;

function defaultCivHuman(civ) {
  const society = civ.society || {};
  const culture = cultureOf(civ.id);
  return {
    civId: civ.id,
    education: clamp(num(society.education, 52), 0, 100),
    health: clamp(num(society.health, 55), 0, 100),
    wellbeing: 55, culture: clamp(num(civ.culture, 50), 0, 100),
    tourism: 40, tourismTypes: { cultural: 40, historico: 35,
      natural: 45, espacial: 0 },
    trust: clamp(num(civ.approval, 55), 0, 100),
    approval: clamp(num(civ.approval, 55), 0, 100),
    participation: 45, mobility: 48,
    inequality: clamp(num(society.inequality, 48), 0, 100),
    cohesion: 55, laborQuality: 55, techUnemployment: 4,
    requalification: 35, development: 52, lifeExpectancy: 72,
    automation: 25,
    classes: { baixa: 52, media: 36, alta: 12 },
    professions: Object.fromEntries(HUM_PROFESSIONS.map((p) => [p.id,
      { share: 0, demand: 50, wage: 100, displaced: 0 }])),
    belief: { stance: 'plural', recognized: culture.belief,
      shares: { ...Object.fromEntries(HUM_BELIEFS.map((b) => [b.id,
        b.id === culture.belief ? 20 : 9.2])), sem_tradicao: 34 } },
    causes: [],
  };
}
function cleanCivHuman(raw, civ) {
  const base = defaultCivHuman(civ);
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { ...base, civId: civ.id };
  for (const k of HUM_INDEX_KEYS) out[k] = clamp(num(r[k], base[k]), 0, 100);
  out.wellbeing = clamp(num(r.wellbeing, base.wellbeing), 0, 100);
  out.lifeExpectancy = clamp(num(r.lifeExpectancy, 72), 45, 95);
  out.automation = clamp(num(r.automation, 25), 0, 100);
  out.tourismTypes = {};
  for (const t of ['cultural', 'historico', 'natural', 'espacial']) {
    out.tourismTypes[t] = clamp(num(r.tourismTypes && r.tourismTypes[t],
      base.tourismTypes[t]), 0, 100);
  }
  out.classes = {};
  for (const k of ['baixa', 'media', 'alta']) {
    out.classes[k] = clamp(num(r.classes && r.classes[k], base.classes[k]), 0, 100);
  }
  const classSum = out.classes.baixa + out.classes.media + out.classes.alta;
  if (classSum <= 0) out.classes = { ...base.classes };
  else for (const k of Object.keys(out.classes)) {
    out.classes[k] = round2(out.classes[k] / classSum * 100);
  }
  out.professions = {};
  for (const p of HUM_PROFESSIONS) {
    const rawP = r.professions && r.professions[p.id]
      && typeof r.professions[p.id] === 'object' ? r.professions[p.id] : {};
    out.professions[p.id] = {
      share: clamp(num(rawP.share), 0, 100),
      demand: clamp(num(rawP.demand, 50), 0, 100),
      wage: clamp(num(rawP.wage, 100), 40, 320),
      displaced: clamp(num(rawP.displaced), 0, 100),
    };
  }
  const belief = r.belief && typeof r.belief === 'object' ? r.belief : {};
  out.belief = {
    stance: HUM_STANCES.some((s) => s.id === belief.stance)
      ? belief.stance : 'plural',
    recognized: HUM_BELIEFS.some((b) => b.id === belief.recognized)
      ? belief.recognized : base.belief.recognized,
    shares: {},
  };
  for (const b of HUM_BELIEFS) {
    out.belief.shares[b.id] = clamp(num(belief.shares && belief.shares[b.id],
      base.belief.shares[b.id]), 0, 100);
  }
  out.belief.shares.sem_tradicao = clamp(
    num(belief.shares && belief.shares.sem_tradicao, 34), 0, 100);
  const beliefSum = Object.values(out.belief.shares).reduce((a, v) => a + v, 0);
  if (beliefSum <= 0) out.belief.shares = { ...base.belief.shares };
  else for (const k of Object.keys(out.belief.shares)) {
    out.belief.shares[k] = round2(out.belief.shares[k] / beliefSum * 100);
  }
  out.causes = (Array.isArray(r.causes) ? r.causes : [])
    .filter((c) => typeof c === 'string').slice(0, 4);
  return out;
}

// Migração aditiva do world_state (chamada na criação/leitura/tick).
export function ensureHumanState(state) {
  if (!state || typeof state !== 'object') return state;
  const fresh = !state.humanDev || typeof state.humanDev !== 'object';
  if (fresh) state.humanDev = {};
  const hum = state.humanDev;
  hum.civs = hum.civs && typeof hum.civs === 'object' ? hum.civs : {};
  for (const civ of state.civilizations || []) {
    hum.civs[civ.id] = cleanCivHuman(hum.civs[civ.id], civ);
  }
  hum.series = (Array.isArray(hum.series) ? hum.series : [])
    .filter((s) => s && Number.isFinite(Number(s.development)))
    .slice(-HUM_LIMITS.series).map((s) => ({
      day: Math.max(0, Math.floor(num(s.day))),
      development: clamp(num(s.development), 0, 100),
      education: clamp(num(s.education), 0, 100),
      health: clamp(num(s.health), 0, 100),
      culture: clamp(num(s.culture), 0, 100),
      tourism: clamp(num(s.tourism), 0, 100),
      trust: clamp(num(s.trust), 0, 100),
    }));
  hum.lastEventDay = Math.floor(num(hum.lastEventDay, -10000));
  hum.counters = { events: 0, festivals: 0, consultations: 0,
    ...(hum.counters && typeof hum.counters === 'object' ? hum.counters : {}) };
  return state;
}
export function humanGlobalIndices(state) {
  ensureHumanState(state);
  const civs = Object.values(state.humanDev.civs);
  const pick = (k) => round2(avg(civs, (c) => c[k]));
  return { development: pick('development'), education: pick('education'),
    health: pick('health'), wellbeing: pick('wellbeing'),
    culture: pick('culture'), tourism: pick('tourism'),
    trust: pick('trust'), approval: pick('approval'),
    participation: pick('participation'), mobility: pick('mobility'),
    inequality: pick('inequality'), cohesion: pick('cohesion'),
    laborQuality: pick('laborQuality'),
    techUnemployment: pick('techUnemployment'),
    requalification: pick('requalification'),
    lifeExpectancy: round2(avg(civs, (c) => c.lifeExpectancy)) };
}

// Tick diário (chamado no fim do tick do mundo vivo, após ecossistemas).
export function tickHuman(state, history) {
  ensureHumanState(state);
  const hum = state.humanDev;
  const day = state.day;
  for (const civ of state.civilizations) {
    const rec = hum.civs[civ.id];
    const personality = CIV_PERSONALITIES[civ.personality]
      || CIV_PERSONALITIES.equilibrada;
    const weights = personality.weights || {};
    const society = civ.society || {};
    const ecoRegion = state.ecosystems && state.ecosystems.regions
      ? state.ecosystems.regions[civ.id] : null;
    const envHealth = ecoRegion ? num(ecoRegion.health, 60) : 60;
    const biodiversity = ecoRegion ? num(ecoRegion.biodiversity, 60) : 60;
    const protectedShare = ecoRegion ? num(ecoRegion.protectedShare) : 0;
    const colonies = Array.isArray(civ.colonies) ? civ.colonies.length : 0;
    const automation = clamp(num(civ.technology, 40) * 0.72
      + (weights.technology || 1) * 9
      + (civ.personality === 'tecnologica' ? 12 : 0), 0, 100);
    rec.automation = round2(approach(rec.automation, automation, 0.02));
    const educationT = clamp(num(society.education, 45 + num(civ.technology) * 0.3)
      + (weights.science || 1) * 4 - 4
      + (civ.personality === 'cientifica' ? 7 : 0), 0, 100);
    const healthT = clamp(num(society.health, 50)
      + (envHealth - 55) * 0.22 + num(civ.infrastructure, 50) * 0.08 - 4, 0, 100);
    const cultureT = clamp(num(civ.culture, 50)
      + (weights.culture || 1) * 3 - 3
      + (civ.personality === 'diplomatica' ? 4 : 0), 0, 100);
    const tourismTypesT = {
      cultural: clamp(cultureT * 0.75 + num(civ.trade, 40) * 0.25, 0, 100),
      historico: clamp(cultureT * 0.6 + 18, 0, 100),
      natural: clamp(biodiversity * 0.6 + protectedShare * 0.7
        + envHealth * 0.2, 0, 100),
      espacial: clamp(colonies * 26 + num(civ.technology, 40) * 0.18 - 6, 0, 100),
    };
    const tourismT = clamp(tourismTypesT.cultural * 0.35
      + tourismTypesT.historico * 0.25 + tourismTypesT.natural * 0.3
      + tourismTypesT.espacial * 0.1, 0, 100);
    const requalificationT = clamp(16 + educationT * 0.34
      + (weights.social || 1) * 8, 0, 100);
    // Profissões: demanda por personalidade/economia/tecnologia;
    // automação desloca atividades expostas, requalificação compensa.
    let weightSum = 0;
    const profT = {};
    for (const p of HUM_PROFESSIONS) {
      const sectorBoost = (p.id === 'industria' ? (weights.industry || 1) * 14 - 14 : 0)
        + (p.id === 'comercio' || p.id === 'turismo'
          ? (weights.trade || 1) * 10 - 10 : 0)
        + (p.id === 'educacao' || p.id === 'pesquisa_espacial'
          ? (weights.science || 1) * 12 - 12 : 0)
        + (p.id === 'tecnologia' ? (weights.technology || 1) * 14 - 14 : 0)
        + (p.id === 'cultura_criativa' ? (weights.culture || 1) * 10 - 10 : 0)
        + (p.id === 'saude' || p.id === 'servicos_publicos'
          ? (weights.social || 1) * 10 - 10 : 0)
        + (p.id === 'agricultura' ? (weights.environment || 1) * 8 - 8 : 0);
      const demand = clamp(34 + num(civ.economy, 50) * 0.34 + sectorBoost
        + (p.skill === 'especializada' || p.skill === 'superior'
          ? automation * 0.22 : 0)
        + (p.id === 'turismo' ? tourismT * 0.16 : 0), 0, 100);
      const weight = p.base * (0.45 + demand / 90)
        * (1 - p.automation * automation / 260);
      profT[p.id] = { demand, weight,
        displaced: clamp(p.automation * automation
          * (1 - requalificationT / 140), 0, 85),
        wage: clamp((62 + num(civ.economy, 50) * 0.55) * p.wageMult
          * (0.85 + demand / 320), 40, 320) };
      weightSum += weight;
    }
    let techUnemploymentT = 0;
    for (const p of HUM_PROFESSIONS) {
      const t = profT[p.id];
      t.share = weightSum > 0 ? t.weight / weightSum * 100 : 0;
      techUnemploymentT += t.share / 100 * t.displaced;
      const cur = rec.professions[p.id];
      cur.share = round2(approach(cur.share, t.share, 0.02));
      cur.demand = round2(approach(cur.demand, t.demand, 0.03));
      cur.wage = round2(clamp(cur.wage + (t.wage - cur.wage) * 0.03, 40, 320));
      cur.displaced = round2(approach(cur.displaced, t.displaced, 0.03));
    }
    const employment = num(society.employment, 68);
    const laborQualityT = clamp(employment * 0.42 + educationT * 0.2
      + requalificationT * 0.16 + (100 - techUnemploymentT * 2) * 0.12
      + num(civ.economy, 50) * 0.1, 0, 100);
    const mobilityT = clamp(educationT * 0.36 + employment * 0.26
      + requalificationT * 0.16
      + (100 - num(society.inequality, 48)) * 0.22, 0, 100);
    const inequalityT = clamp(num(society.inequality, 48)
      - (mobilityT - 50) * 0.12 - (weights.social || 1) * 2 + 2, 5, 95);
    const participationT = clamp(30 + (weights.social || 1) * 12
      + (civ.personality === 'diplomatica' ? 9 : 0)
      + (civ.personality === 'isolacionista' ? -12 : 0)
      + rec.trust * 0.2, 0, 100);
    // Coesão sem depender da postura de crenças (nenhuma privilegiada).
    const cohesionT = clamp(36 + cultureT * 0.24 + participationT * 0.16
      + (100 - inequalityT) * 0.14 + envHealth * 0.1, 0, 100);
    const trustT = clamp(num(society.satisfaction, num(civ.approval, 55)) * 0.5
      + participationT * 0.2 + cohesionT * 0.18
      + (100 - num(society.unemployment, 20)) * 0.12, 0, 100);
    const wellbeingT = clamp(healthT * 0.36 + cultureT * 0.2
      + envHealth * 0.22 + trustT * 0.22, 0, 100);
    const targets = { education: educationT, health: healthT,
      wellbeing: wellbeingT, culture: cultureT, tourism: tourismT,
      trust: trustT, approval: clamp(trustT * 0.6
        + num(civ.approval, 55) * 0.4, 0, 100),
      participation: participationT, mobility: mobilityT,
      inequality: inequalityT, cohesion: cohesionT,
      laborQuality: laborQualityT,
      techUnemployment: clamp(techUnemploymentT, 0, 60),
      requalification: requalificationT };
    targets.development = clamp(targets.education * 0.18
      + targets.health * 0.18 + targets.mobility * 0.12
      + targets.culture * 0.1 + targets.cohesion * 0.1
      + targets.wellbeing * 0.12 + targets.laborQuality * 0.1
      + ((targets.participation + targets.trust) / 2) * 0.1, 0, 100);
    for (const k of HUM_INDEX_KEYS) {
      rec[k] = round2(approach(rec[k], targets[k], 0.025));
    }
    rec.wellbeing = round2(approach(rec.wellbeing, wellbeingT, 0.025));
    rec.lifeExpectancy = round2(clamp(rec.lifeExpectancy
      + ((52 + rec.health * 0.36 + envHealth * 0.06)
        - rec.lifeExpectancy) * 0.02, 45, 95));
    for (const t of Object.keys(rec.tourismTypes)) {
      rec.tourismTypes[t] = round2(approach(rec.tourismTypes[t],
        tourismTypesT[t], 0.025));
    }
    // Classes evoluem com mobilidade (fluxo agregado conservado).
    const flow = clamp((rec.mobility - 48) / 12000, -0.002, 0.005);
    rec.classes.baixa = clamp(rec.classes.baixa - flow * 22, 3, 92);
    rec.classes.media = clamp(rec.classes.media + flow * 16, 3, 92);
    rec.classes.alta = clamp(100 - rec.classes.baixa - rec.classes.media, 1, 80);
    const classSum = rec.classes.baixa + rec.classes.media + rec.classes.alta;
    for (const k of Object.keys(rec.classes)) {
      rec.classes[k] = round2(rec.classes[k] / classSum * 100);
    }
    // Crenças: participações estáveis e diversas; postura plural padrão,
    // tradição reconhecida culturalmente sem privilégio mecânico.
    const beliefT = {};
    for (const b of HUM_BELIEFS) {
      beliefT[b.id] = b.id === rec.belief.recognized ? 20 : 9.2;
    }
    beliefT.sem_tradicao = 34;
    for (const k of Object.keys(rec.belief.shares)) {
      rec.belief.shares[k] = round2(approach(rec.belief.shares[k],
        beliefT[k] ?? 9, 0.008));
    }
    const beliefSum = Object.values(rec.belief.shares)
      .reduce((a, v) => a + v, 0);
    for (const k of Object.keys(rec.belief.shares)) {
      rec.belief.shares[k] = round2(rec.belief.shares[k] / beliefSum * 100);
    }
    const causes = [];
    if (rec.education < 45) causes.push('educação baixa limita produtividade e inovação');
    if (rec.health < 45) causes.push('saúde frágil: cobertura/ambiente pressionam a expectativa de vida');
    if (rec.techUnemployment > 10) causes.push(`desemprego tecnológico ${Math.round(rec.techUnemployment)}%: requalificação em curso`);
    if (rec.mobility < 45) causes.push('mobilidade social baixa entre classes');
    if (rec.trust < 45) causes.push('confiança baixa: demandas populares sem resposta suficiente');
    if (rec.tourism >= 55) causes.push('turismo forte sustenta cultura e receita local');
    if (!causes.length) causes.push('desenvolvimento humano em equilíbrio gradual');
    rec.causes = causes.slice(0, 4);
    // Feedback pequeno e limitado nos sistemas existentes.
    if (civ.society) {
      civ.society.qol = clamp(num(civ.society.qol, 55)
        + clamp((rec.development - 55) / 1200, -0.02, 0.02), 0, 100);
      civ.society.education = clamp(num(civ.society.education, 52)
        + clamp((rec.education - num(civ.society.education, 52)) / 900,
          -0.02, 0.02), 0, 100);
      civ.society.health = clamp(num(civ.society.health, 55)
        + clamp((rec.health - num(civ.society.health, 55)) / 900,
          -0.02, 0.02), 0, 100);
    }
    civ.culture = clamp(num(civ.culture, 50)
      + clamp((rec.culture - num(civ.culture, 50)) / 1500, -0.015, 0.015), 0, 100);
  }
  // Eventos sociais/culturais de condições reais, espaçados.
  if (day - hum.lastEventDay >= HUM_LIMITS.eventCooldownDays) {
    const rng = rngFor(state.seed, day, 'human-event');
    const candidates = [];
    for (const civ of state.civilizations) {
      const rec = hum.civs[civ.id];
      const culture = cultureOf(civ.id);
      if (rec.culture > 68 && rec.tourism > 52) {
        candidates.push({ weight: 1, civ, category: 'cultura',
          title: `${culture.festival} movimenta ${civ.capital}`,
          body: `Festival, ${culture.gastronomy} e ${culture.music} atraem visitantes; cultura e turismo em alta sustentada (civilização simulada).` });
      }
      if (rec.techUnemployment > 13) {
        candidates.push({ weight: 3, civ, category: 'sociedade',
          title: `Transição da automação cobra requalificação em ${civ.capital}`,
          body: `Desemprego tecnológico em ${Math.round(rec.techUnemployment)}%: programas de formação convertem atividades substituídas em profissões novas, sem apagar progresso.` });
      }
      if (rec.education > 72) {
        candidates.push({ weight: 1, civ, category: 'sociedade',
          title: `Intercâmbio acadêmico expande em ${civ.capital}`,
          body: 'Educação forte atrai estudantes e pesquisadores; inovação e diálogo cultural crescem.' });
      }
      if (rec.trust < 38) {
        candidates.push({ weight: 2, civ, category: 'sociedade',
          title: `Consultas populares são cobradas em ${civ.capital}`,
          body: 'Confiança baixa pede pesquisas de opinião, ouvidoria e respostas públicas às demandas comunitárias.' });
      }
      if (rec.health > 74 && rec.lifeExpectancy > 80) {
        candidates.push({ weight: 1, civ, category: 'sociedade',
          title: `Expectativa de vida sobe em ${civ.capital}`,
          body: `Prevenção, atendimento e ambiente sustentam ${Math.round(rec.lifeExpectancy)} anos de expectativa de vida agregada.` });
      }
    }
    if (candidates.length) {
      candidates.sort((a, b) => (b.weight + rng()) - (a.weight + rng()));
      const chosen = candidates[0];
      hum.lastEventDay = day;
      hum.counters.events += 1;
      if (chosen.category === 'cultura') hum.counters.festivals += 1;
      history.push({ day, category: chosen.category,
        region: chosen.civ.region, civId: chosen.civ.id,
        title: chosen.title, body: chosen.body });
    }
  }
  if (day % 30 === 0) {
    const sample = humanGlobalIndices(state);
    hum.series.push({ day, development: sample.development,
      education: sample.education, health: sample.health,
      culture: sample.culture, tourism: sample.tourism,
      trust: sample.trust });
    if (hum.series.length > HUM_LIMITS.series) {
      hum.series = hum.series.slice(-HUM_LIMITS.series);
    }
  }
}

export function humanView(state) {
  ensureHumanState(state);
  const hum = state.humanDev;
  const indices = humanGlobalIndices(state);
  const civilizations = state.civilizations.map((civ) => {
    const culture = cultureOf(civ.id);
    const rec = hum.civs[civ.id];
    const belief = HUM_BELIEFS.find((b) => b.id === rec.belief.recognized);
    return { civId: civ.id, civName: civ.name, simulated: true,
      personality: civ.personality, capital: civ.capital,
      region: civ.region, language: civ.language || 'Aurorano',
      cultureTraits: civ.cultureTraits || [],
      festival: culture.festival, monument: culture.monument,
      gastronomy: culture.gastronomy, arts: culture.arts,
      music: culture.music, customs: culture.customs,
      heritage: culture.heritage, color: culture.color,
      symbol: culture.symbol,
      belief: { stance: rec.belief.stance,
        recognized: rec.belief.recognized,
        recognizedName: belief ? belief.name : null,
        shares: rec.belief.shares,
        note: 'tradição fictícia reconhecida culturalmente, sem privilégio; sociedade laica/plural, não adotar não penaliza' },
      indices: Object.fromEntries(HUM_INDEX_KEYS.map((k) => [k, round2(rec[k])])),
      wellbeing: round2(rec.wellbeing),
      lifeExpectancy: round2(rec.lifeExpectancy),
      automation: round2(rec.automation),
      tourismTypes: Object.fromEntries(Object.entries(rec.tourismTypes)
        .map(([k, v]) => [k, round2(v)])),
      classes: rec.classes,
      professions: HUM_PROFESSIONS.map((p) => ({ id: p.id, name: p.name,
        skill: p.skill, automationExposure: p.automation,
        ...rec.professions[p.id] })),
      causes: rec.causes };
  });
  const causes = [];
  if (indices.education < 45) causes.push('Educação média baixa limita produtividade e inovação.');
  if (indices.techUnemployment > 10) causes.push('Automação desloca atividades: requalificação é a alavanca de transição.');
  if (indices.trust < 45) causes.push('Confiança média baixa pede participação e respostas às demandas.');
  if (indices.tourism >= 55) causes.push('Turismo forte: cultura, patrimônio, natureza e espaço atraem visitantes.');
  if (!causes.length) causes.push('Desenvolvimento humano em equilíbrio gradual entre as civilizações simuladas.');
  return { indices, civilizations, series: hum.series,
    counters: hum.counters, causes,
    beliefs: HUM_BELIEFS, stances: HUM_STANCES,
    projectKinds: HUM_PROJECT_KINDS,
    developmentFormula: 'Educação 18% + Saúde 18% + Mobilidade 12% + Cultura 10% + Coesão 10% + Bem-estar 12% + Trabalho 10% + Participação/Confiança 10%' };
}

const HONESTY_NOTE = 'Sociedade agregada por regras determinísticas no '
  + 'servidor: as 6 civilizações são SIMULADAS (personalidade afeta '
  + 'educação, cultura, trabalho e participação), crenças/filosofias '
  + 'são fictícias, opcionais e sem privilégio — a sociedade '
  + 'laica/plural é o padrão e não adotar nenhuma não penaliza. Hoje '
  + 'há ~zero jogadores reais; projetos sociais/culturais são '
  + 'validados com escrow da cidade sincronizada e idempotência; '
  + 'nada destrói cidade nem rouba progresso.';

function humError(status, message, code, extra = {}) {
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
export function createHumanService(db, options = {}) {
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
      const rows = await db.all('SELECT key, value FROM hum_settings');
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
      VALUES (?, ?, 'human-development', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'human-development', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw humError(409,
        'Sincronize sua cidade antes de investir em desenvolvimento humano.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM hum_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO hum_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM hum_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO hum_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `hum:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw humError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `hum:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw humError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw humError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function mutateCiv(civId, fn) {
    let outcome;
    await world.mutate(Date.now(), async ({ state }) => {
      ensureHumanState(state);
      const civ = state.civilizations.find((c) => c.id === civId);
      if (!civ) throw humError(404, 'Civilização não encontrada.', 'civ_not_found');
      outcome = fn(state.humanDev.civs[civId], civ, state);
      return { result: outcome, changed: !!(outcome && outcome.changed),
        history: (outcome && outcome.history) || [] };
    });
    return outcome;
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM hum_contributions WHERE project_id = ?',
      [project.id]);
    const funded = contributions.reduce((s, c) => s + (Number(c.coins) || 0), 0);
    return { id: project.id, civId: project.civ_id, kind: project.kind,
      kindLabel: HUM_PROJECT_KINDS[project.kind].name, title: project.title,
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
      'SELECT * FROM hum_contributions WHERE project_id = ?', [project.id]);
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
        `Devolução de escrow do projeto social ${project.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Projeto social "${project.title}" ${status === 'expired' ? 'venceu sem meta' : 'foi cancelado'}; sua contribuição voltou.`);
    }
    await db.run('UPDATE hum_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto', `Projeto social ${status}: ${project.title}`,
      'Escrow devolvido.', project.owner_id);
  }
  async function completeProject(project) {
    const view = await projectView(project, null);
    const prestige = Math.max(5, Math.round(16 + Math.sqrt(view.fundedCoins) / 5));
    await ensureProfile(project.owner_id);
    await db.run(`UPDATE hum_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [prestige, Date.now(), project.owner_id]);
    const fx = HUM_PROJECT_KINDS[project.kind].fx;
    await mutateCiv(project.civ_id, (rec, civ, state) => {
      for (const [k, v] of Object.entries(fx)) {
        if (k === 'techUnemployment') {
          rec.techUnemployment = clamp(rec.techUnemployment + v, 0, 60);
        } else if (k === 'wellbeing') {
          rec.wellbeing = clamp(rec.wellbeing
            + v * (100 - rec.wellbeing) / 100, 0, 100);
        } else if (HUM_INDEX_KEYS.includes(k)) {
          rec[k] = clamp(rec[k] + v * (100 - rec[k]) / 100, 0, 100);
        }
      }
      rec.development = clamp(rec.education * 0.18 + rec.health * 0.18
        + rec.mobility * 0.12 + rec.culture * 0.1 + rec.cohesion * 0.1
        + rec.wellbeing * 0.12 + rec.laborQuality * 0.1
        + ((rec.participation + rec.trust) / 2) * 0.1, 0, 100);
      return { changed: true, history: [{ day: state.day,
        category: 'sociedade', region: civ.region, civId: civ.id,
        title: `Projeto social concluído em ${civ.capital}: ${project.title}`,
        body: `${HUM_PROJECT_KINDS[project.kind].desc} Financiado por jogador real com escrow validado.` }] };
    });
    await db.run(`UPDATE hum_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [Date.now(), project.id]);
    await history('projeto', `Projeto social concluído: ${project.title}`,
      `Prestígio social +${prestige}.`, project.owner_id);
    await notify(db, project.owner_id, 'reward', 'Projeto social concluído',
      `"${project.title}" atingiu a meta. Prestígio social +${prestige}.`);
    return prestige;
  }
  async function expireDue() {
    const expired = await db.all(
      `SELECT * FROM hum_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of expired) await refundProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM hum_projects WHERE owner_id = ?
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM hum_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, humanDevelopment: view.humanDevelopment,
      projects: await Promise.all(projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/human-development'
        || path === '/api/human-development/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        humanDevelopment: view.humanDevelopment });
    }
    const civMatch = path.match(
      /^\/api\/human-development\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.humanDevelopment.civilizations
        .find((c) => c.civId === civMatch[1]);
      if (!civ) throw humError(404, 'Civilização não encontrada.', 'civ_not_found');
      const chronology = await db.all(`SELECT id, world_day AS day, category,
        title, body FROM world_history WHERE civ_id = ?
        AND category IN ('sociedade', 'cultura')
        ORDER BY id DESC LIMIT 40`, [civ.civId]);
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        chronology: chronology.map((r) => ({ ...r,
          year: Math.floor(r.day / 360) + 1 })) });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/human-development/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/human-development/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['hum_projects', 'hum_contributions', 'hum_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          indices: view.humanDevelopment.indices,
          civilizations: view.humanDevelopment.civilizations.map((c) => ({
            civId: c.civId, capital: c.capital,
            development: c.indices.development, trust: c.indices.trust,
            simulated: true })),
          counts, settings: cfg });
      }
      throw humError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/human-development/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/human-development/projects') {
      const civId = cleanText(body.civId, 60);
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80);
      const goalCoins = clamp(int(body.goalCoins), 1000, cfg.projectGoalMax);
      if (!HUM_PROJECT_KINDS[kind]) throw humError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      if (title.length < 3) throw humError(400, 'Dê um título ao projeto social.', 'bad_title');
      ensureCleanText(title);
      const fingerprint = JSON.stringify({ civId, kind, title, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      await requireSave(user.id);
      const view = await worldView();
      if (!view.humanDevelopment.civilizations.some((c) => c.civId === civId)) {
        throw humError(404, 'Civilização não encontrada.', 'civ_not_found');
      }
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM hum_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw humError(409, 'Limite de projetos sociais abertos atingido.', 'limit');
      }
      const inserted = await db.run(`INSERT INTO hum_projects
        (owner_id, civ_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, civId, kind, title, goalCoins,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      const project = await db.get('SELECT * FROM hum_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto', `Projeto social aberto: ${title}`,
        HUM_PROJECT_KINDS[kind].desc, user.id);
      await audit(db, user.id, 'human.project.create', `${civId} ${title}`);
      const payload = { ok: true, project: await projectView(project, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/human-development\/projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM hum_projects WHERE id = ?', [projectId]);
      if (!project) throw humError(404, 'Projeto social não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectGoalMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (project.status !== 'open') {
        throw humError(409, 'Projeto social já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw humError(403, 'Só o dono cancela o projeto social.', 'forbidden');
        }
        await refundProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM hum_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectGoalMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw humError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto social ${projectId} (escrow)`) === null) {
        throw humError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO hum_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      let view = await projectView(project, user.id);
      let prestige = null;
      if (view.fundedCoins >= view.goalCoins) {
        prestige = await completeProject(project);
        view = await projectView(await db.get(
          'SELECT * FROM hum_projects WHERE id = ?', [projectId]), user.id);
      }
      await audit(db, user.id, 'human.project.contribute',
        `${projectId} 🪙${coins}`);
      const payload = { ok: true, project: view, prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/human-development/ranking') {
      await ensureProfile(user.id);
      await db.run(`UPDATE hum_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [body.optIn ? 1 : 0, Date.now(), user.id]);
      return ok({ rankingOptIn: !!body.optIn });
    }
    throw humError(404, 'Rota de desenvolvimento humano não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isHum = path.startsWith('/api/human-development');
    const isAdmin = path.startsWith('/api/admin/human-development/');
    if (!isHum && !isAdmin) return null;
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
        `SELECT * FROM hum_projects WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const project of open) await refundProject(project, 'cancelled');
      await db.run('DELETE FROM hum_profiles WHERE user_id = ?', [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
