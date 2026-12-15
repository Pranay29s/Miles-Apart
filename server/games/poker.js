// No-limit Texas Hold'em. Everyone starts with 1000 chips; blinds start at 10/20 and double
// every 10 hands. Last player with chips wins. Side pots are handled for all-ins.
const { newDeck, shuffle, rankNum, suit } = require('./cards');

const START_CHIPS = 1000;
const SMALL_BLIND = 10;
const BLIND_EVERY = 10;
const STREETS = ['preflop', 'flop', 'turn', 'river'];
const HAND_NAMES = ['High card', 'Pair', 'Two pair', 'Three of a kind', 'Straight', 'Flush', 'Full house', 'Four of a kind', 'Straight flush'];

// ---------- hand evaluation ----------
const hi = (card) => (rankNum(card) === 1 ? 14 : rankNum(card));

// Score 5 cards as an array; compare arrays left to right. [category, ...tiebreakers]
function score5(cards) {
  const ranks = cards.map(hi).sort((a, b) => b - a);
  const flush = cards.every((c) => suit(c) === suit(cards[0]));
  const uniq = [...new Set(ranks)];
  let straightHigh = 0;
  if (uniq.length === 5) {
    if (ranks[0] - ranks[4] === 4) straightHigh = ranks[0];
    else if (ranks.join() === '14,5,4,3,2') straightHigh = 5;
  }
  const counts = new Map();
  for (const r of ranks) counts.set(r, (counts.get(r) || 0) + 1);
  const groups = [...counts].sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const byGroup = groups.map((g) => g[0]);
  if (straightHigh && flush) return [8, straightHigh];
  if (groups[0][1] === 4) return [7, ...byGroup];
  if (groups[0][1] === 3 && groups[1][1] === 2) return [6, ...byGroup];
  if (flush) return [5, ...ranks];
  if (straightHigh) return [4, straightHigh];
  if (groups[0][1] === 3) return [3, ...byGroup];
  if (groups[0][1] === 2 && groups[1][1] === 2) return [2, ...byGroup];
  if (groups[0][1] === 2) return [1, ...byGroup];
  return [0, ...ranks];
}

function compare(a, b) {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] || 0) - (b[i] || 0);
    if (d) return d;
  }
  return 0;
}

// Best 5-card score from 5 to 7 cards.
function bestHand(cards) {
  let best = null;
  const n = cards.length;
  const pick = (start, chosen) => {
    if (chosen.length === 5) {
      const s = score5(chosen);
      if (!best || compare(s, best) > 0) best = s;
      return;
    }
    for (let i = start; i <= n - (5 - chosen.length); i++) pick(i + 1, [...chosen, cards[i]]);
  };
  pick(0, []);
  return best;
}

// ---------- table helpers ----------
const canAct = (p) => !p.folded && !p.allIn && !p.out;
const live = (p) => !p.folded && !p.out;

function nextIdx(state, from, test) {
  const n = state.players.length;
  for (let k = 1; k <= n; k++) {
    const i = (from + k) % n;
    if (test(state.players[i])) return i;
  }
  return -1;
}

function bigBlind(state) {
  return SMALL_BLIND * 2 * 2 ** Math.floor((state.handNo - 1) / BLIND_EVERY);
}

function putIn(p, amount) {
  const a = Math.min(amount, p.chips);
  p.chips -= a;
  p.bet += a;
  p.total += a;
  if (p.chips === 0) p.allIn = true;
  return a;
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 8) state.log.shift();
}

