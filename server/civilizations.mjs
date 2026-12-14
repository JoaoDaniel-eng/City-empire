// City Empire — Fase 15: civilizações autônomas e IA avançada (servidor).
//
// Evolui as 6 civilizações simuladas EXISTENTES do mundo vivo (Fase 10,
// mesmos ids/nomes/capitais — nada duplicado): identidade visual com
// bandeira gerada por código, história, cultura, governo com lideranças,
// população, cidades, territórios, colônias planetárias, economia com
// tesouro/estoques/impostos/dívida/contratos/investimentos, sociedade
// agregada, diplomacia por reputação/interesses/histórico, objetivos
// estratégicos adaptáveis e cronologia só de eventos reais da simulação.
//
// Princípios inegociáveis:
//  - IA 100% determinística por regras (RNG semeado por seed+dia+civ),
//    sem API externa, sem custo; simulação AGREGADA por ciclos/prioridade
//    (decisão semanal escalonada, diplomacia mensal) — nunca indivíduo a
//    indivíduo;
//  - mesmas regras-base para todas as civilizações (CIV_BASE_RULES) e
//    nenhum recurso ilimitado: construir/investir/colonizar debita
//    tesouro e estoques reais; dívida tem juros e teto; ajuda e
//    contratos TRANSFEREM (conservação), nunca criam do nada;
//  - civilizações são SIMULADAS e rotuladas (simulated: true) — com
//    ~zero jogadores reais, nunca fingimos comunidade;
//  - conflitos são abstratos (embargo/disputa comercial), sem destruição
//    de cidades nem roubo de progresso;
//  - interação do jogador é autoritativa: propostas avaliadas por regras
//    (personalidade/reputação/interesses), projetos conjuntos com escrow
//    dos dois lados (cidade sincronizada validada × tesouro da civ),
//    idempotência com fingerprint e mutex+transação (mesmo padrão das
//    Fases 11–14). O estado das civs vive no world_state (mundo vivo);
//    relações/propostas/projetos do jogador vivem nas tabelas civ_*
//    (migração v11 apenas aditiva).
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

// ---------- catálogos orientados a dados ----------
export const CIV_PERSONALITIES = {
  comercial: { id: 'comercial', name: 'Comercial', emoji: '⚓',
    desc: 'Prioriza rotas, contratos e tratados comerciais; impostos baixos p/ atrair comércio.',
    weights: { trade: 1.6, industry: 0.9, science: 0.8, expansion: 0.9, diplomacy: 1.3, environment: 0.8, technology: 0.9, isolation: 0.2 },
    taxBias: -0.03, openness: 0.9, risk: 0.55 },
  industrial: { id: 'industrial', name: 'Industrial', emoji: '🏭',
    desc: 'Prioriza indústria, infraestrutura e estoques; aceita poluição maior.',
    weights: { trade: 1.0, industry: 1.7, science: 0.9, expansion: 1.0, diplomacy: 0.8, environment: 0.5, technology: 1.0, isolation: 0.4 },
    taxBias: 0.01, openness: 0.6, risk: 0.6 },
  cientifica: { id: 'cientifica', name: 'Científica', emoji: '🔬',
    desc: 'Prioriza ciência, educação e cooperação científica.',
    weights: { trade: 0.9, industry: 0.8, science: 1.8, expansion: 0.8, diplomacy: 1.1, environment: 1.0, technology: 1.4, isolation: 0.3 },
    taxBias: 0.02, openness: 0.85, risk: 0.45 },
  expansionista: { id: 'expansionista', name: 'Expansionista', emoji: '🧭',
    desc: 'Prioriza novas cidades, territórios e colônias planetárias.',
    weights: { trade: 1.0, industry: 1.1, science: 0.9, expansion: 1.9, diplomacy: 0.7, environment: 0.6, technology: 1.1, isolation: 0.5 },
    taxBias: 0.02, openness: 0.55, risk: 0.8 },
  diplomatica: { id: 'diplomatica', name: 'Diplomática', emoji: '🕊️',
    desc: 'Prioriza alianças, organizações internacionais e mediação.',
    weights: { trade: 1.2, industry: 0.8, science: 1.0, expansion: 0.6, diplomacy: 1.9, environment: 1.0, technology: 0.9, isolation: 0.1 },
    taxBias: 0, openness: 1, risk: 0.35 },
  ambientalista: { id: 'ambientalista', name: 'Ambientalista', emoji: '🌿',
    desc: 'Prioriza ambiente, qualidade de vida e tratados ambientais.',
    weights: { trade: 0.8, industry: 0.6, science: 1.1, expansion: 0.5, diplomacy: 1.2, environment: 1.9, technology: 1.0, isolation: 0.4 },
    taxBias: 0.01, openness: 0.8, risk: 0.3 },
  tecnologica: { id: 'tecnologica', name: 'Tecnológica', emoji: '🤖',
    desc: 'Prioriza tecnologia, automação e colônias avançadas.',
    weights: { trade: 1.1, industry: 1.2, science: 1.4, expansion: 1.1, diplomacy: 0.8, environment: 0.9, technology: 1.9, isolation: 0.5 },
    taxBias: 0.01, openness: 0.65, risk: 0.65 },
  isolacionista: { id: 'isolacionista', name: 'Isolacionista', emoji: '🏔️',
    desc: 'Prioriza autonomia e estoques próprios; reluta em tratados.',
    weights: { trade: 0.5, industry: 1.0, science: 0.9, expansion: 0.7, diplomacy: 0.3, environment: 1.0, technology: 0.9, isolation: 1.9 },
    taxBias: 0.03, openness: 0.15, risk: 0.25 },
  equilibrada: { id: 'equilibrada', name: 'Equilibrada', emoji: '⚖️',
    desc: 'Equilibra economia, sociedade, ciência e diplomacia.',
    weights: { trade: 1, industry: 1, science: 1, expansion: 1, diplomacy: 1, environment: 1, technology: 1, isolation: 0.5 },
    taxBias: 0, openness: 0.7, risk: 0.5 },
};
// Identidade das 6 civilizações existentes (mesmos ids da Fase 9/10) +
// personalidade da Fase 15. Bandeira: cores/padrão/símbolo gerados por
// código na UI a partir destes dados (nenhum asset externo).
export const CIV_IDENTITY = {
  vila_ferro: { personality: 'industrial', colors: ['#e8590c', '#343a40', '#ffd43b'],
    flagPattern: 'faixas_horizontais', symbol: '⚒️',
    history: 'Nasceu de vilas de mineiros que se uniram para negociar o preço do ferro; hoje suas forjas abastecem meio continente.',
    cultureTraits: ['mutirões', 'festas do ferro', 'orgulho operário'], language: 'Férrico',
    currency: { name: 'Ferro', symbol: '⛓️' }, territoryKm2: 412000 },
  porto_claro: { personality: 'comercial', colors: ['#1971c2', '#ffffff', '#ffd43b'],
    flagPattern: 'faixas_verticais', symbol: '⚓',
    history: 'Mercadores de três portos assinaram um pacto de livre comércio que virou uma civilização de feiras e navios.',
    cultureTraits: ['feiras livres', 'regatas', 'hospitalidade portuária'], language: 'Marítimo',
    currency: { name: 'Concha', symbol: '🐚' }, territoryKm2: 268000 },
  vale_verde: { personality: 'ambientalista', colors: ['#2b8a3e', '#d3f9d8', '#1971c2'],
    flagPattern: 'circulo_central', symbol: '🌿',
    history: 'Um reino que trocou exércitos por guardas florestais; sua lei mais antiga protege cada nascente do vale.',
    cultureTraits: ['festivais da colheita', 'guarda florestal', 'culinária do vale'], language: 'Língua do Vale',
    currency: { name: 'Folha', symbol: '🍃' }, territoryKm2: 355000 },
  nova_tecnica: { personality: 'cientifica', colors: ['#7048e8', '#212529', '#66d9e8'],
    flagPattern: 'diagonal', symbol: '🔬',
    history: 'Fundada por engenheiros e professores que decidiram governar por evidências; publica tudo o que descobre.',
    cultureTraits: ['bibliotecas abertas', 'feiras de ciência', 'debates públicos'], language: 'Técnico Comum',
    currency: { name: 'Bit', symbol: '💠' }, territoryKm2: 301000 },
  alto_serra: { personality: 'isolacionista', colors: ['#a61e4d', '#f8f0fc', '#868e96'],
    flagPattern: 'triangulo', symbol: '🏔️',
    history: 'Clãs serranos unificados por um festival de inverno; recebem visitantes há séculos sem perder os costumes.',
    cultureTraits: ['festival de inverno', 'culinária serrana', 'trilhas antigas'], language: 'Serrano',
    currency: { name: 'Serra', symbol: '🏔️' }, territoryKm2: 229000 },
  ilhas_livres: { personality: 'diplomatica', colors: ['#0ca678', '#fff3bf', '#1971c2'],
    flagPattern: 'faixas_horizontais', symbol: '🕊️',
    history: 'Ilhas que recusaram reis e criaram assembleias de praia; vivem de pesca, turismo e acordos bem negociados.',
    cultureTraits: ['assembleias de praia', 'esporte náutico', 'pontes entre ilhas'], language: 'Insular',
    currency: { name: 'Brisa', symbol: '🌬️' }, territoryKm2: 94000 },
};
const GENERATED_PERSONALITIES = ['comercial', 'industrial', 'cientifica',
  'expansionista', 'diplomatica', 'ambientalista', 'tecnologica',
  'isolacionista', 'equilibrada'];
