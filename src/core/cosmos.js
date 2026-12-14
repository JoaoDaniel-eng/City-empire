// City Empire — Fase 14: megaconstruções cósmicas, engenharia planetária
// e civilizações interestelares (cliente offline determinístico).
// Evolui a Fase 13 sem duplicar: agência/colônias/rotas/ciência/estoques
// existentes são a base; aqui entram classificação tecnológica por
// capacidades reais, megaconstruções em etapas, economia energética,
// terraformação gradual, sistemas estelares limitados, recursos avançados
// com cadeias conservativas, automação cósmica com limites, governança e
// sociedade interestelar. Agregado por passo horário — nunca elemento a
// elemento. Nada é destruído; automação nunca gasta gemas nem decide
// estratégia; irreversível só com confirmação explícita.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, WORLD_ERAS } from './world.js';
import { ensureSpace, SPACE_DESTINATIONS, spaceDestination } from './space.js';

const clampC = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const numC = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const roundC = (v) => Math.round(v * 100) / 100;
function hashC(s) {
  let h = 2166136261; const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
export const COSMOS_LIMITS = { megaprojectsActive: 9, systems: 14, distantColonies: 10,
  interstellarRoutes: 24, terraformActive: 8, energyPerType: 20, history: 40,
  automationHistory: 40, agreements: 12 };

// ---------- Classificação de civilização (capacidades reais) ----------
export const CIV_CLASSES = [
  { id: 'planetaria', name: '🌍 Civilização planetária', min: 0,
    unlocks: 'Base: agência espacial e orbital (Fase 13).' },
  { id: 'multiplanetaria_inicial', name: '🪐 Multiplanetária inicial', min: 18,
    unlocks: 'Elevador espacial, coletores solares, engenharia planetária básica.' },
  { id: 'multiplanetaria', name: '🌌 Civilização multiplanetária', min: 32,
    unlocks: 'Anel orbital, cidade orbital, fusão, exploração interestelar.' },
  { id: 'interestelar_inicial', name: '✨ Interestelar inicial', min: 48,
    unlocks: 'Colônias distantes, centro logístico interestelar, habitats artificiais.' },
  { id: 'interestelar', name: '🌠 Civilização interestelar', min: 62,
    unlocks: 'Complexo industrial espacial, terraformação avançada, organização supraplanetária.' },
  { id: 'cosmica', name: '♾️ Civilização de escala cósmica', min: 78,
    unlocks: 'Estrutura de pesquisa colossal e legado cósmico.' },
];
export const CAPACITY_LABELS = {
  energia: '⚡ Energia', ciencia: '🔬 Ciência', industria: '🏭 Indústria',
  espaco: '🚀 Exploração espacial', planetaria: '🪐 Infraestrutura planetária',
  construcao: '🏗️ Construção', recursos: '⛏️ Domínio de recursos',
  integracao: '🌐 Integração econômica', administracao: '🏛️ Administração',
};

// ---------- Recursos avançados (finalidade prática, preço de referência) ----------
export const COSMOS_RESOURCES = [
  { id: 'minerais_raros', name: '💎 Minerais raros', price: 900,
    origin: 'Refino do recurso extraterrestre / mineração profunda.',
    use: 'Ligas avançadas, células de energia, megaconstruções.' },
  { id: 'materiais_avancados', name: '🧱 Materiais industriais avançados', price: 1400,
    origin: 'Minerais raros + matéria-prima terrestre.',
    use: 'Módulos de construção e componentes tecnológicos.' },
  { id: 'construcao_espacial', name: '🏗️ Materiais de construção espacial', price: 2200,
    origin: 'Materiais avançados + produtos industriais.',
    use: 'Megaconstruções, habitats e colônias distantes.' },
  { id: 'energeticos', name: '🔋 Recursos energéticos', price: 1100,
    origin: 'Minerais raros processados / coletores.',
    use: 'Fusão, terraformação e rotas interestelares.' },
  { id: 'componentes', name: '🧩 Componentes tecnológicos', price: 2600,
    origin: 'Materiais avançados + produtos.',
    use: 'Automação, centros logísticos e descobertas.' },
  { id: 'biologicos', name: '🧬 Recursos biológicos', price: 800,
    origin: 'Alimentos processados em ambientes controlados.',
    use: 'Terraformação, amostras científicas e colônias distantes.' },
  { id: 'cientificos', name: '🔭 Materiais científicos especiais', price: 3200,
    origin: 'Biológicos + minerais raros / pesquisa colossal.',
    use: 'Descobertas de longo prazo e componentes de fronteira.' },
];
export const cosmosResource = (id) => COSMOS_RESOURCES.find((r) => r.id === id) || null;
// Receitas: entradas podem ser recurso cósmico, 'espacial'/'alimentos'
// (world.stocks), 'raw'/'goods' (estoque da cidade). Saída sempre menor
// em valor que a entrada (perda de processo — sem inflação).
export const COSMOS_RECIPES = [
  { id: 'refino_raros', name: '💎 Refinar minerais raros',
    inputs: { espacial: 20 }, outputs: { minerais_raros: 6 } },
  { id: 'ligas_avancadas', name: '🧱 Produzir materiais avançados',
    inputs: { minerais_raros: 10, raw: 40 }, outputs: { materiais_avancados: 8 } },
  { id: 'modulos_construcao', name: '🏗️ Fabricar módulos de construção espacial',
    inputs: { materiais_avancados: 8, goods: 30 }, outputs: { construcao_espacial: 6 } },
  { id: 'celulas_energia', name: '🔋 Produzir recursos energéticos',
    inputs: { minerais_raros: 6 }, outputs: { energeticos: 8 } },
  { id: 'componentes_tech', name: '🧩 Montar componentes tecnológicos',
    inputs: { materiais_avancados: 5, goods: 20 }, outputs: { componentes: 5 } },
  { id: 'cultura_biologica', name: '🧬 Cultivar recursos biológicos',
    inputs: { alimentos: 60 }, outputs: { biologicos: 6 } },
  { id: 'amostras_cientificas', name: '🔭 Preparar materiais científicos',
    inputs: { biologicos: 4, minerais_raros: 2 }, outputs: { cientificos: 4 } },
];
export const cosmosRecipe = (id) => COSMOS_RECIPES.find((r) => r.id === id) || null;

// ---------- Megaconstruções cósmicas ----------
export const MEGASTRUCTURES = [
  { id: 'elevador_espacial', name: '🛗 Elevador espacial', classMin: 1, era: 7,
    coins: 900000, materials: { construcao_espacial: 60, componentes: 20 },
    stages: 4, stageHours: 240, capacity: 'Carga orbital barata', staff: 400,
    upkeepDay: 6000, energyUse: 30, coop: false,
    benefit: 'Rotas e lançamentos mais baratos (receita logística diária).',
    effects: { revenueDay: 9000, scienceDay: 2 } },
  { id: 'plataforma_energia_orbital', name: '☀️ Plataforma de energia orbital', classMin: 1, era: 7,
    coins: 700000, materials: { construcao_espacial: 40, energeticos: 30 },
    stages: 3, stageHours: 200, capacity: 'Energia orbital', staff: 250,
    upkeepDay: 4500, energyUse: 5, coop: false,
    benefit: 'Produção energética orbital relevante.',
    effects: { energyProd: 120, revenueDay: 3000 } },
  { id: 'anel_orbital', name: '💫 Anel orbital', classMin: 2, era: 7,
    coins: 2400000, materials: { construcao_espacial: 160, componentes: 60, materiais_avancados: 80 },
    stages: 6, stageHours: 360, capacity: 'Habitação/indústria orbital', staff: 1500,
    upkeepDay: 16000, energyUse: 90, coop: true,
    benefit: 'Indústria e população orbital; exige cooperação cidades/colônias.',
    effects: { revenueDay: 26000, scienceDay: 6, population: 4000 } },
  { id: 'estacao_gigante', name: '🛰️ Estação espacial gigante', classMin: 2, era: 7,
    coins: 1500000, materials: { construcao_espacial: 100, componentes: 45 },
    stages: 5, stageHours: 300, capacity: 'Porto e pesquisa', staff: 900,
    upkeepDay: 11000, energyUse: 60, coop: false,
    benefit: 'Pesquisa e capacidade logística interplanetária.',
    effects: { revenueDay: 14000, scienceDay: 10 } },
  { id: 'cidade_orbital', name: '🌆 Cidade orbital', classMin: 2, era: 8,
    coins: 3200000, materials: { construcao_espacial: 220, biologicos: 60, componentes: 80 },
    stages: 6, stageHours: 420, capacity: 'Cidade completa em órbita', staff: 2500,
    upkeepDay: 22000, energyUse: 130, coop: true,
    benefit: 'População, cultura e economia orbital; cooperação obrigatória.',
    effects: { revenueDay: 34000, scienceDay: 8, population: 9000 } },
  { id: 'habitat_artificial', name: '🏝️ Habitat artificial', classMin: 3, era: 8,
    coins: 2600000, materials: { construcao_espacial: 180, biologicos: 90, energeticos: 50 },
    stages: 5, stageHours: 380, capacity: 'Ecossistema artificial', staff: 1200,
    upkeepDay: 15000, energyUse: 80, coop: false,
    benefit: 'Biológicos e qualidade de vida interestelar.',
    effects: { revenueDay: 18000, scienceDay: 6, resourceDay: { biologicos: 2 } } },
  { id: 'centro_logistico_interestelar', name: '🧭 Centro logístico interestelar', classMin: 3, era: 8,
    coins: 2800000, materials: { construcao_espacial: 150, componentes: 120, energeticos: 60 },
    stages: 5, stageHours: 360, capacity: 'Rotas interestelares', staff: 1000,
    upkeepDay: 17000, energyUse: 100, coop: true,
    benefit: 'Rotas interestelares mais baratas e rápidas; cooperação obrigatória.',
    effects: { revenueDay: 24000, scienceDay: 4 } },
  { id: 'complexo_industrial_espacial', name: '🏭 Complexo industrial espacial', classMin: 4, era: 8,
    coins: 4200000, materials: { construcao_espacial: 260, materiais_avancados: 160, minerais_raros: 80 },
    stages: 6, stageHours: 480, capacity: 'Indústria pesada orbital', staff: 3000,
    upkeepDay: 30000, energyUse: 180, coop: true,
    benefit: 'Produz materiais avançados; cooperação obrigatória.',
    effects: { revenueDay: 42000, resourceDay: { materiais_avancados: 3 } } },
  { id: 'pesquisa_colossal', name: '🔭 Estrutura de pesquisa colossal', classMin: 5, era: 8,
    coins: 6000000, materials: { construcao_espacial: 300, cientificos: 80, componentes: 150 },
    stages: 8, stageHours: 600, capacity: 'Ciência de fronteira', staff: 2000,
    upkeepDay: 38000, energyUse: 220, coop: true,
    benefit: 'Ciência e materiais científicos; cooperação obrigatória.',
    effects: { scienceDay: 40, resourceDay: { cientificos: 1 }, revenueDay: 20000 } },
];
export const megastructure = (id) => MEGASTRUCTURES.find((m) => m.id === id) || null;

// ---------- Engenharia planetária (gradual) ----------
export const TERRAFORM_TYPES = [
  { id: 'recuperacao_ambiental', name: '🌿 Recuperação ambiental', classMin: 1,
    coins: 250000, days: 180, irreversible: false, habitability: 8,
    desc: 'Restaura ecossistemas degradados do destino.' },
  { id: 'habitats_protegidos', name: '🏠 Habitats protegidos', classMin: 1,
    coins: 300000, days: 150, irreversible: false, habitability: 10,
    desc: 'Cúpulas e habitats seguros expandem áreas habitáveis.' },
  { id: 'agua_planetaria', name: '💧 Distribuição planetária de água', classMin: 2,
    coins: 450000, days: 240, irreversible: false, habitability: 12,
    desc: 'Rede de água e gelo processado para colônias.' },
  { id: 'alimentos_artificiais', name: '🌱 Sistemas artificiais de alimentos', classMin: 2,
    coins: 400000, days: 210, irreversible: false, habitability: 10,
    desc: 'Agricultura artificial em escala planetária.' },
  { id: 'ecossistemas', name: '🦋 Reabilitação de ecossistemas', classMin: 3,
    coins: 700000, days: 360, irreversible: false, habitability: 14,
    desc: 'Ecossistemas funcionais e biodiversidade local.' },
  { id: 'areas_habitaveis', name: '🗺️ Expansão de áreas habitáveis', classMin: 3,
    coins: 900000, days: 420, irreversible: true, habitability: 18,
    desc: 'Transformação permanente de regiões do planeta (irreversível).' },
  { id: 'recursos_naturais', name: '⛏️ Aproveitamento de recursos naturais', classMin: 2,
    coins: 500000, days: 270, irreversible: false, habitability: 4,
    desc: 'Exploração regulada com limites ambientais.' },
  { id: 'controle_climatico', name: '🌡️ Controle climático fictício', classMin: 4,
    coins: 1800000, days: 720, irreversible: true, habitability: 25,
    desc: 'Clima planetário gerenciado (ficção do jogo, irreversível).' },
];
export const terraformType = (id) => TERRAFORM_TYPES.find((t) => t.id === id) || null;

// ---------- Energia avançada ----------
export const ENERGY_SOURCES = [
  { id: 'reator_eficiente', name: '⚛️ Reator de alta eficiência', classMin: 1, era: 7,
    coins: 180000, materials: { componentes: 10 }, production: 60, upkeepDay: 1800,
    desc: 'Produção estável para megaconstruções.' },
  { id: 'coletores_solares', name: '☀️ Coletores solares espaciais', classMin: 1, era: 7,
    coins: 150000, materials: { construcao_espacial: 15 }, production: 55, upkeepDay: 900,
    desc: 'Energia orbital limpa e barata de manter.' },
  { id: 'fusao', name: '🌟 Fusão fictícia', classMin: 2, era: 8,
    coins: 600000, materials: { energeticos: 40, componentes: 25 }, production: 220,
    upkeepDay: 6000, desc: 'Fusão do jogo: muita energia, custo alto.' },
  { id: 'rede_orbital', name: '🕸️ Rede energética orbital', classMin: 2, era: 7,
    coins: 350000, materials: { componentes: 30 }, production: 40, lossCut: 0.4,
    upkeepDay: 2500, desc: 'Reduz perdas de distribuição em 40%.' },
  { id: 'armazenamento', name: '🔋 Armazenamento avançado', classMin: 1, era: 7,
    coins: 120000, materials: { energeticos: 15 }, storage: 4000, upkeepDay: 700,
    desc: '+4.000 de capacidade de armazenamento energético.' },
  { id: 'distribuicao', name: '🔌 Distribuição interplanetária', classMin: 3, era: 8,
    coins: 500000, materials: { componentes: 40, energeticos: 20 }, production: 30,
    lossCut: 0.5, upkeepDay: 3500, desc: 'Perdas −50% e energia p/ colônias distantes.' },
  { id: 'automacao_energetica', name: '🤖 Infraestrutura energética automatizada', classMin: 2, era: 8,
    coins: 300000, materials: { componentes: 35 }, production: 25, efficiency: 0.15,
    upkeepDay: 2000, desc: 'Consumo energético −15% por automação.' },
];
export const energySource = (id) => ENERGY_SOURCES.find((e) => e.id === id) || null;

// ---------- Sistemas estelares (fictícios, limitados) ----------
export const STAR_SYSTEMS = [
  { id: 'origem', name: '🌍 Sistema de Origem', distance: 0, classMin: 0, x: 50, y: 62,
    planets: 'Terra e colônias da Fase 13.', resources: 'Base econômica do império.',
    habitability: 90 },
  { id: 'auriga', name: '✨ Sistema Auriga', distance: 18, classMin: 2, x: 50, y: 34,
    planets: 'Planeta temperado já conhecido (Fase 13).', resources: 'Minerais e ciência.',
    habitability: 65 },
  { id: 'vega_ficticia', name: '🔵 Vega Fictícia', distance: 32, classMin: 3, x: 24, y: 22,
    planets: 'Mundo oceânico adaptável (ficção do jogo).', resources: 'Biológicos e água.',
    habitability: 55 },
  { id: 'kepler_serena', name: '🟢 Kepler Serena', distance: 45, classMin: 4, x: 76, y: 20,
    planets: 'Planeta rochoso habitável com terraformação (ficção).',
    resources: 'Minerais raros e energéticos.', habitability: 48 },
  { id: 'nuvem_icaro', name: '🟣 Nuvem de Ícaro', distance: 60, classMin: 5, x: 50, y: 8,
    planets: 'Enxame de habitats e asteroides ricos (ficção).',
    resources: 'Científicos e componentes.', habitability: 35 },
  // Fase 20: sistemas das novas regiões interestelares (ficção rotulada;
  // a camada de regiões/expedições/cartografia vive em expansion.js e
  // reusa exploração/colônia distante/rota daqui, sem duplicar).
  { id: 'porto_corredor', name: '⚓ Porto do Corredor', distance: 66, classMin: 3, x: 18, y: 48,
    planets: 'Porto natural entre rotas longas (ficção).',
    resources: 'Logística e comércio interestelar.', habitability: 52 },
  { id: 'aurora_prime', name: '🌅 Aurora Prime', distance: 72, classMin: 3, x: 82, y: 44,
    planets: 'Aglomerado jovem de estrelas brilhantes (ficção).',
    resources: 'Energéticos e materiais avançados.', habitability: 50 },
  { id: 'forja_distante', name: '🔥 Forja Distante', distance: 78, classMin: 3, x: 12, y: 70,
    planets: 'Cinturão denso de asteroides metálicos (ficção).',
    resources: 'Minerais raros em abundância.', habitability: 30 },
  { id: 'serena_profunda', name: '🌫️ Serena Profunda', distance: 84, classMin: 4, x: 88, y: 66,
    planets: 'Nebulosa calma com berçários estelares (ficção).',
    resources: 'Materiais científicos e biológicos.', habitability: 42 },
  { id: 'jardim_orbital', name: '🌺 Jardim Orbital', distance: 88, classMin: 4, x: 34, y: 86,
    planets: 'Anel de habitats e ecossistemas artificiais (ficção).',
    resources: 'Biológicos e qualidade de vida.', habitability: 68 },
  { id: 'observatorio_longe', name: '🔭 Observatório do Longe', distance: 90, classMin: 4, x: 66, y: 86,
    planets: 'Região escura ideal p/ astronomia profunda (ficção).',
    resources: 'Ciência de fronteira.', habitability: 38 },
  { id: 'mare_azul', name: '🌊 Maré Azul', distance: 96, classMin: 4, x: 50, y: 94,
    planets: 'Mundo oceânico habitável com ilhas-estação (ficção).',
    resources: 'Biológicos, água e turismo espacial.', habitability: 72 },
  { id: 'sinal_sem_nome', name: '📡 Sinal sem Nome', distance: 110, classMin: 5, x: 50, y: 4,
    planets: 'Sistema desconhecido: sinal regular não explicado (ficção).',
    resources: 'Desconhecidos até explorar.', habitability: 25 },
];
export const starSystem = (id) => STAR_SYSTEMS.find((s) => s.id === id) || null;

// ---------- Descobertas de longo prazo (aplicação prática) ----------
export const COSMOS_DISCOVERIES = [
  { id: 'materiais_fronteira', name: '🧱 Materiais de fronteira', points: 500, coins: 200000, days: 90,
    effect: 'Megaconstruções −10% de materiais.' },
  { id: 'energia_fronteira', name: '🌟 Energia de fronteira', points: 550, coins: 250000, days: 100,
    effect: 'Produção energética +15%.' },
  { id: 'construcao_orbital', name: '🏗️ Construção orbital avançada', points: 500, coins: 220000, days: 90,
    effect: 'Etapas de megaconstrução 20% mais rápidas.' },
  { id: 'robotica_cosmica', name: '🦾 Robótica cósmica', points: 600, coins: 300000, days: 110,
    effect: 'Manutenção de megaconstruções −15%.' },
  { id: 'biotecnologia_ficticia', name: '🧬 Biotecnologia fictícia', points: 550, coins: 260000, days: 100,
    effect: 'Terraformação 25% mais rápida.' },
  { id: 'computacao_avancada', name: '💻 Computação avançada', points: 650, coins: 320000, days: 120,
    effect: 'Capacidade administrativa cósmica +50%.' },
  { id: 'producao_avancada', name: '🏭 Produção avançada', points: 500, coins: 200000, days: 90,
    effect: 'Receitas de conversão +1 unidade por lote.' },
  { id: 'transporte_interestelar', name: '🚀 Transporte interestelar', points: 700, coins: 400000, days: 140,
    effect: 'Rotas interestelares −25% de custo e tempo.' },
  { id: 'astronomia_profunda', name: '🔭 Astronomia profunda', points: 450, coins: 180000, days: 80,
    effect: 'Exploração de sistemas 30% mais rápida.' },
];
export const cosmosDiscovery = (id) => COSMOS_DISCOVERIES.find((d) => d.id === id) || null;

export const COSMOS_GOV_MODELS = {
  centralizado: { name: '🏛️ Centralizado', desc: 'Controle central: imposto efetivo +, satisfação distante −.' },
  federal: { name: '⚖️ Federal', desc: 'Equilíbrio entre centro e regiões.' },
  confederado: { name: '🤝 Confederado', desc: 'Regiões fortes: satisfação +, imposto efetivo −.' },
  autonomista: { name: '🕊️ Autonomista', desc: 'Autonomia máxima: migração +, coordenação −.' },
};
export const COSMOS_AUTOMATION_DOMAINS = {
  megaprojetos: '🏗️ Financiar etapas de megaprojetos',
  energia: '⚡ Distribuição de energia',
  logistica: '🧭 Otimização logística interestelar',
  producao: '🏭 Conversão de recursos avançados',
  manutencao: '🔧 Manutenção preventiva',
  colonias: '🏙️ Gestão de colônias distantes',
  gargalos: '🔎 Identificação de gargalos',
};
export const COSMOS_EVENTS = [
  { id: 'descoberta_astronomica', name: '🔭 Descoberta astronômica', context: 'science',
    desc: 'Observatórios detectam um fenômeno raro e útil.',
    options: [
      { id: 'estudar', label: 'Estudar a fundo', coins: -30000, science: 120, note: 'Ciência de fronteira.' },
      { id: 'divulgar', label: 'Divulgar à galáxia', coins: 0, prestige: 15, note: 'Prestígio cósmico.' } ] },
  { id: 'falha_megainfra', name: '🔧 Falha em megainfraestrutura', context: 'mega',
    desc: 'Um sistema crítico de uma megaconstrução pede reparo programado.',
    options: [
      { id: 'reparar', label: 'Reparar agora', coins: -60000, note: 'Operação normal restaurada.' },
      { id: 'reduzir', label: 'Operar reduzido', coins: -10000, revenueDays: 0.7, note: 'Receita cósmica −30% por 14 dias.' } ] },
  { id: 'crise_energetica', name: '⚡ Crise energética cósmica', context: 'energy',
    desc: 'Demanda energética acima da produção atual.',
    options: [
      { id: 'comprar', label: 'Comprar energia emergencial', coins: -45000, energy: 3000, note: 'Armazenamento reposto.' },
      { id: 'racionar', label: 'Racionamento planejado', coins: 0, satisfaction: -3, note: 'Operações reduzidas temporariamente.' } ] },
  { id: 'gargalo_interestelar', name: '🧭 Gargalo logístico interestelar', context: 'route',
    desc: 'Rotas distantes congestionadas atrasam cargas.',
    options: [
      { id: 'expandir', label: 'Contratar capacidade', coins: -50000, note: 'Capacidade interestelar +20% por 30 dias.' },
      { id: 'priorizar', label: 'Priorizar suprimentos', coins: 0, satisfaction: -2, note: 'Carga comercial espera.' } ] },
  { id: 'oportunidade_exploracao', name: '✨ Oportunidade de exploração', context: 'explore',
    desc: 'Uma janela rara facilita explorar um sistema distante.',
    options: [
      { id: 'aproveitar', label: 'Aproveitar a janela', coins: -40000, science: 80, note: 'Dados valiosos coletados.' },
      { id: 'ignorar', label: 'Manter o plano', coins: 0, note: 'Sem custos nem riscos.' } ] },
  { id: 'evento_planetario', name: '🪐 Evento ambiental planetário', context: 'terraform',
    desc: 'Condições ambientais mudam num planeta em transformação.',
    options: [
      { id: 'adaptar', label: 'Adaptar o projeto', coins: -35000, note: 'Cronograma preservado.' },
      { id: 'pausar', label: 'Pausar e observar', coins: 0, satisfaction: 2, note: 'Cautela científica elogiada.' } ] },
  { id: 'desafio_cientifico', name: '🧪 Desafio científico cósmico', context: 'science',
    desc: 'Um problema aberto mobiliza pesquisadores do império.',
    options: [
      { id: 'financiar', label: 'Financiar equipes', coins: -55000, science: 160, note: 'Avanço científico real.' },
      { id: 'cooperar', label: 'Cooperar com civilizações', coins: -15000, prestige: 10, science: 60, note: 'Cooperação registrada.' } ] },
  { id: 'reconstrucao', name: '🏗️ Necessidade de reconstrução', context: 'mega',
    desc: 'Estruturas antigas pedem reconstrução programada.',
    options: [
      { id: 'reconstruir', label: 'Reconstruir', coins: -70000, prestige: 8, note: 'Infraestrutura renovada.' },
      { id: 'minima', label: 'Manutenção mínima', coins: -15000, revenueDays: 0.85, note: 'Receita −15% por 14 dias.' } ] },
];

// ---------- Estado persistido (aditivo no save v3: state.cosmos) ----------
function defaultCosmos(now) {
  return {
    v: 1, resources: {}, energySources: {},
    energy: { stored: 500, productionDay: 0, consumptionDay: 0, lossesDay: 0,
      capacity: 2000, shortageFactor: 1, lastDay: null },
    megaprojects: [], built: {}, terraform: [], habitability: {},
    systems: { origem: { explored: true, knowledge: 100, exploringDaysLeft: 0 } },
    distantColonies: [], interstellarRoutes: [],
    discoveries: { done: [], active: null },
    automation: { enabled: false, maxDailySpend: 100000, reserveCoins: 100000,
      domains: { megaprojetos: true, energia: true, logistica: true, producao: false,
        manutencao: true, colonias: true, gargalos: true },
      spentToday: 0, dayKey: '', history: [], bottlenecks: [] },
    governance: { model: 'federal', taxRate: 12,
      regionalBudget: { terra: 40, colonias: 35, interestelar: 25 },
      legislation: { mineracao: 'regulada', ambiente: 'protecao', comercio: 'aberto' } },
    agreements: [], events: { pending: null, lastAt: 0, history: [], effects: [] },
    counters: { megaBuilt: 0, orbitalCities: 0, energyBuilt: 0, terraformed: 0,
      distantColonies: 0, alliances: 0, tradeVolume: 0, prestige: 0,
      discoveries: 0, systemsExplored: 0, converted: 0 },
    finance: { revenue: 0, costs: 0, taxes: 0 },
    classIndex: 0, classHistory: [], lastCosmosAt: now || 0,
  };
}
function cleanProject(raw, now) {
  if (!raw || !megastructure(raw.kind)) return null;
  const def = megastructure(raw.kind);
  return {
    id: String(raw.id || `mega-${raw.kind}-${raw.startedAt || now}`).slice(0, 60),
    kind: raw.kind, stage: clampC(Math.floor(numC(raw.stage, 1)), 1, def.stages),
    progressHours: clampC(numC(raw.progressHours), 0, def.stageHours * 2),
    status: ['active', 'awaiting', 'suspended'].includes(raw.status) ? raw.status : 'awaiting',
    priority: clampC(Math.floor(numC(raw.priority, 5)), 1, 9),
    spentCoins: clampC(numC(raw.spentCoins), 0, 1e12),
    startedAt: numC(raw.startedAt, now),
    participants: clampC(Math.floor(numC(raw.participants, 1)), 1, 100),
  };
}
export function ensureCosmos(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.cosmos && state.cosmos._v14 === 1 && state.cosmos.energy) return state.cosmos;
  const base = defaultCosmos(clock);
  const raw = state.cosmos && typeof state.cosmos === 'object' ? state.cosmos : {};
  const co = { ...base, ...raw };
  co.resources = {};
  for (const r of COSMOS_RESOURCES) {
    co.resources[r.id] = clampC(numC(raw.resources && raw.resources[r.id]), 0, 1e7);
  }
  co.energySources = {};
  for (const e of ENERGY_SOURCES) {
    co.energySources[e.id] = clampC(Math.floor(numC(
      raw.energySources && raw.energySources[e.id])), 0, COSMOS_LIMITS.energyPerType);
  }
  co.energy = { ...base.energy, ...(raw.energy || {}) };
  for (const k of ['stored', 'productionDay', 'consumptionDay', 'lossesDay', 'capacity']) {
    co.energy[k] = clampC(numC(co.energy[k], base.energy[k]), 0, 1e9);
  }
  co.energy.shortageFactor = clampC(numC(co.energy.shortageFactor, 1), 0.4, 1);
  co.megaprojects = (Array.isArray(raw.megaprojects) ? raw.megaprojects : [])
    .map((p) => cleanProject(p, clock)).filter(Boolean)
    .slice(0, COSMOS_LIMITS.megaprojectsActive);
  co.built = {};
  for (const m of MEGASTRUCTURES) {
    co.built[m.id] = clampC(Math.floor(numC(raw.built && raw.built[m.id])), 0, 20);
  }
  co.terraform = (Array.isArray(raw.terraform) ? raw.terraform : [])
    .filter((t) => t && terraformType(t.type)
      && (spaceDestination(t.targetId) || starSystem(t.targetId)))
    .slice(0, COSMOS_LIMITS.terraformActive).map((t) => ({
      id: String(t.id || `terra-${t.type}-${t.targetId}`).slice(0, 60),
      type: t.type, targetId: t.targetId,
      progress: clampC(numC(t.progress), 0, 100),
      status: ['active', 'suspended', 'done'].includes(t.status) ? t.status : 'active',
      confirmedIrreversible: !!t.confirmedIrreversible,
      startedAt: numC(t.startedAt, clock),
    }));
  co.habitability = {};
  if (raw.habitability && typeof raw.habitability === 'object') {
    for (const [k, v] of Object.entries(raw.habitability).slice(0, 30)) {
      if (spaceDestination(k) || starSystem(k)) co.habitability[k] = clampC(numC(v), 0, 100);
    }
  }
  co.systems = { origem: { explored: true, knowledge: 100, exploringDaysLeft: 0 } };
  for (const sys of STAR_SYSTEMS) {
    if (sys.id === 'origem') continue;
    const s = raw.systems && raw.systems[sys.id];
    if (s && typeof s === 'object') {
      co.systems[sys.id] = { explored: !!s.explored,
        knowledge: clampC(numC(s.knowledge), 0, 100),
        exploringDaysLeft: clampC(numC(s.exploringDaysLeft), 0, 10000) };
    }
  }
  // Auriga já explorada na Fase 13 conta como sistema conhecido.
  const sp0 = state.space;
  if (sp0 && sp0.explored && sp0.explored.auriga && sp0.explored.auriga.missions > 0
      && !co.systems.auriga) {
    co.systems.auriga = { explored: true,
      knowledge: clampC(numC(sp0.explored.auriga.knowledge, 40), 0, 100),
      exploringDaysLeft: 0 };
  }
  co.distantColonies = (Array.isArray(raw.distantColonies) ? raw.distantColonies : [])
    .filter((c) => c && starSystem(c.systemId) && c.systemId !== 'origem')
    .slice(0, COSMOS_LIMITS.distantColonies).map((c) => ({
      id: String(c.id || `dist-${c.systemId}`).slice(0, 50), systemId: c.systemId,
      name: String(c.name || `Colônia ${starSystem(c.systemId).name}`).trim().slice(0, 32),
      pop: clampC(numC(c.pop, 200), 0, 500000),
      satisfaction: clampC(numC(c.satisfaction, 60), 0, 100),
      autonomy: clampC(numC(c.autonomy, 55), 0, 100),
      culture: String(c.culture || 'pioneira').slice(0, 30),
      education: clampC(numC(c.education, 55), 0, 100),
      inequality: clampC(numC(c.inequality, 45), 0, 100),
      balance: clampC(numC(c.balance, 20000), 0, 1e9),
      stock: clampC(numC(c.stock), 0, 1e6),
      foundedAt: numC(c.foundedAt, clock),
    }));
  const distantIds = new Set(co.distantColonies.map((c) => c.id));
  co.interstellarRoutes = (Array.isArray(raw.interstellarRoutes) ? raw.interstellarRoutes : [])
    .filter((r) => r && distantIds.has(r.colonyId))
    .slice(0, COSMOS_LIMITS.interstellarRoutes).map((r) => ({
      id: String(r.id || `irota-${r.colonyId}`).slice(0, 60), colonyId: r.colonyId,
      capacity: clampC(numC(r.capacity, 20), 1, 500), auto: r.auto !== false,
      totalMoved: clampC(numC(r.totalMoved), 0, 1e12),
      totalCost: clampC(numC(r.totalCost), 0, 1e12), bottleneck: !!r.bottleneck,
    }));
  co.discoveries = { done: [], active: null };
  if (raw.discoveries && typeof raw.discoveries === 'object') {
    co.discoveries.done = [...new Set((Array.isArray(raw.discoveries.done)
      ? raw.discoveries.done : []).filter((id) => cosmosDiscovery(id)))];
    const a = raw.discoveries.active;
    if (a && cosmosDiscovery(a.id) && !co.discoveries.done.includes(a.id)) {
      co.discoveries.active = { id: a.id,
        progressDays: clampC(numC(a.progressDays), 0, 10000),
        startedAt: numC(a.startedAt, clock) };
    }
  }
  co.automation = { ...base.automation, ...(raw.automation || {}) };
  co.automation.enabled = !!co.automation.enabled;
  co.automation.maxDailySpend = clampC(numC(co.automation.maxDailySpend, 100000), 0, 5000000);
  co.automation.reserveCoins = clampC(numC(co.automation.reserveCoins, 100000), 0, 1e9);
  co.automation.domains = { ...base.automation.domains,
    ...((raw.automation && raw.automation.domains) || {}) };
  for (const k of Object.keys(COSMOS_AUTOMATION_DOMAINS)) {
    co.automation.domains[k] = !!co.automation.domains[k];
  }
  co.automation.history = (Array.isArray(co.automation.history)
    ? co.automation.history : []).slice(-COSMOS_LIMITS.automationHistory);
  co.automation.bottlenecks = (Array.isArray(co.automation.bottlenecks)
    ? co.automation.bottlenecks : []).slice(-10);
  co.governance = { ...base.governance, ...(raw.governance || {}) };
  if (!COSMOS_GOV_MODELS[co.governance.model]) co.governance.model = 'federal';
  co.governance.taxRate = clampC(numC(co.governance.taxRate, 12), 0, 35);
  co.governance.regionalBudget = { ...base.governance.regionalBudget,
    ...(co.governance.regionalBudget || {}) };
  co.governance.legislation = { ...base.governance.legislation,
    ...(co.governance.legislation || {}) };
  co.agreements = (Array.isArray(raw.agreements) ? raw.agreements : [])
    .filter((a) => a && typeof a.partner === 'string')
    .slice(-COSMOS_LIMITS.agreements);
  const ev = raw.events && typeof raw.events === 'object' ? raw.events : {};
  co.events = {
    pending: ev.pending && COSMOS_EVENTS.some((e) => e.id === ev.pending.id)
      ? { id: ev.pending.id, at: numC(ev.pending.at, clock) } : null,
    lastAt: numC(ev.lastAt),
    history: (Array.isArray(ev.history) ? ev.history : []).slice(-COSMOS_LIMITS.history),
    effects: (Array.isArray(ev.effects) ? ev.effects : [])
      .filter((e) => e && numC(e.until) > clock).slice(-6),
  };
  co.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) co.counters[k] = clampC(numC(co.counters[k]), 0, 1e12);
  co.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of ['revenue', 'costs', 'taxes']) co.finance[k] = clampC(numC(co.finance[k]), 0, 1e12);
  co.classIndex = clampC(Math.floor(numC(raw.classIndex)), 0, CIV_CLASSES.length - 1);
  co.classHistory = (Array.isArray(raw.classHistory) ? raw.classHistory : []).slice(-20);
  co.lastCosmosAt = numC(raw.lastCosmosAt, clock);
  co._v14 = 1;
  state.cosmos = co;
  return co;
}
function eraIdx(state) {
  return state.world ? clampC(Math.floor(numC(state.world.eraIndex)), 0, WORLD_ERAS.length - 1) : 0;
}
export function cosmosUnlocked(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  if (!sp.founded) {
    return { ok: false, error: 'Funde a agência espacial (aba 🚀 Espaço) para abrir a escala cósmica.' };
  }
  if (eraIdx(state) < 6) {
    return { ok: false, error: `Megaconstruções abrem na ${WORLD_ERAS[6].name} (você está na ${WORLD_ERAS[eraIdx(state)].name}).` };
  }
  return { ok: true };
}
function requireCosmos(state, now) {
  const gate = cosmosUnlocked(state, now);
  if (!gate.ok) return gate;
  return { ok: true, co: ensureCosmos(state, now) };
}
function spendCoins(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) return { ok: false, error: `Moedas insuficientes (precisa 🪙 ${cost.toLocaleString('pt-BR')}).` };
  state.coins -= cost;
  addLedger(state, 'cosmos', desc, -cost, 0, now);
  return { ok: true, cost };
}
function stockOf(state, key) {
  const co = ensureCosmos(state, state.lastTick || 0);
  if (cosmosResource(key)) return co.resources[key] || 0;
  if (key === 'raw' || key === 'goods') return (state.stock && state.stock[key]) || 0;
  return (state.world && state.world.stocks && state.world.stocks[key]) || 0;
}
function addStock(state, key, delta) {
  const co = ensureCosmos(state, state.lastTick || 0);
  if (cosmosResource(key)) { co.resources[key] = Math.max(0, (co.resources[key] || 0) + delta); return; }
  if (key === 'raw' || key === 'goods') {
    state.stock = state.stock || { raw: 0, goods: 0 };
    state.stock[key] = Math.max(0, (state.stock[key] || 0) + delta); return;
  }
  ensureWorld(state, state.lastTick || 0);
  state.world.stocks[key] = Math.max(0, (state.world.stocks[key] || 0) + delta);
}
function payMaterials(state, materials, fraction = 1) {
  for (const [key, qty] of Object.entries(materials || {})) {
    const need = Math.ceil(qty * fraction);
    if (stockOf(state, key) < need) {
      const label = cosmosResource(key) ? cosmosResource(key).name : key;
      return { ok: false, error: `Material insuficiente: ${label} (precisa ${need}, tem ${Math.floor(stockOf(state, key))}). Converta recursos na aba Cósmico.` };
    }
  }
  for (const [key, qty] of Object.entries(materials || {})) {
    addStock(state, key, -Math.ceil(qty * fraction));
  }
  return { ok: true };
}
const logScale = (v, ref) => clampC(100 * Math.log10(1 + Math.max(0, v)) / Math.log10(1 + ref), 0, 100);

