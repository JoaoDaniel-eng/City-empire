// vinteum.js — 21 roguelike próprio (escada de adversários do boteco).
// Lógica pura, estado JSON. Baralho de 52 (A=1/11, figuras=10).
//
// Run: 3 vidas, escada de adversários; vencer um duelo rende tampinhas e
// oferece 3 itens pra escolher 1; perder custa 1 vida e repete o duelo;
// empate repete sem custo. Dealer para em 17 (standAt do adversário pode
// variar) e a `skill` dele afeta as decisões: adversário habilidoso
// persegue o total do jogador mesmo acima de 17; o fraco às vezes para
// cedo demais ou pede carta à toa.
// Itens: passivos (escudo, ferradura, dez na manga) agem sozinhos;
// ativos (olho no monte, troca-troca, outra rodada) usam useItem().
// A ferradura soma +1 permanente ao total do jogador em todo duelo
// (só conta se não estourar: total+bonus ≤ 21, senão vale o total puro).
// createRun já começa o 1º duelo (phase 'duelo').

import { SUITS, shuffle } from './cards.js';
import { nextRandom, seedFrom } from './rng.js';

export const RANKS52 = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];

export function buildDeck52() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS52)
    deck.push({ id: `${rank}-${suit.id}`, rank, suit: suit.id, sym: suit.sym, red: suit.red, suitPower: suit.power });
  return deck;
}

const parse52 = (c) => (typeof c === 'string'
  ? { id: c, rank: c.slice(0, c.lastIndexOf('-')), suit: c.slice(c.lastIndexOf('-') + 1) }
  : c);

export function cardValue21(card) {
  const { rank } = parse52(card);
  if (rank === 'A') return 11;
  if (['J', 'Q', 'K'].includes(rank)) return 10;
  return Number(rank);
}

/** { total, soft, bust, blackjack } — Ás vale 11 enquanto não estourar. */
export function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) { total += cardValue21(c); if (parse52(c).rank === 'A') aces++; }
  let softAces = aces;
  while (total > 21 && softAces > 0) { total -= 10; softAces--; }
  return { total, soft: softAces > 0, bust: total > 21, blackjack: cards.length === 2 && total === 21 };
}

export const LADDER = [
  { name: 'Seu Firmino do Balcão', skill: 0.25, standAt: 16, reward: 30, desc: 'Joga conversando e esquece de contar.' },
  { name: 'Dona Zefa da Coxinha', skill: 0.4, standAt: 17, reward: 45, desc: 'Conta as cartas entre um salgado e outro.' },
  { name: 'Tonhão do Dominó', skill: 0.55, standAt: 17, reward: 65, desc: 'Perdeu no dominó, quer revanche no 21.' },
  { name: 'Cida Carteira', skill: 0.7, standAt: 17, reward: 90, desc: 'Embaralha sem olhar pras cartas.' },
  { name: 'Seu Nestor da Sinuca', skill: 0.85, standAt: 18, reward: 130, desc: 'Calmo igual tacada de tabela.' },
  { name: 'Rainha do Fechamento', skill: 0.95, standAt: 17, reward: 200, desc: 'Dona do boteco. Ninguém viu ela estourar.' },
];

export const ITEMS = [
  { key: 'olho', name: 'Olho no Monte', desc: 'Veja a próxima carta do monte antes de decidir.', passive: false },
  { key: 'troca', name: 'Troca-Troca do Balcão', desc: 'Troque uma carta da sua mão pela do topo do monte.', passive: false },
  { key: 'escudo', name: 'Guarda-Chuva de Palha', desc: 'Se estourar, a carta que estourou é descartada (1 uso).', passive: true },
  { key: 'ferradura', name: 'Ferradura da Sorte', desc: '+1 permanente no seu total em todo duelo (sem estourar).', passive: true },
  { key: 'dez', name: 'Dez na Manga', desc: 'Sua primeira carta do próximo duelo vale 10.', passive: true },
  { key: 'outra', name: 'Outra Rodada', desc: 'Redistribui o duelo atual sem perder vida.', passive: false },
  { key: 'espelho21', name: 'Carta do Vizinho', desc: 'Revela a carta escondida do adversário neste duelo.', passive: false },
];
const itemByKey = (key) => ITEMS.find((i) => i.key === key);

export function createRun({ rng, playerName = 'Você' } = {}) {
  const state = {
    game: 'vinteum',
    phase: 'duelo', // 'duelo' | 'item' | 'fim'
    rngState: seedFrom(rng),
    playerName,
    opponentIndex: 0,
    opponent: LADDER[0],
    lives: 3,
    tampinhas: 0,
    wins: 0,
    items: [],       // chaves possuídas (passivos contam aqui também)
    itemOffer: [],
    deck: [], playerHand: [], dealerHand: [],
    peeked: null, dealerRevealed: false,
    lastResult: null, // {outcome:'win'|'lose'|'draw', reason, reward}
    victory: false, log: [],
  };
  startDuel(state);
  return state;
}

