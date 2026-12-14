// City Empire — testes de integração do backend Fase 3 (servidor real,
// porta efêmera, banco temporário em memória). Cobrem os 21 cenários
// obrigatórios do pedido de Fase 3.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';
import { createOnlineClient, decideSync, defaultApiUrl } from '../src/core/online.js';

let server;
let base;
const ADMIN = { email: 'admin@cityempire.test', password: 'senha-admin-forte' };

before(async () => {
  const app = await createApp({ dbPath: ':memory:', quiet: true, adminEmail: ADMIN.email, adminPassword: ADMIN.password });
  server = app.server;
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

async function api(path, { method = 'GET', token, body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(headers || {}) },
    body: body === undefined ? undefined : (typeof body === 'string' ? body : JSON.stringify(body)),
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, headers: res.headers };
}

let seq = 0;
async function registerUser(name = 'Prefeito') {
  seq += 1;
  const email = `jogador${seq}@exemplo.com`;
  const r = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: `${name} ${seq}`, consent: true } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { ...r.data, email, password: 'senha-forte-123' };
}

function makeSave({ coins = 5000, collected = 0, cityName = 'Nova Aurora' } = {}) {
  const now = Date.now();
  const s = createState(now);
  s.cityName = cityName;
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins;
  s.stats.collected = collected;
  s.population = 10;
  return JSON.parse(serializeState(s, now));
}

async function sync(token, save, baseRevision, idempotencyKey) {
  return api('/api/sync', { method: 'POST', token,
    body: { save, baseRevision, idempotencyKey: idempotencyKey || `k-${Math.random()}` } });
}

test('health, versão beta e jogo servido pelo backend', async () => {
  const health = await api('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.ok, true);
  const version = await api('/api/version');
  assert.equal(version.data.beta, true);
  assert.equal(version.data.features.googleLogin, false); // não fingido
  assert.equal(version.data.features.purchases, false);
  const page = await fetch(base + '/');
  const html = await page.text();
  assert.equal(page.status, 200);
  assert.match(html, /CITY/);
  assert.match(html, /sheet-online/);
  const adminPage = await fetch(base + '/admin');
  assert.equal(adminPage.status, 200);
  assert.match(await adminPage.text(), /Administração/);
});

test('1-2. cadastro (consentimento, duplicado) e login/logout com revogação', async () => {
  const noConsent = await api('/api/auth/register', { method: 'POST',
    body: { email: 'semconsent@exemplo.com', password: 'senha-forte-123' } });
  assert.equal(noConsent.status, 400);
  const user = await registerUser('Ana');
  assert.ok(user.recoveryCode, 'código de recuperação entregue uma vez');
  const dup = await api('/api/auth/register', { method: 'POST',
    body: { email: user.email, password: 'senha-forte-123', consent: true } });
  assert.equal(dup.status, 409);
  const wrong = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: 'senha-errada' } });
  assert.equal(wrong.status, 401);
  const login = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: user.password } });
  assert.equal(login.status, 200);
  const me = await api('/api/me', { token: login.data.token });
  assert.equal(me.data.user.email, user.email);
  const out = await api('/api/auth/logout', { method: 'POST', token: login.data.token, body: {} });
  assert.equal(out.status, 200);
  const afterLogout = await api('/api/me', { token: login.data.token });
  assert.equal(afterLogout.status, 401, 'logout revoga a sessão no servidor');
});

test('3. recuperação por código (uso único, rotaciona, revoga sessões)', async () => {
  const user = await registerUser('Beto');
  const bad = await api('/api/auth/recover', { method: 'POST',
    body: { email: user.email, recoveryCode: 'XXXX-XXXX-XXXX', newPassword: 'nova-senha-123' } });
  assert.equal(bad.status, 401);
  const ok = await api('/api/auth/recover', { method: 'POST',
    body: { email: user.email, recoveryCode: user.recoveryCode, newPassword: 'nova-senha-123' } });
  assert.equal(ok.status, 200);
  assert.ok(ok.data.recoveryCode && ok.data.recoveryCode !== user.recoveryCode);
  const reuse = await api('/api/auth/recover', { method: 'POST',
    body: { email: user.email, recoveryCode: user.recoveryCode, newPassword: 'outra-senha-123' } });
  assert.equal(reuse.status, 401, 'código antigo não funciona de novo');
  const oldSession = await api('/api/me', { token: user.token });
  assert.equal(oldSession.status, 401, 'sessões antigas revogadas');
  const login = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: 'nova-senha-123' } });
  assert.equal(login.status, 200);
});

