// City Empire — Fase 23: fenômenos cósmicos e ciência avançada
// (cliente offline determinístico). Evolui SEM duplicar: pool de ciência
// e projetos (Fase 9), recursos/energia/classificação/descobertas de
// longo prazo (Fase 14), descobertas por região (Fase 20), estágios/
// sociedade distribuída (Fase 21) e megaconstruções (Fase 22) são a
// base. Aqui entram fenômenos cósmicos fictícios/inspirados exploráveis
// (buracos negros, estrelas de nêutrons, supernovas, nebulosas,
// sistemas binários, pulsares, ondas gravitacionais, alta energia),
// centros científicos avançados com especialização/capacidade/equipes
// agregadas, pesquisa longa em etapas em 8 áreas usando o MESMO pool
// de pontos de ciência, descobertas raras não repetitivas com
// condições reais da simulação, materiais fictícios de alta tecnologia
// com origem/raridade/extração/processamento conservativo (processar
// gera recursos cósmicos existentes usados por indústria e
// megaconstruções), ciência colaborativa offline com civilizações
// simuladas rotuladas (jogadores reais no servidor autoritativo
// /api/phenomena com escrow/idempotência), eventos científicos
// contextuais espaçados e centro de conhecimento consultável.
// Riscos são abstratos e limitados (atraso/custo com teto): sem combate,
// sem destruição, sem mortes. Agregado por dia simulado; offline no
// teto de 8h; migração apenas aditiva (state.phenomena23, _v23);
// jogador no controle. ~Zero jogadores reais declarado.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS }
  from './world.js';
import { ensureSpace } from './space.js';
import {
  ensureCosmos, cosmosUnlocked, civilizationClassification,
  energyBalance, cosmosResource,
} from './cosmos.js';
import { postPlanetaryStage, postPlanetaryNodes }
  from './postplanetary.js';
import { ensureCivilizations } from './civilizations.js';

