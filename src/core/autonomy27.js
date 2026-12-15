// City Empire — Fase 27: inteligência artificial e autonomia total do
// universo (cliente offline determinístico). CAMADA DE AUTONOMIA sobre o
// que já existe — não duplica civilizações/personalidades (F15), IA
// civilizacional (F21), assistente/automação (F8/F18), ecossistemas
// (F16), emergentes (F19), tempo universal (F26) nem diplomacia
// (F11/F12/F24): acrescenta agentes civilizacionais com objetivos,
// prioridades, preferências políticas, memória resumida e decisões por
// utilidade explicável; personalidades que mudam com causa registrada;
// economia/diplomacia autônomas dentro das regras reais (tesouro e
// estoques existentes, transferências conservadas, sem recurso criado);
// ambiente reagindo à atividade de cada civilização; eventos emergentes
// com causa identificável; assistente estratégico que explica motivos e
// nunca decide pelo jogador; transparência total e controle de
// autonomia por domínio. IA 100% por regras/estatística interna, sem
// API externa paga e sem conexão obrigatória. Decisões por eventos,
// prioridades e intervalos (semanal/mensal/trimestral agregados, tetos
// rígidos) — nunca milhares de agentes contínuos. Offline no teto de
// 8h; migração apenas aditiva (state.autonomy27, _v27). Civilizações
// simuladas rotuladas; ~zero jogadores reais declarado.
import { NPC_CIVILIZATIONS } from './world.js';
import { ensureCivilizations, CIV15_PERSONALITIES } from './civilizations.js';
import { ensureEcosystems, ECO_REGIONS, ecoGlobalIndices } from './ecosystems.js';
import { analyzeCity } from './intel.js';

