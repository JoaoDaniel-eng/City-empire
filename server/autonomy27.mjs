// City Empire — Fase 27: inteligência artificial e autonomia total do
// universo (servidor autoritativo). O mundo compartilhado ganha agentes
// civilizacionais simulados e rotulados com personalidade, objetivos,
// memória resumida e decisões mensais determinísticas por utilidade
// explicável dentro do world_state — economia/diplomacia/ambiente e
// eventos emergentes com causa, sem recurso criado, sem vantagem
// injusta e sem destruição de progresso. IA 100% por regras internas,
// sem API externa paga. Cooperação entre jogadores reais: projetos de
// observatório de decisões/conselho de IAs/rede de mediação com
// escrow/idempotência/mutex e prestígio proporcional. O controle de
// autonomia do cliente é local e não altera este mundo. ~Zero
// jogadores reais declarado.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const AUTO27_KINDS_SERVER = {
  observatorio_decisoes: { name: '🔭 Observatório de decisões', prestige: 18,
    goalCoins: 5000000,
    desc: 'Auditar decisões autônomas e seus motivos no universo compartilhado.' },
  conselho_ias: { name: '🤖 Conselho de inteligências', prestige: 22,
    goalCoins: 8000000,
    desc: 'Coordenação transparente entre agentes civilizacionais simulados.' },
  rede_mediacao: { name: '🕊️ Rede de mediação autônoma', prestige: 24,
    goalCoins: 10000000,
    desc: 'Mediação diplomática abstrata e resolução de disputas sem destruição.' },
  arquivo_memoria: { name: '📜 Arquivo de memória civilizacional',
    prestige: 20, goalCoins: 6000000,
    desc: 'Preservar memória, causas e consequências das decisões autônomas.' },
};
export const AUTO27_PERSONALITIES_SERVER = {
  expansionista: '🧭 Expansionista', comercial: '⚓ Comercial',
  cientifico: '🔬 Científico', diplomatico: '🕊️ Diplomático',
  conservador: '🏛️ Conservador', industrial: '🏭 Industrial',
  ambientalista: '🌿 Ambientalista', defensivo: '🛡️ Defensivo',
  inovador: '🤖 Inovador tecnológico',
};
export const AUTO27_LIMITS_SERVER = { history: 200, projectDays: 45,
  adminFeePct: 10, decisionsPerCiv: 24, memoryPerCiv: 16 };
export const AUTO27_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
  + 'as contribuições; retomar é grátis. Cancelar/expirar devolve '
  + '90% do escrow a cada contribuinte na proporção das '
  + 'contribuições (10% administrativo declarado). Concluir '
  + 'distribui prestígio não comprável proporcional às '
  + 'contribuições e devolve o excedente acima da meta.';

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
const PERSONALITY_BY_SPECIALIZATION = {
  industrial: 'industrial', comercial: 'comercial',
  cientifica: 'cientifico', agricola: 'ambientalista',
  tecnologica: 'inovador', turistica: 'diplomatico',
};

