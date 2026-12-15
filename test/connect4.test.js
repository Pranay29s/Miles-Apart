const test = require('node:test');
const assert = require('node:assert');
const connect4 = require('../server/games/connect4');

const players = [{ id: 'a', name: 'Ann' }, { id: 'b', name: 'Ben' }];

function play(moves) {
  let state = connect4.setup(players);
  for (const [pid, col] of moves) {
    const res = connect4.action(state, pid, { col });
    assert.ok(!res.error, res.error);
    state = res.state;
  }
  return state;
}

test('red goes first and turns alternate', () => {
  const state = play([['a', 0]]);
  assert.strictEqual(state.board[0][0], 1);
  assert.strictEqual(state.turn, 1);
});

test('rejects moves out of turn and bad columns', () => {
  const state = connect4.setup(players);
  assert.ok(connect4.action(state, 'b', { col: 0 }).error);
  assert.ok(connect4.action(state, 'a', { col: 7 }).error);
  assert.ok(connect4.action(state, 'x', { col: 0 }).error);
});

test('four in a row vertically wins', () => {
  const state = play([['a', 0], ['b', 1], ['a', 0], ['b', 1], ['a', 0], ['b', 1], ['a', 0]]);
  assert.strictEqual(state.winner, 0);
  assert.deepStrictEqual(connect4.isOver(state).winners, ['a']);
});

test('a full column is rejected', () => {
  const moves = [];
  for (let i = 0; i < 6; i++) moves.push([i % 2 ? 'b' : 'a', 3]);
  const state = play(moves);
  assert.ok(connect4.action(state, 'a', { col: 3 }).error);
});