test('4-5. convidado sincroniza e vincula e-mail preservando o progresso', async () => {
  const guest = await api('/api/auth/guest', { method: 'POST', body: { displayName: 'Convidado Zé' } });
  assert.equal(guest.status, 201);
  assert.equal(guest.data.user.isGuest, true);
  const pushed = await sync(guest.data.token, makeSave({ coins: 7777 }), 0);
  assert.equal(pushed.status, 200);
  assert.equal(pushed.data.revision, 1);
  seq += 1;
  const email = `vinculado${seq}@exemplo.com`;
  const linked = await api('/api/auth/link', { method: 'POST', token: guest.data.token,
    body: { email, password: 'senha-forte-123', consent: true } });
  assert.equal(linked.status, 200);
  assert.equal(linked.data.user.isGuest, false);
  assert.ok(linked.data.recoveryCode);
  const pulled = await api('/api/sync', { token: guest.data.token });
  assert.equal(pulled.data.save.coins, 7777, 'progresso preservado na vinculação');
  const relink = await api('/api/auth/link', { method: 'POST', token: guest.data.token,
    body: { email: 'outro@exemplo.com', password: 'senha-forte-123', consent: true } });
  assert.equal(relink.status, 409);
});

test('6-7-9. sincronização inicial, após alterações e recuperação em outro aparelho', async () => {
  const user = await registerUser('Cida');
  const empty = await api('/api/sync', { token: user.token });
  assert.equal(empty.data.hasCity, false);
  const first = await sync(user.token, makeSave({ coins: 5000 }), 0);
  assert.equal(first.data.revision, 1);
  const second = await sync(user.token, makeSave({ coins: 6200 }), 1);
  assert.equal(second.data.revision, 2);
  // "Outro aparelho": novo login baixa a mesma cidade.
  const login = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: user.password } });
  const pulled = await api('/api/sync', { token: login.data.token });
  assert.equal(pulled.data.revision, 2);
  assert.equal(pulled.data.save.coins, 6200);
  assert.equal(pulled.data.summary.buildings, 3);
  const log = await api('/api/sync/log', { token: user.token });
  assert.ok(log.data.log.length >= 2);
});

test('8. cliente online: online/offline sem fingir conexão + decisão de sync', async () => {
  assert.equal(decideSync({ knownRevision: 2, serverRevision: 2, hasServerCity: true }), 'push');
  assert.equal(decideSync({ knownRevision: 2, serverRevision: 3, hasServerCity: true }), 'conflict');
  assert.equal(decideSync({ knownRevision: 0, serverRevision: 0, hasServerCity: false }), 'push-first');
  assert.equal(defaultApiUrl({ protocol: 'file:', origin: 'null' }), '');
  assert.equal(defaultApiUrl({ protocol: 'https:', origin: 'https://exemplo.com' }), 'https://exemplo.com');

  const memory = new Map();
  const storage = { getItem: (k) => memory.get(k) || null, setItem: (k, v) => memory.set(k, v),
    removeItem: (k) => memory.delete(k) };
  const client = createOnlineClient({ storage, getApiUrl: () => base });
  const health = await client.health();
  assert.equal(health.state, 'online');
  const guest = await client.guest('Cliente Teste');
  assert.equal(guest.ok, true);
  const pushed = await client.push(makeSave({ coins: 4321 }), 0);
  assert.equal(pushed.ok, true);
  assert.equal(client.session.revision, 1);

  const offlineClient = createOnlineClient({ storage, getApiUrl: () => 'http://127.0.0.1:9' });
  const offlineHealth = await offlineClient.health();
  assert.equal(offlineHealth.ok, false);
  assert.equal(offlineHealth.state, 'unavailable');
  const offlinePush = await offlineClient.push(makeSave(), 0);
  assert.equal(offlinePush.ok, false);
  assert.equal(offlinePush.offline, true);
});