const countItem = (state, key) => state.items.filter((k) => k === key).length;
function consumeItem(state, key) {
  const i = state.items.indexOf(key);
  if (i >= 0) state.items.splice(i, 1);
  return i >= 0;
}

/** Total efetivo do jogador (com ferraduras, sem estourar por causa delas). */
export function playerTotal(state) {
  const v = handValue(state.playerHand);
  const bonus = countItem(state, 'ferradura');
  const total = !v.bust && v.total + bonus <= 21 ? v.total + bonus : v.total;
  return { ...v, total, bonus };
}

export function startDuel(state, rng) {
  state.opponent = LADDER[Math.min(state.opponentIndex, LADDER.length - 1)];
  state.deck = shuffle(buildDeck52(), () => nextRandom(state, rng));
  state.peeked = null;
  state.dealerRevealed = false;
  state.lastResult = null;
  state.playerHand = [state.deck.splice(0, 1)[0]];
  if (countItem(state, 'dez') > 0) {
    const i = state.deck.findIndex((c) => cardValue21(c) === 10);
    if (i >= 0) { state.playerHand = [state.deck.splice(i, 1)[0]]; consumeItem(state, 'dez'); }
  }
  state.dealerHand = [state.deck.splice(0, 1)[0]];
  state.playerHand.push(state.deck.splice(0, 1)[0]);
  state.dealerHand.push(state.deck.splice(0, 1)[0]);
  state.phase = 'duelo';
  const events = [{ type: 'duelStart', opponent: state.opponent.name }];
  // 21 de cara resolve na hora.
  const pv = playerTotal(state), dv = handValue(state.dealerHand);
  if (pv.total === 21 || dv.total === 21) {
    if (pv.total === 21 && dv.total === 21) resolveDuel(state, events, 'draw', 'dois 21 de cara');
    else if (pv.total === 21) resolveDuel(state, events, 'win', '21 de cara!');
    else resolveDuel(state, events, 'lose', 'adversário fez 21 de cara');
  }
  return { ok: true, events };
}

function resolveDuel(state, events, outcome, reason) {
  state.dealerRevealed = true;
  let reward = 0;
  if (outcome === 'win') {
    reward = state.opponent.reward;
    state.tampinhas += reward;
    state.wins++;
    state.opponentIndex++;
  } else if (outcome === 'lose') {
    state.lives--;
  }
  state.lastResult = { outcome, reason, reward,
    playerTotal: playerTotal(state).total, dealerTotal: handValue(state.dealerHand).total };
  events.push({ type: 'duelEnd', ...state.lastResult, lives: state.lives, tampinhas: state.tampinhas });
  state.log.push({ type: 'duelEnd', opponent: state.opponent.name, outcome, reason });

  if (state.lives <= 0) {
    state.phase = 'fim'; state.victory = false;
    events.push({ type: 'runEnd', victory: false, tampinhas: state.tampinhas });
  } else if (outcome === 'win' && state.opponentIndex >= LADDER.length) {
    const bonus = state.lives * 25;
    state.tampinhas += bonus;
    state.phase = 'fim'; state.victory = true;
    events.push({ type: 'runEnd', victory: true, bonus, tampinhas: state.tampinhas });
  } else if (outcome === 'win') {
    // Oferta de 3 itens distintos.
    const pool = ITEMS.map((i) => i.key);
    state.itemOffer = [];
    while (state.itemOffer.length < 3 && pool.length) {
      const i = Math.floor(nextRandom(state) * pool.length);
      state.itemOffer.push(pool.splice(i, 1)[0]);
    }
    state.phase = 'item';
    events.push({ type: 'itemOffer', offer: state.itemOffer.slice() });
  } else {
    // Perdeu (com vida sobrando) ou empatou: repete o mesmo adversário.
    state.phase = 'duelo';
    events.push({ type: 'duelRetry', opponent: state.opponent.name });
  }
  return events;
}

export function hit(state, rng) {
  const events = [];
  if (state.phase !== 'duelo' || state.lastResult)
    return { ok: false, error: 'duelo não está em andamento', events };
  const card = state.deck.splice(0, 1)[0];
  state.playerHand.push(card);
  state.peeked = null;
  events.push({ type: 'hit', card: card.id, total: playerTotal(state).total });
  if (handValue(state.playerHand).bust) {
    if (countItem(state, 'escudo') > 0) {
      consumeItem(state, 'escudo');
      state.playerHand.pop(); // carta que estourou é descartada
      events.push({ type: 'shieldSaved', card: card.id, total: playerTotal(state).total });
    } else {
      resolveDuel(state, events, 'lose', 'estourou');
    }
  } else if (playerTotal(state).total === 21) {
    stand(state, rng, events); // 21: para sozinho e resolve
  }
  return { ok: true, events };
}

