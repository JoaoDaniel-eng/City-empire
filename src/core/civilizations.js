// City Empire — Fase 15: civilizações autônomas (espelho offline).
//
// As MESMAS 6 civilizações simuladas das Fases 9/10 evoluem aqui no
// cliente, sem servidor: identidade com bandeira gerada por código,
// personalidade (9 tipos), economia com tesouro/estoques/impostos/dívida,
// sociedade agregada, diplomacia por reputação/interesses, lideranças,
// objetivos adaptáveis e cronologia só de eventos reais da simulação.
// Determinístico por regras (RNG semeado), agregado por dia simulado
// (24h de jogo = 1 dia civilizacional), offline dentro do teto de 8h.
// Quando há servidor, a fonte autoritativa é o mundo vivo
// (/api/civilizations); este espelho é rotulado como offline/simulado.
// Save v3 aditivo: state.civilizations (migração testada).
import { NPC_CIVILIZATIONS, ensureWorld } from './world.js';

export const CIV15_PERSONALITIES = {
  comercial: { name: 'Comercial', emoji: '⚓', openness: 0.9,
    weights: { trade: 1.6, industry: 0.9, science: 0.8, expansion: 0.9, diplomacy: 1.3, environment: 0.8, technology: 0.9, isolation: 0.2 } },
  industrial: { name: 'Industrial', emoji: '🏭', openness: 0.6,
    weights: { trade: 1.0, industry: 1.7, science: 0.9, expansion: 1.0, diplomacy: 0.8, environment: 0.5, technology: 1.0, isolation: 0.4 } },
  cientifica: { name: 'Científica', emoji: '🔬', openness: 0.85,
    weights: { trade: 0.9, industry: 0.8, science: 1.8, expansion: 0.8, diplomacy: 1.1, environment: 1.0, technology: 1.4, isolation: 0.3 } },
  expansionista: { name: 'Expansionista', emoji: '🧭', openness: 0.55,
    weights: { trade: 1.0, industry: 1.1, science: 0.9, expansion: 1.9, diplomacy: 0.7, environment: 0.6, technology: 1.1, isolation: 0.5 } },
  diplomatica: { name: 'Diplomática', emoji: '🕊️', openness: 1,
    weights: { trade: 1.2, industry: 0.8, science: 1.0, expansion: 0.6, diplomacy: 1.9, environment: 1.0, technology: 0.9, isolation: 0.1 } },
  ambientalista: { name: 'Ambientalista', emoji: '🌿', openness: 0.8,
    weights: { trade: 0.8, industry: 0.6, science: 1.1, expansion: 0.5, diplomacy: 1.2, environment: 1.9, technology: 1.0, isolation: 0.4 } },
  tecnologica: { name: 'Tecnológica', emoji: '🤖', openness: 0.65,
    weights: { trade: 1.1, industry: 1.2, science: 1.4, expansion: 1.1, diplomacy: 0.8, environment: 0.9, technology: 1.9, isolation: 0.5 } },
  isolacionista: { name: 'Isolacionista', emoji: '🏔️', openness: 0.15,
    weights: { trade: 0.5, industry: 1.0, science: 0.9, expansion: 0.7, diplomacy: 0.3, environment: 1.0, technology: 0.9, isolation: 1.9 } },
  equilibrada: { name: 'Equilibrada', emoji: '⚖️', openness: 0.7,
    weights: { trade: 1, industry: 1, science: 1, expansion: 1, diplomacy: 1, environment: 1, technology: 1, isolation: 0.5 } },
};
const CIV15_IDENTITY = {
  vila_ferro: { personality: 'industrial', colors: ['#e8590c', '#343a40', '#ffd43b'],
    pattern: 'faixas_horizontais', symbol: '⚒️', territoryKm2: 412000,
    traits: ['mutirões', 'festas do ferro', 'orgulho operário'] },
  porto_claro: { personality: 'comercial', colors: ['#1971c2', '#ffffff', '#ffd43b'],
    pattern: 'faixas_verticais', symbol: '⚓', territoryKm2: 268000,
    traits: ['feiras livres', 'regatas', 'hospitalidade portuária'] },
  vale_verde: { personality: 'ambientalista', colors: ['#2b8a3e', '#d3f9d8', '#1971c2'],
    pattern: 'circulo_central', symbol: '🌿', territoryKm2: 355000,
    traits: ['festivais da colheita', 'guarda florestal', 'culinária do vale'] },
  nova_tecnica: { personality: 'cientifica', colors: ['#7048e8', '#212529', '#66d9e8'],
    pattern: 'diagonal', symbol: '🔬', territoryKm2: 301000,
    traits: ['bibliotecas abertas', 'feiras de ciência', 'debates públicos'] },
  alto_serra: { personality: 'isolacionista', colors: ['#a61e4d', '#f8f0fc', '#868e96'],
    pattern: 'triangulo', symbol: '🏔️', territoryKm2: 229000,
    traits: ['festival de inverno', 'culinária serrana', 'trilhas antigas'] },
  ilhas_livres: { personality: 'diplomatica', colors: ['#0ca678', '#fff3bf', '#1971c2'],
    pattern: 'faixas_horizontais', symbol: '🕊️', territoryKm2: 94000,
    traits: ['assembleias de praia', 'esporte náutico', 'pontes entre ilhas'] },
};
export const CIV15_GOALS = {
  lideranca_economica: { name: 'Liderança econômica', emoji: '💰', target: 68 },
  setor_tecnologico: { name: 'Dominar um setor tecnológico', emoji: '💠', target: 80 },
  colonizar: { name: 'Colonizar novos mundos', emoji: '🪐', target: 2 },
  megaprojeto: { name: 'Concluir um megaprojeto', emoji: '🏗️', target: 100 },
  influencia_diplomatica: { name: 'Influência diplomática', emoji: '🕊️', target: 5 },
  qualidade_de_vida: { name: 'Qualidade de vida exemplar', emoji: '🌿', target: 72 },
  recuperacao: { name: 'Recuperação e estabilidade', emoji: '🛟', target: 100 },
};
export const CIV15_PROPOSALS = {
  alianca: 'Aliança', tratado_comercial: 'Tratado comercial',
  cooperacao_cientifica: 'Cooperação científica',
  acordo_ambiental: 'Acordo ambiental',
  solicitar_ajuda: 'Solicitar ajuda (moedas)',
  oferecer_ajuda: 'Oferecer ajuda (moedas)',
  organizacao: 'Organização internacional',
  romper_tratado: 'Romper tratado',
};
export const CIV15_JOINT_KINDS = {
  infraestrutura: 'Infraestrutura conjunta', pesquisa: 'Pesquisa conjunta',
  megaprojeto: 'Megaprojeto conjunto', colonizacao: 'Colonização conjunta',
  ambiente: 'Restauração ambiental conjunta', comercio: 'Corredor comercial conjunto',
};
const LEADER_ROLES_V = [['lider', 'Líder de governo'],
  ['ministro_economia', 'Ministro(a) da Economia'],
  ['ministro_ciencia', 'Ministro(a) da Ciência'],
  ['diplomata', 'Diplomata-chefe'], ['administrador', 'Administrador(a) geral'],
  ['empresario', 'Representante empresarial'],
  ['representante_regional', 'Representante regional']];
