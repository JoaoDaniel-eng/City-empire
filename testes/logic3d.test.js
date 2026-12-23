// Testes da lógica pura 3D — rodar: node --test testes/logic3d.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../src/logic/index.js';
import * as capote from '../src/logic/capote.js';
import * as truco from '../src/logic/truco.js';

const C = (id) => L.parseCard(id);
const C52 = (id) => L.buildDeck52().find((c) => c.id === id);
const players4 = () => ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase(), isBot: true }));

/* ---------------- rng + cartas ---------------- */
test('rng determinístico e no intervalo', () => {
  const r1 = L.mulberry32(42), r2 = L.seededRng(42);
  for (let i = 0; i < 100; i++) {
    const v = r1();
    assert.equal(v, r2());
    assert.ok(v >= 0 && v < 1);
  }
});

test('baralho 40 único, shuffle é permutação e não muta', () => {
  const deck = L.buildDeck();
  assert.equal(deck.length, 40);
  assert.equal(new Set(deck.map((c) => c.id)).size, 40);
  const sh = L.shuffle(deck, L.mulberry32(1));
  assert.deepEqual(new Set(sh.map((c) => c.id)), new Set(deck.map((c) => c.id)));
  assert.equal(deck[0].id, '4-ouros');
});

test('manilha paulista: rank seguinte e ordem dos naipes ♦<♠<♥<♣', () => {
  assert.equal(L.manilhaRank('4'), '5');
  assert.equal(L.manilhaRank('7'), 'Q');
  assert.equal(L.manilhaRank('3'), '4'); // dá a volta
  const vira = '6'; // manilha = 7
  assert.ok(L.cardPower('7-ouros', vira) < L.cardPower('7-espadas', vira));
  assert.ok(L.cardPower('7-espadas', vira) < L.cardPower('7-copas', vira));
  assert.ok(L.cardPower('7-copas', vira) < L.cardPower('7-paus', vira));
  assert.ok(L.cardPower('7-ouros', vira) > L.cardPower('3-paus', vira));
  assert.ok(L.cardPower('3-paus', vira) > L.cardPower('2-paus', vira));
  assert.ok(L.cardPower('Q-paus', vira) < L.cardPower('J-paus', vira));
});

test('manilhas mineiras fixas: 4♣ > 7♥ > A♠ > 7♦ > resto', () => {
  const p = (id) => L.cardPowerTruco(id, { variant: 'mineiro' });
  assert.ok(p('4-paus') > p('7-copas'));
  assert.ok(p('7-copas') > p('A-espadas'));
  assert.ok(p('A-espadas') > p('7-ouros'));
  assert.ok(p('7-ouros') > p('3-paus'));
  assert.ok(p('3-paus') > p('4-copas')); // 4 comum continua fraco
  assert.ok(p('A-paus') < p('7-ouros')); // só A♠ é manilha
  // paulista usa o vira
  assert.ok(L.cardPowerTruco('5-ouros', { variant: 'paulista', viraRank: '4' }) >= 100);
});

test('parseCard e cardLabel, inclusive especial', () => {
  assert.deepEqual(
    (({ id, rank, suit }) => ({ id, rank, suit }))(L.parseCard('7-paus')),
    { id: '7-paus', rank: '7', suit: 'paus' });
  const esp = L.parseCard('ESP:espelho');
  assert.equal(esp.special, 'espelho');
  assert.equal(esp.rank, 'ESP');
  assert.equal(esp.suit, null);
  assert.equal(L.cardLabel('7-paus'), '7♣');
  assert.equal(L.cardPower('ESP:dobro', '4'), L.cardPower('4-ouros', '4')); // força tipo 4
});

/* ---------------- Capote ---------------- */
function capoteScenario({ hands, vira = '4-ouros', bets, handSize, doses }) {
  const s = capote.createCapoteMatch({ players: players4(), specials: false, rng: L.mulberry32(9) });
  s.handSize = handSize ?? hands[0].filter((id) => !id.startsWith('ESP')).length;
  s.vira = C(vira); s.manilha = L.manilhaRank(s.vira.rank);
  s.players.forEach((p, i) => {
    p.hand = hands[i].map(C);
    p.bet = bets ? bets[i] : 0;
    p.made = 0;
    if (doses) p.doses = doses[i];
  });
  s.betOrder = ['a', 'b', 'c', 'd'];
  s.leader = 'a'; s.turn = 'a'; s.trick = []; s.tricksPlayed = 0;
  s.phase = bets ? 'jogo' : 'apostas';
  if (!bets) s.players.forEach((p) => { p.bet = null; });
  return s;
}
const playAll = (s, ids) => ids.map((id) => {
  const r = capote.playCard(s, s.turn, id);
  assert.ok(r.ok, r.error);
  return r;
});

test('capote: distribuição mão 1 + especial extra, estado JSON', () => {
  const s = capote.createCapoteMatch({ players: players4(), specials: true, rng: L.mulberry32(7) });
  assert.equal(s.phase, 'apostas');
  assert.equal(s.handSize, 1);
  for (const p of s.players) {
    assert.equal(p.hand.filter((c) => !c.special).length, 1);
    assert.equal(p.hand.filter((c) => c.special).length, 1);
  }
  assert.deepEqual(JSON.parse(JSON.stringify(s)).phase, 'apostas');
  const s2 = capote.createCapoteMatch({ players: players4(), specials: false, rng: L.mulberry32(7) });
  assert.ok(s2.players.every((p) => p.hand.length === 1));
});

