// City Empire — Fase 21: civilizações ultraavançadas e pós-planetárias
// (cliente offline determinístico). Evolui SEM duplicar: classificação
// civilizacional e megaconstruções (Fase 14), colônias/habitats/cidades
// orbitais (Fases 13/14), regiões/hubs/rotas (Fase 20), sociedade/cultura
// (Fase 17), IA/automação por regras (Fases 8/14/18), governança
// (Fases 14/19) e civilizações simuladas (Fases 9/15/19) são a base.
// Aqui entram: novos estágios civilizacionais por capacidades reais com
// fórmula/tetos transparentes e desbloqueios reais; sociedade
// pós-planetária distribuída (população por nó, autossuficiência e
// dependência da origem caindo com capacidades reais); economia avançada
// (indústria automatizada, produção em habitats, recursos raros,
// serviços científicos, energia, comércio de alta tecnologia,
// investimentos interestelares, produtividade/eficiência, conservação);
// IA civilizacional determinística em 3 modelos escolhíveis
// (assistiva/administrativa/autônoma limitada) em 8 domínios, com
// recomendações explicadas, limites/tetos/reserva/histórico/desligar —
// nunca decide estratégia sozinha nem gasta gemas; estruturas sociais
// interestelares (instituições) com distância/comunicação afetando
// eficácia; cultura/identidade divergindo por nó ao longo do tempo com
// integração/tensão administrável; administração de civilização
// gigantesca (governos regionais, descentralização, orçamentos,
// gestores especializados, indicadores comparativos, políticas
// regionais, delegação com limites e auditoria); desafios avançados com
// indicadores/causas/respostas com trade-offs e sem punição
// desproporcional; civilizações simuladas rotuladas evoluindo nos
// mesmos estágios sob as mesmas regras, sem vantagem injusta.
// Agregado por dia simulado; offline no teto de 8h; migração apenas
// aditiva (state.postplanetary, _v21); jogador no controle estratégico.
// ~Zero jogadores reais: cooperação/ranking entre jogadores reais é
// autoritativo no servidor (/api/postplanetary); aqui, as outras
// civilizações são simuladas e rotuladas.
import { addLedger } from './sim.js';
import { ensureWorld, worldRecordHistory, NPC_CIVILIZATIONS } from './world.js';
import { ensureSpace, spaceDestination } from './space.js';
import {
  ensureCosmos, civilizationClassification, energyBalance, starSystem,
  cosmosResource, cosmosSociety,
} from './cosmos.js';
import { ensureExpansion } from './expansion.js';
import { ensureCivilizations } from './civilizations.js';

const clamp21 = (v, lo, hi) => Math.max(lo, Math.min(hi,
  Number.isFinite(v) ? v : lo));
const num21 = (v, fallback = 0) => (typeof v === 'number'
  && Number.isFinite(v) ? v : fallback);
const round21 = (v) => Math.round(v * 100) / 100;
function hash21(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}
const logScale21 = (v, ref) => clamp21(
  100 * Math.log10(1 + Math.max(0, v)) / Math.log10(1 + ref), 0, 100);

export const POST21_LIMITS = { regions: 8, institutions: 48,
  institutionLevel: 3, investmentsActive: 12, recommendations: 8,
  history: 120, audit: 80, series: 60, nodes: 40 };
export const POST21_HONESTY = 'Civilização pós-planetária por regras '
  + 'determinísticas, sem API paga: estágios derivam de capacidades '
  + 'reais do seu império (planetas, sistemas, megaconstruções, rede, '
  + 'energia, automação e sociedade distribuída). A IA civilizacional '
  + 'recomenda e executa só operações dentro dos limites que você '
  + 'define — nunca decide estratégia sozinha, nunca gasta gemas e '
  + 'pode ser desligada. Outras civilizações são simuladas e '
  + 'rotuladas (~zero jogadores reais hoje); cooperação e ranking '
  + 'entre jogadores reais são validados no servidor com opt-in. '
  + 'Desafios têm respostas com trade-offs declarados: nada destrói '
  + 'colônia, habitat ou progresso.';

// ---------- estágios civilizacionais (capacidades reais) ----------
// Índice 0 = ainda planetária/multiplanetária (classificação F14 manda);
// 1–6 são os novos estágios pós-planetários. Cada estágio exige nota
// mínima E marcos reais (tetos): sem os marcos, a nota é limitada.
export const POST21_STAGES = [
  { index: 0, id: 'pre_posplanetaria', name: '🌍 Pré-pós-planetária',
    minScore: 0, req: {},
    unlocks: 'Base: classificação civilizacional da Fase 14.' },
  { index: 1, id: 'multiplanetaria_distribuida',
    name: '🪐 Multiplanetária distribuída', minScore: 30,
    req: { classIndex: 2, colonies: 2, systems: 2 },
    unlocks: 'Instituições interestelares, IA assistiva, cultura por nó.' },
  { index: 2, id: 'posplanetaria_inicial',
    name: '🏝️ Pós-planetária inicial', minScore: 45,
    req: { classIndex: 3, distantColonies: 1, habitats: 1, routes: 2 },
    unlocks: 'Governos regionais, investimentos interestelares, IA administrativa.' },
  { index: 3, id: 'posplanetaria', name: '🌌 Civilização pós-planetária',
    minScore: 58,
    req: { classIndex: 4, distantColonies: 2, systems: 4, megastructures: 3,
      energyProduction: 300 },
    unlocks: 'IA autônoma limitada, organização supraterritorial, delegação regional.' },
  { index: 4, id: 'interestelar_distribuida',
    name: '🕸️ Interestelar distribuída', minScore: 70,
    req: { classIndex: 4, distantColonies: 3, hubs: 2, expansionRoutes: 3,
      discoveries: 4 },
    unlocks: 'Orçamentos regionais independentes ampliados, comércio de alta tecnologia pleno.' },
  { index: 5, id: 'ultraavancada', name: '♾️ Civilização ultraavançada',
    minScore: 82,
    req: { classIndex: 5, distantColonies: 4, megastructures: 5,
      systems: 6, energyProduction: 600 },
    unlocks: 'Economia automatizada madura, patrimônio interestelar, tetos de investimento maiores.' },
  { index: 6, id: 'rede_civilizacional',
    name: '🌠 Rede civilizacional pós-planetária', minScore: 90,
    req: { classIndex: 5, distantColonies: 5, megastructures: 7,
      systems: 8, hubs: 4 },
    unlocks: 'Governança distribuída plena e legado civilizacional consultável.' },
];
export const POST21_CAPACITY_LABELS = {
  mundos: '🪐 Planetas e sistemas', megaconstrucoes: '🏗️ Megaconstruções',
  rede: '🕸️ Rede interestelar (hubs/rotas)', energia: '⚡ Infraestrutura energética',
  automacao: '🤖 Economia automatizada', sociedade: '👥 Sociedade distribuída',
  ciencia: '🔬 Ciência e conhecimento',
};
export const POST21_CAPACITY_WEIGHTS = { mundos: 20, megaconstrucoes: 15,
  rede: 15, energia: 15, automacao: 15, sociedade: 10, ciencia: 10 };

// ---------- IA civilizacional (modelos e domínios) ----------
export const POST21_AI_MODELS = {
  assistiva: { name: '🧭 Assistiva', stageMin: 1,
    desc: 'Só recomenda com causa explicada; você aprova cada ação.' },
  administrativa: { name: '🗂️ Administrativa', stageMin: 2,
    desc: 'Executa recomendações que você aceitou e a delegação regional, dentro dos tetos.' },
  autonoma_limitada: { name: '🤖 Autônoma limitada', stageMin: 3,
    desc: 'Executa sozinha apenas operações pequenas (manutenção, integração, respostas urgentes) dentro de teto diário e reserva. Estratégia continua sua.' },
};
export const POST21_AI_DOMAINS = {
  governo: '🏛️ Governo', economia: '📈 Economia',
  infraestrutura: '🏗️ Infraestrutura', producao: '🏭 Produção',
  logistica: '🧭 Logística', pesquisa: '🔬 Pesquisa',
  educacao: '🎓 Educação', territorio: '🗺️ Território',
};

// ---------- instituições sociais interestelares ----------
export const POST21_INSTITUTIONS = {
  comunidade: { name: '🏘️ Comunidade interestelar', stageMin: 1,
    coins: 250000, materials: { biologicos: 10, componentes: 6 },
    upkeepDay: 900, effect: 'Satisfação e coesão do nó; tensão cultural −.' },
  rede_cultural: { name: '🎭 Rede cultural', stageMin: 1,
    coins: 320000, materials: { componentes: 12, cientificos: 4 },
    upkeepDay: 1100, effect: 'Integração cultural entre nós; divergência vira identidade, não tensão.' },
  instituto_cientifico: { name: '🔭 Instituto científico', stageMin: 1,
    coins: 480000, materials: { cientificos: 14, componentes: 10 },
    upkeepDay: 1800, effect: 'Serviços científicos: ciência/dia e materiais científicos.' },
  educacao_avancada: { name: '🎓 Educação avançada', stageMin: 1,
    coins: 360000, materials: { componentes: 8, biologicos: 8 },
    upkeepDay: 1300, effect: 'Educação do nó e produtividade de longo prazo.' },
  representacao: { name: '🗳️ Representação regional', stageMin: 2,
    coins: 300000, materials: { componentes: 8 },
    upkeepDay: 1000, effect: 'Representação do nó no governo distribuído; complexidade administrativa −.' },
  supraterritorial: { name: '🌐 Organização supraterritorial', stageMin: 3,
    coins: 900000, materials: { componentes: 25, cientificos: 10 },
    upkeepDay: 3200, effect: 'Coordena nós/regiões além de fronteiras; administração e integração +.' },
};

// ---------- administração regional ----------
export const POST21_REGION_POLICIES = {
  equilibrio: { name: '⚖️ Equilíbrio', desc: 'Sem viés: manutenção e integração equilibradas.' },
  crescimento: { name: '📈 Crescimento', desc: 'Prioriza produção/comércio; desigualdade regional pode subir.' },
  bem_estar: { name: '😊 Bem-estar', desc: 'Prioriza satisfação/educação; receita regional menor.' },
  ciencia: { name: '🔬 Ciência', desc: 'Prioriza pesquisa/educação; custo de manutenção maior.' },
  sustentabilidade: { name: '🌿 Sustentabilidade', desc: 'Prioriza energia limpa/reciclagem; crescimento mais lento.' },
};
export const POST21_SPECIALTIES = {
  administracao: '🏛️ Administração', economia: '📈 Economia',
  logistica: '🧭 Logística', cultura: '🎭 Cultura',
  ciencia: '🔬 Ciência', energia: '⚡ Energia',
  bem_estar: '😊 Bem-estar social',
};

// ---------- investimentos interestelares ----------
export const POST21_INVESTMENTS = {
  industria_automatizada: { name: '🏭 Indústria automatizada', stageMin: 2,
    minCoins: 200000, days: 180, returnPct: 16,
    desc: 'Fábricas robóticas em habitats/colônias; retorno com teto, sem inflação.' },
  energia_cosmica: { name: '⚡ Infraestrutura energética', stageMin: 2,
    minCoins: 200000, days: 150, returnPct: 13,
    desc: 'Coletores e armazenamento distribuídos.' },
  servicos_cientificos: { name: '🔬 Serviços científicos', stageMin: 2,
    minCoins: 150000, days: 120, returnPct: 12,
    desc: 'Contratos de pesquisa e dados de fronteira.' },
  logistica_interestelar: { name: '🧭 Logística interestelar', stageMin: 3,
    minCoins: 300000, days: 210, returnPct: 18,
    desc: 'Capacidade de rota e hubs compartilhados.' },
  cultura_patrimonio: { name: '🎭 Cultura e patrimônio', stageMin: 3,
    minCoins: 120000, days: 270, returnPct: 10,
    desc: 'Festivais, museus orbitais e turismo cultural interestelar.' },
};

