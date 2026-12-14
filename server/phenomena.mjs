// City Empire — Fase 23: fenômenos cósmicos e ciência avançada
// (servidor autoritativo). O estado compartilhado vive no world_state
// (campo aditivo state.phenomena23, migração na leitura): as 6
// civilizações simuladas rotuladas progridem no MESMO catálogo/tetos
// do cliente (centros/pesquisa/descobertas/fenômenos conhecidos,
// gating por tecnologia/recursos reais do mundo, sem vantagem) no
// tick preguiçoso existente. Ciência colaborativa entre jogadores
// reais (4 projetos conjuntos fictícios) vive nas tabelas phen23_*
// (schema v19 aditivo):
//  - escrow da cidade sincronizada validada, idempotência com
//    fingerprint e mutex (padrão das Fases 11–22);
//  - divisão transparente de custos/resultados: prestígio não
//    comprável, pontos de ciência (pool existente do save) e
//    excedente de escrow proporcionais às contribuições; propriedade
//    intelectual fictícia compartilhada nas mesmas shares (IP);
//  - suspender/retomar/cancelar com regra declarada; expiração/
//    cancelamento devolve 90% do escrow (10% administrativo);
//    cleanup de conta liquida projetos próprios e devolve
//    contribuições em projetos alheios;
//  - ranking só com opt-in; estágio/descobertas/centros declarados
//    são lidos do save sincronizado, nunca de alegação do cliente;
//  - ~zero jogadores reais declarado; nada destrói progresso.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';

export const PHEN23_KINDS_SERVER = {
  atlas_fenomenos: { name: '🗺️ Atlas colaborativo de fenômenos', stageMin: 2, prestige: 24, science: 900, goalCoins: 6000000, desc: 'Mapa compartilhado de fenômenos cósmicos fictícios com IP proporcional.' },
  rede_pulsares: { name: '📡 Rede civilizacional de pulsares', stageMin: 3, prestige: 34, science: 1400, goalCoins: 10000000, desc: 'Cronometria e navegação compartilhadas entre civilizações.' },
  banco_materiais_exoticos: { name: '🧪 Banco de materiais exóticos fictícios', stageMin: 3, prestige: 42, science: 1800, goalCoins: 14000000, desc: 'Padrões e amostras fictícias com licenciamento dividido.' },
  interferometro_galactico: { name: '🌊 Interferômetro galáctico fictício', stageMin: 4, prestige: 56, science: 2600, goalCoins: 20000000, desc: 'Rede de sensores gravitacionais fictícios de escala civilizacional.' },
};
export const PHEN23_IP_RULE_SERVER = 'Propriedade intelectual '
  + 'fictícia: resultados pertencem aos participantes na proporção '
  + 'das contribuições (shares/IP transparentes); todos podem usar '
  + 'o conhecimento e o licenciamento é dividido nas mesmas shares. '
  + 'Prestígio não é comprável.';
export const PHEN23_STAGES_SERVER = [
  '🌍 Pré-pós-planetária', '🪐 Multiplanetária distribuída',
  '🏝️ Pós-planetária inicial', '🌌 Civilização pós-planetária',
  '🕸️ Interestelar distribuída', '♾️ Civilização ultraavançada',
  '🌠 Rede civilizacional pós-planetária',
].map((name, index) => ({ index, name }));
export const PHEN23_LIMITS_SERVER = { history: 200, projectDays: 30,
  adminFeePct: 10 };
export const PHEN23_CANCEL_RULE_SERVER = 'Suspender pausa o prazo e '
  + 'as contribuições; retomar é grátis. Cancelar/expirar devolve '
  + '90% do escrow a cada contribuinte na proporção das '
  + 'contribuições (10% administrativo declarado); a propriedade '
  + 'intelectual fictícia do já produzido fica compartilhada nas '
  + 'shares. Concluir distribui prestígio não comprável, pontos de '
  + 'ciência e o excedente acima da meta, proporcionais às '
  + 'contribuições.';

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

