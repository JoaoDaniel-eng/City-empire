// City Empire — Fase 22: megaconstruções cósmicas e escala
// astronômica (servidor autoritativo). O estado compartilhado vive no
// world_state (campo aditivo state.megastructures22, migração na
// leitura): as 6 civilizações simuladas rotuladas progridem no MESMO
// catálogo/tetos do cliente (gating por tecnologia/recursos reais do
// mundo, sem vantagem injusta) no tick preguiçoso existente.
// Construção colaborativa entre jogadores reais (8 estruturas de
// escala astronômica fictícias) vive nas tabelas mega22_* (schema v18
// aditivo):
//  - escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (padrão das Fases 11–21);
//  - contribuições individuais, metas coletivas, financiamento,
//    suspender/retomar/cancelar com regra declarada, distribuição de
//    benefícios (prestígio + excedente de escrow) proporcional e
//    transparente às contribuições, participação administrativa do
//    dono e histórico/legado com financiadores;
//  - prestígio não comprável; expiração/cancelamento devolve 90% do
//    escrow (10% administrativo declarado); cleanup de conta liquida
//    projetos próprios e devolve contribuições em projetos alheios;
//  - ranking só com opt-in; estágio/estruturas declarados são lidos
//    do save sincronizado, nunca de alegação do cliente;
//  - ~zero jogadores reais declarado; nada destrói progresso.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const MEGA22_KINDS_SERVER = {
  enxame_coletores: { name: '☀️ Enxame de coletores solares', stageMin: 2, cap: 3, prestige: 18, goalCoins: 8000000, desc: 'Coleta solar em enxame coordenado (ficção).' },
  rede_estacoes: { name: '🛰️ Rede de estações cósmicas', stageMin: 2, cap: 3, prestige: 20, goalCoins: 10000000, desc: 'Estações de apoio, porto e comunicação.' },
  plataforma_pesquisa_cosmica: { name: '🔭 Plataforma de pesquisa cósmica', stageMin: 3, cap: 2, prestige: 26, goalCoins: 16000000, desc: 'Observação e experimentos de fronteira.' },
  complexo_industrial_orbital: { name: '🏭 Complexo industrial orbital gigante', stageMin: 3, cap: 2, prestige: 28, goalCoins: 20000000, desc: 'Indústria pesada em escala orbital.' },
  habitat_gigantesco: { name: '🏝️ Habitat gigantesco', stageMin: 3, cap: 2, prestige: 34, goalCoins: 24000000, desc: 'Cidade-habitat administrável.' },
  anel_habitacional: { name: '💫 Anel habitacional interestelar', stageMin: 4, cap: 1, prestige: 48, goalCoins: 36000000, desc: 'Anel habitável de escala civilizacional.' },
  centro_energetico_estelar: { name: '🌟 Centro energético estelar', stageMin: 4, cap: 2, prestige: 52, goalCoins: 40000000, desc: 'Coleta/conversão/distribuição estelar fictícia.' },
  esfera_coleta_energetica: { name: '♾️ Esfera de coleta energética', stageMin: 5, cap: 1, prestige: 80, goalCoins: 80000000, desc: 'Esfera parcial de coleta em torno da estrela (ficção).' },
};
export const MEGA22_STAGES_SERVER = [
  '🌍 Pré-pós-planetária', '🪐 Multiplanetária distribuída',
  '🏝️ Pós-planetária inicial', '🌌 Civilização pós-planetária',
  '🕸️ Interestelar distribuída', '♾️ Civilização ultraavançada',
  '🌠 Rede civilizacional pós-planetária',
].map((name, index) => ({ index, name }));
export const MEGA22_LIMITS_SERVER = { history: 200, projectDays: 30,
  adminFeePct: 10 };
export const MEGA22_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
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

