// City Empire — Fase 25: camada regional/de rede (servidor
// autoritativo). Civilizações simuladas rotuladas administram regiões
// e redes nos MESMOS tetos do cliente no tick do mundo vivo
// (state.regions25 no world_state). Cooperação entre jogadores reais:
// projetos de rede regionais com escrow/idempotência/mutex, benefícios
// proporcionais, suspender/retomar/cancelar com regra declarada e
// comércio inter-regional entre jogadores (ofertas com recurso em
// escrow do save sincronizado, compra com moedas, taxa de 2% declarada
// como sink, conservação). ~Zero jogadores reais declarado; ranking
// só com opt-in; nada destrói progresso.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const REG25_KINDS_SERVER = {
  rede_energia_regional: { name: '⚡ Rede de energia regional', stageMin: 2, cap: 2, prestige: 16, goalCoins: 6000000, desc: 'Perdas −40% e reserva +50% na região.' },
  rede_mineracao_espacial: { name: '⛏️ Rede de mineração espacial', stageMin: 2, cap: 2, prestige: 18, goalCoins: 7000000, desc: 'Minerais raros com conservação.' },
  rede_comunicacao_avancada: { name: '📡 Rede de comunicação avançada', stageMin: 3, cap: 2, prestige: 20, goalCoins: 8000000, desc: 'Ciência e administração regional.' },
  corredor_transporte: { name: '🧭 Corredor de transporte interestelar', stageMin: 3, cap: 2, prestige: 22, goalCoins: 10000000, desc: 'Logística comercial regional.' },
  rede_logistica_habitats: { name: '🏝️ Rede logística de habitats', stageMin: 3, cap: 2, prestige: 22, goalCoins: 9000000, desc: 'Satisfação e ambiente dos habitats.' },
  rede_abastecimento_estrategico: { name: '📦 Rede de abastecimento estratégico', stageMin: 4, cap: 2, prestige: 28, goalCoins: 14000000, desc: 'Reserva estratégica reforçada.' },
};
export const REG25_REGIONS_SERVER = ['origem', 'corredor_comercial',
  'aglomerado_aurora', 'cinturao_forja', 'nebulosa_serena',
  'jardim_interestelar', 'vale_observatorio', 'oceano_mare_azul',
  'fronteira_sinal'];
export const REG25_RESOURCES_SERVER = ['minerais_raros',
  'materiais_avancados', 'construcao_espacial', 'energeticos',
  'componentes', 'biologicos', 'cientificos'];
export const REG25_STAGES_SERVER = [
  '🌍 Pré-pós-planetária', '🪐 Multiplanetária distribuída',
  '🏝️ Pós-planetária inicial', '🌌 Civilização pós-planetária',
  '🕸️ Interestelar distribuída', '♾️ Civilização ultraavançada',
  '🌠 Rede civilizacional pós-planetária',
].map((name, index) => ({ index, name }));
export const REG25_LIMITS_SERVER = { history: 200, projectDays: 30,
  adminFeePct: 10, tradeFeePct: 2 };
export const REG25_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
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

