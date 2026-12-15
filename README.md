# Game Hub

A website for playing games with someone on another network. Create a room, send the link,
and play together or against each other.

It has rooms with shareable links, a lobby, a player list, chat, and a game picker.
Games plug in one at a time (see "Adding a game").

## Games

| Game | Players | Type |
| --- | --- | --- |
| Connect Four | 2 | Versus. Red goes first; on a rematch the other player starts. Click a column or press 1-7. |
| Blackjack | 1-7 | Against a bot dealer. 1000 chips each, 10 rounds, most chips wins. Hit, stand or double down; blackjack pays 3 to 2; dealer stands on 17. |
| Texas Hold'em | 2-8 | No-limit poker with side pots. 1000 chips each, blinds 10/20 doubling every 10 hands. Last player with chips wins. |
| Rummy (13 cards) | 2-6 | 13-card Rummy with two decks, printed jokers and a random wild rank. Needs two sequences, one of them pure, to declare. Your hand is grouped for you automatically. |
| Rummy (10 cards) | 2-6 | Classic Rummy with one deck: 10 cards each for 2 players, 7 for 3-4, 6 for 5-6. Lay down sets and runs, add cards to any meld on the table, first to empty their hand wins the points left in other hands. |

### Bots

The host can press **Add bot** in the player list to fill seats with computer players (up to 8 people
and bots in a room). Bots play any game, take the same turns as people, and see only what a person in
their seat would see. Remove a bot with the × next to its name (once the current game is over).

## Run it on your computer

Needs Node.js 18 or newer.

```bash
npm install
npm start
```

Open http://localhost:3000. This only works for people on your own computer or Wi-Fi.
To play with someone elsewhere, put it online (next section).

## Put it online

The live site runs on AWS EC2 with Docker, and GitHub Actions tests and deploys every push to
`main`. See [DEPLOY.md](DEPLOY.md) for how it works and the one-time setup.

To run the production container locally: `docker build -t game-hub . && docker run -p 3000:3000 game-hub`.

Run the tests with `npm test`.

## How it works

- `server.js` serves the pages and the API, and starts Socket.IO.
- `server/rooms.js` holds rooms in memory: players, host, chat, and the running game.
  The first person in a room is the host and picks the game. If the host leaves, the next
  connected player becomes host. Refreshing the page keeps your seat (your player id is
  saved in the browser per room). Empty rooms are removed after an hour.
- The server is the referee: every move goes to the server, which checks it and sends each
  player the state they are allowed to see. Nobody can cheat by editing their page.

## Adding a game

Each game is two files with the same id.

**`server/games/<id>.js`**: the rules.

```js
module.exports = {
  id: 'tictactoe',
  name: 'Tic-Tac-Toe',
  description: 'Three in a row wins.',
  mode: 'versus',            // or 'coop'
  minPlayers: 2,
  maxPlayers: 2,
  setup(players) { /* players: [{ id, name }] */ return { /* initial state */ }; },
  action(state, playerId, action) {
    // return { state: newState } or { error: 'Not your turn' }
  },
  view(state, playerId) { return state; },   // optional: hide secret info per player
  isOver(state) { return null; },            // optional: { winners: [...], message: 'X wins!' }
  bot(view, botId) { return null; },         // optional: the move a bot makes now (lets bots play)
};
```

Then add `require('./<id>')` to the list in `server/games/index.js`. Card games can use the deck
helpers in `server/games/cards.js` on the server and `public/js/cards.js` to draw cards.

**`public/js/games/<id>.js`**: the screen.

```js
export function mount(root, { me, players, send }) {
  // build the UI inside root; call send(action) when the player does something
  return {
    update(state, result) { /* redraw from the state the server sent */ },
    destroy() { /* clean up timers or listeners */ },
  };
}
```
