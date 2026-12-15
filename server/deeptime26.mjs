// City Empire — Fase 26: simulação universal de longuíssimo prazo
// (servidor autoritativo). O mundo compartilhado ganha a camada
// temporal: eras universais pelo estado agregado das civilizações
// simuladas, estrelas/regiões/recursos evoluindo em resumo mensal
// determinístico dentro do world_state, civilizações reagindo com
// decisões registradas e linha do tempo só de eventos reais. O tempo
// autoritativo é o do servidor (calendário da Fase 10); a velocidade
// temporal do cliente é local e não altera o mundo. Cooperação entre
// jogadores reais: projetos de arquivo/observatório/adaptação com
// escrow/idempotência/mutex e prestígio proporcional. ~Zero jogadores
// reais declarado; nada destrói progresso.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const DEEP26_KINDS_SERVER = {
  arquivo_universal: { name: '📜 Arquivo universal', prestige: 18,
    goalCoins: 5000000,
    desc: 'Preservar a linha do tempo universal para as próximas eras.' },
  observatorio_temporal: { name: '🔭 Observatório temporal',
    prestige: 22, goalCoins: 8000000,
    desc: 'Acompanhar estrelas e regiões em escalas extensas.' },
  rede_adaptacao_estelar: { name: '⭐ Rede de adaptação estelar',
    prestige: 26, goalCoins: 12000000,
    desc: 'Adaptar habitats a estrelas em mudança, sem destruição.' },
  santuario_recursos: { name: '🌿 Santuário de recursos',
    prestige: 24, goalCoins: 10000000,
    desc: 'Regeneração e substituição tecnológica de recursos finitos.' },
};
export const DEEP26_ERAS_SERVER = [
  '🌱 Era de Expansão Universal', '🏛️ Era de Consolidação',
  '👑 Era das Grandes Civilizações',
  '🕸️ Era de Integração Interestelar',
  '🏗️ Era das Megaconstruções Universais',
  '🤖 Era de Inteligência Avançada',
  '🌠 Era das Transformações Cósmicas',
];
export const DEEP26_LIMITS_SERVER = { history: 200, projectDays: 45,
  adminFeePct: 10 };
export const DEEP26_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
  + 'as contribuições; retomar é grátis. Cancelar/expirar devolve '
  + '90% do escrow a cada contribuinte na proporção das '
  + 'contribuições (10% administrativo declarado). Concluir '
  + 'distribui prestígio não comprável proporcional às '
  + 'contribuições e devolve o excedente acima da meta.';
const REGION_IDS26 = ['origem', 'corredor_comercial',
  'aglomerado_aurora', 'cinturao_forja', 'nebulosa_serena',
  'jardim_interestelar', 'vale_observatorio', 'oceano_mare_azul',
  'fronteira_sinal'];
const RESOURCE_IDS26 = ['minerais_raros', 'materiais_avancados',
  'construcao_espacial', 'energeticos', 'componentes', 'biologicos',
  'cientificos'];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
function hashSeed(text) {
  let h = 2166136261; const s = String(text || '');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i); h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967296;
}

