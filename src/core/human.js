// City Empire — Fase 17: sociedade avançada, cultura e desenvolvimento
// humano (espelho offline).
//
// Evolui os sistemas sociais EXISTENTES sem duplicar: os 9 grupos
// populacionais (classe × faixa etária, Fase 8), as 11 áreas culturais e
// o IDH composto (Fase 9), os 8 personagens sociais (Fase 8), as
// civilizações autônomas (Fase 15) e os ecossistemas (Fase 16) passam a
// alimentar uma simulação social agregada: classes/comunidades e
// mobilidade social, identidade cultural do jogador e de cada
// civilização simulada, crenças/filosofias fictícias OPCIONAIS,
// educação/conhecimento, saúde/qualidade de vida, mercado de trabalho
// com automação e requalificação, cultura/entretenimento, turismo e
// patrimônio (cultural/histórico/natural/espacial) e participação
// popular com consequências administrativas explicadas.
//
// Princípios inegociáveis:
//  - determinístico por regras (sem API externa, sem Math.random no
//    tick; RNG semeado só p/ desempate de demandas);
//  - AGREGADO (classes, comunidades, profissões, índices) — nunca
//    habitante a habitante;
//  - crenças/filosofias são FICTÍCIAS, diversas e respeitosas, sem
//    caricatura de religiões reais: nenhuma é obrigatória, nenhuma é
//    privilegiada e não adotar nenhuma NÃO penaliza — a sociedade
//    laica/plural é a postura padrão e todas as posturas têm exatamente
//    o mesmo efeito mecânico (só mudam identidade, festival e
//    instituições comunitárias); testado por igualdade de índices;
//  - consequências proporcionais e limitadas via derivedCache lido por
//    world.js (padrão das Fases 13/16); participação popular afeta
//    confiança/decisões de forma explicada, nunca punição arbitrária;
//  - save v3 aditivo: state.human (migração testada); offline dentro do
//    teto de 8h; nada destrói cidade nem rouba progresso.
// Quando há servidor, a fonte autoritativa é o mundo vivo
// (/api/human-development); este espelho é rotulado como
// offline/simulado. ~Zero jogadores reais declarado na interface.
import { computeStats, addLedger } from './sim.js';
import {
  ensureWorld, worldMetrics, worldRecordHistory, NPC_CIVILIZATIONS,
  CIV_LANGUAGES, CIV_TRADITIONS, CIV_ARCHITECTURES,
} from './world.js';
import { populationGroups } from './intel.js';

// ---------- catálogos orientados a dados ----------
export const HUM17_LIMITS = { programsActive: 8, demandsOpen: 5,
  series: 36, history: 60, polls: 24, routes: 4, investmentMax: 5,
  festivalCooldownDays: 90, demandCooldownDays: 25 };
export const HUM17_AREAS = {
  educacao: { id: 'educacao', name: '🎓 Educação e conhecimento',
    baseCost: 6000, upkeepPerLevel: 14,
    desc: 'Escolas, universidades, instituições técnicas e intercâmbio: produtividade e inovação.' },
  saude: { id: 'saude', name: '🏥 Saúde e qualidade de vida',
    baseCost: 6000, upkeepPerLevel: 16,
    desc: 'Atendimento, prevenção e saúde pública: expectativa de vida e bem-estar.' },
  cultura: { id: 'cultura', name: '🎭 Cultura e entretenimento',
    baseCost: 5000, upkeepPerLevel: 12,
    desc: 'Museus, teatros, estádios, cinemas e centros culturais: identidade e turismo.' },
  trabalho: { id: 'trabalho', name: '💼 Trabalho e requalificação',
    baseCost: 5500, upkeepPerLevel: 13,
    desc: 'Formação profissional e transição justa diante da automação.' },
  participacao: { id: 'participacao', name: '🗳️ Participação popular',
    baseCost: 3500, upkeepPerLevel: 8,
    desc: 'Pesquisas, consultas, ouvidoria e demandas comunitárias com resposta.' },
  turismo: { id: 'turismo', name: '🧳 Turismo e patrimônio',
    baseCost: 5500, upkeepPerLevel: 12,
    desc: 'Atrações, monumentos, rotas e hospedagem: visitantes e receita local.' },
};
// Profissões agregadas: demanda nasce dos edifícios reais/era/tecnologia;
// automação substitui atividades expostas e cria demanda qualificada.
export const HUM17_PROFESSIONS = [
  { id: 'agricultura', name: '🌾 Agricultura e alimentos', skill: 'basica',
    automation: 0.55, wageMult: 0.8, base: 6, buildings: ['fazenda', 'fabrica_alimentos'] },
  { id: 'construcao', name: '🏗️ Construção e obras', skill: 'tecnica',
    automation: 0.35, wageMult: 1.0, base: 7, buildings: ['oficina', 'mineradora'] },
  { id: 'industria', name: '🏭 Indústria e manufatura', skill: 'tecnica',
    automation: 0.8, wageMult: 1.05, base: 9,
    buildings: ['oficina', 'fabrica_alimentos', 'fabrica_texteis', 'siderurgica', 'fabrica_robotica'] },
  { id: 'comercio', name: '🛒 Comércio e vendas', skill: 'basica',
    automation: 0.45, wageMult: 0.95, base: 11,
    buildings: ['mercado', 'padaria', 'loja_roupas', 'restaurante', 'shopping'] },
  { id: 'logistica', name: '🚚 Transporte e logística', skill: 'tecnica',
    automation: 0.65, wageMult: 1.0, base: 6,
    buildings: ['deposito', 'centro_distribuicao', 'garagem_caminhoes', 'terminal_onibus'] },
  { id: 'saude', name: '🩺 Saúde e cuidado', skill: 'superior',
    automation: 0.15, wageMult: 1.35, base: 6,
    buildings: ['posto', 'hospital', 'laboratorio_bio', 'centro_social'] },
  { id: 'educacao', name: '🎓 Educação e formação', skill: 'superior',
    automation: 0.12, wageMult: 1.2, base: 6, buildings: ['escola', 'universidade'] },
  { id: 'tecnologia', name: '💻 Tecnologia e dados', skill: 'especializada',
    automation: 0.05, wageMult: 1.7, base: 3,
    buildings: ['centro_ia', 'torre_telecom', 'fabrica_robotica', 'plataforma_satelites'] },
  { id: 'cultura_criativa', name: '🎨 Cultura e economia criativa', skill: 'tecnica',
    automation: 0.1, wageMult: 1.1, base: 4,
    buildings: ['museu', 'cinema', 'estadio', 'praca', 'parque_aquatico'] },
  { id: 'servicos_publicos', name: '🏛️ Serviços públicos e segurança', skill: 'tecnica',
    automation: 0.2, wageMult: 1.05, base: 7,
    buildings: ['prefeitura', 'delegacia', 'bombeiros', 'centro_social'] },
  { id: 'turismo', name: '🧳 Turismo e hospitalidade', skill: 'basica',
    automation: 0.25, wageMult: 0.9, base: 4,
    buildings: ['hotel', 'restaurante', 'museu', 'estadio', 'parque_aquatico'] },
  { id: 'pesquisa_espacial', name: '🚀 Pesquisa e espaço', skill: 'especializada',
    automation: 0.04, wageMult: 1.9, base: 1,
    buildings: ['centro_espacial', 'laboratorio_bio', 'universidade', 'centro_ia'] },
];
export const hum17ProfessionDef = (id) =>
  HUM17_PROFESSIONS.find((p) => p.id === id) || null;
// Crenças/filosofias FICTÍCIAS e diversas. Todas têm o MESMO efeito
// mecânico (nenhum): mudam identidade, festival e instituições. A
// postura padrão é a sociedade laica/plural, sem tradição privilegiada.
export const HUM17_BELIEFS = [
  { id: 'rio', name: '🌊 Tradição do Rio', festival: 'Festa das Águas Claras',
    institution: 'Casa do Rio', values: 'cuidado com as águas, memória das margens e acolhimento de quem chega pelo rio',
    desc: 'Tradição fictícia das comunidades ribeirinhas do jogo: celebra nascentes e travessias.' },
  { id: 'semente', name: '🌱 Filosofia da Semente', festival: 'Festival da Primeira Colheita',
    institution: 'Casa da Semente', values: 'paciência, cultivo e partilha do que a terra devolve',
    desc: 'Filosofia fictícia do tempo longo: plantar hoje pensando em quem vem depois.' },
  { id: 'farol', name: '🗼 Caminho do Farol', festival: 'Noite dos Faróis',
    institution: 'Casa do Farol', values: 'acolhimento de viajantes, orientação e luz partilhada',
    desc: 'Tradição fictícia de portos e estradas: ninguém atravessa a noite sozinho.' },
  { id: 'tecelagem', name: '🧶 Tradição da Tecelagem', festival: 'Feira dos Fios Coloridos',
    institution: 'Casa da Tecelagem', values: 'comunidade, artesanato e o fio que liga gerações',
    desc: 'Tradição fictícia de artesãos: cada pessoa é um fio do tecido comum.' },
  { id: 'estrela', name: '✨ Filosofia da Estrela Guia', festival: 'Festival do Céu Aberto',
    institution: 'Casa da Estrela', values: 'curiosidade, conhecimento e perguntas sem medo',
    desc: 'Filosofia fictícia de astrônomos e professores: olhar para cima e perguntar.' },
  { id: 'praca', name: '🏛️ Ética da Praça Aberta', festival: 'Assembleia da Praça',
    institution: 'Casa da Praça', values: 'diálogo público, escuta e decisões tomadas à vista de todos',
    desc: 'Ética cívica fictícia: a praça como lugar de encontro e debate respeitoso.' },
];
export const HUM17_STANCES = [
  { id: 'plural', name: '🕊️ Sociedade laica e plural (padrão)',
    desc: 'Nenhuma tradição é oficial ou privilegiada; todas convivem e quem não adota nenhuma não perde nada.' },
  ...HUM17_BELIEFS.map((b) => ({ id: b.id, name: `${b.name} (reconhecimento cultural)`,
    desc: `Reconhecimento cultural opcional, sem privilégio nem obrigatoriedade. ${b.desc}` })),
];
export const hum17BeliefDef = (id) =>
  HUM17_BELIEFS.find((b) => b.id === id) || null;