// ---------- Classificação por capacidades reais ----------
export function civilizationClassification(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const buildings = (state.buildings || []).length
    + ((state.empire && state.empire.cities) || []).reduce((s, c) => s + ((c.buildings || []).length), 0);
  const sats = Object.values(sp.satellites || {}).reduce((a, v) => a + v, 0);
  const builtTotal = Object.values(co.built).reduce((a, v) => a + v, 0);
  const energyProd = energyBalance(state, co).production;
  const resourceTotal = Object.values(co.resources).reduce((a, v) => a + v, 0)
    + ((state.world.stocks && state.world.stocks.espacial) || 0);
  const terraformDone = co.terraform.filter((t) => t.status === 'done').length;
  const capacities = {
    energia: roundC(clampC(logScale(energyProd, 800) * 0.8
      + Object.values(co.energySources).reduce((a, v) => a + v, 0) * 2, 0, 100)),
    ciencia: roundC(clampC((state.world.science.done || []).length * 2.2
      + (sp.tech.done || []).length * 3 + co.discoveries.done.length * 5
      // Fase 23: pesquisa avançada/descobertas raras somam à ciência.
      + ((state.phenomena23 && state.phenomena23.researchDone) || []).length * 1
      + ((state.phenomena23 && state.phenomena23.discoveriesDone) || []).length * 2
      + logScale(state.world.science.totalEarned || 0, 20000) * 0.25, 0, 100)),
    industria: roundC(clampC(logScale(buildings, 220) * 0.7
      + logScale((state.stock && state.stock.goods) || 0, 20000) * 0.3, 0, 100)),
    espaco: roundC(clampC(sp.colonies.length * 9 + sats * 1.2
      + sp.counters.missionsDone * 1.5 + co.distantColonies.length * 12
      + Object.values(co.systems).filter((s) => s.explored).length * 4
      + ((state.expansion && state.expansion.counters
        && state.expansion.counters.discoveries) || 0) * 1.5, 0, 100)),
    planetaria: roundC(clampC(terraformDone * 14
      + co.terraform.reduce((s, t) => s + t.progress / 100, 0) * 6
      + builtTotal * 8, 0, 100)),
    construcao: roundC(clampC(builtTotal * 14 + co.megaprojects.length * 5
      + Object.values(sp.agency.facilities || {}).reduce((a, v) => a + v, 0) * 1.2, 0, 100)),
    recursos: roundC(logScale(resourceTotal, 3000)),
    integracao: roundC(clampC(logScale(sp.counters.tradeVolume + co.counters.tradeVolume, 2000000) * 0.6
      + sp.routes.length * 3 + co.interstellarRoutes.length * 5
      + co.agreements.length * 3
      // Fase 24: organizações/tratados interestelares somam integração.
      + Math.min(12, ((state.governance24 && state.governance24.counters
        && state.governance24.counters.orgsJoined) || 0) * 2
        + ((state.governance24 && state.governance24.counters
          && state.governance24.counters.treaties) || 0) * 2)
      + ((state.expansion && state.expansion.routes) || []).length * 3
      + ((state.expansion && state.expansion.hubs) || []).length * 2, 0, 100)),
    administracao: roundC(clampC((state.managers || []).length * 6
      // Fase 24: leis/projetos coletivos somam administração (teto).
      + Math.min(10, ((state.governance24 && state.governance24.counters
        && state.governance24.counters.lawsEnacted) || 0) * 2
        + ((state.governance24 && state.governance24.counters
          && state.governance24.counters.projectsDone) || 0) * 2)
      + sp.colonies.reduce((s, c) => s + c.adminLevel, 0) * 2
      + (co.discoveries.done.includes('computacao_avancada') ? 15 : 0)
      + builtTotal * 3, 0, 100)),
  };
  let score = Object.values(capacities).reduce((a, v) => a + v, 0) / 9;
  const caps = [];
  if (!sp.colonies.length) { score = Math.min(score, 31); caps.push('Sem colônia extraterrestre, teto multiplanetária inicial.'); }
  if (!co.distantColonies.length) { score = Math.min(score, 61); caps.push('Sem colônia interestelar, teto interestelar inicial.'); }
  if (!builtTotal) { score = Math.min(score, 77); caps.push('Sem megaconstrução concluída, teto interestelar.'); }
  score = roundC(score);
  let index = 0;
  CIV_CLASSES.forEach((c, i) => { if (score >= c.min) index = i; });
  return { score, index, current: CIV_CLASSES[index],
    next: CIV_CLASSES[index + 1] || null, capacities, caps,
    formula: 'Média das 9 capacidades (0–100), com tetos por marcos reais (colônia, colônia interestelar, megaconstrução).' };
}
function classGate(state, classMin, now) {
  const cls = civilizationClassification(state, now);
  if (cls.index < classMin) {
    return { ok: false, error: `Requer ${CIV_CLASSES[classMin].name} (você: ${cls.current.name}, ${cls.score} pts). ${cls.caps.join(' ')}` };
  }
  return { ok: true, cls };
}