test('capote: ciclo de tamanhos de mão 1→2→3→4→5→4→3→2', () => {
  assert.deepEqual(capote.HAND_SIZES, [1, 2, 3, 4, 5, 4, 3, 2]);
});

test('capote: último apostador não fecha a soma', () => {
  const s = capoteScenario({
    hands: [['3-paus', '2-paus'], ['K-paus', 'A-paus'], ['Q-paus', 'J-paus'], ['7-paus', '6-paus']],
  });
  assert.equal(capote.forbiddenBet(s, 'a'), null); // só o último tem proibição
  assert.ok(capote.placeBet(s, 'a', 1).ok);
  assert.equal(capote.placeBet(s, 'a', 0).ok, false); // fora da vez
  assert.ok(capote.placeBet(s, 'b', 0).ok);
  assert.ok(capote.placeBet(s, 'c', 0).ok);
  assert.equal(capote.currentBettor(s), 'd');
  assert.equal(capote.forbiddenBet(s, 'd'), 1); // 1+0+0+1 = 2 = handSize
  assert.equal(capote.placeBet(s, 'd', 1).ok, false);
  assert.ok(capote.placeBet(s, 'd', 2).ok);
  assert.equal(s.phase, 'jogo');
  assert.equal(capote.botBet(s, 'a'), capote.botBet(s, 'a')); // determinístico sem rng novo? (rngState avança: só confere faixa abaixo)
});

test('capote: botBet respeita proibição e faixa', () => {
  for (let seed = 0; seed < 30; seed++) {
    const s = capote.createCapoteMatch({ players: players4(), specials: true, rng: L.mulberry32(seed) });
    while (s.phase === 'apostas') {
      const pid = capote.currentBettor(s);
      const bet = capote.botBet(s, pid);
      assert.ok(bet >= 0 && bet <= s.handSize);
      assert.notEqual(bet, capote.forbiddenBet(s, pid));
      assert.ok(capote.placeBet(s, pid, bet).ok);
    }
  }
});

test('capote: empate de rank ganha quem jogou primeiro', () => {
  const s = capoteScenario({
    hands: [['K-paus'], ['K-copas'], ['3-ouros'], ['A-ouros']],
    bets: [0, 0, 1, 0],
  });
  // vira 4 → manilha 5; 3 é a maior comum: c vence
  const rs = playAll(s, ['K-paus', 'K-copas', '3-ouros', 'A-ouros']);
  assert.equal(rs[3].events.find((e) => e.type === 'trickWin').pid, 'c');
  const s2 = capoteScenario({
    hands: [['K-paus'], ['K-copas'], ['Q-ouros'], ['A-ouros']],
    bets: [0, 0, 0, 1],
  });
  const rs2 = playAll(s2, ['K-paus', 'K-copas', 'Q-ouros', 'A-ouros']);
  assert.equal(rs2[3].events.find((e) => e.type === 'trickWin').pid, 'd'); // A > K
  const s3 = capoteScenario({
    hands: [['K-paus'], ['K-copas'], ['Q-ouros'], ['J-ouros']],
    bets: [1, 0, 0, 0],
  });
  const rs3 = playAll(s3, ['K-paus', 'K-copas', 'Q-ouros', 'J-ouros']);
  assert.equal(rs3[3].events.find((e) => e.type === 'trickWin').pid, 'a'); // empate K: primeiro
});

test('capote especial espelho: menor força vence (derruba manilha)', () => {
  const s = capoteScenario({
    hands: [['5-paus', 'K-paus'], ['ESP:espelho', '2-copas'], ['3-ouros', 'Q-ouros'], ['A-ouros', 'J-ouros']],
    bets: [0, 1, 0, 0], handSize: 1,
  });
  // vira 4 → 5♣ é a manilha mais forte; espelho inverte e vence com força 0
  const rs = playAll(s, ['5-paus', 'ESP:espelho', '3-ouros', 'A-ouros']);
  const win = rs[3].events.find((e) => e.type === 'trickWin');
  assert.equal(win.pid, 'b');
  assert.equal(win.espelho, true);
  assert.equal(s.phase, 'fimMao');
  // carta comum que sobrou de quem usou especial foi descartada
  assert.ok(s.players.every((p) => p.hand.length === 0));
});

test('capote especial anula: ninguém faz, líder lidera de novo', () => {
  const s = capoteScenario({
    hands: [['3-paus', 'K-paus'], ['ESP:anula', '2-copas'], ['Q-ouros', 'J-ouros'], ['A-ouros', '7-ouros']],
    bets: [1, 0, 0, 0], handSize: 2,
  });
  const rs = playAll(s, ['3-paus', 'ESP:anula', 'Q-ouros', 'A-ouros']);
  assert.ok(rs[3].events.some((e) => e.type === 'trickAnulada'));
  assert.ok(s.players.every((p) => p.made === 0));
  assert.equal(s.leader, 'a');
  assert.equal(s.turn, 'a');
  assert.equal(s.tricksPlayed, 1);
});