const FIRST_V = ['Ana', 'Beto', 'Cida', 'Davi', 'Elisa', 'Fábio', 'Gabi',
  'Heitor', 'Íris', 'Jorge', 'Kira', 'Léo', 'Marta', 'Nilo', 'Olga', 'Paulo',
  'Rita', 'Saulo', 'Tina', 'Vera', 'Yuri', 'Zara'];
const LAST_V = ['Almeida', 'Barros', 'Costa', 'Dias', 'Esteves', 'Freitas',
  'Gomes', 'Jardim', 'Lopes', 'Moura', 'Nogueira', 'Pinto', 'Queiroz',
  'Ramos', 'Serra', 'Teixeira'];
const COMMODITIES_V = ['alimentos', 'energia', 'materias_primas',
  'industriais', 'tecnologicos', 'estrategicos'];

const clampV = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const numV = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2V = (v) => Math.round(v * 100) / 100;
function hashV(text) {
  let h = 2166136261;
  const s = String(text);
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function rngForV(seed, day, salt) {
  let a = hashV(`${seed}|${day}|${salt}`);
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const personalityOfV = (civ) => CIV15_PERSONALITIES[civ.personality]
  || CIV15_PERSONALITIES.equilibrada;

function makeLeadersV(seed, civId, day, term) {
  return LEADER_ROLES_V.map(([role, title]) => {
    const rng = rngForV(seed, term, `leader|${civId}|${role}`);
    return { role, title, sinceDay: day, term,
      name: `${FIRST_V[Math.floor(rng() * FIRST_V.length)]} ${LAST_V[Math.floor(rng() * LAST_V.length)]}` };
  });
}
function goalProgressV(all, civ) {
  const kind = civ.goal.kind;
  const target = civ.goal.target || CIV15_GOALS[kind].target;
  const maxEconomy = Math.max(...Object.values(all).map((c) => c.economy), 1);
  switch (kind) {
    case 'lideranca_economica':
      return clampV(Math.min(civ.economy / target, civ.economy / maxEconomy) * 100, 0, 100);
    case 'setor_tecnologico': return clampV(civ.technology / target * 100, 0, 100);
    case 'colonizar': return clampV((civ.colonies.length + 1) / target * 100, 0, 100);
    case 'megaprojeto': return clampV(civ.megaproject ? civ.megaproject.progressPct : 0, 0, 100);
    case 'influencia_diplomatica': {
      const treaties = Object.values(civ.relations || {})
        .reduce((s, r) => s + (r.treaties ? r.treaties.length : 0), 0);
      return clampV(treaties / target * 100, 0, 100);
    }
    case 'qualidade_de_vida': return clampV(civ.society.qol / target * 100, 0, 100);
    case 'recuperacao':
      return clampV((civ.crisis ? 25 : 62) + civ.approval * 0.55
        + (civ.debt <= 0 ? 8 : -12), 0, 100);
    default: return 0;
  }
}
function chooseGoalV(civ, day, rng) {
  const w = personalityOfV(civ).weights;
  const options = [
    ['lideranca_economica', w.trade + w.industry],
    ['setor_tecnologico', w.technology + w.science],
    ['colonizar', w.expansion + (civ.technology >= 60 ? 0.8 : -0.6)],
    ['megaprojeto', w.industry + w.expansion * 0.6],
    ['influencia_diplomatica', w.diplomacy * 1.4],
    ['qualidade_de_vida', w.environment + (civ.society.qol < 55 ? 0.9 : 0)],
  ].filter(([k]) => k !== (civ.goal && civ.goal.kind))
    .sort((a, b) => (b[1] + rng() * 0.35) - (a[1] + rng() * 0.35));
  const kind = options[0][0];
  return { kind, name: CIV15_GOALS[kind].name, emoji: CIV15_GOALS[kind].emoji,
    startedDay: day, target: kind === 'colonizar'
      ? Math.min(4, civ.colonies.length + 2) : CIV15_GOALS[kind].target,
    progressPct: 0, adapted: false,
    completedCount: civ.goal ? (civ.goal.completedCount || 0) : 0 };
}

export function ensureCivilizations(state, now) {
  if (state.civilizations && state.civilizations._v15 === 1
      && state.civilizations.civs) return state.civilizations;
  const w = ensureWorld(state, now);
  const fresh = !state.civilizations || typeof state.civilizations !== 'object';
  if (fresh) state.civilizations = {};
  const c15 = state.civilizations;
  const seed = state.citySeed || state.cityName || 'city-empire';
  c15.day = Math.max(0, Math.floor(numV(c15.day)));
  c15.hourCarry = clampV(numV(c15.hourCarry), 0, 23.99);
  c15.lastAt = numV(c15.lastAt, now || state.lastTick || 0);
  c15.civs = c15.civs && typeof c15.civs === 'object' ? c15.civs : {};
  for (const base of NPC_CIVILIZATIONS) {
    const idn = CIV15_IDENTITY[base.id];
    const rng = rngForV(seed, 0, `civ15|${base.id}`);
    const local = w.civs[base.id] || {};
    const civ = c15.civs[base.id] && typeof c15.civs[base.id] === 'object'
      ? c15.civs[base.id] : {};
    civ.id = base.id;
    civ.personality = CIV15_PERSONALITIES[civ.personality]
      ? civ.personality : idn.personality;
    civ.flag = civ.flag && Array.isArray(civ.flag.colors) ? civ.flag
      : { colors: idn.colors, pattern: idn.pattern, symbol: idn.symbol };
    civ.traits = Array.isArray(civ.traits) && civ.traits.length ? civ.traits : idn.traits;
    civ.territoryKm2 = clampV(numV(civ.territoryKm2, idn.territoryKm2), 1000, 5000000);
    civ.population = clampV(numV(civ.population, 900000 + rng() * 1200000), 1000, 50000000);
    civ.economy = clampV(numV(civ.economy, 48 + rng() * 18), 5, 100);
    civ.infrastructure = clampV(numV(civ.infrastructure, 46 + rng() * 16), 0, 100);
    civ.technology = clampV(numV(civ.technology, local.tech || 30 + rng() * 30), 0, 100);
    civ.culture = clampV(numV(civ.culture, local.culture || 35 + rng() * 30), 0, 100);
    civ.resources = clampV(numV(civ.resources, 40 + rng() * 30), 0, 100);
    civ.trade = clampV(numV(civ.trade, 42 + rng() * 28), 0, 100);
    civ.approval = clampV(numV(civ.approval, 48 + rng() * 16), 0, 100);
    civ.treasury = clampV(numV(civ.treasury, civ.population * 0.55), 0, 50000000);
    civ.debt = clampV(numV(civ.debt), 0, 20000000);
    civ.taxRate = clampV(numV(civ.taxRate, 0.14), 0.06, 0.28);
    civ.stocks = civ.stocks && typeof civ.stocks === 'object' ? civ.stocks : {};
    for (const id of COMMODITIES_V) {
      civ.stocks[id] = clampV(numV(civ.stocks[id],
        civ.population / 1000 * (2 + rng() * 5)), 0, 600000);
    }
    civ.society = civ.society && typeof civ.society === 'object' ? civ.society : {};
    const soc = { employment: 68, education: 52, health: 58, inequality: 44 };
    for (const [k, v] of Object.entries(soc)) {
      civ.society[k] = clampV(numV(civ.society[k], v + (rng() - 0.5) * 14), 0, 100);
    }
    civ.society.unemployment = clampV(100 - civ.society.employment, 0, 100);
    civ.society.satisfaction = clampV(numV(civ.society.satisfaction, civ.approval), 0, 100);
    civ.society.qol = clampV(numV(civ.society.qol, 58), 0, 100);
    civ.society.socialDev = clampV(numV(civ.society.socialDev, 55), 0, 100);
    civ.society.migrationNet = Math.round(numV(civ.society.migrationNet));
    civ.colonies = (Array.isArray(civ.colonies) ? civ.colonies : []).slice(0, 4);
    civ.cities = (Array.isArray(civ.cities) && civ.cities.length)
      ? civ.cities.slice(0, 6) : [base.capital];
    civ.contracts = (Array.isArray(civ.contracts) ? civ.contracts : []).slice(-8);
    civ.investments = (Array.isArray(civ.investments) ? civ.investments : []).slice(-8);
    civ.megaproject = civ.megaproject && typeof civ.megaproject === 'object'
      ? civ.megaproject : null;
    civ.crisis = civ.crisis && typeof civ.crisis === 'object' ? civ.crisis : null;
    civ.reputation = clampV(numV(civ.reputation,
      50 + (personalityOfV(civ).openness - 0.5) * 20), 0, 100);
    civ.leaderTerm = Math.max(0, Math.floor(numV(civ.leaderTerm)));
    if (!Array.isArray(civ.leaders) || civ.leaders.length !== LEADER_ROLES_V.length) {
      civ.leaders = makeLeadersV(seed, base.id, c15.day, civ.leaderTerm);
    }
    civ.relations = civ.relations && typeof civ.relations === 'object'
      ? civ.relations : {};
    for (const other of NPC_CIVILIZATIONS) {
      if (other.id === base.id) continue;
      const key = [base.id, other.id].sort().join('|');
      const rel = civ.relations[other.id] && typeof civ.relations[other.id] === 'object'
        ? civ.relations[other.id] : {};
      rel.score = clampV(numV(rel.score, w.civRelations[key] || 0), -100, 100);
      rel.treaties = Array.isArray(rel.treaties) ? rel.treaties.slice(0, 6) : [];
      civ.relations[other.id] = rel;
    }
    civ.decisions = (Array.isArray(civ.decisions) ? civ.decisions : []).slice(-12);
    civ.series = (Array.isArray(civ.series) ? civ.series : []).slice(-36);
    if (!civ.goal || !CIV15_GOALS[civ.goal.kind]) {
      civ.goal = chooseGoalV(civ, c15.day, rng);
    }
    civ.lastDecisionDay = Math.floor(numV(civ.lastDecisionDay, -10000));
    civ.lastReformDay = Math.floor(numV(civ.lastReformDay, -10000));
    c15.civs[base.id] = civ;
  }
  for (const civ of Object.values(c15.civs)) {
    civ.goal.progressPct = round2V(goalProgressV(c15.civs, civ));
  }
  c15.chronology = (Array.isArray(c15.chronology) ? c15.chronology : [])
    .filter((e) => e && typeof e.title === 'string').slice(-200);
  c15.proposals = (Array.isArray(c15.proposals) ? c15.proposals : []).slice(-30);
  c15.jointProjects = (Array.isArray(c15.jointProjects) ? c15.jointProjects : [])
    .slice(-20);
  c15.counters = c15.counters && typeof c15.counters === 'object' ? c15.counters : {};
  for (const k of ['proposalsAccepted', 'proposalsRejected', 'jointCompleted',
    'aidGiven', 'aidReceived', 'treaties']) {
    c15.counters[k] = Math.max(0, Math.floor(numV(c15.counters[k])));
  }
  c15._v15 = 1;
  return c15;
}

function chronicleV(c15, day, category, civId, title, body) {
  c15.chronology.push({ day, year: Math.floor(day / 360) + 1, category,
    civId: civId || null, title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 600) });
  if (c15.chronology.length > 200) {
    c15.chronology.splice(0, c15.chronology.length - 200);
  }
}
function recordDecisionV(civ, day, kind, detail) {
  civ.decisions.push({ day, kind, detail: String(detail).slice(0, 240) });
  if (civ.decisions.length > 12) civ.decisions.splice(0, civ.decisions.length - 12);
}
function spendV(civ, amount, allowReserve = false) {
  const reserve = allowReserve ? 0 : civ.treasury * 0.18;
  const paid = Math.min(Math.max(0, Math.floor(amount)),
    Math.floor(Math.max(0, civ.treasury - reserve)));
  civ.treasury -= paid;
  return paid;
}

function weeklyDecisionV(state, c15, civ, rng) {
  const day = c15.day;
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
  const p = personalityOfV(civ);
  if (civ.crisis) {
    const paid = spendV(civ, civ.population * 0.02, true);
    recordDecisionV(civ, day, 'crise',
      `Resposta à crise ${civ.crisis.kind}: 🪙 ${paid.toLocaleString('pt-BR')} do tesouro.`);
    return;
  }
  if (civ.debt > civ.treasury * 0.8 && civ.debt > 10000) {
    const paid = spendV(civ, Math.min(civ.debt, civ.treasury * 0.35), true);
    civ.debt = Math.max(0, civ.debt - paid);
    civ.taxRate = clampV(civ.taxRate + 0.01, 0.06, 0.28);
    recordDecisionV(civ, day, 'divida',
      `Amortizou 🪙 ${paid.toLocaleString('pt-BR')} de dívida e ajustou impostos.`);
    return;
  }
  const foodNeed = civ.population / 1000 * 2.5;
  if (civ.stocks.alimentos < foodNeed) {
    const seller = Object.values(c15.civs)
      .filter((o) => o.id !== civ.id && o.stocks.alimentos > o.population / 1000 * 8)
      .sort((a, b) => b.stocks.alimentos - a.stocks.alimentos)[0];
    if (seller) {
      const qty = Math.min(Math.floor(foodNeed - civ.stocks.alimentos),
        Math.floor(seller.stocks.alimentos * 0.2),
        Math.floor(civ.treasury / 4));
      if (qty > 0) {
        const cost = qty * 4;
        civ.treasury -= cost;
        seller.treasury = clampV(seller.treasury + cost, 0, 50000000);
        civ.stocks.alimentos += qty; seller.stocks.alimentos -= qty;
        civ.contracts.push({ day, kind: 'importacao_alimentos',
          counterparty: seller.id, qty, coins: cost });
        civ.contracts = civ.contracts.slice(-8);
        recordDecisionV(civ, day, 'contrato',
          `Importou alimentos de ${NPC_CIVILIZATIONS.find((c) => c.id === seller.id).name}.`);
        return;
      }
    }
    recordDecisionV(civ, day, 'escassez', 'Alimentos baixos; plantio emergencial.');
    civ.resources = clampV(civ.resources + 0.3, 0, 100);
    return;
  }
  const w = p.weights;
  const scores = [
    ['infraestrutura', w.industry * (100 - civ.infrastructure) / 50],
    ['industria', w.industry * (100 - civ.economy) / 50],
    ['ciencia', (w.science + w.technology) / 2 * (100 - civ.technology) / 50
      + (civ.goal.kind === 'setor_tecnologico' ? 0.8 : 0)],
    ['educacao_saude', (w.environment + 0.7) * (100 - civ.society.qol) / 55
      + (civ.goal.kind === 'qualidade_de_vida' ? 0.8 : 0)],
    ['cultura', (100 - civ.culture) / 70 + w.diplomacy * 0.3],
    ['comercio', w.trade * (100 - civ.trade) / 50],
    ['ambiente', w.environment * 0.8],
    ['expansao', w.expansion * (civ.cities.length < 6 ? 1.15 : 0)
      + (civ.treasury > 6000000 ? 0.55 : 0)],
    ['colonia', (w.expansion + w.technology) / 2
      * (civ.technology >= 72 && civ.colonies.length < 4 ? 1.5 : 0)
      + (civ.goal.kind === 'colonizar' ? 0.7 : 0)],
  ].sort((a, b) => (b[1] + rng() * 0.15) - (a[1] + rng() * 0.15));
  const action = scores[0][0];
  if (action === 'colonia' && civ.treasury > 900000 * 1.15
      && civ.stocks.estrategicos >= 2000) {
    const paid = spendV(civ, 900000);
    if (paid >= 900000 * 0.99) {
      civ.stocks.estrategicos -= 2000;
      const colony = { name: `Colônia de ${base.capital} ${civ.colonies.length + 1}`,
        foundedDay: day, population: 12000, development: 18,
        system: 'Auriga (fictício)' };
      civ.colonies.push(colony);
      recordDecisionV(civ, day, 'colonia', `Fundou ${colony.name} com custo real.`);
      chronicleV(c15, day, 'colonizacao', civ.id,
        `${base.name} funda colônia planetária`,
        `${colony.name} nasce financiada pelo tesouro de ${base.capital} (simulada).`);
      return;
    }
    civ.treasury += paid;
  }
  if (action === 'expansao' && civ.cities.length < 6
      && civ.population > 700000 && civ.treasury > 450000 * 1.2) {
    const paid = spendV(civ, 450000);
    if (paid >= 450000 * 0.99) {
      const name = `${base.capital.split(' ').pop()} ${['Nova', 'Alta', 'do Rio', 'Serena'][civ.cities.length % 4]}`;
      civ.cities.push(name);
      civ.territoryKm2 = Math.round(civ.territoryKm2 * 1.04);
      recordDecisionV(civ, day, 'expansao', `Fundou a cidade ${name}.`);
      chronicleV(c15, day, 'sociedade', civ.id, `${base.name} funda ${name}`,
        'Nova cidade cresce com recursos do tesouro (simulada).');
      return;
    }
    civ.treasury += paid;
  }
  const budget = Math.min(civ.treasury * 0.035,
    Math.max(0, civ.lastNetDaily || 0) * 9 + civ.treasury * 0.008)
    * (0.7 + (p.openness) * 0.4);
  const paid = spendV(civ, budget);
  if (paid <= 0) {
    recordDecisionV(civ, day, 'austeridade', 'Tesouro na reserva; investimento adiado.');
    return;
  }
  const effect = clampV(paid / Math.max(1, civ.population) * 2.2, 0.05, 1.4);
  const apply = {
    infraestrutura: () => { civ.infrastructure = clampV(civ.infrastructure + effect, 0, 100); },
    industria: () => { civ.economy = clampV(civ.economy + effect * 0.8, 5, 100); },
    ciencia: () => { civ.technology = clampV(civ.technology + effect * 0.7, 0, 100); },
    educacao_saude: () => {
      civ.society.education = clampV(civ.society.education + effect, 0, 100);
      civ.society.health = clampV(civ.society.health + effect, 0, 100);
    },
    cultura: () => { civ.culture = clampV(civ.culture + effect, 0, 100); },
    comercio: () => { civ.trade = clampV(civ.trade + effect, 0, 100); },
    ambiente: () => { civ.resources = clampV(civ.resources + effect * 0.8, 0, 100); },
    expansao: () => { civ.infrastructure = clampV(civ.infrastructure + effect * 0.6, 0, 100); },
    colonia: () => { civ.technology = clampV(civ.technology + effect * 0.5, 0, 100); },
  };
  (apply[action] || apply.infraestrutura)();
  civ.investments.push({ day, kind: action, coins: paid });
  civ.investments = civ.investments.slice(-8);
  if (civ.goal.kind === 'megaprojeto') {
    if (!civ.megaproject || civ.megaproject.progressPct >= 100) {
      civ.megaproject = { name: `Megaprojeto de ${base.capital}`,
        progressPct: 0, investedCoins: 0, startedDay: day };
    }
    civ.megaproject.investedCoins += paid;
    civ.megaproject.progressPct = clampV(
      civ.megaproject.investedCoins / 3000000 * 100, 0, 100);
    if (civ.megaproject.progressPct >= 100) {
      chronicleV(c15, day, 'projeto', civ.id,
        `${base.name} conclui megaprojeto`,
        'Concluído com investimento real do tesouro ao longo do tempo.');
    }
  }
  recordDecisionV(civ, day, 'investimento',
    `Investiu 🪙 ${paid.toLocaleString('pt-BR')} em ${action} (${p.name.toLowerCase()}).`);
}

function monthlyV(state, c15, rng) {
  const day = c15.day;
  const seed = state.citySeed || state.cityName || 'city-empire';
  // Diplomacia entre civs (propostas por reputação/interesses).
  const civs = Object.values(c15.civs);
  for (let i = 0; i < civs.length; i++) {
    for (let j = i + 1; j < civs.length; j++) {
      const a = civs[i]; const b = civs[j];
      const relA = a.relations[b.id]; const relB = b.relations[a.id];
      const openness = (personalityOfV(a).openness + personalityOfV(b).openness) / 2;
      const target = clampV(relA.score + (openness - 0.55) * 18, -100, 100);
      relA.score = clampV(relA.score + (target - relA.score) * 0.08, -100, 100);
      relB.score = relA.score;
      const nameA = NPC_CIVILIZATIONS.find((c) => c.id === a.id).name;
      const nameB = NPC_CIVILIZATIONS.find((c) => c.id === b.id).name;
      const addTreaty = (kind, title) => {
        if (relA.treaties.includes(kind)) return;
        relA.treaties.push(kind); relB.treaties = [...relA.treaties];
        chronicleV(c15, day, 'diplomacia', a.id, title,
          'Acordo entre civilizações simuladas, por interesses e reputação.');
      };
      if (relA.score >= 45 && rng() < openness) {
        addTreaty('cientifico', `Cooperação científica: ${nameA} × ${nameB}`);
      } else if (relA.score >= 40
          && personalityOfV(a).weights.environment
            + personalityOfV(b).weights.environment > 2.4 && rng() < openness) {
        addTreaty('ambiental', `Acordo ambiental: ${nameA} × ${nameB}`);
      } else if (relA.score >= 60 && rng() < openness) {
        addTreaty('organizacao', `${nameA} e ${nameB} na organização internacional`);
      } else if (relA.score < 10 && relA.treaties.length && rng() < 0.35) {
        const broken = relA.treaties.pop();
        relB.treaties = [...relA.treaties];
        chronicleV(c15, day, 'diplomacia', a.id,
          `${nameA} e ${nameB} rompem tratado (${broken})`,
          'Relações frias; comércio redirecionado, sem destruição.');
      }
      // Ajuda em crise transfere moedas de verdade.
      const needy = a.crisis && b.treasury > 400000 ? a
        : b.crisis && a.treasury > 400000 ? b : null;
      if (needy && rng() < 0.5 * openness + 0.2) {
        const donor = needy === a ? b : a;
        const amount = Math.min(Math.floor(donor.treasury * 0.03), 120000);
        if (amount > 0) {
          donor.treasury -= amount;
          needy.treasury = clampV(needy.treasury + amount, 0, 50000000);
          donor.reputation = clampV(donor.reputation + 2, 0, 100);
          chronicleV(c15, day, 'diplomacia', donor.id,
            `${NPC_CIVILIZATIONS.find((c) => c.id === donor.id).name} ajuda `
            + NPC_CIVILIZATIONS.find((c) => c.id === needy.id).name,
            'Ajuda financeira real do tesouro durante a crise.');
        }
      }
    }
  }
  // Governança/objetivos/lideranças.
  for (const civ of civs) {
    const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
    civ.goal.progressPct = round2V(goalProgressV(c15.civs, civ));
    if (civ.goal.progressPct >= 100 && day - civ.goal.startedDay >= 60) {
      chronicleV(c15, day, 'objetivo', civ.id,
        `${base.name} alcança objetivo: ${civ.goal.name}`,
        'Objetivo estratégico concluído por evolução real da simulação.');
      const completed = (civ.goal.completedCount || 0) + 1;
      civ.goal = chooseGoalV(civ, day, rng);
      civ.goal.completedCount = completed;
    } else if (((civ.crisis && civ.crisis.severity >= 3)
        || civ.debt > civ.treasury * 1.5) && civ.goal.kind !== 'recuperacao'
        && !civ.goal.adapted) {
      civ.goal = { kind: 'recuperacao', name: CIV15_GOALS.recuperacao.name,
        emoji: CIV15_GOALS.recuperacao.emoji, startedDay: day, target: 100,
        progressPct: 0, adapted: true,
        completedCount: civ.goal.completedCount || 0 };
      chronicleV(c15, day, 'objetivo', civ.id,
        `${base.name} adapta objetivo estratégico`,
        'Crise/dívida leva a priorizar recuperação e estabilidade.');
    }
    const leader = civ.leaders[0];
    if (day - (leader ? leader.sinceDay : 0) >= 720
        || (civ.approval < 30 && day - civ.lastReformDay > 360 && rng() < 0.3)) {
      civ.leaderTerm += 1;
      const previous = leader ? leader.name : '—';
      civ.leaders = makeLeadersV(seed, civ.id, day, civ.leaderTerm);
      civ.lastReformDay = day;
      civ.approval = clampV(civ.approval + 3, 0, 100);
      chronicleV(c15, day, 'lideranca', civ.id,
        `Nova liderança em ${base.name}`,
        `${civ.leaders[0].name} assume o governo (antes: ${previous}); `
        + 'ministros, diplomatas e administradores renovados.');
    }
  }
}

function stepDayV(state, c15) {
  c15.day += 1;
  const day = c15.day;
  const seed = state.citySeed || state.cityName || 'city-empire';
  const civs = Object.values(c15.civs);
  let migrationPool = 0;
  const deltas = new Map();
  civs.forEach((civ, index) => {
    const rng = rngForV(seed, day, `civ15|${civ.id}`);
    const workforce = civ.population * (civ.society.employment / 100);
    const output = workforce * (0.55 + civ.infrastructure / 130
      + civ.technology / 220) / 1000;
    const mix = { alimentos: 0.34 * (0.7 + civ.resources / 160),
      energia: 0.16 * (0.7 + civ.infrastructure / 160),
      materias_primas: 0.18 * (0.6 + civ.resources / 140),
      industriais: 0.18 * (0.6 + personalityOfV(civ).weights.industry / 2.4),
      tecnologicos: 0.09 * (0.5 + civ.technology / 110),
      estrategicos: 0.05 * (civ.colonies.length ? 1.2 : 0.55) };
    const consumption = { alimentos: civ.population / 1000 * 0.20,
      energia: civ.population / 1000 * 0.09, materias_primas: output * 0.10,
      industriais: civ.population / 1000 * 0.08,
      tecnologicos: civ.population / 1000 * 0.03,
      estrategicos: civ.colonies.length * 14 };
    for (const id of COMMODITIES_V) {
      const spoilage = civ.stocks[id] * (id === 'alimentos' ? 0.002 : 0.0005);
      civ.stocks[id] = clampV(civ.stocks[id] + output * mix[id]
        - consumption[id] - spoilage, 0, 600000);
    }
    const activity = civ.population * (0.010 + civ.economy / 4200)
      * (0.8 + civ.trade / 260);
    const net = activity * civ.taxRate * 2.6
      - civ.population * (0.0042 + civ.infrastructure / 26000 + civ.society.qol / 32000)
      - civ.colonies.length * 2600 - civ.debt * 0.0004
      - (civ.crisis ? civ.population * 0.0016 * civ.crisis.severity : 0);
    if (civ.treasury + net < 0) {
      civ.debt = clampV(civ.debt - (civ.treasury + net), 0, 20000000);
      civ.treasury = 0;
    } else {
      civ.treasury = clampV(civ.treasury + net, 0, 50000000);
      if (net > 0 && civ.debt > 0) {
        const repay = Math.min(civ.debt, net * 0.3, civ.treasury * 0.2);
        civ.debt -= repay; civ.treasury -= repay;
      }
    }
    civ.lastNetDaily = Math.round(net);
    // Índices reagem devagar (mesmas regras-base p/ todas).
    civ.technology = clampV(civ.technology + civ.culture / 100 * 0.012, 0, 100);
    civ.approval = clampV(civ.approval
      + ((30 + civ.economy * 0.35 + civ.society.qol * 0.2
        - (civ.crisis ? 8 * civ.crisis.severity : 0)) - civ.approval) * 0.02, 0, 100);
    const employmentTarget = clampV(34 + civ.economy * 0.52
      + civ.infrastructure * 0.14 - (civ.crisis ? 9 * civ.crisis.severity : 0), 8, 97);
    civ.society.employment = clampV(civ.society.employment
      + (employmentTarget - civ.society.employment) * 0.02, 0, 100);
    civ.society.unemployment = clampV(100 - civ.society.employment, 0, 100);
    civ.society.education = clampV(civ.society.education
      + ((28 + civ.culture * 0.5 + civ.technology * 0.22)
        - civ.society.education) * 0.004, 0, 100);
    civ.society.health = clampV(civ.society.health
      + ((30 + civ.infrastructure * 0.55) - civ.society.health) * 0.004, 0, 100);
    civ.society.inequality = clampV(civ.society.inequality
      + ((62 - civ.culture * 0.28 - civ.society.education * 0.12)
        - civ.society.inequality) * 0.003, 4, 96);
    civ.society.satisfaction = clampV(civ.approval * 0.7
      + civ.society.employment * 0.3, 0, 100);
    civ.society.qol = clampV((civ.society.education + civ.society.health
      + civ.society.satisfaction + (100 - civ.society.inequality)) / 4, 0, 100);
    civ.society.socialDev = clampV((civ.society.qol + civ.culture
      + civ.society.education) / 3, 0, 100);
    const growth = clampV(0.00005 + (civ.approval - 50) * 0.000002
      - (civ.crisis ? 0.0002 * civ.crisis.severity : 0), -0.001, 0.0008);
    civ.population = clampV(Math.round(civ.population * (1 + growth)), 1000, 50000000);
    const outflow = civ.population * clampV(
      (civ.society.unemployment - 22) * 0.000004
      + (civ.crisis ? 0.00003 * civ.crisis.severity : 0), 0, 0.0004);
    migrationPool += outflow;
    deltas.set(civ.id, -outflow);
    for (const colony of civ.colonies) {
      colony.population = clampV(Math.round(colony.population * 1.0004), 1000, 2000000);
      colony.development = clampV(colony.development + 0.01, 0, 100);
    }
    if (civ.crisis && day >= civ.crisis.endsDay) {
      const kind = civ.crisis.kind;
      civ.crisis = null;
      chronicleV(c15, day, 'sociedade', civ.id,
        `${NPC_CIVILIZATIONS.find((c) => c.id === civ.id).name} supera crise ${kind}`,
        'Recuperação sem perda permanente de progresso.');
    } else if (!civ.crisis && rng() < 0.0012) {
      const kind = ['sanitaria', 'economica', 'energia', 'climatica'][Math.floor(rng() * 4)];
      civ.crisis = { kind, severity: 1 + Math.floor(rng() * 2),
        startedDay: day, endsDay: day + 14 + Math.floor(rng() * 20) };
      chronicleV(c15, day, 'sociedade', civ.id,
        `Crise ${kind} em ${NPC_CIVILIZATIONS.find((c) => c.id === civ.id).name}`,
        'Resposta organizada ao longo dos próximos dias (abstrata, sem destruição).');
    }
    if ((day + index) % 7 === 0 && day !== civ.lastDecisionDay) {
      civ.lastDecisionDay = day;
      weeklyDecisionV(state, c15, civ, rng);
    }
    if (day % 30 === 0) {
      civ.series.push({ day, economy: round2V(civ.economy),
        technology: round2V(civ.technology), qol: round2V(civ.society.qol),
        population: Math.round(civ.population),
        treasury: Math.round(civ.treasury), approval: round2V(civ.approval) });
      if (civ.series.length > 36) civ.series.splice(0, civ.series.length - 36);
    }
  });
  if (migrationPool > 0) {
    const weights = civs.map((c) => Math.max(0.01,
      c.society.qol / 100 * (c.society.employment / 100) * (c.crisis ? 0.2 : 1)));
    const total = weights.reduce((s, w) => s + w, 0);
    civs.forEach((civ, i) => {
      const delta = (deltas.get(civ.id) || 0) + migrationPool * weights[i] / total;
      civ.population = clampV(Math.round(civ.population + delta), 1000, 50000000);
      civ.society.migrationNet = Math.round(delta);
    });
  }
  if (day % 30 === 0) monthlyV(state, c15, rngForV(seed, day, 'civ15-monthlyV'));
}

export function civStepDays(state, days, now) {
  const c15 = ensureCivilizations(state, now);
  const total = clampV(Math.floor(numV(days)), 0, 36500);
  for (let i = 0; i < total; i++) stepDayV(state, c15);
  return c15;
}
export function civEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const c15 = ensureCivilizations(state, now);
  const elapsedHours = (now - (c15.lastAt || now)) / 3600000;
  if (elapsedHours < 1) return [];
  const hours = Math.min(24, elapsedHours);
  c15.lastAt = elapsedHours > 24 ? now : (c15.lastAt || now) + hours * 3600000;
  c15.hourCarry += hours;
  const days = Math.floor(c15.hourCarry / 24);
  if (days <= 0) return [];
  c15.hourCarry -= days * 24;
  const before = c15.chronology.length;
  for (let i = 0; i < days; i++) stepDayV(state, c15);
  return c15.chronology.slice(before).map((e) => `🏳️ ${e.title}`);
}
export function civOffline(state, offlineResult, now) {
  const c15 = ensureCivilizations(state, now);
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return [];
  // Mesmo teto de 8h do restante do jogo (effectiveMs já vem limitado).
  const hours = (offlineResult.effectiveMs / 3600000) * 0.5;
  c15.hourCarry += hours;
  const days = Math.floor(c15.hourCarry / 24);
  c15.lastAt = now;
  if (days <= 0) return [];
  c15.hourCarry -= days * 24;
  const before = c15.chronology.length;
  for (let i = 0; i < days; i++) stepDayV(state, c15);
  return c15.chronology.slice(before).map((e) => `🏳️ ${e.title}`);
}