// ---------- Recursos e cadeias ----------
export function convertCosmosResource(state, recipeId, batches = 1, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const recipe = cosmosRecipe(recipeId);
  if (!recipe) return { ok: false, error: 'Receita desconhecida.' };
  const n = clampC(Math.floor(numC(batches, 1)), 1, 100);
  for (const [key, qty] of Object.entries(recipe.inputs)) {
    if (stockOf(state, key) < qty * n) {
      const label = cosmosResource(key) ? cosmosResource(key).name : key;
      return { ok: false, error: `Entrada insuficiente: ${label} (precisa ${qty * n}).` };
    }
  }
  for (const [key, qty] of Object.entries(recipe.inputs)) addStock(state, key, -qty * n);
  const bonus = gate.co.discoveries.done.includes('producao_avancada') ? 1 : 0;
  for (const [key, qty] of Object.entries(recipe.outputs)) addStock(state, key, (qty + bonus) * n);
  gate.co.counters.converted += n;
  return { ok: true, recipe, batches: n };
}
export function sellCosmosResource(state, resourceId, qty, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const res = cosmosResource(resourceId);
  if (!res) return { ok: false, error: 'Recurso desconhecido.' };
  const n = clampC(Math.floor(numC(qty)), 1, 10000);
  if ((gate.co.resources[resourceId] || 0) < n) return { ok: false, error: 'Estoque insuficiente.' };
  gate.co.resources[resourceId] -= n;
  const revenue = Math.round(res.price * n * 0.9); // spread de mercado
  state.coins += revenue;
  gate.co.counters.tradeVolume += revenue;
  gate.co.finance.revenue += revenue;
  addLedger(state, 'cosmos', `Venda cósmica: ${res.name} ×${n}`, revenue, 0, now);
  return { ok: true, revenue };
}