export function ensureRegions25State(state) {
  if (!state.regions25
    || typeof state.regions25 !== 'object') {
    state.regions25 = {};
  }
  const mg = state.regions25;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (mg._v25 === 1 && mg.civs
    && civs.every((c) => mg.civs[c.id])) return mg;
  mg.civs = mg.civs && typeof mg.civs === 'object' ? mg.civs : {};
  for (const civ of civs) {
    const raw = mg.civs[civ.id] && typeof mg.civs[civ.id] === 'object'
      ? mg.civs[civ.id] : {};
    mg.civs[civ.id] = {
      built: (Array.isArray(raw.built) ? raw.built : [])
        .filter((k) => REG25_KINDS_SERVER[k]).slice(0, 16),
      project: raw.project && REG25_KINDS_SERVER[raw.project.kind] ? {
        kind: raw.project.kind,
        stage: clamp(Math.floor(num(raw.project.stage, 1)), 1, 16),
        progressDays: clamp(num(raw.project.progressDays), 0, 200),
      } : null,
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
      regions: clamp(Math.floor(num(raw.regions)), 0, 9),
      reserve: clamp(Math.floor(num(raw.reserve)), 0, 200000),
    };
  }
  mg.history = (Array.isArray(mg.history) ? mg.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-REG25_LIMITS_SERVER.history);
  mg.counters = { simulatedCompleted: 0, simulatedStarted: 0,
    ...(mg.counters || {}) };
  for (const k of Object.keys(mg.counters)) {
    mg.counters[k] = Math.max(0, Math.floor(num(mg.counters[k])));
  }
  mg._v25 = 1;
  return mg;
}
function recordReg(mg, day, title, body) {
  mg.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (mg.history.length > REG25_LIMITS_SERVER.history) {
    mg.history.splice(0, mg.history.length - REG25_LIMITS_SERVER.history);
  }
}
// Tick mensal agregado e determinístico (chamado pelo tick do mundo):
// mesmas regras/tetos do jogador — gating por tecnologia/recursos,
// teto por estrutura, ritmo por automação; sem vantagem injusta.
export function tickRegions25(state, history) {
  const mg = ensureRegions25State(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return mg;
  for (const civ of state.civilizations || []) {
    const rec = mg.civs[civ.id];
    const tech = num(civ.technology, 40);
    const resources = num(civ.resources, 45);
    rec.regions = clamp(Math.max(rec.regions,
      Math.floor((tech - 30) / 14)), 0, 9);
    rec.reserve = clamp(rec.reserve + rec.regions * 120
      + rec.built.length * 80, 0, 200000);
    if (!rec.project) {
      const candidate = Object.entries(REG25_KINDS_SERVER)
        .find(([kind, def]) => tech >= 48 + def.stageMin * 7
          && resources >= 35
          && rec.built.filter((k) => k === kind).length < def.cap
          && hashSeed(`reg25:${civ.id}:${kind}:${Math.floor(day / 360)}`) < 0.5);
      if (candidate) {
        rec.project = { kind: candidate[0], stage: 1, progressDays: 0 };
        mg.counters.simulatedStarted += 1;
        recordReg(mg, day, `Rede regional simulada: ${civ.name}`,
          `${civ.name} (simulada) iniciou ${candidate[1].name} sob as `
          + 'mesmas regras e tetos do jogador.');
      }
      continue;
    }
    const def = REG25_KINDS_SERVER[rec.project.kind];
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
        recordReg(mg, day, `Concluída (simulada): ${civ.name}`,
          `${civ.name} (simulada) concluiu ${def.name}; prestígio `
          + `+${def.prestige} no legado simulado.`);
        if (Array.isArray(history)) {
          history.push({ day, category: 'projeto', region: null,
            civId: civ.id, title: `Rede regional: ${civ.name}`,
            body: `${civ.name} (simulada) concluiu ${def.name}.` });
        }
        rec.project = null;
      }
    }
  }
  return mg;
}
export function regions25View(state) {
  const mg = ensureRegions25State(state);
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Camada regional/de rede por regras: '
      + 'civilizações concorrentes são SIMULADAS e rotuladas, no '
      + 'mesmo catálogo/tetos/gating do jogador, sem vantagem '
      + 'injusta; ~zero jogadores reais. Construção colaborativa '
      + 'entre jogadores é autoritativa com escrow/idempotência, '
      + 'benefícios proporcionais e ranking só com opt-in.',
    kinds: REG25_KINDS_SERVER, regions: REG25_REGIONS_SERVER,
    cancelRule: REG25_CANCEL_RULE_SERVER,
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = mg.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        technology: Math.round(num(civ.technology, 40)),
        built: rec.built.map((k) => REG25_KINDS_SERVER[k].name),
        builtCount: rec.built.length,
        project: rec.project ? { kind: rec.project.kind,
          name: REG25_KINDS_SERVER[rec.project.kind].name,
          stage: rec.project.stage } : null,
        prestige: rec.prestige, regions: rec.regions,
        reserve: rec.reserve };
    }).sort((a, b) => b.builtCount - a.builtCount
      || b.prestige - a.prestige),
    history: [...mg.history].reverse().slice(0, 40),
    counters: { ...mg.counters },
    regulation: REG25_CANCEL_RULE_SERVER,
  };
}

