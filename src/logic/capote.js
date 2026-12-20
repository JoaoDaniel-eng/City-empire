// capote.js — Capote (apostas de vazas + doses). Lógica pura, estado JSON.
//
// Regras (Etapa 1, reaproveitadas): baralho de 40; vira define a manilha
// (rank seguinte, ♦<♠<♥<♣); empate de força ganha quem jogou primeiro;
// mãos de 1→2→3→4→5→4→3→2 cartas em ciclo; o último apostador não pode
// fechar a soma das apostas = nº de cartas da mão; erro de aposta
// |apostado − feito| vira doses; 4 doses = capotou (eliminado). Se todos os
// vivos capotarem na mesma mão, vence quem tiver MENOS doses (desempate:
// menor erro na mão; persistindo, primeiro na ordem da mesa).
//
// CARTAS ESPECIAIS (desenho): cada vivo recebe 1 especial aleatório por mão,
// como carta EXTRA além das N cartas comuns. O especial é jogável UMA vez,
// no lugar da carta comum de uma vaza; o total de vazas continua sendo N
// (handSize) e a carta comum que sobrar na mão de quem usou o especial é
// descartada no fim da mão (sem efeito). Especial não usado também é
// descartado. Força base fraca, igual à do 4.
// Efeitos na resolução da vaza (prioridade: anula > espelho > normal):
//  - espelho: a MENOR força vence a vaza (empate: quem jogou primeiro);
//  - anula: ninguém faz a vaza; quem liderou lidera de novo;
//  - dobro: se quem jogou vencer a vaza, conta 2 vazas feitas (made += 2,
//    podendo passar do handSize — a aposta continua comparada ao made);
//  - viravira: troca o vira por carta do monte na hora; a nova manilha vale
//    já para esta vaza e para as próximas.
//
// Estado serializável: sem funções (o rng vira `rngState` numérico).
// createCapoteMatch já distribui a 1ª mão (phase 'apostas').

import { buildDeck, shuffle, manilhaRank, cardPower, specialCard, SPECIAL_KEYS } from './cards.js';
import { nextRandom, seedFrom } from './rng.js';

export const HAND_SIZES = [1, 2, 3, 4, 5, 4, 3, 2];
export const DOSE_LIMIT = 4;
export const PERSONALITIES = ['equilibrado', 'cauteloso', 'ousado', 'esperto'];

export const SPECIALS = [
  { key: 'espelho', name: 'Espelho do Banheiro', desc: 'Nesta vaza, a carta mais fraca é quem ganha.' },
  { key: 'anula', name: 'Fecha a Conta!', desc: 'Ninguém faz esta vaza; quem liderou joga de novo.' },
  { key: 'dobro', name: 'Dose Dupla', desc: 'Se você vencer esta vaza com ela, conta como 2 vazas feitas.' },
  { key: 'viravira', name: 'Vira-Vira do Garçom', desc: 'Troca o vira na hora: a manilha muda já nesta vaza.' },
];

const clone = (o) => JSON.parse(JSON.stringify(o));
export const alivePlayers = (state) => state.players.filter((p) => p.alive);
const byId = (state, pid) => state.players.find((p) => p.id === pid);

export function createCapoteMatch({ players, specials = true, rng } = {}) {
  if (!Array.isArray(players) || players.length < 2 || players.length > 6)
    throw new Error('Capote precisa de 2 a 6 jogadores');
  const state = {
    game: 'capote',
    phase: 'apostas',
    specials: !!specials,
    rngState: seedFrom(rng),
    players: players.map((p, i) => ({
      id: p.id ?? `p${i}`,
      name: p.name ?? `Jogador ${i + 1}`,
      personality: PERSONALITIES.includes(p.personality) ? p.personality : 'equilibrado',
      isBot: !!p.isBot,
      hand: [], bet: null, made: 0, doses: 0, alive: true,
    })),
    vira: null, manilha: null, deck: [],
    trick: [], leader: null, turn: null,
    handIndex: 0, handSize: HAND_SIZES[0], tricksPlayed: 0,
    dealerIndex: 0, betOrder: [], winnerId: null, log: [],
  };
  startHand(state);
  return state;
}