const FLAG_PATTERNS = ['faixas_horizontais', 'faixas_verticais',
  'circulo_central', 'diagonal', 'triangulo'];
const FLAG_SYMBOLS = ['⭐', '🌙', '☀️', '🌊', '🌲', '⚙️', '🕊️', '🔥'];
const FLAG_COLORS = [['#1971c2', '#ffffff', '#e03131'], ['#2b8a3e', '#fff3bf', '#1971c2'],
  ['#7048e8', '#f8f0fc', '#ffd43b'], ['#e8590c', '#212529', '#ffffff'],
  ['#0ca678', '#e6fcf5', '#a61e4d'], ['#a61e4d', '#ffffff', '#343a40']];

// Mesmas regras-base para TODAS as civilizações (e comparáveis às do
// jogador: imposto sobre atividade, manutenção, estoque finito, dívida
// com juros). Personalidade muda PRIORIDADES, nunca multiplicador
// escondido de produção.
export const CIV_BASE_RULES = {
  taxRateBase: 0.14, taxRateMin: 0.06, taxRateMax: 0.28,
  treasuryCap: 50_000_000, debtCap: 20_000_000, debtInterestDaily: 0.0004,
  stockCap: 600_000, reserveShare: 0.18, // reserva intocável p/ investir
  maxColoniesPerCiv: 4, colonyMinTechnology: 72, colonyCostCoins: 900_000,
  maxCitiesPerCiv: 6, cityCostCoins: 450_000,
  decisionEveryDays: 7, diplomacyEveryDays: 30, seriesEveryDays: 30,
  seriesCap: 36, decisionsCap: 12, contractsCap: 8,
};
export const CIV_GOAL_KINDS = {
  lideranca_economica: { name: 'Liderança econômica', emoji: '💰' },
  setor_tecnologico: { name: 'Dominar um setor tecnológico', emoji: '💠' },
  colonizar: { name: 'Colonizar novos mundos', emoji: '🪐' },
  megaprojeto: { name: 'Concluir um megaprojeto', emoji: '🏗️' },
  influencia_diplomatica: { name: 'Influência diplomática', emoji: '🕊️' },
  qualidade_de_vida: { name: 'Qualidade de vida exemplar', emoji: '🌿' },
  recuperacao: { name: 'Recuperação e estabilidade', emoji: '🛟' },
};
export const CIV_PROPOSAL_KINDS = {
  alianca: 'Aliança', tratado_comercial: 'Tratado comercial',
  cooperacao_cientifica: 'Cooperação científica',
  acordo_ambiental: 'Acordo ambiental',
  solicitar_ajuda: 'Solicitar ajuda (moedas)',
  oferecer_ajuda: 'Oferecer ajuda (moedas)',
  organizacao: 'Organização internacional (adesão conjunta)',
  romper_tratado: 'Romper tratado',
};
export const CIV_JOINT_KINDS = {
  infraestrutura: 'Infraestrutura conjunta',
  pesquisa: 'Pesquisa conjunta',
  megaprojeto: 'Megaprojeto conjunto',
  colonizacao: 'Colonização conjunta',
  ambiente: 'Restauração ambiental conjunta',
  comercio: 'Corredor comercial conjunto',
};
const LEADER_ROLES = [
  ['lider', 'Líder de governo'], ['ministro_economia', 'Ministro(a) da Economia'],
  ['ministro_ciencia', 'Ministro(a) da Ciência'], ['diplomata', 'Diplomata-chefe'],
  ['administrador', 'Administrador(a) geral'], ['empresario', 'Representante empresarial'],
  ['representante_regional', 'Representante regional'],
];
const FIRST_NAMES = ['Ana', 'Beto', 'Cida', 'Davi', 'Elisa', 'Fábio', 'Gabi',
  'Heitor', 'Íris', 'Jorge', 'Kira', 'Léo', 'Marta', 'Nilo', 'Olga', 'Paulo',
  'Rita', 'Saulo', 'Tina', 'Ulisses', 'Vera', 'Wagner', 'Xênia', 'Yuri', 'Zara'];
const LAST_NAMES = ['Almeida', 'Barros', 'Costa', 'Dias', 'Esteves', 'Freitas',
  'Gomes', 'Henriques', 'Iglesias', 'Jardim', 'Klein', 'Lopes', 'Moura',
  'Nogueira', 'Oliveira', 'Pinto', 'Queiroz', 'Ramos', 'Serra', 'Teixeira'];
const COMMODITY_IDS = ['alimentos', 'energia', 'materias_primas',
  'industriais', 'tecnologicos', 'estrategicos'];

// ---------- utilidades determinísticas ----------
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round2 = (v) => Math.round(v * 100) / 100;
const num = (v, fallback = 0) => (Number.isFinite(Number(v)) ? Number(v) : fallback);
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
export const personalityOf = (civ) => CIV_PERSONALITIES[civ.personality]
  || CIV_PERSONALITIES.equilibrada;

function leaderName(seed, civId, role, term) {
  const rng = rngFor(seed, term, `leader|${civId}|${role}`);
  return `${FIRST_NAMES[Math.floor(rng() * FIRST_NAMES.length)]} `
    + `${LAST_NAMES[Math.floor(rng() * LAST_NAMES.length)]}`;
}
function makeLeaders(seed, civ, day, term) {
  return LEADER_ROLES.map(([role, title]) => ({
    role, title, name: leaderName(seed, civ.id, role, term),
    sinceDay: day, term,
  }));
}
function goalProgress(state, civ) {
  const goal = civ.goal;
  if (!goal) return 0;
  const maxEconomy = Math.max(...state.civilizations.map((c) => c.economy), 1);
  const treaties = state.relations
    .filter((r) => r.a === civ.id || r.b === civ.id)
    .reduce((s, r) => s + r.treaties.length, 0);
  switch (goal.kind) {
    case 'lideranca_economica':
      return clamp(Math.min(civ.economy / Math.max(1, goal.target || 68),
        civ.economy / Math.max(1, maxEconomy)) * 100, 0, 100);
    case 'setor_tecnologico':
      return clamp(civ.technology / Math.max(1, goal.target || 80) * 100, 0, 100);
    case 'colonizar':
      return clamp((civ.colonies.length + 1) / (goal.target || 2) * 100, 0, 100);
    case 'megaprojeto':
      return clamp(civ.megaproject ? civ.megaproject.progressPct : 0, 0, 100);
    case 'influencia_diplomatica':
      return clamp(treaties / Math.max(1, goal.target || 6) * 100, 0, 100);
    case 'qualidade_de_vida': return clamp(civ.society.qol / Math.max(1, goal.target || 72) * 100, 0, 100);
    case 'recuperacao':
      return clamp((civ.crisis ? 25 : 62) + civ.approval * 0.55
        + (civ.debt <= 0 ? 8 : -12), 0, 100);
    default: return 0;
  }
}
function chooseGoal(state, civ, rng) {
  const p = personalityOf(civ);
  const options = [
    ['lideranca_economica', p.weights.trade + p.weights.industry],
    ['setor_tecnologico', p.weights.technology + p.weights.science],
    ['colonizar', p.weights.expansion + (civ.technology >= 60 ? 0.8 : -0.6)],
    ['megaprojeto', p.weights.industry + p.weights.expansion * 0.6],
    ['influencia_diplomatica', p.weights.diplomacy * 1.4],
    ['qualidade_de_vida', p.weights.environment + (civ.society.qol < 55 ? 0.9 : 0)],
  ].filter(([kind]) => kind !== (civ.goal && civ.goal.kind));
  options.sort((a, b) => (b[1] + rng() * 0.35) - (a[1] + rng() * 0.35));
  const kind = options[0][0];
  return { kind, name: CIV_GOAL_KINDS[kind].name, emoji: CIV_GOAL_KINDS[kind].emoji,
    startedDay: state.day, target: kind === 'colonizar'
      ? Math.min(CIV_BASE_RULES.maxColoniesPerCiv, civ.colonies.length + 2)
      : kind === 'influencia_diplomatica' ? 5
        : kind === 'lideranca_economica' ? 68
          : kind === 'setor_tecnologico' ? 80
            : kind === 'qualidade_de_vida' ? 72 : 85,
    progressPct: 0, adapted: false, completedCount: civ.goal
      ? (civ.goal.completedCount || 0) : 0 };
}

