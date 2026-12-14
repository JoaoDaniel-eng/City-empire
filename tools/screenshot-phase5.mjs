// Verificação visual Fase 5: painel do Império, comércio interno, era
// futurista/espacial, terreno procedural e abas online (alianças/mercado)
// contra o servidor local. Uso:
//   npm run server   (outro terminal, porta 8322)
//   CHROME=/caminho/do/chromium node tools/screenshot-phase5.mjs [urlBase]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createState, placeBuilding, serializeState, syncActiveCity } from '../src/core/sim.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:8322';
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

// Semeia aliança + oferta no servidor local (contas de teste de captura).
async function api(path, { method = 'GET', token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}
const stamp = Date.now();
const seller = await api('/api/auth/register', { method: 'POST', body: {
  email: `captura-vendedor-${stamp}@exemplo.com`, password: 'senha-forte-123',
  displayName: 'Prefeita Captura', consent: true } });
if (seller.status === 201) {
  const now = Date.now();
  const s = createState(now);
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'residencia', 1, 1, now - 3600_000);
  placeBuilding(s, 'mercado', 5, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.coins = 9000; s.population = 10; s.stock.goods = 200;
  syncActiveCity(s);
  await api('/api/sync', { method: 'POST', token: seller.data.token, body: {
    save: JSON.parse(serializeState(s, now)), baseRevision: 0, idempotencyKey: `cap-${stamp}` } });
  await api('/api/marketplace/offers', { method: 'POST', token: seller.data.token,
    body: { resource: 'goods', quantity: 50, price: 300 } });
  await api('/api/alliances', { method: 'POST', token: seller.data.token,
    body: { name: `Guardiões da Captura ${stamp % 100000}`, symbol: '🛡️', description: 'Aliança de demonstração visual.' } });
  console.log('servidor semeado: oferta + aliança de captura');
} else {
  console.log('aviso: não semeou o servidor (status', seller.status, ') — abas online podem vir vazias');
}

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9225', '--user-data-dir=/tmp/ce-chrome-profile5', 'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9225/json/list')).json();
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
async function navigate(url) { await send('Page.navigate', { url }); await sleep(1300); }

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Emulation.setDeviceMetricsOverride',
  { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });

// Mapa da capital demo: terreno procedural (rio) + era futurista
await navigate(base + '/?demo=1&dev=1');
await evaluate("document.getElementById('title').classList.add('hidden')");
await sleep(600);
await shot('30-mapa-terreno-futurista.png');

// Painel do Império (topo: resumo + cidades + fundar)
await evaluate("document.getElementById('city-empire').click()");
await sleep(600);
await shot('31-painel-imperio.png');

// Comércio interno + governo (rolar a folha)
await evaluate(`(() => { const el = document.getElementById('sheet-empire');
  const titles = [...el.querySelectorAll('.section-title')];
  const t = titles.find((x) => x.textContent.includes('Comércio interno'));
  if (t) el.scrollTop = t.offsetTop - 10; })()`);
await sleep(500);
await shot('32-comercio-interno.png');

// Era futurista e programa espacial
await evaluate(`(() => { const el = document.getElementById('sheet-empire');
  const titles = [...el.querySelectorAll('.section-title')];
  const t = titles.find((x) => x.textContent.includes('programa espacial'));
  if (t) el.scrollTop = t.offsetTop - 10; })()`);
await sleep(500);
await shot('33-era-futurista-espacial.png');
await evaluate("document.querySelector('#sheet-empire .close').click()");

// Online: alianças e marketplace com servidor local
await evaluate("document.getElementById('btn-online').click()");
await sleep(1800);
await evaluate(`document.querySelector('[data-online-tab="aliancas"]')?.click()`);
await sleep(1200);
await shot('34-online-aliancas.png');
await evaluate(`document.querySelector('[data-online-tab="mercado"]')?.click()`);
await sleep(1200);
await shot('35-online-marketplace.png');
await evaluate(`document.querySelector('[data-online-tab="ligas"]')?.click()`);
await sleep(1200);
await shot('36-online-ligas-comunidade.png');

console.log('consoleErrors:', JSON.stringify(consoleErrors));
ws.close();
chrome.kill();
if (consoleErrors.length) process.exit(2);
