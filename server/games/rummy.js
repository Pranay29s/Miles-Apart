// 13-card Rummy (the Indian style). Two decks plus two printed jokers, and one rank is picked
// at random as the wild joker. On your turn draw a card (from the deck or the discard pile),
// then discard one. To win, group all 13 cards into sequences and sets and declare:
//   - a sequence is 3+ cards of one suit in order (A-2-3 and Q-K-A both count, no wrapping)
//   - a set is 3 or 4 cards of the same rank in different suits
//   - you need at least two sequences, and at least one of them must be "pure" (no jokers)
// Jokers stand in for any card. When someone declares, everyone else scores the points of their
// ungrouped cards (A, K, Q, J, 10 are 10 points, jokers 0, at most 80). Lowest score is best.
const { newDeck, shuffle, rank, suit, rankNum, isPrintedJoker, removeCard, cardName } = require('./cards');

const HAND_SIZE = 13;
const MAX_POINTS = 80;
const MAX_TURNS = 300; // safety net: if nobody declares, lowest points wins
const SEARCH_BUDGET = 20000;

const isJoker = (card, wild) => isPrintedJoker(card) || rank(card) === wild;
const points = (card, wild) => (isJoker(card, wild) ? 0 : Math.min(10, rankNum(card) === 1 ? 10 : rankNum(card)));
const SUIT_ORDER = 'SHCD';
const bySuitRank = (a, b) => SUIT_ORDER.indexOf(suit(a)) - SUIT_ORDER.indexOf(suit(b)) || rankNum(a) - rankNum(b);

// Find the best way to group `cards`. Returns
//   { valid, score, melds: [{ kind: 'seq'|'set', pure, cards }], dead: [cards] }
// valid = every card is grouped and the sequence rules are met. score = points that would count
// against you right now (all cards if no pure sequence; only sequences count as grouped if you
// do not yet have two sequences).
function analyze(cards, wild, budget = SEARCH_BUDGET) {
  const jokers = cards.filter((c) => isJoker(c, wild));
  const normals = cards.filter((c) => !isJoker(c, wild)).sort(bySuitRank);
  const totalPts = normals.reduce((s, c) => s + points(c, wild), 0);
  let best = null;
  let nodes = 0;

  const better = (a, b) => {
    if (!b) return true;
    if (a.valid !== b.valid) return a.valid;
    if (a.score !== b.score) return a.score < b.score;
    return a.dead.length < b.dead.length;
  };

  function leaf(melds, dead, jLeft) {
    melds = melds.map((m) => ({ ...m, cards: m.cards.slice() }));
    dead = dead.slice();
    if (jLeft > 0) {
      const spare = jokers.slice(jokers.length - jLeft);
      let target = melds.find((m) => m.kind === 'seq' && !m.pure)
        || melds.find((m) => m.kind === 'set' && m.cards.length + jLeft <= 4);
      if (!target && melds.filter((m) => m.kind === 'seq' && m.pure).length >= 2) {
        target = melds.find((m) => m.kind === 'seq' && m.pure);
        target.pure = false;
      }
      if (target) target.cards.push(...spare);
      else if (jLeft >= 3) melds.push({ kind: 'set', pure: false, cards: spare });
      else dead.push(...spare);
    }
    const seqs = melds.filter((m) => m.kind === 'seq');
    const pure = seqs.filter((m) => m.pure).length;
    let score;
    if (pure === 0) score = totalPts;
    else if (seqs.length < 2) score = totalPts - seqs.reduce((s, m) => s + m.cards.reduce((t, c) => t + points(c, wild), 0), 0);
    else score = dead.reduce((s, c) => s + points(c, wild), 0);
    const result = { valid: dead.length === 0 && pure >= 1 && seqs.length >= 2, score, melds, dead };
    if (better(result, best)) best = result;
  }

  function rec(rem, j, melds, dead) {
    if (++nodes > budget || (best && best.valid)) return;
    if (!rem.length) return leaf(melds, dead, j);
    const c = rem[0];
    const rest = rem.slice(1);
    const usedJ = jokers.length - j;
    const takeJokers = (n) => jokers.slice(usedJ, usedJ + n);

    // Sequences with c as the lowest card (or, for an ace, as the top: Q-K-A).
    const s = suit(c);
    const startRanks = rankNum(c) === 1 ? [1, 'high'] : [rankNum(c)];
    for (const start of startRanks) {
      let seq = [c];
      let left = rest;
      let jl = j;
      let pureSeq = true;
      const step = start === 'high' ? -1 : 1;
      let r = start === 'high' ? 14 : start;
      for (let len = 2; len <= 13; len++) {
        r += step;
        const want = r === 14 || r === 1 ? 'A' : r >= 2 && r <= 13 ? '23456789TJQK'[r - 2] : null;
        const real = want && left.find((x) => rank(x) === want && suit(x) === s);
        if (real) {
          seq = [...seq, real];
          left = removeCard(left, real);
        } else if (jl > 0) {
          seq = [...seq, jokers[usedJ + (j - jl)]];
          jl -= 1;
          pureSeq = false;
        } else break;
        if (len >= 3) {
          const ordered = step === -1 ? seq.slice().reverse() : seq;
          rec(left, jl, [...melds, { kind: 'seq', pure: pureSeq, cards: ordered }], dead);
        }
      }
    }

    // Sets: same rank, different suits.
    const bySuit = new Map();
    for (const x of rest) if (rank(x) === rank(c) && suit(x) !== s && !bySuit.has(suit(x))) bySuit.set(suit(x), x);
    const others = [...bySuit.values()];
    for (let mask = 0; mask < 1 << others.length; mask++) {
      const pick = others.filter((_, i) => mask & (1 << i));
      const k = 1 + pick.length;
      for (let use = Math.max(0, 3 - k); use <= Math.min(j, 4 - k); use++) {
        let left = rest;
        for (const x of pick) left = removeCard(left, x);
        rec(left, j - use, [...melds, { kind: 'set', pure: use === 0, cards: [c, ...pick, ...takeJokers(use)] }], dead);
      }
    }

    // Leave c ungrouped.
    rec(rest, j, melds, [...dead, c]);
  }

  rec(normals, jokers.length, [], []);
  return best;
}

