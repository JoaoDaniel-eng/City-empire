// City Empire — Fase 13: cooperação espacial multiplayer (servidor
// autoritativo, mesmo padrão de geopolitics.mjs/society.mjs: o app.mjs
// apenas delega /api/space/* e /api/admin/space/*).
//
// Princípios inegociáveis:
//  - nada é criado do nada: contribuições e comércio debitam a cidade
//    sincronizada validada e ficam em escrow registrado; conclusão de
//    projeto distribui PRESTÍGIO (não comprável, sem moeda do nada);
//  - propriedade/contribuição/recompensa/responsabilidade claras: cada
//    projeto registra dono, meta, contribuições por jogador e fatias;
//  - sem destruição: nenhum acordo/projeto apaga cidade, colônia ou
//    progresso de ninguém; cancelar devolve escrow ao contribuinte;
//  - civilizações simuladas do mundo vivo podem ser parceiras rotuladas
//    (simulated) em acordos — nunca fingidas como jogadores;
//  - mutações serializadas por mutex + transação única + idempotência
//    com fingerprint quando o cliente envia chave.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { WORLD_COMMODITIES, getSaveStock, adjustSaveStock,
  createWorldState } from './world.mjs';

export const SPACE_PROJECT_KINDS = {
  ciencia_conjunta: 'Projeto científico conjunto',
  estacao_compartilhada: 'Estação orbital compartilhada',
  colonizacao_coletiva: 'Colonização coletiva',
  competicao_cientifica: 'Competição científica',
};
export const SPACE_AGREEMENT_KINDS = {
  exploracao: 'Acordo de exploração conjunta',
  parceria: 'Parceria espacial',
  comercio: 'Acordo de comércio espacial',
  ciencia: 'Tratado de ciência espacial',
};
export const SPACE_DESTINATIONS_SERVER = [
  { id: 'orbita', name: 'Órbita terrestre', emoji: '🛰️', x: 50, y: 46 },
  { id: 'lua', name: 'Lua', emoji: '🌙', x: 63, y: 34 },
  { id: 'marte', name: 'Marte', emoji: '🔴', x: 76, y: 52 },
  { id: 'asteroides', name: 'Cinturão de asteroides', emoji: '☄️', x: 84, y: 30 },
  { id: 'ceres', name: 'Ceres', emoji: '⚪', x: 88, y: 44 },
  { id: 'europa', name: 'Europa', emoji: '🧊', x: 24, y: 22 },
  { id: 'tita', name: 'Titã', emoji: '🟠', x: 14, y: 40 },
  { id: 'auriga', name: 'Sistema Auriga', emoji: '✨', x: 50, y: 10 },
];
const HONESTY_NOTE = 'Cooperação espacial entre impérios reais é validada no '
  + 'servidor com escrow e idempotência; civilizações marcadas como '
  + 'simuladas são simuladas por regras (não são jogadores). Recompensas '
  + 'são prestígio espacial — nenhuma moeda ou recurso é criado do nada e '
  + 'nada destrói cidade, colônia ou progresso de ninguém.';
const DAY = 24 * 3600 * 1000;
const now = () => Date.now();
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo));
const round2 = (v) => Math.round(v * 100) / 100;
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');
function spaceError(status, message, code, extra = {}) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}), extra });
}