function startHand(state) {
  for (const p of state.players) if (p.chips <= 0) p.out = true;
  const seated = state.players.filter((p) => !p.out);
  if (seated.length < 2) {
    state.phase = 'over';
    state.turn = -1;
    return;
  }
  state.handNo += 1;
  state.phase = 'hand';
  state.street = 'preflop';
  state.deck = shuffle(newDeck());
  state.board = [];
  state.log = [];
  state.result = null;
  for (const p of state.players) {
    Object.assign(p, { hand: [], bet: 0, total: 0, folded: false, allIn: false, acted: false });
  }
  state.dealer = nextIdx(state, state.dealer, (p) => !p.out);
  const bb = bigBlind(state);
  state.bb = bb;
  const headsUp = seated.length === 2;
  const sbIdx = headsUp ? state.dealer : nextIdx(state, state.dealer, (p) => !p.out);
  const bbIdx = nextIdx(state, sbIdx, (p) => !p.out);
  for (let k = 0; k < 2; k++) for (const p of state.players) if (!p.out) p.hand.push(state.deck.pop());
  putIn(state.players[sbIdx], bb / 2);
  putIn(state.players[bbIdx], bb);
  log(state, `Hand ${state.handNo}. Blinds ${bb / 2}/${bb}.`);
  state.currentBet = bb;
  state.minRaise = bb;
  state.turn = nextIdx(state, bbIdx, canAct);
  if (state.turn === -1 || roundDone(state)) nextStreet(state);
}

function roundDone(state) {
  const actors = state.players.filter(canAct);
  if (actors.length === 0) return true;
  if (actors.length === 1 && actors[0].bet >= state.currentBet) return true;
  return actors.every((p) => p.acted && p.bet === state.currentBet);
}

function nextStreet(state) {
  for (const p of state.players) { p.bet = 0; p.acted = false; }
  state.currentBet = 0;
  state.minRaise = state.bb;
  const i = STREETS.indexOf(state.street);
  if (i === STREETS.length - 1) return showdown(state);
  state.street = STREETS[i + 1];
  const n = state.street === 'flop' ? 3 : 1;
  for (let k = 0; k < n; k++) state.board.push(state.deck.pop());
  // If fewer than two players can still bet, run out the board.
  if (state.players.filter(canAct).length < 2) return nextStreet(state);
  state.turn = nextIdx(state, state.dealer, canAct);
}

function award(state, winners) {
  // winners: [{ idx, amount, hand }]
  for (const w of winners) state.players[w.idx].chips += w.amount;
}

function endByFold(state) {
  const idx = state.players.findIndex(live);
  const pot = state.players.reduce((s, p) => s + p.total, 0);
  state.players[idx].chips += pot;
  state.result = { winners: [{ id: state.players[idx].id, amount: pot }], shown: {}, byFold: true };
  log(state, `${state.players[idx].name} wins ${pot}.`);
  state.phase = 'between';
  state.turn = -1;
}

function showdown(state) {
  state.street = 'showdown';
  const scores = new Map();
  for (const [i, p] of state.players.entries()) {
    if (live(p)) scores.set(i, bestHand([...p.hand, ...state.board]));
  }
  const levels = [...new Set(state.players.map((p) => p.total).filter((t) => t > 0))].sort((a, b) => a - b);
  const won = new Map();
  let prev = 0;
  for (const level of levels) {
    let pot = 0;
    for (const p of state.players) pot += Math.max(0, Math.min(p.total, level) - prev);
    let eligible = [...scores.keys()].filter((i) => state.players[i].total >= level);
    if (!eligible.length) eligible = [...scores.keys()];
    let best = null;
    let top = [];
    for (const i of eligible) {
      const c = best ? compare(scores.get(i), best) : 1;
      if (c > 0) { best = scores.get(i); top = [i]; } else if (c === 0) top.push(i);
    }
    const share = Math.floor(pot / top.length);
    top.forEach((i, k) => won.set(i, (won.get(i) || 0) + share + (k === 0 ? pot - share * top.length : 0)));
    prev = level;
  }
  const winners = [...won].map(([idx, amount]) => ({ idx, amount, hand: HAND_NAMES[scores.get(idx)[0]] }));
  award(state, winners);
  const shown = {};
  const hands = {};
  for (const i of scores.keys()) {
    shown[state.players[i].id] = state.players[i].hand;
    hands[state.players[i].id] = HAND_NAMES[scores.get(i)[0]];
  }
  state.result = {
    winners: winners.map((w) => ({ id: state.players[w.idx].id, amount: w.amount, hand: w.hand })),
    shown,
    hands,
  };
  for (const w of winners) log(state, `${state.players[w.idx].name} wins ${w.amount} with ${w.hand.toLowerCase()}.`);
  state.phase = 'between';
  state.turn = -1;
}