test('10-11. conflito 409 sem sobrescrever + idempotência anti-duplicação', async () => {
  const user = await registerUser('Duda');
  const key = 'sync-idempotente-1';
  const first = await sync(user.token, makeSave({ coins: 5000 }), 0, key);
  assert.equal(first.data.revision, 1);
  const replay = await sync(user.token, makeSave({ coins: 9999 }), 0, key);
  assert.equal(replay.status, 200);
  assert.equal(replay.data.revision, 1, 'mesma chave não reaplica nem sobe revisão');
  const pulledAfterReplay = await api('/api/sync', { token: user.token });
  assert.equal(pulledAfterReplay.data.save.coins, 5000, 'replay não duplicou/alterou moedas');

  const stale = await sync(user.token, makeSave({ coins: 1111 }), 0);
  assert.equal(stale.status, 409);
  assert.equal(stale.data.code, 'sync_conflict');
  assert.equal(stale.data.serverRevision, 1);
  assert.equal(stale.data.serverSummary.coins, 5000);
  const stillThere = await api('/api/sync', { token: user.token });
  assert.equal(stillThere.data.save.coins, 5000, 'conflito não sobrescreve em silêncio');
  // Jogador escolhe manter o local: força com a revisão do servidor.
  const forced = await sync(user.token, makeSave({ coins: 1111 }), stale.data.serverRevision);
  assert.equal(forced.status, 200);
  assert.equal(forced.data.revision, 2);
});

test('12. evento online: relógio do servidor, progresso, resgate único e ranking', async () => {
  const user = await registerUser('Enzo');
  await sync(user.token, makeSave({ coins: 5000, collected: 0 }), 0);
  const events = await api('/api/events', { token: user.token });
  assert.ok(events.data.events.length >= 1);
  const event = events.data.events.find((e) => e.status === 'active');
  assert.ok(event, 'evento semeado ativo');
  const join = await api(`/api/events/${event.id}/join`, { method: 'POST', token: user.token, body: {} });
  assert.equal(join.status, 200);
  const earlyClaim = await api(`/api/events/${event.id}/claim`, { method: 'POST', token: user.token,
    body: { idempotencyKey: 'claim-cedo' } });
  assert.equal(earlyClaim.status, 409, 'sem objetivo cumprido não resgata');
  await sync(user.token, makeSave({ coins: 5000, collected: 600 }), 1);
  const claim = await api(`/api/events/${event.id}/claim`, { method: 'POST', token: user.token,
    body: { idempotencyKey: 'claim-evento-1' } });
  assert.equal(claim.status, 200, JSON.stringify(claim.data));
  assert.equal(claim.data.reward.coins, event.reward.coins);
  const replay = await api(`/api/events/${event.id}/claim`, { method: 'POST', token: user.token,
    body: { idempotencyKey: 'claim-evento-1' } });
  assert.equal(replay.status, 200);
  assert.equal(replay.data.revision, claim.data.revision, 'resgate idempotente não credita duas vezes');
  const again = await api(`/api/events/${event.id}/claim`, { method: 'POST', token: user.token,
    body: { idempotencyKey: 'claim-evento-2' } });
  assert.equal(again.status, 409, 'segundo resgate com outra chave é recusado');
  const pulled = await api('/api/sync', { token: user.token });
  assert.equal(pulled.data.save.coins, 5000 + event.reward.coins, 'recompensa creditada uma vez na nuvem');
  const ranking = await api(`/api/events/${event.id}/ranking`, { token: user.token });
  assert.ok(ranking.data.ranking.some((r) => r.userId === user.user.id));
});