test('capote especial dobro: vencer com ele conta 2 vazas', () => {
  const s = capoteScenario({
    hands: [['ESP:dobro', 'K-paus'], ['4-espadas', '2-copas'], ['4-copas', 'Q-ouros'], ['4-paus', 'J-ouros']],
    bets: [2, 0, 0, 0], handSize: 1, vira: '6-ouros', // manilha 7; 4s têm força 0, empate → primeiro
  });
  const rs = playAll(s, ['ESP:dobro', '4-espadas', '4-copas', '4-paus']);
  const win = rs[3].events.find((e) => e.type === 'trickWin');
  assert.equal(win.pid, 'a');
  assert.equal(win.madeGain, 2);
  assert.equal(s.players[0].made, 2);
  assert.equal(s.players[0].doses, 0); // apostou 2, fez 2
});

test('capote especial viravira: manilha muda já nesta vaza', () => {
  const s = capoteScenario({
    hands: [['5-paus'], ['ESP:viravira', '2-copas'], ['Q-paus'], ['3-ouros']],
    bets: [0, 0, 1, 0], handSize: 1, vira: '4-ouros', // manilha era 5
  });
  s.deck = [C('7-copas')]; // novo vira 7 → manilha Q
  const rs = playAll(s, ['5-paus', 'ESP:viravira', 'Q-paus', '3-ouros']);
  assert.ok(rs[1].events.some((e) => e.type === 'viraTrocou' && e.manilha === 'Q'));
  assert.equal(s.manilha, 'Q');
  assert.equal(rs[3].events.find((e) => e.type === 'trickWin').pid, 'c'); // Q virou manilha
});

test('capote: doses = erro, 4 doses capota e sobra um vencedor', () => {
  const s = capote.createCapoteMatch({
    players: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }],
    specials: false, rng: L.mulberry32(2),
  });
  s.handSize = 1; s.vira = C('4-ouros'); s.manilha = '5';
  s.players[0].hand = [C('3-paus')]; s.players[0].bet = 1; s.players[0].doses = 0;
  s.players[1].hand = [C('K-paus')]; s.players[1].bet = 1; s.players[1].doses = 3;
  s.betOrder = ['a', 'b']; s.leader = 'a'; s.turn = 'a'; s.phase = 'jogo';
  s.trick = []; s.tricksPlayed = 0;
  playAll(s, ['3-paus', 'K-paus']);
  assert.equal(s.players[1].doses, 4);
  assert.equal(s.players[1].alive, false);
  assert.equal(s.phase, 'fimPartida');
  assert.equal(s.winnerId, 'a');
});

test('capote: todos capotam juntos → menos doses (depois menor erro) vence', () => {
  const weak = ['4-espadas', '4-copas', '4-paus', '6-espadas', '6-copas',
    '6-paus', '7-espadas', '7-copas', '7-paus', 'Q-espadas', 'Q-copas', 'Q-paus'];
  const s = capoteScenario({
    hands: [
      ['3-paus', '3-copas', '3-espadas', '3-ouros', '2-paus'],
      weak.slice(0, 5), weak.slice(5, 10), [...weak.slice(10), '5-espadas', '5-copas', '5-paus'],
    ],
    bets: [1, 3, 2, 1], handSize: 5, vira: 'K-ouros', // manilha A; ninguém tem A
    doses: [0, 1, 2, 3],
  });
  // a ganha as 5 vazas (made 5, erro 4); b/c/d made 0, erros 3/2/1 → todos com 4 doses
  const order = [];
  while (s.phase === 'jogo') {
    const p = s.players.find((x) => x.id === s.turn);
    const card = p.id === 'a' ? p.hand[0] : p.hand[0];
    order.push(card.id);
    assert.ok(capote.playCard(s, s.turn, card.id).ok);
  }
  assert.equal(s.phase, 'fimPartida');
  assert.ok(s.players.every((p) => p.doses === 4 && !p.alive));
  assert.equal(s.winnerId, 'd'); // menor erro na mão (1)
});

test('capote: validações e publicState esconde mãos alheias/monte', () => {
  const s = capote.createCapoteMatch({ players: players4(), specials: true, rng: L.mulberry32(3) });
  assert.equal(capote.playCard(s, s.turn, '3-paus').ok, false); // ainda apostando
  while (s.phase === 'apostas') {
    const pid = capote.currentBettor(s);
    capote.placeBet(s, pid, capote.botBet(s, pid));
  }
  const other = s.players.find((p) => p.id !== s.turn).id;
  assert.equal(capote.playCard(s, other, s.players.find((p) => p.id === other).hand[0].id).ok, false);
  assert.equal(capote.playCard(s, s.turn, 'ESP:inexistente').ok, false);
  const pub = capote.publicState(s, 'a');
  assert.equal(pub.players.find((p) => p.id === 'a').hand.length, 2);
  assert.equal(pub.players.find((p) => p.id === 'b').hand.length, 0);
  assert.equal(pub.players.find((p) => p.id === 'b').handCount, 2);
  assert.equal(pub.deck.length, 0);
  assert.ok(pub.deckCount > 0);
});