export function ensureMegastructuresState(state) {
  if (!state.megastructures22
    || typeof state.megastructures22 !== 'object') {
    state.megastructures22 = {};
  }
  const mg = state.megastructures22;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (mg._v22 === 1 && mg.civs
    && civs.every((c) => mg.civs[c.id])) return mg;
  mg.civs = mg.civs && typeof mg.civs === 'object' ? mg.civs : {};
  for (const civ of civs) {
    const raw = mg.civs[civ.id] && typeof mg.civs[civ.id] === 'object'
      ? mg.civs[civ.id] : {};
    mg.civs[civ.id] = {
      built: (Array.isArray(raw.built) ? raw.built : [])
        .filter((k) => MEGA22_KINDS_SERVER[k]).slice(0, 16),
      project: raw.project && MEGA22_KINDS_SERVER[raw.project.kind] ? {
        kind: raw.project.kind,
        stage: clamp(Math.floor(num(raw.project.stage, 1)), 1, 16),
        progressDays: clamp(num(raw.project.progressDays), 0, 200),
      } : null,
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
    };
  }
  mg.history = (Array.isArray(mg.history) ? mg.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-MEGA22_LIMITS_SERVER.history);
  mg.counters = { simulatedCompleted: 0, simulatedStarted: 0,
    ...(mg.counters || {}) };
  for (const k of Object.keys(mg.counters)) {
    mg.counters[k] = Math.max(0, Math.floor(num(mg.counters[k])));
  }
  mg._v22 = 1;
  return mg;
}
function recordMega(mg, day, title, body) {
  mg.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (mg.history.length > MEGA22_LIMITS_SERVER.history) {
    mg.history.splice(0, mg.history.length - MEGA22_LIMITS_SERVER.history);
  }
}
// Tick mensal agregado e determinístico (chamado pelo tick do mundo):
// mesmas regras/tetos do jogador — gating por tecnologia/recursos,
// teto por estrutura, ritmo por automação; sem vantagem injusta.
export function tickMegastructures(state, history) {
  const mg = ensureMegastructuresState(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return mg;
  for (const civ of state.civilizations || []) {
    const rec = mg.civs[civ.id];
    const tech = num(civ.technology, 40);
    const resources = num(civ.resources, 45);
    if (!rec.project) {
      const candidate = Object.entries(MEGA22_KINDS_SERVER)
        .find(([kind, def]) => tech >= 48 + def.stageMin * 7
          && resources >= 35
          && rec.built.filter((k) => k === kind).length < def.cap
          && hashSeed(`mega22:${civ.id}:${kind}:${Math.floor(day / 360)}`) < 0.5);
      if (candidate) {
        rec.project = { kind: candidate[0], stage: 1, progressDays: 0 };
        mg.counters.simulatedStarted += 1;
        recordMega(mg, day, `Megaconstrução simulada: ${civ.name}`,
          `${civ.name} (simulada) iniciou ${candidate[1].name} sob as `
          + 'mesmas regras e tetos do jogador.');
      }
      continue;
    }
    const def = MEGA22_KINDS_SERVER[rec.project.kind];
    if (tech < 48 + def.stageMin * 7 || resources < 25) continue;
    rec.project.progressDays += 30;
    const stageDays = 45 + def.stageMin * 8;
    const stages = 6 + def.stageMin * 2;
    while (rec.project && rec.project.progressDays >= stageDays) {
      rec.project.progressDays -= stageDays;
      rec.project.stage += 1;
      if (rec.project.stage > stages) {
        rec.built.push(rec.project.kind);
        rec.prestige += def.prestige;
        mg.counters.simulatedCompleted += 1;
        recordMega(mg, day, `Concluída (simulada): ${civ.name}`,
          `${civ.name} (simulada) concluiu ${def.name}; prestígio `
          + `+${def.prestige} no legado simulado.`);
        if (Array.isArray(history)) {
          history.push({ day, category: 'projeto', region: null,
            civId: civ.id, title: `Megaconstrução: ${civ.name}`,
            body: `${civ.name} (simulada) concluiu ${def.name}.` });
        }
        rec.project = null;
      }
    }
  }
  return mg;
}
export function megastructuresView(state) {
  const mg = ensureMegastructuresState(state);
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Megaconstruções cósmicas/escala astronômica por regras: '
      + 'civilizações concorrentes são SIMULADAS e rotuladas, no '
      + 'mesmo catálogo/tetos/gating do jogador, sem vantagem '
      + 'injusta; ~zero jogadores reais. Construção colaborativa '
      + 'entre jogadores é autoritativa com escrow/idempotência, '
      + 'benefícios proporcionais e ranking só com opt-in.',
    kinds: MEGA22_KINDS_SERVER,
    cancelRule: MEGA22_CANCEL_RULE_SERVER,
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = mg.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        technology: Math.round(num(civ.technology, 40)),
        built: rec.built.map((k) => MEGA22_KINDS_SERVER[k].name),
        builtCount: rec.built.length,
        project: rec.project ? { kind: rec.project.kind,
          name: MEGA22_KINDS_SERVER[rec.project.kind].name,
          stage: rec.project.stage } : null,
        prestige: rec.prestige };
    }).sort((a, b) => b.builtCount - a.builtCount
      || b.prestige - a.prestige),
    history: [...mg.history].reverse().slice(0, 40),
    counters: { ...mg.counters },
    regulation: MEGA22_CANCEL_RULE_SERVER,
  };
}