const clamp23 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num23 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round23 = (v) => Math.round(v * 100) / 100;
function hash23(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const PHEN23_LIMITS = { centers: 24, missionsActive: 6,
  researchActive: 6, jointActive: 4, participants: 8, history: 160,
  series: 60, discoveries: 8, sellCapDayPerMaterial: 10,
  eventMinGapDays: 45 };
export const PHEN23_HONESTY = 'Fenômenos cósmicos fictícios/inspirados '
  + 'como locais exploráveis do jogo (não são simulação física real): '
  + 'gating por estágio pós-planetário, classificação, ciência, '
  + 'energia e equipamento (centros especializados), com tetos '
  + 'rígidos. Riscos são abstratos e limitados (atraso e custo extra '
  + 'com teto) — sem combate, sem destruição e sem perda de '
  + 'progresso. Pesquisa usa o mesmo pool de pontos de ciência das '
  + 'fases anteriores; materiais novos têm reserva finita, extração '
  + 'limitada e processamento com conservação (saída menor em valor '
  + 'que a entrada). Outras civilizações são simuladas e rotuladas '
  + 'sob as mesmas regras/tetos (~zero jogadores reais hoje); '
  + 'ciência colaborativa entre jogadores reais é validada no '
  + 'servidor com escrow.';
export const PHEN23_CANCEL_RULE = 'Regra de suspensão/cancelamento '
  + '(exibida antes): suspender pesquisa/projeto conjunto preserva o '
  + 'progresso sem custo; retomar é grátis. Cancelar pesquisa não '
  + 'devolve pontos de ciência nem moedas já investidas nas etapas '
  + '(declarado) e libera a capacidade. Cancelar projeto conjunto '
  + 'devolve 90% do escrow ainda não gasto (10% administrativo '
  + 'declarado) na proporção das contribuições; a propriedade '
  + 'intelectual fictícia do que já foi produzido fica compartilhada '
  + 'entre os participantes na mesma proporção.';
export const PHEN23_IP_RULE = 'Propriedade intelectual fictícia: '
  + 'resultados de ciência colaborativa pertencem aos participantes '
  + 'na proporção das contribuições (shares transparentes); todos '
  + 'podem usar o conhecimento e o licenciamento a terceiros gera '
  + 'receita dividida nas mesmas shares. Prestígio não é comprável.';

export const PHEN23_AREAS = {
  astronomia: { name: '🔭 Astronomia' },
  fisica: { name: '🌀 Física fictícia' },
  materiais: { name: '🧱 Materiais' },
  energia: { name: '⚡ Energia' },
  computacao: { name: '💻 Computação' },
  biologia: { name: '🧬 Biologia' },
  engenharia: { name: '🏗️ Engenharia' },
  planetarios: { name: '🪐 Estudos planetários' },
};

// ---------- fenômenos exploráveis (ficção rotulada) ----------
export const PHEN23_PHENOMENA = [
  { id: 'nebulosa_serena_profunda', name: '🌫️ Nebulosa Serena Profunda',
    type: 'nebulosa', area: 'biologia', distance: 38, stageMin: 2,
    classMin: 3, scienceMin: 12, energyMin: 250, risk: 18,
    material: 'poeira_nebular_rara', reserve: 900, scienceBase: 260,
    revenueBase: 90000, x: 22, y: 30,
    characteristics: 'Berçário estelar calmo com poeira rica em '
      + 'compostos raros (ficção).',
    opportunity: 'Ciência de formação estelar, biologia de fronteira '
      + 'e poeira nebular rara.',
    riskNote: 'Radiação difusa e navegação lenta na nuvem.' },
  { id: 'binario_aurora', name: '✨ Sistema binário de Aurora',
    type: 'sistema binário', area: 'astronomia', distance: 44,
    stageMin: 2, classMin: 3, scienceMin: 12, energyMin: 250,
    risk: 22, material: 'poeira_nebular_rara', reserve: 700,
    scienceBase: 300, revenueBase: 110000, x: 74, y: 24,
    characteristics: 'Duas estrelas em órbita mútua com discos de '
      + 'acréscimo estáveis (ficção).',
    opportunity: 'Dinâmica orbital, calendários de precisão e '
      + 'serviços de navegação.',
    riskNote: 'Marés gravitacionais exigem janelas de aproximação.' },
  { id: 'pulsar_farol', name: '📡 Pulsar Farol',
    type: 'pulsar', area: 'computacao', distance: 58, stageMin: 3,
    classMin: 4, scienceMin: 16, energyMin: 400, risk: 34,
    material: 'cristal_gravitacional', reserve: 520,
    scienceBase: 420, revenueBase: 160000, x: 86, y: 52,
    characteristics: 'Estrela de nêutrons pulsante usada como relógio '
      + 'cósmico (ficção).',
    opportunity: 'Cronometria, computação de sinais e cristais '
      + 'gravitacionais fictícios.',
    riskNote: 'Feixes de radiação periódicos: escudos e timing.' },
  { id: 'remanescente_supernova', name: '💥 Remanescente de supernova',
    type: 'supernova', area: 'materiais', distance: 66, stageMin: 3,
    classMin: 4, scienceMin: 16, energyMin: 400, risk: 42,
    material: 'liga_neutrons_ficticia', reserve: 460,
    scienceBase: 480, revenueBase: 190000, x: 14, y: 62,
    characteristics: 'Nuvem em expansão rica em elementos pesados '
      + 'fictícios de uma explosão antiga.',
    opportunity: 'Materiais extremos e física de choque.',
    riskNote: 'Fragmentos velozes e campos magnéticos instáveis.' },
  { id: 'estrela_neutrons_forja', name: '⚙️ Estrela de nêutrons Forja',
    type: 'estrela de nêutrons', area: 'materiais', distance: 78,
    stageMin: 3, classMin: 4, scienceMin: 18, energyMin: 500,
    risk: 50, material: 'liga_neutrons_ficticia', reserve: 380,
    scienceBase: 560, revenueBase: 230000, x: 34, y: 82,
    characteristics: 'Crosta ultradensa fictícia prospectável à '
      + 'distância segura.',
    opportunity: 'Liga de nêutrons fictícia e engenharia extrema.',
    riskNote: 'Gravidade e radiação extremas: só sondas remotas.' },
  { id: 'fonte_ondas_gravitacionais', name: '🌊 Fonte de ondas gravitacionais',
    type: 'ondas gravitacionais', area: 'fisica', distance: 88,
    stageMin: 4, classMin: 4, scienceMin: 20, energyMin: 600,
    risk: 38, material: 'cristal_gravitacional', reserve: 340,
    scienceBase: 640, revenueBase: 260000, x: 62, y: 78,
    characteristics: 'Fusão lenta fictícia detectável por '
      + 'interferômetros distribuídos.',
    opportunity: 'Física fictícia de fronteira e sensores '
      + 'gravitacionais.',
    riskNote: 'Sinal fraco: exige rede de análise e tempo.' },
  { id: 'nucleo_alta_energia', name: '🔆 Núcleo de alta energia',
    type: 'alta energia', area: 'energia', distance: 96, stageMin: 4,
    classMin: 5, scienceMin: 22, energyMin: 700, risk: 56,
    material: 'plasma_confinado_ficticio', reserve: 420,
    scienceBase: 720, revenueBase: 320000, x: 50, y: 12,
    characteristics: 'Região fictícia de plasma confinado por campos '
      + 'naturais estáveis.',
    opportunity: 'Energia de fronteira e plasma confinado fictício.',
    riskNote: 'Descargas imprevisíveis: custo de blindagem alto.' },
  { id: 'buraco_negro_sereno', name: '🕳️ Buraco negro Sereno',
    type: 'buraco negro', area: 'fisica', distance: 110, stageMin: 4,
    classMin: 5, scienceMin: 24, energyMin: 800, risk: 64,
    material: 'materia_exotica_estavel', reserve: 260,
    scienceBase: 900, revenueBase: 420000, x: 88, y: 84,
    characteristics: 'Disco de acréscimo estável observado de muito '
      + 'longe (ficção); nada entra, só luz e dados.',
    opportunity: 'Matéria exótica estável fictícia e física extrema.',
    riskNote: 'Aproximação proibida: só observação remota cara.' },
  { id: 'magnetar_coroa', name: '🧲 Magnetar Coroa',
    type: 'magnetar', area: 'energia', distance: 102, stageMin: 4,
    classMin: 5, scienceMin: 22, energyMin: 700, risk: 60,
    material: 'plasma_confinado_ficticio', reserve: 300,
    scienceBase: 780, revenueBase: 350000, x: 10, y: 14,
    characteristics: 'Campo magnético colossal fictício com auroras '
      + 'de plasma.',
    opportunity: 'Confinamento magnético e materiais energéticos.',
    riskNote: 'Pulsos magnéticos descalibram instrumentos.' },
  { id: 'quasar_longe', name: '🌠 Quasar do Longe',
    type: 'alta energia', area: 'astronomia', distance: 130,
    stageMin: 5, classMin: 5, scienceMin: 28, energyMin: 1000,
    risk: 48, material: 'materia_exotica_estavel', reserve: 200,
    scienceBase: 1100, revenueBase: 520000, x: 50, y: 94,
    characteristics: 'Núcleo galáctico fictício extremamente '
      + 'distante e luminoso.',
    opportunity: 'Cosmologia fictícia, prestígio e matéria exótica.',
    riskNote: 'Distância extrema: missões longas e caras.' },
];
export const phen23Phenomenon = (id) => PHEN23_PHENOMENA
  .find((p) => p.id === id) || null;
export const PHEN23_MISSION_KINDS = {
  observacao: { name: '🔭 Observação', costMult: 1, daysMult: 1,
    scienceMult: 1, materialMult: 0, revenueMult: 0.6,
    desc: 'Dados e conhecimento; sem extração.' },
  analise: { name: '🧪 Análise profunda', costMult: 1.5,
    daysMult: 1.3, scienceMult: 1.7, materialMult: 0.3,
    revenueMult: 1, desc: 'Ciência máxima e amostras pequenas.' },
  coleta: { name: '⛏️ Coleta remota', costMult: 1.8, daysMult: 1.2,
    scienceMult: 0.6, materialMult: 1, revenueMult: 0.4,
    desc: 'Extração limitada da reserva finita do fenômeno.' },
};

// ---------- centros científicos avançados ----------
export const PHEN23_CENTERS = [
  { id: 'observatorio_avancado', name: '🔭 Observatório avançado',
    kind: 'observatório', areas: ['astronomia', 'planetarios'],
    stageMin: 2, classMin: 3, scienceMin: 12, coins: 2500000,
    materials: { componentes: 60, cientificos: 25 }, capacity: 2,
    teams: 240, upkeepDay: 9000, energyUse: 60, scienceDay: 14,
    revenueDay: 11000, cap: 4,
    benefit: 'Astronomia/estudos planetários; equipamento p/ '
      + 'fenômenos dessas áreas.' },
  { id: 'laboratorio_alta_energia', name: '⚡ Laboratório de alta energia',
    kind: 'laboratório', areas: ['energia', 'fisica'],
    stageMin: 3, classMin: 4, scienceMin: 16, coins: 5000000,
    materials: { componentes: 90, energeticos: 70, cientificos: 30 },
    capacity: 2, teams: 320, upkeepDay: 16000, energyUse: 180,
    scienceDay: 20, revenueDay: 19000, cap: 3,
    benefit: 'Energia/física fictícia; equipamento p/ alta energia.' },
  { id: 'centro_pesquisa_cosmica', name: '🧪 Centro de pesquisa cósmica',
    kind: 'centro de pesquisa', areas: ['materiais', 'biologia'],
    stageMin: 3, classMin: 4, scienceMin: 16, coins: 4500000,
    materials: { componentes: 70, biologicos: 50, cientificos: 35 },
    capacity: 3, teams: 420, upkeepDay: 15000, energyUse: 110,
    scienceDay: 22, revenueDay: 20000, cap: 3,
    benefit: 'Materiais/biologia; processa amostras de fenômenos.' },
  { id: 'plataforma_analise_orbital',
    name: '🛰️ Plataforma de análise orbital',
    kind: 'plataforma de análise', areas: ['computacao', 'astronomia'],
    stageMin: 3, classMin: 4, scienceMin: 18, coins: 6500000,
    materials: { construcao_espacial: 90, componentes: 110 },
    capacity: 3, teams: 380, upkeepDay: 19000, energyUse: 140,
    scienceDay: 26, revenueDay: 24000, cap: 3,
    benefit: 'Computação/astronomia; análise de sinais em escala.' },
  { id: 'instalacao_espacial_cientifica',
    name: '🚀 Instalação espacial científica',
    kind: 'instalação espacial', areas: ['engenharia', 'planetarios'],
    stageMin: 4, classMin: 5, scienceMin: 22, coins: 9000000,
    materials: { construcao_espacial: 140, componentes: 90,
      cientificos: 40 }, capacity: 3, teams: 520, upkeepDay: 26000,
    energyUse: 200, scienceDay: 30, revenueDay: 33000, cap: 2,
    benefit: 'Engenharia/planetas; base avançada p/ missões longas.' },
  { id: 'rede_pesquisa_distribuida', name: '🕸️ Rede de pesquisa distribuída',
    kind: 'rede de pesquisa',
    areas: ['astronomia', 'fisica', 'materiais', 'energia',
      'computacao', 'biologia', 'engenharia', 'planetarios'],
    stageMin: 4, classMin: 5, scienceMin: 24, coins: 12000000,
    materials: { componentes: 160, cientificos: 60,
      construcao_espacial: 80 }, capacity: 4, teams: 800,
    upkeepDay: 34000, energyUse: 220, scienceDay: 36,
    revenueDay: 42000, cap: 2,
    benefit: 'Todas as áreas a 70% do ritmo especializado; '
      + 'equipamento universal.' },
];
export const phen23CenterDef = (id) => PHEN23_CENTERS
  .find((c) => c.id === id) || null;

// ---------- pesquisa longa em etapas (8 áreas × 2) ----------
const res23 = (id, area, tier, name, extra) => ({ id, area, tier,
  name, stageMin: tier === 1 ? 2 : 3, classMin: tier === 1 ? 3 : 4,
  scienceMin: tier === 1 ? 12 : 18, points: tier === 1 ? 900 : 1800,
  coins: tier === 1 ? 1500000 : 3500000, stages: tier === 1 ? 3 : 4,
  stageDays: tier === 1 ? 35 : 45, materials: { cientificos: 20 },
  requires: tier === 2 ? `${area}_avancada_1` : null, ...extra });
export const PHEN23_RESEARCH = [
  res23('astronomia_avancada_1', 'astronomia', 1,
    '🔭 Cartografia de fenômenos',
    { benefit: 'Missões de observação/análise +25% de ciência.',
      effect: 'observationScience' }),
  res23('astronomia_avancada_2', 'astronomia', 2,
    '🛡️ Escudos de observação profunda',
    { benefit: 'Risco abstrato de missões −30% (equipamento).',
      effect: 'missionRisk' }),
  res23('fisica_avancada_1', 'fisica', 1,
    '🌀 Contenção de matéria exótica fictícia',
    { benefit: 'Coleta de matéria exótica +50% (reserva continua '
      + 'finita).', effect: 'exoticYield' }),
  res23('fisica_avancada_2', 'fisica', 2,
    '🌊 Interferometria civilizacional',
    { benefit: 'Fenômenos de física +40% de ciência e receita.',
      effect: 'physicsYield' }),
  res23('materiais_avancada_1', 'materiais', 1,
    '🧱 Síntese de ligas extremas fictícias',
    { benefit: 'Coleta de liga de nêutrons fictícia +50%.',
      effect: 'alloyYield' }),
  res23('materiais_avancada_2', 'materiais', 2,
    '🏭 Processamento de alta tecnologia',
    { benefit: 'Processamento de materiais F23 +1 unidade de '
      + 'saída por lote (conservação mantida).',
      effect: 'processingYield' }),
  res23('energia_avancada_1', 'energia', 1,
    '🔋 Eficiência de centros científicos',
    { benefit: 'Centros científicos consomem −25% de energia.',
      effect: 'centerEnergy' }),
  res23('energia_avancada_2', 'energia', 2,
    '🔆 Coleta de alta energia',
    { benefit: 'Missões a fenômenos de energia geram recursos '
      + 'energéticos (teto por missão).', effect: 'energyHarvest' }),
  res23('computacao_avancada_1', 'computacao', 1,
    '💻 Análise distribuída de dados',
    { benefit: 'Pesquisa F23 avança +30% mais rápido.',
      effect: 'researchSpeed' }),
  res23('computacao_avancada_2', 'computacao', 2,
    '🧠 Modelagem de descobertas raras',
    { benefit: 'Investimento de descobertas raras −20%.',
      effect: 'discoveryCost' }),
  res23('biologia_avancada_1', 'biologia', 1,
    '🧬 Ecossistemas de nebulosa fictícios',
    { benefit: 'Missões a nebulosas geram recursos biológicos.',
      effect: 'bioHarvest' }),
  res23('biologia_avancada_2', 'biologia', 2,
    '🌿 Suporte de vida científico',
    { benefit: 'Manutenção de centros científicos −15%.',
      effect: 'centerUpkeep' }),
  res23('engenharia_avancada_1', 'engenharia', 1,
    '🚀 Sondas de fronteira',
    { benefit: 'Missões a fenômenos custam −20%.',
      effect: 'missionCost' }),
  res23('engenharia_avancada_2', 'engenharia', 2,
    '🏗️ Infraestrutura científica modular',
    { benefit: '+1 capacidade (slot) por centro científico.',
      effect: 'centerCapacity' }),
  res23('planetarios_avancada_1', 'planetarios', 1,
    '🪐 Geologia comparada avançada',
    { benefit: 'Conhecimento de fenômenos por missão +50%.',
      effect: 'knowledgeGain' }),
  res23('planetarios_avancada_2', 'planetarios', 2,
    '🏛️ Patrimônio científico civilizacional',
    { benefit: 'Prestígio de descobertas raras +50%.',
      effect: 'discoveryPrestige' }),
];
export const phen23ResearchDef = (id) => PHEN23_RESEARCH
  .find((r) => r.id === id) || null;

// ---------- descobertas raras (não repetitivas) ----------
export const PHEN23_DISCOVERIES = [
  { id: 'assinatura_serena', name: '🕳️ Assinatura do buraco negro Sereno',
    phenomenonId: 'buraco_negro_sereno', area: 'fisica',
    knowledgeMin: 60, missionsMin: 3, investment: 6000000,
    requiresResearch: 'fisica_avancada_1', coop: false, prestige: 40,
    effect: 'Ciência de centros +10% (teto global da camada).',
    flag: 'centerScience' },
  { id: 'relogio_pulsar', name: '⏱️ Relógio civilizacional do Pulsar Farol',
    phenomenonId: 'pulsar_farol', area: 'computacao',
    knowledgeMin: 50, missionsMin: 3, investment: 3500000,
    requiresResearch: 'computacao_avancada_1', coop: false,
    prestige: 28, effect: 'Pesquisa F23 +15% de ritmo adicional.',
    flag: 'researchSpeed2' },
  { id: 'jardim_nebular', name: '🌸 Jardim nebular fictício',
    phenomenonId: 'nebulosa_serena_profunda', area: 'biologia',
    knowledgeMin: 50, missionsMin: 2, investment: 3000000,
    requiresResearch: 'biologia_avancada_1', coop: false,
    prestige: 24, effect: 'Receita de serviços científicos +15%.',
    flag: 'centerRevenue' },
  { id: 'liga_primordial', name: '⚙️ Liga primordial fictícia',
    phenomenonId: 'estrela_neutrons_forja', area: 'materiais',
    knowledgeMin: 55, missionsMin: 3, investment: 5000000,
    requiresResearch: 'materiais_avancada_1', coop: false,
    prestige: 34, effect: 'Coleta de materiais F23 +25% (reserva '
      + 'finita).', flag: 'materialYield' },
  { id: 'eco_gravitacional', name: '🌊 Eco gravitacional mapeado',
    phenomenonId: 'fonte_ondas_gravitacionais', area: 'fisica',
    knowledgeMin: 55, missionsMin: 3, investment: 5500000,
    requiresResearch: 'fisica_avancada_2', coop: true, prestige: 38,
    effect: 'Risco de missões −15% adicional (piso mantido).',
    flag: 'missionRisk2' },
  { id: 'coroa_estavel', name: '🔆 Coroa de plasma estável',
    phenomenonId: 'nucleo_alta_energia', area: 'energia',
    knowledgeMin: 50, missionsMin: 2, investment: 4500000,
    requiresResearch: 'energia_avancada_1', coop: false,
    prestige: 30, effect: 'Energia de centros −15% adicional.',
    flag: 'centerEnergy2' },
  { id: 'orbita_perfeita', name: '✨ Órbita perfeita de Aurora',
    phenomenonId: 'binario_aurora', area: 'astronomia',
    knowledgeMin: 45, missionsMin: 2, investment: 2500000,
    requiresResearch: 'astronomia_avancada_1', coop: false,
    prestige: 20, effect: 'Missões −10% de duração (janelas orbitais).',
    flag: 'missionSpeed' },
  { id: 'luz_do_longe', name: '🌠 Luz do Quasar do Longe',
    phenomenonId: 'quasar_longe', area: 'astronomia',
    knowledgeMin: 40, missionsMin: 2, investment: 8000000,
    requiresResearch: 'astronomia_avancada_2', coop: true,
    prestige: 50, effect: 'Prestígio científico futuro +20% e '
      + 'ciência de missões +15%.', flag: 'missionScience' },
];
export const phen23DiscoveryDef = (id) => PHEN23_DISCOVERIES
  .find((d) => d.id === id) || null;

// ---------- materiais de alta tecnologia (fictícios) ----------
export const PHEN23_MATERIALS = [
  { id: 'poeira_nebular_rara', name: '🌫️ Poeira nebular rara',
    price: 6000, rarity: 'rara',
    origin: 'Nebulosas e sistemas binários (coleta remota).',
    applications: 'Materiais científicos e biologia de fronteira.',
    availability: 'Reserva finita por fenômeno; regenera devagar.',
    extraction: 'Missões de coleta/análise com centro especializado.',
    processing: { inputs: { biologicos: 6 },
      outputs: { cientificos: 5 }, batch: 4 } },
  { id: 'plasma_confinado_ficticio', name: '🔆 Plasma confinado fictício',
    price: 9000, rarity: 'muito rara',
    origin: 'Núcleos de alta energia e magnetares (ficção).',
    applications: 'Recursos energéticos e fusão avançada.',
    availability: 'Reserva finita; fenômenos de energia.',
    extraction: 'Coleta com laboratório de alta energia.',
    processing: { inputs: { energeticos: 8 },
      outputs: { energeticos: 20 }, batch: 3 } },
  { id: 'cristal_gravitacional', name: '💎 Cristal gravitacional fictício',
    price: 14000, rarity: 'muito rara',
    origin: 'Pulsares e fontes de ondas gravitacionais (ficção).',
    applications: 'Sensores, computação e materiais científicos.',
    availability: 'Reserva finita; fenômenos de física/computação.',
    extraction: 'Análise/coleta com plataforma de análise.',
    processing: { inputs: { componentes: 4 },
      outputs: { cientificos: 8 }, batch: 2 } },
  { id: 'liga_neutrons_ficticia', name: '⚙️ Liga de nêutrons fictícia',
    price: 18000, rarity: 'extremamente rara',
    origin: 'Estrelas de nêutrons e remanescentes de supernova.',
    applications: 'Módulos de construção espacial p/ '
      + 'megaconstruções.',
    availability: 'Reserva finita e pequena.',
    extraction: 'Coleta remota com centro de materiais.',
    processing: { inputs: { materiais_avancados: 6 },
      outputs: { construcao_espacial: 8 }, batch: 2 } },
  { id: 'materia_exotica_estavel', name: '🌀 Matéria exótica estável fictícia',
    price: 26000, rarity: 'lendária (ficção)',
    origin: 'Entorno distante de buracos negros/quasares (ficção).',
    applications: 'Componentes tecnológicos de fronteira.',
    availability: 'Reserva mínima; gating máximo.',
    extraction: 'Só observação/coleta remota de altíssimo custo.',
    processing: { inputs: { cientificos: 4 },
      outputs: { componentes: 10 }, batch: 1 } },
];
export const phen23MaterialDef = (id) => PHEN23_MATERIALS
  .find((m) => m.id === id) || null;

// ---------- ciência colaborativa (projetos conjuntos) ----------
export const PHEN23_JOINT = [
  { id: 'atlas_fenomenos', name: '🗺️ Atlas colaborativo de fenômenos',
    area: 'astronomia', stageMin: 2, goalCoins: 6000000, stages: 3,
    stageDays: 40, prestige: 24, science: 900, licenseDay: 9000,
    desc: 'Mapa compartilhado de fenômenos com IP proporcional.' },
  { id: 'rede_pulsares', name: '📡 Rede civilizacional de pulsares',
    area: 'computacao', stageMin: 3, goalCoins: 10000000, stages: 4,
    stageDays: 45, prestige: 34, science: 1400, licenseDay: 15000,
    desc: 'Cronometria e navegação compartilhadas entre civs.' },
  { id: 'banco_materiais_exoticos',
    name: '🧪 Banco de materiais exóticos fictícios',
    area: 'materiais', stageMin: 3, goalCoins: 14000000, stages: 4,
    stageDays: 50, prestige: 42, science: 1800, licenseDay: 20000,
    desc: 'Padrões e amostras fictícias com licenciamento dividido.' },
  { id: 'interferometro_galactico',
    name: '🌊 Interferômetro galáctico fictício',
    area: 'fisica', stageMin: 4, goalCoins: 20000000, stages: 5,
    stageDays: 55, prestige: 56, science: 2600, licenseDay: 30000,
    desc: 'Rede de sensores gravitacionais de escala civilizacional.' },
];
export const phen23JointDef = (id) => PHEN23_JOINT
  .find((j) => j.id === id) || null;

// ---------- eventos científicos contextuais ----------
export const PHEN23_EVENTS = [
  { id: 'janela_supernova', name: '💥 Janela rara de observação',
    context: 'phenomenon',
    desc: 'Um remanescente de supernova entra numa janela curta de '
      + 'observação excepcional (ficção).',
    options: [
      { id: 'observar', label: 'Mobilizar centros', coins: -400000,
        science: 350, note: 'Dados excepcionais coletados.' },
      { id: 'publicar', label: 'Publicar previsão aberta', coins: 0,
        prestige: 8, note: 'Prestígio científico compartilhado.' } ] },
  { id: 'anomalia_dados', name: '🧩 Anomalia nos dados',
    context: 'research',
    desc: 'Modelos apontam uma anomalia consistente que pede '
      + 'recalibração das equipes.',
    options: [
      { id: 'recalibrar', label: 'Recalibrar agora', coins: -250000,
        science: 180, note: 'Modelos corrigidos e mais fortes.' },
      { id: 'conviver', label: 'Trabalhar com a incerteza', coins: 0,
        science: 60, note: 'Progresso mais lento, sem custo.' } ] },
  { id: 'convite_internacional',
    name: '🤝 Convite a projeto internacional',
    context: 'coop',
    desc: 'Civilizações simuladas propõem um programa científico '
      + 'conjunto com IP proporcional.',
    options: [
      { id: 'aceitar', label: 'Aceitar e cofinanciar',
        coins: -500000, prestige: 12, science: 220,
        note: 'Cooperação registrada; resultados divididos.' },
      { id: 'observar', label: 'Observar como convidado', coins: 0,
        science: 80, note: 'Aprendizado sem compromisso.' } ] },
  { id: 'crise_financiamento', name: '📉 Crise de financiamento científico',
    context: 'centers',
    desc: 'Orçamentos apertados ameaçam o ritmo dos centros '
      + '(administrável, sem fechar nada).',
    options: [
      { id: 'proteger', label: 'Proteger o orçamento', coins: -350000,
        prestige: 6, note: 'Equipes mantidas e motivadas.' },
      { id: 'priorizar', label: 'Priorizar projetos-chave', coins: 0,
        science: 40, note: 'Foco preservado com menos frentes.' } ] },
  { id: 'descoberta_preliminar', name: '✨ Descoberta preliminar promissora',
    context: 'discovery',
    desc: 'Sinais preliminares sugerem um fenômeno secundário útil '
      + 'perto de um objeto conhecido.',
    options: [
      { id: 'investigar', label: 'Investigar a fundo',
        coins: -300000, science: 300, note: 'Hipótese confirmada.' },
      { id: 'arquivar', label: 'Arquivar p/ o centro de conhecimento',
        coins: 0, prestige: 5, note: 'Registro público valorizado.' } ] },
  { id: 'festival_ciencia', name: '🎉 Festival civilizacional da ciência',
    context: 'society',
    desc: 'Colônias e habitats pedem um festival de divulgação '
      + 'científica.',
    options: [
      { id: 'realizar', label: 'Realizar o festival', coins: -200000,
        prestige: 10, science: 120,
        note: 'Cultura científica fortalecida.' },
      { id: 'digital', label: 'Edição digital enxuta', coins: -50000,
        prestige: 4, note: 'Alcance menor, custo menor.' } ] },
];
export const phen23EventDef = (id) => PHEN23_EVENTS
  .find((e) => e.id === id) || null;

// ---------- estado / migração aditiva ----------
function defaultPhen23() {
  return { _v23: 1, day: 0, hourCarry: 0, centers: [], missions: [],
    research: [], researchDone: [], discoveriesDone: [],
    discoveriesLog: [], materials: {}, soldToday: {}, soldDay: -1,
    phenomena: {}, joint: [], jointDone: [], prestige: 0, npc: {},
    pendingEvent: null, lastEventDay: -999,
    finance: { revenue: 0, costs: 0, maintenance: 0, payouts: 0,
      refunds: 0, licensing: 0, materialSales: 0 },
    counters: { centersBuilt: 0, missions: 0, missionsDone: 0,
      researchDone: 0, discoveries: 0, jointDone: 0, events: 0,
      materialsCollected: 0, materialsProcessed: 0,
      materialsSold: 0 },
    history: [], series: [], lastAt: 0 };
}
function cleanParticipants23(raw) {
  return (Array.isArray(raw) ? raw : [])
    .slice(0, PHEN23_LIMITS.participants)
    .filter((p) => p && typeof p.id === 'string')
    .map((p) => ({ id: p.id.slice(0, 70),
      name: String(p.name || p.id).slice(0, 60),
      kind: ['origem', 'cidade', 'colonia', 'simulada', 'jogador']
        .includes(p.kind) ? p.kind : 'origem',
      contributed: clamp23(num23(p.contributed), 0, 1e13) }));
}
export function ensurePhen23(state, now) {
  if (state.phenomena23 && state.phenomena23._v23 === 1
    && Array.isArray(state.phenomena23.centers)) {
    return state.phenomena23;
  }
  const base = defaultPhen23();
  const raw = state.phenomena23
    && typeof state.phenomena23 === 'object' ? state.phenomena23 : {};
  const ph = { ...base, ...raw };
  ph.day = clamp23(Math.floor(num23(raw.day)), 0, 365000);
  ph.hourCarry = clamp23(num23(raw.hourCarry), 0, 24);
  ph.prestige = clamp23(Math.floor(num23(raw.prestige)), 0, 1e9);
  ph.centers = (Array.isArray(raw.centers) ? raw.centers : [])
    .filter((c) => c && phen23CenterDef(c.kind))
    .slice(0, PHEN23_LIMITS.centers).map((c) => {
      const def = phen23CenterDef(c.kind);
      return { id: String(c.id || `center23-${c.kind}`).slice(0, 80),
        kind: c.kind,
        name: String(c.name || def.name).slice(0, 80),
        spec: def.areas.includes(c.spec) ? c.spec : def.areas[0],
        level: clamp23(Math.floor(num23(c.level, 1)), 1, 3),
        location: String(c.location || 'origem').slice(0, 70),
        builtDay: clamp23(Math.floor(num23(c.builtDay)), 0, 365000),
        efficiency: clamp23(num23(c.efficiency, 0.92), 0.3, 1),
        cumulativeRevenue: clamp23(num23(c.cumulativeRevenue), 0, 1e14),
        cumulativeCosts: clamp23(num23(c.cumulativeCosts), 0, 1e14),
        lastNetDay: clamp23(num23(c.lastNetDay), -1e9, 1e9) };
    });
  ph.missions = (Array.isArray(raw.missions) ? raw.missions : [])
    .filter((m) => m && phen23Phenomenon(m.phenomenonId)
      && PHEN23_MISSION_KINDS[m.kind])
    .slice(0, PHEN23_LIMITS.missionsActive).map((m) => ({
      id: String(m.id || `mission23-${m.phenomenonId}`).slice(0, 80),
      phenomenonId: m.phenomenonId, kind: m.kind,
      status: ['active', 'suspended'].includes(m.status)
        ? m.status : 'active',
      progressDays: clamp23(num23(m.progressDays), 0, 10000),
      totalDays: clamp23(num23(m.totalDays, 30), 1, 10000),
      costCoins: clamp23(num23(m.costCoins), 0, 1e12),
      risk: clamp23(num23(m.risk), 0, 100),
      riskApplied: !!m.riskApplied,
      participants: cleanParticipants23(m.participants),
      startedDay: clamp23(Math.floor(num23(m.startedDay)), 0, 365000),
    }));
  ph.researchDone = [...new Set((Array.isArray(raw.researchDone)
    ? raw.researchDone : []).filter((id) => phen23ResearchDef(id)))];
  ph.research = (Array.isArray(raw.research) ? raw.research : [])
    .filter((r) => r && phen23ResearchDef(r.id)
      && !ph.researchDone.includes(r.id))
    .slice(0, PHEN23_LIMITS.researchActive).map((r) => {
      const def = phen23ResearchDef(r.id);
      return { id: r.id,
        status: ['active', 'awaiting', 'suspended'].includes(r.status)
          ? r.status : 'awaiting',
        stage: clamp23(Math.floor(num23(r.stage, 1)), 1, def.stages),
        progressDays: clamp23(num23(r.progressDays), 0, def.stageDays),
        spentCoins: clamp23(num23(r.spentCoins), 0, 1e13),
        startedDay: clamp23(Math.floor(num23(r.startedDay)), 0, 365000),
      };
    });
  ph.discoveriesDone = [...new Set(
    (Array.isArray(raw.discoveriesDone) ? raw.discoveriesDone : [])
      .filter((id) => phen23DiscoveryDef(id)))]
    .slice(0, PHEN23_LIMITS.discoveries);
  ph.discoveriesLog = (Array.isArray(raw.discoveriesLog)
    ? raw.discoveriesLog : [])
    .filter((d) => d && phen23DiscoveryDef(d.id))
    .slice(0, PHEN23_LIMITS.discoveries).map((d) => ({
      id: d.id, day: clamp23(Math.floor(num23(d.day)), 0, 365000),
      investment: clamp23(num23(d.investment), 0, 1e13),
      participants: cleanParticipants23(d.participants),
      prestige: clamp23(Math.floor(num23(d.prestige)), 0, 10000) }));
  ph.materials = {};
  for (const def of PHEN23_MATERIALS) {
    ph.materials[def.id] = clamp23(
      num23(raw.materials && raw.materials[def.id]), 0, 1e7);
  }
  ph.soldToday = {};
  if (raw.soldToday && typeof raw.soldToday === 'object') {
    for (const def of PHEN23_MATERIALS) {
      ph.soldToday[def.id] = clamp23(
        num23(raw.soldToday[def.id]), 0, 10000);
    }
  }
  ph.soldDay = clamp23(Math.floor(num23(raw.soldDay, -1)), -1, 365000);
  ph.phenomena = {};
  for (const def of PHEN23_PHENOMENA) {
    const rec = raw.phenomena && raw.phenomena[def.id];
    ph.phenomena[def.id] = rec && typeof rec === 'object' ? {
      knowledge: clamp23(num23(rec.knowledge), 0, 100),
      missionsDone: clamp23(Math.floor(num23(rec.missionsDone)),
        0, 100000),
      missionDays: clamp23(num23(rec.missionDays), 0, 1e9),
      reserve: clamp23(num23(rec.reserve, def.reserve), 0,
        def.reserve),
      collected: clamp23(num23(rec.collected), 0, 1e9),
      lastMissionDay: clamp23(Math.floor(num23(rec.lastMissionDay, -1)),
        -1, 365000),
    } : { knowledge: 0, missionsDone: 0, missionDays: 0,
      reserve: def.reserve, collected: 0, lastMissionDay: -1 };
  }
  ph.joint = (Array.isArray(raw.joint) ? raw.joint : [])
    .filter((j) => j && phen23JointDef(j.kind))
    .slice(0, PHEN23_LIMITS.jointActive).map((j) => {
      const def = phen23JointDef(j.kind);
      return { id: String(j.id || `joint23-${j.kind}`).slice(0, 80),
        kind: j.kind,
        name: String(j.name || def.name).slice(0, 80),
        status: ['planning', 'awaiting', 'active', 'suspended']
          .includes(j.status) ? j.status : 'planning',
        stage: clamp23(Math.floor(num23(j.stage, 1)), 1, def.stages),
        progressDays: clamp23(num23(j.progressDays), 0, def.stageDays),
        escrow: clamp23(num23(j.escrow), 0, 1e13),
        spentCoins: clamp23(num23(j.spentCoins), 0, 1e13),
        participants: cleanParticipants23(j.participants),
        plannedDay: clamp23(Math.floor(num23(j.plannedDay)), 0, 365000),
      };
    });
  ph.jointDone = (Array.isArray(raw.jointDone) ? raw.jointDone : [])
    .filter((j) => j && phen23JointDef(j.kind))
    .slice(0, 20).map((j) => ({ kind: j.kind,
      name: String(j.name || phen23JointDef(j.kind).name).slice(0, 80),
      day: clamp23(Math.floor(num23(j.day)), 0, 365000),
      participants: cleanParticipants23(j.participants),
      prestige: clamp23(Math.floor(num23(j.prestige)), 0, 10000) }));
  ph.npc = {};
  if (raw.npc && typeof raw.npc === 'object') {
    for (const [id, rec] of Object.entries(raw.npc).slice(0, 12)) {
      if (!rec || typeof rec !== 'object') continue;
      ph.npc[String(id).slice(0, 40)] = {
        centers: clamp23(Math.floor(num23(rec.centers)), 0, 24),
        research: clamp23(Math.floor(num23(rec.research)), 0, 16),
        discoveries: clamp23(Math.floor(num23(rec.discoveries)), 0, 8),
        phenomenaKnown: clamp23(Math.floor(num23(rec.phenomenaKnown)),
          0, 10),
        prestige: clamp23(Math.floor(num23(rec.prestige)), 0, 1e9),
      };
    }
  }
  ph.pendingEvent = raw.pendingEvent
    && phen23EventDef(raw.pendingEvent.id) ? {
      id: raw.pendingEvent.id,
      day: clamp23(Math.floor(num23(raw.pendingEvent.day)), 0, 365000),
      expiresDay: clamp23(Math.floor(num23(raw.pendingEvent.expiresDay)),
        0, 365000) } : null;
  ph.lastEventDay = clamp23(Math.floor(num23(raw.lastEventDay, -999)),
    -999, 365000);
  ph.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    ph.finance[k] = clamp23(num23(ph.finance[k]), 0, 1e15);
  }
  ph.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    ph.counters[k] = clamp23(Math.floor(num23(ph.counters[k])), 0, 1e9);
  }
  ph.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-PHEN23_LIMITS.history).map((h) => ({
      day: clamp23(Math.floor(num23(h.day)), 0, 365000),
      category: String(h.category || 'ciencia').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500) }));
  ph.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && typeof s === 'object')
    .slice(-PHEN23_LIMITS.series).map((s) => ({
      day: clamp23(Math.floor(num23(s.day)), 0, 365000),
      centers: clamp23(Math.floor(num23(s.centers)), 0, 100),
      knowledge: clamp23(num23(s.knowledge), 0, 1000),
      discoveries: clamp23(Math.floor(num23(s.discoveries)), 0, 8),
      netDay: clamp23(num23(s.netDay), -1e10, 1e10) }));
  ph.lastAt = clamp23(num23(raw.lastAt), 0, 1e15);
  ph._v23 = 1;
  state.phenomena23 = ph;
  return ph;
}
function record23(ph, category, title, body) {
  ph.history.push({ day: ph.day, category,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (ph.history.length > PHEN23_LIMITS.history) {
    ph.history.splice(0, ph.history.length - PHEN23_LIMITS.history);
  }
}

// ---------- efeitos (pesquisa + descobertas, tetos declarados) ----------
export function phen23Effects(state, now) {
  const ph = ensurePhen23(state, now);
  const has = (id) => ph.researchDone.includes(id);
  const disc = (flag) => ph.discoveriesDone.some(
    (id) => phen23DiscoveryDef(id).flag === flag);
  return {
    observationScience: has('astronomia_avancada_1') ? 1.25 : 1,
    missionRisk: (has('astronomia_avancada_2') ? 0.7 : 1)
      * (disc('missionRisk2') ? 0.85 : 1),
    exoticYield: has('fisica_avancada_1') ? 1.5 : 1,
    physicsYield: has('fisica_avancada_2') ? 1.4 : 1,
    alloyYield: has('materiais_avancada_1') ? 1.5 : 1,
    processingBonus: has('materiais_avancada_2') ? 1 : 0,
    centerEnergy: (has('energia_avancada_1') ? 0.75 : 1)
      * (disc('centerEnergy2') ? 0.85 : 1),
    energyHarvest: has('energia_avancada_2'),
    researchSpeed: (has('computacao_avancada_1') ? 1.3 : 1)
      * (disc('researchSpeed2') ? 1.15 : 1),
    discoveryCost: has('computacao_avancada_2') ? 0.8 : 1,
    bioHarvest: has('biologia_avancada_1'),
    centerUpkeep: has('biologia_avancada_2') ? 0.85 : 1,
    missionCost: has('engenharia_avancada_1') ? 0.8 : 1,
    centerCapacityBonus: has('engenharia_avancada_2') ? 1 : 0,
    knowledgeGain: has('planetarios_avancada_1') ? 1.5 : 1,
    discoveryPrestige: has('planetarios_avancada_2') ? 1.5 : 1,
    centerScience: disc('centerScience') ? 1.1 : 1,
    centerRevenue: disc('centerRevenue') ? 1.15 : 1,
    materialYield: disc('materialYield') ? 1.25 : 1,
    missionSpeed: disc('missionSpeed') ? 0.9 : 1,
    missionScience: disc('missionScience') ? 1.15 : 1,
    prestigeBonus: disc('missionScience') ? 1.2 : 1,
  };
}

// ---------- capacidade / equipes / participantes ----------
export function phen23Capacity(state, now) {
  const ph = ensurePhen23(state, now);
  const fx = phen23Effects(state, now);
  const slots = ph.centers.reduce((s, c) => s
    + (phen23CenterDef(c.kind).capacity + fx.centerCapacityBonus)
    * c.level, 0);
  const teams = ph.centers.reduce((s, c) => s
    + phen23CenterDef(c.kind).teams * c.level, 0);
  const used = ph.research.filter((r) => r.status === 'active').length
    + ph.missions.filter((m) => m.status === 'active').length
    + ph.joint.filter((j) => j.status === 'active').length;
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const megaPop = ((state.megastructures22
    && state.megastructures22.built) || [])
    .reduce((s, b) => s + num23(b.pop), 0);
  const popBase = Math.max(0, state.population || 0)
    + sp.colonies.reduce((s, c) => s + (c.pop || 0), 0)
    + co.distantColonies.reduce((s, c) => s + (c.pop || 0), 0)
    + megaPop;
  const researcherPool = Math.round(300 + popBase * 0.02);
  const teamFactor = teams <= 0 ? 0
    : round23(clamp23(researcherPool / teams, 0.35, 1));
  const byArea = {};
  for (const area of Object.keys(PHEN23_AREAS)) {
    byArea[area] = { centers: 0, teams: 0, specialized: false };
  }
  for (const c of ph.centers) {
    const def = phen23CenterDef(c.kind);
    const universal = def.areas.length >= 8;
    for (const area of def.areas) {
      byArea[area].centers += 1;
      byArea[area].teams += Math.round(def.teams * c.level
        * (universal ? 0.7 : 1));
      if (c.spec === area && !universal) {
        byArea[area].specialized = true;
      }
    }
  }
  return { slots, used, free: Math.max(0, slots - used), teams,
    researcherPool, teamFactor, byArea,
    note: 'Capacidade = slots dos centros (×nível); equipes '
      + 'agregadas limitadas pela população (origem/colônias/'
      + 'habitats gigantescos): falta de pesquisadores reduz o ritmo '
      + '(piso 35%), sem punição destrutiva.' };
}
function specFactor23(state, area, now) {
  const ph = ensurePhen23(state, now);
  let best = 0;
  for (const c of ph.centers) {
    const def = phen23CenterDef(c.kind);
    if (!def.areas.includes(area)) continue;
    const universal = def.areas.length >= 8;
    const factor = universal ? 0.7
      : c.spec === area ? 1 : 0.8;
    best = Math.max(best, factor * (0.85 + c.level * 0.15));
  }
  return round23(clamp23(best, 0, 1.3));
}
export function phen23Participants(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const out = [{ id: 'origem',
    name: `🏠 ${state.cityName || 'Origem'}`, kind: 'origem',
    pop: Math.round(state.population || 0) }];
  for (const city of ((state.empire && state.empire.cities) || [])
    .slice(1)) {
    out.push({ id: `cidade:${city.id}`,
      name: `🏙️ ${city.name || city.id}`, kind: 'cidade',
      pop: Math.round(city.population || 0) });
  }
  for (const c of sp.colonies) {
    out.push({ id: `colonia:${c.id}`, name: `🪐 ${c.name}`,
      kind: 'colonia', pop: Math.round(c.pop || 0) });
  }
  for (const c of co.distantColonies) {
    out.push({ id: `distante:${c.id}`, name: `🌌 ${c.name}`,
      kind: 'colonia', pop: Math.round(c.pop || 0) });
  }
  for (const civ of NPC_CIVILIZATIONS) {
    out.push({ id: `simulada:${civ.id}`,
      name: `${civ.emoji || '🏳️'} ${civ.name} (simulada)`,
      kind: 'simulada', pop: 0 });
  }
  return out;
}
function sharesOf23(participants) {
  const total = participants.reduce((s, p) => s + p.contributed, 0);
  return participants.map((p) => ({ ...p,
    sharePct: total > 0
      ? round23(p.contributed / total * 100) : 0,
    ipSharePct: total > 0
      ? round23(p.contributed / total * 100) : 0 }));
}

// ---------- gating real (estágio/classificação/ciência/energia/equip.) ----------
function baseGate23(state, def, now) {
  const gate = cosmosUnlocked(state, now);
  if (!gate.ok) return { ok: false, error: gate.error, missing: [gate.error] };
  const stage = postPlanetaryStage(state, now);
  const cls = civilizationClassification(state, now);
  const bal = energyBalance(state, ensureCosmos(state, now));
  const science = (state.world.science.done || []).length;
  const missing = [];
  if (stage.index < (def.stageMin || 0)) {
    missing.push(`estágio pós-planetário ${def.stageMin} `
      + `(você: ${stage.index} — ${stage.current.name})`);
  }
  if (cls.index < (def.classMin || 0)) {
    missing.push(`classificação ${def.classMin} (você: ${cls.index} `
      + `— ${cls.current.name})`);
  }
  if (science < (def.scienceMin || 0)) {
    missing.push(`ciência ${def.scienceMin} projetos (você: ${science})`);
  }
  if (bal.production < (def.energyMin || 0)) {
    missing.push(`produção energética ${def.energyMin}/dia `
      + `(você: ${Math.round(bal.production)})`);
  }
  return { ok: missing.length === 0, missing, stage,
    classification: cls, science,
    energyProduction: Math.round(bal.production),
    error: missing.length ? `Requer ${missing.join('; ')}.` : null };
}
export function phen23PhenomenonGate(state, phenomenonId, now) {
  const def = phen23Phenomenon(phenomenonId);
  if (!def) return { ok: false, error: 'Fenômeno desconhecido.' };
  const base = baseGate23(state, def, now);
  const ph = ensurePhen23(state, now);
  const missing = [...(base.missing || [])];
  const equipment = specFactor23(state, def.area, now);
  if (equipment <= 0) {
    missing.push(`equipamento: centro científico de `
      + `${PHEN23_AREAS[def.area].name} (especialização)`);
  }
  const activeHere = ph.missions
    .filter((m) => m.phenomenonId === phenomenonId).length;
  if (activeHere >= 2) {
    missing.push('teto de 2 missões simultâneas neste fenômeno');
  }
  return { ...base, ok: missing.length === 0, def, equipment,
    missing, error: missing.length
      ? `Requer ${missing.join('; ')}.` : null,
    record: { ...ph.phenomena[phenomenonId] } };
}
export function phen23CenterGate(state, kind, now) {
  const def = phen23CenterDef(kind);
  if (!def) return { ok: false, error: 'Centro desconhecido.' };
  const base = baseGate23(state, def, now);
  const ph = ensurePhen23(state, now);
  const missing = [...(base.missing || [])];
  const count = ph.centers.filter((c) => c.kind === kind).length;
  if (count >= def.cap) {
    missing.push(`teto rígido de ${def.cap} deste centro atingido`);
  }
  if (ph.centers.length >= PHEN23_LIMITS.centers) {
    missing.push('limite total de centros científicos atingido');
  }
  return { ...base, ok: missing.length === 0, def, count, missing,
    error: missing.length ? `Requer ${missing.join('; ')}.` : null };
}
export function phen23ResearchGate(state, researchId, now) {
  const def = phen23ResearchDef(researchId);
  if (!def) return { ok: false, error: 'Pesquisa desconhecida.' };
  const base = baseGate23(state, def, now);
  const ph = ensurePhen23(state, now);
  const missing = [...(base.missing || [])];
  if (ph.researchDone.includes(researchId)) {
    missing.push('pesquisa já concluída (benefício ativo)');
  }
  if (ph.research.some((r) => r.id === researchId)) {
    missing.push('pesquisa já em andamento');
  }
  if (def.requires && !ph.researchDone.includes(def.requires)) {
    missing.push(`pesquisa anterior: `
      + `${phen23ResearchDef(def.requires).name}`);
  }
  if (specFactor23(state, def.area, now) <= 0) {
    missing.push(`centro científico de ${PHEN23_AREAS[def.area].name}`);
  }
  ensureWorld(state, now);
  if ((state.world.science.points || 0) < def.points) {
    missing.push(`pontos de ciência ${def.points} (pool existente; `
      + `você: ${Math.floor(state.world.science.points || 0)})`);
  }
  return { ...base, ok: missing.length === 0, def, missing,
    error: missing.length ? `Requer ${missing.join('; ')}.` : null };
}

function spend23(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) {
    return { ok: false, error: 'Moedas insuficientes (precisa 🪙 '
      + `${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins -= cost;
  addLedger(state, 'phenomena', desc, -cost, 0, now);
  return { ok: true, cost };
}
function payCosmosMaterials23(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [k, v] of Object.entries(materials || {})) {
    if ((co.resources[k] || 0) < v) {
      const res = cosmosResource(k);
      return { ok: false, error: `Material insuficiente: `
        + `${res ? res.name : k} (precisa ${v}, tem `
        + `${Math.floor(co.resources[k] || 0)}).` };
    }
  }
  for (const [k, v] of Object.entries(materials || {})) {
    co.resources[k] = Math.max(0, (co.resources[k] || 0) - v);
  }
  return { ok: true };
}
function refundCosmosMaterials23(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [k, v] of Object.entries(materials || {})) {
    if (v > 0) co.resources[k] = Math.min(1e7, (co.resources[k] || 0) + v);
  }
}
function grantScience23(state, points, now) {
  ensureWorld(state, now);
  const gain = Math.max(0, Math.round(points));
  state.world.science.points = Math.min(100000,
    (state.world.science.points || 0) + gain);
  state.world.science.totalEarned = Math.min(10000000,
    (state.world.science.totalEarned || 0) + gain);
  return gain;
}

// ---------- centros: construir / melhorar / especializar ----------
export function buildPhen23Center(state, kind, opts = {}, now) {
  const gate = phen23CenterGate(state, kind, now);
  if (!gate.ok) return gate;
  const ph = ensurePhen23(state, now);
  const def = gate.def;
  const spec = def.areas.includes(opts.spec) ? opts.spec : def.areas[0];
  const nodes = postPlanetaryNodes(state, now);
  const location = nodes.some((n) => n.id === opts.location)
    ? opts.location : 'origem';
  const paidMaterials = payCosmosMaterials23(state, def.materials);
  if (!paidMaterials.ok) return paidMaterials;
  const paid = spend23(state, def.coins,
    `Centro científico: ${def.name}`, now);
  if (!paid.ok) {
    refundCosmosMaterials23(state, def.materials);
    return paid;
  }
  const center = { id: `center23-${kind}-${ph.day}-`
    + `${ph.counters.centersBuilt}`, kind, name: def.name, spec,
    level: 1, location, builtDay: ph.day, efficiency: 0.92,
    cumulativeRevenue: 0, cumulativeCosts: 0, lastNetDay: 0 };
  ph.centers.push(center);
  ph.counters.centersBuilt += 1;
  ph.finance.costs += paid.cost;
  record23(ph, 'centro', `Centro construído: ${def.name}`,
    `Especialização ${PHEN23_AREAS[spec].name}; capacidade `
    + `${def.capacity} slots, equipes agregadas ${def.teams}, `
    + `manutenção 🪙 ${def.upkeepDay.toLocaleString('pt-BR')}/dia, `
    + `energia ${def.energyUse}/dia (rede cósmica F14).`);
  worldRecordHistory(state, 'civilizacao',
    `Centro científico: ${def.name}`,
    `${def.benefit} Especialização: ${PHEN23_AREAS[spec].name}.`, now);
  return { ok: true, center, cost: paid.cost };
}
export function upgradePhen23Center(state, centerId, now) {
  const ph = ensurePhen23(state, now);
  const center = ph.centers.find((c) => c.id === centerId);
  if (!center) return { ok: false, error: 'Centro não encontrado.' };
  if (center.level >= 3) {
    return { ok: false, error: 'Centro já está no nível máximo (3).' };
  }
  const def = phen23CenterDef(center.kind);
  const coins = Math.round(def.coins * 0.7 * center.level);
  const materials = Object.fromEntries(Object.entries(def.materials)
    .map(([k, v]) => [k, Math.ceil(v * 0.6 * center.level)]));
  const paidMaterials = payCosmosMaterials23(state, materials);
  if (!paidMaterials.ok) return paidMaterials;
  const paid = spend23(state, coins,
    `Melhoria de centro: ${def.name}`, now);
  if (!paid.ok) {
    refundCosmosMaterials23(state, materials);
    return paid;
  }
  center.level += 1;
  ph.finance.costs += paid.cost;
  record23(ph, 'centro', `Centro melhorado: ${def.name}`,
    `Nível ${center.level}: capacidade/equipes/ciência sobem; `
    + 'manutenção e energia acompanham o nível.');
  return { ok: true, center, cost: paid.cost };
}
export function setPhen23CenterSpec(state, centerId, spec, now) {
  const ph = ensurePhen23(state, now);
  const center = ph.centers.find((c) => c.id === centerId);
  if (!center) return { ok: false, error: 'Centro não encontrado.' };
  const def = phen23CenterDef(center.kind);
  if (!def.areas.includes(spec)) {
    return { ok: false, error: 'Especialização fora das áreas '
      + 'deste centro.' };
  }
  center.spec = spec;
  return { ok: true, center,
    note: `Especialização: ${PHEN23_AREAS[spec].name} (ritmo pleno `
      + 'na área; demais áreas do centro a 80%).' };
}

// ---------- missões a fenômenos ----------
export function phen23MissionQuote(state, phenomenonId, kind, now, opts = {}) {
  const def = phen23Phenomenon(phenomenonId);
  const kindDef = PHEN23_MISSION_KINDS[kind];
  if (!def || !kindDef) {
    return { ok: false, error: 'Fenômeno/tipo de missão desconhecido.' };
  }
  const fx = phen23Effects(state, now);
  const gate = opts.gate || phen23PhenomenonGate(state, phenomenonId, now);
  const coins = Math.round((400000 + def.distance * 12000)
    * kindDef.costMult * fx.missionCost);
  const totalDays = Math.max(10, Math.round(
    (20 + def.distance * 0.9) * kindDef.daysMult * fx.missionSpeed));
  const materials = { cientificos: Math.ceil(def.distance / 8),
    energeticos: Math.ceil(def.distance / 6) };
  const risk = Math.round(clamp23(def.risk * fx.missionRisk
    * (kind === 'coleta' ? 1.15 : kind === 'observacao' ? 0.8 : 1),
  5, 85));
  return { ok: gate.ok, error: gate.error, gate, def, kindDef, coins,
    totalDays, materials, risk,
    note: 'Risco abstrato limitado: no máximo atraso de 15% e custo '
      + 'extra de 5% da missão (determinístico, registrado). Sem '
      + 'combate, sem destruição, sem perda de progresso.' };
}
export function startPhen23Mission(state, phenomenonId, kind = 'observacao',
  opts = {}, now) {
  const quote = phen23MissionQuote(state, phenomenonId, kind, now);
  if (!quote.def) return quote;
  if (!quote.ok) return quote;
  const ph = ensurePhen23(state, now);
  if (ph.missions.length >= PHEN23_LIMITS.missionsActive) {
    return { ok: false, error: 'Limite de missões simultâneas '
      + 'atingido (capacidade dos centros).' };
  }
  const capacity = phen23Capacity(state, now);
  if (capacity.free <= 0) {
    return { ok: false, error: 'Sem capacidade livre nos centros '
      + 'científicos (slots ocupados por pesquisa/missões).' };
  }
  const options = phen23Participants(state, now);
  const wanted = Array.isArray(opts.participants)
    ? opts.participants.map(String) : [];
  const participants = [{ ...options[0], contributed: 0 }];
  for (const id of wanted) {
    const found = options.find((o) => o.id === id);
    if (found && found.id !== 'origem'
      && participants.length < PHEN23_LIMITS.participants
      && !participants.some((p) => p.id === id)) {
      participants.push({ id: found.id, name: found.name,
        kind: found.kind, contributed: 0 });
    }
  }
  const partners = participants.filter((p) => p.id !== 'origem');
  const partnerSharePct = partners.length
    ? Math.min(40, partners.length * 12) : 0;
  const partnerCoins = Math.round(quote.coins * partnerSharePct / 100);
  const due = quote.coins - partnerCoins;
  const paidMaterials = payCosmosMaterials23(state, quote.materials);
  if (!paidMaterials.ok) return paidMaterials;
  const paid = spend23(state, due,
    `Missão científica: ${quote.def.name}`, now);
  if (!paid.ok) {
    refundCosmosMaterials23(state, quote.materials);
    return paid;
  }
  participants[0].contributed += due;
  if (partners.length && partnerCoins > 0) {
    const each = Math.round(partnerCoins / partners.length);
    for (const partner of partners) partner.contributed += each;
  }
  const mission = { id: `mission23-${phenomenonId}-${ph.day}-`
    + `${ph.counters.missions}`, phenomenonId, kind,
    status: 'active', progressDays: 0, totalDays: quote.totalDays,
    costCoins: quote.coins, risk: quote.risk, riskApplied: false,
    participants, startedDay: ph.day };
  ph.missions.push(mission);
  ph.counters.missions += 1;
  ph.finance.costs += due;
  record23(ph, 'missao',
    `Missão iniciada: ${quote.def.name}`,
    `${quote.kindDef.name}; ${quote.totalDays} dias, distância `
    + `${quote.def.distance}, risco abstrato ${quote.risk}/100. `
    + quote.note);
  return { ok: true, mission, quote, partnerCoins,
    shares: sharesOf23(participants) };
}
export function setPhen23MissionStatus(state, missionId, action, now) {
  const ph = ensurePhen23(state, now);
  const mission = ph.missions.find((m) => m.id === missionId);
  if (!mission) return { ok: false, error: 'Missão não encontrada.' };
  if (action === 'suspend') {
    mission.status = 'suspended';
    return { ok: true, mission, note: 'Missão suspensa: progresso '
      + 'preservado, sem custo.' };
  }
  if (action === 'resume') {
    mission.status = 'active';
    return { ok: true, mission, note: 'Missão retomada sem custo.' };
  }
  if (action === 'cancel') {
    ph.missions = ph.missions.filter((m) => m.id !== missionId);
    record23(ph, 'missao', 'Missão cancelada',
      `${phen23Phenomenon(mission.phenomenonId).name}: custos já `
      + 'investidos não voltam (declarado); conhecimento já obtido '
      + 'permanece.');
    return { ok: true, note: PHEN23_CANCEL_RULE };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}

// ---------- pesquisa longa em etapas ----------
function researchStageQuote23(def) {
  return { coins: Math.round(def.coins / def.stages),
    materials: Object.fromEntries(Object.entries(def.materials)
      .map(([k, v]) => [k, Math.ceil(v / def.stages)])) };
}
export function startPhen23Research(state, researchId, now) {
  const gate = phen23ResearchGate(state, researchId, now);
  if (!gate.ok) return gate;
  const ph = ensurePhen23(state, now);
  if (ph.research.length >= PHEN23_LIMITS.researchActive) {
    return { ok: false, error: 'Limite de pesquisas simultâneas '
      + 'atingido.' };
  }
  const capacity = phen23Capacity(state, now);
  if (capacity.free <= 0) {
    return { ok: false, error: 'Sem capacidade livre nos centros '
      + 'científicos para uma nova pesquisa.' };
  }
  const def = gate.def;
  ensureWorld(state, now);
  state.world.science.points -= def.points;
  const project = { id: researchId, status: 'awaiting', stage: 1,
    progressDays: 0, spentCoins: 0, startedDay: ph.day };
  ph.research.push(project);
  record23(ph, 'pesquisa', `Pesquisa iniciada: ${def.name}`,
    `${PHEN23_AREAS[def.area].name}; ${def.points} pontos do pool `
    + `de ciência existente, ${def.stages} etapas de `
    + `${def.stageDays} dias. Benefício: ${def.benefit} `
    + PHEN23_CANCEL_RULE);
  return { ok: true, project, def,
    stageQuote: researchStageQuote23(def),
    cancelRule: PHEN23_CANCEL_RULE };
}
export function fundPhen23ResearchStage(state, researchId, now) {
  const ph = ensurePhen23(state, now);
  const project = ph.research.find((r) => r.id === researchId);
  if (!project) return { ok: false, error: 'Pesquisa não encontrada.' };
  if (project.status === 'active') {
    return { ok: false, error: 'Etapa já financiada e em andamento.' };
  }
  if (project.status === 'suspended') {
    return { ok: false, error: 'Pesquisa suspensa: retome antes.' };
  }
  const def = phen23ResearchDef(researchId);
  const quote = researchStageQuote23(def);
  const paidMaterials = payCosmosMaterials23(state, quote.materials);
  if (!paidMaterials.ok) return paidMaterials;
  const paid = spend23(state, quote.coins,
    `Pesquisa ${def.name} — etapa ${project.stage}`, now);
  if (!paid.ok) {
    refundCosmosMaterials23(state, quote.materials);
    return paid;
  }
  project.spentCoins += quote.coins;
  project.status = 'active';
  project.progressDays = 0;
  ph.finance.costs += paid.cost;
  record23(ph, 'pesquisa',
    `${def.name}: etapa ${project.stage}/${def.stages}`,
    `Custo da etapa 🪙 ${quote.coins.toLocaleString('pt-BR')}; `
    + 'ritmo por especialização/equipes/energia dos centros.');
  return { ok: true, project, cost: paid.cost, quote };
}
export function setPhen23ResearchStatus(state, researchId, action, now) {
  const ph = ensurePhen23(state, now);
  const project = ph.research.find((r) => r.id === researchId);
  if (!project) return { ok: false, error: 'Pesquisa não encontrada.' };
  if (action === 'suspend') {
    if (project.status !== 'active') {
      return { ok: false, error: 'Só suspende etapa em andamento.' };
    }
    project.status = 'suspended';
    return { ok: true, project, note: PHEN23_CANCEL_RULE };
  }
  if (action === 'resume') {
    if (project.status !== 'suspended') {
      return { ok: false, error: 'Pesquisa não está suspensa.' };
    }
    project.status = 'active';
    return { ok: true, project, note: 'Retomada sem custo.' };
  }
  if (action === 'cancel') {
    ph.research = ph.research.filter((r) => r.id !== researchId);
    record23(ph, 'pesquisa', 'Pesquisa cancelada',
      `${phen23ResearchDef(researchId).name}: pontos/moedas já `
      + 'investidos não voltam (regra exibida antes).');
    return { ok: true, note: PHEN23_CANCEL_RULE };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}

// ---------- descobertas raras (condições reais, não repetitivas) ----------
export function phen23DiscoveryCheck(state, discoveryId, now) {
  const def = phen23DiscoveryDef(discoveryId);
  if (!def) return { ok: false, error: 'Descoberta desconhecida.' };
  const ph = ensurePhen23(state, now);
  const fx = phen23Effects(state, now);
  const rec = ph.phenomena[def.phenomenonId];
  const phenomenon = phen23Phenomenon(def.phenomenonId);
  const investment = Math.round(def.investment * fx.discoveryCost);
  const conditions = [
    { id: 'conhecimento', ok: rec.knowledge >= def.knowledgeMin,
      label: `conhecimento de ${phenomenon.name} ≥ `
        + `${def.knowledgeMin} (você: ${Math.floor(rec.knowledge)})` },
    { id: 'missoes', ok: rec.missionsDone >= def.missionsMin,
      label: `missões concluídas no fenômeno ≥ ${def.missionsMin} `
        + `(você: ${rec.missionsDone})` },
    { id: 'pesquisa', ok: ph.researchDone.includes(def.requiresResearch),
      label: `pesquisa ${phen23ResearchDef(def.requiresResearch).name}` },
    { id: 'equipamento', ok: specFactor23(state, def.area, now) > 0,
      label: `centro especializado em ${PHEN23_AREAS[def.area].name}` },
    { id: 'investimento', ok: state.coins >= investment,
      label: `investimento 🪙 ${investment.toLocaleString('pt-BR')}` },
  ];
  if (def.coop) {
    const coopDone = ph.jointDone.length > 0
      || ph.joint.some((j) => j.participants
        .some((p) => p.kind === 'simulada'));
    conditions.push({ id: 'cooperacao', ok: coopDone,
      label: 'cooperação científica (projeto conjunto com '
        + 'civilização simulada rotulada ou concluído)' });
  }
  const done = ph.discoveriesDone.includes(discoveryId);
  const missing = conditions.filter((c) => !c.ok).map((c) => c.label);
  return { ok: !done && missing.length === 0, def, done, conditions,
    missing, investment, record: { ...rec },
    error: done ? 'Descoberta já registrada (não repetitiva).'
      : missing.length ? `Condições faltando: ${missing.join('; ')}.`
        : null };
}
export function claimPhen23Discovery(state, discoveryId, opts = {}, now) {
  const check = phen23DiscoveryCheck(state, discoveryId, now);
  if (!check.ok) return check;
  const ph = ensurePhen23(state, now);
  const fx = phen23Effects(state, now);
  const paid = spend23(state, check.investment,
    `Descoberta rara: ${check.def.name}`, now);
  if (!paid.ok) return paid;
  const options = phen23Participants(state, now);
  const wanted = Array.isArray(opts.participants)
    ? opts.participants.map(String) : [];
  const participants = [{ ...options[0],
    contributed: check.investment }];
  for (const id of wanted) {
    const found = options.find((o) => o.id === id);
    if (found && found.id !== 'origem'
      && participants.length < PHEN23_LIMITS.participants
      && !participants.some((p) => p.id === id)) {
      participants.push({ id: found.id, name: found.name,
        kind: found.kind, contributed: 0 });
    }
  }
  const prestige = Math.round(check.def.prestige
    * fx.discoveryPrestige * fx.prestigeBonus);
  ph.discoveriesDone.push(discoveryId);
  ph.discoveriesLog.push({ id: discoveryId, day: ph.day,
    investment: check.investment, participants, prestige });
  ph.counters.discoveries += 1;
  ph.prestige += prestige;
  ph.finance.costs += paid.cost;
  record23(ph, 'descoberta', `Descoberta rara: ${check.def.name}`,
    `${check.def.effect} Prestígio +${prestige} (não comprável). `
    + 'Condições reais verificadas; registro único no centro de '
    + 'conhecimento.');
  worldRecordHistory(state, 'civilizacao',
    `Descoberta rara: ${check.def.name}`,
    `${check.def.effect} Prestígio +${prestige}.`, now);
  return { ok: true, discovery: check.def, prestige,
    investment: check.investment, shares: sharesOf23(participants) };
}

// ---------- materiais: vender (mercado) / processar (conservação) ----------
export function sellPhen23Material(state, materialId, qty, now) {
  const def = phen23MaterialDef(materialId);
  if (!def) return { ok: false, error: 'Material desconhecido.' };
  const ph = ensurePhen23(state, now);
  if (ph.soldDay !== ph.day) {
    ph.soldDay = ph.day;
    ph.soldToday = {};
  }
  const soldToday = num23(ph.soldToday[materialId]);
  const capLeft = Math.max(0,
    PHEN23_LIMITS.sellCapDayPerMaterial - soldToday);
  const n = clamp23(Math.floor(num23(qty)), 1, 10000);
  if (capLeft <= 0) {
    return { ok: false, error: 'Teto diário de venda deste material '
      + `atingido (${PHEN23_LIMITS.sellCapDayPerMaterial}/dia; `
      + 'mercado sem inflação descontrolada).' };
  }
  const amount = Math.min(n, capLeft, Math.floor(ph.materials[materialId]));
  if (amount <= 0) return { ok: false, error: 'Estoque insuficiente.' };
  ph.materials[materialId] -= amount;
  ph.soldToday[materialId] = soldToday + amount;
  const revenue = Math.round(def.price * amount * 0.9);
  state.coins += revenue;
  ph.finance.revenue += revenue;
  ph.finance.materialSales += revenue;
  ph.counters.materialsSold += amount;
  addLedger(state, 'phenomena',
    `Venda de material: ${def.name} ×${amount}`, revenue, 0, now);
  return { ok: true, amount, revenue, capLeft: capLeft - amount,
    note: 'Preço de referência com spread de 10% e teto diário '
      + 'por material.' };
}
export function processPhen23Material(state, materialId, batches = 1, now) {
  const def = phen23MaterialDef(materialId);
  if (!def) return { ok: false, error: 'Material desconhecido.' };
  const ph = ensurePhen23(state, now);
  const fx = phen23Effects(state, now);
  const n = clamp23(Math.floor(num23(batches, 1)), 1, 50);
  const needMaterial = def.processing.batch * n;
  if (ph.materials[materialId] < needMaterial) {
    return { ok: false, error: `Estoque insuficiente de ${def.name} `
      + `(precisa ${needMaterial} p/ ${n} lote(s)).` };
  }
  const inputs = Object.fromEntries(
    Object.entries(def.processing.inputs)
      .map(([k, v]) => [k, v * n]));
  const paid = payCosmosMaterials23(state, inputs);
  if (!paid.ok) return paid;
  ph.materials[materialId] -= needMaterial;
  const co = ensureCosmos(state, now);
  const outputs = {};
  for (const [k, v] of Object.entries(def.processing.outputs)) {
    outputs[k] = (v + fx.processingBonus) * n;
    co.resources[k] = Math.min(1e7, (co.resources[k] || 0) + outputs[k]);
  }
  ph.counters.materialsProcessed += needMaterial;
  const inputValue = def.price * needMaterial + Object.entries(inputs)
    .reduce((s, [k, v]) => s + v * (cosmosResource(k)?.price || 0), 0);
  const outputValue = Object.entries(outputs)
    .reduce((s, [k, v]) => s + v * (cosmosResource(k)?.price || 0), 0);
  record23(ph, 'material', `Processamento: ${def.name}`,
    `${needMaterial} un. + insumos → recursos cósmicos existentes `
    + '(indústria/megaconstruções). Conservação: saída '
    + `🪙 ${outputValue.toLocaleString('pt-BR')} < entrada `
    + `🪙 ${inputValue.toLocaleString('pt-BR')} em valor de referência.`);
  return { ok: true, batches: n, consumed: needMaterial, inputs,
    outputs, inputValue, outputValue };
}

// ---------- ciência colaborativa offline (simuladas rotuladas) ----------
export function planPhen23Joint(state, kind, opts = {}, now) {
  const def = phen23JointDef(kind);
  if (!def) return { ok: false, error: 'Projeto conjunto desconhecido.' };
  const base = baseGate23(state,
    { stageMin: def.stageMin, classMin: 3, scienceMin: 12 }, now);
  if (!base.ok) return base;
  const ph = ensurePhen23(state, now);
  if (ph.joint.length >= PHEN23_LIMITS.jointActive) {
    return { ok: false, error: 'Limite de projetos conjuntos '
      + 'simultâneos atingido.' };
  }
  if (specFactor23(state, def.area, now) <= 0) {
    return { ok: false, error: 'Requer centro científico de '
      + `${PHEN23_AREAS[def.area].name}.` };
  }
  const options = phen23Participants(state, now);
  const wanted = Array.isArray(opts.participants)
    ? opts.participants.map(String) : [];
  const participants = [{ ...options[0], contributed: 0 }];
  for (const id of wanted) {
    const found = options.find((o) => o.id === id);
    if (found && found.id !== 'origem'
      && participants.length < PHEN23_LIMITS.participants
      && !participants.some((p) => p.id === id)) {
      participants.push({ id: found.id, name: found.name,
        kind: found.kind, contributed: 0 });
    }
  }
  if (participants.length < 2) {
    return { ok: false, error: 'Ciência colaborativa exige ao menos '
      + 'um parceiro (colônia/cidade/civilização simulada rotulada).' };
  }
  const project = { id: `joint23-${kind}-${ph.day}-`
    + `${ph.counters.jointDone + ph.joint.length}`, kind,
    name: String(opts.name || def.name).slice(0, 80),
    status: 'planning', stage: 1, progressDays: 0, escrow: 0,
    spentCoins: 0, participants, plannedDay: ph.day };
  ph.joint.push(project);
  record23(ph, 'colaborativa', `Projeto conjunto: ${def.name}`,
    `Meta 🪙 ${def.goalCoins.toLocaleString('pt-BR')} em `
    + `${def.stages} etapas; participantes: `
    + `${participants.map((p) => p.name).join(', ')}. `
    + PHEN23_IP_RULE + ' ' + PHEN23_CANCEL_RULE);
  return { ok: true, project, def, ipRule: PHEN23_IP_RULE,
    cancelRule: PHEN23_CANCEL_RULE };
}
export function contributePhen23Joint(state, projectId, coins, now) {
  const ph = ensurePhen23(state, now);
  const project = ph.joint.find((j) => j.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  const amount = clamp23(Math.floor(num23(coins)), 1, 1e12);
  const paid = spend23(state, amount,
    `Escrow ciência colaborativa: ${phen23JointDef(project.kind).name}`,
    now);
  if (!paid.ok) return paid;
  project.escrow += amount;
  const origin = project.participants.find((p) => p.id === 'origem')
    || project.participants[0];
  origin.contributed += amount;
  record23(ph, 'colaborativa', 'Contribuição ao escrow conjunto',
    `🪙 ${amount.toLocaleString('pt-BR')} da origem; escrow `
    + `🪙 ${project.escrow.toLocaleString('pt-BR')}. `
    + PHEN23_IP_RULE);
  return { ok: true, project, shares: sharesOf23(project.participants) };
}
export function fundPhen23JointStage(state, projectId, now) {
  const ph = ensurePhen23(state, now);
  const project = ph.joint.find((j) => j.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  if (project.status === 'active') {
    return { ok: false, error: 'Etapa já financiada e em andamento.' };
  }
  if (project.status === 'suspended') {
    return { ok: false, error: 'Projeto suspenso: retome antes.' };
  }
  const capacity = phen23Capacity(state, now);
  if (capacity.free <= 0) {
    return { ok: false, error: 'Sem capacidade livre nos centros.' };
  }
  const def = phen23JointDef(project.kind);
  const stageCoins = Math.round(def.goalCoins / def.stages);
  const partners = project.participants.filter((p) => p.id !== 'origem');
  const partnerSharePct = partners.length
    ? Math.min(40, partners.length * 12) : 0;
  const partnerCoins = Math.round(stageCoins * partnerSharePct / 100);
  const fromEscrow = Math.min(project.escrow,
    Math.max(0, stageCoins - partnerCoins));
  const due = stageCoins - partnerCoins - fromEscrow;
  const paid = spend23(state, due,
    `Ciência colaborativa ${def.name} — etapa ${project.stage}`, now);
  if (!paid.ok) return paid;
  project.escrow -= fromEscrow;
  project.spentCoins += stageCoins;
  const origin = project.participants.find((p) => p.id === 'origem')
    || project.participants[0];
  origin.contributed += due + fromEscrow;
  if (partners.length && partnerCoins > 0) {
    const each = Math.round(partnerCoins / partners.length);
    for (const partner of partners) partner.contributed += each;
  }
  project.status = 'active';
  project.progressDays = 0;
  ph.finance.costs += due;
  record23(ph, 'colaborativa',
    `${def.name}: etapa ${project.stage}/${def.stages}`,
    `Custo 🪙 ${stageCoins.toLocaleString('pt-BR')} (origem `
    + `🪙 ${(due + fromEscrow).toLocaleString('pt-BR')}, parceiros `
    + `🪙 ${partnerCoins.toLocaleString('pt-BR')}). Divisão de `
    + 'custos/resultados/IP nas shares.');
  return { ok: true, project, cost: due, partnerCoins,
    shares: sharesOf23(project.participants) };
}
export function setPhen23JointStatus(state, projectId, action, now) {
  const ph = ensurePhen23(state, now);
  const project = ph.joint.find((j) => j.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  const def = phen23JointDef(project.kind);
  if (action === 'suspend') {
    if (project.status !== 'active') {
      return { ok: false, error: 'Só suspende etapa em andamento.' };
    }
    project.status = 'suspended';
    return { ok: true, project, note: PHEN23_CANCEL_RULE };
  }
  if (action === 'resume') {
    if (project.status !== 'suspended') {
      return { ok: false, error: 'Projeto não está suspenso.' };
    }
    project.status = 'active';
    return { ok: true, project, note: 'Retomado sem custo.' };
  }
  if (action === 'cancel') {
    const refundCoins = Math.floor(project.escrow * 0.9);
    const shares = sharesOf23(project.participants);
    const externalPct = shares.filter((p) => p.kind === 'simulada')
      .reduce((s, p) => s + p.sharePct, 0);
    const toTreasury = Math.round(refundCoins
      * (100 - externalPct) / 100);
    state.coins += toTreasury;
    if (toTreasury > 0) {
      addLedger(state, 'phenomena',
        `Cancelamento ciência colaborativa ${def.name} (90%)`,
        toTreasury, 0, now);
    }
    ph.finance.refunds += refundCoins;
    ph.joint = ph.joint.filter((j) => j.id !== projectId);
    record23(ph, 'colaborativa', `Cancelado: ${def.name}`,
      `Escrow devolvido 90% (🪙 ${refundCoins.toLocaleString('pt-BR')}`
      + `); IP do já produzido compartilhada nas shares. `
      + PHEN23_CANCEL_RULE);
    return { ok: true, refundCoins, toTreasury, shares,
      note: PHEN23_CANCEL_RULE };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}

// ---------- eventos científicos contextuais ----------
export function respondPhen23Event(state, choiceId, now) {
  const ph = ensurePhen23(state, now);
  if (!ph.pendingEvent) {
    return { ok: false, error: 'Nenhum evento científico pendente.' };
  }
  const def = phen23EventDef(ph.pendingEvent.id);
  const option = def.options.find((o) => o.id === choiceId);
  if (!option) return { ok: false, error: 'Escolha desconhecida.' };
  if (option.coins < 0 && state.coins < -option.coins) {
    return { ok: false, error: 'Moedas insuficientes p/ esta escolha.' };
  }
  if (option.coins) {
    state.coins = Math.max(0, state.coins + option.coins);
    addLedger(state, 'phenomena',
      `Evento científico: ${def.name}`, option.coins, 0, now);
    if (option.coins < 0) ph.finance.costs += -option.coins;
    else ph.finance.revenue += option.coins;
  }
  const science = option.science
    ? grantScience23(state, option.science, now) : 0;
  if (option.prestige) ph.prestige += option.prestige;
  ph.pendingEvent = null;
  ph.counters.events += 1;
  record23(ph, 'evento', `${def.name}: ${option.label}`,
    `${option.note} Consequências proporcionais e declaradas.`);
  return { ok: true, event: def, option, science,
    prestige: option.prestige || 0 };
}

// ---------- civilizações simuladas (mesmas regras/tetos) ----------
export function npcPhen23(state, now) {
  const ph = ensurePhen23(state, now);
  const c15 = ensureCivilizations(state, now);
  return NPC_CIVILIZATIONS.map((base) => {
    const civ = c15.civs[base.id] || {};
    const rec = ph.npc[base.id] || { centers: 0, research: 0,
      discoveries: 0, phenomenaKnown: 0, prestige: 0 };
    return { id: base.id, name: base.name, simulated: true,
      technology: Math.round(num23(civ.technology, 40)),
      resources: Math.round(num23(civ.resources, 45)),
      centers: rec.centers, research: rec.research,
      discoveries: rec.discoveries,
      phenomenaKnown: rec.phenomenaKnown, prestige: rec.prestige,
      note: 'Civilização simulada rotulada: mesmo catálogo de '
        + 'fenômenos/centros/pesquisa, mesmos tetos e gating por '
        + 'tecnologia/recursos; sem vantagem.' };
  }).sort((a, b) => b.prestige - a.prestige
    || b.technology - a.technology);
}
function stepNpcPhen23(state, ph, now) {
  if (ph.day % 30 !== 0) return;
  const c15 = ensureCivilizations(state, now);
  for (const base of NPC_CIVILIZATIONS) {
    const civ = c15.civs[base.id] || {};
    const rec = ph.npc[base.id] || (ph.npc[base.id] = { centers: 0,
      research: 0, discoveries: 0, phenomenaKnown: 0, prestige: 0 });
    const tech = num23(civ.technology, 40);
    const resources = num23(civ.resources, 45);
    const roll = hash23(`npc23:${base.id}:${Math.floor(ph.day / 30)}`);
    // Mesmos tetos do jogador; ritmo mensal agregado e determinístico.
    if (tech >= 55 && resources >= 35 && rec.centers < 12
      && roll < 0.3) {
      rec.centers += 1;
    }
    if (rec.centers > 0 && tech >= 60 && rec.research < 16
      && roll >= 0.3 && roll < 0.55) {
      rec.research += 1;
      rec.prestige += 4;
    }
    if (rec.centers >= 2 && tech >= 68 && rec.phenomenaKnown < 10
      && roll >= 0.55 && roll < 0.75) {
      rec.phenomenaKnown += 1;
    }
    if (rec.research >= 4 && rec.phenomenaKnown >= 3
      && rec.discoveries < PHEN23_LIMITS.discoveries && roll >= 0.92) {
      rec.discoveries += 1;
      rec.prestige += 24;
      record23(ph, 'simulada',
        `Descoberta simulada: ${base.name}`,
        `${base.name} (simulada) registrou uma descoberta rara sob `
        + 'as mesmas condições/tetos do jogador.');
    }
  }
}

// ---------- tick diário agregado ----------
function completeMission23(state, ph, mission, now, lines) {
  const def = phen23Phenomenon(mission.phenomenonId);
  const kindDef = PHEN23_MISSION_KINDS[mission.kind];
  const fx = phen23Effects(state, now);
  const rec = ph.phenomena[mission.phenomenonId];
  const knowledgeGain = round23(clamp23(
    (10 + def.distance / 12) * fx.knowledgeGain
    * (mission.kind === 'analise' ? 1.3 : 1), 0, 100 - rec.knowledge));
  rec.knowledge = round23(clamp23(rec.knowledge + knowledgeGain, 0, 100));
  rec.missionsDone += 1;
  rec.missionDays += mission.totalDays;
  rec.lastMissionDay = ph.day;
  let science = def.scienceBase * kindDef.scienceMult
    * (1 + rec.knowledge / 120) * fx.missionScience;
  if (def.area === 'astronomia') science *= fx.observationScience;
  if (def.area === 'fisica') science *= fx.physicsYield;
  science = grantScience23(state, science, now);
  let materialQty = 0;
  if (kindDef.materialMult > 0 && rec.reserve > 0) {
    let yieldBase = 6 + def.distance / 14;
    if (def.material === 'materia_exotica_estavel') {
      yieldBase *= fx.exoticYield;
    }
    if (def.material === 'liga_neutrons_ficticia') {
      yieldBase *= fx.alloyYield;
    }
    materialQty = round23(Math.min(rec.reserve,
      yieldBase * kindDef.materialMult * fx.materialYield));
    rec.reserve = round23(Math.max(0, rec.reserve - materialQty));
    rec.collected = round23(rec.collected + materialQty);
    ph.materials[def.material] = round23(
      ph.materials[def.material] + materialQty);
    ph.counters.materialsCollected += Math.round(materialQty);
  }
  const co = ensureCosmos(state, now);
  let harvestNote = '';
  if (fx.energyHarvest && def.area === 'energia') {
    const gain = Math.min(12, 4 + def.distance / 16);
    co.resources.energeticos = Math.min(1e7,
      (co.resources.energeticos || 0) + gain);
    harvestNote += ` +${round23(gain)} recursos energéticos.`;
  }
  if (fx.bioHarvest && def.type === 'nebulosa') {
    co.resources.biologicos = Math.min(1e7,
      (co.resources.biologicos || 0) + 8);
    harvestNote += ' +8 recursos biológicos.';
  }
  const grossRevenue = Math.round(def.revenueBase
    * kindDef.revenueMult * (0.7 + rec.knowledge / 200));
  const shares = sharesOf23(mission.participants);
  const externalPct = shares.filter((p) => p.kind === 'simulada')
    .reduce((s, p) => s + p.sharePct, 0);
  const payout = Math.round(grossRevenue * externalPct / 100);
  const credited = grossRevenue - payout;
  state.coins += credited;
  ph.finance.revenue += grossRevenue;
  ph.finance.payouts += payout;
  ph.counters.missionsDone += 1;
  const prestigeGain = Math.round((4 + def.stageMin * 2)
    * fx.prestigeBonus);
  ph.prestige += prestigeGain;
  record23(ph, 'missao', `Missão concluída: ${def.name}`,
    `${kindDef.name}: conhecimento ${Math.floor(rec.knowledge)}/100, `
    + `+${science} pontos de ciência (pool existente)`
    + `${materialQty ? `, +${materialQty} ${phen23MaterialDef(def.material).name} (reserva restante ${Math.floor(rec.reserve)})` : ''}`
    + `, receita 🪙 ${grossRevenue.toLocaleString('pt-BR')}`
    + `${payout ? ` (parceiros simulados 🪙 ${payout.toLocaleString('pt-BR')} nas shares)` : ''}`
    + `, prestígio +${prestigeGain}.${harvestNote}`);
  worldRecordHistory(state, 'civilizacao',
    `Fenômeno estudado: ${def.name}`,
    `Conhecimento ${Math.floor(rec.knowledge)}/100; ciência `
    + `+${science}.`, now);
  lines.push(`🔭 Missão concluída: ${def.name} `
    + `(+${science} ciência, conhecimento `
    + `${Math.floor(rec.knowledge)}/100).`);
}
function completeResearch23(state, ph, project, now, lines) {
  const def = phen23ResearchDef(project.id);
  ph.researchDone.push(project.id);
  ph.counters.researchDone += 1;
  const prestigeGain = Math.round((6 + def.tier * 4)
    * phen23Effects(state, now).prestigeBonus);
  ph.prestige += prestigeGain;
  const scienceBack = grantScience23(state, def.points * 0.15, now);
  record23(ph, 'pesquisa', `Pesquisa concluída: ${def.name}`,
    `Benefício ativo: ${def.benefit} Prestígio +${prestigeGain}; `
    + `+${scienceBack} pontos de ciência de retorno (publicações).`);
  worldRecordHistory(state, 'civilizacao',
    `Pesquisa avançada: ${def.name}`, def.benefit, now);
  lines.push(`🧪 Pesquisa concluída: ${def.name} (${def.benefit})`);
}
function completeJoint23(state, ph, project, now, lines) {
  const def = phen23JointDef(project.kind);
  const shares = sharesOf23(project.participants);
  const originShare = shares.find((p) => p.id === 'origem');
  const originPct = originShare ? originShare.sharePct : 100;
  const science = grantScience23(state, def.science * originPct / 100,
    now);
  const prestigeGain = Math.round(def.prestige * originPct / 100
    * phen23Effects(state, now).prestigeBonus);
  ph.prestige += prestigeGain;
  ph.counters.jointDone += 1;
  ph.jointDone.push({ kind: project.kind, name: project.name,
    day: ph.day, participants: project.participants,
    prestige: prestigeGain });
  if (ph.jointDone.length > 20) {
    ph.jointDone = ph.jointDone.slice(-20);
  }
  record23(ph, 'colaborativa', `Projeto conjunto concluído: ${def.name}`,
    `Resultados divididos nas shares: origem +${science} ciência, `
    + `prestígio +${prestigeGain}; licenciamento `
    + `🪙 ${def.licenseDay.toLocaleString('pt-BR')}/dia dividido `
    + 'entre participantes. ' + PHEN23_IP_RULE);
  worldRecordHistory(state, 'civilizacao',
    `Ciência colaborativa: ${def.name}`,
    `IP fictícia proporcional; prestígio +${prestigeGain}.`, now);
  lines.push(`🤝 Ciência colaborativa concluída: ${def.name} `
    + `(prestígio +${prestigeGain}).`);
}
function maybeEvent23(state, ph, now, lines) {
  if (ph.pendingEvent) {
    if (ph.day > ph.pendingEvent.expiresDay) {
      record23(ph, 'evento', 'Evento científico expirado',
        'A janela passou sem decisão; nada foi perdido além da '
        + 'oportunidade.');
      ph.pendingEvent = null;
    }
    return;
  }
  if (!ph.centers.length) return;
  if (ph.day - ph.lastEventDay < PHEN23_LIMITS.eventMinGapDays) return;
  if (hash23(`event23:${ph.day}`) >= 0.5) return;
  const contexts = [];
  if (Object.values(ph.phenomena).some((r) => r.knowledge >= 30)) {
    contexts.push('phenomenon', 'discovery');
  }
  if (ph.research.some((r) => r.status === 'active')) {
    contexts.push('research');
  }
  if (ph.joint.length || ph.jointDone.length) contexts.push('coop');
  contexts.push('centers', 'society');
  const candidates = PHEN23_EVENTS
    .filter((e) => contexts.includes(e.context));
  if (!candidates.length) return;
  const def = candidates[Math.floor(
    hash23(`event23pick:${ph.day}`) * candidates.length)];
  ph.pendingEvent = { id: def.id, day: ph.day,
    expiresDay: ph.day + 60 };
  ph.lastEventDay = ph.day;
  record23(ph, 'evento', `Evento científico: ${def.name}`, def.desc);
  lines.push(`✨ Evento científico: ${def.name} (decida na aba `
    + '🔭 Fenômenos & ciência).');
}
function stepPhenDay23(state, ph, now, lines) {
  ph.day += 1;
  const fx = phen23Effects(state, now);
  const capacity = phen23Capacity(state, now);
  const bal = energyBalance(state, ensureCosmos(state, now));
  const energyFactor = bal.consumption <= 0 ? 1
    : clamp23((bal.production - bal.losses) / bal.consumption, 0.4, 1);
  // Centros: ciência/serviços/manutenção/energia por dia.
  let totalNet = 0;
  const nodeDistances = ph.centers.some((c) => c.location !== 'origem')
    ? new Map(postPlanetaryNodes(state, now)
      .map((n) => [n.id, n.distance])) : null;
  for (const center of ph.centers) {
    const def = phen23CenterDef(center.kind);
    const node = nodeDistances && nodeDistances.has(center.location)
      ? { distance: nodeDistances.get(center.location) } : null;
    const distanceFactor = node
      ? clamp23(1 - node.distance / 600, 0.8, 1) : 1;
    center.efficiency = round23(clamp23(
      (0.7 + capacity.teamFactor * 0.3) * distanceFactor
      * (0.75 + energyFactor * 0.25), 0.3, 1));
    const science = def.scienceDay * center.level
      * center.efficiency * fx.centerScience;
    grantScience23(state, science, now);
    const gross = def.revenueDay * center.level * center.efficiency
      * fx.centerRevenue;
    const upkeep = Math.round(def.upkeepDay * center.level
      * fx.centerUpkeep * (2 - distanceFactor));
    const netDay = Math.round(gross - upkeep);
    center.cumulativeRevenue += Math.max(0, Math.round(gross));
    center.cumulativeCosts += upkeep;
    center.lastNetDay = netDay;
    state.coins = Math.max(0, state.coins + netDay);
    ph.finance.revenue += Math.round(gross);
    ph.finance.maintenance += upkeep;
    totalNet += netDay;
  }
  // Licenciamento de projetos conjuntos concluídos (dividido).
  for (const done of ph.jointDone) {
    const def = phen23JointDef(done.kind);
    const shares = sharesOf23(done.participants);
    const externalPct = shares.filter((p) => p.kind === 'simulada')
      .reduce((s, p) => s + p.sharePct, 0);
    const payout = Math.round(def.licenseDay * externalPct / 100);
    const credited = def.licenseDay - payout;
    state.coins += credited;
    ph.finance.revenue += def.licenseDay;
    ph.finance.licensing += def.licenseDay;
    ph.finance.payouts += payout;
    totalNet += credited;
  }
  // Missões: progresso, risco abstrato limitado, conclusão.
  for (const mission of [...ph.missions]) {
    if (mission.status !== 'active') continue;
    const def = phen23Phenomenon(mission.phenomenonId);
    const pace = specFactor23(state, def.area, now)
      * (0.6 + capacity.teamFactor * 0.4)
      * (0.75 + energyFactor * 0.25);
    mission.progressDays = round23(mission.progressDays
      + Math.max(0.2, pace));
    if (!mission.riskApplied
      && mission.progressDays >= mission.totalDays / 2) {
      mission.riskApplied = true;
      if (hash23(`risk23:${mission.id}`) < mission.risk / 100 * 0.35) {
        const delay = Math.ceil(mission.totalDays * 0.15);
        const overrun = Math.round(mission.costCoins * 0.05);
        mission.totalDays += delay;
        state.coins = Math.max(0, state.coins - overrun);
        ph.finance.costs += overrun;
        record23(ph, 'risco', `Risco administrativo: ${def.name}`,
          `Atraso de ${delay} dias e custo extra `
          + `🪙 ${overrun.toLocaleString('pt-BR')} (tetos de 15%/5% `
          + 'declarados). Nada foi destruído; ninguém se feriu.');
        lines.push(`⚠️ ${def.name}: atraso administrativo limitado `
          + `(+${delay} dias).`);
      }
    }
    if (mission.progressDays >= mission.totalDays) {
      ph.missions = ph.missions.filter((m) => m.id !== mission.id);
      completeMission23(state, ph, mission, now, lines);
    }
  }
  // Pesquisa: etapas por especialização/equipes/energia.
  for (const project of [...ph.research]) {
    if (project.status !== 'active') continue;
    const def = phen23ResearchDef(project.id);
    const pace = specFactor23(state, def.area, now)
      * (0.6 + capacity.teamFactor * 0.4)
      * (0.75 + energyFactor * 0.25) * fx.researchSpeed;
    project.progressDays = round23(project.progressDays
      + Math.max(0.2, pace));
    if (project.progressDays >= def.stageDays) {
      if (project.stage >= def.stages) {
        ph.research = ph.research.filter((r) => r.id !== project.id);
        completeResearch23(state, ph, project, now, lines);
      } else {
        project.stage += 1;
        project.progressDays = 0;
        project.status = 'awaiting';
        lines.push(`🧪 ${def.name}: etapa concluída; etapa `
          + `${project.stage}/${def.stages} aguarda financiamento.`);
        record23(ph, 'pesquisa', `${def.name}: etapa concluída`,
          `Próxima etapa ${project.stage}/${def.stages} aguarda `
          + 'financiamento.');
      }
    }
  }
  // Projetos conjuntos: etapas e conclusão com divisão/IP.
  for (const project of [...ph.joint]) {
    if (project.status !== 'active') continue;
    const def = phen23JointDef(project.kind);
    const pace = specFactor23(state, def.area, now)
      * (0.6 + capacity.teamFactor * 0.4)
      * (0.75 + energyFactor * 0.25);
    project.progressDays = round23(project.progressDays
      + Math.max(0.2, pace));
    if (project.progressDays >= def.stageDays) {
      if (project.stage >= def.stages) {
        ph.joint = ph.joint.filter((j) => j.id !== project.id);
        completeJoint23(state, ph, project, now, lines);
      } else {
        project.stage += 1;
        project.progressDays = 0;
        project.status = 'awaiting';
        lines.push(`🤝 ${def.name}: etapa concluída; etapa `
          + `${project.stage}/${def.stages} aguarda financiamento.`);
      }
    }
  }
  // Reservas regeneram devagar (teto = reserva inicial).
  for (const def of PHEN23_PHENOMENA) {
    const rec = ph.phenomena[def.id];
    rec.reserve = round23(Math.min(def.reserve, rec.reserve + 0.15));
  }
  maybeEvent23(state, ph, now, lines);
  stepNpcPhen23(state, ph, now);
  if (ph.day % 30 === 0) {
    ph.series.push({ day: ph.day, centers: ph.centers.length,
      knowledge: Math.round(Object.values(ph.phenomena)
        .reduce((s, r) => s + r.knowledge, 0)),
      discoveries: ph.discoveriesDone.length, netDay: totalNet });
    if (ph.series.length > PHEN23_LIMITS.series) {
      ph.series = ph.series.slice(-PHEN23_LIMITS.series);
    }
  }
}
export function phen23StepDays(state, days, now) {
  const ph = ensurePhen23(state, now);
  const total = clamp23(Math.floor(num23(days)), 0, 36500);
  const lines = [];
  if (!ph.centers.length && !ph.missions.length && !ph.research.length
    && !ph.joint.length && !ph.jointDone.length) {
    const before = ph.day;
    ph.day += total;
    for (let d = Math.floor(before / 30) * 30 + 30; d <= ph.day; d += 30) {
      const saved = ph.day;
      ph.day = d;
      stepNpcPhen23(state, ph, now);
      ph.day = saved;
    }
    return lines;
  }
  for (let i = 0; i < total; i++) stepPhenDay23(state, ph, now, lines);
  return [...new Set(lines)].slice(0, 12);
}
export function phen23EmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const ph = ensurePhen23(state, now);
  ph.hourCarry += dtMin / 60;
  const days = Math.floor(ph.hourCarry / 24);
  if (days <= 0) return [];
  ph.hourCarry -= days * 24;
  const lines = phen23StepDays(state, Math.min(days, 31), now);
  ph.lastAt = now || ph.lastAt;
  return lines;
}
export function phen23Offline(state, offlineResult, now) {
  const ph = ensurePhen23(state, now);
  const effectiveMs = offlineResult ? num23(offlineResult.effectiveMs) : 0;
  ph.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(ph.hourCarry / 24));
  let lines = [];
  if (days > 0) {
    ph.hourCarry -= days * 24;
    lines = phen23StepDays(state, days, now);
  }
  if (effectiveMs > 60000 && (ph.centers.length || ph.missions.length
    || ph.research.length)) {
    lines.push('Centros/missões/pesquisa avançaram dentro do teto '
      + 'offline de 8h (agregado, sem perda punitiva).');
  }
  return lines.map((l) => `🔭 ${l}`);
}
export function phen23Metric(state, metric, now) {
  const ph = ensurePhen23(state, now || state.lastTick || 0);
  switch (metric) {
    case 'phen23Centers': return ph.counters.centersBuilt;
    case 'phen23Missions': return ph.counters.missionsDone;
    case 'phen23Research': return ph.counters.researchDone;
    case 'phen23Discoveries': return ph.counters.discoveries;
    case 'phen23Joint': return ph.counters.jointDone;
    case 'phen23Prestige': return ph.prestige;
    case 'phen23Knowledge': return Math.round(Object.values(ph.phenomena)
      .reduce((s, r) => s + r.knowledge, 0));
    case 'phen23Materials': return ph.counters.materialsCollected;
    default: return 0;
  }
}

// ---------- centro de conhecimento consultável ----------
export function phen23Knowledge(state, opts = {}, now) {
  const ph = ensurePhen23(state, now);
  const capacity = phen23Capacity(state, now);
  const entries = [];
  for (const def of PHEN23_PHENOMENA) {
    const rec = ph.phenomena[def.id];
    entries.push({ category: 'fenomeno', id: def.id,
      title: def.name,
      body: `${def.type} · ${PHEN23_AREAS[def.area].name} · `
        + `distância ${def.distance} · conhecimento `
        + `${Math.floor(rec.knowledge)}/100 · missões `
        + `${rec.missionsDone} · reserva `
        + `${Math.floor(rec.reserve)}/${def.reserve} `
        + `(${phen23MaterialDef(def.material).name}). `
        + `${def.characteristics} Oportunidade: ${def.opportunity}` });
  }
  for (const center of ph.centers) {
    const def = phen23CenterDef(center.kind);
    entries.push({ category: 'instituicao', id: center.id,
      title: `${def.name} (nível ${center.level})`,
      body: `${def.kind} · especialização `
        + `${PHEN23_AREAS[center.spec].name} · capacidade `
        + `${def.capacity * center.level} slots · equipes `
        + `${def.teams * center.level} · local ${center.location} · `
        + `eficiência ${Math.round(center.efficiency * 100)}%. `
        + def.benefit });
  }
  for (const [area, info] of Object.entries(capacity.byArea)) {
    entries.push({ category: 'pesquisadores', id: `area-${area}`,
      title: `Equipes de ${PHEN23_AREAS[area].name}`,
      body: `${info.centers} centro(s) cobrem a área; equipes `
        + `agregadas ≈ ${info.teams} pesquisadores`
        + `${info.specialized ? ' (com especialização plena)' : ''}. `
        + `Pool populacional: ${capacity.researcherPool}; fator de `
        + `equipes ${Math.round(capacity.teamFactor * 100)}%.` });
  }
  for (const def of PHEN23_RESEARCH) {
    const done = ph.researchDone.includes(def.id);
    const active = ph.research.find((r) => r.id === def.id);
    entries.push({ category: 'tecnologia', id: def.id,
      title: def.name,
      body: `${PHEN23_AREAS[def.area].name} · `
        + `${done ? 'concluída (benefício ativo)'
          : active ? `em andamento (etapa ${active.stage}/${def.stages})`
            : 'não iniciada'} · ${def.benefit} Aplicação: missões, `
        + 'centros, materiais e descobertas da camada F23.' });
  }
  for (const def of PHEN23_MATERIALS) {
    entries.push({ category: 'material', id: def.id,
      title: def.name,
      body: `Raridade ${def.rarity} · valor de referência `
        + `🪙 ${def.price.toLocaleString('pt-BR')} · estoque `
        + `${Math.floor(ph.materials[def.id])}. Origem: ${def.origin} `
        + `Aplicações: ${def.applications} Disponibilidade: `
        + `${def.availability} Extração: ${def.extraction}` });
  }
  for (const log of ph.discoveriesLog) {
    const def = phen23DiscoveryDef(log.id);
    entries.push({ category: 'descoberta', id: log.id,
      title: def.name,
      body: `Registrada no dia ${log.day}; investimento `
        + `🪙 ${log.investment.toLocaleString('pt-BR')}; prestígio `
        + `+${log.prestige}. Efeito único: ${def.effect} `
        + `Contribuições: ${log.participants.map((p) => p.name)
          .join(', ')}.` });
  }
  for (const done of ph.jointDone) {
    const def = phen23JointDef(done.kind);
    entries.push({ category: 'contribuicao', id: `joint-${done.kind}`,
      title: def.name,
      body: `Concluído no dia ${done.day}; licenciamento `
        + `🪙 ${def.licenseDay.toLocaleString('pt-BR')}/dia dividido `
        + 'nas shares de IP fictícia. Contribuições: '
        + sharesOf23(done.participants)
          .map((p) => `${p.name} ${p.sharePct}%`).join(' · ') + '.' });
  }
  for (const civ of npcPhen23(state, now)) {
    entries.push({ category: 'instituicao', id: `npc-${civ.id}`,
      title: `${civ.name} (simulada)`,
      body: `Centros ${civ.centers} · pesquisas ${civ.research} · `
        + `descobertas ${civ.discoveries} · fenômenos conhecidos `
        + `${civ.phenomenaKnown} · prestígio ${civ.prestige}. `
        + 'Mesmas regras/tetos, sem vantagem.' });
  }
  for (const h of [...ph.history].reverse().slice(0, 60)) {
    entries.push({ category: 'historico', id: `hist-${h.day}-${h.title}`,
      title: `Dia ${h.day} — ${h.title}`, body: h.body });
  }
  const query = String(opts.query || '').trim().toLowerCase();
  const category = String(opts.category || 'todas');
  const filtered = entries.filter((e) => (category === 'todas'
    || e.category === category)
    && (!query || `${e.title} ${e.body}`.toLowerCase().includes(query)));
  return { entries: filtered.slice(0, 120), total: entries.length,
    categories: ['todas', 'fenomeno', 'instituicao', 'pesquisadores',
      'tecnologia', 'material', 'descoberta', 'contribuicao',
      'historico'],
    note: 'Centro de conhecimento: histórico, pesquisadores/'
      + 'instituições agregados, tecnologias, materiais, aplicações '
      + 'e contribuições — com busca e filtro por categoria.' };
}
export function phen23Report(state, now) {
  const ph = ensurePhen23(state, now);
  const capacity = phen23Capacity(state, now);
  return { day: ph.day, centers: ph.centers.length,
    missions: ph.missions.length, researchActive: ph.research.length,
    researchDone: ph.researchDone.length,
    discoveries: ph.discoveriesDone.length,
    jointActive: ph.joint.length, jointDone: ph.jointDone.length,
    prestige: ph.prestige,
    knowledgeTotal: Math.round(Object.values(ph.phenomena)
      .reduce((s, r) => s + r.knowledge, 0)),
    capacity, finance: { ...ph.finance },
    netReturn: Math.round(ph.finance.revenue - ph.finance.costs
      - ph.finance.maintenance - ph.finance.payouts),
    counters: { ...ph.counters },
    materials: { ...ph.materials },
    note: 'Relatório da ciência avançada: receitas/custos desta '
      + 'camada, sem dupla contagem das receitas base das fases '
      + 'anteriores; ciência entra no pool existente.' };
}
export function phen23Panel(state, now) {
  const ph = ensurePhen23(state, now);
  const capacity = phen23Capacity(state, now);
  const fx = phen23Effects(state, now);
  const tips = [];
  if (!ph.centers.length) {
    tips.push('🧠 Assistente: construa um centro científico '
      + 'especializado para liberar missões a fenômenos e pesquisa '
      + 'longa (gating exibido em cada catálogo).');
  }
  const awaiting = ph.research.filter((r) => r.status === 'awaiting')
    .length + ph.joint.filter((j) => j.status === 'awaiting'
      || j.status === 'planning').length;
  if (awaiting) {
    tips.push(`🧠 Assistente: ${awaiting} etapa(s) aguardando `
      + 'financiamento (pesquisa/projetos conjuntos).');
  }
  if (capacity.free <= 0 && ph.centers.length) {
    tips.push('🧠 Assistente: capacidade dos centros cheia — '
      + 'melhore centros ou aguarde missões/pesquisas.');
  }
  const discoveryChecks = PHEN23_DISCOVERIES.map((def) => ({ ...def,
    check: phen23DiscoveryCheck(state, def.id, now) }));
  const claimable = discoveryChecks.filter((d) => d.check.ok);
  if (claimable.length) {
    tips.push('🧠 Assistente: descoberta rara pronta p/ registro: '
      + claimable.map((d) => d.name).join(', ') + '.');
  }
  if (ph.pendingEvent) {
    tips.push('🧠 Assistente: evento científico aguardando sua '
      + 'decisão (escolhas com consequências declaradas).');
  }
  ensureWorld(state, now);
  return { honestyNote: PHEN23_HONESTY, cancelRule: PHEN23_CANCEL_RULE,
    ipRule: PHEN23_IP_RULE, day: ph.day, prestige: ph.prestige,
    sciencePoints: Math.floor(state.world.science.points || 0),
    scienceDone: (state.world.science.done || []).length,
    capacity, effects: fx, areas: PHEN23_AREAS,
    phenomena: PHEN23_PHENOMENA.map((def) => {
      const gate = phen23PhenomenonGate(state, def.id, now);
      return { ...def, gate,
        record: { ...ph.phenomena[def.id] },
        materialDef: phen23MaterialDef(def.material),
        quotes: Object.fromEntries(Object.keys(PHEN23_MISSION_KINDS)
          .map((kind) => [kind,
            phen23MissionQuote(state, def.id, kind, now, { gate })])) };
    }),
    missionKinds: PHEN23_MISSION_KINDS,
    centersCatalog: PHEN23_CENTERS.map((def) => ({ ...def,
      gate: phen23CenterGate(state, def.id, now) })),
    centers: ph.centers.map((c) => ({ ...c,
      def: phen23CenterDef(c.kind) })),
    missions: ph.missions.map((m) => ({ ...m,
      def: phen23Phenomenon(m.phenomenonId),
      kindDef: PHEN23_MISSION_KINDS[m.kind],
      shares: sharesOf23(m.participants),
      progressPct: Math.round(clamp23(
        m.progressDays / m.totalDays, 0, 1) * 100) })),
    researchCatalog: PHEN23_RESEARCH.map((def) => ({ ...def,
      gate: phen23ResearchGate(state, def.id, now),
      done: ph.researchDone.includes(def.id),
      stageQuote: researchStageQuote23(def) })),
    research: ph.research.map((r) => ({ ...r,
      def: phen23ResearchDef(r.id),
      stageQuote: researchStageQuote23(phen23ResearchDef(r.id)),
      progressPct: Math.round(clamp23(
        ((r.stage - 1) + r.progressDays
          / phen23ResearchDef(r.id).stageDays)
        / phen23ResearchDef(r.id).stages, 0, 1) * 100) })),
    discoveries: discoveryChecks,
    discoveriesLog: [...ph.discoveriesLog].reverse(),
    materials: PHEN23_MATERIALS.map((def) => ({ ...def,
      stock: round23(ph.materials[def.id]),
      soldToday: ph.soldDay === ph.day
        ? num23(ph.soldToday[def.id]) : 0,
      sellCapDay: PHEN23_LIMITS.sellCapDayPerMaterial })),
    jointCatalog: PHEN23_JOINT.map((def) => ({ ...def })),
    joint: ph.joint.map((j) => ({ ...j, def: phen23JointDef(j.kind),
      shares: sharesOf23(j.participants),
      progressPct: Math.round(clamp23(
        ((j.stage - 1) + j.progressDays
          / phen23JointDef(j.kind).stageDays)
        / phen23JointDef(j.kind).stages, 0, 1) * 100) })),
    jointDone: [...ph.jointDone].reverse().map((j) => ({ ...j,
      def: phen23JointDef(j.kind),
      shares: sharesOf23(j.participants) })),
    pendingEvent: ph.pendingEvent ? {
      ...ph.pendingEvent, def: phen23EventDef(ph.pendingEvent.id) }
      : null,
    knowledge: phen23Knowledge(state, {}, now),
    participants: phen23Participants(state, now),
    nodes: postPlanetaryNodes(state, now)
      .map((n) => ({ id: n.id, name: n.name, distance: n.distance })),
    npc: npcPhen23(state, now),
    report: phen23Report(state, now),
    series: [...ph.series].reverse().slice(0, 24),
    history: [...ph.history].reverse().slice(0, 40),
    counters: { ...ph.counters }, finance: { ...ph.finance },
    tips, limits: PHEN23_LIMITS };
}