const clamp27 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num27 = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round27 = (v) => Math.round(v * 100) / 100;
function hash27(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export const AUTO27_LIMITS = { civs: 6, decisionsPerCiv: 40,
  memoryPerCiv: 24, history: 240, emergent: 120, series: 72,
  maxDaysPerCall: 3650, prestigeCap: 1e9 };
export const AUTO27_LEVELS = {
  desligado: { name: '⏸️ Desligado', rate: 0,
    desc: 'Nenhuma decisão autônoma neste domínio.' },
  baixa: { name: '🐢 Baixa', rate: 0.5,
    desc: 'Decisões raras e conservadoras.' },
  media: { name: '⚖️ Média', rate: 1,
    desc: 'Ritmo padrão de adaptação.' },
  alta: { name: '🚀 Alta', rate: 1.6,
    desc: 'Adaptação rápida (sempre dentro das regras e tetos).' },
};
export const AUTO27_DOMAINS = {
  economia: '💰 Economia autônoma',
  diplomacia: '🤝 Diplomacia autônoma',
  ambiente: '🌿 Inteligência ambiental',
  eventos: '✨ Eventos emergentes',
  assistente: '🧭 Assistente estratégico',
};
// 9 perfis comportamentais da Fase 27. `civ15` é a personalidade
// equivalente já existente na Fase 15 (reutilizada, não duplicada).
export const AUTO27_PERSONALITIES = {
  expansionista: { name: '🧭 Expansionista', civ15: 'expansionista',
    weights: { expansion: 1.9, industry: 1.1, trade: 1, science: 0.9,
      diplomacy: 0.7, environment: 0.6, defense: 0.8, innovation: 1,
      prudence: 0.5 },
    politics: 'centralizadora', expansionStrategy: 'fronteiras e colônias',
    diplomaticProfile: 'assertivo' },
  comercial: { name: '⚓ Comercial', civ15: 'comercial',
    weights: { expansion: 0.9, industry: 0.9, trade: 1.9, science: 0.8,
      diplomacy: 1.3, environment: 0.8, defense: 0.6, innovation: 0.9,
      prudence: 0.9 },
    politics: 'liberal', expansionStrategy: 'rotas e mercados',
    diplomaticProfile: 'negociador' },
  cientifico: { name: '🔬 Científico', civ15: 'cientifica',
    weights: { expansion: 0.8, industry: 0.8, trade: 0.9, science: 1.9,
      diplomacy: 1.1, environment: 1, defense: 0.6, innovation: 1.4,
      prudence: 0.9 },
    politics: 'tecnocrata', expansionStrategy: 'observatórios e pesquisa',
    diplomaticProfile: 'cooperativo' },
  diplomatico: { name: '🕊️ Diplomático', civ15: 'diplomatica',
    weights: { expansion: 0.6, industry: 0.8, trade: 1.2, science: 1,
      diplomacy: 1.9, environment: 1, defense: 0.7, innovation: 0.9,
      prudence: 1 },
    politics: 'federativa', expansionStrategy: 'alianças e organizações',
    diplomaticProfile: 'mediador' },
  conservador: { name: '🏛️ Conservador', civ15: 'equilibrada',
    weights: { expansion: 0.5, industry: 0.9, trade: 0.8, science: 0.8,
      diplomacy: 0.9, environment: 0.9, defense: 1.2, innovation: 0.5,
      prudence: 1.9 },
    politics: 'tradicionalista', expansionStrategy: 'consolidar o existente',
    diplomaticProfile: 'cauteloso' },
  industrial: { name: '🏭 Industrial', civ15: 'industrial',
    weights: { expansion: 1, industry: 1.9, trade: 1, science: 0.9,
      diplomacy: 0.8, environment: 0.5, defense: 0.9, innovation: 1,
      prudence: 0.7 },
    politics: 'desenvolvimentista', expansionStrategy: 'complexos produtivos',
    diplomaticProfile: 'pragmático' },
  ambientalista: { name: '🌿 Ambientalista', civ15: 'ambientalista',
    weights: { expansion: 0.5, industry: 0.6, trade: 0.8, science: 1.1,
      diplomacy: 1.2, environment: 1.9, defense: 0.7, innovation: 1,
      prudence: 1.1 },
    politics: 'ecológica', expansionStrategy: 'corredores e reservas',
    diplomaticProfile: 'cooperativo' },
  defensivo: { name: '🛡️ Defensivo', civ15: 'isolacionista',
    weights: { expansion: 0.6, industry: 1, trade: 0.6, science: 0.9,
      diplomacy: 0.5, environment: 1, defense: 1.9, innovation: 0.8,
      prudence: 1.4 },
    politics: 'protecionista', expansionStrategy: 'estoques e resiliência',
    diplomaticProfile: 'reservado' },
  inovador: { name: '🤖 Inovador tecnológico', civ15: 'tecnologica',
    weights: { expansion: 1.1, industry: 1.2, trade: 1.1, science: 1.4,
      diplomacy: 0.8, environment: 0.9, defense: 0.8, innovation: 1.9,
      prudence: 0.6 },
    politics: 'inovadora', expansionStrategy: 'automação e novas fronteiras',
    diplomaticProfile: 'pragmático' },
};
const CIV15_TO_AUTO27 = { comercial: 'comercial', industrial: 'industrial',
  cientifica: 'cientifico', expansionista: 'expansionista',
  diplomatica: 'diplomatico', ambientalista: 'ambientalista',
  tecnologica: 'inovador', isolacionista: 'defensivo',
  equilibrada: 'conservador' };
export const AUTO27_HONESTY = 'A Fase 27 é a camada de autonomia sobre '
  + 'as civilizações, ecossistemas, eventos e assistente existentes — '
  + 'não cria um segundo jogo. A IA é 100% por regras, utilidade '
  + 'explicável e estatística interna: nenhuma API externa paga, '
  + 'nenhuma conexão obrigatória e nenhum dado sai do aparelho por '
  + 'causa dela. Civilizações simuladas decidem dentro das regras '
  + 'reais (tesouro e estoques existentes, transferências conservadas, '
  + 'sem recurso criado do nada e sem vantagem injusta); conflitos são '
  + 'estratégicos e abstratos, sem destruição nem roubo de progresso. '
  + 'O assistente recomenda explicando motivos e nunca executa decisão '
  + 'importante sem a sua autorização, nunca gasta gemas e nunca '
  + 'decide estratégia sozinho. Você pode limitar ou desligar a '
  + 'autonomia por domínio. Hoje há ~zero jogadores reais; as outras '
  + 'civilizações são simuladas e rotuladas.';
export const AUTO27_EXTERNAL_AI_NOTE = 'Serviço externo de IA avaliado e '
  + 'NÃO integrado: finalidade seria gerar texto/decisões, mas custo '
  + 'recorrente, dependência de rede, risco de privacidade e '
  + 'indisponibilidade não se justificam — a alternativa local por '
  + 'regras é determinística, gratuita, auditável e funciona offline.';

const COMMODITIES27 = ['alimentos', 'energia', 'materias_primas',
  'industriais', 'tecnologicos', 'estrategicos'];
const PRICE27 = { alimentos: 4, energia: 6, materias_primas: 5,
  industriais: 9, tecnologicos: 16, estrategicos: 24 };

function defaultAuto27(now) {
  return { v: 1, day: 0, hourCarry: 0, prestige: 0,
    controls: { economia: 'media', diplomacia: 'media',
      ambiente: 'media', eventos: 'media', assistente: 'media' },
    agents: {}, history: [], emergent: [], series: [],
    counters: { decisions: 0, economic: 0, diplomatic: 0,
      environmental: 0, emergent: 0, personalityChanges: 0,
      treaties: 0, brokenTreaties: 0, trades: 0, aid: 0,
      coinsTransferred: 0, coinsSpent: 0, assistantReports: 0 },
    lastAt: now || 0 };
}
function regionOf27(civId) {
  const def = ECO_REGIONS.find((r) => r.owner === civId);
  return def ? def.id : null;
}
function agentDefaults27(civ) {
  const personality = CIV15_TO_AUTO27[civ.personality] || 'conservador';
  return { civId: civ.id, personality,
    personalitySinceDay: 0, personalityChanges: [],
    objectives: [], priorities: {}, politicalPreference:
      AUTO27_PERSONALITIES[personality].politics,
    expansionStrategy: AUTO27_PERSONALITIES[personality].expansionStrategy,
    diplomaticProfile: AUTO27_PERSONALITIES[personality].diplomaticProfile,
    techFocus: 'geral', resourceStrategy: 'equilibrada',
    adaptation: 50, trust: {}, memory: [], decisions: [],
    lastDecisionDay: -10000, lastDiplomacyDay: -10000,
    lastPersonalityCheckDay: -10000, fingerprint: '' };
}

export function ensureAutonomy27(state, now) {
  if (state.autonomy27 && state.autonomy27._v27 === 1
      && state.autonomy27.agents) return state.autonomy27;
  const c15 = ensureCivilizations(state, now);
  ensureEcosystems(state, now);
  const raw = state.autonomy27 && typeof state.autonomy27 === 'object'
    ? state.autonomy27 : {};
  const au = { ...defaultAuto27(now), ...raw };
  au.day = Math.max(0, Math.floor(num27(raw.day)));
  au.hourCarry = clamp27(num27(raw.hourCarry), 0, 23.99);
  au.prestige = clamp27(Math.floor(num27(raw.prestige)), 0,
    AUTO27_LIMITS.prestigeCap);
  au.controls = { ...defaultAuto27(now).controls };
  for (const domain of Object.keys(AUTO27_DOMAINS)) {
    const v = raw.controls && raw.controls[domain];
    if (AUTO27_LEVELS[v]) au.controls[domain] = v;
  }
  au.agents = {};
  for (const base of NPC_CIVILIZATIONS) {
    const civ = c15.civs[base.id];
    const saved = raw.agents && raw.agents[base.id]
      && typeof raw.agents[base.id] === 'object' ? raw.agents[base.id] : {};
    const agent = { ...agentDefaults27(civ), ...saved, civId: base.id };
    if (!AUTO27_PERSONALITIES[agent.personality]) {
      agent.personality = CIV15_TO_AUTO27[civ.personality] || 'conservador';
    }
    agent.personalitySinceDay = Math.max(0,
      Math.floor(num27(agent.personalitySinceDay)));
    agent.personalityChanges = (Array.isArray(agent.personalityChanges)
      ? agent.personalityChanges : []).slice(-12);
    agent.objectives = (Array.isArray(agent.objectives)
      ? agent.objectives : []).slice(0, 4);
    agent.priorities = agent.priorities
      && typeof agent.priorities === 'object' ? agent.priorities : {};
    agent.adaptation = clamp27(num27(agent.adaptation, 50), 0, 100);
    agent.trust = agent.trust && typeof agent.trust === 'object'
      ? agent.trust : {};
    for (const other of NPC_CIVILIZATIONS) {
      if (other.id === base.id) continue;
      const rel = civ.relations[other.id] || {};
      agent.trust[other.id] = clamp27(num27(agent.trust[other.id],
        50 + num27(rel.score) / 2), 0, 100);
    }
    agent.memory = (Array.isArray(agent.memory) ? agent.memory : [])
      .filter((m) => m && typeof m.text === 'string')
      .slice(-AUTO27_LIMITS.memoryPerCiv);
    agent.decisions = (Array.isArray(agent.decisions)
      ? agent.decisions : []).filter((d) => d && typeof d.title === 'string')
      .slice(-AUTO27_LIMITS.decisionsPerCiv);
    agent.lastDecisionDay = Math.floor(num27(agent.lastDecisionDay, -10000));
    agent.lastDiplomacyDay = Math.floor(num27(agent.lastDiplomacyDay, -10000));
    agent.lastPersonalityCheckDay = Math.floor(
      num27(agent.lastPersonalityCheckDay, -10000));
    au.agents[base.id] = agent;
    refreshAgentDerived27(state, au, civ, agent);
  }
  au.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-AUTO27_LIMITS.history);
  au.emergent = (Array.isArray(raw.emergent) ? raw.emergent : [])
    .filter((e) => e && typeof e.title === 'string')
    .slice(-AUTO27_LIMITS.emergent);
  au.series = (Array.isArray(raw.series) ? raw.series : [])
    .slice(-AUTO27_LIMITS.series);
  au.counters = { ...defaultAuto27(now).counters,
    ...(raw.counters && typeof raw.counters === 'object' ? raw.counters : {}) };
  for (const k of Object.keys(au.counters)) {
    au.counters[k] = clamp27(Math.floor(num27(au.counters[k])), 0, 1e12);
  }
  au.lastAt = num27(raw.lastAt, now || state.lastTick || 0);
  au._v27 = 1;
  state.autonomy27 = au;
  return au;
}

