// City Empire — backend Fase 3 (beta fechado, instância única)
// Node puro + node:sqlite, zero dependências de runtime.
// Serve o jogo, o painel /admin (separado) e a API /api/*.
// O modo offline do jogo NÃO depende deste servidor.
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb, audit, notify } from './db.mjs';
import { hashPassword, verifyPassword, newSessionToken, tokenHash, newRecoveryCode, recoveryCodeHash } from './auth.mjs';
import { validateSave, publicCitySummary, publicSnapshot } from './validate.mjs';
import { checkMessage, FILTER_REASON_TEXT, evaluateAlerts, DEFAULT_ALERT_THRESHOLDS,
  percentile, assignVariant, economyTelemetry, contentCalendar } from './ops.mjs';
import { writeBackup, listBackups } from './backup.mjs';
import { computeLoyalty, loyaltyTitleFor } from './loyalty.mjs';
import { markdownToHtml, publicPageHtml, supportPageBody } from './site.mjs';
import { LANDING_SHOTS_JPEG } from './landing-shots.mjs';
import { MISSIONS, ACHIEVEMENTS } from '../src/data/buildings.js';
import { createWorldService, WORLD_COMMODITIES, getSaveStock, adjustSaveStock,
  preparednessPointsFor, projectView } from './world.mjs';
import { createSocietyService } from './society.mjs';
import { createGeopoliticsService } from './geopolitics.mjs';
import { createSpaceService } from './space.mjs';
import { createCosmosService } from './cosmos.mjs';
import { createCivilizationsService } from './civilizations.mjs';
import { createEcosystemsService } from './ecosystems.mjs';
import { createHumanService } from './human.mjs';
import { createFutureService } from './future.mjs';
import { createUniverseService } from './universe.mjs';
import { createExpansionService } from './expansion.mjs';
import { createPostPlanetaryService } from './postplanetary.mjs';
import { createMegastructuresService } from './megastructures.mjs';
import { createPhenomenaService } from './phenomena.mjs';
import { createGovernanceService } from './governance.mjs';
import { createRegions25Service } from './regions25.mjs';
import { createDeepTime26Service } from './deeptime26.mjs';
import { createAutonomy27Service } from './autonomy27.mjs';
import { createUniversal28Service } from './universal28.mjs';
import { diagnostics29, recordDiag29Run } from './diagnostics29.mjs';
import { gzipSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';

export const BETA_VERSION = '1.25.0-beta';
// Fase 7 (cross-platform): versão mínima do cliente aceita para sincronizar.
// Clientes mais antigos recebem 426 com instrução de atualização em vez de
// gravar um save que o servidor não entende. O cliente atual avisa o jogador
// quando o servidor exige versão maior (ver src/core/online.js).
export const MIN_CLIENT_VERSION = '1.1.0-beta';

export function compareVersions(a, b) {
  const parse = (v) => String(v || '0').split('-')[0].split('.')
    .map((n) => Math.max(0, Math.floor(Number(n) || 0)));
  const pa = parse(a); const pb = parse(b);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff > 0 ? 1 : -1;
  }
  return 0;
}
// Catálogo planejado (docs/MONETIZACAO.md). NENHUMA compra é creditada sem
// verificação real no Google Play — ver /api/purchases/verify.
export const PURCHASE_PRODUCTS = {
  gems_small: { gems: 80 }, gems_medium: { gems: 450 }, gems_large: { gems: 1200 },
  starter_pack: { gems: 300, coins: 5000 }, vip_permanent: { vip: true },
  season_pass: { pass: true }, remove_ads: { removeAds: true },
};
const rootDir = join(dirname(fileURLToPath(import.meta.url)), '..');
const SESSION_MS = 30 * 24 * 3600 * 1000;
const GIFT_COINS = 100;
const GIFT_MAX_PER_DAY = 5;

const now = () => Date.now();
const dayStr = (t) => new Date(t).toISOString().slice(0, 10);
const isEmail = (e) => typeof e === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 254;
const tokenHashOf = (token) => tokenHash(token);
const cleanName = (n, fallback) => {
  const s = typeof n === 'string' ? n.trim().replace(/\s+/g, ' ').slice(0, 32) : '';
  return s || fallback;
};

