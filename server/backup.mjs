// City Empire — backup e recuperação (Fase 6)
// Backup LÓGICO em JSON (todas as tabelas), idêntico para SQLite local e
// Postgres/Neon: exporta, verifica integridade (checksum SHA-256 + contagens)
// e restaura em transação. Em produção, combine com o backup/branch do Neon
// e/ou pg_dump (ver docs/RECUPERACAO.md) — este arquivo é a cópia portátil
// que também serve para sair de um provedor para outro.
// ATENÇÃO: o backup contém dados de jogadores (hashes de senha, saves).
// Trate como segredo: nunca commite, nunca publique (backups/ está no
// .gitignore) e guarde cópia fora do servidor.
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync, renameSync, readdirSync, unlinkSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// Ordem pai → filho (inserção). A remoção usa a ordem inversa.
export const BACKUP_TABLES = [
  'schema_migrations', 'users', 'sessions', 'cities', 'city_revisions',
  'sync_log', 'idempotency', 'events', 'event_progress', 'news',
  'friendships', 'blocks', 'reports', 'gifts', 'tickets', 'ticket_messages',
  'notifications', 'notif_prefs', 'purchases', 'audit_log', 'suspicion_log',
  'alliances', 'alliance_members', 'alliance_requests', 'marketplace_offers',
  'marketplace_tx', 'messages', 'seasons', 'league_entries', 'diplomacy',
  'suggestions', 'suggestion_votes', 'ops_alerts', 'punishments',
  'satisfaction', 'experiments', 'experiment_assignments', 'backups_log',
  // Fase 7 (promo depois de users; resgates depois do código e do usuário)
  'app_meta', 'promo_codes', 'promo_redemptions', 'loyalty_unlocks',
  'activity_days',
  // Fase 10 (universo persistente; jogador/contribuições depois de users)
  'world_state', 'world_history', 'world_player', 'world_contributions',
  // Fase 11 (sociedade global; pais antes dos filhos)
  'soc_settings', 'soc_profiles', 'soc_orgs', 'soc_org_members',
  'soc_org_requests', 'soc_org_history', 'soc_proposals', 'soc_votes',
  'soc_projects', 'soc_project_contributions', 'soc_contracts',
  'soc_investments', 'soc_market_orders', 'soc_counteroffers', 'soc_market_tx',
  'soc_disputes', 'soc_ratings', 'soc_reputation_events', 'soc_rep_contests',
  'soc_treaties', 'soc_competitions', 'soc_competition_entries',
  'soc_channels', 'soc_channel_members', 'soc_channel_messages',
  'soc_global_events', 'soc_global_event_contributions', 'soc_mentorships',
  'soc_fraud_flags', 'soc_transfer_log',
  // Fase 12 (geopolítica; pais antes dos filhos: resoluções antes dos
  // votos, crises antes da ajuda registrada)
  'geo_settings', 'geo_profiles', 'geo_territory_claims', 'geo_disputes',
  'geo_conflicts', 'geo_pacts', 'geo_resolutions', 'geo_resolution_votes',
  'geo_crises', 'geo_aid', 'geo_history', 'geo_appeals',
  // Fase 13 (cooperação espacial; projetos antes das contribuições)
  'space_settings', 'space_profiles', 'space_projects',
  'space_contributions', 'space_agreements', 'space_trades', 'space_history',
  // Fase 14 (cooperação cósmica; projetos antes das contribuições,
  // resoluções antes dos votos)
  'cosmos_settings', 'cosmos_profiles', 'cosmos_projects',
  'cosmos_contributions', 'cosmos_agreements', 'cosmos_resolutions',
  'cosmos_votes', 'cosmos_history',
  // Fase 15 (civilizações autônomas; projetos antes das contribuições)
  'civ_settings', 'civ_profiles', 'civ_player_relations', 'civ_proposals',
  'civ_joint_projects', 'civ_joint_contributions', 'civ_history',
  // Fase 16 (ecossistemas; projetos antes das contribuições)
  'eco_settings', 'eco_profiles', 'eco_projects', 'eco_contributions',
  'eco_protected_areas', 'eco_history',
  // Fase 17 (desenvolvimento humano; projetos antes das contribuições)
  'hum_settings', 'hum_profiles', 'hum_projects', 'hum_contributions',
  'hum_history',
  // Fase 18 (tecnologias do futuro; projetos antes das contribuições)
  'fut_settings', 'fut_profiles', 'fut_projects', 'fut_contributions',
  'fut_history',
  // Fase 19 (universo vivo; programas antes das contribuições)
  'uni_settings', 'uni_profiles', 'uni_memberships', 'uni_programs',
  'uni_contributions', 'uni_votes', 'uni_history',
  // Fase 20 (expansão cósmica; reivindicações antes das contribuições)
  'exp_settings', 'exp_profiles', 'exp_charts', 'exp_claims',
  'exp_contributions', 'exp_history',
  // Fase 21 (pós-planetária; projetos antes das contribuições)
  'pp_settings', 'pp_profiles', 'pp_projects', 'pp_contributions',
  'pp_history',
  // Fase 22 (megaconstruções; projetos antes das contribuições)
  'mega22_settings', 'mega22_profiles', 'mega22_projects',
  'mega22_contributions', 'mega22_history',
  // Fase 23 (fenômenos/ciência; projetos antes das contribuições)
  'phen23_settings', 'phen23_profiles', 'phen23_projects',
  'phen23_contributions', 'phen23_history',
  // Fase 24 (governança cósmica; pais antes dos filhos)
  'gov24_settings', 'gov24_profiles', 'gov24_orgs', 'gov24_members',
  'gov24_proposals', 'gov24_votes', 'gov24_laws', 'gov24_ledger',
  'gov24_projects', 'gov24_contributions', 'gov24_agreements',
  'gov24_flags', 'gov24_history',
  // Fase 25 (regiões/redes; projetos antes das contribuições)
  'reg25_settings', 'reg25_profiles', 'reg25_projects',
  'reg25_contributions', 'reg25_trade_offers', 'reg25_history',
  // Fase 26 (tempo universal; projetos antes das contribuições)
  'deep26_settings', 'deep26_profiles', 'deep26_projects',
  'deep26_contributions', 'deep26_history',
  // Fase 27 (autonomia total; projetos antes das contribuições)
  'auto27_settings', 'auto27_profiles', 'auto27_projects',
  'auto27_contributions', 'auto27_history',
  'uni28_settings', 'uni28_profiles', 'uni28_projects',
  'uni28_contributions', 'uni28_history',
  // Fase 29 (diagnóstico interno admin)
  'diag29_runs',
];