// ---------- Megaconstruções em etapas ----------
function stageCost(def) {
  return { coins: Math.round(def.coins / def.stages),
    materials: Object.fromEntries(Object.entries(def.materials)
      .map(([k, v]) => [k, Math.ceil(v / def.stages)])) };
}
function cooperationCount(state) {
  const sp = ensureSpace(state, state.lastTick || 0);
  const cities = ((state.empire && state.empire.cities) || []).length;
  return Math.max(cities, 1) + sp.colonies.length;
}
export function startMegaproject(state, kind, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const def = megastructure(kind);
  if (!def) return { ok: false, error: 'Megaconstrução desconhecida.' };
  if (eraIdx(state) < def.era) {
    return { ok: false, error: `Requer ${WORLD_ERAS[def.era].name} (você está na ${WORLD_ERAS[eraIdx(state)].name}).` };
  }
  const cg = classGate(state, def.classMin, now);
  if (!cg.ok) return cg;
  if (gate.co.megaprojects.length >= COSMOS_LIMITS.megaprojectsActive) {
    return { ok: false, error: 'Limite de megaprojetos simultâneos atingido.' };
  }
  if (def.coop && cooperationCount(state) < 3) {
    return { ok: false, error: 'Este projeto exige cooperação entre cidades/colônias (tenha ao menos 2 colônias ou cidades adicionais) — ou abra o projeto coletivo no servidor (aba Coop. cósmica).' };
  }
  const project = { id: `mega-${kind}-${now}`, kind, stage: 1, progressHours: 0,
    status: 'awaiting', priority: 5, spentCoins: 0, startedAt: now,
    participants: cooperationCount(state) };
  gate.co.megaprojects.push(project);
  const funded = fundMegaprojectStage(state, project.id, now);
  if (!funded.ok) {
    gate.co.megaprojects = gate.co.megaprojects.filter((p) => p.id !== project.id);
    return funded;
  }
  worldRecordHistory(state, 'civilizacao', `Megaprojeto iniciado: ${def.name}`,
    `${def.stages} etapas, cooperação de ${project.participants} cidades/colônias.`, now);
  return { ok: true, project };
}
export function fundMegaprojectStage(state, projectId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const project = gate.co.megaprojects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Megaprojeto não encontrado.' };
  if (project.status === 'active') return { ok: false, error: 'Etapa já financiada e em obra.' };
  if (project.status === 'suspended') return { ok: false, error: 'Projeto suspenso: retome antes de financiar.' };
  const def = megastructure(project.kind);
  const cost = stageCost(def);
  const discount = gate.co.discoveries.done.includes('materiais_fronteira') ? 0.9 : 1;
  const materials = Object.fromEntries(Object.entries(cost.materials)
    .map(([k, v]) => [k, Math.max(1, Math.ceil(v * discount))]));
  const paid = payMaterials(state, materials, 1);
  if (!paid.ok) return paid;
  const spent = spendCoins(state, cost.coins, `Megaprojeto ${def.name} — etapa ${project.stage}`, now);
  if (!spent.ok) {
    for (const [k, v] of Object.entries(materials)) addStock(state, k, v);
    return spent;
  }
  project.status = 'active';
  project.progressHours = 0;
  project.spentCoins += spent.cost;
  gate.co.finance.costs += spent.cost;
  return { ok: true, project, cost: spent.cost };
}
export function setMegaprojectStatus(state, projectId, action, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const project = gate.co.megaprojects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Megaprojeto não encontrado.' };
  const def = megastructure(project.kind);
  if (action === 'suspend') {
    if (project.status !== 'active') return { ok: false, error: 'Só suspende etapa em obra.' };
    project.status = 'suspended';
    return { ok: true, project, note: 'Suspenso: custos já realizados não voltam; progresso preservado.' };
  }
  if (action === 'resume') {
    if (project.status !== 'suspended') return { ok: false, error: 'Projeto não está suspenso.' };
    project.status = 'active';
    return { ok: true, project };
  }
  if (action === 'cancel') {
    // Regra exibida: moedas gastas não voltam; materiais da etapa atual
    // voltam na fração ainda não construída.
    let refunded = {};
    if (project.status === 'active' || project.status === 'suspended') {
      const fractionLeft = clampC(1 - project.progressHours / def.stageHours, 0, 1);
      const cost = stageCost(def);
      for (const [k, v] of Object.entries(cost.materials)) {
        const back = Math.floor(v * fractionLeft);
        if (back > 0) { addStock(state, k, back); refunded[k] = back; }
      }
    }
    gate.co.megaprojects = gate.co.megaprojects.filter((p) => p.id !== projectId);
    return { ok: true, refunded,
      note: 'Cancelado: moedas gastas não voltam; materiais não construídos da etapa retornaram.' };
  }
  return { ok: false, error: 'Ação desconhecida.' };
}
export function reorderMegaproject(state, projectId, priority, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const project = gate.co.megaprojects.find((p) => p.id === projectId);
  if (!project) return { ok: false, error: 'Megaprojeto não encontrado.' };
  project.priority = clampC(Math.floor(numC(priority, 5)), 1, 9);
  return { ok: true, project };
}