// Bandeira gerada por código (SVG inline, sem asset externo).
export function civFlagSvg(civ, width = 72, height = 48) {
  const [a, b, c] = civ.flag.colors;
  const pattern = civ.flag.pattern;
  let shapes = '';
  if (pattern === 'faixas_verticais') {
    shapes = `<rect width="${width / 3}" height="${height}" fill="${a}"/>`
      + `<rect x="${width / 3}" width="${width / 3}" height="${height}" fill="${b}"/>`
      + `<rect x="${width * 2 / 3}" width="${width / 3}" height="${height}" fill="${c}"/>`;
  } else if (pattern === 'circulo_central') {
    shapes = `<rect width="${width}" height="${height}" fill="${a}"/>`
      + `<circle cx="${width / 2}" cy="${height / 2}" r="${height * 0.34}" fill="${b}"/>`;
  } else if (pattern === 'diagonal') {
    shapes = `<rect width="${width}" height="${height}" fill="${a}"/>`
      + `<polygon points="0,${height} ${width},0 ${width},${height * 0.45} 0,${height}" fill="${b}"/>`
      + `<polygon points="0,${height} ${width},${height * 0.45} ${width},${height}" fill="${c}"/>`;
  } else if (pattern === 'triangulo') {
    shapes = `<rect width="${width}" height="${height}" fill="${b}"/>`
      + `<polygon points="0,0 ${width * 0.55},${height / 2} 0,${height}" fill="${a}"/>`
      + `<rect y="${height * 0.78}" width="${width}" height="${height * 0.22}" fill="${c}"/>`;
  } else {
    shapes = `<rect width="${width}" height="${height / 3}" fill="${a}"/>`
      + `<rect y="${height / 3}" width="${width}" height="${height / 3}" fill="${b}"/>`
      + `<rect y="${height * 2 / 3}" width="${width}" height="${height / 3}" fill="${c}"/>`;
  }
  return `<svg viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" `
    + `style="border-radius:6px;border:1px solid rgba(0,0,0,.25)" role="img" `
    + `aria-label="Bandeira gerada por código">${shapes}`
    + `<text x="${width / 2}" y="${height / 2 + 7}" font-size="18" `
    + `text-anchor="middle">${civ.flag.symbol}</text></svg>`;
}

