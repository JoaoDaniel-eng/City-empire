// cards.js — baralho de 40 cartas (Capote/Truco) + cartas especiais.
// Carta comum: { id:"7-paus", rank:"7", suit:"paus", sym:"♣", red:false, suitPower:3 }
// Carta especial: { id:"ESP:espelho", special:"espelho", rank:"ESP", suit:null }
// Ordem de força dos ranks (fraco→forte): 4 5 6 7 Q J K A 2 3.
// Manilha (paulista/capote): rank seguinte ao vira; entre manilhas
// ♦ ouros < ♠ espadas < ♥ copas < ♣ paus. Empate de força: quem jogou
// primeiro vence (resolvido nos módulos de jogo, não aqui).

export const RANKS = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];

export const SUITS = [
  { id: 'ouros',   sym: '♦', red: true,  power: 0 },
  { id: 'espadas', sym: '♠', red: false, power: 1 },
  { id: 'copas',   sym: '♥', red: true,  power: 2 },
  { id: 'paus',    sym: '♣', red: false, power: 3 },
];
export const SUIT_IDS = SUITS.map((s) => s.id);
export const SUIT_POWER = Object.fromEntries(SUITS.map((s) => [s.id, s.power]));

export const SPECIAL_KEYS = ['espelho', 'anula', 'dobro', 'viravira'];

export function makeCard(rank, suit) {
  const s = SUITS.find((x) => x.id === suit);
  if (!RANKS.includes(rank) || !s) throw new Error(`carta inválida: ${rank}-${suit}`);
  return { id: `${rank}-${suit}`, rank, suit, sym: s.sym, red: s.red, suitPower: s.power };
}

export function specialCard(key) {
  if (!SPECIAL_KEYS.includes(key)) throw new Error(`especial inválido: ${key}`);
  return { id: `ESP:${key}`, special: key, rank: 'ESP', suit: null, sym: '✦', red: false, suitPower: -1 };
}

export function isSpecial(card) {
  const c = typeof card === 'string' ? parseCard(card) : card;
  return !!c && (c.rank === 'ESP' || !!c.special);
}

/** Aceita id ("7-paus" | "ESP:espelho") ou objeto carta; devolve objeto normalizado. */
export function parseCard(id) {
  if (id && typeof id === 'object') {
    if (id.special || id.rank === 'ESP') return specialCard(id.special || String(id.id || '').replace('ESP:', ''));
    return makeCard(id.rank, id.suit);
  }
  const str = String(id);
  if (str.startsWith('ESP:')) return specialCard(str.slice(4));
  const i = str.lastIndexOf('-');
  if (i < 0) throw new Error(`id de carta inválido: ${str}`);
  return makeCard(str.slice(0, i), str.slice(i + 1));
}

export function buildDeck() {
  const deck = [];
  for (const suit of SUITS) for (const rank of RANKS) deck.push(makeCard(rank, suit.id));
  return deck;
}

/** Fisher–Yates; não muta o baralho recebido. rng: () => [0,1). */
export function shuffle(deck, rng) {
  const r = typeof rng === 'function' ? rng : Math.random;
  const a = deck.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function manilhaRank(viraRank) {
  const i = RANKS.indexOf(viraRank);
  if (i < 0) throw new Error(`vira inválido: ${viraRank}`);
  return RANKS[(i + 1) % RANKS.length];
}

export function isManilha(card, viraRank) {
  const c = parseCard(card);
  return !!viraRank && c.rank === manilhaRank(viraRank);
}

/**
 * Força no Capote (e Truco paulista). Manilha = 100+força do naipe.
 * Especial tem força base fraca, igual à do 4 (0): só vence pelo efeito
 * (ou por empate jogando primeiro). Sem vira, vale só a ordem dos ranks.
 */
export function cardPower(card, viraRank) {
  const c = parseCard(card);
  if (c.special) return 0;
  if (viraRank && c.rank === manilhaRank(viraRank)) return 100 + c.suitPower;
  return RANKS.indexOf(c.rank);
}

// Manilhas fixas do Truco mineiro, da mais forte pra mais fraca.
export const MINEIRO_MANILHAS = ['4-paus', '7-copas', 'A-espadas', '7-ouros'];

/**
 * Força no Truco.
 * - paulista: manilha é o rank seguinte ao vira (igual ao Capote).
 * - mineiro: manilhas fixas 4♣ > 7♥ > A♠ > 7♦; o resto segue a ordem
 *   comum dos ranks (os outros 4/7/A valem pelo rank, sem vira).
 */
export function cardPowerTruco(card, { variant = 'paulista', viraRank = null } = {}) {
  const c = parseCard(card);
  if (c.special) return 0;
  if (variant === 'mineiro') {
    const i = MINEIRO_MANILHAS.indexOf(c.id);
    if (i >= 0) return 100 + (MINEIRO_MANILHAS.length - i); // 4♣=104 ... 7♦=101
    return RANKS.indexOf(c.rank);
  }
  return cardPower(c, viraRank);
}

export function cardLabel(card) {
  const c = parseCard(card);
  if (c.special) return `✦ ${c.special}`;
  return `${c.rank}${c.sym}`;
}