/** Distribui a mão atual (handIndex). Chamado por create/nextHand. */
export function startHand(state, rng) {
  const alive = alivePlayers(state);
  state.handSize = HAND_SIZES[state.handIndex % HAND_SIZES.length];
  state.tricksPlayed = 0;
  state.trick = [];
  state.winnerId = state.winnerId ?? null;
  const deck = shuffle(buildDeck(), () => nextRandom(state, rng));
  for (const p of state.players) { p.hand = []; p.bet = null; p.made = 0; }
  for (const p of alive) p.hand = deck.splice(0, state.handSize);
  state.vira = deck.splice(0, 1)[0];
  state.manilha = manilhaRank(state.vira.rank);
  state.deck = deck; // monte (viravira compra daqui)
  if (state.specials) {
    for (const p of alive) {
      const key = SPECIAL_KEYS[Math.floor(nextRandom(state, rng) * SPECIAL_KEYS.length)];
      p.hand.push(specialCard(key));
    }
  }
  // Ordem de apostas/jogo começa à esquerda do dealer (entre os vivos).
  const start = alive.findIndex((p) => state.players.indexOf(p) > state.dealerIndex);
  const rot = start === -1 ? 0 : start;
  state.betOrder = alive.slice(rot).concat(alive.slice(0, rot)).map((p) => p.id);
  state.leader = state.betOrder[0];
  state.turn = state.betOrder[0];
  state.phase = 'apostas';
  state.log.push({ type: 'handStart', handIndex: state.handIndex, handSize: state.handSize, vira: state.vira.id });
  return state;
}

export function currentBettor(state) {
  if (state.phase !== 'apostas') return null;
  return state.betOrder.find((pid) => byId(state, pid).bet === null) ?? null;
}

/** Número proibido pro último apostador, ou null. */
export function forbiddenBet(state, pid) {
  if (state.phase !== 'apostas') return null;
  const others = state.betOrder.filter((id) => id !== pid);
  if (others.some((id) => byId(state, id).bet === null)) return null;
  const sum = others.reduce((s, id) => s + byId(state, id).bet, 0);
  const f = state.handSize - sum;
  return f >= 0 && f <= state.handSize ? f : null;
}

export function placeBet(state, pid, n) {
  const events = [];
  if (state.phase !== 'apostas') return { ok: false, error: 'não é hora de apostar', events };
  if (currentBettor(state) !== pid) return { ok: false, error: 'não é a sua vez de apostar', events };
  if (!Number.isInteger(n) || n < 0 || n > state.handSize)
    return { ok: false, error: `aposta deve ser de 0 a ${state.handSize}`, events };
  if (n === forbiddenBet(state, pid))
    return { ok: false, error: 'essa aposta fecharia a soma — proibida pro último', events };
  byId(state, pid).bet = n;
  events.push({ type: 'bet', pid, bet: n });
  const next = currentBettor(state);
  if (next === null) {
    state.phase = 'jogo';
    state.turn = state.leader;
    events.push({ type: 'betsDone' });
  } else state.turn = next;
  return { ok: true, events };
}

// Chance aproximada de uma carta comum vencer uma vaza contra `opponents`.
function winChance(card, viraRank, opponents) {
  const power = cardPower(card, viraRank);
  const percentile = power >= 100 ? 0.90 + (power - 100) * 0.03 : (power + 1) / 11;
  return Math.pow(percentile, Math.max(1, opponents));
}

export function botBet(state, pid, rng) {
  const p = byId(state, pid);
  const opponents = alivePlayers(state).length - 1;
  let expected = p.hand.filter((c) => !c.special)
    .reduce((s, c) => s + winChance(c, state.vira.rank, opponents), 0);
  const special = p.hand.find((c) => c.special);
  if (special?.special === 'espelho') expected += 0.8;
  else if (special?.special === 'dobro') expected += 0.15;
  else if (special?.special === 'anula') expected += 0.1;
  const bias = { cauteloso: -0.35, ousado: 0.35, equilibrado: 0, esperto: 0 }[p.personality] ?? 0;
  const jitter = nextRandom(state, rng) * 0.3 - 0.15;
  let bet = Math.round(expected + bias + jitter);
  bet = Math.max(0, Math.min(state.handSize, bet));
  const forbidden = forbiddenBet(state, pid);
  if (bet === forbidden) {
    // Desvia pro lado mais próximo do esperado (esperto desvia "pra baixo"
    // quando já há apostas altas na mesa, fugindo de dose grande).
    const up = bet + 1 <= state.handSize, down = bet - 1 >= 0;
    if (up && down) bet += expected + bias >= bet ? 1 : -1;
    else if (up) bet += 1;
    else if (down) bet -= 1;
  }
  return bet;
}

