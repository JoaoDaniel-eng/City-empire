// City Empire — Fase 28: economia, sociedade e governança em escala
// universal (cliente offline determinístico). CAMADA UNIVERSAL sobre o
// que já existe — não duplica mercados (F10/F11), comércio regional
// (F25), organizações/legislação (F24), governos regionais (F21),
// sociedade/cultura (F17), economia/dívida (F8) nem civilizações
// autônomas (F15/F27): consolida mercados inter-regionais com oferta/
// demanda/preço/logística próprios, integração econômica entre
// civilizações (tratados, fornecimento, contratos, investimento,
// tarifas, sanções abstratas com teto, blocos), governança federada em
// 7 níveis com orçamento/competências, políticas públicas com efeitos
// mensuráveis e trade-offs, desenvolvimento humano em escala maior
// (crescimento econômico NÃO garante desenvolvimento social), cultura
// e intercâmbio, crises de governança como consequência de sistemas e
// decisões (nunca punição aleatória constante) com recuperação sem
// destruição de progresso, e painel de administração universal com
// filtros. Conservação testada: comércio/crédito/investimento só
// transferem moedas/estoques existentes; taxas são sinks declarados;
// inflação limitada por construção. IA determinística por regras, sem
// API externa paga; jogador no controle. Offline no teto de 8h;
// migração apenas aditiva (state.universal28, _v28). Civilizações
// simuladas rotuladas nos mesmos tetos; ~zero jogadores reais.
import { NPC_CIVILIZATIONS } from './world.js';
import { ensureCivilizations } from './civilizations.js';
import { ensureReg25, REG25_REGION_DEFS } from './regions25.js';
import { ensureHuman, HUM17_CIV_CULTURES } from './human.js';
import { ensureEcosystems, ecoGlobalIndices } from './ecosystems.js';