export function evaluateCivProposal(civ, kind, { relation = 0,
  reputation = 50, amount = 0 } = {}) {
  const p = personalityOfV(civ);
  if (kind === 'romper_tratado') {
    return { accepted: true, score: 100,
      reason: 'Romper é direito de quem propõe; a relação esfria.' };
  }
  let score = relation * 0.55 + (reputation - 50) * 0.35 + p.openness * 22;
  const reasons = [`personalidade ${p.name.toLowerCase()}`];
  if (kind === 'alianca') score += p.weights.diplomacy * 9 - p.weights.isolation * 14;
  else if (kind === 'tratado_comercial') score += p.weights.trade * 11 - p.weights.isolation * 10;
  else if (kind === 'cooperacao_cientifica') score += (p.weights.science + p.weights.technology) * 6;
  else if (kind === 'acordo_ambiental') score += p.weights.environment * 11;
  else if (kind === 'organizacao') score += p.weights.diplomacy * 12 - p.weights.isolation * 16;
  else if (kind === 'solicitar_ajuda') {
    const canAfford = civ.treasury > amount * 4 && amount > 0;
    score += (civ.crisis ? -18 : 6) + (canAfford ? 14 : -45);
    reasons.push(canAfford ? 'tesouro comporta' : 'tesouro não comporta');
  } else if (kind === 'oferecer_ajuda') score += amount > 0 ? 34 : -60;
  if (civ.crisis && kind !== 'oferecer_ajuda') score -= 10;
  const accepted = score >= 28;
  return { accepted, score: round2V(score),
    reason: `${accepted ? 'Aceita' : 'Recusa'} por ${reasons.join(', ')} `
      + `(relação ${Math.round(relation)}).` };
}

