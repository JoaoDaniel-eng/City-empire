// index.js — ponto de entrada da lógica pura do Capotou! Boteco Mobile 3D.
// Capote e Truco têm nomes de API iguais (startHand/playCard/...), então
// entram como namespaces + aliases prefixados; o resto vai direto.

export * from './rng.js';
export * from './cards.js';
export * from './vinteum.js';
export * from './sinuca.js';
export * from './save.js';
export * from './controles.js';

export * as capote from './capote.js';
export * as truco from './truco.js';

export {
  SPECIALS, HAND_SIZES, DOSE_LIMIT, PERSONALITIES,
  createCapoteMatch, forbiddenBet, placeBet, botBet, currentBettor,
  botChooseCard,
  startHand as capoteStartHand,
  playCard as capotePlayCard,
  nextHand as capoteNextHand,
  publicState as capotePublicState,
} from './capote.js';

export {
  TRUCO_VALUES, TRUCO_NAMES,
  createTrucoMatch, callTruco, respondTruco, botDecide, botChooseTrucoCard,
  canCallTruco,
  startHand as trucoStartHand,
  playCard as trucoPlayCard,
  nextHand as trucoNextHand,
  publicState as trucoPublicState,
} from './truco.js';