// Programas sociais/culturais com custo, manutenção e efeito gradual
// (rendimento decrescente). Sem moedas p/ manutenção: pausa, nunca
// negativiza nem destrói progresso.
export const HUM17_PROGRAMS = [
  { id: 'bolsas_tecnicas', area: 'educacao', name: '🎓 Bolsas técnicas e profissionais',
    coins: 9000, upkeepDay: 45, days: 90, fx: { education: 7, mobility: 5, requalification: 4 },
    desc: 'Formação técnica para quem trabalha: mobilidade social e profissões novas.' },
  { id: 'formacao_professores', area: 'educacao', name: '📚 Formação de professores',
    coins: 11000, upkeepDay: 55, days: 120, fx: { education: 9, research: 4 },
    desc: 'Qualidade do ensino sobe; inovação acompanha.' },
  { id: 'intercambio_academico', area: 'educacao', name: '🌐 Intercâmbio acadêmico',
    coins: 14000, upkeepDay: 70, days: 120, fx: { exchange: 14, research: 6, cultureVitality: 3 },
    desc: 'Estudantes e pesquisadores circulam entre civilizações (simuladas).' },
  { id: 'pesquisa_aplicada', area: 'educacao', name: '🔬 Programas científicos aplicados',
    coins: 18000, upkeepDay: 90, days: 150, fx: { research: 12, education: 4 },
    desc: 'Centros de pesquisa ligados a universidades e empresas locais.' },
  { id: 'prevencao_comunitaria', area: 'saude', name: '🩺 Prevenção e saúde comunitária',
    coins: 9000, upkeepDay: 50, days: 90, fx: { health: 7, prevention: 12 },
    desc: 'Agentes comunitários, vacinação e hábitos saudáveis nos bairros.' },
  { id: 'saude_mental', area: 'saude', name: '💚 Bem-estar e saúde mental comunitária',
    coins: 8000, upkeepDay: 42, days: 90, fx: { wellbeing: 9, health: 3 },
    desc: 'Centros de convivência e apoio psicológico acessível.' },
  { id: 'requalificacao', area: 'trabalho', name: '🦾 Requalificação para a automação',
    coins: 12000, upkeepDay: 60, days: 120,
    fx: { requalification: 16, mobility: 5, laborQuality: 5 },
    desc: 'Quem perde a atividade para máquinas aprende uma profissão nova.' },
  { id: 'aprendizagem_jovem', area: 'trabalho', name: '🧑‍🎓 Aprendizagem jovem',
    coins: 7000, upkeepDay: 38, days: 90, fx: { laborQuality: 5, mobility: 4 },
    desc: 'Primeiro emprego com formação, sem abandonar a escola.' },
  { id: 'festival_cultural', area: 'cultura', name: '🎪 Circuito de festivais culturais',
    coins: 10000, upkeepDay: 55, days: 90, fx: { cultureVitality: 8, tourism: 5, cohesion: 3 },
    desc: 'Música, artes e gastronomia representativa em todas as cidades.' },
  { id: 'museus_itinerantes', area: 'cultura', name: '🏺 Museus e teatros itinerantes',
    coins: 8500, upkeepDay: 45, days: 90, fx: { cultureVitality: 7, education: 3 },
    desc: 'Cultura chega aos bairros e às cidades menores do império.' },
  { id: 'ouvidoria', area: 'participacao', name: '🗳️ Ouvidoria e consultas permanentes',
    coins: 6000, upkeepDay: 30, days: 120, fx: { participation: 10, trust: 5 },
    desc: 'Pesquisas de opinião e respostas públicas às demandas.' },
  { id: 'rota_patrimonio', area: 'turismo', name: '🧳 Rotas de patrimônio e hospedagem local',
    coins: 13000, upkeepDay: 65, days: 120, fx: { tourism: 9, cultureVitality: 3 },
    desc: 'Monumentos, maravilhas e pousadas locais recebem visitantes.' },
];
export const hum17ProgramDef = (id) =>
  HUM17_PROGRAMS.find((p) => p.id === id) || null;