// ---------- Energia avançada ----------
export function energyBalance(state, co) {
  const c = co || ensureCosmos(state, state.lastTick || 0);
  const sp = ensureSpace(state, state.lastTick || 0);
  let production = 20; // base planetária
  let storageCap = 2000;
  let lossCut = 0;
  let efficiency = 0;
  for (const src of ENERGY_SOURCES) {
    const n = c.energySources[src.id] || 0;
    production += (src.production || 0) * n;
    storageCap += (src.storage || 0) * n;
    lossCut = Math.max(lossCut, src.lossCut || 0);
    efficiency = Math.max(efficiency, src.efficiency || 0);
  }
  for (const m of MEGASTRUCTURES) {
    production += ((m.effects && m.effects.energyProd) || 0) * (c.built[m.id] || 0);
  }
  // Fase 22: engenharia estelar entra na mesma rede (eficiência da
  // estrutura já inclui manutenção/gargalo; sem energia infinita —
  // venda do excedente tem teto na camada F22).
  const mega22Built = (state.megastructures22
    && state.megastructures22.built) || [];
  const MEGA22_ENERGY = { enxame_coletores: [900, 40],
    rede_estacoes: [0, 120], plataforma_pesquisa_cosmica: [0, 180],
    complexo_industrial_orbital: [0, 320], habitat_gigantesco: [0, 380],
    anel_habitacional: [0, 600], centro_energetico_estelar: [2600, 150],
    esfera_coleta_energetica: [6000, 300] };
  for (const b of mega22Built) {
    const pair = MEGA22_ENERGY[b.kind];
    if (pair) production += pair[0] * Math.max(0.3, Math.min(1, b.efficiency ?? 0.9));
  }
  production += (sp.satellites.coletor || 0) * 0
    + ((sp.satellites.comunicacao || 0) + (sp.satellites.observacao || 0)) * 1;
  if (c.discoveries.done.includes('energia_fronteira')) production *= 1.15;
  let consumption = sp.colonies.reduce((s, col) => s + 8 + col.pop / 200, 0)
    + c.distantColonies.reduce((s, col) => s + 25 + col.pop / 100, 0)
    + c.megaprojects.filter((p) => p.status === 'active')
      .reduce((s, p) => s + megastructure(p.kind).energyUse * 0.6, 0)
    + MEGASTRUCTURES.reduce((s, m) => s + m.energyUse * (c.built[m.id] || 0), 0)
    + c.terraform.filter((t) => t.status === 'active').length * 15
    // Fase 20: hubs/rotas/expedições da expansão consomem da mesma rede.
    + ((state.expansion && state.expansion.hubs) || [])
      .reduce((sum, h) => sum + 6 * (h.level || 1), 0)
    + ((state.expansion && state.expansion.routes) || []).length * 4
    + ((state.expansion && state.expansion.expeditions) || [])
      .filter((e) => e.status === 'active').length * 10
    + mega22Built.reduce((sum, b) => sum
      + ((MEGA22_ENERGY[b.kind] || [0, 0])[1]), 0)
    + ((state.megastructures22 && state.megastructures22.projects) || [])
      .filter((p) => p.status === 'active').length * 60
    + ((state.megastructures22 && state.megastructures22.links) || [])
      .length * 5
    // Fase 23: centros científicos/missões consomem da mesma rede
    // (eficiência de centros pode reduzir; teto pelo catálogo F23).
    + ((state.phenomena23 && state.phenomena23.centers) || [])
      .reduce((sum, c) => sum + ({ observatorio_avancado: 60,
        laboratorio_alta_energia: 180, centro_pesquisa_cosmica: 110,
        plataforma_analise_orbital: 140,
        instalacao_espacial_cientifica: 200,
        rede_pesquisa_distribuida: 220 }[c.kind] || 0)
        * Math.max(1, Math.min(3, c.level || 1)), 0)
    + ((state.phenomena23 && state.phenomena23.missions) || [])
      .filter((m) => m.status === 'active').length * 35
    + ((state.phenomena23 && state.phenomena23.research) || [])
      .filter((r) => r.status === 'active').length * 20;
  consumption *= (1 - efficiency);
  const lossRate = clampC(0.12 * (1 - lossCut), 0.02, 0.12);
  const losses = production * lossRate;
  return { production: roundC(production), consumption: roundC(consumption),
    losses: roundC(losses), lossRate: roundC(lossRate), storageCap,
    net: roundC(production - losses - consumption) };
}
export function buildEnergySource(state, sourceId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const def = energySource(sourceId);
  if (!def) return { ok: false, error: 'Fonte de energia desconhecida.' };
  if (eraIdx(state) < def.era) return { ok: false, error: `Requer ${WORLD_ERAS[def.era].name}.` };
  const cg = classGate(state, def.classMin, now);
  if (!cg.ok) return cg;
  if ((gate.co.energySources[sourceId] || 0) >= COSMOS_LIMITS.energyPerType) {
    return { ok: false, error: 'Limite desta fonte atingido.' };
  }
  const paid = payMaterials(state, def.materials, 1);
  if (!paid.ok) return paid;
  const spent = spendCoins(state, def.coins, `Energia avançada: ${def.name}`, now);
  if (!spent.ok) {
    for (const [k, v] of Object.entries(def.materials || {})) addStock(state, k, v);
    return spent;
  }
  gate.co.energySources[sourceId] = (gate.co.energySources[sourceId] || 0) + 1;
  gate.co.counters.energyBuilt += 1;
  gate.co.finance.costs += spent.cost;
  return { ok: true, count: gate.co.energySources[sourceId], balance: energyBalance(state, gate.co) };
}

// ---------- Engenharia planetária gradual ----------
export function startTerraform(state, typeId, targetId, opts = {}, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const def = terraformType(typeId);
  if (!def) return { ok: false, error: 'Projeto de engenharia desconhecido.' };
  const dest = spaceDestination(targetId);
  const sys = starSystem(targetId);
  if (!dest && !sys) return { ok: false, error: 'Destino desconhecido.' };
  if (dest && !dest.colony) return { ok: false, error: 'Engenharia planetária exige destino colonizável.' };
  const sp = ensureSpace(state, now);
  const hasPresence = dest
    ? sp.colonies.some((c) => c.destId === targetId)
      || (sp.explored[targetId] && sp.explored[targetId].knowledge >= 40)
    : gate.co.distantColonies.some((c) => c.systemId === targetId)
      || (gate.co.systems[targetId] && gate.co.systems[targetId].explored);
  if (!hasPresence) {
    return { ok: false, error: 'Explore o destino ou funde uma colônia antes de transformar o ambiente.' };
  }
  if (def.irreversible && opts.confirm !== true) {
    return { ok: false, needsConfirmation: true,
      error: `⚠️ ${def.name} é IRREVERSÍVEL e gradual (${def.days} dias). Confirme explicitamente para iniciar.` };
  }
  const cg = classGate(state, def.classMin, now);
  if (!cg.ok) return cg;
  if (gate.co.terraform.filter((t) => t.status === 'active').length >= COSMOS_LIMITS.terraformActive) {
    return { ok: false, error: 'Limite de projetos de engenharia simultâneos atingido.' };
  }
  if (gate.co.terraform.some((t) => t.type === typeId && t.targetId === targetId && t.status !== 'done')) {
    return { ok: false, error: 'Já existe este projeto neste destino.' };
  }
  const spent = spendCoins(state, def.coins, `Engenharia planetária: ${def.name}`, now);
  if (!spent.ok) return spent;
  const project = { id: `terra-${typeId}-${targetId}-${now}`, type: typeId, targetId,
    progress: 0, status: 'active', confirmedIrreversible: !!opts.confirm, startedAt: now };
  gate.co.terraform.push(project);
  gate.co.finance.costs += spent.cost;
  return { ok: true, project };
}
export function setTerraformStatus(state, projectId, action, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const project = gate.co.terraform.find((t) => t.id === projectId);
  if (!project) return { ok: false, error: 'Projeto não encontrado.' };
  const def = terraformType(project.type);
  if (action === 'suspend' && project.status === 'active') {
    project.status = 'suspended'; return { ok: true, project };
  }
  if (action === 'resume' && project.status === 'suspended') {
    project.status = 'active'; return { ok: true, project };
  }
  if (action === 'reverse') {
    if (def.irreversible) {
      return { ok: false, error: 'Projeto irreversível confirmado pelo jogador: não pode ser revertido.' };
    }
    const spent = spendCoins(state, Math.round(def.coins * 0.2),
      `Reversão parcial: ${def.name}`, now);
    if (!spent.ok) return spent;
    project.progress = Math.max(0, project.progress - 25);
    if (project.status === 'done') project.status = 'suspended';
    return { ok: true, project, note: 'Reversão parcial de 25% aplicada (custo de 20%).' };
  }
  return { ok: false, error: 'Ação inválida para o estado atual.' };
}

