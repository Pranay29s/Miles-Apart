const test = require('node:test');
const assert = require('node:assert');
const r = require('../server/games/rummy10');

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];

test('sets and runs', () => {
  assert.strictEqual(r.checkMeld(['7S', '7H', '7D']).kind, 'set');
  assert.strictEqual(r.checkMeld(['5H', '3H', '4H']).kind, 'run');
  assert.deepStrictEqual(r.checkMeld(['AS', 'KS', 'QS']).cards, ['QS', 'KS', 'AS']);
  assert.ok(r.checkMeld(['AS', '2S', '3S']));
  assert.strictEqual(r.checkMeld(['KS', 'AS', '2S']), null);
  assert.strictEqual(r.checkMeld(['5H', '6H', '8H']), null);
  assert.strictEqual(r.checkMeld(['5H', '6S', '7H']), null);
});

test('hand sizes depend on the number of players', () => {
  assert.strictEqual(r.setup(players).players[0].hand.length, 10);
  assert.strictEqual(r.setup([...players, { id: 'c', name: 'C' }]).players[0].hand.length, 7);
});

test('draw, meld, lay off and discard, then going out wins', () => {
  let s = r.setup(players);
  s.players[0].hand = ['7S', '7H', '7D', '2C', '3C', '4C', 'KD', '9S', 'TS', 'JH'];
  s.players[1].hand = ['AS', 'AH', 'QD'];
  s.discard = ['7C'];
  const act = (pid, a) => { const out = r.action(s, pid, a); assert.ok(!out.error, out.error); s = out.state; };
  act('a', { type: 'draw', from: 'discard' });
  assert.ok(r.action(s, 'a', { type: 'discard', card: '7C' }).error, 'cannot throw back the taken card');
  assert.ok(r.action(s, 'a', { type: 'meld', cards: ['2C', '3C', 'KD'] }).error);
  act('a', { type: 'meld', cards: ['7S', '7H', '7D'] });
  act('a', { type: 'meld', cards: ['2C', '3C', '4C'] });
  act('a', { type: 'layoff', card: '7C', meld: s.melds[0].id });
  assert.strictEqual(s.melds[0].cards.length, 4);
  act('a', { type: 'discard', card: 'KD' });
  assert.strictEqual(s.turn, 1);
  act('b', { type: 'draw', from: 'stock' });
  s.players[1].hand = ['5C'];
  act('b', { type: 'layoff', card: '5C', meld: s.melds[1].id });
  assert.strictEqual(s.phase, 'over');
  assert.deepStrictEqual(r.isOver(s).winners, ['b']);
  assert.strictEqual(s.scores.b, 29); // 9S + TS + JH left in Ann's hand
});

test('other hands and the deck are hidden', () => {
  const v = r.view(r.setup(players), 'a');
  assert.strictEqual(v.stock, undefined);
  assert.strictEqual(v.players[1].hand, undefined);
  assert.strictEqual(v.players[1].count, 10);
});
