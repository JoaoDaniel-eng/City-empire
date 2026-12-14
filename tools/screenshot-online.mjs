// Verificação visual da Fase 3: painéis online + admin, mobile 390x844.
// Uso: suba o backend (npm run server) e rode:
//   CHROME=/caminho/do/chrome node tools/screenshot-online.mjs [urlBase]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:8322';
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9224', '--user-data-dir=/tmp/ce-chrome-online', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9224/json/list')).json();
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
  const id = nextId++;
  pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  return r.result?.result?.value;
};
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'screenshots', name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', name);
}
async function navigate(url) { await send('Page.navigate', { url }); await sleep(1500); }

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });

// Cidade de demonstração local para a sincronização ter conteúdo
await navigate(base + '/');
await evaluate(`localStorage.removeItem('cityEmpireOnlineV1')`);
await shot('17-tela-inicial-beta.png');

// Abre o painel Online (convidado automático) e sincroniza
await evaluate("document.getElementById('btn-title-online').click()");
await sleep(2000);
console.log('status online:', await evaluate("document.getElementById('online-status').textContent"));
await shot('18-online-conta.png');
await evaluate("document.getElementById('online-sync-now')?.click()");
await sleep(1500);
console.log('status após sync:', await evaluate("document.getElementById('online-status').textContent"));

for (const [tab, file] of [['eventos', '19-online-eventos.png'], ['rankings', '20-online-rankings.png'],
  ['amigos', '21-online-amigos.png'], ['noticias', '22-online-noticias.png']]) {
  await evaluate(`document.querySelector('[data-online-tab="${tab}"]').click()`);
  await sleep(1500);
  await shot(file);
}

await navigate(base + '/admin');
await shot('23-admin-login.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
process.exit(consoleErrors.length ? 2 : 0);
