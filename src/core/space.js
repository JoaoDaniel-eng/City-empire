// City Empire — Fase 13: exploração espacial, colônias e civilização
// interplanetária (cliente offline determinístico).
// Evolui o existente sem duplicar: eras/ciência/estoques/história da Fase 9
// (world.js), Centro Espacial/Plataforma de Satélites e missões clássicas
// (sim.js/buildings.js), etapas espaciais e megaprojetos viram conhecimento
// e ativos iniciais. Simulação AGREGADA por passo horário estrangulado —
// nunca habitante/veículo individual. Risco é só administrativo (atraso ou
// custo extra limitado): nenhuma missão/colônia é destruída, ninguém morre,
// nenhum progresso é apagado. Estoques se movem, nunca se duplicam:
// mineração extrai de reserva finita, processamento converte com perda,
// impostos transferem, taxas são sumidouro transparente no ledger.
import { BUILDINGS } from '../data/buildings.js';
import { addLedger, syncActiveCity } from './sim.js';
import { ensureWorld, worldRecordHistory, WORLD_ERAS, RESEARCH_PROJECTS } from './world.js';

const clampS = (v, lo, hi) => Math.max(lo, Math.min(hi, Number.isFinite(v) ? v : lo));
const numS = (v, fallback = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const roundS = (v) => Math.round(v * 100) / 100;
function hashS(s) {
  let h = 2166136261; const t = String(s || '');
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
}
const DAY_MS = 24 * 3600 * 1000;
export const SPACE_LIMITS = { colonies: 8, routes: 24, missions: 6, satellitesPerType: 40,
  facilityLevel: 5, contracts: 6, reports: 30, eventHistory: 30 };

// ---------- Destinos (orientados a dados; gating por era + tecnologia) ----------
// distance = unidades abstratas de rota (tempo/custo); reserve = reserva
// mineral total extraível (esgota gradualmente); yields = perfil de recursos.
export const SPACE_DESTINATIONS = [
  { id: 'orbita', name: 'Órbita terrestre', emoji: '🛰️', era: 6, tech: null, distance: 1,
    env: 'Órbita baixa e geoestacionária; microgravidade.', difficulty: 1, colony: false,
    potential: 'Satélites, estações e plataformas de pesquisa.',
    infra: 'Centro Espacial ou Plataforma de Satélites.', reserve: 0,
    yields: { minerais: 0, agua: 0, energiaSolar: 1.2, pesquisa: 1.4 }, x: 50, y: 46, color: '#4dabf7' },
  { id: 'lua', name: 'Lua', emoji: '🌙', era: 6, tech: 'habitats', distance: 2,
    env: 'Baixa gravidade, gelo polar, regolito rico em hélio-3 (ficção do jogo).', difficulty: 2,
    colony: true, potential: 'Primeira colônia, mineração e porto de apoio.',
    infra: 'Base lunar (etapa) ou missão tripulada concluída.', reserve: 4000,
    yields: { minerais: 1, agua: 0.7, energiaSolar: 1, pesquisa: 1.1 }, x: 63, y: 34, color: '#ced4da' },
  { id: 'marte', name: 'Marte', emoji: '🔴', era: 7, tech: 'habitats', distance: 5,
    env: 'Atmosfera fina, poeira, gelo subsuperficial.', difficulty: 3, colony: true,
    potential: 'Colônias maiores, agricultura controlada e indústria.',
    infra: 'Propulsão interplanetária + habitats.', reserve: 9000,
    yields: { minerais: 1.2, agua: 0.8, energiaSolar: 0.7, pesquisa: 1.2 }, x: 76, y: 52, color: '#e8590c' },
  { id: 'asteroides', name: 'Cinturão de asteroides', emoji: '☄️', era: 7, tech: 'robotica_espacial',
    distance: 6, env: 'Corpos rochosos/metálicos, sem atmosfera.', difficulty: 3, colony: true,
    potential: 'Mineração de metais raros; posto de processamento.',
    infra: 'Robótica espacial + rotas de carga.', reserve: 16000,
    yields: { minerais: 2.2, agua: 0.4, energiaSolar: 0.8, pesquisa: 0.8 }, x: 84, y: 30, color: '#fab005' },
  { id: 'ceres', name: 'Ceres', emoji: '⚪', era: 7, tech: 'reciclagem', distance: 7,
    env: 'Planeta anão com gelo abundante no cinturão.', difficulty: 3, colony: true,
    potential: 'Água e propelente para rotas profundas.',
    infra: 'Reciclagem de ciclo fechado.', reserve: 7000,
    yields: { minerais: 0.9, agua: 1.6, energiaSolar: 0.6, pesquisa: 0.9 }, x: 88, y: 44, color: '#adb5bd' },
  { id: 'europa', name: 'Europa', emoji: '🧊', era: 8, tech: 'comunicacao_avancada', distance: 10,
    env: 'Crosta de gelo sobre oceano global (destino do jogo).', difficulty: 4, colony: true,
    potential: 'Ciência de fronteira e água em abundância.',
    infra: 'Comunicação avançada + rede interplanetária.', reserve: 6000,
    yields: { minerais: 0.7, agua: 2, energiaSolar: 0.35, pesquisa: 1.8 }, x: 24, y: 22, color: '#99e9f2' },
  { id: 'tita', name: 'Titã', emoji: '🟠', era: 8, tech: 'construcao_extraterrestre', distance: 11,
    env: 'Atmosfera densa de nitrogênio, lagos de hidrocarbonetos (destino do jogo).',
    difficulty: 4, colony: true, potential: 'Indústria química e colônia autossuficiente.',
    infra: 'Construção extraterrestre.', reserve: 11000,
    yields: { minerais: 1.4, agua: 1, energiaSolar: 0.3, pesquisa: 1.1 }, x: 14, y: 40, color: '#f08c00' },
  { id: 'auriga', name: 'Sistema Auriga', emoji: '✨', era: 8, tech: 'ia_missoes', distance: 18,
    env: 'Sistema estelar adicional tardio (ficção do jogo), planeta temperado.',
    difficulty: 5, colony: true, potential: 'Civilização multiplanetária plena.',
    infra: 'IA de missões + rede interplanetária + comércio interplanetário.',
    reserve: 20000, yields: { minerais: 1.6, agua: 1.4, energiaSolar: 1.1, pesquisa: 1.6 },
    x: 50, y: 10, color: '#b197fc' },
];
export const spaceDestination = (id) => SPACE_DESTINATIONS.find((d) => d.id === id) || null;

// ---------- Agência: instalações como estruturas com níveis ----------
export const SPACE_FACILITIES = [
  { id: 'pesquisa', name: '🔭 Centro de pesquisa espacial', desc: 'Gera pontos de ciência e acelera tecnologias espaciais.', baseCost: 30000, staff: 40, upkeepDay: 220 },
  { id: 'lancamento', name: '🚀 Centro de lançamento', desc: 'Reduz custo e duração de missões e lançamentos.', baseCost: 45000, staff: 60, upkeepDay: 340 },
  { id: 'monitoramento', name: '📡 Centro de monitoramento', desc: 'Reduz risco administrativo (atrasos/custos extras).', baseCost: 25000, staff: 30, upkeepDay: 180 },
  { id: 'comunicacao', name: '📶 Centro de comunicação', desc: 'Capacidade de comunicação p/ colônias e rotas distantes.', baseCost: 28000, staff: 35, upkeepDay: 200 },
  { id: 'controle', name: '🕹️ Controle de missões', desc: 'Mais missões simultâneas e rotas automatizadas.', baseCost: 35000, staff: 45, upkeepDay: 260 },
  { id: 'laboratorio', name: '🧪 Laboratórios orbitais', desc: 'Pesquisa aplicada: relatórios científicos e prestígio.', baseCost: 40000, staff: 50, upkeepDay: 300 },
];
export const SPACE_PRIORITIES = {
  equilibrada: { name: '⚖️ Equilibrada', desc: 'Sem bônus nem penalidade.' },
  ciencia: { name: '🔬 Ciência', desc: 'Pesquisa espacial +25%, receita orbital −10%.' },
  exploracao: { name: '🧭 Exploração', desc: 'Missões −15% de duração, manutenção +10%.' },
  colonizacao: { name: '🏙️ Colonização', desc: 'Colônias crescem +20%, orçamento de missões +10% de custo.' },
  comercio: { name: '💰 Comércio', desc: 'Receita orbital/contratos +20%, pesquisa −10%.' },
};

// ---------- Ativos orbitais ----------
export const SPACE_SATELLITES = [
  { id: 'comunicacao', name: '📶 Satélite de comunicação', era: 6, cost: 12000, upkeepDay: 60,
    revenueDay: 150, benefit: 'Receita de serviços + comércio (limitado).' },
  { id: 'meteorologico', name: '🌦️ Satélite meteorológico', era: 6, cost: 10000, upkeepDay: 50,
    revenueDay: 60, benefit: 'Clima/logística: satisfação e alimentos (limitado).' },
  { id: 'cientifico', name: '🔬 Satélite científico', era: 6, cost: 15000, upkeepDay: 80,
    revenueDay: 0, benefit: 'Pontos de ciência por dia.' },
  { id: 'navegacao', name: '🧭 Satélite de navegação', era: 6, cost: 13000, upkeepDay: 65,
    revenueDay: 110, benefit: 'Logística e rotas mais baratas (limitado).' },
  { id: 'observacao', name: '👁️ Plataforma de observação', era: 6, cost: 16000, upkeepDay: 85,
    revenueDay: 70, benefit: 'Ambiente/administração: monitoramento do planeta.' },
  { id: 'estacao', name: '🌌 Estação orbital', era: 6, cost: 90000, upkeepDay: 500,
    revenueDay: 300, benefit: 'Porto orbital: capacidade de rotas e pesquisa.' },
  { id: 'plataforma_pesquisa', name: '🧪 Plataforma de pesquisa orbital', era: 7, cost: 60000,
    upkeepDay: 320, revenueDay: 120, benefit: 'Pesquisa aplicada e relatórios científicos.' },
  { id: 'rede_interplanetaria', name: '🕸️ Rede interplanetária', era: 7, cost: 120000,
    upkeepDay: 650, revenueDay: 250, benefit: 'Comunicação com colônias distantes; destrava rotas profundas.' },
];
export const spaceSatellite = (id) => SPACE_SATELLITES.find((s) => s.id === id) || null;

// ---------- Árvore tecnológica espacial (mesmo pool de pontos da ciência) ----------
export const SPACE_TECHS = [
  { id: 'propulsao', name: '🚀 Propulsão eficiente', era: 6, points: 220, coins: 25000, hours: 36,
    requires: null, effect: 'Missões e rotas −20% de custo/tempo.' },
  { id: 'energia_eficiente', name: '⚡ Energia espacial eficiente', era: 6, points: 200, coins: 22000,
    hours: 32, requires: null, effect: 'Manutenção orbital/colonial −15%.' },
  { id: 'habitats', name: '🏠 Habitats pressurizados', era: 6, points: 300, coins: 40000, hours: 48,
    requires: 'propulsao', effect: 'Destrava fundação de colônias (Lua/Marte).' },
  { id: 'reciclagem', name: '♻️ Reciclagem de ciclo fechado', era: 7, points: 340, coins: 45000,
    hours: 52, requires: 'habitats', effect: 'Consumo de água/alimentos das colônias −30%.' },
  { id: 'agricultura_controlada', name: '🌱 Agricultura controlada', era: 7, points: 360, coins: 50000,
    hours: 56, requires: 'reciclagem', effect: 'Produção de alimentos colonial +60%.' },
  { id: 'automacao_espacial', name: '🤖 Automação espacial', era: 7, points: 380, coins: 55000,
    hours: 56, requires: 'energia_eficiente', effect: 'Rotas automatizadas sem custo extra; mineração +25%.' },
  { id: 'robotica_espacial', name: '🦾 Robótica de mineração', era: 7, points: 420, coins: 65000,
    hours: 64, requires: 'automacao_espacial', effect: 'Destrava mineração de asteroides; extração +40%.' },
  { id: 'comunicacao_avancada', name: '📡 Comunicação avançada', era: 8, points: 480, coins: 80000,
    hours: 72, requires: 'automacao_espacial', effect: 'Destrava Europa; rotas distantes −25% de custo.' },
  { id: 'construcao_extraterrestre', name: '🏗️ Construção extraterrestre', era: 8, points: 520,
    coins: 90000, hours: 80, requires: 'robotica_espacial', effect: 'Destrava Titã; expansão colonial −30% de custo.' },
  { id: 'ia_missoes', name: '🧠 IA de missões profundas', era: 8, points: 600, coins: 120000,
    hours: 96, requires: 'comunicacao_avancada', effect: 'Destrava o Sistema Auriga; risco administrativo mínimo.' },
];
export const spaceTech = (id) => SPACE_TECHS.find((t) => t.id === id) || null;

// ---------- Missões por destino ----------
export const SPACE_MISSION_KINDS = {
  sonda: { name: '🛰️ Sonda de reconhecimento', costMult: 1, hoursMult: 1, knowledge: 25,
    reward: 'Conhecimento do destino + relatório científico.' },
  tripulada: { name: '👩‍🚀 Missão tripulada', costMult: 2.4, hoursMult: 1.4, knowledge: 45,
    reward: 'Prestígio + conhecimento; pré-requisito de colônia.' },
  suprimentos: { name: '📦 Missão de suprimentos', costMult: 1.2, hoursMult: 0.9, knowledge: 5,
    reward: 'Entrega alimentos/produtos à colônia do destino (estoque real).' },
  mineracao: { name: '⛏️ Expedição de mineração', costMult: 1.8, hoursMult: 1.6, knowledge: 15,
    reward: 'Traz minerais da reserva do destino (estoque real).' },
  ciencia: { name: '🔬 Missão científica', costMult: 1.5, hoursMult: 1.3, knowledge: 60,
    reward: 'Pontos de ciência + relatório científico.' },
};

// ---------- Colônias: especialização, governança, sociedade ----------
export const COLONY_SPECS = {
  equilibrada: { name: '⚖️ Equilibrada', desc: 'Produção geral sem bônus.' },
  mineracao: { name: '⛏️ Mineração', desc: 'Extração +50%, satisfação −4.' },
  pesquisa: { name: '🔬 Pesquisa', desc: 'Ciência +60%, alimentos −20%.' },
  industria: { name: '🏭 Indústria', desc: 'Processamento +50%, energia −20%.' },
  alimentos: { name: '🌱 Alimentos', desc: 'Alimentos +70%, mineração −30%.' },
};
export const COLONY_STAGES = [
  { id: 'base', name: '🏕️ Base', minPop: 0 },
  { id: 'posto', name: '🛖 Posto avançado', minPop: 120 },
  { id: 'vila', name: '🏘️ Vila extraterrestre', minPop: 450 },
  { id: 'cidade', name: '🏙️ Cidade extraterrestre', minPop: 1200 },
];
export const SPACE_GOVERNANCE = {
  centralizacao: { centralizada: '🏛️ Centralizada', equilibrada: '⚖️ Equilibrada', autonomista: '🕊️ Autonomista' },
  miningRegulation: { livre: '⛏️ Mineração livre', regulada: '📜 Mineração regulada', preservacao: '🌿 Preservação' },
};
export const SPACE_ROUTE_KINDS = {
  carga: { name: '📦 Carga', desc: 'Move minerais/processados entre colônias e Terra.' },
  suprimentos: { name: '🌾 Suprimentos', desc: 'Move alimentos/produtos da Terra p/ colônias.' },
  passageiros: { name: '👥 Passageiros', desc: 'Migração agregada entre Terra e colônias.' },
  comunicacao: { name: '📶 Comunicação', desc: 'Dados: satisfação/administração das colônias.' },
};
export const SPACE_COMPANIES = [
  { id: 'orbital_express', name: 'Orbital Express (empresa abstrata)', kind: 'transporte' },
  { id: 'mineralis', name: 'Mineralis Espacial (empresa abstrata)', kind: 'exploracao' },
  { id: 'habitat_co', name: 'Habitat & Co. (empresa abstrata)', kind: 'habitats' },
];

// ---------- Eventos espaciais contextuais (espaçados, com alternativas) ----------
export const SPACE_EVENTS = [
  { id: 'falha_equipamento', name: '🔧 Falha de equipamento', context: 'orbital',
    desc: 'Um módulo orbital precisa de reparo programado.',
    options: [
      { id: 'reparar', label: 'Reparar agora', coins: -8000, satisfaction: 2, note: 'Reparo imediato; operação normal.' },
      { id: 'adiar', label: 'Adiar com monitoramento', coins: -1500, revenueDays: 0.7, note: 'Receita orbital −30% por 7 dias.' } ] },
  { id: 'escassez_colonial', name: '🌾 Escassez numa colônia', context: 'colony',
    desc: 'Estoques de alimentos apertados numa colônia.',
    options: [
      { id: 'enviar', label: 'Enviar suprimentos emergenciais', coins: -10000, food: 120, satisfaction: 4, note: 'Alimentos reais chegam à colônia.' },
      { id: 'racionar', label: 'Racionamento temporário', coins: 0, satisfaction: -5, note: 'Satisfação cai; ninguém é apagado.' } ] },
  { id: 'falha_comunicacao', name: '📡 Falha de comunicação', context: 'colony',
    desc: 'Janela de comunicação instável com uma colônia distante.',
    options: [
      { id: 'rele', label: 'Ativar relé reserva', coins: -6000, satisfaction: 2, note: 'Comunicação restaurada.' },
      { id: 'aguardar', label: 'Aguardar janela orbital', coins: 0, satisfaction: -3, note: 'Atraso administrativo apenas.' } ] },
  { id: 'gargalo_logistico', name: '🚚 Gargalo logístico', context: 'route',
    desc: 'Rotas congestionadas atrasam cargas.',
    options: [
      { id: 'expandir', label: 'Contratar capacidade extra', coins: -9000, note: 'Capacidade das rotas +20% por 14 dias.' },
      { id: 'priorizar', label: 'Priorizar suprimentos', coins: 0, satisfaction: -2, note: 'Carga comercial espera.' } ] },
  { id: 'descoberta_cientifica', name: '🔭 Descoberta científica', context: 'science',
    desc: 'Dados de uma missão revelam um fenômeno útil.',
    options: [
      { id: 'publicar', label: 'Publicar e compartilhar', coins: 0, prestige: 8, science: 40, note: 'Prestígio e ciência.' },
      { id: 'patentear', label: 'Licenciar a descoberta', coins: 15000, prestige: 3, note: 'Receita de licenciamento registrada.' } ] },
  { id: 'oportunidade_comercial', name: '💼 Oportunidade comercial', context: 'trade',
    desc: 'Empresas abstratas querem contratos orbitais.',
    options: [
      { id: 'aceitar', label: 'Aceitar contrato', coins: 12000, note: 'Receita de contrato registrada.' },
      { id: 'recusar', label: 'Recusar e focar ciência', coins: 0, science: 30, note: 'Equipe focada em pesquisa.' } ] },
  { id: 'tempestade_solar', name: '☀️ Tempestade solar', context: 'orbital',
    desc: 'Atividade solar afeta eletrônicos orbitais (abstrato).',
    options: [
      { id: 'proteger', label: 'Modo de proteção', coins: -4000, note: 'Operação reduzida, sem perdas.' },
      { id: 'operar', label: 'Operar com redundância', coins: -9000, revenueDays: 1, note: 'Custo extra; operação mantida.' } ] },
  { id: 'evacuacao_temporaria', name: '🛟 Evacuação temporária (abstrata)', context: 'colony',
    desc: 'Manutenção crítica pede retorno temporário de parte dos colonos.',
    options: [
      { id: 'organizar', label: 'Organizar retorno e volta', coins: -12000, satisfaction: 3, note: 'Todos retornam depois; colônia preservada.' },
      { id: 'minima', label: 'Equipe mínima no local', coins: -3000, satisfaction: -4, note: 'Produção reduzida por 7 dias.' } ] },
  { id: 'crise_colonial', name: '🏙️ Crise administrativa colonial', context: 'colony',
    desc: 'Tensão sobre impostos e autonomia numa colônia.',
    options: [
      { id: 'negociar', label: 'Negociar autonomia', coins: -5000, satisfaction: 5, autonomy: 15, note: 'Autonomia local sobe.' },
      { id: 'centralizar', label: 'Reforçar administração central', coins: -8000, satisfaction: -4, autonomy: -10, note: 'Controle sobe, satisfação cai.' } ] },
];

// ---------- Estado persistido (aditivo no save v3: state.space) ----------
function defaultSpace(now) {
  return {
    v: 1, founded: false, foundedAt: 0,
    agency: { name: 'Agência Espacial Imperial', budgetPerDay: 800, privateShare: 20,
      priority: 'equilibrada', facilities: {} },
    tech: { done: [], active: null },
    satellites: {},
    missions: [], explored: {}, colonies: [], routes: [], contracts: [],
    mining: {}, governance: { centralization: 'equilibrada', miningRegulation: 'regulada',
      taxRate: 10, distribution: 'necessidade' },
    delegation: { enabled: false, autoSupply: true, autoSell: false, maxDailySpend: 5000 },
    events: { pending: null, lastAt: 0, history: [], effects: [] },
    counters: { missionsDone: 0, satellitesLaunched: 0, coloniesFounded: 0, routesCreated: 0,
      minedTotal: 0, tradeVolume: 0, prestige: 0, scienceReports: 0 },
    reports: [], finance: { revenue: 0, costs: 0, taxes: 0, lastDay: null },
    lastSpaceAt: now || 0, migratedLegacy: false,
  };
}
function cleanColony(raw, now) {
  if (!raw || typeof raw !== 'object' || !spaceDestination(raw.destId)) return null;
  const dest = spaceDestination(raw.destId);
  if (!dest.colony) return null;
  const stocks = raw.stocks && typeof raw.stocks === 'object' ? raw.stocks : {};
  return {
    id: String(raw.id || `col-${raw.destId}`).slice(0, 40),
    destId: raw.destId,
    name: String(raw.name || `Colônia ${dest.name}`).trim().slice(0, 32) || `Colônia ${dest.name}`,
    foundedAt: numS(raw.foundedAt, now),
    pop: clampS(numS(raw.pop, 40), 0, 200000),
    housing: clampS(numS(raw.housing, 80), 0, 400000),
    energyCap: clampS(numS(raw.energyCap, 60), 0, 100000),
    waterCap: clampS(numS(raw.waterCap, 50), 0, 100000),
    foodCap: clampS(numS(raw.foodCap, 40), 0, 100000),
    medCap: clampS(numS(raw.medCap, 30), 0, 100000),
    researchCap: clampS(numS(raw.researchCap, 20), 0, 100000),
    adminLevel: clampS(Math.floor(numS(raw.adminLevel, 1)), 1, 10),
    miningLevel: clampS(Math.floor(numS(raw.miningLevel, 1)), 0, 10),
    spec: COLONY_SPECS[raw.spec] ? raw.spec : 'equilibrada',
    autonomy: clampS(numS(raw.autonomy, 40), 0, 100),
    balance: clampS(numS(raw.balance, 5000), 0, 1e9),
    stocks: {
      alimentos: clampS(numS(stocks.alimentos, 100), 0, 1e6),
      agua: clampS(numS(stocks.agua, 80), 0, 1e6),
      minerais: clampS(numS(stocks.minerais), 0, 1e6),
      processados: clampS(numS(stocks.processados), 0, 1e6),
      goods: clampS(numS(stocks.goods, 40), 0, 1e6),
    },
    satisfaction: clampS(numS(raw.satisfaction, 62), 0, 100),
    health: clampS(numS(raw.health, 60), 0, 100),
    education: clampS(numS(raw.education, 45), 0, 100),
    culture: clampS(numS(raw.culture, 35), 0, 100),
    inequality: clampS(numS(raw.inequality, 45), 0, 100),
    crisis: raw.crisis && typeof raw.crisis === 'object'
      ? { kind: String(raw.crisis.kind || 'escassez').slice(0, 30), since: numS(raw.crisis.since, now) }
      : null,
    lastProfitDay: roundS(numS(raw.lastProfitDay)),
    totalTaxes: clampS(numS(raw.totalTaxes), 0, 1e12),
  };
}
export function ensureSpace(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.space && state.space._v13 === 1 && state.space.agency) return state.space;
  const fresh = !state.space || typeof state.space !== 'object';
  const base = defaultSpace(clock);
  const raw = fresh ? {} : state.space;
  const sp = { ...base, ...raw };
  sp.agency = { ...base.agency, ...(raw.agency || {}) };
  sp.agency.name = String(sp.agency.name || base.agency.name).trim().slice(0, 40) || base.agency.name;
  sp.agency.budgetPerDay = clampS(numS(sp.agency.budgetPerDay, 800), 0, 200000);
  sp.agency.privateShare = clampS(numS(sp.agency.privateShare, 20), 0, 60);
  sp.agency.priority = SPACE_PRIORITIES[sp.agency.priority] ? sp.agency.priority : 'equilibrada';
  const facilities = {};
  for (const f of SPACE_FACILITIES) {
    facilities[f.id] = clampS(Math.floor(numS(
      raw.agency && raw.agency.facilities ? raw.agency.facilities[f.id] : 0)),
    0, SPACE_LIMITS.facilityLevel);
  }
  sp.agency.facilities = facilities;
  sp.founded = !!raw.founded;
  sp.foundedAt = numS(raw.foundedAt);
  sp.tech = raw.tech && typeof raw.tech === 'object' ? raw.tech : { done: [], active: null };
  sp.tech.done = [...new Set((Array.isArray(sp.tech.done) ? sp.tech.done : [])
    .filter((id) => spaceTech(id)))];
  sp.tech.active = sp.tech.active && spaceTech(sp.tech.active.id)
    && !sp.tech.done.includes(sp.tech.active.id)
    ? { id: sp.tech.active.id,
        progressHours: clampS(numS(sp.tech.active.progressHours), 0, 10000),
        startedAt: numS(sp.tech.active.startedAt, clock) }
    : null;
  sp.satellites = {};
  for (const sat of SPACE_SATELLITES) {
    sp.satellites[sat.id] = clampS(Math.floor(numS(
      raw.satellites ? raw.satellites[sat.id] : 0)), 0, SPACE_LIMITS.satellitesPerType);
  }
  sp.missions = (Array.isArray(raw.missions) ? raw.missions : [])
    .filter((m) => m && spaceDestination(m.destId) && SPACE_MISSION_KINDS[m.kind])
    .slice(-40).map((m) => ({
      uid: String(m.uid || `${m.destId}-${m.startedAt || clock}`).slice(0, 60),
      kind: m.kind, destId: m.destId,
      startedAt: numS(m.startedAt, clock), endsAt: numS(m.endsAt, clock),
      status: ['active', 'done'].includes(m.status) ? m.status : 'active',
      delayed: !!m.delayed, cost: clampS(numS(m.cost), 0, 1e9),
      extraCost: clampS(numS(m.extraCost), 0, 1e9),
    }));
  sp.explored = {};
  for (const dest of SPACE_DESTINATIONS) {
    const e = raw.explored && raw.explored[dest.id];
    if (e && typeof e === 'object') {
      sp.explored[dest.id] = { missions: clampS(Math.floor(numS(e.missions)), 0, 100000),
        knowledge: clampS(numS(e.knowledge), 0, 100), firstAt: numS(e.firstAt) };
    }
  }
  sp.colonies = (Array.isArray(raw.colonies) ? raw.colonies : [])
    .map((c) => cleanColony(c, clock)).filter(Boolean).slice(0, SPACE_LIMITS.colonies);
  const colonyIds = new Set(sp.colonies.map((c) => c.id));
  sp.routes = (Array.isArray(raw.routes) ? raw.routes : [])
    .filter((r) => r && SPACE_ROUTE_KINDS[r.kind]
      && (r.from === 'terra' || colonyIds.has(r.from))
      && (r.to === 'terra' || colonyIds.has(r.to)) && r.from !== r.to)
    .slice(0, SPACE_LIMITS.routes).map((r) => ({
      id: String(r.id || `rota-${r.from}-${r.to}`).slice(0, 60),
      from: r.from, to: r.to, kind: r.kind,
      capacity: clampS(numS(r.capacity, 20), 1, 500),
      auto: r.auto !== false,
      totalMoved: clampS(numS(r.totalMoved), 0, 1e12),
      totalCost: clampS(numS(r.totalCost), 0, 1e12),
      lastProfitDay: roundS(numS(r.lastProfitDay)),
      bottleneck: !!r.bottleneck,
    }));
  sp.contracts = (Array.isArray(raw.contracts) ? raw.contracts : [])
    .filter((c) => c && SPACE_COMPANIES.some((x) => x.id === c.companyId))
    .slice(0, SPACE_LIMITS.contracts).map((c) => ({
      id: String(c.id || `contrato-${c.companyId}`).slice(0, 60),
      companyId: c.companyId, kind: String(c.kind || 'servicos').slice(0, 30),
      revenueDay: clampS(numS(c.revenueDay), 0, 20000),
      daysLeft: clampS(numS(c.daysLeft), 0, 365), startedAt: numS(c.startedAt, clock),
    }));
  sp.mining = {};
  for (const dest of SPACE_DESTINATIONS) {
    const m = raw.mining && raw.mining[dest.id];
    sp.mining[dest.id] = {
      reserve: clampS(numS(m && m.reserve, dest.reserve), 0, dest.reserve || 0),
      extracted: clampS(numS(m && m.extracted), 0, 1e9),
    };
  }
  sp.governance = { ...base.governance, ...(raw.governance || {}) };
  if (!SPACE_GOVERNANCE.centralizacao[sp.governance.centralization]) {
    sp.governance.centralization = 'equilibrada';
  }
  if (!SPACE_GOVERNANCE.miningRegulation[sp.governance.miningRegulation]) {
    sp.governance.miningRegulation = 'regulada';
  }
  sp.governance.taxRate = clampS(numS(sp.governance.taxRate, 10), 0, 35);
  if (!['necessidade', 'igualitaria', 'produtividade'].includes(sp.governance.distribution)) {
    sp.governance.distribution = 'necessidade';
  }
  sp.delegation = { ...base.delegation, ...(raw.delegation || {}) };
  sp.delegation.enabled = !!sp.delegation.enabled;
  sp.delegation.autoSupply = sp.delegation.autoSupply !== false;
  sp.delegation.autoSell = !!sp.delegation.autoSell;
  sp.delegation.maxDailySpend = clampS(numS(sp.delegation.maxDailySpend, 5000), 0, 100000);
  const ev = raw.events && typeof raw.events === 'object' ? raw.events : {};
  sp.events = {
    pending: ev.pending && SPACE_EVENTS.some((e) => e.id === ev.pending.id)
      ? { id: ev.pending.id, at: numS(ev.pending.at, clock),
          colonyId: colonyIds.has(ev.pending.colonyId) ? ev.pending.colonyId : null }
      : null,
    lastAt: numS(ev.lastAt),
    history: (Array.isArray(ev.history) ? ev.history : []).slice(-SPACE_LIMITS.eventHistory),
    effects: (Array.isArray(ev.effects) ? ev.effects : [])
      .filter((e) => e && numS(e.until) > clock).slice(-6),
  };
  sp.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    sp.counters[k] = clampS(numS(sp.counters[k]), 0, 1e12);
  }
  sp.reports = (Array.isArray(raw.reports) ? raw.reports : [])
    .filter((r) => r && typeof r.title === 'string').slice(-SPACE_LIMITS.reports);
  sp.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of ['revenue', 'costs', 'taxes']) {
    sp.finance[k] = clampS(numS(sp.finance[k]), 0, 1e12);
  }
  sp.lastSpaceAt = numS(raw.lastSpaceAt, clock);
  // Migração do legado espacial (Fase 5/9): etapas/megaprojetos/missões
  // clássicas viram conhecimento/ativos — nada é removido nem cobrado de novo.
  if (!raw.migratedLegacy) {
    const w = state.world && typeof state.world === 'object' ? state.world : null;
    const doneStages = w && w.space && Array.isArray(w.space.done) ? w.space.done : [];
    const megaDone = w && w.mega && w.mega.projects ? w.mega.projects : {};
    const classicDone = (state.spaceMissions || []).filter((m) => m && m.claimed).length;
    if (doneStages.length || classicDone || (state.spaceResources || 0) > 0
        || (megaDone.estacao_espacial_mega && megaDone.estacao_espacial_mega.done)) {
      sp.founded = true;
      sp.foundedAt = sp.foundedAt || clock;
    }
    if (doneStages.includes('rede_satelites')) {
      sp.satellites.comunicacao = Math.max(sp.satellites.comunicacao, 2);
      sp.satellites.observacao = Math.max(sp.satellites.observacao, 1);
      sp.explored.orbita = { missions: Math.max(1, (sp.explored.orbita || {}).missions || 0),
        knowledge: Math.max(40, (sp.explored.orbita || {}).knowledge || 0), firstAt: clock };
    }
    if (doneStages.includes('estacao_orbital')
        || (megaDone.estacao_espacial_mega && megaDone.estacao_espacial_mega.done)) {
      sp.satellites.estacao = Math.max(sp.satellites.estacao, 1);
    }
    if (doneStages.includes('base_lunar')) {
      sp.explored.lua = { missions: Math.max(1, (sp.explored.lua || {}).missions || 0),
        knowledge: Math.max(50, (sp.explored.lua || {}).knowledge || 0), firstAt: clock };
      if (!sp.tech.done.includes('habitats')) sp.tech.done.push('habitats');
    }
    if (doneStages.includes('bases_planetarias')) {
      sp.explored.marte = { missions: Math.max(1, (sp.explored.marte || {}).missions || 0),
        knowledge: Math.max(45, (sp.explored.marte || {}).knowledge || 0), firstAt: clock };
    }
    if (doneStages.includes('mineracao_espacial')
        && !sp.tech.done.includes('robotica_espacial')) {
      sp.tech.done.push('robotica_espacial');
    }
    if (doneStages.includes('colonias') || doneStages.includes('comercio_interplanetario')) {
      sp.counters.prestige = Math.max(sp.counters.prestige, 40);
    }
    sp.counters.missionsDone = Math.max(sp.counters.missionsDone, classicDone);
    sp.counters.satellitesLaunched = Math.max(sp.counters.satellitesLaunched,
      Object.values(sp.satellites).reduce((a, v) => a + v, 0));
    sp.migratedLegacy = true;
  } else sp.migratedLegacy = true;
  sp._v13 = 1;
  state.space = sp;
  return sp;
}