async function buildApp(options, boot, registerHandle) {
  const open = options.openDb || openDb;
  const db = await open({
    dbPath: options.dbPath || process.env.DB_PATH || join(rootDir, 'server', 'data', 'city-empire.db'),
    databaseUrl: options.databaseUrl,
    pgPool: options.pgPool,
  });
  const bodyLimit = options.bodyLimit || Number(process.env.BODY_LIMIT || 1_000_000);
  const authRateLimit = options.authRateLimit || Number(process.env.AUTH_RATE_LIMIT || 20);
  const corsOrigin = options.corsOrigin ?? process.env.CORS_ORIGIN ?? '';
  const quiet = options.quiet ?? process.env.QUIET === '1';
  const metrics = { startedAt: now(), requests: 0, errors: 0, totalLatencyMs: 0, syncs: 0,
    syncConflicts: 0, authFailures: 0, rateLimited: 0, latencies: [], routeErrors: {}, routeCounts: {} };
  // Fase 6 — operação: limiares de alerta, backup automático e ambiente.
  const environment = options.environment || process.env.APP_ENV || 'development';
  const alertThresholds = { ...DEFAULT_ALERT_THRESHOLDS,
    errorRatePct: Number(options.alertErrorRatePct ?? process.env.ALERT_ERROR_RATE_PCT ?? DEFAULT_ALERT_THRESHOLDS.errorRatePct),
    p95LatencyMs: Number(options.alertP95Ms ?? process.env.ALERT_P95_MS ?? DEFAULT_ALERT_THRESHOLDS.p95LatencyMs),
    authFailures: Number(options.alertAuthFailures ?? process.env.ALERT_AUTH_FAILURES ?? DEFAULT_ALERT_THRESHOLDS.authFailures),
    syncConflicts: Number(options.alertSyncConflicts ?? process.env.ALERT_SYNC_CONFLICTS ?? DEFAULT_ALERT_THRESHOLDS.syncConflicts),
    cooldownMs: Number(options.alertCooldownMs ?? process.env.ALERT_COOLDOWN_MS ?? DEFAULT_ALERT_THRESHOLDS.cooldownMs) };
  const alertWebhookUrl = options.alertWebhookUrl ?? process.env.ALERT_WEBHOOK_URL ?? '';
  const filterExtraTerms = String(options.filterExtraTerms ?? process.env.FILTER_EXTRA_TERMS ?? '')
    .split(',').map((t) => t.trim()).filter(Boolean);
  const backupDir = options.backupDir ?? process.env.BACKUP_DIR
    ?? join(rootDir, 'server', 'data', 'backups');
  const backupIntervalMs = Number(options.backupIntervalMs ?? process.env.BACKUP_INTERVAL_MS ?? 0);
  const backupRetention = Number(options.backupRetention ?? process.env.BACKUP_RETENTION ?? 14);
  const saveRevisionsKeep = Number(options.saveRevisionsKeep ?? process.env.SAVE_REVISIONS_KEEP ?? 10);
  const rateBuckets = new Map();
  let indexCache = null; // Fase 29: cache gzip/ETag do arquivo único

  await seed(db, options);
  // Fase 10: universo persistente (criado preguiçosamente no 1º acesso).
  const world = createWorldService(db, { dayMs: options.worldDayMs,
    seed: options.worldSeed });
  // Fase 11: sociedade global (perfil, organizações, contratos, marketplace
  // internacional, diplomacia entre jogadores, reputação, antifraude).
  const society = createSocietyService(db, { world, filterExtraTerms });
  // Fase 12: geopolítica (territórios fictícios, diplomacia, conflitos
  // abstratos de gestão, assembleia, crises/ajuda).
  const geopolitics = createGeopoliticsService(db, { world, filterExtraTerms });
  // Fase 13: cooperação espacial multiplayer (projetos conjuntos, acordos,
  // comércio espacial com escrow, prestígio).
  const space = createSpaceService(db, { world, filterExtraTerms });
  // Fase 14: cooperação cósmica multiplayer (projetos interestelares,
  // acordos/disputas abstratas, organização supraplanetária, prestígio).
  const cosmos = createCosmosService(db, { world, filterExtraTerms });
  // Fase 15: civilizações autônomas (interação do jogador com as 6 civs
  // simuladas do mundo vivo; o motor de evolução roda no tick do mundo).
  const civilizations = createCivilizationsService(db, { world, filterExtraTerms });
  // Fase 16: ecossistemas/biodiversidade/clima (motor no tick do mundo
  // vivo; interação do jogador com escrow/idempotência).
  const ecosystems = createEcosystemsService(db, { world, filterExtraTerms });
  // Fase 17: sociedade avançada/cultura/desenvolvimento humano (motor
  // no tick do mundo vivo; interação do jogador com escrow/idempotência).
  const humanDevelopment = createHumanService(db, { world, filterExtraTerms });
  // Fase 18: tecnologias do futuro/transformação das civilizações (motor
  // no tick do mundo vivo; interação do jogador com escrow/idempotência).
  const futureTechnologies = createFutureService(db, { world, filterExtraTerms });
  // Fase 19: universo vivo/história/organizações globais (motor no tick
  // do mundo vivo; interação do jogador com escrow/idempotência/votação).
  const universe = createUniverseService(db, { world, filterExtraTerms });
  // Fase 20: expansão cósmica (cartografia com opt-in, competição
  // regulada com escrow/idempotência; regiões no tick do mundo vivo).
  const expansion = createExpansionService(db, { world, filterExtraTerms });
  // Fase 21: civilizações pós-planetárias (projetos conjuntos com
  // escrow/idempotência, ranking opt-in; estágios simulados no mundo).
  const postplanetary = createPostPlanetaryService(db, { world, filterExtraTerms });
  // Fase 22: megaconstruções cósmicas (construção colaborativa com
  // escrow/idempotência, benefícios proporcionais, ranking opt-in).
  const megastructures = createMegastructuresService(db, { world, filterExtraTerms });
  // Fase 23: fenômenos cósmicos/ciência avançada (ciência colaborativa
  // com escrow/idempotência, divisão de resultados/IP, ranking opt-in).
  const phenomena = createPhenomenaService(db, { world, filterExtraTerms });
  // Fase 24: governança cósmica/ordem universal (organizações,
  // assembleias, leis, fundos com ledger, diplomacia, heurísticas).
  const governance = createGovernanceService(db, { world, filterExtraTerms });
  // Fase 25: camada regional/de rede (projetos de rede cooperativos
  // e comércio inter-regional com escrow/idempotência).
  const regions25 = createRegions25Service(db, { world, filterExtraTerms });
  // Fase 26: tempo universal (projetos cooperativos com escrow).
  const deeptime26 = createDeepTime26Service(db, { world, filterExtraTerms });
  // Fase 27: autonomia total (projetos cooperativos com escrow).
  const autonomy27 = createAutonomy27Service(db, { world, filterExtraTerms });
  const universal28 = createUniversal28Service(db, { world, filterExtraTerms });

  function rateLimit(key, limit, windowMs) {
    const t = now();
    let bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= t) { bucket = { count: 0, resetAt: t + windowMs }; rateBuckets.set(key, bucket); }
    bucket.count += 1;
    return bucket.count <= limit;
  }

  function json(res, status, body, extraHeaders = {}) {
    const payload = JSON.stringify(body);
    res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', ...extraHeaders });
    res.end(payload);
    return status;
  }
  const fail = (res, status, error, extra = {}) => json(res, status, { error, ...extra });

  function securityHeaders(req, res) {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    if (corsOrigin && req.headers.origin === corsOrigin) {
      res.setHeader('Access-Control-Allow-Origin', corsOrigin);
      res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, Idempotency-Key');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
      res.setHeader('Vary', 'Origin');
    }
  }

  async function readBody(req) {
    const chunks = [];
    let size = 0;
    let tooBig = false;
    for await (const chunk of req) {
      size += chunk.length;
      if (size > bodyLimit) { tooBig = true; continue; } // drena sem guardar
      chunks.push(chunk);
    }
    if (tooBig) {
      const err = new Error('Corpo da requisição grande demais.');
      err.status = 413;
      throw err;
    }
    if (!size) return {};
    try {
      const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'));
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('bad');
      return parsed;
    } catch {
      const err = new Error('JSON inválido.');
      err.status = 400;
      throw err;
    }
  }

  // Fase 7: atividade leve e agregada p/ métricas de negócio — no máximo
  // um registro por conta por dia (activity_days), sem rastrear telas,
  // horários finos ou comportamento. A coleta começa nesta versão; o início
  // fica em app_meta e as métricas rotulam períodos sem dados suficientes.
  const activitySeen = new Set();
  async function recordActivity(userRow) {
    if (!userRow || userRow.role !== 'player') return;
    const day = dayStr(now());
    const key = `${userRow.id}:${day}`;
    if (activitySeen.has(key)) return;
    activitySeen.add(key);
    try {
      await db.run(`INSERT OR IGNORE INTO activity_days (user_id, day, first_seen_at)
        VALUES (?, ?, ?)`, [userRow.id, day, now()]);
    } catch { activitySeen.delete(key); /* métrica nunca derruba a requisição */ }
  }

  async function currentUser(req) {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) return null;
    const hash = tokenHash(header.slice(7).trim());
    const row = await db.get(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`, [hash, now()]);
    if (row) await recordActivity(row);
    return row || null;
  }

  async function createSession(userId) {
    const token = newSessionToken();
    await db.run('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)', [tokenHash(token), userId, now(), now() + SESSION_MS]);
    await db.run('UPDATE users SET last_login_at = ? WHERE id = ?', [now(), userId]);
    return token;
  }

  function publicUser(u) {
    const loyalty = loyaltyTitleFor(u.created_at, now());
    return { id: u.id, email: u.email, displayName: u.display_name, role: u.role,
      isGuest: !!u.is_guest, publicProfile: !!u.public_profile, createdAt: u.created_at,
      loyaltyTitle: loyalty.title, loyaltyBadge: loyalty.badge,
      loyaltyTitleKey: u.loyalty_title_key || null,
      loyaltyCosmetic: u.loyalty_cosmetic || null };
  }

  async function cityRow(userId) {
    return await db.get('SELECT * FROM cities WHERE user_id = ?', [userId]) || null;
  }
  function citySummary(row) {
    if (!row) return null;
    let coins = null; let gems = null; let buildings = null;
    try {
      const s = JSON.parse(row.save_json);
      coins = Math.floor(s.coins); gems = Math.floor(s.gems); buildings = (s.buildings || []).length;
    } catch { /* resumo parcial */ }
    return { cityName: row.city_name, level: row.level, population: row.population,
      coins, gems, buildings, revision: row.revision, updatedAt: row.updated_at };
  }

  // Fase 6: histórico de revisões do save (recuperação pelo suporte).
  async function recordRevision(userId, revision, state, source) {
    try {
      await db.run(`INSERT OR IGNORE INTO city_revisions
        (user_id, revision, save_json, save_version, source, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        [userId, revision, JSON.stringify(state), state.version || 1, source, now()]);
      const keep = Math.max(1, saveRevisionsKeep);
      await db.run(`DELETE FROM city_revisions WHERE user_id = ? AND id NOT IN
        (SELECT id FROM city_revisions WHERE user_id = ? ORDER BY revision DESC LIMIT ${keep})`,
        [userId, userId]);
    } catch { /* histórico nunca derruba o sync */ }
  }

  async function activePunishment(userId, kinds) {
    const rows = await db.all(
      `SELECT * FROM punishments WHERE user_id = ? AND revoked_at IS NULL
       AND (ends_at IS NULL OR ends_at > ?) ORDER BY id DESC`, [userId, now()]);
    return rows.find((r) => kinds.includes(r.kind)) || null;
  }
  // Retorna true se bloqueado (e já respondeu 403).
  async function blockedByMute(res, userId) {
    const mute = await activePunishment(userId, ['mute', 'suspend']);
    if (!mute) return false;
    const until = mute.ends_at ? ` até ${new Date(mute.ends_at).toLocaleString('pt-BR')}` : '';
    fail(res, 403, `Você está temporariamente impedido de enviar mensagens${until}. Motivo: ${mute.reason || 'moderação'}. Você pode apelar no painel Online.`,
      { code: 'muted', punishmentId: mute.id, endsAt: mute.ends_at });
    return true;
  }
  function filteredOrFail(res, text) {
    const check = checkMessage(text, filterExtraTerms);
    if (check.ok) return false;
    fail(res, 400, FILTER_REASON_TEXT[check.reasons[0]] || 'Mensagem não permitida.',
      { code: 'content_filter', reasons: check.reasons });
    return true;
  }

  async function dbSizeBytes() {
    try {
      if (db.dialect === 'postgres') {
        const row = await db.get('SELECT pg_database_size(current_database()) AS bytes');
        return Number(row.bytes) || 0;
      }
      const row = await db.get('PRAGMA page_count');
      const pageSize = await db.get('PRAGMA page_size');
      const pages = Number(Object.values(row || {})[0] || 0);
      const size = Number(Object.values(pageSize || {})[0] || 0);
      return pages * size;
    } catch { return 0; }
  }

  let lastAlertCheckAt = 0;
  async function checkAlerts(force = false) {
    const t = now();
    if (!force && t - lastAlertCheckAt < 5000) return [];
    lastAlertCheckAt = t;
    const created = [];
    for (const alert of evaluateAlerts(metrics, alertThresholds)) {
      const recent = await db.get(
        'SELECT id FROM ops_alerts WHERE kind = ? AND created_at > ? ORDER BY id DESC LIMIT 1',
        [alert.kind, t - alertThresholds.cooldownMs]);
      if (recent) continue;
      const info = await db.run(
        `INSERT INTO ops_alerts (kind, severity, detail, value, threshold, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [alert.kind, alert.severity, alert.detail, alert.value, alert.threshold, t]);
      const record = { id: Number(info.lastInsertRowid), ...alert, createdAt: t };
      created.push(record);
      await audit(db, null, 'ops.alert', `${alert.kind}: ${alert.detail}`);
      if (alertWebhookUrl) {
        // Webhook opcional (env): aviso externo, nunca bloqueia o jogo.
        fetch(alertWebhookUrl, { method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ source: 'city-empire', environment, alert: record }),
          signal: AbortSignal.timeout(5000) }).catch(() => {});
      }
    }
    return created;
  }

  async function backupNow(kind = 'manual') {
    const meta = await writeBackup(db, backupDir, { retention: backupRetention, now: now() });
    await db.run(`INSERT INTO backups_log (kind, file_name, checksum, size_bytes, counts_json, status, created_at)
      VALUES (?, ?, ?, ?, ?, 'ok', ?)`,
      [kind, meta.fileName, meta.checksum, meta.sizeBytes, JSON.stringify(meta.counts), now()]);
    await audit(db, null, 'ops.backup', `${kind}: ${meta.fileName}`);
    return meta;
  }
  let backupTimer = null;
  if (backupIntervalMs > 0) {
    backupTimer = setInterval(() => {
      backupNow('automatico').catch((e) => console.error(JSON.stringify(
        { level: 'error', msg: 'backup automático falhou', error: String(e && e.message || e) })));
    }, backupIntervalMs);
    if (backupTimer.unref) backupTimer.unref();
  }

  function metricsView() {
    return { ...metrics, latencies: undefined,
      environment,
      avgLatencyMs: metrics.requests ? Math.round((metrics.totalLatencyMs / metrics.requests) * 10) / 10 : 0,
      p95LatencyMs: Math.round(percentile(metrics.latencies, 95)),
      errorRatePct: metrics.requests ? Math.round((metrics.errors / metrics.requests) * 1000) / 10 : 0,
      uptimeMs: now() - metrics.startedAt,
      alertThresholds,
      note: 'Métricas em memória desde o boot desta instância (instância única). Antes do deploy, refletem apenas uso local/testes.' };
  }

  // Credita recompensa direto na cidade salva (servidor é a fonte da verdade
  // para recompensas online) e sobe a revisão — o cliente baixa no próximo sync.
  async function creditCity(userId, { coins = 0, gems = 0, tokens = 0 }, reason) {
    const row = await cityRow(userId);
    if (!row) return null;
    const save = JSON.parse(row.save_json);
    save.coins = Math.max(0, Math.floor(save.coins) + coins);
    save.gems = Math.max(0, Math.floor(save.gems) + gems);
    save.eventTokens = Math.max(0, Math.floor(save.eventTokens || 0) + tokens);
    const check = validateSave(save, now());
    if (!check.ok) return null;
    const revision = row.revision + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?, population = ?,
      development = ?, economy = ?, achievements = ?, updated_at = ? WHERE user_id = ?`, [JSON.stringify(check.state), revision, check.summary.cityName, check.metrics.level,
        check.metrics.population, check.metrics.development, check.metrics.economy,
        check.metrics.achievements, now(), userId]);
    await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', [userId, revision, 'server-credit', reason, now()]);
    await recordRevision(userId, revision, check.state, 'server-credit');
    return revision;
  }

  // ----- Fase 10: helpers do universo persistente -----
  // Mesmo padrão do marketplace (loadSave/storeSave), mas com sync_log
  // próprio ('world') e uso dentro da transação do world.mutate().
  async function loadCitySave(userId) {
    const row = await cityRow(userId);
    return row ? { row, save: JSON.parse(row.save_json) } : null;
  }
  async function storeCitySave(userId, save, reason) {
    const check = validateSave(save, now());
    if (!check.ok) return null;
    const row = await cityRow(userId);
    const revision = row.revision + 1;
    await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
      population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
      WHERE user_id = ?`,
      [JSON.stringify(check.state), revision, check.summary.cityName, check.metrics.level,
       check.metrics.population, check.metrics.development, check.metrics.economy,
       check.metrics.achievements, now(), userId]);
    await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)',
      [userId, revision, 'world', reason, now()]);
    await recordRevision(userId, revision, check.state, 'world');
    return revision;
  }
  const worldError = (status, message, code) => Object.assign(
    new Error(message), { status, ...(code ? { code } : {}) });
  // Idempotência das operações do mundo: chave namespaced + fingerprint dos
  // parâmetros (mesma chave com parâmetros diferentes = 409, não replay).
  async function worldIdemReplay(userId, key, fingerprint) {
    const row = await db.get(
      'SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?',
      [userId, key]);
    if (!row) return null;
    const stored = JSON.parse(row.response_json);
    if (stored.fingerprint !== fingerprint) {
      throw worldError(409,
        'Esta chave de idempotência já foi usada com outros parâmetros.',
        'idempotency_conflict');
    }
    return stored.body;
  }
  async function storeWorldIdem(userId, key, fingerprint, body) {
    await db.run(`INSERT OR IGNORE INTO idempotency
      (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)`,
      [userId, key, JSON.stringify({ fingerprint, body }), now()]);
  }

  async function idempotent(userId, key) {
    if (!key) return null;
    const row = await db.get('SELECT response_json FROM idempotency WHERE user_id = ? AND key = ?', [userId, String(key)]);
    return row ? JSON.parse(row.response_json) : null;
  }
  async function storeIdempotent(userId, key, response) {
    if (!key) return;
    await db.run('INSERT OR IGNORE INTO idempotency (user_id, key, response_json, created_at) VALUES (?, ?, ?, ?)', [userId, String(key), JSON.stringify(response), now()]);
  }

  // ----- Fase 7: códigos promocionais -----
  // Arquitetura do crédito (consistente com eventos/presentes): a recompensa
  // é creditada pelo SERVIDOR na cidade da nuvem (creditCity, sobe a revisão)
  // e o cliente baixa a cidade atualizada. Se ainda não há cidade na nuvem,
  // o resgate fica 'pending' e é aplicado automaticamente no próximo sync
  // bem-sucedido. Anti-duplicação em três camadas: UNIQUE(promo_id,user_id),
  // used_count incrementado condicionalmente dentro de transação serializada
  // e "claim" atômico pending->applied antes de creditar (se o crédito
  // falhar, volta para pending).
  let promoQueue = Promise.resolve();
  function withPromoLock(fn) {
    const run = promoQueue.then(fn, fn);
    promoQueue = run.catch(() => {});
    return run;
  }
  async function applyPendingPromoCredits(userId) {
    const pending = await db.all(
      `SELECT r.*, p.code FROM promo_redemptions r JOIN promo_codes p ON p.id = r.promo_id
       WHERE r.user_id = ? AND r.status = 'pending' ORDER BY r.id`, [userId]);
    const applied = [];
    let revision = null;
    for (const row of pending) {
      const claim = await db.run(
        `UPDATE promo_redemptions SET status = 'applied', applied_at = ?
         WHERE id = ? AND status = 'pending'`, [now(), row.id]);
      if (!claim.changes) continue; // outra requisição já aplicou
      revision = await creditCity(userId, { coins: row.coins, gems: row.gems },
        `código promocional ${row.code}`);
      if (revision === null) {
        // Sem cidade na nuvem (ou fora dos limites): volta a pendente.
        await db.run(
          `UPDATE promo_redemptions SET status = 'pending', applied_at = NULL WHERE id = ?`,
          [row.id]);
        break;
      }
      applied.push({ id: row.id, code: row.code, coins: row.coins, gems: row.gems, revision });
      await audit(db, userId, 'promo.credit.applied', `${row.code}: 🪙${row.coins} 💎${row.gems}`);
    }
    return { applied, revision };
  }
  function promoStatusOf(p) {
    const t = now();
    if (!p.active) return 'desativado';
    if (p.starts_at && t < p.starts_at) return 'agendado';
    if (p.expires_at && t > p.expires_at) return 'expirado';
    if (p.max_uses !== null && p.max_uses !== undefined && p.used_count >= p.max_uses) return 'esgotado';
    return 'ativo';
  }
  function promoView(p) {
    return { id: p.id, code: p.code, description: p.description,
      coins: p.coins, gems: p.gems,
      maxUses: p.max_uses === null || p.max_uses === undefined ? null : Number(p.max_uses),
      usedCount: Number(p.used_count),
      startsAt: p.starts_at || null, expiresAt: p.expires_at || null,
      active: !!p.active, status: promoStatusOf(p), createdAt: p.created_at };
  }

  // ----- Fase 7: fidelidade saudável -----
  async function loyaltyView(userRow) {
    const loyalty = computeLoyalty(userRow.created_at, now());
    for (const m of loyalty.achieved) {
      await db.run(`INSERT OR IGNORE INTO loyalty_unlocks (user_id, milestone_key, unlocked_at)
        VALUES (?, ?, ?)`, [userRow.id, m.key, m.achievedAt]);
    }
    const equipped = loyalty.achieved.find((m) => m.key === userRow.loyalty_title_key) || null;
    return {
      ...loyalty,
      equippedTitleKey: equipped ? equipped.key : null,
      equippedTitle: equipped ? equipped.title : loyalty.currentTitle,
      equippedBadge: equipped ? equipped.badge : loyalty.currentBadge,
      equippedCosmetic: userRow.loyalty_cosmetic || null,
    };
  }

  // ----- Fase 7: estatísticas públicas agregadas (landing) -----
  async function publicStats() {
    const count = async (sql) => Number((await db.get(sql)).n);
    const pop = await db.get(`SELECT COALESCE(SUM(c.population),0) AS n
      FROM cities c JOIN users u ON u.id = c.user_id WHERE u.role = 'player'`);
    return {
      accounts: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'player'"),
      cities: await count(`SELECT COUNT(*) AS n FROM cities c
        JOIN users u ON u.id = c.user_id WHERE u.role = 'player'`),
      populationTotal: Number(pop.n),
      alliances: await count('SELECT COUNT(*) AS n FROM alliances'),
      activeEvents: await count(
        `SELECT COUNT(*) AS n FROM events WHERE closed_at IS NULL
         AND starts_at <= ${now()} AND ends_at > ${now()}`),
      generatedAt: now(),
      note: 'Contagens reais e agregadas do servidor; nenhum dado pessoal é exposto.',
    };
  }

  // ----- Fase 7: métricas de negócio (admin, dados reais) -----
  async function businessMetrics() {
    const t = now();
    const DAY = 24 * 3600 * 1000;
    const count = async (sql, params = []) => Number((await db.get(sql, params)).n);
    const meta = await db.get(
      "SELECT value FROM app_meta WHERE key = 'activity_collection_started_at'");
    const collectionStartedAt = meta ? Number(meta.value) : null;
    const collectionAgeDays = collectionStartedAt
      ? Math.floor((t - collectionStartedAt) / DAY) : 0;
    const today = dayStr(t);
    const dayOffset = (days) => dayStr(t - days * DAY);
    const activeSince = (days) => count(
      `SELECT COUNT(DISTINCT a.user_id) AS n FROM activity_days a
       JOIN users u ON u.id = a.user_id WHERE u.role = 'player' AND a.day >= ?`,
      [dayOffset(days)]);
    const userDaysSince = (days) => count(
      `SELECT COUNT(*) AS n FROM activity_days a
       JOIN users u ON u.id = a.user_id WHERE u.role = 'player' AND a.day >= ?`,
      [dayOffset(days)]);

    // Retenção por coorte semanal (segunda-feira UTC do cadastro):
    // % da coorte ativa em algum dia da 2ª semana de conta (dias 7–13).
    const players = await db.all(
      "SELECT id, created_at FROM users WHERE role = 'player' ORDER BY created_at");
    const activity = await db.all('SELECT user_id, day FROM activity_days');
    const activityByUser = new Map();
    for (const row of activity) {
      if (!activityByUser.has(row.user_id)) activityByUser.set(row.user_id, new Set());
      activityByUser.get(row.user_id).add(row.day);
    }
    const cohortsMap = new Map();
    for (const p of players) {
      const d = new Date(p.created_at);
      const monday = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(),
        d.getUTCDate() - ((d.getUTCDay() + 6) % 7)));
      const key = monday.toISOString().slice(0, 10);
      if (!cohortsMap.has(key)) cohortsMap.set(key, []);
      cohortsMap.get(key).push(p);
    }
    const cohorts = [...cohortsMap.entries()]
      .sort((a, b) => (a[0] < b[0] ? -1 : 1)).slice(-8)
      .map(([cohortStart, members]) => {
      const cohortEnd = Date.parse(`${cohortStart}T00:00:00Z`) + 7 * DAY;
      const mature = cohortEnd + 14 * DAY <= t;
      const collected = collectionStartedAt !== null
        && collectionStartedAt <= Date.parse(`${cohortStart}T00:00:00Z`) + 7 * DAY;
      const sufficient = members.length >= 5 && mature && collected;
      let retained = 0;
      if (sufficient) {
        for (const p of members) {
          const days = activityByUser.get(p.id) || new Set();
          for (let offset = 7; offset < 14; offset++) {
            if (days.has(dayStr(p.created_at + offset * DAY))) { retained += 1; break; }
          }
        }
      }
      return {
        cohortStart, size: members.length, sufficient,
        retainedWeek2: sufficient ? retained : null,
        retentionWeek2Pct: sufficient
          ? Math.round((retained / members.length) * 1000) / 10 : null,
        note: sufficient ? null
          : 'sem dados suficientes (coorte pequena, recente ou anterior ao início da coleta de atividade)',
      };
    });

    const satisfactionAgg = await db.get(
      'SELECT COUNT(*) AS n, COALESCE(AVG(score),0) AS avgScore FROM satisfaction');
    const mv = metricsView();
    return {
      generatedAt: t,
      version: BETA_VERSION,
      collectionStartedAt,
      collectionNote: collectionStartedAt
        ? `Coleta leve de atividade (1 registro por conta/dia, sem rastreamento de telas) desde ${new Date(collectionStartedAt).toISOString()}. Períodos anteriores não têm dado de atividade — nada é estimado retroativamente.`
        : 'Coleta de atividade ainda não iniciada neste servidor.',
      accounts: {
        totalPlayers: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'player'"),
        guests: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'player' AND is_guest = 1"),
        registered: await count("SELECT COUNT(*) AS n FROM users WHERE role = 'player' AND is_guest = 0"),
        withCity: await count(`SELECT COUNT(*) AS n FROM cities c
          JOIN users u ON u.id = c.user_id WHERE u.role = 'player'`),
        new7d: await count(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'player' AND created_at >= ?", [t - 7 * DAY]),
        new30d: await count(
          "SELECT COUNT(*) AS n FROM users WHERE role = 'player' AND created_at >= ?", [t - 30 * DAY]),
        note: 'Contas administrativas fora da contagem.',
      },
      active: {
        dau: await activeSince(0),
        wau7d: await activeSince(6),
        mau30d: await activeSince(29),
        sufficient: { dau: collectionStartedAt !== null,
          wau7d: collectionAgeDays >= 6, mau30d: collectionAgeDays >= 29 },
        note: collectionAgeDays >= 29
          ? 'Contas distintas com atividade registrada no período (dia UTC).'
          : 'sem dados suficientes para o período completo: a coleta de atividade começou nesta versão, então WAU/MAU ainda são parciais (contam só desde o início da coleta).',
      },
      sessions: {
        userDays7d: await userDaysSince(6),
        userDays30d: await userDaysSince(29),
        sufficient: collectionAgeDays >= 29,
        note: 'Sessão aproximada = dia ativo por conta (coleta leve e respeitosa, sem rastrear aberturas individuais). Antes do início da coleta: sem dados suficientes.',
      },
      retention: { cohorts,
        note: 'Retenção da 2ª semana por coorte de cadastro. Coortes pequenas/recentes aparecem como "sem dados suficientes" em vez de percentuais enganosos.' },
      events: {
        participants: await count('SELECT COUNT(DISTINCT user_id) AS n FROM event_progress'),
        participations: await count('SELECT COUNT(*) AS n FROM event_progress'),
        claims: await count('SELECT COUNT(*) AS n FROM event_progress WHERE claimed_at IS NOT NULL'),
        activeEvents: await count(
          `SELECT COUNT(*) AS n FROM events WHERE closed_at IS NULL
           AND starts_at <= ${t} AND ends_at > ${t}`),
      },
      satisfaction: {
        responses: Number(satisfactionAgg.n),
        avgScore: Number(satisfactionAgg.n)
          ? Math.round(Number(satisfactionAgg.avgScore) * 100) / 100 : null,
        note: Number(satisfactionAgg.n) ? null : 'sem dados suficientes (nenhuma resposta ainda)',
      },
      errors: {
        requestsSinceBoot: mv.requests, errorsSinceBoot: mv.errors,
        errorRatePct: mv.errorRatePct, routeErrors: mv.routeErrors,
        syncConflictsSinceBoot: mv.syncConflicts,
        note: 'Erros HTTP 5xx em memória desde o boot desta instância (não é histórico completo).',
      },
      promo: {
        codes: await count('SELECT COUNT(*) AS n FROM promo_codes'),
        redemptions: await count('SELECT COUNT(*) AS n FROM promo_redemptions'),
        pendingCredits: await count(
          "SELECT COUNT(*) AS n FROM promo_redemptions WHERE status = 'pending'"),
      },
      loyalty: {
        unlocksByMilestone: await db.all(
          `SELECT milestone_key AS milestoneKey, COUNT(*) AS n
           FROM loyalty_unlocks GROUP BY milestone_key ORDER BY milestone_key`),
      },
    };
  }

  function metricValue(save, metric) {
    const stats = save.stats || {};
    if (metric === 'population') return Math.floor(save.population || 0);
    if (metric === 'buildings') return (save.buildings || []).length;
    return Math.floor(stats[metric] || 0);
  }

  async function refreshEventProgress(userId, save) {
    const rows = await db.all(
      `SELECT ep.*, e.metric FROM event_progress ep JOIN events e ON e.id = ep.event_id
       WHERE ep.user_id = ? AND ep.claimed_at IS NULL`, [userId]);
    for (const row of rows) {
      const progress = Math.max(0, metricValue(save, row.metric) - row.baseline);
      if (progress !== row.progress) {
        await db.run('UPDATE event_progress SET progress = ?, updated_at = ? WHERE event_id = ? AND user_id = ?', [progress, now(), row.event_id, userId]);
      }
    }
  }

  async function eventView(e, userId) {
    const t = now();
    const status = e.closed_at || t > e.ends_at ? 'closed' : (t < e.starts_at ? 'upcoming' : 'active');
    let mine = null;
    if (userId) {
      const p = await db.get('SELECT * FROM event_progress WHERE event_id = ? AND user_id = ?', [e.id, userId]);
      if (p) mine = { progress: p.progress, target: e.target, done: p.progress >= e.target, claimed: !!p.claimed_at };
    }
    return { id: e.id, title: e.title, description: e.description, metric: e.metric, target: e.target,
      reward: { coins: e.reward_coins, gems: e.reward_gems, tokens: e.reward_tokens },
      startsAt: e.starts_at, endsAt: e.ends_at, status, serverNow: t, mine };
  }

  async function isBlocked(a, b) {
    return !!await db.get('SELECT 1 FROM blocks WHERE (blocker_id = ? AND blocked_id = ?) OR (blocker_id = ? AND blocked_id = ?)', [a, b, b, a]);
  }
  async function areFriends(a, b) {
    return !!await db.get(`SELECT 1 FROM friendships WHERE status = 'accepted'
      AND ((requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?))`, [a, b, b, a]);
  }

  // ---------------- Rotas ----------------
  async function handle(req, res) {
    const started = now();
    metrics.requests += 1;
    securityHeaders(req, res);
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const method = req.method;
    const ip = req.socket.remoteAddress || 'unknown';
    let status = 500;
    try {
      if (method === 'OPTIONS') { res.writeHead(204); res.end(); status = 204; return; }

      // Arquivos do jogo e do painel admin (separado do jogo comum)
      if (method === 'GET' && (path === '/' || path === '/index.html' || path === '/city-empire.html')) {
        const file = join(rootDir, 'index.html');
        if (!existsSync(file)) { status = fail(res, 404, 'Jogo não encontrado. Rode npm run build.'); return; }
        // Fase 29 (desempenho): gzip com cache por mtime/tamanho +
        // ETag/304 — revisita não baixa o arquivo único de novo.
        const st = statSync(file);
        const cacheKey = `${st.mtimeMs}:${st.size}`;
        if (!indexCache || indexCache.key !== cacheKey) {
          const raw = readFileSync(file);
          indexCache = { key: cacheKey, raw, gz: gzipSync(raw, { level: 9 }),
            etag: `"${createHash('sha256').update(raw).digest('hex').slice(0, 32)}"` };
        }
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http: https:");
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('ETag', indexCache.etag);
        res.setHeader('Vary', 'Accept-Encoding');
        if (req.headers['if-none-match'] === indexCache.etag) {
          res.writeHead(304); res.end(); status = 304; return;
        }
        if (/\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8',
            'Content-Encoding': 'gzip', 'Content-Length': indexCache.gz.length });
          res.end(indexCache.gz);
        } else {
          res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8',
            'Content-Length': indexCache.raw.length });
          res.end(indexCache.raw);
        }
        status = 200; return;
      }
      if (method === 'GET' && (path === '/admin' || path === '/admin.js')) {
        const file = join(rootDir, 'server', path === '/admin' ? 'admin.html' : 'admin.js');
        if (!existsSync(file)) { status = fail(res, 404, 'Painel não encontrado.'); return; }
        res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'");
        res.writeHead(200, { 'Content-Type': path === '/admin' ? 'text/html; charset=utf-8' : 'text/javascript; charset=utf-8' });
        res.end(readFileSync(file));
        status = 200; return;
      }
      // ----- Fase 7: PWA instalável + site oficial -----
      // Manifest/service worker/ícones só fazem sentido via HTTP(S); o
      // arquivo único aberto do disco não registra nada disso.
      if (method === 'GET' && path === '/manifest.webmanifest') {
        const file = join(rootDir, 'public', 'manifest.webmanifest');
        if (!existsSync(file)) { status = fail(res, 404, 'Manifest não encontrado.'); return; }
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.writeHead(200, { 'Content-Type': 'application/manifest+json; charset=utf-8' });
        res.end(readFileSync(file));
        status = 200; return;
      }
      if (method === 'GET' && path === '/sw.js') {
        const file = join(rootDir, 'public', 'sw.js');
        if (!existsSync(file)) { status = fail(res, 404, 'Service worker não encontrado.'); return; }
        // Sem cache HTTP: o navegador sempre confere se há versão nova.
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Service-Worker-Allowed', '/');
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
        res.end(readFileSync(file, 'utf8').replaceAll('__CE_VERSION__', BETA_VERSION));
        status = 200; return;
      }
      const iconMatch = path.match(/^\/assets\/(icon-192|icon-512|icon-maskable-512|apple-touch-icon)\.png$/);
      if (method === 'GET' && (iconMatch || path === '/favicon.ico')) {
        const file = join(rootDir, 'assets',
          path === '/favicon.ico' ? 'icon-192.png' : `${iconMatch[1]}.png`);
        if (!existsSync(file)) { status = fail(res, 404, 'Ícone não encontrado.'); return; }
        res.setHeader('Cache-Control', 'public, max-age=86400');
        res.writeHead(200, { 'Content-Type': 'image/png' });
        res.end(readFileSync(file));
        status = 200; return;
      }
      // Site oficial/landing em /sobre (alias /site).
      if (method === 'GET' && (path === '/sobre' || path === '/site')) {
        const file = join(rootDir, 'server', 'landing.html');
        if (!existsSync(file)) { status = fail(res, 404, 'Página não encontrada.'); return; }
        res.setHeader('Content-Security-Policy',
          "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self'; connect-src 'self'");
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(readFileSync(file, 'utf8').replaceAll('__CE_VERSION__', BETA_VERSION));
        status = 200; return;
      }
      // Capturas reais do projeto p/ a landing — lista fechada (whitelist):
      // capturas do painel admin nunca são servidas publicamente.
      const LANDING_SHOTS = new Set(['02-mapa-cidade.png', '03-menu-construir.png',
        '30-mapa-terreno-futurista.png', '31-painel-imperio.png',
        '34-online-aliancas.png', '35-online-marketplace.png']);
      const shotMatch = path.match(/^\/sobre-assets\/([a-z0-9-]+\.png)$/);
      if (method === 'GET' && shotMatch && LANDING_SHOTS.has(shotMatch[1])) {
        const file = join(rootDir, 'screenshots', shotMatch[1]);
        res.setHeader('Cache-Control', 'public, max-age=86400');
        if (existsSync(file)) {
          res.writeHead(200, { 'Content-Type': 'image/png' });
          res.end(readFileSync(file));
        } else if (LANDING_SHOTS_JPEG[shotMatch[1]]) {
          // Produção (Render): PNGs não estão no repo (snapshot só leva
          // texto); serve a captura real embutida em landing-shots.mjs.
          res.writeHead(200, { 'Content-Type': 'image/jpeg' });
          res.end(Buffer.from(LANDING_SHOTS_JPEG[shotMatch[1]], 'base64'));
        } else { status = fail(res, 404, 'Captura não encontrada.'); return; }
        status = 200; return;
      }
      // Privacidade/termos renderizados dos documentos do repositório
      // (fonte única) e página de suporte.
      if (method === 'GET' && ['/privacidade', '/termos', '/suporte'].includes(path)) {
        let title; let description; let bodyHtml;
        if (path === '/suporte') {
          title = 'Suporte';
          description = 'Como falar com o suporte do City Empire, recuperar conta e excluir seus dados.';
          bodyHtml = supportPageBody();
        } else {
          const doc = path === '/privacidade' ? 'PRIVACIDADE.md' : 'TERMOS.md';
          const file = join(rootDir, 'docs', doc);
          if (!existsSync(file)) { status = fail(res, 404, 'Documento não encontrado.'); return; }
          title = path === '/privacidade' ? 'Política de Privacidade' : 'Termos de Uso';
          description = path === '/privacidade'
            ? 'Coleta mínima, finalidade declarada e controle do jogador no City Empire (LGPD).'
            : 'Termos de uso do City Empire: conta, conduta, itens virtuais e disponibilidade.';
          bodyHtml = markdownToHtml(readFileSync(file, 'utf8'));
        }
        res.setHeader('Content-Security-Policy',
          "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self'");
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(publicPageHtml({ title, description, bodyHtml, version: BETA_VERSION }));
        status = 200; return;
      }
      if (method === 'GET' && path === '/health') {
        let dbOk = true; let schemaVersion = null;
        try {
          await db.get('SELECT 1 AS ok');
          const row = await db.get('SELECT MAX(version) AS v FROM schema_migrations');
          schemaVersion = row ? Number(row.v) : null;
        } catch { dbOk = false; }
        status = json(res, dbOk ? 200 : 503, { ok: dbOk, version: BETA_VERSION,
          state: dbOk ? 'ready' : 'unavailable',
          bootMs: boot && boot.readyAt ? boot.readyAt - boot.startedAt : null,
          minClientVersion: MIN_CLIENT_VERSION,
          environment, database: db.dialect, schemaVersion, serverNow: now(),
          uptimeMs: now() - metrics.startedAt });
        return;
      }
      if (!path.startsWith('/api/')) { status = fail(res, 404, 'Rota não encontrada.'); return; }
      if (!rateLimit(`api:${ip}`, 600, 60_000)) {
        metrics.rateLimited += 1;
        status = fail(res, 429, 'Muitas requisições. Tente de novo em instantes.');
        return;
      }
      if (method === 'GET' && path === '/api/version') {
        status = json(res, 200, { version: BETA_VERSION, beta: true, serverNow: now(),
          // Fase 7 (cross-platform): o cliente compara a própria versão com
          // estes campos e avisa o jogador quando precisa atualizar.
          latestClientVersion: BETA_VERSION,
          minClientVersion: MIN_CLIENT_VERSION,
          features: { googleLogin: false, emailRecovery: false, pushNotifications: false,
            purchases: false, pwa: true, landing: true, promoCodes: true, loyalty: true,
            persistentWorld: true, globalSociety: true, geopolitics: true,
            spaceCooperation: true, cosmicCooperation: true,
            autonomousCivilizations: true, ecosystems: true,
            humanDevelopment: true, futureTechnologies: true,
            livingUniverse: true, cosmicExpansion: true,
            postPlanetary: true, cosmicMegastructures: true,
            cosmicPhenomena: true, cosmicGovernance: true,
            cosmicRegions: true, universalTime: true,
            universeAutonomy: true, universalGovernance: true,
            consolidation: true, progressiveOnboarding: true,
            wakingServer: true } });
        return;
      }
      // Estatísticas públicas agregadas da landing (sem login, sem dados pessoais).
      if (method === 'GET' && path === '/api/public/stats') {
        status = json(res, 200, await publicStats());
        return;
      }

      const body = ['POST', 'PUT', 'DELETE'].includes(method) ? await readBody(req) : {};
      const user = await currentUser(req);
      const requireUser = () => {
        if (!user) { status = fail(res, 401, 'Faça login para continuar.'); return false; }
        return true;
      };
      const authLimited = (action, identifier) => {
        if (rateLimit(`auth:${action}:${ip}:${identifier || ''}`, authRateLimit, 15 * 60_000)) return false;
        metrics.rateLimited += 1;
        status = fail(res, 429, 'Muitas tentativas. Aguarde alguns minutos.');
        return true;
      };

      // ----- Contas -----
      if (method === 'POST' && path === '/api/auth/register') {
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (authLimited('register', email)) return;
        if (!isEmail(email)) { status = fail(res, 400, 'E-mail inválido.'); return; }
        if (typeof body.password !== 'string' || body.password.length < 8) {
          status = fail(res, 400, 'A senha precisa de pelo menos 8 caracteres.'); return;
        }
        if (body.consent !== true) { status = fail(res, 400, 'É preciso aceitar a política de privacidade.'); return; }
        if (await db.get('SELECT 1 FROM users WHERE email = ?', [email])) {
          status = fail(res, 409, 'Já existe uma conta com esse e-mail.'); return;
        }
        const recoveryCode = newRecoveryCode();
        const info = await db.run(`INSERT INTO users (email, password_hash, display_name, consent_at, recovery_hash, created_at)
          VALUES (?, ?, ?, ?, ?, ?)`, [email, hashPassword(body.password), cleanName(body.displayName, email.split('@')[0]),
            now(), recoveryCodeHash(recoveryCode), now()]);
        const created = await db.get('SELECT * FROM users WHERE id = ?', [info.lastInsertRowid]);
        await audit(db, created.id, 'auth.register', email);
        status = json(res, 201, { token: await createSession(created.id), user: publicUser(created), recoveryCode,
          recoveryNotice: 'Guarde este código: ele é a única forma de recuperar a conta enquanto o e-mail de recuperação não está configurado.' });
        return;
      }
      if (method === 'POST' && path === '/api/auth/guest') {
        if (authLimited('guest', '')) return;
        const info = await db.run(`INSERT INTO users (display_name, is_guest, consent_at, created_at) VALUES (?, 1, ?, ?)`, [cleanName(body.displayName, `Prefeito convidado ${Math.floor(1000 + Math.random() * 9000)}`), now(), now()]);
        const created = await db.get('SELECT * FROM users WHERE id = ?', [info.lastInsertRowid]);
        await audit(db, created.id, 'auth.guest', null);
        status = json(res, 201, { token: await createSession(created.id), user: publicUser(created) });
        return;
      }
      if (method === 'POST' && path === '/api/auth/login') {
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (authLimited('login', email)) return;
        const found = isEmail(email) ? await db.get('SELECT * FROM users WHERE email = ?', [email]) : null;
        if (!found || !verifyPassword(body.password || '', found.password_hash)) {
          metrics.authFailures += 1;
          status = fail(res, 401, 'E-mail ou senha incorretos.');
          return;
        }
        const suspension = await activePunishment(found.id, ['suspend']);
        if (suspension) {
          metrics.authFailures += 1;
          status = fail(res, 403, `Conta suspensa temporariamente${suspension.ends_at ? ` até ${new Date(suspension.ends_at).toLocaleString('pt-BR')}` : ''}. Motivo: ${suspension.reason || 'moderação'}.`,
            { code: 'suspended', punishmentId: suspension.id, endsAt: suspension.ends_at });
          return;
        }
        await audit(db, found.id, 'auth.login', email);
        status = json(res, 200, { token: await createSession(found.id), user: publicUser(found) });
        return;
      }
      if (method === 'POST' && path === '/api/auth/link') {
        if (!requireUser()) return;
        if (!user.is_guest) { status = fail(res, 409, 'Esta conta já está vinculada a um e-mail.'); return; }
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (authLimited('link', email)) return;
        if (!isEmail(email)) { status = fail(res, 400, 'E-mail inválido.'); return; }
        if (typeof body.password !== 'string' || body.password.length < 8) {
          status = fail(res, 400, 'A senha precisa de pelo menos 8 caracteres.'); return;
        }
        if (body.consent !== true) { status = fail(res, 400, 'É preciso aceitar a política de privacidade.'); return; }
        if (await db.get('SELECT 1 FROM users WHERE email = ? AND id != ?', [email, user.id])) {
          status = fail(res, 409, 'Já existe uma conta com esse e-mail.'); return;
        }
        const recoveryCode = newRecoveryCode();
        await db.run(`UPDATE users SET email = ?, password_hash = ?, is_guest = 0, consent_at = ?,
          recovery_hash = ?, display_name = ? WHERE id = ?`, [email, hashPassword(body.password), now(), recoveryCodeHash(recoveryCode),
            cleanName(body.displayName, user.display_name), user.id]);
        const updated = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
        await audit(db, user.id, 'auth.link', email);
        status = json(res, 200, { user: publicUser(updated), recoveryCode,
          recoveryNotice: 'Guarde este código de recuperação. Seu progresso foi preservado.' });
        return;
      }
      if (method === 'POST' && path === '/api/auth/recover') {
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        if (authLimited('recover', email)) return;
        const found = isEmail(email) ? await db.get('SELECT * FROM users WHERE email = ?', [email]) : null;
        if (typeof body.newPassword !== 'string' || body.newPassword.length < 8) {
          status = fail(res, 400, 'A nova senha precisa de pelo menos 8 caracteres.'); return;
        }
        if (!found || !found.recovery_hash || recoveryCodeHash(body.recoveryCode || '') !== found.recovery_hash) {
          metrics.authFailures += 1;
          status = fail(res, 401, 'E-mail ou código de recuperação incorretos.');
          return;
        }
        const recoveryCode = newRecoveryCode(); // uso único: rotaciona
        await db.run('UPDATE users SET password_hash = ?, recovery_hash = ? WHERE id = ?', [hashPassword(body.newPassword), recoveryCodeHash(recoveryCode), found.id]);
        await db.run('DELETE FROM sessions WHERE user_id = ?', [found.id]);
        await audit(db, found.id, 'auth.recover', email);
        status = json(res, 200, { token: await createSession(found.id), user: publicUser(found), recoveryCode,
          recoveryNotice: 'Senha alterada. Este é seu NOVO código de recuperação; o antigo não funciona mais.' });
        return;
      }
      if (method === 'POST' && path === '/api/auth/logout') {
        if (!requireUser()) return;
        const header = req.headers.authorization || '';
        await db.run('DELETE FROM sessions WHERE token_hash = ?', [tokenHash(header.slice(7).trim())]);
        await audit(db, user.id, 'auth.logout', null);
        status = json(res, 200, { ok: true });
        return;
      }
      // ----- Compras: verificação PREPARADA, Google NÃO conectado (Fase 4) -----
      // Valida formato/produto/idempotência e registra a tentativa com o hash
      // do token. Sem credenciais do Google Play, NADA é creditado: a resposta
      // é honesta (501) e nenhum saldo muda. Quando houver conta Play +
      // service account, aqui entra a chamada à Play Developer API
      // (purchases.products.get) e só então o crédito idempotente.
      if (method === 'POST' && path === '/api/purchases/verify') {
        if (!requireUser()) return;
        if (authLimited('purchase-verify', String(user.id))) return;
        const productId = typeof body.productId === 'string' ? body.productId : '';
        const purchaseToken = typeof body.purchaseToken === 'string' ? body.purchaseToken : '';
        if (!PURCHASE_PRODUCTS[productId]) { status = fail(res, 400, 'Produto desconhecido.'); return; }
        if (purchaseToken.length < 20 || purchaseToken.length > 2048 || /\s/.test(purchaseToken)) {
          status = fail(res, 400, 'Token de compra em formato inválido.'); return;
        }
        const tokenHash = tokenHashOf(purchaseToken);
        const existing = await db.get('SELECT * FROM purchases WHERE token_hash = ?', [tokenHash]);
        if (existing) {
          status = json(res, 200, { ok: true, duplicate: true, credited: false,
            status: existing.status, productId: existing.product,
            note: 'Este token já foi registrado; nenhuma recompensa foi duplicada.' });
          return;
        }
        await db.run(`INSERT INTO purchases (user_id, product, status, created_at, token_hash, order_id)
          VALUES (?, ?, 'unverified_no_google', ?, ?, ?)`,
          [user.id, productId, now(), tokenHash,
            typeof body.orderId === 'string' ? body.orderId.slice(0, 128) : null]);
        await audit(db, user.id, 'purchase.verify.unverified', productId);
        status = json(res, 501, { ok: false, credited: false, status: 'unverified_no_google',
          error: 'Compras ainda não estão ativas: a verificação com o Google Play não está conectada. Nenhum valor foi cobrado ou creditado.' });
        return;
      }
      if (method === 'GET' && path === '/api/me') {
        if (!requireUser()) return;
        status = json(res, 200, { user: publicUser(user), city: citySummary(await cityRow(user.id)) });
        return;
      }
      if (method === 'PUT' && path === '/api/me/profile') {
        if (!requireUser()) return;
        const displayName = cleanName(body.displayName, user.display_name);
        const publicProfile = body.publicProfile === undefined ? user.public_profile : (body.publicProfile ? 1 : 0);
        await db.run('UPDATE users SET display_name = ?, public_profile = ? WHERE id = ?', [displayName, publicProfile, user.id]);
        status = json(res, 200, { user: publicUser(await db.get('SELECT * FROM users WHERE id = ?', [user.id])) });
        return;
      }
      if (method === 'GET' && path === '/api/me/export') {
        if (!requireUser()) return;
        const row = await cityRow(user.id);
        status = json(res, 200, {
          exportedAt: now(),
          user: publicUser(user),
          city: row ? { revision: row.revision, summary: citySummary(row), save: JSON.parse(row.save_json) } : null,
          friends: await db.all(`SELECT u.id, u.display_name FROM friendships f
            JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
            WHERE f.status = 'accepted' AND (f.requester_id = ? OR f.addressee_id = ?)`, [user.id, user.id, user.id]),
          tickets: await db.all('SELECT id, kind, subject, status, created_at FROM tickets WHERE user_id = ?', [user.id]),
          notifications: await db.all('SELECT kind, title, body, created_at FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 100', [user.id]),
          promoRedemptions: await db.all(`SELECT p.code, r.coins, r.gems, r.status,
            r.created_at AS createdAt, r.applied_at AS appliedAt
            FROM promo_redemptions r JOIN promo_codes p ON p.id = r.promo_id
            WHERE r.user_id = ? ORDER BY r.id`, [user.id]),
          loyalty: await loyaltyView(user),
          activityDays: await db.all(
            'SELECT day FROM activity_days WHERE user_id = ? ORDER BY day', [user.id]),
        });
        return;
      }
      if (method === 'DELETE' && path === '/api/me') {
        if (!requireUser()) return;
        if (user.role === 'admin') { status = fail(res, 403, 'Conta administrativa não pode ser excluída por aqui.'); return; }
        if (user.is_guest) {
          if (body.confirm !== 'EXCLUIR') { status = fail(res, 400, 'Confirme a exclusão digitando EXCLUIR.'); return; }
        } else if (!verifyPassword(body.password || '', user.password_hash)) {
          metrics.authFailures += 1;
          status = fail(res, 401, 'Senha incorreta para excluir a conta.');
          return;
        }
        await audit(db, user.id, 'account.delete', user.email || 'guest');
        // Fase 11: encerra escrows/contratos da sociedade sem prender
        // recursos de terceiros (reembolso à contraparte quando devido).
        await society.cleanupUser(user.id);
        // Fase 12: encerra conflitos/pactos/disputas e devolve fatias ao
        // pool livre, sem prender recursos; histórico permanece.
        await geopolitics.cleanupUser(user.id);
        // Fase 13: cancela projetos próprios com devolução de escrow e
        // encerra acordos/ofertas espaciais sem prender recursos.
        await space.cleanupUser(user.id);
        // Fase 14: devolve escrows cósmicos (projetos próprios e
        // contribuições em projetos de terceiros) e encerra
        // acordos/resoluções/votos sem prender recursos.
        await cosmos.cleanupUser(user.id);
        // Fase 15: cancela projetos conjuntos com devolução de escrow
        // (jogador e tesouro da civilização) e apaga relações/propostas.
        await civilizations.cleanupUser(user.id);
        // Fase 16: devolve escrows de projetos ambientais e remove
        // áreas protegidas do jogador (revertendo a participação).
        await ecosystems.cleanupUser(user.id);
        // Fase 17: devolve escrows de projetos sociais/culturais.
        await humanDevelopment.cleanupUser(user.id);
        // Fase 18: devolve escrows de projetos tecnológicos conjuntos.
        await futureTechnologies.cleanupUser(user.id);
        // Fase 19: devolve escrows de programas do universo e remove
        // adesões/votos/perfil sem prender recursos.
        await universe.cleanupUser(user.id);
        // Fase 20: liquida regulações abertas (escrow) e apaga
        // cartografia/perfil da expansão sem prender recursos.
        await expansion.cleanupUser(user.id);
        // Fase 21: liquida projetos pós-planetários abertos (escrow) e
        // apaga o perfil sem prender recursos.
        await postplanetary.cleanupUser(user.id);
        // Fase 22: liquida megaconstruções próprias e devolve
        // contribuições em projetos alheios sem prender escrow.
        await megastructures.cleanupUser(user.id);
        // Fase 23: liquida ciência colaborativa própria e devolve
        // contribuições em projetos alheios sem prender escrow.
        await phenomena.cleanupUser(user.id);
        // Fase 24: dissolve organizações próprias distribuindo o
        // fundo, devolve escrows e encerra acordos sem prender
        // recursos de terceiros.
        await governance.cleanupUser(user.id);
        // Fase 25: liquida projetos de rede e ofertas comerciais
        // abertas sem prender escrow.
        await regions25.cleanupUser(user.id);
        // Fase 26: liquida projetos temporais abertos sem prender escrow.
        await deeptime26.cleanupUser(user.id);
        // Fase 27: liquida projetos de autonomia abertos sem prender escrow.
        await autonomy27.cleanupUser(user.id);
        await universal28.cleanupUser(user.id);
        // Liderança de aliança: transfere ou dissolve antes de excluir.
        const myAlliance = await db.get(
          `SELECT a.id, m.role FROM alliance_members m JOIN alliances a ON a.id = m.alliance_id
           WHERE m.user_id = ?`, [user.id]);
        if (myAlliance && myAlliance.role === 'leader') {
          const heir = await db.get(
            `SELECT user_id FROM alliance_members WHERE alliance_id = ? AND user_id != ?
             ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined_at LIMIT 1`,
            [myAlliance.id, user.id]);
          if (heir) {
            await db.run("UPDATE alliance_members SET role = 'leader' WHERE alliance_id = ? AND user_id = ?",
              [myAlliance.id, heir.user_id]);
          }
        }
        await db.transaction(async () => {
          // Ordem importa por causa das chaves estrangeiras.
          await db.run('DELETE FROM ticket_messages WHERE ticket_id IN (SELECT id FROM tickets WHERE user_id = ?) OR author_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM city_revisions WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM promo_redemptions WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM loyalty_unlocks WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM activity_days WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM punishments WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM satisfaction WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM experiment_assignments WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM suggestion_votes WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM suggestions WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM messages WHERE sender_id = ? OR receiver_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM league_entries WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM alliance_requests WHERE user_id = ?', [user.id]);
          await db.run('DELETE FROM alliance_members WHERE user_id = ?', [user.id]);
          await db.run("DELETE FROM marketplace_offers WHERE seller_id = ? AND status = 'open'", [user.id]);
          for (const table of ['sessions', 'cities', 'event_progress', 'tickets',
            'notifications', 'notif_prefs', 'sync_log', 'idempotency', 'purchases']) {
            await db.run(`DELETE FROM ${table} WHERE user_id = ?`, [user.id]);
          }
          await db.run('DELETE FROM friendships WHERE requester_id = ? OR addressee_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM blocks WHERE blocker_id = ? OR blocked_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM gifts WHERE sender_id = ? OR receiver_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM reports WHERE reporter_id = ? OR reported_id = ?', [user.id, user.id]);
          await db.run('DELETE FROM users WHERE id = ?', [user.id]);
        });
        status = json(res, 200, { ok: true, deleted: true });
        return;
      }

      // ----- Sincronização -----
      if (method === 'GET' && path === '/api/sync') {
        if (!requireUser()) return;
        const row = await cityRow(user.id);
        if (!row) { status = json(res, 200, { hasCity: false, revision: 0, serverNow: now() }); return; }
        status = json(res, 200, { hasCity: true, revision: row.revision, save: JSON.parse(row.save_json),
          summary: citySummary(row), serverNow: now() },
          { ETag: `"rev-${row.revision}"` });
        return;
      }
      if (method === 'POST' && path === '/api/sync') {
        if (!requireUser()) return;
        // Compatibilidade cliente/servidor: cliente antigo demais não grava
        // save (426 com instrução clara); nada é sobrescrito. Sem o header
        // (clientes antigos/testes), o comportamento anterior é mantido.
        const clientVersion = req.headers['x-client-version'];
        if (clientVersion && compareVersions(clientVersion, MIN_CLIENT_VERSION) < 0) {
          status = fail(res, 426,
            `Sua versão do jogo (${clientVersion}) é antiga demais para sincronizar. Atualize para a versão ${BETA_VERSION} (recarregue a página ou reinstale o app) — sua cidade local continua salva neste aparelho.`,
            { code: 'client_outdated', minClientVersion: MIN_CLIENT_VERSION,
              latestClientVersion: BETA_VERSION });
          return;
        }
        const idemKey = body.idempotencyKey || req.headers['idempotency-key'];
        const seen = await idempotent(user.id, idemKey);
        if (seen) { status = json(res, seen.status || 200, seen.body); return; }
        const check = validateSave(body.save, now());
        if (!check.ok) {
          await db.run('INSERT INTO suspicion_log (user_id, detail, created_at) VALUES (?, ?, ?)', [user.id, `save rejeitado: ${check.problems.join('; ')}`.slice(0, 500), now()]);
          await audit(db, user.id, 'sync.rejected', check.problems.join('; '));
          status = fail(res, 422, 'Save inválido ou fora dos limites plausíveis.', { problems: check.problems });
          return;
        }
        const row = await cityRow(user.id);
        const baseRevision = Number(body.baseRevision || 0);
        if (row && baseRevision !== row.revision) {
          metrics.syncConflicts += 1;
          await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', [user.id, row.revision, 'conflict', `base ${baseRevision} != servidor ${row.revision}`, now()]);
          status = fail(res, 409, 'A cidade na nuvem mudou desde a última sincronização.',
            { code: 'sync_conflict', serverRevision: row.revision, serverSummary: citySummary(row) });
          return;
        }
        if (!row && baseRevision !== 0) {
          status = fail(res, 409, 'Não há cidade na nuvem para essa revisão.',
            { code: 'sync_conflict', serverRevision: 0, serverSummary: null });
          return;
        }
        const revision = row ? row.revision + 1 : 1;
        await db.run(`INSERT INTO cities (user_id, save_json, save_version, revision, city_name, level,
            population, development, economy, achievements, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(user_id) DO UPDATE SET save_json = excluded.save_json,
            save_version = excluded.save_version, revision = excluded.revision,
            city_name = excluded.city_name, level = excluded.level, population = excluded.population,
            development = excluded.development, economy = excluded.economy,
            achievements = excluded.achievements, updated_at = excluded.updated_at`, [user.id, JSON.stringify(check.state), check.state.version, revision,
            check.summary.cityName, check.metrics.level, check.metrics.population,
            check.metrics.development, check.metrics.economy, check.metrics.achievements, now()]);
        await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)', [user.id, revision, 'push', null, now()]);
        await recordRevision(user.id, revision, check.state, 'sync');
        await refreshEventProgress(user.id, check.state);
        metrics.syncs += 1;
        // Fase 7: créditos promocionais pendentes (resgatados antes de ter
        // cidade na nuvem) são aplicados agora, uma única vez, e a revisão
        // final devolvida já inclui esse crédito.
        const promoApplied = await applyPendingPromoCredits(user.id);
        const finalRevision = promoApplied.revision || revision;
        const responseBody = { ok: true, revision: finalRevision,
          summary: { ...check.summary, revision: finalRevision }, serverNow: now(),
          ...(promoApplied.applied.length
            ? { appliedCredits: promoApplied.applied } : {}) };
        await storeIdempotent(user.id, idemKey, { status: 200, body: responseBody });
        status = json(res, 200, responseBody, { ETag: `"rev-${finalRevision}"` });
        return;
      }
      if (method === 'GET' && path === '/api/sync/log') {
        if (!requireUser()) return;
        status = json(res, 200, { log: await db.all(
          'SELECT revision, action, detail, created_at AS createdAt FROM sync_log WHERE user_id = ? ORDER BY id DESC LIMIT 50', [user.id]) });
        return;
      }

      // ----- Eventos online (relógio do servidor) -----
      if (method === 'GET' && path === '/api/events') {
        const events = await db.all('SELECT * FROM events ORDER BY starts_at DESC, id ASC LIMIT 20');
        status = json(res, 200, { serverNow: now(), events: await Promise.all(events.map((e) => eventView(e, user && user.id))) });
        return;
      }
      const eventMatch = path.match(/^\/api\/events\/(\d+)\/(join|claim|ranking)$/);
      if (eventMatch) {
        const eventId = Number(eventMatch[1]);
        const action = eventMatch[2];
        const event = await db.get('SELECT * FROM events WHERE id = ?', [eventId]);
        if (!event) { status = fail(res, 404, 'Evento não encontrado.'); return; }
        if (method === 'GET' && action === 'ranking') {
          const rows = await db.all(`SELECT u.id AS userId, u.display_name AS displayName, ep.progress,
              ep.claimed_at AS claimedAt FROM event_progress ep JOIN users u ON u.id = ep.user_id
              WHERE ep.event_id = ? ORDER BY ep.progress DESC LIMIT 50`, [eventId]);
          status = json(res, 200, { event: await eventView(event, user && user.id), ranking: rows });
          return;
        }
        if (!requireUser()) return;
        if (method === 'POST' && action === 'join') {
          const view = await eventView(event, user.id);
          if (view.status !== 'active') { status = fail(res, 409, 'Evento não está ativo.'); return; }
          const row = await cityRow(user.id);
          const baseline = row ? metricValue(JSON.parse(row.save_json), event.metric) : 0;
          await db.run(`INSERT OR IGNORE INTO event_progress (event_id, user_id, baseline, progress, updated_at)
            VALUES (?, ?, ?, 0, ?)`, [eventId, user.id, baseline, now()]);
          await audit(db, user.id, 'event.join', String(eventId));
          status = json(res, 200, { event: await eventView(event, user.id) });
          return;
        }
        if (method === 'POST' && action === 'claim') {
          const idemKey = body.idempotencyKey || req.headers['idempotency-key'];
          const seen = await idempotent(user.id, idemKey);
          if (seen) { status = json(res, seen.status || 200, seen.body); return; }
          const progress = await db.get('SELECT * FROM event_progress WHERE event_id = ? AND user_id = ?', [eventId, user.id]);
          if (!progress) { status = fail(res, 409, 'Você ainda não entrou neste evento.'); return; }
          if (progress.claimed_at) { status = fail(res, 409, 'Recompensa já resgatada.'); return; }
          const row = await cityRow(user.id);
          if (row) await refreshEventProgress(user.id, JSON.parse(row.save_json));
          const fresh = await db.get('SELECT * FROM event_progress WHERE event_id = ? AND user_id = ?', [eventId, user.id]);
          if (fresh.progress < event.target) {
            status = fail(res, 409, 'Objetivo do evento ainda não concluído.',
              { progress: fresh.progress, target: event.target });
            return;
          }
          const revision = await creditCity(user.id,
            { coins: event.reward_coins, gems: event.reward_gems, tokens: event.reward_tokens },
            `evento ${eventId}`);
          if (revision === null) { status = fail(res, 409, 'Sincronize sua cidade antes de resgatar.'); return; }
          await db.run('UPDATE event_progress SET claimed_at = ?, updated_at = ? WHERE event_id = ? AND user_id = ?', [now(), now(), eventId, user.id]);
          await notify(db, user.id, 'reward', 'Recompensa de evento', `Você resgatou a recompensa de "${event.title}".`);
          await audit(db, user.id, 'event.claim', String(eventId));
          const responseBody = { ok: true, revision,
            reward: { coins: event.reward_coins, gems: event.reward_gems, tokens: event.reward_tokens } };
          await storeIdempotent(user.id, idemKey, { status: 200, body: responseBody });
          status = json(res, 200, responseBody);
          return;
        }
      }

      // ----- Rankings (a partir de saves validados) -----
      const rankingMatch = path.match(/^\/api\/rankings\/(level|population|development|economy|achievements)$/);
      if (method === 'GET' && rankingMatch) {
        const kind = rankingMatch[1];
        const season = url.searchParams.get('season') || 'geral';
        const rows = await db.all(`SELECT u.id AS userId, u.display_name AS displayName, c.city_name AS cityName,
            c.${kind} AS value, c.level, c.population, u.created_at AS accountCreatedAt
            FROM cities c JOIN users u ON u.id = c.user_id
            WHERE u.public_profile = 1 ORDER BY c.${kind} DESC, c.updated_at ASC LIMIT 50`);
        // Distintivo de veterano (fidelidade) ao lado do nome no ranking.
        for (const row of rows) {
          const loyalty = loyaltyTitleFor(row.accountCreatedAt, now());
          row.loyaltyTitle = loyalty.title;
          row.loyaltyBadge = loyalty.badge;
          delete row.accountCreatedAt;
        }
        status = json(res, 200, { kind, season, serverNow: now(), ranking: rows });
        return;
      }

      // ----- Social -----
      if (method === 'GET' && path === '/api/players/search') {
        if (!requireUser()) return;
        const q = (url.searchParams.get('q') || '').trim().slice(0, 32);
        if (q.length < 2) { status = json(res, 200, { players: [] }); return; }
        const rows = await db.all(`SELECT u.*, c.city_name, c.level, c.population, c.development, c.achievements, c.updated_at
          FROM users u LEFT JOIN cities c ON c.user_id = u.id
          WHERE u.id != ? AND u.public_profile = 1 AND u.role = 'player'
            AND (u.display_name LIKE ? OR c.city_name LIKE ?) LIMIT 20`, [user.id, `%${q}%`, `%${q}%`]);
        const visible = [];
        for (const r of rows) if (!(await isBlocked(user.id, r.id))) visible.push(r);
        status = json(res, 200, { players: visible.map((r) => publicCitySummary(r.city_name ? r : null, r)) });
        return;
      }
      const playerMatch = path.match(/^\/api\/players\/(\d+)(\/city|\/block|\/report)?$/);
      if (playerMatch) {
        if (!requireUser()) return;
        const targetId = Number(playerMatch[1]);
        const sub = playerMatch[2] || '';
        const target = await db.get('SELECT * FROM users WHERE id = ?', [targetId]);
        if (!target || target.role !== 'player') { status = fail(res, 404, 'Jogador não encontrado.'); return; }
        if (method === 'GET' && sub === '') {
          if (!target.public_profile && targetId !== user.id && !await areFriends(user.id, targetId)) {
            status = fail(res, 403, 'Perfil privado.'); return;
          }
          const targetLoyalty = loyaltyTitleFor(target.created_at, now());
          status = json(res, 200, { player: {
              ...publicCitySummary(await cityRow(targetId), target),
              loyaltyTitle: targetLoyalty.title, loyaltyBadge: targetLoyalty.badge },
            isFriend: await areFriends(user.id, targetId) });
          return;
        }
        if (method === 'GET' && sub === '/city') {
          if (await isBlocked(user.id, targetId)) { status = fail(res, 403, 'Visita indisponível.'); return; }
          if (!target.public_profile && targetId !== user.id && !await areFriends(user.id, targetId)) {
            status = fail(res, 403, 'Cidade privada.'); return;
          }
          const row = await cityRow(targetId);
          if (!row) { status = fail(res, 404, 'Este jogador ainda não sincronizou uma cidade.'); return; }
          status = json(res, 200, { readOnly: true, player: publicCitySummary(row, target),
            city: publicSnapshot(row.save_json) });
          return;
        }
        if (method === 'POST' && sub === '/block') {
          if (targetId === user.id) { status = fail(res, 400, 'Você não pode bloquear a si mesmo.'); return; }
          await db.run('INSERT OR IGNORE INTO blocks (blocker_id, blocked_id, created_at) VALUES (?, ?, ?)', [user.id, targetId, now()]);
          await db.run('DELETE FROM friendships WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)', [user.id, targetId, targetId, user.id]);
          await audit(db, user.id, 'social.block', String(targetId));
          status = json(res, 200, { ok: true, blocked: true });
          return;
        }
        if (method === 'DELETE' && sub === '/block') {
          await db.run('DELETE FROM blocks WHERE blocker_id = ? AND blocked_id = ?', [user.id, targetId]);
          status = json(res, 200, { ok: true, blocked: false });
          return;
        }
        if (method === 'POST' && sub === '/report') {
          const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
          if (!reason) { status = fail(res, 400, 'Descreva o motivo da denúncia.'); return; }
          await db.run('INSERT INTO reports (reporter_id, reported_id, reason, created_at) VALUES (?, ?, ?, ?)', [user.id, targetId, reason, now()]);
          await audit(db, user.id, 'social.report', String(targetId));
          status = json(res, 201, { ok: true });
          return;
        }
      }
      if (method === 'GET' && path === '/api/friends') {
        if (!requireUser()) return;
        const rows = await db.all(`SELECT f.id, f.status, f.requester_id, f.addressee_id,
            u.id AS userId, u.display_name AS displayName, c.city_name AS cityName, c.level, c.population
            FROM friendships f
            JOIN users u ON u.id = CASE WHEN f.requester_id = ? THEN f.addressee_id ELSE f.requester_id END
            LEFT JOIN cities c ON c.user_id = u.id
            WHERE f.requester_id = ? OR f.addressee_id = ?`, [user.id, user.id, user.id]);
        status = json(res, 200, {
          friends: rows.filter((r) => r.status === 'accepted'),
          incoming: rows.filter((r) => r.status === 'pending' && r.addressee_id === user.id),
          outgoing: rows.filter((r) => r.status === 'pending' && r.requester_id === user.id),
        });
        return;
      }
      if (method === 'POST' && path === '/api/friends/request') {
        if (!requireUser()) return;
        const targetId = Number(body.userId);
        if (!targetId || targetId === user.id) { status = fail(res, 400, 'Jogador inválido.'); return; }
        const target = await db.get("SELECT * FROM users WHERE id = ? AND role = 'player'", [targetId]);
        if (!target) { status = fail(res, 404, 'Jogador não encontrado.'); return; }
        if (await isBlocked(user.id, targetId)) { status = fail(res, 403, 'Não é possível enviar pedido para este jogador.'); return; }
        const existing = await db.get(`SELECT * FROM friendships
          WHERE (requester_id = ? AND addressee_id = ?) OR (requester_id = ? AND addressee_id = ?)`, [user.id, targetId, targetId, user.id]);
        if (existing) {
          status = fail(res, 409, existing.status === 'accepted' ? 'Vocês já são amigos.' : 'Já existe um pedido pendente.');
          return;
        }
        const info = await db.run('INSERT INTO friendships (requester_id, addressee_id, created_at) VALUES (?, ?, ?)', [user.id, targetId, now()]);
        await notify(db, targetId, 'news', 'Pedido de amizade', `${user.display_name} quer ser seu amigo no City Empire.`);
        status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
        return;
      }
      const friendMatch = path.match(/^\/api\/friends\/(\d+)\/(accept|decline)$/);
      if (method === 'POST' && friendMatch) {
        if (!requireUser()) return;
        const row = await db.get('SELECT * FROM friendships WHERE id = ?', [Number(friendMatch[1])]);
        if (!row || row.addressee_id !== user.id || row.status !== 'pending') {
          status = fail(res, 404, 'Pedido não encontrado.'); return;
        }
        const next = friendMatch[2] === 'accept' ? 'accepted' : 'declined';
        if (next === 'declined') await db.run('DELETE FROM friendships WHERE id = ?', [row.id]);
        else await db.run("UPDATE friendships SET status = 'accepted' WHERE id = ?", [row.id]);
        if (next === 'accepted') await notify(db, row.requester_id, 'news', 'Amizade aceita', `${user.display_name} aceitou seu pedido.`);
        status = json(res, 200, { ok: true, status: next });
        return;
      }
      if (method === 'POST' && path === '/api/gifts') {
        if (!requireUser()) return;
        const receiverId = Number(body.receiverId);
        if (!receiverId || receiverId === user.id) { status = fail(res, 400, 'Destinatário inválido.'); return; }
        const receiver = await db.get("SELECT * FROM users WHERE id = ? AND role = 'player'", [receiverId]);
        if (!receiver) { status = fail(res, 404, 'Jogador não encontrado.'); return; }
        if (await isBlocked(user.id, receiverId)) { status = fail(res, 403, 'Não é possível presentear este jogador.'); return; }
        const today = dayStr(now());
        const sentToday = await db.get('SELECT COUNT(*) AS n FROM gifts WHERE sender_id = ? AND day = ?', [user.id, today]).n;
        if (sentToday >= GIFT_MAX_PER_DAY) { status = fail(res, 429, 'Limite diário de presentes atingido.'); return; }
        try {
          const info = await db.run('INSERT INTO gifts (sender_id, receiver_id, coins, day, created_at) VALUES (?, ?, ?, ?, ?)', [user.id, receiverId, GIFT_COINS, today, now()]);
          await notify(db, receiverId, 'reward', 'Presente recebido', `${user.display_name} te enviou ${GIFT_COINS} moedas.`);
          status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid), coins: GIFT_COINS });
        } catch {
          status = fail(res, 409, 'Você já presenteou este jogador hoje.');
        }
        return;
      }
      if (method === 'GET' && path === '/api/gifts') {
        if (!requireUser()) return;
        status = json(res, 200, { gifts: await db.all(`SELECT g.id, g.coins, g.claimed_at AS claimedAt,
            g.created_at AS createdAt, u.display_name AS fromName FROM gifts g
            JOIN users u ON u.id = g.sender_id WHERE g.receiver_id = ? ORDER BY g.id DESC LIMIT 50`, [user.id]) });
        return;
      }
      const giftMatch = path.match(/^\/api\/gifts\/(\d+)\/claim$/);
      if (method === 'POST' && giftMatch) {
        if (!requireUser()) return;
        const gift = await db.get('SELECT * FROM gifts WHERE id = ? AND receiver_id = ?', [Number(giftMatch[1]), user.id]);
        if (!gift) { status = fail(res, 404, 'Presente não encontrado.'); return; }
        if (gift.claimed_at) { status = fail(res, 409, 'Presente já resgatado.'); return; }
        const revision = await creditCity(user.id, { coins: gift.coins }, `presente ${gift.id}`);
        if (revision === null) { status = fail(res, 409, 'Sincronize sua cidade antes de resgatar.'); return; }
        await db.run('UPDATE gifts SET claimed_at = ? WHERE id = ?', [now(), gift.id]);
        status = json(res, 200, { ok: true, coins: gift.coins, revision });
        return;
      }

      // ----- Notícias, tickets, notificações -----
      if (method === 'GET' && path === '/api/news') {
        status = json(res, 200, { news: await db.all(
          'SELECT id, kind, title, body, published_at AS publishedAt FROM news ORDER BY id DESC LIMIT 30') });
        return;
      }
      if (method === 'POST' && path === '/api/tickets') {
        if (!requireUser()) return;
        const kind = ['support', 'feedback', 'bug'].includes(body.kind) ? body.kind : 'support';
        const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 140) : '';
        const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';
        if (!subject || !text) { status = fail(res, 400, 'Assunto e mensagem são obrigatórios.'); return; }
        if (user.role !== 'admin' && filteredOrFail(res, `${subject} ${text}`)) return;
        const info = await db.run('INSERT INTO tickets (user_id, kind, subject, created_at, updated_at) VALUES (?, ?, ?, ?, ?)', [user.id, kind, subject, now(), now()]);
        await db.run('INSERT INTO ticket_messages (ticket_id, author_id, body, created_at) VALUES (?, ?, ?, ?)', [info.lastInsertRowid, user.id, text, now()]);
        status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
        return;
      }
      if (method === 'GET' && path === '/api/tickets') {
        if (!requireUser()) return;
        status = json(res, 200, { tickets: await db.all(
          'SELECT id, kind, subject, status, created_at AS createdAt, updated_at AS updatedAt FROM tickets WHERE user_id = ? ORDER BY id DESC', [user.id]) });
        return;
      }
      const ticketMatch = path.match(/^\/api\/tickets\/(\d+)(\/messages)?$/);
      if (ticketMatch) {
        if (!requireUser()) return;
        const ticket = await db.get('SELECT * FROM tickets WHERE id = ?', [Number(ticketMatch[1])]);
        if (!ticket || (ticket.user_id !== user.id && user.role !== 'admin')) {
          status = fail(res, 404, 'Ticket não encontrado.'); return;
        }
        if (method === 'GET' && !ticketMatch[2]) {
          status = json(res, 200, { ticket: { id: ticket.id, kind: ticket.kind, subject: ticket.subject,
              status: ticket.status, createdAt: ticket.created_at },
            messages: await db.all(`SELECT m.body, m.created_at AS createdAt, u.display_name AS author,
              u.role AS authorRole FROM ticket_messages m JOIN users u ON u.id = m.author_id
              WHERE m.ticket_id = ? ORDER BY m.id`, [ticket.id]) });
          return;
        }
        if (method === 'POST' && ticketMatch[2]) {
          const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : '';
          if (!text) { status = fail(res, 400, 'Mensagem vazia.'); return; }
          if (user.role !== 'admin' && filteredOrFail(res, text)) return;
          await db.run('INSERT INTO ticket_messages (ticket_id, author_id, body, created_at) VALUES (?, ?, ?, ?)', [ticket.id, user.id, text, now()]);
          await db.run('UPDATE tickets SET status = ?, updated_at = ? WHERE id = ?', [user.role === 'admin' ? 'answered' : 'open', now(), ticket.id]);
          if (user.role === 'admin') await notify(db, ticket.user_id, 'news', 'Suporte respondeu', ticket.subject);
          status = json(res, 201, { ok: true });
          return;
        }
      }
      if (method === 'GET' && path === '/api/notifications') {
        if (!requireUser()) return;
        status = json(res, 200, { notifications: await db.all(
          `SELECT id, kind, title, body, read_at AS readAt, created_at AS createdAt
           FROM notifications WHERE user_id = ? ORDER BY id DESC LIMIT 50`, [user.id]) });
        return;
      }
      if (method === 'POST' && path === '/api/notifications/read') {
        if (!requireUser()) return;
        await db.run('UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL', [now(), user.id]);
        status = json(res, 200, { ok: true });
        return;
      }
      if (path === '/api/notifications/prefs' && (method === 'GET' || method === 'PUT')) {
        if (!requireUser()) return;
        if (method === 'PUT') {
          const cols = ['construction', 'production', 'events', 'rewards', 'news'];
          const current = await db.get('SELECT * FROM notif_prefs WHERE user_id = ?', [user.id])
            || { construction: 1, production: 1, events: 1, rewards: 1, news: 1 };
          for (const col of cols) if (body[col] !== undefined) current[col] = body[col] ? 1 : 0;
          await db.run(`INSERT INTO notif_prefs (user_id, construction, production, events, rewards, news)
            VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
            construction = excluded.construction, production = excluded.production,
            events = excluded.events, rewards = excluded.rewards, news = excluded.news`, [user.id, current.construction, current.production, current.events, current.rewards, current.news]);
        }
        const prefs = await db.get('SELECT * FROM notif_prefs WHERE user_id = ?', [user.id])
          || { construction: 1, production: 1, events: 1, rewards: 1, news: 1 };
        status = json(res, 200, { prefs: { construction: !!prefs.construction, production: !!prefs.production,
          events: !!prefs.events, rewards: !!prefs.rewards, news: !!prefs.news },
          pushAndroid: false,
          pushNotice: 'Push no Android depende do APK + FCM (Fase 4). Aqui as notificações ficam na caixa do jogo.' });
        return;
      }

      // ----- Fase 5.2: alianças, marketplace, mensagens, ligas,
      // diplomacia e comunidade (servidor local; público só após deploy) -----
      const allianceOf = async (userId) => await db.get(
        `SELECT a.*, m.role AS my_role FROM alliance_members m
         JOIN alliances a ON a.id = m.alliance_id WHERE m.user_id = ?`, [userId]);
      const allianceView = async (a, viewerId) => {
        const members = await db.all(
          `SELECT u.id AS userId, u.display_name AS displayName, m.role, m.joined_at AS joinedAt,
                  c.city_name AS cityName, c.level, c.population
           FROM alliance_members m JOIN users u ON u.id = m.user_id
           LEFT JOIN cities c ON c.user_id = u.id
           WHERE m.alliance_id = ? ORDER BY CASE m.role WHEN 'leader' THEN 0 WHEN 'officer' THEN 1 ELSE 2 END, m.joined_at`,
          [a.id]);
        const isMember = members.some((m) => m.userId === viewerId);
        let mission = null;
        if (isMember) {
          let total = 0;
          for (const m of members) {
            const row = await cityRow(m.userId);
            if (row) total += metricValue(JSON.parse(row.save_json), a.mission_metric);
          }
          mission = { metric: a.mission_metric, target: a.mission_target,
            progress: Math.max(0, total - a.mission_baseline),
            done: Math.max(0, total - a.mission_baseline) >= a.mission_target,
            claimed: !!a.mission_claimed_at, rewardCoinsEach: 2000 };
        }
        return { id: a.id, name: a.name, symbol: a.symbol, description: a.description,
          level: a.level, score: a.score, memberCount: members.length,
          members: isMember ? members : members.map((m) => ({ displayName: m.displayName, role: m.role })),
          myRole: isMember ? members.find((m) => m.userId === viewerId).role : null,
          mission, createdAt: a.created_at };
      };
      const requireAllianceRole = async (allianceId, roles) => {
        const mine = await allianceOf(user.id);
        if (!mine || mine.id !== allianceId) return null;
        if (roles && !roles.includes(mine.my_role)) return null;
        return mine;
      };

      if (method === 'GET' && path === '/api/alliances') {
        if (!requireUser()) return;
        const rows = await db.all(
          `SELECT a.*, COUNT(m.user_id) AS member_count FROM alliances a
           LEFT JOIN alliance_members m ON m.alliance_id = a.id
           GROUP BY a.id ORDER BY a.score DESC, a.id LIMIT 50`);
        status = json(res, 200, { alliances: await Promise.all(rows.map((a) => allianceView(a, user.id))),
          mine: (await allianceOf(user.id)) ? await allianceView(await allianceOf(user.id), user.id) : null,
          requests: await db.all(
            `SELECT r.id, r.kind, r.alliance_id AS allianceId, a.name AS allianceName,
                    u.display_name AS userName, r.user_id AS userId
             FROM alliance_requests r JOIN alliances a ON a.id = r.alliance_id
             JOIN users u ON u.id = r.user_id
             WHERE r.status = 'pending' AND (r.user_id = ? OR r.alliance_id IN
               (SELECT alliance_id FROM alliance_members WHERE user_id = ? AND role IN ('leader','officer')))`,
            [user.id, user.id]) });
        return;
      }
      if (method === 'POST' && path === '/api/alliances') {
        if (!requireUser()) return;
        if (await allianceOf(user.id)) { status = fail(res, 409, 'Você já está numa aliança. Saia dela antes de criar outra.'); return; }
        const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ').slice(0, 40) : '';
        if (name.length < 3) { status = fail(res, 400, 'Nome da aliança precisa de pelo menos 3 caracteres.'); return; }
        if (await db.get('SELECT 1 FROM alliances WHERE name = ?', [name])) {
          status = fail(res, 409, 'Já existe uma aliança com esse nome.'); return;
        }
        const row = await cityRow(user.id);
        const baseline = row ? metricValue(JSON.parse(row.save_json), 'collected') : 0;
        let allianceId;
        await db.transaction(async () => {
          const info = await db.run(
            `INSERT INTO alliances (name, symbol, description, mission_baseline, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [name, String(body.symbol || '🏰').slice(0, 4),
             String(body.description || '').slice(0, 300), baseline, user.id, now()]);
          allianceId = Number(info.lastInsertRowid);
          await db.run('INSERT INTO alliance_members (alliance_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)',
            [allianceId, user.id, 'leader', now()]);
        });
        await audit(db, user.id, 'alliance.create', name);
        status = json(res, 201, { alliance: await allianceView(await db.get('SELECT * FROM alliances WHERE id = ?', [allianceId]), user.id) });
        return;
      }
      const allianceMatch = path.match(/^\/api\/alliances\/(\d+)(?:\/(request|invite|leave|mission\/claim|diplomacy))?$/);
      if (allianceMatch) {
        if (!requireUser()) return;
        const allianceId = Number(allianceMatch[1]);
        const action = allianceMatch[2] || '';
        const alliance = await db.get('SELECT * FROM alliances WHERE id = ?', [allianceId]);
        if (!alliance) { status = fail(res, 404, 'Aliança não encontrada.'); return; }
        if (method === 'GET' && action === '') {
          status = json(res, 200, { alliance: await allianceView(alliance, user.id) }); return;
        }
        if (method === 'POST' && action === 'request') {
          if (await allianceOf(user.id)) { status = fail(res, 409, 'Você já está numa aliança.'); return; }
          try {
            const info = await db.run(
              `INSERT INTO alliance_requests (alliance_id, user_id, kind, created_at)
               VALUES (?, ?, 'request', ?)`, [allianceId, user.id, now()]);
            status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
          } catch { status = fail(res, 409, 'Pedido já enviado para esta aliança.'); }
          return;
        }
        if (method === 'POST' && action === 'invite') {
          const mine = await requireAllianceRole(allianceId, ['leader', 'officer']);
          if (!mine) { status = fail(res, 403, 'Só líder/oficiais convidam.'); return; }
          const targetId = Number(body.userId);
          const target = await db.get("SELECT * FROM users WHERE id = ? AND role = 'player'", [targetId]);
          if (!target) { status = fail(res, 404, 'Jogador não encontrado.'); return; }
          if (await allianceOf(targetId)) { status = fail(res, 409, 'Jogador já está numa aliança.'); return; }
          if (await isBlocked(user.id, targetId)) { status = fail(res, 403, 'Não é possível convidar este jogador.'); return; }
          try {
            const info = await db.run(
              `INSERT INTO alliance_requests (alliance_id, user_id, kind, invited_by, created_at)
               VALUES (?, ?, 'invite', ?, ?)`, [allianceId, targetId, user.id, now()]);
            await notify(db, targetId, 'news', 'Convite de aliança', `${alliance.name} te convidou para entrar.`);
            status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
          } catch { status = fail(res, 409, 'Convite já enviado.'); }
          return;
        }
        if (method === 'POST' && action === 'leave') {
          const mine = await requireAllianceRole(allianceId, null);
          if (!mine) { status = fail(res, 403, 'Você não é membro desta aliança.'); return; }
          if (mine.my_role === 'leader') {
            const others = await db.all(
              `SELECT user_id, role FROM alliance_members WHERE alliance_id = ? AND user_id != ?
               ORDER BY CASE role WHEN 'officer' THEN 0 ELSE 1 END, joined_at`, [allianceId, user.id]);
            if (others.length) {
              status = fail(res, 409, 'Transfira a liderança antes de sair (ou expulse todos os membros).');
              return;
            }
            await db.transaction(async () => {
              await db.run('DELETE FROM alliance_members WHERE alliance_id = ?', [allianceId]);
              await db.run('DELETE FROM alliance_requests WHERE alliance_id = ?', [allianceId]);
              await db.run('DELETE FROM diplomacy WHERE alliance_a = ? OR alliance_b = ?', [allianceId, allianceId]);
              await db.run('DELETE FROM alliances WHERE id = ?', [allianceId]);
            });
            status = json(res, 200, { ok: true, dissolved: true }); return;
          }
          await db.run('DELETE FROM alliance_members WHERE alliance_id = ? AND user_id = ?', [allianceId, user.id]);
          status = json(res, 200, { ok: true, dissolved: false }); return;
        }
        if (method === 'POST' && action === 'mission/claim') {
          const mine = await requireAllianceRole(allianceId, ['leader', 'officer']);
          if (!mine) { status = fail(res, 403, 'Só líder/oficiais resgatam a missão coletiva.'); return; }
          const idemKey = body.idempotencyKey || req.headers['idempotency-key'];
          const seen = await idempotent(user.id, idemKey);
          if (seen) { status = json(res, seen.status || 200, seen.body); return; }
          const view = await allianceView(alliance, user.id);
          if (view.mission.claimed) { status = fail(res, 409, 'Missão coletiva já resgatada.'); return; }
          if (!view.mission.done) {
            status = fail(res, 409, 'Missão coletiva ainda não concluída.',
              { progress: view.mission.progress, target: view.mission.target }); return;
          }
          const members = await db.all('SELECT user_id FROM alliance_members WHERE alliance_id = ?', [allianceId]);
          let credited = 0;
          for (const m of members) {
            if (await creditCity(m.user_id, { coins: 2000 }, `missão coletiva ${allianceId}`) !== null) credited++;
          }
          await db.run('UPDATE alliances SET mission_claimed_at = ?, score = score + 100 WHERE id = ?', [now(), allianceId]);
          await audit(db, user.id, 'alliance.mission.claim', String(allianceId));
          const responseBody = { ok: true, rewardCoinsEach: 2000, creditedMembers: credited };
          await storeIdempotent(user.id, idemKey, { status: 200, body: responseBody });
          status = json(res, 200, responseBody); return;
        }
        if (method === 'POST' && action === 'diplomacy') {
          const mine = await requireAllianceRole(allianceId, ['leader', 'officer']);
          if (!mine) { status = fail(res, 403, 'Só líder/oficiais tratam diplomacia.'); return; }
          const otherId = Number(body.otherAllianceId);
          const relation = ['neutra', 'aliada', 'rival'].includes(body.relation) ? body.relation : null;
          const treaty = body.treaty === 'comercial' ? 'comercial' : null;
          if (!otherId || otherId === allianceId || !relation) {
            status = fail(res, 400, 'Informe outra aliança e uma relação válida.'); return;
          }
          if (!await db.get('SELECT 1 FROM alliances WHERE id = ?', [otherId])) {
            status = fail(res, 404, 'Outra aliança não encontrada.'); return;
          }
          const [a, b] = allianceId < otherId ? [allianceId, otherId] : [otherId, allianceId];
          await db.run(
            `INSERT INTO diplomacy (alliance_a, alliance_b, relation, treaty, updated_by, updated_at)
             VALUES (?, ?, ?, ?, ?, ?)
             ON CONFLICT(alliance_a, alliance_b) DO UPDATE SET relation = excluded.relation,
             treaty = excluded.treaty, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
            [a, b, relation, relation === 'aliada' ? treaty : null, user.id, now()]);
          await audit(db, user.id, 'diplomacy.set', `${allianceId}->${otherId}:${relation}`);
          status = json(res, 200, { ok: true, relation, treaty: relation === 'aliada' ? treaty : null,
            note: 'Tratado comercial reduz a taxa do marketplace entre membros das duas alianças. Rivalidade não destrói progresso.' });
          return;
        }
      }
      const allianceReqMatch = path.match(/^\/api\/alliances\/requests\/(\d+)\/(accept|decline)$/);
      if (method === 'POST' && allianceReqMatch) {
        if (!requireUser()) return;
        const reqRow = await db.get('SELECT * FROM alliance_requests WHERE id = ? AND status = ?', [Number(allianceReqMatch[1]), 'pending']);
        if (!reqRow) { status = fail(res, 404, 'Pedido/convite não encontrado.'); return; }
        const accept = allianceReqMatch[2] === 'accept';
        if (reqRow.kind === 'invite') {
          if (reqRow.user_id !== user.id) { status = fail(res, 403, 'Este convite não é para você.'); return; }
        } else {
          const mine = await requireAllianceRole(reqRow.alliance_id, ['leader', 'officer']);
          if (!mine) { status = fail(res, 403, 'Só líder/oficiais aceitam pedidos de entrada.'); return; }
        }
        if (!accept) {
          await db.run("UPDATE alliance_requests SET status = 'declined' WHERE id = ?", [reqRow.id]);
          status = json(res, 200, { ok: true, status: 'declined' }); return;
        }
        if (await allianceOf(reqRow.user_id)) {
          status = fail(res, 409, 'Jogador já está numa aliança.'); return;
        }
        await db.transaction(async () => {
          await db.run('INSERT INTO alliance_members (alliance_id, user_id, role, joined_at) VALUES (?, ?, ?, ?)',
            [reqRow.alliance_id, reqRow.user_id, 'member', now()]);
          await db.run("UPDATE alliance_requests SET status = 'accepted' WHERE id = ?", [reqRow.id]);
        });
        status = json(res, 200, { ok: true, status: 'accepted' }); return;
      }
      const allianceMemberMatch = path.match(/^\/api\/alliances\/(\d+)\/members\/(\d+)\/(promote|demote|kick|transfer)$/);
      if (method === 'POST' && allianceMemberMatch) {
        if (!requireUser()) return;
        const allianceId = Number(allianceMemberMatch[1]);
        const targetId = Number(allianceMemberMatch[2]);
        const action = allianceMemberMatch[3];
        const mine = await requireAllianceRole(allianceId, ['leader', 'officer']);
        if (!mine) { status = fail(res, 403, 'Sem permissão para gerenciar membros.'); return; }
        const target = await db.get(
          'SELECT * FROM alliance_members WHERE alliance_id = ? AND user_id = ?', [allianceId, targetId]);
        if (!target) { status = fail(res, 404, 'Membro não encontrado.'); return; }
        if (action === 'transfer') {
          if (mine.my_role !== 'leader') { status = fail(res, 403, 'Só o líder transfere a liderança.'); return; }
          if (targetId === user.id) { status = fail(res, 400, 'Você já é o líder.'); return; }
          await db.transaction(async () => {
            await db.run("UPDATE alliance_members SET role = 'officer' WHERE alliance_id = ? AND user_id = ?", [allianceId, user.id]);
            await db.run("UPDATE alliance_members SET role = 'leader' WHERE alliance_id = ? AND user_id = ?", [allianceId, targetId]);
          });
          status = json(res, 200, { ok: true, leader: targetId }); return;
        }
        if (target.role === 'leader') { status = fail(res, 403, 'O líder não pode ser promovido/rebaixado/expulso assim.'); return; }
        if (mine.my_role === 'officer' && target.role === 'officer' && action !== 'promote') {
          status = fail(res, 403, 'Oficial não rebaixa/expulsa outro oficial.'); return;
        }
        if (action === 'promote') {
          if (target.role !== 'member') { status = fail(res, 409, 'Membro já é oficial.'); return; }
          await db.run("UPDATE alliance_members SET role = 'officer' WHERE alliance_id = ? AND user_id = ?", [allianceId, targetId]);
        } else if (action === 'demote') {
          if (mine.my_role !== 'leader') { status = fail(res, 403, 'Só o líder rebaixa oficiais.'); return; }
          if (target.role !== 'officer') { status = fail(res, 409, 'Membro já é membro comum.'); return; }
          await db.run("UPDATE alliance_members SET role = 'member' WHERE alliance_id = ? AND user_id = ?", [allianceId, targetId]);
        } else if (action === 'kick') {
          if (targetId === user.id) { status = fail(res, 400, 'Use sair da aliança.'); return; }
          await db.run('DELETE FROM alliance_members WHERE alliance_id = ? AND user_id = ?', [allianceId, targetId]);
          await notify(db, targetId, 'news', 'Você saiu da aliança', 'Um oficial encerrou sua participação na aliança.');
        }
        await audit(db, user.id, `alliance.member.${action}`, `${allianceId}:${targetId}`);
        status = json(res, 200, { ok: true, action }); return;
      }
      if (method === 'GET' && path === '/api/diplomacy') {
        if (!requireUser()) return;
        const mine = await allianceOf(user.id);
        if (!mine) { status = json(res, 200, { relations: [], note: 'Entre numa aliança para diplomacia.' }); return; }
        status = json(res, 200, { relations: await db.all(
          `SELECT d.relation, d.treaty, d.updated_at AS updatedAt,
                  CASE WHEN d.alliance_a = ? THEN b.name ELSE a.name END AS otherName,
                  CASE WHEN d.alliance_a = ? THEN d.alliance_b ELSE d.alliance_a END AS otherAllianceId
           FROM diplomacy d JOIN alliances a ON a.id = d.alliance_a
           JOIN alliances b ON b.id = d.alliance_b
           WHERE d.alliance_a = ? OR d.alliance_b = ?`, [mine.id, mine.id, mine.id, mine.id]) });
        return;
      }

      // ----- Marketplace entre jogadores (transação atômica) -----
      const MARKET = { raw: { minUnit: 1, maxUnit: 20 }, goods: { minUnit: 2, maxUnit: 50 } };
      const MARKET_TAX_RATE = 0.05;
      const loadSave = async (userId) => {
        const row = await cityRow(userId);
        return row ? { row, save: JSON.parse(row.save_json) } : null;
      };
      const storeSave = async (userId, save, reason) => {
        const check = validateSave(save, now());
        if (!check.ok) return null;
        const row = await cityRow(userId);
        const revision = row.revision + 1;
        await db.run(`UPDATE cities SET save_json = ?, revision = ?, city_name = ?, level = ?,
          population = ?, development = ?, economy = ?, achievements = ?, updated_at = ?
          WHERE user_id = ?`,
          [JSON.stringify(check.state), revision, check.summary.cityName, check.metrics.level,
           check.metrics.population, check.metrics.development, check.metrics.economy,
           check.metrics.achievements, now(), userId]);
        await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)',
          [userId, revision, 'marketplace', reason, now()]);
        await recordRevision(userId, revision, check.state, 'marketplace');
        return revision;
      };
      const adjustStock = (save, resource, delta) => {
        if (!save.stock) save.stock = { raw: 0, goods: 0 };
        save.stock[resource] = Math.max(0, (save.stock[resource] || 0) + delta);
        const active = save.empire && save.empire.cities
          && save.empire.cities.find((c) => c.id === save.empire.activeCityId);
        if (active) {
          if (!active.stock) active.stock = { raw: 0, goods: 0 };
          active.stock[resource] = save.stock[resource];
        }
      };
      if (method === 'GET' && path === '/api/marketplace') {
        if (!requireUser()) return;
        const resource = url.searchParams.get('resource');
        const offers = await db.all(
          `SELECT o.id, o.resource, o.quantity, o.price, o.seller_id AS sellerId,
                  u.display_name AS sellerName, o.created_at AS createdAt
           FROM marketplace_offers o JOIN users u ON u.id = o.seller_id
           WHERE o.status = 'open' ${resource && MARKET[resource] ? 'AND o.resource = ?' : ''}
           ORDER BY o.price ASC LIMIT 100`,
          resource && MARKET[resource] ? [resource] : []);
        status = json(res, 200, { offers, taxRate: MARKET_TAX_RATE, limits: MARKET,
          history: await db.all(
            `SELECT id, offer_id AS offerId, seller_id AS sellerId, buyer_id AS buyerId,
                    resource, quantity, price, tax, created_at AS createdAt
             FROM marketplace_tx WHERE seller_id = ? OR buyer_id = ? ORDER BY id DESC LIMIT 50`,
            [user.id, user.id]),
          note: 'Recursos saem do estoque da cidade sincronizada (reserva na oferta) e entram no do comprador, em transação atômica.' });
        return;
      }
      if (method === 'POST' && path === '/api/marketplace/offers') {
        if (!requireUser()) return;
        const resource = body.resource;
        const quantity = Math.floor(Number(body.quantity) || 0);
        const price = Math.floor(Number(body.price) || 0);
        if (!MARKET[resource]) { status = fail(res, 400, 'Recurso inválido (raw ou goods).'); return; }
        if (quantity < 1 || quantity > 10000) { status = fail(res, 400, 'Quantidade entre 1 e 10.000.'); return; }
        const unit = price / quantity;
        if (price < 1 || unit < MARKET[resource].minUnit || unit > MARKET[resource].maxUnit) {
          status = fail(res, 400,
            `Preço por unidade fora do limite anti-abuso (${MARKET[resource].minUnit}–${MARKET[resource].maxUnit} moedas).`);
          return;
        }
        const openCount = Number((await db.get(
          "SELECT COUNT(*) AS n FROM marketplace_offers WHERE seller_id = ? AND status = 'open'", [user.id])).n);
        if (openCount >= 10) { status = fail(res, 429, 'Limite de 10 ofertas abertas.'); return; }
        let offerId = null;
        try {
          await db.transaction(async () => {
            const loaded = await loadSave(user.id);
            if (!loaded) throw Object.assign(new Error('Sincronize sua cidade antes de vender.'), { status: 409 });
            if ((loaded.save.stock && loaded.save.stock[resource] || 0) < quantity) {
              throw Object.assign(new Error('Estoque sincronizado insuficiente para esta oferta.'), { status: 409 });
            }
            adjustStock(loaded.save, resource, -quantity); // reserva (escrow)
            if (await storeSave(user.id, loaded.save, 'marketplace-reserve') === null) {
              throw Object.assign(new Error('Save inválido.'), { status: 422 });
            }
            const info = await db.run(
              `INSERT INTO marketplace_offers (seller_id, resource, quantity, price, created_at)
               VALUES (?, ?, ?, ?, ?)`, [user.id, resource, quantity, price, now()]);
            offerId = Number(info.lastInsertRowid);
          });
        } catch (err) {
          status = fail(res, err.status || 500, err.status ? err.message : 'Erro ao publicar oferta.');
          return;
        }
        await audit(db, user.id, 'marketplace.offer', `${resource}x${quantity}@${price}`);
        status = json(res, 201, { ok: true, id: offerId }); return;
      }
      const offerMatch = path.match(/^\/api\/marketplace\/offers\/(\d+)\/(buy|cancel)$/);
      if (method === 'POST' && offerMatch) {
        if (!requireUser()) return;
        const offerId = Number(offerMatch[1]);
        const action = offerMatch[2];
        let result = null;
        try {
          await db.transaction(async () => {
            const offer = await db.get('SELECT * FROM marketplace_offers WHERE id = ?', [offerId]);
            if (!offer || offer.status !== 'open') {
              throw Object.assign(new Error('Oferta não está mais aberta.'), { status: 409 });
            }
            if (action === 'cancel') {
              if (offer.seller_id !== user.id) {
                throw Object.assign(new Error('Só o vendedor cancela a oferta.'), { status: 403 });
              }
              const loaded = await loadSave(user.id);
              if (loaded) {
                adjustStock(loaded.save, offer.resource, offer.quantity);
                await storeSave(user.id, loaded.save, 'marketplace-cancel-refund');
              }
              const upd = await db.run(
                "UPDATE marketplace_offers SET status = 'cancelled' WHERE id = ? AND status = 'open'", [offerId]);
              if (!upd.changes) throw Object.assign(new Error('Oferta não está mais aberta.'), { status: 409 });
              result = { ok: true, cancelled: true };
              return;
            }
            if (offer.seller_id === user.id) {
              throw Object.assign(new Error('Você não pode comprar a própria oferta.'), { status: 400 });
            }
            if (await isBlocked(user.id, offer.seller_id)) {
              throw Object.assign(new Error('Compra indisponível com este jogador.'), { status: 403 });
            }
            const buyer = await loadSave(user.id);
            const seller = await loadSave(offer.seller_id);
            if (!buyer || !seller) {
              throw Object.assign(new Error('Comprador e vendedor precisam ter cidade sincronizada.'), { status: 409 });
            }
            if (Math.floor(buyer.save.coins) < offer.price) {
              throw Object.assign(new Error('Moedas insuficientes na cidade sincronizada.'), { status: 409 });
            }
            // Taxa comercial; tratado diplomático reduz pela metade.
            let taxRate = MARKET_TAX_RATE;
            const buyerAlliance = await allianceOf(user.id);
            const sellerAlliance = await allianceOf(offer.seller_id);
            if (buyerAlliance && sellerAlliance && buyerAlliance.id !== sellerAlliance.id) {
              const [a, b] = buyerAlliance.id < sellerAlliance.id
                ? [buyerAlliance.id, sellerAlliance.id] : [sellerAlliance.id, buyerAlliance.id];
              const dip = await db.get(
                "SELECT * FROM diplomacy WHERE alliance_a = ? AND alliance_b = ? AND relation = 'aliada' AND treaty = 'comercial'",
                [a, b]);
              if (dip) taxRate = MARKET_TAX_RATE / 2;
            }
            const tax = Math.floor(offer.price * taxRate);
            const upd = await db.run(
              "UPDATE marketplace_offers SET status = 'sold', buyer_id = ?, sold_at = ? WHERE id = ? AND status = 'open'",
              [user.id, now(), offerId]);
            if (!upd.changes) {
              throw Object.assign(new Error('Oferta já foi comprada.'), { status: 409 });
            }
            buyer.save.coins = Math.floor(buyer.save.coins) - offer.price;
            adjustStock(buyer.save, offer.resource, offer.quantity);
            seller.save.coins = Math.floor(seller.save.coins) + (offer.price - tax);
            const buyerRevision = await storeSave(user.id, buyer.save, 'marketplace-buy');
            const sellerRevision = await storeSave(offer.seller_id, seller.save, 'marketplace-sell');
            if (buyerRevision === null || sellerRevision === null) {
              throw Object.assign(new Error('Save inválido na transação.'), { status: 422 });
            }
            await db.run(
              `INSERT INTO marketplace_tx (offer_id, seller_id, buyer_id, resource, quantity, price, tax, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
              [offerId, offer.seller_id, user.id, offer.resource, offer.quantity, offer.price, tax, now()]);
            result = { ok: true, price: offer.price, tax, taxRate,
              quantity: offer.quantity, resource: offer.resource, revision: buyerRevision };
          });
        } catch (err) {
          status = fail(res, err.status || 500, err.status ? err.message : 'Erro na transação.');
          return;
        }
        await audit(db, user.id, `marketplace.${action}`, String(offerId));
        status = json(res, 200, result); return;
      }

      // ----- Mensagens entre amigos -----
      if (method === 'POST' && path === '/api/messages') {
        if (!requireUser()) return;
        if (rateLimit(`msg:${user.id}`, 60, 60_000) === false) {
          status = fail(res, 429, 'Muitas mensagens. Aguarde um pouco.'); return;
        }
        const receiverId = Number(body.receiverId);
        const text = typeof body.body === 'string' ? body.body.trim().slice(0, 1000) : '';
        if (!receiverId || receiverId === user.id || !text) {
          status = fail(res, 400, 'Destinatário e mensagem são obrigatórios.'); return;
        }
        if (await blockedByMute(res, user.id)) return;
        if (filteredOrFail(res, text)) return;
        if (!await areFriends(user.id, receiverId)) {
          status = fail(res, 403, 'Mensagens só entre amigos.'); return;
        }
        if (await isBlocked(user.id, receiverId)) {
          status = fail(res, 403, 'Não é possível enviar mensagem para este jogador.'); return;
        }
        const info = await db.run(
          'INSERT INTO messages (sender_id, receiver_id, body, created_at) VALUES (?, ?, ?, ?)',
          [user.id, receiverId, text, now()]);
        status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) }); return;
      }
      const threadMatch = path.match(/^\/api\/messages\/(\d+)$/);
      if (method === 'GET' && threadMatch) {
        if (!requireUser()) return;
        const otherId = Number(threadMatch[1]);
        if (!await areFriends(user.id, otherId)) {
          status = fail(res, 403, 'Conversa só entre amigos.'); return;
        }
        const messages = await db.all(
          `SELECT id, sender_id AS senderId, receiver_id AS receiverId, body,
                  read_at AS readAt, created_at AS createdAt FROM messages
           WHERE (sender_id = ? AND receiver_id = ?) OR (sender_id = ? AND receiver_id = ?)
           ORDER BY id DESC LIMIT 100`, [user.id, otherId, otherId, user.id]);
        await db.run('UPDATE messages SET read_at = ? WHERE sender_id = ? AND receiver_id = ? AND read_at IS NULL',
          [now(), otherId, user.id]);
        status = json(res, 200, { messages: messages.reverse() }); return;
      }

      // ----- Ligas e temporadas -----
      const leagueScore = async (userId, baseline) => {
        const row = await cityRow(userId);
        if (!row) return 0;
        const save = JSON.parse(row.save_json);
        return Math.max(0, Math.floor((save.stats && save.stats.collected || 0)
          + row.development * 10 - baseline));
      };
      if (method === 'GET' && path === '/api/leagues') {
        if (!requireUser()) return;
        const season = await db.get('SELECT * FROM seasons ORDER BY id DESC LIMIT 1');
        if (!season) { status = json(res, 200, { season: null, entries: [], mine: null }); return; }
        const entries = await db.all(
          `SELECT e.user_id AS userId, u.display_name AS displayName, e.division, e.score,
                  e.reward_claimed_at AS rewardClaimedAt
           FROM league_entries e JOIN users u ON u.id = e.user_id
           WHERE e.season_id = ? ORDER BY e.division ASC, e.score DESC LIMIT 100`, [season.id]);
        for (const e of entries) {
          if (!season.closed_at) e.score = await leagueScore(e.userId,
            Number((await db.get('SELECT baseline FROM league_entries WHERE season_id = ? AND user_id = ?',
              [season.id, e.userId])).baseline));
        }
        entries.sort((a, b) => (a.division - b.division) || (b.score - a.score));
        status = json(res, 200, {
          season: { id: season.id, name: season.name, startsAt: season.starts_at,
            endsAt: season.ends_at, closed: !!season.closed_at },
          entries, mine: entries.find((e) => e.userId === user.id) || null,
          note: 'Divisão 1 é a elite. Ao encerrar a temporada, os melhores sobem e os últimos descem; recompensa sem vantagem paga.' });
        return;
      }
      if (method === 'POST' && path === '/api/leagues/join') {
        if (!requireUser()) return;
        const season = await db.get('SELECT * FROM seasons WHERE closed_at IS NULL ORDER BY id DESC LIMIT 1');
        if (!season) { status = fail(res, 409, 'Nenhuma temporada aberta.'); return; }
        const row = await cityRow(user.id);
        if (!row) { status = fail(res, 409, 'Sincronize sua cidade antes de entrar na liga.'); return; }
        const save = JSON.parse(row.save_json);
        const baseline = Math.floor((save.stats && save.stats.collected || 0) + row.development * 10);
        await db.run(
          `INSERT OR IGNORE INTO league_entries (season_id, user_id, division, score, baseline, updated_at)
           VALUES (?, ?, 3, 0, ?, ?)`, [season.id, user.id, baseline, now()]);
        status = json(res, 200, { ok: true, seasonId: season.id, division: 3 }); return;
      }
      if (method === 'POST' && path === '/api/leagues/claim') {
        if (!requireUser()) return;
        const season = await db.get('SELECT * FROM seasons WHERE closed_at IS NOT NULL ORDER BY id DESC LIMIT 1');
        if (!season) { status = fail(res, 409, 'Nenhuma temporada encerrada para resgatar.'); return; }
        const entry = await db.get(
          'SELECT * FROM league_entries WHERE season_id = ? AND user_id = ?', [season.id, user.id]);
        if (!entry) { status = fail(res, 404, 'Você não participou desta temporada.'); return; }
        if (entry.reward_claimed_at) { status = fail(res, 409, 'Recompensa da temporada já resgatada.'); return; }
        const reward = Math.max(500, 6000 - (entry.division - 1) * 1200);
        const revision = await creditCity(user.id, { coins: reward, gems: Math.max(2, 14 - entry.division * 2) },
          `liga temporada ${season.id}`);
        if (revision === null) { status = fail(res, 409, 'Sincronize sua cidade antes de resgatar.'); return; }
        await db.run('UPDATE league_entries SET reward_claimed_at = ? WHERE season_id = ? AND user_id = ?',
          [now(), season.id, user.id]);
        status = json(res, 200, { ok: true, rewardCoins: reward, division: entry.division, revision }); return;
      }

      // ----- Central comunitária mínima -----
      if (method === 'GET' && path === '/api/community/suggestions') {
        if (!requireUser()) return;
        status = json(res, 200, { suggestions: await db.all(
          `SELECT s.id, s.title, s.body, s.status, s.category, s.triage, s.created_at AS createdAt,
                  u.display_name AS authorName,
                  COALESCE(SUM(v.vote), 0) AS votes,
                  (SELECT vote FROM suggestion_votes WHERE suggestion_id = s.id AND user_id = ?) AS myVote
           FROM suggestions s JOIN users u ON u.id = s.user_id
           LEFT JOIN suggestion_votes v ON v.suggestion_id = s.id
           WHERE s.status = 'open' GROUP BY s.id ORDER BY votes DESC, s.id DESC LIMIT 50`,
          [user.id]) });
        return;
      }
      if (method === 'POST' && path === '/api/community/suggestions') {
        if (!requireUser()) return;
        if (rateLimit(`suggest:${user.id}`, 5, 3600_000) === false) {
          status = fail(res, 429, 'Limite de sugestões por hora atingido.'); return;
        }
        const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
        const text = typeof body.body === 'string' ? body.body.trim().slice(0, 2000) : '';
        if (!title) { status = fail(res, 400, 'A sugestão precisa de título.'); return; }
        if (await blockedByMute(res, user.id)) return;
        if (filteredOrFail(res, `${title} ${text}`)) return;
        const category = ['gameplay', 'economia', 'interface', 'conteudo', 'social', 'bug', 'outra']
          .includes(body.category) ? body.category : 'outra';
        const info = await db.run(
          'INSERT INTO suggestions (user_id, title, body, category, created_at) VALUES (?, ?, ?, ?, ?)',
          [user.id, title, text, category, now()]);
        status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) }); return;
      }
      const suggestionMatch = path.match(/^\/api\/community\/suggestions\/(\d+)\/(vote|report)$/);
      if (method === 'POST' && suggestionMatch) {
        if (!requireUser()) return;
        const suggestion = await db.get('SELECT * FROM suggestions WHERE id = ?', [Number(suggestionMatch[1])]);
        if (!suggestion || suggestion.status !== 'open') {
          status = fail(res, 404, 'Sugestão não encontrada.'); return;
        }
        if (suggestionMatch[2] === 'vote') {
          const vote = body.vote === -1 ? -1 : 1;
          await db.run(
            `INSERT INTO suggestion_votes (suggestion_id, user_id, vote, created_at) VALUES (?, ?, ?, ?)
             ON CONFLICT(suggestion_id, user_id) DO UPDATE SET vote = excluded.vote`,
            [suggestion.id, user.id, vote, now()]);
          status = json(res, 200, { ok: true, vote }); return;
        }
        const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 400) : '';
        if (!reason) { status = fail(res, 400, 'Descreva o motivo da denúncia.'); return; }
        await db.run('INSERT INTO reports (reporter_id, reported_id, reason, created_at) VALUES (?, ?, ?, ?)',
          [user.id, suggestion.user_id, `Sugestão #${suggestion.id}: ${reason}`, now()]);
        status = json(res, 201, { ok: true, reported: true }); return;
      }


      // ----- Fase 6: satisfação, experimentos e moderação (jogador) -----
      if (method === 'POST' && path === '/api/satisfaction') {
        if (!requireUser()) return;
        const score = Math.floor(Number(body.score) || 0);
        if (score < 1 || score > 5) { status = fail(res, 400, 'Nota de 1 a 5.'); return; }
        const comment = typeof body.comment === 'string' ? body.comment.trim().slice(0, 500) : '';
        if (comment && filteredOrFail(res, comment)) return;
        await db.run(`INSERT INTO satisfaction (user_id, score, comment, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?) ON CONFLICT(user_id) DO UPDATE SET
          score = excluded.score, comment = excluded.comment, updated_at = excluded.updated_at`,
          [user.id, score, comment, now(), now()]);
        status = json(res, 200, { ok: true, score });
        return;
      }
      if (method === 'GET' && path === '/api/experiments/mine') {
        if (!requireUser()) return;
        const experiments = await db.all(
          "SELECT * FROM experiments WHERE status = 'active' ORDER BY id");
        const mine = [];
        for (const exp of experiments) {
          let variants = ['A', 'B'];
          try { variants = JSON.parse(exp.variants_json); } catch { /* padrão */ }
          let assignment = await db.get(
            'SELECT variant FROM experiment_assignments WHERE experiment_id = ? AND user_id = ?',
            [exp.id, user.id]);
          if (!assignment) {
            const variant = assignVariant(exp.key, user.id, variants);
            await db.run(`INSERT OR IGNORE INTO experiment_assignments
              (experiment_id, user_id, variant, created_at) VALUES (?, ?, ?, ?)`,
              [exp.id, user.id, variant, now()]);
            assignment = { variant };
          }
          mine.push({ key: exp.key, name: exp.name, variant: assignment.variant,
            note: 'Experimento de melhoria do jogo; nunca usado para induzir gasto.' });
        }
        status = json(res, 200, { experiments: mine });
        return;
      }
      if (method === 'GET' && path === '/api/me/punishments') {
        if (!requireUser()) return;
        status = json(res, 200, { punishments: await db.all(
          `SELECT id, kind, reason, starts_at AS startsAt, ends_at AS endsAt,
                  revoked_at AS revokedAt, appeal_status AS appealStatus, created_at AS createdAt
           FROM punishments WHERE user_id = ? ORDER BY id DESC LIMIT 20`, [user.id]) });
        return;
      }
      const appealMatch = path.match(/^\/api\/punishments\/(\d+)\/appeal$/);
      if (method === 'POST' && appealMatch) {
        if (!requireUser()) return;
        const punishment = await db.get('SELECT * FROM punishments WHERE id = ? AND user_id = ?',
          [Number(appealMatch[1]), user.id]);
        if (!punishment) { status = fail(res, 404, 'Punição não encontrada.'); return; }
        if (punishment.appeal_status === 'pending') {
          status = fail(res, 409, 'Já existe um recurso em análise.'); return;
        }
        const text = typeof body.text === 'string' ? body.text.trim().slice(0, 1000) : '';
        if (text.length < 10) { status = fail(res, 400, 'Descreva o recurso (mínimo 10 caracteres).'); return; }
        await db.run(`UPDATE punishments SET appeal_text = ?, appeal_status = 'pending',
          appeal_decided_by = NULL, appeal_decided_at = NULL WHERE id = ?`, [text, punishment.id]);
        await audit(db, user.id, 'moderation.appeal', String(punishment.id));
        status = json(res, 201, { ok: true, appealStatus: 'pending' });
        return;
      }

      // ----- Fase 7: códigos promocionais (jogador) -----
      if (method === 'POST' && path === '/api/promo/redeem') {
        if (!requireUser()) return;
        if (authLimited('promo-redeem', String(user.id))) return;
        const code = typeof body.code === 'string'
          ? body.code.trim().toUpperCase() : '';
        if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)) {
          status = fail(res, 400, 'Código em formato inválido. Confira e tente de novo.',
            { code: 'promo_invalid_format' });
          return;
        }
        const outcome = await withPromoLock(async () => {
          let result = null;
          await db.transaction(async () => {
            const promo = await db.get('SELECT * FROM promo_codes WHERE code = ?', [code]);
            if (!promo) {
              result = { status: 404, error: 'Código não encontrado. Confira se digitou certo.',
                code: 'promo_not_found' };
              return;
            }
            const existing = await db.get(
              'SELECT * FROM promo_redemptions WHERE promo_id = ? AND user_id = ?',
              [promo.id, user.id]);
            if (existing) {
              // Idempotente: resgatar de novo não credita duas vezes.
              result = { status: 200, duplicate: true, promo,
                redemptionStatus: existing.status,
                reward: { coins: existing.coins, gems: existing.gems } };
              return;
            }
            const promoStatus = promoStatusOf(promo);
            if (promoStatus === 'desativado') {
              result = { status: 409, error: 'Este código foi desativado.', code: 'promo_inactive' };
              return;
            }
            if (promoStatus === 'agendado') {
              result = { status: 409, error: 'Este código ainda não começou a valer.',
                code: 'promo_not_started' };
              return;
            }
            if (promoStatus === 'expirado') {
              result = { status: 410, error: 'Este código já expirou.', code: 'promo_expired' };
              return;
            }
            const inc = await db.run(
              `UPDATE promo_codes SET used_count = used_count + 1
               WHERE id = ? AND (max_uses IS NULL OR used_count < max_uses)`, [promo.id]);
            if (!inc.changes) {
              result = { status: 409, error: 'Este código já atingiu o limite de resgates.',
                code: 'promo_exhausted' };
              return;
            }
            const info = await db.run(
              `INSERT INTO promo_redemptions (promo_id, user_id, coins, gems, status, created_at)
               VALUES (?, ?, ?, ?, 'pending', ?)`,
              [promo.id, user.id, promo.coins, promo.gems, now()]);
            result = { status: 201, promo, redemptionId: Number(info.lastInsertRowid),
              reward: { coins: promo.coins, gems: promo.gems } };
          });
          return result;
        });
        if (outcome.error) {
          await audit(db, user.id, 'promo.redeem.rejected', `${code}: ${outcome.code}`);
          status = fail(res, outcome.status, outcome.error, { code: outcome.code });
          return;
        }
        if (outcome.duplicate) {
          // Se ainda estava pendente e agora há cidade, aplica neste toque.
          const appliedNow = outcome.redemptionStatus === 'pending'
            ? await applyPendingPromoCredits(user.id) : { applied: [], revision: null };
          status = json(res, 200, { ok: true, duplicate: true, code,
            reward: outcome.reward,
            status: appliedNow.applied.length ? 'applied' : outcome.redemptionStatus,
            revision: appliedNow.revision,
            note: 'Você já resgatou este código; nenhuma recompensa foi duplicada.' });
          return;
        }
        await audit(db, user.id, 'promo.redeem',
          `${code}: 🪙${outcome.reward.coins} 💎${outcome.reward.gems}`);
        const appliedNow = await applyPendingPromoCredits(user.id);
        const wasApplied = appliedNow.applied.some((a) => a.id === outcome.redemptionId);
        await notify(db, user.id, 'reward', 'Código promocional resgatado',
          `Você resgatou ${code}: 🪙 ${outcome.reward.coins} · 💎 ${outcome.reward.gems}.`);
        status = json(res, 201, { ok: true, code, reward: outcome.reward,
          status: wasApplied ? 'applied' : 'pending',
          revision: appliedNow.revision,
          note: wasApplied
            ? 'Recompensa creditada na sua cidade da nuvem. Baixe a cidade para ver o saldo.'
            : 'Recompensa guardada: ela entra na sua cidade na próxima sincronização.' });
        return;
      }
      if (method === 'GET' && path === '/api/promo/mine') {
        if (!requireUser()) return;
        status = json(res, 200, { redemptions: await db.all(
          `SELECT p.code, r.coins, r.gems, r.status, r.created_at AS createdAt,
                  r.applied_at AS appliedAt
           FROM promo_redemptions r JOIN promo_codes p ON p.id = r.promo_id
           WHERE r.user_id = ? ORDER BY r.id DESC LIMIT 50`, [user.id]) });
        return;
      }

      // ----- Fase 7: fidelidade saudável (jogador) -----
      if (method === 'GET' && path === '/api/me/loyalty') {
        if (!requireUser()) return;
        status = json(res, 200, { loyalty: await loyaltyView(user) });
        return;
      }
      if (method === 'PUT' && path === '/api/me/loyalty') {
        if (!requireUser()) return;
        const loyalty = computeLoyalty(user.created_at, now());
        let titleKey = user.loyalty_title_key || null;
        let cosmetic = user.loyalty_cosmetic || null;
        if (body.titleKey !== undefined) {
          if (body.titleKey === null) titleKey = null;
          else if (loyalty.achieved.some((m) => m.key === body.titleKey)) titleKey = body.titleKey;
          else {
            status = fail(res, 400, 'Esse título ainda não foi conquistado.',
              { code: 'loyalty_title_locked' });
            return;
          }
        }
        if (body.cosmetic !== undefined) {
          if (body.cosmetic === null) cosmetic = null;
          else if (loyalty.cosmetics.some((c) => c.id === body.cosmetic)) cosmetic = body.cosmetic;
          else {
            status = fail(res, 400, 'Esse cosmético ainda não foi desbloqueado.',
              { code: 'loyalty_cosmetic_locked' });
            return;
          }
        }
        await db.run('UPDATE users SET loyalty_title_key = ?, loyalty_cosmetic = ? WHERE id = ?',
          [titleKey, cosmetic, user.id]);
        await audit(db, user.id, 'loyalty.equip', `${titleKey || 'auto'}:${cosmetic || '-'}`);
        const fresh = await db.get('SELECT * FROM users WHERE id = ?', [user.id]);
        status = json(res, 200, { ok: true, loyalty: await loyaltyView(fresh) });
        return;
      }

      // ----- Fase 10: universo persistente (mundo global do servidor) -----
      // GET é público (player só quando autenticado). O relógio é só do
      // servidor: qualquer tempo enviado pelo cliente é ignorado.
      if (method === 'GET' && path === '/api/world') {
        const view = await world.getWorldView({
          nowMs: now(), userId: user ? user.id : null,
          sinceRevision: url.searchParams.has('sinceRevision')
            ? Number(url.searchParams.get('sinceRevision')) : null,
          category: url.searchParams.get('category'),
          region: url.searchParams.get('region'),
          historyLimit: Number(url.searchParams.get('historyLimit')) || 50,
        });
        status = json(res, 200, view);
        return;
      }
      const worldProjectMatch = path.match(
        /^\/api\/world\/projects\/([a-z0-9_]+)\/(contribute|claim)$/);
      if (method === 'POST' && (path === '/api/world/trade' || worldProjectMatch
          || path === '/api/world/preparedness' || path === '/api/world/seen')) {
        if (!requireUser()) return;
        if (path === '/api/world/seen') {
          const revision = Math.floor(Number(body.revision));
          if (!Number.isFinite(revision) || revision < 0) {
            status = fail(res, 400, 'Informe a revisão vista (inteiro ≥ 0).');
            return;
          }
          status = json(res, 200, await world.setSeen(user.id, revision, now()));
          return;
        }
        const idemKey = body.idempotencyKey || req.headers['idempotency-key'];
        if (!idemKey || String(idemKey).length > 128) {
          status = fail(res, 400,
            'idempotencyKey é obrigatório nas operações do universo (evita duplicar em caso de retry).');
          return;
        }
        let auditAction = null; let auditDetail = null; let replayed = false;
        const syncRequired = () => worldError(409,
          'Sincronize sua cidade primeiro (Online → Sincronizar): as operações do universo usam moedas/estoque da cidade sincronizada.',
          'sync_required');
        let result;
        if (path === '/api/world/trade') {
          const resource = body.resource;
          const side = body.side;
          const quantity = Number(body.quantity);
          if (!WORLD_COMMODITIES[resource]) {
            status = fail(res, 400,
              `Recurso inválido. Use: ${Object.keys(WORLD_COMMODITIES).join(', ')}.`);
            return;
          }
          if (!['buy', 'sell'].includes(side)) {
            status = fail(res, 400, "side precisa ser 'buy' ou 'sell'.");
            return;
          }
          if (!Number.isInteger(quantity) || quantity < 1 || quantity > 500) {
            status = fail(res, 400, 'Quantidade inteira entre 1 e 500.');
            return;
          }
          const key = `world:trade:${idemKey}`;
          const fingerprint = `trade:${resource}:${side}:${quantity}`;
          result = await world.mutate(now(), async ({ state, nextRevision }) => {
            const replay = await worldIdemReplay(user.id, key, fingerprint);
            if (replay) { replayed = true; return { result: replay, changed: false }; }
            const loaded = await loadCitySave(user.id);
            if (!loaded) throw syncRequired();
            const market = state.markets[resource];
            // Preço do servidor; venda com spread de 5% (anti-arbitragem).
            const unitPrice = side === 'buy' ? market.price
              : Math.round(market.price * 0.95 * 100) / 100;
            const total = Math.max(1, Math.round(unitPrice * quantity));
            const coins = Math.floor(loaded.save.coins);
            let stock = getSaveStock(loaded.save, resource);
            if (side === 'buy') {
              if (coins < total) {
                throw worldError(409,
                  `Moedas insuficientes na cidade sincronizada (tem ${coins}, precisa de ${total}). Sincronize após coletar mais.`,
                  'insufficient_coins');
              }
              loaded.save.coins = coins - total;
              stock = adjustSaveStock(loaded.save, resource, quantity);
              market.supply = Math.max(10, market.supply - quantity * 0.02);
              market.demand = Math.min(250, market.demand + quantity * 0.02);
            } else {
              if (stock < quantity) {
                throw worldError(409,
                  `Estoque sincronizado insuficiente de ${WORLD_COMMODITIES[resource].name} (tem ${stock}, tentou vender ${quantity}).`,
                  'insufficient_stock');
              }
              loaded.save.coins = coins + total;
              stock = adjustSaveStock(loaded.save, resource, -quantity);
              market.supply = Math.min(250, market.supply + quantity * 0.02);
              market.demand = Math.max(10, market.demand - quantity * 0.02);
            }
            const target = market.basePrice
              * Math.min(2.5, Math.max(0.4, market.demand / market.supply));
            market.price = Math.round(
              (market.price + (target - market.price) * 0.1) * 100) / 100;
            if (await storeCitySave(user.id, loaded.save,
              `world-trade ${side} ${resource}x${quantity}`) === null) {
              throw worldError(422, 'Save fora dos limites plausíveis após a operação.');
            }
            const response = { ok: true, resource, quantity, side, unitPrice,
              total, coins: Math.floor(loaded.save.coins), stock,
              revision: nextRevision };
            await storeWorldIdem(user.id, key, fingerprint, response);
            auditAction = 'world.trade';
            auditDetail = `${side} ${resource}x${quantity}@${unitPrice}=${total}`;
            return { result: response, changed: true };
          });
        } else if (worldProjectMatch && worldProjectMatch[2] === 'contribute') {
          const projectId = worldProjectMatch[1];
          const coinsIn = Number(body.coins);
          if (!Number.isInteger(coinsIn) || coinsIn < 1 || coinsIn > 10000) {
            status = fail(res, 400, 'Contribuição inteira entre 1 e 10.000 moedas por operação.');
            return;
          }
          const key = `world:contribute:${idemKey}`;
          const fingerprint = `contribute:${projectId}:${coinsIn}`;
          result = await world.mutate(now(), async ({ state }) => {
            const replay = await worldIdemReplay(user.id, key, fingerprint);
            if (replay) { replayed = true; return { result: replay, changed: false }; }
            const project = state.projects.find((p) => p.id === projectId);
            if (!project) throw worldError(404, 'Projeto internacional não encontrado (pode ter virado de rodada; atualize o universo).');
            if (project.completed) throw worldError(409, 'Este projeto já foi concluído; contribua na rodada atual.');
            const loaded = await loadCitySave(user.id);
            if (!loaded) throw syncRequired();
            const coins = Math.floor(loaded.save.coins);
            if (coins < coinsIn) {
              throw worldError(409,
                `Moedas insuficientes na cidade sincronizada (tem ${coins}, contribuição de ${coinsIn}).`,
                'insufficient_coins');
            }
            loaded.save.coins = coins - coinsIn;
            if (await storeCitySave(user.id, loaded.save,
              `world-project ${projectId}`) === null) {
              throw worldError(422, 'Save fora dos limites plausíveis após a operação.');
            }
            project.progress = Math.min(project.goal, project.progress + coinsIn);
            if (project.progress >= project.goal && !project.completed) {
              project.completed = true;
              project.completedDay = state.day;
            }
            await db.run(`INSERT INTO world_contributions
              (project_id, user_id, amount, claimed_at) VALUES (?, ?, ?, NULL)
              ON CONFLICT(project_id, user_id) DO UPDATE SET
                amount = world_contributions.amount + excluded.amount`,
              [projectId, user.id, coinsIn]);
            const response = { ok: true, project: projectView(project),
              contributed: coinsIn, coins: Math.floor(loaded.save.coins) };
            await storeWorldIdem(user.id, key, fingerprint, response);
            auditAction = 'world.project.contribute';
            auditDetail = `${projectId}:${coinsIn}`;
            return { result: response, changed: true };
          });
        } else if (worldProjectMatch && worldProjectMatch[2] === 'claim') {
          const projectId = worldProjectMatch[1];
          const key = `world:claim:${idemKey}`;
          const fingerprint = `claim:${projectId}`;
          result = await world.mutate(now(), async ({ state }) => {
            const replay = await worldIdemReplay(user.id, key, fingerprint);
            if (replay) { replayed = true; return { result: replay, changed: false }; }
            const project = [...state.projects, ...state.archivedProjects]
              .find((p) => p.id === projectId);
            if (!project) throw worldError(404, 'Projeto internacional não encontrado.');
            if (!project.completed) throw worldError(409, 'Projeto ainda não concluído.');
            const contribution = await db.get(
              'SELECT * FROM world_contributions WHERE project_id = ? AND user_id = ?',
              [projectId, user.id]);
            if (!contribution || Number(contribution.amount) <= 0) {
              throw worldError(409, 'Você não contribuiu para este projeto.');
            }
            if (contribution.claimed_at) {
              throw worldError(409, 'Recompensa deste projeto já resgatada.');
            }
            const loaded = await loadCitySave(user.id);
            if (!loaded) throw syncRequired();
            // Recompensa integral a partir de 1.000 moedas contribuídas;
            // abaixo disso, proporcional (contribuir 1 moeda não rende o prêmio cheio).
            const factor = Math.min(1, Number(contribution.amount) / 1000);
            const rewardCoins = Math.floor(project.rewardCoins * factor);
            const rewardGems = Math.floor(project.rewardGems * factor);
            loaded.save.coins = Math.floor(loaded.save.coins) + rewardCoins;
            loaded.save.gems = Math.floor(loaded.save.gems) + rewardGems;
            if (await storeCitySave(user.id, loaded.save,
              `world-project-claim ${projectId}`) === null) {
              throw worldError(422, 'Save fora dos limites plausíveis após a operação.');
            }
            const claimed = await db.run(`UPDATE world_contributions
              SET claimed_at = ? WHERE project_id = ? AND user_id = ?
              AND claimed_at IS NULL`, [now(), projectId, user.id]);
            if (!claimed.changes) throw worldError(409, 'Recompensa deste projeto já resgatada.');
            const response = { ok: true, rewardCoins, rewardGems };
            await storeWorldIdem(user.id, key, fingerprint, response);
            auditAction = 'world.project.claim';
            auditDetail = `${projectId}:🪙${rewardCoins} 💎${rewardGems}`;
            return { result: response, changed: true };
          });
        } else { // preparedness
          const coinsIn = Number(body.coins);
          if (!Number.isInteger(coinsIn) || coinsIn < 1 || coinsIn > 1_000_000) {
            status = fail(res, 400, 'Investimento inteiro entre 1 e 1.000.000 moedas.');
            return;
          }
          const key = `world:preparedness:${idemKey}`;
          const fingerprint = `preparedness:${coinsIn}`;
          result = await world.mutate(now(), async () => {
            const replay = await worldIdemReplay(user.id, key, fingerprint);
            if (replay) { replayed = true; return { result: replay, changed: false }; }
            const loaded = await loadCitySave(user.id);
            if (!loaded) throw syncRequired();
            const playerRow = await db.get(
              'SELECT preparedness FROM world_player WHERE user_id = ?', [user.id]);
            const current = playerRow ? Number(playerRow.preparedness) : 0;
            if (current >= 100) throw worldError(409, 'Preparo já está no máximo (100).');
            const { preparedness, spent } = preparednessPointsFor(coinsIn, current);
            if (!spent) {
              throw worldError(409,
                `Investimento insuficiente para o próximo ponto de preparo (custa ${200 + 40 * current} moedas no nível ${current}).`,
                'insufficient_investment');
            }
            const coins = Math.floor(loaded.save.coins);
            if (coins < spent) {
              throw worldError(409,
                `Moedas insuficientes na cidade sincronizada (tem ${coins}, preparo custa ${spent}).`,
                'insufficient_coins');
            }
            loaded.save.coins = coins - spent;
            if (await storeCitySave(user.id, loaded.save,
              'world-preparedness') === null) {
              throw worldError(422, 'Save fora dos limites plausíveis após a operação.');
            }
            await db.run(`INSERT INTO world_player
              (user_id, last_revision, preparedness, updated_at) VALUES (?, 0, ?, ?)
              ON CONFLICT(user_id) DO UPDATE SET
                preparedness = excluded.preparedness,
                updated_at = excluded.updated_at`,
              [user.id, preparedness, now()]);
            const response = { ok: true, preparedness,
              coins: Math.floor(loaded.save.coins), spent };
            await storeWorldIdem(user.id, key, fingerprint, response);
            auditAction = 'world.preparedness';
            auditDetail = `${current}->${preparedness} por ${spent}`;
            return { result: response, changed: true };
          });
        }
        if (!replayed && auditAction) await audit(db, user.id, auditAction, auditDetail);
        status = json(res, 200, result);
        return;
      }

      // ----- Fase 11: sociedade global (módulo society.mjs) -----
      if (path.startsWith('/api/society/') || path.startsWith('/api/admin/society/')) {
        const handled = await society.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 12: geopolítica (módulo geopolitics.mjs) -----
      if (path.startsWith('/api/geopolitics/')
          || path.startsWith('/api/admin/geopolitics/')) {
        const handled = await geopolitics.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 13: cooperação espacial (módulo space.mjs) -----
      if (path.startsWith('/api/space/')
          || path.startsWith('/api/admin/space/')) {
        const handled = await space.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 14: cooperação cósmica (módulo cosmos.mjs) -----
      if (path.startsWith('/api/cosmos/')
          || path.startsWith('/api/admin/cosmos/')) {
        const handled = await cosmos.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 15: civilizações autônomas (módulo civilizations.mjs) -----
      if (path.startsWith('/api/civilizations')
          || path.startsWith('/api/admin/civilizations/')) {
        const handled = await civilizations.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 16: ecossistemas (módulo ecosystems.mjs) -----
      if (path.startsWith('/api/ecosystems')
          || path.startsWith('/api/admin/ecosystems/')) {
        const handled = await ecosystems.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 17: desenvolvimento humano (módulo human.mjs) -----
      if (path.startsWith('/api/human-development')
          || path.startsWith('/api/admin/human-development/')) {
        const handled = await humanDevelopment.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 18: tecnologias do futuro (módulo future.mjs) -----
      if (path.startsWith('/api/future-technologies')
          || path.startsWith('/api/admin/future-technologies/')) {
        const handled = await futureTechnologies.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 19: universo vivo (módulo universe.mjs) -----
      if (path.startsWith('/api/universe')
          || path.startsWith('/api/admin/universe/')) {
        const handled = await universe.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 20: expansão cósmica (módulo expansion.mjs) -----
      if (path.startsWith('/api/expansion')
          || path.startsWith('/api/admin/expansion/')) {
        const handled = await expansion.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 21: pós-planetária (módulo postplanetary.mjs) -----
      if (path.startsWith('/api/postplanetary')
          || path.startsWith('/api/admin/postplanetary/')) {
        const handled = await postplanetary.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 22: megaconstruções (módulo megastructures.mjs) -----
      if (path.startsWith('/api/megastructures')
          || path.startsWith('/api/admin/megastructures/')) {
        const handled = await megastructures.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 23: fenômenos/ciência (módulo phenomena.mjs) -----
      if (path.startsWith('/api/phenomena')
          || path.startsWith('/api/admin/phenomena/')) {
        const handled = await phenomena.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 24: governança cósmica (módulo governance.mjs) -----
      if (path.startsWith('/api/governance')
          || path.startsWith('/api/admin/governance/')) {
        const handled = await governance.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 25: regiões/redes (módulo regions25.mjs) -----
      if (path.startsWith('/api/regions25')
          || path.startsWith('/api/admin/regions25/')) {
        const handled = await regions25.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 26: tempo universal (módulo deeptime26.mjs) -----
      if (path.startsWith('/api/deeptime26')
          || path.startsWith('/api/admin/deeptime26/')) {
        const handled = await deeptime26.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 27: autonomia total (módulo autonomy27.mjs) -----
      if (path.startsWith('/api/autonomy27')
          || path.startsWith('/api/admin/autonomy27/')) {
        const handled = await autonomy27.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Fase 28: universal (módulo universal28.mjs) -----
      if (path.startsWith('/api/universal28')
          || path.startsWith('/api/admin/universal28/')) {
        const handled = await universal28.handle({ method, path, url, body, user });
        if (handled) { status = json(res, handled.status, handled.body); return; }
      }

      // ----- Admin -----
      if (path.startsWith('/api/admin/')) {
        if (!requireUser()) return;
        if (user.role !== 'admin') { status = fail(res, 403, 'Acesso restrito à administração.'); return; }
        if (method === 'GET' && path === '/api/admin/overview') {
          const count = async (sql) => Number((await db.get(sql)).n);
          status = json(res, 200, {
            version: BETA_VERSION, serverNow: now(),
            users: await count('SELECT COUNT(*) AS n FROM users'),
            guests: await count('SELECT COUNT(*) AS n FROM users WHERE is_guest = 1'),
            cities: await count('SELECT COUNT(*) AS n FROM cities'),
            openTickets: await count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'"),
            openReports: await count("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
            activeEvents: await Promise.all((await db.all(
              'SELECT * FROM events WHERE closed_at IS NULL AND ends_at > ?', [now()]))
              .map((e) => eventView(e, null))),
            economy: await db.get(`SELECT COALESCE(SUM(population),0) AS population,
              COALESCE(AVG(level),0) AS avgLevel, COALESCE(SUM(economy),0) AS economy FROM cities`),
            suspicions: await count('SELECT COUNT(*) AS n FROM suspicion_log'),
          });
          return;
        }
        if (method === 'GET' && path === '/api/admin/world') {
          status = json(res, 200, await world.adminSummary(now()));
          return;
        }
        // Fase 29: diagnóstico interno consolidado (somente admin;
        // nunca exposto a jogadores).
        if (method === 'GET' && path === '/api/admin/diagnostics29') {
          const row = await db.get('SELECT MAX(version) AS v FROM schema_migrations')
            .catch(() => null);
          status = json(res, 200, await diagnostics29(db, { world,
            metricsView, version: BETA_VERSION,
            schemaVersion: row ? Number(row.v) : null, nowMs: now() }));
          return;
        }
        if (method === 'POST' && path === '/api/admin/diagnostics29/run') {
          const row = await db.get('SELECT MAX(version) AS v FROM schema_migrations')
            .catch(() => null);
          const diag = await diagnostics29(db, { world, metricsView,
            version: BETA_VERSION,
            schemaVersion: row ? Number(row.v) : null, nowMs: now() });
          const ok = !(diag.world && diag.world.integrity
            && diag.world.integrity.ok === false)
            && diag.saves.issues.length === 0;
          await recordDiag29Run(db, { kind: 'manual', ok,
            detail: `sistemas=${JSON.stringify(diag.byStatus)} saves=${diag.saves.totalBytes}B issues=${diag.saves.issues.length}`,
            actorId: user.id, nowMs: now() });
          await audit(db, user.id, 'admin.diagnostics29.run', ok ? 'ok' : 'issues');
          status = json(res, 200, { ok, diagnostics: diag });
          return;
        }
        if (method === 'POST' && path === '/api/admin/world/control') {
          const action = body.action;
          if (!['pause', 'resume', 'advance'].includes(action)) {
            status = fail(res, 400, 'Ação inválida (pause, resume ou advance).');
            return;
          }
          const days = action === 'advance' ? Math.floor(Number(body.days)) : 0;
          if (action === 'advance' && (!Number.isInteger(days) || days < 1 || days > 720)) {
            status = fail(res, 400, 'advance precisa de days inteiro entre 1 e 720.');
            return;
          }
          const control = await world.control(action, days, now());
          await audit(db, user.id, 'admin.world.control',
            action === 'advance' ? `advance:${days}` : action);
          status = json(res, 200, control);
          return;
        }
        if (method === 'GET' && path === '/api/admin/metrics') {
          await checkAlerts(true);
          status = json(res, 200, metricsView());
          return;
        }
        // ----- Fase 7: métricas de negócio + códigos promocionais -----
        if (method === 'GET' && path === '/api/admin/business-metrics') {
          status = json(res, 200, await businessMetrics());
          return;
        }
        if (method === 'GET' && path === '/api/admin/promo') {
          const codes = await db.all('SELECT * FROM promo_codes ORDER BY id DESC LIMIT 100');
          status = json(res, 200, {
            codes: codes.map(promoView),
            recentRedemptions: await db.all(
              `SELECT p.code, u.display_name AS userName, r.coins, r.gems, r.status,
                      r.created_at AS createdAt, r.applied_at AS appliedAt
               FROM promo_redemptions r
               JOIN promo_codes p ON p.id = r.promo_id
               JOIN users u ON u.id = r.user_id
               ORDER BY r.id DESC LIMIT 50`),
          });
          return;
        }
        if (method === 'POST' && path === '/api/admin/promo') {
          let code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
          if (!code) {
            const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
            code = 'CE-' + Array.from({ length: 6 },
              () => alphabet[Math.floor(Math.random() * alphabet.length)]).join('');
          }
          const coins = Math.floor(Number(body.coins) || 0);
          const gems = Math.floor(Number(body.gems) || 0);
          const maxUses = body.maxUses === null || body.maxUses === undefined || body.maxUses === ''
            ? null : Math.floor(Number(body.maxUses));
          const startsAt = body.startsAt ? Number(body.startsAt) : null;
          const expiresAt = body.expiresAt ? Number(body.expiresAt) : null;
          if (!/^[A-Z0-9][A-Z0-9_-]{2,31}$/.test(code)) {
            status = fail(res, 400, 'Código precisa de 3–32 caracteres (letras, números, - ou _).');
            return;
          }
          if (coins < 0 || gems < 0 || (coins === 0 && gems === 0)
              || coins > 1_000_000 || gems > 10_000) {
            status = fail(res, 400,
              'Recompensa precisa de moedas (até 1.000.000) e/ou gemas (até 10.000), pelo menos uma maior que zero.');
            return;
          }
          if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) {
            status = fail(res, 400, 'Limite de usos precisa ser um inteiro positivo ou vazio (ilimitado).');
            return;
          }
          if ((startsAt !== null && !Number.isFinite(startsAt))
              || (expiresAt !== null && !Number.isFinite(expiresAt))
              || (startsAt !== null && expiresAt !== null && expiresAt <= startsAt)) {
            status = fail(res, 400, 'Janela de validade inválida (início precisa ser antes do fim).');
            return;
          }
          if (await db.get('SELECT 1 FROM promo_codes WHERE code = ?', [code])) {
            status = fail(res, 409, 'Já existe um código com esse nome.');
            return;
          }
          const info = await db.run(
            `INSERT INTO promo_codes (code, description, coins, gems, max_uses,
                starts_at, expires_at, active, created_by, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
            [code, String(body.description || '').slice(0, 200), coins, gems, maxUses,
             startsAt, expiresAt, user.id, now()]);
          await audit(db, user.id, 'admin.promo.create',
            `${code}: 🪙${coins} 💎${gems} max=${maxUses ?? '∞'}`);
          const created = await db.get('SELECT * FROM promo_codes WHERE id = ?',
            [info.lastInsertRowid]);
          status = json(res, 201, { ok: true, promo: promoView(created) });
          return;
        }
        const promoToggle = path.match(/^\/api\/admin\/promo\/(\d+)\/(deactivate|activate)$/);
        if (method === 'POST' && promoToggle) {
          const promo = await db.get('SELECT * FROM promo_codes WHERE id = ?',
            [Number(promoToggle[1])]);
          if (!promo) { status = fail(res, 404, 'Código não encontrado.'); return; }
          const active = promoToggle[2] === 'activate' ? 1 : 0;
          await db.run('UPDATE promo_codes SET active = ? WHERE id = ?', [active, promo.id]);
          await audit(db, user.id, `admin.promo.${promoToggle[2]}`, promo.code);
          const fresh = await db.get('SELECT * FROM promo_codes WHERE id = ?', [promo.id]);
          status = json(res, 200, { ok: true, promo: promoView(fresh) });
          return;
        }
        if (method === 'GET' && path === '/api/admin/ops') {
          await checkAlerts(true);
          const count = async (sql, params = []) => Number((await db.get(sql, params)).n);
          status = json(res, 200, {
            version: BETA_VERSION, environment, database: db.dialect,
            dbSizeBytes: await dbSizeBytes(),
            metrics: metricsView(),
            alerts: await db.all(`SELECT id, kind, severity, detail, value, threshold,
              created_at AS createdAt, acknowledged_at AS acknowledgedAt
              FROM ops_alerts ORDER BY id DESC LIMIT 50`),
            backups: listBackups(backupDir),
            backupConfig: { dir: backupDir, intervalMs: backupIntervalMs, retention: backupRetention,
              note: backupIntervalMs > 0 ? 'Backup automático ligado neste servidor.'
                : 'Backup automático desligado (defina BACKUP_INTERVAL_MS). Backup manual pelo botão/endpoint.' },
            users: await count('SELECT COUNT(*) AS n FROM users'),
            cities: await count('SELECT COUNT(*) AS n FROM cities'),
            suspicions: await count('SELECT COUNT(*) AS n FROM suspicion_log'),
            openReports: await count("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
            pendingAppeals: await count("SELECT COUNT(*) AS n FROM punishments WHERE appeal_status = 'pending'"),
            disclaimer: 'Servidor ainda não deployado: indicadores refletem uso local/testes, não produção.',
          });
          return;
        }
        if (method === 'POST' && path === '/api/admin/backup') {
          const meta = await backupNow('manual-admin');
          await audit(db, user.id, 'admin.backup', meta.fileName);
          status = json(res, 201, { ok: true, backup: { fileName: meta.fileName,
            checksum: meta.checksum, sizeBytes: meta.sizeBytes, counts: meta.counts,
            schemaVersion: meta.schemaVersion, createdAt: meta.createdAt } });
          return;
        }
        if (method === 'GET' && path === '/api/admin/backups') {
          status = json(res, 200, { backups: listBackups(backupDir),
            log: await db.all(`SELECT id, kind, file_name AS fileName, checksum,
              size_bytes AS sizeBytes, status, created_at AS createdAt
              FROM backups_log ORDER BY id DESC LIMIT 50`) });
          return;
        }
        const alertAck = path.match(/^\/api\/admin\/alerts\/(\d+)\/ack$/);
        if (method === 'POST' && alertAck) {
          await db.run('UPDATE ops_alerts SET acknowledged_at = ?, acknowledged_by = ? WHERE id = ?',
            [now(), user.id, Number(alertAck[1])]);
          await audit(db, user.id, 'admin.alert.ack', alertAck[1]);
          status = json(res, 200, { ok: true });
          return;
        }
        if (method === 'GET' && path === '/api/admin/economy') {
          status = json(res, 200, await economyTelemetry(db));
          return;
        }
        if (method === 'GET' && path === '/api/admin/satisfaction') {
          const agg = await db.get(`SELECT COUNT(*) AS n, COALESCE(AVG(score),0) AS avgScore
            FROM satisfaction`);
          status = json(res, 200, { responses: Number(agg.n),
            avgScore: Math.round(Number(agg.avgScore) * 100) / 100,
            distribution: await db.all(
              'SELECT score, COUNT(*) AS n FROM satisfaction GROUP BY score ORDER BY score'),
            recent: await db.all(`SELECT s.score, s.comment, s.updated_at AS updatedAt,
              u.display_name AS userName FROM satisfaction s JOIN users u ON u.id = s.user_id
              ORDER BY s.updated_at DESC LIMIT 50`),
            disclaimer: 'Respostas reais registradas neste servidor; sem jogadores reais ainda, são de teste.' });
          return;
        }
        if (method === 'GET' && path === '/api/admin/experiments') {
          const rows = await db.all('SELECT * FROM experiments ORDER BY id DESC');
          const experiments = [];
          for (const exp of rows) {
            experiments.push({ id: exp.id, key: exp.key, name: exp.name,
              hypothesis: exp.hypothesis, metric: exp.metric,
              variants: JSON.parse(exp.variants_json), status: exp.status,
              result: exp.result, decision: exp.decision,
              assignments: await db.all(`SELECT variant, COUNT(*) AS n
                FROM experiment_assignments WHERE experiment_id = ? GROUP BY variant`, [exp.id]) });
          }
          status = json(res, 200, { experiments });
          return;
        }
        if (method === 'POST' && path === '/api/admin/experiments') {
          const key = typeof body.key === 'string' ? body.key.trim().toLowerCase().slice(0, 64) : '';
          const name = typeof body.name === 'string' ? body.name.trim().slice(0, 120) : '';
          const variants = Array.isArray(body.variants)
            ? body.variants.map((v) => String(v).slice(0, 32)).filter(Boolean).slice(0, 4) : ['A', 'B'];
          if (!/^[a-z0-9_-]+$/.test(key) || !name || variants.length < 2) {
            status = fail(res, 400, 'Experimento precisa de chave (a-z, 0-9, -, _), nome e 2+ variantes.'); return;
          }
          if (await db.get('SELECT 1 FROM experiments WHERE key = ?', [key])) {
            status = fail(res, 409, 'Já existe experimento com essa chave.'); return;
          }
          const info = await db.run(`INSERT INTO experiments
            (key, name, hypothesis, metric, variants_json, status, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
            [key, name, String(body.hypothesis || '').slice(0, 500),
             String(body.metric || '').slice(0, 200), JSON.stringify(variants), now(), now()]);
          await audit(db, user.id, 'admin.experiment.create', key);
          status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid), key });
          return;
        }
        const experimentUpdate = path.match(/^\/api\/admin\/experiments\/(\d+)$/);
        if (method === 'PUT' && experimentUpdate) {
          const exp = await db.get('SELECT * FROM experiments WHERE id = ?', [Number(experimentUpdate[1])]);
          if (!exp) { status = fail(res, 404, 'Experimento não encontrado.'); return; }
          const statusValue = ['active', 'paused', 'done'].includes(body.status) ? body.status : exp.status;
          await db.run(`UPDATE experiments SET status = ?, result = ?, decision = ?, updated_at = ?
            WHERE id = ?`, [statusValue,
            body.result === undefined ? exp.result : String(body.result).slice(0, 1000),
            body.decision === undefined ? exp.decision : String(body.decision).slice(0, 1000),
            now(), exp.id]);
          await audit(db, user.id, 'admin.experiment.update', `${exp.key}:${statusValue}`);
          status = json(res, 200, { ok: true, status: statusValue });
          return;
        }
        if (method === 'GET' && path === '/api/admin/punishments') {
          status = json(res, 200, { punishments: await db.all(
            `SELECT p.id, p.user_id AS userId, u.display_name AS userName, p.kind, p.reason,
                    p.starts_at AS startsAt, p.ends_at AS endsAt, p.revoked_at AS revokedAt,
                    p.appeal_text AS appealText, p.appeal_status AS appealStatus,
                    p.created_at AS createdAt
             FROM punishments p JOIN users u ON u.id = p.user_id
             ORDER BY p.id DESC LIMIT 100`) });
          return;
        }
        if (method === 'POST' && path === '/api/admin/punishments') {
          const targetId = Number(body.userId);
          const kind = ['warning', 'mute', 'suspend'].includes(body.kind) ? body.kind : null;
          const reason = typeof body.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
          const hours = Math.min(24 * 90, Math.max(0, Number(body.hours) || 0));
          if (!targetId || !kind || !reason) {
            status = fail(res, 400, 'Informe jogador, tipo (warning/mute/suspend) e motivo.'); return;
          }
          const target = await db.get('SELECT * FROM users WHERE id = ?', [targetId]);
          if (!target) { status = fail(res, 404, 'Jogador não encontrado.'); return; }
          if (target.role === 'admin') { status = fail(res, 403, 'Conta administrativa não pode ser punida por aqui.'); return; }
          const endsAt = kind === 'warning' ? null : now() + Math.max(1, hours) * 3600_000;
          const info = await db.run(`INSERT INTO punishments
            (user_id, kind, reason, starts_at, ends_at, created_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`, [targetId, kind, reason, now(), endsAt, user.id, now()]);
          if (kind === 'suspend') await db.run('DELETE FROM sessions WHERE user_id = ?', [targetId]);
          await notify(db, targetId, 'news', 'Aviso de moderação',
            `${kind === 'warning' ? 'Advertência' : kind === 'mute' ? 'Silêncio temporário' : 'Suspensão temporária'}: ${reason}. Você pode apelar no painel Online.`);
          await audit(db, user.id, `admin.punishment.${kind}`, `${targetId}: ${reason}`);
          status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid), kind, endsAt });
          return;
        }
        const punishmentDecision = path.match(/^\/api\/admin\/punishments\/(\d+)\/(revoke|appeal-accept|appeal-reject)$/);
        if (method === 'POST' && punishmentDecision) {
          const punishment = await db.get('SELECT * FROM punishments WHERE id = ?',
            [Number(punishmentDecision[1])]);
          if (!punishment) { status = fail(res, 404, 'Punição não encontrada.'); return; }
          const action = punishmentDecision[2];
          if (action === 'revoke') {
            await db.run('UPDATE punishments SET revoked_at = ? WHERE id = ?', [now(), punishment.id]);
          } else {
            if (punishment.appeal_status !== 'pending') {
              status = fail(res, 409, 'Não há recurso pendente nesta punição.'); return;
            }
            const accepted = action === 'appeal-accept';
            await db.run(`UPDATE punishments SET appeal_status = ?, appeal_decided_by = ?,
              appeal_decided_at = ?, revoked_at = ? WHERE id = ?`,
              [accepted ? 'accepted' : 'rejected', user.id, now(),
               accepted ? now() : punishment.revoked_at, punishment.id]);
            await notify(db, punishment.user_id, 'news', 'Resultado do recurso',
              accepted ? 'Seu recurso foi aceito e a punição foi encerrada.'
                : 'Seu recurso foi analisado e a punição foi mantida.');
          }
          await audit(db, user.id, `admin.punishment.${action}`, String(punishment.id));
          status = json(res, 200, { ok: true, action });
          return;
        }
        if (method === 'GET' && path === '/api/admin/suggestions') {
          status = json(res, 200, { suggestions: await db.all(
            `SELECT s.id, s.title, s.body, s.category, s.triage, s.status,
                    s.created_at AS createdAt, u.display_name AS authorName,
                    COALESCE(SUM(v.vote), 0) AS votes
             FROM suggestions s JOIN users u ON u.id = s.user_id
             LEFT JOIN suggestion_votes v ON v.suggestion_id = s.id
             GROUP BY s.id ORDER BY votes DESC, s.id DESC LIMIT 100`) });
          return;
        }
        const suggestionTriage = path.match(/^\/api\/admin\/suggestions\/(\d+)\/triage$/);
        if (method === 'POST' && suggestionTriage) {
          const triage = ['nova', 'em-analise', 'planejada', 'recusada', 'concluida'].includes(body.triage)
            ? body.triage : null;
          const category = ['gameplay', 'economia', 'interface', 'conteudo', 'social', 'bug', 'outra']
            .includes(body.category) ? body.category : null;
          if (!triage && !category) { status = fail(res, 400, 'Informe triagem e/ou categoria válidas.'); return; }
          const suggestion = await db.get('SELECT * FROM suggestions WHERE id = ?', [Number(suggestionTriage[1])]);
          if (!suggestion) { status = fail(res, 404, 'Sugestão não encontrada.'); return; }
          await db.run('UPDATE suggestions SET triage = ?, category = ? WHERE id = ?',
            [triage || suggestion.triage, category || suggestion.category, suggestion.id]);
          await audit(db, user.id, 'admin.suggestion.triage', `${suggestion.id}:${triage || suggestion.triage}`);
          status = json(res, 200, { ok: true });
          return;
        }
        const cityRevisions = path.match(/^\/api\/admin\/cities\/(\d+)\/revisions(?:\/(\d+)\/restore)?$/);
        if (cityRevisions && (method === 'GET' || method === 'POST')) {
          const targetId = Number(cityRevisions[1]);
          if (method === 'GET' && !cityRevisions[2]) {
            status = json(res, 200, { revisions: await db.all(
              `SELECT revision, save_version AS saveVersion, source, created_at AS createdAt,
                      LENGTH(save_json) AS sizeBytes
               FROM city_revisions WHERE user_id = ? ORDER BY revision DESC LIMIT 50`, [targetId]) });
            return;
          }
          if (method === 'POST' && cityRevisions[2]) {
            const saved = await db.get(
              'SELECT * FROM city_revisions WHERE user_id = ? AND revision = ?',
              [targetId, Number(cityRevisions[2])]);
            if (!saved) { status = fail(res, 404, 'Revisão não encontrada.'); return; }
            const current = await cityRow(targetId);
            if (!current) { status = fail(res, 404, 'Cidade não encontrada.'); return; }
            const restoredSave = JSON.parse(saved.save_json);
            const check = validateSave(restoredSave, now());
            if (!check.ok) { status = fail(res, 422, 'A revisão guardada não passa na validação atual.'); return; }
            const revision = current.revision + 1;
            await db.run(`UPDATE cities SET save_json = ?, save_version = ?, revision = ?,
              city_name = ?, level = ?, population = ?, development = ?, economy = ?,
              achievements = ?, updated_at = ? WHERE user_id = ?`,
              [JSON.stringify(check.state), check.state.version, revision, check.summary.cityName,
               check.metrics.level, check.metrics.population, check.metrics.development,
               check.metrics.economy, check.metrics.achievements, now(), targetId]);
            await recordRevision(targetId, revision, check.state, 'admin-restore');
            await db.run('INSERT INTO sync_log (user_id, revision, action, detail, created_at) VALUES (?, ?, ?, ?, ?)',
              [targetId, revision, 'admin-restore', `revisão ${saved.revision}`, now()]);
            await notify(db, targetId, 'news', 'Cidade recuperada pelo suporte',
              `Sua cidade foi restaurada para a revisão ${saved.revision}. Sincronize para baixar.`);
            await audit(db, user.id, 'admin.city.restore', `${targetId}:rev${saved.revision}->rev${revision}`);
            status = json(res, 200, { ok: true, revision, restoredFrom: saved.revision });
            return;
          }
        }
        if (method === 'GET' && path === '/api/admin/users') {
          status = json(res, 200, { users: await db.all(
            `SELECT u.id, u.email, u.display_name AS displayName, u.role, u.is_guest AS isGuest,
             u.created_at AS createdAt, u.last_login_at AS lastLoginAt, c.city_name AS cityName,
             c.level, c.population, c.revision FROM users u LEFT JOIN cities c ON c.user_id = u.id
             ORDER BY u.id DESC LIMIT 200`) });
          return;
        }
        if (method === 'GET' && path === '/api/admin/cities') {
          status = json(res, 200, { cities: await db.all(
            `SELECT c.user_id AS userId, u.display_name AS displayName, c.city_name AS cityName, c.level,
             c.population, c.development, c.economy, c.revision, c.updated_at AS updatedAt
             FROM cities c JOIN users u ON u.id = c.user_id ORDER BY c.level DESC LIMIT 200`) });
          return;
        }
        if (method === 'GET' && path === '/api/admin/events') {
          const allEvents = await db.all('SELECT * FROM events ORDER BY id DESC LIMIT 50');
          status = json(res, 200, { events: await Promise.all(allEvents.map((e) => eventView(e, null))) });
          return;
        }
        if (method === 'POST' && path === '/api/admin/events') {
          const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : '';
          const startsAt = Number(body.startsAt); const endsAt = Number(body.endsAt);
          if (!title || !Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt <= startsAt) {
            status = fail(res, 400, 'Evento precisa de título e janela válida (início < fim).'); return;
          }
          const metric = ['collected', 'built', 'upgraded', 'expansions', 'goodsProduced', 'population', 'buildings']
            .includes(body.metric) ? body.metric : 'collected';
          const info = await db.run(`INSERT INTO events (title, description, metric, target, reward_coins,
              reward_gems, reward_tokens, starts_at, ends_at, created_by, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [title, String(body.description || '').slice(0, 500), metric,
              Math.max(1, Math.floor(Number(body.target) || 1000)),
              Math.max(0, Math.floor(Number(body.rewardCoins) || 0)),
              Math.max(0, Math.floor(Number(body.rewardGems) || 0)),
              Math.max(0, Math.floor(Number(body.rewardTokens) || 0)),
              startsAt, endsAt, user.id, now()]);
          await audit(db, user.id, 'admin.event.create', title);
          const event = await db.get('SELECT * FROM events WHERE id = ?', [info.lastInsertRowid]);
          status = json(res, 201, { event: await eventView(event, null) });
          return;
        }
        const adminEventClose = path.match(/^\/api\/admin\/events\/(\d+)\/close$/);
        if (method === 'POST' && adminEventClose) {
          await db.run('UPDATE events SET closed_at = ? WHERE id = ? AND closed_at IS NULL', [now(), Number(adminEventClose[1])]);
          await audit(db, user.id, 'admin.event.close', adminEventClose[1]);
          status = json(res, 200, { ok: true });
          return;
        }
        if (method === 'POST' && path === '/api/admin/news') {
          const title = typeof body.title === 'string' ? body.title.trim().slice(0, 140) : '';
          if (!title) { status = fail(res, 400, 'Notícia precisa de título.'); return; }
          const kind = ['news', 'maintenance', 'update'].includes(body.kind) ? body.kind : 'news';
          const info = await db.run('INSERT INTO news (kind, title, body, author_id, published_at) VALUES (?, ?, ?, ?, ?)', [kind, title, String(body.body || '').slice(0, 4000), user.id, now()]);
          await audit(db, user.id, 'admin.news.create', title);
          status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) });
          return;
        }
        if (method === 'GET' && path === '/api/admin/missions') {
          status = json(res, 200, { missions: MISSIONS, achievements: ACHIEVEMENTS,
            note: 'Catálogo definido nos dados do jogo (src/data/buildings.js); edição pelo painel fica para depois do beta.' });
          return;
        }
        if (method === 'GET' && path === '/api/admin/purchases') {
          status = json(res, 200, { purchases: await db.all('SELECT * FROM purchases ORDER BY id DESC LIMIT 100'),
            note: 'Nenhuma compra real está ativa: endpoint de verificação preparado, Google Play não conectado (ver docs/MONETIZACAO.md).' });
          return;
        }
        if (method === 'GET' && path === '/api/admin/reports') {
          status = json(res, 200, { reports: await db.all(
            `SELECT r.id, r.reason, r.status, r.created_at AS createdAt,
             a.display_name AS reporter, b.display_name AS reported, r.reported_id AS reportedId
             FROM reports r JOIN users a ON a.id = r.reporter_id JOIN users b ON b.id = r.reported_id
             ORDER BY r.id DESC LIMIT 100`) });
          return;
        }
        const reportResolve = path.match(/^\/api\/admin\/reports\/(\d+)\/resolve$/);
        if (method === 'POST' && reportResolve) {
          await db.run("UPDATE reports SET status = 'resolved' WHERE id = ?", [Number(reportResolve[1])]);
          await audit(db, user.id, 'admin.report.resolve', reportResolve[1]);
          status = json(res, 200, { ok: true });
          return;
        }
        if (method === 'GET' && path === '/api/admin/tickets') {
          status = json(res, 200, { tickets: await db.all(
            `SELECT t.id, t.kind, t.subject, t.status, t.created_at AS createdAt, u.display_name AS userName
             FROM tickets t JOIN users u ON u.id = t.user_id ORDER BY t.id DESC LIMIT 100`) });
          return;
        }
        if (method === 'POST' && path === '/api/admin/seasons') {
          const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
          const startsAt = Number(body.startsAt) || now();
          const endsAt = Number(body.endsAt) || (now() + 14 * 24 * 3600_000);
          if (!name || endsAt <= startsAt) { status = fail(res, 400, 'Temporada precisa de nome e janela válida.'); return; }
          const info = await db.run(
            'INSERT INTO seasons (name, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?)',
            [name, startsAt, endsAt, now()]);
          await audit(db, user.id, 'admin.season.create', name);
          status = json(res, 201, { ok: true, id: Number(info.lastInsertRowid) }); return;
        }
        const seasonClose = path.match(/^\/api\/admin\/seasons\/(\d+)\/close$/);
        if (method === 'POST' && seasonClose) {
          const seasonId = Number(seasonClose[1]);
          const season = await db.get('SELECT * FROM seasons WHERE id = ?', [seasonId]);
          if (!season || season.closed_at) { status = fail(res, 404, 'Temporada não encontrada ou já encerrada.'); return; }
          const entries = await db.all('SELECT * FROM league_entries WHERE season_id = ?', [seasonId]);
          for (const e of entries) {
            const row = await cityRow(e.user_id);
            const save = row ? JSON.parse(row.save_json) : null;
            e.finalScore = save
              ? Math.max(0, Math.floor((save.stats && save.stats.collected || 0) + row.development * 10 - e.baseline))
              : 0;
          }
          entries.sort((a, b) => b.finalScore - a.finalScore);
          await db.transaction(async () => {
            for (let i = 0; i < entries.length; i++) {
              const e = entries[i];
              const ratio = entries.length ? i / entries.length : 0;
              let division = e.division;
              if (ratio < 0.25) division = Math.max(1, division - 1);
              else if (ratio >= 0.75 && entries.length > 3) division = Math.min(5, division + 1);
              await db.run('UPDATE league_entries SET score = ?, division = ?, updated_at = ? WHERE season_id = ? AND user_id = ?',
                [e.finalScore, division, now(), seasonId, e.user_id]);
            }
            await db.run('UPDATE seasons SET closed_at = ? WHERE id = ?', [now(), seasonId]);
          });
          await audit(db, user.id, 'admin.season.close', String(seasonId));
          status = json(res, 200, { ok: true, entries: entries.length }); return;
        }
        const suggestionHide = path.match(/^\/api\/admin\/suggestions\/(\d+)\/hide$/);
        if (method === 'POST' && suggestionHide) {
          await db.run("UPDATE suggestions SET status = 'hidden' WHERE id = ?", [Number(suggestionHide[1])]);
          await audit(db, user.id, 'admin.suggestion.hide', suggestionHide[1]);
          status = json(res, 200, { ok: true }); return;
        }
        if (method === 'GET' && path === '/api/admin/alliances') {
          status = json(res, 200, { alliances: await db.all(
            `SELECT a.id, a.name, a.symbol, a.level, a.score, COUNT(m.user_id) AS members
             FROM alliances a LEFT JOIN alliance_members m ON m.alliance_id = a.id
             GROUP BY a.id ORDER BY a.score DESC LIMIT 100`),
            marketplaceTx: await db.all(
              'SELECT * FROM marketplace_tx ORDER BY id DESC LIMIT 50') });
          return;
        }
        if (method === 'GET' && path === '/api/admin/audit') {
          status = json(res, 200, { audit: await db.all(
            'SELECT id, actor_id AS actorId, action, detail, created_at AS createdAt FROM audit_log ORDER BY id DESC LIMIT 100'),
            suspicions: await db.all(
            'SELECT id, user_id AS userId, detail, created_at AS createdAt FROM suspicion_log ORDER BY id DESC LIMIT 50') });
          return;
        }
        status = fail(res, 404, 'Rota administrativa não encontrada.');
        return;
      }

      status = fail(res, 404, 'Rota não encontrada.');
    } catch (err) {
      metrics.errors += 1;
      status = fail(res, err.status || 500,
        err.status ? err.message : 'Erro interno do servidor.',
        err.code ? { code: err.code } : {});
      if (!err.status) console.error(JSON.stringify({ level: 'error', path, error: String(err && err.stack || err) }));
    } finally {
      const latency = now() - started;
      metrics.totalLatencyMs += latency;
      metrics.latencies.push(latency);
      if (metrics.latencies.length > 1000) metrics.latencies.splice(0, metrics.latencies.length - 1000);
      const routeKey = `${method} ${path.replace(/\/\d+(?=\/|$)/g, '/:id')}`;
      metrics.routeCounts[routeKey] = (metrics.routeCounts[routeKey] || 0) + 1;
      if (status >= 500) metrics.routeErrors[routeKey] = (metrics.routeErrors[routeKey] || 0) + 1;
      checkAlerts().catch(() => {});
      if (!quiet) console.log(JSON.stringify({ level: 'info', method, path, status, ms: latency }));
    }
  }

  registerHandle(handle);
  return { db, metrics, backupNow, checkAlerts, world, civilizations, ecosystems,
    humanDevelopment, futureTechnologies, universe, expansion, postplanetary,
    megastructures, phenomena, governance, regions25, deeptime26, autonomy27, universal28,
    close: async () => { if (backupTimer) clearInterval(backupTimer); } };
}

// 1.25 (servidor dormindo, mitigação sem gastar): listen-first.
// O processo abre a porta IMEDIATAMENTE e inicializa banco/seed em
// background com retries (backoff). Enquanto acorda:
//  - o jogo (shell estático/PWA) já é servido — offline jogável;
//  - /health responde 503 {state:'waking'} (o cliente mostra
//    "acordando o servidor" e tenta de novo com backoff);
//  - /api/* responde 503 {code:'waking', retryAfterMs}.
// Sem listenFirst, createApp aguarda ficar pronto (contrato dos testes).
// O sono da plataforma gratuita (Render) em si não é removível sem plano
// pago — isto só encurta e humaniza a espera depois que o processo sobe.
export async function createApp(options = {}) {
  const boot = { startedAt: now(), readyAt: null, ready: false,
    attempts: 0, error: null };
  let innerHandle = null;
  const wakingHandle = (req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const bootMs = now() - boot.startedAt;
    const sendJson = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store', 'Retry-After': '2' });
      res.end(JSON.stringify(body));
    };
    if (req.method === 'GET' && path === '/health') {
      sendJson(503, { ok: false, state: boot.error ? 'error' : 'waking',
        code: 'waking', version: BETA_VERSION,
        minClientVersion: MIN_CLIENT_VERSION, serverNow: now(),
        bootMs, attempts: boot.attempts, retryAfterMs: 2000 });
      return;
    }
    const shell = {
      '/': ['index.html', 'text/html; charset=utf-8'],
      '/index.html': ['index.html', 'text/html; charset=utf-8'],
      '/city-empire.html': ['index.html', 'text/html; charset=utf-8'],
      '/manifest.webmanifest': ['public/manifest.webmanifest', 'application/manifest+json; charset=utf-8'],
      '/assets/icon-192.png': ['assets/icon-192.png', 'image/png'],
      '/assets/icon-512.png': ['assets/icon-512.png', 'image/png'],
      '/assets/icon-maskable-512.png': ['assets/icon-maskable-512.png', 'image/png'],
      '/assets/apple-touch-icon.png': ['assets/apple-touch-icon.png', 'image/png'],
    }[path];
    if (req.method === 'GET' && path === '/sw.js') {
      const file = join(rootDir, 'public', 'sw.js');
      if (existsSync(file)) {
        res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8',
          'Cache-Control': 'no-cache', 'Service-Worker-Allowed': '/' });
        res.end(readFileSync(file, 'utf8').replaceAll('__CE_VERSION__', BETA_VERSION));
        return;
      }
    }
    if (req.method === 'GET' && shell) {
      const file = join(rootDir, shell[0]);
      if (existsSync(file)) {
        res.writeHead(200, { 'Content-Type': shell[1], 'Cache-Control': 'no-cache',
          'Content-Security-Policy': "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' http: https:" });
        res.end(readFileSync(file));
        return;
      }
    }
    sendJson(503, { ok: false, code: 'waking', state: 'waking',
      error: 'Servidor acordando… tente de novo em instantes. O jogo offline continua normalmente.',
      retryAfterMs: 2000, bootMs, attempts: boot.attempts });
  };
  const server = createServer((req, res) => {
    if (innerHandle) { innerHandle(req, res); return; }
    wakingHandle(req, res);
  });
  const sleep = options.bootSleepFn
    || ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));
  const maxAttempts = Math.max(1, Number(options.bootAttempts ?? 6));
  const ready = (async () => {
    let delay = Number(options.bootRetryBaseMs ?? 1000);
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      boot.attempts = attempt;
      try {
        const app = await buildApp(options, boot, (handle) => { innerHandle = handle; });
        boot.ready = true;
        boot.readyAt = now();
        boot.error = null;
        return { ...app, server, boot, ready };
      } catch (err) {
        boot.error = err;
        innerHandle = null;
        if (attempt >= maxAttempts) throw err;
        console.error(JSON.stringify({ level: 'warn',
          msg: 'inicialização falhou; tentando de novo (banco acordando?)',
          attempt, retryInMs: delay, error: String(err && err.message || err) }));
        await sleep(delay);
        delay = Math.min(delay * 2, 8000);
      }
    }
    throw boot.error;
  })();
  if (options.listenFirst) {
    const port = Number(options.port ?? process.env.PORT ?? 8322);
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(port, () => { server.removeListener('error', reject); resolve(); });
    });
    // Quem chama observa `ready`; sem isso, rejeição não tratada derrubaria
    // o processo que já está servindo o jogo offline.
    ready.catch((err) => console.error(JSON.stringify({ level: 'error',
      msg: 'servidor não ficou pronto; shell offline segue servido',
      error: String(err && err.stack || err) })));
    return { server, boot, ready,
      get db() { return null; } };
  }
  return ready;
}

async function seed(db, options) {
  const t = now();
  // Fase 7: marca o início da coleta leve de atividade (activity_days).
  // Só grava na primeira vez — as métricas de negócio usam esta data para
  // rotular honestamente os períodos "sem dados suficientes".
  await db.run(`INSERT OR IGNORE INTO app_meta (key, value)
    VALUES ('activity_collection_started_at', ?)`, [String(t)]);
  // Admin inicial SOMENTE por variável de ambiente (nunca senha padrão no código).
  const adminEmail = options.adminEmail || process.env.ADMIN_EMAIL;
  const adminPassword = options.adminPassword || process.env.ADMIN_PASSWORD;
  if (adminEmail && adminPassword && isEmail(adminEmail)) {
    const existing = await db.get('SELECT * FROM users WHERE email = ?', [adminEmail.toLowerCase()]);
    if (!existing) {
      await db.run(`INSERT INTO users (email, password_hash, display_name, role, consent_at, created_at)
        VALUES (?, ?, 'Administração', 'admin', ?, ?)`, [adminEmail.toLowerCase(), hashPassword(adminPassword), t, t]);
      console.log(JSON.stringify({ level: 'info', msg: 'admin criado a partir de ADMIN_EMAIL' }));
    } else if (existing.role === 'admin') {
      // ADMIN_PASSWORD presente no boot = redefinição controlada pelo dono da
      // infraestrutura: atualiza a senha do admin. Remova a variável depois.
      await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [hashPassword(adminPassword), existing.id]);
      console.log(JSON.stringify({ level: 'info', msg: 'senha do admin redefinida a partir de ADMIN_PASSWORD' }));
    }
  }
  if (!await db.get('SELECT 1 FROM news LIMIT 1')) {
    await db.run('INSERT INTO news (kind, title, body, published_at) VALUES (?, ?, ?, ?)', ['update', 'Beta fechado da Fase 3',
        'Contas, sincronização em nuvem, eventos online, amigos, visitas e rankings chegaram para teste. O modo offline continua funcionando normalmente.', t]);
  }
  if (!await db.get('SELECT 1 FROM seasons LIMIT 1')) {
    await db.run('INSERT INTO seasons (name, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?)',
      ['Temporada 1 — Fundação', t, t + 14 * 24 * 3600_000, t]);
  }
  // Fase 6: calendário de conteúdo semeável (datas relativas ao 1º boot).
  for (const item of contentCalendar(t)) {
    if (await db.get('SELECT 1 FROM events WHERE seed_key = ?', [item.seedKey])) continue;
    await db.run(`INSERT INTO events (title, description, metric, target, reward_coins,
        reward_gems, reward_tokens, starts_at, ends_at, created_at, seed_key)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [item.title, item.description, item.metric, item.target, item.rewardCoins,
       item.rewardGems, item.rewardTokens, item.startsAt, item.endsAt, t, item.seedKey]);
  }
  // Experimento A/B de exemplo, inofensivo: texto de boas-vindas do tutorial.
  if (!await db.get("SELECT 1 FROM experiments WHERE key = 'tutorial-boas-vindas'")) {
    await db.run(`INSERT INTO experiments (key, name, hypothesis, metric, variants_json, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'active', ?, ?)`,
      ['tutorial-boas-vindas', 'Texto de boas-vindas do tutorial',
       'Uma saudação mais curta aumenta a conclusão do tutorial.',
       'taxa de conclusão do tutorial (medir após deploy, com jogadores reais)',
       JSON.stringify(['A', 'B']), t, t]);
  }
  if (!await db.get('SELECT 1 FROM events LIMIT 1')) {
    await db.run(`INSERT INTO events (title, description, metric, target, reward_coins, reward_gems,
        reward_tokens, starts_at, ends_at, created_at) VALUES (?, ?, 'collected', 500, 1000, 5, 20, ?, ?, ?)`, ['Festival da Fundação',
        'Colete 500 moedas dos seus edifícios durante o evento (vale a partir da entrada, pelo relógio do servidor).',
        t - 3600_000, t + 7 * 24 * 3600_000, t]);
  }
}