export function proposeToCivilization(state, civId, kind, amount = 0, now) {
  const c15 = ensureCivilizations(state, now);
  const w = ensureWorld(state, now);
  const civ = c15.civs[civId];
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
  if (!civ || !base || !CIV15_PROPOSALS[kind]) {
    return { ok: false, error: 'Civilização ou proposta desconhecida.' };
  }
  const value = clampV(Math.floor(numV(amount)), 0, 500000);
  if ((kind === 'solicitar_ajuda' || kind === 'oferecer_ajuda') && value < 100) {
    return { ok: false, error: 'Informe ajuda de pelo menos 🪙 100.' };
  }
  if (kind === 'oferecer_ajuda' && Math.floor(state.coins) < value) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  const diplomacy = w.diplomacy[civId];
  const evaluation = evaluateCivProposal(civ, kind,
    { relation: diplomacy.relation, amount: value });
  let transfer = 0;
  if (evaluation.accepted) {
    if (kind === 'solicitar_ajuda') {
      transfer = Math.min(value, Math.floor(civ.treasury * 0.25));
      civ.treasury -= transfer;
      state.coins += transfer;
      c15.counters.aidReceived += transfer;
    } else if (kind === 'oferecer_ajuda') {
      transfer = value;
      state.coins -= value;
      civ.treasury = clampV(civ.treasury + value, 0, 50000000);
      c15.counters.aidGiven += value;
    }
    const treatyMap = { alianca: 'alliance', tratado_comercial: 'comercial',
      cooperacao_cientifica: 'cientifico', acordo_ambiental: 'ambiental' };
    if (kind === 'alianca') diplomacy.alliance = true;
    else if (treatyMap[kind]) diplomacy.treaties[treatyMap[kind]] = true;
    else if (kind === 'romper_tratado') {
      diplomacy.alliance = false;
      diplomacy.treaties = { comercial: false, cientifico: false, ambiental: false };
      diplomacy.relation = clampV(diplomacy.relation - 12, -100, 100);
    }
    if (kind !== 'romper_tratado') {
      diplomacy.relation = clampV(diplomacy.relation
        + (kind === 'oferecer_ajuda' ? 7 : 5), -100, 100);
    }
    c15.counters.proposalsAccepted += 1;
    if (treatyMap[kind] || kind === 'organizacao') c15.counters.treaties += 1;
    chronicleV(c15, c15.day, 'diplomacia', civId,
      `${base.name} aceita sua proposta: ${CIV15_PROPOSALS[kind]}`,
      evaluation.reason);
  } else {
    diplomacy.relation = clampV(diplomacy.relation - 1, -100, 100);
    c15.counters.proposalsRejected += 1;
  }
  c15.proposals.push({ day: c15.day, civId, kind, amount: value,
    status: evaluation.accepted ? 'accepted' : 'rejected',
    response: evaluation.reason, transfer });
  c15.proposals = c15.proposals.slice(-30);
  return { ok: true, accepted: evaluation.accepted, transfer,
    response: evaluation.reason };
}

