// City Empire — Fase 14: cooperação cósmica multiplayer (servidor
// autoritativo, mesmo padrão de space.mjs/geopolitics.mjs: o app.mjs
// apenas delega /api/cosmos/* e /api/admin/cosmos/*).
//
// Princípios inegociáveis:
//  - nada é criado do nada: contribuições debitam a cidade sincronizada
//    validada e ficam em escrow registrado; conclusão de projeto
//    distribui PRESTÍGIO cósmico por fatia (não comprável, sem moeda
//    do nada); cancelamento/expiração devolve o escrow integral;
//  - propriedade/contribuição/recompensa/responsabilidade claras: cada
//    projeto registra dono, sistema, meta, contribuições e fatias;
//  - sem destruição: nenhum acordo/resolução/disputa apaga cidade,
//    colônia ou progresso de ninguém; disputa comercial é abstrata e
//    NUNCA transfere recurso automaticamente; resolução da organização
//    supraplanetária nunca transfere recursos;
//  - sistemas estelares são fictícios e rotulados como fictícios;
//    civilizações simuladas do mundo vivo podem ser parceiras rotuladas
//    (simulated) — nunca fingidas como jogadores;
//  - mutações serializadas por mutex + transação única + idempotência
//    com fingerprint quando o cliente envia chave.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { createWorldState } from './world.mjs';

export const COSMOS_PROJECT_KINDS = {
  megaconstrucao_coletiva: 'Megaconstrução coletiva',
  anel_orbital_compartilhado: 'Anel orbital compartilhado',
  terraformacao_conjunta: 'Terraformação conjunta',
  alianca_interestelar: 'Aliança interestelar',
  pesquisa_cosmica: 'Pesquisa cósmica conjunta',
};
export const COSMOS_AGREEMENT_KINDS = {
  alianca_interestelar: 'Aliança interestelar',
  tratado_economico: 'Tratado econômico interestelar',
  cooperacao_cientifica: 'Cooperação científica cósmica',
  exploracao_conjunta: 'Exploração conjunta',
  disputa_comercial: 'Disputa comercial (abstrata, sem transferência automática)',
};
export const COSMOS_RESOLUTION_KINDS = {
  cooperacao: 'Cooperação cósmica',
  ciencia: 'Ciência e pesquisa',
  comercio: 'Comércio interestelar',
  exploracao: 'Exploração de sistemas',
  paz: 'Paz e mediação',
  ambiente: 'Preservação de mundos',
};
// Sistemas estelares FICTÍCIOS do jogo (rotulados como fictícios na API/UI).
export const COSMOS_SYSTEMS_SERVER = [
  { id: 'origem', name: 'Sistema de Origem', emoji: '🌍', x: 50, y: 62,
    distanceLy: 0, fictional: true,
    resources: 'Base de partida: indústria e população do império.' },
  { id: 'auriga', name: 'Auriga', emoji: '✨', x: 50, y: 18,
    distanceLy: 42, fictional: true,
    resources: 'Cristais energéticos e rotas de pesquisa (fictício).' },
  { id: 'vega_ficticia', name: 'Vega Fictícia', emoji: '💠', x: 78, y: 34,
    distanceLy: 68, fictional: true,
    resources: 'Metais raros para megaconstruções (fictício).' },
  { id: 'kepler_serena', name: 'Kepler Serena', emoji: '🪐', x: 24, y: 30,
    distanceLy: 96, fictional: true,
    resources: 'Mundos calmos, candidatos a terraformação (fictício).' },
  { id: 'nuvem_de_icaro', name: 'Nuvem de Ícaro', emoji: '☁️', x: 66, y: 78,
    distanceLy: 130, fictional: true,
    resources: 'Gases nobres e anomalias para pesquisa cósmica (fictício).' },
];
const HONESTY_NOTE = 'Cooperação cósmica entre impérios reais é validada no '
  + 'servidor com escrow e idempotência; os sistemas estelares são '
  + 'fictícios e civilizações marcadas como simuladas são simuladas por '
  + 'regras (não são jogadores). Recompensas são prestígio cósmico — '
  + 'nenhuma moeda ou recurso é criado do nada, disputas e resoluções '
  + 'nunca transferem recursos automaticamente e nada destrói cidade, '
  + 'colônia ou progresso de ninguém.';
const VOTE_WEIGHT_NOTE = 'Peso do voto anti-manipulação por idade da conta: '
  + 'conta nova pesa 0,25 e sobe até 1 em ~30 dias; sem dado de idade '
  + 'da conta o peso é 1. Um voto por conta (pode trocar o voto).';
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
function cosmosError(status, message, code, extra = {}) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}), extra });
}
const systemOf = (id) => COSMOS_SYSTEMS_SERVER.find((s) => s.id === id) || null;