/* ---------------- Truco ---------------- */
function trucoScenario({ variant = 'paulista', hands, score = [0, 0], vira = '4-ouros' }) {
  const two = hands.length === 2;
  const s = truco.createTrucoMatch({
    variant,
    players: hands.map((_, i) => ({ id: 'abcd'[i], name: 'ABCD'[i], isBot: true, team: two ? i : i % 2 })),
    rng: L.mulberry32(11),
  });
  s.score = score.slice();
  truco.startHand(s); // reaplica mão de 11 conforme o placar
  s.players.forEach((p, i) => { p.hand = hands[i].map(C); });
  if (variant === 'paulista') { s.vira = C(vira); s.manilha = L.manilhaRank(s.vira.rank); }
  s.leader = 'a'; s.turn = 'a'; s.trick = []; s.tricks = [];
  return s;
}
const tPlay = (s, id) => {
  const r = truco.playCard(s, s.turn, id);
  assert.ok(r.ok, r.error);
  return r;
};

test('truco: truco aceito vale 3, quem gritou joga a carta', () => {
  const s = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['4-ouros', '6-ouros', '7-ouros']] });
  assert.ok(truco.callTruco(s, 'a').ok);
  assert.deepEqual(s.pendingCall, { byTeam: 0, byPid: 'a', value: 3 });
  assert.equal(truco.playCard(s, 'a', '3-paus').ok, false); // pendente bloqueia
  assert.equal(truco.respondTruco(s, 'a', 'aceitar').ok, false); // próprio time não responde
  assert.ok(truco.respondTruco(s, 'b', 'aceitar').ok);
  assert.equal(s.handValue, 3);
  assert.equal(s.turn, 'a');
  // quem gritou não grita o próximo aumento
  assert.equal(truco.callTruco(s, 'a').ok, false);
  tPlay(s, '3-paus'); tPlay(s, '4-ouros');
  assert.equal(s.turn, 'a'); // venceu a vaza, lidera
  assert.equal(truco.callTruco(s, 'a').ok, false); // continua sem poder (seis é do adversário)
  tPlay(s, 'K-paus'); tPlay(s, '6-ouros');
  assert.equal(s.phase, 'fimMao');
  assert.equal(s.handWinner, 0);
  assert.deepEqual(s.score, [3, 0]);
});

test('truco: correr entrega o valor anterior', () => {
  const s = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['4-ouros', '5-ouros', '6-ouros']] });
  truco.callTruco(s, 'a');
  const r = truco.respondTruco(s, 'b', 'correr');
  assert.ok(r.ok);
  assert.equal(s.phase, 'fimMao');
  assert.deepEqual(s.score, [1, 0]); // valia 1 antes do grito
});

test('truco: aumentar aceita e já grita o próximo (seis)', () => {
  const s = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['2-paus', 'A-paus', 'K-copas']] });
  truco.callTruco(s, 'a'); // truco (3)
  assert.ok(truco.respondTruco(s, 'b', 'aumentar').ok); // seis (6)
  assert.equal(s.handValue, 3);
  assert.deepEqual(s.pendingCall, { byTeam: 1, byPid: 'b', value: 6 });
  assert.ok(truco.respondTruco(s, 'a', 'correr').ok);
  assert.deepEqual(s.score, [0, 3]); // b leva o valor aceito (3)
});

test('truco: escada até doze e partida fecha em 12+', () => {
  const s = trucoScenario({
    hands: [['5-paus', '3-paus', 'K-paus'], ['4-ouros', '6-ouros', '7-ouros']],
    score: [10, 0],
  });
  truco.callTruco(s, 'a');
  truco.respondTruco(s, 'b', 'aceitar'); // vale 3 → 10+3 fecha
  tPlay(s, '5-paus'); tPlay(s, '4-ouros'); // 5♣ manilha (vira 4)
  tPlay(s, '3-paus'); tPlay(s, '6-ouros');
  assert.equal(s.phase, 'fimPartida');
  assert.equal(s.matchWinner, 0);
  assert.deepEqual(s.score, [13, 0]);
});

test('truco: empate na 1ª → quem ganha a 2ª leva a mão', () => {
  const s = trucoScenario({ hands: [['K-paus', '3-paus', 'Q-paus'], ['K-copas', '5-ouros', '6-ouros']] });
  tPlay(s, 'K-paus'); tPlay(s, 'K-copas'); // canga
  assert.equal(s.tricks[0].winnerTeam, null);
  assert.equal(s.turn, 'a'); // quem liderou lidera de novo
  tPlay(s, '3-paus'); tPlay(s, '5-ouros'); // 5 é manilha (vira 4): b ganha a 2ª
  assert.equal(s.phase, 'fimMao');
  assert.equal(s.handWinner, 1);
});

test('truco: 1x1 nas vazas + canga na 3ª → vale quem ganhou a 1ª', () => {
  const s = trucoScenario({ hands: [['3-paus', '4-paus', 'K-paus'], ['6-ouros', '2-paus', 'K-copas']] });
  tPlay(s, '3-paus'); tPlay(s, '6-ouros'); // a
  tPlay(s, '4-paus'); tPlay(s, '2-paus'); // b
  assert.equal(s.phase, 'jogo');
  tPlay(s, 'K-copas'); tPlay(s, 'K-paus'); // canga (b lidera a 3ª)
  assert.equal(s.handWinner, 0);
  assert.deepEqual(s.score, [1, 0]);
});

