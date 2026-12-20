// truco.js — Truco paulista/mineiro, 1x1 ou 2x2. Lógica pura, estado JSON.
//
// Regras: partida até 12 pontos; mão vale 1 e pode subir truco→3, seis→6,
// nove→9, doze→12. Quem grita pode ser aceito (vale o novo valor), o
// adversário pode correr (quem gritou leva o valor ANTERIOR) ou aumentar
// (aceita e já grita o próximo valor). Quem fez o último grito aceito NÃO
// pode gritar o próximo aumento na mesma mão — só o time adversário.
// 3 vazas por mão; empate de vaza (canga): empate na 1ª → quem ganha a 2ª
// leva a mão; empate na 2ª → quem ganhou a 1ª; empate na 3ª → quem ganhou
// a 1ª; as três empatadas → ninguém pontua (mão anulada). Empate entre
// parceiros do mesmo time não é canga: o time leva a vaza. Em vaza
// empatada, quem liderou lidera de novo.
// MÃO DE 11 (simplificação declarada): se exatamente um time tem 11, a mão
// vale 3 automaticamente e ninguém pode gritar; se os dois têm 11, vale 1
// e ninguém grita (sem mão de ferro/escondida).
// Paulista: vira define manilha. Mineiro: manilhas fixas (ver cards.js).
// Em 2x2 os parceiros sentam frente a frente: a ordem de jogo alterna os
// times (a lista de jogadores é reordenada pra alternar, se preciso).
// Grito só na própria vez de jogar, antes de jogar a carta.
// createTrucoMatch já distribui a 1ª mão.

import { buildDeck, shuffle, manilhaRank, cardPowerTruco } from './cards.js';
import { nextRandom, seedFrom } from './rng.js';

export const TRUCO_VALUES = [1, 3, 6, 9, 12];
export const TRUCO_NAMES = { 3: 'truco', 6: 'seis', 9: 'nove', 12: 'doze' };
const clone = (o) => JSON.parse(JSON.stringify(o));
const byId = (state, pid) => state.players.find((p) => p.id === pid);

export function createTrucoMatch({ variant = 'paulista', players, rng } = {}) {
  if (!['paulista', 'mineiro'].includes(variant)) throw new Error(`variante inválida: ${variant}`);
  if (!Array.isArray(players) || ![2, 4].includes(players.length))
    throw new Error('Truco precisa de 2 (1x1) ou 4 (2x2) jogadores');
  let ps = players.map((p, i) => ({
    id: p.id ?? `p${i}`,
    name: p.name ?? `Jogador ${i + 1}`,
    isBot: !!p.isBot,
    personality: p.personality ?? 'equilibrado',
    team: p.team ?? (players.length === 2 ? i : i % 2),
    hand: [],
  }));
  if (ps.filter((p) => p.team === 0).length !== ps.length / 2 ||
      ps.filter((p) => p.team === 1).length !== ps.length / 2)
    throw new Error('times desequilibrados');
  if (ps.length === 4) { // alterna times na mesa (parceiros frente a frente)
    const t0 = ps.filter((p) => p.team === 0), t1 = ps.filter((p) => p.team === 1);
    ps = [t0[0], t1[0], t0[1], t1[1]];
  }
  const state = {
    game: 'truco', variant,
    phase: 'jogo',
    rngState: seedFrom(rng),
    players: ps,
    score: [0, 0],
    handIndex: 0, dealerIndex: 0, leader: null, turn: null,
    vira: null, manilha: null, deck: [],
    trick: [], tricks: [], // tricks: [{winnerTeam:0|1|null, winnerPid}]
    handValue: 1, pendingCall: null, lastCallTeam: null, trucoLocked: false,
    handWinner: null, matchWinner: null, log: [],
  };
  startHand(state);
  return state;
}

