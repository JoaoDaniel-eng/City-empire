// City Empire — testes da Fase 7 (PWA, site oficial, códigos promocionais,
// fidelidade saudável, cross-platform e métricas de negócio).
// Servidor real em porta efêmera + SQLite temporário, e um segundo servidor
// sobre Postgres emulado (pg-mem) p/ validar a migração v5 nos dois motores.
// Nenhum número aqui é métrica de produção: são contas de teste locais.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { newDb } from 'pg-mem';
import { createApp, BETA_VERSION, MIN_CLIENT_VERSION, compareVersions } from '../server/app.mjs';
import { computeLoyalty, LOYALTY_MILESTONES } from '../server/loyalty.mjs';
import { exportBackup } from '../server/backup.mjs';
import { CLIENT_VERSION, checkCompatibility, compareVersions as clientCompare }
  from '../src/core/online.js';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';
import { CITY_THEMES } from '../src/data/buildings.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const DAY = 24 * 3600 * 1000;
let server; let base; let appRef; let tmpDir;
const ADMIN = { email: 'fase7@cityempire.test', password: 'senha-admin-forte' };
let adminToken = '';

before(async () => {
  tmpDir = mkdtempSync(join(tmpdir(), 'city-empire-f7-'));
  appRef = await createApp({
    dbPath: join(tmpDir, 'test.db'), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password,
    environment: 'test', backupDir: join(tmpDir, 'backups'),
  });
  server = appRef.server;
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const login = await api('/api/auth/login', { method: 'POST', body: ADMIN });
  adminToken = login.data.token;
});
after(async () => {
  server.close();
  await appRef.close();
  rmSync(tmpDir, { recursive: true, force: true });
});

async function api(path, { method = 'GET', token, body, headers } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(headers || {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, headers: res.headers,
    data: await res.json().catch(() => ({})) };
}
async function raw(path) {
  const res = await fetch(base + path);
  return { status: res.status, headers: res.headers, text: await res.text() };
}
let seq = 0;
async function registerUser(name = 'Prefeito') {
  seq += 1;
  const email = `f7-${seq}@exemplo.com`;
  const r = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: `${name} ${seq}`, consent: true } });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return { ...r.data, email, password: 'senha-forte-123' };
}
function makeSave(coins = 5000, gems = 100) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = coins; s.gems = gems; s.population = 10;
  return JSON.parse(serializeState(s, now));
}
const sync = (token, save, baseRevision, headers) => api('/api/sync', {
  method: 'POST', token, headers,
  body: { save, baseRevision, idempotencyKey: `f7-${Math.random()}` } });
async function adminCreatePromo(body) {
  const r = await api('/api/admin/promo', { method: 'POST', token: adminToken, body });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  return r.data.promo;
}

test('F7 versão 1.13.0-beta consistente (package, servidor, cliente) e compatibilidade exposta', async () => {
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.version, '1.13.0-beta');
  assert.equal(BETA_VERSION, '1.13.0-beta');
  assert.equal(CLIENT_VERSION, '1.13.0-beta');
  assert.ok(pkg.scripts.test.includes('tests/phase7.test.mjs'));
  const version = await api('/api/version');
  assert.equal(version.data.version, '1.13.0-beta');
  assert.equal(version.data.latestClientVersion, '1.13.0-beta');
  assert.equal(version.data.minClientVersion, MIN_CLIENT_VERSION);
  assert.equal(version.data.features.pwa, true);
  assert.equal(version.data.features.promoCodes, true);
  assert.equal(version.data.features.purchases, false, 'compras seguem honestamente inativas');
  const health = await api('/health');
  assert.equal(health.data.schemaVersion, 14);
  assert.equal(health.data.minClientVersion, MIN_CLIENT_VERSION);
  assert.equal(compareVersions('1.6.0-beta', '1.1.0-beta'), 1);
  assert.equal(clientCompare('1.0.0', '1.1.0-beta'), -1);
  assert.equal(checkCompatibility('1.13.0-beta', version.data), 'ok');
  assert.equal(checkCompatibility('1.1.0-beta', version.data), 'update-available');
  assert.equal(checkCompatibility('1.0.0-beta', version.data), 'update-required');
});

