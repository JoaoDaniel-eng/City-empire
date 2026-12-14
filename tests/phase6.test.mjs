// City Empire — testes da Fase 6 (operação contínua)
// Servidor real em porta efêmera + banco temporário em arquivo (para backup
// e restauração de verdade). Nenhum número aqui é métrica de produção:
// são contas de teste locais, como o jogo ainda não foi deployado.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'node:http';
import { createApp } from '../server/app.mjs';
import { openDb } from '../server/db.mjs';
import { exportBackup, verifyBackup, writeBackup, restoreBackup, listBackups } from '../server/backup.mjs';
import { checkMessage, assignVariant, evaluateAlerts, contentCalendar } from '../server/ops.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

let server; let base; let appRef; let tmpDir; let backupDir;
let webhookServer; let webhookHits = [];
const ADMIN = { email: 'ops@cityempire.test', password: 'senha-admin-forte' };
let adminToken = '';

before(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), 'city-empire-f6-'));
  backupDir = join(tmpDir, 'backups');
  webhookServer = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => { webhookHits.push(JSON.parse(body || '{}')); res.end('{}'); });
  });
  await new Promise((r) => webhookServer.listen(0, '127.0.0.1', r));
  appRef = await createApp({
    dbPath: join(tmpDir, 'test.db'), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password,
    environment: 'test', backupDir, backupRetention: 3,
    alertAuthFailures: 2, alertCooldownMs: 60_000,
    alertWebhookUrl: `http://127.0.0.1:${webhookServer.address().port}/alert`,
  });
  server = appRef.server;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const login = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  adminToken = login.data.token;
});
after(async () => {
  server.close();
  webhookServer.close();
  await appRef.close();
  rmSync(tmpDir, { recursive: true, force: true });
});

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
let seq = 0;
async function registerUser(name = 'Operador') {
  seq += 1;
  const email = `ops${seq}@exemplo.com`;
  const r = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: `${name} ${seq}`, consent: true } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { ...r.data, email, password: 'senha-forte-123' };
}
function makeSave(coins = 5000) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10;
  return JSON.parse(serializeState(s, now));
}
const sync = (token, save, baseRevision) => api('/api/sync', { method: 'POST', token,
  body: { save, baseRevision, idempotencyKey: `f6-${Math.random()}` } });
async function befriend(a, b) {
  const req = await api('/api/friends/request', { method: 'POST', token: a.token, body: { userId: b.user.id } });
  assert.equal(req.status, 201, JSON.stringify(req.data));
  const list = await api('/api/friends', { token: b.token });
  const pending = (list.data.incoming || []).find((f) => f.userId === a.user.id);
  const id = pending && pending.id;
  assert.ok(id, `pedido de amizade visível: ${JSON.stringify(list.data)}`);
  const accept = await api(`/api/friends/${id}/accept`, { method: 'POST', token: b.token, body: {} });
  assert.equal(accept.status, 200, JSON.stringify(accept.data));
}

test('F6 health aprofundado: banco, schema v17 e ambiente', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  assert.equal(health.data.schemaVersion, 17);
  assert.equal(health.data.environment, 'test');
  assert.equal(health.data.database, 'sqlite');
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.16.0-beta');
});

test('F6 filtro de mensagens: link, golpe e linguagem barrados; normal passa', async () => {
  assert.equal(checkMessage('Oi, sua cidade ficou linda!').ok, true);
  assert.ok(checkMessage('entra em www.golpe.com agora').reasons.includes('link'));
  assert.ok(checkMessage('ganhe dinheiro facil, me passa sua senha').reasons.includes('linguagem'));
  assert.ok(checkMessage('aaaaaaaaaaaaaaaaaaaa').reasons.includes('spam'));
  const a = await registerUser('FiltroA'); const b = await registerUser('FiltroB');
  await befriend(a, b);
  const blocked = await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'visita https://exemplo-golpe.com e ganha' } });
  assert.equal(blocked.status, 400);
  assert.equal(blocked.data.code, 'content_filter');
  const ok = await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'Oi! Vamos trocar produtos no mercado?' } });
  assert.equal(ok.status, 201, JSON.stringify(ok.data));
});