export function ensurePhenomenaState(state) {
  if (!state.phenomena23
    || typeof state.phenomena23 !== 'object') {
    state.phenomena23 = {};
  }
  const mg = state.phenomena23;
  const civs = Array.isArray(state.civilizations)
    ? state.civilizations : [];
  if (mg._v23 === 1 && mg.civs
    && civs.every((c) => mg.civs[c.id])) return mg;
  mg.civs = mg.civs && typeof mg.civs === 'object' ? mg.civs : {};
  for (const civ of civs) {
    const raw = mg.civs[civ.id] && typeof mg.civs[civ.id] === 'object'
      ? mg.civs[civ.id] : {};
    mg.civs[civ.id] = {
      centers: clamp(Math.floor(num(raw.centers)), 0, 24),
      research: clamp(Math.floor(num(raw.research)), 0, 16),
      discoveries: clamp(Math.floor(num(raw.discoveries)), 0, 8),
      phenomenaKnown: clamp(Math.floor(num(raw.phenomenaKnown)), 0, 10),
      project: raw.project && PHEN23_KINDS_SERVER[raw.project.kind] ? {
        kind: raw.project.kind,
        stage: clamp(Math.floor(num(raw.project.stage, 1)), 1, 5),
        progressDays: clamp(num(raw.project.progressDays), 0, 200),
      } : null,
      prestige: clamp(Math.floor(num(raw.prestige)), 0, 1e9),
    };
  }
  mg.history = (Array.isArray(mg.history) ? mg.history : [])
    .filter((h) => h && typeof h.title === 'string')
    .slice(-PHEN23_LIMITS_SERVER.history);
  mg.counters = { simulatedCompleted: 0, simulatedStarted: 0,
    simulatedDiscoveries: 0,
    ...(mg.counters || {}) };
  for (const k of Object.keys(mg.counters)) {
    mg.counters[k] = Math.max(0, Math.floor(num(mg.counters[k])));
  }
  mg._v23 = 1;
  return mg;
}
function recordPhen(mg, day, title, body) {
  mg.history.push({ day, year: Math.floor(day / 360) + 1,
    title: String(title).slice(0, 200),
    body: String(body || '').slice(0, 500) });
  if (mg.history.length > PHEN23_LIMITS_SERVER.history) {
    mg.history.splice(0, mg.history.length - PHEN23_LIMITS_SERVER.history);
  }
}
// Tick mensal agregado e determinístico (chamado pelo tick do mundo):
// mesmas regras/tetos do jogador — centros/pesquisa/descobertas/
// fenômenos conhecidos gated por tecnologia/recursos, projetos
// conjuntos simulados; sem vantagem injusta.
export function tickPhenomena(state, history) {
  const mg = ensurePhenomenaState(state);
  const day = Math.floor(num(state.day));
  if (day % 30 !== 0) return mg;
  for (const civ of state.civilizations || []) {
    const rec = mg.civs[civ.id];
    const tech = num(civ.technology, 40);
    const resources = num(civ.resources, 45);
    const roll = hashSeed(`phen23:${civ.id}:${Math.floor(day / 30)}`);
    if (tech >= 55 && resources >= 35 && rec.centers < 12
      && roll < 0.3) {
      rec.centers += 1;
    }
    if (rec.centers > 0 && tech >= 60 && rec.research < 16
      && roll >= 0.3 && roll < 0.55) {
      rec.research += 1;
      rec.prestige += 4;
    }
    if (rec.centers >= 2 && tech >= 68 && rec.phenomenaKnown < 10
      && roll >= 0.55 && roll < 0.75) {
      rec.phenomenaKnown += 1;
    }
    if (rec.research >= 4 && rec.phenomenaKnown >= 3
      && rec.discoveries < 8 && roll >= 0.92) {
      rec.discoveries += 1;
      rec.prestige += 24;
      mg.counters.simulatedDiscoveries += 1;
      recordPhen(mg, day, `Descoberta simulada: ${civ.name}`,
        `${civ.name} (simulada) registrou uma descoberta rara sob `
        + 'as mesmas condições/tetos do jogador.');
      if (Array.isArray(history)) {
        history.push({ day, category: 'tecnologia', region: null,
          civId: civ.id, title: `Descoberta rara: ${civ.name}`,
          body: `${civ.name} (simulada) registrou uma descoberta `
            + 'rara de fenômenos cósmicos.' });
      }
    }
    if (!rec.project) {
      const candidate = Object.entries(PHEN23_KINDS_SERVER)
        .find(([kind, def]) => tech >= 48 + def.stageMin * 7
          && resources >= 35 && rec.centers >= 1
          && hashSeed(`phen23joint:${civ.id}:${kind}:`
            + `${Math.floor(day / 360)}`) < 0.5);
      if (candidate) {
        rec.project = { kind: candidate[0], stage: 1, progressDays: 0 };
        mg.counters.simulatedStarted += 1;
        recordPhen(mg, day, `Ciência colaborativa simulada: ${civ.name}`,
          `${civ.name} (simulada) iniciou ${candidate[1].name} sob `
          + 'as mesmas regras e tetos do jogador.');
      }
      continue;
    }
    const def = PHEN23_KINDS_SERVER[rec.project.kind];
    if (tech < 48 + def.stageMin * 7 || resources < 25) continue;
    rec.project.progressDays += 30;
    const stageDays = 40 + def.stageMin * 5;
    const stages = 3 + def.stageMin - 2;
    while (rec.project && rec.project.progressDays >= stageDays) {
      rec.project.progressDays -= stageDays;
      rec.project.stage += 1;
      if (rec.project.stage > stages) {
        rec.prestige += def.prestige;
        rec.research = Math.min(16, rec.research + 1);
        mg.counters.simulatedCompleted += 1;
        recordPhen(mg, day, `Concluído (simulado): ${civ.name}`,
          `${civ.name} (simulada) concluiu ${def.name}; prestígio `
          + `+${def.prestige} e IP fictícia compartilhada.`);
        if (Array.isArray(history)) {
          history.push({ day, category: 'tecnologia', region: null,
            civId: civ.id, title: `Ciência colaborativa: ${civ.name}`,
            body: `${civ.name} (simulada) concluiu ${def.name}.` });
        }
        rec.project = null;
      }
    }
  }
  return mg;
}
export function phenomenaView(state) {
  const mg = ensurePhenomenaState(state);
  return {
    day: state.day, year: Math.floor(state.day / 360) + 1,
    note: 'Fenômenos cósmicos/ciência avançada por regras: '
      + 'civilizações concorrentes são SIMULADAS e rotuladas, no '
      + 'mesmo catálogo/tetos/gating do jogador, sem vantagem '
      + 'injusta; ~zero jogadores reais. Ciência colaborativa entre '
      + 'jogadores é autoritativa com escrow/idempotência, divisão '
      + 'de custos/resultados/IP proporcional e ranking só com opt-in.',
    kinds: PHEN23_KINDS_SERVER,
    cancelRule: PHEN23_CANCEL_RULE_SERVER,
    ipRule: PHEN23_IP_RULE_SERVER,
    civilizations: (state.civilizations || []).map((civ) => {
      const rec = mg.civs[civ.id];
      return { id: civ.id, name: civ.name, simulated: true,
        technology: Math.round(num(civ.technology, 40)),
        centers: rec.centers, research: rec.research,
        discoveries: rec.discoveries,
        phenomenaKnown: rec.phenomenaKnown,
        project: rec.project ? { kind: rec.project.kind,
          name: PHEN23_KINDS_SERVER[rec.project.kind].name,
          stage: rec.project.stage } : null,
        prestige: rec.prestige };
    }).sort((a, b) => b.prestige - a.prestige
      || b.technology - a.technology),
    history: [...mg.history].reverse().slice(0, 40),
    counters: { ...mg.counters },
    regulation: PHEN23_CANCEL_RULE_SERVER,
  };
}

