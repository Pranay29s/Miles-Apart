const test = require('node:test');
const assert = require('node:assert');
const poker = require('../server/games/poker');

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }, { id: 'c', name: 'Cat' }];
const name = (cards) => poker.HAND_NAMES[poker.bestHand(cards)[0]];

function act(state, pid, a) {
  const res = poker.action(state, pid, a);
  assert.ok(!res.error, res.error);
  return res.state;
}
const chips = (s) => s.players.reduce((t, p) => t + p.chips + p.total * (s.phase === 'hand' ? 1 : 0), 0);

test('hand ranking', () => {
  assert.strictEqual(name(['AS', 'KS', 'QS', 'JS', 'TS', '2D', '3C']), 'Straight flush');
  assert.strictEqual(name(['AS', '2D', '3C', '4H', '5S', 'KD', 'KC']), 'Straight');
  assert.strictEqual(name(['AS', 'AD', 'AC', 'KH', 'KS', '2D', '3C']), 'Full house');
  assert.strictEqual(name(['2S', '7S', '9S', 'JS', 'KS', 'AD', 'AC']), 'Flush');
  assert.ok(poker.compare(poker.bestHand(['AS', 'AD', 'KC', 'QH', 'JS']), poker.bestHand(['AS', 'AD', 'KC', 'QH', 'TS'])) > 0);
});

test('blinds are posted and the player after the big blind acts first', () => {
  const s = poker.setup(players);
  // dealer = Ann (0), small blind Ben, big blind Cat, Ann to act
  assert.strictEqual(s.dealer, 0);
  assert.strictEqual(s.players[1].bet, 10);
  assert.strictEqual(s.players[2].bet, 20);
  assert.strictEqual(s.turn, 0);
  const v = poker.view(s, 'a');
  assert.notStrictEqual(v.players[0].hand[0], '??');
  assert.strictEqual(v.players[1].hand[0], '??');
});

test('everyone folding to a raise ends the hand', () => {
  let s = poker.setup(players);
  s = act(s, 'a', { type: 'raise', amount: 60 });
  assert.ok(poker.action(s, 'b', { type: 'check' }).error, 'cannot check facing a raise');
  s = act(s, 'b', { type: 'fold' });
  s = act(s, 'c', { type: 'fold' });
  assert.strictEqual(s.phase, 'between');
  assert.strictEqual(s.players[0].chips, 1030);
  assert.strictEqual(chips(s), 3000);
});

test('calls and checks move through every street to a showdown', () => {
  let s = poker.setup(players);
  s = act(s, 'a', { type: 'call' });
  s = act(s, 'b', { type: 'call' });
  s = act(s, 'c', { type: 'check' });
  assert.strictEqual(s.street, 'flop');
  assert.strictEqual(s.board.length, 3);
  for (const street of ['turn', 'river', 'showdown']) {
    s = act(s, 'b', { type: 'check' });
    s = act(s, 'c', { type: 'check' });
    s = act(s, 'a', { type: 'check' });
    assert.strictEqual(s.street, street);
  }
  assert.strictEqual(s.phase, 'between');
  assert.strictEqual(chips(s), 3000);
  s = act(s, 'b', { type: 'next' });
  assert.strictEqual(s.handNo, 2);
  assert.strictEqual(s.dealer, 1);
});

test('all in with side pots keeps the chip count', () => {
  let s = poker.setup(players);
  s.players[0].chips = 100; // Ann is short
  s = act(s, 'a', { type: 'allin' });
  s = act(s, 'b', { type: 'raise', amount: 400 });
  s = act(s, 'c', { type: 'call' });
  // board runs out between b and c
  while (s.phase === 'hand') s = act(s, s.players[s.turn].id, { type: 'check' });
  const total = s.players.reduce((t, p) => t + p.chips, 0);
  assert.strictEqual(total, 100 + 990 + 980 + 10 + 20);
});

test('raises below the minimum are rejected', () => {
  const s = poker.setup(players);
  assert.ok(poker.action(s, 'a', { type: 'raise', amount: 30 }).error);
  assert.ok(poker.action(s, 'a', { type: 'raise', amount: 5000 }).error);
});