// ---------- Gating / pré-requisitos ----------
function eraIndex(state) {
  return state.world ? clampS(Math.floor(numS(state.world.eraIndex)), 0, WORLD_ERAS.length - 1) : 0;
}
function hasSpaceBuilding(state) {
  const inList = (list) => (list || []).some((b) =>
    ['centro_espacial', 'plataforma_satelites'].includes(b.type));
  return inList(state.buildings)
    || (state.empire && state.empire.cities || []).some((c) => inList(c.buildings));
}
export function spaceUnlocked(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  if (sp.founded) return { ok: true };
  const scienceDone = state.world.science.done || [];
  if (eraIndex(state) >= 6 || scienceDone.includes('espaco_1') || hasSpaceBuilding(state)) {
    return { ok: true, canFound: true };
  }
  return { ok: false,
    error: 'O programa espacial abre na Era da Exploração Espacial 🚀 '
      + '(ou com o projeto científico Programa orbital). Nada espacial avançado no início do jogo.' };
}
function requireAgency(state, now) {
  const sp = ensureSpace(state, now);
  if (!sp.founded) {
    return { error: 'Funde a agência espacial primeiro (aba 🚀 Espaço no Painel Global).' };
  }
  return { sp };
}
function techDone(state, techId) {
  return !techId || ensureSpace(state, state.lastTick || 0).tech.done.includes(techId);
}
export function destinationGate(state, destId, now, opts = {}) {
  const dest = spaceDestination(destId);
  if (!dest) return { ok: false, error: 'Destino desconhecido.' };
  ensureWorld(state, now);
  if (eraIndex(state) < dest.era) {
    return { ok: false, dest,
      error: `${dest.name} exige a ${WORLD_ERAS[dest.era].name} ${WORLD_ERAS[dest.era].emoji} `
        + `(você está na ${WORLD_ERAS[eraIndex(state)].name}).` };
  }
  // A tecnologia do destino é pré-requisito de COLÔNIA (habitats etc.);
  // sondas/missões de reconhecimento vêm antes. Só destinos profundos
  // (distância ≥ 10) exigem a tecnologia até para missão.
  if (dest.tech && (opts.forColony || dest.distance >= 10)
      && !techDone(state, dest.tech)) {
    return { ok: false, dest,
      error: `${dest.name} exige a tecnologia ${spaceTech(dest.tech).name}.` };
  }
  return { ok: true, dest };
}
function facilityLevel(sp, id) { return sp.agency.facilities[id] || 0; }
export function spaceStaff(sp) {
  return SPACE_FACILITIES.reduce((sum, f) => sum + f.staff * facilityLevel(sp, f.id), 0)
    + sp.colonies.reduce((sum, c) => sum + Math.round(c.pop * 0.02), 0);
}
function upkeepMult(state, sp) {
  let mult = techDone(state, 'energia_eficiente') ? 0.85 : 1;
  if (sp.agency.priority === 'exploracao') mult *= 1.1;
  return mult;
}
export function spaceUpkeepPerDay(state, sp) {
  const facilities = SPACE_FACILITIES.reduce(
    (sum, f) => sum + f.upkeepDay * facilityLevel(sp, f.id), 0);
  const satellites = SPACE_SATELLITES.reduce(
    (sum, s) => sum + s.upkeepDay * (sp.satellites[s.id] || 0), 0);
  const colonies = sp.colonies.reduce((sum, c) => sum + 120 + c.pop * 0.35 + c.adminLevel * 60, 0);
  const routes = sp.routes.reduce((sum, r) => sum + routeDistance(state, sp, r) * r.capacity * 0.6, 0);
  return Math.round((facilities + satellites + colonies + routes) * upkeepMult(state, sp));
}
function routeDistance(state, sp, route) {
  const destOf = (endpoint) => {
    if (endpoint === 'terra') return 0;
    const colony = sp.colonies.find((c) => c.id === endpoint);
    return colony ? spaceDestination(colony.destId).distance : 1;
  };
  return Math.max(1, Math.abs(destOf(route.from) - destOf(route.to)) || 1);
}
// Fatores limitados p/ world.derived (lidos sem import em world.js via
// state.space.derivedCache, atualizado aqui e no painel).
export function spaceFactors(state, now) {
  const sp = ensureSpace(state, now);
  const sat = sp.satellites;
  const comm = Math.min(0.04, (sat.comunicacao || 0) * 0.006 + (sat.rede_interplanetaria || 0) * 0.01);
  const nav = Math.min(0.03, (sat.navegacao || 0) * 0.005);
  const weather = Math.min(2, (sat.meteorologico || 0) * 0.4);
  const research = Math.min(0.08, (sat.cientifico || 0) * 0.008
    + (sat.plataforma_pesquisa || 0) * 0.015 + (sat.estacao || 0) * 0.01
    + sp.colonies.reduce((s, c) => s + (c.spec === 'pesquisa' ? 0.008 : 0.003), 0));
  const env = Math.min(3, (sat.observacao || 0) * 0.5);
  const factors = { trade: roundS(comm + nav), research: roundS(research),
    satisfaction: roundS(Math.min(3, weather)), env: roundS(env) };
  sp.derivedCache = factors;
  return factors;
}

