// City Empire — Fase 29: diagnóstico interno (SOMENTE admin).
// Consolida sistemas/erros/desempenho/economia/inconsistências/eventos/
// save/IA/cenários a partir de dados reais do servidor. Nunca é exposto
// a jogadores: as rotas vivem sob /api/admin/* (403 para não-admin).
import { CON29_SYSTEMS, CON29_HONESTY } from '../src/core/consolidation29.js';
import { validateWorldState } from './world.mjs';

export const DIAG29_HONESTY = 'Diagnóstico interno da Fase 29 '
  + '(restrito à administração). ~Zero jogadores reais; civilizações '
  + 'simuladas e rotuladas. Cenários de estresse são simulações '
  + 'declaradas, não jogadores reais.';

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

export async function diagnostics29(db, { world, metricsView, version,
  schemaVersion, nowMs = Date.now() } = {}) {
  const count = async (sql, params = []) => {
    try { return Number((await db.get(sql, params)).n) || 0; }
    catch { return null; }
  };
  const [users, cities, savesBytes, openTickets, openReports,
    suspicions, syncConflicts, activeSessions] = await Promise.all([
    count('SELECT COUNT(*) AS n FROM users'),
    count('SELECT COUNT(*) AS n FROM cities'),
    count('SELECT COALESCE(SUM(LENGTH(save_json)),0) AS n FROM cities'),
    count("SELECT COUNT(*) AS n FROM tickets WHERE status = 'open'"),
    count("SELECT COUNT(*) AS n FROM reports WHERE status = 'open'"),
    count('SELECT COUNT(*) AS n FROM suspicion_log'),
    count("SELECT COUNT(*) AS n FROM sync_log WHERE action = 'conflict'"),
    count('SELECT COUNT(*) AS n FROM sessions WHERE expires_at > ?', [nowMs]),
  ]);
  // Economia agregada dos saves sincronizados (sem expor jogador algum).
  let economy = null;
  try {
    economy = await db.get(`SELECT COALESCE(SUM(population),0) AS population,
      COALESCE(AVG(level),0) AS avgLevel, COALESCE(SUM(economy),0) AS economy,
      COALESCE(MAX(revision),0) AS maxRevision FROM cities`);
  } catch { economy = null; }
  // Mundo vivo: integridade + camadas simuladas presentes.
  let worldDiag = null;
  try {
    const summary = world && world.adminSummary
      ? await world.adminSummary(nowMs) : null;
    worldDiag = summary ? {
      day: summary.calendar?.day ?? null,
      integrity: summary.integrity || null,
      civilizations: typeof summary.civilizations === 'number'
        ? summary.civilizations : null,
      cities: summary.cities ?? null,
      historyCount: summary.historyCount ?? null,
      paused: summary.paused ?? null,
    } : null;
  } catch (e) { worldDiag = { error: String(e && e.message || e) }; }
  // Saves: parse + invariantes básicos em amostra limitada.
  const saveIssues = [];
  try {
    const rows = await db.all(
      'SELECT user_id, save_json, revision FROM cities ORDER BY updated_at DESC LIMIT 50');
    for (const row of rows) {
      let save = null;
      try { save = JSON.parse(row.save_json); } catch {
        saveIssues.push({ userId: row.user_id, kind: 'save-json-invalido' });
        continue;
      }
      for (const k of ['coins', 'gems']) {
        if (typeof save[k] !== 'number' || !Number.isFinite(save[k]) || save[k] < 0) {
          saveIssues.push({ userId: row.user_id, kind: `${k}-invalido` });
        }
      }
      if (!Array.isArray(save.buildings)) {
        saveIssues.push({ userId: row.user_id, kind: 'buildings-invalido' });
      }
    }
  } catch { /* tabela ausente em ambiente mínimo */ }
  const byStatus = {};
  for (const s of CON29_SYSTEMS) byStatus[s.status] = (byStatus[s.status] || 0) + 1;
  let lastRuns = [];
  try {
    lastRuns = await db.all(
      'SELECT id, kind, ok, detail, created_at FROM diag29_runs ORDER BY id DESC LIMIT 10');
  } catch { lastRuns = []; }
  return {
    version, schemaVersion, serverNow: nowMs,
    honesty: DIAG29_HONESTY, consolidationHonesty: CON29_HONESTY,
    systems: CON29_SYSTEMS, byStatus,
    accounts: { users, cities, activeSessions, openTickets, openReports,
      suspicions },
    saves: { totalBytes: savesBytes,
      avgBytes: cities ? Math.round(num(savesBytes) / cities) : 0,
      syncConflicts, issues: saveIssues.slice(0, 20),
      sampled: Math.min(cities || 0, 50) },
    economy,
    world: worldDiag,
    performance: metricsView ? metricsView() : null,
    scenarios: diag29Scenarios(),
    lastRuns,
  };
}

// Cenários de estresse declarados (simulação honesta, sem fingir
// jogadores): tetos estruturais que a arquitetura suporta hoje.
export function diag29Scenarios() {
  return [
    { id: 'cidades', name: 'Muitas cidades por império', cap: 'BALANCE.maxCities',
      mode: 'agregado por cidade inativa', validated: 'tests/phase29 (estresse local)' },
    { id: 'civilizacoes', name: 'Civilizações simuladas', cap: 6,
      mode: 'agregado diário/mensal', validated: 'tests/phase15/27/28' },
    { id: 'eventos', name: 'Eventos/históricos longos', cap: 'tetos por camada + compactação F29',
      mode: 'resumido', validated: 'tests/phase29' },
    { id: 'jogadores', name: 'Muitos jogadores simultâneos', cap: null,
      mode: 'instância única free; NÃO validado em escala',
      validated: 'apenas contas descartáveis; ~zero jogadores reais' },
    { id: 'periodos', name: 'Períodos longos (anos simulados)', cap: 'passos agregados com teto por chamada',
      mode: 'agregado', validated: 'simulações de 10 anos nas fases 25–28' },
  ];
}

export async function recordDiag29Run(db, { kind, ok, detail, actorId,
  nowMs = Date.now() }) {
  const info = await db.run(
    'INSERT INTO diag29_runs (kind, ok, detail, actor_id, created_at) VALUES (?, ?, ?, ?, ?)',
    [String(kind || 'manual').slice(0, 40), ok ? 1 : 0,
      String(detail || '').slice(0, 500), actorId || null, nowMs]);
  // Retenção limitada: diagnóstico não vira histórico infinito.
  await db.run(`DELETE FROM diag29_runs WHERE id NOT IN
    (SELECT id FROM diag29_runs ORDER BY id DESC LIMIT 100)`);
  return info;
}

export { validateWorldState };
