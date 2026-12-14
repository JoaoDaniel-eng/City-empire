// City Empire — testes da Fase 12 (geopolítica no servidor).
// Territórios fictícios/disputas diplomáticas, política externa, defesa/
// segurança/tecnologia, conflitos abstratos com efeito real na taxa de
// exportação, pactos, assembleia anti-manipulação, crises/ajuda,
// inteligência sem dado privado, simultaneidade, backup/migração.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES }
  from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { GEO_TERRITORIES, FOREIGN_POLICIES, influenceScore, protectionPct,
  conflictImpactPct } from '../server/geopolitics.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

let app; let server; let base; let adminToken;
let A; let B; let C; let D;
let sanctionConflictId;
const ADMIN = { email: 'admin@exemplo.com', password: 'senha-admin-123' };

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
function makeSave({ coins = 300000, raw = 2000, goods = 1000 } = {}) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.population = 10; s.stock = { raw, goods };
  const save = JSON.parse(serializeState(s, now));
  save.world = { stocks: { alimentos: 500, energia: 100, tech: 50, espacial: 10 } };
  return save;
}
async function register(email, save = makeSave()) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123',
      displayName: email.split('@')[0], consent: true } });
  assert.equal(reg.status, 201, JSON.stringify(reg.data));
  if (save) {
    const sync = await api('/api/sync', { method: 'POST', token: reg.data.token,
      body: { save, baseRevision: 0, idempotencyKey: `sync-${email}` } });
    assert.equal(sync.status, 200, JSON.stringify(sync.data));
  }
  return reg.data;
}
async function coinsOf(token) {
  const pull = await api('/api/sync', { token });
  return pull.data.save.coins;
}
async function overview(token) {
  const ov = await api('/api/geopolitics/overview', { token });
  assert.equal(ov.status, 200, JSON.stringify(ov.data));
  return ov.data;
}
const territoryOf = (ov, id) => ov.territories.find((t) => t.id === id);

