// Verificação visual Fase 19: universo vivo/história dinâmica (offline) +
// universo vivo no servidor em mobile 390×844, servidor local
// temporário com contas/save de demonstração semeados pelas APIs reais.
// Uso: CHROME=/caminho/do/chromium node tools/screenshot-phase19.mjs
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from '../server/app.mjs';
import { createState, placeBuilding, serializeState } from '../src/core/sim.js';
import * as sp from '../src/core/space.js';
import * as co from '../src/core/cosmos.js';
import * as cv from '../src/core/civilizations.js';
import * as eco from '../src/core/ecosystems.js';
import * as hum from '../src/core/human.js';
import * as fut from '../src/core/future.js';
import * as uni from '../src/core/universe.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const chromeBin = process.env.CHROME;
if (!chromeBin) { console.error('Defina CHROME=/caminho/do/chromium'); process.exit(1); }
mkdirSync(join(root, 'screenshots'), { recursive: true });

const tmp = mkdtempSync(join(tmpdir(), 'ce-f19-shot-'));
const app = await createApp({ dbPath: join(tmp, 'shot.db'), quiet: true,
  adminEmail: 'admin@captura.test', adminPassword: 'senha-admin-captura',
  environment: 'test', backupDir: join(tmp, 'backups') });
await new Promise((r) => app.server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${app.server.address().port}`;
console.log('servidor de captura em', base);

async function api(path, { token, method = 'GET', body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${path} -> ${res.status} ${JSON.stringify(data)}`);
  return data;
}
async function tryStep(label, fn) {
  try { const out = await fn(); console.log('seed ok:', label); return out; }
  catch (error) { console.log('seed pulado:', label, '-', error.message); return null; }
}

