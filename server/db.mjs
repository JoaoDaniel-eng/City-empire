// City Empire — banco de dados do backend (Fase 3)
// Dois motores, mesma interface assíncrona e mesmo schema:
//  - Postgres (Neon) quando DATABASE_URL está definido — produção na nuvem,
//    dependência `pg` apenas no servidor;
//  - SQLite via node:sqlite (zero dependências) para desenvolvimento local
//    e testes, quando não há DATABASE_URL.
// As consultas usam placeholders `?`; o adaptador Postgres converte para $1..$n.
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

export const SCHEMA_VERSION = 6;

const MIGRATIONS = [
  `
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE,
    password_hash TEXT,
    display_name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'player',          -- player | admin
    is_guest INTEGER NOT NULL DEFAULT 0,
    public_profile INTEGER NOT NULL DEFAULT 1,
    consent_at INTEGER,
    recovery_hash TEXT,
    created_at INTEGER NOT NULL,
    last_login_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cities (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    save_json TEXT NOT NULL,
    save_version INTEGER NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    city_name TEXT NOT NULL DEFAULT '',
    level INTEGER NOT NULL DEFAULT 1,
    population INTEGER NOT NULL DEFAULT 0,
    development INTEGER NOT NULL DEFAULT 0,
    economy INTEGER NOT NULL DEFAULT 0,
    achievements INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sync_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    revision INTEGER NOT NULL,
    action TEXT NOT NULL,
    detail TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS idempotency (
    user_id INTEGER NOT NULL,
    key TEXT NOT NULL,
    response_json TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, key)
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    metric TEXT NOT NULL DEFAULT 'collected',
    target INTEGER NOT NULL DEFAULT 1000,
    reward_coins INTEGER NOT NULL DEFAULT 0,
    reward_gems INTEGER NOT NULL DEFAULT 0,
    reward_tokens INTEGER NOT NULL DEFAULT 0,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    closed_at INTEGER,
    created_by INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS event_progress (
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    baseline INTEGER NOT NULL DEFAULT 0,
    progress INTEGER NOT NULL DEFAULT 0,
    claimed_at INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (event_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS news (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL DEFAULT 'news',            -- news | maintenance | update
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    author_id INTEGER,
    published_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS friendships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    addressee_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status TEXT NOT NULL DEFAULT 'pending',       -- pending | accepted | declined
    created_at INTEGER NOT NULL,
    UNIQUE (requester_id, addressee_id)
  );
  CREATE TABLE IF NOT EXISTS blocks (
    blocker_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    blocked_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (blocker_id, blocked_id)
  );
  CREATE TABLE IF NOT EXISTS reports (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    reporter_id INTEGER NOT NULL,
    reported_id INTEGER NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',          -- open | resolved
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gifts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    coins INTEGER NOT NULL,
    day TEXT NOT NULL,
    claimed_at INTEGER,
    created_at INTEGER NOT NULL,
    UNIQUE (sender_id, receiver_id, day)
  );
  CREATE TABLE IF NOT EXISTS tickets (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'support',         -- support | feedback | bug
    subject TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',          -- open | answered | closed
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS ticket_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    ticket_id INTEGER NOT NULL REFERENCES tickets(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'news',
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    read_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS notif_prefs (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    construction INTEGER NOT NULL DEFAULT 1,
    production INTEGER NOT NULL DEFAULT 1,
    events INTEGER NOT NULL DEFAULT 1,
    rewards INTEGER NOT NULL DEFAULT 1,
    news INTEGER NOT NULL DEFAULT 1
  );
  CREATE TABLE IF NOT EXISTS purchases (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    product TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS audit_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    actor_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS suspicion_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    detail TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_cities_level ON cities(level DESC);
  CREATE INDEX IF NOT EXISTS idx_cities_population ON cities(population DESC);
  CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, read_at);
  CREATE INDEX IF NOT EXISTS idx_sync_log_user ON sync_log(user_id, created_at);
  `,
  // Fase 4: verificação de compras preparada (sem Google conectado).
  // Guardamos só o HASH do purchase token, nunca o token em claro.
  `
  ALTER TABLE purchases ADD COLUMN token_hash TEXT;
  ALTER TABLE purchases ADD COLUMN order_id TEXT;
  ALTER TABLE purchases ADD COLUMN verified_at INTEGER;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_purchases_token_hash ON purchases(token_hash);
  `,
  // Fase 5.2: alianças, marketplace, mensagens, ligas, diplomacia, comunidade.
  `
  CREATE TABLE IF NOT EXISTS alliances (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    symbol TEXT NOT NULL DEFAULT '🏰',
    description TEXT NOT NULL DEFAULT '',
    level INTEGER NOT NULL DEFAULT 1,
    score INTEGER NOT NULL DEFAULT 0,
    mission_metric TEXT NOT NULL DEFAULT 'collected',
    mission_target INTEGER NOT NULL DEFAULT 5000,
    mission_baseline INTEGER NOT NULL DEFAULT 0,
    mission_claimed_at INTEGER,
    created_by INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS alliance_members (
    alliance_id INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (alliance_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS alliance_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    alliance_id INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'request',
    invited_by INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    UNIQUE (alliance_id, user_id, kind)
  );
  CREATE TABLE IF NOT EXISTS marketplace_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    resource TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    price INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    buyer_id INTEGER,
    created_at INTEGER NOT NULL,
    sold_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS marketplace_tx (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    offer_id INTEGER NOT NULL,
    seller_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    resource TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    price INTEGER NOT NULL,
    tax INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sender_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    receiver_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    read_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS seasons (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    closed_at INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS league_entries (
    season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    division INTEGER NOT NULL DEFAULT 3,
    score INTEGER NOT NULL DEFAULT 0,
    baseline INTEGER NOT NULL DEFAULT 0,
    reward_claimed_at INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (season_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS diplomacy (
    alliance_a INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
    alliance_b INTEGER NOT NULL REFERENCES alliances(id) ON DELETE CASCADE,
    relation TEXT NOT NULL DEFAULT 'neutra',
    treaty TEXT,
    updated_by INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (alliance_a, alliance_b)
  );
  CREATE TABLE IF NOT EXISTS suggestions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS suggestion_votes (
    suggestion_id INTEGER NOT NULL REFERENCES suggestions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote INTEGER NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (suggestion_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_offers_open ON marketplace_offers(status, resource);
  CREATE INDEX IF NOT EXISTS idx_messages_pair ON messages(sender_id, receiver_id, id);
  `,

  // Fase 6: operação contínua — revisões de save, alertas, moderação com
  // apelação, satisfação, experimentos A/B, calendário e backups.
  // Migração apenas ADITIVA (novas tabelas/colunas): nada é apagado e o
  // rollback é voltar o código anterior (as tabelas novas são ignoradas).
  `
  ALTER TABLE events ADD COLUMN seed_key TEXT;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_events_seed_key ON events(seed_key);
  ALTER TABLE suggestions ADD COLUMN category TEXT NOT NULL DEFAULT 'outra';
  ALTER TABLE suggestions ADD COLUMN triage TEXT NOT NULL DEFAULT 'nova';
  CREATE TABLE IF NOT EXISTS city_revisions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    save_json TEXT NOT NULL,
    save_version INTEGER NOT NULL,
    source TEXT NOT NULL DEFAULT 'sync',
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, revision)
  );
  CREATE TABLE IF NOT EXISTS ops_alerts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    severity TEXT NOT NULL DEFAULT 'alta',
    detail TEXT NOT NULL DEFAULT '',
    value REAL,
    threshold REAL,
    created_at INTEGER NOT NULL,
    acknowledged_at INTEGER,
    acknowledged_by INTEGER
  );
  CREATE TABLE IF NOT EXISTS punishments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    starts_at INTEGER NOT NULL,
    ends_at INTEGER,
    created_by INTEGER,
    created_at INTEGER NOT NULL,
    revoked_at INTEGER,
    appeal_text TEXT,
    appeal_status TEXT NOT NULL DEFAULT 'none',
    appeal_decided_by INTEGER,
    appeal_decided_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS satisfaction (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    score INTEGER NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS experiments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    hypothesis TEXT NOT NULL DEFAULT '',
    metric TEXT NOT NULL DEFAULT '',
    variants_json TEXT NOT NULL DEFAULT '["A","B"]',
    status TEXT NOT NULL DEFAULT 'active',
    result TEXT,
    decision TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS experiment_assignments (
    experiment_id INTEGER NOT NULL REFERENCES experiments(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    variant TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (experiment_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS backups_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL DEFAULT 'manual',
    file_name TEXT NOT NULL DEFAULT '',
    checksum TEXT NOT NULL DEFAULT '',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    counts_json TEXT NOT NULL DEFAULT '{}',
    status TEXT NOT NULL DEFAULT 'ok',
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_city_revisions_user ON city_revisions(user_id, revision DESC);
  CREATE INDEX IF NOT EXISTS idx_punishments_user ON punishments(user_id, ends_at);
  CREATE INDEX IF NOT EXISTS idx_ops_alerts_created ON ops_alerts(created_at DESC);
  `,

  // Fase 7: códigos promocionais, fidelidade saudável e atividade leve
  // agregada p/ métricas de negócio. Migração apenas ADITIVA: tabelas e
  // colunas novas, nada apagado; contas/saves existentes seguem válidos e
  // o rollback é voltar o código anterior (tabelas novas são ignoradas).
  `
  ALTER TABLE users ADD COLUMN loyalty_title_key TEXT;
  ALTER TABLE users ADD COLUMN loyalty_cosmetic TEXT;
  CREATE TABLE IF NOT EXISTS promo_codes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT NOT NULL UNIQUE,
    description TEXT NOT NULL DEFAULT '',
    coins INTEGER NOT NULL DEFAULT 0,
    gems INTEGER NOT NULL DEFAULT 0,
    max_uses INTEGER,
    used_count INTEGER NOT NULL DEFAULT 0,
    starts_at INTEGER,
    expires_at INTEGER,
    active INTEGER NOT NULL DEFAULT 1,
    created_by INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS promo_redemptions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    promo_id INTEGER NOT NULL REFERENCES promo_codes(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    coins INTEGER NOT NULL DEFAULT 0,
    gems INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    applied_at INTEGER,
    UNIQUE (promo_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS loyalty_unlocks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    milestone_key TEXT NOT NULL,
    unlocked_at INTEGER NOT NULL,
    UNIQUE (user_id, milestone_key)
  );
  CREATE TABLE IF NOT EXISTS activity_days (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    day TEXT NOT NULL,
    first_seen_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, day)
  );
  CREATE TABLE IF NOT EXISTS app_meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_promo_redemptions_user ON promo_redemptions(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_activity_days_day ON activity_days(day);
  CREATE INDEX IF NOT EXISTS idx_loyalty_unlocks_user ON loyalty_unlocks(user_id);
  `,
  // Fase 10: universo persistente do servidor (mundo global compartilhado).
  // Migração apenas ADITIVA: tabelas novas, nada apagado; o rollback é
  // voltar o código anterior (as tabelas novas são ignoradas). O estado do
  // mundo vive em world_state (id=1, JSON + revision otimista); o histórico
  // só nasce da simulação (world_history); preparo/contribuições por jogador
  // em world_player/world_contributions (depois de users no backup).
  `
  CREATE TABLE IF NOT EXISTS world_state (
    id INTEGER PRIMARY KEY,
    revision INTEGER NOT NULL DEFAULT 1,
    epoch_at INTEGER NOT NULL,
    sim_at INTEGER NOT NULL,
    paused INTEGER NOT NULL DEFAULT 0,
    state_json TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS world_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    revision INTEGER NOT NULL,
    world_day INTEGER NOT NULL,
    category TEXT NOT NULL,
    region TEXT,
    civ_id TEXT,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS world_player (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    last_revision INTEGER NOT NULL DEFAULT 0,
    preparedness INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS world_contributions (
    project_id TEXT NOT NULL,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL DEFAULT 0,
    claimed_at INTEGER,
    PRIMARY KEY (project_id, user_id)
  );
  CREATE INDEX IF NOT EXISTS idx_world_history_revision ON world_history(revision, id);
  CREATE INDEX IF NOT EXISTS idx_world_history_category ON world_history(category, id);
  `,
];