before(async () => {
  app = await createApp({ dbPath: ':memory:', quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
  adminToken = (await api('/api/auth/login', { method: 'POST', body: ADMIN })).data.token;
  A = await register('ana@exemplo.com');
  B = await register('bruno@exemplo.com');
  C = await register('carla@exemplo.com');
  D = await register('diego@exemplo.com');
});
after(async () => { server.close(); await app.db.close(); });

test('versão 1.17.0-beta, schema v18, feature e mapa público no contrato', async () => {
  assert.equal(BETA_VERSION, '1.20.0-beta');
  assert.equal(SCHEMA_VERSION, 21);
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.20.0-beta');
  assert.equal(version.data.features.geopolitics, true);
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 21);
  // Mapa público, sem auth.
  const map = await api('/api/geopolitics/map');
  assert.equal(map.status, 200, JSON.stringify(map.data));
  assert.equal(map.data.territories.length, 8);
  assert.equal(GEO_TERRITORIES.length, 8);
  for (const t of map.data.territories) {
    assert.ok(t.id && t.name && t.region && t.geography && t.resource
      && t.route && t.bloc && t.center, `território completo: ${t.id}`);
    assert.ok(t.x >= 0 && t.x <= 100 && t.y >= 0 && t.y <= 100);
    const total = t.claims.reduce((s, c) => s + c.sharePct, 0);
    assert.ok(total <= 100, `fatias de ${t.id} somam ${total}`);
    for (const claim of t.claims) {
      assert.equal(claim.claimantType, 'civ', 'seed só de civilizações simuladas');
      assert.ok(claim.claimantName.length > 0);
    }
  }
  assert.ok(map.data.blocs.length >= 3);
  assert.ok(map.data.routes.length >= 5);
  assert.ok(map.data.stabilityIndex > 0 && map.data.stabilityIndex <= 100);
  assert.match(map.data.honestyNote, /simuladas|fictícios/);
  assert.match(map.data.honestyNote, /nunca há combate/);
  // Overview exige auth e segue o contrato.
  const noAuth = await api('/api/geopolitics/overview');
  assert.equal(noAuth.status, 401);
  const ov = await overview(A.token);
  for (const key of ['me', 'policies', 'territories', 'influenceRanking',
    'influenceFormula', 'disputes', 'conflicts', 'pacts', 'assembly',
    'crises', 'techRace', 'intelligence', 'history', 'appeals', 'limits']) {
    assert.ok(key in ov, `overview tem ${key}`);
  }
  assert.equal(ov.me.foreignPolicy, 'neutra');
  assert.equal(ov.me.influenceOptIn, false);
  assert.equal(ov.me.exportImpactPct, 0);
  assert.deepEqual(ov.policies, FOREIGN_POLICIES);
  assert.equal(ov.limits.maxActiveConflicts, 3);
  assert.equal(ov.limits.coordinatedImpactCapPct, 15);
  assert.equal(ov.limits.conflictCooldownDays, 7);
  assert.ok(ov.crises.length >= 1, 'crise inicial semeada');
  assert.ok(ov.assembly.stabilityIndex > 0);
  assert.ok(territoryOf(ov, 'planalto-ferro').mySharePct === 0);
});

test('influência multifatorial normalizada, pesos expostos e opt-in', async () => {
  const all100 = Object.fromEntries(
    ['economia', 'ciencia', 'industria', 'diplomacia', 'cultura',
     'infraestrutura', 'estabilidade', 'cooperacao', 'prestigio']
      .map((k) => [k, 100]));
  assert.equal(influenceScore(all100), 100);
  assert.equal(influenceScore({}), 0);
  assert.equal(influenceScore({ economia: 100 }), 18, 'peso da economia é 18%');
  const ov = await overview(A.token);
  const weights = ov.influenceFormula.weights;
  assert.equal(Object.keys(weights).length, 9);
  assert.ok(Math.abs(Object.values(weights).reduce((s, w) => s + w, 0) - 1) < 1e-9,
    'pesos somam 1');
  assert.match(ov.influenceFormula.note, /opt-in/);
  // Sem opt-in, nenhum jogador no ranking; civs rotuladas simulated.
  assert.ok(ov.influenceRanking.length >= 6);
  assert.ok(ov.influenceRanking.every((e) => e.type === 'civ' && e.simulated === true),
    'só civilizações simuladas antes do opt-in');
  for (const entry of ov.influenceRanking) {
    assert.equal(Object.keys(entry.factors).length, 9);
    assert.ok(entry.score > 0 && entry.score <= 100);
  }
  const optIn = await api('/api/geopolitics/influence-opt-in',
    { method: 'PUT', token: A.token, body: { optIn: true } });
  assert.equal(optIn.status, 200);
  assert.equal(optIn.data.influenceOptIn, true);
  const ov2 = await overview(B.token);
  const mine = ov2.influenceRanking.find(
    (e) => e.type === 'player' && e.id === A.user.id);
  assert.ok(mine && mine.simulated === false, 'A aparece após opt-in');
  assert.ok(!ov2.influenceRanking.some(
    (e) => e.type === 'player' && e.id === B.user.id),
    'B sem opt-in não aparece');
  assert.ok(ov2.me.influence.score > 0, 'score próprio sempre visível p/ si');
  assert.equal(Object.keys(ov2.me.influence.factors).length, 9);
});

test('política externa: 1ª troca livre, cooldown de 24h depois', async () => {
  const change = await api('/api/geopolitics/policy',
    { method: 'PUT', token: A.token, body: { policy: 'mediadora' } });
  assert.equal(change.status, 200, JSON.stringify(change.data));
  assert.equal(change.data.foreignPolicy, 'mediadora');
  assert.ok(change.data.effects.estimated.length >= 1);
  assert.ok(change.data.effects.explanation.length > 0);
  const again = await api('/api/geopolitics/policy',
    { method: 'PUT', token: A.token, body: { policy: 'defensiva' } });
  assert.equal(again.status, 409);
  assert.equal(again.data.code, 'policy_cooldown');
  assert.ok(again.data.policyCooldownUntil > Date.now());
  const same = await api('/api/geopolitics/policy',
    { method: 'PUT', token: A.token, body: { policy: 'mediadora' } });
  assert.equal(same.status, 200, 'manter a mesma política não é troca');
  const bad = await api('/api/geopolitics/policy',
    { method: 'PUT', token: A.token, body: { policy: 'guerra_total' } });
  assert.equal(bad.status, 400);
  const ov = await overview(A.token);
  assert.equal(ov.me.foreignPolicy, 'mediadora');
  assert.ok(ov.me.policyChangedAt > 0);
  assert.ok(ov.me.policyCooldownUntil > Date.now());
});

test('investimento defesa/segurança/tecnologia: débito, idempotência, catch-up, teto e trade-offs', async () => {
  // Funções puras de proteção/impacto (redução máxima de 60%).
  assert.equal(protectionPct(100, 100, 100), 60);
  assert.equal(protectionPct(0, 0, 0), 0);
  assert.equal(conflictImpactPct(3, 0), 12);
  assert.equal(conflictImpactPct(3, 60), 4.8);
  assert.equal(conflictImpactPct(3, 100), 4.8, 'proteção acima de 60 não reduz mais');
  assert.equal(conflictImpactPct(1, 50), 2);

  const coinsBefore = await coinsOf(A.token);
  const defense = await api('/api/geopolitics/invest',
    { method: 'POST', token: A.token,
      body: { area: 'defesa', coins: 20000, idempotencyKey: 'inv-def-a' } });
  assert.equal(defense.status, 200, JSON.stringify(defense.data));
  assert.equal(defense.data.spent, 20000);
  assert.ok(defense.data.level > 20 && defense.data.level < 40,
    `retorno decrescente: nível ${defense.data.level}`);
  assert.equal(await coinsOf(A.token), coinsBefore - 20000, 'débito da cidade sincronizada');
  // Replay idempotente: mesmo resultado, sem novo débito.
  const replay = await api('/api/geopolitics/invest',
    { method: 'POST', token: A.token,
      body: { area: 'defesa', coins: 20000, idempotencyKey: 'inv-def-a' } });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.level, defense.data.level);
  assert.equal(await coinsOf(A.token), coinsBefore - 20000, 'sem débito duplicado');
  const conflictKey = await api('/api/geopolitics/invest',
    { method: 'POST', token: A.token,
      body: { area: 'defesa', coins: 999, idempotencyKey: 'inv-def-a' } });
  assert.equal(conflictKey.status, 409, 'mesma chave, outros parâmetros');

  const security = await api('/api/geopolitics/invest',
    { method: 'POST', token: A.token,
      body: { area: 'seguranca', coins: 5000, idempotencyKey: 'inv-seg-a' } });
  assert.equal(security.status, 200);
  assert.ok(security.data.protectionPct > defense.data.protectionPct,
    'segurança também aumenta a proteção');
  assert.match(security.data.effects.estimated.join(' '), /trade-off/);

  const tech = await api('/api/geopolitics/invest',
    { method: 'POST', token: A.token,
      body: { area: 'tecnologia', coins: 10000, idempotencyKey: 'inv-tec-a' } });
  assert.equal(tech.status, 200, JSON.stringify(tech.data));
  assert.ok(tech.data.catchUpMultiplier > 1,
    `catch-up ativo abaixo da mediana: ×${tech.data.catchUpMultiplier}`);
  assert.ok(tech.data.techPoints > 200, 'pontos com multiplicador de catch-up');
  assert.ok(tech.data.techLevel >= 14);

  // B investe pesado em tecnologia: patentes fictícias em marcos.
  const techB = await api('/api/geopolitics/invest',
    { method: 'POST', token: B.token,
      body: { area: 'tecnologia', coins: 50000, idempotencyKey: 'inv-tec-b' } });
  assert.equal(techB.status, 200);
  assert.ok(techB.data.patents.length >= 2,
    `patentes fictícias: ${techB.data.patents.join('; ')}`);
  const ovB = await overview(B.token);
  assert.ok(ovB.techRace.some((e) => e.type === 'civ' && e.simulated === true));
  assert.ok(ovB.me.patents.length >= 2);

  // C: teto de 100 em defesa, gastando só o necessário.
  const cap1 = await api('/api/geopolitics/invest',
    { method: 'POST', token: C.token,
      body: { area: 'defesa', coins: 100000, idempotencyKey: 'inv-def-c1' } });
  assert.equal(cap1.status, 200);
  assert.ok(cap1.data.level > 60 && cap1.data.level < 100);
  const coinsC = await coinsOf(C.token);
  const cap2 = await api('/api/geopolitics/invest',
    { method: 'POST', token: C.token,
      body: { area: 'defesa', coins: 200000, idempotencyKey: 'inv-def-c2' } });
  assert.equal(cap2.status, 200, JSON.stringify(cap2.data));
  assert.equal(cap2.data.level, 100);
  assert.ok(cap2.data.spent < 200000, 'só debitou até o teto');
  assert.equal(await coinsOf(C.token), coinsC - cap2.data.spent);
  const ovC = await overview(C.token);
  assert.match(ovC.me.excessDefenseNote, /Defesa acima de 80/);
  const atCap = await api('/api/geopolitics/invest',
    { method: 'POST', token: C.token,
      body: { area: 'defesa', coins: 1000, idempotencyKey: 'inv-def-c3' } });
  assert.equal(atCap.status, 409, 'no teto não investe mais');

  // D: segurança no teto expõe trade-off de direitos/qualidade de vida.
  const secD = await api('/api/geopolitics/invest',
    { method: 'POST', token: D.token,
      body: { area: 'seguranca', coins: 220000, idempotencyKey: 'inv-seg-d' } });
  assert.equal(secD.status, 200);
  assert.equal(secD.data.level, 100);
  const ovD = await overview(D.token);
  assert.match(ovD.me.excessDefenseNote, /direitos e qualidade de vida/);
  assert.ok(ovD.me.protectionPct <= 60, 'proteção limitada a 60%');
});

