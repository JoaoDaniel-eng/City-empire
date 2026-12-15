// City Empire — entrada do jogador novo (pontos fracos adiados, 1.25.0-beta)
// Revelação progressiva: quem começa vê cidade/construção/missões/tutorial;
// painéis avançados desbloqueiam por marcos reais (nível da cidade,
// população ou era). Save antigo/veterano mantém TUDO visível (migração
// aditiva, nada é escondido de quem já tinha progresso). A opção
// "mostrar tudo" nas configurações libera todos os painéis a qualquer hora.
//
// Métricas de sessão inicial são SÓ locais (tempo até 1º prédio/coleta/
// nível), visíveis ao jogador nas configurações, sem telemetria externa,
// com opção de desligar e limpar. Nada sai do aparelho.
//
// Módulo puro (sem DOM, sem importar sim.js) para ser testável e para a
// migração em sim.js poder chamá-lo sem import circular.

export const ONBOARDING_VERSION = 1;

// Grupos de painéis avançados e o marco que os revela. O marco é OU:
// basta atingir nível OU população OU era (o nível já deriva da
// população; a era é um caminho alternativo para quem avança por ciência).
// Nível da cidade: 2=20 hab, 3=50, 4=100, 5=200, 6=400, 7=700, 8=1100,
// 9=1700, 10=2500 (BALANCE.cityLevelThresholds). Eras: 0 industrial
// avançada … 6 exploração espacial, 7 interplanetária, 8 futurista.
export const PANEL_GROUPS = [
  { id: 'assistente', emoji: '🧠', req: { cityLevel: 2, population: 20 } },
  { id: 'online', emoji: '🌐', req: { cityLevel: 2, population: 20 } },
  { id: 'imperio', emoji: '👑', req: { cityLevel: 3, population: 50 } },
  { id: 'mundo', emoji: '🌍', req: { cityLevel: 3, population: 50, eraIndex: 1 } },
  { id: 'sociedade', emoji: '👥', req: { cityLevel: 4, population: 100, eraIndex: 1 } },
  { id: 'futuro', emoji: '🚀', req: { cityLevel: 5, population: 200, eraIndex: 2 } },
  { id: 'espaco', emoji: '🛰️', req: { cityLevel: 6, population: 400, eraIndex: 4 } },
  { id: 'cosmico', emoji: '🌌', req: { cityLevel: 7, population: 700, eraIndex: 6 } },
  { id: 'governanca', emoji: '🏛️', req: { cityLevel: 8, population: 1100, eraIndex: 7 } },
  { id: 'universal', emoji: '🌠', req: { cityLevel: 9, population: 1700, eraIndex: 8 } },
];
export const PANEL_GROUP_IDS = PANEL_GROUPS.map((g) => g.id);
export function panelGroup(id) {
  return PANEL_GROUPS.find((g) => g.id === id) || null;
}

// Cada aba do Painel Global pertence a um grupo (null = sempre visível).
export const WORLD_TAB_GROUP = {
  vivo: 'mundo', resumo: 'mundo', civilizacoes: 'mundo', eras: 'mundo',
  cultura: 'mundo', diplomacia: 'mundo', mercado: 'mundo', ambiente: 'mundo',
  historia: 'mundo',
  autonomas: 'sociedade', ecossistemas: 'sociedade', sociedade17: 'sociedade',
  futuro18: 'futuro', projetos: 'futuro',
  espaco: 'espaco',
  cosmico: 'cosmico', expansao20: 'cosmico', posplanetaria21: 'cosmico',
  megaconstrucoes22: 'cosmico', fenomenos23: 'cosmico',
  governanca24: 'governanca', regioes25: 'governanca',
  universo19: 'universal', tempo26: 'universal', autonomia27: 'universal',
  universal28: 'universal', consolidacao29: 'universal',
};
// Abas online: conta/eventos/amigos etc. são básicas (sincronizar nunca é
// escondido de quem abriu o painel); as camadas avançadas seguem os grupos.
export const ONLINE_TAB_GROUP = {
  conta: null, recompensas: null, eventos: null, rankings: null,
  amigos: null, aliancas: null, mercado: null, mensagens: null,
  ligas: null, noticias: null, suporte: null, avisos: null,
  sociedade: 'sociedade', civilizacoes: 'sociedade',
  ecossistemas: 'sociedade', desenvolvimento: 'sociedade',
  geopolitica: 'futuro', futuro: 'futuro',
  espaco: 'espaco',
  cosmos: 'cosmico', expansao: 'cosmico', posplanetaria: 'cosmico',
  megaconstrucoes: 'cosmico', fenomenos: 'cosmico',
  governanca: 'governanca', regioes: 'governanca',
  universo: 'universal', tempo: 'universal', autonomia: 'universal',
  universal: 'universal',
};

