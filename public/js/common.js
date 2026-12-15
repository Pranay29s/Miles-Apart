export const store = {
  get name() { return localStorage.getItem('gh:name') || ''; },
  set name(v) { localStorage.setItem('gh:name', v); },
  playerId(code) { return localStorage.getItem(`gh:player:${code}`); },
  setPlayerId(code, id) { localStorage.setItem(`gh:player:${code}`, id); },
};

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') node.className = v;
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) if (c != null) node.append(c);
  return node;
}

const MODES = { coop: 'Together', versus: 'Versus', house: 'Vs dealer' };

export function gameCard(game, { onClick, disabledReason } = {}) {
  const players = game.minPlayers === game.maxPlayers
    ? `${game.minPlayers} players`
    : `${game.minPlayers}–${game.maxPlayers} players`;
  const card = el('button', { class: 'game-card', disabled: Boolean(disabledReason || !onClick), title: disabledReason || '' },
    el('strong', {}, game.name),
    el('span', { class: 'muted' }, game.description || ''),
    el('span', { class: 'tags' },
      el('span', { class: 'tag' }, MODES[game.mode] || 'Versus'),
      el('span', { class: 'tag' }, players),
      game.bots ? el('span', { class: 'tag', title: 'You can add bot players' }, '🤖 Bots') : null));
  if (onClick) card.addEventListener('click', () => onClick(game));
  return card;
}

export function emptyGames() {
  return el('div', { class: 'empty' }, 'No games yet. They are coming soon.');
}