test('disputas territoriais: negociada, mediada, arbitrada, compartilhada e entre jogadores', async () => {
  const coinsA = await coinsOf(A.token);
  // Negociada contra civilização simulada (Cordilheira: alto_serra 90%).
  const claim1 = await api('/api/geopolitics/territories/cordilheira-serra/claim',
    { method: 'POST', token: A.token, body: { sharePct: 20 } });
  assert.equal(claim1.status, 201, JSON.stringify(claim1.data));
  assert.equal(claim1.data.granted, false);
  assert.equal(claim1.data.dispute.respondentType, 'civ');
  assert.equal(claim1.data.dispute.proposedShare, 20);
  const negotiated = await api(
    `/api/geopolitics/disputes/${claim1.data.dispute.id}/action`,
    { method: 'POST', token: A.token,
      body: { action: 'negociar', sharePct: 10 } });
  assert.equal(negotiated.status, 200, JSON.stringify(negotiated.data));
  assert.equal(negotiated.data.dispute.status, 'resolved');
  let ov = await overview(A.token);
  assert.equal(territoryOf(ov, 'cordilheira-serra').mySharePct, 10);

  // Mediada: nova reivindicação, mediação divide a parte disputada.
  const claim2 = await api('/api/geopolitics/territories/cordilheira-serra/claim',
    { method: 'POST', token: A.token, body: { sharePct: 30 } });
  assert.equal(claim2.status, 201);
  assert.equal(claim2.data.dispute.proposedShare, 40);
  const mediated = await api(
    `/api/geopolitics/disputes/${claim2.data.dispute.id}/action`,
    { method: 'POST', token: A.token, body: { action: 'mediar' } });
  assert.equal(mediated.status, 200, JSON.stringify(mediated.data));
  assert.equal(mediated.data.dispute.status, 'resolved',
    'civ aceita deterministicamente a divisão mediada');
  ov = await overview(A.token);
  assert.equal(territoryOf(ov, 'cordilheira-serra').mySharePct, 25,
    'mediação: 10 + metade dos 30 disputados');

  // Escalada negociada até A virar maior detentor (respondente jogador).
  for (const [claimShare, negotiateTo] of [[50, 40], [50, 50]]) {
    const claim = await api('/api/geopolitics/territories/cordilheira-serra/claim',
      { method: 'POST', token: A.token, body: { sharePct: claimShare } });
    assert.equal(claim.status, 201, JSON.stringify(claim.data));
    const act = await api(`/api/geopolitics/disputes/${claim.data.dispute.id}/action`,
      { method: 'POST', token: A.token,
        body: { action: 'negociar', sharePct: negotiateTo } });
    assert.equal(act.data.dispute.status, 'resolved', JSON.stringify(act.data));
  }
  ov = await overview(A.token);
  assert.equal(territoryOf(ov, 'cordilheira-serra').mySharePct, 50);

  // B disputa contra A (jogador): A recusa, nada muda.
  const claimB = await api('/api/geopolitics/territories/cordilheira-serra/claim',
    { method: 'POST', token: B.token, body: { sharePct: 20 } });
  assert.equal(claimB.status, 201, JSON.stringify(claimB.data));
  assert.equal(claimB.data.dispute.respondentType, 'player');
  assert.equal(claimB.data.dispute.respondentId, A.user.id);
  const refused = await api(`/api/geopolitics/disputes/${claimB.data.dispute.id}/action`,
    { method: 'POST', token: A.token, body: { action: 'recusar' } });
  assert.equal(refused.data.dispute.status, 'rejected');
  ov = await overview(A.token);
  assert.equal(territoryOf(ov, 'cordilheira-serra').mySharePct, 50,
    'recusa não tira fatia de ninguém');
  // C disputa contra A: A aceita e transfere a fatia acordada.
  const claimC = await api('/api/geopolitics/territories/cordilheira-serra/claim',
    { method: 'POST', token: C.token, body: { sharePct: 15 } });
  assert.equal(claimC.data.dispute.respondentId, A.user.id);
  const accepted = await api(`/api/geopolitics/disputes/${claimC.data.dispute.id}/action`,
    { method: 'POST', token: A.token, body: { action: 'aceitar' } });
  assert.equal(accepted.data.dispute.status, 'resolved');
  const ovC = await overview(C.token);
  assert.equal(territoryOf(ovC, 'cordilheira-serra').mySharePct, 15);
  ov = await overview(A.token);
  assert.equal(territoryOf(ov, 'cordilheira-serra').mySharePct, 35);

  // Arbitrada: B no Bosque Antigo (40/40, livre 20).
  const claimArb = await api('/api/geopolitics/territories/bosque-antigo/claim',
    { method: 'POST', token: B.token, body: { sharePct: 35 } });
  assert.equal(claimArb.status, 201, JSON.stringify(claimArb.data));
  const arbitrated = await api(
    `/api/geopolitics/disputes/${claimArb.data.dispute.id}/action`,
    { method: 'POST', token: B.token, body: { action: 'arbitrar' } });
  assert.equal(arbitrated.data.dispute.status, 'resolved');
  assert.match(arbitrated.data.dispute.resolution, /Arbitragem determinística/);
  const ovB = await overview(B.token);
  const bosqueShare = territoryOf(ovB, 'bosque-antigo').mySharePct;
  assert.ok(bosqueShare > 0 && bosqueShare < 35,
    `arbitragem concedeu parte da fatia: ${bosqueShare}%`);

  // Compartilhada 50/50 da parte disputada: C no Vale das Nascentes.
  const claimShared = await api('/api/geopolitics/territories/vale-nascentes/claim',
    { method: 'POST', token: C.token, body: { sharePct: 30 } });
  assert.equal(claimShared.status, 201, JSON.stringify(claimShared.data));
  const shared = await api(
    `/api/geopolitics/disputes/${claimShared.data.dispute.id}/action`,
    { method: 'POST', token: C.token, body: { action: 'compartilhar' } });
  assert.equal(shared.data.dispute.status, 'resolved');
  assert.match(shared.data.dispute.resolution, /compartilhada 50\/50/);
  const ovC2 = await overview(C.token);
  assert.equal(territoryOf(ovC2, 'vale-nascentes').mySharePct, 15);

  // Fatia livre concedida sem disputa.
  const freeClaim = await api('/api/geopolitics/territories/planalto-ferro/claim',
    { method: 'POST', token: D.token, body: { sharePct: 10 } });
  assert.equal(freeClaim.status, 201, JSON.stringify(freeClaim.data));
  assert.equal(freeClaim.data.granted, true);
  assert.equal(freeClaim.data.dispute, null);
  assert.equal(freeClaim.data.mySharePct, 10);

  // Nenhuma disputa mexeu em moedas/cidade de A.
  assert.equal(await coinsOf(A.token), coinsA,
    'disputas não debitam moedas nem afetam a cidade');
  const map = await api('/api/geopolitics/map');
  for (const t of map.data.territories) {
    assert.ok(t.claims.reduce((s, c) => s + c.sharePct, 0) <= 100,
      `fatias de ${t.id} dentro de 100%`);
  }
});