// ---------- migração aditiva do estado do mundo ----------
export function ensureCivilizationState(state) {
  if (!state || !Array.isArray(state.civilizations)) return state;
  state.civilizations.forEach((civ, index) => {
    const identity = CIV_IDENTITY[civ.id] || null;
    const rng = rngFor(state.seed || 'city-empire-world', 0, `civ15|${civ.id}`);
    if (!CIV_PERSONALITIES[civ.personality]) {
      civ.personality = identity ? identity.personality
        : GENERATED_PERSONALITIES[index % GENERATED_PERSONALITIES.length];
    }
    const p = personalityOf(civ);
    civ.personalityName = p.name;
    civ.flag = civ.flag && Array.isArray(civ.flag.colors) ? civ.flag : {
      colors: identity ? identity.colors : FLAG_COLORS[index % FLAG_COLORS.length],
      pattern: identity ? identity.flagPattern
        : FLAG_PATTERNS[index % FLAG_PATTERNS.length],
      symbol: identity ? identity.symbol : FLAG_SYMBOLS[index % FLAG_SYMBOLS.length],
    };
    civ.historyText = civ.historyText || (identity ? identity.history
      : `${civ.name} cresceu ao redor de ${civ.capital} e entrou para a história do mundo vivo.`);
    civ.cultureTraits = Array.isArray(civ.cultureTraits) && civ.cultureTraits.length
      ? civ.cultureTraits : (identity ? identity.cultureTraits : ['festivais locais', 'artesanato']);
    civ.language = civ.language || (identity ? identity.language : 'Aurorano');
    civ.currency = civ.currency || (identity ? identity.currency
      : { name: 'Moeda local', symbol: '🪙' });
    civ.territory = civ.territory && typeof civ.territory === 'object' ? civ.territory : {
      region: civ.region, continent: civ.continent,
      areaKm2: identity ? identity.territoryKm2 : 150000 + Math.floor(rng() * 250000),
    };
    civ.treasury = clamp(num(civ.treasury,
      Math.round(civ.population * (0.35 + civ.economy / 100))), 0, CIV_BASE_RULES.treasuryCap);
    civ.debt = clamp(num(civ.debt), 0, CIV_BASE_RULES.debtCap);
    civ.taxRate = clamp(num(civ.taxRate, CIV_BASE_RULES.taxRateBase + p.taxBias),
      CIV_BASE_RULES.taxRateMin, CIV_BASE_RULES.taxRateMax);
    civ.stocks = civ.stocks && typeof civ.stocks === 'object' ? civ.stocks : {};
    for (const id of COMMODITY_IDS) {
      civ.stocks[id] = clamp(num(civ.stocks[id],
        Math.round(civ.population / 1000 * (2 + rng() * 6))),
      0, CIV_BASE_RULES.stockCap);
    }
    civ.society = civ.society && typeof civ.society === 'object' ? civ.society : {};
    const socDefaults = {
      employment: clamp(52 + civ.economy * 0.35, 5, 97),
      education: clamp(30 + civ.culture * 0.55, 0, 100),
      health: clamp(35 + civ.infrastructure * 0.5, 0, 100),
      inequality: clamp(58 - civ.culture * 0.25, 5, 95),
      migrationNet: 0,
    };
    for (const [k, v] of Object.entries(socDefaults)) {
      civ.society[k] = clamp(num(civ.society[k], v), k === 'migrationNet' ? -100000 : 0, 100);
    }
    civ.society.unemployment = clamp(100 - civ.society.employment, 0, 100);
    civ.society.satisfaction = clamp(num(civ.society.satisfaction, civ.approval), 0, 100);
    civ.society.qol = clamp(num(civ.society.qol,
      (civ.society.education + civ.society.health + civ.approval) / 3), 0, 100);
    civ.society.socialDev = clamp(num(civ.society.socialDev,
      (civ.society.qol + civ.culture) / 2), 0, 100);
    civ.colonies = (Array.isArray(civ.colonies) ? civ.colonies : [])
      .slice(0, CIV_BASE_RULES.maxColoniesPerCiv);
    civ.contracts = (Array.isArray(civ.contracts) ? civ.contracts : [])
      .slice(-CIV_BASE_RULES.contractsCap);
    civ.investments = Array.isArray(civ.investments) ? civ.investments.slice(-8) : [];
    civ.megaproject = civ.megaproject && typeof civ.megaproject === 'object'
      ? civ.megaproject : null;
    civ.reputation = clamp(num(civ.reputation, 50 + (p.openness - 0.5) * 20), 0, 100);
    civ.leaderTerm = Math.max(0, Math.floor(num(civ.leaderTerm)));
    if (!Array.isArray(civ.leaders) || civ.leaders.length !== LEADER_ROLES.length) {
      civ.leaders = makeLeaders(state.seed || 'city-empire-world', civ,
        Math.max(0, state.day || 0), civ.leaderTerm);
    }
    civ.lastReformDay = Math.floor(num(civ.lastReformDay, -10000));
    civ.lastDecisionDay = Math.floor(num(civ.lastDecisionDay, -10000));
    civ.decisions = (Array.isArray(civ.decisions) ? civ.decisions : [])
      .slice(-CIV_BASE_RULES.decisionsCap);
    civ.series = (Array.isArray(civ.series) ? civ.series : [])
      .slice(-CIV_BASE_RULES.seriesCap);
    if (!civ.goal || !CIV_GOAL_KINDS[civ.goal.kind]) {
      civ.goal = chooseGoal(state, civ, rng);
    }
    civ.goal.progressPct = round2(goalProgress(state, civ));
    civ.simulated = true;
  });
  return state;
}

function recordDecision(civ, day, kind, detail) {
  civ.decisions.push({ day, kind, detail: String(detail).slice(0, 240) });
  if (civ.decisions.length > CIV_BASE_RULES.decisionsCap) {
    civ.decisions.splice(0, civ.decisions.length - CIV_BASE_RULES.decisionsCap);
  }
}

// Gasto com limites reais: nunca abaixo da reserva (exceto crise), nunca
// mais que o tesouro. Devolve quanto foi efetivamente gasto.
function spend(civ, amount, { allowReserve = false } = {}) {
  const reserve = allowReserve ? 0 : civ.treasury * CIV_BASE_RULES.reserveShare;
  const available = Math.max(0, civ.treasury - reserve);
  const paid = Math.min(Math.max(0, Math.floor(amount)), Math.floor(available));
  civ.treasury -= paid;
  return paid;
}