const HONESTY_NOTE = 'Megaconstruções cósmicas/escala astronômica '
  + 'por regras determinísticas no servidor: construção colaborativa '
  + 'com escrow/idempotência/mutex, benefícios (prestígio não '
  + 'comprável + excedente) proporcionais às contribuições, '
  + 'suspender/retomar/cancelar com regra declarada e ranking só '
  + 'com opt-in. Civilizações concorrentes são simuladas e '
  + 'rotuladas, no mesmo catálogo/tetos do jogador; hoje há ~zero '
  + 'jogadores reais. Nada destrói progresso.';
function megaError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createMegastructuresService(db, options = {}) {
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
      const rows = await db.all('SELECT key, value FROM mega22_settings');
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
      VALUES (?, ?, 'megastructures', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'megastructures', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw megaError(409,
        'Sincronize sua cidade antes de participar da cooperação de megaconstruções cósmicas.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM mega22_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO mega22_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM mega22_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO mega22_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `mega22:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw megaError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `mega22:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw megaError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw megaError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM mega22_contributions c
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
    const def = MEGA22_KINDS_SERVER[project.kind];
    return { id: project.id, kind: project.kind,
      kindName: def ? def.name : project.kind,
      title: project.title, ownerId: project.owner_id,
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), escrowCoins: escrow,
      progressPct: project.goal_coins > 0
        ? Math.min(100, Math.round(escrow / project.goal_coins * 100)) : 0,
      contributors: shares.length, shares,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      cancelRule: MEGA22_CANCEL_RULE_SERVER,
      note: 'Escrow da cidade sincronizada; benefícios proporcionais '
        + 'às contribuições (shares); ' + MEGA22_CANCEL_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM mega22_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = MEGA22_KINDS_SERVER[project.kind];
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
        await db.run(`UPDATE mega22_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        if (excessBack > 0) {
          const loaded = await loadSave(userId);
          if (loaded) {
            loaded.save.coins = Math.floor(loaded.save.coins)
              + excessBack;
            await storeSave(userId, loaded.save,
              `Excedente de escrow da megaconstrução ${project.id}`);
          }
        }
        await notify(db, userId, 'reward', 'Megaconstrução concluída',
          `${def ? def.name : project.kind} concluída; prestígio `
          + `+${gain} proporcional à sua contribuição`
          + `${excessBack ? ` e excedente de 🪙 ${excessBack.toLocaleString('pt-BR')} devolvido` : ''}.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - MEGA22_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto de megaconstrução cósmica ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto de megaconstrução cósmica ${status === 'expired' ? 'expirou' : 'cancelado'}; ${refund.toLocaleString('pt-BR')} moedas voltaram (${MEGA22_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run('UPDATE mega22_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${MEGA22_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; monumento registrado no legado com '
          + 'financiadores e shares; prestígio proporcional concedido.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM mega22_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  function declaredStageOf(save) {
    const pp = save && save.postplanetary;
    const mg = save && save.megastructures22;
    return { stageIndex: pp && typeof pp === 'object'
        ? clamp(int(pp.stageIndex), 0, 6) : 0,
      built: mg && mg.counters ? clamp(int(mg.counters.completed), 0, 99) : 0,
      prestige: mg ? clamp(int(mg.prestige), 0, 1e9) : 0 };
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM mega22_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, p.declared_stage, u.display_name
       FROM mega22_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    const declared = loaded ? declaredStageOf(loaded.save)
      : { stageIndex: 0, score: 0 };
    if (loaded && Number(profile.declared_stage) !== declared.stageIndex) {
      await db.run(`UPDATE mega22_profiles SET declared_stage = ?, updated_at = ?
        WHERE user_id = ?`, [declared.stageIndex, Date.now(), user.id]);
    }
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        shareOptIn: !!profile.share_opt_in,
        declaredStage: declared.stageIndex,
        declaredStageName: MEGA22_STAGES_SERVER[declared.stageIndex].name,
        declaredBuilt: declared.built,
        declaredPrestige: declared.prestige,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, megastructures: view.megastructures,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        stageIndex: Number(r.declared_stage) || 0,
        stage: MEGA22_STAGES_SERVER[clamp(int(r.declared_stage), 0, 6)].name,
        mine: r.user_id === user.id })),
      cancelRule: MEGA22_CANCEL_RULE_SERVER, limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/megastructures'
        || path === '/api/megastructures/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        megastructures: view.megastructures });
    }
    const civMatch = path.match(
      /^\/api\/megastructures\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.megastructures.civilizations
        .find((c) => c.id === civMatch[1]);
      if (!civ) throw megaError(404, 'Civilização não encontrada.', 'civ_not_found');
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        history: view.megastructures.history });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/megastructures/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/megastructures/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['mega22_projects', 'mega22_contributions',
          'mega22_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          civilizations: view.megastructures.civilizations.map((c) => ({
            id: c.id, builtCount: c.builtCount,
            prestige: c.prestige, project: c.project })),
          counters: view.megastructures.counters, counts, settings: cfg });
      }
      throw megaError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/megastructures/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/megastructures/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      const shareOptIn = body.shareOptIn ? 1 : 0;
      await db.run(`UPDATE mega22_profiles SET ranking_opt_in = ?, share_opt_in = ?,
        updated_at = ? WHERE user_id = ?`,
      [rankingOptIn, shareOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'megastructures.privacy',
        `ranking=${rankingOptIn} share=${shareOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn, shareOptIn: !!shareOptIn,
        note: 'Sem opt-in, seu prestígio/estágio não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/megastructures/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (MEGA22_KINDS_SERVER[kind]
          ? MEGA22_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!MEGA22_KINDS_SERVER[kind]) {
        throw megaError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        MEGA22_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM mega22_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw megaError(409, 'Limite de projetos abertos atingido.', 'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw megaError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto de megaconstrução cósmica ${kind} (escrow)`) === null) {
        throw megaError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO mega22_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + MEGA22_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO mega22_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await history('projeto',
        `${MEGA22_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; cooperação entre jogadores reais (~zero hoje, declarado).`,
        user.id);
      await audit(db, user.id, 'megastructures.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get('SELECT * FROM mega22_projects WHERE id = ?',
        [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get('SELECT * FROM mega22_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/megastructures\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get('SELECT * FROM mega22_projects WHERE id = ?',
        [projectId]);
      if (!project) throw megaError(404, 'Projeto não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (action === 'suspend' || action === 'resume') {
        if (project.owner_id !== user.id) {
          throw megaError(403, 'Só o dono administra o projeto.',
            'forbidden');
        }
        if (action === 'suspend' && project.status !== 'open') {
          throw megaError(409, 'Só suspende projeto aberto.', 'closed');
        }
        if (action === 'resume' && project.status !== 'suspended') {
          throw megaError(409, 'Projeto não está suspenso.', 'closed');
        }
        await db.run('UPDATE mega22_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: ${MEGA22_KINDS_SERVER[project.kind]?.name || project.kind}`,
          MEGA22_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM mega22_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: MEGA22_CANCEL_RULE_SERVER });
      }
      if (project.status === 'suspended') {
        throw megaError(409,
          'Projeto suspenso: contribuições pausadas até retomar.',
          'suspended');
      }
      if (project.status !== 'open') {
        throw megaError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw megaError(403, 'Só o dono cancela o projeto.', 'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM mega22_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw megaError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto de megaconstrução cósmica ${projectId} (escrow)`) === null) {
        throw megaError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO mega22_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await audit(db, user.id, 'megastructures.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get('SELECT * FROM mega22_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw megaError(404, 'Rota de megaconstruções cósmicas não encontrada.', 'not_found');
  }

  async function handle({ method, path, body = {}, user }) {
    const isPost = path.startsWith('/api/megastructures');
    const isAdmin = path.startsWith('/api/admin/megastructures/');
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
      const owned = await db.all(
        `SELECT * FROM mega22_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`,
        [userId]);
      for (const project of owned) {
        await settleProject(project, 'cancelled');
      }
      // Contribuições em projetos alheios abertos/suspensos: devolve
      // 90% ao save (antes da exclusão) e retira a contribuição, sem
      // prender escrow de ninguém.
      const mine = await db.all(
        `SELECT c.id, c.project_id, c.coins
         FROM mega22_contributions c
         JOIN mega22_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - MEGA22_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM mega22_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow de megaconstruções (exclusão de conta)');
        }
      }
      await db.run('DELETE FROM mega22_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