test('sanção afeta a taxa de exportação no marketplace e cessação reverte', async () => {
  const socOv = await api('/api/society/overview', { token: B.token });
  const ref = socOv.data.referencePrices.materias_primas.price;
  const order = await api('/api/society/market/orders',
    { method: 'POST', token: B.token,
      body: { side: 'sell', resource: 'materias_primas', qty: 300, unitPrice: ref } });
  assert.equal(order.status, 201, JSON.stringify(order.data));
  const buy = (qty) => api(`/api/society/market/orders/${order.data.id}/accept`,
    { method: 'POST', token: A.token, body: { qty } });

  const before = await buy(100);
  assert.equal(before.status, 200, JSON.stringify(before.data));
  assert.equal(before.data.sanctionPct, 0);
  const baseTax = before.data.tax;
  assert.ok(baseTax > 0);

  // C abre sanção intensidade 3 contra B (proteção de B = 0 => 12%).
  const conflict = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: C.token,
      body: { targetType: 'player', targetId: B.user.id, kind: 'sancao',
        intensity: 3, reason: 'Pressão por comércio justo' } });
  assert.equal(conflict.status, 201, JSON.stringify(conflict.data));
  sanctionConflictId = conflict.data.conflict.id;
  assert.equal(conflict.data.conflict.exportImpactPct, 12);
  assert.equal(conflict.data.conflict.kindLabel, 'Sanção econômica');
  assert.ok(conflict.data.effects.estimated.length >= 1);
  const ovB = await overview(B.token);
  assert.equal(ovB.me.exportImpactPct, 12);

  const during = await buy(100);
  assert.equal(during.status, 200, JSON.stringify(during.data));
  assert.equal(during.data.sanctionPct, 12);
  assert.ok(during.data.tax > baseTax,
    `taxa com sanção ${during.data.tax} > taxa base ${baseTax}`);
  assert.equal(during.data.tax,
    Math.floor(during.data.total * (0.05 + 0.12)),
    'sanção somada à taxa como sumidouro transparente');

  // Mediação por terceiro (D) e cessação pelo iniciador revertem.
  const mediate = await api(`/api/geopolitics/conflicts/${sanctionConflictId}/action`,
    { method: 'POST', token: D.token, body: { action: 'mediar' } });
  assert.equal(mediate.data.conflict.status, 'mediacao');
  const cease = await api(`/api/geopolitics/conflicts/${sanctionConflictId}/action`,
    { method: 'POST', token: C.token, body: { action: 'cessar' } });
  assert.equal(cease.data.conflict.status, 'ceased');
  const ovB2 = await overview(B.token);
  assert.equal(ovB2.me.exportImpactPct, 0, 'cessação reverte o efeito');
  const afterCease = await buy(100);
  assert.equal(afterCease.data.sanctionPct, 0);
  assert.equal(afterCease.data.tax, baseTax, 'taxa volta ao normal');

  // Proteção reduz o impacto: D sanciona A (que investiu em defesa/segurança).
  const ovA = await overview(A.token);
  assert.ok(ovA.me.protectionPct > 0);
  const againstA = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: D.token,
      body: { targetType: 'player', targetId: A.user.id, kind: 'embargo',
        intensity: 3, reason: 'Teste de proteção' } });
  assert.equal(againstA.status, 201, JSON.stringify(againstA.data));
  assert.ok(againstA.data.conflict.exportImpactPct < 12,
    'proteção de A reduz o impacto abaixo dos 12% brutos');
  assert.equal(againstA.data.conflict.exportImpactPct,
    conflictImpactPct(3, ovA.me.protectionPct));
  await api(`/api/geopolitics/conflicts/${againstA.data.conflict.id}/action`,
    { method: 'POST', token: D.token, body: { action: 'cessar' } });
});

