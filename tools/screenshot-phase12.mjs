// Verificação visual Fase 12: aba Geopolítica (mapa político + painel)
// mobile 390×844, servidor local temporário com contas de demonstração.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase12.mjs
// Requer build atualizado (index.html com a aba) e servidor com a API
// /api/geopolitics; sem a API, captura a mensagem honesta de indisponível.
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

const tmp = mkdtempSync(join(tmpdir(), 'ce-f12-shot-'));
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
// Semeadura geopolítica é best-effort: cada passo que o servidor recusar
// (ou API ainda ausente) só é registrado, sem derrubar a captura.
async function tryStep(label, fn) {
  try { const out = await fn(); console.log('seed ok:', label); return out; }
  catch (error) { console.log('seed pulado:', label, '-', error.message); return null; }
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
const overview = await tryStep('overview geopolítica',
  () => api('/api/geopolitics/overview', { token: ana.token }));
if (overview) {
  const firstTerritory = (overview.territories || [])[0];
  if (firstTerritory) {
    await tryStep('reivindicar território', () => api(
      `/api/geopolitics/territories/${encodeURIComponent(firstTerritory.id)}/claim`,
      { token: ana.token, method: 'POST', body: { sharePct: 20 } }));
  }
  await tryStep('investir em tecnologia', () => api('/api/geopolitics/invest',
    { token: ana.token, method: 'POST',
      body: { area: 'tecnologia', coins: 1000, idempotencyKey: 'shot-geo-invest' } }));
  await tryStep('opt-in ranking de influência', () => api(
    '/api/geopolitics/influence-opt-in',
    { token: ana.token, method: 'PUT', body: { optIn: true } }));
  const playerType = ((overview.influenceRanking || [])
    .find((row) => !row.simulated) || {}).type || 'player';
  await tryStep('propor pacto', () => api('/api/geopolitics/pacts',
    { token: ana.token, method: 'POST',
      body: { counterpartyType: playerType, counterpartyId: bruno.user.id,
        kind: 'defesa', durationDays: 30 } }));
  await tryStep('criar resolução na assembleia', () => api(
    '/api/geopolitics/assembly/resolutions',
    { token: ana.token, method: 'POST',
      body: { title: 'Rotas comerciais livres e seguras',
        body: 'Proposta de demonstração para a captura da Fase 12.',
        kind: 'comercio' } }));
  const firstCrisis = (overview.crises || [])[0];
  if (firstCrisis) {
    await tryStep('ajudar em crise', () => api(
      `/api/geopolitics/crises/${encodeURIComponent(firstCrisis.id)}/aid`,
      { token: ana.token, method: 'POST',
        body: { coins: 500, idempotencyKey: 'shot-geo-aid' } }));
  }
}

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9232',
  '--user-data-dir=/tmp/ce-chrome-profile12', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9232/json/list')).json();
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
const tabFound = await evaluate(
  "!!document.querySelector('[data-online-tab=\"geopolitica\"]')");
console.log('aba geopolítica presente:', tabFound);
if (tabFound) {
  await evaluate("document.querySelector('[data-online-tab=\"geopolitica\"]').click()");
  // Espera o overview carregar (ou a mensagem honesta aparecer).
  for (let i = 0; i < 20; i++) {
    const text = await evaluate(
      "document.getElementById('online-body').innerText") || '';
    if (text.includes('Mapa político') || text.includes('ainda não tem a geopolítica')
      || text.includes('Servidor indisponível')) break;
    await sleep(400);
  }
}
console.log('geopolítica:', await evaluate(
  "document.getElementById('online-body').innerText.slice(0, 320).replace(/\\n/g, ' | ')"));
const scrollToHeading = (needle) => evaluate(`(() => {
  const el = [...document.querySelectorAll('#online-body h3')]
    .find((h) => h.innerText.includes(${JSON.stringify(needle)}));
  if (el) { el.scrollIntoView({ block: 'start' }); return 'ok:' + el.innerText; }
  return 'não achei: ${needle}';
})()`);
console.log('rolagem mapa:', await scrollToHeading('Mapa político'));
await sleep(700);
await shot('fase12-mapa-mobile.png');
console.log('rolagem painel:', await scrollToHeading('Conflitos'));
await sleep(700);
await shot('fase12-painel-mobile.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
