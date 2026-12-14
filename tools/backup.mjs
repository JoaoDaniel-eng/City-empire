#!/usr/bin/env node
// City Empire — backup/restauração do banco (Fase 6)
// Uso:
//   npm run backup                      cria backup em BACKUP_DIR (ou server/data/backups)
//   npm run backup -- --verify <arq>    verifica integridade sem restaurar
//   npm run restore -- <arq>            restaura (exige CONFIRM_RESTORE=RESTAURAR)
// O backup contém dados de jogadores: trate como segredo, nunca commite.
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openDb } from '../server/db.mjs';
import { writeBackup, readBackupFile, verifyBackup, restoreBackup } from '../server/backup.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const backupDir = process.env.BACKUP_DIR || join(root, 'server', 'data', 'backups');

if (args[0] === '--verify') {
  if (!args[1]) { console.error('Informe o arquivo: npm run backup -- --verify <arquivo.json>'); process.exit(2); }
  const backup = readBackupFile(args[1]);
  const check = verifyBackup(backup);
  console.log(JSON.stringify({ file: args[1], ok: check.ok, problems: check.problems,
    createdAt: backup.createdAt, schemaVersion: backup.schemaVersion, counts: backup.counts }, null, 2));
  process.exit(check.ok ? 0 : 1);
}

if (args[0] === '--restore') {
  if (!args[1]) { console.error('Informe o arquivo: npm run restore -- <arquivo.json>'); process.exit(2); }
  if (process.env.CONFIRM_RESTORE !== 'RESTAURAR') {
    console.error('Restauração é destrutiva: rode com CONFIRM_RESTORE=RESTAURAR para confirmar.');
    console.error('Antes, faça um backup do estado atual: npm run backup');
    process.exit(2);
  }
  const backup = readBackupFile(args[1]);
  const db = await openDb({ dbPath: process.env.DB_PATH || join(root, 'server', 'data', 'city-empire.db') });
  try {
    const result = await restoreBackup(db, backup);
    console.log(JSON.stringify({ restored: true, file: args[1], ...result }, null, 2));
  } finally { await db.close(); }
  process.exit(0);
}

const db = await openDb({ dbPath: process.env.DB_PATH || join(root, 'server', 'data', 'city-empire.db') });
try {
  const meta = await writeBackup(db, backupDir, {
    retention: Number(process.env.BACKUP_RETENTION || 14),
  });
  console.log(JSON.stringify({ backup: meta.fileName, dir: backupDir,
    checksum: meta.checksum, sizeBytes: meta.sizeBytes, counts: meta.counts }, null, 2));
} finally { await db.close(); }