export function createSpaceService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 5, projectGoalMax: 5000000,
    tradeFeePct: 2 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM space_settings');
      for (const r of rows) {
        if (r.key in out) {
          const n = Number(r.value);
          if (Number.isFinite(n)) out[r.key] = n;
        }
      }
    } catch { /* tabela ainda inexistente (backup antigo): padrão seguro */ }
    return out;
  }

  // ---------- civilizações simuladas (parceiras rotuladas) ----------
  let civCache = { at: 0, civs: null };
  async function civs() {
    if (civCache.civs && now() - civCache.at < 15_000) return civCache.civs;
    let list = null;
    if (world && typeof world.getWorldView === 'function') {
      try {
        const view = await world.getWorldView({ historyLimit: 1 });
        if (view && Array.isArray(view.civilizations) && view.civilizations.length) {
          list = view.civilizations.map((c) => ({
            id: c.id, name: c.name, emoji: c.emoji, simulated: true }));
        }
      } catch { /* mundo indisponível: fallback determinístico rotulado */ }
    }
    if (!list) {
      list = createWorldState({}).civilizations.map((c) => ({
        id: c.id, name: c.name, emoji: c.emoji, simulated: true }));
    }
    civCache = { at: now(), civs: list };
    return list;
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
      VALUES (?, ?, 'space', ?, ?)`, [userId, revision, reason, now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'space', ?)`,
        [userId, revision, JSON.stringify(check.state), check.state.version || 1, now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw spaceError(409,
        'Sincronize sua cidade antes de participar da cooperação espacial.',
        'no_synced_city');
    }
    return loaded;
  }
  function debitCoins(save, amount) {
    if (Math.floor(save.coins) < amount) {
      throw spaceError(409, 'Moedas insuficientes na cidade sincronizada.',
        'insufficient_coins');
    }
    save.coins = Math.floor(save.coins) - amount;
  }
  function creditCoins(save, amount) {
    save.coins = Math.floor(save.coins) + Math.max(0, Math.floor(amount));
  }
  function debitStock(save, resource, qty) {
    if (getSaveStock(save, resource) < qty) {
      throw spaceError(409,
        `Estoque sincronizado de ${WORLD_COMMODITIES[resource].name} insuficiente.`,
        'insufficient_stock');
    }
    adjustSaveStock(save, resource, -qty);
  }

  // ---------- perfil / prestígio / histórico / idempotência ----------
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM space_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO space_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
        [userId, now(), now()]);
      row = await db.get('SELECT * FROM space_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function addPrestige(userId, points) {
    await ensureProfile(userId);
    await db.run(`UPDATE space_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [Math.max(0, Math.floor(points)), now(), userId]);
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO space_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
      [category, String(title).slice(0, 200), String(detail || '').slice(0, 600),
       actorId, now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `space:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw spaceError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
      [userId, `space:${key}`, JSON.stringify({ fingerprint, body }), now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw spaceError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function playerName(userId) {
    const row = await db.get('SELECT display_name FROM users WHERE id = ?', [userId]);
    return row ? row.display_name : `Jogador ${userId}`;
  }

  // ---------- visões ----------
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT user_id, coins, resource, qty, created_at FROM space_contributions
       WHERE project_id = ? ORDER BY id`, [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      const entry = byUser.get(c.user_id) || { userId: c.user_id, coins: 0, qty: 0 };
      entry.coins += Number(c.coins) || 0;
      entry.qty += Number(c.qty) || 0;
      byUser.set(c.user_id, entry);
    }
    const funded = [...byUser.values()].reduce((s, e) => s + e.coins, 0);
    const contributors = [];
    for (const entry of byUser.values()) {
      contributors.push({ ...entry, name: await playerName(entry.userId),
        sharePct: funded > 0 ? round2(entry.coins / funded * 100) : 0,
        mine: entry.userId === viewerId });
    }
    contributors.sort((a, b) => b.coins - a.coins);
    return {
      id: project.id, kind: project.kind, kindLabel: SPACE_PROJECT_KINDS[project.kind],
      title: project.title, destination: project.destination,
      ownerId: project.owner_id, ownerName: await playerName(project.owner_id),
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), fundedCoins: funded,
      progressPct: project.goal_coins > 0
        ? round2(clamp(funded / project.goal_coins * 100, 0, 100)) : 0,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      contributors,
      responsibility: 'Contribuições ficam em escrow; conclusão distribui '
        + 'prestígio proporcional à fatia; cancelamento devolve o escrow.',
    };
  }
  async function agreementView(agreement, viewerId, civList) {
    const counterpartyName = agreement.counterparty_type === 'civ'
      ? ((civList.find((c) => c.id === agreement.counterparty_id) || {}).name
        || agreement.counterparty_id)
      : await playerName(int(agreement.counterparty_id));
    return {
      id: agreement.id, kind: agreement.kind,
      kindLabel: SPACE_AGREEMENT_KINDS[agreement.kind],
      proposerId: agreement.proposer_id,
      proposerName: await playerName(agreement.proposer_id),
      counterpartyType: agreement.counterparty_type,
      counterpartyId: agreement.counterparty_id,
      counterpartyName,
      counterpartySimulated: agreement.counterparty_type === 'civ',
      destination: agreement.destination, status: agreement.status,
      endsAt: agreement.ends_at, createdAt: agreement.created_at,
      mine: agreement.proposer_id === viewerId
        || (agreement.counterparty_type === 'player'
          && int(agreement.counterparty_id) === viewerId),
      iAmCounterparty: agreement.counterparty_type === 'player'
        && int(agreement.counterparty_id) === viewerId,
    };
  }
  async function tradeView(trade, viewerId) {
    return {
      id: trade.id, sellerId: trade.seller_id,
      sellerName: await playerName(trade.seller_id),
      resource: trade.resource,
      resourceLabel: WORLD_COMMODITIES[trade.resource]
        ? WORLD_COMMODITIES[trade.resource].name : trade.resource,
      qty: Number(trade.qty), priceCoins: Number(trade.price_coins),
      status: trade.status, buyerId: trade.buyer_id,
      mine: trade.seller_id === viewerId, createdAt: trade.created_at,
      endsAt: trade.ends_at,
    };
  }
  async function expireDue() {
    // Projetos vencidos sem meta: cancelados com devolução de escrow.
    const expiredProjects = await db.all(
      `SELECT * FROM space_projects WHERE status = 'open' AND ends_at <= ?`, [now()]);
    for (const project of expiredProjects) {
      await refundProject(project, 'expired');
    }
    const expiredTrades = await db.all(
      `SELECT * FROM space_trades WHERE status = 'open' AND ends_at <= ?`, [now()]);
    for (const trade of expiredTrades) {
      await refundTrade(trade, 'expired');
    }
    await db.run(`UPDATE space_agreements SET status = 'expired', updated_at = ?
      WHERE status IN ('pending','active') AND ends_at IS NOT NULL AND ends_at <= ?`,
      [now(), now()]);
  }
  async function refundProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM space_contributions WHERE project_id = ?', [project.id]);
    for (const c of contributions) {
      const loaded = await loadSave(c.user_id);
      if (!loaded) continue; // conta sem cidade: escrow registrado no histórico
      if (Number(c.coins) > 0) creditCoins(loaded.save, Number(c.coins));
      if (c.resource && Number(c.qty) > 0) {
        adjustSaveStock(loaded.save, c.resource, Number(c.qty));
      }
      await storeSave(c.user_id, loaded.save,
        `Devolução de escrow do projeto espacial ${project.id}`);
      await notify(db, c.user_id, 'reward', 'Escrow espacial devolvido',
        `Projeto "${project.title}" ${status === 'expired' ? 'venceu sem atingir a meta' : 'foi cancelado'}; sua contribuição voltou à cidade sincronizada.`);
    }
    await db.run(`UPDATE space_projects SET status = ?, completed_at = ?
      WHERE id = ?`, [status, now(), project.id]);
    await history('projeto', `Projeto espacial ${status}: ${project.title}`,
      'Escrow devolvido integralmente aos contribuintes.', project.owner_id);
  }
  async function refundTrade(trade, status) {
    const loaded = await loadSave(trade.seller_id);
    if (loaded && Number(trade.qty) > 0) {
      adjustSaveStock(loaded.save, trade.resource, Number(trade.qty));
      await storeSave(trade.seller_id, loaded.save,
        `Devolução de escrow da oferta espacial ${trade.id}`);
    }
    await db.run(`UPDATE space_trades SET status = ?, closed_at = ? WHERE id = ?`,
      [status, now(), trade.id]);
  }
  async function completeProject(project) {
    const contributions = await db.all(
      `SELECT user_id, SUM(coins) AS coins FROM space_contributions
       WHERE project_id = ? GROUP BY user_id`, [project.id]);
    const funded = contributions.reduce((s, c) => s + Number(c.coins || 0), 0);
    const prestigePool = Math.round(20 + Math.sqrt(Math.max(0, funded)) / 4);
    const awards = [];
    for (const c of contributions) {
      const share = funded > 0 ? Number(c.coins || 0) / funded : 0;
      const points = Math.max(1, Math.round(prestigePool * share));
      await addPrestige(c.user_id, points);
      awards.push({ userId: c.user_id, name: await playerName(c.user_id),
        sharePct: round2(share * 100), prestige: points });
      await notify(db, c.user_id, 'reward', 'Projeto espacial concluído',
        `"${project.title}" atingiu a meta. Prestígio espacial +${points} (fatia ${round2(share * 100)}%).`);
    }
    await db.run(`UPDATE space_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [now(), project.id]);
    await history('projeto', `Projeto espacial concluído: ${project.title}`,
      `${SPACE_PROJECT_KINDS[project.kind]} em ${project.destination}; `
      + `prestígio distribuído por fatia de contribuição.`, project.owner_id);
    return awards;
  }
  async function overviewView(user, cfg) {
    const profile = await ensureProfile(user.id);
    const civList = await civs();
    const projects = await db.all(
      `SELECT * FROM space_projects ORDER BY
       CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 40`);
    const agreements = await db.all(
      `SELECT * FROM space_agreements
       WHERE proposer_id = ? OR (counterparty_type = 'player' AND counterparty_id = ?)
       ORDER BY id DESC LIMIT 40`, [user.id, String(user.id)]);
    const trades = await db.all(
      `SELECT * FROM space_trades WHERE status = 'open' OR seller_id = ? OR buyer_id = ?
       ORDER BY id DESC LIMIT 40`, [user.id, user.id]);
    const rankingRows = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM space_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const historyRows = await db.all(
      'SELECT * FROM space_history ORDER BY id DESC LIMIT 30');
    const loaded = await loadSave(user.id);
    return {
      ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null,
        estrategicos: loaded ? getSaveStock(loaded.save, 'estrategicos') : null },
      destinations: SPACE_DESTINATIONS_SERVER,
      projectKinds: SPACE_PROJECT_KINDS,
      agreementKinds: SPACE_AGREEMENT_KINDS,
      civilizations: civList,
      projects: await Promise.all(projects.map((p) => projectView(p, user.id))),
      agreements: await Promise.all(
        agreements.map((a) => agreementView(a, user.id, civList))),
      trades: await Promise.all(trades.map((t) => tradeView(t, user.id))),
      ranking: rankingRows.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      history: historyRows.map((h) => ({ id: h.id, category: h.category,
        title: h.title, detail: h.detail, createdAt: h.created_at })),
      limits: cfg,
      planned: ['Colonização coletiva com colônia compartilhada jogável no '
        + 'mapa estelar local (hoje: projeto conjunto com fatias e prestígio).',
        'Rotas comerciais automáticas entre impérios (hoje: ofertas diretas '
        + 'com escrow + marketplace internacional da Fase 11).'],
    };
  }
  async function mapView() {
    const projects = await db.all(
      `SELECT destination, status, COUNT(*) AS n FROM space_projects
       GROUP BY destination, status`);
    const agreements = await db.get(
      `SELECT COUNT(*) AS n FROM space_agreements WHERE status = 'active'`);
    const trades = await db.get(
      `SELECT COUNT(*) AS n FROM space_trades WHERE status = 'open'`);
    return {
      ok: true, honestyNote: HONESTY_NOTE,
      destinations: SPACE_DESTINATIONS_SERVER.map((dest) => ({
        ...dest,
        openProjects: Number((projects.find((p) => p.destination === dest.id
          && p.status === 'open') || {}).n || 0),
        completedProjects: Number((projects.find((p) => p.destination === dest.id
          && p.status === 'completed') || {}).n || 0),
      })),
      activeAgreements: Number(agreements.n) || 0,
      openTrades: Number(trades.n) || 0,
    };
  }

  // ---------- roteamento ----------
  async function handle({ method, path, body = {}, user }) {
    const isSpace = path.startsWith('/api/space/');
    const isAdmin = path.startsWith('/api/admin/space/');
    if (!isSpace && !isAdmin) return null;
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    try {
      if (method === 'GET' && path === '/api/space/map') {
        return await withLock(() => db.transaction(async () => {
          await expireDue();
          return { status: 200, body: await mapView() };
        }));
      }
      if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
      if (isAdmin && user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      return await withLock(() => db.transaction(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, cfg, ok });
      }));
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message, ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }

  async function route({ method, path, body, user, cfg, ok }) {
    if (method === 'GET' && path === '/api/space/overview') {
      return { status: 200, body: await overviewView(user, cfg) };
    }
    if (method === 'PUT' && path === '/api/space/ranking-opt-in') {
      const optIn = body.optIn === true || body.optIn === 1;
      await ensureProfile(user.id);
      await db.run(`UPDATE space_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [optIn ? 1 : 0, now(), user.id]);
      return ok({ rankingOptIn: optIn,
        note: optIn ? 'Você aparece no ranking público de prestígio espacial.'
          : 'Você saiu do ranking; seu prestígio continua visível só para você.' });
    }

    // ----- projetos conjuntos -----
    if (method === 'POST' && path === '/api/space/projects') {
      const kind = SPACE_PROJECT_KINDS[body.kind] ? body.kind : null;
      const destination = SPACE_DESTINATIONS_SERVER
        .some((d) => d.id === body.destination) ? body.destination : null;
      const title = cleanText(body.title, 80);
      const goalCoins = int(body.goalCoins);
      const days = clamp(int(body.durationDays, 30), 1, 180);
      if (!kind || !destination || title.length < 3
          || goalCoins < 1000 || goalCoins > cfg.projectGoalMax) {
        throw spaceError(400,
          `Informe kind, destination, title (≥3) e goalCoins entre 1.000 e ${cfg.projectGoalMax}.`);
      }
      ensureCleanText(title);
      const open = await db.get(
        `SELECT COUNT(*) AS n FROM space_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id]);
      if (Number(open.n) >= cfg.maxOpenProjectsPerPlayer) {
        throw spaceError(409,
          `Limite de ${cfg.maxOpenProjectsPerPlayer} projetos abertos por jogador.`);
      }
      const inserted = await db.run(
        `INSERT INTO space_projects
         (owner_id, kind, title, destination, goal_coins, status, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        [user.id, kind, title, destination, goalCoins, now() + days * DAY, now()]);
      const project = await db.get('SELECT * FROM space_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto', `Projeto espacial aberto: ${title}`,
        `${SPACE_PROJECT_KINDS[kind]} em ${destination}, meta 🪙 ${goalCoins}.`, user.id);
      await audit(db, user.id, 'space.project.create', `${kind}:${destination}:${goalCoins}`);
      return ok({ project: await projectView(project, user.id) }, 201);
    }
    const contributeMatch = path.match(/^\/api\/space\/projects\/(\d+)\/contribute$/);
    if (method === 'POST' && contributeMatch) {
      const projectId = int(contributeMatch[1]);
      const coins = int(body.coins);
      const resource = body.resource && WORLD_COMMODITIES[body.resource]
        ? body.resource : null;
      const qty = resource ? int(body.qty) : 0;
      if (coins < 1 || coins > 1000000 || (resource && (qty < 1 || qty > 100000))) {
        throw spaceError(400, 'Informe coins entre 1 e 1.000.000 (resource/qty opcionais).');
      }
      const fingerprint = `contribute:${projectId}:${coins}:${resource || ''}:${qty}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const project = await db.get('SELECT * FROM space_projects WHERE id = ?', [projectId]);
      if (!project) throw spaceError(404, 'Projeto não encontrado.');
      if (project.status !== 'open') {
        throw spaceError(409, 'Projeto não está aberto para contribuições.');
      }
      const loaded = await requireSave(user.id);
      debitCoins(loaded.save, coins);
      if (resource && qty > 0) debitStock(loaded.save, resource, qty);
      const revision = await storeSave(user.id, loaded.save,
        `Contribuição ao projeto espacial ${projectId}`);
      if (!revision) throw spaceError(409, 'Não foi possível debitar a cidade sincronizada.');
      await db.run(
        `INSERT INTO space_contributions
         (project_id, user_id, coins, resource, qty, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [projectId, user.id, coins, resource, qty, body.idempotencyKey || null, now()]);
      const fundedRow = await db.get(
        `SELECT COALESCE(SUM(coins),0) AS s FROM space_contributions
         WHERE project_id = ?`, [projectId]);
      let awards = null;
      let completed = false;
      if (Number(fundedRow.s) >= Number(project.goal_coins)) {
        awards = await completeProject(project);
        completed = true;
      }
      const fresh = await db.get('SELECT * FROM space_projects WHERE id = ?', [projectId]);
      const response = { ok: true, project: await projectView(fresh, user.id),
        completed, awards, revision,
        note: completed
          ? 'Meta atingida: prestígio distribuído por fatia; escrow consumido pelo projeto.'
          : 'Contribuição em escrow registrado; cancelamento/vencimento devolve tudo.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      await audit(db, user.id, 'space.project.contribute', `${projectId}:${coins}`);
      return { status: 200, body: response };
    }
    const cancelMatch = path.match(/^\/api\/space\/projects\/(\d+)\/cancel$/);
    if (method === 'POST' && cancelMatch) {
      const project = await db.get('SELECT * FROM space_projects WHERE id = ?',
        [int(cancelMatch[1])]);
      if (!project) throw spaceError(404, 'Projeto não encontrado.');
      if (project.owner_id !== user.id && user.role !== 'admin') {
        throw spaceError(403, 'Só o dono (ou admin) cancela o projeto.');
      }
      if (project.status !== 'open') throw spaceError(409, 'Projeto não está aberto.');
      await refundProject(project, 'cancelled');
      const fresh = await db.get('SELECT * FROM space_projects WHERE id = ?', [project.id]);
      return ok({ project: await projectView(fresh, user.id),
        note: 'Escrow devolvido integralmente aos contribuintes.' });
    }

    // ----- acordos (jogador ou civilização simulada rotulada) -----
    if (method === 'POST' && path === '/api/space/agreements') {
      const kind = SPACE_AGREEMENT_KINDS[body.kind] ? body.kind : null;
      const destination = SPACE_DESTINATIONS_SERVER
        .some((d) => d.id === body.destination) ? body.destination : null;
      const counterpartyType = body.counterpartyType === 'civ' ? 'civ' : 'player';
      const counterpartyId = String(body.counterpartyId || '');
      const days = clamp(int(body.durationDays, 30), 1, 365);
      if (!kind || !destination || !counterpartyId) {
        throw spaceError(400, 'Informe kind, destination e counterpartyId.');
      }
      const civList = await civs();
      if (counterpartyType === 'civ'
          && !civList.some((c) => c.id === counterpartyId)) {
        throw spaceError(400, 'Civilização simulada desconhecida.');
      }
      if (counterpartyType === 'player') {
        if (int(counterpartyId) === user.id) {
          throw spaceError(400, 'Acordo consigo mesmo não faz sentido.');
        }
        const target = await db.get('SELECT id FROM users WHERE id = ?',
          [int(counterpartyId)]);
        if (!target) throw spaceError(404, 'Jogador não encontrado.');
      }
      const status = counterpartyType === 'civ' ? 'active' : 'pending';
      const inserted = await db.run(
        `INSERT INTO space_agreements
         (proposer_id, counterparty_type, counterparty_id, kind, destination,
          status, ends_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, counterpartyType, counterpartyId, kind, destination, status,
         now() + days * DAY, now(), now()]);
      const agreement = await db.get('SELECT * FROM space_agreements WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('acordo',
        `${SPACE_AGREEMENT_KINDS[kind]} ${status === 'active' ? 'firmado' : 'proposto'}`,
        `Destino ${destination}; contraparte ${counterpartyType === 'civ'
          ? 'civilização simulada (rotulada)' : 'jogador real'}.`, user.id);
      if (counterpartyType === 'player') {
        await notify(db, int(counterpartyId), 'reward', 'Proposta de acordo espacial',
          `${user.display_name} propôs ${SPACE_AGREEMENT_KINDS[kind]} em ${destination}.`);
      }
      return ok({ agreement: await agreementView(agreement, user.id, civList),
        note: counterpartyType === 'civ'
          ? 'Civilização simulada aceita por regra transparente (rotulada simulated).'
          : 'Aguardando aceite do outro jogador; nada é transferido.' }, 201);
    }
    const agreementAction = path.match(
      /^\/api\/space\/agreements\/(\d+)\/(accept|reject|end)$/);
    if (method === 'POST' && agreementAction) {
      const agreement = await db.get('SELECT * FROM space_agreements WHERE id = ?',
        [int(agreementAction[1])]);
      if (!agreement) throw spaceError(404, 'Acordo não encontrado.');
      const action = agreementAction[2];
      const isCounterparty = agreement.counterparty_type === 'player'
        && int(agreement.counterparty_id) === user.id;
      const isParty = isCounterparty || agreement.proposer_id === user.id;
      if ((action === 'accept' || action === 'reject') && !isCounterparty) {
        throw spaceError(403, 'Só a contraparte aceita/recusa a proposta.');
      }
      if (action === 'end' && !isParty) {
        throw spaceError(403, 'Só as partes encerram o acordo.');
      }
      const nextStatus = action === 'accept' ? 'active'
        : action === 'reject' ? 'rejected' : 'ended';
      if (action !== 'end' && agreement.status !== 'pending') {
        throw spaceError(409, 'Proposta não está pendente.');
      }
      if (action === 'end' && !['pending', 'active'].includes(agreement.status)) {
        throw spaceError(409, 'Acordo já encerrado.');
      }
      await db.run(`UPDATE space_agreements SET status = ?, updated_at = ?
        WHERE id = ?`, [nextStatus, now(), agreement.id]);
      if (action === 'accept') {
        await addPrestige(user.id, 2);
        await addPrestige(agreement.proposer_id, 2);
      }
      const fresh = await db.get('SELECT * FROM space_agreements WHERE id = ?',
        [agreement.id]);
      return ok({ agreement: await agreementView(fresh, user.id, await civs()),
        note: action === 'accept'
          ? 'Acordo ativo; prestígio +2 para cada parte. Nenhum recurso transferido.'
          : 'Acordo encerrado/recusado sem penalidade nem perda de progresso.' });
    }

    // ----- comércio espacial direto com escrow -----
    if (method === 'POST' && path === '/api/space/trades') {
      const resource = WORLD_COMMODITIES[body.resource] ? body.resource : 'estrategicos';
      const qty = int(body.qty);
      const priceCoins = int(body.priceCoins);
      const days = clamp(int(body.durationDays, 14), 1, 60);
      if (qty < 1 || qty > 100000 || priceCoins < 1 || priceCoins > 10000000) {
        throw spaceError(400, 'Informe qty (1–100.000) e priceCoins válidos.');
      }
      const fingerprint = `trade-create:${resource}:${qty}:${priceCoins}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const loaded = await requireSave(user.id);
      debitStock(loaded.save, resource, qty);
      const revision = await storeSave(user.id, loaded.save,
        'Escrow de oferta de comércio espacial');
      if (!revision) throw spaceError(409, 'Não foi possível debitar a cidade sincronizada.');
      const inserted = await db.run(
        `INSERT INTO space_trades
         (seller_id, resource, qty, price_coins, status, ends_at, created_at)
         VALUES (?, ?, ?, ?, 'open', ?, ?)`,
        [user.id, resource, qty, priceCoins, now() + days * DAY, now()]);
      const trade = await db.get('SELECT * FROM space_trades WHERE id = ?',
        [inserted.lastInsertRowid]);
      const response = { ok: true, trade: await tradeView(trade, user.id), revision,
        note: 'Estoque em escrow; cancelar/vencer devolve integralmente.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 201, body: response };
    }
    const tradeBuy = path.match(/^\/api\/space\/trades\/(\d+)\/buy$/);
    if (method === 'POST' && tradeBuy) {
      const trade = await db.get('SELECT * FROM space_trades WHERE id = ?',
        [int(tradeBuy[1])]);
      if (!trade) throw spaceError(404, 'Oferta não encontrada.');
      if (trade.status !== 'open') throw spaceError(409, 'Oferta não está aberta.');
      if (trade.seller_id === user.id) {
        throw spaceError(400, 'Você não compra a própria oferta.');
      }
      const fingerprint = `trade-buy:${trade.id}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const buyer = await requireSave(user.id);
      debitCoins(buyer.save, Number(trade.price_coins));
      adjustSaveStock(buyer.save, trade.resource, Number(trade.qty));
      const buyerRevision = await storeSave(user.id, buyer.save,
        `Compra espacial ${trade.id}`);
      if (!buyerRevision) throw spaceError(409, 'Não foi possível debitar a cidade sincronizada.');
      const fee = Math.round(Number(trade.price_coins) * cfg.tradeFeePct / 100);
      const seller = await loadSave(trade.seller_id);
      if (seller) {
        creditCoins(seller.save, Number(trade.price_coins) - fee);
        await storeSave(trade.seller_id, seller.save,
          `Venda espacial ${trade.id} (taxa ${cfg.tradeFeePct}% = sumidouro transparente)`);
      }
      await db.run(`UPDATE space_trades SET status = 'sold', buyer_id = ?,
        fee_coins = ?, closed_at = ? WHERE id = ?`,
        [user.id, fee, now(), trade.id]);
      await history('comercio', 'Comércio espacial concluído',
        `${trade.qty} ${trade.resource} por 🪙 ${trade.price_coins} (taxa 🪙 ${fee}).`,
        user.id);
      await notify(db, trade.seller_id, 'reward', 'Oferta espacial vendida',
        `Sua oferta de ${trade.qty} ${WORLD_COMMODITIES[trade.resource].name} foi comprada.`);
      const fresh = await db.get('SELECT * FROM space_trades WHERE id = ?', [trade.id]);
      const response = { ok: true, trade: await tradeView(fresh, user.id),
        feeCoins: fee, revision: buyerRevision,
        note: `Taxa de ${cfg.tradeFeePct}% é sumidouro transparente; o restante foi ao vendedor.` };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 200, body: response };
    }
    const tradeCancel = path.match(/^\/api\/space\/trades\/(\d+)\/cancel$/);
    if (method === 'POST' && tradeCancel) {
      const trade = await db.get('SELECT * FROM space_trades WHERE id = ?',
        [int(tradeCancel[1])]);
      if (!trade) throw spaceError(404, 'Oferta não encontrada.');
      if (trade.seller_id !== user.id && user.role !== 'admin') {
        throw spaceError(403, 'Só o vendedor (ou admin) cancela a oferta.');
      }
      if (trade.status !== 'open') throw spaceError(409, 'Oferta não está aberta.');
      await refundTrade(trade, 'cancelled');
      const fresh = await db.get('SELECT * FROM space_trades WHERE id = ?', [trade.id]);
      return ok({ trade: await tradeView(fresh, user.id),
        note: 'Escrow devolvido integralmente.' });
    }

    // ----- admin auditado -----
    if (method === 'GET' && path === '/api/admin/space/overview') {
      const counts = {};
      for (const [key, sql] of Object.entries({
        projectsOpen: "SELECT COUNT(*) AS n FROM space_projects WHERE status = 'open'",
        projectsCompleted: "SELECT COUNT(*) AS n FROM space_projects WHERE status = 'completed'",
        agreementsActive: "SELECT COUNT(*) AS n FROM space_agreements WHERE status = 'active'",
        tradesOpen: "SELECT COUNT(*) AS n FROM space_trades WHERE status = 'open'",
        profiles: 'SELECT COUNT(*) AS n FROM space_profiles',
      })) counts[key] = Number((await db.get(sql)).n) || 0;
      return ok({ counts, settings: cfg });
    }
    if (method === 'PUT' && path === '/api/admin/space/settings') {
      const next = { ...cfg };
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (body[key] !== undefined) {
          const value = Number(body[key]);
          if (!Number.isFinite(value) || value < 0) {
            throw spaceError(400, `Configuração inválida: ${key}.`);
          }
          next[key] = value;
        }
      }
      for (const [key, value] of Object.entries(next)) {
        await db.run(
          `INSERT INTO space_settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, String(value)]);
      }
      await audit(db, user.id, 'space.admin.settings', JSON.stringify(next));
      return ok({ settings: next });
    }

    throw spaceError(404, 'Rota da cooperação espacial não encontrada.');
  }

  // Exclusão de conta: ofertas abertas são canceladas (escrow da conta
  // excluída não tem destino — registrado), acordos encerrados, projetos
  // próprios cancelados com devolução aos contribuintes, contribuições em
  // projetos de terceiros permanecem como financiamento (sem prender
  // recursos de terceiros); perfil some por FK; histórico permanece.
  async function cleanupUser(userId) {
    return withLock(async () => {
      try {
        await db.transaction(async () => {
          const ownProjects = await db.all(
            `SELECT * FROM space_projects WHERE owner_id = ? AND status = 'open'`,
            [userId]);
          for (const project of ownProjects) {
            await refundProject(project, 'cancelled');
          }
          await db.run(
            `UPDATE space_trades SET status = 'cancelled', closed_at = ?
             WHERE seller_id = ? AND status = 'open'`, [now(), userId]);
          await db.run(
            `UPDATE space_agreements SET status = 'ended', updated_at = ?
             WHERE status IN ('pending','active')
             AND (proposer_id = ?
               OR (counterparty_type = 'player' AND counterparty_id = ?))`,
            [now(), userId, String(userId)]);
          await history('conta', 'Conta excluída: cooperação espacial encerrada',
            'Projetos próprios cancelados com devolução de escrow; acordos '
            + 'encerrados; histórico agregado permanece.', userId);
        });
      } catch { /* tabelas space ausentes (backup antigo): nada a limpar */ }
    });
  }

  return { handle, cleanupUser, settings };
}