export function startHand(state, rng) {
  const deck = shuffle(buildDeck(), () => nextRandom(state, rng));
  for (const p of state.players) p.hand = deck.splice(0, 3);
  if (state.variant === 'paulista') {
    state.vira = deck.splice(0, 1)[0];
    state.manilha = manilhaRank(state.vira.rank);
  } else { state.vira = null; state.manilha = null; }
  state.deck = deck;
  state.trick = []; state.tricks = [];
  state.pendingCall = null; state.lastCallTeam = null; state.handWinner = null;
  const [a, b] = state.score;
  if (a === 11 && b === 11) { state.handValue = 1; state.trucoLocked = true; }
  else if (a === 11 || b === 11) { state.handValue = 3; state.trucoLocked = true; }
  else { state.handValue = 1; state.trucoLocked = false; }
  const leaderIdx = (state.dealerIndex + 1) % state.players.length;
  state.leader = state.players[leaderIdx].id;
  state.turn = state.leader;
  state.phase = 'jogo';
  state.log.push({ type: 'handStart', handIndex: state.handIndex, handValue: state.handValue, vira: state.vira?.id ?? null });
  return state;
}

const power = (state, card) =>
  cardPowerTruco(card, { variant: state.variant, viraRank: state.vira?.rank ?? null });

function nextValue(v) {
  const i = TRUCO_VALUES.indexOf(v);
  return i >= 0 && i < TRUCO_VALUES.length - 1 ? TRUCO_VALUES[i + 1] : null;
}

export function canCallTruco(state, pid) {
  const p = byId(state, pid);
  return state.phase === 'jogo' && !state.pendingCall && !state.trucoLocked &&
    state.turn === pid && nextValue(state.handValue) !== null &&
    state.lastCallTeam !== p.team;
}

export function callTruco(state, pid) {
  const events = [];
  const p = byId(state, pid);
  if (!p) return { ok: false, error: 'jogador desconhecido', events };
  if (state.phase !== 'jogo') return { ok: false, error: 'a mão não está em jogo', events };
  if (state.pendingCall) return { ok: false, error: 'já tem grito pendente', events };
  if (state.trucoLocked) return { ok: false, error: 'mão de 11: ninguém grita', events };
  if (state.turn !== pid) return { ok: false, error: 'só grita na própria vez', events };
  if (state.lastCallTeam === p.team)
    return { ok: false, error: 'seu time fez o último grito; o próximo aumento é do adversário', events };
  const value = nextValue(state.handValue);
  if (value === null) return { ok: false, error: 'já está em doze', events };
  state.pendingCall = { byTeam: p.team, byPid: pid, value };
  events.push({ type: 'trucoCall', pid, team: p.team, value, name: TRUCO_NAMES[value] });
  return { ok: true, events };
}

function finishHand(state, events, winnerTeam, points, reason) {
  state.handWinner = winnerTeam;
  state.pendingCall = null;
  if (winnerTeam !== null && points > 0) state.score[winnerTeam] += points;
  events.push({ type: 'handEnd', handIndex: state.handIndex, winnerTeam, points, reason, score: state.score.slice() });
  state.log.push({ type: 'handEnd', handIndex: state.handIndex, winnerTeam, points, reason });
  for (const p of state.players) p.hand = [];
  state.trick = [];
  if (state.score[0] >= 12 || state.score[1] >= 12) {
    state.matchWinner = state.score[0] >= 12 ? 0 : 1;
    state.phase = 'fimPartida';
    events.push({ type: 'matchEnd', winnerTeam: state.matchWinner, score: state.score.slice() });
  } else state.phase = 'fimMao';
  state.turn = null;
}

