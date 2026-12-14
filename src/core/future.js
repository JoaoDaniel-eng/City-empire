// City Empire — Fase 18: tecnologias do futuro e transformação das
// civilizações (espelho offline).
//
// Evolui os sistemas EXISTENTES sem duplicar: a ciência/eras (Fase 9), o
// assistente/automação determinística (Fase 8), espaço/colônias (Fase 13),
// energia/classificação cósmica (Fase 14), civilizações autônomas (Fase
// 15), ecossistemas (Fase 16) e sociedade/trabalho (Fase 17) alimentam uma
// progressão tecnológica gradual: 8 ramos de pesquisa em 5 patamares,
// sistemas implantáveis (robótica por setor, biotecnologia fictícia e
// abstrata, computação, energia futura, indústria automatizada/circular,
// transporte por progressão e distritos tecnológicos), IA avançada por
// regras com recomendações explicadas e 5 novas eras civilizacionais além
// da Era Futurista Avançada — sem apagar nenhuma era anterior.
//
// Princípios inegociáveis:
//  - determinístico por regras (sem API externa, sem Math.random no tick);
//  - AGREGADO (índices, setores, redes) — nunca robô/habitante a habitante;
//  - a IA NUNCA retira o controle estratégico: recomenda com motivos e só
//    executa sozinha rotinas operacionais pré-aprovadas pelo jogador,
//    dentro de teto/reserva/domínios que ele liga e pode desligar a
//    qualquer momento; pesquisa, implantação, era e política exigem o
//    toque do jogador; nunca gasta gemas nem dinheiro real;
//  - biotecnologia é FICTÍCIA e abstrata (índices de agricultura,
//    recuperação ambiental, medicina, alimentos, habitats e materiais) —
//    nenhuma instrução real, nenhum detalhe laboratorial;
//  - energia/computação têm custo energético real e falta proporcional
//    (sem colapso); indústria circular conserva recursos (saída menor que
//    a entrada); robótica desloca trabalho e a requalificação compensa;
//  - save v3 aditivo: state.future (migração testada); offline dentro do
//    teto de 8h; nada destrói cidade nem rouba progresso; era alcançada
//    nunca regride.
// Quando há servidor, a fonte autoritativa é o mundo vivo
// (/api/future-technologies); este espelho é rotulado como
// offline/simulado. ~Zero jogadores reais declarado na interface.
import { computeStats, addLedger } from './sim.js';
import {
  ensureWorld, worldMetrics, worldRecordHistory, WORLD_ERAS,
  NPC_CIVILIZATIONS,
} from './world.js';

const clamp18 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num18 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round18 = (v) => Math.round(v * 100) / 100;
const approach18 = (current, target, rate) => clamp18(
  current + (clamp18(target, 0, 100) - current) * clamp18(rate, 0, 1), 0, 100);
