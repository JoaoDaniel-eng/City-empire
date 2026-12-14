// City Empire — Fase 20: expansão cósmica integrada (servidor
// autoritativo). O estado compartilhado das regiões vive no world_state
// (campo aditivo state.expansion20, migração na leitura): interesse das
// 6 civilizações simuladas rotuladas por região, expedições simuladas
// agregadas e história — evoluindo no tick preguiçoso existente.
// Cartografia compartilhada, privacidade/opt-in e competição regulada
// entre jogadores reais vivem nas tabelas exp_* (schema v16 aditivo):
//  - privacidade padrão: mapa só aparece p/ outros com opt-in do dono;
//  - reivindicação/janela/mediação/administração compartilhada com
//    escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (padrão das Fases 11–19);
//  - competição regulada: fatias com teto, rival simulada sempre mantém
//    fatia, ninguém perde colônia/descoberta/progresso; expiração/
//    cancelamento devolve 90% do escrow (10% = custo administrativo
//    declarado); conclusão concede prestígio não comprável;
//  - ~zero jogadores reais declarado; regiões/sistemas são ficção.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const EXP_REGIONS_SERVER = [
  { id: 'corredor_comercial', name: '⚓ Corredor Comercial',
    kind: 'região interestelar', systemId: 'porto_corredor',
    distance: 66, resource: 'materiais_avancados', x: 18, y: 48,
    traits: 'Passagem natural entre rotas longas.',
    opportunities: 'Comércio e passageiros interestelares.',
    limitations: 'Concorrência alta; gargalos sem hub logístico.' },
  { id: 'aglomerado_aurora', name: '🌅 Aglomerado Aurora',
    kind: 'aglomerado estelar', systemId: 'aurora_prime',
    distance: 72, resource: 'energeticos', x: 82, y: 44,
    traits: 'Estrelas jovens e brilhantes.',
    opportunities: 'Recursos energéticos.',
    limitations: 'Manutenção de hubs +20% (radiação declarada).' },
  { id: 'cinturao_forja', name: '🔥 Cinturão da Forja',
    kind: 'região de recursos raros', systemId: 'forja_distante',
    distance: 78, resource: 'minerais_raros', x: 12, y: 70,
    traits: 'Asteroides metálicos densos.',
    opportunities: 'Minerais raros.',
    limitations: 'Habitabilidade baixa.' },
  { id: 'nebulosa_serena', name: '🌫️ Nebulosa Serena',
    kind: 'nebulosa', systemId: 'serena_profunda',
    distance: 84, resource: 'cientificos', x: 88, y: 66,
    traits: 'Berçários estelares calmos.',
    opportunities: 'Ciência e descobertas biológicas.',
    limitations: 'Rotas 30% mais lentas (declarado).' },
  { id: 'jardim_interestelar', name: '🌺 Jardim Interestelar',
    kind: 'condições especiais', systemId: 'jardim_orbital',
    distance: 88, resource: 'biologicos', x: 34, y: 86,
    traits: 'Ecossistemas artificiais estáveis.',
    opportunities: 'Biológicos e turismo espacial.',
    limitations: 'Proteção ambiental limita rotas de recursos.' },
  { id: 'vale_observatorio', name: '🔭 Vale do Observatório',
    kind: 'interesse científico', systemId: 'observatorio_longe',
    distance: 90, resource: 'cientificos', x: 66, y: 86,
    traits: 'Escuridão profunda p/ astronomia.',
    opportunities: 'Ciência de fronteira.',
    limitations: 'Economia fraca.' },
  { id: 'oceano_mare_azul', name: '🌊 Oceano Maré Azul',
    kind: 'sistema habitável', systemId: 'mare_azul',
    distance: 96, resource: 'biologicos', x: 50, y: 94,
    traits: 'Mundo oceânico habitável.',
    opportunities: 'População, turismo e biológicos.',
    limitations: 'Logística de superfície cara.' },
  { id: 'fronteira_sinal', name: '📡 Fronteira do Sinal',
    kind: 'sistema desconhecido', systemId: 'sinal_sem_nome',
    distance: 110, resource: 'componentes', x: 50, y: 4,
    traits: 'Sinal regular não explicado (ficção).',
    opportunities: 'Descobertas únicas.',
    limitations: 'Exige classificação cósmica.' },
];
export const expRegionServer = (id) => EXP_REGIONS_SERVER
  .find((r) => r.id === id) || null;
