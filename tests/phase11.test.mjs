// City Empire — testes da Fase 11 (sociedade global entre jogadores).
// Perfil com privacidade, organizações/governança, contratos/investimentos,
// marketplace internacional (escrow/contraoferta/disputa/avaliação),
// diplomacia, projetos, competições normalizadas, reputação protegida,
// canais, eventos globais, antifraude, novos jogadores, moderação, backup.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { exportBackup, restoreBackup, verifyBackup, BACKUP_TABLES } from '../server/backup.mjs';
import { SCHEMA_VERSION, openDb } from '../server/db.mjs';
import { translateGlossary, ORG_TYPES, COMPETITION_CATEGORIES } from '../server/society.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

let app; let server; let base; let adminToken;
let A; let B; let C;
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
function makeSave({ coins = 50000, raw = 1000, goods = 1000 } = {}) {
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
    body: { email, password: 'senha-forte-123', displayName: email.split('@')[0],
      consent: true } });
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
async function stockOf(token, key) {
  const pull = await api('/api/sync', { token });
  return key === 'raw' || key === 'goods'
    ? pull.data.save.stock[key] : pull.data.save.world.stocks[key];
}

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
});
after(async () => { server.close(); await app.db.close(); });

test('versão 1.17.0-beta, schema v18 e overview honesto da sociedade', async () => {
  assert.equal(BETA_VERSION, '1.21.0-beta');
  assert.equal(SCHEMA_VERSION, 22);
  const version = await api('/api/version');
  assert.equal(version.data.features.globalSociety, true);
  const noAuth = await api('/api/society/overview');
  assert.equal(noAuth.status, 401);
  const ov = await api('/api/society/overview', { token: A.token });
  assert.equal(ov.status, 200, JSON.stringify(ov.data));
  assert.match(ov.data.honestyNote, /poucos jogadores|vazios/);
  assert.ok(ov.data.referencePrices.alimentos.price > 0);
  assert.equal(ov.data.limits.isNewAccount, true, 'conta nova tem proteção');
  assert.ok(ov.data.globalEvents.length >= 1, 'evento global semeado');
  assert.ok(ov.data.profile.tutorial.length >= 6);
});

test('perfil global: personalização segura e privacidade por campo', async () => {
  const put = await api('/api/society/profile/me', { method: 'PUT', token: A.token,
    body: { displayName: 'Ana Prefeita', avatarEmoji: '🚀', avatarColor: '#22c55e',
      title: 'Fundadora', bio: 'Cidade verde e comércio justo.',
      region: 'Teresópolis, RJ', specialization: 'Sustentabilidade',
      privacy: { bio: 'privado', region: 'amigos', stats: 'publico' } } });
  assert.equal(put.status, 200, JSON.stringify(put.data));
  assert.equal(put.data.profile.avatarEmoji, '🚀');
  // Avatar fora da lista segura é ignorado (sem upload livre).
  const bad = await api('/api/society/profile/me', { method: 'PUT', token: A.token,
    body: { avatarEmoji: '<script>', avatarColor: 'red;evil' } });
  assert.equal(bad.data.profile.avatarEmoji, '🚀');
  assert.equal(bad.data.profile.avatarColor, '#22c55e');
  // Bio privada não vaza para estranho; stats públicas aparecem.
  const seenByC = await api(`/api/society/players/${A.user.id}`, { token: C.token });
  assert.equal(seenByC.status, 200);
  assert.equal(seenByC.data.profile.bio, undefined);
  assert.equal(seenByC.data.profile.region, undefined, 'região só p/ amigos');
  assert.ok(seenByC.data.profile.stats, 'stats públicas visíveis');
  assert.ok(seenByC.data.profile.reputation.score >= 0);
  // Bio com golpe/link é filtrada.
  const scam = await api('/api/society/profile/me', { method: 'PUT', token: A.token,
    body: { bio: 'ganhe dinheiro facil clique aqui e ganhe' } });
  assert.equal(scam.status, 400);
});