// Save local de demonstração com programa espacial avançado (mesmas funções
// do jogo): agência, satélites, colônias Lua/Marte, rotas e missão ativa.
function demoSave() {
  const now = Date.now();
  const s = createState(now);
  s.world.eraIndex = 8;
  s.world.science.done.push('espaco_1', 'espaco_2');
  s.world.science.points = 4000;
  s.coins = 9000000;
  s.population = 3200;
  placeBuilding(s, 'prefeitura', 3, 3, now - 3600_000);
  placeBuilding(s, 'centro_espacial', 1, 5, now - 3600_000);
  placeBuilding(s, 'plataforma_satelites', 4, 5, now - 3600_000);
  for (const b of s.buildings) b.readyAt = now - 1000;
  s.world.stocks.alimentos = 8000;
  s.stock = { raw: 4000, goods: 4000 };
  sp.foundSpaceAgency(s, { name: 'Agência Aurora' }, now);
  for (const t of ['propulsao', 'habitats', 'energia_eficiente', 'reciclagem',
    'agricultura_controlada', 'automacao_espacial', 'robotica_espacial']) {
    s.space.tech.done.push(t);
  }
  for (const id of ['comunicacao', 'comunicacao', 'meteorologico', 'cientifico',
    'navegacao', 'observacao', 'estacao']) sp.launchSatellite(s, id, now);
  for (const dest of ['lua', 'marte']) {
    s.space.explored[dest] = { missions: 3, knowledge: 70, firstAt: now };
  }
  const lua = sp.foundColony(s, 'lua', { name: 'Nova Aurora Lunar' }, now).colony;
  const marte = sp.foundColony(s, 'marte', { name: 'Porto Vermelho' }, now).colony;
  for (const colony of [lua, marte]) {
    colony.pop = colony.destId === 'lua' ? 520 : 260;
    colony.housing = 900;
    sp.createSpaceRoute(s, { from: 'terra', to: colony.id, kind: 'suprimentos', capacity: 40 }, now);
    sp.createSpaceRoute(s, { from: colony.id, to: 'terra', kind: 'carga', capacity: 40 }, now);
  }
  sp.startSpaceMission13(s, 'tripulada', 'asteroides', now);
  sp.spaceStepHours(s, 24 * 30, now + 30 * 24 * 3600_000);
  // Fase 14 na demo: classificação, recursos, energia, megaprojeto e
  // sistema Auriga explorado com colônia distante (só captura).
  s.coins = 90000000;
  s.world.stocks.espacial = 20000;
  s.world.science.points = 20000;
  s.world.science.totalEarned = 50000;
  s.space.counters.missionsDone = 30;
  s.space.counters.tradeVolume = 800000;
  co.ensureCosmos(s, now);
  for (const r of co.COSMOS_RESOURCES) s.cosmos.resources[r.id] = 4000;
  s.cosmos.energySources = { reator_eficiente: 8, coletores_solares: 8, fusao: 4,
    rede_orbital: 3, armazenamento: 6, distribuicao: 2, automacao_energetica: 2 };
  s.cosmos.built = { elevador_espacial: 1, plataforma_energia_orbital: 1 };
  s.cosmos.counters.megaBuilt = 2;
  co.startMegaproject(s, 'anel_orbital', now);
  co.startTerraform(s, 'recuperacao_ambiental', 'lua', {}, now);
  s.cosmos.systems.auriga = { explored: true, knowledge: 80, exploringDaysLeft: 0 };
  co.foundDistantColony(s, 'auriga', { name: 'Nova Auriga' }, now);
  co.createInterstellarRoute(s, s.cosmos.distantColonies[0].id, 40, now);
  co.cosmosStepHours(s, 24 * 60, now + 60 * 24 * 3600_000);
  // Fase 15 na demo: civilizações autônomas evoluídas + proposta/projeto.
  cv.civStepDays(s, 720, now);
  cv.proposeToCivilization(s, 'porto_claro', 'tratado_comercial', 0, now);
  const jointDemo = cv.createJointProjectLocal(s, 'ilhas_livres', 'ambiente',
    'Restauração Serena', 200000, now);
  if (jointDemo.ok) cv.contributeJointLocal(s, jointDemo.project.id, 30000, now);
  // Fase 16 na demo: ecossistemas evoluídos, projetos, áreas protegidas,
  // evento pendente e estudo de Auriga (vida fictícia rotulada).
  eco.ecoStepDays(s, 720, now);
  eco.createProtectedArea(s, 'parque_natural', 'vale_central', now);
  eco.createProtectedArea(s, 'corredor_ecologico', 'floresta_vale', now);
  eco.startEcoProject(s, 'reflorestamento', 'vale_central', now);
  eco.startEcoProject(s, 'energia_limpa', 'vale_central', now);
  s.space.explored.auriga = { missions: 4, knowledge: 80, firstAt: now };
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.studyPlanetEcosystem(s, 'auriga', now);
  eco.ecoStepDays(s, 60, now);
  if (!s.ecosystems.events.pending) {
    s.ecosystems.regions.vale_central.groups.predadores = 9;
    eco.ecoStepDays(s, 3, now);
  }
  // Fase 17 na demo: sociedade/cultura evoluídas, investimentos,
  // programas, rota turística, festival e consulta pendente.
  hum.humanStepDays(s, 720, now);
  hum.investHumanArea(s, 'educacao', now);
  hum.investHumanArea(s, 'saude', now);
  hum.investHumanArea(s, 'cultura', now);
  hum.startHumanProgram(s, 'requalificacao', now);
  hum.startHumanProgram(s, 'circuito_festivais', now);
  hum.addTourismRoute(s, 'cultural', now);
  hum.celebrateFestival(s, now);
  hum.humanStepDays(s, 180, now);
  hum.callConsultation(s, 'educacao', now);
  // Fase 18 na demo: ramos/sistemas do futuro, IA supervisionada ligada
  // pelo jogador, recomendações e nova era (só captura).
  s.world.science.done.push('ia_1', 'robotica_1', 'biotec_1',
    'computacao_1', 'energia_1', 'engenharia_2');
  s.world.science.points = 20000;
  s.coins = 90000000;
  fut.ensureFuture(s, now);
  for (const id of Object.keys(fut.FUTURE18_BRANCHES)) {
    s.future.branches[id] = 4;
  }
  for (const system of fut.FUTURE18_SYSTEMS) {
    if (system.minLevel <= 3) s.future.systems[system.id] = 3;
  }
  fut.setFutureAiControls(s, { enabled: true, priority: 'inovacao',
    dailyCap: 20000, reserve: 1000000, maxOperationalCost: 8000 }, now);
  fut.futureStepDays(s, 540, now);
  fut.refreshFutureRecommendations(s, now);
  fut.advanceFutureEra(s, now);
  // Fase 19 na demo: universo vivo evoluído, organizações com adesão/
  // contribuição/voto e ajuda de recuperação (só captura).
  s.coins = 90000000;
  uni.universeStepDays(s, 1080, now);
  uni.joinUniverseOrg(s, 'assembleia', now);
  uni.joinUniverseOrg(s, 'fundo_humanitario', now);
  uni.contributeUniverseProgram(s, 'assembleia', 20000, now);
  const openOrg = Object.entries(s.universe.orgs)
    .find(([, org]) => org.resolution && !org.resolution.result);
  if (openOrg) {
    uni.joinUniverseOrg(s, openOrg[0], now);
    uni.voteUniverseResolution(s, openOrg[0], true, now);
  }
  uni.fundUniverseRecovery(s, 'vila_ferro', 15000, now);
  s.coins = 9000000; // dentro do limite plausível do servidor
  s.lastSeen = now; s.maxSeen = now; s.lastTick = now;
  return serializeState(s, now);
}
const saveJson = demoSave();

