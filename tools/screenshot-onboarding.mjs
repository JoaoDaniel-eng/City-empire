// Verificação visual 1.25: entrada do jogador novo (revelação
// progressiva), configurações com "mostrar tudo"/métricas locais e
// aviso de desbloqueio, em mobile 390×844 via file:// (offline).
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-onboarding.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9231',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ce-onboarding-'))}`,
  'about:blank',
], { stdio: 'ignore' });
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
    consoleErrors.push('EXCEPTION: '
      + (msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text));
  }
});
const send = (method, params = {}) => new Promise((resolve) => {
  const id = nextId++; pending.set(id, resolve);
  ws.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expr) => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true });
  if (r.result?.exceptionDetails) {
    console.log('evaluate erro:', r.result.exceptionDetails.exception?.description);
  }
  return r.result?.result?.value;
};
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(join(root, 'screenshots', name), Buffer.from(r.result.data, 'base64'));
  console.log('screenshot:', name);
}
const url = `file://${join(root, 'index.html')}`;
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });
await send('Page.navigate', { url });
await sleep(1200);
await evaluate('localStorage.clear()');
await send('Page.navigate', { url });
await sleep(1200);
await shot('onboarding-1-titulo-jogador-novo.png');
await evaluate("document.getElementById('btn-play').click()");
await sleep(600);
await shot('onboarding-2-introducao-marta.png');
// Pula a introdução: HUD limpa, sem botões de painéis avançados.
await evaluate("document.getElementById('intro-skip').click()");
await sleep(600);
console.log('HUD jogador novo:', await evaluate(`JSON.stringify({
  intel: document.getElementById('btn-intel').style.display,
  world: document.getElementById('btn-world').style.display,
  online: document.getElementById('btn-online').style.display,
  tutorial: document.getElementById('tutorial-text').textContent })`));
await shot('onboarding-3-hud-limpa-tutorial.png');
// Relatórios com a dica do próximo painel.
await evaluate("document.getElementById('btn-reports').click()");
await sleep(500);
await shot('onboarding-4-relatorios-proximo-painel.png');
await evaluate("document.querySelector('#sheet-report .close').click()");
// Configurações: mostrar tudo + jornada local.
await evaluate("document.getElementById('btn-settings').click()");
await sleep(500);
await shot('onboarding-5-configuracoes-mostrar-tudo.png');
await evaluate("document.querySelector('.settings-modal').scrollTop = 99999");
await sleep(400);
await shot('onboarding-5b-jornada-local.png');
await evaluate("document.getElementById('settings-close').click()");
// Marco real: cidade cresce (prefeitura + moradias + população) e o
// aviso de desbloqueio aparece; botões avançados surgem na HUD.
await evaluate(`(() => {
  const now = Date.now();
  placeBuilding(state, 'prefeitura', 3, 3, now - 60000);
  const spots = [[1,1],[2,1],[1,2],[5,1],[6,1],[1,5],[5,5]];
  for (const [x,y] of spots) placeBuilding(state, 'residencia', x, y, now - 60000);
  for (const b of state.buildings) b.readyAt = now - 1000;
  state.population = 60;
  updateHUD();
  return state.buildings.length;
})()`);
await sleep(700);
console.log('HUD após marco:', await evaluate(`JSON.stringify({
  intel: document.getElementById('btn-intel').style.display,
  world: document.getElementById('btn-world').style.display,
  toast: document.getElementById('toast').textContent,
  unlocked: state.onboarding.unlocked })`));
await shot('onboarding-6-desbloqueio-por-marco.png');
console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
ws.close();
chrome.kill();
