// City Empire — Fase 21: civilizações ultraavançadas e pós-planetárias
// (servidor autoritativo). O estado compartilhado vive no world_state
// (campo aditivo state.postplanetary21, migração na leitura): as 6
// civilizações simuladas rotuladas evoluem nos MESMOS estágios
// pós-planetários do cliente (mesma fórmula ponderada e mesmos tetos
// por marcos, sem vantagem injusta), com colônias simuladas crescendo
// só quando tecnologia/recursos reais do mundo sustentam — evoluindo
// no tick preguiçoso existente. Cooperação entre jogadores reais
// (projetos interestelares conjuntos: instituto, rede cultural,
// investimento, patrimônio, governança distribuída) vive nas tabelas
// pp_* (schema v17 aditivo):
//  - escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (padrão das Fases 11–20);
//  - conclusão concede prestígio não comprável; expiração/cancelamento
//    devolve 90% do escrow (10% = custo administrativo declarado);
//  - ranking/estágio só aparecem com opt-in do jogador (privacidade
//    padrão); estágio declarado é lido do save sincronizado, nunca de
//    alegação do cliente;
//  - ~zero jogadores reais declarado; civilizações concorrentes são
//    simuladas e rotuladas; nada destrói progresso de ninguém.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const POST_STAGES_SERVER = [
  { index: 0, id: 'pre_posplanetaria', name: '🌍 Pré-pós-planetária', minScore: 0 },
  { index: 1, id: 'multiplanetaria_distribuida', name: '🪐 Multiplanetária distribuída', minScore: 30 },
  { index: 2, id: 'posplanetaria_inicial', name: '🏝️ Pós-planetária inicial', minScore: 45 },
  { index: 3, id: 'posplanetaria', name: '🌌 Civilização pós-planetária', minScore: 58 },
  { index: 4, id: 'interestelar_distribuida', name: '🕸️ Interestelar distribuída', minScore: 70 },
  { index: 5, id: 'ultraavancada', name: '♾️ Civilização ultraavançada', minScore: 82 },
  { index: 6, id: 'rede_civilizacional', name: '🌠 Rede civilizacional pós-planetária', minScore: 90 },
];
export const POST_PROJECT_KINDS_SERVER = {
  instituto_conjunto: { name: '🔭 Instituto científico conjunto',
    desc: 'Serviços científicos compartilhados entre civilizações.' },
  rede_cultural: { name: '🎭 Rede cultural interestelar',
    desc: 'Integração cultural e intercâmbio entre mundos.' },
  investimento_interestelar: { name: '📈 Investimento interestelar conjunto',
    desc: 'Indústria automatizada e logística compartilhadas, retorno com teto.' },
  patrimonio: { name: '🏛️ Patrimônio civilizacional',
    desc: 'Preservação de arquitetura, arte e história de muitos mundos.' },
  governanca_distribuida: { name: '🌐 Governança distribuída',
    desc: 'Representação e coordenação supraterritorial entre jogadores.' },
};
export const POST_LIMITS_SERVER = { history: 200, projectDays: 14,
  adminFeePct: 10, coloniesCap: 6 };

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2 = (v) => Math.round(v * 100) / 100;
function hashSeed(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}
const WEIGHTS = { mundos: 20, megaconstrucoes: 15, rede: 15, energia: 15,
  automacao: 15, sociedade: 10, ciencia: 10 };

export function postStageForCiv(civ, colonies) {
  const capacities = {
    mundos: round2(clamp(colonies * 13 + num(civ.technology, 40) * 0.35, 0, 100)),
    megaconstrucoes: round2(clamp(num(civ.infrastructure, 45) * 0.55
      + colonies * 4, 0, 100)),
    rede: round2(clamp(num(civ.trade, 45) * 0.7 + colonies * 6, 0, 100)),
    energia: round2(clamp(num(civ.resources, 45) * 0.6
      + num(civ.technology, 40) * 0.3, 0, 100)),
    automacao: round2(clamp(num(civ.technology, 40) * 0.8, 0, 100)),
    sociedade: round2(clamp(colonies * 13 + num(civ.culture, 45) * 0.3, 0, 100)),
    ciencia: round2(clamp(num(civ.technology, 40) * 0.65
      + num(civ.culture, 45) * 0.25, 0, 100)),
  };
  let score = Object.entries(WEIGHTS)
    .reduce((s, [k, w]) => s + capacities[k] * w / 100, 0);
  const caps = [];
  if (!colonies) {
    score = Math.min(score, 29);
    caps.push('Sem colônia fora da origem, teto pré-pós-planetária.');
  }
  if (colonies < 2) {
    score = Math.min(score, 57);
    caps.push('Menos de 2 colônias interestelares, teto pós-planetária inicial.');
  }
  score = round2(score);
  let index = 0;
  for (const stage of POST_STAGES_SERVER) {
    if (stage.index && score >= stage.minScore
      && colonies >= Math.min(3, stage.index)) index = stage.index;
  }
  return { capacities, score, caps, stageIndex: index,
    stage: POST_STAGES_SERVER[index].name };
}

