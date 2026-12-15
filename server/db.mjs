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

export const SCHEMA_VERSION = 25;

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
  // Fase 11: sociedade global (perfil, organizações, governança, contratos,
  // marketplace internacional, diplomacia entre jogadores, projetos,
  // competições, reputação, canais, eventos globais, mentoria, antifraude).
  // Migração apenas ADITIVA: tabelas soc_* novas, nada apagado nem alterado;
  // alianças/marketplace legados intactos. Rollback = código anterior.
  // Referências a usuários em registros econômicos/históricos são INTEGER
  // simples (sem FK) para o histórico da contraparte sobreviver à exclusão
  // de uma conta; dados pessoais puros usam ON DELETE CASCADE.
  `
  CREATE TABLE IF NOT EXISTS soc_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    avatar_emoji TEXT NOT NULL DEFAULT '🏙️',
    avatar_color TEXT NOT NULL DEFAULT '#3b82f6',
    title TEXT NOT NULL DEFAULT '',
    bio TEXT NOT NULL DEFAULT '',
    region TEXT NOT NULL DEFAULT '',
    specialization TEXT NOT NULL DEFAULT '',
    privacy_json TEXT NOT NULL DEFAULT '{}',
    mentor_opt_in INTEGER NOT NULL DEFAULT 0,
    tutorial_json TEXT NOT NULL DEFAULT '{}',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_orgs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    type TEXT NOT NULL DEFAULT 'economica',
    symbol TEXT NOT NULL DEFAULT '🌐',
    color TEXT NOT NULL DEFAULT '#3b82f6',
    description TEXT NOT NULL DEFAULT '',
    objectives TEXT NOT NULL DEFAULT '',
    rules TEXT NOT NULL DEFAULT '',
    visibility TEXT NOT NULL DEFAULT 'request',
    status TEXT NOT NULL DEFAULT 'active',
    score INTEGER NOT NULL DEFAULT 0,
    created_by INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_org_members (
    org_id INTEGER NOT NULL REFERENCES soc_orgs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (org_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS soc_org_requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES soc_orgs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL DEFAULT 'request',
    invited_by INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL,
    UNIQUE (org_id, user_id, kind)
  );
  CREATE TABLE IF NOT EXISTS soc_org_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL,
    actor_id INTEGER,
    action TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES soc_orgs(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL,
    kind TEXT NOT NULL DEFAULT 'prioridade',
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    payload_json TEXT NOT NULL DEFAULT '{}',
    quorum_pct INTEGER NOT NULL DEFAULT 50,
    ends_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    result_json TEXT,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_votes (
    proposal_id INTEGER NOT NULL REFERENCES soc_proposals(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (proposal_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS soc_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_type TEXT NOT NULL DEFAULT 'player',
    owner_id INTEGER,
    org_id INTEGER,
    kind TEXT NOT NULL DEFAULT 'infraestrutura',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    goal_coins INTEGER NOT NULL DEFAULT 0,
    goal_resource TEXT,
    goal_qty INTEGER NOT NULL DEFAULT 0,
    raised_coins INTEGER NOT NULL DEFAULT 0,
    raised_qty INTEGER NOT NULL DEFAULT 0,
    stages INTEGER NOT NULL DEFAULT 3,
    status TEXT NOT NULL DEFAULT 'open',
    reward_title TEXT NOT NULL DEFAULT '',
    refund_rule TEXT NOT NULL DEFAULT 'reembolso_integral',
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    created_by INTEGER,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_project_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES soc_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    resource TEXT,
    qty INTEGER NOT NULL DEFAULT 0,
    counted_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    idempotency_key TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, idempotency_key)
  );
  CREATE TABLE IF NOT EXISTS soc_contracts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposer_id INTEGER NOT NULL,
    counterparty_id INTEGER NOT NULL,
    resource TEXT NOT NULL,
    qty INTEGER NOT NULL,
    total_price INTEGER NOT NULL,
    stages INTEGER NOT NULL DEFAULT 1,
    delivered_qty INTEGER NOT NULL DEFAULT 0,
    escrow_coins INTEGER NOT NULL DEFAULT 0,
    penalty_pct INTEGER NOT NULL DEFAULT 10,
    deadline_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'proposed',
    break_reason TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_investments (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    investor_id INTEGER NOT NULL,
    investee_id INTEGER NOT NULL,
    amount INTEGER NOT NULL,
    term_days INTEGER NOT NULL DEFAULT 7,
    status TEXT NOT NULL DEFAULT 'proposed',
    baseline_economy INTEGER,
    payout INTEGER,
    created_at INTEGER NOT NULL,
    matures_at INTEGER,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_market_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    side TEXT NOT NULL,
    resource TEXT NOT NULL,
    qty INTEGER NOT NULL,
    remaining_qty INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    escrow_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    expires_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_counteroffers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES soc_market_orders(id) ON DELETE CASCADE,
    from_id INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    qty INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_market_tx (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER,
    seller_id INTEGER NOT NULL,
    buyer_id INTEGER NOT NULL,
    resource TEXT NOT NULL,
    qty INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    total INTEGER NOT NULL,
    tax INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'completed',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_disputes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tx_id INTEGER NOT NULL,
    opener_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    evidence TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',
    resolution TEXT,
    resolved_by INTEGER,
    created_at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_ratings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    tx_id INTEGER NOT NULL,
    rater_id INTEGER NOT NULL,
    rated_id INTEGER NOT NULL,
    stars INTEGER NOT NULL,
    comment TEXT NOT NULL DEFAULT '',
    weight REAL NOT NULL DEFAULT 1,
    created_at INTEGER NOT NULL,
    UNIQUE (tx_id, rater_id)
  );
  CREATE TABLE IF NOT EXISTS soc_reputation_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    delta REAL NOT NULL,
    reason TEXT NOT NULL,
    source_type TEXT NOT NULL DEFAULT 'sistema',
    source_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_rep_contests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    event_id INTEGER NOT NULL,
    reason TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    resolution TEXT,
    decided_by INTEGER,
    created_at INTEGER NOT NULL,
    decided_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_treaties (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposer_id INTEGER NOT NULL,
    counterparty_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    conditions_json TEXT NOT NULL DEFAULT '{}',
    duration_days INTEGER NOT NULL DEFAULT 30,
    status TEXT NOT NULL DEFAULT 'proposed',
    parent_id INTEGER,
    starts_at INTEGER,
    ends_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_competitions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    reward_title TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_competition_entries (
    competition_id INTEGER NOT NULL REFERENCES soc_competitions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    baseline_json TEXT NOT NULL DEFAULT '{}',
    raw_score REAL NOT NULL DEFAULT 0,
    score REAL NOT NULL DEFAULT 0,
    claimed_at INTEGER,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (competition_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS soc_channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL DEFAULT 'grupo',
    org_id INTEGER,
    name TEXT NOT NULL DEFAULT '',
    created_by INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_channel_members (
    channel_id INTEGER NOT NULL REFERENCES soc_channels(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role TEXT NOT NULL DEFAULT 'member',
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (channel_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS soc_channel_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    channel_id INTEGER NOT NULL REFERENCES soc_channels(id) ON DELETE CASCADE,
    sender_id INTEGER NOT NULL,
    body TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'message',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS soc_global_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    goal_coins INTEGER NOT NULL DEFAULT 0,
    raised_coins INTEGER NOT NULL DEFAULT 0,
    goal_contributors INTEGER NOT NULL DEFAULT 0,
    contributors INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    effect_json TEXT NOT NULL DEFAULT '{}',
    starts_at INTEGER NOT NULL,
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_global_event_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL REFERENCES soc_global_events(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, idempotency_key)
  );
  CREATE TABLE IF NOT EXISTS soc_mentorships (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    mentor_id INTEGER NOT NULL,
    mentee_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'requested',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (mentor_id, mentee_id)
  );
  CREATE TABLE IF NOT EXISTS soc_fraud_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER,
    kind TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    severity TEXT NOT NULL DEFAULT 'media',
    status TEXT NOT NULL DEFAULT 'open',
    created_at INTEGER NOT NULL,
    reviewed_by INTEGER,
    reviewed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS soc_transfer_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    counterparty_id INTEGER,
    kind TEXT NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_soc_org_members_user ON soc_org_members(user_id);
  CREATE INDEX IF NOT EXISTS idx_soc_org_history_org ON soc_org_history(org_id, id);
  CREATE INDEX IF NOT EXISTS idx_soc_proposals_org ON soc_proposals(org_id, status);
  CREATE INDEX IF NOT EXISTS idx_soc_projects_status ON soc_projects(status, ends_at);
  CREATE INDEX IF NOT EXISTS idx_soc_proj_contrib_project ON soc_project_contributions(project_id, status);
  CREATE INDEX IF NOT EXISTS idx_soc_contracts_parties ON soc_contracts(proposer_id, counterparty_id, status);
  CREATE INDEX IF NOT EXISTS idx_soc_orders_open ON soc_market_orders(status, side, resource);
  CREATE INDEX IF NOT EXISTS idx_soc_market_tx_parties ON soc_market_tx(seller_id, buyer_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_soc_rep_events_user ON soc_reputation_events(user_id, id);
  CREATE INDEX IF NOT EXISTS idx_soc_treaties_parties ON soc_treaties(proposer_id, counterparty_id, status);
  CREATE INDEX IF NOT EXISTS idx_soc_channel_msgs ON soc_channel_messages(channel_id, id);
  CREATE INDEX IF NOT EXISTS idx_soc_transfer_user_day ON soc_transfer_log(user_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_soc_fraud_flags_status ON soc_fraud_flags(status, id);
  `,
  // Fase 12: geopolítica (territórios fictícios, disputas diplomáticas,
  // conflitos abstratos de gestão, pactos, assembleia, crises e ajuda).
  // Migração apenas ADITIVA: tabelas geo_* novas, nada apagado nem
  // alterado; rollback = código anterior (tabelas novas são ignoradas).
  // Referências a usuários em registros históricos/econômicos são INTEGER
  // simples (sem FK) p/ o histórico da contraparte sobreviver à exclusão
  // de uma conta; perfil e votos (dados pessoais) usam ON DELETE CASCADE.
  // claimant_id/target_id/counterparty_id/recipient_id são TEXT porque
  // guardam id de jogador (número como texto) ou id de civilização
  // simulada (slug do mundo vivo).
  `
  CREATE TABLE IF NOT EXISTS geo_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS geo_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    foreign_policy TEXT NOT NULL DEFAULT 'neutra',
    policy_changed_at INTEGER,
    defense_level REAL NOT NULL DEFAULT 0,
    security_level REAL NOT NULL DEFAULT 0,
    tech_points REAL NOT NULL DEFAULT 0,
    patents_json TEXT NOT NULL DEFAULT '[]',
    influence_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS geo_territory_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    territory_id TEXT NOT NULL,
    claimant_type TEXT NOT NULL,               -- civ | player
    claimant_id TEXT NOT NULL,
    share_pct REAL NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (territory_id, claimant_type, claimant_id)
  );
  CREATE TABLE IF NOT EXISTS geo_disputes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    territory_id TEXT NOT NULL,
    claimant_id INTEGER NOT NULL,
    respondent_type TEXT NOT NULL,             -- civ | player
    respondent_id TEXT NOT NULL,
    kind TEXT NOT NULL DEFAULT 'territorial',
    status TEXT NOT NULL DEFAULT 'open',       -- open|negociacao|mediacao|resolved|rejected|closed
    proposed_share REAL NOT NULL DEFAULT 0,
    mediation_share REAL,
    mediation_claimant_ok INTEGER NOT NULL DEFAULT 0,
    mediation_respondent_ok INTEGER NOT NULL DEFAULT 0,
    resolution TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS geo_conflicts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    initiator_id INTEGER NOT NULL,
    target_type TEXT NOT NULL,                 -- civ | player
    target_id TEXT NOT NULL,
    kind TEXT NOT NULL,                        -- tensao|embargo|sancao|bloqueio|pressao
    intensity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',     -- active|mediacao|negociacao|ceased|expired
    reason TEXT NOT NULL DEFAULT '',
    export_impact_pct REAL NOT NULL DEFAULT 0,
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    closed_at INTEGER,
    closed_by INTEGER
  );
  CREATE TABLE IF NOT EXISTS geo_pacts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposer_id INTEGER NOT NULL,
    counterparty_type TEXT NOT NULL,           -- civ | player
    counterparty_id TEXT NOT NULL,
    kind TEXT NOT NULL,                        -- defesa|comercio|ciencia|infraestrutura|ajuda|mediacao
    status TEXT NOT NULL DEFAULT 'pending',    -- pending|active|rejected|ended|expired
    duration_days INTEGER NOT NULL DEFAULT 30,
    starts_at INTEGER,
    ends_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS geo_resolutions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'paz',
    status TEXT NOT NULL DEFAULT 'open',       -- open|closed
    quorum_pct REAL NOT NULL DEFAULT 50,
    ends_at INTEGER NOT NULL,
    yes_weight REAL NOT NULL DEFAULT 0,
    no_weight REAL NOT NULL DEFAULT 0,
    civ_yes_weight REAL NOT NULL DEFAULT 0,
    civ_no_weight REAL NOT NULL DEFAULT 0,
    result TEXT,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS geo_resolution_votes (
    resolution_id INTEGER NOT NULL REFERENCES geo_resolutions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    vote TEXT NOT NULL,                        -- sim | nao
    weight REAL NOT NULL DEFAULT 0.25,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (resolution_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS geo_crises (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    region TEXT NOT NULL DEFAULT '',
    severity INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'open',       -- open|resolved|expired
    goal_coins INTEGER NOT NULL DEFAULT 0,
    raised_coins INTEGER NOT NULL DEFAULT 0,
    seed_key TEXT UNIQUE,
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    resolved_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS geo_aid (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    donor_id INTEGER NOT NULL,
    recipient_type TEXT NOT NULL,              -- player | civ | fundo | crise
    recipient_id TEXT,
    crisis_id INTEGER,
    coins INTEGER NOT NULL DEFAULT 0,
    resource TEXT,
    qty INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL,
    UNIQUE (donor_id, idempotency_key)
  );
  CREATE TABLE IF NOT EXISTS geo_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT NOT NULL DEFAULT '',
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS geo_appeals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    entity_id TEXT,
    reason TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'open',       -- open|accepted|rejected
    resolution TEXT,
    decided_by INTEGER,
    created_at INTEGER NOT NULL,
    decided_at INTEGER
  );
  CREATE INDEX IF NOT EXISTS idx_geo_claims_territory ON geo_territory_claims(territory_id);
  CREATE INDEX IF NOT EXISTS idx_geo_disputes_status ON geo_disputes(status, territory_id);
  CREATE INDEX IF NOT EXISTS idx_geo_conflicts_target ON geo_conflicts(target_type, target_id, status);
  CREATE INDEX IF NOT EXISTS idx_geo_conflicts_initiator ON geo_conflicts(initiator_id, status);
  CREATE INDEX IF NOT EXISTS idx_geo_pacts_parties ON geo_pacts(proposer_id, counterparty_type, counterparty_id, status);
  CREATE INDEX IF NOT EXISTS idx_geo_resolutions_status ON geo_resolutions(status, ends_at);
  CREATE INDEX IF NOT EXISTS idx_geo_crises_status ON geo_crises(status, ends_at);
  CREATE INDEX IF NOT EXISTS idx_geo_aid_donor ON geo_aid(donor_id, created_at);
  CREATE INDEX IF NOT EXISTS idx_geo_history_created ON geo_history(id);
  CREATE INDEX IF NOT EXISTS idx_geo_appeals_user ON geo_appeals(user_id, status);
  `,
  // Fase 13: cooperação espacial multiplayer (projetos conjuntos com
  // escrow, acordos, comércio espacial direto, prestígio). Migração apenas
  // ADITIVA: tabelas space_* novas, nada apagado nem alterado; rollback =
  // código anterior. Referências econômicas/históricas a usuários são
  // INTEGER simples (sem FK) p/ o histórico da contraparte sobreviver à
  // exclusão de conta; perfil (dado pessoal) usa ON DELETE CASCADE.
  // counterparty_id é TEXT (jogador como texto ou slug de civilização
  // simulada do mundo vivo).
  `
  CREATE TABLE IF NOT EXISTS space_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS space_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS space_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    destination TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS space_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES space_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    resource TEXT,
    qty INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS space_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposer_id INTEGER NOT NULL,
    counterparty_type TEXT NOT NULL,
    counterparty_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    destination TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    ends_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS space_trades (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL,
    buyer_id INTEGER,
    resource TEXT NOT NULL,
    qty INTEGER NOT NULL,
    price_coins INTEGER NOT NULL,
    fee_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS space_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_space_projects_status ON space_projects(status, destination);
  CREATE INDEX IF NOT EXISTS idx_space_projects_owner ON space_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_space_contributions_project ON space_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_space_agreements_parties ON space_agreements(proposer_id, counterparty_type, counterparty_id, status);
  CREATE INDEX IF NOT EXISTS idx_space_trades_status ON space_trades(status, seller_id);
  CREATE INDEX IF NOT EXISTS idx_space_history_created ON space_history(id);
  `,
  // Fase 14: cooperação cósmica multiplayer (projetos interestelares com
  // escrow, acordos/disputas abstratas, organização supraplanetária com
  // resoluções/votos, prestígio cósmico). Migração apenas ADITIVA:
  // tabelas cosmos_* novas, nada apagado nem alterado; rollback = código
  // anterior. Referências econômicas/históricas a usuários são INTEGER
  // simples (sem FK) p/ o histórico da contraparte sobreviver à exclusão
  // de conta; perfil (dado pessoal) usa ON DELETE CASCADE.
  // counterparty_id é TEXT (jogador como texto ou slug de civilização
  // simulada do mundo vivo).
  `
  CREATE TABLE IF NOT EXISTS cosmos_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmos_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmos_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    system TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS cosmos_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES cosmos_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmos_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    proposer_id INTEGER NOT NULL,
    counterparty_type TEXT NOT NULL,
    counterparty_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    system TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    ends_at INTEGER,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS cosmos_resolutions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    author_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    body TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'cooperacao',
    status TEXT NOT NULL DEFAULT 'open',
    quorum_pct REAL NOT NULL DEFAULT 50,
    ends_at INTEGER NOT NULL,
    yes_weight REAL NOT NULL DEFAULT 0,
    no_weight REAL NOT NULL DEFAULT 0,
    result TEXT,
    created_at INTEGER NOT NULL,
    closed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS cosmos_votes (
    resolution_id INTEGER NOT NULL REFERENCES cosmos_resolutions(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    vote TEXT NOT NULL,
    weight REAL NOT NULL DEFAULT 0.25,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (resolution_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS cosmos_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_cosmos_projects_status ON cosmos_projects(status, system);
  CREATE INDEX IF NOT EXISTS idx_cosmos_projects_owner ON cosmos_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_cosmos_contributions_project ON cosmos_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_cosmos_contributions_user ON cosmos_contributions(user_id);
  CREATE INDEX IF NOT EXISTS idx_cosmos_agreements_parties ON cosmos_agreements(proposer_id, counterparty_type, counterparty_id, status);
  CREATE INDEX IF NOT EXISTS idx_cosmos_resolutions_status ON cosmos_resolutions(status, ends_at);
  CREATE INDEX IF NOT EXISTS idx_cosmos_votes_resolution ON cosmos_votes(resolution_id);
  CREATE INDEX IF NOT EXISTS idx_cosmos_history_created ON cosmos_history(id);
  `,
  // Fase 15: civilizações autônomas (interação do jogador com as 6
  // civilizações simuladas do mundo vivo: relações, propostas avaliadas
  // por regras, projetos conjuntos com escrow dos dois lados, prestígio
  // diplomático). Migração apenas ADITIVA: tabelas civ_* novas; o estado
  // das civilizações continua no world_state (campos aditivos no JSON).
  // Referências históricas/econômicas a usuários são INTEGER simples
  // (sem FK); perfil usa ON DELETE CASCADE.
  `
  CREATE TABLE IF NOT EXISTS civ_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS civ_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS civ_player_relations (
    user_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    score REAL NOT NULL DEFAULT 0,
    treaties_json TEXT NOT NULL DEFAULT '[]',
    reputation REAL NOT NULL DEFAULT 50,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, civ_id)
  );
  CREATE TABLE IF NOT EXISTS civ_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    response TEXT,
    created_at INTEGER NOT NULL,
    decided_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS civ_joint_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    funded_civ INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS civ_joint_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES civ_joint_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS civ_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_civ_proposals_user ON civ_proposals(user_id, id);
  CREATE INDEX IF NOT EXISTS idx_civ_joint_owner ON civ_joint_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_civ_joint_contrib_project ON civ_joint_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_civ_history_created ON civ_history(id);
  `,
  // Fase 16: ecossistemas/biodiversidade (projetos de sustentabilidade
  // com escrow, áreas protegidas com limite econômico local declarado,
  // prestígio ambiental). Migração apenas ADITIVA: tabelas eco_* novas;
  // o estado dos ecossistemas vive no world_state (campos aditivos).
  `
  CREATE TABLE IF NOT EXISTS eco_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS eco_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS eco_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS eco_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES eco_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS eco_protected_areas (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    share REAL NOT NULL DEFAULT 0,
    econ_limit_pct REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'active',
    created_at INTEGER NOT NULL,
    removed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS eco_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_eco_projects_owner ON eco_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_eco_contributions_project ON eco_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_eco_protected_owner ON eco_protected_areas(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_eco_history_created ON eco_history(id);
  `,
  // Fase 17: sociedade avançada/cultura/desenvolvimento humano (projetos
  // sociais/culturais com escrow, prestígio social). Migração apenas
  // ADITIVA: tabelas hum_* novas; o estado social vive no world_state
  // (campos aditivos). Crenças fictícias não geram tabela nem privilégio.
  `
  CREATE TABLE IF NOT EXISTS hum_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS hum_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS hum_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS hum_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES hum_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS hum_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_hum_projects_owner ON hum_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_hum_contributions_project ON hum_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_hum_history_created ON hum_history(id);
  `,
  // Fase 18: tecnologias do futuro/transformação das civilizações
  // (projetos tecnológicos conjuntos com escrow, prestígio tecnológico).
  // Migração apenas ADITIVA: tabelas fut_* novas; o estado tecnológico
  // vive no world_state (campos aditivos).
  `
  CREATE TABLE IF NOT EXISTS fut_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fut_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fut_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    civ_id TEXT NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS fut_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES fut_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS fut_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_fut_projects_owner ON fut_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_fut_contributions_project ON fut_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_fut_history_created ON fut_history(id);
  `,
  // Fase 19: universo vivo/história/organizações globais (programas
  // coletivos com escrow, adesões, votação anti-manipulação com voto
  // único por resolução, prestígio e personalização local sem efeito no
  // mundo compartilhado). Migração apenas ADITIVA: tabelas uni_* novas; o
  // estado civilizacional vive no world_state (campo aditivo).
  `
  CREATE TABLE IF NOT EXISTS uni_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    settings_json TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni_memberships (
    user_id INTEGER NOT NULL,
    org_id TEXT NOT NULL,
    joined_at INTEGER NOT NULL,
    PRIMARY KEY (user_id, org_id)
  );
  CREATE TABLE IF NOT EXISTS uni_programs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    org_id TEXT NOT NULL,
    civ_id TEXT,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS uni_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    program_id INTEGER NOT NULL REFERENCES uni_programs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni_votes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    org_id TEXT NOT NULL,
    resolution_id TEXT NOT NULL,
    approve INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    UNIQUE (user_id, resolution_id)
  );
  CREATE TABLE IF NOT EXISTS uni_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_uni_programs_owner ON uni_programs(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_uni_contributions_program ON uni_contributions(program_id);
  CREATE INDEX IF NOT EXISTS idx_uni_votes_resolution ON uni_votes(resolution_id);
  CREATE INDEX IF NOT EXISTS idx_uni_history_created ON uni_history(id);
  `,
  // Fase 20: expansão cósmica integrada (cartografia com privacidade/
  // opt-in, competição regulada com escrow e fatias com teto, prestígio
  // não comprável). Migração apenas ADITIVA: tabelas exp_* novas; o
  // estado das regiões vive no world_state (campo aditivo).
  `
  CREATE TABLE IF NOT EXISTS exp_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS exp_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS exp_charts (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    region_id TEXT NOT NULL,
    knowledge INTEGER NOT NULL DEFAULT 0,
    shared INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    UNIQUE (user_id, region_id)
  );
  CREATE TABLE IF NOT EXISTS exp_claims (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    region_id TEXT NOT NULL,
    mode TEXT NOT NULL,
    rival TEXT NOT NULL,
    player_share INTEGER NOT NULL DEFAULT 50,
    rival_share INTEGER NOT NULL DEFAULT 50,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS exp_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    claim_id INTEGER NOT NULL REFERENCES exp_claims(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS exp_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_exp_claims_owner ON exp_claims(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_exp_claims_region ON exp_claims(region_id, status);
  CREATE INDEX IF NOT EXISTS idx_exp_contributions_claim ON exp_contributions(claim_id);
  CREATE INDEX IF NOT EXISTS idx_exp_charts_shared ON exp_charts(shared, region_id);
  CREATE INDEX IF NOT EXISTS idx_exp_history_created ON exp_history(id);
  `,
  // Fase 21: civilizações ultraavançadas/pós-planetárias (projetos
  // conjuntos com escrow, prestígio não comprável, ranking/estágio só
  // com opt-in). Migração apenas ADITIVA: tabelas pp_* novas; o estado
  // das civilizações simuladas vive no world_state (campo aditivo).
  `
  CREATE TABLE IF NOT EXISTS pp_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pp_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    declared_stage INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pp_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS pp_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES pp_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS pp_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_pp_projects_owner ON pp_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_pp_contributions_project ON pp_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_pp_history_created ON pp_history(id);
  `,
  // Fase 22: megaconstruções cósmicas/escala astronômica (construção
  // colaborativa com escrow, benefícios proporcionais, prestígio não
  // comprável, ranking opt-in). Migração apenas ADITIVA: tabelas
  // mega22_* novas; civilizações simuladas vivem no world_state.
  `
  CREATE TABLE IF NOT EXISTS mega22_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mega22_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    declared_stage INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mega22_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS mega22_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES mega22_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS mega22_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_mega22_projects_owner ON mega22_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_mega22_contributions_project ON mega22_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_mega22_history_created ON mega22_history(id);
  `,
  // Fase 23: fenômenos cósmicos/ciência avançada (ciência colaborativa
  // com escrow, divisão de resultados/IP, prestígio não comprável,
  // ranking opt-in). Migração apenas ADITIVA: tabelas phen23_* novas;
  // civilizações simuladas vivem no world_state.
  `
  CREATE TABLE IF NOT EXISTS phen23_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS phen23_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    declared_stage INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS phen23_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS phen23_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES phen23_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS phen23_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_phen23_projects_owner ON phen23_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_phen23_contributions_project ON phen23_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_phen23_history_created ON phen23_history(id);
  `,
  // Fase 24: governança cósmica/ordem universal (organizações
  // interestelares, assembleias com peso anti-manipulação, leis,
  // fundos com ledger, projetos em escrow, diplomacia, heurísticas
  // sem punição automática). Migração apenas ADITIVA: tabelas
  // gov24_* novas; civilizações simuladas vivem no world_state.
  `
  CREATE TABLE IF NOT EXISTS gov24_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    declared_stage INTEGER NOT NULL DEFAULT 0,
    declared_orgs INTEGER NOT NULL DEFAULT 0,
    declared_laws INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_orgs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    type TEXT NOT NULL,
    name TEXT NOT NULL,
    motto TEXT,
    quorum_pct INTEGER NOT NULL DEFAULT 50,
    approval_pct INTEGER NOT NULL DEFAULT 55,
    vote_days INTEGER NOT NULL DEFAULT 7,
    dues_day INTEGER NOT NULL DEFAULT 0,
    fund_balance INTEGER NOT NULL DEFAULT 0,
    authorized_budget INTEGER NOT NULL DEFAULT 0,
    leader_id INTEGER NOT NULL,
    leader_since INTEGER NOT NULL,
    leader_terms INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_members (
    org_id INTEGER NOT NULL REFERENCES gov24_orgs(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    role TEXT NOT NULL DEFAULT 'representante',
    representative TEXT,
    joined_at INTEGER NOT NULL,
    contributed INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (org_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS gov24_proposals (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES gov24_orgs(id) ON DELETE CASCADE,
    proposer_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    payload_json TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    result TEXT
  );
  CREATE TABLE IF NOT EXISTS gov24_votes (
    proposal_id INTEGER NOT NULL REFERENCES gov24_proposals(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    vote TEXT NOT NULL,
    weight INTEGER NOT NULL DEFAULT 0,
    flips INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    PRIMARY KEY (proposal_id, user_id)
  );
  CREATE TABLE IF NOT EXISTS gov24_laws (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES gov24_orgs(id) ON DELETE CASCADE,
    law_id TEXT NOT NULL,
    area TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'enacted',
    enacted_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES gov24_orgs(id) ON DELETE CASCADE,
    actor_id INTEGER,
    kind TEXT NOT NULL,
    amount INTEGER NOT NULL DEFAULT 0,
    balance_after INTEGER NOT NULL DEFAULT 0,
    note TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL REFERENCES gov24_orgs(id) ON DELETE CASCADE,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS gov24_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES gov24_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_agreements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    subtype TEXT NOT NULL,
    from_id INTEGER NOT NULL,
    to_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'proposed',
    payload_json TEXT,
    ends_at INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_flags (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    detail TEXT,
    status TEXT NOT NULL DEFAULT 'open',
    appeal TEXT,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS gov24_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_gov24_members_user ON gov24_members(user_id);
  CREATE INDEX IF NOT EXISTS idx_gov24_proposals_org ON gov24_proposals(org_id, status);
  CREATE INDEX IF NOT EXISTS idx_gov24_votes_proposal ON gov24_votes(proposal_id);
  CREATE INDEX IF NOT EXISTS idx_gov24_ledger_org ON gov24_ledger(org_id, id);
  CREATE INDEX IF NOT EXISTS idx_gov24_projects_org ON gov24_projects(org_id, status);
  CREATE INDEX IF NOT EXISTS idx_gov24_contributions_project ON gov24_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_gov24_agreements_parties ON gov24_agreements(from_id, to_id, status);
  CREATE INDEX IF NOT EXISTS idx_gov24_flags_user ON gov24_flags(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_gov24_history_created ON gov24_history(id);
  `,
  // Fase 25: camada regional/de rede (projetos de rede cooperativos
  // e comércio inter-regional entre jogadores com escrow).
  // Migração apenas ADITIVA: tabelas reg25_* novas; civilizações
  // simuladas vivem no world_state.
  `
  CREATE TABLE IF NOT EXISTS reg25_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reg25_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    share_opt_in INTEGER NOT NULL DEFAULT 0,
    declared_stage INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reg25_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    region_id TEXT NOT NULL DEFAULT 'origem',
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS reg25_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES reg25_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS reg25_trade_offers (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    seller_id INTEGER NOT NULL,
    buyer_id INTEGER,
    region_id TEXT NOT NULL DEFAULT 'origem',
    resource TEXT NOT NULL,
    qty INTEGER NOT NULL DEFAULT 0,
    price_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS reg25_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_reg25_projects_owner ON reg25_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_reg25_contributions_project ON reg25_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_reg25_trade_status ON reg25_trade_offers(status, id);
  CREATE INDEX IF NOT EXISTS idx_reg25_history_created ON reg25_history(id);
  `,
  // Fase 26: tempo universal (projetos cooperativos de arquivo/
  // observatório/adaptação com escrow). Migração apenas ADITIVA:
  // tabelas deep26_* novas; a camada temporal das civilizações
  // simuladas vive no world_state.
  `
  CREATE TABLE IF NOT EXISTS deep26_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS deep26_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS deep26_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS deep26_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES deep26_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS deep26_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_deep26_projects_owner ON deep26_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_deep26_contributions_project ON deep26_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_deep26_history_created ON deep26_history(id);
  `,
  // Fase 27: autonomia total do universo (projetos cooperativos de
  // observatório/conselho/mediação com escrow). Migração apenas
  // ADITIVA: tabelas auto27_* novas; os agentes das civilizações
  // simuladas vivem no world_state.
  `
  CREATE TABLE IF NOT EXISTS auto27_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auto27_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auto27_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS auto27_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES auto27_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS auto27_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_auto27_projects_owner ON auto27_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_auto27_contributions_project ON auto27_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_auto27_history_created ON auto27_history(id);
  `,
  // Fase 28: economia/sociedade/governança universal (projetos
  // cooperativos universais com escrow). Migração apenas ADITIVA:
  // tabelas uni28_* novas; a camada universal das civilizações
  // simuladas vive no world_state.
  `
  CREATE TABLE IF NOT EXISTS uni28_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni28_profiles (
    user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    prestige INTEGER NOT NULL DEFAULT 0,
    ranking_opt_in INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni28_projects (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    owner_id INTEGER NOT NULL,
    kind TEXT NOT NULL,
    title TEXT NOT NULL,
    goal_coins INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'open',
    ends_at INTEGER NOT NULL,
    created_at INTEGER NOT NULL,
    completed_at INTEGER
  );
  CREATE TABLE IF NOT EXISTS uni28_contributions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES uni28_projects(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL,
    coins INTEGER NOT NULL DEFAULT 0,
    idempotency_key TEXT,
    created_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS uni28_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category TEXT NOT NULL,
    title TEXT NOT NULL,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_uni28_projects_owner ON uni28_projects(owner_id, status);
  CREATE INDEX IF NOT EXISTS idx_uni28_contributions_project ON uni28_contributions(project_id);
  CREATE INDEX IF NOT EXISTS idx_uni28_history_created ON uni28_history(id);
  `,
  // Fase 29: consolidação/diagnóstico interno (somente admin).
  // Migração apenas ADITIVA: registro limitado de execuções de
  // diagnóstico; nenhum dado de jogador novo é coletado.
  `
  CREATE TABLE IF NOT EXISTS diag29_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    kind TEXT NOT NULL,
    ok INTEGER NOT NULL DEFAULT 1,
    detail TEXT,
    actor_id INTEGER,
    created_at INTEGER NOT NULL
  );
  CREATE INDEX IF NOT EXISTS idx_diag29_runs_created ON diag29_runs(id);
  `,
];

