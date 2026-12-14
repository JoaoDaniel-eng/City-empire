// Verificação visual Fase 4: idiomas, introdução, configurações e tamanhos.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase4.mjs [urlBase]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:8321';
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });
mkdirSync(join(root, 'store', 'capturas'), { recursive: true });

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9224', '--user-data-dir=/tmp/ce-chrome-profile4', 'about:blank',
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
  const id = nextId++; pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return r.result?.result?.value;
};
async function shot(name, dir = 'screenshots') {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, dir, name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', join(dir, name));
}
async function navigate(url) { await send('Page.navigate', { url }); await sleep(1100); }
async function metrics(width, height) {
  await send('Emulation.setDeviceMetricsOverride',
    { width, height, deviceScaleFactor: 2, mobile: width < 600 });
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setTouchEmulationEnabled', { enabled: true });

// Introdução com a Marta (jogador novo)
await metrics(390, 844);
await navigate(base + '/');
await evaluate('localStorage.clear()');
await navigate(base + '/');
await evaluate("document.getElementById('btn-play').click()");
await sleep(600);
await shot('24-introducao-marta.png');
await evaluate("document.getElementById('intro-skip').click()");
await sleep(400);

// Configurações completas (a partir da cidade demo)
await navigate(base + '/?demo=1&dev=1');
await evaluate("document.getElementById('btn-settings').click()");
await sleep(500);
await shot('25-configuracoes.png');
await evaluate("document.getElementById('settings-close').click()");

// Idiomas EN e ES na tela inicial + HUD
for (const [lang, file] of [['en', '26-titulo-en.png'], ['es', '27-titulo-es.png']]) {
  await evaluate("document.getElementById('btn-settings').click()");
  await sleep(300);
  await evaluate(`(() => { const sel = document.querySelector('#settings-controls select');
    sel.value = '${lang}'; sel.dispatchEvent(new Event('change')); })()`);
  await sleep(400);
  await evaluate("document.getElementById('settings-close').click()");
  await evaluate("document.getElementById('title').classList.remove('hidden')");
  await sleep(400);
  await shot(file);
  await evaluate("document.getElementById('title').classList.add('hidden')");
  await sleep(300);
  await shot(file.replace('titulo', 'hud'));
}
// volta ao PT-BR
await evaluate("document.getElementById('btn-settings').click()");
await sleep(300);
await evaluate(`(() => { const sel = document.querySelector('#settings-controls select');
  sel.value = 'pt-BR'; sel.dispatchEvent(new Event('change')); })()`);
await sleep(300);
await evaluate("document.getElementById('settings-close').click()");

// Tamanhos variados com a cidade demo
await metrics(360, 640);
await navigate(base + '/?demo=1&dev=1');
await shot('28-mapa-360x640.png');
await metrics(768, 1024);
await navigate(base + '/?demo=1&dev=1');
await shot('29-mapa-tablet-768x1024.png');

// Capturas para a loja (cidade demo, 390x844)
await metrics(390, 844);
await navigate(base + '/?demo=1&dev=1');
await shot('loja-01-cidade.png', 'store/capturas');
await evaluate("document.getElementById('btn-build').click()");
await sleep(500);
await shot('loja-02-construir.png', 'store/capturas');
await evaluate("document.querySelector('#sheet-build .close').click()");
await evaluate("document.getElementById('btn-missions').click()");
await sleep(500);
await shot('loja-03-missoes.png', 'store/capturas');

console.log('consoleErrors:', JSON.stringify(consoleErrors));
ws.close();
chrome.kill();
if (consoleErrors.length) process.exit(2);
