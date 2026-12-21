// Testes da Fase 1 de correções: bola 8, loja/cosméticos, save, conquistas,
// recompensas idempotentes e 21 sem travamento.
// Rodar: node --test testes/fase1.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic/index.js';

test('bola 8: vitória só limpa — falta de qualquer tipo perde', () => {
  const cleared = { groups: ['lisas', 'listradas'], turn: 0, clearedBefore: true };
  // 8 limpa após limpar o grupo: vence
  assert.equal(L.evaluateShot(cleared,
    { firstContact: 8, pocketed: [8], scratch: false }).winner, 0);
  // 8 + scratch: perde
  assert.equal(L.evaluateShot(cleared,
    { firstContact: 8, pocketed: [8], scratch: true }).winner, 1);
  // 8 com falta de contato (acertou bola adversária primeiro): perde
  const foulContact = L.evaluateShot(cleared,
    { firstContact: 11, pocketed: [8], scratch: false });
  assert.equal(foulContact.foul, true);
  assert.equal(foulContact.winner, 1);
  // 8 sem acertar nenhuma bola antes (só a 8 caiu): perde
  assert.equal(L.evaluateShot(cleared,
    { firstContact: null, pocketed: [8], scratch: false }).winner, 1);
  // 8 cedo (grupo não limpo): perde
  const notCleared = { groups: ['lisas', 'listradas'], turn: 0, clearedBefore: false };
  assert.equal(L.evaluateShot(notCleared,
    { firstContact: 3, pocketed: [8], scratch: false }).winner, 1);
  // última do grupo + 8 na mesma tacada: perde (não estava limpo antes)
  assert.equal(L.evaluateShot(notCleared,
    { firstContact: 3, pocketed: [3, 8], scratch: false }).winner, 1);
  // mesa aberta + 8: perde
  const open = { groups: [null, null], turn: 1, clearedBefore: false };
  assert.equal(L.evaluateShot(open,
    { firstContact: 5, pocketed: [8], scratch: false }).winner, 0);
  // turno do bot também: 8 com falta do bot = vitória do jogador
  const botCleared = { groups: ['lisas', 'listradas'], turn: 1, clearedBefore: true };
  assert.equal(L.evaluateShot(botCleared,
    { firstContact: 2, pocketed: [8], scratch: false }).winner, 0);
});

test('loja: todo item resolve pra efeito real distinto do padrão', () => {
  const bySlot = {};
  for (const item of L.SHOP_ITEMS) {
    assert.ok(L.COSMETIC_VALUES[item.slot]?.includes(item.value),
      `${item.id}: value ${item.value} conhecido no slot ${item.slot}`);
    (bySlot[item.slot] ||= []).push(item);
  }
  for (const [slot, items] of Object.entries(bySlot)) {
    const values = items.map((i) => i.value);
    assert.equal(new Set(values).size, values.length,
      `slot ${slot}: valores distintos (nenhum item é cópia do outro)`);
    assert.ok(items.some((i) => i.price === 0), `slot ${slot} tem item grátis`);
  }
  // slots prometidos existem: versos, feltros, mesas, tacos, cenários, emotes
  for (const slot of ['cardBack', 'felt', 'table', 'cue', 'scenario', 'emotePack'])
    assert.ok(bySlot[slot]?.length >= 3, `slot ${slot} com opções`);
});

test('loja: comprar/equipar cada item sobrevive ao save (round-trip)', () => {
  for (const item of L.SHOP_ITEMS) {
    const save = L.defaultSave();
    save.tampinhas = 5000;
    const r = L.buyItem(save, item.id);
    assert.equal(r.ok, true, `compra ${item.id}`);
    assert.equal(save.equipped[item.slot], item.id);
    const restored = L.sanitizeSave(JSON.parse(JSON.stringify(save)));
    assert.ok(restored.owned.includes(item.id), `${item.id} continua dono`);
    assert.equal(restored.equipped[item.slot], item.id, `${item.id} continua equipado`);
    assert.equal(L.equippedValue(restored, item.slot), item.value);
  }
});

test('save: qualidade Automática e ajustes novos persistem', () => {
  const save = L.defaultSave();
  save.settings.quality = 'auto';
  save.settings.volFx = 0.35;
  save.settings.volAmb = 0.8;
  save.settings.aimSens = 1.6;
  save.settings.poolCamera = 'livre';
  save.settings.aimRebound = false;
  const restored = L.sanitizeSave(JSON.parse(JSON.stringify(save)));
  assert.equal(restored.settings.quality, 'auto');
  assert.equal(restored.settings.volFx, 0.35);
  assert.equal(restored.settings.volAmb, 0.8);
  assert.equal(restored.settings.aimSens, 1.6);
  assert.equal(restored.settings.poolCamera, 'livre');
  assert.equal(restored.settings.aimRebound, false);
  assert.equal(restored.settings.aimLine, true);
});

