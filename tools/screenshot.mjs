// Verificação visual: Chromium headless via CDP, emulação mobile 390x844.
// Uso: CHROME=/caminho/do/chrome node tools/screenshot.mjs [urlBase]
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const base = process.argv[2] || 'http://localhost:8321';
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9223', '--user-data-dir=/tmp/ce-chrome-profile', 'about:blank',
], { stdio: 'ignore' });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9223/json/list')).json();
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
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  return r.result?.result?.value;
};
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'screenshots', name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', name);
}
async function navigate(url) {
  await send('Page.navigate', { url });
  await sleep(1200);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });

await navigate(base + '/');
console.log('innerWidth/innerHeight:', await evaluate('innerWidth + "x" + innerHeight'));
await shot('01-tela-inicial.png');

await navigate(base + '/?demo=1&dev=1');
await shot('02-mapa-cidade.png');

// Exercita o fluxo: abrir menu de construção
await evaluate("document.getElementById('btn-build').click()");
await sleep(500);
await shot('03-menu-construir.png');

// Fecha, abre missões
await evaluate("document.querySelector('#sheet-build .close').click(); document.getElementById('btn-missions').click()");
await sleep(500);
await shot('04-missoes.png');

// Prefeitura (nome da cidade + dados) e histórico econômico
await evaluate("document.querySelector('#sheet-missions .close').click(); document.getElementById('hud-city').click()");
await sleep(500);
await shot('06-prefeitura.png');
await evaluate("document.getElementById('city-ledger').click()");
await sleep(500);
await shot('07-historico.png');

// Melhorias
await evaluate("document.querySelector('#sheet-ledger .close').click(); document.getElementById('btn-upgrades').click()");
await sleep(500);
await shot('08-melhorias.png');

// Posicionando com rotação (fantasma + botão Girar)
await evaluate("document.querySelector('#sheet-upgrades .close').click(); document.getElementById('btn-build').click()");
await sleep(400);
await evaluate("document.querySelector('[data-type=mercado]').click()");
await sleep(300);
await evaluate("document.getElementById('place-rotate').click()");
// Toca num terreno livre na frente da cidade para o fantasma ficar visível
await evaluate(`(() => { const c = document.getElementById('game'); const r = c.getBoundingClientRect();
  const opts = { pointerId: 7, clientX: r.left + 105, clientY: r.top + 585, bubbles: true };
  c.dispatchEvent(new PointerEvent('pointerdown', opts));
  c.dispatchEvent(new PointerEvent('pointerup', opts)); })()`);
await sleep(400);
await shot('09-posicionando-girar.png');
await evaluate("document.getElementById('place-cancel').click()");

// Fase 2: relatórios (financeiro, gestores, regiões, população, serviços)
await navigate(base + '/?demo=1&dev=1');
await evaluate("document.getElementById('btn-reports').click()");
await sleep(500);
await shot('10-relatorios.png');
await evaluate("document.querySelector('[data-report=finance]').click()");
await sleep(500);
await shot('11-financeiro.png');
await evaluate("document.querySelector('#sheet-report .close').click(); document.getElementById('btn-reports').click()");
await sleep(400);
await evaluate("document.querySelector('[data-report=managers]').click()");
await sleep(500);
await shot('12-gestores.png');
await evaluate("document.querySelector('#sheet-report .close').click(); document.getElementById('btn-reports').click()");
await sleep(400);
await evaluate("document.querySelector('[data-report=regions]').click()");
await sleep(500);
await shot('13-regioes.png');
await evaluate("document.querySelector('#sheet-report .close').click(); document.getElementById('btn-reports').click()");
await sleep(400);
await evaluate("document.querySelector('[data-report=population]').click()");
await sleep(500);
await shot('14-populacao.png');
await evaluate("document.querySelector('#sheet-report .close').click(); document.getElementById('btn-reports').click()");
await sleep(400);
await evaluate("document.querySelector('[data-report=services]').click()");
await sleep(500);
await shot('15-servicos.png');
// Construir por categoria (aba Comercial)
await evaluate("document.querySelector('#sheet-report .close').click(); document.getElementById('btn-build').click()");
await sleep(400);
await evaluate("[...document.querySelectorAll('.tab')].find(t => t.textContent.includes('Comercial')).click()");
await sleep(500);
await shot('16-construir-categorias.png');

// Fluxo jogável real pela UI: cidade nova -> Jogar -> construir Prefeitura e Residência
await navigate('about:blank');
await send('Storage.clearDataForOrigin', { origin: base, storageTypes: 'local_storage' });
await navigate(base + '/');
await evaluate("document.getElementById('btn-play').click()");
await sleep(400);
await evaluate("document.getElementById('btn-build').click()");
await sleep(400);
await evaluate("document.querySelector('[data-type=prefeitura]').click()");
await sleep(300);
await evaluate("document.getElementById('place-confirm').click()");
await sleep(400);
await evaluate("document.getElementById('btn-build').click()");
await sleep(400);
await evaluate("document.querySelector('[data-type=residencia]').click()");
await sleep(300);
await evaluate("document.getElementById('place-confirm').click()");
await sleep(600);
await shot('05-inicio-da-cidade.png');
console.log('save gravado:', await evaluate("(localStorage.getItem('cityEmpireSaveV1') || '').length + ' bytes'"));
console.log('HUD moedas:', await evaluate("document.getElementById('hud-coins').textContent"));

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
ws.close();
chrome.kill();