// ---------- Agência / orçamento / instalações ----------
export function foundSpaceAgency(state, opts, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  if (sp.founded) return { ok: false, error: 'Agência espacial já fundada.' };
  const gate = spaceUnlocked(state, now);
  if (!gate.ok) return gate;
  if (!hasSpaceBuilding(state) && !(state.world.science.done || []).includes('espaco_1')) {
    return { ok: false,
      error: 'Requer Centro Espacial ou Plataforma de Satélites construído, ou o projeto Programa orbital.' };
  }
  const cost = 20000;
  if (state.coins < cost) return { ok: false, error: `Fundar a agência custa 🪙 ${cost}.` };
  state.coins -= cost;
  sp.founded = true;
  sp.foundedAt = now;
  if (opts && typeof opts.name === 'string' && opts.name.trim()) {
    sp.agency.name = opts.name.trim().slice(0, 40);
  }
  addLedger(state, 'space', `Agência espacial fundada: ${sp.agency.name}`, -cost, 0, now);
  worldRecordHistory(state, 'espaco', `🚀 ${sp.agency.name} fundada`,
    'Programa espacial administrável: orçamento, instalações, missões e colônias.', now);
  return { ok: true, agency: sp.agency, cost };
}
export function setSpaceAgency(state, patch, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const p = patch || {};
  if (typeof p.name === 'string' && p.name.trim()) sp.agency.name = p.name.trim().slice(0, 40);
  if (p.budgetPerDay !== undefined) {
    sp.agency.budgetPerDay = clampS(numS(p.budgetPerDay), 0, 200000);
  }
  if (p.privateShare !== undefined) {
    sp.agency.privateShare = clampS(numS(p.privateShare), 0, 60);
  }
  if (p.priority !== undefined) {
    if (!SPACE_PRIORITIES[p.priority]) return { ok: false, error: 'Prioridade inválida.' };
    sp.agency.priority = p.priority;
  }
  addLedger(state, 'space',
    `Agência: orçamento 🪙 ${Math.round(sp.agency.budgetPerDay)}/dia, `
    + `investimento privado ${Math.round(sp.agency.privateShare)}%, prioridade ${SPACE_PRIORITIES[sp.agency.priority].name}`,
    0, 0, now);
  return { ok: true, agency: { ...sp.agency, facilities: { ...sp.agency.facilities } },
    upkeepPerDay: spaceUpkeepPerDay(state, sp), staff: spaceStaff(sp),
    note: 'Orçamento maior acelera missões/pesquisa; investimento privado reduz o custo público, '
      + 'mas acima de 40% reduz satisfação e autonomia pública (trade-off).' };
}
export function upgradeSpaceFacility(state, facilityId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const facility = SPACE_FACILITIES.find((f) => f.id === facilityId);
  if (!facility) return { ok: false, error: 'Instalação desconhecida.' };
  const level = facilityLevel(sp, facilityId);
  if (level >= SPACE_LIMITS.facilityLevel) return { ok: false, error: 'Nível máximo atingido.' };
  if (eraIndex(state) < 6) {
    return { ok: false, error: 'Instalações da agência exigem a Era da Exploração Espacial 🚀.' };
  }
  const cost = Math.round(facility.baseCost * Math.pow(1.8, level));
  if (state.coins < cost) return { ok: false, error: `Ampliar custa 🪙 ${cost}.` };
  state.coins -= cost;
  sp.agency.facilities[facilityId] = level + 1;
  addLedger(state, 'space', `${facility.name} → nível ${level + 1}`, -cost, 0, now);
  worldRecordHistory(state, 'espaco', `${facility.name} nível ${level + 1}`,
    facility.desc, now);
  return { ok: true, facility, level: level + 1, cost };
}