test('truco: três cangas → ninguém pontua', () => {
  const s = trucoScenario({ hands: [['K-paus', 'Q-paus', 'J-paus'], ['K-copas', 'Q-copas', 'J-copas']] });
  tPlay(s, 'K-paus'); tPlay(s, 'K-copas');
  tPlay(s, 'Q-paus'); tPlay(s, 'Q-copas');
  tPlay(s, 'J-paus'); tPlay(s, 'J-copas');
  assert.equal(s.handWinner, null);
  assert.deepEqual(s.score, [0, 0]);
  assert.equal(s.phase, 'fimMao');
});

test('truco: mão de 11 vale 3 sem grito; 11x11 vale 1 sem grito', () => {
  const s = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['4-ouros', '5-ouros', '6-ouros']], score: [11, 5] });
  assert.equal(s.handValue, 3);
  assert.equal(s.trucoLocked, true);
  assert.equal(truco.callTruco(s, 'a').ok, false);
  const s2 = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['4-ouros', '5-ouros', '6-ouros']], score: [11, 11] });
  assert.equal(s2.handValue, 1);
  assert.equal(s2.trucoLocked, true);
});

test('truco 2x2: ordem alterna times, empate entre parceiros não é canga', () => {
  const s = trucoScenario({
    hands: [
      ['K-paus', '3-paus', 'Q-paus'], ['6-ouros', '5-ouros', '7-ouros'],
      ['K-copas', '2-paus', 'J-paus'], ['4-ouros', '6-copas', '7-copas'],
    ],
  });
  assert.deepEqual(s.players.map((p) => p.team), [0, 1, 0, 1]);
  tPlay(s, 'K-paus'); tPlay(s, '6-ouros'); tPlay(s, 'K-copas'); tPlay(s, '4-ouros');
  assert.equal(s.tricks[0].winnerTeam, 0); // dois K do mesmo time
  assert.equal(s.turn, 'a'); // primeiro dos empatados lidera
});

test('truco mineiro: 4♣ manda sem vira', () => {
  const s = trucoScenario({
    variant: 'mineiro',
    hands: [['4-paus', 'K-paus', 'Q-paus'], ['3-paus', '2-paus', 'A-paus']],
  });
  assert.equal(s.vira, null);
  tPlay(s, '4-paus'); tPlay(s, '3-paus');
  assert.equal(s.tricks[0].winnerTeam, 0);
});

test('truco botDecide: corre com mão fraca, aceita/aumenta com forte', () => {
  const weak = trucoScenario({ hands: [['3-paus', 'K-paus', 'Q-paus'], ['4-ouros', '6-ouros', '7-ouros']] });
  truco.callTruco(weak, 'a');
  assert.equal(truco.botDecide(weak, 'b', () => 0.99).action, 'correr');
  const strong = trucoScenario({ hands: [['4-ouros', '6-ouros', '7-ouros'], ['5-paus', '3-paus', '2-paus']] });
  truco.callTruco(strong, 'a');
  assert.ok(['aceitar', 'aumentar'].includes(truco.botDecide(strong, 'b', () => 0.5).action));
  const play = trucoScenario({ hands: [['4-ouros', '6-ouros', '7-ouros'], ['3-paus', 'K-paus', 'Q-paus']] });
  const d = truco.botDecide(play, 'a', () => 0.99);
  assert.equal(d.action, 'play');
  assert.ok(play.players[0].hand.some((c) => c.id === d.cardId));
});

/* ---------------- Vinte e Um ---------------- */
test('21: valor da mão com Ás flexível e blackjack', () => {
  assert.deepEqual(L.handValue(['A-paus', 'K-paus']), { total: 21, soft: true, bust: false, blackjack: true });
  assert.equal(L.handValue(['A-paus', 'A-copas', '9-paus']).total, 21);
  assert.equal(L.handValue(['A-paus', '9-paus', '5-paus']).total, 15);
  assert.equal(L.handValue(['K-paus', 'Q-paus', '5-paus']).bust, true);
  assert.equal(L.buildDeck52().length, 52);
  assert.ok(L.LADDER.length >= 5);
  assert.ok(L.ITEMS.length >= 6);
});

function duelScenario({ player, dealer, deckTop = [], items = [], opponentIndex = 0, lives = 3 }) {
  const s = L.createRun({ rng: L.mulberry32(5) });
  s.opponentIndex = opponentIndex;
  s.opponent = L.LADDER[opponentIndex];
  s.lives = lives;
  s.items = items.slice();
  s.playerHand = player.map(C52);
  s.dealerHand = dealer.map(C52);
  s.deck = [...deckTop.map(C52), ...L.buildDeck52().filter((c) => !deckTop.includes(c.id))];
  s.phase = 'duelo'; s.lastResult = null;
  return s;
}

