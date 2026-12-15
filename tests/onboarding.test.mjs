// Testes dos pontos fracos adiados (1.25.0-beta): entrada do jogador
// novo com revelação progressiva, servidor dormindo (listen-first +
// retry com backoff), métricas locais e EN/ES da entrada.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createState, placeBuilding, collectBuilding, serializeState,
  deserializeState, computeStats,
} from '../src/core/sim.js';
import {
  PANEL_GROUP_IDS, WORLD_TAB_GROUP, isGroupVisible, isWorldTabVisible,
  isOnlineTabVisible, visibleWorldTabs, refreshUnlocks, markAnnounced,
  setShowAllPanels, nextLockedGroup, onboardingMetricsSummary,
  setOnboardingMetricsEnabled, clearOnboardingMetrics,
} from '../src/core/onboarding.js';
import { STRINGS, setLanguage, t } from '../src/data/i18n.js';
import {
  CLIENT_VERSION, createOnlineClient, isRetryableRequest,
} from '../src/core/online.js';
import { createApp, BETA_VERSION } from '../server/app.mjs';
import { openDb } from '../server/db.mjs';

const NOW = 1_700_000_000_000;
const stats = (cityLevel, population) => ({ cityLevel, population });

test('1.25 jogador novo não vê painéis avançados (global/espaço/cósmico/sociedade/universal)', () => {
  const s = createState(NOW);
  const st = computeStats(s, NOW);
  for (const group of PANEL_GROUP_IDS) {
    assert.equal(isGroupVisible(s, group, st), false, `grupo ${group} escondido`);
  }
  for (const tab of ['vivo', 'espaco', 'cosmico', 'sociedade17', 'autonomia27',
    'universal28', 'consolidacao29', 'governanca24', 'tempo26']) {
    assert.equal(isWorldTabVisible(s, tab, st), false, `aba ${tab} escondida`);
  }
  assert.deepEqual(visibleWorldTabs(s, Object.keys(WORLD_TAB_GROUP).map((id) => [id, id]), st), []);
  // Online básico (conta/sync) nunca é escondido dentro do painel;
  // camadas avançadas online seguem os grupos.
  assert.equal(isOnlineTabVisible(s, 'conta', st), true);
  assert.equal(isOnlineTabVisible(s, 'sociedade', st), false);
  assert.equal(isOnlineTabVisible(s, 'geopolitica', st), false);
  assert.equal(isOnlineTabVisible(s, 'universal', st), false);
  assert.equal(nextLockedGroup(s, st).id, 'assistente');
});

test('1.25 desbloqueio por marco real: nível/população e era', () => {
  const s = createState(NOW);
  // Nível 2 (20 hab): assistente + online; mundo ainda não.
  assert.deepEqual(refreshUnlocks(s, stats(2, 20), NOW + 1000).sort(),
    ['assistente', 'online']);
  assert.equal(isGroupVisible(s, 'assistente', stats(2, 20)), true);
  assert.equal(isGroupVisible(s, 'mundo', stats(2, 20)), false);
  // Nível 3 (50 hab): império + painel global básico, sem cósmico.
  const newly = refreshUnlocks(s, stats(3, 50), NOW + 2000);
  assert.deepEqual(newly.sort(), ['imperio', 'mundo']);
  assert.equal(isWorldTabVisible(s, 'vivo', stats(3, 50)), true);
  assert.equal(isWorldTabVisible(s, 'cosmico', stats(3, 50)), false);
  // Aviso amigável: anunciado uma vez, não repete.
  markAnnounced(s, 'mundo');
  assert.deepEqual(refreshUnlocks(s, stats(3, 50), NOW + 3000), []);
  // Desbloqueado é persistido: população cair não esconde de novo.
  assert.equal(isGroupVisible(s, 'mundo', stats(1, 0)), true);
  // Era como caminho alternativo (exploração espacial = era 6 → cósmico).
  const s2 = createState(NOW);
  s2.world.eraIndex = 6;
  assert.equal(isGroupVisible(s2, 'cosmico', stats(1, 0)), true);
  assert.equal(isGroupVisible(s2, 'universal', stats(1, 0)), false);
});

test('1.25 save antigo/veterano mantém TUDO visível na migração', () => {
  const old = createState(NOW);
  placeBuilding(old, 'prefeitura', 3, 3, NOW);
  placeBuilding(old, 'residencia', 1, 1, NOW);
  old.population = 500;
  delete old.onboarding; // save de antes da 1.25
  const { state, recovered } = deserializeState(serializeState(old, NOW), NOW);
  assert.equal(recovered, false);
  assert.equal(state.onboarding.veteran, true);
  assert.equal(state.onboarding.showAll, true);
  const st = stats(1, 0); // mesmo sem marco atual, nada some
  for (const group of PANEL_GROUP_IDS) {
    assert.equal(isGroupVisible(state, group, st), true, group);
  }
  assert.equal(state.buildings.length, 2, 'progresso intacto');
  assert.equal(state.onboarding.metrics.startedAt, null, 'sem métrica inventada');
  // Save antigo sem progresso nenhum (só criou a cidade) é jogador novo.
  const fresh = createState(NOW);
  delete fresh.onboarding;
  const loaded = deserializeState(serializeState(fresh, NOW), NOW).state;
  assert.equal(loaded.onboarding.veteran, false);
  assert.equal(isGroupVisible(loaded, 'cosmico', stats(1, 0)), false);
});