// ---------- bot ----------
function preflopStrength(hand) {
  const [a, b] = hand.map(hi).sort((x, y) => y - x);
  let s = (a + b) / 28;
  if (a === b) s += 0.35 + a / 60;
  if (suit(hand[0]) === suit(hand[1])) s += 0.06;
  if (a - b === 1) s += 0.04;
  return Math.min(1, s);
}

function postflopStrength(hand, board) {
  const mine = bestHand([...hand, ...board]);
  const table = board.length >= 5 ? bestHand(board) : [score5Partial(board)];
  const cat = mine[0];
  if (cat > table[0]) {
    if (cat >= 3) return 0.92;
    if (cat === 2) return 0.8;
    // A pair using one of our cards: better when it is a high pair.
    return 0.45 + Math.min(0.25, (mine[1] - 2) / 48);
  }
  return 0.15 + Math.max(...hand.map(hi)) / 100;
}

function score5Partial(board) {
  const counts = new Map();
  for (const c of board) counts.set(hi(c), (counts.get(hi(c)) || 0) + 1);
  const m = Math.max(...counts.values());
  if (m >= 3) return 3;
  if (m === 2) return [...counts.values()].filter((v) => v === 2).length >= 2 ? 2 : 1;
  return 0;
}

function botDecide(state, p, rand = Math.random) {
  const toCall = state.currentBet - p.bet;
  const pot = state.players.reduce((s, q) => s + q.total, 0);
  let strength = state.street === 'preflop' ? preflopStrength(p.hand) : postflopStrength(p.hand, state.board);
  if (rand() < 0.08) strength = Math.max(strength, 0.8); // occasional bluff
  const raiseTo = (frac) => {
    const target = state.currentBet + Math.max(state.minRaise, Math.round((pot * frac) / 10) * 10);
    return { type: 'raise', amount: Math.min(target, p.bet + p.chips) };
  };
  if (strength > 0.75) {
    if (rand() < 0.6 && p.chips > toCall) return raiseTo(0.6);
    return toCall ? { type: 'call' } : { type: 'check' };
  }
  if (strength > 0.42) {
    if (!toCall) return rand() < 0.15 ? raiseTo(0.4) : { type: 'check' };
    if (toCall <= pot * 0.5 || toCall <= p.chips * 0.15) return { type: 'call' };
    return { type: 'fold' };
  }
  if (!toCall) return { type: 'check' };
  if (toCall <= state.bb && rand() < 0.5) return { type: 'call' };
  return { type: 'fold' };
}

