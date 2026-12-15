const COLS = 7;
const ROWS = 6;
const DIRS = [[1, 0], [0, 1], [1, 1], [1, -1]];

// board[col][row], row 0 is the bottom. Cells hold 0 (empty), 1 or 2.
function findWin(board, col, row) {
  const who = board[col][row];
  for (const [dc, dr] of DIRS) {
    const cells = [[col, row]];
    for (const sign of [1, -1]) {
      let c = col + dc * sign;
      let r = row + dr * sign;
      while (c >= 0 && c < COLS && r >= 0 && r < ROWS && board[c][r] === who) {
        cells.push([c, r]);
        c += dc * sign;
        r += dr * sign;
      }
    }
    if (cells.length >= 4) return cells;
  }
  return null;
}

module.exports = {
  id: 'connect4',
  name: 'Connect Four',
  description: 'Drop discs and line up four in a row before your opponent does.',
  mode: 'versus',
  minPlayers: 2,
  maxPlayers: 2,

  setup(players) {
    return {
      players: players.slice(0, 2), // players[0] is red (1) and goes first, players[1] is yellow (2)
      board: Array.from({ length: COLS }, () => Array(ROWS).fill(0)),
      turn: 0,
      lastMove: null,
      winner: null, // index into players
      winCells: null,
      draw: false,
    };
  },

  action(state, playerId, { col } = {}) {
    const idx = state.players.findIndex((p) => p.id === playerId);
    if (idx === -1) return { error: 'You are watching this game.' };
    if (idx !== state.turn) return { error: 'Not your turn.' };
    if (!Number.isInteger(col) || col < 0 || col >= COLS) return { error: 'Pick a column.' };
    const row = state.board[col].indexOf(0);
    if (row === -1) return { error: 'That column is full.' };

    const board = state.board.map((c) => c.slice());
    board[col][row] = idx + 1;
    const winCells = findWin(board, col, row);
    const draw = !winCells && board.every((c) => c[ROWS - 1] !== 0);
    return {
      state: {
        ...state,
        board,
        lastMove: [col, row],
        turn: winCells || draw ? state.turn : 1 - state.turn,
        winner: winCells ? idx : null,
        winCells,
        draw,
      },
    };
  },

  isOver(state) {
    if (state.winner !== null) {
      const w = state.players[state.winner];
      return { winners: [w.id], message: `${w.name} wins!` };
    }
    if (state.draw) return { winners: [], message: "It's a draw. The board is full." };
    return null;
  },
};