export function createCosmosService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 5,
    projectGoalMax: 10000000, maxOpenResolutionsPerPlayer: 3,
    maxOpenAgreementsPerPlayer: 20 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM cosmos_settings');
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
      VALUES (?, ?, 'cosmos', ?, ?)`, [userId, revision, reason, now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'cosmos', ?)`,
        [userId, revision, JSON.stringify(check.state), check.state.version || 1, now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw cosmosError(409,
        'Sincronize sua cidade antes de participar da cooperação cósmica.',
        'no_synced_city');
    }
    return loaded;
  }
  function debitCoins(save, amount) {
    if (Math.floor(save.coins) < amount) {
      throw cosmosError(409, 'Moedas insuficientes na cidade sincronizada.',
        'insufficient_coins');
    }
    save.coins = Math.floor(save.coins) - amount;
  }
  function creditCoins(save, amount) {
    save.coins = Math.floor(save.coins) + Math.max(0, Math.floor(amount));
  }

  // ---------- perfil / prestígio / histórico / idempotência ----------
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM cosmos_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO cosmos_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
        [userId, now(), now()]);
      row = await db.get('SELECT * FROM cosmos_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function addPrestige(userId, points) {
    await ensureProfile(userId);
    await db.run(`UPDATE cosmos_profiles SET prestige = prestige + ?, updated_at = ?
      WHERE user_id = ?`, [Math.max(0, Math.floor(points)), now(), userId]);
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO cosmos_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
      [category, String(title).slice(0, 200), String(detail || '').slice(0, 600),
       actorId, now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `cosmos:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw cosmosError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
      [userId, `cosmos:${key}`, JSON.stringify({ fingerprint, body }), now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw cosmosError(400,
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
      `SELECT user_id, coins, created_at FROM cosmos_contributions
       WHERE project_id = ? ORDER BY id`, [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      const entry = byUser.get(c.user_id) || { userId: c.user_id, coins: 0 };
      entry.coins += Number(c.coins) || 0;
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
    const sys = systemOf(project.system);
    return {
      id: project.id, kind: project.kind,
      kindLabel: COSMOS_PROJECT_KINDS[project.kind],
      title: project.title, system: project.system,
      systemName: sys ? sys.name : project.system,
      ownerId: project.owner_id, ownerName: await playerName(project.owner_id),
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), fundedCoins: funded,
      progressPct: project.goal_coins > 0
        ? round2(clamp(funded / project.goal_coins * 100, 0, 100)) : 0,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      contributors,
      responsibility: 'Contribuições ficam em escrow; conclusão distribui '
        + 'prestígio cósmico proporcional à fatia; cancelamento/expiração '
        + 'devolve o escrow integral aos contribuintes.',
    };
  }
  async function agreementView(agreement, viewerId, civList) {
    const counterpartyName = agreement.counterparty_type === 'civ'
      ? ((civList.find((c) => c.id === agreement.counterparty_id) || {}).name
        || agreement.counterparty_id)
      : await playerName(int(agreement.counterparty_id));
    const sys = systemOf(agreement.system);
    return {
      id: agreement.id, kind: agreement.kind,
      kindLabel: COSMOS_AGREEMENT_KINDS[agreement.kind],
      proposerId: agreement.proposer_id,
      proposerName: await playerName(agreement.proposer_id),
      counterpartyType: agreement.counterparty_type,
      counterpartyId: agreement.counterparty_id,
      counterpartyName,
      counterpartySimulated: agreement.counterparty_type === 'civ',
      system: agreement.system, systemName: sys ? sys.name : agreement.system,
      status: agreement.status,
      endsAt: agreement.ends_at, createdAt: agreement.created_at,
      mine: agreement.proposer_id === viewerId
        || (agreement.counterparty_type === 'player'
          && int(agreement.counterparty_id) === viewerId),
      iAmCounterparty: agreement.counterparty_type === 'player'
        && int(agreement.counterparty_id) === viewerId,
      note: agreement.kind === 'disputa_comercial'
        ? 'Disputa abstrata de mediação: nunca transfere recurso automaticamente.'
        : 'Acordo de cooperação: nenhum recurso é transferido automaticamente.',
    };
  }
  async function resolutionView(resolution, viewerId) {
    const tally = await db.all(
      `SELECT vote, COALESCE(SUM(weight),0) AS w, COUNT(*) AS n
       FROM cosmos_votes WHERE resolution_id = ? GROUP BY vote`, [resolution.id]);
    const yes = tally.find((t) => t.vote === 'sim') || { w: 0, n: 0 };
    const no = tally.find((t) => t.vote === 'nao') || { w: 0, n: 0 };
    const yesWeight = round2(Number(yes.w) || 0);
    const noWeight = round2(Number(no.w) || 0);
    const totalWeight = round2(yesWeight + noWeight);
    const mine = viewerId ? await db.get(
      `SELECT vote, weight FROM cosmos_votes
       WHERE resolution_id = ? AND user_id = ?`, [resolution.id, viewerId]) : null;
    const quorumPct = Number(resolution.quorum_pct) || 50;
    const yesPct = totalWeight > 0 ? round2(yesWeight / totalWeight * 100) : 0;
    return {
      id: resolution.id, authorId: resolution.author_id,
      authorName: await playerName(resolution.author_id),
      mine: resolution.author_id === viewerId,
      title: resolution.title, body: resolution.body, kind: resolution.kind,
      kindLabel: COSMOS_RESOLUTION_KINDS[resolution.kind] || resolution.kind,
      status: resolution.status, quorumPct, endsAt: resolution.ends_at,
      yesWeight, noWeight, totalWeight,
      yesVotes: Number(yes.n) || 0, noVotes: Number(no.n) || 0,
      yesPct, quorumMet: totalWeight > 0 && yesPct >= quorumPct,
      myVote: mine ? mine.vote : null,
      mySupport: mine ? mine.vote === 'sim' : null,
      myVoteWeight: mine ? round2(Number(mine.weight)) : null,
      result: resolution.result, createdAt: resolution.created_at,
      closedAt: resolution.closed_at,
      note: 'Resolução da organização supraplanetária registra posição '
        + 'coletiva; nunca transfere recursos nem impõe perda.',
    };
  }
  async function closeResolution(resolution, actorId) {
    const view = await resolutionView(resolution, null);
    const approved = view.totalWeight > 0 && view.yesWeight > view.noWeight
      && view.yesPct >= view.quorumPct;
    const result = `${approved ? 'aprovada' : 'rejeitada'}: sim ${view.yesWeight} `
      + `× não ${view.noWeight} (quórum ${view.quorumPct}% do peso votante; `
      + `${view.yesVotes + view.noVotes} voto(s)). Nenhum recurso foi transferido.`;
    await db.run(
      `UPDATE cosmos_resolutions SET status = 'closed', yes_weight = ?,
       no_weight = ?, result = ?, closed_at = ? WHERE id = ?`,
      [view.yesWeight, view.noWeight, result, now(), resolution.id]);
    await history('resolucao',
      `Resolução ${approved ? 'aprovada' : 'rejeitada'}: ${resolution.title}`,
      result, actorId);
    return db.get('SELECT * FROM cosmos_resolutions WHERE id = ?', [resolution.id]);
  }
  async function expireDue() {
    // Projetos vencidos sem meta: cancelados com devolução de escrow.
    const expiredProjects = await db.all(
      `SELECT * FROM cosmos_projects WHERE status = 'open' AND ends_at <= ?`, [now()]);
    for (const project of expiredProjects) {
      await refundProject(project, 'expired');
    }
    await db.run(`UPDATE cosmos_agreements SET status = 'expired', updated_at = ?
      WHERE status IN ('pending','active') AND ends_at IS NOT NULL AND ends_at <= ?`,
      [now(), now()]);
    const expiredResolutions = await db.all(
      `SELECT * FROM cosmos_resolutions WHERE status = 'open' AND ends_at <= ?`,
      [now()]);
    for (const resolution of expiredResolutions) {
      await closeResolution(resolution, resolution.author_id);
    }
  }
  async function refundProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM cosmos_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0) + (Number(c.coins) || 0));
    }
    for (const [userId, coins] of byUser) {
      if (coins <= 0) continue;
      const loaded = await loadSave(userId);
      if (!loaded) continue; // conta sem cidade: escrow registrado no histórico
      creditCoins(loaded.save, coins);
      await storeSave(userId, loaded.save,
        `Devolução de escrow do projeto cósmico ${project.id}`);
      await notify(db, userId, 'reward', 'Escrow cósmico devolvido',
        `Projeto "${project.title}" ${status === 'expired' ? 'venceu sem atingir a meta' : 'foi cancelado'}; sua contribuição voltou à cidade sincronizada.`);
    }
    await db.run(`UPDATE cosmos_projects SET status = ?, completed_at = ?
      WHERE id = ?`, [status, now(), project.id]);
    await history('projeto', `Projeto cósmico ${status}: ${project.title}`,
      'Escrow devolvido integralmente aos contribuintes.', project.owner_id);
  }
  async function completeProject(project) {
    const contributions = await db.all(
      `SELECT user_id, SUM(coins) AS coins FROM cosmos_contributions
       WHERE project_id = ? GROUP BY user_id`, [project.id]);
    const funded = contributions.reduce((s, c) => s + Number(c.coins || 0), 0);
    const prestigePool = Math.round(30 + Math.sqrt(Math.max(0, funded)) / 3);
    const awards = [];
    for (const c of contributions) {
      const share = funded > 0 ? Number(c.coins || 0) / funded : 0;
      const points = Math.max(1, Math.round(prestigePool * share));
      await addPrestige(c.user_id, points);
      awards.push({ userId: c.user_id, name: await playerName(c.user_id),
        sharePct: round2(share * 100), prestige: points });
      await notify(db, c.user_id, 'reward', 'Projeto cósmico concluído',
        `"${project.title}" atingiu a meta. Prestígio cósmico +${points} (fatia ${round2(share * 100)}%).`);
    }
    await db.run(`UPDATE cosmos_projects SET status = 'completed', completed_at = ?
      WHERE id = ?`, [now(), project.id]);
    await history('projeto', `Projeto cósmico concluído: ${project.title}`,
      `${COSMOS_PROJECT_KINDS[project.kind]} em ${project.system}; `
      + 'prestígio cósmico distribuído por fatia de contribuição.',
      project.owner_id);
    return awards;
  }
  async function overviewView(user, cfg) {
    const profile = await ensureProfile(user.id);
    const civList = await civs();
    const projects = await db.all(
      `SELECT * FROM cosmos_projects ORDER BY
       CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 40`);
    const agreements = await db.all(
      `SELECT * FROM cosmos_agreements
       WHERE proposer_id = ? OR (counterparty_type = 'player' AND counterparty_id = ?)
       ORDER BY id DESC LIMIT 40`, [user.id, String(user.id)]);
    const resolutions = await db.all(
      'SELECT * FROM cosmos_resolutions ORDER BY id DESC LIMIT 30');
    const rankingRows = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM cosmos_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const historyRows = await db.all(
      'SELECT * FROM cosmos_history ORDER BY id DESC LIMIT 30');
    const loaded = await loadSave(user.id);
    return {
      ok: true, honestyNote: HONESTY_NOTE, voteWeightNote: VOTE_WEIGHT_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      systems: COSMOS_SYSTEMS_SERVER,
      projectKinds: COSMOS_PROJECT_KINDS,
      agreementKinds: COSMOS_AGREEMENT_KINDS,
      resolutionKinds: COSMOS_RESOLUTION_KINDS,
      civilizations: civList,
      projects: await Promise.all(projects.map((p) => projectView(p, user.id))),
      agreements: await Promise.all(
        agreements.map((a) => agreementView(a, user.id, civList))),
      resolutions: await Promise.all(
        resolutions.map((r) => resolutionView(r, user.id))),
      ranking: rankingRows.map((r) => ({ userId: r.user_id, name: r.display_name,
        prestige: Number(r.prestige) || 0, mine: r.user_id === user.id })),
      history: historyRows.map((h) => ({ id: h.id, category: h.category,
        title: h.title, detail: h.detail, createdAt: h.created_at })),
      limits: cfg,
      planned: ['Colônias interestelares compartilhadas jogáveis no mapa '
        + 'estelar local (hoje: projetos conjuntos com fatias e prestígio).',
        'Rotas comerciais automáticas entre sistemas (hoje: tratados e '
        + 'projetos com escrow; nenhum recurso é criado do nada).',
        'Efeitos mecânicos de resoluções aprovadas (hoje: posição coletiva '
        + 'registrada, sem transferência de recursos).'],
    };
  }
  async function mapView() {
    const projects = await db.all(
      `SELECT system, status, COUNT(*) AS n FROM cosmos_projects
       GROUP BY system, status`);
    const agreements = await db.get(
      `SELECT COUNT(*) AS n FROM cosmos_agreements WHERE status = 'active'`);
    const resolutions = await db.get(
      `SELECT COUNT(*) AS n FROM cosmos_resolutions WHERE status = 'open'`);
    return {
      ok: true, honestyNote: HONESTY_NOTE,
      systems: COSMOS_SYSTEMS_SERVER.map((sys) => ({
        ...sys,
        openProjects: Number((projects.find((p) => p.system === sys.id
          && p.status === 'open') || {}).n || 0),
        completedProjects: Number((projects.find((p) => p.system === sys.id
          && p.status === 'completed') || {}).n || 0),
      })),
      activeAgreements: Number(agreements.n) || 0,
      openResolutions: Number(resolutions.n) || 0,
    };
  }

  // ---------- roteamento ----------
  async function handle({ method, path, body = {}, user }) {
    const isCosmos = path.startsWith('/api/cosmos/');
    const isAdmin = path.startsWith('/api/admin/cosmos/');
    if (!isCosmos && !isAdmin) return null;
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    try {
      if (method === 'GET' && path === '/api/cosmos/map') {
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
    if (method === 'GET' && path === '/api/cosmos/overview') {
      return { status: 200, body: await overviewView(user, cfg) };
    }
    if ((method === 'POST' || method === 'PUT')
        && path === '/api/cosmos/ranking-opt-in') {
      const optIn = body.optIn === true || body.optIn === 1;
      await ensureProfile(user.id);
      await db.run(`UPDATE cosmos_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [optIn ? 1 : 0, now(), user.id]);
      await audit(db, user.id, 'cosmos.ranking.opt-in', String(optIn));
      return ok({ rankingOptIn: optIn,
        note: optIn ? 'Você aparece no ranking público de prestígio cósmico.'
          : 'Você saiu do ranking; seu prestígio continua visível só para você.' });
    }

    // ----- projetos cósmicos conjuntos (criar não debita; contribuir debita) -----
    if (method === 'POST' && path === '/api/cosmos/projects') {
      const kind = COSMOS_PROJECT_KINDS[body.kind] ? body.kind : null;
      const system = systemOf(body.system || body.systemId || body.destination)
        ? (body.system || body.systemId || body.destination) : null;
      const title = cleanText(body.title, 80);
      const goalCoins = int(body.goalCoins);
      const days = clamp(int(body.durationDays, 30), 1, 180);
      if (!kind || !system || title.length < 3
          || goalCoins < 1000 || goalCoins > cfg.projectGoalMax) {
        throw cosmosError(400,
          `Informe kind, system, title (≥3) e goalCoins entre 1.000 e ${cfg.projectGoalMax}.`);
      }
      ensureCleanText(title);
      const fingerprint = `project-create:${kind}:${system}:${title}:${goalCoins}:${days}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = await db.get(
        `SELECT COUNT(*) AS n FROM cosmos_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id]);
      if (Number(open.n) >= cfg.maxOpenProjectsPerPlayer) {
        throw cosmosError(409,
          `Limite de ${cfg.maxOpenProjectsPerPlayer} projetos cósmicos abertos por jogador.`);
      }
      const inserted = await db.run(
        `INSERT INTO cosmos_projects
         (owner_id, kind, title, system, goal_coins, status, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        [user.id, kind, title, system, goalCoins, now() + days * DAY, now()]);
      const project = await db.get('SELECT * FROM cosmos_projects WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('projeto', `Projeto cósmico aberto: ${title}`,
        `${COSMOS_PROJECT_KINDS[kind]} em ${system}, meta 🪙 ${goalCoins}.`, user.id);
      await audit(db, user.id, 'cosmos.project.create', `${kind}:${system}:${goalCoins}`);
      const response = { ok: true, project: await projectView(project, user.id),
        note: 'Projeto aberto sem débito; contribuições debitam a cidade '
          + 'sincronizada para escrow.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 201, body: response };
    }
    const contributeMatch = path.match(/^\/api\/cosmos\/projects\/(\d+)\/contribute$/);
    if (method === 'POST' && contributeMatch) {
      const projectId = int(contributeMatch[1]);
      const coins = int(body.coins);
      if (coins < 1 || coins > 5000000) {
        throw cosmosError(400, 'Informe coins entre 1 e 5.000.000.');
      }
      const fingerprint = `contribute:${projectId}:${coins}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const project = await db.get('SELECT * FROM cosmos_projects WHERE id = ?', [projectId]);
      if (!project) throw cosmosError(404, 'Projeto não encontrado.');
      if (project.status !== 'open') {
        throw cosmosError(409, 'Projeto não está aberto para contribuições.');
      }
      const loaded = await requireSave(user.id);
      debitCoins(loaded.save, coins);
      const revision = await storeSave(user.id, loaded.save,
        `Contribuição ao projeto cósmico ${projectId}`);
      if (!revision) throw cosmosError(409, 'Não foi possível debitar a cidade sincronizada.');
      await db.run(
        `INSERT INTO cosmos_contributions
         (project_id, user_id, coins, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [projectId, user.id, coins, body.idempotencyKey || null, now()]);
      const fundedRow = await db.get(
        `SELECT COALESCE(SUM(coins),0) AS s FROM cosmos_contributions
         WHERE project_id = ?`, [projectId]);
      let awards = null;
      let completed = false;
      if (Number(fundedRow.s) >= Number(project.goal_coins)) {
        awards = await completeProject(project);
        completed = true;
      }
      const fresh = await db.get('SELECT * FROM cosmos_projects WHERE id = ?', [projectId]);
      const response = { ok: true, project: await projectView(fresh, user.id),
        completed, awards, revision,
        note: completed
          ? 'Meta atingida: prestígio cósmico distribuído por fatia; escrow consumido pelo projeto.'
          : 'Contribuição em escrow registrado; cancelamento/vencimento devolve tudo.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      await audit(db, user.id, 'cosmos.project.contribute', `${projectId}:${coins}`);
      return { status: 200, body: response };
    }
    const cancelMatch = path.match(
      /^\/api\/(?:cosmos|admin\/cosmos)\/projects\/(\d+)\/cancel$/);
    if (method === 'POST' && cancelMatch) {
      const isAdminRoute = path.startsWith('/api/admin/cosmos/');
      const project = await db.get('SELECT * FROM cosmos_projects WHERE id = ?',
        [int(cancelMatch[1])]);
      if (!project) throw cosmosError(404, 'Projeto não encontrado.');
      if (project.owner_id !== user.id && user.role !== 'admin') {
        throw cosmosError(403, 'Só o dono (ou admin) cancela o projeto.');
      }
      if (project.status !== 'open') throw cosmosError(409, 'Projeto não está aberto.');
      await refundProject(project, 'cancelled');
      await audit(db, user.id,
        isAdminRoute ? 'cosmos.admin.project.cancel' : 'cosmos.project.cancel',
        String(project.id));
      const fresh = await db.get('SELECT * FROM cosmos_projects WHERE id = ?', [project.id]);
      return ok({ project: await projectView(fresh, user.id),
        note: 'Escrow devolvido integralmente aos contribuintes.' });
    }

    // ----- acordos (jogador ou civilização simulada rotulada) -----
    if (method === 'POST' && path === '/api/cosmos/agreements') {
      const kind = COSMOS_AGREEMENT_KINDS[body.kind] ? body.kind : null;
      const system = systemOf(body.system || body.systemId || body.destination)
        ? (body.system || body.systemId || body.destination) : null;
      const counterpartyType = body.counterpartyType === 'civ' ? 'civ' : 'player';
      const counterpartyId = String(body.counterpartyId || '');
      const days = clamp(int(body.durationDays, 90), 1, 365);
      if (!kind || !system || !counterpartyId) {
        throw cosmosError(400, 'Informe kind, system e counterpartyId.');
      }
      const fingerprint = `agreement-create:${kind}:${system}:${counterpartyType}:${counterpartyId}:${days}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const civList = await civs();
      if (counterpartyType === 'civ'
          && !civList.some((c) => c.id === counterpartyId)) {
        throw cosmosError(400, 'Civilização simulada desconhecida.');
      }
      if (counterpartyType === 'player') {
        if (int(counterpartyId) === user.id) {
          throw cosmosError(400, 'Acordo consigo mesmo não faz sentido.');
        }
        const target = await db.get('SELECT id FROM users WHERE id = ?',
          [int(counterpartyId)]);
        if (!target) throw cosmosError(404, 'Jogador não encontrado.');
      }
      const open = await db.get(
        `SELECT COUNT(*) AS n FROM cosmos_agreements
         WHERE proposer_id = ? AND status IN ('pending','active')`, [user.id]);
      if (Number(open.n) >= cfg.maxOpenAgreementsPerPlayer) {
        throw cosmosError(409,
          `Limite de ${cfg.maxOpenAgreementsPerPlayer} acordos cósmicos abertos por jogador.`);
      }
      // Civilização simulada aceita deterministicamente (rotulada);
      // jogador real precisa aceitar. Disputa é abstrata nos dois casos.
      const status = counterpartyType === 'civ' ? 'active' : 'pending';
      const inserted = await db.run(
        `INSERT INTO cosmos_agreements
         (proposer_id, counterparty_type, counterparty_id, kind, system,
          status, ends_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, counterpartyType, counterpartyId, kind, system, status,
         now() + days * DAY, now(), now()]);
      const agreement = await db.get('SELECT * FROM cosmos_agreements WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('acordo',
        `${COSMOS_AGREEMENT_KINDS[kind]} ${status === 'active' ? 'firmado' : 'proposto'}`,
        `Sistema ${system}; contraparte ${counterpartyType === 'civ'
          ? 'civilização simulada (rotulada)' : 'jogador real'}.`, user.id);
      if (counterpartyType === 'player') {
        await notify(db, int(counterpartyId), 'reward', 'Proposta de acordo cósmico',
          `${user.display_name} propôs ${COSMOS_AGREEMENT_KINDS[kind]} em ${system}.`);
      }
      await audit(db, user.id, 'cosmos.agreement.create',
        `${kind}:${system}:${counterpartyType}:${counterpartyId}`);
      const response = { ok: true,
        agreement: await agreementView(agreement, user.id, civList),
        note: kind === 'disputa_comercial'
          ? 'Disputa registrada como mediação abstrata; nenhum recurso é transferido automaticamente.'
          : counterpartyType === 'civ'
            ? 'Civilização simulada aceita por regra transparente (rotulada simulated).'
            : 'Aguardando aceite do outro jogador; nada é transferido.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 201, body: response };
    }
    const agreementAction = path.match(
      /^\/api\/cosmos\/agreements\/(\d+)\/(accept|reject|end)$/);
    if (method === 'POST' && agreementAction) {
      const agreement = await db.get('SELECT * FROM cosmos_agreements WHERE id = ?',
        [int(agreementAction[1])]);
      if (!agreement) throw cosmosError(404, 'Acordo não encontrado.');
      const action = agreementAction[2];
      const isCounterparty = agreement.counterparty_type === 'player'
        && int(agreement.counterparty_id) === user.id;
      const isParty = isCounterparty || agreement.proposer_id === user.id;
      if ((action === 'accept' || action === 'reject') && !isCounterparty) {
        throw cosmosError(403, 'Só a contraparte aceita/recusa a proposta.');
      }
      if (action === 'end' && !isParty) {
        throw cosmosError(403, 'Só as partes encerram o acordo.');
      }
      const nextStatus = action === 'accept' ? 'active'
        : action === 'reject' ? 'rejected' : 'ended';
      if (action !== 'end' && agreement.status !== 'pending') {
        throw cosmosError(409, 'Proposta não está pendente.');
      }
      if (action === 'end' && !['pending', 'active'].includes(agreement.status)) {
        throw cosmosError(409, 'Acordo já encerrado.');
      }
      await db.run(`UPDATE cosmos_agreements SET status = ?, updated_at = ?
        WHERE id = ?`, [nextStatus, now(), agreement.id]);
      // Prestígio só em acordo de cooperação aceito entre jogadores reais;
      // disputa abstrata não premia nem transfere nada.
      if (action === 'accept' && agreement.kind !== 'disputa_comercial') {
        await addPrestige(user.id, 2);
        await addPrestige(agreement.proposer_id, 2);
      }
      await audit(db, user.id, 'cosmos.agreement.action',
        `${agreement.id}:${action}:${nextStatus}`);
      const fresh = await db.get('SELECT * FROM cosmos_agreements WHERE id = ?',
        [agreement.id]);
      return ok({ agreement: await agreementView(fresh, user.id, await civs()),
        note: action === 'accept'
          ? (agreement.kind === 'disputa_comercial'
            ? 'Disputa em mediação abstrata; nenhum recurso transferido automaticamente.'
            : 'Acordo ativo; prestígio cósmico +2 para cada parte. Nenhum recurso transferido.')
          : 'Acordo encerrado/recusado sem penalidade nem perda de progresso.' });
    }

    // ----- organização supraplanetária: resoluções e votos -----
    if (method === 'POST' && path === '/api/cosmos/resolutions') {
      const kind = COSMOS_RESOLUTION_KINDS[body.kind] ? body.kind : null;
      const title = cleanText(body.title, 120);
      const text = cleanText(body.body, 1000);
      if (!kind || title.length < 3) {
        throw cosmosError(400, 'Informe kind válido e título com ao menos 3 caracteres.');
      }
      ensureCleanText(title); if (text) ensureCleanText(text);
      const quorumPct = clamp(Number(body.quorumPct) || 50, 1, 100);
      const days = clamp(int(body.durationDays, 7), 1, 30);
      const fingerprint = `resolution-create:${kind}:${title}:${quorumPct}:${days}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = await db.get(
        `SELECT COUNT(*) AS n FROM cosmos_resolutions
         WHERE author_id = ? AND status = 'open'`, [user.id]);
      if (Number(open.n) >= cfg.maxOpenResolutionsPerPlayer) {
        throw cosmosError(409,
          `Limite de ${cfg.maxOpenResolutionsPerPlayer} resoluções abertas por jogador.`);
      }
      const inserted = await db.run(
        `INSERT INTO cosmos_resolutions
         (author_id, title, body, kind, quorum_pct, status, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
        [user.id, title, text, kind, quorumPct, now() + days * DAY, now()]);
      const resolution = await db.get(
        'SELECT * FROM cosmos_resolutions WHERE id = ?',
        [inserted.lastInsertRowid]);
      await history('resolucao', `Resolução supraplanetária proposta: ${title}`,
        'Votação com peso anti-manipulação; mesmo aprovada, nenhuma '
        + 'resolução transfere recursos de ninguém.', user.id);
      await audit(db, user.id, 'cosmos.resolution.create', title);
      const response = { ok: true,
        resolution: await resolutionView(resolution, user.id),
        note: VOTE_WEIGHT_NOTE };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 201, body: response };
    }
    const voteMatch = path.match(/^\/api\/cosmos\/resolutions\/(\d+)\/vote$/);
    if (method === 'POST' && voteMatch) {
      const resolution = await db.get(
        'SELECT * FROM cosmos_resolutions WHERE id = ?', [int(voteMatch[1])]);
      if (!resolution) throw cosmosError(404, 'Resolução não encontrada.');
      if (resolution.status !== 'open' || resolution.ends_at <= now()) {
        throw cosmosError(409, 'Votação encerrada.');
      }
      const support = typeof body.support === 'boolean' ? body.support
        : body.vote === 'sim' ? true : body.vote === 'nao' ? false : null;
      if (support === null) {
        throw cosmosError(400, 'Informe support: true (a favor) ou false (contra).');
      }
      const fingerprint = `resolution-vote:${resolution.id}:${support}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      // Peso anti-manipulação por idade da conta (users.created_at);
      // sem esse dado, peso 1 (documentado em VOTE_WEIGHT_NOTE).
      let weight = 1;
      if (Number.isFinite(Number(user.created_at)) && Number(user.created_at) > 0) {
        const ageDays = Math.max(0, (now() - Number(user.created_at)) / DAY);
        weight = round2(clamp(0.25 + Math.min(0.75, ageDays / 30 * 0.75), 0.25, 1));
      }
      await db.run(
        `INSERT INTO cosmos_votes (resolution_id, user_id, vote, weight, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(resolution_id, user_id) DO UPDATE SET
           vote = excluded.vote, weight = excluded.weight`,
        [resolution.id, user.id, support ? 'sim' : 'nao', weight, now()]);
      await audit(db, user.id, 'cosmos.resolution.vote',
        `${resolution.id}:${support ? 'sim' : 'nao'}:${weight}`);
      const response = { ok: true,
        resolution: await resolutionView(resolution, user.id),
        weight, note: VOTE_WEIGHT_NOTE };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 200, body: response };
    }
    const closeMatch = path.match(/^\/api\/cosmos\/resolutions\/(\d+)\/close$/);
    if (method === 'POST' && closeMatch) {
      const resolution = await db.get(
        'SELECT * FROM cosmos_resolutions WHERE id = ?', [int(closeMatch[1])]);
      if (!resolution) throw cosmosError(404, 'Resolução não encontrada.');
      if (resolution.status !== 'open') {
        throw cosmosError(409, 'Resolução já encerrada.');
      }
      if (resolution.author_id !== user.id && user.role !== 'admin'
          && resolution.ends_at > now()) {
        throw cosmosError(403,
          'Só o autor ou admin encerra antes do prazo; depois qualquer um fecha.');
      }
      const fresh = await closeResolution(resolution, user.id);
      await audit(db, user.id, 'cosmos.resolution.close', String(resolution.id));
      return ok({ resolution: await resolutionView(fresh, user.id),
        note: 'Resultado calculado por peso e quórum; nenhum recurso foi transferido.' });
    }

    // ----- admin auditado -----
    if (method === 'GET' && path === '/api/admin/cosmos/overview') {
      const counts = {};
      for (const [key, sql] of Object.entries({
        projectsOpen: "SELECT COUNT(*) AS n FROM cosmos_projects WHERE status = 'open'",
        projectsCompleted: "SELECT COUNT(*) AS n FROM cosmos_projects WHERE status = 'completed'",
        agreementsActive: "SELECT COUNT(*) AS n FROM cosmos_agreements WHERE status = 'active'",
        resolutionsOpen: "SELECT COUNT(*) AS n FROM cosmos_resolutions WHERE status = 'open'",
        profiles: 'SELECT COUNT(*) AS n FROM cosmos_profiles',
      })) counts[key] = Number((await db.get(sql)).n) || 0;
      const escrow = await db.get(
        `SELECT COALESCE(SUM(c.coins),0) AS s FROM cosmos_contributions c
         JOIN cosmos_projects p ON p.id = c.project_id WHERE p.status = 'open'`);
      return ok({ counts, settings: cfg,
        openEscrowCoins: Number(escrow.s) || 0 });
    }
    if (method === 'PUT' && path === '/api/admin/cosmos/settings') {
      const next = { ...cfg };
      for (const key of Object.keys(DEFAULT_SETTINGS)) {
        if (body[key] !== undefined) {
          const value = Number(body[key]);
          if (!Number.isFinite(value) || value < 0) {
            throw cosmosError(400, `Configuração inválida: ${key}.`);
          }
          next[key] = value;
        }
      }
      for (const [key, value] of Object.entries(next)) {
        await db.run(
          `INSERT INTO cosmos_settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, String(value)]);
      }
      await audit(db, user.id, 'cosmos.admin.settings', JSON.stringify(next));
      return ok({ settings: next });
    }

    throw cosmosError(404, 'Rota da cooperação cósmica não encontrada.');
  }

  // Exclusão de conta: projetos próprios abertos são cancelados com
  // devolução de escrow a TODOS os contribuintes; contribuições do
  // usuário em projetos abertos de terceiros são devolvidas a ele e
  // removidas (sem prender recursos de terceiros); acordos encerrados;
  // resoluções abertas do autor fechadas como canceladas; votos do
  // usuário removidos; perfil some por FK; histórico agregado permanece.
  async function cleanupUser(userId) {
    return withLock(async () => {
      try {
        await db.transaction(async () => {
          const ownProjects = await db.all(
            `SELECT * FROM cosmos_projects WHERE owner_id = ? AND status = 'open'`,
            [userId]);
          for (const project of ownProjects) {
            await refundProject(project, 'cancelled');
          }
          const mine = await db.all(
            `SELECT c.project_id AS projectId, COALESCE(SUM(c.coins),0) AS coins
             FROM cosmos_contributions c
             JOIN cosmos_projects p ON p.id = c.project_id
             WHERE c.user_id = ? AND p.status = 'open' AND p.owner_id != ?
             GROUP BY c.project_id`, [userId, userId]);
          let refunded = 0;
          for (const row of mine) refunded += Number(row.coins) || 0;
          if (refunded > 0) {
            const loaded = await loadSave(userId);
            if (loaded) {
              creditCoins(loaded.save, refunded);
              await storeSave(userId, loaded.save,
                'Devolução de escrow cósmico por exclusão de conta');
            }
          }
          await db.run(
            `DELETE FROM cosmos_contributions WHERE user_id = ?
             AND project_id IN (SELECT id FROM cosmos_projects
               WHERE status = 'open' AND owner_id != ?)`,
            [userId, userId]);
          await db.run(
            `UPDATE cosmos_agreements SET status = 'ended', updated_at = ?
             WHERE status IN ('pending','active')
             AND (proposer_id = ?
               OR (counterparty_type = 'player' AND counterparty_id = ?))`,
            [now(), userId, String(userId)]);
          await db.run(
            `UPDATE cosmos_resolutions SET status = 'closed',
             result = 'cancelada por exclusão da conta do autor; nenhum recurso foi transferido.',
             closed_at = ? WHERE author_id = ? AND status = 'open'`,
            [now(), userId]);
          await db.run('DELETE FROM cosmos_votes WHERE user_id = ?', [userId]);
          await history('conta', 'Conta excluída: cooperação cósmica encerrada',
            'Projetos próprios cancelados com devolução de escrow; '
            + 'contribuições em projetos de terceiros devolvidas e removidas; '
            + 'acordos encerrados; votos removidos; histórico agregado permanece.',
            userId);
        });
      } catch { /* tabelas cosmos ausentes (backup antigo): nada a limpar */ }
    });
  }

  return { handle, cleanupUser, settings };
}