test('ataque coordenado limitado ao teto, limite de ativos e cooldown do par', async () => {
  // A, B e C sancionam D ao mesmo tempo (intensidade 3 cada).
  const ids = [];
  for (const initiator of [A, B, C]) {
    const res = await api('/api/geopolitics/conflicts',
      { method: 'POST', token: initiator.token,
        body: { targetType: 'player', targetId: D.user.id, kind: 'pressao',
          intensity: 3, reason: 'Pressão coordenada de teste' } });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    ids.push(res.data.conflict.id);
  }
  const ovD = await overview(D.token);
  assert.equal(ovD.me.exportImpactPct, 15,
    'impacto coordenado limitado ao teto de 15%');
  // Duplicado do mesmo par é recusado.
  const duplicate = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: A.token,
      body: { targetType: 'player', targetId: D.user.id, kind: 'tensao',
        intensity: 1, reason: 'duplicado' } });
  assert.equal(duplicate.status, 409);
  // A completa 3 ativos (D + 2 civs); o 4º estoura o limite.
  for (const civId of ['vila_ferro', 'porto_claro']) {
    const res = await api('/api/geopolitics/conflicts',
      { method: 'POST', token: A.token,
        body: { targetType: 'civ', targetId: civId, kind: 'tensao',
          intensity: 1, reason: 'Tensão de teste' } });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    ids.push(res.data.conflict.id);
  }
  const fourth = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: A.token,
      body: { targetType: 'civ', targetId: 'vale_verde', kind: 'tensao',
        intensity: 1, reason: 'quarto' } });
  assert.equal(fourth.status, 429);
  assert.equal(fourth.data.code, 'conflict_limit');
  // Cessa tudo; cooldown de 7 dias impede reabrir contra o mesmo alvo.
  const ceaseA = await api(`/api/geopolitics/conflicts/${ids[0]}/action`,
    { method: 'POST', token: A.token, body: { action: 'cessar' } });
  assert.equal(ceaseA.data.conflict.status, 'ceased');
  const reopen = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: A.token,
      body: { targetType: 'player', targetId: D.user.id, kind: 'tensao',
        intensity: 1, reason: 'cedo demais' } });
  assert.equal(reopen.status, 409);
  assert.equal(reopen.data.code, 'conflict_cooldown');
  for (const [initiator, id] of [[B, ids[1]], [C, ids[2]], [A, ids[3]], [A, ids[4]]]) {
    await api(`/api/geopolitics/conflicts/${id}/action`,
      { method: 'POST', token: initiator.token, body: { action: 'cessar' } });
  }
  const ovD2 = await overview(D.token);
  assert.equal(ovD2.me.exportImpactPct, 0);
});

test('inteligência só com dados públicos/agregados, sem dado privado', async () => {
  const ov = await overview(A.token);
  const intel = ov.intelligence;
  assert.ok(Array.isArray(intel.risks) && intel.risks.length >= 1);
  assert.ok(Array.isArray(intel.alerts));
  assert.ok(Array.isArray(intel.forecasts) && intel.forecasts.length >= 1);
  assert.ok(Array.isArray(intel.routes) && intel.routes.length >= 5);
  for (const item of [...intel.risks, ...intel.forecasts]) {
    assert.ok(item.level && item.title && item.detail && item.uncertainty,
      'risco/previsão com nível, detalhe e incerteza');
  }
  assert.match(intel.note, /nenhum e-mail/);
  const serialized = JSON.stringify(ov);
  assert.ok(!serialized.includes('@exemplo.com'),
    'overview não vaza e-mail de ninguém');
  assert.ok(!serialized.includes('password'), 'sem dados de credencial');
});