function weights27(agent) {
  return AUTO27_PERSONALITIES[agent.personality].weights;
}
function refreshAgentDerived27(state, au, civ, agent) {
  const w = weights27(agent);
  const eco = state.ecosystems;
  const region = eco && eco.regions[regionOf27(civ.id)];
  const envScore = region ? (region.biodiversity + region.water
    + region.soil + (100 - region.pollution)) / 4 : 55;
  agent.priorities = {
    economia: round27(clamp27((100 - civ.economy) * 0.6
      + w.industry * 18 + (civ.debt > 0 ? 12 : 0), 0, 100)),
    comercio: round27(clamp27((100 - civ.trade) * 0.6 + w.trade * 18, 0, 100)),
    ciencia: round27(clamp27((100 - civ.technology) * 0.55
      + w.science * 18, 0, 100)),
    expansao: round27(clamp27(w.expansion * 30
      + civ.colonies.length * 6 + civ.cities.length * 3, 0, 100)),
    diplomacia: round27(clamp27(w.diplomacy * 32
      + (100 - civ.reputation) * 0.25, 0, 100)),
    ambiente: round27(clamp27((100 - envScore) * 0.65
      + w.environment * 16, 0, 100)),
    defesa: round27(clamp27(w.defense * 30
      + (civ.crisis ? 22 : 0) + (civ.debt > civ.treasury ? 14 : 0), 0, 100)),
    sociedade: round27(clamp27((100 - civ.society.qol) * 0.7
      + civ.society.unemployment * 0.3, 0, 100)),
  };
  const goalName = civ.goal ? civ.goal.name : 'Estabilidade';
  const top = Object.entries(agent.priorities)
    .sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  agent.objectives = [
    { kind: 'estrategico', title: goalName,
      progressPct: round27(num27(civ.goal && civ.goal.progressPct)) },
    ...top.map((k) => ({ kind: 'prioridade', title: `Prioridade: ${k}`,
      progressPct: agent.priorities[k] })),
  ];
  agent.politicalPreference = AUTO27_PERSONALITIES[agent.personality].politics;
  agent.expansionStrategy =
    AUTO27_PERSONALITIES[agent.personality].expansionStrategy;
  agent.diplomaticProfile =
    AUTO27_PERSONALITIES[agent.personality].diplomaticProfile;
  agent.techFocus = civ.technology < 45 ? 'recuperar atraso tecnológico'
    : w.innovation >= 1.4 ? 'automação e fronteira'
      : w.science >= 1.4 ? 'pesquisa aplicada' : 'difusão tecnológica';
  const scarce = COMMODITIES27
    .map((id) => [id, civ.stocks[id]
      / Math.max(1, civ.population / 1000)])
    .sort((a, b) => a[1] - b[1])[0];
  agent.resourceStrategy = scarce && scarce[1] < 2
    ? `repor ${scarce[0]} sem esgotar reservas`
    : w.prudence >= 1.4 ? 'estoques estratégicos e reserva fiscal'
      : 'fluxo comercial com reserva mínima';
  agent.adaptation = clamp27(agent.adaptation * 0.98
    + (civ.approval * 0.4 + civ.society.qol * 0.3 + envScore * 0.3) * 0.02,
  0, 100);
  agent.fingerprint = `${agent.personality}|${top.join('+')}|`
    + `${agent.politicalPreference}|${agent.techFocus}`;
  return agent;
}
function remember27(agent, day, text) {
  agent.memory.push({ day, text: String(text).slice(0, 240) });
  if (agent.memory.length > AUTO27_LIMITS.memoryPerCiv) {
    agent.memory.splice(0, agent.memory.length - AUTO27_LIMITS.memoryPerCiv);
  }
}
function record27(au, agent, day, domain, title, reason, consequence,
  coins = 0, counterparty = null) {
  const entry = { day, domain, civId: agent ? agent.civId : null,
    title: String(title).slice(0, 200),
    reason: String(reason || '').slice(0, 320),
    consequence: String(consequence || '').slice(0, 320),
    coins: Math.round(num27(coins)), counterparty };
  au.history.push(entry);
  if (au.history.length > AUTO27_LIMITS.history) {
    au.history.splice(0, au.history.length - AUTO27_LIMITS.history);
  }
  if (agent) {
    agent.decisions.push(entry);
    if (agent.decisions.length > AUTO27_LIMITS.decisionsPerCiv) {
      agent.decisions.splice(0,
        agent.decisions.length - AUTO27_LIMITS.decisionsPerCiv);
    }
    remember27(agent, day, `${title} — ${reason}`);
  }
  au.counters.decisions += 1;
  return entry;
}
function effectiveRate27(state, au, domain) {
  const level = AUTO27_LEVELS[au.controls[domain]] || AUTO27_LEVELS.media;
  // Respeita também o teto de autonomia da Fase 19 (personalização local).
  const uni = state.universe && state.universe.settings
    ? state.universe.settings.aiAutonomy : 'media';
  const cap = { baixa: 0.5, media: 1, alta: 1.6 }[uni] ?? 1;
  return Math.min(level.rate, cap);
}
function spend27(au, civ, amount, reservePct = 0.18) {
  const available = Math.max(0, Math.floor(civ.treasury
    * (1 - reservePct)));
  const paid = Math.min(Math.max(0, Math.floor(amount)), available);
  civ.treasury -= paid;
  au.counters.coinsSpent += paid;
  return paid;
}