test('21: stand vence dealer que para em 17+, recebe recompensa e oferta', () => {
  const s = duelScenario({ player: ['K-paus', 'Q-paus'], dealer: ['K-copas', '8-copas'] });
  const r = L.stand(s, () => 0.99);
  assert.ok(r.ok);
  assert.equal(s.lastResult.outcome, 'win');
  assert.equal(s.tampinhas, L.LADDER[0].reward);
  assert.equal(s.phase, 'item');
  assert.equal(s.itemOffer.length, 3);
  assert.equal(new Set(s.itemOffer).size, 3);
  const chosen = s.itemOffer[0];
  assert.ok(L.chooseItem(s, chosen).ok);
  assert.ok(s.items.includes(chosen));
  assert.equal(s.phase, 'duelo');
  assert.equal(s.opponentIndex, 1);
});

test('21: dealer pede carta abaixo do standAt; skill persegue', () => {
  const s = duelScenario({ player: ['K-paus', 'Q-paus'], dealer: ['10-copas', '6-copas'], deckTop: ['2-ouros'] });
  s.opponent = { ...s.opponent, skill: 0.1, standAt: 17 };
  L.stand(s, () => 0.5); // 16 → pede 2 → 18, para (skill baixa não persegue 20)
  assert.equal(s.dealerHand.length, 3);
  assert.equal(s.lastResult.dealerTotal, 18);
  assert.equal(s.lastResult.outcome, 'win');
});

test('21: estourar perde vida e repete; sem vidas a run acaba', () => {
  const s = duelScenario({ player: ['K-paus', '9-paus'], dealer: ['K-copas', '8-copas'], deckTop: ['5-ouros'] });
  L.hit(s);
  assert.equal(s.lastResult.outcome, 'lose');
  assert.equal(s.lives, 2);
  assert.equal(s.phase, 'duelo');
  assert.ok(L.retryDuel(s).ok);
  assert.equal(s.playerHand.length, 2);
  const s2 = duelScenario({ player: ['K-paus', '9-paus'], dealer: ['K-copas', '8-copas'], deckTop: ['5-ouros'], lives: 1 });
  L.hit(s2);
  assert.equal(s2.phase, 'fim');
  assert.equal(s2.victory, false);
});

test('21: vencer o último adversário fecha a run com bônus de vidas', () => {
  const last = L.LADDER.length - 1;
  const s = duelScenario({
    player: ['K-paus', 'Q-paus'], dealer: ['K-copas', '8-copas'],
    opponentIndex: last, lives: 2,
  });
  L.stand(s, () => 0.99);
  assert.equal(s.phase, 'fim');
  assert.equal(s.victory, true);
  assert.equal(s.tampinhas, L.LADDER[last].reward + 50);
});

test('21 itens: olho no monte, carta do vizinho, troca-troca', () => {
  const s = duelScenario({
    player: ['K-paus', '6-paus'], dealer: ['K-copas', '8-copas'],
    deckTop: ['5-ouros', '4-ouros'], items: ['olho', 'espelho21', 'troca'],
  });
  assert.ok(L.useItem(s, 'olho').ok);
  assert.equal(s.peeked.id, '5-ouros');
  assert.ok(L.useItem(s, 'espelho21').ok);
  assert.equal(s.dealerRevealed, true);
  assert.ok(L.useItem(s, 'troca', { index: 1 }).ok); // troca o 6 pelo 5 do topo
  assert.equal(s.playerHand[1].id, '5-ouros');
  assert.equal(s.items.length, 0);
  assert.equal(L.useItem(s, 'olho').ok, false); // acabou
});

test('21 itens: escudo salva do estouro, ferradura soma, dez na manga, outra rodada', () => {
  const s = duelScenario({
    player: ['K-paus', '9-paus'], dealer: ['K-copas', '8-copas'],
    deckTop: ['5-ouros'], items: ['escudo'],
  });
  const r = L.hit(s); // 19+5 estoura, escudo descarta o 5
  assert.ok(r.events.some((e) => e.type === 'shieldSaved'));
  assert.equal(s.playerHand.length, 2);
  assert.equal(s.lastResult, null);
  assert.equal(s.items.length, 0);

  const s2 = duelScenario({ player: ['K-paus', '9-paus'], dealer: ['K-copas', '8-copas'], items: ['ferradura'] });
  assert.equal(L.playerTotal(s2).total, 20); // 19+1
  const s3 = duelScenario({ player: ['K-paus', 'Q-paus', 'A-paus'], dealer: ['K-copas', '8-copas'], items: ['ferradura'] });
  assert.equal(L.playerTotal(s3).total, 21); // bônus não empurra pra 22

  const s4 = duelScenario({ player: ['2-paus', '3-paus'], dealer: ['K-copas', '8-copas'], items: ['dez'] });
  L.startDuel(s4);
  assert.equal(L.cardValue21(s4.playerHand[0]), 10);
  assert.equal(s4.items.length, 0);

  const s5 = duelScenario({ player: ['2-paus', '3-paus'], dealer: ['K-copas', '8-copas'], items: ['outra'] });
  assert.ok(L.useItem(s5, 'outra').ok);
  assert.equal(s5.playerHand.length, 2);
  assert.equal(s5.lives, 3);
});

/* ---------------- Sinuca ---------------- */
test('sinuca: geometria, rack e grupos', () => {
  assert.equal(L.TABLE_W, 360);
  assert.equal(L.TABLE_H, 640);
  assert.equal(L.pockets().length, 6);
  const balls = L.rackBalls();
  assert.equal(balls.length, 16);
  assert.equal(L.groupOf(3), 'lisas');
  assert.equal(L.groupOf(11), 'listradas');
  assert.equal(L.groupOf(8), null);
});