test('pactos: civ determinístico, entrada/saída entre jogadores e bônus de defesa', async () => {
  const civPact = await api('/api/geopolitics/pacts',
    { method: 'POST', token: A.token,
      body: { counterpartyType: 'civ', counterpartyId: 'nova_tecnica',
        kind: 'ciencia', durationDays: 30 } });
  assert.equal(civPact.status, 201, JSON.stringify(civPact.data));
  assert.equal(civPact.data.pact.status, 'active',
    'pacto de ciência com civ é aceito deterministicamente');
  assert.ok(civPact.data.pact.endsAt > Date.now());

  const ovBefore = await overview(A.token);
  const proposal = await api('/api/geopolitics/pacts',
    { method: 'POST', token: A.token,
      body: { counterpartyType: 'player', counterpartyId: B.user.id,
        kind: 'defesa', durationDays: 30 } });
  assert.equal(proposal.status, 201, JSON.stringify(proposal.data));
  assert.equal(proposal.data.pact.status, 'pending');
  const accept = await api(`/api/geopolitics/pacts/${proposal.data.pact.id}/action`,
    { method: 'POST', token: B.token, body: { action: 'aceitar' } });
  assert.equal(accept.data.pact.status, 'active');
  const ovDuring = await overview(A.token);
  assert.equal(ovDuring.me.protectionPct,
    Math.min(60, ovBefore.me.protectionPct + 5),
    'pacto de defesa ativo aumenta a proteção em 5 (limitado)');
  const leave = await api(`/api/geopolitics/pacts/${proposal.data.pact.id}/action`,
    { method: 'POST', token: B.token, body: { action: 'sair' } });
  assert.equal(leave.data.pact.status, 'ended');
  const ovAfter = await overview(A.token);
  assert.equal(ovAfter.me.protectionPct, ovBefore.me.protectionPct,
    'sair do pacto remove o bônus sem penalidade');
  // Recusa de pacto entre jogadores.
  const proposal2 = await api('/api/geopolitics/pacts',
    { method: 'POST', token: A.token,
      body: { counterpartyType: 'player', counterpartyId: B.user.id,
        kind: 'comercio', durationDays: 30 } });
  const refuse = await api(`/api/geopolitics/pacts/${proposal2.data.pact.id}/action`,
    { method: 'POST', token: B.token, body: { action: 'recusar' } });
  assert.equal(refuse.data.pact.status, 'rejected');
});