// ---------- Tecnologias espaciais ----------
export function startSpaceTech(state, techId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const tech = spaceTech(techId);
  if (!tech) return { ok: false, error: 'Tecnologia espacial desconhecida.' };
  if (sp.tech.done.includes(techId)) return { ok: false, error: 'Tecnologia já concluída.' };
  if (sp.tech.active) {
    return { ok: false, error: `Já há tecnologia em andamento: ${spaceTech(sp.tech.active.id).name}.` };
  }
  if (eraIndex(state) < tech.era) {
    return { ok: false, error: `${tech.name} exige a ${WORLD_ERAS[tech.era].name}.` };
  }
  if (tech.requires && !sp.tech.done.includes(tech.requires)) {
    return { ok: false, error: `Requer antes: ${spaceTech(tech.requires).name}.` };
  }
  const w = state.world;
  if (w.science.points < tech.points) {
    return { ok: false,
      error: `Pontos de ciência insuficientes: ${Math.floor(w.science.points)}/${tech.points} (mesmo pool da ciência existente).` };
  }
  if (state.coins < tech.coins) return { ok: false, error: `Tecnologia custa 🪙 ${tech.coins}.` };
  w.science.points -= tech.points;
  state.coins -= tech.coins;
  sp.tech.active = { id: techId, progressHours: 0, startedAt: now };
  addLedger(state, 'space', `Tecnologia espacial iniciada: ${tech.name}`, -tech.coins, 0, now);
  return { ok: true, tech };
}

// ---------- Satélites / ativos orbitais ----------
export function launchSatellite(state, satId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const sat = spaceSatellite(satId);
  if (!sat) return { ok: false, error: 'Ativo orbital desconhecido.' };
  if (eraIndex(state) < sat.era) {
    return { ok: false, error: `${sat.name} exige a ${WORLD_ERAS[sat.era].name}.` };
  }
  if ((sp.satellites[satId] || 0) >= SPACE_LIMITS.satellitesPerType) {
    return { ok: false, error: 'Limite de ativos deste tipo atingido.' };
  }
  const launchDiscount = 1 - Math.min(0.3, facilityLevel(sp, 'lancamento') * 0.06)
    - (techDone(state, 'propulsao') ? 0.1 : 0);
  const cost = Math.round(sat.cost * Math.max(0.5, launchDiscount));
  if (state.coins < cost) return { ok: false, error: `Lançamento custa 🪙 ${cost}.` };
  state.coins -= cost;
  sp.satellites[satId] = (sp.satellites[satId] || 0) + 1;
  sp.counters.satellitesLaunched++;
  if (!sp.explored.orbita) {
    sp.explored.orbita = { missions: 0, knowledge: 20, firstAt: now };
  }
  addLedger(state, 'space', `Lançamento: ${sat.name} (total ${sp.satellites[satId]})`, -cost, 0, now);
  if (sp.counters.satellitesLaunched === 1) {
    worldRecordHistory(state, 'espaco', '🛰️ Primeiro satélite em órbita',
      `${sat.name}: ${sat.benefit}`, now);
  }
  spaceFactors(state, now);
  return { ok: true, satellite: sat, count: sp.satellites[satId], cost };
}