test('F7 PWA: manifest, service worker versionado, ícones e botão de instalação', async () => {
  const manifest = await raw('/manifest.webmanifest');
  assert.equal(manifest.status, 200);
  assert.match(manifest.headers.get('content-type'), /manifest\+json/);
  const parsed = JSON.parse(manifest.text);
  assert.equal(parsed.name, 'City Empire — Construa seu império');
  assert.equal(parsed.display, 'standalone');
  assert.equal(parsed.start_url, '/');
  assert.equal(parsed.theme_color, '#1971c2');
  const iconSizes = parsed.icons.map((i) => `${i.sizes}:${i.purpose}`);
  assert.ok(iconSizes.includes('192x192:any'));
  assert.ok(iconSizes.includes('512x512:any'));
  assert.ok(iconSizes.includes('512x512:maskable'));
  for (const icon of parsed.icons) {
    const res = await fetch(base + icon.src);
    assert.equal(res.status, 200, icon.src);
    assert.match(res.headers.get('content-type'), /image\/png/);
    const buf = Buffer.from(await res.arrayBuffer());
    assert.equal(buf.subarray(1, 4).toString(), 'PNG');
  }
  const sw = await raw('/sw.js');
  assert.equal(sw.status, 200);
  assert.match(sw.headers.get('content-type'), /javascript/);
  assert.equal(sw.headers.get('cache-control'), 'no-cache');
  assert.ok(sw.text.includes("const VERSION = '1.13.0-beta'"), 'cache versionado pela versão');
  assert.ok(sw.text.includes('city-empire-shell-'));
  assert.ok(sw.text.includes('skipWaiting') && sw.text.includes('clients.claim'));
  assert.ok(sw.text.includes("url.pathname.startsWith('/api/')"), 'API nunca é cacheada');
  assert.ok(!sw.text.includes('__CE_VERSION__'), 'placeholder substituído');
  // Build inclui manifest/sw na raiz (hospedagem estática).
  assert.ok(existsSync(join(root, 'manifest.webmanifest')));
  const rootSw = readFileSync(join(root, 'sw.js'), 'utf8');
  assert.ok(rootSw.includes('1.13.0-beta'));
  // Jogo: meta tags + botão instalar; manifest NÃO é link estático (o
  // arquivo único em file: não pode depender dele — é injetado via JS).
  const game = await raw('/');
  assert.equal(game.status, 200);
  assert.ok(game.text.includes('id="btn-install"'));
  assert.ok(game.text.includes('beforeinstallprompt'));
  assert.ok(game.text.includes('apple-mobile-web-app-capable'));
  assert.ok(game.text.includes('property="og:title"'));
  assert.ok(!game.text.includes('<link rel="manifest"'),
    'single-file não referencia manifest estaticamente');
  assert.ok(game.text.includes('1.13.0-beta'));
});

