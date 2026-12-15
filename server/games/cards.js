// Shared playing-card helpers. A card is a short string: rank + suit, e.g. 'AS', 'TD', '7H'.
// Ranks: A 2-9 T J Q K. Suits: S H D C. Printed jokers are 'X1' and 'X2' (only Rummy uses them).
const crypto = require('crypto');

const SUITS = ['S', 'H', 'D', 'C'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', 'T', 'J', 'Q', 'K'];

const rank = (card) => card[0];
const suit = (card) => card[1];
// A=1 ... K=13. Jokers return 0.
const rankNum = (card) => RANKS.indexOf(card[0]) + 1;
const isPrintedJoker = (card) => card[0] === 'X';

function newDeck({ decks = 1, jokers = 0 } = {}) {
  const cards = [];
  for (let d = 0; d < decks; d++) {
    for (const s of SUITS) for (const r of RANKS) cards.push(r + s);
  }
  for (let j = 1; j <= jokers; j++) cards.push(`X${j}`);
  return cards;
}

function shuffle(cards) {
  const a = cards.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Human-readable card name for messages, e.g. '10♥'.
function cardName(card) {
  if (card[0] === 'X') return 'a joker';
  return (card[0] === 'T' ? '10' : card[0]) + ({ S: '♠', H: '♥', D: '♦', C: '♣' })[card[1]];
}

// Remove one copy of `card` from `hand`. Returns the new hand, or null if it is not there.
function removeCard(hand, card) {
  const i = hand.indexOf(card);
  if (i === -1) return null;
  return [...hand.slice(0, i), ...hand.slice(i + 1)];
}

module.exports = { SUITS, RANKS, rank, suit, rankNum, isPrintedJoker, newDeck, shuffle, removeCard, cardName };
