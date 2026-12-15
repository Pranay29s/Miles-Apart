import { el } from '../common.js';
import { cardEl, cardName, rankLabel } from '../cards.js';

const KIND = (m) => (m.kind === 'set' ? 'Set' : m.pure ? 'Pure sequence' : 'Sequence');

export function mount(root, { me, send }) {
  root.classList.add('table-game', 'rm');
  const info = el('div', { class: 'tg-status' });
  const opponents = el('div', { class: 'rm-opponents' });
  const table = el('div', { class: 'rm-table' });
  const handBox = el('div', { class: 'rm-hand' });
  const controls = el('div', { class: 'tg-controls' });
  const log = el('div', { class: 'tg-log' });
  root.append(info, opponents, table, handBox, controls, log);

  let state = null;
  let selected = null; // index into my hand order
  const isWild = (c) => c[0] === 'X' || c[0] === state.wild;
  const myIdx = () => state.players.findIndex((p) => p.id === me);
  const myTurn = () => state.phase === 'play' && state.turn === myIdx();

  function groupsEl(groups, { pick = false } = {}) {
    let n = 0;
    const lastDrawn = state.lastDrawn;
    let markedDrawn = false;
    const cardFor = (c) => {
      const i = n++;
      const hi = !markedDrawn && c === lastDrawn;
      if (hi) markedDrawn = true;
      return cardEl(c, {
        joker: isWild(c) && c[0] !== 'X',
        selected: pick && selected && selected.i === i,
        highlight: hi,
        onClick: pick ? () => { selected = selected && selected.i === i ? null : { i, card: c }; render(); } : undefined,
      });
    };
    const parts = groups.melds.map((m) => el('div', { class: `meld ${m.kind}${m.pure ? ' pure' : ''}` },
      el('div', { class: 'meld-label' }, KIND(m)),
      el('div', { class: 'hand' }, m.cards.map(cardFor))));
    if (groups.dead.length) {
      parts.push(el('div', { class: 'meld loose' },
        el('div', { class: 'meld-label' }, 'Not grouped yet'),
        el('div', { class: 'hand' }, groups.dead.map(cardFor))));
    }
    return el('div', { class: 'melds' }, parts);
  }

  function render() {
    const idx = myIdx();
    const t = state.players[state.turn];
    const over = state.phase === 'over';
    if (over) info.textContent = state.message || 'Game over.';
    else if (myTurn()) info.textContent = state.drawn ? 'Pick a card to discard, or declare if your hand is complete.' : 'Your turn. Draw from the deck or the discard pile.';
    else info.textContent = t ? `${t.name} is playing…` : '';

    opponents.replaceChildren(...state.players.map((p, i) => el('div', { class: `rm-opp${state.turn === i ? ' turn' : ''}${p.id === me ? ' me' : ''}${over && state.winner === i ? ' winner' : ''}` },
      el('strong', {}, p.name), p.id === me ? el('span', { class: 'tag' }, 'you') : null,
      el('span', { class: 'muted small-text' }, over ? ` ${state.scores[p.id]} pts` : ` ${p.count} cards`))));

    const canDraw = myTurn() && !state.drawn;
    table.replaceChildren(
      el('div', { class: 'pile' }, el('div', { class: 'muted small-text' }, `Deck (${state.stockLeft})`),
        cardEl('??', { onClick: canDraw ? () => send({ type: 'draw', from: 'stock' }) : undefined, title: 'Draw from the deck' })),
      el('div', { class: 'pile' }, el('div', { class: 'muted small-text' }, 'Discard pile'),
        state.discardTop
          ? cardEl(state.discardTop, { joker: isWild(state.discardTop) && state.discardTop[0] !== 'X', onClick: canDraw ? () => send({ type: 'draw', from: 'discard' }) : undefined, title: 'Take this card' })
          : el('div', { class: 'pcard empty-slot' })),
      el('div', { class: 'pile wild-info' }, el('div', { class: 'muted small-text' }, 'Wild joker'),
        cardEl(state.cut, { small: true }),
        el('div', { class: 'small-text' }, `Every ${rankLabel(state.wild + 'S')} and 🃏 is a joker`)),
    );

    if (over) {
      handBox.replaceChildren(...state.players.map((p) => el('div', { class: 'rm-final' },
        el('div', { class: 'seat-name' }, p.name, el('span', { class: 'tag' }, `${state.scores[p.id]} pts`)),
        groupsEl(state.groups[p.id]))));
      controls.replaceChildren();
    } else if (state.mine) {
      handBox.replaceChildren(groupsEl(state.mine, { pick: true }),
        el('div', { class: 'muted small-text' }, `Cards are grouped for you automatically. Points if someone declares now: ${state.mine.score}.`));
      controls.replaceChildren();
      if (myTurn() && state.drawn) {
        const declarable = new Set(state.mine.declarable || []);
        const card = selected && selected.card;
        controls.append(
          el('button', { class: 'primary', disabled: !card, onclick: () => { send({ type: 'discard', card }); selected = null; } }, card ? `Discard ${cardName(card)}` : 'Select a card to discard'),
          el('button', { class: declarable.size ? 'success' : '', disabled: !declarable.size, title: declarable.size ? '' : 'Your hand is not complete yet',
            onclick: () => { const c = card && declarable.has(card) ? card : [...declarable][0]; send({ type: 'declare', card: c }); selected = null; } },
          declarable.size ? `Declare! (discard ${cardName(card && declarable.has(card) ? card : [...declarable][0])})` : 'Declare'),
        );
      }
    } else {
      handBox.replaceChildren(el('div', { class: 'muted' }, 'You are watching this game.'));
      controls.replaceChildren();
    }
    log.replaceChildren(...state.log.map((l) => el('div', {}, l)));
  }

  return {
    update(next) {
      const before = state && JSON.stringify(state.mine && [state.mine.melds, state.mine.dead]);
      state = next;
      if (!myTurn() || !state.drawn || before !== JSON.stringify(state.mine && [state.mine.melds, state.mine.dead])) selected = null;
      render();
    },
    destroy() { root.classList.remove('table-game', 'rm'); },
  };
}
