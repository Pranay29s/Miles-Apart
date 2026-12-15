// Blackjack against a bot dealer. Everyone starts with 1000 chips and plays 10 rounds;
// the player with the most chips at the end wins.
//
// Each round: every player places a bet (all at once), cards are dealt, players take turns
// to hit, stand or double down, then the dealer draws to 17 or more. Blackjack pays 3 to 2.
// The dealer stands on all 17s. Four decks, reshuffled when they run low.
const { newDeck, shuffle, rankNum } = require('./cards');

const START_CHIPS = 1000;
const MIN_BET = 10;
const ROUNDS = 10;

function cardValue(card) {
  const n = rankNum(card);
  if (n === 1) return 11;
  return Math.min(n, 10);
}

// Best total for a hand, counting aces as 1 where needed. soft = an ace is still counted as 11.
function handTotal(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += cardValue(c);
    if (rankNum(c) === 1) aces++;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces--;
  }
  return { total, soft: aces > 0 };
}

const isBlackjack = (cards) => cards.length === 2 && handTotal(cards).total === 21;

function draw(state) {
  if (state.deck.length < 20) state.deck = shuffle(newDeck({ decks: 4 }));
  return state.deck.pop();
}

function inRound(p) {
  return p.status !== 'out' && p.status !== 'sitout';
}

function nextTurn(state, from) {
  for (let i = from; i < state.players.length; i++) {
    if (state.players[i].status === 'playing') return i;
  }
  return -1;
}

function deal(state) {
  state.dealer = [];
  for (const p of state.players) {
    p.hand = [];
    p.result = null;
    p.delta = 0;
    p.doubled = false;
    if (inRound(p)) p.status = 'playing';
  }
  for (let k = 0; k < 2; k++) {
    for (const p of state.players) if (inRound(p)) p.hand.push(draw(state));
    state.dealer.push(draw(state));
  }
  for (const p of state.players) {
    if (inRound(p) && isBlackjack(p.hand)) p.status = 'blackjack';
  }
  state.phase = 'playing';
  // If the dealer has blackjack the round is over straight away.
  if (isBlackjack(state.dealer)) return finishRound(state);
  state.turn = nextTurn(state, 0);
  if (state.turn === -1) finishRound(state);
}

function finishRound(state) {
  const live = state.players.some((p) => inRound(p) && p.status !== 'bust');
  const dealerBj = isBlackjack(state.dealer);
  if (live && !dealerBj) {
    while (handTotal(state.dealer).total < 17) state.dealer.push(draw(state));
  }
  const dealer = handTotal(state.dealer).total;
  for (const p of state.players) {
    if (!inRound(p)) continue;
    const mine = handTotal(p.hand).total;
    let delta;
    if (p.status === 'bust') { delta = -p.bet; p.result = 'Bust'; }
    else if (p.status === 'blackjack' && !dealerBj) { delta = Math.floor(p.bet * 1.5); p.result = 'Blackjack!'; }
    else if (dealerBj && p.status === 'blackjack') { delta = 0; p.result = 'Push'; }
    else if (dealerBj) { delta = -p.bet; p.result = 'Dealer blackjack'; }
    else if (dealer > 21 || mine > dealer) { delta = p.bet; p.result = 'Win'; }
    else if (mine === dealer) { delta = 0; p.result = 'Push'; }
    else { delta = -p.bet; p.result = 'Lose'; }
    p.chips += delta;
    p.delta = delta;
  }
  state.turn = -1;
  state.round += 1;
  const anyChips = state.players.some((p) => p.chips > 0);
  if (state.round > ROUNDS || !anyChips) {
    state.phase = 'over';
    return;
  }
  state.phase = 'betting';
  for (const p of state.players) {
    p.bet = 0;
    p.status = p.chips > 0 ? 'betting' : 'out';
  }
}

function botBet(p) {
  if (p.chips <= MIN_BET) return p.chips;
  return Math.max(MIN_BET, Math.min(p.chips, Math.round((p.chips * 0.1) / 10) * 10));
}