function resolveTrick(state, events) {
  const plays = state.trick;
  const viraRank = state.vira.rank;
  const has = (key) => plays.some((pl) => pl.card.special === key);
  let winnerId = null, madeGain = 0;

  if (has('anula')) {
    events.push({ type: 'trickAnulada', leader: state.leader });
    state.log.push({ type: 'trickAnulada', handIndex: state.handIndex });
  } else {
    const espelho = has('espelho');
    let best = plays[0], bestPower = cardPower(plays[0].card, viraRank);
    for (const pl of plays.slice(1)) {
      const pw = cardPower(pl.card, viraRank);
      // Empate (maior ou menor força): quem jogou primeiro fica.
      if (espelho ? pw < bestPower : pw > bestPower) { best = pl; bestPower = pw; }
    }
    winnerId = best.pid;
    madeGain = best.card.special === 'dobro' ? 2 : 1;
    byId(state, winnerId).made += madeGain;
    state.leader = winnerId;
    events.push({ type: 'trickWin', pid: winnerId, card: best.card.id, madeGain, espelho });
    state.log.push({ type: 'trickWin', pid: winnerId, handIndex: state.handIndex });
  }
  state.trick = [];
  state.tricksPlayed++;
  state.turn = state.leader;
  return winnerId;
}

function endHand(state, events) {
  const aliveBefore = alivePlayers(state);
  const results = aliveBefore.map((p) => {
    const err = Math.abs(p.bet - p.made);
    p.doses += err;
    p.hand = []; // sobras (comum do especial / especial não usado) descartadas
    const capotou = p.doses >= DOSE_LIMIT;
    if (capotou) p.alive = false;
    return { pid: p.id, bet: p.bet, made: p.made, err, doses: p.doses, capotou };
  });
  events.push({ type: 'handEnd', handIndex: state.handIndex, results });
  for (const r of results) if (r.capotou) events.push({ type: 'capotou', pid: r.pid, doses: r.doses });
  state.log.push({ type: 'handEnd', handIndex: state.handIndex, results });

  const alive = alivePlayers(state);
  if (alive.length === 1) {
    state.winnerId = alive[0].id;
    state.phase = 'fimPartida';
    events.push({ type: 'matchEnd', winnerId: state.winnerId });
  } else if (alive.length === 0) {
    // Todos capotaram juntos: menos doses vence; depois menor erro na mão;
    // depois ordem da mesa (determinístico, documentado).
    const sorted = results.slice().sort((a, b) =>
      a.doses - b.doses || a.err - b.err ||
      state.players.findIndex((p) => p.id === a.pid) - state.players.findIndex((p) => p.id === b.pid));
    state.winnerId = sorted[0].pid;
    state.phase = 'fimPartida';
    events.push({ type: 'matchEnd', winnerId: state.winnerId, tieBreak: 'todosCapotaram' });
  } else {
    state.phase = 'fimMao';
  }
  state.turn = null;
}

export function playCard(state, pid, cardId, rng) {
  const events = [];
  if (state.phase !== 'jogo') return { ok: false, error: 'não é hora de jogar carta', events };
  if (state.turn !== pid) return { ok: false, error: 'não é a sua vez', events };
  const p = byId(state, pid);
  const idx = p.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return { ok: false, error: 'carta não está na sua mão', events };
  const [card] = p.hand.splice(idx, 1);
  state.trick.push({ pid, card });
  events.push({ type: 'play', pid, card: card.id });

  if (card.special === 'viravira' && state.deck.length) {
    const oldVira = state.vira;
    state.vira = state.deck.splice(0, 1)[0];
    state.manilha = manilhaRank(state.vira.rank);
    events.push({ type: 'viraTrocou', pid, oldVira: oldVira.id, vira: state.vira.id, manilha: state.manilha });
  }

  const aliveCount = alivePlayers(state).length;
  if (state.trick.length < aliveCount) {
    const order = state.betOrder; // ordem circular da mesa nesta mão
    const i = order.indexOf(pid);
    state.turn = order[(i + 1) % order.length];
    return { ok: true, events };
  }
  resolveTrick(state, events);
  if (state.tricksPlayed >= state.handSize) endHand(state, events);
  return { ok: true, events };
}

