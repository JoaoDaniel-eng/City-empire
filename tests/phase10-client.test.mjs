// City Empire — testes do cliente da Fase 10 (mundo vivo).
// Só cliente puro, sem DOM e sem rede: fetch falso captura rotas/payloads,
// o espelho local usa storage injetável e o fallback offline não inventa
// dados. O servidor é testado em paralelo pelo coordenador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CLIENT_VERSION, WORLD_MIRROR_KEY, createOnlineClient,
  saveWorldMirror, loadWorldMirror, worldMirrorAge, formatWorldMirrorAge,
  summarizeWorldChanges,
} from '../src/core/online.js';

function fakeStorage(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => { map.set(k, String(v)); },
    removeItem: (k) => { map.delete(k); },
  };
}
function fakeFetch(calls, payload = { ok: true }) {
  return async (url, options = {}) => {
    calls.push({ url, options, body: options.body ? JSON.parse(options.body) : undefined });
    return { ok: true, status: 200, json: async () => payload };
  };
}
function clientWith(calls, storage = fakeStorage()) {
  return createOnlineClient({
    fetchFn: fakeFetch(calls),
    storage,
    getApiUrl: () => 'https://servidor.exemplo',
  });
}

test('F10 CLIENT_VERSION sobe para 1.17.0-beta', () => {
  assert.equal(CLIENT_VERSION, '1.17.0-beta');
});

test('F10 world() monta a query do contrato e omite parâmetros vazios', async () => {
  const calls = [];
  const client = clientWith(calls);
  await client.world();
  assert.equal(calls[0].url, 'https://servidor.exemplo/api/world');
  assert.equal(calls[0].options.method, 'GET');

  await client.world({ sinceRevision: 42, category: 'clima', region: 'Sul', historyLimit: 60 });
  const url = new URL(calls[1].url);
  assert.equal(url.pathname, '/api/world');
  assert.equal(url.searchParams.get('sinceRevision'), '42');
  assert.equal(url.searchParams.get('category'), 'clima');
  assert.equal(url.searchParams.get('region'), 'Sul');
  assert.equal(url.searchParams.get('historyLimit'), '60');

  await client.world({ category: '', region: undefined, historyLimit: null });
  assert.equal(calls[2].url, 'https://servidor.exemplo/api/world');
});

test('F10 trade/contribute/claim/preparedness/seen chamam rotas e payloads certos', async () => {
  const calls = [];
  const storage = fakeStorage({
    cityEmpireOnlineV1: JSON.stringify({ token: 'tok-teste', user: { id: 7 }, revision: 3, apiUrl: '' }),
  });
  const client = clientWith(calls, storage);

  await client.worldTrade({ resource: 'alimentos', quantity: 25, side: 'buy' });
  assert.equal(calls[0].url, 'https://servidor.exemplo/api/world/trade');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].body.resource, 'alimentos');
  assert.equal(calls[0].body.quantity, 25);
  assert.equal(calls[0].body.side, 'buy');
  assert.ok(calls[0].body.idempotencyKey, 'idempotencyKey gerada');
  assert.equal(calls[0].options.headers.Authorization, 'Bearer tok-teste');
  assert.equal(calls[0].options.headers['X-Client-Version'], '1.17.0-beta');

  await client.worldTrade({ resource: 'tech', quantity: 2, side: 'sell', idempotencyKey: 'chave-fixa' });
  assert.equal(calls[1].body.idempotencyKey, 'chave-fixa', 'chave fornecida é preservada p/ retry');

  await client.worldContribute('ponte global/1', { coins: 1500 });
  assert.equal(calls[2].url,
    'https://servidor.exemplo/api/world/projects/ponte%20global%2F1/contribute');
  assert.equal(calls[2].body.coins, 1500);
  assert.ok(calls[2].body.idempotencyKey);

  await client.worldClaim('ponte-global');
  assert.equal(calls[3].url,
    'https://servidor.exemplo/api/world/projects/ponte-global/claim');
  assert.ok(calls[3].body.idempotencyKey);

  await client.worldClaim('ponte-global', { idempotencyKey: 'claim-fixo' });
  assert.equal(calls[4].body.idempotencyKey, 'claim-fixo');

  await client.worldPreparedness({ coins: 800 });
  assert.equal(calls[5].url, 'https://servidor.exemplo/api/world/preparedness');
  assert.equal(calls[5].body.coins, 800);
  assert.ok(calls[5].body.idempotencyKey);

  await client.worldSeen(99);
  assert.equal(calls[6].url, 'https://servidor.exemplo/api/world/seen');
  assert.deepEqual(calls[6].body, { revision: 99 });

  const keys = [calls[0], calls[2], calls[3], calls[5]].map((c) => c.body.idempotencyKey);
  assert.equal(new Set(keys).size, keys.length, 'chaves geradas são distintas por ação');
});