test('assembleia: peso anti-manipulação de conta nova e sem transferência', async () => {
  const coinsA = await coinsOf(A.token);
  const coinsB = await coinsOf(B.token);
  const created = await api('/api/geopolitics/assembly/resolutions',
    { method: 'POST', token: A.token,
      body: { title: 'Ciência aberta para todas as cidades',
        body: 'Compartilhar conhecimento sem transferir recursos.',
        kind: 'ciencia', quorumPct: 50, days: 7 } });
  assert.equal(created.status, 201, JSON.stringify(created.data));
  const rid = created.data.resolution.id;
  const voteA = await api(`/api/geopolitics/assembly/resolutions/${rid}/vote`,
    { method: 'POST', token: A.token, body: { vote: 'sim' } });
  assert.equal(voteA.status, 200, JSON.stringify(voteA.data));
  assert.equal(voteA.data.weight, 0.25, 'conta nova pesa 0,25');
  assert.equal(voteA.data.resolution.myVote, 'sim');
  const voteB = await api(`/api/geopolitics/assembly/resolutions/${rid}/vote`,
    { method: 'POST', token: B.token, body: { vote: 'nao' } });
  assert.equal(voteB.data.weight, 0.25);
  // Um voto por conta: trocar o voto não duplica o peso.
  const revote = await api(`/api/geopolitics/assembly/resolutions/${rid}/vote`,
    { method: 'POST', token: B.token, body: { vote: 'sim' } });
  assert.equal(revote.data.resolution.playerYesWeight, 0.5);
  assert.equal(revote.data.resolution.playerNoWeight, 0);
  const close = await api(`/api/geopolitics/assembly/resolutions/${rid}/close`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(close.status, 200, JSON.stringify(close.data));
  assert.equal(close.data.resolution.status, 'closed');
  assert.match(close.data.resolution.result, /Nenhum recurso foi transferido/);
  assert.ok(close.data.resolution.civYesWeight
    + close.data.resolution.civNoWeight > 0,
    'votos determinísticos das civilizações somados');
  assert.equal(await coinsOf(A.token), coinsA, 'assembleia não move moedas');
  assert.equal(await coinsOf(B.token), coinsB);
  const ov = await overview(A.token);
  assert.ok(ov.assembly.resolutions.some((r) => r.id === rid
    && r.status === 'closed' && r.result));
});

test('crise e ajuda transparente/idempotente; ajuda direta entre jogadores e fundo', async () => {
  const ov = await overview(A.token);
  const crisis = ov.crises[0];
  assert.ok(crisis, 'crise aberta disponível');
  const coinsA = await coinsOf(A.token);
  const aid = await api(`/api/geopolitics/crises/${crisis.id}/aid`,
    { method: 'POST', token: A.token,
      body: { coins: 5000, idempotencyKey: 'ajuda-crise-a' } });
  assert.equal(aid.status, 200, JSON.stringify(aid.data));
  assert.equal(aid.data.crisis.raisedCoins, crisis.raisedCoins + 5000);
  assert.equal(await coinsOf(A.token), coinsA - 5000, 'débito da cidade do doador');
  const replay = await api(`/api/geopolitics/crises/${crisis.id}/aid`,
    { method: 'POST', token: A.token,
      body: { coins: 5000, idempotencyKey: 'ajuda-crise-a' } });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.crisis.raisedCoins, crisis.raisedCoins + 5000,
    'replay idempotente não soma de novo');
  assert.equal(await coinsOf(A.token), coinsA - 5000);
  // Ajuda em recurso conta pelo valor de referência, registrada.
  const aidResource = await api(`/api/geopolitics/crises/${crisis.id}/aid`,
    { method: 'POST', token: B.token,
      body: { resource: 'alimentos', qty: 100, idempotencyKey: 'ajuda-crise-b' } });
  assert.equal(aidResource.status, 200, JSON.stringify(aidResource.data));
  assert.equal(aidResource.data.crisis.raisedCoins,
    crisis.raisedCoins + 5000 + 400, '100 alimentos × preço-base 4');

  // Admin cria crise pequena; ajuda atinge a meta e resolve.
  const adminCrisis = await api('/api/admin/geopolitics/crises',
    { method: 'POST', token: adminToken,
      body: { kind: 'alimentar', title: 'Crise alimentar de teste',
        region: 'Vale Central', severity: 2, goalCoins: 1000, days: 7 } });
  assert.equal(adminCrisis.status, 201, JSON.stringify(adminCrisis.data));
  const resolveAid = await api(
    `/api/geopolitics/crises/${adminCrisis.data.crisis.id}/aid`,
    { method: 'POST', token: C.token,
      body: { coins: 1000, idempotencyKey: 'ajuda-resolve' } });
  assert.equal(resolveAid.data.crisis.status, 'resolved');
  assert.equal(resolveAid.data.crisisResolved, true);

  // Ajuda direta: B recebe moedas + recurso na cidade sincronizada.
  const coinsB = await coinsOf(B.token);
  const pullB = await api('/api/sync', { token: B.token });
  const foodB = pullB.data.save.world.stocks.alimentos;
  const direct = await api('/api/geopolitics/aid',
    { method: 'POST', token: A.token,
      body: { recipientType: 'player', recipientId: B.user.id, coins: 1000,
        resource: 'alimentos', qty: 10, idempotencyKey: 'ajuda-direta-a' } });
  assert.equal(direct.status, 200, JSON.stringify(direct.data));
  assert.equal(await coinsOf(B.token), coinsB + 1000);
  const pullB2 = await api('/api/sync', { token: B.token });
  assert.equal(pullB2.data.save.world.stocks.alimentos, foodB + 10);
  const directReplay = await api('/api/geopolitics/aid',
    { method: 'POST', token: A.token,
      body: { recipientType: 'player', recipientId: B.user.id, coins: 1000,
        resource: 'alimentos', qty: 10, idempotencyKey: 'ajuda-direta-a' } });
  assert.equal(directReplay.status, 200);
  assert.equal(await coinsOf(B.token), coinsB + 1000, 'sem crédito duplicado');
  // Fundo global: sumidouro transparente registrado.
  const fundo = await api('/api/geopolitics/aid',
    { method: 'POST', token: A.token,
      body: { recipientType: 'fundo', coins: 500, idempotencyKey: 'ajuda-fundo-a' } });
  assert.equal(fundo.status, 200);
  assert.equal(fundo.data.recipientName, 'Fundo global de ajuda');
});

test('apelações e admin: overview, decisão, cessação e caps', async () => {
  const appeal = await api('/api/geopolitics/appeals',
    { method: 'POST', token: B.token,
      body: { kind: 'conflito', entityId: sanctionConflictId,
        reason: 'Sanção já cessada; peço registro da revisão.' } });
  assert.equal(appeal.status, 201, JSON.stringify(appeal.data));
  assert.equal(appeal.data.appeal.status, 'open');
  const ovB = await overview(B.token);
  assert.ok(ovB.appeals.some((a) => a.id === appeal.data.appeal.id));

  const noAdmin = await api('/api/admin/geopolitics/overview', { token: A.token });
  assert.equal(noAdmin.status, 403);
  const adminOv = await api('/api/admin/geopolitics/overview', { token: adminToken });
  assert.equal(adminOv.status, 200, JSON.stringify(adminOv.data));
  assert.ok(adminOv.data.counts.openAppeals >= 1);
  assert.ok(adminOv.data.counts.claims >= 8);
  assert.ok(adminOv.data.settings.maxActiveConflicts >= 1);

  const decide = await api(
    `/api/admin/geopolitics/appeals/${appeal.data.appeal.id}/decide`,
    { method: 'POST', token: adminToken,
      body: { decision: 'accept', resolution: 'Revisão registrada.' } });
  assert.equal(decide.status, 200);
  assert.equal(decide.data.status, 'accepted');

  // Admin cessa conflito ativo.
  const conflict = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: A.token,
      body: { targetType: 'civ', targetId: 'ilhas_livres', kind: 'tensao',
        intensity: 1, reason: 'Teste admin' } });
  assert.equal(conflict.status, 201, JSON.stringify(conflict.data));
  const cease = await api(
    `/api/admin/geopolitics/conflicts/${conflict.data.conflict.id}/cease`,
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(cease.data.conflict.status, 'ceased');

  const settings = await api('/api/admin/geopolitics/settings',
    { method: 'POST', token: adminToken,
      body: { maxActiveConflicts: 3, coordinatedImpactCapPct: 15,
        conflictCooldownDays: 7 } });
  assert.equal(settings.status, 200);
  assert.deepEqual(settings.data.settings,
    { maxActiveConflicts: 3, coordinatedImpactCapPct: 15, conflictCooldownDays: 7 });
});