test('13-14. social: busca, amizade, visita somente leitura, presente com limite', async () => {
  const a = await registerUser('Fabio');
  const b = await registerUser('Gabi');
  await sync(a.token, makeSave({ cityName: 'Cidade do Fabio' }), 0);
  await sync(b.token, makeSave({ coins: 3000, cityName: 'Cidade da Gabi' }), 0);

  const search = await api('/api/players/search?q=Gabi', { token: a.token });
  assert.ok(search.data.players.some((p) => p.userId === b.user.id));

  const beforeVisit = await api('/api/sync', { token: b.token });
  const visit = await api(`/api/players/${b.user.id}/city`, { token: a.token });
  assert.equal(visit.status, 200);
  assert.equal(visit.data.readOnly, true);
  assert.equal(visit.data.city.buildings.length, 3);
  const afterVisit = await api('/api/sync', { token: b.token });
  assert.equal(afterVisit.data.revision, beforeVisit.data.revision, 'visita não modifica a cidade');

  const request = await api('/api/friends/request', { method: 'POST', token: a.token, body: { userId: b.user.id } });
  assert.equal(request.status, 201);
  const dupRequest = await api('/api/friends/request', { method: 'POST', token: a.token, body: { userId: b.user.id } });
  assert.equal(dupRequest.status, 409);
  const friendsB = await api('/api/friends', { token: b.token });
  assert.equal(friendsB.data.incoming.length, 1);
  const accept = await api(`/api/friends/${request.data.id}/accept`, { method: 'POST', token: b.token, body: {} });
  assert.equal(accept.status, 200);
  const friendsA = await api('/api/friends', { token: a.token });
  assert.equal(friendsA.data.friends.length, 1);

  const gift = await api('/api/gifts', { method: 'POST', token: a.token, body: { receiverId: b.user.id } });
  assert.equal(gift.status, 201);
  const giftAgain = await api('/api/gifts', { method: 'POST', token: a.token, body: { receiverId: b.user.id } });
  assert.equal(giftAgain.status, 409, 'um presente por dia para o mesmo jogador');
  const giftsB = await api('/api/gifts', { token: b.token });
  assert.equal(giftsB.data.gifts.length, 1);
  const claim = await api(`/api/gifts/${gift.data.id}/claim`, { method: 'POST', token: b.token, body: {} });
  assert.equal(claim.status, 200);
  const claimAgain = await api(`/api/gifts/${gift.data.id}/claim`, { method: 'POST', token: b.token, body: {} });
  assert.equal(claimAgain.status, 409);
  const pulledB = await api('/api/sync', { token: b.token });
  assert.equal(pulledB.data.save.coins, 3100, 'presente creditado uma vez');
});

test('privacidade, bloqueio e denúncia', async () => {
  const a = await registerUser('Heitor');
  const b = await registerUser('Iris');
  await sync(b.token, makeSave({ cityName: 'Cidade Secreta' }), 0);
  const priv = await api('/api/me/profile', { method: 'PUT', token: b.token, body: { publicProfile: false } });
  assert.equal(priv.status, 200);
  const visitPrivate = await api(`/api/players/${b.user.id}/city`, { token: a.token });
  assert.equal(visitPrivate.status, 403);
  const search = await api('/api/players/search?q=Iris', { token: a.token });
  assert.ok(!search.data.players.some((p) => p.userId === b.user.id), 'perfil privado fora da busca');
  const report = await api(`/api/players/${b.user.id}/report`, { method: 'POST', token: a.token,
    body: { reason: 'Teste de denúncia' } });
  assert.equal(report.status, 201);
  const block = await api(`/api/players/${b.user.id}/block`, { method: 'POST', token: a.token, body: {} });
  assert.equal(block.status, 200);
  const giftBlocked = await api('/api/gifts', { method: 'POST', token: a.token, body: { receiverId: b.user.id } });
  assert.equal(giftBlocked.status, 403);
  const unblock = await api(`/api/players/${b.user.id}/block`, { method: 'DELETE', token: a.token, body: {} });
  assert.equal(unblock.status, 200);
});

test('15. rankings validados pelo servidor', async () => {
  const user = await registerUser('Joao Ranking');
  await sync(user.token, makeSave({ coins: 9000, cityName: 'Cidade Ranking' }), 0);
  for (const kind of ['level', 'population', 'development', 'economy', 'achievements']) {
    const r = await api(`/api/rankings/${kind}`, { token: user.token });
    assert.equal(r.status, 200, kind);
    assert.ok(Array.isArray(r.data.ranking));
  }
  const economy = await api('/api/rankings/economy', { token: user.token });
  assert.ok(economy.data.ranking.some((row) => row.cityName === 'Cidade Ranking'));
});

test('16. notificações: caixa, preferências respeitadas e leitura', async () => {
  const a = await registerUser('Karla');
  const b = await registerUser('Leo');
  await sync(b.token, makeSave(), 0);
  await api('/api/gifts', { method: 'POST', token: a.token, body: { receiverId: b.user.id } });
  const notifs = await api('/api/notifications', { token: b.token });
  assert.ok(notifs.data.notifications.some((n) => n.kind === 'reward'));
  const prefs = await api('/api/notifications/prefs', { method: 'PUT', token: b.token,
    body: { rewards: false, events: true } });
  assert.equal(prefs.data.prefs.rewards, false);
  assert.equal(prefs.data.pushAndroid, false, 'push Android não é fingido');
  const c = await registerUser('Mia');
  await api('/api/gifts', { method: 'POST', token: c.token, body: { receiverId: b.user.id } });
  const notifsAfter = await api('/api/notifications', { token: b.token });
  assert.equal(notifsAfter.data.notifications.filter((n) => n.kind === 'reward').length, 1,
    'preferência desligada suprime nova notificação');
  const read = await api('/api/notifications/read', { method: 'POST', token: b.token, body: {} });
  assert.equal(read.status, 200);
  const afterRead = await api('/api/notifications', { token: b.token });
  assert.ok(afterRead.data.notifications.every((n) => n.readAt));
});