test('1.25 "mostrar tudo" libera tudo e desligar não esconde o já desbloqueado', () => {
  const s = createState(NOW);
  refreshUnlocks(s, stats(3, 50), NOW);
  setShowAllPanels(s, true);
  for (const group of PANEL_GROUP_IDS) {
    assert.equal(isGroupVisible(s, group, stats(1, 0)), true, group);
  }
  setShowAllPanels(s, false);
  assert.equal(isGroupVisible(s, 'mundo', stats(1, 0)), true, 'já desbloqueado fica');
  assert.equal(isGroupVisible(s, 'cosmico', stats(1, 0)), false, 'não ganho volta a esperar o marco');
});

test('1.25 métricas locais: 1º prédio/coleta/nível, desligar e limpar', () => {
  const s = createState(NOW);
  const r = placeBuilding(s, 'prefeitura', 3, 3, NOW + 30_000);
  assert.equal(r.ok, true);
  r.building.stored = 50;
  r.building.readyAt = NOW;
  const c = collectBuilding(s, r.building.id, NOW + 90_000);
  assert.equal(c.ok, true);
  refreshUnlocks(s, stats(2, 20), NOW + 180_000);
  assert.deepEqual(onboardingMetricsSummary(s), {
    enabled: true, startedAt: NOW,
    firstBuildingSec: 30, firstCollectSec: 90, firstLevelSec: 180,
  });
  // Desligado: nada novo é medido.
  const s2 = createState(NOW);
  setOnboardingMetricsEnabled(s2, false, NOW);
  placeBuilding(s2, 'prefeitura', 3, 3, NOW + 10_000);
  assert.equal(onboardingMetricsSummary(s2).firstBuildingSec, null);
  // Limpar: tempos somem e a base recomeça (só local).
  clearOnboardingMetrics(s, NOW + 200_000);
  const cleared = onboardingMetricsSummary(s);
  assert.equal(cleared.firstBuildingSec, null);
  assert.equal(cleared.startedAt, NOW + 200_000);
});

test('1.25 EN/ES dos textos de entrada/tutorial/HUD/desbloqueio/acordando', () => {
  const keys = ['tutUpgrade', 'showAllPanels', 'unlockToast', 'lockedPanelTitle',
    'lockedPanelBody', 'unlockReqLevel', 'nextPanelHint', 'wakingTitle',
    'wakingBody', 'wakingRetry', 'metricsTitle', 'metricsNote',
    'metricsFirstBuilding', 'metricsFirstCollect', 'metricsFirstLevel',
    'group_assistente', 'group_mundo', 'group_cosmico', 'group_universal',
    'intro1', 'intro2', 'intro3', 'tutCityHall', 'tutCollect', 'level',
    'build', 'missions', 'version'];
  for (const lang of ['pt-BR', 'en', 'es']) {
    for (const key of keys) {
      assert.ok(STRINGS[lang][key], `${lang}.${key} existe`);
    }
    assert.match(STRINGS[lang].version, /1\.26\.0-beta/);
  }
  setLanguage('en');
  assert.match(t('wakingTitle'), /Waking up/);
  assert.match(t('unlockToast', { panel: 'X' }), /New panel unlocked: X/);
  setLanguage('es');
  assert.match(t('wakingTitle'), /Despertando/);
  setLanguage('pt-BR');
  assert.match(t('tutUpgrade'), /Melhorar/);
});

function fakeStorage() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k) };
}
const noSleep = async () => {};

test('1.25 cliente online: retry com backoff só onde é seguro', async () => {
  assert.equal(isRetryableRequest('GET', null), true);
  assert.equal(isRetryableRequest('POST', { idempotencyKey: 'k' }), true);
  assert.equal(isRetryableRequest('POST', { email: 'a@b.c' }), false);
  assert.equal(isRetryableRequest('POST', { idempotencyKey: 'k' }, { keepalive: true }), false);

  // GET acorda: 503 waking, erro de rede, depois sucesso.
  let calls = 0; const retries = [];
  const client = createOnlineClient({
    storage: fakeStorage(), getApiUrl: () => 'https://exemplo',
    sleepFn: noSleep, onRetry: (info) => retries.push(info),
    fetchFn: async () => {
      calls++;
      if (calls === 1) return { ok: false, status: 503, json: async () => ({ code: 'waking', error: 'acordando' }) };
      if (calls === 2) throw new Error('rede');
      return { ok: true, status: 200, json: async () => ({ ok: true }) };
    },
  });
  const r = await client.world();
  assert.equal(r.ok, true);
  assert.equal(calls, 3);
  assert.equal(retries.length, 2);

  // POST sem idempotência (login) NÃO repete; 400 também não.
  let loginCalls = 0;
  const client2 = createOnlineClient({
    storage: fakeStorage(), getApiUrl: () => 'https://exemplo', sleepFn: noSleep,
    fetchFn: async () => { loginCalls++; throw new Error('rede'); },
  });
  await client2.login({ email: 'a@b.c', password: 'x' });
  assert.equal(loginCalls, 1);
  let badCalls = 0;
  const client3 = createOnlineClient({
    storage: fakeStorage(), getApiUrl: () => 'https://exemplo', sleepFn: noSleep,
    fetchFn: async () => { badCalls++; return { ok: false, status: 400, json: async () => ({ error: 'ruim' }) }; },
  });
  await client3.world();
  assert.equal(badCalls, 1);
});