export const EXP_CLAIM_MODES_SERVER = {
  reivindicacao: '📜 Reivindicação registrada',
  janela: '🪟 Janela de exploração',
  mediacao: '⚖️ Mediação',
  compartilhada: '🤝 Administração compartilhada',
};
export const EXP_LIMITS_SERVER = { history: 200, claimDays: 7,
  adminFeePct: 10, rivalMinShare: 25 };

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

export function ensureExpansionState(state) {
  if (!state.expansion20 || typeof state.expansion20 !== 'object') {
    state.expansion20 = {};
  }
  const ex = state.expansion20;
  // Caminho rápido (tick diário do mundo): estado já normalizado.
  if (ex._v20 === 1 && ex.regions
    && EXP_REGIONS_SERVER.every((d) => ex.regions[d.id]
      && ex.regions[d.id].interest)) return ex;
  ex.regions = ex.regions && typeof ex.regions === 'object' ? ex.regions : {};
  const civs = Array.isArray(state.civilizations) ? state.civilizations : [];
  for (const def of EXP_REGIONS_SERVER) {
    const raw = ex.regions[def.id] && typeof ex.regions[def.id] === 'object'
      ? ex.regions[def.id] : {};
    const interest = {};
    for (const civ of civs) {
      interest[civ.id] = round2(clamp(
        num(raw.interest && raw.interest[civ.id],
          25 + hashSeed(`${def.id}:${civ.id}`) * 45), 0, 100));
    }
    ex.regions[def.id] = {
      interest,
      knowledge: round2(clamp(num(raw.knowledge,
        10 + hashSeed(`know:${def.id}`) * 25), 0, 100)),
      simulatedExpeditions: Math.max(0,
        Math.floor(num(raw.simulatedExpeditions))),
      discoveries: Math.max(0, Math.floor(num(raw.discoveries))),
    };
  }
  ex.history = (Array.isArray(ex.history) ? ex.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-EXP_LIMITS_SERVER.history);
  ex.counters = { simulatedExpeditions: 0, discoveries: 0,
    ...(ex.counters || {}) };
  for (const k of Object.keys(ex.counters)) {
    ex.counters[k] = Math.max(0, Math.floor(num(ex.counters[k])));
  }
  ex.lastExpeditionDay = Math.floor(num(ex.lastExpeditionDay, -1000));
  return ex;
}
function recordExp(ex, day, title, body) {
  ex.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (ex.history.length > EXP_LIMITS_SERVER.history) {
    ex.history.splice(0, ex.history.length - EXP_LIMITS_SERVER.history);
  }
}
// Tick diário agregado e determinístico (chamado pelo tick do mundo).
export function tickExpansion(state, history) {
  const ex = ensureExpansionState(state);
  const day = Math.floor(num(state.day));
  // Interesse simulado deriva mensalmente (regras, sem aleatoriedade).
  if (day % 30 === 0) {
    for (const def of EXP_REGIONS_SERVER) {
      const region = ex.regions[def.id];
      for (const civ of state.civilizations) {
        const drift = (hashSeed(
          `exp:${def.id}:${civ.id}:${Math.floor(day / 30)}`) - 0.46) * 7;
        region.interest[civ.id] = round2(clamp(
          region.interest[civ.id] + drift, 5, 95));
      }
    }
  }
  // Expedição simulada espaçada: a civilização mais interessada numa
  // região avança o conhecimento coletivo (rotulado, sem tomar nada).
  if (day - ex.lastExpeditionDay >= 45) {
    const def = EXP_REGIONS_SERVER[Math.floor(day / 45)
      % EXP_REGIONS_SERVER.length];
    const region = ex.regions[def.id];
    const leader = [...state.civilizations].sort((a, b) => (
      region.interest[b.id] || 0) - (region.interest[a.id] || 0))[0];
    if (leader && region.knowledge < 100) {
      region.knowledge = round2(clamp(region.knowledge + 6, 0, 100));
      region.simulatedExpeditions += 1;
      ex.counters.simulatedExpeditions += 1;
      ex.lastExpeditionDay = day;
      const foundDiscovery = region.knowledge >= 40
        && region.discoveries < 2
        && hashSeed(`disc:${def.id}:${region.discoveries}`) > 0.35;
      if (foundDiscovery) {
        region.discoveries += 1;
        ex.counters.discoveries += 1;
      }
      recordExp(ex, day,
        `Expedição simulada: ${leader.name} em ${def.name}`,
        `Conhecimento coletivo da região em ${Math.round(region.knowledge)}/100`
          + `${foundDiscovery ? '; descoberta astronômica registrada' : ''}. `
          + 'Civilização simulada rotulada; nada de jogadores foi afetado.');
      if (Array.isArray(history)) {
        history.push({ day, category: 'colonizacao', region: null,
          civId: leader.id,
          title: `Expansão cósmica: ${def.name}`,
          body: `${leader.name} (simulada) avançou a exploração da região `
            + `(conhecimento ${Math.round(region.knowledge)}/100).` });
      }
    }
  }
  return ex;
}
export function expansionView(state) {
  const ex = ensureExpansionState(state);
  const civName = Object.fromEntries((state.civilizations || [])
    .map((c) => [c.id, c.name]));
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Expansão cósmica autoritativa por regras: regiões/sistemas '
      + 'são ficção do jogo, civilizações concorrentes são SIMULADAS e '
      + 'rotuladas, ~zero jogadores reais. Competição é regulada '
      + '(reivindicação/janela/mediação/administração compartilhada) '
      + 'sem conflito injusto nem roubo de progresso.',
    regions: EXP_REGIONS_SERVER.map((def) => {
      const region = ex.regions[def.id];
      const interest = Object.entries(region.interest)
        .map(([civId, value]) => ({ civId, name: civName[civId] || civId,
          simulated: true, interest: value }))
        .sort((a, b) => b.interest - a.interest);
      return { ...def, fictional: true, knowledge: region.knowledge,
        simulatedExpeditions: region.simulatedExpeditions,
        discoveries: region.discoveries, interest,
        leadingRival: interest[0] || null };
    }),
    history: [...ex.history].reverse().slice(0, 40),
    counters: { ...ex.counters },
    claimModes: EXP_CLAIM_MODES_SERVER,
    regulation: 'Fatias com teto; a rival simulada mantém ao menos '
      + `${EXP_LIMITS_SERVER.rivalMinShare}%; escrow devolve `
      + `${100 - EXP_LIMITS_SERVER.adminFeePct}% na expiração/cancelamento `
      + `(${EXP_LIMITS_SERVER.adminFeePct}% de custo administrativo declarado).`,
  };
}