export function respondTruco(state, pid, action) {
  const events = [];
  const p = byId(state, pid);
  if (!p) return { ok: false, error: 'jogador desconhecido', events };
  if (!state.pendingCall) return { ok: false, error: 'não há grito pendente', events };
  if (p.team === state.pendingCall.byTeam)
    return { ok: false, error: 'quem responde é o time adversário', events };
  const { byTeam, byPid, value } = state.pendingCall;

  if (action === 'correr') {
    events.push({ type: 'trucoRun', pid, team: p.team, value });
    finishHand(state, events, byTeam, state.handValue, 'correu');
    return { ok: true, events };
  }
  if (action === 'aceitar' || action === 'aumentar') {
    const raiseTo = action === 'aumentar' ? nextValue(value) : null;
    if (action === 'aumentar' && raiseTo === null)
      return { ok: false, error: 'não dá pra aumentar além de doze', events };
    state.handValue = value;
    state.lastCallTeam = byTeam;
    state.pendingCall = null;
    events.push({ type: 'trucoAccept', pid, team: p.team, value });
    if (action === 'aumentar') {
      state.pendingCall = { byTeam: p.team, byPid: pid, value: raiseTo };
      events.push({ type: 'trucoCall', pid, team: p.team, value: raiseTo, name: TRUCO_NAMES[raiseTo] });
    } else {
      state.turn = byPid; // quem gritou joga a carta
    }
    return { ok: true, events };
  }
  return { ok: false, error: `resposta inválida: ${action}`, events };
}

// Decide a mão a partir das vazas resolvidas. null = continua; {winnerTeam}
// com winnerTeam null = mão anulada (três cangas).
function decideHand(tricks) {
  const w = tricks.map((t) => t.winnerTeam);
  if (w.length === 2) {
    if (w[0] !== null && w[0] === w[1]) return { winnerTeam: w[0] };
    if (w[0] !== null && w[1] === null) return { winnerTeam: w[0] };
    if (w[0] === null && w[1] !== null) return { winnerTeam: w[1] };
    return null; // 1x1 nas vazas ou duas cangas: terceira decide
  }
  if (w.length === 3) {
    if (w[2] !== null) {
      // Se as duas primeiras empataram, a 3ª decide; se foi 1x1, também.
      return { winnerTeam: w[2] };
    }
    if (w[0] !== null) return { winnerTeam: w[0] }; // canga na 3ª: vale a 1ª
    return { winnerTeam: null }; // tudo canga: ninguém pontua
  }
  return null;
}

function resolveTrick(state, events) {
  const plays = state.trick;
  let bestPower = -1;
  for (const pl of plays) bestPower = Math.max(bestPower, power(state, pl.card));
  const top = plays.filter((pl) => power(state, pl.card) === bestPower);
  const topTeams = [...new Set(top.map((pl) => byId(state, pl.pid).team))];
  let winnerTeam = null, winnerPid = null;
  if (topTeams.length === 1) { winnerTeam = topTeams[0]; winnerPid = top[0].pid; }
  state.tricks.push({ winnerTeam, winnerPid });
  events.push({ type: 'trickWin', winnerTeam, winnerPid, tie: winnerTeam === null });
  state.trick = [];
  if (winnerPid) state.leader = winnerPid; // canga: quem liderou lidera de novo
  state.turn = state.leader;

  const decision = decideHand(state.tricks);
  if (decision) finishHand(state, events, decision.winnerTeam,
    decision.winnerTeam === null ? 0 : state.handValue,
    decision.winnerTeam === null ? 'tresCangas' : 'vazas');
}

export function playCard(state, pid, cardId) {
  const events = [];
  if (state.phase !== 'jogo') return { ok: false, error: 'a mão não está em jogo', events };
  if (state.pendingCall) return { ok: false, error: 'responda o grito antes de jogar', events };
  if (state.turn !== pid) return { ok: false, error: 'não é a sua vez', events };
  const p = byId(state, pid);
  const idx = p.hand.findIndex((c) => c.id === cardId);
  if (idx < 0) return { ok: false, error: 'carta não está na sua mão', events };
  const [card] = p.hand.splice(idx, 1);
  state.trick.push({ pid, card });
  events.push({ type: 'play', pid, card: card.id });
  if (state.trick.length < state.players.length) {
    const i = state.players.findIndex((x) => x.id === pid);
    state.turn = state.players[(i + 1) % state.players.length].id;
  } else resolveTrick(state, events);
  return { ok: true, events };
}