test('sinuca física: atrito para a bola, tabela rebate, colisão transfere', () => {
  const balls = [{ id: 0, x: 180, y: 320, vx: 300, vy: 0, pocketed: false }];
  for (let i = 0; i < 240 * 10 && L.ballsMoving(balls); i++) L.stepPhysics(balls, 1 / 240);
  assert.equal(L.ballsMoving(balls), false);
  const rail = [{ id: 1, x: L.TABLE_W - L.RAIL - L.BALL_R - 1, y: 200, vx: 200, vy: 0, pocketed: false }];
  const evs = L.stepPhysics(rail, 1 / 60);
  assert.ok(evs.some((e) => e.type === 'rail'));
  assert.ok(rail[0].vx < 0);
  const pair = [
    { id: 0, x: 100, y: 320, vx: 400, vy: 0, pocketed: false },
    { id: 1, x: 130, y: 320, vx: 0, vy: 0, pocketed: false },
  ];
  let hit = false;
  for (let i = 0; i < 60 && !hit; i++)
    hit = L.stepPhysics(pair, 1 / 240).some((e) => e.type === 'hit');
  assert.ok(hit);
  assert.ok(pair[1].vx > 0);
});

test('sinuca evaluateShot: atribui grupo, falta, 8 cedo perde, 8 legal vence', () => {
  const open = { groups: [null, null], turn: 0, clearedBefore: false };
  const r1 = L.evaluateShot(open, { firstContact: 3, pocketed: [3], scratch: false });
  assert.deepEqual(r1.assign, ['lisas', 'listradas']);
  assert.equal(r1.continueTurn, true);
  assert.equal(L.evaluateShot(open, { firstContact: null, pocketed: [], scratch: false }).foul, true);
  assert.equal(L.evaluateShot(open, { firstContact: 8, pocketed: [], scratch: false }).foul, true);
  const assigned = { groups: ['lisas', 'listradas'], turn: 0, clearedBefore: false };
  assert.equal(L.evaluateShot(assigned, { firstContact: 11, pocketed: [], scratch: false }).foul, true);
  assert.equal(L.evaluateShot(assigned, { firstContact: 3, pocketed: [8], scratch: false }).winner, 1);
  const cleared = { groups: ['lisas', 'listradas'], turn: 0, clearedBefore: true };
  assert.equal(L.evaluateShot(cleared, { firstContact: 8, pocketed: [8], scratch: false }).winner, 0);
  assert.equal(L.evaluateShot(cleared, { firstContact: 8, pocketed: [8], scratch: true }).winner, 1);
});

function poolScenario(balls, { groups = [null, null], turn = 0 } = {}) {
  const s = L.createPoolState();
  s.balls = balls;
  s.groups = groups;
  s.turn = turn;
  return s;
}
const ball = (id, x, y) => ({ id, x, y, vx: 0, vy: 0, pocketed: false });

test('sinuca simulateShot: encaçapa e continua; falta dá bola na mão e passa a vez', () => {
  // Bola 1 colada na caçapa do canto, branca atrás mirando pra ela.
  const s = poolScenario([ball(0, 118, 118), ball(1, 62, 62), ball(8, 300, 500)]);
  const angle = Math.atan2(62 - 118, 62 - 118);
  const r = L.simulateShot(s, angle, 0.5);
  assert.ok(r.pocketed.includes(1));
  assert.equal(r.foul, false);
  assert.deepEqual(s.groups, ['lisas', 'listradas']);
  assert.equal(s.turn, 0); // continua

  const s2 = poolScenario([ball(0, 180, 500), ball(1, 180, 200), ball(8, 300, 500)]);
  // mira pra baixo, não acerta nada (0,25: com o feltro v1.7.0, a 0,4 o
  // rebote na tabela voltava e acertava a bola 1 — cenário refeito)
  const r2 = L.simulateShot(s2, Math.PI / 2, 0.25);
  assert.equal(r2.foul, true);
  assert.equal(s2.turn, 1);
  assert.equal(s2.ballInHand, true);
});

test('sinuca simulateShot: 8 cedo perde, 8 após limpar vence', () => {
  const early = poolScenario([ball(0, 118, 118), ball(8, 62, 62), ball(1, 300, 500)]);
  const r = L.simulateShot(early, Math.atan2(-45, -45), 0.5);
  assert.equal(r.winner, 1);
  assert.equal(early.phase, 'fim');

  const legal = poolScenario([ball(0, 118, 118), ball(8, 62, 62), ball(9, 300, 500)],
    { groups: ['lisas', 'listradas'] });
  const r2 = L.simulateShot(legal, Math.atan2(-45, -45), 0.5);
  assert.equal(r2.winner, 0);
});

test('sinuca botAim: mira bola legal com erro conforme skill', () => {
  const s = L.createPoolState();
  const aim = L.botAim(s, 1, L.mulberry32(1));
  assert.notEqual(aim.targetId, 8); // mesa aberta: não mira a 8
  assert.ok(aim.power > 0 && aim.power <= 1);
  assert.ok(Number.isFinite(aim.angle));
  const s2 = poolScenario(
    [ball(0, 180, 500), ball(3, 180, 200), ball(11, 100, 200), ball(8, 300, 500)],
    { groups: ['lisas', 'listradas'] });
  assert.equal(L.botAim(s2, 0.9, L.mulberry32(2)).targetId, 3);
});