function hash18(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

// ---------- catálogos orientados a dados ----------
export const FUTURE18_LIMITS = { researchActive: 3, branchMax: 5,
  systemMax: 5, series: 36, history: 60, recommendations: 8,
  aiHistory: 60 };
export const FUTURE18_BRANCHES = {
  ia: { id: 'ia', name: '🤖 Inteligência artificial avançada', minEra: 3,
    requiresProject: 'ia_1', baseCoins: 90000, baseScience: 180, baseDays: 45,
    buildings: ['centro_ia', 'torre_telecom'],
    tiers: ['Assistentes administrativos', 'Planejamento urbano assistido',
      'Gestão econômica inteligente', 'Administração de colônias',
      'Cognição civilizacional supervisionada'],
    desc: 'Assistentes, planejamento, economia, logística e colônias — sempre sob comando humano.' },
  robotica: { id: 'robotica', name: '🦾 Robótica', minEra: 3,
    requiresProject: 'robotica_1', baseCoins: 80000, baseScience: 160,
    baseDays: 42, buildings: ['fabrica_robotica'],
    tiers: ['Robôs industriais', 'Robôs de construção e agricultura',
      'Transporte e mineração autônomos', 'Serviços públicos e manutenção',
      'Robótica planetária integrada'],
    desc: 'Produtividade por setor com custo, energia e impacto no trabalho.' },
  biotecnologia: { id: 'biotecnologia', name: '🧬 Biotecnologia fictícia',
    minEra: 4, requiresProject: 'biotec_1', baseCoins: 85000,
    baseScience: 170, baseDays: 48, buildings: ['laboratorio_bio'],
    tiers: ['Agricultura regenerativa abstrata', 'Recuperação ambiental guiada',
      'Medicina preventiva avançada', 'Alimentos e habitats vivos',
      'Materiais biológicos civilizacionais'],
    desc: 'Aplicações fictícias e abstratas: agricultura, ambiente, medicina, alimentos, habitats e materiais.' },
  computacao: { id: 'computacao', name: '💻 Computação avançada', minEra: 2,
    requiresProject: 'computacao_1', baseCoins: 70000, baseScience: 150,
    baseDays: 40, buildings: ['torre_telecom', 'centro_ia'],
    tiers: ['Centros de processamento', 'Redes de dados municipais',
      'Computação distribuída', 'Automação administrativa',
      'Malha computacional planetária'],
    desc: 'Processamento, redes e dados com custo energético e benefício econômico.' },
  energia: { id: 'energia', name: '⚡ Energia futura', minEra: 4,
    requiresProject: 'energia_1', baseCoins: 110000, baseScience: 200,
    baseDays: 55, buildings: ['usina_fusao', 'usina_solar'],
    tiers: ['Redes inteligentes', 'Armazenamento avançado',
      'Fusão compacta fictícia', 'Energia orbital integrada',
      'Distribuição automatizada planetária'],
    desc: 'Fusão, armazenamento, redes inteligentes e orbital sobre a economia energética da Fase 14.' },
  industria: { id: 'industria', name: '🏭 Indústria transformada', minEra: 3,
    requiresProject: 'robotica_1', baseCoins: 95000, baseScience: 175,
    baseDays: 50, buildings: ['fabrica_robotica', 'siderurgica'],
    tiers: ['Fábricas automatizadas', 'Cadeias circulares',
      'Manufatura de precisão', 'Indústria orbital integrada',
      'Síntese e reciclagem civilizacional'],
    desc: 'Cadeias complexas planetárias/interestelares com conservação de recursos.' },
  transporte: { id: 'transporte', name: '🚄 Transporte avançado', minEra: 3,
    requiresProject: 'engenharia_2', baseCoins: 90000, baseScience: 165,
    baseDays: 48, buildings: ['terminal_onibus', 'centro_distribuicao'],
    tiers: ['Redes automatizadas', 'Alta velocidade continental',
      'Transporte orbital', 'Logística interplanetária',
      'Corredores interestelares fictícios'],
    desc: 'Progressão respeitada: urbano → continental → orbital → interplanetário → interestelar fictício.' },
  urbanismo: { id: 'urbanismo', name: '🌆 Cidades do futuro', minEra: 2,
    requiresProject: null, baseCoins: 65000, baseScience: 140, baseDays: 38,
    buildings: ['torre_residencial', 'condominio'],
    tiers: ['Edifícios inteligentes', 'Distritos tecnológicos',
      'Infraestrutura adaptativa', 'Ambiente urbano integrado',
      'Arquitetura civilizacional viva'],
    desc: 'Transformação visual gradual: arquitetura futurista, distritos e ambiente integrado (clássico opcional).' },
};
export const future18BranchDef = (id) => FUTURE18_BRANCHES[id] || null;

// Sistemas implantáveis por nível (0–5). `energy` é demanda diária futura,
// `upkeep` moedas/dia por nível, `prod` contribuição de produtividade.
const sys18 = (id, branch, minLevel, name, desc, extra = {}) => ({
  id, branch, minLevel, name, desc, baseCoins: 60000, energy: 6, upkeep: 90,
  prod: 1, ...extra,
});
export const FUTURE18_SYSTEMS = [
  // Robótica por setor (produtividade × custo × energia × trabalho)
  sys18('rob_industria', 'robotica', 1, '🦾 Robótica industrial',
    'Linhas autônomas nas fábricas.', { displaced: 0.8, prod: 2.2, energy: 10 }),
  sys18('rob_construcao', 'robotica', 2, '🏗️ Robótica de construção',
    'Obras assistidas e manutenção predial.', { displaced: 0.35, prod: 1.4 }),
  sys18('rob_agricultura', 'robotica', 2, '🌾 Robótica agrícola',
    'Plantio e colheita assistidos.', { displaced: 0.55, prod: 1.5 }),
  sys18('rob_transporte', 'robotica', 3, '🚚 Robótica de transporte',
    'Frotas e armazéns autônomos.', { displaced: 0.65, prod: 1.6, energy: 8 }),
  sys18('rob_mineracao', 'robotica', 3, '⛏️ Robótica de mineração',
    'Extração remota supervisionada.', { displaced: 0.6, prod: 1.7, energy: 9 }),
  sys18('rob_servicos', 'robotica', 4, '🏛️ Robótica de serviços públicos',
    'Atendimento e limpeza urbana assistidos.', { displaced: 0.2, prod: 1.1 }),
  sys18('rob_pesquisa', 'robotica', 4, '🔬 Robótica de pesquisa',
    'Laboratórios automatizados abstratos.', { displaced: 0.05, prod: 1.3, energy: 8 }),
  sys18('rob_manutencao', 'robotica', 5, '🔧 Robótica de manutenção',
    'Reparo preventivo de infraestrutura.', { displaced: 0.3, prod: 1.5 }),
  // Biotecnologia fictícia/abstrata
  sys18('bio_agricultura', 'biotecnologia', 1, '🌱 Agricultura regenerativa',
    'Solos e cultivos resilientes (abstrato).', { env: 1.6, food: 2 }),
  sys18('bio_recuperacao', 'biotecnologia', 2, '🌿 Recuperação ambiental',
    'Ecossistemas restaurados em escala.', { env: 2.4 }),
  sys18('bio_medicina', 'biotecnologia', 3, '🩺 Medicina preventiva avançada',
    'Saúde populacional agregada.', { health: 2.2 }),
  sys18('bio_alimentos', 'biotecnologia', 3, '🍽️ Alimentos cultivados fictícios',
    'Produção alimentar controlada e abstrata.', { food: 3, env: 0.8 }),
  sys18('bio_habitats', 'biotecnologia', 4, '🏠 Habitats vivos',
    'Moradias que respiram e se autorregulam (ficção).', { health: 1.2, env: 1.2 }),
  sys18('bio_materiais', 'biotecnologia', 5, '🧱 Materiais biológicos',
    'Materiais renováveis de fronteira (abstrato).', { prod: 1.6, env: 1 }),
  // Computação avançada (custo energético explícito)
  sys18('comp_centros', 'computacao', 1, '🖥️ Centros de processamento',
    'Capacidade de cálculo municipal.', { energy: 14, prod: 1.4 }),
  sys18('comp_redes', 'computacao', 2, '🕸️ Redes de dados',
    'Cidade conectada e serviços digitais.', { energy: 8, prod: 1.2 }),
  sys18('comp_distribuida', 'computacao', 3, '🌐 Computação distribuída',
    'Cálculo espalhado por distritos e colônias.', { energy: 12, prod: 1.7 }),
  sys18('comp_administrativa', 'computacao', 4, '🗂️ Automação administrativa',
    'Burocracia assistida, decisão humana.', { energy: 7, prod: 1.5 }),
  sys18('comp_malha', 'computacao', 5, '💠 Malha computacional planetária',
    'Infraestrutura de IA civilizacional.', { energy: 20, prod: 2.2 }),
  // Energia futura (integra a Fase 14)
  sys18('ene_rede_inteligente', 'energia', 1, '🔌 Rede inteligente',
    'Perdas menores e demanda equilibrada.', { energy: -8, supply: 18 }),
  sys18('ene_armazenamento', 'energia', 2, '🔋 Armazenamento avançado',
    'Reserva energética de longa duração.', { supply: 10, storage: 2500 }),
  sys18('ene_fusao', 'energia', 3, '🌟 Fusão compacta fictícia',
    'Geração limpa de fronteira do jogo.', { supply: 90, baseCoins: 160000 }),
  sys18('ene_orbital', 'energia', 4, '☀️ Energia orbital integrada',
    'Coletores orbitais ligados à rede.', { supply: 70, baseCoins: 140000 }),
  sys18('ene_distribuicao', 'energia', 5, '🤖 Distribuição automatizada',
    'Energia roteada por regras auditáveis.', { energy: -12, supply: 35 }),
  // Indústria transformada
  sys18('ind_fabricas', 'industria', 1, '🏭 Fábricas automatizadas',
    'Produção contínua supervisionada.', { prod: 2.4, energy: 12, displaced: 0.5 }),
  sys18('ind_circular', 'industria', 2, '♻️ Cadeias circulares',
    'Resíduo vira entrada: conservação de recursos.', { circular: 2.4, prod: 1.2 }),
  sys18('ind_precisao', 'industria', 3, '🧩 Manufatura de precisão',
    'Componentes avançados em escala.', { prod: 2, energy: 10 }),
  sys18('ind_orbital', 'industria', 4, '🛰️ Indústria orbital integrada',
    'Cadeia planetária + orbital.', { prod: 2.2, energy: 14, needsColony: true }),
  sys18('ind_sintese', 'industria', 5, '⚗️ Síntese e reciclagem total',
    'Quase nada se perde (ficção agregada).', { circular: 3, prod: 1.8, energy: 12 }),
  // Transporte por progressão
  sys18('tra_redes', 'transporte', 1, '🚌 Redes automatizadas',
    'Transporte urbano coordenado.', { prod: 1.2 }),
  sys18('tra_alta_velocidade', 'transporte', 2, '🚄 Alta velocidade continental',
    'Cidades ligadas em horas.', { prod: 1.6, energy: 10 }),
  sys18('tra_orbital', 'transporte', 3, '🛗 Transporte orbital',
    'Carga e passageiros à órbita.', { prod: 1.8, energy: 14, needsColony: true }),
  sys18('tra_interplanetario', 'transporte', 4, '🪐 Logística interplanetária',
    'Rotas regulares entre colônias.', { prod: 2, energy: 16, needsColony: true }),
  sys18('tra_interestelar', 'transporte', 5, '✨ Corredores interestelares fictícios',
    'Ligações lentas entre sistemas (ficção).',
    { prod: 2.4, energy: 22, needsDistantColony: true }),
  // Cidades/visual
  sys18('urb_edificios', 'urbanismo', 1, '🏙️ Edifícios inteligentes',
    'Fachadas e sistemas que respondem ao clima.', { visual: 1.6 }),
  sys18('urb_distritos', 'urbanismo', 2, '🌆 Distritos tecnológicos',
    'Bairros de pesquisa e inovação.', { visual: 2, prod: 1 }),
  sys18('urb_infraestrutura', 'urbanismo', 3, '🛣️ Infraestrutura adaptativa',
    'Ruas, água e energia que se ajustam.', { visual: 1.8 }),
  sys18('urb_ambiente', 'urbanismo', 4, '🌳 Ambiente urbano integrado',
    'Verde, água e cidade em um sistema só.', { visual: 2, env: 1.4 }),
  sys18('urb_arquitetura', 'urbanismo', 5, '🌌 Arquitetura civilizacional viva',
    'Identidade visual de era extremamente avançada.', { visual: 2.6 }),
];
export const future18SystemDef = (id) =>
  FUTURE18_SYSTEMS.find((s) => s.id === id) || null;

export const FUTURE18_AI_DOMAINS = {
  administrativo: { name: '🗂️ Assistentes administrativos',
    desc: 'Organiza filas, documentos e prazos; você aprova.' },
  planejamento: { name: '🗺️ Planejamento urbano automatizado',
    desc: 'Propõe distritos e usos do solo com motivos.' },
  economia: { name: '📈 Gestão econômica inteligente',
    desc: 'Tendências, preços e orçamento explicados.' },
  industria: { name: '🏭 Automação industrial assistida',
    desc: 'Gargalos e cadeias produtivas sob supervisão.' },
  colonias: { name: '🪐 Administração de colônias',
    desc: 'Suprimento e prioridades coloniais recomendados.' },
  tendencias: { name: '🔭 Análise de tendências',
    desc: 'Sinais fracos de economia, sociedade e tecnologia.' },
  previsoes: { name: '🌦️ Previsões econômicas',
    desc: 'Projeções determinísticas com incerteza declarada.' },
  logistica: { name: '🧭 Otimização logística',
    desc: 'Rotas e estoques equilibrados por regras.' },
};
export const FUTURE18_AI_PRIORITIES = {
  equilibrio: '⚖️ Equilíbrio', crescimento: '📈 Crescimento',
  qualidade: '😊 Qualidade de vida', sustentabilidade: '🌿 Sustentabilidade',
  inovacao: '🚀 Inovação', fiscal: '💰 Equilíbrio fiscal',
  trabalho: '💼 Transição justa do trabalho',
};

// Novas eras além das 9 existentes (índices 9–13). Identidade visual,
// construções, tecnologias, recursos, necessidades, desafios e
// oportunidades próprios; eras anteriores continuam existindo.
export const FUTURE18_ERAS = [
  { index: 9, id: 'cognicao_distribuida', name: 'Era da Cognição Distribuída',
    emoji: '💠', req: { worldEra: 8, branchTotal: 10, techIndex: 30, systems: 5 },
    desc: 'Assistentes e redes de dados coordenam a civilização sob comando humano.',
    identity: 'Cidades conectadas, distritos de pesquisa e serviços digitais universais.',
    constructions: ['Distritos tecnológicos', 'Centros de processamento', 'Edifícios inteligentes'],
    technologies: ['IA administrativa', 'Computação distribuída', 'Redes automatizadas'],
    resources: ['Dados municipais', 'Componentes tecnológicos', 'Energia de rede'],
    needs: ['Privacidade e governança de dados', 'Energia para computação', 'Requalificação digital'],
    challenges: ['Desemprego tecnológico inicial', 'Demanda energética de centros de dados'],
    opportunities: ['Produtividade administrativa', 'Previsões econômicas melhores'],
    palette: { skyTop: '#1d2a6e', skyMid: '#5a6fd6', skyBot: '#c9d4f5',
      groundA: '#4a9e6b', groundB: '#418f60', window: 'rgba(120,240,255,0.95)',
      accent: '#66d9e8' } },
  { index: 10, id: 'robotica_planetaria', name: 'Era da Robótica Planetária',
    emoji: '🦾', req: { worldEra: 8, branchTotal: 16, techIndex: 45, systems: 10,
      branch: ['robotica', 3] },
    desc: 'Robôs em indústria, construção, agricultura, transporte, mineração e serviços.',
    identity: 'Frotas autônomas supervisionadas e oficinas de manutenção em cada distrito.',
    constructions: ['Fábricas automatizadas', 'Depósitos robóticos', 'Distritos de manutenção'],
    technologies: ['Robótica por setor', 'Manufatura de precisão', 'Alta velocidade continental'],
    resources: ['Componentes', 'Materiais avançados', 'Energia industrial'],
    needs: ['Requalificação em massa', 'Manutenção e peças', 'Transição justa'],
    challenges: ['Deslocamento de profissões expostas', 'Custo energético da automação'],
    opportunities: ['Produtividade alta', 'Trabalho perigoso reduzido'],
    palette: { skyTop: '#16265e', skyMid: '#4a5fc0', skyBot: '#bccbf2',
      groundA: '#459a68', groundB: '#3b8a5c', window: 'rgba(255,214,120,0.95)',
      accent: '#ffd43b' } },
  { index: 11, id: 'regeneracao_biotecnologica',
    name: 'Era da Regeneração Biotecnológica', emoji: '🧬',
    req: { worldEra: 8, branchTotal: 22, techIndex: 58, systems: 16,
      branch: ['biotecnologia', 3] },
    desc: 'Biotecnologia fictícia e abstrata regenera ambiente, alimentos e habitats.',
    identity: 'Cidades-jardim, habitats vivos e agricultura regenerativa.',
    constructions: ['Habitats vivos', 'Distritos verdes integrados', 'Centros de recuperação ambiental'],
    technologies: ['Recuperação ambiental guiada', 'Medicina preventiva avançada', 'Cadeias circulares'],
    resources: ['Recursos biológicos fictícios', 'Alimentos cultivados', 'Materiais renováveis'],
    needs: ['Governança ética fictícia', 'Monitoramento ambiental', 'Educação científica'],
    challenges: ['Equilibrar produção e ecossistemas', 'Custos de monitoramento'],
    opportunities: ['Saúde e expectativa de vida', 'Biodiversidade recuperada'],
    palette: { skyTop: '#123f5e', skyMid: '#3a8fb7', skyBot: '#c8f0e4',
      groundA: '#3fae6a', groundB: '#359e5e', window: 'rgba(160,255,200,0.95)',
      accent: '#69db7c' } },
  { index: 12, id: 'energia_estelar', name: 'Era da Energia Estelar',
    emoji: '🌟', req: { worldEra: 8, branchTotal: 28, techIndex: 70, systems: 22,
      branch: ['energia', 4], colonies: 1 },
    desc: 'Fusão fictícia, energia orbital e distribuição automatizada sustentam colônias.',
    identity: 'Redes luminosas planetárias e portos orbitais integrados.',
    constructions: ['Usinas de fusão compacta', 'Portos orbitais', 'Distritos energéticos'],
    technologies: ['Energia orbital integrada', 'Logística interplanetária', 'Indústria orbital'],
    resources: ['Recursos energéticos', 'Energia orbital', 'Materiais de construção espacial'],
    needs: ['Segurança energética', 'Armazenamento', 'Coordenação interplanetária'],
    challenges: ['Demanda de colônias distantes', 'Manutenção orbital cara'],
    opportunities: ['Energia abundante e limpa', 'Economia interplanetária madura'],
    palette: { skyTop: '#0f1e52', skyMid: '#3d4fa8', skyBot: '#f2dfba',
      groundA: '#3d9968', groundB: '#34885c', window: 'rgba(255,190,90,0.98)',
      accent: '#ffa94d' } },
  { index: 13, id: 'harmonia_transplanetaria',
    name: 'Era da Harmonia Transplanetária', emoji: '♾️',
    req: { worldEra: 8, branchTotal: 34, techIndex: 82, systems: 28,
      branch: ['ia', 5] },
    desc: 'Civilização extremamente avançada: IA supervisionada, robótica, biotecnologia abstrata, energia estelar e cidades vivas em vários mundos.',
    identity: 'Arquitetura civilizacional viva, distritos tecnológicos e ambiente integrado.',
    constructions: ['Arquitetura viva', 'Malha computacional planetária', 'Corredores interestelares fictícios'],
    technologies: ['Cognição supervisionada', 'Síntese e reciclagem total', 'Distribuição automatizada'],
    resources: ['Materiais científicos', 'Energia estelar', 'Conhecimento compartilhado'],
    needs: ['Propósito e cultura', 'Governança multiplanetária', 'Preservação do legado'],
    challenges: ['Complexidade sistêmica', 'Não perder o controle humano'],
    opportunities: ['Pós-escassez parcial', 'Legado civilizacional completo'],
    palette: { skyTop: '#0a1440', skyMid: '#2f3f96', skyBot: '#d8c9f5',
      groundA: '#37956a', groundB: '#2e845e', window: 'rgba(200,180,255,0.98)',
      accent: '#b197fc' } },
];

const FUTURE18_INDEX_KEYS = ['techIndex', 'ai', 'robotics', 'biotech',
  'computing', 'energyFuture', 'industryFuture', 'transportFuture',
  'urbanFuture', 'automation', 'productivity', 'circularity',
  'visualTransformation', 'laborDisplacement', 'requalificationNeed',
  'forecastConfidence'];

function neutralFutureDerived18() {
  return { satisfaction: 0, productivity: 0, research: 0, maintenance: 0,
    trade: 0, env: 0, idh: 0, tourism: 0 };
}
function defaultFuture18() {
  return {
    day: 0, hourCarry: 0, lastAt: 0, highestEra: 8, visualMode: 'automatico',
    branches: Object.fromEntries(Object.keys(FUTURE18_BRANCHES)
      .map((id) => [id, 0])),
    research: [], systems: Object.fromEntries(FUTURE18_SYSTEMS
      .map((s) => [s.id, 0])),
    indices: Object.fromEntries(FUTURE18_INDEX_KEYS.map((k) => [k,
      k === 'laborDisplacement' ? 2 : 12])),
    energy: { supply: 20, demand: 8, losses: 2, storage: 500,
      storageCap: 2000, shortageFactor: 1, net: 10 },
    labor: { displacedShare: 0, requalifiedShare: 0, trainingLevel: 0,
      transitionFund: 0 },
    ai: { enabled: false, priority: 'equilibrio', dailyCap: 20000,
      reserve: 50000, maxOperationalCost: 8000,
      domains: Object.fromEntries(Object.keys(FUTURE18_AI_DOMAINS)
        .map((id) => [id, true])),
      spentWindow: { day: -1, spent: 0 }, history: [], lastRunDay: -10000 },
    recommendations: [], dismissed: {}, boosts: {},
    civs: {}, series: [], history: [],
    counters: { researchCompleted: 0, systemsDeployed: 0,
      recommendationsAccepted: 0, recommendationsDismissed: 0,
      automationRuns: 0, automationActions: 0, investedCoins: 0,
      convertedRaw: 0, convertedGoods: 0, erasAdvanced: 0,
      trainingInvestments: 0 },
    derivedCache: neutralFutureDerived18(),
  };
}

export function ensureFuture(state, now) {
  if (state.future && state.future._v18 === 1 && state.future.indices) {
    return state.future;
  }
  ensureWorld(state, now);
  const fresh = !state.future || typeof state.future !== 'object';
  if (fresh) state.future = {};
  const base = defaultFuture18();
  const f = state.future;
  f.day = Math.max(0, Math.floor(num18(f.day)));
  f.hourCarry = clamp18(num18(f.hourCarry), 0, 23.99);
  f.lastAt = num18(f.lastAt, now || state.lastTick || 0);
  f.highestEra = clamp18(Math.floor(num18(f.highestEra, 8)), 8, 13);
  f.visualMode = ['automatico', 'classico', 'futurista'].includes(f.visualMode)
    ? f.visualMode : 'automatico';
  f.branches = f.branches && typeof f.branches === 'object' ? f.branches : {};
  for (const id of Object.keys(FUTURE18_BRANCHES)) {
    f.branches[id] = clamp18(Math.floor(num18(f.branches[id])),
      0, FUTURE18_LIMITS.branchMax);
  }
  f.research = (Array.isArray(f.research) ? f.research : [])
    .filter((r) => r && FUTURE18_BRANCHES[r.branch]
      && r.targetLevel > f.branches[r.branch])
    .slice(0, FUTURE18_LIMITS.researchActive).map((r) => ({
      branch: r.branch,
      targetLevel: clamp18(Math.floor(num18(r.targetLevel, 1)), 1, 5),
      daysLeft: clamp18(num18(r.daysLeft), 0, 3650),
      totalDays: clamp18(num18(r.totalDays, 45), 1, 3650),
      paused: !!r.paused,
      startedDay: Math.max(0, Math.floor(num18(r.startedDay))),
    }));
  f.systems = f.systems && typeof f.systems === 'object' ? f.systems : {};
  for (const def of FUTURE18_SYSTEMS) {
    // Sistema implantado nunca some por save adulterado do ramo: o nível
    // fica, mas o efeito é limitado pelo ramo no cálculo de índices.
    f.systems[def.id] = clamp18(Math.floor(num18(f.systems[def.id])),
      0, FUTURE18_LIMITS.systemMax);
  }
  f.indices = f.indices && typeof f.indices === 'object' ? f.indices : {};
  for (const k of FUTURE18_INDEX_KEYS) {
    f.indices[k] = clamp18(num18(f.indices[k], base.indices[k]), 0, 100);
  }
  const en = f.energy && typeof f.energy === 'object' ? f.energy : {};
  f.energy = {
    supply: clamp18(num18(en.supply, 20), 0, 1e9),
    demand: clamp18(num18(en.demand, 8), 0, 1e9),
    losses: clamp18(num18(en.losses, 2), 0, 1e9),
    storage: clamp18(num18(en.storage, 500), 0, 1e9),
    storageCap: clamp18(num18(en.storageCap, 2000), 100, 1e9),
    shortageFactor: clamp18(num18(en.shortageFactor, 1), 0.35, 1),
    net: clamp18(num18(en.net, 10), -1e9, 1e9),
  };
  const lab = f.labor && typeof f.labor === 'object' ? f.labor : {};
  f.labor = {
    displacedShare: clamp18(num18(lab.displacedShare), 0, 80),
    requalifiedShare: clamp18(num18(lab.requalifiedShare), 0, 100),
    trainingLevel: clamp18(Math.floor(num18(lab.trainingLevel)), 0, 10),
    transitionFund: clamp18(num18(lab.transitionFund), 0, 1e12),
  };
  const ai = f.ai && typeof f.ai === 'object' ? f.ai : {};
  f.ai = {
    enabled: !!ai.enabled,
    priority: FUTURE18_AI_PRIORITIES[ai.priority] ? ai.priority : 'equilibrio',
    dailyCap: clamp18(Math.floor(num18(ai.dailyCap, 20000)), 0, 10000000),
    reserve: clamp18(Math.floor(num18(ai.reserve, 50000)), 0, 100000000),
    maxOperationalCost: clamp18(
      Math.floor(num18(ai.maxOperationalCost, 8000)), 0, 1000000),
    domains: Object.fromEntries(Object.keys(FUTURE18_AI_DOMAINS).map((id) => [
      id, !(ai.domains && ai.domains[id] === false)])),
    spentWindow: { day: Math.floor(num18(ai.spentWindow
      && ai.spentWindow.day, -1)),
      spent: clamp18(num18(ai.spentWindow && ai.spentWindow.spent), 0, 1e12) },
    history: (Array.isArray(ai.history) ? ai.history : [])
      .filter((x) => x && typeof x.title === 'string')
      .slice(-FUTURE18_LIMITS.aiHistory),
    lastRunDay: Math.floor(num18(ai.lastRunDay, -10000)),
  };
  f.recommendations = (Array.isArray(f.recommendations)
    ? f.recommendations : [])
    .filter((r) => r && typeof r.id === 'string' && typeof r.title === 'string')
    .slice(0, FUTURE18_LIMITS.recommendations);
  f.dismissed = f.dismissed && typeof f.dismissed === 'object'
    ? f.dismissed : {};
  f.boosts = f.boosts && typeof f.boosts === 'object' ? f.boosts : {};
  for (const k of Object.keys(f.boosts)) {
    f.boosts[k] = Math.floor(num18(f.boosts[k], -1));
    if (f.boosts[k] < f.day - 365) delete f.boosts[k];
  }
  f.civs = f.civs && typeof f.civs === 'object' ? f.civs : {};
  for (const civ of NPC_CIVILIZATIONS) {
    const raw = f.civs[civ.id] && typeof f.civs[civ.id] === 'object'
      ? f.civs[civ.id] : {};
    const seedTech = 18 + hash18(civ.id) * 30;
    f.civs[civ.id] = {
      techIndex: clamp18(num18(raw.techIndex, seedTech), 0, 100),
      ai: clamp18(num18(raw.ai, seedTech * 0.8), 0, 100),
      robotics: clamp18(num18(raw.robotics, seedTech * 0.7), 0, 100),
      biotech: clamp18(num18(raw.biotech, seedTech * 0.6), 0, 100),
      energyFuture: clamp18(num18(raw.energyFuture, seedTech * 0.65), 0, 100),
      eraIndex: clamp18(Math.floor(num18(raw.eraIndex, 8)), 8, 13),
      laborDisplacement: clamp18(num18(raw.laborDisplacement, 3), 0, 80),
      automation: clamp18(num18(raw.automation, seedTech * 0.75), 0, 100),
      circularity: clamp18(num18(raw.circularity, 20), 0, 100),
      visualTransformation: clamp18(
        num18(raw.visualTransformation, seedTech * 0.6), 0, 100),
    };
  }
  f.series = (Array.isArray(f.series) ? f.series : [])
    .filter((s) => s && Number.isFinite(Number(s.techIndex)))
    .slice(-FUTURE18_LIMITS.series).map((s) => ({
      day: Math.max(0, Math.floor(num18(s.day))),
      techIndex: clamp18(num18(s.techIndex), 0, 100),
      ai: clamp18(num18(s.ai), 0, 100),
      robotics: clamp18(num18(s.robotics), 0, 100),
      energyFuture: clamp18(num18(s.energyFuture), 0, 100),
      laborDisplacement: clamp18(num18(s.laborDisplacement), 0, 100),
    }));
  f.history = (Array.isArray(f.history) ? f.history : [])
    .filter((x) => x && typeof x.title === 'string')
    .slice(-FUTURE18_LIMITS.history);
  f.counters = { ...base.counters,
    ...(f.counters && typeof f.counters === 'object' ? f.counters : {}) };
  for (const k of Object.keys(f.counters)) {
    f.counters[k] = clamp18(num18(f.counters[k]), 0, 1e12);
  }
  f.derivedCache = f.derivedCache && typeof f.derivedCache === 'object'
    ? f.derivedCache : neutralFutureDerived18();
  f._v18 = 1;
  refreshFutureDerived18(state);
  return f;
}

function refreshFutureDerived18(state) {
  const f = state.future;
  if (!f || !f.indices) return neutralFutureDerived18();
  const i = f.indices;
  const shortage = 1 - (f.energy ? f.energy.shortageFactor : 1);
  f.derivedCache = {
    satisfaction: round18(clamp18((i.urbanFuture - 35) / 28
      + (i.biotech - 35) / 45 - i.laborDisplacement / 18
      - shortage * 2, -2.5, 3)),
    productivity: round18(clamp18((i.techIndex - 25) / 1600
      + i.automation / 2600 - shortage * 0.025, -0.02, 0.05)),
    research: round18(clamp18((i.ai + i.computing - 60) / 2200, 0, 0.05)),
    maintenance: round18(clamp18(-i.robotics / 2600
      + i.computing / 4200, -0.03, 0.02)),
    trade: round18(clamp18((i.transportFuture - 30) / 1800, -0.01, 0.04)),
    env: round18(clamp18((i.biotech - 35) / 16
      + (i.circularity - 30) / 30, -2, 4)),
    idh: round18(clamp18((i.biotech + i.urbanFuture - 80) / 28
      - i.laborDisplacement / 22, -2, 4)),
    tourism: round18(clamp18((i.visualTransformation - 35) / 2000,
      -0.01, 0.03)),
  };
  return f.derivedCache;
}

function futureRecord18(state, f, title, detail, now) {
  f.history.push({ day: f.day, title: String(title).slice(0, 120),
    detail: String(detail || '').slice(0, 240) });
  if (f.history.length > FUTURE18_LIMITS.history) {
    f.history = f.history.slice(-FUTURE18_LIMITS.history);
  }
  worldRecordHistory(state, 'tecnologia', title, detail, now);
}

function futureInputs18(state, now) {
  const metrics = worldMetrics(state, now);
  let stats = null;
  try { stats = computeStats(state, now || state.lastTick || 0); }
  catch { stats = null; }
  const byType = metrics.byType || {};
  const count = (types) => types.reduce((s, t) => s + (byType[t] || 0), 0);
  const w = state.world || {};
  const cosmos = state.cosmos || {};
  const space = state.space || {};
  const human = state.human || {};
  const ecoHome = state.ecosystems && state.ecosystems.regions
    ? state.ecosystems.regions.vale_central : null;
  return {
    metrics, stats, byType, count,
    population: metrics.population,
    era: Math.max(metrics.era || 0, Math.min(8, num18(w.eraIndex))),
    satisfaction: metrics.satisfaction,
    employment: metrics.employment,
    scienceDone: w.science && Array.isArray(w.science.done)
      ? w.science.done : [],
    sciencePoints: w.science ? num18(w.science.points) : 0,
    researchRate: metrics.researchRatePerHour || 0,
    colonies: Array.isArray(space.colonies) ? space.colonies.length : 0,
    distantColonies: Array.isArray(cosmos.distantColonies)
      ? cosmos.distantColonies.length : 0,
    cosmosEnergy: cosmos.energy || {},
    cosmosSources: cosmos.energySources || {},
    cosmosBuilt: cosmos.built || {},
    cosmosResources: cosmos.resources || {},
    discoveries: cosmos.discoveries && Array.isArray(cosmos.discoveries.done)
      ? cosmos.discoveries.done : [],
    envHealth: ecoHome ? num18(ecoHome.health, 60) : 60,
    biodiversity: ecoHome ? num18(ecoHome.biodiversity, 60)
      : metrics.biodiversity,
    humanIndices: human.indices || {},
    humanAutomation: human.sub ? num18(human.sub.automation) : 0,
    cashFlow: stats && stats.finance ? num18(stats.finance.net) : 0,
  };
}

function branchTotal18(f) {
  return Object.values(f.branches).reduce((a, v) => a + v, 0);
}
function systemsTotal18(f) {
  return Object.values(f.systems).reduce((a, v) => a + v, 0);
}
function systemSums18(f) {
  const sums = { prod: 0, energyDemand: 0, supply: 0, storage: 0,
    upkeep: 0, displaced: 0, env: 0, health: 0, food: 0, circular: 0,
    visual: 0, byBranch: {} };
  for (const def of FUTURE18_SYSTEMS) {
    const level = f.systems[def.id] || 0;
    if (!level) continue;
    // Efeito limitado pelo ramo pesquisado (save adulterado não fura).
    const eff = Math.min(level, 1 + (f.branches[def.branch] || 0));
    sums.prod += (def.prod || 0) * eff;
    sums.energyDemand += Math.max(0, def.energy || 0) * eff;
    if ((def.energy || 0) < 0) sums.supply += -(def.energy) * eff;
    sums.supply += (def.supply || 0) * eff;
    sums.storage += (def.storage || 0) * eff;
    sums.upkeep += (def.upkeep || 0) * level;
    sums.displaced += (def.displaced || 0) * eff;
    sums.env += (def.env || 0) * eff;
    sums.health += (def.health || 0) * eff;
    sums.food += (def.food || 0) * eff;
    sums.circular += (def.circular || 0) * eff;
    sums.visual += (def.visual || 0) * eff;
    sums.byBranch[def.branch] = (sums.byBranch[def.branch] || 0) + eff;
  }
  return sums;
}

export function futureResearchCost(branchId, currentLevel) {
  const def = FUTURE18_BRANCHES[branchId];
  if (!def) return null;
  const level = clamp18(Math.floor(num18(currentLevel)), 0, 5);
  return {
    coins: Math.round(def.baseCoins * (1 + level * 1.7)),
    science: Math.round(def.baseScience * (1 + level * 0.9)),
    days: Math.round(def.baseDays * (1 + level * 0.55)),
    upkeepDay: Math.round(140 * (1 + level)),
  };
}
export function futureSystemCost(systemId, currentLevel) {
  const def = future18SystemDef(systemId);
  if (!def) return null;
  const level = clamp18(Math.floor(num18(currentLevel)), 0, 5);
  const materials = {};
  if (level >= 1) materials.componentes = 2 * level;
  if (level >= 3) materials.materiais_avancados = 2 * (level - 2);
  if (def.branch === 'biotecnologia' && level >= 2) {
    materials.biologicos = 2 * (level - 1);
  }
  if (def.branch === 'energia' && level >= 2) {
    materials.energeticos = 2 * (level - 1);
  }
  return { coins: Math.round(def.baseCoins * (1 + level * 1.6)),
    materials, upkeepDay: Math.round((def.upkeep || 90) * (level + 1)) };
}

function stockOf18(state, key) {
  if (key === 'raw' || key === 'goods') {
    return num18(state.stock && state.stock[key]);
  }
  const cosmos = state.cosmos && state.cosmos.resources;
  if (cosmos && key in cosmos) return num18(cosmos[key]);
  const stocks = state.world && state.world.stocks;
  return num18(stocks && stocks[key]);
}
function addStock18(state, key, delta) {
  if (key === 'raw' || key === 'goods') {
    state.stock = state.stock || { raw: 0, goods: 0 };
    state.stock[key] = Math.max(0, num18(state.stock[key]) + delta);
    return;
  }
  if (state.cosmos && state.cosmos.resources
      && key in state.cosmos.resources) {
    state.cosmos.resources[key] = Math.max(0,
      num18(state.cosmos.resources[key]) + delta);
    return;
  }
  ensureWorld(state, state.lastTick || 0);
  state.world.stocks[key] = clamp18(
    num18(state.world.stocks[key]) + delta, 0, 1000000);
}
const MATERIAL_LABELS18 = { componentes: '🧩 Componentes tecnológicos',
  materiais_avancados: '🧱 Materiais avançados',
  biologicos: '🧬 Recursos biológicos fictícios',
  energeticos: '🔋 Recursos energéticos', raw: '🪵 Matéria-prima',
  goods: '📦 Produtos' };

// Alvos determinísticos dos índices a partir de ramos/sistemas/entradas.
function futureTargets18(state, f, inp, sums, fundedRatio) {
  const b = f.branches;
  const branchScore = (id) => (b[id] || 0) * 16
    + Math.min(20, (sums.byBranch[id] || 0) * 2.2)
    + Math.min(12, inp.count(FUTURE18_BRANCHES[id].buildings) * 3);
  const aiBoost = f.boosts.dados >= f.day ? 4 : 0;
  const targets = {
    ai: branchScore('ia') + Math.min(10, inp.count(['centro_ia']) * 4) + aiBoost,
    robotics: branchScore('robotica'),
    biotech: branchScore('biotecnologia') + sums.env * 1.2 + sums.health,
    computing: branchScore('computacao') + aiBoost,
    energyFuture: branchScore('energia')
      + Math.min(18, sums.supply / 14)
      + Math.min(10, Object.values(inp.cosmosSources)
        .reduce((a, v) => a + num18(v), 0) * 1.5),
    industryFuture: branchScore('industria') + sums.circular * 1.5,
    transportFuture: branchScore('transporte')
      + Math.min(10, inp.colonies * 3 + inp.distantColonies * 5),
    urbanFuture: branchScore('urbanismo') + sums.visual * 1.6,
  };
  for (const k of Object.keys(targets)) {
    targets[k] = clamp18(8 + targets[k] * (0.55 + 0.45 * fundedRatio), 0, 100);
  }
  targets.automation = clamp18((targets.robotics * 0.45
    + targets.ai * 0.3 + targets.computing * 0.25
    + inp.humanAutomation * 0.15), 0, 100);
  targets.productivity = clamp18(30 + sums.prod * 1.15
    + branchTotal18(f) * 0.9 - (1 - f.energy.shortageFactor) * 22, 0, 100);
  targets.circularity = clamp18(18 + sums.circular * 6
    + (b.industria || 0) * 7, 0, 100);
  targets.visualTransformation = clamp18(10 + sums.visual * 5.2
    + (b.urbanismo || 0) * 9
    + Math.max(0, f.highestEra - 8) * 7, 0, 100);
  const requal = clamp18(num18(inp.humanIndices.requalification, 35)
    + f.labor.trainingLevel * 7, 0, 100);
  targets.laborDisplacement = clamp18(sums.displaced * 2.1
    + Math.max(0, targets.automation - 35) * 0.22
    - requal * 0.16, 0, 65);
  targets.requalificationNeed = clamp18(targets.laborDisplacement * 1.5
    + Math.max(0, 55 - requal) * 0.4, 0, 100);
  targets.forecastConfidence = clamp18(35 + targets.ai * 0.35
    + targets.computing * 0.25
    + Math.min(12, f.series.length), 0, 96);
  targets.techIndex = clamp18(
    (targets.ai + targets.robotics + targets.biotech + targets.computing
      + targets.energyFuture + targets.industryFuture
      + targets.transportFuture + targets.urbanFuture) / 8
    + branchTotal18(f) * 0.55 + inp.scienceDone.length * 0.35, 0, 100);
  return targets;
}

function futureEnergy18(state, f, inp, sums) {
  const cosmosProd = num18(inp.cosmosEnergy.productionDay);
  const cosmosCons = num18(inp.cosmosEnergy.consumptionDay);
  const supply = 20 + cosmosProd + sums.supply
    + inp.count(['usina_fusao']) * 60 + inp.count(['usina_solar']) * 8;
  const demand = 8 + cosmosCons + sums.energyDemand
    + inp.colonies * 6 + inp.distantColonies * 18
    + f.research.length * 3;
  const lossRate = clamp18(0.12 - (f.branches.energia || 0) * 0.014
    - ((f.systems.ene_rede_inteligente || 0) * 0.008), 0.02, 0.12);
  const losses = supply * lossRate;
  const storageCap = 2000 + sums.storage
    + num18(inp.cosmosEnergy.capacity) * 0.25;
  const net = supply - losses - demand;
  const shortageFactor = demand <= 0 ? 1 : clamp18(
    (supply - losses + f.energy.storage / 30) / demand, 0.35, 1);
  return { supply: round18(supply), demand: round18(demand),
    losses: round18(losses), lossRate: round18(lossRate),
    storageCap: Math.round(storageCap), net: round18(net),
    shortageFactor: round18(shortageFactor) };
}

export function futureEraCheck(state, now) {
  const f = ensureFuture(state, now);
  const inp = futureInputs18(state, now);
  const next = FUTURE18_ERAS.find((e) => e.index === f.highestEra + 1)
    || null;
  if (!next) {
    return { current: FUTURE18_ERAS[FUTURE18_ERAS.length - 1], next: null,
      conditions: [], ready: false };
  }
  const req = next.req;
  const conditions = [
    { key: 'worldEra', label: '🌌 Era existente alcançada',
      current: inp.era, target: req.worldEra,
      currentLabel: WORLD_ERAS[inp.era] ? WORLD_ERAS[inp.era].name : inp.era,
      targetLabel: WORLD_ERAS[req.worldEra].name },
    { key: 'branchTotal', label: '🔬 Patamares de pesquisa do futuro',
      current: branchTotal18(f), target: req.branchTotal },
    { key: 'techIndex', label: '📈 Índice tecnológico composto',
      current: Math.floor(f.indices.techIndex), target: req.techIndex },
    { key: 'systems', label: '🏗️ Níveis de sistemas implantados',
      current: systemsTotal18(f), target: req.systems },
  ];
  if (req.branch) {
    conditions.push({ key: 'branch',
      label: `${FUTURE18_BRANCHES[req.branch[0]].name} (patamar)`,
      current: f.branches[req.branch[0]] || 0, target: req.branch[1] });
  }
  if (req.colonies) {
    conditions.push({ key: 'colonies', label: '🪐 Colônias extraterrestres',
      current: inp.colonies, target: req.colonies });
  }
  for (const c of conditions) c.ok = c.current >= c.target;
  const current = f.highestEra >= 9
    ? FUTURE18_ERAS.find((e) => e.index === f.highestEra)
    : { index: inp.era, ...(WORLD_ERAS[inp.era] || WORLD_ERAS[0]),
        future: false };
  return { current, next, conditions,
    ready: conditions.every((c) => c.ok) };
}

export function advanceFutureEra(state, now) {
  const f = ensureFuture(state, now);
  const check = futureEraCheck(state, now);
  if (!check.next) {
    return { ok: false, error: 'Sua civilização já está na era mais avançada.' };
  }
  if (!check.ready) {
    const missing = check.conditions.filter((c) => !c.ok)
      .map((c) => `${c.label}: ${c.current}/${c.target}`).join(' · ');
    return { ok: false,
      error: `Ainda faltam condições para a ${check.next.name}: ${missing}. `
        + 'Progressão gradual: pesquisa, investimento, recursos e desenvolvimento científico juntos.' };
  }
  f.highestEra = check.next.index;
  if (state.world) {
    state.world.eraIndex = Math.max(num18(state.world.eraIndex),
      check.next.index);
  }
  f.counters.erasAdvanced += 1;
  futureRecord18(state, f,
    `${check.next.emoji} Nova era: ${check.next.name}`,
    `${check.next.desc} Identidade: ${check.next.identity}`, now);
  addLedger(state, 'era', `Nova era do futuro: ${check.next.name}`, 0, 0, now);
  refreshFutureDerived18(state);
  return { ok: true, era: check.next };
}

export function startFutureResearch(state, branchId, now) {
  const f = ensureFuture(state, now);
  const def = FUTURE18_BRANCHES[branchId];
  if (!def) return { ok: false, error: 'Ramo tecnológico desconhecido.' };
  const level = f.branches[branchId] || 0;
  if (level >= FUTURE18_LIMITS.branchMax) {
    return { ok: false, error: `${def.name} já está no patamar máximo.` };
  }
  if (f.research.some((r) => r.branch === branchId)) {
    return { ok: false, error: `Já há pesquisa em andamento em ${def.name}.` };
  }
  if (f.research.length >= FUTURE18_LIMITS.researchActive) {
    return { ok: false,
      error: `Limite de ${FUTURE18_LIMITS.researchActive} pesquisas simultâneas (progressão gradual).` };
  }
  const inp = futureInputs18(state, now);
  const eraReq = def.minEra + Math.floor(level / 2);
  if (inp.era < eraReq) {
    return { ok: false,
      error: `Requer ${WORLD_ERAS[eraReq].name} (você está na ${WORLD_ERAS[inp.era].name}).` };
  }
  if (def.requiresProject && level === 0
      && !inp.scienceDone.includes(def.requiresProject)) {
    return { ok: false,
      error: `Requer o projeto científico existente "${def.requiresProject}" concluído (árvore da Fase 9).` };
  }
  const cost = futureResearchCost(branchId, level);
  if (state.coins < cost.coins) {
    return { ok: false,
      error: `Moedas insuficientes: 🪙 ${Math.floor(state.coins)}/${cost.coins}.` };
  }
  if (inp.sciencePoints < cost.science) {
    return { ok: false,
      error: `Pontos de pesquisa insuficientes: ${Math.floor(inp.sciencePoints)}/${cost.science} (pool existente da Fase 9).` };
  }
  state.coins -= cost.coins;
  state.world.science.points = Math.max(0,
    num18(state.world.science.points) - cost.science);
  f.counters.investedCoins += cost.coins;
  const project = { branch: branchId, targetLevel: level + 1,
    daysLeft: cost.days, totalDays: cost.days, paused: false,
    startedDay: f.day };
  f.research.push(project);
  addLedger(state, 'science',
    `Pesquisa do futuro: ${def.name} → ${def.tiers[level]}`,
    -cost.coins, 0, now);
  futureRecord18(state, f, `🔬 Pesquisa iniciada: ${def.tiers[level]}`,
    `${def.name}, patamar ${level + 1}/5 em ~${cost.days} dias simulados.`, now);
  return { ok: true, project, cost };
}

export function cancelFutureResearch(state, branchId, now) {
  const f = ensureFuture(state, now);
  const idx = f.research.findIndex((r) => r.branch === branchId);
  if (idx < 0) return { ok: false, error: 'Pesquisa não encontrada.' };
  const [removed] = f.research.splice(idx, 1);
  return { ok: true, removed,
    note: 'Cancelada: moedas/pontos já investidos não voltam; patamares concluídos ficam.' };
}

export function deployFutureSystem(state, systemId, now) {
  const f = ensureFuture(state, now);
  const def = future18SystemDef(systemId);
  if (!def) return { ok: false, error: 'Sistema desconhecido.' };
  const level = f.systems[systemId] || 0;
  if (level >= FUTURE18_LIMITS.systemMax) {
    return { ok: false, error: `${def.name} já está no nível máximo.` };
  }
  const branchLevel = f.branches[def.branch] || 0;
  if (branchLevel < def.minLevel) {
    return { ok: false,
      error: `Requer ${FUTURE18_BRANCHES[def.branch].name} patamar ${def.minLevel} (você: ${branchLevel}). Pesquise antes de implantar.` };
  }
  const inp = futureInputs18(state, now);
  if (def.needsColony && inp.colonies < 1) {
    return { ok: false,
      error: 'Requer ao menos 1 colônia extraterrestre (Fase 13).' };
  }
  if (def.needsDistantColony && inp.distantColonies < 1) {
    return { ok: false,
      error: 'Requer ao menos 1 colônia interestelar (Fase 14) — progressão respeitada.' };
  }
  const cost = futureSystemCost(systemId, level);
  if (state.coins < cost.coins) {
    return { ok: false,
      error: `Moedas insuficientes: 🪙 ${Math.floor(state.coins)}/${cost.coins}.` };
  }
  for (const [key, qty] of Object.entries(cost.materials)) {
    if (stockOf18(state, key) < qty) {
      return { ok: false,
        error: `Material insuficiente: ${MATERIAL_LABELS18[key] || key} (precisa ${qty}, tem ${Math.floor(stockOf18(state, key))}).` };
    }
  }
  state.coins -= cost.coins;
  for (const [key, qty] of Object.entries(cost.materials)) {
    addStock18(state, key, -qty);
  }
  f.systems[systemId] = level + 1;
  f.counters.systemsDeployed += 1;
  f.counters.investedCoins += cost.coins;
  addLedger(state, 'future', `Sistema do futuro: ${def.name} nível ${level + 1}`,
    -cost.coins, 0, now);
  futureRecord18(state, f, `${def.name} nível ${level + 1}`,
    `${def.desc} Energia/dia: ${def.energy || 0}; manutenção 🪙 ${cost.upkeepDay}/dia.`,
    now);
  return { ok: true, system: def, level: level + 1, cost };
}

export function investFutureWorkforce(state, now) {
  const f = ensureFuture(state, now);
  if (f.labor.trainingLevel >= 10) {
    return { ok: false, error: 'Programa de requalificação no nível máximo.' };
  }
  const cost = 25000 * (f.labor.trainingLevel + 1);
  if (state.coins < cost) {
    return { ok: false, error: `Moedas insuficientes: 🪙 ${Math.floor(state.coins)}/${cost}.` };
  }
  state.coins -= cost;
  f.labor.trainingLevel += 1;
  f.labor.transitionFund += cost;
  f.counters.trainingInvestments += 1;
  f.counters.investedCoins += cost;
  addLedger(state, 'future',
    `Requalificação para a automação nível ${f.labor.trainingLevel}`,
    -cost, 0, now);
  futureRecord18(state, f, '💼 Transição justa financiada',
    'Formação para profissões criadas pela automação (ligado à Fase 17).', now);
  return { ok: true, cost, trainingLevel: f.labor.trainingLevel };
}

export function setFutureVisualMode(state, mode, now) {
  const f = ensureFuture(state, now);
  if (!['automatico', 'classico', 'futurista'].includes(mode)) {
    return { ok: false, error: 'Modo visual desconhecido.' };
  }
  f.visualMode = mode;
  return { ok: true, visualMode: mode,
    note: mode === 'classico'
      ? 'Visual clássico: paleta original, sem sobreposições futuristas.'
      : 'Visual gradual conforme a tecnologia/era.' };
}

// Visual para o render: paleta + intensidade de sobreposição. Clássico
// devolve null (render mantém o visual original das eras existentes).
export function futureVisual(state) {
  const f = state && state.future;
  if (!f || f.visualMode === 'classico') return null;
  const eraIndex = clamp18(Math.floor(num18(f.highestEra, 8)), 8, 13);
  const transformation = f.indices
    ? clamp18(num18(f.indices.visualTransformation), 0, 100) : 0;
  if (f.visualMode !== 'futurista' && eraIndex < 9 && transformation < 35) {
    return null;
  }
  const era = FUTURE18_ERAS.find((e) => e.index === Math.max(9, eraIndex))
    || FUTURE18_ERAS[0];
  return { eraIndex, palette: era.palette, accent: era.palette.accent,
    intensity: clamp18(0.25 + transformation / 130
      + Math.max(0, eraIndex - 8) * 0.12, 0, 1),
    districtLevel: f.systems ? (f.systems.urb_distritos || 0) : 0,
    smartBuildings: f.systems ? (f.systems.urb_edificios || 0) : 0,
    automatedTransport: f.systems ? (f.systems.tra_redes || 0) : 0 };
}

export function setFutureAiControls(state, patch, now) {
  const f = ensureFuture(state, now);
  const ai = f.ai;
  const p = patch || {};
  if (p.enabled !== undefined) ai.enabled = !!p.enabled;
  if (p.priority !== undefined) {
    if (!FUTURE18_AI_PRIORITIES[p.priority]) {
      return { ok: false, error: 'Prioridade de IA desconhecida.' };
    }
    ai.priority = p.priority;
  }
  if (p.dailyCap !== undefined) {
    ai.dailyCap = clamp18(Math.floor(num18(p.dailyCap)), 0, 10000000);
  }
  if (p.reserve !== undefined) {
    ai.reserve = clamp18(Math.floor(num18(p.reserve)), 0, 100000000);
  }
  if (p.maxOperationalCost !== undefined) {
    ai.maxOperationalCost = clamp18(
      Math.floor(num18(p.maxOperationalCost)), 0, 1000000);
  }
  if (p.domains && typeof p.domains === 'object') {
    for (const [id, v] of Object.entries(p.domains)) {
      if (FUTURE18_AI_DOMAINS[id]) ai.domains[id] = !!v;
    }
  }
  futureRecord18(state, f,
    `🤖 IA avançada ${ai.enabled ? 'ligada' : 'desligada'} pelo jogador`,
    `Prioridade ${FUTURE18_AI_PRIORITIES[ai.priority]}; teto operacional 🪙 ${ai.dailyCap}/dia, reserva 🪙 ${ai.reserve}. Estratégia continua humana.`,
    now);
  return { ok: true, ai: { ...ai, domains: { ...ai.domains } } };
}

function aiHistory18(f, title, detail) {
  f.ai.history.push({ day: f.day, title: String(title).slice(0, 120),
    detail: String(detail || '').slice(0, 240) });
  if (f.ai.history.length > FUTURE18_LIMITS.aiHistory) {
    f.ai.history = f.ai.history.slice(-FUTURE18_LIMITS.aiHistory);
  }
}

// Recomendações determinísticas com motivos. NUNCA executam sozinhas:
// aceitar é um toque do jogador (estratégia humana).
export function refreshFutureRecommendations(state, now) {
  const f = ensureFuture(state, now);
  const inp = futureInputs18(state, now);
  const sums = systemSums18(f);
  const recs = [];
  const add = (rec) => {
    if (f.dismissed[rec.id] > f.day) return;
    recs.push({ strategic: true, risk: 'baixo', ...rec });
  };
  const priorityWeight = { inovacao: 1.5, sustentabilidade: 1.2,
    trabalho: 1.3, fiscal: 0.8, crescimento: 1.2, qualidade: 1.1,
    equilibrio: 1 }[f.ai.priority] || 1;
  // Ramo mais atrasado pesquisável.
  const branches = Object.values(FUTURE18_BRANCHES)
    .filter((def) => (f.branches[def.id] || 0) < 5
      && !f.research.some((r) => r.branch === def.id))
    .sort((a, b) => (f.branches[a.id] - f.branches[b.id])
      || a.id.localeCompare(b.id));
  if (branches.length && f.ai.domains.administrativo) {
    const def = branches[0];
    const level = f.branches[def.id] || 0;
    const cost = futureResearchCost(def.id, level);
    add({ id: `pesquisa-${def.id}-${level}`, domain: 'administrativo',
      title: `Pesquisar ${def.tiers[level]}`,
      reason: `${def.name} está no patamar ${level}/5, o mais atrasado; índice tecnológico em ${Math.round(f.indices.techIndex)}.`,
      effect: `Abre sistemas de ${def.name.toLowerCase()} e aproxima a próxima era.`,
      costCoins: cost.coins, costScience: cost.science,
      action: { kind: 'research', branch: def.id },
      score: Math.round(60 * priorityWeight) });
  }
  if (f.energy.shortageFactor < 0.92 && f.ai.domains.economia) {
    add({ id: `energia-${f.systems.ene_rede_inteligente || 0}`,
      domain: 'economia', title: 'Reforçar a rede de energia futura',
      reason: `Oferta ${Math.round(f.energy.supply)} vs demanda ${Math.round(f.energy.demand)} (fator ${Math.round(f.energy.shortageFactor * 100)}%): computação/robótica estão limitadas.`,
      effect: 'Rede inteligente/armazenamento reduzem perdas e a falta proporcional.',
      action: { kind: 'system',
        system: (f.branches.energia || 0) >= 2
          ? 'ene_armazenamento' : 'ene_rede_inteligente' },
      score: 92, risk: 'médio' });
  }
  if (f.indices.laborDisplacement > 12 && f.ai.domains.economia) {
    add({ id: `trabalho-${f.labor.trainingLevel}`, domain: 'economia',
      title: 'Financiar requalificação para a automação',
      reason: `Deslocamento tecnológico em ${Math.round(f.indices.laborDisplacement)}% e necessidade de requalificação em ${Math.round(f.indices.requalificationNeed)}.`,
      effect: 'Transição justa: profissões expostas viram profissões qualificadas (Fase 17).',
      action: { kind: 'workforce' }, score: 88 });
  }
  if ((f.branches.robotica || 0) >= 1
      && (f.systems.rob_industria || 0) < 3 && f.ai.domains.industria) {
    add({ id: `rob-industria-${f.systems.rob_industria || 0}`,
      domain: 'industria', title: 'Expandir robótica industrial',
      reason: `Produtividade futura em ${Math.round(f.indices.productivity)}; indústria é o setor de maior ganho por energia.`,
      effect: 'Mais produção com custo energético e impacto no trabalho declarados.',
      action: { kind: 'system', system: 'rob_industria' }, score: 70 });
  }
  if (inp.envHealth < 55 && (f.branches.biotecnologia || 0) >= 2
      && f.ai.domains.tendencias) {
    add({ id: `bio-recuperacao-${f.systems.bio_recuperacao || 0}`,
      domain: 'tendencias', title: 'Recuperação ambiental biotecnológica',
      reason: `Saúde do ecossistema local em ${Math.round(inp.envHealth)} e biodiversidade em ${Math.round(inp.biodiversity)}.`,
      effect: 'Biotecnologia fictícia/abstrata apoia os ecossistemas da Fase 16.',
      action: { kind: 'system', system: 'bio_recuperacao' }, score: 76 });
  }
  if (inp.colonies > 0 && (f.branches.ia || 0) >= 2
      && f.ai.domains.colonias) {
    add({ id: `colonias-${inp.colonies}`, domain: 'colonias',
      title: 'Administração assistida das colônias',
      reason: `${inp.colonies} colônia(s) extraterrestre(s) pedem suprimento e prioridades coordenadas.`,
      effect: 'Recomendações coloniais com motivos; fundar/expandir continua decisão sua.',
      action: { kind: 'research', branch: 'ia' }, score: 64 });
  }
  if ((f.branches.transporte || 0) >= 2
      && (f.systems.tra_alta_velocidade || 0) < 2 && f.ai.domains.logistica) {
    add({ id: `transporte-${f.systems.tra_alta_velocidade || 0}`,
      domain: 'logistica', title: 'Alta velocidade continental',
      reason: `Transporte futuro em ${Math.round(f.indices.transportFuture)}; gargalos logísticos limitam o comércio.`,
      effect: 'Cidades e distritos ligados mais rápido, com custo energético.',
      action: { kind: 'system', system: 'tra_alta_velocidade' }, score: 66 });
  }
  if (sums.circular < 4 && (f.branches.industria || 0) >= 2
      && f.ai.domains.industria) {
    add({ id: `circular-${f.systems.ind_circular || 0}`, domain: 'industria',
      title: 'Cadeias circulares de recursos',
      reason: `Circularidade em ${Math.round(f.indices.circularity)}: resíduo ainda vira perda.`,
      effect: 'Converte matéria-prima excedente em produtos com perda de processo declarada.',
      action: { kind: 'system', system: 'ind_circular' }, score: 62 });
  }
  const eraCheck = futureEraCheck(state, now);
  if (eraCheck.ready && eraCheck.next) {
    add({ id: `era-${eraCheck.next.index}`, domain: 'planejamento',
      title: `Celebrar a ${eraCheck.next.name}`,
      reason: 'Todas as condições combinadas foram cumpridas (pesquisa, sistemas, índice e era existente).',
      effect: eraCheck.next.identity,
      action: { kind: 'era' }, score: 99 });
  }
  f.recommendations = recs.sort((a, b) => b.score - a.score)
    .slice(0, FUTURE18_LIMITS.recommendations);
  return f.recommendations;
}

export function acceptFutureRecommendation(state, recId, now) {
  const f = ensureFuture(state, now);
  if (!f.recommendations.length) refreshFutureRecommendations(state, now);
  const rec = f.recommendations.find((r) => r.id === recId);
  if (!rec) return { ok: false, error: 'Recomendação não encontrada (atualize o painel).' };
  const gemsBefore = state.gems;
  let result;
  if (rec.action.kind === 'research') {
    result = startFutureResearch(state, rec.action.branch, now);
  } else if (rec.action.kind === 'system') {
    result = deployFutureSystem(state, rec.action.system, now);
  } else if (rec.action.kind === 'workforce') {
    result = investFutureWorkforce(state, now);
  } else if (rec.action.kind === 'era') {
    result = advanceFutureEra(state, now);
  } else {
    return { ok: false, error: 'Ação de recomendação desconhecida.' };
  }
  if (!result.ok) return result;
  f.recommendations = f.recommendations.filter((r) => r.id !== recId);
  f.counters.recommendationsAccepted += 1;
  aiHistory18(f, `✅ Recomendação aceita por você: ${rec.title}`,
    `Motivo: ${rec.reason} Gemas não foram usadas.`);
  return { ok: true, recommendation: rec, result,
    gemsUsed: gemsBefore - state.gems };
}

export function dismissFutureRecommendation(state, recId, now) {
  const f = ensureFuture(state, now);
  const rec = f.recommendations.find((r) => r.id === recId);
  f.dismissed[recId] = f.day + 90;
  f.recommendations = f.recommendations.filter((r) => r.id !== recId);
  f.counters.recommendationsDismissed += 1;
  aiHistory18(f, `🙈 Recomendação dispensada: ${rec ? rec.title : recId}`,
    'Intervenção humana registrada; volta em 90 dias simulados se ainda fizer sentido.');
  return { ok: true };
}

// Automação OPERACIONAL pré-aprovada: só rotinas pequenas, dentro dos
// limites do jogador. Nunca pesquisa, implanta, avança era, muda política,
// gasta gemas/dinheiro real nem decide estratégia.
export function runFutureAutomation(state, now) {
  const f = ensureFuture(state, now);
  const ai = f.ai;
  if (!ai.enabled) return { ok: true, actions: [], skipped: 'desligada' };
  if (ai.spentWindow.day !== f.day) {
    ai.spentWindow = { day: f.day, spent: 0 };
  }
  const gemsBefore = state.gems;
  const actions = [];
  const candidates = [];
  if (ai.domains.logistica) {
    candidates.push({ domain: 'logistica', cost: 1200,
      title: '🧭 Rotas logísticas reequilibradas',
      detail: 'Estoques e frotas redistribuídos por regras; nenhuma rota nova criada.',
      apply: () => { f.boosts.logistica = f.day + 14; } });
  }
  if (ai.domains.economia && f.energy.shortageFactor < 0.97) {
    candidates.push({ domain: 'economia', cost: 1500,
      title: '⚡ Demanda energética suavizada',
      detail: 'Cargas não críticas deslocadas; falta proporcional reduzida sem desligar serviços.',
      apply: () => { f.boosts.energia = f.day + 14; } });
  }
  if (ai.domains.administrativo) {
    candidates.push({ domain: 'administrativo', cost: 900,
      title: '🗂️ Filas administrativas organizadas',
      detail: 'Prazos e documentos priorizados; aprovações continuam humanas.',
      apply: () => { f.boosts.dados = f.day + 14; } });
  }
  if (ai.domains.industria && (f.systems.rob_manutencao || 0) > 0) {
    candidates.push({ domain: 'industria', cost: 1800,
      title: '🔧 Manutenção preventiva agendada',
      detail: 'Robôs de manutenção revisaram infraestrutura crítica.',
      apply: () => { f.boosts.manutencao = f.day + 14; } });
  }
  if (ai.domains.colonias && state.space
      && Array.isArray(state.space.colonies)
      && state.space.colonies.length > 0) {
    candidates.push({ domain: 'colonias', cost: 2000,
      title: '🪐 Suprimento colonial conferido',
      detail: 'Prioridades de carga recomendadas; nenhuma colônia fundada ou expandida.',
      apply: () => { f.boosts.colonias = f.day + 14; } });
  }
  for (const cand of candidates) {
    const cost = Math.min(cand.cost, ai.maxOperationalCost);
    if (cost <= 0) continue;
    if (ai.spentWindow.spent + cost > ai.dailyCap) continue;
    if (state.coins - cost < ai.reserve) continue;
    state.coins -= cost;
    ai.spentWindow.spent += cost;
    cand.apply();
    actions.push({ domain: cand.domain, title: cand.title, cost,
      detail: cand.detail });
    aiHistory18(f, cand.title,
      `${cand.detail} Custo 🪙 ${cost} dentro do teto/reserva; gemas não usadas.`);
  }
  if (actions.length) {
    f.counters.automationRuns += 1;
    f.counters.automationActions += actions.length;
    addLedger(state, 'future',
      `Automação operacional da IA (${actions.length} rotinas)`,
      -actions.reduce((s, a) => s + a.cost, 0), 0, now);
  }
  ai.lastRunDay = f.day;
  return { ok: true, actions, gemsUsed: gemsBefore - state.gems,
    spentToday: ai.spentWindow.spent };
}

function stepFutureDay18(state, f, inp, now) {
  f.day += 1;
  const sums = systemSums18(f);
  // Manutenção diária (sistemas + pesquisa + IA ligada). Sem moedas, o
  // efeito é reduzido proporcionalmente — nunca negativiza nem apaga.
  const researchUpkeep = f.research.reduce((s, r) => s
    + futureResearchCost(r.branch, r.targetLevel - 1).upkeepDay, 0);
  const aiUpkeep = f.ai.enabled ? 60 + (f.branches.ia || 0) * 35 : 0;
  const upkeep = Math.round(sums.upkeep + researchUpkeep + aiUpkeep);
  const paid = Math.min(Math.max(0, Math.floor(state.coins)), upkeep);
  if (paid > 0) state.coins -= paid;
  const fundedRatio = upkeep <= 0 ? 1 : paid / upkeep;
  // Pesquisa gradual (pausa sem manutenção, progresso preservado).
  const completed = [];
  for (const project of f.research) {
    project.paused = fundedRatio < 0.5;
    if (!project.paused) {
      const speed = (0.7 + Math.min(0.6, inp.researchRate / 60))
        * (f.boosts.dados >= f.day ? 1.08 : 1);
      project.daysLeft -= speed;
      if (project.daysLeft <= 0) completed.push(project);
    }
  }
  for (const project of completed) {
    f.research = f.research.filter((r) => r !== project);
    f.branches[project.branch] = Math.max(f.branches[project.branch] || 0,
      project.targetLevel);
    f.counters.researchCompleted += 1;
    const def = FUTURE18_BRANCHES[project.branch];
    futureRecord18(state, f,
      `🎓 ${def.tiers[project.targetLevel - 1]} concluído`,
      `${def.name} patamar ${project.targetLevel}/5. Novos sistemas podem ser implantados por você.`,
      now);
  }
  // Energia futura integrada à Fase 14 (armazenamento compartilhado).
  const energyNow = futureEnergy18(state, f, inp, sums);
  f.energy = { ...energyNow,
    storage: clamp18(f.energy.storage + energyNow.net, 0,
      energyNow.storageCap) };
  if (state.cosmos && state.cosmos.energy) {
    state.cosmos.energy.stored = clamp18(
      num18(state.cosmos.energy.stored) + Math.max(0, f.energy.net) * 0.1,
      0, Math.max(2000, num18(state.cosmos.energy.capacity, 2000)));
  }
  const energyFactor = f.energy.shortageFactor;
  // Produção/conversão conservativa diária.
  if (sums.circular > 0 && fundedRatio > 0.3) {
    const rawAvailable = stockOf18(state, 'raw');
    const convert = Math.min(rawAvailable, sums.circular * 2 * energyFactor);
    if (convert > 0.01) {
      const goods = convert * 0.72; // perda de processo declarada
      addStock18(state, 'raw', -convert);
      addStock18(state, 'goods', goods);
      f.counters.convertedRaw += convert;
      f.counters.convertedGoods += goods;
    }
  }
  if (sums.food > 0) {
    addStock18(state, 'alimentos',
      Math.min(40, sums.food * 0.8 * energyFactor * fundedRatio));
  }
  if ((f.branches.computacao || 0) > 0 && state.world.science) {
    state.world.science.points = clamp18(
      num18(state.world.science.points)
      + (f.branches.computacao * 0.22 + (sums.byBranch.computacao || 0) * 0.05)
        * energyFactor * fundedRatio, 0, 100000);
  }
  const revenue = Math.round((sums.prod * 14
    + (sums.byBranch.transporte || 0) * 90
    + (f.boosts.logistica >= f.day ? 350 : 0))
    * energyFactor * fundedRatio);
  if (revenue > 0) state.coins += revenue;
  // Índices amortecidos (sem saltos nem ciclos impossíveis).
  const targets = futureTargets18(state, f, inp, sums, fundedRatio);
  for (const k of FUTURE18_INDEX_KEYS) {
    f.indices[k] = round18(approach18(f.indices[k], targets[k], 0.018));
  }
  f.labor.displacedShare = round18(f.indices.laborDisplacement);
  f.labor.requalifiedShare = round18(clamp18(
    num18(inp.humanIndices.requalification, 35)
    + f.labor.trainingLevel * 7, 0, 100));
  // Civilizações simuladas do espelho offline.
  for (const civ of NPC_CIVILIZATIONS) {
    const rec = f.civs[civ.id];
    const local = state.civilizations && state.civilizations.civs
      ? state.civilizations.civs[civ.id] : null;
    const tech = local ? num18(local.technology, 40)
      : 25 + hash18(civ.id) * 35;
    const target = clamp18(tech * 0.75 + f.day / 365 * 1.1, 0, 96);
    rec.techIndex = round18(approach18(rec.techIndex, target, 0.01));
    rec.ai = round18(approach18(rec.ai, target * 0.9, 0.01));
    rec.robotics = round18(approach18(rec.robotics, target * 0.85, 0.01));
    rec.biotech = round18(approach18(rec.biotech,
      target * (civ.id === 'vale_verde' ? 1.05 : 0.75), 0.01));
    rec.energyFuture = round18(approach18(rec.energyFuture,
      target * 0.8, 0.01));
    rec.laborDisplacement = round18(clamp18(rec.robotics * 0.22 - 4, 0, 55));
    rec.automation = round18(approach18(rec.automation, target * 0.88, 0.01));
    rec.circularity = round18(approach18(rec.circularity,
      20 + target * 0.55, 0.01));
    rec.visualTransformation = round18(approach18(
      rec.visualTransformation, target * 0.8, 0.01));
    rec.eraIndex = rec.techIndex >= 82 ? 13 : rec.techIndex >= 70 ? 12
      : rec.techIndex >= 58 ? 11 : rec.techIndex >= 45 ? 10
        : rec.techIndex >= 30 ? 9 : 8;
  }
  // Automação operacional semanal, só se o jogador ligou.
  if (f.ai.enabled && f.day - f.ai.lastRunDay >= 7) {
    runFutureAutomation(state, now);
  }
  if (f.day % 30 === 0) {
    f.series.push({ day: f.day, techIndex: f.indices.techIndex,
      ai: f.indices.ai, robotics: f.indices.robotics,
      energyFuture: f.indices.energyFuture,
      laborDisplacement: f.indices.laborDisplacement });
    if (f.series.length > FUTURE18_LIMITS.series) {
      f.series = f.series.slice(-FUTURE18_LIMITS.series);
    }
    refreshFutureRecommendations(state, now);
  }
  refreshFutureDerived18(state);
  return { upkeep, paid, fundedRatio, revenue };
}

export function futureStepDays(state, days, now) {
  const f = ensureFuture(state, now);
  const total = clamp18(Math.floor(num18(days)), 0, 36500);
  const inp = futureInputs18(state, now);
  for (let i = 0; i < total; i++) stepFutureDay18(state, f, inp, now);
  return f;
}

export function futureEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return;
  const f = ensureFuture(state, now);
  f.hourCarry += dtMin / 60;
  const days = Math.floor(f.hourCarry / 24);
  if (days <= 0) return;
  f.hourCarry -= days * 24;
  futureStepDays(state, Math.min(days, 31), now);
  f.lastAt = now || f.lastAt;
}