// ---------- economia autônoma (regras reais, conservação) ----------
function economicDecision27(state, au, civ, agent, day) {
  const rate = effectiveRate27(state, au, 'economia');
  if (rate <= 0) return null;
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
  const w = weights27(agent);
  // Dívida alta: amortizar com tesouro real antes de investir.
  if (civ.debt > Math.max(10000, civ.treasury * 0.7)) {
    const paid = spend27(au, civ, Math.min(civ.debt, civ.treasury * 0.3), 0);
    if (paid > 0) {
      civ.debt = Math.max(0, civ.debt - paid);
      au.counters.economic += 1;
      return record27(au, agent, day, 'economia',
        `${base.name} amortiza dívida`,
        `Dívida 🪙 ${fmt27(civ.debt + paid)} pressionava o tesouro; prudência ${w.prudence}.`,
        `Pagou 🪙 ${fmt27(paid)} do próprio tesouro; sem recurso criado.`, -paid);
    }
  }
  // Escassez: comprar de outra civilização com transferência conservada.
  const scarce = COMMODITIES27.map((id) => ({
    id, perK: civ.stocks[id] / Math.max(1, civ.population / 1000),
  })).sort((a, b) => a.perK - b.perK)[0];
  if (scarce && scarce.perK < 2.2) {
    const c15 = state.civilizations;
    const seller = Object.values(c15.civs)
      .filter((o) => o.id !== civ.id
        && o.stocks[scarce.id] / Math.max(1, o.population / 1000) > 6)
      .sort((a, b) => (agent.trust[b.id] || 50) - (agent.trust[a.id] || 50))[0];
    if (seller) {
      const price = PRICE27[scarce.id];
      const qty = Math.max(0, Math.min(
        Math.floor(civ.population / 1000 * 2),
        Math.floor(seller.stocks[scarce.id] * 0.15),
        Math.floor(civ.treasury * 0.12 / price)));
      if (qty > 0) {
        const cost = qty * price;
        civ.treasury -= cost;
        seller.treasury = clamp27(seller.treasury + cost, 0, 50000000);
        civ.stocks[scarce.id] += qty;
        seller.stocks[scarce.id] -= qty;
        civ.contracts = [...(civ.contracts || []),
          { day, kind: `auto27_${scarce.id}`, counterparty: seller.id,
            qty, coins: cost }].slice(-8);
        agent.trust[seller.id] = clamp27((agent.trust[seller.id] || 50) + 1.5,
          0, 100);
        au.counters.economic += 1;
        au.counters.trades += 1;
        au.counters.coinsTransferred += cost;
        const sellerName = NPC_CIVILIZATIONS
          .find((c) => c.id === seller.id).name;
        return record27(au, agent, day, 'economia',
          `${base.name} compra ${scarce.id} de ${sellerName}`,
          `Estoque em ${scarce.perK.toFixed(1)}/mil habitantes; confiança ${Math.round(agent.trust[seller.id])}/100.`,
          `🪙 ${fmt27(cost)} e ${fmt27(qty)} un. transferidos de verdade (conservação).`,
          -cost, seller.id);
      }
    }
  }
  // Investimento por utilidade explicável (personalidade × necessidade).
  const options = [
    ['infraestrutura', w.industry * (100 - civ.infrastructure),
      (e) => { civ.infrastructure = clamp27(civ.infrastructure + e, 0, 100); }],
    ['industria', w.industry * (100 - civ.economy),
      (e) => { civ.economy = clamp27(civ.economy + e * 0.8, 5, 100); }],
    ['ciencia', (w.science + w.innovation) / 2 * (100 - civ.technology),
      (e) => { civ.technology = clamp27(civ.technology + e * 0.7, 0, 100); }],
    ['comercio', w.trade * (100 - civ.trade),
      (e) => { civ.trade = clamp27(civ.trade + e, 0, 100); }],
    ['educacao_saude', (w.prudence + 0.7) * (100 - civ.society.qol),
      (e) => {
        civ.society.education = clamp27(civ.society.education + e, 0, 100);
        civ.society.health = clamp27(civ.society.health + e, 0, 100);
      }],
    ['resiliencia', w.defense * (civ.crisis ? 90 : 45),
      (e) => {
        civ.stocks.alimentos = clamp27(civ.stocks.alimentos
          + civ.population / 1000 * e, 0, 600000);
        civ.resources = clamp27(civ.resources + e * 0.5, 0, 100);
      }],
    ['expansao_logistica', w.expansion * (55 + civ.colonies.length * 8),
      (e) => { civ.infrastructure = clamp27(civ.infrastructure + e * 0.6, 0, 100); }],
  ].sort((a, b) => b[1] - a[1]);
  const [action, utility, apply] = options[0];
  const budget = civ.treasury * 0.03 * rate
    * (1.15 - w.prudence * 0.18);
  const paid = spend27(au, civ, budget);
  if (paid <= 0) {
    return record27(au, agent, day, 'economia',
      `${base.name} adia investimento`,
      'Tesouro na reserva mínima; austeridade dentro das regras.',
      'Nenhum recurso criado; prioridade registrada para o próximo ciclo.', 0);
  }
  const effect = clamp27(paid / Math.max(1, civ.population) * 2.4, 0.05, 1.5);
  apply(effect);
  civ.investments = [...(civ.investments || []),
    { day, kind: `auto27_${action}`, coins: paid }].slice(-8);
  // Imposto reage à saúde fiscal (limitado, declarado).
  if (civ.debt > civ.treasury && civ.taxRate < 0.24) {
    civ.taxRate = clamp27(civ.taxRate + 0.005, 0.06, 0.28);
  } else if (civ.debt <= 0 && civ.approval < 45 && civ.taxRate > 0.1) {
    civ.taxRate = clamp27(civ.taxRate - 0.005, 0.06, 0.28);
  }
  au.counters.economic += 1;
  return record27(au, agent, day, 'economia',
    `${base.name} investe em ${action}`,
    `Utilidade ${Math.round(utility)} (${AUTO27_PERSONALITIES[agent.personality].name} × necessidade); objetivo: ${agent.objectives[0].title}.`,
    `🪙 ${fmt27(paid)} do tesouro; efeito agregado +${effect.toFixed(2)} no setor.`,
    -paid);
}
const fmt27 = (n) => Math.floor(num27(n)).toLocaleString('pt-BR');