// ---------- Expansão interestelar limitada ----------
export function exploreStarSystem(state, systemId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const sys = starSystem(systemId);
  if (!sys || systemId === 'origem') return { ok: false, error: 'Sistema desconhecido.' };
  const cg = classGate(state, sys.classMin, now);
  if (!cg.ok) return cg;
  const current = gate.co.systems[systemId];
  if (current && current.explored) return { ok: false, error: 'Sistema já explorado.' };
  if (current && current.exploringDaysLeft > 0) return { ok: false, error: 'Exploração já em andamento.' };
  const exploredCount = Object.values(gate.co.systems).filter((s) => s.explored).length;
  if (exploredCount >= COSMOS_LIMITS.systems) return { ok: false, error: 'Limite de sistemas atingido.' };
  const cost = Math.round(sys.distance * 25000);
  const paid = payMaterials(state, { energeticos: Math.ceil(sys.distance / 2) }, 1);
  if (!paid.ok) return paid;
  const spent = spendCoins(state, cost, `Exploração interestelar: ${sys.name}`, now);
  if (!spent.ok) { addStock(state, 'energeticos', Math.ceil(sys.distance / 2)); return spent; }
  const speed = gate.co.discoveries.done.includes('astronomia_profunda') ? 0.7 : 1;
  const days = Math.ceil(sys.distance * 6 * speed);
  gate.co.systems[systemId] = { explored: false, knowledge: 5, exploringDaysLeft: days };
  gate.co.finance.costs += spent.cost;
  return { ok: true, system: sys, days, cost: spent.cost,
    note: `Distância ${sys.distance}: comunicação e logística levam tempo (sem atalhos).` };
}
export function foundDistantColony(state, systemId, opts = {}, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const sys = starSystem(systemId);
  if (!sys || systemId === 'origem') return { ok: false, error: 'Sistema desconhecido.' };
  if (!gate.co.systems[systemId] || !gate.co.systems[systemId].explored) {
    return { ok: false, error: 'Explore o sistema antes de colonizar.' };
  }
  const cg = classGate(state, Math.max(3, sys.classMin), now);
  if (!cg.ok) return cg;
  if (gate.co.distantColonies.length >= COSMOS_LIMITS.distantColonies) {
    return { ok: false, error: 'Limite de colônias distantes atingido (expansão não é ilimitada).' };
  }
  if (gate.co.distantColonies.some((c) => c.systemId === systemId)) {
    return { ok: false, error: 'Já há colônia distante neste sistema.' };
  }
  const paid = payMaterials(state,
    { construcao_espacial: 40, biologicos: 20, energeticos: 20 }, 1);
  if (!paid.ok) return paid;
  const cost = Math.round(600000 + sys.distance * 20000);
  const spent = spendCoins(state, cost, `Colônia interestelar: ${sys.name}`, now);
  if (!spent.ok) {
    addStock(state, 'construcao_espacial', 40);
    addStock(state, 'biologicos', 20);
    addStock(state, 'energeticos', 20);
    return spent;
  }
  const cultures = ['pioneira', 'científica', 'oceânica', 'artesanal', 'tecnológica'];
  const colony = { id: `dist-${systemId}`, systemId,
    name: String(opts.name || `Nova ${sys.name.replace(/^[^ ]+ /, '')}`).trim().slice(0, 32),
    pop: 200, satisfaction: 60, autonomy: 55,
    culture: cultures[Math.floor(hashC(systemId) * cultures.length)],
    education: 55, inequality: 45, balance: 20000, stock: 100, foundedAt: now };
  gate.co.distantColonies.push(colony);
  gate.co.counters.distantColonies += 1;
  gate.co.counters.prestige += 30;
  gate.co.finance.costs += spent.cost;
  worldRecordHistory(state, 'civilizacao', `Primeira colônia em ${sys.name}`,
    `${colony.name} fundada a ${sys.distance} unidades de distância.`, now);
  return { ok: true, colony };
}
export function createInterstellarRoute(state, colonyId, capacity = 20, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const colony = gate.co.distantColonies.find((c) => c.id === colonyId);
  if (!colony) return { ok: false, error: 'Colônia distante não encontrada.' };
  if (gate.co.interstellarRoutes.length >= COSMOS_LIMITS.interstellarRoutes) {
    return { ok: false, error: 'Limite de rotas interestelares atingido.' };
  }
  const sys = starSystem(colony.systemId);
  const cap = clampC(Math.floor(numC(capacity, 20)), 1, 200);
  const discount = gate.co.discoveries.done.includes('transporte_interestelar') ? 0.75 : 1;
  const cost = Math.round(sys.distance * cap * 120 * discount);
  const spent = spendCoins(state, cost, `Rota interestelar p/ ${colony.name}`, now);
  if (!spent.ok) return spent;
  const route = { id: `irota-${colonyId}-${now}`, colonyId, capacity: cap, auto: true,
    totalMoved: 0, totalCost: spent.cost, bottleneck: false };
  gate.co.interstellarRoutes.push(route);
  return { ok: true, route, distance: sys.distance };
}

// ---------- Automação cósmica (prioridades/limites do jogador) ----------
export function setCosmosAutomation(state, patch = {}, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const a = gate.co.automation;
  if (patch.enabled != null) a.enabled = !!patch.enabled;
  if (patch.maxDailySpend != null) a.maxDailySpend = clampC(numC(patch.maxDailySpend), 0, 5000000);
  if (patch.reserveCoins != null) a.reserveCoins = clampC(numC(patch.reserveCoins), 0, 1e9);
  if (patch.domains && typeof patch.domains === 'object') {
    for (const k of Object.keys(COSMOS_AUTOMATION_DOMAINS)) {
      if (patch.domains[k] != null) a.domains[k] = !!patch.domains[k];
    }
  }
  return { ok: true, automation: a,
    note: 'Automação nunca gasta gemas, nunca funda colônia/megaprojeto e respeita reserva e teto diário.' };
}
function automationLog(co, text, now) {
  co.automation.history.push({ t: now || 0, text: String(text).slice(0, 180) });
  if (co.automation.history.length > COSMOS_LIMITS.automationHistory) {
    co.automation.history = co.automation.history.slice(-COSMOS_LIMITS.automationHistory);
  }
}

// ---------- Governança e sociedade interestelar ----------
export function setCosmosGovernance(state, patch = {}, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const g = gate.co.governance;
  if (patch.model != null) {
    if (!COSMOS_GOV_MODELS[patch.model]) return { ok: false, error: 'Modelo administrativo desconhecido.' };
    g.model = patch.model;
  }
  if (patch.taxRate != null) g.taxRate = clampC(numC(patch.taxRate), 0, 35);
  if (patch.regionalBudget && typeof patch.regionalBudget === 'object') {
    const rb = { terra: clampC(numC(patch.regionalBudget.terra, g.regionalBudget.terra), 0, 100),
      colonias: clampC(numC(patch.regionalBudget.colonias, g.regionalBudget.colonias), 0, 100),
      interestelar: clampC(numC(patch.regionalBudget.interestelar, g.regionalBudget.interestelar), 0, 100) };
    const sum = rb.terra + rb.colonias + rb.interestelar;
    if (sum <= 0) return { ok: false, error: 'Orçamento regional não pode ser zero.' };
    g.regionalBudget = { terra: roundC(rb.terra / sum * 100),
      colonias: roundC(rb.colonias / sum * 100),
      interestelar: roundC(rb.interestelar / sum * 100) };
  }
  if (patch.legislation && typeof patch.legislation === 'object') {
    const allowed = { mineracao: ['livre', 'regulada', 'preservacao'],
      ambiente: ['protecao', 'equilibrio', 'exploracao'],
      comercio: ['aberto', 'protecionista', 'livre'] };
    for (const [k, values] of Object.entries(allowed)) {
      if (patch.legislation[k] != null) {
        if (!values.includes(patch.legislation[k])) {
          return { ok: false, error: `Legislação inválida: ${k}.` };
        }
        g.legislation[k] = patch.legislation[k];
      }
    }
  }
  return { ok: true, governance: g };
}
export function cosmosSociety(state, now) {
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const groups = [
    ...sp.colonies.map((c) => ({ pop: c.pop, satisfaction: c.satisfaction,
      autonomy: c.autonomy, education: c.education, inequality: c.inequality,
      culture: c.spec })),
    ...co.distantColonies.map((c) => ({ pop: c.pop, satisfaction: c.satisfaction,
      autonomy: c.autonomy, education: c.education, inequality: c.inequality,
      culture: c.culture })),
  ];
  const totalPop = groups.reduce((s, g) => s + g.pop, 0);
  const wavg = (key) => totalPop > 0
    ? roundC(groups.reduce((s, g) => s + g[key] * g.pop, 0) / totalPop) : 0;
  const cultures = new Set(groups.map((g) => g.culture)).size;
  const satisfactions = groups.map((g) => g.satisfaction);
  const regionalGap = satisfactions.length > 1
    ? roundC(Math.max(...satisfactions) - Math.min(...satisfactions)) : 0;
  const adminCapacity = 4 + (state.managers || []).length * 2
    + sp.colonies.reduce((s, c) => s + c.adminLevel, 0)
    + (co.discoveries.done.includes('computacao_avancada') ? 12 : 0)
    + Object.values(co.built).reduce((a, v) => a + v, 0) * 3;
  const adminLoad = sp.colonies.length * 2 + co.distantColonies.length * 5
    + co.megaprojects.length * 2 + co.terraform.filter((t) => t.status === 'active').length;
  return { population: Math.round(totalPop), groups: groups.length,
    satisfaction: wavg('satisfaction'), autonomy: wavg('autonomy'),
    education: wavg('education'), inequality: wavg('inequality'),
    diversity: cultures, regionalGap, adminCapacity, adminLoad,
    adminOverload: adminLoad > adminCapacity,
    stability: roundC(clampC(60 + (wavg('satisfaction') - 60) * 0.6
      - Math.max(0, adminLoad - adminCapacity) * 1.5 - regionalGap * 0.2, 0, 100)) };
}

// ---------- Descobertas de longo prazo ----------
export function startCosmosDiscovery(state, discoveryId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const def = cosmosDiscovery(discoveryId);
  if (!def) return { ok: false, error: 'Descoberta desconhecida.' };
  if (gate.co.discoveries.done.includes(discoveryId)) return { ok: false, error: 'Descoberta já concluída.' };
  if (gate.co.discoveries.active) return { ok: false, error: 'Uma descoberta por vez.' };
  ensureWorld(state, now);
  if ((state.world.science.points || 0) < def.points) {
    return { ok: false, error: `Pontos de ciência insuficientes (precisa ${def.points}, mesmo pool da ciência).` };
  }
  const spent = spendCoins(state, def.coins, `Descoberta: ${def.name}`, now);
  if (!spent.ok) return spent;
  state.world.science.points -= def.points;
  gate.co.discoveries.active = { id: discoveryId, progressDays: 0, startedAt: now };
  gate.co.finance.costs += spent.cost;
  return { ok: true, discovery: def };
}

// ---------- Diplomacia interestelar local (simuladas rotuladas) ----------
export const COSMOS_PARTNERS = [
  'Confederação Ferrífera (simulada)', 'Liga dos Portos Claros (simulada)',
  'Reino do Vale Verde (simulada)', 'Tecnocracia de Nova Técnica (simulada)',
  'Principado Alto da Serra (simulada)', 'Confederação das Ilhas Livres (simulada)',
];
export function proposeCosmosAgreement(state, partner, kind, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const kinds = ['alianca_interestelar', 'tratado_economico', 'cooperacao_cientifica',
    'exploracao_conjunta', 'disputa_comercial'];
  if (!COSMOS_PARTNERS.includes(partner)) return { ok: false, error: 'Parceira simulada desconhecida.' };
  if (!kinds.includes(kind)) return { ok: false, error: 'Tipo de acordo desconhecido.' };
  if (gate.co.agreements.some((a) => a.partner === partner && a.kind === kind && a.status === 'active')) {
    return { ok: false, error: 'Acordo já ativo com esta parceira.' };
  }
  if (gate.co.agreements.filter((a) => a.status === 'active').length >= COSMOS_LIMITS.agreements) {
    return { ok: false, error: 'Limite de acordos ativos atingido.' };
  }
  // Resposta determinística por contexto: classificação e prestígio pesam.
  const cls = civilizationClassification(state, now);
  const score = hashC(`${partner}:${kind}`) * 40 + cls.score * 0.6
    + Math.min(20, gate.co.counters.prestige / 10);
  const accepted = score >= 45;
  const agreement = { id: `acordo-${now}-${Math.floor(hashC(partner + kind) * 1e6)}`,
    partner, kind, status: accepted ? 'active' : 'rejected', at: now, simulated: true };
  gate.co.agreements.push(agreement);
  if (accepted && kind === 'alianca_interestelar') gate.co.counters.alliances += 1;
  if (accepted) {
    worldRecordHistory(state, 'diplomacia', `Acordo interestelar: ${kind}`,
      `Com ${partner} (civilização simulada).`, now);
  }
  return { ok: true, agreement, accepted,
    note: accepted ? 'Acordo aceito (parceira simulada rotulada).'
      : 'Recusado por contexto: aumente classificação/prestígio e tente de novo.' };
}
export function endCosmosAgreement(state, agreementId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const agreement = gate.co.agreements.find((a) => a.id === agreementId);
  if (!agreement || agreement.status !== 'active') return { ok: false, error: 'Acordo ativo não encontrado.' };
  agreement.status = 'ended';
  return { ok: true, agreement };
}

