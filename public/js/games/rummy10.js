import { el } from '../common.js';
import { cardEl, cardName } from '../cards.js';

export function mount(root, { me, send }) {
  root.classList.add('table-game', 'rm');
  const info = el('div', { class: 'tg-status' });
  const opponents = el('div', { class: 'rm-opponents' });
  const table = el('div', { class: 'rm-table' });
  const meldsBox = el('div', { class: 'r10-melds' });
  const handBox = el('div', { class: 'rm-hand' });
  const controls = el('div', { class: 'tg-controls' });
  const log = el('div', { class: 'tg-log' });
  root.append(info, opponents, table, meldsBox, handBox, controls, log);

  let state = null;
  let selected = new Set();
  const myIdx = () => state.players.findIndex((p) => p.id === me);
  const myTurn = () => state.phase === 'play' && state.turn === myIdx();
  const name = (id) => state.players.find((p) => p.id === id)?.name || '';

  function render() {
    const t = state.players[state.turn];
    const over = state.phase === 'over';
    const mine = state.players[myIdx()];
    const playing = myTurn() && state.drawn;
    if (over) info.textContent = state.message;
    else if (myTurn()) info.textContent = state.drawn
      ? 'Lay down melds or add cards to the table if you can, then discard one card.'
      : 'Your turn. Draw from the deck or take the top discard.';
    else info.textContent = t ? `${t.name} is playing…` : '';

    opponents.replaceChildren(...state.players.map((p, i) => el('div', { class: `rm-opp${state.turn === i ? ' turn' : ''}${over && state.winner === i ? ' winner' : ''}` },
      el('strong', {}, p.name), p.id === me ? el('span', { class: 'tag' }, 'you') : null,
      el('span', { class: 'muted small-text' }, over ? ` ${state.scores[p.id]} pts` : ` ${p.count} cards`))));

    const canDraw = myTurn() && !state.drawn;
    table.replaceChildren(
      el('div', { class: 'pile' }, el('div', { class: 'muted small-text' }, `Deck (${state.stockLeft})`),
        cardEl('??', { onClick: canDraw ? () => send({ type: 'draw', from: 'stock' }) : undefined })),
      el('div', { class: 'pile' }, el('div', { class: 'muted small-text' }, 'Discard pile'),
        state.discardTop
          ? cardEl(state.discardTop, { onClick: canDraw ? () => send({ type: 'draw', from: 'discard' }) : undefined })
          : el('div', { class: 'pcard empty-slot' })),
    );

    // Melds on the table. With one card selected, the melds it fits on light up; click one to add it.
    const one = selected.size === 1 ? [...selected][0] : null;
    const fitsOn = new Set((one && state.layoffs && state.layoffs[one]) || []);
    meldsBox.replaceChildren(
      el('div', { class: 'meld-label' }, state.melds.length ? 'On the table' : 'No melds on the table yet'),
      el('div', { class: 'melds' }, state.melds.map((m) => {
        const can = playing && fitsOn.has(m.id);
        const box = el('div', { class: `meld ${m.kind === 'run' ? 'seq pure' : 'set'}${can ? ' drop-target' : ''}`, title: can ? `Add ${cardName(one)} here` : '' },
          el('div', { class: 'meld-label' }, `${m.kind === 'run' ? 'Run' : 'Set'} · ${name(m.owner)}`),
          el('div', { class: 'hand' }, m.cards.map((c) => cardEl(c, { small: true }))));
        if (can) box.addEventListener('click', () => { send({ type: 'layoff', card: one, meld: m.id }); selected = new Set(); });
        return box;
      })),
    );

    if (over) {
      handBox.replaceChildren(...state.players.filter((p) => p.hand.length).map((p) => el('div', { class: 'rm-final' },
        el('div', { class: 'seat-name' }, `${p.name}'s cards left`),
        el('div', { class: 'hand' }, p.hand.map((c) => cardEl(c, { small: true }))))));
      controls.replaceChildren();
    } else if (mine) {
      const canLayoff = new Set(Object.keys(state.layoffs || {}));
      handBox.replaceChildren(
        el('div', { class: 'meld-label' }, 'Your hand'),
        el('div', { class: 'hand' }, mine.hand.map((c) => cardEl(c, {
          selected: selected.has(c),
          highlight: playing && canLayoff.has(c),
          title: playing && canLayoff.has(c) ? 'This card can go on a meld on the table' : '',
          onClick: () => { selected.has(c) ? selected.delete(c) : selected.add(c); render(); },
        }))),
      );
      controls.replaceChildren();
      if (playing) {
        const sel = [...selected];
        controls.append(
          el('button', { disabled: sel.length < 3, onclick: () => { send({ type: 'meld', cards: sel }); selected = new Set(); } }, sel.length >= 3 ? `Lay down ${sel.length} cards` : 'Lay down (select 3+)'),
          el('button', { class: 'primary', disabled: sel.length !== 1, onclick: () => { send({ type: 'discard', card: sel[0] }); selected = new Set(); } }, sel.length === 1 ? `Discard ${cardName(sel[0])}` : 'Discard (select 1)'),
        );
        for (const m of state.suggest || []) {
          controls.append(el('button', { class: 'chip-btn', title: 'Lay down this meld', onclick: () => { send({ type: 'meld', cards: m }); selected = new Set(); } }, `Meld ${m.map(cardName).join(' ')}`));
        }
        if (one && fitsOn.size) controls.append(el('span', { class: 'muted small-text' }, 'Click a glowing meld to add your card.'));
      }
    } else {
      handBox.replaceChildren(el('div', { class: 'muted' }, 'You are watching this game.'));
      controls.replaceChildren();
    }
    log.replaceChildren(...state.log.map((l) => el('div', {}, l)));
  }

  return {
    update(next) {
      state = next;
      const mine = state.players[myIdx()];
      const have = new Set((mine && mine.hand) || []);
      selected = new Set([...selected].filter((c) => have.has(c) && myTurn()));
      render();
    },
    destroy() { root.classList.remove('table-game', 'rm'); },
  };
}