test('F6 revisões do save: histórico guardado e restauração pelo suporte', async () => {
  const user = await registerUser('Revisao');
  assert.equal((await sync(user.token, makeSave(5000), 0)).status, 200);
  assert.equal((await sync(user.token, makeSave(7777), 1)).status, 200);
  assert.equal((await sync(user.token, makeSave(1111), 2)).status, 200);
  const list = await api(`/api/admin/cities/${user.user.id}/revisions`, { token: adminToken });
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.revisions.map((r) => r.revision), [3, 2, 1]);
  const restored = await api(`/api/admin/cities/${user.user.id}/revisions/2/restore`,
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(restored.status, 200, JSON.stringify(restored.data));
  assert.equal(restored.data.revision, 4);
  assert.equal(restored.data.restoredFrom, 2);
  const pulled = await api('/api/sync', { token: user.token });
  assert.equal(pulled.data.save.coins, 7777, 'cidade voltou à revisão escolhida');
  const noAdmin = await api(`/api/admin/cities/${user.user.id}/revisions`, { token: user.token });
  assert.equal(noAdmin.status, 403);
});

test('F6 backup: exporta, verifica, rotaciona e RESTAURA dados apagados', async () => {
  const user = await registerUser('Backup');
  await sync(user.token, makeSave(4321), 0);
  // Backup pelo endpoint admin
  const created = await api('/api/admin/backup', { method: 'POST', token: adminToken, body: {} });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.ok(created.data.backup.checksum);
  assert.ok(created.data.backup.counts.users >= 2);
  const filePath = join(backupDir, created.data.backup.fileName);
  assert.ok(existsSync(filePath));
  const backup = JSON.parse(readFileSync(filePath, 'utf8'));
  assert.equal(verifyBackup(backup).ok, true);
  // Arquivo adulterado é detectado pelo checksum
  const tampered = JSON.parse(JSON.stringify(backup));
  tampered.tables.users[0].display_name = 'Adulterado';
  assert.equal(verifyBackup(tampered).ok, false);
  await assert.rejects(() => restoreBackup(appRef.db, tampered), /Backup inválido/);
  // Apaga dados de verdade e restaura
  await appRef.db.run('DELETE FROM cities WHERE user_id = ?', [user.user.id]);
  await appRef.db.run('DELETE FROM users WHERE id = ?', [user.user.id]);
  assert.equal(await appRef.db.get('SELECT 1 FROM users WHERE id = ?', [user.user.id]), null);
  const result = await restoreBackup(appRef.db, backup);
  assert.equal(result.ok, true);
  const back = await appRef.db.get('SELECT * FROM users WHERE id = ?', [user.user.id]);
  assert.ok(back, 'usuário restaurado');
  const city = await appRef.db.get('SELECT * FROM cities WHERE user_id = ?', [user.user.id]);
  assert.equal(JSON.parse(city.save_json).coins, 4321, 'cidade restaurada íntegra');
  // Rotação: retenção de 3 arquivos
  for (let i = 0; i < 4; i++) {
    await writeBackup(appRef.db, backupDir, { retention: 3, now: Date.now() + i * 1000 });
  }
  assert.equal(listBackups(backupDir).length, 3);
  // Exportação lógica direta também verifica
  const exported = await exportBackup(appRef.db);
  assert.equal(verifyBackup(exported).ok, true);
});

test('F6 backup automático agendável grava arquivo sozinho', async () => {
  const dir = join(tmpDir, 'auto-backups');
  const app2 = await createApp({ dbPath: ':memory:', quiet: true,
    backupDir: dir, backupIntervalMs: 40, backupRetention: 5 });
  try {
    await new Promise((r) => setTimeout(r, 180));
    assert.ok(listBackups(dir).length >= 1, 'backup automático foi criado');
  } finally { await app2.close(); await app2.db.close(); }
});