test('F10 espelho salva, carrega e mede a idade sem inventar dados', () => {
  const storage = fakeStorage();
  assert.equal(loadWorldMirror(storage), null, 'sem espelho: null, nada inventado');

  const data = { ok: true, revision: 12, calendar: { day: 40 } };
  const mirror = saveWorldMirror(storage, data, 1000000);
  assert.equal(mirror.fetchedAt, 1000000);
  assert.equal(mirror.revision, 12);
  assert.ok(storage.map.has(WORLD_MIRROR_KEY));

  const loaded = loadWorldMirror(storage);
  assert.deepEqual(loaded.data, data);
  assert.equal(worldMirrorAge(loaded, 1000000 + 2 * 3600000), 2 * 3600000);
  assert.equal(formatWorldMirrorAge(2 * 3600000), 'há 2h');
  assert.equal(formatWorldMirrorAge(5 * 60000), 'há 5 min');
  assert.equal(formatWorldMirrorAge(30 * 1000), 'agora mesmo');
  assert.equal(formatWorldMirrorAge(3 * 86400000), 'há 3 dias');
  assert.equal(worldMirrorAge(null, Date.now()), null);

  assert.equal(saveWorldMirror(storage, null), null);
  assert.equal(saveWorldMirror(storage, 'texto'), null);
  assert.deepEqual(loadWorldMirror(storage).data, data, 'save inválido não apaga o espelho bom');

  storage.setItem(WORLD_MIRROR_KEY, '{corrompido');
  assert.equal(loadWorldMirror(storage), null, 'espelho corrompido vira null');
  storage.setItem(WORLD_MIRROR_KEY, JSON.stringify({ fetchedAt: 1, data: null }));
  assert.equal(loadWorldMirror(storage), null);
});

test('F10 cliente guarda o espelho no mesmo storage injetável da sessão', async () => {
  const calls = [];
  const storage = fakeStorage();
  const client = clientWith(calls, storage);
  assert.equal(client.loadWorldMirror(), null);
  client.saveWorldMirror({ ok: true, revision: 5, calendar: { day: 9 } }, 2000000);
  const loaded = client.loadWorldMirror();
  assert.equal(loaded.revision, 5);
  assert.equal(loaded.fetchedAt, 2000000);
});

const WORLD_OLD = {
  ok: true, revision: 10,
  calendar: { day: 100, dayOfMonth: 10, monthName: 'janeiro', year: 2 },
  events: [{ id: 'ev1', title: 'Feira mundial' }],
  markets: [
    { id: 'alimentos', name: 'Alimentos', price: 10 },
    { id: 'tech', name: 'Tecnologia', price: 100 },
    { id: 'madeira', name: 'Madeira', price: 50 },
  ],
  projects: [{ id: 'ponte', name: 'Ponte Global', completed: false }],
};
const WORLD_NEW = {
  ok: true, revision: 14,
  calendar: { day: 103, dayOfMonth: 13, monthName: 'janeiro', year: 2 },
  events: [
    { id: 'ev1', title: 'Feira mundial' },
    { id: 'ev2', title: 'Tempestade no Sul' },
  ],
  markets: [
    { id: 'alimentos', name: 'Alimentos', price: 13 },
    { id: 'tech', name: 'Tecnologia', price: 90 },
    { id: 'madeira', name: 'Madeira', price: 50.2 },
  ],
  projects: [{ id: 'ponte', name: 'Ponte Global', completed: true }],
};

test('F10 summarizeWorldChanges detecta dias, evento novo, preços e projeto concluído', () => {
  const changes = summarizeWorldChanges(WORLD_OLD, WORLD_NEW);
  assert.ok(changes.some((c) => c.includes('avançou 3 dias')), changes.join(' | '));
  assert.ok(changes.some((c) => c.includes('Tempestade no Sul')), changes.join(' | '));
  assert.ok(changes.some((c) => c.includes('Alimentos') && c.includes('subiu 30%')), changes.join(' | '));
  assert.ok(changes.some((c) => c.includes('Tecnologia') && c.includes('caiu 10%')), changes.join(' | '));
  assert.ok(!changes.some((c) => c.includes('Madeira')), 'variação <1% não vira notícia');
  assert.ok(changes.some((c) => c.includes('Projeto global concluído: Ponte Global')));
  // Maior variação de preço vem antes da menor.
  const foodAt = changes.findIndex((c) => c.includes('Alimentos'));
  const techAt = changes.findIndex((c) => c.includes('Tecnologia'));
  assert.ok(foodAt < techAt);
});

test('F10 summarizeWorldChanges sem comparação honesta devolve lista vazia', () => {
  assert.deepEqual(summarizeWorldChanges(null, WORLD_NEW), []);
  assert.deepEqual(summarizeWorldChanges(WORLD_OLD, null), []);
  assert.deepEqual(summarizeWorldChanges(WORLD_OLD, WORLD_OLD), []);
  // Aceita o espelho {data} como retrato anterior.
  const viaMirror = summarizeWorldChanges({ fetchedAt: 1, revision: 10, data: WORLD_OLD }, WORLD_NEW);
  assert.ok(viaMirror.length > 0);
});

test('F10 fallback offline não inventa dados do mundo', async () => {
  const storage = fakeStorage();
  const down = createOnlineClient({
    fetchFn: async () => { throw new Error('sem rede'); },
    storage,
    getApiUrl: () => 'https://servidor.exemplo',
  });
  const result = await down.world();
  assert.equal(result.ok, false);
  assert.equal(result.offline, true);
  assert.equal(result.data, undefined, 'nenhum retrato fingido');
  assert.equal(down.loadWorldMirror(), null, 'falha não cria espelho');

  let fetchCalled = false;
  const unconfigured = createOnlineClient({
    fetchFn: async () => { fetchCalled = true; throw new Error('não devia chamar'); },
    storage: fakeStorage(),
    getApiUrl: () => '',
  });
  const noServer = await unconfigured.world();
  assert.equal(noServer.ok, false);
  assert.equal(noServer.offline, true);
  assert.equal(fetchCalled, false, 'sem API configurada nem tenta a rede');
});