// ---------- diplomacia autônoma ----------
function diplomacyStep27(state, au, day) {
  const rate = effectiveRate27(state, au, 'diplomacia');
  if (rate <= 0) return [];
  const c15 = state.civilizations;
  const civs = Object.values(c15.civs);
  const out = [];
  for (let i = 0; i < civs.length; i++) {
    for (let j = i + 1; j < civs.length; j++) {
      const a = civs[i]; const b = civs[j];
      const agentA = au.agents[a.id]; const agentB = au.agents[b.id];
      const relA = a.relations[b.id]; const relB = b.relations[a.id];
      if (!relA || !relB) continue;
      const trust = ((agentA.trust[b.id] || 50)
        + (agentB.trust[a.id] || 50)) / 2;
      const interest = (weights27(agentA).diplomacy
        + weights27(agentB).diplomacy) / 2;
      const risk = (a.crisis || b.crisis ? 18 : 0)
        + Math.abs(a.economy - b.economy) * 0.2;
      const score = trust + interest * 14 - risk;
      // Relações derivam para o equilíbrio confiança/interesse/risco.
      const target = clamp27((score - 55) * 1.4, -100, 100);
      relA.score = clamp27(relA.score + (target - relA.score) * 0.06 * rate,
        -100, 100);
      relB.score = relA.score;
      agentA.trust[b.id] = clamp27((agentA.trust[b.id] || 50)
        + (relA.score / 2) * 0.02 * rate, 0, 100);
      agentB.trust[a.id] = clamp27((agentB.trust[a.id] || 50)
        + (relA.score / 2) * 0.02 * rate, 0, 100);
      const nameA = NPC_CIVILIZATIONS.find((c) => c.id === a.id).name;
      const nameB = NPC_CIVILIZATIONS.find((c) => c.id === b.id).name;
      const addTreaty = (kind, title, reason) => {
        if (relA.treaties.includes(kind)) return false;
        relA.treaties = [...relA.treaties, kind].slice(0, 6);
        relB.treaties = [...relA.treaties];
        au.counters.diplomatic += 1;
        au.counters.treaties += 1;
        out.push(record27(au, agentA, day, 'diplomacia', title, reason,
          'Acordo abstrato registrado; nenhum progresso destruído.', 0, b.id));
        return true;
      };
      if (score >= 78) {
        addTreaty('alianca_estrategica',
          `Aliança estratégica: ${nameA} × ${nameB}`,
          `Confiança ${Math.round(trust)}/100, interesse diplomático ${interest.toFixed(1)}, risco ${Math.round(risk)}.`);
      } else if (score >= 68
          && weights27(agentA).trade + weights27(agentB).trade >= 2.2) {
        addTreaty('comercial27', `Tratado comercial: ${nameA} × ${nameB}`,
          `Confiança ${Math.round(trust)}/100 e complementaridade comercial.`);
      } else if (score >= 66
          && weights27(agentA).science + weights27(agentB).science >= 2.4) {
        addTreaty('cientifico27', `Cooperação científica: ${nameA} × ${nameB}`,
          `Confiança ${Math.round(trust)}/100 e foco científico compartilhado.`);
      } else if (score >= 64
          && weights27(agentA).environment
            + weights27(agentB).environment >= 2.4) {
        addTreaty('ambiental27', `Acordo ambiental: ${nameA} × ${nameB}`,
          `Confiança ${Math.round(trust)}/100 e prioridade ambiental comum.`);
      } else if (score < 38 && relA.treaties.length) {
        const broken = relA.treaties[relA.treaties.length - 1];
        relA.treaties = relA.treaties.slice(0, -1);
        relB.treaties = [...relA.treaties];
        au.counters.diplomatic += 1;
        au.counters.brokenTreaties += 1;
        out.push(record27(au, agentA, day, 'diplomacia',
          `${nameA} e ${nameB} rompem tratado (${broken})`,
          `Confiança ${Math.round(trust)}/100 e risco ${Math.round(risk)}: interesses divergiram.`,
          'Comércio redirecionado; conflito apenas estratégico/abstrato.', 0, b.id));
      }
      // Ajuda em crise: transferência real e conservada.
      const needy = a.crisis && b.treasury > 500000 ? a
        : b.crisis && a.treasury > 500000 ? b : null;
      if (needy && trust >= 45) {
        const donor = needy === a ? b : a;
        const donorAgent = needy === a ? agentB : agentA;
        const amount = Math.min(Math.floor(donor.treasury * 0.025 * rate),
          150000);
        if (amount > 0) {
          donor.treasury -= amount;
          needy.treasury = clamp27(needy.treasury + amount, 0, 50000000);
          donor.reputation = clamp27(donor.reputation + 2, 0, 100);
          au.counters.diplomatic += 1;
          au.counters.aid += 1;
          au.counters.coinsTransferred += amount;
          out.push(record27(au, donorAgent, day, 'diplomacia',
            `${NPC_CIVILIZATIONS.find((c) => c.id === donor.id).name} ajuda `
            + NPC_CIVILIZATIONS.find((c) => c.id === needy.id).name,
            `Crise ativa e confiança ${Math.round(trust)}/100.`,
            `🪙 ${fmt27(amount)} transferidos do tesouro (conservação).`,
            -amount, needy.id));
        }
      }
    }
  }
  return out;
}

// ---------- ambiente reage; IA avalia longo prazo ----------
function environmentStep27(state, au, civ, agent, day) {
  const rate = effectiveRate27(state, au, 'ambiente');
  if (rate <= 0) return null;
  const eco = state.ecosystems;
  const region = eco.regions[regionOf27(civ.id)];
  if (!region) return null;
  const w = weights27(agent);
  const industryPressure = (civ.economy / 100) * w.industry
    * (civ.infrastructure / 100);
  const care = w.environment * (0.5 + civ.technology / 160);
  // Atividade econômica pressiona; cuidado/tecnologia recupera. Limitado.
  region.pollution = clamp27(region.pollution
    + (industryPressure * 0.55 - care * 0.42) * rate, 0, 100);
  region.emissions = clamp27(region.emissions
    + (industryPressure * 0.5 - care * 0.38) * rate, 0, 100);
  region.biodiversity = clamp27(region.biodiversity
    + (care * 0.3 - industryPressure * 0.26) * rate, 0, 100);
  region.vegetation = clamp27(region.vegetation
    + (care * 0.26 - industryPressure * 0.2) * rate, 0, 100);
  region.water = clamp27(region.water
    + (care * 0.16 - industryPressure * 0.14) * rate, 0, 100);
  region.soil = clamp27(region.soil
    + (care * 0.14 - industryPressure * 0.16) * rate, 0, 100);
  const health = (region.biodiversity + region.water + region.soil
    + region.vegetation + (100 - region.pollution)) / 5;
  region.health = clamp27(health, 0, 100);
  // Consequência de longo prazo: ambiente ruim cobra da própria civ.
  if (health < 42) {
    civ.society.health = clamp27(civ.society.health - 0.35 * rate, 0, 100);
    civ.approval = clamp27(civ.approval - 0.25 * rate, 0, 100);
  } else if (health > 68) {
    civ.society.health = clamp27(civ.society.health + 0.18 * rate, 0, 100);
    civ.culture = clamp27(civ.culture + 0.08 * rate, 0, 100);
  }
  // IA ambientalista/prudente investe do tesouro quando o risco é alto.
  if (health < 48 && (w.environment >= 1.2 || w.prudence >= 1.4)) {
    const paid = spend27(au, civ, civ.treasury * 0.015 * rate);
    if (paid > 0) {
      const effect = clamp27(paid / Math.max(1, civ.population) * 3, 0.1, 1.6);
      region.biodiversity = clamp27(region.biodiversity + effect, 0, 100);
      region.vegetation = clamp27(region.vegetation + effect, 0, 100);
      region.pollution = clamp27(region.pollution - effect * 0.8, 0, 100);
      au.counters.environmental += 1;
      const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
      return record27(au, agent, day, 'ambiente',
        `${base.name} investe em recuperação ambiental`,
        `Saúde ecológica ${Math.round(health)}/100; consequência de longo prazo avaliada (saúde/aprovação).`,
        `🪙 ${fmt27(paid)} do tesouro; biodiversidade e vegetação sobem, poluição cai.`,
        -paid);
    }
  }
  return null;
}

