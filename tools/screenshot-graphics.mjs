// Capturas antes/depois da melhoria de gráficos (mobile 390×844, file://).
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-graphics.mjs antes|depois
// Gera screenshots/graficos-<prefixo>-{inicial,desenvolvida,zoom-perto,zoom-longe,era-avancada}.png
// e mede o tempo de quadro de drawScene com 300 edifícios (cidade grande).
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const prefix = process.argv[2] || 'antes';
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const chrome = spawn(chromeBin, [
  '--headless', '--disable-gpu', '--no-sandbox', '--hide-scrollbars',
  '--remote-debugging-port=9237',
  `--user-data-dir=${mkdtempSync(join(tmpdir(), 'ce-graficos-'))}`,
  'about:blank',
], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9237/json/list')).json();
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
const base = `file://${join(root, 'index.html')}`;
await send('Page.enable');
await send('Runtime.enable');
await send('Emulation.setDeviceMetricsOverride',
  { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await send('Emulation.setTouchEmulationEnabled', { enabled: true });

// 1) Cidade inicial (jogador novo, tutorial visível)
await send('Page.navigate', { url: base });
await sleep(1100);
await evaluate('localStorage.clear()');
await send('Page.navigate', { url: base });
await sleep(1100);
await evaluate("document.getElementById('btn-play').click()");
await sleep(500);
await evaluate("document.getElementById('intro-skip')?.click()");
await sleep(700);
await shot(`graficos-${prefix}-inicial.png`);

// 2) Cidade desenvolvida (demo de captura, era espacial)
await send('Page.navigate', { url: `${base}?demo=1&dev=1` });
await sleep(1500);
await shot(`graficos-${prefix}-desenvolvida.png`);

// 3) Zoom perto no centro da cidade demo
await evaluate(`(() => { const c = isoToWorld(5, 5); camera.zoom = 1.7;
  camera.x = 195 - c.x * camera.zoom; camera.y = 400 - c.y * camera.zoom; })()`);
await sleep(600);
await shot(`graficos-${prefix}-zoom-perto.png`);

// 4) Zoom longe (cidade inteira)
await evaluate(`(() => { const c = isoToWorld(8, 8); camera.zoom = 0.42;
  camera.x = 195 - c.x * camera.zoom; camera.y = 400 - c.y * camera.zoom; })()`);
await sleep(600);
await shot(`graficos-${prefix}-zoom-longe.png`);

// 5) Era avançada (última paleta de era)
await evaluate(`(() => { state.world.eraIndex = 8; centerCamera(); })()`);
await sleep(700);
await shot(`graficos-${prefix}-era-avancada.png`);

// Desempenho: tempo de quadro de drawScene com 300 edifícios.
const perf = await evaluate(`(() => {
  const demoBench = (() => { const now0 = Date.now(); const t = performance.now();
    for (let i = 0; i < 60; i++) drawScene(ctx, { width: 390, height: 844 }, state, camera,
      { now: now0, timeMs: i * 16, quality: 'alta', animations: true });
    return +((performance.now() - t) / 60).toFixed(2); })();
  const types = ['residencia','mercado','oficina','parque','escola','posto','usina','padaria','predio_residencial','fabrica_alimentos'];
  const now = Date.now();
  const big = JSON.parse(JSON.stringify(state));
  big.gridSize = 24; big.territory = 2;
  big.buildings = [];
  let id = 1;
  for (let i = 0; i < 300; i++) {
    big.buildings.push({ id: id++, type: types[i % types.length],
      x: (i % 20), y: Math.floor(i / 20), level: 1 + (i % 5),
      rotation: i % 4, stored: i % 3 === 0 ? 20 : 0,
      placedAt: now - 3600000, readyAt: now - 1000, invested: 1000 });
  }
  const cam = { x: 195, y: 120, zoom: 0.55 };
  const view = { width: 390, height: 844 };
  // aquecimento
  for (let i = 0; i < 5; i++) drawScene(ctx, view, big, cam, { now, timeMs: i * 16, quality: 'alta', animations: true });
  const frames = 60;
  const t0 = performance.now();
  for (let i = 0; i < frames; i++) drawScene(ctx, view, big, cam, { now, timeMs: i * 16, quality: 'alta', animations: true });
  const alta = (performance.now() - t0) / frames;
  const t1 = performance.now();
  for (let i = 0; i < frames; i++) drawScene(ctx, view, big, cam, { now, timeMs: i * 16, quality: 'baixa', animations: false });
  const baixa = (performance.now() - t1) / frames;
  const bench = (st, q, anim) => { const t = performance.now();
    for (let i = 0; i < frames; i++) drawScene(ctx, view, st, cam, { now, timeMs: i * 16, quality: q, animations: anim });
    return +((performance.now() - t) / frames).toFixed(2); };
  const empty = JSON.parse(JSON.stringify(big)); empty.buildings = [];
  const noStored = JSON.parse(JSON.stringify(big));
  for (const b of noStored.buildings) b.stored = 0;
  return JSON.stringify({ cidadeDemoMs: demoBench, edificiosDemo: state.buildings.length, edificios: big.buildings.length,
    soTerreno: bench(empty, 'alta', true),
    semColeta: bench(noStored, 'alta', true),
    msQuadroAlta: +alta.toFixed(2), msQuadroBaixa: +baixa.toFixed(2) });
})()`);
console.log('desempenho 300 edifícios:', perf);
console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
ws.close();
chrome.kill();