// ---------- decisão semanal agregada (prioridade) ----------
// Prioridade: crise > dívida > escassez > objetivo/personalidade.
// Todas as ações debitam tesouro/estoques reais (sem vantagem injusta).
function weeklyDecision(state, civ, history, rng) {
  const day = state.day;
  const p = personalityOf(civ);
  const cities = state.cities.filter((c) => c.civId === civ.id);
  const pushHist = (category, title, body) => history.push({
    day, category, region: civ.region, civId: civ.id, title, body });

  if (civ.crisis) {
    const paid = spend(civ, civ.population * 0.02, { allowReserve: true });
    civ.society.health = clamp(civ.society.health + 0.4, 0, 100);
    recordDecision(civ, day, 'crise',
      `Resposta à crise ${civ.crisis.kind}: 🪙 ${paid.toLocaleString('pt-BR')} do tesouro em ajuda e recuperação.`);
    return;
  }
  if (civ.debt > civ.treasury * 0.8 && civ.debt > 10000) {
    const paid = spend(civ, Math.min(civ.debt, civ.treasury * 0.35),
      { allowReserve: true });
    civ.debt = Math.max(0, civ.debt - paid);
    // Reforma fiscal: imposto sobe um pouco, com custo de aprovação.
    civ.taxRate = clamp(civ.taxRate + 0.01, CIV_BASE_RULES.taxRateMin,
      CIV_BASE_RULES.taxRateMax);
    civ.approval = clamp(civ.approval - 0.6, 0, 100);
    recordDecision(civ, day, 'divida',
      `Amortização de dívida (🪙 ${paid.toLocaleString('pt-BR')}) e ajuste fiscal; imposto agora ${(civ.taxRate * 100).toFixed(0)}%.`);
    return;
  }
  const foodNeed = civ.population / 1000 * 2.5;
  if (civ.stocks.alimentos < foodNeed) {
    // Contrato de importação: compra de quem tem excedente, pagando de
    // verdade (transferência de estoque e moedas entre civs).
    const seller = state.civilizations
      .filter((o) => o.id !== civ.id && o.stocks.alimentos > o.population / 1000 * 8)
      .sort((a, b) => b.stocks.alimentos - a.stocks.alimentos)[0];
    const price = state.markets.alimentos.price;
    if (seller) {
      const qty = Math.min(Math.floor(foodNeed - civ.stocks.alimentos),
        Math.floor(seller.stocks.alimentos * 0.2),
        Math.floor(civ.treasury / Math.max(1, price)));
      if (qty > 0) {
        const cost = Math.floor(qty * price);
        civ.treasury -= cost; seller.treasury = clamp(seller.treasury + cost,
          0, CIV_BASE_RULES.treasuryCap);
        civ.stocks.alimentos += qty; seller.stocks.alimentos -= qty;
        civ.contracts.push({ day, kind: 'importacao_alimentos',
          counterparty: seller.id, qty, coins: cost });
        civ.contracts = civ.contracts.slice(-CIV_BASE_RULES.contractsCap);
        recordDecision(civ, day, 'contrato',
          `Importou ${qty.toLocaleString('pt-BR')} de alimentos de ${seller.name} por 🪙 ${cost.toLocaleString('pt-BR')}.`);
        return;
      }
    }
    recordDecision(civ, day, 'escassez',
      'Estoque de alimentos baixo sem vendedor com excedente; racionamento e plantio emergencial.');
    civ.resources = clamp(civ.resources + 0.3, 0, 100);
    return;
  }

  // Investimento guiado por personalidade + objetivo + maior déficit.
  const w = p.weights;
  const scores = [
    ['infraestrutura', w.industry * (100 - civ.infrastructure) / 50
      + (civ.goal.kind === 'megaprojeto' ? 0.7 : 0)],
    ['industria', w.industry * (100 - civ.economy) / 50],
    ['ciencia', (w.science + w.technology) / 2 * (100 - civ.technology) / 50
      + (civ.goal.kind === 'setor_tecnologico' ? 0.8 : 0)],
    ['educacao_saude', (w.environment + 0.7) * (100 - civ.society.qol) / 55
      + (civ.goal.kind === 'qualidade_de_vida' ? 0.8 : 0)],
    ['cultura', (100 - civ.culture) / 70 + w.diplomacy * 0.3],
    ['comercio', w.trade * (100 - civ.trade) / 50
      + (civ.goal.kind === 'lideranca_economica' ? 0.6 : 0)],
    ['ambiente', w.environment * (100 - state.environment.vegetation) / 60],
    ['expansao', w.expansion * (cities.length < CIV_BASE_RULES.maxCitiesPerCiv ? 1.15 : 0)
      + (civ.goal.kind === 'colonizar' ? 0.5 : 0)
      + (civ.treasury > 6000000 ? 0.55 : 0)],
    ['colonia', (w.expansion + w.technology) / 2
      * (civ.technology >= CIV_BASE_RULES.colonyMinTechnology
        && civ.colonies.length < CIV_BASE_RULES.maxColoniesPerCiv ? 1.5 : 0)
      + (civ.goal.kind === 'colonizar' ? 0.7 : 0)
      + (civ.treasury > 6000000 ? 0.4 : 0)],
  ].sort((a, b) => (b[1] + rng() * 0.15) - (a[1] + rng() * 0.15));
  const action = scores[0][0];
  // Orçamento semanal limitado pelo excedente real (não drena o tesouro
  // nem impede poupança p/ cidade/colônia/megaprojeto).
  const budget = Math.min(civ.treasury * 0.035,
    Math.max(0, civ.lastNetDaily || 0) * 9 + civ.treasury * 0.008)
    * (0.7 + p.risk * 0.6);

  if (action === 'colonia' && civ.treasury > CIV_BASE_RULES.colonyCostCoins * 1.15
      && civ.stocks.estrategicos >= 2000) {
    const paid = spend(civ, CIV_BASE_RULES.colonyCostCoins);
    if (paid >= CIV_BASE_RULES.colonyCostCoins * 0.99) {
      civ.stocks.estrategicos -= 2000;
      const names = ['Nova Serena', 'Porto Longínquo', 'Aurora Menor',
        'Vale das Estrelas', 'Farol Distante'];
      const colony = { name: `${names[civ.colonies.length % names.length]} (${civ.capital})`,
        foundedDay: day, population: 12000, development: 18,
        system: ['Auriga (fictício)', 'Kepler Serena (fictício)',
          'Vega Fictícia (fictício)', 'Nuvem de Ícaro (fictício)'][civ.colonies.length % 4] };
      civ.colonies.push(colony);
      recordDecision(civ, day, 'colonia',
        `Fundou a colônia planetária ${colony.name} (custo real do tesouro + recursos estratégicos).`);
      pushHist('colonizacao', `${civ.name} funda colônia planetária`,
        `${colony.name} nasce em ${colony.system}, financiada pelo tesouro de ${civ.capital}.`);
      return;
    }
    civ.treasury += paid; // não alcançou o custo: devolve, nada fingido
  }
  if (action === 'expansao' && cities.length < CIV_BASE_RULES.maxCitiesPerCiv
      && civ.population > 700000 && civ.treasury > CIV_BASE_RULES.cityCostCoins * 1.2) {
    const paid = spend(civ, CIV_BASE_RULES.cityCostCoins);
    if (paid >= CIV_BASE_RULES.cityCostCoins * 0.99) {
      const suffixes = ['Nova', 'Alta', 'do Rio', 'das Pontes', 'Serena', 'do Vale'];
      const name = `${civ.capital.split(' ').pop()} ${suffixes[cities.length % suffixes.length]}`;
      state.cities.push({ id: `${civ.id}:${cities.length}`, civId: civ.id,
        name, population: Math.round(civ.population * 0.06),
        development: clamp(civ.infrastructure - 12, 5, 100),
        infrastructure: clamp(civ.infrastructure - 15, 5, 100),
        problems: [], crisis: null, recovery: 0, level: 2 });
      civ.territory.areaKm2 = Math.round(civ.territory.areaKm2 * 1.04);
      recordDecision(civ, day, 'expansao',
        `Fundou a cidade ${name} com recursos do tesouro; território ampliado.`);
      pushHist('sociedade', `${civ.name} funda ${name}`,
        `Nova cidade de ${civ.name} (simulada) cresce a partir de ${civ.capital}.`);
      return;
    }
    civ.treasury += paid;
  }
  const paid = spend(civ, budget);
  if (paid <= 0) {
    recordDecision(civ, day, 'austeridade',
      'Tesouro na reserva: investimento adiado (sem recursos ilimitados).');
    return;
  }
  const effect = clamp(paid / Math.max(1, civ.population) * 2.2, 0.05, 1.4);
  const labels = {
    infraestrutura: () => { civ.infrastructure = clamp(civ.infrastructure + effect, 0, 100); },
    industria: () => { civ.economy = clamp(civ.economy + effect * 0.8, 5, 100);
      civ.stocks.industriais = clamp(civ.stocks.industriais + paid / 40, 0, CIV_BASE_RULES.stockCap); },
    ciencia: () => { civ.technology = clamp(civ.technology + effect * 0.7, 0, 100);
      civ.society.education = clamp(civ.society.education + effect * 0.4, 0, 100); },
    educacao_saude: () => { civ.society.education = clamp(civ.society.education + effect, 0, 100);
      civ.society.health = clamp(civ.society.health + effect, 0, 100); },
    cultura: () => { civ.culture = clamp(civ.culture + effect, 0, 100); },
    comercio: () => { civ.trade = clamp(civ.trade + effect, 0, 100); },
    ambiente: () => { civ.resources = clamp(civ.resources + effect * 0.8, 0, 100);
      state.environment.vegetation = clamp(state.environment.vegetation + effect * 0.15, 0, 100); },
    expansao: () => { civ.infrastructure = clamp(civ.infrastructure + effect * 0.6, 0, 100); },
    colonia: () => { civ.technology = clamp(civ.technology + effect * 0.5, 0, 100); },
  };
  (labels[action] || labels.infraestrutura)();
  civ.investments.push({ day, kind: action, coins: paid });
  civ.investments = civ.investments.slice(-8);
  // Megaprojeto da civ avança com investimento real quando é o objetivo.
  if (civ.goal.kind === 'megaprojeto') {
    if (!civ.megaproject || civ.megaproject.progressPct >= 100) {
      civ.megaproject = { name: `Megaprojeto de ${civ.capital}`,
        progressPct: 0, investedCoins: 0, startedDay: day };
    }
    civ.megaproject.investedCoins += paid;
    civ.megaproject.progressPct = clamp(
      civ.megaproject.investedCoins / 3_000_000 * 100, 0, 100);
    if (civ.megaproject.progressPct >= 100) {
      pushHist('projeto', `${civ.name} conclui megaprojeto`,
        `${civ.megaproject.name} foi concluído com investimento real do tesouro ao longo do tempo.`);
      civ.reputation = clamp(civ.reputation + 3, 0, 100);
    }
  }
  recordDecision(civ, day, 'investimento',
    `Investiu 🪙 ${paid.toLocaleString('pt-BR')} em ${action} (personalidade ${p.name.toLowerCase()}).`);
}

// ---------- diplomacia mensal entre civs ----------
// Propostas avaliadas por reputação/interesses/histórico/personalidade.
// Só mudanças reais geram cronologia. Ajuda transfere moedas de verdade.
function monthlyDiplomacy(state, history, rng) {
  const day = state.day;
  const byId = new Map(state.civilizations.map((c) => [c.id, c]));
  for (const rel of state.relations) {
    const a = byId.get(rel.a); const b = byId.get(rel.b);
    if (!a || !b) continue;
    const pa = personalityOf(a); const pb = personalityOf(b);
    const openness = (pa.openness + pb.openness) / 2;
    const roll = rng();
    const pushHist = (title, body) => history.push({ day, category: 'diplomacia',
      region: a.region, civId: a.id, title, body });
    // Ajuda em crise: quem pode, ajuda (transferência real).
    const needy = a.crisis && b.treasury > 400000 ? a
      : b.crisis && a.treasury > 400000 ? b : null;
    if (needy && roll < 0.5 * openness + 0.2) {
      const donor = needy === a ? b : a;
      const amount = Math.min(Math.floor(donor.treasury * 0.03), 120000);
      if (amount > 0) {
        donor.treasury -= amount;
        needy.treasury = clamp(needy.treasury + amount, 0, CIV_BASE_RULES.treasuryCap);
        donor.reputation = clamp(donor.reputation + 2, 0, 100);
        rel.score = clamp(rel.score + 4, -100, 100);
        recordDecision(donor, day, 'ajuda',
          `Enviou 🪙 ${amount.toLocaleString('pt-BR')} de ajuda a ${needy.name} em crise.`);
        pushHist(`${donor.name} ajuda ${needy.name}`,
          `Ajuda financeira real do tesouro de ${donor.capital} durante a crise.`);
        continue;
      }
    }
    if (rel.score >= 45 && !rel.treaties.includes('cientifico')
        && (pa.weights.science + pb.weights.science) > 2.2 && roll < openness) {
      rel.treaties.push('cientifico');
      a.technology = clamp(a.technology + 0.3, 0, 100);
      b.technology = clamp(b.technology + 0.3, 0, 100);
      pushHist(`Cooperação científica: ${a.name} × ${b.name}`,
        'Laboratórios abertos e pesquisa conjunta entre as duas civilizações simuladas.');
    } else if (rel.score >= 40 && !rel.treaties.includes('ambiental')
        && (pa.weights.environment + pb.weights.environment) > 2.4 && roll < openness) {
      rel.treaties.push('ambiental');
      pushHist(`Acordo ambiental: ${a.name} × ${b.name}`,
        'Proteção conjunta de rios, florestas e clima.');
    } else if (rel.score >= 60 && !rel.treaties.includes('organizacao')
        && (pa.weights.diplomacy + pb.weights.diplomacy) > 2.4 && roll < openness) {
      rel.treaties.push('organizacao');
      pushHist(`${a.name} e ${b.name} reforçam organização internacional`,
        'As duas civilizações simuladas atuam juntas na organização internacional do mundo vivo.');
    } else if (rel.score < 10 && rel.treaties.length
        && !rel.treaties.includes('embargo') && roll < 0.35) {
      const broken = rel.treaties.pop();
      a.reputation = clamp(a.reputation - 1, 0, 100);
      pushHist(`${a.name} e ${b.name} rompem tratado (${broken})`,
        'Relações frias levam ao rompimento; comércio é redirecionado, sem destruição.');
    }
  }
}