function checksumOf(tables) {
  return createHash('sha256').update(JSON.stringify(tables)).digest('hex');
}

export async function exportBackup(db, now = Date.now()) {
  const tables = {};
  const counts = {};
  for (const table of BACKUP_TABLES) {
    let rows = [];
    try { rows = await db.all(`SELECT * FROM ${table}`); }
    catch { rows = []; } // tabela de migração futura ainda inexistente
    tables[table] = rows;
    counts[table] = rows.length;
  }
  const schemaRow = tables.schema_migrations.length
    ? Math.max(...tables.schema_migrations.map((r) => Number(r.version))) : 0;
  return {
    format: 'city-empire-backup',
    formatVersion: 1,
    createdAt: now,
    dialect: db.dialect,
    schemaVersion: schemaRow,
    counts,
    checksum: checksumOf(tables),
    tables,
  };
}

export function verifyBackup(backup) {
  const problems = [];
  if (!backup || backup.format !== 'city-empire-backup') problems.push('formato desconhecido');
  if (!backup || typeof backup.tables !== 'object' || backup.tables === null) {
    problems.push('tabelas ausentes');
    return { ok: false, problems };
  }
  if (checksumOf(backup.tables) !== backup.checksum) problems.push('checksum não confere (arquivo corrompido ou alterado)');
  for (const [table, rows] of Object.entries(backup.tables)) {
    if (!Array.isArray(rows)) { problems.push(`tabela ${table} inválida`); continue; }
    if (backup.counts && backup.counts[table] !== rows.length) {
      problems.push(`contagem da tabela ${table} não confere`);
    }
  }
  return { ok: problems.length === 0, problems };
}