module.exports = {
  id: 'poker',
  name: "Texas Hold'em",
  description: 'No-limit poker. Two cards each, five on the table. Last player with chips wins.',
  mode: 'versus',
  minPlayers: 2,
  maxPlayers: 8,
  bestHand,
  compare,
  HAND_NAMES,

  setup(players, { deck } = {}) {
    const state = {
      players: players.map(({ id, name, bot }) => ({
        id, name, bot: Boolean(bot), chips: START_CHIPS, hand: [], bet: 0, total: 0,
        folded: false, allIn: false, acted: false, out: false,
      })),
      deck: [],
      board: [],
      dealer: -1,
      handNo: 0,
      street: 'preflop',
      phase: 'hand',
      turn: -1,
      currentBet: 0,
      minRaise: SMALL_BLIND * 2,
      bb: SMALL_BLIND * 2,
      log: [],
      result: null,
    };
    startHand(state);
    if (deck) {
      // Tests can fix the cards: re-deal from the given deck (top of deck = end of array).
      state.deck = deck.slice();
      for (const p of state.players) p.hand = [];
      for (let k = 0; k < 2; k++) for (const p of state.players) if (!p.out) p.hand.push(state.deck.pop());
    }
    return state;
  },

  action(prev, playerId, action = {}) {
    const state = structuredClone(prev);
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { error: 'You are watching this game.' };
    const p = state.players[idx];

    if (action.type === 'next') {
      if (state.phase !== 'between') return { error: 'The hand is still going.' };
      startHand(state);
      return { state };
    }
    if (state.phase !== 'hand') return { error: 'Wait for the next hand.' };
    if (idx !== state.turn) return { error: 'Not your turn.' };

    const toCall = state.currentBet - p.bet;
    switch (action.type) {
      case 'fold':
        p.folded = true;
        log(state, `${p.name} folds.`);
        break;
      case 'check':
        if (toCall > 0) return { error: `You need to call ${toCall} or fold.` };
        log(state, `${p.name} checks.`);
        break;
      case 'call':
        if (toCall <= 0) return { error: 'Nothing to call. Check instead.' };
        putIn(p, toCall);
        log(state, `${p.name} ${p.allIn ? 'calls all in' : `calls ${toCall}`}.`);
        break;
      case 'raise':
      case 'allin': {
        const max = p.bet + p.chips;
        const to = action.type === 'allin' ? max : Number(action.amount);
        if (!Number.isInteger(to)) return { error: 'Enter an amount.' };
        if (to > max) return { error: `You only have ${p.chips} chips.` };
        if (to <= state.currentBet) {
          if (to === max) { // all in for less than a call
            putIn(p, to - p.bet);
            log(state, `${p.name} calls all in.`);
            break;
          }
          return { error: `Raise to more than ${state.currentBet}.` };
        }
        const minTo = state.currentBet + state.minRaise;
        if (to < minTo && to !== max) return { error: `The smallest raise is to ${minTo}.` };
        if (to - state.currentBet >= state.minRaise) state.minRaise = to - state.currentBet;
        state.currentBet = to;
        putIn(p, to - p.bet);
        for (const q of state.players) if (q !== p) q.acted = false;
        log(state, `${p.name} ${p.allIn ? 'goes all in' : 'raises'} to ${to}.`);
        break;
      }
      default:
        return { error: 'Unknown move.' };
    }
    p.acted = true;

    if (state.players.filter(live).length === 1) {
      endByFold(state);
    } else if (roundDone(state)) {
      nextStreet(state);
    } else {
      state.turn = nextIdx(state, idx, canAct);
    }
    return { state };
  },

  // Everyone sees only their own cards, plus hands shown at showdown.
  view(state, playerId) {
    const { deck, ...rest } = state;
    const shown = (state.phase === 'between' && state.result && state.result.shown) || {};
    return {
      ...rest,
      players: state.players.map((p) => ({
        ...p,
        hand: p.id === playerId || shown[p.id] || state.phase === 'over' ? p.hand : p.hand.map(() => '??'),
      })),
    };
  },

  isOver(state) {
    if (state.phase !== 'over') return null;
    const w = state.players.find((p) => p.chips > 0);
    return w ? { winners: [w.id], message: `${w.name} wins with all ${w.chips} chips!` } : { winners: [], message: 'Game over.' };
  },

  bot(state, botId, rand) {
    const idx = state.players.findIndex((p) => p.id === botId);
    if (idx === -1) return null;
    // If every person at the table is out of chips, the first bot deals the next hand.
    if (state.phase === 'between') {
      const humansIn = state.players.some((p) => !p.bot && !p.out && p.chips > 0);
      const firstBot = state.players.findIndex((p) => p.bot);
      return !humansIn && firstBot === idx ? { type: 'next' } : null;
    }
    if (state.phase !== 'hand' || state.turn !== idx) return null;
    return botDecide(state, state.players[idx], rand);
  },
};
