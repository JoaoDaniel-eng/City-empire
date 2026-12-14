// City Empire — operação contínua (Fase 6)
// Filtro de mensagens, avaliação de alertas, atribuição de experimentos A/B,
// telemetria econômica e calendário de conteúdo. Sem dependências.
// Nada aqui inventa métrica: tudo é calculado dos dados reais do servidor
// (que, antes do deploy, são contas de teste locais — ver docs/OPERACAO.md).
import { createHash } from 'node:crypto';

// ---------------------------------------------------------------- filtro --
// Lista curta e conservadora (PT/EN): xingamentos pesados e frases de golpe.
// Configurável por ambiente: FILTER_EXTRA_TERMS="termo1,termo2".
const BASE_BLOCKED_TERMS = [
  'fdp', 'filho da puta', 'puta que pariu', 'cuzao', 'cuzão', 'arrombado',
  'vagabunda', 'piranha', 'fuck you', 'bitch', 'nigger', 'nigga',
  'ganhe dinheiro facil', 'ganhe dinheiro fácil', 'pix gratis', 'pix grátis',
  'clique aqui e ganhe', 'me passa sua senha', 'manda sua senha',
  'passa o codigo de recuperacao', 'passa o código de recuperação',
];

export function normalizeText(text) {
  return String(text || '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function checkMessage(text, extraTerms = []) {
  const raw = String(text || '');
  const reasons = [];
  if (!raw.trim()) reasons.push('vazia');
  // Links externos: principal vetor de golpe/spam em chat de jogo.
  if (/(https?:\/\/|www\.)\S+/i.test(raw) || /\b[\w-]+\.(com|net|org|io|xyz|top|click|link|site|online)\b/i.test(raw)) {
    reasons.push('link');
  }
  const normalized = ` ${normalizeText(raw)} `;
  const terms = [...BASE_BLOCKED_TERMS, ...extraTerms]
    .map((t) => normalizeText(t)).filter(Boolean);
  for (const term of terms) {
    if (normalized.includes(` ${term} `) || normalized.includes(` ${term}`)) {
      reasons.push('linguagem');
      break;
    }
  }
  // Spam: repetição exagerada do mesmo caractere/palavra.
  if (/(.)\1{11,}/.test(raw)) reasons.push('spam');
  const words = normalizeText(raw).split(' ').filter(Boolean);
  if (words.length >= 8) {
    const counts = {};
    for (const w of words) counts[w] = (counts[w] || 0) + 1;
    if (Math.max(...Object.values(counts)) / words.length > 0.6) reasons.push('spam');
  }
  return { ok: reasons.length === 0, reasons: [...new Set(reasons)] };
}

export const FILTER_REASON_TEXT = {
  link: 'Links externos não são permitidos nas mensagens (proteção contra golpes).',
  linguagem: 'A mensagem contém linguagem não permitida.',
  spam: 'A mensagem parece spam repetitivo.',
  vazia: 'Mensagem vazia.',
};

// --------------------------------------------------------------- alertas --
export const DEFAULT_ALERT_THRESHOLDS = {
  errorRatePct: 20,      // % de respostas 5xx (com mínimo de requisições)
  errorMinRequests: 20,
  p95LatencyMs: 1000,    // latência p95 das APIs
  authFailures: 20,      // falhas de login/recuperação desde o boot
  syncConflicts: 20,     // conflitos de sincronização desde o boot
  cooldownMs: 3600_000,  // não repetir o mesmo alerta dentro da janela
};

export function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[Math.max(0, idx)];
}

// Avalia limiares a partir das métricas em memória. Retorna alertas NOVOS
// (quem chama persiste e deduplica pelo cooldown no banco).
export function evaluateAlerts(metrics, thresholds = DEFAULT_ALERT_THRESHOLDS) {
  const alerts = [];
  const errorRate = metrics.requests
    ? (metrics.errors / metrics.requests) * 100 : 0;
  if (metrics.requests >= thresholds.errorMinRequests
      && errorRate >= thresholds.errorRatePct) {
    alerts.push({ kind: 'error_rate', severity: 'critica',
      detail: `Taxa de erros ${errorRate.toFixed(1)}% em ${metrics.requests} requisições`,
      value: Math.round(errorRate * 10) / 10, threshold: thresholds.errorRatePct });
  }
  const p95 = percentile(metrics.latencies || [], 95);
  if ((metrics.latencies || []).length >= 20 && p95 >= thresholds.p95LatencyMs) {
    alerts.push({ kind: 'latency_p95', severity: 'alta',
      detail: `Latência p95 de ${Math.round(p95)} ms`,
      value: Math.round(p95), threshold: thresholds.p95LatencyMs });
  }
  if (metrics.authFailures >= thresholds.authFailures) {
    alerts.push({ kind: 'auth_failures', severity: 'alta',
      detail: `${metrics.authFailures} falhas de autenticação desde o boot`,
      value: metrics.authFailures, threshold: thresholds.authFailures });
  }
  if (metrics.syncConflicts >= thresholds.syncConflicts) {
    alerts.push({ kind: 'sync_conflicts', severity: 'media',
      detail: `${metrics.syncConflicts} conflitos de sincronização desde o boot`,
      value: metrics.syncConflicts, threshold: thresholds.syncConflicts });
  }
  return alerts;
}