const ID_TABLES = new Set(['users', 'sync_log', 'events', 'news', 'friendships', 'reports',
  'gifts', 'tickets', 'ticket_messages', 'notifications', 'purchases', 'audit_log', 'suspicion_log',
  'alliances', 'alliance_requests', 'marketplace_offers', 'marketplace_tx', 'messages',
  'seasons', 'suggestions', 'city_revisions', 'ops_alerts', 'punishments',
  'experiments', 'backups_log', 'promo_codes', 'promo_redemptions', 'loyalty_unlocks',
  'world_state', 'world_history',
  // Fase 11 (sociedade): tabelas com id gerado pelo banco
  'soc_orgs', 'soc_org_requests', 'soc_org_history', 'soc_proposals',
  'soc_projects', 'soc_project_contributions', 'soc_contracts',
  'soc_investments', 'soc_market_orders', 'soc_counteroffers', 'soc_market_tx',
  'soc_disputes', 'soc_ratings', 'soc_reputation_events', 'soc_rep_contests',
  'soc_treaties', 'soc_competitions', 'soc_channels', 'soc_channel_messages',
  'soc_global_events', 'soc_global_event_contributions', 'soc_mentorships',
  'soc_fraud_flags', 'soc_transfer_log',
  // Fase 12 (geopolítica): tabelas com id gerado pelo banco
  'geo_territory_claims', 'geo_disputes', 'geo_conflicts', 'geo_pacts',
  'geo_resolutions', 'geo_crises', 'geo_aid', 'geo_history', 'geo_appeals',
  // Fase 13 (cooperação espacial): tabelas com id gerado pelo banco
  'space_projects', 'space_contributions', 'space_agreements',
  'space_trades', 'space_history',
  // Fase 14 (cooperação cósmica): tabelas com id gerado pelo banco
  'cosmos_projects', 'cosmos_contributions', 'cosmos_agreements',
  'cosmos_resolutions', 'cosmos_history',
  // Fase 15 (civilizações autônomas): tabelas com id gerado pelo banco
  'civ_proposals', 'civ_joint_projects', 'civ_joint_contributions',
  'civ_history',
  // Fase 16 (ecossistemas): tabelas com id gerado pelo banco
  'eco_projects', 'eco_contributions', 'eco_protected_areas',
  'eco_history',
  // Fase 17 (desenvolvimento humano): tabelas com id gerado pelo banco
  'hum_projects', 'hum_contributions', 'hum_history',
  // Fase 18 (tecnologias do futuro): tabelas com id gerado pelo banco
  'fut_projects', 'fut_contributions', 'fut_history',
  // Fase 19 (universo vivo): tabelas com id gerado pelo banco
  'uni_programs', 'uni_contributions', 'uni_votes', 'uni_history',
  // Fase 20 (expansão cósmica): tabelas com id gerado pelo banco
  'exp_charts', 'exp_claims', 'exp_contributions', 'exp_history',
  // Fase 21 (pós-planetária): tabelas com id gerado pelo banco
  'pp_projects', 'pp_contributions', 'pp_history',
  // Fase 22 (megaconstruções): tabelas com id gerado pelo banco
  'mega22_projects', 'mega22_contributions', 'mega22_history',
  // Fase 23 (fenômenos/ciência): tabelas com id gerado pelo banco
  'phen23_projects', 'phen23_contributions', 'phen23_history',
  // Fase 24 (governança cósmica): tabelas com id gerado pelo banco
  'gov24_orgs', 'gov24_proposals', 'gov24_laws', 'gov24_ledger',
  'gov24_projects', 'gov24_contributions', 'gov24_agreements',
  'gov24_flags', 'gov24_history',
  // Fase 25 (regiões/redes): tabelas com id gerado pelo banco
  'reg25_projects', 'reg25_contributions', 'reg25_trade_offers',
  'reg25_history',
  // Fase 26 (tempo universal): tabelas com id gerado pelo banco
  'deep26_projects', 'deep26_contributions', 'deep26_history',
  // Fase 27 (autonomia total): tabelas com id gerado pelo banco
  'auto27_projects', 'auto27_contributions', 'auto27_history',
  // Fase 28 (universal): tabelas com id gerado pelo banco
  'uni28_projects', 'uni28_contributions', 'uni28_history',
  // Fase 29 (diagnóstico interno)
  'diag29_runs']);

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
