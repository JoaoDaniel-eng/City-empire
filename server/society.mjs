// City Empire — Fase 11: sociedade global (metaverso econômico/social).
// Módulo autoritativo no servidor, no mesmo padrão do world.mjs: o app.mjs
// apenas delega /api/society/* e /api/admin/society/* para cá.
//
// Princípios (regra fundamental da fase):
//  - recursos só se movem entre cidades sincronizadas validadas ou escrows
//    registrados em tabela; taxas são sumidouro transparente; nada é criado
//    do nada (recompensas sociais = título/cosmético/reputação/influência);
//  - nenhuma destruição de cidade, roubo de progresso ou transferência
//    automática por votação; contribuição sempre voluntária;
//  - privacidade por campo filtrada no servidor; padrão conservador;
//  - antifraude bloqueia abuso óbvio (limites/faixas) e sinaliza o resto
//    para revisão humana — nunca punição automática por heurística;
//  - mutações serializadas por mutex + transação única + idempotência com
//    fingerprint quando o cliente envia chave.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { loyaltyTitleFor } from './loyalty.mjs';
import { WORLD_COMMODITIES, getSaveStock, adjustSaveStock } from './world.mjs';

export const ORG_TYPES = {
  economica: 'Aliança econômica', cientifica: 'Organização científica',
  bloco_comercial: 'Bloco comercial', federacao: 'Federação',
  cultural: 'Comunidade cultural', ambiental: 'Organização ambiental',
  industrial: 'Associação industrial',
};
export const TREATY_TYPES = {
  comercial: 'Tratado comercial', cooperacao: 'Pacto de cooperação',
  cientifico: 'Acordo científico', alianca: 'Aliança', parceria: 'Parceria',
};
export const COMPETITION_CATEGORIES = {
  economia: 'Maior economia', qualidade_vida: 'Melhor qualidade de vida',
  ciencia: 'Maior desenvolvimento científico',
  sustentabilidade: 'Maior sustentabilidade',
  infraestrutura: 'Melhor infraestrutura', logistica: 'Maior eficiência logística',
  cultura: 'Desenvolvimento cultural', projetos: 'Projetos coletivos',
  sazonal: 'Desafio sazonal',
};
export const PROJECT_KINDS = {
  cientifico: 'Centro científico', comercial: 'Rede comercial',
  ambiental: 'Projeto ambiental', infraestrutura: 'Infraestrutura internacional',
  tecnologico: 'Centro tecnológico', espacial: 'Estação espacial',
  energia: 'Megaprojeto de energia', cultural: 'Iniciativa cultural',
  introdutorio: 'Projeto introdutório',
};
export const GLOBAL_EVENT_KINDS = {
  economico: 'Desafio econômico mundial', cientifico: 'Projeto científico global',
  ambiental: 'Campanha ambiental', festival: 'Festival internacional',
  feira: 'Feira comercial', construcao: 'Competição de construção',
  descoberta: 'Grande descoberta', espacial: 'Evento espacial',
};
export const AVATAR_EMOJIS = ['🏙️', '🏛️', '🌆', '🚀', '🌳', '⚙️', '🎭', '🔬',
  '🚢', '🏔️', '🌉', '🛰️', '🦉', '🐶', '🌎', '⭐'];
export const AVATAR_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444',
  '#8b5cf6', '#ec4899', '#14b8a6', '#64748b'];
export const PRIVACY_FIELDS = ['bio', 'region', 'stats', 'cities',
  'achievements', 'organizations', 'reputation', 'history'];
export const DEFAULT_PRIVACY = {
  bio: 'amigos', region: 'amigos', stats: 'publico', cities: 'publico',
  achievements: 'publico', organizations: 'publico', reputation: 'publico',
  history: 'amigos',
};
export const TUTORIAL_STEPS = [
  { id: 'perfil', label: 'Personalize seu perfil global' },
  { id: 'organizacao', label: 'Entre ou crie uma organização internacional' },
  { id: 'mercado', label: 'Conheça o marketplace internacional' },
  { id: 'acordo', label: 'Faça um contrato ou tratado com outro império' },
  { id: 'projeto', label: 'Contribua com um projeto coletivo (voluntário)' },
  { id: 'competicao', label: 'Entre numa competição internacional' },
];
const DEFAULT_SETTINGS = {
  marketTaxRate: 0.05, contractTaxRate: 0.02,
  priceBandMin: 0.5, priceBandMax: 2.0,
  newAccountSingleCap: 20000, newAccountDailyCap: 50000,
  veteranSingleCap: 500000, veteranDailyCap: 2000000,
  maxOpenOrders: 20, maxOpenContracts: 10, maxOrgsPerPlayer: 5,
};
const DAY = 24 * 3600 * 1000;
const now = () => Date.now();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round2 = (v) => Math.round(v * 100) / 100;
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
function socError(status, message, code) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}) });
}

// Glossário limitado offline PT/EN/ES (frases comuns de jogo). Não é
// tradução completa — a API declara isso na resposta.
const GLOSSARY = {
  pt: { ola: 'olá', obrigado: 'obrigado', cidade: 'cidade', comercio: 'comércio',
    contrato: 'contrato', preco: 'preço', projeto: 'projeto', alianca: 'aliança',
    bemvindo: 'bem-vindo', parabens: 'parabéns', ajuda: 'ajuda', mercado: 'mercado' },
  en: { ola: 'hello', obrigado: 'thank you', cidade: 'city', comercio: 'trade',
    contrato: 'contract', preco: 'price', projeto: 'project', alianca: 'alliance',
    bemvindo: 'welcome', parabens: 'congratulations', ajuda: 'help', mercado: 'market' },
  es: { ola: 'hola', obrigado: 'gracias', cidade: 'ciudad', comercio: 'comercio',
    contrato: 'contrato', preco: 'precio', projeto: 'proyecto', alianca: 'alianza',
    bemvindo: 'bienvenido', parabens: 'felicidades', ajuda: 'ayuda', mercado: 'mercado' },
};
export function translateGlossary(text, to = 'en') {
  const target = GLOSSARY[to] ? to : 'en';
  const reverse = {};
  for (const lang of Object.values(GLOSSARY)) {
    for (const [key, value] of Object.entries(lang)) {
      reverse[value.toLowerCase()] = key;
      reverse[key] = key;
    }
  }
  let translatedWords = 0;
  const out = String(text || '').slice(0, 500).split(/(\s+)/).map((part) => {
    const key = reverse[part.toLowerCase().replace(/[^a-záéíóúâêôãõç-]/gi, '')];
    if (key && GLOSSARY[target][key]) { translatedWords += 1; return GLOSSARY[target][key]; }
    return part;
  }).join('');
  return { text: out, to: target, translatedWords,
    note: 'Tradução limitada por glossário offline de frases comuns do jogo; '
      + 'não é tradução completa. O texto original continua sendo a referência.' };
}

