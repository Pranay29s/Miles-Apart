const COLS = 7;
const ROWS = 6;
const COLORS = ['red', 'yellow'];
const LABELS = ['Red', 'Yellow'];

export function mount(root, { me, send }) {
  root.classList.add('c4');
  const status = document.createElement('div');
  status.className = 'c4-status';
  const players = document.createElement('div');
  players.className = 'c4-players';
  const board = document.createElement('div');
  board.className = 'c4-board';
  root.append(players, status, board);

  let state = null;
  let lastKey = null;
  let busy = false;
  const cells = []; // cells[col][row]

  for (let c = 0; c < COLS; c++) {
    const col = document.createElement('button');
    col.className = 'c4-col';
    col.setAttribute('aria-label', `Drop in column ${c + 1}`);
    cells[c] = [];
    for (let r = ROWS - 1; r >= 0; r--) {
      const cell = document.createElement('div');
      cell.className = 'c4-cell';
      cell.append(document.createElement('span'));
      cells[c][r] = cell;
      col.append(cell);
    }
    col.addEventListener('click', () => drop(c));
    board.append(col);
  }

  const myIndex = () => (state ? state.players.findIndex((p) => p.id === me) : -1);
  const over = () => state && (state.winner !== null || state.draw);
  const myTurn = () => state && !over() && state.turn === myIndex();

  async function drop(c) {
    if (!myTurn() || busy || state.board[c][ROWS - 1] !== 0) return;
    busy = true;
    await send({ col: c });
    busy = false;
  }

  function onKey(e) {
    const n = Number(e.key);
    if (n >= 1 && n <= COLS && !e.target.closest('input, textarea')) drop(n - 1);
  }
  document.addEventListener('keydown', onKey);

  return {
    update(next) {
      state = next;
      const mine = myIndex();
      const key = state.lastMove ? `${state.lastMove}:${state.board.flat().filter(Boolean).length}` : null;
      const wins = new Set((state.winCells || []).map(([c, r]) => `${c},${r}`));

      for (let c = 0; c < COLS; c++) {
        for (let r = 0; r < ROWS; r++) {
          const v = state.board[c][r];
          const cell = cells[c][r];
          cell.className = 'c4-cell' + (v ? ` ${COLORS[v - 1]}` : '') + (wins.has(`${c},${r}`) ? ' win' : '');
          if (key && key !== lastKey && state.lastMove[0] === c && state.lastMove[1] === r) {
            cell.style.setProperty('--fall', ROWS - r);
            cell.classList.add('drop');
          }
        }
      }
      lastKey = key;

      players.replaceChildren(...state.players.map((p, i) => {
        const tag = document.createElement('span');
        tag.className = `c4-player ${COLORS[i]}${!over() && state.turn === i ? ' active' : ''}`;
        tag.textContent = `${p.name}${p.id === me ? ' (you)' : ''}`;
        return tag;
      }));

      board.classList.toggle('playable', myTurn());
      board.classList.toggle(`turn-${COLORS[state.turn]}`, true);
      board.classList.toggle(`turn-${COLORS[1 - state.turn]}`, false);

      if (over()) status.textContent = '';
      else if (mine === -1) status.textContent = `${state.players[state.turn].name} is thinking…`;
      else if (myTurn()) status.textContent = `Your turn. You're ${LABELS[mine]}. Click a column or press 1–7.`;
      else status.textContent = `Waiting for ${state.players[state.turn].name}…`;
    },
    destroy() {
      document.removeEventListener('keydown', onKey);
      root.classList.remove('c4');
    },
  };
}
