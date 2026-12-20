// Simulação bot×bot da lógica 3D — rodar: node testes/simulacao3d.js
// 200 partidas de Capote (4/6 jogadores × com/sem especiais, 50 cada) e
// 200 de Truco (1x1/2x2 × paulista/mineiro, 50 cada). Todas têm que
// terminar sem travar; imprime médias. Sai com erro se alguma travar.
import * as L from '../src/logic/index.js';

const PERSONALITIES = ['equilibrado', 'cauteloso', 'ousado', 'esperto'];
const MAX_STEPS = 20000;
let failures = 0;

function simCapote({ nPlayers, specials, seed }) {
  const players = Array.from({ length: nPlayers }, (_, i) => ({
    id: `p${i}`, name: `Bot ${i}`, isBot: true,
    personality: PERSONALITIES[i % PERSONALITIES.length],
  }));
  const s = L.createCapoteMatch({ players, specials, rng: L.mulberry32(seed) });
  let steps = 0, specialsPlayed = 0;
  while (s.phase !== 'fimPartida') {
    if (++steps > MAX_STEPS) throw new Error(`capote travou (seed ${seed})`);
    if (s.phase === 'apostas') {
      const pid = L.currentBettor(s);
      const r = L.placeBet(s, pid, L.botBet(s, pid));
      if (!r.ok) throw new Error(`aposta inválida: ${r.error}`);
    } else if (s.phase === 'jogo') {
      const cardId = L.botChooseCard(s, s.turn);
      if (cardId.startsWith('ESP:')) specialsPlayed++;
      const r = L.capotePlayCard(s, s.turn, cardId);
      if (!r.ok) throw new Error(`jogada inválida: ${r.error}`);
    } else if (s.phase === 'fimMao') {
      const r = L.capoteNextHand(s);
      if (!r.ok) throw new Error(r.error);
    }
  }
  const winner = s.players.find((p) => p.id === s.winnerId);
  return {
    hands: s.handIndex + 1,
    winnerPersonality: winner.personality,
    winnerDoses: winner.doses,
    avgDoses: s.players.reduce((a, p) => a + p.doses, 0) / nPlayers,
    specialsPlayed,
  };
}

function simTruco({ variant, nPlayers, seed }) {
  const players = Array.from({ length: nPlayers }, (_, i) => ({
    id: `p${i}`, name: `Bot ${i}`, isBot: true,
    personality: PERSONALITIES[i % PERSONALITIES.length],
    team: nPlayers === 2 ? i : i % 2,
  }));
  const s = L.createTrucoMatch({ variant, players, rng: L.mulberry32(seed) });
  let steps = 0, calls = 0, runs = 0;
  while (s.phase !== 'fimPartida') {
    if (++steps > MAX_STEPS) throw new Error(`truco travou (seed ${seed})`);
    if (s.phase === 'fimMao') {
      const r = L.trucoNextHand(s);
      if (!r.ok) throw new Error(r.error);
      continue;
    }
    const pid = s.pendingCall
      ? s.players.find((p) => p.team !== s.pendingCall.byTeam).id
      : s.turn;
    const d = L.botDecide(s, pid);
    let r;
    if (d.action === 'play') r = L.trucoPlayCard(s, pid, d.cardId);
    else if (d.action === 'truco') { calls++; r = L.callTruco(s, pid); }
    else { if (d.action === 'correr') runs++; r = L.respondTruco(s, pid, d.action); }
    if (!r.ok) throw new Error(`truco ${d.action} inválido: ${r.error}`);
  }
  return { hands: s.handIndex + 1, score: s.score, winnerTeam: s.matchWinner, calls, runs };
}

const avg = (arr, f) => arr.reduce((a, x) => a + f(x), 0) / arr.length;
const fmt = (n) => n.toFixed(2);

console.log('=== CAPOTE bot×bot (200 partidas) ===');
for (const nPlayers of [4, 6]) {
  for (const specials of [false, true]) {
    const results = [];
    for (let i = 0; i < 50; i++) {
      try {
        results.push(simCapote({ nPlayers, specials, seed: 1000 * nPlayers + (specials ? 500 : 0) + i }));
      } catch (e) { failures++; console.error('  FALHA:', e.message); }
    }
    const winsBy = {};
    for (const r of results) winsBy[r.winnerPersonality] = (winsBy[r.winnerPersonality] ?? 0) + 1;
    console.log(
      `${nPlayers} jogadores, especiais ${specials ? 'SIM' : 'não'}: ` +
      `${results.length}/50 terminaram | mãos/partida ${fmt(avg(results, (r) => r.hands))} | ` +
      `doses médias ${fmt(avg(results, (r) => r.avgDoses))} | ` +
      `doses do vencedor ${fmt(avg(results, (r) => r.winnerDoses))} | ` +
      `especiais jogados/partida ${fmt(avg(results, (r) => r.specialsPlayed))} | ` +
      `vitórias por personalidade ${JSON.stringify(winsBy)}`);
  }
}

console.log('=== TRUCO bot×bot (200 partidas) ===');
for (const variant of ['paulista', 'mineiro']) {
  for (const nPlayers of [2, 4]) {
    const results = [];
    for (let i = 0; i < 50; i++) {
      try {
        results.push(simTruco({ variant, nPlayers, seed: 7000 + (variant === 'mineiro' ? 3000 : 0) + nPlayers * 100 + i }));
      } catch (e) { failures++; console.error('  FALHA:', e.message); }
    }
    const wins0 = results.filter((r) => r.winnerTeam === 0).length;
    console.log(
      `${variant} ${nPlayers === 2 ? '1x1' : '2x2'}: ` +
      `${results.length}/50 terminaram | mãos/partida ${fmt(avg(results, (r) => r.hands))} | ` +
      `placar médio ${fmt(avg(results, (r) => r.score[0]))} x ${fmt(avg(results, (r) => r.score[1]))} | ` +
      `gritos/partida ${fmt(avg(results, (r) => r.calls))} | corridas/partida ${fmt(avg(results, (r) => r.runs))} | ` +
      `vitórias time 0: ${wins0}/${results.length}`);
  }
}

if (failures) { console.error(`\n${failures} partida(s) falharam`); process.exit(1); }
console.log('\nTodas as 400 partidas terminaram sem travar.');
