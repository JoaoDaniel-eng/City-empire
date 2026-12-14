// Verificação visual Fase 9: Painel Global (mapa mundial, eras/ciência e linha do tempo) (mobile 390×844, cidade de demonstração ?demo=1&dev=1,
// que nunca grava no save do jogador). Servidor local temporário.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase8.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'ce-f9-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups') });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
console.log('servidor de captura em', base);

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9229',
  '--user-data-dir=/tmp/ce-chrome-profile9', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9229/json/list')).json();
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
await send('Page.navigate', { url: `${base}/?demo=1&dev=1` });
await sleep(2600);
console.log('hud:', await evaluate(
  "document.getElementById('hud-city-name').textContent + ' · ' + document.getElementById('hud-pop').textContent"));

// Painel Global: resumo com mapa mundial estilizado
await evaluate("document.getElementById('btn-world').click()");
await sleep(900);
console.log('painel global:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 240).replace(/\\n/g, ' | ')"));
console.log('mapa svg:', await evaluate("document.querySelectorAll('#world-body svg').length"));
await shot('fase9-painel-global-mobile.png');

// Eras e ciência
await evaluate("document.querySelector('[data-world-tab=\"eras\"]').click()");
await sleep(900);
console.log('eras:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 200).replace(/\\n/g, ' | ')"));
await shot('fase9-eras-ciencia-mobile.png');

// Linha do tempo histórica (só eventos reais)
await evaluate("document.querySelector('[data-world-tab=\"historia\"]').click()");
await sleep(900);
console.log('historia:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 240).replace(/\\n/g, ' | ')"));
await shot('fase9-linha-do-tempo-mobile.png');

// Mapa da cidade com paleta da era espacial (demo)
await evaluate("document.querySelector('#sheet-world .close').click()");
await sleep(900);
await shot('fase9-mapa-era-espacial-mobile.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