export function createJointProjectLocal(state, civId, kind, title, goalCoins, now) {
  const c15 = ensureCivilizations(state, now);
  const w = ensureWorld(state, now);
  const civ = c15.civs[civId];
  if (!civ || !CIV15_JOINT_KINDS[kind]) {
    return { ok: false, error: 'Civilização ou projeto desconhecido.' };
  }
  const cleanTitle = String(title || '').trim().slice(0, 80);
  if (cleanTitle.length < 3) return { ok: false, error: 'Dê um título ao projeto.' };
  const goal = clampV(Math.floor(numV(goalCoins)), 1000, 10000000);
  const evaluation = evaluateCivProposal(civ,
    kind === 'pesquisa' ? 'cooperacao_cientifica'
      : kind === 'ambiente' ? 'acordo_ambiental' : 'tratado_comercial',
    { relation: w.diplomacy[civId].relation });
  if (!evaluation.accepted) {
    return { ok: false, error: `A civilização recusou: ${evaluation.reason}` };
  }
  const civShare = Math.min(Math.floor(goal / 2),
    Math.floor(civ.treasury * 0.82));
  civ.treasury -= civShare;
  const project = { id: `jp${c15.day}-${c15.jointProjects.length + 1}-${hashV(cleanTitle) % 9999}`,
    civId, kind, title: cleanTitle, goalCoins: goal,
    fundedCiv: civShare, fundedPlayer: 0, status: 'open',
    createdDay: c15.day };
  c15.jointProjects.push(project);
  recordDecisionV(civ, c15.day, 'projeto_conjunto',
    `Entrou em "${cleanTitle}" com 🪙 ${civShare.toLocaleString('pt-BR')} (escrow).`);
  return { ok: true, project, response: evaluation.reason };
}
export function contributeJointLocal(state, projectId, coins, now) {
  const c15 = ensureCivilizations(state, now);
  const project = c15.jointProjects.find((p) => p.id === projectId);
  if (!project || project.status !== 'open') {
    return { ok: false, error: 'Projeto conjunto não encontrado ou encerrado.' };
  }
  const value = clampV(Math.floor(numV(coins)), 1, 10000000);
  if (Math.floor(state.coins) < value) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  state.coins -= value;
  project.fundedPlayer += value;
  let completed = false;
  if (project.fundedPlayer + project.fundedCiv >= project.goalCoins) {
    project.status = 'completed';
    completed = true;
    c15.counters.jointCompleted += 1;
    const civ = c15.civs[project.civId];
    const w = ensureWorld(state, now);
    w.diplomacy[project.civId].relation = clampV(
      w.diplomacy[project.civId].relation + 8, -100, 100);
    if (project.kind === 'pesquisa') civ.technology = clampV(civ.technology + 0.8, 0, 100);
    if (project.kind === 'infraestrutura' || project.kind === 'comercio') {
      civ.infrastructure = clampV(civ.infrastructure + 0.8, 0, 100);
    }
    chronicleV(c15, c15.day, 'projeto', project.civId,
      `Projeto conjunto concluído: ${project.title}`,
      'Escrow dos dois lados aplicado ao projeto; relação melhorou.');
  }
  return { ok: true, project, completed };
}
export function cancelJointLocal(state, projectId, now) {
  const c15 = ensureCivilizations(state, now);
  const project = c15.jointProjects.find((p) => p.id === projectId);
  if (!project || project.status !== 'open') {
    return { ok: false, error: 'Projeto conjunto não encontrado ou encerrado.' };
  }
  state.coins += project.fundedPlayer;
  const civ = c15.civs[project.civId];
  civ.treasury = clampV(civ.treasury + project.fundedCiv, 0, 50000000);
  project.status = 'cancelled';
  return { ok: true, project };
}