// ---------- personalidade muda com causa ----------
function personalityDrift27(state, au, civ, agent, day) {
  if (day - agent.personalitySinceDay < 360) return null;
  const eco = state.ecosystems;
  const region = eco.regions[regionOf27(civ.id)];
  const envHealth = region ? num27(region.health, 55) : 55;
  const pressures = [
    ['ambientalista', envHealth < 40 ? 3 : envHealth < 50 ? 1.6 : 0,
      `saúde ecológica em ${Math.round(envHealth)}/100`],
    ['defensivo', civ.crisis ? 2.6 : civ.debt > civ.treasury ? 1.8 : 0,
      civ.crisis ? 'crise prolongada' : 'pressão fiscal e insegurança'],
    ['conservador', civ.approval < 38 ? 2.2
      : civ.debt > civ.treasury * 1.5 ? 2 : 0,
      'aprovação baixa/dívida pedindo prudência'],
    ['inovador', civ.technology >= 78 ? 2.4 : 0,
      `tecnologia em ${Math.round(civ.technology)}/100`],
    ['cientifico', civ.culture >= 75 && civ.technology >= 60 ? 2 : 0,
      'cultura e ciência maduras'],
    ['comercial', civ.trade >= 78 ? 2.2 : 0,
      `comércio em ${Math.round(civ.trade)}/100`],
    ['diplomatico', civ.reputation >= 78 ? 2.1 : 0,
      `reputação em ${Math.round(civ.reputation)}/100`],
    ['expansionista', civ.colonies.length >= 2
      && civ.treasury > 4000000 ? 2 : 0,
      'colônias e tesouro permitindo expandir'],
    ['industrial', civ.economy >= 80 && civ.infrastructure >= 70 ? 2 : 0,
      'base industrial madura'],
  ].filter(([id, score]) => id !== agent.personality && score >= 2)
    .sort((a, b) => b[1] - a[1]);
  if (!pressures.length) return null;
  const [next, , cause] = pressures[0];
  const previous = agent.personality;
  agent.personality = next;
  agent.personalitySinceDay = day;
  civ.personality = AUTO27_PERSONALITIES[next].civ15;
  agent.personalityChanges = [...agent.personalityChanges,
    { day, from: previous, to: next, cause }].slice(-12);
  au.counters.personalityChanges += 1;
  refreshAgentDerived27(state, au, civ, agent);
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
  return record27(au, agent, day, 'personalidade',
    `${base.name} muda de perfil: ${AUTO27_PERSONALITIES[previous].name} → ${AUTO27_PERSONALITIES[next].name}`,
    `Causa identificável: ${cause}.`,
    'Prioridades, política e estratégia de expansão foram recalculadas.', 0);
}

// ---------- eventos emergentes com causa ----------
function emergentStep27(state, au, day) {
  const rate = effectiveRate27(state, au, 'eventos');
  if (rate <= 0) return [];
  const civs = Object.values(state.civilizations.civs);
  const idx = ecoGlobalIndices(state);
  const out = [];
  const add = (kind, civ, title, cause, consequence) => {
    const recent = au.emergent.some((e) => e.kind === kind
      && e.civId === (civ ? civ.id : null) && day - e.day < 720);
    if (recent) return;
    const entry = { day, kind, civId: civ ? civ.id : null,
      title, cause, consequence };
    au.emergent.push(entry);
    if (au.emergent.length > AUTO27_LIMITS.emergent) {
      au.emergent.splice(0, au.emergent.length - AUTO27_LIMITS.emergent);
    }
    au.counters.emergent += 1;
    out.push(record27(au, civ ? au.agents[civ.id] : null, day,
      'emergente', title, cause, consequence, 0));
  };
  const byEconomy = [...civs].sort((a, b) => b.economy - a.economy);
  const leader = byEconomy[0];
  if (leader && leader.trade >= 64 && leader.economy >= 64) {
    add('lider_comercial', leader,
      `${NPC_CIVILIZATIONS.find((c) => c.id === leader.id).name} vira líder comercial`,
      `Economia ${Math.round(leader.economy)} e comércio ${Math.round(leader.trade)} acima das demais.`,
      'Rotas e reputação sobem; outras civs buscam tratados.');
    leader.reputation = clamp27(leader.reputation + 1.5 * rate, 0, 100);
  }
  const scientist = [...civs].sort((a, b) => b.technology - a.technology)[0];
  if (scientist && scientist.technology >= 70) {
    add('avanco_tecnologico', scientist,
      `Avanço tecnológico em ${NPC_CIVILIZATIONS.find((c) => c.id === scientist.id).name}`,
      `Tecnologia ${Math.round(scientist.technology)}/100 com cultura ${Math.round(scientist.culture)}.`,
      'Difusão tecnológica pressiona as demais a cooperar ou inovar.');
  }
  if (idx.sustainability < 50) {
    const worst = [...civs].sort((a, b) => a.society.qol - b.society.qol)[0];
    add('crise_ambiental_migracao', worst,
      'Crise ambiental pressiona migração regional',
      `Sustentabilidade global ${Math.round(idx.sustainability)}/100 (biodiversidade ${Math.round(idx.biodiversity)}, poluição ${Math.round(idx.pollution)}).`,
      'Migração agregada e conservada; recuperação ambiental vira prioridade.');
  }
  const allied = civs.find((c) => Object.values(c.relations)
    .some((r) => r.treaties.includes('alianca_estrategica')));
  if (allied) {
    add('alianca_infraestrutura', allied,
      'Aliança histórica vira infraestrutura conjunta',
      'Aliança estratégica ativa entre civilizações simuladas.',
      'Projeto conjunto abstrato registrado; benefícios proporcionais e limitados.');
    allied.infrastructure = clamp27(allied.infrastructure + 0.8 * rate, 0, 100);
  }
  const collapsed = civs.find((c) => c.crisis && c.debt > c.treasury * 2);
  if (collapsed) {
    add('colapso_economico', collapsed,
      `Estresse econômico severo em ${NPC_CIVILIZATIONS.find((c) => c.id === collapsed.id).name}`,
      `Crise ativa com dívida acima de 2× o tesouro.`,
      'Recuperação assistida e adaptação de objetivo; nada é apagado.');
  }
  const recovered = civs.find((c) => !c.crisis && c.approval >= 68
    && c.goal && c.goal.kind === 'recuperacao');
  if (recovered) {
    add('recuperacao_civilizacao', recovered,
      `${NPC_CIVILIZATIONS.find((c) => c.id === recovered.id).name} se recupera`,
      `Aprovação ${Math.round(recovered.approval)} após período de recuperação.`,
      'Objetivo estratégico pode voltar a crescer.');
  }
  const colony = civs.find((c) => c.colonies.some(
    (col) => num27(col.development) >= 70));
  if (colony) {
    add('colonia_autonoma', colony,
      `Colônia de ${NPC_CIVILIZATIONS.find((c) => c.id === colony.id).name} ganha autonomia econômica`,
      'Desenvolvimento colonial acima de 70/100.',
      'Autonomia negociada, sem ruptura nem perda de progresso.');
  }
  const dispute = civs.find((c) => Object.values(c.relations)
    .some((r) => r.score < -35));
  if (dispute) {
    add('disputa_recursos', dispute,
      'Disputa abstrata por recursos e rotas',
      'Relação diplomática abaixo de −35 com outra civilização.',
      'Mediação e sanções abstratas limitadas; sem combate nem destruição.');
  }
  return out;
}