const ID_TABLES = new Set(['users', 'sync_log', 'events', 'news', 'friendships', 'reports',
  'gifts', 'tickets', 'ticket_messages', 'notifications', 'purchases', 'audit_log', 'suspicion_log',
  'alliances', 'alliance_requests', 'marketplace_offers', 'marketplace_tx', 'messages',
  'seasons', 'suggestions', 'city_revisions', 'ops_alerts', 'punishments',
  'experiments', 'backups_log', 'promo_codes', 'promo_redemptions', 'loyalty_unlocks',
  'world_state', 'world_history']);

export function toPostgresSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

export function schemaFor(dialect) {
  return MIGRATIONS.map((sql) => {
    if (dialect !== 'postgres') return sql;
    return sql
      .replace(/INTEGER PRIMARY KEY AUTOINCREMENT/g, 'BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY')
      .replace(/\bINTEGER\b/g, 'BIGINT')
      .replace(/INSERT OR IGNORE/g, 'INSERT');
  });
}

function adaptSqlForPostgres(sql) {
  let out = sql.replace(/INSERT OR IGNORE INTO/g, 'INSERT INTO');
  if (/^\s*INSERT INTO/i.test(out) && /INSERT OR IGNORE/i.test(sql) && !/ON CONFLICT/i.test(out)) {
    out += ' ON CONFLICT DO NOTHING';
  }
  const insertMatch = out.match(/^\s*INSERT INTO\s+(\w+)/i);
  if (insertMatch && ID_TABLES.has(insertMatch[1]) && !/RETURNING/i.test(out) && !/ON CONFLICT DO NOTHING/i.test(out)) {
    out += ' RETURNING id';
  }
  return toPostgresSql(out);
}