const HONESTY_NOTE = 'Camada regional/de rede (Fase 25) '
  + 'por regras determinísticas no servidor: construção colaborativa '
  + 'com escrow/idempotência/mutex, benefícios (prestígio não '
  + 'comprável + excedente) proporcionais às contribuições, '
  + 'suspender/retomar/cancelar com regra declarada e ranking só '
  + 'com opt-in. Civilizações concorrentes são simuladas e '
  + 'rotuladas, no mesmo catálogo/tetos do jogador; hoje há ~zero '
  + 'jogadores reais. Nada destrói progresso.';
function regError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createRegions25Service(db, options = {}) {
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
      const rows = await db.all('SELECT key, value FROM reg25_settings');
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
      VALUES (?, ?, 'regions25', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'regions25', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw regError(409,
        'Sincronize sua cidade antes de participar da cooperação de redes regionais.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM reg25_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO reg25_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM reg25_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO reg25_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `reg25:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw regError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `reg25:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw regError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw regError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM reg25_contributions c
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
    const def = REG25_KINDS_SERVER[project.kind];
    return { id: project.id, kind: project.kind,
      kindName: def ? def.name : project.kind,
      title: project.title, regionId: project.region_id || 'origem',
      ownerId: project.owner_id,
      mine: project.owner_id === viewerId,
      goalCoins: Number(project.goal_coins), escrowCoins: escrow,
      progressPct: project.goal_coins > 0
        ? Math.min(100, Math.round(escrow / project.goal_coins * 100)) : 0,
      contributors: shares.length, shares,
      status: project.status, endsAt: project.ends_at,
      createdAt: project.created_at, completedAt: project.completed_at,
      cancelRule: REG25_CANCEL_RULE_SERVER,
      note: 'Escrow da cidade sincronizada; benefícios proporcionais '
        + 'às contribuições (shares); ' + REG25_CANCEL_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM reg25_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = REG25_KINDS_SERVER[project.kind];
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
        await db.run(`UPDATE reg25_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        if (excessBack > 0) {
          const loaded = await loadSave(userId);
          if (loaded) {
            loaded.save.coins = Math.floor(loaded.save.coins)
              + excessBack;
            await storeSave(userId, loaded.save,
              `Excedente de escrow da rede regional ${project.id}`);
          }
        }
        await notify(db, userId, 'reward', 'Rede regional concluída',
          `${def ? def.name : project.kind} concluída; prestígio `
          + `+${gain} proporcional à sua contribuição`
          + `${excessBack ? ` e excedente de 🪙 ${excessBack.toLocaleString('pt-BR')} devolvido` : ''}.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - REG25_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto de rede regional ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto de rede regional ${status === 'expired' ? 'expirou' : 'cancelado'}; ${refund.toLocaleString('pt-BR')} moedas voltaram (${REG25_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run('UPDATE reg25_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${REG25_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; monumento registrado no legado com '
          + 'financiadores e shares; prestígio proporcional concedido.'
        : 'Escrow liquidado com custo administrativo declarado.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM reg25_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
    const dueOffers = await db.all(
      `SELECT * FROM reg25_trade_offers WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const offer of dueOffers) {
      const loaded = await loadSave(offer.seller_id);
      if (loaded) {
        loaded.save.cosmos = loaded.save.cosmos || {};
        loaded.save.cosmos.resources = loaded.save.cosmos.resources || {};
        loaded.save.cosmos.resources[offer.resource] =
          (Number(loaded.save.cosmos.resources[offer.resource]) || 0)
          + Number(offer.qty);
        await storeSave(offer.seller_id, loaded.save,
          'Devolução de escrow de oferta expirada');
      }
      await db.run(`UPDATE reg25_trade_offers SET status = 'expired',
        completed_at = ? WHERE id = ?`, [Date.now(), offer.id]);
    }
  }
  function declaredStageOf(save) {
    const pp = save && save.postplanetary;
    const rg = save && save.regions25;
    return { stageIndex: pp && typeof pp === 'object'
        ? clamp(int(pp.stageIndex), 0, 6) : 0,
      built: rg && rg.counters ? clamp(int(rg.counters.networks), 0, 99) : 0,
      regions: rg && rg.administered
        ? clamp(Object.keys(rg.administered).length, 0, 9) : 0,
      prestige: rg ? clamp(int(rg.prestige), 0, 1e9) : 0 };
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM reg25_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, p.declared_stage, u.display_name
       FROM reg25_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    const declared = loaded ? declaredStageOf(loaded.save)
      : { stageIndex: 0, score: 0 };
    if (loaded && Number(profile.declared_stage) !== declared.stageIndex) {
      await db.run(`UPDATE reg25_profiles SET declared_stage = ?, updated_at = ?
        WHERE user_id = ?`, [declared.stageIndex, Date.now(), user.id]);
    }
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        shareOptIn: !!profile.share_opt_in,
        declaredStage: declared.stageIndex,
        declaredStageName: REG25_STAGES_SERVER[declared.stageIndex].name,
        declaredBuilt: declared.built,
        declaredRegions: declared.regions,
        declaredPrestige: declared.prestige,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, regions25: view.regions25,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        stageIndex: Number(r.declared_stage) || 0,
        stage: REG25_STAGES_SERVER[clamp(int(r.declared_stage), 0, 6)].name,
        mine: r.user_id === user.id })),
      tradeOffers: (await db.all(
        `SELECT o.*, u.display_name FROM reg25_trade_offers o
         LEFT JOIN users u ON u.id = o.seller_id
         WHERE o.status = 'open' ORDER BY o.id DESC LIMIT 30`))
        .map((o) => ({ id: o.id, sellerId: o.seller_id,
          sellerName: o.display_name, mine: o.seller_id === user.id,
          regionId: o.region_id, resource: o.resource,
          qty: Number(o.qty), priceCoins: Number(o.price_coins),
          status: o.status, feePct: REG25_LIMITS_SERVER.tradeFeePct })),
      cancelRule: REG25_CANCEL_RULE_SERVER, limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/regions25'
        || path === '/api/regions25/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        regions25: view.regions25 });
    }
    const civMatch = path.match(
      /^\/api\/regions25\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.regions25.civilizations
        .find((c) => c.id === civMatch[1]);
      if (!civ) throw regError(404, 'Civilização não encontrada.', 'civ_not_found');
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        history: view.regions25.history });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/regions25/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/regions25/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['reg25_projects', 'reg25_contributions',
          'reg25_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          civilizations: view.regions25.civilizations.map((c) => ({
            id: c.id, builtCount: c.builtCount,
            prestige: c.prestige, project: c.project })),
          counters: view.regions25.counters, counts, settings: cfg });
      }
      throw regError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/regions25/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/regions25/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      const shareOptIn = body.shareOptIn ? 1 : 0;
      await db.run(`UPDATE reg25_profiles SET ranking_opt_in = ?, share_opt_in = ?,
        updated_at = ? WHERE user_id = ?`,
      [rankingOptIn, shareOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'regions25.privacy',
        `ranking=${rankingOptIn} share=${shareOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn, shareOptIn: !!shareOptIn,
        note: 'Sem opt-in, seu prestígio/estágio não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/regions25/projects') {
      const kind = cleanText(body.kind, 40);
      const regionId = REG25_REGIONS_SERVER.includes(body.regionId)
        ? body.regionId : 'origem';
      const title = cleanText(body.title, 80)
        || (REG25_KINDS_SERVER[kind]
          ? REG25_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!REG25_KINDS_SERVER[kind]) {
        throw regError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        REG25_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins, regionId });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM reg25_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw regError(409, 'Limite de projetos abertos atingido.', 'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw regError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto de rede regional ${kind} (escrow)`) === null) {
        throw regError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO reg25_projects
        (owner_id, kind, title, region_id, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, regionId, goalCoins,
        Date.now() + REG25_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO reg25_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await history('projeto',
        `${REG25_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; cooperação entre jogadores reais (~zero hoje, declarado).`,
        user.id);
      await audit(db, user.id, 'regions25.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get('SELECT * FROM reg25_projects WHERE id = ?',
        [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get('SELECT * FROM reg25_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/regions25\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get('SELECT * FROM reg25_projects WHERE id = ?',
        [projectId]);
      if (!project) throw regError(404, 'Projeto não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (action === 'suspend' || action === 'resume') {
        if (project.owner_id !== user.id) {
          throw regError(403, 'Só o dono administra o projeto.',
            'forbidden');
        }
        if (action === 'suspend' && project.status !== 'open') {
          throw regError(409, 'Só suspende projeto aberto.', 'closed');
        }
        if (action === 'resume' && project.status !== 'suspended') {
          throw regError(409, 'Projeto não está suspenso.', 'closed');
        }
        await db.run('UPDATE reg25_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: ${REG25_KINDS_SERVER[project.kind]?.name || project.kind}`,
          REG25_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM reg25_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: REG25_CANCEL_RULE_SERVER });
      }
      if (project.status === 'suspended') {
        throw regError(409,
          'Projeto suspenso: contribuições pausadas até retomar.',
          'suspended');
      }
      if (project.status !== 'open') {
        throw regError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw regError(403, 'Só o dono cancela o projeto.', 'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM reg25_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw regError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto de rede regional ${projectId} (escrow)`) === null) {
        throw regError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO reg25_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await audit(db, user.id, 'regions25.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get('SELECT * FROM reg25_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }

    // ----- comércio inter-regional entre jogadores (escrow) -----
    if (method === 'POST' && path === '/api/regions25/trade') {
      const resource = cleanText(body.resource, 40);
      if (!REG25_RESOURCES_SERVER.includes(resource)) {
        throw regError(400, 'Recurso desconhecido.', 'bad_resource');
      }
      const qty = clamp(num(body.qty), 1, 5000);
      const priceCoins = clamp(int(body.priceCoins), 1000, 40000000);
      const regionId = REG25_REGIONS_SERVER.includes(body.regionId)
        ? body.regionId : 'origem';
      const fingerprint = JSON.stringify({ resource, qty, priceCoins, regionId });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const loaded = await requireSave(user.id);
      const stock = loaded.save.cosmos && loaded.save.cosmos.resources
        ? Number(loaded.save.cosmos.resources[resource]) || 0 : 0;
      if (stock < qty) {
        throw regError(409, 'Recurso insuficiente na cidade sincronizada.', 'insufficient_resource');
      }
      loaded.save.cosmos.resources[resource] = stock - qty;
      if (await storeSave(user.id, loaded.save,
        `Oferta comercial inter-regional ${resource} (escrow)`) === null) {
        throw regError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO reg25_trade_offers
        (seller_id, region_id, resource, qty, price_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, regionId, resource, qty, priceCoins,
        Date.now() + 30 * 24 * 3600 * 1000, Date.now()]);
      await history('comercio', `Oferta inter-regional: ${resource}`,
        `${qty} de ${resource} por 🪙 ${priceCoins.toLocaleString('pt-BR')} (escrow; taxa de ${REG25_LIMITS_SERVER.tradeFeePct}% na venda).`,
        user.id);
      await audit(db, user.id, 'regions25.trade.create',
        `${resource} x${qty} 🪙${priceCoins}`);
      const payload = { ok: true, offer: { id: inserted.lastInsertRowid,
        sellerId: user.id, mine: true, regionId, resource, qty,
        priceCoins, status: 'open',
        feePct: REG25_LIMITS_SERVER.tradeFeePct } };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const tradeMatch = path.match(
      /^\/api\/regions25\/trade\/(\d+)\/(buy|cancel)$/);
    if (method === 'POST' && tradeMatch) {
      const offerId = int(tradeMatch[1]);
      const action = tradeMatch[2];
      const offer = await db.get(
        'SELECT * FROM reg25_trade_offers WHERE id = ?', [offerId]);
      if (!offer) throw regError(404, 'Oferta não encontrada.', 'not_found');
      if (action === 'buy') {
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ offerId, action: 'buy' }));
        if (replay) return { status: 200, body: replay };
      }
      if (offer.status !== 'open') {
        throw regError(409, 'Oferta já encerrada.', 'closed');
      }
      if (action === 'cancel') {
        if (offer.seller_id !== user.id) {
          throw regError(403, 'Só o vendedor cancela a oferta.', 'forbidden');
        }
        const loaded = await requireSave(user.id);
        loaded.save.cosmos = loaded.save.cosmos || {};
        loaded.save.cosmos.resources = loaded.save.cosmos.resources || {};
        loaded.save.cosmos.resources[offer.resource] =
          (Number(loaded.save.cosmos.resources[offer.resource]) || 0)
          + Number(offer.qty);
        await storeSave(user.id, loaded.save,
          'Devolução de escrow de oferta comercial');
        await db.run(`UPDATE reg25_trade_offers SET status = 'cancelled',
          completed_at = ? WHERE id = ?`, [Date.now(), offerId]);
        return ok({ offer: { id: offerId, status: 'cancelled' } });
      }
      if (offer.seller_id === user.id) {
        throw regError(409, 'Você não compra a própria oferta.', 'self_trade');
      }
      const price = Number(offer.price_coins);
      const buyer = await requireSave(user.id);
      if (Math.floor(buyer.save.coins) < price) {
        throw regError(409, 'Moedas insuficientes na cidade sincronizada.', 'insufficient_coins');
      }
      buyer.save.coins = Math.floor(buyer.save.coins) - price;
      buyer.save.cosmos = buyer.save.cosmos || {};
      buyer.save.cosmos.resources = buyer.save.cosmos.resources || {};
      buyer.save.cosmos.resources[offer.resource] =
        (Number(buyer.save.cosmos.resources[offer.resource]) || 0)
        + Number(offer.qty);
      if (await storeSave(user.id, buyer.save,
        `Compra inter-regional ${offer.resource}`) === null) {
        throw regError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const fee = Math.floor(price * REG25_LIMITS_SERVER.tradeFeePct / 100);
      const seller = await loadSave(offer.seller_id);
      if (seller) {
        seller.save.coins = Math.floor(seller.save.coins) + price - fee;
        await storeSave(offer.seller_id, seller.save,
          `Venda inter-regional ${offer.resource} (taxa ${REG25_LIMITS_SERVER.tradeFeePct}%)`);
      }
      await db.run(`UPDATE reg25_trade_offers SET status = 'completed',
        buyer_id = ?, completed_at = ? WHERE id = ?`,
      [user.id, Date.now(), offerId]);
      await history('comercio', `Venda inter-regional: ${offer.resource}`,
        `${offer.qty} de ${offer.resource} por 🪙 ${price.toLocaleString('pt-BR')}; taxa de 🪙 ${fee.toLocaleString('pt-BR')} (${REG25_LIMITS_SERVER.tradeFeePct}%, sink declarado); recurso conservado.`,
        user.id);
      await audit(db, user.id, 'regions25.trade.buy',
        `${offerId} 🪙${price} taxa ${fee}`);
      const payload = { ok: true, offer: { id: offerId,
        status: 'completed', resource: offer.resource,
        qty: Number(offer.qty), priceCoins: price, fee } };
      await idemStore(user.id, body.idempotencyKey,
        JSON.stringify({ offerId, action: 'buy' }), payload);
      return { status: 200, body: payload };
    }
    throw regError(404, 'Rota de redes regionais não encontrada.', 'not_found');
  }

  async function handle({ method, path, body = {}, user }) {
    const isPost = path.startsWith('/api/regions25');
    const isAdmin = path.startsWith('/api/admin/regions25/');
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
        `SELECT * FROM reg25_projects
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
         FROM reg25_contributions c
         JOIN reg25_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - REG25_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM reg25_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow de redes regionais (exclusão de conta)');
        }
      }
      const myOffers = await db.all(
        `SELECT * FROM reg25_trade_offers
         WHERE seller_id = ? AND status = 'open'`, [userId]);
      for (const offer of myOffers) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.cosmos = loaded.save.cosmos || {};
          loaded.save.cosmos.resources = loaded.save.cosmos.resources || {};
          loaded.save.cosmos.resources[offer.resource] =
            (Number(loaded.save.cosmos.resources[offer.resource]) || 0)
            + Number(offer.qty);
          await storeSave(userId, loaded.save,
            'Devolução de escrow comercial (exclusão de conta)');
        }
        await db.run(`UPDATE reg25_trade_offers SET status = 'cancelled',
          completed_at = ? WHERE id = ?`, [Date.now(), offer.id]);
      }
      await db.run('DELETE FROM reg25_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
