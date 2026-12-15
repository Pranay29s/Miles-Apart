import { el } from '../common.js';
import { handEl } from '../cards.js';

function total(cards) {
  let t = 0;
  let aces = 0;
  for (const c of cards) {
    if (c === '??') continue;
    const r = 'A23456789TJQK'.indexOf(c[0]) + 1;
    t += r === 1 ? 11 : Math.min(r, 10);
    if (r === 1) aces++;
  }
  while (t > 21 && aces--) t -= 10;
  return t;
}

const STATUS = { betting: 'Choosing a bet…', ready: 'Bet placed', playing: '', stand: 'Stands', bust: 'Bust', blackjack: 'Blackjack!', out: 'Out of chips' };

export function mount(root, { me, send }) {
  root.classList.add('table-game', 'bj');
  const info = el('div', { class: 'tg-status' });
  const dealer = el('div', { class: 'bj-dealer' });
  const seats = el('div', { class: 'seats' });
  const controls = el('div', { class: 'tg-controls' });
  root.append(info, dealer, seats, controls);

  let state = null;
  let betValue = 50;
  let controlsKey = null;

  const act = (a) => send(a);

  function renderControls() {
    const idx = state.players.findIndex((p) => p.id === me);
    const p = state.players[idx];
    // Only rebuild when something relevant changed, so typing a bet isn't interrupted.
    const key = p ? [state.phase, state.round, state.turn === idx, p.status, p.chips, p.hand.length].join('|') : 'watch';
    if (key === controlsKey) return;
    controlsKey = key;
    controls.replaceChildren();
    if (!p || state.phase === 'over') return;
    if (state.phase === 'betting' && p.status === 'betting') {
      betValue = Math.max(Math.min(10, p.chips), Math.min(betValue, p.chips));
      const input = el('input', { type: 'number', min: Math.min(10, p.chips), max: p.chips, step: 10, value: betValue, class: 'bet-input' });
      input.addEventListener('input', () => { betValue = Number(input.value); });
      const chip = (label, v) => el('button', { class: 'chip-btn', onclick: () => { betValue = v; input.value = v; } }, label);
      controls.append(
        el('span', { class: 'muted' }, 'Your bet'),
        chip('10', Math.min(10, p.chips)), chip('25', Math.min(25, p.chips)), chip('50', Math.min(50, p.chips)),
        chip('100', Math.min(100, p.chips)), chip('All in', p.chips),
        input,
        el('button', { class: 'primary', onclick: () => act({ type: 'bet', amount: Math.floor(betValue) }) }, 'Deal me in'),
      );
    } else if (state.phase === 'playing' && state.turn === idx) {
      controls.append(
        el('button', { class: 'primary', onclick: () => act({ type: 'hit' }) }, 'Hit'),
        el('button', { onclick: () => act({ type: 'stand' }) }, 'Stand'),
        el('button', { disabled: p.hand.length !== 2 || p.chips < p.bet * 2, onclick: () => act({ type: 'double' }) }, 'Double down'),
      );
    }
  }

  return {
    update(next) {
      state = next;
      const myIdx = state.players.findIndex((p) => p.id === me);
      const round = Math.min(state.round, state.rounds);
      let msg = `Round ${round} of ${state.rounds}. `;
      if (state.phase === 'betting') {
        const mine = state.players[myIdx];
        msg += mine && mine.status === 'betting' ? 'Place your bet.' : 'Waiting for everyone to bet…';
      } else if (state.phase === 'playing') {
        const t = state.players[state.turn];
        msg += t ? (t.id === me ? 'Your turn. Hit or stand?' : `${t.name} is playing…`) : 'Dealer is playing…';
      } else msg = 'Final chip counts are below.';
      info.textContent = msg;

      const showDealer = state.dealer.length > 0;
      dealer.replaceChildren(
        el('div', { class: 'seat-name' }, '🤖 Dealer', showDealer ? el('span', { class: 'tag' }, state.dealer.includes('??') ? `${total(state.dealer)} + ?` : String(total(state.dealer))) : null),
        showDealer ? handEl(state.dealer) : el('div', { class: 'muted' }, 'Cards are dealt once everyone has bet.'),
      );

      seats.replaceChildren(...state.players.map((p, i) => {
        const turn = state.phase === 'playing' && state.turn === i;
        const result = state.phase !== 'playing' && p.result
          ? el('span', { class: `outcome ${p.delta > 0 ? 'win' : p.delta < 0 ? 'lose' : ''}` }, `${p.result} ${p.delta > 0 ? '+' : ''}${p.delta || ''}`)
          : null;
        const status = state.phase === 'playing' ? STATUS[p.status] : state.phase === 'betting' && p.status !== 'out' ? STATUS[p.status] : p.status === 'out' ? STATUS.out : '';
        return el('div', { class: `seat${turn ? ' turn' : ''}${p.id === me ? ' me' : ''}${p.status === 'out' ? ' out' : ''}` },
          el('div', { class: 'seat-name' }, p.name, p.id === me ? el('span', { class: 'tag' }, 'you') : null),
          el('div', { class: 'seat-chips' }, `🪙 ${p.chips}`, p.bet ? el('span', { class: 'muted' }, ` · bet ${p.bet}${p.doubled ? ' (doubled)' : ''}`) : null),
          p.hand.length ? handEl(p.hand, { small: true }) : null,
          p.hand.length ? el('div', { class: 'muted small-text' }, `Total ${total(p.hand)}`) : null,
          result,
          status ? el('div', { class: 'muted small-text' }, status) : null);
      }));
      renderControls();
    },
    destroy() { root.classList.remove('table-game', 'bj'); },
  };
}