function score(hand, wild) {
  return Math.min(MAX_POINTS, analyze(hand, wild).score);
}

function finish(state, winnerIdx, message) {
  state.phase = 'over';
  state.turn = -1;
  state.scores = {};
  state.groups = {};
  for (const [i, p] of state.players.entries()) {
    const a = analyze(p.hand, state.wild);
    state.groups[p.id] = { melds: a.melds, dead: a.dead };
    state.scores[p.id] = i === winnerIdx ? 0 : Math.min(MAX_POINTS, a.score);
  }
  state.winner = winnerIdx;
  state.message = message;
}

function drawFromStock(state) {
  if (!state.stock.length) {
    const top = state.discard.pop();
    state.stock = shuffle(state.discard);
    state.discard = [top];
  }
  return state.stock.pop();
}

function log(state, text) {
  state.log.push(text);
  if (state.log.length > 6) state.log.shift();
}

function distinct(cards) {
  return [...new Set(cards)];
}

module.exports = {
  id: 'rummy',
  name: 'Rummy (13 cards)',
  description: '13-card Rummy with jokers. Group your cards into sequences and sets, then declare.',
  mode: 'versus',
  minPlayers: 2,
  maxPlayers: 6,
  analyze,
  isJoker,

  setup(players, { deck } = {}) {
    const cards = deck ? deck.slice() : shuffle(newDeck({ decks: 2, jokers: 2 }));
    const cut = cards.pop();
    const wild = isPrintedJoker(cut) ? 'A' : rank(cut);
    const ps = players.map(({ id, name, bot }) => ({ id, name, bot: Boolean(bot), hand: [] }));
    for (let k = 0; k < HAND_SIZE; k++) for (const p of ps) p.hand.push(cards.pop());
    return {
      players: ps,
      stock: cards,
      discard: [cards.pop()],
      cut,
      wild,
      turn: 0,
      drawn: false,
      turns: 0,
      phase: 'play',
      winner: null,
      scores: null,
      groups: null,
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
      if (state.drawn) return { error: 'You already drew. Now discard a card.' };
      if (action.from === 'discard') {
        if (!state.discard.length) return { error: 'The discard pile is empty.' };
        const card = state.discard.pop();
        p.hand.push(card);
        state.lastDrawn = card;
        log(state, `${p.name} took ${cardName(card)} from the discard pile.`);
      } else {
        const card = drawFromStock(state);
        p.hand.push(card);
        state.lastDrawn = card;
        log(state, `${p.name} drew from the deck.`);
      }
      state.drawn = true;
      return { state };
    }

    if (action.type === 'discard' || action.type === 'declare') {
      if (!state.drawn) return { error: 'Draw a card first.' };
      const rest = removeCard(p.hand, action.card);
      if (!rest) return { error: "You don't have that card." };
      if (action.type === 'declare') {
        const a = analyze(rest, state.wild);
        if (!a.valid) {
          const pure = a.melds.some((m) => m.kind === 'seq' && m.pure);
          const seqs = a.melds.filter((m) => m.kind === 'seq').length;
          if (!pure) return { error: 'Not yet: you need a pure sequence (no jokers).' };
          if (seqs < 2) return { error: 'Not yet: you need at least two sequences.' };
          return { error: 'Not yet: some cards are not in a group.' };
        }
        p.hand = rest;
        state.discard.push(action.card);
        finish(state, idx, `${p.name} declared and wins!`);
        return { state };
      }
      p.hand = rest;
      state.discard.push(action.card);
      state.drawn = false;
      state.lastDrawn = null;
      state.turns += 1;
      log(state, `${p.name} discarded ${cardName(action.card)}.`);
      if (state.turns >= MAX_TURNS) {
        const scores = state.players.map((q) => score(q.hand, state.wild));
        const low = scores.indexOf(Math.min(...scores));
        finish(state, low, `Out of turns. ${state.players[low].name} has the fewest points and wins!`);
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
      discardCount: discard.length,
      players: state.players.map((p) => ({
        id: p.id, name: p.name, bot: p.bot, count: p.hand.length,
        hand: p.id === playerId || over ? p.hand : undefined,
      })),
      lastDrawn: me && state.players[state.turn] === me ? state.lastDrawn : null,
    };
    if (me && !over) {
      const a = analyze(me.hand, state.wild);
      v.mine = { melds: a.melds, dead: a.dead, score: Math.min(MAX_POINTS, a.score) };
      if (state.players[state.turn] === me && state.drawn) {
        v.mine.declarable = distinct(me.hand).filter((c) => analyze(removeCard(me.hand, c), state.wild).valid);
      }
    }
    return v;
  },

  isOver(state) {
    if (state.phase !== 'over') return null;
    const w = state.players[state.winner];
    return { winners: [w.id], message: state.message || `${w.name} wins!` };
  },

  bot(state, botId) {
    const idx = state.players.findIndex((p) => p.id === botId);
    if (idx === -1 || state.phase !== 'play' || state.turn !== idx) return null;
    const hand = state.players[idx].hand;
    const wild = state.wild;
    const B = 4000; // smaller search for bots so they stay quick
    const less = (a, b) => {
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i];
      return false;
    };
    // Try discarding each card; keep the one that leaves the best hand.
    const bestDiscard = (cards, keep = null) => {
      let pick = null;
      for (const c of distinct(cards)) {
        if (c === keep && cards.filter((x) => x === c).length === 1) continue;
        const a = analyze(removeCard(cards, c), wild, B);
        const key = [a.valid ? 0 : 1, a.score, isJoker(c, wild) ? 1 : 0, -points(c, wild)];
        if (!pick || less(key, pick.key)) pick = { card: c, key, valid: a.valid, score: a.score };
      }
      return pick;
    };
    if (!state.drawn) {
      const top = state.discardTop;
      if (top) {
        if (isJoker(top, wild)) return { type: 'draw', from: 'discard' };
        const now = analyze(hand, wild, B).score;
        const pick = bestDiscard([...hand, top], top);
        if (pick && (pick.valid || pick.score < now)) return { type: 'draw', from: 'discard' };
      }
      return { type: 'draw', from: 'stock' };
    }
    const pick = bestDiscard(hand);
    return { type: pick.valid ? 'declare' : 'discard', card: pick.card };
  },
};