export function nextHand(state, rng) {
  if (state.phase !== 'fimMao') return { ok: false, error: 'a mão ainda não acabou', events: [] };
  state.handIndex++;
  state.dealerIndex = (state.dealerIndex + 1) % state.players.length;
  startHand(state, rng);
  return { ok: true, events: [{ type: 'handStart', handIndex: state.handIndex }] };
}

// Força estimada da mão do time (0..1): melhor carta pesa mais; vazas já
// ganhas pelo time contam a favor.
function teamStrength(state, team) {
  const cards = state.players.filter((p) => p.team === team).flatMap((p) => p.hand);
  if (!cards.length) return 0.5;
  const norm = cards.map((c) => Math.min(1, power(state, c) / 104)).sort((a, b) => b - a);
  let s = norm[0] * 0.55 + (norm[1] ?? 0) * 0.3 + (norm[2] ?? 0) * 0.15;
  const won = state.tricks.filter((t) => t.winnerTeam === team).length;
  const lost = state.tricks.filter((t) => t.winnerTeam === 1 - team).length;
  s += (won - lost) * 0.18;
  return Math.max(0, Math.min(1, s));
}

export function botChooseTrucoCard(state, pid) {
  const p = byId(state, pid);
  const sorted = p.hand.slice().sort((a, b) => power(state, a) - power(state, b));
  if (!sorted.length) return null;
  const leading = state.trick.length === 0;
  if (leading) {
    // Lidera forte na 1ª vaza; depois, guarda a maior se já ganhou uma.
    const teamWon = state.tricks.some((t) => t.winnerTeam === p.team);
    return (teamWon && sorted.length > 1 ? sorted[sorted.length - 2] : sorted[sorted.length - 1]).id;
  }
  const best = Math.max(...state.trick.map((pl) => power(state, pl.card)));
  const bestPlay = state.trick.find((pl) => power(state, pl.card) === best);
  const partnerWinning = byId(state, bestPlay.pid).team === p.team;
  if (partnerWinning) return sorted[0].id; // não mata a carta do parceiro
  const winners = sorted.filter((c) => power(state, c) > best);
  const isLast = state.trick.length === state.players.length - 1;
  if (winners.length && (isLast || power(state, winners[0]) < 100)) return winners[0].id;
  return sorted[0].id;
}

/** Decisão completa do bot: responder grito, gritar (com blefe) ou jogar. */
export function botDecide(state, pid, rng) {
  const p = byId(state, pid);
  const strength = teamStrength(state, p.team);
  const bluffRate = { cauteloso: 0.03, equilibrado: 0.08, ousado: 0.2, esperto: 0.14 }[p.personality] ?? 0.08;
  const roll = nextRandom(state, rng);

  if (state.pendingCall && state.pendingCall.byTeam !== p.team) {
    const value = state.pendingCall.value;
    const desperation = state.score[1 - p.team] >= 9 ? 0.12 : 0; // não entrega fácil no fim
    if (strength > 0.78 && value < 12 && roll < 0.7) return { action: 'aumentar' };
    if (strength + desperation > 0.34 + value * 0.012) return { action: 'aceitar' };
    if (roll < bluffRate * 0.5) return { action: 'aceitar' }; // blefe de coragem
    return { action: 'correr' };
  }
  if (canCallTruco(state, pid)) {
    const strong = strength > 0.62;
    const bluff = strength < 0.35 && roll < bluffRate && state.handValue === 1;
    if (strong || bluff) return { action: 'truco' };
  }
  return { action: 'play', cardId: botChooseTrucoCard(state, pid) };
}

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