export function ensurePostPlanetaryState(state) {
  if (!state.postplanetary21 || typeof state.postplanetary21 !== 'object') {
    state.postplanetary21 = {};
  }
  const pp = state.postplanetary21;
  const civs = Array.isArray(state.civilizations) ? state.civilizations : [];
  if (pp._v21 === 1 && pp.civs
    && civs.every((c) => pp.civs[c.id])) return pp;
  pp.civs = pp.civs && typeof pp.civs === 'object' ? pp.civs : {};
  for (const civ of civs) {
    const raw = pp.civs[civ.id] && typeof pp.civs[civ.id] === 'object'
      ? pp.civs[civ.id] : {};
    const colonies = clamp(Math.floor(num(raw.colonies)), 0,
      POST_LIMITS_SERVER.coloniesCap);
    const computed = postStageForCiv(civ, colonies);
    pp.civs[civ.id] = { colonies, score: computed.score,
      stageIndex: computed.stageIndex,
      stageHistory: (Array.isArray(raw.stageHistory)
        ? raw.stageHistory : []).slice(-12) };
  }
  pp.history = (Array.isArray(pp.history) ? pp.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-POST_LIMITS_SERVER.history);
  pp.counters = { simulatedColonies: 0, stageAdvances: 0,
    ...(pp.counters || {}) };
  for (const k of Object.keys(pp.counters)) {
    pp.counters[k] = Math.max(0, Math.floor(num(pp.counters[k])));
  }
  pp.lastColonyDay = Math.floor(num(pp.lastColonyDay, -1000));
  pp._v21 = 1;
  return pp;
}
function recordPost(pp, day, title, body) {
  pp.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (pp.history.length > POST_LIMITS_SERVER.history) {
    pp.history.splice(0, pp.history.length - POST_LIMITS_SERVER.history);
  }
}
// Tick diário agregado e determinístico (chamado pelo tick do mundo).
export function tickPostPlanetary(state, history) {
  const pp = ensurePostPlanetaryState(state);
  const day = Math.floor(num(state.day));
  // Colônia simulada espaçada: só a civilização com tecnologia e
  // recursos reais suficientes funda, pagando o marco no histórico —
  // mesmas regras/tetos do jogador, sem vantagem injusta.
  if (day - pp.lastColonyDay >= 90) {
    const candidates = (state.civilizations || [])
      .filter((civ) => num(civ.technology) >= 62
        && num(civ.resources) >= 35
        && pp.civs[civ.id].colonies < POST_LIMITS_SERVER.coloniesCap)
      .sort((a, b) => num(b.technology) - num(a.technology));
    const civ = candidates[Math.floor(day / 90)
      % Math.max(1, candidates.length)];
    if (civ) {
      pp.civs[civ.id].colonies += 1;
      pp.counters.simulatedColonies += 1;
      pp.lastColonyDay = day;
      recordPost(pp, day,
        `Colônia simulada: ${civ.name}`,
        `${civ.name} (simulada) fundou sua colônia nº ${pp.civs[civ.id].colonies} `
          + 'fora do mundo de origem, sob as mesmas regras e tetos do jogador. '
          + 'Nada de jogadores foi afetado.');
      if (Array.isArray(history)) {
        history.push({ day, category: 'colonizacao', region: null,
          civId: civ.id, title: `Sociedade pós-planetária: ${civ.name}`,
          body: `${civ.name} (simulada) ampliou sua presença fora do mundo de origem.` });
      }
    }
  }
  // Estágios recalculados mensalmente a partir das capacidades reais.
  if (day % 30 === 0) {
    for (const civ of state.civilizations || []) {
      const rec = pp.civs[civ.id];
      const computed = postStageForCiv(civ, rec.colonies);
      rec.score = computed.score;
      if (computed.stageIndex > rec.stageIndex) {
        rec.stageIndex = computed.stageIndex;
        rec.stageHistory.push({ index: computed.stageIndex, day,
          score: computed.score });
        pp.counters.stageAdvances += 1;
        recordPost(pp, day,
          `Novo estágio simulado: ${civ.name}`,
          `${civ.name} (simulada) alcançou ${computed.stage} `
            + `(${computed.score} pts) pelas mesmas capacidades/tetos do jogador.`);
        if (Array.isArray(history)) {
          history.push({ day, category: 'tecnologia', region: null,
            civId: civ.id, title: `Estágio pós-planetário: ${civ.name}`,
            body: `${civ.name} (simulada) alcançou ${computed.stage}.` });
        }
      } else {
        rec.stageIndex = computed.stageIndex;
      }
    }
  }
  return pp;
}
export function postPlanetaryView(state) {
  const pp = ensurePostPlanetaryState(state);
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Civilizações ultraavançadas/pós-planetárias por regras: '
      + 'civilizações concorrentes são SIMULADAS e rotuladas, evoluindo '
      + 'nos mesmos estágios e tetos do jogador, sem vantagem injusta; '
      + '~zero jogadores reais. Cooperação entre jogadores é '
      + 'autoritativa com escrow/idempotência e ranking só com opt-in.',
    stages: POST_STAGES_SERVER,
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = pp.civs[civ.id];
      const computed = postStageForCiv(civ, rec.colonies);
      return { id: civ.id, name: civ.name, simulated: true,
        colonies: rec.colonies, score: computed.score,
        capacities: computed.capacities, caps: computed.caps,
        stageIndex: computed.stageIndex, stage: computed.stage,
        stageHistory: rec.stageHistory };
    }).sort((a, b) => b.score - a.score),
    projectKinds: POST_PROJECT_KINDS_SERVER,
    history: [...pp.history].reverse().slice(0, 40),
    counters: { ...pp.counters },
    regulation: `Projetos conjuntos com escrow; conclusão concede `
      + `prestígio não comprável; expiração/cancelamento devolve `
      + `${100 - POST_LIMITS_SERVER.adminFeePct}% `
      + `(${POST_LIMITS_SERVER.adminFeePct}% administrativo declarado).`,
  };
}