const HONESTY_NOTE = 'Fenômenos cósmicos/ciência avançada por '
  + 'regras determinísticas no servidor: ciência colaborativa com '
  + 'escrow/idempotência/mutex, divisão de custos/resultados '
  + '(prestígio não comprável + ciência + excedente) e propriedade '
  + 'intelectual fictícia proporcionais às contribuições, '
  + 'suspender/retomar/cancelar com regra declarada e ranking só '
  + 'com opt-in. Civilizações concorrentes são simuladas e '
  + 'rotuladas, no mesmo catálogo/tetos do jogador; hoje há ~zero '
  + 'jogadores reais. Nada destrói progresso.';
function phenError(status, message, code, extra = {}) {
  return Object.assign(new Error(message),
    { status, ...(code ? { code } : {}), extra });
}
const int = (v, fallback = 0) => {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) ? n : fallback;
};
const cleanText = (v, max) => (typeof v === 'string'
  ? v.trim().replace(/\s+/g, ' ').slice(0, max) : '');

export function createPhenomenaService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = { maxOpenProjectsPerPlayer: 6,
    projectCoinsMax: 20000000, projectCoinsMin: 10000,
    goalCoinsMax: 40000000 };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM phen23_settings');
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
      VALUES (?, ?, 'phenomena', ?, ?)`, [userId, revision, reason, Date.now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'phenomena', ?)`,
      [userId, revision, JSON.stringify(check.state),
        check.state.version || 1, Date.now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw phenError(409,
        'Sincronize sua cidade antes de participar da ciência colaborativa de fenômenos cósmicos.',
        'no_synced_city');
    }
    return loaded;
  }
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM phen23_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO phen23_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
      [userId, Date.now(), Date.now()]);
      row = await db.get('SELECT * FROM phen23_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO phen23_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
    [category, String(title).slice(0, 200),
      String(detail || '').slice(0, 600), actorId, Date.now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `phen23:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw phenError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
    [userId, `phen23:${key}`, JSON.stringify({ fingerprint, body }), Date.now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw phenError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function worldView() {
    if (!world) throw phenError(503, 'Mundo vivo indisponível.', 'world_unavailable');
    return world.getWorldView({ historyLimit: 1 });
  }
  async function projectView(project, viewerId) {
    const contributions = await db.all(
      `SELECT c.user_id, c.coins, u.display_name
       FROM phen23_contributions c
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
      ipSharePct: escrow > 0
        ? Math.round(r.coins / escrow * 10000) / 100 : 0,
      mine: r.userId === viewerId }))
      .sort((a, b) => b.coins - a.coins);
    const def = PHEN23_KINDS_SERVER[project.kind];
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
      cancelRule: PHEN23_CANCEL_RULE_SERVER,
      ipRule: PHEN23_IP_RULE_SERVER,
      scienceReward: def ? def.science : 0,
      prestigeReward: def ? def.prestige : 0,
      note: 'Escrow da cidade sincronizada; divisão de custos/'
        + 'resultados/IP proporcional às contribuições (shares); '
        + PHEN23_IP_RULE_SERVER };
  }
  async function settleProject(project, status) {
    const contributions = await db.all(
      'SELECT * FROM phen23_contributions WHERE project_id = ?', [project.id]);
    const byUser = new Map();
    for (const c of contributions) {
      byUser.set(c.user_id, (byUser.get(c.user_id) || 0)
        + (Number(c.coins) || 0));
    }
    let prestige = null;
    if (status === 'completed') {
      prestige = {};
      const def = PHEN23_KINDS_SERVER[project.kind];
      const totalEscrow = [...byUser.values()]
        .reduce((sum, v) => sum + v, 0);
      const excess = Math.max(0,
        totalEscrow - Number(project.goal_coins));
      for (const [userId, coins] of byUser) {
        const share = totalEscrow > 0 ? coins / totalEscrow : 0;
        const gain = Math.max(2,
          Math.round((def ? def.prestige : 20) * share));
        const scienceGain = Math.round((def ? def.science : 0) * share);
        prestige[userId] = gain;
        await ensureProfile(userId);
        await db.run(`UPDATE phen23_profiles SET prestige = prestige + ?, updated_at = ?
          WHERE user_id = ?`, [gain, Date.now(), userId]);
        const excessBack = Math.floor(excess * share);
        const loaded = await loadSave(userId);
        if (loaded && (excessBack > 0 || scienceGain > 0)) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + excessBack;
          // Ciência dividida entra no pool existente do save (teto).
          if (scienceGain > 0) {
            loaded.save.world = loaded.save.world || {};
            loaded.save.world.science = loaded.save.world.science || {};
            const sci = loaded.save.world.science;
            sci.points = Math.min(100000,
              (Number(sci.points) || 0) + scienceGain);
            sci.totalEarned = Math.min(10000000,
              (Number(sci.totalEarned) || 0) + scienceGain);
          }
          await storeSave(userId, loaded.save,
            `Ciência colaborativa ${project.id}: resultados divididos`);
        }
        await notify(db, userId, 'reward',
          'Ciência colaborativa concluída',
          `${def ? def.name : project.kind} concluído; prestígio `
          + `+${gain} e +${scienceGain} pontos de ciência `
          + 'proporcionais à sua contribuição (IP fictícia nas '
          + 'shares)'
          + `${excessBack ? ` e excedente de 🪙 ${excessBack.toLocaleString('pt-BR')} devolvido` : ''}.`);
      }
    } else {
      for (const [userId, coins] of byUser) {
        const refund = Math.floor(coins
          * (100 - PHEN23_LIMITS_SERVER.adminFeePct) / 100);
        if (refund <= 0) continue;
        const loaded = await loadSave(userId);
        if (!loaded) continue;
        loaded.save.coins = Math.floor(loaded.save.coins) + refund;
        await storeSave(userId, loaded.save,
          `Devolução de escrow do projeto de ciência colaborativa ${project.id}`);
        await notify(db, userId, 'reward', 'Escrow devolvido',
          `Projeto de ciência colaborativa ${status === 'expired' ? 'expirou' : 'cancelado'}; ${refund.toLocaleString('pt-BR')} moedas voltaram (${PHEN23_LIMITS_SERVER.adminFeePct}% administrativo).`);
      }
    }
    await db.run('UPDATE phen23_projects SET status = ?, completed_at = ? WHERE id = ?',
      [status, Date.now(), project.id]);
    await history('projeto',
      `Projeto ${status}: ${PHEN23_KINDS_SERVER[project.kind]?.name || project.kind}`,
      status === 'completed'
        ? 'Meta alcançada; resultados (prestígio/ciência/excedente) '
          + 'e IP fictícia divididos nas shares dos contribuintes.'
        : 'Escrow liquidado com custo administrativo declarado; '
          + 'IP do já produzido compartilhada nas shares.',
      project.owner_id);
    return prestige;
  }
  async function expireDue() {
    const due = await db.all(
      `SELECT * FROM phen23_projects WHERE status = 'open' AND ends_at <= ?`,
      [Date.now()]);
    for (const project of due) await settleProject(project, 'expired');
  }
  function declaredStageOf(save) {
    const pp = save && save.postplanetary;
    const ph = save && save.phenomena23;
    const counters = (ph && ph.counters) || {};
    return { stageIndex: pp && typeof pp === 'object'
        ? clamp(int(pp.stageIndex), 0, 6) : 0,
      centers: clamp(int(counters.centersBuilt), 0, 99),
      discoveries: clamp(int(counters.discoveries), 0, 8),
      research: clamp(int(counters.researchDone), 0, 16),
      prestige: ph ? clamp(int(ph.prestige), 0, 1e9) : 0 };
  }
  async function overview(user, cfg) {
    const profile = await ensureProfile(user.id);
    const view = await worldView();
    const projects = await db.all(
      `SELECT * FROM phen23_projects
       WHERE owner_id = ? OR status IN ('open', 'suspended')
       ORDER BY CASE status WHEN 'open' THEN 0
         WHEN 'suspended' THEN 1 ELSE 2 END, id DESC LIMIT 30`,
      [user.id]);
    const ranking = await db.all(
      `SELECT p.user_id, p.prestige, p.declared_stage, u.display_name
       FROM phen23_profiles p
       JOIN users u ON u.id = p.user_id
       WHERE p.ranking_opt_in = 1 AND p.prestige > 0
       ORDER BY p.prestige DESC LIMIT 20`);
    const loaded = await loadSave(user.id);
    const declared = loaded ? declaredStageOf(loaded.save)
      : { stageIndex: 0, score: 0 };
    if (loaded && Number(profile.declared_stage) !== declared.stageIndex) {
      await db.run(`UPDATE phen23_profiles SET declared_stage = ?, updated_at = ?
        WHERE user_id = ?`, [declared.stageIndex, Date.now(), user.id]);
    }
    return { ok: true, honestyNote: HONESTY_NOTE,
      me: { prestige: Number(profile.prestige) || 0,
        rankingOptIn: !!profile.ranking_opt_in,
        shareOptIn: !!profile.share_opt_in,
        declaredStage: declared.stageIndex,
        declaredStageName: PHEN23_STAGES_SERVER[declared.stageIndex].name,
        declaredCenters: declared.centers || 0,
        declaredDiscoveries: declared.discoveries || 0,
        declaredResearch: declared.research || 0,
        declaredPrestige: declared.prestige || 0,
        hasSyncedCity: !!loaded,
        coins: loaded ? Math.floor(loaded.save.coins) : null },
      calendar: view.calendar, phenomena: view.phenomena,
      projects: await Promise.all(
        projects.map((p) => projectView(p, user.id))),
      ranking: ranking.map((r) => ({ userId: r.user_id,
        name: r.display_name, prestige: Number(r.prestige) || 0,
        stageIndex: Number(r.declared_stage) || 0,
        stage: PHEN23_STAGES_SERVER[clamp(int(r.declared_stage), 0, 6)].name,
        mine: r.user_id === user.id })),
      cancelRule: PHEN23_CANCEL_RULE_SERVER,
      ipRule: PHEN23_IP_RULE_SERVER, limits: cfg };
  }

  async function route({ method, path, body, user, cfg }) {
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    if (method === 'GET' && (path === '/api/phenomena'
        || path === '/api/phenomena/report')) {
      const view = await worldView();
      return ok({ honestyNote: HONESTY_NOTE, calendar: view.calendar,
        phenomena: view.phenomena });
    }
    const civMatch = path.match(
      /^\/api\/phenomena\/civilizations\/([a-z0-9_]+)$/);
    if (method === 'GET' && civMatch) {
      const view = await worldView();
      const civ = view.phenomena.civilizations
        .find((c) => c.id === civMatch[1]);
      if (!civ) throw phenError(404, 'Civilização não encontrada.', 'civ_not_found');
      return ok({ honestyNote: HONESTY_NOTE, civilization: civ,
        history: view.phenomena.history });
    }
    if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
    if (path.startsWith('/api/admin/phenomena/')) {
      if (user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      if (method === 'GET' && path === '/api/admin/phenomena/summary') {
        const view = await worldView();
        const counts = {};
        for (const table of ['phen23_projects', 'phen23_contributions',
          'phen23_profiles']) {
          counts[table] = Number((await db.get(
            `SELECT COUNT(*) AS n FROM ${table}`)).n);
        }
        return ok({ calendar: view.calendar,
          civilizations: view.phenomena.civilizations.map((c) => ({
            id: c.id, centers: c.centers, research: c.research,
            discoveries: c.discoveries, prestige: c.prestige,
            project: c.project })),
          counters: view.phenomena.counters, counts, settings: cfg });
      }
      throw phenError(404, 'Rota administrativa não encontrada.', 'not_found');
    }
    if (method === 'GET' && path === '/api/phenomena/overview') {
      return { status: 200, body: await overview(user, cfg) };
    }
    if (method === 'POST' && path === '/api/phenomena/privacy') {
      await ensureProfile(user.id);
      const rankingOptIn = body.rankingOptIn ? 1 : 0;
      const shareOptIn = body.shareOptIn ? 1 : 0;
      await db.run(`UPDATE phen23_profiles SET ranking_opt_in = ?, share_opt_in = ?,
        updated_at = ? WHERE user_id = ?`,
      [rankingOptIn, shareOptIn, Date.now(), user.id]);
      await audit(db, user.id, 'phenomena.privacy',
        `ranking=${rankingOptIn} share=${shareOptIn}`);
      return ok({ rankingOptIn: !!rankingOptIn, shareOptIn: !!shareOptIn,
        note: 'Sem opt-in, seu prestígio/estágio não aparece p/ ninguém.' });
    }
    if (method === 'POST' && path === '/api/phenomena/projects') {
      const kind = cleanText(body.kind, 40);
      const title = cleanText(body.title, 80)
        || (PHEN23_KINDS_SERVER[kind]
          ? PHEN23_KINDS_SERVER[kind].name : '');
      if (title) ensureCleanText(title);
      if (!PHEN23_KINDS_SERVER[kind]) {
        throw phenError(400, 'Tipo de projeto desconhecido.', 'bad_kind');
      }
      const coins = clamp(int(body.coins), cfg.projectCoinsMin,
        cfg.projectCoinsMax);
      const goalCoins = clamp(int(body.goalCoins,
        PHEN23_KINDS_SERVER[kind].goalCoins), coins, cfg.goalCoinsMax);
      const fingerprint = JSON.stringify({ kind, title, coins, goalCoins });
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const open = Number((await db.get(
        `SELECT COUNT(*) AS n FROM phen23_projects
         WHERE owner_id = ? AND status IN ('open', 'suspended')`, [user.id])).n);
      if (open >= cfg.maxOpenProjectsPerPlayer) {
        throw phenError(409, 'Limite de projetos abertos atingido.', 'limit');
      }
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw phenError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Projeto de ciência colaborativa ${kind} (escrow)`) === null) {
        throw phenError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      const inserted = await db.run(`INSERT INTO phen23_projects
        (owner_id, kind, title, goal_coins, status, ends_at, created_at)
        VALUES (?, ?, ?, ?, 'open', ?, ?)`,
      [user.id, kind, title, goalCoins,
        Date.now() + PHEN23_LIMITS_SERVER.projectDays * 24 * 3600 * 1000,
        Date.now()]);
      const projectId = inserted.lastInsertRowid;
      await db.run(`INSERT INTO phen23_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await history('projeto',
        `${PHEN23_KINDS_SERVER[kind].name}: ${title}`,
        `Meta 🪙 ${goalCoins.toLocaleString('pt-BR')} com escrow; cooperação entre jogadores reais (~zero hoje, declarado).`,
        user.id);
      await audit(db, user.id, 'phenomena.project.create',
        `${kind} 🪙${coins}/${goalCoins}`);
      let project = await db.get('SELECT * FROM phen23_projects WHERE id = ?',
        [projectId]);
      let prestige = null;
      if (coins >= goalCoins) {
        prestige = await settleProject(project, 'completed');
        project = await db.get('SELECT * FROM phen23_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(project, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 201, body: payload };
    }
    const projectMatch = path.match(
      /^\/api\/phenomena\/projects\/(\d+)\/(contribute|cancel|suspend|resume)$/);
    if (method === 'POST' && projectMatch) {
      const projectId = int(projectMatch[1]);
      const action = projectMatch[2];
      const project = await db.get('SELECT * FROM phen23_projects WHERE id = ?',
        [projectId]);
      if (!project) throw phenError(404, 'Projeto não encontrado.', 'not_found');
      if (action === 'contribute') {
        const coinsReplay = clamp(int(body.coins), 1, cfg.projectCoinsMax);
        const replay = await idemReplay(user.id, body.idempotencyKey,
          JSON.stringify({ projectId, coins: coinsReplay }));
        if (replay) return { status: 200, body: replay };
      }
      if (action === 'suspend' || action === 'resume') {
        if (project.owner_id !== user.id) {
          throw phenError(403, 'Só o dono administra o projeto.',
            'forbidden');
        }
        if (action === 'suspend' && project.status !== 'open') {
          throw phenError(409, 'Só suspende projeto aberto.', 'closed');
        }
        if (action === 'resume' && project.status !== 'suspended') {
          throw phenError(409, 'Projeto não está suspenso.', 'closed');
        }
        await db.run('UPDATE phen23_projects SET status = ? WHERE id = ?',
          [action === 'suspend' ? 'suspended' : 'open', projectId]);
        await history('projeto',
          `Projeto ${action === 'suspend' ? 'suspenso' : 'retomado'}: ${PHEN23_KINDS_SERVER[project.kind]?.name || project.kind}`,
          PHEN23_CANCEL_RULE_SERVER, user.id);
        return ok({ project: await projectView(
          await db.get('SELECT * FROM phen23_projects WHERE id = ?',
            [projectId]), user.id),
          cancelRule: PHEN23_CANCEL_RULE_SERVER });
      }
      if (project.status === 'suspended') {
        throw phenError(409,
          'Projeto suspenso: contribuições pausadas até retomar.',
          'suspended');
      }
      if (project.status !== 'open') {
        throw phenError(409, 'Projeto já encerrado.', 'closed');
      }
      if (action === 'cancel') {
        if (project.owner_id !== user.id) {
          throw phenError(403, 'Só o dono cancela o projeto.', 'forbidden');
        }
        await settleProject(project, 'cancelled');
        return ok({ project: await projectView(
          await db.get('SELECT * FROM phen23_projects WHERE id = ?', [projectId]),
          user.id) });
      }
      const coins = clamp(int(body.coins), 1, cfg.projectCoinsMax);
      const fingerprint = JSON.stringify({ projectId, coins });
      const loaded = await requireSave(user.id);
      if (Math.floor(loaded.save.coins) < coins) {
        throw phenError(409, 'Moedas insuficientes na cidade sincronizada.',
          'insufficient_coins');
      }
      loaded.save.coins = Math.floor(loaded.save.coins) - coins;
      if (await storeSave(user.id, loaded.save,
        `Contribuição ao projeto de ciência colaborativa ${projectId} (escrow)`) === null) {
        throw phenError(422, 'Save fora dos limites após a operação.', 'bad_save');
      }
      await db.run(`INSERT INTO phen23_contributions
        (project_id, user_id, coins, idempotency_key, created_at)
        VALUES (?, ?, ?, ?, ?)`,
      [projectId, user.id, coins, body.idempotencyKey || null, Date.now()]);
      await audit(db, user.id, 'phenomena.project.contribute',
        `${projectId} 🪙${coins}`);
      const view = await projectView(project, user.id);
      let prestige = null;
      let fresh = project;
      if (view.escrowCoins >= Number(project.goal_coins)) {
        prestige = await settleProject(project, 'completed');
        fresh = await db.get('SELECT * FROM phen23_projects WHERE id = ?',
          [projectId]);
      }
      const payload = { ok: true,
        project: await projectView(fresh, user.id), prestige };
      await idemStore(user.id, body.idempotencyKey, fingerprint, payload);
      return { status: 200, body: payload };
    }
    throw phenError(404, 'Rota de fenômenos/ciência avançada não encontrada.', 'not_found');
  }

  async function handle({ method, path, body = {}, user }) {
    const isPost = path.startsWith('/api/phenomena');
    const isAdmin = path.startsWith('/api/admin/phenomena/');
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
        `SELECT * FROM phen23_projects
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
         FROM phen23_contributions c
         JOIN phen23_projects p ON p.id = c.project_id
         WHERE c.user_id = ? AND p.owner_id != ?
           AND p.status IN ('open', 'suspended')`, [userId, userId]);
      let refundTotal = 0;
      for (const c of mine) {
        refundTotal += Math.floor((Number(c.coins) || 0)
          * (100 - PHEN23_LIMITS_SERVER.adminFeePct) / 100);
        await db.run('DELETE FROM phen23_contributions WHERE id = ?',
          [c.id]);
      }
      if (refundTotal > 0) {
        const loaded = await loadSave(userId);
        if (loaded) {
          loaded.save.coins = Math.floor(loaded.save.coins)
            + refundTotal;
          await storeSave(userId, loaded.save,
            'Devolução de escrow de ciência colaborativa (exclusão de conta)');
        }
      }
      await db.run('DELETE FROM phen23_profiles WHERE user_id = ?',
        [userId]);
    });
  }
  return { handle, cleanupUser, settings };
}
