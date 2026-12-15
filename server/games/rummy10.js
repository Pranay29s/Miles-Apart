// Classic Rummy (also called Basic Rummy). One deck, no jokers. Each player gets 10 cards with two
// players, 7 with three or four, 6 with five or six. On your turn: draw from the deck or take the
// top discard, then lay down melds (sets of 3-4 of a kind, or runs of 3+ in one suit; A-2-3 and
// Q-K-A both count), lay off single cards onto any meld on the table, and finish by discarding.
// You can't discard the card you just took from the discard pile. First to get rid of every card
// wins and scores the points left in everyone else's hand (face cards 10, aces 1, others face value).
const { newDeck, shuffle, rank, suit, rankNum, removeCard, cardName } = require('./cards');

const MAX_TURNS = 300;
const SEARCH_BUDGET = 20000;
const SUIT_ORDER = 'SHCD';
const points = (c) => Math.min(10, rankNum(c));
const bySuitRank = (a, b) => SUIT_ORDER.indexOf(suit(a)) - SUIT_ORDER.indexOf(suit(b)) || rankNum(a) - rankNum(b);
const byRank = (a, b) => rankNum(a) - rankNum(b) || SUIT_ORDER.indexOf(suit(a)) - SUIT_ORDER.indexOf(suit(b));

function handSize(n) {
  if (n === 2) return 10;
  if (n <= 4) return 7;
  return 6;
}

// Returns { kind, cards (sorted) } if the cards make a valid meld, otherwise null.
function checkMeld(cards) {
  if (!Array.isArray(cards) || cards.length < 3 || new Set(cards).size !== cards.length) return null;
  if (cards.every((c) => rank(c) === rank(cards[0]))) {
    return cards.length <= 4 ? { kind: 'set', cards: cards.slice().sort(byRank) } : null;
  }
  if (!cards.every((c) => suit(c) === suit(cards[0]))) return null;
  for (const aceHigh of [false, true]) {
    const num = (c) => (aceHigh && rankNum(c) === 1 ? 14 : rankNum(c));
    const sorted = cards.slice().sort((a, b) => num(a) - num(b));
    if (sorted.every((c, i) => i === 0 || num(c) === num(sorted[i - 1]) + 1)) return { kind: 'run', cards: sorted };
  }
  return null;
}

// Best way to meld a hand: fewest points left over. { melds: [[cards]], dead: [cards], deadPts }
function bestMelds(hand, budget = SEARCH_BUDGET) {
  const cards = hand.slice().sort(bySuitRank);
  let best = null;
  let nodes = 0;
  function rec(rem, melds, dead) {
    if (++nodes > budget) return;
    if (!rem.length) {
      const deadPts = dead.reduce((s, c) => s + points(c), 0);
      if (!best || deadPts < best.deadPts) best = { melds, dead, deadPts };
      return;
    }
    const c = rem[0];
    const rest = rem.slice(1);
    // Runs that start at c (or end at c, for an ace played high).
    for (const dir of rankNum(c) === 1 ? [1, -1] : [1]) {
      let run = [c];
      let left = rest;
      let r = dir === 1 ? rankNum(c) : 14;
      for (;;) {
        r += dir;
        const want = r === 14 || r === 1 ? 'A' : r >= 2 && r <= 13 ? '23456789TJQK'[r - 2] : null;
        const next = want && left.find((x) => rank(x) === want && suit(x) === suit(c));
        if (!next) break;
        run = [...run, next];
        left = removeCard(left, next);
        if (run.length >= 3) rec(left, [...melds, checkMeld(run).cards], dead);
      }
    }
    // Sets with c.
    const same = rest.filter((x) => rank(x) === rank(c));
    for (let mask = 1; mask < 1 << same.length; mask++) {
      const pick = same.filter((_, i) => mask & (1 << i));
      if (pick.length < 2) continue;
      let left = rest;
      for (const x of pick) left = removeCard(left, x);
      rec(left, [...melds, [c, ...pick].sort(byRank)], dead);
    }
    rec(rest, melds, [...dead, c]);
  }
  rec(cards, [], []);
  return best;
}

