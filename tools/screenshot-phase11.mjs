// Verificação visual Fase 11: aba Sociedade (perfil, organização, mercado)
// mobile 390×844, servidor local temporário com contas de demonstração.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase11.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'ce-f11-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups') });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
console.log('servidor de captura em', base);

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(base + path, { method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
}
async function makePlayer(email, name) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: name, consent: true } });
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = 50000; s.population = 10; s.stock = { raw: 2000, goods: 2000 };
  const save = JSON.parse(serializeState(s, now));
  save.world = { stocks: { alimentos: 500, energia: 100, tech: 50, espacial: 10 } };
  await api('/api/sync', { token: reg.token, method: 'POST',
    body: { save, baseRevision: 0, idempotencyKey: `shot-${email}` } });
  return reg;
}
const ana = await makePlayer('ana@captura.test', 'Ana Prefeita');
const bruno = await makePlayer('bruno@captura.test', 'Bruno Prefeito');
await api('/api/society/profile/me', { token: ana.token, method: 'PUT',
  body: { title: 'Fundadora', bio: 'Construindo uma cidade verde.',
    region: 'Brasil', specialization: 'Economia verde', avatarEmoji: '🌿' } });
const org = await api('/api/society/orgs', { token: ana.token, method: 'POST',
  body: { name: 'Liga Verde Internacional', type: 'ambiental', visibility: 'open',
    symbol: '🌿', objectives: 'Cidades sustentáveis juntas',
    rules: 'Respeito e transparência' } });
await api(`/api/society/orgs/${org.organization.id}/request`,
  { token: bruno.token, method: 'POST', body: {} });
await api(`/api/society/orgs/${org.organization.id}/proposals`,
  { token: ana.token, method: 'POST',
    body: { kind: 'prioridade', title: 'Priorizar energia limpa',
      quorumPct: 50, days: 3 } });
await api('/api/society/market/orders', { token: bruno.token, method: 'POST',
  body: { side: 'sell', resource: 'materias_primas', qty: 50, unitPrice: 2 } });
await api('/api/society/contracts', { token: ana.token, method: 'POST',
  body: { counterpartyId: bruno.user.id, resource: 'industriais', qty: 40,
    totalPrice: 200, stages: 2, penaltyPct: 10, deadlineDays: 7 } });

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9231',
  '--user-data-dir=/tmp/ce-chrome-profile11', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9231/json/list')).json();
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

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
// Sessão da conta de demonstração (mesmo formato do cliente), antes do load
const session = JSON.stringify({ token: ana.token, user: ana.user, revision: 1, apiUrl: '' });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('cityEmpireOnlineV1', ${JSON.stringify(session)})`,
});
await send('Page.navigate', { url: `${base}/?demo=1&dev=1` });
await sleep(2600);
await evaluate("document.getElementById('btn-online').click()");
await sleep(1500);
await evaluate("document.querySelector('[data-online-tab=\"sociedade\"]').click()");
await sleep(2500);
console.log('sociedade:', await evaluate(
  "document.getElementById('online-body').innerText.slice(0, 320).replace(/\\n/g, ' | ')"));
await shot('fase11-sociedade-mobile.png');
const scrollTo = (y) => evaluate(`(() => {
  const els = [...document.querySelectorAll('*')].filter(
    (e) => e.scrollHeight > e.clientHeight + 50 && e.clientHeight > 200);
  const el = els.sort((a, b) => b.scrollHeight - a.scrollHeight)[0];
  if (el) el.scrollTop = ${y};
  return el ? el.className + ':' + el.scrollHeight : 'nenhum';
})()`);
console.log('rolagem:', await scrollTo(1800));
await sleep(700);
await shot('fase11-organizacao-mobile.png');
console.log('rolagem:', await scrollTo(4200));
await sleep(700);
await shot('fase11-mercado-contratos-mobile.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