// ---------- lideranças, reformas e objetivos (mensal) ----------
function monthlyGovernance(state, civ, history, rng) {
  const day = state.day;
  const p = personalityOf(civ);
  // Objetivo: progresso real; conclusão e adaptação registradas.
  civ.goal.progressPct = round2(goalProgress(state, civ));
  if (civ.goal.progressPct >= 100 && day - civ.goal.startedDay >= 60) {
    history.push({ day, category: 'objetivo', region: civ.region, civId: civ.id,
      title: `${civ.name} alcança objetivo: ${civ.goal.name}`,
      body: `Objetivo estratégico concluído por evolução real da simulação; novo objetivo será definido.` });
    civ.reputation = clamp(civ.reputation + 2, 0, 100);
    const completed = (civ.goal.completedCount || 0) + 1;
    civ.goal = chooseGoal(state, civ, rng);
    civ.goal.completedCount = completed;
    recordDecision(civ, day, 'objetivo',
      `Objetivo alcançado; novo objetivo: ${civ.goal.name}.`);
  } else if (((civ.crisis && civ.crisis.severity >= 3)
      || civ.debt > civ.treasury * 1.5) && civ.goal.kind !== 'recuperacao'
      && !civ.goal.adapted) {
    const previous = civ.goal.name;
    civ.goal = { kind: 'recuperacao', name: CIV_GOAL_KINDS.recuperacao.name,
      emoji: CIV_GOAL_KINDS.recuperacao.emoji, startedDay: day, target: 85,
      progressPct: round2(goalProgress(state, { ...civ, goal: { kind: 'recuperacao' } })),
      adapted: true, completedCount: civ.goal.completedCount || 0 };
    recordDecision(civ, day, 'objetivo',
      `Objetivo adaptado por crise/dívida: ${previous} → recuperação e estabilidade.`);
    history.push({ day, category: 'objetivo', region: civ.region, civId: civ.id,
      title: `${civ.name} adapta objetivo estratégico`,
      body: `Diante de ${civ.crisis ? 'crise' : 'dívida elevada'}, ${civ.capital} prioriza recuperação.` });
  }
  // Liderança: mandato ~2 anos do mundo ou aprovação muito baixa.
  const leader = civ.leaders[0];
  const termLength = 720;
  if (day - (leader ? leader.sinceDay : 0) >= termLength
      || (civ.approval < 30 && day - civ.lastReformDay > 360 && rng() < 0.3)) {
    civ.leaderTerm += 1;
    const previousLeader = leader ? leader.name : '—';
    civ.leaders = makeLeaders(state.seed, civ, day, civ.leaderTerm);
    civ.lastReformDay = day;
    civ.approval = clamp(civ.approval + 3, 0, 100);
    // Reforma administrativa coerente com a personalidade.
    civ.taxRate = clamp(CIV_BASE_RULES.taxRateBase + p.taxBias
      + (civ.debt > civ.treasury * 0.5 ? 0.03 : 0),
    CIV_BASE_RULES.taxRateMin, CIV_BASE_RULES.taxRateMax);
    history.push({ day, category: 'lideranca', region: civ.region, civId: civ.id,
      title: `Nova liderança em ${civ.name}`,
      body: `${civ.leaders[0].name} assume o governo de ${civ.capital} (antes: ${previousLeader}); `
        + `reforma administrativa ajusta impostos para ${(civ.taxRate * 100).toFixed(0)}%.` });
    recordDecision(civ, day, 'lideranca',
      `${civ.leaders[0].name} assume; ministros e diplomatas renovados.`);
  }
}

// ---------- tick diário das civilizações (chamado pelo mundo vivo) ----------
export function tickCivilizations(state, history) {
  ensureCivilizationState(state);
  const day = state.day;
  const foodRatio = state.markets.alimentos.price / state.markets.alimentos.basePrice;
  let migrationPool = 0;
  const migrationDeltas = new Map();

  state.civilizations.forEach((civ, index) => {
    const rng = rngFor(state.seed, day, `civ15|${civ.id}`);
    const p = personalityOf(civ);
    // Economia diária agregada: produção/consumo/estoques com limites.
    const workforce = civ.population * (civ.society.employment / 100);
    const productivity = (0.55 + civ.infrastructure / 130 + civ.technology / 220);
    const output = workforce * productivity / 1000; // unidades/dia (agregado)
    const mix = {
      alimentos: 0.34 * (0.7 + civ.resources / 160),
      energia: 0.16 * (0.7 + civ.infrastructure / 160),
      materias_primas: 0.18 * (0.6 + civ.resources / 140),
      industriais: 0.18 * (0.6 + p.weights.industry / 2.4),
      tecnologicos: 0.09 * (0.5 + civ.technology / 110),
      estrategicos: 0.05 * (civ.colonies.length ? 1.2 : 0.55),
    };
    const consumption = {
      alimentos: civ.population / 1000 * 0.20,
      energia: civ.population / 1000 * 0.09,
      materias_primas: output * 0.10, industriais: civ.population / 1000 * 0.08,
      tecnologicos: civ.population / 1000 * 0.03,
      estrategicos: civ.colonies.length * 14,
    };
    for (const id of COMMODITY_IDS) {
      const colonyBonus = id === 'estrategicos' ? civ.colonies.length * 22
        : id === 'tecnologicos' ? civ.colonies.length * 9 : 0;
      const spoilage = civ.stocks[id] * (id === 'alimentos' ? 0.002 : 0.0005);
      civ.stocks[id] = clamp(civ.stocks[id] + output * mix[id]
        + colonyBonus - consumption[id] - spoilage, 0, CIV_BASE_RULES.stockCap);
    }
    // Tesouro: impostos − serviços/manutenção − juros; déficit vira dívida
    // limitada (nunca tesouro negativo, nunca espiral infinita).
    const activity = civ.population * (0.010 + civ.economy / 4200)
      * (0.8 + civ.trade / 260);
    const taxIncome = activity * civ.taxRate * 2.6;
    const serviceCost = civ.population * (0.0042 + civ.infrastructure / 26000
      + civ.society.qol / 32000);
    const colonyCost = civ.colonies.length * 2600;
    const interest = civ.debt * CIV_BASE_RULES.debtInterestDaily;
    let net = taxIncome - serviceCost - colonyCost - interest
      - (civ.crisis ? civ.population * 0.0016 * civ.crisis.severity : 0);
    if (civ.treasury + net < 0) {
      civ.debt = clamp(civ.debt + (-(civ.treasury + net)), 0, CIV_BASE_RULES.debtCap);
      civ.treasury = 0;
    } else {
      civ.treasury = clamp(civ.treasury + net, 0, CIV_BASE_RULES.treasuryCap);
      if (net > 0 && civ.debt > 0) {
        const repay = Math.min(civ.debt, net * 0.3, civ.treasury * 0.2);
        civ.debt -= repay; civ.treasury -= repay;
      }
    }
    civ.lastNetDaily = Math.round(net);
    // Sociedade agregada reage a economia/serviços/preços/crise.
    const employmentTarget = clamp(34 + civ.economy * 0.52
      + civ.infrastructure * 0.14 - (civ.crisis ? 9 * civ.crisis.severity : 0)
      - Math.max(0, foodRatio - 1) * 9, 8, 97);
    civ.society.employment = clamp(civ.society.employment
      + (employmentTarget - civ.society.employment) * 0.02, 0, 100);
    civ.society.unemployment = clamp(100 - civ.society.employment, 0, 100);
    civ.society.education = clamp(civ.society.education
      + ((28 + civ.culture * 0.5 + civ.technology * 0.22) - civ.society.education) * 0.004, 0, 100);
    civ.society.health = clamp(civ.society.health
      + ((30 + civ.infrastructure * 0.55) - civ.society.health) * 0.004
      - (civ.crisis && civ.crisis.kind === 'sanitaria' ? 0.05 : 0), 0, 100);
    civ.society.inequality = clamp(civ.society.inequality
      + ((62 - civ.culture * 0.28 - civ.society.education * 0.12)
        - civ.society.inequality) * 0.003, 4, 96);
    civ.society.satisfaction = clamp(civ.approval * 0.7
      + civ.society.employment * 0.3 - Math.max(0, foodRatio - 1) * 10, 0, 100);
    civ.society.qol = clamp((civ.society.education + civ.society.health
      + civ.society.satisfaction + (100 - civ.society.inequality)) / 4, 0, 100);
    civ.society.socialDev = clamp((civ.society.qol + civ.culture
      + civ.society.education) / 3, 0, 100);
    civ.reputation = clamp(civ.reputation
      + ((42 + p.openness * 26 + civ.society.qol * 0.18) - civ.reputation) * 0.002, 0, 100);
    // Migração agregada: sai de onde há desemprego/crise, entra onde há
    // qualidade de vida (pool conservado entre civs).
    const outflow = civ.population * clamp(
      (civ.society.unemployment - 22) * 0.000004
      + (civ.crisis ? 0.00003 * civ.crisis.severity : 0), 0, 0.0004);
    migrationPool += outflow;
    migrationDeltas.set(civ.id, -outflow);
    civ.society.migrationNet = Math.round(-outflow);
    // Colônias crescem devagar e custam manutenção (já no tesouro).
    for (const colony of civ.colonies) {
      colony.population = clamp(Math.round(colony.population * 1.0004),
        1000, 2_000_000);
      colony.development = clamp(colony.development + 0.01, 0, 100);
    }
    // Decisão semanal escalonada por índice (limite de processamento).
    if ((day + index) % CIV_BASE_RULES.decisionEveryDays === 0
        && day !== civ.lastDecisionDay) {
      civ.lastDecisionDay = day;
      weeklyDecision(state, civ, history, rng);
    }
    if (day % CIV_BASE_RULES.seriesEveryDays === 0) {
      civ.series.push({ day, economy: round2(civ.economy),
        technology: round2(civ.technology), qol: round2(civ.society.qol),
        population: Math.round(civ.population),
        treasury: Math.round(civ.treasury), approval: round2(civ.approval) });
      if (civ.series.length > CIV_BASE_RULES.seriesCap) {
        civ.series.splice(0, civ.series.length - CIV_BASE_RULES.seriesCap);
      }
    }
    void rng;
  });

  // Redistribui o pool migratório por atratividade (conservação).
  if (migrationPool > 0) {
    const weights = state.civilizations.map((c) => Math.max(0.01,
      c.society.qol / 100 * (c.society.employment / 100)
      * (c.crisis ? 0.2 : 1)));
    const totalWeight = weights.reduce((s, w) => s + w, 0);
    state.civilizations.forEach((civ, i) => {
      const inflow = migrationPool * weights[i] / totalWeight;
      const delta = (migrationDeltas.get(civ.id) || 0) + inflow;
      civ.population = clamp(Math.round(civ.population + delta), 1000, 50_000_000);
      civ.society.migrationNet = Math.round(delta);
    });
  }
  // Cidades reagem às necessidades da sociedade da sua civ.
  const byId = new Map(state.civilizations.map((c) => [c.id, c]));
  for (const city of state.cities) {
    const civ = byId.get(city.civId);
    if (!civ) continue;
    city.needs = [];
    if (civ.society.unemployment > 30) city.needs.push('empregos');
    if (civ.society.health < 45) city.needs.push('saúde');
    if (civ.society.education < 45) city.needs.push('educação');
    if (city.infrastructure < 45) city.needs.push('infraestrutura');
    if (civ.stocks.alimentos < civ.population / 1000 * 3) city.needs.push('alimentos');
    city.qol = round2(clamp(civ.society.qol * 0.7 + city.development * 0.3, 0, 100));
  }
  if (day % CIV_BASE_RULES.diplomacyEveryDays === 0) {
    monthlyDiplomacy(state, history, rngFor(state.seed, day, 'civ15-diplomacy'));
    for (const civ of state.civilizations) {
      monthlyGovernance(state, civ, history,
        rngFor(state.seed, day, `civ15-gov|${civ.id}`));
    }
  }
  return state;
}