test('organizações: tipos, múltiplas participações, convite/pedido e papéis', async () => {
  assert.ok(Object.keys(ORG_TYPES).length >= 7);
  const org1 = await api('/api/society/orgs', { method: 'POST', token: A.token,
    body: { name: 'Liga Verde do Comércio', type: 'bloco_comercial',
      visibility: 'request', objectives: 'Comércio justo',
      rules: 'Sem golpes; contratos honrados.' } });
  assert.equal(org1.status, 201, JSON.stringify(org1.data));
  const orgId = org1.data.organization.id;
  assert.equal(org1.data.organization.myRole, 'leader');
  // B pede entrada; A aceita.
  const req = await api(`/api/society/orgs/${orgId}/request`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(req.status, 201);
  const detail = await api(`/api/society/orgs/${orgId}`, { token: A.token });
  assert.equal(detail.data.organization.pendingRequests.length, 1);
  const accept = await api(
    `/api/society/orgs/requests/${detail.data.organization.pendingRequests[0].id}/accept`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(accept.status, 200);
  // B também entra numa segunda organização (múltiplas permitidas).
  const org2 = await api('/api/society/orgs', { method: 'POST', token: B.token,
    body: { name: 'Instituto de Ciência Aberta', type: 'cientifica',
      visibility: 'open' } });
  assert.equal(org2.status, 201);
  const joinOpen = await api(`/api/society/orgs/${org2.data.organization.id}/request`,
    { method: 'POST', token: C.token, body: {} });
  assert.equal(joinOpen.data.joined, true);
  const ovB = await api('/api/society/overview', { token: B.token });
  assert.equal(ovB.data.myOrganizations.length, 2, 'múltiplas organizações');
  // Promoção e transferência de liderança.
  const promote = await api(
    `/api/society/orgs/${orgId}/members/${B.user.id}/promote`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(promote.status, 200);
  // Líder não sai sem transferir.
  const leaveBlocked = await api(`/api/society/orgs/${orgId}/leave`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(leaveBlocked.status, 409);
  // Convite para C.
  const invite = await api(`/api/society/orgs/${orgId}/invite`,
    { method: 'POST', token: A.token, body: { userId: C.user.id } });
  assert.equal(invite.status, 201);
  const acceptInvite = await api(
    `/api/society/orgs/requests/${invite.data.id}/accept`,
    { method: 'POST', token: C.token, body: {} });
  assert.equal(acceptInvite.status, 200);
});

test('governança: proposta com quórum, votação, eleição e sem transferência automática', async () => {
  const orgs = await api('/api/society/orgs', { token: A.token });
  const orgId = orgs.data.organizations.find((o) => o.name.includes('Liga Verde')).id;
  const coinsBefore = await coinsOf(A.token);
  const prop = await api(`/api/society/orgs/${orgId}/proposals`,
    { method: 'POST', token: A.token,
      body: { kind: 'projeto', title: 'Criar centro comercial coletivo',
        body: 'Projeto voluntário da liga.', quorumPct: 50, days: 3,
        payload: { projectTitle: 'Centro Comercial da Liga', goalCoins: 3000,
          projectKind: 'comercial', days: 30, rewardTitle: 'Comerciante da Liga' } } });
  assert.equal(prop.status, 201, JSON.stringify(prop.data));
  const pid = prop.data.id;
  await api(`/api/society/proposals/${pid}/vote`,
    { method: 'POST', token: A.token, body: { vote: 'sim' } });
  await api(`/api/society/proposals/${pid}/vote`,
    { method: 'POST', token: B.token, body: { vote: 'sim' } });
  const close = await api(`/api/society/proposals/${pid}/close`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(close.data.proposal.status, 'passed', JSON.stringify(close.data));
  assert.match(close.data.proposal.result.outcome, /nenhum recurso foi transferido/);
  assert.equal(await coinsOf(A.token), coinsBefore,
    'votação não move moedas de ninguém');
  const projects = await api('/api/society/projects', { token: A.token });
  assert.ok(projects.data.projects.some((p) => p.title === 'Centro Comercial da Liga'),
    'projeto aprovado por votação foi criado');
  // Eleição: C eleita líder.
  const election = await api(`/api/society/orgs/${orgId}/proposals`,
    { method: 'POST', token: A.token,
      body: { kind: 'eleicao', title: 'Eleição de liderança', quorumPct: 50,
        days: 3, payload: { candidates: [B.user.id, C.user.id] } } });
  const eid = election.data.id;
  await api(`/api/society/proposals/${eid}/vote`,
    { method: 'POST', token: A.token, body: { vote: `candidato:${C.user.id}` } });
  await api(`/api/society/proposals/${eid}/vote`,
    { method: 'POST', token: B.token, body: { vote: `candidato:${C.user.id}` } });
  const closeElection = await api(`/api/society/proposals/${eid}/close`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(closeElection.data.proposal.status, 'passed');
  const detail = await api(`/api/society/orgs/${orgId}`, { token: C.token });
  assert.equal(detail.data.organization.myRole, 'leader', 'eleita vira líder');
  // Sem quórum expira sem aplicar.
  const noQuorum = await api(`/api/society/orgs/${orgId}/proposals`,
    { method: 'POST', token: A.token,
      body: { kind: 'regra', title: 'Regra sem apoio', quorumPct: 100, days: 3 } });
  const closeNQ = await api(`/api/society/proposals/${noQuorum.data.id}/close`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(closeNQ.data.proposal.status, 'expired');
});

test('marketplace internacional: escrow, faixa anti-manipulação, compra e taxa', async () => {
  const ov = await api('/api/society/overview', { token: A.token });
  const ref = ov.data.referencePrices.materias_primas.price;
  // Preço manipulado fora da faixa é recusado.
  const badPrice = await api('/api/society/market/orders',
    { method: 'POST', token: A.token,
      body: { side: 'sell', resource: 'materias_primas', qty: 10,
        unitPrice: ref * 10 } });
  assert.equal(badPrice.status, 400);
  assert.equal(badPrice.data.code, 'price_band');
  const rawBefore = await stockOf(A.token, 'raw');
  const order = await api('/api/society/market/orders',
    { method: 'POST', token: A.token,
      body: { side: 'sell', resource: 'materias_primas', qty: 100, unitPrice: ref } });
  assert.equal(order.status, 201, JSON.stringify(order.data));
  assert.equal(await stockOf(A.token, 'raw'), rawBefore - 100, 'estoque em escrow');
  const coinsA = await coinsOf(A.token);
  const coinsB = await coinsOf(B.token);
  const buy = await api(`/api/society/market/orders/${order.data.id}/accept`,
    { method: 'POST', token: B.token, body: { qty: 40 } });
  assert.equal(buy.status, 200, JSON.stringify(buy.data));
  assert.equal(buy.data.remainingQty, 60);
  assert.equal(await coinsOf(B.token), coinsB - buy.data.total);
  assert.equal(await coinsOf(A.token), coinsA + buy.data.total - buy.data.tax);
  assert.ok(buy.data.tax > 0, 'taxa comercial aplicada');
  // Comprar a própria ordem é recusado.
  const own = await api(`/api/society/market/orders/${order.data.id}/accept`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(own.status, 400);
  // Cancelar devolve o escrow restante.
  const cancel = await api(`/api/society/market/orders/${order.data.id}/cancel`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(cancel.status, 200);
  assert.equal(await stockOf(A.token, 'raw'), rawBefore - 40);
});

test('marketplace: ordem de compra, contraoferta aceita e simultaneidade sem duplicar', async () => {
  const ov = await api('/api/society/overview', { token: B.token });
  const ref = ov.data.referencePrices.alimentos.price;
  const coinsB = await coinsOf(B.token);
  const buyOrder = await api('/api/society/market/orders',
    { method: 'POST', token: B.token,
      body: { side: 'buy', resource: 'alimentos', qty: 50, unitPrice: ref } });
  assert.equal(buyOrder.status, 201, JSON.stringify(buyOrder.data));
  assert.equal(await coinsOf(B.token), coinsB - buyOrder.data.total,
    'moedas em escrow na ordem de compra');
  // Contraoferta de A um pouco mais cara (dentro da faixa), B aceita.
  const counter = await api(
    `/api/society/market/orders/${buyOrder.data.id}/counter`,
    { method: 'POST', token: A.token,
      body: { unitPrice: Math.round(ref * 1.2 * 100) / 100, qty: 50 } });
  assert.equal(counter.status, 201, JSON.stringify(counter.data));
  const foodA = await stockOf(A.token, 'alimentos');
  const accept = await api(
    `/api/society/market/counteroffers/${counter.data.id}/accept`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(accept.status, 200, JSON.stringify(accept.data));
  assert.equal(await stockOf(A.token, 'alimentos'), foodA - 50);
  // Simultaneidade: duas compras da mesma ordem de venda, só uma leva tudo.
  const sell = await api('/api/society/market/orders',
    { method: 'POST', token: A.token,
      body: { side: 'sell', resource: 'industriais', qty: 10,
        unitPrice: ov.data.referencePrices.industriais.price } });
  const [r1, r2] = await Promise.all([
    api(`/api/society/market/orders/${sell.data.id}/accept`,
      { method: 'POST', token: B.token, body: { qty: 10 } }),
    api(`/api/society/market/orders/${sell.data.id}/accept`,
      { method: 'POST', token: C.token, body: { qty: 10 } }),
  ]);
  const statuses = [r1.status, r2.status].sort();
  assert.deepEqual(statuses, [200, 409], 'só uma compra vence, sem duplicar');
});

test('avaliação só de transação real, peso limitado e disputa com reembolso admin', async () => {
  const history = await api('/api/society/market', { token: B.token });
  const tx = history.data.history[0];
  assert.ok(tx, 'há transação real no histórico');
  const rate = await api(`/api/society/market/tx/${tx.id}/rate`,
    { method: 'POST', token: B.token, body: { stars: 5, comment: 'Entrega perfeita' } });
  assert.equal(rate.status, 201, JSON.stringify(rate.data));
  assert.ok(rate.data.weight <= 1 && rate.data.weight > 0);
  const rateAgain = await api(`/api/society/market/tx/${tx.id}/rate`,
    { method: 'POST', token: B.token, body: { stars: 1 } });
  assert.equal(rateAgain.status, 409, 'não avalia duas vezes');
  const outsider = await api(`/api/society/market/tx/${tx.id}/rate`,
    { method: 'POST', token: C.token, body: { stars: 1 } });
  assert.ok([403, 409].includes(outsider.status) || tx.buyerId === C.user.id
    || tx.sellerId === C.user.id);
  // Disputa + resolução com reembolso pela moderação.
  const dispute = await api(`/api/society/market/tx/${tx.id}/dispute`,
    { method: 'POST', token: tx.buyerId === B.user.id ? B.token : A.token,
      body: { reason: 'Produto diferente do anunciado', evidence: 'Registro da ordem' } });
  assert.equal(dispute.status, 201, JSON.stringify(dispute.data));
  const buyerToken = tx.buyerId === B.user.id ? B.token
    : tx.buyerId === A.user.id ? A.token : C.token;
  const coinsBefore = await coinsOf(buyerToken);
  const resolve = await api(
    `/api/admin/society/disputes/${dispute.data.id}/resolve`,
    { method: 'POST', token: adminToken,
      body: { decision: 'refund', resolution: 'Evidência confirmada.' } });
  assert.equal(resolve.status, 200, JSON.stringify(resolve.data));
  assert.ok(resolve.data.refunded > 0);
  assert.equal(await coinsOf(buyerToken), coinsBefore + resolve.data.refunded);
});

test('contratos: escrow, entrega em etapas, conclusão e reputação', async () => {
  const ov = await api('/api/society/overview', { token: A.token });
  const ref = ov.data.referencePrices.industriais.price;
  const total = Math.floor(ref * 100);
  const contract = await api('/api/society/contracts',
    { method: 'POST', token: A.token,
      body: { counterpartyId: B.user.id, resource: 'industriais', qty: 100,
        totalPrice: total, stages: 2, penaltyPct: 10, deadlineDays: 7 } });
  assert.equal(contract.status, 201, JSON.stringify(contract.data));
  const coinsA = await coinsOf(A.token);
  const accept = await api(`/api/society/contracts/${contract.data.id}/accept`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(accept.status, 200);
  assert.equal(await coinsOf(A.token), coinsA - total, 'total em escrow');
  const goodsA = await stockOf(A.token, 'goods');
  const deliver1 = await api(`/api/society/contracts/${contract.data.id}/deliver`,
    { method: 'POST', token: B.token, body: { qty: 50 } });
  assert.equal(deliver1.status, 200, JSON.stringify(deliver1.data));
  assert.equal(deliver1.data.completed, false);
  assert.equal(await stockOf(A.token, 'goods'), goodsA + 50);
  const deliver2 = await api(`/api/society/contracts/${contract.data.id}/deliver`,
    { method: 'POST', token: B.token, body: { qty: 50 } });
  assert.equal(deliver2.data.completed, true);
  const repB = await api('/api/society/reputation/me', { token: B.token });
  assert.ok(repB.data.events.some((e) => e.sourceType === 'contrato' && e.delta > 0));
});

test('contrato quebrado: reembolso do escrow + multa limitada + reputação', async () => {
  const ov = await api('/api/society/overview', { token: A.token });
  const total = Math.floor(ov.data.referencePrices.alimentos.price * 50);
  const contract = await api('/api/society/contracts',
    { method: 'POST', token: A.token,
      body: { counterpartyId: C.user.id, resource: 'alimentos', qty: 50,
        totalPrice: total, stages: 1, penaltyPct: 20, deadlineDays: 7 } });
  await api(`/api/society/contracts/${contract.data.id}/accept`,
    { method: 'POST', token: C.token, body: {} });
  const coinsA = await coinsOf(A.token);
  const coinsC = await coinsOf(C.token);
  const brk = await api(`/api/society/contracts/${contract.data.id}/break`,
    { method: 'POST', token: C.token, body: { reason: 'sem estoque' } });
  assert.equal(brk.status, 200, JSON.stringify(brk.data));
  assert.equal(brk.data.refunded, total, 'escrow integral de volta ao comprador');
  assert.equal(brk.data.penaltyPaid, Math.floor(total * 0.2));
  assert.equal(await coinsOf(A.token), coinsA + total + brk.data.penaltyPaid);
  assert.equal(await coinsOf(C.token), coinsC - brk.data.penaltyPaid);
  const repC = await api('/api/society/reputation/me', { token: C.token });
  assert.ok(repC.data.events.some((e) => e.delta === -8));
  // Contestação de reputação + decisão admin reverte.
  const event = repC.data.events.find((e) => e.delta === -8);
  const contest = await api('/api/society/reputation/contest',
    { method: 'POST', token: C.token,
      body: { eventId: event.id, reason: 'Quebra foi combinada com o comprador.' } });
  assert.equal(contest.status, 201);
  const decide = await api(
    `/api/admin/society/rep-contests/${contest.data.id}/decide`,
    { method: 'POST', token: adminToken,
      body: { decision: 'accept', resolution: 'Confirmado com as partes.' } });
  assert.equal(decide.status, 200);
  assert.ok(decide.data.reputation.score > repC.data.reputation.score);
});

test('investimento entre impérios: risco explícito, sem criar recurso do nada', async () => {
  const inv = await api('/api/society/investments',
    { method: 'POST', token: A.token,
      body: { investeeId: B.user.id, amount: 1000, termDays: 7 } });
  assert.equal(inv.status, 201);
  assert.match(inv.data.riskNote, /Sem garantia/);
  const coinsA = await coinsOf(A.token);
  const coinsB = await coinsOf(B.token);
  const accept = await api(`/api/society/investments/${inv.data.id}/accept`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(accept.status, 200);
  assert.equal(await coinsOf(A.token), coinsA - 1000);
  assert.equal(await coinsOf(B.token), coinsB + 1000);
  // Liquidação antecipada pelo investido paga do caixa dele.
  const settle = await api(`/api/society/investments/${inv.data.id}/settle`,
    { method: 'POST', token: B.token, body: {} });
  assert.equal(settle.status, 200, JSON.stringify(settle.data));
  assert.ok(settle.data.paid >= 500 && settle.data.paid <= 1500);
  assert.equal(await coinsOf(A.token), coinsA - 1000 + settle.data.paid);
});

test('diplomacia entre jogadores: tratado comercial reduz taxa e expira/encerra', async () => {
  const treaty = await api('/api/society/treaties',
    { method: 'POST', token: A.token,
      body: { counterpartyId: B.user.id, type: 'comercial', durationDays: 30,
        conditions: { note: 'Taxa reduzida entre nós' } } });
  assert.equal(treaty.status, 201);
  // Contraproposta de B e aceite de A.
  const counter = await api(`/api/society/treaties/${treaty.data.id}/counter`,
    { method: 'POST', token: B.token, body: { durationDays: 60, note: '60 dias' } });
  assert.equal(counter.status, 201);
  const accept = await api(`/api/society/treaties/${counter.data.id}/accept`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(accept.status, 200, JSON.stringify(accept.data));
  assert.equal(accept.data.treaty.status, 'active');
  assert.match(accept.data.treaty.effectNote, /metade/);
  // Trade entre signatários paga metade da taxa.
  const ov = await api('/api/society/overview', { token: A.token });
  const order = await api('/api/society/market/orders',
    { method: 'POST', token: A.token,
      body: { side: 'sell', resource: 'materias_primas', qty: 100,
        unitPrice: ov.data.referencePrices.materias_primas.price } });
  const buy = await api(`/api/society/market/orders/${order.data.id}/accept`,
    { method: 'POST', token: B.token, body: { qty: 100 } });
  assert.equal(buy.status, 200);
  assert.equal(buy.data.taxRate, 0.03, 'taxa 5% → 2,5% arredondada p/ exibição');
  assert.ok(buy.data.tax <= Math.floor(buy.data.total * 0.025) + 1);
  const influence = await api('/api/society/influence', { token: A.token });
  assert.ok(influence.data.ranking.length >= 2);
  const end = await api(`/api/society/treaties/${counter.data.id}/end`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(end.data.status, 'ended');
});

test('projetos coletivos: contribuição idempotente, conclusão e reembolso em expiração', async () => {
  const project = await api('/api/society/projects',
    { method: 'POST', token: A.token,
      body: { kind: 'ambiental', title: 'Parque das Águas', goalCoins: 2000,
        days: 30, rewardTitle: 'Guardião das Águas' } });
  assert.equal(project.status, 201, JSON.stringify(project.data));
  const pid = project.data.project.id;
  const c1 = await api(`/api/society/projects/${pid}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 1200, idempotencyKey: 'proj-a-1' } });
  assert.equal(c1.status, 200, JSON.stringify(c1.data));
  const replay = await api(`/api/society/projects/${pid}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 1200, idempotencyKey: 'proj-a-1' } });
  assert.deepEqual(replay.data.project.raisedCoins, c1.data.project.raisedCoins,
    'mesma chave não duplica contribuição');
  const c2 = await api(`/api/society/projects/${pid}/contribute`,
    { method: 'POST', token: B.token, body: { coins: 800 } });
  assert.equal(c2.data.project.status, 'completed');
  // Projeto que expira reembolsa (prazo mínimo 1 dia: força via banco).
  const exp = await api('/api/society/projects',
    { method: 'POST', token: A.token,
      body: { kind: 'cultural', title: 'Festival que não vingou', goalCoins: 999999,
        days: 1 } });
  const coinsB = await coinsOf(B.token);
  await api(`/api/society/projects/${exp.data.project.id}/contribute`,
    { method: 'POST', token: B.token, body: { coins: 500 } });
  assert.equal(await coinsOf(B.token), coinsB - 500);
  await app.db.run('UPDATE soc_projects SET ends_at = ? WHERE id = ?',
    [Date.now() - 1000, exp.data.project.id]);
  const list = await api('/api/society/projects', { token: B.token });
  assert.ok(!list.data.projects.some((p) => p.id === exp.data.project.id),
    'expirado sai da lista de abertos');
  assert.equal(await coinsOf(B.token), coinsB, 'reembolso integral na expiração');
});

test('competições normalizadas: entrada, fórmula transparente e título cosmético', async () => {
  assert.ok(Object.keys(COMPETITION_CATEGORIES).length >= 9);
  const comps = await api('/api/society/competitions', { token: A.token });
  assert.ok(comps.data.competitions.length >= 9);
  assert.match(comps.data.normalization, /log10/);
  const comp = comps.data.competitions.find((c) => c.category === 'economia');
  const joinA = await api(`/api/society/competitions/${comp.id}/join`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(joinA.status, 200, JSON.stringify(joinA.data));
  assert.ok(joinA.data.score > 0 && joinA.data.rawScore > 0);
  await api(`/api/society/competitions/${comp.id}/join`,
    { method: 'POST', token: B.token, body: {} });
  const earlyClaim = await api(`/api/society/competitions/${comp.id}/claim`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(earlyClaim.status, 409, 'não resgata antes do fim');
  await app.db.run('UPDATE soc_competitions SET ends_at = ? WHERE id = ?',
    [Date.now() - 1000, comp.id]);
  const claim = await api(`/api/society/competitions/${comp.id}/claim`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  assert.ok(claim.data.title);
  assert.match(claim.data.note, /cosmética/);
});

test('canais de organização/grupo, comunicados, filtro, denúncia e bloqueio', async () => {
  const channels = await api('/api/society/channels', { token: A.token });
  assert.ok(channels.data.channels.some((c) => c.kind === 'org'),
    'canal da organização criado automaticamente');
  const group = await api('/api/society/channels',
    { method: 'POST', token: A.token, body: { name: 'Prefeitos do Vale' } });
  assert.equal(group.status, 201);
  const channelId = group.data.channel.id;
  await api(`/api/society/channels/${channelId}/invite`,
    { method: 'POST', token: A.token, body: { userId: B.user.id } });
  const msg = await api(`/api/society/channels/${channelId}/messages`,
    { method: 'POST', token: B.token, body: { body: 'Olá, sociedade!' } });
  assert.equal(msg.status, 201);
  const announcement = await api(`/api/society/channels/${channelId}/messages`,
    { method: 'POST', token: A.token,
      body: { body: 'Comunicado: feira amanhã.', kind: 'announcement' } });
  assert.equal(announcement.status, 201);
  const memberAnnouncement = await api(`/api/society/channels/${channelId}/messages`,
    { method: 'POST', token: B.token,
      body: { body: 'Eu também anuncio', kind: 'announcement' } });
  assert.equal(memberAnnouncement.status, 403, 'só oficiais anunciam');
  const scam = await api(`/api/society/channels/${channelId}/messages`,
    { method: 'POST', token: B.token,
      body: { body: 'pix gratis clique aqui e ganhe' } });
  assert.equal(scam.status, 400, 'filtro anti-golpe');
  const outsider = await api(`/api/society/channels/${channelId}/messages`,
    { token: C.token });
  assert.equal(outsider.status, 403);
  const report = await api(`/api/society/channels/${channelId}/report`,
    { method: 'POST', token: A.token,
      body: { messageId: msg.data.id, reason: 'Teste de denúncia' } });
  assert.equal(report.status, 201);
  const list = await api(`/api/society/channels/${channelId}/messages`,
    { token: A.token });
  assert.equal(list.data.messages.length, 2);
});

test('eventos globais: contribuição opcional idempotente e efeito no mundo', async () => {
  const events = await api('/api/society/global-events', { token: A.token });
  const event = events.data.events.find((e) => e.status === 'open');
  assert.ok(event);
  assert.match(event.note, /opcional/);
  const contribute = await api(
    `/api/society/global-events/${event.id}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 1000, idempotencyKey: 'ge-a-1' } });
  assert.equal(contribute.status, 200, JSON.stringify(contribute.data));
  const replay = await api(`/api/society/global-events/${event.id}/contribute`,
    { method: 'POST', token: A.token,
      body: { coins: 1000, idempotencyKey: 'ge-a-1' } });
  assert.equal(replay.data.event.raisedCoins, contribute.data.event.raisedCoins);
  // Admin cria evento pequeno; conclusão registra no histórico do mundo.
  const small = await api('/api/admin/society/global-events',
    { method: 'POST', token: adminToken,
      body: { kind: 'festival', title: 'Festival de Teste da Sociedade',
        goalCoins: 300, goalContributors: 2, days: 7,
        effect: { market: 'industriais', shockDemand: 1.05 } } });
  assert.equal(small.status, 201);
  await api(`/api/society/global-events/${small.data.event.id}/contribute`,
    { method: 'POST', token: A.token, body: { coins: 200 } });
  const done = await api(
    `/api/society/global-events/${small.data.event.id}/contribute`,
    { method: 'POST', token: B.token, body: { coins: 100 } });
  assert.equal(done.data.event.status, 'completed');
  const world = await api('/api/world?historyLimit=50');
  assert.ok(world.data.history.some((h) => h.title.includes('Festival de Teste')),
    'conclusão registrada no histórico do mundo vivo');
});

test('novos jogadores: tutorial, organizações recomendadas e mentoria', async () => {
  const ov = await api('/api/society/overview', { token: C.token });
  assert.ok(ov.data.recommendedOrganizations.length >= 0);
  assert.match(ov.data.recommendationNote, /transparente/);
  assert.match(ov.data.limits.note, /Proteção de novo jogador/);
  const tutorial = ov.data.profile.tutorial;
  assert.ok(tutorial.find((s) => s.id === 'organizacao').done,
    'tutorial marca passos reais');
  // A vira mentora (reputação suficiente após contratos/projetos).
  const repA = await api('/api/society/reputation/me', { token: A.token });
  if (repA.data.reputation.score < 60) {
    await app.db.run(`INSERT INTO soc_reputation_events
      (user_id, delta, reason, source_type, created_at) VALUES (?, 20, 'ajuste de teste', 'teste', ?)`,
      [A.user.id, Date.now()]);
  }
  const optIn = await api('/api/society/profile/me', { method: 'PUT', token: A.token,
    body: { mentorOptIn: true } });
  assert.equal(optIn.status, 200, JSON.stringify(optIn.data));
  const mentors = await api('/api/society/mentors', { token: C.token });
  assert.ok(mentors.data.mentors.some((m) => m.userId === A.user.id && m.available));
  const request = await api('/api/society/mentorships',
    { method: 'POST', token: C.token, body: { mentorId: A.user.id } });
  assert.equal(request.status, 201);
  const accept = await api(`/api/society/mentorships/${request.data.id}/accept`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(accept.data.status, 'active');
});

test('antifraude: limites de novo jogador, wash trading sinaliza sem punir', async () => {
  // Conta nova não move valor acima do teto por transação.
  const D = await register('duda@exemplo.com');
  const big = await api('/api/society/contracts',
    { method: 'POST', token: D.token,
      body: { counterpartyId: A.user.id, resource: 'estrategicos', qty: 500,
        totalPrice: 60000, stages: 1, penaltyPct: 10, deadlineDays: 7 } });
  assert.ok([400, 429].includes(big.status), JSON.stringify(big.data));
  // Wash trading: várias idas e voltas entre A e B geram flag p/ revisão.
  const ov = await api('/api/society/overview', { token: A.token });
  const ref = ov.data.referencePrices.materias_primas.price;
  for (let i = 0; i < 3; i++) {
    const sellA = await api('/api/society/market/orders',
      { method: 'POST', token: A.token,
        body: { side: 'sell', resource: 'materias_primas', qty: 5, unitPrice: ref } });
    await api(`/api/society/market/orders/${sellA.data.id}/accept`,
      { method: 'POST', token: B.token, body: { qty: 5 } });
    const sellB = await api('/api/society/market/orders',
      { method: 'POST', token: B.token,
        body: { side: 'sell', resource: 'materias_primas', qty: 5, unitPrice: ref } });
    await api(`/api/society/market/orders/${sellB.data.id}/accept`,
      { method: 'POST', token: A.token, body: { qty: 5 } });
  }
  const admin = await api('/api/admin/society/overview', { token: adminToken });
  assert.equal(admin.status, 200);
  assert.ok(admin.data.fraudFlags.some((f) => f.kind === 'wash_trading_suspeito'),
    'heurística sinaliza para revisão humana');
  assert.ok(admin.data.inflation.materias_primas.trades7d > 0);
  // Sem punição automática: A continua operando.
  const stillWorks = await api('/api/society/overview', { token: A.token });
  assert.equal(stillWorks.status, 200);
  // Revisão da flag pelo admin.
  const flag = admin.data.fraudFlags[0];
  const review = await api(`/api/admin/society/fraud-flags/${flag.id}/review`,
    { method: 'POST', token: adminToken, body: { status: 'dismissed' } });
  assert.equal(review.status, 200);
  // Jogador comum não acessa admin da sociedade.
  const forbidden = await api('/api/admin/society/overview', { token: A.token });
  assert.equal(forbidden.status, 403);
  // Investigação de transações.
  const investigation = await api(
    `/api/admin/society/transactions?userId=${A.user.id}`, { token: adminToken });
  assert.ok(investigation.data.transfers.length > 0);
  assert.ok(investigation.data.audit.length > 0);
});

test('admin: taxas configuráveis e suspensão de organização auditadas', async () => {
  const settings = await api('/api/admin/society/settings',
    { method: 'POST', token: adminToken, body: { marketTaxRate: 0.04 } });
  assert.equal(settings.data.settings.marketTaxRate, 0.04);
  await api('/api/admin/society/settings',
    { method: 'POST', token: adminToken, body: { marketTaxRate: 0.05 } });
  const orgs = await api('/api/society/orgs', { token: A.token });
  const org = orgs.data.organizations.find((o) => o.name.includes('Instituto'));
  const suspend = await api(`/api/admin/society/orgs/${org.id}/suspend`,
    { method: 'POST', token: adminToken, body: { reason: 'teste de moderação' } });
  assert.equal(suspend.data.status, 'suspended');
  const joinSuspended = await api(`/api/society/orgs/${org.id}/request`,
    { method: 'POST', token: A.token, body: {} });
  assert.equal(joinSuspended.status, 403);
  const reactivate = await api(`/api/admin/society/orgs/${org.id}/reactivate`,
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(reactivate.data.status, 'active');
});

test('tradução limitada por glossário, sem fingir tradução completa', async () => {
  const direct = translateGlossary('ola obrigado cidade', 'en');
  assert.equal(direct.text, 'hello thank you city');
  assert.match(direct.note, /limitada/);
  const viaApi = await api('/api/society/translate',
    { method: 'POST', token: A.token, body: { text: 'ola mercado', to: 'es' } });
  assert.equal(viaApi.data.text, 'hola mercado');
});

test('backup inclui tabelas da sociedade e restaura íntegro', async () => {
  for (const table of ['soc_profiles', 'soc_orgs', 'soc_contracts',
    'soc_market_tx', 'soc_treaties', 'soc_reputation_events']) {
    assert.ok(BACKUP_TABLES.includes(table), `backup inclui ${table}`);
  }
  const backup = await exportBackup(app.db);
  assert.equal(backup.schemaVersion, 22);
  assert.ok(backup.counts.soc_orgs >= 2);
  assert.equal(verifyBackup(backup).ok, true);
  const fresh = await openDb({ dbPath: ':memory:' });
  const restored = await restoreBackup(fresh, backup);
  assert.equal(restored.ok, true);
  const orgs = await fresh.all('SELECT id FROM soc_orgs');
  assert.ok(orgs.length >= 2);
  await fresh.close();
});

test('carga simultânea: contribuições e ordens em paralelo sem duplicar', async () => {
  const project = await api('/api/society/projects',
    { method: 'POST', token: A.token,
      body: { kind: 'infraestrutura', title: 'Ponte da Carga Simultânea',
        goalCoins: 100000, days: 30 } });
  const pid = project.data.project.id;
  const started = Date.now();
  const results = await Promise.all(Array.from({ length: 20 }, (_, i) =>
    api(`/api/society/projects/${pid}/contribute`,
      { method: 'POST', token: [A, B, C][i % 3].token,
        body: { coins: 100, idempotencyKey: `carga-${i}` } })));
  const elapsed = Date.now() - started;
  console.log(`20 contribuições simultâneas: ${elapsed}ms`);
  assert.ok(results.every((r) => r.status === 200),
    JSON.stringify(results.map((r) => r.status)));
  const list = await api('/api/society/projects', { token: A.token });
  const found = list.data.projects.find((p) => p.id === pid);
  assert.equal(found.raisedCoins, 2000, 'soma exata, sem duplicação nem perda');
  assert.ok(elapsed < 10000, `carga lenta demais: ${elapsed}ms`);
});

test('exclusão de conta encerra escrows sem prender recursos de terceiros', async () => {
  const E = await register('eva@exemplo.com');
  const ov = await api('/api/society/overview', { token: A.token });
  const total = Math.floor(ov.data.referencePrices.alimentos.price * 20);
  const contract = await api('/api/society/contracts',
    { method: 'POST', token: A.token,
      body: { counterpartyId: E.user.id, resource: 'alimentos', qty: 20,
        totalPrice: total, stages: 1, penaltyPct: 10, deadlineDays: 7 } });
  await api(`/api/society/contracts/${contract.data.id}/accept`,
    { method: 'POST', token: E.token, body: {} });
  const coinsA = await coinsOf(A.token);
  const del = await api('/api/me', { method: 'DELETE', token: E.token,
    body: { password: 'senha-forte-123' } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  assert.equal(await coinsOf(A.token), coinsA + total,
    'escrow devolvido ao comprador na exclusão da conta vendedora');
});

test('Postgres (pg-mem): migração v8, organização, ordem e contrato', async () => {
  const { newDb } = await import('pg-mem');
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pgApp = await createApp({ pgPool: new Pool(), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  assert.equal(pgApp.db.dialect, 'postgres');
  const pgServer = pgApp.server;
  await new Promise((resolve) => pgServer.listen(0, '127.0.0.1', resolve));
  const pgBase = `http://127.0.0.1:${pgServer.address().port}`;
  const pgApi = async (path, { method = 'GET', token, body } = {}) => {
    const res = await fetch(pgBase + path, {
      method,
      headers: { 'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, data: await res.json().catch(() => ({})) };
  };
  try {
    const health = await pgApi('/health');
    assert.equal(health.data.schemaVersion, 22);
    const reg = async (email) => {
      const r = await pgApi('/api/auth/register', { method: 'POST',
        body: { email, password: 'senha-forte-123', displayName: email,
          consent: true } });
      assert.equal(r.status, 201, JSON.stringify(r.data));
      const sync = await pgApi('/api/sync', { method: 'POST', token: r.data.token,
        body: { save: makeSave(), baseRevision: 0, idempotencyKey: `pg-${email}` } });
      assert.equal(sync.status, 200, JSON.stringify(sync.data));
      return r.data;
    };
    const u1 = await reg('pg1@exemplo.com');
    const u2 = await reg('pg2@exemplo.com');
    const org = await pgApi('/api/society/orgs', { method: 'POST', token: u1.token,
      body: { name: 'Federação Postgres', type: 'federacao', visibility: 'open' } });
    assert.equal(org.status, 201, JSON.stringify(org.data));
    const join = await pgApi(
      `/api/society/orgs/${org.data.organization.id}/request`,
      { method: 'POST', token: u2.token, body: {} });
    assert.equal(join.data.joined, true);
    const ov = await pgApi('/api/society/overview', { token: u1.token });
    const ref = ov.data.referencePrices.materias_primas.price;
    const order = await pgApi('/api/society/market/orders',
      { method: 'POST', token: u1.token,
        body: { side: 'sell', resource: 'materias_primas', qty: 10, unitPrice: ref } });
    assert.equal(order.status, 201, JSON.stringify(order.data));
    const buy = await pgApi(`/api/society/market/orders/${order.data.id}/accept`,
      { method: 'POST', token: u2.token, body: { qty: 10 } });
    assert.equal(buy.status, 200, JSON.stringify(buy.data));
    const contract = await pgApi('/api/society/contracts',
      { method: 'POST', token: u1.token,
        body: { counterpartyId: u2.user.id, resource: 'alimentos', qty: 10,
          totalPrice: Math.floor(ov.data.referencePrices.alimentos.price * 10),
          stages: 1, penaltyPct: 10, deadlineDays: 7 } });
    assert.equal(contract.status, 201, JSON.stringify(contract.data));
    const accept = await pgApi(`/api/society/contracts/${contract.data.id}/accept`,
      { method: 'POST', token: u2.token, body: {} });
    assert.equal(accept.status, 200);
    const deliver = await pgApi(`/api/society/contracts/${contract.data.id}/deliver`,
      { method: 'POST', token: u2.token, body: { qty: 10 } });
    assert.equal(deliver.data.completed, true);
  } finally {
    pgServer.close();
    await pgApp.db.close();
  }
});