export function createSocietyService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const rateBuckets = new Map();
  function rateLimit(key, limit, windowMs) {
    const t = now();
    let b = rateBuckets.get(key);
    if (!b || b.resetAt <= t) { b = { count: 0, resetAt: t + windowMs }; rateBuckets.set(key, b); }
    b.count += 1;
    return b.count <= limit;
  }

  // ---------- configurações (admin pode ajustar; padrão seguro) ----------
  async function settings() {
    const rows = await db.all('SELECT key, value FROM soc_settings');
    const out = { ...DEFAULT_SETTINGS };
    for (const r of rows) {
      if (r.key in out) {
        const n = Number(r.value);
        if (Number.isFinite(n)) out[r.key] = n;
      }
    }
    return out;
  }

  // ---------- preço de referência do mercado mundial (Fase 10) ----------
  let priceCache = { at: 0, prices: null };
  async function referencePrices() {
    if (priceCache.prices && now() - priceCache.at < 60_000) return priceCache.prices;
    const prices = {};
    for (const c of Object.values(WORLD_COMMODITIES)) prices[c.id] = c.basePrice;
    if (world) {
      try {
        const view = await world.getWorldView({ historyLimit: 1 });
        for (const m of view.markets || []) {
          if (prices[m.id] !== undefined && m.price > 0) prices[m.id] = m.price;
        }
      } catch { /* mundo indisponível: usa preço-base, sem fingir */ }
    }
    priceCache = { at: now(), prices };
    return prices;
  }

  // ---------- cidade sincronizada (fonte da verdade econômica) ----------
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?', [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, now());
    if (!check.ok) return null;
    const row = await db.get('SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
      [JSON.stringify(check.state), revision, check.summary.cityName,
       check.metrics.level, check.metrics.population, check.metrics.development,
       check.metrics.economy, check.metrics.achievements, now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'society', ?, ?)`, [userId, revision, reason, now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'society', ?)`,
        [userId, revision, JSON.stringify(check.state), check.state.version || 1, now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw socError(409,
        'Sincronize sua cidade antes de participar da sociedade econômica.',
        'no_synced_city');
    }
    return loaded;
  }
  function debitCoins(save, amount, what = 'Moedas') {
    if (Math.floor(save.coins) < amount) {
      throw socError(409, `${what} insuficientes na cidade sincronizada.`, 'insufficient_coins');
    }
    save.coins = Math.floor(save.coins) - amount;
  }
  function creditCoins(save, amount) {
    save.coins = Math.floor(save.coins) + Math.max(0, Math.floor(amount));
  }
  function debitStock(save, resource, qty) {
    if (getSaveStock(save, resource) < qty) {
      throw socError(409,
        `Estoque sincronizado de ${WORLD_COMMODITIES[resource].name} insuficiente.`,
        'insufficient_stock');
    }
    adjustSaveStock(save, resource, -qty);
  }

  // ---------- relações básicas / privacidade ----------
  async function isBlocked(a, b) {
    return !!await db.get(
      `SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?)
       OR (blocker_id = ? AND blocked_id = ?)`, [a, b, b, a]);
  }
  async function areFriends(a, b) {
    if (a === b) return true;
    return !!await db.get(
      `SELECT 1 FROM friendships WHERE status = 'accepted'
       AND ((requester_id = ? AND addressee_id = ?)
        OR (requester_id = ? AND addressee_id = ?))`, [a, b, b, a]);
  }
  async function activePunishment(userId, kinds) {
    const rows = await db.all(
      `SELECT * FROM punishments WHERE user_id = ? AND revoked_at IS NULL
       AND (ends_at IS NULL OR ends_at > ?) ORDER BY id DESC`, [userId, now()]);
    return rows.find((r) => kinds.includes(r.kind)) || null;
  }
  async function ensureNotMuted(userId) {
    const mute = await activePunishment(userId, ['mute', 'suspend']);
    if (mute) {
      throw socError(403,
        `Você está temporariamente impedido de interagir. Motivo: ${mute.reason || 'moderação'}. Você pode apelar no painel Online.`,
        'muted');
    }
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw socError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }

  // ---------- perfil / reputação ----------
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM soc_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO soc_profiles
        (user_id, privacy_json, tutorial_json, created_at, updated_at)
        VALUES (?, ?, '{}', ?, ?)`,
        [userId, JSON.stringify(DEFAULT_PRIVACY), now(), now()]);
      row = await db.get('SELECT * FROM soc_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  function privacyOf(profileRow) {
    let parsed = {};
    try { parsed = JSON.parse(profileRow.privacy_json || '{}'); } catch { parsed = {}; }
    const out = { ...DEFAULT_PRIVACY };
    for (const f of PRIVACY_FIELDS) {
      if (['publico', 'amigos', 'privado'].includes(parsed[f])) out[f] = parsed[f];
    }
    return out;
  }
  async function reputationOf(userId) {
    const row = await db.get(
      'SELECT COALESCE(SUM(delta),0) AS s, COUNT(*) AS n FROM soc_reputation_events WHERE user_id = ?',
      [userId]);
    const infractions = Number((await db.get(
      `SELECT COUNT(*) AS n FROM punishments WHERE user_id = ? AND revoked_at IS NULL
       AND created_at >= ?`, [userId, now() - 90 * DAY])).n);
    const score = clamp(Math.round((50 + Number(row.s) - infractions * 10) * 10) / 10, 0, 100);
    const label = score >= 80 ? 'Exemplar' : score >= 65 ? 'Confiável'
      : score >= 45 ? 'Neutro' : score >= 30 ? 'Em observação' : 'Baixa confiança';
    return { score, label, events: Number(row.n), infractions90d: infractions,
      note: 'Base 50 + fatos do servidor (contratos, projetos, avaliações de '
        + 'transações reais) − infrações confirmadas recentes. Contestável.' };
  }
  async function addReputation(userId, delta, reason, sourceType, sourceId) {
    if (!delta) return;
    await db.run(`INSERT INTO soc_reputation_events
      (user_id, delta, reason, source_type, source_id, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
      [userId, round2(delta), String(reason).slice(0, 200), sourceType,
       sourceId ?? null, now()]);
  }
  async function participationOf(userId) {
    const count = async (sql, params) => Number((await db.get(sql, params)).n);
    return {
      organizations: await count(
        'SELECT COUNT(*) AS n FROM soc_org_members WHERE user_id = ?', [userId]),
      contractsCompleted: await count(
        `SELECT COUNT(*) AS n FROM soc_contracts WHERE status = 'completed'
         AND (proposer_id = ? OR counterparty_id = ?)`, [userId, userId]),
      marketTrades: await count(
        `SELECT COUNT(*) AS n FROM soc_market_tx WHERE seller_id = ? OR buyer_id = ?`,
        [userId, userId]),
      projectContributions: await count(
        'SELECT COUNT(*) AS n FROM soc_project_contributions WHERE user_id = ? AND status = ?',
        [userId, 'active']),
      treatiesActive: await count(
        `SELECT COUNT(*) AS n FROM soc_treaties WHERE status = 'active'
         AND (proposer_id = ? OR counterparty_id = ?)`, [userId, userId]),
    };
  }
  async function profileView(target, viewerId) {
    const profile = await ensureProfile(target.id);
    const privacy = privacyOf(profile);
    const isSelf = viewerId === target.id;
    const friend = isSelf || await areFriends(viewerId, target.id);
    const masterPublic = !!target.public_profile;
    const canSee = (field) => {
      if (isSelf) return true;
      if (!masterPublic && !friend) return false;
      const level = privacy[field];
      if (level === 'publico') return masterPublic || friend;
      if (level === 'amigos') return friend;
      return false;
    };
    const city = await db.get('SELECT * FROM cities WHERE user_id = ?', [target.id]);
    const loyalty = loyaltyTitleFor(target.created_at, now());
    const view = {
      userId: target.id, displayName: target.display_name,
      isGuest: !!target.is_guest, accountCreatedAt: target.created_at,
      avatarEmoji: profile.avatar_emoji, avatarColor: profile.avatar_color,
      title: profile.title || loyalty.title, loyaltyBadge: loyalty.badge,
      specialization: profile.specialization || null,
      isFriend: friend, isSelf,
    };
    if (canSee('bio')) view.bio = profile.bio || '';
    if (canSee('region')) view.region = profile.region || '';
    if (canSee('stats')) {
      view.stats = city ? { level: city.level, population: city.population,
        development: city.development, economy: city.economy } : null;
    }
    if (canSee('cities')) {
      let cities = [];
      if (city) {
        try {
          const save = JSON.parse(city.save_json);
          const list = (save.empire && save.empire.cities) || [];
          cities = list.length
            ? list.map((c) => ({ name: c.name || save.cityName,
              population: Math.floor(c.population || 0),
              specialization: c.specialization || null }))
            : [{ name: city.city_name, population: city.population,
              specialization: save.citySpecialization || null }];
        } catch { cities = [{ name: city.city_name, population: city.population }]; }
      }
      view.cities = cities;
    }
    if (canSee('achievements')) {
      view.achievements = city ? city.achievements : 0;
      view.loyaltyTitle = loyalty.title;
    }
    if (canSee('organizations')) {
      view.organizations = await db.all(
        `SELECT o.id, o.name, o.type, o.symbol, m.role FROM soc_org_members m
         JOIN soc_orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.name`,
        [target.id]);
    }
    if (canSee('reputation')) view.reputation = await reputationOf(target.id);
    if (canSee('history')) view.participation = await participationOf(target.id);
    if (isSelf) {
      view.privacy = privacy;
      view.mentorOptIn = !!profile.mentor_opt_in;
      let tutorial = {};
      try { tutorial = JSON.parse(profile.tutorial_json || '{}'); } catch { tutorial = {}; }
      view.tutorial = TUTORIAL_STEPS.map((s) => ({ ...s, done: !!tutorial[s.id] }));
    }
    return view;
  }
  async function markTutorial(userId, stepId) {
    if (!TUTORIAL_STEPS.some((s) => s.id === stepId)) return;
    const profile = await ensureProfile(userId);
    let tutorial = {};
    try { tutorial = JSON.parse(profile.tutorial_json || '{}'); } catch { tutorial = {}; }
    if (tutorial[stepId]) return;
    tutorial[stepId] = now();
    await db.run('UPDATE soc_profiles SET tutorial_json = ?, updated_at = ? WHERE user_id = ?',
      [JSON.stringify(tutorial), now(), userId]);
  }

  // ---------- limites / antifraude ----------
  async function accountLimits(userRow, cfg) {
    const city = await db.get('SELECT level FROM cities WHERE user_id = ?', [userRow.id]);
    const isNew = now() - userRow.created_at < 7 * DAY || !city || city.level < 3;
    return {
      isNewAccount: isNew,
      singleCap: isNew ? cfg.newAccountSingleCap : cfg.veteranSingleCap,
      dailyCap: isNew ? cfg.newAccountDailyCap : cfg.veteranDailyCap,
      note: isNew
        ? 'Proteção de novo jogador: limites menores de transação enquanto a conta é nova (menos de 7 dias ou cidade abaixo do nível 3). Isso protege você de exploração e de erros caros.'
        : 'Limites padrão de transação da sociedade.',
    };
  }
  async function checkTransferLimits(userRow, cfg, coins, kind) {
    if (coins <= 0) return;
    const limits = await accountLimits(userRow, cfg);
    if (coins > limits.singleCap) {
      throw socError(400,
        `Valor acima do limite por transação (${limits.singleCap} moedas). ${limits.note}`,
        'transfer_limit');
    }
    const used = Number((await db.get(
      `SELECT COALESCE(SUM(coins),0) AS s FROM soc_transfer_log
       WHERE user_id = ? AND created_at >= ?`, [userRow.id, now() - DAY])).s);
    if (used + coins > limits.dailyCap) {
      throw socError(429,
        `Limite diário de transferências atingido (${limits.dailyCap} moedas/24h).`,
        'daily_limit');
    }
  }
  async function logTransfer(userId, counterpartyId, kind, coins) {
    if (coins > 0) {
      await db.run(`INSERT INTO soc_transfer_log
        (user_id, counterparty_id, kind, coins, created_at) VALUES (?, ?, ?, ?, ?)`,
        [userId, counterpartyId ?? null, kind, Math.floor(coins), now()]);
    }
  }
  async function flagFraud(userId, kind, detail, severity = 'media') {
    const recent = await db.get(
      `SELECT id FROM soc_fraud_flags WHERE user_id = ? AND kind = ? AND status = 'open'
       AND created_at >= ?`, [userId, kind, now() - DAY]);
    if (recent) return;
    await db.run(`INSERT INTO soc_fraud_flags
      (user_id, kind, detail, severity, created_at) VALUES (?, ?, ?, ?, ?)`,
      [userId, kind, String(detail).slice(0, 400), severity, now()]);
    await audit(db, null, 'society.fraud.flag', `${kind} user=${userId}: ${detail}`);
  }
  // Heurísticas pós-transação: geram flag p/ revisão, nunca punem sozinhas.
  async function fraudSignalsAfterTrade(aId, bId, total) {
    const pair = await db.all(
      `SELECT seller_id, buyer_id, total FROM soc_market_tx
       WHERE created_at >= ? AND ((seller_id = ? AND buyer_id = ?)
        OR (seller_id = ? AND buyer_id = ?))`,
      [now() - DAY, aId, bId, bId, aId]);
    const directions = new Set(pair.map((t) => `${t.seller_id}->${t.buyer_id}`));
    if (pair.length >= 4 && directions.size > 1) {
      await flagFraud(aId, 'wash_trading_suspeito',
        `${pair.length} transações nos dois sentidos com a conta ${bId} em 24h.`);
      await flagFraud(bId, 'wash_trading_suspeito',
        `${pair.length} transações nos dois sentidos com a conta ${aId} em 24h.`);
    }
    const users = await db.all(
      'SELECT id, created_at, is_guest FROM users WHERE id IN (?, ?)', [aId, bId]);
    if (users.length === 2
      && Math.abs(users[0].created_at - users[1].created_at) < 10 * 60_000
      && users.some((u) => u.is_guest) && total >= 5000) {
      await flagFraud(aId, 'contas_relacionadas_suspeitas',
        `Transação de ${total} moedas com conta criada quase ao mesmo tempo (${bId}).`);
    }
    const burst = Number((await db.get(
      `SELECT COUNT(*) AS n FROM soc_transfer_log WHERE user_id = ? AND created_at >= ?`,
      [aId, now() - 3600_000])).n);
    if (burst >= 30) {
      await flagFraud(aId, 'rajada_operacoes',
        `${burst} operações econômicas em 1 hora (possível automação).`);
    }
  }
  function checkPriceBand(cfg, prices, resource, unitPrice) {
    const ref = prices[resource];
    const min = ref * cfg.priceBandMin;
    const max = ref * cfg.priceBandMax;
    if (!(unitPrice >= min && unitPrice <= max)) {
      throw socError(400,
        `Preço por unidade fora da faixa anti-manipulação: referência do mercado `
        + `mundial ${round2(ref)} moedas, faixa permitida ${round2(min)}–${round2(max)}.`,
        'price_band');
    }
    return ref;
  }
  async function treatyTaxFactor(aId, bId) {
    const row = await db.get(
      `SELECT id FROM soc_treaties WHERE status = 'active' AND type = 'comercial'
       AND ends_at > ? AND ((proposer_id = ? AND counterparty_id = ?)
        OR (proposer_id = ? AND counterparty_id = ?))`,
      [now(), aId, bId, bId, aId]);
    return row ? 0.5 : 1;
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `soc:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw socError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
      [userId, `soc:${key}`, JSON.stringify({ fingerprint, body }), now()]);
  }

  // ---------- organizações internacionais + governança ----------
  async function orgHistory(orgId, actorId, action, detail) {
    await db.run(`INSERT INTO soc_org_history (org_id, actor_id, action, detail, created_at)
      VALUES (?, ?, ?, ?, ?)`,
      [orgId, actorId ?? null, action, String(detail || '').slice(0, 300), now()]);
  }
  async function orgMember(orgId, userId) {
    return await db.get(
      'SELECT * FROM soc_org_members WHERE org_id = ? AND user_id = ?', [orgId, userId]);
  }
  async function orgView(org, viewerId, { detail = false } = {}) {
    const members = await db.all(
      `SELECT u.id AS userId, u.display_name AS displayName, m.role,
              m.joined_at AS joinedAt, c.city_name AS cityName, c.level
       FROM soc_org_members m JOIN users u ON u.id = m.user_id
       LEFT JOIN cities c ON c.user_id = u.id
       WHERE m.org_id = ?
       ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END,
         m.joined_at`, [org.id]);
    const mine = members.find((m) => m.userId === viewerId) || null;
    const view = {
      id: org.id, name: org.name, type: org.type,
      typeLabel: ORG_TYPES[org.type] || org.type, symbol: org.symbol,
      color: org.color, description: org.description, objectives: org.objectives,
      rules: org.rules, visibility: org.visibility, status: org.status,
      score: org.score, memberCount: members.length,
      myRole: mine ? mine.role : null, createdAt: org.created_at,
      members: mine ? members
        : members.map((m) => ({ displayName: m.displayName, role: m.role })),
    };
    if (detail) {
      view.history = await db.all(
        `SELECT id, actor_id AS actorId, action, detail, created_at AS createdAt
         FROM soc_org_history WHERE org_id = ? ORDER BY id DESC LIMIT 50`, [org.id]);
      view.projects = (await db.all(
        `SELECT * FROM soc_projects WHERE org_id = ? ORDER BY id DESC LIMIT 20`,
        [org.id])).map(projectView);
      if (mine && ['leader', 'officer'].includes(mine.role)) {
        view.pendingRequests = await db.all(
          `SELECT r.id, r.kind, r.user_id AS userId, u.display_name AS userName
           FROM soc_org_requests r JOIN users u ON u.id = r.user_id
           WHERE r.org_id = ? AND r.status = 'pending' AND r.kind = 'request'`,
          [org.id]);
      }
    }
    return view;
  }
  async function ensureOrgChannel(org) {
    let channel = await db.get(
      "SELECT * FROM soc_channels WHERE kind = 'org' AND org_id = ?", [org.id]);
    if (!channel) {
      const info = await db.run(
        `INSERT INTO soc_channels (kind, org_id, name, created_by, created_at)
         VALUES ('org', ?, ?, ?, ?)`, [org.id, org.name, org.created_by, now()]);
      channel = await db.get('SELECT * FROM soc_channels WHERE id = ?',
        [Number(info.lastInsertRowid)]);
    }
    const members = await db.all(
      'SELECT user_id, role FROM soc_org_members WHERE org_id = ?', [org.id]);
    for (const m of members) {
      await db.run(`INSERT OR IGNORE INTO soc_channel_members
        (channel_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)`,
        [channel.id, m.user_id, m.role === 'member' ? 'member' : 'officer', now()]);
    }
    return channel;
  }

  function projectView(p) {
    const goalCoins = Number(p.goal_coins) || 0;
    const goalQty = Number(p.goal_qty) || 0;
    const coinPct = goalCoins ? clamp(p.raised_coins / goalCoins, 0, 1) : 1;
    const qtyPct = goalQty ? clamp(p.raised_qty / goalQty, 0, 1) : 1;
    const progressPct = Math.round(Math.min(coinPct, qtyPct) * 1000) / 10;
    return {
      id: p.id, ownerType: p.owner_type, ownerId: p.owner_id, orgId: p.org_id,
      kind: p.kind, kindLabel: PROJECT_KINDS[p.kind] || p.kind, title: p.title,
      description: p.description, goalCoins, goalResource: p.goal_resource,
      goalQty, raisedCoins: Number(p.raised_coins), raisedQty: Number(p.raised_qty),
      stages: p.stages,
      stage: Math.min(p.stages, 1 + Math.floor((progressPct / 100) * p.stages)),
      progressPct, status: p.status, rewardTitle: p.reward_title,
      refundRule: p.refund_rule,
      refundNote: 'Contribuição voluntária. Se o prazo vencer sem concluir, '
        + 'tudo é reembolsado integralmente para a cidade sincronizada de cada '
        + 'contribuinte (regra exibida antes de contribuir).',
      startsAt: p.starts_at, endsAt: p.ends_at, createdAt: p.created_at,
      completedAt: p.completed_at,
    };
  }
  // Expiração preguiçosa de projetos: reembolso integral registrado.
  async function expireProjects() {
    const expired = await db.all(
      `SELECT * FROM soc_projects WHERE status = 'open' AND ends_at <= ?`, [now()]);
    for (const p of expired) {
      const contributions = await db.all(
        `SELECT * FROM soc_project_contributions
         WHERE project_id = ? AND status = 'active'`, [p.id]);
      for (const c of contributions) {
        const loaded = await loadSave(c.user_id);
        if (loaded) {
          if (c.coins) creditCoins(loaded.save, c.coins);
          if (c.resource && c.qty) adjustSaveStock(loaded.save, c.resource, c.qty);
          await storeSave(c.user_id, loaded.save, `society-project-refund:${p.id}`);
        }
        await db.run(
          "UPDATE soc_project_contributions SET status = 'refunded' WHERE id = ?", [c.id]);
        await notify(db, c.user_id, 'news', 'Projeto expirado — reembolso',
          `"${p.title}" não concluiu no prazo e sua contribuição foi reembolsada.`);
      }
      await db.run("UPDATE soc_projects SET status = 'expired' WHERE id = ?", [p.id]);
      await audit(db, null, 'society.project.expired', String(p.id));
    }
    return expired.length;
  }
  async function seedIntroProject() {
    const open = await db.get(
      `SELECT id FROM soc_projects WHERE owner_type = 'system'
       AND kind = 'introdutorio' AND status = 'open' AND ends_at > ?`, [now()]);
    if (open) return;
    await db.run(`INSERT INTO soc_projects
      (owner_type, kind, title, description, goal_coins, stages, reward_title,
       starts_at, ends_at, created_at)
      VALUES ('system', 'introdutorio', 'Farol da Sociedade Global',
       'Projeto introdutório coletivo: qualquer contribuição voluntária ajuda a '
       || 'acender o farol que marca a entrada de novos impérios na sociedade.',
       5000, 3, 'Guardião do Farol', ?, ?, ?)`,
      [now(), now() + 30 * DAY, now()]);
  }

  // Propostas vencidas fecham sozinhas na leitura (resultado registrado).
  async function closeDueProposals(orgId = null) {
    const due = await db.all(
      `SELECT * FROM soc_proposals WHERE status = 'open' AND ends_at <= ?
       ${orgId ? 'AND org_id = ?' : ''}`,
      orgId ? [now(), orgId] : [now()]);
    for (const p of due) await closeProposal(p, null);
    return due.length;
  }
  async function closeProposal(p, actorId) {
    const members = Number((await db.get(
      'SELECT COUNT(*) AS n FROM soc_org_members WHERE org_id = ?', [p.org_id])).n);
    const votes = await db.all(
      'SELECT vote, COUNT(*) AS n FROM soc_votes WHERE proposal_id = ? GROUP BY vote',
      [p.id]);
    const tally = { sim: 0, nao: 0, abstencao: 0 };
    const candidates = {};
    for (const v of votes) {
      if (v.vote in tally) tally[v.vote] = Number(v.n);
      else candidates[v.vote] = Number(v.n);
    }
    const totalVotes = votes.reduce((s, v) => s + Number(v.n), 0);
    const quorumNeeded = Math.max(1, Math.ceil((members * p.quorum_pct) / 100));
    const quorumMet = totalVotes >= quorumNeeded;
    let status = 'rejected';
    let outcome = '';
    if (!quorumMet) {
      status = 'expired';
      outcome = `Quórum não atingido (${totalVotes}/${quorumNeeded} votos). Nenhuma decisão foi aplicada.`;
    } else if (p.kind === 'eleicao') {
      const winner = Object.entries(candidates).sort((a, b) => b[1] - a[1])[0];
      if (winner) {
        const winnerId = int(winner[0].replace('candidato:', ''));
        const isMember = await orgMember(p.org_id, winnerId);
        if (isMember) {
          await db.run(
            "UPDATE soc_org_members SET role = 'officer' WHERE org_id = ? AND role = 'leader'",
            [p.org_id]);
          await db.run(
            "UPDATE soc_org_members SET role = 'leader' WHERE org_id = ? AND user_id = ?",
            [p.org_id, winnerId]);
          status = 'passed';
          outcome = `Eleição concluída: conta ${winnerId} assume a liderança com ${winner[1]} voto(s).`;
        } else {
          outcome = 'Candidato vencedor não é mais membro; liderança mantida.';
        }
      } else {
        outcome = 'Eleição sem votos em candidatos; liderança mantida.';
      }
    } else if (tally.sim > tally.nao) {
      status = 'passed';
      outcome = `Aprovada por ${tally.sim}×${tally.nao}. Registro de governança; `
        + 'nenhum recurso foi transferido automaticamente.';
      if (p.kind === 'projeto') {
        let payload = {};
        try { payload = JSON.parse(p.payload_json || '{}'); } catch { payload = {}; }
        if (payload.projectTitle) {
          const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?', [p.org_id]);
          await db.run(`INSERT INTO soc_projects
            (owner_type, org_id, kind, title, description, goal_coins, stages,
             reward_title, starts_at, ends_at, created_by, created_at)
            VALUES ('org', ?, ?, ?, ?, ?, 3, ?, ?, ?, ?, ?)`,
            [p.org_id, PROJECT_KINDS[payload.projectKind] ? payload.projectKind : 'infraestrutura',
             cleanText(payload.projectTitle, 80),
             `Projeto aprovado por votação em ${org ? org.name : 'organização'}. Contribuição voluntária.`,
             clamp(int(payload.goalCoins, 10000), 100, 5_000_000),
             cleanText(payload.rewardTitle, 60),
             now(), now() + clamp(int(payload.days, 30), 1, 180) * DAY,
             p.author_id, now()]);
          outcome += ' Projeto coletivo criado (contribuições voluntárias).';
        }
      }
    } else {
      outcome = `Rejeitada por ${tally.nao}×${tally.sim}.`;
    }
    const result = { tally, candidates, totalVotes, members, quorumNeeded,
      quorumMet, outcome };
    await db.run(
      `UPDATE soc_proposals SET status = ?, result_json = ?, closed_at = ? WHERE id = ?`,
      [status, JSON.stringify(result), now(), p.id]);
    await orgHistory(p.org_id, actorId, 'proposta.encerrada',
      `#${p.id} ${p.title}: ${outcome}`);
    await audit(db, actorId, 'society.proposal.close', `${p.id}:${status}`);
    return { ...p, status, result, result_json: JSON.stringify(result),
      closed_at: now() };
  }
  function proposalView(p, myVote) {
    let result = null;
    try { result = p.result_json ? JSON.parse(p.result_json) : null; } catch { result = null; }
    let payload = {};
    try { payload = JSON.parse(p.payload_json || '{}'); } catch { payload = {}; }
    return { id: p.id, orgId: p.org_id, authorId: p.author_id, kind: p.kind,
      title: p.title, body: p.body, payload, quorumPct: p.quorum_pct,
      endsAt: p.ends_at, status: p.status, result, myVote: myVote || null,
      createdAt: p.created_at, closedAt: p.closed_at,
      note: 'Votação registra decisão coletiva; nunca transfere recursos automaticamente.' };
  }

  // ---------- contratos / investimentos ----------
  function contractView(c, viewerId) {
    return { id: c.id, proposerId: c.proposer_id, counterpartyId: c.counterparty_id,
      resource: c.resource, resourceName: WORLD_COMMODITIES[c.resource]?.name,
      qty: c.qty, totalPrice: c.total_price,
      unitPrice: round2(c.total_price / c.qty), stages: c.stages,
      deliveredQty: c.delivered_qty, escrowCoins: c.escrow_coins,
      penaltyPct: c.penalty_pct, deadlineAt: c.deadline_at, status: c.status,
      breakReason: c.break_reason, createdAt: c.created_at,
      role: viewerId === c.proposer_id ? 'comprador'
        : viewerId === c.counterparty_id ? 'vendedor' : null,
      note: 'Comprador deposita o total em escrow ao aceitar; cada entrega '
        + 'libera a parte proporcional (menos a taxa). Quebra/prazo vencido: '
        + 'reembolso do escrow restante + multa limitada pré-acordada.' };
  }
  // Prazo vencido com entrega incompleta = quebra do vendedor (regra prévia).
  async function expireContracts() {
    const due = await db.all(
      `SELECT * FROM soc_contracts WHERE status = 'active' AND deadline_at <= ?`, [now()]);
    for (const c of due) await breakContract(c, c.counterparty_id, 'prazo vencido sem entrega completa');
    const stale = await db.all(
      `SELECT * FROM soc_contracts WHERE status = 'proposed' AND deadline_at <= ?`, [now()]);
    for (const c of stale) {
      await db.run(
        "UPDATE soc_contracts SET status = 'expired', closed_at = ?, updated_at = ? WHERE id = ?",
        [now(), now(), c.id]);
    }
    return due.length + stale.length;
  }
  async function breakContract(c, breakerId, reason) {
    const buyerId = c.proposer_id;
    const sellerId = c.counterparty_id;
    const penalty = Math.floor((c.total_price * c.penalty_pct) / 100);
    let penaltyPaid = 0;
    const breaker = await loadSave(breakerId);
    const otherId = breakerId === buyerId ? sellerId : buyerId;
    const other = await loadSave(otherId);
    if (breaker && other) {
      penaltyPaid = Math.min(penalty, Math.floor(breaker.save.coins));
      debitCoins(breaker.save, penaltyPaid);
      creditCoins(other.save, penaltyPaid);
    }
    // Escrow restante volta ao comprador (sempre), menos nada: a multa é à parte.
    let refunded = 0;
    if (c.escrow_coins > 0) {
      const buyer = buyerId === breakerId ? breaker : other;
      if (buyer) { creditCoins(buyer.save, c.escrow_coins); refunded = c.escrow_coins; }
    }
    if (breaker) await storeSave(breakerId, breaker.save, `society-contract-break:${c.id}`);
    if (other) await storeSave(otherId, other.save, `society-contract-break:${c.id}`);
    await db.run(
      `UPDATE soc_contracts SET status = 'broken', escrow_coins = 0,
       break_reason = ?, closed_at = ?, updated_at = ? WHERE id = ?`,
      [`${reason} (multa ${penaltyPaid}/${penalty} moedas)`, now(), now(), c.id]);
    await addReputation(breakerId, -8, `Contrato #${c.id} quebrado: ${reason}`,
      'contrato', c.id);
    await notify(db, otherId, 'news', 'Contrato quebrado',
      `O contrato #${c.id} foi quebrado (${reason}). Escrow reembolsado: ${refunded}; multa recebida: ${penaltyPaid}.`);
    await audit(db, breakerId, 'society.contract.break', `${c.id}:${reason}`);
    return { penalty, penaltyPaid, refunded };
  }
  function investmentView(i, viewerId) {
    return { id: i.id, investorId: i.investor_id, investeeId: i.investee_id,
      amount: i.amount, termDays: i.term_days, status: i.status,
      baselineEconomy: i.baseline_economy, payout: i.payout,
      createdAt: i.created_at, maturesAt: i.matures_at,
      role: viewerId === i.investor_id ? 'investidor'
        : viewerId === i.investee_id ? 'investido' : null,
      riskNote: 'Investimento sem garantia: o retorno depende do crescimento '
        + 'da economia do império investido e é pago do caixa dele. Pode '
        + 'render menos que o principal ou não ser pago integralmente.' };
  }
  async function settleInvestment(inv) {
    const city = await db.get('SELECT economy FROM cities WHERE user_id = ?',
      [inv.investee_id]);
    const currentEconomy = city ? Number(city.economy) : 0;
    const growth = inv.baseline_economy > 0
      ? clamp((currentEconomy - inv.baseline_economy) / inv.baseline_economy, -0.5, 0.5)
      : 0;
    const due = Math.max(0, Math.floor(inv.amount * (1 + growth)));
    const investee = await loadSave(inv.investee_id);
    const investor = await loadSave(inv.investor_id);
    let paid = 0;
    if (investee && investor) {
      paid = Math.min(due, Math.floor(investee.save.coins));
      debitCoins(investee.save, paid);
      creditCoins(investor.save, paid);
      await storeSave(inv.investee_id, investee.save, `society-investment-settle:${inv.id}`);
      await storeSave(inv.investor_id, investor.save, `society-investment-settle:${inv.id}`);
    }
    const status = paid >= due ? 'matured' : 'defaulted';
    await db.run(
      `UPDATE soc_investments SET status = ?, payout = ?, closed_at = ? WHERE id = ?`,
      [status, paid, now(), inv.id]);
    await addReputation(inv.investee_id, status === 'matured' ? 2 : -6,
      status === 'matured' ? `Investimento #${inv.id} honrado`
        : `Investimento #${inv.id} não pago integralmente`, 'investimento', inv.id);
    await audit(db, null, 'society.investment.settle', `${inv.id}:${status}:${paid}/${due}`);
    return { due, paid, growth: round2(growth * 100), status };
  }

  // ---------- marketplace internacional ----------
  function orderView(o, viewerId) {
    return { id: o.id, ownerId: o.owner_id, side: o.side, resource: o.resource,
      resourceName: WORLD_COMMODITIES[o.resource]?.name,
      emoji: WORLD_COMMODITIES[o.resource]?.emoji,
      qty: o.qty, remainingQty: o.remaining_qty, unitPrice: o.unit_price,
      total: Math.floor(o.unit_price * o.remaining_qty),
      status: o.status, expiresAt: o.expires_at, createdAt: o.created_at,
      mine: viewerId === o.owner_id };
  }
  async function expireOrders() {
    const due = await db.all(
      `SELECT * FROM soc_market_orders WHERE status = 'open' AND expires_at <= ?`, [now()]);
    for (const o of due) await cancelOrder(o, 'expired');
    return due.length;
  }
  async function cancelOrder(o, status = 'cancelled') {
    const loaded = await loadSave(o.owner_id);
    if (loaded) {
      if (o.side === 'sell' && o.remaining_qty > 0) {
        adjustSaveStock(loaded.save, o.resource, o.remaining_qty);
      }
      if (o.side === 'buy' && o.escrow_coins > 0) creditCoins(loaded.save, o.escrow_coins);
      await storeSave(o.owner_id, loaded.save, `society-market-${status}:${o.id}`);
    }
    await db.run(
      `UPDATE soc_market_orders SET status = ?, escrow_coins = 0 WHERE id = ?`,
      [status, o.id]);
    await db.run(
      "UPDATE soc_counteroffers SET status = 'expired' WHERE order_id = ? AND status = 'pending'",
      [o.id]);
  }
  // Executa compra/venda contra uma ordem aberta (total ou parcial).
  // buyer/seller já resolvidos; preço unitário pode vir de contraoferta aceita.
  async function executeTrade({ order, buyerId, sellerId, qty, unitPrice, cfg }) {
    const total = Math.floor(unitPrice * qty);
    if (total < 1) throw socError(400, 'Valor total da transação inválido.');
    const buyer = await requireSave(buyerId);
    const seller = await requireSave(sellerId);
    const factor = await treatyTaxFactor(buyerId, sellerId);
    // Fase 12: sanções geopolíticas ativas contra o vendedor somam-se à
    // taxa de exportação (teto coordenado), como sumidouro transparente
    // registrado na transação; cessação do conflito reverte. Consulta
    // defensiva: backup antigo pode não ter as tabelas geo_*.
    let sanctionPct = 0;
    try {
      const capRow = await db.get(
        "SELECT value FROM geo_settings WHERE key = 'coordinatedImpactCapPct'");
      const cap = capRow && Number.isFinite(Number(capRow.value))
        ? Number(capRow.value) : 15;
      const sanctionRow = await db.get(
        `SELECT COALESCE(SUM(export_impact_pct),0) AS s FROM geo_conflicts
         WHERE target_type = 'player' AND target_id = ?
         AND status IN ('active','mediacao','negociacao') AND ends_at > ?`,
        [String(sellerId), now()]);
      sanctionPct = Math.min(cap, Number(sanctionRow?.s) || 0);
    } catch { sanctionPct = 0; }
    const tax = Math.floor(total * (cfg.marketTaxRate * factor + sanctionPct / 100));
    if (order.side === 'sell') {
      // Estoque já está em escrow na ordem; comprador paga agora.
      debitCoins(buyer.save, total);
      creditCoins(seller.save, total - tax);
      adjustSaveStock(buyer.save, order.resource, qty);
    } else {
      // Moedas já estão em escrow na ordem (ao preço da ordem). Diferença de
      // contraoferta: cobra/devolve a diferença ao comprador.
      const escrowPart = Math.floor(order.unit_price * qty);
      const diff = total - escrowPart;
      if (diff > 0) debitCoins(buyer.save, diff);
      else if (diff < 0) creditCoins(buyer.save, -diff);
      debitStock(seller.save, order.resource, qty);
      creditCoins(seller.save, total - tax);
      order.escrow_coins = Math.max(0, order.escrow_coins - escrowPart);
    }
    const remaining = order.remaining_qty - qty;
    const buyerRevision = await storeSave(buyerId, buyer.save, `society-market-buy:${order.id}`);
    const sellerRevision = await storeSave(sellerId, seller.save, `society-market-sell:${order.id}`);
    if (buyerRevision === null || sellerRevision === null) {
      throw socError(422, 'Save inválido na transação.');
    }
    await db.run(
      `UPDATE soc_market_orders SET remaining_qty = ?, escrow_coins = ?,
       status = ? WHERE id = ?`,
      [remaining, order.side === 'buy' ? order.escrow_coins : 0,
       remaining <= 0 ? 'filled' : 'open', order.id]);
    if (remaining <= 0) {
      await db.run(
        "UPDATE soc_counteroffers SET status = 'expired' WHERE order_id = ? AND status = 'pending'",
        [order.id]);
    }
    const info = await db.run(
      `INSERT INTO soc_market_tx
       (order_id, seller_id, buyer_id, resource, qty, unit_price, total, tax, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [order.id, sellerId, buyerId, order.resource, qty, unitPrice, total, tax, now()]);
    const txId = Number(info.lastInsertRowid);
    await logTransfer(buyerId, sellerId, 'market_buy', total);
    await logTransfer(sellerId, buyerId, 'market_sell', total - tax);
    await fraudSignalsAfterTrade(buyerId, sellerId, total);
    await audit(db, buyerId, 'society.market.trade',
      `tx=${txId} ${order.resource}x${qty}@${unitPrice} total=${total} tax=${tax}`
      + (sanctionPct > 0 ? ` sanctionPct=${round2(sanctionPct)}` : ''));
    return { txId, total, tax, taxRate: round2(cfg.marketTaxRate * factor),
      sanctionPct: round2(sanctionPct),
      effectiveTaxRate: Math.round(
        (cfg.marketTaxRate * factor + sanctionPct / 100) * 10000) / 10000,
      qty, unitPrice, remainingQty: remaining, revision: buyerRevision };
  }

  // ---------- diplomacia entre jogadores / influência ----------
  async function expireTreaties() {
    const due = await db.all(
      `SELECT id FROM soc_treaties WHERE status = 'active' AND ends_at <= ?`, [now()]);
    for (const t of due) {
      await db.run("UPDATE soc_treaties SET status = 'expired', updated_at = ? WHERE id = ?",
        [now(), t.id]);
    }
    return due.length;
  }
  function treatyView(t, viewerId) {
    let conditions = {};
    try { conditions = JSON.parse(t.conditions_json || '{}'); } catch { conditions = {}; }
    return { id: t.id, proposerId: t.proposer_id, counterpartyId: t.counterparty_id,
      type: t.type, typeLabel: TREATY_TYPES[t.type] || t.type, conditions,
      durationDays: t.duration_days, status: t.status, parentId: t.parent_id,
      startsAt: t.starts_at, endsAt: t.ends_at, createdAt: t.created_at,
      mine: viewerId === t.proposer_id || viewerId === t.counterparty_id,
      effectNote: t.type === 'comercial'
        ? 'Efeito real: taxa do marketplace/contratos entre os signatários cai pela metade enquanto vigente.'
        : t.type === 'cientifico'
          ? 'Efeito real: contribuições dos signatários a projetos coletivos contam +5% de progresso enquanto vigente.'
          : 'Efeito real: influência diplomática e registro público da relação; nenhum recurso é transferido.',
    };
  }
  async function influenceRanking(limit = 50) {
    const rows = await db.all(
      `SELECT u.id AS userId, u.display_name AS displayName,
        (SELECT COUNT(*) FROM soc_treaties t WHERE t.status = 'active'
          AND (t.proposer_id = u.id OR t.counterparty_id = u.id)) AS treaties,
        (SELECT COUNT(*) FROM soc_org_members m WHERE m.user_id = u.id) AS orgs,
        (SELECT COALESCE(SUM(coins),0) FROM soc_project_contributions c
          WHERE c.user_id = u.id AND c.status = 'active') AS contributed
       FROM users u WHERE u.role = 'player' AND u.public_profile = 1`);
    const out = [];
    for (const r of rows) {
      const rep = await reputationOf(r.userId);
      const influence = Math.round(
        Number(r.treaties) * 20 + Number(r.orgs) * 10
        + Math.min(50, Number(r.contributed) / 1000) + rep.score / 2);
      out.push({ userId: r.userId, displayName: r.displayName,
        treaties: Number(r.treaties), organizations: Number(r.orgs),
        contributedCoins: Number(r.contributed), reputation: rep.score, influence });
    }
    out.sort((a, b) => b.influence - a.influence);
    return out.slice(0, limit);
  }

  // ---------- competições normalizadas ----------
  function competitionRaw(category, city, save, contributed) {
    const stats = (save && save.stats) || {};
    const w = (save && save.world) || {};
    const science = w.science || {};
    const culture = w.culture || {};
    const env = w.env || {};
    const social = w.social || {};
    switch (category) {
      case 'economia': return Number(city?.economy || 0);
      case 'qualidade_vida':
        return Math.round((Number(city?.population || 0))
          * (0.5 + clamp(Number(social.idh ?? social.hdi ?? 50), 0, 100) / 100));
      case 'ciencia':
        return Math.round(Number(science.points || science.research || 0)
          + (Array.isArray(science.completed) ? science.completed.length * 100 : 0)
          + Number(w.eraIndex || 0) * 250);
      case 'sustentabilidade':
        return Math.round(clamp(Number(env.sustainability ?? env.score ?? 50), 0, 100) * 10
          + Number(stats.crisesResolved || 0) * 5);
      case 'infraestrutura': return Number(city?.development || 0);
      case 'logistica':
        return Math.round(Number(stats.goodsProduced || 0) + Number(stats.rawProduced || 0));
      case 'cultura':
        return Math.round(clamp(Number(culture.score ?? culture.total ?? 0), 0, 1000)
          + Number(city?.achievements || 0) * 10);
      case 'projetos': return Math.round(contributed);
      case 'sazonal':
        return Math.round(Number(stats.collected || 0) / 100 + Number(city?.development || 0));
      default: return 0;
    }
  }
  // Normalização transparente: reduz vantagem de conta antiga/cidade grande.
  function normalizedScore(raw, accountCreatedAt, cityLevel) {
    const ageDays = Math.max(0, (now() - accountCreatedAt) / DAY);
    const divisor = (1 + Math.log10(1 + ageDays)) * (1 + Math.max(0, cityLevel - 1) * 0.05);
    return round2(raw / divisor);
  }
  async function refreshCompetitionEntries(comp) {
    const entries = await db.all(
      'SELECT * FROM soc_competition_entries WHERE competition_id = ?', [comp.id]);
    for (const e of entries) {
      const userRow = await db.get('SELECT created_at FROM users WHERE id = ?', [e.user_id]);
      const city = await db.get('SELECT * FROM cities WHERE user_id = ?', [e.user_id]);
      let save = null;
      try { save = city ? JSON.parse(city.save_json) : null; } catch { save = null; }
      const contributed = Number((await db.get(
        `SELECT COALESCE(SUM(coins),0) AS s FROM soc_project_contributions
         WHERE user_id = ? AND status = 'active'`, [e.user_id])).s);
      const raw = competitionRaw(comp.category, city, save, contributed);
      const score = normalizedScore(raw, userRow ? userRow.created_at : now(),
        city ? city.level : 1);
      await db.run(
        `UPDATE soc_competition_entries SET raw_score = ?, score = ?, updated_at = ?
         WHERE competition_id = ? AND user_id = ?`,
        [raw, score, now(), comp.id, e.user_id]);
    }
  }
  async function seedCompetitions() {
    const open = await db.get(
      `SELECT id FROM soc_competitions WHERE status = 'open' AND ends_at > ?`, [now()]);
    if (open) return;
    const cats = ['economia', 'qualidade_vida', 'ciencia', 'sustentabilidade',
      'infraestrutura', 'logistica', 'cultura', 'projetos', 'sazonal'];
    for (const category of cats) {
      await db.run(`INSERT INTO soc_competitions
        (category, title, starts_at, ends_at, reward_title, created_at)
        VALUES (?, ?, ?, ?, ?, ?)`,
        [category, `${COMPETITION_CATEGORIES[category]} — Temporada da Sociedade`,
         now(), now() + 14 * DAY, `Destaque: ${COMPETITION_CATEGORIES[category]}`, now()]);
    }
  }

  // ---------- eventos globais compartilhados ----------
  const GLOBAL_EVENT_TEMPLATES = [
    { kind: 'ambiental', title: 'Campanha Global de Restauração',
      description: 'Impérios contribuem voluntariamente para restaurar ecossistemas do mundo vivo.',
      goalCoins: 50000, effect: { market: 'alimentos', shockSupply: 1.1 } },
    { kind: 'cientifico', title: 'Grande Descoberta Coletiva',
      description: 'Financiamento coletivo de pesquisa aberta entre impérios.',
      goalCoins: 80000, effect: { market: 'tecnologicos', shockSupply: 1.1 } },
    { kind: 'feira', title: 'Feira Comercial Internacional',
      description: 'Feira que aquece o comércio entre impérios e civilizações.',
      goalCoins: 40000, effect: { market: 'industriais', shockDemand: 1.1 } },
    { kind: 'espacial', title: 'Janela de Lançamento Compartilhada',
      description: 'Cooperação espacial voluntária entre impérios avançados e iniciantes.',
      goalCoins: 120000, effect: { market: 'estrategicos', shockSupply: 1.08 } },
    { kind: 'festival', title: 'Festival Internacional das Cidades',
      description: 'Celebração cultural global; participação totalmente opcional.',
      goalCoins: 30000, effect: { market: 'industriais', shockDemand: 1.05 } },
  ];
  async function seedGlobalEvent() {
    const open = await db.get(
      `SELECT id FROM soc_global_events WHERE status = 'open' AND ends_at > ?`, [now()]);
    if (open) return;
    const week = Math.floor(now() / (7 * DAY));
    const tpl = GLOBAL_EVENT_TEMPLATES[week % GLOBAL_EVENT_TEMPLATES.length];
    await db.run(`INSERT INTO soc_global_events
      (kind, title, description, goal_coins, goal_contributors, effect_json,
       starts_at, ends_at, created_at)
      VALUES (?, ?, ?, ?, 3, ?, ?, ?, ?)`,
      [tpl.kind, tpl.title, tpl.description, tpl.goalCoins,
       JSON.stringify(tpl.effect), now(), now() + 7 * DAY, now()]);
  }
  function globalEventView(e) {
    let effect = {};
    try { effect = JSON.parse(e.effect_json || '{}'); } catch { effect = {}; }
    return { id: e.id, kind: e.kind, kindLabel: GLOBAL_EVENT_KINDS[e.kind] || e.kind,
      title: e.title, description: e.description, goalCoins: e.goal_coins,
      raisedCoins: Number(e.raised_coins), goalContributors: e.goal_contributors,
      contributors: Number(e.contributors), status: e.status, effect,
      startsAt: e.starts_at, endsAt: e.ends_at, completedAt: e.completed_at,
      progressPct: e.goal_coins
        ? Math.round(clamp(e.raised_coins / e.goal_coins, 0, 1) * 1000) / 10 : 0,
      note: 'Participação opcional: nenhum conteúdo essencial é perdido por não participar.' };
  }
  // Efeito no mundo vivo aplicado DEPOIS do commit (histórico + choque).
  async function applyGlobalEventWorldEffect(event) {
    if (!world) return;
    let effect = {};
    try { effect = JSON.parse(event.effect_json || '{}'); } catch { effect = {}; }
    try {
      await world.mutate(now(), async ({ state }) => {
        if (effect.market && state.markets[effect.market]) {
          if (effect.shockSupply) {
            state.markets[effect.market].shockSupply =
              clamp((state.markets[effect.market].shockSupply || 1) * effect.shockSupply, 0.3, 2);
          }
          if (effect.shockDemand) {
            state.markets[effect.market].shockDemand =
              clamp((state.markets[effect.market].shockDemand || 1) * effect.shockDemand, 0.3, 2);
          }
        }
        return { changed: true, result: { ok: true },
          history: [{ day: state.day, category: 'sociedade', region: null, civId: null,
            title: `Evento global concluído: ${event.title}`,
            body: 'Impérios de jogadores concluíram o objetivo coletivo; '
              + 'o efeito foi registrado nos mercados do mundo vivo.' }] };
      });
    } catch { /* mundo indisponível não desfaz o evento já concluído */ }
  }

  // ---------- canais (organização/grupo) ----------
  async function channelView(channel, userId) {
    const member = await db.get(
      'SELECT role FROM soc_channel_members WHERE channel_id = ? AND user_id = ?',
      [channel.id, userId]);
    const count = Number((await db.get(
      'SELECT COUNT(*) AS n FROM soc_channel_members WHERE channel_id = ?',
      [channel.id])).n);
    return { id: channel.id, kind: channel.kind, orgId: channel.org_id,
      name: channel.name, memberCount: count, myRole: member ? member.role : null,
      createdAt: channel.created_at };
  }

  // ---------- roteador principal ----------
  async function handle({ method, path, url, body = {}, user }) {
    const isSociety = path.startsWith('/api/society/');
    const isAdminSociety = path.startsWith('/api/admin/society/');
    if (!isSociety && !isAdminSociety) return null;
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (isAdminSociety && user.role !== 'admin') {
      return { status: 403, body: { error: 'Acesso restrito à administração.' } };
    }
    const prices = await referencePrices();
    const cfg = await settings();
    const pendingWorldEffects = [];
    try {
      const result = await withLock(async () => {
        if (method === 'GET') return routeGet();
        return db.transaction(() => routeMutate());
      });
      for (const event of pendingWorldEffects) {
        await applyGlobalEventWorldEffect(event);
      }
      return result;
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message, ...(err.code ? { code: err.code } : {}) } };
      }
      throw err;
    }

    async function routeGet() {
      // Leituras que encerram vencidos rodam em transação (reembolso etc.).
      const needsExpiry = ['/api/society/overview', '/api/society/market',
        '/api/society/contracts', '/api/society/projects', '/api/society/treaties',
        '/api/society/global-events', '/api/society/competitions'].includes(path)
        || /^\/api\/society\/orgs\/\d+\/proposals$/.test(path);
      if (needsExpiry) {
        return db.transaction(async () => {
          await expireOrders(); await expireContracts(); await expireProjects();
          await expireTreaties(); await closeDueProposals();
          await seedIntroProject(); await seedGlobalEvent(); await seedCompetitions();
          return dispatchGet();
        });
      }
      return dispatchGet();
    }

    async function dispatchGet() {
      if (path === '/api/society/overview') {
        const profile = await profileView(user, user.id);
        const myOrgs = await db.all(
          `SELECT o.*, m.role AS my_role FROM soc_org_members m
           JOIN soc_orgs o ON o.id = m.org_id WHERE m.user_id = ? ORDER BY o.name`,
          [user.id]);
        const recommendedRows = await db.all(
          `SELECT * FROM soc_orgs
           WHERE status = 'active' AND visibility IN ('open','request')
             AND id NOT IN (SELECT org_id FROM soc_org_members WHERE user_id = ?)
           ORDER BY score DESC, id LIMIT 20`,
          [user.id]);
        for (const o of recommendedRows) {
          o.member_count = Number((await db.get(
            'SELECT COUNT(*) AS n FROM soc_org_members WHERE org_id = ?',
            [o.id])).n);
        }
        const recommended = recommendedRows
          .sort((a, b) => (b.member_count - a.member_count)
            || (b.score - a.score) || (a.id - b.id)).slice(0, 5);
        const limits = await accountLimits(user, cfg);
        return ok({
          serverNow: now(), profile, limits,
          settings: { marketTaxRate: cfg.marketTaxRate,
            contractTaxRate: cfg.contractTaxRate,
            priceBand: [cfg.priceBandMin, cfg.priceBandMax] },
          referencePrices: Object.fromEntries(Object.entries(prices).map(([k, v]) => [k, {
            price: round2(v), name: WORLD_COMMODITIES[k].name,
            emoji: WORLD_COMMODITIES[k].emoji }])),
          myOrganizations: await Promise.all(myOrgs.map((o) => orgView(o, user.id))),
          recommendedOrganizations: await Promise.all(
            recommended.map((o) => orgView(o, user.id))),
          recommendationNote: 'Recomendadas por organizações abertas com mais '
            + 'membros e pontuação — critério transparente, sem pagamento.',
          pending: {
            orgInvites: await db.all(
              `SELECT r.id, r.org_id AS orgId, o.name AS orgName
               FROM soc_org_requests r JOIN soc_orgs o ON o.id = r.org_id
               WHERE r.user_id = ? AND r.kind = 'invite' AND r.status = 'pending'`,
              [user.id]),
            contracts: Number((await db.get(
              `SELECT COUNT(*) AS n FROM soc_contracts WHERE status IN ('proposed','active')
               AND (proposer_id = ? OR counterparty_id = ?)`, [user.id, user.id])).n),
            treaties: Number((await db.get(
              `SELECT COUNT(*) AS n FROM soc_treaties WHERE status = 'proposed'
               AND counterparty_id = ?`, [user.id])).n),
          },
          globalEvents: (await db.all(
            `SELECT * FROM soc_global_events WHERE status = 'open'
             ORDER BY ends_at LIMIT 5`)).map(globalEventView),
          honestyNote: 'Sociedade recém-aberta: com poucos jogadores reais, '
            + 'mercado/organizações/competição começam vazios. Nada aqui é simulado.',
        });
      }
      if (path === '/api/society/profile/me') {
        return ok({ profile: await profileView(user, user.id),
          avatarOptions: { emojis: AVATAR_EMOJIS, colors: AVATAR_COLORS },
          privacyFields: PRIVACY_FIELDS });
      }
      const playerProfile = path.match(/^\/api\/society\/players\/(\d+)$/);
      if (playerProfile) {
        const targetId = Number(playerProfile[1]);
        const target = await db.get(
          "SELECT * FROM users WHERE id = ? AND role = 'player'", [targetId]);
        if (!target) throw socError(404, 'Jogador não encontrado.');
        if (targetId !== user.id && await isBlocked(user.id, targetId)) {
          throw socError(403, 'Perfil indisponível.');
        }
        return ok({ profile: await profileView(target, user.id) });
      }
      if (path === '/api/society/reputation/me') {
        return ok({ reputation: await reputationOf(user.id),
          events: await db.all(
            `SELECT id, delta, reason, source_type AS sourceType,
                    source_id AS sourceId, created_at AS createdAt
             FROM soc_reputation_events WHERE user_id = ? ORDER BY id DESC LIMIT 50`,
            [user.id]),
          contests: await db.all(
            `SELECT id, event_id AS eventId, reason, status, resolution,
                    created_at AS createdAt FROM soc_rep_contests
             WHERE user_id = ? ORDER BY id DESC LIMIT 20`, [user.id]) });
      }
      if (path === '/api/society/orgs') {
        const type = url.searchParams.get('type');
        const rows = await db.all(
          `SELECT o.* FROM soc_orgs o WHERE o.status = 'active'
           ${type && ORG_TYPES[type] ? 'AND o.type = ?' : ''}
           ORDER BY o.score DESC, o.id LIMIT 50`,
          type && ORG_TYPES[type] ? [type] : []);
        return ok({ organizations: await Promise.all(rows.map((o) => orgView(o, user.id))),
          types: ORG_TYPES,
          note: 'Você pode participar de várias organizações internacionais. '
            + 'A aliança legada (aba Alianças) continua separada.' });
      }
      const orgGet = path.match(/^\/api\/society\/orgs\/(\d+)$/);
      if (orgGet) {
        const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?', [Number(orgGet[1])]);
        if (!org) throw socError(404, 'Organização não encontrada.');
        return ok({ organization: await orgView(org, user.id, { detail: true }) });
      }
      const proposalsGet = path.match(/^\/api\/society\/orgs\/(\d+)\/proposals$/);
      if (proposalsGet) {
        const orgId = Number(proposalsGet[1]);
        if (!await orgMember(orgId, user.id)) {
          throw socError(403, 'Só membros veem as propostas da organização.');
        }
        const rows = await db.all(
          'SELECT * FROM soc_proposals WHERE org_id = ? ORDER BY id DESC LIMIT 50',
          [orgId]);
        const out = [];
        for (const p of rows) {
          const mine = await db.get(
            'SELECT vote FROM soc_votes WHERE proposal_id = ? AND user_id = ?',
            [p.id, user.id]);
          const tally = await db.all(
            'SELECT vote, COUNT(*) AS n FROM soc_votes WHERE proposal_id = ? GROUP BY vote',
            [p.id]);
          out.push({ ...proposalView(p, mine ? mine.vote : null),
            tally: Object.fromEntries(tally.map((t) => [t.vote, Number(t.n)])) });
        }
        return ok({ proposals: out });
      }
      if (path === '/api/society/market') {
        const resource = url.searchParams.get('resource');
        const side = url.searchParams.get('side');
        const filters = ["o.status = 'open'"];
        const params = [];
        if (resource && WORLD_COMMODITIES[resource]) {
          filters.push('o.resource = ?'); params.push(resource);
        }
        if (['buy', 'sell'].includes(side)) { filters.push('o.side = ?'); params.push(side); }
        const orders = await db.all(
          `SELECT o.*, u.display_name AS ownerName FROM soc_market_orders o
           JOIN users u ON u.id = o.owner_id
           WHERE ${filters.join(' AND ')}
           ORDER BY o.side, o.unit_price ASC LIMIT 100`, params);
        const visible = [];
        for (const o of orders) {
          if (o.owner_id === user.id || !await isBlocked(user.id, o.owner_id)) visible.push(o);
        }
        return ok({
          orders: visible.map((o) => ({ ...orderView(o, user.id),
            ownerName: o.ownerName,
            referencePrice: round2(prices[o.resource]) })),
          commodities: WORLD_COMMODITIES, taxRate: cfg.marketTaxRate,
          priceBand: [cfg.priceBandMin, cfg.priceBandMax],
          counteroffers: await db.all(
            `SELECT c.id, c.order_id AS orderId, c.from_id AS fromId,
                    c.unit_price AS unitPrice, c.qty, c.status,
                    c.created_at AS createdAt, o.owner_id AS orderOwnerId,
                    o.side AS orderSide, o.resource
             FROM soc_counteroffers c JOIN soc_market_orders o ON o.id = c.order_id
             WHERE c.status = 'pending' AND (c.from_id = ? OR o.owner_id = ?)
             ORDER BY c.id DESC LIMIT 50`, [user.id, user.id]),
          history: await db.all(
            `SELECT id, order_id AS orderId, seller_id AS sellerId, buyer_id AS buyerId,
                    resource, qty, unit_price AS unitPrice, total, tax, status,
                    created_at AS createdAt
             FROM soc_market_tx WHERE seller_id = ? OR buyer_id = ?
             ORDER BY id DESC LIMIT 50`, [user.id, user.id]),
          note: 'Escrow dos dois lados: venda reserva estoque, compra reserva '
            + 'moedas. Preço limitado à faixa do mercado mundial anti-manipulação.',
        });
      }
      if (path === '/api/society/contracts') {
        const rows = await db.all(
          `SELECT * FROM soc_contracts
           WHERE proposer_id = ? OR counterparty_id = ? ORDER BY id DESC LIMIT 50`,
          [user.id, user.id]);
        const investments = await db.all(
          `SELECT * FROM soc_investments
           WHERE investor_id = ? OR investee_id = ? ORDER BY id DESC LIMIT 50`,
          [user.id, user.id]);
        return ok({ contracts: rows.map((c) => contractView(c, user.id)),
          investments: investments.map((i) => investmentView(i, user.id)),
          taxRate: cfg.contractTaxRate });
      }
      if (path === '/api/society/projects') {
        const rows = await db.all(
          `SELECT * FROM soc_projects WHERE status = 'open'
           ORDER BY ends_at ASC LIMIT 50`);
        const mine = await db.all(
          `SELECT project_id AS projectId, SUM(coins) AS coins, SUM(qty) AS qty
           FROM soc_project_contributions
           WHERE user_id = ? AND status = 'active' GROUP BY project_id`, [user.id]);
        return ok({ projects: rows.map(projectView), myContributions: mine,
          kinds: PROJECT_KINDS });
      }
      if (path === '/api/society/treaties') {
        const rows = await db.all(
          `SELECT * FROM soc_treaties
           WHERE proposer_id = ? OR counterparty_id = ? ORDER BY id DESC LIMIT 50`,
          [user.id, user.id]);
        return ok({ treaties: rows.map((t) => treatyView(t, user.id)),
          types: TREATY_TYPES });
      }
      if (path === '/api/society/influence') {
        return ok({ ranking: await influenceRanking(50),
          formula: 'influência = tratados ativos×20 + organizações×10 + '
            + 'contribuições em projetos (máx. 50) + reputação/2. '
            + 'Sem compra de influência.' });
      }
      if (path === '/api/society/competitions') {
        const comps = await db.all(
          'SELECT * FROM soc_competitions ORDER BY ends_at DESC LIMIT 20');
        const out = [];
        for (const comp of comps) {
          if (comp.status === 'open' && comp.ends_at > now()) {
            await refreshCompetitionEntries(comp);
          } else if (comp.status === 'open' && comp.ends_at <= now()) {
            await refreshCompetitionEntries(comp);
            await db.run(
              "UPDATE soc_competitions SET status = 'closed' WHERE id = ?", [comp.id]);
            comp.status = 'closed';
          }
          const entries = await db.all(
            `SELECT e.user_id AS userId, u.display_name AS displayName,
                    e.raw_score AS rawScore, e.score, e.claimed_at AS claimedAt
             FROM soc_competition_entries e JOIN users u ON u.id = e.user_id
             WHERE e.competition_id = ? ORDER BY e.score DESC LIMIT 50`, [comp.id]);
          out.push({ id: comp.id, category: comp.category,
            categoryLabel: COMPETITION_CATEGORIES[comp.category] || comp.category,
            title: comp.title, startsAt: comp.starts_at, endsAt: comp.ends_at,
            status: comp.status, rewardTitle: comp.reward_title, entries,
            mine: entries.find((e) => e.userId === user.id) || null });
        }
        return ok({ competitions: out, categories: COMPETITION_CATEGORIES,
          normalization: 'pontos = valor bruto ÷ [(1+log10(1+dias de conta)) '
            + '× (1+(nível da cidade−1)×0,05)] — reduz vantagem de veterano; '
            + 'recompensa é título cosmético, sem vantagem paga.' });
      }
      if (path === '/api/society/global-events') {
        const rows = await db.all(
          'SELECT * FROM soc_global_events ORDER BY id DESC LIMIT 10');
        return ok({ events: rows.map(globalEventView), kinds: GLOBAL_EVENT_KINDS });
      }
      if (path === '/api/society/channels') {
        const rows = await db.all(
          `SELECT c.* FROM soc_channels c
           JOIN soc_channel_members m ON m.channel_id = c.id
           WHERE m.user_id = ? ORDER BY c.id`, [user.id]);
        return ok({ channels: await Promise.all(rows.map((c) => channelView(c, user.id))) });
      }
      const channelMsgs = path.match(/^\/api\/society\/channels\/(\d+)\/messages$/);
      if (channelMsgs) {
        const channelId = Number(channelMsgs[1]);
        const member = await db.get(
          'SELECT * FROM soc_channel_members WHERE channel_id = ? AND user_id = ?',
          [channelId, user.id]);
        if (!member) throw socError(403, 'Você não participa deste canal.');
        const messages = await db.all(
          `SELECT m.id, m.sender_id AS senderId, u.display_name AS senderName,
                  m.body, m.kind, m.created_at AS createdAt
           FROM soc_channel_messages m LEFT JOIN users u ON u.id = m.sender_id
           WHERE m.channel_id = ? ORDER BY m.id DESC LIMIT 100`, [channelId]);
        return ok({ messages: messages.reverse() });
      }
      if (path === '/api/society/mentors') {
        const mentors = await db.all(
          `SELECT u.id AS userId, u.display_name AS displayName, p.title,
                  p.specialization, c.level
           FROM soc_profiles p JOIN users u ON u.id = p.user_id
           LEFT JOIN cities c ON c.user_id = u.id
           WHERE p.mentor_opt_in = 1 AND u.id != ? AND u.role = 'player'
           ORDER BY c.level DESC LIMIT 20`, [user.id]);
        const out = [];
        for (const m of mentors) {
          const rep = await reputationOf(m.userId);
          const active = Number((await db.get(
            `SELECT COUNT(*) AS n FROM soc_mentorships
             WHERE mentor_id = ? AND status = 'active'`, [m.userId])).n);
          out.push({ ...m, reputation: rep.score, activeMentees: active,
            available: rep.score >= 60 && active < 3 });
        }
        return ok({ mentors: out,
          mine: await db.all(
            `SELECT id, mentor_id AS mentorId, mentee_id AS menteeId, status,
                    created_at AS createdAt FROM soc_mentorships
             WHERE mentor_id = ? OR mentee_id = ? ORDER BY id DESC`, [user.id, user.id]),
          note: 'Mentoria voluntária: mentor precisa de reputação ≥ 60 e pode '
            + 'acompanhar até 3 jogadores. Nenhum recurso é transferido.' });
      }
      if (isAdminSociety) return dispatchAdminGet();
      throw socError(404, 'Rota da sociedade não encontrada.');
    }
    function ok(body, status = 200) { return { status, body: { ok: true, ...body } }; }

    async function routeMutate() {
      await expireOrders(); await expireContracts(); await expireProjects();
      await expireTreaties(); await closeDueProposals();

      // ----- perfil global -----
      if (method === 'PUT' && path === '/api/society/profile/me') {
        await ensureNotMuted(user.id);
        const profile = await ensureProfile(user.id);
        const displayName = cleanText(body.displayName, 32) || user.display_name;
        const avatarEmoji = AVATAR_EMOJIS.includes(body.avatarEmoji)
          ? body.avatarEmoji : profile.avatar_emoji;
        const avatarColor = AVATAR_COLORS.includes(body.avatarColor)
          ? body.avatarColor : profile.avatar_color;
        const title = body.title === undefined ? profile.title : cleanText(body.title, 40);
        const bio = body.bio === undefined ? profile.bio : cleanText(body.bio, 300);
        const region = body.region === undefined ? profile.region : cleanText(body.region, 60);
        const specialization = body.specialization === undefined
          ? profile.specialization : cleanText(body.specialization, 60);
        for (const text of [displayName, title, bio, region, specialization]) {
          if (text) ensureCleanText(text);
        }
        const privacy = privacyOf(profile);
        if (body.privacy && typeof body.privacy === 'object') {
          for (const f of PRIVACY_FIELDS) {
            if (['publico', 'amigos', 'privado'].includes(body.privacy[f])) {
              privacy[f] = body.privacy[f];
            }
          }
        }
        const mentorOptIn = body.mentorOptIn === undefined
          ? profile.mentor_opt_in : (body.mentorOptIn ? 1 : 0);
        if (mentorOptIn && !profile.mentor_opt_in) {
          const rep = await reputationOf(user.id);
          if (rep.score < 60) {
            throw socError(403,
              `Mentoria exige reputação ≥ 60 (a sua é ${rep.score}). Participe de contratos/projetos para subir.`);
          }
        }
        await db.run('UPDATE users SET display_name = ? WHERE id = ?', [displayName, user.id]);
        await db.run(`UPDATE soc_profiles SET avatar_emoji = ?, avatar_color = ?,
          title = ?, bio = ?, region = ?, specialization = ?, privacy_json = ?,
          mentor_opt_in = ?, updated_at = ? WHERE user_id = ?`,
          [avatarEmoji, avatarColor, title, bio, region, specialization,
           JSON.stringify(privacy), mentorOptIn, now(), user.id]);
        await markTutorial(user.id, 'perfil');
        await audit(db, user.id, 'society.profile.update', null);
        const fresh = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
        return ok({ profile: await profileView(fresh, user.id) });
      }
      const tutorialStep = path.match(/^\/api\/society\/tutorial\/([a-z]+)$/);
      if (method === 'POST' && tutorialStep) {
        await markTutorial(user.id, tutorialStep[1]);
        return ok({ profile: await profileView(user, user.id) });
      }
      if (method === 'POST' && path === '/api/society/reputation/contest') {
        const eventId = int(body.eventId);
        const reason = cleanText(body.reason, 500);
        if (!eventId || !reason) throw socError(400, 'Informe o evento e o motivo da contestação.');
        const event = await db.get(
          'SELECT * FROM soc_reputation_events WHERE id = ? AND user_id = ?',
          [eventId, user.id]);
        if (!event) throw socError(404, 'Evento de reputação não encontrado.');
        const open = await db.get(
          `SELECT id FROM soc_rep_contests WHERE event_id = ? AND status = 'open'`,
          [eventId]);
        if (open) throw socError(409, 'Já existe contestação aberta para este evento.');
        const info = await db.run(`INSERT INTO soc_rep_contests
          (user_id, event_id, reason, created_at) VALUES (?, ?, ?, ?)`,
          [user.id, eventId, reason, now()]);
        await audit(db, user.id, 'society.reputation.contest', String(eventId));
        return ok({ id: Number(info.lastInsertRowid), status: 'open' }, 201);
      }
      if (method === 'POST' && path === '/api/society/translate') {
        return ok(translateGlossary(body.text, body.to));
      }

      // ----- organizações -----
      if (method === 'POST' && path === '/api/society/orgs') {
        await ensureNotMuted(user.id);
        const name = cleanText(body.name, 40);
        const type = ORG_TYPES[body.type] ? body.type : null;
        if (name.length < 3 || !type) {
          throw socError(400, 'Nome (mín. 3) e tipo válido são obrigatórios.');
        }
        const mineCount = Number((await db.get(
          'SELECT COUNT(*) AS n FROM soc_org_members WHERE user_id = ?', [user.id])).n);
        if (mineCount >= cfg.maxOrgsPerPlayer) {
          throw socError(429, `Limite de ${cfg.maxOrgsPerPlayer} organizações por jogador.`);
        }
        if (await db.get('SELECT 1 FROM soc_orgs WHERE name = ?', [name])) {
          throw socError(409, 'Já existe uma organização com esse nome.');
        }
        const description = cleanText(body.description, 300);
        const objectives = cleanText(body.objectives, 300);
        const rules = cleanText(body.rules, 500);
        for (const t of [name, description, objectives, rules]) if (t) ensureCleanText(t);
        const visibility = ['open', 'request', 'invite'].includes(body.visibility)
          ? body.visibility : 'request';
        const info = await db.run(`INSERT INTO soc_orgs
          (name, type, symbol, color, description, objectives, rules, visibility,
           created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [name, type,
           AVATAR_EMOJIS.includes(body.symbol) ? body.symbol : '🌐',
           AVATAR_COLORS.includes(body.color) ? body.color : '#3b82f6',
           description, objectives, rules, visibility, user.id, now()]);
        const orgId = Number(info.lastInsertRowid);
        await db.run(`INSERT INTO soc_org_members (org_id, user_id, role, joined_at)
          VALUES (?, ?, 'leader', ?)`, [orgId, user.id, now()]);
        const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?', [orgId]);
        await ensureOrgChannel(org);
        await orgHistory(orgId, user.id, 'organizacao.criada', `${name} (${ORG_TYPES[type]})`);
        await markTutorial(user.id, 'organizacao');
        await audit(db, user.id, 'society.org.create', name);
        return ok({ organization: await orgView(org, user.id, { detail: true }) }, 201);
      }
      const orgAction = path.match(/^\/api\/society\/orgs\/(\d+)\/(request|invite|leave)$/);
      if (method === 'POST' && orgAction) {
        const orgId = Number(orgAction[1]);
        const action = orgAction[2];
        const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?', [orgId]);
        if (!org) throw socError(404, 'Organização não encontrada.');
        if (org.status !== 'active') throw socError(403, 'Organização suspensa pela moderação.');
        if (action === 'request') {
          if (await orgMember(orgId, user.id)) throw socError(409, 'Você já é membro.');
          const mineCount = Number((await db.get(
            'SELECT COUNT(*) AS n FROM soc_org_members WHERE user_id = ?', [user.id])).n);
          if (mineCount >= cfg.maxOrgsPerPlayer) {
            throw socError(429, `Limite de ${cfg.maxOrgsPerPlayer} organizações por jogador.`);
          }
          if (org.visibility === 'open') {
            await db.run(`INSERT INTO soc_org_members (org_id, user_id, role, joined_at)
              VALUES (?, ?, 'member', ?)`, [orgId, user.id, now()]);
            await ensureOrgChannel(org);
            await orgHistory(orgId, user.id, 'membro.entrou', user.display_name);
            await markTutorial(user.id, 'organizacao');
            return ok({ joined: true });
          }
          if (org.visibility === 'invite') {
            throw socError(403, 'Esta organização entra só por convite.');
          }
          try {
            const info = await db.run(`INSERT INTO soc_org_requests
              (org_id, user_id, kind, created_at) VALUES (?, ?, 'request', ?)`,
              [orgId, user.id, now()]);
            return ok({ id: Number(info.lastInsertRowid), status: 'pending' }, 201);
          } catch { throw socError(409, 'Pedido já enviado para esta organização.'); }
        }
        if (action === 'invite') {
          const mine = await orgMember(orgId, user.id);
          if (!mine || !['leader', 'officer'].includes(mine.role)) {
            throw socError(403, 'Só líder/oficiais convidam.');
          }
          const targetId = int(body.userId);
          const target = await db.get(
            "SELECT * FROM users WHERE id = ? AND role = 'player'", [targetId]);
          if (!target) throw socError(404, 'Jogador não encontrado.');
          if (await orgMember(orgId, targetId)) throw socError(409, 'Jogador já é membro.');
          if (await isBlocked(user.id, targetId)) {
            throw socError(403, 'Não é possível convidar este jogador.');
          }
          try {
            const info = await db.run(`INSERT INTO soc_org_requests
              (org_id, user_id, kind, invited_by, created_at)
              VALUES (?, ?, 'invite', ?, ?)`, [orgId, targetId, user.id, now()]);
            await notify(db, targetId, 'news', 'Convite de organização',
              `${org.name} te convidou para participar.`);
            return ok({ id: Number(info.lastInsertRowid), status: 'pending' }, 201);
          } catch { throw socError(409, 'Convite já enviado.'); }
        }
        // leave
        const mine = await orgMember(orgId, user.id);
        if (!mine) throw socError(403, 'Você não é membro desta organização.');
        if (mine.role === 'leader') {
          const others = await db.all(
            `SELECT user_id, role FROM soc_org_members
             WHERE org_id = ? AND user_id != ?
             ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined_at`,
            [orgId, user.id]);
          if (others.length) {
            throw socError(409,
              'Transfira a liderança (ou faça eleição) antes de sair.');
          }
          await db.run('DELETE FROM soc_org_members WHERE org_id = ?', [orgId]);
          await db.run(
            "UPDATE soc_orgs SET status = 'dissolved' WHERE id = ?", [orgId]);
          await orgHistory(orgId, user.id, 'organizacao.dissolvida', org.name);
          return ok({ dissolved: true });
        }
        await db.run('DELETE FROM soc_org_members WHERE org_id = ? AND user_id = ?',
          [orgId, user.id]);
        const channel = await db.get(
          "SELECT id FROM soc_channels WHERE kind = 'org' AND org_id = ?", [orgId]);
        if (channel) {
          await db.run(
            'DELETE FROM soc_channel_members WHERE channel_id = ? AND user_id = ?',
            [channel.id, user.id]);
        }
        await orgHistory(orgId, user.id, 'membro.saiu', user.display_name);
        return ok({ dissolved: false });
      }
      const orgReq = path.match(/^\/api\/society\/orgs\/requests\/(\d+)\/(accept|decline)$/);
      if (method === 'POST' && orgReq) {
        const reqRow = await db.get(
          "SELECT * FROM soc_org_requests WHERE id = ? AND status = 'pending'",
          [Number(orgReq[1])]);
        if (!reqRow) throw socError(404, 'Pedido/convite não encontrado.');
        const accept = orgReq[2] === 'accept';
        if (reqRow.kind === 'invite') {
          if (reqRow.user_id !== user.id) throw socError(403, 'Este convite não é para você.');
        } else {
          const mine = await orgMember(reqRow.org_id, user.id);
          if (!mine || !['leader', 'officer'].includes(mine.role)) {
            throw socError(403, 'Só líder/oficiais aceitam pedidos de entrada.');
          }
        }
        if (!accept) {
          await db.run("UPDATE soc_org_requests SET status = 'declined' WHERE id = ?",
            [reqRow.id]);
          return ok({ status: 'declined' });
        }
        if (await orgMember(reqRow.org_id, reqRow.user_id)) {
          throw socError(409, 'Jogador já é membro.');
        }
        const mineCount = Number((await db.get(
          'SELECT COUNT(*) AS n FROM soc_org_members WHERE user_id = ?',
          [reqRow.user_id])).n);
        if (mineCount >= cfg.maxOrgsPerPlayer) {
          throw socError(429, `Limite de ${cfg.maxOrgsPerPlayer} organizações por jogador.`);
        }
        await db.run(`INSERT INTO soc_org_members (org_id, user_id, role, joined_at)
          VALUES (?, ?, 'member', ?)`, [reqRow.org_id, reqRow.user_id, now()]);
        await db.run("UPDATE soc_org_requests SET status = 'accepted' WHERE id = ?",
          [reqRow.id]);
        const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?', [reqRow.org_id]);
        if (org) await ensureOrgChannel(org);
        await orgHistory(reqRow.org_id, user.id, 'membro.entrou',
          `conta ${reqRow.user_id}`);
        await markTutorial(reqRow.user_id, 'organizacao');
        return ok({ status: 'accepted' });
      }
      const orgMemberAction = path.match(
        /^\/api\/society\/orgs\/(\d+)\/members\/(\d+)\/(promote|demote|kick|transfer)$/);
      if (method === 'POST' && orgMemberAction) {
        const orgId = Number(orgMemberAction[1]);
        const targetId = Number(orgMemberAction[2]);
        const action = orgMemberAction[3];
        const mine = await orgMember(orgId, user.id);
        if (!mine || !['leader', 'officer'].includes(mine.role)) {
          throw socError(403, 'Sem permissão para gerenciar membros.');
        }
        const target = await orgMember(orgId, targetId);
        if (!target) throw socError(404, 'Membro não encontrado.');
        if (action === 'transfer') {
          if (mine.role !== 'leader') throw socError(403, 'Só o líder transfere a liderança.');
          if (targetId === user.id) throw socError(400, 'Você já é o líder.');
          await db.run(
            "UPDATE soc_org_members SET role = 'officer' WHERE org_id = ? AND user_id = ?",
            [orgId, user.id]);
          await db.run(
            "UPDATE soc_org_members SET role = 'leader' WHERE org_id = ? AND user_id = ?",
            [orgId, targetId]);
        } else {
          if (target.role === 'leader') {
            throw socError(403, 'O líder não pode ser promovido/rebaixado/expulso assim.');
          }
          if (action === 'promote') {
            if (target.role !== 'member') throw socError(409, 'Membro já é oficial.');
            await db.run(
              "UPDATE soc_org_members SET role = 'officer' WHERE org_id = ? AND user_id = ?",
              [orgId, targetId]);
          } else if (action === 'demote') {
            if (mine.role !== 'leader') throw socError(403, 'Só o líder rebaixa oficiais.');
            if (target.role !== 'officer') throw socError(409, 'Membro já é membro comum.');
            await db.run(
              "UPDATE soc_org_members SET role = 'member' WHERE org_id = ? AND user_id = ?",
              [orgId, targetId]);
          } else if (action === 'kick') {
            if (targetId === user.id) throw socError(400, 'Use sair da organização.');
            if (mine.role === 'officer' && target.role === 'officer') {
              throw socError(403, 'Oficial não expulsa outro oficial.');
            }
            await db.run(
              'DELETE FROM soc_org_members WHERE org_id = ? AND user_id = ?',
              [orgId, targetId]);
            const channel = await db.get(
              "SELECT id FROM soc_channels WHERE kind = 'org' AND org_id = ?", [orgId]);
            if (channel) {
              await db.run(
                'DELETE FROM soc_channel_members WHERE channel_id = ? AND user_id = ?',
                [channel.id, targetId]);
            }
            await notify(db, targetId, 'news', 'Você saiu da organização',
              'Um oficial encerrou sua participação numa organização.');
          }
        }
        await orgHistory(orgId, user.id, `membro.${action}`, `conta ${targetId}`);
        await audit(db, user.id, `society.org.member.${action}`, `${orgId}:${targetId}`);
        return ok({ action });
      }

      // ----- governança coletiva -----
      const proposalCreate = path.match(/^\/api\/society\/orgs\/(\d+)\/proposals$/);
      if (method === 'POST' && proposalCreate) {
        await ensureNotMuted(user.id);
        const orgId = Number(proposalCreate[1]);
        if (!await orgMember(orgId, user.id)) {
          throw socError(403, 'Só membros criam propostas.');
        }
        const kind = ['prioridade', 'projeto', 'responsabilidade', 'eleicao', 'regra']
          .includes(body.kind) ? body.kind : null;
        const title = cleanText(body.title, 120);
        const text = cleanText(body.body, 1000);
        if (!kind || !title) throw socError(400, 'Tipo e título da proposta são obrigatórios.');
        ensureCleanText(`${title} ${text}`);
        const quorumPct = clamp(int(body.quorumPct, 50), 10, 100);
        const days = clamp(int(body.days, 3), 1, 30);
        const payload = (body.payload && typeof body.payload === 'object')
          ? body.payload : {};
        if (kind === 'eleicao') {
          const candidates = Array.isArray(payload.candidates)
            ? payload.candidates.map((c) => int(c)).filter(Boolean) : [];
          if (!candidates.length) {
            throw socError(400, 'Eleição precisa de candidatos (ids de membros).');
          }
          for (const c of candidates) {
            if (!await orgMember(orgId, c)) {
              throw socError(400, `Candidato ${c} não é membro da organização.`);
            }
          }
          payload.candidates = candidates;
        }
        const info = await db.run(`INSERT INTO soc_proposals
          (org_id, author_id, kind, title, body, payload_json, quorum_pct,
           ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [orgId, user.id, kind, title, text, JSON.stringify(payload),
           quorumPct, now() + days * DAY, now()]);
        await orgHistory(orgId, user.id, 'proposta.criada', title);
        return ok({ id: Number(info.lastInsertRowid), status: 'open' }, 201);
      }
      const proposalVote = path.match(/^\/api\/society\/proposals\/(\d+)\/(vote|close)$/);
      if (method === 'POST' && proposalVote) {
        const p = await db.get('SELECT * FROM soc_proposals WHERE id = ?',
          [Number(proposalVote[1])]);
        if (!p) throw socError(404, 'Proposta não encontrada.');
        if (!await orgMember(p.org_id, user.id)) {
          throw socError(403, 'Só membros votam nesta organização.');
        }
        if (proposalVote[2] === 'close') {
          const mine = await orgMember(p.org_id, user.id);
          if (!['leader', 'officer'].includes(mine.role) && p.author_id !== user.id) {
            throw socError(403, 'Só autor/líder/oficiais encerram a votação.');
          }
          if (p.status !== 'open') throw socError(409, 'Proposta já encerrada.');
          const closed = await closeProposal(p, user.id);
          return ok({ proposal: proposalView(closed, null) });
        }
        if (p.status !== 'open' || p.ends_at <= now()) {
          throw socError(409, 'Votação encerrada.');
        }
        let vote = body.vote;
        if (p.kind === 'eleicao') {
          let payload = {};
          try { payload = JSON.parse(p.payload_json || '{}'); } catch { payload = {}; }
          const candidate = int(String(vote || '').replace('candidato:', ''));
          if (!(payload.candidates || []).includes(candidate)) {
            throw socError(400, 'Vote num candidato válido da eleição.');
          }
          vote = `candidato:${candidate}`;
        } else if (!['sim', 'nao', 'abstencao'].includes(vote)) {
          throw socError(400, 'Voto inválido (sim, nao ou abstencao).');
        }
        await db.run(`INSERT INTO soc_votes (proposal_id, user_id, vote, created_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(proposal_id, user_id) DO UPDATE SET vote = excluded.vote`,
          [p.id, user.id, vote, now()]);
        return ok({ vote });
      }

      // ----- marketplace internacional -----
      if (method === 'POST' && path === '/api/society/market/orders') {
        await ensureNotMuted(user.id);
        const side = ['buy', 'sell'].includes(body.side) ? body.side : null;
        const resource = WORLD_COMMODITIES[body.resource] ? body.resource : null;
        const qty = int(body.qty);
        const unitPrice = Number(body.unitPrice);
        if (!side || !resource || qty < 1 || qty > 10000 || !(unitPrice > 0)) {
          throw socError(400, 'Informe lado (buy/sell), recurso, quantidade 1–10.000 e preço unitário.');
        }
        const ref = checkPriceBand(cfg, prices, resource, unitPrice);
        const total = Math.floor(unitPrice * qty);
        await checkTransferLimits(user, cfg, total, 'market_order');
        const openCount = Number((await db.get(
          "SELECT COUNT(*) AS n FROM soc_market_orders WHERE owner_id = ? AND status = 'open'",
          [user.id])).n);
        if (openCount >= cfg.maxOpenOrders) {
          throw socError(429, `Limite de ${cfg.maxOpenOrders} ordens abertas.`);
        }
        const loaded = await requireSave(user.id);
        let escrow = 0;
        if (side === 'sell') debitStock(loaded.save, resource, qty);
        else { debitCoins(loaded.save, total); escrow = total; }
        const revision = await storeSave(user.id, loaded.save, 'society-market-escrow');
        if (revision === null) throw socError(422, 'Save inválido.');
        const info = await db.run(`INSERT INTO soc_market_orders
          (owner_id, side, resource, qty, remaining_qty, unit_price, escrow_coins,
           expires_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [user.id, side, resource, qty, qty, unitPrice, escrow,
           now() + clamp(int(body.days, 7), 1, 30) * DAY, now()]);
        await markTutorial(user.id, 'mercado');
        await audit(db, user.id, 'society.market.order',
          `${side} ${resource}x${qty}@${unitPrice}`);
        return ok({ id: Number(info.lastInsertRowid), side, resource, qty,
          unitPrice, total, referencePrice: round2(ref), revision }, 201);
      }
      const orderAction = path.match(
        /^\/api\/society\/market\/orders\/(\d+)\/(accept|cancel|counter)$/);
      if (method === 'POST' && orderAction) {
        const order = await db.get('SELECT * FROM soc_market_orders WHERE id = ?',
          [Number(orderAction[1])]);
        if (!order || order.status !== 'open') {
          throw socError(409, 'Ordem não está mais aberta.');
        }
        const action = orderAction[2];
        if (action === 'cancel') {
          if (order.owner_id !== user.id) throw socError(403, 'Só o dono cancela a ordem.');
          await cancelOrder(order, 'cancelled');
          await audit(db, user.id, 'society.market.cancel', String(order.id));
          return ok({ cancelled: true });
        }
        if (order.owner_id === user.id) {
          throw socError(400, 'Você não pode negociar com a própria ordem.');
        }
        if (await isBlocked(user.id, order.owner_id)) {
          throw socError(403, 'Negociação indisponível com este jogador.');
        }
        const qty = clamp(int(body.qty, order.remaining_qty), 1, order.remaining_qty);
        if (action === 'counter') {
          const unitPrice = Number(body.unitPrice);
          if (!(unitPrice > 0)) throw socError(400, 'Informe o preço da contraoferta.');
          checkPriceBand(cfg, prices, order.resource, unitPrice);
          const info = await db.run(`INSERT INTO soc_counteroffers
            (order_id, from_id, unit_price, qty, created_at) VALUES (?, ?, ?, ?, ?)`,
            [order.id, user.id, unitPrice, qty, now()]);
          await notify(db, order.owner_id, 'news', 'Contraoferta recebida',
            `Contraoferta de ${unitPrice} moedas/un. em ${WORLD_COMMODITIES[order.resource].name}.`);
          return ok({ id: Number(info.lastInsertRowid), status: 'pending' }, 201);
        }
        // accept
        await ensureNotMuted(user.id);
        const total = Math.floor(order.unit_price * qty);
        await checkTransferLimits(user, cfg, total, 'market_accept');
        const buyerId = order.side === 'sell' ? user.id : order.owner_id;
        const sellerId = order.side === 'sell' ? order.owner_id : user.id;
        const result = await executeTrade({ order, buyerId, sellerId, qty,
          unitPrice: order.unit_price, cfg });
        await markTutorial(user.id, 'mercado');
        return ok(result);
      }
      const counterAction = path.match(
        /^\/api\/society\/market\/counteroffers\/(\d+)\/(accept|decline)$/);
      if (method === 'POST' && counterAction) {
        const counter = await db.get(
          "SELECT * FROM soc_counteroffers WHERE id = ? AND status = 'pending'",
          [Number(counterAction[1])]);
        if (!counter) throw socError(404, 'Contraoferta não encontrada.');
        const order = await db.get('SELECT * FROM soc_market_orders WHERE id = ?',
          [counter.order_id]);
        if (!order || order.status !== 'open') throw socError(409, 'Ordem não está mais aberta.');
        if (order.owner_id !== user.id) {
          throw socError(403, 'Só o dono da ordem responde à contraoferta.');
        }
        if (counterAction[2] === 'decline') {
          await db.run("UPDATE soc_counteroffers SET status = 'declined' WHERE id = ?",
            [counter.id]);
          return ok({ status: 'declined' });
        }
        const qty = Math.min(counter.qty, order.remaining_qty);
        const total = Math.floor(counter.unit_price * qty);
        await checkTransferLimits(user, cfg, total, 'market_counter_accept');
        const buyerId = order.side === 'sell' ? counter.from_id : order.owner_id;
        const sellerId = order.side === 'sell' ? order.owner_id : counter.from_id;
        const result = await executeTrade({ order, buyerId, sellerId, qty,
          unitPrice: counter.unit_price, cfg });
        await db.run("UPDATE soc_counteroffers SET status = 'accepted' WHERE id = ?",
          [counter.id]);
        return ok({ ...result, counterofferId: counter.id });
      }
      const txAction = path.match(/^\/api\/society\/market\/tx\/(\d+)\/(rate|dispute)$/);
      if (method === 'POST' && txAction) {
        const tx = await db.get('SELECT * FROM soc_market_tx WHERE id = ?',
          [Number(txAction[1])]);
        if (!tx) throw socError(404, 'Transação não encontrada.');
        if (tx.buyer_id !== user.id && tx.seller_id !== user.id) {
          throw socError(403, 'Você não participou desta transação.');
        }
        if (txAction[2] === 'rate') {
          const stars = clamp(int(body.stars), 1, 5);
          const comment = cleanText(body.comment, 300);
          if (comment) ensureCleanText(comment);
          const ratedId = tx.buyer_id === user.id ? tx.seller_id : tx.buyer_id;
          // Peso anti-ataque coordenado: conta nova e avaliações repetidas
          // ao mesmo par pesam menos; valor da transação pesa até um teto.
          const ageDays = (now() - user.created_at) / DAY;
          const repeat = Number((await db.get(
            `SELECT COUNT(*) AS n FROM soc_ratings
             WHERE rater_id = ? AND rated_id = ? AND created_at >= ?`,
            [user.id, ratedId, now() - 30 * DAY])).n);
          const weight = round2(clamp(
            (ageDays >= 30 ? 1 : ageDays >= 7 ? 0.6 : 0.3)
            * (repeat >= 3 ? 0.2 : repeat >= 1 ? 0.5 : 1)
            * clamp(tx.total / 5000, 0.3, 1), 0.05, 1));
          try {
            const info = await db.run(`INSERT INTO soc_ratings
              (tx_id, rater_id, rated_id, stars, comment, weight, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?)`,
              [tx.id, user.id, ratedId, stars, comment, weight, now()]);
            await addReputation(ratedId, (stars - 3) * weight,
              `Avaliação ${stars}★ em transação real #${tx.id}`, 'avaliacao',
              Number(info.lastInsertRowid));
            if (repeat >= 3) {
              await flagFraud(user.id, 'avaliacoes_repetidas',
                `${repeat + 1} avaliações à conta ${ratedId} em 30 dias.`, 'baixa');
            }
            return ok({ id: Number(info.lastInsertRowid), stars, weight }, 201);
          } catch { throw socError(409, 'Você já avaliou esta transação.'); }
        }
        // dispute
        const reason = cleanText(body.reason, 500);
        const evidence = cleanText(body.evidence, 1000);
        if (!reason) throw socError(400, 'Descreva o motivo da disputa.');
        if (now() - tx.created_at > 7 * DAY) {
          throw socError(409, 'Prazo de disputa encerrado (7 dias após a transação).');
        }
        const open = await db.get(
          "SELECT id FROM soc_disputes WHERE tx_id = ? AND status = 'open'", [tx.id]);
        if (open) throw socError(409, 'Já existe disputa aberta para esta transação.');
        const info = await db.run(`INSERT INTO soc_disputes
          (tx_id, opener_id, reason, evidence, created_at) VALUES (?, ?, ?, ?, ?)`,
          [tx.id, user.id, reason, evidence, now()]);
        await db.run("UPDATE soc_market_tx SET status = 'disputed' WHERE id = ?", [tx.id]);
        await audit(db, user.id, 'society.market.dispute', String(tx.id));
        return ok({ id: Number(info.lastInsertRowid), status: 'open',
          note: 'A moderação analisa evidências e pode reverter a transação. '
            + 'Nenhum recurso muda até a decisão.' }, 201);
      }

      // ----- contratos comerciais -----
      if (method === 'POST' && path === '/api/society/contracts') {
        await ensureNotMuted(user.id);
        const counterpartyId = int(body.counterpartyId);
        const resource = WORLD_COMMODITIES[body.resource] ? body.resource : null;
        const qty = int(body.qty);
        const totalPrice = int(body.totalPrice);
        if (!counterpartyId || counterpartyId === user.id || !resource
          || qty < 1 || qty > 10000 || totalPrice < 1) {
          throw socError(400, 'Informe contraparte, recurso, quantidade e preço total.');
        }
        const target = await db.get(
          "SELECT * FROM users WHERE id = ? AND role = 'player'", [counterpartyId]);
        if (!target) throw socError(404, 'Jogador não encontrado.');
        if (await isBlocked(user.id, counterpartyId)) {
          throw socError(403, 'Contrato indisponível com este jogador.');
        }
        checkPriceBand(cfg, prices, resource, totalPrice / qty);
        await checkTransferLimits(user, cfg, totalPrice, 'contract');
        const openCount = Number((await db.get(
          `SELECT COUNT(*) AS n FROM soc_contracts
           WHERE status IN ('proposed','active')
             AND (proposer_id = ? OR counterparty_id = ?)`, [user.id, user.id])).n);
        if (openCount >= cfg.maxOpenContracts) {
          throw socError(429, `Limite de ${cfg.maxOpenContracts} contratos abertos.`);
        }
        const stages = clamp(int(body.stages, 1), 1, 10);
        const penaltyPct = clamp(int(body.penaltyPct, 10), 0, 25);
        const deadlineDays = clamp(int(body.deadlineDays, 7), 1, 60);
        const info = await db.run(`INSERT INTO soc_contracts
          (proposer_id, counterparty_id, resource, qty, total_price, stages,
           penalty_pct, deadline_at, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [user.id, counterpartyId, resource, qty, totalPrice, stages, penaltyPct,
           now() + deadlineDays * DAY, now(), now()]);
        await notify(db, counterpartyId, 'news', 'Proposta de contrato',
          `${user.display_name} propôs comprar ${qty}× ${WORLD_COMMODITIES[resource].name} por ${totalPrice} moedas em ${stages} etapa(s).`);
        await audit(db, user.id, 'society.contract.propose', String(info.lastInsertRowid));
        return ok({ id: Number(info.lastInsertRowid), status: 'proposed' }, 201);
      }
      const contractAction = path.match(
        /^\/api\/society\/contracts\/(\d+)\/(accept|decline|deliver|break|cancel)$/);
      if (method === 'POST' && contractAction) {
        const c = await db.get('SELECT * FROM soc_contracts WHERE id = ?',
          [Number(contractAction[1])]);
        if (!c) throw socError(404, 'Contrato não encontrado.');
        const action = contractAction[2];
        const isBuyer = c.proposer_id === user.id;
        const isSeller = c.counterparty_id === user.id;
        if (!isBuyer && !isSeller) throw socError(403, 'Você não participa deste contrato.');
        if (action === 'accept') {
          if (!isSeller || c.status !== 'proposed') {
            throw socError(409, 'Só o vendedor aceita uma proposta aberta.');
          }
          const buyer = await requireSave(c.proposer_id);
          debitCoins(buyer.save, c.total_price);
          await storeSave(c.proposer_id, buyer.save, `society-contract-escrow:${c.id}`);
          await db.run(
            `UPDATE soc_contracts SET status = 'active', escrow_coins = ?,
             updated_at = ? WHERE id = ?`, [c.total_price, now(), c.id]);
          await logTransfer(c.proposer_id, c.counterparty_id, 'contract_escrow', c.total_price);
          await markTutorial(user.id, 'acordo');
          await markTutorial(c.proposer_id, 'acordo');
          await audit(db, user.id, 'society.contract.accept', String(c.id));
          return ok({ status: 'active', escrowCoins: c.total_price });
        }
        if (action === 'decline' || action === 'cancel') {
          if (c.status !== 'proposed') {
            throw socError(409, 'Contrato ativo se encerra por quebra (com multa), não por cancelamento.');
          }
          await db.run(
            `UPDATE soc_contracts SET status = 'cancelled', closed_at = ?,
             updated_at = ? WHERE id = ?`, [now(), now(), c.id]);
          return ok({ status: 'cancelled' });
        }
        if (action === 'deliver') {
          if (!isSeller || c.status !== 'active') {
            throw socError(409, 'Só o vendedor entrega num contrato ativo.');
          }
          const stageQty = Math.ceil(c.qty / c.stages);
          const qty = clamp(int(body.qty, stageQty), 1, c.qty - c.delivered_qty);
          const seller = await requireSave(c.counterparty_id);
          const buyer = await requireSave(c.proposer_id);
          debitStock(seller.save, c.resource, qty);
          adjustSaveStock(buyer.save, c.resource, qty);
          const gross = Math.floor((c.total_price * qty) / c.qty);
          const factor = await treatyTaxFactor(c.proposer_id, c.counterparty_id);
          const tax = Math.floor(gross * cfg.contractTaxRate * factor);
          const release = Math.min(gross, c.escrow_coins);
          creditCoins(seller.save, release - tax);
          const delivered = c.delivered_qty + qty;
          const escrowLeft = c.escrow_coins - release;
          const completed = delivered >= c.qty;
          if (completed && escrowLeft > 0) creditCoins(buyer.save, escrowLeft);
          await storeSave(c.counterparty_id, seller.save, `society-contract-deliver:${c.id}`);
          await storeSave(c.proposer_id, buyer.save, `society-contract-deliver:${c.id}`);
          await db.run(
            `UPDATE soc_contracts SET delivered_qty = ?, escrow_coins = ?,
             status = ?, closed_at = ?, updated_at = ? WHERE id = ?`,
            [delivered, completed ? 0 : escrowLeft,
             completed ? 'completed' : 'active',
             completed ? now() : null, now(), c.id]);
          await logTransfer(c.counterparty_id, c.proposer_id, 'contract_deliver', release - tax);
          if (completed) {
            await addReputation(c.proposer_id, 2, `Contrato #${c.id} cumprido`, 'contrato', c.id);
            await addReputation(c.counterparty_id, 2, `Contrato #${c.id} cumprido`, 'contrato', c.id);
            await notify(db, c.proposer_id, 'news', 'Contrato concluído',
              `O contrato #${c.id} foi entregue por completo.`);
          }
          await audit(db, user.id, 'society.contract.deliver', `${c.id}:${qty}`);
          return ok({ deliveredQty: delivered, qty: c.qty, released: release,
            tax, completed });
        }
        // break
        if (c.status !== 'active') throw socError(409, 'Só contrato ativo pode ser quebrado.');
        const result = await breakContract(c, user.id,
          cleanText(body.reason, 200) || 'quebra declarada por uma das partes');
        return ok({ status: 'broken', ...result });
      }

      // ----- investimentos entre impérios -----
      if (method === 'POST' && path === '/api/society/investments') {
        await ensureNotMuted(user.id);
        const investeeId = int(body.investeeId);
        const amount = int(body.amount);
        if (!investeeId || investeeId === user.id || amount < 100) {
          throw socError(400, 'Informe o império investido e valor mínimo de 100 moedas.');
        }
        const target = await db.get(
          "SELECT * FROM users WHERE id = ? AND role = 'player'", [investeeId]);
        if (!target) throw socError(404, 'Jogador não encontrado.');
        if (await isBlocked(user.id, investeeId)) {
          throw socError(403, 'Investimento indisponível com este jogador.');
        }
        await checkTransferLimits(user, cfg, amount, 'investment');
        const termDays = clamp(int(body.termDays, 7), 1, 90);
        const info = await db.run(`INSERT INTO soc_investments
          (investor_id, investee_id, amount, term_days, created_at)
          VALUES (?, ?, ?, ?, ?)`, [user.id, investeeId, amount, termDays, now()]);
        await notify(db, investeeId, 'news', 'Proposta de investimento',
          `${user.display_name} quer investir ${amount} moedas no seu império por ${termDays} dias, sem garantia de retorno.`);
        return ok({ id: Number(info.lastInsertRowid), status: 'proposed',
          riskNote: 'Sem garantia: retorno depende do crescimento do império investido e é pago do caixa dele.' }, 201);
      }
      const investmentAction = path.match(
        /^\/api\/society\/investments\/(\d+)\/(accept|decline|settle)$/);
      if (method === 'POST' && investmentAction) {
        const inv = await db.get('SELECT * FROM soc_investments WHERE id = ?',
          [Number(investmentAction[1])]);
        if (!inv) throw socError(404, 'Investimento não encontrado.');
        const action = investmentAction[2];
        if (action === 'accept') {
          if (inv.investee_id !== user.id || inv.status !== 'proposed') {
            throw socError(409, 'Só o império investido aceita uma proposta aberta.');
          }
          const investor = await requireSave(inv.investor_id);
          const investee = await requireSave(inv.investee_id);
          debitCoins(investor.save, inv.amount);
          creditCoins(investee.save, inv.amount);
          await storeSave(inv.investor_id, investor.save, `society-investment:${inv.id}`);
          await storeSave(inv.investee_id, investee.save, `society-investment:${inv.id}`);
          const city = await db.get('SELECT economy FROM cities WHERE user_id = ?',
            [inv.investee_id]);
          await db.run(
            `UPDATE soc_investments SET status = 'active', baseline_economy = ?,
             matures_at = ? WHERE id = ?`,
            [city ? Number(city.economy) : 0, now() + inv.term_days * DAY, inv.id]);
          await logTransfer(inv.investor_id, inv.investee_id, 'investment', inv.amount);
          await audit(db, user.id, 'society.investment.accept', String(inv.id));
          return ok({ status: 'active', maturesAt: now() + inv.term_days * DAY });
        }
        if (action === 'decline') {
          if (inv.status !== 'proposed'
            || (inv.investee_id !== user.id && inv.investor_id !== user.id)) {
            throw socError(409, 'Proposta não pode ser recusada agora.');
          }
          await db.run(
            "UPDATE soc_investments SET status = 'declined', closed_at = ? WHERE id = ?",
            [now(), inv.id]);
          return ok({ status: 'declined' });
        }
        // settle
        if (inv.status !== 'active') throw socError(409, 'Investimento não está ativo.');
        if (inv.matures_at > now() && inv.investee_id !== user.id) {
          throw socError(409, 'Investimento ainda não venceu; só o investido pode antecipar.');
        }
        const result = await settleInvestment(inv);
        return ok(result);
      }

      // ----- projetos internacionais coletivos -----
      if (method === 'POST' && path === '/api/society/projects') {
        await ensureNotMuted(user.id);
        const kind = PROJECT_KINDS[body.kind] ? body.kind : null;
        const title = cleanText(body.title, 80);
        const description = cleanText(body.description, 500);
        const goalCoins = int(body.goalCoins);
        const goalResource = WORLD_COMMODITIES[body.goalResource] ? body.goalResource : null;
        const goalQty = int(body.goalQty);
        if (!kind || title.length < 3 || (goalCoins < 100 && !(goalResource && goalQty >= 1))) {
          throw socError(400,
            'Informe tipo, título e meta (moedas ≥ 100 e/ou recurso com quantidade).');
        }
        ensureCleanText(`${title} ${description}`);
        let ownerType = 'player';
        let orgId = null;
        if (body.orgId) {
          orgId = int(body.orgId);
          const mine = await orgMember(orgId, user.id);
          if (!mine || !['leader', 'officer'].includes(mine.role)) {
            throw socError(403, 'Só líder/oficiais criam projeto da organização.');
          }
          ownerType = 'org';
        }
        const info = await db.run(`INSERT INTO soc_projects
          (owner_type, owner_id, org_id, kind, title, description, goal_coins,
           goal_resource, goal_qty, stages, reward_title, starts_at, ends_at,
           created_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [ownerType, user.id, orgId, kind, title, description,
           clamp(goalCoins, 0, 50_000_000), goalResource,
           clamp(goalQty, 0, 100000), clamp(int(body.stages, 3), 1, 10),
           cleanText(body.rewardTitle, 60), now(),
           now() + clamp(int(body.days, 30), 1, 180) * DAY, user.id, now()]);
        await audit(db, user.id, 'society.project.create', title);
        const project = await db.get('SELECT * FROM soc_projects WHERE id = ?',
          [Number(info.lastInsertRowid)]);
        return ok({ project: projectView(project) }, 201);
      }
      const projectContribute = path.match(
        /^\/api\/society\/projects\/(\d+)\/contribute$/);
      if (method === 'POST' && projectContribute) {
        await ensureNotMuted(user.id);
        const project = await db.get('SELECT * FROM soc_projects WHERE id = ?',
          [Number(projectContribute[1])]);
        if (!project || project.status !== 'open' || project.ends_at <= now()) {
          throw socError(409, 'Projeto não está aberto para contribuições.');
        }
        const coins = int(body.coins);
        const qty = int(body.qty);
        if (coins < 0 || qty < 0 || (coins === 0 && qty === 0)) {
          throw socError(400, 'Informe moedas e/ou quantidade do recurso da meta.');
        }
        if (qty > 0 && !project.goal_resource) {
          throw socError(400, 'Este projeto não recebe recurso, só moedas.');
        }
        const idemKey = body.idempotencyKey || null;
        const fingerprint = `project:${project.id}:${coins}:${qty}`;
        const replay = await idemReplay(user.id, idemKey, fingerprint);
        if (replay) return ok(replay);
        await checkTransferLimits(user, cfg, coins, 'project_contribute');
        const loaded = await requireSave(user.id);
        if (coins) debitCoins(loaded.save, coins);
        if (qty) debitStock(loaded.save, project.goal_resource, qty);
        // Acordo científico ativo: progresso conta +5% (efeito real, limitado).
        const sciencePact = await db.get(
          `SELECT id FROM soc_treaties WHERE status = 'active' AND type = 'cientifico'
           AND ends_at > ? AND (proposer_id = ? OR counterparty_id = ?)`,
          [now(), user.id, user.id]);
        const counted = Math.floor(coins * (sciencePact ? 1.05 : 1));
        const revision = await storeSave(user.id, loaded.save,
          `society-project-contribute:${project.id}`);
        if (revision === null) throw socError(422, 'Save inválido.');
        await db.run(`INSERT INTO soc_project_contributions
          (project_id, user_id, coins, resource, qty, counted_coins,
           idempotency_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [project.id, user.id, coins, qty ? project.goal_resource : null, qty,
           counted, idemKey, now()]);
        const raisedCoins = Number(project.raised_coins) + counted;
        const raisedQty = Number(project.raised_qty) + qty;
        const coinsDone = !project.goal_coins || raisedCoins >= project.goal_coins;
        const qtyDone = !project.goal_qty || raisedQty >= project.goal_qty;
        const completed = coinsDone && qtyDone;
        await db.run(
          `UPDATE soc_projects SET raised_coins = ?, raised_qty = ?, status = ?,
           completed_at = ? WHERE id = ?`,
          [raisedCoins, raisedQty, completed ? 'completed' : 'open',
           completed ? now() : null, project.id]);
        if (project.org_id) {
          await db.run('UPDATE soc_orgs SET score = score + ? WHERE id = ?',
            [Math.max(1, Math.floor(coins / 1000)), project.org_id]);
        }
        await logTransfer(user.id, null, 'project_contribute', coins);
        const todayRep = Number((await db.get(
          `SELECT COUNT(*) AS n FROM soc_reputation_events
           WHERE user_id = ? AND source_type = 'projeto' AND created_at >= ?`,
          [user.id, now() - DAY])).n);
        if (todayRep < 3) {
          await addReputation(user.id, 1,
            `Contribuição ao projeto "${project.title}"`, 'projeto', project.id);
        }
        await markTutorial(user.id, 'projeto');
        if (completed) {
          await audit(db, user.id, 'society.project.completed', String(project.id));
        }
        const fresh = await db.get('SELECT * FROM soc_projects WHERE id = ?', [project.id]);
        const response = { project: projectView(fresh), contributed: { coins, qty, counted },
          sciencePactBonus: !!sciencePact, revision };
        await idemStore(user.id, idemKey, fingerprint, response);
        return ok(response);
      }

      // ----- diplomacia entre jogadores -----
      if (method === 'POST' && path === '/api/society/treaties') {
        await ensureNotMuted(user.id);
        const counterpartyId = int(body.counterpartyId);
        const type = TREATY_TYPES[body.type] ? body.type : null;
        if (!counterpartyId || counterpartyId === user.id || !type) {
          throw socError(400, 'Informe contraparte e tipo de tratado válido.');
        }
        const target = await db.get(
          "SELECT * FROM users WHERE id = ? AND role = 'player'", [counterpartyId]);
        if (!target) throw socError(404, 'Jogador não encontrado.');
        if (await isBlocked(user.id, counterpartyId)) {
          throw socError(403, 'Diplomacia indisponível com este jogador.');
        }
        const conditions = (body.conditions && typeof body.conditions === 'object')
          ? { note: cleanText(body.conditions.note, 300) } : {};
        if (conditions.note) ensureCleanText(conditions.note);
        const durationDays = clamp(int(body.durationDays, 30), 1, 365);
        const info = await db.run(`INSERT INTO soc_treaties
          (proposer_id, counterparty_id, type, conditions_json, duration_days,
           created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [user.id, counterpartyId, type, JSON.stringify(conditions),
           durationDays, now(), now()]);
        await notify(db, counterpartyId, 'news', 'Proposta diplomática',
          `${user.display_name} propôs: ${TREATY_TYPES[type]} por ${durationDays} dias.`);
        await audit(db, user.id, 'society.treaty.propose', `${type}:${counterpartyId}`);
        return ok({ id: Number(info.lastInsertRowid), status: 'proposed' }, 201);
      }
      const treatyAction = path.match(
        /^\/api\/society\/treaties\/(\d+)\/(accept|decline|counter|end)$/);
      if (method === 'POST' && treatyAction) {
        const t = await db.get('SELECT * FROM soc_treaties WHERE id = ?',
          [Number(treatyAction[1])]);
        if (!t) throw socError(404, 'Tratado não encontrado.');
        const action = treatyAction[2];
        const isParty = t.proposer_id === user.id || t.counterparty_id === user.id;
        if (!isParty) throw socError(403, 'Você não participa deste tratado.');
        if (action === 'accept') {
          if (t.counterparty_id !== user.id || t.status !== 'proposed') {
            throw socError(409, 'Só a contraparte aceita uma proposta aberta.');
          }
          const starts = now();
          const ends = starts + t.duration_days * DAY;
          await db.run(
            `UPDATE soc_treaties SET status = 'active', starts_at = ?, ends_at = ?,
             updated_at = ? WHERE id = ?`, [starts, ends, now(), t.id]);
          if (t.parent_id) {
            await db.run(
              "UPDATE soc_treaties SET status = 'superseded', updated_at = ? WHERE id = ?",
              [now(), t.parent_id]);
          }
          await markTutorial(user.id, 'acordo');
          await markTutorial(t.proposer_id, 'acordo');
          await audit(db, user.id, 'society.treaty.accept', String(t.id));
          const fresh = await db.get('SELECT * FROM soc_treaties WHERE id = ?', [t.id]);
          return ok({ treaty: treatyView(fresh, user.id) });
        }
        if (action === 'decline') {
          if (t.status !== 'proposed') throw socError(409, 'Proposta não está aberta.');
          await db.run(
            "UPDATE soc_treaties SET status = 'declined', updated_at = ? WHERE id = ?",
            [now(), t.id]);
          return ok({ status: 'declined' });
        }
        if (action === 'counter') {
          if (t.counterparty_id !== user.id || t.status !== 'proposed') {
            throw socError(409, 'Só a contraparte faz contraproposta.');
          }
          const durationDays = clamp(int(body.durationDays, t.duration_days), 1, 365);
          const conditions = { note: cleanText(body.note, 300) };
          if (conditions.note) ensureCleanText(conditions.note);
          const info = await db.run(`INSERT INTO soc_treaties
            (proposer_id, counterparty_id, type, conditions_json, duration_days,
             parent_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [user.id, t.proposer_id, t.type, JSON.stringify(conditions),
             durationDays, t.id, now(), now()]);
          await db.run(
            "UPDATE soc_treaties SET status = 'countered', updated_at = ? WHERE id = ?",
            [now(), t.id]);
          await notify(db, t.proposer_id, 'news', 'Contraproposta diplomática',
            `${user.display_name} fez uma contraproposta de ${TREATY_TYPES[t.type]}.`);
          return ok({ id: Number(info.lastInsertRowid), status: 'proposed',
            parentId: t.id }, 201);
        }
        // end
        if (t.status !== 'active') throw socError(409, 'Tratado não está ativo.');
        await db.run(
          "UPDATE soc_treaties SET status = 'ended', ends_at = ?, updated_at = ? WHERE id = ?",
          [now(), now(), t.id]);
        await audit(db, user.id, 'society.treaty.end', String(t.id));
        return ok({ status: 'ended',
          note: 'Encerrar tratado não destrói cidade nem rouba progresso; só cessam os efeitos.' });
      }

      // ----- competições -----
      const competitionAction = path.match(
        /^\/api\/society\/competitions\/(\d+)\/(join|claim)$/);
      if (method === 'POST' && competitionAction) {
        const comp = await db.get('SELECT * FROM soc_competitions WHERE id = ?',
          [Number(competitionAction[1])]);
        if (!comp) throw socError(404, 'Competição não encontrada.');
        if (competitionAction[2] === 'join') {
          if (comp.status !== 'open' || comp.ends_at <= now()) {
            throw socError(409, 'Competição encerrada.');
          }
          await requireSave(user.id);
          await db.run(`INSERT OR IGNORE INTO soc_competition_entries
            (competition_id, user_id, baseline_json, updated_at)
            VALUES (?, ?, ?, ?)`,
            [comp.id, user.id, JSON.stringify({ joinedAt: now() }), now()]);
          await refreshCompetitionEntries(comp);
          await markTutorial(user.id, 'competicao');
          const mine = await db.get(
            `SELECT raw_score AS rawScore, score FROM soc_competition_entries
             WHERE competition_id = ? AND user_id = ?`, [comp.id, user.id]);
          return ok({ joined: true, ...mine });
        }
        // claim (título cosmético; campeão recebe título de campeão)
        if (comp.ends_at > now()) throw socError(409, 'Competição ainda não terminou.');
        if (comp.status === 'open') {
          await refreshCompetitionEntries(comp);
          await db.run("UPDATE soc_competitions SET status = 'closed' WHERE id = ?",
            [comp.id]);
        }
        const entry = await db.get(
          `SELECT * FROM soc_competition_entries
           WHERE competition_id = ? AND user_id = ?`, [comp.id, user.id]);
        if (!entry) throw socError(404, 'Você não participou desta competição.');
        if (entry.claimed_at) throw socError(409, 'Recompensa já resgatada.');
        const rank = Number((await db.get(
          `SELECT COUNT(*) AS n FROM soc_competition_entries
           WHERE competition_id = ? AND score > ?`, [comp.id, entry.score])).n) + 1;
        const title = rank === 1
          ? `Campeão: ${COMPETITION_CATEGORIES[comp.category] || comp.category}`
          : comp.reward_title;
        await db.run(
          `UPDATE soc_competition_entries SET claimed_at = ?
           WHERE competition_id = ? AND user_id = ?`, [now(), comp.id, user.id]);
        if (title) {
          await ensureProfile(user.id);
          await db.run('UPDATE soc_profiles SET title = ?, updated_at = ? WHERE user_id = ?',
            [title, now(), user.id]);
        }
        await addReputation(user.id, rank === 1 ? 3 : 1,
          `Competição ${comp.title}: ${rank}º lugar`, 'competicao', comp.id);
        return ok({ rank, title, score: entry.score,
          note: 'Recompensa cosmética (título) — nenhuma vantagem competitiva comprável.' });
      }

      // ----- eventos globais compartilhados -----
      const globalContribute = path.match(
        /^\/api\/society\/global-events\/(\d+)\/contribute$/);
      if (method === 'POST' && globalContribute) {
        await ensureNotMuted(user.id);
        const event = await db.get('SELECT * FROM soc_global_events WHERE id = ?',
          [Number(globalContribute[1])]);
        if (!event || event.status !== 'open' || event.ends_at <= now()) {
          throw socError(409, 'Evento global não está aberto.');
        }
        const coins = int(body.coins);
        if (coins < 1) throw socError(400, 'Informe moedas para contribuir.');
        const idemKey = body.idempotencyKey || null;
        const fingerprint = `global-event:${event.id}:${coins}`;
        const replay = await idemReplay(user.id, idemKey, fingerprint);
        if (replay) return ok(replay);
        await checkTransferLimits(user, cfg, coins, 'global_event');
        const loaded = await requireSave(user.id);
        debitCoins(loaded.save, coins);
        const revision = await storeSave(user.id, loaded.save,
          `society-global-event:${event.id}`);
        if (revision === null) throw socError(422, 'Save inválido.');
        const already = await db.get(
          `SELECT id FROM soc_global_event_contributions
           WHERE event_id = ? AND user_id = ? LIMIT 1`, [event.id, user.id]);
        await db.run(`INSERT INTO soc_global_event_contributions
          (event_id, user_id, coins, idempotency_key, created_at)
          VALUES (?, ?, ?, ?, ?)`, [event.id, user.id, coins, idemKey, now()]);
        const raised = Number(event.raised_coins) + coins;
        const contributors = Number(event.contributors) + (already ? 0 : 1);
        const completed = raised >= event.goal_coins
          && contributors >= event.goal_contributors;
        await db.run(
          `UPDATE soc_global_events SET raised_coins = ?, contributors = ?,
           status = ?, completed_at = ? WHERE id = ?`,
          [raised, contributors, completed ? 'completed' : 'open',
           completed ? now() : null, event.id]);
        await logTransfer(user.id, null, 'global_event', coins);
        await addReputation(user.id, 1,
          `Contribuição ao evento global "${event.title}"`, 'evento_global', event.id);
        const fresh = await db.get('SELECT * FROM soc_global_events WHERE id = ?',
          [event.id]);
        if (completed) {
          pendingWorldEffects.push(fresh);
          await audit(db, user.id, 'society.global_event.completed', String(event.id));
        }
        const response = { event: globalEventView(fresh), contributed: coins, revision };
        await idemStore(user.id, idemKey, fingerprint, response);
        return ok(response);
      }

      // ----- canais / comunicação -----
      if (method === 'POST' && path === '/api/society/channels') {
        await ensureNotMuted(user.id);
        const name = cleanText(body.name, 60);
        if (name.length < 3) throw socError(400, 'Nome do canal precisa de pelo menos 3 caracteres.');
        ensureCleanText(name);
        const info = await db.run(`INSERT INTO soc_channels
          (kind, name, created_by, created_at) VALUES ('grupo', ?, ?, ?)`,
          [name, user.id, now()]);
        const channelId = Number(info.lastInsertRowid);
        await db.run(`INSERT INTO soc_channel_members
          (channel_id, user_id, role, joined_at) VALUES (?, ?, 'officer', ?)`,
          [channelId, user.id, now()]);
        const channel = await db.get('SELECT * FROM soc_channels WHERE id = ?', [channelId]);
        return ok({ channel: await channelView(channel, user.id) }, 201);
      }
      const channelAction = path.match(
        /^\/api\/society\/channels\/(\d+)\/(messages|invite|report)$/);
      if (method === 'POST' && channelAction) {
        const channelId = Number(channelAction[1]);
        const action = channelAction[2];
        const channel = await db.get('SELECT * FROM soc_channels WHERE id = ?', [channelId]);
        if (!channel) throw socError(404, 'Canal não encontrado.');
        const member = await db.get(
          'SELECT * FROM soc_channel_members WHERE channel_id = ? AND user_id = ?',
          [channelId, user.id]);
        if (!member) throw socError(403, 'Você não participa deste canal.');
        if (action === 'messages') {
          if (!rateLimit(`soc-msg:${user.id}`, 60, 60_000)) {
            throw socError(429, 'Muitas mensagens. Aguarde um pouco.');
          }
          await ensureNotMuted(user.id);
          const text = cleanText(body.body, 1000);
          if (!text) throw socError(400, 'Mensagem vazia.');
          ensureCleanText(text);
          const kind = body.kind === 'announcement' ? 'announcement' : 'message';
          if (kind === 'announcement' && member.role !== 'officer') {
            throw socError(403, 'Só oficiais publicam comunicados no canal.');
          }
          const info = await db.run(`INSERT INTO soc_channel_messages
            (channel_id, sender_id, body, kind, created_at) VALUES (?, ?, ?, ?, ?)`,
            [channelId, user.id, text, kind, now()]);
          return ok({ id: Number(info.lastInsertRowid), kind }, 201);
        }
        if (action === 'invite') {
          if (channel.kind === 'org') {
            throw socError(400, 'Canal de organização: convide pela organização.');
          }
          const targetId = int(body.userId);
          const target = await db.get(
            "SELECT * FROM users WHERE id = ? AND role = 'player'", [targetId]);
          if (!target) throw socError(404, 'Jogador não encontrado.');
          if (await isBlocked(user.id, targetId)) {
            throw socError(403, 'Não é possível convidar este jogador.');
          }
          await db.run(`INSERT OR IGNORE INTO soc_channel_members
            (channel_id, user_id, role, joined_at) VALUES (?, ?, 'member', ?)`,
            [channelId, targetId, now()]);
          await notify(db, targetId, 'news', 'Convite para canal',
            `Você foi adicionado ao canal "${channel.name}".`);
          return ok({ invited: targetId });
        }
        // report
        const messageId = int(body.messageId);
        const reason = cleanText(body.reason, 400);
        if (!messageId || !reason) throw socError(400, 'Informe a mensagem e o motivo.');
        const message = await db.get(
          'SELECT * FROM soc_channel_messages WHERE id = ? AND channel_id = ?',
          [messageId, channelId]);
        if (!message) throw socError(404, 'Mensagem não encontrada neste canal.');
        await db.run(`INSERT INTO reports (reporter_id, reported_id, reason, created_at)
          VALUES (?, ?, ?, ?)`,
          [user.id, message.sender_id,
           `Canal #${channelId} mensagem #${messageId}: ${reason}`, now()]);
        await audit(db, user.id, 'society.channel.report', `${channelId}:${messageId}`);
        return ok({ reported: true }, 201);
      }

      // ----- mentoria -----
      if (method === 'POST' && path === '/api/society/mentorships') {
        const mentorId = int(body.mentorId);
        if (!mentorId || mentorId === user.id) throw socError(400, 'Informe o mentor.');
        const profile = await db.get(
          'SELECT * FROM soc_profiles WHERE user_id = ? AND mentor_opt_in = 1', [mentorId]);
        if (!profile) throw socError(404, 'Mentor não disponível.');
        const rep = await reputationOf(mentorId);
        if (rep.score < 60) throw socError(403, 'Mentor sem reputação mínima no momento.');
        if (await isBlocked(user.id, mentorId)) {
          throw socError(403, 'Mentoria indisponível com este jogador.');
        }
        try {
          const info = await db.run(`INSERT INTO soc_mentorships
            (mentor_id, mentee_id, created_at, updated_at) VALUES (?, ?, ?, ?)`,
            [mentorId, user.id, now(), now()]);
          await notify(db, mentorId, 'news', 'Pedido de mentoria',
            `${user.display_name} pediu sua mentoria na sociedade global.`);
          return ok({ id: Number(info.lastInsertRowid), status: 'requested' }, 201);
        } catch { throw socError(409, 'Já existe relação de mentoria com este jogador.'); }
      }
      const mentorshipAction = path.match(
        /^\/api\/society\/mentorships\/(\d+)\/(accept|decline|end)$/);
      if (method === 'POST' && mentorshipAction) {
        const m = await db.get('SELECT * FROM soc_mentorships WHERE id = ?',
          [Number(mentorshipAction[1])]);
        if (!m) throw socError(404, 'Mentoria não encontrada.');
        const action = mentorshipAction[2];
        if (action === 'accept') {
          if (m.mentor_id !== user.id || m.status !== 'requested') {
            throw socError(409, 'Só o mentor aceita um pedido aberto.');
          }
          const active = Number((await db.get(
            `SELECT COUNT(*) AS n FROM soc_mentorships
             WHERE mentor_id = ? AND status = 'active'`, [user.id])).n);
          if (active >= 3) throw socError(429, 'Limite de 3 mentorados ativos.');
          await db.run(
            "UPDATE soc_mentorships SET status = 'active', updated_at = ? WHERE id = ?",
            [now(), m.id]);
          await addReputation(user.id, 1, 'Mentoria aceita', 'mentoria', m.id);
          return ok({ status: 'active' });
        }
        if (m.mentor_id !== user.id && m.mentee_id !== user.id) {
          throw socError(403, 'Você não participa desta mentoria.');
        }
        await db.run(
          'UPDATE soc_mentorships SET status = ?, updated_at = ? WHERE id = ?',
          [action === 'decline' ? 'declined' : 'ended', now(), m.id]);
        return ok({ status: action === 'decline' ? 'declined' : 'ended' });
      }

      if (isAdminSociety) return dispatchAdminMutate();
      throw socError(404, 'Rota da sociedade não encontrada.');
    }

    // ---------- administração / moderação da sociedade ----------
    async function dispatchAdminGet() {
      if (path === '/api/admin/society/overview') {
        const count = async (sql, params = []) => Number((await db.get(sql, params)).n);
        const inflation = {};
        for (const [resource, ref] of Object.entries(prices)) {
          const avg = await db.get(
            `SELECT AVG(unit_price) AS a, COUNT(*) AS n FROM soc_market_tx
             WHERE resource = ? AND created_at >= ?`, [resource, now() - 7 * DAY]);
          inflation[resource] = {
            referencePrice: round2(ref),
            marketplaceAvg7d: avg.a ? round2(Number(avg.a)) : null,
            trades7d: Number(avg.n),
            deviationPct: avg.a
              ? round2(((Number(avg.a) - ref) / ref) * 100) : null,
          };
        }
        return ok({
          serverNow: now(), settings: cfg, defaults: DEFAULT_SETTINGS,
          counts: {
            profiles: await count('SELECT COUNT(*) AS n FROM soc_profiles'),
            organizations: await count("SELECT COUNT(*) AS n FROM soc_orgs WHERE status = 'active'"),
            openOrders: await count("SELECT COUNT(*) AS n FROM soc_market_orders WHERE status = 'open'"),
            marketTrades: await count('SELECT COUNT(*) AS n FROM soc_market_tx'),
            contractsActive: await count("SELECT COUNT(*) AS n FROM soc_contracts WHERE status = 'active'"),
            projectsOpen: await count("SELECT COUNT(*) AS n FROM soc_projects WHERE status = 'open'"),
            treatiesActive: await count("SELECT COUNT(*) AS n FROM soc_treaties WHERE status = 'active'"),
            disputesOpen: await count("SELECT COUNT(*) AS n FROM soc_disputes WHERE status = 'open'"),
            fraudFlagsOpen: await count("SELECT COUNT(*) AS n FROM soc_fraud_flags WHERE status = 'open'"),
            repContestsOpen: await count("SELECT COUNT(*) AS n FROM soc_rep_contests WHERE status = 'open'"),
          },
          inflation,
          inflationNote: 'Desvio do preço médio do marketplace (7d) vs mercado '
            + 'mundial. Sem transações, o desvio é nulo — nada é estimado.',
          disputes: await db.all(
            `SELECT d.id, d.tx_id AS txId, d.opener_id AS openerId, d.reason,
                    d.evidence, d.status, d.created_at AS createdAt,
                    t.seller_id AS sellerId, t.buyer_id AS buyerId, t.resource,
                    t.qty, t.total, t.tax
             FROM soc_disputes d JOIN soc_market_tx t ON t.id = d.tx_id
             WHERE d.status = 'open' ORDER BY d.id LIMIT 50`),
          fraudFlags: await db.all(
            `SELECT id, user_id AS userId, kind, detail, severity, status,
                    created_at AS createdAt FROM soc_fraud_flags
             WHERE status = 'open' ORDER BY id DESC LIMIT 50`),
          repContests: await db.all(
            `SELECT c.id, c.user_id AS userId, c.event_id AS eventId, c.reason,
                    c.status, c.created_at AS createdAt, e.delta, e.reason AS eventReason
             FROM soc_rep_contests c
             JOIN soc_reputation_events e ON e.id = c.event_id
             WHERE c.status = 'open' ORDER BY c.id LIMIT 50`),
          organizations: await (async () => {
            const rows = await db.all(
              `SELECT id, name, type, status, score FROM soc_orgs
               ORDER BY id DESC LIMIT 50`);
            for (const o of rows) {
              o.memberCount = Number((await db.get(
                'SELECT COUNT(*) AS n FROM soc_org_members WHERE org_id = ?',
                [o.id])).n);
            }
            return rows;
          })(),
        });
      }
      if (path === '/api/admin/society/transactions') {
        const userId = int(url.searchParams.get('userId'));
        if (!userId) throw socError(400, 'Informe userId para investigar.');
        return ok({
          userId,
          transfers: await db.all(
            `SELECT id, counterparty_id AS counterpartyId, kind, coins,
                    created_at AS createdAt FROM soc_transfer_log
             WHERE user_id = ? ORDER BY id DESC LIMIT 100`, [userId]),
          marketTrades: await db.all(
            `SELECT id, seller_id AS sellerId, buyer_id AS buyerId, resource, qty,
                    unit_price AS unitPrice, total, tax, status,
                    created_at AS createdAt FROM soc_market_tx
             WHERE seller_id = ? OR buyer_id = ? ORDER BY id DESC LIMIT 100`,
            [userId, userId]),
          contracts: (await db.all(
            `SELECT * FROM soc_contracts
             WHERE proposer_id = ? OR counterparty_id = ? ORDER BY id DESC LIMIT 50`,
            [userId, userId])).map((c) => contractView(c, userId)),
          reputation: await reputationOf(userId),
          audit: await db.all(
            `SELECT id, action, detail, created_at AS createdAt FROM audit_log
             WHERE actor_id = ? AND action LIKE 'society.%'
             ORDER BY id DESC LIMIT 100`, [userId]),
        });
      }
      throw socError(404, 'Rota administrativa da sociedade não encontrada.');
    }

    async function dispatchAdminMutate() {
      if (method === 'POST' && path === '/api/admin/society/settings') {
        const updates = {};
        for (const [key, value] of Object.entries(body || {})) {
          if (!(key in DEFAULT_SETTINGS)) continue;
          const n = Number(value);
          if (!Number.isFinite(n) || n < 0) {
            throw socError(400, `Valor inválido para ${key}.`);
          }
          updates[key] = n;
          await db.run(`INSERT INTO soc_settings (key, value) VALUES (?, ?)
            ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
            [key, String(n)]);
        }
        await audit(db, user.id, 'society.admin.settings', JSON.stringify(updates));
        return ok({ settings: await settings(), updated: updates });
      }
      const disputeResolve = path.match(
        /^\/api\/admin\/society\/disputes\/(\d+)\/resolve$/);
      if (method === 'POST' && disputeResolve) {
        const dispute = await db.get(
          "SELECT * FROM soc_disputes WHERE id = ? AND status = 'open'",
          [Number(disputeResolve[1])]);
        if (!dispute) throw socError(404, 'Disputa aberta não encontrada.');
        const decision = body.decision === 'refund' ? 'refund' : 'rejected';
        const resolution = cleanText(body.resolution, 500)
          || (decision === 'refund' ? 'Reembolso aprovado pela moderação.'
            : 'Disputa rejeitada após análise das evidências.');
        const tx = await db.get('SELECT * FROM soc_market_tx WHERE id = ?', [dispute.tx_id]);
        let refunded = 0;
        if (decision === 'refund' && tx) {
          const seller = await loadSave(tx.seller_id);
          const buyer = await loadSave(tx.buyer_id);
          if (seller && buyer) {
            // Reversão limitada ao que existe: vendedor devolve o líquido,
            // comprador devolve o estoque que ainda tiver.
            refunded = Math.min(tx.total - tx.tax, Math.floor(seller.save.coins));
            debitCoins(seller.save, refunded);
            creditCoins(buyer.save, refunded);
            const stockBack = Math.min(tx.qty, getSaveStock(buyer.save, tx.resource));
            adjustSaveStock(buyer.save, tx.resource, -stockBack);
            adjustSaveStock(seller.save, tx.resource, stockBack);
            await storeSave(tx.seller_id, seller.save, `society-dispute-refund:${tx.id}`);
            await storeSave(tx.buyer_id, buyer.save, `society-dispute-refund:${tx.id}`);
          }
          await db.run("UPDATE soc_market_tx SET status = 'refunded' WHERE id = ?", [tx.id]);
          await addReputation(tx.seller_id, -5,
            `Disputa #${dispute.id} resolvida com reembolso`, 'disputa', dispute.id);
          await notify(db, tx.buyer_id, 'news', 'Disputa resolvida',
            `Você recebeu reembolso de ${refunded} moedas na transação #${tx.id}.`);
        } else if (tx) {
          await db.run("UPDATE soc_market_tx SET status = 'completed' WHERE id = ?", [tx.id]);
        }
        await db.run(
          `UPDATE soc_disputes SET status = ?, resolution = ?, resolved_by = ?,
           resolved_at = ? WHERE id = ?`,
          [decision === 'refund' ? 'resolved_refund' : 'resolved_rejected',
           resolution, user.id, now(), dispute.id]);
        await audit(db, user.id, 'society.admin.dispute.resolve',
          `${dispute.id}:${decision}:${refunded}`);
        return ok({ decision, refunded, resolution });
      }
      const flagReview = path.match(
        /^\/api\/admin\/society\/fraud-flags\/(\d+)\/review$/);
      if (method === 'POST' && flagReview) {
        const status = ['reviewed', 'dismissed', 'actioned'].includes(body.status)
          ? body.status : 'reviewed';
        const upd = await db.run(
          `UPDATE soc_fraud_flags SET status = ?, reviewed_by = ?, reviewed_at = ?
           WHERE id = ? AND status = 'open'`,
          [status, user.id, now(), Number(flagReview[1])]);
        if (!upd.changes) throw socError(404, 'Flag aberta não encontrada.');
        await audit(db, user.id, 'society.admin.fraud.review',
          `${flagReview[1]}:${status}`);
        return ok({ status,
          note: 'Flag é sinal para revisão humana; punição, se houver, é pelo '
            + 'sistema de punições com apelação.' });
      }
      const contestDecide = path.match(
        /^\/api\/admin\/society\/rep-contests\/(\d+)\/decide$/);
      if (method === 'POST' && contestDecide) {
        const contest = await db.get(
          "SELECT * FROM soc_rep_contests WHERE id = ? AND status = 'open'",
          [Number(contestDecide[1])]);
        if (!contest) throw socError(404, 'Contestação aberta não encontrada.');
        const accept = body.decision === 'accept';
        const resolution = cleanText(body.resolution, 500)
          || (accept ? 'Contestação aceita: evento revertido.'
            : 'Contestação rejeitada após análise.');
        if (accept) {
          const event = await db.get(
            'SELECT * FROM soc_reputation_events WHERE id = ?', [contest.event_id]);
          if (event) {
            await addReputation(contest.user_id, -Number(event.delta),
              `Reversão por contestação #${contest.id}`, 'contestacao', contest.id);
          }
        }
        await db.run(
          `UPDATE soc_rep_contests SET status = ?, resolution = ?,
           decided_by = ?, decided_at = ? WHERE id = ?`,
          [accept ? 'accepted' : 'rejected', resolution, user.id, now(), contest.id]);
        await notify(db, contest.user_id, 'news', 'Contestação de reputação decidida',
          resolution);
        await audit(db, user.id, 'society.admin.rep-contest',
          `${contest.id}:${accept ? 'accepted' : 'rejected'}`);
        return ok({ status: accept ? 'accepted' : 'rejected', resolution,
          reputation: await reputationOf(contest.user_id) });
      }
      const orgAdmin = path.match(
        /^\/api\/admin\/society\/orgs\/(\d+)\/(suspend|reactivate)$/);
      if (method === 'POST' && orgAdmin) {
        const org = await db.get('SELECT * FROM soc_orgs WHERE id = ?',
          [Number(orgAdmin[1])]);
        if (!org) throw socError(404, 'Organização não encontrada.');
        const status = orgAdmin[2] === 'suspend' ? 'suspended' : 'active';
        await db.run('UPDATE soc_orgs SET status = ? WHERE id = ?', [status, org.id]);
        await orgHistory(org.id, user.id, `organizacao.${status}`,
          cleanText(body.reason, 300) || 'decisão da moderação');
        await audit(db, user.id, `society.admin.org.${orgAdmin[2]}`, String(org.id));
        return ok({ status });
      }
      if (method === 'POST' && path === '/api/admin/society/global-events') {
        const kind = GLOBAL_EVENT_KINDS[body.kind] ? body.kind : null;
        const title = cleanText(body.title, 100);
        if (!kind || title.length < 3) throw socError(400, 'Tipo e título são obrigatórios.');
        const info = await db.run(`INSERT INTO soc_global_events
          (kind, title, description, goal_coins, goal_contributors, effect_json,
           starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [kind, title, cleanText(body.description, 500),
           clamp(int(body.goalCoins, 50000), 100, 50_000_000),
           clamp(int(body.goalContributors, 3), 1, 1000),
           JSON.stringify((body.effect && typeof body.effect === 'object')
             ? body.effect : {}),
           now(), now() + clamp(int(body.days, 7), 1, 60) * DAY, now()]);
        await audit(db, user.id, 'society.admin.global-event.create', title);
        const event = await db.get('SELECT * FROM soc_global_events WHERE id = ?',
          [Number(info.lastInsertRowid)]);
        return ok({ event: globalEventView(event) }, 201);
      }
      if (method === 'POST' && path === '/api/admin/society/competitions') {
        const category = COMPETITION_CATEGORIES[body.category] ? body.category : null;
        if (!category) throw socError(400, 'Categoria inválida.');
        const info = await db.run(`INSERT INTO soc_competitions
          (category, title, starts_at, ends_at, reward_title, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`,
          [category,
           cleanText(body.title, 100)
             || `${COMPETITION_CATEGORIES[category]} — Temporada especial`,
           now(), now() + clamp(int(body.days, 14), 1, 90) * DAY,
           cleanText(body.rewardTitle, 60)
             || `Destaque: ${COMPETITION_CATEGORIES[category]}`, now()]);
        await audit(db, user.id, 'society.admin.competition.create', category);
        return ok({ id: Number(info.lastInsertRowid) }, 201);
      }
      throw socError(404, 'Rota administrativa da sociedade não encontrada.');
    }
  }

  // Exclusão de conta: encerra escrows sem prender recursos de terceiros.
  // Ordens próprias são canceladas (escrow some com a conta); contratos
  // ativos são quebrados com reembolso à contraparte; propostas somem.
  async function cleanupUser(userId) {
    return withLock(async () => {
      await db.transaction(async () => {
        const orders = await db.all(
          "SELECT * FROM soc_market_orders WHERE owner_id = ? AND status = 'open'",
          [userId]);
        for (const o of orders) {
          await db.run(
            "UPDATE soc_market_orders SET status = 'cancelled', escrow_coins = 0 WHERE id = ?",
            [o.id]);
        }
        const contracts = await db.all(
          `SELECT * FROM soc_contracts WHERE status = 'active'
           AND (proposer_id = ? OR counterparty_id = ?)`, [userId, userId]);
        for (const c of contracts) {
          // Reembolso do escrow ao comprador se ele não é quem exclui.
          if (c.proposer_id !== userId && c.escrow_coins > 0) {
            const buyer = await loadSave(c.proposer_id);
            if (buyer) {
              creditCoins(buyer.save, c.escrow_coins);
              await storeSave(c.proposer_id, buyer.save,
                `society-contract-account-deleted:${c.id}`);
            }
          }
          await db.run(
            `UPDATE soc_contracts SET status = 'broken', escrow_coins = 0,
             break_reason = 'conta excluída', closed_at = ?, updated_at = ?
             WHERE id = ?`, [now(), now(), c.id]);
        }
        await db.run(
          `UPDATE soc_contracts SET status = 'cancelled', closed_at = ?
           WHERE status = 'proposed' AND (proposer_id = ? OR counterparty_id = ?)`,
          [now(), userId, userId]);
        await db.run(
          `UPDATE soc_treaties SET status = 'ended', updated_at = ?
           WHERE status IN ('proposed','active')
             AND (proposer_id = ? OR counterparty_id = ?)`, [now(), userId, userId]);
        await db.run(
          `UPDATE soc_investments SET status = 'declined', closed_at = ?
           WHERE status = 'proposed' AND (investor_id = ? OR investee_id = ?)`,
          [now(), userId, userId]);
        // Liderança de organizações: transfere ao membro mais antigo.
        const led = await db.all(
          `SELECT org_id FROM soc_org_members
           WHERE user_id = ? AND role = 'leader'`, [userId]);
        for (const row of led) {
          const heir = await db.get(
            `SELECT user_id FROM soc_org_members
             WHERE org_id = ? AND user_id != ?
             ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined_at LIMIT 1`,
            [row.org_id, userId]);
          if (heir) {
            await db.run(
              "UPDATE soc_org_members SET role = 'leader' WHERE org_id = ? AND user_id = ?",
              [row.org_id, heir.user_id]);
            await orgHistory(row.org_id, null, 'lideranca.transferida',
              'conta do líder excluída');
          } else {
            await db.run(
              "UPDATE soc_orgs SET status = 'dissolved' WHERE id = ?", [row.org_id]);
          }
        }
      });
    });
  }

  return { handle, cleanupUser, settings, referencePrices, reputationOf };
}
