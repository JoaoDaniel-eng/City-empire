// Verificação visual Fase 6: painel admin de operação + moderação, com
// servidor local temporário e dados de teste (nada de produção).
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase6.mjs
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

const tmp = mkdtempSync(join(tmpdir(), 'ce-f6-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups'), alertAuthFailures: 2 });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;

async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, { method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const player = await api('/api/auth/register', { method: 'POST', body: {
  email: 'prefeita@captura.test', password: 'senha-forte-123',
  displayName: 'Prefeita Captura', consent: true } });
const now = Date.now();
const s = createState(now);
placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
for (const b of s.buildings) b.readyAt = now - 1000;
s.coins = 9000; s.population = 10; syncActiveCity(s);
await api('/api/sync', { method: 'POST', token: player.data.token, body: {
  save: JSON.parse(serializeState(s, now)), baseRevision: 0, idempotencyKey: 'cap-f6' } });
await api('/api/satisfaction', { method: 'POST', token: player.data.token,
  body: { score: 5, comment: 'Adorando a cidade!' } });
await api('/api/community/suggestions', { method: 'POST', token: player.data.token,
  body: { title: 'Praça com fonte', body: 'Lazer novo para os moradores', category: 'conteudo' } });
const admin = await api('/api/auth/login', { method: 'POST',
  body: { email: 'admin@captura.test', password: 'senha-admin-captura' } });
await api('/api/admin/backup', { method: 'POST', token: admin.data.token, body: {} });
await api('/api/admin/punishments', { method: 'POST', token: admin.data.token,
  body: { userId: player.data.user.id, kind: 'warning', hours: 0, reason: 'Exemplo de advertência (captura)' } });
await api('/api/auth/login', { method: 'POST', body: { email: 'x@exemplo.com', password: 'errada-123' } });
await api('/api/auth/login', { method: 'POST', body: { email: 'x@exemplo.com', password: 'errada-123' } });
console.log('servidor de captura semeado em', base);

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9226',
  '--user-data-dir=/tmp/ce-chrome-profile6', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9226/json/list')).json();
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
    consoleErrors.push('EXCEPTION: ' + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = nextId++; pending.set(id, resolve);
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
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 1100, height: 900, deviceScaleFactor: 1, mobile: false });
await send('Page.navigate', { url: base + '/admin' });
await sleep(1200);
await evaluate(`(() => {
  document.getElementById('login-email').value = 'admin@captura.test';
  document.getElementById('login-password').value = 'senha-admin-captura';
  document.getElementById('btn-login').click();
})()`);
await sleep(2000);
await evaluate(`document.getElementById('ops-stats').scrollIntoView()`);
await sleep(500);
await shot('37-admin-operacao.png');
await evaluate(`document.getElementById('punishments').scrollIntoView()`);
await sleep(500);
await shot('38-admin-moderacao.png');
console.log('consoleErrors:', JSON.stringify(consoleErrors));
ws.close(); chrome.kill();
app.server.close(); await app.close();
rmSync(tmp, { recursive: true, force: true });
if (consoleErrors.length) process.exit(2);