test('1.25 health: estado waking enquanto acorda, online quando responde', async () => {
  let calls = 0; const retries = [];
  const client = createOnlineClient({
    storage: fakeStorage(), getApiUrl: () => 'https://exemplo',
    sleepFn: noSleep, onRetry: (info) => retries.push(info),
    fetchFn: async () => {
      calls++;
      if (calls < 3) return { ok: false, status: 503, json: async () => ({ state: 'waking', code: 'waking' }) };
      return { ok: true, status: 200, json: async () => ({ version: CLIENT_VERSION }) };
    },
  });
  const health = await client.health();
  assert.equal(health.ok, true);
  assert.equal(health.state, 'online');
  assert.equal(retries.length, 2);
  const sleepy = createOnlineClient({
    storage: fakeStorage(), getApiUrl: () => 'https://exemplo', sleepFn: noSleep,
    fetchFn: async () => ({ ok: false, status: 503, json: async () => ({ state: 'waking', code: 'waking' }) }),
  });
  const still = await sleepy.health({ retryDelays: [1] });
  assert.equal(still.ok, false);
  assert.equal(still.state, 'waking');
});

test('1.25 servidor listen-first: shell e waking antes do banco, ready depois', async () => {
  const slowOpenDb = async (opts) => {
    await new Promise((resolve) => setTimeout(resolve, 350));
    return openDb(opts);
  };
  const started = Date.now();
  const { server, boot, ready } = await createApp({
    listenFirst: true, port: 0, dbPath: ':memory:', quiet: true,
    openDb: slowOpenDb, bootSleepFn: noSleep,
  });
  const listenMs = Date.now() - started;
  assert.ok(listenMs < 350, `porta abriu antes do banco (${listenMs}ms)`);
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const shell = await fetch(`${base}/`);
    assert.equal(shell.status, 200, 'jogo servido enquanto acorda');
    assert.match(await shell.text(), /CITY/);
    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 503);
    assert.equal((await health.json()).state, 'waking');
    const api = await fetch(`${base}/api/version`);
    assert.equal(api.status, 503);
    assert.equal((await api.json()).code, 'waking');
    const app = await ready;
    assert.equal(boot.ready, true);
    assert.ok(boot.readyAt >= boot.startedAt);
    const health2 = await (await fetch(`${base}/health`)).json();
    assert.equal(health2.ok, true);
    assert.equal(health2.state, 'ready');
    assert.equal(health2.version, '1.26.0-beta');
    assert.equal(typeof health2.bootMs, 'number');
    const version = await (await fetch(`${base}/api/version`)).json();
    assert.equal(version.features.progressiveOnboarding, true);
    assert.equal(version.features.wakingServer, true);
    assert.equal(version.features.purchases, false);
    await app.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('1.25 servidor: inicialização do banco com retries (backoff)', async () => {
  let attempts = 0;
  const flakyOpenDb = async (opts) => {
    attempts++;
    if (attempts < 3) throw new Error('banco acordando (simulado)');
    return openDb(opts);
  };
  const app = await createApp({
    dbPath: ':memory:', quiet: true, openDb: flakyOpenDb,
    bootSleepFn: noSleep, bootRetryBaseMs: 1,
  });
  assert.equal(attempts, 3);
  assert.equal(app.boot.attempts, 3);
  assert.equal(app.boot.ready, true);
  await app.close();
});

test('1.25 PWA: service worker serve cache sem esperar o cold start', () => {
  const sw = readFileSync(new URL('../public/sw.js', import.meta.url), 'utf8');
  assert.match(sw, /3500/, 'teto de espera da navegação');
  assert.match(sw, /Promise\.race/, 'corrida rede × teto');
  assert.match(sw, /return cached/, 'cache responde enquanto acorda');
  assert.match(sw, /\/api\//, 'API continua nunca cacheada');
});

test('1.25 versão alvo em cliente, servidor e package', () => {
  assert.equal(CLIENT_VERSION, '1.26.0-beta');
  assert.equal(BETA_VERSION, '1.26.0-beta');
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.version, '1.26.0-beta');
});