export const HUM17_TOURISM_TYPES = {
  cultural: { name: '🎭 Cultural', desc: 'Museus, teatros, festivais e gastronomia representativa.' },
  historico: { name: '🏺 Histórico', desc: 'Monumentos, maravilhas e patrimônio preservado.' },
  natural: { name: '🌿 Natural', desc: 'Parques, áreas protegidas e biodiversidade (Fase 16).' },
  espacial: { name: '🚀 Espacial', desc: 'Centro espacial, colônias e destinos explorados (Fases 13–14).' },
};
export const HUM17_TOPICS = {
  educacao: { name: '🎓 Educação', index: 'education' },
  saude: { name: '🏥 Saúde', index: 'health' },
  cultura: { name: '🎭 Cultura e lazer', index: 'cultureVitality' },
  trabalho: { name: '💼 Emprego e requalificação', index: 'laborQuality' },
  moradia: { name: '🏠 Habitação', index: 'housing' },
  seguranca: { name: '🛡️ Segurança', index: 'security' },
  turismo: { name: '🧳 Turismo', index: 'tourism' },
  participacao: { name: '🗳️ Participação', index: 'participation' },
};
// Identidade cultural fictícia por civilização simulada (língua,
// tradição, arquitetura e moeda já existem na Fase 9; aqui entram
// festival, monumento, gastronomia, artes, música e costumes próprios).
export const HUM17_CIV_CULTURES = {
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
const HUM17_COMMUNITIES = [
  { id: 'familias', name: '👨‍👩‍👧 Famílias dos bairros', needs: ['moradia', 'alimentacao', 'saude'] },
  { id: 'estudantes', name: '🎒 Estudantes e jovens', needs: ['educacao', 'lazer', 'transporte'] },
  { id: 'trabalhadores', name: '🧑‍🏭 Trabalhadores e artesãos', needs: ['emprego', 'transporte', 'seguranca'] },
  { id: 'idosos', name: '🧓 Pessoas idosas', needs: ['saude', 'seguranca', 'lazer'] },
  { id: 'criadores', name: '🎨 Criadores e artistas locais', needs: ['lazer', 'comercio', 'educacao'] },
  { id: 'novos_moradores', name: '🧳 Novos moradores e migrantes internos', needs: ['moradia', 'emprego', 'comercio'] },
];

const clamp17 = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num17 = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2_17 = (v) => Math.round(v * 100) / 100;
const sat17 = (x, k) => 100 * (1 - Math.exp(-Math.max(0, x) / k));
function hash17(text) {
  let h = 2166136261; const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rng17(seed, day, salt) {
  let a = hash17(`${seed}|${day}|${salt}`);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const approach17 = (current, target, rate) =>
  clamp17(current + (clamp17(target, 0, 100) - current) * clamp17(rate, 0, 1), 0, 100);

const HUM17_INDEX_KEYS = ['education', 'health', 'wellbeing', 'housing',
  'security', 'leisure', 'mobility', 'inequality', 'cohesion', 'trust',
  'approval', 'participation', 'cultureVitality', 'tourism',
  'laborQuality', 'techUnemployment', 'requalification', 'development',
  'qol'];
const HUM17_SUB_KEYS = ['eduQuality', 'eduHigher', 'eduTechnical',
  'research', 'exchange', 'prevention', 'publicHealth', 'healthAccess',
  'automation', 'wageIndex'];

function neutralHumanDerived17() {
  return { satisfaction: 0, productivity: 0, research: 0, tourism: 0,
    idh: 0, demand: 0 };
}
function defaultHuman17() {
  return {
    day: 0, hourCarry: 0, lastAt: 0,
    indices: Object.fromEntries(HUM17_INDEX_KEYS.map((k) => [k,
      k === 'inequality' ? 48 : k === 'techUnemployment' ? 4 : 52])),
    sub: Object.fromEntries(HUM17_SUB_KEYS.map((k) => [k, 40])),
    lifeExpectancy: 72,
    classes: { baixa: 55, media: 35, alta: 10 },
    communities: Object.fromEntries(HUM17_COMMUNITIES.map((c) => [c.id, 55])),
    professions: Object.fromEntries(HUM17_PROFESSIONS.map((p) => [p.id,
      { share: 0, demand: 50, wage: 100, displaced: 0 }])),
    belief: { stance: 'plural',
      shares: { ...Object.fromEntries(HUM17_BELIEFS.map((b) => [b.id, 11])),
        sem_tradicao: 34 } },
    investments: Object.fromEntries(Object.keys(HUM17_AREAS).map((a) => [a, 0])),
    programs: [], routes: [],
    participation: { polls: [], demands: [], consultation: null,
      complaints: 0, lastPollDay: -10000, lastDemandDay: -10000 },
    tourismState: { cultural: 30, historico: 25, natural: 35, espacial: 0,
      visitorsDay: 0, revenueDay: 0, totalVisitors: 0, totalRevenue: 0 },
    cultureState: { festivalsHeld: 0, lastFestivalDay: -10000,
      festivalUntilDay: -1, heritageScore: 30 },
    boosts: {}, civs: {}, series: [], history: [],
    counters: { programsCompleted: 0, consultations: 0,
      demandsResolved: 0, festivals: 0, investedCoins: 0, exchanges: 0,
      pollsHeld: 0 },
    derivedCache: neutralHumanDerived17(),
  };
}

export function ensureHuman(state, now) {
  if (state.human && state.human._v17 === 1 && state.human.indices) {
    return state.human;
  }
  ensureWorld(state, now);
  const fresh = !state.human || typeof state.human !== 'object';
  if (fresh) state.human = {};
  const base = defaultHuman17();
  const h = state.human;
  h.day = Math.max(0, Math.floor(num17(h.day)));
  h.hourCarry = clamp17(num17(h.hourCarry), 0, 23.99);
  h.lastAt = num17(h.lastAt, now || state.lastTick || 0);
  h.indices = h.indices && typeof h.indices === 'object' ? h.indices : {};
  for (const k of HUM17_INDEX_KEYS) {
    h.indices[k] = clamp17(num17(h.indices[k], base.indices[k]), 0, 100);
  }
  h.sub = h.sub && typeof h.sub === 'object' ? h.sub : {};
  for (const k of HUM17_SUB_KEYS) {
    h.sub[k] = clamp17(num17(h.sub[k], base.sub[k]), 0, 100);
  }
  h.lifeExpectancy = clamp17(num17(h.lifeExpectancy, 72), 45, 95);
  h.classes = h.classes && typeof h.classes === 'object' ? h.classes : {};
  for (const k of ['baixa', 'media', 'alta']) {
    h.classes[k] = clamp17(num17(h.classes[k], base.classes[k]), 0, 100);
  }
  const classSum = h.classes.baixa + h.classes.media + h.classes.alta;
  if (classSum <= 0) h.classes = { ...base.classes };
  else for (const k of Object.keys(h.classes)) {
    h.classes[k] = round2_17(h.classes[k] / classSum * 100);
  }
  h.communities = h.communities && typeof h.communities === 'object'
    ? h.communities : {};
  for (const c of HUM17_COMMUNITIES) {
    h.communities[c.id] = clamp17(num17(h.communities[c.id], 55), 0, 100);
  }
  h.professions = h.professions && typeof h.professions === 'object'
    ? h.professions : {};
  for (const p of HUM17_PROFESSIONS) {
    const raw = h.professions[p.id] && typeof h.professions[p.id] === 'object'
      ? h.professions[p.id] : {};
    h.professions[p.id] = {
      share: clamp17(num17(raw.share), 0, 100),
      demand: clamp17(num17(raw.demand, 50), 0, 100),
      wage: clamp17(num17(raw.wage, 100), 40, 320),
      displaced: clamp17(num17(raw.displaced), 0, 100),
    };
  }
  h.belief = h.belief && typeof h.belief === 'object' ? h.belief : {};
  h.belief.stance = HUM17_STANCES.some((s) => s.id === h.belief.stance)
    ? h.belief.stance : 'plural';
  h.belief.shares = h.belief.shares && typeof h.belief.shares === 'object'
    ? h.belief.shares : {};
  for (const b of HUM17_BELIEFS) {
    h.belief.shares[b.id] = clamp17(num17(h.belief.shares[b.id], 11), 0, 100);
  }
  h.belief.shares.sem_tradicao = clamp17(
    num17(h.belief.shares.sem_tradicao, 34), 0, 100);
  const beliefSum = Object.values(h.belief.shares).reduce((a, v) => a + v, 0);
  if (beliefSum <= 0) h.belief.shares = { ...base.belief.shares };
  else for (const k of Object.keys(h.belief.shares)) {
    h.belief.shares[k] = round2_17(h.belief.shares[k] / beliefSum * 100);
  }
  h.investments = h.investments && typeof h.investments === 'object'
    ? h.investments : {};
  for (const a of Object.keys(HUM17_AREAS)) {
    h.investments[a] = clamp17(Math.floor(num17(h.investments[a])),
      0, HUM17_LIMITS.investmentMax);
  }
  h.programs = (Array.isArray(h.programs) ? h.programs : [])
    .filter((p) => p && hum17ProgramDef(p.kind))
    .slice(0, HUM17_LIMITS.programsActive).map((p) => ({
      id: String(p.id || `hum-${p.kind}`).slice(0, 60), kind: p.kind,
      daysLeft: clamp17(num17(p.daysLeft), 0, 3650),
      totalDays: clamp17(num17(p.totalDays, hum17ProgramDef(p.kind).days), 1, 3650),
      paused: !!p.paused,
      startedDay: Math.max(0, Math.floor(num17(p.startedDay))),
    }));
  h.routes = (Array.isArray(h.routes) ? h.routes : [])
    .filter((r) => r && HUM17_TOURISM_TYPES[r.type])
    .slice(0, HUM17_LIMITS.routes).map((r) => ({
      id: String(r.id || `rota-${r.type}`).slice(0, 60), type: r.type,
      createdDay: Math.max(0, Math.floor(num17(r.createdDay))),
    }));
  const part = h.participation && typeof h.participation === 'object'
    ? h.participation : {};
  h.participation = {
    polls: (Array.isArray(part.polls) ? part.polls : [])
      .filter((p) => p && HUM17_TOPICS[p.topic])
      .slice(-HUM17_LIMITS.polls).map((p) => ({
        day: Math.max(0, Math.floor(num17(p.day))), topic: p.topic,
        support: clamp17(num17(p.support, 50), 0, 100),
        turnout: clamp17(num17(p.turnout, 40), 0, 100),
      })),
    demands: (Array.isArray(part.demands) ? part.demands : [])
      .filter((d) => d && HUM17_TOPICS[d.topic])
      .slice(0, HUM17_LIMITS.demandsOpen).map((d) => ({
        id: String(d.id || `demanda-${d.topic}`).slice(0, 60),
        topic: d.topic, severity: clamp17(num17(d.severity, 40), 0, 100),
        day: Math.max(0, Math.floor(num17(d.day))),
        community: String(d.community || '').slice(0, 60),
      })),
    consultation: part.consultation && HUM17_TOPICS[part.consultation.topic]
      ? { topic: part.consultation.topic,
          support: clamp17(num17(part.consultation.support, 50), 0, 100),
          turnout: clamp17(num17(part.consultation.turnout, 40), 0, 100),
          day: Math.max(0, Math.floor(num17(part.consultation.day))) }
      : null,
    complaints: clamp17(num17(part.complaints), 0, 100000),
    lastPollDay: Math.floor(num17(part.lastPollDay, -10000)),
    lastDemandDay: Math.floor(num17(part.lastDemandDay, -10000)),
  };
  const ts = h.tourismState && typeof h.tourismState === 'object'
    ? h.tourismState : {};
  h.tourismState = {
    cultural: clamp17(num17(ts.cultural, 30), 0, 100),
    historico: clamp17(num17(ts.historico, 25), 0, 100),
    natural: clamp17(num17(ts.natural, 35), 0, 100),
    espacial: clamp17(num17(ts.espacial), 0, 100),
    visitorsDay: clamp17(num17(ts.visitorsDay), 0, 1e9),
    revenueDay: clamp17(num17(ts.revenueDay), 0, 1e9),
    totalVisitors: clamp17(num17(ts.totalVisitors), 0, 1e12),
    totalRevenue: clamp17(num17(ts.totalRevenue), 0, 1e12),
  };
  const cs = h.cultureState && typeof h.cultureState === 'object'
    ? h.cultureState : {};
  h.cultureState = {
    festivalsHeld: clamp17(Math.floor(num17(cs.festivalsHeld)), 0, 100000),
    lastFestivalDay: Math.floor(num17(cs.lastFestivalDay, -10000)),
    festivalUntilDay: Math.floor(num17(cs.festivalUntilDay, -1)),
    heritageScore: clamp17(num17(cs.heritageScore, 30), 0, 100),
  };
  h.boosts = h.boosts && typeof h.boosts === 'object' ? h.boosts : {};
  for (const k of Object.keys(h.boosts)) {
    if (!HUM17_TOPICS[k]) delete h.boosts[k];
    else h.boosts[k] = Math.floor(num17(h.boosts[k], -1));
  }
  h.civs = h.civs && typeof h.civs === 'object' ? h.civs : {};
  for (const civ of NPC_CIVILIZATIONS) {
    const raw = h.civs[civ.id] && typeof h.civs[civ.id] === 'object'
      ? h.civs[civ.id] : {};
    h.civs[civ.id] = {
      education: clamp17(num17(raw.education, 52), 0, 100),
      health: clamp17(num17(raw.health, 55), 0, 100),
      culture: clamp17(num17(raw.culture, 50), 0, 100),
      tourism: clamp17(num17(raw.tourism, 40), 0, 100),
      trust: clamp17(num17(raw.trust, 55), 0, 100),
      mobility: clamp17(num17(raw.mobility, 48), 0, 100),
      development: clamp17(num17(raw.development, 52), 0, 100),
    };
  }
  h.series = (Array.isArray(h.series) ? h.series : [])
    .filter((s) => s && Number.isFinite(Number(s.development)))
    .slice(-HUM17_LIMITS.series).map((s) => ({
      day: Math.max(0, Math.floor(num17(s.day))),
      development: clamp17(num17(s.development), 0, 100),
      education: clamp17(num17(s.education), 0, 100),
      health: clamp17(num17(s.health), 0, 100),
      culture: clamp17(num17(s.culture), 0, 100),
      tourism: clamp17(num17(s.tourism), 0, 100),
      trust: clamp17(num17(s.trust), 0, 100),
      mobility: clamp17(num17(s.mobility), 0, 100),
    }));
  h.history = (Array.isArray(h.history) ? h.history : [])
    .filter((x) => x && typeof x.title === 'string')
    .slice(-HUM17_LIMITS.history);
  h.counters = { ...base.counters,
    ...(h.counters && typeof h.counters === 'object' ? h.counters : {}) };
  for (const k of Object.keys(h.counters)) {
    h.counters[k] = clamp17(num17(h.counters[k]), 0, 1e12);
  }
  h.derivedCache = h.derivedCache && typeof h.derivedCache === 'object'
    ? h.derivedCache : neutralHumanDerived17();
  h._v17 = 1;
  refreshHumanDerived17(state);
  return h;
}
function refreshHumanDerived17(state) {
  const h = state.human;
  if (!h || !h.indices) return neutralHumanDerived17();
  const i = h.indices;
  h.derivedCache = {
    satisfaction: round2_17(clamp17((i.development - 46) / 16
      + (i.trust - 52) / 34, -2, 3)),
    productivity: round2_17(clamp17((i.education - 48) / 1400
      + (i.laborQuality - 55) / 2000 - i.techUnemployment / 3000,
    -0.03, 0.04)),
    research: round2_17(clamp17((i.education - 50) / 1200
      + (h.sub.research - 50) / 2000, 0, 0.05)),
    tourism: round2_17(clamp17((i.tourism - 50) / 1500, -0.02, 0.04)),
    idh: round2_17(clamp17((i.development - 55) / 10, -2, 4)),
    demand: round2_17(clamp17((i.cultureVitality - 50) / 2500
      + (i.tourism - 50) / 3000, -0.02, 0.04)),
  };
  return h.derivedCache;
}
function humanRecord17(state, h, title, detail, now) {
  h.history.push({ day: h.day, title: String(title).slice(0, 120),
    detail: String(detail || '').slice(0, 240) });
  if (h.history.length > HUM17_LIMITS.history) {
    h.history = h.history.slice(-HUM17_LIMITS.history);
  }
  worldRecordHistory(state, 'cultura', title, detail, now);
}

// Entradas reais agregadas (estrutura do império + sistemas existentes).
// Calculado 1× por lote de dias/painel — nunca por quadro.
function humanInputs17(state, now) {
  const metrics = worldMetrics(state, now);
  let stats = null;
  try { stats = computeStats(state, now || state.lastTick || 0); }
  catch { stats = null; }
  const byType = metrics.byType || {};
  const count = (types) => types.reduce((s, t) => s + (byType[t] || 0), 0);
  const w = state.world || {};
  const ecoHome = state.ecosystems && state.ecosystems.regions
    ? state.ecosystems.regions.vale_central : null;
  const colonies = state.space && Array.isArray(state.space.colonies)
    ? state.space.colonies.length : 0;
  const explored = state.space && state.space.explored
    ? Object.values(state.space.explored)
      .reduce((s, e) => s + num17(e && e.knowledge), 0) : 0;
  const scienceDone = w.science && Array.isArray(w.science.done)
    ? w.science.done : [];
  return {
    metrics, stats, byType, count,
    population: metrics.population,
    era: metrics.era || 0,
    satisfaction: metrics.satisfaction,
    needs: stats ? stats.needs : {},
    employment: metrics.employment,
    unemploymentRate: stats ? stats.unemploymentRate : 0.15,
    avgSalary: stats ? stats.avgSalary : 120,
    priceIndex: stats && stats.economy ? stats.economy.priceIndex : 100,
    classPop: metrics.classPop || { baixa: 0, media: 0, alta: 0 },
    cultureAreas: metrics.cultureAreas || {},
    cultureIndex: metrics.culture,
    idh: metrics.idh,
    idhComponents: metrics.idhComponents || {},
    envHealth: ecoHome ? num17(ecoHome.health, 60) : 60,
    biodiversity: ecoHome ? num17(ecoHome.biodiversity, 60)
      : metrics.biodiversity,
    protectedShare: ecoHome ? num17(ecoHome.protectedShare) : 0,
    pollution: ecoHome ? num17(ecoHome.pollution, 30) : 30,
    colonies, exploredKnowledge: explored,
    scienceDone,
    socialPolicies: w.social && w.social.policies ? w.social.policies : {},
    identity: w.identity || {},
    diplomacyExchanges: w.diplomacy
      ? Object.values(w.diplomacy).filter((d) => d && d.exchange).length : 0,
  };
}

// Alvos determinísticos dos índices a partir das entradas + investimentos
// + programas ativos + boosts de consulta adotada. Tudo com teto.
function humanTargets17(state, h, inp, programFx, funded) {
  const inv = (area) => (h.investments[area] || 0) * (funded ? 4.2 : 2.1);
  const boost = (topic) => (h.boosts[topic] >= h.day ? 6 : 0);
  const festival = h.cultureState.festivalUntilDay >= h.day ? 7 : 0;
  const m = inp.metrics;
  const eduBuildings = inp.count(['escola']) * 9
    + inp.count(['universidade']) * 26;
  const healthBuildings = inp.count(['posto']) * 9
    + inp.count(['hospital']) * 30 + inp.count(['laboratorio_bio']) * 14
    + inp.count(['centro_social']) * 5;
  const cultureBuildings = inp.count(['museu']) * 16
    + inp.count(['cinema']) * 11 + inp.count(['estadio']) * 14
    + inp.count(['praca']) * 6 + inp.count(['parque']) * 5
    + inp.count(['parque_aquatico']) * 10
    + inp.count(['monumento_fundadores', 'torre_relogio',
      'estatua_cidade', 'arco_triunfo']) * 9;
  const automation = clamp17(inp.count(['fabrica_robotica']) * 22
    + inp.count(['centro_ia']) * 16 + inp.era * 5
    + (inp.scienceDone.includes('robotica_1') ? 10 : 0)
    + (inp.scienceDone.includes('robotica_2') ? 10 : 0)
    + (inp.scienceDone.includes('ia_1') ? 8 : 0), 0, 100);
  const sub = {
    eduQuality: clamp17(m.education * 0.55 + sat17(eduBuildings, 60) * 0.3
      + inv('educacao') + (programFx.education || 0), 0, 100),
    eduHigher: clamp17(sat17(inp.count(['universidade']) * 34
      + inp.count(['centro_ia']) * 10, 55) + inv('educacao') * 0.7, 0, 100),
    eduTechnical: clamp17(sat17(inp.count(['escola']) * 10
      + inp.count(['oficina', 'fabrica_robotica']) * 7, 55)
      + inv('trabalho') * 0.8 + (programFx.requalification || 0) * 0.5, 0, 100),
    research: clamp17(sat17(inp.count(['universidade']) * 22
      + inp.count(['centro_ia']) * 18 + inp.count(['laboratorio_bio']) * 16
      + inp.count(['centro_espacial']) * 14, 60)
      + inp.scienceDone.length * 2.2 + inv('educacao') * 0.6
      + (programFx.research || 0), 0, 100),
    exchange: clamp17(inp.diplomacyExchanges * 16 + inv('educacao') * 0.8
      + (programFx.exchange || 0), 0, 100),
    prevention: clamp17(sat17(inp.count(['posto']) * 12
      + inp.count(['saneamento']) * 14 + inp.count(['reciclagem']) * 8, 55)
      + inv('saude') * 0.9 + (programFx.prevention || 0), 0, 100),
    publicHealth: clamp17(m.sanitation * 0.45 + inp.envHealth * 0.3
      + (100 - inp.pollution) * 0.25, 0, 100),
    healthAccess: clamp17(m.health * 0.7 + sat17(healthBuildings, 70) * 0.3
      + inv('saude') * 0.6, 0, 100),
    automation,
    wageIndex: clamp17(70 + inp.avgSalary / 6
      - Math.max(0, inp.priceIndex - 100) * 0.35, 40, 220),
  };
  const education = clamp17(7 + m.education * 0.42 + sub.eduQuality * 0.3
    + sub.eduHigher * 0.16 + sub.eduTechnical * 0.12
    + boost('educacao'), 0, 100);
  const health = clamp17(7 + sub.healthAccess * 0.45 + sub.prevention * 0.25
    + sub.publicHealth * 0.3 + boost('saude')
    + (programFx.health || 0) * 0.5, 0, 100);
  const wellbeing = clamp17(health * 0.35 + m.leisure * 0.25
    + inp.satisfaction * 0.25 + inp.envHealth * 0.15
    + (programFx.wellbeing || 0), 0, 100);
  const housing = clamp17((inp.idhComponents.habitacao ?? 50) * 0.8
    + (inp.socialPolicies.habitacao_social ? 10 : 0) + boost('moradia'), 0, 100);
  const security = clamp17(8 + m.security * 0.82
    + (inp.socialPolicies.seguranca_comunitaria ? 8 : 0)
    + boost('seguranca'), 0, 100);
  const leisure = clamp17(m.leisure * 0.7 + sat17(cultureBuildings, 80) * 0.3
    + festival * 0.5, 0, 100);
  const cultureVitality = clamp17(14 + inp.cultureIndex * 0.5
    + sat17(cultureBuildings, 75) * 0.3 + inv('cultura')
    + (programFx.cultureVitality || 0) + festival + boost('cultura'), 0, 100);
  // Turismo por tipo (cultura/ecossistemas/espaço reais).
  const routeBoost = (type) => h.routes.filter((r) => r.type === type).length * 7;
  const tourismTypes = {
    cultural: clamp17((inp.cultureAreas.turismo_cultural || 0) * 0.5
      + (inp.cultureAreas.artes || 0) * 0.25 + cultureVitality * 0.25
      + routeBoost('cultural'), 0, 100),
    historico: clamp17((inp.cultureAreas.patrimonio || 0) * 0.6
      + sat17(inp.count(['monumento_fundadores', 'torre_relogio',
        'estatua_cidade', 'arco_triunfo']) * 18, 60) * 0.4
      + routeBoost('historico'), 0, 100),
    natural: clamp17(inp.biodiversity * 0.55 + inp.protectedShare * 0.7
      + inp.envHealth * 0.25 + routeBoost('natural'), 0, 100),
    espacial: clamp17(sat17(inp.count(['centro_espacial']) * 30
      + inp.colonies * 16 + inp.exploredKnowledge * 0.25, 60)
      + routeBoost('espacial'), 0, 100),
  };
  const tourism = clamp17(tourismTypes.cultural * 0.35
    + tourismTypes.historico * 0.25 + tourismTypes.natural * 0.3
    + tourismTypes.espacial * 0.1
    + inv('turismo') + (programFx.tourism || 0) + boost('turismo'), 0, 100);
  // Trabalho: profissões, automação e requalificação.
  const requalification = clamp17(18 + inv('trabalho') * 1.6
    + (programFx.requalification || 0) + sub.eduTechnical * 0.35, 0, 100);
  const profTargets = {};
  let demandWeightSum = 0;
  for (const p of HUM17_PROFESSIONS) {
    const buildingDemand = inp.count(p.buildings) * 9;
    const techDemand = p.skill === 'especializada' || p.skill === 'superior'
      ? automation * 0.35 + inp.era * 3 : 0;
    const demand = clamp17(28 + sat17(buildingDemand, 60) * 0.55
      + techDemand + (p.id === 'turismo' ? tourism * 0.18 : 0)
      + (p.id === 'cultura_criativa' ? cultureVitality * 0.15 : 0), 0, 100);
    const weight = p.base * (0.45 + demand / 90)
      * (1 - p.automation * automation / 260);
    profTargets[p.id] = { demand, weight,
      displaced: clamp17(p.automation * automation
        * (1 - requalification / 140), 0, 85),
      wage: clamp17(sub.wageIndex * p.wageMult
        * (0.85 + demand / 320), 40, 320) };
    demandWeightSum += weight;
  }
  for (const p of HUM17_PROFESSIONS) {
    profTargets[p.id].share = demandWeightSum > 0
      ? profTargets[p.id].weight / demandWeightSum * 100 : 0;
  }
  const techUnemployment = clamp17(HUM17_PROFESSIONS.reduce((s, p) =>
    s + profTargets[p.id].share / 100 * profTargets[p.id].displaced, 0)
    * (inp.population >= 30 ? 1 : 0.3), 0, 60);
  const laborQuality = clamp17(inp.employment * 0.42
    + sub.eduTechnical * 0.2 + requalification * 0.16
    + clamp17(sub.wageIndex - 40, 0, 100) * 0.12
    + (100 - techUnemployment * 2) * 0.1 + boost('trabalho')
    + (programFx.laborQuality || 0) * 0.5, 0, 100);
  const classTotal = Math.max(1, inp.classPop.baixa + inp.classPop.media
    + inp.classPop.alta);
  const housingShares = inp.population > 0 ? {
    baixa: inp.classPop.baixa / classTotal * 100,
    media: inp.classPop.media / classTotal * 100,
    alta: inp.classPop.alta / classTotal * 100,
  } : { ...h.classes };
  const mobility = clamp17(education * 0.34 + inp.employment * 0.24
    + m.transport * 0.16 + requalification * 0.14
    + (100 - h.indices.inequality) * 0.12
    + (programFx.mobility || 0) * 0.5, 0, 100);
  const inequality = clamp17(72 - mobility * 0.32 - education * 0.14
    - (inp.socialPolicies.renda_minima ? 9 : 0)
    - (inp.socialPolicies.habitacao_social ? 6 : 0)
    + Math.abs(housingShares.alta - 15) * 0.35, 5, 95);
  // Coesão: instituições comunitárias + cultura + participação. A
  // postura de crenças NÃO entra na fórmula (nenhuma privilegiada, não
  // adotar não penaliza — igualdade testada).
  const institutions = sat17(inp.count(['centro_social']) * 16
    + inp.count(['praca']) * 8 + inp.count(['museu']) * 8, 55);
  const cohesion = clamp17(38 + institutions * 0.22
    + cultureVitality * 0.2 + h.indices.participation * 0.12
    + (100 - inequality) * 0.12 + festival * 0.4
    + (programFx.cohesion || 0), 0, 100);
  const openDemands = h.participation.demands.length;
  const participation = clamp17(30 + inv('participacao') * 1.7
    + (programFx.participation || 0) + h.indices.trust * 0.22
    + boost('participacao'), 0, 100);
  const trust = clamp17(inp.satisfaction * 0.42 + participation * 0.2
    + cohesion * 0.16 + (100 - openDemands * 9) * 0.12
    + (programFx.trust || 0) * 0.5, 0, 100);
  const approval = clamp17(inp.satisfaction * 0.55 + trust * 0.3
    + wellbeing * 0.15, 0, 100);
  const development = clamp17(education * 0.18 + health * 0.18
    + mobility * 0.12 + cultureVitality * 0.10 + cohesion * 0.10
    + ((housing + security + leisure) / 3) * 0.12
    + laborQuality * 0.10 + ((participation + trust) / 2) * 0.10, 0, 100);
  const qol = clamp17((wellbeing + housing + security + leisure
    + inp.envHealth) / 5, 0, 100);
  return {
    sub, tourismTypes, profTargets, housingShares,
    indices: { education, health, wellbeing, housing, security, leisure,
      mobility, inequality, cohesion, trust, approval, participation,
      cultureVitality, tourism, laborQuality, techUnemployment,
      requalification, development, qol },
    lifeExpectancy: clamp17(52 + health * 0.36 + inp.envHealth * 0.06, 50, 92),
    institutions,
  };
}

function stepHumanDay17(state, h, inp, now) {
  h.day += 1;
  // Programas ativos: manutenção real; sem moedas, pausa (não negativiza).
  const programFx = {};
  h.programs = h.programs.filter((p) => {
    const def = hum17ProgramDef(p.kind);
    if (state.coins >= def.upkeepDay) {
      state.coins -= def.upkeepDay;
      p.paused = false;
      for (const [k, v] of Object.entries(def.fx)) {
        programFx[k] = (programFx[k] || 0) + v;
      }
      p.daysLeft -= 1;
    } else p.paused = true;
    if (p.daysLeft <= 0) {
      h.counters.programsCompleted += 1;
      if (def.id === 'intercambio_academico') h.counters.exchanges += 1;
      humanRecord17(state, h, `👥 Programa concluído: ${def.name}`,
        'Desenvolvimento humano com custo e benefício mensuráveis no painel Sociedade & cultura.', now);
      return false;
    }
    return true;
  });
  // Investimentos por área: manutenção diária agregada.
  const upkeep = Object.entries(h.investments)
    .reduce((s, [area, level]) => s + level * HUM17_AREAS[area].upkeepPerLevel, 0)
    + h.routes.length * 22;
  let funded = true;
  if (upkeep > 0) {
    if (state.coins >= upkeep) state.coins -= upkeep;
    else funded = false;
  }
  const targets = humanTargets17(state, h, inp, programFx, funded);
  for (const k of HUM17_INDEX_KEYS) {
    h.indices[k] = round2_17(approach17(h.indices[k], targets.indices[k], 0.03));
  }
  for (const k of HUM17_SUB_KEYS) {
    h.sub[k] = round2_17(approach17(h.sub[k], targets.sub[k], 0.03));
  }
  h.lifeExpectancy = round2_17(clamp17(h.lifeExpectancy
    + (targets.lifeExpectancy - h.lifeExpectancy) * 0.02, 45, 95));
  // Classes: moradia real + mobilidade social gradual (fluxo agregado,
  // conservado: sobe quem a educação/emprego alcança, sem apagar ninguém).
  const mobilityFlow = clamp17((h.indices.mobility - 45) / 9000, -0.002, 0.006);
  const classTarget = { ...targets.housingShares };
  classTarget.baixa = clamp17(classTarget.baixa - mobilityFlow * 100 * 30, 2, 96);
  classTarget.media = clamp17(classTarget.media + mobilityFlow * 100 * 22, 2, 96);
  classTarget.alta = clamp17(100 - classTarget.baixa - classTarget.media, 1, 80);
  for (const k of ['baixa', 'media', 'alta']) {
    h.classes[k] = round2_17(approach17(h.classes[k], classTarget[k], 0.008));
  }
  const classSum = h.classes.baixa + h.classes.media + h.classes.alta;
  for (const k of Object.keys(h.classes)) {
    h.classes[k] = round2_17(h.classes[k] / classSum * 100);
  }
  // Comunidades: satisfação pelas necessidades reais que cada uma cobra.
  for (const c of HUM17_COMMUNITIES) {
    const vals = c.needs.map((n) => num17(inp.needs[n], 55));
    const target = vals.reduce((a, v) => a + v, 0) / vals.length;
    h.communities[c.id] = round2_17(approach17(h.communities[c.id], target, 0.03));
  }
  // Profissões: participação/demanda/salário/deslocamento agregados.
  for (const p of HUM17_PROFESSIONS) {
    const cur = h.professions[p.id];
    const t = targets.profTargets[p.id];
    cur.share = round2_17(approach17(cur.share, t.share, 0.02));
    cur.demand = round2_17(approach17(cur.demand, t.demand, 0.03));
    cur.wage = round2_17(clamp17(cur.wage + (t.wage - cur.wage) * 0.03, 40, 320));
    cur.displaced = round2_17(approach17(cur.displaced, t.displaced, 0.03));
  }
  // Crenças: participações evoluem devagar; reconhecimento cultural
  // opcional eleva a tradição escolhida com teto, sem apagar as demais
  // e sem efeito mecânico (igualdade entre posturas).
  const beliefTarget = {};
  for (const b of HUM17_BELIEFS) {
    beliefTarget[b.id] = h.belief.stance === b.id ? 24 : 10.4;
  }
  beliefTarget.sem_tradicao = h.belief.stance === 'plural' ? 34 : 24;
  if (h.belief.stance === 'plural') {
    for (const b of HUM17_BELIEFS) beliefTarget[b.id] = 11;
  }
  for (const k of Object.keys(h.belief.shares)) {
    h.belief.shares[k] = round2_17(approach17(h.belief.shares[k],
      beliefTarget[k] ?? 10, 0.01));
  }
  const beliefSum = Object.values(h.belief.shares).reduce((a, v) => a + v, 0);
  for (const k of Object.keys(h.belief.shares)) {
    h.belief.shares[k] = round2_17(h.belief.shares[k] / beliefSum * 100);
  }
  // Turismo: visitantes e receita local limitados por hospedagem/cultura.
  for (const type of Object.keys(HUM17_TOURISM_TYPES)) {
    h.tourismState[type] = round2_17(approach17(h.tourismState[type],
      targets.tourismTypes[type], 0.03));
  }
  const hotelCap = inp.count(['hotel']) * 220 + inp.population * 0.08 + 12;
  const visitors = Math.min(hotelCap,
    (inp.population * h.indices.tourism / 100 * 0.06
    + h.indices.tourism * 0.35) * clamp17(inp.population / 100, 0, 1));
  const revenue = Math.round(visitors * (0.55 + h.indices.tourism / 220));
  h.tourismState.visitorsDay = round2_17(visitors);
  h.tourismState.revenueDay = revenue;
  h.tourismState.totalVisitors += Math.round(visitors);
  h.tourismState.totalRevenue += revenue;
  if (revenue > 0) state.coins += revenue;
  h.cultureState.heritageScore = round2_17(approach17(
    h.cultureState.heritageScore,
    (h.tourismState.historico + h.indices.cultureVitality) / 2, 0.02));
  // Ciência: educação/pesquisa geram pontos no pool existente (limitado).
  if (state.world && state.world.science) {
    const scienceDay = clamp17((h.sub.research - 35) / 60, 0, 1.2);
    state.world.science.points = clamp17(
      num17(state.world.science.points) + scienceDay, 0, 100000);
  }
  // Participação: pesquisa de opinião mensal determinística.
  if (h.day - h.participation.lastPollDay >= 30 && inp.population >= 30) {
    h.participation.lastPollDay = h.day;
    const topics = Object.keys(HUM17_TOPICS);
    const weakest = topics.reduce((a, b) =>
      (h.indices[HUM17_TOPICS[a].index] <= h.indices[HUM17_TOPICS[b].index] ? a : b));
    const support = Math.round(clamp17(88
      - h.indices[HUM17_TOPICS[weakest].index] * 0.55
      + (h.indices.trust - 50) * 0.18, 18, 92));
    const turnout = Math.round(clamp17(24 + h.indices.participation * 0.55, 15, 88));
    h.participation.polls.push({ day: h.day, topic: weakest, support, turnout });
    if (h.participation.polls.length > HUM17_LIMITS.polls) {
      h.participation.polls = h.participation.polls.slice(-HUM17_LIMITS.polls);
    }
    h.counters.pollsHeld += 1;
  }
  // Demandas comunitárias de condições reais, espaçadas e limitadas.
  if (h.day - h.participation.lastDemandDay >= HUM17_LIMITS.demandCooldownDays
      && h.participation.demands.length < HUM17_LIMITS.demandsOpen
      && inp.population >= 50) {
    const candidates = Object.entries(HUM17_TOPICS)
      .map(([topic, def]) => ({ topic, value: h.indices[def.index] }))
      .filter((c) => c.value < 46)
      .sort((a, b) => a.value - b.value);
    if (candidates.length) {
      const rng = rng17(state.citySeed || state.cityName || 'hum', h.day, 'demand');
      const chosen = candidates[Math.floor(rng() * Math.min(2, candidates.length))];
      const community = HUM17_COMMUNITIES
        .reduce((a, b) => (h.communities[a.id] <= h.communities[b.id] ? a : b));
      h.participation.lastDemandDay = h.day;
      h.participation.demands.push({
        id: `demanda-${chosen.topic}-${h.day}`, topic: chosen.topic,
        severity: Math.round(clamp17(82 - chosen.value, 25, 90)),
        day: h.day, community: community.name,
      });
      humanRecord17(state, h,
        `🗳️ Demanda comunitária: ${HUM17_TOPICS[chosen.topic].name}`,
        `${community.name} cobra melhoria (índice ${Math.round(chosen.value)}/100). Responda na aba Sociedade & cultura — ignorar corrói a confiança aos poucos, sem punição arbitrária.`, now);
    }
  }
  // Reclamações/confiança: demanda aberta antiga pesa devagar e com teto.
  const stale = h.participation.demands
    .filter((d) => h.day - d.day > 60).length;
  h.participation.complaints = clamp17(h.participation.complaints
    + stale * 0.4 - 0.2, 0, 100000);
  if (stale > 0) {
    h.indices.trust = round2_17(clamp17(h.indices.trust
      - Math.min(0.05, stale * 0.015), 0, 100));
  }
  // Civilizações simuladas: sociedade/cultura próprias evoluem com a
  // economia/tecnologia/personalidade existentes (Fase 15) e o ambiente
  // regional (Fase 16), sem duplicar os índices delas.
  for (const civ of NPC_CIVILIZATIONS) {
    const rec = h.civs[civ.id];
    const auto = state.civilizations && state.civilizations.civs
      ? state.civilizations.civs[civ.id] : null;
    const local = state.world && state.world.civs
      ? state.world.civs[civ.id] : null;
    const ecoRegion = state.ecosystems && state.ecosystems.regions
      ? Object.values(state.ecosystems.regions)
        .find((r) => r.owner === civ.id) : null;
    const society = auto && auto.society ? auto.society : {};
    const cultureBase = auto ? num17(auto.culture, 50)
      : local ? num17(local.culture, 50) : 50;
    const tech = auto ? num17(auto.technology, 40)
      : local ? num17(local.tech, 40) : 40;
    const envHealth = ecoRegion ? num17(ecoRegion.health, 60) : 60;
    const personality = auto ? auto.personality : '';
    const eduT = clamp17(num17(society.education, 45 + tech * 0.3)
      + (personality === 'cientifica' ? 8 : 0), 0, 100);
    const healthT = clamp17(num17(society.health, 45 + envHealth * 0.25)
      + (envHealth - 55) * 0.18, 0, 100);
    const cultureT = clamp17(cultureBase
      + (personality === 'diplomatica' ? 5 : 0), 0, 100);
    const tourismT = clamp17(cultureT * 0.45 + envHealth * 0.35
      + (civ.econSpec === 'cultural' ? 12 : 0), 0, 100);
    const trustT = clamp17(num17(society.satisfaction,
      auto ? num17(auto.approval, 55) : 55), 0, 100);
    const mobilityT = clamp17(eduT * 0.45
      + num17(society.employment, 68) * 0.35
      + (100 - num17(society.inequality, 48)) * 0.2, 0, 100);
    rec.education = round2_17(approach17(rec.education, eduT, 0.02));
    rec.health = round2_17(approach17(rec.health, healthT, 0.02));
    rec.culture = round2_17(approach17(rec.culture, cultureT, 0.02));
    rec.tourism = round2_17(approach17(rec.tourism, tourismT, 0.02));
    rec.trust = round2_17(approach17(rec.trust, trustT, 0.02));
    rec.mobility = round2_17(approach17(rec.mobility, mobilityT, 0.02));
    rec.development = round2_17((rec.education + rec.health + rec.culture
      + rec.mobility + rec.trust) / 5);
    // Feedback pequeno e limitado na sociedade autônoma existente.
    if (auto && auto.society) {
      auto.society.qol = clamp17(num17(auto.society.qol, 55)
        + clamp17((rec.development - 55) / 1200, -0.02, 0.02), 0, 100);
    }
  }
  if (h.day % 30 === 0) {
    h.series.push({ day: h.day,
      development: round2_17(h.indices.development),
      education: round2_17(h.indices.education),
      health: round2_17(h.indices.health),
      culture: round2_17(h.indices.cultureVitality),
      tourism: round2_17(h.indices.tourism),
      trust: round2_17(h.indices.trust),
      mobility: round2_17(h.indices.mobility) });
    if (h.series.length > HUM17_LIMITS.series) {
      h.series = h.series.slice(-HUM17_LIMITS.series);
    }
  }
  refreshHumanDerived17(state);
}

export function humanStepDays(state, days, now) {
  const h = ensureHuman(state, now);
  const total = clamp17(Math.floor(num17(days)), 0, 36500);
  if (total <= 0) return h;
  const inp = humanInputs17(state, now);
  for (let i = 0; i < total; i++) stepHumanDay17(state, h, inp, now);
  return h;
}
export function humanEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const h = ensureHuman(state, now);
  const elapsedHours = (now - (h.lastAt || now)) / 3600000;
  if (elapsedHours < 1) return [];
  const hours = Math.min(24, elapsedHours);
  h.lastAt = elapsedHours > 24 ? now : (h.lastAt || now) + hours * 3600000;
  h.hourCarry += hours;
  const days = Math.floor(h.hourCarry / 24);
  if (days <= 0) return [];
  h.hourCarry -= days * 24;
  const before = h.history.length;
  humanStepDays(state, days, now);
  return h.history.slice(before).map((e) => `👥 ${e.title}`);
}
export function humanOffline(state, offlineResult, now) {
  const h = ensureHuman(state, now);
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return [];
  const hours = (offlineResult.effectiveMs / 3600000) * 0.5;
  h.hourCarry += hours;
  const days = Math.floor(h.hourCarry / 24);
  h.lastAt = now;
  if (days <= 0) return [];
  h.hourCarry -= days * 24;
  const before = h.history.length;
  humanStepDays(state, days, now);
  return h.history.slice(before).map((e) => `👥 ${e.title}`);
}

// ---------- ações do jogador ----------
export function humanInvestmentCost(area, level) {
  const def = HUM17_AREAS[area];
  if (!def) return null;
  return Math.round(def.baseCost * Math.pow(level + 1, 1.6));
}
export function investHumanArea(state, area, now) {
  const h = ensureHuman(state, now);
  const def = HUM17_AREAS[area];
  if (!def) return { ok: false, error: 'Área social desconhecida.' };
  const level = h.investments[area] || 0;
  if (level >= HUM17_LIMITS.investmentMax) {
    return { ok: false, error: `${def.name} já está no nível máximo (${HUM17_LIMITS.investmentMax}).` };
  }
  const cost = humanInvestmentCost(area, level);
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= cost;
  h.investments[area] = level + 1;
  h.counters.investedCoins += cost;
  addLedger(state, 'social', `Investimento social: ${def.name} nível ${level + 1}`,
    -cost, 0, now);
  humanRecord17(state, h, `${def.name}: investimento nível ${level + 1}`,
    `${def.desc} Manutenção 🪙 ${def.upkeepPerLevel * (level + 1)}/dia.`, now);
  return { ok: true, area, level: level + 1, cost };
}
export function startHumanProgram(state, kind, now) {
  const h = ensureHuman(state, now);
  const def = hum17ProgramDef(kind);
  if (!def) return { ok: false, error: 'Programa social desconhecido.' };
  if (h.programs.length >= HUM17_LIMITS.programsActive) {
    return { ok: false, error: `Limite de ${HUM17_LIMITS.programsActive} programas ativos.` };
  }
  if (h.programs.some((p) => p.kind === kind)) {
    return { ok: false, error: 'Este programa já está ativo.' };
  }
  if (state.coins < def.coins) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= def.coins;
  h.counters.investedCoins += def.coins;
  const program = { id: `hum-${kind}-${h.day}-${h.programs.length}`,
    kind, daysLeft: def.days, totalDays: def.days, paused: false,
    startedDay: h.day };
  h.programs.push(program);
  addLedger(state, 'social', `Programa social: ${def.name}`, -def.coins, 0, now);
  humanRecord17(state, h, `👥 Programa iniciado: ${def.name}`,
    `${def.desc} Custo 🪙 ${def.coins} + manutenção 🪙 ${def.upkeepDay}/dia por ${def.days} dias.`, now);
  return { ok: true, program, cost: def.coins };
}
export function cancelHumanProgram(state, programId, now) {
  const h = ensureHuman(state, now);
  const before = h.programs.length;
  h.programs = h.programs.filter((p) => p.id !== programId);
  if (h.programs.length === before) {
    return { ok: false, error: 'Programa não encontrado.' };
  }
  humanRecord17(state, h, '👥 Programa social cancelado',
    'Sem reembolso do investimento inicial; a manutenção diária cessa.', now);
  return { ok: true };
}
// Postura de crenças: livre, reversível, sem custo, sem privilégio e sem
// penalidade — inclusive voltar à sociedade laica/plural.
export function setBeliefStance(state, stance, now) {
  const h = ensureHuman(state, now);
  const def = HUM17_STANCES.find((s) => s.id === stance);
  if (!def) return { ok: false, error: 'Postura desconhecida.' };
  h.belief.stance = stance;
  humanRecord17(state, h, `🕊️ Postura cultural: ${def.name}`,
    'Crenças e filosofias fictícias são opcionais e diversas; nenhuma é obrigatória ou privilegiada e não adotar nenhuma não penaliza ninguém.', now);
  return { ok: true, stance, note: def.desc };
}
export function celebrateFestival(state, now) {
  const h = ensureHuman(state, now);
  if (h.day - h.cultureState.lastFestivalDay
      < HUM17_LIMITS.festivalCooldownDays) {
    return { ok: false,
      error: `O próximo festival pode ser celebrado em ${HUM17_LIMITS.festivalCooldownDays - (h.day - h.cultureState.lastFestivalDay)} dias simulados.` };
  }
  const inp = humanInputs17(state, now);
  const cost = Math.round(2500 + inp.population * 6);
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes para o festival.' };
  state.coins -= cost;
  h.counters.investedCoins += cost;
  h.counters.festivals += 1;
  h.cultureState.festivalsHeld += 1;
  h.cultureState.lastFestivalDay = h.day;
  h.cultureState.festivalUntilDay = h.day + 30;
  const belief = hum17BeliefDef(h.belief.stance);
  const name = belief ? belief.festival : 'Festival da Cidade Plural';
  addLedger(state, 'social', `Festival: ${name}`, -cost, 0, now);
  humanRecord17(state, h, `🎪 ${name} celebrado`,
    'Música, artes, gastronomia representativa e costumes locais por 30 dias: cultura, coesão e turismo sobem de forma limitada.', now);
  return { ok: true, name, cost, untilDay: h.cultureState.festivalUntilDay };
}
export function addTourismRoute(state, type, now) {
  const h = ensureHuman(state, now);
  const def = HUM17_TOURISM_TYPES[type];
  if (!def) return { ok: false, error: 'Tipo de turismo desconhecido.' };
  if (h.routes.length >= HUM17_LIMITS.routes) {
    return { ok: false, error: `Limite de ${HUM17_LIMITS.routes} rotas turísticas.` };
  }
  if (h.routes.some((r) => r.type === type)) {
    return { ok: false, error: 'Já existe uma rota deste tipo.' };
  }
  const cost = 9000;
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes.' };
  state.coins -= cost;
  h.counters.investedCoins += cost;
  const route = { id: `rota-${type}-${h.day}`, type, createdDay: h.day };
  h.routes.push(route);
  addLedger(state, 'social', `Rota turística: ${def.name}`, -cost, 0, now);
  humanRecord17(state, h, `🧳 Rota turística criada: ${def.name}`,
    `${def.desc} Manutenção 🪙 22/dia incluída no orçamento social.`, now);
  return { ok: true, route, cost };
}
export function removeTourismRoute(state, routeId, now) {
  const h = ensureHuman(state, now);
  const before = h.routes.length;
  h.routes = h.routes.filter((r) => r.id !== routeId);
  if (h.routes.length === before) return { ok: false, error: 'Rota não encontrada.' };
  humanRecord17(state, h, '🧳 Rota turística encerrada',
    'Sem reembolso; a manutenção cessa e o atrativo volta ao nível estrutural.', now);
  return { ok: true };
}
// Consulta popular: apoio determinístico a partir do índice do tema e da
// confiança. Adotar tem custo administrativo e efeito real; recusar uma
// consulta com apoio alto corrói a confiança de forma explicada.
export function callConsultation(state, topic, now) {
  const h = ensureHuman(state, now);
  const def = HUM17_TOPICS[topic];
  if (!def) return { ok: false, error: 'Tema de consulta desconhecido.' };
  if (h.participation.consultation) {
    return { ok: false, error: 'Decida a consulta pendente antes de abrir outra.' };
  }
  const cost = 1800;
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes para a consulta.' };
  state.coins -= cost;
  h.counters.investedCoins += cost;
  const support = Math.round(clamp17(86 - h.indices[def.index] * 0.52
    + (h.indices.trust - 50) * 0.2 + h.indices.participation * 0.08, 15, 94));
  const turnout = Math.round(clamp17(22 + h.indices.participation * 0.6, 12, 90));
  h.participation.consultation = { topic, support, turnout, day: h.day };
  addLedger(state, 'social', `Consulta popular: ${def.name}`, -cost, 0, now);
  humanRecord17(state, h, `🗳️ Consulta popular aberta: ${def.name}`,
    `Apoio estimado ${support}% · participação ${turnout}% (pesquisa agregada determinística). Decida adotar ou não a política.`, now);
  return { ok: true, consultation: h.participation.consultation, cost };
}
export function decideConsultation(state, adopt, now) {
  const h = ensureHuman(state, now);
  const consultation = h.participation.consultation;
  if (!consultation) return { ok: false, error: 'Nenhuma consulta pendente.' };
  const def = HUM17_TOPICS[consultation.topic];
  h.participation.consultation = null;
  h.counters.consultations += 1;
  if (adopt) {
    const cost = 4500;
    if (state.coins < cost) {
      h.participation.consultation = consultation;
      h.counters.consultations -= 1;
      return { ok: false, error: 'Moedas insuficientes para implantar a política consultada.' };
    }
    state.coins -= cost;
    h.counters.investedCoins += cost;
    h.boosts[consultation.topic] = h.day + 90;
    h.indices.trust = round2_17(clamp17(h.indices.trust
      + (consultation.support >= 50 ? 3 : 1), 0, 100));
    addLedger(state, 'social', `Política consultada adotada: ${def.name}`,
      -cost, 0, now);
    humanRecord17(state, h, `🗳️ Política adotada após consulta: ${def.name}`,
      `Apoio ${consultation.support}%: implantação por 90 dias com efeito real no índice e confiança em alta.`, now);
    refreshHumanDerived17(state);
    return { ok: true, adopted: true, topic: consultation.topic,
      support: consultation.support, cost, untilDay: h.boosts[consultation.topic] };
  }
  const trustDelta = consultation.support >= 60 ? -3
    : consultation.support >= 50 ? -1 : 0.5;
  h.indices.trust = round2_17(clamp17(h.indices.trust + trustDelta, 0, 100));
  humanRecord17(state, h, `🗳️ Consulta não adotada: ${def.name}`,
    consultation.support >= 50
      ? `Apoio de ${consultation.support}% ignorado: confiança ${trustDelta} (consequência administrativa explicada, sem punição arbitrária).`
      : `Apoio de apenas ${consultation.support}%: não adotar foi lido como escuta da maioria.`,
    now);
  refreshHumanDerived17(state);
  return { ok: true, adopted: false, topic: consultation.topic,
    support: consultation.support, trustDelta };
}
export function respondDemand(state, demandId, option, now) {
  const h = ensureHuman(state, now);
  const demand = h.participation.demands.find((d) => d.id === demandId);
  if (!demand) return { ok: false, error: 'Demanda comunitária não encontrada.' };
  const def = HUM17_TOPICS[demand.topic];
  const options = {
    investir: { label: 'Investir na solução', cost: Math.round(1200 + demand.severity * 55),
      trust: 3.5, boostDays: 60 },
    plano: { label: 'Plano público com prazo', cost: Math.round(400 + demand.severity * 14),
      trust: 1.8, boostDays: 30 },
    dialogo: { label: 'Diálogo comunitário', cost: 0, trust: 0.8, boostDays: 0 },
  };
  const chosen = options[option];
  if (!chosen) return { ok: false, error: 'Opção de resposta inválida.' };
  if (state.coins < chosen.cost) return { ok: false, error: 'Moedas insuficientes para esta resposta.' };
  state.coins -= chosen.cost;
  h.counters.investedCoins += chosen.cost;
  h.counters.demandsResolved += 1;
  h.participation.demands = h.participation.demands
    .filter((d) => d.id !== demandId);
  h.participation.complaints = clamp17(
    h.participation.complaints - demand.severity / 4, 0, 100000);
  h.indices.trust = round2_17(clamp17(h.indices.trust + chosen.trust, 0, 100));
  if (chosen.boostDays > 0) {
    h.boosts[demand.topic] = Math.max(h.boosts[demand.topic] || -1,
      h.day + chosen.boostDays);
  }
  addLedger(state, 'social', `Demanda comunitária: ${def.name} (${chosen.label})`,
    -chosen.cost, 0, now);
  humanRecord17(state, h, `🤝 Demanda respondida: ${def.name}`,
    `${chosen.label} para ${demand.community || 'a comunidade'}: confiança +${chosen.trust}${chosen.boostDays ? ` e melhoria por ${chosen.boostDays} dias` : ''}.`, now);
  refreshHumanDerived17(state);
  return { ok: true, demand, option, cost: chosen.cost, trustDelta: chosen.trust };
}

// Identidade cultural do jogador a partir da identidade existente
// (Fase 9) + postura de crenças (Fase 17), com efeitos limitados.
function playerCulture17(state, h, inp) {
  const identity = inp.identity || {};
  const language = CIV_LANGUAGES.find((l) => l.id === identity.language);
  const tradition = CIV_TRADITIONS.find((t) => t.id === identity.tradition);
  const architecture = CIV_ARCHITECTURES
    .find((a) => a.id === identity.architecture);
  const belief = hum17BeliefDef(h.belief.stance);
  const gastronomyByTradition = {
    festivais: 'comidas de festa e feiras de rua', feiras: 'sabores de mercado e receitas de família',
    bibliotecas: 'cafés literários e doces de livraria', esporte: 'lanches de estádio e sucos do bairro',
    culinaria: 'culinária regional representativa', mutirao: 'panelas comunitárias de mutirão',
  };
  return {
    name: identity.name || `Império de ${state.cityName}`,
    language: language ? language.name : 'Aurorano',
    languageNote: 'identificador linguístico fictício do mundo do jogo',
    tradition: tradition ? tradition.name : '🎪 Festivais populares',
    architecture: architecture ? architecture.name : '🏛️ Clássica',
    festival: belief ? belief.festival : 'Festival da Cidade Plural',
    monument: inp.count(['estatua_cidade']) > 0 ? 'Estátua da Cidade'
      : inp.count(['arco_triunfo']) > 0 ? 'Arco do Triunfo'
        : inp.count(['torre_relogio']) > 0 ? 'Torre do Relógio'
          : inp.count(['monumento_fundadores']) > 0 ? 'Monumento aos Fundadores'
            : 'Praça central (monumento futuro)',
    gastronomy: gastronomyByTradition[identity.tradition]
      || 'sabores locais representativos',
    arts: (inp.cultureAreas.artes || 0) >= 40
      ? 'artes visuais com museus e cinemas ativos' : 'artes em formação nos bairros',
    music: (inp.cultureAreas.musica || 0) >= 40
      ? 'música ao vivo em praças e estádios' : 'música comunitária em praças',
    customs: tradition ? tradition.desc : 'encontros de bairro e festas locais',
    heritageScore: h.cultureState.heritageScore,
    beliefStance: h.belief.stance,
    beliefName: belief ? belief.name : '🕊️ Sociedade laica e plural',
    institutions: belief ? belief.institution
      : 'Casas de cultura e centros comunitários plurais',
  };
}

export function humanPanel(state, now) {
  const h = ensureHuman(state, now);
  const inp = humanInputs17(state, now);
  let groups = [];
  try {
    groups = populationGroups(state, inp.stats || computeStats(state, now));
  } catch { groups = []; }
  const workforce = inp.stats ? inp.stats.workforce : 0;
  const professions = HUM17_PROFESSIONS.map((p) => {
    const rec = h.professions[p.id];
    return { ...p, ...rec,
      workers: Math.round(workforce * rec.share / 100),
      displacedWorkers: Math.round(workforce * rec.share / 100
        * rec.displaced / 100) };
  });
  const civs = NPC_CIVILIZATIONS.map((civ) => {
    const culture = HUM17_CIV_CULTURES[civ.id];
    const language = CIV_LANGUAGES.find((l) => l.id === civ.language);
    const tradition = CIV_TRADITIONS.find((t) => t.id === civ.tradition);
    const architecture = CIV_ARCHITECTURES
      .find((a) => a.id === civ.architecture);
    const belief = hum17BeliefDef(culture.belief);
    return { id: civ.id, name: civ.name, emoji: civ.emoji,
      capital: civ.capital, simulated: true, color: culture.color,
      symbol: culture.symbol, language: language ? language.name : civ.language,
      tradition: tradition ? tradition.name : civ.tradition,
      architecture: architecture ? architecture.name : civ.architecture,
      festival: culture.festival, monument: culture.monument,
      gastronomy: culture.gastronomy, arts: culture.arts,
      music: culture.music, customs: culture.customs,
      heritage: culture.heritage,
      beliefName: belief ? belief.name : '🕊️ Plural',
      beliefNote: 'tradição fictícia reconhecida culturalmente, sem privilégio; sociedade plural',
      ...h.civs[civ.id] };
  });
  const causes = [];
  const i = h.indices;
  if (i.education < 45) causes.push('Educação baixa: escolas/universidades e formação técnica limitam produtividade e inovação.');
  if (i.health < 45) causes.push('Saúde frágil: cobertura, prevenção ou ambiente (poluição/água) pressionam a expectativa de vida.');
  if (i.techUnemployment > 10) causes.push(`Desemprego tecnológico em ${Math.round(i.techUnemployment)}%: automação substitui atividades — requalificação converte em profissões novas.`);
  if (i.mobility < 45) causes.push('Mobilidade social baixa: educação, emprego e transporte não alcançam todas as classes.');
  if (i.trust < 45) causes.push('Confiança baixa: demandas sem resposta e serviços fracos pesam na aprovação.');
  if (i.tourism >= 55) causes.push('Turismo forte: cultura, patrimônio, natureza e espaço atraem visitantes e receita local.');
  if (i.development >= 65) causes.push('Desenvolvimento humano alto: educação, saúde, cultura e participação se reforçam.');
  if (!causes.length) causes.push('Sociedade em equilíbrio gradual: índices acompanham economia, política, tecnologia e ambiente.');
  return {
    day: h.day, year: Math.floor(h.day / 360) + 1,
    indices: { ...i }, sub: { ...h.sub },
    lifeExpectancy: h.lifeExpectancy,
    developmentFormula: 'Educação 18% + Saúde 18% + Mobilidade 12% + Cultura 10% + Coesão 10% + Habitação/Segurança/Lazer 12% + Trabalho 10% + Participação/Confiança 10%',
    idh: inp.idh, idhComponents: inp.idhComponents,
    classes: { ...h.classes }, groups,
    communities: HUM17_COMMUNITIES.map((c) => ({ ...c,
      satisfaction: round2_17(h.communities[c.id]) })),
    professions, automation: h.sub.automation,
    culture: playerCulture17(state, h, inp),
    cultureAreas: inp.cultureAreas, cultureIndex: inp.cultureIndex,
    beliefs: { stance: h.belief.stance, shares: { ...h.belief.shares },
      stances: HUM17_STANCES, catalog: HUM17_BELIEFS,
      note: 'Crenças/filosofias fictícias e diversas: opcionais, sem obrigatoriedade, sem privilégio e sem penalidade para quem não adota nenhuma. A sociedade laica/plural é o padrão.' },
    investments: Object.values(HUM17_AREAS).map((def) => ({ ...def,
      level: h.investments[def.id] || 0,
      nextCost: (h.investments[def.id] || 0) >= HUM17_LIMITS.investmentMax
        ? null : humanInvestmentCost(def.id, h.investments[def.id] || 0),
      upkeepDay: def.upkeepPerLevel * (h.investments[def.id] || 0) })),
    programs: h.programs.map((p) => ({ ...p, def: hum17ProgramDef(p.kind) })),
    programCatalog: HUM17_PROGRAMS,
    participation: { polls: [...h.participation.polls].reverse(),
      demands: h.participation.demands.map((d) => ({ ...d,
        topicName: HUM17_TOPICS[d.topic].name,
        ageDays: h.day - d.day })),
      consultation: h.participation.consultation
        ? { ...h.participation.consultation,
            topicName: HUM17_TOPICS[h.participation.consultation.topic].name }
        : null,
      complaints: Math.round(h.participation.complaints),
      topics: HUM17_TOPICS },
    tourism: { types: Object.entries(HUM17_TOURISM_TYPES).map(([id, def]) => ({
        id, ...def, index: round2_17(h.tourismState[id]),
        hasRoute: h.routes.some((r) => r.type === id) })),
      visitorsDay: h.tourismState.visitorsDay,
      revenueDay: h.tourismState.revenueDay,
      totalVisitors: h.tourismState.totalVisitors,
      totalRevenue: h.tourismState.totalRevenue,
      routes: h.routes },
    festival: { lastDay: h.cultureState.lastFestivalDay,
      untilDay: h.cultureState.festivalUntilDay,
      held: h.cultureState.festivalsHeld,
      nextInDays: Math.max(0, HUM17_LIMITS.festivalCooldownDays
        - (h.day - h.cultureState.lastFestivalDay)) },
    civs, causes, series: h.series,
    history: [...h.history].reverse(), counters: h.counters,
    derived: h.derivedCache,
    honestyNote: 'Sociedade agregada por regras determinísticas '
      + '(espelho offline): grupos, profissões e índices — nunca '
      + 'habitante a habitante. Civilizações são simuladas, crenças são '
      + 'fictícias/opcionais e hoje há ~zero jogadores reais; com '
      + 'servidor, a fonte autoritativa é /api/human-development.',
  };
}
export function humanMetric(state, metric, now) {
  const h = ensureHuman(state, now);
  if (metric === 'hum17Programs') return h.counters.programsCompleted;
  if (metric === 'hum17Development') return Math.floor(h.indices.development);
  if (metric === 'hum17Consultations') return h.counters.consultations
    + h.counters.demandsResolved;
  if (metric === 'hum17Tourism') return Math.floor(h.indices.tourism);
  return 0;
}