function emptyMetrics(startedAt) {
  return {
    startedAt: Number.isFinite(startedAt) ? startedAt : null,
    firstBuildingAt: null, firstCollectAt: null, firstLevelAt: null,
  };
}
function cleanIdList(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.filter((id) => PANEL_GROUP_IDS.includes(id)))];
}
function cleanTime(v) {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null;
}

// Um save tem "progresso de veterano" quando já jogou de verdade antes
// desta versão: prédios, tutorial concluído/pulado, estatísticas ou
// população. Cidade recém-criada (sem nada) NÃO é veterana.
export function hasVeteranProgress(state) {
  if (!state || typeof state !== 'object') return false;
  if (Array.isArray(state.buildings) && state.buildings.length > 0) return true;
  if (state.tutorialDone) return true;
  if (state.tutorial && (state.tutorial.done || state.tutorial.skipped)) return true;
  const stats = state.stats || {};
  if ((stats.built || 0) > 0 || (stats.collected || 0) > 0
    || (stats.upgraded || 0) > 0 || (stats.expansions || 0) > 0) return true;
  if ((state.population || 0) > 0) return true;
  if (state.empire && Array.isArray(state.empire.cities)
    && state.empire.cities.length > 1) return true;
  return false;
}

// Garante state.onboarding (aditivo). `fresh` = cidade nova criada agora.
// Sem onboarding prévio: veterano entra com tudo desbloqueado/anunciado e
// "mostrar tudo" ligado; jogador novo entra progressivo.
export function ensureOnboarding(state, now, options = {}) {
  const existing = state.onboarding;
  if (existing && typeof existing === 'object' && !Array.isArray(existing)) {
    existing.version = ONBOARDING_VERSION;
    existing.veteran = !!existing.veteran;
    existing.showAll = !!existing.showAll;
    existing.unlocked = cleanIdList(existing.unlocked);
    existing.announced = cleanIdList(existing.announced);
    existing.metricsEnabled = existing.metricsEnabled !== false;
    const m = existing.metrics && typeof existing.metrics === 'object'
      ? existing.metrics : {};
    existing.metrics = {
      startedAt: cleanTime(m.startedAt),
      firstBuildingAt: cleanTime(m.firstBuildingAt),
      firstCollectAt: cleanTime(m.firstCollectAt),
      firstLevelAt: cleanTime(m.firstLevelAt),
    };
    return existing;
  }
  const veteran = !options.fresh && hasVeteranProgress(state);
  state.onboarding = {
    version: ONBOARDING_VERSION,
    veteran,
    showAll: veteran,
    unlocked: veteran ? [...PANEL_GROUP_IDS] : [],
    announced: veteran ? [...PANEL_GROUP_IDS] : [],
    metricsEnabled: true,
    // Veterano: não inventamos tempos que não medimos.
    metrics: emptyMetrics(veteran ? null : now),
  };
  return state.onboarding;
}

// Retrato de progresso usado nos marcos. `stats` é o computeStats da UI;
// sem ele, usa o que o save guarda (população/era).
export function progressSnapshot(state, stats) {
  const population = Math.max(0, Math.floor(
    (stats && Number(stats.population)) || Number(state && state.population) || 0));
  const cityLevel = Math.max(1, Math.floor(
    (stats && Number(stats.cityLevel)) || 1));
  const eraIndex = Math.max(0, Math.floor(
    Number(state && state.world && state.world.eraIndex) || 0));
  return { cityLevel, population, eraIndex };
}

export function groupEarnedByProgress(groupId, progress) {
  const group = panelGroup(groupId);
  if (!group) return true; // grupo desconhecido/básico: nunca esconde
  const req = group.req || {};
  if (req.cityLevel && progress.cityLevel >= req.cityLevel) return true;
  if (req.population && progress.population >= req.population) return true;
  if (req.eraIndex !== undefined && progress.eraIndex >= req.eraIndex) return true;
  return false;
}

// Visível agora? "Mostrar tudo", já desbloqueado antes (persistido —
// nunca volta a esconder) ou marco atingido neste momento.
export function isGroupVisible(state, groupId, stats) {
  if (!groupId) return true;
  const ob = ensureOnboarding(state, Date.now());
  if (ob.showAll) return true;
  if (ob.unlocked.includes(groupId)) return true;
  return groupEarnedByProgress(groupId, progressSnapshot(state, stats));
}
export function isWorldTabVisible(state, tabId, stats) {
  return isGroupVisible(state, WORLD_TAB_GROUP[tabId] || null, stats);
}
export function isOnlineTabVisible(state, tabId, stats) {
  return isGroupVisible(state, ONLINE_TAB_GROUP[tabId] || null, stats);
}
export function visibleWorldTabs(state, tabs, stats) {
  return tabs.filter(([id]) => isWorldTabVisible(state, id, stats));
}
export function visibleOnlineTabs(state, tabs, stats) {
  return tabs.filter(([id]) => isOnlineTabVisible(state, id, stats));
}