test('notícias e tickets de suporte/feedback', async () => {
  const user = await registerUser('Nina');
  const news = await api('/api/news', { token: user.token });
  assert.ok(news.data.news.length >= 1);
  const ticket = await api('/api/tickets', { method: 'POST', token: user.token,
    body: { kind: 'feedback', subject: 'Feedback do beta', body: 'O painel online abriu bem.' } });
  assert.equal(ticket.status, 201);
  const mine = await api('/api/tickets', { token: user.token });
  assert.equal(mine.data.tickets.length, 1);
  const detail = await api(`/api/tickets/${ticket.data.id}`, { token: user.token });
  assert.equal(detail.data.messages.length, 1);
  const other = await registerUser('Otavio');
  const forbidden = await api(`/api/tickets/${ticket.data.id}`, { token: other.token });
  assert.equal(forbidden.status, 404, 'ticket de outro jogador não vaza');
});

test('17-18. painel admin: permissões, gestão completa e auditoria', async () => {
  const player = await registerUser('Paula');
  const forbidden = await api('/api/admin/overview', { token: player.token });
  assert.equal(forbidden.status, 403, 'jogador comum não acessa admin');

  const adminLogin = await api('/api/auth/login', { method: 'POST',
    body: { email: ADMIN.email, password: ADMIN.password } });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.data.user.role, 'admin');
  const token = adminLogin.data.token;

  const overview = await api('/api/admin/overview', { token });
  assert.equal(overview.status, 200);
  assert.ok(overview.data.users >= 2);
  const metrics = await api('/api/admin/metrics', { token });
  assert.ok(metrics.data.requests > 0);
  const users = await api('/api/admin/users', { token });
  assert.ok(users.data.users.length >= 2);
  const cities = await api('/api/admin/cities', { token });
  assert.ok(Array.isArray(cities.data.cities));

  const future = await api('/api/admin/events', { method: 'POST', token, body: {
    title: 'Evento Futuro Teste', description: 'Ainda não começou', metric: 'built', target: 5,
    rewardCoins: 100, rewardGems: 0, rewardTokens: 0,
    startsAt: Date.now() + 24 * 3600_000, endsAt: Date.now() + 48 * 3600_000 } });
  assert.equal(future.status, 201);
  assert.equal(future.data.event.status, 'upcoming');
  const joinFuture = await api(`/api/events/${future.data.event.id}/join`,
    { method: 'POST', token: player.token, body: {} });
  assert.equal(joinFuture.status, 409, 'relógio do servidor manda: evento futuro não entra');
  const close = await api(`/api/admin/events/${future.data.event.id}/close`,
    { method: 'POST', token, body: {} });
  assert.equal(close.status, 200);

  const news = await api('/api/admin/news', { method: 'POST', token,
    body: { kind: 'maintenance', title: 'Manutenção programada', body: 'Teste.' } });
  assert.equal(news.status, 201);
  const publicNews = await api('/api/news', { token: player.token });
  assert.ok(publicNews.data.news.some((n) => n.title === 'Manutenção programada'));

  const missions = await api('/api/admin/missions', { token });
  assert.ok(missions.data.missions.length > 0);
  const purchases = await api('/api/admin/purchases', { token });
  assert.deepEqual(purchases.data.purchases, []);
  assert.match(purchases.data.note, /Nenhuma compra real/);

  const ticket = await api('/api/tickets', { method: 'POST', token: player.token,
    body: { kind: 'support', subject: 'Preciso de ajuda', body: 'Como sincronizo?' } });
  const reply = await api(`/api/tickets/${ticket.data.id}/messages`, { method: 'POST', token,
    body: { body: 'Toque em Sincronizar agora no painel Online.' } });
  assert.equal(reply.status, 201);
  const detail = await api(`/api/tickets/${ticket.data.id}`, { token: player.token });
  assert.equal(detail.data.messages.length, 2);
  assert.equal(detail.data.ticket.status, 'answered');

  const reports = await api('/api/admin/reports', { token });
  assert.ok(reports.data.reports.length >= 1);
  const resolve = await api(`/api/admin/reports/${reports.data.reports[0].id}/resolve`,
    { method: 'POST', token, body: {} });
  assert.equal(resolve.status, 200);
  const auditLog = await api('/api/admin/audit', { token });
  assert.ok(auditLog.data.audit.some((a) => a.action === 'admin.news.create'));
});