// ---------- Missões ----------
export function missionQuote(state, kind, destId, now) {
  const dest = spaceDestination(destId);
  const def = SPACE_MISSION_KINDS[kind];
  if (!dest || !def) return { ok: false, error: 'Missão ou destino desconhecido.' };
  const sp = ensureSpace(state, now);
  let cost = 6000 * dest.distance * def.costMult * (1 + dest.difficulty * 0.25);
  let hours = 24 * dest.distance * def.hoursMult;
  cost *= 1 - Math.min(0.3, facilityLevel(sp, 'lancamento') * 0.06);
  hours *= 1 - Math.min(0.25, facilityLevel(sp, 'controle') * 0.05);
  if (techDone(state, 'propulsao')) { cost *= 0.8; hours *= 0.8; }
  if (sp.agency.priority === 'exploracao') hours *= 0.85;
  if (sp.agency.priority === 'colonizacao' && kind === 'tripulada') cost *= 1.1;
  const budgetBoost = clampS(sp.agency.budgetPerDay / 10000, 0, 0.3);
  hours *= 1 - budgetBoost * 0.5;
  const risk = clampS(0.22 - facilityLevel(sp, 'monitoramento') * 0.03
    - facilityLevel(sp, 'controle') * 0.02
    - (techDone(state, 'ia_missoes') ? 0.08 : 0)
    + dest.difficulty * 0.02, 0.02, 0.3);
  return { ok: true, kind, dest, cost: Math.round(cost), hours: Math.round(hours),
    riskPct: Math.round(risk * 100), reward: def.reward };
}
export function startSpaceMission13(state, kind, destId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const gate = destinationGate(state, destId, now);
  if (!gate.ok) return gate;
  const active = sp.missions.filter((m) => m.status === 'active').length;
  const maxMissions = Math.min(SPACE_LIMITS.missions, 2 + facilityLevel(sp, 'controle'));
  if (active >= maxMissions) {
    return { ok: false,
      error: `Limite de missões simultâneas (${maxMissions}). Amplie o Controle de missões.` };
  }
  const quote = missionQuote(state, kind, destId, now);
  if (!quote.ok) return quote;
  if (kind === 'suprimentos'
      && !sp.colonies.some((c) => c.destId === destId)) {
    return { ok: false, error: 'Missão de suprimentos exige colônia no destino.' };
  }
  if (state.coins < quote.cost) return { ok: false, error: `Missão custa 🪙 ${quote.cost}.` };
  state.coins -= quote.cost;
  const run = { uid: `${kind}-${destId}-${now}-${sp.missions.length}`, kind, destId,
    startedAt: now, endsAt: now + quote.hours * 3600 * 1000, status: 'active',
    delayed: false, cost: quote.cost, extraCost: 0 };
  sp.missions.push(run);
  if (sp.missions.length > 40) sp.missions = sp.missions.slice(-40);
  addLedger(state, 'space',
    `${SPACE_MISSION_KINDS[kind].name} → ${gate.dest.name} (risco administrativo ${quote.riskPct}%)`,
    -quote.cost, 0, now);
  return { ok: true, run, quote };
}
function completeMission(state, sp, run, now, lines) {
  const dest = spaceDestination(run.destId);
  const def = SPACE_MISSION_KINDS[run.kind];
  // Risco administrativo determinístico: atraso OU custo extra limitado.
  // Nunca falha, nunca perde carga/colônia/progresso.
  const roll = hashS(`${state.citySeed || state.cityName}|missao|${run.uid}`);
  const quote = missionQuote(state, run.kind, run.destId, now);
  const risk = (quote.riskPct || 10) / 100;
  if (!run.delayed && roll < risk) {
    run.delayed = true;
    if (roll < risk / 2) {
      run.endsAt = now + Math.round((run.endsAt - run.startedAt) * 0.25);
      lines.push(`⏳ ${def.name} → ${dest.name}: atraso administrativo (janela orbital). Sem perdas.`);
      return false;
    }
    const extra = Math.min(Math.floor(state.coins), Math.round(run.cost * 0.15));
    state.coins -= extra;
    run.extraCost = extra;
    addLedger(state, 'space', `Custo extra administrativo: ${def.name} → ${dest.name}`, -extra, 0, now);
    lines.push(`🧾 ${def.name} → ${dest.name}: custo extra de 🪙 ${extra} (limitado, sem perdas).`);
  }
  run.status = 'done';
  sp.counters.missionsDone++;
  const explored = sp.explored[run.destId]
    || { missions: 0, knowledge: 0, firstAt: now };
  explored.missions++;
  explored.knowledge = clampS(explored.knowledge + def.knowledge, 0, 100);
  if (!explored.firstAt) explored.firstAt = now;
  sp.explored[run.destId] = explored;
  const w = state.world;
  let detail = def.reward;
  if (run.kind === 'ciencia' || run.kind === 'sonda') {
    const points = Math.round(20 * dest.yields.pesquisa + def.knowledge * 0.4);
    w.science.points = clampS(w.science.points + points, 0, 100000);
    detail += ` +${points} pontos de ciência.`;
  }
  if (run.kind === 'tripulada') {
    sp.counters.prestige += 5 + dest.difficulty * 2;
    detail += ` Prestígio espacial +${5 + dest.difficulty * 2}.`;
  }
  if (run.kind === 'mineracao') {
    const mining = sp.mining[run.destId];
    const amount = Math.min(mining.reserve, Math.round(30 * dest.yields.minerais));
    mining.reserve -= amount;
    mining.extracted += amount;
    sp.counters.minedTotal += amount;
    const colony = sp.colonies.find((c) => c.destId === run.destId);
    if (colony) colony.stocks.minerais = clampS(colony.stocks.minerais + amount, 0, 1e6);
    else w.stocks.espacial = clampS(w.stocks.espacial + Math.floor(amount / 10), 0, 1e6);
    detail += ` ${amount} minerais extraídos da reserva (${Math.floor(mining.reserve)} restantes).`;
  }
  if (run.kind === 'suprimentos') {
    const colony = sp.colonies.find((c) => c.destId === run.destId);
    if (colony) {
      const food = Math.min(Math.floor(w.stocks.alimentos), 80);
      const goods = Math.min(Math.floor(state.stock ? state.stock.goods || 0 : 0), 40);
      w.stocks.alimentos -= food;
      if (state.stock) state.stock.goods -= goods;
      colony.stocks.alimentos = clampS(colony.stocks.alimentos + food, 0, 1e6);
      colony.stocks.goods = clampS(colony.stocks.goods + goods, 0, 1e6);
      detail += ` Entregues ${food} alimentos e ${goods} produtos do estoque real da Terra.`;
      syncActiveCity(state);
    }
  }
  sp.reports.push({ t: now, title: `${def.name} → ${dest.name}`,
    detail, destId: run.destId });
  if (sp.reports.length > SPACE_LIMITS.reports) sp.reports = sp.reports.slice(-SPACE_LIMITS.reports);
  sp.counters.scienceReports++;
  worldRecordHistory(state, 'espaco', `🚀 Missão concluída: ${def.name} → ${dest.name}`,
    detail, now);
  lines.push(`🚀 ${def.name} → ${dest.name} concluída. ${detail}`);
  return true;
}

// ---------- Colônias ----------
export function colonyStage(colony) {
  let stage = COLONY_STAGES[0];
  for (const s of COLONY_STAGES) if (colony.pop >= s.minPop) stage = s;
  return stage;
}
export function foundColony(state, destId, opts, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const gate = destinationGate(state, destId, now, { forColony: true });
  if (!gate.ok) return gate;
  const dest = gate.dest;
  if (!dest.colony) return { ok: false, error: `${dest.name} não recebe colônia (ativos orbitais).` };
  if (sp.colonies.length >= SPACE_LIMITS.colonies) {
    return { ok: false, error: `Limite de ${SPACE_LIMITS.colonies} colônias (desempenho/administração).` };
  }
  if (sp.colonies.some((c) => c.destId === destId)) {
    return { ok: false, error: `Já existe colônia em ${dest.name}; expanda a existente.` };
  }
  const explored = sp.explored[destId];
  const legacyBase = destId === 'lua'
    && state.world.space.done.includes('base_lunar');
  if (!legacyBase && (!explored || explored.missions < 1 || explored.knowledge < 20)) {
    return { ok: false,
      error: `Fundar colônia em ${dest.name} exige exploração prévia (missão concluída e conhecimento ≥ 20; atual ${Math.floor(explored ? explored.knowledge : 0)}).` };
  }
  if (dest.distance >= 10 && (sp.satellites.rede_interplanetaria || 0) < 1) {
    return { ok: false, error: 'Destino profundo exige a Rede interplanetária ativa.' };
  }
  const cost = Math.round(60000 * dest.distance * (0.7 + dest.difficulty * 0.2)
    * (techDone(state, 'construcao_extraterrestre') ? 0.7 : 1));
  if (state.coins < cost) return { ok: false, error: `Fundar colônia custa 🪙 ${cost}.` };
  const food = Math.min(Math.floor(state.world.stocks.alimentos), 100);
  const goods = Math.min(Math.floor(state.stock ? state.stock.goods || 0 : 0), 60);
  state.coins -= cost;
  state.world.stocks.alimentos -= food;
  if (state.stock) state.stock.goods -= goods;
  const name = String((opts && opts.name) || '').trim().slice(0, 32)
    || `Colônia ${dest.name}`;
  const colony = cleanColony({
    id: `col-${destId}`, destId, name, foundedAt: now, pop: 40, housing: 90,
    energyCap: 70, waterCap: 60, foodCap: 45, medCap: 35, researchCap: 25,
    adminLevel: 1, miningLevel: 1, spec: (opts && opts.spec) || 'equilibrada',
    autonomy: sp.governance.centralization === 'autonomista' ? 60
      : sp.governance.centralization === 'centralizada' ? 20 : 40,
    balance: 8000,
    stocks: { alimentos: 60 + food, agua: 80, minerais: 0, processados: 0, goods: 20 + goods },
    satisfaction: 64, health: 62, education: 48, culture: 38, inequality: 44,
  }, now);
  sp.colonies.push(colony);
  sp.counters.coloniesFounded++;
  sp.counters.prestige += 10 + dest.difficulty * 3;
  addLedger(state, 'space', `Colônia fundada: ${name} em ${dest.name}`, -cost, 0, now);
  worldRecordHistory(state, 'espaco', `🏙️ Colônia fundada: ${name} (${dest.name})`,
    `Base inicial com 40 colonos agregados, suprimentos reais da Terra (${food} alimentos, ${goods} produtos).`,
    now);
  syncActiveCity(state);
  return { ok: true, colony, cost };
}
const COLONY_UPGRADES = {
  habitacao: { name: '🏠 Habitação', field: 'housing', amount: 120, cost: 18000 },
  energia: { name: '⚡ Energia', field: 'energyCap', amount: 50, cost: 16000 },
  agua: { name: '💧 Água/reciclagem', field: 'waterCap', amount: 45, cost: 15000 },
  alimentos: { name: '🌱 Produção de alimentos', field: 'foodCap', amount: 40, cost: 15000 },
  medicina: { name: '🏥 Medicina', field: 'medCap', amount: 35, cost: 17000 },
  pesquisa: { name: '🔬 Pesquisa', field: 'researchCap', amount: 30, cost: 20000 },
  administracao: { name: '🏛️ Administração', field: 'adminLevel', amount: 1, cost: 22000, max: 10 },
  mineracao: { name: '⛏️ Mineração', field: 'miningLevel', amount: 1, cost: 24000, max: 10 },
};
export function upgradeColony(state, colonyId, upgradeId, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const colony = sp.colonies.find((c) => c.id === colonyId);
  const upgrade = COLONY_UPGRADES[upgradeId];
  if (!colony || !upgrade) return { ok: false, error: 'Colônia ou melhoria desconhecida.' };
  if (upgrade.max && colony[upgrade.field] >= upgrade.max) {
    return { ok: false, error: 'Nível máximo desta melhoria.' };
  }
  const dest = spaceDestination(colony.destId);
  const cost = Math.round(upgrade.cost * (0.6 + dest.distance * 0.15)
    * (techDone(state, 'construcao_extraterrestre') ? 0.7 : 1));
  if (state.coins < cost) return { ok: false, error: `Melhoria custa 🪙 ${cost}.` };
  state.coins -= cost;
  colony[upgrade.field] += upgrade.amount;
  addLedger(state, 'space', `${colony.name}: ${upgrade.name} ampliada`, -cost, 0, now);
  return { ok: true, colony, upgrade, cost };
}
export function setColonyPolicy(state, colonyId, patch, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const colony = sp.colonies.find((c) => c.id === colonyId);
  if (!colony) return { ok: false, error: 'Colônia desconhecida.' };
  const p = patch || {};
  if (p.spec !== undefined) {
    if (!COLONY_SPECS[p.spec]) return { ok: false, error: 'Especialização inválida.' };
    colony.spec = p.spec;
  }
  if (p.autonomy !== undefined) colony.autonomy = clampS(numS(p.autonomy), 0, 100);
  if (typeof p.name === 'string' && p.name.trim()) colony.name = p.name.trim().slice(0, 32);
  return { ok: true, colony,
    note: 'Autonomia alta: satisfação e iniciativa local sobem, imposto efetivo cai. '
      + 'Centralização: arrecadação sobe, satisfação cai (trade-off).' };
}

