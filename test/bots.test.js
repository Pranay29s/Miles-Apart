// Bots play whole games against each other: every move they choose must be legal and every game must finish.
const test = require('node:test');
const assert = require('node:assert');
const games = require('../server/games');

function playOut(mod, n) {
  const players = Array.from({ length: n }, (_, i) => ({ id: `bot${i}`, name: `Bot ${i}`, bot: true }));
  let state = mod.setup(players);
  for (let step = 0; step < 20000; step++) {
    const result = mod.isOver && mod.isOver(state);
    if (result) return { state, result };
    let moved = false;
    for (const p of players) {
      const action = mod.bot(mod.view ? mod.view(state, p.id) : state, p.id);
      if (!action) continue;
      const out = mod.action(state, p.id, action);
      assert.ok(!out.error, `${mod.id}: ${p.name} tried ${JSON.stringify(action)}: ${out.error}`);
      state = out.state;
      moved = true;
      break;
    }
    // Poker waits for a person to deal the next hand.
    if (!moved) state = mod.action(state, players[0].id, { type: 'next' }).state;
  }
  throw new Error(`${mod.id} did not finish`);
}

for (const [id, n] of [['connect4', 2], ['blackjack', 4], ['poker', 2], ['poker', 5], ['rummy', 2], ['rummy', 4], ['rummy10', 2], ['rummy10', 4], ['rummy10', 6]]) {
  test(`bots can finish a game of ${id} with ${n} players`, () => {
    const mod = games.get(id);
    const { state, result } = playOut(mod, n);
    assert.ok(result.message);
    if (id === 'poker') assert.strictEqual(state.players.reduce((t, p) => t + p.chips, 0), 1000 * n);
  });
}

test('every game supports bots', () => {
  for (const g of games.list()) assert.ok(g.bots, `${g.id} has no bot`);
});