class SqliteDb {
  constructor(path) {
    if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
    this.raw = new DatabaseSync(path);
    this.raw.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
    this.dialect = 'sqlite';
  }
  async exec(sql) { this.raw.exec(sql); }
  async get(sql, params = []) { return this.raw.prepare(sql).get(...params) || null; }
  async all(sql, params = []) { return this.raw.prepare(sql).all(...params); }
  async run(sql, params = []) {
    const info = this.raw.prepare(sql).run(...params);
    return { lastInsertRowid: Number(info.lastInsertRowid), changes: Number(info.changes) };
  }
  async transaction(fn) {
    this.raw.exec('BEGIN');
    try { const result = await fn(); this.raw.exec('COMMIT'); return result; }
    catch (e) { this.raw.exec('ROLLBACK'); throw e; }
  }
  async close() { this.raw.close(); }
}

class PostgresDb {
  constructor(pool) {
    this.pool = pool;
    this.dialect = 'postgres';
    this.txClient = null;
    this.txQueue = Promise.resolve();
  }
  runner() { return this.txClient || this.pool; }
  async exec(sql) { await this.runner().query(sql); }
  async get(sql, params = []) {
    const res = await this.runner().query(adaptSqlForPostgres(sql), params);
    return res.rows[0] || null;
  }
  async all(sql, params = []) {
    const res = await this.runner().query(adaptSqlForPostgres(sql), params);
    return res.rows;
  }
  async run(sql, params = []) {
    const res = await this.runner().query(adaptSqlForPostgres(sql), params);
    const id = res.rows && res.rows[0] && res.rows[0].id;
    return { lastInsertRowid: id === undefined ? 0 : Number(id), changes: res.rowCount || 0 };
  }
  async transaction(fn) {
    // Serializa transações (beta em instância única) para o cliente da
    // transação ser o mesmo usado pelas consultas internas.
    let release;
    const previous = this.txQueue;
    this.txQueue = new Promise((resolve) => { release = resolve; });
    await previous;
    const client = await this.pool.connect();
    this.txClient = client;
    try {
      await client.query('BEGIN');
      const result = await fn();
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      this.txClient = null;
      client.release();
      release();
    }
  }
  async close() { await this.pool.end(); }
}