// ---------- Rotas interplanetárias ----------
export function createSpaceRoute(state, opts, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const o = opts || {};
  if (!SPACE_ROUTE_KINDS[o.kind]) return { ok: false, error: 'Tipo de rota inválido.' };
  const validEndpoint = (id) => id === 'terra' || sp.colonies.some((c) => c.id === id);
  if (!validEndpoint(o.from) || !validEndpoint(o.to) || o.from === o.to) {
    return { ok: false, error: 'Origem/destino inválidos (Terra ou colônia existente).' };
  }
  if (sp.routes.length >= SPACE_LIMITS.routes) {
    return { ok: false, error: `Limite de ${SPACE_LIMITS.routes} rotas.` };
  }
  if (sp.routes.some((r) => r.from === o.from && r.to === o.to && r.kind === o.kind)) {
    return { ok: false, error: 'Já existe rota deste tipo entre os pontos; amplie a capacidade.' };
  }
  const capacity = clampS(Math.floor(numS(o.capacity, 20)), 1, 200);
  const route = { id: `rota-${o.from}-${o.to}-${o.kind}`, from: o.from, to: o.to,
    kind: o.kind, capacity, auto: o.auto !== false,
    totalMoved: 0, totalCost: 0, lastProfitDay: 0, bottleneck: false };
  const distance = routeDistance(state, sp, route);
  if (distance >= 8 && (sp.satellites.rede_interplanetaria || 0) < 1
      && !techDone(state, 'comunicacao_avancada')) {
    return { ok: false,
      error: 'Rota profunda exige Rede interplanetária ou Comunicação avançada.' };
  }
  const cost = Math.round(8000 * distance + capacity * 120);
  if (state.coins < cost) return { ok: false, error: `Abrir rota custa 🪙 ${cost}.` };
  state.coins -= cost;
  sp.routes.push(route);
  sp.counters.routesCreated++;
  addLedger(state, 'space',
    `Rota ${SPACE_ROUTE_KINDS[o.kind].name}: ${o.from} → ${o.to} (cap. ${capacity}/dia, distância ${distance})`,
    -cost, 0, now);
  worldRecordHistory(state, 'espaco',
    `🚀 Rota interplanetária aberta: ${SPACE_ROUTE_KINDS[o.kind].name}`,
    `${o.from} → ${o.to}, capacidade ${capacity}/dia. Gargalos ficam visíveis no painel.`, now);
  return { ok: true, route, cost, distance };
}
export function updateSpaceRoute(state, routeId, patch, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const route = sp.routes.find((r) => r.id === routeId);
  if (!route) return { ok: false, error: 'Rota desconhecida.' };
  const p = patch || {};
  if (p.capacity !== undefined) {
    const next = clampS(Math.floor(numS(p.capacity)), 1, 500);
    if (next > route.capacity) {
      const cost = (next - route.capacity) * 150;
      if (state.coins < cost) return { ok: false, error: `Ampliar capacidade custa 🪙 ${cost}.` };
      state.coins -= cost;
      addLedger(state, 'space', `Rota ${route.id}: capacidade → ${next}/dia`, -cost, 0, now);
    }
    route.capacity = next;
  }
  if (p.auto !== undefined) route.auto = !!p.auto;
  return { ok: true, route };
}
export function deleteSpaceRoute(state, routeId, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const before = sp.routes.length;
  sp.routes = sp.routes.filter((r) => r.id !== routeId);
  if (sp.routes.length === before) return { ok: false, error: 'Rota desconhecida.' };
  return { ok: true, note: 'Rota encerrada; colônias e estoques preservados.' };
}

// ---------- Governança / delegação / contratos / comércio ----------
export function setSpaceGovernance(state, patch, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const p = patch || {};
  if (p.centralization !== undefined) {
    if (!SPACE_GOVERNANCE.centralizacao[p.centralization]) {
      return { ok: false, error: 'Centralização inválida.' };
    }
    sp.governance.centralization = p.centralization;
  }
  if (p.miningRegulation !== undefined) {
    if (!SPACE_GOVERNANCE.miningRegulation[p.miningRegulation]) {
      return { ok: false, error: 'Regulação de mineração inválida.' };
    }
    sp.governance.miningRegulation = p.miningRegulation;
  }
  if (p.taxRate !== undefined) sp.governance.taxRate = clampS(numS(p.taxRate), 0, 35);
  if (p.distribution !== undefined) {
    if (!['necessidade', 'igualitaria', 'produtividade'].includes(p.distribution)) {
      return { ok: false, error: 'Distribuição inválida.' };
    }
    sp.governance.distribution = p.distribution;
  }
  addLedger(state, 'space',
    `Governança interplanetária: ${SPACE_GOVERNANCE.centralizacao[sp.governance.centralization]}, `
    + `imposto espacial ${Math.round(sp.governance.taxRate)}%, `
    + `${SPACE_GOVERNANCE.miningRegulation[sp.governance.miningRegulation]}`,
    0, 0, now);
  return { ok: true, governance: { ...sp.governance },
    note: 'Imposto alto arrecada mais e reduz satisfação/atração; regulação de mineração '
      + 'preserva reservas e satisfação, extração livre acelera e esgota.' };
}
export function setSpaceDelegation(state, patch, now) {
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const p = patch || {};
  if (p.enabled !== undefined) sp.delegation.enabled = !!p.enabled;
  if (p.autoSupply !== undefined) sp.delegation.autoSupply = !!p.autoSupply;
  if (p.autoSell !== undefined) sp.delegation.autoSell = !!p.autoSell;
  if (p.maxDailySpend !== undefined) {
    sp.delegation.maxDailySpend = clampS(numS(p.maxDailySpend), 0, 100000);
  }
  return { ok: true, delegation: { ...sp.delegation },
    note: 'Gestão delegada só move suprimentos/vende excedente dentro do limite diário; '
      + 'nunca funda colônia, nunca gasta gemas, histórico no ledger.' };
}
export function signSpaceContract(state, companyId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const company = SPACE_COMPANIES.find((c) => c.id === companyId);
  if (!company) return { ok: false, error: 'Empresa desconhecida.' };
  if (sp.contracts.length >= SPACE_LIMITS.contracts) {
    return { ok: false, error: 'Limite de contratos ativos.' };
  }
  if (sp.contracts.some((c) => c.companyId === companyId)) {
    return { ok: false, error: 'Contrato já ativo com esta empresa.' };
  }
  const scale = 1 + Object.values(sp.satellites).reduce((a, v) => a + v, 0) * 0.08
    + sp.colonies.length * 0.35 + facilityLevel(sp, 'comunicacao') * 0.1;
  const revenueDay = Math.round(400 * scale
    * (sp.agency.priority === 'comercio' ? 1.2 : 1));
  const contract = { id: `contrato-${companyId}-${now}`, companyId, kind: company.kind,
    revenueDay, daysLeft: 30, startedAt: now };
  sp.contracts.push(contract);
  addLedger(state, 'space',
    `Contrato com ${company.name}: 🪙 ${revenueDay}/dia por 30 dias (investimento privado abstrato)`,
    0, 0, now);
  return { ok: true, contract, company };
}
// Comércio interplanetário manual: vende processados da colônia p/ Terra
// (vira recurso extraterrestre no estoque mundial) ou compra suprimentos.
// Conservação: unidades só mudam de lugar; preço usa o índice mundial.
export function spaceTrade(state, opts, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const o = opts || {};
  const colony = sp.colonies.find((c) => c.id === o.colonyId);
  if (!colony) return { ok: false, error: 'Colônia desconhecida.' };
  const qty = clampS(Math.floor(numS(o.qty)), 1, 100000);
  const w = state.world;
  if (o.direction === 'export') {
    if (colony.stocks.processados < qty) {
      return { ok: false, error: `Processados insuficientes na colônia (${Math.floor(colony.stocks.processados)}/${qty}).` };
    }
    const unit = 900 * (w.market.prices.espacial || 1) / 10; // 10 processados = 1 espacial
    const total = Math.round(unit * qty * (1 - sp.governance.taxRate / 200));
    colony.stocks.processados -= qty;
    w.stocks.espacial = clampS(w.stocks.espacial + qty / 10, 0, 1e6);
    colony.balance += total * 0.7;
    state.coins += Math.round(total * 0.3);
    sp.counters.tradeVolume += total;
    addLedger(state, 'space',
      `Comércio interplanetário: ${qty} processados de ${colony.name} → Terra (🪙 ${total})`,
      Math.round(total * 0.3), 0, now);
    return { ok: true, total, qty, direction: 'export' };
  }
  if (o.direction === 'import') {
    const food = Math.min(qty, Math.floor(w.stocks.alimentos));
    const unit = 4 * (w.market.prices.alimentos || 1);
    const total = Math.round(unit * food);
    if (food <= 0) return { ok: false, error: 'Sem alimentos no estoque terrestre.' };
    if (state.coins < total) return { ok: false, error: `Importar custa 🪙 ${total}.` };
    state.coins -= total;
    w.stocks.alimentos -= food;
    colony.stocks.alimentos = clampS(colony.stocks.alimentos + food, 0, 1e6);
    sp.counters.tradeVolume += total;
    addLedger(state, 'space',
      `Suprimentos Terra → ${colony.name}: ${food} alimentos (🪙 ${total})`, -total, 0, now);
    return { ok: true, total, qty: food, direction: 'import' };
  }
  return { ok: false, error: 'Direção inválida (export/import).' };
}

// ---------- Eventos ----------
export function resolveSpaceEvent(state, optionId, now) {
  ensureWorld(state, now);
  const { sp, error } = requireAgency(state, now);
  if (error) return { ok: false, error };
  const pending = sp.events.pending;
  if (!pending) return { ok: false, error: 'Nenhum evento espacial pendente.' };
  const event = SPACE_EVENTS.find((e) => e.id === pending.id);
  const option = event && event.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção inválida.' };
  if (option.coins < 0 && state.coins < -option.coins) {
    return { ok: false, error: 'Moedas insuficientes para esta alternativa.' };
  }
  state.coins += option.coins || 0;
  const colony = pending.colonyId
    ? sp.colonies.find((c) => c.id === pending.colonyId)
    : sp.colonies[0];
  if (colony && option.satisfaction) {
    colony.satisfaction = clampS(colony.satisfaction + option.satisfaction, 0, 100);
  }
  if (colony && option.autonomy) {
    colony.autonomy = clampS(colony.autonomy + option.autonomy, 0, 100);
  }
  if (colony && option.food) {
    const food = Math.min(option.food, Math.floor(state.world.stocks.alimentos) + option.food);
    colony.stocks.alimentos = clampS(colony.stocks.alimentos + food, 0, 1e6);
  }
  if (option.science) {
    state.world.science.points = clampS(state.world.science.points + option.science, 0, 100000);
  }
  if (option.prestige) sp.counters.prestige += option.prestige;
  if (option.revenueDays) {
    sp.events.effects.push({ kind: 'revenueMult', value: option.revenueDays,
      until: now + 7 * DAY_MS });
  }
  if (event.id === 'gargalo_logistico' && option.id === 'expandir') {
    sp.events.effects.push({ kind: 'routeCapMult', value: 1.2, until: now + 14 * DAY_MS });
  }
  if (event.id === 'evacuacao_temporaria' && option.id === 'minima') {
    sp.events.effects.push({ kind: 'colonyProdMult', value: 0.6, until: now + 7 * DAY_MS });
  }
  sp.events.history.push({ id: event.id, optionId, at: now });
  if (sp.events.history.length > SPACE_LIMITS.eventHistory) {
    sp.events.history = sp.events.history.slice(-SPACE_LIMITS.eventHistory);
  }
  sp.events.pending = null;
  sp.events.lastAt = now;
  addLedger(state, 'space', `${event.name} — ${option.label}`, option.coins || 0, 0, now);
  worldRecordHistory(state, 'espaco', `${event.name}: ${option.label}`, option.note, now);
  return { ok: true, event, option };
}
function maybeSpaceEvent(state, sp, now, lines) {
  if (!sp.founded || sp.events.pending) return;
  if (now - (sp.events.lastAt || sp.foundedAt || now) < 10 * DAY_MS) return;
  const day = Math.floor(now / DAY_MS);
  const roll = hashS(`${state.citySeed || state.cityName}|evento-espacial|${day}`);
  if (roll > 0.35) return;
  const contexts = [];
  if (Object.values(sp.satellites).some((v) => v > 0)) contexts.push('orbital', 'science');
  if (sp.colonies.length) contexts.push('colony', 'colony', 'trade');
  if (sp.routes.length) contexts.push('route');
  if (!contexts.length) return;
  const context = contexts[Math.floor(roll * 100) % contexts.length];
  const pool = SPACE_EVENTS.filter((e) => e.context === context);
  const event = pool[Math.floor(hashS(`ev|${day}|${context}`) * pool.length) % pool.length];
  const needy = [...sp.colonies].sort((a, b) => a.satisfaction - b.satisfaction)[0];
  sp.events.pending = { id: event.id, at: now,
    colonyId: context === 'colony' && needy ? needy.id : null };
  lines.push(`${event.name}: ${event.desc} Decida na aba 🚀 Espaço.`);
}