function stepDay27(state, au) {
  au.day += 1;
  const day = au.day;
  const civs = Object.values(state.civilizations.civs);
  civs.forEach((civ, index) => {
    const agent = au.agents[civ.id];
    refreshAgentDerived27(state, au, civ, agent);
    // Semanal escalonado por civilização (prioridade/intervalo).
    if ((day + index) % 7 === 0 && day !== agent.lastDecisionDay) {
      agent.lastDecisionDay = day;
      economicDecision27(state, au, civ, agent, day);
      environmentStep27(state, au, civ, agent, day);
    }
    if ((day + index * 15) % 90 === 0
        && day !== agent.lastPersonalityCheckDay) {
      agent.lastPersonalityCheckDay = day;
      personalityDrift27(state, au, civ, agent, day);
    }
  });
  if (day % 30 === 0) {
    diplomacyStep27(state, au, day);
    emergentStep27(state, au, day);
    const idx = ecoGlobalIndices(state);
    au.series.push({ day,
      avgEconomy: round27(civs.reduce((s, c) => s + c.economy, 0)
        / Math.max(1, civs.length)),
      avgTechnology: round27(civs.reduce((s, c) => s + c.technology, 0)
        / Math.max(1, civs.length)),
      sustainability: idx.sustainability,
      decisions: au.counters.decisions });
    if (au.series.length > AUTO27_LIMITS.series) {
      au.series.splice(0, au.series.length - AUTO27_LIMITS.series);
    }
  }
}

export function auto27StepDays(state, days, now) {
  const au = ensureAutonomy27(state, now);
  const total = clamp27(Math.floor(num27(days)), 0,
    AUTO27_LIMITS.maxDaysPerCall);
  for (let i = 0; i < total; i++) stepDay27(state, au);
  return au;
}
export function auto27EmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const au = ensureAutonomy27(state, now);
  const elapsedHours = (now - (au.lastAt || now)) / 3600000;
  if (elapsedHours < 1) return [];
  const hours = Math.min(24, elapsedHours);
  au.lastAt = elapsedHours > 24 ? now : (au.lastAt || now) + hours * 3600000;
  au.hourCarry += hours;
  const days = Math.floor(au.hourCarry / 24);
  if (days <= 0) return [];
  au.hourCarry -= days * 24;
  const before = au.history.length;
  for (let i = 0; i < days; i++) stepDay27(state, au);
  return au.history.slice(before).map((e) => `🤖 ${e.title}`);
}
export function auto27Offline(state, offlineResult, now) {
  const au = ensureAutonomy27(state, now);
  if (!offlineResult || offlineResult.elapsedMs <= 60000) return [];
  const hours = (offlineResult.effectiveMs / 3600000) * 0.5;
  au.hourCarry += hours;
  const days = Math.floor(au.hourCarry / 24);
  au.lastAt = now;
  if (days <= 0) return [];
  au.hourCarry -= days * 24;
  const before = au.history.length;
  for (let i = 0; i < days; i++) stepDay27(state, au);
  return au.history.slice(before).map((e) => `🤖 ${e.title}`);
}

// ---------- controles do jogador ----------
export function setAutonomyControl27(state, domain, level, now) {
  const au = ensureAutonomy27(state, now);
  if (!AUTO27_DOMAINS[domain]) return { ok: false, error: 'Domínio desconhecido.' };
  if (!AUTO27_LEVELS[level]) return { ok: false, error: 'Nível desconhecido.' };
  au.controls[domain] = level;
  record27(au, null, au.day, 'controle',
    `Autonomia de ${AUTO27_DOMAINS[domain]}: ${AUTO27_LEVELS[level].name}`,
    'Ajuste feito pelo jogador.',
    level === 'desligado'
      ? 'Decisões autônomas deste domínio param.'
      : 'Ritmo de adaptação atualizado dentro dos tetos.', 0);
  return { ok: true, controls: { ...au.controls } };
}
export function setCivPersonality27(state, civId, personality, now) {
  const au = ensureAutonomy27(state, now);
  const civ = state.civilizations.civs[civId];
  const agent = au.agents[civId];
  if (!civ || !agent) return { ok: false, error: 'Civilização desconhecida.' };
  if (!AUTO27_PERSONALITIES[personality]) {
    return { ok: false, error: 'Perfil desconhecido.' };
  }
  const previous = agent.personality;
  agent.personality = personality;
  agent.personalitySinceDay = au.day;
  civ.personality = AUTO27_PERSONALITIES[personality].civ15;
  agent.personalityChanges = [...agent.personalityChanges,
    { day: au.day, from: previous, to: personality,
      cause: 'configuração de cenário pelo jogador (espelho local)' }]
    .slice(-12);
  au.counters.personalityChanges += 1;
  refreshAgentDerived27(state, au, civ, agent);
  const base = NPC_CIVILIZATIONS.find((c) => c.id === civId);
  record27(au, agent, au.day, 'personalidade',
    `${base.name}: perfil configurado para ${AUTO27_PERSONALITIES[personality].name}`,
    'Configuração de cenário do espelho local; não altera o mundo compartilhado.',
    'Prioridades e estratégias recalculadas.', 0);
  return { ok: true, personality };
}