export function ensureAutonomy27State(state) {
  if (!state.autonomy27 || typeof state.autonomy27 !== 'object') {
    state.autonomy27 = {};
  }
  const au = state.autonomy27;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (au._v27 === 1 && au.agents
      && civs.every((c) => au.agents[c.id])) return au;
  au.day = clamp(Math.floor(num(au.day)), 0, 1e12);
  au.agents = au.agents && typeof au.agents === 'object' ? au.agents : {};
  for (const civ of civs) {
    const raw = au.agents[civ.id] && typeof au.agents[civ.id] === 'object'
      ? au.agents[civ.id] : {};
    const fallback = PERSONALITY_BY_SPECIALIZATION[civ.specialization]
      || 'conservador';
    au.agents[civ.id] = {
      personality: AUTO27_PERSONALITIES_SERVER[raw.personality]
        ? raw.personality : fallback,
      personalitySinceDay: clamp(Math.floor(num(raw.personalitySinceDay)),
        0, 1e12),
      objective: typeof raw.objective === 'string'
        ? raw.objective.slice(0, 120) : 'Estabilidade e crescimento',
      adaptation: clamp(num(raw.adaptation, 50), 0, 100),
      trust: clamp(num(raw.trust, 50), 0, 100),
      environment: clamp(num(raw.environment, 60), 0, 100),
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
      memory: (Array.isArray(raw.memory) ? raw.memory : [])
        .filter((m) => m && typeof m.text === 'string')
        .slice(-AUTO27_LIMITS_SERVER.memoryPerCiv),
      decisions: (Array.isArray(raw.decisions) ? raw.decisions : [])
        .filter((d) => d && typeof d.title === 'string')
        .slice(-AUTO27_LIMITS_SERVER.decisionsPerCiv),
      lastDecision: typeof raw.lastDecision === 'string'
        ? raw.lastDecision.slice(0, 200) : null,
    };
  }
  au.history = (Array.isArray(au.history) ? au.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-AUTO27_LIMITS_SERVER.history);
  au.emergent = (Array.isArray(au.emergent) ? au.emergent : [])
    .filter((e) => e && typeof e.title === 'string').slice(-80);
  au.counters = { decisions: 0, diplomatic: 0, emergent: 0,
    personalityChanges: 0, ...(au.counters || {}) };
  for (const k of Object.keys(au.counters)) {
    au.counters[k] = Math.max(0, Math.floor(num(au.counters[k])));
  }
  au._v27 = 1;
  return au;
}
function recordAuto(au, agent, title, reason, consequence) {
  const entry = { day: Math.floor(au.day),
    title: String(title).slice(0, 200),
    reason: String(reason || '').slice(0, 320),
    consequence: String(consequence || '').slice(0, 320) };
  au.history.push(entry);
  if (au.history.length > AUTO27_LIMITS_SERVER.history) {
    au.history.splice(0, au.history.length - AUTO27_LIMITS_SERVER.history);
  }
  if (agent) {
    agent.decisions.push(entry);
    if (agent.decisions.length > AUTO27_LIMITS_SERVER.decisionsPerCiv) {
      agent.decisions.splice(0,
        agent.decisions.length - AUTO27_LIMITS_SERVER.decisionsPerCiv);
    }
    agent.memory.push({ day: entry.day,
      text: `${entry.title} — ${entry.reason}`.slice(0, 240) });
    if (agent.memory.length > AUTO27_LIMITS_SERVER.memoryPerCiv) {
      agent.memory.splice(0,
        agent.memory.length - AUTO27_LIMITS_SERVER.memoryPerCiv);
    }
    agent.lastDecision = entry.title;
  }
  au.counters.decisions += 1;
  return entry;
}
// Tick mensal resumido e determinístico (chamado pelo tick do mundo):
// cada civilização simulada decide por utilidade explicável a partir do
// estado real do mundo vivo; ambiente e diplomacia reagem; eventos
// emergentes nascem de limiares com causa registrada.
export function tickAutonomy27(state, history) {
  const au = ensureAutonomy27State(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return au;
  au.day = day;
  const civs = state.civilizations || [];
  const avgEnv = civs.length
    ? civs.reduce((s, c) => s + au.agents[c.id].environment, 0) / civs.length
    : 55;
  for (const civ of civs) {
    const agent = au.agents[civ.id];
    const economy = num(civ.economy, 50);
    const technology = num(civ.technology, 40);
    const trade = num(civ.trade, 45);
    const qol = num(civ.qol, num(civ.satisfaction, 55));
    // Ambiente reage à atividade; cuidado depende da personalidade.
    const care = agent.personality === 'ambientalista' ? 0.9
      : agent.personality === 'industrial' ? 0.25 : 0.5;
    agent.environment = clamp(agent.environment
      + care * 0.7 - (economy / 100) * 0.55, 5, 100);
    agent.adaptation = clamp(agent.adaptation
      + ((qol + agent.environment) / 2 - agent.adaptation) * 0.08, 0, 100);
    const options = [
      ['investir em indústria', (100 - economy)
        + (agent.personality === 'industrial' ? 35 : 0)],
      ['priorizar ciência', (100 - technology)
        + (['cientifico', 'inovador'].includes(agent.personality) ? 35 : 0)],
      ['expandir comércio', (100 - trade)
        + (agent.personality === 'comercial' ? 35 : 0)],
      ['recuperar ambiente', (100 - agent.environment)
        + (agent.personality === 'ambientalista' ? 35 : 0)],
      ['fortalecer diplomacia', (100 - agent.trust)
        + (agent.personality === 'diplomatico' ? 35 : 0)],
      ['consolidar reservas', (agent.personality === 'conservador'
        || agent.personality === 'defensivo' ? 55 : 25)
        + (qol < 45 ? 20 : 0)],
    ].sort((a, b) => b[1] - a[1]);
    const [action, utility] = options[0];
    agent.objective = action;
    recordAuto(au, agent, `${civ.name}: ${action}`,
      `Utilidade ${Math.round(utility)} (${AUTO27_PERSONALITIES_SERVER[agent.personality]}; economia ${Math.round(economy)}, tecnologia ${Math.round(technology)}, ambiente ${Math.round(agent.environment)}).`,
      'Decisão agregada dentro das regras do mundo vivo; sem recurso criado.');
    if (action === 'fortalecer diplomacia') {
      agent.trust = clamp(agent.trust + 2, 0, 100);
      au.counters.diplomatic += 1;
    }
    if (action === 'recuperar ambiente') {
      agent.environment = clamp(agent.environment + 2.5, 5, 100);
    }
    // Personalidade muda com causa, no máximo a cada ~1 ano do mundo.
    if (day - agent.personalitySinceDay >= 360) {
      const next = agent.environment < 38 ? 'ambientalista'
        : technology >= 82 ? 'inovador'
          : trade >= 82 ? 'comercial'
            : qol < 38 ? 'conservador' : null;
      if (next && next !== agent.personality) {
        const previous = agent.personality;
        agent.personality = next;
        agent.personalitySinceDay = day;
        au.counters.personalityChanges += 1;
        recordAuto(au, agent,
          `${civ.name} muda de perfil: ${AUTO27_PERSONALITIES_SERVER[previous]} → ${AUTO27_PERSONALITIES_SERVER[next]}`,
          `Causa: ambiente ${Math.round(agent.environment)}, tecnologia ${Math.round(technology)}, comércio ${Math.round(trade)}, qualidade de vida ${Math.round(qol)}.`,
          'Prioridades recalculadas no mundo compartilhado.');
      }
    }
  }
  // Emergentes por limiar, com causa e cooldown anual por tipo.
  const addEmergent = (kind, civ, title, cause, consequence) => {
    if (au.emergent.some((e) => e.kind === kind
        && e.civId === (civ ? civ.id : null) && day - e.day < 360)) return;
    au.emergent.push({ day, kind, civId: civ ? civ.id : null,
      title, cause, consequence });
    if (au.emergent.length > 80) au.emergent.splice(0, au.emergent.length - 80);
    au.counters.emergent += 1;
    recordAuto(au, civ ? au.agents[civ.id] : null, title, cause, consequence);
    if (Array.isArray(history)) {
      history.push({ day, category: 'emergente', region: null,
        civId: civ ? civ.id : null, title, body: cause });
    }
  };
  const leader = [...civs].sort((a, b) => num(b.trade) - num(a.trade))[0];
  if (leader && num(leader.trade) >= 72 && num(leader.economy) >= 65) {
    addEmergent('lider_comercial', leader,
      `${leader.name} vira líder comercial do mundo vivo`,
      `Comércio ${Math.round(num(leader.trade))} e economia ${Math.round(num(leader.economy))}.`,
      'Outras civilizações buscam tratados; sem vantagem artificial.');
  }
  if (avgEnv < 45) {
    addEmergent('crise_ambiental', null,
      'Pressão ambiental global no mundo vivo',
      `Ambiente médio das civilizações em ${Math.round(avgEnv)}/100.`,
      'Recuperação ambiental vira prioridade autônoma.');
  }
  const scientist = [...civs]
    .sort((a, b) => num(b.technology) - num(a.technology))[0];
  if (scientist && num(scientist.technology) >= 80) {
    addEmergent('avanco_tecnologico', scientist,
      `Avanço tecnológico em ${scientist.name}`,
      `Tecnologia ${Math.round(num(scientist.technology))}/100.`,
      'Difusão e cooperação científica ganham força.');
  }
  return au;
}
export function autonomy27View(state) {
  const au = ensureAutonomy27State(state);
  return {
    day: Math.floor(au.day),
    note: 'Autonomia autoritativa do servidor (resumo mensal '
      + 'determinístico por regras): civilizações simuladas e rotuladas '
      + 'decidem com motivos registrados, personalidades mudam com '
      + 'causa e eventos emergentes têm causa identificável; ~zero '
      + 'jogadores reais. Controles de autonomia do cliente são locais '
      + 'e não alteram este mundo. Nenhuma API externa de IA.',
    kinds: AUTO27_KINDS_SERVER,
    personalities: AUTO27_PERSONALITIES_SERVER,
    cancelRule: AUTO27_CANCEL_RULE_SERVER,
    civilizations: (state.civilizations || []).map((civ) => {
      const agent = au.agents[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        personality: agent.personality,
        personalityName: AUTO27_PERSONALITIES_SERVER[agent.personality],
        objective: agent.objective,
        adaptation: Math.round(agent.adaptation),
        trust: Math.round(agent.trust),
        environment: Math.round(agent.environment),
        prestige: agent.prestige, lastDecision: agent.lastDecision,
        memory: [...agent.memory].reverse().slice(0, 5),
        decisions: [...agent.decisions].reverse().slice(0, 5) };
    }),
    emergent: [...au.emergent].reverse().slice(0, 20),
    history: [...au.history].reverse().slice(0, 40),
    counters: { ...au.counters },
  };
}

const HONESTY_NOTE = 'Autonomia do universo (Fase 27) por regras '
  + 'determinísticas no servidor, sem API externa de IA: agentes '
  + 'civilizacionais simulados e rotulados decidem com motivos, '
  + 'projetos cooperativos de observatório/conselho/mediação com '
  + 'escrow/idempotência/mutex, prestígio proporcional e ranking só '
  + 'com opt-in. Hoje há ~zero jogadores reais. Nada destrói progresso.';
function autoError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createAutonomy27Service(db, options = {}) {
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
      const rows = await db.all('SELECT key, value FROM auto27_settings');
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
      VALUES (?, ?, 'autonomy27', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'autonomy27', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw autoError(409,
        'Sincronize sua cidade antes de participar dos projetos de autonomia.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get(
      'SELECT * FROM auto27_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO auto27_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get(
        'SELECT * FROM auto27_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO auto27_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `auto27:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw autoError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `auto27:${key}`,
      JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw autoError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) {
      throw autoError(503, 'Mundo vivo indisponível.',
        'world_unavailable');
    }
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM auto27_contributions c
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
    const def = AUTO27_KINDS_SERVER[project.kind];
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
      cancelRule: AUTO27_CANCEL_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM auto27_contributions WHERE project_id = ?',
      [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = AUTO27_KINDS_SERVER[project.kind];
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
        await db.run(`UPDATE auto27_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        if (excessBack > 0) {
          const loaded = await loadSave(userId);
          if (loaded) {
            loaded.save.coins = Math.floor(loaded.save.coins)
              + excessBack;
            await storeSave(userId, loaded.save,
              `Excedente de escrow do projeto de autonomia ${project.id}`);
          }
        }
        await notify(db, userId, 'reward', 'Projeto de autonomia concluído',
          `${def ? def.name : project.kind} concluído; prestígio `
          + `+${gain} proporcional à sua contribuição.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - AUTO27_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto de autonomia ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto de autonomia ${status === 'expired' ? 'expirou' : 'cancelado'}; `
          + `${refund.toLocaleString('pt-BR')} moedas voltaram `
          + `(${AUTO27_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run(
      'UPDATE auto27_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${AUTO27_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; prestígio proporcional concedido e excedente devolvido.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM auto27_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM auto27_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name
       FROM auto27_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, autonomy27: view.autonomy27,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        mine: r.user_id === user.id })),
      cancelRule: AUTO27_CANCEL_RULE_SERVER, limits: cfg };
  }
  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status,
      body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/autonomy27'
      || path === '/api/autonomy27/report'
      || path === '/api/autonomy27/decisions')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        autonomy27: view.autonomy27,
        decisions: view.autonomy27.history });
    }
    if (!user) {
      return { status: 401, body: { error: 'Faça login para continuar.' } };
    }
    if (path.startsWith('/api/admin/autonomy27/')) {
      if (user.role !== 'admin') {
        return { status: 403,
          body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/autonomy27/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['auto27_projects', 'auto27_contributions',
          'auto27_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          autonomy27: view.autonomy27, counts, settings: cfg });
      }
      throw autoError(404, 'Rota administrativa não encontrada.',
        'not_found');
    }
    if (method === 'GET' && path === '/api/autonomy27/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/autonomy27/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      await db.run(`UPDATE auto27_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [rankingOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'autonomy27.privacy',
        `ranking=${rankingOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn,
        note: 'Sem opt-in, seu prestígio de autonomia não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/autonomy27/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (AUTO27_KINDS_SERVER[kind]
          ? AUTO27_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!AUTO27_KINDS_SERVER[kind]) {
        throw autoError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        AUTO27_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey,
        fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM auto27_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw autoError(409, 'Limite de projetos abertos atingido.',
          'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw autoError(409,
          'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto de autonomia do universo ${kind} (escrow)`) === null) {
        throw autoError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      const inserted = await db.run(`INSERT INTO auto27_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + AUTO27_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO auto27_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await history('projeto',
        `${AUTO27_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; `
        + 'cooperação entre jogadores reais (~zero hoje, declarado).',
        user.id);
      await audit(db, user.id, 'autonomy27.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get(
        'SELECT * FROM auto27_projects WHERE id = ?', [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get(
          'SELECT * FROM auto27_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/autonomy27\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM auto27_projects WHERE id = ?', [projectId]);
      if (!project) {
        throw autoError(404, 'Projeto não encontrado.', 'not_found');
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
          throw autoError(403, 'Só o dono administra o projeto.',
            'forbidden');
        }
        if (action === 'suspend' && project.status !== 'open') {
          throw autoError(409, 'Só suspende projeto aberto.', 'closed');
        }
        if (action === 'resume' && project.status !== 'suspended') {
          throw autoError(409, 'Projeto não está suspenso.', 'closed');
        }
        await db.run('UPDATE auto27_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: `
          + `${AUTO27_KINDS_SERVER[project.kind]?.name || project.kind}`,
          AUTO27_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM auto27_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: AUTO27_CANCEL_RULE_SERVER });
      }
      if (project.status === 'suspended') {
        throw autoError(409,
          'Projeto suspenso: contribuições pausadas até retomar.',
          'suspended');
      }
      if (project.status !== 'open') {
        throw autoError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw autoError(403, 'Só o dono cancela o projeto.',
            'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM auto27_projects WHERE id = ?',
            [projectId]), user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw autoError(409,
          'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto de autonomia ${projectId} (escrow)`)
        === null) {
        throw autoError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      await db.run(`INSERT INTO auto27_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await audit(db, user.id, 'autonomy27.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get(
          'SELECT * FROM auto27_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw autoError(404, 'Rota de autonomia não encontrada.',
      'not_found');
  }
  async function handle({ method, path, body = {}, user }) {
    const isApi = path.startsWith('/api/autonomy27');
    const isAdmin = path.startsWith('/api/admin/autonomy27/');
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
        `SELECT * FROM auto27_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [userId]);
      for (const project of owned) {
        await settleProject(project, 'cancelled');
      }
      const mine = await db.all(
        `SELECT c.id, c.project_id, c.coins
         FROM auto27_contributions c
         JOIN auto27_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - AUTO27_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM auto27_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow de autonomia (exclusão de conta)');
        }
      }
      await db.run('DELETE FROM auto27_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