export async function writeBackup(db, dir, { retention = 14, now = Date.now() } = {}) {
  mkdirSync(dir, { recursive: true });
  const backup = await exportBackup(db, now);
  const stamp = new Date(now).toISOString().replace(/[:.]/g, '-');
  const fileName = `city-empire-backup-${stamp}.json`;
  const finalPath = join(dir, fileName);
  const tmpPath = `${finalPath}.tmp`;
  const payload = JSON.stringify(backup);
  writeFileSync(tmpPath, payload);
  renameSync(tmpPath, finalPath); // escrita atômica: nunca sobra arquivo parcial
  // Rotação: mantém os `retention` backups mais recentes.
  const files = readdirSync(dir)
    .filter((f) => f.startsWith('city-empire-backup-') && f.endsWith('.json'))
    .sort();
  const removed = [];
  while (files.length > Math.max(1, retention)) {
    const old = files.shift();
    try { unlinkSync(join(dir, old)); removed.push(old); } catch { /* já sumiu */ }
  }
  return {
    fileName, path: finalPath, checksum: backup.checksum,
    sizeBytes: Buffer.byteLength(payload), counts: backup.counts,
    schemaVersion: backup.schemaVersion, createdAt: now, removed,
  };
}

export function readBackupFile(path) {
  const raw = readFileSync(path, 'utf8');
  return JSON.parse(raw);
}

export function listBackups(dir) {
  try {
    return readdirSync(dir)
      .filter((f) => f.startsWith('city-empire-backup-') && f.endsWith('.json'))
      .sort().reverse()
      .map((f) => {
        const st = statSync(join(dir, f));
        return { fileName: f, sizeBytes: st.size, modifiedAt: st.mtimeMs };
      });
  } catch {
    return [];
  }
}

// Restauração completa em UMA transação: ou volta tudo, ou nada muda.
// Exige verificação de integridade antes (checksum + contagens).
export async function restoreBackup(db, backup) {
  const check = verifyBackup(backup);
  if (!check.ok) {
    const err = new Error(`Backup inválido: ${check.problems.join('; ')}`);
    err.status = 422;
    throw err;
  }
  await db.transaction(async () => {
    for (const table of [...BACKUP_TABLES].reverse()) {
      try { await db.run(`DELETE FROM ${table}`); } catch { /* tabela inexistente */ }
    }
    for (const table of BACKUP_TABLES) {
      const rows = backup.tables[table] || [];
      for (const row of rows) {
        const cols = Object.keys(row);
        if (!cols.length) continue;
        const placeholders = cols.map(() => '?').join(', ');
        // Postgres: ids são GENERATED ALWAYS — restaurar exige OVERRIDING.
        const overriding = db.dialect === 'postgres' && cols.includes('id')
          ? ' OVERRIDING SYSTEM VALUE' : '';
        await db.run(
          `INSERT INTO ${table} (${cols.join(', ')})${overriding} VALUES (${placeholders})`,
          cols.map((c) => row[c]));
      }
      if (db.dialect === 'postgres' && rows.length && 'id' in (rows[0] || {})) {
        try {
          await db.run(
            `SELECT setval(pg_get_serial_sequence('${table}', 'id'), COALESCE((SELECT MAX(id) FROM ${table}), 1))`);
        } catch { /* sequência ajustada no próximo insert, se o motor permitir */ }
      }
    }
  });
  return { ok: true, counts: backup.counts, schemaVersion: backup.schemaVersion };
}
