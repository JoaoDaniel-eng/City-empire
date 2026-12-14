// City Empire — Fase 8: inteligência determinística 100% offline.
// Assistente do prefeito, economia coerente (preços/consumo/dívida), população
// por grupos, personagens sociais, governança, planejamento urbano, logística,
// eventos contextuais, automação configurável, cidades simuladas concorrentes
// e mundo dinâmico offline. SEM serviço externo de IA, SEM rede, custo R$ 0.
// Regras: nunca gasta gemas, nunca decide sozinho (automação só com permissão
// explícita do jogador, com teto/reserva/histórico), gatilhos do estado real.
import {
  REGIONS, POLICIES, CHARACTERS, BALANCE,
  TRADE_RESOURCES, SPECIALIZATION_OPTIONS,
} from '../data/buildings.js';
import {
  computeStats, buildingDef, canPlace, regionAt, regionDef, isRegionUnlocked,
  buildingRegion, scaled, buildingProfitPerMin, buildingMaintenance,
  placementCost, isUnlocked, isReady, addLedger, assignManager,
  setSpecialization, upgradeBuilding, upgradeCost, createTradeRoute,
  deleteTradeRoute, setPolicy, syncActiveCity, getBuilding,
} from './sim.js';

const clampI = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round2 = (v) => Math.round(v * 100) / 100;
function hashIntel(s) { let h = 2166136261; const t = String(s || ''); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
const dayKeyI = (now) => { const d = new Date(now); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

// ---------- Perfis de prioridade (afetam recomendação/automação) ----------
export const INTEL_PROFILES = {
  equilibrio: { id: 'equilibrio', name: '⚖️ Equilíbrio', desc: 'Sem viés: o problema mais grave vem primeiro.', weights: {} },
  crescimento: { id: 'crescimento', name: '📈 Crescimento', desc: 'Moradia, empregos e expansão na frente.', weights: { moradia: 1.6, emprego: 1.5, expansao: 1.6, infra: 1.2 } },
  qualidade: { id: 'qualidade', name: '😊 Qualidade de vida', desc: 'Serviços, satisfação e bairros atendidos.', weights: { servicos: 1.6, satisfacao: 1.6, moradia: 1.2, ambiente: 1.2 } },
  sustentabilidade: { id: 'sustentabilidade', name: '🌿 Sustentabilidade', desc: 'Meio ambiente e energia limpa primeiro.', weights: { ambiente: 1.9, infra: 1.2, servicos: 1.1 } },
  industria: { id: 'industria', name: '🏭 Indústria', desc: 'Cadeia produtiva, logística e empregos.', weights: { industria: 1.7, logistica: 1.5, emprego: 1.3, comercio: 1.2 } },
  fiscal: { id: 'fiscal', name: '💰 Equilíbrio fiscal', desc: 'Caixa, dívida e desperdício sob controle.', weights: { financas: 1.8, divida: 1.6, governanca: 1.3 } },
  inovacao: { id: 'inovacao', name: '🚀 Inovação', desc: 'Tecnologia, educação e era futurista.', weights: { inovacao: 1.9, servicos: 1.2, industria: 1.2 } },
};
export const AUTOMATION_RULES = {
  coleta: { id: 'coleta', name: '🪙 Coleta automática', desc: 'Coleta edifícios com moedas acumuladas acima do limiar. Grátis e sem gemas.' },
  producao: { id: 'producao', name: '🧑‍💼 Produção e gestores', desc: 'Atribui gestores ociosos e especializa edifícios nível 3+ conforme o perfil. Grátis.' },
  estoque: { id: 'estoque', name: '📦 Estoque excedente', desc: 'Vende produtos acima do teto de estoque às cidades simuladas pelo preço do dia.' },
  comercio: { id: 'comercio', name: '🚚 Comércio interno', desc: 'Cria rota de equilíbrio entre suas cidades quando há desequilíbrio de estoque (custo limitado).' },
  servicos: { id: 'servicos', name: '🛡️ Serviços críticos', desc: 'Melhora o edifício de serviço mais barato do tipo em cobertura crítica (gasto limitado).' },
  politicas: { id: 'politicas', name: '🏛️ Políticas de proteção', desc: 'Só corrige extremos: imposto alto com satisfação baixa, ou incentivo verde em crise ambiental.' },
};

// ---------- Estado persistido (aditivo no save v3) ----------
export function intelDefaultAutomation() {
  return {
    enabled: false, reserve: 500, dailyCap: 3000, collectThreshold: 50,
    sellSurplusPct: 80, lastRunAt: 0, window: { day: '', spent: 0 },
    rules: { coleta: true, producao: true, estoque: true, comercio: false, servicos: false, politicas: false },
    undoStack: [],
  };
}
const COMPETITOR_SEEDS = [
  { id: 'vila_ferro', name: 'Vila do Ferro', emoji: '🏭', spec: 'industrial', desc: 'Polo industrial vizinho (cidade simulada).' },
  { id: 'porto_claro', name: 'Porto Claro', emoji: '⚓', spec: 'comercial', desc: 'Porto comercial movimentado (cidade simulada).' },
  { id: 'vale_verde', name: 'Vale Verde', emoji: '🌿', spec: 'verde', desc: 'Cidade jardim sustentável (cidade simulada).' },
  { id: 'nova_tecnica', name: 'Nova Técnica', emoji: '🤖', spec: 'tecnologica', desc: 'Cidade tecnológica em ascensão (cidade simulada).' },
  { id: 'alto_serra', name: 'Alto da Serra', emoji: '⛰️', spec: 'turistica', desc: 'Destino turístico de montanha (cidade simulada).' },
  // Fase 9: sexta civilização simulada (capital Ilha Serena), mesmas regras-base.
  { id: 'ilhas_livres', name: 'Ilha Serena', emoji: '🏝️', spec: 'maritima', desc: 'Capital insular de pesca e turismo (cidade simulada).' },
];
function seedCompetitors(state, now) {
  return COMPETITOR_SEEDS.map((seed) => {
    const r = hashIntel(`${state.citySeed || state.cityName}|${seed.id}`);
    const buildings = 14 + Math.floor(r * 30);
    const housing = buildings * (14 + Math.floor(r * 10));
    return {
      ...seed, buildings, housing, jobs: Math.round(housing * (0.42 + r * 0.2)),
      energy: buildings * 9, population: Math.round(housing * (0.55 + r * 0.3)),
      coins: 4000 + Math.floor(r * 16000), goods: 60 + Math.floor(r * 240),
      raw: 60 + Math.floor(r * 200), satisfaction: 55 + Math.floor(r * 30),
      relation: 0, agreement: false, offer: null, offerCooldownUntil: 0,
      foundedAt: now, lastEvolvedAt: now,
    };
  });
}
export function intelNormalizeCityFields(holder) {
  if (!holder.popGroups || typeof holder.popGroups !== 'object') holder.popGroups = { shares: null, satisfaction: {}, updatedAt: 0 };
  if (!holder.debt || typeof holder.debt !== 'object') {
    holder.debt = { principal: 0, ratePerDay: 0, cap: 0, takenAt: 0, totalBorrowed: 0, totalPaid: 0, totalInterest: 0 };
  }
  holder.debt.principal = clampI(Number(holder.debt.principal) || 0, 0, 1000000);
  if (!holder.intelCity || typeof holder.intelCity !== 'object') {
    holder.intelCity = { priceIndex: 100, lastMigrationAt: 0, migrationLog: [] };
  }
  holder.intelCity.priceIndex = clampI(Number(holder.intelCity.priceIndex) || 100, 60, 180);
  if (!Array.isArray(holder.intelCity.migrationLog)) holder.intelCity.migrationLog = [];
  return holder;
}
// Normaliza/cria state.intel. Barato quando já está íntegro (chamado via
// ensureEmpire); valida tipos e tetos para save adulterado não quebrar o jogo.
export function ensureIntel(state, now) {
  intelNormalizeCityFields(state);
  if (!state.intel || typeof state.intel !== 'object') state.intel = {};
  const it = state.intel;
  it._ticking = false;
  if (!INTEL_PROFILES[it.profile]) it.profile = 'equilibrio';
  it.dismissed = it.dismissed && typeof it.dismissed === 'object' ? it.dismissed : {};
  it.history = Array.isArray(it.history) ? it.history.slice(-100) : [];
  const auto = { ...intelDefaultAutomation(), ...(it.automation || {}) };
  auto.rules = { ...intelDefaultAutomation().rules, ...(auto.rules || {}) };
  auto.enabled = !!auto.enabled;
  auto.reserve = clampI(Math.floor(Number(auto.reserve) || 0), 0, 1000000);
  auto.dailyCap = clampI(Math.floor(Number(auto.dailyCap) || 0), 0, 1000000);
  auto.collectThreshold = clampI(Math.floor(Number(auto.collectThreshold) || 50), 1, 100000);
  auto.sellSurplusPct = clampI(Math.floor(Number(auto.sellSurplusPct) || 80), 10, 100);
  auto.window = auto.window && typeof auto.window === 'object' ? auto.window : { day: '', spent: 0 };
  auto.undoStack = Array.isArray(auto.undoStack) ? auto.undoStack.slice(-10) : [];
  it.automation = auto;
  if (!Array.isArray(it.competitors) || it.competitors.length !== COMPETITOR_SEEDS.length
      || it.competitors.some((c) => !c || !COMPETITOR_SEEDS.some((s) => s.id === c.id))) {
    const old = Array.isArray(it.competitors) ? it.competitors : [];
    it.competitors = seedCompetitors(state, now || state.lastTick || 0).map((fresh) => {
      const prev = old.find((c) => c && c.id === fresh.id);
      return prev ? { ...fresh, ...prev } : fresh;
    });
  }
  for (const c of it.competitors) {
    c.population = clampI(Number(c.population) || 0, 0, 500000);
    c.coins = clampI(Number(c.coins) || 0, 0, 50000000);
    c.buildings = clampI(Math.floor(Number(c.buildings) || 1), 1, 2000);
    c.housing = clampI(Number(c.housing) || c.buildings * 16, 0, 1000000);
    c.jobs = clampI(Number(c.jobs) || 0, 0, 1000000);
    c.satisfaction = clampI(Number(c.satisfaction) || 60, 5, 100);
    c.relation = clampI(Math.floor(Number(c.relation) || 0), -10, 20);
    c.goods = clampI(Number(c.goods) || 0, 0, 1000000);
    c.raw = clampI(Number(c.raw) || 0, 0, 1000000);
  }
  it.world = it.world && typeof it.world === 'object' ? it.world : {};
  it.world.demandIndex = clampI(Number(it.world.demandIndex) || 1, 0.8, 1.25);
  it.world.lastEvolvedAt = it.world.lastEvolvedAt || now || 0;
  if (!Array.isArray(it.world.summary)) it.world.summary = [];
  it.characters = it.characters && typeof it.characters === 'object' ? it.characters : {};
  const legacy = (state.empire && state.empire.characters) || {};
  for (const ch of CHARACTERS) {
    if (!it.characters[ch.id] || typeof it.characters[ch.id] !== 'object') {
      it.characters[ch.id] = { mood: 'neutro', history: [], lastKey: '', lastAt: 0 };
    }
    const rec = it.characters[ch.id];
    rec.history = Array.isArray(rec.history) ? rec.history.slice(-20) : [];
    if (typeof legacy[ch.id] !== 'number') legacy[ch.id] = 0;
  }
  it.events = it.events && typeof it.events === 'object' ? it.events : {};
  it.events.pending = it.events.pending && INTEL_EVENTS.some((e) => e.id === it.events.pending.id)
    ? it.events.pending : null;
  it.events.cooldowns = it.events.cooldowns && typeof it.events.cooldowns === 'object' ? it.events.cooldowns : {};
  it.events.history = Array.isArray(it.events.history) ? it.events.history.slice(-30) : [];
  it.events.lastAt = it.events.lastAt || 0;
  it.gov = it.gov && typeof it.gov === 'object' ? it.gov : {};
  it.gov.snapshots = Array.isArray(it.gov.snapshots) ? it.gov.snapshots.slice(-40) : [];
  it.gov.policyLog = Array.isArray(it.gov.policyLog) ? it.gov.policyLog.slice(-30) : [];
  const clockStart = now || state.lastTick || 0;
  it.lastAutoAt = it.lastAutoAt || clockStart;
  it.lastHourlyAt = it.lastHourlyAt || clockStart;
  it.lastReactionAt = it.lastReactionAt || clockStart;
  return it;
}
export function intelHistory(state, kind, text, now, detail) {
  const it = ensureIntel(state, now);
  it.history.push({ t: now || state.lastTick || 0, kind, text, detail: detail || '' });
  if (it.history.length > 100) it.history = it.history.slice(-100);
}
function relationOf(state, id) {
  return (state.empire && state.empire.characters && state.empire.characters[id]) || 0;
}
function addRelation(state, id, delta) {
  if (!state.empire) return;
  if (!state.empire.characters) state.empire.characters = {};
  state.empire.characters[id] = clampI((state.empire.characters[id] || 0) + delta, -20, 30);
}

// ---------- Economia coerente: preços, consumo, cadeias de causa ----------
// Índice de preços por oferta×demanda (100 = neutro), suavizado no tick.
// Desemprego e preço alto derrubam consumo → arrecadação e vendas; salário
// real = salário nominal ÷ índice. Todos os fatores têm limites rígidos e
// cidade pequena (<30 hab.) fica neutra para não punir o começo do jogo.
export function intelPriceIndexDerived(state, partial) {
  const supply = (partial.stockGoods || 0) + (partial.processRate || 0) * 12 + 30;
  const demand = (partial.goodsDemand || 0) * 12 + (partial.population || 0) * 0.22 + 30;
  return clampI(Math.round(100 * Math.sqrt(demand / supply)), 60, 180);
}
export function intelEconomyFactors(state, partial) {
  const pop = partial.population || 0;
  const derived = intelPriceIndexDerived(state, partial);
  const smoothed = state.intelCity && typeof state.intelCity.priceIndex === 'number'
    ? state.intelCity.priceIndex : derived;
  const priceIndex = Math.round(smoothed);
  if (pop < 30) {
    return { priceIndex, inflation: priceIndex - 100, consumption: 1, demandFactor: 1,
      satisfactionDelta: 0, populationTargetFactor: 1, realWage: BALANCE.wagePerJobMin * 1440,
      logisticsFactor: 1, neutral: true };
  }
  const unemployment = partial.unemploymentRate || 0;
  const consumption = clampI(1 - (priceIndex - 100) / 450 - unemployment * 0.28
    + clampI(((partial.employmentRatio || 0) - 0.7) * 0.12, -0.04, 0.04), 0.78, 1.14);
  const demandIndex = state.intel && state.intel.world ? state.intel.world.demandIndex || 1 : 1;
  const agreements = state.intel && Array.isArray(state.intel.competitors)
    ? state.intel.competitors.filter((c) => c.agreement).length : 0;
  const demandFactor = clampI(consumption * demandIndex * (1 + Math.min(0.06, agreements * 0.02)), 0.72, 1.3);
  const groupSat = populationGroupSatisfaction(state, partial);
  const satisfactionDelta = clampI(Math.round((groupSat - 62) / 9) - Math.round((priceIndex - 100) / 28), -6, 5);
  const compAvg = competitorAttractivenessAvg(state);
  const attr = cityAttractiveness(partial);
  const populationTargetFactor = clampI(1 + (attr - compAvg) / 260, 0.9, 1.08);
  const logisticsNeed = (partial.processRate || 0) + (partial.goodsDemand || 0);
  const logisticsFactor = logisticsNeed <= 0 ? 1
    : clampI((partial.logisticsCap || 0) / logisticsNeed, 0, 1);
  return { priceIndex, inflation: priceIndex - 100, consumption: round2(consumption),
    demandFactor: round2(demandFactor), satisfactionDelta,
    populationTargetFactor: round2(populationTargetFactor),
    realWage: Math.round(BALANCE.wagePerJobMin * 1440 * 100 / priceIndex),
    logisticsFactor: round2(logisticsFactor), groupSatisfaction: Math.round(groupSat),
    attractiveness: Math.round(attr), competitorAttractiveness: Math.round(compAvg), neutral: false };
}
export function cityAttractiveness(partial) {
  return clampI((partial.satisfaction || 50) * 0.55 + (partial.employmentRatio || 0) * 22
    + (partial.environmentQuality || 60) * 0.23
    - (partial.unemploymentRate || 0) * 18, 0, 120);
}
function competitorAttractivenessAvg(state) {
  const comps = state.intel && Array.isArray(state.intel.competitors) ? state.intel.competitors : [];
  if (!comps.length) return 62;
  return comps.reduce((a, c) => a + c.satisfaction * 0.7
    + clampI(c.jobs / Math.max(1, c.population * 0.5), 0, 1) * 22, 0) / comps.length;
}
// Cadeias de causa visíveis (texto determinístico a partir dos números).
export function intelCauseChains(state, stats) {
  const eco = stats.economy || intelEconomyFactors(state, stats);
  const chains = [];
  chains.push({
    title: '🏷️ Preços (oferta × demanda)',
    text: `Índice ${eco.priceIndex} (${eco.inflation >= 0 ? '+' : ''}${eco.inflation} vs. neutro). `
      + `Estoque de produtos ${Math.floor(stats.stock.goods)} + processamento ${stats.processRate.toFixed(1)}/min `
      + `contra demanda do comércio ${stats.goodsDemand.toFixed(1)}/min e ${stats.population} moradores. `
      + (eco.priceIndex > 115 ? 'Produto escasso encarece e derruba o consumo.'
        : eco.priceIndex < 88 ? 'Produto sobrando barateia e estimula o consumo.'
        : 'Preços perto do equilíbrio.'),
  });
  chains.push({
    title: '💼 Desemprego → consumo → arrecadação',
    text: `Desemprego ${Math.round(stats.unemploymentRate * 100)}% (${stats.unemployed} sem trabalho). `
      + `Consumo em ${Math.round(eco.consumption * 100)}% do normal multiplica impostos e vendas `
      + `(impostos atuais 🪙 ${stats.finance.taxes.toFixed(1)}/min). `
      + (stats.unemploymentRate > 0.2 ? 'Criar empregos é a alavanca mais rápida aqui.'
        : stats.vacancies > stats.workforce * 0.25 ? 'Há vagas sobrando: falta moradia para trabalhadores.'
        : 'Emprego e consumo em faixa saudável.'),
  });
  chains.push({
    title: '💵 Salário × custo de vida',
    text: `Salário de referência 🪙 ${stats.avgSalary}/dia; com o índice de preços, o salário real `
      + `vale 🪙 ${eco.realWage}/dia. ${eco.priceIndex > 115
        ? 'Preço alto corrói o salário e a satisfação.' : 'Poder de compra preservado.'}`,
  });
  chains.push({
    title: '🚚 Logística limitando a cadeia',
    text: `Capacidade ${Math.floor(stats.logisticsCap)} unid./min contra necessidade de `
      + `${(stats.processRate + stats.goodsDemand).toFixed(1)}/min (fator ${Math.round(eco.logisticsFactor * 100)}%). `
      + (eco.logisticsFactor < 0.85 ? 'Caminhões são o gargalo: garagem/centro de distribuição destrava produção e vendas.'
        : 'Logística não está limitando a cidade agora.'),
  });
  const tax = (state.policies && state.policies.taxRate) || 'normal';
  chains.push({
    title: '🏛️ Impostos × satisfação × crescimento',
    text: `Política atual: imposto ${tax}. Satisfação ${stats.satisfaction}% e atratividade `
      + `${eco.attractiveness ?? '—'} (cidades simuladas: ${eco.competitorAttractiveness ?? '—'}) `
      + `movem o alvo populacional em ${Math.round(((eco.populationTargetFactor || 1) - 1) * 100)}%. `
      + (tax === 'alta' && stats.satisfaction < 55 ? 'Imposto alto com satisfação baixa freia a migração.'
        : tax === 'baixa' && stats.finance.net < 0 ? 'Imposto baixo atrai moradores, mas o orçamento está negativo.'
        : 'Equilíbrio aceitável entre arrecadar e atrair moradores.'),
  });
  return chains;
}

// ---------- Dívida pública / empréstimo municipal (limitado, com juros) ----------
export function loanInfo(state, stats) {
  intelNormalizeCityFields(state);
  const patrimony = state.buildings.reduce((a, b) => a + (b.invested || 0), 0);
  const pop = stats ? stats.population : Math.floor(state.population || 0);
  const limit = Math.round(clampI(2000 + pop * 15 + patrimony * 0.08, 2000, 120000));
  const principal = Math.round(state.debt.principal || 0);
  const risk = clampI(principal / Math.max(1, limit), 0, 1)
    + (stats && stats.finance.net < 0 ? 0.25 : 0);
  const ratePerDay = round2(clampI(0.4 + risk * 0.8, 0.4, 1.2));
  return { limit, principal, available: Math.max(0, limit - principal),
    ratePerDay, currentRatePerDay: state.debt.ratePerDay || 0,
    interestPerDay: Math.round(principal * (state.debt.ratePerDay || 0) / 100),
    totalPaid: Math.round(state.debt.totalPaid || 0),
    totalInterest: Math.round(state.debt.totalInterest || 0),
    creditScore: Math.round(clampI(100 - (principal / Math.max(1, limit)) * 70
      - (stats && stats.finance.net < 0 ? 15 : 0), 5, 100)) };
}
export function takeLoan(state, amount, now) {
  const stats = computeStats(state, now);
  const info = loanInfo(state, stats);
  const value = Math.floor(Number(amount) || 0);
  if (value < 100) return { ok: false, error: 'Empréstimo mínimo de 🪙 100.' };
  if (value > info.available) {
    return { ok: false, error: `Limite de crédito: disponível 🪙 ${info.available} (limite 🪙 ${info.limit}).` };
  }
  state.debt.principal += value;
  state.debt.ratePerDay = info.ratePerDay;
  state.debt.cap = Math.max(state.debt.cap || 0, Math.round(info.limit * 1.5));
  state.debt.takenAt = now;
  state.debt.totalBorrowed = (state.debt.totalBorrowed || 0) + value;
  state.coins += value;
  addLedger(state, 'loan', `Empréstimo municipal (${info.ratePerDay}%/dia)`, value, 0, now);
  intelHistory(state, 'emprestimo', `Empréstimo de 🪙 ${value} a ${info.ratePerDay}%/dia`, now,
    `Dívida total 🪙 ${Math.round(state.debt.principal)} de limite 🪙 ${info.limit}.`);
  syncActiveCity(state);
  return { ok: true, amount: value, ratePerDay: info.ratePerDay, principal: Math.round(state.debt.principal) };
}
export function repayLoan(state, amount, now) {
  intelNormalizeCityFields(state);
  const principal = Math.round(state.debt.principal || 0);
  if (principal <= 0) return { ok: false, error: 'A cidade não tem dívida.' };
  const value = Math.min(principal, state.coins, Math.floor(Number(amount) || principal));
  if (value <= 0) return { ok: false, error: 'Sem moedas no tesouro para amortizar.' };
  state.coins -= value;
  state.debt.principal -= value;
  state.debt.totalPaid = (state.debt.totalPaid || 0) + value;
  if (state.debt.principal <= 0) { state.debt.principal = 0; state.debt.ratePerDay = 0; }
  addLedger(state, 'loan', 'Amortização da dívida municipal', -value, 0, now);
  intelHistory(state, 'emprestimo', `Amortização de 🪙 ${value}`, now,
    `Dívida restante 🪙 ${Math.round(state.debt.principal)}.`);
  syncActiveCity(state);
  return { ok: true, amount: value, principal: Math.round(state.debt.principal) };
}

// ---------- População dinâmica agregada (classe × faixa etária) ----------
const CLASS_INFO = {
  baixa: { name: 'Classe baixa', incomeMult: 0.7, weights: { moradia: 3, alimentacao: 3, emprego: 3, saude: 2, transporte: 2, educacao: 1.5, seguranca: 1.5, comercio: 1, lazer: 1, meioAmbiente: 1 } },
  media: { name: 'Classe média', incomeMult: 1.4, weights: { moradia: 2, alimentacao: 2, emprego: 2, saude: 2, educacao: 2.5, seguranca: 2, transporte: 1.5, comercio: 2, lazer: 1.5, meioAmbiente: 1.5 } },
  alta: { name: 'Classe alta', incomeMult: 3.2, weights: { moradia: 1.5, alimentacao: 1, emprego: 1, saude: 2, educacao: 2, seguranca: 2.5, transporte: 1, comercio: 2.5, lazer: 2.5, meioAmbiente: 2.5 } },
};
const AGE_INFO = {
  criancas: { name: 'crianças', weights: { educacao: 3, lazer: 2.5, saude: 2, seguranca: 2, alimentacao: 2 } },
  adultos: { name: 'adultos', weights: { emprego: 3, moradia: 2, transporte: 2, comercio: 1.5 } },
  idosos: { name: 'idosos', weights: { saude: 3.5, seguranca: 2.5, transporte: 2, lazer: 1.5, meioAmbiente: 1.5 } },
};
function groupSharesTarget(state, stats) {
  const byClass = stats.populationByClass || { baixa: 0, media: 0, alta: 0 };
  const total = Math.max(1, byClass.baixa + byClass.media + byClass.alta);
  const classShare = stats.population > 0
    ? { baixa: byClass.baixa / total, media: byClass.media / total, alta: byClass.alta / total }
    : { baixa: 1, media: 0, alta: 0 };
  const needs = stats.needs || {};
  let criancas = 0.22 + ((needs.educacao || 50) - 50) / 800;
  let idosos = 0.20 + ((needs.saude || 50) - 50) / 700;
  criancas = clampI(criancas, 0.14, 0.32); idosos = clampI(idosos, 0.12, 0.34);
  const ageShare = { criancas, idosos, adultos: Math.max(0.3, 1 - criancas - idosos) };
  const shares = {};
  for (const cls of Object.keys(CLASS_INFO)) {
    for (const age of Object.keys(AGE_INFO)) shares[`${cls}:${age}`] = classShare[cls] * ageShare[age];
  }
  return shares;
}
function weightedNeeds(needs, weights) {
  let sum = 0; let wsum = 0;
  for (const [k, w] of Object.entries(weights)) { sum += (needs[k] ?? 50) * w; wsum += w; }
  return wsum ? sum / wsum : 50;
}
export function populationGroups(state, stats) {
  intelNormalizeCityFields(state);
  const target = groupSharesTarget(state, stats);
  const saved = state.popGroups.shares;
  const shares = saved && Object.keys(target).every((k) => typeof saved[k] === 'number')
    ? saved : target;
  const groups = [];
  for (const cls of Object.keys(CLASS_INFO)) {
    for (const age of Object.keys(AGE_INFO)) {
      const key = `${cls}:${age}`;
      const weights = { ...CLASS_INFO[cls].weights };
      for (const [k, w] of Object.entries(AGE_INFO[age].weights)) weights[k] = (weights[k] || 0) + w;
      const satisfaction = Math.round(clampI(weightedNeeds(stats.needs || {}, weights), 0, 100));
      const worst = Object.entries(weights)
        .map(([k, w]) => ({ k, score: (stats.needs[k] ?? 50) - w * 2 }))
        .sort((a, b) => a.score - b.score)[0];
      groups.push({
        key, classTier: cls, age, name: `${CLASS_INFO[cls].name} · ${AGE_INFO[age].name}`,
        share: round2(shares[key] || 0), count: Math.round(stats.population * (shares[key] || 0)),
        incomePerDay: Math.round(BALANCE.wagePerJobMin * 1440 * CLASS_INFO[cls].incomeMult
          * (age === 'adultos' ? (stats.employmentRatio || 0) : 0.25)),
        satisfaction, topNeed: worst ? worst.k : null,
      });
    }
  }
  return groups;
}
function populationGroupSatisfaction(state, partial) {
  const needs = partial.needs || {};
  const byClass = partial.populationByClass || { baixa: 1, media: 0, alta: 0 };
  const total = Math.max(1, byClass.baixa + byClass.media + byClass.alta);
  let sum = 0;
  for (const cls of Object.keys(CLASS_INFO)) {
    sum += weightedNeeds(needs, CLASS_INFO[cls].weights) * (byClass[cls] / total);
  }
  return clampI(sum, 0, 100);
}
// Migração agregada entre cidades do império (limitada, nunca esvazia).
export function intelMigrationStep(state, now) {
  ensureIntel(state, now);
  syncActiveCity(state);
  const cities = (state.empire && state.empire.cities) || [];
  if (cities.length < 2) return null;
  const infos = cities.map((snap) => {
    const stats = computeStats({ ...state, ...snap }, now);
    return { snap, stats, attr: cityAttractiveness(stats) };
  }).sort((a, b) => b.attr - a.attr);
  const best = infos[0]; const worst = infos[infos.length - 1];
  if (!best || !worst || best === worst || best.attr - worst.attr < 15) return null;
  const space = Math.max(0, best.stats.housing - best.stats.population);
  const floorKeep = Math.min(worst.stats.population, Math.max(20, worst.stats.housing * 0.4));
  const canLeave = Math.max(0, worst.stats.population - floorKeep);
  const move = Math.floor(Math.min(space, canLeave, worst.stats.population * 0.02 + 1, 25));
  if (move <= 0) return null;
  worst.snap.population = Math.max(0, (worst.snap.population || 0) - move);
  best.snap.population = (best.snap.population || 0) + move;
  const active = cities.find((c) => c.id === state.empire.activeCityId);
  if (active) state.population = active.population;
  const text = `${move} moradores migraram de ${worst.snap.name} para ${best.snap.name} `
    + `(atratividade ${Math.round(worst.attr)} → ${Math.round(best.attr)}: segurança, poluição, empregos e serviços).`;
  intelNormalizeCityFields(state);
  state.intelCity.migrationLog.push({ t: now, text });
  state.intelCity.migrationLog = state.intelCity.migrationLog.slice(-20);
  intelHistory(state, 'migracao', text, now);
  syncActiveCity(state);
  return { move, from: worst.snap.name, to: best.snap.name, text };
}

// ---------- Personagens sociais: reações contextuais ----------
function characterReaction(state, stats, ch) {
  const eco = stats.economy || {};
  const rel = relationOf(state, ch.id);
  const say = (key, mood, text) => ({ characterId: ch.id, key, mood, text, relation: rel });
  switch (ch.id) {
    case 'marta':
      if (stats.finance.net < 0) return say('caixa-negativo', 'preocupada',
        `O orçamento está 🪙 ${Math.abs(stats.finance.net).toFixed(1)}/min no vermelho. Antes de obra nova, segure o caixa ou ajuste a política.`);
      if ((state.debt && state.debt.principal) > 0) return say('divida', 'atenta',
        `Temos dívida de 🪙 ${Math.round(state.debt.principal)}. Amortizar um pouco por vez sai mais barato que o juro.`);
      return say('caixa-ok', 'confiante', `Caixa sob controle: líquido de 🪙 ${stats.finance.net.toFixed(1)}/min e satisfação ${stats.satisfaction}%.`);
    case 'rui':
      if (stats.unemploymentRate > 0.2) return say('desemprego', 'impaciente',
        `${stats.unemployed} pessoas sem trabalho! Indústria e comércio novos viram salário, consumo e imposto.`);
      if (eco.logisticsFactor !== undefined && eco.logisticsFactor < 0.85) return say('logistica', 'frustrado',
        'A cadeia trava nos caminhões. Garagem ou centro de distribuição destrava minha produção.');
      return say('industria-ok', 'satisfeito', `Processamento em ${stats.processRate.toFixed(1)}/min. Com incentivo industrial, eu expando mais rápido.`);
    case 'lia':
      if (stats.environmentQuality < 45) return say('poluicao', 'indignada',
        `Qualidade ambiental em ${stats.environmentQuality}%! Parque, reciclagem e incentivo verde não são enfeite.`);
      if (stats.needs.meioAmbiente < 60) return say('verde-fraco', 'cobradora',
        'O verde está perdendo para a poluição. Um parque perto das casas muda o humor do bairro.');
      return say('verde-ok', 'feliz', `Ar limpo (${stats.environmentQuality}%) atrai família e turista. Continue assim.`);
    case 'otto':
      if (stats.cityLevel >= 7 && !state.buildings.some((b) => b.type === 'centro_ia')) return say('sem-ia', 'ansioso',
        'Já somos nível 7 e ainda sem Centro de IA. A cidade pode pensar junto com você, prefeito.');
      if (stats.needs.educacao < 50) return say('educacao', 'preocupado',
        'Educação abaixo da metade limita a era futurista. Escola e universidade são investimento, não custo.');
      return say('ciencia-ok', 'inspirado', `Produtividade em ${Math.round(stats.productivity * 100)}%. Ciência aplicada vira moeda e prestígio.`);
    case 'sofia': {
      const worst = Object.entries(stats.serviceCoverage || {}).sort((a, b) => a[1] - b[1])[0];
      if (worst && worst[1] < 55 && stats.population >= 30) return say('servico-critico', 'cobradora',
        `Cobertura de ${worst[0]} em ${worst[1]}%. Serviço crítico vira reclamação, depois vira voto contra.`);
      return say('servicos-ok', 'organizada', 'Serviços sob controle. Posso auditar desperdício no painel de governança quando quiser.');
    }
    case 'valeria':
      if ((eco.priceIndex || 100) > 115 && stats.stock.goods > 80) return say('preco-alto-estoque', 'oportunista',
        `Preço em ${eco.priceIndex} e estoque cheio: hora de vender excedente às cidades simuladas.`);
      if (stats.needs.comercio < 55 && stats.population >= 30) return say('comercio-fraco', 'cobradora',
        'Morador sem comércio perto gasta fora da cidade. Um mercado muda o bairro inteiro.');
      return say('comercio-ok', 'confiante', `Demanda externa em ${Math.round((state.intel.world.demandIndex || 1) * 100)}%. Comércio com estoque vende a ${Math.round(stats.commerceStockFactor * 100)}%.`);
    case 'dona_cleusa': {
      const worstNeed = Object.entries(stats.needs || {}).sort((a, b) => a[1] - b[1])[0];
      if (worstNeed && worstNeed[1] < 50 && stats.population >= 20) return say('bairro-cobra', 'cobradora',
        `Nos bairros, o que mais falta é ${worstNeed[0]} (${worstNeed[1]}%). O povo sente antes do relatório, prefeito.`);
      return say('bairro-ok', 'grata', `Satisfação em ${stats.satisfaction}%. Quando o bairro é ouvido, a cidade cresce junto.`);
    }
    case 'kenji': {
      const offer = (state.intel.competitors || []).find((c) => c.offer);
      if (offer) return say('oferta', 'diplomata',
        `${offer.name} fez uma oferta comercial. Veja no painel Mundo: aceitar melhora a relação e o caixa.`);
      const agreements = (state.intel.competitors || []).filter((c) => c.agreement).length;
      return say('diplomacia', 'diplomata', agreements
        ? `Temos ${agreements} acordo(s) ativo(s) com cidades simuladas. Demanda externa agradece.`
        : 'Nenhum acordo com as cidades simuladas ainda. Comércio e acordo trazem demanda de fora.');
    }
    default:
      return say('neutro', 'neutro', ch.personality);
  }
}
export function characterPanel(state, stats, now) {
  ensureIntel(state, now);
  return CHARACTERS.map((ch) => {
    const rec = state.intel.characters[ch.id];
    const reaction = characterReaction(state, stats, ch);
    return { ...ch, relation: relationOf(state, ch.id), mood: reaction.mood,
      reaction: reaction.text, history: rec.history.slice(-5).reverse() };
  });
}
function recordCharacterReactions(state, stats, now) {
  ensureIntel(state, now);
  for (const ch of CHARACTERS) {
    const rec = state.intel.characters[ch.id];
    const reaction = characterReaction(state, stats, ch);
    if (reaction.key === rec.lastKey && now - (rec.lastAt || 0) < 12 * 3600 * 1000) continue;
    if (reaction.key === 'caixa-ok' || reaction.key.endsWith('-ok')) continue; // só registra o que pede atenção
    rec.lastKey = reaction.key; rec.lastAt = now; rec.mood = reaction.mood;
    rec.history.push({ t: now, key: reaction.key, mood: reaction.mood, text: reaction.text });
    rec.history = rec.history.slice(-20);
  }
}

// ---------- Governança inteligente ----------
export function simulatePolicies(state, now) {
  const stats = computeStats(state, now);
  const rows = [];
  for (const tax of POLICIES.taxRate) {
    for (const inc of POLICIES.incentive) {
      const clone = { ...state, policies: { taxRate: tax.id, incentive: inc.id } };
      const s = computeStats(clone, now);
      rows.push({
        taxRate: tax.id, incentive: inc.id,
        label: `${tax.name} + ${inc.name}`,
        current: state.policies.taxRate === tax.id && state.policies.incentive === inc.id,
        taxes: round2(s.finance.taxes), net: round2(s.finance.net),
        satisfaction: s.satisfaction, approval: s.approval,
        populationTarget: s.populationTarget, productivity: round2(s.productivity),
        deltaNet: round2(s.finance.net - stats.finance.net),
        deltaSatisfaction: s.satisfaction - stats.satisfaction,
      });
    }
  }
  return { current: { taxes: round2(stats.finance.taxes), net: round2(stats.finance.net),
    satisfaction: stats.satisfaction, approval: stats.approval,
    populationTarget: stats.populationTarget }, rows };
}
export function wasteDetector(state, stats, now) {
  const items = [];
  const ready = state.buildings.filter((b) => isReady(b, now));
  for (const b of ready) {
    const def = buildingDef(b.type);
    const profit = buildingProfitPerMin(state, b, stats);
    const maint = buildingMaintenance(state, b);
    if (profit < -2.5 && !['Serviços', 'Lazer', 'Monumentos'].includes(def.category)) {
      items.push({ kind: 'deficitario', severity: Math.min(5, Math.ceil(-profit / 2)),
        text: `${def.emoji} ${def.name} (Nv. ${b.level}) perde 🪙 ${Math.abs(profit).toFixed(1)}/min (manutenção 🪙 ${maint.toFixed(1)}/min).`,
        suggestion: 'Melhorar, especializar em eficiência ou demolir se não for estratégico.' });
    } else if (maint > 3 && profit < 0 && def.category === 'Serviços') {
      items.push({ kind: 'manutencao', severity: 2,
        text: `${def.emoji} ${def.name} custa 🪙 ${maint.toFixed(1)}/min de manutenção (serviço público, custo esperado).`,
        suggestion: 'Confira se a cobertura já não está acima de 150%: talvez sobre capacidade.' });
    }
  }
  for (const [type, cap] of Object.entries(stats.serviceCap || {})) {
    if (stats.population >= 40 && cap > stats.population * 2.2) {
      items.push({ kind: 'cobertura-duplicada', severity: 2,
        text: `Cobertura de ${type} em ${Math.round(cap / stats.population * 100)}% da população: capacidade duplicada.`,
        suggestion: 'Evite construir mais deste serviço até a população crescer.' });
    }
  }
  if (stats.energy > 0 && stats.energyUse < stats.energy * 0.35 && stats.population >= 60) {
    items.push({ kind: 'energia-ociosa', severity: 1,
      text: `Energia ociosa: uso ${Math.floor(stats.energyUse)} de ${Math.floor(stats.energy)} gerados.`,
      suggestion: 'Espaço para indústria/comércio sem nova usina por enquanto.' });
  }
  const storedReady = ready.reduce((a, b) => a + Math.floor(b.stored || 0), 0);
  if (storedReady > 800) {
    items.push({ kind: 'caixa-parado', severity: 2,
      text: `🪙 ${storedReady} parados nos edifícios esperando coleta.`,
      suggestion: 'Colete ou ligue a coleta automática (grátis).' });
  }
  if (stats.storageCap > 0 && stats.stock.goods > stats.storageCap * 0.9 && stats.goodsDemand < 2) {
    items.push({ kind: 'estoque-parado', severity: 2,
      text: `Estoque de produtos quase cheio (${Math.floor(stats.stock.goods)}/${Math.floor(stats.storageCap)}) com pouca demanda local.`,
      suggestion: 'Venda o excedente às cidades simuladas ou crie rota para outra cidade sua.' });
  }
  return items.sort((a, b) => b.severity - a.severity).slice(0, 10);
}
export function govSnapshot(state, stats, now) {
  ensureIntel(state, now);
  const snap = { t: now, coins: Math.floor(state.coins), population: stats.population,
    satisfaction: stats.satisfaction, approval: stats.approval,
    taxes: round2(stats.finance.taxes), net: round2(stats.finance.net),
    priceIndex: stats.economy ? stats.economy.priceIndex : 100,
    debt: Math.round((state.debt && state.debt.principal) || 0) };
  const snaps = state.intel.gov.snapshots;
  if (!snaps.length || now - snaps[snaps.length - 1].t >= 3600 * 1000) {
    snaps.push(snap);
    state.intel.gov.snapshots = snaps.slice(-40);
  }
  return snap;
}
export function intelRecordPolicy(state, kind, from, to, now) {
  ensureIntel(state, now);
  const stats = computeStats(state, now || state.lastTick || 0);
  const entry = { t: now || state.lastTick || 0, kind, from, to,
    before: state.intel.gov._pendingBefore || null,
    after: { taxes: round2(stats.finance.taxes), net: round2(stats.finance.net),
      satisfaction: stats.satisfaction, approval: stats.approval,
      populationTarget: stats.populationTarget } };
  delete state.intel.gov._pendingBefore;
  state.intel.gov.policyLog.push(entry);
  state.intel.gov.policyLog = state.intel.gov.policyLog.slice(-30);
  intelHistory(state, 'politica', `Política ${kind}: ${from} → ${to}`, entry.t,
    `Impostos 🪙 ${entry.after.taxes}/min · satisfação ${entry.after.satisfaction}% · aprovação ${entry.after.approval}%.`);
  return entry;
}
export function intelPolicyBefore(state, now) {
  ensureIntel(state, now);
  const stats = computeStats(state, now || state.lastTick || 0);
  state.intel.gov._pendingBefore = { taxes: round2(stats.finance.taxes),
    net: round2(stats.finance.net), satisfaction: stats.satisfaction,
    approval: stats.approval, populationTarget: stats.populationTarget };
}

// ---------- Planejamento urbano assistido ----------
export function scorePlacement(state, type, now, limit = 5) {
  const def = buildingDef(type);
  if (!def) return [];
  const stats = computeStats(state, now);
  const results = [];
  const occupied = new Map();
  for (const b of state.buildings) {
    const d = buildingDef(b.type);
    for (let dx = 0; dx < d.size; dx++) for (let dy = 0; dy < d.size; dy++) {
      occupied.set(`${b.x + dx},${b.y + dy}`, b);
    }
  }
  for (let y = 0; y < state.gridSize; y++) {
    for (let x = 0; x < state.gridSize; x++) {
      if (!canPlace(state, type, x, y).ok) continue;
      const regionId = regionAt(x + def.size / 2, y + def.size / 2);
      if (!isRegionUnlocked(state, regionId)) continue;
      const region = regionDef(regionId);
      let score = 40; const reasons = [];
      if (region.affinity.includes(def.category)) { score += 26; reasons.push(`afinidade da ${region.name} (+25% rendimento)`); }
      let housingNear = 0; let industryNear = 0; let serviceNear = 0; let greenNear = 0; let commerceNear = 0;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const b = occupied.get(`${x + dx},${y + dy}`);
        if (!b || (dx >= 0 && dx < def.size && dy >= 0 && dy < def.size)) continue;
        const bd = buildingDef(b.type);
        if (bd.housing) housingNear += bd.housing;
        if (bd.category === 'Industrial') industryNear++;
        if (bd.serviceType) serviceNear++;
        if (bd.green) greenNear += bd.green;
        if (bd.category === 'Comercial') commerceNear++;
      }
      if (def.serviceType || def.foodCap || def.commerceCap) {
        const add = clampI(housingNear / 6, 0, 20); score += add;
        if (add > 6) reasons.push('perto de muita moradia (cobertura onde o povo está)');
        if (serviceNear >= 3) { score -= 8; reasons.push('já há serviços vizinhos (cobertura duplicada)'); }
      }
      if (def.housing) {
        if (industryNear > 0) { score -= industryNear * 7; reasons.push('perto de indústria (poluição no quintal)'); }
        if (greenNear > 0) { score += clampI(greenNear, 0, 10); reasons.push('verde por perto'); }
        if (commerceNear > 0) { score += 6; reasons.push('comércio a poucos passos'); }
        if (serviceNear > 0) { score += 6; reasons.push('serviços por perto'); }
      }
      if (def.pollution >= 5) {
        if (housingNear > 40) { score -= 18; reasons.push('poluição perto de muita moradia'); }
        else if (housingNear === 0) { score += 10; reasons.push('longe das casas (poluição isolada)'); }
        if (industryNear > 0) { score += 8; reasons.push('junto ao polo industrial/logístico'); }
      }
      if (def.category === 'Comercial' && housingNear > 0) {
        score += clampI(housingNear / 8, 0, 16); reasons.push('clientes morando perto');
      }
      if (def.category === 'Lazer' && housingNear > 0) {
        score += clampI(housingNear / 8, 0, 14); reasons.push('lazer onde o povo mora');
      }
      const centerDist = Math.abs(x - state.gridSize / 2) + Math.abs(y - state.gridSize / 2);
      score += clampI(6 - centerDist / 3, -4, 6);
      const terrain = state.terrain && state.terrain.features
        ? state.terrain.features.find((f) => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1) : null;
      if (terrain && (def.rawRate || def.green)) { score += 5; reasons.push('perto de recurso natural do terreno'); }
      results.push({ x, y, regionId, regionName: region.name,
        score: Math.round(clampI(score, 0, 100)), reasons: reasons.slice(0, 3),
        cost: placementCost(state, type) });
    }
  }
  void stats;
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}
export function coverageAnalysis(state, stats, now) {
  const perRegion = REGIONS.map((region) => {
    const pop = stats.populationByRegion[region.id] || 0;
    const caps = (stats.serviceByRegion && stats.serviceByRegion[region.id]) || {};
    const worst = Object.entries(caps)
      .map(([k, cap]) => ({ k, pct: pop ? Math.round(cap / pop * 100) : 100 }))
      .sort((a, b) => a.pct - b.pct)[0];
    return { id: region.id, name: region.name, emoji: region.emoji,
      unlocked: isRegionUnlocked(state, region.id), population: pop,
      buildings: state.buildings.filter((b) => buildingRegion(b) === region.id).length,
      worstService: worst || null };
  });
  const inadequate = [];
  for (const b of state.buildings) {
    if (!isReady(b, now)) continue;
    const def = buildingDef(b.type);
    const regionId = buildingRegion(b);
    if (def.housing && regionId === 'industrial' && stats.pollution > 18) {
      inadequate.push(`${def.emoji} ${def.name} morando na área industrial com poluição ${Math.floor(stats.pollution)}.`);
    }
    if (def.pollution >= 8 && regionId === 'residencial') {
      inadequate.push(`${def.emoji} ${def.name} poluindo dentro da área residencial.`);
    }
  }
  const occupiedTiles = state.buildings.reduce((a, b) => a + buildingDef(b.type).size ** 2, 0);
  const occupancy = Math.round(occupiedTiles / (state.gridSize * state.gridSize) * 100);
  const locked = REGIONS.filter((r) => !isRegionUnlocked(state, r.id));
  return { perRegion, inadequate: inadequate.slice(0, 6), occupancy,
    expansionSuggestion: occupancy >= 65
      ? `Território ${occupancy}% ocupado: expandir ou desbloquear região (${locked.map((r) => r.name).join(', ') || 'nenhuma travada'}) libera os melhores terrenos.`
      : locked.length
        ? `Território ${occupancy}% ocupado. Próxima região a abrir: ${locked[0].name} (nível ${locked[0].unlock.cityLevel}, 🪙 ${locked[0].unlock.cost}).`
        : `Território ${occupancy}% ocupado, todas as regiões abertas.` };
}

// ---------- Logística inteligente ----------
export function diagnoseLogistics(state, stats, now) {
  const eco = stats.economy || intelEconomyFactors(state, stats);
  const bottlenecks = [];
  const storagePct = stats.storageCap ? Math.round(Math.max(stats.stock.raw, stats.stock.goods) / stats.storageCap * 100) : 0;
  if (storagePct >= 85) bottlenecks.push({ kind: 'deposito-cheio', severity: 4,
    text: `Depósito ${storagePct}% cheio (matéria-prima ${Math.floor(stats.stock.raw)}, produtos ${Math.floor(stats.stock.goods)} de ${Math.floor(stats.storageCap)}). Produção nova é descartada no teto.`,
    suggestion: 'Depósito ou centro de distribuição; ou venda/roteie o excedente.', building: 'deposito' });
  if (stats.processRate > 0 && stats.rawRate < stats.processRate * 0.7 && stats.stock.raw < stats.processRate * 10) {
    bottlenecks.push({ kind: 'sem-materia-prima', severity: 4,
      text: `Fábricas processam ${stats.processRate.toFixed(1)}/min mas a extração é ${stats.rawRate.toFixed(1)}/min e o estoque de matéria-prima está baixo.`,
      suggestion: 'Fazenda/mineradora ou rota de matéria-prima de outra cidade sua.', building: 'fazenda' });
  }
  if (stats.goodsDemand > 0 && stats.stock.goods < stats.goodsDemand * 5) {
    bottlenecks.push({ kind: 'sem-produtos', severity: 3,
      text: `Comércio pede ${stats.goodsDemand.toFixed(1)} produtos/min e o estoque (${Math.floor(stats.stock.goods)}) dura poucos minutos: vendas a ${Math.round(stats.commerceStockFactor * 100)}%.`,
      suggestion: 'Mais processamento (oficina/fábrica) ou comprar de cidade simulada.', building: 'oficina' });
  }
  if (eco.logisticsFactor < 0.85) {
    bottlenecks.push({ kind: 'frota-insuficiente', severity: 4,
      text: `Frota de ${Math.floor(stats.logisticsCap)} unid./min para necessidade de ${(stats.processRate + stats.goodsDemand).toFixed(1)}/min (fator ${Math.round(eco.logisticsFactor * 100)}%).`,
      suggestion: 'Garagem de caminhões (+14/min) ou centro de distribuição (+20/min e estoque).', building: 'garagem_caminhoes' });
  }
  // Demanda regional: desequilíbrio entre cidades do império
  syncActiveCity(state);
  const cities = (state.empire && state.empire.cities) || [];
  if (cities.length > 1) {
    for (const resource of ['raw', 'goods']) {
      const sorted = [...cities].sort((a, b) => (b.stock[resource] || 0) - (a.stock[resource] || 0));
      const rich = sorted[0]; const poor = sorted[sorted.length - 1];
      if ((rich.stock[resource] || 0) > 150 && (poor.stock[resource] || 0) < 40) {
        bottlenecks.push({ kind: 'demanda-regional', severity: 3,
          text: `${rich.name} tem ${Math.floor(rich.stock[resource])} de ${TRADE_RESOURCES[resource].name} e ${poor.name} só ${Math.floor(poor.stock[resource] || 0)}.`,
          suggestion: `Rota ${rich.name} → ${poor.name} equilibra sem construir nada.`,
          route: { fromCityId: rich.id, toCityId: poor.id, resource } });
      }
    }
  }
  const manualCost = 'Manual: você decide cada rota/venda, custo só da logística+taxa (5%).';
  const autoCost = `Automação (se ligada): mesma logística+taxa, com teto diário de 🪙 ${state.intel.automation.dailyCap} e reserva de 🪙 ${state.intel.automation.reserve}; nunca gasta gemas.`;
  return { bottlenecks: bottlenecks.sort((a, b) => b.severity - a.severity),
    storagePct, logisticsFactor: eco.logisticsFactor, manualCost, autoCost };
}

// ---------- Cidades simuladas concorrentes (mesmas regras fundamentais) ----------
// Não são jogadores reais: são cidades simuladas offline, rotuladas como tal.
// Evoluem com moradia/empregos/energia limitando população, impostos,
// salários, manutenção e investimento do excedente — as mesmas regras-base
// da cidade do jogador, em modelo agregado.
const SPEC_GROWTH = {
  industrial: { investAt: 5000, housingPer: 18, jobsPer: 14, ratePerBuilding: 9, satTarget: 58 },
  comercial: { investAt: 4500, housingPer: 20, jobsPer: 12, ratePerBuilding: 10, satTarget: 66 },
  verde: { investAt: 6000, housingPer: 16, jobsPer: 8, ratePerBuilding: 6, satTarget: 78 },
  tecnologica: { investAt: 7000, housingPer: 22, jobsPer: 13, ratePerBuilding: 11, satTarget: 70 },
  turistica: { investAt: 5500, housingPer: 15, jobsPer: 11, ratePerBuilding: 8, satTarget: 74 },
  maritima: { investAt: 5200, housingPer: 17, jobsPer: 11, ratePerBuilding: 9, satTarget: 70 },
};
export function evolveCompetitors(state, minutes, now) {
  ensureIntel(state, now);
  const hours = clampI(Math.floor(minutes / 60), 0, 24);
  const lines = [];
  if (hours <= 0) return lines;
  const demand = state.intel.world.demandIndex || 1;
  for (const c of state.intel.competitors) {
    const spec = SPEC_GROWTH[c.spec] || SPEC_GROWTH.comercial;
    const beforePop = c.population; const beforeBuildings = c.buildings;
    for (let h = 0; h < hours; h++) {
      const employment = clampI(c.jobs / Math.max(1, c.population * 0.5), 0, 1);
      const consumption = clampI(1 - (1 - employment) * 0.3, 0.7, 1.05);
      const taxes = c.population * BALANCE.taxPerPopMin * 60 * consumption;
      const revenue = c.buildings * spec.ratePerBuilding * 60 * demand * consumption / 10;
      const salaries = c.jobs * BALANCE.wagePerJobMin * 60;
      const maintenance = c.buildings * 2.4;
      c.coins = Math.max(0, c.coins + taxes + revenue - salaries - maintenance);
      c.goods = clampI(c.goods + c.buildings * 0.4 - c.population * 0.01, 0, 4000);
      c.raw = clampI(c.raw + c.buildings * 0.3 - c.buildings * 0.25, 0, 4000);
      // Investimento: só constrói com excedente e energia para sustentar.
      const buildCost = 900 + c.buildings * 55;
      if (c.coins > spec.investAt + buildCost && demand > 0.88) {
        c.coins -= buildCost;
        c.buildings++;
        c.housing += spec.housingPer;
        c.jobs += spec.jobsPer;
        c.energy = (c.energy || 0) + 10;
      }
      const target = Math.min(c.housing, c.housing * (0.5 + 0.5 * employment));
      const step = clampI((target - c.population) * 0.03, -c.population * 0.01 - 1, 14);
      c.population = clampI(c.population + step, 10, 500000);
      const satTarget = spec.satTarget - (1 - employment) * 18 - (demand < 0.92 ? 6 : 0);
      c.satisfaction = clampI(c.satisfaction + (satTarget - c.satisfaction) * 0.05, 5, 100);
    }
    c.population = Math.round(c.population); c.coins = Math.round(c.coins);
    c.goods = Math.round(c.goods); c.raw = Math.round(c.raw);
    c.satisfaction = Math.round(c.satisfaction);
    c.lastEvolvedAt = now;
    if (c.buildings > beforeBuildings) {
      lines.push(`${c.emoji} ${c.name} (simulada) construiu ${c.buildings - beforeBuildings} edifício(s); população ${Math.round(beforePop)} → ${c.population}.`);
    } else if (Math.abs(c.population - beforePop) >= 20) {
      lines.push(`${c.emoji} ${c.name} (simulada): população ${Math.round(beforePop)} → ${c.population}.`);
    }
  }
  return lines;
}
export function competitorRanking(state, now) {
  ensureIntel(state, now);
  syncActiveCity(state);
  const mine = ((state.empire && state.empire.cities) || []).map((snap) => {
    const stats = computeStats({ ...state, ...snap }, now);
    return { id: snap.id, name: snap.name, emoji: snap.emblem || '🏙️', simulated: false,
      population: stats.population, satisfaction: stats.satisfaction,
      buildings: snap.buildings.length,
      patrimony: snap.buildings.reduce((a, b) => a + (b.invested || 0), 0) + state.coins };
  });
  const theirs = state.intel.competitors.map((c) => ({
    id: c.id, name: c.name, emoji: c.emoji, simulated: true, spec: c.spec,
    population: c.population, satisfaction: c.satisfaction, buildings: c.buildings,
    patrimony: Math.round(c.coins + c.buildings * 900), relation: c.relation,
    agreement: !!c.agreement, offer: c.offer || null, desc: c.desc,
  }));
  return [...mine, ...theirs].sort((a, b) => b.patrimony - a.patrimony);
}
function maybeCompetitorOffer(state, stats, now) {
  ensureIntel(state, now);
  for (const c of state.intel.competitors) {
    if (c.offer && now > c.offer.expiresAt) c.offer = null;
    if (c.offer || now < (c.offerCooldownUntil || 0)) continue;
    const priceIndex = stats.economy ? stats.economy.priceIndex : 100;
    if (stats.stock.goods > Math.max(100, (stats.storageCap || 120) * 0.55) && c.goods < 120) {
      const qty = Math.min(120, Math.floor(stats.stock.goods * 0.35));
      const unit = round2(TRADE_RESOURCES.goods.basePrice * priceIndex / 100 * 1.08);
      c.offer = { kind: 'buy', resource: 'goods', qty, unitPrice: unit,
        total: Math.round(qty * unit), createdAt: now, expiresAt: now + 24 * 3600 * 1000 };
      intelHistory(state, 'comercio', `${c.name} (simulada) quer comprar ${qty} produtos por 🪙 ${c.offer.total}`, now);
      return c.offer;
    }
    if (stats.stock.goods < 40 && stats.goodsDemand > 2 && c.goods > 220 && state.coins > 600) {
      const qty = 80;
      const unit = round2(TRADE_RESOURCES.goods.basePrice * priceIndex / 100 * 0.96);
      c.offer = { kind: 'sell', resource: 'goods', qty, unitPrice: unit,
        total: Math.round(qty * unit), createdAt: now, expiresAt: now + 24 * 3600 * 1000 };
      intelHistory(state, 'comercio', `${c.name} (simulada) oferece ${qty} produtos por 🪙 ${c.offer.total}`, now);
      return c.offer;
    }
  }
  return null;
}
export function acceptCompetitorOffer(state, competitorId, now) {
  ensureIntel(state, now);
  const c = state.intel.competitors.find((x) => x.id === competitorId);
  if (!c || !c.offer) return { ok: false, error: 'Nenhuma oferta ativa desta cidade simulada.' };
  if (now > c.offer.expiresAt) { c.offer = null; return { ok: false, error: 'A oferta expirou.' }; }
  const offer = c.offer;
  if (offer.kind === 'buy') {
    if ((state.stock.goods || 0) < offer.qty) return { ok: false, error: 'Estoque de produtos insuficiente para a venda.' };
    state.stock.goods -= offer.qty;
    state.coins += offer.total;
    c.goods += offer.qty; c.coins = Math.max(0, c.coins - offer.total);
    addLedger(state, 'trade', `Venda p/ ${c.name} (simulada): ${offer.qty} produtos`, offer.total, 0, now);
  } else {
    if (state.coins < offer.total) return { ok: false, error: 'Moedas insuficientes para a compra.' };
    const stats = computeStats(state, now);
    if (state.stock.goods + offer.qty > stats.storageCap) return { ok: false, error: 'Depósito sem espaço para a compra.' };
    state.coins -= offer.total;
    state.stock.goods += offer.qty;
    c.goods -= offer.qty; c.coins += offer.total;
    addLedger(state, 'trade', `Compra de ${c.name} (simulada): ${offer.qty} produtos`, -offer.total, 0, now);
  }
  c.offer = null;
  c.offerCooldownUntil = now + 12 * 3600 * 1000;
  c.relation = clampI(c.relation + 1, -10, 20);
  intelHistory(state, 'comercio', `Oferta de ${c.name} aceita (${offer.kind === 'buy' ? 'venda' : 'compra'} de ${offer.qty} produtos, 🪙 ${offer.total})`, now);
  syncActiveCity(state);
  return { ok: true, offer, relation: c.relation };
}
export function declineCompetitorOffer(state, competitorId, now) {
  ensureIntel(state, now);
  const c = state.intel.competitors.find((x) => x.id === competitorId);
  if (!c || !c.offer) return { ok: false, error: 'Nenhuma oferta ativa.' };
  c.offer = null;
  c.offerCooldownUntil = now + 24 * 3600 * 1000;
  intelHistory(state, 'comercio', `Oferta de ${c.name} (simulada) recusada`, now);
  return { ok: true };
}
export function proposeAgreement(state, competitorId, now) {
  ensureIntel(state, now);
  const c = state.intel.competitors.find((x) => x.id === competitorId);
  if (!c) return { ok: false, error: 'Cidade simulada não encontrada.' };
  if (c.agreement) return { ok: false, error: 'Acordo já ativo com esta cidade simulada.' };
  const cost = c.relation >= 2 ? 0 : 1000;
  if (state.coins < cost) return { ok: false, error: `Acordo custa 🪙 ${cost} (grátis com relação ≥ 2, via comércio).` };
  state.coins -= cost;
  c.agreement = true;
  c.relation = clampI(c.relation + 2, -10, 20);
  addLedger(state, 'trade', `Acordo comercial com ${c.name} (simulada)`, -cost, 0, now);
  intelHistory(state, 'acordo', `Acordo comercial com ${c.name} (simulada): demanda externa +2%`, now);
  addRelation(state, 'kenji', 1);
  return { ok: true, cost, relation: c.relation };
}

// ---------- Mundo dinâmico offline (dentro do teto do GDD) ----------
export function intelOffline(state, offlineResult, now) {
  ensureIntel(state, now);
  const lines = [];
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return lines;
  const minutes = (offlineResult.effectiveMs / 60000) * BALANCE.offlineEfficiency;
  const demandBefore = state.intel.world.demandIndex;
  lines.push(...evolveCompetitors(state, minutes, now));
  const stats = computeStats(state, now);
  evolveWorldDemand(state, stats, minutes);
  if (Math.abs(state.intel.world.demandIndex - demandBefore) >= 0.03) {
    lines.push(`🌐 Demanda externa ${state.intel.world.demandIndex > demandBefore ? 'subiu' : 'caiu'} para ${Math.round(state.intel.world.demandIndex * 100)}% (cidades simuladas e preços).`);
  }
  maybeCompetitorOffer(state, stats, now);
  const offer = state.intel.competitors.find((c) => c.offer);
  if (offer) lines.push(`🤝 ${offer.name} (simulada) deixou uma oferta comercial esperando no painel Mundo.`);
  if ((state.debt && state.debt.principal) > 0) {
    lines.push(`🏦 Dívida municipal em 🪙 ${Math.round(state.debt.principal)} (juro de ${state.debt.ratePerDay}%/dia capitalizado, com teto).`);
  }
  state.intel.world.summary = lines.slice(0, 6);
  state.intel.world.lastEvolvedAt = now;
  if (lines.length) intelHistory(state, 'mundo', 'Resumo do mundo enquanto você estava fora', now, lines.join(' '));
  return lines;
}
function evolveWorldDemand(state, stats, minutes) {
  ensureIntel(state, state.lastTick || 0);
  const comps = state.intel.competitors;
  const avgSat = comps.reduce((a, c) => a + c.satisfaction, 0) / Math.max(1, comps.length);
  const priceIndex = stats.economy ? stats.economy.priceIndex : 100;
  const target = clampI(0.92 + (avgSat - 60) / 220 - (priceIndex - 100) / 600
    + comps.filter((c) => c.agreement).length * 0.015, 0.85, 1.18);
  const step = clampI(minutes / 600, 0, 0.5);
  state.intel.world.demandIndex = round2(clampI(
    state.intel.world.demandIndex + (target - state.intel.world.demandIndex) * step, 0.8, 1.25));
}

// ---------- Eventos e narrativas dinâmicas contextuais ----------
export const INTEL_EVENTS = [
  { id: 'greve_desemprego', emoji: '✊', title: 'Greve por empregos', character: 'dona_cleusa',
    trigger: (s, st) => st.population >= 80 && st.unemploymentRate > 0.25,
    desc: 'O desemprego passou de 25% e os bairros pararam. Dona Cleusa pede um plano de empregos.',
    options: [
      { id: 'frente', label: 'Frente de trabalho municipal', coins: -900, satisfaction: 6, productivity: 0.03, durationMin: 720, relation: { dona_cleusa: 2, rui: 1 } },
      { id: 'prometer', label: 'Prometer e ganhar tempo', coins: 0, satisfaction: -7, productivity: -0.08, durationMin: 360, relation: { dona_cleusa: -2 } } ] },
  { id: 'investimento_valeria', emoji: '💼', title: 'Valéria quer investir', character: 'valeria',
    trigger: (s, st) => st.population >= 100 && st.satisfaction >= 72 && st.needs.comercio >= 60,
    desc: 'Cidade satisfeita e comércio forte: Valéria oferece investir e atrair clientes de fora.',
    options: [
      { id: 'parceria', label: 'Fechar parceria comercial', coins: 1500, satisfaction: 3, productivity: 0.04, durationMin: 1440, relation: { valeria: 2 } },
      { id: 'cautela', label: 'Agradecer e manter o ritmo', coins: 0, satisfaction: 1, productivity: 0, durationMin: 120, relation: { valeria: -1 } } ] },
  { id: 'descoberta_jazida', emoji: '💎', title: 'Descoberta no subsolo', character: 'otto',
    trigger: (s, st) => st.population >= 60 && st.rawRate >= 8,
    desc: 'A extração revelou um veio rico. Otto quer estudar; Rui quer explorar já.',
    options: [
      { id: 'explorar', label: 'Explorar com cuidado', coins: 1200, satisfaction: -2, productivity: 0.05, durationMin: 1440, relation: { rui: 2, lia: -1 }, stockRaw: 150 },
      { id: 'preservar', label: 'Preservar e pesquisar', coins: -400, satisfaction: 5, productivity: 0.02, durationMin: 1440, relation: { otto: 2, lia: 1 } } ] },
  { id: 'crise_ambiental', emoji: '🌫️', title: 'Ar irrespirável', character: 'lia',
    trigger: (s, st) => st.population >= 60 && st.environmentQuality < 40,
    desc: 'A poluição passou do limite e Lia mobilizou os bairros por ar limpo.',
    options: [
      { id: 'mutirao', label: 'Mutirão verde e fiscalização', coins: -800, satisfaction: 7, productivity: 0.02, durationMin: 1440, relation: { lia: 2, rui: -1 } },
      { id: 'minimizar', label: 'Minimizar o problema', coins: 0, satisfaction: -9, productivity: -0.05, durationMin: 720, relation: { lia: -2 } } ] },
  { id: 'onda_turismo', emoji: '📸', title: 'Onda de turismo', character: 'valeria',
    trigger: (s, st) => st.population >= 120 && st.satisfaction >= 75
      && s.buildings.some((b) => ['hotel', 'estatua_cidade', 'arco_triunfo', 'estadio'].includes(b.type)),
    desc: 'A cidade virou destino: visitantes lotam hotéis e monumentos.',
    options: [
      { id: 'festival', label: 'Festival para os visitantes', coins: -600, satisfaction: 6, productivity: 0.06, durationMin: 720, relation: { valeria: 1, marta: 1 }, coinsBonus: 1800 },
      { id: 'rotina', label: 'Manter a rotina', coins: 700, satisfaction: 2, productivity: 0.02, durationMin: 360, relation: {} } ] },
  { id: 'pressao_demografica', emoji: '🏠', title: 'Fila por moradia', character: 'dona_cleusa',
    trigger: (s, st) => st.housing > 0 && st.population >= st.housing * 0.95 && st.vacancies > 15,
    desc: 'Casas cheias e empregos vagos: trabalhadores querem morar aqui e não acham teto.',
    options: [
      { id: 'mutirao_casas', label: 'Mutirão habitacional', coins: -1000, satisfaction: 6, productivity: 0.02, durationMin: 720, relation: { dona_cleusa: 2, sofia: 1 } },
      { id: 'mercado', label: 'Deixar o mercado resolver', coins: 0, satisfaction: -5, productivity: 0, durationMin: 360, relation: { dona_cleusa: -1 } } ] },
  { id: 'caixa_apertado', emoji: '🏦', title: 'Caixa apertado', character: 'marta',
    trigger: (s, st) => st.population >= 50 && st.finance.net < 0 && s.coins < 1200 && !(s.debt && s.debt.principal > 0),
    desc: 'Marta mostra o rombo: orçamento negativo e caixa baixo. Um empréstimo municipal limitado pode dar fôlego — com juros claros.',
    options: [
      { id: 'emprestimo', label: 'Empréstimo municipal de 🪙 3.000', coins: 0, loan: 3000, satisfaction: 1, productivity: 0, durationMin: 120, relation: { marta: 1 } },
      { id: 'aperto', label: 'Apertar o cinto sem dívida', coins: 0, satisfaction: -4, productivity: -0.03, durationMin: 720, relation: { marta: 1, sofia: 1 } } ] },
  { id: 'disputa_vizinha', emoji: '⚖️', title: 'Disputa com cidade vizinha', character: 'kenji',
    trigger: (s, st) => st.population >= 100 && (s.intel.competitors || []).some((c) => c.relation <= -2),
    desc: 'Uma cidade simulada reclama de concorrência desleal. Kenji pode mediar um acordo.',
    options: [
      { id: 'mediar', label: 'Mediar e compensar', coins: -700, satisfaction: 3, productivity: 0.02, durationMin: 720, relation: { kenji: 2 }, competitorRelation: 3 },
      { id: 'ignorar_disputa', label: 'Ignorar a reclamação', coins: 0, satisfaction: -3, productivity: -0.04, durationMin: 720, relation: { kenji: -1 }, competitorRelation: -1 } ] },
  { id: 'acordo_regional', emoji: '🤝', title: 'Proposta de acordo regional', character: 'kenji',
    trigger: (s, st) => st.population >= 100 && (s.intel.competitors || []).some((c) => c.relation >= 3 && !c.agreement),
    desc: 'A boa relação comercial virou proposta de acordo regional com uma cidade simulada.',
    options: [
      { id: 'assinar', label: 'Assinar o acordo', coins: -300, satisfaction: 3, productivity: 0.03, durationMin: 1440, relation: { kenji: 2 }, agreement: true },
      { id: 'adiar_acordo', label: 'Adiar a assinatura', coins: 0, satisfaction: 0, productivity: 0, durationMin: 120, relation: { kenji: -1 } } ] },
  { id: 'seca_energia', emoji: '🔌', title: 'Rede no limite', character: 'sofia',
    trigger: (s, st) => st.population >= 60 && st.energy > 0 && st.energyUse > st.energy * 0.92,
    desc: 'Sofia alerta: a rede elétrica está a poucos pontos do apagão.',
    options: [
      { id: 'eficiencia', label: 'Programa de eficiência', coins: -700, satisfaction: 4, productivity: 0.04, durationMin: 1440, relation: { sofia: 2, otto: 1 } },
      { id: 'arriscar', label: 'Arriscar sem investir', coins: 0, satisfaction: -6, productivity: -0.1, durationMin: 360, relation: { sofia: -2 } } ] },
];
export function maybeTriggerIntelEvent(state, stats, now) {
  ensureIntel(state, now);
  const ev = state.intel.events;
  if (ev.pending) {
    if (now > ev.pending.expiresAt) {
      ev.history.push({ id: ev.pending.id, optionId: 'expirou', at: now });
      ev.pending = null;
    } else return null;
  }
  if (state.crisis || (state.empire && state.empire.narrative && state.empire.narrative.pending)) return null;
  if (now - (ev.lastAt || 0) < 12 * 3600 * 1000) return null;
  const eligible = INTEL_EVENTS.filter((e) => now >= (ev.cooldowns[e.id] || 0) && e.trigger(state, stats));
  if (!eligible.length) return null;
  const event = eligible[0]; // determinístico: ordem do catálogo = prioridade
  ev.pending = { id: event.id, startedAt: now, expiresAt: now + 24 * 3600 * 1000 };
  ev.lastAt = now;
  ev.cooldowns[event.id] = now + 3 * 24 * 3600 * 1000;
  intelHistory(state, 'evento', `${event.emoji} ${event.title} (gatilho do estado da cidade)`, now, event.desc);
  return event;
}
export function resolveIntelEvent(state, optionId, now) {
  ensureIntel(state, now);
  const pending = state.intel.events.pending;
  if (!pending) return { ok: false, error: 'Nenhum evento aguardando decisão.' };
  const event = INTEL_EVENTS.find((e) => e.id === pending.id);
  const option = event && event.options.find((o) => o.id === optionId);
  if (!option) return { ok: false, error: 'Opção inválida.' };
  const cost = (option.coins || 0) < 0 ? -option.coins : 0;
  if (state.coins < cost) return { ok: false, error: 'Moedas insuficientes para esta decisão.' };
  state.coins += (option.coins || 0) + (option.coinsBonus || 0);
  if (option.stockRaw && state.stock) state.stock.raw += option.stockRaw;
  let loanResult = null;
  if (option.loan) {
    loanResult = takeLoan(state, option.loan, now);
    if (!loanResult.ok) return loanResult;
  }
  if (option.competitorRelation) {
    const worst = [...state.intel.competitors].sort((a, b) => a.relation - b.relation)[0];
    if (worst) worst.relation = clampI(worst.relation + option.competitorRelation, -10, 20);
  }
  if (option.agreement) {
    const target = state.intel.competitors.find((c) => c.relation >= 3 && !c.agreement);
    if (target) { target.agreement = true; target.relation = clampI(target.relation + 1, -10, 20); }
  }
  for (const [who, delta] of Object.entries(option.relation || {})) addRelation(state, who, delta);
  if (!Array.isArray(state.activeEffects)) state.activeEffects = [];
  state.activeEffects.push({ source: event.id, satisfaction: option.satisfaction || 0,
    productivity: option.productivity || 0, until: now + (option.durationMin || 60) * 60000 });
  state.intel.events.history.push({ id: event.id, optionId, at: now });
  state.intel.events.history = state.intel.events.history.slice(-30);
  state.intel.events.pending = null;
  addLedger(state, 'event', `${event.title} — ${option.label}`,
    (option.coins || 0) + (option.coinsBonus || 0), 0, now);
  intelHistory(state, 'evento', `${event.title}: ${option.label}`, now);
  syncActiveCity(state);
  return { ok: true, event, option, loanResult };
}

// ---------- Automação administrativa configurável ----------
export function setIntelProfile(state, profileId, now) {
  ensureIntel(state, now);
  if (!INTEL_PROFILES[profileId]) return { ok: false, error: 'Perfil desconhecido.' };
  state.intel.profile = profileId;
  intelHistory(state, 'perfil', `Perfil de prioridade: ${INTEL_PROFILES[profileId].name}`, now);
  return { ok: true, profile: INTEL_PROFILES[profileId] };
}
export function updateAutomation(state, patch, now) {
  ensureIntel(state, now);
  const auto = state.intel.automation;
  if (patch.enabled !== undefined) auto.enabled = !!patch.enabled;
  if (patch.reserve !== undefined) auto.reserve = clampI(Math.floor(Number(patch.reserve) || 0), 0, 1000000);
  if (patch.dailyCap !== undefined) auto.dailyCap = clampI(Math.floor(Number(patch.dailyCap) || 0), 0, 1000000);
  if (patch.collectThreshold !== undefined) auto.collectThreshold = clampI(Math.floor(Number(patch.collectThreshold) || 50), 1, 100000);
  if (patch.rules) {
    for (const [k, v] of Object.entries(patch.rules)) {
      if (AUTOMATION_RULES[k]) auto.rules[k] = !!v;
    }
  }
  intelHistory(state, 'automacao', `Automação ${auto.enabled ? 'ligada' : 'desligada'} (reserva 🪙 ${auto.reserve}, teto diário 🪙 ${auto.dailyCap})`, now);
  return { ok: true, automation: auto };
}
function automationBudget(state, now) {
  const auto = state.intel.automation;
  const day = dayKeyI(now);
  if (auto.window.day !== day) auto.window = { day, spent: 0 };
  return {
    canSpend(amount) {
      return amount <= auto.dailyCap - auto.window.spent
        && state.coins - amount >= auto.reserve;
    },
    spend(amount) { auto.window.spent += amount; },
    remaining: Math.max(0, auto.dailyCap - auto.window.spent),
  };
}
export function runAutomation(state, now, opts = {}) {
  ensureIntel(state, now);
  const auto = state.intel.automation;
  const actions = [];
  if (!auto.enabled && !opts.force) return { ok: true, actions, skipped: 'desligada' };
  const gemsBefore = state.gems;
  const stats = computeStats(state, now);
  const budget = automationBudget(state, now);
  const record = (rule, text, undo) => {
    actions.push({ rule, text });
    intelHistory(state, 'automacao', text, now, `Regra: ${AUTOMATION_RULES[rule].name}. Gemas não foram usadas.`);
    if (undo) {
      auto.undoStack.push({ rule, text, at: now, undo });
      auto.undoStack = auto.undoStack.slice(-10);
    }
  };
  // Coleta (grátis)
  if (auto.rules.coleta) {
    let total = 0; let count = 0;
    for (const b of state.buildings) {
      if (!isReady(b, now) || Math.floor(b.stored || 0) < auto.collectThreshold) continue;
      const amount = Math.floor(b.stored);
      b.stored -= amount; total += amount; count++;
    }
    if (total > 0) {
      state.coins += total;
      state.stats.collected = (state.stats.collected || 0) + total;
      addLedger(state, 'collect', `Coleta automática (${count} edifícios)`, total, 0, now);
      record('coleta', `Coleta automática: +🪙 ${total} de ${count} edifício(s).`);
    }
  }
  // Produção/gestores (grátis, desfazível)
  if (auto.rules.producao) {
    for (const m of state.managers || []) {
      if (m.assignedTo) continue;
      const target = m.skill.category
        ? { kind: 'category', value: m.skill.category }
        : { kind: 'function', value: m.skill.kind };
      assignManager(state, m.uid, target);
      record('producao', `Gestor ${m.name} atribuído automaticamente (${target.value}).`,
        { kind: 'unassign', uid: m.uid });
    }
    const profile = state.intel.profile;
    for (const b of state.buildings) {
      if (b.level < BALANCE.specializationLevel || b.specialization || !isReady(b, now)) continue;
      const options = SPECIALIZATION_OPTIONS[buildingDef(b.type).category] || [];
      const preferred = profile === 'fiscal' || profile === 'sustentabilidade'
        ? 'eficiencia' : profile === 'qualidade' ? 'qualidade'
        : profile === 'crescimento' && buildingDef(b.type).category === 'Residencial' ? 'capacidade'
        : 'produtividade';
      const spec = options.includes(preferred) ? preferred : options[0];
      if (spec && setSpecialization(state, b.id, spec).ok) {
        record('producao', `${buildingDef(b.type).name} especializado em ${spec} (perfil ${INTEL_PROFILES[profile].name}).`,
          { kind: 'unspec', buildingId: b.id });
      }
    }
  }
  // Estoque excedente: vende às cidades simuladas (receita, sem gasto)
  if (auto.rules.estoque && stats.storageCap > 0
      && stats.stock.goods > stats.storageCap * auto.sellSurplusPct / 100) {
    const excess = Math.floor(stats.stock.goods - stats.storageCap * 0.6);
    const buyer = [...state.intel.competitors].sort((a, b) => a.goods - b.goods)[0];
    if (excess >= 20 && buyer) {
      const qty = Math.min(excess, 200);
      const unit = TRADE_RESOURCES.goods.basePrice * (stats.economy.priceIndex / 100);
      const total = Math.round(qty * unit);
      state.stock.goods -= qty;
      state.coins += total;
      buyer.goods += qty; buyer.coins = Math.max(0, buyer.coins - total);
      buyer.relation = clampI(buyer.relation + 1, -10, 20);
      addLedger(state, 'trade', `Venda automática de excedente p/ ${buyer.name} (simulada)`, total, 0, now);
      record('estoque', `Excedente vendido: ${qty} produtos p/ ${buyer.name} (simulada), +🪙 ${total}.`);
    }
  }
  // Comércio interno: rota de equilíbrio (gasto limitado, desfazível)
  if (auto.rules.comercio) {
    const diag = diagnoseLogistics(state, stats, now);
    const regional = diag.bottlenecks.find((b) => b.kind === 'demanda-regional' && b.route);
    if (regional) {
      const exists = (state.empire.tradeRoutes || []).some((r) =>
        r.fromCityId === regional.route.fromCityId && r.toCityId === regional.route.toCityId
        && r.resource === regional.route.resource);
      const estDaily = Math.round(5 * 60 * 24 * (BALANCE.tradeLogisticsCostPerUnit + 0.25));
      if (!exists && budget.canSpend(Math.min(estDaily, 300))) {
        const r = createTradeRoute(state, { ...regional.route, perMin: 5 }, now);
        if (r.ok) {
          budget.spend(Math.min(estDaily, 300));
          record('comercio', `Rota automática de ${TRADE_RESOURCES[regional.route.resource].name} criada para equilibrar estoques.`,
            { kind: 'deleteRoute', routeId: r.route.id });
        }
      }
    }
  }
  // Serviços críticos: melhora o mais barato do tipo crítico (gasto limitado)
  if (auto.rules.servicos && stats.population >= 40) {
    const critical = Object.entries(stats.serviceCoverage || {})
      .filter(([, pct]) => pct < 50).sort((a, b) => a[1] - b[1])[0];
    if (critical) {
      const candidates = state.buildings
        .filter((b) => buildingDef(b.type).serviceType === critical[0]
          && isReady(b, now) && b.level < BALANCE.maxLevel)
        .sort((a, b) => upgradeCost(a) - upgradeCost(b));
      const target = candidates[0];
      if (target) {
        const cost = Math.round(upgradeCost(target));
        if (budget.canSpend(cost)) {
          const r = upgradeBuilding(state, target.id, now);
          if (r.ok) {
            budget.spend(cost);
            record('servicos', `${buildingDef(target.type).name} melhorado automaticamente (cobertura de ${critical[0]} em ${critical[1]}%, 🪙 ${cost}). Sem desfazer: obra em andamento.`);
          }
        }
      }
    }
  }
  // Políticas de proteção (só extremos, desfazível)
  if (auto.rules.politicas) {
    if (state.policies.taxRate === 'alta' && stats.satisfaction < 35) {
      intelPolicyBefore(state, now);
      setPolicy(state, 'taxRate', 'normal');
      record('politicas', 'Imposto alto reduzido para normal (satisfação abaixo de 35%).',
        { kind: 'policy', policyKind: 'taxRate', value: 'alta' });
    } else if (state.intel.profile === 'sustentabilidade'
        && stats.environmentQuality < 35 && state.policies.incentive !== 'verde') {
      const before = state.policies.incentive;
      intelPolicyBefore(state, now);
      setPolicy(state, 'incentive', 'verde');
      record('politicas', 'Investimento verde ativado (qualidade ambiental abaixo de 35%).',
        { kind: 'policy', policyKind: 'incentive', value: before });
    }
  }
  auto.lastRunAt = now;
  state.intel.lastAutoAt = now;
  if (state.gems !== gemsBefore) state.gems = gemsBefore; // trava dura: automação nunca gasta gemas
  if (actions.length) syncActiveCity(state);
  return { ok: true, actions };
}
export function undoAutomation(state, now) {
  ensureIntel(state, now);
  const auto = state.intel.automation;
  const last = auto.undoStack.pop();
  if (!last) return { ok: false, error: 'Nada desfazível no histórico de automação.' };
  const undo = last.undo || {};
  if (undo.kind === 'unassign') assignManager(state, undo.uid, null);
  else if (undo.kind === 'unspec') { const b = getBuilding(state, undo.buildingId); if (b) b.specialization = null; }
  else if (undo.kind === 'deleteRoute') deleteTradeRoute(state, undo.routeId);
  else if (undo.kind === 'policy') { intelPolicyBefore(state, now); setPolicy(state, undo.policyKind, undo.value); }
  intelHistory(state, 'automacao', `Desfeito: ${last.text}`, now);
  syncActiveCity(state);
  return { ok: true, undone: last.text };
}

// ---------- Assistente do prefeito ----------
const NEED_BUILDING = {
  alimentacao: 'mercado', saude: 'posto', educacao: 'escola', seguranca: 'delegacia',
  lazer: 'parque', transporte: 'terminal_onibus', comercio: 'mercado',
  meioAmbiente: 'parque', moradia: 'residencia', emprego: 'mercado',
};
export function dismissRecommendation(state, recId, now, hours = 24) {
  ensureIntel(state, now);
  state.intel.dismissed[recId] = now + hours * 3600 * 1000;
  intelHistory(state, 'recomendacao-dispensada', `Recomendação dispensada por ${hours}h: ${recId}`, now);
  return { ok: true, until: state.intel.dismissed[recId] };
}
export function acceptRecommendation(state, recId, now) {
  ensureIntel(state, now);
  intelHistory(state, 'recomendacao-aceita', `Recomendação aceita pelo prefeito: ${recId}`, now);
  return { ok: true };
}
export function analyzeCity(state, now) {
  ensureIntel(state, now);
  const stats = computeStats(state, now);
  const eco = stats.economy || intelEconomyFactors(state, stats);
  const profile = INTEL_PROFILES[state.intel.profile];
  const recs = [];
  const rec = (id, category, priority, title, reason, consequence, cost, action) => {
    const weight = profile.weights[category] || 1;
    recs.push({ id, category, priority, title, reason, consequence,
      costEstimate: cost || 0, action: action || null,
      score: Math.round(priority * 20 * weight) });
  };
  const buildRec = (id, category, priority, type, reason, consequence) => {
    const def = buildingDef(type);
    if (!def || !isUnlocked(state, type, now)) return;
    rec(id, category, priority, `Construir ${def.emoji} ${def.name}`, reason, consequence,
      placementCost(state, type), { kind: 'build', type });
  };
  // Infraestrutura
  if (stats.energyDeficit) {
    buildRec('energia-deficit', 'infra', 5, 'usina',
      `Consumo ${Math.floor(stats.energyUse)} > geração ${Math.floor(stats.energy)}: produção a 60% e satisfação −15.`,
      'Nova usina restaura a produtividade cheia.');
  } else if (stats.energy > 0 && stats.energyUse > stats.energy * 0.85 && stats.population >= 40) {
    buildRec('energia-saturando', 'infra', 3, stats.cityLevel >= 4 ? 'usina_solar' : 'usina',
      `Energia em ${Math.round(stats.energyUse / stats.energy * 100)}% da capacidade: o próximo bairro apaga a cidade.`,
      'Antecipar a usina evita apagão e queda de produção.');
  }
  if (stats.waterDeficit) {
    buildRec('agua-deficit', 'infra', 5, 'torre_agua',
      `Água ${Math.floor(stats.waterUse)}/${Math.floor(stats.water)}: déficit derruba satisfação e produção.`,
      'Torre de água normaliza o abastecimento.');
  }
  // Moradia × emprego
  if (stats.housing > 0 && stats.population >= stats.housing * 0.92 && stats.vacancies > 10) {
    buildRec('moradia-cheia', 'moradia', 4, stats.cityLevel >= 3 ? 'predio_residencial' : 'residencia',
      `Moradia ${stats.population}/${stats.housing} e ${stats.vacancies} vagas de emprego abertas: falta teto para trabalhador.`,
      'Mais moradia vira população, imposto e consumo.');
  }
  if (stats.population >= 30 && stats.unemploymentRate > 0.22) {
    buildRec('desemprego', 'emprego', 4, stats.cityLevel >= 2 ? 'loja_roupas' : 'mercado',
      `Desemprego em ${Math.round(stats.unemploymentRate * 100)}% derruba o consumo para ${Math.round(eco.consumption * 100)}% e a arrecadação junto.`,
      'Empregos novos reativam consumo → impostos → caixa.');
  }
  // Necessidades/serviços
  const worstNeeds = Object.entries(stats.needs)
    .filter(([k]) => !['moradia', 'emprego'].includes(k))
    .sort((a, b) => a[1] - b[1]);
  for (const [need, value] of worstNeeds.slice(0, 2)) {
    if (value < 55 && stats.population >= 25) {
      buildRec(`necessidade-${need}`, need === 'meioAmbiente' ? 'ambiente' : 'servicos',
        value < 35 ? 4 : 3, NEED_BUILDING[need],
        `Necessidade ${need} em ${value}%: puxa a satisfação (${stats.satisfaction}%) e a migração para baixo.`,
        'Cobertura maior sobe satisfação, produtividade e atratividade.');
    }
  }
  if (stats.environmentQuality < 45 && stats.population >= 40) {
    buildRec('poluicao', 'ambiente', 4, stats.cityLevel >= 3 ? 'reciclagem' : 'parque',
      `Qualidade ambiental ${stats.environmentQuality}% (poluição ${Math.floor(stats.pollution)} × verde ${Math.floor(stats.green)}).`,
      'Verde/reciclagem recupera satisfação e atrai moradores.');
  }
  // Finanças
  const collectableRate = stats.totalRate * stats.productivity * stats.commerceStockFactor;
  const cashFlow = stats.finance.net + collectableRate;
  if (stats.finance.net < 0 && cashFlow < 0) {
    rec('caixa-negativo', 'financas', 5, 'Estancar o caixa negativo',
      `Orçamento 🪙 ${stats.finance.net.toFixed(1)}/min e fluxo total 🪙 ${cashFlow.toFixed(1)}/min: no ritmo atual o tesouro zera.`,
      'Simule políticas no painel Governo, corte desperdício ou avalie empréstimo limitado.',
      0, { kind: 'panel', tab: 'governo' });
  } else if (stats.finance.net < 0) {
    rec('orcamento-negativo', 'financas', 3, 'Orçamento no vermelho (produção cobre)',
      `Impostos não pagam salários+manutenção (🪙 ${stats.finance.net.toFixed(1)}/min), mas a produção coletável cobre.`,
      'Crescer população/comércio ou ajustar imposto equilibra sem travar a cidade.',
      0, { kind: 'panel', tab: 'governo' });
  }
  const loan = loanInfo(state, stats);
  if (loan.principal > 0 && state.coins > loan.principal * 0.5 && loan.principal > 500) {
    rec('amortizar-divida', 'divida', 3, 'Amortizar a dívida municipal',
      `Dívida de 🪙 ${loan.principal} a ${loan.currentRatePerDay}%/dia (🪙 ${loan.interestPerDay}/dia de juro) e caixa de 🪙 ${Math.floor(state.coins)}.`,
      'Amortizar agora economiza o juro futuro.', Math.min(loan.principal, Math.floor(state.coins * 0.5)),
      { kind: 'repay' });
  }
  if (loan.principal > loan.limit * 0.75) {
    rec('divida-alta', 'divida', 4, 'Dívida perto do limite',
      `Dívida 🪙 ${loan.principal} de limite 🪙 ${loan.limit}; nota de crédito ${loan.creditScore}/100.`,
      'Evite novo empréstimo até amortizar; juro capitaliza com teto, mas pesa.',
      0, { kind: 'panel', tab: 'economia' });
  }
  // Logística/estoque
  const diag = diagnoseLogistics(state, stats, now);
  for (const b of diag.bottlenecks.slice(0, 2)) {
    if (b.building) buildRec(`logistica-${b.kind}`, 'logistica', b.severity, b.building, b.text, b.suggestion);
    else if (b.route) rec(`logistica-${b.kind}`, 'logistica', b.severity, 'Equilibrar estoques entre suas cidades',
      b.text, b.suggestion, 0, { kind: 'panel', tab: 'logistica' });
  }
  // Oportunidades comerciais
  const offer = state.intel.competitors.find((c) => c.offer);
  if (offer) {
    rec('oferta-comercial', 'comercio', 3, `Oferta de ${offer.name} (simulada)`,
      offer.offer.kind === 'buy'
        ? `Quer comprar ${offer.offer.qty} produtos por 🪙 ${offer.offer.total} (preço do índice ${eco.priceIndex}).`
        : `Oferece ${offer.offer.qty} produtos por 🪙 ${offer.offer.total}.`,
      'Aceitar melhora caixa/estoque e a relação diplomática.', 0, { kind: 'panel', tab: 'mundo' });
  }
  if (eco.priceIndex > 118 && stats.stock.goods > Math.max(100, stats.storageCap * 0.7)) {
    rec('vender-excedente', 'comercio', 3, 'Vender excedente no preço alto',
      `Índice de preços ${eco.priceIndex} e ${Math.floor(stats.stock.goods)} produtos em estoque: margem rara.`,
      'Venda às cidades simuladas ou ligue a regra de estoque da automação.', 0,
      { kind: 'panel', tab: 'automacao' });
  }
  if (state.intel.world.demandIndex > 1.08 && stats.needs.comercio >= 60) {
    buildRec('demanda-externa', 'comercio', 2, stats.cityLevel >= 5 ? 'hotel' : 'restaurante',
      `Demanda externa em ${Math.round(state.intel.world.demandIndex * 100)}%: visitante e cliente de fora querendo gastar.`,
      'Comércio/turismo captura a demanda enquanto ela dura.');
  }
  // Expansão/regiões
  const coverage = coverageAnalysis(state, stats, now);
  if (coverage.occupancy >= 65) {
    rec('expandir', 'expansao', 3, 'Expandir o território', coverage.expansionSuggestion,
      'Terreno novo libera região com afinidade e os melhores lotes.', 0,
      { kind: 'panel', tab: 'planejamento' });
  }
  const lockedRegion = REGIONS.find((r) => !isRegionUnlocked(state, r.id)
    && state.territory >= r.unlock.territory && stats.cityLevel >= r.unlock.cityLevel);
  if (lockedRegion && state.coins >= lockedRegion.unlock.cost) {
    rec('desbloquear-regiao', 'expansao', 2, `Desbloquear ${lockedRegion.emoji} ${lockedRegion.name}`,
      `${lockedRegion.desc} Custo 🪙 ${lockedRegion.unlock.cost}, requisitos já cumpridos.`,
      'Edifícios da categoria certa rendem +25% lá.', lockedRegion.unlock.cost,
      { kind: 'panel', tab: 'planejamento' });
  }
  // Gestores/coletas/inovação
  const idleManagers = (state.managers || []).filter((m) => !m.assignedTo).length;
  if (idleManagers > 0) {
    rec('gestor-ocioso', 'governanca', 2, `${idleManagers} gestor(es) sem atribuição`,
      'Gestor sem atribuição rende quase nada; atribuído, o bônus é mensurável.',
      'Atribua na tela de gestores ou ligue a regra de produção da automação.', 0,
      { kind: 'panel', tab: 'automacao' });
  }
  const storedReady = state.buildings.filter((b) => isReady(b, now))
    .reduce((a, b) => a + Math.floor(b.stored || 0), 0);
  if (storedReady >= 500) {
    rec('coletar', 'financas', 2, `Coletar 🪙 ${storedReady} parados`,
      'Moedas acumuladas nos edifícios não rendem no cofre deles.',
      'Colete tocando nos balões ou ligue a coleta automática.', 0,
      { kind: 'panel', tab: 'automacao' });
  }
  if (stats.cityLevel >= 7 && !state.buildings.some((b) => b.type === 'centro_ia')) {
    buildRec('centro-ia', 'inovacao', 3, 'centro_ia',
      'Nível 7 alcançado: o Centro de IA sobe a produtividade de toda a cidade.',
      'Produtividade maior em produção, cadeia e arrecadação.');
  }
  if (stats.satisfaction < 40 && stats.population >= 40) {
    rec('satisfacao-baixa', 'satisfacao', 4, 'Satisfação em alerta',
      `Satisfação ${stats.satisfaction}%: migração desacelera e a produtividade cai junto.`,
      'Veja os grupos populacionais e a maior necessidade no painel População.', 0,
      { kind: 'panel', tab: 'populacao' });
  }
  const visible = recs
    .filter((r) => !(state.intel.dismissed[r.id] > now))
    .sort((a, b) => b.score - a.score);
  // Previsões simples e honestas (ritmo atual, sem prometer o futuro)
  const cashIn = (hours) => Math.round(state.coins + cashFlow * 60 * hours);
  const popGrowthPerHour = stats.population < stats.populationTarget
    ? BALANCE.populationArrivalPerMin * 60 : 0;
  const housingEtaHours = popGrowthPerHour > 0 && stats.housing > stats.population
    ? round2((stats.housing - stats.population) / popGrowthPerHour) : null;
  const forecasts = {
    cashFlowPerMin: round2(cashFlow), budgetNetPerMin: round2(stats.finance.net),
    collectablePerMin: round2(collectableRate),
    cash1h: cashIn(1), cash6h: cashIn(6), cash24h: cashIn(24),
    cashZeroInHours: cashFlow < 0 && state.coins > 0 ? round2(state.coins / (-cashFlow * 60)) : null,
    energyUsePct: stats.energy ? Math.round(stats.energyUse / stats.energy * 100) : 0,
    housingEtaHours,
    populationTarget: stats.populationTarget,
    satisfactionTrend: satisfactionTrend(state),
  };
  return {
    stats, economy: eco, profile, recommendations: visible,
    dismissedCount: recs.length - visible.length, forecasts,
    causes: intelCauseChains(state, stats), logistics: diag,
    waste: wasteDetector(state, stats, now), coverage,
    groups: populationGroups(state, stats), loan,
    characters: characterPanel(state, stats, now),
  };
}
function satisfactionTrend(state) {
  const snaps = state.intel.gov.snapshots;
  if (snaps.length < 2) return null;
  return snaps[snaps.length - 1].satisfaction - snaps[0].satisfaction;
}
export function intelTransparency(state, now) {
  ensureIntel(state, now);
  return {
    profile: INTEL_PROFILES[state.intel.profile],
    automation: state.intel.automation,
    history: [...state.intel.history].reverse().slice(0, 40),
    policyLog: [...state.intel.gov.policyLog].reverse(),
    snapshots: state.intel.gov.snapshots,
    eventsHistory: [...state.intel.events.history].reverse(),
    permissions: [
      'Assistente: só recomenda; construir/política/empréstimo exige seu toque.',
      `Automação: ${state.intel.automation.enabled ? 'LIGADA' : 'desligada'} por você; teto diário 🪙 ${state.intel.automation.dailyCap}, reserva 🪙 ${state.intel.automation.reserve}.`,
      'Automação e assistente nunca gastam gemas nem fazem transação real.',
      'Cidades concorrentes são simuladas offline (não são jogadores reais).',
      'Nenhum dado sai do aparelho por causa da Fase 8; tudo roda local.',
    ],
  };
}

// ---------- Ganchos de tick (estrangulados, reaproveitam stats) ----------
// Por cidade (inclusive inativas): preço suavizado, juro da dívida com teto,
// grupos populacionais suavizados. O(1) além das stats já calculadas.
export function intelCityTick(state, stats, dtMin, now) {
  if (dtMin <= 0) return;
  intelNormalizeCityFields(state);
  const derived = intelPriceIndexDerived(state, {
    stockGoods: stats.stock.goods, processRate: stats.processRate,
    goodsDemand: stats.goodsDemand, population: stats.population,
  });
  const alpha = clampI(dtMin / 180, 0.002, 0.35);
  state.intelCity.priceIndex = clampI(
    state.intelCity.priceIndex + (derived - state.intelCity.priceIndex) * alpha, 60, 180);
  if (state.debt.principal > 0 && state.debt.ratePerDay > 0) {
    const interest = state.debt.principal * (state.debt.ratePerDay / 100) * (dtMin / 1440);
    const cap = state.debt.cap || state.debt.principal * 1.5;
    const applied = Math.max(0, Math.min(interest, cap - state.debt.principal));
    state.debt.principal += applied;
    state.debt.totalInterest = (state.debt.totalInterest || 0) + applied;
  }
  const target = groupSharesTarget(state, stats);
  const saved = state.popGroups.shares;
  if (!saved) state.popGroups.shares = target;
  else {
    for (const k of Object.keys(target)) {
      saved[k] = (saved[k] || 0) + (target[k] - (saved[k] || 0)) * alpha;
    }
  }
  state.popGroups.updatedAt = now;
}
// Império (cidade ativa): automação ≥5min, reações/eventos ≥30min,
// concorrentes/migração/demanda ≥60min simulados. Nada por quadro.
export function intelEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return;
  ensureIntel(state, now);
  const it = state.intel;
  if (it._ticking) return;
  const autoDue = it.automation.enabled && now - (it.lastAutoAt || 0) >= 5 * 60000;
  const reactionDue = now - (it.lastReactionAt || 0) >= 30 * 60000;
  const hourlyDue = now - (it.lastHourlyAt || 0) >= 60 * 60000;
  if (!autoDue && !reactionDue && !hourlyDue) return;
  it._ticking = true;
  try {
    const stats = computeStats(state, now);
    if (autoDue) runAutomation(state, now);
    if (reactionDue) {
      it.lastReactionAt = now;
      recordCharacterReactions(state, stats, now);
      maybeTriggerIntelEvent(state, stats, now);
    }
    if (hourlyDue) {
      const minutes = Math.min(24 * 60, (now - (it.lastHourlyAt || now - 3600000)) / 60000);
      it.lastHourlyAt = now;
      evolveCompetitors(state, minutes, now);
      evolveWorldDemand(state, stats, minutes);
      maybeCompetitorOffer(state, stats, now);
      intelMigrationStep(state, now);
      govSnapshot(state, stats, now);
    }
  } finally {
    it._ticking = false;
  }
}