const HONESTY_NOTE = 'Civilização pós-planetária por regras '
  + 'determinísticas no servidor: projetos conjuntos com '
  + 'escrow/idempotência, prestígio não comprável e ranking/estágio '
  + 'só com opt-in (privacidade padrão). Civilizações concorrentes '
  + 'são simuladas e rotuladas, nos mesmos estágios/tetos do '
  + 'jogador; hoje há ~zero jogadores reais. Nada destrói progresso.';
function postError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createPostPlanetaryService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 4,
    projectCoinsMax: 5000000, projectCoinsMin: 10000,
    goalCoinsMax: 20000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM pp_settings');
      for (const r of rows) {
        if (r.key in out && Number.isFinite(Number(r.value))) {
          out[r.key] = Number(r.value);
        }
      }
    } catch { /* tabela ainda inexistente: padrão seguro */ }
    return out;
  }
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?', [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, Date.now());
    if (!check.ok) return null;
    const row = await db.get('SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
    [JSON.stringify(check.state), revision, check.summary.cityName,
      check.metrics.level, check.metrics.population, check.metrics.development,
      check.metrics.economy, check.metrics.achievements, Date.now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'postplanetary', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'postplanetary', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw postError(409,
        'Sincronize sua cidade antes de participar da cooperação pós-planetária.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM pp_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO pp_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM pp_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO pp_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `post21:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw postError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `post21:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw postError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw postError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM pp_contributions WHERE project_id = ?',
      [project.id]);
    const escrow = contributions.reduce(
      (s, c) => s + (Number(c.coins) || 0), 0);
    const def = POST_PROJECT_KINDS_SERVER[project.kind];
    return { id: project.id, kind: project.kind,
      kindName: def ? def.name : project.kind,
      title: project.title, ownerId: project.owner_id,
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), escrowCoins: escrow,
      progressPct: project.goal_coins > 0
        ? Math.min(100, Math.round(escrow / project.goal_coins * 100)) : 0,
      contributors: new Set(contributions.map((c) => c.user_id)).size,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      note: `Escrow da cidade sincronizada; expiração/cancelamento devolve ${100 - POST_LIMITS_SERVER.adminFeePct}% (${POST_LIMITS_SERVER.adminFeePct}% administrativo declarado); conclusão concede prestígio não comprável.` };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM pp_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      for (const [userId, coins] of byUser) {
        const gain = Math.max(3, Math.round(6 + Math.sqrt(coins) / 8));
        prestige[userId] = gain;
        await ensureProfile(userId);
        await db.run(`UPDATE pp_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - POST_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto pós-planetário ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto pós-planetário ${status === 'expired' ? 'expirou' : 'cancelado'}; ${refund.toLocaleString('pt-BR')} moedas voltaram (${POST_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run('UPDATE pp_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${POST_PROJECT_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; prestígio não comprável concedido aos contribuintes.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM pp_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  function declaredStageOf(save) {
    const pp = save && save.postplanetary;
    if (!pp || typeof pp !== 'object') return { stageIndex: 0, score: 0 };
    return { stageIndex: clamp(int(pp.stageIndex), 0, 6), score: 0 };
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM pp_projects
       WHERE owner_id = ? OR status = 'open'
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, p.declared_stage, u.display_name
       FROM pp_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    const declared = loaded ? declaredStageOf(loaded.save)
      : { stageIndex: 0, score: 0 };
    if (loaded && Number(profile.declared_stage) !== declared.stageIndex) {
      await db.run(`UPDATE pp_profiles SET declared_stage = ?, updated_at = ?
        WHERE user_id = ?`, [declared.stageIndex, Date.now(), user.id]);
    }
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        shareOptIn: !!profile.share_opt_in,
        declaredStage: declared.stageIndex,
        declaredStageName: POST_STAGES_SERVER[declared.stageIndex].name,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, postplanetary: view.postplanetary,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        stageIndex: Number(r.declared_stage) || 0,
        stage: POST_STAGES_SERVER[clamp(int(r.declared_stage), 0, 6)].name,
        mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/postplanetary'
        || path === '/api/postplanetary/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        postplanetary: view.postplanetary });
    }
    const civMatch = path.match(
      /^\/api\/postplanetary\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.postplanetary.civilizations
        .find((c) => c.id === civMatch[1]);
      if (!civ) throw postError(404, 'Civilização não encontrada.', 'civ_not_found');
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        history: view.postplanetary.history });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/postplanetary/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/postplanetary/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['pp_projects', 'pp_contributions',
          'pp_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          civilizations: view.postplanetary.civilizations.map((c) => ({
            id: c.id, score: c.score, stage: c.stage,
            colonies: c.colonies })),
          counters: view.postplanetary.counters, counts, settings: cfg });
      }
      throw postError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/postplanetary/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/postplanetary/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      const shareOptIn = body.shareOptIn ? 1 : 0;
      await db.run(`UPDATE pp_profiles SET ranking_opt_in = ?, share_opt_in = ?,
        updated_at = ? WHERE user_id = ?`,
      [rankingOptIn, shareOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'postplanetary.privacy',
        `ranking=${rankingOptIn} share=${shareOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn, shareOptIn: !!shareOptIn,
        note: 'Sem opt-in, seu prestígio/estágio não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/postplanetary/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (POST_PROJECT_KINDS_SERVER[kind]
          ? POST_PROJECT_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!POST_PROJECT_KINDS_SERVER[kind]) {
        throw postError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins, coins * 2), coins,
        cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM pp_projects
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw postError(409, 'Limite de projetos abertos atingido.', 'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw postError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto pós-planetário ${kind} (escrow)`) === null) {
        throw postError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO pp_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + POST_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO pp_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await history('projeto',
        `${POST_PROJECT_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; cooperação entre jogadores reais (~zero hoje, declarado).`,
        user.id);
      await audit(db, user.id, 'postplanetary.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get('SELECT * FROM pp_projects WHERE id = ?',
        [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get('SELECT * FROM pp_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/postplanetary\/projects\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get('SELECT * FROM pp_projects WHERE id = ?',
        [projectId]);
      if (!project) throw postError(404, 'Projeto não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (project.status !== 'open') {
        throw postError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw postError(403, 'Só o dono cancela o projeto.', 'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM pp_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw postError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto pós-planetário ${projectId} (escrow)`) === null) {
        throw postError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO pp_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await audit(db, user.id, 'postplanetary.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get('SELECT * FROM pp_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw postError(404, 'Rota pós-planetária não encontrada.', 'not_found');
  }

  async function handle({ method, path, body = {}, user }) {
    const isPost = path.startsWith('/api/postplanetary');
    const isAdmin = path.startsWith('/api/admin/postplanetary/');
    if (!isPost && !isAdmin) return null;
    try {
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, cfg });
      });
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message, ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }

  async function cleanupUser(userId) {
    return withLock(async () => {
      const open = await db.all(
        `SELECT * FROM pp_projects WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const project of open) await settleProject(project, 'cancelled');
      await db.run('DELETE FROM pp_profiles WHERE user_id = ?', [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
