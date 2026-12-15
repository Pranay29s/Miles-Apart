import { el } from '../common.js';
import { handEl, cardEl } from '../cards.js';

export function mount(root, { me, send }) {
  root.classList.add('table-game', 'pk');
  const info = el('div', { class: 'tg-status' });
  const board = el('div', { class: 'pk-board' });
  const seats = el('div', { class: 'seats' });
  const controls = el('div', { class: 'tg-controls' });
  const log = el('div', { class: 'tg-log' });
  root.append(info, board, seats, controls, log);

  let state = null;
  let controlsKey = null;

  function renderControls() {
    const idx = state.players.findIndex((p) => p.id === me);
    const p = state.players[idx];
    const key = [state.phase, state.handNo, state.street, state.turn === idx, state.currentBet, p && p.chips].join('|');
    if (key === controlsKey) return;
    controlsKey = key;
    controls.replaceChildren();
    if (state.phase === 'between') {
      controls.append(el('button', { class: 'primary', onclick: () => send({ type: 'next' }) }, 'Deal next hand'));
      return;
    }
    if (!p || state.phase !== 'hand' || state.turn !== idx) return;
    const toCall = state.currentBet - p.bet;
    const max = p.bet + p.chips;
    const minTo = Math.min(max, state.currentBet + state.minRaise);
    const pot = state.players.reduce((s, q) => s + q.total, 0);
    const input = el('input', { type: 'number', class: 'bet-input', min: minTo, max, step: 10, value: minTo });
    const preset = (label, v) => el('button', { class: 'chip-btn', onclick: () => { input.value = Math.max(minTo, Math.min(max, v)); } }, label);
    controls.append(
      el('button', { onclick: () => send({ type: 'fold' }) }, 'Fold'),
      toCall > 0
        ? el('button', { class: 'primary', onclick: () => send({ type: 'call' }) }, toCall >= p.chips ? `Call all in (${p.chips})` : `Call ${toCall}`)
        : el('button', { class: 'primary', onclick: () => send({ type: 'check' }) }, 'Check'),
    );
    if (p.chips > toCall) {
      controls.append(
        el('span', { class: 'divider-v' }),
        preset('Min', minTo), preset('½ pot', state.currentBet + Math.round(pot / 20) * 10), preset('Pot', state.currentBet + pot),
        input,
        el('button', { onclick: () => send({ type: 'raise', amount: Math.floor(Number(input.value)) }) }, state.currentBet ? 'Raise to' : 'Bet'),
        el('button', { class: 'danger', onclick: () => send({ type: 'allin' }) }, 'All in'),
      );
    }
  }

  return {
    update(next) {
      state = next;
      const pot = state.players.reduce((s, q) => s + q.total, 0);
      const winners = new Map(((state.result && state.result.winners) || []).map((w) => [w.id, w]));
      const t = state.players[state.turn];
      if (state.phase === 'hand') {
        info.textContent = `Hand ${state.handNo} · Blinds ${state.bb / 2}/${state.bb} · ` + (t ? (t.id === me ? 'Your turn.' : `${t.name} is thinking…`) : '');
      } else if (state.phase === 'between') {
        info.textContent = `Hand ${state.handNo} is over. Anyone can deal the next one.`;
      } else info.textContent = 'Game over.';

      const cards = [...state.board];
      while (cards.length < 5) cards.push(null);
      board.replaceChildren(
        el('div', { class: 'hand' }, cards.map((c) => (c ? cardEl(c) : el('div', { class: 'pcard empty-slot' })))),
        el('div', { class: 'pot' }, `Pot 🪙 ${pot}`),
      );

      seats.replaceChildren(...state.players.map((p, i) => {
        const w = winners.get(p.id);
        const handName = state.result && state.result.hands && state.result.hands[p.id];
        const status = p.out ? 'Out' : p.folded ? 'Folded' : p.allIn ? 'All in' : '';
        return el('div', { class: `seat${state.turn === i ? ' turn' : ''}${p.id === me ? ' me' : ''}${p.folded || p.out ? ' out' : ''}${w ? ' winner' : ''}` },
          el('div', { class: 'seat-name' }, p.name,
            state.dealer === i ? el('span', { class: 'tag dealer-btn', title: 'Dealer' }, 'D') : null,
            p.id === me ? el('span', { class: 'tag' }, 'you') : null),
          el('div', { class: 'seat-chips' }, `🪙 ${p.chips}`, p.bet ? el('span', { class: 'muted' }, ` · bet ${p.bet}`) : null),
          p.hand.length && !p.out ? handEl(p.hand, { small: true }) : null,
          handName ? el('div', { class: 'small-text' }, handName) : null,
          w ? el('span', { class: 'outcome win' }, `Wins ${w.amount}`) : null,
          status ? el('div', { class: 'muted small-text' }, status) : null);
      }));
      log.replaceChildren(...state.log.map((l) => el('div', {}, l)));
      renderControls();
    },
    destroy() { root.classList.remove('table-game', 'pk'); },
  };
}