// ---------- cultura/identidade por nó ----------
export const POST21_CULTURE_ACTIONS = {
  festival: { name: '🎉 Festival interestelar', coins: 80000, days: 30,
    desc: 'Celebra tradições locais e compartilhadas; integração + e satisfação +.' },
  intercambio: { name: '🔄 Intercâmbio cultural', coins: 60000, days: 60,
    desc: 'Residências de artistas/educadores entre nós; divergência vira repertório.' },
  patrimonio: { name: '🏛️ Patrimônio e monumentos', coins: 220000, days: 0,
    desc: 'Preserva arquitetura/arte local como patrimônio; identidade + permanente.' },
  curriculo_comum: { name: '📚 Currículo comum', coins: 90000, days: 90,
    desc: 'História/filosofia compartilhadas na educação; integração de longo prazo.' },
};
const CULTURE_TRAITS21 = {
  tradicao: ['festa das marés orbitais', 'vigília das estrelas', 'colheita de ciclo fechado',
    'dia da primeira rota', 'silêncio do observatório', 'mercado dos portos'],
  arquitetura: ['cúpulas de vidro vivo', 'anéis de pedra clara', 'torres de jardim vertical',
    'módulos de basalto e luz', 'praças de gravidade suave', 'fachadas de cerâmica solar'],
  arte: ['murais de poeira estelar', 'música de câmara de ar', 'tecelagem de fibras orbitais',
    'escultura de gelo e metal', 'poesia de navegação', 'cinema de horizontes duplos'],
  filosofia: ['cuidado com o ciclo', 'autonomia com responsabilidade', 'conhecimento compartilhado',
    'hospitalidade de fronteira', 'tempo longo', 'pluralidade de mundos'],
};

// ---------- desafios avançados (indicador, causa, respostas) ----------
export const POST21_CHALLENGES = {
  complexidade_administrativa: { name: '🗂️ Complexidade administrativa',
    desc: 'Nós, regiões e instituições demais para a capacidade de governo.',
    responses: {
      descentralizar: { name: 'Descentralizar governo', coins: 150000,
        reduction: 18, days: 180,
        tradeoff: 'Coordenação central − temporária (receita comercial −3% no período).' },
      representacao: { name: 'Ampliar representação', coins: 100000,
        reduction: 12, days: 180,
        tradeoff: 'Custo de manutenção institucional + no período.' },
    } },
  dependencia_tecnologica: { name: '🤖 Dependência tecnológica',
    desc: 'Automação alta sem requalificação/educação acompanhando.',
    responses: {
      requalificar: { name: 'Requalificação em massa', coins: 180000,
        reduction: 16, days: 180,
        tradeoff: 'Produtividade −2% durante a transição.' },
      redundancia: { name: 'Redundância manual assistida', coins: 120000,
        reduction: 11, days: 180,
        tradeoff: 'Manutenção + no período.' },
    } },
  desigualdade_regional: { name: '⚖️ Desigualdade regional',
    desc: 'Diferença de satisfação/renda entre nós e regiões.',
    responses: {
      fundo_equalizacao: { name: 'Fundo de equalização', coins: 200000,
        reduction: 18, days: 180,
        tradeoff: 'Orçamento das regiões ricas − no período.' },
      mobilidade: { name: 'Mobilidade e rotas de passageiros', coins: 110000,
        reduction: 12, days: 180,
        tradeoff: 'Capacidade comercial de rotas − temporária.' },
    } },
  concentracao_economica: { name: '🏦 Concentração econômica',
    desc: 'Receita e investimentos concentrados em poucos nós.',
    responses: {
      diversificar: { name: 'Diversificar polos produtivos', coins: 170000,
        reduction: 15, days: 180,
        tradeoff: 'Retorno de investimentos −2 p.p. no período.' },
      concorrencia: { name: 'Regras de concorrência interestelar', coins: 90000,
        reduction: 10, days: 180,
        tradeoff: 'Comércio de alta tecnologia −3% no período.' },
    } },
  seguranca_infraestrutura: { name: '🛡️ Segurança de infraestrutura',
    desc: 'Megaconstruções/hubs sem manutenção e redundância suficientes.',
    responses: {
      manutencao_preventiva: { name: 'Manutenção preventiva ampliada', coins: 160000,
        reduction: 17, days: 180,
        tradeoff: 'Custo diário de manutenção + no período.' },
      auditoria: { name: 'Auditoria de sistemas críticos', coins: 80000,
        reduction: 10, days: 120,
        tradeoff: 'Operações reduzidas durante a auditoria.' },
    } },
  sustentabilidade: { name: '🌿 Sustentabilidade',
    desc: 'Consumo energético/material acima da reciclagem e da energia limpa.',
    responses: {
      circularidade: { name: 'Indústria circular interestelar', coins: 190000,
        reduction: 16, days: 240,
        tradeoff: 'Produção de recursos raros −5% no período.' },
      eficiencia: { name: 'Eficiência energética distribuída', coins: 120000,
        reduction: 12, days: 180,
        tradeoff: 'Investimento inicial sem retorno direto.' },
    } },
  integracao_cultural: { name: '🎭 Integração cultural',
    desc: 'Divergência cultural entre nós virando tensão em vez de identidade.',
    responses: {
      rede_cultural: { name: 'Fortalecer rede cultural', coins: 130000,
        reduction: 16, days: 180,
        tradeoff: 'Orçamento cultural permanente + no período.' },
      autonomia_cultural: { name: 'Autonomia cultural reconhecida', coins: 70000,
        reduction: 11, days: 180,
        tradeoff: 'Padronização administrativa − (complexidade + leve).' },
    } },
};

