// City Empire — testes da Fase 29 (consolidação, integração e
// otimização): auditoria de integridade com classificação honesta,
// reparo não-destrutivo, compactação resumida de históricos duplicados,
// simulação adaptativa por perfil, integridade econômica/dados,
// estresse (muitas cidades/entidades/períodos longos), diagnóstico
// interno restrito ao admin, gzip/ETag do arquivo único, backup v25
// e desempenho medido.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { createState, accrue, serializeState, deserializeState,
  applyOffline, getMetric, placeBuilding, ensureEmpire }
  from '../src/core/sim.js';
import * as c29 from '../src/core/consolidation29.js';
import { ACHIEVEMENTS } from '../src/data/buildings.js';
import { CLIENT_VERSION } from '../src/core/online.js';
import { BETA_VERSION, createApp } from '../server/app.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { diag29Scenarios } from '../server/diagnostics29.mjs';

const NOW = Date.UTC(2026, 11, 15, 15);
const mature = (days = 730) => {
  const s = createState(NOW);
  s.coins = 50000000;
  let t = NOW;
  for (let d = 0; d < days; d++) { t += 86400000; accrue(s, t, () => 0.5); }
  return { s, t };
};

test('F29 honestidade e classificação de sistemas com evidências', () => {
  assert.match(c29.CON29_HONESTY, /zero jogadores reais/i);
  assert.match(c29.CON29_HONESTY, /nunca destrói/i);
  assert.ok(c29.CON29_SYSTEMS.length >= 24);
  for (const sys of c29.CON29_SYSTEMS) {
    assert.ok(['validado', 'parcial', 'nao-validado', 'pendente',
      'planejado'].includes(sys.status), sys.id);
    assert.ok(sys.evidence.length > 10, sys.id);
  }
  const byId = Object.fromEntries(c29.CON29_SYSTEMS.map((x) => [x.id, x]));
  assert.equal(byId.monetizacao.status, 'pendente');
  assert.equal(byId.playtest.status, 'nao-validado');
  assert.equal(byId.fase30.status, 'planejado');
  assert.equal(byId.android.status, 'pendente');
});

test('F29 auditoria de estado saudável é íntegra e mede o save', () => {
  const { s, t } = mature(120);
  const audit = c29.con29AuditState(s, t);
  assert.equal(audit.ok, true, JSON.stringify(audit.issues));
  assert.ok(audit.saveBytes > 10000);
  assert.ok(audit.sizes.length > 0);
  assert.equal(audit.scan.nonFinite, 0);
});

test('F29 auditoria detecta corrupção e reparo não destrói progresso', () => {
  const s = createState(NOW);
  s.coins = 999999;
  const a = placeBuilding(s, 'residencia', 1, 1, NOW,
    { ignoreUnlock: true, ignoreRegion: true });
  const b = placeBuilding(s, 'mercado', 4, 1, NOW,
    { ignoreUnlock: true, ignoreRegion: true });
  assert.ok(a.ok && b.ok);
  b.building.id = a.building.id; // id duplicado
  s.gems = -50; s.stock.raw = -10; a.building.stored = -5;
  const before = c29.con29AuditState(s, NOW);
  assert.equal(before.ok, false);
  assert.ok(before.issues.some((i) => i.kind === 'ids-duplicados'));
  const buildingsBefore = s.buildings.length;
  const run = c29.con29RunAudit(s, NOW, { repair: true });
  assert.equal(run.ok, true, JSON.stringify(run.after.issues));
  assert.equal(s.buildings.length, buildingsBefore, 'nada apagado');
  assert.equal(new Set(s.buildings.map((x) => x.id)).size, buildingsBefore);
  assert.equal(s.gems, 0); assert.equal(s.stock.raw, 0);
  assert.ok(run.repair.fixes.length >= 3);
});

test('F29 save adulterado com infinito é saneado na migração', () => {
  const s = createState(NOW);
  const raw = serializeState(s, NOW).replace('"coins":5000', '"coins":1e999');
  assert.notEqual(raw.indexOf('1e999'), -1);
  const loaded = deserializeState(raw, NOW);
  assert.equal(loaded.recovered, false);
  assert.ok(Number.isFinite(loaded.state.coins));
  assert.equal(loaded.state.coins, 0);
});

test('F29 compactação resume duplicações e reduz o save maduro', () => {
  const { s, t } = mature(730);
  const audit = c29.con29AuditState(s, t);
  assert.ok(s.consolidation29.counters.compactions > 0,
    'tick periódico compactou');
  assert.ok(s.consolidation29.counters.bytesSaved > 10000,
    `economizou ${s.consolidation29.counters.bytesSaved}`);
  assert.ok(audit.saveBytes < 520000,
    `save maduro ${audit.saveBytes} (baseline F28 ~515 KB sem F29)`);
  // Decisões antigas resumidas, recentes completas; histórico intacto.
  const agent = Object.values(s.autonomy27.agents)[0];
  assert.ok(agent.decisions.some((d) => d.summarized29));
  assert.ok(agent.decisions.at(-1).reason, 'decisão recente completa');
  assert.ok(s.autonomy27.history.length > 100, 'eventos não apagados');
  // Ledger resumido conserva o total em consolidation29.compacted.
  const compacted = Object.values(s.consolidation29.compacted);
  if (compacted.length) {
    assert.ok(compacted.every((c) => c.entries > 0
      && Number.isFinite(c.netCoins)));
  }
});