// ------------------------------------------------------------ experimentos --
// Atribuição determinística e estável: mesma conta + mesmo experimento =
// mesma variante, em qualquer aparelho, sem guardar dado pessoal extra.
export function assignVariant(experimentKey, userId, variants) {
  const list = Array.isArray(variants) && variants.length ? variants : ['A', 'B'];
  const hash = createHash('sha256').update(`${experimentKey}:${userId}`).digest();
  return list[hash[0] % list.length];
}

// ---------------------------------------------------- telemetria econômica --
// Agrega SOMENTE o que está no servidor (saves sincronizados validados,
// marketplace, presentes, eventos). Antes do deploy, são dados de teste.
export async function economyTelemetry(db) {
  const cities = await db.all('SELECT save_json, level, population FROM cities');
  const coins = []; const gems = []; const tokens = [];
  const byLevel = {};
  for (const row of cities) {
    let save = {};
    try { save = JSON.parse(row.save_json); } catch { /* ignora save ilegível */ }
    coins.push(Math.floor(save.coins || 0));
    gems.push(Math.floor(save.gems || 0));
    tokens.push(Math.floor(save.eventTokens || 0));
    const bucket = row.level >= 7 ? '7+' : String(row.level);
    byLevel[bucket] = (byLevel[bucket] || 0) + 1;
  }
  const summarize = (arr) => arr.length ? {
    total: arr.reduce((a, b) => a + b, 0),
    avg: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length),
    median: percentile(arr, 50),
    max: Math.max(...arr),
  } : { total: 0, avg: 0, median: 0, max: 0 };
  const market = await db.get(
    `SELECT COUNT(*) AS tx, COALESCE(SUM(price),0) AS volume, COALESCE(SUM(tax),0) AS taxes
     FROM marketplace_tx`);
  const gifts = await db.get(
    'SELECT COUNT(*) AS n, COALESCE(SUM(coins),0) AS coins FROM gifts');
  const eventRewards = await db.get(
    `SELECT COUNT(*) AS claims, COALESCE(SUM(e.reward_coins),0) AS coins,
            COALESCE(SUM(e.reward_gems),0) AS gems, COALESCE(SUM(e.reward_tokens),0) AS tokens
     FROM event_progress ep JOIN events e ON e.id = ep.event_id
     WHERE ep.claimed_at IS NOT NULL`);
  const purchases = await db.get('SELECT COUNT(*) AS n FROM purchases');
  return {
    source: 'saves sincronizados validados neste servidor',
    disclaimer: 'Sem jogadores reais (jogo ainda não deployado), estes números são de contas de teste locais — não são métricas de produção.',
    cities: cities.length,
    coins: summarize(coins), gems: summarize(gems), eventTokens: summarize(tokens),
    citiesByLevel: byLevel,
    marketplace: { transactions: Number(market.tx), volumeCoins: Number(market.volume), taxesCoins: Number(market.taxes) },
    gifts: { count: Number(gifts.n), coins: Number(gifts.coins) },
    eventRewards: { claims: Number(eventRewards.claims), coins: Number(eventRewards.coins),
      gems: Number(eventRewards.gems), tokens: Number(eventRewards.tokens) },
    purchaseAttempts: Number(purchases.n),
  };
}

// ------------------------------------------------- calendário de conteúdo --
// Eventos semeáveis com datas RELATIVAS ao primeiro boot/deploy. Itens de
// evento nunca são essenciais exclusivos: recompensas são moedas/gemas/
// fichas, e eventos retornam no calendário (docs/CALENDARIO-CONTEUDO.md).
export function contentCalendar(now) {
  const day = 24 * 3600_000;
  return [
    { seedKey: 'semanal-coleta', cadence: 'semanal', title: 'Semana da Coleta',
      description: 'Colete moedas dos seus edifícios durante a semana.',
      metric: 'collected', target: 500, rewardCoins: 1000, rewardGems: 5, rewardTokens: 30,
      startsAt: now, endsAt: now + 7 * day },
    { seedKey: 'mensal-construtor', cadence: 'mensal', title: 'Mês do Construtor',
      description: 'Construa e melhore edifícios ao longo do mês.',
      metric: 'built', target: 15, rewardCoins: 5000, rewardGems: 15, rewardTokens: 80,
      startsAt: now, endsAt: now + 30 * day },
    { seedKey: 'sazonal-festival', cadence: 'sazonal', title: 'Festival da Cidade',
      description: 'Festival sazonal: faça sua cidade crescer e colete recompensas que voltam em edições futuras.',
      metric: 'population', target: 300, rewardCoins: 8000, rewardGems: 25, rewardTokens: 150,
      startsAt: now + 14 * day, endsAt: now + 28 * day },
    { seedKey: 'comunidade-meta', cadence: 'comunidade', title: 'Desafio Comunitário',
      description: 'Objetivo coletivo da comunidade neste período (progresso individual conta para o ranking do evento).',
      metric: 'goodsProduced', target: 500, rewardCoins: 3000, rewardGems: 10, rewardTokens: 60,
      startsAt: now, endsAt: now + 14 * day },
  ];
}