// ---------- assistente estratégico (explica, nunca decide) ----------
export function strategicAssistant27(state, now) {
  const au = ensureAutonomy27(state, now);
  const analysis = analyzeCity(state, now);
  const stats = analysis.stats;
  const f = analysis.forecasts;
  const risks = [];
  if (f.cashZeroInHours !== null && f.cashZeroInHours < 48) {
    risks.push({ kind: 'caixa', severity: f.cashZeroInHours < 12 ? 5 : 4,
      title: 'Risco de caixa zerar',
      reason: `Fluxo 🪙 ${f.cashFlowPerMin}/min; no ritmo atual, zero em ~${f.cashZeroInHours}h.`,
      action: 'Revisar orçamento, coletas e políticas antes de expandir.' });
  }
  if (f.energyUsePct >= 90) {
    risks.push({ kind: 'energia', severity: 4, title: 'Energia saturando',
      reason: `Uso em ${f.energyUsePct}% da geração.`,
      action: 'Antecipar geração ou pausar novos consumidores.' });
  }
  if (stats.unemploymentRate > 0.22) {
    risks.push({ kind: 'emprego', severity: 3, title: 'Desemprego alto',
      reason: `${Math.round(stats.unemploymentRate * 100)}% sem emprego derruba consumo e impostos.`,
      action: 'Priorizar comércio/indústria e cobertura de serviços.' });
  }
  if (stats.satisfaction < 45) {
    risks.push({ kind: 'satisfacao', severity: 4,
      title: 'Satisfação em alerta',
      reason: `Satisfação ${stats.satisfaction}% reduz migração e produtividade.`,
      action: 'Atacar a maior necessidade antes de crescer.' });
  }
  const idx = ecoGlobalIndices(state);
  if (idx.sustainability < 45) {
    risks.push({ kind: 'ambiente', severity: 3,
      title: 'Sustentabilidade baixa',
      reason: `Índice ${Math.round(idx.sustainability)}/100; ambiente cobra saúde e satisfação no longo prazo.`,
      action: 'Investir em verde/reciclagem e rever pressão industrial.' });
  }
  // Comparação de estratégias: projeção abstrata de 30 dias, declarada.
  const base30 = Math.round(state.coins + f.cashFlowPerMin * 60 * 24 * 30);
  const strategies = [
    { id: 'infraestrutura', name: '🏗️ Infraestrutura primeiro',
      assumption: 'Prioriza energia/água/transporte; custo inicial maior, gargalos menores.',
      projectedCoins30d: Math.round(base30
        + Math.abs(f.cashFlowPerMin) * 60 * 24 * 4),
      risk: 'caixa apertado no curto prazo' },
    { id: 'comercio', name: '⚓ Comércio e empregos',
      assumption: 'Prioriza empregos/consumo; arrecadação reage mais rápido.',
      projectedCoins30d: Math.round(base30
        + Math.abs(f.cashFlowPerMin) * 60 * 24 * 6),
      risk: 'dependência de demanda e estoque' },
    { id: 'equilibrio', name: '🌿 Equilíbrio e qualidade de vida',
      assumption: 'Prioriza satisfação/ambiente; crescimento mais lento e estável.',
      projectedCoins30d: Math.round(base30
        + Math.abs(f.cashFlowPerMin) * 60 * 24 * 2),
      risk: 'expansão mais lenta' },
  ].sort((a, b) => b.projectedCoins30d - a.projectedCoins30d);
  const expansion = analysis.coverage && analysis.coverage.occupancy >= 65
    ? { recommended: true,
      reason: analysis.coverage.expansionSuggestion }
    : { recommended: false,
      reason: `Ocupação em ${analysis.coverage ? analysis.coverage.occupancy : 0}%: ainda há lote útil antes de expandir.` };
  return {
    honesty: 'Assistente por regras locais: recomenda explicando motivos, '
      + 'compara estratégias em projeção abstrata declarada e nunca '
      + 'executa decisão importante sem a sua autorização. Nunca gasta '
      + 'gemas, nunca faz transação real e nunca decide estratégia sozinho.',
    performance: {
      population: stats.population, satisfaction: stats.satisfaction,
      cityLevel: stats.cityLevel, coins: Math.floor(state.coins),
      gems: Math.floor(state.gems), cashFlowPerMin: f.cashFlowPerMin,
      budgetNetPerMin: f.budgetNetPerMin, priceIndex: analysis.economy.priceIndex,
      sustainability: idx.sustainability,
    },
    forecasts: f,
    problems: analysis.recommendations.slice(0, 6).map((r) => ({
      id: r.id, title: r.title, reason: r.reason,
      consequence: r.consequence, costEstimate: r.costEstimate,
      priority: r.priority })),
    risks: risks.sort((a, b) => b.severity - a.severity),
    strategies, expansion,
    recentEvents: [...au.emergent].reverse().slice(0, 6),
    causes: analysis.causes,
  };
}

// ---------- painel / transparência / métricas ----------
export function autonomy27Panel(state, now) {
  const au = ensureAutonomy27(state, now);
  const civs = Object.values(state.civilizations.civs);
  const agents = civs.map((civ) => {
    const agent = au.agents[civ.id];
    refreshAgentDerived27(state, au, civ, agent);
    const base = NPC_CIVILIZATIONS.find((c) => c.id === civ.id);
    const region = state.ecosystems.regions[regionOf27(civ.id)];
    return {
      id: civ.id, name: base.name, simulated: true,
      personality: agent.personality,
      personalityName: AUTO27_PERSONALITIES[agent.personality].name,
      personalitySinceDay: agent.personalitySinceDay,
      personalityChanges: [...agent.personalityChanges].reverse(),
      objectives: agent.objectives, priorities: agent.priorities,
      politicalPreference: agent.politicalPreference,
      expansionStrategy: agent.expansionStrategy,
      diplomaticProfile: agent.diplomaticProfile,
      techFocus: agent.techFocus,
      resourceStrategy: agent.resourceStrategy,
      adaptation: round27(agent.adaptation),
      fingerprint: agent.fingerprint,
      economy: round27(civ.economy), technology: round27(civ.technology),
      trade: round27(civ.trade), treasury: Math.floor(civ.treasury),
      debt: Math.floor(civ.debt), taxRate: civ.taxRate,
      reputation: round27(civ.reputation),
      environmentHealth: region ? round27(num27(region.health, 55)) : null,
      trust: Object.fromEntries(Object.entries(agent.trust)
        .map(([k, v]) => [k, Math.round(v)])),
      memory: [...agent.memory].reverse().slice(0, 8),
      decisions: [...agent.decisions].reverse().slice(0, 8),
    };
  });
  const fingerprints = new Set(agents.map((a) => a.fingerprint));
  return {
    honesty: AUTO27_HONESTY, externalAiNote: AUTO27_EXTERNAL_AI_NOTE,
    limits: AUTO27_LIMITS, levels: AUTO27_LEVELS,
    domains: AUTO27_DOMAINS, personalities: AUTO27_PERSONALITIES,
    controls: { ...au.controls },
    effectiveRates: Object.fromEntries(Object.keys(AUTO27_DOMAINS)
      .map((d) => [d, effectiveRate27(state, au, d)])),
    day: au.day, agents, distinctBehaviors: fingerprints.size,
    history: [...au.history].reverse().slice(0, 40),
    emergent: [...au.emergent].reverse().slice(0, 30),
    series: au.series, counters: { ...au.counters },
    assistant: effectiveRate27(state, au, 'assistente') > 0
      ? strategicAssistant27(state, now) : null,
  };
}
export function auto27Metric(state, metric, now) {
  const au = ensureAutonomy27(state, now);
  switch (metric) {
    case 'auto27Decisions': return au.counters.decisions;
    case 'auto27Diplomatic': return au.counters.diplomatic;
    case 'auto27Emergent': return au.counters.emergent;
    case 'auto27Personality': return au.counters.personalityChanges;
    case 'auto27Trades': return au.counters.trades;
    case 'auto27Days': return au.day;
    default: return 0;
  }
}
