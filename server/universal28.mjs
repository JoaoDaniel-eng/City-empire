// City Empire — Fase 28: economia, sociedade e governança em escala
// universal (servidor autoritativo). O mundo compartilhado ganha a
// camada universal sobre mercados/civilizações/governança existentes:
// mercados inter-regionais derivados dos mercados do mundo vivo,
// integração econômica entre civilizações simuladas rotuladas,
// governança federada resumida, desenvolvimento humano, cultura e
// crises de governança com causa — tick mensal determinístico, sem
// recurso criado, sem vantagem injusta, sem destruição de progresso.
// Cooperação entre jogadores reais: projetos universais (fundo de
// estabilização, mercado integrado, instituto de desenvolvimento,
// conselho federado) com escrow/idempotência/mutex e prestígio
// proporcional. Políticas/orçamento do cliente são locais e não
// alteram este mundo. ~Zero jogadores reais declarado.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const UNI28_KINDS_SERVER = {
  fundo_estabilizacao: { name: '🏦 Fundo de estabilização universal', prestige: 20,
    goalCoins: 8000000,
    desc: 'Reserva coletiva contra crises fiscais e de abastecimento.' },
  mercado_integrado: { name: '🔗 Mercado integrado inter-regional', prestige: 22,
    goalCoins: 10000000,
    desc: 'Reduzir logística e tarifas entre regiões e sistemas.' },
  instituto_desenvolvimento: { name: '🎓 Instituto de desenvolvimento humano', prestige: 24,
    goalCoins: 9000000,
    desc: 'Educação, saúde e mobilidade em escala universal.' },
  conselho_federado: { name: '🏛️ Conselho federado universal', prestige: 26,
    goalCoins: 12000000,
    desc: 'Coordenação entre níveis de governo e instituições.' },
};
export const UNI28_LIMITS_SERVER = { history: 200, projectDays: 45,
  adminFeePct: 10, decisionsPerCiv: 24, memoryPerCiv: 16,
  sanctionCapPct: 15 };
export const UNI28_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
  + 'as contribuições; retomar é grátis. Cancelar/expirar devolve '
  + '90% do escrow a cada contribuinte na proporção das '
  + 'contribuições (10% administrativo declarado). Concluir '
  + 'distribui prestígio não comprável proporcional às '
  + 'contribuições e devolve o excedente acima da meta.';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo,
  Number.isFinite(Number(v)) ? Number(v) : lo));
const num = (v, f = 0) => (Number.isFinite(Number(v)) ? Number(v) : f);
const round2 = (v) => Math.round(v * 100) / 100;