// ---------- Eventos cósmicos ----------
export function resolveCosmosEvent(state, optionId, now) {
  const gate = requireCosmos(state, now);
  if (!gate.ok) return gate;
  const pending = gate.co.events.pending;
  if (!pending) return { ok: false, error: 'Nenhum evento cósmico pendente.' };
  const def = COSMOS_EVENTS.find((e) => e.id === pending.id);
  const option = def.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção desconhecida.' };
  if (option.coins && option.coins < 0) {
    const spent = spendCoins(state, -option.coins, `Evento cósmico: ${def.name}`, now);
    if (!spent.ok) return spent;
  } else if (option.coins > 0) {
    state.coins += option.coins;
    addLedger(state, 'cosmos', `Evento cósmico: ${def.name}`, option.coins, 0, now);
  }
  if (option.science) {
    ensureWorld(state, now);
    state.world.science.points = (state.world.science.points || 0) + option.science;
  }
  if (option.prestige) gate.co.counters.prestige += option.prestige;
  if (option.energy) gate.co.energy.stored = Math.min(
    energyBalance(state, gate.co).storageCap, gate.co.energy.stored + option.energy);
  if (option.revenueDays) {
    gate.co.events.effects.push({ kind: 'revenueMult', mult: option.revenueDays,
      until: now + 14 * 24 * 3600 * 1000 });
  }
  gate.co.events.history.push({ id: def.id, option: optionId, at: now });
  gate.co.events.pending = null;
  gate.co.events.lastAt = now;
  return { ok: true, note: option.note };
}
function maybeCosmosEvent(state, co, now, lines) {
  if (co.events.pending) return;
  if (now - (co.events.lastAt || 0) < 14 * 24 * 3600 * 1000) return;
  const contexts = [];
  if (Object.values(co.built).some((v) => v > 0)) contexts.push('mega');
  if (co.energy.shortageFactor < 0.95) contexts.push('energy');
  if (co.interstellarRoutes.length) contexts.push('route');
  if (co.terraform.some((t) => t.status === 'active')) contexts.push('terraform');
  if (Object.values(co.systems).some((s) => s.exploringDaysLeft > 0)) contexts.push('explore');
  contexts.push('science');
  const pool = COSMOS_EVENTS.filter((e) => contexts.includes(e.context));
  if (!pool.length) return;
  const roll = hashC(`cosmos-event-${Math.floor(now / (14 * 24 * 3600 * 1000))}`);
  if (roll > 0.55) return; // espaçado: nem toda janela gera evento
  const def = pool[Math.floor(hashC(`pick-${now}`) * pool.length) % pool.length];
  co.events.pending = { id: def.id, at: now };
  lines.push(`🌌 Evento cósmico: ${def.name} — decida na aba Cósmico.`);
}

// ---------- Tick agregado (passo horário, subdividido em ≤24h) ----------
function revenueMult(co, now) {
  let mult = 1;
  for (const e of co.events.effects) {
    if (e.kind === 'revenueMult' && e.until > now) mult *= e.mult;
  }
  return mult;
}
function stepCosmosChunk(state, hours, now, lines) {
  const co = ensureCosmos(state, now);
  const sp = ensureSpace(state, now);
  ensureWorld(state, now);
  const days = hours / 24;
  // Energia: produção/consumo/perdas/armazenamento; falta = penalidade
  // proporcional (fator 0,4–1), nunca colapso punitivo.
  const bal = energyBalance(state, co);
  co.energy.capacity = bal.storageCap;
  const netDay = bal.production - bal.losses - bal.consumption;
  co.energy.stored = clampC(co.energy.stored + netDay * days, 0, bal.storageCap);
  co.energy.productionDay = bal.production;
  co.energy.consumptionDay = bal.consumption;
  co.energy.lossesDay = bal.losses;
  co.energy.shortageFactor = bal.consumption <= 0 ? 1
    : clampC((bal.production - bal.losses + co.energy.stored / Math.max(1, days))
      / bal.consumption, 0.4, 1);
  const energyFactor = co.energy.shortageFactor;
  if (energyFactor < 0.8 && days >= 1) {
    lines.push(`⚡ Energia cósmica apertada (${Math.round(energyFactor * 100)}% da demanda): operações reduzidas proporcionalmente, sem colapso.`);
  }
  // Manutenção (megaconstruções/fontes): paga o que der, nunca negativo.
  let upkeepDay = MEGASTRUCTURES.reduce((s, m) => s + m.upkeepDay * (co.built[m.id] || 0), 0)
    + ENERGY_SOURCES.reduce((s, e) => s + e.upkeepDay * (co.energySources[e.id] || 0), 0);
  if (co.discoveries.done.includes('robotica_cosmica')) upkeepDay *= 0.85;
  const upkeep = Math.min(state.coins, upkeepDay * days);
  if (upkeep > 0) {
    state.coins -= upkeep;
    co.finance.costs += upkeep;
  }
  const maintained = upkeepDay > 0 ? clampC(upkeep / (upkeepDay * days || 1), 0.3, 1) : 1;
  // Megaprojetos em obra (prioridade ordena automação; obra avança agregada).
  const speedMult = (co.discoveries.done.includes('construcao_orbital') ? 1.2 : 1)
    * energyFactor * maintained;
  for (const project of co.megaprojects) {
    if (project.status !== 'active') continue;
    const def = megastructure(project.kind);
    project.progressHours += hours * speedMult;
    if (project.progressHours >= def.stageHours) {
      if (project.stage >= def.stages) {
        co.built[project.kind] = (co.built[project.kind] || 0) + 1;
        co.counters.megaBuilt += 1;
        if (project.kind === 'cidade_orbital') co.counters.orbitalCities += 1;
        co.counters.prestige += 60;
        lines.push(`🌌 Megaconstrução concluída: ${def.name}!`);
        worldRecordHistory(state, 'civilizacao', `Megaconstrução concluída: ${def.name}`,
          def.benefit, now);
        project.status = 'done';
      } else {
        project.stage += 1;
        project.progressHours = 0;
        project.status = 'awaiting';
        lines.push(`🏗️ ${def.name}: etapa ${project.stage - 1}/${def.stages} concluída — financie a próxima.`);
      }
    }
  }
  co.megaprojects = co.megaprojects.filter((p) => p.status !== 'done');
  // Benefícios das megaconstruções prontas.
  let revenueDay = 0;
  let scienceDay = 0;
  for (const m of MEGASTRUCTURES) {
    const n = co.built[m.id] || 0;
    if (!n) continue;
    revenueDay += ((m.effects && m.effects.revenueDay) || 0) * n;
    scienceDay += ((m.effects && m.effects.scienceDay) || 0) * n;
    for (const [res, qty] of Object.entries((m.effects && m.effects.resourceDay) || {})) {
      co.resources[res] = Math.min(1e7, (co.resources[res] || 0) + qty * n * days * energyFactor);
    }
  }
  // Terraformação gradual.
  const terraSpeed = co.discoveries.done.includes('biotecnologia_ficticia') ? 1.25 : 1;
  for (const project of co.terraform) {
    if (project.status !== 'active') continue;
    const def = terraformType(project.type);
    project.progress = clampC(project.progress
      + (100 / def.days) * days * terraSpeed * energyFactor, 0, 100);
    if (project.progress >= 100) {
      project.status = 'done';
      co.counters.terraformed += 1;
      co.counters.prestige += 40;
      const dest = spaceDestination(project.targetId);
      const sys = starSystem(project.targetId);
      const baseHab = dest ? 40 : (sys ? sys.habitability : 40);
      co.habitability[project.targetId] = clampC(
        (co.habitability[project.targetId] ?? baseHab) + def.habitability, 0, 100);
      const colony = sp.colonies.find((c) => c.destId === project.targetId);
      if (colony) {
        colony.housing = Math.min(400000, colony.housing * 1.25 + 100);
        colony.satisfaction = clampC(colony.satisfaction + 6, 0, 100);
      }
      lines.push(`🪐 Engenharia planetária concluída: ${def.name} em ${dest ? dest.name : sys.name}.`);
      worldRecordHistory(state, 'civilizacao', `Planeta transformado: ${def.name}`,
        `Habitabilidade de ${dest ? dest.name : sys.name} subiu.`, now);
    }
  }
  // Exploração interestelar (distância = tempo).
  for (const sys of STAR_SYSTEMS) {
    const s = co.systems[sys.id];
    if (!s || s.explored || s.exploringDaysLeft <= 0) continue;
    s.exploringDaysLeft -= days;
    s.knowledge = clampC(s.knowledge + days * 2, 0, 100);
    if (s.exploringDaysLeft <= 0) {
      s.explored = true;
      s.knowledge = Math.max(s.knowledge, 60);
      co.counters.systemsExplored += 1;
      co.counters.prestige += 25;
      lines.push(`✨ Sistema explorado: ${sys.name} — colonização distante liberada pela classificação.`);
      worldRecordHistory(state, 'civilizacao', `Sistema explorado: ${sys.name}`,
        sys.planets, now);
    }
  }
  // Colônias distantes + rotas interestelares.
  const society = cosmosSociety(state, now);
  for (const colony of co.distantColonies) {
    const sys = starSystem(colony.systemId);
    const hab = co.habitability[colony.systemId] ?? sys.habitability;
    const growth = colony.satisfaction >= 55 && hab >= 40 ? 0.004 : -0.001;
    colony.pop = clampC(colony.pop * (1 + growth * days)
      + (co.governance.model === 'autonomista' ? colony.pop * 0.001 * days : 0),
    0, 500000);
    colony.satisfaction = clampC(colony.satisfaction
      + ((hab - 50) / 500 - (society.adminOverload ? 0.05 : 0)
        + (co.governance.model === 'centralizado' ? -0.03 : 0.02)) * days, 5, 98);
    colony.education = clampC(colony.education + days * 0.01, 0, 100);
    const yieldDay = 2 + colony.pop / 500;
    colony.stock = Math.min(1e6, colony.stock + yieldDay * days * energyFactor);
    const colonyRevenue = (400 + colony.pop * 0.8) * days;
    colony.balance += colonyRevenue * 0.7;
    revenueDay += (400 + colony.pop * 0.8) * 0.3;
  }
  for (const route of co.interstellarRoutes) {
    const colony = co.distantColonies.find((c) => c.id === route.colonyId);
    if (!colony) continue;
    const sys = starSystem(colony.systemId);
    const discount = co.discoveries.done.includes('transporte_interestelar') ? 0.75 : 1;
    const move = Math.min(colony.stock, route.capacity * days
      / Math.max(1, sys.distance / 18) * energyFactor);
    route.bottleneck = colony.stock > route.capacity * 3;
    if (move > 0) {
      colony.stock -= move;
      const res = sys.id === 'vega_ficticia' ? 'biologicos'
        : sys.id === 'kepler_serena' ? 'minerais_raros'
          : sys.id === 'nuvem_icaro' ? 'cientificos'
            : sys.id === 'forja_distante' ? 'minerais_raros'
              : sys.id === 'serena_profunda' || sys.id === 'observatorio_longe'
                || sys.id === 'sinal_sem_nome' ? 'cientificos'
                : sys.id === 'jardim_orbital' || sys.id === 'mare_azul'
                  ? 'biologicos'
                  : sys.id === 'aurora_prime' ? 'energeticos'
                    : 'materiais_avancados';
      co.resources[res] = Math.min(1e7, (co.resources[res] || 0) + move * 0.2);
      const cost = move * sys.distance * 2 * discount;
      const paidCost = Math.min(state.coins, cost);
      state.coins -= paidCost;
      route.totalMoved += move;
      route.totalCost += paidCost;
      const trade = move * 300;
      co.counters.tradeVolume += trade;
      revenueDay += trade / Math.max(days, 0.01) * 0.1;
    }
  }
  // Descobertas.
  if (co.discoveries.active) {
    const def = cosmosDiscovery(co.discoveries.active.id);
    co.discoveries.active.progressDays += days
      * (1 + scienceDay / 100) * energyFactor;
    if (co.discoveries.active.progressDays >= def.days) {
      co.discoveries.done.push(def.id);
      co.discoveries.active = null;
      co.counters.discoveries += 1;
      co.counters.prestige += 20;
      lines.push(`🔭 Descoberta concluída: ${def.name} — ${def.effect}`);
      worldRecordHistory(state, 'ciencia', `Descoberta: ${def.name}`, def.effect, now);
    }
  }
  if (scienceDay > 0) {
    state.world.science.points = (state.world.science.points || 0) + scienceDay * days;
  }
  // Acordos ativos: efeitos pequenos e limitados.
  for (const agreement of co.agreements) {
    if (agreement.status !== 'active') continue;
    if (agreement.kind === 'tratado_economico') revenueDay += 300;
    if (agreement.kind === 'cooperacao_cientifica') {
      state.world.science.points = (state.world.science.points || 0) + 1.5 * days;
    }
    if (agreement.kind === 'disputa_comercial') revenueDay -= 150;
  }
  // Receita + imposto cósmico (transferência transparente ao tesouro).
  const gross = Math.max(0, revenueDay) * days * revenueMult(co, now) * energyFactor;
  const govMult = co.governance.model === 'centralizado' ? 1.15
    : co.governance.model === 'confederado' ? 0.85
      : co.governance.model === 'autonomista' ? 0.75 : 1;
  const tax = gross * (co.governance.taxRate / 100) * govMult;
  const net = gross - tax;
  if (gross > 0) {
    state.coins += gross;
    co.finance.revenue += gross;
    co.finance.taxes += tax;
    co.counters.tradeVolume += gross * 0.2;
  }
  // Automação cósmica diária (limites do jogador; nunca gemas/estratégia).
  if (co.automation.enabled && days >= 0.99) {
    runCosmosAutomation(state, co, now, lines);
  }
  // Classificação: registrar subida de classe (legado/histórico).
  const cls = civilizationClassification(state, now);
  if (cls.index > co.classIndex) {
    co.classIndex = cls.index;
    co.classHistory.push({ index: cls.index, at: now, score: cls.score });
    co.counters.prestige += 50;
    lines.push(`♾️ Nova classificação: ${cls.current.name} (${cls.score} pts). ${cls.current.unlocks}`);
    worldRecordHistory(state, 'civilizacao', `Classificação: ${cls.current.name}`,
      cls.current.unlocks, now);
  } else if (cls.index < co.classIndex) {
    co.classIndex = cls.index; // capacidades reais mandam, sem fingir
  }
  maybeCosmosEvent(state, co, now, lines);
  return lines;
}
function runCosmosAutomation(state, co, now, lines) {
  const a = co.automation;
  const dayKey = new Date(now).toISOString().slice(0, 10);
  if (a.dayKey !== dayKey) { a.dayKey = dayKey; a.spentToday = 0; }
  const canSpend = (amount) => a.spentToday + amount <= a.maxDailySpend
    && state.coins - amount >= a.reserveCoins;
  if (a.domains.megaprojetos) {
    const awaiting = [...co.megaprojects]
      .filter((p) => p.status === 'awaiting')
      .sort((x, y) => y.priority - x.priority);
    for (const project of awaiting) {
      const def = megastructure(project.kind);
      const cost = Math.round(def.coins / def.stages);
      if (!canSpend(cost)) break;
      const result = fundMegaprojectStage(state, project.id, now);
      if (result.ok) {
        a.spentToday += cost;
        automationLog(co, `Automação financiou etapa de ${def.name} (🪙 ${cost}).`, now);
      }
    }
  }
  if (a.domains.producao) {
    for (const recipe of COSMOS_RECIPES) {
      const abundant = Object.entries(recipe.inputs)
        .every(([k, v]) => stockOf(state, k) >= v * 4);
      if (abundant) {
        const result = convertCosmosResource(state, recipe.id, 1, now);
        if (result.ok) automationLog(co, `Automação converteu: ${recipe.name}.`, now);
        break;
      }
    }
  }
  if (a.domains.manutencao && Object.values(co.built).some((v) => v > 0)
      && canSpend(2000)) {
    state.coins -= 2000;
    a.spentToday += 2000;
    co.finance.costs += 2000;
    automationLog(co, 'Manutenção preventiva cósmica (🪙 2.000).', now);
  }
  if (a.domains.gargalos) {
    const bottlenecks = [];
    if (co.energy.shortageFactor < 0.95) bottlenecks.push('⚡ Energia abaixo da demanda');
    for (const route of co.interstellarRoutes) {
      if (route.bottleneck) bottlenecks.push(`🧭 Rota interestelar com gargalo (${route.colonyId})`);
    }
    const society = cosmosSociety(state, now);
    if (society.adminOverload) {
      bottlenecks.push(`🏛️ Complexidade administrativa ${society.adminLoad}/${society.adminCapacity}: recrute gestores ou amplie estruturas`);
    }
    for (const p of co.megaprojects) {
      if (p.status === 'awaiting') {
        bottlenecks.push(`🏗️ ${megastructure(p.kind).name} aguardando financiamento da etapa ${p.stage}`);
      }
    }
    co.automation.bottlenecks = bottlenecks.slice(0, 10);
  }
  if (a.domains.colonias) {
    for (const colony of co.distantColonies) {
      if (colony.satisfaction < 45 && canSpend(5000)) {
        state.coins -= 5000;
        a.spentToday += 5000;
        colony.satisfaction = clampC(colony.satisfaction + 3, 0, 100);
        automationLog(co, `Apoio automatizado a ${colony.name} (🪙 5.000).`, now);
      }
    }
  }
}
function stepCosmosHours(state, hours, now) {
  const co = ensureCosmos(state, now);
  const sp = ensureSpace(state, now);
  if (!sp.founded) return [];
  const lines = [];
  let remaining = clampC(numC(hours), 0, 24 * 365 * 30);
  while (remaining > 0) {
    const chunk = Math.min(24, remaining);
    stepCosmosChunk(state, chunk, now, lines);
    remaining -= chunk;
  }
  return [...new Set(lines)].slice(0, 12);
}
export function cosmosEmpireTick(state, dtMin, now) {
  if (dtMin <= 0 || !state.space) return [];
  const co = ensureCosmos(state, now);
  const sp = ensureSpace(state, now);
  if (!sp.founded) return [];
  const elapsedHours = Math.floor((now - (co.lastCosmosAt || now)) / 3600000);
  if (elapsedHours <= 0) return [];
  const hours = Math.min(24, elapsedHours);
  co.lastCosmosAt = elapsedHours > 24 ? now : (co.lastCosmosAt || now) + hours * 3600000;
  return stepCosmosHours(state, hours, now);
}
export function cosmosOffline(state, offlineResult, now) {
  const co = ensureCosmos(state, now);
  const sp = ensureSpace(state, now);
  if (!sp.founded || !offlineResult || offlineResult.elapsedMs <= 60000) return [];
  const minutes = (offlineResult.effectiveMs / 60000) * 0.5;
  const lines = stepCosmosHours(state, minutes / 60, now);
  co.lastCosmosAt = now;
  return lines.map((l) => `🌌 ${l}`);
}
export function cosmosStepHours(state, hours, now) {
  const co = ensureCosmos(state, now);
  const lines = stepCosmosHours(state, hours, now);
  co.lastCosmosAt = now;
  return lines;
}
export function cosmosMetric(state, metric) {
  const co = state.cosmos && state.cosmos._v14 === 1
    ? state.cosmos : ensureCosmos(state, state.lastTick || 0);
  switch (metric) {
    case 'cosmosMega': return co.counters.megaBuilt;
    case 'cosmosOrbitalCity': return co.counters.orbitalCities;
    case 'cosmosEnergy': return co.counters.energyBuilt;
    case 'cosmosTerraform': return co.counters.terraformed;
    case 'cosmosInterstellarColony': return co.distantColonies.length;
    case 'cosmosAlliance': return co.counters.alliances;
    case 'cosmosEconomy': return Math.floor(co.counters.tradeVolume);
    case 'cosmosClass': return civilizationClassification(state, state.lastTick || 0).index;
    case 'cosmosPrestige': return Math.floor(co.counters.prestige);
    default: return 0;
  }
}