export function civChronology(state, { category = null, civId = null } = {}, now) {
  const c15 = ensureCivilizations(state, now);
  return c15.chronology
    .filter((e) => (!category || e.category === category)
      && (!civId || e.civId === civId))
    .slice().reverse();
}
export function civilizationsPanel(state, now) {
  const c15 = ensureCivilizations(state, now);
  const w = ensureWorld(state, now);
  return {
    day: c15.day, year: Math.floor(c15.day / 360) + 1,
    honestyNote: 'Civilizações simuladas offline por regras determinísticas '
      + '(não são jogadores reais). Com servidor, a versão autoritativa '
      + 'vive no mundo vivo; este espelho funciona sem internet.',
    personalities: CIV15_PERSONALITIES,
    proposalKinds: CIV15_PROPOSALS, jointKinds: CIV15_JOINT_KINDS,
    counters: c15.counters,
    civs: NPC_CIVILIZATIONS.map((base) => {
      const civ = c15.civs[base.id];
      const p = personalityOfV(civ);
      return { ...base, simulated: true, personality: civ.personality,
        personalityName: p.name, personalityEmoji: p.emoji,
        flag: civ.flag, flagSvg: civFlagSvg(civ), traits: civ.traits,
        territoryKm2: civ.territoryKm2, population: Math.round(civ.population),
        economy: round2V(civ.economy), infrastructure: round2V(civ.infrastructure),
        technology: round2V(civ.technology), culture: round2V(civ.culture),
        resources: round2V(civ.resources), trade: round2V(civ.trade),
        approval: round2V(civ.approval), treasury: Math.round(civ.treasury),
        debt: Math.round(civ.debt), taxRate: round2V(civ.taxRate),
        stocks: Object.fromEntries(COMMODITIES_V.map((id) => [id,
          Math.round(civ.stocks[id])])),
        society: Object.fromEntries(Object.entries(civ.society)
          .map(([k, v]) => [k, round2V(v)])),
        colonies: civ.colonies, cities: civ.cities, leaders: civ.leaders,
        goal: { ...civ.goal, progressPct: round2V(goalProgressV(c15.civs, civ)) },
        reputation: round2V(civ.reputation), crisis: civ.crisis,
        decisions: civ.decisions.slice(-6), series: civ.series,
        contracts: civ.contracts.slice(-4), megaproject: civ.megaproject,
        relationWithYou: Math.round(w.diplomacy[base.id].relation),
        relations: Object.entries(civ.relations).map(([id, rel]) => ({
          id, name: NPC_CIVILIZATIONS.find((c) => c.id === id).name,
          score: Math.round(rel.score), treaties: rel.treaties })) };
    }),
    chronology: c15.chronology.slice().reverse(),
    proposals: c15.proposals.slice().reverse(),
    jointProjects: c15.jointProjects.slice().reverse(),
  };
}
export function civMetric(state, metric, now) {
  const c15 = ensureCivilizations(state, now);
  if (metric === 'civ15Treaties') return c15.counters.treaties;
  if (metric === 'civ15Joint') return c15.counters.jointCompleted;
  if (metric === 'civ15Aid') return c15.counters.aidGiven;
  if (metric === 'civ15Proposals') return c15.counters.proposalsAccepted;
  return 0;
}
