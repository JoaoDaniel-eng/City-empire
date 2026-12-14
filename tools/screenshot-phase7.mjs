// Verificação visual Fase 7: landing /sobre (desktop + mobile), jogo,
// aba Recompensas (promo + fidelidade) e admin (métricas + promo).
// Servidor local temporário com dados de teste — nada de produção.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase7.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState, syncActiveCity } from '../src/core/sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'ce-f7-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups') });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
// Semente de captura: jogadora veterana (100 dias), cidade sincronizada,
// código promocional ativo, satisfação e notícia.
const player = await api('/api/auth/register', { method: 'POST', body: {
  email: 'veterana@captura.test', password: 'senha-forte-123',
  displayName: 'Prefeita Veterana', consent: true } });
await app.db.run('UPDATE users SET created_at = ? WHERE id = ?',
  [Date.now() - 100 * 24 * 3600 * 1000, player.data.user.id]);
const now = Date.now();
const s = createState(now);
placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
for (const b of s.buildings) b.readyAt = now - 1000;
s.coins = 12500; s.population = 42; syncActiveCity(s);
await api('/api/sync', { method: 'POST', token: player.data.token, body: {
  save: JSON.parse(serializeState(s, now)), baseRevision: 0, idempotencyKey: 'cap-f7' } });
await api('/api/satisfaction', { method: 'POST', token: player.data.token,
  body: { score: 5, comment: 'Adorando construir!' } });
await api('/api/me/loyalty', { token: player.data.token }); // persiste marcos de 100 dias
const admin = await api('/api/auth/login', { method: 'POST',
  body: { email: 'admin@captura.test', password: 'senha-admin-captura' } });
await api('/api/admin/promo', { method: 'POST', token: admin.data.token, body: {
  code: 'BEMVINDO7', description: 'Boas-vindas da Fase 7', coins: 1500, gems: 15,
  maxUses: 100, expiresAt: now + 30 * 24 * 3600 * 1000 } });
await api('/api/admin/news', { method: 'POST', token: admin.data.token, body: {
  kind: 'update', title: 'Fase 7: instale o app e resgate recompensas',
  body: 'PWA instalável, site oficial, códigos promocionais e marcos de fidelidade chegaram.' } });
console.log('servidor de captura semeado em', base);

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9227',
  '--user-data-dir=/tmp/ce-chrome-profile7', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9227/json/list')).json();
    wsUrl = list[0]?.webSocketDebuggerUrl;
  } catch { await sleep(250); }
}
if (!wsUrl) { console.error('Chromium não respondeu'); chrome.kill(); process.exit(1); }
const ws = new WebSocket(wsUrl);
await new Promise((r) => ws.addEventListener('open', r, { once: true }));
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
ws.addEventListener('message', (ev) => {
  const msg = JSON.parse(ev.data);
  if (msg.id && pending.has(msg.id)) { pending.get(msg.id)(msg); pending.delete(msg.id); }
  if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
    consoleErrors.push(msg.params.args.map((a) => a.value || a.description).join(' '));
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description
      || msg.params.exceptionDetails.text));
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = nextId++;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return r.result?.result?.value;
};
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'screenshots', name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', name);
}
async function navigate(url, waitMs = 1600) {
  await send('Page.navigate', { url });
  await sleep(waitMs);
}
async function viewport(width, height, dsf, mobile) {
  await send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: dsf, mobile });
  await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
}

await send('Page.enable');
await send('Runtime.enable');

// Landing desktop
await viewport(1280, 800, 1, false);
await navigate(base + '/sobre', 2000);
console.log('landing desktop:', await evaluate('document.title'));
await shot('fase7-landing-desktop.png');
// Landing mobile
await viewport(390, 844, 2, true);
await navigate(base + '/sobre', 2000);
console.log('landing mobile largura:', await evaluate(
  'document.documentElement.scrollWidth + "/" + innerWidth'));
await shot('fase7-landing-mobile.png');
// Jogo (tela inicial)
await navigate(base + '/', 2000);
await shot('fase7-jogo-mobile.png');
// Aba Recompensas: entra como convidado e abre a aba
await evaluate("document.getElementById('btn-title-online').click()");
await sleep(2200);
await evaluate("document.querySelector('[data-online-tab=\"recompensas\"]').click()");
await sleep(1600);
console.log('recompensas:', await evaluate(
  "document.getElementById('online-tab-body').innerText.slice(0, 120).replace(/\\n/g, ' | ')"));
await shot('fase7-jogo-recompensas.png');
// Admin: métricas + promo (desktop)
await viewport(1280, 900, 1, false);
await navigate(base + '/admin', 1200);
await evaluate(`(() => {
  document.getElementById('login-email').value = 'admin@captura.test';
  document.getElementById('login-password').value = 'senha-admin-captura';
  document.getElementById('btn-login').click();
})()`);
await sleep(2600);
await evaluate("document.getElementById('biz-stats').scrollIntoView()");
await sleep(400);
await shot('fase7-admin-metricas-promo.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