test('19. segurança das APIs: sem token, token inválido, save adulterado, corpo gigante', async () => {
  const noToken = await api('/api/me');
  assert.equal(noToken.status, 401);
  const badToken = await api('/api/me', { token: 'token-inventado' });
  assert.equal(badToken.status, 401);

  const user = await registerUser('Rafa');
  const tampered = makeSave({ coins: 999_999_999 });
  const rejected = await sync(user.token, tampered, 0);
  assert.equal(rejected.status, 422);
  assert.ok(rejected.data.problems.length >= 1);
  const negative = await sync(user.token, makeSave({ coins: -50 }), 0);
  assert.equal(negative.status, 422);
  const futureClock = makeSave();
  futureClock.maxSeen = Date.now() + 30 * 24 * 3600_000;
  const futureRejected = await sync(user.token, futureClock, 0);
  assert.equal(futureRejected.status, 422, 'relógio muito no futuro é rejeitado');
  const pulled = await api('/api/sync', { token: user.token });
  assert.equal(pulled.data.hasCity, false, 'save adulterado não foi gravado');

  const giant = await api('/api/auth/login', { method: 'POST',
    body: JSON.stringify({ email: 'a@b.com', password: 'x'.repeat(1_100_000) }) });
  assert.equal(giant.status, 413);
  const badJson = await api('/api/auth/login', { method: 'POST', body: '{quebrado' });
  assert.equal(badJson.status, 400);
});

test('19b. rate limit nas rotas de autenticação', async () => {
  const app = await createApp({ dbPath: ':memory:', quiet: true, authRateLimit: 3 });
  const srv = app.server;
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${srv.address().port}/api/auth/login`;
  let lastStatus = 0;
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'alvo@exemplo.com', password: 'errada' }) });
    lastStatus = res.status;
    await res.text();
  }
  assert.equal(lastStatus, 429);
  srv.close();
});

test('20. exclusão de conta apaga dados e cidade (LGPD) + exportação', async () => {
  const user = await registerUser('Sara');
  await sync(user.token, makeSave(), 0);
  const exported = await api('/api/me/export', { token: user.token });
  assert.equal(exported.status, 200);
  assert.equal(exported.data.user.email, user.email);
  assert.ok(exported.data.city.save);
  const wrongPass = await api('/api/me', { method: 'DELETE', token: user.token,
    body: { password: 'errada' } });
  assert.equal(wrongPass.status, 401);
  const deleted = await api('/api/me', { method: 'DELETE', token: user.token,
    body: { password: user.password } });
  assert.equal(deleted.status, 200);
  const loginAfter = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: user.password } });
  assert.equal(loginAfter.status, 401);
  const meAfter = await api('/api/me', { token: user.token });
  assert.equal(meAfter.status, 401);
});

test('21. compatibilidade: save antigo da Fase 1 (v1) sincroniza e migra', async () => {
  const user = await registerUser('Tiago');
  const now = Date.now();
  const v1Save = {
    version: 1, coins: 4321, gems: 55, territory: 0, gridSize: 8,
    buildings: [
      { id: 1, type: 'prefeitura', x: 3, y: 3, level: 1, pendingLevel: 0, placedAt: now - 1000, readyAt: now - 1000, stored: 0, invested: 0 },
      { id: 2, type: 'residencia', x: 1, y: 1, level: 2, pendingLevel: 0, placedAt: now - 1000, readyAt: now - 1000, stored: 5, invested: 100 },
    ],
    freeResidenceUsed: true, missionsClaimed: [],
    stats: { built: 2, collected: 100, upgraded: 1, expansions: 0, demolished: 0, builtByType: {} },
    tutorialDone: true, soundOn: true, createdAt: now - 86400000,
    lastSeen: now, lastTick: now, maxSeen: now,
  };
  const pushed = await sync(user.token, v1Save, 0);
  assert.equal(pushed.status, 200, JSON.stringify(pushed.data));
  const pulled = await api('/api/sync', { token: user.token });
  assert.equal(pulled.data.save.version, 3, 'migrado para a versão atual');
  assert.equal(pulled.data.save.coins, 4321, 'sem perder moedas');
  assert.equal(pulled.data.save.buildings.length, 2);
});