export function ensureUniversal28State(state) {
  if (!state.universal28 || typeof state.universal28 !== 'object') {
    state.universal28 = {};
  }
  const u = state.universal28;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (u._v28 === 1 && u.civs && civs.every((c) => u.civs[c.id])) return u;
  u.day = clamp(Math.floor(num(u.day)), 0, 1e12);
  u.priceIndex = clamp(num(u.priceIndex, 1), 0.5, 2);
  u.civs = u.civs && typeof u.civs === 'object' ? u.civs : {};
  for (const civ of civs) {
    const raw = u.civs[civ.id] && typeof u.civs[civ.id] === 'object'
      ? u.civs[civ.id] : {};
    const soc = civ.society || {};
    u.civs[civ.id] = {
      development: clamp(num(raw.development, num(soc.socialDev, 50)), 0, 100),
      inequality: clamp(num(raw.inequality, num(soc.inequality, 46)), 0, 100),
      stability: clamp(num(raw.stability, num(civ.approval, 55)), 0, 100),
      corruption: clamp(num(raw.corruption, 30), 0, 100),
      integration: clamp(num(raw.integration, 30), 0, 100),
      tension: clamp(num(raw.tension, 25), 0, 100),
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
      memory: (Array.isArray(raw.memory) ? raw.memory : [])
        .filter((m) => m && typeof m.text === 'string')
        .slice(-UNI28_LIMITS_SERVER.memoryPerCiv),
      decisions: (Array.isArray(raw.decisions) ? raw.decisions : [])
        .filter((d) => d && typeof d.title === 'string')
        .slice(-UNI28_LIMITS_SERVER.decisionsPerCiv),
      lastDecision: typeof raw.lastDecision === 'string'
        ? raw.lastDecision.slice(0, 200) : null,
    };
  }
  u.history = (Array.isArray(u.history) ? u.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-UNI28_LIMITS_SERVER.history);
  u.crises = (Array.isArray(u.crises) ? u.crises : [])
    .filter((c) => c && typeof c.title === 'string').slice(-40);
  u.counters = { decisions: 0, agreements: 0, crises: 0,
    crisesResolved: 0, tradeVolume: 0, ...(u.counters || {}) };
  for (const k of Object.keys(u.counters)) {
    u.counters[k] = Math.max(0, Math.floor(num(u.counters[k])));
  }
  u._v28 = 1;
  return u;
}
function recordUni(u, rec, title, reason, consequence) {
  const entry = { day: Math.floor(u.day),
    title: String(title).slice(0, 200),
    reason: String(reason || '').slice(0, 320),
    consequence: String(consequence || '').slice(0, 320) };
  u.history.push(entry);
  if (u.history.length > UNI28_LIMITS_SERVER.history) {
    u.history.splice(0, u.history.length - UNI28_LIMITS_SERVER.history);
  }
  if (rec) {
    rec.decisions.push(entry);
    if (rec.decisions.length > UNI28_LIMITS_SERVER.decisionsPerCiv) {
      rec.decisions.splice(0,
        rec.decisions.length - UNI28_LIMITS_SERVER.decisionsPerCiv);
    }
    rec.memory.push({ day: entry.day,
      text: `${entry.title} — ${entry.reason}`.slice(0, 240) });
    if (rec.memory.length > UNI28_LIMITS_SERVER.memoryPerCiv) {
      rec.memory.splice(0,
        rec.memory.length - UNI28_LIMITS_SERVER.memoryPerCiv);
    }
    rec.lastDecision = entry.title;
  }
  u.counters.decisions += 1;
  return entry;
}
// Tick mensal resumido e determinístico: mercados do mundo vivo
// alimentam o índice de preços limitado; sociedade/governança das
// civilizações simuladas evoluem por causas; integração transfere
// apenas entre tesouros existentes; crises nascem de limiares.
export function tickUniversal28(state, history) {
  const u = ensureUniversal28State(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return u;
  u.day = day;
  const civs = state.civilizations || [];
  const markets = Object.values(state.markets || {});
  if (markets.length) {
    const ratio = markets.reduce((s, m) => s
      + num(m.price, num(m.basePrice, 1)) / Math.max(0.01, num(m.basePrice, 1)), 0)
      / markets.length;
    u.priceIndex = clamp(u.priceIndex
      + (clamp(ratio, 0.6, 1.8) - u.priceIndex) * 0.1, 0.5, 2);
  }
  for (const civ of civs) {
    const rec = u.civs[civ.id];
    const soc = civ.society || {};
    const devTarget = clamp(num(soc.education, 50) * 0.3
      + num(soc.health, 52) * 0.3 + num(soc.qol, 55) * 0.2
      + (100 - num(soc.inequality, 46)) * 0.2, 5, 97);
    rec.development = clamp(rec.development
      + (devTarget - rec.development) * 0.08, 0, 100);
    rec.inequality = clamp(rec.inequality
      + (num(soc.inequality, 46) - rec.inequality) * 0.08, 0, 100);
    rec.stability = clamp(rec.stability
      + ((num(civ.approval, 55) + rec.development) / 2
        - rec.stability) * 0.08 - (civ.crisis ? 1.5 : 0), 0, 100);
    rec.corruption = clamp(rec.corruption
      + ((num(civ.debt) > num(civ.treasury) ? 55 : 32)
        - rec.corruption) * 0.05, 0, 100);
    rec.integration = clamp(rec.integration
      + (num(civ.trade, 45) > 55 ? 0.7 : -0.2), 0, 100);
    rec.tension = clamp(rec.tension
      + (rec.inequality > 62 ? 0.8 : -0.5)
      - rec.integration * 0.006, 0, 100);
    const options = [
      ['integrar mercados regionais', 100 - rec.integration],
      ['investir em desenvolvimento humano', 100 - rec.development],
      ['reduzir desigualdade', rec.inequality],
      ['fortalecer governança federada', 100 - rec.stability],
      ['combater corrupção', rec.corruption],
      ['expandir comércio inter-regional', 100 - num(civ.trade, 45)],
    ].sort((a, b) => b[1] - a[1]);
    const [action, utility] = options[0];
    recordUni(u, rec, `${civ.name}: ${action}`,
      `Utilidade ${Math.round(utility)} (desenvolvimento ${Math.round(rec.development)}, desigualdade ${Math.round(rec.inequality)}, estabilidade ${Math.round(rec.stability)}, integração ${Math.round(rec.integration)}).`,
      'Decisão agregada dentro das regras do mundo vivo; sem recurso criado.');
    if (action === 'integrar mercados regionais'
        || action === 'expandir comércio inter-regional') {
      const partner = civs.find((c) => c.id !== civ.id
        && num(c.treasury) > 100000);
      if (partner) {
        const flow = Math.floor(Math.min(num(civ.treasury),
          num(partner.treasury)) * 0.002);
        if (flow > 0) {
          partner.treasury -= flow;
          civ.treasury = clamp(num(civ.treasury) + flow, 0, 50000000);
          u.counters.tradeVolume += flow;
          u.counters.agreements += 1;
        }
      }
    }
    // Crises de governança por limiar, com causa e cooldown anual.
    const crisisKind = num(civ.debt) > Math.max(500000, num(civ.treasury) * 1.6)
      ? ['fiscal', `Dívida acima de 1,6× o tesouro.`]
      : rec.inequality > 68
        ? ['desigualdade', `Desigualdade em ${Math.round(rec.inequality)}/100.`]
        : rec.corruption > 62
          ? ['corrupcao', `Corrupção estimada em ${Math.round(rec.corruption)}/100.`]
          : rec.stability < 34
            ? ['instabilidade', `Estabilidade em ${Math.round(rec.stability)}/100.`]
            : rec.tension > 72
              ? ['separatismo', `Tensão regional em ${Math.round(rec.tension)}/100.`]
              : null;
    if (crisisKind && !u.crises.some((c) => c.kind === crisisKind[0]
        && c.civId === civ.id && day - c.day < 360)) {
      const crisis = { day, kind: crisisKind[0], civId: civ.id,
        title: `Crise de governança (${crisisKind[0]}) em ${civ.name}`,
        cause: crisisKind[1], status: 'active' };
      u.crises.push(crisis);
      if (u.crises.length > 40) u.crises.splice(0, u.crises.length - 40);
      u.counters.crises += 1;
      recordUni(u, rec, crisis.title, crisis.cause,
        'Consequência de sistemas/decisões; recuperação gradual, sem destruição.');
      if (Array.isArray(history)) {
        history.push({ day, category: 'governanca', region: null,
          civId: civ.id, title: crisis.title, body: crisis.cause });
      }
    }
  }
  for (const crisis of u.crises) {
    if (crisis.status === 'active' && day - crisis.day >= 360) {
      crisis.status = 'resolved';
      u.counters.crisesResolved += 1;
    }
  }
  return u;
}
export function universal28View(state) {
  const u = ensureUniversal28State(state);
  const markets = Object.values(state.markets || {}).map((m) => ({
    id: m.id, name: m.name, emoji: m.emoji,
    price: round2(num(m.price)), basePrice: num(m.basePrice),
    supply: Math.round(num(m.supply)), demand: Math.round(num(m.demand)),
    trend: round2(num(m.trend)),
  }));
  return {
    day: Math.floor(u.day),
    priceIndex: round2(u.priceIndex),
    note: 'Economia/sociedade/governança universal autoritativa do '
      + 'servidor (resumo mensal determinístico por regras): mercados '
      + 'inter-regionais do mundo vivo, civilizações simuladas e '
      + 'rotuladas nos mesmos tetos, desenvolvimento humano que não '
      + 'segue automaticamente a economia e crises de governança com '
      + 'causa; ~zero jogadores reais. Políticas e orçamento do '
      + 'cliente são locais e não alteram este mundo.',
    kinds: UNI28_KINDS_SERVER,
    cancelRule: UNI28_CANCEL_RULE_SERVER,
    markets,
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = u.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        population: Math.round(num(civ.population)),
        economy: Math.round(num(civ.economy)),
        development: Math.round(rec.development),
        inequality: Math.round(rec.inequality),
        stability: Math.round(rec.stability),
        corruption: Math.round(rec.corruption),
        integration: Math.round(rec.integration),
        tension: Math.round(rec.tension),
        prestige: rec.prestige, lastDecision: rec.lastDecision,
        memory: [...rec.memory].reverse().slice(0, 5),
        decisions: [...rec.decisions].reverse().slice(0, 5) };
    }),
    crises: [...u.crises].reverse().slice(0, 20),
    history: [...u.history].reverse().slice(0, 40),
    counters: { ...u.counters },
  };
}

