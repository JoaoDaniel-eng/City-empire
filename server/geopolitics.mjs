// City Empire — Fase 12: geopolítica (territórios fictícios, diplomacia,
// conflitos abstratos de gestão, assembleia, crises e ajuda humanitária).
// Módulo autoritativo no servidor, no mesmo padrão de society.mjs/world.mjs:
// o app.mjs apenas delega /api/geopolitics/* e /api/admin/geopolitics/*.
//
// Princípios inegociáveis da fase:
//  - NUNCA combate, nunca destruir cidade nem apagar/roubar progresso;
//    "defesa" é gestão/proteção (reduz impacto econômico de sanções) e
//    segurança interna tem trade-offs explícitos de direitos/qualidade
//    de vida; toda disputa tem resolução diplomática (negociar, mediar,
//    arbitrar, compartilhar, aceitar/recusar);
//  - nada é criado do nada: moedas/recursos saem da cidade sincronizada
//    do doador/investidor ou de escrow já registrado; taxas e sanções são
//    sumidouro transparente registrado; resolução de assembleia NÃO
//    transfere recursos de ninguém;
//  - inteligência só com dados públicos/agregados (civilizações simuladas
//    rotuladas, contagens e índices) — nunca e-mail, moedas privadas ou
//    qualquer dado pessoal de outro jogador;
//  - ranking de influência de jogadores é opt-in; civilizações simuladas
//    vêm do mundo vivo (options.world.getWorldView) com fallback
//    determinístico rotulado se o mundo estiver indisponível;
//  - mutações serializadas por mutex + transação única + idempotência
//    com fingerprint quando o cliente envia chave.
import { audit, notify } from './db.mjs';
import { validateSave } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT } from './ops.mjs';
import { WORLD_COMMODITIES, getSaveStock, adjustSaveStock,
  createWorldState } from './world.mjs';

export const FOREIGN_POLICIES = {
  neutra: 'Neutra',
  aberta_comercial: 'Aberta ao comércio',
  cooperativa: 'Cooperativa',
  protecionista: 'Protecionista',
  tecnologica: 'Tecnológica',
  ambiental: 'Ambiental',
  mediadora: 'Mediadora',
  defensiva: 'Defensiva (proteção)',
};
const POLICY_EFFECTS = {
  neutra: ['Sem bônus nem penalidade: posição equilibrada.'],
  aberta_comercial: ['Diplomacia +4 na influência; maior exposição a sanções (sem redução extra).'],
  cooperativa: ['Cooperação +6 na influência; civilizações aceitam negociar fatias um pouco maiores.'],
  protecionista: ['Proteção +3 pontos contra sanções; diplomacia −4 na influência.'],
  tecnologica: ['Ciência +5 na influência.'],
  ambiental: ['Cultura +4 e estabilidade +2 na influência.'],
  mediadora: ['Diplomacia +6 na influência; civilizações aceitam negociar fatias um pouco maiores.'],
  defensiva: ['Proteção +5 pontos contra sanções (gestão/proteção, sem combate).'],
};
export const CONFLICT_KINDS = {
  tensao: 'Tensão diplomática', embargo: 'Embargo comercial',
  sancao: 'Sanção econômica', bloqueio: 'Bloqueio de rotas (gestão)',
  pressao: 'Pressão internacional',
};
export const PACT_KINDS = {
  defesa: 'Pacto de defesa (proteção)', comercio: 'Pacto de comércio',
  ciencia: 'Pacto de ciência', infraestrutura: 'Pacto de infraestrutura',
  ajuda: 'Pacto de ajuda mútua', mediacao: 'Pacto de mediação',
};
export const CRISIS_KINDS = {
  climatica: 'Crise climática', sanitaria: 'Crise sanitária',
  alimentar: 'Crise alimentar', energetica: 'Crise energética',
  migratoria: 'Crise migratória', infraestrutura: 'Crise de infraestrutura',
};
export const RESOLUTION_KINDS = {
  paz: 'Paz e mediação', comercio: 'Comércio justo', ciencia: 'Ciência aberta',
  ambiente: 'Meio ambiente', ajuda: 'Ajuda humanitária',
  infraestrutura: 'Infraestrutura global', direitos: 'Direitos e qualidade de vida',
};
const INFLUENCE_WEIGHTS = {
  economia: 0.18, ciencia: 0.14, industria: 0.14, diplomacia: 0.12,
  cultura: 0.08, infraestrutura: 0.12, estabilidade: 0.08,
  cooperacao: 0.07, prestigio: 0.07,
};
const PATENT_MILESTONES = [
  { points: 100, name: 'Patente fictícia: Rede de sensores urbanos' },
  { points: 500, name: 'Patente fictícia: Bateria de bairro' },
  { points: 1500, name: 'Patente fictícia: Logística autônoma leve' },
  { points: 4000, name: 'Patente fictícia: Dessalinização modular' },
  { points: 10000, name: 'Patente fictícia: Computação orbital de borda' },
];
const HONESTY_NOTE = 'Territórios e rotas são fictícios; civilizações são '
  + 'simuladas por regras (rotuladas simulated) e jogadores reais só '
  + 'aparecem no ranking de influência se optarem por isso. Conflitos são '
  + 'abstratos/de gestão (sanção, embargo, pressão): nunca há combate, '
  + 'destruição de cidade ou roubo de progresso, e toda disputa pode ser '
  + 'resolvida diplomaticamente.';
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
function geoError(status, message, code, extra = {}) {
  return Object.assign(new Error(message), { status, ...(code ? { code } : {}), extra });
}

// Territórios fictícios estáticos (x/y 0–100 p/ o mapa do cliente).
// seedClaims: fatias iniciais das civilizações simuladas (soma < 100 em
// alguns territórios deixa fatia livre p/ reivindicação sem disputa).
export const GEO_TERRITORIES = [
  { id: 'planalto-ferro', name: 'Planalto do Ferro', region: 'Planalto Central',
    geography: 'Planalto mineral', resource: 'materias_primas',
    route: 'ferrovia-continental', bloc: 'tecnologica', center: 'Forja Alta',
    x: 34, y: 34, seedClaims: [['vila_ferro', 60], ['nova_tecnica', 25]] },
  { id: 'costa-portos', name: 'Costa dos Portos', region: 'Costa Sul',
    geography: 'Litoral com portos', resource: 'industriais',
    route: 'rota-maritima-sul', bloc: 'comercial', center: 'Porto Claro',
    x: 24, y: 74, seedClaims: [['porto_claro', 80]] },
  { id: 'vale-nascentes', name: 'Vale das Nascentes', region: 'Vale Central',
    geography: 'Floresta temperada e nascentes', resource: 'alimentos',
    route: 'estrada-do-vale', bloc: 'verde', center: 'Vale Verde',
    x: 50, y: 56, seedClaims: [['vale_verde', 55], ['alto_serra', 30]] },
  { id: 'planicie-silicio', name: 'Planície do Silício', region: 'Planície Leste',
    geography: 'Planície tecnológica', resource: 'tecnologicos',
    route: 'corredor-digital', bloc: 'tecnologica', center: 'Nova Técnica',
    x: 80, y: 36, seedClaims: [['nova_tecnica', 45], ['vila_ferro', 35]] },
  { id: 'cordilheira-serra', name: 'Cordilheira da Serra', region: 'Cordilheira Norte',
    geography: 'Montanha fria', resource: 'estrategicos',
    route: 'passo-da-serra', bloc: 'verde', center: 'Alto da Serra',
    x: 52, y: 12, seedClaims: [['alto_serra', 90]] },
  { id: 'arquipelago-serena', name: 'Arquipélago Serena', region: 'Ilhas do Sul',
    geography: 'Arquipélago tropical', resource: 'alimentos',
    route: 'rota-maritima-sul', bloc: 'comercial', center: 'Ilha Serena',
    x: 58, y: 88, seedClaims: [['ilhas_livres', 50], ['porto_claro', 20]] },
  { id: 'delta-energia', name: 'Delta da Energia', region: 'Delta Oriental',
    geography: 'Delta fluvial e usinas', resource: 'energia',
    route: 'hidrovia-oriental', bloc: 'comercial', center: 'Foz Serena',
    x: 88, y: 66, seedClaims: [['porto_claro', 35], ['nova_tecnica', 30],
      ['ilhas_livres', 20]] },
  { id: 'bosque-antigo', name: 'Bosque Antigo', region: 'Floresta Ocidental',
    geography: 'Floresta antiga protegida', resource: 'materias_primas',
    route: 'estrada-do-vale', bloc: 'verde', center: 'Bosque Antigo',
    x: 14, y: 40, seedClaims: [['vale_verde', 40], ['alto_serra', 40]] },
];
const GEO_ROUTES = [
  { id: 'ferrovia-continental', name: 'Ferrovia Continental', baseRisk: 22 },
  { id: 'rota-maritima-sul', name: 'Rota Marítima do Sul', baseRisk: 30 },
  { id: 'estrada-do-vale', name: 'Estrada do Vale', baseRisk: 15 },
  { id: 'corredor-digital', name: 'Corredor Digital', baseRisk: 12 },
  { id: 'passo-da-serra', name: 'Passo da Serra', baseRisk: 38 },
  { id: 'hidrovia-oriental', name: 'Hidrovia Oriental', baseRisk: 26 },
];
const GEO_BLOCS = {
  comercial: 'Bloco Comercial', verde: 'Bloco Verde',
  tecnologica: 'Bloco Tecnológico',
};
const territoryById = (id) => GEO_TERRITORIES.find((t) => t.id === id) || null;

// ---------- funções puras (exportadas p/ teste) ----------
// Influência multifatorial: média ponderada dos fatores normalizados
// 0–100 (pesos expostos na API em influenceFormula.weights).
export function influenceScore(factors = {}) {
  let total = 0;
  for (const [key, weight] of Object.entries(INFLUENCE_WEIGHTS)) {
    total += clamp(Number(factors[key]) || 0, 0, 100) * weight;
  }
  return round2(total);
}
// Proteção (gestão, sem combate): reduz o impacto de sanções em até 60%.
export function protectionPct(defense = 0, security = 0, preparedness = 0) {
  return round2(clamp(
    clamp(defense, 0, 100) * 0.30 + clamp(security, 0, 100) * 0.20
    + clamp(preparedness, 0, 100) * 0.10, 0, 60));
}
// Impacto na exportação: intensidade×4%, reduzido pela proteção do alvo
// (redução máxima de 60%).
export function conflictImpactPct(intensity = 1, protection = 0) {
  const base = clamp(int(intensity, 1), 1, 3) * 4;
  return round2(base * (1 - clamp(protection, 0, 60) / 100));
}
const normLog = (value, cap) => round2(clamp(
  100 * Math.log1p(Math.max(0, Number(value) || 0)) / Math.log1p(cap), 0, 100));
const techLevelOf = (techPoints) => clamp(Math.floor(Math.sqrt(
  Math.max(0, Number(techPoints) || 0))), 0, 100);
const patentsOf = (techPoints) => PATENT_MILESTONES
  .filter((p) => techPoints >= p.points).map((p) => p.name);