test('F29 perfil adaptativo por dispositivo e escolha do jogador', () => {
  const s = createState(NOW);
  assert.equal(c29.con29Profile(s, NOW,
    { hardwareConcurrency: 2, deviceMemory: 1 }).resolved, 'economia');
  assert.equal(c29.con29Profile(s, NOW,
    { hardwareConcurrency: 8, deviceMemory: 8 }).resolved, 'completo');
  assert.equal(c29.con29Profile(s, NOW, {}).resolved, 'equilibrado');
  assert.equal(c29.con29Profile(s, NOW,
    { saveBytes: 2000000 }).resolved, 'economia');
  assert.equal(c29.con29SetLevel(s, 'economia', NOW).ok, true);
  assert.equal(c29.con29Profile(s, NOW,
    { hardwareConcurrency: 16 }).resolved, 'economia',
    'escolha do jogador vence a dica');
  assert.equal(c29.con29SetLevel(s, 'turbo', NOW).ok, false);
  const eco = c29.CON29_LEVELS.economia;
  assert.ok(eco.frameMs > c29.CON29_LEVELS.completo.frameMs);
  assert.ok(eco.auditEveryDays > c29.CON29_LEVELS.completo.auditEveryDays);
});

test('F29 tick de consolidação é agregado e sem efeito econômico', () => {
  const a = createState(NOW); a.coins = 1000000;
  const b = createState(NOW); b.coins = 1000000;
  c29.con29SetLevel(b, 'completo', NOW);
  let t = NOW;
  for (let d = 0; d < 200; d++) {
    t += 86400000;
    accrue(a, t, () => 0.5); accrue(b, t, () => 0.5);
  }
  assert.equal(a.coins, b.coins, 'perfil não muda economia');
  assert.ok(a.consolidation29.counters.audits >= 1);
  assert.ok(b.consolidation29.counters.audits
    >= a.consolidation29.counters.audits);
});

test('F29 offline dentro do teto de 8h e métricas/conquistas', () => {
  const s = createState(NOW);
  s.lastSeen = NOW; s.maxSeen = NOW; s.lastTick = NOW;
  const off = applyOffline(s, NOW + 72 * 3600000);
  assert.ok(off.effectiveMs <= 8 * 3600000);
  c29.con29RunAudit(s, NOW, { repair: true });
  assert.ok(getMetric(s, 'con29Audits', NOW) >= 1);
  assert.ok(getMetric(s, 'con29SystemsValid', NOW) >= 12);
  const ids = ACHIEVEMENTS.filter((x) => x.id.startsWith('a_con29_'));
  assert.equal(ids.length, 4);
});

test('F29 migração/save preserva consolidação e progresso', () => {
  const { s, t } = mature(200);
  c29.con29SetLevel(s, 'economia', t);
  const coins = s.coins;
  const loaded = deserializeState(serializeState(s, t), t);
  assert.equal(loaded.recovered, false);
  assert.equal(loaded.state.coins, coins);
  assert.equal(loaded.state.consolidation29.level, 'economia');
  assert.ok(loaded.state.consolidation29.counters.audits >= 1);
  // Save antigo sem a camada ganha padrão aditivo.
  const old = JSON.parse(serializeState(s, t));
  delete old.consolidation29;
  const migrated = deserializeState(JSON.stringify(old), t);
  assert.equal(migrated.state.consolidation29.level, 'auto');
});

test('F29 estresse: muitas entidades e período longo sem NaN', () => {
  const s = createState(NOW);
  s.coins = 1e12; s.territory = 4; s.gridSize = 40;
  s.regionsUnlocked = ['centro', 'residencial', 'comercial',
    'industrial', 'lazer'];
  let placed = 0;
  for (let x = 0; x < 38 && placed < 300; x += 2) {
    for (let y = 0; y < 38 && placed < 300; y += 2) {
      const r = placeBuilding(s, 'residencia', x, y, NOW,
        { ignoreUnlock: true, ignoreRegion: true });
      if (r.ok) placed += 1;
    }
  }
  assert.ok(placed >= 200, `colocou ${placed}`);
  // Quadro real com 300 edifícios dentro do orçamento de 60fps.
  let ft = NOW;
  const tf = performance.now();
  for (let i = 0; i < 100; i++) { ft += 16; accrue(s, ft, () => 0.5); }
  assert.ok((performance.now() - tf) / 100 < 8, 'quadro com 300 edifícios');
  // 5 anos em passos diários: gargalo conhecido das camadas diárias
  // (~10 ms/dia simulado com 300 edifícios, medido na F29); o offline
  // real é limitado a 8h/1 dia por camada, então isso não trava o jogo.
  const t0 = performance.now();
  let t = NOW;
  for (let d = 0; d < 1825; d++) { t += 86400000; accrue(s, t, () => 0.5); }
  const elapsed = performance.now() - t0;
  const audit = c29.con29AuditState(s, t);
  assert.equal(audit.scan.nonFinite, 0);
  assert.ok(Number.isFinite(s.coins) && s.coins >= 0);
  assert.ok(elapsed < 30000, `5 anos com 300 edifícios: ${elapsed}ms`);
});