// ---------- Painel cósmico (visão p/ UI) ----------
export function cosmosPanel(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const gate = cosmosUnlocked(state, now);
  const cls = civilizationClassification(state, now);
  const bal = energyBalance(state, co);
  const society = cosmosSociety(state, now);
  const tips = [];
  if (gate.ok && cls.next) {
    tips.push(`🧠 Assistente: faltam ${Math.max(0, Math.ceil(cls.next.min - cls.score))} pts p/ ${cls.next.name}. Capacidade mais fraca: ${CAPACITY_LABELS[Object.entries(cls.capacities).sort((a, b) => a[1] - b[1])[0][0]]}.`);
  }
  if (co.energy.shortageFactor < 0.95) {
    tips.push('🧠 Assistente: energia abaixo da demanda — coletores/reatores ou armazenamento resolvem sem colapso.');
  }
  if (society.adminOverload) {
    tips.push('🧠 Assistente: complexidade administrativa acima da capacidade — gestores e computação avançada ajudam.');
  }
  if (co.megaprojects.some((p) => p.status === 'awaiting')) {
    tips.push('🧠 Assistente: megaprojeto aguardando financiamento de etapa (automação pode financiar com limites).');
  }
  return {
    gate, founded: sp.founded, era: WORLD_ERAS[eraIdx(state)],
    classification: cls, classes: CIV_CLASSES, capacityLabels: CAPACITY_LABELS,
    resources: COSMOS_RESOURCES.map((r) => ({ ...r, stock: Math.floor(co.resources[r.id] || 0) })),
    recipes: COSMOS_RECIPES,
    megastructures: MEGASTRUCTURES.map((def) => ({
      ...def, built: co.built[def.id] || 0,
      gate: !gate.ok ? gate : eraIdx(state) < def.era
        ? { ok: false, error: `Requer ${WORLD_ERAS[def.era].name}.` }
        : classGate(state, def.classMin, now),
      stageCost: stageCost(def),
      active: co.megaprojects.filter((p) => p.kind === def.id),
    })),
    megaprojects: co.megaprojects.map((p) => ({ ...p, def: megastructure(p.kind),
      progressPct: Math.round(clampC(p.progressHours / megastructure(p.kind).stageHours, 0, 1) * 100),
      stageCost: stageCost(megastructure(p.kind)) }))
      .sort((a, b) => b.priority - a.priority),
    energy: { ...co.energy, ...bal,
      sources: ENERGY_SOURCES.map((def) => ({ ...def,
        count: co.energySources[def.id] || 0,
        gate: !gate.ok ? gate : eraIdx(state) < def.era
          ? { ok: false, error: `Requer ${WORLD_ERAS[def.era].name}.` }
          : classGate(state, def.classMin, now) })) },
    terraform: co.terraform.map((t) => ({ ...t, def: terraformType(t.type),
      targetName: (spaceDestination(t.targetId) || starSystem(t.targetId) || {}).name || t.targetId })),
    terraformTypes: TERRAFORM_TYPES,
    habitability: { ...co.habitability },
    systems: STAR_SYSTEMS.map((sys) => ({ ...sys,
      state: co.systems[sys.id] || { explored: false, knowledge: 0, exploringDaysLeft: 0 },
      colony: co.distantColonies.find((c) => c.systemId === sys.id) || null,
      gate: sys.id === 'origem' ? { ok: true } : classGate(state, sys.classMin, now) })),
    distantColonies: co.distantColonies.map((c) => ({ ...c, system: starSystem(c.systemId) })),
    interstellarRoutes: co.interstellarRoutes.map((r) => ({ ...r,
      colony: co.distantColonies.find((c) => c.id === r.colonyId) || null })),
    discoveries: { done: [...co.discoveries.done],
      active: co.discoveries.active ? { ...co.discoveries.active,
        def: cosmosDiscovery(co.discoveries.active.id) } : null,
      catalog: COSMOS_DISCOVERIES, sciencePoints: Math.floor(state.world.science.points || 0) },
    automation: { ...co.automation, domains: { ...co.automation.domains },
      history: [...co.automation.history].reverse() },
    governance: { ...co.governance, regionalBudget: { ...co.governance.regionalBudget },
      legislation: { ...co.governance.legislation } },
    society, agreements: co.agreements.map((a) => ({ ...a })),
    partners: COSMOS_PARTNERS,
    event: co.events.pending
      ? { ...COSMOS_EVENTS.find((e) => e.id === co.events.pending.id), at: co.events.pending.at }
      : null,
    counters: { ...co.counters }, finance: { ...co.finance },
    classHistory: [...co.classHistory].reverse(), tips,
    colonies: sp.colonies.map((c) => ({ id: c.id, destId: c.destId, name: c.name, pop: c.pop })),
    destinations: SPACE_DESTINATIONS.filter((d) => d.colony)
      .map((d) => ({ id: d.id, name: d.name, emoji: d.emoji })),
  };
}