const HONESTY_NOTE = 'Economia, sociedade e governança universal (Fase 28) por regras '
  + 'determinísticas no servidor: mercados inter-regionais, '
  + 'civilizações simuladas e rotuladas nos mesmos tetos, projetos '
  + 'cooperativos universais com escrow/idempotência/mutex, '
  + 'prestígio proporcional e ranking só com opt-in. Hoje há ~zero '
  + 'jogadores reais. Nada destrói progresso.';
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

export function createUniversal28Service(db, options = {}) {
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
      const rows = await db.all('SELECT key, value FROM uni28_settings');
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
      VALUES (?, ?, 'universal28', ?, ?)`,
    [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'universal28', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw autoError(409,
        'Sincronize sua cidade antes de participar dos projetos universais.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get(
      'SELECT * FROM uni28_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO uni28_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get(
        'SELECT * FROM uni28_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO uni28_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `uni28:${key}`]);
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
    [userId, `uni28:${key}`,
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
       FROM uni28_contributions c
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
    const def = UNI28_KINDS_SERVER[project.kind];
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
      cancelRule: UNI28_CANCEL_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM uni28_contributions WHERE project_id = ?',
      [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = UNI28_KINDS_SERVER[project.kind];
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
        await db.run(`UPDATE uni28_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        if (excessBack > 0) {
          const loaded = await loadSave(userId);
          if (loaded) {
            loaded.save.coins = Math.floor(loaded.save.coins)
              + excessBack;
            await storeSave(userId, loaded.save,
              `Excedente de escrow do projeto universal ${project.id}`);
          }
        }
        await notify(db, userId, 'reward', 'Projeto universal concluído',
          `${def ? def.name : project.kind} concluído; prestígio `
          + `+${gain} proporcional à sua contribuição.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - UNI28_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto universal ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto universal ${status === 'expired' ? 'expirou' : 'cancelado'}; `
          + `${refund.toLocaleString('pt-BR')} moedas voltaram `
          + `(${UNI28_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run(
      'UPDATE uni28_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${UNI28_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; prestígio proporcional concedido e excedente devolvido.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM uni28_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM uni28_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name
       FROM uni28_profiles p JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, universal28: view.universal28,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        mine: r.user_id === user.id })),
      cancelRule: UNI28_CANCEL_RULE_SERVER, limits: cfg };
  }
  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status,
      body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/universal28'
      || path === '/api/universal28/report'
      || path === '/api/universal28/decisions')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        universal28: view.universal28,
        decisions: view.universal28.history });
    }
    if (!user) {
      return { status: 401, body: { error: 'Faça login para continuar.' } };
    }
    if (path.startsWith('/api/admin/universal28/')) {
      if (user.role !== 'admin') {
        return { status: 403,
          body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/universal28/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['uni28_projects', 'uni28_contributions',
          'uni28_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          universal28: view.universal28, counts, settings: cfg });
      }
      throw autoError(404, 'Rota administrativa não encontrada.',
        'not_found');
    }
    if (method === 'GET' && path === '/api/universal28/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/universal28/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      await db.run(`UPDATE uni28_profiles SET ranking_opt_in = ?, updated_at = ?
        WHERE user_id = ?`, [rankingOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'universal28.privacy',
        `ranking=${rankingOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn,
        note: 'Sem opt-in, seu prestígio universal não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/universal28/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (UNI28_KINDS_SERVER[kind]
          ? UNI28_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!UNI28_KINDS_SERVER[kind]) {
        throw autoError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        UNI28_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey,
        fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM uni28_projects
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
        `Projeto universal do universo ${kind} (escrow)`) === null) {
        throw autoError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      const inserted = await db.run(`INSERT INTO uni28_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + UNI28_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO uni28_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await history('projeto',
        `${UNI28_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; `
        + 'cooperação entre jogadores reais (~zero hoje, declarado).',
        user.id);
      await audit(db, user.id, 'universal28.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get(
        'SELECT * FROM uni28_projects WHERE id = ?', [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get(
          'SELECT * FROM uni28_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/universal28\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get(
        'SELECT * FROM uni28_projects WHERE id = ?', [projectId]);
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
        await db.run('UPDATE uni28_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: `
          + `${UNI28_KINDS_SERVER[project.kind]?.name || project.kind}`,
          UNI28_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM uni28_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: UNI28_CANCEL_RULE_SERVER });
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
          await db.get('SELECT * FROM uni28_projects WHERE id = ?',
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
        `Contribuição ao projeto universal ${projectId} (escrow)`)
        === null) {
        throw autoError(422, 'Save fora dos limites após a operação.',
          'bad_save');
      }
      await db.run(`INSERT INTO uni28_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null,
        Date.now()]);
      await audit(db, user.id, 'universal28.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get(
          'SELECT * FROM uni28_projects WHERE id = ?', [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw autoError(404, 'Rota universal não encontrada.',
      'not_found');
  }
  async function handle({ method, path, body = {}, user }) {
    const isApi = path.startsWith('/api/universal28');
    const isAdmin = path.startsWith('/api/admin/universal28/');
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
        `SELECT * FROM uni28_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [userId]);
      for (const project of owned) {
        await settleProject(project, 'cancelled');
      }
      const mine = await db.all(
        `SELECT c.id, c.project_id, c.coins
         FROM uni28_contributions c
         JOIN uni28_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - UNI28_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM uni28_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow universal (exclusão de conta)');
        }
      }
      await db.run('DELETE FROM uni28_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