test('F29 cenários de estresse declarados sem fingir jogadores', () => {
  const scenarios = diag29Scenarios();
  const players = scenarios.find((x) => x.id === 'jogadores');
  assert.match(players.mode, /NÃO validado/);
  assert.match(players.validated, /zero jogadores reais/);
});

// ---- Servidor ----
let app; let server; let baseUrl; let adminToken; let userToken;
const ADMIN = { email: 'admin29@exemplo.com', password: 'senha-admin-29' };
async function api(path, { method = 'GET', token, body, headers } = {}) {
  const res = await fetch(baseUrl + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data = null;
  try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers, text };
}

test('F29 versão/schema/feature e diagnóstico só para admin', async () => {
  assert.equal(CLIENT_VERSION, '1.25.0-beta');
  assert.equal(BETA_VERSION, '1.25.0-beta');
  assert.equal(SCHEMA_VERSION, 25);
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login',
    { method: 'POST', body: ADMIN })).data.token;
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email: 'jog29@exemplo.com', password: 'senha-forte-123',
      displayName: 'jog29', consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  userToken = reg.data.token;
  const health = await api('/health');
  assert.equal(health.data.version, '1.25.0-beta');
  assert.equal(health.data.schemaVersion, 25);
  const version = await api('/api/version');
  assert.equal(version.data.features.consolidation, true);
  assert.equal(version.data.features.purchases, false,
    'compras seguem honestamente desligadas');
  // Diagnóstico interno: 401 sem login, 403 jogador, 200 admin.
  assert.equal((await api('/api/admin/diagnostics29')).status, 401);
  assert.equal((await api('/api/admin/diagnostics29',
    { token: userToken })).status, 403);
  const diag = await api('/api/admin/diagnostics29', { token: adminToken });
  assert.equal(diag.status, 200, JSON.stringify(diag.data).slice(0, 300));
  assert.ok(diag.data.systems.length >= 24);
  assert.match(diag.data.honesty, /somente admin|restrito/i);
  assert.ok(diag.data.byStatus.validado >= 12);
  const run = await api('/api/admin/diagnostics29/run',
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(run.status, 200);
  assert.equal(run.data.ok, true);
  assert.equal((await api('/api/admin/diagnostics29/run',
    { method: 'POST', token: userToken, body: {} })).status, 403);
  const after = await api('/api/admin/diagnostics29', { token: adminToken });
  assert.ok(after.data.lastRuns.length >= 1, 'execução registrada');
});

test('F29 arquivo único com gzip, ETag e 304', async () => {
  const res = await fetch(baseUrl + '/',
    { headers: { 'Accept-Encoding': 'gzip' } });
  assert.equal(res.status, 200);
  const etag = res.headers.get('etag');
  assert.ok(etag, 'ETag presente');
  const body = await res.text();
  assert.ok(body.includes('1.25.0-beta'));
  assert.ok(body.includes('Consolidação'));
  const again = await fetch(baseUrl + '/',
    { headers: { 'If-None-Match': etag } });
  assert.equal(again.status, 304, 'revisita não baixa de novo');
  // Gzip real do build é muito menor que o HTML cru.
  assert.ok(gzipSync(body).length < body.length * 0.35);
});

test('F29 backup v25 inclui diag29_runs e restaura', async () => {
  assert.ok(BACKUP_TABLES.includes('diag29_runs'));
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 25);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb(':memory:');
  await restoreBackup(fresh, backup);
  const row = await fresh.get(
    'SELECT COUNT(*) AS n FROM diag29_runs');
  assert.ok(Number(row.n) >= 1, 'registro de diagnóstico restaurado');
  await fresh.close();
});

test('F29 desempenho: tick de quadro e painel dentro do orçamento', () => {
  const { s, t } = mature(730);
  let ft = t;
  const t0 = performance.now();
  for (let i = 0; i < 200; i++) { ft += 16; accrue(s, ft, () => 0.5); }
  const frameMs = (performance.now() - t0) / 200;
  assert.ok(frameMs < 8, `tick de quadro ${frameMs.toFixed(2)}ms`);
  const t1 = performance.now();
  const panel = c29.con29Panel(s, t);
  const panelMs = performance.now() - t1;
  assert.ok(panel.audit.ok);
  assert.ok(panelMs < 1000, `painel ${panelMs.toFixed(1)}ms`);
});

test('F29 encerramento do servidor de teste', async () => {
  await new Promise((resolve) => server.close(resolve));
  await app.db.close();
});