export function ensureDeepTime26State(state) {
  if (!state.deepTime26 || typeof state.deepTime26 !== 'object') {
    state.deepTime26 = {};
  }
  const dt = state.deepTime26;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (dt._v26 === 1 && dt.civs && dt.stars && dt.resources
    && civs.every((c) => dt.civs[c.id])) return dt;
  dt.epochDay = clamp(Math.floor(num(dt.epochDay)), 0, 1e12);
  dt.eraIndex = clamp(Math.floor(num(dt.eraIndex)), 0,
    DEEP26_ERAS_SERVER.length - 1);
  dt.stars = dt.stars && typeof dt.stars === 'object' ? dt.stars : {};
  for (const [i, id] of REGION_IDS26.entries()) {
    const raw = dt.stars[id] && typeof dt.stars[id] === 'object'
      ? dt.stars[id] : {};
    dt.stars[id] = {
      luminosity: clamp(num(raw.luminosity, 0.6 + i * 0.15), 0.05, 8),
      habitability: clamp(num(raw.habitability, 70), 35, 100),
      adaptationNeed: clamp(num(raw.adaptationNeed, 10), 0, 100),
      environment: clamp(num(raw.environment, 65), 5, 100),
      advancement: clamp(num(raw.advancement, 35), 0, 100),
    };
  }
  dt.resources = dt.resources && typeof dt.resources === 'object'
    ? dt.resources : {};
  for (const id of RESOURCE_IDS26) {
    const raw = dt.resources[id] && typeof dt.resources[id] === 'object'
      ? dt.resources[id] : {};
    const initial = clamp(num(raw.initial, 3e9), 1, 1e12);
    dt.resources[id] = { initial,
      reserve: clamp(num(raw.reserve, initial), 0, 1e12),
      extracted: clamp(num(raw.extracted), 0, 1e12),
      regenerated: clamp(num(raw.regenerated), 0, 1e12),
      discovered: clamp(num(raw.discovered), 0, 1e12),
      valueIndex: clamp(num(raw.valueIndex, 100), 20, 600) };
    const rec = dt.resources[id];
    rec.reserve = Math.min(rec.reserve, Math.max(0,
      rec.initial + rec.regenerated + rec.discovered - rec.extracted));
  }
  dt.civs = dt.civs && typeof dt.civs === 'object' ? dt.civs : {};
  for (const civ of civs) {
    const raw = dt.civs[civ.id] && typeof dt.civs[civ.id] === 'object'
      ? dt.civs[civ.id] : {};
    dt.civs[civ.id] = {
      vitality: clamp(num(raw.vitality, 55), 1, 100),
      phase: ['ascensao', 'estavel', 'declinio', 'transformacao',
        'recuperacao'].includes(raw.phase) ? raw.phase : 'estavel',
      adaptations: clamp(Math.floor(num(raw.adaptations)), 0, 1e6),
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
      lastDecision: typeof raw.lastDecision === 'string'
        ? raw.lastDecision.slice(0, 160) : null,
    };
  }
  dt.history = (Array.isArray(dt.history) ? dt.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-DEEP26_LIMITS_SERVER.history);
  dt.counters = { eras: 0, decisions: 0, transformations: 0,
    ...(dt.counters || {}) };
  for (const k of Object.keys(dt.counters)) {
    dt.counters[k] = Math.max(0, Math.floor(num(dt.counters[k])));
  }
  dt._v26 = 1;
  return dt;
}
function recordDeep(dt, title, body) {
  dt.history.push({ epochDay: Math.floor(dt.epochDay),
    year: Math.floor(dt.epochDay / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (dt.history.length > DEEP26_LIMITS_SERVER.history) {
    dt.history.splice(0,
      dt.history.length - DEEP26_LIMITS_SERVER.history);
  }
}
// Tick mensal resumido e determinístico (chamado pelo tick do mundo):
// 1 mês do mundo ≈ 900 dias universais de resumo. Eras pelo estado
// agregado; estrelas/recursos com conservação; civilizações reagem.
export function tickDeepTime26(state, history) {
  const dt = ensureDeepTime26State(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return dt;
  dt.epochDay += 900;
  const civs = state.civilizations || [];
  const avg = (f, fallback = 50) => civs.length
    ? civs.reduce((s, c) => s + num(c[f], fallback), 0) / civs.length
    : fallback;
  const avgTech = avg('technology', 40);
  const avgEnv = Object.values(dt.stars)
    .reduce((s, r) => s + r.environment, 0)
    / Math.max(1, Object.keys(dt.stars).length);
  const avgVit = civs.length
    ? civs.reduce((s, c) => s + dt.civs[c.id].vitality, 0) / civs.length
    : 50;
  // Era universal pelo estado (tecnologia/vitalidade/sustentabilidade).
  const eraByState = avgTech >= 88 && avgVit >= 60 && avgEnv >= 60 ? 6
    : avgTech >= 80 && avgVit >= 55 ? 5
      : avgTech >= 70 ? 4
        : avgTech >= 60 && avgVit >= 50 ? 3
          : avgTech >= 48 && avgVit >= 45 ? 2
            : avgTech >= 35 ? 1 : 0;
  if (eraByState > dt.eraIndex) {
    dt.eraIndex = eraByState;
    dt.counters.eras += 1;
    recordDeep(dt, `${DEEP26_ERAS_SERVER[dt.eraIndex]} começou`,
      `Transição pelo estado do universo compartilhado (tecnologia `
      + `média ${Math.round(avgTech)}, vitalidade ${Math.round(avgVit)}, `
      + `ambiente ${Math.round(avgEnv)}), não só pelo tempo.`);
    if (Array.isArray(history)) {
      history.push({ day, category: 'tecnologia', region: null,
        civId: null, title: DEEP26_ERAS_SERVER[dt.eraIndex],
        body: 'Nova era universal no mundo compartilhado, pelo estado das civilizações.' });
    }
  }
  for (const [i, id] of REGION_IDS26.entries()) {
    const st = dt.stars[id];
    const cycle = Math.sin(dt.epochDay / 36000 + i);
    st.luminosity = clamp(st.luminosity
      + cycle * 0.01, 0.05, 8);
    st.adaptationNeed = clamp(st.adaptationNeed
      + (Math.abs(cycle) > 0.8 ? 2 : -1), 0, 100);
    st.habitability = clamp(st.habitability
      + (st.adaptationNeed > 60 ? -0.5 : 0.3), 35, 100);
    st.environment = clamp(st.environment
      + (avgTech > 75 ? -0.2 : 0.25), 5, 100);
    st.advancement = clamp(st.advancement + avgTech * 0.01, 0, 100);
  }
  for (const id of RESOURCE_IDS26) {
    const rec = dt.resources[id];
    const extracted = Math.min(rec.reserve,
      rec.initial * 0.00008 * (0.5 + avgTech / 100));
    rec.reserve -= extracted;
    rec.extracted += extracted;
    const regenerated = ['biologicos', 'energeticos', 'cientificos']
      .includes(id) ? rec.initial * 0.00002 : 0;
    rec.reserve += regenerated;
    rec.regenerated += regenerated;
    const scarcity = 1 - rec.reserve / Math.max(1,
      rec.initial + rec.regenerated + rec.discovered);
    rec.valueIndex = clamp(70 + scarcity * 260, 20, 600);
  }
  for (const civ of civs) {
    const rec = dt.civs[civ.id];
    const before = rec.phase;
    rec.vitality = clamp(rec.vitality
      + (num(civ.economy, 50) - 50) * 0.03
      + (avgEnv - 50) * 0.02
      + (hashSeed(`deep26:${civ.id}:${Math.floor(day / 360)}`) - 0.5),
    1, 100);
    rec.phase = rec.vitality >= 72 ? 'ascensao'
      : rec.vitality >= 45
        ? (before === 'declinio' ? 'recuperacao' : 'estavel')
        : rec.vitality >= 28 ? 'declinio' : 'transformacao';
    if (rec.phase === 'transformacao') {
      rec.vitality = Math.max(rec.vitality, 32);
    }
    if (rec.phase !== before) {
      dt.counters.transformations += 1;
      recordDeep(dt, `${civ.name}: ${before} → ${rec.phase}`,
        `Vitalidade ${Math.round(rec.vitality)}/100 no tempo universal; `
        + 'declínio tem recuperação e nada é apagado.');
    }
    if (hashSeed(`deep26dec:${civ.id}:${Math.floor(day / 360)}`) < 0.3) {
      rec.lastDecision = avgEnv < 45
        ? 'Conservar recursos e recuperar ambiente'
        : rec.vitality < 45 ? 'Reorganizar e cooperar'
          : 'Adaptar habitats e redes regionais';
      rec.adaptations += 1;
      dt.counters.decisions += 1;
    }
  }
  return dt;
}
export function deepTime26View(state) {
  const dt = ensureDeepTime26State(state);
  return {
    epochDay: Math.floor(dt.epochDay),
    year: Math.floor(dt.epochDay / 360) + 1,
    eraIndex: dt.eraIndex, era: DEEP26_ERAS_SERVER[dt.eraIndex],
    eras: DEEP26_ERAS_SERVER,
    note: 'Tempo universal autoritativo do servidor (resumo mensal '
      + 'determinístico): eras pelo estado do universo, estrelas e '
      + 'recursos abstratos com conservação, civilizações simuladas '
      + 'rotuladas reagindo sem vantagem; ~zero jogadores reais. A '
      + 'velocidade temporal do cliente é local e não altera este mundo.',
    kinds: DEEP26_KINDS_SERVER,
    cancelRule: DEEP26_CANCEL_RULE_SERVER,
    stars: REGION_IDS26.map((id) => ({ regionId: id,
      luminosity: Math.round(dt.stars[id].luminosity * 100) / 100,
      habitability: Math.round(dt.stars[id].habitability),
      adaptationNeed: Math.round(dt.stars[id].adaptationNeed),
      environment: Math.round(dt.stars[id].environment),
      advancement: Math.round(dt.stars[id].advancement) })),
    resources: RESOURCE_IDS26.map((id) => {
      const rec = dt.resources[id];
      const known = rec.initial + rec.regenerated + rec.discovered;
      return { id, reservePct: Math.round(rec.reserve
        / Math.max(1, known) * 100),
        valueIndex: Math.round(rec.valueIndex),
        conservation: Math.round(known - rec.extracted - rec.reserve) };
    }),
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = dt.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        vitality: Math.round(rec.vitality), phase: rec.phase,
        adaptations: rec.adaptations, prestige: rec.prestige,
        lastDecision: rec.lastDecision };
    }).sort((a, b) => b.vitality - a.vitality),
    history: [...dt.history].reverse().slice(0, 40),
    counters: { ...dt.counters },
  };
}

const HONESTY_NOTE = 'Tempo universal (Fase 26) por regras '
  + 'determinísticas no servidor: eras pelo estado do universo, '
  + 'projetos cooperativos de arquivo/observatório/adaptação com '
  + 'escrow/idempotência/mutex, prestígio proporcional e ranking só '
  + 'com opt-in. Civilizações concorrentes são simuladas e '
  + 'rotuladas; hoje há ~zero jogadores reais. Nada destrói progresso.';
function deepError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createDeepTime26Service(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 6,
    projectCoinsMax: 40000000, projectCoinsMin: 10000,
    goalCoinsMax: 160000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM deep26_settings');
      for (const r of rows) {
        if (r.key in out && Number.isFinite(Number(r.value))) {
          out[r.key] = Number(r.value);
        }
      }
    } catch { /* tabela ainda inexistente: padrão seguro */ }
    return out;
  }
  async function loadSave(userId) {
    const row = await db.get('SELECT * FROM cities WHERE user_id = ?',
      [userId]);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeSave(userId, save, reason) {
    const check = validateSave(save, Date.now());
    if (!check.ok) return null;
    const row = await db.get(
      'SELECT revision FROM cities WHERE user_id = ?', [userId]);
    if (!row) return null;
    const revision = Number(row.revision) + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
    [JSON.stringify(check.state), revision, check.summary.cityName,
      check.metrics.level, check.metrics.population,
      check.metrics.development, check.metrics.economy,
      check.metrics.achievements, Date.now(), userId]);
    await db.run(`INSERT INTO sync_log (user_id, revision, action, detail, created_at)
      VALUES (?, ?, 'deeptime26', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'deeptime26', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw deepError(409,
        'Sincronize sua cidade antes de participar dos projetos de tempo universal.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get(
      'SELECT * FROM deep26_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO deep26_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get(
        'SELECT * FROM deep26_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO deep26_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `deep26:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw deepError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `deep26:${key}`,
      JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw deepError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) {
      throw deepError(503, 'Mundo vivo indisponível.',
        'world_unavailable');
    }
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM deep26_contributions c
       LEFT JOIN users u ON u.id = c.user_id
       WHERE c.project_id = ?`, [project.id]);
    const escrow = contributions.reduce(
      (sum, c) => sum + (Number(c.coins) || 0), 0);
    const byUser = new Map();
    for (const c of contributions) {
      const rec = byUser.get(c.user_id) || { userId: c.user_id,
        name: c.display_name || `Jogador ${c.user_id}`, coins: 0 };
      rec.coins += Number(c.coins) || 0;
      byUser.set(c.user_id, rec);
    }
    const shares = [...byUser.values()].map((r) => ({ ...r,
      sharePct: escrow > 0
        ? Math.round(r.coins / escrow * 10000) / 100 : 0,
      mine: r.userId === viewerId }))
      .sort((a, b) => b.coins - a.coins);
    const def = DEEP26_KINDS_SERVER[project.kind];
    return { id: project.id, kind: project.kind,
      kindName: def ? def.name : project.kind,
      title: project.title, ownerId: project.owner_id,
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), escrowCoins: escrow,
      progressPct: project.goal_coins > 0
        ? Math.min(100, Math.round(escrow / project.goal_coins * 100))
        : 0,
      contributors: shares.length, shares,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      cancelRule: DEEP26_CANCEL_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM deep26_contributions WHERE project_id = ?',
      [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = DEEP26_KINDS_SERVER[project.kind];
      const totalEscrow = [...byUser.values()]
        .reduce((sum, v) => sum + v, 0);
      const excess = Math.max(0,
        totalEscrow - Number(project.goal_coins));
      for (const [userId, coins] of byUser) {
        const share = totalEscrow > 0 ? coins / totalEscrow : 0;
        const gain = Math.max(2,
          Math.round((def ? def.prestige : 20) * share));
        prestige[userId] = gain;
        await ensureProfile(userId);
        await db.run(`UPDATE deep26_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        if (excessBack > 0) {
          const loaded = await loadSave(userId);
          if (loaded) {
            loaded.save.coins = Math.floor(loaded.save.coins)
              + excessBack;
            await storeSave(userId, loaded.save,
              `Excedente de escrow do projeto temporal ${project.id}`);
          }
        }
        await notify(db, userId, 'reward', 'Projeto temporal concluído',
          `${def ? def.name : project.kind} concluído; prestígio `
          + `+${gain} proporcional à sua contribuição.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - DEEP26_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto temporal ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto temporal ${status === 'expired' ? 'expirou' : 'cancelado'}; `
          + `${refund.toLocaleString('pt-BR')} moedas voltaram `
          + `(${DEEP26_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run(
      'UPDATE deep26_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${DEEP26_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; prestígio proporcional concedido e excedente devolvido.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM deep26_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM deep26_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name
       FROM deep26_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, deepTime26: view.deepTime26,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        mine: r.user_id === user.id })),
      cancelRule: DEEP26_CANCEL_RULE_SERVER, limits: cfg };
  }
  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status,
      body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/deeptime26'
      || path === '/api/deeptime26/report'
      || path === '/api/deeptime26/timeline')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        deepTime26: view.deepTime26,
        timeline: view.deepTime26.history });
    }
    if (!user) {
      return { status: 401, body: { error: 'Faça login para continuar.' } };
    }
    if (path.startsWith('/api/admin/deeptime26/')) {
      if (user.role !== 'admin') {
        return { status: 403,
          body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/deeptime26/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['deep26_projects', 'deep26_contributions',
          'deep26_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          deepTime26: view.deepTime26, counts, settings: cfg });
      }
      throw deepError(404, 'Rota administrativa não encontrada.',
        'not_found');
    }
    if (method === 'GET' && path === '/api/deeptime26/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/deeptime26/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      await db.run(`UPDATE deep26_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [rankingOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'deeptime26.privacy',
        `ranking=${rankingOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn,
        note: 'Sem opt-in, seu prestígio temporal não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/deeptime26/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (DEEP26_KINDS_SERVER[kind]
          ? DEEP26_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!DEEP26_KINDS_SERVER[kind]) {
        throw deepError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        DEEP26_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey,
        fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM deep26_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw deepError(409, 'Limite de projetos abertos atingido.',
          'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw deepError(409,
          'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto de tempo universal ${kind} (escrow)`) === null) {
        throw deepError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      const inserted = await db.run(`INSERT INTO deep26_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + DEEP26_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO deep26_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await history('projeto',
        `${DEEP26_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; `
        + 'cooperação entre jogadores reais (~zero hoje, declarado).',
        user.id);
      await audit(db, user.id, 'deeptime26.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get(
        'SELECT * FROM deep26_projects WHERE id = ?', [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get(
          'SELECT * FROM deep26_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/deeptime26\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM deep26_projects WHERE id = ?', [projectId]);
      if (!project) {
        throw deepError(404, 'Projeto não encontrado.', 'not_found');
      }
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1,
          cfg.projectCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (action === 'suspend' || action === 'resume') {
        if (project.owner_id !== user.id) {
          throw deepError(403, 'Só o dono administra o projeto.',
            'forbidden');
        }
        if (action === 'suspend' && project.status !== 'open') {
          throw deepError(409, 'Só suspende projeto aberto.', 'closed');
        }
        if (action === 'resume' && project.status !== 'suspended') {
          throw deepError(409, 'Projeto não está suspenso.', 'closed');
        }
        await db.run('UPDATE deep26_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: `
          + `${DEEP26_KINDS_SERVER[project.kind]?.name || project.kind}`,
          DEEP26_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM deep26_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: DEEP26_CANCEL_RULE_SERVER });
      }
      if (project.status === 'suspended') {
        throw deepError(409,
          'Projeto suspenso: contribuições pausadas até retomar.',
          'suspended');
      }
      if (project.status !== 'open') {
        throw deepError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw deepError(403, 'Só o dono cancela o projeto.',
            'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM deep26_projects WHERE id = ?',
            [projectId]), user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw deepError(409,
          'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto temporal ${projectId} (escrow)`)
        === null) {
        throw deepError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      await db.run(`INSERT INTO deep26_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await audit(db, user.id, 'deeptime26.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get(
          'SELECT * FROM deep26_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw deepError(404, 'Rota de tempo universal não encontrada.',
      'not_found');
  }
  async function handle({ method, path, body = {}, user }) {
    const isApi = path.startsWith('/api/deeptime26');
    const isAdmin = path.startsWith('/api/admin/deeptime26/');
    if (!isApi && !isAdmin) return null;
    try {
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, cfg });
      });
    } catch (err) {
      if (err && err.status) {
        return { status: err.status,
          body: { error: err.message,
            ...(err.code ? { code: err.code } : {}),
            ...(err.extra || {}) } };
      }
      throw err;
    }
  }
  async function cleanupUser(userId) {
    return withLock(async () => {
      const owned = await db.all(
        `SELECT * FROM deep26_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [userId]);
      for (const project of owned) {
        await settleProject(project, 'cancelled');
      }
      const mine = await db.all(
        `SELECT c.id, c.project_id, c.coins
         FROM deep26_contributions c
         JOIN deep26_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - DEEP26_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM deep26_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow temporal (exclusão de conta)');
        }
      }
      await db.run('DELETE FROM deep26_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