export function nextHand(state, rng) {
  if (state.phase !== 'fimMao') return { ok: false, error: 'a mão ainda não acabou', events: [] };
  state.handIndex++;
  // Dealer gira pra próximo jogador (vivo ou não; startHand pula eliminados).
  state.dealerIndex = (state.dealerIndex + 1) % state.players.length;
  startHand(state, rng);
  return { ok: true, events: [{ type: 'handStart', handIndex: state.handIndex }] };
}

export function botChooseCard(state, pid, rng) {
  const p = byId(state, pid);
  const viraRank = state.vira.rank;
  const commons = p.hand.filter((c) => !c.special)
    .sort((a, b) => cardPower(a, viraRank) - cardPower(b, viraRank));
  const special = p.hand.find((c) => c.special);
  const need = p.bet - p.made;
  const tricksLeft = state.handSize - state.tricksPlayed; // inclui a atual
  const leading = state.trick.length === 0;
  const aliveCount = alivePlayers(state).length;
  const isLast = state.trick.length === aliveCount - 1;
  const currentBest = leading ? -1 : Math.max(...state.trick.map((pl) => cardPower(pl.card, viraRank)));
  const winners = commons.filter((c) => cardPower(c, viraRank) > currentBest);
  const losers = commons.filter((c) => cardPower(c, viraRank) <= currentBest);
  const aggression = { cauteloso: 0.3, equilibrado: 0.55, ousado: 0.85, esperto: 0.65 }[p.personality] ?? 0.55;
  const fallback = commons[0] ?? special;
  if (!commons.length) return special.id;

  // Já bateu a aposta: foge de fazer vaza.
  if (need <= 0) {
    if (!leading && losers.length) return losers[0].id;
    if (!leading && special?.special === 'anula') return special.id; // cancela a vaza forçada
    return commons[0].id; // liderando, joga a mais fraca
  }
  // Última vaza e precisa dela: espelho é quase garantido (menor força).
  if (tricksLeft === 1 && need >= 1 && special?.special === 'espelho' && p.personality !== 'cauteloso')
    return special.id;
  // Precisa de 2+ e lidera: Dose Dupla é a aposta (mesa tende a descartar).
  if (need >= 2 && leading && special?.special === 'dobro' && aggression >= 0.55)
    return special.id;
  // Manilha adversária na mesa e mão fraca: viravira pra mudar o jogo.
  if (special?.special === 'viravira' && tricksLeft > 1 && !leading &&
      currentBest >= 100 && !winners.length && p.personality === 'esperto')
    return special.id;

  if (need >= tricksLeft) {
    // Precisa ganhar (quase) tudo: carta forte, mas sem gastar manilha à toa
    // se for o último a jogar e uma menor já resolve.
    if (!leading && isLast && winners.length) return winners[0].id;
    if (leading) return commons[commons.length - 1].id;
    return (winners[0] ?? commons[0]).id;
  }
  // Precisa de algumas, não todas.
  if (leading) {
    const idx = Math.min(commons.length - 1, Math.max(0, Math.floor(commons.length * 0.65)));
    return commons[idx].id;
  }
  if (winners.length) {
    const cheapest = winners[0];
    const cheapEnough = cardPower(cheapest, viraRank) < 100 || cardPower(cheapest, viraRank) <= 101;
    if (isLast && cheapEnough) return cheapest.id;
    if (cheapEnough && nextRandom(state, rng) < aggression) return cheapest.id;
  }
  return (losers[0] ?? commons[0]).id;
}

/** Cópia sem mãos alheias nem monte (online): só contagens. */
export function publicState(state, forPid = null) {
  const copy = clone(state);
  copy.deckCount = copy.deck.length;
  copy.deck = [];
  for (const p of copy.players) {
    p.handCount = p.hand.length;
    if (p.id !== forPid) p.hand = [];
  }
  return copy;
}