export async function openDb(options = {}) {
  const databaseUrl = options.databaseUrl ?? process.env.DATABASE_URL ?? '';
  let db;
  if (options.pgPool) {
    db = new PostgresDb(options.pgPool);
  } else if (databaseUrl) {
    let pg;
    try {
      pg = await import('pg');
    } catch {
      throw new Error('DATABASE_URL definido, mas a dependência `pg` não está instalada. Rode: npm install');
    }
    // BIGINT (timestamps em ms, contagens) volta como número, não string.
    pg.default.types.setTypeParser(20, (v) => parseInt(v, 10));
    const isLocal = /localhost|127\.0\.0\.1/.test(databaseUrl);
    const pool = new pg.default.Pool({
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: Number(process.env.PG_POOL_MAX || 5),
    });
    db = new PostgresDb(pool);
  } else {
    db = new SqliteDb(options.dbPath || process.env.DB_PATH || 'server/data/city-empire.db');
  }
  await migrate(db);
  return db;
}

async function migrate(db) {
  const intType = db.dialect === 'postgres' ? 'BIGINT' : 'INTEGER';
  await db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (version ${intType} PRIMARY KEY, applied_at ${intType} NOT NULL)`);
  const applied = new Set((await db.all('SELECT version FROM schema_migrations')).map((r) => Number(r.version)));
  const migrations = schemaFor(db.dialect);
  for (let i = 0; i < migrations.length; i++) {
    const version = i + 1;
    if (applied.has(version)) continue;
    await db.transaction(async () => {
      await db.exec(migrations[i]);
      await db.run('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)', [version, Date.now()]);
    });
  }
}

export async function audit(db, actorId, action, detail, now = Date.now()) {
  try {
    await db.run('INSERT INTO audit_log (actor_id, action, detail, created_at) VALUES (?, ?, ?, ?)',
      [actorId ?? null, action, detail ? String(detail).slice(0, 500) : null, now]);
  } catch { /* auditoria nunca derruba a requisição */ }
}

export async function notify(db, userId, kind, title, body, now = Date.now()) {
  const prefCol = { construction: 'construction', production: 'production', event: 'events', reward: 'rewards', news: 'news' }[kind];
  if (prefCol) {
    const prefs = await db.get('SELECT * FROM notif_prefs WHERE user_id = ?', [userId]);
    if (prefs && Number(prefs[prefCol]) === 0) return false;
  }
  await db.run('INSERT INTO notifications (user_id, kind, title, body, created_at) VALUES (?, ?, ?, ?, ?)',
    [userId, kind, String(title).slice(0, 160), String(body || '').slice(0, 500), now]);
  return true;
}