export function futureOffline(state, offlineResult, now) {
  const f = ensureFuture(state, now);
  const effectiveMs = offlineResult
    ? num18(offlineResult.effectiveMs) : 0;
  f.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(f.hourCarry / 24));
  if (days > 0) {
    f.hourCarry -= days * 24;
    futureStepDays(state, days, now);
  }
  const lines = [];
  if (effectiveMs > 60000) {
    lines.push('🚀 Tecnologias do futuro: progresso dentro do teto '
      + 'offline de 8h, sem decisões estratégicas automáticas.');
  }
  if (f.research.length) {
    lines.push(`🔬 Pesquisa do futuro em andamento: ${f.research
      .map((r) => FUTURE18_BRANCHES[r.branch].tiers[r.targetLevel - 1])
      .join(', ')} (dentro do teto offline de 8h).`);
  }
  if (f.ai.enabled) {
    lines.push('🤖 IA avançada ligada por você: só rotinas operacionais '
      + 'pré-aprovadas rodam sozinhas; estratégia continua humana.');
  }
  return lines;
}

export function futureForecasts18(state, f, inp) {
  const trend = f.series.length >= 2
    ? (f.series[f.series.length - 1].techIndex - f.series[0].techIndex)
      / Math.max(1, f.series.length - 1) : 0.15;
  const horizon = (days) => ({
    days,
    techIndex: round18(clamp18(f.indices.techIndex
      + trend * (days / 30) + branchTotal18(f) * 0.04 * (days / 90), 0, 100)),
    energyNet: round18(f.energy.net
      + (f.branches.energia || 0) * (days / 90)
      - (f.branches.computacao || 0) * (days / 120)),
    laborDisplacement: round18(clamp18(f.indices.laborDisplacement
      + (f.indices.automation - 40) * 0.01 * (days / 30)
      - f.labor.trainingLevel * 0.12 * (days / 30), 0, 65)),
    cashFlowNote: inp.cashFlow >= 0
      ? 'Fluxo municipal atual não negativo; manutenção futura entra no orçamento.'
      : 'Fluxo municipal atual negativo: priorize energia/caixa antes de expandir sistemas.',
  });
  return { horizons: [horizon(30), horizon(90), horizon(360)],
    confidence: Math.round(f.indices.forecastConfidence),
    drivers: [
      `Índice tecnológico ${Math.round(f.indices.techIndex)} com ${branchTotal18(f)} patamares pesquisados.`,
      `Energia futura: oferta ${Math.round(f.energy.supply)} vs demanda ${Math.round(f.energy.demand)}.`,
      `Automação ${Math.round(f.indices.automation)} e requalificação ${Math.round(f.labor.requalifiedShare)}.`,
    ],
    note: 'Previsão determinística por regras a partir do estado atual — projeção do jogo, não promessa.' };
}