test('F6 monitoramento: métricas, alerta por limiar, webhook e reconhecimento', async () => {
  // Limiar de falhas de auth = 2 neste servidor de teste
  await api('/api/auth/login', { method: 'POST', body: { email: 'ninguem@exemplo.com', password: 'errada-123' } });
  await api('/api/auth/login', { method: 'POST', body: { email: 'ninguem@exemplo.com', password: 'errada-123' } });
  const ops = await api('/api/admin/ops', { token: adminToken });
  assert.equal(ops.status, 200, JSON.stringify(ops.data));
  assert.ok(ops.data.metrics.requests > 0);
  assert.ok('p95LatencyMs' in ops.data.metrics);
  assert.ok(ops.data.dbSizeBytes > 0);
  const alert = ops.data.alerts.find((a) => a.kind === 'auth_failures');
  assert.ok(alert, `alerta de auth criado: ${JSON.stringify(ops.data.alerts)}`);
  await new Promise((r) => setTimeout(r, 100));
  assert.ok(webhookHits.some((h) => h.alert && h.alert.kind === 'auth_failures'),
    'webhook de alerta foi chamado');
  const ack = await api(`/api/admin/alerts/${alert.id}/ack`, { method: 'POST', token: adminToken, body: {} });
  assert.equal(ack.status, 200);
  // Avaliação pura de limiares
  const alerts = evaluateAlerts({ requests: 100, errors: 30, latencies: Array(30).fill(2000),
    authFailures: 0, syncConflicts: 0 });
  assert.deepEqual(alerts.map((a) => a.kind).sort(), ['error_rate', 'latency_p95']);
  const calm = evaluateAlerts({ requests: 100, errors: 1, latencies: Array(30).fill(10),
    authFailures: 0, syncConflicts: 0 });
  assert.equal(calm.length, 0);
});

test('F6 moderação: silêncio bloqueia, apelação aceita libera; suspensão barra login', async () => {
  const a = await registerUser('Moderado'); const b = await registerUser('Vizinho');
  await befriend(a, b);
  const mute = await api('/api/admin/punishments', { method: 'POST', token: adminToken,
    body: { userId: a.user.id, kind: 'mute', hours: 24, reason: 'Spam no chat' } });
  assert.equal(mute.status, 201, JSON.stringify(mute.data));
  const blocked = await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'oi de novo' } });
  assert.equal(blocked.status, 403);
  assert.equal(blocked.data.code, 'muted');
  const mine = await api('/api/me/punishments', { token: a.token });
  assert.equal(mine.data.punishments[0].kind, 'mute');
  const appeal = await api(`/api/punishments/${mute.data.id}/appeal`, { method: 'POST', token: a.token,
    body: { text: 'Peço desculpas, não vou repetir o spam.' } });
  assert.equal(appeal.status, 201);
  const dupAppeal = await api(`/api/punishments/${mute.data.id}/appeal`, { method: 'POST', token: a.token,
    body: { text: 'Outro recurso enquanto o primeiro está pendente.' } });
  assert.equal(dupAppeal.status, 409);
  const accept = await api(`/api/admin/punishments/${mute.data.id}/appeal-accept`,
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(accept.status, 200);
  const freed = await api('/api/messages', { method: 'POST', token: a.token,
    body: { receiverId: b.user.id, body: 'Voltei, obrigado pela análise!' } });
  assert.equal(freed.status, 201, JSON.stringify(freed.data));
  // Suspensão: revoga sessões e barra login; encerrar libera
  const suspend = await api('/api/admin/punishments', { method: 'POST', token: adminToken,
    body: { userId: a.user.id, kind: 'suspend', hours: 48, reason: 'Fraude no marketplace' } });
  assert.equal(suspend.status, 201);
  const meAfter = await api('/api/me', { token: a.token });
  assert.equal(meAfter.status, 401, 'sessões revogadas na suspensão');
  const loginBlocked = await api('/api/auth/login', { method: 'POST',
    body: { email: a.email, password: a.password } });
  assert.equal(loginBlocked.status, 403);
  assert.equal(loginBlocked.data.code, 'suspended');
  await api(`/api/admin/punishments/${suspend.data.id}/revoke`, { method: 'POST', token: adminToken, body: {} });
  const loginOk = await api('/api/auth/login', { method: 'POST',
    body: { email: a.email, password: a.password } });
  assert.equal(loginOk.status, 200);
  // Jogador comum não pune ninguém
  const forbidden = await api('/api/admin/punishments', { method: 'POST', token: b.token,
    body: { userId: a.user.id, kind: 'mute', hours: 1, reason: 'tentativa' } });
  assert.equal(forbidden.status, 403);
});