const HONESTY_NOTE = 'Expansão cósmica por regras determinísticas no '
  + 'servidor: cartografia só é compartilhada com opt-in do dono '
  + '(privacidade padrão), competição por oportunidades é regulada '
  + 'com escrow/idempotência e fatias com teto — ninguém perde '
  + 'colônia, descoberta ou progresso. Civilizações concorrentes são '
  + 'simuladas e rotuladas; hoje há ~zero jogadores reais.';
function expError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createExpansionService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenClaimsPerPlayer: 4,
    claimCoinsMax: 5000000, claimCoinsMin: 1000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM exp_settings');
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
      VALUES (?, ?, 'expansion', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'expansion', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw expError(409,
        'Sincronize sua cidade antes de participar da expansão cósmica.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM exp_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO exp_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM exp_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO exp_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `exp20:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw expError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `exp20:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw expError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw expError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function claimView(claim, viewerId) {
    const contributions = await db.all(
      'SELECT user_id, coins FROM exp_contributions WHERE claim_id = ?',
      [claim.id]);
    const escrow = contributions.reduce(
      (s, c) => s + (Number(c.coins) || 0), 0);
    const def = expRegionServer(claim.region_id);
    return { id: claim.id, regionId: claim.region_id,
      regionName: def ? def.name : claim.region_id, mode: claim.mode,
      modeName: EXP_CLAIM_MODES_SERVER[claim.mode],
      ownerId: claim.owner_id, mine: claim.owner_id === viewerId,
      rival: claim.rival, rivalSimulated: true,
      playerShare: Number(claim.player_share),
      rivalShare: Number(claim.rival_share),
      escrowCoins: escrow, status: claim.status,
      endsAt: claim.ends_at, createdAt: claim.created_at,
      completedAt: claim.completed_at,
      note: `Escrow da cidade sincronizada; expiração/cancelamento devolve ${100 - EXP_LIMITS_SERVER.adminFeePct}% (${EXP_LIMITS_SERVER.adminFeePct}% administrativo declarado).` };
  }
  async function settleClaim(claim, status) {
    const contributions = await db.all(
      'SELECT * FROM exp_contributions WHERE claim_id = ?', [claim.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      const total = [...byUser.values()].reduce((a, v) => a + v, 0);
      prestige = Math.max(5, Math.round(12 + Math.sqrt(total) / 6));
      await ensureProfile(claim.owner_id);
      await db.run(`UPDATE exp_profiles SET prestige = prestige + ?, updated_at = ?
        WHERE user_id = ?`, [prestige, Date.now(), claim.owner_id]);
    }
    for (const [userId, coins] of byUser) {
      const refund = Math.floor(coins
        * (100 - EXP_LIMITS_SERVER.adminFeePct) / 100);
      if (refund <= 0) continue;
      const loaded = await loadSave(userId);
      if (!loaded) continue;
      loaded.save.coins = Math.floor(loaded.save.coins) + refund;
      await storeSave(userId, loaded.save,
        `Devolução de escrow da regulação ${claim.id}`);
      await notify(db, userId, 'reward', 'Escrow devolvido',
        `Regulação em ${expRegionServer(claim.region_id)?.name || claim.region_id} ${status === 'completed' ? 'concluída' : status === 'expired' ? 'expirou' : 'cancelada'}; ${refund.toLocaleString('pt-BR')} moedas voltaram (${EXP_LIMITS_SERVER.adminFeePct}% administrativo).`);
    }
    await db.run('UPDATE exp_claims SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), claim.id]);
    await history('competicao', `Regulação ${status}: ${claim.region_id}`,
      `Modo ${claim.mode}; escrow liquidado com custo administrativo declarado.`,
      claim.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM exp_claims WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const claim of due) await settleClaim(claim, 'completed');
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const myCharts = await db.all(
      'SELECT * FROM exp_charts WHERE user_id = ? ORDER BY region_id',
      [user.id]);
    // Cartografia de outros: SOMENTE com opt-in do dono + compartilhada.
    const sharedCharts = await db.all(
      `SELECT c.region_id, c.knowledge, c.updated_at, u.display_name
       FROM exp_charts c
       JOIN exp_profiles p ON p.user_id = c.user_id
       JOIN users u ON u.id = c.user_id
       WHERE c.shared = 1 AND p.share_opt_in = 1 AND c.user_id != ?
       ORDER BY c.updated_at DESC LIMIT 30`, [user.id]);
    const claims = await db.all(
      `SELECT * FROM exp_claims
       WHERE owner_id = ? OR status = 'open'
       ORDER BY CASE status WHEN 'open' THEN 0 ELSE 1 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, u.display_name FROM exp_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        shareOptIn: !!profile.share_opt_in,
        rankingOptIn: !!profile.ranking_opt_in,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, expansion: view.expansion,
      myCharts: myCharts.map((c) => ({ regionId: c.region_id,
        knowledge: Number(c.knowledge), shared: !!c.shared,
        updatedAt: c.updated_at })),
      sharedCharts: sharedCharts.map((c) => ({ regionId: c.region_id,
        knowledge: Number(c.knowledge), ownerName: c.display_name,
        updatedAt: c.updated_at })),
      claims: await Promise.all(claims.map((c) => claimView(c, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        mine: r.user_id === user.id })),
      limits: cfg };
  }

  async function route({ method, path, url, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/expansion'
        || path === '/api/expansion/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        expansion: view.expansion });
    }
    const regionMatch = path.match(
      /^\/api\/expansion\/regions\/([a-z0-9_]+)$/);
    if (method === 'GET' && regionMatch) {
      const view = await worldView();
      const region = view.expansion.regions
        .find((r) => r.id === regionMatch[1]);
      if (!region) throw expError(404, 'Região não encontrada.', 'region_not_found');
      return ok({ honestyNote: HONESTY_NOTE, region,
        history: view.expansion.history });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/expansion/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/expansion/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['exp_claims', 'exp_contributions',
          'exp_profiles', 'exp_charts']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          regions: view.expansion.regions.map((r) => ({
            id: r.id, knowledge: r.knowledge,
            leadingRival: r.leadingRival })),
          counters: view.expansion.counters, counts, settings: cfg });
      }
      throw expError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/expansion/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/expansion/privacy') {
      await ensureProfile(user.id);
      const shareOptIn = body.shareOptIn ? 1 : 0;
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      await db.run(`UPDATE exp_profiles SET share_opt_in = ?, ranking_opt_in = ?,
        updated_at = ? WHERE user_id = ?`,
      [shareOptIn, rankingOptIn, Date.now(), user.id]);
      if (!shareOptIn) {
        await db.run('UPDATE exp_charts SET shared = 0 WHERE user_id = ?',
          [user.id]);
      }
      await audit(db, user.id, 'expansion.privacy',
        `share=${shareOptIn} ranking=${rankingOptIn}`);
      return ok({ shareOptIn: !!shareOptIn, rankingOptIn: !!rankingOptIn,
        note: 'Sem opt-in, seu mapa não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/expansion/chart') {
      const regionId = cleanText(body.regionId, 60);
      const def = expRegionServer(regionId);
      if (!def) throw expError(400, 'Região desconhecida.', 'bad_region');
      const knowledge = clamp(int(body.knowledge), 0, 100);
      const shared = body.shared ? 1 : 0;
      const fingerprint = JSON.stringify({ regionId, knowledge, shared });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const profile = await ensureProfile(user.id);
      if (shared && !profile.share_opt_in) {
        throw expError(403,
          'Ative o opt-in de compartilhamento antes de compartilhar o mapa.',
          'share_opt_in_required');
      }
      const existing = await db.get(
        'SELECT * FROM exp_charts WHERE user_id = ? AND region_id = ?',
        [user.id, regionId]);
      const firstChart = !existing && knowledge >= 50;
      await db.run(`INSERT INTO exp_charts
        (user_id, region_id, knowledge, shared, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(user_id, region_id) DO UPDATE SET
          knowledge = CASE WHEN exp_charts.knowledge > excluded.knowledge THEN exp_charts.knowledge ELSE excluded.knowledge END,
          shared = excluded.shared, updated_at = excluded.updated_at`,
      [user.id, regionId, knowledge, shared, Date.now(), Date.now()]);
      let prestige = null;
      if (firstChart) {
        prestige = 10;
        await db.run(`UPDATE exp_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [prestige, Date.now(), user.id]);
      }
      await history('cartografia', `Mapa registrado: ${def.name}`,
        shared ? 'Compartilhado com opt-in.' : 'Privado (sem opt-in).',
        user.id);
      await audit(db, user.id, 'expansion.chart',
        `${regionId} k=${knowledge} shared=${shared}`);
      const payload = { ok: true, regionId, knowledge, shared: !!shared,
        prestige,
        note: shared ? 'Mapa visível p/ aliados/jogadores (opt-in ativo).'
          : 'Mapa privado: só você vê.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    if (method === 'POST' && path === '/api/expansion/claims') {
      const regionId = cleanText(body.regionId, 60);
      const mode = cleanText(body.mode, 40);
      const title = cleanText(body.title, 80);
      if (title) ensureCleanText(title);
      const def = expRegionServer(regionId);
      if (!def) throw expError(400, 'Região desconhecida.', 'bad_region');
      if (!EXP_CLAIM_MODES_SERVER[mode]) {
        throw expError(400, 'Modo de regulação desconhecido.', 'bad_mode');
      }
      const coins = clamp(int(body.coins), cfg.claimCoinsMin, cfg.claimCoinsMax);
      const fingerprint = JSON.stringify({ regionId, mode, coins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM exp_claims
         WHERE owner_id = ? AND status = 'open'`, [user.id])).n);
      if (open >= cfg.maxOpenClaimsPerPlayer) {
        throw expError(409, 'Limite de regulações abertas atingido.', 'limit');
      }
      const mine = await db.get(
        `SELECT id FROM exp_claims WHERE owner_id = ? AND region_id = ?
         AND status = 'open'`, [user.id, regionId]);
      if (mine) {
        throw expError(409,
          'Você já tem regulação aberta nesta região.', 'already_open');
      }
      const view = await worldView();
      const region = view.expansion.regions.find((r) => r.id === regionId);
      const rival = region && region.leadingRival
        ? region.leadingRival.name : 'Civilização simulada';
      // Fatias reguladas com teto: rival simulada mantém ≥25%; outros
      // jogadores com regulação aberta dividem sem excluir ninguém.
      const others = Number((await db.get(
        `SELECT COUNT(*) AS n FROM exp_claims
         WHERE region_id = ? AND status = 'open'`, [regionId])).n);
      const baseShare = mode === 'compartilhada' ? 50
        : mode === 'mediacao' ? 45 : mode === 'janela' ? 65 : 55;
      const playerShare = Math.round(clamp(
        baseShare / (1 + others * 0.5), 10,
        100 - EXP_LIMITS_SERVER.rivalMinShare));
      const rivalShare = Math.round(clamp(100 - playerShare
        - others * playerShare * 0.5, EXP_LIMITS_SERVER.rivalMinShare, 90));
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw expError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Regulação da expansão em ${regionId} (escrow)`) === null) {
        throw expError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO exp_claims
        (owner_id, region_id, mode, rival, player_share, rival_share,
         status, ends_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, regionId, mode, rival, playerShare, rivalShare,
        Date.now() + EXP_LIMITS_SERVER.claimDays * 24 * 3600 * 1000,
        Date.now()]);
      const claimId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO exp_contributions
        (claim_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [claimId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      if (mode === 'mediacao') {
        await ensureProfile(user.id);
        await db.run(`UPDATE exp_profiles SET prestige = prestige + 5, updated_at = ?
          WHERE user_id = ?`, [Date.now(), user.id]);
      }
      await history('competicao',
        `${EXP_CLAIM_MODES_SERVER[mode]}: ${def.name}`,
        `Contra ${rival} (simulada): fatia do jogador ${playerShare}%, `
          + `rival ${rivalShare}%. Sem roubo de progresso.`, user.id);
      await audit(db, user.id, 'expansion.claim.create',
        `${regionId} ${mode} 🪙${coins}`);
      const claim = await db.get('SELECT * FROM exp_claims WHERE id = ?',
        [claimId]);
      const payload = { ok: true, claim: await claimView(claim, user.id),
        regulation: others > 0
          ? 'Já havia regulação de outro jogador: fatias divididas sem excluir ninguém.'
          : 'Regulação registrada com fatias e teto declarados.' };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const claimMatch = path.match(
      /^\/api\/expansion\/claims\/(\d+)\/(contribute|cancel)$/);
    if (method === 'POST' && claimMatch) {
      const claimId = int(claimMatch[1]);
      const action = claimMatch[2];
      const claim = await db.get('SELECT * FROM exp_claims WHERE id = ?',
        [claimId]);
      if (!claim) throw expError(404, 'Regulação não encontrada.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.claimCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ claimId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (claim.status !== 'open') {
        throw expError(409, 'Regulação já encerrada.', 'closed');
      }
      if (action === 'cancel') {
        if (claim.owner_id !== user.id) {
          throw expError(403, 'Só o dono cancela a regulação.', 'forbidden');
        }
        await settleClaim(claim, 'cancelled');
        return ok({ claim: await claimView(
          await db.get('SELECT * FROM exp_claims WHERE id = ?', [claimId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.claimCoinsMax);
      const fingerprint = JSON.stringify({ claimId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw expError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição à regulação ${claimId} (escrow)`) === null) {
        throw expError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO exp_contributions
        (claim_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [claimId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await audit(db, user.id, 'expansion.claim.contribute',
        `${claimId} 🪙${coins}`);
      const payload = { ok: true,
        claim: await claimView(claim, user.id) };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw expError(404, 'Rota da expansão não encontrada.', 'not_found');
  }

  async function handle({ method, path, url, body = {}, user }) {
    const isExp = path.startsWith('/api/expansion');
    const isAdmin = path.startsWith('/api/admin/expansion/');
    if (!isExp && !isAdmin) return null;
    try {
      return await withLock(async () => {
        await expireDue();
        const cfg = await settings();
        return route({ method, path, url, body, user, cfg });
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
        `SELECT * FROM exp_claims WHERE owner_id = ? AND status = 'open'`,
        [userId]);
      for (const claim of open) await settleClaim(claim, 'cancelled');
      await db.run('DELETE FROM exp_charts WHERE user_id = ?', [userId]);
      await db.run('DELETE FROM exp_profiles WHERE user_id = ?', [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
