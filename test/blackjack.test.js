const test = require('node:test');
const assert = require('node:assert');
const bj = require('../server/games/blackjack');

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];

// Cards are drawn from the end of the deck. Deal order: a, b, dealer, a, b, dealer, then hits.
function withDeck(state, drawOrder) {
  state.deck = [...Array(30).fill('2C'), ...drawOrder.slice().reverse()];
  return state;
}

function act(state, pid, a) {
  const res = bj.action(state, pid, a);
  assert.ok(!res.error, res.error);
  return res.state;
}

test('hand totals count aces as 1 or 11', () => {
  assert.deepStrictEqual(bj.handTotal(['AS', 'KD']), { total: 21, soft: true });
  assert.strictEqual(bj.handTotal(['AS', 'AD', '9C']).total, 21);
  assert.strictEqual(bj.handTotal(['KS', 'QD', '5C']).total, 25);
});

test('cards are dealt once everyone has bet, and the dealer hole card is hidden', () => {
  let s = withDeck(bj.setup(players), ['TS', '9S', '7D', '8S', '9H', 'TD']);
  s = act(s, 'a', { type: 'bet', amount: 100 });
  assert.strictEqual(s.phase, 'betting');
  s = act(s, 'b', { type: 'bet', amount: 50 });
  assert.strictEqual(s.phase, 'playing');
  assert.deepStrictEqual(bj.view(s, 'a').dealer, ['7D', '??']);
  assert.strictEqual(bj.view(s, 'a').deck, undefined);
});

test('stand, bust and the dealer drawing to 17 settle correctly', () => {
  // a: T 8 = 18, b: 9 9 then hits T = bust, dealer: 7 T = 17 stands
  let s = withDeck(bj.setup(players), ['TS', '9S', '7D', '8S', '9H', 'TD', 'TC']);
  s = act(s, 'a', { type: 'bet', amount: 100 });
  s = act(s, 'b', { type: 'bet', amount: 50 });
  assert.ok(bj.action(s, 'b', { type: 'hit' }).error, 'b must wait for a');
  s = act(s, 'a', { type: 'stand' });
  s = act(s, 'b', { type: 'hit' });
  assert.strictEqual(s.phase, 'betting');
  assert.strictEqual(s.round, 2);
  assert.strictEqual(s.players[0].chips, 1100);
  assert.strictEqual(s.players[1].chips, 950);
});

test('blackjack pays 3 to 2', () => {
  let s = withDeck(bj.setup([players[0]]), ['AS', '9D', 'KS', '8D']);
  s = act(s, 'a', { type: 'bet', amount: 100 });
  assert.strictEqual(s.players[0].chips, 1150);
  assert.strictEqual(s.players[0].result, 'Blackjack!');
});

test('bets must be within your chips', () => {
  const s = bj.setup(players);
  assert.ok(bj.action(s, 'a', { type: 'bet', amount: 5000 }).error);
  assert.ok(bj.action(s, 'a', { type: 'bet', amount: 0 }).error);
  assert.ok(bj.action(s, 'x', { type: 'bet', amount: 50 }).error);
});