// Avaliação determinística de proposta do jogador (reputação, relação,
// interesses reais e personalidade) — exportada p/ testes e p/ o serviço.
export function evaluateProposal(civ, kind, { relation = 0, reputation = 50,
  amount = 0 } = {}) {
  const p = personalityOf(civ);
  const reasons = [];
  let score = relation * 0.55 + (reputation - 50) * 0.35 + p.openness * 22;
  if (kind === 'alianca') {
    score += p.weights.diplomacy * 9 - p.weights.isolation * 14;
    reasons.push(`personalidade ${p.name.toLowerCase()}`);
  } else if (kind === 'tratado_comercial') {
    score += p.weights.trade * 11 - p.weights.isolation * 10;
    reasons.push('interesse comercial');
  } else if (kind === 'cooperacao_cientifica') {
    score += (p.weights.science + p.weights.technology) * 6;
    reasons.push('interesse científico');
  } else if (kind === 'acordo_ambiental') {
    score += p.weights.environment * 11;
    reasons.push('pauta ambiental');
  } else if (kind === 'organizacao') {
    score += p.weights.diplomacy * 12 - p.weights.isolation * 16;
    reasons.push('organização internacional');
  } else if (kind === 'solicitar_ajuda') {
    const canAfford = civ.treasury > amount * 4 && amount > 0;
    score += (civ.crisis ? -18 : 6) + (canAfford ? 14 : -45)
      + p.weights.diplomacy * 5;
    reasons.push(canAfford ? 'tesouro comporta a ajuda' : 'tesouro não comporta');
  } else if (kind === 'oferecer_ajuda') {
    score += amount > 0 ? 34 : -60;
    reasons.push('ajuda oferecida é bem-vinda');
  } else if (kind === 'romper_tratado') {
    return { accepted: true, score: 100,
      reason: 'Romper é direito de quem propõe; a relação esfria.' };
  }
  if (civ.crisis && kind !== 'oferecer_ajuda') {
    score -= 10; reasons.push('civilização em crise, foco interno');
  }
  const accepted = score >= 28;
  return { accepted, score: round2(score),
    reason: `${accepted ? 'Aceita' : 'Recusa'} por ${reasons.join(', ')} `
      + `(relação ${Math.round(relation)}, reputação ${Math.round(reputation)}).` };
}

export function civilizationView(civ, state) {
  const p = personalityOf(civ);
  return {
    id: civ.id, name: civ.name, emoji: civ.emoji, capital: civ.capital,
    continent: civ.continent, region: civ.region, biome: civ.biome,
    simulated: true,
    personality: civ.personality, personalityName: p.name,
    personalityEmoji: p.emoji, personalityDesc: p.desc,
    flag: civ.flag, historyText: civ.historyText,
    cultureTraits: civ.cultureTraits, language: civ.language,
    currency: civ.currency, territory: civ.territory,
    government: civ.government, leaders: civ.leaders,
    population: Math.round(civ.population),
    economy: round2(civ.economy), culture: round2(civ.culture),
    infrastructure: round2(civ.infrastructure),
    technology: round2(civ.technology), resources: round2(civ.resources),
    trade: round2(civ.trade), approval: round2(civ.approval), era: civ.era,
    objective: civ.objective, focus: civ.focus, crisis: civ.crisis,
    treasury: Math.round(civ.treasury), debt: Math.round(civ.debt),
    taxRate: round2(civ.taxRate), lastNetDaily: civ.lastNetDaily || 0,
    stocks: Object.fromEntries(COMMODITY_IDS.map((id) => [id,
      Math.round(civ.stocks[id] || 0)])),
    society: Object.fromEntries(Object.entries(civ.society)
      .map(([k, v]) => [k, round2(v)])),
    colonies: civ.colonies, contracts: civ.contracts.slice(-4),
    investments: civ.investments.slice(-4),
    megaproject: civ.megaproject, reputation: round2(civ.reputation),
    goal: { ...civ.goal, progressPct: round2(goalProgress(state, civ)) },
    decisions: civ.decisions.slice(-6), series: civ.series,
    cities: state.cities.filter((c) => c.civId === civ.id).map((c) => c.name),
  };
}

const HONESTY_NOTE = 'Civilizações autônomas são SIMULADAS por regras '
  + 'determinísticas no servidor (personalidade, economia com tesouro/'
  + 'estoques/dívida, sociedade, diplomacia e objetivos próprios) — não '
  + 'são jogadores reais e não fingimos comunidade: hoje há ~zero '
  + 'jogadores reais. Propostas e projetos conjuntos são validados no '
  + 'servidor com escrow e idempotência; ajuda transfere moedas de '
  + 'verdade entre sua cidade sincronizada e o tesouro da civilização; '
  + 'nada destrói cidade nem rouba progresso.';

