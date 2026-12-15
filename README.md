# Game Hub

A website for playing games with someone on another network. Create a room, send the link,
and play together or against each other.

It has rooms with shareable links, a lobby, a player list, chat, and a game picker.
Games plug in one at a time (see "Adding a game").

## Games

| Game | Players | Type |
| --- | --- | --- |
| Connect Four | 2 | Versus. Red goes first; on a rematch the other player starts. Click a column or press 1-7. |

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
};
```

Then add `require('./<id>')` to the list in `server/games/index.js`.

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
