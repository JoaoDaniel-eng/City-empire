// City Empire — caminho Postgres do backend (Fase 3 / Neon)
// Roda o MESMO servidor sobre um Postgres emulado em memória (pg-mem),
// exercitando o adaptador real (placeholders $n, RETURNING, ON CONFLICT,
// BIGINT, transações). Isto valida a compatibilidade SQL do caminho
// Postgres; a conexão com o Neon de verdade só é provada no deploy.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { newDb } from 'pg-mem';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

let server;
let base;
const ADMIN = { email: 'admin@cityempire.test', password: 'senha-admin-forte' };

before(async () => {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const app = await createApp({ pgPool: new Pool(), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  assert.equal(app.db.dialect, 'postgres');
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

function makeSave({ coins = 5000, collected = 0 } = {}) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  s.stats.collected = collected;
  s.population = 10;
  return JSON.parse(serializeState(s, now));
}

test('Postgres: cadastro, sync, conflito, evento, admin e exclusão', async () => {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email: 'pg@exemplo.com', password: 'senha-forte-123', displayName: 'Prefeito PG', consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  const token = reg.data.token;
  assert.equal(typeof reg.data.user.id, 'number');

  const first = await api('/api/sync', { method: 'POST', token,
    body: { save: makeSave(), baseRevision: 0, idempotencyKey: 'pg-1' } });
  assert.equal(first.status, 200, JSON.stringify(first.data));
  assert.equal(first.data.revision, 1);
  const replay = await api('/api/sync', { method: 'POST', token,
    body: { save: makeSave({ coins: 9999 }), baseRevision: 0, idempotencyKey: 'pg-1' } });
  assert.equal(replay.data.revision, 1, 'idempotência também no Postgres');
  const conflict = await api('/api/sync', { method: 'POST', token,
    body: { save: makeSave({ coins: 1111 }), baseRevision: 0, idempotencyKey: 'pg-2' } });
  assert.equal(conflict.status, 409);

  const events = await api('/api/events', { token });
  const event = events.data.events.find((e) => e.status === 'active');
  assert.ok(event);
  await api(`/api/events/${event.id}/join`, { method: 'POST', token, body: {} });
  await api('/api/sync', { method: 'POST', token,
    body: { save: makeSave({ collected: 600 }), baseRevision: 1, idempotencyKey: 'pg-3' } });
  const claim = await api(`/api/events/${event.id}/claim`, { method: 'POST', token,
    body: { idempotencyKey: 'pg-claim' } });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  const pulled = await api('/api/sync', { token });
  assert.equal(pulled.data.save.coins, 5000 + event.reward.coins);

  const ranking = await api('/api/rankings/economy', { token });
  assert.equal(ranking.status, 200);
  assert.ok(ranking.data.ranking.length >= 1);

  const adminLogin = await api('/api/auth/login', { method: 'POST',
    body: { email: ADMIN.email, password: ADMIN.password } });
  assert.equal(adminLogin.status, 200);
  const overview = await api('/api/admin/overview', { token: adminLogin.data.token });
  assert.equal(overview.status, 200, JSON.stringify(overview.data));
  assert.ok(overview.data.users >= 2);

  const deleted = await api('/api/me', { method: 'DELETE', token,
    body: { password: 'senha-forte-123' } });
  assert.equal(deleted.status, 200, JSON.stringify(deleted.data));
  const loginAfter = await api('/api/auth/login', { method: 'POST',
    body: { email: 'pg@exemplo.com', password: 'senha-forte-123' } });
  assert.equal(loginAfter.status, 401);
});