test('simultaneidade: claims, conflitos e ajuda em paralelo sem duplicar', async () => {
  const E = await register('elisa@exemplo.com');
  const F = await register('fabio@exemplo.com');
  const G = await register('gabi@exemplo.com');
  // Arquipélago Serena tem 30% livre: três claims de 20% em paralelo.
  const claims = await Promise.all([E, F, G].map((u) =>
    api('/api/geopolitics/territories/arquipelago-serena/claim',
      { method: 'POST', token: u.token, body: { sharePct: 20 } })));
  assert.ok(claims.every((r) => r.status === 201),
    JSON.stringify(claims.map((r) => r.status)));
  assert.equal(claims.filter((r) => r.data.granted).length, 1,
    'só um recebe a fatia livre; os demais abrem disputa');
  const map = await api('/api/geopolitics/map');
  const arquipelago = map.data.territories.find((t) => t.id === 'arquipelago-serena');
  assert.ok(arquipelago.claims.reduce((s, c) => s + c.sharePct, 0) <= 100);

  // Três conflitos simultâneos contra D: todos registrados, teto aplicado.
  const conflicts = await Promise.all([E, F, G].map((u) =>
    api('/api/geopolitics/conflicts',
      { method: 'POST', token: u.token,
        body: { targetType: 'player', targetId: D.user.id, kind: 'tensao',
          intensity: 3, reason: 'Simultâneo' } })));
  assert.ok(conflicts.every((r) => r.status === 201),
    JSON.stringify(conflicts.map((r) => r.data)));
  assert.equal(new Set(conflicts.map((r) => r.data.conflict.id)).size, 3);
  const ovD = await overview(D.token);
  assert.equal(ovD.me.exportImpactPct, 15, 'teto coordenado mesmo em paralelo');
  for (const [u, r] of [[E, conflicts[0]], [F, conflicts[1]], [G, conflicts[2]]]) {
    await api(`/api/geopolitics/conflicts/${r.data.conflict.id}/action`,
      { method: 'POST', token: u.token, body: { action: 'cessar' } });
  }

  // Mesma chave de idempotência em paralelo: ajuda conta uma vez só.
  const ov = await overview(A.token);
  const crisis = ov.crises[0];
  const coinsA = await coinsOf(A.token);
  const aids = await Promise.all(Array.from({ length: 5 }, () =>
    api(`/api/geopolitics/crises/${crisis.id}/aid`,
      { method: 'POST', token: A.token,
        body: { coins: 100, idempotencyKey: 'ajuda-paralela' } })));
  assert.ok(aids.every((r) => r.status === 200),
    JSON.stringify(aids.map((r) => r.status)));
  const ov2 = await overview(A.token);
  const crisisAfter = ov2.crises.find((c) => c.id === crisis.id);
  assert.equal(crisisAfter.raisedCoins, crisis.raisedCoins + 100);
  assert.equal(await coinsOf(A.token), coinsA - 100);
});

test('migração aditiva, backup/restore com tabelas geo e desempenho do overview', async () => {
  for (const table of ['geo_settings', 'geo_profiles', 'geo_territory_claims',
    'geo_disputes', 'geo_conflicts', 'geo_pacts', 'geo_resolutions',
    'geo_resolution_votes', 'geo_crises', 'geo_aid', 'geo_history',
    'geo_appeals']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  assert.ok(BACKUP_TABLES.indexOf('geo_resolutions')
    < BACKUP_TABLES.indexOf('geo_resolution_votes'), 'pai antes do filho');
  assert.ok(BACKUP_TABLES.indexOf('geo_crises')
    < BACKUP_TABLES.indexOf('geo_aid'), 'crises antes da ajuda');
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 21);
  assert.ok(backup.counts.geo_territory_claims >= 8);
  assert.ok(backup.counts.geo_history >= 1);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const claims = await fresh.all('SELECT id FROM geo_territory_claims');
  assert.equal(claims.length, backup.counts.geo_territory_claims);
  const migrations = await fresh.all(
    'SELECT MAX(version) AS v FROM schema_migrations');
  assert.equal(Number(migrations[0].v), 20);
  await fresh.close();

  const started = Date.now();
  await overview(A.token);
  const elapsed = Date.now() - started;
  console.log(`overview geopolítica: ${elapsed}ms`);
  assert.ok(elapsed < 2000, `overview lento demais: ${elapsed}ms`);
});

test('exclusão de conta encerra conflitos/pactos/disputas e devolve fatias ao pool', async () => {
  const H = await register('helena@exemplo.com');
  const claim = await api('/api/geopolitics/territories/planicie-silicio/claim',
    { method: 'POST', token: H.token, body: { sharePct: 10 } });
  assert.equal(claim.data.granted, true, JSON.stringify(claim.data));
  const conflict = await api('/api/geopolitics/conflicts',
    { method: 'POST', token: H.token,
      body: { targetType: 'player', targetId: A.user.id, kind: 'tensao',
        intensity: 2, reason: 'Antes de excluir' } });
  assert.equal(conflict.status, 201);
  const ovA = await overview(A.token);
  assert.ok(ovA.me.exportImpactPct > 0);
  const del = await api('/api/me', { method: 'DELETE', token: H.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  const ovA2 = await overview(A.token);
  assert.equal(ovA2.me.exportImpactPct, 0, 'conflito encerrado na exclusão');
  const map = await api('/api/geopolitics/map');
  const planicie = map.data.territories.find((t) => t.id === 'planicie-silicio');
  assert.ok(!planicie.claims.some((c) => c.claimantId === H.user.id),
    'fatia do jogador removida, território volta ao pool');
  assert.ok(planicie.freeSharePct >= 10);
});