// ---------- Simulação agregada (passo horário) ----------
function colonyNeeds(colony, state) {
  const recycle = techDone(state, 'reciclagem') ? 0.7 : 1;
  return {
    alimentos: colony.pop * 0.012 * recycle,
    agua: colony.pop * 0.01 * recycle,
    energia: colony.pop * 0.02 + colony.miningLevel * 2 + colony.researchCap * 0.05,
    goods: colony.pop * 0.004,
  };
}
function stepSpaceHours(state, hours, now) {
  // Subdivide em passos de até 24h: o mesmo modelo agregado do tick real,
  // sem distorção em simulações longas/offline (impostos, satisfação e
  // estoques evoluem dia a dia, nunca num salto único).
  if (hours > 24) {
    const lines = [];
    let remaining = hours;
    let cursor = now - hours * 3600 * 1000;
    while (remaining > 0) {
      const chunk = Math.min(24, remaining);
      cursor += chunk * 3600 * 1000;
      lines.push(...stepSpaceChunk(state, chunk, cursor));
      remaining -= chunk;
    }
    return lines.slice(-40);
  }
  return stepSpaceChunk(state, hours, now);
}
function stepSpaceChunk(state, hours, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const lines = [];
  if (hours <= 0 || !sp.founded) return lines;
  const w = state.world;
  const days = hours / 24;
  sp.events.effects = sp.events.effects.filter((e) => e.until > now);
  const effectMult = (kind) => sp.events.effects
    .filter((e) => e.kind === kind).reduce((m, e) => m * e.value, 1);

  // Orçamento da agência: público + privado; déficit reduz eficácia, nunca
  // deixa o tesouro negativo nem apaga nada.
  const upkeep = spaceUpkeepPerDay(state, sp);
  const budget = sp.agency.budgetPerDay;
  const privatePart = budget * sp.agency.privateShare / 100;
  const publicCost = Math.min(Math.floor(state.coins),
    Math.round(Math.max(0, budget - privatePart) * days));
  const upkeepCost = Math.min(Math.floor(state.coins) - publicCost > 0
    ? Math.floor(state.coins) - publicCost : 0, Math.round(upkeep * days));
  state.coins -= publicCost + upkeepCost;
  sp.finance.costs += publicCost + upkeepCost;
  const fundingRatio = budget + upkeep > 0
    ? clampS((publicCost + privatePart * days + upkeepCost)
      / Math.max(1, (budget + upkeep) * days), 0.35, 1)
    : 1;
  if (hours >= 24) {
    addLedger(state, 'space',
      `Agência espacial: orçamento público 🪙 ${publicCost} + privado 🪙 ${Math.round(privatePart * days)}`
      + ` + manutenção 🪙 ${upkeepCost} (financiamento ${Math.round(fundingRatio * 100)}%)`,
      -(publicCost + upkeepCost), 0, now);
  }

  // Tecnologia espacial em andamento (instalações aceleram).
  if (sp.tech.active) {
    const tech = spaceTech(sp.tech.active.id);
    const speed = (1 + facilityLevel(sp, 'pesquisa') * 0.12)
      * (sp.agency.priority === 'ciencia' ? 1.25 : 1) * fundingRatio;
    sp.tech.active.progressHours += hours * speed;
    if (tech && sp.tech.active.progressHours >= tech.hours) {
      sp.tech.done.push(tech.id);
      sp.tech.active = null;
      sp.counters.prestige += 4;
      worldRecordHistory(state, 'descoberta', `🚀 Tecnologia espacial: ${tech.name}`,
        tech.effect, now);
      lines.push(`🚀 Tecnologia espacial concluída: ${tech.name}. ${tech.effect}`);
    }
  }

  // Ativos orbitais: receita limitada + ciência; benefícios em derived.
  let revenueDay = 0;
  for (const sat of SPACE_SATELLITES) {
    revenueDay += sat.revenueDay * (sp.satellites[sat.id] || 0)
      * Math.pow(0.82, Math.max(0, (sp.satellites[sat.id] || 0) - 1)); // retorno decrescente
  }
  revenueDay *= (sp.agency.priority === 'comercio' ? 1.2
    : sp.agency.priority === 'ciencia' ? 0.9 : 1) * effectMult('revenueMult') * fundingRatio;
  const scienceDay = ((sp.satellites.cientifico || 0) * 3
    + (sp.satellites.plataforma_pesquisa || 0) * 6
    + (sp.satellites.estacao || 0) * 4
    + facilityLevel(sp, 'pesquisa') * 2.5
    + facilityLevel(sp, 'laboratorio') * 3)
    * (sp.agency.priority === 'ciencia' ? 1.25
      : sp.agency.priority === 'comercio' ? 0.9 : 1) * fundingRatio;
  if (scienceDay > 0) {
    w.science.points = clampS(w.science.points + scienceDay * days, 0, 100000);
    w.science.totalEarned = clampS(w.science.totalEarned + scienceDay * days, 0, 10000000);
  }
  // Contratos com empresas abstratas (investimento privado com prazo).
  for (const contract of sp.contracts) {
    revenueDay += contract.revenueDay;
    contract.daysLeft -= days;
  }
  sp.contracts = sp.contracts.filter((c) => c.daysLeft > 0);
  const revenue = Math.round(revenueDay * days);
  if (revenue > 0) {
    state.coins += revenue;
    sp.finance.revenue += revenue;
    if (hours >= 24) {
      addLedger(state, 'space', 'Receita orbital e contratos espaciais', revenue, 0, now);
    }
  }

  // Missões vencidas concluem (risco administrativo limitado).
  for (const run of sp.missions) {
    if (run.status === 'active' && run.endsAt <= now) {
      completeMission(state, sp, run, now, lines);
    }
  }

  // Colônias: produção/consumo agregados, sociedade, economia própria.
  const gov = sp.governance;
  const miningRegMult = gov.miningRegulation === 'livre' ? 1.3
    : gov.miningRegulation === 'preservacao' ? 0.6 : 1;
  for (const colony of sp.colonies) {
    const dest = spaceDestination(colony.destId);
    const needs = colonyNeeds(colony, state);
    const prodMult = effectMult('colonyProdMult') * fundingRatio;
    // Energia/água/alimentos produzidos localmente (capacidade instalada).
    const energyProd = colony.energyCap * dest.yields.energiaSolar * prodMult;
    const energyRatio = needs.energia > 0 ? clampS(energyProd / needs.energia, 0.3, 1.15) : 1;
    const waterProd = colony.waterCap * dest.yields.agua * 0.08 * days * energyRatio;
    colony.stocks.agua = clampS(colony.stocks.agua + waterProd
      - needs.agua * days, 0, 1e6);
    const foodSpec = colony.spec === 'alimentos' ? 1.7
      : colony.spec === 'pesquisa' ? 0.8 : 1;
    const foodProd = colony.foodCap * 0.09 * days * energyRatio * foodSpec
      * (techDone(state, 'agricultura_controlada') ? 1.6 : 1) * prodMult;
    colony.stocks.alimentos = clampS(colony.stocks.alimentos + foodProd
      - needs.alimentos * days, 0, 1e6);
    colony.stocks.goods = clampS(colony.stocks.goods - needs.goods * days, 0, 1e6);
    // Mineração da reserva finita + processamento com perda (2 minerais → 1 processado).
    const mining = sp.mining[colony.destId];
    const specMining = colony.spec === 'mineracao' ? 1.5
      : colony.spec === 'alimentos' ? 0.7 : 1;
    const extractRate = colony.miningLevel * 2.2 * dest.yields.minerais * specMining
      * miningRegMult * energyRatio * prodMult
      * (techDone(state, 'automacao_espacial') ? 1.25 : 1)
      * (techDone(state, 'robotica_espacial') ? 1.4 : 1);
    const extracted = Math.min(mining.reserve, extractRate * days);
    mining.reserve -= extracted;
    mining.extracted += extracted;
    sp.counters.minedTotal += extracted;
    colony.stocks.minerais = clampS(colony.stocks.minerais + extracted, 0, 1e6);
    const processRate = (colony.spec === 'industria' ? 1.5 : 1)
      * (6 + colony.adminLevel * 2) * energyRatio;
    const processed = Math.min(colony.stocks.minerais / 2, processRate * days);
    colony.stocks.minerais -= processed * 2;
    colony.stocks.processados = clampS(colony.stocks.processados + processed, 0, 1e6);
    // Pesquisa colonial entra no pool de ciência existente.
    const research = colony.researchCap * 0.06 * dest.yields.pesquisa
      * (colony.spec === 'pesquisa' ? 1.6 : 1) * energyRatio * days;
    w.science.points = clampS(w.science.points + research, 0, 100000);
    // Sociedade agregada: satisfação por necessidades/serviços/autonomia.
    const foodCover = needs.alimentos > 0
      ? clampS((colony.stocks.alimentos / Math.max(1, needs.alimentos * 10)), 0, 1.4) : 1;
    const waterCover = needs.agua > 0
      ? clampS((colony.stocks.agua / Math.max(1, needs.agua * 10)), 0, 1.4) : 1;
    const housingCover = colony.housing > 0 ? clampS(colony.housing / Math.max(1, colony.pop), 0, 1.4) : 0;
    const medCover = clampS(colony.medCap / Math.max(1, colony.pop * 0.08), 0, 1.3);
    const commBonus = sp.routes.some((r) => r.kind === 'comunicacao'
      && (r.from === colony.id || r.to === colony.id)) ? 4 : 0;
    const autonomyEffect = (colony.autonomy - 40) * 0.08
      + (gov.centralization === 'autonomista' ? 3 : gov.centralization === 'centralizada' ? -3 : 0);
    const privateEffect = sp.agency.privateShare > 40
      ? -(sp.agency.privateShare - 40) * 0.08 : 0;
    const specEffect = colony.spec === 'mineracao' ? -4 : 0;
    const taxEffect = -Math.max(0, gov.taxRate - 12) * 0.35;
    const targetSat = clampS(38 + foodCover * 14 + waterCover * 10 + housingCover * 12
      + medCover * 8 + energyRatio * 6 + commBonus + autonomyEffect + privateEffect
      + specEffect + taxEffect, 5, 97);
    colony.satisfaction = roundS(colony.satisfaction
      + (targetSat - colony.satisfaction) * Math.min(1, days / 14));
    colony.health = roundS(clampS(colony.health
      + ((30 + medCover * 45 + waterCover * 15) - colony.health) * Math.min(1, days / 30), 5, 98));
    colony.education = roundS(clampS(colony.education
      + ((25 + colony.researchCap * 0.5 + colony.adminLevel * 4) - colony.education)
      * Math.min(1, days / 45), 5, 98));
    colony.culture = roundS(clampS(colony.culture
      + ((20 + colony.pop / 60 + commBonus * 2) - colony.culture) * Math.min(1, days / 60), 5, 98));
    const distributionEffect = gov.distribution === 'igualitaria' ? -6
      : gov.distribution === 'produtividade' ? 5 : 0;
    colony.inequality = roundS(clampS(colony.inequality
      + ((45 + distributionEffect + (colony.spec === 'mineracao' ? 6 : 0)
        - colony.autonomy * 0.08) - colony.inequality) * Math.min(1, days / 60), 5, 95));
    // Escassez = crise administrável + migração de retorno (nunca morte/apagamento).
    const scarce = colony.stocks.alimentos <= 0.5 || colony.stocks.agua <= 0.5;
    if (scarce && !colony.crisis) {
      colony.crisis = { kind: colony.stocks.alimentos <= 0.5 ? 'escassez_alimentos' : 'escassez_agua', since: now };
      lines.push(`⚠️ ${colony.name}: escassez administrável — envie suprimentos ou amplie produção. Ninguém é apagado.`);
      worldRecordHistory(state, 'espaco', `⚠️ Crise administrável em ${colony.name}`,
        'Escassez de suprimentos: migração de retorno e satisfação menor até resolver.', now);
    } else if (!scarce && colony.crisis
        && colony.stocks.alimentos > needs.alimentos * 5
        && colony.stocks.agua > needs.agua * 5) {
      colony.crisis = null;
      lines.push(`✅ ${colony.name} superou a escassez.`);
    }
    // População: crescimento/migração agregados por satisfação e moradia.
    const growthRate = clampS((colony.satisfaction - 52) / 100, -0.25, 0.35)
      * (sp.agency.priority === 'colonizacao' ? 1.2 : 1);
    let popDelta = colony.pop * growthRate * 0.01 * days;
    if (colony.crisis) popDelta -= colony.pop * 0.004 * days; // retorno voluntário
    const newPop = clampS(colony.pop + popDelta, 10, colony.housing * 1.15);
    colony.pop = roundS(newPop);
    // Economia própria: receita local, custo, imposto → tesouro (transferência).
    const localRevenue = (colony.pop * 0.55 + processed * 22 / Math.max(1, days)
      + colony.researchCap * 1.2) * energyRatio;
    const localCost = 90 + colony.pop * 0.3 + colony.adminLevel * 45;
    const profitDay = localRevenue - localCost;
    colony.lastProfitDay = roundS(profitDay);
    colony.balance = clampS(colony.balance + profitDay * days, 0, 1e9);
    const autonomyTaxFactor = 1 - colony.autonomy / 250
      + (gov.centralization === 'centralizada' ? 0.15
        : gov.centralization === 'autonomista' ? -0.1 : 0);
    const tax = Math.min(colony.balance,
      Math.max(0, localRevenue) * gov.taxRate / 100 * autonomyTaxFactor * days);
    if (tax > 0) {
      colony.balance -= tax;
      colony.totalTaxes += tax;
      state.coins += Math.round(tax);
      sp.finance.taxes += tax;
    }
  }

  // Rotas: movem estoques reais com custo e capacidade (gargalo visível).
  const routeCapMult = effectMult('routeCapMult');
  for (const route of sp.routes) {
    if (!route.auto && !sp.delegation.enabled) { route.bottleneck = false; continue; }
    const distance = routeDistance(state, sp, route);
    const capacity = route.capacity * days * routeCapMult
      * (sp.satellites.estacao > 0 ? 1.15 : 1);
    const costPerUnit = distance * 1.6
      * (techDone(state, 'propulsao') ? 0.8 : 1)
      * (techDone(state, 'comunicacao_avancada') && distance >= 8 ? 0.75 : 1)
      * (techDone(state, 'automacao_espacial') ? 0.9 : 1.15);
    const colonyOf = (id) => sp.colonies.find((c) => c.id === id) || null;
    const fromColony = colonyOf(route.from);
    const toColony = colonyOf(route.to);
    let moved = 0;
    let wanted = 0;
    const moveStock = (getStock, setStock, addStock, amount) => {
      const qty = Math.min(amount, getStock());
      if (qty <= 0) return 0;
      setStock(getStock() - qty);
      addStock(qty);
      return qty;
    };
    if (route.kind === 'carga' && fromColony && route.to === 'terra') {
      wanted = fromColony.stocks.processados;
      moved = moveStock(() => fromColony.stocks.processados,
        (v) => { fromColony.stocks.processados = v; },
        (qty) => { w.stocks.espacial = clampS(w.stocks.espacial + qty / 10, 0, 1e6); },
        capacity);
      const sale = Math.round(moved * 90 * (w.market.prices.espacial || 1));
      fromColony.balance += sale * 0.7;
      state.coins += Math.round(sale * 0.3);
      sp.counters.tradeVolume += sale;
      route.lastProfitDay = roundS((sale - moved * costPerUnit) / Math.max(1, days));
    } else if (route.kind === 'carga' && fromColony && toColony) {
      wanted = fromColony.stocks.minerais;
      moved = moveStock(() => fromColony.stocks.minerais,
        (v) => { fromColony.stocks.minerais = v; },
        (qty) => { toColony.stocks.minerais = clampS(toColony.stocks.minerais + qty, 0, 1e6); },
        capacity);
      route.lastProfitDay = roundS(-moved * costPerUnit / Math.max(1, days));
    } else if (route.kind === 'suprimentos' && route.from === 'terra' && toColony) {
      const need = Math.max(0, colonyNeeds(toColony, state).alimentos * 14
        - toColony.stocks.alimentos);
      wanted = need;
      moved = moveStock(() => w.stocks.alimentos,
        (v) => { w.stocks.alimentos = v; },
        (qty) => { toColony.stocks.alimentos = clampS(toColony.stocks.alimentos + qty, 0, 1e6); },
        Math.min(capacity, need));
      route.lastProfitDay = roundS(-moved * costPerUnit / Math.max(1, days));
    } else if (route.kind === 'passageiros' && toColony) {
      const room = Math.max(0, toColony.housing - toColony.pop);
      wanted = room;
      moved = Math.min(capacity, room,
        toColony.satisfaction >= 45 ? capacity : capacity * 0.2);
      toColony.pop = roundS(toColony.pop + moved);
      route.lastProfitDay = roundS(-moved * costPerUnit * 2 / Math.max(1, days));
    } else if (route.kind === 'comunicacao') {
      moved = Math.min(capacity, capacity);
      route.lastProfitDay = roundS(-moved * costPerUnit * 0.3 / Math.max(1, days));
    }
    const transportCost = Math.min(Math.floor(state.coins),
      Math.round(moved * costPerUnit));
    state.coins -= transportCost;
    sp.finance.costs += transportCost;
    route.totalMoved += moved;
    route.totalCost += transportCost;
    route.bottleneck = wanted > capacity * 1.05 && moved >= capacity * 0.95;
  }

  // Delegação limitada: vende excedente processado dentro do teto diário.
  if (sp.delegation.enabled && sp.delegation.autoSell) {
    let budgetLeft = sp.delegation.maxDailySpend * days;
    for (const colony of sp.colonies) {
      if (budgetLeft <= 0) break;
      const surplus = Math.max(0, colony.stocks.processados - 50);
      const qty = Math.min(surplus, budgetLeft / 90);
      if (qty >= 1) {
        const result = spaceTrade(state,
          { colonyId: colony.id, direction: 'export', qty: Math.floor(qty) }, now);
        if (result.ok) budgetLeft -= result.total;
      }
    }
  }

  maybeSpaceEvent(state, sp, now, lines);
  spaceFactors(state, now);
  return lines;
}
export function spaceEmpireTick(state, dtMin, now) {
  if (dtMin <= 0 || !state.space) return [];
  const sp = ensureSpace(state, now);
  if (!sp.founded) return [];
  const elapsedHours = Math.floor((now - (sp.lastSpaceAt || now)) / 3600000);
  if (elapsedHours <= 0) return [];
  const hours = Math.min(24, elapsedHours);
  sp.lastSpaceAt = elapsedHours > 24 ? now : (sp.lastSpaceAt || now) + hours * 3600000;
  return stepSpaceHours(state, hours, now);
}
export function spaceOffline(state, offlineResult, now) {
  const sp = ensureSpace(state, now);
  if (!sp.founded || !offlineResult || offlineResult.elapsedMs <= 60000) return [];
  // Mesmo teto offline do jogo (8h) e mesma eficiência: effectiveMs já vem
  // limitado de computeOffline; aqui só aplicamos a eficiência padrão.
  const minutes = (offlineResult.effectiveMs / 60000) * 0.5;
  const lines = stepSpaceHours(state, minutes / 60, now);
  sp.lastSpaceAt = now;
  return lines.map((l) => `🚀 ${l}`);
}
// Exportado p/ testes de simulação longa/desempenho (passo agregado).
export function spaceStepHours(state, hours, now) {
  const sp = ensureSpace(state, now);
  const lines = stepSpaceHours(state, clampS(numS(hours), 0, 24 * 365), now);
  sp.lastSpaceAt = now;
  return lines;
}