// ---------- estado persistido (aditivo: state.postplanetary) ----------
function defaultPost21(now) {
  return {
    day: 0, hourCarry: 0, lastAt: now || 0,
    stageIndex: 0, stageHistory: [],
    ai: { enabled: false, model: 'assistiva', dailyCap: 120000,
      reserveCoins: 200000,
      domains: Object.fromEntries(Object.keys(POST21_AI_DOMAINS)
        .map((id) => [id, true])),
      spentWindow: { day: -1, spent: 0 }, history: [], lastRunDay: -10000 },
    recommendations: [], dismissed: {},
    regions: [], institutions: [], investments: [],
    culture: {}, challengeMods: {}, responses: {},
    finance: { revenue: 0, costs: 0, maintenance: 0, investmentsIn: 0,
      investmentsOut: 0, delegated: 0, aiSpent: 0 },
    counters: { institutions: 0, regions: 0, investments: 0,
      investmentsMatured: 0, recommendationsAccepted: 0,
      recommendationsDismissed: 0, automationActions: 0,
      cultureActions: 0, challengeResponses: 0, delegations: 0,
      stagesReached: 0 },
    history: [], series: [],
  };
}
export function ensurePostPlanetary(state, now) {
  const clock = now || state.lastTick || 0;
  if (state.postplanetary && state.postplanetary._v21 === 1
    && state.postplanetary.ai) return state.postplanetary;
  const base = defaultPost21(clock);
  const raw = state.postplanetary && typeof state.postplanetary === 'object'
    ? state.postplanetary : {};
  const pp = { ...base, ...raw };
  pp.day = clamp21(Math.floor(num21(raw.day)), 0, 365000);
  pp.hourCarry = clamp21(num21(raw.hourCarry), 0, 24);
  pp.stageIndex = clamp21(Math.floor(num21(raw.stageIndex)), 0, 6);
  pp.stageHistory = (Array.isArray(raw.stageHistory) ? raw.stageHistory : [])
    .filter((h) => h && POST21_STAGES[h.index]).slice(-12)
    .map((h) => ({ index: clamp21(Math.floor(num21(h.index)), 0, 6),
      day: clamp21(Math.floor(num21(h.day)), 0, 365000),
      score: clamp21(num21(h.score), 0, 100) }));
  const rawAi = raw.ai && typeof raw.ai === 'object' ? raw.ai : {};
  pp.ai = { ...base.ai, ...rawAi };
  pp.ai.enabled = !!rawAi.enabled;
  pp.ai.model = POST21_AI_MODELS[rawAi.model] ? rawAi.model : 'assistiva';
  pp.ai.dailyCap = clamp21(num21(rawAi.dailyCap, base.ai.dailyCap), 0, 5000000);
  pp.ai.reserveCoins = clamp21(num21(rawAi.reserveCoins,
    base.ai.reserveCoins), 0, 1e9);
  pp.ai.domains = { ...base.ai.domains };
  for (const id of Object.keys(POST21_AI_DOMAINS)) {
    if (rawAi.domains && rawAi.domains[id] != null) {
      pp.ai.domains[id] = !!rawAi.domains[id];
    }
  }
  pp.ai.spentWindow = { day: clamp21(Math.floor(num21(
    rawAi.spentWindow && rawAi.spentWindow.day, -1)), -1, 365000),
  spent: clamp21(num21(rawAi.spentWindow && rawAi.spentWindow.spent), 0, 1e12) };
  pp.ai.history = (Array.isArray(rawAi.history) ? rawAi.history : [])
    .filter((h) => h && typeof h.text === 'string').slice(-POST21_LIMITS.audit)
    .map((h) => ({ day: clamp21(Math.floor(num21(h.day)), 0, 365000),
      text: h.text.slice(0, 220), cost: clamp21(num21(h.cost), 0, 1e12) }));
  pp.ai.lastRunDay = clamp21(Math.floor(num21(rawAi.lastRunDay, -10000)),
    -10000, 365000);
  pp.recommendations = (Array.isArray(raw.recommendations)
    ? raw.recommendations : [])
    .filter((r) => r && typeof r.id === 'string' && POST21_AI_DOMAINS[r.domain])
    .slice(0, POST21_LIMITS.recommendations)
    .map((r) => ({ id: r.id.slice(0, 70), domain: r.domain,
      title: String(r.title || '').slice(0, 160),
      cause: String(r.cause || '').slice(0, 300),
      expected: String(r.expected || '').slice(0, 220),
      cost: clamp21(num21(r.cost), 0, 1e12),
      action: r.action && typeof r.action === 'object'
        ? { kind: String(r.action.kind || '').slice(0, 40),
          target: String(r.action.target || '').slice(0, 70),
          sub: String(r.action.sub || '').slice(0, 40) } : { kind: '', target: '', sub: '' },
      day: clamp21(Math.floor(num21(r.day)), 0, 365000) }));
  pp.dismissed = {};
  if (raw.dismissed && typeof raw.dismissed === 'object') {
    for (const [k, v] of Object.entries(raw.dismissed).slice(0, 40)) {
      pp.dismissed[String(k).slice(0, 70)] = clamp21(Math.floor(num21(v)),
        0, 365000);
    }
  }
  pp.regions = (Array.isArray(raw.regions) ? raw.regions : [])
    .filter((r) => r && typeof r.id === 'string')
    .slice(0, POST21_LIMITS.regions).map((r) => ({
      id: r.id.slice(0, 60),
      name: String(r.name || 'Região').slice(0, 48),
      nodeIds: (Array.isArray(r.nodeIds) ? r.nodeIds : [])
        .map((n) => String(n).slice(0, 60)).slice(0, POST21_LIMITS.nodes),
      budgetShare: clamp21(num21(r.budgetShare, 10), 0, 100),
      policy: POST21_REGION_POLICIES[r.policy] ? r.policy : 'equilibrio',
      specialty: POST21_SPECIALTIES[r.specialty] ? r.specialty : 'administracao',
      delegateEnabled: !!r.delegateEnabled,
      delegateLimit: clamp21(num21(r.delegateLimit, 50000), 0, 2000000),
      delegateSpentWindow: { month: clamp21(Math.floor(num21(
        r.delegateSpentWindow && r.delegateSpentWindow.month, -1)), -1, 100000),
      spent: clamp21(num21(r.delegateSpentWindow
        && r.delegateSpentWindow.spent), 0, 1e12) },
      audit: (Array.isArray(r.audit) ? r.audit : [])
        .filter((a) => a && typeof a.text === 'string')
        .slice(-POST21_LIMITS.audit)
        .map((a) => ({ day: clamp21(Math.floor(num21(a.day)), 0, 365000),
          text: a.text.slice(0, 220),
          cost: clamp21(num21(a.cost), 0, 1e12) })),
      createdDay: clamp21(Math.floor(num21(r.createdDay)), 0, 365000),
    }));
  pp.institutions = (Array.isArray(raw.institutions) ? raw.institutions : [])
    .filter((i) => i && POST21_INSTITUTIONS[i.kind]
      && typeof i.nodeId === 'string')
    .slice(0, POST21_LIMITS.institutions).map((i) => ({
      id: String(i.id || `inst-${i.kind}-${i.nodeId}`).slice(0, 70),
      kind: i.kind, nodeId: i.nodeId.slice(0, 60),
      level: clamp21(Math.floor(num21(i.level, 1)), 1,
        POST21_LIMITS.institutionLevel),
      builtDay: clamp21(Math.floor(num21(i.builtDay)), 0, 365000),
    }));
  pp.investments = (Array.isArray(raw.investments) ? raw.investments : [])
    .filter((i) => i && POST21_INVESTMENTS[i.kind])
    .slice(0, 40).map((i) => ({
      id: String(i.id || `inv-${i.kind}-${i.startedDay || 0}`).slice(0, 70),
      kind: i.kind, nodeId: String(i.nodeId || 'origem').slice(0, 60),
      principal: clamp21(num21(i.principal), 0, 1e12),
      startedDay: clamp21(Math.floor(num21(i.startedDay)), 0, 365000),
      maturesDay: clamp21(Math.floor(num21(i.maturesDay)), 0, 365000),
      status: ['active', 'matured', 'cancelled'].includes(i.status)
        ? i.status : 'active',
      payout: clamp21(num21(i.payout), 0, 1e12),
    }));
  pp.culture = {};
  if (raw.culture && typeof raw.culture === 'object') {
    for (const [nodeId, c] of Object.entries(raw.culture)
      .slice(0, POST21_LIMITS.nodes)) {
      if (!c || typeof c !== 'object') continue;
      pp.culture[String(nodeId).slice(0, 60)] = {
        divergence: clamp21(num21(c.divergence, 20), 0, 100),
        integration: clamp21(num21(c.integration, 30), 0, 100),
        heritage: clamp21(Math.floor(num21(c.heritage)), 0, 10),
        boostUntilDay: clamp21(Math.floor(num21(c.boostUntilDay)), 0, 365000),
      };
    }
  }
  pp.challengeMods = {};
  if (raw.challengeMods && typeof raw.challengeMods === 'object') {
    for (const id of Object.keys(POST21_CHALLENGES)) {
      const m = raw.challengeMods[id];
      if (!m || typeof m !== 'object') continue;
      pp.challengeMods[id] = {
        reduction: clamp21(num21(m.reduction), 0, 40),
        untilDay: clamp21(Math.floor(num21(m.untilDay)), 0, 365000),
        response: String(m.response || '').slice(0, 40),
        tradeoff: String(m.tradeoff || '').slice(0, 220),
      };
    }
  }
  pp.responses = {};
  if (raw.responses && typeof raw.responses === 'object') {
    for (const id of Object.keys(POST21_CHALLENGES)) {
      pp.responses[id] = clamp21(Math.floor(num21(raw.responses[id])),
        0, 10000);
    }
  }
  pp.finance = { ...base.finance, ...(raw.finance || {}) };
  for (const k of Object.keys(base.finance)) {
    pp.finance[k] = clamp21(num21(pp.finance[k]), 0, 1e12);
  }
  pp.counters = { ...base.counters, ...(raw.counters || {}) };
  for (const k of Object.keys(base.counters)) {
    pp.counters[k] = clamp21(num21(pp.counters[k]), 0, 1e12);
  }
  pp.history = (Array.isArray(raw.history) ? raw.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-POST21_LIMITS.history).map((h) => ({
      day: clamp21(Math.floor(num21(h.day)), 0, 365000),
      category: String(h.category || 'posplanetaria').slice(0, 30),
      title: h.title.slice(0, 200),
      body: String(h.body || '').slice(0, 500),
    }));
  pp.series = (Array.isArray(raw.series) ? raw.series : [])
    .filter((s) => s && typeof s === 'object')
    .slice(-POST21_LIMITS.series).map((s) => ({
      day: clamp21(Math.floor(num21(s.day)), 0, 365000),
      score: clamp21(num21(s.score), 0, 100),
      stage: clamp21(Math.floor(num21(s.stage)), 0, 6),
      productivity: clamp21(num21(s.productivity), 0, 100),
      efficiency: clamp21(num21(s.efficiency), 0, 100),
      dependence: clamp21(num21(s.dependence), 0, 100),
      tension: clamp21(num21(s.tension), 0, 100),
    }));
  pp.nextStageCheckDay = clamp21(Math.floor(num21(raw.nextStageCheckDay)), 0, 365000);
  pp.lastAt = num21(raw.lastAt, clock);
  pp._v21 = 1;
  state.postplanetary = pp;
  return pp;
}
function record21(pp, category, title, body) {
  pp.history.push({ day: pp.day, category,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (pp.history.length > POST21_LIMITS.history) {
    pp.history = pp.history.slice(-POST21_LIMITS.history);
  }
}
function spend21(state, amount, desc, now) {
  const cost = Math.round(amount);
  if (cost <= 0) return { ok: true, cost: 0 };
  if (state.coins < cost) {
    return { ok: false,
      error: `Moedas insuficientes (precisa 🪙 ${cost.toLocaleString('pt-BR')}).` };
  }
  state.coins -= cost;
  addLedger(state, 'postplanetary', desc, -cost, 0, now);
  return { ok: true, cost };
}
function payMaterials21(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [key, qty] of Object.entries(materials || {})) {
    if ((co.resources[key] || 0) < qty) {
      const label = cosmosResource(key) ? cosmosResource(key).name : key;
      return { ok: false,
        error: `Material insuficiente: ${label} (precisa ${qty}, tem ${Math.floor(co.resources[key] || 0)}). Converta na aba Cósmico.` };
    }
  }
  for (const [key, qty] of Object.entries(materials || {})) {
    co.resources[key] -= qty;
  }
  return { ok: true };
}
function refundMaterials21(state, materials) {
  const co = ensureCosmos(state, state.lastTick || 0);
  for (const [key, qty] of Object.entries(materials || {})) {
    co.resources[key] = Math.min(1e7, (co.resources[key] || 0) + qty);
  }
}

// ---------- capacidades reais e estágio ----------
function rawCapacities21(state, now) {
  ensureWorld(state, now);
  const sp = ensureSpace(state, now);
  const co = ensureCosmos(state, now);
  const ex = ensureExpansion(state, now);
  const cls = civilizationClassification(state, now);
  const bal = energyBalance(state, co);
  const builtTotal = Object.values(co.built).reduce((a, v) => a + v, 0);
  const habitats = (co.built.anel_orbital || 0)
    + (co.built.cidade_orbital || 0) + (co.built.habitat_artificial || 0)
    + (co.built.estacao_gigante || 0);
  const systemsExplored = Object.values(co.systems)
    .filter((s) => s.explored).length;
  const routesTotal = sp.routes.length + co.interstellarRoutes.length
    + ex.routes.length;
  const futureIdx = (state.future && state.future.indices) || {};
  const automationIdx = clamp21(num21(futureIdx.automation, 12), 0, 100);
  const roboticsIdx = clamp21(num21(futureIdx.robotics, 12), 0, 100);
  const aiIdx = clamp21(num21(futureIdx.ai, 12), 0, 100);
  const society = cosmosSociety(state, now);
  const originPop = Math.max(0, num21(state.population));
  const offWorldPop = society.population + habitats * 25000;
  const distributedShare = (originPop + offWorldPop) > 0
    ? offWorldPop / (originPop + offWorldPop) : 0;
  const capacities = {
    mundos: round21(clamp21(sp.colonies.length * 9
      + co.distantColonies.length * 13 + systemsExplored * 5
      + ex.territories.length * 4, 0, 100)),
    megaconstrucoes: round21(clamp21(builtTotal * 13
      + co.megaprojects.length * 3, 0, 100)),
    rede: round21(clamp21(ex.hubs.length * 9 + routesTotal * 4
      + co.agreements.length * 2, 0, 100)),
    energia: round21(clamp21(logScale21(bal.production, 1200) * 0.85
      + Object.values(co.energySources).reduce((a, v) => a + v, 0) * 1.2,
    0, 100)),
    automacao: round21(clamp21(automationIdx * 0.4 + roboticsIdx * 0.3
      + aiIdx * 0.3 + (co.automation.enabled ? 8 : 0), 0, 100)),
    sociedade: round21(clamp21(distributedShare * 160
      + society.diversity * 5 + society.education * 0.25, 0, 100)),
    ciencia: round21(clamp21((state.world.science.done || []).length * 2
      + co.discoveries.done.length * 6 + ex.discoveries.length * 3
      + logScale21(state.world.science.totalEarned || 0, 30000) * 0.3,
    0, 100)),
  };
  return { capacities, cls, bal, sp, co, ex, builtTotal, habitats,
    systemsExplored, routesTotal, society, originPop, offWorldPop,
    distributedShare, automationIdx, roboticsIdx, aiIdx };
}
function stageRequirements21(raw) {
  return { classIndex: raw.cls.index,
    colonies: raw.sp.colonies.length + raw.co.distantColonies.length,
    distantColonies: raw.co.distantColonies.length,
    systems: raw.systemsExplored, habitats: raw.habitats,
    routes: raw.routesTotal, megastructures: raw.builtTotal,
    energyProduction: Math.round(raw.bal.production),
    hubs: raw.ex.hubs.length, expansionRoutes: raw.ex.routes.length,
    discoveries: raw.ex.discoveries.length };
}
export function postPlanetaryStage(state, now) {
  const raw = rawCapacities21(state, now);
  const have = stageRequirements21(raw);
  let score = Object.entries(POST21_CAPACITY_WEIGHTS)
    .reduce((s, [k, w]) => s + raw.capacities[k] * w / 100, 0);
  // Tetos por marcos reais (transparentes): sem presença fora da origem
  // não há sociedade pós-planetária, por maior que seja a nota.
  const caps = [];
  if (!have.colonies) {
    score = Math.min(score, 29);
    caps.push('Sem colônia fora da origem, teto pré-pós-planetária.');
  }
  if (!have.distantColonies) {
    score = Math.min(score, 44);
    caps.push('Sem colônia interestelar, teto multiplanetária distribuída.');
  }
  if (!have.habitats) {
    score = Math.min(score, 57);
    caps.push('Sem habitat/cidade orbital concluída, teto pós-planetária inicial.');
  }
  if (have.megastructures < 3) {
    score = Math.min(score, 69);
    caps.push('Menos de 3 megaconstruções, teto pós-planetária.');
  }
  score = round21(score);
  let index = 0;
  for (const stage of POST21_STAGES) {
    if (stage.index === 0) continue;
    const reqOk = Object.entries(stage.req)
      .every(([k, v]) => (have[k] || 0) >= v);
    if (score >= stage.minScore && reqOk) index = stage.index;
  }
  const next = POST21_STAGES[index + 1] || null;
  const missing = next ? Object.entries(next.req)
    .filter(([k, v]) => (have[k] || 0) < v)
    .map(([k, v]) => ({ key: k, need: v, have: have[k] || 0 })) : [];
  return { score, index, current: POST21_STAGES[index], next, missing,
    scoreMissing: next ? Math.max(0, round21(next.minScore - score)) : 0,
    capacities: raw.capacities, weights: POST21_CAPACITY_WEIGHTS,
    capacityLabels: POST21_CAPACITY_LABELS, caps, have,
    classification: raw.cls,
    formula: 'Nota = média ponderada de 7 capacidades reais (mundos 20%, '
      + 'megaconstruções/rede/energia/automação 15% cada, sociedade/'
      + 'ciência 10% cada), com tetos por marcos reais; cada estágio '
      + 'também exige marcos mínimos (colônias, sistemas, habitats, '
      + 'megaconstruções, energia, hubs/rotas/descobertas).' };
}
function requireStage21(state, stageMin, now) {
  const stage = postPlanetaryStage(state, now);
  if (stage.index < stageMin) {
    return { ok: false, stage,
      error: `Requer ${POST21_STAGES[stageMin].name} (você: ${stage.current.name}, ${stage.score} pts). ${stage.caps.join(' ')}` };
  }
  return { ok: true, stage, pp: ensurePostPlanetary(state, now) };
}

// ---------- nós da sociedade distribuída ----------
function cultureOf21(pp, nodeId, distance) {
  if (!pp.culture[nodeId]) {
    pp.culture[nodeId] = {
      divergence: round21(clamp21(12 + distance * 0.55
        + hash21(`div:${nodeId}`) * 14, 0, 100)),
      integration: round21(clamp21(46 - distance * 0.22
        + hash21(`int:${nodeId}`) * 12, 0, 100)),
      heritage: 0, boostUntilDay: 0,
    };
  }
  return pp.culture[nodeId];
}
function cultureTraits21(nodeId, cultureLabel) {
  const pick = (kind) => CULTURE_TRAITS21[kind][
    Math.floor(hash21(`${kind}:${nodeId}:${cultureLabel || ''}`)
      * CULTURE_TRAITS21[kind].length)];
  return { tradicao: pick('tradicao'), arquitetura: pick('arquitetura'),
    arte: pick('arte'), filosofia: pick('filosofia') };
}
export function postPlanetaryNodes(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const raw = rawCapacities21(state, now);
  const { sp, co, ex } = raw;
  const commLevel = ex.hubs.filter((h) => h.kind === 'comunicacao')
    .reduce((s, h) => s + h.level, 0)
    + Math.floor(((sp.satellites && sp.satellites.comunicacao) || 0) / 3)
    + (co.discoveries.done.includes('computacao_avancada') ? 2 : 0);
  const institutionLevel = (nodeId, kind) => pp.institutions
    .filter((i) => i.nodeId === nodeId && (!kind || i.kind === kind))
    .reduce((s, i) => s + i.level, 0);
  const nodes = [];
  const push = (node) => {
    const latency = round21(clamp21(node.distance
      * Math.max(0.25, 1 - commLevel * 0.09), 0, 200));
    const supply = clamp21(node.supplyRoutes * 14
      + institutionLevel(node.id) * 4, 0, 60);
    const selfSufficiency = node.kind === 'origem' ? 100
      : round21(clamp21(node.baseSelf + node.autonomy * 0.22 + supply
        + raw.capacities.automacao * 0.08
        + raw.capacities.energia * 0.06 - latency * 0.12, 2, 97));
    const culture = cultureOf21(pp, node.id, node.distance);
    const integration = round21(clamp21(culture.integration
      + institutionLevel(node.id, 'rede_cultural') * 7
      + (culture.boostUntilDay > pp.day ? 10 : 0), 0, 100));
    const tension = node.kind === 'origem' ? 0
      : round21(clamp21(culture.divergence - integration * 0.72
        + latency * 0.08 - culture.heritage * 3, 0, 100));
    nodes.push({ ...node, pop: Math.round(node.pop), latency,
      commLevel, selfSufficiency,
      originDependence: round21(100 - selfSufficiency),
      institutions: institutionLevel(node.id),
      culture: { label: node.cultureLabel || 'origem compartilhada',
        divergence: round21(culture.divergence), integration, tension,
        heritage: culture.heritage,
        traits: cultureTraits21(node.id, node.cultureLabel) },
      adminEfficiency: round21(clamp21(92 - latency * 0.45
        + institutionLevel(node.id, 'representacao') * 6
        + institutionLevel(node.id, 'supraterritorial') * 5, 15, 100)),
    });
  };
  push({ id: 'origem', kind: 'origem', name: `🏠 ${state.cityName || 'Origem'}`,
    pop: raw.originPop, distance: 0, autonomy: 100,
    satisfaction: 65, education: 60, inequality: 40, baseSelf: 100,
    supplyRoutes: routesTotalSafe(sp, co, ex), cultureLabel: 'origem' });
  for (const c of sp.colonies) {
    const dest = spaceDestination(c.destId);
    const capFactor = c.pop > 0 ? clamp21(
      (Math.min(c.foodCap, c.waterCap, c.energyCap) / Math.max(1, c.pop)) * 60,
      0, 42) : 20;
    push({ id: `espaco:${c.id}`, kind: 'colonia_planetaria',
      name: `${dest ? dest.emoji : '🪐'} ${c.name}`,
      pop: c.pop, distance: (dest ? dest.distance : 5) * 4,
      autonomy: c.autonomy, satisfaction: c.satisfaction,
      education: c.education, inequality: c.inequality,
      baseSelf: 14 + capFactor + c.adminLevel * 2,
      supplyRoutes: sp.routes.filter((r) => r.from === c.id
        || r.to === c.id).length,
      cultureLabel: c.spec });
  }
  const habitatDefs = [
    ['anel_orbital', '💫 Anel orbital', 20000],
    ['cidade_orbital', '🌆 Cidade orbital', 50000],
    ['habitat_artificial', '🏝️ Habitat artificial', 30000],
    ['estacao_gigante', '🛰️ Estação espacial gigante', 8000],
  ];
  for (const [id, name, popEach] of habitatDefs) {
    const count = co.built[id] || 0;
    if (!count) continue;
    push({ id: `habitat:${id}`, kind: 'habitat_artificial',
      name: `${name}${count > 1 ? ` ×${count}` : ''}`,
      pop: popEach * count, distance: 6, autonomy: 62,
      satisfaction: 68, education: 70, inequality: 38, baseSelf: 46,
      supplyRoutes: 2 + ex.hubs.length,
      cultureLabel: 'habitat artificial',
      note: 'População habitada estimada pela capacidade construída (declarado).' });
  }
  for (const c of co.distantColonies) {
    const sys = starSystem(c.systemId);
    const region = ex.territories.find((t) => t.colonyId === c.id);
    push({ id: `distante:${c.id}`, kind: region ? 'territorio' : 'colonia_autonoma',
      name: `${sys ? sys.name.split(' ')[0] : '🌌'} ${c.name}`,
      pop: c.pop, distance: sys ? sys.distance : 60,
      autonomy: c.autonomy, satisfaction: c.satisfaction,
      education: c.education, inequality: c.inequality,
      baseSelf: 10 + clamp21((sys ? sys.habitability : 40) * 0.32, 0, 32)
        + clamp21(c.stock / 40, 0, 16),
      supplyRoutes: co.interstellarRoutes
        .filter((r) => r.colonyId === c.id).length
        + (region ? ex.routes.filter((r) => r.from === region.regionId
          || r.to === region.regionId).length : 0),
      cultureLabel: c.culture });
  }
  return nodes.slice(0, POST21_LIMITS.nodes);
}
function routesTotalSafe(sp, co, ex) {
  return sp.routes.length + co.interstellarRoutes.length + ex.routes.length;
}
export function postPlanetarySociety(state, now, nodesOpt) {
  const nodes = nodesOpt || postPlanetaryNodes(state, now);
  const totalPop = nodes.reduce((s, n) => s + n.pop, 0);
  const offWorld = nodes.filter((n) => n.kind !== 'origem');
  const offPop = offWorld.reduce((s, n) => s + n.pop, 0);
  const wavg = (list, key) => {
    const pop = list.reduce((s, n) => s + n.pop, 0);
    return pop > 0 ? round21(list.reduce((s, n) => s + n[key] * n.pop, 0)
      / pop) : 0;
  };
  return { nodes: nodes.length, totalPopulation: totalPop,
    offWorldPopulation: offPop,
    distributedSharePct: totalPop > 0
      ? round21(offPop / totalPop * 100) : 0,
    selfSufficiency: wavg(offWorld, 'selfSufficiency'),
    originDependence: offWorld.length
      ? round21(100 - wavg(offWorld, 'selfSufficiency')) : 100,
    satisfaction: wavg(nodes, 'satisfaction'),
    education: wavg(nodes, 'education'),
    inequality: wavg(nodes, 'inequality'),
    culturalTension: offWorld.length ? round21(offWorld
      .reduce((s, n) => s + n.culture.tension, 0) / offWorld.length) : 0,
    avgLatency: offWorld.length ? round21(offWorld
      .reduce((s, n) => s + n.latency, 0) / offWorld.length) : 0,
    identities: [...new Set(offWorld.map((n) => n.culture.label))].length,
    note: 'Dependência da origem cai com autonomia, rotas de '
      + 'abastecimento, instituições, automação e energia reais; '
      + 'distância/comunicação afetam latência, eficiência '
      + 'administrativa e tensão cultural.' };
}

// ---------- economia avançada (indicadores) ----------
export function postPlanetaryEconomy(state, now, nodesOpt) {
  const pp = ensurePostPlanetary(state, now);
  const raw = rawCapacities21(state, now);
  const nodes = nodesOpt || postPlanetaryNodes(state, now);
  const stage = postPlanetaryStage(state, now);
  const productivity = round21(clamp21(28 + raw.capacities.automacao * 0.42
    + raw.capacities.energia * 0.16 + raw.capacities.ciencia * 0.14
    + stage.index * 3, 0, 100));
  const efficiency = round21(clamp21(30 + raw.capacities.rede * 0.3
    + raw.capacities.automacao * 0.25
    + (100 - postPlanetarySociety(state, now, nodes).originDependence) * 0.15
    - Math.max(0, nodes.length - 6) * 1.5, 0, 100));
  const activeInvestments = pp.investments
    .filter((i) => i.status === 'active');
  return { productivity, efficiency,
    automatedSharePct: round21(clamp21(raw.capacities.automacao * 0.9, 0, 95)),
    habitatProduction: Math.round(nodes
      .filter((n) => n.kind === 'habitat_artificial')
      .reduce((s, n) => s + n.pop, 0) / 1000 * productivity / 10),
    rareResources: Math.floor((raw.co.resources.minerais_raros || 0)
      + (raw.co.resources.cientificos || 0)),
    scientificServices: pp.institutions
      .filter((i) => i.kind === 'instituto_cientifico')
      .reduce((s, i) => s + i.level, 0),
    energyProduction: Math.round(raw.bal.production),
    energyBalance: Math.round(raw.bal.production - raw.bal.losses
      - raw.bal.consumption),
    highTechTrade: Math.round(raw.co.counters.tradeVolume
      + raw.ex.finance.routeRevenue),
    activeInvestments: activeInvestments.length,
    investedPrincipal: Math.round(activeInvestments
      .reduce((s, i) => s + i.principal, 0)),
    finance: { ...pp.finance },
    note: 'Conservação: produção consome energéticos/componentes reais; '
      + 'valor de saída é menor que o de entrada + trabalho (perda de '
      + 'processo declarada) e retornos de investimento têm teto — '
      + 'sem inflação descontrolada.' };
}

// ---------- desafios avançados ----------
export function postPlanetaryChallenges(state, now, nodesOpt) {
  const pp = ensurePostPlanetary(state, now);
  const raw = rawCapacities21(state, now);
  const nodes = nodesOpt || postPlanetaryNodes(state, now);
  const society = postPlanetarySociety(state, now, nodes);
  const offWorld = nodes.filter((n) => n.kind !== 'origem');
  const satisfactions = nodes.map((n) => n.satisfaction);
  const satisfactionGap = satisfactions.length > 1
    ? Math.max(...satisfactions) - Math.min(...satisfactions) : 0;
  const adminCapacity = 6 + (state.managers || []).length * 2
    + pp.institutions.filter((i) => i.kind === 'representacao'
      || i.kind === 'supraterritorial').reduce((s, i) => s + i.level * 3, 0)
    + pp.regions.length * 4;
  const adminLoad = nodes.length * 2 + pp.institutions.length
    + pp.regions.length * 2 + society.avgLatency * 0.12;
  const popShares = nodes.map((n) => (society.totalPopulation > 0
    ? n.pop / society.totalPopulation : 0));
  const concentration = popShares.length
    ? Math.max(...popShares) * 100 : 100;
  const tension = offWorld.length ? round21(offWorld
    .reduce((s, n) => s + n.culture.tension, 0) / offWorld.length) : 0;
  const base = {
    complexidade_administrativa: clamp21(18 + adminLoad * 2.1
      - adminCapacity * 1.6, 0, 100),
    dependencia_tecnologica: clamp21(raw.capacities.automacao * 0.72
      - society.education * 0.32 + 14, 0, 100),
    desigualdade_regional: clamp21(satisfactionGap * 1.5
      + society.inequality * 0.55 - 8, 0, 100),
    concentracao_economica: clamp21(concentration * 0.82
      + pp.investments.filter((i) => i.status === 'active').length * 2
      - pp.regions.length * 4, 0, 100),
    seguranca_infraestrutura: clamp21(16 + raw.builtTotal * 6
      + raw.ex.hubs.length * 4
      - (raw.co.automation.enabled ? 12 : 0)
      - pp.institutions.length * 1.2, 0, 100),
    sustentabilidade: clamp21(52 - raw.capacities.energia * 0.34
      + raw.capacities.automacao * 0.22
      - ((state.future && state.future.indices
        && state.future.indices.circularity) || 12) * 0.3, 0, 100),
    integracao_cultural: clamp21(tension * 1.15 + society.avgLatency * 0.1,
      0, 100),
  };
  const causes = {
    complexidade_administrativa: `Carga ${round21(adminLoad)} vs capacidade ${adminCapacity} (${nodes.length} nós, ${pp.institutions.length} instituições, latência média ${society.avgLatency}).`,
    dependencia_tecnologica: `Automação ${raw.capacities.automacao}/100 vs educação média ${society.education}/100.`,
    desigualdade_regional: `Diferença de satisfação entre nós ${round21(satisfactionGap)} pts; desigualdade média ${society.inequality}/100.`,
    concentracao_economica: `Maior nó concentra ${round21(concentration)}% da população; ${pp.regions.length} governo(s) regional(is) diversificam.`,
    seguranca_infraestrutura: `${raw.builtTotal} megaconstruções e ${raw.ex.hubs.length} hubs para manter; automação de manutenção ${raw.co.automation.enabled ? 'ligada' : 'desligada'}.`,
    sustentabilidade: `Energia ${raw.capacities.energia}/100 e automação ${raw.capacities.automacao}/100 pressionam consumo/reciclagem.`,
    integracao_cultural: `Tensão cultural média ${tension}/100 com latência média ${society.avgLatency}.`,
  };
  return Object.entries(POST21_CHALLENGES).map(([id, def]) => {
    const mod = pp.challengeMods[id];
    const active = mod && mod.untilDay > pp.day;
    const value = round21(clamp21(base[id]
      - (active ? mod.reduction : 0), 0, 100));
    return { id, name: def.name, desc: def.desc, value,
      level: value >= 70 ? 'alto' : value >= 45 ? 'moderado' : 'controlado',
      cause: causes[id],
      activeResponse: active ? { response: mod.response,
        reduction: mod.reduction, untilDay: mod.untilDay,
        tradeoff: mod.tradeoff } : null,
      responses: Object.entries(def.responses).map(([rid, r]) => ({
        id: rid, ...r })) };
  });
}
export function respondPostChallenge(state, challengeId, responseId, now) {
  const gate = requireStage21(state, 1, now);
  if (!gate.ok) return gate;
  const def = POST21_CHALLENGES[challengeId];
  const response = def && def.responses[responseId];
  if (!response) return { ok: false, error: 'Desafio ou resposta desconhecida.' };
  const pp = gate.pp;
  const current = postPlanetaryChallenges(state, now)
    .find((c) => c.id === challengeId);
  if (current.activeResponse) {
    return { ok: false,
      error: 'Já há resposta ativa para este desafio; aguarde o período ou trate outro desafio.' };
  }
  const spent = spend21(state, response.coins,
    `Desafio pós-planetário: ${response.name}`, now);
  if (!spent.ok) return spent;
  pp.challengeMods[challengeId] = { reduction: response.reduction,
    untilDay: pp.day + response.days, response: responseId,
    tradeoff: response.tradeoff };
  pp.responses[challengeId] = (pp.responses[challengeId] || 0) + 1;
  pp.counters.challengeResponses += 1;
  pp.finance.costs += spent.cost;
  record21(pp, 'desafio', `${def.name}: ${response.name}`,
    `Indicador ${current.value}/100 → −${response.reduction} por ${response.days} dias. Trade-off: ${response.tradeoff}`);
  return { ok: true, challenge: def.name, response: response.name,
    cost: spent.cost, tradeoff: response.tradeoff,
    note: 'Efeito limitado e temporário, sem punição desproporcional.' };
}

// ---------- instituições, cultura, investimentos ----------
export function buildPostInstitution(state, kind, nodeId, now) {
  const def = POST21_INSTITUTIONS[kind];
  if (!def) return { ok: false, error: 'Instituição desconhecida.' };
  const gate = requireStage21(state, def.stageMin, now);
  if (!gate.ok) return gate;
  const pp = gate.pp;
  const node = postPlanetaryNodes(state, now).find((n) => n.id === nodeId);
  if (!node) return { ok: false, error: 'Nó desconhecido (origem, colônia, habitat ou território).' };
  const existing = pp.institutions
    .find((i) => i.kind === kind && i.nodeId === nodeId);
  if (existing && existing.level >= POST21_LIMITS.institutionLevel) {
    return { ok: false, error: 'Instituição já no nível máximo neste nó.' };
  }
  if (!existing && pp.institutions.length >= POST21_LIMITS.institutions) {
    return { ok: false, error: 'Limite de instituições atingido (administração).' };
  }
  const level = existing ? existing.level + 1 : 1;
  const materials = Object.fromEntries(Object.entries(def.materials)
    .map(([k, v]) => [k, v * level]));
  const paid = payMaterials21(state, materials);
  if (!paid.ok) return paid;
  const spent = spend21(state, def.coins * level,
    `Instituição: ${def.name} em ${node.name}`, now);
  if (!spent.ok) { refundMaterials21(state, materials); return spent; }
  if (existing) existing.level = level;
  else {
    pp.institutions.push({ id: `inst-${kind}-${nodeId}`.slice(0, 70),
      kind, nodeId, level, builtDay: pp.day });
  }
  pp.counters.institutions += 1;
  pp.finance.costs += spent.cost;
  record21(pp, 'instituicao', `${def.name} nível ${level} em ${node.name}`,
    `${def.effect} Distância/latência do nó: ${node.latency} (eficácia administrativa ${node.adminEfficiency}%).`);
  return { ok: true, institution: existing || pp.institutions.at(-1),
    cost: spent.cost, node: node.name };
}
export function cultureActionPost(state, actionId, nodeId, now) {
  const def = POST21_CULTURE_ACTIONS[actionId];
  if (!def) return { ok: false, error: 'Ação cultural desconhecida.' };
  const gate = requireStage21(state, 1, now);
  if (!gate.ok) return gate;
  const pp = gate.pp;
  const node = postPlanetaryNodes(state, now).find((n) => n.id === nodeId);
  if (!node || node.kind === 'origem') {
    return { ok: false, error: 'Escolha um nó fora da origem (colônia, habitat ou território).' };
  }
  const spent = spend21(state, def.coins,
    `Cultura pós-planetária: ${def.name} em ${node.name}`, now);
  if (!spent.ok) return spent;
  const culture = cultureOf21(pp, nodeId, node.distance);
  if (actionId === 'patrimonio') {
    culture.heritage = Math.min(10, culture.heritage + 1);
    culture.integration = clamp21(culture.integration + 4, 0, 100);
  } else {
    culture.integration = clamp21(culture.integration
      + (actionId === 'festival' ? 8 : actionId === 'intercambio' ? 10 : 7),
    0, 100);
    culture.boostUntilDay = Math.max(culture.boostUntilDay,
      pp.day + def.days);
  }
  pp.counters.cultureActions += 1;
  pp.finance.costs += spent.cost;
  record21(pp, 'cultura', `${def.name} em ${node.name}`,
    `${def.desc} Identidade local: ${node.culture.traits.tradicao}; ${node.culture.traits.arquitetura}.`);
  return { ok: true, action: def.name, node: node.name, cost: spent.cost };
}
export function investPost(state, kind, coins, nodeId = 'origem', now) {
  const def = POST21_INVESTMENTS[kind];
  if (!def) return { ok: false, error: 'Investimento desconhecido.' };
  const gate = requireStage21(state, def.stageMin, now);
  if (!gate.ok) return gate;
  const pp = gate.pp;
  const principal = Math.round(num21(coins));
  const cap = gate.stage.index >= 5 ? 20000000 : 8000000;
  if (principal < def.minCoins) {
    return { ok: false,
      error: `Investimento mínimo 🪙 ${def.minCoins.toLocaleString('pt-BR')}.` };
  }
  if (principal > cap) {
    return { ok: false,
      error: `Teto por investimento neste estágio: 🪙 ${cap.toLocaleString('pt-BR')} (sem concentração descontrolada).` };
  }
  if (pp.investments.filter((i) => i.status === 'active').length
    >= POST21_LIMITS.investmentsActive) {
    return { ok: false, error: 'Limite de investimentos ativos atingido.' };
  }
  const node = postPlanetaryNodes(state, now).find((n) => n.id === nodeId);
  if (!node) return { ok: false, error: 'Nó desconhecido.' };
  const spent = spend21(state, principal,
    `Investimento interestelar: ${def.name}`, now);
  if (!spent.ok) return spent;
  const investment = { id: `inv21-${kind}-${pp.day}-${pp.counters.investments}`,
    kind, nodeId, principal, startedDay: pp.day,
    maturesDay: pp.day + def.days, status: 'active', payout: 0 };
  pp.investments.push(investment);
  pp.counters.investments += 1;
  pp.finance.investmentsIn += principal;
  record21(pp, 'investimento', `${def.name} em ${node.name}`,
    `Principal 🪙 ${principal.toLocaleString('pt-BR')}, maturidade em ${def.days} dias, retorno com teto de ${def.returnPct}%.`);
  return { ok: true, investment, cost: principal,
    note: 'Retorno com teto e prazo; cancelar devolve 90% (custo administrativo declarado).' };
}
export function cancelPostInvestment(state, investmentId, now) {
  const pp = ensurePostPlanetary(state, now);
  const investment = pp.investments.find((i) => i.id === investmentId
    && i.status === 'active');
  if (!investment) return { ok: false, error: 'Investimento ativo não encontrado.' };
  const refund = Math.floor(investment.principal * 0.9);
  investment.status = 'cancelled';
  investment.payout = refund;
  state.coins += refund;
  addLedger(state, 'postplanetary',
    'Cancelamento de investimento interestelar (90%)', refund, 0, now);
  pp.finance.investmentsOut += refund;
  record21(pp, 'investimento', 'Investimento cancelado',
    `Reembolso de 90%: 🪙 ${refund.toLocaleString('pt-BR')} (10% de custo administrativo declarado).`);
  return { ok: true, refund };
}

// ---------- governos regionais e delegação ----------
export function createPostRegion(state, opts = {}, now) {
  const gate = requireStage21(state, 2, now);
  if (!gate.ok) return gate;
  const pp = gate.pp;
  if (pp.regions.length >= POST21_LIMITS.regions) {
    return { ok: false, error: 'Limite de governos regionais atingido.' };
  }
  const nodes = postPlanetaryNodes(state, now);
  const nodeIds = [...new Set((Array.isArray(opts.nodeIds)
    ? opts.nodeIds : []).map(String))]
    .filter((id) => nodes.some((n) => n.id === id));
  if (!nodeIds.length) {
    return { ok: false, error: 'Escolha ao menos um nó real para a região.' };
  }
  const already = pp.regions.find((r) => r.nodeIds
    .some((id) => nodeIds.includes(id)));
  if (already) {
    return { ok: false,
      error: `Nó já pertence ao governo regional ${already.name}; descentralização sem sobreposição.` };
  }
  const name = String(opts.name || `Região ${pp.regions.length + 1}`)
    .trim().slice(0, 48) || `Região ${pp.regions.length + 1}`;
  const spent = spend21(state, 200000,
    `Governo regional: ${name}`, now);
  if (!spent.ok) return spent;
  const region = { id: `regiao21-${pp.day}-${pp.counters.regions}`,
    name, nodeIds,
    budgetShare: clamp21(num21(opts.budgetShare, 15), 1, 60),
    policy: POST21_REGION_POLICIES[opts.policy] ? opts.policy : 'equilibrio',
    specialty: POST21_SPECIALTIES[opts.specialty]
      ? opts.specialty : 'administracao',
    delegateEnabled: false, delegateLimit: 50000,
    delegateSpentWindow: { month: -1, spent: 0 },
    audit: [{ day: pp.day, cost: spent.cost,
      text: `Governo regional criado com ${nodeIds.length} nó(s); política ${POST21_REGION_POLICIES[opts.policy] ? opts.policy : 'equilibrio'}.` }],
    createdDay: pp.day };
  pp.regions.push(region);
  normalizeRegionBudgets21(pp);
  pp.counters.regions += 1;
  pp.finance.costs += spent.cost;
  record21(pp, 'governo', `Governo regional: ${name}`,
    `${nodeIds.length} nó(s), orçamento ${region.budgetShare}% do orçamento pós-planetário, gestor especializado em ${POST21_SPECIALTIES[region.specialty]}.`);
  return { ok: true, region, cost: spent.cost };
}
function normalizeRegionBudgets21(pp) {
  const sum = pp.regions.reduce((s, r) => s + r.budgetShare, 0);
  if (sum <= 0) return;
  for (const r of pp.regions) {
    r.budgetShare = round21(r.budgetShare / sum * 100);
  }
}
export function updatePostRegion(state, regionId, patch = {}, now) {
  const gate = requireStage21(state, 2, now);
  if (!gate.ok) return gate;
  const pp = gate.pp;
  const region = pp.regions.find((r) => r.id === regionId);
  if (!region) return { ok: false, error: 'Governo regional não encontrado.' };
  if (patch.policy != null) {
    if (!POST21_REGION_POLICIES[patch.policy]) {
      return { ok: false, error: 'Política regional desconhecida.' };
    }
    region.policy = patch.policy;
  }
  if (patch.specialty != null) {
    if (!POST21_SPECIALTIES[patch.specialty]) {
      return { ok: false, error: 'Especialidade desconhecida.' };
    }
    region.specialty = patch.specialty;
  }
  if (patch.budgetShare != null) {
    region.budgetShare = clamp21(num21(patch.budgetShare), 1, 80);
    normalizeRegionBudgets21(pp);
  }
  if (patch.delegateEnabled != null) {
    if (patch.delegateEnabled && gate.stage.index < 3) {
      return { ok: false,
        error: `Delegação regional abre em ${POST21_STAGES[3].name}.` };
    }
    region.delegateEnabled = !!patch.delegateEnabled;
  }
  if (patch.delegateLimit != null) {
    region.delegateLimit = clamp21(num21(patch.delegateLimit), 0, 2000000);
  }
  region.audit.push({ day: pp.day, cost: 0,
    text: `Configuração atualizada pelo jogador: política ${region.policy}, orçamento ${region.budgetShare}%, delegação ${region.delegateEnabled ? `ligada (teto mensal 🪙 ${region.delegateLimit.toLocaleString('pt-BR')})` : 'desligada'}.` });
  if (region.audit.length > POST21_LIMITS.audit) {
    region.audit = region.audit.slice(-POST21_LIMITS.audit);
  }
  return { ok: true, region };
}
export function postRegionIndicators(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const nodes = postPlanetaryNodes(state, now);
  return pp.regions.map((region) => {
    const members = nodes.filter((n) => region.nodeIds.includes(n.id));
    const pop = members.reduce((s, n) => s + n.pop, 0);
    const wavg = (key) => (pop > 0
      ? round21(members.reduce((s, n) => s + n[key] * n.pop, 0) / pop) : 0);
    return { ...region, nodes: members.map((n) => n.name),
      population: pop, satisfaction: wavg('satisfaction'),
      education: wavg('education'),
      selfSufficiency: wavg('selfSufficiency'),
      originDependence: round21(100 - wavg('selfSufficiency')),
      culturalTension: members.length ? round21(members
        .reduce((s, n) => s + n.culture.tension, 0) / members.length) : 0,
      avgLatency: members.length ? round21(members
        .reduce((s, n) => s + n.latency, 0) / members.length) : 0,
      policyName: POST21_REGION_POLICIES[region.policy].name,
      specialtyName: POST21_SPECIALTIES[region.specialty] };
  });
}
function runDelegation21(state, pp, now, lines) {
  const month = Math.floor(pp.day / 30);
  let actions = 0;
  for (const region of pp.regions) {
    if (!region.delegateEnabled || region.delegateLimit <= 0) continue;
    if (region.delegateSpentWindow.month !== month) {
      region.delegateSpentWindow = { month, spent: 0 };
    }
    const remaining = region.delegateLimit
      - region.delegateSpentWindow.spent;
    if (remaining <= 0) continue;
    const spend = Math.min(remaining, 40000,
      Math.max(0, state.coins - pp.ai.reserveCoins));
    if (spend < 5000) continue;
    const paid = spend21(state, spend,
      `Delegação regional: ${region.name}`, now);
    if (!paid.ok) continue;
    region.delegateSpentWindow.spent += paid.cost;
    pp.finance.delegated += paid.cost;
    pp.finance.costs += paid.cost;
    pp.counters.delegations += 1;
    // Efeito operacional limitado: integração cultural dos nós da região.
    for (const nodeId of region.nodeIds) {
      const culture = cultureOf21(pp, nodeId, 30);
      culture.integration = clamp21(culture.integration + 1.5, 0, 100);
    }
    region.audit.push({ day: pp.day, cost: paid.cost,
      text: `Delegação executou manutenção/integração operacional (política ${region.policy}) dentro do teto mensal; estratégia não foi alterada.` });
    if (region.audit.length > POST21_LIMITS.audit) {
      region.audit = region.audit.slice(-POST21_LIMITS.audit);
    }
    actions += 1;
    lines.push(`🏛️ Delegação de ${region.name}: 🪙 ${paid.cost.toLocaleString('pt-BR')} em operação auditada.`);
  }
  return actions;
}

// ---------- IA civilizacional ----------
export function setPostPlanetaryAi(state, patch = {}, now) {
  const pp = ensurePostPlanetary(state, now);
  const stage = postPlanetaryStage(state, now);
  if (patch.model != null) {
    const model = POST21_AI_MODELS[patch.model];
    if (!model) return { ok: false, error: 'Modelo de IA desconhecido.' };
    if (stage.index < model.stageMin) {
      return { ok: false,
        error: `Modelo ${model.name} abre em ${POST21_STAGES[model.stageMin].name} (você: ${stage.current.name}).` };
    }
    pp.ai.model = patch.model;
  }
  if (patch.enabled != null) {
    if (patch.enabled && stage.index < 1) {
      return { ok: false,
        error: `IA civilizacional abre em ${POST21_STAGES[1].name}.` };
    }
    pp.ai.enabled = !!patch.enabled;
  }
  if (patch.dailyCap != null) {
    pp.ai.dailyCap = clamp21(num21(patch.dailyCap), 0, 5000000);
  }
  if (patch.reserveCoins != null) {
    pp.ai.reserveCoins = clamp21(num21(patch.reserveCoins), 0, 1e9);
  }
  if (patch.domains && typeof patch.domains === 'object') {
    for (const id of Object.keys(POST21_AI_DOMAINS)) {
      if (patch.domains[id] != null) pp.ai.domains[id] = !!patch.domains[id];
    }
  }
  pp.ai.history.push({ day: pp.day, cost: 0,
    text: `IA ${pp.ai.enabled ? 'ligada' : 'desligada'} pelo jogador; modelo ${POST21_AI_MODELS[pp.ai.model].name}; teto diário 🪙 ${pp.ai.dailyCap.toLocaleString('pt-BR')}; reserva 🪙 ${pp.ai.reserveCoins.toLocaleString('pt-BR')}.` });
  if (pp.ai.history.length > POST21_LIMITS.audit) {
    pp.ai.history = pp.ai.history.slice(-POST21_LIMITS.audit);
  }
  return { ok: true, ai: pp.ai,
    note: 'IA nunca gasta gemas, nunca funda colônia/região, nunca muda política/estratégia e respeita teto diário + reserva. Desligar é imediato.' };
}
export function refreshPostRecommendations(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const stage = postPlanetaryStage(state, now);
  const recs = [];
  if (stage.index >= 1) {
    const challenges = postPlanetaryChallenges(state, now);
    const domainByChallenge = {
      complexidade_administrativa: 'governo',
      dependencia_tecnologica: 'educacao',
      desigualdade_regional: 'economia',
      concentracao_economica: 'economia',
      seguranca_infraestrutura: 'infraestrutura',
      sustentabilidade: 'producao',
      integracao_cultural: 'territorio',
    };
    for (const challenge of challenges
      .filter((c) => c.value >= 45 && !c.activeResponse)
      .sort((a, b) => b.value - a.value).slice(0, 3)) {
      const response = challenge.responses[0];
      recs.push({ id: `rec-desafio-${challenge.id}`,
        domain: domainByChallenge[challenge.id],
        title: `${challenge.name} em ${challenge.value}/100: ${response.name}`,
        cause: challenge.cause,
        expected: `Indicador −${response.reduction} por ${response.days} dias. Trade-off: ${response.tradeoff}`,
        cost: response.coins,
        action: { kind: 'challenge', target: challenge.id,
          sub: response.id },
        day: pp.day });
    }
    const nodes = postPlanetaryNodes(state, now)
      .filter((n) => n.kind !== 'origem');
    const dependent = [...nodes]
      .sort((a, b) => b.originDependence - a.originDependence)[0];
    if (dependent && dependent.originDependence >= 45) {
      recs.push({ id: `rec-dependencia-${dependent.id}`,
        domain: 'logistica',
        title: `${dependent.name} depende ${dependent.originDependence}% da origem`,
        cause: `Autossuficiência ${dependent.selfSufficiency}/100, latência ${dependent.latency}, ${dependent.institutions} instituição(ões) locais.`,
        expected: 'Comunidade interestelar local reduz dependência e tensão; rotas de abastecimento (Fase 20) também ajudam.',
        cost: POST21_INSTITUTIONS.comunidade.coins,
        action: { kind: 'institution', target: dependent.id,
          sub: 'comunidade' },
        day: pp.day });
    }
    const tense = [...nodes]
      .sort((a, b) => b.culture.tension - a.culture.tension)[0];
    if (tense && tense.culture.tension >= 35) {
      recs.push({ id: `rec-cultura-${tense.id}`, domain: 'territorio',
        title: `Tensão cultural em ${tense.name}: ${tense.culture.tension}/100`,
        cause: `Divergência ${tense.culture.divergence}/100 vs integração ${tense.culture.integration}/100 (identidade: ${tense.culture.traits.tradicao}).`,
        expected: 'Intercâmbio cultural aumenta integração sem apagar a identidade local.',
        cost: POST21_CULTURE_ACTIONS.intercambio.coins,
        action: { kind: 'culture', target: tense.id, sub: 'intercambio' },
        day: pp.day });
    }
    const economy = postPlanetaryEconomy(state, now);
    if (stage.index >= 2 && economy.activeInvestments === 0
      && state.coins > pp.ai.reserveCoins + 500000) {
      recs.push({ id: 'rec-investimento', domain: 'economia',
        title: 'Sem investimentos interestelares ativos',
        cause: `Produtividade ${economy.productivity}/100 e eficiência ${economy.efficiency}/100 com caixa acima da reserva.`,
        expected: 'Investimento em serviços científicos com retorno com teto e prazo declarado.',
        cost: 200000,
        action: { kind: 'investment', target: 'origem',
          sub: 'servicos_cientificos' },
        day: pp.day });
    }
    if (stage.index >= 2 && pp.regions.length === 0 && nodes.length >= 2) {
      recs.push({ id: 'rec-regiao', domain: 'governo',
        title: 'Civilização distribuída sem governo regional',
        cause: `${nodes.length} nós fora da origem administrados só pelo centro (latência média ${postPlanetarySociety(state, now).avgLatency}).`,
        expected: 'Governo regional descentraliza orçamento/política; você cria e define os limites.',
        cost: 200000,
        action: { kind: 'advice', target: '', sub: 'region' },
        day: pp.day });
    }
  }
  pp.recommendations = recs
    .filter((r) => pp.ai.domains[r.domain]
      && !(pp.dismissed[r.id] > pp.day - 90))
    .slice(0, POST21_LIMITS.recommendations);
  return pp.recommendations;
}
function executeRecommendation21(state, rec, now) {
  if (rec.action.kind === 'challenge') {
    return respondPostChallenge(state, rec.action.target,
      rec.action.sub, now);
  }
  if (rec.action.kind === 'institution') {
    return buildPostInstitution(state, rec.action.sub,
      rec.action.target, now);
  }
  if (rec.action.kind === 'culture') {
    return cultureActionPost(state, rec.action.sub,
      rec.action.target, now);
  }
  if (rec.action.kind === 'investment') {
    return investPost(state, rec.action.sub, rec.cost,
      rec.action.target, now);
  }
  return { ok: false,
    error: 'Recomendação estratégica: só você executa (a IA não decide estratégia).' };
}
export function acceptPostRecommendation(state, recId, now) {
  const pp = ensurePostPlanetary(state, now);
  refreshPostRecommendations(state, now);
  const rec = pp.recommendations.find((r) => r.id === recId);
  if (!rec) return { ok: false, error: 'Recomendação não encontrada ou já tratada.' };
  const result = executeRecommendation21(state, rec, now);
  if (!result.ok) return result;
  pp.counters.recommendationsAccepted += 1;
  pp.ai.history.push({ day: pp.day, cost: result.cost || rec.cost,
    text: `Recomendação aceita pelo jogador (${POST21_AI_DOMAINS[rec.domain]}): ${rec.title}` });
  if (pp.ai.history.length > POST21_LIMITS.audit) {
    pp.ai.history = pp.ai.history.slice(-POST21_LIMITS.audit);
  }
  refreshPostRecommendations(state, now);
  return { ok: true, recommendation: rec, result };
}
export function dismissPostRecommendation(state, recId, now) {
  const pp = ensurePostPlanetary(state, now);
  pp.dismissed[String(recId).slice(0, 70)] = pp.day;
  pp.counters.recommendationsDismissed += 1;
  refreshPostRecommendations(state, now);
  return { ok: true, note: 'Recomendação dispensada por 90 dias simulados.' };
}
export function runPostAutomation(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const lines = [];
  if (!pp.ai.enabled) return { ok: true, actions: 0, lines,
    note: 'IA desligada pelo jogador.' };
  const stage = postPlanetaryStage(state, now);
  if (stage.index < POST21_AI_MODELS[pp.ai.model].stageMin) {
    return { ok: true, actions: 0, lines,
      note: 'Modelo acima do estágio atual: nada executado.' };
  }
  if (pp.ai.spentWindow.day !== pp.day) {
    pp.ai.spentWindow = { day: pp.day, spent: 0 };
  }
  let actions = 0;
  // Administrativa/autônoma: delegação regional auditada.
  if (pp.ai.model !== 'assistiva' && pp.ai.domains.governo) {
    actions += runDelegation21(state, pp, now, lines);
  }
  // Autônoma limitada: só operações urgentes e pequenas, com teto/reserva.
  if (pp.ai.model === 'autonoma_limitada') {
    refreshPostRecommendations(state, now);
    for (const rec of [...pp.recommendations]) {
      if (rec.action.kind === 'advice') continue; // estratégia é do jogador
      const urgent = rec.id.startsWith('rec-desafio-')
        || rec.id.startsWith('rec-cultura-');
      if (!urgent) continue;
      if (pp.ai.spentWindow.spent + rec.cost > pp.ai.dailyCap) continue;
      if (state.coins - rec.cost < pp.ai.reserveCoins) continue;
      const result = executeRecommendation21(state, rec, now);
      if (!result.ok) continue;
      const cost = result.cost || rec.cost;
      pp.ai.spentWindow.spent += cost;
      pp.finance.aiSpent += cost;
      pp.counters.automationActions += 1;
      actions += 1;
      pp.ai.history.push({ day: pp.day, cost,
        text: `Autônoma limitada executou operação urgente (${POST21_AI_DOMAINS[rec.domain]}): ${rec.title}` });
      lines.push(`🤖 IA civilizacional: ${rec.title} (🪙 ${cost.toLocaleString('pt-BR')}, dentro do teto).`);
      break; // no máximo 1 operação autônoma por dia
    }
  }
  if (pp.ai.history.length > POST21_LIMITS.audit) {
    pp.ai.history = pp.ai.history.slice(-POST21_LIMITS.audit);
  }
  pp.ai.lastRunDay = pp.day;
  return { ok: true, actions, lines,
    note: 'Automação operacional apenas: sem gemas, sem estratégia, com teto diário/reserva e histórico.' };
}

// ---------- civilizações simuladas nos mesmos estágios ----------
export function npcPostPlanetaryStages(state, now) {
  ensureWorld(state, now);
  const c15 = ensureCivilizations(state, now);
  return NPC_CIVILIZATIONS.map((base) => {
    const civ = c15.civs[base.id] || {};
    const colonies = Array.isArray(civ.colonies) ? civ.colonies.length : 0;
    const capacities = {
      mundos: round21(clamp21(colonies * 16
        + num21(civ.technology, 40) * 0.35, 0, 100)),
      megaconstrucoes: round21(clamp21(
        (civ.megaproject ? 34 : 8) + num21(civ.infrastructure, 45) * 0.4,
        0, 100)),
      rede: round21(clamp21(num21(civ.trade, 45) * 0.7
        + colonies * 6, 0, 100)),
      energia: round21(clamp21(num21(civ.resources, 45) * 0.6
        + num21(civ.technology, 40) * 0.3, 0, 100)),
      automacao: round21(clamp21(num21(civ.technology, 40) * 0.8, 0, 100)),
      sociedade: round21(clamp21(colonies * 14
        + ((civ.society && civ.society.education) || 50) * 0.3, 0, 100)),
      ciencia: round21(clamp21(num21(civ.technology, 40) * 0.65
        + num21(civ.culture, 45) * 0.25, 0, 100)),
    };
    let score = Object.entries(POST21_CAPACITY_WEIGHTS)
      .reduce((s, [k, w]) => s + capacities[k] * w / 100, 0);
    if (!colonies) score = Math.min(score, 29);
    score = round21(score);
    let index = 0;
    for (const stage of POST21_STAGES) {
      if (stage.index && score >= stage.minScore
        && colonies >= Math.min(2, stage.index)) index = stage.index;
    }
    return { id: base.id, name: base.name, simulated: true,
      personality: civ.personality || null, colonies, capacities, score,
      stageIndex: index, stage: POST21_STAGES[index].name,
      note: 'Civilização simulada rotulada, mesmos estágios/tetos, sem vantagem injusta.' };
  }).sort((a, b) => b.score - a.score);
}

// ---------- tick diário agregado ----------
function stepPostDay21(state, pp, now, lines) {
  pp.day += 1;
  const stage = postPlanetaryStage(state, now);
  if (stage.index > pp.stageIndex) {
    pp.stageIndex = stage.index;
    pp.counters.stagesReached += 1;
    pp.stageHistory.push({ index: stage.index, day: pp.day,
      score: stage.score });
    record21(pp, 'estagio', `Novo estágio: ${stage.current.name}`,
      `Nota ${stage.score}/100 por capacidades reais. Desbloqueio: ${stage.current.unlocks}`);
    worldRecordHistory(state, 'civilizacao',
      `Estágio pós-planetário: ${stage.current.name}`,
      `Capacidades reais levaram a civilização a ${stage.score} pts.`, now);
    lines.push(`🌌 Novo estágio civilizacional: ${stage.current.name} (${stage.score} pts).`);
  }
  if (stage.index < 1) return;
  const nodes = postPlanetaryNodes(state, now);
  const economy = postPlanetaryEconomy(state, now, nodes);
  const co = ensureCosmos(state, now);
  // Economia avançada diária: consome insumos reais; sem insumos,
  // eficiência cai proporcionalmente (sem colapso nem dinheiro grátis).
  const energeticosNeed = Math.min(6, 1 + nodes.length * 0.4);
  const componentesNeed = Math.min(4, 0.5 + nodes.length * 0.25);
  const inputFactor = clamp21(Math.min(
    (co.resources.energeticos || 0) / energeticosNeed,
    (co.resources.componentes || 0) / componentesNeed, 1), 0.25, 1);
  co.resources.energeticos = Math.max(0,
    (co.resources.energeticos || 0) - energeticosNeed * inputFactor);
  co.resources.componentes = Math.max(0,
    (co.resources.componentes || 0) - componentesNeed * inputFactor);
  const gross = nodes.reduce((s, n) => s + n.pop, 0) / 1000
    * (economy.productivity / 10) * (economy.efficiency / 100)
    * inputFactor * (1 + stage.index * 0.06);
  const upkeep = pp.institutions.reduce((s, i) => s
    + POST21_INSTITUTIONS[i.kind].upkeepDay * i.level, 0)
    + pp.regions.length * 2500;
  const net = Math.round(gross - upkeep);
  if (net !== 0) {
    state.coins = Math.max(0, state.coins + net);
    if (net > 0) pp.finance.revenue += net;
    else pp.finance.costs += -net;
    pp.finance.maintenance += Math.round(upkeep);
  }
  // Produção em habitats/serviços científicos: saída menor em valor
  // que os insumos consumidos (conservação declarada).
  const scienceLevel = pp.institutions
    .filter((i) => i.kind === 'instituto_cientifico')
    .reduce((s, i) => s + i.level, 0);
  if (scienceLevel > 0) {
    ensureWorld(state, now);
    state.world.science.points = (state.world.science.points || 0)
      + scienceLevel * 2 * inputFactor;
    if (pp.day % 10 === 0) {
      co.resources.cientificos = Math.min(1e7,
        (co.resources.cientificos || 0) + scienceLevel * 0.5);
    }
  }
  // Investimentos maturam com retorno com teto.
  for (const investment of pp.investments) {
    if (investment.status !== 'active'
      || pp.day < investment.maturesDay) continue;
    const def = POST21_INVESTMENTS[investment.kind];
    const payout = Math.round(investment.principal
      * (1 + def.returnPct / 100));
    investment.status = 'matured';
    investment.payout = payout;
    state.coins += payout;
    addLedger(state, 'postplanetary',
      `Investimento interestelar maduro: ${def.name}`, payout, 0, now);
    pp.finance.investmentsOut += payout;
    pp.counters.investmentsMatured += 1;
    record21(pp, 'investimento', `${def.name} maduro`,
      `Principal 🪙 ${investment.principal.toLocaleString('pt-BR')} → 🪙 ${payout.toLocaleString('pt-BR')} (retorno com teto de ${def.returnPct}%).`);
    lines.push(`📈 Investimento interestelar maduro: ${def.name} pagou 🪙 ${payout.toLocaleString('pt-BR')}.`);
  }
  // Cultura diverge com distância/tempo; integração e instituições seguram.
  if (pp.day % 30 === 0) {
    for (const node of nodes.filter((n) => n.kind !== 'origem')) {
      const culture = cultureOf21(pp, node.id, node.distance);
      const drift = 0.6 + node.latency * 0.012
        - node.culture.integration * 0.014
        - (culture.boostUntilDay > pp.day ? 0.8 : 0);
      culture.divergence = round21(clamp21(
        culture.divergence + drift, 0, 100));
      culture.integration = round21(clamp21(culture.integration
        + (node.institutions > 0 ? 0.5 : -0.3), 0, 100));
    }
    const society = postPlanetarySociety(state, now, nodes);
    const tension = nodes.filter((n) => n.kind !== 'origem').length
      ? round21(nodes.filter((n) => n.kind !== 'origem')
        .reduce((s, n) => s + n.culture.tension, 0)
        / nodes.filter((n) => n.kind !== 'origem').length) : 0;
    pp.series.push({ day: pp.day, score: stage.score,
      stage: stage.index, productivity: economy.productivity,
      efficiency: economy.efficiency,
      dependence: society.originDependence, tension });
    if (pp.series.length > POST21_LIMITS.series) {
      pp.series = pp.series.slice(-POST21_LIMITS.series);
    }
    refreshPostRecommendations(state, now);
  }
  // IA/delegação uma vez por dia (operacional, com limites).
  if (pp.ai.enabled && pp.ai.lastRunDay !== pp.day) {
    const run = runPostAutomation(state, now);
    lines.push(...run.lines);
  }
}
export function postStepDays(state, days, now) {
  const pp = ensurePostPlanetary(state, now);
  const total = clamp21(Math.floor(num21(days)), 0, 36500);
  const lines = [];
  // Caminho rápido ocioso: sem estágio pós-planetário nem estruturas,
  // só o dia avança; o estágio é reverificado mensalmente (painel e
  // ações sempre calculam na hora — desempenho em aparelho fraco).
  const noStructures = !pp.institutions.length && !pp.regions.length
    && !pp.investments.length;
  if (noStructures && pp.stageIndex < 1 && total > 0) {
    if (pp.day + total < (pp.nextStageCheckDay || 0)) {
      pp.day += total;
      return lines;
    }
    const stage = postPlanetaryStage(state, now);
    if (stage.index < 1) {
      pp.day += total;
      pp.nextStageCheckDay = pp.day + 30;
      return lines;
    }
  }
  for (let i = 0; i < total; i++) stepPostDay21(state, pp, now, lines);
  return [...new Set(lines)].slice(0, 12);
}
export function postEmpireTick(state, dtMin, now) {
  if (dtMin <= 0) return [];
  const pp = ensurePostPlanetary(state, now);
  pp.hourCarry += dtMin / 60;
  const days = Math.floor(pp.hourCarry / 24);
  if (days <= 0) return [];
  pp.hourCarry -= days * 24;
  const lines = postStepDays(state, Math.min(days, 31), now);
  pp.lastAt = now || pp.lastAt;
  return lines;
}
export function postOffline(state, offlineResult, now) {
  const pp = ensurePostPlanetary(state, now);
  const effectiveMs = offlineResult ? num21(offlineResult.effectiveMs) : 0;
  pp.hourCarry += Math.min(8, effectiveMs / 3600000);
  const days = Math.min(1, Math.floor(pp.hourCarry / 24));
  let lines = [];
  if (days > 0) {
    pp.hourCarry -= days * 24;
    lines = postStepDays(state, days, now);
  }
  if (effectiveMs > 60000 && pp.stageIndex >= 1) {
    lines.push('Civilização pós-planetária avançou dentro do teto '
      + 'offline de 8h (agregado, sem perda punitiva).');
  }
  return lines.map((l) => `🌌 ${l}`);
}
export function postMetric(state, metric, now) {
  const pp = ensurePostPlanetary(state, now || state.lastTick || 0);
  switch (metric) {
    case 'post21Stage': return postPlanetaryStage(state, now).index;
    case 'post21Institutions': return pp.counters.institutions;
    case 'post21Regions': return pp.counters.regions;
    case 'post21Investments': return pp.counters.investmentsMatured;
    case 'post21Culture': return pp.counters.cultureActions;
    case 'post21Challenges': return pp.counters.challengeResponses;
    case 'post21Automation': return pp.counters.automationActions
      + pp.counters.recommendationsAccepted;
    default: return 0;
  }
}

// ---------- relatório e painel ----------
export function postReport(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const stage = postPlanetaryStage(state, now);
  const society = postPlanetarySociety(state, now);
  const economy = postPlanetaryEconomy(state, now);
  return { day: pp.day, stage: stage.current.name,
    stageIndex: stage.index, score: stage.score,
    nodes: society.nodes, totalPopulation: society.totalPopulation,
    offWorldPopulation: society.offWorldPopulation,
    distributedSharePct: society.distributedSharePct,
    originDependence: society.originDependence,
    selfSufficiency: society.selfSufficiency,
    productivity: economy.productivity, efficiency: economy.efficiency,
    institutions: pp.institutions.length, regions: pp.regions.length,
    activeInvestments: economy.activeInvestments,
    revenue: Math.round(pp.finance.revenue),
    costs: Math.round(pp.finance.costs),
    netReturn: Math.round(pp.finance.revenue - pp.finance.costs),
    counters: { ...pp.counters },
    note: 'Receita pós-planetária é o líquido diário agregado '
      + '(produção/comércio de alta tecnologia menos manutenção) '
      + 'registrado nesta camada; colônias/habitats mantêm as receitas '
      + 'base das Fases 13/14/20 sem dupla contagem aqui.' };
}
export function postPanel(state, now) {
  const pp = ensurePostPlanetary(state, now);
  const stage = postPlanetaryStage(state, now);
  const nodes = postPlanetaryNodes(state, now);
  const society = postPlanetarySociety(state, now);
  const economy = postPlanetaryEconomy(state, now);
  const challenges = postPlanetaryChallenges(state, now);
  refreshPostRecommendations(state, now);
  const tips = [];
  if (stage.next) {
    tips.push(`🧠 Assistente: próximo estágio ${stage.next.name} pede nota ${stage.next.minScore} (faltam ${stage.scoreMissing} pts)`
      + (stage.missing.length
        ? ` e marcos: ${stage.missing.map((m) => `${m.key} ${m.have}/${m.need}`).join(', ')}.` : '.'));
  }
  const worst = [...challenges].sort((a, b) => b.value - a.value)[0];
  if (worst && worst.value >= 60) {
    tips.push(`🧠 Assistente: desafio ${worst.name} em ${worst.value}/100 — ${worst.cause}`);
  }
  if (!pp.ai.enabled && stage.index >= 1) {
    tips.push('🧠 Assistente: a IA civilizacional está desligada; no modelo assistivo ela só recomenda, sem gastar nada.');
  }
  return { honestyNote: POST21_HONESTY, day: pp.day, stage,
    stages: POST21_STAGES, nodes, society, economy, challenges,
    ai: { ...pp.ai, models: POST21_AI_MODELS, domains: POST21_AI_DOMAINS },
    recommendations: pp.recommendations,
    institutionKinds: POST21_INSTITUTIONS,
    institutions: pp.institutions.map((i) => ({ ...i,
      name: POST21_INSTITUTIONS[i.kind].name,
      nodeName: (nodes.find((n) => n.id === i.nodeId) || {}).name || i.nodeId })),
    regionPolicies: POST21_REGION_POLICIES,
    specialties: POST21_SPECIALTIES,
    regions: postRegionIndicators(state, now),
    investmentKinds: POST21_INVESTMENTS,
    investments: pp.investments.map((i) => ({ ...i,
      name: POST21_INVESTMENTS[i.kind].name })),
    cultureActions: POST21_CULTURE_ACTIONS,
    npcStages: npcPostPlanetaryStages(state, now),
    report: postReport(state, now),
    series: [...pp.series].reverse().slice(0, 24),
    history: [...pp.history].reverse().slice(0, 40),
    counters: { ...pp.counters }, finance: { ...pp.finance },
    tips, limits: POST21_LIMITS };
}