test('F7 site oficial /sobre (+ /site), privacidade, termos, suporte e capturas reais', async () => {
  for (const path of ['/sobre', '/site']) {
    const page = await raw(path);
    assert.equal(page.status, 200, path);
    assert.match(page.headers.get('content-type'), /text\/html/);
    assert.ok(page.text.includes('<title>City Empire — Construa seu império'));
    assert.ok(page.text.includes('name="description"'));
    assert.ok(page.text.includes('property="og:image"'));
    assert.ok(page.text.includes('href="/"'), 'botão Jogar');
    assert.ok(page.text.includes('53 prédios'));
    assert.ok(page.text.includes('até 4 cidades'));
    assert.ok(page.text.includes('alianças'));
    assert.ok(page.text.includes('href="/privacidade"'));
    assert.ok(page.text.includes('href="/termos"'));
    assert.ok(page.text.includes('href="/suporte"'));
    assert.ok(page.text.includes('/sobre-assets/30-mapa-terreno-futurista.png'));
    assert.ok(page.text.includes('/api/public/stats'), 'estatísticas reais via API pública');
    assert.ok(!/https:\/\/(?!city-empire)/.test(page.text.replace(/https:\/\/seu-servico[^"']*/g, '')),
      'sem dependências externas');
  }
  const shot = await fetch(`${base}/sobre-assets/31-painel-imperio.png`);
  assert.equal(shot.status, 200);
  assert.match(shot.headers.get('content-type'), /image\/png/);
  // Captura do painel admin nunca é pública; traversal também não.
  assert.equal((await raw('/sobre-assets/23-admin-login.png')).status, 404);
  assert.equal((await raw('/sobre-assets/..%2Fserver%2Fapp.mjs')).status, 404);
  const privacy = await raw('/privacidade');
  assert.equal(privacy.status, 200);
  assert.ok(privacy.text.includes('Política de Privacidade'));
  assert.ok(privacy.text.includes('LGPD'));
  const terms = await raw('/termos');
  assert.equal(terms.status, 200);
  assert.ok(terms.text.includes('Termos de Uso'));
  const support = await raw('/suporte');
  assert.equal(support.status, 200);
  assert.ok(support.text.includes('Online'));
  assert.ok(support.text.includes('código de recuperação'));
});

test('F7 estatísticas públicas agregadas e honestas (sem dados pessoais)', async () => {
  const user = await registerUser('Stats');
  assert.equal((await sync(user.token, makeSave(5000), 0)).status, 200);
  const stats = await api('/api/public/stats'); // sem login
  assert.equal(stats.status, 200);
  assert.ok(stats.data.accounts >= 1);
  assert.ok(stats.data.cities >= 1);
  assert.ok(stats.data.populationTotal >= 10);
  assert.equal(typeof stats.data.alliances, 'number');
  assert.ok(stats.data.generatedAt > 0);
  const serialized = JSON.stringify(stats.data);
  assert.ok(!serialized.includes('@exemplo.com'), 'nenhum e-mail exposto');
  assert.ok(!serialized.includes(user.email));
});

test('F7 promo: admin cria/lista/desativa; jogador resgata e credita uma vez só', async () => {
  // Só admin cria.
  const player = await registerUser('Promo');
  const forbidden = await api('/api/admin/promo', { method: 'POST', token: player.token,
    body: { code: 'HACK1', coins: 999 } });
  assert.equal(forbidden.status, 403);
  const promo = await adminCreatePromo({
    code: 'bemvindo7', description: 'Boas-vindas Fase 7',
    coins: 1500, gems: 15, maxUses: 10, expiresAt: Date.now() + 7 * DAY });
  assert.equal(promo.code, 'BEMVINDO7', 'código normalizado p/ maiúsculas');
  assert.equal(promo.status, 'ativo');
  const list = await api('/api/admin/promo', { token: adminToken });
  assert.ok(list.data.codes.some((c) => c.code === 'BEMVINDO7'));
  // Validação de criação.
  assert.equal((await api('/api/admin/promo', { method: 'POST', token: adminToken,
    body: { code: 'BEMVINDO7', coins: 1 } })).status, 409, 'código duplicado');
  assert.equal((await api('/api/admin/promo', { method: 'POST', token: adminToken,
    body: { code: 'ZERO', coins: 0, gems: 0 } })).status, 400, 'recompensa zero');

  assert.equal((await sync(player.token, makeSave(5000, 100), 0)).status, 200);
  const redeem = await api('/api/promo/redeem', { method: 'POST', token: player.token,
    body: { code: ' bemvindo7 ' } });
  assert.equal(redeem.status, 201, JSON.stringify(redeem.data));
  assert.equal(redeem.data.status, 'applied');
  assert.deepEqual(redeem.data.reward, { coins: 1500, gems: 15 });
  const pulled = await api('/api/sync', { token: player.token });
  assert.equal(pulled.data.save.coins, 6500, 'moedas creditadas pelo servidor');
  assert.equal(pulled.data.save.gems, 115);
  assert.equal(pulled.data.revision, redeem.data.revision);
  // Duplicado: idempotente, sem creditar de novo.
  const again = await api('/api/promo/redeem', { method: 'POST', token: player.token,
    body: { code: 'BEMVINDO7' } });
  assert.equal(again.status, 200);
  assert.equal(again.data.duplicate, true);
  const pulled2 = await api('/api/sync', { token: player.token });
  assert.equal(pulled2.data.save.coins, 6500, 'sem duplicação');
  const mine = await api('/api/promo/mine', { token: player.token });
  assert.equal(mine.data.redemptions.length, 1);
  assert.equal(mine.data.redemptions[0].status, 'applied');
  // Auditoria no admin.
  const adminList = await api('/api/admin/promo', { token: adminToken });
  assert.ok(adminList.data.recentRedemptions.some((r) => r.code === 'BEMVINDO7'));
  const audit = await api('/api/admin/audit', { token: adminToken });
  assert.ok(audit.data.audit.some((a) => a.action === 'promo.redeem'));
  // Desativar bloqueia novos resgates.
  const off = await api(`/api/admin/promo/${promo.id}/deactivate`,
    { method: 'POST', token: adminToken, body: {} });
  assert.equal(off.data.promo.status, 'desativado');
  const other = await registerUser('PromoOff');
  const blocked = await api('/api/promo/redeem', { method: 'POST', token: other.token,
    body: { code: 'BEMVINDO7' } });
  assert.equal(blocked.status, 409);
  assert.equal(blocked.data.code, 'promo_inactive');
});

test('F7 promo pendente: resgata sem cidade na nuvem e aplica no sync, sem duplicar', async () => {
  await adminCreatePromo({ code: 'PENDENTE7', coins: 700, gems: 7, maxUses: 5 });
  const user = await registerUser('Pendente');
  const redeem = await api('/api/promo/redeem', { method: 'POST', token: user.token,
    body: { code: 'PENDENTE7' } });
  assert.equal(redeem.status, 201);
  assert.equal(redeem.data.status, 'pending');
  const pushed = await sync(user.token, makeSave(5000, 100), 0);
  assert.equal(pushed.status, 200, JSON.stringify(pushed.data));
  assert.equal(pushed.data.appliedCredits.length, 1);
  assert.equal(pushed.data.appliedCredits[0].code, 'PENDENTE7');
  assert.equal(pushed.data.revision, 2, 'revisão final inclui o crédito');
  const pulled = await api('/api/sync', { token: user.token });
  assert.equal(pulled.data.save.coins, 5700);
  assert.equal(pulled.data.save.gems, 107);
  // Sync seguinte não reaplica.
  const pushed2 = await sync(user.token, pulled.data.save, pulled.data.revision);
  assert.equal(pushed2.status, 200);
  assert.ok(!pushed2.data.appliedCredits);
  const pulled2 = await api('/api/sync', { token: user.token });
  assert.equal(pulled2.data.save.coins, 5700);
});

test('F7 promo: expirado, esgotado, inexistente, agendado, formato e sem auth', async () => {
  await adminCreatePromo({ code: 'EXPIRADO7', coins: 100,
    expiresAt: Date.now() - 1000 });
  await adminCreatePromo({ code: 'AGENDADO7', coins: 100,
    startsAt: Date.now() + DAY, expiresAt: Date.now() + 2 * DAY });
  await adminCreatePromo({ code: 'UNICO7', coins: 100, maxUses: 1 });
  const a = await registerUser('ErrosA');
  const expired = await api('/api/promo/redeem', { method: 'POST', token: a.token,
    body: { code: 'EXPIRADO7' } });
  assert.equal(expired.status, 410);
  assert.equal(expired.data.code, 'promo_expired');
  const scheduled = await api('/api/promo/redeem', { method: 'POST', token: a.token,
    body: { code: 'AGENDADO7' } });
  assert.equal(scheduled.status, 409);
  assert.equal(scheduled.data.code, 'promo_not_started');
  const missing = await api('/api/promo/redeem', { method: 'POST', token: a.token,
    body: { code: 'NAOEXISTE7' } });
  assert.equal(missing.status, 404);
  assert.equal(missing.data.code, 'promo_not_found');
  const badFormat = await api('/api/promo/redeem', { method: 'POST', token: a.token,
    body: { code: '!!' } });
  assert.equal(badFormat.status, 400);
  const noAuth = await api('/api/promo/redeem', { method: 'POST', body: { code: 'UNICO7' } });
  assert.equal(noAuth.status, 401);
  // Limite esgotado: primeiro resgata, segundo recebe 409.
  assert.equal((await api('/api/promo/redeem', { method: 'POST', token: a.token,
    body: { code: 'UNICO7' } })).status, 201);
  const b = await registerUser('ErrosB');
  const exhausted = await api('/api/promo/redeem', { method: 'POST', token: b.token,
    body: { code: 'UNICO7' } });
  assert.equal(exhausted.status, 409);
  assert.equal(exhausted.data.code, 'promo_exhausted');
});

test('F7 promo: resgates simultâneos respeitam o limite (um só vence)', async () => {
  await adminCreatePromo({ code: 'CORRIDA7', coins: 300, maxUses: 1 });
  const a = await registerUser('CorridaA');
  const b = await registerUser('CorridaB');
  const results = await Promise.all([
    api('/api/promo/redeem', { method: 'POST', token: a.token, body: { code: 'CORRIDA7' } }),
    api('/api/promo/redeem', { method: 'POST', token: b.token, body: { code: 'CORRIDA7' } }),
  ]);
  assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  const list = await api('/api/admin/promo', { token: adminToken });
  const code = list.data.codes.find((c) => c.code === 'CORRIDA7');
  assert.equal(code.usedCount, 1);
  assert.equal(code.status, 'esgotado');
});

test('F7 fidelidade: marcos por tempo de conta com datas simuladas (função pura)', () => {
  const created = Date.UTC(2025, 0, 1);
  const at = (days) => computeLoyalty(created, created + days * DAY);
  assert.equal(at(0).achieved.length, 0);
  assert.equal(at(6).next.key, '7d');
  assert.equal(at(6).next.daysRemaining, 1);
  assert.equal(at(7).currentTitle, 'Prefeito Dedicado');
  assert.equal(at(30).currentTitle, 'Prefeito Experiente');
  const d90 = at(90);
  assert.equal(d90.currentTitle, 'Prefeito Veterano');
  assert.deepEqual(d90.cosmetics.map((c) => c.id), ['veterano']);
  assert.equal(at(180).currentTitle, 'Guardião da Cidade');
  const d365 = at(365);
  assert.equal(d365.currentTitle, 'Imperador Veterano');
  assert.deepEqual(d365.cosmetics.map((c) => c.id), ['veterano', 'aniversario']);
  assert.equal(d365.isAnniversary, true);
  assert.equal(d365.next.key, 'aniversario-2');
  const d730 = at(730);
  assert.ok(d730.achieved.some((m) => m.key === 'aniversario-2'));
  assert.equal(d730.isAnniversary, true);
  assert.equal(at(364).isAnniversary, false);
  // Temas cosméticos existem no catálogo do jogo e são de marco.
  for (const id of ['veterano', 'aniversario']) {
    const theme = CITY_THEMES.find((t) => t.id === id);
    assert.ok(theme && theme.loyaltyDays > 0, `tema ${id}`);
  }
  assert.equal(LOYALTY_MILESTONES.map((m) => m.days).join(','), '7,30,90,180,365');
});

test('F7 fidelidade via API: marcos, título, cosmético, equipar e perfil público', async () => {
  const user = await registerUser('Veterano');
  await appRef.db.run('UPDATE users SET created_at = ? WHERE id = ?',
    [Date.now() - 100 * DAY, user.user.id]);
  const r = await api('/api/me/loyalty', { token: user.token });
  assert.equal(r.status, 200);
  const loyalty = r.data.loyalty;
  assert.equal(loyalty.ageDays, 100);
  assert.deepEqual(loyalty.achieved.map((m) => m.key), ['7d', '30d', '90d']);
  assert.equal(loyalty.equippedTitle, 'Prefeito Veterano');
  assert.equal(loyalty.next.key, '180d');
  assert.equal(loyalty.next.daysRemaining, 80);
  assert.deepEqual(loyalty.cosmetics.map((c) => c.id), ['veterano']);
  // Desbloqueios persistidos (uma linha por marco, sem duplicar ao reler).
  await api('/api/me/loyalty', { token: user.token });
  const unlocks = await appRef.db.all(
    'SELECT milestone_key FROM loyalty_unlocks WHERE user_id = ?', [user.user.id]);
  assert.equal(unlocks.length, 3);
  // Equipar título anterior + cosmético desbloqueado.
  const equip = await api('/api/me/loyalty', { method: 'PUT', token: user.token,
    body: { titleKey: '30d', cosmetic: 'veterano' } });
  assert.equal(equip.status, 200);
  assert.equal(equip.data.loyalty.equippedTitle, 'Prefeito Experiente');
  assert.equal(equip.data.loyalty.equippedCosmetic, 'veterano');
  // Bloqueado não equipa.
  const lockedTitle = await api('/api/me/loyalty', { method: 'PUT', token: user.token,
    body: { titleKey: '365d' } });
  assert.equal(lockedTitle.status, 400);
  const lockedCosmetic = await api('/api/me/loyalty', { method: 'PUT', token: user.token,
    body: { cosmetic: 'aniversario' } });
  assert.equal(lockedCosmetic.status, 400);
  assert.equal((await api('/api/me/loyalty')).status, 401, 'sem auth não vê');
  // Distintivo no perfil público e no ranking.
  assert.equal((await sync(user.token, makeSave(5000), 0)).status, 200);
  const other = await registerUser('Visitante');
  const profile = await api(`/api/players/${user.user.id}`, { token: other.token });
  assert.equal(profile.data.player.loyaltyBadge, '🎖️');
  assert.equal(profile.data.player.loyaltyTitle, 'Prefeito Veterano');
  const ranking = await api('/api/rankings/level');
  const row = ranking.data.ranking.find((x) => x.userId === user.user.id);
  assert.equal(row.loyaltyBadge, '🎖️');
  assert.ok(!('accountCreatedAt' in row), 'data de cadastro não vaza no ranking');
});

test('F7 cross-platform: dois aparelhos, conflito sem perda silenciosa e cliente antigo', async () => {
  const user = await registerUser('DoisAparelhos');
  // Segundo "aparelho": novo login da mesma conta.
  const deviceB = await api('/api/auth/login', { method: 'POST',
    body: { email: user.email, password: user.password } });
  assert.equal(deviceB.status, 200);
  const tokenA = user.token; const tokenB = deviceB.data.token;
  assert.notEqual(tokenA, tokenB);
  // A envia a cidade (rev 1); B baixa e conhece a rev 1.
  assert.equal((await sync(tokenA, makeSave(5000), 0)).data.revision, 1);
  const pullB = await api('/api/sync', { token: tokenB });
  assert.equal(pullB.data.revision, 1);
  // A joga e sincroniza (rev 2). B, com base velha, tenta gravar por cima.
  assert.equal((await sync(tokenA, makeSave(9000), 1)).data.revision, 2);
  const conflict = await sync(tokenB, makeSave(1111), 1);
  assert.equal(conflict.status, 409);
  assert.equal(conflict.data.code, 'sync_conflict');
  assert.equal(conflict.data.serverRevision, 2);
  // Nada foi sobrescrito: a nuvem continua com a versão de A.
  const pullAfter = await api('/api/sync', { token: tokenB });
  assert.equal(pullAfter.data.save.coins, 9000);
  // B aceita a nuvem como base e sincroniza a própria evolução (rev 3).
  const resolved = await sync(tokenB, makeSave(9500), pullAfter.data.revision);
  assert.equal(resolved.status, 200);
  assert.equal(resolved.data.revision, 3);
  // Cliente antigo demais: 426 claro, sem gravar.
  const outdated = await sync(tokenA, makeSave(1), 3,
    { 'X-Client-Version': '1.0.0-beta' });
  assert.equal(outdated.status, 426);
  assert.equal(outdated.data.code, 'client_outdated');
  assert.equal(outdated.data.minClientVersion, MIN_CLIENT_VERSION);
  const stillThere = await api('/api/sync', { token: tokenA });
  assert.equal(stillThere.data.save.coins, 9500, 'sync recusado não alterou a nuvem');
  // Cliente atual sincroniza normalmente com o header.
  const current = await sync(tokenA, makeSave(9600), 3,
    { 'X-Client-Version': CLIENT_VERSION });
  assert.equal(current.status, 200);
});

test('F7 métricas de negócio: reais, rotuladas e só para admin', async () => {
  const player = await registerUser('Metricas');
  assert.equal((await api('/api/admin/business-metrics')).status, 401);
  assert.equal((await api('/api/admin/business-metrics', { token: player.token })).status, 403);
  await api('/api/satisfaction', { method: 'POST', token: player.token,
    body: { score: 5, comment: 'Muito bom' } });
  const r = await api('/api/admin/business-metrics', { token: adminToken });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const m = r.data;
  assert.ok(m.collectionStartedAt > 0, 'início da coleta registrado');
  assert.ok(m.accounts.totalPlayers >= 5);
  assert.ok(m.accounts.new7d >= 5);
  assert.ok(m.active.dau >= 1, 'atividade de hoje registrada');
  assert.equal(m.active.sufficient.mau30d, false,
    'coleta começou agora: MAU não é suficiente ainda');
  assert.match(m.active.note, /sem dados suficientes/);
  assert.match(m.sessions.note, /sem dados suficientes|aproximada/);
  assert.ok(Array.isArray(m.retention.cohorts));
  assert.ok(m.retention.cohorts.every((c) => c.sufficient === false
    || typeof c.retentionWeek2Pct === 'number'));
  assert.ok(m.retention.cohorts.some((c) => !c.sufficient
    && c.retentionWeek2Pct === null), 'coorte recente rotulada, sem percentual inventado');
  assert.ok(m.events.participations >= 0);
  assert.ok(m.satisfaction.responses >= 1);
  assert.ok(m.satisfaction.avgScore >= 1 && m.satisfaction.avgScore <= 5);
  assert.equal(typeof m.errors.errorRatePct, 'number');
  assert.ok(m.promo.codes >= 3 && m.promo.redemptions >= 3);
  assert.ok(m.loyalty.unlocksByMilestone.some((x) => x.milestoneKey === '90d'));
  // Atividade leve: no máximo 1 registro por conta/dia.
  await api('/api/me', { token: player.token });
  await api('/api/me', { token: player.token });
  const days = await appRef.db.all(
    'SELECT day FROM activity_days WHERE user_id = ?', [player.user.id]);
  assert.equal(days.length, 1);
  // Exportação LGPD inclui promo/fidelidade/atividade.
  const exported = await api('/api/me/export', { token: player.token });
  assert.ok(Array.isArray(exported.data.promoRedemptions));
  assert.ok(exported.data.loyalty && Array.isArray(exported.data.loyalty.achieved));
  assert.equal(exported.data.activityDays.length, 1);
});

test('F7 backup inclui as tabelas novas e exclusão de conta limpa promo/fidelidade', async () => {
  const backup = await exportBackup(appRef.db);
  for (const table of ['promo_codes', 'promo_redemptions', 'loyalty_unlocks',
    'activity_days', 'app_meta']) {
    assert.ok(table in backup.tables, `backup tem ${table}`);
    assert.equal(backup.counts[table], backup.tables[table].length);
  }
  assert.equal(backup.schemaVersion, 14);
  const user = await registerUser('Excluir');
  await adminCreatePromo({ code: 'EXCLUIR7', coins: 50, maxUses: 5 });
  await api('/api/promo/redeem', { method: 'POST', token: user.token,
    body: { code: 'EXCLUIR7' } });
  await api('/api/me/loyalty', { token: user.token });
  const del = await api('/api/me', { method: 'DELETE', token: user.token,
    body: { password: user.password } });
  assert.equal(del.status, 200, JSON.stringify(del.data));
  for (const table of ['promo_redemptions', 'loyalty_unlocks', 'activity_days']) {
    const rows = await appRef.db.all(
      `SELECT * FROM ${table} WHERE user_id = ?`, [user.user.id]);
    assert.equal(rows.length, 0, `${table} limpa na exclusão`);
  }
});

test('F7 Postgres (pg-mem): migração v5, promo, fidelidade e métricas', async () => {
  const mem = newDb();
  const { Pool } = mem.adapters.createPg();
  const pgApp = await createApp({ pgPool: new Pool(), quiet: true,
    adminEmail: ADMIN.email, adminPassword: ADMIN.password, environment: 'test' });
  assert.equal(pgApp.db.dialect, 'postgres');
  const pgServer = pgApp.server;
  await new Promise((r) => pgServer.listen(0, '127.0.0.1', r));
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
    assert.equal(health.data.schemaVersion, 14);
    const admin = await pgApi('/api/auth/login', { method: 'POST', body: ADMIN });
    const promo = await pgApi('/api/admin/promo', { method: 'POST', token: admin.data.token,
      body: { code: 'PG7', coins: 800, gems: 8, maxUses: 2 } });
    assert.equal(promo.status, 201, JSON.stringify(promo.data));
    const reg = await pgApi('/api/auth/register', { method: 'POST',
      body: { email: 'pg7@exemplo.com', password: 'senha-forte-123',
        displayName: 'Prefeito PG7', consent: true } });
    assert.equal(reg.status, 201, JSON.stringify(reg.data));
    const token = reg.data.token;
    const pushed = await pgApi('/api/sync', { method: 'POST', token,
      body: { save: makeSave(5000, 100), baseRevision: 0, idempotencyKey: 'pg7-1' } });
    assert.equal(pushed.status, 200, JSON.stringify(pushed.data));
    const redeem = await pgApi('/api/promo/redeem', { method: 'POST', token,
      body: { code: 'PG7' } });
    assert.equal(redeem.status, 201, JSON.stringify(redeem.data));
    assert.equal(redeem.data.status, 'applied');
    const pulled = await pgApi('/api/sync', { token });
    assert.equal(pulled.data.save.coins, 5800);
    const dup = await pgApi('/api/promo/redeem', { method: 'POST', token,
      body: { code: 'PG7' } });
    assert.equal(dup.data.duplicate, true);
    await pgApp.db.run('UPDATE users SET created_at = ? WHERE id = ?',
      [Date.now() - 40 * DAY, reg.data.user.id]);
    const loyalty = await pgApi('/api/me/loyalty', { token });
    assert.equal(loyalty.data.loyalty.equippedTitle, 'Prefeito Experiente');
    const metrics = await pgApi('/api/admin/business-metrics', { token: admin.data.token });
    assert.equal(metrics.status, 200, JSON.stringify(metrics.data));
    assert.equal(metrics.data.promo.redemptions, 1);
    assert.ok(metrics.data.collectionStartedAt > 0);
    const stats = await pgApi('/api/public/stats');
    assert.equal(stats.data.accounts, 1);
    assert.equal(stats.data.cities, 1);
  } finally {
    pgServer.close();
    await pgApp.close();
  }
});