// ---------- Métricas de conquistas + painel ----------
export function spaceMetric(state, metric) {
  const sp = state.space && state.space._v13 === 1 ? state.space : ensureSpace(state, state.lastTick || 0);
  switch (metric) {
    case 'spaceSatellites': return sp.counters.satellitesLaunched;
    case 'spaceMissions': return sp.counters.missionsDone;
    case 'spaceMoon': return (sp.explored.lua && sp.explored.lua.missions > 0) ? 1 : 0;
    case 'spaceColonies': return sp.colonies.length;
    case 'spaceRoutes': return sp.routes.length;
    case 'spaceStation': return sp.satellites.estacao || 0;
    case 'spaceMined': return Math.floor(sp.counters.minedTotal);
    case 'spaceTrade': return Math.floor(sp.counters.tradeVolume);
    case 'spaceMultiplanetary': return new Set(sp.colonies.map((c) => c.destId)).size;
    case 'spacePrestige': return Math.floor(sp.counters.prestige);
    default: return 0;
  }
}
export function spacePanel(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const gate = spaceUnlocked(state, now);
  const factors = spaceFactors(state, now);
  const colonies = sp.colonies.map((colony) => ({
    ...colony, stocks: { ...colony.stocks },
    dest: spaceDestination(colony.destId), stage: colonyStage(colony),
    needs: colonyNeeds(colony, state),
    reserveLeft: Math.floor(sp.mining[colony.destId].reserve),
  }));
  const tips = [];
  if (gate.ok && !sp.founded) {
    tips.push('🧠 Assistente: funde a agência espacial para administrar orçamento, missões e colônias.');
  }
  if (sp.founded && sp.colonies.some((c) => c.crisis)) {
    tips.push('🧠 Assistente: há colônia em escassez — rota de suprimentos ou missão de suprimentos resolve sem apagar nada.');
  }
  if (sp.founded && sp.routes.some((r) => r.bottleneck)) {
    tips.push('🧠 Assistente: rota com gargalo visível — amplie a capacidade ou abra rota paralela.');
  }
  if (sp.founded && !sp.tech.active && sp.tech.done.length < SPACE_TECHS.length) {
    tips.push('🧠 Assistente: nenhuma tecnologia espacial em andamento; a árvore destrava destinos e reduz custos.');
  }
  if (sp.founded && sp.agency.privateShare > 40) {
    tips.push('🧠 Assistente: investimento privado acima de 40% reduz satisfação colonial (trade-off).');
  }
  return {
    founded: sp.founded, gate, era: WORLD_ERAS[eraIndex(state)],
    agency: { ...sp.agency, facilities: { ...sp.agency.facilities } },
    staff: spaceStaff(sp), upkeepPerDay: spaceUpkeepPerDay(state, sp),
    tech: { done: [...sp.tech.done], active: sp.tech.active ? { ...sp.tech.active } : null,
      sciencePoints: Math.floor(state.world.science.points) },
    satellites: { ...sp.satellites }, factors,
    missions: sp.missions.map((m) => ({ ...m })),
    destinations: SPACE_DESTINATIONS.map((dest) => ({
      ...dest, gate: destinationGate(state, dest.id, now),
      colonyGate: destinationGate(state, dest.id, now, { forColony: true }),
      explored: sp.explored[dest.id] || { missions: 0, knowledge: 0, firstAt: 0 },
      reserveLeft: Math.floor(sp.mining[dest.id].reserve),
      colony: colonies.find((c) => c.destId === dest.id) || null,
    })),
    colonies,
    routes: sp.routes.map((r) => ({ ...r, distance: routeDistance(state, sp, r) })),
    contracts: sp.contracts.map((c) => ({ ...c })),
    governance: { ...sp.governance }, delegation: { ...sp.delegation },
    event: sp.events.pending
      ? { ...SPACE_EVENTS.find((e) => e.id === sp.events.pending.id),
          colonyId: sp.events.pending.colonyId, at: sp.events.pending.at }
      : null,
    counters: { ...sp.counters }, finance: { ...sp.finance },
    reports: [...sp.reports].reverse(), tips,
    populationTotal: Math.round(colonies.reduce((s, c) => s + c.pop, 0)),
    legacyStages: [...(state.world.space.done || [])],
    scienceProjects: RESEARCH_PROJECTS.filter((p) => p.area === 'espaco')
      .map((p) => ({ id: p.id, name: p.name,
        done: state.world.science.done.includes(p.id) })),
  };
}
