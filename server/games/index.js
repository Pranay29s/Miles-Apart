// Game registry. To add a game, create server/games/<id>.js and add it to the list below,
// then create public/js/games/<id>.js for its screen. See README.md, "Adding a game".
//
// A server game module looks like:
// {
//   id: 'tictactoe',              // matches the client file name
//   name: 'Tic-Tac-Toe',
//   description: 'Three in a row wins.',
//   mode: 'versus' | 'coop',
//   minPlayers: 2, maxPlayers: 2,
//   setup(players)              -> initial state (players: [{ id, name }])
//   action(state, playerId, a)  -> { state } or { error: 'message' }
//   view(state, playerId)       -> what this player is allowed to see (optional, defaults to state)
//   isOver(state)               -> falsy, or { winners: [playerId...], message } (optional)
//   bot(view, botId)            -> the action a bot player takes now, or null (optional; needed
//                                  for bots to play this game). It gets the same view a person would.
// }
const modules = [
  require('./connect4'),
  require('./blackjack'),
  require('./poker'),
  require('./rummy'),
  require('./rummy10'),
];

const byId = new Map(modules.map((g) => [g.id, g]));

function list() {
  return modules.map(({ id, name, description, mode, minPlayers, maxPlayers, bot }) => ({
    id, name, description, mode, minPlayers, maxPlayers, bots: typeof bot === 'function',
  }));
}

module.exports = { list, get: (id) => byId.get(id) };