export function futurePanel(state, now) {
  const f = ensureFuture(state, now);
  const inp = futureInputs18(state, now);
  const sums = systemSums18(f);
  if (!f.recommendations.length) refreshFutureRecommendations(state, now);
  const eraCheck = futureEraCheck(state, now);
  const causes = [];
  if (f.energy.shortageFactor < 0.92) {
    causes.push(`⚡ Energia futura apertada (${Math.round(f.energy.shortageFactor * 100)}% da demanda): computação/robótica limitadas proporcionalmente, sem colapso.`);
  }
  if (f.indices.laborDisplacement > 12) {
    causes.push(`💼 Deslocamento tecnológico em ${Math.round(f.indices.laborDisplacement)}%: requalificação (nível ${f.labor.trainingLevel}) compensa a transição.`);
  }
  if (branchTotal18(f) >= 10) {
    causes.push('🔬 Base científica ampla: ramos do futuro se reforçam (IA + computação + energia).');
  }
  if (sums.circular > 0) {
    causes.push(`♻️ Cadeias circulares ativas: ${Math.round(f.counters.convertedRaw)} de matéria-prima viraram ${Math.round(f.counters.convertedGoods)} produtos (perda de processo declarada).`);
  }
  if (!causes.length) {
    causes.push('Progressão gradual estável: pesquise ramos, implante sistemas e equilibre energia/trabalho.');
  }
  const professions = state.human && state.human.professions
    ? Object.entries(state.human.professions).map(([id, p]) => ({
        id, share: round18(num18(p.share)),
        displaced: round18(num18(p.displaced)),
        demand: round18(num18(p.demand, 50)) }))
    : [];
  return {
    day: f.day, year: Math.floor(f.day / 360) + 1,
    honestyNote: 'Tecnologias do futuro simuladas offline por regras '
      + 'determinísticas (sem API externa). IA nunca decide estratégia '
      + 'sozinha nem gasta gemas/dinheiro real; biotecnologia é fictícia '
      + 'e abstrata. Com servidor, a fonte autoritativa é '
      + '/api/future-technologies. Hoje há ~zero jogadores reais.',
    indices: { ...f.indices },
    techFormula: 'Índice tecnológico = média de IA, robótica, '
      + 'biotecnologia, computação, energia, indústria, transporte e '
      + 'urbanismo + patamares pesquisados e ciência existente (com teto).',
    causes,
    era: eraCheck.current, nextEra: eraCheck.next,
    eraConditions: eraCheck.conditions, eraReady: eraCheck.ready,
    eras: FUTURE18_ERAS, existingEras: WORLD_ERAS,
    highestEra: f.highestEra, visualMode: f.visualMode,
    visual: futureVisual(state),
    branches: Object.values(FUTURE18_BRANCHES).map((def) => {
      const level = f.branches[def.id] || 0;
      const active = f.research.find((r) => r.branch === def.id) || null;
      return { ...def, level, nextTier: def.tiers[level] || null,
        cost: level < 5 ? futureResearchCost(def.id, level) : null,
        active: active ? { ...active } : null,
        eraReq: def.minEra + Math.floor(level / 2) };
    }),
    research: f.research.map((r) => ({ ...r,
      branchName: FUTURE18_BRANCHES[r.branch].name,
      tierName: FUTURE18_BRANCHES[r.branch].tiers[r.targetLevel - 1] })),
    systems: FUTURE18_SYSTEMS.map((def) => {
      const level = f.systems[def.id] || 0;
      return { ...def, level,
        branchName: FUTURE18_BRANCHES[def.branch].name,
        branchLevel: f.branches[def.branch] || 0,
        cost: level < 5 ? futureSystemCost(def.id, level) : null,
        locked: (f.branches[def.branch] || 0) < def.minLevel };
    }),
    energy: { ...f.energy },
    labor: { ...f.labor, professions,
      humanTechUnemployment: round18(
        num18(inp.humanIndices.techUnemployment)),
      humanRequalification: round18(
        num18(inp.humanIndices.requalification)) },
    ai: { ...f.ai, domains: { ...f.ai.domains },
      domainCatalog: FUTURE18_AI_DOMAINS,
      priorities: FUTURE18_AI_PRIORITIES,
      permissions: [
        'Recomendações estratégicas só executam com o seu toque (aceitar/dispensar).',
        'Automação sozinha: só rotinas operacionais pré-aprovadas, nos domínios ligados, dentro de teto/reserva/custo máximo.',
        'Nunca gasta gemas nem dinheiro real; nunca avança era, pesquisa, implanta sistema ou muda política sozinha.',
        'Desligar é imediato e o histórico fica visível.',
      ] },
    recommendations: f.recommendations,
    forecasts: futureForecasts18(state, f, inp),
    civs: NPC_CIVILIZATIONS.map((civ) => ({
      id: civ.id, name: civ.name, capital: civ.capital, simulated: true,
      ...f.civs[civ.id],
      eraName: f.civs[civ.id].eraIndex >= 9
        ? FUTURE18_ERAS.find((e) => e.index === f.civs[civ.id].eraIndex).name
        : WORLD_ERAS[8].name,
    })),
    classification: {
      score: round18(clamp18(f.indices.techIndex
        + Math.max(0, f.highestEra - 8) * 3, 0, 100)),
      label: f.highestEra >= 13 ? '♾️ Harmonia transplanetária'
        : f.highestEra >= 12 ? '🌟 Energia estelar'
          : f.highestEra >= 11 ? '🧬 Regeneração biotecnológica'
            : f.highestEra >= 10 ? '🦾 Robótica planetária'
              : f.highestEra >= 9 ? '💠 Cognição distribuída'
                : '🌌 Futurista avançada (base existente)',
      note: 'Integrada à classificação cósmica da Fase 14 e às 9 eras existentes; nenhuma era anterior é apagada.',
    },
    series: f.series, history: [...f.history].reverse(),
    counters: { ...f.counters },
    sciencePoints: Math.floor(inp.sciencePoints),
    colonies: inp.colonies, distantColonies: inp.distantColonies,
  };
}

export function futureMetric(state, metric, now) {
  const f = ensureFuture(state, now);
  if (metric === 'fut18Tech') return Math.floor(f.indices.techIndex);
  if (metric === 'fut18Research') return f.counters.researchCompleted;
  if (metric === 'fut18Systems') return systemsTotal18(f);
  if (metric === 'fut18Era') return Math.max(0, f.highestEra - 8);
  if (metric === 'fut18Recommendations') {
    return f.counters.recommendationsAccepted;
  }
  return 0;
}