test('F6 telemetria econômica agrega dados reais do servidor (de teste)', async () => {
  const user = await registerUser('Telemetria');
  await sync(user.token, makeSave(9000), 0);
  const eco = await api('/api/admin/economy', { token: adminToken });
  assert.equal(eco.status, 200);
  assert.ok(eco.data.cities >= 1);
  assert.ok(eco.data.coins.total >= 9000);
  assert.ok(eco.data.coins.median >= 0);
  assert.match(eco.data.disclaimer, /teste/);
  const forbidden = await api('/api/admin/economy', { token: user.token });
  assert.equal(forbidden.status, 403);
});

test('F6 experimento A/B determinístico, registrado e desligável', async () => {
  assert.equal(assignVariant('exp', 42, ['A', 'B']), assignVariant('exp', 42, ['A', 'B']));
  const user = await registerUser('Experimento');
  const mine1 = await api('/api/experiments/mine', { token: user.token });
  const seeded = mine1.data.experiments.find((e) => e.key === 'tutorial-boas-vindas');
  assert.ok(seeded, 'experimento de exemplo semeado');
  assert.ok(['A', 'B'].includes(seeded.variant));
  const mine2 = await api('/api/experiments/mine', { token: user.token });
  assert.equal(mine2.data.experiments.find((e) => e.key === 'tutorial-boas-vindas').variant,
    seeded.variant, 'variante estável entre chamadas');
  const created = await api('/api/admin/experiments', { method: 'POST', token: adminToken,
    body: { key: 'ordem-missoes', name: 'Ordem das missões', hypothesis: 'Missão curta primeiro retém mais',
      metric: 'missões concluídas no 1º dia', variants: ['atual', 'curta-primeiro'] } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const paused = await api(`/api/admin/experiments/${created.data.id}`, { method: 'PUT', token: adminToken,
    body: { status: 'paused', result: 'sem dados reais ainda', decision: 'aguardar deploy' } });
  assert.equal(paused.status, 200);
  const mine3 = await api('/api/experiments/mine', { token: user.token });
  assert.ok(!mine3.data.experiments.some((e) => e.key === 'ordem-missoes'),
    'experimento pausado não atribui variante');
});

test('F6 satisfação, triagem de sugestões e calendário de conteúdo', async () => {
  const user = await registerUser('Satisfeito');
  const bad = await api('/api/satisfaction', { method: 'POST', token: user.token, body: { score: 9 } });
  assert.equal(bad.status, 400);
  const ok = await api('/api/satisfaction', { method: 'POST', token: user.token,
    body: { score: 5, comment: 'Adorando construir a cidade!' } });
  assert.equal(ok.status, 200);
  const agg = await api('/api/admin/satisfaction', { token: adminToken });
  assert.ok(agg.data.responses >= 1);
  assert.ok(agg.data.avgScore >= 1 && agg.data.avgScore <= 5);
  // Sugestão com categoria + triagem pelo admin
  const sug = await api('/api/community/suggestions', { method: 'POST', token: user.token,
    body: { title: 'Praça com fonte', body: 'Uma praça nova para o lazer', category: 'conteudo' } });
  assert.equal(sug.status, 201, JSON.stringify(sug.data));
  const triage = await api(`/api/admin/suggestions/${sug.data.id}/triage`,
    { method: 'POST', token: adminToken, body: { triage: 'em-analise' } });
  assert.equal(triage.status, 200);
  const list = await api('/api/community/suggestions', { token: user.token });
  const mine = list.data.suggestions.find((x) => x.id === sug.data.id);
  assert.equal(mine.category, 'conteudo');
  assert.equal(mine.triage, 'em-analise');
  // Calendário semeado com datas relativas ao boot
  const calendar = contentCalendar(Date.now());
  assert.deepEqual(calendar.map((c) => c.cadence), ['semanal', 'mensal', 'sazonal', 'comunidade']);
  const events = await api('/api/events', { token: user.token });
  const titles = events.data.events.map((e) => e.title);
  for (const title of ['Semana da Coleta', 'Mês do Construtor', 'Festival da Cidade', 'Desafio Comunitário']) {
    assert.ok(titles.includes(title), `evento do calendário presente: ${title}`);
  }
});