test('save: save antigo sem slots novos carrega com padrões', () => {
  const old = {
    version: 3, profile: { name: 'Joao', avatarColor: '#2470c9' },
    tampinhas: 700, owned: ['verso-classico', 'feltro-azul', 'cenario-praia'],
    equipped: { cardBack: 'verso-classico', felt: 'feltro-azul', scenario: 'cenario-praia' },
    settings: { quality: 'alta', sound: true, music: false, vibrate: true, cameraSens: 1 },
    stats: { capote: { matches: 3, wins: 1 } }, achievements: {}, claimedRewards: [],
  };
  const restored = L.sanitizeSave(old);
  assert.equal(restored.tampinhas, 700);
  assert.equal(restored.equipped.felt, 'feltro-azul');
  assert.equal(restored.equipped.scenario, 'cenario-praia');
  assert.equal(restored.equipped.table, 'mesa-classica');
  assert.equal(restored.equipped.cue, 'taco-classico');
  assert.equal(restored.settings.quality, 'alta');
});

test('conquistas: catálogo completo e toast com nome real', () => {
  for (const a of L.ACHIEVEMENTS) {
    assert.ok(a.id && a.name && a.desc && a.reward > 0, `conquista ${a.id} completa`);
  }
  const save = L.defaultSave();
  save.stats.capote = { matches: 1, wins: 1 };
  const unlocked = L.checkAchievements(save);
  assert.ok(unlocked.length >= 2);
  for (const id of unlocked) {
    const a = L.ACHIEVEMENTS.find((x) => x.id === id);
    assert.ok(a && a.name, `toast resolve nome de ${id} (sem undefined)`);
  }
  const balance = save.tampinhas;
  assert.deepEqual(L.checkAchievements(save), [], 'não desbloqueia de novo');
  assert.equal(save.tampinhas, balance, 'não paga de novo');
});

test('recompensas: claim repetido e reconexão não pagam 2x', () => {
  const save = L.defaultSave();
  const first = L.claimReward(save, 'online:sala-1-abc', 60);
  assert.equal(first.granted, true);
  assert.equal(first.amount, 60);
  const again = L.claimReward(save, 'online:sala-1-abc', 60);
  assert.equal(again.granted, false);
  assert.equal(again.amount, 0);
  assert.equal(save.tampinhas, 60);
  // revanche = id novo, paga normalmente
  assert.equal(L.claimReward(save, 'online:sala-2-def', 60).granted, true);
  assert.equal(save.tampinhas, 120);
});

// Invariante do roteador do 21: depois de qualquer redistribuição, o estado
// está numa tela jogável — fim, resultado, oferta de item ou duelo ativo
// (onde pedir/parar funcionam). Nunca "duelo com lastResult" esperando ação.
function assertRoutable(state, label) {
  if (state.phase === 'fim') return;
  if (state.lastResult) return; // tela de resultado
  if (state.phase === 'item') {
    assert.ok(state.itemOffer.length > 0, `${label}: oferta de item presente`);
    return;
  }
  assert.equal(state.phase, 'duelo', label);
  const probe = JSON.parse(JSON.stringify(state));
  const r = L.stand(probe);
  assert.equal(r.ok, true, `${label}: duelo ativo aceita ação (sem trava)`);
}

test('21: nenhuma redistribuição trava (criar, retry, pular, escolher)', () => {
  let immediate = 0;
  for (let seed = 1; seed <= 300; seed++) {
    const run = L.createRun({ rng: L.mulberry32(seed) });
    assertRoutable(run, `createRun seed ${seed}`);
    if (run.lastResult) immediate++;
    // força oferta de item e pula
    const skip = L.createRun({ rng: L.mulberry32(seed + 10000) });
    skip.phase = 'item';
    skip.itemOffer = ['olho', 'troca', 'escudo'];
    skip.lastResult = null;
    assert.equal(L.skipItem(skip).ok, true);
    assertRoutable(skip, `skipItem seed ${seed}`);
    if (skip.lastResult) immediate++;
    // força oferta e escolhe
    const choose = L.createRun({ rng: L.mulberry32(seed + 20000) });
    choose.phase = 'item';
    choose.itemOffer = ['olho', 'troca', 'escudo'];
    choose.lastResult = null;
    assert.equal(L.chooseItem(choose, 'olho').ok, true);
    assertRoutable(choose, `chooseItem seed ${seed}`);
    // retry após derrota/empate
    const retry = L.createRun({ rng: L.mulberry32(seed + 30000) });
    retry.phase = 'duelo';
    retry.lastResult = { outcome: 'lose', reason: 'teste', reward: 0 };
    assert.equal(L.retryDuel(retry).ok, true);
    assertRoutable(retry, `retryDuel seed ${seed}`);
  }
  assert.ok(immediate > 0, `21 de cara aconteceu nos caminhos (${immediate}x)`);
});

test('21: run completa termina sempre (bot simples pede até 17)', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const run = L.createRun({ rng: L.mulberry32(seed * 7) });
    let guard = 0;
    while (run.phase !== 'fim' && guard++ < 500) {
      if (run.phase === 'item') { L.skipItem(run); continue; }
      if (run.lastResult) { L.retryDuel(run); continue; }
      const total = L.playerTotal(run).total;
      if (total < 17) L.hit(run); else L.stand(run);
    }
    assert.equal(run.phase, 'fim', `run seed ${seed} termina`);
    assert.ok(run.tampinhas >= 0);
  }
});