const clamp28 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num28 = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round28 = (v) => Math.round(v * 100) / 100;
function hash28(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const UNI28_LIMITS = { civs: 6, regions: 9, agreements: 24,
  credits: 12, crises: 12, history: 240, series: 72,
  maxDaysPerCall: 3650, prestigeCap: 1e9, inventoryPerCommodity: 500000,
  sanctionCapPct: 15, tariffMax: 0.25, priceIndexMin: 0.5,
  priceIndexMax: 2 };
export const UNI28_COMMODITIES = {
  alimentos: { name: '🌾 Alimentos', basePrice: 4 },
  energia: { name: '⚡ Energia', basePrice: 6 },
  materias_primas: { name: '⛏️ Matérias-primas', basePrice: 5 },
  industriais: { name: '🏭 Industriais', basePrice: 9 },
  tecnologicos: { name: '💠 Tecnológicos', basePrice: 16 },
  estrategicos: { name: '🛰️ Estratégicos', basePrice: 24 },
};
export const UNI28_POLICY_AREAS = {
  tributacao: { name: '🧾 Tributação', desc: 'Mais tributo financia serviços, mas pesa na aprovação e no comércio.' },
  comercio: { name: '⚓ Comércio', desc: 'Abertura comercial amplia mercados e dependência externa.' },
  educacao: { name: '🎓 Educação', desc: 'Educação eleva produtividade, inovação e mobilidade.' },
  saude: { name: '🏥 Saúde', desc: 'Saúde eleva qualidade de vida e expectativa de vida.' },
  seguranca: { name: '🛡️ Segurança', desc: 'Segurança protege infraestrutura; excesso pesa na liberdade.' },
  ambiente: { name: '🌿 Meio ambiente', desc: 'Proteção ambiental recupera ecossistemas e limita indústria suja.' },
  tecnologia: { name: '🔬 Tecnologia', desc: 'Tecnologia acelera inovação e desloca profissões antigas.' },
  migracao: { name: '🧳 Migração', desc: 'Acolhimento amplia força de trabalho e exige habitação/serviços.' },
  infraestrutura: { name: '🏗️ Infraestrutura', desc: 'Infraestrutura reduz logística e gargalos entre regiões.' },
  distribuicao: { name: '⚖️ Distribuição de recursos', desc: 'Distribuição reduz desigualdade e custa orçamento.' },
  direitos: { name: '🕊️ Direitos e responsabilidades', desc: 'Direitos ampliam confiança e participação, sem privilégio de crença.' },
};
export const UNI28_GOV_LEVELS = {
  local: { name: '🏘️ Governo local', scope: 'cidades e bairros',
    competence: 'serviços urbanos, habitação, coleta, cultura local' },
  regional: { name: '🗺️ Governo regional', scope: 'regiões do planeta',
    competence: 'transporte regional, água, parques, desenvolvimento' },
  planetario: { name: '🌍 Administração planetária', scope: 'planeta natal',
    competence: 'clima, oceanos, defesa civil, padrões sanitários' },
  interestelar: { name: '🛰️ Administração interestelar', scope: 'sistemas e colônias',
    competence: 'rotas, colônias, habitats, comunicação entre sistemas' },
  central: { name: '🏛️ Governo central', scope: 'todo o império',
    competence: 'tributação geral, moeda, estratégia, direitos' },
  organizacoes: { name: '🌐 Organizações internacionais', scope: 'entre civilizações',
    competence: 'tratados, mediação, padrões de comércio e ciência' },
  universal: { name: '🌌 Instituições universais', scope: 'escala cósmica',
    competence: 'legislação interestelar, fundos coletivos, estabilidade' },
};
export const UNI28_AGREEMENT_KINDS = {
  tratado_comercial: { name: '📜 Tratado comercial', tariffCut: 0.5,
    flow: 0.004, risk: 'dependência de parceiro em crise' },
  fornecimento: { name: '🚚 Acordo de fornecimento', tariffCut: 0.3,
    flow: 0.006, risk: 'escassez do fornecedor interrompe o fluxo' },
  contrato_longo: { name: '🖋️ Contrato de longo prazo', tariffCut: 0.4,
    flow: 0.005, risk: 'preço fixo pode ficar desfavorável' },
  investimento_estrangeiro: { name: '💹 Investimento estrangeiro', tariffCut: 0.1,
    flow: 0.003, risk: 'retorno cai se a civilização entrar em crise' },
  projeto_compartilhado: { name: '🏗️ Projeto compartilhado', tariffCut: 0.2,
    flow: 0.004, risk: 'custos de coordenação entre governos' },
  mercado_integrado: { name: '🔗 Mercado integrado', tariffCut: 0.8,
    flow: 0.008, risk: 'choques de preço se propagam entre mercados' },
  bloco_economico: { name: '🧱 Bloco econômico', tariffCut: 0.9,
    flow: 0.010, risk: 'regras do bloco limitam tarifas próprias' },
};
export const UNI28_CRISIS_KINDS = {
  fiscal: '💸 Crise fiscal', instabilidade: '🏛️ Instabilidade política',
  descontentamento: '😠 Descontentamento social',
  desigualdade: '⚖️ Desigualdade elevada', corrupcao: '🕳️ Corrupção',
  administrativa: '🗂️ Falha administrativa',
  institucional: '⚔️ Conflito institucional',
  separatismo: '🧩 Movimento separatista abstrato',
};
export const UNI28_HONESTY = 'A Fase 28 consolida economia, sociedade '
  + 'e governança em escala universal sobre os sistemas existentes — '
  + 'não cria um segundo jogo. Mercados, crédito, investimento e '
  + 'comércio só transferem moedas e estoques que já existem '
  + '(conservação testada); taxas e logística são custos declarados; '
  + 'a inflação é limitada por construção e nenhum recurso infinito '
  + 'é criado. Crescimento econômico não garante desenvolvimento '
  + 'social: educação, saúde, distribuição e direitos decidem. '
  + 'Crises de governança nascem de causas identificáveis nos '
  + 'sistemas e decisões, com respostas e recuperação — nunca '
  + 'destroem cidades nem roubam progresso; sanções são abstratas e '
  + 'limitadas a 15% coordenados. Políticas não dão privilégio a '
  + 'nenhuma crença. IA determinística por regras, sem API externa '
  + 'paga, e você mantém o controle. Hoje há ~zero jogadores reais; '
  + 'as outras civilizações são simuladas e rotuladas, nos mesmos '
  + 'tetos que você.';

function defaultUni28(now) {
  return { v: 1, day: 0, hourCarry: 0, prestige: 0,
    priceIndex: 1, inflationAnnualPct: 0,
    policies: Object.fromEntries(Object.keys(UNI28_POLICY_AREAS)
      .map((k) => [k, 0])),
    budget: { pool: 0, spentTotal: 0,
      shares: { local: 18, regional: 16, planetario: 12,
        interestelar: 12, central: 20, organizacoes: 10,
        universal: 12 } },
    markets: {}, society: {}, culture: {}, agreements: [],
    credits: [], sanctions: [], tariffs: {}, crises: [],
    inventory: Object.fromEntries(Object.keys(UNI28_COMMODITIES)
      .map((k) => [k, 0])),
    finance: { tradeVolume: 0, feesSink: 0, logisticsSink: 0,
      tariffsCollected: 0, creditLent: 0, creditRepaid: 0,
      creditLost: 0, investmentReturns: 0, exchangeSpent: 0 },
    counters: { trades: 0, agreements: 0, credits: 0, crises: 0,
      crisesResolved: 0, reforms: 0, exchanges: 0, sanctions: 0,
      policiesChanged: 0, marketDays: 0 },
    history: [], series: [], lastAt: now || 0, nextId: 1 };
}
function marketTraits28(def) {
  const h = hash28(def.id);
  const distance = num28(def.distance);
  return { distance,
    logisticsPct: round28(clamp28(0.01 + distance / 900, 0.01, 0.09)),
    taxPct: round28(0.01 + h * 0.03),
    restriction: distance > 45 ? 'licença interestelar'
      : distance > 20 ? 'inspeção de carga' : 'livre circulação',
    competition: Math.round(35 + h * 55),
    infra: Math.round(clamp28(78 - distance * 0.7 + h * 18, 15, 95)) };
}
function societyDefaults28(civ) {
  const s = civ.society || {};
  return { qol: clamp28(num28(s.qol, 55), 0, 100),
    education: clamp28(num28(s.education, 50), 0, 100),
    health: clamp28(num28(s.health, 52), 0, 100),
    employment: clamp28(num28(s.employment, 62), 0, 100),
    inequality: clamp28(num28(s.inequality, 46), 0, 100),
    mobility: 45, housing: 55, security: 58, culture: clamp28(
      num28(civ.culture, 40), 0, 100), services: 52,
    technology: clamp28(num28(civ.technology, 35), 0, 100),
    stability: clamp28(num28(civ.approval, 55), 0, 100),
    corruption: 30, development: 50 };
}

export function ensureUniversal28(state, now) {
  if (state.universal28 && state.universal28._v28 === 1
      && state.universal28.markets) return state.universal28;
  const c15 = ensureCivilizations(state, now);
  ensureReg25(state, now);
  ensureHuman(state, now);
  ensureEcosystems(state, now);
  const raw = state.universal28 && typeof state.universal28 === 'object'
    ? state.universal28 : {};
  const base = defaultUni28(now);
  const u = { ...base, ...raw };
  u.day = clamp28(Math.floor(num28(raw.day)), 0, 3650000);
  u.hourCarry = clamp28(num28(raw.hourCarry), 0, 23.99);
  u.prestige = clamp28(Math.floor(num28(raw.prestige)), 0,
    UNI28_LIMITS.prestigeCap);
  u.priceIndex = clamp28(num28(raw.priceIndex, 1),
    UNI28_LIMITS.priceIndexMin, UNI28_LIMITS.priceIndexMax);
  u.inflationAnnualPct = clamp28(num28(raw.inflationAnnualPct), -20, 40);
  u.policies = { ...base.policies };
  for (const k of Object.keys(UNI28_POLICY_AREAS)) {
    u.policies[k] = clamp28(Math.round(num28(
      raw.policies && raw.policies[k])), -2, 2);
  }
  u.budget = { pool: clamp28(Math.floor(num28(
      raw.budget && raw.budget.pool)), 0, 1e12),
    spentTotal: clamp28(Math.floor(num28(
      raw.budget && raw.budget.spentTotal)), 0, 1e12),
    shares: { ...base.budget.shares } };
  for (const k of Object.keys(UNI28_GOV_LEVELS)) {
    u.budget.shares[k] = clamp28(num28(
      raw.budget && raw.budget.shares && raw.budget.shares[k],
      base.budget.shares[k]), 0, 60);
  }
  u.markets = {};
  for (const def of REG25_REGION_DEFS.slice(0, UNI28_LIMITS.regions)) {
    const saved = raw.markets && raw.markets[def.id]
      && typeof raw.markets[def.id] === 'object' ? raw.markets[def.id] : {};
    u.markets[def.id] = { ...marketTraits28(def),
      priceDrift: clamp28(num28(saved.priceDrift, 1), 0.6, 1.7),
      volume: clamp28(Math.floor(num28(saved.volume)), 0, 1e12),
      trades: clamp28(Math.floor(num28(saved.trades)), 0, 1e9) };
  }
  u.society = {}; u.culture = {};
  for (const baseCiv of NPC_CIVILIZATIONS) {
    const civ = c15.civs[baseCiv.id];
    const saved = raw.society && raw.society[baseCiv.id]
      && typeof raw.society[baseCiv.id] === 'object'
      ? raw.society[baseCiv.id] : {};
    const soc = { ...societyDefaults28(civ), ...saved };
    for (const k of Object.keys(societyDefaults28(civ))) {
      soc[k] = clamp28(num28(soc[k], societyDefaults28(civ)[k]), 0, 100);
    }
    u.society[baseCiv.id] = soc;
    const cult = raw.culture && raw.culture[baseCiv.id]
      && typeof raw.culture[baseCiv.id] === 'object'
      ? raw.culture[baseCiv.id] : {};
    u.culture[baseCiv.id] = {
      integration: clamp28(num28(cult.integration, 30), 0, 100),
      tension: clamp28(num28(cult.tension, 25), 0, 100),
      exchanges: clamp28(Math.floor(num28(cult.exchanges)), 0, 1e6),
      lastExchangeDay: Math.floor(num28(cult.lastExchangeDay, -10000)) };
  }
  const cleanList = (list, cap) => (Array.isArray(list) ? list : [])
    .filter((x) => x && typeof x === 'object').slice(-cap);
  u.agreements = cleanList(raw.agreements, UNI28_LIMITS.agreements)
    .filter((a) => UNI28_AGREEMENT_KINDS[a.kind]
      && NPC_CIVILIZATIONS.some((c) => c.id === a.civId));
  u.credits = cleanList(raw.credits, UNI28_LIMITS.credits)
    .filter((c) => NPC_CIVILIZATIONS.some((x) => x.id === c.civId));
  u.sanctions = cleanList(raw.sanctions, 12)
    .filter((s) => NPC_CIVILIZATIONS.some((x) => x.id === s.civId));
  u.crises = cleanList(raw.crises, UNI28_LIMITS.crises)
    .filter((c) => UNI28_CRISIS_KINDS[c.kind]);
  u.tariffs = {};
  for (const baseCiv of NPC_CIVILIZATIONS) {
    u.tariffs[baseCiv.id] = clamp28(num28(
      raw.tariffs && raw.tariffs[baseCiv.id], 0.05), 0,
      UNI28_LIMITS.tariffMax);
  }
  u.inventory = { ...base.inventory };
  for (const k of Object.keys(UNI28_COMMODITIES)) {
    u.inventory[k] = clamp28(Math.floor(num28(
      raw.inventory && raw.inventory[k])), 0,
      UNI28_LIMITS.inventoryPerCommodity);
  }
  u.finance = { ...base.finance,
    ...(raw.finance && typeof raw.finance === 'object' ? raw.finance : {}) };
  for (const k of Object.keys(u.finance)) {
    u.finance[k] = clamp28(Math.floor(num28(u.finance[k])), 0, 1e12);
  }
  u.counters = { ...base.counters,
    ...(raw.counters && typeof raw.counters === 'object'
      ? raw.counters : {}) };
  for (const k of Object.keys(u.counters)) {
    u.counters[k] = clamp28(Math.floor(num28(u.counters[k])), 0, 1e12);
  }
  u.history = cleanList(raw.history, UNI28_LIMITS.history)
    .filter((h) => typeof h.title === 'string');
  u.series = cleanList(raw.series, UNI28_LIMITS.series);
  u.nextId = Math.max(1, Math.floor(num28(raw.nextId, 1)));
  u.lastAt = num28(raw.lastAt, now || state.lastTick || 0);
  u._v28 = 1;
  state.universal28 = u;
  return u;
}

function record28(u, category, title, reason, consequence) {
  u.history.push({ day: u.day, category,
    title: String(title).slice(0, 200),
    reason: String(reason || '').slice(0, 320),
    consequence: String(consequence || '').slice(0, 320) });
  if (u.history.length > UNI28_LIMITS.history) {
    u.history.splice(0, u.history.length - UNI28_LIMITS.history);
  }
}
function civOf28(state, civId) {
  return state.civilizations && state.civilizations.civs[civId];
}
function supplyDemand28(state, commodity) {
  let supply = 0; let demand = 0;
  for (const civ of Object.values(state.civilizations.civs)) {
    const stock = num28(civ.stocks[commodity]);
    const need = civ.population / 1000
      * (commodity === 'alimentos' ? 2.5 : 1.2);
    supply += stock; demand += need;
  }
  return { supply, demand,
    scarcity: clamp28(demand / Math.max(1, supply), 0.2, 5) };
}
export function uni28MarketQuote(state, regionId, commodity, now) {
  const u = ensureUniversal28(state, now);
  const def = REG25_REGION_DEFS.find((r) => r.id === regionId);
  const com = UNI28_COMMODITIES[commodity];
  if (!def || !com) return null;
  const market = u.markets[regionId];
  const sd = supplyDemand28(state, commodity);
  const scarcityFactor = clamp28(0.7 + sd.scarcity * 0.35, 0.75, 2.2);
  const price = round28(com.basePrice * u.priceIndex
    * market.priceDrift * scarcityFactor);
  const dependency = round28(clamp28(sd.scarcity * 28
    + market.distance * 0.4, 0, 100));
  const opportunity = Math.round(clamp28(
    (sd.scarcity - 0.8) * 45 + market.competition * 0.3
    - market.logisticsPct * 220, 0, 100));
  return { regionId, regionName: def.name, kind: def.kind,
    systemId: def.systemId || 'origem', commodity,
    commodityName: com.name, price, supply: Math.floor(sd.supply),
    demand: Math.floor(sd.demand), scarcity: round28(sd.scarcity),
    volume: market.volume, trades: market.trades,
    logisticsPct: market.logisticsPct, taxPct: market.taxPct,
    restriction: market.restriction, dependency,
    competition: market.competition, infra: market.infra,
    opportunity, distance: market.distance };
}

// Comércio do jogador num mercado inter-regional: compra transfere
// estoque de uma civilização simulada e moedas para o tesouro dela;
// venda faz o inverso. Logística + taxa são sinks declarados.
export function uni28MarketTrade(state, regionId, commodity, side, qty,
  now) {
  const u = ensureUniversal28(state, now);
  const quote = uni28MarketQuote(state, regionId, commodity, now);
  if (!quote) return { ok: false, error: 'Mercado ou mercadoria inválidos.' };
  const amount = clamp28(Math.floor(num28(qty)), 1, 100000);
  const civs = Object.values(state.civilizations.civs);
  if (side === 'buy') {
    const seller = [...civs].sort((a, b) =>
      num28(b.stocks[commodity]) - num28(a.stocks[commodity]))[0];
    const available = Math.floor(num28(seller.stocks[commodity]));
    const bought = Math.min(amount, available,
      UNI28_LIMITS.inventoryPerCommodity - u.inventory[commodity]);
    if (bought <= 0) {
      return { ok: false, error: 'Sem oferta ou inventário universal cheio.' };
    }
    const gross = Math.ceil(bought * quote.price);
    const logistics = Math.ceil(gross * quote.logisticsPct);
    const tax = Math.ceil(gross * quote.taxPct);
    const total = gross + logistics + tax;
    if (Math.floor(state.coins) < total) {
      return { ok: false, error: `Moedas insuficientes (precisa 🪙 ${total.toLocaleString('pt-BR')}).` };
    }
    state.coins = Math.floor(state.coins) - total;
    seller.treasury = clamp28(seller.treasury + gross, 0, 50000000);
    seller.stocks[commodity] -= bought;
    u.inventory[commodity] += bought;
    u.finance.logisticsSink += logistics;
    u.finance.feesSink += tax;
    u.finance.tradeVolume += gross;
    u.markets[regionId].volume += gross;
    u.markets[regionId].trades += 1;
    u.counters.trades += 1;
    record28(u, 'mercado',
      `Compra de ${bought.toLocaleString('pt-BR')} ${quote.commodityName} em ${quote.regionName}`,
      `Preço ${quote.price} (escassez ${quote.scarcity}); vendedor simulado ${seller.id}.`,
      `🪙 ${gross.toLocaleString('pt-BR')} ao tesouro vendedor; logística ${logistics} e taxa ${tax} declaradas.`);
    return { ok: true, side, qty: bought, price: quote.price, gross,
      logistics, tax, total, sellerId: seller.id };
  }
  if (side === 'sell') {
    const sold = Math.min(amount, u.inventory[commodity]);
    if (sold <= 0) return { ok: false, error: 'Sem estoque no inventário universal.' };
    const buyer = [...civs].sort((a, b) => b.treasury - a.treasury)[0];
    const gross = Math.floor(sold * quote.price);
    const logistics = Math.ceil(gross * quote.logisticsPct);
    const tax = Math.ceil(gross * quote.taxPct);
    const net = gross - logistics - tax;
    if (net <= 0 || buyer.treasury < gross) {
      return { ok: false, error: 'Comprador simulado sem tesouro para esta venda.' };
    }
    buyer.treasury -= gross;
    buyer.stocks[commodity] = clamp28(
      num28(buyer.stocks[commodity]) + sold, 0, 600000);
    u.inventory[commodity] -= sold;
    state.coins = Math.floor(state.coins) + net;
    u.finance.logisticsSink += logistics;
    u.finance.feesSink += tax;
    u.finance.tradeVolume += gross;
    u.markets[regionId].volume += gross;
    u.markets[regionId].trades += 1;
    u.counters.trades += 1;
    record28(u, 'mercado',
      `Venda de ${sold.toLocaleString('pt-BR')} ${quote.commodityName} em ${quote.regionName}`,
      `Preço ${quote.price}; comprador simulado ${buyer.id} pagou do próprio tesouro.`,
      `Você recebeu 🪙 ${net.toLocaleString('pt-BR')} líquidos; logística/taxa declaradas.`);
    return { ok: true, side, qty: sold, price: quote.price, gross,
      logistics, tax, net, buyerId: buyer.id };
  }
  return { ok: false, error: 'Lado inválido (buy/sell).' };
}

export function uni28SetPolicy(state, area, level, now) {
  const u = ensureUniversal28(state, now);
  if (!UNI28_POLICY_AREAS[area]) return { ok: false, error: 'Área inválida.' };
  const next = clamp28(Math.round(num28(level)), -2, 2);
  if (u.policies[area] === next) return { ok: true, area, level: next, unchanged: true };
  u.policies[area] = next;
  u.counters.policiesChanged += 1;
  record28(u, 'politica',
    `${UNI28_POLICY_AREAS[area].name} ajustada para ${next > 0 ? '+' : ''}${next}`,
    UNI28_POLICY_AREAS[area].desc,
    'Efeitos mensuráveis e graduais nos índices sociais/econômicos; trade-offs declarados.');
  return { ok: true, area, level: next };
}
export function uni28SetBudgetShare(state, level, pct, now) {
  const u = ensureUniversal28(state, now);
  if (!UNI28_GOV_LEVELS[level]) return { ok: false, error: 'Nível inválido.' };
  u.budget.shares[level] = clamp28(num28(pct), 0, 60);
  return { ok: true, level, pct: u.budget.shares[level],
    normalized: uni28BudgetView(state, now) };
}
export function uni28ContributeBudget(state, coins, now) {
  const u = ensureUniversal28(state, now);
  const amount = clamp28(Math.floor(num28(coins)), 1, 100000000);
  if (Math.floor(state.coins) < amount) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  state.coins = Math.floor(state.coins) - amount;
  u.budget.pool += amount;
  record28(u, 'governanca', 'Orçamento federado reforçado',
    `🪙 ${amount.toLocaleString('pt-BR')} reservadas para os 7 níveis de governo.`,
    'Gasto diário limitado ao fundo; sem fundo, efetividade cai sem endividar você.');
  return { ok: true, pool: u.budget.pool };
}
export function uni28BudgetView(state, now) {
  const u = ensureUniversal28(state, now);
  const total = Object.values(u.budget.shares)
    .reduce((s, v) => s + v, 0) || 1;
  return Object.entries(UNI28_GOV_LEVELS).map(([id, def]) => ({
    id, ...def, sharePct: round28(u.budget.shares[id] / total * 100),
    dailyBudget: Math.floor(Math.min(u.budget.pool, 2000000)
      * (u.budget.shares[id] / total) / 30),
  }));
}

export function uni28ProposeAgreement(state, civId, kind, now) {
  const u = ensureUniversal28(state, now);
  const civ = civOf28(state, civId);
  const def = UNI28_AGREEMENT_KINDS[kind];
  if (!civ || !def) return { ok: false, error: 'Civilização ou acordo inválidos.' };
  if (u.agreements.some((a) => a.civId === civId && a.kind === kind
      && a.status === 'active')) {
    return { ok: false, error: 'Acordo já ativo com esta civilização.' };
  }
  if (u.agreements.filter((a) => a.status === 'active').length
      >= UNI28_LIMITS.agreements) {
    return { ok: false, error: 'Limite de acordos ativos atingido.' };
  }
  const relation = Math.max(0, ...Object.values(civ.relations || {})
    .map((r) => num28(r.score)));
  const trust = state.autonomy27 && state.autonomy27.agents
    && state.autonomy27.agents[civId]
    ? num28(state.autonomy27.agents[civId].trust, 50) : 50;
  const score = trust + relation * 0.4 + civ.approval * 0.3
    + (civ.crisis ? -18 : 0) + hash28(`${civId}:${kind}:${u.day}`) * 20;
  const accepted = score >= 62;
  const agreement = { id: u.nextId++, civId, kind,
    status: accepted ? 'active' : 'rejected', startedDay: u.day,
    endsDay: u.day + 720, flowTotal: 0, score: Math.round(score) };
  u.agreements.push(agreement);
  if (u.agreements.length > UNI28_LIMITS.agreements * 2) {
    u.agreements = u.agreements.slice(-UNI28_LIMITS.agreements * 2);
  }
  if (accepted) {
    u.counters.agreements += 1;
    u.tariffs[civId] = round28(u.tariffs[civId] * (1 - def.tariffCut));
  }
  record28(u, 'integracao',
    `${def.name} com ${civId}: ${accepted ? 'aceito' : 'recusado'}`,
    `Confiança ${Math.round(trust)}, relação ${Math.round(relation)}, aprovação ${Math.round(civ.approval)}${civ.crisis ? ', em crise' : ''}.`,
    accepted
      ? `Tarifa reduzida; fluxo diário conservado. Risco: ${def.risk}.`
      : 'Sem penalidade; melhore confiança/relação e tente depois.');
  return { ok: true, accepted, agreement, score: Math.round(score) };
}
export function uni28EndAgreement(state, agreementId, now) {
  const u = ensureUniversal28(state, now);
  const agreement = u.agreements.find((a) => a.id === Number(agreementId));
  if (!agreement || agreement.status !== 'active') {
    return { ok: false, error: 'Acordo ativo não encontrado.' };
  }
  agreement.status = 'ended';
  record28(u, 'integracao',
    `${UNI28_AGREEMENT_KINDS[agreement.kind].name} encerrado`,
    'Decisão do jogador; fluxos futuros param.',
    'Sem multa nem destruição; histórico preservado.');
  return { ok: true, agreement };
}
export function uni28SetTariff(state, civId, rate, now) {
  const u = ensureUniversal28(state, now);
  if (!civOf28(state, civId)) return { ok: false, error: 'Civilização inválida.' };
  u.tariffs[civId] = round28(clamp28(num28(rate), 0,
    UNI28_LIMITS.tariffMax));
  return { ok: true, civId, rate: u.tariffs[civId] };
}
export function uni28Sanction(state, civId, intensity, now) {
  const u = ensureUniversal28(state, now);
  const civ = civOf28(state, civId);
  if (!civ) return { ok: false, error: 'Civilização inválida.' };
  const level = clamp28(Math.round(num28(intensity, 1)), 1, 3);
  const existing = u.sanctions.filter((s) => s.civId === civId
    && s.status === 'active')
    .reduce((sum, s) => sum + s.impactPct, 0);
  const impactPct = Math.min(level * 5,
    UNI28_LIMITS.sanctionCapPct - existing);
  if (impactPct <= 0) {
    return { ok: false, error: 'Teto coordenado de sanções (15%) já atingido.' };
  }
  const sanction = { id: u.nextId++, civId, intensity: level,
    impactPct, status: 'active', startedDay: u.day,
    endsDay: u.day + 180 };
  u.sanctions.push(sanction);
  u.counters.sanctions += 1;
  record28(u, 'sancao', `Sanção abstrata a ${civId} (${impactPct}%)`,
    'Pressão econômica estratégica, sem combate.',
    'Reduz fluxo comercial do alvo dentro do teto; reversível e temporária.');
  return { ok: true, sanction };
}
export function uni28LiftSanction(state, sanctionId, now) {
  const u = ensureUniversal28(state, now);
  const sanction = u.sanctions.find((s) => s.id === Number(sanctionId));
  if (!sanction || sanction.status !== 'active') {
    return { ok: false, error: 'Sanção ativa não encontrada.' };
  }
  sanction.status = 'lifted';
  return { ok: true, sanction };
}
// Crédito universal: jogador empresta moedas reais a uma civilização
// simulada; ela paga juros limitados do próprio tesouro. Em crise,
// parte pode se perder (risco declarado antes).
export function uni28Lend(state, civId, coins, now) {
  const u = ensureUniversal28(state, now);
  const civ = civOf28(state, civId);
  if (!civ) return { ok: false, error: 'Civilização inválida.' };
  const amount = clamp28(Math.floor(num28(coins)), 10000, 20000000);
  if (Math.floor(state.coins) < amount) {
    return { ok: false, error: 'Moedas insuficientes.' };
  }
  if (u.credits.filter((c) => c.status === 'active').length
      >= UNI28_LIMITS.credits) {
    return { ok: false, error: 'Limite de créditos ativos atingido.' };
  }
  const annualRate = round28(clamp28(0.04
    + (civ.debt / Math.max(1, civ.treasury)) * 0.05
    + (civ.crisis ? 0.06 : 0), 0.03, 0.18));
  state.coins = Math.floor(state.coins) - amount;
  civ.treasury = clamp28(civ.treasury + amount, 0, 50000000);
  const credit = { id: u.nextId++, civId, principal: amount,
    outstanding: amount, annualRate, status: 'active',
    startedDay: u.day, endsDay: u.day + 720, repaid: 0, lost: 0 };
  u.credits.push(credit);
  u.finance.creditLent += amount;
  u.counters.credits += 1;
  record28(u, 'credito',
    `Crédito de 🪙 ${amount.toLocaleString('pt-BR')} a ${civId}`,
    `Taxa ${(annualRate * 100).toFixed(1)}%/ano por risco fiscal${civ.crisis ? ' (em crise)' : ''}.`,
    'Pagamento sai do tesouro dela; inadimplência parcial é risco declarado.');
  return { ok: true, credit };
}
export function uni28CulturalExchange(state, civId, now) {
  const u = ensureUniversal28(state, now);
  const civ = civOf28(state, civId);
  if (!civ) return { ok: false, error: 'Civilização inválida.' };
  const culture = u.culture[civId];
  if (u.day - culture.lastExchangeDay < 90) {
    return { ok: false, error: 'Intercâmbio recente: aguarde o ciclo cultural (90 dias).' };
  }
  const cost = 120000;
  if (Math.floor(state.coins) < cost) {
    return { ok: false, error: `Moedas insuficientes (🪙 ${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins = Math.floor(state.coins) - cost;
  civ.treasury = clamp28(civ.treasury + cost * 0.7, 0, 50000000);
  u.finance.exchangeSpent += cost;
  u.finance.feesSink += Math.floor(cost * 0.3);
  const relation = Math.max(0, ...Object.values(civ.relations || {})
    .map((r) => num28(r.score)));
  const cooperation = relation + culture.integration >= 55;
  culture.integration = clamp28(culture.integration
    + (cooperation ? 6 : 2), 0, 100);
  culture.tension = clamp28(culture.tension
    + (cooperation ? -5 : 4), 0, 100);
  culture.exchanges += 1;
  culture.lastExchangeDay = u.day;
  u.counters.exchanges += 1;
  const profile = HUM17_CIV_CULTURES[civId] || {};
  record28(u, 'cultura',
    `Intercâmbio cultural com ${civId} (${profile.festival || 'festival'})`,
    `Relação ${Math.round(relation)}, integração ${Math.round(culture.integration)}.`,
    cooperation
      ? 'Cooperação e integração avançam; tensão cai.'
      : 'Tensão cultural administrável sobe; mediação e direitos ajudam.');
  return { ok: true, cooperation, culture: { ...culture }, cost };
}
export function uni28RespondCrisis(state, crisisId, option, now) {
  const u = ensureUniversal28(state, now);
  const crisis = u.crises.find((c) => c.id === Number(crisisId));
  if (!crisis || crisis.status !== 'active') {
    return { ok: false, error: 'Crise ativa não encontrada.' };
  }
  const options = {
    reforma: { cost: 250000, severityCut: 0.45,
      text: 'Reforma estrutural com causa atacada na raiz.' },
    apoio: { cost: 120000, severityCut: 0.25,
      text: 'Apoio emergencial e serviços reforçados.' },
    mediacao: { cost: 60000, severityCut: 0.18,
      text: 'Mediação institucional e acordo público.' },
  };
  const def = options[option];
  if (!def) return { ok: false, error: 'Resposta inválida.' };
  if (Math.floor(state.coins) < def.cost) {
    return { ok: false, error: 'Moedas insuficientes para esta resposta.' };
  }
  state.coins = Math.floor(state.coins) - def.cost;
  crisis.severity = round28(Math.max(0,
    crisis.severity * (1 - def.severityCut)));
  crisis.responses = (crisis.responses || 0) + 1;
  if (option === 'reforma') u.counters.reforms += 1;
  if (crisis.severity < 0.12) {
    crisis.status = 'resolved';
    u.counters.crisesResolved += 1;
  }
  record28(u, 'crise',
    `${UNI28_CRISIS_KINDS[crisis.kind]}: resposta ${option}`,
    crisis.cause, def.text
      + (crisis.status === 'resolved' ? ' Crise resolvida.' : ''));
  return { ok: true, crisis };
}

function development28(soc) {
  return round28(clamp28(soc.education * 0.16 + soc.health * 0.16
    + soc.qol * 0.14 + soc.mobility * 0.10 + soc.housing * 0.08
    + soc.security * 0.08 + soc.culture * 0.08 + soc.services * 0.08
    + soc.employment * 0.07 + (100 - soc.inequality) * 0.05, 0, 100));
}
function societyTargets28(state, u, civ, soc) {
  const p = u.policies;
  const eco = ecoGlobalIndices(state);
  const env = eco ? num28(eco.health, 55) : 55;
  return {
    qol: clamp28(civ.society.qol * 0.55 + soc.health * 0.2
      + soc.housing * 0.15 + p.saude * 3 + p.distribuicao * 2, 5, 97),
    education: clamp28(civ.society.education * 0.6 + 22
      + p.educacao * 7 + p.tecnologia * 2, 5, 98),
    health: clamp28(civ.society.health * 0.55 + env * 0.25 + 12
      + p.saude * 7 + p.ambiente * 3, 5, 98),
    employment: clamp28(civ.society.employment * 0.7 + civ.economy * 0.25
      + p.comercio * 2 - Math.max(0, p.tecnologia) * 2, 5, 97),
    inequality: clamp28(civ.society.inequality * 0.65 + 18
      - p.distribuicao * 8 - p.direitos * 3 + Math.max(0, p.tributacao) * -2
      + Math.max(0, -p.tributacao) * 4, 5, 95),
    mobility: clamp28(soc.education * 0.45 + soc.employment * 0.25
      + 12 + p.educacao * 4 + p.distribuicao * 3, 5, 97),
    housing: clamp28(48 + civ.infrastructure * 0.3
      + p.infraestrutura * 5 - Math.max(0, p.migracao) * 4, 5, 97),
    security: clamp28(50 + civ.infrastructure * 0.2
      + p.seguranca * 7 - Math.max(0, p.seguranca - 1) * 3, 5, 97),
    culture: clamp28(civ.culture * 0.7 + 18 + p.direitos * 3
      + u.culture[civ.id].integration * 0.12, 5, 98),
    services: clamp28(40 + civ.infrastructure * 0.35
      + p.saude * 3 + p.educacao * 3 + p.infraestrutura * 3, 5, 97),
    technology: clamp28(civ.technology * 0.75 + 14
      + p.tecnologia * 6 + p.educacao * 2, 5, 99),
    stability: clamp28(civ.approval * 0.55 + soc.qol * 0.2
      + (100 - soc.inequality) * 0.15 + p.direitos * 3
      - (civ.crisis ? 12 : 0), 5, 97),
    corruption: clamp28(42 - p.direitos * 6 - p.tributacao * 2
      + (civ.debt > civ.treasury ? 10 : 0), 3, 92),
  };
}
function detectCrises28(state, u) {
  const checks = [];
  for (const civ of Object.values(state.civilizations.civs)) {
    const soc = u.society[civ.id];
    if (civ.debt > Math.max(500000, civ.treasury * 1.6)) {
      checks.push(['fiscal', civ.id,
        `Dívida 🪙 ${Math.round(civ.debt).toLocaleString('pt-BR')} acima de 1,6× o tesouro.`]);
    }
    if (civ.approval < 32) {
      checks.push(['descontentamento', civ.id,
        `Aprovação em ${Math.round(civ.approval)}/100.`]);
    }
    if (soc.inequality > 68) {
      checks.push(['desigualdade', civ.id,
        `Desigualdade em ${Math.round(soc.inequality)}/100.`]);
    }
    if (soc.corruption > 62) {
      checks.push(['corrupcao', civ.id,
        `Corrupção estimada em ${Math.round(soc.corruption)}/100.`]);
    }
    if (soc.stability < 34) {
      checks.push(['instabilidade', civ.id,
        `Estabilidade em ${Math.round(soc.stability)}/100.`]);
    }
    if (u.culture[civ.id].tension > 72) {
      checks.push(['separatismo', civ.id,
        `Tensão cultural/regional em ${Math.round(u.culture[civ.id].tension)}/100.`]);
    }
  }
  if (u.budget.pool <= 0 && u.day > 180) {
    checks.push(['administrativa', null,
      'Fundo orçamentário federado vazio: níveis de governo sem orçamento.']);
  }
  const govSpread = Math.max(...Object.values(u.budget.shares))
    - Math.min(...Object.values(u.budget.shares));
  if (govSpread > 42) {
    checks.push(['institucional', null,
      `Concentração orçamentária entre níveis de governo (${Math.round(govSpread)} pontos).`]);
  }
  for (const [kind, civId, cause] of checks) {
    const active = u.crises.some((c) => c.kind === kind
      && c.civId === civId && c.status === 'active');
    const recent = u.crises.some((c) => c.kind === kind
      && c.civId === civId && u.day - c.startedDay < 360);
    if (active || recent) continue;
    const crisis = { id: u.nextId++, kind, civId, cause,
      severity: 0.55, status: 'active', startedDay: u.day,
      responses: 0 };
    u.crises.push(crisis);
    u.counters.crises += 1;
    record28(u, 'crise', `${UNI28_CRISIS_KINDS[kind]}${civId ? ` em ${civId}` : ''}`,
      cause,
      'Consequência de sistemas/decisões; responda com reforma, apoio ou mediação. Nada é destruído.');
  }
  u.crises = u.crises.slice(-UNI28_LIMITS.crises * 2);
}

export function uni28StepDays(state, days, now) {
  const u = ensureUniversal28(state, now);
  let remaining = clamp28(Math.floor(num28(days)), 0,
    UNI28_LIMITS.maxDaysPerCall);
  const civs = Object.values(state.civilizations.civs);
  while (remaining > 0) {
    const chunk = Math.min(30, remaining);
    remaining -= chunk;
    u.day += chunk;
    u.counters.marketDays += chunk;
    // Mercados: deriva de preço limitada por escassez agregada.
    let scarcitySum = 0;
    for (const commodity of Object.keys(UNI28_COMMODITIES)) {
      scarcitySum += supplyDemand28(state, commodity).scarcity;
    }
    const avgScarcity = scarcitySum
      / Object.keys(UNI28_COMMODITIES).length;
    const driftTarget = clamp28(0.82 + avgScarcity * 0.16, 0.75, 1.45);
    for (const market of Object.values(u.markets)) {
      market.priceDrift = clamp28(market.priceDrift
        + (driftTarget - market.priceDrift) * 0.08 * (chunk / 30),
        0.6, 1.7);
    }
    // Inflação limitada: pressão de escassez/comércio menos
    // distribuição/ambiente; índice preso em [0,5; 2] por construção.
    const pressure = clamp28((avgScarcity - 1) * 0.012
      + u.policies.comercio * 0.0015
      - u.policies.distribuicao * 0.001, -0.01, 0.02);
    const beforeIndex = u.priceIndex;
    u.priceIndex = clamp28(u.priceIndex
      * (1 + pressure * (chunk / 30)),
      UNI28_LIMITS.priceIndexMin, UNI28_LIMITS.priceIndexMax);
    u.inflationAnnualPct = round28(clamp28(
      (u.priceIndex / Math.max(0.01, beforeIndex) - 1)
      * (360 / chunk) * 100, -20, 40));
    // Sociedade evolui gradualmente; economia não garante social.
    for (const civ of civs) {
      const soc = u.society[civ.id];
      const targets = societyTargets28(state, u, civ, soc);
      for (const [k, target] of Object.entries(targets)) {
        soc[k] = clamp28(soc[k] + (target - soc[k])
          * 0.05 * (chunk / 30), 0, 100);
      }
      soc.development = development28(soc);
      // Cultura: integração reduz tensão; sanções elevam tensão.
      const culture = u.culture[civ.id];
      const sanctioned = u.sanctions.some((s) => s.civId === civ.id
        && s.status === 'active');
      culture.tension = clamp28(culture.tension
        + ((sanctioned ? 1.2 : -0.5)
          - culture.integration * 0.008) * (chunk / 30), 0, 100);
      culture.integration = clamp28(culture.integration
        + (u.agreements.some((a) => a.civId === civ.id
          && a.status === 'active') ? 0.5 : -0.1) * (chunk / 30),
        0, 100);
    }
    // Acordos: fluxo conservado entre tesouros das civilizações e
    // tarifa coletada (sink/transferência declarados), sanção limita.
    for (const agreement of u.agreements) {
      if (agreement.status !== 'active') continue;
      if (u.day > agreement.endsDay) {
        agreement.status = 'expired';
        continue;
      }
      const civ = civOf28(state, agreement.civId);
      if (!civ) continue;
      const def = UNI28_AGREEMENT_KINDS[agreement.kind];
      const sanctionPct = u.sanctions
        .filter((s) => s.civId === civ.id && s.status === 'active')
        .reduce((sum, s) => sum + s.impactPct, 0);
      const partners = civs.filter((c) => c.id !== civ.id);
      const partner = partners[Math.floor(hash28(
        `${agreement.id}:${Math.floor(u.day / 30)}`)
        * partners.length)] || partners[0];
      if (!partner) continue;
      const flow = Math.floor(Math.min(civ.treasury, partner.treasury)
        * def.flow * (chunk / 30)
        * (1 - Math.min(UNI28_LIMITS.sanctionCapPct, sanctionPct) / 100));
      if (flow <= 0) continue;
      const tariff = Math.floor(flow * u.tariffs[civ.id]);
      partner.treasury -= flow;
      civ.treasury = clamp28(civ.treasury + flow - tariff, 0, 50000000);
      state.coins = Math.floor(state.coins) + tariff;
      u.finance.tariffsCollected += tariff;
      u.finance.tradeVolume += flow;
      agreement.flowTotal += flow;
    }
    for (const sanction of u.sanctions) {
      if (sanction.status === 'active' && u.day > sanction.endsDay) {
        sanction.status = 'expired';
      }
    }
    // Crédito: pagamento mensal do tesouro da civilização.
    for (const credit of u.credits) {
      if (credit.status !== 'active') continue;
      const civ = civOf28(state, credit.civId);
      if (!civ) { credit.status = 'closed'; continue; }
      const interest = Math.floor(credit.outstanding
        * credit.annualRate * chunk / 360);
      const due = Math.min(credit.outstanding + interest,
        Math.ceil(credit.principal / 24) + interest);
      const paid = Math.min(due, Math.floor(civ.treasury * 0.08));
      if (paid > 0) {
        civ.treasury -= paid;
        state.coins = Math.floor(state.coins) + paid;
        credit.outstanding = Math.max(0,
          credit.outstanding + interest - paid);
        credit.repaid += paid;
        u.finance.creditRepaid += paid;
      } else {
        credit.outstanding += interest;
      }
      if (credit.outstanding <= 0) {
        credit.status = 'paid';
        record28(u, 'credito', `Crédito quitado por ${credit.civId}`,
          `Principal 🪙 ${credit.principal.toLocaleString('pt-BR')}.`,
          `Total recebido 🪙 ${credit.repaid.toLocaleString('pt-BR')}.`);
      } else if (u.day > credit.endsDay) {
        const lost = Math.floor(credit.outstanding
          * (civ.crisis ? 0.5 : 0.25));
        credit.lost = lost;
        u.finance.creditLost += lost;
        credit.outstanding = Math.max(0, credit.outstanding - lost);
        credit.endsDay = u.day + 360;
        record28(u, 'credito',
          `Renegociação de crédito de ${credit.civId}`,
          civ.crisis ? 'Civilização em crise.' : 'Prazo vencido.',
          `Perda parcial declarada de 🪙 ${lost.toLocaleString('pt-BR')}; restante renegociado, sem destruição.`);
      }
    }
    // Orçamento federado: gasto limitado ao fundo, efetividade social.
    if (u.budget.pool > 0) {
      const spend = Math.min(u.budget.pool,
        Math.ceil(u.budget.pool / 24) + 1000);
      u.budget.pool -= spend;
      u.budget.spentTotal += spend;
      const boost = clamp28(spend / 2000000, 0, 1.5);
      for (const civ of civs) {
        const soc = u.society[civ.id];
        soc.services = clamp28(soc.services + boost * 0.3, 0, 100);
        soc.stability = clamp28(soc.stability + boost * 0.2, 0, 100);
      }
    }
    detectCrises28(state, u);
    // Crises ativas pressionam de forma limitada e se recuperam.
    for (const crisis of u.crises) {
      if (crisis.status !== 'active') continue;
      crisis.severity = round28(Math.max(0,
        crisis.severity - 0.012 * (chunk / 30)));
      if (crisis.civId && u.society[crisis.civId]) {
        const soc = u.society[crisis.civId];
        soc.stability = clamp28(soc.stability
          - crisis.severity * 0.8 * (chunk / 30), 0, 100);
      }
      if (crisis.severity < 0.12) {
        crisis.status = 'resolved';
        u.counters.crisesResolved += 1;
        record28(u, 'crise',
          `${UNI28_CRISIS_KINDS[crisis.kind]} resolvida por recuperação`,
          crisis.cause,
          'Recuperação gradual sem destruição de progresso.');
      }
    }
    if (u.day % 30 < chunk || chunk >= 30) {
      const avg = (fn) => civs.length
        ? round28(civs.reduce((s, c) => s + fn(c), 0) / civs.length) : 0;
      u.series.push({ day: u.day, priceIndex: round28(u.priceIndex),
        development: avg((c) => u.society[c.id].development),
        inequality: avg((c) => u.society[c.id].inequality),
        stability: avg((c) => u.society[c.id].stability),
        population: Math.round(civs.reduce(
          (s, c) => s + c.population, 0)) });
      if (u.series.length > UNI28_LIMITS.series) {
        u.series.splice(0, u.series.length - UNI28_LIMITS.series);
      }
    }
  }
  u.lastAt = now || u.lastAt;
  return u;
}
export function uni28EmpireTick(state, dtMin, now) {
  const u = ensureUniversal28(state, now);
  u.hourCarry += Math.max(0, num28(dtMin)) / 60;
  const days = Math.floor(u.hourCarry / 24);
  if (days > 0) {
    u.hourCarry -= days * 24;
    uni28StepDays(state, Math.min(days, 31), now);
  }
  return u;
}
export function uni28Offline(state, offlineResult, now) {
  const before = state.universal28
    ? state.universal28.counters.crises : 0;
  ensureUniversal28(state, now);
  const lines = [];
  const crises = state.universal28.crises
    .filter((c) => c.status === 'active').length;
  if (crises > 0) {
    lines.push(`🌌 Administração universal: ${crises} crise(s) de governança ativa(s) com causa registrada — responda no Painel Global.`);
  } else if (state.universal28.counters.crises > before) {
    lines.push('🌌 Mercados e sociedade universais evoluíram dentro do teto offline.');
  }
  return lines;
}
export function uni28Metric(state, metric, now) {
  const u = ensureUniversal28(state, now);
  const map = { uni28Trades: u.counters.trades,
    uni28Agreements: u.counters.agreements,
    uni28Credits: u.counters.credits,
    uni28CrisesResolved: u.counters.crisesResolved,
    uni28Exchanges: u.counters.exchanges,
    uni28Reforms: u.counters.reforms,
    uni28Development: Math.round(Object.values(u.society)
      .reduce((s, x) => s + x.development, 0)
      / Math.max(1, Object.keys(u.society).length)) };
  return map[metric] || 0;
}

export function uni28Panel(state, now, filters = {}) {
  const u = ensureUniversal28(state, now);
  const civs = NPC_CIVILIZATIONS.map((base) => {
    const civ = civOf28(state, base.id);
    const soc = u.society[base.id];
    const culture = HUM17_CIV_CULTURES[base.id] || {};
    return { id: base.id, name: base.name, emoji: base.emoji,
      capital: base.capital, simulated: true, bloc: base.bloc,
      values: base.values, political: base.political,
      population: Math.round(civ.population),
      economy: Math.round(civ.economy),
      technology: Math.round(civ.technology),
      treasury: Math.floor(civ.treasury), debt: Math.floor(civ.debt),
      taxRate: civ.taxRate, approval: Math.round(civ.approval),
      colonies: (civ.colonies || []).length,
      society: Object.fromEntries(Object.entries(soc)
        .map(([k, v]) => [k, Math.round(v)])),
      culture: { festival: culture.festival,
        monument: culture.monument, arts: culture.arts,
        music: culture.music, customs: culture.customs,
        heritage: culture.heritage,
        integration: Math.round(u.culture[base.id].integration),
        tension: Math.round(u.culture[base.id].tension),
        exchanges: u.culture[base.id].exchanges,
        note: 'identidade fictícia; intercâmbio sem privilégio de crença' },
      tariff: u.tariffs[base.id],
      sanctionPct: u.sanctions.filter((s) => s.civId === base.id
        && s.status === 'active')
        .reduce((sum, s) => sum + s.impactPct, 0) };
  });
  const markets = REG25_REGION_DEFS.map((def) => ({
    regionId: def.id, regionName: def.name, kind: def.kind,
    systemId: def.systemId || 'origem', traits: def.traits,
    ...u.markets[def.id],
    quotes: Object.keys(UNI28_COMMODITIES)
      .map((c) => uni28MarketQuote(state, def.id, c, now)),
  }));
  const periodDays = clamp28(Math.floor(num28(filters.periodDays, 3600)),
    30, 36500);
  const filteredCivs = filters.civId
    ? civs.filter((c) => c.id === filters.civId) : civs;
  const filteredMarkets = markets.filter((m) =>
    (!filters.regionId || m.regionId === filters.regionId)
    && (!filters.systemId || m.systemId === filters.systemId)
    && (!filters.planetId || m.regionId === filters.planetId
      || m.systemId === filters.planetId));
  const eco = ecoGlobalIndices(state);
  const avg = (fn) => civs.length
    ? round28(civs.reduce((s, c) => s + fn(c), 0) / civs.length) : 0;
  return { day: u.day, year: Math.floor(u.day / 360) + 1,
    honesty: UNI28_HONESTY,
    priceIndex: round28(u.priceIndex),
    inflationAnnualPct: u.inflationAnnualPct,
    policies: Object.entries(UNI28_POLICY_AREAS).map(([id, def]) => ({
      id, ...def, level: u.policies[id] })),
    budget: { pool: u.budget.pool, spentTotal: u.budget.spentTotal,
      levels: uni28BudgetView(state, now) },
    markets: filteredMarkets, allMarketsCount: markets.length,
    civilizations: filteredCivs,
    agreements: [...u.agreements].reverse().slice(0, 24)
      .map((a) => ({ ...a,
        kindName: UNI28_AGREEMENT_KINDS[a.kind].name,
        risk: UNI28_AGREEMENT_KINDS[a.kind].risk })),
    agreementKinds: UNI28_AGREEMENT_KINDS,
    credits: [...u.credits].reverse().slice(0, 12),
    sanctions: [...u.sanctions].reverse().slice(0, 12),
    crises: [...u.crises].reverse().slice(0, 12)
      .map((c) => ({ ...c, kindName: UNI28_CRISIS_KINDS[c.kind] })),
    inventory: { ...u.inventory }, finance: { ...u.finance },
    counters: { ...u.counters },
    totals: { population: civs.reduce((s, c) => s + c.population, 0)
        + Math.round(num28(state.population)),
      economy: avg((c) => c.economy),
      development: avg((c) => c.society.development),
      inequality: avg((c) => c.society.inequality),
      stability: avg((c) => c.society.stability),
      technology: avg((c) => c.technology),
      environment: eco ? Math.round(num28(eco.health, 55)) : 55,
      tradeVolume: u.finance.tradeVolume,
      activeAgreements: u.agreements
        .filter((a) => a.status === 'active').length,
      activeCrises: u.crises.filter((c) => c.status === 'active').length },
    series: u.series.filter((s) => u.day - s.day <= periodDays),
    history: [...u.history].reverse().slice(0, 40),
    filters: { regionId: filters.regionId || null,
      civId: filters.civId || null, planetId: filters.planetId || null,
      systemId: filters.systemId || null, periodDays },
    formula: 'Desenvolvimento = educação 16% + saúde 16% + qualidade de vida 14% + mobilidade 10% + habitação/segurança/cultura/serviços 8% cada + emprego 7% + igualdade 5%. Economia entra indiretamente; não garante desenvolvimento.' };
}