export function stand(state, rng, events = []) {
  if (state.phase !== 'duelo' || state.lastResult)
    return { ok: false, error: 'duelo não está em andamento', events };
  state.dealerRevealed = true;
  const opp = state.opponent;
  const pTotal = playerTotal(state).total;
  let guard = 0;
  while (guard++ < 20) {
    const dv = handValue(state.dealerHand);
    if (dv.bust) break;
    let draw = dv.total < opp.standAt;
    // Skill: habilidoso persegue o jogador mesmo já tendo 17+;
    // fraco às vezes para cedo (15/16) ou pede carta à toa (18).
    const roll = nextRandom(state, rng);
    if (!draw && dv.total < pTotal && dv.total < 21 && roll < opp.skill * 0.5) draw = true;
    if (draw && dv.total >= 15 && roll > 0.45 + opp.skill * 0.5) draw = false;
    if (!draw && dv.total === 18 && roll < (1 - opp.skill) * 0.35) draw = true;
    if (!draw) break;
    const card = state.deck.splice(0, 1)[0];
    state.dealerHand.push(card);
    events.push({ type: 'dealerHit', card: card.id, total: handValue(state.dealerHand).total });
  }
  const dTotal = handValue(state.dealerHand).total;
  if (dTotal > 21) resolveDuel(state, events, 'win', 'adversário estourou');
  else if (pTotal > dTotal) resolveDuel(state, events, 'win', `${pTotal} contra ${dTotal}`);
  else if (pTotal < dTotal) resolveDuel(state, events, 'lose', `${pTotal} contra ${dTotal}`);
  else resolveDuel(state, events, 'draw', `empate em ${pTotal}`);
  return { ok: true, events };
}

/** Usa item ativo. opts.index = carta a trocar (item 'troca'). */
export function useItem(state, key, opts = {}) {
  const events = [];
  const item = itemByKey(key);
  if (!item) return { ok: false, error: 'item desconhecido', events };
  if (item.passive) return { ok: false, error: 'item passivo age sozinho', events };
  if (state.phase !== 'duelo' || state.lastResult)
    return { ok: false, error: 'só dá pra usar item durante o duelo', events };
  if (countItem(state, key) === 0) return { ok: false, error: 'você não tem esse item', events };

  if (key === 'olho') {
    consumeItem(state, key);
    state.peeked = state.deck[0] ?? null;
    events.push({ type: 'peek', card: state.peeked?.id ?? null });
  } else if (key === 'espelho21') {
    consumeItem(state, key);
    state.dealerRevealed = true;
    events.push({ type: 'dealerRevealed', card: state.dealerHand[1]?.id ?? null });
  } else if (key === 'troca') {
    const idx = opts.index ?? state.playerHand.length - 1;
    if (idx < 0 || idx >= state.playerHand.length)
      return { ok: false, error: 'índice de carta inválido', events };
    consumeItem(state, key);
    const [old] = state.playerHand.splice(idx, 1);
    const fresh = state.deck.splice(0, 1)[0];
    state.playerHand.splice(idx, 0, fresh);
    state.peeked = null;
    events.push({ type: 'swap', out: old.id, in: fresh.id, total: playerTotal(state).total });
    if (handValue(state.playerHand).bust) {
      if (countItem(state, 'escudo') > 0) {
        consumeItem(state, 'escudo');
        state.playerHand.splice(idx, 1);
        events.push({ type: 'shieldSaved', card: fresh.id });
      } else resolveDuel(state, events, 'lose', 'trocou e estourou');
    }
  } else if (key === 'outra') {
    consumeItem(state, key);
    events.push({ type: 'redeal' });
    const r = startDuel(state);
    events.push(...r.events);
  }
  return { ok: true, events };
}

/** Escolhe 1 dos 3 itens ofertados e já começa o próximo duelo. */
export function chooseItem(state, key) {
  const events = [];
  if (state.phase !== 'item') return { ok: false, error: 'não há oferta de item agora', events };
  if (!state.itemOffer.includes(key)) return { ok: false, error: 'item não está na oferta', events };
  state.items.push(key);
  state.itemOffer = [];
  events.push({ type: 'itemChosen', key, name: itemByKey(key).name });
  const r = startDuel(state);
  events.push(...r.events);
  return { ok: true, events };
}

export function skipItem(state) {
  if (state.phase !== 'item') return { ok: false, error: 'não há oferta de item agora', events: [] };
  state.itemOffer = [];
  const r = startDuel(state);
  return { ok: true, events: [{ type: 'itemSkipped' }, ...r.events] };
}

/** Após derrota/empate (phase 'duelo' com lastResult), redistribui o duelo. */
export function retryDuel(state) {
  if (state.phase !== 'duelo') return { ok: false, error: 'não é hora de redistribuir', events: [] };
  return startDuel(state);
}