export function createGeopoliticsService(db, options = {}) {
  const world = options.world || null;
  const filterExtraTerms = options.filterExtraTerms || [];
  let queue = Promise.resolve();
  const withLock = (fn) => {
    const run = queue.then(fn, fn);
    queue = run.catch(() => {});
    return run;
  };
  const DEFAULT_SETTINGS = {
    maxActiveConflicts: 3, coordinatedImpactCapPct: 15, conflictCooldownDays: 7,
  };
  async function settings() {
    const out = { ...DEFAULT_SETTINGS };
    try {
      const rows = await db.all('SELECT key, value FROM geo_settings');
      for (const r of rows) {
        if (r.key in out) {
          const n = Number(r.value);
          if (Number.isFinite(n)) out[r.key] = n;
        }
      }
    } catch { /* tabela ainda inexistente (backup antigo): padrão seguro */ }
    return out;
  }

  // ---------- civilizações simuladas (mundo vivo + fallback) ----------
  let civCache = { at: 0, civs: null };
  function fallbackCivs() {
    return createWorldState({}).civilizations.map((c) => ({
      id: c.id, name: c.name, emoji: c.emoji, capital: c.capital,
      region: c.region, government: c.government, economy: c.economy,
      culture: c.culture, infrastructure: c.infrastructure,
      technology: c.technology, resources: c.resources, trade: c.trade,
      approval: c.approval, population: c.population, simulated: true,
    }));
  }
  async function civs() {
    if (civCache.civs && now() - civCache.at < 15_000) return civCache.civs;
    let list = null;
    if (world && typeof world.getWorldView === 'function') {
      try {
        const view = await world.getWorldView({ historyLimit: 1 });
        if (view && Array.isArray(view.civilizations) && view.civilizations.length) {
          list = view.civilizations.map((c) => ({ ...c, simulated: true }));
        }
      } catch { /* mundo indisponível: fallback determinístico rotulado */ }
    }
    if (!list) list = fallbackCivs();
    civCache = { at: now(), civs: list };
    return list;
  }
  const civById = (list, id) => list.find((c) => c.id === id) || null;
  function civFactors(civ) {
    return {
      economia: round2(clamp(civ.economy, 0, 100)),
      ciencia: round2(clamp(civ.technology, 0, 100)),
      industria: round2(clamp((civ.economy + civ.infrastructure) / 2, 0, 100)),
      diplomacia: round2(clamp(civ.trade, 0, 100)),
      cultura: round2(clamp(civ.culture, 0, 100)),
      infraestrutura: round2(clamp(civ.infrastructure, 0, 100)),
      estabilidade: round2(clamp(civ.approval, 0, 100)),
      cooperacao: round2(clamp((civ.trade + civ.approval) / 2, 0, 100)),
      prestigio: round2(clamp(
        (civ.economy + civ.culture + civ.technology) / 3, 0, 100)),
    };
  }
  const civInfluence = (civ) => influenceScore(civFactors(civ));
  const civProtection = (civ) => round2(clamp(
    (clamp(civ.economy, 0, 100) + clamp(civ.infrastructure, 0, 100)
      + clamp(civ.approval, 0, 100)) / 300 * 60, 0, 60));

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
      VALUES (?, ?, 'geopolitics', ?, ?)`, [userId, revision, reason, now()]);
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at)
        VALUES (?, ?, ?, ?, 'geopolitics', ?)`,
        [userId, revision, JSON.stringify(check.state), check.state.version || 1, now()]);
    } catch { /* histórico nunca derruba a operação */ }
    return revision;
  }
  async function requireSave(userId) {
    const loaded = await loadSave(userId);
    if (!loaded) {
      throw geoError(409,
        'Sincronize sua cidade antes de participar da geopolítica.',
        'no_synced_city');
    }
    return loaded;
  }
  function debitCoins(save, amount) {
    if (Math.floor(save.coins) < amount) {
      throw geoError(409, 'Moedas insuficientes na cidade sincronizada.',
        'insufficient_coins');
    }
    save.coins = Math.floor(save.coins) - amount;
  }
  function creditCoins(save, amount) {
    save.coins = Math.floor(save.coins) + Math.max(0, Math.floor(amount));
  }
  function debitStock(save, resource, qty) {
    if (getSaveStock(save, resource) < qty) {
      throw geoError(409,
        `Estoque sincronizado de ${WORLD_COMMODITIES[resource].name} insuficiente.`,
        'insufficient_stock');
    }
    adjustSaveStock(save, resource, -qty);
  }

  // ---------- perfil / preparo / proteção ----------
  async function ensureProfile(userId) {
    let row = await db.get('SELECT * FROM geo_profiles WHERE user_id = ?', [userId]);
    if (!row) {
      await db.run(`INSERT OR IGNORE INTO geo_profiles
        (user_id, created_at, updated_at) VALUES (?, ?, ?)`,
        [userId, now(), now()]);
      row = await db.get('SELECT * FROM geo_profiles WHERE user_id = ?', [userId]);
    }
    return row;
  }
  async function preparednessOf(userId) {
    try {
      const row = await db.get(
        'SELECT preparedness FROM world_player WHERE user_id = ?', [userId]);
      return row ? clamp(Number(row.preparedness) || 0, 0, 100) : 0;
    } catch { return 0; }
  }
  async function defensePactBonus(userId) {
    const row = await db.get(
      `SELECT COUNT(*) AS n FROM geo_pacts WHERE kind = 'defesa'
       AND status = 'active' AND (ends_at IS NULL OR ends_at > ?)
       AND (proposer_id = ? OR (counterparty_type = 'player' AND counterparty_id = ?))`,
      [now(), userId, String(userId)]);
    return Math.min(10, Number(row.n) * 5);
  }
  async function playerProtection(userId, profile = null) {
    const p = profile || await ensureProfile(userId);
    const preparedness = await preparednessOf(userId);
    const pactBonus = await defensePactBonus(userId);
    const policyBonus = p.foreign_policy === 'defensiva' ? 5
      : p.foreign_policy === 'protecionista' ? 3 : 0;
    const total = round2(clamp(
      protectionPct(p.defense_level, p.security_level, preparedness)
      + pactBonus + policyBonus, 0, 60));
    return { protectionPct: total, preparedness, pactBonus, policyBonus };
  }
  async function exportImpactAgainst(userId, cfg) {
    const row = await db.get(
      `SELECT COALESCE(SUM(export_impact_pct),0) AS s FROM geo_conflicts
       WHERE target_type = 'player' AND target_id = ?
       AND status IN ('active','mediacao','negociacao') AND ends_at > ?`,
      [String(userId), now()]);
    return round2(Math.min(cfg.coordinatedImpactCapPct, Number(row.s) || 0));
  }

  // ---------- histórico / auditoria / idempotência / texto ----------
  async function history(category, title, detail, actorId = null) {
    await db.run(`INSERT INTO geo_history (category, title, detail, actor_id, created_at)
      VALUES (?, ?, ?, ?, ?)`,
      [category, String(title).slice(0, 200), String(detail || '').slice(0, 600),
       actorId, now()]);
  }
  async function idemReplay(userId, key, fingerprint) {
    if (!key) return null;
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, `geo:${key}`]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw geoError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function idemStore(userId, key, fingerprint, body) {
    if (!key) return;
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
      [userId, `geo:${key}`, JSON.stringify({ fingerprint, body }), now()]);
  }
  function ensureCleanText(text) {
    const check = checkMessage(text, filterExtraTerms);
    if (!check.ok) {
      throw geoError(400,
        FILTER_REASON_TEXT[check.reasons[0]] || 'Texto não permitido.',
        'content_filter');
    }
  }
  async function playerName(userId) {
    const row = await db.get('SELECT display_name FROM users WHERE id = ?', [userId]);
    return row ? row.display_name : `Jogador ${userId}`;
  }
  async function claimantName(list, type, id) {
    if (type === 'civ') {
      const civ = civById(list, id);
      return civ ? civ.name : String(id);
    }
    return playerName(int(id));
  }

  // ---------- seed preguiçoso/idempotente + vencimentos ----------
  async function ensureSeed() {
    const seeded = await db.get(
      "SELECT value FROM geo_settings WHERE key = 'seeded_v1'");
    if (!seeded) {
      for (const t of GEO_TERRITORIES) {
        for (const [civId, share] of t.seedClaims) {
          await db.run(`INSERT OR IGNORE INTO geo_territory_claims
            (territory_id, claimant_type, claimant_id, share_pct, created_at, updated_at)
            VALUES (?, 'civ', ?, ?, ?, ?)`, [t.id, civId, share, now(), now()]);
        }
      }
      await db.run(`INSERT OR IGNORE INTO geo_settings (key, value)
        VALUES ('seeded_v1', '1')`);
      await history('fundacao', 'Mapa geopolítico aberto',
        'Territórios fictícios com fatias iniciais das civilizações simuladas; '
        + 'fatias livres podem ser reivindicadas e disputas são diplomáticas.');
    }
    // 1 crise inicial rotativa por semana (seed_key único = idempotente).
    const week = Math.floor(now() / (7 * DAY));
    const kinds = Object.keys(CRISIS_KINDS);
    const kind = kinds[week % kinds.length];
    const territory = GEO_TERRITORIES[week % GEO_TERRITORIES.length];
    const inserted = await db.run(`INSERT OR IGNORE INTO geo_crises
      (kind, title, region, severity, goal_coins, seed_key, ends_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [kind, `${CRISIS_KINDS[kind]} em ${territory.region}`, territory.region,
       1 + (week % 3), 20000, `seed-${week}`, now() + 14 * DAY, now()]);
    if (inserted.changes) {
      await history('crise', `${CRISIS_KINDS[kind]} em ${territory.region}`,
        'Crise fictícia rotativa: ajuda é voluntária, registrada e sai da '
        + 'cidade sincronizada de quem ajuda.');
    }
  }
  async function expireDue() {
    await db.run(`UPDATE geo_conflicts SET status = 'expired', closed_at = ?
      WHERE status IN ('active','mediacao','negociacao') AND ends_at <= ?`,
      [now(), now()]);
    await db.run(`UPDATE geo_pacts SET status = 'expired', updated_at = ?
      WHERE status = 'active' AND ends_at IS NOT NULL AND ends_at <= ?`,
      [now(), now()]);
    await db.run(`UPDATE geo_crises SET status = 'expired'
      WHERE status = 'open' AND ends_at <= ?`, [now()]);
  }
  async function stabilityIndex() {
    const count = async (sql, params = []) => Number((await db.get(sql, params)).n);
    const conflicts = await count(
      `SELECT COUNT(*) AS n FROM geo_conflicts
       WHERE status IN ('active','mediacao','negociacao') AND ends_at > ?`, [now()]);
    const disputes = await count(
      `SELECT COUNT(*) AS n FROM geo_disputes
       WHERE status IN ('open','negociacao','mediacao')`);
    const crisisSeverity = Number((await db.get(
      `SELECT COALESCE(SUM(severity),0) AS s FROM geo_crises WHERE status = 'open'`)).s);
    return round2(clamp(88 - conflicts * 3 - disputes * 2 - crisisSeverity * 2, 5, 100));
  }

  // ---------- visões ----------
  async function territoriesView(list, viewerId = null) {
    const claims = await db.all(
      'SELECT * FROM geo_territory_claims ORDER BY territory_id, share_pct DESC');
    const names = new Map();
    for (const c of claims) {
      const key = `${c.claimant_type}:${c.claimant_id}`;
      if (!names.has(key)) {
        names.set(key, await claimantName(list, c.claimant_type, c.claimant_id));
      }
    }
    return GEO_TERRITORIES.map((t) => {
      const mine = claims.filter((c) => c.territory_id === t.id);
      const claimed = mine.reduce((s, c) => s + Number(c.share_pct), 0);
      const view = {
        id: t.id, name: t.name, region: t.region, geography: t.geography,
        resource: t.resource, route: t.route, bloc: t.bloc, center: t.center,
        x: t.x, y: t.y, freeSharePct: round2(clamp(100 - claimed, 0, 100)),
        claims: mine.map((c) => ({
          claimantType: c.claimant_type,
          claimantId: c.claimant_type === 'player'
            ? int(c.claimant_id) : c.claimant_id,
          claimantName: names.get(`${c.claimant_type}:${c.claimant_id}`),
          sharePct: round2(Number(c.share_pct)),
        })),
      };
      if (viewerId) {
        const own = mine.find((c) => c.claimant_type === 'player'
          && c.claimant_id === String(viewerId));
        view.mySharePct = own ? round2(Number(own.share_pct)) : 0;
      }
      return view;
    });
  }
  function blocsView(territories) {
    return Object.entries(GEO_BLOCS).map(([id, name]) => ({
      id, name,
      territories: territories.filter((t) => t.bloc === id).map((t) => t.id),
    }));
  }
  async function routesView() {
    const stability = await stabilityIndex();
    const activeConflicts = Number((await db.get(
      `SELECT COUNT(*) AS n FROM geo_conflicts
       WHERE status IN ('active','mediacao','negociacao') AND ends_at > ?`,
      [now()])).n);
    return GEO_ROUTES.map((r) => {
      const risk = round2(clamp(
        r.baseRisk + activeConflicts * 2 + (100 - stability) * 0.2, 0, 95));
      return { id: r.id, name: r.name, riskPct: risk,
        status: risk >= 60 ? 'risco alto' : risk >= 35 ? 'risco moderado' : 'estável',
        territories: GEO_TERRITORIES.filter((t) => t.route === r.id)
          .map((t) => t.id) };
    });
  }
  async function disputeView(list, d) {
    const territory = territoryById(d.territory_id);
    return {
      id: d.id, territoryId: d.territory_id,
      territoryName: territory ? territory.name : d.territory_id,
      claimantId: d.claimant_id,
      claimantName: await playerName(d.claimant_id),
      respondentType: d.respondent_type,
      respondentId: d.respondent_type === 'player'
        ? int(d.respondent_id) : d.respondent_id,
      respondentName: await claimantName(list, d.respondent_type, d.respondent_id),
      kind: d.kind, status: d.status,
      proposedShare: round2(Number(d.proposed_share)),
      mediationShare: d.mediation_share === null
        ? null : round2(Number(d.mediation_share)),
      resolution: d.resolution, createdAt: d.created_at,
      updatedAt: d.updated_at, closedAt: d.closed_at,
    };
  }
  async function conflictView(list, c) {
    return {
      id: c.id, initiatorId: c.initiator_id,
      initiatorName: await playerName(c.initiator_id),
      targetType: c.target_type,
      targetId: c.target_type === 'player' ? int(c.target_id) : c.target_id,
      targetName: await claimantName(list, c.target_type, c.target_id),
      kind: c.kind, kindLabel: CONFLICT_KINDS[c.kind] || c.kind,
      intensity: c.intensity, status: c.status, reason: c.reason,
      exportImpactPct: round2(Number(c.export_impact_pct)),
      endsAt: c.ends_at, createdAt: c.created_at, closedAt: c.closed_at,
    };
  }
  async function pactView(list, p) {
    return {
      id: p.id, proposerId: p.proposer_id,
      proposerName: await playerName(p.proposer_id),
      counterpartyType: p.counterparty_type,
      counterpartyId: p.counterparty_type === 'player'
        ? int(p.counterparty_id) : p.counterparty_id,
      counterpartyName: await claimantName(
        list, p.counterparty_type, p.counterparty_id),
      kind: p.kind, kindLabel: PACT_KINDS[p.kind] || p.kind,
      status: p.status, durationDays: p.duration_days,
      startsAt: p.starts_at, endsAt: p.ends_at, createdAt: p.created_at,
    };
  }
  function crisisView(c) {
    return {
      id: c.id, kind: c.kind, kindLabel: CRISIS_KINDS[c.kind] || c.kind,
      title: c.title, region: c.region, severity: c.severity,
      status: c.status, goalCoins: c.goal_coins, raisedCoins: c.raised_coins,
      endsAt: c.ends_at, createdAt: c.created_at, resolvedAt: c.resolved_at,
    };
  }
  async function resolutionView(r, viewerId) {
    const tally = await db.all(
      `SELECT vote, COALESCE(SUM(weight),0) AS w FROM geo_resolution_votes
       WHERE resolution_id = ? GROUP BY vote`, [r.id]);
    const playerYes = Number(tally.find((t) => t.vote === 'sim')?.w || 0);
    const playerNo = Number(tally.find((t) => t.vote === 'nao')?.w || 0);
    const mine = viewerId ? await db.get(
      `SELECT vote, weight FROM geo_resolution_votes
       WHERE resolution_id = ? AND user_id = ?`, [r.id, viewerId]) : null;
    return {
      id: r.id, authorId: r.author_id,
      authorName: await playerName(r.author_id),
      title: r.title, body: r.body, kind: r.kind,
      kindLabel: RESOLUTION_KINDS[r.kind] || r.kind,
      status: r.status, quorumPct: Number(r.quorum_pct), endsAt: r.ends_at,
      yesWeight: round2(playerYes + Number(r.civ_yes_weight || 0)),
      noWeight: round2(playerNo + Number(r.civ_no_weight || 0)),
      playerYesWeight: round2(playerYes), playerNoWeight: round2(playerNo),
      civYesWeight: round2(Number(r.civ_yes_weight || 0)),
      civNoWeight: round2(Number(r.civ_no_weight || 0)),
      myVote: mine ? mine.vote : null,
      myVoteWeight: mine ? round2(Number(mine.weight)) : null,
      result: r.result, createdAt: r.created_at, closedAt: r.closed_at,
    };
  }

  // ---------- influência de jogadores (agregados, sem dado privado) ----------
  async function playerInfluenceRows(onlyOptIn, viewerId = null) {
    // Agregações separadas com GROUP BY (sem subquery correlacionada:
    // compatível com SQLite, Postgres e pg-mem dos testes).
    const rows = await db.all(
      `SELECT u.id AS userId, u.display_name AS displayName,
        c.level AS cityLevel, c.population AS cityPopulation,
        c.development AS cityDevelopment, c.economy AS cityEconomy,
        c.achievements AS cityAchievements,
        g.foreign_policy AS foreignPolicy, g.defense_level AS defenseLevel,
        g.security_level AS securityLevel, g.tech_points AS techPoints,
        g.influence_opt_in AS influenceOptIn,
        COALESCE(w.preparedness, 0) AS preparedness
       FROM users u
       LEFT JOIN cities c ON c.user_id = u.id
       LEFT JOIN geo_profiles g ON g.user_id = u.id
       LEFT JOIN world_player w ON w.user_id = u.id
       WHERE u.role = 'player'
       ${onlyOptIn ? 'AND COALESCE(g.influence_opt_in, 0) = 1' : ''}
       ${viewerId ? 'AND u.id = ?' : ''}`,
      viewerId ? [viewerId] : []);
    const aggregate = async (sql, keyOf) => {
      const map = new Map();
      for (const row of await db.all(sql)) {
        const key = String(keyOf(row));
        map.set(key, (map.get(key) || 0) + Number(row.n || 0));
      }
      return map;
    };
    const pacts = await aggregate(
      `SELECT proposer_id AS uid, COUNT(*) AS n FROM geo_pacts
       WHERE status = 'active' GROUP BY proposer_id`, (r) => r.uid);
    for (const [key, n] of await aggregate(
      `SELECT counterparty_id AS uid, COUNT(*) AS n FROM geo_pacts
       WHERE status = 'active' AND counterparty_type = 'player'
       GROUP BY counterparty_id`, (r) => r.uid)) {
      pacts.set(key, (pacts.get(key) || 0) + n);
    }
    const treaties = await aggregate(
      `SELECT proposer_id AS uid, COUNT(*) AS n FROM soc_treaties
       WHERE status = 'active' GROUP BY proposer_id`, (r) => r.uid);
    for (const [key, n] of await aggregate(
      `SELECT counterparty_id AS uid, COUNT(*) AS n FROM soc_treaties
       WHERE status = 'active' GROUP BY counterparty_id`, (r) => r.uid)) {
      treaties.set(key, (treaties.get(key) || 0) + n);
    }
    const aidCoins = await aggregate(
      `SELECT donor_id AS uid, COALESCE(SUM(coins),0) AS n FROM geo_aid
       GROUP BY donor_id`, (r) => r.uid);
    const claimShare = await aggregate(
      `SELECT claimant_id AS uid, COALESCE(SUM(share_pct),0) AS n
       FROM geo_territory_claims WHERE claimant_type = 'player'
       GROUP BY claimant_id`, (r) => r.uid);
    const reputationDelta = await aggregate(
      `SELECT user_id AS uid, COALESCE(SUM(delta),0) AS n
       FROM soc_reputation_events GROUP BY user_id`, (r) => r.uid);
    for (const r of rows) {
      const key = String(r.userId);
      r.pacts = pacts.get(key) || 0;
      r.treaties = treaties.get(key) || 0;
      r.aidCoins = aidCoins.get(key) || 0;
      r.claimShare = claimShare.get(key) || 0;
      r.reputationDelta = reputationDelta.get(key) || 0;
    }
    return rows.map((r) => {
      const reputation = clamp(50 + Number(r.reputationDelta || 0), 0, 100);
      const factors = {
        economia: round2(clamp(normLog(r.cityEconomy, 50_000_000) * 0.8
          + clamp(Number(r.cityLevel) || 0, 0, 20) * 1.0
          - Math.max(0, (Number(r.defenseLevel) || 0) - 80) * 0.3, 0, 100)),
        ciencia: round2(clamp(normLog(r.techPoints, 10000) * 0.85
          + normLog(r.cityAchievements, 100) * 0.15
          + (r.foreignPolicy === 'tecnologica' ? 5 : 0), 0, 100)),
        industria: round2(clamp(normLog(r.cityDevelopment, 5000) * 0.6
          + normLog(r.cityPopulation, 100000) * 0.4, 0, 100)),
        diplomacia: round2(clamp(15 + Number(r.pacts || 0) * 12
          + Number(r.treaties || 0) * 8
          + (r.foreignPolicy === 'mediadora' ? 6
            : r.foreignPolicy === 'aberta_comercial' ? 4
            : r.foreignPolicy === 'protecionista' ? -4 : 0), 0, 100)),
        cultura: round2(clamp(normLog(r.cityAchievements, 100) * 0.6
          + clamp(Number(r.cityLevel) || 0, 0, 20) * 2
          + (r.foreignPolicy === 'ambiental' ? 4 : 0), 0, 100)),
        infraestrutura: round2(clamp(normLog(r.cityDevelopment, 5000) * 0.7
          + normLog(r.cityPopulation, 100000) * 0.3, 0, 100)),
        estabilidade: round2(clamp(reputation * 0.7
          + clamp(Number(r.preparedness) || 0, 0, 100) * 0.3
          - Math.max(0, (Number(r.securityLevel) || 0) - 70) * 0.5
          + (r.foreignPolicy === 'ambiental' ? 2 : 0), 0, 100)),
        cooperacao: round2(clamp(10 + normLog(r.aidCoins, 100000) * 0.6
          + Number(r.pacts || 0) * 8
          + (r.foreignPolicy === 'cooperativa' ? 6 : 0), 0, 100)),
        prestigio: round2(clamp(clamp(Number(r.cityLevel) || 0, 0, 20) * 2.5
          + normLog(r.cityAchievements, 100) * 0.3
          + clamp(Number(r.claimShare) || 0, 0, 100) * 0.2, 0, 100)),
      };
      return {
        type: 'player', id: r.userId, name: r.displayName,
        score: influenceScore(factors), factors, simulated: false,
        techPoints: round2(Number(r.techPoints) || 0),
        techLevel: techLevelOf(r.techPoints),
        patents: patentsOf(Number(r.techPoints) || 0),
        influenceOptIn: !!Number(r.influenceOptIn),
      };
    });
  }
  async function influenceRanking(list) {
    const civEntries = list.map((civ) => {
      const factors = civFactors(civ);
      return { type: 'civ', id: civ.id, name: civ.name,
        score: influenceScore(factors), factors, simulated: true };
    });
    const playerEntries = (await playerInfluenceRows(true))
      .map(({ type, id, name, score, factors, simulated }) =>
        ({ type, id, name, score, factors, simulated }));
    return [...civEntries, ...playerEntries]
      .sort((a, b) => b.score - a.score).slice(0, 50);
  }
  async function myInfluence(userId) {
    const rows = await playerInfluenceRows(false, userId);
    return rows[0] || { score: 0, factors: {}, techPoints: 0, techLevel: 0,
      patents: [], influenceOptIn: false };
  }

  // ---------- inteligência (só dados públicos/agregados) ----------
  async function intelligenceView(list, userId, cfg) {
    const routes = await routesView();
    const stability = await stabilityIndex();
    const myImpact = await exportImpactAgainst(userId, cfg);
    const activeConflicts = Number((await db.get(
      `SELECT COUNT(*) AS n FROM geo_conflicts
       WHERE status IN ('active','mediacao','negociacao') AND ends_at > ?`,
      [now()])).n);
    const openDisputes = Number((await db.get(
      `SELECT COUNT(*) AS n FROM geo_disputes
       WHERE status IN ('open','negociacao','mediacao')`)).n);
    const crises = await db.all(
      "SELECT * FROM geo_crises WHERE status = 'open' ORDER BY severity DESC, ends_at LIMIT 5");
    const avgApproval = list.length
      ? list.reduce((s, c) => s + clamp(c.approval, 0, 100), 0) / list.length : 50;
    const avgTrade = list.length
      ? list.reduce((s, c) => s + clamp(c.trade, 0, 100), 0) / list.length : 50;
    const risks = [];
    if (myImpact > 0) {
      risks.push({ level: myImpact >= 10 ? 'alto' : 'moderado',
        title: 'Sanções ativas contra suas exportações',
        detail: `Impacto coordenado atual de ${myImpact}% na taxa de `
          + `exportação do marketplace (teto de ${cfg.coordinatedImpactCapPct}%). `
          + 'Defesa/segurança/preparo e pactos de defesa reduzem; cessação reverte.',
        uncertainty: 'Baixa: valor calculado das sanções registradas no servidor.' });
    }
    risks.push({ level: stability < 55 ? 'alto' : stability < 75 ? 'moderado' : 'baixo',
      title: 'Estabilidade global',
      detail: `Índice de estabilidade em ${stability}/100 com ${activeConflicts} `
        + `conflito(s) abstrato(s) ativo(s) e ${openDisputes} disputa(s) aberta(s) `
        + '(contagens agregadas, sem dados pessoais).',
      uncertainty: 'Média: índice é uma estimativa de gestão a partir de contagens públicas.' });
    for (const route of routes.filter((r) => r.riskPct >= 45)) {
      risks.push({ level: route.riskPct >= 60 ? 'alto' : 'moderado',
        title: `Rota sob pressão: ${route.name}`,
        detail: `Risco estimado de ${route.riskPct}% para exportações por esta rota fictícia.`,
        uncertainty: 'Alta: projeção determinística simples, não é previsão real.' });
    }
    const alerts = crises.map((c) => ({
      level: c.severity >= 3 ? 'alto' : c.severity === 2 ? 'moderado' : 'baixo',
      title: c.title,
      detail: `Meta de ajuda voluntária: ${c.raised_coins}/${c.goal_coins} moedas `
        + `registradas até ${new Date(c.ends_at).toISOString().slice(0, 10)}.`,
      uncertainty: 'Baixa: valores registrados das contribuições.',
    }));
    const forecasts = [
      { level: avgTrade >= 55 ? 'baixo' : 'moderado',
        title: 'Comércio entre civilizações simuladas',
        detail: `Comércio médio das civilizações simuladas em ${round2(avgTrade)}/100; `
          + (avgTrade >= 55
            ? 'ambiente favorável a pactos comerciais.'
            : 'ambiente cauteloso para novos pactos comerciais.'),
        uncertainty: 'Alta: civilizações são simuladas por regras; trate como cenário de jogo.' },
      { level: avgApproval >= 55 ? 'baixo' : 'moderado',
        title: 'Aprovação média das civilizações simuladas',
        detail: `Aprovação média em ${round2(avgApproval)}/100; negociações tendem a `
          + (avgApproval >= 55 ? 'ser mais receptivas.' : 'exigir mediação e fatias menores.'),
        uncertainty: 'Alta: estimativa agregada de dados simulados públicos.' },
    ];
    return { risks, alerts, forecasts, routes,
      note: 'Inteligência apenas com dados públicos/agregados e das '
        + 'civilizações simuladas; nenhum e-mail, moeda privada ou dado '
        + 'pessoal de outro jogador é usado ou exibido.' };
  }

  async function mapView(list) {
    const territories = await territoriesView(list);
    return {
      ok: true, territories, blocs: blocsView(territories),
      routes: await routesView(), stabilityIndex: await stabilityIndex(),
      honestyNote: HONESTY_NOTE,
    };
  }

  async function overviewView(list, user, cfg) {
    const profile = await ensureProfile(user.id);
    const protection = await playerProtection(user.id, profile);
    const influence = await myInfluence(user.id);
    const territories = await territoriesView(list, user.id);
    const disputes = await db.all(
      `SELECT * FROM geo_disputes
       WHERE claimant_id = ? OR (respondent_type = 'player' AND respondent_id = ?)
          OR status IN ('open','negociacao','mediacao')
       ORDER BY id DESC LIMIT 50`, [user.id, String(user.id)]);
    const conflicts = await db.all(
      `SELECT * FROM geo_conflicts
       WHERE initiator_id = ?
          OR (target_type = 'player' AND target_id = ?)
          OR status IN ('active','mediacao','negociacao')
       ORDER BY id DESC LIMIT 50`, [user.id, String(user.id)]);
    const pacts = await db.all(
      `SELECT * FROM geo_pacts
       WHERE proposer_id = ?
          OR (counterparty_type = 'player' AND counterparty_id = ?)
       ORDER BY id DESC LIMIT 50`, [user.id, String(user.id)]);
    const resolutions = await db.all(
      'SELECT * FROM geo_resolutions ORDER BY id DESC LIMIT 20');
    const crises = await db.all(
      `SELECT * FROM geo_crises WHERE status = 'open' ORDER BY ends_at LIMIT 10`);
    const historyRows = await db.all(
      `SELECT id, category, title, detail, created_at AS createdAt
       FROM geo_history ORDER BY id DESC LIMIT 50`);
    const appeals = await db.all(
      `SELECT id, kind, entity_id AS entityId, reason, status, resolution,
              created_at AS createdAt
       FROM geo_appeals WHERE user_id = ? ORDER BY id DESC LIMIT 20`, [user.id]);
    const stability = await stabilityIndex();
    const optInPlayers = await playerInfluenceRows(true);
    const techRace = [
      ...list.map((civ) => ({
        type: 'civ', id: civ.id, name: civ.name,
        techLevel: Math.round(clamp(civ.technology, 0, 100)),
        techPoints: Math.round(clamp(civ.technology, 0, 100) ** 2),
        patents: Math.floor(clamp(civ.technology, 0, 100) / 15),
        simulated: true,
      })),
      ...optInPlayers.map((p) => ({
        type: 'player', id: p.id, name: p.name, techLevel: p.techLevel,
        techPoints: p.techPoints, patents: p.patents.length, simulated: false,
      })),
    ].sort((a, b) => b.techLevel - a.techLevel || b.techPoints - a.techPoints);
    if (!techRace.some((e) => e.type === 'player' && e.id === user.id)) {
      techRace.push({ type: 'player', id: user.id, name: user.display_name,
        techLevel: influence.techLevel, techPoints: influence.techPoints,
        patents: influence.patents.length, simulated: false });
      techRace.sort((a, b) => b.techLevel - a.techLevel
        || b.techPoints - a.techPoints);
    }
    const defense = round2(Number(profile.defense_level) || 0);
    const security = round2(Number(profile.security_level) || 0);
    return {
      ok: true, serverNow: now(), honestyNote: HONESTY_NOTE,
      me: {
        foreignPolicy: profile.foreign_policy,
        policyLabel: FOREIGN_POLICIES[profile.foreign_policy] || profile.foreign_policy,
        policyChangedAt: profile.policy_changed_at,
        policyCooldownUntil: profile.policy_changed_at
          ? profile.policy_changed_at + DAY : null,
        defenseLevel: defense, securityLevel: security,
        techPoints: round2(Number(profile.tech_points) || 0),
        techLevel: techLevelOf(profile.tech_points),
        patents: patentsOf(Number(profile.tech_points) || 0),
        preparedness: protection.preparedness,
        protectionPct: protection.protectionPct,
        excessDefenseNote: defense > 80
          ? 'Defesa acima de 80: retorno decrescente e custo de oportunidade '
            + 'para a economia (fator economia da influência é reduzido). '
            + 'Defesa aqui é gestão/proteção, nunca combate.'
          : security > 70
            ? 'Segurança interna acima de 70: trade-off com direitos e '
              + 'qualidade de vida (fator estabilidade da influência é reduzido).'
            : null,
        influence: { score: influence.score, factors: influence.factors },
        influenceOptIn: !!Number(profile.influence_opt_in),
        exportImpactPct: await exportImpactAgainst(user.id, cfg),
      },
      policies: FOREIGN_POLICIES,
      territories,
      influenceRanking: await influenceRanking(list),
      influenceFormula: {
        weights: INFLUENCE_WEIGHTS,
        note: 'Influência = média ponderada de fatores normalizados 0–100 '
          + '(escala logarítmica onde há valores brutos). Jogadores só '
          + 'aparecem no ranking com opt-in; civilizações são simuladas.',
      },
      disputes: await Promise.all(disputes.map((d) => disputeView(list, d))),
      conflicts: await Promise.all(conflicts.map((c) => conflictView(list, c))),
      pacts: await Promise.all(pacts.map((p) => pactView(list, p))),
      assembly: {
        resolutions: await Promise.all(
          resolutions.map((r) => resolutionView(r, user.id))),
        stabilityIndex: stability,
      },
      crises: crises.map(crisisView),
      techRace,
      intelligence: await intelligenceView(list, user.id, cfg),
      history: historyRows,
      appeals,
      limits: {
        maxActiveConflicts: cfg.maxActiveConflicts,
        coordinatedImpactCapPct: cfg.coordinatedImpactCapPct,
        conflictCooldownDays: cfg.conflictCooldownDays,
      },
    };
  }

  // ---------- fatias territoriais / disputas ----------
  async function claimRow(territoryId, type, id) {
    return db.get(
      `SELECT * FROM geo_territory_claims
       WHERE territory_id = ? AND claimant_type = ? AND claimant_id = ?`,
      [territoryId, type, String(id)]);
  }
  async function claimShare(territoryId, type, id) {
    const row = await claimRow(territoryId, type, id);
    return row ? Number(row.share_pct) : 0;
  }
  async function setClaim(territoryId, type, id, share) {
    const value = round2(clamp(share, 0, 100));
    if (value <= 0) {
      await db.run(
        `DELETE FROM geo_territory_claims
         WHERE territory_id = ? AND claimant_type = ? AND claimant_id = ?`,
        [territoryId, type, String(id)]);
      return 0;
    }
    const existing = await claimRow(territoryId, type, id);
    if (existing) {
      await db.run(
        `UPDATE geo_territory_claims SET share_pct = ?, updated_at = ?
         WHERE id = ?`, [value, now(), existing.id]);
    } else {
      await db.run(
        `INSERT INTO geo_territory_claims
         (territory_id, claimant_type, claimant_id, share_pct, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [territoryId, type, String(id), value, now(), now()]);
    }
    return value;
  }
  // Transfere fatia do respondente p/ o reivindicante até finalShare
  // (nunca além da fatia do respondente; cidade/progresso intactos).
  async function applyDisputeOutcome(dispute, finalShare, status, resolution) {
    const claimantCurrent = await claimShare(
      dispute.territory_id, 'player', dispute.claimant_id);
    const respondentCurrent = await claimShare(
      dispute.territory_id, dispute.respondent_type, dispute.respondent_id);
    const target = clamp(finalShare, claimantCurrent,
      claimantCurrent + respondentCurrent);
    const moved = round2(target - claimantCurrent);
    await setClaim(dispute.territory_id, 'player', dispute.claimant_id, target);
    await setClaim(dispute.territory_id, dispute.respondent_type,
      dispute.respondent_id, respondentCurrent - moved);
    await db.run(
      `UPDATE geo_disputes SET status = ?, resolution = ?, updated_at = ?,
       closed_at = ? WHERE id = ?`,
      [status, resolution, now(), now(), dispute.id]);
    return { moved, finalShare: round2(target) };
  }
  async function influenceOf(list, type, id) {
    if (type === 'civ') {
      const civ = civById(list, id);
      return civ ? civInfluence(civ) : 50;
    }
    return (await myInfluence(int(id))).score;
  }
  // Limiar determinístico de aceitação de uma civilização simulada:
  // fatia atual do reivindicante + fração da fatia da civ, ajustada pela
  // diferença de influência e pela política externa do reivindicante.
  async function civAcceptThreshold(list, dispute) {
    const claimantCurrent = await claimShare(
      dispute.territory_id, 'player', dispute.claimant_id);
    const respondentShare = await claimShare(
      dispute.territory_id, dispute.respondent_type, dispute.respondent_id);
    const claimantInf = await influenceOf(list, 'player', dispute.claimant_id);
    const respondentInf = await influenceOf(
      list, dispute.respondent_type, dispute.respondent_id);
    const profile = await ensureProfile(dispute.claimant_id);
    const policyBonus = ['mediadora', 'cooperativa'].includes(profile.foreign_policy)
      ? 0.05 : 0;
    const fraction = clamp(0.25 + (claimantInf - respondentInf) / 200
      + policyBonus, 0.10, 0.55);
    return round2(claimantCurrent
      + Math.max(5, respondentShare * fraction));
  }

  // ---------- roteamento ----------
  async function handle({ method, path, url, body = {}, user }) {
    const isGeo = path.startsWith('/api/geopolitics/');
    const isAdminGeo = path.startsWith('/api/admin/geopolitics/');
    if (!isGeo && !isAdminGeo) return null;
    const list = await civs();
    const ok = (payload, status = 200) => ({ status, body: { ok: true, ...payload } });
    try {
      // Mapa público (sem auth): territórios fictícios e fatias públicas.
      if (method === 'GET' && path === '/api/geopolitics/map') {
        return await withLock(() => db.transaction(async () => {
          await ensureSeed(); await expireDue();
          return { status: 200, body: await mapView(list) };
        }));
      }
      if (!user) return { status: 401, body: { error: 'Faça login para continuar.' } };
      if (isAdminGeo && user.role !== 'admin') {
        return { status: 403, body: { error: 'Acesso restrito à administração.' } };
      }
      return await withLock(() => db.transaction(async () => {
        await ensureSeed(); await expireDue();
        const cfg = await settings();
        return route({ method, path, body, user, list, cfg, ok });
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

  async function route({ method, path, body, user, list, cfg, ok }) {
    if (method === 'GET' && path === '/api/geopolitics/overview') {
      return { status: 200, body: await overviewView(list, user, cfg) };
    }

    // ----- política externa (cooldown 24h; 1ª troca livre) -----
    if (method === 'PUT' && path === '/api/geopolitics/policy') {
      const policy = FOREIGN_POLICIES[body.policy] ? body.policy : null;
      if (!policy) throw geoError(400, 'Política externa inválida.');
      const profile = await ensureProfile(user.id);
      if (profile.foreign_policy !== policy && profile.policy_changed_at
          && now() - profile.policy_changed_at < DAY) {
        throw geoError(409,
          'Política externa em cooldown de 24h entre trocas.',
          'policy_cooldown',
          { policyCooldownUntil: profile.policy_changed_at + DAY });
      }
      if (profile.foreign_policy !== policy) {
        await db.run(
          `UPDATE geo_profiles SET foreign_policy = ?, policy_changed_at = ?,
           updated_at = ? WHERE user_id = ?`, [policy, now(), now(), user.id]);
        await history('politica', `${user.display_name} adotou política ${FOREIGN_POLICIES[policy]}`,
          'Troca registrada; efeitos estimados na resposta e no overview.', user.id);
        await audit(db, user.id, 'geopolitics.policy', policy);
      }
      return ok({ foreignPolicy: policy, policyLabel: FOREIGN_POLICIES[policy],
        policyCooldownUntil: now() + DAY,
        effects: { estimated: POLICY_EFFECTS[policy],
          explanation: 'Efeitos de gestão/influência/proteção estimados; '
            + 'nenhum recurso é criado ou transferido pela troca de política.' } });
    }
    if (method === 'PUT' && path === '/api/geopolitics/influence-opt-in') {
      const optIn = body.optIn === true || body.optIn === 1;
      await ensureProfile(user.id);
      await db.run(
        `UPDATE geo_profiles SET influence_opt_in = ?, updated_at = ?
         WHERE user_id = ?`, [optIn ? 1 : 0, now(), user.id]);
      await audit(db, user.id, 'geopolitics.influence-opt-in', String(optIn));
      return ok({ influenceOptIn: optIn,
        note: optIn
          ? 'Você aparece no ranking público de influência (fatores agregados).'
          : 'Você saiu do ranking público de influência; seu score continua visível só para você.' });
    }

    // ----- investimento: defesa / segurança / tecnologia -----
    if (method === 'POST' && path === '/api/geopolitics/invest') {
      const area = ['defesa', 'seguranca', 'tecnologia'].includes(body.area)
        ? body.area : null;
      const coins = int(body.coins);
      if (!area || coins < 1 || coins > 1_000_000) {
        throw geoError(400,
          'Informe area (defesa|seguranca|tecnologia) e coins entre 1 e 1.000.000.');
      }
      const fingerprint = `invest:${area}:${coins}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const profile = await ensureProfile(user.id);
      const loaded = await requireSave(user.id);
      let spent = coins;
      let level; let points; let catchUpMultiplier = 1;
      const estimated = [];
      if (area === 'tecnologia') {
        const currentPoints = Number(profile.tech_points) || 0;
        const currentLevel = techLevelOf(currentPoints);
        const civLevels = list.map((c) => clamp(c.technology, 0, 100))
          .sort((a, b) => a - b);
        const median = civLevels.length
          ? civLevels[Math.floor(civLevels.length / 2)] : 50;
        catchUpMultiplier = currentLevel < median
          ? round2(clamp(1 + (median - currentLevel) / Math.max(1, median), 1, 2))
          : 1;
        points = round2((coins / 50) * catchUpMultiplier);
        const newPoints = round2(currentPoints + points);
        debitCoins(loaded.save, spent);
        const revision = await storeSave(user.id, loaded.save,
          'geopolitics-invest-tecnologia');
        if (revision === null) throw geoError(422, 'Save inválido.');
        await db.run(
          `UPDATE geo_profiles SET tech_points = ?, patents_json = ?,
           updated_at = ? WHERE user_id = ?`,
          [newPoints, JSON.stringify(patentsOf(newPoints)), now(), user.id]);
        level = techLevelOf(newPoints);
        estimated.push(`+${points} pontos de tecnologia`
          + (catchUpMultiplier > 1
            ? ` (catch-up ×${catchUpMultiplier}: abaixo da mediana das civilizações simuladas)`
            : ' (sem catch-up: no nível ou acima da mediana simulada)'));
        const newPatents = patentsOf(newPoints)
          .filter((p) => !patentsOf(currentPoints).includes(p));
        if (newPatents.length) estimated.push(`Nova(s) patente(s) fictícia(s): ${newPatents.join('; ')}`);
      } else {
        const column = area === 'defesa' ? 'defense_level' : 'security_level';
        const current = clamp(Number(profile[column]) || 0, 0, 100);
        if (current >= 100) {
          throw geoError(409, `Nível de ${area} já está no teto (100).`, 'level_cap');
        }
        // Retorno decrescente: custo marginal 200 + 40×nível (integral).
        const neededForCap = Math.ceil(200 * (100 - current)
          + 20 * (10000 - current * current));
        spent = Math.min(coins, neededForCap);
        const gain = spent >= neededForCap ? 100 - current
          : (Math.sqrt((200 + 40 * current) ** 2 + 80 * spent)
            - (200 + 40 * current)) / 40;
        level = round2(clamp(current + gain, 0, 100));
        points = round2(level - current);
        debitCoins(loaded.save, spent);
        const revision = await storeSave(user.id, loaded.save,
          `geopolitics-invest-${area}`);
        if (revision === null) throw geoError(422, 'Save inválido.');
        await db.run(
          `UPDATE geo_profiles SET ${column} = ?, updated_at = ? WHERE user_id = ?`,
          [level, now(), user.id]);
        estimated.push(area === 'defesa'
          ? `Defesa (gestão/proteção) ${round2(current)} → ${level}: reduz o impacto de sanções, sem combate.`
          : `Segurança interna ${round2(current)} → ${level}: reduz impacto de sanções; acima de 70 há trade-off com direitos/qualidade de vida.`);
        if (spent < coins) {
          estimated.push(`Teto de 100 atingido: só ${spent} moedas foram debitadas.`);
        }
      }
      const fresh = await ensureProfile(user.id);
      const protection = await playerProtection(user.id, fresh);
      await history('investimento',
        `${user.display_name} investiu em ${area}`,
        `${spent} moedas da cidade sincronizada (sumidouro de gestão registrado).`,
        user.id);
      await audit(db, user.id, 'geopolitics.invest', `${area}:${spent}`);
      const response = { ok: true, area, spent, level, points,
        techPoints: round2(Number(fresh.tech_points) || 0),
        techLevel: techLevelOf(fresh.tech_points),
        patents: patentsOf(Number(fresh.tech_points) || 0),
        catchUpMultiplier,
        protectionPct: protection.protectionPct,
        effects: { estimated,
          explanation: 'Moedas debitadas da cidade sincronizada; retorno '
            + 'decrescente por nível e teto de 100 em defesa/segurança. '
            + 'Proteção reduz o impacto de sanções em até 60%.' } };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 200, body: response };
    }

    // ----- reivindicação territorial -----
    const claimMatch = path.match(/^\/api\/geopolitics\/territories\/([\w-]+)\/claim$/);
    if (method === 'POST' && claimMatch) {
      const territory = territoryById(claimMatch[1]);
      if (!territory) throw geoError(404, 'Território fictício não encontrado.');
      const sharePct = clamp(Number(body.sharePct) || 0, 0, 50);
      if (!(sharePct >= 1)) {
        throw geoError(400, 'Informe sharePct entre 1 e 50 (fatia adicional desejada).');
      }
      await ensureProfile(user.id);
      const claims = await db.all(
        'SELECT * FROM geo_territory_claims WHERE territory_id = ? ORDER BY share_pct DESC',
        [territory.id]);
      const claimed = claims.reduce((s, c) => s + Number(c.share_pct), 0);
      const free = round2(clamp(100 - claimed, 0, 100));
      const myShare = await claimShare(territory.id, 'player', user.id);
      if (free >= sharePct) {
        const granted = await setClaim(
          territory.id, 'player', user.id, myShare + sharePct);
        await history('territorio',
          `${user.display_name} reivindicou fatia livre de ${territory.name}`,
          `+${sharePct}% de fatia livre concedida (total ${granted}%). Nenhuma cidade foi afetada.`,
          user.id);
        await audit(db, user.id, 'geopolitics.claim.free',
          `${territory.id}:${sharePct}`);
        return ok({ dispute: null, granted: true, grantedShare: sharePct,
          mySharePct: granted,
          effects: { estimated: [`Fatia livre de ${sharePct}% concedida em ${territory.name}.`],
            explanation: 'Havia fatia livre suficiente: sem disputa e sem tirar fatia de ninguém.' } }, 201);
      }
      const respondent = claims.find((c) => !(c.claimant_type === 'player'
        && c.claimant_id === String(user.id)));
      if (!respondent) throw geoError(409, 'Sem detentor para disputar neste território.');
      const open = await db.get(
        `SELECT id FROM geo_disputes WHERE territory_id = ? AND claimant_id = ?
         AND status IN ('open','negociacao','mediacao')`, [territory.id, user.id]);
      if (open) {
        throw geoError(409, 'Você já tem uma disputa aberta neste território.',
          'dispute_open', { disputeId: open.id });
      }
      const proposedShare = round2(clamp(myShare + sharePct, 0, 100));
      const info = await db.run(
        `INSERT INTO geo_disputes
         (territory_id, claimant_id, respondent_type, respondent_id, kind,
          proposed_share, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'territorial', ?, ?, ?)`,
        [territory.id, user.id, respondent.claimant_type,
         respondent.claimant_id, proposedShare, now(), now()]);
      const dispute = await db.get('SELECT * FROM geo_disputes WHERE id = ?',
        [Number(info.lastInsertRowid)]);
      await history('disputa',
        `Disputa diplomática aberta em ${territory.name}`,
        `${user.display_name} propõe chegar a ${proposedShare}% de fatia; `
        + 'resolução por negociação, mediação, arbitragem ou compartilhamento.',
        user.id);
      await audit(db, user.id, 'geopolitics.dispute.open',
        `${territory.id}:${proposedShare}`);
      if (respondent.claimant_type === 'player') {
        await notify(db, int(respondent.claimant_id), 'news',
          'Disputa territorial diplomática',
          `${user.display_name} abriu uma disputa por fatia de ${territory.name}. `
          + 'Você pode aceitar, recusar, negociar, mediar ou compartilhar.');
      }
      return ok({ dispute: await disputeView(list, dispute), granted: false,
        effects: { estimated: [
          `Disputa aberta contra o maior detentor; proposta de ${proposedShare}% de fatia total.`],
          explanation: 'Nenhuma fatia muda até uma resolução diplomática; '
            + 'cidades e progresso nunca são afetados.' } }, 201);
    }

    // ----- ações em disputa -----
    const disputeAction = path.match(/^\/api\/geopolitics\/disputes\/(\d+)\/action$/);
    if (method === 'POST' && disputeAction) {
      const dispute = await db.get('SELECT * FROM geo_disputes WHERE id = ?',
        [Number(disputeAction[1])]);
      if (!dispute) throw geoError(404, 'Disputa não encontrada.');
      if (!['open', 'negociacao', 'mediacao'].includes(dispute.status)) {
        throw geoError(409, 'Disputa já encerrada.');
      }
      const action = body.action;
      if (!['negociar', 'aceitar', 'recusar', 'mediar', 'arbitrar', 'compartilhar']
        .includes(action)) {
        throw geoError(400,
          'Ação inválida (negociar|aceitar|recusar|mediar|arbitrar|compartilhar).');
      }
      const isClaimant = dispute.claimant_id === user.id;
      const isRespondent = dispute.respondent_type === 'player'
        && int(dispute.respondent_id) === user.id;
      const isParty = isClaimant || isRespondent;
      const territory = territoryById(dispute.territory_id);
      const territoryName = territory ? territory.name : dispute.territory_id;
      const claimantCurrent = await claimShare(
        dispute.territory_id, 'player', dispute.claimant_id);
      let effects = { estimated: [], explanation: '' };

      if (action === 'aceitar') {
        if (dispute.status === 'mediacao') {
          if (!isParty) throw geoError(403, 'Só as partes aceitam a mediação.');
          const column = isClaimant
            ? 'mediation_claimant_ok' : 'mediation_respondent_ok';
          await db.run(`UPDATE geo_disputes SET ${column} = 1, updated_at = ?
            WHERE id = ?`, [now(), dispute.id]);
          const fresh = await db.get(
            'SELECT * FROM geo_disputes WHERE id = ?', [dispute.id]);
          if (fresh.mediation_claimant_ok && fresh.mediation_respondent_ok) {
            const outcome = await applyDisputeOutcome(fresh,
              Number(fresh.mediation_share), 'resolved',
              `Mediação aceita pelas partes: fatia final de ${fresh.mediation_share}%.`);
            effects = { estimated: [`Mediação aplicada: +${outcome.moved}% de fatia ao reivindicante.`],
              explanation: 'Divisão mediada registrada; nenhuma cidade foi afetada.' };
            await history('disputa', `Mediação concluída em ${territoryName}`,
              effects.estimated[0], user.id);
          } else {
            effects = { estimated: ['Aceite registrado; aguardando a outra parte.'],
              explanation: 'A mediação só é aplicada com o aceite das duas partes.' };
          }
        } else {
          if (!isRespondent) {
            throw geoError(403, 'Só o respondente jogador aceita a proposta.');
          }
          const outcome = await applyDisputeOutcome(dispute,
            Number(dispute.proposed_share), 'resolved',
            `Proposta aceita pelo respondente: fatia final de ${dispute.proposed_share}%.`);
          effects = { estimated: [`Proposta aceita: +${outcome.moved}% de fatia ao reivindicante.`],
            explanation: 'Transferência de fatia acordada e registrada; cidades intactas.' };
          await history('disputa', `Disputa resolvida em ${territoryName}`,
            effects.estimated[0], user.id);
        }
      } else if (action === 'recusar') {
        if (!isRespondent) {
          throw geoError(403, 'Só o respondente jogador recusa a proposta.');
        }
        if (dispute.status === 'mediacao') {
          await db.run(
            `UPDATE geo_disputes SET status = 'open', mediation_share = NULL,
             mediation_claimant_ok = 0, mediation_respondent_ok = 0,
             updated_at = ? WHERE id = ?`, [now(), dispute.id]);
          effects = { estimated: ['Mediação recusada; disputa volta a aberta.'],
            explanation: 'Negociar, arbitrar ou compartilhar continuam disponíveis.' };
        } else {
          await db.run(
            `UPDATE geo_disputes SET status = 'rejected',
             resolution = 'Proposta recusada pelo respondente; nenhuma fatia mudou.',
             updated_at = ?, closed_at = ? WHERE id = ?`,
            [now(), now(), dispute.id]);
          effects = { estimated: ['Proposta recusada; nenhuma fatia mudou.'],
            explanation: 'Recusa encerra esta proposta sem penalidade nem perda.' };
          await history('disputa', `Proposta recusada em ${territoryName}`,
            effects.estimated[0], user.id);
        }
      } else if (action === 'negociar') {
        if (!isParty) throw geoError(403, 'Só as partes negociam a fatia.');
        const sharePct = Number(body.sharePct);
        if (!(sharePct > claimantCurrent && sharePct <= 100)) {
          throw geoError(400,
            `Informe sharePct (fatia final desejada) acima de ${round2(claimantCurrent)} e até 100.`);
        }
        if (dispute.respondent_type === 'civ') {
          const threshold = await civAcceptThreshold(list, dispute);
          if (sharePct <= threshold) {
            const outcome = await applyDisputeOutcome(dispute, sharePct,
              'resolved',
              `Negociação aceita pela civilização simulada: fatia final de ${round2(sharePct)}%.`);
            effects = { estimated: [`Civilização simulada aceitou: +${outcome.moved}% de fatia.`],
              explanation: `Aceite determinístico por influência/relação (limiar ${threshold}%).` };
            await history('disputa', `Negociação concluída em ${territoryName}`,
              effects.estimated[0], user.id);
          } else {
            await db.run(
              `UPDATE geo_disputes SET status = 'negociacao', proposed_share = ?,
               resolution = ?, updated_at = ? WHERE id = ?`,
              [threshold,
               `Contraproposta da civilização simulada: até ${threshold}% de fatia final.`,
               now(), dispute.id]);
            effects = { estimated: [`Contraproposta registrada: até ${threshold}% de fatia final.`],
              explanation: 'Limiar determinístico por influência/relação; '
                + 'negocie até esse valor, peça mediação/arbitragem ou compartilhe.' };
          }
        } else {
          await db.run(
            `UPDATE geo_disputes SET status = 'negociacao', proposed_share = ?,
             updated_at = ? WHERE id = ?`,
            [round2(sharePct), now(), dispute.id]);
          effects = { estimated: [`Nova proposta de ${round2(sharePct)}% registrada.`],
            explanation: 'O respondente jogador pode aceitar, recusar ou contrapropor.' };
          await notify(db, int(dispute.respondent_id), 'news',
            'Nova proposta em disputa territorial',
            `Proposta de ${round2(sharePct)}% de fatia final em ${territoryName}.`);
        }
      } else if (action === 'mediar') {
        const delta = Math.max(0, Number(dispute.proposed_share) - claimantCurrent);
        const mediationShare = round2(claimantCurrent + delta / 2);
        let claimantOk = isClaimant ? 1 : 0;
        let respondentOk = isRespondent ? 1 : 0;
        if (dispute.respondent_type === 'civ') {
          const threshold = await civAcceptThreshold(list, dispute);
          respondentOk = mediationShare <= threshold ? 1 : 0;
        }
        await db.run(
          `UPDATE geo_disputes SET status = 'mediacao', mediation_share = ?,
           mediation_claimant_ok = ?, mediation_respondent_ok = ?,
           resolution = ?, updated_at = ? WHERE id = ?`,
          [mediationShare, claimantOk, respondentOk,
           `Proposta de mediação: divisão da parte disputada, fatia final de ${mediationShare}%.`,
           now(), dispute.id]);
        const fresh = await db.get(
          'SELECT * FROM geo_disputes WHERE id = ?', [dispute.id]);
        if (fresh.mediation_claimant_ok && fresh.mediation_respondent_ok) {
          const outcome = await applyDisputeOutcome(fresh, mediationShare,
            'resolved',
            `Mediação aceita: fatia final de ${mediationShare}%.`);
          effects = { estimated: [`Mediação aplicada: +${outcome.moved}% de fatia ao reivindicante.`],
            explanation: 'Divisão mediada da parte disputada, registrada no histórico.' };
          await history('disputa', `Mediação concluída em ${territoryName}`,
            effects.estimated[0], user.id);
        } else {
          effects = { estimated: [`Proposta de mediação registrada: fatia final de ${mediationShare}%.`],
            explanation: dispute.respondent_type === 'civ' && !respondentOk
              ? 'A civilização simulada não aceitou esta divisão pelo limiar '
                + 'determinístico; negocie uma fatia menor ou peça arbitragem.'
              : 'As partes aceitam a mediação com a ação aceitar.' };
          await history('disputa', `Mediação proposta em ${territoryName}`,
            effects.estimated[0], user.id);
        }
      } else if (action === 'arbitrar') {
        const claimantInf = await influenceOf(list, 'player', dispute.claimant_id);
        const respondentInf = await influenceOf(
          list, dispute.respondent_type, dispute.respondent_id);
        const delta = Math.max(0, Number(dispute.proposed_share) - claimantCurrent);
        const fraction = clamp(0.5 + (claimantInf - respondentInf) / 200, 0.2, 0.8);
        const finalShare = round2(claimantCurrent + delta * fraction);
        const outcome = await applyDisputeOutcome(dispute, finalShare,
          'resolved',
          `Arbitragem determinística (influência ${round2(claimantInf)} × `
          + `${round2(respondentInf)}): fatia final de ${finalShare}%.`);
        effects = { estimated: [`Arbitragem decidiu: +${outcome.moved}% de fatia ao reivindicante.`],
          explanation: 'Decisão determinística por influência e fatia atual; '
            + 'encerrada sem afetar cidades nem moedas.' };
        await history('disputa', `Arbitragem concluída em ${territoryName}`,
          effects.estimated[0], user.id);
      } else if (action === 'compartilhar') {
        if (!isParty && dispute.respondent_type !== 'civ') {
          throw geoError(403, 'Só as partes propõem administração compartilhada.');
        }
        const delta = Math.max(0, Number(dispute.proposed_share) - claimantCurrent);
        const finalShare = round2(claimantCurrent + delta / 2);
        const outcome = await applyDisputeOutcome(dispute, finalShare,
          'resolved',
          `Administração compartilhada 50/50 da parte disputada: fatia final de ${finalShare}%.`);
        effects = { estimated: [`Administração compartilhada: +${outcome.moved}% de fatia ao reivindicante, restante com o respondente.`],
          explanation: 'Divisão igual da parte disputada; cidades e progresso intactos.' };
        await history('disputa', `Território compartilhado em ${territoryName}`,
          effects.estimated[0], user.id);
      }
      const fresh = await db.get('SELECT * FROM geo_disputes WHERE id = ?',
        [dispute.id]);
      await audit(db, user.id, 'geopolitics.dispute.action',
        `${dispute.id}:${action}:${fresh.status}`);
      return ok({ dispute: await disputeView(list, fresh), effects });
    }

    // ----- conflitos abstratos (sanção/embargo/pressão; sem combate) -----
    if (method === 'POST' && path === '/api/geopolitics/conflicts') {
      const targetType = ['player', 'civ'].includes(body.targetType)
        ? body.targetType : null;
      const kind = CONFLICT_KINDS[body.kind] ? body.kind : null;
      const intensity = clamp(int(body.intensity, 1), 1, 3);
      const reason = cleanText(body.reason, 300);
      if (!targetType || !kind || body.targetId === undefined) {
        throw geoError(400,
          'Informe targetType (player|civ), targetId e kind válido.');
      }
      if (reason) ensureCleanText(reason);
      let targetName; let targetProtection;
      if (targetType === 'player') {
        const targetId = int(body.targetId);
        if (targetId === user.id) {
          throw geoError(400, 'Você não pode abrir conflito contra si mesmo.');
        }
        const target = await db.get(
          "SELECT id, display_name FROM users WHERE id = ? AND role = 'player'",
          [targetId]);
        if (!target) throw geoError(404, 'Jogador alvo não encontrado.');
        targetName = target.display_name;
        targetProtection = (await playerProtection(targetId)).protectionPct;
        body.targetId = targetId;
      } else {
        const civ = civById(list, String(body.targetId));
        if (!civ) throw geoError(404, 'Civilização simulada não encontrada.');
        targetName = civ.name;
        targetProtection = civProtection(civ);
        body.targetId = civ.id;
      }
      const activeCount = Number((await db.get(
        `SELECT COUNT(*) AS n FROM geo_conflicts WHERE initiator_id = ?
         AND status IN ('active','mediacao','negociacao') AND ends_at > ?`,
        [user.id, now()])).n);
      if (activeCount >= cfg.maxActiveConflicts) {
        throw geoError(429,
          `Limite de ${cfg.maxActiveConflicts} conflitos ativos por iniciador.`,
          'conflict_limit');
      }
      const duplicate = await db.get(
        `SELECT id FROM geo_conflicts WHERE initiator_id = ?
         AND target_type = ? AND target_id = ?
         AND status IN ('active','mediacao','negociacao') AND ends_at > ?`,
        [user.id, targetType, String(body.targetId), now()]);
      if (duplicate) {
        throw geoError(409, 'Já existe um conflito ativo seu contra este alvo.',
          'conflict_duplicate', { conflictId: duplicate.id });
      }
      const lastClosed = await db.get(
        `SELECT closed_at FROM geo_conflicts WHERE initiator_id = ?
         AND target_type = ? AND target_id = ? AND closed_at IS NOT NULL
         ORDER BY closed_at DESC LIMIT 1`,
        [user.id, targetType, String(body.targetId)]);
      if (lastClosed
          && now() - lastClosed.closed_at < cfg.conflictCooldownDays * DAY) {
        throw geoError(409,
          `Cooldown de ${cfg.conflictCooldownDays} dias para novo conflito contra o mesmo alvo.`,
          'conflict_cooldown',
          { cooldownUntil: lastClosed.closed_at + cfg.conflictCooldownDays * DAY });
      }
      const impact = conflictImpactPct(intensity, targetProtection);
      const info = await db.run(
        `INSERT INTO geo_conflicts
         (initiator_id, target_type, target_id, kind, intensity, reason,
          export_impact_pct, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, targetType, String(body.targetId), kind, intensity, reason,
         impact, now() + 14 * DAY, now()]);
      const conflict = await db.get('SELECT * FROM geo_conflicts WHERE id = ?',
        [Number(info.lastInsertRowid)]);
      const coordinated = targetType === 'player'
        ? await exportImpactAgainst(int(body.targetId), cfg) : impact;
      await history('conflito',
        `${CONFLICT_KINDS[kind]} contra ${targetName}`,
        `Intensidade ${intensity}; impacto estimado de ${impact}% nas `
        + `exportações (proteção do alvo ${targetProtection}%, teto `
        + `coordenado ${cfg.coordinatedImpactCapPct}%). Conflito abstrato/de `
        + 'gestão, sem combate; cessação/mediação revertem o efeito.', user.id);
      await audit(db, user.id, 'geopolitics.conflict.open',
        `${kind}:${targetType}:${body.targetId}:${intensity}`);
      if (targetType === 'player') {
        await notify(db, int(body.targetId), 'news',
          `${CONFLICT_KINDS[kind]} contra suas exportações`,
          `Impacto estimado de ${impact}% na taxa de exportação por 14 dias `
          + '(teto coordenado aplicado). Você pode negociar, pedir mediação '
          + 'ou apelar; sua cidade não é afetada.');
      }
      return ok({ conflict: await conflictView(list, conflict),
        effects: { estimated: [
          `Impacto de ${impact}% na exportação do alvo por 14 dias `
          + `(intensidade ${intensity}×4% reduzido pela proteção de ${targetProtection}%).`,
          `Impacto coordenado total contra o alvo: ${coordinated}% (teto ${cfg.coordinatedImpactCapPct}%).`],
          explanation: 'Efeito mecânico: soma-se à taxa de exportação do '
            + 'marketplace como sumidouro transparente registrado na '
            + 'transação; cessação/mediação revertem. Sem combate e sem '
            + 'destruir cidade ou progresso.' } }, 201);
    }
    const conflictAction = path.match(/^\/api\/geopolitics\/conflicts\/(\d+)\/action$/);
    if (method === 'POST' && conflictAction) {
      const conflict = await db.get('SELECT * FROM geo_conflicts WHERE id = ?',
        [Number(conflictAction[1])]);
      if (!conflict) throw geoError(404, 'Conflito não encontrado.');
      if (!['active', 'mediacao', 'negociacao'].includes(conflict.status)) {
        throw geoError(409, 'Conflito já encerrado.');
      }
      const action = body.action;
      if (!['cessar', 'mediar', 'negociar'].includes(action)) {
        throw geoError(400, 'Ação inválida (cessar|mediar|negociar).');
      }
      const isInitiator = conflict.initiator_id === user.id;
      const isTarget = conflict.target_type === 'player'
        && int(conflict.target_id) === user.id;
      let effects;
      if (action === 'cessar') {
        if (!isInitiator && !isTarget && user.role !== 'admin') {
          throw geoError(403, 'Só iniciador, alvo ou admin cessam o conflito.');
        }
        await db.run(
          `UPDATE geo_conflicts SET status = 'ceased', closed_at = ?,
           closed_by = ? WHERE id = ?`, [now(), user.id, conflict.id]);
        effects = { estimated: ['Conflito cessado; efeito na exportação revertido.'],
          explanation: 'A taxa adicional de sanção deixa de ser aplicada '
            + 'imediatamente; cooldown do par passa a valer.' };
        await history('conflito', 'Conflito cessado diplomaticamente',
          `${CONFLICT_KINDS[conflict.kind] || conflict.kind} encerrado por `
          + `${user.display_name}; efeito revertido.`, user.id);
      } else if (action === 'mediar') {
        if (isInitiator || isTarget) {
          throw geoError(403, 'Mediação é proposta por um terceiro.');
        }
        await db.run(
          "UPDATE geo_conflicts SET status = 'mediacao' WHERE id = ?",
          [conflict.id]);
        effects = { estimated: ['Mediação proposta: iniciador ou alvo aceita com a ação cessar.'],
          explanation: 'Enquanto em mediação o efeito continua, dentro do teto coordenado.' };
        await history('conflito', 'Mediação proposta em conflito',
          `${user.display_name} propôs cessação mediada.`, user.id);
        await notify(db, conflict.initiator_id, 'news',
          'Proposta de mediação em conflito',
          'Um terceiro propôs cessação mediada; aceite com a ação cessar.');
      } else {
        if (!isInitiator && !isTarget) {
          throw geoError(403, 'Só iniciador ou alvo negociam o conflito.');
        }
        await db.run(
          "UPDATE geo_conflicts SET status = 'negociacao' WHERE id = ?",
          [conflict.id]);
        effects = { estimated: ['Negociação aberta; cessação encerra e reverte o efeito.'],
          explanation: 'Negociar não transfere recursos; qualquer acordo é '
            + 'registrado e a cessação é a saída diplomática.' };
        await history('conflito', 'Negociação aberta em conflito',
          `${user.display_name} abriu negociação diplomática.`, user.id);
      }
      const fresh = await db.get('SELECT * FROM geo_conflicts WHERE id = ?',
        [conflict.id]);
      await audit(db, user.id, 'geopolitics.conflict.action',
        `${conflict.id}:${action}:${fresh.status}`);
      return ok({ conflict: await conflictView(list, fresh), effects });
    }

    // ----- pactos -----
    if (method === 'POST' && path === '/api/geopolitics/pacts') {
      const counterpartyType = ['player', 'civ'].includes(body.counterpartyType)
        ? body.counterpartyType : null;
      const kind = PACT_KINDS[body.kind] ? body.kind : null;
      const durationDays = clamp(int(body.durationDays, 30), 7, 90);
      if (!counterpartyType || !kind || body.counterpartyId === undefined) {
        throw geoError(400,
          'Informe counterpartyType (player|civ), counterpartyId e kind válido.');
      }
      let counterpartyName;
      if (counterpartyType === 'player') {
        const counterpartyId = int(body.counterpartyId);
        if (counterpartyId === user.id) {
          throw geoError(400, 'Você não pode firmar pacto consigo mesmo.');
        }
        const target = await db.get(
          "SELECT id, display_name FROM users WHERE id = ? AND role = 'player'",
          [counterpartyId]);
        if (!target) throw geoError(404, 'Jogador não encontrado.');
        counterpartyName = target.display_name;
        body.counterpartyId = counterpartyId;
      } else {
        const civ = civById(list, String(body.counterpartyId));
        if (!civ) throw geoError(404, 'Civilização simulada não encontrada.');
        counterpartyName = civ.name;
        body.counterpartyId = civ.id;
      }
      const duplicate = await db.get(
        `SELECT id FROM geo_pacts WHERE proposer_id = ?
         AND counterparty_type = ? AND counterparty_id = ? AND kind = ?
         AND status IN ('pending','active')`,
        [user.id, counterpartyType, String(body.counterpartyId), kind]);
      if (duplicate) {
        throw geoError(409, 'Já existe pacto pendente/ativo deste tipo com esta parte.',
          'pact_duplicate', { pactId: duplicate.id });
      }
      let status = 'pending';
      let startsAt = null; let endsAt = null;
      if (counterpartyType === 'civ') {
        const civ = civById(list, String(body.counterpartyId));
        const myInf = (await myInfluence(user.id)).score;
        const profile = await ensureProfile(user.id);
        const accepts = ['ajuda', 'ciencia', 'mediacao'].includes(kind)
          || (kind === 'comercio' && (myInf >= 25 || civ.trade >= 60))
          || (kind === 'defesa'
            && (Number(profile.defense_level) >= 10 || myInf >= 30))
          || (kind === 'infraestrutura' && myInf >= 20);
        status = accepts ? 'active' : 'rejected';
        if (accepts) { startsAt = now(); endsAt = now() + durationDays * DAY; }
      }
      const info = await db.run(
        `INSERT INTO geo_pacts
         (proposer_id, counterparty_type, counterparty_id, kind, status,
          duration_days, starts_at, ends_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, counterpartyType, String(body.counterpartyId), kind, status,
         durationDays, startsAt, endsAt, now(), now()]);
      const pact = await db.get('SELECT * FROM geo_pacts WHERE id = ?',
        [Number(info.lastInsertRowid)]);
      await history('pacto',
        `${PACT_KINDS[kind]} com ${counterpartyName}: ${status}`,
        status === 'active'
          ? 'Pacto ativo registrado; pacto de defesa aumenta a proteção (limitado).'
          : status === 'rejected'
            ? 'Civilização simulada recusou deterministicamente (relação/influência).'
            : 'Proposta aguardando aceite da outra parte.', user.id);
      await audit(db, user.id, 'geopolitics.pact.create',
        `${kind}:${counterpartyType}:${body.counterpartyId}:${status}`);
      if (counterpartyType === 'player') {
        await notify(db, int(body.counterpartyId), 'news',
          'Proposta de pacto', `${user.display_name} propôs ${PACT_KINDS[kind]}.`);
      }
      return ok({ pact: await pactView(list, pact),
        effects: { estimated: [status === 'active'
          ? (kind === 'defesa'
            ? 'Proteção +5 pontos enquanto ativo (bônus de pactos limitado a +10).'
            : 'Influência diplomática/cooperação aumentam enquanto ativo.')
          : status === 'rejected'
            ? 'Recusado pela civilização simulada; tente ajuda/ciência ou aumente sua influência.'
            : 'Aguardando aceite; nenhum efeito até ativar.'],
          explanation: 'Pactos não transferem recursos automaticamente.' } }, 201);
    }
    const pactAction = path.match(/^\/api\/geopolitics\/pacts\/(\d+)\/action$/);
    if (method === 'POST' && pactAction) {
      const pact = await db.get('SELECT * FROM geo_pacts WHERE id = ?',
        [Number(pactAction[1])]);
      if (!pact) throw geoError(404, 'Pacto não encontrado.');
      const action = body.action;
      if (!['aceitar', 'recusar', 'sair'].includes(action)) {
        throw geoError(400, 'Ação inválida (aceitar|recusar|sair).');
      }
      const isProposer = pact.proposer_id === user.id;
      const isCounterparty = pact.counterparty_type === 'player'
        && int(pact.counterparty_id) === user.id;
      if (action === 'aceitar' || action === 'recusar') {
        if (!isCounterparty || pact.status !== 'pending') {
          throw geoError(403, 'Só a contraparte jogador responde a pacto pendente.');
        }
        const status = action === 'aceitar' ? 'active' : 'rejected';
        await db.run(
          `UPDATE geo_pacts SET status = ?, starts_at = ?, ends_at = ?,
           updated_at = ? WHERE id = ?`,
          [status, status === 'active' ? now() : null,
           status === 'active' ? now() + pact.duration_days * DAY : null,
           now(), pact.id]);
      } else {
        if (!isProposer && !isCounterparty) {
          throw geoError(403, 'Só as partes saem do pacto.');
        }
        if (!['pending', 'active'].includes(pact.status)) {
          throw geoError(409, 'Pacto já encerrado.');
        }
        await db.run(
          `UPDATE geo_pacts SET status = 'ended', ends_at = ?, updated_at = ?
           WHERE id = ?`, [now(), now(), pact.id]);
      }
      const fresh = await db.get('SELECT * FROM geo_pacts WHERE id = ?', [pact.id]);
      await history('pacto', `${PACT_KINDS[pact.kind] || pact.kind}: ${fresh.status}`,
        `Ação ${action} de ${user.display_name} registrada.`, user.id);
      await audit(db, user.id, 'geopolitics.pact.action',
        `${pact.id}:${action}:${fresh.status}`);
      const protection = await playerProtection(user.id);
      return ok({ pact: await pactView(list, fresh),
        protectionPct: protection.protectionPct,
        effects: { estimated: [`Pacto ${fresh.status}; sua proteção atual é ${protection.protectionPct}%.`],
          explanation: 'Sair encerra o efeito do pacto sem penalidade nem perda de progresso.' } });
    }

    // ----- assembleia global -----
    if (method === 'POST' && path === '/api/geopolitics/assembly/resolutions') {
      const kind = RESOLUTION_KINDS[body.kind] ? body.kind : null;
      const title = cleanText(body.title, 120);
      const text = cleanText(body.body, 1000);
      if (!kind || title.length < 3) {
        throw geoError(400, 'Informe kind válido e título com ao menos 3 caracteres.');
      }
      ensureCleanText(title); if (text) ensureCleanText(text);
      const quorumPct = clamp(Number(body.quorumPct) || 50, 1, 100);
      const days = clamp(int(body.days, 7), 1, 30);
      const info = await db.run(
        `INSERT INTO geo_resolutions
         (author_id, title, body, kind, quorum_pct, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [user.id, title, text, kind, quorumPct, now() + days * DAY, now()]);
      const resolution = await db.get(
        'SELECT * FROM geo_resolutions WHERE id = ?',
        [Number(info.lastInsertRowid)]);
      await history('assembleia', `Resolução proposta: ${title}`,
        'Votação com peso anti-manipulação; mesmo aprovada, nenhuma '
        + 'resolução transfere recursos de ninguém.', user.id);
      await audit(db, user.id, 'geopolitics.resolution.create', title);
      return ok({ resolution: await resolutionView(resolution, user.id) }, 201);
    }
    const voteMatch = path.match(
      /^\/api\/geopolitics\/assembly\/resolutions\/(\d+)\/vote$/);
    if (method === 'POST' && voteMatch) {
      const resolution = await db.get(
        'SELECT * FROM geo_resolutions WHERE id = ?', [Number(voteMatch[1])]);
      if (!resolution) throw geoError(404, 'Resolução não encontrada.');
      if (resolution.status !== 'open' || resolution.ends_at <= now()) {
        throw geoError(409, 'Votação encerrada.');
      }
      const vote = ['sim', 'nao'].includes(body.vote) ? body.vote : null;
      if (!vote) throw geoError(400, 'Vote sim ou nao.');
      // Peso anti-manipulação: conta nova pesa 0,25; cresce com idade da
      // conta e reputação até 1. Um voto por conta (pode trocar o voto).
      const ageDays = Math.max(0, (now() - user.created_at) / DAY);
      const repRow = await db.get(
        `SELECT COALESCE(SUM(delta),0) AS s FROM soc_reputation_events
         WHERE user_id = ?`, [user.id]);
      const reputation = clamp(50 + Number(repRow.s || 0), 0, 100);
      const weight = round2(clamp(
        0.25 + Math.min(0.5, ageDays / 30 * 0.5)
        + clamp((reputation - 50) / 100, -0.25, 0.25), 0.25, 1));
      await db.run(
        `INSERT INTO geo_resolution_votes (resolution_id, user_id, vote, weight, created_at)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(resolution_id, user_id) DO UPDATE SET
           vote = excluded.vote, weight = excluded.weight`,
        [resolution.id, user.id, vote, weight, now()]);
      await audit(db, user.id, 'geopolitics.resolution.vote',
        `${resolution.id}:${vote}:${weight}`);
      return ok({ resolution: await resolutionView(resolution, user.id),
        weight,
        note: 'Peso anti-manipulação: conta nova 0,25, até 1 com idade/reputação. Um voto por conta.' });
    }
    const closeMatch = path.match(
      /^\/api\/geopolitics\/assembly\/resolutions\/(\d+)\/close$/);
    if (method === 'POST' && closeMatch) {
      const resolution = await db.get(
        'SELECT * FROM geo_resolutions WHERE id = ?', [Number(closeMatch[1])]);
      if (!resolution) throw geoError(404, 'Resolução não encontrada.');
      if (resolution.status !== 'open') {
        throw geoError(409, 'Resolução já encerrada.');
      }
      if (resolution.author_id !== user.id && user.role !== 'admin'
          && resolution.ends_at > now()) {
        throw geoError(403,
          'Só o autor ou admin encerra antes do prazo; depois qualquer um fecha.');
      }
      const metricOf = (civ) => ({
        comercio: civ.trade, ciencia: civ.technology, ambiente: civ.resources,
        ajuda: civ.approval, paz: civ.approval,
        infraestrutura: civ.infrastructure, direitos: civ.culture,
      }[resolution.kind] ?? civ.approval);
      let civYes = 0; let civNo = 0;
      for (const civ of list) {
        if (clamp(metricOf(civ), 0, 100) >= 50) civYes += 0.5;
        else civNo += 0.5;
      }
      const tally = await db.all(
        `SELECT vote, COALESCE(SUM(weight),0) AS w FROM geo_resolution_votes
         WHERE resolution_id = ? GROUP BY vote`, [resolution.id]);
      const playerYes = Number(tally.find((t) => t.vote === 'sim')?.w || 0);
      const playerNo = Number(tally.find((t) => t.vote === 'nao')?.w || 0);
      const yes = playerYes + civYes;
      const no = playerNo + civNo;
      const total = yes + no;
      const approved = total > 0 && yes > no
        && (yes / total) * 100 >= Number(resolution.quorum_pct);
      const result = `${approved ? 'aprovada' : 'rejeitada'}: sim ${round2(yes)} `
        + `× não ${round2(no)} (jogadores ${round2(playerYes)}/${round2(playerNo)}; `
        + `civilizações simuladas ${round2(civYes)}/${round2(civNo)}). `
        + 'Nenhum recurso foi transferido.';
      await db.run(
        `UPDATE geo_resolutions SET status = 'closed', yes_weight = ?,
         no_weight = ?, civ_yes_weight = ?, civ_no_weight = ?, result = ?,
         closed_at = ? WHERE id = ?`,
        [round2(yes), round2(no), round2(civYes), round2(civNo), result,
         now(), resolution.id]);
      const fresh = await db.get(
        'SELECT * FROM geo_resolutions WHERE id = ?', [resolution.id]);
      await history('assembleia', `Resolução ${approved ? 'aprovada' : 'rejeitada'}: ${resolution.title}`,
        result, user.id);
      await audit(db, user.id, 'geopolitics.resolution.close',
        `${resolution.id}:${approved ? 'aprovada' : 'rejeitada'}`);
      return ok({ resolution: await resolutionView(fresh, user.id),
        effects: { estimated: [result],
          explanation: 'Resolução aprovada registra posição coletiva e '
            + 'estabilidade; nunca transfere recursos nem impõe perda.' } });
    }

    // ----- crises e ajuda voluntária -----
    const crisisAid = path.match(/^\/api\/geopolitics\/crises\/(\d+)\/aid$/);
    if (method === 'POST' && (crisisAid || path === '/api/geopolitics/aid')) {
      const coins = clamp(int(body.coins), 0, 1_000_000);
      const resource = body.resource && WORLD_COMMODITIES[body.resource]
        ? body.resource : null;
      const qty = resource ? clamp(int(body.qty), 0, 100000) : 0;
      if (coins < 1 && qty < 1) {
        throw geoError(400, 'Informe coins e/ou resource+qty para ajudar.');
      }
      if (body.resource && !resource) throw geoError(400, 'Recurso inválido.');
      const fingerprint = crisisAid
        ? `crisis-aid:${crisisAid[1]}:${coins}:${resource}:${qty}`
        : `aid:${body.recipientType}:${body.recipientId}:${coins}:${resource}:${qty}`;
      const replay = await idemReplay(user.id, body.idempotencyKey, fingerprint);
      if (replay) return { status: 200, body: replay };
      const loaded = await requireSave(user.id);
      debitCoins(loaded.save, coins);
      if (qty > 0) debitStock(loaded.save, resource, qty);
      const resourceValue = qty > 0
        ? Math.floor(qty * WORLD_COMMODITIES[resource].basePrice) : 0;
      let crisis = null;
      let recipientType; let recipientId = null; let recipientName;
      if (crisisAid) {
        crisis = await db.get('SELECT * FROM geo_crises WHERE id = ?',
          [Number(crisisAid[1])]);
        if (!crisis || crisis.status !== 'open') {
          throw geoError(409, 'Crise não está aberta para ajuda.');
        }
        recipientType = 'crise'; recipientId = String(crisis.id);
        recipientName = crisis.title;
      } else {
        recipientType = ['player', 'civ', 'fundo'].includes(body.recipientType)
          ? body.recipientType : null;
        if (!recipientType) {
          throw geoError(400, 'recipientType inválido (player|civ|fundo).');
        }
        if (recipientType === 'player') {
          const targetId = int(body.recipientId);
          if (targetId === user.id) {
            throw geoError(400, 'Você não pode enviar ajuda para si mesmo.');
          }
          const target = await db.get(
            "SELECT id, display_name FROM users WHERE id = ? AND role = 'player'",
            [targetId]);
          if (!target) throw geoError(404, 'Jogador destinatário não encontrado.');
          recipientId = String(targetId); recipientName = target.display_name;
        } else if (recipientType === 'civ') {
          const civ = civById(list, String(body.recipientId));
          if (!civ) throw geoError(404, 'Civilização simulada não encontrada.');
          recipientId = civ.id; recipientName = civ.name;
        } else {
          recipientName = 'Fundo global de ajuda';
        }
      }
      const revision = await storeSave(user.id, loaded.save,
        crisisAid ? 'geopolitics-crisis-aid' : 'geopolitics-aid');
      if (revision === null) throw geoError(422, 'Save inválido.');
      if (recipientType === 'player') {
        const targetLoaded = await loadSave(int(recipientId));
        if (!targetLoaded) {
          throw geoError(409,
            'Destinatário sem cidade sincronizada para receber a ajuda.');
        }
        creditCoins(targetLoaded.save, coins);
        if (qty > 0) adjustSaveStock(targetLoaded.save, resource, qty);
        const targetRevision = await storeSave(int(recipientId),
          targetLoaded.save, 'geopolitics-aid-received');
        if (targetRevision === null) throw geoError(422, 'Save do destinatário inválido.');
        await notify(db, int(recipientId), 'news', 'Ajuda recebida',
          `${user.display_name} enviou ajuda voluntária registrada `
          + `(${coins} moedas${qty ? ` + ${qty} de ${WORLD_COMMODITIES[resource].name}` : ''}).`);
      }
      const info = await db.run(
        `INSERT INTO geo_aid
         (donor_id, recipient_type, recipient_id, crisis_id, coins, resource,
          qty, idempotency_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [user.id, recipientType, recipientId, crisis ? crisis.id : null,
         coins, resource, qty, body.idempotencyKey || null, now()]);
      let crisisResolved = false;
      if (crisis) {
        const raised = crisis.raised_coins + coins + resourceValue;
        crisisResolved = raised >= crisis.goal_coins;
        await db.run(
          `UPDATE geo_crises SET raised_coins = ?, status = ?,
           resolved_at = ? WHERE id = ?`,
          [raised, crisisResolved ? 'resolved' : 'open',
           crisisResolved ? now() : null, crisis.id]);
        crisis = await db.get('SELECT * FROM geo_crises WHERE id = ?', [crisis.id]);
      }
      await history('ajuda',
        `Ajuda voluntária de ${user.display_name} para ${recipientName}`,
        `${coins} moedas${qty ? ` + ${qty} de ${WORLD_COMMODITIES[resource].name}` : ''} `
        + 'debitados da cidade sincronizada do doador e registrados.'
        + (crisisResolved ? ' Meta da crise atingida: crise resolvida.' : ''),
        user.id);
      await audit(db, user.id, 'geopolitics.aid',
        `${recipientType}:${recipientId}:${coins}:${resource || '-'}:${qty}`);
      const response = { ok: true, aidId: Number(info.lastInsertRowid),
        recipientType, recipientId: recipientType === 'player'
          ? int(recipientId) : recipientId,
        recipientName, coins, resource, qty,
        ...(crisis ? { crisis: crisisView(crisis), crisisResolved } : {}),
        effects: { estimated: [
          `Ajuda registrada: ${coins} moedas${qty ? ` + ${qty} de ${WORLD_COMMODITIES[resource].name}` : ''} para ${recipientName}.`,
          ...(crisisResolved ? ['Meta atingida: crise resolvida.'] : [])],
          explanation: 'Transferência autorizada e transparente: sai da '
            + 'cidade sincronizada do doador; jogador destinatário recebe '
            + 'na própria cidade sincronizada; civ/fundo são registro/'
            + 'sumidouro de ajuda, sem criar recursos.' } };
      await idemStore(user.id, body.idempotencyKey, fingerprint, response);
      return { status: 200, body: response };
    }

    // ----- apelações -----
    if (method === 'POST' && path === '/api/geopolitics/appeals') {
      const kind = cleanText(body.kind, 40);
      const reason = cleanText(body.reason, 500);
      if (!kind || reason.length < 3) {
        throw geoError(400, 'Informe kind e reason da apelação.');
      }
      ensureCleanText(reason);
      const info = await db.run(
        `INSERT INTO geo_appeals (user_id, kind, entity_id, reason, created_at)
         VALUES (?, ?, ?, ?, ?)`,
        [user.id, kind, body.entityId === undefined ? null : String(body.entityId),
         reason, now()]);
      await audit(db, user.id, 'geopolitics.appeal.create', `${kind}:${body.entityId}`);
      return ok({ appeal: { id: Number(info.lastInsertRowid), kind,
        entityId: body.entityId === undefined ? null : String(body.entityId),
        reason, status: 'open', resolution: null, createdAt: now() } }, 201);
    }

    // ----- admin -----
    if (method === 'GET' && path === '/api/admin/geopolitics/overview') {
      const count = async (sql, params = []) => Number((await db.get(sql, params)).n);
      const conflicts = await db.all(
        `SELECT * FROM geo_conflicts ORDER BY id DESC LIMIT 50`);
      const disputes = await db.all(
        `SELECT * FROM geo_disputes ORDER BY id DESC LIMIT 50`);
      const crises = await db.all(
        'SELECT * FROM geo_crises ORDER BY id DESC LIMIT 20');
      const appeals = await db.all(
        `SELECT a.id, a.user_id AS userId, u.display_name AS userName, a.kind,
                a.entity_id AS entityId, a.reason, a.status, a.resolution,
                a.created_at AS createdAt
         FROM geo_appeals a LEFT JOIN users u ON u.id = a.user_id
         ORDER BY a.id DESC LIMIT 50`);
      return ok({
        stabilityIndex: await stabilityIndex(),
        settings: cfg,
        counts: {
          profiles: await count('SELECT COUNT(*) AS n FROM geo_profiles'),
          claims: await count('SELECT COUNT(*) AS n FROM geo_territory_claims'),
          openDisputes: await count(
            `SELECT COUNT(*) AS n FROM geo_disputes
             WHERE status IN ('open','negociacao','mediacao')`),
          activeConflicts: await count(
            `SELECT COUNT(*) AS n FROM geo_conflicts
             WHERE status IN ('active','mediacao','negociacao') AND ends_at > ?`,
            [now()]),
          activePacts: await count(
            "SELECT COUNT(*) AS n FROM geo_pacts WHERE status = 'active'"),
          openResolutions: await count(
            "SELECT COUNT(*) AS n FROM geo_resolutions WHERE status = 'open'"),
          openCrises: await count(
            "SELECT COUNT(*) AS n FROM geo_crises WHERE status = 'open'"),
          openAppeals: await count(
            "SELECT COUNT(*) AS n FROM geo_appeals WHERE status = 'open'"),
          aidCoins: Number((await db.get(
            'SELECT COALESCE(SUM(coins),0) AS s FROM geo_aid')).s),
        },
        conflicts: await Promise.all(conflicts.map((c) => conflictView(list, c))),
        disputes: await Promise.all(disputes.map((d) => disputeView(list, d))),
        crises: crises.map(crisisView),
        appeals,
        honestyNote: HONESTY_NOTE,
      });
    }
    const appealDecide = path.match(
      /^\/api\/admin\/geopolitics\/appeals\/(\d+)\/decide$/);
    if (method === 'POST' && appealDecide) {
      const appeal = await db.get(
        "SELECT * FROM geo_appeals WHERE id = ? AND status = 'open'",
        [Number(appealDecide[1])]);
      if (!appeal) throw geoError(404, 'Apelação aberta não encontrada.');
      if (!['accept', 'reject'].includes(body.decision)) {
        throw geoError(400, 'decision deve ser accept ou reject.');
      }
      const accept = body.decision === 'accept';
      const resolution = cleanText(body.resolution, 500)
        || (accept ? 'Apelação aceita pela administração.'
          : 'Apelação rejeitada após análise.');
      if (accept && appeal.kind === 'conflito' && appeal.entity_id) {
        await db.run(
          `UPDATE geo_conflicts SET status = 'ceased', closed_at = ?,
           closed_by = ? WHERE id = ?
           AND status IN ('active','mediacao','negociacao')`,
          [now(), user.id, int(appeal.entity_id)]);
      }
      if (accept && appeal.kind === 'disputa' && appeal.entity_id) {
        await db.run(
          `UPDATE geo_disputes SET status = 'open', closed_at = NULL,
           resolution = 'Reaberta por apelação aceita.', updated_at = ?
           WHERE id = ? AND status IN ('resolved','rejected','closed')`,
          [now(), int(appeal.entity_id)]);
      }
      if (accept && appeal.kind === 'pacto' && appeal.entity_id) {
        await db.run(
          `UPDATE geo_pacts SET status = 'ended', ends_at = ?, updated_at = ?
           WHERE id = ? AND status IN ('pending','active')`,
          [now(), now(), int(appeal.entity_id)]);
      }
      await db.run(
        `UPDATE geo_appeals SET status = ?, resolution = ?, decided_by = ?,
         decided_at = ? WHERE id = ?`,
        [accept ? 'accepted' : 'rejected', resolution, user.id, now(), appeal.id]);
      await history('apelacao', `Apelação ${accept ? 'aceita' : 'rejeitada'}`,
        resolution, user.id);
      await audit(db, user.id, 'geopolitics.admin.appeal',
        `${appeal.id}:${body.decision}`);
      await notify(db, appeal.user_id, 'news', 'Apelação geopolítica decidida',
        resolution);
      return ok({ status: accept ? 'accepted' : 'rejected', resolution });
    }
    const adminCease = path.match(
      /^\/api\/admin\/geopolitics\/conflicts\/(\d+)\/cease$/);
    if (method === 'POST' && adminCease) {
      const conflict = await db.get('SELECT * FROM geo_conflicts WHERE id = ?',
        [Number(adminCease[1])]);
      if (!conflict) throw geoError(404, 'Conflito não encontrado.');
      await db.run(
        `UPDATE geo_conflicts SET status = 'ceased', closed_at = ?,
         closed_by = ? WHERE id = ?
         AND status IN ('active','mediacao','negociacao')`,
        [now(), user.id, conflict.id]);
      const fresh = await db.get('SELECT * FROM geo_conflicts WHERE id = ?',
        [conflict.id]);
      await history('conflito', 'Conflito cessado pela administração',
        'Efeito na exportação revertido.', user.id);
      await audit(db, user.id, 'geopolitics.admin.conflict-cease', String(conflict.id));
      return ok({ conflict: await conflictView(list, fresh) });
    }
    if (method === 'POST' && path === '/api/admin/geopolitics/crises') {
      const kind = CRISIS_KINDS[body.kind] ? body.kind : null;
      const title = cleanText(body.title, 120);
      if (!kind || title.length < 3) {
        throw geoError(400, 'Informe kind válido e título da crise.');
      }
      const info = await db.run(
        `INSERT INTO geo_crises
         (kind, title, region, severity, goal_coins, ends_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [kind, title, cleanText(body.region, 80),
         clamp(int(body.severity, 1), 1, 3),
         clamp(int(body.goalCoins, 20000), 100, 50_000_000),
         now() + clamp(int(body.days, 14), 1, 60) * DAY, now()]);
      const crisis = await db.get('SELECT * FROM geo_crises WHERE id = ?',
        [Number(info.lastInsertRowid)]);
      await history('crise', title,
        'Crise criada pela administração; ajuda voluntária e registrada.', user.id);
      await audit(db, user.id, 'geopolitics.admin.crisis.create', title);
      return ok({ crisis: crisisView(crisis) }, 201);
    }
    if (method === 'POST' && path === '/api/admin/geopolitics/settings') {
      const next = {
        maxActiveConflicts: clamp(int(body.maxActiveConflicts,
          cfg.maxActiveConflicts), 1, 10),
        coordinatedImpactCapPct: clamp(Number(body.coordinatedImpactCapPct)
          || cfg.coordinatedImpactCapPct, 1, 30),
        conflictCooldownDays: clamp(int(body.conflictCooldownDays,
          cfg.conflictCooldownDays), 0, 30),
      };
      for (const [key, value] of Object.entries(next)) {
        await db.run(
          `INSERT INTO geo_settings (key, value) VALUES (?, ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
          [key, String(value)]);
      }
      await audit(db, user.id, 'geopolitics.admin.settings',
        JSON.stringify(next));
      return ok({ settings: next });
    }

    throw geoError(404, 'Rota da geopolítica não encontrada.');
  }

  // Exclusão de conta: encerra conflitos/pactos/disputas sem prender
  // recursos (nada fica em escrow aqui); fatias do jogador voltam ao pool
  // livre; perfil some por FK; histórico permanece.
  async function cleanupUser(userId) {
    return withLock(async () => {
      try {
        await db.transaction(async () => {
          await ensureSeed();
          await db.run(
            `UPDATE geo_conflicts SET status = 'ceased', closed_at = ?,
             closed_by = ? WHERE status IN ('active','mediacao','negociacao')
             AND (initiator_id = ?
               OR (target_type = 'player' AND target_id = ?))`,
            [now(), userId, userId, String(userId)]);
          await db.run(
            `UPDATE geo_pacts SET status = 'ended', ends_at = ?, updated_at = ?
             WHERE status IN ('pending','active')
             AND (proposer_id = ?
               OR (counterparty_type = 'player' AND counterparty_id = ?))`,
            [now(), now(), userId, String(userId)]);
          await db.run(
            `UPDATE geo_disputes SET status = 'closed',
             resolution = 'Encerrada por exclusão de conta; nenhuma fatia de terceiros foi alterada.',
             updated_at = ?, closed_at = ?
             WHERE status IN ('open','negociacao','mediacao')
             AND (claimant_id = ?
               OR (respondent_type = 'player' AND respondent_id = ?))`,
            [now(), now(), userId, String(userId)]);
          await db.run(
            `DELETE FROM geo_territory_claims
             WHERE claimant_type = 'player' AND claimant_id = ?`,
            [String(userId)]);
          await history('conta', 'Conta excluída: geopolítica encerrada',
            'Conflitos/pactos/disputas encerrados e fatias devolvidas ao '
            + 'pool livre; histórico agregado permanece.', userId);
        });
      } catch { /* tabelas geo ausentes (backup antigo): nada a limpar */ }
    });
  }

  return { handle, cleanupUser, settings };
}
