const test = require('node:test');
const assert = require('node:assert');
const rummy = require('../server/games/rummy');

test('a complete hand is valid', () => {
  const a = rummy.analyze(['AS', '2S', '3S', '5H', '6H', 'X1', '7D', '7C', '7S', 'JD', 'QD', 'KD', '9C'], '9');
  assert.ok(a.valid);
  assert.strictEqual(a.score, 0);
});

test('Q-K-A counts as a sequence', () => {
  const a = rummy.analyze(['QS', 'KS', 'AS', '4H', '5H', '6H', '7D', '7C', '7S', '9D', '9C', '9H', '2C'], '2');
  assert.ok(a.valid);
});

test('a pure sequence is required', () => {
  // Every sequence needs the joker, so nothing counts
  const a = rummy.analyze(['AS', '2S', 'X1', '5H', '6H', 'X2', '7D', '7C', '7S', '9D', '9C', '9H', '4C'], 'K');
  assert.ok(!a.valid);
});

test('two sequences are required', () => {
  const a = rummy.analyze(['AS', '2S', '3S', '7H', '7D', '7C', '9D', '9C', '9H', 'KS', 'KH', 'KD', 'QD'], '4');
  assert.ok(!a.valid);
});

test('sets need different suits', () => {
  const a = rummy.analyze(['7H', '7H', '7D'], '2');
  assert.ok(!a.melds.some((m) => m.kind === 'set'));
});

test('turn order: draw, then discard; the deck and other hands are hidden', () => {
  const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];
  let s = rummy.setup(players);
  assert.strictEqual(s.players[0].hand.length, 13);
  assert.ok(rummy.action(s, 'a', { type: 'discard', card: s.players[0].hand[0] }).error, 'must draw first');
  assert.ok(rummy.action(s, 'b', { type: 'draw', from: 'stock' }).error, 'not b\'s turn');
  s = rummy.action(s, 'a', { type: 'draw', from: 'discard' }).state;
  assert.strictEqual(s.players[0].hand.length, 14);
  s = rummy.action(s, 'a', { type: 'discard', card: s.players[0].hand[0] }).state;
  assert.strictEqual(s.turn, 1);
  const v = rummy.view(s, 'b');
  assert.strictEqual(v.stock, undefined);
  assert.strictEqual(v.players[0].hand, undefined);
  assert.strictEqual(v.players[0].count, 13);
  assert.strictEqual(v.players[1].hand.length, 13);
});

test('declaring an incomplete hand is refused', () => {
  const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];
  let s = rummy.setup(players);
  s.players[0].hand = ['2S', '5H', '9C', 'KD', '3D', '7S', '8H', 'JC', 'QS', '4D', '6C', 'TH', 'AS'];
  s.wild = 'X';
  s = rummy.action(s, 'a', { type: 'draw', from: 'stock' }).state;
  assert.ok(rummy.action(s, 'a', { type: 'declare', card: s.players[0].hand[0] }).error);
});