const fits = (meld, card) => Boolean(checkMeld([...meld.cards, card]));

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 6) state.log.shift();
}

function finish(state, winnerIdx, message) {
  state.phase = 'over';
  state.turn = -1;
  state.winner = winnerIdx;
  state.scores = {};
  let total = 0;
  for (const [i, p] of state.players.entries()) {
    if (i === winnerIdx) continue;
    const pts = p.hand.reduce((s, c) => s + points(c), 0);
    state.scores[p.id] = pts;
    total += pts;
  }
  state.scores[state.players[winnerIdx].id] = total;
  state.message = message || `${state.players[winnerIdx].name} went out and scores ${total} points!`;
}

function afterPlay(state, idx) {
  if (state.players[idx].hand.length === 0) finish(state, idx);
}

module.exports = {
  id: 'rummy10',
  name: 'Rummy (10 cards)',
  description: 'Classic Rummy. Lay down sets and runs, add to any meld on the table, and be first to empty your hand.',
  mode: 'versus',
  minPlayers: 2,
  maxPlayers: 6,
  checkMeld,
  bestMelds,

  setup(players, { deck } = {}) {
    const cards = deck ? deck.slice() : shuffle(newDeck());
    const ps = players.map(({ id, name, bot }) => ({ id, name, bot: Boolean(bot), hand: [] }));
    const size = handSize(ps.length);
    for (let k = 0; k < size; k++) for (const p of ps) p.hand.push(cards.pop());
    return {
      players: ps,
      stock: cards,
      discard: [cards.pop()],
      melds: [], // { id, owner, kind, cards }
      nextMeldId: 1,
      turn: 0,
      drawn: false,
      tookFromDiscard: null,
      turns: 0,
      phase: 'play',
      winner: null,
      scores: null,
      message: null,
      log: [],
    };
  },

  action(prev, playerId, action = {}) {
    const state = structuredClone(prev);
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { error: 'You are watching this game.' };
    if (state.phase !== 'play') return { error: 'The game is over.' };
    if (idx !== state.turn) return { error: 'Not your turn.' };
    const p = state.players[idx];

    if (action.type === 'draw') {
      if (state.drawn) return { error: 'You already drew this turn.' };
      if (action.from === 'discard') {
        if (!state.discard.length) return { error: 'The discard pile is empty.' };
        const card = state.discard.pop();
        p.hand.push(card);
        state.tookFromDiscard = card;
        log(state, `${p.name} took ${cardName(card)} from the discard pile.`);
      } else {
        if (!state.stock.length) {
          const top = state.discard.pop();
          state.stock = shuffle(state.discard);
          state.discard = top ? [top] : [];
        }
        if (!state.stock.length) return { error: 'No cards left to draw. Take the discard.' };
        p.hand.push(state.stock.pop());
        state.tookFromDiscard = null;
        log(state, `${p.name} drew from the deck.`);
      }
      state.drawn = true;
      return { state };
    }

    if (!state.drawn) return { error: 'Draw a card first.' };

    if (action.type === 'meld') {
      const cards = Array.isArray(action.cards) ? action.cards : [];
      let hand = p.hand;
      for (const c of cards) {
        hand = hand && removeCard(hand, c);
      }
      if (!hand) return { error: "You don't have those cards." };
      const meld = checkMeld(cards);
      if (!meld) return { error: 'That is not a set (3-4 of a kind) or a run (3+ in a row, same suit).' };
      p.hand = hand;
      state.melds.push({ id: state.nextMeldId++, owner: p.id, kind: meld.kind, cards: meld.cards });
      log(state, `${p.name} laid down ${meld.cards.map(cardName).join(' ')}.`);
      afterPlay(state, idx);
      return { state };
    }

    if (action.type === 'layoff') {
      const meld = state.melds.find((m) => m.id === action.meld);
      if (!meld) return { error: 'Pick a meld on the table.' };
      const hand = removeCard(p.hand, action.card);
      if (!hand) return { error: "You don't have that card." };
      const merged = checkMeld([...meld.cards, action.card]);
      if (!merged) return { error: `${cardName(action.card)} doesn't fit there.` };
      p.hand = hand;
      meld.cards = merged.cards;
      log(state, `${p.name} added ${cardName(action.card)} to a meld.`);
      afterPlay(state, idx);
      return { state };
    }

    if (action.type === 'discard') {
      const hand = removeCard(p.hand, action.card);
      if (!hand) return { error: "You don't have that card." };
      if (action.card === state.tookFromDiscard && p.hand.length > 1) {
        return { error: "You can't throw back the card you just took." };
      }
      p.hand = hand;
      state.discard.push(action.card);
      state.drawn = false;
      state.tookFromDiscard = null;
      state.turns += 1;
      log(state, `${p.name} discarded ${cardName(action.card)}.`);
      if (!p.hand.length) {
        finish(state, idx);
        return { state };
      }
      if (state.turns >= MAX_TURNS) {
        const pts = state.players.map((q) => q.hand.reduce((s, c) => s + points(c), 0));
        const low = pts.indexOf(Math.min(...pts));
        finish(state, low, `Out of turns. ${state.players[low].name} has the fewest points left and wins!`);
        return { state };
      }
      state.turn = (state.turn + 1) % state.players.length;
      return { state };
    }

    return { error: 'Unknown move.' };
  },

  view(state, playerId) {
    const { stock, discard, ...rest } = state;
    const over = state.phase === 'over';
    const me = state.players.find((p) => p.id === playerId);
    const v = {
      ...rest,
      stockLeft: stock.length,
      discardTop: discard[discard.length - 1] || null,
      players: state.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, count: p.hand.length,
        hand: p.id === playerId || over ? p.hand.slice().sort(bySuitRank) : undefined,
      })),
    };
    if (me && !over) {
      v.suggest = bestMelds(me.hand).melds;
      v.layoffs = {};
      for (const c of me.hand) {
        const ids = state.melds.filter((m) => fits(m, c)).map((m) => m.id);
        if (ids.length) v.layoffs[c] = ids;
      }
    }
    return v;
  },

  isOver(state) {
    if (state.phase !== 'over') return null;
    const w = state.players[state.winner];
    return { winners: [w.id], message: state.message };
  },

  bot(state, botId) {
    const idx = state.players.findIndex((p) => p.id === botId);
    if (idx === -1 || state.phase !== 'play' || state.turn !== idx) return null;
    const hand = state.players[idx].hand;
    if (!state.drawn) {
      const top = state.discardTop;
      if (top) {
        const b = bestMelds([...hand, top], 5000);
        const usesTop = b.melds.some((m) => m.includes(top));
        if (usesTop || state.melds.some((m) => fits(m, top))) return { type: 'draw', from: 'discard' };
      }
      return { type: 'draw', from: 'stock' };
    }
    const b = bestMelds(hand, 5000);
    if (b.melds.length) return { type: 'meld', cards: b.melds[0] };
    for (const c of hand) {
      const m = state.melds.find((x) => fits(x, c));
      if (m) return { type: 'layoff', card: c, meld: m.id };
    }
    const choices = hand.filter((c) => c !== state.tookFromDiscard || hand.length === 1);
    // Throw away the highest card that isn't close to a meld.
    const score = (c) => {
      const near = hand.some((x) => x !== c && (rank(x) === rank(c) || (suit(x) === suit(c) && Math.abs(rankNum(x) - rankNum(c)) <= 2)));
      return points(c) - (near ? 6 : 0);
    };
    choices.sort((a, b2) => score(b2) - score(a));
    return { type: 'discard', card: choices[0] };
  },
};