// Simple basic strategy.
function botPlay(hand, dealerUp) {
  const { total, soft } = handTotal(hand);
  const up = cardValue(dealerUp);
  if (hand.length === 2 && (total === 11 || (total === 10 && up < 10))) return 'double';
  if (soft) return total <= 17 ? 'hit' : 'stand';
  if (total <= 11) return 'hit';
  if (total >= 17) return 'stand';
  if (total === 12) return up >= 4 && up <= 6 ? 'stand' : 'hit';
  return up >= 7 ? 'hit' : 'stand';
}

module.exports = {
  id: 'blackjack',
  name: 'Blackjack',
  description: 'Beat the bot dealer to 21 without going bust. Most chips after 10 rounds wins.',
  mode: 'house',
  minPlayers: 1,
  maxPlayers: 7,
  rounds: ROUNDS,
  handTotal,

  setup(players) {
    return {
      players: players.map(({ id, name, bot }) => ({
        id, name, bot: Boolean(bot), chips: START_CHIPS, bet: 0, hand: [], status: 'betting',
        result: null, delta: 0, doubled: false,
      })),
      dealer: [],
      deck: shuffle(newDeck({ decks: 4 })),
      phase: 'betting',
      turn: -1,
      round: 1,
      rounds: ROUNDS,
    };
  },

  action(prev, playerId, action = {}) {
    const state = structuredClone(prev);
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { error: 'You are watching this game.' };
    const p = state.players[idx];

    if (action.type === 'bet') {
      if (state.phase !== 'betting') return { error: 'Betting is closed.' };
      if (p.status !== 'betting') return { error: p.status === 'out' ? 'You are out of chips.' : 'You already bet.' };
      const amount = Number(action.amount);
      const min = Math.min(MIN_BET, p.chips);
      if (!Number.isInteger(amount) || amount < min || amount > p.chips) {
        return { error: `Bet between ${min} and ${p.chips} chips.` };
      }
      p.bet = amount;
      p.status = 'ready';
      if (state.players.every((q) => q.status !== 'betting')) deal(state);
      return { state };
    }

    if (state.phase !== 'playing') return { error: 'Wait for the cards to be dealt.' };
    if (idx !== state.turn) return { error: 'Not your turn.' };

    if (action.type === 'hit' || action.type === 'double') {
      if (action.type === 'double') {
        if (p.hand.length !== 2) return { error: 'You can only double on your first two cards.' };
        if (p.chips < p.bet * 2) return { error: 'Not enough chips to double.' };
        p.bet *= 2;
        p.doubled = true;
      }
      p.hand.push(draw(state));
      const { total } = handTotal(p.hand);
      if (total > 21) p.status = 'bust';
      else if (total === 21 || p.doubled) p.status = 'stand';
    } else if (action.type === 'stand') {
      p.status = 'stand';
    } else {
      return { error: 'Unknown move.' };
    }

    if (p.status !== 'playing') {
      state.turn = nextTurn(state, idx + 1);
      if (state.turn === -1) finishRound(state);
    }
    return { state };
  },

  // Hide the deck, and the dealer's second card until the dealer plays.
  view(state) {
    const { deck, ...rest } = state;
    const hidden = state.phase === 'playing' && state.dealer.length === 2;
    return {
      ...rest,
      deckLeft: deck.length,
      dealer: hidden ? [state.dealer[0], '??'] : state.dealer,
    };
  },

  isOver(state) {
    if (state.phase !== 'over') return null;
    const best = Math.max(...state.players.map((p) => p.chips));
    if (best <= 0) return { winners: [], message: 'The house wins. Everyone ran out of chips.' };
    const winners = state.players.filter((p) => p.chips === best);
    const names = winners.map((p) => p.name).join(' and ');
    return { winners: winners.map((p) => p.id), message: `${names} ${winners.length > 1 ? 'tie' : 'wins'} with ${best} chips!` };
  },

  bot(state, botId) {
    const idx = state.players.findIndex((p) => p.id === botId);
    const p = state.players[idx];
    if (!p) return null;
    if (state.phase === 'betting' && p.status === 'betting') return { type: 'bet', amount: botBet(p) };
    if (state.phase === 'playing' && state.turn === idx) {
      let move = botPlay(p.hand, state.dealer[0]);
      if (move === 'double' && p.chips < p.bet * 2) move = 'hit';
      return { type: move };
    }
    return null;
  },
};