/* ---------------- Save ---------------- */
test('save: default v3 completo', () => {
  const s = L.defaultSave();
  assert.equal(s.version, 3);
  assert.equal(L.SAVE_KEY_V3, 'capotou_save_v3');
  assert.deepEqual(Object.keys(s.stats).sort(), ['capote', 'sinuca', 'truco', 'vinteum']);
  assert.ok(s.owned.length >= 4);
  assert.ok(L.SHOP_ITEMS.some((i) => i.slot === 'scenario' && /praia/i.test(i.name)));
});

test('save: sanitize aguenta corrupção', () => {
  assert.equal(L.sanitizeSave(null).version, 3);
  assert.equal(L.sanitizeSave('lixo').version, 3);
  const s = L.sanitizeSave({
    version: 3, tampinhas: -50,
    profile: { name: '  Zé  ', avatarColor: 'vermelho' },
    owned: ['verso-dourado', 'item-fake', 42],
    equipped: { cardBack: 'verso-vermelho', felt: 'feltro-azul' }, // não possuídos
    settings: { quality: 'ultra', cameraSens: 99, sound: false },
    stats: { capote: { matches: 3, wins: 9 }, truco: { matches: 'x', wins: 1 } },
    claimedRewards: ['a', 'a', 7],
  });
  assert.equal(s.tampinhas, 0);
  assert.equal(s.profile.name, 'Zé');
  assert.match(s.profile.avatarColor, /^#[0-9a-f]{6}$/i);
  assert.ok(s.owned.includes('verso-dourado') && !s.owned.includes('item-fake'));
  assert.equal(s.equipped.cardBack, 'verso-classico');
  assert.equal(s.settings.quality, 'auto'); // padrão novo: Automática
  assert.equal(s.settings.cameraSens, 2.5);
  assert.equal(s.settings.sound, false);
  assert.equal(s.stats.capote.wins, 3); // wins ≤ matches
  assert.deepEqual(s.claimedRewards, ['a']);
});

test('save: migração v1 → v3 preserva stats e settings', () => {
  const v1 = {
    version: 1, settings: { sound: false, vibrate: false },
    stats: { capote: { matches: 10, wins: 4 }, sinuca: { matches: 3, wins: 1 } },
  };
  const s = L.migrateSave(null, v1);
  assert.equal(s.version, 3);
  assert.equal(s.settings.sound, false);
  assert.equal(s.settings.vibrate, false);
  assert.deepEqual(s.stats.capote, { matches: 10, wins: 4 });
  assert.deepEqual(s.stats.truco, { matches: 0, wins: 0 }); // novo, começa do zero
  assert.deepEqual(L.sanitizeSave(v1).stats.sinuca, { matches: 3, wins: 1 });
  // v3 existente manda; v1 só preenche stats zeradas
  const v3 = L.defaultSave(); v3.tampinhas = 77; v3.stats.capote = { matches: 2, wins: 1 };
  const merged = L.migrateSave(v3, v1);
  assert.equal(merged.tampinhas, 77);
  assert.deepEqual(merged.stats.capote, { matches: 2, wins: 1 });
  assert.deepEqual(merged.stats.sinuca, { matches: 3, wins: 1 });
});

test('save: claimReward idempotente, nunca paga 2x', () => {
  const s = L.defaultSave();
  const r1 = L.claimReward(s, 'daily:2026-12-20', 50);
  assert.equal(r1.granted, true);
  assert.equal(s.tampinhas, 50);
  const r2 = L.claimReward(s, 'daily:2026-12-20', 50);
  assert.equal(r2.granted, false);
  assert.equal(s.tampinhas, 50);
});

test('save: loja compra, equipa e barra sem tampinhas', () => {
  const s = L.defaultSave();
  assert.equal(L.buyItem(s, 'cenario-praia').ok, false);
  assert.equal(s.tampinhas, 0);
  s.tampinhas = 600;
  assert.ok(L.buyItem(s, 'cenario-praia').ok);
  assert.equal(s.tampinhas, 100);
  assert.equal(s.equipped.scenario, 'cenario-praia');
  assert.ok(L.buyItem(s, 'cenario-praia').alreadyOwned);
  assert.equal(s.tampinhas, 100); // não cobra de novo
  assert.ok(L.equipItem(s, 'cenario-boteco').ok);
  assert.equal(L.equipItem(s, 'feltro-azul').ok, false); // não possui
  assert.equal(L.buyItem(s, 'nada').ok, false);
});

test('save: conquistas desbloqueiam uma vez e pagam uma vez', () => {
  const s = L.defaultSave();
  s.stats.capote = { matches: 8, wins: 5 };
  const unlocked = L.checkAchievements(s);
  assert.ok(unlocked.includes('primeira-partida'));
  assert.ok(unlocked.includes('capote-5'));
  const balance = s.tampinhas;
  assert.ok(balance > 0);
  assert.deepEqual(L.checkAchievements(s), []);
  assert.equal(s.tampinhas, balance);
});