async function makePlayer(email, name) {
  const reg = await api('/api/auth/register', { method: 'POST',
    body: { email, password: 'senha-forte-123', displayName: name, consent: true } });
  const save = JSON.parse(saveJson);
  save.world.stocks.espacial = 40;
  await api('/api/sync', { token: reg.token, method: 'POST',
    body: { save, baseRevision: 0, idempotencyKey: `shot-${email}` } });
  return reg;
}
const ana = await makePlayer('ana@captura.test', 'Ana Prefeita');
const bruno = await makePlayer('bruno@captura.test', 'Bruno Prefeito');
await tryStep('adesão organização', () => api(
  '/api/universe/organizations/fundo_humanitario/join',
  { token: ana.token, method: 'POST', body: {} }));
const project = await tryStep('programa do universo', () => api('/api/universe/programs',
  { token: ana.token, method: 'POST',
    body: { orgId: 'fundo_humanitario', civId: 'vila_ferro',
      title: 'Reconstrução conjunta do universo', goalCoins: 300000 } }));
if (project) {
  await tryStep('contribuição programa', () => api(
    `/api/universe/programs/${project.program.id}/contribute`,
    { token: ana.token, method: 'POST',
      body: { coins: 50000, idempotencyKey: 'shot-uni-contrib' } }));
}

const chrome = spawn(chromeBin, ['--headless', '--disable-gpu', '--no-sandbox',
  '--hide-scrollbars', '--remote-debugging-port=9239',
  '--user-data-dir=/tmp/ce-chrome-profile19', 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let wsUrl = null;
for (let i = 0; i < 40 && !wsUrl; i++) {
  try {
    const list = await (await fetch('http://localhost:9239/json/list')).json();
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
const session = JSON.stringify({ token: ana.token, user: ana.user, revision: 1, apiUrl: '' });
await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `localStorage.setItem('cityEmpireOnlineV1', ${JSON.stringify(session)});`
    + `localStorage.setItem('cityEmpireSaveV1', ${JSON.stringify(saveJson)});`,
});
// Sem ?demo: o save de demonstração semeado no localStorage é o carregado.
await send('Page.navigate', { url: `${base}/` });
await sleep(2800);
await evaluate("document.getElementById('title').classList.add('hidden')");
await evaluate("document.getElementById('btn-world').click()");
await sleep(900);
const tabFound = await evaluate(
  "!!document.querySelector('[data-world-tab=\"universo19\"]')");
console.log('aba Universo presente:', tabFound);
if (tabFound) {
  await evaluate("document.querySelector('[data-world-tab=\"universo19\"]').click()");
  await sleep(900);
}
console.log('universo:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 340).replace(/\\n/g, ' | ')"));
await shot('fase19-universo-mobile.png');
await evaluate(`(() => { let el = document.getElementById('world-body');
  while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
  if (el) el.scrollTop = 2200; return el ? el.className : 'none'; })()`);
await sleep(600);
console.log('detalhe:', await evaluate(
  "document.getElementById('world-body').innerText.slice(0, 300).replace(/\\n/g, ' | ')"));
await shot('fase19-organizacoes-mobile.png');
await evaluate(`(() => { let el = document.getElementById('world-body');
  while (el && el.scrollHeight <= el.clientHeight) el = el.parentElement;
  if (el) el.scrollTop = 100000; })()`);
await sleep(600);
await shot('fase19-historia-mobile.png');
// Universo vivo no painel Online (servidor).
await evaluate("document.querySelector('#sheet-world .close-btn, #sheet-world [data-close]')?.click()");
await sleep(400);
await evaluate("document.getElementById('btn-online').click()");
await sleep(1500);
const coopTab = await evaluate(
  "!!document.querySelector('[data-online-tab=\"universo\"]')");
console.log('aba Universo (online) presente:', coopTab);
if (coopTab) {
  await evaluate("document.querySelector('[data-online-tab=\"universo\"]').click()");
  for (let i = 0; i < 20; i++) {
    const text = await evaluate(
      "document.getElementById('online-body').innerText") || '';
    if (text.includes('Programas coletivos') || text.includes('ainda não tem')
      || text.includes('indisponível')) break;
    await sleep(400);
  }
}
console.log('online:', await evaluate(
  "document.getElementById('online-body').innerText.slice(0, 340).replace(/\\n/g, ' | ')"));
await shot('fase19-online-mobile.png');

console.log('erros de console:', consoleErrors.length ? consoleErrors : 'nenhum');
chrome.kill();
app.server.close();
await app.close();
rmSync(tmp, { recursive: true, force: true });
process.exit(consoleErrors.length ? 1 : 0);