// Registra marcos atingidos (persistidos) e devolve os grupos NOVOS ainda
// não anunciados, para a UI comemorar um de cada vez. Também registra a
// métrica local de primeiro nível (cidade nível 2+).
export function refreshUnlocks(state, stats, now) {
  const ob = ensureOnboarding(state, now);
  const progress = progressSnapshot(state, stats);
  if (progress.cityLevel >= 2) recordOnboardingMetric(state, 'firstLevelAt', now);
  const newly = [];
  for (const group of PANEL_GROUPS) {
    if (ob.unlocked.includes(group.id)) continue;
    if (!groupEarnedByProgress(group.id, progress)) continue;
    ob.unlocked.push(group.id);
    if (!ob.announced.includes(group.id)) newly.push(group.id);
  }
  return newly;
}
export function markAnnounced(state, groupId) {
  const ob = ensureOnboarding(state, Date.now());
  if (PANEL_GROUP_IDS.includes(groupId) && !ob.announced.includes(groupId)) {
    ob.announced.push(groupId);
  }
  return ob;
}

// Próximo painel a caminho (para a dica amigável "continue crescendo").
export function nextLockedGroup(state, stats) {
  const ob = ensureOnboarding(state, Date.now());
  if (ob.showAll) return null;
  const progress = progressSnapshot(state, stats);
  for (const group of PANEL_GROUPS) {
    if (ob.unlocked.includes(group.id)) continue;
    if (groupEarnedByProgress(group.id, progress)) continue;
    return group;
  }
  return null;
}

// "Mostrar tudo": ligar libera e marca como anunciado (sem chuva de
// avisos); desligar volta ao progressivo, mas o que já foi desbloqueado
// continua visível (unlocked é persistido e nunca encolhe).
export function setShowAllPanels(state, showAll) {
  const ob = ensureOnboarding(state, Date.now());
  ob.showAll = !!showAll;
  if (ob.showAll) {
    for (const id of PANEL_GROUP_IDS) {
      if (!ob.announced.includes(id)) ob.announced.push(id);
    }
  }
  return ob;
}

// ---------- Métricas locais de sessão inicial ----------
const METRIC_KEYS = ['firstBuildingAt', 'firstCollectAt', 'firstLevelAt'];
export function recordOnboardingMetric(state, key, now) {
  if (!METRIC_KEYS.includes(key)) return false;
  const ob = ensureOnboarding(state, now);
  if (!ob.metricsEnabled) return false;
  if (ob.metrics.startedAt === null) return false; // veterano/sem base: não inventa
  if (ob.metrics[key] !== null) return false;
  if (!Number.isFinite(now) || now < ob.metrics.startedAt) return false;
  ob.metrics[key] = now;
  return true;
}
export function setOnboardingMetricsEnabled(state, enabled, now) {
  const ob = ensureOnboarding(state, now);
  ob.metricsEnabled = !!enabled;
  if (ob.metricsEnabled && ob.metrics.startedAt === null
    && METRIC_KEYS.every((k) => ob.metrics[k] === null)) {
    ob.metrics.startedAt = Number.isFinite(now) ? now : Date.now();
  }
  return ob;
}
export function clearOnboardingMetrics(state, now) {
  const ob = ensureOnboarding(state, now);
  ob.metrics = emptyMetrics(ob.metricsEnabled
    ? (Number.isFinite(now) ? now : Date.now()) : null);
  return ob;
}
// Durações em segundos desde o início medido (null = ainda não aconteceu
// ou sem base de medição). Só para exibição local ao jogador.
export function onboardingMetricsSummary(state) {
  const ob = ensureOnboarding(state, Date.now());
  const m = ob.metrics;
  const seconds = (at) => (m.startedAt !== null && at !== null
    ? Math.max(0, Math.round((at - m.startedAt) / 1000)) : null);
  return {
    enabled: ob.metricsEnabled,
    startedAt: m.startedAt,
    firstBuildingSec: seconds(m.firstBuildingAt),
    firstCollectSec: seconds(m.firstCollectAt),
    firstLevelSec: seconds(m.firstLevelAt),
  };
}