function civError(status, message, code, extra = {}) {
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
export function createCivilizationsService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenJointPerPlayer: 5,
    jointGoalMax: 10000000, aidMax: 500000, proposalCooldownHours: 6 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM civ_settings');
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
      VALUES (?, ?, 'civilizations', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'civilizations', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw civError(409,
        'Sincronize sua cidade antes de interagir com as civilizações.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM civ_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO civ_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM civ_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function relationOf(userId, civId) {
    const row = await db.get(
      'SELECT * FROM civ_player_relations WHERE user_id = ? AND civ_id = ?',
      [userId, civId]);
    return row ? { score: Number(row.score),
      treaties: JSON.parse(row.treaties_json || '[]'),
      reputation: Number(row.reputation) }
      : { score: 0, treaties: [], reputation: 50 };
  }
  async function saveRelation(userId, civId, rel) {
    await db.run(`INSERT INTO civ_player_relations
      (user_id, civ_id, score, treaties_json, reputation, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, civ_id) DO UPDATE SET score = excluded.score,
        treaties_json = excluded.treaties_json,
        reputation = excluded.reputation, updated_at = excluded.updated_at`,
    [userId, civId, clamp(rel.score, -100, 100),
      JSON.stringify(rel.treaties), clamp(rel.reputation, 0, 100), Date.now()]);
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO civ_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `civ:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw civError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `civ:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw civError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldStateView() {
    if (!world) throw civError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  // Muta o estado do mundo (tesouro da civ) sob o lock do mundo vivo,
  // dentro da transação corrente do serviço.
  async function mutateCiv(civId, fn) {
    let outcome;
    await world.mutate(Date.now(), async ({ state }) => {
      ensureCivilizationState(state);
      const civ = state.civilizations.find((c) => c.id === civId);
      if (!civ) throw civError(404, 'Civilização não encontrada.', 'civ_not_found');
      outcome = fn(civ, state);
      return { result: outcome, changed: !!(outcome && outcome.changed),
        history: (outcome && outcome.history) || [] };
    });
    return outcome;
  }

  async function jointView(project, viewerId) {
    const contributions = await db.all(
      `SELECT user_id, coins FROM civ_joint_contributions WHERE project_id = ?`,
      [project.id]);
    const playerFunded = contributions
      .reduce((s, c) => s + (Number(c.coins) || 0), 0);
    const funded = playerFunded + Number(project.funded_civ || 0);
    return { id: project.id, civId: project.civ_id, kind: project.kind,
      kindLabel: CIV_JOINT_KINDS[project.kind], title: project.title,
      ownerId: project.owner_id, mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), fundedCoins: funded,
      fundedPlayer: playerFunded, fundedCiv: Number(project.funded_civ || 0),
      progressPct: project.goal_coins > 0
        ? round2(clamp(funded / project.goal_coins * 100, 0, 100)) : 0,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      note: 'Escrow dos dois lados: sua contribuição sai da cidade '
        + 'sincronizada e a da civilização sai do tesouro dela; '
        + 'cancelamento/expiração devolve tudo.' };
  }
  async function refundJoint(project, status) {
    const contributions = await db.all(
      'SELECT * FROM civ_joint_contributions WHERE project_id = ?', [project.id]);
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
        `Devolução de escrow do projeto conjunto ${project.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Projeto conjunto "${project.title}" ${status === 'expired' ? 'venceu sem meta' : 'foi cancelado'}; sua contribuição voltou.`);
    }
    if (Number(project.funded_civ) > 0) {
      await mutateCiv(project.civ_id, (civ) => {
        civ.treasury = clamp(civ.treasury + Number(project.funded_civ),
          0, CIV_BASE_RULES.treasuryCap);
        return { changed: true };
      });
    }
    await db.run('UPDATE civ_joint_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto_conjunto', `Projeto conjunto ${status}: ${project.title}`,
      'Escrow devolvido aos dois lados.', project.owner_id);
  }
  async function completeJoint(project) {
    const view = await jointView(project, null);
    const prestige = Math.max(5, Math.round(20 + Math.sqrt(view.fundedCoins) / 4));
    await ensureProfile(project.owner_id);
    await db.run(`UPDATE civ_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [prestige, Date.now(), project.owner_id]);
    const rel = await relationOf(project.owner_id, project.civ_id);
    rel.score = clamp(rel.score + 8, -100, 100);
    rel.reputation = clamp(rel.reputation + 4, 0, 100);
    await saveRelation(project.owner_id, project.civ_id, rel);
    await mutateCiv(project.civ_id, (civ, state) => {
      civ.reputation = clamp(civ.reputation + 1, 0, 100);
      if (project.kind === 'pesquisa') civ.technology = clamp(civ.technology + 0.8, 0, 100);
      if (project.kind === 'infraestrutura' || project.kind === 'comercio') {
        civ.infrastructure = clamp(civ.infrastructure + 0.8, 0, 100);
        civ.trade = clamp(civ.trade + 0.6, 0, 100);
      }
      if (project.kind === 'ambiente') {
        state.environment.vegetation = clamp(state.environment.vegetation + 0.6, 0, 100);
      }
      if (project.kind === 'megaprojeto' && civ.megaproject) {
        civ.megaproject.progressPct = clamp(civ.megaproject.progressPct + 12, 0, 100);
      }
      recordDecision(civ, state.day, 'projeto_conjunto',
        `Concluiu "${project.title}" em parceria com um jogador real.`);
      return { changed: true, history: [{ day: state.day, category: 'projeto',
        region: civ.region, civId: civ.id,
        title: `Projeto conjunto concluído com ${civ.name}`,
        body: `"${project.title}" foi concluído com escrow dos dois lados.` }] };
    });
    await db.run(`UPDATE civ_joint_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [Date.now(), project.id]);
    await history('projeto_conjunto', `Projeto conjunto concluído: ${project.title}`,
      `Prestígio diplomático +${prestige}; relação melhorou.`, project.owner_id);
    await notify(db, project.owner_id, 'reward', 'Projeto conjunto concluído',
      `"${project.title}" atingiu a meta. Prestígio diplomático +${prestige}.`);
    return prestige;
  }
  async function expireDue() {
    const expired = await db.all(
      `SELECT * FROM civ_joint_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of expired) await refundJoint(project, 'expired');
  }

  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldStateView();
    const relations = {};
    for (const civ of view.civilizations) {
      relations[civ.id] = await relationOf(user.id, civ.id);
    }
    const proposals = await db.all(
      'SELECT * FROM civ_proposals WHERE user_id = ? ORDER BY id DESC LIMIT 30',
      [user.id]);
    const projects = await db.all(
      `SELECT * FROM civ_joint_projects WHERE owner_id = ?
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM civ_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar,
      civilizations: view.civilizations,
      relations,
      personalities: CIV_PERSONALITIES,
      proposalKinds: CIV_PROPOSAL_KINDS, jointKinds: CIV_JOINT_KINDS,
      proposals: proposals.map((p) => ({ id: p.id, civId: p.civ_id,
        kind: p.kind, kindLabel: CIV_PROPOSAL_KINDS[p.kind],
        amount: Number(p.amount), status: p.status, response: p.response,
        createdAt: p.created_at })),
      jointProjects: await Promise.all(projects.map((p) => jointView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, body, user, cfg, url }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    // ----- públicos (leitura) -----
    if (method === 'GET' && path === '/api/civilizations') {
      const view = await worldStateView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        civilizations: view.civilizations, relations: view.relations,
        personalities: CIV_PERSONALITIES, baseRules: CIV_BASE_RULES,
        proposalKinds: CIV_PROPOSAL_KINDS, jointKinds: CIV_JOINT_KINDS });
    }
    if (method === 'GET' && path === '/api/civilizations/history') {
      const category = url && url.searchParams.get('category');
      const civId = url && url.searchParams.get('civId');
      const limit = clamp(int(url && url.searchParams.get('limit'), 60), 1, 200);
      const filters = []; const params = [];
      if (category) { filters.push('category = ?'); params.push(category.slice(0, 40)); }
      if (civId) { filters.push('civ_id = ?'); params.push(civId.slice(0, 60)); }
      const rows = await db.all(`SELECT id, world_day AS day, category, region,
        civ_id AS civId, title, body FROM world_history
        ${filters.length ? `WHERE ${filters.join(' AND ')}` : ''}
        ORDER BY id DESC LIMIT ${limit}`, params);
      return ok({ honestyNote: 'Cronologia só de eventos reais da simulação.',
        history: rows.map((r) => ({ ...r,
          year: Math.floor(r.day / 360) + 1 })) });
    }
    const detailMatch = path.match(/^\/api\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && detailMatch
        && !['overview', 'history', 'joint-projects', 'ranking']
          .includes(detailMatch[1])) {
      const view = await worldStateView();
      const civ = view.civilizations.find((c) => c.id === detailMatch[1]);
      if (!civ) throw civError(404, 'Civilização não encontrada.', 'civ_not_found');
      const chronology = await db.all(`SELECT id, world_day AS day, category,
        title, body FROM world_history WHERE civ_id = ?
        ORDER BY id DESC LIMIT 40`, [civ.id]);
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        relations: view.relations.filter((r) => r.a === civ.id || r.b === civ.id),
        chronology: chronology.map((r) => ({ ...r,
          year: Math.floor(r.day / 360) + 1 })) });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/civilizations/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/civilizations/summary') {
        const view = await worldStateView();
        const counts = {};
        for (const table of ['civ_proposals', 'civ_joint_projects',
          'civ_player_relations', 'civ_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          civilizations: view.civilizations.map((c) => ({ id: c.id,
            name: c.name, personality: c.personality,
            treasury: c.treasury, debt: c.debt, goal: c.goal,
            colonies: c.colonies.length, simulated: true })),
          counts, settings: cfg });
      }
      throw civError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/civilizations/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    // ----- propostas do jogador -----
    const proposeMatch = path.match(/^\/api\/civilizations\/([a-z0-9_]+)\/propose$/);
    if (method === 'POST' && proposeMatch) {
      const civId = proposeMatch[1];
      const kind = cleanText(body.kind, 40);
      if (!CIV_PROPOSAL_KINDS[kind]) {
        throw civError(400, 'Tipo de proposta desconhecido.', 'bad_kind');
      }
      const amount = clamp(int(body.amount), 0, cfg.aidMax);
      if ((kind === 'solicitar_ajuda' || kind === 'oferecer_ajuda') && amount < 100) {
        throw civError(400, 'Informe um valor de ajuda de pelo menos 🪙 100.',
          'bad_amount');
      }
      const fingerprint = JSON.stringify({ civId, kind, amount });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const rel = await relationOf(user.id, civId);
      if (kind === 'oferecer_ajuda' || kind === 'solicitar_ajuda') {
        const pre = await requireSave(user.id);
        if (kind === 'oferecer_ajuda'
            && Math.floor(pre.save.coins) < amount) {
          throw civError(409, 'Moedas insuficientes na cidade sincronizada.',
            'insufficient_coins');
        }
      }
      let evaluation = null;
      let transfer = 0;
      const outcome = await mutateCiv(civId, (civ, state) => {
        evaluation = evaluateProposal(civ, kind,
          { relation: rel.score, reputation: rel.reputation, amount });
        if (!evaluation.accepted) return { changed: false };
        const hist = [];
        if (kind === 'solicitar_ajuda') {
          transfer = Math.min(amount, Math.floor(civ.treasury * 0.25));
          civ.treasury -= transfer;
        } else if (kind === 'oferecer_ajuda') {
          transfer = amount;
          civ.treasury = clamp(civ.treasury + amount, 0, CIV_BASE_RULES.treasuryCap);
        }
        recordDecision(civ, state.day, 'proposta_jogador',
          `Aceitou proposta de jogador real: ${CIV_PROPOSAL_KINDS[kind]}.`);
        hist.push({ day: state.day, category: 'diplomacia', region: civ.region,
          civId: civ.id,
          title: `${civ.name} aceita proposta de jogador: ${CIV_PROPOSAL_KINDS[kind]}`,
          body: evaluation.reason });
        return { changed: true, history: hist };
      });
      void outcome;
      if (evaluation.accepted && transfer !== 0) {
        const loaded = await requireSave(user.id);
        if (kind === 'oferecer_ajuda') {
          if (Math.floor(loaded.save.coins) < transfer) {
            // Reverte o crédito na civ: nada criado do nada.
            await mutateCiv(civId, (civ) => {
              civ.treasury = Math.max(0, civ.treasury - transfer);
              return { changed: true };
            });
            throw civError(409, 'Moedas insuficientes na cidade sincronizada.',
              'insufficient_coins');
          }
          loaded.save.coins = Math.floor(loaded.save.coins) - transfer;
        } else {
          loaded.save.coins = Math.floor(loaded.save.coins) + transfer;
        }
        if (await storeSave(user.id, loaded.save,
          `Civilizações: ${kind} com ${civId}`) === null) {
          throw civError(422, 'Save fora dos limites após a operação.', 'bad_save');
        }
      }
      if (evaluation.accepted) {
        const treatyKind = { alianca: 'alianca', tratado_comercial: 'comercial',
          cooperacao_cientifica: 'cientifico', acordo_ambiental: 'ambiental',
          organizacao: 'organizacao' }[kind];
        if (treatyKind && !rel.treaties.includes(treatyKind)) {
          rel.treaties.push(treatyKind);
        }
        if (kind === 'romper_tratado') {
          rel.treaties = [];
          rel.score = clamp(rel.score - 12, -100, 100);
        } else {
          rel.score = clamp(rel.score + (kind === 'oferecer_ajuda' ? 7 : 5), -100, 100);
          rel.reputation = clamp(rel.reputation + 1, 0, 100);
        }
        await saveRelation(user.id, civId, rel);
      } else {
        rel.score = clamp(rel.score - 1, -100, 100);
        await saveRelation(user.id, civId, rel);
      }
      const inserted = await db.run(`INSERT INTO civ_proposals
        (user_id, civ_id, kind, amount, status, response, created_at, decided_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [user.id, civId, kind, amount,
        evaluation.accepted ? 'accepted' : 'rejected', evaluation.reason,
        Date.now(), Date.now()]);
      await history('proposta',
        `Proposta ${evaluation.accepted ? 'aceita' : 'recusada'}: ${CIV_PROPOSAL_KINDS[kind]}`,
        evaluation.reason, user.id);
      await audit(db, user.id, 'civilizations.propose',
        `${civId} ${kind} ${evaluation.accepted ? 'aceita' : 'recusada'}`);
      const payload = { ok: true, accepted: evaluation.accepted,
        score: evaluation.score, response: evaluation.reason,
        transfer, proposalId: inserted.lastInsertRowid, relation: rel };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    // ----- projetos conjuntos -----
    if (method === 'POST' && path === '/api/civilizations/joint-projects') {
      const civId = cleanText(body.civId, 60);
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80);
      const goalCoins = clamp(int(body.goalCoins), 1000, cfg.jointGoalMax);
      if (!CIV_JOINT_KINDS[kind]) throw civError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      if (title.length < 3) throw civError(400, 'Dê um título ao projeto conjunto.', 'bad_title');
      ensureCleanText(title);
      const fingerprint = JSON.stringify({ civId, kind, title, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      await requireSave(user.id);
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM civ_joint_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenJointPerPlayer) {
        throw civError(409, 'Limite de projetos conjuntos abertos atingido.', 'limit');
      }
      const rel = await relationOf(user.id, civId);
      let civShare = 0; let evaluation = null;
      await mutateCiv(civId, (civ, state) => {
        evaluation = evaluateProposal(civ,
          kind === 'pesquisa' ? 'cooperacao_cientifica'
            : kind === 'ambiente' ? 'acordo_ambiental' : 'tratado_comercial',
          { relation: rel.score, reputation: rel.reputation });
        if (!evaluation.accepted) return { changed: false };
        // A civ entra com até metade da meta, limitada ao tesouro/reserva.
        civShare = Math.min(Math.floor(goalCoins / 2),
          Math.floor(civ.treasury * (1 - CIV_BASE_RULES.reserveShare)));
        civ.treasury -= civShare;
        recordDecision(civ, state.day, 'projeto_conjunto',
          `Entrou no projeto "${title}" com 🪙 ${civShare.toLocaleString('pt-BR')} do tesouro (escrow).`);
        return { changed: true };
      });
      if (!evaluation.accepted) {
        throw civError(409,
          `A civilização recusou o projeto conjunto: ${evaluation.reason}`,
          'proposal_rejected');
      }
      const inserted = await db.run(`INSERT INTO civ_joint_projects
        (owner_id, civ_id, kind, title, goal_coins, funded_civ, status,
         ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, civId, kind, title, goalCoins, civShare,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      const project = await db.get('SELECT * FROM civ_joint_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto_conjunto', `Projeto conjunto aberto: ${title}`,
        `Civilização entrou com 🪙 ${civShare} em escrow.`, user.id);
      await audit(db, user.id, 'civilizations.joint.create', `${civId} ${title}`);
      const payload = { ok: true, project: await jointView(project, user.id),
        response: evaluation.reason };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const jointMatch = path.match(
      /^\/api\/civilizations\/joint-projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && jointMatch) {
      const projectId = int(jointMatch[1]);
      const action = jointMatch[2];
      const project = await db.get(
        'SELECT * FROM civ_joint_projects WHERE id = ?', [projectId]);
      if (!project) throw civError(404, 'Projeto conjunto não encontrado.', 'not_found');
      if (project.status !== 'open') {
        throw civError(409, 'Projeto conjunto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw civError(403, 'Só o dono cancela o projeto conjunto.', 'forbidden');
        }
        await refundJoint(project, 'cancelled');
        return ok({ project: await jointView(
          await db.get('SELECT * FROM civ_joint_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.jointGoalMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw civError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto conjunto ${projectId} (escrow)`) === null) {
        throw civError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO civ_joint_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      let view = await jointView(project, user.id);
      let prestige = null;
      if (view.fundedCoins >= view.goalCoins) {
        prestige = await completeJoint(project);
        view = await jointView(await db.get(
          'SELECT * FROM civ_joint_projects WHERE id = ?', [projectId]), user.id);
      }
      await audit(db, user.id, 'civilizations.joint.contribute',
        `${projectId} 🪙${coins}`);
      const payload = { ok: true, project: view, prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/civilizations/ranking') {
      await ensureProfile(user.id);
      await db.run(`UPDATE civ_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [body.optIn ? 1 : 0, Date.now(), user.id]);
      return ok({ rankingOptIn: !!body.optIn });
    }
    throw civError(404, 'Rota de civilizações não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isCiv = path.startsWith('/api/civilizations');
    const isAdmin = path.startsWith('/api/admin/civilizations/');
    if (!isCiv && !isAdmin) return null;
    try {
      // Sem transação externa: mutateCiv usa o lock+transação do mundo
      // vivo (aninhar transações quebraria SQLite/Postgres). O mutex do
      // serviço serializa as operações e cada passo tem compensação
      // explícita quando o passo seguinte pode falhar.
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
        `SELECT * FROM civ_joint_projects WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const project of open) await refundJoint(project, 'cancelled');
      await db.run('DELETE FROM civ_player_relations WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM civ_proposals WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM civ_profiles WHERE user_id = ?', [userId]);
      // Projetos encerrados e histórico agregado permanecem (sem dado
      // pessoal novo); contribuições viram registro histórico do escrow.
    });
  }
  return { handle, cleanupUser, settings };
}
